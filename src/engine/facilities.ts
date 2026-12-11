import {
  BACKUP_POSITION_MAP,
  FIRST_NAMES,
  LAST_NAMES,
  LEAGUE_HOME_NAT,
  NATIONAL_TEAM_BY_NAME,
  NATIONAL_TEAMS_32,
  STYLE_MODS,
  getLeagueWealthTier,
  isAdjacentRoleEquivalent,
  isNaturalWingEquivalent,
  isRedundantClubTrainedRole,
  resolveFormationSlots,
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
  StateFile,
} from '../types/gcff';

export const MAX_COACHES_PER_CLUB = 5;
export const MAX_MEDICAL_STAFF_PER_CLUB = 5;
export const DEFAULT_TECH_BASE_YEAR = 2026;
export const ANNUAL_TECH_OBSOLESCENCE_DRIFT = 0.65;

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

export const COACH_ATTRIBUTE_FOCUS: Record<CoachSpecialty, string[]> = {
  Defensive: ['Tackling', 'Positioning', 'Heading', 'Reflexes'],
  Attacking: ['Finishing', 'Off_the_Ball', 'Dribbling', 'Longshots'],
  Midfield: ['Passing', 'Vision', 'Workrate', 'Tempo'],
  Mental: ['Composure', 'Positioning', 'Workrate', 'Off_the_Ball'],
};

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

