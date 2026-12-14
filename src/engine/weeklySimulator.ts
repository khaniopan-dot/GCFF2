import {
  FAST_DECLINE_ATTRS,
  FORMATIONS,
  GK_ATTRS,
  LEAGUE_HOME_NAT,
  LEAGUE_POS_BASE_PRIZE_MLN,
  MAX_GENERATIONAL_PLAYERS,
  NON_DEV_ATTRS,
  PHYSICAL_ATTRS,
  SIM_VERSION,
  SQUAD_POSITIONS,
  STYLE_FORMS,
  STYLE_MODS,
  TIER1_TO_TIER2_MAP,
  getLeagueTier,
  getLeagueWealthTier,
  getPairedLeague,
  isTier2League,
  registerCustomFormation,
  registerCustomTacticalStyle,
} from './constants';
import { computeGoldenBoyAndTots } from './awardsExtra';
import { computeBallonDorFromState } from './ballonDor';
import { simulateCustomCup } from './cupSimulator';
import { buildYearbookDigest, computePreSeasonPredictions, renderYearbookText } from './digest';
import {
  DOMESTIC_CUP_FINAL_WEEK,
  DOMESTIC_CUP_OPENING_WEEK,
  DOMESTIC_CUP_PRELIM_WEEK,
  DOMESTIC_CUP_QF_WEEK,
  DOMESTIC_CUP_R16_WEEK,
  DOMESTIC_CUP_SF1_WEEK,
  DOMESTIC_CUP_SF2_WEEK,
  advanceDomesticCupWeek,
  finalizeDomesticCupsData,
  initLiveDomesticCupsForSeason,
} from './domesticCup';
import { computeSeasonPuskasAward } from './goalDocumentation';
import {
  buildLoanNewsEvent,
  evaluateWinterLoanRecalls,
  resolveEndOfSeasonLoans,
  runLoanMarketWindow,
} from './loanEngine';
import {
  DEFAULT_TECH_BASE_YEAR,
  coachMatchesPosition,
  computeFacilityReputationDelta,
  computeFacilityUpkeepWeeklyM,
  computeMatchdayDemandAndRevenue,
  getClubDevelopmentProfile,
  getClubMedicalProfile,
  getCoachAttributeGrowthMult,
  getEffectiveFacilityLevel,
  runAnnualBoardGovernance,
} from './facilities';
import {
  blankCareerStats,
  blankSeasonStats,
  calculateReleaseClause,
  calculateSquadWageBill,
  calculateWeeklyWage,
  careerWithSeason,
  clamp,
  clampFloat,
  competitionAvgRating,
  computeDynamicBudgets,
  createInitialClubFinances,
  emptySeasonExpenses,
  emptySeasonRevenue,
  getMarketValuationBreakdown,
  migrateState,
  playerAvgRating,
  recalculatePlayerMarketValue,
  roleFor,
} from './generator';
import { mergeShotTypeMaps } from '../utils/shotTypeHelpers';
import {
  ensureNationsInitialized,
  finalizeInternationalCycle,
  getLiveInternationalSnapshots,
  initializeInternationalCycle,
  processInternationalRetirements,
  progressAndRetireReserves,
  recomputeWorldRanks,
  resetSeasonInternationalStatsForNewSeason,
  runInternationalBreakWindow,
  simulateWorldCup,
} from './international';
import {
  ensureUniverseLeadership,
  getMatchRivalryInfo,
  seedClubHistoricRivalries,
  updateDynamicRivalries,
} from './leadership';
import {
  blankManagerCareerStats,
  buildAllClubBlueprints,
  calculateManagerWeeklyWageK,
  createNewManager,
  ensureUniverseManagers,
  runEndOfSeasonManagerLifecycle,
} from './managerAI';
import {
  PRESEASON_END_WEEK,
  PRESEASON_START_WEEK,
  generatePreSeasonFriendlies,
} from './preseason';
import { RNG } from './rng';
import {
  adjustMorale,
  ageAndCleanFreeAgents,
  countSeasonClubDeals,
  currentMatchweekPlayedPlayers,
  ensureFreeAgentPool,
  evaluateRetirement,
  evaluateTransferTerms,
  executeTransferMove,
  extractHattricks,
  finalizeTransferWindowTargets,
  generateFixtures,
  generateNewgen,
  getClubSeasonDealTargets,
  gkCurve,
  isOneClubLoyal,
  isStandardChampionsCup,
  isStandardCwc,
  physCurve,
  playerKey,
  positionGrowthWeight,
  processMatchweekRecoveryAndDecay,
  recoverInjuries,
  roundRobinGroup,
  runTransferWindow,
  simulateMatch,
  starterAvg,
  trimOverWageSquadsBeforeWindow,
  type TransferValuationQuote,
} from './simulator';
import {
  advanceClubOngoingTasksWeek,
  autoScheduleClubTrainingTasks,
  evaluateAndPruneLostTraits,
} from './traitsAndTraining';
import type {
  AlloverLeagueSeasonData,
  BallonDorResult,
  CalendarMilestone,
  ChampionsAwards,
  ChampionsData,
  ChampionsKnockoutMatch,
  Club,
  CupData,
  DynamicCupData,
  GoalType,
  HistoricalHattrickRecord,
  IconicGoalRecord,
  LeagueEntry,
  LiveBallonDorContender,
  LiveChampionsCupState,
  LiveChampionsGroupMeta,
  LiveSeasonSchedule,
  LiveUnderperformerEntry,
  ManagerChangeEvent,
  MatchesDatabase,
  MatchResult,
  NationsLeagueSeasonData,
  Player,
  PoolManager,
  PreAgreedTransfer,
  PreSeasonFriendlyFixture,
  PreSeasonFriendlyResult,
  PromotionRelegationSummary,
  PuskasContender,
  RepChangeEntry,
  SeasonAwardWinnersSummary,
  SeasonBundle,
  SeasonStats,
  SeasonWeekPhase,
  StandingRow,
  StateFile,
  TransferWindowState,
  WeeklyNewsEvent,
  WorldCupData,
  WorldHealthStats,
  YearbookDigest,
} from '../types/gcff';

export type WeeklyAdvanceMode = 'count' | 'next_event' | 'deadline' | 'season_end';

export interface WeeklyAdvanceStepResult {
  week: number;
  bundle: SeasonBundle;
}

export interface WeeklyAdvanceOutput {
  finalBundle: SeasonBundle;
  snapshots: WeeklyAdvanceStepResult[];
}

const TOTAL_CALENDAR_WEEKS = 52;
export { PRESEASON_START_WEEK, PRESEASON_END_WEEK };
export const SUMMER_WINDOW_START = 1;
export const SUMMER_WINDOW_END = 7;
export const WINTER_WINDOW_START = 21;
export const WINTER_WINDOW_END = 24;
const INTL_BREAK_WEEK_MAP: Record<number, 1 | 2 | 3> = {
  12: 1,
  19: 2,
  28: 3,
};
const CHAMPIONS_DRAW_WEEK = 13;
const CHAMPIONS_GROUP_WEEK_MAP: Record<number, number> = {
  14: 0,
  16: 1,
  18: 2,
};
const CHAMPIONS_SEMIS_WEEK = 29;
const LEAGUE_SETTLEMENT_WEEK = 40;
const CHAMPIONS_FINAL_WEEK = 41;
const CUSTOM_CUPS_WEEK = 42;
const CWC_RUN_WEEK = 43;
const WORLD_CUP_WEEK = 44;
const INTL_FINALS_WEEK = 45;
const FINANCE_AUDIT_WEEK = 46;
const GOVERNANCE_WEEK = 47;
const LIFECYCLE_PROMO_WEEK = 48;
const AWARDS_CEREMONY_WEEK = 49;
const RECORDS_CONTRACT_WEEK = 50;
const RETIREMENT_ROLLUP_WEEK = 51;
const SEASON_END_WEEK = 52;

const PRE_AGREE_MIN_DEPTH: Record<string, number> = {
  GK: 2,
  CB: 3,
  LB: 1,
  RB: 1,
  CDM: 1,
  CM: 3,
  CAM: 1,
  LW: 1,
  RW: 1,
  ST: 2,
};

function clampInt(val: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, Math.round(val)));
}

function deterministicHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function registerCustomRegistriesFromState(state: StateFile): void {
  if (state.custom_formations) {
    for (const [fname, slots] of Object.entries(state.custom_formations)) {
      registerCustomFormation(fname, slots);
    }
  }
  if (state.custom_tactical_styles) {
    for (const [sname, mod] of Object.entries(state.custom_tactical_styles)) {
      registerCustomTacticalStyle(
        sname,
        { att: mod.att, mid: mod.mid, def: mod.def },
        {
          in: mod.in || STYLE_FORMS.Balanced.in,
          out: mod.out || STYLE_FORMS.Balanced.out,
        },
        mod
      );
    }
  }
}

function buildLeagueMwWeekMap(maxMatchweeks: number): Record<number, number> {
  const map: Record<number, number> = {};
  const blocked = new Set<number>([
    1,
    2,
    3,
    4,
    5,
    12,
    19,
    28,
    29,
    40,
    41,
    42,
    43,
    44,
    45,
    46,
    47,
    48,
    49,
    50,
    51,
    52,
  ]);
  const slots: number[] = [];
  for (let w = 6; w <= 39; w++) {
    if (!blocked.has(w)) slots.push(w);
  }
  const fallbackWeeks = [13, 29, 5];
  for (const fw of fallbackWeeks) {
    if (slots.length >= maxMatchweeks) break;
    slots.push(fw);
  }
  slots.sort((a, b) => a - b);
  for (let i = 0; i < Math.min(maxMatchweeks, slots.length); i++) {
    map[slots[i]] = i + 1;
  }
  return map;
}

export function getWindowStateForWeek(week: number): TransferWindowState | null {
  if (week >= SUMMER_WINDOW_START && week <= SUMMER_WINDOW_END) {
    return {
      windowName: 'Summer',
      open: true,
      opensWeek: SUMMER_WINDOW_START,
      closesWeek: SUMMER_WINDOW_END,
      isDeadlineDay: week === SUMMER_WINDOW_END,
    };
  }
  if (week >= WINTER_WINDOW_START && week <= WINTER_WINDOW_END) {
    return {
      windowName: 'Winter',
      open: true,
      opensWeek: WINTER_WINDOW_START,
      closesWeek: WINTER_WINDOW_END,
      isDeadlineDay: week === WINTER_WINDOW_END,
    };
  }
  return null;
}

export function describeWeekPhase(
  week: number,
  season: number,
  leagueMwMap: Record<number, number>
): { phase: SeasonWeekPhase; phaseLabel: string } {
  if (week >= SEASON_END_WEEK) {
    return { phase: 'SEASON_ENDED', phaseLabel: 'Season Complete' };
  }
  if (week <= 0) {
    return { phase: 'PRESEASON_SUMMER_WINDOW', phaseLabel: 'Pre-Season Ready' };
  }
  const domCupLabel =
    week === DOMESTIC_CUP_PRELIM_WEEK
      ? 'Dom. Cup Prelims'
      : week === DOMESTIC_CUP_OPENING_WEEK
        ? 'Dom. Cup Opening'
        : week === DOMESTIC_CUP_R16_WEEK
          ? 'Dom. Cup R16'
          : week === DOMESTIC_CUP_QF_WEEK
            ? 'Dom. Cup Quarters'
            : week === DOMESTIC_CUP_SF1_WEEK
              ? 'Dom. Cup SF Leg 1'
              : week === DOMESTIC_CUP_SF2_WEEK
                ? 'Dom. Cup Semis'
                : null;
  if (week >= PRESEASON_START_WEEK && week <= PRESEASON_END_WEEK) {
    return {
      phase: 'PRESEASON_SUMMER_WINDOW',
      phaseLabel: `Pre-Season Wk ${week} · Friendlies`,
    };
  }
  if (week >= SUMMER_WINDOW_START && week <= SUMMER_WINDOW_END) {
    if (week === SUMMER_WINDOW_END) {
      return {
        phase: 'PRESEASON_SUMMER_WINDOW',
        phaseLabel: leagueMwMap[week] ? `Summer Deadline Day · MW${leagueMwMap[week]}` : 'Summer Deadline Day',
      };
    }
    if (leagueMwMap[week] && domCupLabel) {
      return {
        phase: 'PRESEASON_SUMMER_WINDOW',
        phaseLabel: `League MW${leagueMwMap[week]} · ${domCupLabel}`,
      };
    }
    return {
      phase: 'PRESEASON_SUMMER_WINDOW',
      phaseLabel: leagueMwMap[week] ? `Summer Window · League MW${leagueMwMap[week]}` : 'Summer Transfer Window',
    };
  }
  if (week === CHAMPIONS_FINAL_WEEK) {
    return { phase: 'CHAMPIONS_WEEK', phaseLabel: 'Champions Cup Finals' };
  }
  if (week === CHAMPIONS_SEMIS_WEEK || CHAMPIONS_GROUP_WEEK_MAP[week] !== undefined) {
    const label =
      week === CHAMPIONS_SEMIS_WEEK
        ? 'Champions Semis'
        : `Champions Group MD${CHAMPIONS_GROUP_WEEK_MAP[week] + 1}`;
    return { phase: 'CHAMPIONS_WEEK', phaseLabel: label };
  }
  if (week === LEAGUE_SETTLEMENT_WEEK) {
    return { phase: 'SEASON_ROLLUP', phaseLabel: 'League Finale Settlement' };
  }
  if (week >= CUSTOM_CUPS_WEEK && week <= INTL_FINALS_WEEK) {
    if (week === CUSTOM_CUPS_WEEK) return { phase: 'CUPS_WINDOW', phaseLabel: 'Domestic Cup Finals & Cups' };
    if (week === CWC_RUN_WEEK && season % 4 === 0) return { phase: 'CUPS_WINDOW', phaseLabel: 'Club World Cup' };
    if (week === WORLD_CUP_WEEK && season % 4 === 2) return { phase: 'CUPS_WINDOW', phaseLabel: 'FIFA World Cup' };
    if (week === INTL_FINALS_WEEK && season % 2 === 0) return { phase: 'CUPS_WINDOW', phaseLabel: 'International Finals' };
    return { phase: 'CUPS_WINDOW', phaseLabel: 'Summer Cups Block' };
  }
  if (week === AWARDS_CEREMONY_WEEK) {
    return { phase: 'AWARDS_CEREMONY', phaseLabel: "Ballon d'Or Ceremony Night" };
  }
  if (week >= FINANCE_AUDIT_WEEK && week < SEASON_END_WEEK) {
    if (week === FINANCE_AUDIT_WEEK) return { phase: 'SEASON_ROLLUP', phaseLabel: 'Finance & Debt Audit' };
    if (week === GOVERNANCE_WEEK) return { phase: 'SEASON_ROLLUP', phaseLabel: 'Board & Facility Governance' };
    if (week === LIFECYCLE_PROMO_WEEK) return { phase: 'SEASON_ROLLUP', phaseLabel: 'Manager & League Audit' };
    if (week === RECORDS_CONTRACT_WEEK) return { phase: 'SEASON_ROLLUP', phaseLabel: 'Contract Expiry Audit' };
    if (week === RETIREMENT_ROLLUP_WEEK) return { phase: 'SEASON_ROLLUP', phaseLabel: 'Contract-End Retirements' };
    return { phase: 'SEASON_ROLLUP', phaseLabel: 'End-of-Season Audit' };
  }
  if (INTL_BREAK_WEEK_MAP[week]) {
    return { phase: 'INTL_BREAK', phaseLabel: `International Break ${INTL_BREAK_WEEK_MAP[week]}` };
  }
  if (week >= WINTER_WINDOW_START && week <= WINTER_WINDOW_END) {
    return {
      phase: 'WINTER_WINDOW',
      phaseLabel: week === WINTER_WINDOW_END ? 'Winter Deadline Day' : 'Winter Transfer Window',
    };
  }
  if (leagueMwMap[week]) {
    const mwLabel = domCupLabel
      ? `League MW${leagueMwMap[week]} · ${domCupLabel}`
      : `League Matchweek ${leagueMwMap[week]}`;
    return { phase: week >= 32 ? 'LATE_SEASON' : 'LEAGUE_ACTION', phaseLabel: mwLabel };
  }
  if (domCupLabel) {
    return { phase: week >= 32 ? 'LATE_SEASON' : 'CUPS_WINDOW', phaseLabel: domCupLabel };
  }
  return { phase: week >= 32 ? 'LATE_SEASON' : 'LEAGUE_ACTION', phaseLabel: 'Midweek Calendar' };
}

export function buildCalendarMilestones(
  currentWeek: number,
  season: number,
  leagueMwMap: Record<number, number>
): CalendarMilestone[] {
  const mwEntries = Object.entries(leagueMwMap).map(([w, mw]) => ({ w: Number(w), mw }));
  mwEntries.sort((a, b) => a.w - b.w);
  const firstMw = mwEntries[0];
  const lastMw = mwEntries[mwEntries.length - 1];

  const milestones: Array<Omit<CalendarMilestone, 'done' | 'current'>> = [
    { week: 1, label: 'Pre-Season & Summer Window', category: 'window' },
    { week: 3, label: 'Pre-Season Key Friendlies', category: 'league' },
    {
      week: firstMw?.w ?? 6,
      label: firstMw ? `League Kickoff (MW${firstMw.mw})` : 'League Kickoff (MW1)',
      category: 'league',
    },
    { week: SUMMER_WINDOW_END, label: 'Summer Deadline Day', category: 'window' },
    { week: 12, label: 'Intl Break 1', category: 'intl' },
    { week: CHAMPIONS_DRAW_WEEK, label: 'Champions Draw', category: 'europe' },
    { week: 18, label: 'Champions Groups End', category: 'europe' },
    { week: 19, label: 'Intl Break 2', category: 'intl' },
    { week: WINTER_WINDOW_START, label: 'Winter Window Opens', category: 'window' },
    { week: WINTER_WINDOW_END, label: 'Winter Deadline Day', category: 'window' },
    { week: 28, label: 'Intl Break 3', category: 'intl' },
    { week: CHAMPIONS_SEMIS_WEEK, label: 'Champions Semis', category: 'europe' },
    {
      week: lastMw?.w ?? 39,
      label: lastMw ? `League Finale (MW${lastMw.mw})` : 'League Finale',
      category: 'league',
    },
    { week: LEAGUE_SETTLEMENT_WEEK, label: 'League Settlement', category: 'league' },
    { week: CHAMPIONS_FINAL_WEEK, label: 'Champions Finals', category: 'europe' },
    { week: DOMESTIC_CUP_PRELIM_WEEK, label: 'Dom. Cup Prelims', category: 'cups' },
    { week: DOMESTIC_CUP_OPENING_WEEK, label: 'Dom. Cup Opening', category: 'cups' },
    { week: DOMESTIC_CUP_R16_WEEK, label: 'Dom. Cup R16', category: 'cups' },
    { week: DOMESTIC_CUP_QF_WEEK, label: 'Dom. Cup Quarters', category: 'cups' },
    { week: DOMESTIC_CUP_SF1_WEEK, label: 'Dom. Cup SF Leg 1', category: 'cups' },
    { week: DOMESTIC_CUP_SF2_WEEK, label: 'Dom. Cup Semis', category: 'cups' },
    { week: CUSTOM_CUPS_WEEK, label: 'Dom. Cup Finals & Cups', category: 'cups' },
  ];
  if (season % 4 === 0) {
    milestones.push({ week: CWC_RUN_WEEK, label: 'Club World Cup', category: 'cups' });
  }
  if (season % 4 === 2) {
    milestones.push({ week: WORLD_CUP_WEEK, label: 'World Cup', category: 'cups' });
  }
  if (season % 2 === 0) {
    milestones.push({ week: INTL_FINALS_WEEK, label: 'Intl League Finals', category: 'intl' });
  }
  milestones.push(
    { week: FINANCE_AUDIT_WEEK, label: 'Finance & Board Audit', category: 'finance' },
    { week: AWARDS_CEREMONY_WEEK, label: "Ballon d'Or Night", category: 'awards' },
    { week: RETIREMENT_ROLLUP_WEEK, label: 'Contract Retirements', category: 'finance' },
    { week: SEASON_END_WEEK, label: 'Season End', category: 'season_end' }
  );

  milestones.sort((a, b) => a.week - b.week);
  return milestones.map((m) => ({
    ...m,
    done: currentWeek >= m.week,
    current: currentWeek === m.week,
  }));
}

function rankTableRows(
  table: Record<string, Omit<StandingRow, 'pos' | 'club'>>
): StandingRow[] {
  return Object.entries(table)
    .sort((a, b) => {
      if (b[1].Pts !== a[1].Pts) return b[1].Pts - a[1].Pts;
      const gdA = a[1].GF - a[1].GA;
      const gdB = b[1].GF - b[1].GA;
      if (gdB !== gdA) return gdB - gdA;
      return b[1].GF - a[1].GF;
    })
    .map(([club, st], idx) => ({ pos: idx + 1, club, ...st }));
}

function buildStandingsSummary(
  db: Record<string, LeagueEntry>,
  leagueTables: Record<string, Record<string, Omit<StandingRow, 'pos' | 'club'>>>
): Record<string, { name: string; tier?: 1 | 2; table: StandingRow[] }> {
  const out: Record<string, { name: string; tier?: 1 | 2; table: StandingRow[] }> = {};
  for (const [lgCode, lgInfo] of Object.entries(db)) {
    const t = leagueTables[lgCode] || {};
    out[lgCode] = {
      name: lgInfo.name,
      tier: getLeagueTier(lgCode, lgInfo),
      table: rankTableRows(t),
    };
  }
  return out;
}

function drawThreeTeamGroups(
  entries: Array<{ club: string; league: string; pot: number }>,
  rng: RNG
): Record<string, Array<{ club: string; league: string; pot: number }>> {
  for (let attempt = 0; attempt < 200; attempt++) {
    const groups: Record<string, typeof entries> = { A: [], B: [], C: [], D: [] };
    const pool = [...entries];
    rng.shuffle(pool);
    let ok = true;
    for (const team of pool) {
      const candidates = ['A', 'B', 'C', 'D'].filter(
        (g) => groups[g].length < 3 && !groups[g].some((t) => t.league === team.league)
      );
      if (!candidates.length) {
        ok = false;
        break;
      }
      groups[rng.choice(candidates)].push(team);
    }
    if (ok && ['A', 'B', 'C', 'D'].every((g) => groups[g].length === 3)) {
      return groups;
    }
  }
  const pool = [...entries];
  rng.shuffle(pool);
  return {
    A: pool.slice(0, 3),
    B: pool.slice(3, 6),
    C: pool.slice(6, 9),
    D: pool.slice(9, 12),
  };
}

function createLiveChampionsState(
  entries: Array<{ club: string; league: string; pot: number }>,
  isSecondTier: boolean,
  rng: RNG
): LiveChampionsCupState {
  const drawn = drawThreeTeamGroups(entries, rng);
  const groupMeta: Record<string, LiveChampionsGroupMeta> = {};
  for (const letter of ['A', 'B', 'C', 'D']) {
    const teams = drawn[letter].map((t) => t.club);
    const table: Record<string, Omit<StandingRow, 'pos' | 'club'>> = {};
    for (const t of teams) table[t] = { P: 0, W: 0, D: 0, L: 0, GF: 0, GA: 0, Pts: 0 };
    const pairs: Array<[string, string]> = [
      [teams[0], teams[1]],
      [teams[1], teams[2]],
      [teams[0], teams[2]],
    ];
    rng.shuffle(pairs);
    groupMeta[letter] = {
      teams,
      table,
      pairs,
      matchRecords: [],
      mdPlayed: 0,
    };
  }
  return {
    isSecondTier,
    entries,
    groupMeta,
    semisPlayed: false,
    finalPlayed: false,
    sfTeams: [],
    sfWinners: [],
    semis: [],
    finalMatch: null,
    allMatches: [],
    champion: null,
    runnerUp: null,
  };
}

