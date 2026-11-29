import { GEN_STYLE_MODS, GK_ATTRS, PHYSICAL_ATTRS } from '../engine/constants';
import { clamp } from '../engine/generator';
import type { Player } from '../types/gcff';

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
  points: OvrForecastPoint[];
}

function baseCurveForAge(age: number): number {
  if (age <= 17) return 6;
  if (age <= 19) return 4;
  if (age <= 21) return 3;
  if (age <= 23) return 2;
  if (age <= 25) return 1;
  if (age <= 27) return 0;
  if (age <= 29) return -1;
  if (age <= 31) return -2;
  if (age <= 33) return -3;
  if (age === 34) return -4;
  if (age === 35) return -6;
  return -9;
}

export function retireChanceForAge(age: number): number {
  if (age < 33) return 0;
  if (age >= 38) return 100;
  const probs: Record<number, number> = { 33: 5, 34: 15, 35: 30, 36: 55, 37: 75 };
  return probs[age] ?? 0;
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
  noiseOffset: number
): { nextOvr: number; nextPot: number; baseDelta: number } {
  const gap = initialPot - cur;
  let base = baseCurveForAge(nextAge);

  if (base > 0) {
    if (gap <= 0) base = Math.max(0, Math.floor(base / 3));
    else if (gap <= 2) base = Math.max(1, Math.floor(base / 2));
  }
  if (cur >= 92 && base > 0) base = Math.max(0, base - 3);
  else if (cur >= 88 && base > 0) base = Math.max(0, base - 2);

  let nextOvr = clamp(cur + base + noiseOffset, 55, 99);
  if (nextOvr > initialPot) nextOvr = initialPot;

  // Potential decay mirrors progressPlayer() in simulator.ts
  const reachedPeak = cur >= initialPot - 2;
  const isAgeDeclining = nextAge >= 27 && nextOvr < cur;
  let nextPot = initialPot;
  if (nextAge >= 31) {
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
 * potential ceiling damping, and retirement odds of the match simulator.
 */
export function computePlayerOvrForecast(
  player: Pick<Player, 'overall' | 'potential' | 'age'> &
    Partial<Pick<Player, 'position' | 'nationality' | 'internationalRetired' | 'internationalRetiredYear' | 'internationalStats'>>,
  currentYear: number
): PlayerOvrForecast {
  const curOvr = player.overall;
  const curPot = Math.max(curOvr, player.potential ?? curOvr);
  const curAge = player.age;
  const headroom = Math.max(0, curPot - curOvr);

  const points: OvrForecastPoint[] = [];

  let expOvr = curOvr;
  let expPot = curPot;
  let minOvr = curOvr;
  let minPot = curPot;
  let maxOvr = curOvr;
  let maxPot = curPot;

  for (let yrOffset = 1; yrOffset <= 5; yrOffset++) {
    const projAge = curAge + yrOffset;
    const expStep = stepProjection(expOvr, projAge, expPot, 0);
    // Use bounded realistic cumulative envelope (+/- 1.5/yr style spread, clamped to simulator rules)
    const minNoise = yrOffset === 1 ? -2 : -1;
    const maxNoise = yrOffset === 1 ? 2 : 1;
    const minStep = stepProjection(minOvr, projAge, minPot, minNoise);
    const maxStep = stepProjection(maxOvr, projAge, maxPot, maxNoise);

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
      retireChancePct: retireChanceForAge(projAge),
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

  if (nextDelta >= 1 || (curAge <= 23 && headroom >= 3)) {
    status = 'Rising';
    shortLabel = `+${Math.max(1, nextDelta)}/yr`;
    const gain3 = threeYearExpected - curOvr;
    summary =
      gain3 > 0
        ? `Expected to rise +${gain3} OVR over the next 3 seasons toward a ${curPot} ceiling (${headroom} headroom left).`
        : `Entering peak development years (${curAge}yo) with +${headroom} ceiling remaining before plateau.`;
  } else if (curAge <= 25 && headroom <= 2 && nextDelta >= 0) {
    status = 'Near Ceiling';
    shortLabel = 'Near Cap';
    summary = `Already within ${headroom} OVR of their ${curPot} potential ceiling; expect minor fluctuation before prime years.`;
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
    const retireNext = retireChanceForAge(curAge + 1);
    summary =
      retireNext > 0
        ? `Late-career drop-off (${nextDelta} OVR/yr expected) with a ${retireNext}% retirement probability after next season.`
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
    retirementRiskNextPct: retireChanceForAge(curAge + 1),
    intlRetireChanceNextPct: intlRetireNextPct,
    projectedIntlRetirementAge,
    internationalStatusSummary,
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
    ? ['Goalkeeping', 'Punching_Tendency', 'Rushing_Out_Tendency', 'Jumping_Reach', 'Composure', 'Passing', 'Vision']
    : Object.keys(player.attributes || {}).filter((k) => !GK_ATTRS.has(k));

  const ranked = relevantKeys
    .map((k) => ({ label: k.replace(/_/g, ' '), val: player.attributes?.[k] ?? 50 }))
    .sort((a, b) => b.val - a.val);

  return {
    strengths: ranked.slice(0, 3),
    weaknesses: ranked.slice(-2).reverse(),
  };
}
