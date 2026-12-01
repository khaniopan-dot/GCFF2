import { GEN_STYLE_MODS, GK_ATTRS, NON_DEV_ATTRS, PHYSICAL_ATTRS } from '../engine/constants';
import { DEFAULT_TECH_BASE_YEAR, getClubDevelopmentProfile, type ClubDevelopmentProfile } from '../engine/facilities';
import { clamp } from '../engine/generator';
import type { Club, Player } from '../types/gcff';

export type OvrTrajectoryStatus =
  | 'Rising'
  | 'Near Ceiling'
  | 'Prime Plateau'
  | 'Declining'
  | 'Steep Decline';

export interface OvrForecastPoint {
  year: number;
  age: number;
  expected: number;
  min: number;
  max: number;
  baseDelta: number;
  retireChancePct: number;
}

export interface PlayerOvrForecast {
  status: OvrTrajectoryStatus;
  shortLabel: string;
  summary: string;
  currentOvr: number;
  potential: number;
  headroom: number;
  nextDelta: number;
  threeYearExpected: number;
  fiveYearExpected: number;
  peakExpectedOvr: number;
  peakExpectedAge: number;
  retirementRiskNextPct: number;
  intlRetireChanceNextPct?: number;
  projectedIntlRetirementAge?: number | null;
  internationalStatusSummary?: string;
  clubPotentialCeiling?: number;
  potentialBlockedByAcademy?: boolean;
  matchedCoachNames?: string[];
  points: OvrForecastPoint[];
}

function baseCurveForAge(age: number, position?: string): number {
  if (age <= 17) return 6;
  if (age <= 19) return 4;
  if (age <= 21) return 3;
  if (age <= 23) return 2;
  if (age <= 25) return 1;
  if (age <= 27) return 0;
  if (age <= 29) return position === 'GK' ? 1 : -1;
  if (age <= 31) return position === 'GK' ? 0 : -2;
  if (age <= 33) return position === 'GK' ? 0 : -3;
  if (age === 34) return position === 'GK' ? 0 : -4;
  if (age === 35) return position === 'GK' ? -1 : -6;
  if (position === 'GK') return age <= 38 ? -2 : -4;
  return age <= 37 ? -7 : -8;
}

export function retireChanceForAge(
  age: number,
  overall?: number,
  position?: string,
  traits?: string[]
): number {
  if (age < 21) return 0;
  const isGk = position === 'GK';
  const isInjuryProne = (traits || []).includes('Injury Prone');
  if (age < 33) {
    // Rare early retirement risk (physical decline, chronic injury toll, lack of minutes, personal)
    let pct =
      age <= 26
        ? 0.2
        : age <= 28
        ? 0.4
        : age <= 30
        ? 0.7
        : age === 31
        ? 1.1
        : 2.0;
    if (isInjuryProne) pct += age >= 28 ? 1.5 : 0.7;
    if (overall !== undefined && overall <= 65 && age >= 27) pct += 1.0;
    return Math.round(pct * 10) / 10;
  }
  if (age >= 43) return 100;
  const probs: Record<number, number> = {
    33: 5,
    34: 14,
    35: 28,
    36: 48,
    37: 68,
    38: 78,
    39: 86,
    40: 92,
    41: 96,
    42: 98,
  };
  let pct = probs[age] ?? 98;
  if (isGk) {
    pct *= (overall ?? 75) >= 76 ? 0.7 : 0.82;
  } else if ((overall ?? 75) >= 83) {
    pct *= 0.72;
  } else if ((overall ?? 75) >= 78 && age <= 39) {
    pct *= 0.86;
  }
  if (overall !== undefined && overall <= 67) pct = Math.min(99, pct * 1.25 + 6);
  if (isInjuryProne) pct = Math.min(99, pct * 1.2 + 5);
  return Math.round(Math.max(age >= 38 ? 45 : 2, Math.min(99, pct)));
}

export function intlRetireChanceForAge(age: number, overall: number, position?: string): number {
  if (age < 30) return 0;
  const isGk = position === 'GK';
  if (age >= 35) return isGk && overall >= 85 ? 65 : 100;
  if (age === 34) return isGk && overall >= 85 ? 45 : 78;
  if (age === 33) return 52;
  if (age === 32) return 28;
  if (age === 31) return 14;
  return 4;
}