function mapKoMatch(m: MatchResult): ChampionsKnockoutMatch {
  return {
    home: m.h,
    away: m.a,
    score: m.sc,
    winner: m.winner,
    et: m.et,
    pens: m.pens ?? null,
    motm: m.motm,
    pos: m.pos,
    shots: m.shots,
    sot: m.sot,
    xg: m.xg,
    corners: m.corners,
    fouls: m.fouls,
    bigChances: m.bigChances,
    goalTypes: m.goalTypes,
    shotTypes: m.shotTypes,
    ev: m.ev,
    ratings: m.ratings,
    ...(m.week !== undefined ? { week: m.week } : {}),
    ...(m.iconicGoals?.length ? { iconicGoals: m.iconicGoals } : {}),
  };
}

function buildChampionsDataFromLive(liveChamp: LiveChampionsCupState | null | undefined): ChampionsData | null {
  if (!liveChamp) return null;
  const groups: Record<string, StandingRow[]> = {};
  const group_results: Record<string, MatchResult[]> = {};
  for (const letter of ['A', 'B', 'C', 'D']) {
    const gm = liveChamp.groupMeta[letter];
    if (!gm) continue;
    groups[letter] = rankTableRows(gm.table);
    group_results[letter] = gm.matchRecords;
  }
  const placeholderFinal: ChampionsKnockoutMatch = {
    home: 'TBD',
    away: 'TBD',
    score: 'vs',
    motm: null,
  };
  return {
    groups,
    group_results,
    semis: liveChamp.semis.map(mapKoMatch),
    final: liveChamp.finalMatch ? mapKoMatch(liveChamp.finalMatch) : placeholderFinal,
    champion: liveChamp.champion || 'TBD',
    runner_up: liveChamp.runnerUp || 'TBD',
  };
}

function seedChampionsQualifiers(
  state: StateFile,
  season: number,
  preSeasonPredictions: Record<string, Record<string, number>>
): {
  championsEntries: Array<{ club: string; league: string; pot: number }>;
  secondChampionsEntries: Array<{ club: string; league: string; pot: number }>;
} {
  const db = state.players;
  const prevYearKey = String(season - 1);
  const t1Leagues = Object.keys(db).filter((lg) => !isTier2League(lg, db[lg]));
  const t2Leagues = Object.keys(db).filter((lg) => isTier2League(lg, db[lg]));

  const rankClubsInLeague = (lgCode: string): string[] => {
    const clubs = Object.keys(db[lgCode]?.clubs || {});
    const histMap = state.club_histories?.[lgCode] || {};
    const preds = preSeasonPredictions[lgCode] || {};
    return [...clubs].sort((a, b) => {
      const ha = histMap[a]?.[prevYearKey];
      const hb = histMap[b]?.[prevYearKey];
      if (ha !== undefined && hb !== undefined) return ha - hb;
      if (ha !== undefined) return -1;
      if (hb !== undefined) return 1;
      return (preds[a] ?? 99) - (preds[b] ?? 99);
    });
  };

  const championsEntries: Array<{ club: string; league: string; pot: number }> = [];
  if (t1Leagues.reduce((s, lg) => s + Object.keys(db[lg]?.clubs || {}).length, 0) >= 12) {
    const rankedByLg: Record<string, string[]> = {};
    for (const lg of t1Leagues) rankedByLg[lg] = rankClubsInLeague(lg);
    for (let rankIdx = 0; rankIdx < 20 && championsEntries.length < 12; rankIdx++) {
      for (const lg of t1Leagues) {
        if (championsEntries.length >= 12) break;
        const cname = rankedByLg[lg][rankIdx];
        if (cname && !championsEntries.some((e) => e.club === cname)) {
          championsEntries.push({ club: cname, league: lg, pot: rankIdx + 1 });
        }
      }
    }
  }

  const secondChampionsEntries: Array<{ club: string; league: string; pot: number }> = [];
  if (t2Leagues.length >= 2) {
    const rankedT2: Record<string, string[]> = {};
    for (const lg of t2Leagues) rankedT2[lg] = rankClubsInLeague(lg);
    for (let rankIdx = 0; rankIdx < 6 && secondChampionsEntries.length < 12; rankIdx++) {
      for (const lg of t2Leagues) {
        if (secondChampionsEntries.length >= 12) break;
        const cname = rankedT2[lg][rankIdx];
        if (cname && !secondChampionsEntries.some((e) => e.club === cname)) {
          secondChampionsEntries.push({ club: cname, league: lg, pot: rankIdx + 1 });
        }
      }
    }
  }

  return { championsEntries, secondChampionsEntries };
}

function estimateBaseAnnualTvAndComm(
  club: Club,
  nClubsLg: number,
  wealthTier: number,
  isTier2: boolean
): { tvM: number; commM: number } {
  const rep = club.reputation ?? (isTier2 ? 2.4 : 3.5);
  const midPos = Math.ceil(nClubsLg / 2);
  const tvM = isTier2
    ? (8.5 + Math.max(0, nClubsLg - midPos) * 0.45 + Math.max(0, rep - 1.8) * 1.4) * wealthTier * 0.72
    : (13.5 + Math.max(0, nClubsLg - midPos) * 0.9 + Math.max(0, rep - 3.0) * 3.8) * wealthTier * 0.64;
  const commM =
    (isTier2 ? 2.2 + Math.max(0, rep - 1.8) * 2.4 : 3.2 + Math.max(0, rep - 2.5) * 6.2) *
    wealthTier *
    0.62;
  return { tvM, commM };
}

export function buildProvisionalBallonDor(
  state: StateFile,
  live: LiveSeasonSchedule,
  matchesDb: MatchesDatabase | null
): BallonDorResult | null {
  if (live.league_mw_played <= 0) return null;
  const season = live.season;

  const leaguePositions: Record<string, Record<string, number>> = {};
  const effectiveLeagueGames: Record<string, number> = {};
  for (const [lgCode, table] of Object.entries(live.league_tables || {})) {
    const ranked = rankTableRows(table);
    leaguePositions[lgCode] = {};
    let maxP = 0;
    ranked.forEach((r) => {
      leaguePositions[lgCode][r.club] = r.pos;
      if (r.P > maxP) maxP = r.P;
    });
    effectiveLeagueGames[lgCode] = Math.max(1, maxP || live.league_mw_played);
  }

  const domesticCupWinners = new Set<string>(
    Object.values(live.live_domestic_cups || {})
      .map((dc) => dc.champion)
      .filter((c): c is string => Boolean(c) && c !== 'TBD')
  );

  return computeBallonDorFromState(
    state,
    matchesDb,
    500,
    (state.meta?.seed ?? season * 7919) + season,
    undefined,
    {
      leaguePositions,
      domesticCupWinners,
    },
    {
      effectiveLeagueGames,
      isProvisional: true,
    }
  );
}

export function computeLiveBallonDorRace(
  state: StateFile,
  live: LiveSeasonSchedule,
  matchesDb: MatchesDatabase | null,
  precomputedBdor?: BallonDorResult | null
): LiveBallonDorContender[] {
  const bRes = precomputedBdor ?? buildProvisionalBallonDor(state, live, matchesDb);
  if (!bRes) return [];

  const db = state.players || {};
  const playerMap = new Map<string, Player>();
  for (const lgInfo of Object.values(db)) {
    for (const club of Object.values(lgInfo.clubs || {})) {
      for (const p of club.players || []) {
        playerMap.set(playerKey(p), p);
        if (!playerMap.has(p.name)) playerMap.set(p.name, p);
      }
    }
  }

  const pool = (bRes.top_100?.length ? bRes.top_100 : bRes.top_10).slice(0, 25);
  return pool.map((c, idx) => {
    const rank = idx + 1;
    const id = c.id || c.name;
    const prevRank = live.prevBallonDorRanks[id];
    const delta = prevRank !== undefined ? prevRank - rank : 0;
    const pObj = playerMap.get(id) ?? playerMap.get(c.name);
    return {
      id,
      name: c.name,
      club: c.club,
      league: c.league,
      position: c.position,
      age: c.age,
      overall: c.overall,
      apps: c.apps,
      goals: c.goals,
      assists: c.assists,
      motm: c.motm,
      clean_sheets: pObj?.season_stats?.clean_sheets ?? 0,
      avg_rating: c.avg_rating,
      score: c.prestige,
      rank,
      prevRank,
      delta,
    };
  });
}

export function computeLiveUnderperformers(
  state: StateFile,
  live: LiveSeasonSchedule
): LiveUnderperformerEntry[] {
  const out: LiveUnderperformerEntry[] = [];
  if (live.league_mw_played < 4) return out;

  for (const [lgCode, lgInfo] of Object.entries(state.players || {})) {
    const tier = getLeagueTier(lgCode, lgInfo);
    const preds = live.preSeasonPredictions[lgCode] || {};
    const table = rankTableRows(live.league_tables[lgCode] || {});
    const total = table.length;
    for (const row of table) {
      const club = lgInfo.clubs[row.club];
      if (!club) continue;
      const expected = preds[row.club] ?? Math.ceil(total / 2);
      const delta = expected - row.pos; // negative = worse than expected
      const conf = club.manager?.board_confidence ?? 70;
      let status: LiveUnderperformerEntry['status'] | null = null;
      if (delta <= -5 || (delta <= -3 && conf <= 42)) status = 'CRISIS';
      else if (delta <= -3) status = 'UNDERPERFORMING';
      else if (delta >= 4) status = 'OVERACHIEVING';
      if (!status) continue;

      out.push({
        club: row.club,
        league: lgCode,
        tier,
        actualPos: row.pos,
        expectedPos: expected,
        delta,
        points: row.Pts,
        played: row.P,
        managerName: club.manager?.name || 'Caretaker',
        managerConfidence: conf,
        morale: Math.round(club.morale ?? 75),
        status,
      });
    }
  }

  out.sort((a, b) => a.delta - b.delta);
  return out;
}

function applyWeeklyPlayerDevelopment(
  p: Player,
  club: Club,
  clubName: string,
  season: number,
  techBaseYear: number,
  playedThisWeek: boolean,
  rng: RNG
): boolean {
  if (p.career_ending_injury) return false;

  const cur = p.overall;
  if (cur > (p.peak_overall ?? 0)) {
    p.peak_overall = cur;
    p.peak_overall_year = season;
    p.peak_club = p.peak_club ?? clubName;
  }

  const age = p.age;
  const initialPot = p.potential ?? cur;
  const gap = initialPot - cur;
  const dev = getClubDevelopmentProfile(club, p.position, season, techBaseYear);
  const playerPlan = club.manager?.season_plan?.playerPlans?.find(
    (pp) => pp.playerId === p.id || pp.playerName === p.name
  );
  const hasActiveMentor = Boolean(
    p.mentored_by?.mentorId &&
      club.players.some(
        (cp) =>
          (cp.id === p.mentored_by!.mentorId || cp.name === p.mentored_by!.mentorName) &&
          !cp.career_ending_injury
      )
  );
  const isTwilightPreservation = Boolean(playerPlan?.action === 'TWILIGHT_MENTOR' && age >= 29);

  let annualBase: number;
  if (age <= 17) annualBase = 6;
  else if (age <= 19) annualBase = 4;
  else if (age <= 21) annualBase = 3;
  else if (age <= 23) annualBase = 2;
  else if (age <= 25) annualBase = 1;
  else if (age <= 27) annualBase = 0;
  else if (age <= 29) annualBase = p.position === 'GK' ? 1 : -1;
  else if (age <= 31) annualBase = p.position === 'GK' ? 0 : -2;
  else if (age <= 33) annualBase = p.position === 'GK' ? 0 : -3;
  else if (age === 34) annualBase = p.position === 'GK' ? 0 : -4;
  else if (age === 35) annualBase = p.position === 'GK' ? -1 : -6;
  else if (p.position === 'GK') annualBase = age <= 38 ? -2 : -4;
  else annualBase = age <= 37 ? -7 : -8;

  if (annualBase > 0) {
    if (gap <= 0) annualBase = annualBase * 0.25;
    else if (gap <= 2) annualBase = Math.max(0.7, annualBase * 0.55);
    const planSpeedMult = hasActiveMentor ? 1.18 : 1.0;
    const devSpeed = dev.academySpeedMult * dev.trainingSpeedMult * dev.coachMultiplier * planSpeedMult;
    annualBase *= devSpeed;
    if (cur >= 92) annualBase = Math.max(0, annualBase - 2.4);
    else if (cur >= 88) annualBase = Math.max(0, annualBase - 1.5);
  } else if (annualBase < 0 && age >= 27 && age <= 32) {
    const mitigation = Math.min(0.55, dev.declineMitigation + (isTwilightPreservation ? 0.08 : 0));
    annualBase *= 1 - mitigation;
  }

  const playBoost = playedThisWeek && age <= 24 && annualBase > 0 ? 0.015 : 0;
  const weeklyDelta = annualBase / 52 + playBoost + rng.uniform(-0.025, 0.025);
  p._dev_acc = (p._dev_acc ?? 0) + weeklyDelta;

  let ovrChanged = false;
  let stepDir = 0;
  if (p._dev_acc >= 1.0) {
    stepDir = 1;
    p._dev_acc -= 1.0;
  } else if (p._dev_acc <= -1.0) {
    stepDir = -1;
    p._dev_acc += 1.0;
  }

  if (stepDir !== 0) {
    const effectivePotential = p.potential ?? initialPot;
    const clubCeilingCap = Math.max(cur, Math.min(effectivePotential, dev.clubPotentialCeiling));
    let nextOvr = clamp(cur + stepDir, 55, 99);
    if (nextOvr > clubCeilingCap) nextOvr = clubCeilingCap;

    if (nextOvr !== cur) {
      ovrChanged = true;
      p.overall = nextOvr;
      if (p.overall >= (p.peak_overall ?? 0)) {
        p.peak_overall = p.overall;
        p.peak_overall_year = season;
        p.peak_club = clubName;
      }

      const phys = physCurve(age);
      const gk = gkCurve(age);
      const isOutfielder = p.position !== 'GK';
      for (const [attr, val] of Object.entries(p.attributes)) {
        if (NON_DEV_ATTRS.has(attr)) continue;
        if (isOutfielder && GK_ATTRS.has(attr)) continue;

        let d = stepDir;
        if (stepDir > 0) {
          const w = positionGrowthWeight(p.position, attr) * getCoachAttributeGrowthMult(club, attr);
          if (rng.random() > Math.min(0.95, 0.55 * w)) d = 0;
        } else {
          if (GK_ATTRS.has(attr) && gk >= 0 && age <= 34) d = 0;
          else if ((PHYSICAL_ATTRS.has(attr) || FAST_DECLINE_ATTRS.has(attr)) && phys < -2 && rng.random() < 0.45) {
            d = -2;
          }
        }
        if (d !== 0) {
          p.attributes[attr] = clamp(val + d, 20, 99);
        }
      }

      if (stepDir < 0) {
        evaluateAndPruneLostTraits(p);
      }

      if (age >= (p.position === 'GK' ? 34 : 31)) {
        p.potential = Math.max(p.overall, Math.min(p.potential ?? p.overall, p.overall));
      } else if (age >= 28 && p.overall < cur) {
        p.potential = Math.max(p.overall, (p.potential ?? cur) - 1);
      }

      p.squad_role = roleFor({
        overall: p.overall,
        age: p.age,
        squad_role: p.squad_role,
        potential: p.potential,
      });
      recalculatePlayerMarketValue(p, p.season_stats, p.previous_season_overall);
    }
  }

  return ovrChanged;
}

function recordInjuryRetirementsImmediately(
  state: StateFile,
  live: LiveSeasonSchedule,
  newsQueue: WeeklyNewsEvent[]
): void {
  for (const [lgCode, lgInfo] of Object.entries(state.players || {})) {
    const wealthTier = getLeagueWealthTier(lgCode, lgInfo);
    for (const [cname, club] of Object.entries(lgInfo.clubs || {})) {
      const survivors: Player[] = [];
      let changed = false;
      for (const p of club.players || []) {
        if (p.career_ending_injury) {
          changed = true;
          const peakOvr = p.peak_overall ?? p.overall;
          const cw = careerWithSeason(p);
          const detail = `${p.career_ending_injury.diagnosis} (${p.career_ending_injury.competition})`;
          live.retiredThisYear.push({
            name: p.name,
            age: p.age,
            club: cname,
            league: lgCode,
            overall: p.overall,
            peak_overall: peakOvr,
            position: p.position,
            career_apps: cw.apps,
            career_goals: cw.goals,
            career_assists: cw.assists,
            career_seasons: cw.seasons + ((p.season_stats?.apps || 0) > 0 ? 1 : 0),
            career_motm: cw.motm,
            career_champions_cup_wins: cw.champions_cup_wins || 0,
            career_ballon_dor_wins: cw.ballon_dor_wins || 0,
            career_xg: cw.xg || 0,
            retirement_reason: 'CAREER_ENDING_INJURY',
            retirement_detail: detail,
          });
          state.retired_players.push({
            id: p.id,
            name: p.name,
            age_at_retirement: p.age,
            club_at_retirement: cname,
            league_at_retirement: lgCode,
            overall_at_retirement: p.overall,
            peak_overall: peakOvr,
            peak_overall_year: p.peak_overall_year,
            peak_club: p.peak_club ?? cname,
            position: p.position,
            nationality: p.nationality || 'England',
            career_stats: cw,
            retired_year: live.season,
            retirement_reason: 'CAREER_ENDING_INJURY',
            retirement_detail: detail,
            internationalRetired: p.internationalRetired,
            internationalRetiredYear: p.internationalRetiredYear,
            internationalStats: p.internationalStats,
          });
          newsQueue.push({
            id: `inj_ret_${live.season}_${live.currentWeek}_${playerKey(p)}`,
            week: live.currentWeek,
            season: live.season,
            category: 'retirement',
            importance: 'major',
            title: `Career-Ending Injury: ${p.name} forced to retire`,
            detail: `${cname} (${lgCode}) confirm ${p.name} (${p.position}, ${p.overall} OVR) has retired after ${detail}.`,
            entityType: 'player',
            entityName: p.name,
            secondaryClub: cname,
          });
        } else {
          survivors.push(p);
        }
      }
      if (changed) {
        club.players = survivors;
        if (club.finances) {
          club.finances.weekly_wage_bill = calculateSquadWageBill(club.players, wealthTier);
        }
        const retiredIds = new Set(live.retiredThisYear.map((r) => `${r.name}__${r.club}`));
        if (live.preAgreedTransfers?.length) {
          live.preAgreedTransfers = live.preAgreedTransfers.filter((t) => !retiredIds.has(`${t.playerName}__${t.from}`));
        }
        if (live.nextSummerPreAgreed?.length) {
          live.nextSummerPreAgreed = live.nextSummerPreAgreed.filter((t) => !retiredIds.has(`${t.playerName}__${t.from}`));
        }
      }
    }
  }
}

function syncClubLiveFinances(club: Club, season: number): void {
  const fin = club.finances;
  if (!fin) return;
  const rev = fin.season_revenue;
  const exp = fin.season_expenses;
  const totalRev =
    (rev.tv_broadcast || 0) +
    (rev.matchday_tickets || 0) +
    (rev.commercial_sponsors || 0) +
    (rev.prize_money || 0) +
    (rev.player_sales || 0);
  const totalExp =
    (exp.player_wages || 0) +
    (exp.transfer_fees || 0) +
    (exp.stadium_maintenance || 0) +
    (exp.academy_operations || 0) +
    (exp.facility_upkeep || 0) +
    (exp.staff_and_admin || 0) +
    (exp.bonuses_and_taxes || 0) +
    (exp.debt_interest || 0);
  fin.balance = Math.round(fin.balance * 100) / 100;
  fin.net_profit_loss = Math.round((totalRev - totalExp) * 100) / 100;
  fin.weekly_wage_bill = calculateSquadWageBill(club.players || [], fin.league_wealth_tier);
  if (fin.peak_balance_ever === undefined || fin.balance > fin.peak_balance_ever) {
    fin.peak_balance_ever = fin.balance;
    fin.peak_balance_year = season;
  }
  if (fin.lowest_balance_ever === undefined || fin.balance < fin.lowest_balance_ever) {
    fin.lowest_balance_ever = fin.balance;
    fin.lowest_balance_year = season;
  }
}

function findClubAcrossLeagues(
  db: Record<string, LeagueEntry>,
  clubName: string,
  preferredLg: string
): { lg: string; club: Club } | null {
  if (db[preferredLg]?.clubs?.[clubName]) {
    return { lg: preferredLg, club: db[preferredLg].clubs[clubName] };
  }
  for (const [lgCode, lgInfo] of Object.entries(db)) {
    if (lgInfo.clubs[clubName]) return { lg: lgCode, club: lgInfo.clubs[clubName] };
  }
  return null;
}

function buildMatchesDbFromLive(
  state: StateFile,
  live: LiveSeasonSchedule,
  existingMatchesDb: MatchesDatabase | null
): MatchesDatabase {
  const db = state.players;
  const leagueData: MatchesDatabase['leagues'] = {};

  for (const [lgCode, lgInfo] of Object.entries(db)) {
    const prevWeeks = existingMatchesDb?.leagues?.[lgCode]?.weeks || [];
    const tableRows = rankTableRows(live.league_tables[lgCode] || {});
    leagueData[lgCode] = {
      name: lgInfo.name,
      weeks: prevWeeks,
      champion:
        live.league_mw_played >= (live.league_fixtures[lgCode]?.length || 30) && tableRows.length
          ? tableRows[0].club
          : existingMatchesDb?.leagues?.[lgCode]?.champion ?? null,
    };
  }

  const intlSnap = state.international_cycle?.active ? getLiveInternationalSnapshots(state) : null;
  const nationsLeagueOut =
    existingMatchesDb?.nations_league?.phase === 'YEAR_2_FINALS'
      ? existingMatchesDb.nations_league
      : intlSnap?.nationsLeague ?? existingMatchesDb?.nations_league ?? null;
  const alloverLeagueOut =
    existingMatchesDb?.allover_league?.phase === 'YEAR_2_FINALS'
      ? existingMatchesDb.allover_league
      : intlSnap?.alloverLeague ?? existingMatchesDb?.allover_league ?? null;

  const domesticFinal = live.live_domestic_cups
    ? finalizeDomesticCupsData(live.live_domestic_cups, state)
    : null;

  return {
    year: live.season,
    leagues: leagueData,
    champions_cup: buildChampionsDataFromLive(live.live_champions) ?? existingMatchesDb?.champions_cup ?? null,
    second_champions_cup:
      buildChampionsDataFromLive(live.live_second_champions) ?? existingMatchesDb?.second_champions_cup ?? null,
    cup: existingMatchesDb?.cup ?? null,
    custom_cups: existingMatchesDb?.custom_cups,
    domestic_cups:
      domesticFinal && Object.keys(domesticFinal.domesticCupsDb).length
        ? domesticFinal.domesticCupsDb
        : existingMatchesDb?.domestic_cups,
    world_cup: existingMatchesDb?.world_cup ?? null,
    nations_league: nationsLeagueOut,
    allover_league: alloverLeagueOut,
    ...(existingMatchesDb?.friendlies?.length ? { friendlies: existingMatchesDb.friendlies } : {}),
  };
}

