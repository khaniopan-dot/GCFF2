import { loadSeasonBundle } from '../storage/db';
import { getLeagueTier } from '../engine/constants';
import { extractAllMatchesFromDb, type NormalizedSeasonMatch } from './worldAnalytics';
import { ALL_GOAL_TYPES, SPECTACULAR_GOAL_TYPES } from './universeObservatory';
import { unpackShotTypeEntry } from './shotTypeHelpers';
import type { GoalType, MatchesDatabase, MatchResult, StateFile } from '../types/gcff';

export type ShotCompBucket =
  | 'all'
  | 'league'
  | 'tier1'
  | 'tier2'
  | 'champions'
  | 'second_champions'
  | 'domestic_cup'
  | 'cup'
  | 'world_cup'
  | 'international'
  | 'custom'
  | 'friendlies';

export const SHOT_COMP_BUCKET_OPTIONS: Array<{ id: ShotCompBucket; label: string }> = [
  { id: 'all', label: 'All Competitions' },
  { id: 'league', label: 'Domestic Leagues (All)' },
  { id: 'tier1', label: 'Tier 1 Leagues' },
  { id: 'tier2', label: 'Tier 2 Leagues' },
  { id: 'champions', label: 'Champions Cup' },
  { id: 'second_champions', label: '2nd Champions Cup' },
  { id: 'domestic_cup', label: 'Domestic Cups' },
  { id: 'cup', label: 'Club World Cup' },
  { id: 'world_cup', label: 'FIFA World Cup' },
  { id: 'international', label: 'International (All)' },
  { id: 'custom', label: 'Custom Cups' },
  { id: 'friendlies', label: 'Friendlies' },
];

export interface RawShotTypeCounter {
  shots: number;
  onTarget: number;
  trackedGoals: number;
  allDbGoals: number;
}

export interface BucketShotCounts {
  totalMatches: number;
  trackedMatches: number;
  totalShots: number;
  totalSot: number;
  totalGoals: number;
  trackedShots: number;
  trackedSot: number;
  trackedGoals: number;
  byType: Record<GoalType, RawShotTypeCounter>;
}

export interface LeagueShotCounts {
  leagueCode: string;
  tier: 1 | 2;
  totalMatches: number;
  trackedMatches: number;
  totalShots: number;
  totalSot: number;
  totalGoals: number;
  trackedShots: number;
  trackedSot: number;
  trackedGoals: number;
  byType: Record<GoalType, RawShotTypeCounter>;
}

export interface SeasonShotArchive {
  year: number;
  buckets: Record<
    Exclude<ShotCompBucket, 'all' | 'international'>,
    BucketShotCounts
  >;
  byLeague: Record<string, LeagueShotCounts>;
}

export interface ShotTypeBreakdownRow {
  shotType: GoalType;
  isSpectacular: boolean;
  shots: number;
  onTarget: number;
  offTarget: number;
  saved: number;
  goals: number;
  allDbGoals: number;
  wasted: number;
  onTargetPct: number;
  conversionPct: number;
  wastePct: number;
  sharePct: number;
}

export interface LeagueShotIdentityRow {
  leagueCode: string;
  leagueName: string;
  tier: 1 | 2;
  totalMatches: number;
  trackedMatches: number;
  trackedShots: number;
  shotsPerMatch: number;
  onTargetPct: number;
  conversionPct: number;
  spectacleAttemptPct: number;
  longRangeAttemptPct: number;
  mostAttemptedNonRoutine: GoalType | null;
}

export interface AggregatedShotReport {
  seasonsScanned: number[];
  totalMatches: number;
  trackedMatches: number;
  untrackedMatches: number;
  totalShots: number;
  totalSot: number;
  totalGoals: number;
  trackedShots: number;
  trackedSot: number;
  trackedGoals: number;
  trackedWasted: number;
  trackedSaved: number;
  trackedOffTarget: number;
  onTargetPct: number;
  conversionPct: number;
  rows: ShotTypeBreakdownRow[];
  leagueRows: LeagueShotIdentityRow[];
}

