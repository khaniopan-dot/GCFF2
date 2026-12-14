import {
  BACKUP_POSITION_MAP,
  FORMATIONS,
  LEAGUE_HOME_NAT,
  MANAGER_FIRST,
  MANAGER_LAST,
  MANAGER_STYLES,
  NATIONAL_TEAMS_32,
  NATIONAL_TEAM_BY_NAME,
  STYLE_FORMS,
  STYLE_MODS,
  computeDeterministicAdaptability,
  deriveManagerTacticalDNA,
  getLeagueTier,
  getLeagueWealthTier,
  isAdjacentRoleEquivalent,
  isNaturalWingEquivalent,
  isRedundantClubTrainedRole,
  resolveFormationSlots,
} from './constants';
import {
  BOARD_CULTURE_LABELS,
  COACH_SPECIALTIES,
  DEFAULT_TECH_BASE_YEAR,
  MAX_COACHES_PER_CLUB,
  MAX_MEDICAL_STAFF_PER_CLUB,
  MEDICAL_ROLES,
  computeMatchdayDemandAndRevenue,
  ensureClubFacilitiesAndStaff,
  getBoardPriorityFacilities,
  getEffectiveFacilityLevel,
  getTechObsolescenceDrift,
  isFacilityAbandoned,
} from './facilities';
import { RNG } from './rng';
import { computePlayerOvrForecast } from '../utils/playerForecast';
import type {
  Club,
  ClubFacilities,
  ClubManager,
  FinancialStance,
  LeagueEntry,
  ManagerCareerStats,
  ManagerChangeEvent,
  ManagerFacilityPlanItem,
  ManagerPlayerAction,
  ManagerPlayerPlan,
  ManagerRetirementReason,
  ManagerSeasonBlueprint,
  ManagerStaffingPlan,
  Player,
  PoolManager,
  RetiredManager,
  StandingRow,
  StateFile,
} from '../types/gcff';

function clampInt(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, Math.round(v)));
}

function deterministicHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 4242;
}

export function blankManagerCareerStats(): ManagerCareerStats {
  return {
    seasons: 0,
    matches: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    league_titles: 0,
    tier2_titles: 0,
    champions_cups: 0,
    second_champions_cups: 0,
    cwc_titles: 0,
    manager_of_season_awards: 0,
    promotions: 0,
    relegations: 0,
    times_sacked: 0,
    clubs_managed: [],
  };
}

export function pickManagerNationality(rng: RNG, lgCode?: string): string {
  const homeNat = lgCode ? LEAGUE_HOME_NAT[lgCode] : undefined;
  if (homeNat && NATIONAL_TEAM_BY_NAME[homeNat] && rng.random() < 0.56) {
    return homeNat;
  }
  return rng.choice(NATIONAL_TEAMS_32).name;
}

export function pickUniqueManagerName(
  rng: RNG,
  nationality: string,
  usedNames: Set<string>
): string {
  const spec = NATIONAL_TEAM_BY_NAME[nationality];
  for (let i = 0; i < 60; i++) {
    const useNat = spec && rng.random() < 0.55;
    const fn = useNat ? rng.choice(spec.firstNames) : rng.choice(MANAGER_FIRST);
    const ln = useNat ? rng.choice(spec.lastNames) : rng.choice(MANAGER_LAST);
    const full = `${fn} ${ln}`;
    if (!usedNames.has(full)) {
      usedNames.add(full);
      return full;
    }
  }
  for (let i = 0; i < 50; i++) {
    const useNat = spec && rng.random() < 0.6;
    const fn = useNat ? rng.choice(spec.firstNames) : rng.choice(MANAGER_FIRST);
    const ln1 = useNat ? rng.choice(spec.lastNames) : rng.choice(MANAGER_LAST);
    const ln2 = useNat ? rng.choice(spec.lastNames) : rng.choice(MANAGER_LAST);
    const full = ln1 !== ln2 ? `${fn} ${ln1}-${ln2}` : `${fn} ${rng.choice(MANAGER_FIRST)} ${ln1}`;
    if (!usedNames.has(full)) {
      usedNames.add(full);
      return full;
    }
  }
  const fallback = `${rng.choice(MANAGER_FIRST)} ${rng.choice(MANAGER_LAST)}-${rng.choice(MANAGER_LAST)}`;
  usedNames.add(fallback);
  return fallback;
}

export function calculateManagerWeeklyWageK(
  rating: number,
  reputation: number,
  wealthTier: number,
  isTier2: boolean
): number {
  const skillFactor = Math.pow(Math.max(30, rating) / 48, 2.25);
  const repFactor = 0.72 + Math.max(0, reputation - 1.5) * 0.28;
  const wealthScale = isTier2
    ? Math.max(0.32, Math.min(0.75, wealthTier))
    : Math.pow(Math.max(0.7, wealthTier), 0.85);
  const raw = (isTier2 ? 7 : 18) * skillFactor * repFactor * wealthScale;
  return clampInt(raw, isTier2 ? 4 : 15, isTier2 ? 42 : 240);
}

export function computeManagerRating(mgr: Partial<ClubManager>, fallbackRep = 3.3): number {
  if (typeof mgr.rating === 'number' && Number.isFinite(mgr.rating)) {
    return clampInt(mgr.rating, 32, 99);
  }
  const bonus = mgr.tactic_bonus || { att: 0, mid: 0, def: 0 };
  const bonusSum = (bonus.att || 0) + (bonus.mid || 0) + (bonus.def || 0);
  const adapt = mgr.adaptability ?? 10;
  const base = 52 + (fallbackRep - 2.0) * 11 + bonusSum * 1.65 + (adapt - 10) * 0.65;
  return clampInt(base, 36, 95);
}

export function createNewManager(
  rng: RNG,
  opts: {
    lgCode?: string;
    clubName?: string;
    clubRep?: number;
    isTier2?: boolean;
    season: number;
    ageRange?: [number, number];
    minRating?: number;
    maxRating?: number;
    usedNames: Set<string>;
    preferredStyle?: string;
    clubStyle?: string;
    clubFormation?: string;
  }
): PoolManager {
  const nat = pickManagerNationality(rng, opts.lgCode);
  const name = pickUniqueManagerName(rng, nat, opts.usedNames);
  const ageLo = opts.ageRange?.[0] ?? 35;
  const ageHi = opts.ageRange?.[1] ?? 63;
  const age = rng.randint(ageLo, ageHi);
  const repClub = opts.clubRep ?? (opts.isTier2 ? 2.4 : 3.6);
  const baseMean = opts.isTier2 ? 48 + Math.max(0, repClub - 1.5) * 10 : 62 + Math.max(0, repClub - 2.5) * 11.5;
  const rating = clampInt(
    rng.gauss(baseMean, 6.5),
    opts.minRating ?? (opts.isTier2 ? 38 : 54),
    opts.maxRating ?? (opts.isTier2 ? 74 : 94)
  );
  const mgrStyle = opts.preferredStyle ?? rng.choice(MANAGER_STYLES);
  const styleKeys = Object.keys(STYLE_MODS);
  const primaryStyle =
    opts.clubStyle && rng.random() < 0.4 ? opts.clubStyle : rng.choice(styleKeys);
  const form = opts.clubFormation || STYLE_FORMS[primaryStyle]?.in || '4-3-3';
  const tactical_dna = deriveManagerTacticalDNA(primaryStyle, form, mgrStyle);
  const adaptability = clampInt(rng.gauss(8 + (rating - 50) * 0.18, 2.8), 4, 20);
  const bonusScale = rating >= 82 ? [0, 4] : rating >= 70 ? [-1, 3] : [-2, 2];
  const tactic_bonus = {
    att: rng.randint(bonusScale[0], bonusScale[1]),
    mid: rng.randint(bonusScale[0], bonusScale[1]),
    def: rng.randint(bonusScale[0], bonusScale[1]),
  };
  const reputation = Math.round(Math.max(1.5, Math.min(5.0, 1.4 + (rating - 35) / 16.5)) * 100) / 100;
  const wealthTier = getLeagueWealthTier(opts.lgCode, { tier: opts.isTier2 ? 2 : 1 });
  const weekly_wage = calculateManagerWeeklyWageK(rating, reputation, wealthTier, Boolean(opts.isTier2));

  const id = `MGR_${opts.season}_${deterministicHash(`${name}_${opts.season}_${rng.randint(100, 99999)}`).toString(36)}`;
  const career = blankManagerCareerStats();
  if (opts.clubName && opts.lgCode) {
    career.clubs_managed.push({
      club: opts.clubName,
      league: opts.lgCode,
      from_year: opts.season,
    });
  }

  return {
    id,
    name,
    age,
    nationality: nat,
    preferred_style: mgrStyle,
    rating,
    reputation,
    weekly_wage,
    contract_years_remaining: rng.randint(2, 4),
    years_at_club: 0,
    tenure_start_year: opts.season,
    board_confidence: clampInt(68 + rng.randint(-6, 10), 50, 90),
    tactic_bonus,
    tactical_dna,
    adaptability,
    career_stats: career,
    last_club: opts.clubName,
    last_league: opts.lgCode,
  };
}

