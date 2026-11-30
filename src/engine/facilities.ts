import {
  FIRST_NAMES,
  LAST_NAMES,
  LEAGUE_HOME_NAT,
  NATIONAL_TEAM_BY_NAME,
  NATIONAL_TEAMS_32,
  STYLE_MODS,
  getLeagueWealthTier,
} from './constants';
import { RNG } from './rng';
import type {
  BoardActionLog,
  BoardCulture,
  Club,
  ClubBoard,
  ClubCoach,
  ClubFacilities,
  ClubMedicalStaff,
  CoachSpecialty,
  LeagueEntry,
  MedicalRole,
  Player,
  StateFile,
} from '../types/gcff';

export const MAX_COACHES_PER_CLUB = 5;
export const MAX_MEDICAL_STAFF_PER_CLUB = 5;

export const BOARD_CULTURE_LABELS: Record<BoardCulture, string> = {
  SCOUTING_FIRST: 'Scouting-First Pipeline',
  ACADEMY_FACTORY: 'Academy Factory',
  INFRASTRUCTURE_FIRST: 'Infrastructure & Stadium First',
  GALACTICO_SPENDERS: 'Galáctico Spenders',
  BALANCED_AMBITION: 'Balanced Ambition',
};

export const BOARD_CULTURES: BoardCulture[] = [
  'SCOUTING_FIRST',
  'ACADEMY_FACTORY',
  'INFRASTRUCTURE_FIRST',
  'GALACTICO_SPENDERS',
  'BALANCED_AMBITION',
];

export const COACH_SPECIALTIES: CoachSpecialty[] = [
  'Defensive',
  'Attacking',
  'Midfield',
  'Mental',
];

export const MEDICAL_ROLES: MedicalRole[] = [
  'Head Physio',
  'Sports Scientist',
  'Rehab Specialist',
  'Trauma Doctor',
  'Conditioning Coach',
];

function clampNum(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, Math.round(v)));
}

function deterministicSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 1337;
}

function pickStaffNameAndNation(
  rng: RNG,
  lgCode?: string,
  used?: Set<string>
): [string, string] {
  const homeNat = lgCode ? LEAGUE_HOME_NAT[lgCode] : undefined;
  let nat = 'England';
  if (homeNat && NATIONAL_TEAM_BY_NAME[homeNat] && rng.random() < 0.58) {
    nat = homeNat;
  } else {
    const spec = rng.choice(NATIONAL_TEAMS_32);
    nat = spec.name;
  }
  const spec = NATIONAL_TEAM_BY_NAME[nat];
  for (let attempt = 0; attempt < 25; attempt++) {
    const fn = spec && rng.random() < 0.72 ? rng.choice(spec.firstNames) : rng.choice(FIRST_NAMES);
    const ln = spec && rng.random() < 0.72 ? rng.choice(spec.lastNames) : rng.choice(LAST_NAMES);
    const full = `${fn} ${ln}`;
    if (!used || !used.has(full)) {
      used?.add(full);
      return [full, nat];
    }
  }
  const fallback = `${rng.choice(FIRST_NAMES)} ${rng.choice(LAST_NAMES)}`;
  used?.add(fallback);
  return [fallback, nat];
}

export function stadiumTierFromCapacity(capacity: number, isTier2: boolean): number {
  if (isTier2) {
    if (capacity >= 21000) return 2;
    return 1;
  }
  if (capacity >= 62000) return 5;
  if (capacity >= 46000) return 4;
  if (capacity >= 32000) return 3;
  if (capacity >= 20000) return 2;
  return 1;
}

export function syncAcademyRating(club: Club): void {
  if (club.facilities) {
    const clamped = clampNum(club.facilities.academy, 0, 100);
    club.facilities.academy = clamped;
    club.academy_rating = Math.round(Math.max(0.2, Math.min(1.0, clamped / 100)) * 100) / 100;
  }
}

function chooseInitialCulture(club: Club, isTier2: boolean, rng: RNG): BoardCulture {
  const rep = club.reputation ?? (isTier2 ? 2.3 : 3.5);
  const style = club.playing_style || 'Balanced';
  const mgrStyle = club.manager?.preferred_style || 'Balanced';
  const weights: Array<[BoardCulture, number]> = [
    ['SCOUTING_FIRST', isTier2 ? 2.4 : rep < 4.1 ? 2.2 : 1.3],
    ['ACADEMY_FACTORY', mgrStyle === 'Youth-Focused' ? 3.0 : (club.academy_rating ?? 0.6) >= 0.7 ? 2.2 : 1.4],
    ['INFRASTRUCTURE_FIRST', (club.stadium?.capacity ?? 25000) < 34000 ? 1.8 : 1.1],
    ['GALACTICO_SPENDERS', !isTier2 && rep >= 4.4 ? 2.4 : !isTier2 && rep >= 3.8 ? 0.9 : 0.15],
    ['BALANCED_AMBITION', style === 'Balanced' ? 2.0 : 1.4],
  ];
  return rng.weightedChoice(
    weights.map((w) => w[0]),
    weights.map((w) => w[1])
  );
}

