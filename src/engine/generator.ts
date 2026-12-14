import {
  AGE_BY_ROLE,
  ALL_LEAGUES_CLUBS,
  BACKUP_POSITION_MAP,
  CLUB_COLORS,
  FORMATIONS,
  GEN_GK_ATTRS,
  GEN_STYLE_MODS,
  GK_TRAITS,
  HEIGHT_RANGE,
  LEAGUE_HOME_NAT,
  MANAGER_FIRST,
  MANAGER_LAST,
  MANAGER_STYLES,
  NATIONAL_TEAMS_32,
  NATIONAL_TEAM_BY_NAME,
  OUTFIELD_TRAITS,
  POSITION_COMPAT,
  POTENTIAL_GAP_BY_ROLE,
  ROLE_BASE_OVR,
  SQUAD_POSITIONS_20,
  SQUAD_POSITIONS_21,
  STADIUM_NAMES,
  STYLE_FORMS,
  computeDeterministicAdaptability,
  deriveManagerTacticalDNA,
  getLeagueReputation,
  getLeagueTier,
  getLeagueWealthTier,
  getPairedLeague,
  isAdjacentRoleEquivalent,
  isNaturalWingEquivalent,
  isRedundantClubTrainedRole,
  normalizeNationality,
  registerCustomFormation,
  registerCustomTacticalStyle,
  resetCustomRegistries,
  resolveFormationSlots,
} from './constants';
import { DEFAULT_TECH_BASE_YEAR, ensureClubFacilitiesAndStaff } from './facilities';
import { hydrateWorldLeadership } from './leadership';
import { buildAllClubBlueprints, ensureUniverseManagers } from './managerAI';
import { RNG } from './rng';
import { syncTraitsForGeneratedPlayer } from './traitsAndTraining';
import { mergeShotTypeMaps } from '../utils/shotTypeHelpers';
import type {
  BoardCulture,
  CareerInternationalStats,
  CareerStats,
  ClubFinances,
  ClubSeasonExpenses,
  ClubSeasonRevenue,
  ClubTrophies,
  CompetitionStats,
  GoalType,
  LeagueEntry,
  NationTrophies,
  NationalTeamState,
  Player,
  PlayerAttributes,
  SeasonInternationalStats,
  SeasonStats,
  StateFile,
} from '../types/gcff';

export function clamp(v: number, lo = 20, hi = 99): number {
  return Math.max(lo, Math.min(hi, Math.round(v)));
}

export function clampFloat(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, Number(v)));
}

export function posSuffix(n: number): string {
  if (n % 100 >= 10 && n % 100 <= 20) return 'th';
  return ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] || 'th';
}

export function formatMarketValue(val: number): string {
  if (!val) return '$0';
  if (val >= 1_000_000) return `$${(val / 1_000_000).toFixed(1)}M`;
  if (val >= 1_000) return `$${(val / 1_000).toFixed(0)}K`;
  return `$${val}`;
}

export function blankCompetitionStats(): CompetitionStats {
  return {
    apps: 0,
    starts: 0,
    sub_apps: 0,
    minutes: 0,
    goals: 0,
    assists: 0,
    shots: 0,
    key_passes: 0,
    yellow_cards: 0,
    red_cards: 0,
    saves: 0,
    clean_sheets: 0,
    goals_conceded: 0,
    motm: 0,
    rating_sum: 0.0,
    rating_count: 0,
    xg: 0.0,
  };
}

export function blankSeasonStats(): SeasonStats {
  return {
    apps: 0,
    starts: 0,
    sub_apps: 0,
    minutes: 0,
    goals: 0,
    assists: 0,
    shots: 0,
    key_passes: 0,
    yellow_cards: 0,
    red_cards: 0,
    saves: 0,
    clean_sheets: 0,
    goals_conceded: 0,
    motm: 0,
    injuries: 0,
    injured_weeks: 0,
    rating_sum: 0.0,
    rating_count: 0,
    xg: 0.0,
    goal_types: {},
    shot_types: {},
    injury_log: [],
    league: blankCompetitionStats(),
    cup: blankCompetitionStats(),
    champions: blankCompetitionStats(),
    second_champions: blankCompetitionStats(),
    domestic_cup: blankCompetitionStats(),
  };
}

export function blankCareerStats(): CareerStats {
  return {
    apps: 0,
    starts: 0,
    goals: 0,
    assists: 0,
    minutes: 0,
    motm: 0,
    clean_sheets: 0,
    saves: 0,
    seasons: 0,
    transfers: [],
    loan_spells: [],
    champions_cup_apps: 0,
    champions_cup_wins: 0,
    second_champions_cup_apps: 0,
    second_champions_cup_wins: 0,
    domestic_cup_wins: 0,
    xg: 0.0,
    ballon_dor_wins: 0,
    ballon_dor_runner_ups: 0,
    yellow_cards: 0,
    red_cards: 0,
    injuries: 0,
    injured_weeks: 0,
    goal_types: {},
    shot_types: {},
    season_history: [],
  };
}

export function blankClubTrophies(): ClubTrophies {
  return {
    league_titles: 0,
    tier2_titles: 0,
    champions_cup_titles: 0,
    champions_cup_finals: 0,
    second_champions_cup_titles: 0,
    second_champions_cup_finals: 0,
    cwc_titles: 0,
    domestic_cup_titles: 0,
    domestic_cup_finals: 0,
    custom_cups_titles: {},
  };
}

export function blankNationTrophies(): NationTrophies {
  return {
    world_cup_titles: 0,
    world_cup_finals: 0,
    world_cup_third_place: 0,
    nations_league_titles: 0,
    nations_league_finals: 0,
    allover_league_titles: 0,
    allover_league_finals: 0,
  };
}

export function blankSeasonInternationalStats(): SeasonInternationalStats {
  return {
    apps: 0,
    starts: 0,
    sub_apps: 0,
    minutes: 0,
    goals: 0,
    assists: 0,
    shots: 0,
    key_passes: 0,
    yellow_cards: 0,
    red_cards: 0,
    saves: 0,
    clean_sheets: 0,
    goals_conceded: 0,
    motm: 0,
    rating_sum: 0.0,
    rating_count: 0,
    xg: 0.0,
    trophies_won: [],
    world_cup: blankCompetitionStats(),
    nations_league: blankCompetitionStats(),
    allover_league: blankCompetitionStats(),
  };
}

export function blankCareerInternationalStats(): CareerInternationalStats {
  return {
    caps: 0,
    starts: 0,
    sub_apps: 0,
    minutes: 0,
    goals: 0,
    assists: 0,
    shots: 0,
    key_passes: 0,
    yellow_cards: 0,
    red_cards: 0,
    saves: 0,
    clean_sheets: 0,
    goals_conceded: 0,
    motm: 0,
    rating_sum: 0.0,
    rating_count: 0,
    xg: 0.0,
    world_cup_apps: 0,
    world_cup_goals: 0,
    world_cup_wins: 0,
    nations_league_wins: 0,
    allover_league_wins: 0,
    tournament_trophies: 0,
    call_up_history: [],
    goal_types: {},
    shot_types: {},
  };
}

export function createInitialNationsMap(season = 2026, rngInput?: RNG): Record<string, NationalTeamState> {
  const rng = rngInput || new RNG(season * 997 + 31);
  const sortedByPts = [...NATIONAL_TEAMS_32].sort((a, b) => b.initialPoints - a.initialPoints);
  const rankByNation: Record<string, number> = {};
  sortedByPts.forEach((n, idx) => {
    rankByNation[n.name] = idx + 1;
  });

  const euroSorted = sortedByPts.filter((n) => n.confederation === 'Europe');
  const euroLeagueAByName: Record<string, 'A' | 'B'> = {};
  euroSorted.forEach((n, idx) => {
    euroLeagueAByName[n.name] = idx < 8 ? 'A' : 'B';
  });

  const nations: Record<string, NationalTeamState> = {};
  for (const spec of NATIONAL_TEAMS_32) {
    const style = spec.defaultStyle || 'Balanced';
    const forms = STYLE_FORMS[style] || STYLE_FORMS.Balanced;
    const rank = rankByNation[spec.name] || 16;
    nations[spec.name] = {
      id: `NAT_${spec.code}`,
      name: spec.name,
      code: spec.code,
      confederation: spec.confederation,
      domesticLeague: spec.domesticLeague,
      colors: { ...spec.colors },
      playing_style: style,
      in_possession_formation: forms.in,
      out_of_possession_formation: forms.out,
      manager: (() => {
        const mName = `${rng.choice(MANAGER_FIRST)} ${rng.choice(MANAGER_LAST)}`;
        const mStyle = rng.choice(MANAGER_STYLES);
        const repApprox = Math.min(5.0, Math.max(2.5, (spec.initialPoints - 1250) / 140));
        return {
          name: mName,
          age: rng.randint(40, 67),
          preferred_style: mStyle,
          tactic_bonus: {
            att: rng.randint(-1, 2),
            mid: rng.randint(-1, 2),
            def: rng.randint(-1, 2),
          },
          tactical_dna: deriveManagerTacticalDNA(style, forms.in, mStyle),
          adaptability: Math.max(1, Math.min(20, Math.round(rng.gauss(8 + repApprox * 1.6, 3.2)))),
        };
      })(),
      morale: 75.0,
      ranking_points: spec.initialPoints,
      world_rank: rank,
      rank_history: { [String(season)]: rank },
      nations_league_division: spec.confederation === 'Europe' ? euroLeagueAByName[spec.name] : undefined,
      trophies: blankNationTrophies(),
      current_squad_ids: [],
      reserve_players: [],
    };
  }
  return nations;
}

