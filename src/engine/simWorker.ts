import { buildYearbookDigest, renderYearbookText } from './digest';
import { generateWorld, migrateState } from './generator';
import { simulateSeason } from './simulator';
import {
  advanceWeeks,
  initializeLiveSeason,
  simulateSingleWeek,
  startNextSeasonFromWeek52,
  type WeeklyAdvanceMode,
} from './weeklySimulator';
import type { MatchesDatabase, SeasonBundle, StateFile } from '../types/gcff';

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
    }
  | {
      id: string;
      type: 'INIT_WEEKLY_SEASON';
      prevState: StateFile;
      targetSeason?: number;
      seed?: number | null;
    }
  | {
      id: string;
      type: 'SIM_WEEK';
      bundle: SeasonBundle;
      seed?: number | null;
    }
  | {
      id: string;
      type: 'ADVANCE_WEEKS';
      bundle: SeasonBundle;
      mode: WeeklyAdvanceMode;
      count?: number;
      seed?: number | null;
    }
  | {
      id: string;
      type: 'ROLLOVER_SEASON';
      bundle: SeasonBundle;
      seed?: number | null;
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
      const rawState = generateWorld(msg.season, msg.seed);
      self.postMessage({ id: msg.id, type: 'PROGRESS', stage: 'Scheduling Season Calendar & Fixtures', pct: 80 } satisfies WorkerResponse);
      const initialized = initializeLiveSeason(rawState, msg.season, msg.seed);
      self.postMessage({
        id: msg.id,
        type: 'DONE',
        payload: {
          state: initialized.state,
          matchesDb: initialized.matchesDb,
          digest: initialized.digest,
          yearbookText: initialized.yearbookText,
        },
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
    } else if (msg.type === 'INIT_WEEKLY_SEASON') {
      const initialized = initializeLiveSeason(msg.prevState, msg.targetSeason, msg.seed);
      self.postMessage({ id: msg.id, type: 'DONE', payload: initialized } satisfies WorkerResponse);
    } else if (msg.type === 'SIM_WEEK') {
      const nextBundle = simulateSingleWeek(msg.bundle, msg.seed);
      self.postMessage({ id: msg.id, type: 'DONE', payload: nextBundle } satisfies WorkerResponse);
    } else if (msg.type === 'ADVANCE_WEEKS') {
      const output = advanceWeeks(
        msg.bundle,
        { mode: msg.mode, count: msg.count },
        msg.seed,
        (stage, pct) => {
          self.postMessage({ id: msg.id, type: 'PROGRESS', stage, pct } satisfies WorkerResponse);
        }
      );
      self.postMessage({ id: msg.id, type: 'DONE', payload: output } satisfies WorkerResponse);
    } else if (msg.type === 'ROLLOVER_SEASON') {
      const rolled = startNextSeasonFromWeek52(msg.bundle, msg.seed);
      self.postMessage({ id: msg.id, type: 'DONE', payload: rolled } satisfies WorkerResponse);
    }
  } catch (err) {
    self.postMessage({
      id: msg.id,
      type: 'ERROR',
      message: err instanceof Error ? err.message : 'Simulation worker failed',
    } satisfies WorkerResponse);
  }
};