function buildLiveDigestAndText(
  state: StateFile,
  matchesDb: MatchesDatabase,
  live: LiveSeasonSchedule,
  extra?: Partial<{
    ballonDor: BallonDorResult | null;
    goldenBoy: YearbookDigest['goldenBoy'];
    worldTots: YearbookDigest['worldTots'];
    leagueTots: YearbookDigest['leagueTots'];
    championsAwards: YearbookDigest['championsAwards'];
    secondChampionsAwards: YearbookDigest['secondChampionsAwards'];
    cupAwards: YearbookDigest['cupAwards'];
    customCupAwards: YearbookDigest['customCupAwards'];
    domesticCupAwards: YearbookDigest['domesticCupAwards'];
    managerOfSeason: YearbookDigest['managerOfSeason'];
    worldHealth: WorldHealthStats;
    puskas: PuskasContender | null;
    puskasTop5: PuskasContender[];
    iconicGoals: IconicGoalRecord[];
  }>
): { digest: YearbookDigest; yearbookText: string } {
  const domesticAwardsFromLive =
    extra?.domesticCupAwards ??
    (live.live_domestic_cups
      ? (() => {
          const fin = finalizeDomesticCupsData(live.live_domestic_cups, state);
          return Object.keys(fin.awards).length ? fin.awards : undefined;
        })()
      : undefined);

  const seasonHattricks: HistoricalHattrickRecord[] = [
    ...(live.allHattricks || []),
    ...(live.championsHattricks || []),
    ...(live.secondChampionsHattricks || []),
  ].map((h, idx) => ({
    id: `ht_${live.season}_${idx}_${h.player}`,
    year: h.year ?? live.season,
    week: h.week,
    player: h.player,
    club: h.club,
    opponent: h.opponent,
    score: h.score,
    goals: h.goals,
    minutes: h.minutes,
    competition: h.competition,
    league: h.league,
    motm: h.motm,
  }));

  const digest = buildYearbookDigest(state, matchesDb, {
    retiredThisYear: live.retiredThisYear,
    internationalRetirements: live.internationalRetirements,
    totalNewgens: live.totalNewgens,
    preSeasonPredictions: live.preSeasonPredictions,
    promotionsRelegations: live.promotionsRelegations,
    rejectedTransfers: live.rejectedTransfers,
    thisSeasonLoans: live.seasonLoans,
    allHattricks: live.allHattricks,
    championsHattricks: live.championsHattricks,
    secondChampionsHattricks: live.secondChampionsHattricks,
    notableMatches: live.notableMatches,
    newRecords: live.newRecords,
    seasonMilestones: live.seasonMilestones,
    repChanges: live.repChanges,
    facilityUpgrades: live.facilityUpgrades,
    facilityDowngrades: live.facilityDowngrades,
    abandonedFacilitiesCount: live.abandonedFacilitiesCount,
    boardActions: live.boardActions,
    managerChanges: live.managerChanges,
    puskas: live.puskasWinner ?? null,
    puskasTop5: live.puskasTop5 ?? [],
    iconicGoals: live.iconicGoals ?? [],
    seasonHattricks,
    ...extra,
    ...(domesticAwardsFromLive ? { domesticCupAwards: domesticAwardsFromLive } : {}),
  });
  const yearbookText = renderYearbookText(state, matchesDb, digest);
  return { digest, yearbookText };
}

export function initializeLiveSeason(
  prevStateInput: StateFile,
  targetSeason?: number,
  seed?: number | null
): SeasonBundle {
  const activeSeed =
    seed !== undefined && seed !== null && Number.isFinite(seed)
      ? Math.floor(seed)
      : prevStateInput.meta?.seed ?? Math.floor(Math.random() * 2147483647) + 1;
  const rng = new RNG(activeSeed);
  const { state } = migrateState(prevStateInput, activeSeed);
  registerCustomRegistriesFromState(state);

  const alreadyFinishedCurrentYear =
    Boolean(state.meta.seasonEnded) ||
    (state.history || []).some((h) => h.year === state.meta.year);
  const season = targetSeason ?? (alreadyFinishedCurrentYear ? state.meta.year + 1 : state.meta.year);

  state.meta.year = season;
  state.meta.seed = activeSeed;
  state.meta.sim_version = SIM_VERSION;
  state.meta.economy_version = 4;
  state.meta.facilities_version = 2;
  state.meta.tech_base_year = state.meta.tech_base_year ?? DEFAULT_TECH_BASE_YEAR;
  state.meta.currentWeek = 0;
  state.meta.seasonEnded = false;
  state.meta.sim_mode = 'weekly';

  ensureNationsInitialized(state, season, rng);
  ensureUniverseManagers(state, season, rng);
  seedClubHistoricRivalries(state.players);
  ensureUniverseLeadership(state.players);
  resetSeasonInternationalStatsForNewSeason(state);
  state.free_agents = state.free_agents || [];
  ensureFreeAgentPool(state.players, state.free_agents, season, rng, 150, state.retired_players);

  const preSeasonInDebt: Record<string, boolean> = {};
  for (const [lgCode, lg] of Object.entries(state.players)) {
    for (const [cname, club] of Object.entries(lg.clubs)) {
      club.morale = Math.round((75.0 + ((club.morale ?? 75.0) - 75.0) * 0.5) * 10) / 10;
      const fin = (club.finances =
        club.finances ||
        createInitialClubFinances(
          club.reputation,
          club.stadium?.capacity || 35000,
          club.academy_rating || 0.65,
          club.players || [],
          lgCode
        ));
      preSeasonInDebt[cname] = fin.balance < 0;
      fin.league_wealth_tier = getLeagueWealthTier(lgCode, lg);
      fin.season_revenue = emptySeasonRevenue();
      fin.season_expenses = emptySeasonExpenses();
      fin.net_profit_loss = 0;
      fin.weekly_wage_bill = calculateSquadWageBill(club.players || [], fin.league_wealth_tier);
      for (const p of club.players || []) {
        p._dev_acc = p._dev_acc ?? 0;
        p.season_stats = p.season_stats || blankSeasonStats();
        p.condition = 100;
        p.sharpness = 75;
      }
    }
  }

  buildAllClubBlueprints(state, season, undefined, state.meta.tech_base_year);
  const preSeasonPredictions = computePreSeasonPredictions(state);
  buildAllClubBlueprints(state, season, preSeasonPredictions, state.meta.tech_base_year);

  const league_fixtures: Record<string, Array<Array<[string, string]>>> = {};
  const league_tables: Record<string, Record<string, Omit<StandingRow, 'pos' | 'club'>>> = {};
  let maxMatchweeks = 0;
  for (const [lgCode, lgInfo] of Object.entries(state.players)) {
    const clubNames = Object.keys(lgInfo.clubs);
    const fix = generateFixtures(clubNames, rng);
    league_fixtures[lgCode] = fix;
    if (fix.length > maxMatchweeks) maxMatchweeks = fix.length;
    league_tables[lgCode] = {};
    for (const cn of clubNames) {
      league_tables[lgCode][cn] = { P: 0, W: 0, D: 0, L: 0, GF: 0, GA: 0, Pts: 0 };
    }
  }

  const league_mw_week_map = buildLeagueMwWeekMap(maxMatchweeks);
  const { championsEntries, secondChampionsEntries } = seedChampionsQualifiers(
    state,
    season,
    preSeasonPredictions
  );

  if (!state.international_cycle?.active) {
    const cycleStart = season % 2 === 1 ? season : season - 1;
    initializeInternationalCycle(state, cycleStart, rng);
  }
  const intlSnapInit = state.international_cycle?.active ? getLiveInternationalSnapshots(state) : null;

  const preseason_friendlies = generatePreSeasonFriendlies(state, rng);
  const keyFriendlyCount = Object.values(preseason_friendlies)
    .flat()
    .filter((f) => f.isKeyFriendly).length;

  const live_season: LiveSeasonSchedule = {
    season,
    currentWeek: 0,
    seasonEnded: false,
    phase: 'PRESEASON_SUMMER_WINDOW',
    phaseLabel: 'Pre-Season Ready',
    windowState: getWindowStateForWeek(0),
    league_fixtures,
    league_tables,
    league_mw_played: 0,
    league_mw_week_map,
    champions_cup_qualifiers: championsEntries,
    second_champions_cup_qualifiers: secondChampionsEntries,
    live_champions: null,
    live_second_champions: null,
    preSeasonPredictions,
    preSeasonInDebt,
    retiredThisYear: [],
    internationalRetirements: [],
    totalNewgens: 0,
    rejectedTransfers: [],
    preAgreedTransfers: [],
    nextSummerPreAgreed: [],
    preAgreedExecutedThisWindow: 0,
    seasonLoans: [],
    live_domestic_cups: initLiveDomesticCupsForSeason(state, season, rng, preSeasonPredictions),
    iconicGoals: [],
    puskasWinner: null,
    puskasTop5: [],
    preseason_friendlies,
    preseason_friendly_results: [],
    allHattricks: [],
    championsHattricks: [],
    secondChampionsHattricks: [],
    notableMatches: [],
    newRecords: [],
    seasonMilestones: [],
    managerChanges: [],
    repChanges: [],
    facilityUpgrades: [],
    facilityDowngrades: [],
    abandonedFacilitiesCount: 0,
    boardActions: [],
    liveBallonDorRace: [],
    prevBallonDorRanks: {},
    awardsCeremonyCompleted: false,
    rollupCompleted: false,
    weeklyNews: [
      {
        id: `preseason_${season}`,
        week: 0,
        season,
        category: 'transfer',
        importance: 'major',
        title: `Season ${season} Calendar & Pre-Season Schedule Published`,
        detail: `5-week Pre-Season opens Week 1 (${keyFriendlyCount} Key Derbies & Marquee Friendlies scheduled). League (${maxMatchweeks} matchweeks) kicks off Week 6.`,
      },
    ],
    weekEvents: {},
    upcomingMilestones: buildCalendarMilestones(0, season, league_mw_week_map),
    thisWeekMatches: [],
  };

  state.live_season = live_season;

  const emptyMatches: MatchesDatabase = {
    year: season,
    leagues: Object.fromEntries(
      Object.entries(state.players).map(([lgCode, lgInfo]) => [
        lgCode,
        { name: lgInfo.name, weeks: [], champion: null },
      ])
    ),
    champions_cup: null,
    second_champions_cup: null,
    cup: null,
    world_cup: null,
    nations_league: intlSnapInit?.nationsLeague ?? null,
    allover_league: intlSnapInit?.alloverLeague ?? null,
    friendlies: [],
  };

  const { digest, yearbookText } = buildLiveDigestAndText(state, emptyMatches, live_season);

  return {
    saveId: '',
    year: season,
    state,
    matchesDb: emptyMatches,
    digest,
    yearbookText,
    updatedAt: new Date().toISOString(),
  };
}

function buildClubMaps(db: Record<string, LeagueEntry>) {
  const clubLookup: Record<string, Club> = {};
  const clubLeague: Record<string, string> = {};
  for (const [lgCode, lgInfo] of Object.entries(db)) {
    for (const [cname, cinfo] of Object.entries(lgInfo.clubs)) {
      clubLookup[cname] = cinfo;
      clubLeague[cname] = lgCode;
    }
  }
  return { clubLookup, clubLeague };
}

function runChampionsMatchday(
  liveChamp: LiveChampionsCupState,
  mdIdx: number,
  isSecondTier: boolean,
  season: number,
  week: number,
  db: Record<string, LeagueEntry>,
  clubLookup: Record<string, Club>,
  clubLeague: Record<string, string>,
  rng: RNG,
  hattricksOut: LiveSeasonSchedule['championsHattricks'],
  thisWeekMatches: LiveSeasonSchedule['thisWeekMatches'],
  newsQueue: WeeklyNewsEvent[],
  clubTierMap: Record<string, 1 | 2>,
  onIconicGoal: (g: IconicGoalRecord) => void
) {
  const compKey = isSecondTier ? 'second_champions' : 'champions';
  const compLabel = isSecondTier ? 'Second Champions Cup' : 'Champions Cup';
  const winPrize = isSecondTier ? 0.42 : 1.05;
  const drawPrize = isSecondTier ? 0.16 : 0.38;
  const baseGate = isSecondTier ? 0.48 : 1.0;

  for (const letter of ['A', 'B', 'C', 'D']) {
    const gm = liveChamp.groupMeta[letter];
    if (!gm || mdIdx >= gm.pairs.length) continue;
    recoverInjuries(clubLookup, gm.teams, rng);
    let [home, away] = gm.pairs[mdIdx];
    if (rng.random() < 0.5) [home, away] = [away, home];
    const m = simulateMatch(
      home,
      away,
      clubLookup[home],
      clubLookup[away],
      rng,
      false,
      compKey,
      `${compLabel} Group ${letter}`,
      {
        season,
        week,
        competitionLabel: compLabel,
        stage: `Group ${letter}`,
        clubTierMap,
        onIconicGoal,
      }
    );
    const hFin = clubLookup[home]?.finances;
    if (hFin) {
      const lgCode = clubLeague[home];
      const gateM = baseGate * getLeagueWealthTier(lgCode, db[lgCode]);
      hFin.balance += gateM;
      hFin.season_revenue.matchday_tickets += gateM;
    }
    hattricksOut.push(...extractHattricks(m, `${compLabel} Group ${letter}`, null, week, season));
    liveChamp.allMatches.push(m);
    gm.matchRecords.push(m);
    gm.mdPlayed += 1;

    const { hg, ag } = m;
    gm.table[home].P += 1;
    gm.table[away].P += 1;
    gm.table[home].GF += hg;
    gm.table[away].GF += ag;
    gm.table[home].GA += ag;
    gm.table[away].GA += hg;
    const creditPrize = (cn: string, amt: number) => {
      const fin = clubLookup[cn]?.finances;
      if (fin && amt > 0) {
        fin.balance += amt;
        fin.season_revenue.prize_money += amt;
      }
    };
    if (hg > ag) {
      gm.table[home].W += 1;
      gm.table[home].Pts += 3;
      gm.table[away].L += 1;
      creditPrize(home, winPrize);
    } else if (ag > hg) {
      gm.table[away].W += 1;
      gm.table[away].Pts += 3;
      gm.table[home].L += 1;
      creditPrize(away, winPrize);
    } else {
      gm.table[home].D += 1;
      gm.table[away].D += 1;
      gm.table[home].Pts += 1;
      gm.table[away].Pts += 1;
      creditPrize(home, drawPrize);
      creditPrize(away, drawPrize);
    }

    thisWeekMatches.push({ competition: `${compLabel} Grp ${letter}`, match: m });
    if (Math.abs(hg - ag) >= 3 || m.isDerby) {
      newsQueue.push({
        id: `${compKey}_g_${week}_${home}_${away}`,
        week,
        season,
        category: 'match',
        importance: 'standard',
        title: `${compLabel}: ${m.h} ${m.sc} ${m.a}`,
        detail: `Group ${letter} Matchday ${mdIdx + 1} clash${m.motm ? ` · MOTM: ${m.motm}` : ''}.`,
        entityType: 'club',
        entityName: hg >= ag ? m.h : m.a,
        secondaryClub: hg >= ag ? m.a : m.h,
        match: m,
      });
    }
  }
}

