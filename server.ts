import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import {
  FunctionCallingConfigMode,
  GoogleGenAI,
  ThinkingLevel,
  Type,
  type Content,
  type FunctionDeclaration,
} from '@google/genai';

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

function extractErrorDetails(err: unknown): { status: number; message: string; isInvalidKey?: boolean } {
  const anyErr = err as { status?: number; code?: number; message?: string; error?: { code?: number; message?: string; status?: string } };
  let status =
    (typeof anyErr?.status === 'number' && anyErr.status >= 400 && anyErr.status < 600 && anyErr.status) ||
    (typeof anyErr?.code === 'number' && anyErr.code >= 400 && anyErr.code < 600 && anyErr.code) ||
    (typeof anyErr?.error?.code === 'number' && anyErr.error.code >= 400 && anyErr.error.code < 600 && anyErr.error.code) ||
    500;
  let rawMessage = anyErr?.error?.message || anyErr?.message || 'Unknown error communicating with Gemini API.';

  // Unwrap stringified JSON error payloads returned by the SDK
  if (typeof rawMessage === 'string' && rawMessage.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(rawMessage) as { error?: { code?: number; message?: string; status?: string }; message?: string };
      if (parsed?.error?.message) {
        rawMessage = parsed.error.message;
      } else if (parsed?.message) {
        rawMessage = parsed.message;
      }
      if (typeof parsed?.error?.code === 'number' && parsed.error.code >= 400 && parsed.error.code < 600) {
        status = parsed.error.code;
      }
    } catch {
      // keep rawMessage as-is
    }
  }

  if (
    anyErr instanceof Error &&
    (anyErr.name === 'TimeoutError' || anyErr.name === 'AbortError' || rawMessage.toLowerCase().includes('timed out'))
  ) {
    return {
      status: 504,
      message: 'Gemini API took too long to respond. Please click Retry.',
    };
  }
  if (status === 403 || rawMessage.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      message: 'Gemini API permission denied. Please verify GEMINI_API_KEY in Settings > Secrets.',
      isInvalidKey: true,
    };
  }
  if (status === 400 && (rawMessage.includes('API_KEY_INVALID') || rawMessage.toLowerCase().includes('api key'))) {
    return {
      status: 400,
      message: 'Invalid Gemini API key. Please check GEMINI_API_KEY in Settings > Secrets.',
      isInvalidKey: true,
    };
  }
  if (status === 404 || rawMessage.includes('NOT_FOUND')) {
    return {
      status: 404,
      message: 'Requested Gemini model was not found or is unsupported.',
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

const QUOTA_COOLDOWN_MS = 60_000;
const keyCooldownUntil = new Map<string, number>();

function isPlaceholderOrInvalidKey(val: string): boolean {
  const v = val.trim();
  if (!v) return true;
  if (v === 'MY_GEMINI_API_KEY' || v === 'YOUR_API_KEY' || v === 'your_api_key_here') return true;
  if (/^(true|false|null|undefined)$/i.test(v)) return true;
  if (/^https?:\/\//i.test(v)) return true;
  return false;
}

function splitEnvKeys(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter((s) => !isPlaceholderOrInvalidKey(s));
}

function getConfiguredGeminiApiKeys(): string[] {
  const orderedEnvNames: string[] = [];
  const preferred = [
    'GEMINI_API_KEY',
    'GEMINI_API_KEYS',
    'GEMINI_API_KEY_2',
    'GEMINI_API_KEY2',
    'GEMINI_SECOND_API_KEY',
    'GEMINI_API_KEY_BACKUP',
    'GEMINI_BACKUP_API_KEY',
    'GEMINI_BACKUP_API_KEY_2',
    'GEMINI_API_KEY_FALLBACK',
    'GEMINI_FALLBACK_API_KEY',
    'GEMINI_API_KEY_3',
    'GEMINI_API_KEY3',
    'GEMINI_THIRD_API_KEY',
    'GEMINI_BACKUP_API_KEY_3',
    'GEMINI_API_KEY_BACKUP_3',
    'GEMINI_FALLBACK_API_KEY_3',
    'GOOGLE_GEMINI_API_KEY',
    'GOOGLE_API_KEY',
    'GOOGLE_API_KEY_2',
    'GOOGLE_API_KEY_3',
  ];

  for (const name of preferred) {
    if (process.env[name]) orderedEnvNames.push(name);
  }

  const discovered = Object.keys(process.env)
    .filter((name) => {
      if (orderedEnvNames.includes(name)) return false;
      if (/MAPS|OAUTH|CLIENT|FIREBASE|SQL|STORAGE|BUCKET|PROJECT/i.test(name)) return false;
      if (
        /^GEMINI.*KEY/i.test(name) ||
        /^BACKUP.*GEMINI/i.test(name) ||
        /^FALLBACK.*GEMINI/i.test(name) ||
        /^SECOND.*GEMINI/i.test(name) ||
        /^THIRD.*GEMINI/i.test(name) ||
        /^GOOGLE_API_KEY/i.test(name)
      ) {
        return true;
      }
      // Fallback: pick up custom-named Gemini secrets (e.g. GEMINI_2, BACKUP_KEY) whose value matches Gemini AIza key format
      const raw = process.env[name];
      return typeof raw === 'string' && splitEnvKeys(raw).some((k) => /^AIza[0-9A-Za-z_-]{20,}$/.test(k));
    })
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  const uniqueKeys: string[] = [];
  const seen = new Set<string>();

  for (const envName of [...orderedEnvNames, ...discovered]) {
    for (const key of splitEnvKeys(process.env[envName])) {
      if (!seen.has(key)) {
        seen.add(key);
        uniqueKeys.push(key);
      }
    }
  }

  const now = Date.now();
  const ready: string[] = [];
  const coolingDown: string[] = [];
  for (const key of uniqueKeys) {
    if ((keyCooldownUntil.get(key) || 0) > now) {
      coolingDown.push(key);
    } else {
      ready.push(key);
    }
  }
  return [...ready, ...coolingDown];
}

function createGeminiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: 22000,
      retryOptions: {
        attempts: 1,
      },
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function runWithGeminiFailover<T>(
  keys: string[],
  task: (ai: GoogleGenAI) => Promise<T>
): Promise<T> {
  let lastErr: unknown;
  const startedAt = Date.now();

  for (let i = 0; i < keys.length; i++) {
    const apiKey = keys[i];
    const maxAttemptsForKey = keys.length === 1 ? 2 : 1;

    for (let attempt = 0; attempt < maxAttemptsForKey; attempt++) {
      try {
        const ai = createGeminiClient(apiKey);
        const result = await task(ai);
        keyCooldownUntil.delete(apiKey);
        return result;
      } catch (err) {
        lastErr = err;
        const { status, isInvalidKey } = extractErrorDetails(err);

        if (status === 429) {
          keyCooldownUntil.set(apiKey, Date.now() + QUOTA_COOLDOWN_MS);
          break; // Immediately move on to next configured API key
        }

        if (isInvalidKey) {
          break; // Try next configured API key
        }

        const transientServerErr = status === 500 || status === 502 || status === 503;
        if (transientServerErr) {
          // Avoid stacking slow 15-20s failures across 3+ keys past the 60s proxy limit
          if (Date.now() - startedAt > 35000) {
            throw err;
          }
          if (attempt < maxAttemptsForKey - 1) {
            await new Promise((r) => setTimeout(r, 400));
            continue;
          }
          if (i < keys.length - 1) {
            await new Promise((r) => setTimeout(r, 250));
          }
          break; // Try next key if available
        }

        // Non-key-related errors (e.g. 400 bad payload, 404 model, 504 timeout): fail fast
        throw err;
      }
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error('Gemini API request failed.');
}

async function generateSeasonTalk(ai: GoogleGenAI, payload: SeasonTalkPayload): Promise<SeasonTalkData> {
  const userPrompt = [
    `Scan all the extracted Season ${payload.year} universe files below and tell me the craziest, biggest, most interesting stories of the season.`,
    payload.seedOffset ? `(Fresh angle request #${payload.seedOffset} — spotlight different twists or angles if multiple wild stories exist.)` : '',
    '',
    '=== SCANNED SEASON FILES DOSSIER (JSON) ===',
    JSON.stringify(payload.dossier),
  ]
    .filter(Boolean)
    .join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-3.1-flash-lite',
    contents: userPrompt,
    config: {
      systemInstruction: SEASON_TALK_SYSTEM_INSTRUCTION,
      thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
      abortSignal: AbortSignal.timeout(20000),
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
}

function normalizeChatHistory(
  rawHistory: Array<{ role?: string; text?: string }> | undefined
): Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> {
  const normalized: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];
  for (const entry of rawHistory || []) {
    const text = typeof entry?.text === 'string' ? entry.text.trim() : '';
    if (!text) continue;
    const role: 'user' | 'model' = entry.role === 'model' ? 'model' : 'user';
    // Gemini chat history must begin with a user turn
    if (normalized.length === 0 && role !== 'user') continue;
    const prev = normalized[normalized.length - 1];
    if (prev && prev.role === role) {
      prev.parts.push({ text });
    } else {
      normalized.push({ role, parts: [{ text }] });
    }
  }
  // Ensure history ends with a model turn before calling sendMessage(userMessage)
  if (normalized.length > 0 && normalized[normalized.length - 1].role === 'user') {
    normalized.pop();
  }
  return normalized;
}

async function startServer() {
  const app = express();
  app.use('/api', (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.use(express.json({ limit: '6mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/season-talk', async (req: Request, res: Response) => {
    const apiKeys = getConfiguredGeminiApiKeys();
    if (apiKeys.length === 0) {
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

    const talkPayload: SeasonTalkPayload = {
      year: body.year,
      seedOffset: typeof body.seedOffset === 'number' ? body.seedOffset : 0,
      dossier: body.dossier,
    };

    try {
      const talk = await runWithGeminiFailover(apiKeys, (ai) => generateSeasonTalk(ai, talkPayload));
      res.json(talk);
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      const finalMessage =
        status === 429 && apiKeys.length > 1
          ? 'Gemini API rate limit or quota reached across all configured keys. Please wait a moment and try again.'
          : message;
      res.status(status).json({ error: finalMessage });
    }
  });

  const UNIVERSE_FUNCTION_DECLARATIONS: FunctionDeclaration[] = [
    {
      name: 'search_universe',
      description:
        'Search and filter across ALL active & retired players (including national reserve players), clubs, managers, national teams, leagues, and custom cups in the universe. Use when finding players by position, age, OVR, potential, nationality, trait, club, league, stats, or partial name.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          entityType: {
            type: Type.STRING,
            description: 'One of: "players", "clubs", "managers", "nations", "leagues", "custom_cups", "all". Default "players".',
          },
          query: {
            type: Type.STRING,
            description: 'Optional substring matching player name, club name, nation name/code, or manager name (accent-insensitive).',
          },
          position: {
            type: Type.STRING,
            description: 'Optional position ("GK","CB","LB","RB","CDM","CM","CAM","LM","RM","LW","RW","ST") or group ("DEF","MID","FWD").',
          },
          league: {
            type: Type.STRING,
            description: 'Optional league code (Tier 1: "RPL","EPL","EFL","GNL","FNL","SFD"; Tier 2: "RPL2","EPL2","EFL2","GNL2","FNL2","SFD2") or confederation for nations.',
          },
          club: {
            type: Type.STRING,
            description: 'Optional club name filter.',
          },
          nationality: {
            type: Type.STRING,
            description: 'Optional nationality filter.',
          },
          minOvr: { type: Type.NUMBER, description: 'Minimum overall rating.' },
          maxOvr: { type: Type.NUMBER, description: 'Maximum overall rating.' },
          minPot: { type: Type.NUMBER, description: 'Minimum potential rating.' },
          minAge: { type: Type.NUMBER, description: 'Minimum age.' },
          maxAge: { type: Type.NUMBER, description: 'Maximum age.' },
          role: { type: Type.STRING, description: 'Squad role filter (e.g. "Generational", "Star", "Important").' },
          trait: { type: Type.STRING, description: 'Player trait substring filter.' },
          includeRetired: {
            type: Type.BOOLEAN,
            description: 'Whether to include retired players. Defaults true when query is provided.',
          },
          sortBy: {
            type: Type.STRING,
            description: 'Sort order: "overall", "potential", "peak_overall", "goals", "assists", "apps", "clean_sheets", "saves", "xg", "avg_rating", "market_value", "age_asc", "age_desc", "ballon_dor_wins", "intl_caps", "intl_goals", "reputation", "trophies", "morale".',
          },
          limit: { type: Type.NUMBER, description: 'Max items to return (default 20, max 40).' },
        },
      },
    },
    {
      name: 'get_player_profile',
      description:
        'Fetch the COMPLETE exact profile of any active, reserve, or retired player: bio, all 20 attributes, traits, 5-year OVR rise/fall forecast, tactical fit, positional rankings (Now & All-Time), season competition splits (league/cup/champions/international), goal types, career totals, international career stats & call-ups, full transfer ledger, season-by-season career history, and match-by-match season log.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          playerName: {
            type: Type.STRING,
            description: 'Full or partial player name (accent-insensitive).',
          },
          club: {
            type: Type.STRING,
            description: 'Optional club name to disambiguate players who share a name.',
          },
          year: {
            type: Type.NUMBER,
            description: 'Optional archived season year to inspect a historical snapshot and match log. Defaults to current season.',
          },
          includeMatchLog: {
            type: Type.BOOLEAN,
            description: 'Whether to include the player match-by-match appearances, ratings, goals, assists for that season. Default true.',
          },
        },
        required: ['playerName'],
      },
    },
    {
      name: 'get_club_profile',
      description:
        'Fetch the COMPLETE dossier of any club OR national team (for current or historical year): full squad roster with OVR/POT/trend/stats, manager & tactical bonuses, formations, style, stadium, academy, trophies, FIFA/global power rank, regional international league, league finish history, season transfers, and all season match results.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          clubName: {
            type: Type.STRING,
            description: 'Full or partial club name OR national team name/code (e.g. "France", "BRA").',
          },
          year: {
            type: Type.NUMBER,
            description: 'Optional archived season year. Defaults to current season.',
          },
          includeSeasonResults: {
            type: Type.BOOLEAN,
            description: 'Whether to include all matches played by the club or national team in that season. Default true.',
          },
        },
        required: ['clubName'],
      },
    },
    {
      name: 'get_matchday_matches',
      description:
        'Fetch EVERY match from a specific matchweek, group stage, or knockout round in ANY club or international competition for any simulated season: scores, xG, possession, shots, shots on target, corners, big chances, MOTM, goal/assist/card/sub events with minutes, player match ratings, and upcoming cycle fixtures.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          year: {
            type: Type.NUMBER,
            description: 'Season year to inspect. Defaults to current season.',
          },
          competition: {
            type: Type.STRING,
            description: 'One of: "league", "champions_cup", "second_champions_cup", "cup" (Club World Cup), "custom_cup", "world_cup", "nations_league", "allover_league", "international", "all". Default "league".',
          },
          leagueCode: {
            type: Type.STRING,
            description: 'League code (e.g. "RPL", "EPL", "RPL2", "EPL2") or custom cup name/shortName/id, or "ALL".',
          },
          matchweek: {
            type: Type.NUMBER,
            description: '1-indexed matchweek/matchday number (e.g. 1, 14, 30) for leagues or World Cup/CWC group weeks.',
          },
          stage: {
            type: Type.STRING,
            description: 'Stage filter for cups/international, e.g. "Group A", "League A A1", "Semis", "Final", "QF", "R16", "R32", "R64".',
          },
          clubFilter: {
            type: Type.STRING,
            description: 'Optional club or nation name substring to filter matches.',
          },
          includeEventsAndRatings: {
            type: Type.BOOLEAN,
            description: 'Include full timeline events (goals/assists/cards/subs) and player match ratings. Defaults true when <=20 matches.',
          },
        },
      },
    },
    {
      name: 'search_matches',
      description:
        'Search matches across current or historical seasons across ALL club & international competitions by club/nation, opponent, player involvement (goal/assist/rating/MOTM), competition, or statistical extremes (biggest margin, highest scoring, biggest xG upset).',
      parameters: {
        type: Type.OBJECT,
        properties: {
          club: { type: Type.STRING, description: 'Filter matches involving this club or nation.' },
          opponent: { type: Type.STRING, description: 'Filter matches also involving this second club or nation.' },
          player: { type: Type.STRING, description: 'Filter matches where this player appeared, scored, assisted, or won MOTM.' },
          competition: { type: Type.STRING, description: 'Optional: "league", "champions_cup", "second_champions_cup", "cup", "world_cup", "nations_league", "allover_league", "international", or custom cup name.' },
          year: { type: Type.NUMBER, description: 'Specific season year to scan. Omit or set allYears=true to scan history.' },
          allYears: { type: Type.BOOLEAN, description: 'Set true to search across all saved historical seasons.' },
          sortBy: {
            type: Type.STRING,
            description: '"most_recent", "biggest_margin", "highest_scoring", "biggest_xg_upset", "most_shots".',
          },
          limit: { type: Type.NUMBER, description: 'Max matches to return (default 15, max 30).' },
        },
      },
    },
    {
      name: 'get_head_to_head',
      description:
        'Compute the full all-time Head-to-Head record across ALL simulated seasons between two clubs, two national teams, OR two players (both as opponents and teammates).',
      parameters: {
        type: Type.OBJECT,
        properties: {
          mode: {
            type: Type.STRING,
            description: '"club", "nation", or "player".',
          },
          entityA: { type: Type.STRING, description: 'First club, nation, or player name.' },
          entityB: { type: Type.STRING, description: 'Second club, nation, or player name.' },
        },
        required: ['mode', 'entityA', 'entityB'],
      },
    },
    {
      name: 'get_season_standings_and_awards',
      description:
        'Fetch complete Tier 1 & Tier 2 league tables, promotion/relegation outcomes, Champions Cup / Second Champions Cup / Club World Cup / Custom Cups / World Cup / European Nations League / Allover World League group tables, upcoming multi-year fixtures, knockout brackets & winners, FIFA rankings, Ballon d\'Or rankings (up to top 100), all league & tournament awards, transfers, injuries, retirements, and headlines for ANY simulated season year.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          year: { type: Type.NUMBER, description: 'Season year. Defaults to current season.' },
          leagueCode: { type: Type.STRING, description: 'Optional specific league code filter for standings.' },
          ballonDorLimit: { type: Type.NUMBER, description: 'Number of Ballon d\'Or candidates to return (5..100, default 25).' },
          includeTransfers: { type: Type.BOOLEAN, description: 'Include season transfers list. Default true.' },
          includeInjuriesAndRetirements: { type: Type.BOOLEAN, description: 'Include notable injuries and retirements. Default true.' },
        },
      },
    },
    {
      name: 'get_records_and_rankings',
      description:
        'Fetch all-time single-season/match records, full career & international leaderboards, FIFA world rankings, global club power rankings, positional rankings (Now or All-Time), or complete historical winners for ANY league, cup, custom cup, international tournament, or award.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          category: {
            type: Type.STRING,
            description: 'One of: "records", "career_leaderboard", "fifa_rankings", "club_power_rankings", "positional_rankings", "competition_history".',
          },
          stat: {
            type: Type.STRING,
            description: 'For career_leaderboard: "goals", "assists", "apps", "motm", "clean_sheets", "saves", "xg", "ballon_dor", "champions_cup_wins", "peak_ovr", "intl_caps", "intl_goals", "intl_assists", "world_cup_wins".',
          },
          position: {
            type: Type.STRING,
            description: 'For positional_rankings: "ALL", "GK", "CB", "LB", "RB", "CDM", "CM", "CAM", "LM", "RM", "LW", "RW", "ST".',
          },
          mode: {
            type: Type.STRING,
            description: 'For positional_rankings: "now" (current active) or "oat" (all-time active + retired).',
          },
          competition: {
            type: Type.STRING,
            description: 'For competition_history: "champions_cup", "second_champions_cup", "cwc", "world_cup", "nations_league", "allover_league", "ballon_dor", league code (e.g. "EPL", "EPL2"), or custom cup name/shortName/id.',
          },
          limit: { type: Type.NUMBER, description: 'Number of rows to return (5..50, default 25).' },
        },
        required: ['category'],
      },
    },
  ];

  app.post('/api/universe-chat', async (req: Request, res: Response) => {
    const apiKeys = getConfiguredGeminiApiKeys();
    if (apiKeys.length === 0) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured. Add your key in Settings > Secrets to chat with the AI Football Desk.',
      });
      return;
    }

    const body = req.body as {
      message?: string;
      history?: Array<{ role: 'user' | 'model'; text: string }>;
      context?: Record<string, unknown>;
      entityDossiers?: Record<string, unknown>;
      conversationContents?: Content[];
      forceFinalAnswer?: boolean;
    } | undefined;

    const isContinuation = Array.isArray(body?.conversationContents) && body.conversationContents.length > 0;
    if (!body || (!isContinuation && (typeof body.message !== 'string' || !body.message.trim()))) {
      res.status(400).json({ error: 'Message or conversationContents is required.' });
      return;
    }

    const facts = body.context || {};
    const dossiers = body.entityDossiers || {};
    const forceFinalAnswer = Boolean(body.forceFinalAnswer);

    const systemInstruction = `You are the candid, sharp-minded AI Football Historian, Tactician, and Universe Oracle for GCFF Studio.
The user is having an open-ended conversation with you about their simulated football universe.

VERIFIED TOP-LEVEL UNIVERSE SNAPSHOT (high-level overview only — use function tools for deep dives!):
${JSON.stringify(facts)}

PRE-MATCHED ENTITY DOSSIERS (if any):
${JSON.stringify(dossiers)}

CRITICAL ANTI-HALLUCINATION & DEEP-DIVE TOOL RULES:
1. You have complete live access to EVERYTHING in the simulation universe across all seasons and menus: player profiles (active, reserve, and retired), all 20 attributes, 5-year OVR rise/fall forecasts, tactical fit, season competition splits, career stats, international call-ups, transfer ledgers, match logs, club squads & division histories (Tier 1 & Tier 2 leagues RPL..SFD & RPL2..SFD2), all 32 national teams & FIFA rankings, awards (Ballon d'Or top 100, Golden Boots, World Cup, European Nations League, Allover World League, Second Champions Cup, 192-club Club World Cup, Custom Cups, league & tier 2 titles), matchday events/ratings, H2H across all years, and all records/rankings.
2. ALWAYS try to get real information via tools or context instead of making facts up. If you are unsure of any stat, player, club, scoreline, or award winner, you MUST call the appropriate tool to query the database. NEVER invent, guess, extrapolate, or fabricate player ratings, match scores, transfer fees, or award winners. Every factual number, name, and result you cite MUST come from either the VERIFIED SNAPSHOT / DOSSIERS or a tool output you just received.
3. ALWAYS call the appropriate tool(s) BEFORE stating specific facts whenever the user asks about:
   - Any specific matchday / matchweek, cup tie, World Cup / ENL / Allover League game, upcoming multi-year international fixtures, match scoreline, xG, goalscorers, cards, or player match ratings -> call \`get_matchday_matches\` or \`search_matches\`.
   - Any player's exact profile, attributes, goal types, international stats/call-ups, OVR trajectory/forecast, season-by-season history, transfer history, or season match log -> call \`get_player_profile\` (or \`search_universe\` first to find matching names).
   - Any club or national team's full squad, manager details, tactical bonus, regional international league (ENL vs Allover World League), league finish history, division history, or match schedule -> call \`get_club_profile\`.
   - Any club-vs-club, nation-vs-nation, or player-vs-player comparison/rivalry -> call \`get_head_to_head\`.
   - Any season's exact standings, custom cup brackets/winners, World Cup / ENL / Allover League tables, or Ballon d'Or ranks beyond top 15 -> call \`get_season_standings_and_awards\`.
   - Any leaderboard, FIFA world rankings, positional ranking, club power ranking, or exact past winners list -> call \`get_records_and_rankings\`.
4. You may call multiple tools in parallel in one turn to gather all needed facts quickly.
5. If a tool returns an error or says a season's detailed matchesDb was not saved, state that clearly and honestly instead of guessing.
6. Conversational style: Respond like a knowledgeable, engaging football pundit & analyst—crisp markdown (**bold** for player/club/nation names, clean bullet points or mini tables for matchdays/comparisons). Adapt response depth to the user's question.`;

    const contents: Content[] = isContinuation
      ? (body.conversationContents as Content[])
      : [
          ...normalizeChatHistory(body.history),
          { role: 'user' as const, parts: [{ text: body.message!.trim() }] },
        ];

    try {
      const outcome = await runWithGeminiFailover(apiKeys, async (ai) => {
        const response = await ai.models.generateContent({
          model: 'gemini-3.1-flash-lite',
          contents,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
            abortSignal: AbortSignal.timeout(20000),
            tools: [{ functionDeclarations: UNIVERSE_FUNCTION_DECLARATIONS }],
            toolConfig: {
              functionCallingConfig: {
                mode: forceFinalAnswer
                  ? FunctionCallingConfigMode.NONE
                  : FunctionCallingConfigMode.AUTO,
              },
            },
          },
        });

        const functionCalls = response.functionCalls;
        if (!forceFinalAnswer && functionCalls && functionCalls.length > 0) {
          const modelContent = response.candidates?.[0]?.content || {
            role: 'model' as const,
            parts: functionCalls.map((fc) => ({ functionCall: fc })),
          };
          return {
            status: 'tool_calls' as const,
            functionCalls,
            modelContent,
            conversationContents: [...contents, modelContent],
          };
        }

        const text = (response.text ?? '').trim();
        if (!text) {
          throw new Error('Gemini returned an empty response.');
        }
        return {
          status: 'final' as const,
          reply: text,
          source: 'gemini' as const,
        };
      });

      res.json(outcome);
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      const finalMessage =
        status === 429 && apiKeys.length > 1
          ? 'Gemini API rate limit or quota reached across all configured keys. Please wait a moment and try again.'
          : message;
      res.status(status).json({ error: finalMessage });
    }
  });

  // Never let /api/* requests fall through to Vite or SPA HTML fallback
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Return JSON for Express body-parser / middleware errors on /api/*
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/api/')) {
      const anyErr = err as { status?: number; statusCode?: number; message?: string };
      const status = anyErr?.statusCode || anyErr?.status || 500;
      res.status(status).json({ error: anyErr?.message || 'Internal server error.' });
      return;
    }
    next(err);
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