export function hydrateClubManager(
  club: Club,
  cname: string,
  lgCode: string,
  isTier2: boolean,
  season: number,
  usedNames: Set<string>,
  rng: RNG
): void {
  const wealthTier = getLeagueWealthTier(lgCode, { tier: isTier2 ? 2 : 1 });
  if (!club.manager) {
    const fresh = createNewManager(rng, {
      lgCode,
      clubName: cname,
      clubRep: club.reputation,
      isTier2,
      season,
      usedNames,
      clubStyle: club.playing_style,
      clubFormation: club.in_possession_formation,
    });
    club.manager = fresh;
    return;
  }

  const m = club.manager;
  if (m.name) usedNames.add(m.name);
  if (!m.id) {
    m.id = `MGR_${deterministicHash(`${cname}_${m.name}`).toString(36)}`;
  }
  if (!m.nationality) {
    m.nationality = pickManagerNationality(rng, lgCode);
  }
  if (!m.tactical_dna) {
    m.tactical_dna = deriveManagerTacticalDNA(
      club.playing_style || 'Balanced',
      club.in_possession_formation || '4-3-3',
      m.preferred_style
    );
  }
  if (m.adaptability === undefined || m.adaptability === null) {
    m.adaptability = computeDeterministicAdaptability(
      m.name || cname,
      club.reputation || 3.5,
      m.preferred_style
    );
  }
  if (m.rating === undefined || m.rating === null) {
    m.rating = computeManagerRating(m, club.reputation ?? (isTier2 ? 2.3 : 3.6));
  }
  if (m.reputation === undefined || m.reputation === null) {
    m.reputation = Math.round(Math.max(1.4, Math.min(5.0, (club.reputation ?? 3.5) * 0.96 + (m.rating - 65) * 0.02)) * 100) / 100;
  }
  if (m.weekly_wage === undefined || m.weekly_wage === null) {
    m.weekly_wage = calculateManagerWeeklyWageK(m.rating, m.reputation, wealthTier, isTier2);
  }
  if (m.contract_years_remaining === undefined || m.contract_years_remaining === null) {
    m.contract_years_remaining = rng.randint(1, 4);
  }
  if (m.years_at_club === undefined || m.years_at_club === null) {
    m.years_at_club = rng.randint(0, 3);
  }
  if (m.tenure_start_year === undefined || m.tenure_start_year === null) {
    m.tenure_start_year = Math.max(1990, season - (m.years_at_club || 0));
  }
  if (m.board_confidence === undefined || m.board_confidence === null) {
    m.board_confidence = clampInt(68 + ((club.morale ?? 75) - 75) * 0.4, 42, 88);
  }
  if (!m.career_stats) {
    const prevSeasons = Math.max(0, Math.min(18, m.age - 36));
    const matchesPer = 30;
    const totM = prevSeasons * matchesPer;
    const winShare = Math.max(0.24, Math.min(0.68, 0.34 + ((m.rating ?? 65) - 55) * 0.008));
    const wins = Math.round(totM * winShare);
    const draws = Math.round(totM * 0.24);
    const losses = Math.max(0, totM - wins - draws);
    m.career_stats = {
      seasons: prevSeasons,
      matches: totM,
      wins,
      draws,
      losses,
      league_titles: (m.rating ?? 65) >= 82 && prevSeasons >= 5 ? rng.randint(0, 2) : 0,
      tier2_titles: 0,
      champions_cups: (m.rating ?? 65) >= 87 && prevSeasons >= 7 ? (rng.random() < 0.35 ? 1 : 0) : 0,
      second_champions_cups: 0,
      cwc_titles: 0,
      manager_of_season_awards: 0,
      promotions: 0,
      relegations: 0,
      times_sacked: 0,
      clubs_managed: [
        {
          club: cname,
          league: lgCode,
          from_year: m.tenure_start_year,
        },
      ],
    };
  }
}

export const TARGET_MANAGER_POOL_SIZE = 32;

export function ensureUniverseManagers(
  state: StateFile,
  season: number,
  rngInput?: RNG
): void {
  const rng = rngInput || new RNG(deterministicHash(`MGR_POOL_${season}`));
  const db = state.players || {};
  const usedNames = new Set<string>();

  for (const pm of state.manager_pool || []) usedNames.add(pm.name);
  for (const rm of state.retired_managers || []) usedNames.add(rm.name);
  for (const lg of Object.values(db)) {
    for (const c of Object.values(lg.clubs || {})) {
      if (c.manager?.name) usedNames.add(c.manager.name);
    }
  }

  for (const [lgCode, lg] of Object.entries(db)) {
    const isTier2 = getLeagueTier(lgCode, lg) === 2;
    for (const [cname, club] of Object.entries(lg.clubs || {})) {
      hydrateClubManager(club, cname, lgCode, isTier2, season, usedNames, rng);
    }
  }

  state.retired_managers = state.retired_managers || [];
  const pool = (state.manager_pool = state.manager_pool || []);

  // Replenish free-agent manager pool with diverse tiers & ages (young 34yo prodigies up to 70+ veterans)
  const lgCodes = Object.keys(db);
  while (pool.length < TARGET_MANAGER_POOL_SIZE) {
    const idx = pool.length;
    const sampleLg = lgCodes.length ? rng.choice(lgCodes) : 'EPL';
    const isTier2 = idx % 3 === 0;
    const isVeteran = idx % 6 === 5;
    const isEliteFree = idx % 8 === 0;
    const ageRange: [number, number] = isVeteran
      ? [61, 71]
      : idx % 3 === 1
      ? [34, 44]
      : [45, 60];
    const minRating = isEliteFree ? 78 : isTier2 ? 44 : 60;
    const maxRating = isEliteFree ? 91 : isTier2 ? 68 : 82;
    const pm = createNewManager(rng, {
      lgCode: sampleLg,
      clubRep: isEliteFree ? 4.4 : isTier2 ? 2.3 : 3.5,
      isTier2,
      season,
      ageRange,
      minRating,
      maxRating,
      usedNames,
    });
    pm.unemployed_since = season - rng.randint(0, 2);
    pm.availability_reason = isVeteran
      ? 'Veteran strategist awaiting right project'
      : isEliteFree
      ? 'High-profile free agent'
      : 'Available for immediate appointment';
    pm.tenure_start_year = undefined;
    pm.years_at_club = 0;
    pm.career_stats = blankManagerCareerStats();
    pm.career_stats.seasons = Math.max(0, Math.min(20, pm.age - 35));
    pm.career_stats.matches = pm.career_stats.seasons * 30;
    const wr = Math.max(0.28, Math.min(0.62, 0.36 + (pm.rating - 55) * 0.007));
    pm.career_stats.wins = Math.round(pm.career_stats.matches * wr);
    pm.career_stats.draws = Math.round(pm.career_stats.matches * 0.24);
    pm.career_stats.losses = Math.max(0, pm.career_stats.matches - pm.career_stats.wins - pm.career_stats.draws);
    pool.push(pm);
  }
}

const FACILITY_LABELS: Record<keyof ClubFacilities, string> = {
  academy: 'Youth Academy',
  scouting: 'Scouting Network',
  training_complex: 'Training Complex',
  medical_center: 'Medical Center',
  stadium_tier: 'Stadium Complex',
};

const PLAYER_ACTION_PRIORITY: Record<ManagerPlayerAction, 'Critical' | 'High' | 'Medium' | 'Low'> = {
  CORNERSTONE: 'Critical',
  EXTEND_URGENT: 'Critical',
  WONDERKID_FAST_TRACK: 'High',
  SUCCESSION_HEIR: 'High',
  KEY_STARTER: 'High',
  EXPIRING_CASHOUT: 'High',
  SELL_HIGH: 'Medium',
  POSITION_CONVERSION: 'Medium',
  TWILIGHT_MENTOR: 'Medium',
  ROTATION_BRIDGE: 'Low',
  SURPLUS_OFFLOAD: 'Low',
};