function createEmptyTypeMap(): Record<GoalType, RawShotTypeCounter> {
  const out = {} as Record<GoalType, RawShotTypeCounter>;
  for (const gt of ALL_GOAL_TYPES) {
    out[gt] = { shots: 0, onTarget: 0, trackedGoals: 0, allDbGoals: 0 };
  }
  return out;
}

function createEmptyBucket(): BucketShotCounts {
  return {
    totalMatches: 0,
    trackedMatches: 0,
    totalShots: 0,
    totalSot: 0,
    totalGoals: 0,
    trackedShots: 0,
    trackedSot: 0,
    trackedGoals: 0,
    byType: createEmptyTypeMap(),
  };
}

function extractMatchGoalTypeCounts(m: MatchResult): Record<string, number> {
  const out: Record<string, number> = {};
  if (m.goalTypes) {
    for (const side of [m.goalTypes.H, m.goalTypes.A]) {
      if (!side) continue;
      for (const [gt, raw] of Object.entries(side)) {
        const c = raw || 0;
        if (c > 0) out[gt] = (out[gt] || 0) + c;
      }
    }
  }
  if (Object.keys(out).length === 0 && Array.isArray(m.ev) && m.ev.length > 0) {
    for (const ev of m.ev) {
      if (ev[1] === 'G') {
        const gt = ev[5] || 'Open Play';
        out[gt] = (out[gt] || 0) + 1;
      }
    }
  }
  return out;
}

function accumulateMatchIntoBucket(bucket: BucketShotCounts | LeagueShotCounts, m: MatchResult): void {
  const mShots = (m.shots?.[0] || 0) + (m.shots?.[1] || 0);
  const mSot = (m.sot?.[0] || 0) + (m.sot?.[1] || 0);
  const mGoals = (m.hg || 0) + (m.ag || 0);

  bucket.totalMatches += 1;
  bucket.totalShots += mShots;
  bucket.totalSot += mSot;
  bucket.totalGoals += mGoals;

  const goalMap = extractMatchGoalTypeCounts(m);
  for (const [gtRaw, cnt] of Object.entries(goalMap)) {
    const gt = gtRaw as GoalType;
    if (bucket.byType[gt]) {
      bucket.byType[gt].allDbGoals += cnt;
    }
  }

  const hasShotTypesField = Boolean(m.shotTypes);
  let trackedTypeEntries = 0;
  let matchTrackedShots = 0;
  let matchTrackedSot = 0;
  if (m.shotTypes) {
    for (const side of [m.shotTypes.H, m.shotTypes.A]) {
      if (!side) continue;
      for (const [gtRaw, rawEntry] of Object.entries(side)) {
        const gt = gtRaw as GoalType;
        const { shots, onTarget } = unpackShotTypeEntry(rawEntry);
        if (shots <= 0) continue;
        trackedTypeEntries += 1;
        matchTrackedShots += shots;
        matchTrackedSot += onTarget;
        if (bucket.byType[gt]) {
          bucket.byType[gt].shots += shots;
          bucket.byType[gt].onTarget += onTarget;
        }
      }
    }
  }

  // A match is tracked if shotTypes was recorded on it (including valid 0-shot matches with defined shotTypes)
  const isTracked = hasShotTypesField && (trackedTypeEntries > 0 || mShots === 0);
  if (isTracked) {
    bucket.trackedMatches += 1;
    bucket.trackedShots += matchTrackedShots;
    bucket.trackedSot += matchTrackedSot;
    bucket.trackedGoals += mGoals;
    for (const [gtRaw, cnt] of Object.entries(goalMap)) {
      const gt = gtRaw as GoalType;
      if (bucket.byType[gt]) {
        bucket.byType[gt].trackedGoals += cnt;
      }
    }
  }
}