function stepProjection(
  cur: number,
  nextAge: number,
  initialPot: number,
  noiseOffset: number,
  position?: string,
  dev?: ClubDevelopmentProfile
): { nextOvr: number; nextPot: number; baseDelta: number } {
  const gap = initialPot - cur;
  let base = baseCurveForAge(nextAge, position);

  if (base > 0) {
    if (gap <= 0) base = Math.max(0, Math.floor(base / 3));
    else if (gap <= 2) base = Math.max(1, Math.floor(base / 2));
    if (dev) {
      base = Math.round(base * dev.academySpeedMult * dev.trainingSpeedMult * dev.coachMultiplier);
    }
  } else if (base < 0 && nextAge >= 27 && nextAge <= 32 && dev) {
    base = Math.round(base * (1 - dev.declineMitigation));
  }
  if (cur >= 92 && base > 0) base = Math.max(0, base - 3);
  else if (cur >= 88 && base > 0) base = Math.max(0, base - 2);

  const clubCap = dev ? Math.max(cur, Math.min(initialPot, dev.clubPotentialCeiling)) : initialPot;
  let nextOvr = clamp(cur + base + noiseOffset, 55, 99);
  if (nextOvr > clubCap) nextOvr = clubCap;

  // Potential decay mirrors progressPlayer() in simulator.ts
  const reachedPeak = cur >= initialPot - 2;
  const isAgeDeclining = nextAge >= 27 && nextOvr < cur;
  let nextPot = initialPot;
  if (nextAge >= (position === 'GK' ? 34 : 31)) {
    nextPot = nextOvr;
  } else if (isAgeDeclining && (reachedPeak || nextAge >= 29)) {
    const drop = cur - nextOvr;
    nextPot = Math.max(nextOvr, initialPot - Math.max(drop, Math.ceil((initialPot - nextOvr) * 0.6)));
  }

  return {
    nextOvr,
    nextPot: clamp(Math.max(nextOvr, nextPot), 55, 99),
    baseDelta: nextOvr - cur,
  };
}

/**
 * Projects a player's OVR over the next 5 seasons using the exact age-curve,
 * potential ceiling damping, club academy/coach multipliers, and dynamic retirement odds.
 */