/**
 * Generates an advanced multi-year Manager & Board Strategic Blueprint:
 * - Per-player lifecycle directives (cornerstones, wonderkid fast-tracks, succession pairings,
 *   sell-high windows, expiring cash-ins, conversion targets, surplus exits, veteran mentors)
 * - Recruitment priorities tied to formation slots & aging starter cliffs
 * - Non-player plans: Facility roadmap (tech defense, restorations, stadium expansion),
 *   Coaching & Medical staffing gaps, and FFP Financial stance.
 */
export function buildAdvancedManagerBlueprint(
  club: Club,
  lgCode: string,
  leagueEntry: LeagueEntry | undefined,
  season: number,
  techBaseYear = DEFAULT_TECH_BASE_YEAR,
  opts?: {
    predictedPos?: number;
    actualPos?: number;
    totalClubs?: number;
  }
): ManagerSeasonBlueprint {
  const tier = getLeagueTier(lgCode, leagueEntry);
  const isTier2 = tier === 2;
  const wealthTier = getLeagueWealthTier(lgCode, leagueEntry);
  const roster = club.players || [];
  const totalClubs = opts?.totalClubs ?? Math.max(10, Object.keys(leagueEntry?.clubs || {}).length || 16);
  const expectedLeaguePos =
    opts?.predictedPos ??
    club.manager?.expected_league_pos ??
    clampInt(
      Math.round(totalClubs * (1 - Math.max(0, Math.min(1, ((club.reputation ?? 3) - 1.5) / 3.4)))),
      1,
      totalClubs
    );

  // Compute squad averages & formation depth
  const inSlots = resolveFormationSlots(club.in_possession_formation || '4-3-3');
  const slotNeedCount: Record<string, number> = {};
  for (const s of inSlots) {
    slotNeedCount[s] = (slotNeedCount[s] || 0) + 1;
  }

  const byPos: Record<string, Player[]> = {};
  for (const p of roster) {
    if (!byPos[p.position]) byPos[p.position] = [];
    byPos[p.position].push(p);
  }
  for (const list of Object.values(byPos)) {
    list.sort((a, b) => (b.overall ?? 0) - (a.overall ?? 0));
  }

  // Forecast all players once (fast deterministic computePlayerOvrForecast)
  const forecastMap = new Map<string, ReturnType<typeof computePlayerOvrForecast>>();
  for (const p of roster) {
    forecastMap.set(p.id || p.name, computePlayerOvrForecast(p, season, club, techBaseYear));
  }

  const avgTop11 =
    [...roster]
      .sort((a, b) => b.overall - a.overall)
      .slice(0, 11)
      .reduce((s, p) => s + p.overall, 0) / Math.max(1, Math.min(11, roster.length));

  // Detect succession pairs (Mentor age >= 29 + Heir age <= 22 in same/adjacent slot with pot >= starter.ovr - 3)
  const mentorToHeir = new Map<string, Player>();
  const heirToMentor = new Map<string, Player>();
  for (const [pos, list] of Object.entries(byPos)) {
    const agingLead = list.find((p) => p.age >= 29 && p.overall >= avgTop11 - 5);
    const youngHeir = list.find(
      (p) =>
        p !== agingLead &&
        p.age <= 22 &&
        (p.potential ?? p.overall) >= Math.max(isTier2 ? 70 : 79, agingLead ? agingLead.overall - 3 : 80)
    );
    if (agingLead && youngHeir) {
      mentorToHeir.set(agingLead.id || agingLead.name, youngHeir);
      heirToMentor.set(youngHeir.id || youngHeir.name, agingLead);
    }
  }

  // Thin formation slots that could benefit from positional conversion
  const thinSlots = Object.keys(slotNeedCount).filter((slot) => {
    if (slot === 'GK') return false;
    const cover = roster.filter(
      (p) =>
        isNaturalWingEquivalent(p.position, slot) ||
        isAdjacentRoleEquivalent(p.position, slot) ||
        isNaturalWingEquivalent(p.backup_position, slot) ||
        isNaturalWingEquivalent(p.club_trained_position, slot)
    );
    return cover.length < slotNeedCount[slot] * 1.4;
  });

  // Surplus positions (3+ players above need for 1-slot role, or 4+ for 2-slot role)
  const surplusPositions = new Set<string>();
  for (const [pos, list] of Object.entries(byPos)) {
    const req = slotNeedCount[pos] ?? 1;
    if (pos !== 'GK' && list.length >= req + 2 && list.length >= 3) {
      surplusPositions.add(pos);
    }
  }

  const fin = club.finances;
  const cash = fin?.balance ?? 15;
  const netPL = fin?.net_profit_loss ?? 0;
  const deficitYears = fin?.consecutive_deficit_years ?? 0;
  const wageRatio = fin && fin.wage_budget > 0 ? fin.weekly_wage_bill / fin.wage_budget : 0.78;
  const isFfpTight = deficitYears >= 1 || cash < (isTier2 ? 1.5 : 5.0) * wealthTier || wageRatio > 0.96;

  // Detect weak/thin starter positions so clubs can offload redundant high-OVR assets to fund upgrades
  const weakOrThinUnits = new Set<string>(thinSlots);
  for (const slot of inSlots) {
    const matching = roster
      .filter((p) => isNaturalWingEquivalent(p.position, slot))
      .sort((a, b) => b.overall - a.overall);
    const best = matching[0];
    if (!best || avgTop11 - best.overall >= 2.5) {
      weakOrThinUnits.add(slot);
    }
  }

  // Build per-player plans
  const playerPlans: ManagerPlayerPlan[] = [];
  for (const p of roster) {
    const key = p.id || p.name;
    const fc = forecastMap.get(key);
    const twoYrOvr = fc?.points[1]?.expected ?? p.overall;
    const threeYrOvr = fc?.points[2]?.expected ?? p.overall;
    const posList = byPos[p.position] || [p];
    const posRank = posList.indexOf(p) + 1;
    const slotReq = slotNeedCount[p.position] ?? 1;
    const isStarter = posRank <= Math.max(1, slotReq);
    const yrsLeft = p.contract_years_remaining ?? 2;
    const headroom = Math.max(0, (p.potential ?? p.overall) - p.overall);
    const heir = mentorToHeir.get(key);
    const mentor = heirToMentor.get(key);
    const avgR =
      p.season_stats && p.season_stats.rating_count > 0
        ? p.season_stats.rating_sum / p.season_stats.rating_count
        : 6.7;
    const mgrYouthBias = club.manager?.preferred_style === 'Youth-Focused' ? 1 : 0;

    let action: ManagerPlayerAction = 'ROTATION_BRIDGE';
    let targetMinutesPct = 45;
    let contractDirective: ManagerPlayerPlan['contractDirective'] = 'Monitor';
    let trainingFocus = 'Match Sharpness & Tactical Cohesion';
    let conversionTarget: string | undefined;
    let successionPair: ManagerPlayerPlan['successionPair'];
    const reasoning: string[] = [];

    const eligibleConversionTargets = thinSlots.filter((s) => !isRedundantClubTrainedRole(p, s));
    const plannedConversionTarget =
      !p.club_trained_position &&
      p.position !== 'GK' &&
      !isStarter &&
      surplusPositions.has(p.position) &&
      eligibleConversionTargets.length > 0 &&
      p.age <= 27
        ? eligibleConversionTargets.find(
            (s) => (BACKUP_POSITION_MAP[p.position] || []).includes(s) || isAdjacentRoleEquivalent(p.position, s)
          ) || eligibleConversionTargets[0]
        : undefined;

    const valM = (p.market_value || 0) / 1_000_000;
    const minSellValM = isTier2 ? 2.2 : 12;
    const isSurplusHighAsset =
      !isStarter &&
      !heir &&
      p.position !== 'GK' &&
      valM >= (isTier2 ? 3.5 : 18) &&
      (posRank >= slotReq + 2 || (weakOrThinUnits.size > 0 && !weakOrThinUnits.has(p.position) && p.overall >= avgTop11 - 5 && p.age >= 22));
    const isOverpaidUnneeded =
      !isStarter &&
      (p.weekly_wage ?? 0) >= (isTier2 ? 14 : 52) &&
      p.overall < avgTop11 - 4 &&
      valM >= minSellValM;

    if (p.transfer_listed) {
      action = 'EXPIRING_CASHOUT';
      targetMinutesPct = isStarter ? 55 : 22;
      contractDirective = 'Sell Before Expiry';
      trainingFocus = 'Showcase Value & Transfer Exit Readiness';
      reasoning.push(
        p.transfer_list_reason || `Listed for sale ($${valM.toFixed(1)}M) after declining long-term renewal.`,
        'Club prefers recouping a transfer fee rather than losing asset for free.'
      );
    } else if (
      (p.squad_role === 'Generational' ||
        (p.overall >= avgTop11 + 3 && p.age <= 29) ||
        (p.age <= 24 && (p.potential ?? p.overall) >= (isTier2 ? 78 : 89))) &&
      posRank <= slotReq
    ) {
      action = 'CORNERSTONE';
      targetMinutesPct = 90;
      contractDirective = yrsLeft <= 2 ? 'Lock Long-Term' : 'Monitor';
      trainingFocus = p.age <= 24 ? 'Peak Potential Acceleration' : 'Load Management & Peak Maintenance';
      reasoning.push(
        `Core franchise piece (${p.overall} OVR, projected ${threeYrOvr} OVR in 3 yrs).`,
        yrsLeft <= 2
          ? `Only ${yrsLeft}y left on deal — board/manager priority to lock long-term.`
          : 'Build tactical system around this profile.'
      );
    } else if (
      isStarter &&
      yrsLeft <= 1 &&
      !isFfpTight &&
      p.age <= 30 &&
      p.overall >= avgTop11 - 3
    ) {
      action = 'EXTEND_URGENT';
      targetMinutesPct = 82;
      contractDirective = 'Lock Long-Term';
      trainingFocus = 'Consistent Match Rhythm';
      reasoning.push(
        `First-XI ${p.position} entering final ${yrsLeft}y of contract (${avgR.toFixed(2)} avg rating).`,
        'Must renew before rival Bosman approaches.'
      );
    } else if (
      p.age <= 21 &&
      (p.potential ?? p.overall) >= (isTier2 ? 72 : 83) &&
      (headroom >= 5 || mgrYouthBias > 0)
    ) {
      action = mentor ? 'SUCCESSION_HEIR' : 'WONDERKID_FAST_TRACK';
      targetMinutesPct = isStarter ? 76 : 58;
      contractDirective = yrsLeft <= 2 ? 'Lock Long-Term' : 'Renew Fairly';
      trainingFocus = `High-Ceiling ${p.position} Drills (+${headroom} POT headroom)`;
      if (mentor) {
        successionPair = {
          role: 'Heir',
          counterpartName: mentor.name,
          counterpartOvr: mentor.overall,
          position: p.position,
        };
        reasoning.push(
          `Succession heir to ${mentor.name} (${mentor.age}yo, ${mentor.overall} OVR) — projected ${threeYrOvr} OVR in 3 yrs.`
        );
      } else {
        reasoning.push(
          `Fast-track U21 prospect (${p.overall} → ${p.potential} POT, projected ${twoYrOvr} OVR in 2 yrs).`
        );
      }
      reasoning.push('Target rotational starts & impact sub minutes to accelerate attribute curve.');
    } else if (heir && p.age >= 29) {
      action = 'TWILIGHT_MENTOR';
      targetMinutesPct = isStarter ? 68 : 40;
      contractDirective = yrsLeft <= 1 && p.age >= 32 ? 'Let Expire / Offload' : 'Renew Fairly';
      trainingFocus = 'Physical Preservation & Veteran Mentorship';
      successionPair = {
        role: 'Mentor',
        counterpartName: heir.name,
        counterpartOvr: heir.overall,
        position: p.position,
      };
      reasoning.push(
        `Managed phase-out: mentor ${heir.name} (${heir.age}yo, ${heir.potential} POT) while guarding against age-${p.age} decline (3yr proj ${threeYrOvr}).`
      );
    } else if (
      yrsLeft <= 1 &&
      ((isFfpTight && (p.weekly_wage ?? 20) >= (isTier2 ? 12 : 48)) ||
        (!isStarter && p.overall >= (isTier2 ? 64 : 74) && valM >= (isTier2 ? 2 : 12)))
    ) {
      action = 'EXPIRING_CASHOUT';
      targetMinutesPct = isStarter ? 62 : 28;
      contractDirective = 'Sell Before Expiry';
      trainingFocus = 'Showcase Value & Resale Readiness';
      reasoning.push(
        `Final ${yrsLeft}y of contract with ${isFfpTight ? 'FFP budget pressure' : 'strong depth behind them'}.`,
        'Cash in via transfer market before value drops to Bosman free.'
      );
    } else if (
      (isSurplusHighAsset || isOverpaidUnneeded) ||
      (p.age >= 27 &&
        p.age <= 30 &&
        !isStarter &&
        valM >= (isTier2 ? 3.5 : 18) &&
        (threeYrOvr <= p.overall - 2 || posRank >= slotReq + 2))
    ) {
      action = 'SELL_HIGH';
      targetMinutesPct = 32;
      contractDirective = 'Sell Before Expiry';
      trainingFocus = 'Keep Sharp for Window Valuation';
      const rebalanceSlot = [...weakOrThinUnits][0];
      reasoning.push(
        isSurplusHighAsset && rebalanceSlot
          ? `High-value ${p.position} (#${posRank} in unit, $${valM.toFixed(1)}M) unneeded behind starter; sell to fund ${rebalanceSlot} upgrade.`
          : `Peak market window ($${valM.toFixed(1)}M) with squad depth or wage savings prioritized.`
      );
    } else if (plannedConversionTarget) {
      action = 'POSITION_CONVERSION';
      conversionTarget = plannedConversionTarget;
      targetMinutesPct = 42;
      contractDirective = 'Monitor';
      trainingFocus = `Club-Trained Conversion → ${plannedConversionTarget}`;
      reasoning.push(
        `Squad congested at ${p.position} (#${posRank} in depth) while ${plannedConversionTarget} lacks cover.`,
        `Drilling tactical transition to ${plannedConversionTarget} to boost squad utility.`
      );
    } else if (isStarter) {
      action = 'KEY_STARTER';
      targetMinutesPct = 80;
      contractDirective = yrsLeft <= 1 ? 'Renew Fairly' : 'Monitor';
      trainingFocus = p.age <= 25 ? 'Attribute Peak Push' : 'Tactical Sharpness';
      reasoning.push(
        `First-choice ${p.position} (#${posRank} in depth, ${p.overall} OVR).`,
        'Protect condition during congested weeks to sustain league output.'
      );
    } else if (
      (posRank > slotReq + 1 && p.age >= 23 && headroom <= 2) ||
      (p.age >= 32 && !isStarter)
    ) {
      action = p.age >= 32 ? 'TWILIGHT_MENTOR' : 'SURPLUS_OFFLOAD';
      targetMinutesPct = p.age >= 32 ? 25 : 18;
      // Sell if club can get a fee; let contract expire if low-value fringe on final year
      contractDirective =
        valM >= minSellValM && yrsLeft >= 1 && p.age <= 30
          ? 'Sell Before Expiry'
          : 'Let Expire / Offload';
      trainingFocus = 'Maintain Bench Readiness';
      reasoning.push(
        p.age >= 32
          ? `Depth veteran (${p.age}yo) behind younger options; transition out smoothly.`
          : contractDirective === 'Sell Before Expiry'
          ? `Surplus depth (#${posRank} at ${p.position}); sell to free wages & raise funds.`
          : `Low-value fringe depth (#${posRank} at ${p.position}); let contract wind down.`
      );
    } else {
      action = 'ROTATION_BRIDGE';
      targetMinutesPct = 45;
      contractDirective = yrsLeft <= 1 && p.overall >= avgTop11 - 6 ? 'Renew Fairly' : 'Monitor';
      trainingFocus = headroom >= 3 ? 'Rotational Growth Minutes' : 'Tactical Cover & Sharpness';
      reasoning.push(
        `Reliable ${p.position} depth option (#${posRank} in unit, ${p.overall} OVR).`
      );
    }

    if (p.club_trained_position && !conversionTarget) {
      trainingFocus = `Maintain ${p.position} & ${p.club_trained_position} Hybrid Role`;
    }

    playerPlans.push({
      playerId: p.id || p.name,
      playerName: p.name,
      position: p.position,
      age: p.age,
      overall: p.overall,
      potential: p.potential,
      action,
      priority: PLAYER_ACTION_PRIORITY[action],
      targetMinutesPct,
      contractDirective,
      successionPair,
      trainingFocus,
      conversionTarget,
      reasoning,
    });
  }

  playerPlans.sort((a, b) => b.targetMinutesPct - a.targetMinutesPct || b.overall - a.overall);

  // Style-preferred recruitment focus positions (so clubs genuinely follow tactical identity)
  const clubStyle = club.playing_style || club.academy_focus || 'Balanced';
  const styleFocusPos = new Set<string>(
    clubStyle.includes('Wing')
      ? ['LW', 'RW', 'LB', 'RB']
      : clubStyle.includes('Tiki') || clubStyle.includes('Possession') || clubStyle.includes('Positional')
      ? ['CM', 'CAM', 'CDM']
      : clubStyle.includes('Catenaccio') || clubStyle.includes('Park') || clubStyle.includes('Low-Block')
      ? ['CB', 'CDM', 'GK']
      : clubStyle.includes('Counter')
      ? ['ST', 'LW', 'RW', 'CM']
      : ['CB', 'CM', 'ST']
  );

  // Recruitment priorities (positions needing OVR boost or facing aging cliff)
  const recruitmentPriorities: ManagerSeasonBlueprint['recruitmentPriorities'] = [];
  const checkedPos = new Set<string>();
  for (const slot of inSlots) {
    if (checkedPos.has(slot)) continue;
    checkedPos.add(slot);
    const matching = roster
      .filter((p) => isNaturalWingEquivalent(p.position, slot))
      .sort((a, b) => b.overall - a.overall);
    const best = matching[0];
    const bestTwoYr = best ? forecastMap.get(best.id || best.name)?.points[1]?.expected ?? best.overall : 0;
    const gap = avgTop11 - (best?.overall ?? 50);
    const agingNoHeir =
      best &&
      best.age >= 30 &&
      !matching.some((m) => m !== best && m.age <= 24 && (m.potential ?? m.overall) >= avgTop11 - 3);
    if (!best || gap >= 2.5 || matching.length < (slotNeedCount[slot] || 1) || agingNoHeir) {
      const urgency: 'Critical' | 'High' | 'Monitor' =
        !best || gap >= 4.5 ? 'Critical' : gap >= 2.0 || agingNoHeir ? 'High' : 'Monitor';
      recruitmentPriorities.push({
        position: slot,
        urgency,
        minOvrTarget: Math.round(avgTop11 - (isTier2 ? 1 : 0)),
        rationale: !best
          ? `No natural ${slot} in first-team squad.`
          : agingNoHeir
          ? `Starter ${best.name} (${best.age}yo, 2yr proj ${bestTwoYr}) lacks a long-term successor.`
          : `Unit lags squad top-11 average (${best.overall} vs ${avgTop11.toFixed(1)}).`,
      });
    }
  }
  recruitmentPriorities.sort((a, b) => {
    const rank = { Critical: 0, High: 1, Monitor: 2 };
    if (rank[a.urgency] !== rank[b.urgency]) return rank[a.urgency] - rank[b.urgency];
    return (styleFocusPos.has(b.position) ? 1 : 0) - (styleFocusPos.has(a.position) ? 1 : 0);
  });

  // Non-Player Plan 1: Financial Stance
  let financialStance: FinancialStance = 'BALANCED_GROWTH';
  let financialDirective = 'Maintain positive net cashflow while opportunistically upgrading starters.';
  if (isFfpTight) {
    financialStance = 'FFP_AUSTERITY';
    financialDirective = `Protect cash ($${cash.toFixed(1)}M balance, ${deficitYears} deficit yrs): trim high earners, sell expiring fringe players, avoid heavy facility capex.`;
  } else if (club.board?.culture === 'ACADEMY_FACTORY' || (club.facilities?.academy ?? 60) >= 82) {
    financialStance = 'ACADEMY_PIPELINE';
    financialDirective = 'Promote U21 academy graduates into rotational slots and monetize surplus peak assets.';
  } else if (cash > (isTier2 ? 6 : 28) * wealthTier && netPL > 0 && (club.board?.ambition ?? 5) >= 7) {
    financialStance = 'WARCHEST_PUSH';
    financialDirective = `Strong reserves ($${cash.toFixed(1)}M): authorize marquee signings in ${recruitmentPriorities[0]?.position || 'key'} slots and push tech upgrades.`;
  } else if (club.board?.culture === 'INFRASTRUCTURE_FIRST' || (club.facilities && club.facilities.training_complex < 75)) {
    financialStance = 'STRATEGIC_UPGRADE';
    financialDirective = 'Prioritize long-term infrastructure ROI and coaching quality ahead of speculative transfer fees.';
  }

  // Non-Player Plan 2: Facility Roadmap
  const drift = getTechObsolescenceDrift(season, techBaseYear);
  const priorityOrder = getBoardPriorityFacilities(club.board?.culture ?? 'BALANCED_AMBITION');
  const facilityRoadmap: ManagerFacilityPlanItem[] = [];
  const cap = club.stadium?.capacity || 28000;
  const matchdayProj = computeMatchdayDemandAndRevenue(
    club,
    undefined,
    opts?.actualPos ?? expectedLeaguePos,
    totalClubs,
    wealthTier,
    isTier2
  );

  for (const key of priorityOrder) {
    const abandoned = isFacilityAbandoned(club, key);
    const raw =
      club.facilities?.[key] ??
      (key === 'stadium_tier' ? 2 : Math.round((club.academy_rating ?? 0.65) * 100));
    const eff = getEffectiveFacilityLevel(club, key, season, techBaseYear);

    if (key === 'stadium_tier') {
      const targetTier = isTier2
        ? Math.min(4, Math.max(raw, Math.ceil((club.reputation ?? 2.3) * 1.1)))
        : Math.min(8, Math.max(raw, Math.round((club.reputation ?? 3.5) * 1.4)));
      const estCost = Math.round(((isTier2 ? 2.6 : 11.5) + raw * (isTier2 ? 1.6 : 5.4)) * wealthTier * 10) / 10;
      const highDemand = matchdayProj.fillRate >= 0.84 && raw < targetTier;
      const action: ManagerFacilityPlanItem['action'] = abandoned
        ? 'Restore Abandoned'
        : isFfpTight && raw > 2
        ? 'Scale Back'
        : highDemand
        ? 'Expand Capacity'
        : raw < targetTier
        ? 'Upgrade Next'
        : 'Hold & Maintain';
      facilityRoadmap.push({
        facility: key,
        label: FACILITY_LABELS[key],
        currentRaw: raw,
        currentEffective: eff,
        targetLevel: targetTier,
        priority: abandoned ? 'Critical' : highDemand ? 'High' : raw < targetTier ? 'Medium' : 'Maintenance',
        action,
        estimatedCostM: abandoned ? Math.round((isTier2 ? 0.75 : 2.4) * wealthTier * 10) / 10 : estCost,
        rationale: abandoned
          ? 'Safety-closed stands cost -35% matchday capacity — restore first when solvent.'
          : highDemand
          ? `${Math.round(matchdayProj.fillRate * 100)}% sellout rate on ${cap.toLocaleString()} seats justifies expansion.`
          : `Matchday fill rate ${Math.round(matchdayProj.fillRate * 100)}% aligns with Tier ${raw} stadium.`,
      });
    } else {
      const repFloor = isTier2
        ? Math.round(28 + (club.reputation - 1.6) * 12 + drift * 0.65)
        : Math.round(62 + (club.reputation - 2.6) * 11 + drift * 0.9);
      const cultureBoost =
        (club.board?.culture === 'ACADEMY_FACTORY' && key === 'academy') ||
        (club.board?.culture === 'SCOUTING_FIRST' && key === 'scouting') ||
        (club.board?.culture === 'INFRASTRUCTURE_FIRST' && key === 'training_complex')
          ? 12
          : 0;
      const targetLevel = Math.max(raw + (eff < repFloor ? 6 : 0), repFloor + cultureBoost);
      const over100 = raw >= 100 ? Math.pow(raw / 100, 1.45) : 1.0;
      const estCost =
        Math.round(
          ((isTier2 ? 1.1 : 4.2) + (raw / 100) * (isTier2 ? 1.8 : 7.5)) * over100 * wealthTier * 10
        ) / 10;

      const lagging = eff < repFloor - 4;
      const action: ManagerFacilityPlanItem['action'] = abandoned
        ? 'Restore Abandoned'
        : isFfpTight && raw > (isTier2 ? 32 : 58)
        ? 'Scale Back'
        : lagging
        ? 'Urgent Tech Defense'
        : raw < targetLevel
        ? 'Upgrade Next'
        : 'Hold & Maintain';

      facilityRoadmap.push({
        facility: key,
        label: FACILITY_LABELS[key],
        currentRaw: raw,
        currentEffective: eff,
        targetLevel,
        priority: abandoned
          ? 'Critical'
          : lagging
          ? 'High'
          : raw < targetLevel
          ? 'Medium'
          : 'Maintenance',
        action,
        estimatedCostM: abandoned ? Math.round((isTier2 ? 0.75 : 2.4) * wealthTier * 10) / 10 : estCost,
        rationale: abandoned
          ? 'Suspended upkeep yields 0× effect — prioritize restoration once liquidity recovers.'
          : lagging
          ? `Tech drift (-${drift.toFixed(1)}) pulled effective rating to ${eff.toFixed(0)} vs ${repFloor} peer benchmark.`
          : raw < targetLevel
          ? `Board culture (${BOARD_CULTURE_LABELS[club.board?.culture ?? 'BALANCED_AMBITION']}) targets ${targetLevel} raw.`
          : `Modernized above benchmark (Eff ${eff.toFixed(0)}) — sustain annual upkeep.`,
      });
    }
  }

  // Non-Player Plan 3: Staffing Plan
  const rep = club.reputation ?? (isTier2 ? 2.3 : 3.5);
  const desiredCoaches = isTier2
    ? clampInt(2 + (rep - 1.7) * 0.8, 2, 3)
    : clampInt(3 + (rep - 2.8) * 0.95 + ((club.board?.ambition ?? 5) >= 8 ? 0.5 : 0), 3, MAX_COACHES_PER_CLUB);
  const desiredMedics = isTier2
    ? clampInt(1.6 + (rep - 1.7) * 0.9, 1, 3)
    : clampInt(2.4 + (rep - 2.8) * 1.0, 2, MAX_MEDICAL_STAFF_PER_CLUB);

  const presentSpecs = new Set((club.coaches || []).flatMap((c) => c.specialties || []));
  const missingCoachSpecialties = COACH_SPECIALTIES.filter((sp) => !presentSpecs.has(sp));
  const presentMedRoles = new Set((club.medical_staff || []).map((m) => m.role));
  const missingMedicRoles = MEDICAL_ROLES.filter((r) => !presentMedRoles.has(r));

  const staffingPlan: ManagerStaffingPlan = {
    desiredCoaches,
    currentCoaches: (club.coaches || []).length,
    missingCoachSpecialties,
    desiredMedics,
    currentMedics: (club.medical_staff || []).length,
    missingMedicRoles: missingMedicRoles.slice(0, 3),
    notes:
      missingCoachSpecialties.length > 0
        ? `Target ${missingCoachSpecialties[0]} specialist to round out development staff (${(club.coaches || []).length}/${desiredCoaches} coaches).`
        : `Coaching coverage complete (${(club.coaches || []).length}/${desiredCoaches}); maintain medical depth (${(club.medical_staff || []).length}/${desiredMedics}).`,
  };

  // Overall Objective & Mandate
  let clubObjective = 'League Consolidation';
  if (isTier2) {
    clubObjective = expectedLeaguePos <= 3 ? 'Promotion Title Push' : expectedLeaguePos <= 7 ? 'Playoff / Promotion Contender' : 'Tier 2 Stability & Youth Growth';
  } else {
    clubObjective =
      expectedLeaguePos <= 2
        ? 'Title Challenge & Champions Cup Push'
        : expectedLeaguePos <= 5
        ? 'Continental Qualification & Cup Run'
        : expectedLeaguePos <= 11
        ? 'Top-Half Consolidation'
        : 'Top-Flight Survival & Asset Building';
  }

  const u21HighPot = roster.filter((p) => p.age <= 21 && (p.potential ?? p.overall) >= (isTier2 ? 72 : 83)).length;
  const academyDirective =
    u21HighPot >= 3
      ? `Golden youth crop (${u21HighPot} high-ceiling U21s) — carve out 40%+ cup/rotation minutes to unlock peak curves.`
      : (club.facilities?.academy ?? 60) >= 80
      ? 'Strong academy infrastructure — promote best U20 intakes and pair with veteran mentors.'
      : 'Use targeted scouting & loan-ready youth intakes while upgrading academy ceiling.';

  const tacticalMandate = `${club.manager?.tactical_dna?.mentality_tendency || 'Balanced'} ${club.playing_style} (${club.in_possession_formation} in poss / ${club.out_of_possession_formation} out poss) · Adaptability ${club.manager?.adaptability ?? 10}/20.`;

  return {
    season,
    horizonLabel: `${season}–${season + 2} Multi-Season Plan`,
    clubObjective,
    expectedLeaguePos,
    tacticalMandate,
    financialStance,
    financialDirective,
    recruitmentPriorities: recruitmentPriorities.slice(0, 4),
    academyDirective,
    facilityRoadmap,
    staffingPlan,
    playerPlans,
  };
}