const seasonArchiveWeakCache = new WeakMap<MatchesDatabase, Map<number, SeasonShotArchive>>();
const historicalSeasonShotCache = new Map<string, SeasonShotArchive>();

export function clearHistoricalShotArchiveCache(): void {
  historicalSeasonShotCache.clear();
}

export function summarizeSeasonMatchesShots(
  matchesDb: MatchesDatabase,
  year: number,
  state?: StateFile | null
): SeasonShotArchive {
  const byYr = seasonArchiveWeakCache.get(matchesDb);
  const existing = byYr?.get(year);
  if (existing) return existing;

  const archive: SeasonShotArchive = {
    year,
    buckets: {
      league: createEmptyBucket(),
      tier1: createEmptyBucket(),
      tier2: createEmptyBucket(),
      champions: createEmptyBucket(),
      second_champions: createEmptyBucket(),
      domestic_cup: createEmptyBucket(),
      cup: createEmptyBucket(),
      world_cup: createEmptyBucket(),
      custom: createEmptyBucket(),
      friendlies: createEmptyBucket(),
    },
    byLeague: {},
  };

  // Use extra non-bucketed international slots inside world_cup / friendly buckets?
  // Better: keep nations_league & allover_league inside world_cup bucket ONLY when requested via 'international' — wait:
  // Let's keep world_cup strict and store intlOther separately inside a non-public map? No, even simpler:
  // Let's add intlOther on SeasonShotArchive or keep exact compKinds!
  const allMatches: NormalizedSeasonMatch[] = extractAllMatchesFromDb(matchesDb, year);
  for (const nm of allMatches) {
    const m = nm.match;
    switch (nm.compKind) {
      case 'league': {
        accumulateMatchIntoBucket(archive.buckets.league, m);
        const lgCode = nm.compLabel;
        const tier = getLeagueTier(lgCode, state?.players?.[lgCode]);
        if (tier === 2) accumulateMatchIntoBucket(archive.buckets.tier2, m);
        else accumulateMatchIntoBucket(archive.buckets.tier1, m);

        if (!archive.byLeague[lgCode]) {
          archive.byLeague[lgCode] = {
            leagueCode: lgCode,
            tier,
            totalMatches: 0,
            trackedMatches: 0,
            totalShots: 0,
            totalSot: 0,
            totalGoals: 0,
            trackedShots: 0,
            trackedSot: 0,
            trackedGoals: 0,
            byType: createEmptyTypeMap(),
          };
        }
        accumulateMatchIntoBucket(archive.byLeague[lgCode], m);
        break;
      }
      case 'champions':
        accumulateMatchIntoBucket(archive.buckets.champions, m);
        break;
      case 'second_champions':
        accumulateMatchIntoBucket(archive.buckets.second_champions, m);
        break;
      case 'domestic_cup':
        accumulateMatchIntoBucket(archive.buckets.domestic_cup, m);
        break;
      case 'cup':
        accumulateMatchIntoBucket(archive.buckets.cup, m);
        break;
      case 'world_cup':
        accumulateMatchIntoBucket(archive.buckets.world_cup, m);
        break;
      case 'nations_league':
      case 'allover_league':
        // Store under international extra bucket if needed — let's fold into intlOther via WeakMap or extended field
        break;
      case 'custom':
        accumulateMatchIntoBucket(archive.buckets.custom, m);
        break;
    }
  }

  // Friendlies stored directly on MatchesDatabase
  for (const wkBlock of matchesDb.friendlies || []) {
    for (const m of wkBlock.matches || []) {
      accumulateMatchIntoBucket(archive.buckets.friendlies, m);
    }
  }

  let cacheMap = byYr;
  if (!cacheMap) {
    cacheMap = new Map();
    seasonArchiveWeakCache.set(matchesDb, cacheMap);
  }
  cacheMap.set(year, archive);
  return archive;
}