export function generateCoach(
  club: Club,
  lgCode: string | undefined,
  isTier2: boolean,
  rng: RNG,
  preferredSpecialty?: CoachSpecialty,
  usedNames?: Set<string>,
  idx = 1
): ClubCoach {
  const rep = club.reputation ?? (isTier2 ? 2.3 : 3.5);
  const wealthTier = getLeagueWealthTier(lgCode, { tier: isTier2 ? 2 : 1 });
  const [name, nationality] = pickStaffNameAndNation(rng, lgCode, usedNames);

  // Strictly lower baseline ratings in Tier 2 vs Tier 1
  const baseMean = isTier2
    ? 36 + Math.max(0, rep - 1.5) * 9
    : 56 + Math.max(0, rep - 2.6) * 14;
  const rating = clampNum(rng.gauss(baseMean, isTier2 ? 6.5 : 7.5), isTier2 ? 22 : 46, isTier2 ? 64 : 96);

  // Max 2 specialties per coach; most (~72%) have 1
  const primary: CoachSpecialty = preferredSpecialty ?? rng.choice(COACH_SPECIALTIES);
  const specialties: CoachSpecialty[] = [primary];
  if (rng.random() < (rating >= 75 ? 0.34 : 0.22)) {
    const others = COACH_SPECIALTIES.filter((s) => s !== primary);
    specialties.push(rng.choice(others));
  }

  const styleKeys = Object.keys(STYLE_MODS);
  const tactical_affinity =
    rng.random() < 0.55 && club.playing_style ? club.playing_style : rng.choice(styleKeys);

  const staffTierScale =
    wealthTier < 0.85
      ? Math.pow(Math.max(0.32, wealthTier), 1.25) * 0.85
      : Math.pow(Math.max(0.4, wealthTier), 0.72);
  const wageRaw =
    (3.2 + Math.pow(Math.max(10, rating) / 22, 2.1) * (specialties.length === 2 ? 1.16 : 1.0)) *
    staffTierScale;
  const weekly_wage = Math.max(isTier2 ? 1 : 2, Math.round(wageRaw));

  return {
    id: `${club.id}_COACH_${Date.now().toString(36)}_${idx}_${rng.randint(100, 999)}`,
    name,
    age: rng.randint(33, 62),
    nationality,
    rating,
    specialties,
    weekly_wage,
    contract_years_remaining: rng.randint(1, 4),
    tactical_affinity,
    is_corrupt: rng.random() < 0.032,
    performance_score: clampNum(rating + rng.randint(-6, 8), 38, 96),
    years_at_club: 0,
    players_developed: 0,
  };
}

export function generateMedicalStaff(
  club: Club,
  lgCode: string | undefined,
  isTier2: boolean,
  rng: RNG,
  preferredRole?: MedicalRole,
  usedNames?: Set<string>,
  idx = 1
): ClubMedicalStaff {
  const rep = club.reputation ?? (isTier2 ? 2.3 : 3.5);
  const wealthTier = getLeagueWealthTier(lgCode, { tier: isTier2 ? 2 : 1 });
  const [name, nationality] = pickStaffNameAndNation(rng, lgCode, usedNames);

  const baseMean = isTier2
    ? 34 + Math.max(0, rep - 1.5) * 9
    : 55 + Math.max(0, rep - 2.6) * 14;
  const rating = clampNum(rng.gauss(baseMean, isTier2 ? 6.5 : 7.5), isTier2 ? 20 : 45, isTier2 ? 63 : 96);

  const role = preferredRole ?? rng.choice(MEDICAL_ROLES);
  const staffTierScale =
    wealthTier < 0.85
      ? Math.pow(Math.max(0.32, wealthTier), 1.25) * 0.85
      : Math.pow(Math.max(0.4, wealthTier), 0.72);
  const wageRaw = (2.6 + Math.pow(Math.max(10, rating) / 23, 2.0)) * staffTierScale;
  const weekly_wage = Math.max(isTier2 ? 1 : 2, Math.round(wageRaw));

  return {
    id: `${club.id}_MED_${Date.now().toString(36)}_${idx}_${rng.randint(100, 999)}`,
    name,
    age: rng.randint(30, 61),
    nationality,
    role,
    rating,
    weekly_wage,
    contract_years_remaining: rng.randint(1, 4),
    is_corrupt: rng.random() < 0.025,
    performance_score: clampNum(rating + rng.randint(-5, 8), 40, 96),
    years_at_club: 0,
    injuries_treated: 0,
  };
}

/**
 * Ensures every club has calibrated Facilities (strictly Tier 2 < Tier 1 baseline),
 * Coaching Staff (max 5), Medical Staff (max 5), and Smart Board profile.
 */