export function computePlayerOvrForecast(
  player: Pick<Player, 'overall' | 'potential' | 'age'> &
    Partial<
      Pick<
        Player,
        | 'position'
        | 'traits'
        | 'nationality'
        | 'internationalRetired'
        | 'internationalRetiredYear'
        | 'internationalStats'
        | 'career_ending_injury'
      >
    >,
  currentYear: number,
  club?: Club,
  techBaseYear = DEFAULT_TECH_BASE_YEAR
): PlayerOvrForecast {
  const curOvr = player.overall;
  const curPot = Math.max(curOvr, player.potential ?? curOvr);
  const curAge = player.age;
  const headroom = Math.max(0, curPot - curOvr);
  const hasCareerEndingInjury = Boolean(player.career_ending_injury);
  const dev = club ? getClubDevelopmentProfile(club, player.position, currentYear, techBaseYear) : undefined;
  const clubCeilingCap = dev ? Math.max(curOvr, Math.min(curPot, dev.clubPotentialCeiling)) : curPot;
  const potentialBlockedByAcademy = Boolean(dev && curAge <= 25 && curPot > dev.clubPotentialCeiling);

  const points: OvrForecastPoint[] = [];

  let expOvr = curOvr;
  let expPot = curPot;
  let minOvr = curOvr;
  let minPot = curPot;
  let maxOvr = curOvr;
  let maxPot = curPot;

  for (let yrOffset = 1; yrOffset <= 5; yrOffset++) {
    const projAge = curAge + yrOffset;
    const expStep = stepProjection(expOvr, projAge, expPot, 0, player.position, dev);
    // Use bounded realistic cumulative envelope (+/- 1.5/yr style spread, clamped to simulator rules)
    const minNoise = yrOffset === 1 ? -2 : -1;
    const maxNoise = yrOffset === 1 ? 2 : 1;
    const minStep = stepProjection(minOvr, projAge, minPot, minNoise, player.position, dev);
    const maxStep = stepProjection(maxOvr, projAge, maxPot, maxNoise, player.position, dev);

    expOvr = expStep.nextOvr;
    expPot = expStep.nextPot;
    minOvr = Math.min(expOvr, minStep.nextOvr);
    minPot = minStep.nextPot;
    maxOvr = Math.max(expOvr, maxStep.nextOvr);
    maxPot = maxStep.nextPot;

    points.push({
      year: currentYear + yrOffset,
      age: projAge,
      expected: expOvr,
      min: minOvr,
      max: maxOvr,
      baseDelta: expStep.baseDelta,
      retireChancePct: hasCareerEndingInjury
        ? 100
        : retireChanceForAge(projAge, expOvr, player.position, player.traits),
    });
  }

  const nextDelta = points[0].expected - curOvr;
  const threeYearExpected = points[2].expected;
  const fiveYearExpected = points[4].expected;

  let peakExpectedOvr = curOvr;
  let peakExpectedAge = curAge;
  for (const pt of points) {
    if (pt.expected > peakExpectedOvr) {
      peakExpectedOvr = pt.expected;
      peakExpectedAge = pt.age;
    }
  }

  let status: OvrTrajectoryStatus;
  let shortLabel: string;
  let summary: string;

  const nextRetireRisk = hasCareerEndingInjury
    ? 100
    : retireChanceForAge(curAge + 1, curOvr, player.position, player.traits);

  if (hasCareerEndingInjury) {
    status = 'Steep Decline';
    shortLabel = 'Retiring';
    summary = `Sustained a career-ending injury (${player.career_ending_injury!.diagnosis}) — set to retire before next season.`;
  } else if (nextDelta >= 1 || (curAge <= 23 && headroom >= 3 && (!potentialBlockedByAcademy || curOvr < clubCeilingCap))) {
    status = 'Rising';
    shortLabel = `+${Math.max(1, nextDelta)}/yr`;
    const gain3 = threeYearExpected - curOvr;
    const academyNote = potentialBlockedByAcademy
      ? ` Club academy (${dev?.academyRating}/100) caps realization around ${clubCeilingCap} OVR unless upgraded or transferred.`
      : '';
    summary =
      gain3 > 0
        ? `Expected to rise +${gain3} OVR over the next 3 seasons toward a ${curPot} ceiling (${headroom} headroom left).${academyNote}`
        : `Entering peak development years (${curAge}yo) with +${headroom} ceiling remaining before plateau.${academyNote}`;
  } else if (curAge <= 25 && (headroom <= 2 || potentialBlockedByAcademy) && nextDelta >= 0) {
    status = 'Near Ceiling';
    shortLabel = potentialBlockedByAcademy ? 'Club Cap' : 'Near Cap';
    summary = potentialBlockedByAcademy
      ? `Capped near ${clubCeilingCap} OVR at current academy (${dev?.academyRating}/100) despite ${curPot} potential; an upgrade or move unlocks higher growth.`
      : `Already within ${headroom} OVR of their ${curPot} potential ceiling; expect minor fluctuation before prime years.`;
  } else if (curAge <= 28 && threeYearExpected >= curOvr - 2 && nextDelta >= -1) {
    status = 'Prime Plateau';
    shortLabel = 'Steady';
    const yearsToDecline = Math.max(1, 29 - curAge);
    summary = `In prime window (${curAge}yo) — OVR is expected to hold steady around ${curOvr} for ~${yearsToDecline} more season${yearsToDecline > 1 ? 's' : ''}.`;
  } else if (nextDelta >= -2 && curAge <= 33) {
    status = 'Declining';
    shortLabel = `${nextDelta}/yr`;
    summary = `Natural age decline underway (${nextDelta} to ${nextDelta - 1}/yr); projected around ${threeYearExpected} OVR in 3 seasons.`;
  } else {
    status = 'Steep Decline';
    shortLabel = `${nextDelta}/yr`;
    summary =
      nextRetireRisk >= 5
        ? `Late-career drop-off (${nextDelta} OVR/yr expected) with a ~${nextRetireRisk}% retirement probability after next season.`
        : `Entering steep physical decline (${nextDelta} OVR/yr expected); likely to shed ~${Math.max(1, curOvr - threeYearExpected)} OVR within 3 years.`;
  }

  const nextAge = curAge + 1;
  const intlRetireNextPct = player.internationalRetired
    ? 100
    : intlRetireChanceForAge(nextAge, points[0].expected, player.position);
  let projectedIntlRetirementAge: number | null = player.internationalRetired ? curAge : null;
  if (!player.internationalRetired) {
    if (curAge >= 35) projectedIntlRetirementAge = curAge;
    else {
      for (const pt of points) {
        if (intlRetireChanceForAge(pt.age, pt.expected, player.position) >= 50) {
          projectedIntlRetirementAge = pt.age;
          break;
        }
      }
      if (projectedIntlRetirementAge === null) {
        projectedIntlRetirementAge = player.position === 'GK' ? 34 : 33;
      }
    }
  }
  const caps = player.internationalStats?.caps || 0;
  const internationalStatusSummary = player.internationalRetired
    ? `Retired from ${player.nationality || 'international'} duty${player.internationalRetiredYear ? ` in ${player.internationalRetiredYear}` : ''} (${caps} caps) while remaining active at club level.`
    : curAge >= 31
    ? `Active international (${caps} caps) — ${intlRetireNextPct}% chance of stepping away from national duty next year to focus on club football.`
    : `Eligible for ${player.nationality || 'national team'} selection (${caps} caps); typically retires internationally around age ${projectedIntlRetirementAge}.`;

  return {
    status,
    shortLabel,
    summary,
    currentOvr: curOvr,
    potential: curPot,
    headroom,
    nextDelta,
    threeYearExpected,
    fiveYearExpected,
    peakExpectedOvr,
    peakExpectedAge,
    retirementRiskNextPct: nextRetireRisk,
    intlRetireChanceNextPct: intlRetireNextPct,
    projectedIntlRetirementAge,
    internationalStatusSummary,
    clubPotentialCeiling: dev ? clubCeilingCap : undefined,
    potentialBlockedByAcademy,
    matchedCoachNames: dev?.matchedCoachNames,
    points,
  };
}

