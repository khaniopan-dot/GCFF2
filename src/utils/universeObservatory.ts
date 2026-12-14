import { getLeagueTier } from '../engine/constants';
import { careerWithSeason, playerAvgRating } from '../engine/generator';
import { extractAllMatchesFromDb } from './worldAnalytics';
import { mergeShotTypeMaps, unpackShotTypeEntry } from './shotTypeHelpers';
import type {
  GoalType,
  IconicGoalRecord,
  LoanAgreementRecord,
  MatchesDatabase,
  MatchResult,
  Player,
  ShotTypeEntry,
  StateFile,
  YearbookDigest,
} from '../types/gcff';

export const ALL_GOAL_TYPES: GoalType[] = [
  'Open Play',
  'Counter',
  'Header',
  'Long Shot',
  'Curler',
  'Near-Post Blast',
  'Volley',
  'Chip',
  'Tap-In',
  'Free Kick',
  'Solo Run',
  'Acrobatic',
  'Bicycle Kick',
  'Direct Corner',
  'Penalty',
];

export const SPECTACULAR_GOAL_TYPES = new Set<GoalType>([
  'Bicycle Kick',
  'Acrobatic',
  'Volley',
  'Solo Run',
  'Curler',
  'Long Shot',
  'Free Kick',
  'Chip',
  'Direct Corner',
]);

// ---------------------------------------------------------------------------
// 1. MILESTONE WATCH & RECORD CHASES
// ---------------------------------------------------------------------------

export type MilestoneCategory = 'goals' | 'assists' | 'apps' | 'clean_sheets' | 'caps';

export interface RecordChaserEntry {
  id: string;
  name: string;
  club: string;
  league: string;
  position: string;
  age: number;
  overall: number;
  status: 'active' | 'retired';
  value: number;
  gap: number;
  seasonDelta: number;
  estSeasonsLeft: number | null;
}

export interface RecordChaseTrack {
  key: 'goals' | 'assists' | 'apps' | 'clean_sheets' | 'intl_caps' | 'intl_goals' | 'ballon_dor';
  label: string;
  unit: string;
  holder: RecordChaserEntry | null;
  chasers: RecordChaserEntry[];
}

export interface ImminentMilestoneItem {
  id: string;
  playerName: string;
  playerId: string;
  club: string;
  league: string;
  tier: 1 | 2;
  position: string;
  age: number;
  overall: number;
  category: MilestoneCategory;
  categoryLabel: string;
  current: number;
  target: number;
  remaining: number;
  progressPct: number;
  seasonGain: number;
  priority: number;
}

export interface MilestoneWatchReport {
  recordChases: RecordChaseTrack[];
  imminentMilestones: ImminentMilestoneItem[];
}

const MILESTONE_THRESHOLDS: Record<MilestoneCategory, number[]> = {
  goals: [25, 50, 100, 150, 200, 250, 300, 350, 400, 500, 600, 700, 800],
  assists: [25, 50, 100, 150, 200, 250, 300],
  apps: [50, 100, 150, 200, 300, 400, 500, 600, 700, 800, 900, 1000],
  clean_sheets: [25, 50, 100, 150, 200, 250, 300],
  caps: [25, 50, 100, 125, 150, 175, 200],
};

const MILESTONE_CAT_LABELS: Record<MilestoneCategory, string> = {
  goals: 'Career Goals',
  assists: 'Career Assists',
  apps: 'Career Apps',
  clean_sheets: 'Clean Sheets',
  caps: "Int'l Caps",
};

function computeNextThreshold(current: number, thresholds: number[]): number | null {
  for (const t of thresholds) {
    if (current < t) return t;
  }
  return null;
}

const milestoneWatchCache = new WeakMap<StateFile, MilestoneWatchReport>();