export function ensureClubFacilitiesAndStaff(
  club: Club,
  lgCode: string | undefined,
  leagueTier: 1 | 2,
  season: number,
  rngInput?: RNG
): boolean {
  const rng = rngInput || new RNG(deterministicSeed(`${club.id || club.stadium?.name || 'club'}_${season}`));
  const isTier2 = leagueTier === 2;
  const rep = club.reputation ?? (isTier2 ? 2.3 : 3.5);
  let changed = false;

  if (!club.board) {
    const culture = chooseInitialCulture(club, isTier2, rng);
    club.board = {
      culture,
      ambition: clampNum(isTier2 ? 3 + (rep - 1.6) * 2.2 : 4 + (rep - 2.5) * 2.3 + rng.randint(-1, 1), 1, 10),
      fiscal_prudence: clampNum(
        culture === 'GALACTICO_SPENDERS'
          ? rng.randint(2, 5)
          : culture === 'INFRASTRUCTURE_FIRST'
          ? rng.randint(6, 9)
          : rng.randint(4, 8),
        1,
        10
      ),
      patience: clampNum(rng.randint(4, 8), 2, 10),
      last_upgrade_year: season - rng.randint(1, 3),
      recent_actions: [],
    };
    changed = true;
  }

  const culture = club.board.culture;

  if (!club.facilities) {
    // Strictly keep Tier 2 facilities lower than Tier 1 baselines
    const tierBase = isTier2
      ? 24 + Math.max(0, rep - 1.5) * 14
      : 56 + Math.max(0, rep - 2.6) * 14.5;
    const lo = isTier2 ? 20 : 52;
    const hi = isTier2 ? 50 : 96;

    const existingAcad =
      club.academy_rating !== undefined && club.academy_rating > 0
        ? clampNum(club.academy_rating * 100, lo, hi)
        : clampNum(
            tierBase + (culture === 'ACADEMY_FACTORY' ? 8 : 0) + rng.randint(-5, 5),
            lo,
            hi
          );

    const scouting = clampNum(
      tierBase + (culture === 'SCOUTING_FIRST' ? 9 : culture === 'ACADEMY_FACTORY' ? 2 : -1) + rng.randint(-6, 5),
      lo,
      hi
    );
    const training_complex = clampNum(
      tierBase + (culture === 'INFRASTRUCTURE_FIRST' ? 7 : culture === 'ACADEMY_FACTORY' ? 4 : 0) + rng.randint(-5, 5),
      lo,
      hi
    );
    const medical_center = clampNum(
      tierBase + (culture === 'INFRASTRUCTURE_FIRST' ? 6 : culture === 'GALACTICO_SPENDERS' ? 5 : 0) + rng.randint(-6, 5),
      lo,
      hi
    );

    club.facilities = {
      academy: existingAcad,
      scouting,
      training_complex,
      medical_center,
      stadium_tier: stadiumTierFromCapacity(club.stadium?.capacity || 28000, isTier2),
    };
    syncAcademyRating(club);
    changed = true;
  } else {
    // Enforce Tier 2 vs Tier 1 sanity if legacy missing fields
    club.facilities.academy = clampNum(club.facilities.academy ?? 55, 0, 100);
    club.facilities.scouting = clampNum(club.facilities.scouting ?? 55, 0, 100);
    club.facilities.training_complex = clampNum(club.facilities.training_complex ?? 55, 0, 100);
    club.facilities.medical_center = clampNum(club.facilities.medical_center ?? 55, 0, 100);
    club.facilities.stadium_tier = clampNum(
      club.facilities.stadium_tier ?? stadiumTierFromCapacity(club.stadium?.capacity || 28000, isTier2),
      1,
      5
    );
    syncAcademyRating(club);
  }

  const usedNames = new Set<string>();
  if (!club.coaches || club.coaches.length === 0) {
    const targetCoaches = isTier2
      ? clampNum(Math.round(2 + (rep - 1.8) * 1.1), 2, 3)
      : clampNum(Math.round(2.5 + (rep - 2.6) * 1.05), 3, MAX_COACHES_PER_CLUB);
    const coaches: ClubCoach[] = [];
    for (let i = 0; i < targetCoaches; i++) {
      const pref = COACH_SPECIALTIES[i % COACH_SPECIALTIES.length];
      coaches.push(generateCoach(club, lgCode, isTier2, rng, pref, usedNames, i + 1));
    }
    club.coaches = coaches;
    changed = true;
  } else if (club.coaches.length > MAX_COACHES_PER_CLUB) {
    club.coaches = club.coaches.slice(0, MAX_COACHES_PER_CLUB);
    changed = true;
  }

  if (!club.medical_staff || club.medical_staff.length === 0) {
    const targetMed = isTier2
      ? clampNum(Math.round(1.6 + (rep - 1.8) * 0.9), 1, 3)
      : clampNum(Math.round(2.2 + (rep - 2.6) * 1.1), 2, MAX_MEDICAL_STAFF_PER_CLUB);
    const medics: ClubMedicalStaff[] = [];
    for (let i = 0; i < targetMed; i++) {
      const role = MEDICAL_ROLES[i % MEDICAL_ROLES.length];
      medics.push(generateMedicalStaff(club, lgCode, isTier2, rng, role, usedNames, i + 1));
    }
    club.medical_staff = medics;
    changed = true;
  } else if (club.medical_staff.length > MAX_MEDICAL_STAFF_PER_CLUB) {
    club.medical_staff = club.medical_staff.slice(0, MAX_MEDICAL_STAFF_PER_CLUB);
    changed = true;
  }

  return changed;
}

export function coachMatchesPosition(specialty: CoachSpecialty, position?: string): boolean {
  if (specialty === 'Mental') return true;
  if (!position) return false;
  if (specialty === 'Defensive') {
    return ['GK', 'CB', 'LB', 'RB', 'LWB', 'RWB', 'CDM'].includes(position);
  }
  if (specialty === 'Attacking') {
    return ['ST', 'CF', 'LW', 'RW', 'CAM'].includes(position);
  }
  if (specialty === 'Midfield') {
    return ['CM', 'CDM', 'CAM', 'LM', 'RM'].includes(position);
  }
  return false;
}

export interface ClubDevelopmentProfile {
  academyRating: number; // 0-100
  trainingRating: number; // 0-100
  scoutingRating: number; // 0-100
  avgCoachRating: number; // 0-100
  matchedCoachRating: number; // 0-100
  coachMultiplier: number; // ~0.88..1.35
  academySpeedMult: number; // ~0.72..1.25
  trainingSpeedMult: number; // ~0.88..1.14
  clubPotentialCeiling: number; // max OVR achievable while staying at this club
  breakthroughPotChance: number; // chance a matched coach nudges young potential +1..+2
  declineMitigation: number; // 0..0.28 reduction in decline pace (Training + Mental coaches)
  matchedCoachNames: string[];
}