export function buildAllClubBlueprints(
  state: StateFile,
  season: number,
  preSeasonPredictions?: Record<string, Record<string, number>>,
  techBaseYear = DEFAULT_TECH_BASE_YEAR,
  dirtyClubs?: Set<Club>
): void {
  const db = state.players || {};
  for (const [lgCode, lg] of Object.entries(db)) {
    const preds = preSeasonPredictions?.[lgCode] || {};
    const totalClubs = Object.keys(lg.clubs || {}).length || 16;
    for (const [cname, club] of Object.entries(lg.clubs || {})) {
      if (!club.manager) continue;
      const pred = preds[cname];
      if (pred) club.manager.expected_league_pos = pred;
      if (dirtyClubs && !dirtyClubs.has(club) && club.manager.season_plan) {
        if (pred) club.manager.season_plan.expectedLeaguePos = pred;
        continue;
      }
      club.manager.season_plan = buildAdvancedManagerBlueprint(
        club,
        lgCode,
        lg,
        season,
        techBaseYear,
        { predictedPos: pred, totalClubs }
      );
    }
  }
}

export interface ManagerLifecycleInput {
  standingsSummary: Record<string, { name: string; tier?: 1 | 2; table: StandingRow[] }>;
  preSeasonPredictions: Record<string, Record<string, number>>;
  championsRuns: Record<string, string>;
  secondChampionsRuns: Record<string, string>;
  cupRuns: Record<string, string>;
  promotedClubNames: Set<string>;
  relegatedClubNames: Set<string>;
  managerOfSeasonClub?: string | null;
  season: number;
  rng: RNG;
}