export function simulateSingleWeek(
  prevBundle: SeasonBundle,
  seed?: number | null
): SeasonBundle {
  const clonedState = structuredClone(prevBundle.state) as StateFile;
  const activeSeed =
    seed !== undefined && seed !== null && Number.isFinite(seed)
      ? Math.floor(seed)
      : (clonedState.meta.seed ?? 104729) + ((clonedState.live_season?.currentWeek ?? 0) + 1) * 7919;
  const rng = new RNG(activeSeed);
  registerCustomRegistriesFromState(clonedState);

  if (!clonedState.live_season || clonedState.live_season.seasonEnded) {
    const initialized = initializeLiveSeason(clonedState, undefined, activeSeed);
    if (initialized.state.live_season) {
      return simulateSingleWeek(initialized, activeSeed);
    }
  }

  const state = clonedState;
  const live = state.live_season!;
  const season = live.season;
  const techBaseYear = state.meta.tech_base_year ?? DEFAULT_TECH_BASE_YEAR;
  const db = state.players;
  const prevMatches = structuredClone(
    prevBundle.matchesDb || {
      year: season,
      leagues: {},
      champions_cup: null,
      second_champions_cup: null,
      cup: null,
    }
  ) as MatchesDatabase;

  const nextWeek = Math.min(TOTAL_CALENDAR_WEEKS, live.currentWeek + 1);
  live.currentWeek = nextWeek;
  state.meta.currentWeek = nextWeek;
  state.meta.sim_mode = 'weekly';

  const weekNews: WeeklyNewsEvent[] = [];
  const thisWeekMatches: LiveSeasonSchedule['thisWeekMatches'] = [];
  const { clubLookup, clubLeague } = buildClubMaps(db);
  const clubTierMap: Record<string, 1 | 2> = {};
  for (const [lgCode, lgInfo] of Object.entries(db)) {
    const t = getLeagueTier(lgCode, lgInfo);
    for (const cn of Object.keys(lgInfo.clubs || {})) clubTierMap[cn] = t;
  }
  const onIconicGoal = (g: IconicGoalRecord) => {
    live.iconicGoals = [...(live.iconicGoals || []), g];
    state.iconic_goals = [...(state.iconic_goals || []), g].slice(-300);
    weekNews.push({
      id: `news_iconic_${g.id}`,
      week: nextWeek,
      season,
      category: 'match',
      importance: 'major',
      title: `Iconic Goal Documented: ${g.scorerName} (${g.scorerClub})`,
      detail: g.narrative,
      entityType: 'player',
      entityName: g.scorerName,
      secondaryClub: g.opponent,
    });
  };

  const standingsBefore = buildStandingsSummary(db, live.league_tables);
  const prevSettledMap: Record<string, { tv: number; comm: number }> =
    ((live as unknown as { _settledRev?: Record<string, { tv: number; comm: number }> })._settledRev) || {};
  (live as unknown as { _settledRev?: Record<string, { tv: number; comm: number }> })._settledRev = prevSettledMap;

  // 1. Weekly Finances (Wages + Upkeep + 1/52 Baseline TV/Commercial Cashflow)
  for (const [lgCode, lgInfo] of Object.entries(db)) {
    const wealthTier = getLeagueWealthTier(lgCode, lgInfo);
    const isTier2 = isTier2League(lgCode, lgInfo);
    const nClubsLg = Object.keys(lgInfo.clubs).length;
    for (const [cname, club] of Object.entries(lgInfo.clubs)) {
      const fin = club.finances;
      if (!fin) continue;
      const wasNeg = fin.balance < 0;
      const wageCostM = (fin.weekly_wage_bill || 0) / 1000;
      const { stadiumCostM, academyCostM, facilityUpkeepCostM, staffAdminCostM } =
        computeFacilityUpkeepWeeklyM(club, wealthTier, isTier2, 1.0);
      fin.season_expenses.player_wages += wageCostM;
      fin.season_expenses.stadium_maintenance += stadiumCostM;
      fin.season_expenses.academy_operations += academyCostM;
      fin.season_expenses.facility_upkeep = (fin.season_expenses.facility_upkeep || 0) + facilityUpkeepCostM;
      fin.season_expenses.staff_and_admin += staffAdminCostM;
      fin.balance -= wageCostM + stadiumCostM + academyCostM + facilityUpkeepCostM + staffAdminCostM;

      // Incremental TV & commercial cashflow (settled before Wk 44 settlement)
      if (nextWeek <= LEAGUE_SETTLEMENT_WEEK - 1) {
        const baseEst = estimateBaseAnnualTvAndComm(club, nClubsLg, wealthTier, isTier2);
        const wTv = baseEst.tvM / (LEAGUE_SETTLEMENT_WEEK - 1);
        const wComm = baseEst.commM / (LEAGUE_SETTLEMENT_WEEK - 1);
        fin.balance += wTv + wComm;
        fin.season_revenue.tv_broadcast += wTv;
        fin.season_revenue.commercial_sponsors += wComm;
        const rec = (prevSettledMap[cname] = prevSettledMap[cname] || { tv: 0, comm: 0 });
        rec.tv += wTv;
        rec.comm += wComm;
      }

      if (!wasNeg && fin.balance < 0 && !live.preSeasonInDebt[cname]) {
        live.preSeasonInDebt[cname] = true;
        weekNews.push({
          id: `debt_mid_${season}_${nextWeek}_${cname}`,
          week: nextWeek,
          season,
          category: 'finance',
          importance: 'major',
          title: `Financial Warning: ${cname} slips into net debt`,
          detail: `Rising weekly wages and facility upkeep pushed ${cname}'s cash reserve to $${fin.balance.toFixed(1)}M.`,
          entityType: 'club',
          entityName: cname,
        });
      }
    }
  }

  // 2. Injury Recovery, Club Ongoing Training Tasks & Player Weekly Development
  for (const lgInfo of Object.values(db)) {
    recoverInjuries(lgInfo.clubs, undefined, rng);
  }
  if (nextWeek === 1 || nextWeek === 22) {
    autoScheduleClubTrainingTasks(state, season, nextWeek, rng);
  }
  advanceClubOngoingTasksWeek(state, live, season, nextWeek, weekNews, rng);

  // 3. Transfer Windows (Summer Wks 1-7, Winter Wks 21-24) & Pre-Agreed Deals
  const windowState = getWindowStateForWeek(nextWeek);
  live.windowState = windowState;

  if (windowState?.open) {
    const touched = new Set<Club>();
    const isSummer = windowState.windowName === 'Summer';
    const freeAgents = (state.free_agents = state.free_agents || []);
    ensureFreeAgentPool(db, freeAgents, season, rng, 150, state.retired_players);
    if (nextWeek === SUMMER_WINDOW_START || nextWeek === WINTER_WINDOW_START) {
      live.preAgreedExecutedThisWindow = 0;
    }
    if (nextWeek === SUMMER_WINDOW_START) {
      trimOverWageSquadsBeforeWindow(db, freeAgents, season, 'Summer', {
        touchedClubsOut: touched,
      });
    }
    const maxMovesThisWeek = windowState.isDeadlineDay
      ? isSummer
        ? 280
        : 150
      : isSummer
      ? 115
      : 65;
    const windowProgressFraction = isSummer
      ? [0.25, 0.42, 0.58, 0.72, 0.85, 0.94, 1.0][Math.max(0, Math.min(6, nextWeek - SUMMER_WINDOW_START))] ?? 1.0
      : [0.35, 0.62, 0.84, 1.0][Math.max(0, Math.min(3, nextWeek - WINTER_WINDOW_START))] ?? 1.0;
    const maxClubArrivalsThisCall = windowState.isDeadlineDay ? 99 : 2;
    const minKeep = isSummer ? 18 : 19;
    const beforeRejCount = live.rejectedTransfers.length;

    let executedPreAgreed = 0;
    const pendingList = live.preAgreedTransfers || [];
    const remainingPending: PreAgreedTransfer[] = [];

    for (const deal of pendingList) {
      if (deal.effectiveWindow !== windowState.windowName || deal.effectiveSeason !== season) {
        remainingPending.push(deal);
        continue;
      }
      if (executedPreAgreed >= maxMovesThisWeek) {
        remainingPending.push(deal);
        continue;
      }
      const sellerFound = findClubAcrossLeagues(db, deal.from, deal.fromLg);
      const buyerFound = findClubAcrossLeagues(db, deal.to, deal.toLg);
      if (!sellerFound || !buyerFound || sellerFound.club === buyerFound.club) continue;

      const target =
        sellerFound.club.players.find((p) => (deal.playerId ? p.id === deal.playerId : p.name === deal.playerName)) ||
        sellerFound.club.players.find((p) => p.name === deal.playerName);
      if (!target) continue;

      target.pending_transfer = null;
      if (target.career_ending_injury || target.retiring_at_contract_end || target.loan_info?.active) continue;
      if ((target.career_stats?.transfers || []).some((t) => t.season === season && t.to !== 'Free Agency')) continue;
      if (sellerFound.club.players.length <= minKeep || buyerFound.club.players.length >= 28) continue;

      const minPosDepth = PRE_AGREE_MIN_DEPTH[target.position] ?? 1;
      const posCount = sellerFound.club.players.filter(
        (p) => p.position === target.position && (target.position !== 'GK' || !p.loan_info?.active)
      ).length;
      if (posCount <= minPosDepth) continue;

      const sTier = getLeagueTier(sellerFound.lg, db[sellerFound.lg]);
      const bTier = getLeagueTier(buyerFound.lg, db[buyerFound.lg]);
      const freshQuote = evaluateTransferTerms(
        target,
        sellerFound.lg,
        sellerFound.club,
        buyerFound.lg,
        buyerFound.club,
        deal.kind,
        rng,
        sTier,
        bTier
      );
      const quote: TransferValuationQuote = {
        ...freshQuote,
        isFreeAgent: deal.isFreeAgent || (target.contract_years_remaining ?? 2) <= 0,
        offeredFeeM: deal.isFreeAgent ? 0 : deal.feeM,
        offeredWage: deal.wageK,
      };
      const bFin = buyerFound.club.finances;
      const budgetSafe =
        !bFin ||
        quote.isFreeAgent ||
        (quote.offeredFeeM <= Math.max(bFin.transfer_budget * 1.15, bFin.balance * 0.45) &&
          bFin.balance - quote.offeredFeeM >= (bTier === 2 ? -2 : -5));
      if (!budgetSafe) continue;

      const ok = executeTransferMove(
        target,
        sellerFound.lg,
        deal.from,
        sellerFound.club,
        buyerFound.lg,
        deal.to,
        buyerFound.club,
        season,
        windowState.windowName,
        deal.kind,
        rng,
        quote,
        sTier,
        bTier
      );
      if (ok) {
        executedPreAgreed++;
        touched.add(sellerFound.club);
        touched.add(buyerFound.club);
        weekNews.push({
          id: `pretx_done_${season}_${nextWeek}_${playerKey(target)}`,
          week: nextWeek,
          season,
          category: 'transfer',
          importance: deal.feeM >= 15 || target.overall >= 81 || deal.isFreeAgent ? 'major' : 'standard',
          title: `Pre-Agreed Deal Completed: ${target.name} joins ${deal.to}`,
          detail: `Agreed Wk ${deal.agreedWeek} (Season ${deal.agreedSeason}) — ${target.position} (${target.overall} OVR) completes ${
            deal.isFreeAgent ? 'free transfer' : `$${deal.feeM.toFixed(1)}M switch`
          } from ${deal.from} on $${deal.wageK}K/wk.`,
          entityType: 'player',
          entityName: target.name,
          secondaryClub: deal.to,
        });
      }
    }

    live.preAgreedTransfers = remainingPending;
    live.preAgreedExecutedThisWindow = (live.preAgreedExecutedThisWindow || 0) + executedPreAgreed;

    const pushTransferNews = (ev: {
      player: Player;
      from: string;
      fromLg: string;
      to: string;
      toLg: string;
      feeM: number;
      isFreeAgent: boolean;
      wageK: number;
    }) => {
      const isMarquee = ev.feeM >= 15 || ev.player.overall >= 82 || (ev.isFreeAgent && ev.player.overall >= 77);
      weekNews.push({
        id: `tx_${season}_${nextWeek}_${playerKey(ev.player)}`,
        week: nextWeek,
        season,
        category: 'transfer',
        importance: isMarquee || windowState.isDeadlineDay ? 'major' : 'standard',
        title: ev.isFreeAgent
          ? `Free Transfer: ${ev.player.name} joins ${ev.to}`
          : `${windowState.isDeadlineDay ? 'Deadline Deal: ' : ''}${ev.player.name} signs for ${ev.to} ($${ev.feeM.toFixed(1)}M)`,
        detail: `${ev.player.position} (${ev.player.overall} OVR, ${ev.player.age}yo) moves from ${ev.from} (${ev.fromLg}) to ${ev.to} (${ev.toLg}) on $${ev.wageK}K/wk.`,
        entityType: 'player',
        entityName: ev.player.name,
        secondaryClub: ev.to,
      });
    };

    const remainingCap = Math.max(0, maxMovesThisWeek - executedPreAgreed);
    if (remainingCap > 0) {
      runTransferWindow(
        db,
        season,
        rng,
        windowState.windowName,
        remainingCap,
        live.rejectedTransfers,
        touched,
        pushTransferNews,
        {
          freeAgents,
          retiredPlayers: state.retired_players,
          maxClubArrivalsThisCall,
          windowProgressFraction,
          reserveLoanSlots: true,
        }
      );
    }

    live.seasonLoans = live.seasonLoans || [];
    if (!isSummer && nextWeek === WINTER_WINDOW_START + 1) {
      evaluateWinterLoanRecalls(db, season, 6, {
        seasonLoansLog: live.seasonLoans,
        touchedClubsOut: touched,
        onRecalled: (ev) => {
          weekNews.push({
            id: `loan_rec_${season}_${nextWeek}_${playerKey(ev.player)}`,
            week: nextWeek,
            season,
            category: 'loan',
            importance: ev.player.overall >= 76 ? 'major' : 'standard',
            title: `Loan Recalled: ${ev.player.name} returns to ${ev.parentClub}`,
            detail: `${ev.parentClub} recalled ${ev.player.position} (${ev.player.overall} OVR) from ${ev.loanClub} (${ev.reason}).`,
            entityType: 'player',
            entityName: ev.player.name,
            secondaryClub: ev.parentClub,
          });
        },
      });
    }

    const dealsBeforeLoans = countSeasonClubDeals(db, season, freeAgents, state.retired_players);
    const remainingArrivalsByClub = new Map<string, number>();
    const maxLoansInByClub = new Map<string, number>();
    const promotedClubNames = new Set<string>();
    for (const lgInfo of Object.values(db)) {
      for (const [cname, club] of Object.entries(lgInfo.clubs)) {
        const targets = getClubSeasonDealTargets(cname, club, season);
        const deal = dealsBeforeLoans.get(cname);
        const curArr = deal?.arrivals ?? 0;
        const winTarget = isSummer ? targets.summerArrivalsTarget : targets.totalArrivalsTarget;
        const progressCap = windowState.isDeadlineDay
          ? winTarget
          : Math.max(curArr, Math.ceil(winTarget * windowProgressFraction));
        remainingArrivalsByClub.set(cname, Math.max(0, progressCap - curArr));
        maxLoansInByClub.set(cname, Math.max(0, targets.maxLoansInSeason - (deal?.loansIn ?? 0)));
        if (targets.isPromoted) promotedClubNames.add(cname);
      }
    }

    runLoanMarketWindow(db, season, windowState.windowName, nextWeek, rng, {
      maxLoans: isSummer
        ? windowState.isDeadlineDay
          ? 140
          : 50
        : windowState.isDeadlineDay
        ? 70
        : 30,
      maxPerClubThisCall: windowState.isDeadlineDay ? 4 : 2,
      seasonLoansLog: live.seasonLoans,
      touchedClubsOut: touched,
      onLoanExecuted: (ev) => {
        weekNews.push(buildLoanNewsEvent(ev, season, nextWeek));
      },
      remainingArrivalsByClub,
      maxLoansInByClub,
      promotedClubNames,
    });

    if (windowState.isDeadlineDay) {
      finalizeTransferWindowTargets(db, freeAgents, season, windowState.windowName, rng, {
        retiredPlayers: state.retired_players,
        touchedClubsOut: touched,
        onTransferExecuted: pushTransferNews,
        onPlayerReleased: (ev) => {
          if (ev.player.overall >= 74) {
            weekNews.push({
              id: `rel_${season}_${nextWeek}_${playerKey(ev.player)}`,
              week: nextWeek,
              season,
              category: 'transfer',
              importance: 'standard',
              title: `Released: ${ev.player.name} departs ${ev.from}`,
              detail: `${ev.player.position} (${ev.player.overall} OVR, ${ev.player.age}yo) exits ${ev.from} for Free Agency.`,
              entityType: 'player',
              entityName: ev.player.name,
              secondaryClub: ev.from,
            });
          }
        },
      });
    }

    // On Summer Deadline Day close, remaining unpoached 0-yr free agents sign 1-year survival extensions
    if (isSummer && windowState.isDeadlineDay) {
      for (const [lgCode, lg] of Object.entries(db)) {
        const wealthTier = getLeagueWealthTier(lgCode, lg);
        const isTier2Club = isTier2League(lgCode, lg);
        for (const [cname, club] of Object.entries(lg.clubs)) {
          let wageChanged = false;
          const overBudget = Boolean(
            club.finances &&
              (club.finances.weekly_wage_bill > club.finances.wage_budget ||
                (club.finances.consecutive_deficit_years || 0) >= 1)
          );
          for (const p of club.players) {
            if (!p.loan_info?.active && (p.contract_years_remaining ?? 1) <= 0) {
              p.contract_years_remaining = 1;
              const baseMarket = calculateWeeklyWage(
                p.overall,
                p.squad_role || 'Squad',
                p.age,
                club.reputation ?? 3.5,
                wealthTier
              );
              p.weekly_wage = overBudget
                ? Math.max(isTier2Club ? 2 : 3, Math.round(baseMarket * 0.88))
                : baseMarket;
              recalculatePlayerMarketValue(p);
              p.release_clause = calculateReleaseClause(
                p.market_value,
                p.squad_role || 'Squad',
                p.overall,
                season + p.overall
              );
              wageChanged = true;
            }
          }
          if (wageChanged) {
            touched.add(club);
            if (club.finances) {
              club.finances.weekly_wage_bill = calculateSquadWageBill(club.players, wealthTier);
            }
          }
          void cname;
        }
      }
      ensureUniverseLeadership(db);
      buildAllClubBlueprints(state, season, live.preSeasonPredictions, techBaseYear, touched);
      weekNews.push({
        id: `summer_close_${season}`,
        week: nextWeek,
        season,
        category: 'transfer',
        importance: 'major',
        title: `Summer Transfer Window Closed (Season ${season})`,
        detail: `All squads locked until Winter Window (Weeks ${WINTER_WINDOW_START}–${WINTER_WINDOW_END}). Future pre-agreements remain active.`,
      });
    } else if (!isSummer && windowState.isDeadlineDay) {
      weekNews.push({
        id: `winter_close_${season}`,
        week: nextWeek,
        season,
        category: 'transfer',
        importance: 'major',
        title: `Winter Transfer Window Closed`,
        detail: `Mid-season registration shuts until next summer.`,
      });
    }

    if (live.rejectedTransfers.length > beforeRejCount) {
      const latestRej = live.rejectedTransfers[live.rejectedTransfers.length - 1];
      weekNews.push({
        id: `tx_rej_${season}_${nextWeek}_${latestRej.player_name}`,
        week: nextWeek,
        season,
        category: 'transfer',
        importance: 'standard',
        title: `Deal Collapsed: ${latestRej.player_name} to ${latestRej.to}`,
        detail: `${latestRej.from} turned down $${latestRej.offered_fee.toFixed(1)}M (${latestRej.reason}).`,
        entityType: 'player',
        entityName: latestRej.player_name,
        secondaryClub: latestRej.to,
      });
    }
  } else if ((nextWeek >= 8 && nextWeek <= 20) || (nextWeek >= 25 && nextWeek <= 39)) {
    // Closed Transfer Window -> clubs can negotiate Pre-Agreed Transfers for the next window (zero annual inflation)
    const isTargetingWinter = nextWeek >= 8 && nextWeek <= 20;
    const effectiveWindow: 'Winter' | 'Summer' = isTargetingWinter ? 'Winter' : 'Summer';
    const effectiveSeason = isTargetingWinter ? season : season + 1;
    const targetList = isTargetingWinter
      ? (live.preAgreedTransfers = live.preAgreedTransfers || [])
      : (live.nextSummerPreAgreed = live.nextSummerPreAgreed || []);
    const seasonCap = isTargetingWinter ? 24 : 55;
    const maxPerWeek = isTargetingWinter ? 4 : 6;

    if (targetList.length < seasonCap) {
      const dealsNow = isTargetingWinter
        ? countSeasonClubDeals(db, season, state.free_agents, state.retired_players)
        : null;
      const allClubsList: Array<{ lg: string; cname: string; club: Club; tier: 1 | 2 }> = [];
      for (const [lgCode, lgInfo] of Object.entries(db)) {
        const tier = getLeagueTier(lgCode, lgInfo);
        for (const [cname, cObj] of Object.entries(lgInfo.clubs)) {
          allClubsList.push({ lg: lgCode, cname, club: cObj, tier });
        }
      }
      rng.shuffle(allClubsList);

      const pendingOutByClub: Record<string, number> = {};
      const pendingInByClub: Record<string, number> = {};
      for (const t of [...(live.preAgreedTransfers || []), ...(live.nextSummerPreAgreed || [])]) {
        pendingOutByClub[t.from] = (pendingOutByClub[t.from] || 0) + 1;
        pendingInByClub[t.to] = (pendingInByClub[t.to] || 0) + 1;
      }

      let agreedThisWeek = 0;
      const buyerSlice = allClubsList.slice(0, Math.min(allClubsList.length, 36));
      for (const buyerEntry of buyerSlice) {
        if (agreedThisWeek >= maxPerWeek || targetList.length >= seasonCap) break;
        const targets = getClubSeasonDealTargets(buyerEntry.cname, buyerEntry.club, effectiveSeason);
        const maxClubIn = isTargetingWinter
          ? Math.min(2, Math.max(0, targets.totalArrivalsTarget - (dealsNow?.get(buyerEntry.cname)?.arrivals ?? 0)))
          : targets.isPromoted
          ? 4
          : 3;
        if ((pendingInByClub[buyerEntry.cname] || 0) >= maxClubIn) continue;
        if (buyerEntry.club.players.length >= 28) continue;

        const bStarters = starterAvg(buyerEntry.club.players);
        const plannedFocus = buyerEntry.club.manager?.season_plan?.recruitmentPriorities?.find(
          (rp) => rp.urgency === 'Critical' || rp.urgency === 'High'
        )?.position;
        const weakestPos = plannedFocus || Object.entries(bStarters).sort((a, b) => a[1] - b[1])[0]?.[0];
        if (!weakestPos) continue;
        const weakOvr = bStarters[weakestPos] ?? 68;

        let bestDeal: {
          seller: typeof buyerEntry;
          player: Player;
          quote: TransferValuationQuote;
          score: number;
          isBosmanPre: boolean;
        } | null = null;

        const sellerSample = allClubsList.filter((s) => s.club !== buyerEntry.club).slice(0, 32);
        for (const sellerEntry of sellerSample) {
          const maxClubOut = isTargetingWinter ? 3 : 4;
          if ((pendingOutByClub[sellerEntry.cname] || 0) >= maxClubOut) continue;
          if (sellerEntry.club.players.length - (pendingOutByClub[sellerEntry.cname] || 0) <= 19) continue;

          for (const p of sellerEntry.club.players) {
            if (p.position !== weakestPos || p.pending_transfer || p.loan_info?.active) continue;
            if (p.retiring_at_contract_end || p.career_ending_injury) continue;
            if ((p.season_stats?.injured_weeks || 0) >= 16) continue;
            if (isOneClubLoyal(p, sellerEntry.club) && !p.transfer_listed) continue;
            if (buyerEntry.tier === 1 && p.overall < 72) continue;
            if (buyerEntry.tier === 2 && sellerEntry.tier === 1 && p.overall >= 78) continue;

            const gain = p.overall - weakOvr;
            if (gain < 2) continue;

            const transfers = p.career_stats?.transfers || [];
            const isBosmanPre = !isTargetingWinter && (p.contract_years_remaining ?? 2) <= 1;
            if (transfers.length > 0 && !isBosmanPre) {
              const lastSeason = transfers[transfers.length - 1].season;
              if (effectiveSeason - lastSeason < 2) continue;
            }

            const posDepth = sellerEntry.club.players.filter(
              (sp) =>
                sp.position === p.position &&
                !sp.pending_transfer &&
                (p.position !== 'GK' || !sp.loan_info?.active)
            ).length;
            if (posDepth <= (PRE_AGREE_MIN_DEPTH[p.position] ?? 1)) continue;

            recalculatePlayerMarketValue(p);
            const valInfo = getMarketValuationBreakdown(p);
            const rawQuote = evaluateTransferTerms(
              p,
              sellerEntry.lg,
              sellerEntry.club,
              buyerEntry.lg,
              buyerEntry.club,
              'ambition',
              rng,
              sellerEntry.tier,
              buyerEntry.tier,
              valInfo
            );
            const quote: TransferValuationQuote = isBosmanPre
              ? {
                  ...rawQuote,
                  isFreeAgent: true,
                  offeredFeeM: 0,
                  canAfford:
                    !buyerEntry.club.finances ||
                    buyerEntry.club.finances.weekly_wage_bill + rawQuote.offeredWage <=
                      buyerEntry.club.finances.wage_budget * 1.05,
                }
              : rawQuote;
            if (!quote.canAfford) continue;

            const styleBonus = sellerEntry.club.playing_style === buyerEntry.club.playing_style ? 0.6 : 0;
            const listedBonus = p.transfer_listed ? 2.2 : 0;
            const sc =
              gain * 2.2 +
              ((p.potential ?? p.overall) - p.overall) * 0.4 +
              styleBonus +
              listedBonus +
              rng.uniform(-0.8, 0.8);
            if (!bestDeal || sc > bestDeal.score) {
              bestDeal = { seller: sellerEntry, player: p, quote, score: sc, isBosmanPre };
            }
          }
        }

        if (bestDeal) {
          const { seller, player, quote, isBosmanPre } = bestDeal;
          const record: PreAgreedTransfer = {
            id: `pre_${season}_${nextWeek}_${playerKey(player)}`,
            playerId: player.id || playerKey(player),
            playerName: player.name,
            playerPos: player.position,
            playerOvr: player.overall,
            from: seller.cname,
            fromLg: seller.lg,
            to: buyerEntry.cname,
            toLg: buyerEntry.lg,
            effectiveWindow,
            effectiveSeason,
            feeM: quote.isFreeAgent ? 0 : quote.offeredFeeM,
            wageK: quote.offeredWage,
            agreedWeek: nextWeek,
            agreedSeason: season,
            kind: 'ambition',
            isFreeAgent: quote.isFreeAgent || isBosmanPre,
          };
          player.pending_transfer = {
            to: buyerEntry.cname,
            toLg: buyerEntry.lg,
            effectiveWindow,
            effectiveSeason,
            feeM: record.feeM,
            wageK: record.wageK,
            agreedWeek: nextWeek,
            agreedSeason: season,
            kind: 'ambition',
            isFreeAgent: record.isFreeAgent,
          };
          targetList.push(record);
          pendingOutByClub[seller.cname] = (pendingOutByClub[seller.cname] || 0) + 1;
          pendingInByClub[buyerEntry.cname] = (pendingInByClub[buyerEntry.cname] || 0) + 1;
          agreedThisWeek++;
          weekNews.push({
            id: record.id,
            week: nextWeek,
            season,
            category: 'transfer',
            importance: record.feeM >= 15 || player.overall >= 82 || record.isFreeAgent ? 'major' : 'standard',
            title: `Pre-Agreement: ${player.name} to join ${buyerEntry.cname} (${effectiveWindow} ${effectiveSeason})`,
            detail: `${seller.cname} and ${buyerEntry.cname} agreed ${
              record.isFreeAgent ? 'a Bosman pre-contract' : `$${record.feeM.toFixed(1)}M future deal`
            } ($${record.wageK}K/wk); executes when the ${effectiveWindow} ${effectiveSeason} window opens.`,
            entityType: 'player',
            entityName: player.name,
            secondaryClub: buyerEntry.cname,
          });
        }
      }
    }
  }

  // 4. League Matchweek (if scheduled for nextWeek)
  currentMatchweekPlayedPlayers.clear();
  const scheduledMw = live.league_mw_week_map[nextWeek];
  if (scheduledMw) {
    const mwIdx = scheduledMw - 1;
    live.league_mw_played = Math.max(live.league_mw_played, scheduledMw);

    for (const [lgCode, lgInfo] of Object.entries(db)) {
      const fixtures = live.league_fixtures[lgCode] || [];
      if (mwIdx >= fixtures.length) continue;
      const wealthTier = getLeagueWealthTier(lgCode, lgInfo);
      const isTier2 = isTier2League(lgCode, lgInfo);
      const clubs = lgInfo.clubs;
      const table = live.league_tables[lgCode];
      const sortedClubsForPos = rankTableRows(table).map((r) => r.club);
      const totalLeagueClubs = Math.max(2, sortedClubsForPos.length);

      const weekMatches: MatchResult[] = [];
      for (const [home, away] of fixtures[mwIdx]) {
        if (!clubs[home] || !clubs[away]) continue;
        const match = simulateMatch(
          home,
          away,
          clubs[home],
          clubs[away],
          rng,
          false,
          'league',
          `League MW${scheduledMw}`,
          {
            season,
            week: nextWeek,
            competitionLabel: lgInfo.name,
            stage: `MW ${scheduledMw}`,
            clubTierMap,
            onIconicGoal,
          }
        );
        live.allHattricks.push(...extractHattricks(match, `${lgInfo.name} MW${scheduledMw}`, lgCode, nextWeek, season));

        const hFin = clubs[home].finances;
        if (hFin) {
          const hRank = Math.max(1, sortedClubsForPos.indexOf(home) + 1);
          const { revenueM } = computeMatchdayDemandAndRevenue(
            clubs[home],
            clubs[away],
            hRank,
            totalLeagueClubs,
            wealthTier,
            isTier2,
            { isDerby: match.isDerby, rivalryIntensity: match.rivalryIntensity }
          );
          hFin.balance += revenueM;
          hFin.season_revenue.matchday_tickets += revenueM;
        }

        const { hg, ag } = match;
        table[home].P += 1;
        table[away].P += 1;
        table[home].GF += hg;
        table[home].GA += ag;
        table[away].GF += ag;
        table[away].GA += hg;
        if (hg > ag) {
          table[home].W += 1;
          table[home].Pts += 3;
          table[away].L += 1;
        } else if (ag > hg) {
          table[away].W += 1;
          table[away].Pts += 3;
          table[home].L += 1;
        } else {
          table[home].D += 1;
          table[away].D += 1;
          table[home].Pts += 1;
          table[away].Pts += 1;
        }

        const margin = Math.abs(hg - ag);
        if (margin >= 4) {
          live.notableMatches.push({ league: lgCode, home, away, score: match.sc, margin });
        }

        // Log big derbies, upsets, or 4+ goal thrashings
        const predH = live.preSeasonPredictions[lgCode]?.[home] ?? 8;
        const predA = live.preSeasonPredictions[lgCode]?.[away] ?? 8;
        const isBigDerby = Boolean(match.isDerby);
        const isShock = (hg > ag && predH - predA >= 6) || (ag > hg && predA - predH >= 6);
        if (isBigDerby || margin >= 4 || isShock) {
          weekNews.push({
            id: `lg_m_${season}_${nextWeek}_${home}_${away}`,
            week: nextWeek,
            season,
            category: 'match',
            importance: isBigDerby || margin >= 5 ? 'major' : 'standard',
            title: `${isBigDerby ? `${match.rivalryLabel || 'Derby'}: ` : ''}${home} ${match.sc} ${away}`,
            detail: `${lgInfo.name} MW${scheduledMw}${match.motm ? ` · MOTM: ${match.motm}` : ''}`,
            entityType: 'club',
            entityName: hg >= ag ? home : away,
            secondaryClub: hg >= ag ? away : home,
            match,
          });
        }

        // Check match injury news (4+ weeks out)
        for (const ev of match.ev || []) {
          if (ev[1] === 'I' && typeof ev[5] === 'number' && ev[5] >= 5) {
            const injuredClub = ev[2] === 'H' ? home : away;
            weekNews.push({
              id: `inj_${season}_${nextWeek}_${ev[3]}`,
              week: nextWeek,
              season,
              category: 'injury',
              importance: ev[6] || ev[5] >= 12 ? 'major' : 'standard',
              title: `Injury Blow: ${ev[3]} (${injuredClub}) ruled out ${ev[5]} wks`,
              detail: ev[7] ? `${ev[7]} suffered in ${home} vs ${away}.` : `Sustained injury during League MW${scheduledMw}.`,
              entityType: 'player',
              entityName: ev[3],
              secondaryClub: injuredClub,
            });
          }
        }

        weekMatches.push(match);
        thisWeekMatches.push({ competition: `${lgInfo.name} MW${scheduledMw}`, league: lgCode, match });
      }

      if (!prevMatches.leagues[lgCode]) {
        prevMatches.leagues[lgCode] = { name: lgInfo.name, weeks: [], champion: null };
      }
      prevMatches.leagues[lgCode].weeks.push(weekMatches);
    }
  }

  // 4b. Pre-Season Friendlies (Weeks 1..5) — build match sharpness & showcase key derbies/tour clashes; excluded from Golden Boot & Ballon d'Or
  if (nextWeek >= PRESEASON_START_WEEK && nextWeek <= PRESEASON_END_WEEK) {
    const friendlyFixtures = live.preseason_friendlies?.[nextWeek] || [];
    if (friendlyFixtures.length > 0) {
      const weekFriendlyMatches: MatchResult[] = [];
      const keyMatchResults: Array<{ competition: string; league?: string; match: MatchResult }> = [];
      const regularMatchResults: Array<{ competition: string; league?: string; match: MatchResult }> = [];
      live.preseason_friendly_results = live.preseason_friendly_results || [];

      for (const fix of friendlyFixtures) {
        const hClub = clubLookup[fix.home];
        const aClub = clubLookup[fix.away];
        if (!hClub || !aClub) continue;
        const m = simulateMatch(
          fix.home,
          fix.away,
          hClub,
          aClub,
          rng,
          false,
          'friendly',
          fix.friendlyLabel || 'Pre-Season Friendly',
          {
            season,
            week: nextWeek,
            competitionLabel: fix.isKeyFriendly
              ? fix.friendlyLabel || 'Key Pre-Season Friendly'
              : 'Pre-Season Friendly',
            stage: `Pre-Season Wk ${nextWeek}`,
            maxSubs: 7,
            clubTierMap,
            isKeyFriendly: fix.isKeyFriendly,
            friendlyLabel: fix.friendlyLabel,
          }
        );

        const hFin = hClub.finances;
        if (hFin) {
          const hLg = db[fix.homeLeague];
          const wealthTier = getLeagueWealthTier(fix.homeLeague, hLg);
          const isTier2 = isTier2League(fix.homeLeague, hLg);
          const { revenueM } = computeMatchdayDemandAndRevenue(
            hClub,
            aClub,
            8,
            Math.max(2, Object.keys(hLg?.clubs || {}).length),
            wealthTier,
            isTier2,
            { isDerby: m.isDerby, rivalryIntensity: m.rivalryIntensity }
          );
          const friendlyGate = revenueM * (fix.isKeyFriendly ? 0.45 : 0.25);
          hFin.balance += friendlyGate;
          hFin.season_revenue.matchday_tickets += friendlyGate;
        }

        weekFriendlyMatches.push(m);
        live.preseason_friendly_results.push({
          week: nextWeek,
          isKeyFriendly: fix.isKeyFriendly,
          friendlyLabel: fix.friendlyLabel,
          match: m,
        });

        const entry = {
          competition: fix.isKeyFriendly
            ? `★ ${fix.friendlyLabel || 'Key Friendly'}`
            : 'Pre-Season Friendly',
          league: fix.homeLeague,
          match: m,
        };
        if (fix.isKeyFriendly) {
          keyMatchResults.push(entry);
          weekNews.push({
            id: `friendly_key_${season}_${nextWeek}_${fix.home}_${fix.away}`,
            week: nextWeek,
            season,
            category: 'match',
            importance: 'major',
            title: `${fix.isDerby && m.rivalryLabel ? m.rivalryLabel : fix.friendlyLabel || 'Key Friendly'}: ${m.h} ${m.sc} ${m.a}`,
            detail: `Pre-Season Week ${nextWeek} showcase (excluded from Golden Boot & Ballon d'Or)${m.motm ? ` · MOTM: ${m.motm}` : ''}.`,
            entityType: 'club',
            entityName: m.hg >= m.ag ? m.h : m.a,
            secondaryClub: m.hg >= m.ag ? m.a : m.h,
            match: m,
          });
        } else {
          regularMatchResults.push(entry);
        }
      }

      thisWeekMatches.push(...keyMatchResults, ...regularMatchResults);
      prevMatches.friendlies = [
        ...(prevMatches.friendlies || []).filter((f) => f.week !== nextWeek),
        { week: nextWeek, matches: weekFriendlyMatches },
      ];
    }
  }

  // 5. Champions Cup & Second Champions Cup Live Progression
  const t1LeagueCodes = Object.keys(db).filter((lg) => !isTier2League(lg, db[lg]));
  const t1ClubCount = t1LeagueCodes.reduce((s, lg) => s + Object.keys(db[lg]?.clubs || {}).length, 0);
  const cupDefs = state.cups;
  const runBuiltinChampions =
    (!cupDefs || (Boolean(cupDefs.champions_cup) && isStandardChampionsCup(cupDefs.champions_cup))) &&
    t1ClubCount >= 12;

  if (nextWeek === CHAMPIONS_DRAW_WEEK) {
    if (runBuiltinChampions && live.champions_cup_qualifiers.length === 12) {
      live.live_champions = createLiveChampionsState(live.champions_cup_qualifiers, false, rng);
      for (const entry of live.champions_cup_qualifiers) {
        const fin = clubLookup[entry.club]?.finances;
        if (fin) {
          fin.balance += 4.2;
          fin.season_revenue.prize_money += 4.2;
        }
      }
      weekNews.push({
        id: `cc_draw_${season}`,
        week: nextWeek,
        season,
        category: 'match',
        importance: 'major',
        title: `Champions Cup Group Draw Complete`,
        detail: `12 clubs drawn into Groups A–D. Matchday 1 kicks off Week ${CHAMPIONS_DRAW_WEEK + 1}.`,
      });
    }
    if (live.second_champions_cup_qualifiers.length === 12) {
      live.live_second_champions = createLiveChampionsState(live.second_champions_cup_qualifiers, true, rng);
      for (const entry of live.second_champions_cup_qualifiers) {
        const fin = clubLookup[entry.club]?.finances;
        if (fin) {
          fin.balance += 1.4;
          fin.season_revenue.prize_money += 1.4;
        }
      }
    }
  }

  const champMdIdx = CHAMPIONS_GROUP_WEEK_MAP[nextWeek];
  if (champMdIdx !== undefined) {
    if (live.live_champions) {
      runChampionsMatchday(
        live.live_champions,
        champMdIdx,
        false,
        season,
        nextWeek,
        db,
        clubLookup,
        clubLeague,
        rng,
        live.championsHattricks,
        thisWeekMatches,
        weekNews,
        clubTierMap,
        onIconicGoal
      );
    }
    if (live.live_second_champions) {
      runChampionsMatchday(
        live.live_second_champions,
        champMdIdx,
        true,
        season,
        nextWeek,
        db,
        clubLookup,
        clubLeague,
        rng,
        live.secondChampionsHattricks,
        thisWeekMatches,
        weekNews,
        clubTierMap,
        onIconicGoal
      );
    }
  }

  if (nextWeek === CHAMPIONS_SEMIS_WEEK) {
    const playSemis = (lc: LiveChampionsCupState, isSecondTier: boolean) => {
      if (lc.semisPlayed) return;
      const winners = ['A', 'B', 'C', 'D'].map((l) => rankTableRows(lc.groupMeta[l].table)[0]?.club).filter(Boolean);
      if (winners.length < 4) return;
      lc.sfTeams = [
        [winners[0], winners[1]],
        [winners[2], winners[3]],
      ];
      const compKey = isSecondTier ? 'second_champions' : 'champions';
      const compLabel = isSecondTier ? 'Second Champions Cup' : 'Champions Cup';
      const sfBonus = isSecondTier ? 1.3 : 3.6;
      const sfGate = isSecondTier ? 0.48 * 0.9 : 1.0 * 0.9;
      lc.sfTeams.forEach(([home, away], idx) => {
        for (const cn of [home, away]) {
          const fin = clubLookup[cn]?.finances;
          if (fin) {
            fin.balance += sfBonus;
            fin.season_revenue.prize_money += sfBonus;
          }
        }
        recoverInjuries(clubLookup, [home, away], rng);
        const m = simulateMatch(
          home,
          away,
          clubLookup[home],
          clubLookup[away],
          rng,
          true,
          compKey,
          `${compLabel} SF${idx + 1}`,
          {
            season,
            week: nextWeek,
            competitionLabel: compLabel,
            stage: `Semi-Final ${idx + 1}`,
            clubTierMap,
            onIconicGoal,
          }
        );
        for (const cn of [home, away]) {
          const fin = clubLookup[cn]?.finances;
          if (fin) {
            const lgCode = clubLeague[cn];
            const g = sfGate * getLeagueWealthTier(lgCode, db[lgCode]);
            fin.balance += g;
            fin.season_revenue.matchday_tickets += g;
          }
        }
        (isSecondTier ? live.secondChampionsHattricks : live.championsHattricks).push(
          ...extractHattricks(m, `${compLabel} SF${idx + 1}`, null, nextWeek, season)
        );
        lc.semis.push(m);
        lc.allMatches.push(m);
        lc.sfWinners.push(m.winner!);
        thisWeekMatches.push({ competition: `${compLabel} Semi-Final`, match: m });
        weekNews.push({
          id: `${compKey}_sf_${season}_${idx}`,
          week: nextWeek,
          season,
          category: 'match',
          importance: 'major',
          title: `${compLabel} Semi: ${m.h} ${m.sc} ${m.a}`,
          detail: `${m.winner} advance to the ${compLabel} Final!`,
          entityType: 'club',
          entityName: m.winner,
          match: m,
        });
      });
      lc.semisPlayed = true;
    };
    if (live.live_champions) playSemis(live.live_champions, false);
    if (live.live_second_champions) playSemis(live.live_second_champions, true);
  }

  if (nextWeek === CHAMPIONS_FINAL_WEEK) {
    const playFinal = (lc: LiveChampionsCupState, isSecondTier: boolean) => {
      if (lc.finalPlayed || lc.sfWinners.length < 2) return;
      let [home, away] = [lc.sfWinners[0], lc.sfWinners[1]];
      if (rng.random() < 0.5) [home, away] = [away, home];
      const compKey = isSecondTier ? 'second_champions' : 'champions';
      const compLabel = isSecondTier ? 'Second Champions Cup' : 'Champions Cup';
      recoverInjuries(clubLookup, [home, away], rng);
      const m = simulateMatch(
        home,
        away,
        clubLookup[home],
        clubLookup[away],
        rng,
        true,
        compKey,
        `${compLabel} FINAL`,
        {
          season,
          week: nextWeek,
          competitionLabel: compLabel,
          stage: 'Final',
          clubTierMap,
          onIconicGoal,
        }
      );
      const gateBase = isSecondTier ? 0.48 * 1.3 : 1.0 * 1.3;
      for (const cn of [home, away]) {
        const fin = clubLookup[cn]?.finances;
        if (fin) {
          const lgCode = clubLeague[cn];
          const g = gateBase * getLeagueWealthTier(lgCode, db[lgCode]);
          fin.balance += g;
          fin.season_revenue.matchday_tickets += g;
        }
      }
      (isSecondTier ? live.secondChampionsHattricks : live.championsHattricks).push(
        ...extractHattricks(m, `${compLabel} FINAL`, null, nextWeek, season)
      );
      lc.finalMatch = m;
      lc.allMatches.push(m);
      lc.champion = m.winner!;
      lc.runnerUp = lc.champion === m.h ? m.a : m.h;
      lc.finalPlayed = true;

      const winBonus = isSecondTier ? 3.6 : 10.5;
      const ruBonus = isSecondTier ? 2.0 : 6.5;
      const winFin = clubLookup[lc.champion]?.finances;
      if (winFin) {
        winFin.balance += winBonus;
        winFin.season_revenue.prize_money += winBonus;
      }
      const ruFin = clubLookup[lc.runnerUp]?.finances;
      if (ruFin) {
        ruFin.balance += ruBonus;
        ruFin.season_revenue.prize_money += ruBonus;
      }
      if (!isSecondTier) {
        clubLookup[lc.champion].trophies.champions_cup_titles += 1;
        clubLookup[lc.champion].trophies.champions_cup_finals += 1;
        clubLookup[lc.runnerUp].trophies.champions_cup_finals += 1;
        for (const p of clubLookup[lc.champion].players) {
          p.career_stats.champions_cup_wins = (p.career_stats.champions_cup_wins || 0) + 1;
        }
      } else {
        clubLookup[lc.champion].trophies.second_champions_cup_titles =
          (clubLookup[lc.champion].trophies.second_champions_cup_titles || 0) + 1;
        clubLookup[lc.champion].trophies.second_champions_cup_finals =
          (clubLookup[lc.champion].trophies.second_champions_cup_finals || 0) + 1;
        clubLookup[lc.runnerUp].trophies.second_champions_cup_finals =
          (clubLookup[lc.runnerUp].trophies.second_champions_cup_finals || 0) + 1;
        for (const p of clubLookup[lc.champion].players) {
          p.career_stats.second_champions_cup_wins = (p.career_stats.second_champions_cup_wins || 0) + 1;
        }
      }

      thisWeekMatches.push({ competition: `${compLabel} FINAL`, match: m });
      weekNews.push({
        id: `${compKey}_final_${season}`,
        week: nextWeek,
        season,
        category: 'award',
        importance: 'major',
        title: `${lc.champion} win the ${compLabel}!`,
        detail: `Defeated ${lc.runnerUp} ${m.sc}${m.pens ? ` (${m.pens.H}-${m.pens.A} pens)` : ''} in the Final.`,
        entityType: 'club',
        entityName: lc.champion,
        secondaryClub: lc.runnerUp,
        match: m,
      });
    };
    if (live.live_champions) playFinal(live.live_champions, false);
    if (live.live_second_champions) playFinal(live.live_second_champions, true);
  }

  // 5b. All-Tier Domestic Cups Progression
  const domCupWeeks = [
    DOMESTIC_CUP_PRELIM_WEEK,
    DOMESTIC_CUP_OPENING_WEEK,
    DOMESTIC_CUP_R16_WEEK,
    DOMESTIC_CUP_QF_WEEK,
    DOMESTIC_CUP_SF1_WEEK,
    DOMESTIC_CUP_SF2_WEEK,
    DOMESTIC_CUP_FINAL_WEEK,
  ];
  if (domCupWeeks.includes(nextWeek)) {
    if (!live.live_domestic_cups) {
      live.live_domestic_cups = initLiveDomesticCupsForSeason(state, season, rng, live.preSeasonPredictions);
    }
    advanceDomesticCupWeek(
      state,
      live.live_domestic_cups,
      nextWeek,
      season,
      rng,
      simulateMatch,
      weekNews,
      thisWeekMatches,
      live.allHattricks,
      recoverInjuries,
      onIconicGoal
    );
  }

  // 6. International Breaks (Weeks 12, 19, 28)
  const breakWindow = INTL_BREAK_WEEK_MAP[nextWeek];
  if (breakWindow && state.international_cycle?.active) {
    const intlMatches = runInternationalBreakWindow(
      state,
      season,
      breakWindow,
      rng,
      { simulateMatch, onIconicGoal },
      nextWeek
    );
    for (const im of intlMatches) {
      thisWeekMatches.push({ competition: im.competition, match: im.match });
    }
    weekNews.push({
      id: `intl_brk_${season}_${breakWindow}`,
      week: nextWeek,
      season,
      category: 'match',
      importance: 'major',
      title: `International Break ${breakWindow} Completed (${intlMatches.length} fixtures)`,
      detail: `European Nations League & Allover World League matchdays completed across all nations.`,
    });
  }

  // 7. Weekly Recovery & Fractional Player Progression + Career-Ending Injury Retirement Check
  const playedSet = new Set(currentMatchweekPlayedPlayers);
  processMatchweekRecoveryAndDecay(db, currentMatchweekPlayedPlayers, nextWeek <= PRESEASON_END_WEEK);

  for (const [lgCode, lgInfo] of Object.entries(db)) {
    void lgCode;
    for (const [cname, club] of Object.entries(lgInfo.clubs)) {
      for (const p of club.players || []) {
        applyWeeklyPlayerDevelopment(
          p,
          club,
          cname,
          season,
          techBaseYear,
          playedSet.has(p),
          rng
        );

        // Veteran final-year retirement announcement (33+ with 0-1 yrs left)
        if (
          !p.retiring_at_contract_end &&
          p.age >= 33 &&
          (p.contract_years_remaining ?? 2) <= 1 &&
          nextWeek >= 15 &&
          nextWeek <= 44 &&
          rng.random() < (p.age >= 37 ? 0.035 : p.age >= 35 ? 0.018 : 0.006)
        ) {
          p.retiring_at_contract_end = true;
          weekNews.push({
            id: `vet_ann_${season}_${nextWeek}_${playerKey(p)}`,
            week: nextWeek,
            season,
            category: 'contract',
            importance: p.overall >= 79 ? 'major' : 'standard',
            title: `${p.name} to retire at contract end`,
            detail: `${cname} veteran (${p.age}yo, ${p.overall} OVR) confirmed this campaign is their final season.`,
            entityType: 'player',
            entityName: p.name,
            secondaryClub: cname,
          });
        }
      }
    }
  }

  // Immediate career-ending injury retirement check
  recordInjuryRetirementsImmediately(state, live, weekNews);

  // 8. Mid-Season Manager Confidence & Live Sackings (Weeks 11..43)
  if (nextWeek >= 11 && nextWeek <= 43 && nextWeek % 2 === 1 && live.league_mw_played >= 8) {
    const usedMgrNames = new Set<string>();
    for (const pm of state.manager_pool || []) usedMgrNames.add(pm.name);
    for (const rm of state.retired_managers || []) usedMgrNames.add(rm.name);
    for (const lg of Object.values(db)) {
      for (const c of Object.values(lg.clubs)) {
        if (c.manager?.name) usedMgrNames.add(c.manager.name);
      }
    }

    for (const [lgCode, lgInfo] of Object.entries(db)) {
      const isTier2 = isTier2League(lgCode, lgInfo);
      const wealthTier = getLeagueWealthTier(lgCode, lgInfo);
      const ranked = rankTableRows(live.league_tables[lgCode] || {});
      const totalClubs = Math.max(2, ranked.length);
      const preds = live.preSeasonPredictions[lgCode] || {};

      for (const row of ranked) {
        const club = lgInfo.clubs[row.club];
        if (!club?.manager) continue;
        const mgr = club.manager;
        const exp = mgr.expected_league_pos ?? preds[row.club] ?? Math.ceil(totalClubs / 2);
        const delta = exp - row.pos;
        const stepShift = delta < -3 ? -3.5 : delta < -1 ? -1.5 : delta >= 3 ? +2.0 : +0.4;
        mgr.board_confidence = clampInt((mgr.board_confidence ?? 72) + stepShift, 10, 99);

        const patience = club.board?.patience ?? 6;
        const sackLine = 26 + (club.board?.ambition ?? 5) * 1.4 - patience * 1.5;
        if (mgr.board_confidence <= sackLine && delta <= -4 && rng.random() < 0.28) {
          const oldName = mgr.name;
          const oldAge = mgr.age;
          const oldRtg = mgr.rating ?? 65;
          const cs = (mgr.career_stats = mgr.career_stats || blankManagerCareerStats());
          cs.times_sacked += 1;
          const lastSpell = cs.clubs_managed[cs.clubs_managed.length - 1];
          if (lastSpell && lastSpell.club === row.club && lastSpell.to_year === undefined) {
            lastSpell.to_year = season;
            lastSpell.exit_reason = `Mid-season dismissal (pos ${row.pos}, exp ${exp})`;
          }
          state.manager_pool = state.manager_pool || [];
          state.manager_pool.push({
            ...mgr,
            id: mgr.id || `MGR_${deterministicHash(oldName).toString(36)}`,
            nationality: mgr.nationality || LEAGUE_HOME_NAT[lgCode] || 'England',
            weekly_wage: mgr.weekly_wage ?? 20,
            rating: clampInt(oldRtg - 2, 34, 96),
            reputation: Math.round(Math.max(1.3, (mgr.reputation ?? 3.2) - 0.15) * 100) / 100,
            last_club: row.club,
            last_league: lgCode,
            unemployed_since: season,
            availability_reason: `Dismissed mid-season by ${row.club} (Season ${season} Wk ${nextWeek})`,
            season_plan: undefined,
          });

          // Hire best fit from pool or generate new
          const eligible = state.manager_pool.filter(
            (pm) => !(pm.last_club === row.club && pm.unemployed_since === season) && !(isTier2 && pm.rating >= 79)
          );
          let hired: PoolManager;
          if (eligible.length) {
            eligible.sort((a, b) => b.rating - a.rating);
            hired = eligible[0];
            const idx = state.manager_pool.indexOf(hired);
            if (idx !== -1) state.manager_pool.splice(idx, 1);
          } else {
            hired = createNewManager(rng, {
              lgCode,
              clubName: row.club,
              clubRep: club.reputation,
              isTier2,
              season,
              ageRange: [34, 52],
              usedNames: usedMgrNames,
              clubStyle: club.playing_style,
              clubFormation: club.in_possession_formation,
            });
          }
          const newWage = calculateManagerWeeklyWageK(hired.rating, hired.reputation, wealthTier, isTier2);
          const hCareer = (hired.career_stats = hired.career_stats || blankManagerCareerStats());
          hCareer.clubs_managed.push({ club: row.club, league: lgCode, from_year: season });

          club.manager = {
            id: hired.id,
            name: hired.name,
            age: hired.age,
            nationality: hired.nationality,
            preferred_style: hired.preferred_style,
            rating: hired.rating,
            reputation: hired.reputation,
            weekly_wage: newWage,
            contract_years_remaining: rng.randint(2, 4),
            years_at_club: 0,
            tenure_start_year: season,
            board_confidence: 74,
            expected_league_pos: exp,
            tactic_bonus: hired.tactic_bonus,
            tactical_dna: hired.tactical_dna,
            adaptability: hired.adaptability,
            career_stats: hCareer,
          };

          const reasonSack = `Dismissed mid-season (${row.pos}/${totalClubs} vs ${exp} expectation).`;
          live.managerChanges.push(
            {
              year: season,
              type: 'SACKED',
              club: row.club,
              league: lgCode,
              managerName: oldName,
              managerAge: oldAge,
              managerRating: oldRtg,
              reason: reasonSack,
            },
            {
              year: season,
              type: 'HIRED',
              club: row.club,
              league: lgCode,
              managerName: hired.name,
              managerAge: hired.age,
              managerRating: hired.rating,
              reason: `Emergency mid-season appointment ($${newWage}K/wk).`,
            }
          );
          if (club.board) {
            club.board.recent_actions = [
              { year: season, category: 'STAFF_HIRE' as const, summary: `Appointed ${hired.name} to replace dismissed ${oldName} (Wk ${nextWeek}).` },
              { year: season, category: 'STAFF_FIRE' as const, summary: `Dismissed ${oldName}: ${reasonSack}` },
              ...(club.board.recent_actions || []),
            ].slice(0, 400);
          }
          weekNews.push({
            id: `mgr_sack_${season}_${nextWeek}_${row.club}`,
            week: nextWeek,
            season,
            category: 'manager',
            importance: 'major',
            title: `Managerial Change at ${row.club}: ${oldName} sacked, ${hired.name} hired`,
            detail: `${row.club} (${row.pos}th in ${lgCode}) replaced ${oldName} with ${hired.name} (${hired.rating} RTG).`,
            entityType: 'club',
            entityName: row.club,
          });
        }
      }
    }
  }

  // 9. Summer Cups & International Tournaments Block (Weeks 39..43)
  const isCupYear = season % 4 === 0;
  const isWorldCupYear = season % 4 === 2;
  const runBuiltinCwc =
    (!cupDefs || (Boolean(cupDefs.club_world_cup) && isStandardCwc(cupDefs.club_world_cup))) &&
    isCupYear &&
    Object.keys(clubLookup).length >= 96;

  if (nextWeek === CWC_RUN_WEEK && runBuiltinCwc && !prevMatches.cup) {
    const allClubs = Object.keys(clubLookup);
    const isExpandedCwc = allClubs.length >= 192;
    const numGroups = isExpandedCwc ? 32 : 16;
    const creditCwcPrize = (cname: string, amountM: number) => {
      const fin = clubLookup[cname]?.finances;
      if (fin && amountM > 0) {
        fin.balance += amountM;
        fin.season_revenue.prize_money += amountM;
      }
    };
    const creditCwcGate = (homeName: string, awayName: string, mult = 1.0) => {
      for (const cname of [homeName, awayName]) {
        const fin = clubLookup[cname]?.finances;
        if (!fin) continue;
        const lgCode = clubLeague[cname];
        const gateM = 0.42 * mult * getLeagueWealthTier(lgCode, db[lgCode]);
        fin.balance += gateM;
        fin.season_revenue.matchday_tickets += gateM;
      }
    };
    for (const c of allClubs) creditCwcPrize(c, 1.8);
    rng.shuffle(allClubs);
    const groupsCwc: Record<string, string[]> = {};
    const groupKeys: string[] = [];
    for (let i = 0; i < numGroups; i++) {
      const letter = isExpandedCwc ? `G${String(i + 1).padStart(2, '0')}` : String.fromCharCode(65 + i);
      groupKeys.push(letter);
      groupsCwc[letter] = allClubs.slice(i * 6, (i + 1) * 6);
    }
    const qualifiers: Array<{ club: string; group: string; pos: number; pts: number }> = [];
    const groupStandings: Record<string, StandingRow[]> = {};
    const groupResults: Record<string, MatchResult[][]> = {};
    const cwcGroupMeta: Record<
      string,
      {
        teams: string[];
        table: Record<string, Omit<StandingRow, 'pos' | 'club'>>;
        weeks: Array<Array<[string, string]>>;
        weekData: MatchResult[][];
      }
    > = {};
    let cwcMaxWeeks = 0;
    for (const [letter, teams] of Object.entries(groupsCwc)) {
      const table: Record<string, Omit<StandingRow, 'pos' | 'club'>> = {};
      for (const t of teams) table[t] = { P: 0, W: 0, D: 0, L: 0, GF: 0, GA: 0, Pts: 0 };
      const weeks = roundRobinGroup(teams);
      if (weeks.length > cwcMaxWeeks) cwcMaxWeeks = weeks.length;
      cwcGroupMeta[letter] = { teams, table, weeks, weekData: [] };
    }

    currentMatchweekPlayedPlayers.clear();
    for (let wIdx = 0; wIdx < cwcMaxWeeks; wIdx++) {
      for (const letter of groupKeys) {
        const meta = cwcGroupMeta[letter];
        const week = meta.weeks[wIdx];
        if (!week) continue;
        recoverInjuries(clubLookup, meta.teams);
        const wm: MatchResult[] = [];
        for (const [home, away] of week) {
          const m = simulateMatch(
            home,
            away,
            clubLookup[home],
            clubLookup[away],
            rng,
            false,
            'cup',
            `CWC Group ${letter}`,
            {
              season,
              week: nextWeek,
              competitionLabel: 'Club World Cup',
              stage: `Group ${letter}`,
              clubTierMap,
              onIconicGoal,
            }
          );
          creditCwcGate(home, away, 1.0);
          live.allHattricks.push(...extractHattricks(m, `CWC Group ${letter}`, null, nextWeek, season));
          const { hg, ag } = m;
          const table = meta.table;
          table[home].P += 1;
          table[away].P += 1;
          table[home].GF += hg;
          table[away].GF += ag;
          table[away].GA += hg;
          table[home].GA += ag;
          if (hg > ag) {
            table[home].W += 1;
            table[home].Pts += 3;
            table[away].L += 1;
            creditCwcPrize(home, 0.6);
          } else if (ag > hg) {
            table[away].W += 1;
            table[away].Pts += 3;
            table[home].L += 1;
            creditCwcPrize(away, 0.6);
          } else {
            table[home].D += 1;
            table[away].D += 1;
            table[home].Pts += 1;
            table[away].Pts += 1;
            creditCwcPrize(home, 0.22);
            creditCwcPrize(away, 0.22);
          }
          wm.push(m);
        }
        meta.weekData.push(wm);
      }
      processMatchweekRecoveryAndDecay(db, currentMatchweekPlayedPlayers);
    }

    for (const letter of groupKeys) {
      const meta = cwcGroupMeta[letter];
      const ranked = rankTableRows(meta.table);
      groupStandings[letter] = ranked;
      groupResults[letter] = meta.weekData;
      ranked.slice(0, 2).forEach((r, idx) => {
        qualifiers.push({ club: r.club, group: letter, pos: idx + 1, pts: r.Pts });
      });
    }

    const qmap: Record<string, string> = {};
    for (const q of qualifiers) qmap[`${q.group}:${q.pos}`] = q.club;
    const firstRoundPairs: Array<[string, string]> = [];
    for (let i = 0; i < groupKeys.length; i += 2) {
      const g1 = groupKeys[i];
      const g2 = groupKeys[i + 1];
      firstRoundPairs.push([qmap[`${g1}:1`], qmap[`${g2}:2`]]);
      firstRoundPairs.push([qmap[`${g2}:1`], qmap[`${g1}:2`]]);
    }

    const knockoutRounds: Record<string, MatchResult[]> = {};
    let winners: string[] = [];
    const firstRoundName = isExpandedCwc ? 'R64' : 'R32';
    const firstRoundRes: MatchResult[] = [];
    for (const [home, away] of firstRoundPairs) {
      creditCwcPrize(home, isExpandedCwc ? 0.75 : 1.1);
      creditCwcPrize(away, isExpandedCwc ? 0.75 : 1.1);
      recoverInjuries(clubLookup, [home, away]);
      const m = simulateMatch(home, away, clubLookup[home], clubLookup[away], rng, true, 'cup', `CWC ${firstRoundName}`, {
        season,
        week: nextWeek,
        competitionLabel: 'Club World Cup',
        stage: firstRoundName,
        clubTierMap,
        onIconicGoal,
      });
      creditCwcGate(home, away, isExpandedCwc ? 1.0 : 1.2);
      live.allHattricks.push(...extractHattricks(m, `CWC ${firstRoundName}`, null, nextWeek, season));
      firstRoundRes.push(m);
      winners.push(m.winner!);
    }
    knockoutRounds[firstRoundName] = firstRoundRes;
    processMatchweekRecoveryAndDecay(db, currentMatchweekPlayedPlayers);

    const remainingRounds = isExpandedCwc ? ['R32', 'R16', 'QF', 'SF'] : ['R16', 'QF', 'SF'];
    const koBonuses: Record<string, number> = { R32: 1.1, R16: 1.8, QF: 2.9, SF: 4.6 };
    const koGates: Record<string, number> = { R32: 1.2, R16: 1.5, QF: 1.5, SF: 1.6 };
    for (const rname of remainingRounds) {
      const roundPairs: Array<[string, string]> = [];
      for (let i = 0; i < winners.length; i += 2) roundPairs.push([winners[i], winners[i + 1]]);
      const res: MatchResult[] = [];
      winners = [];
      for (const [home, away] of roundPairs) {
        creditCwcPrize(home, koBonuses[rname] || 2.0);
        creditCwcPrize(away, koBonuses[rname] || 2.0);
        recoverInjuries(clubLookup, [home, away]);
        const m = simulateMatch(home, away, clubLookup[home], clubLookup[away], rng, true, 'cup', `CWC ${rname}`, {
          season,
          week: nextWeek,
          competitionLabel: 'Club World Cup',
          stage: rname,
          clubTierMap,
          onIconicGoal,
        });
        creditCwcGate(home, away, koGates[rname] ?? 1.5);
        live.allHattricks.push(...extractHattricks(m, `CWC ${rname}`, null, nextWeek, season));
        res.push(m);
        winners.push(m.winner!);
      }
      knockoutRounds[rname] = res;
      processMatchweekRecoveryAndDecay(db, currentMatchweekPlayedPlayers);
    }

    recoverInjuries(clubLookup, [winners[0], winners[1]]);
    const finalMatch = simulateMatch(winners[0], winners[1], clubLookup[winners[0]], clubLookup[winners[1]], rng, true, 'cup', 'CWC FINAL', {
      season,
      week: nextWeek,
      competitionLabel: 'Club World Cup',
      stage: 'Final',
      clubTierMap,
      onIconicGoal,
    });
    creditCwcGate(winners[0], winners[1], 2.2);
    live.allHattricks.push(...extractHattricks(finalMatch, 'CWC FINAL', null, nextWeek, season));
    knockoutRounds.FINAL = [finalMatch];
    const cupWinner = finalMatch.winner!;
    const cupRunnerUp = cupWinner === finalMatch.h ? finalMatch.a : finalMatch.h;
    creditCwcPrize(cupWinner, 10.0);
    creditCwcPrize(cupRunnerUp, 5.8);
    clubLookup[cupWinner].trophies.cwc_titles += 1;
    processMatchweekRecoveryAndDecay(db, currentMatchweekPlayedPlayers);

    const koFormatted: Record<string, ChampionsKnockoutMatch[]> = {};
    for (const [r, ms] of Object.entries(knockoutRounds)) koFormatted[r] = ms.map(mapKoMatch);
    prevMatches.cup = {
      groups: groupStandings,
      group_results: groupResults,
      knockout: koFormatted,
      champion: cupWinner,
    };
    thisWeekMatches.push({ competition: 'Club World Cup FINAL', match: finalMatch });
    weekNews.push({
      id: `cwc_final_${season}`,
      week: nextWeek,
      season,
      category: 'award',
      importance: 'major',
      title: `${cupWinner} win the Club World Cup!`,
      detail: `Beat ${cupRunnerUp} ${finalMatch.sc} to claim the quadrennial global crown.`,
      entityType: 'club',
      entityName: cupWinner,
      secondaryClub: cupRunnerUp,
      match: finalMatch,
    });
  }

  if (nextWeek === CUSTOM_CUPS_WEEK && cupDefs) {
    const standingsNow = buildStandingsSummary(db, live.league_tables);
    const customCupsDb: Record<string, DynamicCupData> = { ...(prevMatches.custom_cups || {}) };
    for (const cupTemplate of Object.values(cupDefs)) {
      if (cupTemplate.id === 'champions_cup' && runBuiltinChampions) continue;
      if (cupTemplate.id === 'club_world_cup' && runBuiltinCwc) continue;
      if (customCupsDb[cupTemplate.id]) continue;
      currentMatchweekPlayedPlayers.clear();
      const res = simulateCustomCup(
        cupTemplate,
        db,
        standingsNow,
        clubLookup,
        clubLeague,
        simulateMatch,
        recoverInjuries,
        rng,
        season,
        () => processMatchweekRecoveryAndDecay(db, currentMatchweekPlayedPlayers),
        onIconicGoal
      );
      if (res) {
        customCupsDb[cupTemplate.id] = res;
        weekNews.push({
          id: `custom_cup_${season}_${cupTemplate.id}`,
          week: nextWeek,
          season,
          category: 'award',
          importance: 'major',
          title: `${res.champion} win ${res.name}`,
          detail: `Defeated ${res.runner_up} in the ${res.shortName} final.`,
          entityType: 'club',
          entityName: res.champion,
          secondaryClub: res.runner_up,
        });
      }
    }
    if (Object.keys(customCupsDb).length) prevMatches.custom_cups = customCupsDb;
  }

  if (nextWeek === WORLD_CUP_WEEK && isWorldCupYear && !prevMatches.world_cup) {
    const wcData = simulateWorldCup(state, season, rng, { simulateMatch, onIconicGoal });
    prevMatches.world_cup = wcData;
    for (const grpWeeks of Object.values(wcData.group_results)) {
      for (const wk of grpWeeks) {
        for (const m of wk) live.allHattricks.push(...extractHattricks(m, 'World Cup', null, m.week ?? nextWeek, season));
      }
    }
    weekNews.push({
      id: `wc_${season}`,
      week: nextWeek,
      season,
      category: 'award',
      importance: 'major',
      title: `${wcData.champion} are World Champions!`,
      detail: `Defeated ${wcData.runner_up} in the FIFA World Cup ${season} Final.`,
      entityType: 'nation',
      entityName: wcData.champion,
    });
    recomputeWorldRanks(state.nations || {}, season);
  }

  if (nextWeek === INTL_FINALS_WEEK) {
    const concludesIntlCycle = season % 2 === 0 && Boolean(state.international_cycle?.active);
    if (concludesIntlCycle) {
      const finalized = finalizeInternationalCycle(state, season, rng, { simulateMatch, onIconicGoal });
      prevMatches.nations_league = finalized.nationsLeague;
      prevMatches.allover_league = finalized.alloverLeague;
      recomputeWorldRanks(state.nations || {}, season);
      weekNews.push({
        id: `intl_finals_${season}`,
        week: nextWeek,
        season,
        category: 'award',
        importance: 'major',
        title: `International League Finals Decided`,
        detail: `ENL Champion: ${finalized.nationsLeague?.champion || '—'} · Allover Champion: ${finalized.alloverLeague?.champion || '—'}.`,
      });
    } else if (season % 2 === 1 && state.international_cycle?.active) {
      const snap = getLiveInternationalSnapshots(state);
      prevMatches.nations_league = snap.nationsLeague;
      prevMatches.allover_league = snap.alloverLeague;
      recomputeWorldRanks(state.nations || {}, season);
    }
  }

  // 10. League Settlement (Week 40)
  if (nextWeek === LEAGUE_SETTLEMENT_WEEK) {
    const settledMap = prevSettledMap;
    for (const [lgCode, lgInfo] of Object.entries(db)) {
      const wealthTier = getLeagueWealthTier(lgCode, lgInfo);
      const isTier2 = isTier2League(lgCode, lgInfo);
      const ranked = rankTableRows(live.league_tables[lgCode] || {});
      const nClubsLg = ranked.length;
      ranked.forEach((row, idx) => {
        const pos = idx + 1;
        const cObj = lgInfo.clubs[row.club];
        if (!cObj?.finances) return;
        const rep = cObj.reputation ?? (isTier2 ? 2.4 : 3.5);
        const posPrizeM = (LEAGUE_POS_BASE_PRIZE_MLN[pos - 1] ?? 1.2) * (isTier2 ? 0.34 : 1.0) * wealthTier * 0.78;
        const parachuteBonusM =
          isTier2 && cObj.division_history?.[String(season - 1)]?.tier === 1
            ? Math.round(6.5 * wealthTier * 100) / 100
            : 0;
        const fullTvM = isTier2
          ? (8.5 + Math.max(0, nClubsLg - pos) * 0.55 + Math.max(0, rep - 1.8) * 1.6) * wealthTier * 0.85 +
            parachuteBonusM
          : (13.5 + Math.max(0, nClubsLg - pos) * 1.15 + Math.max(0, rep - 3.0) * 4.2) * wealthTier * 0.72;
        const fullCommM =
          (isTier2
            ? 2.2 + Math.max(0, rep - 1.8) * 2.6 + (pos <= 3 ? 1.0 : 0)
            : 3.2 + Math.max(0, rep - 2.5) * 6.8 + (pos <= 4 ? 2.5 : 0)) *
          wealthTier *
          0.7;
        const prev = settledMap[row.club] || { tv: 0, comm: 0 };
        const tvRem = Math.max(0, fullTvM - prev.tv);
        const commRem = Math.max(0, fullCommM - prev.comm);
        cObj.finances.season_revenue.prize_money += posPrizeM;
        cObj.finances.season_revenue.tv_broadcast += tvRem;
        cObj.finances.season_revenue.commercial_sponsors += commRem;
        cObj.finances.balance += posPrizeM + tvRem + commRem;
      });
      if (ranked.length) {
        const champName = ranked[0].club;
        if (isTier2) {
          lgInfo.clubs[champName].trophies.tier2_titles =
            (lgInfo.clubs[champName].trophies.tier2_titles || 0) + 1;
        } else {
          lgInfo.clubs[champName].trophies.league_titles += 1;
        }
        if (!state.club_histories[lgCode]) state.club_histories[lgCode] = {};
        for (const r of ranked) {
          if (!state.club_histories[lgCode][r.club]) state.club_histories[lgCode][r.club] = {};
          state.club_histories[lgCode][r.club][String(season)] = r.pos;
        }
        weekNews.push({
          id: `lg_champ_${season}_${lgCode}`,
          week: nextWeek,
          season,
          category: 'award',
          importance: 'major',
          title: `${champName} crowned ${lgInfo.name} Champions!`,
          detail: `Finished 1st with ${ranked[0].Pts} pts (${ranked[0].W}W-${ranked[0].D}D-${ranked[0].L}L).`,
          entityType: 'club',
          entityName: champName,
        });
      }
    }
  }

  // 11. Finance & Debt Audit (Week 45)
  if (nextWeek === FINANCE_AUDIT_WEEK) {
    const standingsNow = buildStandingsSummary(db, live.league_tables);
    const champWinClub = live.live_champions?.champion;
    const scWinClub = live.live_second_champions?.champion;
    const cwcWinClub = prevMatches.cup?.champion;
    const domCupWinClubs = new Set(
      Object.values(live.live_domestic_cups || {})
        .map((c) => c.champion)
        .filter((c): c is string => Boolean(c))
    );
    for (const [lgCode, lgInfo] of Object.entries(db)) {
      const isT2Lg = isTier2League(lgCode, lgInfo);
      const table = standingsNow[lgCode]?.table || [];
      const posByClub = Object.fromEntries(table.map((r) => [r.club, r.pos]));
      for (const [cname, club] of Object.entries(lgInfo.clubs)) {
        const fin = club.finances;
        if (!fin) continue;
        fin.weekly_wage_bill = calculateSquadWageBill(club.players || [], fin.league_wealth_tier);
        const rev = fin.season_revenue;
        const exp = fin.season_expenses;
        rev.tv_broadcast = Math.round(rev.tv_broadcast * 100) / 100;
        rev.matchday_tickets = Math.round(rev.matchday_tickets * 100) / 100;
        rev.commercial_sponsors = Math.round(rev.commercial_sponsors * 100) / 100;
        rev.prize_money = Math.round(rev.prize_money * 100) / 100;
        rev.player_sales = Math.round(rev.player_sales * 100) / 100;
        exp.player_wages = Math.round(exp.player_wages * 100) / 100;
        exp.transfer_fees = Math.round(exp.transfer_fees * 100) / 100;
        exp.stadium_maintenance = Math.round(exp.stadium_maintenance * 100) / 100;
        exp.academy_operations = Math.round(exp.academy_operations * 100) / 100;
        exp.facility_upkeep = Math.round((exp.facility_upkeep || 0) * 100) / 100;
        exp.staff_and_admin = Math.round(exp.staff_and_admin * 100) / 100;

        const lgPos = posByClub[cname] ?? 8;
        let trophyBonusPct = 0;
        if (lgPos === 1 || champWinClub === cname) trophyBonusPct += 0.035;
        else if (lgPos <= 4 || scWinClub === cname) trophyBonusPct += 0.015;
        if (domCupWinClubs.has(cname)) trophyBonusPct += 0.015;
        if (isCupYear && cwcWinClub === cname) trophyBonusPct += 0.025;
        trophyBonusPct = Math.min(0.06, trophyBonusPct);
        const perfBonusM = Math.round(exp.player_wages * trophyBonusPct * 100) / 100;
        const debtInterestM =
          fin.balance < 0 ? Math.round(Math.max(0.25, Math.abs(fin.balance) * 0.09) * 100) / 100 : 0;
        exp.debt_interest = debtInterestM;
        fin.balance -= perfBonusM + debtInterestM;

        const totalRev =
          rev.tv_broadcast + rev.matchday_tickets + rev.commercial_sponsors + rev.prize_money + rev.player_sales;
        const baseOperatingExp =
          exp.player_wages +
          exp.transfer_fees +
          exp.stadium_maintenance +
          exp.academy_operations +
          (exp.facility_upkeep || 0) +
          exp.staff_and_admin +
          perfBonusM +
          debtInterestM;
        const operatingNet = totalRev - baseOperatingExp;
        const profitTaxM = operatingNet > 2.0 ? Math.round((operatingNet - 2.0) * 0.24 * 100) / 100 : 0;
        const repClub = club.reputation ?? (isT2Lg ? 2.3 : 3.5);
        const comfortCap =
          (isT2Lg ? 22 : 145) * Math.max(0.5, fin.league_wealth_tier) * (repClub >= 4.4 ? 1.25 : 1.0);
        const postTaxCash = fin.balance - profitTaxM;
        const dividendSweepM =
          postTaxCash > comfortCap ? Math.round((postTaxCash - comfortCap) * 0.26 * 100) / 100 : 0;
        exp.bonuses_and_taxes = Math.round((perfBonusM + profitTaxM + dividendSweepM) * 100) / 100;
        fin.balance -= profitTaxM + dividendSweepM;

        const totalExp =
          exp.player_wages +
          exp.transfer_fees +
          exp.stadium_maintenance +
          exp.academy_operations +
          (exp.facility_upkeep || 0) +
          exp.staff_and_admin +
          (exp.bonuses_and_taxes || 0) +
          (exp.debt_interest || 0);
        fin.net_profit_loss = Math.round((totalRev - totalExp) * 100) / 100;
        fin.balance = Math.round(fin.balance * 100) / 100;
        fin.consecutive_deficit_years =
          fin.net_profit_loss < 0 || fin.balance < 0 ? (fin.consecutive_deficit_years || 0) + 1 : 0;

        fin.financial_history = fin.financial_history || [];
        if (!fin.financial_history.some((fh) => fh.year === season)) {
          fin.financial_history.push({
            year: season,
            balance: fin.balance,
            total_revenue: Math.round(totalRev * 100) / 100,
            total_expenses: Math.round(totalExp * 100) / 100,
            net: fin.net_profit_loss,
            transfer_spend: exp.transfer_fees,
            transfer_income: rev.player_sales,
            wage_bill: fin.weekly_wage_bill,
          });
        }
        const nextBudgets = computeDynamicBudgets(
          fin,
          club.reputation,
          fin.league_wealth_tier,
          totalRev,
          club.board?.culture
        );
        fin.transfer_budget = nextBudgets.transfer_budget;
        fin.wage_budget = nextBudgets.wage_budget;
      }
    }
    weekNews.push({
      id: `fin_audit_${season}`,
      week: nextWeek,
      season,
      category: 'finance',
      importance: 'major',
      title: `Season ${season} Financial Ledgers Published`,
      detail: `Annual TV settlements, profit taxes, and FFP budgets updated for all clubs.`,
    });
  }

  // 12. Board & Facility Governance (Week 46)
  if (nextWeek === GOVERNANCE_WEEK) {
    const standingsNow = buildStandingsSummary(db, live.league_tables);
    const gov = runAnnualBoardGovernance(state, standingsNow, live.preSeasonPredictions, season, rng);
    live.facilityUpgrades = gov.facilityUpgrades;
    live.facilityDowngrades = gov.facilityDowngrades;
    live.abandonedFacilitiesCount = gov.abandonedFacilitiesCount;
    live.boardActions = gov.boardActions;
    weekNews.push({
      id: `gov_audit_${season}`,
      week: nextWeek,
      season,
      category: 'finance',
      importance: 'standard',
      title: `Board & Infrastructure Review Completed`,
      detail: `${gov.facilityUpgrades.length} facility upgrades, ${gov.facilityDowngrades.length} cost reductions across clubs.`,
    });
  }

  // 13. Promotions/Relegations, Reputation Drift, Rivalries & Manager Lifecycle (Week 47)
  if (nextWeek === LIFECYCLE_PROMO_WEEK) {
    const standingsNow = buildStandingsSummary(db, live.league_tables);
    const promotionsRelegations: Record<string, PromotionRelegationSummary> = {};
    const promotedClubNames = new Set<string>();
    const relegatedClubNames = new Set<string>();

    for (const [lgCode, lgInfo] of Object.entries(db)) {
      if (getLeagueTier(lgCode, lgInfo) !== 1) continue;
      const t2Code = getPairedLeague(lgCode, lgInfo) ?? TIER1_TO_TIER2_MAP[lgCode];
      if (!t2Code || !db[t2Code]) continue;
      const t1Table = standingsNow[lgCode]?.table || [];
      const t2Table = standingsNow[t2Code]?.table || [];
      if (!t1Table.length || !t2Table.length) continue;

      const relSpots = lgInfo.relegation_spots ?? 3;
      const promoSpots = db[t2Code].promotion_spots ?? 3;
      const swapCount = Math.max(
        0,
        Math.min(relSpots, promoSpots, Math.floor(t1Table.length / 4), Math.floor(t2Table.length / 4))
      );
      if (swapCount <= 0) continue;

      const relegatedRows = t1Table.slice(-swapCount);
      const promotedRows = t2Table.slice(0, swapCount);
      for (const r of relegatedRows) relegatedClubNames.add(r.club);
      for (const p of promotedRows) promotedClubNames.add(p.club);
      promotionsRelegations[lgCode] = {
        tier1: lgCode,
        tier1_name: lgInfo.name,
        tier2: t2Code,
        tier2_name: db[t2Code].name,
        relegated: relegatedRows.map((r) => ({ club: r.club, pos: r.pos, pts: r.Pts })),
        promoted: promotedRows.map((p) => ({ club: p.club, pos: p.pos, pts: p.Pts })),
      };
    }
    live.promotionsRelegations = promotionsRelegations;

    for (const [lgCode, data] of Object.entries(standingsNow)) {
      const lgInfo = db[lgCode];
      if (!lgInfo) continue;
      const lgTier = getLeagueTier(lgCode, lgInfo);
      for (const row of data.table) {
        const clubObj = lgInfo.clubs[row.club];
        if (!clubObj) continue;
        clubObj.division_history = clubObj.division_history || {};
        const status: 'CHAMPION' | 'PROMOTED' | 'RELEGATED' | undefined = promotedClubNames.has(row.club)
          ? 'PROMOTED'
          : relegatedClubNames.has(row.club)
          ? 'RELEGATED'
          : row.pos === 1
          ? 'CHAMPION'
          : undefined;
        clubObj.division_history[String(season)] = {
          league: lgCode,
          league_name: data.name,
          tier: lgTier,
          pos: row.pos,
          pts: row.Pts,
          ...(status ? { status } : {}),
        };
      }
    }

    const chRuns: Record<string, string> = {};
    const scRuns: Record<string, string> = {};
    if (live.live_champions) {
      if (live.live_champions.champion) chRuns[live.live_champions.champion] = 'WINNER';
      if (live.live_champions.runnerUp) chRuns[live.live_champions.runnerUp] = 'RUNNER-UP';
    }
    if (live.live_second_champions) {
      if (live.live_second_champions.champion) scRuns[live.live_second_champions.champion] = 'WINNER';
      if (live.live_second_champions.runnerUp) scRuns[live.live_second_champions.runnerUp] = 'RUNNER-UP';
    }
    const cupRuns: Record<string, string> = {};
    if (prevMatches.cup?.champion) cupRuns[prevMatches.cup.champion] = 'CHAMPION';
    const domCupWinnerSet = new Set(
      Object.values(live.live_domestic_cups || {})
        .map((c) => c.champion)
        .filter((c): c is string => Boolean(c))
    );

    for (const [lgCode, data] of Object.entries(standingsNow)) {
      const nClubs = data.table.length;
      if (!nClubs) continue;
      const lgTier = getLeagueTier(lgCode, db[lgCode]);
      const targetRep = lgTier === 2 ? 2.35 : 3.75;
      const minRep = lgTier === 2 ? 1.4 : 2.5;
      const maxRep = lgTier === 2 ? 3.6 : 5.0;
      const preds = live.preSeasonPredictions[lgCode] || {};
      for (const row of data.table) {
        const club = db[lgCode].clubs[row.club];
        const old = club.reputation ?? (lgTier === 2 ? 2.4 : 3.5);
        const pos = row.pos;
        let delta = (((preds[row.club] ?? pos) - pos) / Math.max(1, nClubs - 1)) * 0.1;
        if (pos === 1) delta += 0.04;
        else if (pos <= 3) delta += 0.02;
        else if (pos >= nClubs - 2) delta -= 0.03;
        if (chRuns[row.club] === 'WINNER') delta += 0.08;
        else if (chRuns[row.club] === 'RUNNER-UP') delta += 0.04;
        if (scRuns[row.club] === 'WINNER') delta += 0.04;
        if (domCupWinnerSet.has(row.club)) delta += 0.025;
        if (isCupYear && cupRuns[row.club] === 'CHAMPION') delta += 0.05;
        delta += computeFacilityReputationDelta(club, lgTier === 2, season, techBaseYear);
        delta -= (old - targetRep) * 0.015;
        const updated = Math.round(Math.max(minRep, Math.min(maxRep, old + delta)) * 100) / 100;
        if (updated !== old) {
          club.reputation = updated;
          live.repChanges.push({
            club: row.club,
            league: lgCode,
            old,
            new: updated,
            delta: Math.round((updated - old) * 100) / 100,
          });
        }
      }
    }

    const mgrChanges = runEndOfSeasonManagerLifecycle(state, {
      standingsSummary: standingsNow,
      preSeasonPredictions: live.preSeasonPredictions,
      championsRuns: chRuns,
      secondChampionsRuns: scRuns,
      cupRuns,
      promotedClubNames,
      relegatedClubNames,
      season,
      rng,
    });
    live.managerChanges.push(...mgrChanges);
    for (const mc of mgrChanges.slice(0, 6)) {
      weekNews.push({
        id: `mgr_end_${season}_${mc.type}_${mc.managerName}`,
        week: nextWeek,
        season,
        category: 'manager',
        importance: mc.type === 'SACKED' ? 'major' : 'standard',
        title: `${mc.club || 'Pool'}: ${mc.managerName} (${mc.type.toLowerCase()})`,
        detail: mc.reason,
        entityType: 'club',
        entityName: mc.club || mc.managerName,
      });
    }
  }

  // 14. Ballon d'Or & Golden Boy Awards Ceremony Night (Week 49)
  let ceremonyBallonDor: BallonDorResult | undefined;
  let ceremonyExtraAwards: ReturnType<typeof computeGoldenBoyAndTots> | undefined;
  if (nextWeek === AWARDS_CEREMONY_WEEK) {
    const builtMatches = buildMatchesDbFromLive(state, live, prevMatches);
    ceremonyBallonDor =
      computeBallonDorFromState(state, builtMatches, 500, rng.randint(1, 2147483647)) ?? undefined;
    ceremonyExtraAwards = computeGoldenBoyAndTots(state, builtMatches);
    const allActive: Array<{ club: string; league: string; player: Player }> = [];
    for (const [lgCode, lgInfo] of Object.entries(db)) {
      for (const [cname, cinfo] of Object.entries(lgInfo.clubs)) {
        for (const p of cinfo.players) {
          if ((p.season_stats?.apps || 0) > 0) allActive.push({ club: cname, league: lgCode, player: p });
        }
      }
    }

    const bdorRankByKey: Record<string, number> = {};
    if (ceremonyBallonDor) {
      for (const c of ceremonyBallonDor.top_100 || ceremonyBallonDor.top_10) {
        bdorRankByKey[c.id || c.name] = c.rank;
      }
      const winnerCand = ceremonyBallonDor.top_10[0];
      if (winnerCand) {
        const wEntry = allActive.find((e) =>
          winnerCand.id ? playerKey(e.player) === winnerCand.id : e.player.name === winnerCand.name
        );
        if (wEntry) {
          wEntry.player.career_stats.ballon_dor_wins =
            (wEntry.player.career_stats.ballon_dor_wins || 0) + 1;
        }
        weekNews.push({
          id: `bdor_${season}`,
          week: nextWeek,
          season,
          category: 'award',
          importance: 'major',
          title: `Ballon d'Or Winner ${season}: ${winnerCand.name} (${winnerCand.club})`,
          detail: `Won with ${winnerCand.vote_pct.toFixed(1)}% of the 500-coach global vote (${winnerCand.goals}G, ${winnerCand.assists}A).`,
          entityType: 'player',
          entityName: winnerCand.name,
          secondaryClub: winnerCand.club,
        });
      }
      const runnerCand = ceremonyBallonDor.top_10[1];
      if (runnerCand) {
        const rEntry = allActive.find((e) =>
          runnerCand.id ? playerKey(e.player) === runnerCand.id : e.player.name === runnerCand.name
        );
        if (rEntry) {
          rEntry.player.career_stats.ballon_dor_runner_ups =
            (rEntry.player.career_stats.ballon_dor_runner_ups || 0) + 1;
        }
      }
    }

    if (ceremonyExtraAwards.goldenBoy.length > 0) {
      const gb = ceremonyExtraAwards.goldenBoy[0];
      const gbEntry = allActive.find((e) =>
        gb.id ? playerKey(e.player) === gb.id : e.player.name === gb.name
      );
      if (gbEntry) {
        gbEntry.player.career_stats.golden_boy_wins =
          (gbEntry.player.career_stats.golden_boy_wins || 0) + 1;
      }
      weekNews.push({
        id: `gboy_${season}`,
        week: nextWeek,
        season,
        category: 'award',
        importance: 'major',
        title: `Golden Boy ${season}: ${gb.name} (${gb.club})`,
        detail: `Voted Europe's top U21 talent at ${gb.avg_rating.toFixed(2)} avg rating.`,
        entityType: 'player',
        entityName: gb.name,
        secondaryClub: gb.club,
      });
    }

    if (ceremonyExtraAwards.worldTots?.players?.length) {
      for (const tp of ceremonyExtraAwards.worldTots.players) {
        const entry = allActive.find((e) =>
          tp.id ? playerKey(e.player) === tp.id : e.player.name === tp.name
        );
        if (entry) {
          entry.player.career_stats.tots_selections =
            (entry.player.career_stats.tots_selections || 0) + 1;
        }
      }
    }

    const puskasRes = computeSeasonPuskasAward(state, builtMatches, live);
    live.puskasWinner = puskasRes.winner;
    live.puskasTop5 = puskasRes.top5;
    if (puskasRes.winner) {
      const pEntry = allActive.find((e) =>
        puskasRes.winner?.playerId
          ? playerKey(e.player) === puskasRes.winner.playerId
          : e.player.name === puskasRes.winner?.playerName
      );
      if (pEntry) {
        pEntry.player.career_stats.puskas_wins = (pEntry.player.career_stats.puskas_wins || 0) + 1;
      }
      weekNews.push({
        id: `puskas_${season}`,
        week: nextWeek,
        season,
        category: 'award',
        importance: 'major',
        title: `Puskás Award ${season}: ${puskasRes.winner.playerName} (${puskasRes.winner.club})`,
        detail: `${puskasRes.winner.goalType} (${puskasRes.winner.minute}') in ${puskasRes.winner.competition} vs ${puskasRes.winner.opponent}.`,
        entityType: 'player',
        entityName: puskasRes.winner.playerName,
        secondaryClub: puskasRes.winner.club,
      });
    }

    const seasonHts: HistoricalHattrickRecord[] = [
      ...(live.allHattricks || []),
      ...(live.championsHattricks || []),
      ...(live.secondChampionsHattricks || []),
    ].map((h, idx) => ({
      id: `ht_${season}_${idx}_${h.player}`,
      year: h.year ?? season,
      week: h.week,
      player: h.player,
      club: h.club,
      opponent: h.opponent,
      score: h.score,
      goals: h.goals,
      minutes: h.minutes,
      competition: h.competition,
      league: h.league,
      motm: h.motm,
    }));
    const existingHts = state.historical_hattricks || [];
    const seenHt = new Set(existingHts.map((x) => `${x.year}_${x.player}_${x.opponent}_${x.score}`));
    const mergedHts = [...existingHts];
    for (const h of seasonHts) {
      const k = `${h.year}_${h.player}_${h.opponent}_${h.score}`;
      if (!seenHt.has(k)) {
        seenHt.add(k);
        mergedHts.push(h);
      }
    }
    state.historical_hattricks = mergedHts.slice(-500);

    for (const [lgCode, lgInfo] of Object.entries(db)) {
      const lgTier = getLeagueTier(lgCode, lgInfo);
      for (const [cname, cinfo] of Object.entries(lgInfo.clubs)) {
        for (const p of cinfo.players) {
          const s = p.season_stats;
          if (!s || s.apps <= 0) continue;
          p.career_stats = p.career_stats || blankCareerStats();
          const hist = (p.career_stats.season_history = p.career_stats.season_history || []);
          if (!hist.some((sh) => sh.year === season)) {
            hist.push({
              year: season,
              club: cname,
              league: lgCode,
              league_tier: lgTier,
              age: p.age,
              overall: p.overall,
              apps: s.apps,
              starts: s.starts,
              minutes: s.minutes,
              goals: s.goals,
              assists: s.assists,
              motm: s.motm,
              clean_sheets: s.clean_sheets,
              saves: s.saves,
              xg: Math.round((s.xg || 0) * 100) / 100,
              avg_rating: playerAvgRating(p),
              ballon_dor_rank: bdorRankByKey[playerKey(p)],
            });
          }
        }
      }
    }

    live.awardsCeremonyCompleted = true;
  }

  // 15. Records & Milestones + Contract Countdown (Week 50)
  if (nextWeek === RECORDS_CONTRACT_WEEK) {
    const standingsNow = buildStandingsSummary(db, live.league_tables);
    const checkRecord = (
      key: string,
      value: number,
      meta: { player?: string; club?: string; team?: string; home?: string; away?: string; score?: string }
    ) => {
      const cur = state.records[key];
      if (!cur || value > cur.value) {
        state.records[key] = { value, year: season, tied_years: [], ...meta };
        live.newRecords.push({ record: key, value, year: season, ...meta });
      } else if (value === cur.value) {
        cur.tied_years = cur.tied_years || [];
        cur.tied_years.push(season);
      }
    };
    for (const [lgCode, data] of Object.entries(standingsNow)) {
      if (!data.table.length) continue;
      checkRecord(`most_pts_${lgCode}`, data.table[0].Pts, { team: data.table[0].club });
      checkRecord(`biggest_gd_${lgCode}`, data.table[0].GF - data.table[0].GA, { team: data.table[0].club });
    }
    const allActive: Array<{ club: string; player: Player }> = [];
    for (const lgInfo of Object.values(db)) {
      for (const [cname, cinfo] of Object.entries(lgInfo.clubs)) {
        for (const p of cinfo.players) {
          if ((p.season_stats?.apps || 0) > 0) allActive.push({ club: cname, player: p });
        }
      }
    }
    if (allActive.length) {
      const topG = allActive.reduce((b, c) => (c.player.season_stats.goals > b.player.season_stats.goals ? c : b));
      checkRecord('most_goals_season', topG.player.season_stats.goals, {
        player: topG.player.name,
        club: topG.club,
      });
      const qual = allActive.filter((e) => e.player.season_stats.apps >= 15);
      if (qual.length) {
        const topR = qual.reduce((b, c) => (playerAvgRating(c.player) > playerAvgRating(b.player) ? c : b));
        checkRecord('highest_avg_rating', playerAvgRating(topR.player), {
          player: topR.player.name,
          club: topR.club,
        });
      }
    }

    // Decrement contract_years_remaining & check career milestones
    const thresholds: Array<[keyof Player['career_stats'], number, string]> = [
      ['apps', 100, 'Centurion'],
      ['apps', 300, 'Veteran'],
      ['apps', 500, 'Iron Man'],
      ['goals', 100, 'Century Scorer'],
      ['goals', 200, 'Double Century'],
      ['assists', 100, 'Playmaker'],
      ['ballon_dor_wins', 2, "Back-to-Back Ballon d'Or"],
    ];
    for (const lgInfo of Object.values(db)) {
      for (const [cname, cinfo] of Object.entries(lgInfo.clubs)) {
        for (const p of cinfo.players) {
          if ((p.contract_years_remaining ?? 0) > 0) p.contract_years_remaining -= 1;
          const cw = careerWithSeason(p);
          for (const [stat, threshold, label] of thresholds) {
            const curVal = Number(cw[stat] ?? 0);
            const seenKey = `${stat}_${threshold}`;
            if (curVal >= threshold && !p._milestones_seen?.[seenKey]) {
              live.seasonMilestones.push({
                player: p.name,
                club: cname,
                age: p.age,
                milestone: label,
                stat,
                value: curVal,
              });
              p._milestones_seen = p._milestones_seen || {};
              p._milestones_seen[seenKey] = true;
            }
          }
        }
      }
    }
  }

  // 16. Contract-End Retirements & Expiring Renewals (Week 51)
  if (nextWeek === RETIREMENT_ROLLUP_WEEK && !live.rollupCompleted) {
    const intlRet = processInternationalRetirements(state, season, rng);
    live.internationalRetirements.push(...intlRet);

    for (const [lgCode, lgInfo] of Object.entries(db)) {
      const wealthTier = getLeagueWealthTier(lgCode, lgInfo);
      const isTier2 = isTier2League(lgCode, lgInfo);
      for (const [cname, club] of Object.entries(lgInfo.clubs)) {
        const survivors: Player[] = [];
        for (const p of club.players || []) {
          const isOnLoan = Boolean(p.loan_info?.active);
          const isContractEnd = (p.contract_years_remaining ?? 0) <= 0;
          let shouldRetireNow = !isOnLoan && Boolean(p.retiring_at_contract_end && isContractEnd);

          // Natural retirement check happens at contract end (or 42+ longevity threshold)
          if (!isOnLoan && !shouldRetireNow && (isContractEnd || p.age >= 42)) {
            const verdict = evaluateRetirement(p, rng, p.season_stats, p.previous_season_overall);
            shouldRetireNow = verdict.retire;
            if (shouldRetireNow) {
              p.retiring_at_contract_end = true;
            }
          }

          if (shouldRetireNow) {
            const verdict = p.retiring_at_contract_end
              ? { retire: true, reason: 'NATURAL_AGE' as const, detail: `Retired upon contract expiration at age ${p.age}` }
              : evaluateRetirement(p, rng, p.season_stats, p.previous_season_overall);
            const peakOvr = p.peak_overall ?? p.overall;
            const cw = careerWithSeason(p);
            live.retiredThisYear.push({
              name: p.name,
              age: p.age,
              club: cname,
              league: lgCode,
              overall: p.overall,
              peak_overall: peakOvr,
              position: p.position,
              career_apps: cw.apps,
              career_goals: cw.goals,
              career_assists: cw.assists,
              career_seasons: cw.seasons + ((p.season_stats?.apps || 0) > 0 ? 1 : 0),
              career_motm: cw.motm,
              career_champions_cup_wins: cw.champions_cup_wins || 0,
              career_ballon_dor_wins: cw.ballon_dor_wins || 0,
              career_xg: cw.xg || 0,
              retirement_reason: verdict.reason,
              retirement_detail: verdict.detail,
            });
            state.retired_players.push({
              id: p.id,
              name: p.name,
              age_at_retirement: p.age,
              club_at_retirement: cname,
              league_at_retirement: lgCode,
              overall_at_retirement: p.overall,
              peak_overall: peakOvr,
              peak_overall_year: p.peak_overall_year,
              peak_club: p.peak_club ?? cname,
              position: p.position,
              nationality: p.nationality || 'England',
              career_stats: cw,
              retired_year: season,
              retirement_reason: verdict.reason,
              retirement_detail: verdict.detail,
              internationalRetired: p.internationalRetired,
              internationalRetiredYear: p.internationalRetiredYear,
              internationalStats: p.internationalStats,
            });
            if (peakOvr >= 80 || (cw.ballon_dor_wins || 0) > 0 || p.overall >= 76) {
              weekNews.push({
                id: `ret_${season}_${playerKey(p)}`,
                week: nextWeek,
                season,
                category: 'retirement',
                importance: peakOvr >= 85 ? 'major' : 'standard',
                title: `Retirement: ${p.name} hangs up boots (${p.age}yo)`,
                detail: `${cname} icon retires with ${cw.apps} career apps, ${cw.goals} goals (Peak ${peakOvr} OVR).`,
                entityType: 'player',
                entityName: p.name,
                secondaryClub: cname,
              });
            }
          } else {
            // Expiring player not retiring (and not on loan): attempt renewal or transfer-list valuable players / let fringe run out
            if (!isOnLoan && (p.contract_years_remaining ?? 1) <= 1) {
              const marketWage = calculateWeeklyWage(p.overall, p.squad_role || 'Squad', p.age, club.reputation ?? 3.5, wealthTier);
              const fin = club.finances;
              const isStrained = Boolean(
                fin && (fin.weekly_wage_bill > fin.wage_budget || fin.balance < (isTier2 ? 1.5 : 4.0))
              );
              const pPlan = club.manager?.season_plan?.playerPlans?.find(
                (pp) => pp.playerId === p.id || pp.playerName === p.name
              );
              const wantsExitPlan =
                pPlan?.contractDirective === 'Sell Before Expiry' ||
                pPlan?.contractDirective === 'Let Expire / Offload';
              const renewProb =
                wantsExitPlan
                  ? 0.08
                  : p.squad_role === 'Generational' || p.squad_role === 'Star' || p.squad_role === 'Important'
                  ? 0.72
                  : p.squad_role === 'Starting'
                  ? 0.64
                  : p.age >= 30
                  ? 0.36
                  : 0.48;
              if (!isStrained && rng.random() < renewProb) {
                p.contract_years_remaining = pPlan?.contractDirective === 'Lock Long-Term' ? rng.randint(4, 5) : rng.randint(2, 4);
                p.weekly_wage = Math.max(isTier2 ? 2 : 3, Math.round(marketWage * rng.uniform(0.96, 1.1)));
                p.transfer_listed = false;
                p.transfer_list_reason = undefined;
                recalculatePlayerMarketValue(p);
                p.release_clause = calculateReleaseClause(p.market_value, p.squad_role || 'Squad', p.overall, season + p.overall);
              } else if ((p.contract_years_remaining ?? 1) === 1 && !p.transfer_listed) {
                const valM = (p.market_value || 0) / 1_000_000;
                if (valM >= (isTier2 ? 2.5 : 10) && p.overall >= (isTier2 ? 64 : 74) && p.age <= 32) {
                  p.transfer_listed = true;
                  p.transfer_list_reason = wantsExitPlan
                    ? 'Club Cash-In Before Expiry'
                    : 'Refused Extension — Listed for Cash-In';
                }
              }
            }
            survivors.push(p);
          }
        }
        club.players = survivors;
        if (club.finances) {
          club.finances.weekly_wage_bill = calculateSquadWageBill(club.players, wealthTier);
        }
      }
    }
    const retiredKeysNow = new Set(live.retiredThisYear.map((r) => `${r.name}__${r.club}`));
    if (live.preAgreedTransfers?.length) {
      live.preAgreedTransfers = live.preAgreedTransfers.filter((t) => !retiredKeysNow.has(`${t.playerName}__${t.from}`));
    }
    if (live.nextSummerPreAgreed?.length) {
      live.nextSummerPreAgreed = live.nextSummerPreAgreed.filter((t) => !retiredKeysNow.has(`${t.playerName}__${t.from}`));
    }
    live.rollupCompleted = true;
  }

  // Sync live weekly club finances (balance rounding, extremes, net_profit_loss, wage bill)
  for (const lgInfo of Object.values(db)) {
    for (const club of Object.values(lgInfo.clubs)) {
      syncClubLiveFinances(club, season);
    }
  }

  // Build up-to-date MatchesDb & Digest
  const matchesDb = buildMatchesDbFromLive(state, live, prevMatches);
  let provisionalBallonDor: BallonDorResult | null = null;
  if (!live.awardsCeremonyCompleted) {
    provisionalBallonDor = buildProvisionalBallonDor(state, live, matchesDb);
    live.prevBallonDorRanks = Object.fromEntries(live.liveBallonDorRace.map((c) => [c.id, c.rank]));
    live.liveBallonDorRace = computeLiveBallonDorRace(state, live, matchesDb, provisionalBallonDor);
  }

  const { phase, phaseLabel } = describeWeekPhase(nextWeek, season, live.league_mw_week_map);
  live.phase = phase;
  live.phaseLabel = phaseLabel;
  live.thisWeekMatches = thisWeekMatches;
  live.upcomingMilestones = buildCalendarMilestones(nextWeek, season, live.league_mw_week_map);

  if (weekNews.length) {
    live.weekEvents[nextWeek] = weekNews;
    live.weeklyNews = [...weekNews, ...live.weeklyNews].slice(0, 140);
  }

  const { digest, yearbookText } = buildLiveDigestAndText(state, matchesDb, live, {
    ballonDor: live.awardsCeremonyCompleted
      ? ceremonyBallonDor ?? prevBundle.digest?.ballonDor ?? undefined
      : provisionalBallonDor,
    goldenBoy: ceremonyExtraAwards?.goldenBoy ?? prevBundle.digest?.goldenBoy,
    worldTots: ceremonyExtraAwards?.worldTots ?? prevBundle.digest?.worldTots,
    leagueTots: ceremonyExtraAwards?.leagueTots ?? prevBundle.digest?.leagueTots,
  });

  // 17. Week 52: Season End -> push official SeasonHistoryEntry & lock Season Ended flag
  if (nextWeek >= SEASON_END_WEEK) {
    live.seasonEnded = true;
    state.meta.seasonEnded = true;

    if (!state.history.some((h) => h.year === season)) {
      const leagueChamps: Record<string, string> = {};
      for (const [lgCode, data] of Object.entries(digest.standings)) {
        if (data.table.length) leagueChamps[lgCode] = data.table[0].club;
      }
      const awardSummary: SeasonAwardWinnersSummary = {
        golden_boot: digest.globalBoot,
        manager_of_season: digest.managerOfSeason
          ? {
              league: digest.managerOfSeason.league,
              club: digest.managerOfSeason.club,
              manager: digest.managerOfSeason.manager,
              delta: digest.managerOfSeason.delta,
            }
          : null,
        champions_golden_boot: digest.championsAwards?.golden_boot ?? null,
        champions_mvp: digest.championsAwards?.mvp ?? null,
        champions_golden_glove: digest.championsAwards?.golden_glove ?? null,
        second_champions_golden_boot: digest.secondChampionsAwards?.golden_boot ?? null,
        second_champions_mvp: digest.secondChampionsAwards?.mvp ?? null,
        second_champions_golden_glove: digest.secondChampionsAwards?.golden_glove ?? null,
        cwc_golden_boot: digest.cupAwards?.golden_boot ?? null,
        world_cup_awards: matchesDb.world_cup?.awards ?? null,
        nations_league_awards: matchesDb.nations_league?.awards ?? null,
        allover_league_awards: matchesDb.allover_league?.awards ?? null,
        ballon_dor_podium: (digest.ballonDor?.top_10 || []).slice(0, 3).map((c) => ({
          rank: c.rank,
          name: c.name,
          club: c.club,
          league: c.league,
          position: c.position,
          vote_pct: c.vote_pct,
        })),
        golden_boy: digest.goldenBoy?.[0]
          ? {
              name: digest.goldenBoy[0].name,
              club: digest.goldenBoy[0].club,
              league: digest.goldenBoy[0].league,
              age: digest.goldenBoy[0].age,
              position: digest.goldenBoy[0].position,
              avg_rating: digest.goldenBoy[0].avg_rating,
            }
          : null,
        puskas: digest.puskas ?? null,
        puskas_top5: digest.puskasTop5 ?? [],
        league_awards: Object.fromEntries(
          Object.entries(digest.leagueAwards).map(([lg, aw]) => [
            lg,
            {
              golden_boot: aw.golden_boot,
              golden_glove: aw.golden_glove,
              playmaker: aw.playmaker,
              player_of_season: aw.player_of_season,
              young_player: aw.young_player,
            },
          ])
        ),
      };

      const domCupSummary = matchesDb.domestic_cups
        ? Object.fromEntries(
            Object.entries(matchesDb.domestic_cups)
              .filter(([, dc]) => dc.champion && dc.champion !== 'TBD')
              .map(([cid, dc]) => [cid, dc.champion])
          )
        : undefined;
      const domCupRuSummary = matchesDb.domestic_cups
        ? Object.fromEntries(
            Object.entries(matchesDb.domestic_cups)
              .filter(([, dc]) => dc.runner_up && dc.runner_up !== 'TBD')
              .map(([cid, dc]) => [cid, dc.runner_up])
          )
        : undefined;

      state.history.push({
        year: season,
        league_champions: leagueChamps,
        champions_cup_champion: matchesDb.champions_cup?.champion ?? null,
        champions_cup_runner_up: matchesDb.champions_cup?.runner_up ?? null,
        second_champions_cup_champion: matchesDb.second_champions_cup?.champion ?? null,
        second_champions_cup_runner_up: matchesDb.second_champions_cup?.runner_up ?? null,
        cup_champion: matchesDb.cup?.champion ?? null,
        domestic_cup_champions: domCupSummary && Object.keys(domCupSummary).length ? domCupSummary : undefined,
        domestic_cup_runners_up: domCupRuSummary && Object.keys(domCupRuSummary).length ? domCupRuSummary : undefined,
        world_cup_champion: matchesDb.world_cup?.champion ?? null,
        world_cup_runner_up: matchesDb.world_cup?.runner_up ?? null,
        nations_league_champion: matchesDb.nations_league?.champion ?? null,
        allover_league_champion: matchesDb.allover_league?.champion ?? null,
        promotions_relegations: live.promotionsRelegations,
        ballon_dor: digest.ballonDor?.winner ?? null,
        golden_boy: digest.goldenBoy?.[0]?.name ?? null,
        puskas: digest.puskas?.playerName ?? null,
        world: digest.worldHealth,
        award_winners: awardSummary,
      });
    }

    const champPairKeys: Array<[string, string]> = [];
    if (matchesDb.champions_cup) {
      for (const m of matchesDb.champions_cup.semis || []) champPairKeys.push([m.home, m.away]);
      if (matchesDb.champions_cup.final && matchesDb.champions_cup.final.home !== 'TBD') {
        champPairKeys.push([matchesDb.champions_cup.final.home, matchesDb.champions_cup.final.away]);
      }
    }
    const secPairKeys: Array<[string, string]> = [];
    if (matchesDb.second_champions_cup) {
      for (const m of matchesDb.second_champions_cup.semis || []) secPairKeys.push([m.home, m.away]);
      if (matchesDb.second_champions_cup.final && matchesDb.second_champions_cup.final.home !== 'TBD') {
        secPairKeys.push([matchesDb.second_champions_cup.final.home, matchesDb.second_champions_cup.final.away]);
      }
    }
    const seasonTransfers = Object.values(db).flatMap((lg) =>
      Object.values(lg.clubs).flatMap((c) =>
        (c.players || []).flatMap((p) =>
          (p.career_stats?.transfers || [])
            .filter((t) => t.season === season && t.from !== 'Free Agency' && t.to !== 'Free Agency')
            .map((t) => ({
              season: t.season,
              player: p.name,
              position: p.position,
              age: p.age,
              overall: p.overall,
              market_value: p.market_value,
              fee_paid: t.fee_paid,
              from: t.from,
              from_lg: t.from_lg,
              to: t.to,
              to_lg: t.to_lg,
            }))
        )
      )
    );
    updateDynamicRivalries(db, digest.standings, champPairKeys, secPairKeys, seasonTransfers, season);

    weekNews.push({
      id: `season_end_${season}`,
      week: nextWeek,
      season,
      category: 'award',
      importance: 'major',
      title: `Season ${season} Concluded!`,
      detail: `All competitions & awards finalized. Start Season ${season + 1} from the Season End menu.`,
    });
    live.weekEvents[nextWeek] = weekNews;
    live.weeklyNews = [weekNews[weekNews.length - 1], ...live.weeklyNews].slice(0, 140);
  }

  return {
    saveId: prevBundle.saveId,
    year: season,
    state,
    matchesDb,
    digest,
    yearbookText,
    updatedAt: new Date().toISOString(),
  };
}