export function careerWithSeason(p: Player): CareerStats {
  const baseCareer = p.career_stats || blankCareerStats();
  const c: CareerStats = {
    ...baseCareer,
    goal_types: baseCareer.goal_types ? { ...baseCareer.goal_types } : {},
    shot_types: baseCareer.shot_types
      ? Object.fromEntries(
          Object.entries(baseCareer.shot_types).map(([k, v]) => [
            k,
            Array.isArray(v) ? [...v] : v,
          ])
        )
      : {},
  };
  const s = p.season_stats || blankSeasonStats();
  c.apps = (c.apps || 0) + (s.apps || 0);
  c.starts = (c.starts || 0) + (s.starts || 0);
  c.goals = (c.goals || 0) + (s.goals || 0);
  c.assists = (c.assists || 0) + (s.assists || 0);
  c.minutes = (c.minutes || 0) + (s.minutes || 0);
  c.motm = (c.motm || 0) + (s.motm || 0);
  c.clean_sheets = (c.clean_sheets || 0) + (s.clean_sheets || 0);
  c.saves = (c.saves || 0) + (s.saves || 0);
  c.yellow_cards = (c.yellow_cards || 0) + (s.yellow_cards || 0);
  c.red_cards = (c.red_cards || 0) + (s.red_cards || 0);
  c.injuries = (c.injuries || 0) + (s.injuries || 0);
  const seasonInjWeeks = (s.injury_log || []).reduce((sum, entry) => sum + (entry.weeks || 0), 0);
  c.injured_weeks = (c.injured_weeks || 0) + seasonInjWeeks;
  c.xg = Math.round(((c.xg || 0) + (s.xg || 0)) * 100) / 100;
  c.seasons = (c.seasons || 0) + ((s.apps || 0) > 0 ? 1 : 0);
  c.champions_cup_apps = (c.champions_cup_apps || 0) + (s.champions?.apps || 0);
  c.second_champions_cup_apps = (c.second_champions_cup_apps || 0) + (s.second_champions?.apps || 0);

  // Merge international goals type and shot type statistics into career totals
  if (p.internationalStats?.goal_types) {
    c.goal_types = c.goal_types || {};
    for (const [gt, cnt] of Object.entries(p.internationalStats.goal_types) as Array<[GoalType, number]>) {
      if (cnt > 0) c.goal_types[gt] = (c.goal_types[gt] || 0) + cnt;
    }
  }
  if (p.internationalStats?.shot_types) {
    c.shot_types = c.shot_types || {};
    mergeShotTypeMaps(c.shot_types, p.internationalStats.shot_types);
  }

  return c;
}

export function rollBackupPosition(pos: string, rng: RNG): { backup_position: string | null; backup_skill: number } {
  if (pos === 'GK') return { backup_position: null, backup_skill: 0 };
  const options = BACKUP_POSITION_MAP[pos] || [];
  if (!options.length) return { backup_position: null, backup_skill: 0 };
  return {
    backup_position: options[0] && rng.random() < 0.62 ? options[0] : rng.choice(options),
    backup_skill: rng.randint(72, 88),
  };
}

export function roleFor(
  p: Pick<Player, 'overall' | 'age' | 'squad_role'> & { potential?: number }
): string {
  const ovr = p.overall;
  const age = p.age ?? 25;
  if (
    p.squad_role === 'Generational' &&
    (ovr >= 92 || (age <= 24 && (p.potential ?? ovr) >= 92))
  ) {
    return 'Generational';
  }
  if (ovr >= 89) return 'Star';
  if (ovr >= 84) return 'Important';
  if (ovr >= 79) return 'Starting';
  if (ovr >= 73) return 'Squad';
  return 'Fringe';
}

export function playerAvgRating(p: Player): number {
  const stats = p.season_stats;
  if (!stats) return 0;
  const count = stats.rating_count || 0;
  return count ? Math.round(((stats.rating_sum || 0) / count) * 100) / 100 : 0;
}

export function competitionAvgRating(
  p: Player,
  competition: 'league' | 'cup' | 'domestic_cup' | 'champions' | 'second_champions'
): number {
  const stats = p.season_stats?.[competition];
  if (!stats) return 0;
  const count = stats.rating_count || 0;
  return count ? Math.round(((stats.rating_sum || 0) / count) * 100) / 100 : 0;
}

export interface DynamicValuationOptions {
  contractYearsRemaining?: number;
  recentRatings?: number[];
  seasonStats?: SeasonStats;
  position?: string;
  previousOverall?: number;
}

export type ValuationDriverTag =
  | 'form_surge'
  | 'form_dip'
  | 'expiring_discount'
  | 'free_agent_discount'
  | 'short_contract'
  | 'contract_premium'
  | 'momentum_surge'
  | 'momentum_dip';

export interface MarketValuationBreakdown {
  baseValue: number;
  finalValue: number;
  recentFormAvg: number;
  recentGamesCount: number;
  expectedRating: number;
  formMultiplier: number;
  formLabel: string;
  contractYears: number;
  contractMultiplier: number;
  contractLabel: string;
  momentumMultiplier: number;
  momentumLabel: string;
  totalMultiplier: number;
  netDeltaPct: number;
  tags: ValuationDriverTag[];
}

export function calculateBaseMarketValue(
  ovr: number,
  potential: number,
  age: number,
  role: string
): number {
  const ovrSpan = Math.max(0, ovr - 59);
  const base = Math.pow(ovrSpan, 2.52) * 6_600;
  const potGap = Math.max(0, potential - ovr);
  const upside = potGap * (215_000 + Math.max(0, ovr - 66) * 64_000);
  let ageMult = 0.22;
  if (age <= 20) ageMult = 1.34;
  else if (age <= 23) ageMult = 1.2;
  else if (age <= 26) ageMult = 1.0;
  else if (age <= 29) ageMult = 0.76;
  else if (age <= 32) ageMult = 0.46;
  let value = (base + upside) * ageMult;
  if (role === 'Generational') value *= 1.5;
  else if (role === 'Star') value *= 1.28;
  else if (role === 'Important') value *= 1.14;
  return Math.max(300_000, Math.round(value / 100_000) * 100_000);
}

export function getContractValuationMultiplier(contractYearsRemaining?: number): {
  years: number;
  multiplier: number;
  label: string;
} {
  const years =
    typeof contractYearsRemaining === 'number' && Number.isFinite(contractYearsRemaining)
      ? Math.max(0, Math.round(contractYearsRemaining))
      : 3;
  if (years <= 0) {
    return { years: 0, multiplier: 0.4, label: 'Expired / Bosman Clearance (-60%)' };
  }
  if (years === 1) {
    return { years: 1, multiplier: 0.58, label: 'Final 12 Months Discount (-42%)' };
  }
  if (years === 2) {
    return { years: 2, multiplier: 0.9, label: 'Short Contract Discount (-10%)' };
  }
  if (years === 3) {
    return { years: 3, multiplier: 1.0, label: 'Neutral Contract Term (3y)' };
  }
  if (years === 4) {
    return { years: 4, multiplier: 1.12, label: 'Long-Term Security (+12%)' };
  }
  return { years, multiplier: 1.22, label: `Locked Long-Term (${years}y, +22%)` };
}

export function getMarketValuationBreakdownFromParts(
  ovr: number,
  potential: number,
  age: number,
  role: string,
  options: DynamicValuationOptions = {}
): MarketValuationBreakdown {
  const baseValue = calculateBaseMarketValue(ovr, potential, age, role);
  const expectedRating = Math.round((6.55 + Math.max(0, ovr - 65) * 0.012) * 100) / 100;

  const rawRecent = (options.recentRatings || []).filter((n) => typeof n === 'number' && Number.isFinite(n)).slice(-10);
  const s = options.seasonStats;
  let recentGamesCount = rawRecent.length;
  let recentFormAvg = 0;

  if (recentGamesCount > 0) {
    recentFormAvg = Math.round((rawRecent.reduce((acc, r) => acc + r, 0) / recentGamesCount) * 100) / 100;
  } else if (s && (s.rating_count || 0) > 0) {
    recentGamesCount = Math.min(10, s.rating_count);
    recentFormAvg = Math.round(((s.rating_sum || 0) / s.rating_count) * 100) / 100;
  }

  let formMultiplier = 1.0;
  let formLabel = 'Baseline Form';
  if (recentGamesCount > 0) {
    const sampleConfidence = Math.min(1.0, recentGamesCount / 5);
    const delta = recentFormAvg - expectedRating;
    const rawForm =
      delta >= 0 ? 1 + Math.min(0.35, delta * 0.28) : Math.max(0.76, 1 + delta * 0.24);
    formMultiplier = Math.round(clampFloat(1 + (rawForm - 1) * sampleConfidence, 0.76, 1.35) * 1000) / 1000;
    if (formMultiplier >= 1.16) formLabel = 'Red-Hot Form Surge';
    else if (formMultiplier >= 1.06) formLabel = 'In-Form Climb';
    else if (formMultiplier <= 0.88) formLabel = 'Cold Form Slump';
    else if (formMultiplier <= 0.95) formLabel = 'Subpar Form Dip';
    else formLabel = 'Steady Match Form';
  }

  const contractInfo = getContractValuationMultiplier(options.contractYearsRemaining);

  // Seasonal momentum: production pace + season rating pace + OVR progression trajectory
  let prodBoost = 0;
  let seasonRatingBoost = 0;
  let trajectoryBoost = 0;
  const seasonApps = s?.apps || 0;
  const pos = options.position || 'CM';

  if (s && seasonApps >= 4) {
    const isAtt = pos === 'ST' || pos === 'LW' || pos === 'RW' || pos === 'CAM';
    const isDefOrGk = pos === 'GK' || pos === 'CB' || pos === 'LB' || pos === 'RB';
    let pace = 0;
    let baseline = 0.38;
    if (isAtt) {
      pace = ((s.goals || 0) + (s.assists || 0) * 0.75) / seasonApps;
      baseline = 0.42 + Math.max(0, ovr - 75) * 0.014;
    } else if (isDefOrGk) {
      pace = ((s.clean_sheets || 0) + (s.assists || 0) * 0.55 + (s.motm || 0) * 0.75) / seasonApps;
      baseline = 0.34;
    } else {
      pace =
        ((s.goals || 0) * 0.85 +
          (s.assists || 0) +
          (s.key_passes || 0) * 0.18 +
          (pos === 'CDM' ? (s.clean_sheets || 0) * 0.35 : 0)) /
        seasonApps;
      baseline = 0.4 + Math.max(0, ovr - 75) * 0.011;
    }
    const motmRate = (s.motm || 0) / seasonApps;
    const confidence = Math.min(1.0, seasonApps / 12);
    prodBoost = clampFloat(((pace - baseline) * 0.16 + motmRate * 0.14) * confidence, -0.08, 0.14);
  }

  if (s && (s.rating_count || 0) >= 5) {
    const sAvg = (s.rating_sum || 0) / s.rating_count;
    seasonRatingBoost = clampFloat((sAvg - expectedRating) * 0.06, -0.05, 0.08);
  }

  if (typeof options.previousOverall === 'number' && Number.isFinite(options.previousOverall)) {
    const ovrDelta = ovr - options.previousOverall;
    if (ovrDelta >= 2) trajectoryBoost += Math.min(0.08, ovrDelta * 0.025);
    else if (ovrDelta <= -3) trajectoryBoost -= 0.05;
  }
  if (age <= 22 && recentGamesCount >= 4 && recentFormAvg >= 7.15) {
    trajectoryBoost += 0.04;
  }

  const momentumMultiplier =
    Math.round(clampFloat(1 + prodBoost + seasonRatingBoost + trajectoryBoost, 0.88, 1.22) * 1000) / 1000;
  let momentumLabel = 'Steady Momentum';
  if (momentumMultiplier >= 1.1) momentumLabel = 'Breakout Season Surge';
  else if (momentumMultiplier >= 1.04) momentumLabel = 'Positive Momentum';
  else if (momentumMultiplier <= 0.93) momentumLabel = 'Cooling Momentum';

  const totalMultiplier =
    Math.round(clampFloat(formMultiplier * contractInfo.multiplier * momentumMultiplier, 0.32, 1.62) * 1000) / 1000;
  const finalValue = Math.max(300_000, Math.round((baseValue * totalMultiplier) / 100_000) * 100_000);
  const netDeltaPct = Math.round(((finalValue - baseValue) / Math.max(1, baseValue)) * 100);

  const tags: ValuationDriverTag[] = [];
  if (contractInfo.years <= 0) tags.push('free_agent_discount');
  else if (contractInfo.years === 1) tags.push('expiring_discount');
  else if (contractInfo.years === 2) tags.push('short_contract');
  else if (contractInfo.years >= 4) tags.push('contract_premium');

  if (formMultiplier >= 1.08) tags.push('form_surge');
  else if (formMultiplier <= 0.93) tags.push('form_dip');

  if (momentumMultiplier >= 1.06) tags.push('momentum_surge');
  else if (momentumMultiplier <= 0.94) tags.push('momentum_dip');

  return {
    baseValue,
    finalValue,
    recentFormAvg,
    recentGamesCount,
    expectedRating,
    formMultiplier,
    formLabel,
    contractYears: contractInfo.years,
    contractMultiplier: contractInfo.multiplier,
    contractLabel: contractInfo.label,
    momentumMultiplier,
    momentumLabel,
    totalMultiplier,
    netDeltaPct,
    tags,
  };
}