// Keep a side WeakMap for non-WC international (Nations League + Allover World League) so 'international' & 'all' include 100% of DB matches without distorting 'world_cup'
const intlOtherWeakMap = new WeakMap<SeasonShotArchive, BucketShotCounts>();

function ensureIntlOtherBucket(archive: SeasonShotArchive, matchesDb: MatchesDatabase, year: number): BucketShotCounts {
  const cached = intlOtherWeakMap.get(archive);
  if (cached) return cached;
  const bucket = createEmptyBucket();
  for (const nm of extractAllMatchesFromDb(matchesDb, year)) {
    if (nm.compKind === 'nations_league' || nm.compKind === 'allover_league') {
      accumulateMatchIntoBucket(bucket, nm.match);
    }
  }
  intlOtherWeakMap.set(archive, bucket);
  return bucket;
}

export function summarizeSeasonWithIntl(
  matchesDb: MatchesDatabase,
  year: number,
  state?: StateFile | null
): { archive: SeasonShotArchive; intlOther: BucketShotCounts } {
  const archive = summarizeSeasonMatchesShots(matchesDb, year, state);
  const intlOther = ensureIntlOtherBucket(archive, matchesDb, year);
  return { archive, intlOther };
}

function mergeBucketInto(dest: BucketShotCounts, src: BucketShotCounts): void {
  dest.totalMatches += src.totalMatches;
  dest.trackedMatches += src.trackedMatches;
  dest.totalShots += src.totalShots;
  dest.totalSot += src.totalSot;
  dest.totalGoals += src.totalGoals;
  dest.trackedShots += src.trackedShots;
  dest.trackedSot += src.trackedSot;
  dest.trackedGoals += src.trackedGoals;
  for (const gt of ALL_GOAL_TYPES) {
    const d = dest.byType[gt];
    const s = src.byType[gt];
    d.shots += s.shots;
    d.onTarget += s.onTarget;
    d.trackedGoals += s.trackedGoals;
    d.allDbGoals += s.allDbGoals;
  }
}

