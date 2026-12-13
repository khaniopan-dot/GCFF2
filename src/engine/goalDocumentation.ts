import type { RNG } from './rng';
import type {
  GoalType,
  IconicGoalRecord,
  LiveSeasonSchedule,
  MatchesDatabase,
  MatchResult,
  Player,
  PuskasContender,
  StateFile,
  TacticalProfile,
} from '../types/gcff';

export interface GoalDocumentationContext {
  season: number;
  week: number;
  competition: string;
  stage?: string;
  league?: string | null;
  homeTeam: string;
  awayTeam: string;
  homeScore: number;
  awayScore: number;
  homeTier?: 1 | 2 | 'INTL';
  awayTier?: 1 | 2 | 'INTL';
  isNationMatch?: boolean;
  isDerby?: boolean;
  rivalryLabel?: string;
  attLineup: Player[];
  defLineup: Player[];
  defLeaguePlayers?: Player[];
}

export function selectSyncedShotType(
  shooter: Player,
  attProfile: TacticalProfile,
  defProfile: TacticalProfile,
  attStyle: string,
  shotXg: number,
  rng: RNG,
  options?: {
    shooterTier?: 1 | 2 | 'INTL';
    isTier2Match?: boolean;
  }
): GoalType {
  const attrs = shooter.attributes || ({} as Player['attributes']);
  const traits = shooter.traits || [];
  const height = shooter.height_cm ?? 180;
  const heading = attrs.Heading ?? 65;
  const jumping = attrs.Jumping_Reach ?? 65;
  const longshots = attrs.Longshots ?? 65;
  const dribbling = attrs.Dribbling ?? 65;
  const flair = attrs.Flair ?? 65;
  const technique = attrs.Technique ?? 65;
  const finishing = attrs.Finishing ?? 65;
  const pace = attrs.Pace ?? 65;
  const crossing = attrs.Crossing ?? 65;
  const composure = attrs.Composure ?? 65;

  const isTier2 = Boolean(options?.isTier2Match || options?.shooterTier === 2);

  // Player flair multiplier: higher flair substantially boosts spectacle shot attempts
  const flairNorm = Math.max(-0.52, Math.min(1.15, (flair - 68) / 25));
  const flairHighMult = Math.max(0.26, 1 + flairNorm * 1.15);
  const flairTechMult = Math.max(0.45, 1 + flairNorm * 0.72);

  // Team tactical style multiplier: creative freedom & attacking intent enable flair expression
  const cfShift = (attProfile.creativeFreedom - 3) * 0.22;
  let styleBonus = 0;
  if (attStyle === 'Samba Football') styleBonus += 0.18;
  else if (attStyle === 'Park the Bus' || attStyle === 'Catenaccio' || attStyle === 'Route One') {
    styleBonus -= 0.12;
  }
  const tacticSpectacleMult = Math.max(
    0.4,
    1.0 + cfShift + styleBonus + (attProfile.runAtDefence ? 0.14 : 0) - (attProfile.lowBlock ? 0.2 : 0)
  );
  const boxPatientPenalty = attProfile.workBallIntoBox ? 0.84 : 1.0;

  const isAerial =
    height >= 186 ||
    heading >= 78 ||
    jumping >= 79 ||
    traits.includes('Aerial Titan');

  const rawWeights: Array<[GoalType, number]> = [
    ['Open Play', 28 + (finishing >= 78 ? 6 : 0)],
    [
      'Counter',
      8.5 +
        (attProfile.counterAttack ? 11 : 0) +
        (attStyle === 'Counter-Attack' ? 9 : 0) +
        (defProfile.defensiveLine >= 4 ? 4.5 : 0) +
        (traits.includes('Speed Merchant') ? 5.5 : 0),
    ],
    [
      'Header',
      8.5 +
        (isAerial ? 21 : 0) +
        (height >= 191 ? 9 : 0) +
        (attProfile.hitEarlyCrosses ? 10 : 0) +
        (attProfile.attackingWidth >= 4 ? 3 : 0) +
        (traits.includes('Aerial Titan') ? 11 : 0),
    ],
    [
      'Long Shot',
      (3.8 +
        (longshots >= 78 ? 8.5 : 0) +
        (traits.includes('Long-Range Cannon') ? 9.5 : 0) +
        (attProfile.shootOnSight ? 6 : 0) +
        (shotXg < 0.09 ? 8 : 0)) *
        (attProfile.workBallIntoBox ? 0.82 : 1.0),
    ],
    [
      'Curler',
      (2.4 +
        (technique >= 77 ? 6.5 : 0) +
        (traits.includes('Finesse Shot') ? 9 : 0) +
        (['LW', 'RW', 'CAM', 'LM', 'RM'].includes(shooter.position) ? 4 : 0)) *
        flairTechMult *
        (0.55 + 0.45 * tacticSpectacleMult),
    ],
    [
      'Near-Post Blast',
      4.2 +
        (finishing >= 80 && shotXg >= 0.14 ? 7 : 0) +
        (traits.includes('Clinical Finisher') ? 8 : 0),
    ],
    [
      'Volley',
      ((technique >= 78 ? 4.4 : 1.4) +
        (flair >= 76 ? 3.5 : 0) +
        (finishing >= 80 ? 2.6 : 0)) *
        flairHighMult *
        tacticSpectacleMult *
        boxPatientPenalty,
    ],
    [
      'Chip',
      ((flair >= 78 && composure >= 76 ? 4.2 : 0.9) +
        (traits.includes('Finesse Shot') ? 2.2 : 0)) *
        flairHighMult *
        tacticSpectacleMult,
    ],
    [
      'Tap-In',
      (attProfile.workBallIntoBox ? 11.5 : 6.2) +
        (shotXg >= 0.24 ? 11 : shotXg >= 0.16 ? 4 : 0) +
        (['ST', 'LW', 'RW'].includes(shooter.position) ? 4.5 : 0) +
        (attProfile.overlapUnderlap ? 2.5 : 0),
    ],
    [
      'Free Kick',
      ((traits.includes('Set-Piece Specialist') ? 7.5 : 2.1) +
        (technique >= 82 && longshots >= 78 ? 4.2 : 0)) *
        (0.8 + 0.2 * flairTechMult),
    ],
    [
      'Solo Run',
      ((traits.includes('Dribble Wizard') ? 4.8 : 1.0) +
        (dribbling >= 83 && pace >= 80 ? 3.2 : 0) +
        (attProfile.runAtDefence ? 3.2 : 0)) *
        flairHighMult *
        tacticSpectacleMult,
    ],
    [
      'Acrobatic',
      ((flair >= 80 && technique >= 78 ? 2.8 : 0.4) +
        (jumping >= 80 ? 1.3 : 0)) *
        flairHighMult *
        tacticSpectacleMult *
        boxPatientPenalty,
    ],
    [
      'Bicycle Kick',
      (flair >= 82 && jumping >= 78 && technique >= 78 ? 2.1 : 0.18) *
        flairHighMult *
        tacticSpectacleMult *
        boxPatientPenalty,
    ],
    [
      'Direct Corner',
      (traits.includes('Set-Piece Specialist') && crossing >= 84 && technique >= 84 ? 0.65 : 0.04) *
        flairTechMult *
        (0.65 + 0.35 * tacticSpectacleMult),
    ],
    // Penalty attempts ~0.65% of total shots (~0.14 attempts/match -> ~0.11 penalty goals/match at ~76% conversion)
    ['Penalty', 0.65],
  ];

  // Tier 2 leagues have far fewer flashy spectacle attempts (except long-range strikes)
  const tier2Mult: Partial<Record<GoalType, number>> = {
    'Bicycle Kick': 0.26,
    'Acrobatic': 0.32,
    'Direct Corner': 0.28,
    'Chip': 0.4,
    'Solo Run': 0.45,
    'Volley': 0.58,
    'Curler': 0.62,
    'Free Kick': 0.74,
    'Long Shot': 0.95,
    'Open Play': 1.12,
    'Header': 1.15,
    'Tap-In': 1.1,
    'Counter': 1.08,
    'Near-Post Blast': 1.08,
  };

  const weights: Array<[GoalType, number]> = rawWeights.map(([type, w]) => [
    type,
    isTier2 ? w * (tier2Mult[type] ?? 1.0) : w,
  ]);

  const total = weights.reduce((s, [, w]) => s + Math.max(0.01, w), 0);
  let roll = rng.uniform(0, total);
  for (const [type, w] of weights) {
    roll -= Math.max(0.01, w);
    if (roll <= 0) return type;
  }
  return 'Open Play';
}

