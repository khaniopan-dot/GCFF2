import {
  AGE_BY_ROLE,
  CLUB_COLORS,
  FORMATIONS,
  GEN_GK_ATTRS,
  GEN_STYLE_MODS,
  GK_TRAITS,
  HEIGHT_RANGE,
  LEAGUES_CLUBS,
  LEAGUE_HOME_NAT,
  MANAGER_FIRST,
  MANAGER_LAST,
  MANAGER_STYLES,
  NATIONAL_TEAMS_32,
  NATIONAL_TEAM_BY_NAME,
  OUTFIELD_TRAITS,
  POTENTIAL_GAP_BY_ROLE,
  ROLE_BASE_OVR,
  SQUAD_POSITIONS_20,
  SQUAD_POSITIONS_21,
  STADIUM_NAMES,
  STYLE_FORMS,
  computeDeterministicAdaptability,
  deriveManagerTacticalDNA,
  getLeagueWealthTier,
  normalizeNationality,
  registerCustomFormation,
  registerCustomTacticalStyle,
  resetCustomRegistries,
} from './constants';
import { RNG } from './rng';
import type {
  CareerInternationalStats,
  CareerStats,
  ClubFinances,
  ClubSeasonExpenses,
  ClubSeasonRevenue,
  ClubTrophies,
  CompetitionStats,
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
    injury_log: [],
    league: blankCompetitionStats(),
    cup: blankCompetitionStats(),
    champions: blankCompetitionStats(),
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
    champions_cup_apps: 0,
    champions_cup_wins: 0,
    xg: 0.0,
    ballon_dor_wins: 0,
    goal_types: {},
    season_history: [],
  };
}