/**
 * End-of-season Manager Lifecycle:
 * - Updates career W/D/L, trophies, tenure & contracts
 * - Ages all active & pool managers and retires veterans (60s–76+)
 * - Evaluates board expectations & sacks underperforming managers (adding to pool)
 * - Hires best-fitting replacements from manager_pool (and handles rare poaching + pool replenishment)
 */
export function runEndOfSeasonManagerLifecycle(
  state: StateFile,
  input: ManagerLifecycleInput
): ManagerChangeEvent[] {
  const {
    standingsSummary,
    preSeasonPredictions,
    championsRuns,
    secondChampionsRuns,
    cupRuns,
    promotedClubNames,
    relegatedClubNames,
    managerOfSeasonClub,
    season,
    rng,
  } = input;

  const db = state.players || {};
  ensureUniverseManagers(state, season, rng);
  const pool = (state.manager_pool = state.manager_pool || []);
  const retiredMgrs = (state.retired_managers = state.retired_managers || []);
  const changes: ManagerChangeEvent[] = [];

  const usedNames = new Set<string>();
  for (const pm of pool) usedNames.add(pm.name);
  for (const rm of retiredMgrs) usedNames.add(rm.name);
  for (const lg of Object.values(db)) {
    for (const c of Object.values(lg.clubs || {})) {
      if (c.manager?.name) usedNames.add(c.manager.name);
    }
  }

  // 1. Update pool managers (age + retirement)
  const survivingPool: PoolManager[] = [];
  for (const pm of pool) {
    pm.age += 1;
    const retireProb =
      pm.age >= 75
        ? 1.0
        : pm.age >= 71
        ? 0.58
        : pm.age >= 67
        ? 0.34
        : pm.age >= 64
        ? 0.16
        : pm.age >= 61
        ? 0.05
        : 0;
    if (rng.random() < retireProb) {
      const reason: ManagerRetirementReason =
        pm.age >= 71
          ? 'VETERAN_LONGEVITY'
          : (pm.career_stats?.times_sacked || 0) >= 2 && pm.age < 67
          ? 'BURNOUT_AFTER_SACK'
          : 'NATURAL_AGE';
      retiredMgrs.push({
        id: pm.id,
        name: pm.name,
        nationality: pm.nationality,
        age_at_retirement: pm.age,
        retired_year: season,
        last_club: pm.last_club,
        last_league: pm.last_league,
        rating: pm.rating,
        reputation: pm.reputation,
        preferred_style: pm.preferred_style,
        tactical_dna: pm.tactical_dna,
        adaptability: pm.adaptability,
        retirement_reason: reason,
        career_stats: pm.career_stats || blankManagerCareerStats(),
      });
      changes.push({
        year: season,
        type: 'RETIRED',
        club: pm.last_club,
        league: pm.last_league,
        managerName: pm.name,
        managerAge: pm.age,
        managerRating: pm.rating,
        reason: `Free-agent manager retired at age ${pm.age} (${pm.rating} RTG).`,
      });
      continue;
    }
    survivingPool.push(pm);
  }
  state.manager_pool = survivingPool;

  // 2. Evaluate active club managers: record stats, aging, retirement, board sacking
  interface Vacancy {
    lgCode: string;
    cname: string;
    club: Club;
    isTier2: boolean;
    reason: 'RETIRED' | 'SACKED' | 'CONTRACT_EXPIRED';
  }
  const vacancies: Vacancy[] = [];

  for (const [lgCode, lg] of Object.entries(db)) {
    const isTier2 = getLeagueTier(lgCode, lg) === 2;
    const table = standingsSummary[lgCode]?.table || [];
    const totalClubs = Math.max(2, table.length);
    const rowByClub = new Map<string, StandingRow>();
    for (const r of table) rowByClub.set(r.club, r);
    const preds = preSeasonPredictions[lgCode] || {};

    for (const [cname, club] of Object.entries(lg.clubs || {})) {
      const mgr = club.manager;
      if (!mgr) continue;
      const row = rowByClub.get(cname);
      const actualPos = row?.pos ?? Math.ceil(totalClubs / 2);
      const expectedPos = mgr.expected_league_pos ?? preds[cname] ?? actualPos;
      const posDelta = expectedPos - actualPos; // + = overachieved, - = underachieved

      mgr.age += 1;
      mgr.years_at_club = (mgr.years_at_club || 0) + 1;
      mgr.contract_years_remaining = Math.max(0, (mgr.contract_years_remaining ?? 2) - 1);

      const cs = (mgr.career_stats = mgr.career_stats || blankManagerCareerStats());
      cs.seasons += 1;
      if (row) {
        cs.matches += row.P;
        cs.wins += row.W;
        cs.draws += row.D;
        cs.losses += row.L;
      }
      if (actualPos === 1) {
        if (isTier2) cs.tier2_titles += 1;
        else cs.league_titles += 1;
      }
      if (championsRuns[cname] === 'WINNER') cs.champions_cups += 1;
      if (secondChampionsRuns[cname] === 'WINNER') cs.second_champions_cups = (cs.second_champions_cups || 0) + 1;
      if (cupRuns[cname] === 'WINNER') cs.cwc_titles += 1;
      if (promotedClubNames.has(cname)) cs.promotions += 1;
      if (relegatedClubNames.has(cname)) cs.relegations += 1;
      if (managerOfSeasonClub === cname) cs.manager_of_season_awards += 1;

      // Dynamic manager rating & reputation drift from season results
      const wonMajor =
        actualPos === 1 || championsRuns[cname] === 'WINNER' || cupRuns[cname] === 'WINNER';
      const ratingShift =
        Math.max(-3, Math.min(3.5, posDelta * 0.45)) +
        (wonMajor ? 1.5 : 0) +
        (relegatedClubNames.has(cname) ? -2.2 : 0) -
        (mgr.age >= 68 ? 0.5 : 0);
      mgr.rating = clampInt((mgr.rating ?? 65) + ratingShift, 34, 98);
      mgr.reputation =
        Math.round(
          Math.max(
            1.3,
            Math.min(5.0, (mgr.reputation ?? 3.2) + ratingShift * 0.045 + (wonMajor ? 0.12 : 0))
          ) * 100
        ) / 100;

      // Board confidence evaluation
      const board = club.board;
      const ambition = board?.ambition ?? 5;
      const patience = board?.patience ?? 6;
      const expectedFinishPenalty = posDelta < 0 ? posDelta * (2.6 + ambition * 0.35) : posDelta * 2.4;
      const trophyLift =
        (actualPos === 1 ? 18 : 0) +
        (championsRuns[cname] === 'WINNER' ? 22 : championsRuns[cname] === 'RUNNER-UP' ? 10 : 0) +
        (promotedClubNames.has(cname) ? 18 : 0);
      const relPenalty = relegatedClubNames.has(cname) ? -26 : 0;
      const prevConf = mgr.board_confidence ?? 70;
      const newConf = clampInt(
        prevConf * 0.55 + (66 + expectedFinishPenalty + trophyLift + relPenalty) * 0.45,
        8,
        99
      );
      mgr.board_confidence = newConf;

      const closeCurrentSpell = (exitReason: string) => {
        const lastSpell = cs.clubs_managed[cs.clubs_managed.length - 1];
        if (lastSpell && lastSpell.club === cname && lastSpell.to_year === undefined) {
          lastSpell.to_year = season;
          lastSpell.exit_reason = exitReason;
        }
      };

      // A. Active Manager Retirement (especially 66–76+)
      const hasSuccess = wonMajor || posDelta >= 3;
      const activeRetireProb =
        mgr.age >= 76
          ? 1.0
          : mgr.age >= 73
          ? 0.68
          : mgr.age >= 70
          ? 0.4
          : mgr.age >= 66
          ? hasSuccess
            ? 0.14
            : 0.24
          : mgr.age >= 63
          ? 0.06
          : 0;

      if (rng.random() < activeRetireProb) {
        const reason: ManagerRetirementReason =
          wonMajor && mgr.age >= 65
            ? 'STEPPED_DOWN_ON_HIGH'
            : mgr.age >= 71
            ? 'VETERAN_LONGEVITY'
            : 'NATURAL_AGE';
        closeCurrentSpell(reason === 'STEPPED_DOWN_ON_HIGH' ? 'Retired on a high' : 'Retired');
        retiredMgrs.push({
          id: mgr.id || `MGR_${deterministicHash(mgr.name).toString(36)}`,
          name: mgr.name,
          nationality: mgr.nationality || 'England',
          age_at_retirement: mgr.age,
          retired_year: season,
          last_club: cname,
          last_league: lgCode,
          rating: mgr.rating ?? 70,
          reputation: mgr.reputation ?? 3.4,
          preferred_style: mgr.preferred_style,
          tactical_dna: mgr.tactical_dna,
          adaptability: mgr.adaptability,
          retirement_reason: reason,
          career_stats: cs,
        });
        changes.push({
          year: season,
          type: 'RETIRED',
          club: cname,
          league: lgCode,
          managerName: mgr.name,
          managerAge: mgr.age,
          managerRating: mgr.rating ?? 70,
          reason:
            reason === 'STEPPED_DOWN_ON_HIGH'
              ? `Stepped down on a high at age ${mgr.age} after ${mgr.years_at_club} yrs at ${cname}.`
              : `Retired from management at age ${mgr.age} (${mgr.years_at_club} yrs at ${cname}).`,
        });
        if (board) {
          board.recent_actions = [
            {
              year: season,
              category: 'STAFF_HIRE' as const,
              summary: `Manager ${mgr.name} (${mgr.age}yo) retired after ${mgr.years_at_club} seasons.`,
            },
            ...(board.recent_actions || []),
          ].slice(0, 400);
        }
        vacancies.push({ lgCode, cname, club, isTier2, reason: 'RETIRED' });
        continue;
      }

      // B. Board Expectation Check & Sacking
      const sackThreshold = 34 + (ambition - 5) * 2.2 - (patience - 5) * 1.8;
      const severeCollapse = posDelta <= -(isTier2 ? 5 : 4) && !wonMajor;
      const shouldSack =
        !wonMajor &&
        ((relegatedClubNames.has(cname) && rng.random() < 0.72 - patience * 0.04) ||
          (newConf <= sackThreshold && rng.random() < 0.68 - patience * 0.03) ||
          (severeCollapse && newConf < 48 && rng.random() < 0.52));

      if (shouldSack) {
        cs.times_sacked += 1;
        closeCurrentSpell(`Sacked (finished ${actualPos}, exp ${expectedPos})`);
        const reasonStr = relegatedClubNames.has(cname)
          ? `Dismissed following relegation (${actualPos}/${totalClubs}).`
          : `Dismissed by board after finishing ${actualPos} vs ${expectedPos} expectation (confidence ${newConf}/100).`;
        const poolEntry: PoolManager = {
          ...mgr,
          id: mgr.id || `MGR_${deterministicHash(mgr.name).toString(36)}`,
          nationality: mgr.nationality || 'England',
          rating: clampInt((mgr.rating ?? 65) - 2, 34, 96),
          reputation: Math.round(Math.max(1.3, (mgr.reputation ?? 3.2) - 0.18) * 100) / 100,
          weekly_wage: mgr.weekly_wage ?? 25,
          last_club: cname,
          last_league: lgCode,
          unemployed_since: season,
          availability_reason: `Dismissed by ${cname} (${season})`,
          season_plan: undefined,
        };
        state.manager_pool.push(poolEntry);
        changes.push({
          year: season,
          type: 'SACKED',
          club: cname,
          league: lgCode,
          managerName: mgr.name,
          managerAge: mgr.age,
          managerRating: mgr.rating ?? 65,
          reason: reasonStr,
        });
        if (board) {
          board.recent_actions = [
            {
              year: season,
              category: 'STAFF_FIRE' as const,
              summary: `Sacked manager ${mgr.name}: ${reasonStr}`,
            },
            ...(board.recent_actions || []),
          ].slice(0, 400);
        }
        vacancies.push({ lgCode, cname, club, isTier2, reason: 'SACKED' });
        continue;
      }

      // C. Contract expiry renewal vs mutual departure
      if ((mgr.contract_years_remaining ?? 0) <= 0) {
        if (newConf >= 46) {
          const wealthTier = getLeagueWealthTier(lgCode, lg);
          mgr.contract_years_remaining = rng.randint(2, 4);
          mgr.weekly_wage = calculateManagerWeeklyWageK(
            mgr.rating ?? 68,
            mgr.reputation ?? 3.4,
            wealthTier,
            isTier2
          );
        } else {
          closeCurrentSpell('Contract expired');
          state.manager_pool.push({
            ...mgr,
            id: mgr.id || `MGR_${deterministicHash(mgr.name).toString(36)}`,
            nationality: mgr.nationality || 'England',
            rating: mgr.rating ?? 64,
            reputation: mgr.reputation ?? 3.1,
            weekly_wage: mgr.weekly_wage ?? 22,
            last_club: cname,
            last_league: lgCode,
            unemployed_since: season,
            availability_reason: `Departed ${cname} at end of contract (${season})`,
            season_plan: undefined,
          });
          vacancies.push({ lgCode, cname, club, isTier2, reason: 'CONTRACT_EXPIRED' });
        }
      }
    }
  }

  // 3. Fill all vacant managerial seats from manager_pool (ranked by fit, rep & affordability)
  vacancies.sort((a, b) => (b.club.reputation ?? 3) - (a.club.reputation ?? 3));
  for (const vac of vacancies) {
    const { lgCode, cname, club, isTier2 } = vac;
    const wealthTier = getLeagueWealthTier(lgCode, db[lgCode]);
    const homeNat = LEAGUE_HOME_NAT[lgCode];
    const targetRating = isTier2
      ? 42 + Math.max(0, (club.reputation ?? 2.3) - 1.5) * 14
      : 58 + Math.max(0, (club.reputation ?? 3.5) - 2.4) * 13;
    const maxWageBudgetK = isTier2 ? 42 : Math.max(45, (club.finances?.wage_budget ?? 800) * 0.14);

    // Filter out managers who just got sacked from this exact club this season
    const eligible = state.manager_pool.filter(
      (pm) => !(pm.last_club === cname && pm.unemployed_since === season)
    );

    let chosenIdx = -1;
    let bestFit = -Infinity;
    for (let i = 0; i < eligible.length; i++) {
      const pm = eligible[i];
      if (isTier2 && pm.rating >= 79) continue; // Top-tier managers avoid 2nd division unless desperate
      const wageCost = calculateManagerWeeklyWageK(pm.rating, pm.reputation, wealthTier, isTier2);
      if (wageCost > maxWageBudgetK * 1.25) continue;
      const ratingFit = -Math.abs(pm.rating - targetRating) * 1.3 + pm.rating * 0.45;
      const natBonus = homeNat && pm.nationality === homeNat ? 5.5 : 0;
      const styleBonus = pm.tactical_dna?.primary_style === club.playing_style ? 6.0 : 0;
      const recencyPenalty = pm.unemployed_since === season ? -4.0 : 0; // Give non-just-sacked coaches priority
      const ageFit = pm.age >= 69 ? -5 : pm.age <= 52 ? 3 : 0;
      const score = ratingFit + natBonus + styleBonus + recencyPenalty + ageFit + rng.uniform(-3, 3);
      if (score > bestFit) {
        bestFit = score;
        chosenIdx = state.manager_pool.indexOf(pm);
      }
    }

    let appointed: PoolManager;
    if (chosenIdx !== -1) {
      appointed = state.manager_pool.splice(chosenIdx, 1)[0];
    } else {
      appointed = createNewManager(rng, {
        lgCode,
        clubName: cname,
        clubRep: club.reputation,
        isTier2,
        season,
        ageRange: [34, 52],
        usedNames,
        clubStyle: club.playing_style,
        clubFormation: club.in_possession_formation,
      });
    }

    const newWage = calculateManagerWeeklyWageK(
      appointed.rating,
      appointed.reputation,
      wealthTier,
      isTier2
    );
    const career = (appointed.career_stats = appointed.career_stats || blankManagerCareerStats());
    career.clubs_managed.push({
      club: cname,
      league: lgCode,
      from_year: season + 1,
    });

    club.manager = {
      id: appointed.id,
      name: appointed.name,
      age: appointed.age,
      nationality: appointed.nationality,
      preferred_style: appointed.preferred_style,
      rating: appointed.rating,
      reputation: appointed.reputation,
      weekly_wage: newWage,
      contract_years_remaining: rng.randint(2, 4),
      years_at_club: 0,
      tenure_start_year: season + 1,
      board_confidence: 74,
      expected_league_pos: club.manager?.expected_league_pos,
      tactic_bonus: appointed.tactic_bonus,
      tactical_dna: appointed.tactical_dna,
      adaptability: appointed.adaptability,
      career_stats: career,
    };

    // High-reputation managers occasionally bring their preferred tactical shape/style to the new club
    if (appointed.tactical_dna && (appointed.rating >= 74 || rng.random() < 0.45)) {
      const targetStyle = appointed.tactical_dna.primary_style;
      if (STYLE_MODS[targetStyle]) {
        club.playing_style = targetStyle;
        const sf = STYLE_FORMS[targetStyle];
        const prefForm = appointed.tactical_dna.preferred_formation;
        club.in_possession_formation = FORMATIONS[prefForm] ? prefForm : sf?.in || club.in_possession_formation;
        if (sf?.out) club.out_of_possession_formation = sf.out;
      }
    }

    if (club.board) {
      club.board.recent_actions = [
        {
          year: season,
          category: 'STAFF_HIRE' as const,
          summary: `Appointed manager ${appointed.name} (${appointed.age}yo, ${appointed.rating} RTG, $${newWage}K/wk).`,
        },
        ...(club.board.recent_actions || []),
      ].slice(0, 400);
    }

    changes.push({
      year: season,
      type: 'HIRED',
      club: cname,
      league: lgCode,
      managerName: appointed.name,
      managerAge: appointed.age,
      managerRating: appointed.rating,
      reason: `Appointed by ${cname} on $${newWage}K/wk deal (${appointed.tactical_dna?.primary_style || appointed.preferred_style}).`,
    });
  }

  // 4. Keep pool curated & replenished around TARGET_MANAGER_POOL_SIZE
  if (state.manager_pool.length > 44) {
    state.manager_pool.sort((a, b) => b.rating - a.rating || a.age - b.age);
    state.manager_pool = state.manager_pool.slice(0, 40);
  }
  ensureUniverseManagers(state, season, rng);

  return changes;
}
