import { buildYearbookDigest, renderYearbookText } from './digest';
import { generateWorld, migrateState } from './generator';
import { simulateSeason } from './simulator';
import {
  advanceWeeks,
  initializeLiveSeason,
  simulateSingleWeek,
  startNextSeasonFromWeek52,
  type WeeklyAdvanceMode,
  type WeeklyAdvanceOutput,
} from './weeklySimulator';
import type { WorkerRequest, WorkerResponse } from './simWorker';
import type { MatchesDatabase, SeasonBundle, StateFile, YearbookDigest } from '../types/gcff';

export interface EnginePayload {
  state: StateFile;
  matchesDb: MatchesDatabase | null;
  digest: YearbookDigest;
  yearbookText: string;
  migratedCount?: number;
}

let workerInstance: Worker | null = null;

function getWorker(): Worker | null {
  if (typeof Worker === 'undefined') return null;
  if (!workerInstance) {
    try {
      workerInstance = new Worker(new URL('./simWorker.ts', import.meta.url), { type: 'module' });
    } catch {
      return null;
    }
  }
  return workerInstance;
}

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
type WorkerRequestPayload = DistributiveOmit<WorkerRequest, 'id'>;

function runInWorker<T>(
  req: WorkerRequestPayload,
  onProgress?: (stage: string, pct: number) => void
): Promise<T> | null {
  const worker = getWorker();
  if (!worker) return null;

  const id = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  return new Promise<T>((resolve, reject) => {
    const handler = (ev: MessageEvent<WorkerResponse>) => {
      const msg = ev.data;
      if (msg.id !== id) return;
      if (msg.type === 'PROGRESS') {
        onProgress?.(msg.stage, msg.pct);
      } else if (msg.type === 'DONE') {
        worker.removeEventListener('message', handler);
        worker.removeEventListener('error', errorHandler);
        resolve(msg.payload as T);
      } else if (msg.type === 'ERROR') {
        worker.removeEventListener('message', handler);
        worker.removeEventListener('error', errorHandler);
        reject(new Error(msg.message));
      }
    };
    const errorHandler = (err: ErrorEvent) => {
      worker.removeEventListener('message', handler);
      worker.removeEventListener('error', errorHandler);
      reject(new Error(err.message || 'Worker execution error'));
    };
    worker.addEventListener('message', handler);
    worker.addEventListener('error', errorHandler);
    worker.postMessage({ ...req, id } as WorkerRequest);
  });
}

export async function runGenerateWorld(
  season: number,
  seed?: number | null,
  onProgress?: (stage: string, pct: number) => void
): Promise<EnginePayload> {
  const promise = runInWorker<EnginePayload>({ type: 'GENERATE_WORLD', season, seed }, onProgress);
  if (promise) return promise;

  onProgress?.('Building 96 Clubs & Rosters', 40);
  const state = generateWorld(season, seed);
  const initialized = initializeLiveSeason(state, season, seed);
  onProgress?.('Complete', 100);
  return {
    state: initialized.state,
    matchesDb: initialized.matchesDb,
    digest: initialized.digest,
    yearbookText: initialized.yearbookText,
  };
}

export async function runSimulateSeason(
  prevState: StateFile,
  targetSeason?: number,
  seed?: number | null,
  onProgress?: (stage: string, pct: number) => void
): Promise<EnginePayload> {
  const promise = runInWorker<EnginePayload>(
    { type: 'SIMULATE_SEASON', prevState, targetSeason, seed },
    onProgress
  );
  if (promise) return promise;

  return simulateSeason(prevState, targetSeason, seed, onProgress);
}

export async function runBuildDigest(
  state: StateFile,
  matchesDb: MatchesDatabase | null
): Promise<EnginePayload> {
  const promise = runInWorker<EnginePayload>({ type: 'BUILD_DIGEST', state, matchesDb });
  if (promise) return promise;

  const { state: migrated, migratedCount } = migrateState(state);
  const digest = buildYearbookDigest(migrated, matchesDb);
  const yearbookText = renderYearbookText(migrated, matchesDb, digest);
  return { state: migrated, matchesDb, digest, yearbookText, migratedCount };
}

export async function runInitWeeklySeason(
  prevState: StateFile,
  targetSeason?: number,
  seed?: number | null
): Promise<SeasonBundle> {
  const promise = runInWorker<SeasonBundle>({ type: 'INIT_WEEKLY_SEASON', prevState, targetSeason, seed });
  if (promise) return promise;
  return initializeLiveSeason(prevState, targetSeason, seed);
}

export async function runSimulateWeek(
  bundle: SeasonBundle,
  seed?: number | null
): Promise<SeasonBundle> {
  const promise = runInWorker<SeasonBundle>({ type: 'SIM_WEEK', bundle, seed });
  if (promise) return promise;
  return simulateSingleWeek(bundle, seed);
}

export async function runAdvanceWeeks(
  bundle: SeasonBundle,
  mode: WeeklyAdvanceMode,
  count?: number,
  seed?: number | null,
  onProgress?: (stage: string, pct: number) => void
): Promise<WeeklyAdvanceOutput> {
  const promise = runInWorker<WeeklyAdvanceOutput>(
    { type: 'ADVANCE_WEEKS', bundle, mode, count, seed },
    onProgress
  );
  if (promise) return promise;
  return advanceWeeks(bundle, { mode, count }, seed, onProgress);
}

export async function runRolloverSeason(
  bundle: SeasonBundle,
  seed?: number | null
): Promise<SeasonBundle> {
  const promise = runInWorker<SeasonBundle>({ type: 'ROLLOVER_SEASON', bundle, seed });
  if (promise) return promise;
  return startNextSeasonFromWeek52(bundle, seed);
}