export function blankClubTrophies(): ClubTrophies {
  return {
    league_titles: 0,
    champions_cup_titles: 0,
    champions_cup_finals: 0,
    cwc_titles: 0,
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
  const c: CareerStats = { ...(p.career_stats || blankCareerStats()) };
  const s = p.season_stats || blankSeasonStats();
  c.apps = (c.apps || 0) + (s.apps || 0);
  c.starts = (c.starts || 0) + (s.starts || 0);
  c.goals = (c.goals || 0) + (s.goals || 0);
  c.assists = (c.assists || 0) + (s.assists || 0);
  c.minutes = (c.minutes || 0) + (s.minutes || 0);
  c.motm = (c.motm || 0) + (s.motm || 0);
  c.clean_sheets = (c.clean_sheets || 0) + (s.clean_sheets || 0);
  c.saves = (c.saves || 0) + (s.saves || 0);
  c.xg = Math.round(((c.xg || 0) + (s.xg || 0)) * 100) / 100;
  c.seasons = (c.seasons || 0) + ((s.apps || 0) > 0 ? 1 : 0);
  c.champions_cup_apps = (c.champions_cup_apps || 0) + (s.champions?.apps || 0);
  return c;
}

export function roleFor(p: Pick<Player, 'overall' | 'age' | 'squad_role'>): string {
  const ovr = p.overall;
  const age = p.age ?? 25;
  if (p.squad_role === 'Generational' && (ovr >= 92 || age <= 23)) return 'Generational';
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

export function competitionAvgRating(p: Player, competition: 'league' | 'cup' | 'champions'): number {
  const stats = p.season_stats?.[competition];
  if (!stats) return 0;
  const count = stats.rating_count || 0;
  return count ? Math.round(((stats.rating_sum || 0) / count) * 100) / 100 : 0;
}

export function marketValue(ovr: number, potential: number, age: number, role: string): number {
  const base = Math.max(0, ovr - 60) ** 2 * 6000;
  const upside = Math.max(0, potential - ovr) * 400_000;
  let ageMult = 0.2;
  if (age <= 20) ageMult = 1.6;
  else if (age <= 23) ageMult = 1.35;
  else if (age <= 26) ageMult = 1.0;
  else if (age <= 29) ageMult = 0.75;
  else if (age <= 32) ageMult = 0.45;
  let value = (base + upside) * ageMult;
  if (role === 'Generational') value *= 1.8;
  else if (role === 'Star') value *= 1.3;
  return Math.round(value / 100_000) * 100_000;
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
    staff_and_admin: 0,
  };
}

export function calculateWeeklyWage(
  ovr: number,
  role: string,
  age: number,
  clubRep = 3.5,
  wealthTier = 1.05
): number {
  const ovrFactor = Math.pow(Math.max(1, ovr - 58) / 10, 2.35) * 8.2;
  const roleMult =
    role === 'Generational'
      ? 1.45
      : role === 'Star'
      ? 1.25
      : role === 'Important'
      ? 1.1
      : role === 'Starting'
      ? 1.0
      : role === 'Squad'
      ? 0.85
      : 0.68;
  const ageMult =
    age <= 19 ? 0.62 : age <= 22 ? 0.85 : age <= 29 ? 1.08 : age <= 32 ? 0.92 : 0.72;
  const repScale = 0.72 + Math.max(1.5, Math.min(5.0, clubRep)) * 0.11;
  const tierScale = Math.pow(Math.max(0.85, wealthTier), 0.78);
  return Math.max(3, Math.round(ovrFactor * roleMult * ageMult * repScale * tierScale));
}

export function calculateReleaseClause(
  marketValDollars: number,
  role: string,
  ovr: number,
  seedHint = 0
): number | null {
  if (role === 'Fringe' || (role === 'Squad' && ovr < 77)) return null;
  if ((role === 'Squad' || role === 'Starting') && Math.abs(seedHint) % 10 < 3) return null;
  const valMln = Math.max(2, marketValDollars / 1_000_000);
  const mult =
    role === 'Generational'
      ? 2.2
      : role === 'Star'
      ? 1.9
      : role === 'Important'
      ? 1.7
      : 1.5;
  const raw = Math.max(8, valMln * mult);
  return Math.round(raw * 2) / 2;
}

export function calculateSquadWageBill(players: Pick<Player, 'weekly_wage' | 'overall' | 'squad_role' | 'age'>[]): number {
  let sum = 0;
  for (const p of players) {
    sum += p.weekly_wage ?? calculateWeeklyWage(p.overall, p.squad_role || 'Squad', p.age || 24);
  }
  return Math.round(sum);
}

export function computeDynamicBudgets(
  finances: ClubFinances,
  rep: number,
  wealthTier: number,
  projectedAnnualRevMln = 0
): { transfer_budget: number; wage_budget: number } {
  const wageBill = Math.max(80, finances.weekly_wage_bill || 250);
  const deficits = finances.consecutive_deficit_years || 0;
  const headroomMult = deficits >= 2 ? 1.06 : deficits === 1 ? 1.14 : 1.24;
  const structuralWageCap = Math.round((240 + Math.pow(rep, 2.2) * 56) * wealthTier);
  const wage_budget = Math.max(Math.round(wageBill * headroomMult), structuralWageCap);

  const safeRev = projectedAnnualRevMln > 0 ? projectedAnnualRevMln : (28 + Math.pow(rep, 2.2) * 5.2) * wealthTier;
  const balancePower = Math.max(0, finances.balance) * (deficits >= 2 ? 0.24 : 0.42);
  const revenueShare = safeRev * (deficits >= 2 ? 0.14 : 0.22);
  const ffpScale = deficits >= 3 ? 0.55 : deficits === 2 ? 0.72 : deficits === 1 ? 0.88 : 1.0;
  const floor = Math.max(4, Math.round(rep * 2.2 * wealthTier));
  const transfer_budget = Math.round(Math.max(floor, (balancePower + revenueShare) * ffpScale) * 10) / 10;

  return { transfer_budget, wage_budget };
}

export function createInitialClubFinances(
  rep: number,
  stadiumCap: number,
  academyRating: number,
  players: Player[],
  lgCode?: string
): ClubFinances {
  const wealthTier = getLeagueWealthTier(lgCode);
  const wageBill = calculateSquadWageBill(players);
  const baseBalance = (22 + Math.pow(Math.max(1.5, rep), 2.3) * 3.4) * wealthTier;
  const stadiumBonus = (stadiumCap / 80000) * 14 * wealthTier;
  const academyFactor = (academyRating - 0.5) * 6;
  const balance = Math.round(Math.max(18, baseBalance + stadiumBonus + academyFactor) * 10) / 10;

  const finances: ClubFinances = {
    balance,
    transfer_budget: 0,
    wage_budget: 0,
    weekly_wage_bill: wageBill,
    league_wealth_tier: wealthTier,
    net_profit_loss: 0,
    consecutive_deficit_years: 0,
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

  for (let attempt = 0; attempt < 90; attempt++) {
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

  const nat = chooseNation();
  const spec = NATIONAL_TEAM_BY_NAME[nat] || NATIONAL_TEAMS_32[0];
  const baseFirst = rng.choice(spec.firstNames);
  const baseLast = rng.choice(spec.lastNames);
  for (const suffix of ['II', 'III', 'IV', 'Jr', 'Jr.', 'V']) {
    const candidate = `${baseFirst} ${baseLast} ${suffix}`;
    if (!usedNames.has(candidate)) {
      usedNames.add(candidate);
      return [candidate, spec.name];
    }
  }
  let i = 2;
  while (usedNames.has(`${baseFirst} ${baseLast} ${i}`)) i++;
  const candidate = `${baseFirst} ${baseLast} ${i}`;
  usedNames.add(candidate);
  return [candidate, spec.name];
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
  wealthTier = 1.05
): Player {
  const [lo, hi] = ROLE_BASE_OVR[role] || [65, 72];
  const ovr = rng.randint(lo, hi);
  const [gapLo, gapHi] = POTENTIAL_GAP_BY_ROLE[role] || [6, 15];
  let gap = rng.randint(gapLo, gapHi);
  if (age >= 25) gap = Math.max(1, gap - rng.randint(0, 3));
  let potential = Math.min(99, ovr + gap);
  if (role === 'Generational' && potential < 96) {
    potential = Math.min(99, ovr + rng.randint(1, 4));
  }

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
  };
  applyStyle(attrs, style, isGk);

  const pool = isGk ? GK_TRAITS : OUTFIELD_TRAITS;
  const nTr = role === 'Generational' || role === 'Star' ? 3 : role === 'Important' || role === 'Starting' ? 2 : 1;
  const traits: string[] = [];
  while (traits.length < nTr) {
    const t = rng.choice(pool);
    if (!traits.includes(t)) traits.push(t);
  }

  const mVal = marketValue(ovr, potential, age, role);
  const weeklyWage = calculateWeeklyWage(ovr, role, age, clubRep, wealthTier);
  const releaseClause = calculateReleaseClause(mVal, role, ovr, slotIdx + ovr + age);

  return {
    id: `${clubId}_P${String(slotIdx).padStart(2, '0')}`,
    name,
    nationality,
    position: pos,
    squad_role: role,
    overall: ovr,
    peak_overall: ovr,
    peak_overall_year: season,
    peak_club: clubName,
    potential,
    age,
    height_cm: height,
    preferred_foot: foot,
    attributes: attrs,
    traits,
    contract_years_remaining: rng.randint(1, 5),
    weekly_wage: weeklyWage,
    release_clause: releaseClause,
    market_value: mVal,
    career_stats: blankCareerStats(),
    season_stats: blankSeasonStats(),
    internationalStats: blankCareerInternationalStats(),
    seasonInternationalStats: blankSeasonInternationalStats(),
    internationalRetired: false,
  };
}

function rollRoleCounts(rep: number, squadSize: number, rng: RNG): Record<string, number> {
  const counts: Record<string, number> = {
    Generational: 0,
    Star: 0,
    Important: 0,
    Starting: 0,
    Squad: 0,
    Fringe: 0,
  };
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

export function generateWorld(season = 2026, seed?: number | null): StateFile {
  resetCustomRegistries();
  const rng = new RNG(seed);
  const styleKeys = Object.keys(STYLE_FORMS);
  const colorKeys = Object.keys(CLUB_COLORS);

  const clubsDb: Record<string, LeagueEntry> = {};
  for (const [lgCode, data] of Object.entries(LEAGUES_CLUBS)) {
    clubsDb[lgCode] = { name: data.name, clubs: {} };
    for (const [cname, rep] of data.clubs) {
      const style = rng.choice(styleKeys);
      const forms = STYLE_FORMS[style];
      const [primary, secondary] = rng.sample(colorKeys, 2);
      const clubId = `${lgCode}_${cname.replace(/ /g, '')}`;
      const baseName = cname.split(' ')[0];
      const suffix = rng.choice(STADIUM_NAMES);
      const capacity = Math.floor(Math.max(12000, Math.min(85000, rng.gauss(14000 + rep * 9500, 9000))));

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
  const extra21 = new Set(clubList.slice(0, 60).map(([lg, cn]) => `${lg}::${cn}`));

  const numGen = rng.weightedChoice([1, 2], [0.55, 0.45]);
  const eligibleGen = clubList.filter(([lg, cn]) => clubsDb[lg].clubs[cn].reputation >= 4.0);
  const genWeights = eligibleGen.map(([lg, cn]) => clubsDb[lg].clubs[cn].reputation ** 3);
  const genClubs = new Set(
    rng.choices(eligibleGen, genWeights, numGen).map(([lg, cn]) => `${lg}::${cn}`)
  );

  const playerDb: Record<string, LeagueEntry> = {};
  const usedNames = new Set<string>();

  for (const [lgCode, lginfo] of Object.entries(clubsDb)) {
    playerDb[lgCode] = { name: lginfo.name, clubs: {} };
    for (const [cname, cinfo] of Object.entries(lginfo.clubs)) {
      const key = `${lgCode}::${cname}`;
      const squadSize = extra21.has(key) ? 21 : 20;
      const positions = squadSize === 21 ? SQUAD_POSITIONS_21 : SQUAD_POSITIONS_20;
      const counts = rollRoleCounts(cinfo.reputation, squadSize, rng);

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

      const wealthTier = getLeagueWealthTier(lgCode);
      const roster: Player[] = [];
      for (let i = 0; i < positions.length; i++) {
        const pos = positions[i];
        const role = i < roles.length ? roles[i] : 'Fringe';
        const [ageLo, ageHi] = AGE_BY_ROLE[role] || [18, 23];
        const age = rng.randint(ageLo, ageHi);
        const [name, nat] = pickNameWithNationality(usedNames, rng, LEAGUE_HOME_NAT[lgCode] ?? null);
        roster.push(
          generatePlayer(cinfo.id, cname, season, i + 1, name, nat, pos, age, role, cinfo.playing_style, rng, cinfo.reputation, wealthTier)
        );
      }

      playerDb[lgCode].clubs[cname] = {
        ...cinfo,
        finances: createInitialClubFinances(cinfo.reputation, cinfo.stadium.capacity, cinfo.academy_rating, roster, lgCode),
        squad_size: squadSize,
        players: roster,
      };
    }
  }

  return {
    meta: {
      year: season,
      generated: new Date().toISOString(),
    },
    players: playerDb,
    records: {},
    history: [],
    retired_players: [],
    club_histories: {},
    nations: createInitialNationsMap(season, rng),
    international_cycle: null,
  };
}

/**
 * Ensures any imported state_YYYY.json (including legacy Colab saves) conforms to the current schema.
 */
export function migrateState(rawState: StateFile, seed?: number | null): { state: StateFile; migratedCount: number } {
  resetCustomRegistries();
  const rng = new RNG(seed);
  const state: StateFile = structuredClone(rawState);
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
  for (const [lgCode, lg] of Object.entries(state.players || {})) {
    for (const [cname, club] of Object.entries(lg.clubs || {})) {
      if (!club.trophies) {
        club.trophies = blankClubTrophies();
        migratedCount++;
      } else {
        club.trophies.league_titles = club.trophies.league_titles ?? 0;
        club.trophies.champions_cup_titles = club.trophies.champions_cup_titles ?? 0;
        club.trophies.champions_cup_finals = club.trophies.champions_cup_finals ?? 0;
        club.trophies.cwc_titles = club.trophies.cwc_titles ?? 0;
        club.trophies.custom_cups_titles = club.trophies.custom_cups_titles ?? {};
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
        if (p.age >= 30 && p.potential > p.overall) {
          p.potential =
            p.age >= 31
              ? p.overall
              : Math.max(p.overall, Math.round((p.overall + p.potential) / 2));
          p.market_value = marketValue(p.overall, p.potential, p.age, p.squad_role || 'Squad');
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
        if (p.market_value === undefined) {
          p.market_value = marketValue(p.overall, p.potential, p.age, p.squad_role || 'Squad');
          changed = true;
        }
        const wealthTier = getLeagueWealthTier(lgCode);
        if (p.weekly_wage === undefined) {
          p.weekly_wage = calculateWeeklyWage(p.overall, p.squad_role || 'Squad', p.age || 24, club.reputation || 3.5, wealthTier);
          changed = true;
        }
        if (p.release_clause === undefined) {
          p.release_clause = calculateReleaseClause(p.market_value, p.squad_role || 'Squad', p.overall, i + p.overall);
          changed = true;
        }
        if (!p.career_stats) {
          p.career_stats = blankCareerStats();
          changed = true;
        } else {
          p.career_stats.transfers = p.career_stats.transfers ?? [];
          p.career_stats.champions_cup_apps = p.career_stats.champions_cup_apps ?? 0;
          p.career_stats.champions_cup_wins = p.career_stats.champions_cup_wins ?? 0;
          p.career_stats.xg = p.career_stats.xg ?? 0.0;
          p.career_stats.ballon_dor_wins = p.career_stats.ballon_dor_wins ?? 0;
          p.career_stats.season_history = p.career_stats.season_history ?? [];
        }
        if (!p.season_stats) {
          p.season_stats = blankSeasonStats();
          changed = true;
        } else {
          const defSeason = blankSeasonStats();
          for (const bucketName of ['league', 'cup', 'champions'] as const) {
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
            if (k !== 'league' && k !== 'cup' && k !== 'champions') {
              if ((p.season_stats as unknown as Record<string, unknown>)[k] === undefined) {
                (p.season_stats as unknown as Record<string, unknown>)[k] = v;
                changed = true;
              }
            }
          }
        }
        if (changed) migratedCount++;
      }

      if (!club.finances) {
        club.finances = createInitialClubFinances(
          club.reputation || 3.5,
          club.stadium?.capacity || 35000,
          club.academy_rating ?? 0.65,
          players,
          lgCode
        );
        migratedCount++;
      } else {
        club.finances.weekly_wage_bill = calculateSquadWageBill(players);
        club.finances.league_wealth_tier = club.finances.league_wealth_tier ?? getLeagueWealthTier(lgCode);
        club.finances.season_revenue = club.finances.season_revenue || emptySeasonRevenue();
        club.finances.season_expenses = club.finances.season_expenses || emptySeasonExpenses();
        club.finances.financial_history = club.finances.financial_history || [];
        club.finances.consecutive_deficit_years = club.finances.consecutive_deficit_years ?? 0;
      }
    }
  }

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

  const defaultNations = createInitialNationsMap(state.meta?.year || 2026, rng);
  if (!state.nations || typeof state.nations !== 'object') {
    state.nations = defaultNations;
    migratedCount++;
  } else {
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

  return { state, migratedCount };
}

function sOrEmpty(b: CompetitionStats | undefined): CompetitionStats {
  return b && typeof b === 'object' ? b : blankCompetitionStats();
}