export function getClubDevelopmentProfile(club?: Club, position?: string): ClubDevelopmentProfile {
  const academyRating = club?.facilities?.academy ?? Math.round((club?.academy_rating ?? 0.65) * 100);
  const trainingRating = club?.facilities?.training_complex ?? academyRating;
  const scoutingRating = club?.facilities?.scouting ?? academyRating;
  const coaches = club?.coaches || [];

  const avgCoachRating = coaches.length
    ? coaches.reduce((s, c) => s + (c.rating || 50), 0) / coaches.length
    : academyRating * 0.9;

  const matchedCoaches = coaches.filter((c) =>
    (c.specialties || []).some((sp) => coachMatchesPosition(sp, position))
  );
  const matchedCoachRating = matchedCoaches.length
    ? Math.max(...matchedCoaches.map((c) => c.rating || 50)) * 0.65 +
      (matchedCoaches.reduce((s, c) => s + (c.rating || 50), 0) / matchedCoaches.length) * 0.35
    : avgCoachRating * 0.72;

  const mentalCoaches = coaches.filter((c) => (c.specialties || []).includes('Mental'));
  const mentalBonus = mentalCoaches.length
    ? Math.max(...mentalCoaches.map((c) => c.rating || 50)) / 100
    : 0.4;

  // Academy determines whether a player can even reach their full potential while at the club
  // At Academy >= 82 -> uncapped (99). Below 82 -> bottleneck unless upgraded or transferred.
  const facilitySupport = (trainingRating - 50) * 0.06 + (matchedCoachRating - 50) * 0.07;
  const rawClubCeiling =
    academyRating >= 82
      ? 99
      : 72 + (academyRating / 82) * 20 + Math.max(-2, facilitySupport);
  const clubPotentialCeiling = clampNum(rawClubCeiling, 68, 99);

  const academySpeedMult = 0.7 + (academyRating / 100) * 0.56;
  const trainingSpeedMult = 0.88 + (trainingRating / 100) * 0.25;
  const coachMultiplier =
    0.88 +
    (matchedCoachRating / 100) * 0.34 +
    Math.min(0.12, matchedCoaches.length * 0.045);

  // Positional coach breakthrough chance to raise potential slightly (+1..+2)
  const breakthroughPotChance =
    matchedCoaches.length > 0 && matchedCoachRating >= 62
      ? Math.min(0.16, ((matchedCoachRating - 56) / 100) * 0.28 + matchedCoaches.length * 0.015)
      : 0;

  const declineMitigation = Math.min(
    0.28,
    Math.max(0, (trainingRating - 45) / 360 + mentalBonus * 0.12)
  );

  return {
    academyRating,
    trainingRating,
    scoutingRating,
    avgCoachRating: Math.round(avgCoachRating),
    matchedCoachRating: Math.round(matchedCoachRating),
    coachMultiplier,
    academySpeedMult,
    trainingSpeedMult,
    clubPotentialCeiling,
    breakthroughPotChance,
    declineMitigation,
    matchedCoachNames: matchedCoaches.map((c) => c.name),
  };
}

export interface ClubMedicalProfile {
  medicalCenter: number;
  avgMedRating: number;
  headMedRating: number;
  staffCount: number;
  injuryRateMult: number; // ~0.62..1.24
  careerEndingMult: number; // ~0.55..1.25
  extraRecoveryChance: number; // 0..0.44 chance to heal +1 extra week each matchweek
}

export function getClubMedicalProfile(club?: Club): ClubMedicalProfile {
  const medicalCenter = club?.facilities?.medical_center ?? Math.round((club?.academy_rating ?? 0.65) * 100);
  const staff = club?.medical_staff || [];
  const staffCount = staff.length;
  const avgMedRating = staffCount
    ? staff.reduce((s, m) => s + (m.rating || 50), 0) / staffCount
    : Math.max(35, medicalCenter * 0.85);
  const headMedRating = staffCount
    ? Math.max(...staff.map((m) => m.rating || 50))
    : avgMedRating;

  const composite = medicalCenter * 0.48 + avgMedRating * 0.34 + headMedRating * 0.18;
  const staffCoverageBonus = Math.min(8, staffCount * 1.8);
  const effectiveMed = Math.max(15, Math.min(100, composite + staffCoverageBonus - 4));

  // Center around 65 -> 1.00x
  const injuryRateMult = Math.max(0.62, Math.min(1.26, 1.28 - (effectiveMed / 100) * 0.62));
  const careerEndingMult = Math.max(0.54, Math.min(1.25, 1.3 - (effectiveMed / 100) * 0.72));
  const extraRecoveryChance = Math.max(0.02, Math.min(0.45, (effectiveMed - 22) / 185));

  return {
    medicalCenter,
    avgMedRating: Math.round(avgMedRating),
    headMedRating: Math.round(headMedRating),
    staffCount,
    injuryRateMult,
    careerEndingMult,
    extraRecoveryChance,
  };
}

export interface MatchdayDemandResult {
  attendance: number;
  fillRate: number; // 0.32..0.99
  revenueM: number;
}

export function computeMatchdayDemandAndRevenue(
  homeClub: Club | undefined,
  awayClub: Club | undefined,
  homeLeaguePos: number,
  totalClubsInLeague: number,
  wealthTier: number,
  isTier2: boolean
): MatchdayDemandResult {
  const capacity = Math.max(6000, homeClub?.stadium?.capacity || 28000);
  const stadiumTier = homeClub?.facilities?.stadium_tier ?? stadiumTierFromCapacity(capacity, isTier2);
  const hRep = homeClub?.reputation ?? (isTier2 ? 2.3 : 3.5);
  const aRep = awayClub?.reputation ?? (isTier2 ? 2.3 : 3.5);
  const morale = homeClub?.morale ?? 75;

  // Attendance demand depends on reputation, opponent draw, morale, and league position
  const posRatio =
    totalClubsInLeague > 1 ? 1 - (Math.max(1, homeLeaguePos) - 1) / (totalClubsInLeague - 1) : 0.5;
  const repDemand = isTier2 ? 0.36 + Math.max(0, hRep - 1.5) * 0.19 : 0.44 + Math.max(0, hRep - 2.3) * 0.16;
  const awayDraw = Math.max(0, aRep - (isTier2 ? 2.0 : 3.2)) * 0.045;
  const formDraw = (posRatio - 0.5) * 0.14 + ((morale - 70) / 100) * 0.12;
  const fillRate = Math.max(0.32, Math.min(0.99, repDemand + awayDraw + formDraw));

  const attendance = Math.round(capacity * fillRate);
  const baseTicketDollars = isTier2
    ? 22 + stadiumTier * 4 + Math.max(0, hRep - 1.6) * 5
    : 38 + stadiumTier * 7 + Math.max(0, hRep - 2.5) * 8;
  const avgTicket = baseTicketDollars * Math.pow(Math.max(0.45, wealthTier), 0.72);
  const revenueM = Math.max(0.08, (attendance * avgTicket) / 1_000_000);

  return { attendance, fillRate, revenueM };
}