export function getMarketValuationBreakdown(
  p: Pick<
    Player,
    | 'overall'
    | 'potential'
    | 'age'
    | 'squad_role'
    | 'contract_years_remaining'
    | 'recent_ratings'
    | 'season_stats'
    | 'position'
    | 'previous_season_overall'
    | 'career_stats'
  >,
  overridePrevStats?: SeasonStats,
  overridePrevOvr?: number
): MarketValuationBreakdown {
  const histPrevOvr =
    overridePrevOvr ??
    p.previous_season_overall ??
    p.career_stats?.season_history?.[p.career_stats.season_history.length - 1]?.overall;
  const activeStats =
    p.season_stats && (p.season_stats.apps || 0) > 0 ? p.season_stats : overridePrevStats;
  return getMarketValuationBreakdownFromParts(
    p.overall,
    p.potential ?? p.overall,
    p.age,
    p.squad_role || 'Squad',
    {
      contractYearsRemaining: p.contract_years_remaining,
      recentRatings: p.recent_ratings,
      seasonStats: activeStats,
      position: p.position,
      previousOverall: histPrevOvr,
    }
  );
}

export function marketValue(
  ovr: number,
  potential: number,
  age: number,
  role: string,
  options?: DynamicValuationOptions
): number {
  if (!options) {
    return calculateBaseMarketValue(ovr, potential, age, role);
  }
  return getMarketValuationBreakdownFromParts(ovr, potential, age, role, options).finalValue;
}

export function recalculatePlayerMarketValue(
  p: Player,
  prevSeasonStats?: SeasonStats,
  prevSeasonOvr?: number
): number {
  const val = getMarketValuationBreakdown(p, prevSeasonStats, prevSeasonOvr).finalValue;
  p.market_value = val;
  return val;
}

export function emptySeasonRevenue(): ClubSeasonRevenue {
  return {
    tv_broadcast: 0,
    prize_money: 0,
    matchday_tickets: 0,
    commercial_sponsors: 0,
    player_sales: 0,
  };
}

export function emptySeasonExpenses(): ClubSeasonExpenses {
  return {
    player_wages: 0,
    transfer_fees: 0,
    stadium_maintenance: 0,
    academy_operations: 0,
    facility_upkeep: 0,
    staff_and_admin: 0,
    bonuses_and_taxes: 0,
    debt_interest: 0,
  };
}

export function calculateWeeklyWage(
  ovr: number,
  role: string,
  age: number,
  clubRep = 3.5,
  wealthTier = 1.05
): number {
  const ovrFactor = Math.pow(Math.max(1, ovr - 58) / 10, 2.35) * 8.8;
  const roleMult =
    role === 'Generational'
      ? 1.48
      : role === 'Star'
      ? 1.28
      : role === 'Important'
      ? 1.12
      : role === 'Starting'
      ? 1.0
      : role === 'Squad'
      ? 0.85
      : 0.68;
  const ageMult =
    age <= 19 ? 0.62 : age <= 22 ? 0.85 : age <= 29 ? 1.08 : age <= 32 ? 0.92 : 0.72;
  const repScale = 0.72 + Math.max(1.5, Math.min(5.0, clubRep)) * 0.11;
  const isLowWealth = wealthTier < 0.85;
  const tierScale = isLowWealth
    ? Math.pow(Math.max(0.32, wealthTier), 1.32) * 0.95
    : Math.pow(Math.max(0.35, wealthTier), 0.78);
  const floor = isLowWealth ? 2 : 3;
  return Math.max(floor, Math.round(ovrFactor * roleMult * ageMult * repScale * tierScale));
}

export function calculateReleaseClause(
  marketValDollars: number,
  role: string,
  ovr: number,
  seedHint = 0
): number | null {
  if (role === 'Fringe' || (role === 'Squad' && ovr < 77)) return null;
  if ((role === 'Squad' || role === 'Starting') && Math.abs(seedHint) % 10 < 3) return null;
  const valMln = Math.max(1.5, marketValDollars / 1_000_000);
  const mult =
    role === 'Generational'
      ? 1.72
      : role === 'Star'
      ? 1.58
      : role === 'Important'
      ? 1.46
      : 1.36;
  const raw = Math.max(3.0, valMln * mult);
  return Math.round(raw * 2) / 2;
}

export function calculateSquadWageBill(
  players: Pick<Player, 'weekly_wage' | 'overall' | 'squad_role' | 'age'>[],
  fallbackWealthTier = 1.05
): number {
  let sum = 0;
  for (const p of players) {
    sum +=
      p.weekly_wage ??
      calculateWeeklyWage(p.overall, p.squad_role || 'Squad', p.age || 24, 3.5, fallbackWealthTier);
  }
  return Math.round(sum);
}

export function computeDynamicBudgets(
  finances: ClubFinances,
  rep: number,
  wealthTier: number,
  projectedAnnualRevMln = 0,
  boardCulture?: BoardCulture
): { transfer_budget: number; wage_budget: number } {
  const isTier2 = wealthTier < 0.85;
  const wageBill = Math.max(isTier2 ? 30 : 80, finances.weekly_wage_bill || (isTier2 ? 85 : 280));
  const deficits = finances.consecutive_deficit_years || 0;
  const isStrained = deficits >= 1 || finances.balance < (isTier2 ? 1.5 : 4.0);

  const cultureWageMult =
    boardCulture === 'GALACTICO_SPENDERS' ? 1.06 : boardCulture === 'INFRASTRUCTURE_FIRST' ? 0.96 : 1.0;

  const structuralRev =
    (isTier2 ? 18 + Math.pow(Math.max(1.4, rep), 2.0) * 3.2 : 26 + Math.pow(rep, 2.2) * 4.5) *
    wealthTier;
  // Strip out one-off player-sale spikes so one big sale doesn't permanently inflate wage commitments
  const transferSales = finances.season_revenue?.player_sales || 0;
  const recurringRev =
    projectedAnnualRevMln > 0 ? Math.max(0, projectedAnnualRevMln - transferSales * 0.75) : 0;
  const sustainableRev =
    projectedAnnualRevMln > 0
      ? Math.max(structuralRev * 0.88, recurringRev * 0.65 + structuralRev * 0.35)
      : structuralRev;

  const wageShare =
    (isTier2 ? (isStrained ? 0.52 : 0.6) : isStrained ? 0.58 : 0.66) * cultureWageMult;
  const revBasedWeeklyCap = Math.round(((sustainableRev * wageShare) / 52) * 1000);
  const headroomMult = deficits >= 2 ? 1.08 : deficits === 1 ? 1.16 : 1.26;
  const maxCeiling = Math.round(revBasedWeeklyCap * (isStrained ? 1.15 : 1.32));
  const minFloor = isTier2 ? 95 : 320;
  const desiredWageBudget = Math.max(revBasedWeeklyCap, Math.round(wageBill * headroomMult));
  const wage_budget = Math.max(minFloor, Math.min(maxCeiling, desiredWageBudget));

  const reserveFloor = isTier2 ? 1.8 : 5.5;
  const cashCap = sustainableRev * 1.25;
  const spendableCash = Math.max(0, finances.balance - reserveFloor);
  const cappedCash = Math.min(spendableCash, cashCap);
  const excessCash = Math.max(0, spendableCash - cashCap);
  const balancePower =
    cappedCash * (isTier2 ? (deficits >= 1 ? 0.18 : 0.38) : deficits >= 2 ? 0.18 : 0.42) +
    excessCash * (deficits >= 1 ? 0.09 : 0.34);
  const revenueShare =
    sustainableRev * (isTier2 ? (deficits >= 1 ? 0.08 : 0.16) : deficits >= 2 ? 0.14 : 0.27);
  const ffpScale = deficits >= 3 ? 0.48 : deficits === 2 ? 0.68 : deficits === 1 ? 0.85 : 1.0;
  const cultureBudgetMult =
    boardCulture === 'GALACTICO_SPENDERS'
      ? 1.18
      : boardCulture === 'SCOUTING_FIRST'
      ? 1.06
      : boardCulture === 'INFRASTRUCTURE_FIRST' || boardCulture === 'ACADEMY_FACTORY'
      ? 0.94
      : 1.0;
  const cashBackedCeiling =
    deficits === 0 ? spendableCash * 0.76 + revenueShare * 0.98 : sustainableRev * (isTier2 ? 0.26 : 0.38);
  const ffpMax =
    deficits >= 1
      ? sustainableRev * (isTier2 ? 0.26 : deficits >= 2 ? 0.36 : 0.54)
      : Math.max(
          sustainableRev * (isTier2 ? 0.52 : 0.88),
          Math.min(cashBackedCeiling, sustainableRev * (isTier2 ? 0.68 : 1.1) + excessCash * 0.4)
        );
  const floor =
    finances.balance <= reserveFloor || deficits >= 2
      ? 0
      : Math.max(isTier2 ? 0.8 : 2.2, Math.round(rep * (isTier2 ? 0.95 : 1.8) * wealthTier * 10) / 10);
  const rawBudget = (balancePower + revenueShare) * ffpScale * cultureBudgetMult;
  const transfer_budget =
    finances.balance <= (isTier2 ? 1.0 : 2.0)
      ? 0
      : Math.round(Math.max(floor, Math.min(ffpMax, rawBudget)) * 10) / 10;

  return { transfer_budget, wage_budget };
}