export function aggregateShotArchives(
  items: Array<{ archive: SeasonShotArchive; intlOther?: BucketShotCounts }>,
  bucketFilter: ShotCompBucket,
  includeFriendlies: boolean,
  state: StateFile
): AggregatedShotReport {
  const total = createEmptyBucket();
  const leagueMap: Record<string, LeagueShotCounts> = {};
  const seasonsScanned: number[] = [];

  for (const { archive, intlOther } of items) {
    seasonsScanned.push(archive.year);
    if (bucketFilter === 'all') {
      mergeBucketInto(total, archive.buckets.league);
      mergeBucketInto(total, archive.buckets.champions);
      mergeBucketInto(total, archive.buckets.second_champions);
      mergeBucketInto(total, archive.buckets.domestic_cup);
      mergeBucketInto(total, archive.buckets.cup);
      mergeBucketInto(total, archive.buckets.world_cup);
      if (intlOther) mergeBucketInto(total, intlOther);
      mergeBucketInto(total, archive.buckets.custom);
      if (includeFriendlies) mergeBucketInto(total, archive.buckets.friendlies);
    } else if (bucketFilter === 'international') {
      mergeBucketInto(total, archive.buckets.world_cup);
      if (intlOther) mergeBucketInto(total, intlOther);
    } else {
      mergeBucketInto(total, archive.buckets[bucketFilter]);
    }

    if (
      bucketFilter === 'all' ||
      bucketFilter === 'league' ||
      bucketFilter === 'tier1' ||
      bucketFilter === 'tier2'
    ) {
      for (const [lgCode, lgData] of Object.entries(archive.byLeague)) {
        if (bucketFilter === 'tier1' && lgData.tier !== 1) continue;
        if (bucketFilter === 'tier2' && lgData.tier !== 2) continue;
        if (!leagueMap[lgCode]) {
          leagueMap[lgCode] = {
            leagueCode: lgCode,
            tier: lgData.tier,
            totalMatches: 0,
            trackedMatches: 0,
            totalShots: 0,
            totalSot: 0,
            totalGoals: 0,
            trackedShots: 0,
            trackedSot: 0,
            trackedGoals: 0,
            byType: createEmptyTypeMap(),
          };
        }
        const destLg = leagueMap[lgCode];
        destLg.totalMatches += lgData.totalMatches;
        destLg.trackedMatches += lgData.trackedMatches;
        destLg.totalShots += lgData.totalShots;
        destLg.totalSot += lgData.totalSot;
        destLg.totalGoals += lgData.totalGoals;
        destLg.trackedShots += lgData.trackedShots;
        destLg.trackedSot += lgData.trackedSot;
        destLg.trackedGoals += lgData.trackedGoals;
        for (const gt of ALL_GOAL_TYPES) {
          destLg.byType[gt].shots += lgData.byType[gt].shots;
          destLg.byType[gt].onTarget += lgData.byType[gt].onTarget;
          destLg.byType[gt].trackedGoals += lgData.byType[gt].trackedGoals;
          destLg.byType[gt].allDbGoals += lgData.byType[gt].allDbGoals;
        }
      }
    }
  }

  const rows: ShotTypeBreakdownRow[] = ALL_GOAL_TYPES.map((gt) => {
    const c = total.byType[gt];
    const shots = c.shots;
    const onTarget = Math.min(shots, Math.max(c.onTarget, c.trackedGoals));
    const goals = c.trackedGoals;
    const saved = Math.max(0, onTarget - goals);
    const offTarget = Math.max(0, shots - onTarget);
    const wasted = Math.max(0, shots - goals);
    return {
      shotType: gt,
      isSpectacular: SPECTACULAR_GOAL_TYPES.has(gt),
      shots,
      onTarget,
      offTarget,
      saved,
      goals,
      allDbGoals: c.allDbGoals,
      wasted,
      onTargetPct: shots > 0 ? Math.round((onTarget / shots) * 1000) / 10 : 0,
      conversionPct: shots > 0 ? Math.round((goals / shots) * 1000) / 10 : 0,
      wastePct: shots > 0 ? Math.round((wasted / shots) * 1000) / 10 : 0,
      sharePct: total.trackedShots > 0 ? Math.round((shots / total.trackedShots) * 1000) / 10 : 0,
    };
  });

  const leagueRows: LeagueShotIdentityRow[] = Object.values(leagueMap)
    .map((lg) => {
      const denom = lg.trackedShots;
      let specShots = 0;
      let longShots = 0;
      let topNonRoutine: GoalType | null = null;
      let topNonRoutineShots = 0;
      for (const gt of ALL_GOAL_TYPES) {
        const sCnt = lg.byType[gt].shots;
        if (sCnt <= 0) continue;
        if (SPECTACULAR_GOAL_TYPES.has(gt)) specShots += sCnt;
        if (gt === 'Long Shot' || gt === 'Curler') longShots += sCnt;
        if (gt !== 'Open Play' && sCnt > topNonRoutineShots) {
          topNonRoutineShots = sCnt;
          topNonRoutine = gt;
        }
      }
      return {
        leagueCode: lg.leagueCode,
        leagueName: state.players?.[lg.leagueCode]?.name || lg.leagueCode,
        tier: lg.tier,
        totalMatches: lg.totalMatches,
        trackedMatches: lg.trackedMatches,
        trackedShots: lg.trackedShots,
        shotsPerMatch:
          lg.totalMatches > 0 ? Math.round((lg.totalShots / lg.totalMatches) * 10) / 10 : 0,
        onTargetPct:
          denom > 0
            ? Math.round((lg.trackedSot / denom) * 1000) / 10
            : lg.totalShots > 0
            ? Math.round((lg.totalSot / lg.totalShots) * 1000) / 10
            : 0,
        conversionPct:
          denom > 0
            ? Math.round((lg.trackedGoals / denom) * 1000) / 10
            : lg.totalShots > 0
            ? Math.round((lg.totalGoals / lg.totalShots) * 1000) / 10
            : 0,
        spectacleAttemptPct: denom > 0 ? Math.round((specShots / denom) * 1000) / 10 : 0,
        longRangeAttemptPct: denom > 0 ? Math.round((longShots / denom) * 1000) / 10 : 0,
        mostAttemptedNonRoutine: topNonRoutine,
      };
    })
    .filter((r) => r.totalMatches > 0)
    .sort((a, b) => b.trackedShots - a.trackedShots || b.shotsPerMatch - a.shotsPerMatch);

  const trackedSaved = Math.max(0, total.trackedSot - total.trackedGoals);
  const trackedOffTarget = Math.max(0, total.trackedShots - total.trackedSot);
  const trackedWasted = Math.max(0, total.trackedShots - total.trackedGoals);

  return {
    seasonsScanned: seasonsScanned.sort((a, b) => a - b),
    totalMatches: total.totalMatches,
    trackedMatches: total.trackedMatches,
    untrackedMatches: Math.max(0, total.totalMatches - total.trackedMatches),
    totalShots: total.totalShots,
    totalSot: total.totalSot,
    totalGoals: total.totalGoals,
    trackedShots: total.trackedShots,
    trackedSot: total.trackedSot,
    trackedGoals: total.trackedGoals,
    trackedWasted,
    trackedSaved,
    trackedOffTarget,
    onTargetPct:
      total.trackedShots > 0
        ? Math.round((total.trackedSot / total.trackedShots) * 1000) / 10
        : total.totalShots > 0
        ? Math.round((total.totalSot / total.totalShots) * 1000) / 10
        : 0,
    conversionPct:
      total.trackedShots > 0
        ? Math.round((total.trackedGoals / total.trackedShots) * 1000) / 10
        : total.totalShots > 0
        ? Math.round((total.totalGoals / total.totalShots) * 1000) / 10
        : 0,
    rows,
    leagueRows,
  };
}