export const selectSyncedGoalType = selectSyncedShotType;

/**
 * Adjusts per-shot xG & on-target probability based on the shot type so every shot classification
 * produces realistic conversion rates (e.g. Penalty ~76%, Tap-In ~30%+, Bicycle Kick ~6-8%, Long Shot ~5%).
 */
export function calibrateShotByType(
  shotType: GoalType,
  baseXg: number,
  baseOnTargetProb: number,
  shooter: Player
): { shotXg: number; onTargetProb: number } {
  const attrs = shooter.attributes || ({} as Player['attributes']);
  const comp = attrs.Composure ?? 65;
  const fin = attrs.Finishing ?? 65;
  const tech = attrs.Technique ?? 65;
  const longshots = attrs.Longshots ?? 65;
  const crossing = attrs.Crossing ?? 65;

  const clampNum = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

  switch (shotType) {
    case 'Penalty':
      return {
        shotXg: clampNum(0.73 + (comp - 65) * 0.002 + (fin - 65) * 0.001, 0.64, 0.85),
        onTargetProb: clampNum(0.84 + (comp - 65) * 0.002, 0.76, 0.92),
      };
    case 'Tap-In':
      return {
        shotXg: clampNum(Math.max(baseXg * 1.15, 0.22), 0.01, 0.65),
        onTargetProb: clampNum(baseOnTargetProb + 0.14, 0.35, 0.78),
      };
    case 'Near-Post Blast':
      return {
        shotXg: clampNum(baseXg * 1.08, 0.01, 0.65),
        onTargetProb: clampNum(baseOnTargetProb + 0.05, 0.25, 0.68),
      };
    case 'Counter':
      return {
        shotXg: clampNum(baseXg * 1.08, 0.01, 0.65),
        onTargetProb: clampNum(baseOnTargetProb + 0.04, 0.25, 0.66),
      };
    case 'Solo Run':
      return {
        shotXg: clampNum(baseXg * 1.06, 0.01, 0.65),
        onTargetProb: clampNum(baseOnTargetProb + 0.03, 0.25, 0.65),
      };
    case 'Chip':
      return {
        shotXg: clampNum(baseXg * 1.02, 0.01, 0.62),
        onTargetProb: clampNum(baseOnTargetProb - 0.02, 0.22, 0.60),
      };
    case 'Curler':
      return {
        shotXg: clampNum(baseXg * 0.96, 0.01, 0.62),
        onTargetProb: clampNum(baseOnTargetProb + 0.02, 0.24, 0.64),
      };
    case 'Header':
      return {
        shotXg: clampNum(baseXg * 0.95, 0.01, 0.60),
        onTargetProb: clampNum(baseOnTargetProb - 0.02, 0.24, 0.60),
      };
    case 'Volley':
      return {
        shotXg: clampNum(baseXg * 0.88, 0.01, 0.58),
        onTargetProb: clampNum(baseOnTargetProb - 0.04, 0.22, 0.58),
      };
    case 'Free Kick':
      return {
        shotXg: clampNum(0.055 + (tech - 65) * 0.001 + (longshots - 65) * 0.0008, 0.032, 0.125),
        onTargetProb: clampNum(0.36 + (tech - 65) * 0.0025, 0.25, 0.54),
      };
    case 'Long Shot':
      return {
        shotXg: clampNum(baseXg * 0.76, 0.01, 0.42),
        onTargetProb: clampNum(baseOnTargetProb - 0.07, 0.20, 0.52),
      };
    case 'Acrobatic':
      return {
        shotXg: clampNum(baseXg * 0.76, 0.01, 0.50),
        onTargetProb: clampNum(baseOnTargetProb - 0.06, 0.20, 0.52),
      };
    case 'Bicycle Kick':
      return {
        shotXg: clampNum(baseXg * 0.66, 0.01, 0.45),
        onTargetProb: clampNum(baseOnTargetProb - 0.09, 0.18, 0.48),
      };
    case 'Direct Corner':
      return {
        shotXg: clampNum(0.028 + (crossing - 65) * 0.0005, 0.018, 0.055),
        onTargetProb: clampNum(0.22 + (tech - 65) * 0.002, 0.14, 0.36),
      };
    case 'Open Play':
    default:
      return {
        shotXg: baseXg,
        onTargetProb: baseOnTargetProb,
      };
  }
}