export function createInitialClubFinances(
  rep: number,
  stadiumCap: number,
  academyRating: number,
  players: Player[],
  lgCode?: string,
  leagueTier?: 1 | 2
): ClubFinances {
  const wealthTier = getLeagueWealthTier(lgCode, leagueTier ? { tier: leagueTier } : undefined);
  const wageBill = calculateSquadWageBill(players, wealthTier);
  const baseBalance = (14 + Math.pow(Math.max(1.5, rep), 2.2) * 2.2) * wealthTier;
  const stadiumBonus = (stadiumCap / 80000) * 10 * wealthTier;
  const academyFactor = (academyRating - 0.5) * 4 * Math.min(1.0, wealthTier + 0.15);
  const minBalance = wealthTier < 0.75 ? 4.5 : 12.0;
  const balance = Math.round(Math.max(minBalance, baseBalance + stadiumBonus + academyFactor) * 10) / 10;

  const finances: ClubFinances = {
    balance,
    transfer_budget: 0,
    wage_budget: 0,
    weekly_wage_bill: wageBill,
    league_wealth_tier: wealthTier,
    net_profit_loss: 0,
    consecutive_deficit_years: 0,
    peak_balance_ever: balance,
    lowest_balance_ever: balance,
    seasons_in_debt: 0,
    debt_events: [],
    season_revenue: emptySeasonRevenue(),
    season_expenses: emptySeasonExpenses(),
    financial_history: [],
  };
  const { transfer_budget, wage_budget } = computeDynamicBudgets(finances, rep, wealthTier);
  finances.transfer_budget = transfer_budget;
  finances.wage_budget = wage_budget;
  return finances;
}

export function pickNameWithNationality(
  usedNames: Set<string>,
  rng: RNG,
  preferredNation?: string | null,
  forcePreferred = false
): [string, string] {
  const chooseNation = (): string => {
    if (forcePreferred && preferredNation && NATIONAL_TEAM_BY_NAME[preferredNation]) {
      return preferredNation;
    }
    if (preferredNation && NATIONAL_TEAM_BY_NAME[preferredNation] && rng.random() < 0.44) {
      return preferredNation;
    }
    const weights = NATIONAL_TEAMS_32.map((n) => n.genWeight);
    return rng.weightedChoice(NATIONAL_TEAMS_32, weights).name;
  };

  for (let attempt = 0; attempt < 110; attempt++) {
    const nat = chooseNation();
    const spec = NATIONAL_TEAM_BY_NAME[nat] || NATIONAL_TEAMS_32[0];
    const first = rng.choice(spec.firstNames);
    const last = rng.choice(spec.lastNames);
    const full = `${first} ${last}`;
    if (!usedNames.has(full)) {
      usedNames.add(full);
      return [full, spec.name];
    }
  }

  // Compound surnames or middle given names (~80,000+ unique realistic combinations per nation)
  for (let attempt = 0; attempt < 90; attempt++) {
    const nat = chooseNation();
    const spec = NATIONAL_TEAM_BY_NAME[nat] || NATIONAL_TEAMS_32[0];
    const f1 = rng.choice(spec.firstNames);
    const f2 = rng.choice(spec.firstNames);
    const l1 = rng.choice(spec.lastNames);
    const l2 = rng.choice(spec.lastNames);
    const candidate =
      attempt % 2 === 0 && l1 !== l2
        ? `${f1} ${l1}-${l2}`
        : f1 !== f2
        ? `${f1} ${f2} ${l1}`
        : `${f1} ${l1}-${l2}`;
    if (!usedNames.has(candidate)) {
      usedNames.add(candidate);
      return [candidate, spec.name];
    }
  }

  // Deterministic exhaustive scan across preferred/random nation before ever adding a Jr.
  const nat = chooseNation();
  const spec = NATIONAL_TEAM_BY_NAME[nat] || NATIONAL_TEAMS_32[0];
  for (const f of spec.firstNames) {
    for (const l1 of spec.lastNames) {
      const l2 = rng.choice(spec.lastNames);
      if (l1 === l2) continue;
      const candidate = `${f} ${l1}-${l2}`;
      if (!usedNames.has(candidate)) {
        usedNames.add(candidate);
        return [candidate, spec.name];
      }
    }
  }

  const baseFirst = rng.choice(spec.firstNames);
  const baseLast = rng.choice(spec.lastNames);
  const jrCandidate = `${baseFirst} ${baseLast} Jr.`;
  usedNames.add(jrCandidate);
  return [jrCandidate, spec.name];
}

function applyStyle(attrs: PlayerAttributes, style: string, isGk: boolean): PlayerAttributes {
  const mods = GEN_STYLE_MODS[style] || {};
  for (const [k, d] of Object.entries(mods)) {
    if (!(k in attrs)) continue;
    if (isGk && !GEN_GK_ATTRS.has(k)) continue;
    attrs[k] = clamp(attrs[k] + d);
  }
  return attrs;
}