export function computeMilestoneWatch(
  state: StateFile,
  _digest?: YearbookDigest | null
): MilestoneWatchReport {
  const cachedReport = milestoneWatchCache.get(state);
  if (cachedReport) return cachedReport;

  interface UnifiedCareerCandidate {
    id: string;
    name: string;
    club: string;
    league: string;
    tier: 1 | 2;
    position: string;
    age: number;
    overall: number;
    status: 'active' | 'retired';
    goals: number;
    assists: number;
    apps: number;
    cleanSheets: number;
    ballonDor: number;
    intlCaps: number;
    intlGoals: number;
    seasonGoals: number;
    seasonAssists: number;
    seasonApps: number;
    seasonCleanSheets: number;
    seasonIntlCaps: number;
    seasonIntlGoals: number;
    seasonsPlayed: number;
  }

  const allCandidates: UnifiedCareerCandidate[] = [];
  const imminentMilestones: ImminentMilestoneItem[] = [];

  for (const [lgCode, lgInfo] of Object.entries(state.players || {})) {
    const tier = getLeagueTier(lgCode, lgInfo);
    for (const [cname, club] of Object.entries(lgInfo.clubs || {})) {
      for (const p of club.players || []) {
        const cw = careerWithSeason(p);
        const s = p.season_stats;
        const ist = p.internationalStats;
        const sist = p.seasonInternationalStats;
        const pid = p.id || p.name;

        const cand: UnifiedCareerCandidate = {
          id: pid,
          name: p.name,
          club: cname,
          league: lgCode,
          tier,
          position: p.position,
          age: p.age,
          overall: p.overall,
          status: 'active',
          goals: cw.goals || 0,
          assists: cw.assists || 0,
          apps: cw.apps || 0,
          cleanSheets: cw.clean_sheets || 0,
          ballonDor: cw.ballon_dor_wins || 0,
          intlCaps: ist?.caps || 0,
          intlGoals: ist?.goals || 0,
          seasonGoals: s?.goals || 0,
          seasonAssists: s?.assists || 0,
          seasonApps: s?.apps || 0,
          seasonCleanSheets: s?.clean_sheets || 0,
          seasonIntlCaps: sist?.apps || 0,
          seasonIntlGoals: sist?.goals || 0,
          seasonsPlayed: Math.max(1, cw.seasons || 1),
        };
        allCandidates.push(cand);

        // Scan imminent career milestones for active players
        const checkMilestone = (
          cat: MilestoneCategory,
          current: number,
          seasonGain: number,
          maxWindowRatio = 0.22
        ) => {
          if (current <= 0) return;
          const target = computeNextThreshold(current, MILESTONE_THRESHOLDS[cat]);
          if (!target) return;
          const remaining = target - current;
          const maxRemaining = Math.max(4, Math.ceil(target * maxWindowRatio));
          if (remaining > maxRemaining) return;
          const prevTarget =
            MILESTONE_THRESHOLDS[cat].filter((t) => t < target).pop() ?? 0;
          const span = Math.max(1, target - prevTarget);
          const progressPct = Math.min(
            99,
            Math.max(5, Math.round(((current - prevTarget) / span) * 100))
          );
          const closenessBonus = (1 - remaining / (maxRemaining + 1)) * 45;
          const magnitudeBonus = Math.min(45, target * 0.12);
          const ovrBonus = Math.max(0, p.overall - 68) * 0.6;
          imminentMilestones.push({
            id: `${cat}-${pid}-${target}`,
            playerName: p.name,
            playerId: pid,
            club: cname,
            league: lgCode,
            tier,
            position: p.position,
            age: p.age,
            overall: p.overall,
            category: cat,
            categoryLabel: MILESTONE_CAT_LABELS[cat],
            current,
            target,
            remaining,
            progressPct,
            seasonGain,
            priority: Math.round(closenessBonus + magnitudeBonus + ovrBonus),
          });
        };

        checkMilestone('goals', cand.goals, cand.seasonGoals, 0.2);
        checkMilestone('assists', cand.assists, cand.seasonAssists, 0.22);
        checkMilestone('apps', cand.apps, cand.seasonApps, 0.14);
        if (p.position === 'GK') {
          checkMilestone('clean_sheets', cand.cleanSheets, cand.seasonCleanSheets, 0.22);
        }
        if (!p.internationalRetired) {
          checkMilestone('caps', cand.intlCaps, cand.seasonIntlCaps, 0.2);
        }
      }
    }
  }

  for (const rp of state.retired_players || []) {
    const c = rp.career_stats;
    const ist = rp.internationalStats;
    allCandidates.push({
      id: rp.id || rp.name,
      name: rp.name,
      club: rp.club_at_retirement,
      league: rp.league_at_retirement,
      tier: getLeagueTier(rp.league_at_retirement, state.players?.[rp.league_at_retirement]),
      position: rp.position,
      age: rp.age_at_retirement,
      overall: rp.peak_overall ?? rp.overall_at_retirement,
      status: 'retired',
      goals: c?.goals || 0,
      assists: c?.assists || 0,
      apps: c?.apps || 0,
      cleanSheets: c?.clean_sheets || 0,
      ballonDor: c?.ballon_dor_wins || 0,
      intlCaps: ist?.caps || 0,
      intlGoals: ist?.goals || 0,
      seasonGoals: 0,
      seasonAssists: 0,
      seasonApps: 0,
      seasonCleanSheets: 0,
      seasonIntlCaps: 0,
      seasonIntlGoals: 0,
      seasonsPlayed: Math.max(1, c?.seasons || 1),
    });
  }

  const buildTrack = (
    key: RecordChaseTrack['key'],
    label: string,
    unit: string,
    getVal: (c: UnifiedCareerCandidate) => number,
    getSeasonRate: (c: UnifiedCareerCandidate) => number
  ): RecordChaseTrack => {
    const sorted = [...allCandidates]
      .filter((c) => getVal(c) > 0)
      .sort((a, b) => getVal(b) - getVal(a) || b.overall - a.overall);
    const top = sorted[0] ?? null;
    const topVal = top ? getVal(top) : 0;

    const toEntry = (c: UnifiedCareerCandidate): RecordChaserEntry => {
      const val = getVal(c);
      const gap = Math.max(0, topVal - val);
      const rate = getSeasonRate(c);
      const estSeasonsLeft =
        c.status === 'active' && gap > 0 && rate >= 0.5
          ? Math.max(1, Math.ceil(gap / rate))
          : null;
      return {
        id: c.id,
        name: c.name,
        club: c.club,
        league: c.league,
        position: c.position,
        age: c.age,
        overall: c.overall,
        status: c.status,
        value: val,
        gap,
        seasonDelta: Math.round(rate * 10) / 10,
        estSeasonsLeft,
      };
    };

    const activeChasers = sorted
      .filter((c) => c.status === 'active' && (!top || c.id !== top.id))
      .slice(0, 3)
      .map(toEntry);

    return {
      key,
      label,
      unit,
      holder: top ? toEntry(top) : null,
      chasers: activeChasers,
    };
  };

  const recordChases: RecordChaseTrack[] = [
    buildTrack(
      'goals',
      'All-Time Top Scorer',
      'goals',
      (c) => c.goals,
      (c) => (c.seasonGoals > 0 ? c.seasonGoals : c.goals / c.seasonsPlayed)
    ),
    buildTrack(
      'assists',
      'All-Time Assists King',
      'assists',
      (c) => c.assists,
      (c) => (c.seasonAssists > 0 ? c.seasonAssists : c.assists / c.seasonsPlayed)
    ),
    buildTrack(
      'apps',
      'Appearance Ironman',
      'apps',
      (c) => c.apps,
      (c) => (c.seasonApps > 0 ? c.seasonApps : c.apps / c.seasonsPlayed)
    ),
    buildTrack(
      'clean_sheets',
      'Clean Sheet Wall',
      'CS',
      (c) => c.cleanSheets,
      (c) => (c.seasonCleanSheets > 0 ? c.seasonCleanSheets : c.cleanSheets / c.seasonsPlayed)
    ),
    buildTrack(
      'intl_caps',
      "Int'l Caps Legend",
      'caps',
      (c) => c.intlCaps,
      (c) => (c.seasonIntlCaps > 0 ? c.seasonIntlCaps : Math.min(12, c.intlCaps / Math.max(1, c.age - 18)))
    ),
    buildTrack(
      'intl_goals',
      "Int'l Goal Machine",
      'goals',
      (c) => c.intlGoals,
      (c) => (c.seasonIntlGoals > 0 ? c.seasonIntlGoals : c.intlGoals / Math.max(1, c.age - 18))
    ),
    buildTrack(
      'ballon_dor',
      "Ballon d'Or Immortals",
      'wins',
      (c) => c.ballonDor,
      () => 0
    ),
  ];

  imminentMilestones.sort((a, b) => b.priority - a.priority || a.remaining - b.remaining);

  const report: MilestoneWatchReport = {
    recordChases,
    imminentMilestones: imminentMilestones.slice(0, 120),
  };
  milestoneWatchCache.set(state, report);
  return report;
}