const GOAL_TYPE_SPECTACLE: Record<GoalType, number> = {
  'Bicycle Kick': 34,
  'Direct Corner': 32,
  'Acrobatic': 28,
  'Solo Run': 27,
  'Volley': 22,
  'Long Shot': 20,
  'Chip': 19,
  'Curler': 16,
  'Free Kick': 16,
  'Near-Post Blast': 11,
  'Header': 10,
  'Counter': 9,
  'Open Play': 6,
  'Tap-In': 2,
  'Penalty': 1,
};

export function computeGoalPuskasScore(params: {
  goalType: GoalType;
  competition: string;
  stage?: string;
  scorerOvr: number;
  scorerFlair: number;
  defendersBeatenCount: number;
  bestDefenderOvr?: number;
  minute: number;
  isClutch: boolean;
  shotXg: number;
}): number {
  const {
    goalType,
    competition,
    stage = '',
    scorerOvr,
    scorerFlair,
    defendersBeatenCount,
    bestDefenderOvr = 75,
    minute,
    isClutch,
    shotXg,
  } = params;

  const compLower = competition.toLowerCase();
  const stageLower = stage.toLowerCase();
  let stageMult = 1.0;
  if (compLower.includes('world cup')) stageMult = 1.38;
  else if (compLower.includes('champions cup') && !compLower.includes('2nd')) stageMult = 1.3;
  else if (compLower.includes('cwc') || compLower.includes('club world')) stageMult = 1.28;
  else if (compLower.includes('nations') || compLower.includes('allover')) stageMult = 1.18;

  if (stageLower.includes('final')) stageMult += 0.22;
  else if (stageLower.includes('semi')) stageMult += 0.14;
  else if (stageLower.includes('quarter')) stageMult += 0.08;

  const base = GOAL_TYPE_SPECTACLE[goalType] ?? 8;
  const skillBonus = (scorerFlair - 70) * 0.22 + Math.max(0, scorerOvr - 75) * 0.18;
  const dribbleBonus = defendersBeatenCount * 3.8 + (bestDefenderOvr >= 86 ? 5 : bestDefenderOvr >= 82 ? 2.5 : 0);
  const clutchBonus = isClutch ? 6 : minute >= 85 ? 3 : 0;
  const lowXgBonus = shotXg < 0.08 ? 5 : shotXg < 0.15 ? 2.5 : 0;

  return Number(((base + skillBonus + dribbleBonus + clutchBonus + lowXgBonus) * stageMult).toFixed(1));
}