export function computePlayerTacticalFit(
  player: Pick<Player, 'position' | 'attributes'>,
  playingStyle: string
): { scorePct: number; label: string; keyAttrs: Array<{ attr: string; val: number }> } {
  const mods = GEN_STYLE_MODS[playingStyle] || {};
  const isGk = player.position === 'GK';
  const attrs = player.attributes || {};

  const entries = Object.entries(mods)
    .filter(([k, delta]) => delta > 0 && k in attrs && (!isGk || (!PHYSICAL_ATTRS.has(k) && !GK_ATTRS.has(k)) || k === 'Stamina' || k === 'Composure'))
    .sort((a, b) => b[1] - a[1]);

  if (entries.length === 0) {
    const core = isGk ? ['Goalkeeping', 'Composure', 'Passing'] : ['Passing', 'Technique', 'Composure', 'Stamina'];
    const avg = core.reduce((s, k) => s + (attrs[k] ?? 65), 0) / core.length;
    const scorePct = Math.round(Math.max(40, Math.min(99, avg)));
    return {
      scorePct,
      label: scorePct >= 82 ? 'Natural Fit' : scorePct >= 72 ? 'Balanced Fit' : 'Adequate',
      keyAttrs: core.slice(0, 3).map((k) => ({ attr: k.replace(/_/g, ' '), val: attrs[k] ?? 65 })),
    };
  }

  let weightedSum = 0;
  let weightTotal = 0;
  for (const [k, w] of entries) {
    weightedSum += (attrs[k] ?? 65) * w;
    weightTotal += w;
  }
  const avg = weightTotal > 0 ? weightedSum / weightTotal : 70;
  const scorePct = Math.round(Math.max(40, Math.min(99, avg)));
  const label =
    scorePct >= 84
      ? 'Ideal System Fit'
      : scorePct >= 76
      ? 'Strong Fit'
      : scorePct >= 68
      ? 'Serviceable Fit'
      : 'System Mismatch';

  return {
    scorePct,
    label,
    keyAttrs: entries.slice(0, 3).map(([k]) => ({ attr: k.replace(/_/g, ' '), val: attrs[k] ?? 65 })),
  };
}

export function computePlayerStrengths(player: Pick<Player, 'position' | 'attributes'>): {
  strengths: Array<{ label: string; val: number }>;
  weaknesses: Array<{ label: string; val: number }>;
} {
  const isGk = player.position === 'GK';
  const relevantKeys = isGk
    ? ['Goalkeeping', 'Reflexes', 'Positioning', 'Punching_Tendency', 'Rushing_Out_Tendency', 'Jumping_Reach', 'Composure', 'Passing', 'Vision']
    : Object.keys(player.attributes || {}).filter((k) => !GK_ATTRS.has(k) && !NON_DEV_ATTRS.has(k));

  const ranked = relevantKeys
    .map((k) => ({ label: k.replace(/_/g, ' '), val: player.attributes?.[k] ?? 50 }))
    .sort((a, b) => b.val - a.val);

  return {
    strengths: ranked.slice(0, 3),
    weaknesses: ranked.slice(-2).reverse(),
  };
}