// ---------------------------------------------------------------------------
// 2. WORLD RIVALRIES & DERBIES ALMANAC
// ---------------------------------------------------------------------------

export interface RivalryPairEntry {
  key: string;
  clubA: string;
  leagueA: string;
  clubB: string;
  leagueB: string;
  label: string;
  reason: string;
  intensity: number;
  isHistoric: boolean;
  matches: number;
  winsA: number;
  draws: number;
  winsB: number;
  lastMeetingYear?: number;
  lastResultSummary?: string;
  seasonMatches: Array<{
    match: MatchResult;
    compLabel: string;
    stage: string;
  }>;
}

export interface RivalryAlmanacReport {
  pairs: RivalryPairEntry[];
  seasonDerbies: Array<{
    match: MatchResult;
    compLabel: string;
    stage: string;
    rivalryLabel: string;
    intensity: number;
    totalGoals: number;
  }>;
  historicCount: number;
  emergingCount: number;
  fiercestPair: RivalryPairEntry | null;
}

const NULL_MATCHES_KEY = {};
const rivalryAlmanacCache = new WeakMap<StateFile, WeakMap<object, RivalryAlmanacReport>>();

export function computeRivalryAlmanac(
  state: StateFile,
  matchesDb: MatchesDatabase | null
): RivalryAlmanacReport {
  const dbKey = (matchesDb as object | null) || NULL_MATCHES_KEY;
  const cachedReport = rivalryAlmanacCache.get(state)?.get(dbKey);
  if (cachedReport) return cachedReport;

  const clubLeagueMap = new Map<string, string>();
  for (const [lgCode, lgInfo] of Object.entries(state.players || {})) {
    for (const cname of Object.keys(lgInfo.clubs || {})) {
      clubLeagueMap.set(cname, lgCode);
    }
  }

  const pairMap = new Map<string, RivalryPairEntry>();

  for (const [lgCode, lgInfo] of Object.entries(state.players || {})) {
    for (const [cname, club] of Object.entries(lgInfo.clubs || {})) {
      for (const riv of club.rivalries || []) {
        const opp = riv.opponent;
        if (!opp || opp === cname) continue;
        const oppLg = clubLeagueMap.get(opp) || lgCode;
        const [first, second] = [cname, opp].sort((a, b) => a.localeCompare(b));
        const key = `${first}|${second}`;
        const isCnameFirst = first === cname;

        const existing = pairMap.get(key);
        const recentLast = riv.recent_matches?.[0];
        const recentSummary = recentLast
          ? `${recentLast.home} ${recentLast.hg}-${recentLast.ag} ${recentLast.away} (${recentLast.year})`
          : undefined;

        if (!existing) {
          pairMap.set(key, {
            key,
            clubA: first,
            leagueA: isCnameFirst ? lgCode : oppLg,
            clubB: second,
            leagueB: isCnameFirst ? oppLg : lgCode,
            label: riv.label || `${first} vs ${second}`,
            reason: riv.reason || 'Domestic Rivalry',
            intensity: riv.intensity ?? 70,
            isHistoric: Boolean(riv.isHistoric),
            matches: riv.matches ?? 0,
            winsA: isCnameFirst ? (riv.wins ?? 0) : (riv.losses ?? 0),
            draws: riv.draws ?? 0,
            winsB: isCnameFirst ? (riv.losses ?? 0) : (riv.wins ?? 0),
            lastMeetingYear: riv.lastMeetingYear,
            lastResultSummary: recentSummary,
            seasonMatches: [],
          });
        } else {
          existing.intensity = Math.max(existing.intensity, riv.intensity ?? 0);
          existing.isHistoric = existing.isHistoric || Boolean(riv.isHistoric);
          if ((riv.matches ?? 0) > existing.matches) {
            existing.matches = riv.matches ?? existing.matches;
            existing.winsA = isCnameFirst ? (riv.wins ?? 0) : (riv.losses ?? 0);
            existing.draws = riv.draws ?? 0;
            existing.winsB = isCnameFirst ? (riv.losses ?? 0) : (riv.wins ?? 0);
          }
          if (!existing.lastResultSummary && recentSummary) {
            existing.lastResultSummary = recentSummary;
          }
          if ((riv.lastMeetingYear ?? 0) > (existing.lastMeetingYear ?? 0)) {
            existing.lastMeetingYear = riv.lastMeetingYear;
          }
        }
      }
    }
  }

  const seasonDerbies: RivalryAlmanacReport['seasonDerbies'] = [];
  if (matchesDb) {
    const allMatches = extractAllMatchesFromDb(matchesDb, state.meta?.year || 2026);
    const seenMatch = new Set<string>();
    for (const nm of allMatches) {
      const m = nm.match;
      const [first, second] = [m.h, m.a].sort((a, b) => a.localeCompare(b));
      const key = `${first}|${second}`;
      const pair = pairMap.get(key);
      if (!m.isDerby && !pair) continue;

      const dedupKey = `${nm.compKind}|${nm.stage}|${m.h}|${m.a}|${m.sc}`;
      if (seenMatch.has(dedupKey)) continue;
      seenMatch.add(dedupKey);

      const label = m.rivalryLabel || pair?.label || `${m.h} vs ${m.a}`;
      const intensity = m.rivalryIntensity ?? pair?.intensity ?? 72;
      seasonDerbies.push({
        match: m,
        compLabel: nm.compLabel,
        stage: nm.stage,
        rivalryLabel: label,
        intensity,
        totalGoals: (m.hg ?? 0) + (m.ag ?? 0),
      });

      if (pair) {
        pair.seasonMatches.push({
          match: m,
          compLabel: nm.compLabel,
          stage: nm.stage,
        });
      }
    }
  }

  seasonDerbies.sort(
    (a, b) => b.totalGoals * 6 + b.intensity - (a.totalGoals * 6 + a.intensity)
  );

  const pairs = Array.from(pairMap.values()).sort(
    (a, b) =>
      b.intensity - a.intensity ||
      b.seasonMatches.length - a.seasonMatches.length ||
      b.matches - a.matches
  );

  const historicCount = pairs.filter((p) => p.isHistoric).length;
  const report: RivalryAlmanacReport = {
    pairs,
    seasonDerbies,
    historicCount,
    emergingCount: pairs.length - historicCount,
    fiercestPair: pairs[0] ?? null,
  };
  let dbMap = rivalryAlmanacCache.get(state);
  if (!dbMap) {
    dbMap = new WeakMap();
    rivalryAlmanacCache.set(state, dbMap);
  }
  dbMap.set(dbKey, report);
  return report;
}