function clampMin(v: number, lo = 0): number {
  return Math.max(lo, Math.round(v));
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

export function getTechObsolescenceDrift(season = DEFAULT_TECH_BASE_YEAR, baseYear = DEFAULT_TECH_BASE_YEAR): number {
  const elapsed = Math.max(0, season - baseYear);
  return Math.round(elapsed * ANNUAL_TECH_OBSOLESCENCE_DRIFT * 10) / 10;
}

export function isFacilityAbandoned(club: Club | undefined, key: keyof ClubFacilities): boolean {
  return Boolean(club?.abandoned_facilities?.[key]);
}

export function getEffectiveFacilityLevel(
  club: Club | undefined,
  key: keyof ClubFacilities,
  season = DEFAULT_TECH_BASE_YEAR,
  baseYear = DEFAULT_TECH_BASE_YEAR
): number {
  if (!club) return key === 'stadium_tier' ? 2 : 55;
  if (isFacilityAbandoned(club, key)) return 0;
  const raw =
    club.facilities?.[key] ??
    (key === 'stadium_tier'
      ? stadiumTierFromCapacity(club.stadium?.capacity || 28000, false)
      : Math.round((club.academy_rating ?? 0.65) * 100));
  if (key === 'stadium_tier') {
    const driftTier = Math.floor(Math.max(0, season - baseYear) / 10) * 0.35;
    return Math.max(1, raw - driftTier);
  }
  const drift = getTechObsolescenceDrift(season, baseYear);
  return Math.max(0, Math.round((raw - drift) * 10) / 10);
}

export function stadiumTierFromCapacity(capacity: number, isTier2: boolean): number {
  if (isTier2) {
    if (capacity >= 34000) return 3;
    if (capacity >= 21000) return 2;
    return 1;
  }
  if (capacity >= 105000) return 8;
  if (capacity >= 92000) return 7;
  if (capacity >= 78000) return 6;
  if (capacity >= 62000) return 5;
  if (capacity >= 46000) return 4;
  if (capacity >= 32000) return 3;
  if (capacity >= 20000) return 2;
  return 1;
}

export function syncAcademyRating(club: Club): void {
  if (club.facilities) {
    const floored = clampMin(club.facilities.academy, 0);
    club.facilities.academy = floored;
    club.academy_rating = Math.round(Math.max(0.2, Math.min(1.6, floored / 100)) * 100) / 100;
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

  const baseMean = isTier2
    ? 36 + Math.max(0, rep - 1.5) * 9
    : 56 + Math.max(0, rep - 2.6) * 14;
  const rating = clampNum(rng.gauss(baseMean, isTier2 ? 6.5 : 7.5), isTier2 ? 22 : 46, isTier2 ? 64 : 96);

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
 * Ensures every club has uncapped Facilities (strictly Tier 2 < Tier 1 baseline initially),
 * Coaching Staff (max 5), Medical Staff (max 5), abandoned tracking, and Smart Board profile.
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
  if (!club.abandoned_facilities) {
    club.abandoned_facilities = {};
  }

  if (!club.facilities) {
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
    // Allow >100 perpetual facilities; only enforce sensible minimum floors
    club.facilities.academy = clampMin(club.facilities.academy ?? 55, 0);
    club.facilities.scouting = clampMin(club.facilities.scouting ?? 55, 0);
    club.facilities.training_complex = clampMin(club.facilities.training_complex ?? 55, 0);
    club.facilities.medical_center = clampMin(club.facilities.medical_center ?? 55, 0);
    club.facilities.stadium_tier = clampMin(
      club.facilities.stadium_tier ?? stadiumTierFromCapacity(club.stadium?.capacity || 28000, isTier2),
      1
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

/**
 * Attribute-level coaching affinity multiplier: coaches accelerate growth on attributes matching
 * their specialty (Defensive -> Tackling/Positioning/Reflexes, Attacking -> Finishing/Off_the_Ball,
 * Midfield -> Workrate/Passing/Vision, Mental -> Composure/Positioning/Workrate/Off_the_Ball).
 */
export function getCoachAttributeGrowthMult(club: Club | undefined, attrKey: string): number {
  const coaches = club?.coaches || [];
  if (!coaches.length) return 1.0;
  let bestFocus = 0;
  let count = 0;
  for (const c of coaches) {
    for (const sp of c.specialties || []) {
      if (COACH_ATTRIBUTE_FOCUS[sp]?.includes(attrKey)) {
        count++;
        bestFocus = Math.max(bestFocus, c.rating || 55);
      }
    }
  }
  if (count === 0) return 0.96;
  return Math.min(1.38, 1.0 + Math.max(0, bestFocus - 48) * 0.0045 + Math.min(0.08, count * 0.03));
}

export interface ClubDevelopmentProfile {
  academyRating: number; // Tech-adjusted effective rating (0 if abandoned)
  trainingRating: number; // Tech-adjusted effective rating (0 if abandoned)
  scoutingRating: number; // Tech-adjusted effective rating (0 if abandoned)
  academyAbandoned: boolean;
  trainingAbandoned: boolean;
  scoutingAbandoned: boolean;
  avgCoachRating: number;
  matchedCoachRating: number;
  coachMultiplier: number; // ~0.88..1.35
  academySpeedMult: number; // 1.00 neutral if abandoned; ~0.85..1.35 when active
  trainingSpeedMult: number; // 1.00 neutral if abandoned; ~0.92..1.20 when active
  clubPotentialCeiling: number; // max OVR achievable while staying at club
  breakthroughPotChance: number;
  declineMitigation: number;
  matchedCoachNames: string[];
}

export function getClubDevelopmentProfile(
  club?: Club,
  position?: string,
  season = DEFAULT_TECH_BASE_YEAR,
  baseYear = DEFAULT_TECH_BASE_YEAR
): ClubDevelopmentProfile {
  const academyAbandoned = isFacilityAbandoned(club, 'academy');
  const trainingAbandoned = isFacilityAbandoned(club, 'training_complex');
  const scoutingAbandoned = isFacilityAbandoned(club, 'scouting');

  const academyRating = getEffectiveFacilityLevel(club, 'academy', season, baseYear);
  const trainingRating = getEffectiveFacilityLevel(club, 'training_complex', season, baseYear);
  const scoutingRating = getEffectiveFacilityLevel(club, 'scouting', season, baseYear);
  const coaches = club?.coaches || [];

  const avgCoachRating = coaches.length
    ? coaches.reduce((s, c) => s + (c.rating || 50), 0) / coaches.length
    : Math.max(40, academyRating * 0.9);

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

  // Tech-adjusted academy unlocks 99 potential ceiling only if kept up-to-date >= 82 effective
  // Abandoned academy loses its development ceiling bonus (capped at basic 76)
  const facilitySupport = (trainingRating - 50) * 0.06 + (matchedCoachRating - 50) * 0.07;
  const rawClubCeiling = academyAbandoned
    ? 76
    : academyRating >= 82
    ? 99
    : 71 + (academyRating / 82) * 21 + Math.max(-2, facilitySupport);
  const clubPotentialCeiling = clampNum(rawClubCeiling, 68, 99);

  // Neutral 1.0x multiplier when facility is abandoned (0x bonus effect)
  // Effective rating capped gently above ~115 so tech progress doesn't cause exponential snowballing
  const normAcad = Math.min(115, academyRating);
  const normTrain = Math.min(115, trainingRating);
  const academySpeedMult = academyAbandoned ? 1.0 : 0.78 + (normAcad / 100) * 0.5;
  const trainingSpeedMult = trainingAbandoned ? 1.0 : 0.9 + (normTrain / 100) * 0.23;
  const coachMultiplier =
    0.88 +
    (matchedCoachRating / 100) * 0.34 +
    Math.min(0.12, matchedCoaches.length * 0.045);

  const breakthroughPotChance =
    !academyAbandoned && matchedCoaches.length > 0 && matchedCoachRating >= 62
      ? Math.min(0.16, ((matchedCoachRating - 56) / 100) * 0.28 + matchedCoaches.length * 0.015)
      : 0;

  const trainMitigation = trainingAbandoned ? 0 : Math.max(0, (normTrain - 45) / 360);
  const declineMitigation = Math.min(0.28, trainMitigation + mentalBonus * 0.12);

  return {
    academyRating: Math.round(academyRating),
    trainingRating: Math.round(trainingRating),
    scoutingRating: Math.round(scoutingRating),
    academyAbandoned,
    trainingAbandoned,
    scoutingAbandoned,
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
  medicalAbandoned: boolean;
  avgMedRating: number;
  headMedRating: number;
  staffCount: number;
  injuryRateMult: number; // ~0.62..1.24 (neutral facility multiplier 1.0 if abandoned)
  careerEndingMult: number;
  extraRecoveryChance: number;
}

export function getClubMedicalProfile(
  club?: Club,
  season = DEFAULT_TECH_BASE_YEAR,
  baseYear = DEFAULT_TECH_BASE_YEAR
): ClubMedicalProfile {
  const medicalAbandoned = isFacilityAbandoned(club, 'medical_center');
  const medicalCenter = getEffectiveFacilityLevel(club, 'medical_center', season, baseYear);
  const staff = club?.medical_staff || [];
  const staffCount = staff.length;
  const avgMedRating = staffCount
    ? staff.reduce((s, m) => s + (m.rating || 50), 0) / staffCount
    : Math.max(35, medicalCenter * 0.85);
  const headMedRating = staffCount
    ? Math.max(...staff.map((m) => m.rating || 50))
    : avgMedRating;

  // When Medical Center is abandoned/unupkept, its facility multiplier has NO effect (neutral 1.0x contribution; only staff apply)
  const facContribution = medicalAbandoned ? 50 : Math.min(115, medicalCenter);
  const composite = facContribution * 0.48 + avgMedRating * 0.34 + headMedRating * 0.18;
  const staffCoverageBonus = medicalAbandoned ? Math.min(4, staffCount * 0.9) : Math.min(8, staffCount * 1.8);
  const effectiveMed = Math.max(15, Math.min(105, composite + staffCoverageBonus - 4));

  const injuryRateMult = medicalAbandoned
    ? Math.max(0.88, Math.min(1.12, 1.08 - ((avgMedRating - 50) / 100) * 0.18))
    : Math.max(0.62, Math.min(1.26, 1.28 - (effectiveMed / 100) * 0.62));
  const careerEndingMult = medicalAbandoned
    ? 1.0
    : Math.max(0.54, Math.min(1.25, 1.3 - (effectiveMed / 100) * 0.72));
  const extraRecoveryChance = medicalAbandoned
    ? Math.max(0.02, Math.min(0.18, (avgMedRating - 30) / 260))
    : Math.max(0.02, Math.min(0.45, (effectiveMed - 22) / 185));

  return {
    medicalCenter: Math.round(medicalCenter),
    medicalAbandoned,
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
  isTier2: boolean,
  matchOpts?: { isDerby?: boolean; rivalryIntensity?: number }
): MatchdayDemandResult {
  const rawCapacity = Math.max(6000, homeClub?.stadium?.capacity || 28000);
  const stadAbandoned = isFacilityAbandoned(homeClub, 'stadium_tier');
  // Unupkept/abandoned stadium stands suffer safety closures (-35% capacity) & drop tier boost to 1
  const capacity = stadAbandoned ? Math.round(rawCapacity * 0.65) : rawCapacity;
  const stadiumTier = stadAbandoned
    ? 1
    : homeClub?.facilities?.stadium_tier ?? stadiumTierFromCapacity(rawCapacity, isTier2);
  const hRep = homeClub?.reputation ?? (isTier2 ? 2.3 : 3.5);
  const aRep = awayClub?.reputation ?? (isTier2 ? 2.3 : 3.5);
  const morale = homeClub?.morale ?? 75;

  const posRatio =
    totalClubsInLeague > 1 ? 1 - (Math.max(1, homeLeaguePos) - 1) / (totalClubsInLeague - 1) : 0.5;
  const repDemand = isTier2 ? 0.36 + Math.max(0, hRep - 1.5) * 0.19 : 0.44 + Math.max(0, hRep - 2.3) * 0.16;
  const awayDraw = Math.max(0, aRep - (isTier2 ? 2.0 : 3.2)) * 0.045;
  const formDraw = (posRatio - 0.5) * 0.14 + ((morale - 70) / 100) * 0.12;
  const derbyBoost = matchOpts?.isDerby
    ? 0.08 + Math.min(0.08, Math.max(0, (matchOpts.rivalryIntensity ?? 75) - 55) * 0.002)
    : 0;
  const fillRate = Math.max(0.32, Math.min(0.99, repDemand + awayDraw + formDraw + derbyBoost));

  const attendance = Math.round(capacity * fillRate);
  const baseTicketDollars = isTier2
    ? 16 + stadiumTier * 2.6 + Math.max(0, hRep - 1.6) * 3.2
    : 25 + stadiumTier * 4.2 + Math.max(0, hRep - 2.5) * 5.0;
  const derbyPriceMult = matchOpts?.isDerby ? 1.12 : 1.0;
  const avgTicket = baseTicketDollars * derbyPriceMult * Math.pow(Math.max(0.45, wealthTier), 0.68);
  const revenueM = Math.max(0.08, (attendance * avgTicket) / 1_000_000);

  return { attendance, fillRate, revenueM };
}

export function computeStaffWeeklyWageBillK(club?: Club): number {
  const coachWages = (club?.coaches || []).reduce((s, c) => s + (c.weekly_wage || 0), 0);
  const medWages = (club?.medical_staff || []).reduce((s, m) => s + (m.weekly_wage || 0), 0);
  const managerWage = club?.manager?.weekly_wage || 0;
  return Math.round(coachWages + medWages + managerWage);
}

export function computeFacilityUpkeepWeeklyM(
  club: Club,
  wealthTier: number,
  isTier2: boolean,
  weeks = 1
): {
  stadiumCostM: number;
  academyCostM: number;
  facilityUpkeepCostM: number;
  staffAdminCostM: number;
  totalUpkeepM: number;
} {
  const rep = club.reputation ?? (isTier2 ? 2.3 : 3.5);
  const repAnchor = isTier2 ? 1.6 : 2.5;
  const cap = club.stadium?.capacity || 28000;
  const fac = club.facilities;
  const abandoned = club.abandoned_facilities || {};

  const stadiumTier = fac?.stadium_tier ?? stadiumTierFromCapacity(cap, isTier2);
  const academyRaw = fac?.academy ?? Math.round((club.academy_rating ?? 0.6) * 100);
  const scoutingRaw = fac?.scouting ?? academyRaw;
  const trainingRaw = fac?.training_complex ?? academyRaw;
  const medCenterRaw = fac?.medical_center ?? academyRaw;

  // High-tech facilities past 100 require progressively steeper maintenance
  const scaleOver100 = (v: number) => (v <= 100 ? v : 100 + Math.pow(v - 100, 1.18) * 1.45);
  const academy = abandoned.academy ? academyRaw * 0.1 : scaleOver100(academyRaw);
  const training = abandoned.training_complex ? trainingRaw * 0.1 : scaleOver100(trainingRaw);
  const scouting = abandoned.scouting ? scoutingRaw * 0.1 : scaleOver100(scoutingRaw);
  const medCenter = abandoned.medical_center ? medCenterRaw * 0.1 : scaleOver100(medCenterRaw);

  const tierOpsScale = isTier2 ? 0.54 : 1.16;

  const capFactor = cap / 35000;
  const stadiumBase =
    ((isTier2 ? 0.022 : 0.04) * capFactor + stadiumTier * (isTier2 ? 0.008 : 0.017)) *
    wealthTier *
    weeks *
    1.14 *
    tierOpsScale;
  const stadiumCostM = abandoned.stadium_tier ? stadiumBase * 0.18 : stadiumBase;

  const academyCostM =
    (0.018 + (academy / 100) * 0.12) *
    wealthTier *
    weeks *
    1.12 *
    tierOpsScale;

  const facilityUpkeepCostM =
    ((training / 100) * 0.054 + ((scouting + medCenter) / 200) * 0.046) *
    wealthTier *
    weeks *
    tierOpsScale;

  const staffWagesM = (computeStaffWeeklyWageBillK(club) * weeks) / 1000;
  const adminOverheadM =
    ((isTier2 ? 0.016 : 0.028) + Math.max(0, rep - repAnchor) * (isTier2 ? 0.018 : 0.028)) *
    wealthTier *
    weeks *
    tierOpsScale;
  const staffAdminCostM = staffWagesM + adminOverheadM;

  return {
    stadiumCostM,
    academyCostM,
    facilityUpkeepCostM,
    staffAdminCostM,
    totalUpkeepM: stadiumCostM + academyCostM + facilityUpkeepCostM + staffAdminCostM,
  };
}

export function computeFacilityReputationDelta(
  club: Club,
  isTier2: boolean,
  season = DEFAULT_TECH_BASE_YEAR,
  baseYear = DEFAULT_TECH_BASE_YEAR
): number {
  const fac = club.facilities;
  if (!fac) return 0;
  const stadEff = getEffectiveFacilityLevel(club, 'stadium_tier', season, baseYear) * 20;
  const acadEff = getEffectiveFacilityLevel(club, 'academy', season, baseYear);
  const scoutEff = getEffectiveFacilityLevel(club, 'scouting', season, baseYear);
  const trainEff = getEffectiveFacilityLevel(club, 'training_complex', season, baseYear);
  const medEff = getEffectiveFacilityLevel(club, 'medical_center', season, baseYear);

  const avgFac =
    acadEff * 0.25 +
    scoutEff * 0.2 +
    trainEff * 0.22 +
    medEff * 0.15 +
    stadEff * 0.18;
  const baseline = isTier2 ? 36 : 68;
  return Math.max(-0.028, Math.min(0.036, ((avgFac - baseline) / 100) * 0.07));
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
  facilityDowngrades: Array<{
    club: string;
    league: string;
    facility: string;
    from: number;
    to: number;
    savedUpkeepM: number;
    reason: string;
  }>;
  abandonedFacilitiesCount: number;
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
  if (club.board.recent_actions.length > 400) {
    club.board.recent_actions = club.board.recent_actions.slice(0, 400);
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
 * Coaches occasionally drill versatile squad players into a Club-Trained secondary position
 * (e.g. LW -> CAM, CDM -> CB, or very rarely ST <-> CB when both Attacking and Defensive coaches are prioritized).
 * Most players remain without a club-trained position.
 */
function runCoachPositionTraining(club: Club, rng: RNG, clubName?: string, season?: number): void {
  const allPlayers = club.players || [];
  for (const p of allPlayers) {
    if (p.club_trained_position && isRedundantClubTrainedRole(p, p.club_trained_position)) {
      p.club_trained_position = null;
      p.club_trained_skill = 0;
      p.club_trained_by = null;
      p.club_trained_season = undefined;
    } else if (
      p.club_trained_position &&
      !p.club_trained_by &&
      clubName &&
      !(p.career_stats?.transfers?.length)
    ) {
      p.club_trained_by = clubName;
    }
  }
  const coaches = club.coaches || [];
  const players = allPlayers.filter((p) => p.position !== 'GK' && !p.career_ending_injury);
  if (!coaches.length || !players.length) return;

  const avgAttCoach = coaches
    .filter((c) => c.specialties.includes('Attacking'))
    .reduce((mx, c) => Math.max(mx, c.rating || 0), 0);
  const avgDefCoach = coaches
    .filter((c) => c.specialties.includes('Defensive'))
    .reduce((mx, c) => Math.max(mx, c.rating || 0), 0);
  const avgMidCoach = coaches
    .filter((c) => c.specialties.includes('Midfield'))
    .reduce((mx, c) => Math.max(mx, c.rating || 0), 0);

  const neededSlots = resolveFormationSlots(club.in_possession_formation || '4-3-3').filter((s) => s !== 'GK');
  const slotTargetCounts: Record<string, number> = {};
  for (const s of neededSlots) slotTargetCounts[s] = (slotTargetCounts[s] || 0) + 1;
  const countFitForSlot = (slot: string) =>
    players.filter(
      (p) =>
        isNaturalWingEquivalent(p.position, slot) ||
        isAdjacentRoleEquivalent(p.position, slot) ||
        isNaturalWingEquivalent(p.backup_position, slot) ||
        isNaturalWingEquivalent(p.club_trained_position, slot)
    ).length;

  // Only train into genuinely thin formation slots; if the squad has balanced cover, simply do not train
  const thinSlots = Object.keys(slotTargetCounts).filter(
    (s) => s !== 'GK' && countFitForSlot(s) < slotTargetCounts[s] * 1.4
  );

  // Manager's explicit positional conversion directives take first priority
  const plannedConversions = new Map<string, string>();
  for (const pp of club.manager?.season_plan?.playerPlans || []) {
    if (pp.action === 'POSITION_CONVERSION' && pp.conversionTarget) {
      plannedConversions.set(pp.playerId, pp.conversionTarget);
      plannedConversions.set(pp.playerName, pp.conversionTarget);
    }
  }

  if (!thinSlots.length && plannedConversions.size === 0) return;

  // Train only 1-2 players per club each year so ~75-85% of active players stay without club_trained_position
  const maxAssign = coaches.length >= 4 && avgMidCoach + avgAttCoach + avgDefCoach > 140 ? 2 : 1;
  let assigned = 0;

  const candidates = [...players].filter((p) => (p.age ?? 25) <= 29);
  rng.shuffle(candidates);
  candidates.sort((a, b) => {
    const aPlan = plannedConversions.has(a.id) || plannedConversions.has(a.name) ? 1 : 0;
    const bPlan = plannedConversions.has(b.id) || plannedConversions.has(b.name) ? 1 : 0;
    return bPlan - aPlan;
  });

  for (const p of candidates) {
    if (assigned >= maxAssign) break;
    if (p.club_trained_position) continue;
    const rawTarget = plannedConversions.get(p.id) || plannedConversions.get(p.name);
    const managerTarget = rawTarget && !isRedundantClubTrainedRole(p, rawTarget) ? rawTarget : undefined;
    // ~20% global prevalence target: skip if club already has plenty of club-trained specialists
    const existingTrainedCount = players.filter((x) => Boolean(x.club_trained_position)).length;
    if (existingTrainedCount >= Math.max(3, Math.floor(players.length * 0.26))) break;
    if (!managerTarget && rng.random() > 0.34) continue;

    // Very rare extreme conversion (ST <-> CB) ONLY if coaches prioritize BOTH Attacking & Defensive >= 68 AND slot is thin
    const canExtremeConvert = avgAttCoach >= 68 && avgDefCoach >= 68;
    const extremeTarget = p.position === 'ST' ? 'CB' : p.position === 'CB' ? 'ST' : null;
    let newTrained: string | null = null;
    if (managerTarget) {
      newTrained = managerTarget;
    } else if (
      canExtremeConvert &&
      extremeTarget &&
      thinSlots.includes(extremeTarget) &&
      !isRedundantClubTrainedRole(p, extremeTarget) &&
      rng.random() < 0.05
    ) {
      newTrained = extremeTarget;
    } else {
      const options = thinSlots.filter((slot) => !isRedundantClubTrainedRole(p, slot));
      if (!options.length) continue;
      // Prefer nearby tactical conversion among unmet thin slots
      const backCandidates = BACKUP_POSITION_MAP[p.position] || [];
      const nearbyUnassigned = options.filter((o) => backCandidates.includes(o));
      newTrained = nearbyUnassigned.length && rng.random() < 0.55
        ? rng.choice(nearbyUnassigned)
        : rng.choice(options);
    }

    if (newTrained && !isRedundantClubTrainedRole(p, newTrained)) {
      p.club_trained_position = newTrained;
      const isExtreme =
        (p.position === 'ST' && newTrained === 'CB') ||
        (p.position === 'CB' && newTrained === 'ST');
      p.club_trained_skill = isExtreme ? rng.randint(44, 56) : rng.randint(52, 66);
      if (clubName) p.club_trained_by = clubName;
      if (season !== undefined) p.club_trained_season = season;
      assigned++;
    }
  }
}

/**
 * Smart End-of-Season Board Governance:
 * - Ages/retires coaches & medics, fires corrupt/underperforming staff, hires replacements
 * - Handles financial deficit downsizing & abandoned (unupkept) facilities when cash runs dry
 * - Restores abandoned facilities and funds uncapped tech upgrades (>100) to offset obsolescence drift
 * - Runs coach-led positional training for club-trained roles
 */
export function runAnnualBoardGovernance(
  state: StateFile,
  standingsSummary: Record<string, { name: string; tier?: 1 | 2; table: Array<{ club: string; pos: number }> }>,
  preSeasonPredictions: Record<string, Record<string, number>>,
  season: number,
  rng: RNG
): AnnualGovernanceSummary {
  const facilityUpgrades: AnnualGovernanceSummary['facilityUpgrades'] = [];
  const facilityDowngrades: AnnualGovernanceSummary['facilityDowngrades'] = [];
  let abandonedFacilitiesCount = 0;
  const boardActions: AnnualGovernanceSummary['boardActions'] = [];
  const db: Record<string, LeagueEntry> = state.players || {};
  const techBaseYear = state.meta?.tech_base_year ?? DEFAULT_TECH_BASE_YEAR;
  const techDrift = getTechObsolescenceDrift(season, techBaseYear);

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
      const abandoned = (club.abandoned_facilities = club.abandoned_facilities || {});
      const fin = club.finances;
      const actualPos = posByClub.get(cname) ?? Math.ceil((table.length || 16) / 2);
      const predPos = preds[cname] ?? actualPos;
      const posDelta = predPos - actualPos;
      const isUnderdogChamp = actualPos === 1 && posDelta >= 3;

      // 1. Coaches aging / retirement / audit
      const keptCoaches: ClubCoach[] = [];
      for (const coach of club.coaches || []) {
        coach.age += 1;
        coach.years_at_club = (coach.years_at_club || 0) + 1;
        coach.contract_years_remaining = Math.max(0, (coach.contract_years_remaining || 1) - 1);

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

        if (coach.contract_years_remaining <= 0) {
          coach.contract_years_remaining = rng.randint(2, 4);
        }
        keptCoaches.push(coach);
      }
      club.coaches = keptCoaches;

      // 2. Medical staff aging / audit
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

      // 3. Hire Coaches & Medics aligned to board budget + manager staffingPlan
      const seasonPlan = club.manager?.season_plan;
      const financialStance = seasonPlan?.financialStance;
      const isFFPAusterity = financialStance === 'FFP_AUSTERITY';
      const staffingPlan = seasonPlan?.staffingPlan;

      const baseDesiredCoaches = staffingPlan?.desiredCoaches ?? (isTier2
        ? clampNum(Math.round(2 + (club.reputation - 1.7) * 0.8), 2, 3)
        : clampNum(Math.round(3 + (club.reputation - 2.8) * 0.95 + (board.ambition >= 8 ? 0.5 : 0)), 3, MAX_COACHES_PER_CLUB));
      const desiredCoaches = isFFPAusterity ? Math.max(2, baseDesiredCoaches - 1) : baseDesiredCoaches;
      const canAffordStaff =
        !isFFPAusterity &&
        (!fin || (fin.balance > (isTier2 ? 2.5 : 4.5) && (fin.consecutive_deficit_years || 0) === 0));

      while (club.coaches.length < Math.min(MAX_COACHES_PER_CLUB, desiredCoaches) && (club.coaches.length < 2 || canAffordStaff)) {
        const presentSpecs = new Set(club.coaches.flatMap((c) => c.specialties || []));
        const plannedSpec = staffingPlan?.missingCoachSpecialties?.find((sp) => !presentSpecs.has(sp));
        const neededSpec = plannedSpec || determineCoachNeed(club);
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

      const baseDesiredMedics = staffingPlan?.desiredMedics ?? (isTier2
        ? clampNum(Math.round(1.6 + (club.reputation - 1.7) * 0.9), 1, 3)
        : clampNum(Math.round(2.4 + (club.reputation - 2.8) * 1.0), 2, MAX_MEDICAL_STAFF_PER_CLUB));
      const desiredMedics = isFFPAusterity ? Math.max(1, baseDesiredMedics - 1) : baseDesiredMedics;
      while (club.medical_staff.length < Math.min(MAX_MEDICAL_STAFF_PER_CLUB, desiredMedics) && (club.medical_staff.length < 1 || canAffordStaff)) {
        const presentRoles = new Set(club.medical_staff.map((m) => m.role));
        const plannedRole = staffingPlan?.missingMedicRoles?.find((r) => !presentRoles.has(r));
        const missingRole =
          plannedRole ||
          MEDICAL_ROLES.find((r) => !club.medical_staff!.some((m) => m.role === r)) ||
          rng.choice(MEDICAL_ROLES);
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

      // Run coach-driven positional versatility training
      runCoachPositionTraining(club, rng, cname, season);

      // 4. Financial Distress: Unupkept / Abandoned Facilities & Board Facility Downsizing
      const cash = fin?.balance ?? 15;
      const netProfit = fin?.net_profit_loss ?? 0;
      const deficitYears = fin?.consecutive_deficit_years || 0;
      const reserveFloor = (isTier2 ? 2.5 : 8.5) * wealthTier;
      const spareCash = cash - reserveFloor;
      const nonStadiumKeys: Array<Exclude<keyof ClubFacilities, 'stadium_tier'>> = [
        'scouting',
        'training_complex',
        'medical_center',
        'academy',
      ];

      // 4a. Insolvent or severe deficit -> facilities left unupkept/abandoned (0x multiplier effect!)
      const isInsolvent = Boolean(fin && (fin.balance < (isTier2 ? 0.25 : 0.9) || (fin.balance < (isTier2 ? 1.0 : 2.5) && netProfit < 0)));
      if (isInsolvent) {
        const activeNonStad = nonStadiumKeys.filter((k) => !abandoned[k]).sort((a, b) => fac[b] - fac[a]);
        const targetAbandon = activeNonStad[0] || (!abandoned.stadium_tier ? 'stadium_tier' : null);
        if (targetAbandon) {
          abandoned[targetAbandon] = true;
          pushBoardLog(
            club,
            lgCode,
            cname,
            season,
            cash < 0 ? 'DEBT' : 'FACILITY',
            `Upkeep suspended: ${FACILITY_DISPLAY_NAME[targetAbandon]} became unupkept/abandoned (0x effect) due to ${cash < 0 ? 'club debt' : 'cash shortfall'} ($${cash.toFixed(1)}M).`,
            boardActions
          );
        }
      }

      // 4b. Active Deficit / Debt Downgrade -> Board permanently cuts facility level to lower recurring upkeep
      const isDeficitStrained = Boolean(
        fin &&
          ((deficitYears >= 1 && netProfit < (isTier2 ? -0.35 : -1.2)) ||
            (netProfit < (isTier2 ? -1.2 : -4.0) && cash < reserveFloor * 0.85))
      );
      if (isDeficitStrained) {
        const beforeUpkeep = computeFacilityUpkeepWeeklyM(club, wealthTier, isTier2, 52).totalUpkeepM;
        const reducibleKey = [...nonStadiumKeys]
          .filter((k) => !abandoned[k] && fac[k] > (isTier2 ? 18 : 38))
          .sort((a, b) => fac[b] - fac[a])[0];
        if (reducibleKey) {
          const oldVal = fac[reducibleKey];
          const cut = Math.min(oldVal - (isTier2 ? 15 : 34), rng.randint(5, 10));
          if (cut >= 3) {
            fac[reducibleKey] = oldVal - cut;
            if (reducibleKey === 'academy') syncAcademyRating(club);
            const afterUpkeep = computeFacilityUpkeepWeeklyM(club, wealthTier, isTier2, 52).totalUpkeepM;
            const saved = Math.max(0.05, Math.round((beforeUpkeep - afterUpkeep) * 100) / 100);
            facilityDowngrades.push({
              club: cname,
              league: lgCode,
              facility: FACILITY_DISPLAY_NAME[reducibleKey],
              from: oldVal,
              to: fac[reducibleKey],
              savedUpkeepM: saved,
              reason: deficitYears >= 2 ? 'Multi-year debt austerity' : 'Deficit cost reduction',
            });
            pushBoardLog(
              club,
              lgCode,
              cname,
              season,
              'FACILITY',
              `Board downsized ${FACILITY_DISPLAY_NAME[reducibleKey]} (${oldVal} → ${fac[reducibleKey]}) to save ~$${saved.toFixed(2)}M/yr upkeep.`,
              boardActions
            );
          }
        } else if (!abandoned.stadium_tier && fac.stadium_tier > 1) {
          const oldTier = fac.stadium_tier;
          fac.stadium_tier -= 1;
          club.stadium.capacity = Math.max(8000, Math.round((club.stadium?.capacity || 20000) * 0.88));
          const afterUpkeep = computeFacilityUpkeepWeeklyM(club, wealthTier, isTier2, 52).totalUpkeepM;
          const saved = Math.max(0.1, Math.round((beforeUpkeep - afterUpkeep) * 100) / 100);
          facilityDowngrades.push({
            club: cname,
            league: lgCode,
            facility: 'Stadium Complex',
            from: oldTier,
            to: fac.stadium_tier,
            savedUpkeepM: saved,
            reason: 'Debt-driven stand closure',
          });
          pushBoardLog(
            club,
            lgCode,
            cname,
            season,
            'FACILITY',
            `Board closed upper stadium sections (Tier ${oldTier} → Tier ${fac.stadium_tier}) to trim ~$${saved.toFixed(2)}M/yr upkeep.`,
            boardActions
          );
        }
      }

      // 4c. Healthy finances: Restore any abandoned facilities first, then pursue Uncapped Tech-Race Upgrades!
      let restoredThisSeason = false;
      const mgrRoadmap = club.manager?.season_plan?.facilityRoadmap || [];
      const roadmapRestore = mgrRoadmap.find((r) => r.action === 'Restore Abandoned')?.facility;
      const abandonedKeys = (Object.keys(FACILITY_DISPLAY_NAME) as Array<keyof ClubFacilities>).filter(
        (k) => abandoned[k]
      );
      if (abandonedKeys.length && spareCash > (isTier2 ? 0.8 : 2.5) * wealthTier && netProfit >= -0.2) {
        const keyToRestore =
          roadmapRestore && abandoned[roadmapRestore] ? roadmapRestore : abandonedKeys[0];
        const restoreCost = Math.round((isTier2 ? 0.75 : 2.4) * wealthTier * 10) / 10;
        if (spareCash >= restoreCost) {
          abandoned[keyToRestore] = false;
          if (fin) fin.balance = Math.round((fin.balance - restoreCost) * 100) / 100;
          restoredThisSeason = true;
          pushBoardLog(
            club,
            lgCode,
            cname,
            season,
            'FACILITY',
            `Restored ${FACILITY_DISPLAY_NAME[keyToRestore]} to active upkeep for $${restoreCost}M.`,
            boardActions
          );
        }
      }

      for (const k of Object.keys(FACILITY_DISPLAY_NAME) as Array<keyof ClubFacilities>) {
        if (abandoned[k]) abandonedFacilitiesCount++;
      }

      const yearsSinceUpgrade = season - (board.last_upgrade_year ?? season - 2);
      const windfallTrigger =
        isUnderdogChamp ||
        (posDelta >= 4 && netProfit > 0) ||
        netProfit > (isTier2 ? 4.5 : 18) * wealthTier;
      const capexPushEarly =
        club.manager?.season_plan?.financialStance === 'STRATEGIC_UPGRADE' ||
        club.manager?.season_plan?.financialStance === 'WARCHEST_PUSH';
      const cooldownOk =
        !restoredThisSeason && (yearsSinceUpgrade >= 2 || ((windfallTrigger || capexPushEarly) && yearsSinceUpgrade >= 1));

      if (
        !isInsolvent &&
        !isDeficitStrained &&
        !isFFPAusterity &&
        cooldownOk &&
        spareCash > (isTier2 ? 1.8 : 6.0) * wealthTier
      ) {
        // Minimum floors drift upward slightly over the years to stay relevant
        const minFloor = isTier2
          ? clampNum(24 + (club.reputation - 1.6) * 10 + techDrift * 0.45, 24, 90)
          : clampNum(54 + (club.reputation - 2.6) * 8 + techDrift * 0.65, 54, 140);

        const laggingFloorKey = nonStadiumKeys
          .filter((k) => !abandoned[k] && fac[k] < minFloor)
          .sort((a, b) => fac[a] - fac[b])[0];

        // Consult manager's non-player facility roadmap for urgent & next planned upgrades
        const plannedUrgent = mgrRoadmap.find(
          (r) =>
            !abandoned[r.facility] &&
            (r.action === 'Urgent Tech Defense' || r.action === 'Expand Capacity')
        )?.facility;
        const plannedNext = mgrRoadmap.find(
          (r) =>
            !abandoned[r.facility] &&
            r.action === 'Upgrade Next' &&
            (r.facility !== 'stadium_tier' ||
              (fac.stadium_tier < (isTier2 ? 4 : 7) && (club.stadium?.capacity || 0) < (isTier2 ? 38000 : 96000)))
        )?.facility;

        let targetFacility: keyof ClubFacilities | null = laggingFloorKey ?? plannedUrgent ?? plannedNext ?? null;
        if (!targetFacility) {
          const priority = getBoardPriorityFacilities(board.culture);
          for (const key of priority) {
            if (abandoned[key]) continue;
            if (key === 'stadium_tier') {
              const capSoftTarget = isTier2 ? 38000 : 96000;
              const tierSoftTarget = isTier2 ? 4 : 7;
              if (fac.stadium_tier < tierSoftTarget && (club.stadium?.capacity || 0) < capSoftTarget) {
                targetFacility = 'stadium_tier';
                break;
              }
            } else {
              // Uncapped! Benchmark rises each year alongside tech obsolescence drift
              const softBenchmark = (isTier2 ? 68 : 96) + techDrift * 1.15;
              if (fac[key] < softBenchmark + 18) {
                targetFacility = key;
                break;
              }
            }
          }
        }

        const capexPush = financialStance === 'STRATEGIC_UPGRADE' || financialStance === 'WARCHEST_PUSH';
        if (targetFacility) {
          if (targetFacility === 'stadium_tier') {
            const oldTier = fac.stadium_tier;
            const upgradeCost =
              Math.round(((isTier2 ? 2.6 : 11.5) + oldTier * (isTier2 ? 1.6 : 5.4)) * wealthTier * 10) / 10;
            if (spareCash >= upgradeCost && rng.random() < (windfallTrigger ? 0.85 : capexPush ? 0.68 : 0.5)) {
              fac.stadium_tier = oldTier + 1;
              const seatAdd = isTier2 ? rng.randint(2500, 4800) : rng.randint(4500, 9500);
              club.stadium.capacity = (club.stadium?.capacity || 28000) + seatAdd;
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
            const gain = windfallTrigger ? rng.randint(5, 8) : rng.randint(4, 7);
            const newVal = oldVal + gain;
            // Escalating cost as clubs push into modern/post-100 frontier
            const over100Mult = oldVal >= 100 ? Math.pow(oldVal / 100, 1.45) : 1.0;
            const upgradeCost =
              Math.round(
                ((isTier2 ? 1.1 : 4.2) + (oldVal / 100) * (isTier2 ? 1.8 : 7.5)) *
                  over100Mult *
                  wealthTier *
                  10
              ) / 10;
            if (spareCash >= upgradeCost && rng.random() < (windfallTrigger ? 0.86 : capexPush ? 0.78 : 0.6)) {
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
                `Upgraded ${FACILITY_DISPLAY_NAME[targetFacility]} (${oldVal} → ${newVal}, eff ${Math.round(getEffectiveFacilityLevel(club, targetFacility, season, techBaseYear))}) for $${upgradeCost}M.`,
                boardActions
              );
            }
          }
        }
      }

      // 5. Board handling of squad morale & contract retention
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

  return { facilityUpgrades, facilityDowngrades, abandonedFacilitiesCount, boardActions };
}
