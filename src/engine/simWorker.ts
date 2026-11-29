import { buildYearbookDigest, renderYearbookText } from './digest';
import { generateWorld, migrateState } from './generator';
import { simulateSeason } from './simulator';
import type { MatchesDatabase, StateFile } from '../types/gcff';

export type WorkerRequest =
  | {
      id: string;
      type: 'GENERATE_WORLD';
      season: number;
      seed?: number | null;
    }
  | {
      id: string;
      type: 'SIMULATE_SEASON';
      prevState: StateFile;
      targetSeason?: number;
      seed?: number | null;
    }
  | {
      id: string;
      type: 'BUILD_DIGEST';
      state: StateFile;
      matchesDb: MatchesDatabase | null;
    };

export type WorkerResponse =
  | { id: string; type: 'PROGRESS'; stage: string; pct: number }
  | { id: string; type: 'DONE'; payload: unknown }
  | { id: string; type: 'ERROR'; message: string };

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;
  try {
    if (msg.type === 'GENERATE_WORLD') {
      self.postMessage({ id: msg.id, type: 'PROGRESS', stage: 'Building 96 Clubs & Rosters', pct: 35 } satisfies WorkerResponse);
      const state = generateWorld(msg.season, msg.seed);
      self.postMessage({ id: msg.id, type: 'PROGRESS', stage: 'Indexing Players & Yearbook', pct: 85 } satisfies WorkerResponse);
      const digest = buildYearbookDigest(state, null);
      const yearbookText = renderYearbookText(state, null, digest);
      self.postMessage({
        id: msg.id,
        type: 'DONE',
        payload: { state, matchesDb: null, digest, yearbookText },
      } satisfies WorkerResponse);
    } else if (msg.type === 'SIMULATE_SEASON') {
      const result = simulateSeason(msg.prevState, msg.targetSeason, msg.seed, (stage, pct) => {
        self.postMessage({ id: msg.id, type: 'PROGRESS', stage, pct } satisfies WorkerResponse);
      });
      self.postMessage({ id: msg.id, type: 'DONE', payload: result } satisfies WorkerResponse);
    } else if (msg.type === 'BUILD_DIGEST') {
      const { state, migratedCount } = migrateState(msg.state);
      const digest = buildYearbookDigest(state, msg.matchesDb);
      const yearbookText = renderYearbookText(state, msg.matchesDb, digest);
      self.postMessage({
        id: msg.id,
        type: 'DONE',
        payload: { state, matchesDb: msg.matchesDb, digest, yearbookText, migratedCount },
      } satisfies WorkerResponse);
    }
  } catch (err) {
    self.postMessage({
      id: msg.id,
      type: 'ERROR',
      message: err instanceof Error ? err.message : 'Simulation worker failed',
    } satisfies WorkerResponse);
  }
};