export function computeStaffWeeklyWageBillK(club?: Club): number {
  const coachWages = (club?.coaches || []).reduce((s, c) => s + (c.weekly_wage || 0), 0);
  const medWages = (club?.medical_staff || []).reduce((s, m) => s + (m.weekly_wage || 0), 0);
  return Math.round(coachWages + medWages);
}

export function computeFacilityUpkeepWeeklyM(
  club: Club,
  wealthTier: number,
  isTier2: boolean,
  weeks = 1
): { stadiumCostM: number; academyCostM: number; staffAdminCostM: number } {
  const rep = club.reputation ?? (isTier2 ? 2.3 : 3.5);
  const repAnchor = isTier2 ? 1.6 : 2.5;
  const cap = club.stadium?.capacity || 28000;
  const fac = club.facilities;
  const stadiumTier = fac?.stadium_tier ?? stadiumTierFromCapacity(cap, isTier2);
  const academy = fac?.academy ?? Math.round((club.academy_rating ?? 0.6) * 100);
  const scouting = fac?.scouting ?? academy;
  const training = fac?.training_complex ?? academy;
  const medCenter = fac?.medical_center ?? academy;

  // Tier 2 clubs run leaner non-player infrastructure proportional to Tier 2 revenue
  const tierOpsScale = isTier2 ? 0.52 : 1.0;

  // Stadium cost scales directly with stadium capacity & tier
  const capFactor = cap / 35000;
  const stadiumCostM =
    ((isTier2 ? 0.022 : 0.036) * capFactor + stadiumTier * (isTier2 ? 0.008 : 0.015)) *
    wealthTier *
    weeks *
    1.12 *
    tierOpsScale;

  const academyCostM =
    (0.022 + (academy / 100) * 0.115 + (training / 100) * 0.045) *
    wealthTier *
    weeks *
    1.1 *
    tierOpsScale;

  const staffWagesM = (computeStaffWeeklyWageBillK(club) * weeks) / 1000;
  const adminOverheadM =
    ((isTier2 ? 0.018 : 0.028) +
      Math.max(0, rep - repAnchor) * (isTier2 ? 0.018 : 0.025) +
      ((scouting + medCenter) / 200) * 0.04) *
    wealthTier *
    weeks *
    tierOpsScale;
  const staffAdminCostM = staffWagesM + adminOverheadM;

  return { stadiumCostM, academyCostM, staffAdminCostM };
}

export function computeFacilityReputationDelta(club: Club, isTier2: boolean): number {
  const fac = club.facilities;
  if (!fac) return 0;
  const stadScore = fac.stadium_tier * 20;
  const avgFac =
    (fac.academy * 0.25 +
      fac.scouting * 0.2 +
      fac.training_complex * 0.22 +
      fac.medical_center * 0.15 +
      stadScore * 0.18);
  const baseline = isTier2 ? 36 : 68;
  // Subtle annual reputation effect alongside league position & cups
  return Math.max(-0.025, Math.min(0.035, ((avgFac - baseline) / 100) * 0.07));
}

export function getBoardPriorityFacilities(culture: BoardCulture): Array<keyof ClubFacilities> {
  switch (culture) {
    case 'SCOUTING_FIRST':
      return ['scouting', 'academy', 'training_complex', 'medical_center', 'stadium_tier'];
    case 'ACADEMY_FACTORY':
      return ['academy', 'training_complex', 'scouting', 'medical_center', 'stadium_tier'];
    case 'INFRASTRUCTURE_FIRST':
      return ['stadium_tier', 'training_complex', 'medical_center', 'academy', 'scouting'];
    case 'GALACTICO_SPENDERS':
      return ['stadium_tier', 'medical_center', 'training_complex', 'scouting', 'academy'];
    case 'BALANCED_AMBITION':
    default:
      return ['training_complex', 'academy', 'scouting', 'medical_center', 'stadium_tier'];
  }
}

export interface AnnualGovernanceSummary {
  facilityUpgrades: Array<{
    club: string;
    league: string;
    facility: string;
    from: number;
    to: number;
    costM: number;
    culture: BoardCulture;
  }>;
  boardActions: Array<{
    club: string;
    league: string;
    category: BoardActionLog['category'];
    summary: string;
  }>;
}

const FACILITY_DISPLAY_NAME: Record<keyof ClubFacilities, string> = {
  academy: 'Youth Academy',
  scouting: 'Scouting Network',
  training_complex: 'Training Complex',
  medical_center: 'Medical Center',
  stadium_tier: 'Stadium Complex',
};

function pushBoardLog(
  club: Club,
  lgCode: string,
  cname: string,
  year: number,
  category: BoardActionLog['category'],
  summary: string,
  outActions: AnnualGovernanceSummary['boardActions']
) {
  if (!club.board) return;
  club.board.recent_actions = club.board.recent_actions || [];
  club.board.recent_actions.unshift({ year, category, summary });
  if (club.board.recent_actions.length > 12) {
    club.board.recent_actions = club.board.recent_actions.slice(0, 12);
  }
  outActions.push({ club: cname, league: lgCode, category, summary });
}