// ---------------------------------------------------------------------------
// 3. GOAL DNA & SCORING STYLES LAB
// ---------------------------------------------------------------------------

export interface GoalTypeBreakdownRow {
  goalType: GoalType;
  count: number;
  pct: number;
  isSpectacular: boolean;
}

export interface GoalTypeSpecialist {
  id: string;
  name: string;
  club: string;
  league: string;
  position: string;
  overall: number;
  status: 'active' | 'retired';
  count: number;
  totalGoals: number;
  sharePct: number;
  shotAttempts?: number;
  shotOnTarget?: number;
  shotWasted?: number;
  conversionPct?: number;
}

export interface LeagueGoalDnaRow {
  league: string;
  leagueName: string;
  tier: 1 | 2;
  totalGoals: number;
  spectacularPct: number;
  longRangePct: number;
  setPiecePct: number;
  aerialPct: number;
  signatureType: GoalType | null;
}

export interface GoalDnaReport {
  seasonTotal: number;
  careerTotal: number;
  seasonBreakdown: GoalTypeBreakdownRow[];
  careerBreakdown: GoalTypeBreakdownRow[];
  leagueDna: LeagueGoalDnaRow[];
  specialistsByType: Record<string, { season: GoalTypeSpecialist[]; career: GoalTypeSpecialist[] }>;
  attemptLeadersByType: Record<string, { season: GoalTypeSpecialist[]; career: GoalTypeSpecialist[] }>;
  iconicGoalsByType: Record<string, IconicGoalRecord[]>;
}

const NULL_DIGEST_KEY = {};
const goalDnaReportCache = new WeakMap<StateFile, WeakMap<object, WeakMap<object, GoalDnaReport>>>();

