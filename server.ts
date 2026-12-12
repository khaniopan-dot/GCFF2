import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type EnhanceMomentKind = 'iconic_goal' | 'historical_match';

interface EnhanceMomentBody {
  kind?: EnhanceMomentKind;
  payload?: Record<string, unknown>;
}

const FOLKLORE_SYSTEM_INSTRUCTION = `You are a concise, authoritative football archivist and historian for GCFF Studio.
Your job is to take an already-recorded football moment (either a rare documented iconic goal or a historical match hattrick / landmark performance from this universe, including past years) and write a vivid, authentic historical chronicle for the archive.

Strict rules:
- Ground EVERY name, club, opponent, scoreline, competition, stage, year, calendar week (Wk), minute, goal type, and defender name strictly in the supplied JSON payload.
- NEVER invent players, clubs, scores, years, defenders, awards, or stats not present in the payload.
- For iconic_goal: highlight the stage/competition, how the scorer beat the named defenders (especially any named top defender of that era), the goal type, and why this goal endures in club/world folklore. Keep enhancedText to 2-4 crisp, evocative sentences.
- For historical_match: bring the hattrick / landmark performance back to life with exact year, week, competition, match scoreline, and the scorer's impact. Keep enhancedText to 2-4 crisp, evocative sentences.
- Return a short punchy headline (max 10 words) and enhancedText.`;

function extractErrorDetails(err: unknown): { status: number; message: string } {
  const anyErr = err as {
    status?: number;
    code?: number;
    message?: string;
    error?: { code?: number; message?: string; status?: string };
  };
  let status =
    (typeof anyErr?.status === 'number' && anyErr.status >= 400 && anyErr.status < 600 && anyErr.status) ||
    (typeof anyErr?.code === 'number' && anyErr.code >= 400 && anyErr.code < 600 && anyErr.code) ||
    (typeof anyErr?.error?.code === 'number' && anyErr.error.code >= 400 && anyErr.error.code < 600 && anyErr.error.code) ||
    500;
  let rawMessage = anyErr?.error?.message || anyErr?.message || 'Unknown error communicating with Gemini API.';

  if (typeof rawMessage === 'string' && rawMessage.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(rawMessage) as {
        error?: { code?: number; message?: string; status?: string };
        message?: string;
      };
      if (parsed?.error?.message) {
        rawMessage = parsed.error.message;
      } else if (parsed?.message) {
        rawMessage = parsed.message;
      }
      if (typeof parsed?.error?.code === 'number' && parsed.error.code >= 400 && parsed.error.code < 600) {
        status = parsed.error.code;
      }
    } catch {
      // keep rawMessage
    }
  }

  if (
    anyErr instanceof Error &&
    (anyErr.name === 'TimeoutError' || anyErr.name === 'AbortError' || rawMessage.toLowerCase().includes('timed out'))
  ) {
    return {
      status: 504,
      message: 'Gemini API took too long to respond. Please try again.',
    };
  }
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

function getSingleGeminiApiKey(): string | null {
  const raw = process.env.GEMINI_API_KEY?.trim() || '';
  if (!raw) return null;
  if (raw === 'MY_GEMINI_API_KEY' || raw === 'YOUR_API_KEY' || raw === 'your_api_key_here') return null;
  if (/^(true|false|null|undefined)$/i.test(raw) || /^https?:\/\//i.test(raw)) return null;
  return raw;
}

async function enhanceIconicMoment(
  apiKey: string,
  kind: EnhanceMomentKind,
  payload: Record<string, unknown>
): Promise<{ headline: string; enhancedText: string }> {
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: 22000,
      retryOptions: { attempts: 1 },
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const prompt = [
    `Moment category: ${kind}`,
    'Create a grounded historical chronicle strictly from this recorded data:',
    JSON.stringify(payload),
  ].join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction: FOLKLORE_SYSTEM_INSTRUCTION,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      abortSignal: AbortSignal.timeout(20000),
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          headline: {
            type: Type.STRING,
            description: 'Short punchy historical headline (max 10 words) grounded in the event.',
          },
          enhancedText: {
            type: Type.STRING,
            description: 'Vivid 2-4 sentence folklore narrative grounded strictly in the provided facts.',
          },
        },
        required: ['headline', 'enhancedText'],
      },
    },
  });

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('Gemini returned an empty chronicle.');
  }

  const parsed = JSON.parse(rawText) as { headline?: string; enhancedText?: string };
  const headline = typeof parsed.headline === 'string' ? parsed.headline.trim() : '';
  const enhancedText = typeof parsed.enhancedText === 'string' ? parsed.enhancedText.trim() : '';
  if (!headline || !enhancedText) {
    throw new Error('Gemini returned an incomplete folklore response.');
  }
  return { headline, enhancedText };
}

async function startServer() {
  const app = express();
  app.use('/api', (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/enhance-iconic-moment', async (req: Request, res: Response) => {
    const apiKey = getSingleGeminiApiKey();
    if (!apiKey) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to enhance historical folklore.',
      });
      return;
    }

    const body = req.body as EnhanceMomentBody | undefined;
    if (
      !body ||
      (body.kind !== 'iconic_goal' && body.kind !== 'historical_match') ||
      !body.payload ||
      typeof body.payload !== 'object'
    ) {
      res.status(400).json({
        error: 'Invalid request: kind ("iconic_goal" | "historical_match") and payload object are required.',
      });
      return;
    }

    try {
      const result = await enhanceIconicMoment(apiKey, body.kind, body.payload);
      res.json(result);
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      res.status(status).json({ error: message });
    }
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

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
  if (process.env.NODE_ENV !== 'production') {
    return 3000;
  }
  return Number(process.env.PORT) || 3000;
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
