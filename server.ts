import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response } from 'express';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface SeasonTalkPayload {
  year: number;
  seedOffset?: number;
  dossier: Record<string, unknown>;
}

interface SeasonTalkTake {
  hook: string;
  commentary: string;
  subject?: string;
  subjectType?: 'player' | 'club' | 'manager';
}

interface SeasonTalkData {
  year: number;
  opener: string;
  takes: SeasonTalkTake[];
  outro: string;
  generatedAt: string;
}

const SEASON_TALK_SYSTEM_INSTRUCTION = `You are the candid, sharp-eyed football desk host for GCFF Studio.
You have just scanned all the raw season files for a football universe (state JSON, multi-year club histories, match xG & event timelines, player stats, transfers, retirements, Ballon d'Or vote tallies, Champions Cup, Club World Cup, records, and the plain-text yearbook).

Your job is NOT to read dry standings or repeat obvious box-score summaries—anyone can look at the tables.
Instead, dig across ALL the files and find the wildest, funniest, most dramatic, or most humanly surprising storylines that pure stats fail to capture on their own:
- Massive year-over-year club swings (e.g., finishing near the bottom last year and suddenly winning the league, or champions collapsing)
- Iconic retirements (especially Generational/Star legends or Ballon d'Or icons calling it a career)
- Unbelievable match robberies (massive xG mismatches, shock upsets, wild penalty shootouts, chaotic goal fests, late comebacks)
- Bizarre player arcs (a teenager exploding out of nowhere, someone insanely overperforming/underperforming xG, an immediate transfer payoff or disaster, an unlikely Ballon d'Or twist or razor-thin vote margin)
- Historic droughts broken, dynasties built, or bizarre cup runs in Champions Cup / Club World Cup

Style rules:
- Have genuine personality and natural football fan/insider voice—observational, punchy, expressive, and conversational. Avoid stiff PR language, corporate cliches, or rigid repetitive sentence structures.
- Vary what you focus on from season to season based on what actually popped in THIS season's files.
- Ground EVERY name, club, position, scoreline, and stat strictly in the provided dossier. Never invent players, clubs, scores, or facts not present in the input.
- Keep each take tight and punchy (2-3 crisp sentences for commentary, plus a sharp hook).`;

function extractErrorDetails(err: unknown): { status: number; message: string } {
  const anyErr = err as { status?: number; code?: number; message?: string; error?: { code?: number; message?: string; status?: string } };
  const status =
    (typeof anyErr?.status === 'number' && anyErr.status >= 400 && anyErr.status < 600 && anyErr.status) ||
    (typeof anyErr?.code === 'number' && anyErr.code >= 400 && anyErr.code < 600 && anyErr.code) ||
    (typeof anyErr?.error?.code === 'number' && anyErr.error.code >= 400 && anyErr.error.code < 600 && anyErr.error.code) ||
    500;
  const rawMessage = anyErr?.error?.message || anyErr?.message || 'Unknown error communicating with Gemini API.';

  if (status === 403 || rawMessage.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      message: 'Gemini API permission denied. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (status === 400 && (rawMessage.includes('API_KEY_INVALID') || rawMessage.toLowerCase().includes('api key'))) {
    return {
      status: 400,
      message: 'Invalid Gemini API key. Please check GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (status === 429 || rawMessage.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'Gemini API rate limit or quota reached. Please wait a moment and try again.',
    };
  }
  return { status, message: rawMessage };
}

function generateLocalSeasonTalk(payload: SeasonTalkPayload): SeasonTalkData {
  const dossier = payload.dossier;
  const year = payload.year;
  const d = dossier as any;
  const champion =
    d.champions?.championsCupWinner ||
    d.champions?.leagueChampions?.[0]?.[1] ||
    'Top Club';
  const goldenBoot = d.awards?.goldenBoot || d.topScorers?.[0];
  const bdor = d.ballonDor?.winner || d.ballonDor?.top_10?.[0]?.name;

  const takes = [];
  if (bdor) {
    takes.push({
      hook: `${bdor} Claims Ballon d'Or Glory`,
      commentary: `What an unforgettable campaign for ${bdor}, whose incredible consistency and decisive moments on the pitch earned them the ultimate individual accolade in Season ${year}.`,
      subject: bdor,
      subjectType: 'player' as const,
    });
  }
  if (goldenBoot) {
    const gbName = typeof goldenBoot === 'string' ? goldenBoot : goldenBoot.name || 'Star Striker';
    const gbClub = typeof goldenBoot === 'object' && goldenBoot.club ? ` with ${goldenBoot.club}` : '';
    takes.push({
      hook: `Golden Boot Heroics from ${gbName}`,
      commentary: `${gbName}${gbClub} terrorized defenses all season long, bagging goals with ruthless efficiency that left opposing managers completely shell-shocked.`,
      subject: gbName,
      subjectType: 'player' as const,
    });
  }
  if (champion) {
    takes.push({
      hook: `${champion} Rule the Realm`,
      commentary: `Through tactical mastery and unbreakable squad depth, ${champion} weathered every storm to lift the silverware in a truly legendary season run.`,
      subject: champion,
      subjectType: 'club' as const,
    });
  }
  takes.push({
    hook: `Tactical Evolution & Rising Stars`,
    commentary: `Season ${year} proved that no club can rest on its laurels. Across every league, young academy newgens and daring tactical setups redefined the title race.`,
  });

  return {
    year,
    opener: `Season ${year} delivered absolute chaos, unforgettable drama, and statement performances from start to finish!`,
    takes,
    outro: `The dust is still settling on Season ${year}, but preparations for the next campaign are already underway. What a time to be alive!`,
    generatedAt: new Date().toISOString(),
  };
}