export function advanceWeeks(
  bundle: SeasonBundle,
  options: { mode: WeeklyAdvanceMode; count?: number },
  seed?: number | null,
  onProgress?: (stage: string, pct: number) => void
): WeeklyAdvanceOutput {
  let working = bundle;
  if (!working.state.live_season) {
    working = initializeLiveSeason(working.state, undefined, seed);
  }
  const startWeek = working.state.live_season?.currentWeek ?? 0;
  if (startWeek >= TOTAL_CALENDAR_WEEKS || working.state.live_season?.seasonEnded) {
    return { finalBundle: working, snapshots: [] };
  }

  let targetEndWeek = startWeek + 1;
  if (options.mode === 'count') {
    targetEndWeek = Math.min(TOTAL_CALENDAR_WEEKS, startWeek + Math.max(1, options.count || 1));
  } else if (options.mode === 'season_end') {
    targetEndWeek = TOTAL_CALENDAR_WEEKS;
  } else if (options.mode === 'deadline') {
    if (startWeek < SUMMER_WINDOW_END) targetEndWeek = SUMMER_WINDOW_END;
    else if (startWeek < WINTER_WINDOW_END) targetEndWeek = WINTER_WINDOW_END;
    else targetEndWeek = SEASON_END_WEEK;
  } else if (options.mode === 'next_event') {
    const milestones = working.state.live_season?.upcomingMilestones || [];
    const nextMs = milestones.find((m) => m.week > startWeek);
    targetEndWeek = nextMs ? nextMs.week : TOTAL_CALENDAR_WEEKS;
  }

  const totalSteps = Math.max(1, targetEndWeek - startWeek);
  const snapshots: WeeklyAdvanceStepResult[] = [];
  for (let i = 0; i < totalSteps; i++) {
    const curSeed = seed !== undefined && seed !== null ? seed + i : undefined;
    working = simulateSingleWeek(working, curSeed);
    const wk = working.state.live_season?.currentWeek ?? startWeek + i + 1;
    snapshots.push({ week: wk, bundle: working });
    onProgress?.(
      `Week ${wk}/52 · ${working.state.live_season?.phaseLabel || ''}`,
      Math.round(((i + 1) / totalSteps) * 100)
    );
    if (wk >= TOTAL_CALENDAR_WEEKS) break;
  }

  return { finalBundle: working, snapshots };
}