export function generatePlayer(
  clubId: string,
  clubName: string,
  season: number,
  slotIdx: number,
  name: string,
  nationality: string,
  pos: string,
  age: number,
  role: string,
  style: string,
  rng: RNG,
  clubRep = 3.5,
  wealthTier = 1.05,
  leagueTier: 1 | 2 = 1
): Player {
  const [lo, hi] = ROLE_BASE_OVR[role] || [65, 72];
  let ovr = role === 'Generational' ? rng.randint(76, 82) : rng.randint(lo, hi);
  if (leagueTier === 2) {
    const tierDrop = 8 + Math.max(0, Math.round((2.8 - clubRep) * 2.5));
    ovr = clamp(ovr - tierDrop + rng.randint(-1, 2), 54, 80);
  } else if (age <= 19 && ovr > 82) {
    ovr = 82;
  }
  const [gapLo, gapHi] = POTENTIAL_GAP_BY_ROLE[role] || [6, 15];
  let gap = rng.randint(gapLo, gapHi);
  if (age >= 25) gap = Math.max(1, gap - rng.randint(0, 3));
  let potential = Math.min(99, ovr + gap);
  if (leagueTier === 2) {
    // Exceptional Tier 2 gem (~2% chance) can reach 82-86 potential so Tier 1 clubs scout them
    const gemBump = age <= 22 && rng.random() < 0.03 ? rng.randint(5, 9) : 0;
    potential = clamp(Math.min(gemBump > 0 ? 86 : 82, ovr + gap + gemBump), ovr, 87);
  } else if (role === 'Generational') {
    potential = rng.randint(94, 99);
  }
  const effectiveRole = leagueTier === 2 ? roleFor({ overall: ovr, age, squad_role: role, potential }) : role;

  const [hLo, hHi] = HEIGHT_RANGE[pos] || [170, 185];
  const height = rng.randint(hLo, hHi);
  const foot = rng.choice(['Right', 'Right', 'Right', 'Left', 'Left', 'Both']);
  const isGk = pos === 'GK';
  const isAtt = pos === 'ST' || pos === 'LW' || pos === 'RW' || pos === 'CAM';
  const isMid = pos === 'CM' || pos === 'CDM' || pos === 'CAM' || pos === 'LM' || pos === 'RM';
  const isDef = pos === 'CB' || pos === 'LB' || pos === 'RB' || pos === 'CDM';
  const jumpBonus = pos === 'GK' || pos === 'CB' || pos === 'ST' ? 5 : 0;
  const jumping = clamp(30 + (height - 155) * 1.3 + jumpBonus + (ovr - 75) * 0.15 + rng.randint(-3, 3));

  const attrs: PlayerAttributes = {
    Finishing: clamp(isGk ? rng.randint(10, 22) : ovr + (isAtt ? rng.randint(-2, 6) : rng.randint(-22, -6))),
    Longshots: clamp(isGk ? rng.randint(10, 20) : ovr + (isAtt || isMid ? rng.randint(-4, 5) : rng.randint(-20, -5))),
    Dribbling: clamp(isGk ? rng.randint(15, 30) : ovr + (isAtt || isMid ? rng.randint(-2, 6) : rng.randint(-18, -4))),
    Technique: clamp(isGk ? rng.randint(25, 45) : ovr + rng.randint(-4, 5)),
    Flair: clamp(isGk ? rng.randint(15, 35) : ovr + (isAtt ? rng.randint(-3, 8) : rng.randint(-20, 2))),
    Composure: clamp(ovr + rng.randint(-5, 6)),
    Aggression: clamp(rng.randint(45, 92)),
    Tackling: clamp(isGk ? rng.randint(12, 25) : ovr + (isDef ? rng.randint(-2, 6) : rng.randint(-32, -10))),
    Pace: clamp(isGk ? rng.randint(35, 58) : ovr + (['LW', 'RW', 'LB', 'RB', 'ST'].includes(pos) ? rng.randint(-3, 6) : rng.randint(-14, 2))),
    Acceleration: clamp(isGk ? rng.randint(38, 60) : ovr + (['LW', 'RW', 'LB', 'RB', 'ST'].includes(pos) ? rng.randint(-3, 6) : rng.randint(-14, 2))),
    Stamina: clamp(isGk ? rng.randint(45, 68) : ovr + rng.randint(-5, 6)),
    Goalkeeping: clamp(isGk ? ovr + rng.randint(-2, 4) : rng.randint(8, 22)),
    Punching_Tendency: clamp(isGk ? rng.randint(30, 92) : rng.randint(5, 20)),
    Rushing_Out_Tendency: clamp(isGk ? rng.randint(30, 92) : rng.randint(5, 20)),
    Jumping_Reach: jumping,
    Heading: clamp(isGk ? rng.randint(12, 28) : ovr + (pos === 'CB' || pos === 'ST' ? rng.randint(-3, 6) : rng.randint(-18, 2))),
    Vision: clamp(isGk ? rng.randint(25, 50) : ovr + (isMid ? rng.randint(-2, 6) : rng.randint(-16, 2))),
    Crossing: clamp(isGk ? rng.randint(12, 25) : ovr + (['LW', 'RW', 'LB', 'RB'].includes(pos) ? rng.randint(-2, 6) : rng.randint(-22, -4))),
    Passing: clamp(isGk ? rng.randint(35, 62) : ovr + (isMid ? rng.randint(-2, 6) : rng.randint(-12, 3))),
    Tempo: clamp(ovr + rng.randint(-5, 5)),
    Positioning: clamp(isGk ? ovr + rng.randint(-4, 4) : ovr + (isDef ? rng.randint(-1, 6) : isMid ? rng.randint(-5, 4) : rng.randint(-14, 0))),
    Workrate: clamp(isGk ? rng.randint(40, 62) : ovr + (isMid || pos === 'LB' || pos === 'RB' ? rng.randint(-1, 7) : rng.randint(-7, 5))),
    Off_the_Ball: clamp(isGk ? rng.randint(14, 28) : ovr + (isAtt ? rng.randint(-1, 6) : isMid ? rng.randint(-6, 4) : rng.randint(-18, -2))),
    Reflexes: clamp(isGk ? ovr + rng.randint(-2, 5) : rng.randint(10, 24)),
    Moral: clamp(rng.randint(68, 86)),
  };
  applyStyle(attrs, style, isGk);

  const nTr = effectiveRole === 'Generational' || effectiveRole === 'Star' ? 3 : effectiveRole === 'Important' || effectiveRole === 'Starting' ? 2 : 1;

  const { backup_position, backup_skill } = rollBackupPosition(pos, rng);
  const contractYears = rng.randint(1, 5);
  const mVal = marketValue(ovr, potential, age, effectiveRole, {
    contractYearsRemaining: contractYears,
    position: pos,
  });
  const weeklyWage = calculateWeeklyWage(ovr, effectiveRole, age, clubRep, wealthTier);
  const releaseClause = calculateReleaseClause(mVal, effectiveRole, ovr, slotIdx + ovr + age);

  const playerOut: Player = {
    id: `${clubId}_P${String(slotIdx).padStart(2, '0')}`,
    name,
    nationality,
    position: pos,
    backup_position,
    backup_skill,
    club_trained_position: null,
    club_trained_skill: 0,
    club_trained_by: null,
    position_apps: {
      native: 0,
      backup: 0,
      club_trained: 0,
      season_native: 0,
      season_backup: 0,
      season_club_trained: 0,
    },
    squad_role: effectiveRole,
    overall: ovr,
    peak_overall: ovr,
    peak_overall_year: season,
    peak_club: clubName,
    potential,
    age,
    height_cm: height,
    preferred_foot: foot,
    attributes: attrs,
    traits: [],
    contract_years_remaining: contractYears,
    weekly_wage: weeklyWage,
    release_clause: releaseClause,
    market_value: mVal,
    recent_ratings: [],
    previous_season_overall: ovr,
    career_stats: blankCareerStats(),
    season_stats: blankSeasonStats(),
    condition: 100,
    sharpness: 75,
    internationalStats: blankCareerInternationalStats(),
    seasonInternationalStats: blankSeasonInternationalStats(),
    internationalRetired: false,
  };
  syncTraitsForGeneratedPlayer(playerOut, rng, { maxTraits: nTr });
  return playerOut;
}

function rollRoleCounts(rep: number, squadSize: number, rng: RNG, tier: 1 | 2 = 1): Record<string, number> {
  const counts: Record<string, number> = {
    Generational: 0,
    Star: 0,
    Important: 0,
    Starting: 0,
    Squad: 0,
    Fringe: 0,
  };
  if (tier === 2) {
    counts.Star = 0;
    counts.Important = rep >= 2.6 ? rng.randint(0, 1) : 0;
    const remaining = squadSize - counts.Important;
    const wStart = rep >= 2.6 ? 0.28 : 0.22;
    const nStart = Math.round(remaining * wStart);
    const nFringe = Math.round(remaining * 0.28);
    counts.Starting = nStart;
    counts.Squad = remaining - nStart - nFringe;
    counts.Fringe = nFringe;
    return counts;
  }

  if (rep >= 5.0) counts.Star = rng.weightedChoice([0, 1, 2], [0.35, 0.55, 0.1]);
  else if (rep >= 4.5) counts.Star = rng.weightedChoice([0, 1], [0.7, 0.3]);
  else if (rep >= 4.0) counts.Star = rng.weightedChoice([0, 1], [0.85, 0.15]);
  else if (rep >= 3.5) counts.Star = rng.weightedChoice([0, 1], [0.95, 0.05]);
  else counts.Star = rng.random() < 0.01 ? 1 : 0;

  if (rep >= 4.5) counts.Important = rng.randint(3, 4);
  else if (rep >= 4.0) counts.Important = rng.randint(2, 3);
  else if (rep >= 3.5) counts.Important = rng.randint(1, 2);
  else counts.Important = rng.randint(0, 1);

  const remaining = squadSize - counts.Star - counts.Important;
  let wStart = 0.25;
  if (rep >= 4.5) wStart = 0.4;
  else if (rep >= 4.0) wStart = 0.35;
  else if (rep >= 3.5) wStart = 0.3;

  const nStart = Math.round(remaining * wStart);
  const nFringe = Math.round(remaining * 0.25);
  const nSquad = remaining - nStart - nFringe;
  counts.Starting = nStart;
  counts.Squad = nSquad;
  counts.Fringe = nFringe;
  return counts;
}

export function generateFreeAgentPool(
  count: number,
  season: number,
  rng: RNG,
  usedNames: Set<string>,
  startIndex = 1
): Player[] {
  const posPool = ['GK', 'CB', 'CB', 'LB', 'RB', 'CDM', 'CM', 'CM', 'CAM', 'LW', 'RW', 'ST', 'ST'];
  const styleKeys = Object.keys(STYLE_FORMS);
  const pool: Player[] = [];
  for (let i = 0; i < count; i++) {
    const pos = posPool[i % posPool.length];
    const isTier1Level = rng.random() < 0.56;
    const tier: 1 | 2 = isTier1Level ? 1 : 2;
    const role = rng.weightedChoice(['Starting', 'Squad', 'Fringe'], isTier1Level ? [0.22, 0.52, 0.26] : [0.18, 0.48, 0.34]);
    const age = rng.weightedChoice(
      [20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32],
      [4, 6, 8, 9, 10, 10, 10, 10, 9, 8, 7, 5, 4]
    );
    const [name, nat] = pickNameWithNationality(usedNames, rng, null);
    const style = rng.choice(styleKeys);
    const rep = isTier1Level ? rng.uniform(3.0, 4.1) : rng.uniform(2.0, 2.8);
    const wealth = isTier1Level ? 1.02 : 0.46;
    const p = generatePlayer(
      'FA',
      'Free Agency',
      season,
      startIndex + i,
      name,
      nat,
      pos,
      age,
      role,
      style,
      rng,
      rep,
      wealth,
      tier
    );
    p.id = `FA_${season}_${startIndex + i}`;
    p.contract_years_remaining = 0;
    p.peak_club = 'Free Agency';
    recalculatePlayerMarketValue(p);
    p.release_clause = null;
    pool.push(p);
  }
  return pool;
}