export function computeGoalDnaReport(
  state: StateFile,
  matchesDb: MatchesDatabase | null,
  digest?: YearbookDigest | null
): GoalDnaReport {
  const dbKey = (matchesDb as object | null) || NULL_MATCHES_KEY;
  const digKey = (digest as object | null | undefined) || NULL_DIGEST_KEY;
  const cachedReport = goalDnaReportCache.get(state)?.get(dbKey)?.get(digKey);
  if (cachedReport) return cachedReport;

  const seasonCounts: Record<string, number> = {};
  const careerCounts: Record<string, number> = {};
  const leagueTypeCounts: Record<string, { total: number; counts: Record<string, number> }> = {};

  const seasonSpecMap: Record<string, GoalTypeSpecialist[]> = {};
  const careerSpecMap: Record<string, GoalTypeSpecialist[]> = {};
  const seasonAttemptMap: Record<string, GoalTypeSpecialist[]> = {};
  const careerAttemptMap: Record<string, GoalTypeSpecialist[]> = {};
  for (const gt of ALL_GOAL_TYPES) {
    seasonCounts[gt] = 0;
    careerCounts[gt] = 0;
    seasonSpecMap[gt] = [];
    careerSpecMap[gt] = [];
    seasonAttemptMap[gt] = [];
    careerAttemptMap[gt] = [];
  }

  for (const [lgCode, lgInfo] of Object.entries(state.players || {})) {
    const lgBucket = { total: 0, counts: {} as Record<string, number> };
    for (const [cname, club] of Object.entries(lgInfo.clubs || {})) {
      for (const p of club.players || []) {
        const sTypes = p.season_stats?.goal_types;
        const cTypes = p.career_stats?.goal_types;
        const sShotTypes = p.season_stats?.shot_types;
        const cShotTypes = p.career_stats?.shot_types;
        const sGoalsTotal = p.season_stats?.goals || 0;
        const cGoalsTotal = (p.career_stats?.goals || 0) + sGoalsTotal;
        const pid = p.id || p.name;

        const seasonSeenForAttempts = new Set<string>();
        if (sTypes) {
          for (const [gt, rawCount] of Object.entries(sTypes)) {
            const cnt = rawCount || 0;
            if (cnt <= 0) continue;
            seasonCounts[gt] = (seasonCounts[gt] || 0) + cnt;
            lgBucket.counts[gt] = (lgBucket.counts[gt] || 0) + cnt;
            lgBucket.total += cnt;
            const sEntry = unpackShotTypeEntry(sShotTypes?.[gt as GoalType]);
            const shotAttempts = sEntry.shots > 0 ? Math.max(cnt, sEntry.shots) : undefined;
            const shotOnTarget = shotAttempts !== undefined ? Math.min(shotAttempts, Math.max(cnt, sEntry.onTarget)) : undefined;
            const shotWasted = shotAttempts !== undefined ? Math.max(0, shotAttempts - cnt) : undefined;
            const conversionPct = shotAttempts && shotAttempts > 0 ? Math.round((cnt / shotAttempts) * 1000) / 10 : undefined;
            const specRow: GoalTypeSpecialist = {
              id: pid,
              name: p.name,
              club: cname,
              league: lgCode,
              position: p.position,
              overall: p.overall,
              status: 'active',
              count: cnt,
              totalGoals: Math.max(cnt, sGoalsTotal),
              sharePct: Math.round((cnt / Math.max(1, sGoalsTotal)) * 100),
              shotAttempts,
              shotOnTarget,
              shotWasted,
              conversionPct,
            };
            if (seasonSpecMap[gt]) seasonSpecMap[gt].push(specRow);
            if (shotAttempts && seasonAttemptMap[gt]) {
              seasonAttemptMap[gt].push(specRow);
              seasonSeenForAttempts.add(gt);
            }
          }
        }
        if (sShotTypes) {
          for (const [gt, rawShot] of Object.entries(sShotTypes)) {
            if (seasonSeenForAttempts.has(gt)) continue;
            const sEntry = unpackShotTypeEntry(rawShot);
            if (sEntry.shots <= 0 || !seasonAttemptMap[gt]) continue;
            seasonAttemptMap[gt].push({
              id: pid,
              name: p.name,
              club: cname,
              league: lgCode,
              position: p.position,
              overall: p.overall,
              status: 'active',
              count: 0,
              totalGoals: sGoalsTotal,
              sharePct: 0,
              shotAttempts: sEntry.shots,
              shotOnTarget: sEntry.onTarget,
              shotWasted: sEntry.shots,
              conversionPct: 0,
            });
          }
        }

        // Combined career + season goal_types & shot_types
        const mergedCareer: Record<string, number> = {};
        if (cTypes) {
          for (const [gt, v] of Object.entries(cTypes)) {
            if ((v || 0) > 0) mergedCareer[gt] = (mergedCareer[gt] || 0) + (v || 0);
          }
        }
        if (sTypes) {
          for (const [gt, v] of Object.entries(sTypes)) {
            if ((v || 0) > 0) mergedCareer[gt] = (mergedCareer[gt] || 0) + (v || 0);
          }
        }
        const mergedCareerShots: Partial<Record<GoalType, ShotTypeEntry>> = {};
        mergeShotTypeMaps(mergedCareerShots, cShotTypes);
        mergeShotTypeMaps(mergedCareerShots, sShotTypes);

        const careerSeenForAttempts = new Set<string>();
        for (const [gt, cnt] of Object.entries(mergedCareer)) {
          if (cnt <= 0) continue;
          careerCounts[gt] = (careerCounts[gt] || 0) + cnt;
          const cEntry = unpackShotTypeEntry(mergedCareerShots[gt as GoalType]);
          const shotAttempts = cEntry.shots > 0 ? Math.max(cnt, cEntry.shots) : undefined;
          const shotOnTarget = shotAttempts !== undefined ? Math.min(shotAttempts, Math.max(cnt, cEntry.onTarget)) : undefined;
          const shotWasted = shotAttempts !== undefined ? Math.max(0, shotAttempts - cnt) : undefined;
          const conversionPct = shotAttempts && shotAttempts > 0 ? Math.round((cnt / shotAttempts) * 1000) / 10 : undefined;
          const specRow: GoalTypeSpecialist = {
            id: pid,
            name: p.name,
            club: cname,
            league: lgCode,
            position: p.position,
            overall: p.overall,
            status: 'active',
            count: cnt,
            totalGoals: Math.max(cnt, cGoalsTotal),
            sharePct: Math.round((cnt / Math.max(1, cGoalsTotal)) * 100),
            shotAttempts,
            shotOnTarget,
            shotWasted,
            conversionPct,
          };
          if (careerSpecMap[gt]) careerSpecMap[gt].push(specRow);
          if (shotAttempts && careerAttemptMap[gt]) {
            careerAttemptMap[gt].push(specRow);
            careerSeenForAttempts.add(gt);
          }
        }
        for (const [gt, rawShot] of Object.entries(mergedCareerShots)) {
          if (careerSeenForAttempts.has(gt)) continue;
          const cEntry = unpackShotTypeEntry(rawShot);
          if (cEntry.shots <= 0 || !careerAttemptMap[gt]) continue;
          careerAttemptMap[gt].push({
            id: pid,
            name: p.name,
            club: cname,
            league: lgCode,
            position: p.position,
            overall: p.overall,
            status: 'active',
            count: 0,
            totalGoals: cGoalsTotal,
            sharePct: 0,
            shotAttempts: cEntry.shots,
            shotOnTarget: cEntry.onTarget,
            shotWasted: cEntry.shots,
            conversionPct: 0,
          });
        }
      }
    }
    leagueTypeCounts[lgCode] = lgBucket;
  }

  // Retired players career goal types & shot types
  for (const rp of state.retired_players || []) {
    const cTypes = rp.career_stats?.goal_types;
    const cShotTypes = rp.career_stats?.shot_types;
    if (!cTypes && !cShotTypes) continue;
    const cTotal = rp.career_stats?.goals || 0;
    const pid = rp.id || rp.name;
    const seenRetAttempts = new Set<string>();
    if (cTypes) {
      for (const [gt, rawCount] of Object.entries(cTypes)) {
        const cnt = rawCount || 0;
        if (cnt <= 0) continue;
        careerCounts[gt] = (careerCounts[gt] || 0) + cnt;
        const cEntry = unpackShotTypeEntry(cShotTypes?.[gt as GoalType]);
        const shotAttempts = cEntry.shots > 0 ? Math.max(cnt, cEntry.shots) : undefined;
        const shotOnTarget = shotAttempts !== undefined ? Math.min(shotAttempts, Math.max(cnt, cEntry.onTarget)) : undefined;
        const shotWasted = shotAttempts !== undefined ? Math.max(0, shotAttempts - cnt) : undefined;
        const conversionPct = shotAttempts && shotAttempts > 0 ? Math.round((cnt / shotAttempts) * 1000) / 10 : undefined;
        const specRow: GoalTypeSpecialist = {
          id: pid,
          name: rp.name,
          club: rp.club_at_retirement,
          league: rp.league_at_retirement,
          position: rp.position,
          overall: rp.peak_overall ?? rp.overall_at_retirement,
          status: 'retired',
          count: cnt,
          totalGoals: Math.max(cnt, cTotal),
          sharePct: Math.round((cnt / Math.max(1, cTotal)) * 100),
          shotAttempts,
          shotOnTarget,
          shotWasted,
          conversionPct,
        };
        if (careerSpecMap[gt]) careerSpecMap[gt].push(specRow);
        if (shotAttempts && careerAttemptMap[gt]) {
          careerAttemptMap[gt].push(specRow);
          seenRetAttempts.add(gt);
        }
      }
    }
    if (cShotTypes) {
      for (const [gt, rawShot] of Object.entries(cShotTypes)) {
        if (seenRetAttempts.has(gt)) continue;
        const cEntry = unpackShotTypeEntry(rawShot);
        if (cEntry.shots <= 0 || !careerAttemptMap[gt]) continue;
        careerAttemptMap[gt].push({
          id: pid,
          name: rp.name,
          club: rp.club_at_retirement,
          league: rp.league_at_retirement,
          position: rp.position,
          overall: rp.peak_overall ?? rp.overall_at_retirement,
          status: 'retired',
          count: 0,
          totalGoals: cTotal,
          sharePct: 0,
          shotAttempts: cEntry.shots,
          shotOnTarget: cEntry.onTarget,
          shotWasted: cEntry.shots,
          conversionPct: 0,
        });
      }
    }
  }

  // Fallback/supplement from matchesDb if player season_stats.goal_types wasn't populated
  const seasonSumFromPlayers = Object.values(seasonCounts).reduce((a, b) => a + b, 0);
  if (seasonSumFromPlayers === 0 && matchesDb) {
    for (const nm of extractAllMatchesFromDb(matchesDb, state.meta?.year || 2026)) {
      if (nm.compKind === 'friendly') continue;
      if (!nm.match.goalTypes) continue;
      for (const side of [nm.match.goalTypes.H, nm.match.goalTypes.A]) {
        if (!side) continue;
        for (const [gt, rawCnt] of Object.entries(side)) {
          const cnt = rawCnt || 0;
          if (cnt > 0) seasonCounts[gt] = (seasonCounts[gt] || 0) + cnt;
        }
      }
    }
  }

  const seasonTotal = Object.values(seasonCounts).reduce((a, b) => a + b, 0);
  const careerTotal = Object.values(careerCounts).reduce((a, b) => a + b, 0);

  const toBreakdown = (map: Record<string, number>, total: number): GoalTypeBreakdownRow[] =>
    ALL_GOAL_TYPES.map((gt) => {
      const count = map[gt] || 0;
      return {
        goalType: gt,
        count,
        pct: total > 0 ? Math.round((count / total) * 1000) / 10 : 0,
        isSpectacular: SPECTACULAR_GOAL_TYPES.has(gt),
      };
    }).sort((a, b) => b.count - a.count);

  const specialistsByType: GoalDnaReport['specialistsByType'] = {};
  const attemptLeadersByType: GoalDnaReport['attemptLeadersByType'] = {};
  for (const gt of ALL_GOAL_TYPES) {
    specialistsByType[gt] = {
      season: (seasonSpecMap[gt] || [])
        .sort((a, b) => b.count - a.count || (b.conversionPct || 0) - (a.conversionPct || 0) || b.overall - a.overall)
        .slice(0, 12),
      career: (careerSpecMap[gt] || [])
        .sort((a, b) => b.count - a.count || (b.conversionPct || 0) - (a.conversionPct || 0) || b.overall - a.overall)
        .slice(0, 12),
    };
    attemptLeadersByType[gt] = {
      season: (seasonAttemptMap[gt] || [])
        .sort((a, b) => (b.shotAttempts || 0) - (a.shotAttempts || 0) || b.count - a.count || b.overall - a.overall)
        .slice(0, 12),
      career: (careerAttemptMap[gt] || [])
        .sort((a, b) => (b.shotAttempts || 0) - (a.shotAttempts || 0) || b.count - a.count || b.overall - a.overall)
        .slice(0, 12),
    };
  }

  const leagueDna: LeagueGoalDnaRow[] = Object.entries(state.players || {})
    .map(([lgCode, lgInfo]) => {
      const b = leagueTypeCounts[lgCode] || { total: 0, counts: {} };
      const tot = b.total;
      let spec = 0;
      let longR = 0;
      let setP = 0;
      let aerial = b.counts['Header'] || 0;
      let sig: GoalType | null = null;
      let sigCnt = 0;
      for (const [gt, c] of Object.entries(b.counts)) {
        if (SPECTACULAR_GOAL_TYPES.has(gt as GoalType)) spec += c;
        if (gt === 'Long Shot' || gt === 'Curler') longR += c;
        if (gt === 'Free Kick' || gt === 'Penalty' || gt === 'Direct Corner') setP += c;
        if (gt !== 'Open Play' && c > sigCnt) {
          sigCnt = c;
          sig = gt as GoalType;
        }
      }
      return {
        league: lgCode,
        leagueName: lgInfo.name,
        tier: getLeagueTier(lgCode, lgInfo),
        totalGoals: tot,
        spectacularPct: tot > 0 ? Math.round((spec / tot) * 1000) / 10 : 0,
        longRangePct: tot > 0 ? Math.round((longR / tot) * 1000) / 10 : 0,
        setPiecePct: tot > 0 ? Math.round((setP / tot) * 1000) / 10 : 0,
        aerialPct: tot > 0 ? Math.round((aerial / tot) * 1000) / 10 : 0,
        signatureType: sig,
      };
    })
    .filter((r) => r.totalGoals > 0)
    .sort((a, b) => b.spectacularPct - a.spectacularPct);

  const iconicGoalsByType: Record<string, IconicGoalRecord[]> = {};
  const iconicPool = [
    ...(state.iconic_goals || []),
    ...(state.live_season?.iconicGoals || []),
    ...(digest?.iconicGoals || []),
  ];
  const seenIconic = new Set<string>();
  for (const g of iconicPool) {
    if (seenIconic.has(g.id)) continue;
    seenIconic.add(g.id);
    if (!iconicGoalsByType[g.goalType]) iconicGoalsByType[g.goalType] = [];
    iconicGoalsByType[g.goalType].push(g);
  }
  for (const list of Object.values(iconicGoalsByType)) {
    list.sort((a, b) => b.puskasScore - a.puskasScore);
  }

  const report: GoalDnaReport = {
    seasonTotal,
    careerTotal,
    seasonBreakdown: toBreakdown(seasonCounts, seasonTotal),
    careerBreakdown: toBreakdown(careerCounts, careerTotal),
    leagueDna,
    specialistsByType,
    attemptLeadersByType,
    iconicGoalsByType,
  };
  let byDb = goalDnaReportCache.get(state);
  if (!byDb) {
    byDb = new WeakMap();
    goalDnaReportCache.set(state, byDb);
  }
  let byDig = byDb.get(dbKey);
  if (!byDig) {
    byDig = new WeakMap();
    byDb.set(dbKey, byDig);
  }
  byDig.set(digKey, report);
  return report;
}