export function startNextSeasonFromWeek52(
  completedBundle: SeasonBundle,
  seed?: number | null
): SeasonBundle {
  const activeSeed =
    seed !== undefined && seed !== null && Number.isFinite(seed)
      ? Math.floor(seed)
      : Math.floor(Math.random() * 2147483647) + 1;
  const rng = new RNG(activeSeed);
  const state = structuredClone(completedBundle.state) as StateFile;
  registerCustomRegistriesFromState(state);

  const finishedSeason = state.meta.year;
  const nextSeason = finishedSeason + 1;
  const techBaseYear = state.meta.tech_base_year ?? DEFAULT_TECH_BASE_YEAR;
  const db = state.players;
  const promotionsRelegations = state.live_season?.promotionsRelegations || {};

  // 0. Resolve End-of-Season Player Loans (returns to parent club or exercises option to buy) BEFORE promo/relegation swaps
  resolveEndOfSeasonLoans(db, finishedSeason, rng, {
    seasonLoansLog: state.live_season?.seasonLoans,
  });

  // 1. Execute Promotion & Relegation Club Swaps
  for (const pr of Object.values(promotionsRelegations)) {
    const t1Info = db[pr.tier1];
    const t2Info = db[pr.tier2];
    if (!t1Info || !t2Info) continue;
    const relClubs: Record<string, Club> = {};
    const proClubs: Record<string, Club> = {};

    for (const r of pr.relegated) {
      if (t1Info.clubs[r.club]) {
        relClubs[r.club] = t1Info.clubs[r.club];
        delete t1Info.clubs[r.club];
      }
    }
    for (const p of pr.promoted) {
      if (t2Info.clubs[p.club]) {
        proClubs[p.club] = t2Info.clubs[p.club];
        delete t2Info.clubs[p.club];
      }
    }

    for (const [cname, club] of Object.entries(proClubs)) {
      club.reputation = Math.round(clampFloat((club.reputation ?? 2.6) + 0.25, 1.4, 5.0) * 100) / 100;
      adjustMorale(club, +4.0);
      if (club.finances) {
        const t1Wealth = getLeagueWealthTier(pr.tier1, t1Info);
        club.finances.league_wealth_tier = t1Wealth;
        const promoBalanceFloor = Math.round(18 * t1Wealth * 10) / 10;
        if (club.finances.balance < promoBalanceFloor) {
          club.finances.balance = promoBalanceFloor;
        }
        club.finances.weekly_wage_bill = calculateSquadWageBill(club.players || [], t1Wealth);
        const nextBudgets = computeDynamicBudgets(club.finances, club.reputation, t1Wealth, undefined, club.board?.culture);
        club.finances.transfer_budget = Math.max(nextBudgets.transfer_budget, Math.round(16 * t1Wealth * 10) / 10);
        club.finances.wage_budget = Math.max(
          nextBudgets.wage_budget,
          Math.round(Math.max(club.finances.weekly_wage_bill * 1.42, 160 * t1Wealth))
        );
      }
      t1Info.clubs[cname] = club;
    }

    for (const [cname, club] of Object.entries(relClubs)) {
      club.reputation = Math.round(clampFloat((club.reputation ?? 3.2) - 0.22, 1.4, 5.0) * 100) / 100;
      adjustMorale(club, -5.0);
      const t2Wealth = getLeagueWealthTier(pr.tier2, t2Info);
      for (const p of club.players || []) {
        const t2Market = calculateWeeklyWage(p.overall, p.squad_role || 'Squad', p.age || 24, club.reputation, t2Wealth);
        const oldWage = p.weekly_wage ?? t2Market;
        if (oldWage > t2Market * 1.15) {
          p.weekly_wage = Math.max(2, Math.round(t2Market * 1.15 + Math.max(0, oldWage - t2Market) * 0.2));
        }
      }
      if (club.finances) {
        club.finances.league_wealth_tier = t2Wealth;
        club.finances.weekly_wage_bill = calculateSquadWageBill(club.players || [], t2Wealth);
        const lastRev = club.finances.financial_history?.[club.finances.financial_history.length - 1]?.total_revenue;
        const nextBudgets = computeDynamicBudgets(club.finances, club.reputation, t2Wealth, lastRev, club.board?.culture);
        club.finances.transfer_budget = nextBudgets.transfer_budget;
        club.finances.wage_budget = nextBudgets.wage_budget;
      }
      t2Info.clubs[cname] = club;
    }
  }

  // 2. Roll up season stats into career stats, increment player ages +1, reset seasonal counters
  const freeAgents = (state.free_agents = state.free_agents || []);
  const usedNames = new Set<string>();
  for (const rp of state.retired_players || []) if (rp.name) usedNames.add(rp.name);
  for (const fa of freeAgents) if (fa.name) usedNames.add(fa.name);
  for (const m of state.manager_pool || []) if (m.name) usedNames.add(m.name);
  for (const m of state.retired_managers || []) if (m.name) usedNames.add(m.name);
  for (const lg of Object.values(db)) {
    for (const club of Object.values(lg.clubs)) {
      for (const p of club.players) usedNames.add(p.name);
      if (club.manager?.name) usedNames.add(club.manager.name);
      for (const co of club.coaches || []) if (co.name) usedNames.add(co.name);
      for (const me of club.medical_staff || []) if (me.name) usedNames.add(me.name);
    }
  }
  for (const nat of Object.values(state.nations || {})) {
    for (const rp of nat.reserve_players || []) usedNames.add(rp.name);
  }

  let activeGenerationalCount = 0;
  for (const lg of Object.values(db)) {
    for (const club of Object.values(lg.clubs)) {
      for (const p of club.players || []) {
        const s = p.season_stats || blankSeasonStats();
        const c = p.career_stats || blankCareerStats();
        if ((s.apps || 0) > 0) {
          c.apps += s.apps || 0;
          c.starts += s.starts || 0;
          c.goals += s.goals || 0;
          c.assists += s.assists || 0;
          c.minutes += s.minutes || 0;
          c.motm += s.motm || 0;
          c.clean_sheets += s.clean_sheets || 0;
          c.saves += s.saves || 0;
          c.yellow_cards = (c.yellow_cards || 0) + (s.yellow_cards || 0);
          c.red_cards = (c.red_cards || 0) + (s.red_cards || 0);
          c.seasons += 1;
          if (p.is_captain) c.captain_seasons = (c.captain_seasons || 0) + 1;
          c.xg = Math.round(((c.xg || 0) + (s.xg || 0)) * 100) / 100;
          if (s.goal_types) {
            c.goal_types = c.goal_types || {};
            for (const [gt, cnt] of Object.entries(s.goal_types) as Array<[GoalType, number]>) {
              if (cnt > 0) c.goal_types[gt] = (c.goal_types[gt] || 0) + cnt;
            }
          }
          if (s.shot_types) {
            c.shot_types = c.shot_types || {};
            mergeShotTypeMaps(c.shot_types, s.shot_types);
          }
        }
        if ((s.injuries || 0) > 0) {
          c.injuries = (c.injuries || 0) + (s.injuries || 0);
          const loggedWeeks = (s.injury_log || []).reduce((sum, item) => sum + (item.weeks || 0), 0);
          c.injured_weeks = (c.injured_weeks || 0) + Math.max(loggedWeeks, s.injured_weeks || 0);
        }
        p.career_stats = c;
        p.season_stats = blankSeasonStats();
        p.previous_season_overall = p.overall;
        p.age += 1;
        p.retiring_at_contract_end = false;
        p.condition = 100;
        p.sharpness = 75;
        if (p.position_apps) {
          p.position_apps.season_native = 0;
          p.position_apps.season_backup = 0;
          p.position_apps.season_club_trained = 0;
          p.position_apps.season_compat = 0;
        }
        if (p.squad_role === 'Generational') activeGenerationalCount++;
      }
    }
  }

  ageAndCleanFreeAgents(freeAgents, state.retired_players, nextSeason, rng);
  progressAndRetireReserves(state, nextSeason, rng);

  // 3. Youth Academy Newgen Intake for upcoming season
  let totalNewgens = 0;
  for (const [lgCode, lg] of Object.entries(db)) {
    const isTier2Club = isTier2League(lgCode, lg);
    for (const [cname, club] of Object.entries(lg.clubs)) {
      const rep = club.reputation ?? 3.5;
      const academy = club.academy_rating ?? 0.6;
      const clubId = club.id || 'LEGACY';
      const current = club.players;
      const targetSize = Math.max(22, club.squad_size || 22);
      const posCount: Record<string, number> = {};
      for (const p of current) posCount[p.position] = (posCount[p.position] || 0) + 1;
      const squadPosCounts: Record<string, number> = {};
      for (const pos of SQUAD_POSITIONS) squadPosCounts[pos] = (squadPosCounts[pos] || 0) + 1;
      let needed = SQUAD_POSITIONS.filter((pos) => (posCount[pos] || 0) < squadPosCounts[pos]);
      if (!needed.length) needed = ['CM', 'ST', 'CB'];
      const forced: string[] = Array.from({ length: Math.max(0, 2 - (posCount.GK || 0)) }, () => 'GK');
      const effAcademy = getEffectiveFacilityLevel(club, 'academy', nextSeason, techBaseYear);
      const isAcademyPipelineClub =
        club.board?.culture === 'ACADEMY_FACTORY' ||
        club.manager?.season_plan?.financialStance === 'ACADEMY_PIPELINE' ||
        effAcademy >= 80;
      const baseIntakes = isAcademyPipelineClub ? 3 : 2;
      const academyTargetSize = Math.min(
        isAcademyPipelineClub ? 26 : 25,
        Math.max(targetSize, current.length + baseIntakes)
      );

      while (current.length < academyTargetSize || forced.length > 0) {
        totalNewgens++;
        const prefs = forced.length ? [forced.pop()!] : needed;
        const allowGenerational = !isTier2Club && activeGenerationalCount < MAX_GENERATIONAL_PLAYERS;
        const ng = generateNewgen(
          rep,
          academy,
          usedNames,
          prefs,
          clubId,
          totalNewgens,
          nextSeason,
          rng,
          lgCode,
          cname,
          allowGenerational,
          isTier2Club,
          lg,
          club,
          techBaseYear
        );
        if (ng.squad_role === 'Generational') activeGenerationalCount++;
        current.push(ng);
        const idx = needed.indexOf(ng.position);
        if (idx !== -1) needed.splice(idx, 1);
        if (!needed.length) needed = ['CM', 'ST', 'CB', 'GK'];
      }
      if (club.finances) {
        club.finances.weekly_wage_bill = calculateSquadWageBill(club.players, club.finances.league_wealth_tier);
      }
    }
  }

  ensureFreeAgentPool(db, freeAgents, nextSeason, rng, 150, state.retired_players);

  const carriedPreAgreed = (state.live_season?.nextSummerPreAgreed || []).filter(
    (t) => t.effectiveSeason === nextSeason
  );
  for (const lg of Object.values(db)) {
    for (const club of Object.values(lg.clubs)) {
      for (const p of club.players || []) {
        if (p.pending_transfer && p.pending_transfer.effectiveSeason < nextSeason) {
          p.pending_transfer = null;
        }
      }
    }
  }

  state.live_season = null;
  state.meta.seasonEnded = false;
  const nextBundle = initializeLiveSeason(state, nextSeason, activeSeed);
  if (nextBundle.state.live_season) {
    nextBundle.state.live_season.totalNewgens = totalNewgens;
    nextBundle.state.live_season.preAgreedTransfers = carriedPreAgreed;
    nextBundle.state.live_season.weeklyNews.unshift({
      id: `intake_${nextSeason}`,
      week: 0,
      season: nextSeason,
      category: 'contract',
      importance: 'major',
      title: `Season ${nextSeason} Youth Intake Complete (${totalNewgens} newgens)`,
      detail: `Academy graduates promoted across all clubs${
        carriedPreAgreed.length ? ` · ${carriedPreAgreed.length} pre-agreed Summer transfers queued for Week 1.` : '.'
      } Click Sim Week 1 to open the Summer Window.`,
    });
  }
  nextBundle.saveId = completedBundle.saveId;
  return nextBundle;
}