export function generateWorld(season = 2026, seed?: number | null): StateFile {
  resetCustomRegistries();
  const rng = new RNG(seed);
  const styleKeys = Object.keys(STYLE_FORMS);
  const colorKeys = Object.keys(CLUB_COLORS);

  const clubsDb: Record<string, LeagueEntry> = {};
  for (const [lgCode, data] of Object.entries(ALL_LEAGUES_CLUBS)) {
    const tier = data.tier;
    clubsDb[lgCode] = {
      name: data.name,
      tier,
      paired_league: data.pairedLeague,
      reputation: getLeagueReputation(lgCode),
      promotion_spots: tier === 2 ? 3 : 0,
      relegation_spots: tier === 1 ? 3 : 0,
      clubs: {},
    };
    for (const [cname, rep] of data.clubs) {
      const style = rng.choice(styleKeys);
      const forms = STYLE_FORMS[style];
      const [primary, secondary] = rng.sample(colorKeys, 2);
      const clubId = `${lgCode}_${cname.replace(/ /g, '')}`;
      const baseName = cname.split(' ')[0];
      const suffix = rng.choice(STADIUM_NAMES);
      const minCap = tier === 2 ? 8000 : 12000;
      const meanCap = tier === 2 ? 9000 + rep * 6500 : 14000 + rep * 9500;
      const capacity = Math.floor(Math.max(minCap, Math.min(85000, rng.gauss(meanCap, tier === 2 ? 5000 : 9000))));

      clubsDb[lgCode].clubs[cname] = {
        id: clubId,
        reputation: rep,
        playing_style: style,
        in_possession_formation: forms.in,
        out_of_possession_formation: forms.out,
        stadium: { name: `${baseName} ${suffix}`, capacity },
        manager: (() => {
          const mName = `${rng.choice(MANAGER_FIRST)} ${rng.choice(MANAGER_LAST)}`;
          const mStyle = rng.choice(MANAGER_STYLES);
          return {
            name: mName,
            age: rng.randint(38, 68),
            preferred_style: mStyle,
            tactic_bonus: {
              att: rng.randint(-2, 3),
              mid: rng.randint(-2, 3),
              def: rng.randint(-2, 3),
            },
            tactical_dna: deriveManagerTacticalDNA(style, forms.in, mStyle),
            adaptability: Math.max(1, Math.min(20, Math.round(rng.gauss(7.5 + rep * 1.6, 3.3)))),
          };
        })(),
        academy_rating: Math.round(Math.min(1.0, Math.max(0.2, rep / 5.0 + rng.uniform(-0.15, 0.15))) * 100) / 100,
        colors: {
          primary: CLUB_COLORS[primary][0],
          secondary: CLUB_COLORS[secondary][0],
        },
        trophies: blankClubTrophies(),
        division_history: {},
        morale: 75.0,
        players: [],
      };
    }
  }

  const clubList: Array<[string, string]> = [];
  for (const [lg, lginfo] of Object.entries(clubsDb)) {
    for (const cname of Object.keys(lginfo.clubs)) {
      clubList.push([lg, cname]);
    }
  }
  rng.shuffle(clubList);
  const extra21 = new Set(clubList.slice(0, Math.round(clubList.length * 0.62)).map(([lg, cn]) => `${lg}::${cn}`));

  const numGen = rng.weightedChoice([1, 2], [0.55, 0.45]);
  const eligibleGen = clubList.filter(
    ([lg, cn]) => (clubsDb[lg].tier ?? 1) === 1 && clubsDb[lg].clubs[cn].reputation >= 4.0
  );
  const genWeights = eligibleGen.map(([lg, cn]) => clubsDb[lg].clubs[cn].reputation ** 3);
  const genClubs = new Set(
    eligibleGen.length ? rng.choices(eligibleGen, genWeights, numGen).map(([lg, cn]) => `${lg}::${cn}`) : []
  );

  const playerDb: Record<string, LeagueEntry> = {};
  const usedNames = new Set<string>();

  for (const [lgCode, lginfo] of Object.entries(clubsDb)) {
    const tier = lginfo.tier ?? 1;
    playerDb[lgCode] = {
      name: lginfo.name,
      tier,
      paired_league: lginfo.paired_league,
      reputation: lginfo.reputation,
      promotion_spots: lginfo.promotion_spots,
      relegation_spots: lginfo.relegation_spots,
      clubs: {},
    };
    for (const [cname, cinfo] of Object.entries(lginfo.clubs)) {
      const key = `${lgCode}::${cname}`;
      const basePositions = extra21.has(key) ? SQUAD_POSITIONS_21 : SQUAD_POSITIONS_20;
      const depthPool = ['CM', 'CB', 'ST', 'LB', 'RB', 'CDM', 'CAM', 'LW', 'RW', 'GK'];
      const extraDepthCount = extra21.has(key) ? 3 : 2;
      const positions = [...basePositions, ...rng.sample(depthPool, extraDepthCount)];
      const squadSize = positions.length; // 22-24 players so summer market has active turnover depth
      const counts = rollRoleCounts(cinfo.reputation, squadSize, rng, tier);

      if (genClubs.has(key)) {
        if (counts.Fringe > 0) counts.Fringe -= 1;
        else if (counts.Squad > 0) counts.Squad -= 1;
        counts.Generational = 1;
      }

      const roles: string[] = [];
      for (const [role, cnt] of Object.entries(counts)) {
        for (let k = 0; k < cnt; k++) roles.push(role);
      }
      rng.shuffle(roles);

      const wealthTier = getLeagueWealthTier(lgCode, lginfo);
      const roster: Player[] = [];
      for (let i = 0; i < positions.length; i++) {
        const pos = positions[i];
        const role = i < roles.length ? roles[i] : 'Fringe';
        const [ageLo, ageHi] = AGE_BY_ROLE[role] || [18, 23];
        const age = rng.randint(ageLo, ageHi);
        const [name, nat] = pickNameWithNationality(usedNames, rng, LEAGUE_HOME_NAT[lgCode] ?? null);
        roster.push(
          generatePlayer(
            cinfo.id,
            cname,
            season,
            i + 1,
            name,
            nat,
            pos,
            age,
            role,
            cinfo.playing_style,
            rng,
            cinfo.reputation,
            wealthTier,
            tier
          )
        );
      }

      ensureClubFacilitiesAndStaff(cinfo, lgCode, tier, season, rng);
      const clubFinances = createInitialClubFinances(
        cinfo.reputation,
        cinfo.stadium.capacity,
        cinfo.academy_rating,
        roster,
        lgCode,
        tier
      );
      const boardAdjusted = computeDynamicBudgets(
        clubFinances,
        cinfo.reputation,
        clubFinances.league_wealth_tier,
        0,
        cinfo.board?.culture
      );
      clubFinances.transfer_budget = boardAdjusted.transfer_budget;
      clubFinances.wage_budget = boardAdjusted.wage_budget;

      playerDb[lgCode].clubs[cname] = {
        ...cinfo,
        finances: clubFinances,
        squad_size: squadSize,
        players: roster,
      };
    }
  }

  const freeAgents = generateFreeAgentPool(160, season, rng, usedNames, 1);

  const worldState: StateFile = {
    meta: {
      year: season,
      generated: new Date().toISOString(),
      economy_version: 4,
      facilities_version: 2,
      tech_base_year: season,
    },
    players: playerDb,
    free_agents: freeAgents,
    records: {},
    history: [],
    retired_players: [],
    club_histories: {},
    nations: createInitialNationsMap(season, rng),
    international_cycle: null,
    manager_pool: [],
    retired_managers: [],
  };
  ensureUniverseManagers(worldState, season, rng);
  buildAllClubBlueprints(worldState, season, undefined, season);
  hydrateWorldLeadership(worldState);
  return worldState;
}

/**
 * Ensures any imported state_YYYY.json (including legacy Colab saves) conforms to the current schema.
 */