// ---------------------------------------------------------------------------
// 4. LOAN ROI & CLUB MARKET EFFICIENCY OBSERVATORY
// ---------------------------------------------------------------------------

export interface LoanRoiEntry {
  loan: LoanAgreementRecord;
  roiScore: number;
  currentOvr: number;
  currentClub: string;
  currentLeague: string;
  gaPerApp: number;
}

export interface ParentPipelineRow {
  club: string;
  league: string;
  loansOut: number;
  totalApps: number;
  totalGa: number;
  avgOvrDelta: number;
}

export interface ClubMarketEfficiencyRow {
  club: string;
  league: string;
  tier: 1 | 2;
  leaguePos: number;
  points: number;
  played: number;
  transferSpendM: number;
  transferIncomeM: number;
  netSpendM: number;
  weeklyWageK: number;
  squadValueM: number;
  efficiencyScore: number;
}

export interface LoanAndMarketRoiReport {
  topLoans: LoanRoiEntry[];
  parentPipelines: ParentPipelineRow[];
  moneyballClubs: ClubMarketEfficiencyRow[];
  heavySpenders: ClubMarketEfficiencyRow[];
}

export function computeLoanAndMarketRoi(
  state: StateFile,
  digest: YearbookDigest
): LoanAndMarketRoiReport {
  const seasonLoans = digest.thisSeasonLoans || state.live_season?.seasonLoans || [];
  const playerMap = new Map<string, { p: Player; club: string; league: string }>();
  for (const [lgCode, lgInfo] of Object.entries(state.players || {})) {
    for (const [cname, club] of Object.entries(lgInfo.clubs || {})) {
      for (const p of club.players || []) {
        playerMap.set(p.id || p.name, { p, club: cname, league: lgCode });
        playerMap.set(p.name, { p, club: cname, league: lgCode });
      }
    }
  }

  const topLoans: LoanRoiEntry[] = seasonLoans
    .map((l) => {
      const found = playerMap.get(l.playerId) || playerMap.get(l.playerName);
      const apps = l.appsAtLoanClub ?? found?.p.season_stats?.apps ?? 0;
      const goals = l.goalsAtLoanClub ?? found?.p.season_stats?.goals ?? 0;
      const assists = l.assistsAtLoanClub ?? found?.p.season_stats?.assists ?? 0;
      const rating = l.avgRatingAtLoanClub ?? (found ? playerAvgRating(found.p) : 0);
      const ovrDelta = l.ovrDelta ?? (found ? found.p.overall - l.ovr : 0);
      const gaPerApp = apps > 0 ? Math.round(((goals + assists) / apps) * 100) / 100 : 0;
      const roiScore =
        ovrDelta * 14 +
        (rating > 0 ? (rating - 6.4) * 20 : 0) +
        apps * 0.8 +
        (goals + assists) * 1.4;
      return {
        loan: {
          ...l,
          appsAtLoanClub: apps,
          goalsAtLoanClub: goals,
          assistsAtLoanClub: assists,
          avgRatingAtLoanClub: rating,
          ovrDelta,
        },
        roiScore: Math.round(roiScore * 10) / 10,
        currentOvr: found?.p.overall ?? l.ovr,
        currentClub: found?.club ?? l.to,
        currentLeague: found?.league ?? l.to_lg,
        gaPerApp,
      };
    })
    .sort((a, b) => b.roiScore - a.roiScore);

  const pipeMap = new Map<string, ParentPipelineRow & { deltaSum: number }>();
  for (const item of topLoans) {
    const l = item.loan;
    const key = `${l.from}|${l.from_lg}`;
    const cur = pipeMap.get(key) || {
      club: l.from,
      league: l.from_lg,
      loansOut: 0,
      totalApps: 0,
      totalGa: 0,
      avgOvrDelta: 0,
      deltaSum: 0,
    };
    cur.loansOut += 1;
    cur.totalApps += l.appsAtLoanClub ?? 0;
    cur.totalGa += (l.goalsAtLoanClub ?? 0) + (l.assistsAtLoanClub ?? 0);
    cur.deltaSum += l.ovrDelta ?? 0;
    cur.avgOvrDelta = Math.round((cur.deltaSum / cur.loansOut) * 10) / 10;
    pipeMap.set(key, cur);
  }
  const parentPipelines = Array.from(pipeMap.values())
    .sort((a, b) => b.avgOvrDelta * 10 + b.totalApps - (a.avgOvrDelta * 10 + a.totalApps))
    .slice(0, 8);

  // Club market efficiency across Tier 1 clubs (where standings exist)
  const efficiencyRows: ClubMarketEfficiencyRow[] = [];
  for (const [lgCode, lgInfo] of Object.entries(state.players || {})) {
    const tier = getLeagueTier(lgCode, lgInfo);
    const table = digest.standings?.[lgCode]?.table || [];
    const posLookup = new Map<string, { pos: number; pts: number; p: number }>();
    table.forEach((row, idx) => {
      posLookup.set(row.club, { pos: idx + 1, pts: row.Pts, p: row.P });
    });

    for (const [cname, club] of Object.entries(lgInfo.clubs || {})) {
      const st = posLookup.get(cname);
      if (!st || st.p < 4) continue;
      const spend = Math.round((club.finances?.season_expenses?.transfer_fees ?? 0) * 10) / 10;
      const income = Math.round((club.finances?.season_revenue?.player_sales ?? 0) * 10) / 10;
      const net = Math.round((spend - income) * 10) / 10;
      const squadValue = Math.round(
        ((club.players || []).reduce((s, p) => s + (p.market_value || 0), 0) / 1_000_000) * 10
      ) / 10;
      const wageK = Math.round(
        (club.players || []).reduce((s, p) => s + (p.weekly_wage || 0), 0)
      );
      const ppg = st.pts / Math.max(1, st.p);
      // Higher points per game with lower net spend & squad value ($M) = higher Moneyball efficiency
      const costFactor = Math.max(18, squadValue * 0.25 + Math.max(0, net) * 1.4);
      const efficiencyScore = Math.round(((ppg * 1000) / costFactor) * 10) / 10;
      efficiencyRows.push({
        club: cname,
        league: lgCode,
        tier,
        leaguePos: st.pos,
        points: st.pts,
        played: st.p,
        transferSpendM: spend,
        transferIncomeM: income,
        netSpendM: net,
        weeklyWageK: wageK,
        squadValueM: squadValue,
        efficiencyScore,
      });
    }
  }

  const tier1Eff = efficiencyRows.filter((r) => r.tier === 1);
  const pool = tier1Eff.length >= 6 ? tier1Eff : efficiencyRows;

  const moneyballClubs = [...pool]
    .filter((r) => r.leaguePos <= 8)
    .sort((a, b) => b.efficiencyScore - a.efficiencyScore || a.leaguePos - b.leaguePos)
    .slice(0, 6);

  const heavySpenders = [...pool]
    .sort((a, b) => b.transferSpendM - a.transferSpendM || b.netSpendM - a.netSpendM)
    .slice(0, 6);

  return {
    topLoans,
    parentPipelines,
    moneyballClubs,
    heavySpenders,
  };
}