async function generateSeasonTalkWithRetry(ai: GoogleGenAI, payload: SeasonTalkPayload) {
  const userPrompt = [
    `Scan all the extracted Season ${payload.year} universe files below and tell me the craziest, biggest, most interesting stories of the season.`,
    payload.seedOffset ? `(Fresh angle request #${payload.seedOffset} — spotlight different twists or angles if multiple wild stories exist.)` : '',
    '',
    '=== SCANNED SEASON FILES DOSSIER (JSON) ===',
    JSON.stringify(payload.dossier),
  ]
    .filter(Boolean)
    .join('\n');

  const maxAttempts = 3;
  let lastErr: unknown;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: userPrompt,
        config: {
          systemInstruction: SEASON_TALK_SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              opener: {
                type: Type.STRING,
                description: 'A lively 1-2 sentence opening reaction summing up the vibe of this season.',
              },
              takes: {
                type: Type.ARRAY,
                description: 'Between 4 and 6 standout talking points discovered across the season files.',
                items: {
                  type: Type.OBJECT,
                  properties: {
                    hook: {
                      type: Type.STRING,
                      description: 'Short, punchy headline/hook capturing the storyline.',
                    },
                    commentary: {
                      type: Type.STRING,
                      description: 'Conversational 2-3 sentence reaction with exact clubs, players, and numbers from the files.',
                    },
                    subject: {
                      type: Type.STRING,
                      description: 'Optional exact club or player name featured in this story so the UI can link to it.',
                    },
                    subjectType: {
                      type: Type.STRING,
                      description: 'Either "club" or "player" when subject is provided.',
                    },
                  },
                  required: ['hook', 'commentary'],
                },
              },
              outro: {
                type: Type.STRING,
                description: 'A short closing remark looking ahead to next season.',
              },
            },
            required: ['opener', 'takes', 'outro'],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        throw new Error('Gemini returned an empty response for Season Talk.');
      }
      const parsed = JSON.parse(rawText) as {
        opener?: string;
        takes?: Array<{ hook: string; commentary: string; subject?: string; subjectType?: string }>;
        outro?: string;
      };

      const takes = Array.isArray(parsed.takes)
        ? parsed.takes
            .filter((t) => t && typeof t.hook === 'string' && typeof t.commentary === 'string')
            .map((t) => ({
              hook: t.hook.trim(),
              commentary: t.commentary.trim(),
              subject: typeof t.subject === 'string' && t.subject.trim() ? t.subject.trim() : undefined,
              subjectType:
                t.subjectType === 'club' || t.subjectType === 'player' ? (t.subjectType as 'club' | 'player') : undefined,
            }))
        : [];

      if (!parsed.opener || takes.length === 0) {
        throw new Error('Gemini returned an incomplete Season Talk structure.');
      }

      return {
        year: payload.year,
        opener: parsed.opener.trim(),
        takes,
        outro: (parsed.outro || '').trim(),
        generatedAt: new Date().toISOString(),
      };
    } catch (err) {
      lastErr = err;
      const { status } = extractErrorDetails(err);
      const retryable = status === 429 || status >= 500;
      if (!retryable || attempt === maxAttempts - 1) break;
      await new Promise((r) => setTimeout(r, 600 * 2 ** attempt));
    }
  }

  // Fallback to local procedural generator if AI quota or error occurs
  console.warn('AI Season Talk unavailable or quota reached, using local procedural fallback.');
  return generateLocalSeasonTalk(payload);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  app.post('/api/season-talk', async (req: Request, res: Response) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to generate Season Talk.',
      });
      return;
    }

    const body = req.body as Partial<SeasonTalkPayload> | undefined;
    if (!body || typeof body.year !== 'number' || !body.dossier || typeof body.dossier !== 'object') {
      res.status(400).json({ error: 'Invalid request payload: year and scanned dossier are required.' });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });
      const talk = await generateSeasonTalkWithRetry(ai, {
        year: body.year,
        seedOffset: typeof body.seedOffset === 'number' ? body.seedOffset : 0,
        dossier: body.dossier,
      });
      res.json(talk);
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/universe-chat', async (req: Request, res: Response) => {
    const apiKey = process.env.GEMINI_API_KEY;
    const body = req.body as {
      message?: string;
      history?: Array<{ role: 'user' | 'model'; text: string }>;
      context?: any;
    } | undefined;

    if (!body || !body.message) {
      res.status(400).json({ error: 'Message is required.' });
      return;
    }

    const userMessage = body.message.trim();
    const facts = body.context;

    // Helper to generate local response if Gemini is unavailable
    const getLocalResponse = () => {
      if (!facts) return 'No universe facts provided.';
      const p = userMessage.toLowerCase();
      if (p.includes('oldest') && (p.includes('player') || p.includes('ever') || p.includes('history') || p.includes('who'))) {
        const oldest = facts.oldestEverPlayers?.[0];
        if (!oldest) return 'No player records found in the database yet.';
        const runnerUps = facts.oldestEverPlayers?.slice(1, 3) || [];
        const retiredNote = oldest.status === 'retired'
          ? `retired at age **${oldest.age}** while playing for **${oldest.club}** in Season **${oldest.retiredYear || 'N/A'}**`
          : `is currently active at age **${oldest.age}** playing for **${oldest.club}**`;

        let reply = `The oldest ever player in your football universe's history is **${oldest.name}** (${oldest.position}), who ${retiredNote}.\n\n`;
        reply += `📊 **Career Highlights:**\n`;
        reply += `- **Appearances:** ${oldest.apps?.toLocaleString()} matches\n`;
        reply += `- **Career Goals:** ${oldest.goals?.toLocaleString()}\n`;
        reply += `- **Peak Overall:** ${oldest.peakOvr} OVR\n`;
        if (oldest.bdorWins > 0) reply += `- **Ballon d'Or Wins:** ${oldest.bdorWins}×\n`;

        if (runnerUps.length > 0) {
          reply += `\n**Close Contenders for Longevity:**\n`;
          for (const r of runnerUps) {
            reply += `- **${r.name}** (${r.position}, ${r.club}): Age ${r.age} (${r.status === 'retired' ? `Ret. ${r.retiredYear}` : 'Active'})\n`;
          }
        }
        return reply;
      }
      if (p.includes('ballon') || p.includes('bdo') || (p.includes('gold') && p.includes('ball'))) {
        if (!facts.ballonDorLeaders?.length) return 'No Ballon d\'Or winners have been crowned yet.';
        const leader = facts.ballonDorLeaders[0];
        let reply = `👑 **All-Time Ballon d'Or Leaders in Your Universe:**\n\n`;
        reply += `The most decorated player is **${leader.name}** (${leader.position}, Peak ${leader.peakOvr} OVR), having won **${leader.wins}× Ballon d'Or${leader.wins > 1 ? 's' : ''}**${leader.years?.length ? ` in [${leader.years.join(', ')}]` : ''}!\n\n`;
        reply += `**Top Ballon d'Or Laureates:**\n`;
        for (const b of facts.ballonDorLeaders.slice(0, 5)) {
          reply += `- **${b.name}** (${b.club}): **${b.wins}×** Winner · Peak ${b.peakOvr} OVR (${b.status})\n`;
        }
        return reply;
      }
      if ((p.includes('top') || p.includes('most') || p.includes('highest')) && (p.includes('goal') || p.includes('scorer'))) {
        if (!facts.topGoalscorers?.length) return 'No historical goalscoring data recorded yet.';
        const top = facts.topGoalscorers[0];
        let reply = `⚽ **All-Time Top Goalscorer:**\n\n`;
        reply += `The greatest finisher in your universe is **${top.name}**, who netted an astonishing **${top.goals?.toLocaleString()} goals** across **${top.apps?.toLocaleString()} appearances** (Peak ${top.peakOvr} OVR, ${top.status})!\n\n`;
        reply += `**Top 5 All-Time Scorers:**\n`;
        for (let i = 0; i < Math.min(5, facts.topGoalscorers.length); i++) {
          const g = facts.topGoalscorers[i];
          reply += `${i + 1}. **${g.name}** — **${g.goals?.toLocaleString()} goals** (${g.apps} apps) · ${g.club}\n`;
        }
        return reply;
      }
      if (p.includes('most title') || p.includes('most troph') || p.includes('best club') || p.includes('champions cup')) {
        if (!facts.topClubsByTrophies?.length) return 'No club trophy records recorded yet.';
        const topClub = facts.topClubsByTrophies[0];
        let reply = `🏆 **Most Successful Club Dynasties:**\n\n`;
        reply += `The most dominant club in universe history is **${topClub.name}** (${topClub.league}) with **${topClub.totalTrophies} major trophies** (${topClub.leagueTitles} League Titles, ${topClub.championsCupTitles} Champions Cups)!\n\n`;
        for (const c of facts.topClubsByTrophies.slice(0, 5)) {
          reply += `- **${c.name}** (${c.league}): **${c.totalTrophies} trophies** (${c.leagueTitles} Leagues, ${c.championsCupTitles} Champions Cups)\n`;
        }
        return reply;
      }
      return `Welcome to the AI Football Desk! In Season **${facts.currentYear}** (${facts.totalSeasonsSimulated} seasons simulated since ${facts.startYear}), the oldest player ever was **${facts.oldestEverPlayers?.[0]?.name || 'N/A'}** (Age ${facts.oldestEverPlayers?.[0]?.age || 'N/A'}), top goalscorer is **${facts.topGoalscorers?.[0]?.name || 'N/A'}** (${facts.topGoalscorers?.[0]?.goals || 0} goals), and Ballon d'Or leader is **${facts.ballonDorLeaders?.[0]?.name || 'N/A'}** (${facts.ballonDorLeaders?.[0]?.wins || 0}×).`;
    };

    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.json({ reply: getLocalResponse(), source: 'local' });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const systemInstruction = `You are the all-knowing AI Football Historian, Head Analyst, and Universe Oracle for GCFF Studio.
You have the complete, verified historical archive of this simulated football universe at your fingertips.
The user is freely chatting with you and asking questions about their universe.

VERIFIED UNIVERSE KNOWLEDGE BASE:
${JSON.stringify(facts || {}, null, 2)}

Rules:
1. Ground your answers strictly in the provided universe facts and data. Never invent fictional clubs, players, or stats not present in the data.
2. If asked about "oldest ever player", answer directly and authoritatively referring to the oldestEverPlayers list in the facts (name, age, club, stats, retired status).
3. If asked about Ballon d'Or winners, goal records, wonderkids, trophies, or club dominance, quote the exact figures from the facts.
4. Be conversational, insightful, crisp, and enthusiastic, speaking in a charismatic football fan and expert tone.
5. Use clean markdown formatting (**bolding**, bullet points) to make stats and player comparisons easy to read.`;

      const contents: Array<{ role: string; parts: Array<{ text: string }> }> = [];

      for (const h of body.history || []) {
        contents.push({
          role: h.role === 'model' ? 'model' : 'user',
          parts: [{ text: h.text }],
        });
      }

      contents.push({
        role: 'user',
        parts: [{ text: userMessage }],
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents,
        config: {
          systemInstruction,
        },
      });

      res.json({ reply: response.text || getLocalResponse(), source: 'gemini' });
    } catch (err) {
      console.warn('Gemini API call failed, using local fallback:', err);
      res.json({ reply: getLocalResponse(), source: 'local_fallback' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*path}', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  const port = resolveListenPort();
  const host = getCliArg('host') || '0.0.0.0';
  app.listen(port, host, () => {
    console.log(`GCFF Studio server listening on http://${host}:${port}`);
  });
}

function getCliArg(name: string): string | undefined {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    if (args[i] === `--${name}` && args[i + 1]) return args[i + 1];
    if (args[i].startsWith(`--${name}=`)) return args[i].slice(name.length + 3);
  }
  return undefined;
}

function resolveListenPort(): number {
  const cliPort = Number(getCliArg('port'));
  if (Number.isInteger(cliPort) && cliPort > 0) return cliPort;

  const envPort = Number(process.env.PORT);
  const nginxPort = Number(process.env.NGINX_PORT);
  if (
    process.env.NODE_ENV !== 'production' &&
    nginxPort > 0 &&
    envPort === nginxPort
  ) {
    return Number(process.env.DEFAULT_APP_PORT) || 3000;
  }
  return envPort || Number(process.env.DEFAULT_APP_PORT) || 3000;
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