export function migrateState(rawState: StateFile, seed?: number | null): { state: StateFile; migratedCount: number } {
  resetCustomRegistries();
  const rng = new RNG(seed);
  const prevEcoVerFast = rawState.meta?.economy_version ?? 0;
  const prevFacVerFast = rawState.meta?.facilities_version ?? 0;
  const isModernArchive = prevEcoVerFast >= 4 && prevFacVerFast >= 2;
  const state: StateFile = isModernArchive
    ? {
        meta: structuredClone(rawState.meta),
        players: structuredClone(rawState.players || {}),
        free_agents: rawState.free_agents ? structuredClone(rawState.free_agents) : [],
        records: structuredClone(rawState.records || {}),
        history: [...(rawState.history || [])],
        retired_players: [...(rawState.retired_players || [])],
        club_histories: structuredClone(rawState.club_histories || {}),
        ...(rawState.cups ? { cups: structuredClone(rawState.cups) } : {}),
        ...(rawState.custom_formations ? { custom_formations: structuredClone(rawState.custom_formations) } : {}),
        ...(rawState.custom_tactical_styles ? { custom_tactical_styles: structuredClone(rawState.custom_tactical_styles) } : {}),
        ...(rawState.nations ? { nations: structuredClone(rawState.nations) } : {}),
        ...(rawState.international_cycle !== undefined
          ? { international_cycle: rawState.international_cycle ? structuredClone(rawState.international_cycle) : rawState.international_cycle }
          : {}),
        ...(rawState.manager_pool ? { manager_pool: structuredClone(rawState.manager_pool) } : {}),
        ...(rawState.retired_managers ? { retired_managers: [...rawState.retired_managers] } : {}),
      }
    : structuredClone(rawState);
  state.free_agents = state.free_agents || [];
  state.records = state.records || {};
  state.history = state.history || [];
  state.retired_players = state.retired_players || [];
  state.club_histories = state.club_histories || {};

  // Register only this save's custom formations & styles (never leak across worlds)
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

  let migratedCount = 0;
  const prevEcoVer = state.meta?.economy_version ?? 0;
  const needsLegacyCashRebalance = prevEcoVer < 3;
  const needsEconomyRebalance = prevEcoVer < 4;
  for (const [lgCode, lg] of Object.entries(state.players || {})) {
    const resolvedTier = getLeagueTier(lgCode, lg);
    if (lg.tier === undefined) {
      lg.tier = resolvedTier;
    }
    if (lg.paired_league === undefined) {
      const paired = getPairedLeague(lgCode, lg);
      if (paired) lg.paired_league = paired;
    }
    if (lg.reputation === undefined) {
      lg.reputation = getLeagueReputation(lgCode, lg);
    }
    if (lg.promotion_spots === undefined) {
      lg.promotion_spots = resolvedTier === 2 ? 3 : 0;
    }
    if (lg.relegation_spots === undefined) {
      lg.relegation_spots = resolvedTier === 1 ? 3 : 0;
    }

    for (const [cname, club] of Object.entries(lg.clubs || {})) {
      if (!club.trophies) {
        club.trophies = blankClubTrophies();
        migratedCount++;
      } else {
        club.trophies.league_titles = club.trophies.league_titles ?? 0;
        club.trophies.tier2_titles = club.trophies.tier2_titles ?? 0;
        club.trophies.champions_cup_titles = club.trophies.champions_cup_titles ?? 0;
        club.trophies.champions_cup_finals = club.trophies.champions_cup_finals ?? 0;
        club.trophies.second_champions_cup_titles = club.trophies.second_champions_cup_titles ?? 0;
        club.trophies.second_champions_cup_finals = club.trophies.second_champions_cup_finals ?? 0;
        club.trophies.cwc_titles = club.trophies.cwc_titles ?? 0;
        club.trophies.domestic_cup_titles = club.trophies.domestic_cup_titles ?? 0;
        club.trophies.domestic_cup_finals = club.trophies.domestic_cup_finals ?? 0;
        club.trophies.custom_cups_titles = club.trophies.custom_cups_titles ?? {};
      }
      if (!club.division_history) {
        club.division_history = {};
      }
      if (club.morale === undefined || club.morale === null) {
        club.morale = 75.0;
        migratedCount++;
      }
      if (!club.in_possession_formation || !FORMATIONS[club.in_possession_formation]) {
        club.in_possession_formation = STYLE_FORMS[club.playing_style]?.in || '4-3-3';
        migratedCount++;
      }
      if (!club.out_of_possession_formation || !FORMATIONS[club.out_of_possession_formation]) {
        club.out_of_possession_formation = STYLE_FORMS[club.playing_style]?.out || '4-4-2';
        migratedCount++;
      }
      if (club.manager) {
        if (!club.manager.tactical_dna) {
          club.manager.tactical_dna = deriveManagerTacticalDNA(
            club.playing_style || 'Balanced',
            club.in_possession_formation || '4-3-3',
            club.manager.preferred_style
          );
          migratedCount++;
        }
        if (club.manager.adaptability === undefined || club.manager.adaptability === null) {
          club.manager.adaptability = computeDeterministicAdaptability(
            club.manager.name || cname,
            club.reputation || 3.5,
            club.manager.preferred_style
          );
          migratedCount++;
        }
      }

      const wealthTier = getLeagueWealthTier(lgCode, lg);
      const players = club.players || [];
      for (let i = 0; i < players.length; i++) {
        const p = players[i];
        let changed = false;
        if (!p.id) {
          p.id = `${club.id || 'LEGACY_' + cname.replace(/ /g, '')}_P${String(i + 1).padStart(2, '0')}`;
          changed = true;
        }
        if (p.potential === undefined) {
          const bonus = rng.randint(0, p.age < 23 ? 6 : 3);
          p.potential = Math.min(99, p.overall + bonus);
          changed = true;
        }
        const existingHistMax = (p.career_stats?.season_history || []).reduce(
          (mx, sh) => (sh.overall > mx ? sh.overall : mx),
          p.overall
        );
        if (p.peak_overall === undefined) {
          const legacyPrime =
            !p.career_stats?.season_history?.length && p.age >= 28
              ? Math.max(p.overall, p.potential ?? p.overall)
              : p.overall;
          p.peak_overall = Math.max(p.overall, existingHistMax, legacyPrime);
          p.peak_overall_year = p.peak_overall_year ?? state.meta?.year;
          p.peak_club = p.peak_club ?? cname;
          changed = true;
        } else if (existingHistMax > p.peak_overall) {
          p.peak_overall = existingHistMax;
          changed = true;
        }
        const hadRecentRatings = Array.isArray(p.recent_ratings);
        if (!hadRecentRatings) {
          p.recent_ratings = [];
          changed = true;
        } else if (p.recent_ratings!.length > 10) {
          p.recent_ratings = p.recent_ratings!.slice(-10);
          changed = true;
        }
        if (p.previous_season_overall === undefined) {
          const hist = p.career_stats?.season_history;
          p.previous_season_overall = hist?.length ? hist[hist.length - 1].overall : p.overall;
        }
        if (p.age >= 30 && p.potential > p.overall) {
          p.potential =
            p.age >= 31
              ? p.overall
              : Math.max(p.overall, Math.round((p.overall + p.potential) / 2));
          p.market_value = recalculatePlayerMarketValue(p);
          changed = true;
        }
        const normalizedNat = normalizeNationality(p.nationality, lgCode, p.id || p.name);
        if (p.nationality !== normalizedNat) {
          p.nationality = normalizedNat;
          changed = true;
        }
        if (p.internationalRetired === undefined) {
          p.internationalRetired = false;
        }
        if (!p.internationalStats) {
          p.internationalStats = blankCareerInternationalStats();
        }
        if (!p.seasonInternationalStats) {
          p.seasonInternationalStats = blankSeasonInternationalStats();
        }
        const hadClubFinances = Boolean(club.finances);
        if (
          p.contract_years_remaining === undefined ||
          p.contract_years_remaining < 0 ||
          (!hadClubFinances && p.contract_years_remaining <= 0)
        ) {
          p.contract_years_remaining = rng.randint(1, 5);
          changed = true;
        }
        if (p.market_value === undefined || needsEconomyRebalance || !hadRecentRatings) {
          const updatedVal = getMarketValuationBreakdown(p).finalValue;
          if (p.market_value !== updatedVal) {
            p.market_value = updatedVal;
            changed = true;
          }
        }
        if (p.weekly_wage === undefined || needsLegacyCashRebalance) {
          const updatedWage = calculateWeeklyWage(p.overall, p.squad_role || 'Squad', p.age || 24, club.reputation || 3.5, wealthTier);
          if (p.weekly_wage !== updatedWage) {
            p.weekly_wage = updatedWage;
            changed = true;
          }
        }
        if (p.release_clause === undefined || (needsEconomyRebalance && p.release_clause !== null)) {
          const updatedClause = calculateReleaseClause(p.market_value, p.squad_role || 'Squad', p.overall, i + p.overall);
          if (p.release_clause !== updatedClause) {
            p.release_clause = updatedClause;
            changed = true;
          }
        }
        if (p.attributes) {
          const isGkP = p.position === 'GK';
          const isAttP = p.position === 'ST' || p.position === 'LW' || p.position === 'RW' || p.position === 'CAM';
          const isMidP = p.position === 'CM' || p.position === 'CDM' || p.position === 'CAM' || p.position === 'LM' || p.position === 'RM';
          const isDefP = p.position === 'CB' || p.position === 'LB' || p.position === 'RB' || p.position === 'CDM';
          const ovr = p.overall ?? 70;
          if (p.attributes.Positioning === undefined) {
            p.attributes.Positioning = clamp(isGkP ? ovr : ovr + (isDefP ? 2 : isMidP ? -1 : -8));
            changed = true;
          }
          if (p.attributes.Workrate === undefined) {
            p.attributes.Workrate = clamp(isGkP ? 52 : ovr + (isMidP || p.position === 'LB' || p.position === 'RB' ? 3 : -2));
            changed = true;
          }
          if (p.attributes.Off_the_Ball === undefined) {
            p.attributes.Off_the_Ball = clamp(isGkP ? 20 : ovr + (isAttP ? 2 : isMidP ? -1 : -10));
            changed = true;
          }
          if (p.attributes.Reflexes === undefined) {
            p.attributes.Reflexes = clamp(isGkP ? p.attributes.Goalkeeping ?? ovr : 16);
            changed = true;
          }
          if (p.attributes.Moral === undefined) {
            p.attributes.Moral = clamp(rng.randint(68, 84));
            changed = true;
          }
        }
        if (p.condition === undefined || p.condition === null) {
          p.condition = 100;
          changed = true;
        }
        if (p.sharpness === undefined || p.sharpness === null) {
          p.sharpness = 75;
          changed = true;
        }
        if (p.backup_position === undefined) {
          const rolled = rollBackupPosition(p.position, rng);
          p.backup_position = rolled.backup_position;
          p.backup_skill = rolled.backup_skill;
          changed = true;
        }
        if (p.club_trained_position === undefined) {
          p.club_trained_position = null;
          p.club_trained_skill = 0;
          p.club_trained_by = null;
        } else if (p.club_trained_position && isRedundantClubTrainedRole(p, p.club_trained_position)) {
          p.club_trained_position = null;
          p.club_trained_skill = 0;
          p.club_trained_by = null;
          p.club_trained_season = undefined;
          changed = true;
        } else if (p.club_trained_position && !p.club_trained_by && !(p.career_stats?.transfers?.length)) {
          p.club_trained_by = cname;
          changed = true;
        }
        if (!p.position_apps) {
          p.position_apps = { native: 0, backup: 0, club_trained: 0, compat: 0, season_native: 0, season_backup: 0, season_club_trained: 0, season_compat: 0 };
          changed = true;
        } else {
          p.position_apps.native = p.position_apps.native ?? 0;
          p.position_apps.backup = p.position_apps.backup ?? 0;
          p.position_apps.club_trained = p.position_apps.club_trained ?? 0;
          p.position_apps.compat = p.position_apps.compat ?? 0;
          p.position_apps.season_native = p.position_apps.season_native ?? 0;
          p.position_apps.season_backup = p.position_apps.season_backup ?? 0;
          p.position_apps.season_club_trained = p.position_apps.season_club_trained ?? 0;
          p.position_apps.season_compat = p.position_apps.season_compat ?? 0;
        }
        if (!p.career_stats) {
          p.career_stats = blankCareerStats();
          changed = true;
        } else {
          p.career_stats.transfers = p.career_stats.transfers ?? [];
          p.career_stats.loan_spells = p.career_stats.loan_spells ?? [];
          p.career_stats.champions_cup_apps = p.career_stats.champions_cup_apps ?? 0;
          p.career_stats.champions_cup_wins = p.career_stats.champions_cup_wins ?? 0;
          p.career_stats.second_champions_cup_apps = p.career_stats.second_champions_cup_apps ?? 0;
          p.career_stats.second_champions_cup_wins = p.career_stats.second_champions_cup_wins ?? 0;
          p.career_stats.domestic_cup_wins = p.career_stats.domestic_cup_wins ?? 0;
          p.career_stats.xg = p.career_stats.xg ?? 0.0;
          p.career_stats.ballon_dor_wins = p.career_stats.ballon_dor_wins ?? 0;
          p.career_stats.ballon_dor_runner_ups = p.career_stats.ballon_dor_runner_ups ?? 0;
          p.career_stats.yellow_cards = p.career_stats.yellow_cards ?? 0;
          p.career_stats.red_cards = p.career_stats.red_cards ?? 0;
          p.career_stats.injuries = p.career_stats.injuries ?? 0;
          p.career_stats.injured_weeks = p.career_stats.injured_weeks ?? 0;
          p.career_stats.season_history = p.career_stats.season_history ?? [];
        }
        if (!p.season_stats) {
          p.season_stats = blankSeasonStats();
          changed = true;
        } else {
          const defSeason = blankSeasonStats();
          for (const bucketName of ['league', 'cup', 'champions', 'second_champions', 'domestic_cup'] as const) {
            const bucket = sOrEmpty(p.season_stats[bucketName]);
            if (!p.season_stats[bucketName] || typeof p.season_stats[bucketName] !== 'object') {
              p.season_stats[bucketName] = bucket;
              changed = true;
            } else {
              const defBucket = blankCompetitionStats();
              for (const [k, v] of Object.entries(defBucket)) {
                if ((bucket as unknown as Record<string, unknown>)[k] === undefined) {
                  (bucket as unknown as Record<string, unknown>)[k] = v;
                  changed = true;
                }
              }
            }
          }
          for (const [k, v] of Object.entries(defSeason)) {
            if (k !== 'league' && k !== 'cup' && k !== 'champions' && k !== 'second_champions' && k !== 'domestic_cup') {
              if ((p.season_stats as unknown as Record<string, unknown>)[k] === undefined) {
                (p.season_stats as unknown as Record<string, unknown>)[k] = v;
                changed = true;
              }
            }
          }
        }
        // Backfill position_apps for pre-fix saves where wingers (LW/RW) or other formation-shifted positions (CAM->CM, CDM->CM, LB->LM, etc.) logged 0 apps
        {
          const clubSlots = resolveFormationSlots(club.in_possession_formation || '4-3-3');
          const matchedRole: 'native' | 'backup' | 'club_trained' | 'compat' | null =
            clubSlots.some((s) => isNaturalWingEquivalent(p.position, s))
              ? 'native'
              : p.backup_position &&
                clubSlots.some((s) => isNaturalWingEquivalent(p.backup_position, s) && isAdjacentRoleEquivalent(p.position, s))
              ? 'backup'
              : clubSlots.some((s) => isAdjacentRoleEquivalent(p.position, s))
              ? 'native'
              : p.backup_position && clubSlots.some((s) => isNaturalWingEquivalent(p.backup_position, s))
              ? 'backup'
              : p.club_trained_position && clubSlots.some((s) => isNaturalWingEquivalent(p.club_trained_position, s))
              ? 'club_trained'
              : p.backup_position && clubSlots.some((s) => isAdjacentRoleEquivalent(p.backup_position, s))
              ? 'backup'
              : p.club_trained_position && clubSlots.some((s) => isAdjacentRoleEquivalent(p.club_trained_position, s))
              ? 'club_trained'
              : clubSlots.some((s) => (POSITION_COMPAT[s] || [s]).includes(p.position))
              ? 'compat'
              : null;

          if (matchedRole) {
            const seasonApps = p.season_stats?.apps || 0;
            const totalCareerApps = (p.career_stats?.apps || 0) + seasonApps;
            const pa = p.position_apps;
            const recordedSeason =
              (pa.season_native || 0) +
              (pa.season_backup || 0) +
              (pa.season_club_trained || 0) +
              (pa.season_compat || 0);
            const recordedCareer =
              (pa.native || 0) +
              (pa.backup || 0) +
              (pa.club_trained || 0) +
              (pa.compat || 0);

            if (seasonApps > 0 && recordedSeason === 0) {
              const seasonKey =
                matchedRole === 'native'
                  ? 'season_native'
                  : matchedRole === 'backup'
                  ? 'season_backup'
                  : matchedRole === 'club_trained'
                  ? 'season_club_trained'
                  : 'season_compat';
              pa[seasonKey] = seasonApps;
              if (recordedCareer === 0) {
                pa[matchedRole] = totalCareerApps;
              } else {
                pa[matchedRole] = (pa[matchedRole] || 0) + Math.min(seasonApps, Math.max(0, totalCareerApps - recordedCareer));
              }
              changed = true;
            } else if (totalCareerApps > 0 && recordedCareer === 0) {
              pa[matchedRole] = totalCareerApps;
              changed = true;
            }
          }
        }
        if (changed) migratedCount++;
      }

      if (
        ensureClubFacilitiesAndStaff(
          club,
          lgCode,
          resolvedTier,
          state.meta?.year || 2026,
          rng
        )
      ) {
        migratedCount++;
      }

      if (!club.finances) {
        club.finances = createInitialClubFinances(
          club.reputation || 3.5,
          club.stadium?.capacity || 35000,
          club.academy_rating ?? 0.65,
          players,
          lgCode,
          resolvedTier
        );
        migratedCount++;
      } else {
        club.finances.weekly_wage_bill = calculateSquadWageBill(players, wealthTier);
        club.finances.league_wealth_tier = club.finances.league_wealth_tier ?? wealthTier;
        club.finances.season_revenue = club.finances.season_revenue || emptySeasonRevenue();
        club.finances.season_expenses = {
          ...emptySeasonExpenses(),
          ...(club.finances.season_expenses || {}),
        };
        club.finances.financial_history = club.finances.financial_history || [];
        club.finances.consecutive_deficit_years = club.finances.consecutive_deficit_years ?? 0;
        club.finances.peak_balance_ever = club.finances.peak_balance_ever ?? club.finances.balance;
        club.finances.lowest_balance_ever = club.finances.lowest_balance_ever ?? club.finances.balance;
        club.finances.seasons_in_debt = club.finances.seasons_in_debt ?? 0;
        club.finances.debt_events = club.finances.debt_events || [];
        if (needsEconomyRebalance) {
          const rep = club.reputation || (resolvedTier === 2 ? 2.4 : 3.5);
          if (needsLegacyCashRebalance) {
            if (resolvedTier === 2) {
              // Rescale legacy inflated Tier 2 staff payrolls onto sustainable Tier 2 scale
              for (const co of club.coaches || []) {
                co.weekly_wage = Math.max(1, Math.round((co.weekly_wage || 3) * 0.56));
              }
              for (const me of club.medical_staff || []) {
                me.weekly_wage = Math.max(1, Math.round((me.weekly_wage || 2) * 0.56));
              }
              // Rescue Tier 2 clubs pushed underwater by the pre-v3 over-inflated Tier 2 wage formula
              if (club.finances.balance < 2.5) {
                club.finances.balance = Math.round(Math.max(3.5, rep * 1.8) * wealthTier * 10) / 10;
                club.finances.consecutive_deficit_years = 0;
              }
            }
            const targetCashCap = (18 + Math.pow(rep, 2.2) * 3.0) * wealthTier;
            if (club.finances.balance > targetCashCap) {
              club.finances.balance =
                Math.round((targetCashCap + (club.finances.balance - targetCashCap) * 0.25) * 10) / 10;
            }
          }
          const lastRev =
            club.finances.financial_history[club.finances.financial_history.length - 1]?.total_revenue;
          const recalibrated = computeDynamicBudgets(
            club.finances,
            rep,
            wealthTier,
            lastRev,
            club.board?.culture
          );
          club.finances.transfer_budget = recalibrated.transfer_budget;
          club.finances.wage_budget = recalibrated.wage_budget;
          migratedCount++;
        }
      }
    }
  }
  const earliestYear = state.history?.length
    ? Math.min(...state.history.map((h) => h.year)) - 1
    : state.meta?.year || DEFAULT_TECH_BASE_YEAR;
  if (needsEconomyRebalance || (state.meta?.facilities_version ?? 0) < 2 || !state.meta?.tech_base_year) {
    state.meta = {
      ...(state.meta || { year: DEFAULT_TECH_BASE_YEAR, generated: new Date().toISOString() }),
      economy_version: 4,
      facilities_version: 2,
      tech_base_year: state.meta?.tech_base_year ?? Math.max(DEFAULT_TECH_BASE_YEAR, earliestYear),
    };
  }

  ensureUniverseManagers(state, state.meta?.year || DEFAULT_TECH_BASE_YEAR, rng);
  // Populate initial blueprints for legacy saves missing advanced manager plans
  const needsBlueprints = Object.values(state.players || {}).some((lg) =>
    Object.values(lg.clubs || {}).some((c) => c.manager && !c.manager.season_plan)
  );
  if (needsBlueprints) {
    buildAllClubBlueprints(
      state,
      state.meta?.year || DEFAULT_TECH_BASE_YEAR,
      undefined,
      state.meta?.tech_base_year ?? DEFAULT_TECH_BASE_YEAR
    );
  }

  if (!isModernArchive) {
    for (const rp of state.retired_players) {
      const histMax = (rp.career_stats?.season_history || []).reduce(
        (mx, sh) => (sh.overall > mx ? sh.overall : mx),
        rp.overall_at_retirement
      );
      if (rp.peak_overall === undefined || histMax > rp.peak_overall || rp.overall_at_retirement > rp.peak_overall) {
        rp.peak_overall = Math.max(rp.peak_overall ?? 0, rp.overall_at_retirement, histMax);
        rp.peak_club = rp.peak_club ?? rp.club_at_retirement;
      }
      if (rp.career_stats && !rp.career_stats.season_history) {
        rp.career_stats.season_history = [];
      }
      rp.nationality = normalizeNationality(rp.nationality, rp.league_at_retirement, rp.id || rp.name);
    }
  }

  if (!state.nations || typeof state.nations !== 'object' || Object.keys(state.nations).length < 32) {
    const defaultNations = createInitialNationsMap(state.meta?.year || 2026, rng);
    if (!state.nations || typeof state.nations !== 'object') {
      state.nations = defaultNations;
      migratedCount++;
    } else {
      for (const [natName, defNat] of Object.entries(defaultNations)) {
        if (!state.nations[natName]) {
          state.nations[natName] = defNat;
          migratedCount++;
        }
      }
    }
  } else if (!isModernArchive) {
    const defaultNations = createInitialNationsMap(state.meta?.year || 2026, rng);
    for (const [natName, defNat] of Object.entries(defaultNations)) {
      if (!state.nations[natName]) {
        state.nations[natName] = defNat;
        migratedCount++;
      } else {
        const cur = state.nations[natName];
        cur.trophies = cur.trophies || blankNationTrophies();
        cur.reserve_players = cur.reserve_players || [];
        cur.rank_history = cur.rank_history || {};
        if (cur.confederation === 'Europe' && !cur.nations_league_division) {
          cur.nations_league_division = defNat.nations_league_division;
        } else if (cur.confederation !== 'Europe' && cur.nations_league_division) {
          delete cur.nations_league_division;
          migratedCount++;
        }
        if (cur.manager) {
          if (!cur.manager.tactical_dna) {
            cur.manager.tactical_dna = deriveManagerTacticalDNA(
              cur.playing_style || 'Balanced',
              cur.in_possession_formation || '4-3-3',
              cur.manager.preferred_style
            );
            migratedCount++;
          }
          if (cur.manager.adaptability === undefined || cur.manager.adaptability === null) {
            const natRep = Math.min(5.0, Math.max(2.5, ((cur.ranking_points || 1600) - 1250) / 140));
            cur.manager.adaptability = computeDeterministicAdaptability(
              cur.manager.name || natName,
              natRep,
              cur.manager.preferred_style
            );
            migratedCount++;
          }
        }
      }
    }
  }

  hydrateWorldLeadership(state);
  return { state, migratedCount };
}

function sOrEmpty(b: CompetitionStats | undefined): CompetitionStats {
  return b && typeof b === 'object' ? b : blankCompetitionStats();
}