function buildIconicGoalNarrative(params: {
  scorerName: string;
  scorerClub: string;
  opponent: string;
  season: number;
  week: number;
  minute: number;
  competition: string;
  stage: string;
  scoreline: string;
  goalType: GoalType;
  defendersBeaten: Array<{ name: string; ovr: number; pos: string }>;
  bestDefender?: { name: string; ovr: number; pos: string } | null;
  rng: RNG;
}): string {
  const {
    scorerName,
    scorerClub,
    opponent,
    season,
    week,
    minute,
    competition,
    stage,
    scoreline,
    goalType,
    defendersBeaten,
    bestDefender,
    rng,
  } = params;

  const stagePart = stage ? `${competition} (${stage})` : competition;
  const defenderList = defendersBeaten.map((d) => d.name).join(', ');
  const bestNote = bestDefender
    ? bestDefender.ovr >= 88
      ? ` Among those left trailing was ${bestDefender.name} (${bestDefender.ovr} OVR), widely regarded as one of the finest defenders of the ${season} era.`
      : bestDefender.ovr >= 83
        ? ` The sequence included breezing past ${bestDefender.name}, one of ${opponent}'s premier defenders.`
        : ''
    : '';

  if (goalType === 'Solo Run' || defendersBeaten.length >= 3) {
    return `A goal destined to live in football folklore: in ${season} (Wk ${week}) against ${opponent} in ${stagePart}, ${scorerName} picked up possession and wove past ${defendersBeaten.length} ${opponent} defenders (${defenderList}) before burying a breathtaking ${goalType.toLowerCase()} in the ${minute}' minute (${scoreline}).${bestNote}`;
  }

  if (goalType === 'Bicycle Kick' || goalType === 'Acrobatic' || goalType === 'Volley') {
    const templates = [
      `An unforgettable ${season} moment (${stagePart}, Wk ${week}): rising high above ${defenderList || opponent + "'s backline"} in the ${minute}' minute, ${scorerName} unleashed an audacious ${goalType.toLowerCase()} for ${scorerClub} against ${opponent} (${scoreline}).${bestNote}`,
      `Pure stadium disbelief in ${season}: in the ${minute}' minute of ${scorerClub} vs ${opponent} (${stagePart}, Wk ${week}), ${scorerName} met the ball in mid-air for a sensational ${goalType.toLowerCase()} past ${defenderList || 'a stunned defence'}.${bestNote}`,
    ];
    return rng.choice(templates);
  }

  if (goalType === 'Direct Corner' || goalType === 'Free Kick' || goalType === 'Long Shot' || goalType === 'Curler') {
    return `A strike replayed for decades: during ${season}'s ${stagePart} clash against ${opponent} (Wk ${week}, ${minute}'), ${scorerName} left ${defenderList || opponent} helpless with a blistering ${goalType.toLowerCase()} into the top corner (${scoreline}).${bestNote}`;
  }

  return `A signature ${season} triumph: in Wk ${week} of ${stagePart}, ${scorerName} produced an iconic ${goalType.toLowerCase()} in the ${minute}' minute for ${scorerClub} against ${opponent}, outfoxing ${defenderList || 'the backline'} (${scoreline}).${bestNote}`;
}