function determineCoachNeed(club: Club): CoachSpecialty {
  const counts: Record<CoachSpecialty, number> = {
    Defensive: 0,
    Attacking: 0,
    Midfield: 0,
    Mental: 0,
  };
  for (const c of club.coaches || []) {
    for (const sp of c.specialties || []) counts[sp] += 1;
  }
  // Weight slightly by club playing style & squad youth distribution
  const style = (club.playing_style || '').toLowerCase();
  if (style.includes('catenaccio') || style.includes('park') || style.includes('counter')) {
    counts.Defensive -= 0.4;
  } else if (style.includes('tiki') || style.includes('gegen')) {
    counts.Midfield -= 0.35;
  } else if (style.includes('wing') || style.includes('attack')) {
    counts.Attacking -= 0.4;
  }

  let best: CoachSpecialty = 'Mental';
  let bestScore = Infinity;
  for (const sp of COACH_SPECIALTIES) {
    if (counts[sp] < bestScore) {
      bestScore = counts[sp];
      best = sp;
    }
  }
  return best;
}

/**
 * Smart End-of-Season Board Governance:
 * - Ages/retires coaches & medics
 * - Fires corrupted or unbeneficial staff
 * - Hires replacements up to cap (max 5 coaches, max 5 medical staff) aligned to need & style
 * - Evaluates financial surplus / underdog windfall & recent upgrade cooldown -> invests in Culture priorities + bare minimums
 * - Handles player issues (morale / contract disputes / bloated fringe cuts)
 */