export async function loadMultiSeasonShotArchives(params: {
  saveId?: string;
  years: number[];
  currentYear: number;
  currentMatchesDb: MatchesDatabase | null;
  currentState: StateFile;
  onProgress?: (done: number, total: number, yr: number) => void;
  signal?: AbortSignal;
}): Promise<Array<{ archive: SeasonShotArchive; intlOther?: BucketShotCounts }>> {
  const { saveId, years, currentYear, currentMatchesDb, currentState, onProgress, signal } = params;
  const targetYears = years.length > 0 ? [...years].sort((a, b) => b - a) : [currentYear];
  const results: Array<{ archive: SeasonShotArchive; intlOther?: BucketShotCounts }> = [];

  for (let i = 0; i < targetYears.length; i++) {
    if (signal?.aborted) break;
    const yr = targetYears[i];
    onProgress?.(i, targetYears.length, yr);

    if (yr === currentYear && currentMatchesDb) {
      results.push(summarizeSeasonWithIntl(currentMatchesDb, yr, currentState));
    } else if (saveId) {
      const cacheKey = `${saveId}::${yr}::shot_archive`;
      const cachedArch = historicalSeasonShotCache.get(cacheKey);
      const cachedIntl = cachedArch ? intlOtherWeakMap.get(cachedArch) : undefined;
      if (cachedArch) {
        results.push({ archive: cachedArch, intlOther: cachedIntl });
      } else {
        const bundle = await loadSeasonBundle(saveId, yr);
        if (signal?.aborted) break;
        if (bundle?.matchesDb) {
          const item = summarizeSeasonWithIntl(bundle.matchesDb, yr, bundle.state || currentState);
          historicalSeasonShotCache.set(cacheKey, item.archive);
          results.push(item);
        }
      }
    }
    onProgress?.(i + 1, targetYears.length, yr);
  }

  return results;
}