/**
 * Rare full Iconic Goal documentation generator.
 * Heavily favors Tier 1 clubs, elite players, and major stages (Champions Cup, CWC, World Cup, Finals).
 */
export function maybeCreateIconicGoalDocumentation(params: {
  shooter: Player;
  scorerClub: string;
  opponent: string;
  scorerTier: 1 | 2 | 'INTL';
  goalType: GoalType;
  minute: number;
  shotXg: number;
  isClutch: boolean;
  ctx: GoalDocumentationContext;
  rng: RNG;
}): IconicGoalRecord | null {
  const {
    shooter,
    scorerClub,
    opponent,
    scorerTier,
    goalType,
    minute,
    shotXg,
    isClutch,
    ctx,
    rng,
  } = params;

  const compLower = ctx.competition.toLowerCase();
  const stageLower = (ctx.stage || '').toLowerCase();

  const isMajorStage =
    compLower.includes('world cup') ||
    compLower.includes('champions cup') && !compLower.includes('2nd') ||
    compLower.includes('cwc') ||
    compLower.includes('club world') ||
    stageLower.includes('final') ||
    stageLower.includes('semi');

  // Spectacular goal types are far more likely to trigger folklore documentation
  const spectacularTypes: GoalType[] = [
    'Bicycle Kick',
    'Direct Corner',
    'Acrobatic',
    'Solo Run',
    'Volley',
    'Long Shot',
    'Chip',
    'Curler',
    'Free Kick',
  ];
  const isSpectacular = spectacularTypes.includes(goalType);
  if (goalType === 'Penalty' || goalType === 'Tap-In') {
    // Only ultra-rare last-minute Champions/WC Final drama
    if (!(isMajorStage && stageLower.includes('final') && isClutch)) return null;
  }

  // Very rare base chance (~0.18% for routine league goals, rising to ~2.8%-4.5% for major stage Tier 1 wonder-goals)
  let prob = 0.0014;
  if (scorerTier === 1 || scorerTier === 'INTL') prob *= 2.4;
  else prob *= 0.35; // Tier 2 rarely gets full folklore unless extraordinary
  if (isMajorStage) prob *= 3.2;
  if (stageLower.includes('final')) prob *= 2.1;
  if (ctx.isDerby) prob *= 1.65;
  if (isSpectacular) prob *= 3.0;
  if (goalType === 'Bicycle Kick' || goalType === 'Direct Corner' || goalType === 'Solo Run') prob *= 1.9;
  if (shooter.overall >= 88) prob *= 1.85;
  else if (shooter.overall >= 83) prob *= 1.3;
  if (isClutch) prob *= 1.45;

  // Hard cap so even a World Cup Final Bicycle Kick remains special
  prob = Math.min(0.11, prob);
  if (rng.random() >= prob) return null;

  // Identify real opponent defenders on pitch / in squad
  const defCandidates = [...(ctx.defLineup || []), ...(ctx.defLeaguePlayers || [])]
    .filter((p) => ['CB', 'LB', 'RB', 'CDM'].includes(p.position))
    .reduce<Player[]>((acc, cur) => {
      if (!acc.some((x) => x.id === cur.id || x.name === cur.name)) acc.push(cur);
      return acc;
    }, []);

  const beatenCount =
    goalType === 'Solo Run'
      ? rng.randint(3, 5)
      : isSpectacular
        ? rng.randint(2, 4)
        : rng.randint(1, 3);

  const pool = [...defCandidates];
  rng.shuffle(pool);
  const beatenPlayers = pool.slice(0, Math.min(beatenCount, pool.length));
  const bestDef =
    beatenPlayers.length > 0
      ? [...beatenPlayers].sort((a, b) => (b.overall ?? 70) - (a.overall ?? 70))[0]
      : null;

  const scoreline = `${ctx.homeScore}-${ctx.awayScore}`;
  const puskasScore = computeGoalPuskasScore({
    goalType,
    competition: ctx.competition,
    stage: ctx.stage,
    scorerOvr: shooter.overall,
    scorerFlair: shooter.attributes?.Flair ?? 75,
    defendersBeatenCount: beatenPlayers.length,
    bestDefenderOvr: bestDef?.overall ?? 75,
    minute,
    isClutch,
    shotXg,
  });

  const narrative = buildIconicGoalNarrative({
    scorerName: shooter.name,
    scorerClub,
    opponent,
    season: ctx.season,
    week: ctx.week,
    minute,
    competition: ctx.competition,
    stage: ctx.stage || '',
    scoreline,
    goalType,
    defendersBeaten: beatenPlayers.map((d) => ({ name: d.name, ovr: d.overall, pos: d.position })),
    bestDefender: bestDef ? { name: bestDef.name, ovr: bestDef.overall, pos: bestDef.position } : null,
    rng,
  });

  return {
    id: `iconic_${ctx.season}_${ctx.week}_${shooter.id}_${minute}_${Math.random().toString(36).slice(2, 6)}`,
    season: ctx.season,
    week: ctx.week,
    competition: ctx.competition,
    stage: ctx.stage || (ctx.league ? `${ctx.league} Matchday` : 'Tournament'),
    league: ctx.league ?? null,
    minute,
    scorerId: shooter.id,
    scorerName: shooter.name,
    scorerClub,
    scorerPos: shooter.position,
    scorerOvr: shooter.overall,
    scorerTier,
    opponent,
    isNationMatch: ctx.isNationMatch,
    homeTeam: ctx.homeTeam,
    awayTeam: ctx.awayTeam,
    scoreline,
    goalType,
    defendersBeatenCount: beatenPlayers.length,
    defendersBeatenNames: beatenPlayers.map((d) => d.name),
    bestDefenderBeaten: bestDef
      ? { name: bestDef.name, ovr: bestDef.overall, pos: bestDef.position, club: opponent }
      : null,
    narrative,
    puskasScore,
  };
}