export function runAnnualBoardGovernance(
  state: StateFile,
  standingsSummary: Record<string, { name: string; tier?: 1 | 2; table: Array<{ club: string; pos: number }> }>,
  preSeasonPredictions: Record<string, Record<string, number>>,
  season: number,
  rng: RNG
): AnnualGovernanceSummary {
  const facilityUpgrades: AnnualGovernanceSummary['facilityUpgrades'] = [];
  const boardActions: AnnualGovernanceSummary['boardActions'] = [];
  const db: Record<string, LeagueEntry> = state.players || {};

  const usedStaffNames = new Set<string>();
  for (const lg of Object.values(db)) {
    for (const c of Object.values(lg.clubs || {})) {
      for (const co of c.coaches || []) usedStaffNames.add(co.name);
      for (const me of c.medical_staff || []) usedStaffNames.add(me.name);
    }
  }

  for (const [lgCode, lg] of Object.entries(db)) {
    const tier: 1 | 2 = lg.tier === 2 || lgCode.endsWith('2') ? 2 : 1;
    const isTier2 = tier === 2;
    const wealthTier = getLeagueWealthTier(lgCode, lg);
    const table = standingsSummary[lgCode]?.table || [];
    const posByClub = new Map<string, number>();
    table.forEach((r) => posByClub.set(r.club, r.pos));
    const preds = preSeasonPredictions[lgCode] || {};

    for (const [cname, club] of Object.entries(lg.clubs || {})) {
      ensureClubFacilitiesAndStaff(club, lgCode, tier, season, rng);
      const board = club.board!;
      const fac = club.facilities!;
      const fin = club.finances;
      const actualPos = posByClub.get(cname) ?? Math.ceil((table.length || 16) / 2);
      const predPos = preds[cname] ?? actualPos;
      const posDelta = predPos - actualPos; // positive = overachieved!
      const isUnderdogChamp = actualPos === 1 && posDelta >= 3;

      // 1. Age, contract tick, retirement & corruption checks for Coaches
      const keptCoaches: ClubCoach[] = [];
      for (const coach of club.coaches || []) {
        coach.age += 1;
        coach.years_at_club = (coach.years_at_club || 0) + 1;
        coach.contract_years_remaining = Math.max(0, (coach.contract_years_remaining || 1) - 1);

        // Occasional subtle corruption emergence or performance evaluation
        if (!coach.is_corrupt && rng.random() < 0.008) {
          coach.is_corrupt = true;
        }
        const styleBonus = coach.tactical_affinity === club.playing_style ? 6 : 0;
        const posEffect = Math.max(-10, Math.min(12, posDelta * 2.2));
        coach.performance_score = clampNum(
          coach.performance_score * 0.6 + (coach.rating + styleBonus + posEffect) * 0.4 + rng.randint(-4, 4),
          15,
          99
        );

        // Natural coach retirement (60+)
        const retireProb =
          coach.age >= 71 ? 1.0 : coach.age >= 66 ? 0.42 : coach.age >= 62 ? 0.16 : coach.age >= 59 ? 0.04 : 0;
        if (rng.random() < retireProb) {
          pushBoardLog(
            club,
            lgCode,
            cname,
            season,
            'STAFF_HIRE',
            `Coach ${coach.name} (${coach.specialties.join('/')}, ${coach.age}yo) retired after ${coach.years_at_club} yrs.`,
            boardActions
          );
          continue;
        }

        // Board oversight: fire corrupted or unbeneficial coach
        if (coach.is_corrupt && rng.random() < 0.88) {
          pushBoardLog(
            club,
            lgCode,
            cname,
            season,
            'STAFF_FIRE',
            `Board dismissed coach ${coach.name} due to integrity/corruption audit findings.`,
            boardActions
          );
          continue;
        }
        const minAcceptPerf = isTier2 ? 32 : 42 + Math.max(0, board.ambition - 5) * 2;
        if (
          coach.performance_score < minAcceptPerf &&
          (club.coaches?.length || 0) >= 2 &&
          rng.random() < (11 - board.patience) * 0.09
        ) {
          pushBoardLog(
            club,
            lgCode,
            cname,
            season,
            'STAFF_FIRE',
            `Board parted ways with ${coach.specialties.join('/')} coach ${coach.name} (perf ${coach.performance_score}/100).`,
            boardActions
          );
          continue;
        }

        // Renew expiring coach if valued
        if (coach.contract_years_remaining <= 0) {
          coach.contract_years_remaining = rng.randint(2, 4);
        }
        keptCoaches.push(coach);
      }
      club.coaches = keptCoaches;

      // 2. Age, retirement & corruption checks for Medical Staff
      const keptMedics: ClubMedicalStaff[] = [];
      for (const medic of club.medical_staff || []) {
        medic.age += 1;
        medic.years_at_club = (medic.years_at_club || 0) + 1;
        medic.contract_years_remaining = Math.max(0, (medic.contract_years_remaining || 1) - 1);

        if (!medic.is_corrupt && rng.random() < 0.006) {
          medic.is_corrupt = true;
        }
        medic.performance_score = clampNum(
          medic.performance_score * 0.65 + (medic.rating + rng.randint(-5, 6)) * 0.35,
          15,
          99
        );

        const retireProb =
          medic.age >= 70 ? 1.0 : medic.age >= 65 ? 0.38 : medic.age >= 61 ? 0.14 : 0;
        if (rng.random() < retireProb) {
          pushBoardLog(
            club,
            lgCode,
            cname,
            season,
            'STAFF_HIRE',
            `${medic.role} ${medic.name} (${medic.age}yo) retired.`,
            boardActions
          );
          continue;
        }

        if (medic.is_corrupt && rng.random() < 0.88) {
          pushBoardLog(
            club,
            lgCode,
            cname,
            season,
            'STAFF_FIRE',
            `Board terminated ${medic.role} ${medic.name} following medical malpractice/corruption review.`,
            boardActions
          );
          continue;
        }

        if (
          medic.performance_score < (isTier2 ? 30 : 40) &&
          (club.medical_staff?.length || 0) >= 2 &&
          rng.random() < (11 - board.patience) * 0.08
        ) {
          pushBoardLog(
            club,
            lgCode,
            cname,
            season,
            'STAFF_FIRE',
            `Board replaced underperforming ${medic.role} ${medic.name} (perf ${medic.performance_score}/100).`,
            boardActions
          );
          continue;
        }

        if (medic.contract_years_remaining <= 0) {
          medic.contract_years_remaining = rng.randint(2, 4);
        }
        keptMedics.push(medic);
      }
      club.medical_staff = keptMedics;

      // 3. Hire needed Coaches & Medical Staff (up to 5 each) based on Board need & budget
      const desiredCoaches = isTier2
        ? clampNum(Math.round(2 + (club.reputation - 1.7) * 0.8), 2, 3)
        : clampNum(Math.round(3 + (club.reputation - 2.8) * 0.95 + (board.ambition >= 8 ? 0.5 : 0)), 3, MAX_COACHES_PER_CLUB);
      const canAffordStaff =
        !fin || (fin.balance > (isTier2 ? 2.5 : 4.5) && (fin.consecutive_deficit_years || 0) === 0);

      while (club.coaches.length < Math.min(MAX_COACHES_PER_CLUB, desiredCoaches) && (club.coaches.length < 2 || canAffordStaff)) {
        const neededSpec = determineCoachNeed(club);
        const hired = generateCoach(club, lgCode, isTier2, rng, neededSpec, usedStaffNames, club.coaches.length + 1);
        club.coaches.push(hired);
        pushBoardLog(
          club,
          lgCode,
          cname,
          season,
          'STAFF_HIRE',
          `Hired ${hired.specialties.join('/')} coach ${hired.name} (OVR ${hired.rating}, $${hired.weekly_wage}K/wk).`,
          boardActions
        );
      }

      const desiredMedics = isTier2
        ? clampNum(Math.round(1.6 + (club.reputation - 1.7) * 0.9), 1, 3)
        : clampNum(Math.round(2.4 + (club.reputation - 2.8) * 1.0), 2, MAX_MEDICAL_STAFF_PER_CLUB);
      while (club.medical_staff.length < Math.min(MAX_MEDICAL_STAFF_PER_CLUB, desiredMedics) && (club.medical_staff.length < 1 || canAffordStaff)) {
        const missingRole =
          MEDICAL_ROLES.find((r) => !club.medical_staff!.some((m) => m.role === r)) || rng.choice(MEDICAL_ROLES);
        const hiredMed = generateMedicalStaff(
          club,
          lgCode,
          isTier2,
          rng,
          missingRole,
          usedStaffNames,
          club.medical_staff.length + 1
        );
        club.medical_staff.push(hiredMed);
        pushBoardLog(
          club,
          lgCode,
          cname,
          season,
          'STAFF_HIRE',
          `Appointed ${hiredMed.role} ${hiredMed.name} (OVR ${hiredMed.rating}, $${hiredMed.weekly_wage}K/wk).`,
          boardActions
        );
      }

      // 4. Smart Facility Upgrades & Bare-Minimum Floors
      const yearsSinceUpgrade = season - (board.last_upgrade_year ?? season - 2);
      const cash = fin?.balance ?? 15;
      const netProfit = fin?.net_profit_loss ?? 0;
      const reserveFloor = (isTier2 ? 2.5 : 8.5) * wealthTier;
      const spareCash = cash - reserveFloor;

      // Underdog/windfall triggers faster investment even if cooldown was recent
      const windfallTrigger =
        isUnderdogChamp ||
        (posDelta >= 4 && netProfit > 0) ||
        netProfit > (isTier2 ? 4.5 : 18) * wealthTier;
      const cooldownOk = yearsSinceUpgrade >= 2 || (windfallTrigger && yearsSinceUpgrade >= 1);

      if (cooldownOk && spareCash > (isTier2 ? 1.8 : 6.0) * wealthTier) {
        // Bare minimum floor across ALL facilities first (even outside board culture)
        const minFloor = isTier2
          ? clampNum(24 + (club.reputation - 1.6) * 10, 24, 48)
          : clampNum(54 + (club.reputation - 2.6) * 8, 54, 72);

        const nonStadiumKeys: Array<Exclude<keyof ClubFacilities, 'stadium_tier'>> = [
          'academy',
          'scouting',
          'training_complex',
          'medical_center',
        ];
        const laggingFloorKey = nonStadiumKeys
          .filter((k) => fac[k] < minFloor)
          .sort((a, b) => fac[a] - fac[b])[0];

        let targetFacility: keyof ClubFacilities | null = laggingFloorKey ?? null;
        if (!targetFacility) {
          const priority = getBoardPriorityFacilities(board.culture);
          for (const key of priority) {
            if (key === 'stadium_tier') {
              const capMax = isTier2 ? 32000 : 88000;
              const tierCap = isTier2 ? 3 : 5;
              if (fac.stadium_tier < tierCap && (club.stadium?.capacity || 0) < capMax) {
                targetFacility = 'stadium_tier';
                break;
              }
            } else {
              const facCap = isTier2 ? 68 : 98;
              if (fac[key] < facCap) {
                targetFacility = key;
                break;
              }
            }
          }
        }

        if (targetFacility) {
          if (targetFacility === 'stadium_tier') {
            const oldTier = fac.stadium_tier;
            const upgradeCost =
              Math.round(((isTier2 ? 2.6 : 11.5) + oldTier * (isTier2 ? 1.4 : 4.8)) * wealthTier * 10) / 10;
            if (spareCash >= upgradeCost && rng.random() < (windfallTrigger ? 0.85 : 0.52)) {
              fac.stadium_tier = Math.min(isTier2 ? 3 : 5, oldTier + 1);
              const seatAdd = isTier2 ? rng.randint(2500, 4500) : rng.randint(4500, 9000);
              club.stadium.capacity = Math.min(isTier2 ? 34000 : 90000, (club.stadium?.capacity || 28000) + seatAdd);
              if (fin) fin.balance = Math.round((fin.balance - upgradeCost) * 100) / 100;
              board.last_upgrade_year = season;
              facilityUpgrades.push({
                club: cname,
                league: lgCode,
                facility: 'Stadium Expansion',
                from: oldTier,
                to: fac.stadium_tier,
                costM: upgradeCost,
                culture: board.culture,
              });
              pushBoardLog(
                club,
                lgCode,
                cname,
                season,
                'FACILITY',
                `Expanded ${club.stadium.name} (+${seatAdd.toLocaleString()} seats → Tier ${fac.stadium_tier}) for $${upgradeCost}M.`,
                boardActions
              );
            }
          } else {
            const oldVal = fac[targetFacility];
            const gain = windfallTrigger ? rng.randint(5, 8) : rng.randint(3, 6);
            const maxCap = isTier2 ? 68 : 98;
            const newVal = Math.min(maxCap, oldVal + gain);
            const upgradeCost =
              Math.round(((isTier2 ? 1.1 : 4.2) + (oldVal / 100) * (isTier2 ? 1.8 : 7.5)) * wealthTier * 10) / 10;
            if (newVal > oldVal && spareCash >= upgradeCost && rng.random() < (windfallTrigger ? 0.88 : 0.62)) {
              fac[targetFacility] = newVal;
              if (targetFacility === 'academy') syncAcademyRating(club);
              if (fin) fin.balance = Math.round((fin.balance - upgradeCost) * 100) / 100;
              board.last_upgrade_year = season;
              facilityUpgrades.push({
                club: cname,
                league: lgCode,
                facility: FACILITY_DISPLAY_NAME[targetFacility],
                from: oldVal,
                to: newVal,
                costM: upgradeCost,
                culture: board.culture,
              });
              pushBoardLog(
                club,
                lgCode,
                cname,
                season,
                'FACILITY',
                `Upgraded ${FACILITY_DISPLAY_NAME[targetFacility]} (${oldVal} → ${newVal}/100) for $${upgradeCost}M.`,
                boardActions
              );
            }
          }
        }
      }

      // 5. Board handling of player morale / squad dressing-room issues
      if ((club.morale ?? 75) < 58) {
        const recovery = 4 + Math.min(5, Math.round(board.ambition * 0.45));
        club.morale = Math.round(Math.min(78, (club.morale ?? 75) + recovery) * 10) / 10;
        pushBoardLog(
          club,
          lgCode,
          cname,
          season,
          'PLAYER_ISSUE',
          `Board held dressing-room summit to stabilize squad morale (+${recovery} morale).`,
          boardActions
        );
      } else {
        // Resolve occasional unsettled unhappy star / wage anomaly
        const players = club.players || [];
        const unhappyExpiringStar = players.find(
          (p) =>
            ['Generational', 'Star', 'Important'].includes(p.squad_role) &&
            (p.contract_years_remaining ?? 3) <= 1 &&
            p.overall >= (isTier2 ? 73 : 83)
        );
        if (
          unhappyExpiringStar &&
          fin &&
          (fin.consecutive_deficit_years || 0) === 0 &&
          fin.balance > (isTier2 ? 2.5 : 6.0) &&
          fin.weekly_wage_bill < fin.wage_budget * 0.94 &&
          rng.random() < 0.28
        ) {
          const bump = Math.max(2, Math.round((unhappyExpiringStar.weekly_wage || (isTier2 ? 10 : 40)) * 0.1));
          if (fin.weekly_wage_bill + bump <= fin.wage_budget) {
            unhappyExpiringStar.weekly_wage = (unhappyExpiringStar.weekly_wage || (isTier2 ? 10 : 40)) + bump;
            unhappyExpiringStar.contract_years_remaining = Math.max(2, unhappyExpiringStar.contract_years_remaining);
            fin.weekly_wage_bill += bump;
            pushBoardLog(
              club,
              lgCode,
              cname,
              season,
              'PLAYER_ISSUE',
              `Board stepped in with +$${bump}K/wk extension for ${unhappyExpiringStar.name} to avert exit.`,
              boardActions
            );
          }
        }
      }
    }
  }

  return { facilityUpgrades, boardActions };
}
