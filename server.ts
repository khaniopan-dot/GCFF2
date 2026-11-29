import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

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
    model: 'gemini-4-hydrogen',
    contents: userPrompt,
    config: {
      systemInstruction: SEASON_TALK_SYSTEM_INSTRUCTION,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      abortSignal: AbortSignal.timeout(22000),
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
  app.use(express.json({ limit: '6mb' }));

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
    } | undefined;

    if (!body || typeof body.message !== 'string' || !body.message.trim()) {
      res.status(400).json({ error: 'Message is required.' });
      return;
    }

    const userMessage = body.message.trim();
    const facts = body.context || {};
    const dossiers = body.entityDossiers || {};

    const systemInstruction = `You are the candid, sharp-minded AI Football Historian, Tactician, and Universe Oracle for GCFF Studio.
The user is having a free, open-ended conversation with you about their simulated football universe.

VERIFIED UNIVERSE ARCHIVE:
${JSON.stringify(facts)}

TARGETED PLAYER, CLUB & SEASON DOSSIERS (matched to the conversation):
${JSON.stringify(dossiers)}

How to converse:
1. Respond like a genuine, intelligent football pundit and analyst—natural, thoughtful, conversational, and adaptable to whatever the user asks (open-ended tactical debates, hypothetical head-to-heads, scouting opinions, Ballon d'Or arguments, deep stat breakdowns, storytelling, follow-up questions, or casual football banter).
2. Avoid canned or repetitive template openers. Answer the exact question asked, directly and engagingly.
3. Ground every factual claim (player names, clubs, managers, formations, stats, scores, trophies, records, years) strictly in the VERIFIED UNIVERSE ARCHIVE and TARGETED DOSSIERS provided above. Never invent players, clubs, scores, or stats that aren't in the data.
4. If the user asks about a specific player, club, or match detail that is not present in the provided archive/dossiers, say so transparently and offer what related data IS available in the archive.
5. Use clean markdown (**bold** for emphasis and player/club names, bullet points for comparisons) when helpful, and keep normal replies crisp and readable (expand only when the user asks for a deep dive).`;

    const normalizedHistory = normalizeChatHistory(body.history);

    try {
      const replyText = await runWithGeminiFailover(apiKeys, async (ai) => {
        const chat = ai.chats.create({
          model: 'gemini-4-hydrogen',
          history: normalizedHistory,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            abortSignal: AbortSignal.timeout(22000),
          },
        });

        const response = await chat.sendMessage({ message: userMessage });
        const text = (response.text ?? '').trim();
        if (!text) {
          throw new Error('Gemini returned an empty response.');
        }
        return text;
      });

      res.json({ reply: replyText, source: 'gemini' });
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