export function computeSeasonPuskasAward(
  state: StateFile,
  matchesDb: MatchesDatabase | null | undefined,
  live?: LiveSeasonSchedule | null
): { winner: PuskasContender | null; top5: PuskasContender[] } {
  const season = state.meta?.year || 2026;
  const playerMap = new Map<string, { player: Player; club: string; league: string }>();
  for (const [lgCode, lg] of Object.entries(state.players || {})) {
    for (const [clubName, club] of Object.entries(lg.clubs || {})) {
      for (const p of club.players || []) {
        playerMap.set(p.name, { player: p, club: clubName, league: lgCode });
        playerMap.set(p.id, { player: p, club: clubName, league: lgCode });
      }
    }
  }

  const candidates: PuskasContender[] = [];
  const seenKeys = new Set<string>();

  // 1. Prioritize all documented Iconic Goals from this season
  const iconicPool: IconicGoalRecord[] = [
    ...(live?.iconicGoals || []),
    ...(state.iconic_goals || []).filter((g) => g.season === season),
  ];

  for (const ig of iconicPool) {
    if (ig.season !== season) continue;
    const key = `${ig.scorerName}_${ig.minute}_${ig.homeTeam}_${ig.awayTeam}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);

    candidates.push({
      rank: 0,
      goalId: ig.id,
      playerId: ig.scorerId,
      playerName: ig.scorerName,
      club: ig.scorerClub,
      league: ig.league || playerMap.get(ig.scorerName)?.league || 'Global',
      position: ig.scorerPos,
      opponent: ig.opponent,
      competition: ig.competition,
      stage: ig.stage,
      season: ig.season,
      week: ig.week,
      minute: ig.minute,
      scoreline: ig.scoreline,
      goalType: ig.goalType,
      defendersBeatenCount: ig.defendersBeatenCount,
      bestDefenderBeatenName: ig.bestDefenderBeaten?.name || null,
      puskasScore: ig.puskasScore + 6, // Iconic folklore bonus
      narrative: ig.narrative,
      aiFolklore: ig.aiFolklore,
    });
  }

  // 2. Scan match events from MatchesDatabase for high-spectacle goals so there is ALWAYS a rich Top 5
  const scanMatch = (
    m: Omit<Partial<MatchResult>, 'pens'> & {
      h?: string;
      a?: string;
      home?: string;
      away?: string;
      sc?: string;
      score?: string;
      ev?: MatchResult['ev'];
      week?: number;
      pens?: { H: number; A: number } | null;
    },
    competition: string,
    stage: string,
    leagueCode: string
  ) => {
    const home = m.h || m.home || '';
    const away = m.a || m.away || '';
    const sc = m.sc || m.score || '0-0';
    const wk = m.week || 15;
    for (const ev of m.ev || []) {
      if (ev[1] !== 'G') continue;
      const min = ev[0];
      const side = ev[2];
      const scorerName = ev[3];
      const gType = (ev[5] || 'Open Play') as GoalType;
      if (gType === 'Penalty' || gType === 'Tap-In' || gType === 'Open Play') continue;

      const key = `${scorerName}_${min}_${home}_${away}`;
      if (seenKeys.has(key)) continue;

      const found = playerMap.get(scorerName);
      const club = side === 'H' ? home : away;
      const opponent = side === 'H' ? away : home;
      const p = found?.player;
      const score = computeGoalPuskasScore({
        goalType: gType,
        competition,
        stage,
        scorerOvr: p?.overall ?? 78,
        scorerFlair: p?.attributes?.Flair ?? 74,
        defendersBeatenCount: gType === 'Solo Run' ? 3 : gType === 'Bicycle Kick' || gType === 'Acrobatic' ? 2 : 1,
        minute: min,
        isClutch: min >= 82,
        shotXg: gType === 'Long Shot' || gType === 'Direct Corner' ? 0.06 : 0.14,
      });

      if (score < 22) continue;
      seenKeys.add(key);

      candidates.push({
        rank: 0,
        playerId: p?.id,
        playerName: scorerName,
        club,
        league: found?.league || leagueCode,
        position: p?.position || 'FWD',
        opponent,
        competition,
        stage,
        season,
        week: wk,
        minute: min,
        scoreline: sc,
        goalType: gType,
        defendersBeatenCount: gType === 'Solo Run' ? 3 : 1,
        puskasScore: score,
        narrative: `${scorerName} struck a sensational ${gType.toLowerCase()} in the ${min}' minute for ${club} against ${opponent} in ${competition}${stage ? ` (${stage})` : ''} (${sc}).`,
      });
    }
  };

  if (matchesDb) {
    for (const [lgCode, lgData] of Object.entries(matchesDb.leagues || {})) {
      (lgData.weeks || []).forEach((wkMatches, idx) => {
        for (const m of wkMatches) {
          scanMatch(m, `${lgData.name}`, `MW ${idx + 1}`, lgCode);
        }
      });
    }
    for (const dc of Object.values(matchesDb.domestic_cups || {})) {
      for (const [rnd, ms] of Object.entries(dc.rounds || {})) {
        for (const m of ms) scanMatch(m, dc.name, rnd, dc.tier1Code);
      }
    }
    if (matchesDb.champions_cup) {
      for (const ms of Object.values(matchesDb.champions_cup.group_results || {})) {
        for (const m of ms as MatchResult[]) scanMatch(m, 'Champions Cup', 'Group Stage', 'EU');
      }
      for (const m of matchesDb.champions_cup.semis || []) scanMatch(m, 'Champions Cup', 'Semi-Finals', 'EU');
      if (matchesDb.champions_cup.final) scanMatch(matchesDb.champions_cup.final, 'Champions Cup', 'Final', 'EU');
    }
    if (matchesDb.world_cup) {
      for (const [rnd, ms] of Object.entries(matchesDb.world_cup.knockout || {})) {
        for (const m of ms || []) scanMatch(m, 'FIFA World Cup', rnd, 'INTL');
      }
    }
  } else if (live?.thisWeekMatches) {
    for (const item of live.thisWeekMatches) {
      scanMatch(item.match, item.competition, '', item.league || 'Global');
    }
  }

  candidates.sort((a, b) => b.puskasScore - a.puskasScore);
  const top5 = candidates.slice(0, 5).map((c, idx) => ({ ...c, rank: idx + 1 }));
  return { winner: top5[0] || null, top5 };
}
