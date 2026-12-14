import {
  ATT_SLOT_COEF,
  DEF_SHIELD_COEF,
  ET_SHOT_SCALE,
  ET_XG_FATIGUE,
  EXTRA_TIME_MINUTES,
  FAST_DECLINE_ATTRS,
  FORMATIONS,
  GEN_GK_ATTRS,
  GEN_STYLE_MODS,
  GK_ATTRS,
  GK_TRAITS,
  HEIGHT_RANGE,
  HOME_POSSESSION,
  HOME_SHOT_BOOST,
  HOME_XG_BOOST,
  LEAGUE_HOME_NAT,
  LEAGUE_POS_BASE_PRIZE_MLN,
  MATCH_MINUTES,
  MAX_GENERATIONAL_PLAYERS,
  MAX_SQUAD_BUY,
  MAX_SUBSTITUTIONS,
  MID_SLOT_COEF,
  MIN_DEPTH,
  NEWGEN_POT_ACADEMY,
  NEWGEN_POT_BASE,
  NEWGEN_POT_REP,
  NEWGEN_POT_SIGMA,
  NEWGEN_WONDERKID_CHANCE,
  NON_DEV_ATTRS,
  OUTFIELD_TRAITS,
  PHYSICAL_ATTRS,
  POSITION_COMPAT,
  POSSESSION_SLOPE,
  SHOT_ATT_SLOPE,
  SHOT_BASE,
  SHOT_MID_SLOPE,
  SHOT_NOISE,
  SIM_VERSION,
  SQUAD_POSITIONS,
  STARTER_NEED,
  STYLE_FORMS,
  STYLE_MODS,
  TIER1_TO_TIER2_MAP,
  XG_DEF_SLOPE,
  classifyDnaFamily,
  computeDeterministicAdaptability,
  deriveManagerTacticalDNA,
  getAggressiveDnaShift,
  getLeagueTier,
  getLeagueWealthTier,
  getPairedLeague,
  getProtectLeadDnaShift,
  getRedCardTenManFormation,
  getTacticalProfile,
  getUnderdogPreMatchShift,
  isAdjacentRoleEquivalent,
  isNaturalWingEquivalent,
  isRedundantClubTrainedRole,
  isTier2League,
  registerCustomFormation,
  registerCustomTacticalStyle,
  resolveFormationSlots,
} from './constants';
import { computeGoldenBoyAndTots } from './awardsExtra';
import { computeBallonDorFromState } from './ballonDor';
import { simulateCustomCup } from './cupSimulator';
import { buildYearbookDigest, computePreSeasonPredictions, renderYearbookText } from './digest';
import {
  PRESEASON_END_WEEK,
  PRESEASON_START_WEEK,
  generatePreSeasonFriendlies,
} from './preseason';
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
  blankCareerInternationalStats,
  blankCareerStats,
  blankCompetitionStats,
  blankSeasonInternationalStats,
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
  generateFreeAgentPool,
  getMarketValuationBreakdown,
  marketValue,
  migrateState,
  pickNameWithNationality,
  playerAvgRating,
  recalculatePlayerMarketValue,
  roleFor,
  rollBackupPosition,
} from './generator';
import {
  buildYear1CycleSnapshots,
  ensureNationsInitialized,
  finalizeInternationalCycle,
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
  getActiveLeadershipOnPitch,
  getMatchRivalryInfo,
  recordDerbyMatchResult,
  seedClubHistoricRivalries,
  updateDynamicRivalries,
} from './leadership';
import { simulateAllDomesticCupsSeason } from './domesticCup';
import {
  calibrateShotByType,
  computeSeasonPuskasAward,
  maybeCreateIconicGoalDocumentation,
  selectSyncedShotType,
  type GoalDocumentationContext,
} from './goalDocumentation';
import { addShotTypeCount, mergeShotTypeMaps } from '../utils/shotTypeHelpers';
import {
  evaluateWinterLoanRecalls,
  resolveEndOfSeasonLoans,
  runLoanMarketWindow,
} from './loanEngine';
import {
  buildAllClubBlueprints,
  ensureUniverseManagers,
  runEndOfSeasonManagerLifecycle,
} from './managerAI';
import { RNG } from './rng';
import {
  applyCompletedTrainingTask,
  autoScheduleClubTrainingTasks,
  evaluateAndPruneLostTraits,
  syncTraitsForGeneratedPlayer,
} from './traitsAndTraining';
import type {
  AlloverLeagueSeasonData,
  ChampionsAwards,
  ChampionsData,
  ChampionsKnockoutMatch,
  Club,
  CupData,
  CustomCupTemplate,
  DynamicCupData,
  GoalType,
  HistoricalHattrickRecord,
  IconicGoalRecord,
  LeagueEntry,
  LoanAgreementRecord,
  ManagerPlayerPlan,
  ManagerSeasonBlueprint,
  MatchesDatabase,
  MatchEventTuple,
  MatchResult,
  NationsLeagueSeasonData,
  Player,
  PlayerMoraleDriver,
  PromotionRelegationSummary,
  PuskasContender,
  RejectedTransferRecord,
  RepChangeEntry,
  RetiredPlayer,
  RetirementReason,
  SeasonAwardWinnersSummary,
  SeasonStats,
  ShotTypeEntry,
  StandingRow,
  StateFile,
  TacticalProfile,
  TransferRecord,
  WorldCupData,
  WorldHealthStats,
  YearbookDigest,
} from '../types/gcff';

export interface SimResult {
  state: StateFile;
  matchesDb: MatchesDatabase;
  digest: YearbookDigest;
  yearbookText: string;
}

export type SimProgressCallback = (stage: string, pct: number) => void;

export function playerKey(p: Player): string {
  return p.id || p.name;
}

export function adjustMorale(club: Club, delta: number) {
  const cur = club.morale ?? 75.0;
  club.morale = Math.round(clampFloat(cur + delta, 45.0, 100.0) * 10) / 10;
}

function computeShotXg(
  shooter: Player,
  gkAttr: number,
  defPressure = 0.0,
  oppDefPositioning = 65,
  oppGkReflexes = 65
): number {
  const attrs = shooter.attributes;
  const traits = shooter.traits || [];
  const pos = shooter.position;
  const fin = attrs.Finishing ?? 65;
  const ls = attrs.Longshots ?? 65;
  const comp = attrs.Composure ?? 65;
  const otb = attrs.Off_the_Ball ?? 65;
  const moral = attrs.Moral ?? 75;
  const hdg = attrs.Heading ?? 60;
  const jmp = attrs.Jumping_Reach ?? 60;

  // Defenders get most chances via corners & set-piece headers where aerial ability replaces foot finishing
  let effectiveFin = fin;
  if (pos === 'CB') {
    const aerialSkill = hdg * 0.72 + jmp * 0.28;
    effectiveFin = Math.max(fin, aerialSkill * 0.94);
  } else if (pos === 'LB' || pos === 'RB') {
    const aerialSkill = hdg * 0.65 + jmp * 0.35;
    effectiveFin = Math.max(fin, fin * 0.6 + aerialSkill * 0.4);
  } else if (pos === 'GK') {
    // Ultra-rare GK forward rush / stoppage-time corner header
    effectiveFin = Math.max(fin, 52 + (hdg + jmp) * 0.14);
  }

  let base =
    0.065 +
    (effectiveFin - 65) * 0.002 +
    (otb - 65) * 0.0011 +
    (comp - 65) * 0.0007 +
    (moral - 75) * 0.00045 -
    (gkAttr - 65) * 0.0021 -
    (oppGkReflexes - 65) * 0.0011 -
    (oppDefPositioning - 65) * 0.0009 -
    defPressure;
  if (pos === 'CB') base += 0.012;
  if (traits.includes('Clinical Finisher')) base += 0.035;
  if (traits.includes('Finesse Shot')) base += 0.02;
  if (traits.includes('Long-Range Cannon')) base += Math.max(0.0, (ls - 70) * 0.001);
  if (pos === 'CB' && traits.includes('Aerial Titan')) base += 0.015;
  return Math.max(0.015, Math.min(0.48, base));
}

export function physCurve(age: number): number {
  if (age <= 18) return 6;
  if (age <= 20) return 4;
  if (age <= 22) return 2;
  if (age <= 24) return 1;
  if (age <= 26) return 0;
  if (age <= 28) return -1;
  if (age <= 30) return -2;
  if (age <= 32) return -4;
  if (age <= 34) return -6;
  return -10;
}

export function gkCurve(age: number): number {
  if (age <= 21) return 4;
  if (age <= 25) return 3;
  if (age <= 29) return 2;
  if (age <= 32) return 1;
  if (age <= 35) return 0; // Goalkeeper attributes decline significantly later than outfielders
  if (age <= 37) return -1;
  if (age <= 39) return -2;
  return -4;
}

export function positionGrowthWeight(pos: string, attr: string): number {
  const isAtt = pos === 'ST' || pos === 'LW' || pos === 'RW';
  const isCam = pos === 'CAM';
  const isDef = pos === 'CB' || pos === 'LB' || pos === 'RB' || pos === 'CDM';
  const isMid = pos === 'CM' || pos === 'LM' || pos === 'RM';
  const isWide = pos === 'LW' || pos === 'RW' || pos === 'LB' || pos === 'RB' || pos === 'LM' || pos === 'RM';

  if (attr === 'Tackling') {
    if (isAtt) return 0.18;
    if (isCam) return 0.34;
    if (isMid) return 0.78;
    if (isDef) return 1.24;
    return 0.2;
  }
  if (attr === 'Positioning') {
    if (isDef || pos === 'GK') return 1.22;
    if (isMid || isCam) return 1.02;
    return 0.82;
  }
  if (attr === 'Off_the_Ball') {
    if (isAtt || isCam) return 1.25;
    if (isMid) return 0.96;
    if (pos === 'LB' || pos === 'RB') return 0.76;
    if (pos === 'CB' || pos === 'CDM') return 0.42;
    return 0.15;
  }
  if (attr === 'Workrate') {
    if (pos === 'CDM' || pos === 'CM' || pos === 'LB' || pos === 'RB' || pos === 'LM' || pos === 'RM') return 1.2;
    if (pos === 'GK') return 0.7;
    return 0.96;
  }
  if (attr === 'Finishing' || attr === 'Longshots') {
    if (isAtt || isCam) return 1.2;
    if (isMid) return 0.9;
    if (pos === 'CB') return 0.32;
    if (isDef) return 0.58;
    return 0.15;
  }
  if (attr === 'Heading') {
    if (pos === 'CB' || pos === 'ST') return 1.2;
    if (isDef) return 0.95;
    return 0.7;
  }
  if (attr === 'Crossing') {
    if (isWide) return 1.24;
    if (pos === 'CB' || pos === 'ST') return 0.48;
    return 0.82;
  }
  if (attr === 'Passing' || attr === 'Vision') {
    if (isMid || isCam || pos === 'CDM') return 1.18;
    if (isAtt) return 0.92;
    return 0.84;
  }
  return 1.0;
}

function progressPlayer(
  p: Player,
  rng: RNG,
  season: number,
  clubName: string,
  club?: Club,
  wealthTier = 1.05,
  isTier2 = false,
  prevSeasonStats?: SeasonStats,
  techBaseYear = DEFAULT_TECH_BASE_YEAR
) {
  const cur = p.overall;
  if (cur > (p.peak_overall ?? 0)) {
    p.peak_overall = cur;
    p.peak_overall_year = season - 1;
    p.peak_club = p.peak_club ?? clubName;
  }

  p.age += 1;
  const age = p.age;
  const initialPot = p.potential ?? cur;
  const gap = initialPot - cur;
  const dev = getClubDevelopmentProfile(club, p.position, season, techBaseYear);
  const playerPlan = club?.manager?.season_plan?.playerPlans?.find(
    (pp) => pp.playerId === p.id || pp.playerName === p.name
  );
  const hasActiveMentor = Boolean(
    (p.mentored_by?.mentorId &&
      club?.players?.some(
        (cp) =>
          (cp.id === p.mentored_by!.mentorId || cp.name === p.mentored_by!.mentorName) &&
          !cp.career_ending_injury
      )) ||
      (playerPlan?.action === 'SUCCESSION_HEIR' &&
        playerPlan.successionPair &&
        club?.players?.some(
          (cp) => cp.name === playerPlan.successionPair!.counterpartName && !cp.career_ending_injury
        ))
  );
  const isFastTrackPlayed = Boolean(
    playerPlan?.action === 'WONDERKID_FAST_TRACK' && (prevSeasonStats?.apps ?? 0) >= 10
  );
  const isTwilightPreservation = Boolean(playerPlan?.action === 'TWILIGHT_MENTOR' && age >= 29);

  let base: number;
  if (age <= 17) base = 6;
  else if (age <= 19) base = 4;
  else if (age <= 21) base = 3;
  else if (age <= 23) base = 2;
  else if (age <= 25) base = 1;
  else if (age <= 27) base = 0;
  else if (age <= 29) base = p.position === 'GK' ? 1 : -1;
  else if (age <= 31) base = p.position === 'GK' ? 0 : -2;
  else if (age <= 33) base = p.position === 'GK' ? 0 : -3;
  else if (age === 34) base = p.position === 'GK' ? 0 : -4;
  else if (age === 35) base = p.position === 'GK' ? -1 : -6;
  else if (p.position === 'GK') base = age <= 38 ? -2 : -4;
  else base = age <= 37 ? -7 : -8;

  if (base > 0) {
    if (gap <= 0) base = Math.max(0, Math.floor(base / 3));
    else if (gap <= 2) base = Math.max(1, Math.floor(base / 2));
    // Scale positive youth development by Academy, Training Complex, Positional Coaches, and Mentorship/Fast-Track plans
    const planSpeedMult = hasActiveMentor ? 1.18 : isFastTrackPlayed ? 1.12 : 1.0;
    const devSpeed = dev.academySpeedMult * dev.trainingSpeedMult * dev.coachMultiplier * planSpeedMult;
    const scaled = base * devSpeed;
    const floorVal = Math.floor(scaled);
    base = floorVal + (rng.random() < scaled - floorVal ? 1 : 0);
  } else if (base < 0 && age >= 27 && age <= 32) {
    // Training complex + Mental coaches + veteran preservation plan soften early physical decline slightly
    const mitigation = Math.min(0.55, dev.declineMitigation + (isTwilightPreservation ? 0.08 : 0));
    base = Math.round(base * (1 - mitigation));
  }
  if (cur >= 92 && base > 0) base = Math.max(0, base - 3);
  else if (cur >= 88 && base > 0) base = Math.max(0, base - 2);

  // Rare positional coach + veteran mentorship potential breakthrough (+1..+2) without exceeding non-Generational ceiling or 99
  const breakthroughChance =
    dev.breakthroughPotChance + (hasActiveMentor ? 0.04 : isFastTrackPlayed ? 0.02 : 0);
  if (age <= 22 && breakthroughChance > 0 && rng.random() < breakthroughChance) {
    const potCap = p.squad_role === 'Generational' ? 99 : 91;
    if (initialPot < potCap) {
      const bump = rng.random() < 0.2 ? 2 : 1;
      p.potential = Math.min(potCap, initialPot + bump);
      const matchedCoach = (club?.coaches || []).find((c) =>
        (c.specialties || []).some((sp) => coachMatchesPosition(sp, p.position))
      );
      if (matchedCoach) matchedCoach.players_developed = (matchedCoach.players_developed || 0) + 1;
    }
  }

  const effectivePotential = p.potential ?? initialPot;
  const clubCeilingCap = Math.max(cur, Math.min(effectivePotential, dev.clubPotentialCeiling));
  const ovrD = base + rng.randint(-2, 2);
  p.overall = clamp(cur + ovrD, 55, 99);
  if (p.overall > clubCeilingCap) p.overall = clubCeilingCap;

  if (p.overall >= (p.peak_overall ?? 0)) {
    p.peak_overall = p.overall;
    p.peak_overall_year = season;
    p.peak_club = clubName;
  }

  // Potential decays once the player has reached/passed their peak ceiling and enters age decline
  const reachedPeak = (p.peak_overall ?? cur) >= effectivePotential - 2 || cur >= effectivePotential - 2;
  const isAgeDeclining = age >= 27 && p.overall < cur;
  let nextPot = effectivePotential;
  if (age >= (p.position === 'GK' ? 34 : 31)) {
    nextPot = p.overall;
  } else if (isAgeDeclining && (reachedPeak || age >= 29)) {
    const drop = cur - p.overall;
    nextPot = Math.max(
      p.overall,
      effectivePotential - Math.max(drop, Math.ceil((effectivePotential - p.overall) * 0.6))
    );
  }
  p.potential = clamp(Math.max(p.overall, nextPot), 55, 99);

  const phys = physCurve(age);
  const gk = gkCurve(age);
  const isOutfielder = p.position !== 'GK';
  for (const [attr, val] of Object.entries(p.attributes)) {
    // Hard rule: Moral is NOT tied to standard physical/OVR growth curves
    if (NON_DEV_ATTRS.has(attr)) continue;

    // Hard rule: Goalkeeper attributes NEVER grow for non-goalkeepers
    if (isOutfielder && GK_ATTRS.has(attr)) {
      const slightDecay = age >= 35 ? rng.randint(-2, 0) : 0;
      p.attributes[attr] = clamp(Math.min(val, val + slightDecay), 5, 99);
      continue;
    }

    let d: number;
    if (GK_ATTRS.has(attr)) d = gk;
    else if (PHYSICAL_ATTRS.has(attr) || FAST_DECLINE_ATTRS.has(attr)) d = Math.round((phys + ovrD) * 0.55);
    else d = ovrD;

    d += rng.randint(-2, 2);

    if (d > 0) {
      const posW = positionGrowthWeight(p.position, attr);
      const coachW = getCoachAttributeGrowthMult(club, attr);
      const scaledPos = d * posW * coachW;
      d = Math.floor(scaledPos) + (rng.random() < scaledPos - Math.floor(scaledPos) ? 1 : 0);
    } else if (d < 0 && FAST_DECLINE_ATTRS.has(attr) && age >= 28) {
      // Stamina, Tempo, Pace, Acceleration, Dribbling, Workrate erode faster as age progresses
      const accelMult = age >= 33 ? 1.75 : age >= 30 ? 1.55 : 1.35;
      d = Math.round(d * accelMult);
    }

    if (GK_ATTRS.has(attr) && p.position === 'GK' && age <= 34 && d < 0) {
      // Late GK decline: keep GK attributes insulated before age 35
      d = rng.random() < 0.35 ? -1 : 0;
    }

    if (
      hasActiveMentor &&
      (attr === 'Positioning' || attr === 'Composure' || attr === 'Vision' || attr === 'Passing') &&
      d >= 0 &&
      rng.random() < 0.28
    ) {
      d += 1;
    }

    const minFloor = GK_ATTRS.has(attr) && isOutfielder ? 5 : 20;
    p.attributes[attr] = clamp(val + d, minFloor, 99);
  }

  // Prune traits that no longer meet attribute/height thresholds after regression
  evaluateAndPruneLostTraits(p);

  // Independent Player Moral update (minutes played, performance, club atmosphere, injuries, contract status)
  const curMoral = p.attributes.Moral ?? 75;
  const apps = prevSeasonStats?.apps ?? 0;
  const avgR = prevSeasonStats && prevSeasonStats.rating_count > 0
    ? prevSeasonStats.rating_sum / prevSeasonStats.rating_count
    : 6.55;
  const clubMoraleVal = club?.morale ?? 75;
  const clubAtmosDelta = Math.round((clubMoraleVal - 75) * 0.28);
  let playDelta = 0;
  if (apps >= 24) playDelta = 3;
  else if (apps >= 10) playDelta = 1;
  else if (prevSeasonStats && apps <= 3 && ['Generational', 'Star', 'Important', 'Starting'].includes(p.squad_role)) playDelta = -6;
  let formDelta = 0;
  if (avgR >= 7.15) formDelta = 3;
  else if (avgR <= 6.2 && apps >= 10) formDelta = -3;
  const injDelta = (prevSeasonStats?.injuries || 0) >= 2 ? -3 : 0;
  const contractDelta = (p.contract_years_remaining ?? 2) <= 1 && clubMoraleVal < 70 ? -2 : 0;

  let moralDelta = clubAtmosDelta + playDelta + formDelta + injDelta + contractDelta + rng.randint(-3, 3);
  // Mean-revert gently toward 75 when idle
  moralDelta += (75 - curMoral) * 0.18;
  p.attributes.Moral = clamp(Math.round(curMoral + moralDelta), 28, 99);

  // Record concrete morale factor drivers for Player Profile visibility
  const drivers: PlayerMoraleDriver[] = [];
  if (Math.abs(clubAtmosDelta) >= 2) {
    drivers.push({
      id: 'club_atmosphere',
      label: clubAtmosDelta > 0 ? 'Winning Dressing Room' : 'Club Atmosphere Strain',
      delta: clubAtmosDelta,
      impact: clubAtmosDelta > 0 ? 'positive' : 'negative',
      detail: `Club morale finished around ${Math.round(clubMoraleVal)}/100.`,
    });
  }
  if (playDelta !== 0) {
    drivers.push({
      id: 'playing_time',
      label: playDelta > 0 ? 'Satisfied With Playing Time' : 'Starved of Expected Starts',
      delta: playDelta,
      impact: playDelta > 0 ? 'positive' : 'negative',
      detail: `Logged ${apps} apps last campaign (${p.squad_role} squad role).`,
    });
  }
  if (formDelta !== 0) {
    drivers.push({
      id: 'match_form',
      label: formDelta > 0 ? 'Strong Match Form' : 'Dip in Match Form',
      delta: formDelta,
      impact: formDelta > 0 ? 'positive' : 'negative',
      detail: `Averaged ${avgR.toFixed(2)} rating across ${apps} appearances.`,
    });
  }
  if (injDelta !== 0) {
    drivers.push({
      id: 'injury_toll',
      label: 'Frustrating Injury Layoffs',
      delta: injDelta,
      impact: 'negative',
      detail: `Suffered ${prevSeasonStats?.injuries || 0} injuries last season.`,
    });
  }
  p.morale_drivers = drivers;

  // 3-Position Instinct Maintenance & Decay (Backup & Club-Trained weaken or disappear if rarely used)
  p.position_apps = p.position_apps || {
    native: 0,
    backup: 0,
    club_trained: 0,
    season_native: 0,
    season_backup: 0,
    season_club_trained: 0,
  };
  const seasonBackupApps = p.position_apps.season_backup || 0;
  const seasonTrainedApps = p.position_apps.season_club_trained || 0;

  if (p.backup_position) {
    let bSkill = p.backup_skill ?? 66;
    if (seasonBackupApps >= 6) bSkill += rng.randint(2, 5);
    else if (seasonBackupApps >= 2) bSkill += rng.randint(0, 2);
    else if (seasonBackupApps === 1) bSkill -= rng.randint(0, 1);
    else bSkill -= rng.randint(3, 6); // Not playing in backup position weakens instinct
    p.backup_skill = clamp(bSkill, 30, 95);
  }

  if (p.club_trained_position) {
    if (isRedundantClubTrainedRole(p, p.club_trained_position)) {
      p.club_trained_position = null;
      p.club_trained_skill = 0;
      p.club_trained_by = null;
      p.club_trained_season = undefined;
    } else {
      let cSkill = p.club_trained_skill ?? 54;
      if (seasonTrainedApps >= 5) cSkill += rng.randint(3, 7);
      else if (seasonTrainedApps >= 2) cSkill += rng.randint(0, 2);
      else if (seasonTrainedApps === 1) cSkill -= rng.randint(1, 3);
      else cSkill -= rng.randint(6, 10); // Club-trained instincts fade when unused
      if (cSkill < 22) {
        p.club_trained_position = null;
        p.club_trained_skill = 0;
        p.club_trained_by = null;
        p.club_trained_season = undefined;
      } else {
        p.club_trained_skill = clamp(cSkill, 22, 92);
      }
    }
  }
  p.position_apps.season_native = 0;
  p.position_apps.season_backup = 0;
  p.position_apps.season_club_trained = 0;
  p.position_apps.season_compat = 0;

  p.squad_role = roleFor({ overall: p.overall, age: p.age, squad_role: p.squad_role, potential: p.potential });

  // Contract countdown & wage-budget + manager-plan aware renewals
  if (p.contract_years_remaining > 0) p.contract_years_remaining -= 1;

  const rep = club?.reputation ?? 3.5;
  const curWage = p.weekly_wage ?? calculateWeeklyWage(p.overall, p.squad_role, p.age, rep, wealthTier);
  p.weekly_wage = curWage;

  const renewalWindow = playerPlan?.contractDirective === 'Lock Long-Term' ? 2 : 1;

  if (p.contract_years_remaining <= renewalWindow) {
    const marketWage = calculateWeeklyWage(p.overall, p.squad_role, p.age, rep, wealthTier);
    const fin = club?.finances;
    const isStrained =
      Boolean(fin) &&
      (fin!.weekly_wage_bill > fin!.wage_budget ||
        fin!.balance < (isTier2 ? 1.5 : 4.0) ||
        (fin!.consecutive_deficit_years || 0) >= 1);
    const shouldNormalizeDown =
      curWage > marketWage * 1.15 && (isTier2 || isStrained || p.age >= 29);
    const demandedWage = shouldNormalizeDown
      ? Math.max(isTier2 ? 2 : 3, Math.round(marketWage * rng.uniform(0.95, 1.08)))
      : Math.max(curWage, Math.round(marketWage * rng.uniform(0.98, 1.14)));
    const isPayCut = demandedWage <= curWage;
    const canAffordRenewal =
      !fin ||
      (isPayCut
        ? fin.weekly_wage_bill + (demandedWage - curWage) <= fin.wage_budget * 1.08
        : !isStrained && fin.weekly_wage_bill + (demandedWage - curWage) <= fin.wage_budget * 1.02);
    const planWantsKeep =
      playerPlan?.contractDirective === 'Lock Long-Term' ||
      playerPlan?.contractDirective === 'Renew Fairly';
    const planWantsExit =
      playerPlan?.contractDirective === 'Sell Before Expiry' ||
      playerPlan?.contractDirective === 'Let Expire / Offload';
    const clubWantsRenewal =
      !planWantsExit &&
      (planWantsKeep ||
        p.overall >= (isTier2 ? 64 : 74) ||
        ['Generational', 'Star', 'Important', 'Starting'].includes(p.squad_role));
    const isSquadDepthOrVet =
      p.squad_role === 'Squad' || p.squad_role === 'Fringe' || p.age >= 29;
    const playerWantsToStay =
      ((club?.morale ?? 75) >= 65 ? 0.58 : 0.38) +
      (isOneClubLoyal(p, club || ({ reputation: rep } as Club)) ? 0.25 : 0) +
      (playerPlan?.contractDirective === 'Lock Long-Term' ? 0.14 : 0) -
      (isSquadDepthOrVet ? 0.12 : 0);

    if (canAffordRenewal && clubWantsRenewal && rng.random() < Math.min(0.92, Math.max(0.2, playerWantsToStay))) {
      p.contract_years_remaining =
        playerPlan?.contractDirective === 'Lock Long-Term' ? rng.randint(4, 5) : rng.randint(2, 4);
      p.weekly_wage = demandedWage;
      p.attributes.Moral = clamp((p.attributes.Moral ?? 75) + 3, 28, 99);
      p.morale_drivers = [
        ...(p.morale_drivers || []),
        {
          id: 'contract_renewal',
          label: 'Fresh Contract Extension',
          delta: 3,
          impact: 'positive',
          detail: `Signed new ${p.contract_years_remaining}y commitment ($${demandedWage}K/wk).`,
        },
      ];
      recalculatePlayerMarketValue(p, prevSeasonStats, p.previous_season_overall);
      p.release_clause = calculateReleaseClause(p.market_value, p.squad_role || 'Squad', p.overall, season + p.overall);
      if (fin) {
        fin.weekly_wage_bill = Math.max(0, Math.round(fin.weekly_wage_bill + (demandedWage - curWage)));
      }
    } else if (p.contract_years_remaining <= 0) {
      // Deliberately stays at 0 -> enters Summer window as a Bosman $0 Free Agent!
      p.contract_years_remaining = 0;
      p.transfer_listed = false;
      p.transfer_list_reason = undefined;
    } else if (p.contract_years_remaining === 1) {
      // Refused extension or club wants to cash in before Bosman free -> talk & transfer-list valuable players; let low-value fringe expire
      const valM = (p.market_value || 0) / 1_000_000;
      const hasResaleValue = valM >= (isTier2 ? 2.5 : 10) && p.overall >= (isTier2 ? 64 : 74) && p.age <= 32;
      if (hasResaleValue) {
        p.transfer_listed = true;
        p.transfer_list_reason = !clubWantsRenewal
          ? 'Club Cash-In Before Expiry'
          : 'Refused Extension — Listed for Cash-In';
        p.morale_drivers = [
          ...(p.morale_drivers || []).filter((d) => d.id !== 'transfer_listed'),
          {
            id: 'transfer_listed',
            label: 'Transfer Listed After Talks',
            delta: -2,
            impact: 'negative',
            detail: !clubWantsRenewal
              ? 'Club opted to market player for a transfer fee rather than renew.'
              : 'Declined contract extension to explore a move; club listed player to recoup value.',
          },
        ];
      }
    }
  }

  recalculatePlayerMarketValue(p, prevSeasonStats, p.previous_season_overall);
}

const CAREER_ENDING_DIAGNOSES = [
  'Catastrophic ACL & Multi-Ligament Rupture',
  'Shattered Tibia & Fibula Fracture',
  'Severe Achilles Tendon Rupture',
  'Chronic Degenerative Knee Cartilage Collapse',
  'Spinal Disc Nerve Compression Injury',
  'Recurrent Concussion Medical Retirement',
] as const;

export interface RetirementVerdict {
  retire: boolean;
  reason?: RetirementReason;
  detail?: string;
}

export function evaluateRetirement(
  p: Player,
  rng: RNG,
  prevSeasonStats?: SeasonStats,
  prevOvr?: number
): RetirementVerdict {
  if (p.career_ending_injury) {
    return {
      retire: true,
      reason: 'CAREER_ENDING_INJURY',
      detail: `${p.career_ending_injury.diagnosis} (${p.career_ending_injury.competition})`,
    };
  }

  const a = p.age;
  const isGk = p.position === 'GK';
  const traits = p.traits || [];
  const isInjuryProne = traits.includes('Injury Prone');
  const prevApps = prevSeasonStats?.apps ?? 15;
  const prevInjuries = prevSeasonStats?.injuries ?? 0;
  const prevWeeksOut = (prevSeasonStats?.injury_log || []).reduce((sum, entry) => sum + (entry.weeks || 0), 0);
  const peakDrop = Math.max(0, (p.peak_overall ?? p.overall) - p.overall);
  const seasonDrop = prevOvr !== undefined ? Math.max(0, prevOvr - p.overall) : 0;

  // 1) Rare early retirement before age 33 (physical breakdown, chronic injuries, lack of minutes, or loss of motivation)
  if (a < 33) {
    if (a < 21) return { retire: false };

    let declineProb = 0;
    if (a >= 24) {
      if (isInjuryProne) declineProb += 0.0025;
      if (prevInjuries >= 2) declineProb += 0.003;
      if (prevWeeksOut >= 8) declineProb += 0.0045;
      if (prevWeeksOut >= 14) declineProb += 0.007;
      if (peakDrop >= 10) declineProb += 0.0035;
      if (seasonDrop >= 6) declineProb += 0.003;
      if (p.overall <= 63 && a >= 27) declineProb += 0.006;
      if (a >= 30) declineProb *= 1.5;
    }

    let playTimeProb = 0;
    const headroom = (p.potential ?? p.overall) - p.overall;
    if (a >= 24 && prevSeasonStats && prevApps <= 2 && headroom <= 4) {
      playTimeProb = a >= 29 ? 0.012 : a >= 27 ? 0.007 : 0.003;
      if (prevApps === 0 && p.overall <= 72) playTimeProb *= 1.6;
    }

    let motivationProb = 0;
    if (a >= 26) {
      motivationProb = a >= 31 ? 0.0028 : a >= 29 ? 0.0014 : 0.0005;
      const majorTrophies = (p.career_stats?.ballon_dor_wins || 0) + (p.career_stats?.champions_cup_wins || 0);
      if (a >= 30 && majorTrophies > 0) motivationProb += 0.0018;
      if (p.squad_role === 'Fringe' && a >= 29) motivationProb += 0.002;
    }

    // Natural early veteran wind-down right at 31-32
    const earlyAgeBase = a === 32 ? 0.012 : a === 31 ? 0.004 : 0;

    const totalEarlyProb = Math.min(0.18, earlyAgeBase + declineProb + playTimeProb + motivationProb);
    if (totalEarlyProb > 0 && rng.random() < totalEarlyProb) {
      const reasons: Array<[RetirementReason, number, string]> = [
        ['EARLY_PHYSICAL_DECLINE', declineProb + earlyAgeBase * 0.45, prevWeeksOut >= 6 ? 'Persistent injury toll & physical decline' : 'Premature physical decline'],
        ['LACK_OF_PLAYING_TIME', playTimeProb + earlyAgeBase * 0.25, 'Retired after prolonged spell out of matchday plans'],
        ['LOSS_OF_MOTIVATION', motivationProb + earlyAgeBase * 0.3, 'Stepped away early on personal terms'],
      ];
      const weights = reasons.map((r) => Math.max(0.0001, r[1]));
      const chosenIdx = rng.weightedChoice([0, 1, 2], weights);
      const [, , detail] = reasons[chosenIdx];
      return { retire: true, reason: reasons[chosenIdx][0], detail };
    }
    return { retire: false };
  }

  // 2) Classic twilight years (33..37) & rare longevity beyond 38 (up to 43)
  if (a >= 43) {
    return {
      retire: true,
      reason: 'VETERAN_LONGEVITY',
      detail: `Concluded an extraordinary career at age ${a}`,
    };
  }

  const baseProbs: Record<number, number> = {
    33: 0.05,
    34: 0.14,
    35: 0.28,
    36: 0.48,
    37: 0.68,
    38: 0.78,
    39: 0.86,
    40: 0.92,
    41: 0.96,
    42: 0.98,
  };
  let prob = baseProbs[a] ?? 0.98;

  if (isGk) {
    prob *= p.overall >= 76 ? 0.7 : 0.82;
  } else if (p.overall >= 83) {
    prob *= 0.72;
  } else if (p.overall >= 78 && a <= 39) {
    prob *= 0.86;
  }

  if (p.overall <= 67) prob = Math.min(0.99, prob * 1.25 + 0.06);
  if (isInjuryProne || prevInjuries >= 2 || prevWeeksOut >= 8) {
    prob = Math.min(0.99, prob * 1.2 + 0.05);
  }
  if (a >= 38) prob = Math.max(0.45, Math.min(0.99, prob));
  else prob = Math.max(0.02, Math.min(0.94, prob));

  if (rng.random() < prob) {
    return {
      retire: true,
      reason: a >= 38 ? 'VETERAN_LONGEVITY' : 'NATURAL_AGE',
      detail:
        a >= 38
          ? `Rare veteran longevity — hung up boots at age ${a}`
          : undefined,
    };
  }
  return { retire: false };
}

function shouldRetire(
  p: Player,
  rng: RNG,
  prevSeasonStats?: SeasonStats,
  prevOvr?: number
): boolean {
  return evaluateRetirement(p, rng, prevSeasonStats, prevOvr).retire;
}

function generateName(used: Set<string>, rng: RNG, homeNat?: string | null): [string, string] {
  return pickNameWithNationality(used, rng, homeNat);
}

export function generateNewgen(
  clubRep: number,
  clubAcademy: number,
  used: Set<string>,
  neededPos: string[],
  clubId: string,
  newgenCounter: number,
  season: number,
  rng: RNG,
  leagueCode: string,
  clubName: string,
  allowGenerational: boolean,
  isTier2 = false,
  lgEntry?: LeagueEntry,
  clubObj?: Club,
  techBaseYear = DEFAULT_TECH_BASE_YEAR
): Player {
  const academyStyle = clubObj?.academy_focus || clubObj?.playing_style || 'Balanced';
  if (clubObj && !clubObj.academy_focus) clubObj.academy_focus = academyStyle;
  const styleBiasSlots = new Set<string>(
    academyStyle.includes('Wing')
      ? ['LW', 'RW', 'LB', 'RB']
      : academyStyle.includes('Tiki') || academyStyle.includes('Possession') || academyStyle.includes('Positional')
      ? ['CM', 'CAM', 'CDM']
      : academyStyle.includes('Catenaccio') || academyStyle.includes('Park') || academyStyle.includes('Low-Block')
      ? ['CB', 'CDM', 'GK']
      : academyStyle.includes('Counter')
      ? ['ST', 'LW', 'RW']
      : ['CB', 'CM', 'ST']
  );
  const styleMatchedNeeded = neededPos.filter((np) => styleBiasSlots.has(np));
  const pos =
    styleMatchedNeeded.length > 0 && rng.random() < 0.65
      ? rng.choice(styleMatchedNeeded)
      : neededPos.length
      ? rng.choice(neededPos)
      : rng.choice(SQUAD_POSITIONS);
  const age = rng.randint(16, 19);

  const canGenerational = allowGenerational && !isTier2;
  // Effective tech-adjusted facilities (abandoned = 0 effective multiplier!)
  const scoutingScore = clubObj
    ? getEffectiveFacilityLevel(clubObj, 'scouting', season, techBaseYear)
    : Math.round((clubAcademy || 0.6) * 100);
  const academyScore = clubObj
    ? getEffectiveFacilityLevel(clubObj, 'academy', season, techBaseYear)
    : Math.round((clubAcademy || 0.6) * 100);
  const scoutingOffset = (scoutingScore - 60) * 0.08;
  const meanPot =
    NEWGEN_POT_BASE +
    clubRep * NEWGEN_POT_REP +
    (academyScore / 100) * NEWGEN_POT_ACADEMY * 0.5 +
    scoutingOffset;
  const wonderkidProb = Math.max(
    0.012,
    Math.min(0.11, NEWGEN_WONDERKID_CHANCE + ((scoutingScore - 60) / 100) * 0.045)
  );
  let rawPotential = rng.gauss(meanPot, NEWGEN_POT_SIGMA);
  if (rng.random() < wonderkidProb) {
    rawPotential += rng.randint(5, 9);
  }
  let potential = clamp(rawPotential, 55, canGenerational ? 98 : isTier2 ? 86 : 90);
  if (!canGenerational && potential >= 92) {
    potential = 90;
  }
  const isGenerational = potential >= 92 && canGenerational;
  if (isGenerational) {
    // Ridiculous generational potential (93-98), but starting OVR capped <= 82
    potential = Math.max(potential, rng.randint(93, 98));
  }
  const scoutInitialNudge = scoutingScore >= 78 ? 1 : scoutingScore <= 40 ? -1 : 0;
  const rawInitial = isGenerational
    ? rng.randint(71, 82)
    : potential - rng.randint(11, 19) + scoutInitialNudge;
  // Hard cap: EVERY newcomer (even Generational) spawns NO higher than 82 OVR
  const initial = clamp(rawInitial, 45, 82);

  let role: string;
  if (isGenerational) role = 'Generational';
  else if (potential >= 88) role = 'Star';
  else if (potential >= 84) role = 'Important';
  else if (potential >= 79) role = 'Starting';
  else if (potential >= 73) role = 'Squad';
  else role = 'Fringe';

  const isGk = pos === 'GK';
  const isAtt = pos === 'ST' || pos === 'LW' || pos === 'RW' || pos === 'CAM';
  const isMid = pos === 'CM' || pos === 'CDM' || pos === 'CAM' || pos === 'LM' || pos === 'RM';
  const isDef = pos === 'CB' || pos === 'LB' || pos === 'RB' || pos === 'CDM';
  const [hLo, hHi] = HEIGHT_RANGE[pos] || [170, 185];
  const height = rng.randint(hLo, hHi);
  const foot = rng.choice(['Right', 'Right', 'Left', 'Both']);
  const jump = clamp(
    30 + (height - 155) * 1.3 + (pos === 'GK' || pos === 'CB' || pos === 'ST' ? 5 : 0) + (initial - 75) * 0.15 + rng.randint(-3, 3)
  );

  const attrs = {
    Finishing: clamp(isGk ? rng.randint(10, 22) : initial + (isAtt ? rng.randint(-2, 6) : rng.randint(-22, -6))),
    Longshots: clamp(isGk ? rng.randint(10, 20) : initial + (isAtt || isMid ? rng.randint(-4, 5) : rng.randint(-20, -5))),
    Dribbling: clamp(isGk ? rng.randint(15, 30) : initial + (isAtt || isMid ? rng.randint(-2, 6) : rng.randint(-18, -4))),
    Technique: clamp(isGk ? rng.randint(25, 45) : initial + rng.randint(-4, 5)),
    Flair: clamp(isGk ? rng.randint(15, 35) : initial + (isAtt ? rng.randint(-3, 8) : rng.randint(-20, 2))),
    Composure: clamp(initial + rng.randint(-5, 6)),
    Aggression: clamp(rng.randint(45, 92)),
    Tackling: clamp(isGk ? rng.randint(12, 25) : initial + (isDef ? rng.randint(-2, 6) : rng.randint(-32, -10))),
    Positioning: clamp(isGk ? initial + rng.randint(-4, 4) : initial + (isDef ? rng.randint(-2, 6) : rng.randint(-10, 4))),
    Workrate: clamp(isGk ? rng.randint(45, 68) : initial + (isMid || pos === 'LB' || pos === 'RB' ? rng.randint(-2, 7) : rng.randint(-8, 4))),
    Off_the_Ball: clamp(isGk ? rng.randint(12, 24) : initial + (isAtt ? rng.randint(-1, 7) : isDef ? rng.randint(-22, -6) : rng.randint(-8, 4))),
    Pace: clamp(isGk ? rng.randint(35, 58) : initial + (['LW', 'RW', 'LB', 'RB', 'ST'].includes(pos) ? rng.randint(-3, 6) : rng.randint(-14, 2))),
    Acceleration: clamp(isGk ? rng.randint(38, 60) : initial + (['LW', 'RW', 'LB', 'RB', 'ST'].includes(pos) ? rng.randint(-3, 6) : rng.randint(-14, 2))),
    Stamina: clamp(isGk ? rng.randint(45, 68) : initial + rng.randint(-5, 6)),
    Goalkeeping: clamp(isGk ? initial + rng.randint(-2, 4) : rng.randint(8, 22), 5, 99),
    Reflexes: clamp(isGk ? initial + rng.randint(-2, 5) : rng.randint(8, 24), 5, 99),
    Punching_Tendency: clamp(isGk ? rng.randint(30, 92) : rng.randint(5, 20), 5, 99),
    Rushing_Out_Tendency: clamp(isGk ? rng.randint(30, 92) : rng.randint(5, 20), 5, 99),
    Jumping_Reach: jump,
    Heading: clamp(isGk ? rng.randint(12, 28) : initial + (pos === 'CB' || pos === 'ST' ? rng.randint(-3, 6) : rng.randint(-18, 2))),
    Vision: clamp(isGk ? rng.randint(25, 50) : initial + (isMid ? rng.randint(-2, 6) : rng.randint(-16, 2))),
    Crossing: clamp(isGk ? rng.randint(12, 25) : initial + (['LW', 'RW', 'LB', 'RB'].includes(pos) ? rng.randint(-2, 6) : rng.randint(-22, -4))),
    Passing: clamp(isGk ? rng.randint(35, 62) : initial + (isMid ? rng.randint(-2, 6) : rng.randint(-12, 3))),
    Tempo: clamp(initial + rng.randint(-5, 5)),
    Moral: clamp(rng.randint(68, 86)),
  };

  // Shape newgen attributes to reflect club's academy & tactical style focus
  const styleMods = GEN_STYLE_MODS[academyStyle] || {};
  const academyScale = academyScore >= 78 ? 1.0 : 0.78;
  for (const [k, delta] of Object.entries(styleMods)) {
    if (!(k in attrs)) continue;
    if (isGk && !GEN_GK_ATTRS.has(k)) continue;
    (attrs as Record<string, number>)[k] = clamp((attrs as Record<string, number>)[k] + Math.round(delta * academyScale));
  }

  const nTr = rng.weightedChoice([1, 2, 3], [50, 35, 15]);

  const [name, nationality] = generateName(used, rng, LEAGUE_HOME_NAT[leagueCode] ?? null);
  const contractYears = rng.randint(3, 5);
  const mVal = marketValue(initial, potential, age, role, {
    contractYearsRemaining: contractYears,
    position: pos,
  });
  const wealthTier = getLeagueWealthTier(leagueCode, lgEntry);
  const { backup_position, backup_skill } = rollBackupPosition(pos, rng);

  const ng: Player = {
    id: `${clubId}_Y${season}_${String(newgenCounter).padStart(4, '0')}`,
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
    squad_role: role,
    overall: initial,
    peak_overall: initial,
    peak_overall_year: season,
    peak_club: clubName,
    potential,
    age,
    height_cm: height,
    preferred_foot: foot,
    attributes: attrs,
    traits: [],
    contract_years_remaining: contractYears,
    weekly_wage: calculateWeeklyWage(initial, role, age, clubRep, wealthTier),
    release_clause: calculateReleaseClause(mVal, role, initial, newgenCounter + season),
    market_value: mVal,
    recent_ratings: [],
    previous_season_overall: initial,
    career_stats: blankCareerStats(),
    season_stats: blankSeasonStats(),
    condition: 100,
    sharpness: 75,
    internationalStats: blankCareerInternationalStats(),
    seasonInternationalStats: blankSeasonInternationalStats(),
    internationalRetired: false,
  };
  syncTraitsForGeneratedPlayer(ng, rng, { maxTraits: nTr });
  return ng;
}

export function starterAvg(squad: Player[]): Record<string, number> {
  const byPos: Record<string, number[]> = {};
  for (const pl of squad) {
    if (!byPos[pl.position]) byPos[pl.position] = [];
    byPos[pl.position].push(pl.overall);
  }
  const out: Record<string, number> = {};
  for (const [pos, need] of Object.entries(STARTER_NEED)) {
    const vals = [...(byPos[pos] || [])].sort((a, b) => b - a).slice(0, need);
    while (vals.length < need) vals.push(55);
    out[pos] = vals.reduce((s, v) => s + v, 0) / need;
  }
  return out;
}

function hashPlayerId(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function isOneClubLoyal(p: Player, club: Club): boolean {
  if ((p.career_stats?.transfers?.length || 0) > 0) return false;
  const roll = hashPlayerId(p.id || p.name) % 100;
  const isCaptain = (p.traits || []).includes('Captain Material');
  const isEliteIcon =
    (p.squad_role === 'Generational' || p.squad_role === 'Star') && (club.reputation ?? 3.5) >= 4.2;
  const loyalSoul = roll < 14 || (isCaptain && roll < 52) || (isEliteIcon && roll < 40);
  return loyalSoul && p.overall >= 75;
}

export interface ClubSeasonDealTargets {
  isPromoted: boolean;
  totalArrivalsTarget: number;
  summerArrivalsTarget: number;
  minDeparturesTarget: number;
  maxLoansInSeason: number;
  maxFreeAgentsInSeason: number;
}

export interface ClubDealCounts {
  arrivals: number;
  departures: number;
  transfersIn: number;
  transfersOut: number;
  freeAgentsIn: number;
  releasesOut: number;
  loansIn: number;
  loansOut: number;
}

export function isNewlyPromotedClub(club: Club, season: number): boolean {
  return club.division_history?.[String(season - 1)]?.status === 'PROMOTED';
}

export function getClubSeasonDealTargets(
  cname: string,
  club: Club,
  season: number
): ClubSeasonDealTargets {
  const isPromoted = isNewlyPromotedClub(club, season);
  const h1 = hashPlayerId(`${cname}::${season}::arr`);
  const h2 = hashPlayerId(`${cname}::${season}::win`);
  const h3 = hashPlayerId(`${cname}::${season}::dep`);
  const h4 = hashPlayerId(`${cname}::${season}::loan`);
  const h5 = hashPlayerId(`${cname}::${season}::fa`);

  if (isPromoted) {
    const totalArrivalsTarget = 10 + (h1 % 3); // 10, 11, or 12
    const winterShare = totalArrivalsTarget === 12 ? 3 : 2 + (h2 % 2); // 2 or 3
    const summerArrivalsTarget = totalArrivalsTarget - winterShare; // 7, 8, or 9
    const minDeparturesTarget = totalArrivalsTarget + 1 + (h3 % 3); // 11..14
    const maxLoansInSeason = 3 + (h4 % 2); // 3..4
    const maxFreeAgentsInSeason = 3 + (h5 % 2); // 3..4
    return {
      isPromoted,
      totalArrivalsTarget,
      summerArrivalsTarget,
      minDeparturesTarget,
      maxLoansInSeason,
      maxFreeAgentsInSeason,
    };
  }

  const totalArrivalsTarget = 6 + (h1 % 2); // 6 or 7
  const winterShare = totalArrivalsTarget === 7 ? (h2 % 2 === 0 ? 2 : 1) : (h2 % 3 === 0 ? 2 : 1); // 1 or 2
  const summerArrivalsTarget = totalArrivalsTarget - winterShare; // 4, 5, or 6
  const minDeparturesTarget = totalArrivalsTarget + 1 + (h3 % 2); // 7..9
  const maxLoansInSeason = 1 + (h4 % 2); // 1..2
  const maxFreeAgentsInSeason = 2 + (h5 % 2); // 2..3
  return {
    isPromoted,
    totalArrivalsTarget,
    summerArrivalsTarget,
    minDeparturesTarget,
    maxLoansInSeason,
    maxFreeAgentsInSeason,
  };
}

export function countSeasonClubDeals(
  db: Record<string, LeagueEntry>,
  season: number,
  freeAgents?: Player[],
  retiredPlayers?: RetiredPlayer[]
): Map<string, ClubDealCounts> {
  const map = new Map<string, ClubDealCounts>();
  const ensure = (cname: string): ClubDealCounts => {
    let cur = map.get(cname);
    if (!cur) {
      cur = {
        arrivals: 0,
        departures: 0,
        transfersIn: 0,
        transfersOut: 0,
        freeAgentsIn: 0,
        releasesOut: 0,
        loansIn: 0,
        loansOut: 0,
      };
      map.set(cname, cur);
    }
    return cur;
  };

  for (const lg of Object.values(db)) {
    for (const cname of Object.keys(lg.clubs || {})) {
      ensure(cname);
    }
  }

  const scanPlayer = (transfers?: TransferRecord[], loans?: LoanAgreementRecord[]) => {
    const sameSeasonLoanPairs = new Set<string>();
    for (const ls of loans || []) {
      if (ls.season !== season) continue;
      if (ls.from && ls.to) sameSeasonLoanPairs.add(`${ls.from}::${ls.to}`);
      if (ls.to && ls.to !== 'Free Agency') {
        const dst = ensure(ls.to);
        dst.arrivals += 1;
        dst.loansIn += 1;
      }
      if (ls.from && ls.from !== 'Free Agency') {
        const src = ensure(ls.from);
        src.departures += 1;
        src.loansOut += 1;
      }
    }
    for (const tr of transfers || []) {
      if (tr.season !== season) continue;
      if (tr.window === 'Loan Option' && sameSeasonLoanPairs.has(`${tr.from}::${tr.to}`)) {
        continue;
      }
      if (tr.to && tr.to !== 'Free Agency') {
        const dst = ensure(tr.to);
        dst.arrivals += 1;
        if (tr.is_free_agent) dst.freeAgentsIn += 1;
        else dst.transfersIn += 1;
      }
      if (tr.from && tr.from !== 'Free Agency') {
        const src = ensure(tr.from);
        src.departures += 1;
        if (tr.kind === 'release' || tr.to === 'Free Agency') src.releasesOut += 1;
        else src.transfersOut += 1;
      }
    }
  };

  for (const lg of Object.values(db)) {
    for (const club of Object.values(lg.clubs || {})) {
      for (const p of club.players || []) {
        scanPlayer(p.career_stats?.transfers, p.career_stats?.loan_spells);
      }
    }
  }
  for (const fa of freeAgents || []) {
    scanPlayer(fa.career_stats?.transfers, fa.career_stats?.loan_spells);
  }
  for (const rp of retiredPlayers || []) {
    if (rp.retired_year === season) {
      scanPlayer(rp.career_stats?.transfers, rp.career_stats?.loan_spells);
    }
  }

  return map;
}

export function ensureFreeAgentPool(
  db: Record<string, LeagueEntry>,
  freeAgents: Player[],
  season: number,
  rng: RNG,
  minCount = 120,
  retiredPlayers?: RetiredPlayer[]
): void {
  if (freeAgents.length >= minCount) return;
  const usedNames = new Set<string>();
  for (const lg of Object.values(db)) {
    for (const club of Object.values(lg.clubs || {})) {
      for (const p of club.players || []) usedNames.add(p.name);
    }
  }
  for (const fa of freeAgents) usedNames.add(fa.name);
  for (const rp of retiredPlayers || []) if (rp.name) usedNames.add(rp.name);
  const needed = minCount - freeAgents.length;
  const startIdx = freeAgents.length + Math.floor(rng.random() * 10000) + 1;
  freeAgents.push(...generateFreeAgentPool(needed, season, rng, usedNames, startIdx));
}

export function ageAndCleanFreeAgents(
  freeAgents: Player[],
  retiredPlayers: RetiredPlayer[],
  season: number,
  rng: RNG,
  maxPool = 220
): void {
  const survivors: Player[] = [];
  for (const p of freeAgents) {
    p.age += 1;
    p.season_stats = blankSeasonStats();
    p.previous_season_overall = p.overall;
    p.contract_years_remaining = 0;
    p.condition = 100;
    p.sharpness = 75;
    if (p.age >= 30) {
      const decline = p.age >= 33 ? rng.randint(1, 3) : rng.random() < 0.6 ? 1 : 0;
      p.overall = clamp(p.overall - decline, 48, 95);
    }
    p.squad_role = roleFor({ overall: p.overall, age: p.age, squad_role: p.squad_role, potential: p.potential });
    recalculatePlayerMarketValue(p);

    const lastTransferSeason = p.career_stats?.transfers?.[p.career_stats.transfers.length - 1]?.season ?? season - 2;
    const unattachedSeasons = Math.max(1, season - lastTransferSeason);
    const shouldRetire =
      p.age >= 35 ||
      p.overall < 57 ||
      (p.age >= 32 && rng.random() < 0.55) ||
      (unattachedSeasons >= 2 && p.overall < 68 && rng.random() < 0.65);

    if (shouldRetire) {
      const cw = careerWithSeason(p);
      const peakOvr = Math.max(p.peak_overall ?? p.overall, p.overall);
      retiredPlayers.push({
        id: p.id,
        name: p.name,
        age_at_retirement: p.age,
        club_at_retirement: 'Free Agency',
        league_at_retirement: 'FA',
        overall_at_retirement: p.overall,
        peak_overall: peakOvr,
        peak_overall_year: p.peak_overall_year,
        peak_club: p.peak_club ?? 'Free Agency',
        position: p.position,
        nationality: p.nationality || 'England',
        career_stats: cw,
        retired_year: season,
        retirement_reason: 'NATURAL_AGE',
        retirement_detail: `Retired from free agency at age ${p.age}`,
        internationalRetired: p.internationalRetired,
        internationalRetiredYear: p.internationalRetiredYear,
        internationalStats: p.internationalStats,
      });
    } else {
      survivors.push(p);
    }
  }

  survivors.sort((a, b) => b.overall - a.overall || a.age - b.age);
  if (survivors.length > maxPool) {
    const trimmed = survivors.splice(maxPool);
    for (const p of trimmed) {
      const cw = careerWithSeason(p);
      retiredPlayers.push({
        id: p.id,
        name: p.name,
        age_at_retirement: p.age,
        club_at_retirement: 'Free Agency',
        league_at_retirement: 'FA',
        overall_at_retirement: p.overall,
        peak_overall: Math.max(p.peak_overall ?? p.overall, p.overall),
        peak_overall_year: p.peak_overall_year,
        peak_club: p.peak_club ?? 'Free Agency',
        position: p.position,
        nationality: p.nationality || 'England',
        career_stats: cw,
        retired_year: season,
        retirement_reason: 'NATURAL_AGE',
        retirement_detail: `Stepped away from professional football at age ${p.age}`,
        internationalRetired: p.internationalRetired,
        internationalRetiredYear: p.internationalRetiredYear,
        internationalStats: p.internationalStats,
      });
    }
  }
  freeAgents.length = 0;
  freeAgents.push(...survivors);
}

export function releasePlayerToFreeAgency(
  p: Player,
  sLg: string,
  sName: string,
  club: Club,
  freeAgents: Player[],
  season: number,
  windowName: string
): boolean {
  const idx = club.players.indexOf(p);
  if (idx === -1) return false;
  club.players.splice(idx, 1);

  const prevS = p.season_stats || blankSeasonStats();
  const prevR =
    prevS.rating_count > 0 ? Math.round((prevS.rating_sum / prevS.rating_count) * 100) / 100 : 0.0;
  const preVal = p.market_value;
  const cw = careerWithSeason(p);

  p.pending_transfer = null;
  p.loan_info = undefined;
  p.is_captain = false;
  p.mentored_by = null;
  p.contract_years_remaining = 0;
  p.release_clause = null;
  recalculatePlayerMarketValue(p);

  p.career_stats = p.career_stats || blankCareerStats();
  p.career_stats.transfers = p.career_stats.transfers || [];
  p.career_stats.transfers.push({
    season,
    window: windowName,
    kind: 'release',
    from: sName,
    from_lg: sLg,
    from_tier: getLeagueTier(sLg),
    to: 'Free Agency',
    to_lg: 'FA',
    fee_paid: 0,
    wage_agreed: 0,
    is_free_agent: true,
    prev_goals: prevS.goals || 0,
    prev_assists: prevS.assists || 0,
    prev_rating: prevR,
    age_at_transfer: p.age,
    overall_at_transfer: p.overall,
    market_value_at_transfer: preVal,
    bdor_wins_at_transfer: p.career_stats.ballon_dor_wins || 0,
    career_goals_at_transfer: cw.goals || 0,
    career_apps_at_transfer: cw.apps || 0,
  });

  if (club.finances) {
    club.finances.weekly_wage_bill = calculateSquadWageBill(club.players, club.finances.league_wealth_tier);
  }
  freeAgents.push(p);
  return true;
}

export interface TransferValuationQuote {
  isFreeAgent: boolean;
  fairFeeM: number;
  offeredFeeM: number;
  offeredWage: number;
  canAfford: boolean;
  rejectReason?: string;
}

export function evaluateTransferTerms(
  target: Player,
  sLg: string,
  seller: Club,
  bLg: string,
  buyer: Club,
  kind: 'ambition' | 'surplus' | 'peer' | 'youth',
  rng: RNG,
  sTier: 1 | 2 = getLeagueTier(sLg),
  bTier: 1 | 2 = getLeagueTier(bLg),
  valBreakdownOverride?: ReturnType<typeof getMarketValuationBreakdown>
): TransferValuationQuote {
  const isUnattachedFA = sLg === 'FA';
  const bWealth = buyer.finances?.league_wealth_tier ?? getLeagueWealthTier(bLg);
  const sWealth = isUnattachedFA ? bWealth : seller.finances?.league_wealth_tier ?? getLeagueWealthTier(sLg);
  const contractLeft = target.contract_years_remaining ?? 2;
  const isFreeAgent = isUnattachedFA || contractLeft <= 0;

  // Use dynamic valuation (already incorporates form, contract term & seasonal momentum)
  const valBreakdown = valBreakdownOverride || getMarketValuationBreakdown(target);
  const dynamicValM = Math.max(0.4, (target.market_value || valBreakdown.finalValue) / 1_000_000);
  const isExpiringBargain = !isFreeAgent && contractLeft === 1;
  const isSurgingTalent =
    valBreakdown.formMultiplier >= 1.12 || valBreakdown.momentumMultiplier >= 1.08;

  let fairFeeM = isFreeAgent ? 0 : dynamicValM;
  if (isExpiringBargain) {
    fairFeeM *= 0.92;
  } else if (!isFreeAgent && isSurgingTalent && kind !== 'surplus') {
    fairFeeM *= 1.08;
  }

  const isDirectRival =
    !isUnattachedFA && sLg === bLg && (seller.reputation ?? 3.5) >= 4.0 && (buyer.reputation ?? 3.5) >= 4.0;
  if (!isFreeAgent && isDirectRival) {
    fairFeeM *= 1.32;
  }
  if (!isFreeAgent && target.release_clause && fairFeeM > target.release_clause) {
    fairFeeM = target.release_clause;
  }
  fairFeeM = Math.round(fairFeeM * 10) / 10;

  const buyerStance = buyer.manager?.season_plan?.financialStance;
  const sellerStance = isUnattachedFA ? undefined : seller.manager?.season_plan?.financialStance;
  const sellerPlayerPlan = isUnattachedFA
    ? undefined
    : seller.manager?.season_plan?.playerPlans?.find(
        (pp) => pp.playerId === target.id || pp.playerName === target.name
      );
  const sellerWantsCashout =
    !isUnattachedFA &&
    (Boolean(target.transfer_listed) ||
      sellerPlayerPlan?.action === 'SELL_HIGH' ||
      sellerPlayerPlan?.action === 'EXPIRING_CASHOUT' ||
      sellerPlayerPlan?.action === 'SURPLUS_OFFLOAD' ||
      (sellerStance === 'ACADEMY_PIPELINE' && target.age >= 27 && sellerPlayerPlan?.action !== 'CORNERSTONE'));

  let offeredFeeM = 0;
  if (!isFreeAgent) {
    if (kind === 'surplus') {
      offeredFeeM = Math.round(fairFeeM * rng.uniform(0.75, 0.96) * 10) / 10;
    } else if (isSurgingTalent) {
      // AI buyers step up with premium fees for surging, in-form talent
      offeredFeeM = Math.round(fairFeeM * rng.uniform(0.96, 1.22) * 10) / 10;
    } else if (isExpiringBargain) {
      // AI buyers actively pursue expiring contract bargains
      offeredFeeM = Math.round(fairFeeM * rng.uniform(0.86, 1.08) * 10) / 10;
    } else {
      offeredFeeM = Math.round(fairFeeM * rng.uniform(0.86, 1.14) * 10) / 10;
    }
    if (buyerStance === 'WARCHEST_PUSH' && kind === 'ambition') {
      offeredFeeM = Math.round(offeredFeeM * 1.12 * 10) / 10;
    } else if (kind === 'ambition' && (target.squad_role === 'Generational' || target.squad_role === 'Star')) {
      offeredFeeM = Math.round(offeredFeeM * 1.07 * 10) / 10;
    }
  }
  if (!isFreeAgent && target.release_clause && offeredFeeM > target.release_clause) {
    offeredFeeM = target.release_clause;
  }

  const curWage = target.weekly_wage ?? calculateWeeklyWage(target.overall, target.squad_role || 'Squad', target.age || 24, seller.reputation, sWealth);
  const destWage = calculateWeeklyWage(target.overall, target.squad_role || 'Squad', target.age || 24, buyer.reputation, bWealth);
  const wageBoost = isFreeAgent ? (isUnattachedFA ? 1.04 : 1.16) : isSurgingTalent ? 1.14 : kind === 'ambition' ? 1.1 : 1.04;
  const movingToLowerTier = !isUnattachedFA && ((bTier === 2 && sTier === 1) || bWealth < sWealth * 0.78);
  const offeredWage = isUnattachedFA
    ? Math.max(bTier === 2 ? 2 : 3, Math.round(destWage * rng.uniform(0.92, 1.06)))
    : movingToLowerTier
    ? Math.max(bTier === 2 ? 2 : 3, Math.round(Math.min(Math.max(curWage * wageBoost, destWage), destWage * 1.25) * rng.uniform(0.95, 1.08)))
    : Math.max(bTier === 2 ? 2 : 3, Math.round(Math.max(curWage * wageBoost, destWage) * rng.uniform(0.95, 1.12)));

  if (!isUnattachedFA && bTier === 2 && sTier === 1 && target.overall >= 78) {
    return {
      isFreeAgent,
      fairFeeM,
      offeredFeeM,
      offeredWage,
      canAfford: false,
      rejectReason: 'Tier 2 Club Cannot Attract Tier 1 Star',
    };
  }
  if (isUnattachedFA && bTier === 2 && target.overall >= 79) {
    return {
      isFreeAgent,
      fairFeeM,
      offeredFeeM,
      offeredWage,
      canAfford: false,
      rejectReason: 'Tier 2 Club Cannot Attract Star Free Agent',
    };
  }

  if (movingToLowerTier && curWage > destWage * 1.75 && kind !== 'surplus' && !isFreeAgent) {
    return {
      isFreeAgent,
      fairFeeM,
      offeredFeeM,
      offeredWage,
      canAfford: false,
      rejectReason: 'Wage Demands Exceed Club Budget',
    };
  }

  const bFin = buyer.finances;
  const sFin = seller.finances;

  if (bFin) {
    const canUseCredit = (buyer.board?.ambition ?? 5) >= 6 && (bFin.consecutive_deficit_years || 0) === 0;
    const cashFloor =
      bFin.balance < 0
        ? 0
        : buyerStance === 'STRATEGIC_UPGRADE'
        ? bTier === 2 ? 2.0 : 6.0
        : canUseCredit
        ? -(bTier === 2 ? 2.5 : 7.5) * bWealth
        : bTier === 2 ? 0.4 : 1.2;
    if (!isFreeAgent && (offeredFeeM > bFin.transfer_budget || bFin.balance - offeredFeeM < cashFloor)) {
      return { isFreeAgent, fairFeeM, offeredFeeM, offeredWage, canAfford: false, rejectReason: 'Transfer Budget Insufficient' };
    }
    const maxAllowedFactor =
      isFreeAgent || kind === 'surplus'
        ? (bFin.consecutive_deficit_years || 0) >= 1 ? 1.03 : 1.1
        : (bFin.consecutive_deficit_years || 0) >= 1 ? 1.0 : 1.06;
    if (bFin.weekly_wage_bill + offeredWage > bFin.wage_budget * maxAllowedFactor) {
      return { isFreeAgent, fairFeeM, offeredFeeM, offeredWage, canAfford: false, rejectReason: 'Wage Budget Cap Reached' };
    }
  }

  if (!isFreeAgent) {
    const sellerHealthy =
      !sFin || (sFin.balance > (sTier === 2 ? 7 : 20) && (sFin.consecutive_deficit_years || 0) === 0);
    const clauseTriggered = Boolean(target.release_clause && offeredFeeM >= target.release_clause);
    const isStarOrGen = target.squad_role === 'Generational' || target.squad_role === 'Star';
    const isUntouchableCore =
      sellerPlayerPlan?.action === 'CORNERSTONE' || isOneClubLoyal(target, seller);
    if (
      sellerHealthy &&
      !sellerWantsCashout &&
      !target.transfer_listed &&
      contractLeft >= 2 &&
      !clauseTriggered &&
      ((isUntouchableCore && offeredFeeM < fairFeeM * 1.42) ||
        (isStarOrGen && offeredFeeM < fairFeeM * 1.28))
    ) {
      return {
        isFreeAgent,
        fairFeeM,
        offeredFeeM,
        offeredWage,
        canAfford: false,
        rejectReason: target.release_clause ? 'Star Protected (Release Clause Not Met)' : 'Star Marked Untouchable',
      };
    }
    if (
      sellerHealthy &&
      !sellerWantsCashout &&
      isSurgingTalent &&
      contractLeft >= 2 &&
      kind !== 'surplus' &&
      !clauseTriggered &&
      offeredFeeM < fairFeeM * 1.04
    ) {
      return {
        isFreeAgent,
        fairFeeM,
        offeredFeeM,
        offeredWage,
        canAfford: false,
        rejectReason: 'In-Form Surge Premium Not Met',
      };
    }
    const minAcceptRatio = target.transfer_listed ? 0.78 : isExpiringBargain || sellerWantsCashout ? 0.82 : 0.9;
    if (kind !== 'surplus' && offeredFeeM < fairFeeM * minAcceptRatio) {
      return { isFreeAgent, fairFeeM, offeredFeeM, offeredWage, canAfford: false, rejectReason: 'Fee Below Valuation' };
    }
    if (isDirectRival && !target.transfer_listed && !clauseTriggered && offeredFeeM < fairFeeM * 1.1) {
      return { isFreeAgent, fairFeeM, offeredFeeM, offeredWage, canAfford: false, rejectReason: 'Direct Rival Refusal' };
    }
  }

  if (
    !isUnattachedFA &&
    !(bTier === 1 && sTier === 2) &&
    (buyer.reputation ?? 3.5) < (seller.reputation ?? 3.5) - 0.65 &&
    offeredWage < curWage * 1.45 &&
    kind !== 'surplus' &&
    kind !== 'youth'
  ) {
    return {
      isFreeAgent,
      fairFeeM,
      offeredFeeM,
      offeredWage,
      canAfford: false,
      rejectReason: 'Player Rejected Lower-Reputation Club',
    };
  }

  return { isFreeAgent, fairFeeM, offeredFeeM, offeredWage, canAfford: true };
}

export function executeTransferMove(
  target: Player,
  sLg: string,
  sName: string,
  seller: Club,
  bLg: string,
  bName: string,
  buyer: Club,
  season: number,
  windowName: string,
  kind: 'ambition' | 'surplus' | 'peer' | 'youth',
  rng: RNG,
  quote?: TransferValuationQuote,
  sTier: 1 | 2 = sLg === 'FA' ? 1 : getLeagueTier(sLg),
  bTier: 1 | 2 = getLeagueTier(bLg)
): boolean {
  if ((target.career_stats?.transfers || []).some((t) => t.season === season && t.to !== 'Free Agency')) return false;
  const isUnattachedFA = sLg === 'FA' || sName === 'Free Agency';
  const resolved = quote || evaluateTransferTerms(target, sLg, seller, bLg, buyer, kind, rng, sTier, bTier);
  if (!resolved.canAfford) return false;

  const prevS = target.season_stats || blankSeasonStats();
  const prevR =
    prevS.rating_count > 0 ? Math.round((prevS.rating_sum / prevS.rating_count) * 100) / 100 : 0.0;
  const preTransferMarketValue = target.market_value;
  const cw = careerWithSeason(target);

  const idx = seller.players.indexOf(target);
  if (idx !== -1) seller.players.splice(idx, 1);
  buyer.players.push(target);

  adjustMorale(buyer, kind === 'ambition' ? +0.6 : kind === 'peer' ? +0.4 : +0.2);
  if (!isUnattachedFA) {
    adjustMorale(seller, kind === 'ambition' ? -0.5 : kind === 'peer' ? -0.3 : -0.1);
  }

  target.contract_years_remaining = isUnattachedFA ? rng.randint(2, 4) : rng.randint(3, 5);
  target.weekly_wage = resolved.offeredWage;
  target.pending_transfer = null;
  target.loan_info = undefined;
  target.transfer_listed = false;
  target.transfer_list_reason = undefined;
  const repStep = isUnattachedFA ? 0.25 : (buyer.reputation ?? 3.5) - (seller.reputation ?? 3.5);
  const transferMoraleBoost = repStep >= 0.2 ? 4 : repStep >= -0.2 ? 2 : 0;
  if (transferMoraleBoost > 0) {
    target.attributes.Moral = clamp((target.attributes.Moral ?? 75) + transferMoraleBoost, 28, 99);
    target.morale_drivers = [
      ...(target.morale_drivers || []).filter((d) => d.id !== 'fresh_transfer'),
      {
        id: 'fresh_transfer',
        label: isUnattachedFA ? 'Free Agency Signing' : repStep >= 0.2 ? 'Ambitious Step-Up Move' : 'Fresh Club Challenge',
        delta: transferMoraleBoost,
        impact: 'positive',
        detail: isUnattachedFA
          ? `Signed for ${bName} as a free agent (${windowName} ${season}) on $${resolved.offeredWage}K/wk.`
          : `Joined ${bName} from ${sName} (${windowName} ${season}) on $${resolved.offeredWage}K/wk.`,
      },
    ];
  }
  recalculatePlayerMarketValue(target);
  target.release_clause = calculateReleaseClause(
    target.market_value,
    target.squad_role || 'Squad',
    target.overall,
    season + target.overall
  );

  // Settle buyer & seller ledgers
  const feeM = resolved.offeredFeeM;
  if (buyer.finances) {
    buyer.finances.balance = Math.round((buyer.finances.balance - feeM) * 100) / 100;
    buyer.finances.transfer_budget = Math.round(Math.max(0, buyer.finances.transfer_budget - feeM) * 100) / 100;
    buyer.finances.season_expenses.transfer_fees =
      Math.round((buyer.finances.season_expenses.transfer_fees + feeM) * 100) / 100;
    buyer.finances.weekly_wage_bill = calculateSquadWageBill(buyer.players, buyer.finances.league_wealth_tier);
  }
  if (!isUnattachedFA && seller.finances) {
    seller.finances.balance = Math.round((seller.finances.balance + feeM) * 100) / 100;
    seller.finances.transfer_budget =
      Math.round((seller.finances.transfer_budget + feeM * 0.55) * 100) / 100;
    seller.finances.season_revenue.player_sales =
      Math.round((seller.finances.season_revenue.player_sales + feeM) * 100) / 100;
    seller.finances.weekly_wage_bill = calculateSquadWageBill(seller.players, seller.finances.league_wealth_tier);
  }

  target.career_stats = target.career_stats || blankCareerStats();
  target.career_stats.transfers = target.career_stats.transfers || [];
  target.career_stats.transfers.push({
    season,
    window: windowName,
    kind,
    from: isUnattachedFA ? 'Free Agency' : sName,
    from_lg: isUnattachedFA ? 'FA' : sLg,
    ...(isUnattachedFA ? {} : { from_tier: sTier }),
    to: bName,
    to_lg: bLg,
    to_tier: bTier,
    fee_paid: feeM,
    wage_agreed: resolved.offeredWage,
    is_free_agent: resolved.isFreeAgent,
    prev_goals: prevS.goals || 0,
    prev_assists: prevS.assists || 0,
    prev_rating: prevR,
    age_at_transfer: target.age,
    overall_at_transfer: target.overall,
    market_value_at_transfer: preTransferMarketValue,
    bdor_wins_at_transfer: target.career_stats.ballon_dor_wins || 0,
    career_goals_at_transfer: cw.goals || 0,
    career_apps_at_transfer: cw.apps || 0,
  });
  return true;
}

export interface TransferExecutedEvent {
  player: Player;
  from: string;
  fromLg: string;
  to: string;
  toLg: string;
  feeM: number;
  isFreeAgent: boolean;
  wageK: number;
  kind: 'ambition' | 'surplus' | 'peer' | 'youth';
}

export interface TransferWindowOptions {
  freeAgents?: Player[];
  retiredPlayers?: RetiredPlayer[];
  maxClubArrivalsThisCall?: number;
  windowProgressFraction?: number;
  reserveLoanSlots?: boolean;
}

export function runTransferWindow(
  db: Record<string, LeagueEntry>,
  season: number,
  rng: RNG,
  windowName = 'Summer',
  maxMoves?: number,
  rejectedLog?: RejectedTransferRecord[],
  touchedClubsOut?: Set<Club>,
  onTransferExecuted?: (ev: TransferExecutedEvent) => void,
  options?: TransferWindowOptions
): number {
  const freeAgents = options?.freeAgents;
  for (const lg of Object.values(db)) {
    for (const c of Object.values(lg.clubs)) {
      for (const p of c.players || []) {
        recalculatePlayerMarketValue(p);
      }
    }
  }
  for (const fa of freeAgents || []) {
    recalculatePlayerMarketValue(fa);
  }

  let moved = 0;
  const isSummer = windowName === 'Summer';
  const minKeep = isSummer ? 19 : 20;
  const maxSellsPerClub = isSummer ? 10 : 5;
  const progressFraction = Math.max(0.15, Math.min(1.0, options?.windowProgressFraction ?? 1.0));
  const maxClubArrivalsThisCall = options?.maxClubArrivalsThisCall ?? 99;
  const reserveLoanSlots = options?.reserveLoanSlots ?? true;

  const movedKeys = new Set<string>();
  const buysCount: Record<string, number> = {};
  const sellsCount: Record<string, number> = {};
  const tierOf = (lgCode: string): 1 | 2 => (lgCode === 'FA' ? 1 : getLeagueTier(lgCode, db[lgCode]));

  const seasonDeals = countSeasonClubDeals(db, season, freeAgents, options?.retiredPlayers);
  const targetsByClub = new Map<string, ClubSeasonDealTargets>();

  const recordRejection = (
    p: Player,
    from: string,
    to: string,
    quote: TransferValuationQuote
  ) => {
    if (!rejectedLog || rejectedLog.length >= 60 || p.overall < 76) return;
    if (rejectedLog.some((r) => r.player_name === p.name && r.to === to && r.window === windowName)) return;
    rejectedLog.push({
      season,
      window: windowName,
      player_name: p.name,
      player_pos: p.position,
      player_ovr: p.overall,
      from,
      to,
      offered_fee: quote.offeredFeeM,
      valuation: quote.fairFeeM,
      reason: quote.rejectReason || 'Negotiations Collapsed',
    });
  };

  const allClubsRaw: Array<{ lg: string; cname: string; club: Club; sortScore: number }> = [];
  for (const [lg, info] of Object.entries(db)) {
    for (const [cname, cinfo] of Object.entries(info.clubs)) {
      const targets = getClubSeasonDealTargets(cname, cinfo, season);
      targetsByClub.set(cname, targets);
      const promoBoost = targets.isPromoted ? 1.4 : 0;
      const sortScore =
        cinfo.reputation + promoBoost + ((cinfo.morale ?? 75.0) - 75.0) * 0.04 + rng.uniform(-0.25, 0.25);
      allClubsRaw.push({ lg, cname, club: cinfo, sortScore });
    }
  }
  allClubsRaw.sort((a, b) => b.sortScore - a.sortScore);
  const allClubs = allClubsRaw.map((x) => [x.lg, x.cname, x.club] as [string, string, Club]);

  const remainingBuySlots = (cname: string, club: Club): number => {
    if (club.players.length >= MAX_SQUAD_BUY) return 0;
    const targets = targetsByClub.get(cname) || getClubSeasonDealTargets(cname, club, season);
    const deal = seasonDeals.get(cname);
    const curArrivals = deal?.arrivals ?? 0;
    const curLoansIn = deal?.loansIn ?? 0;
    const windowTarget = isSummer ? targets.summerArrivalsTarget : targets.totalArrivalsTarget;
    const progressCap =
      progressFraction >= 0.999 ? windowTarget : Math.max(curArrivals, Math.ceil(windowTarget * progressFraction));
    const plannedLoansReserve = reserveLoanSlots
      ? Math.min(
          isSummer ? (targets.isPromoted ? 3 : 2) : targets.isPromoted ? 1 : 0,
          Math.max(0, targets.maxLoansInSeason - curLoansIn)
        )
      : 0;
    const transferCeiling = Math.max(curArrivals, Math.min(progressCap, windowTarget - plannedLoansReserve));
    const bySeason = Math.max(0, transferCeiling - curArrivals);
    const byCall = Math.max(0, maxClubArrivalsThisCall - (buysCount[cname] || 0));
    return Math.min(bySeason, byCall);
  };

  const starterRanksByClub = new Map<Club, Set<string>>();
  const starterAvgByClub = new Map<Club, Record<string, number>>();
  const planMapByClub = new Map<Club, Map<string, ManagerPlayerPlan>>();
  const valBreakdownByPlayer = new Map<Player, ReturnType<typeof getMarketValuationBreakdown>>();

  const getStarterAvg = (club: Club): Record<string, number> => {
    let cached = starterAvgByClub.get(club);
    if (!cached) {
      cached = starterAvg(club.players);
      starterAvgByClub.set(club, cached);
    }
    return cached;
  };

  const getClubPlanMap = (club: Club): Map<string, ManagerPlayerPlan> => {
    let cached = planMapByClub.get(club);
    if (!cached) {
      cached = new Map<string, ManagerPlayerPlan>();
      for (const pp of club.manager?.season_plan?.playerPlans || []) {
        cached.set(pp.playerId, pp);
        cached.set(pp.playerName, pp);
      }
      planMapByClub.set(club, cached);
    }
    return cached;
  };

  const getValInfo = (p: Player) => {
    let cached = valBreakdownByPlayer.get(p);
    if (!cached) {
      cached = getMarketValuationBreakdown(p);
      valBreakdownByPlayer.set(p, cached);
    }
    return cached;
  };

  const buildStartersSet = (club: Club): Set<string> => {
    const cached = starterRanksByClub.get(club);
    if (cached) return cached;
    const set = new Set<string>();
    const byPos: Record<string, Player[]> = {};
    for (const p of club.players) {
      if (!byPos[p.position]) byPos[p.position] = [];
      byPos[p.position].push(p);
    }
    for (const [pos, list] of Object.entries(byPos)) {
      list.sort((a, b) => b.overall - a.overall);
      const need = STARTER_NEED[pos] ?? 1;
      for (const sp of list.slice(0, need)) set.add(playerKey(sp));
    }
    starterRanksByClub.set(club, set);
    return set;
  };

  const canMoveOut = (sName: string, seller: Club, p: Player): boolean => {
    if (sName === 'Free Agency') {
      return !movedKeys.has(playerKey(p)) && !p.career_ending_injury;
    }
    if (movedKeys.has(playerKey(p))) return false;
    if (p.pending_transfer || p.loan_info?.active) return false;
    if (p.career_ending_injury || (p.season_stats?.injured_weeks || 0) >= 20) return false;
    const isFree = (p.contract_years_remaining ?? 2) <= 0;
    const transfers = p.career_stats?.transfers || [];
    if (transfers.length > 0 && !isFree) {
      const lastTx = transfers[transfers.length - 1];
      if (lastTx.season === season && lastTx.to !== 'Free Agency') return false;
      const isStarOrGen = p.squad_role === 'Generational' || p.squad_role === 'Star';
      const minCooldown = isStarOrGen && (p.contract_years_remaining ?? 2) > 1 ? 2 : 1;
      if (season - lastTx.season < minCooldown) return false;
    }
    if (seller.players.length <= minKeep) return false;
    if ((sellsCount[sName] || 0) >= maxSellsPerClub) return false;
    let depth = 0;
    const minReq = MIN_DEPTH[p.position] ?? 1;
    const countOwnedOnly = p.position === 'GK';
    for (let i = 0; i < seller.players.length; i++) {
      const sp = seller.players[i];
      if (sp.position === p.position && (!countOwnedOnly || !sp.loan_info?.active)) {
        depth++;
        if (depth > minReq) return true;
      }
    }
    return false;
  };

  const commitMove = (
    p: Player,
    sLg: string,
    sName: string,
    seller: Club,
    bLg: string,
    bName: string,
    buyer: Club,
    kind: 'ambition' | 'surplus' | 'peer' | 'youth',
    quote?: TransferValuationQuote
  ): boolean => {
    const success = executeTransferMove(
      p,
      sLg,
      sName,
      seller,
      bLg,
      bName,
      buyer,
      season,
      windowName,
      kind,
      rng,
      quote,
      tierOf(sLg),
      tierOf(bLg)
    );
    if (!success) return false;
    movedKeys.add(playerKey(p));
    if (sName !== 'Free Agency') {
      starterRanksByClub.delete(seller);
      starterAvgByClub.delete(seller);
      sellsCount[sName] = (sellsCount[sName] || 0) + 1;
      const sDeal = seasonDeals.get(sName);
      if (sDeal) {
        sDeal.departures += 1;
        sDeal.transfersOut += 1;
      }
      if (touchedClubsOut) touchedClubsOut.add(seller);
    }
    starterRanksByClub.delete(buyer);
    starterAvgByClub.delete(buyer);
    valBreakdownByPlayer.delete(p);
    if (touchedClubsOut) touchedClubsOut.add(buyer);

    buysCount[bName] = (buysCount[bName] || 0) + 1;
    const bDeal = seasonDeals.get(bName);
    const lastTx = p.career_stats?.transfers?.[p.career_stats.transfers.length - 1];
    const isFa = lastTx?.is_free_agent ?? quote?.isFreeAgent ?? false;
    if (bDeal) {
      bDeal.arrivals += 1;
      if (isFa) bDeal.freeAgentsIn += 1;
      else bDeal.transfersIn += 1;
    }
    moved++;
    if (onTransferExecuted) {
      onTransferExecuted({
        player: p,
        from: sName,
        fromLg: sLg,
        to: bName,
        toLg: bLg,
        feeM: lastTx?.fee_paid ?? quote?.offeredFeeM ?? 0,
        isFreeAgent: isFa,
        wageK: lastTx?.wage_agreed ?? quote?.offeredWage ?? p.weekly_wage ?? 0,
        kind,
      });
    }
    return true;
  };

  // Pre-index club players by position for fast lookup
  const clubPlayersByPos: Record<string, Array<{ sLg: string; sName: string; seller: Club; p: Player }>> = {};
  for (const [sLg, sName, seller] of allClubs) {
    for (const p of seller.players) {
      if (!clubPlayersByPos[p.position]) clubPlayersByPos[p.position] = [];
      clubPlayersByPos[p.position].push({ sLg, sName, seller, p });
    }
  }

  const computeStyleFitBonus = (player: Player, clubStyle?: string): number => {
    const mods = GEN_STYLE_MODS[clubStyle || 'Balanced'];
    if (!mods) return 0;
    let fit = 0;
    const attrs = player.attributes as Record<string, number>;
    for (const [k, w] of Object.entries(mods)) {
      if (k in attrs) fit += ((attrs[k] - 68) * w) / 95;
    }
    return Math.max(-1.2, Math.min(2.2, fit));
  };

  // 1) Ambition & Depth Paid Transfers: clubs execute primary paid targets BEFORE free-agent sweeps
  const maxAmbitionPasses = isSummer ? 8 : 4;
  const runAmbitionPasses = (passStart: number, passEnd: number) => {
    for (let pass = passStart; pass < passEnd; pass++) {
      if (maxMoves !== undefined && moved >= maxMoves) break;
      const buyers = [...allClubs];
      if (pass > 0) rng.shuffle(buyers);
      if (pass <= 2) {
        buyers.sort((a, b) => {
          const ap = targetsByClub.get(a[1])?.isPromoted ? 1 : 0;
          const bp = targetsByClub.get(b[1])?.isPromoted ? 1 : 0;
          return bp - ap;
        });
      }

      for (const [buyerLg, buyerName, buyer] of buyers) {
        if (maxMoves !== undefined && moved >= maxMoves) break;
        if (remainingBuySlots(buyerName, buyer) <= 0) continue;
        const squad = buyer.players;
        if (squad.length >= MAX_SQUAD_BUY || !squad.length) continue;

        const bTier = tierOf(buyerLg);
        const bPlan = buyer.manager?.season_plan;
        const bStance = bPlan?.financialStance;
        const isDepthPass = pass >= 2;
        if (bStance === 'FFP_AUSTERITY' && pass > 1 && (buyer.finances?.transfer_budget ?? 0) < (bTier === 2 ? 1.5 : 5)) {
          continue;
        }

        const starters = getStarterAvg(buyer);
        const posCounts: Record<string, number> = {};
        for (const pl of squad) posCounts[pl.position] = (posCounts[pl.position] || 0) + 1;
        const shallowPositions = Object.keys(STARTER_NEED)
          .filter((pos) => (posCounts[pos] || 0) < (pos === 'CB' || pos === 'CM' || pos === 'ST' ? 3 : 2))
          .sort((a, b) => (posCounts[a] || 0) - (posCounts[b] || 0));
        const weakPositions = Object.entries(starters)
          .sort((a, b) => a[1] - b[1])
          .slice(0, 5)
          .map(([pos]) => pos);
        const criticalOrHighNeeds = (bPlan?.recruitmentPriorities || [])
          .filter((rp) => rp.urgency === 'Critical' || rp.urgency === 'High')
          .map((rp) => rp.position);
        const plannedNeeds = (bPlan?.recruitmentPriorities || []).map((rp) => rp.position);
        const combinedTargets = isDepthPass
          ? [...new Set([...criticalOrHighNeeds, ...shallowPositions, ...weakPositions, ...plannedNeeds])]
          : [...new Set([...criticalOrHighNeeds, ...plannedNeeds, ...weakPositions])];
        const targetPos = combinedTargets[pass % Math.max(1, combinedTargets.length)] || 'ST';
        const targetPriority = bPlan?.recruitmentPriorities?.find((rp) => rp.position === targetPos);
        const priorityUrgencyBoost =
          bStance === 'WARCHEST_PUSH'
            ? targetPriority?.urgency === 'Critical' ? 3.2 : targetPriority?.urgency === 'High' ? 1.5 : 0.4
            : targetPriority?.urgency === 'Critical' ? 1.8 : targetPriority?.urgency === 'High' ? 0.9 : 0;
        const currentNeedOvr = starters[targetPos] ?? 70;
        const hasBigWarchest =
          (buyer.finances?.transfer_budget ?? 0) >= (bTier === 2 ? 6 : 24) || bStance === 'WARCHEST_PUSH';
        const depthDrop = isDepthPass ? (targetsByClub.get(buyerName)?.isPromoted ? 4 : 3) : 0;
        const minOvrFloor =
          bTier === 2
            ? Math.max(60, Math.round(currentNeedOvr - depthDrop + (hasBigWarchest || isDepthPass ? 0 : 1)))
            : Math.max(67, Math.round(currentNeedOvr - depthDrop + (currentNeedOvr >= 82 || hasBigWarchest || isDepthPass ? 0 : 1)));

        let bestAffordable: { sLg: string; sName: string; seller: Club; p: Player; score: number; quote: TransferValuationQuote } | null = null;
        let topRejected: { sName: string; p: Player; score: number; quote: TransferValuationQuote } | null = null;

        const posCandidates = clubPlayersByPos[targetPos] || [];
        for (const cand of posCandidates) {
          const { sLg, sName, seller, p } = cand;
          if (seller === buyer) continue;
          if (seller.players.length <= minKeep) continue;
          const sTier = tierOf(sLg);
          const allowT2ToT1 = bTier === 1 && sTier === 2;
          const repGap = buyer.reputation - seller.reputation;
          if (repGap < (isDepthPass ? -0.65 : -0.35) && !allowT2ToT1) continue;

          const isEliteProspect =
            hasBigWarchest &&
            bTier === 1 &&
            p.age <= 22 &&
            (p.potential ?? p.overall) >= Math.max(85, currentNeedOvr + 3) &&
            p.overall >= Math.max(72, currentNeedOvr - 3);
          if (p.overall < minOvrFloor && !isEliteProspect) continue;
          if (!canMoveOut(sName, seller, p)) continue;
          if (isOneClubLoyal(p, seller) && !p.transfer_listed) continue;
          if (allowT2ToT1) {
            const isExceptionalT2 =
              p.overall >= 74 || (p.age <= 23 && (p.potential ?? p.overall) >= 82 && p.overall >= 69);
            if (!isExceptionalT2) continue;
          }
          if (bTier === 2 && sTier === 1 && p.overall >= 78) continue;

          const sellerStarters = buildStartersSet(seller);
          const sellerStance = seller.manager?.season_plan?.financialStance;
          const sellerPlans = getClubPlanMap(seller);
          const sellerPlan = sellerPlans.get(p.id) || sellerPlans.get(p.name);
          const isSellerStarter = sellerStarters.has(playerKey(p));
          const isPlannedSale =
            Boolean(p.transfer_listed) ||
            sellerPlan?.action === 'SELL_HIGH' ||
            sellerPlan?.action === 'EXPIRING_CASHOUT' ||
            sellerPlan?.action === 'SURPLUS_OFFLOAD' ||
            (sellerStance === 'ACADEMY_PIPELINE' &&
              p.age >= 27 &&
              !isSellerStarter &&
              p.market_value >= (sTier === 2 ? 3 : 14) * 1_000_000);
          const isProtectedCore =
            sellerPlan?.action === 'CORNERSTONE' ||
            sellerPlan?.action === 'WONDERKID_FAST_TRACK' ||
            sellerPlan?.action === 'SUCCESSION_HEIR';

          if (!allowT2ToT1 && repGap < 0.05 && isSellerStarter && !isPlannedSale && !isDepthPass) continue;
          // Allow occasional marquee attempts on protected stars when repGap >= 0.15 so star rejections get recorded cleanly
          if (isProtectedCore && !p.transfer_listed && repGap < 0.15 && (p.contract_years_remaining ?? 2) > 1) continue;
          const contractLeft = p.contract_years_remaining ?? 2;
          const valInfo = getValInfo(p);
          const isHotSurge = valInfo.formMultiplier >= 1.1 || valInfo.momentumMultiplier >= 1.07;
          if (!allowT2ToT1 && contractLeft > 3 && repGap < 0.4 && isSellerStarter && !isHotSurge && !isPlannedSale) continue;

          if (bStance === 'FFP_AUSTERITY' && (p.market_value > (bTier === 2 ? 2.0 : 7.0) * 1_000_000 || (p.weekly_wage ?? 20) > (bTier === 2 ? 16 : 50))) {
            continue;
          }

          const prevTransfers = p.career_stats?.transfers || [];
          const settledPenalty =
            prevTransfers.length > 0 && season - prevTransfers[prevTransfers.length - 1].season === 2 ? -1.5 : 0;

          const bargainBoost = contractLeft <= 1 || p.transfer_listed ? 3.2 : 0;
          const surgeBoost = (valInfo.formMultiplier - 1.0) * 7.5 + (valInfo.momentumMultiplier - 1.0) * 5.0;
          const planSaleBonus =
            isPlannedSale ? (p.transfer_listed || sellerStance === 'ACADEMY_PIPELINE' || sellerStance === 'FFP_AUSTERITY' ? 3.8 : 2.6) : 0;
          const buyerYouthPref =
            bStance === 'ACADEMY_PIPELINE' ? (p.age <= 23 ? 2.5 : p.age >= 28 ? -3.5 : 0) : 0;
          const prospectPotentialBonus = isEliteProspect ? ((p.potential ?? p.overall) - currentNeedOvr) * 0.9 : 0;
          const styleFitBonus = computeStyleFitBonus(p, buyer.playing_style || buyer.academy_focus);

          const score =
            (p.overall - currentNeedOvr) * 2.0 +
            prospectPotentialBonus +
            (4 - contractLeft) * 1.4 +
            bargainBoost +
            surgeBoost +
            planSaleBonus +
            buyerYouthPref +
            priorityUrgencyBoost +
            styleFitBonus +
            (isSellerStarter ? 0 : 2.4) +
            repGap * 1.4 +
            (allowT2ToT1 ? 2.5 : 0) +
            settledPenalty +
            rng.uniform(-1.2, 1.2);

          const kind = isDepthPass && !isSellerStarter ? 'surplus' : 'ambition';
          const quote = evaluateTransferTerms(p, sLg, seller, buyerLg, buyer, kind, rng, sTier, bTier, valInfo);
          if (!quote.canAfford) {
            if (!topRejected || score > topRejected.score) {
              topRejected = { sName, p, score, quote };
            }
            continue;
          }
          if (!bestAffordable || score > bestAffordable.score) {
            bestAffordable = { sLg, sName, seller, p, score, quote };
          }
        }

        if (topRejected && (!bestAffordable || topRejected.score > bestAffordable.score + 1.5)) {
          recordRejection(topRejected.p, topRejected.sName, buyerName, topRejected.quote);
        }
        if (!bestAffordable) continue;
        commitMove(
          bestAffordable.p,
          bestAffordable.sLg,
          bestAffordable.sName,
          bestAffordable.seller,
          buyerLg,
          buyerName,
          buyer,
          'ambition',
          bestAffordable.quote
        );
      }
    }
  };

  runAmbitionPasses(0, isSummer ? 3 : 2);

  // 1b) Bosman & Unattached Free Agent Signings (contract_years_remaining === 0 or state.free_agents)
  {
    const virtualFaSeller = freeAgents
      ? ({ id: 'FA', reputation: 3.1, morale: 75, players: freeAgents } as unknown as Club)
      : null;
    const bosmanPool: Array<{ sLg: string; sName: string; seller: Club; p: Player }> = [];
    for (const [sLg, sName, seller] of allClubs) {
      for (const p of seller.players) {
        if ((p.contract_years_remaining ?? 2) === 0 && p.overall >= 60) {
          bosmanPool.push({ sLg, sName, seller, p });
        }
      }
    }
    if (virtualFaSeller && freeAgents?.length) {
      for (const p of freeAgents) {
        if (p.overall >= 58) {
          bosmanPool.push({ sLg: 'FA', sName: 'Free Agency', seller: virtualFaSeller, p });
        }
      }
    }
    bosmanPool.sort((a, b) => b.p.overall - a.p.overall);
    for (const cand of bosmanPool) {
      if (maxMoves !== undefined && moved >= maxMoves) break;
      if (!canMoveOut(cand.sName, cand.seller, cand.p)) continue;
      const isUnattachedFA = cand.sLg === 'FA';
      const sTier = isUnattachedFA ? 1 : tierOf(cand.sLg);
      const valInfo = getValInfo(cand.p);
      let bestFreeDest: { bLg: string; bName: string; buyer: Club; score: number; quote: TransferValuationQuote } | null = null;
      for (const [bLg, bName, buyer] of allClubs) {
        if (buyer === cand.seller || buyer.players.length >= MAX_SQUAD_BUY) continue;
        if (remainingBuySlots(bName, buyer) <= 0) continue;
        const targets = targetsByClub.get(bName)!;
        const curFaIn = seasonDeals.get(bName)?.freeAgentsIn ?? 0;
        const faCapThisWindow = Math.max(1, targets.maxFreeAgentsInSeason - (isSummer ? 1 : 0));
        if (curFaIn >= faCapThisWindow) continue;
        const bTier = tierOf(bLg);
        if (bTier === 1 && cand.p.overall < 67) continue;
        if (bTier === 2 && (isUnattachedFA ? cand.p.overall >= 79 : sTier === 1 && cand.p.overall >= 78)) continue;
        const bStarters = getStarterAvg(buyer);
        const gain = cand.p.overall - (bStarters[cand.p.position] ?? 65);
        const minGain = targets.isPromoted ? -4 : -2;
        if (gain < minGain) continue;
        const quote = evaluateTransferTerms(cand.p, cand.sLg, cand.seller, bLg, buyer, 'ambition', rng, sTier, bTier, valInfo);
        if (!quote.canAfford) {
          if (!isUnattachedFA && gain >= 3) recordRejection(cand.p, cand.sName, bName, quote);
          continue;
        }
        const formBonus = (valInfo.formMultiplier - 1.0) * 4.5 + (valInfo.momentumMultiplier - 1.0) * 3.0;
        const promoBonus = targets.isPromoted ? 2.5 : 0;
        const score =
          gain * 2.0 +
          formBonus +
          promoBonus +
          ((buyer.reputation ?? 3.5) - (cand.seller.reputation ?? 3.2)) * 1.2 +
          rng.uniform(-1, 1);
        if (!bestFreeDest || score > bestFreeDest.score) {
          bestFreeDest = { bLg, bName, buyer, score, quote };
        }
      }
      if (bestFreeDest) {
        commitMove(cand.p, cand.sLg, cand.sName, cand.seller, bestFreeDest.bLg, bestFreeDest.bName, bestFreeDest.buyer, 'ambition', bestFreeDest.quote);
      }
    }
  }

  runAmbitionPasses(isSummer ? 3 : 2, maxAmbitionPasses);

  // 2) Peer / Prime Churn: comparable-tier clubs sign prime players wanting a fresh challenge
  const peerLimit = maxMoves !== undefined ? Math.min(maxMoves - moved, isSummer ? 55 : 28) : isSummer ? 220 : 85;
  let peerMoves = 0;
  const peerBuyers = [...allClubs];
  rng.shuffle(peerBuyers);
  for (const [buyerLg, buyerName, buyer] of peerBuyers) {
    if (maxMoves !== undefined && moved >= maxMoves) break;
    if (peerMoves >= peerLimit) break;
    if (remainingBuySlots(buyerName, buyer) <= 0) continue;
    if (buyer.manager?.season_plan?.financialStance === 'FFP_AUSTERITY') continue;

    const bTier = tierOf(buyerLg);
    const peerMinOvr = bTier === 2 ? 61 : 70;
    const bStarters = getStarterAvg(buyer);
    const peerPositions = Object.entries(bStarters)
      .sort((a, b) => a[1] - b[1])
      .slice(0, 4)
      .map(([pos]) => pos);

    let bestPeer: { sLg: string; sName: string; seller: Club; p: Player; score: number; quote: TransferValuationQuote } | null = null;
    for (const targetPos of peerPositions) {
      for (const cand of clubPlayersByPos[targetPos] || []) {
        const { sLg, sName, seller, p } = cand;
        if (seller === buyer) continue;
        const sTier = tierOf(sLg);
        if (Math.abs(buyer.reputation - seller.reputation) > 0.95) continue;
        if (seller.players.length <= minKeep) continue;
        if (bTier === 2 && sTier === 1 && p.overall >= 78) continue;
        if (p.age < 22 || p.age > 32 || p.overall < peerMinOvr) continue;
        const gain = p.overall - (bStarters[p.position] ?? 65);
        if (gain < -3) continue;
        if (!canMoveOut(sName, seller, p)) continue;
        if (isOneClubLoyal(p, seller)) continue;
        const contractLeft = p.contract_years_remaining ?? 2;
        if (contractLeft > 3 && rng.random() > 0.6) continue;
        const valInfo = getValInfo(p);
        const quote = evaluateTransferTerms(p, sLg, seller, buyerLg, buyer, 'peer', rng, sTier, bTier, valInfo);
        if (!quote.canAfford) {
          if (gain >= 3) recordRejection(p, sName, buyerName, quote);
          continue;
        }
        const styleFit = buyer.playing_style === seller.playing_style ? 0.5 : 0;
        const bargainBoost = contractLeft <= 1 ? 2.4 : 0;
        const surgeBoost = (valInfo.formMultiplier - 1.0) * 5.0 + (valInfo.momentumMultiplier - 1.0) * 3.5;
        const score = gain * 1.8 + (4 - contractLeft) + bargainBoost + surgeBoost + styleFit + rng.uniform(-2.0, 2.0);
        if (!bestPeer || score > bestPeer.score) {
          bestPeer = { sLg, sName, seller, p, score, quote };
        }
      }
    }
    if (!bestPeer) continue;
    if (commitMove(bestPeer.p, bestPeer.sLg, bestPeer.sName, bestPeer.seller, buyerLg, buyerName, buyer, 'peer', bestPeer.quote)) {
      peerMoves++;
    }
  }

  // 3) Young Prospect Mobility: U23 rotation players seek first-team football at smaller/mid-tier clubs
  const youthLimit = maxMoves !== undefined ? Math.min(maxMoves - moved, isSummer ? 35 : 18) : isSummer ? 150 : 55;
  let youthMoves = 0;
  const youthPool: Array<{ sLg: string; sName: string; seller: Club; p: Player }> = [];
  for (const [sLg, sName, seller] of allClubs) {
    const sellerStarters = buildStartersSet(seller);
    for (const p of seller.players) {
      if (p.age <= 24 && p.overall >= 62 && p.overall <= 83 && !sellerStarters.has(playerKey(p))) {
        youthPool.push({ sLg, sName, seller, p });
      }
    }
  }
  rng.shuffle(youthPool);
  for (const cand of youthPool) {
    if (maxMoves !== undefined && moved >= maxMoves) break;
    if (youthMoves >= youthLimit) break;
    if (!canMoveOut(cand.sName, cand.seller, cand.p)) continue;
    if (isOneClubLoyal(cand.p, cand.seller)) continue;
    const sTier = tierOf(cand.sLg);
    const valInfo = getValInfo(cand.p);

    let bestDest: { bLg: string; bName: string; buyer: Club; score: number; quote: TransferValuationQuote } | null = null;
    for (const [bLg, bName, buyer] of allClubs) {
      if (buyer === cand.seller || buyer.players.length >= MAX_SQUAD_BUY) continue;
      if (remainingBuySlots(bName, buyer) <= 0) continue;
      if (buyer.reputation > cand.seller.reputation + 0.25) continue;
      const bTier = tierOf(bLg);
      if (bTier === 2 && sTier === 1 && cand.p.overall >= 78) continue;
      if (bTier === 1 && cand.p.overall < 67) continue;
      const bStarters = getStarterAvg(buyer);
      const gain = cand.p.overall - (bStarters[cand.p.position] ?? 55);
      if (gain < -3) continue;
      const quote = evaluateTransferTerms(cand.p, cand.sLg, cand.seller, bLg, buyer, 'youth', rng, sTier, bTier, valInfo);
      if (!quote.canAfford) continue;
      const bargainBoost = (cand.p.contract_years_remaining ?? 2) <= 1 ? 1.5 : 0;
      const formBoost = (valInfo.formMultiplier - 1.0) * 4.0;
      const score = gain * 1.5 + (cand.p.potential - cand.p.overall) * 0.4 + bargainBoost + formBoost + rng.uniform(-1.5, 1.5);
      if (!bestDest || score > bestDest.score) {
        bestDest = { bLg, bName, buyer, score, quote };
      }
    }
    if (!bestDest) continue;
    if (commitMove(cand.p, cand.sLg, cand.sName, cand.seller, bestDest.bLg, bestDest.bName, bestDest.buyer, 'youth', bestDest.quote)) {
      youthMoves++;
    }
  }

  // 4) Trickle-down surplus & promoted-club clearouts: sell non-core depth to clubs still seeking arrivals
  const donors = allClubs.filter(([, cname, c]) => {
    const deal = seasonDeals.get(cname);
    const needDepartures = (deal?.departures ?? 0) <= (deal?.arrivals ?? 0);
    return (
      c.players.length >= 20 ||
      needDepartures ||
      targetsByClub.get(cname)?.isPromoted ||
      c.manager?.season_plan?.financialStance === 'FFP_AUSTERITY' ||
      (c.manager?.season_plan?.financialStance === 'ACADEMY_PIPELINE' && c.players.length >= 19) ||
      (c.finances?.consecutive_deficit_years || 0) >= 1 ||
      (c.finances ? c.finances.weekly_wage_bill > c.finances.wage_budget * 1.02 || c.finances.balance < 1.5 : false)
    );
  });
  rng.shuffle(donors);
  for (const [sLg, sName, seller] of donors) {
    if ((sellsCount[sName] || 0) >= maxSellsPerClub) continue;
    const sellerStance = seller.manager?.season_plan?.financialStance;
    const isOverBudget = Boolean(
      seller.finances &&
        (seller.finances.weekly_wage_bill > seller.finances.wage_budget * 1.02 ||
          (seller.finances.consecutive_deficit_years || 0) >= 1 ||
          seller.finances.balance < 1.5)
    );
    const isPromoted = targetsByClub.get(sName)?.isPromoted ?? false;
    const outgoingPasses = isSummer
      ? isPromoted || seller.players.length >= 23 || isOverBudget || sellerStance === 'FFP_AUSTERITY'
        ? 4
        : 2
      : 2;
    const sTier = tierOf(sLg);
    for (let op = 0; op < outgoingPasses; op++) {
      if (maxMoves !== undefined && moved >= maxMoves) break;
      if (seller.players.length <= minKeep || (sellsCount[sName] || 0) >= maxSellsPerClub) break;

      const sellerStarters = buildStartersSet(seller);
      const sellerPlanMap = getClubPlanMap(seller);
      const inFFP =
        sellerStance === 'FFP_AUSTERITY' ||
        (seller.finances?.consecutive_deficit_years || 0) >= 1 ||
        Boolean(seller.finances && seller.finances.weekly_wage_bill > seller.finances.wage_budget * 1.02);
      const isPipelineSeller = sellerStance === 'ACADEMY_PIPELINE';
      const minCashOutM = sTier === 2 ? 0.9 : 3.5;

      const cands = seller.players.filter((p) => {
        if (!canMoveOut(sName, seller, p)) return false;
        const plan = sellerPlanMap.get(p.id) || sellerPlanMap.get(p.name);
        if (!p.transfer_listed && (plan?.action === 'WONDERKID_FAST_TRACK' || plan?.action === 'SUCCESSION_HEIR' || plan?.action === 'CORNERSTONE')) {
          return false;
        }
        if (p.transfer_listed || plan?.action === 'SELL_HIGH' || plan?.action === 'EXPIRING_CASHOUT' || plan?.action === 'SURPLUS_OFFLOAD') {
          return true;
        }
        // Let truly low-value expiring deadwood wind down their contract instead of forcing pointless transfers
        const valM = (p.market_value || 0) / 1_000_000;
        if ((p.contract_years_remaining ?? 1) <= 1 && valM < minCashOutM && !inFFP) {
          return false;
        }
        const isStarter = sellerStarters.has(playerKey(p));
        if (!isStarter) return true;
        if (inFFP && p.overall >= (sTier === 2 ? 66 : 76) && !isOneClubLoyal(p, seller)) return true;
        if (isPipelineSeller && p.age >= 27 && valM >= (sTier === 2 ? 3 : 15) && !isOneClubLoyal(p, seller)) return true;
        return p.age >= 31 && (p.contract_years_remaining ?? 1) <= 2 && !isOneClubLoyal(p, seller);
      });
      if (!cands.length) break;

      const plannedOut = cands.filter((p) => {
        const a = (sellerPlanMap.get(p.id) || sellerPlanMap.get(p.name))?.action;
        return Boolean(p.transfer_listed) || a === 'SELL_HIGH' || a === 'EXPIRING_CASHOUT' || a === 'SURPLUS_OFFLOAD';
      });
      const expOrVet = cands.filter((p) => (p.contract_years_remaining ?? 1) <= 2 || p.age >= 29);
      const pool = plannedOut.length ? plannedOut : inFFP ? cands : expOrVet.length ? expOrVet : cands;
      const scoredPool = [...pool].sort((a, b) => {
        const aListed = a.transfer_listed ? 1 : 0;
        const bListed = b.transfer_listed ? 1 : 0;
        if (aListed !== bListed) return bListed - aListed;
        if (inFFP) return (b.weekly_wage || 0) - (a.weekly_wage || 0);
        if (isPipelineSeller) return (b.market_value || 0) - (a.market_value || 0);
        // Prioritize highest surplus market value or excess wage earners over random selection
        const aUtilityVal = ((a.market_value || 0) / 1_000_000) + (a.weekly_wage || 0) * 0.15;
        const bUtilityVal = ((b.market_value || 0) / 1_000_000) + (b.weekly_wage || 0) * 0.15;
        return bUtilityVal - aUtilityVal;
      });
      const player = scoredPool[0];

      const pValInfo = getValInfo(player);
      let best: { score: number; bLg: string; bName: string; b: Club; quote: TransferValuationQuote } | null = null;
      for (const [bLg, bName, b] of allClubs) {
        if (b === seller || b.players.length >= MAX_SQUAD_BUY) continue;
        if (remainingBuySlots(bName, b) <= 0) continue;
        if (b.reputation > seller.reputation + 0.35) continue;
        const bTier = tierOf(bLg);
        if (bTier === 2 && sTier === 1 && player.overall >= 78) continue;
        const bStarters = getStarterAvg(b);
        const gain = player.overall - (bStarters[player.position] ?? 55);
        if (gain < -4) continue;
        const quote = evaluateTransferTerms(player, sLg, seller, bLg, b, 'surplus', rng, sTier, bTier, pValInfo);
        if (!quote.canAfford) continue;
        const needBonus = (b.manager?.season_plan?.recruitmentPriorities || []).some((rp) => rp.position === player.position) ? 1.8 : 0;
        const score = gain + needBonus + computeStyleFitBonus(player, b.playing_style || b.academy_focus) - Math.abs(seller.reputation - b.reputation) * 1.3 + rng.uniform(-1.0, 1.0);
        if (!best || score > best.score) {
          best = { score, bLg, bName, b, quote };
        }
      }
      if (!best) continue;
      commitMove(player, sLg, sName, seller, best.bLg, best.bName, best.b, 'surplus', best.quote);
    }
  }

  return moved;
}

export function finalizeTransferWindowTargets(
  db: Record<string, LeagueEntry>,
  freeAgents: Player[],
  season: number,
  windowName: 'Summer' | 'Winter',
  rng: RNG,
  options?: {
    retiredPlayers?: RetiredPlayer[];
    touchedClubsOut?: Set<Club>;
    onTransferExecuted?: (ev: TransferExecutedEvent) => void;
    onPlayerReleased?: (ev: { player: Player; from: string; fromLg: string }) => void;
  }
): { freeAgentsSigned: number; surplusReleased: number } {
  ensureFreeAgentPool(db, freeAgents, season, rng, 140, options?.retiredPlayers);
  const isSummer = windowName === 'Summer';
  const deals = countSeasonClubDeals(db, season, freeAgents, options?.retiredPlayers);
  let freeAgentsSigned = 0;
  let surplusReleased = 0;

  const allClubs: Array<{ lg: string; cname: string; club: Club; tier: 1 | 2; targets: ClubSeasonDealTargets }> = [];
  for (const [lg, info] of Object.entries(db)) {
    const tier = getLeagueTier(lg, info);
    for (const [cname, club] of Object.entries(info.clubs || {})) {
      allClubs.push({
        lg,
        cname,
        club,
        tier,
        targets: getClubSeasonDealTargets(cname, club, season),
      });
    }
  }

  const pickReleaseCandidate = (club: Club, allowLowDepthOutfield = false, forceOutfield = false): Player | null => {
    const posCounts: Record<string, number> = {};
    const ownedPosCounts: Record<string, number> = {};
    const starters = new Set<string>();
    const byPos: Record<string, Player[]> = {};
    for (const pl of club.players) {
      posCounts[pl.position] = (posCounts[pl.position] || 0) + 1;
      if (!pl.loan_info?.active) {
        ownedPosCounts[pl.position] = (ownedPosCounts[pl.position] || 0) + 1;
      }
      if (!byPos[pl.position]) byPos[pl.position] = [];
      byPos[pl.position].push(pl);
    }
    for (const [pos, list] of Object.entries(byPos)) {
      list.sort((a, b) => b.overall - a.overall);
      const need = STARTER_NEED[pos] ?? 1;
      for (const sp of list.slice(0, need)) starters.add(playerKey(sp));
    }

    const candidates = club.players.filter((p) => {
      if (p.loan_info?.active || p.pending_transfer || p.is_captain || p.career_ending_injury) return false;
      if ((p.career_stats?.transfers || []).some((t) => t.season === season && t.to !== 'Free Agency')) {
        return false;
      }
      const ownedCount = ownedPosCounts[p.position] || 0;
      if (p.position === 'GK') return ownedCount > 2;
      const count = posCounts[p.position] || 0;
      const minPos = MIN_DEPTH[p.position] ?? 1;
      if (!allowLowDepthOutfield) return count > minPos;
      if (!forceOutfield) return count >= 2 || (!starters.has(playerKey(p)) && count > 1);
      return true;
    });
    if (!candidates.length) return null;

    candidates.sort((a, b) => {
      const aStarter = starters.has(playerKey(a)) ? 1 : 0;
      const bStarter = starters.has(playerKey(b)) ? 1 : 0;
      if (aStarter !== bStarter) return aStarter - bStarter;
      // Avoid releasing valuable transfer-listed players for free when low-value deadwood exists
      const aListed = a.transfer_listed ? 1 : 0;
      const bListed = b.transfer_listed ? 1 : 0;
      if (aListed !== bListed) return aListed - bListed;
      const aExp = (a.contract_years_remaining ?? 2) <= 0 ? 0 : 1;
      const bExp = (b.contract_years_remaining ?? 2) <= 0 ? 0 : 1;
      if (aExp !== bExp) return aExp - bExp;
      const aWage = a.weekly_wage || 0;
      const bWage = b.weekly_wage || 0;
      const aValBoost = (a.market_value || 0) / 1_000_000 * 0.45;
      const bValBoost = (b.market_value || 0) / 1_000_000 * 0.45;
      const aScore = a.overall * 0.72 + (a.potential ?? a.overall) * 0.28 + aValBoost - (a.age >= 29 ? 3.5 : 0) - aWage * 0.04;
      const bScore = b.overall * 0.72 + (b.potential ?? b.overall) * 0.28 + bValBoost - (b.age >= 29 ? 3.5 : 0) - bWage * 0.04;
      return aScore - bScore;
    });
    return candidates[0] || null;
  };

  // Pre-trim overly large, high-wage, or arrival-needy squads BEFORE signing free agents
  for (const entry of allClubs) {
    const deal = deals.get(entry.cname)!;
    const fin = entry.club.finances;
    const targetArr = isSummer ? entry.targets.summerArrivalsTarget : entry.targets.totalArrivalsTarget;
    const deficit = Math.max(0, targetArr - deal.arrivals);
    const desiredPreSignCap = Math.max(19, 23 - Math.min(4, deficit));
    while (entry.club.players.length > 19) {
      const overWage = Boolean(fin && fin.weekly_wage_bill > fin.wage_budget * 0.98);
      const overDesiredCap = entry.club.players.length > desiredPreSignCap;
      if (!overWage && !overDesiredCap) break;
      if (deal.departures >= entry.targets.minDeparturesTarget && entry.club.players.length <= 23 && !overWage) break;
      let cand = pickReleaseCandidate(entry.club, false);
      if (!cand && overWage) cand = pickReleaseCandidate(entry.club, true);
      if (!cand) break;
      if (releasePlayerToFreeAgency(cand, entry.lg, entry.cname, entry.club, freeAgents, season, windowName)) {
        deal.departures += 1;
        deal.releasesOut += 1;
        surplusReleased++;
        options?.touchedClubsOut?.add(entry.club);
        options?.onPlayerReleased?.({ player: cand, from: entry.cname, fromLg: entry.lg });
      } else {
        break;
      }
    }
  }

  // 1) Fill remaining arrival deficit (promoted: 10-12 season / 7-9 summer, established: 6-7 season / 4-6 summer) via Free Agency
  const faVirtualSeller = { id: 'FA', reputation: 3.0, morale: 75, players: freeAgents } as unknown as Club;
  allClubs.sort((a, b) => {
    if (a.targets.isPromoted !== b.targets.isPromoted) return a.targets.isPromoted ? -1 : 1;
    const aTarget = isSummer ? a.targets.summerArrivalsTarget : a.targets.totalArrivalsTarget;
    const bTarget = isSummer ? b.targets.summerArrivalsTarget : b.targets.totalArrivalsTarget;
    const aDef = aTarget - (deals.get(a.cname)?.arrivals ?? 0);
    const bDef = bTarget - (deals.get(b.cname)?.arrivals ?? 0);
    return bDef - aDef;
  });

  for (const entry of allClubs) {
    const deal = deals.get(entry.cname)!;
    const targetArr = isSummer ? entry.targets.summerArrivalsTarget : entry.targets.totalArrivalsTarget;
    if (deal.arrivals >= targetArr) continue;

    let guard = 0;
    while (deal.arrivals < targetArr && entry.club.players.length < MAX_SQUAD_BUY && guard < 10) {
      guard++;
      ensureFreeAgentPool(db, freeAgents, season, rng, 100, options?.retiredPlayers);
      const bStarters = starterAvg(entry.club.players);
      const posCounts: Record<string, number> = {};
      for (const pl of entry.club.players) posCounts[pl.position] = (posCounts[pl.position] || 0) + 1;
      const desiredOrder = Object.keys(STARTER_NEED).sort((a, b) => {
        const countDiff = (posCounts[a] || 0) - (posCounts[b] || 0);
        if (countDiff !== 0) return countDiff;
        return (bStarters[a] ?? 65) - (bStarters[b] ?? 65);
      });

      const fin = entry.club.finances;
      const tierFloor = entry.tier === 2 ? 2 : 3;
      let chosen: { p: Player; quote: TransferValuationQuote } | null = null;
      for (const passMode of [0, 1, 2] as const) {
        const wantedPos = new Set(passMode === 0 ? desiredOrder.slice(0, 4) : desiredOrder);
        let bestScore = -1e9;
        for (const fa of freeAgents) {
          if (!wantedPos.has(fa.position)) continue;
          if ((fa.career_stats?.transfers || []).some((t) => t.season === season && t.to !== 'Free Agency')) continue;
          if (entry.tier === 1 && fa.overall < (passMode === 0 ? 66 : 61)) continue;
          if (entry.tier === 2 && fa.overall >= 79) continue;
          const baseQuote = evaluateTransferTerms(
            fa,
            'FA',
            faVirtualSeller,
            entry.lg,
            entry.club,
            'ambition',
            rng,
            entry.tier,
            entry.tier
          );
          let offeredWage = baseQuote.offeredWage;
          let wageOk = baseQuote.canAfford;
          if (!wageOk && passMode >= 1 && fin) {
            const avail = Math.round(fin.wage_budget * (passMode === 1 ? 1.18 : 1.32) - fin.weekly_wage_bill);
            if (avail >= tierFloor) {
              offeredWage = Math.max(tierFloor, Math.min(baseQuote.offeredWage, avail));
              wageOk = true;
            } else if (passMode === 2 && entry.club.players.length < 24) {
              // Squad-minimum emergency contract when club has a short roster or restructuring
              offeredWage = Math.max(tierFloor, Math.round((fin.wage_budget || 200) * 0.03));
              wageOk = true;
            }
          }
          if (!wageOk) continue;

          const finalQuote: TransferValuationQuote = baseQuote.canAfford
            ? baseQuote
            : { ...baseQuote, offeredWage, canAfford: true };

          const needPosBonus = desiredOrder.indexOf(fa.position) <= 2 ? 3.5 : 0;
          const score =
            fa.overall - (bStarters[fa.position] ?? 65) + needPosBonus + (fa.age <= 26 ? 1.5 : 0) + rng.uniform(-1, 1);
          if (score > bestScore) {
            bestScore = score;
            chosen = { p: fa, quote: finalQuote };
          }
        }
        if (chosen) break;
      }

      if (!chosen) break;
      const ok = executeTransferMove(
        chosen.p,
        'FA',
        'Free Agency',
        faVirtualSeller,
        entry.lg,
        entry.cname,
        entry.club,
        season,
        windowName,
        'ambition',
        rng,
        chosen.quote,
        entry.tier,
        entry.tier
      );
      if (!ok) break;
      deal.arrivals += 1;
      deal.freeAgentsIn += 1;
      freeAgentsSigned++;
      options?.touchedClubsOut?.add(entry.club);
      if (options?.onTransferExecuted) {
        const lastTx = chosen.p.career_stats?.transfers?.[chosen.p.career_stats.transfers.length - 1];
        options.onTransferExecuted({
          player: chosen.p,
          from: 'Free Agency',
          fromLg: 'FA',
          to: entry.cname,
          toLg: entry.lg,
          feeM: 0,
          isFreeAgent: true,
          wageK: lastTx?.wage_agreed ?? chosen.quote.offeredWage,
          kind: 'ambition',
        });
      }
    }
  }

  // 2) Ensure Departures > Arrivals (and keep squad sizes healthy) via Free Agency releases
  for (const entry of allClubs) {
    const deal = deals.get(entry.cname)!;
    const minDep = Math.max(
      deal.arrivals + 1,
      isSummer ? Math.min(entry.targets.minDeparturesTarget, deal.arrivals + 2) : entry.targets.minDeparturesTarget
    );
    while (deal.departures < minDep || entry.club.players.length > 25) {
      const minSqFloor = deal.departures <= deal.arrivals ? 18 : 19;
      if (entry.club.players.length <= minSqFloor) break;
      let cand = pickReleaseCandidate(entry.club, false, false);
      if (!cand) cand = pickReleaseCandidate(entry.club, true, false);
      if (!cand && deal.departures <= deal.arrivals) cand = pickReleaseCandidate(entry.club, true, true);
      if (!cand) break;
      if (releasePlayerToFreeAgency(cand, entry.lg, entry.cname, entry.club, freeAgents, season, windowName)) {
        deal.departures += 1;
        deal.releasesOut += 1;
        surplusReleased++;
        options?.touchedClubsOut?.add(entry.club);
        options?.onPlayerReleased?.({ player: cand, from: entry.cname, fromLg: entry.lg });
      } else {
        break;
      }
    }
  }

  // Keep freeAgents bounded to realistic market size while always preserving current-season release audit records
  if (freeAgents.length > 280) {
    const hasCurrentSeasonMove = (p: Player) =>
      (p.career_stats?.transfers || []).some((t) => t.season === season) ||
      (p.career_stats?.loan_spells || []).some((ls) => ls.season === season);
    freeAgents.sort((a, b) => {
      const aMove = hasCurrentSeasonMove(a) ? 1 : 0;
      const bMove = hasCurrentSeasonMove(b) ? 1 : 0;
      if (aMove !== bMove) return bMove - aMove;
      return b.overall - a.overall || a.age - b.age;
    });
    const excess = freeAgents.splice(280);
    if (options?.retiredPlayers) {
      for (const p of excess) {
        if (hasCurrentSeasonMove(p) || (p.career_stats?.apps || 0) > 0 || (p.peak_overall ?? p.overall) >= 72) {
          options.retiredPlayers.push({
            id: p.id,
            name: p.name,
            age_at_retirement: p.age,
            club_at_retirement: 'Free Agency',
            league_at_retirement: 'FA',
            overall_at_retirement: p.overall,
            peak_overall: Math.max(p.peak_overall ?? p.overall, p.overall),
            peak_overall_year: p.peak_overall_year,
            peak_club: p.peak_club ?? 'Free Agency',
            position: p.position,
            nationality: p.nationality || 'England',
            career_stats: careerWithSeason(p),
            retired_year: season,
            retirement_reason: 'NATURAL_AGE',
            retirement_detail: `Retired from free agency at age ${p.age}`,
            internationalRetired: p.internationalRetired,
            internationalRetiredYear: p.internationalRetiredYear,
            internationalStats: p.internationalStats,
          });
        }
      }
    }
  }

  return { freeAgentsSigned, surplusReleased };
}

export function trimOverWageSquadsBeforeWindow(
  db: Record<string, LeagueEntry>,
  freeAgents: Player[],
  season: number,
  windowName: 'Summer' | 'Winter',
  options?: {
    touchedClubsOut?: Set<Club>;
    onPlayerReleased?: (ev: { player: Player; from: string; fromLg: string }) => void;
  }
): number {
  let released = 0;
  for (const [lg, info] of Object.entries(db)) {
    for (const [cname, club] of Object.entries(info.clubs || {})) {
      const fin = club.finances;
      const targets = getClubSeasonDealTargets(cname, club, season);
      const maxInitialCap = targets.isPromoted ? 21 : 23;
      let trimsLeft = targets.isPromoted ? 4 : 3;
      while (trimsLeft > 0 && club.players.length > 20) {
        const overWage = Boolean(fin && fin.weekly_wage_bill > fin.wage_budget * 0.98);
        const overRoster = club.players.length > maxInitialCap;
        if (!overWage && !overRoster) break;

        const posCounts: Record<string, number> = {};
        const ownedPosCounts: Record<string, number> = {};
        const byPos: Record<string, Player[]> = {};
        const starters = new Set<string>();
        for (const pl of club.players) {
          posCounts[pl.position] = (posCounts[pl.position] || 0) + 1;
          if (!pl.loan_info?.active) ownedPosCounts[pl.position] = (ownedPosCounts[pl.position] || 0) + 1;
          if (!byPos[pl.position]) byPos[pl.position] = [];
          byPos[pl.position].push(pl);
        }
        for (const [pos, list] of Object.entries(byPos)) {
          list.sort((a, b) => b.overall - a.overall);
          const need = STARTER_NEED[pos] ?? 1;
          for (const sp of list.slice(0, need)) starters.add(playerKey(sp));
        }
        const cands = club.players.filter((p) => {
          if (p.loan_info?.active || p.pending_transfer || p.is_captain || p.career_ending_injury) return false;
          if (starters.has(playerKey(p))) return false;
          if ((p.career_stats?.transfers || []).some((t) => t.season === season && t.to !== 'Free Agency')) return false;
          if (p.position === 'GK') return (ownedPosCounts.GK || 0) > 2;
          return (posCounts[p.position] || 0) > (MIN_DEPTH[p.position] ?? 1);
        });
        if (!cands.length) break;
        cands.sort((a, b) => {
          const aExp = (a.contract_years_remaining ?? 2) <= 0 ? 0 : 1;
          const bExp = (b.contract_years_remaining ?? 2) <= 0 ? 0 : 1;
          if (aExp !== bExp) return aExp - bExp;
          if (overWage) {
            return (b.weekly_wage || 0) - (a.weekly_wage || 0) || a.overall - b.overall;
          }
          return a.overall - b.overall;
        });
        const chosen = cands[0];
        if (!chosen) break;
        if (releasePlayerToFreeAgency(chosen, lg, cname, club, freeAgents, season, windowName)) {
          released++;
          trimsLeft--;
          options?.touchedClubsOut?.add(club);
          options?.onPlayerReleased?.({ player: chosen, from: cname, fromLg: lg });
        } else {
          break;
        }
      }
    }
  }
  return released;
}

function getPlayerSlotRole(
  player: Player,
  slot: string
): { role: 'native' | 'backup' | 'club_trained' | 'compat' | 'out'; penalty: number } {
  if (isNaturalWingEquivalent(player.position, slot)) return { role: 'native', penalty: 0.0 };
  if (player.backup_position && isNaturalWingEquivalent(player.backup_position, slot)) {
    const sk = player.backup_skill ?? 70;
    return { role: 'backup', penalty: Math.max(0.2, (100 - sk) * 0.045) };
  }
  if (player.club_trained_position && isNaturalWingEquivalent(player.club_trained_position, slot)) {
    const sk = player.club_trained_skill ?? 55;
    return { role: 'club_trained', penalty: Math.max(0.7, 1.1 + (100 - sk) * 0.055) };
  }
  if (isAdjacentRoleEquivalent(player.position, slot)) {
    return { role: 'native', penalty: 0.35 };
  }
  if (player.backup_position && isAdjacentRoleEquivalent(player.backup_position, slot)) {
    const sk = player.backup_skill ?? 70;
    return { role: 'backup', penalty: Math.max(0.45, (100 - sk) * 0.05) };
  }
  if (player.club_trained_position && isAdjacentRoleEquivalent(player.club_trained_position, slot)) {
    const sk = player.club_trained_skill ?? 55;
    return { role: 'club_trained', penalty: Math.max(0.9, 1.2 + (100 - sk) * 0.055) };
  }
  if ((POSITION_COMPAT[slot] || [slot]).includes(player.position)) {
    return { role: 'compat', penalty: 2.2 };
  }
  return { role: 'out', penalty: 6.2 };
}

function slotFitPenalty(player: Player, slot: string): number {
  return getPlayerSlotRole(player, slot).penalty;
}

function benchBalance(poolInput: Player[], seasonPlan?: ManagerSeasonBlueprint | null): Player[] {
  const groups: ReadonlyArray<ReadonlyArray<string>> = [
    ['CB', 'LB', 'RB'],
    ['CDM', 'CM', 'CAM'],
    ['LW', 'RW', 'ST'],
  ];
  const pool = [...poolInput].sort((a, b) => b.overall - a.overall);
  const bench: Player[] = [];
  const gk = pool.find((p) => p.position === 'GK');
  if (gk) bench.push(gk);

  const isYouthPipeline = seasonPlan?.financialStance === 'ACADEMY_PIPELINE';
  const youthIds = new Set<string>();
  for (const pp of seasonPlan?.playerPlans || []) {
    if (pp.action === 'WONDERKID_FAST_TRACK' || pp.action === 'SUCCESSION_HEIR') {
      youthIds.add(pp.playerId);
      youthIds.add(pp.playerName);
    }
  }
  const u21Prospects = pool
    .filter(
      (p) =>
        p.position !== 'GK' &&
        (youthIds.has(p.id) || youthIds.has(p.name) || (isYouthPipeline && p.age <= 21 && (p.potential ?? p.overall) >= 75))
    )
    .sort((a, b) => (b.potential ?? b.overall) - (a.potential ?? a.overall) || b.overall - a.overall);
  const reserveYouthSlots = isYouthPipeline ? 2 : u21Prospects.length > 0 ? 1 : 0;
  for (const yp of u21Prospects.slice(0, reserveYouthSlots)) {
    if (!bench.includes(yp)) bench.push(yp);
  }

  for (const positions of groups) {
    const cand = pool.find((p) => positions.includes(p.position) && !bench.includes(p));
    if (cand) bench.push(cand);
  }
  for (const p of pool) {
    if (bench.length >= 7) break;
    if (!bench.includes(p) && p.position !== 'GK') bench.push(p);
  }
  return bench;
}

const xiPlanMapCache = new WeakMap<ManagerSeasonBlueprint, Map<string, ManagerPlayerPlan>>();

function getCachedXiPlanMap(seasonPlan?: ManagerSeasonBlueprint | null): Map<string, ManagerPlayerPlan> | null {
  const playerPlans = seasonPlan?.playerPlans;
  if (!seasonPlan || !playerPlans?.length) return null;
  let cached = xiPlanMapCache.get(seasonPlan);
  if (!cached) {
    cached = new Map<string, ManagerPlayerPlan>();
    for (const pp of playerPlans) {
      cached.set(pp.playerId, pp);
      cached.set(pp.playerName, pp);
    }
    xiPlanMapCache.set(seasonPlan, cached);
  }
  return cached;
}

function selectStartingXi(
  roster: Player[],
  formation: string,
  rng: RNG,
  seasonPlan?: ManagerSeasonBlueprint | null,
  matchContext?: { isCup?: boolean; isKnockout?: boolean; excludeLoanFromClub?: string }
): [Array<[string, Player]>, Player[]] {
  if (!roster.length) return [[], []];
  const planByKey = getCachedXiPlanMap(seasonPlan);
  const financialStance = seasonPlan?.financialStance;
  const isPipeline = financialStance === 'ACADEMY_PIPELINE';
  const isAusterity = financialStance === 'FFP_AUSTERITY';
  const isWarchest = financialStance === 'WARCHEST_PUSH';
  const isCup = Boolean(matchContext?.isCup);
  const excludeParent = matchContext?.excludeLoanFromClub;

  let eligibleCount = 0;
  for (let i = 0; i < roster.length; i++) {
    const p = roster[i];
    if (
      !p.career_ending_injury &&
      !(excludeParent && p.loan_info?.active && p.loan_info.parentClub === excludeParent && !p.loan_info.canPlayAgainstParent)
    ) {
      eligibleCount++;
    }
  }
  const enforceLoanBlock = Boolean(excludeParent && eligibleCount >= 11);

  const fitGks: Player[] = [];
  const fitOut: Player[] = [];
  const injGks: Player[] = [];
  const injOut: Player[] = [];
  let activeCount = 0;

  for (let i = 0; i < roster.length; i++) {
    if (!roster[i].career_ending_injury) activeCount++;
  }
  const ignoreCareerInjury = activeCount < 11;

  for (let i = 0; i < roster.length; i++) {
    const p = roster[i];
    if (!ignoreCareerInjury && p.career_ending_injury) continue;
    if (
      enforceLoanBlock &&
      p.loan_info?.active &&
      p.loan_info.parentClub === excludeParent &&
      !p.loan_info.canPlayAgainstParent
    ) {
      continue;
    }
    const injWeeks = p.season_stats?.injured_weeks || 0;
    if (injWeeks <= 0) {
      if (p.position === 'GK') fitGks.push(p);
      else fitOut.push(p);
    } else {
      if (p.position === 'GK') injGks.push(p);
      else injOut.push(p);
    }
  }

  if (injGks.length > 1) {
    injGks.sort(
      (a, b) => (a.season_stats.injured_weeks || 0) - (b.season_stats.injured_weeks || 0) || b.overall - a.overall
    );
  }
  if (injOut.length > 1) {
    injOut.sort(
      (a, b) => (a.season_stats.injured_weeks || 0) - (b.season_stats.injured_weeks || 0) || b.overall - a.overall
    );
  }

  const usedFitGk = new Uint8Array(fitGks.length);
  const usedFitOut = new Uint8Array(fitOut.length);
  const usedInjGk = new Uint8Array(injGks.length);
  const usedInjOut = new Uint8Array(injOut.length);
  let fitGkLeft = fitGks.length;
  let fitOutLeft = fitOut.length;
  let injGkLeft = injGks.length;
  let injOutLeft = injOut.length;

  const slots = FORMATIONS[formation] || FORMATIONS['4-3-3'];
  const xiPlayers: Player[] = [];
  const pairs: Array<[string, Player]> = [];

  const candBuf: Player[] = [];
  const candOrigin: number[] = []; // 0=fitGk, 1=fitOut, 2=injGk, 3=injOut
  const candPoolIdx: number[] = [];

  for (let slotIdx = 0; slotIdx < slots.length; slotIdx++) {
    const slot = slots[slotIdx];
    candBuf.length = 0;
    candOrigin.length = 0;
    candPoolIdx.length = 0;

    if (slot === 'GK') {
      if (fitGkLeft > 0) {
        for (let i = 0; i < fitGks.length; i++) {
          if (!usedFitGk[i]) {
            candBuf.push(fitGks[i]);
            candOrigin.push(0);
            candPoolIdx.push(i);
          }
        }
      } else if (injGkLeft > 0) {
        for (let i = 0; i < injGks.length; i++) {
          if (!usedInjGk[i]) {
            candBuf.push(injGks[i]);
            candOrigin.push(2);
            candPoolIdx.push(i);
          }
        }
      } else if (fitOutLeft > 0) {
        for (let i = 0; i < fitOut.length; i++) {
          if (!usedFitOut[i]) {
            candBuf.push(fitOut[i]);
            candOrigin.push(1);
            candPoolIdx.push(i);
          }
        }
      } else {
        for (let i = 0; i < injOut.length; i++) {
          if (!usedInjOut[i]) {
            candBuf.push(injOut[i]);
            candOrigin.push(3);
            candPoolIdx.push(i);
          }
        }
      }
    } else {
      let srcArr: Player[];
      let srcUsed: Uint8Array;
      let srcOrigin: number;
      if (fitOutLeft > 0) {
        srcArr = fitOut;
        srcUsed = usedFitOut;
        srcOrigin = 1;
      } else if (injOutLeft > 0) {
        srcArr = injOut;
        srcUsed = usedInjOut;
        srcOrigin = 3;
      } else if (fitGkLeft > 0) {
        srcArr = fitGks;
        srcUsed = usedFitGk;
        srcOrigin = 0;
      } else {
        srcArr = injGks;
        srcUsed = usedInjGk;
        srcOrigin = 2;
      }

      const compat = POSITION_COMPAT[slot] || [slot];
      for (let i = 0; i < srcArr.length; i++) {
        if (srcUsed[i]) continue;
        const p = srcArr[i];
        if (
          isNaturalWingEquivalent(p.position, slot) ||
          isAdjacentRoleEquivalent(p.position, slot) ||
          compat.includes(p.position) ||
          isNaturalWingEquivalent(p.backup_position, slot) ||
          isAdjacentRoleEquivalent(p.backup_position, slot) ||
          isNaturalWingEquivalent(p.club_trained_position, slot) ||
          isAdjacentRoleEquivalent(p.club_trained_position, slot)
        ) {
          candBuf.push(p);
          candOrigin.push(srcOrigin);
          candPoolIdx.push(i);
        }
      }
      if (!candBuf.length) {
        for (let i = 0; i < srcArr.length; i++) {
          if (!srcUsed[i]) {
            candBuf.push(srcArr[i]);
            candOrigin.push(srcOrigin);
            candPoolIdx.push(i);
          }
        }
      }
    }

    if (!candBuf.length) continue;

    let bestSlotIdx = 0;
    let bestScore = -Infinity;
    const compatList = POSITION_COMPAT[slot] || [slot];

    for (let cIdx = 0; cIdx < candBuf.length; cIdx++) {
      const p = candBuf[cIdx];
      const pos = p.position;
      const cond = p.condition ?? 100;
      const sharp = p.sharpness ?? 75;
      const effectiveRating = (p.overall ?? 60) * (0.65 + 0.35 * (cond / 100)) - (sharp < 60 ? (60 - sharp) * 0.1 : 0);
      let score = effectiveRating + ((p.attributes?.Moral ?? 75) - 75) * 0.04;
      if (cond < 72) {
        score -= (72 - cond) * 0.35;
      }
      const plan = planByKey ? (planByKey.get(p.id) || planByKey.get(p.name)) : undefined;
      if (plan) {
        if (plan.action === 'CORNERSTONE') score += isWarchest ? 2.1 : 1.4;
        else if (plan.action === 'KEY_STARTER') score += isWarchest ? 1.3 : 0.7;
        else if ((plan.action === 'WONDERKID_FAST_TRACK' || plan.action === 'SUCCESSION_HEIR') && cond >= 78) {
          score += (isPipeline ? 2.8 : 2.1) + (isCup ? 1.4 : 0);
        } else if (plan.action === 'TWILIGHT_MENTOR' && cond < 80) {
          score -= 0.9;
        } else if (plan.action === 'SURPLUS_OFFLOAD') {
          score -= isAusterity || isPipeline ? 2.4 : 1.8;
        } else if ((plan.action === 'SELL_HIGH' || plan.action === 'EXPIRING_CASHOUT') && isPipeline) {
          score -= 1.2;
        }
      }
      if (isPipeline && p.age <= 21 && (p.potential ?? p.overall) >= 75 && cond >= 78) {
        score += isCup ? 2.8 : 1.5;
      } else if (isCup && p.age <= 21 && (p.potential ?? p.overall) >= 77 && cond >= 80) {
        score += 1.4;
      }
      if (isAusterity && p.age <= 23 && plan?.action === 'ROTATION_BRIDGE') {
        score += 0.8;
      }

      const isNativeOrWing = isNaturalWingEquivalent(pos, slot);
      const isAdjacentNat = isAdjacentRoleEquivalent(pos, slot);
      if (pos === slot) score += 8.0;
      else if (isNativeOrWing) score += 7.6;
      else if (p.backup_position && isNaturalWingEquivalent(p.backup_position, slot)) {
        score += 4.2 + ((p.backup_skill ?? 65) - 50) * 0.06;
      } else if (isAdjacentNat) {
        score += 6.2;
      } else if (p.club_trained_position && isNaturalWingEquivalent(p.club_trained_position, slot)) {
        score += 2.4 + ((p.club_trained_skill ?? 55) - 50) * 0.05;
      } else if (p.backup_position && isAdjacentRoleEquivalent(p.backup_position, slot)) {
        score += 3.0 + ((p.backup_skill ?? 65) - 50) * 0.06;
      } else if (p.club_trained_position && isAdjacentRoleEquivalent(p.club_trained_position, slot)) {
        score += 1.4 + ((p.club_trained_skill ?? 55) - 50) * 0.05;
      } else if (compatList.includes(pos)) score -= 1.5;
      else score -= 10.0;

      if (!isNativeOrWing && slot !== 'GK') {
        for (let k = slotIdx + 1; k < slots.length; k++) {
          if (isNaturalWingEquivalent(pos, slots[k])) {
            score -= 5.5;
            break;
          }
        }
      }

      if (slot === 'GK' && pos !== 'GK') score -= 25.0;
      if ((p.season_stats?.injured_weeks || 0) > 0) score -= 6.0;
      score += rng.uniform(-2.0, 2.0);
      if (score > bestScore) {
        bestScore = score;
        bestSlotIdx = cIdx;
      }
    }

    const bestPlayer = candBuf[bestSlotIdx];
    const origin = candOrigin[bestSlotIdx];
    const poolIdx = candPoolIdx[bestSlotIdx];
    if (origin === 0) {
      usedFitGk[poolIdx] = 1;
      fitGkLeft--;
    } else if (origin === 1) {
      usedFitOut[poolIdx] = 1;
      fitOutLeft--;
    } else if (origin === 2) {
      usedInjGk[poolIdx] = 1;
      injGkLeft--;
    } else {
      usedInjOut[poolIdx] = 1;
      injOutLeft--;
    }

    xiPlayers.push(bestPlayer);
    pairs.push([slot, bestPlayer]);
  }

  const remainingFit: Player[] = [];
  for (let i = 0; i < fitGks.length; i++) {
    if (!usedFitGk[i]) remainingFit.push(fitGks[i]);
  }
  for (let i = 0; i < fitOut.length; i++) {
    if (!usedFitOut[i]) remainingFit.push(fitOut[i]);
  }

  const optimalPairs = pairs.length === slots.length ? remapToSlots(xiPlayers, formation) : pairs;
  return [optimalPairs, benchBalance(remainingFit, seasonPlan)];
}

function remapToSlots(xi: Player[], outFormation: string): Array<[string, Player]> {
  const baseSlots = resolveFormationSlots(outFormation);
  const sLen = xi.length < baseSlots.length ? Math.max(1, xi.length) : baseSlots.length;
  const xLen = xi.length;
  const result: Array<Player | null> = new Array(sLen).fill(null);
  const used: boolean[] = new Array(xLen).fill(false);

  for (let i = 0; i < sLen; i++) {
    const slot = baseSlots[i];
    for (let j = 0; j < xLen; j++) {
      if (!used[j] && xi[j].position === slot) {
        result[i] = xi[j];
        used[j] = true;
        break;
      }
    }
  }
  for (let i = 0; i < sLen; i++) {
    if (result[i] !== null) continue;
    const slot = baseSlots[i];
    for (let j = 0; j < xLen; j++) {
      if (!used[j] && isNaturalWingEquivalent(xi[j].position, slot)) {
        result[i] = xi[j];
        used[j] = true;
        break;
      }
    }
  }
  for (let i = 0; i < sLen; i++) {
    if (result[i] !== null) continue;
    const slot = baseSlots[i];
    for (let j = 0; j < xLen; j++) {
      const p = xi[j];
      if (!used[j] && isNaturalWingEquivalent(p.backup_position, slot) && (p.backup_skill ?? 60) >= 42) {
        result[i] = p;
        used[j] = true;
        break;
      }
    }
  }
  for (let i = 0; i < sLen; i++) {
    if (result[i] !== null) continue;
    const slot = baseSlots[i];
    for (let j = 0; j < xLen; j++) {
      const p = xi[j];
      if (!used[j] && isNaturalWingEquivalent(p.club_trained_position, slot) && (p.club_trained_skill ?? 45) >= 35) {
        result[i] = p;
        used[j] = true;
        break;
      }
    }
  }
  for (let i = 0; i < sLen; i++) {
    if (result[i] !== null) continue;
    const slot = baseSlots[i];
    for (let j = 0; j < xLen; j++) {
      if (!used[j] && isAdjacentRoleEquivalent(xi[j].position, slot)) {
        result[i] = xi[j];
        used[j] = true;
        break;
      }
    }
  }
  for (let i = 0; i < sLen; i++) {
    if (result[i] !== null) continue;
    const slot = baseSlots[i];
    for (let j = 0; j < xLen; j++) {
      const p = xi[j];
      if (!used[j] && isAdjacentRoleEquivalent(p.backup_position, slot) && (p.backup_skill ?? 60) >= 42) {
        result[i] = p;
        used[j] = true;
        break;
      }
    }
  }
  for (let i = 0; i < sLen; i++) {
    if (result[i] !== null) continue;
    const slot = baseSlots[i];
    const compat = POSITION_COMPAT[slot] || [slot];
    for (let j = 0; j < xLen; j++) {
      if (!used[j] && compat.includes(xi[j].position)) {
        result[i] = xi[j];
        used[j] = true;
        break;
      }
    }
  }
  for (let i = 0; i < sLen; i++) {
    if (result[i] !== null) continue;
    for (let j = 0; j < xLen; j++) {
      if (!used[j]) {
        result[i] = xi[j];
        used[j] = true;
        break;
      }
    }
  }
  const pairs: Array<[string, Player]> = [];
  for (let i = 0; i < sLen; i++) {
    const pl = result[i];
    if (pl) pairs.push([baseSlots[i], pl]);
  }
  return pairs;
}

function unitRating(
  pairs: Array<[string, Player]>,
  unitKind: 'att' | 'mid' | 'def',
  staminaMap?: Record<string, number>
): number {
  if (!pairs.length) return 60.0;
  let total = 0;
  for (let i = 0; i < pairs.length; i++) {
    const [slot, p] = pairs[i];
    const attrs = p.attributes || {};
    let value: number;
    if (unitKind === 'att') {
      value =
        (attrs.Finishing ?? 60) * 0.34 +
        (attrs.Off_the_Ball ?? 60) * 0.24 +
        (attrs.Dribbling ?? 60) * 0.22 +
        (attrs.Pace ?? 60) * 0.2;
    } else if (unitKind === 'mid') {
      value =
        (attrs.Passing ?? 60) * 0.31 +
        (attrs.Vision ?? 60) * 0.27 +
        (attrs.Workrate ?? 60) * 0.22 +
        (attrs.Tempo ?? 60) * 0.2;
    } else {
      value =
        (attrs.Tackling ?? 60) * 0.36 +
        (attrs.Positioning ?? 60) * 0.28 +
        (attrs.Composure ?? 60) * 0.18 +
        (attrs.Heading ?? 60) * 0.18;
    }
    value += ((attrs.Moral ?? 75) - 75) * 0.025;
    value -= slotFitPenalty(p, slot);
    if ((p.season_stats?.injured_weeks || 0) > 0) value -= 4.0;
    if (staminaMap) {
      const stam = staminaMap[p.name];
      if (stam !== undefined && stam < 48) {
        value -= (48 - stam) * 0.14;
      }
    }
    const cond = p.condition ?? 100;
    const sharp = p.sharpness ?? 75;
    if (cond < 75) {
      value -= (75 - cond) * 0.12;
    }
    if (sharp < 60) {
      value -= (60 - sharp) * 0.10;
    } else if (sharp >= 85) {
      value += (sharp - 85) * 0.04;
    }
    total += value;
  }
  return total / pairs.length;
}

function goalkeeperRating(gk: Player | null | undefined): number {
  if (!gk) return 50.0;
  const attrs = gk.attributes || {};
  let val =
    (attrs.Goalkeeping ?? 60) * 0.44 +
    (attrs.Reflexes ?? attrs.Goalkeeping ?? 60) * 0.34 +
    (attrs.Composure ?? 60) * 0.14 +
    (attrs.Jumping_Reach ?? 60) * 0.08 +
    ((attrs.Moral ?? 75) - 75) * 0.025;
  const traits = gk.traits || [];
  if (traits.includes('One-on-One Wall') || traits.includes('Reflex Cat')) val += 2.5;
  if (traits.includes('Commanding Presence')) val += 1.5;
  if (traits.includes('Sweeper Keeper')) val += 1.0;
  if ((gk.season_stats?.injured_weeks || 0) > 0) val -= 4.0;
  const gkCond = gk.condition ?? 100;
  const gkSharp = gk.sharpness ?? 75;
  if (gkCond < 75) val -= (75 - gkCond) * 0.10;
  if (gkSharp < 60) val -= (60 - gkSharp) * 0.08;
  else if (gkSharp >= 85) val += (gkSharp - 85) * 0.03;
  return clampFloat(val, 20.0, 99.0);
}

function calcStrengths(
  inPairs: Array<[string, Player]>,
  outPairs: Array<[string, Player]>,
  style: string,
  managerBonus: { att?: number; mid?: number; def?: number } | undefined,
  morale: number,
  staminaMap?: Record<string, number>,
  profile?: TacticalProfile
): [number, number, number, number] {
  const tac = profile ?? getTacticalProfile(style);
  const styleMod = STYLE_MODS[style];
  const modAtt = (styleMod?.att ?? 0) + (managerBonus?.att ?? 0);
  const modMid = (styleMod?.mid ?? 0) + (managerBonus?.mid ?? 0);
  const modDef = (styleMod?.def ?? 0) + (managerBonus?.def ?? 0);
  const moraleShift = (morale - 75.0) * 0.035;

  let gk: Player | undefined;
  const attPairs: Array<[string, Player]> = [];
  const midPairs: Array<[string, Player]> = [];
  for (let i = 0; i < inPairs.length; i++) {
    const pair = inPairs[i];
    const slot = pair[0];
    const pl = pair[1];
    if (!gk && (slot === 'GK' || pl.position === 'GK')) gk = pl;
    if (slot === 'ST' || slot === 'LW' || slot === 'RW' || slot === 'CAM') attPairs.push(pair);
    if (slot === 'CDM' || slot === 'CM' || slot === 'CAM' || slot === 'LM' || slot === 'RM') midPairs.push(pair);
  }
  const gkR = goalkeeperRating(gk);

  const defPairs: Array<[string, Player]> = [];
  let backLine = 0;
  let cdmScreen = 0;
  for (let i = 0; i < outPairs.length; i++) {
    const pair = outPairs[i];
    const slot = pair[0];
    if (slot === 'CB' || slot === 'LB' || slot === 'RB') {
      defPairs.push(pair);
      backLine++;
    } else if (slot === 'CDM') {
      defPairs.push(pair);
      cdmScreen++;
    }
  }
  const screen = 0.6 * cdmScreen;

  // Creative freedom (1..5) scales Flair, Dribbling & Vision contribution vs defensive discipline
  const creativePool = attPairs.length ? attPairs : midPairs;
  let creativeSum = 0;
  for (let i = 0; i < creativePool.length; i++) {
    const a = creativePool[i][1].attributes || {};
    creativeSum += ((a.Flair ?? 60) + (a.Dribbling ?? 60) + (a.Vision ?? 60)) / 3;
  }
  const creativeAvg = creativePool.length ? creativeSum / creativePool.length : 65;
  const cfDelta = tac.creativeFreedom - 3;
  const creativeAttShift = cfDelta > 0 ? cfDelta * (creativeAvg - 68) * 0.04 : cfDelta * 0.22;
  const disciplineDefShift = cfDelta < 0 ? Math.abs(cfDelta) * 0.35 : cfDelta >= 2 ? -0.25 : 0;

  const att =
    unitRating(attPairs, 'att', staminaMap) +
    modAtt +
    creativeAttShift +
    moraleShift +
    (attPairs.length - 3) * ATT_SLOT_COEF;
  const mid =
    unitRating(midPairs, 'mid', staminaMap) +
    modMid +
    moraleShift +
    (midPairs.length - 3) * MID_SLOT_COEF;
  const defense =
    unitRating(defPairs, 'def', staminaMap) +
    modDef +
    disciplineDefShift +
    moraleShift +
    (backLine + screen - 4.4) * DEF_SHIELD_COEF;
  return [att, mid, defense, gkR];
}

interface InjuryOutcome {
  weeks: number;
  careerEnding: boolean;
  diagnosis?: string;
}

function attemptInjury(
  p: Player,
  rng: RNG,
  stamina = 80,
  club?: Club,
  opts?: { allowCareerEnding?: boolean; isFriendly?: boolean }
): InjuryOutcome | null {
  if (p.career_ending_injury) return null;
  const med = getClubMedicalProfile(club);
  let base = 0.006 * med.injuryRateMult;
  if (opts?.isFriendly) base *= 0.4;
  const isInjuryProne = (p.traits || []).includes('Injury Prone');
  if (isInjuryProne) base *= 3;
  if ((p.age ?? 25) >= 32) base *= 1.4;
  else if ((p.age ?? 25) <= 20) base *= 0.8;
  const cond = p.condition ?? 100;
  if (cond < 50) base *= 2.8;
  else if (cond < 70) base *= 1.6;
  if (rng.random() >= base) return null;

  if (club?.medical_staff?.length) {
    const medic = club.medical_staff[Math.floor(rng.random() * club.medical_staff.length)];
    if (medic) medic.injuries_treated = (medic.injuries_treated || 0) + 1;
  }

  // Rare catastrophic career-ending injury (~0.5% of match injuries, disabled in friendlies)
  if (opts?.allowCareerEnding !== false && !opts?.isFriendly) {
    let ceProb = 0.005 * med.careerEndingMult;
    if (isInjuryProne) ceProb *= 2.0;
    if ((p.age ?? 25) >= 30) ceProb *= 1.5;
    else if ((p.age ?? 25) <= 21) ceProb *= 0.55;
    if (stamina < 30) ceProb *= 1.4;

    if (rng.random() < ceProb) {
      return {
        weeks: 52,
        careerEnding: true,
        diagnosis: rng.choice([...CAREER_ENDING_DIAGNOSES]),
      };
    }
  }

  return {
    weeks: opts?.isFriendly
      ? rng.weightedChoice([1, 2, 3], [55, 35, 10])
      : rng.weightedChoice([1, 2, 3, 4, 5, 6, 8], [29, 29, 20, 12, 5, 3, 2]),
    careerEnding: false,
  };
}

function computeShotDist(xi: Player[], profile?: TacticalProfile): [Player[], number[]] {
  const shooters = xi.filter((p) => p.position !== 'GK');
  const gk = xi.find((p) => p.position === 'GK');
  const widthDelta = (profile?.attackingWidth ?? 3) - 3;
  const flankScale =
    1.0 +
    widthDelta * 0.12 +
    (profile?.overlapUnderlap ? 0.14 : 0) +
    (profile?.hitEarlyCrosses ? 0.08 : 0);
  const centralScale = widthDelta < 0 ? 1.0 + Math.abs(widthDelta) * 0.08 : 1.0;
  const longshotWeight = profile?.shootOnSight ? 0.72 : 0.48;
  const dribbleWeight = profile?.runAtDefence ? 0.22 : 0.0;

  const multMap: Record<string, number> = {
    ST: 3.15 * centralScale,
    LW: 2.35 * flankScale,
    RW: 2.35 * flankScale,
    CAM: 2.1 * centralScale,
    LM: 1.75 * flankScale,
    RM: 1.75 * flankScale,
    CM: 1.55 * (profile?.shootOnSight ? 1.15 : 1.0),
    CDM: 0.85 * (profile?.shootOnSight ? 1.15 : 1.0),
    LB: 0.54 * (profile?.overlapUnderlap ? 1.25 : 1.0),
    RB: 0.54 * (profile?.overlapUnderlap ? 1.25 : 1.0),
    CB: 0.4,
  };
  const weights = shooters.map((p) => {
    const attrs = p.attributes || {};
    const mult = multMap[p.position] ?? 0.6;
    const traits = p.traits || [];
    const isDefender = p.position === 'CB' || p.position === 'LB' || p.position === 'RB';
    const aerialContribution = isDefender
      ? (attrs.Heading ?? 60) * 0.45 + (attrs.Jumping_Reach ?? 60) * 0.2
      : 0;
    const setPieceTraitBoost =
      isDefender && (traits.includes('Aerial Titan') || traits.includes('Set-Piece Specialist'))
        ? 1.28
        : 1.0;
    const traitMult =
      (traits.includes('Clinical Finisher') || traits.includes('Long-Range Cannon') ? 1.18 : 1.0) *
      setPieceTraitBoost;
    const score =
      ((attrs.Finishing ?? 60) * 0.92 +
        (attrs.Off_the_Ball ?? 62) * 0.42 +
        (attrs.Longshots ?? 60) * longshotWeight +
        (attrs.Composure ?? 60) * 0.24 +
        (attrs.Dribbling ?? 60) * dribbleWeight +
        aerialContribution) *
      mult *
      traitMult;
    return Math.max(1.0, score ** 1.45);
  });

  // Allow an extraordinarily rare goalkeeper forward venture (late corner / set piece)
  if (gk) {
    shooters.push(gk);
    weights.push(6.0);
  }
  return [shooters, weights];
}

function penSkill(p: Player): number {
  const a = p.attributes || {};
  let s = (a.Finishing ?? 60) * 0.3 + (a.Composure ?? 60) * 0.45 + (a.Technique ?? 60) * 0.25;
  const t = p.traits || [];
  if (t.includes('Clinical Finisher')) s += 3;
  if (t.includes('Big-Game Clutch')) s += 3;
  return s;
}

function penaltyShootout(
  hPlayers: Player[],
  aPlayers: Player[],
  hGk: Player | null,
  aGk: Player | null,
  rng: RNG,
  hLeaderBonus = 0,
  aLeaderBonus = 0
): [number, number] {
  const kickRates = (players: Player[], oppGk: Player | null, leaderBonus: number): number[] => {
    const outfield = players.filter((p) => p.position !== 'GK').sort((a, b) => penSkill(b) - penSkill(a));
    const gks = players.filter((p) => p.position === 'GK');
    let takers = [...outfield, ...gks];
    if (!takers.length) takers = [...players];
    if (!takers.length) return [0.75];
    const gkR = goalkeeperRating(oppGk);
    const reflexEdge = ((oppGk?.attributes?.Reflexes ?? 65) - 68) * 0.0012;
    const saveBonus = (oppGk && (oppGk.traits || []).includes('Penalty Saver') ? 0.03 : 0.0) + reflexEdge;
    return takers.map((p) => {
      let r = 0.76 + (penSkill(p) - 72) * 0.004 - (gkR - 72) * 0.0025 - saveBonus + leaderBonus;
      if (p.position === 'GK') r -= 0.12;
      return Math.max(0.45, Math.min(0.94, r));
    });
  };

  const hRates = kickRates(hPlayers, aGk, hLeaderBonus);
  const aRates = kickRates(aPlayers, hGk, aLeaderBonus);
  let hs = 0;
  let as_ = 0;
  let hTaken = 0;
  let aTaken = 0;

  for (let rnd = 0; rnd < 5; rnd++) {
    if (rng.random() < hRates[hTaken % hRates.length]) hs++;
    hTaken++;
    if (hs > as_ + (5 - aTaken)) break;
    if (rng.random() < aRates[aTaken % aRates.length]) as_++;
    aTaken++;
    if (as_ > hs + (5 - hTaken) || hs > as_ + (5 - aTaken)) break;
  }
  while (hs === as_) {
    if (rng.random() < hRates[hTaken % hRates.length]) hs++;
    hTaken++;
    if (rng.random() < aRates[aTaken % aRates.length]) as_++;
    aTaken++;
  }
  return [hs, as_];
}

interface MatchTrack {
  player: Player;
  minutes: number;
  goals: number;
  assists: number;
  shots: number;
  on_target: number;
  key_passes: number;
  yellow: number;
  red: number;
  saves: number;
  conceded: number;
  started: boolean;
  xg: number;
  goal_types: Partial<Record<GoalType, number>>;
  shot_types: Partial<Record<GoalType, ShotTypeEntry>>;
  team_conceded?: number;
  assignedSlot?: string;
}

function chooseShotType(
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
  return selectSyncedShotType(shooter, attProfile, defProfile, attStyle, shotXg, rng, options);
}

function calculateRating(
  t: MatchTrack,
  position: string,
  attrs: Record<string, number>,
  conceded: number,
  minutes: number,
  rng: RNG
): number {
  const mf = Math.min(1.0, minutes / 75.0);
  let rating = 6.0 + rng.uniform(-0.15, 0.15);
  rating += t.goals * 1.0 + t.assists * 0.85;
  rating += Math.min(0.35, t.on_target * 0.08);
  rating += Math.min(0.9, t.key_passes * 0.12);
  rating += ((attrs.Moral ?? 75) - 75) * 0.003 * mf;
  if (position === 'GK') {
    rating += Math.min(1.2, t.saves * 0.15);
    rating += Math.min(0.28, Math.max(0, (attrs.Reflexes ?? 60) - 62) * 0.01) * mf;
    rating -= conceded * 0.2 * mf;
    if (conceded === 0) rating += 0.9 * mf;
  } else if (position === 'CB' || position === 'CDM') {
    rating += Math.min(0.45, Math.max(0, (attrs.Tackling ?? 60) - 60) * 0.016) * mf;
    rating += Math.min(0.28, Math.max(0, (attrs.Positioning ?? 60) - 62) * 0.01) * mf;
    if (conceded === 0) rating += 0.6 * mf;
    rating += Math.min(0.3, t.key_passes * 0.06);
  } else if (position === 'LB' || position === 'RB') {
    rating += Math.min(0.22, (attrs.Crossing ?? 60) * 0.0035) * mf;
    rating += Math.min(0.22, Math.max(0, (attrs.Workrate ?? 60) - 62) * 0.008) * mf;
    if (conceded === 0) rating += 0.45 * mf;
  } else if (position === 'CM' || position === 'CAM') {
    rating += Math.min(0.42, (attrs.Passing ?? 60) * 0.005) * mf;
    rating += Math.min(0.2, Math.max(0, ((position === 'CAM' ? attrs.Off_the_Ball : attrs.Workrate) ?? 60) - 62) * 0.008) * mf;
    rating += Math.min(0.35, t.key_passes * 0.08);
    if (conceded === 0) rating += 0.25 * mf;
  } else if (position === 'LW' || position === 'RW') {
    rating += Math.min(0.24, (attrs.Dribbling ?? 60) * 0.0032) * mf;
    rating += Math.min(0.22, Math.max(0, (attrs.Off_the_Ball ?? 60) - 62) * 0.008) * mf;
  } else if (position === 'ST') {
    rating += t.goals * 0.15;
    rating += Math.min(0.2, t.on_target * 0.04);
    rating += Math.min(0.24, Math.max(0, (attrs.Off_the_Ball ?? 60) - 62) * 0.009) * mf;
  }
  rating -= t.yellow * 0.15 + t.red * 1.0;
  return Math.round(Math.max(4.5, Math.min(10.0, rating)) * 100) / 100;
}

export function simulateMatch(
  homeName: string,
  awayName: string,
  hInfo: Club,
  aInfo: Club,
  rng: RNG,
  isKnockout = false,
  bucket:
    | 'league'
    | 'cup'
    | 'domestic_cup'
    | 'champions'
    | 'second_champions'
    | 'world_cup'
    | 'nations_league'
    | 'allover_league'
    | 'friendly' = 'league',
  matchLabel?: string,
  matchOpts?: {
    allowExtraTime?: boolean;
    allowPenalties?: boolean;
    maxSubs?: number;
    extraSubInET?: boolean;
    neutralVenue?: boolean;
    season?: number;
    week?: number;
    competitionLabel?: string;
    stage?: string;
    clubTierMap?: Record<string, 1 | 2>;
    onIconicGoal?: (g: IconicGoalRecord) => void;
    isKeyFriendly?: boolean;
    friendlyLabel?: string;
  }
): MatchResult {
  const isFriendly = bucket === 'friendly';
  const isClubMatch = bucket !== 'world_cup' && bucket !== 'nations_league' && bucket !== 'allover_league';
  const homeTier: 1 | 2 | 'INTL' = !isClubMatch ? 'INTL' : matchOpts?.clubTierMap?.[homeName] ?? 1;
  const awayTier: 1 | 2 | 'INTL' = !isClubMatch ? 'INTL' : matchOpts?.clubTierMap?.[awayName] ?? 1;
  const isTier2Match = isClubMatch && homeTier === 2 && awayTier === 2;
  const rivalry = isClubMatch
    ? getMatchRivalryInfo(homeName, awayName, hInfo, aInfo)
    : { isDerby: false, intensity: 0, isHistoric: false };
  const baseHInForm = hInfo.in_possession_formation || '4-3-3';
  const baseAInForm = aInfo.in_possession_formation || '4-3-3';
  const baseHOutForm = hInfo.out_of_possession_formation || '4-4-2';
  const baseAOutForm = aInfo.out_of_possession_formation || '4-4-2';
  const baseHStyle = hInfo.playing_style || 'Balanced';
  const baseAStyle = aInfo.playing_style || 'Balanced';

  const [hPairs, hBench] = selectStartingXi(hInfo.players || [], baseHInForm, rng, hInfo.manager?.season_plan, {
    isCup: bucket === 'cup' || bucket === 'domestic_cup' || isFriendly,
    isKnockout,
    excludeLoanFromClub: isClubMatch ? awayName : undefined,
  });
  const [aPairs, aBench] = selectStartingXi(aInfo.players || [], baseAInForm, rng, aInfo.manager?.season_plan, {
    isCup: bucket === 'cup' || bucket === 'domestic_cup' || isFriendly,
    isKnockout,
    excludeLoanFromClub: isClubMatch ? homeName : undefined,
  });
  const hXi = hPairs.map(([, p]) => p);
  const aXi = aPairs.map(([, p]) => p);

  const track: Record<string, MatchTrack> = {};
  const playerSide: Record<string, 'H' | 'A'> = {};
  const onField: Record<'H' | 'A', Record<string, Player>> = { H: {}, A: {} };
  for (const p of hXi) onField.H[p.name] = p;
  for (const p of aXi) onField.A[p.name] = p;
  const onFieldArr: Record<'H' | 'A', Player[]> = { H: [...hXi], A: [...aXi] };
  const bench: Record<'H' | 'A', Player[]> = { H: [...hBench], A: [...aBench] };
  const onSince: Record<string, number> = {};
  const staminaMap: Record<string, number> = {};

  const slotsCache: Record<'H' | 'A', { key: string; inP: Array<[string, Player]>; outP: Array<[string, Player]> } | null> = {
    H: null,
    A: null,
  };
  const leadCache: Record<'H' | 'A', ReturnType<typeof getActiveLeadershipOnPitch> | null> = { H: null, A: null };
  const shotDistCache: Record<'H' | 'A', { profile: TacticalProfile; res: [Player[], number[]] } | null> = {
    H: null,
    A: null,
  };
  const invalidateFieldCache = (side: 'H' | 'A') => {
    onFieldArr[side] = Object.values(onField[side]);
    slotsCache[side] = null;
    leadCache[side] = null;
    shotDistCache[side] = null;
  };

  const hStarterSlotMap = new Map<Player, string>(hPairs.map(([slot, p]) => [p, slot]));
  const aStarterSlotMap = new Map<Player, string>(aPairs.map(([slot, p]) => [p, slot]));
  for (const [side, starters, subs] of [
    ['H', hXi, hBench] as const,
    ['A', aXi, aBench] as const,
  ]) {
    const starterSlotMap = side === 'H' ? hStarterSlotMap : aStarterSlotMap;
    for (const p of [...starters, ...subs]) {
      const assignedSlot = starterSlotMap.get(p);
      track[p.name] = {
        player: p,
        minutes: 0,
        goals: 0,
        assists: 0,
        shots: 0,
        on_target: 0,
        key_passes: 0,
        yellow: 0,
        red: 0,
        saves: 0,
        conceded: 0,
        started: Boolean(assignedSlot),
        xg: 0.0,
        goal_types: {},
        shot_types: {},
        assignedSlot,
      };
      playerSide[p.name] = side;
      const baseCondition = p.condition ?? 100;
      const baseFresh = Math.min(100, 88 + (p.attributes?.Stamina ?? 68) * 0.12);
      staminaMap[p.name] = assignedSlot
        ? clampFloat(baseFresh * (0.42 + 0.58 * (baseCondition / 100)), 30, 100)
        : clampFloat(75 + (baseCondition / 100) * 23, 55, 98);
      if (assignedSlot) onSince[p.name] = 0;
    }
  }

  // ---------------- Smart Tactical AI Manager State ----------------
  type MentalityMode =
    | 'Park the Bus'
    | 'Defensive'
    | 'Control'
    | 'Balanced'
    | 'Attacking'
    | 'All-Out Attack';
  type LineHeight = 'Low' | 'Standard' | 'High';

  interface TeamTacticalState {
    side: 'H' | 'A';
    info: Club;
    dna: {
      primary_style: string;
      preferred_formation: string;
      mentality_tendency: string;
    };
    dnaFamily: 'attacking_possession' | 'pragmatic_defensive';
    adaptability: number; // 1..20
    inForm: string;
    outForm: string;
    style: string;
    profile: TacticalProfile;
    mentality: MentalityMode;
    pressing: number; // 0..100
    tempo: number; // 0..100
    lineHeight: LineHeight;
    chaseStage: 0 | 1 | 2;
    protectLeadApplied: boolean;
    starRotationApplied: boolean;
    redCardRebalanced: boolean;
    stubbornHighRisk: boolean;
    underdogAdapted: boolean;
    tacticalSubCount: number;
  }

  const syncProfileFromState = (st: TeamTacticalState, overrides?: Partial<TacticalProfile>) => {
    st.profile = {
      ...getTacticalProfile(st.style),
      ...overrides,
    };
  };

  const initManagerState = (side: 'H' | 'A', teamName: string, info: Club, inF: string, outF: string, st: string): TeamTacticalState => {
    const mgr = info.manager;
    const dna =
      mgr?.tactical_dna ||
      deriveManagerTacticalDNA(st, inF, mgr?.preferred_style);
    const dnaFamily = classifyDnaFamily(dna, mgr?.preferred_style);
    const adaptability =
      typeof mgr?.adaptability === 'number'
        ? Math.max(1, Math.min(20, Math.round(mgr.adaptability)))
        : computeDeterministicAdaptability(mgr?.name || teamName || 'Manager', info.reputation, mgr?.preferred_style);

    const baseProfile: TacticalProfile = { ...getTacticalProfile(st) };

    const initialMentality: MentalityMode =
      baseProfile.lowBlock && baseProfile.defensiveLine <= 2 && baseProfile.attackingWidth <= 2
        ? 'Defensive'
        : dnaFamily === 'attacking_possession'
        ? 'Attacking'
        : 'Balanced';

    const initialLine: LineHeight =
      baseProfile.defensiveLine >= 4
        ? 'High'
        : baseProfile.defensiveLine <= 2
        ? 'Low'
        : 'Standard';

    return {
      side,
      info,
      dna,
      dnaFamily,
      adaptability,
      inForm: inF,
      outForm: outF,
      style: st,
      profile: baseProfile,
      mentality: initialMentality,
      pressing: clamp(Math.round(26 + baseProfile.pressingIntensity * 12 + (baseProfile.counterPress ? 8 : 0)), 25, 95),
      tempo: clamp(Math.round(30 + baseProfile.tempo * 12), 25, 92),
      lineHeight: initialLine,
      chaseStage: 0,
      protectLeadApplied: false,
      starRotationApplied: false,
      redCardRebalanced: false,
      stubbornHighRisk: false,
      underdogAdapted: false,
      tacticalSubCount: 0,
    };
  };

  const tacState: Record<'H' | 'A', TeamTacticalState> = {
    H: initManagerState('H', homeName, hInfo, baseHInForm, baseHOutForm, baseHStyle),
    A: initManagerState('A', awayName, aInfo, baseAInForm, baseAOutForm, baseAStyle),
  };

  const computeBaseUnitRatings = (side: 'H' | 'A') => {
    const st = tacState[side];
    const players = onFieldArr[side];
    const key = `${st.inForm}|${st.outForm}`;
    let sc = slotsCache[side];
    if (!sc || sc.key !== key) {
      sc = {
        key,
        inP: remapToSlots(players, st.inForm),
        outP: remapToSlots(players, st.outForm),
      };
      slotsCache[side] = sc;
    }
    const [att, mid, def, gkR] = calcStrengths(
      sc.inP,
      sc.outP,
      st.style,
      st.info.manager?.tactic_bonus,
      st.info.morale ?? 75.0,
      staminaMap,
      st.profile
    );
    return { att, mid, def, gkR, count: players.length };
  };

  const getCachedLeadership = (side: 'H' | 'A') => {
    let cached = leadCache[side];
    if (!cached) {
      cached = getActiveLeadershipOnPitch(onFieldArr[side], tacState[side].info);
      leadCache[side] = cached;
    }
    return cached;
  };

  const preH = computeBaseUnitRatings('H');
  const preA = computeBaseUnitRatings('A');
  const baseStrengthH = (preH.att + preH.mid + preH.def) / 3;
  const baseStrengthA = (preA.att + preA.mid + preA.def) / 3;

  const baseSubLimit = matchOpts?.maxSubs ?? (isFriendly ? 7 : MAX_SUBSTITUTIONS);
  const subLimit: Record<'H' | 'A', number> = { H: baseSubLimit, A: baseSubLimit };
  const subsUsed: Record<'H' | 'A', number> = { H: 0, A: 0 };
  const rawEvents: Array<{ minute: number; type: string; team: 'H' | 'A'; [key: string]: unknown }> = [];
  let homeGoals = 0;
  let awayGoals = 0;
  let homeOnTarget = 0;
  let awayOnTarget = 0;
  let homeShotsTaken = 0;
  let awayShotsTaken = 0;
  let homeXgTotal = 0;
  let awayXgTotal = 0;
  let homeCorners = 0;
  let awayCorners = 0;
  let homeOffsides = 0;
  let awayOffsides = 0;
  const derbyFoulExtra = rivalry.isDerby ? 2 : 0;
  let homeFouls =
    rng.randint(5, 10) +
    derbyFoulExtra +
    (tacState.H.profile.pressingIntensity >= 4 ? 2 : 0) +
    (tacState.H.profile.counterPress ? 1 : 0);
  let awayFouls =
    rng.randint(5, 10) +
    derbyFoulExtra +
    (tacState.A.profile.pressingIntensity >= 4 ? 2 : 0) +
    (tacState.A.profile.counterPress ? 1 : 0);
  let homeBigChances = 0;
  let awayBigChances = 0;
  const matchGoalTypes: {
    H: Partial<Record<GoalType, number>>;
    A: Partial<Record<GoalType, number>>;
  } = { H: {}, A: {} };
  const matchShotTypes: {
    H: Partial<Record<GoalType, ShotTypeEntry>>;
    A: Partial<Record<GoalType, ShotTypeEntry>>;
  } = { H: {}, A: {} };
  const matchIconicGoals: IconicGoalRecord[] = [];

  const emitTacticalEvent = (
    side: 'H' | 'A',
    minute: number,
    headline: string,
    reason: string | null,
    activeFormation: string
  ) => {
    rawEvents.push({
      minute,
      type: 'T',
      team: side,
      headline,
      reason,
      formation: activeFormation,
    });
  };

  // Pre-match Heavy Favorite vs Underdog tactical check (1')
  for (const [side, ownAvg, oppAvg, ownInfo, oppInfo] of [
    ['H', baseStrengthH, baseStrengthA, hInfo, aInfo] as const,
    ['A', baseStrengthA, baseStrengthH, aInfo, hInfo] as const,
  ]) {
    const st = tacState[side];
    const strengthDiff = oppAvg - ownAvg;
    const repDiff = (oppInfo.reputation ?? 3.5) - (ownInfo.reputation ?? 3.5);
    const isUnderdog = strengthDiff >= 2.8 || (repDiff >= 0.8 && strengthDiff >= 1.4);
    if (!isUnderdog) continue;

    if (st.adaptability >= 13) {
      const prevForm = st.inForm;
      const shift = getUnderdogPreMatchShift(st.dnaFamily, st.inForm, st.dna.primary_style);
      st.inForm = shift.nextInForm;
      st.outForm = shift.nextOutForm;
      st.style = shift.nextStyle;
      st.lineHeight = 'Low';
      st.mentality = st.dnaFamily === 'attacking_possession' ? 'Balanced' : 'Defensive';
      st.pressing = st.dnaFamily === 'attacking_possession' ? 60 : 42;
      syncProfileFromState(st, { defensiveLine: 2 });
      st.underdogAdapted = true;
      const formLabel = prevForm !== shift.nextInForm ? `${prevForm} → ${shift.nextInForm}` : shift.nextInForm;
      emitTacticalEvent(
        side,
        1,
        `${shift.mentalityLabel}: ${formLabel}`,
        'Underdog Plan vs Heavy Favorite',
        st.inForm
      );
    } else if (st.adaptability <= 7) {
      st.stubbornHighRisk = true;
    }
  }

  const homeEdge = matchOpts?.neutralVenue !== undefined ? !matchOpts.neutralVenue : !isKnockout;

  // Dynamic tactical modifiers calculated from full 7 sliders + 11 instructions & live manager state
  const getSideModifiers = (side: 'H' | 'A', minute = 45, scoreDiff = 0) => {
    const own = tacState[side];
    const oppSide: 'H' | 'A' = side === 'H' ? 'A' : 'H';
    const opp = tacState[oppSide];
    const op = own.profile;
    const dp = opp.profile;

    let attBonus = 0;
    let midBonus = 0;
    let defBonus = 0;
    let shotRateMult = 1.0;
    let oppShotMult = 1.0;
    let xgMult = 1.0;
    let oppXgMult = 1.0;
    let possBonus = 0;
    let staminaDrainMult = 1.0;

    // 1. Live Mentality impacts
    if (own.mentality === 'All-Out Attack') {
      attBonus += 1.9;
      defBonus -= 2.2;
      shotRateMult *= 1.24;
      xgMult *= 1.08;
      oppXgMult *= 1.12;
      oppShotMult *= 1.16;
      staminaDrainMult *= 1.24;
    } else if (own.mentality === 'Attacking') {
      attBonus += 0.9;
      defBonus -= 0.5;
      shotRateMult *= 1.07;
      xgMult *= 1.03;
      oppXgMult *= 1.03;
      staminaDrainMult *= 1.1;
    } else if (own.mentality === 'Control') {
      midBonus += 1.6;
      defBonus += 0.8;
      possBonus += 3.8;
      shotRateMult *= 0.95;
      oppShotMult *= 0.92;
      oppXgMult *= 0.95;
      staminaDrainMult *= 0.88;
    } else if (own.mentality === 'Defensive') {
      defBonus += 1.1;
      attBonus -= 0.5;
      shotRateMult *= 0.95;
      oppShotMult *= 0.96;
      oppXgMult *= 0.97;
      staminaDrainMult *= 0.93;
    } else if (own.mentality === 'Park the Bus') {
      defBonus += 2.2;
      attBonus -= 1.3;
      possBonus -= 3.5;
      shotRateMult *= 0.89;
      oppShotMult *= 0.9;
      oppXgMult *= 0.94;
      staminaDrainMult *= 0.9;
    }

    // 2. Attacking Width (1..5) + Overlap/Underlap + Hit Early Crosses
    const widthDelta = op.attackingWidth - 3; // -2..+2
    if (dp.lowBlock || dp.defensiveLine <= 2) {
      attBonus += widthDelta * 0.42;
      if (widthDelta > 0) xgMult *= 1 + widthDelta * 0.015;
    } else if (widthDelta < 0) {
      midBonus += Math.abs(widthDelta) * 0.25;
    }
    if (op.overlapUnderlap) {
      attBonus += 0.45;
      shotRateMult *= 1.04;
      xgMult *= 1.02;
      oppXgMult *= 1.025; // space in behind advancing fullbacks
      staminaDrainMult *= 1.04;
    }
    if (op.hitEarlyCrosses) {
      shotRateMult *= 1.05;
      possBonus -= 1.2;
      xgMult *= 0.985;
    }

    // 3. Tempo (1..5)
    const tempoDelta = op.tempo - 3;
    shotRateMult *= 1 + tempoDelta * 0.045;
    oppShotMult *= 1 + tempoDelta * 0.025;
    staminaDrainMult *= 1 + tempoDelta * 0.075;

    // 4. Passing Directness (1..5) + Play Out Of Defence + Work Ball Into Box
    const shortPassBias = 3 - op.passingDirectness; // +2 shortest .. -2 most direct
    possBonus += shortPassBias * 2.3;
    midBonus += shortPassBias * 0.42;
    if (op.playOutOfDefence) {
      possBonus += 1.7;
      midBonus += 0.35;
      if (dp.preventShortGkDistribution && op.passingDirectness <= 2) {
        oppXgMult *= 1.03;
        defBonus -= 0.35;
      }
    } else {
      possBonus -= 1.1;
    }
    if (op.workBallIntoBox) {
      possBonus += 1.3;
      shotRateMult *= 0.93;
      xgMult *= 1.09;
    }

    // 5. Defensive Line (1..5) + Offside Trap + Low Block
    const lineDelta = op.defensiveLine - 3;
    if (lineDelta > 0) {
      midBonus += lineDelta * 0.38;
      possBonus += lineDelta * 1.0;
      oppShotMult *= 1 - lineDelta * 0.025;
      if (dp.counterAttack || dp.passingDirectness >= 4) {
        oppXgMult *= 1 + lineDelta * 0.038;
      }
    } else if (lineDelta < 0) {
      const drop = Math.abs(lineDelta);
      defBonus += drop * 0.5;
      possBonus -= drop * 1.4;
      oppXgMult *= 1 - drop * 0.032;
    }
    if (op.offsideTrap) {
      oppShotMult *= 0.955;
      defBonus += 0.35;
      if (dp.counterAttack || dp.passingDirectness >= 4) {
        oppXgMult *= 1.03;
      }
    }
    if (op.lowBlock) {
      defBonus += 0.85;
      possBonus -= 2.0;
      oppXgMult *= 0.95;
      oppShotMult *= 1.045;
    }

    // 6. Pressing Intensity (1..5) + Counter-Press + Prevent Short GK Distribution
    const pressDelta = op.pressingIntensity - 3;
    shotRateMult *= 1 + pressDelta * 0.038;
    xgMult *= 1 + Math.max(0, pressDelta) * 0.018;
    staminaDrainMult *= 1 + pressDelta * 0.075;
    if (op.counterPress) {
      shotRateMult *= 1.05;
      xgMult *= 1.035;
      possBonus += 1.4;
      staminaDrainMult *= 1.08;
    }
    if (op.preventShortGkDistribution) {
      possBonus += 1.2;
      oppShotMult *= 0.96;
      staminaDrainMult *= 1.03;
    }

    // Late-game fatigue hit if intense pressing side lacks squad stamina
    if (minute >= 62 && (op.pressingIntensity >= 4 || op.counterPress)) {
      const sideArr = onFieldArr[side];
      let stamSum = 0;
      let stamCnt = 0;
      for (let i = 0; i < sideArr.length; i++) {
        if (sideArr[i].position !== 'GK') {
          stamSum += sideArr[i].attributes?.Stamina ?? 68;
          stamCnt++;
        }
      }
      const avgStam = stamCnt ? stamSum / stamCnt : 70;
      if (avgStam < 68) {
        const pen = Math.min(0.85, (68 - avgStam) * 0.05);
        defBonus -= pen;
        midBonus -= pen * 0.7;
      }
    }

    // 7. Creative Freedom (1..5) + Run At Defence
    const cfDelta = op.creativeFreedom - 3;
    xgMult *= 1 + cfDelta * 0.018;
    if (cfDelta > 0) defBonus -= cfDelta * 0.18;
    if (op.runAtDefence) {
      xgMult *= 1.035;
      shotRateMult *= 1.03;
    }

    // 8. Shoot On Sight + Time Wasting (1..5)
    if (op.shootOnSight) {
      shotRateMult *= 1.13;
      xgMult *= 0.91;
    }
    const twWeight = scoreDiff > 0 && minute >= 62 ? 1.0 : scoreDiff >= 0 && minute >= 75 ? 0.5 : 0.18;
    if (op.timeWasting > 1) {
      const twStrength = (op.timeWasting - 1) * twWeight;
      shotRateMult *= 1 - twStrength * 0.032;
      oppShotMult *= 1 - twStrength * 0.038;
      staminaDrainMult *= 1 - twStrength * 0.025;
      if (scoreDiff > 0 && minute >= 68) possBonus += twStrength * 0.6;
    }

    // 9. Rock-paper-scissors tactical interaction (live, updates with shifts!)
    if (op.counterAttack && (dp.defensiveLine >= 4 || opp.lineHeight === 'High')) {
      attBonus += 1.05;
      xgMult *= 1.05;
      shotRateMult *= 1.06;
    }
    if (op.passingDirectness <= 2 && (dp.lowBlock || opp.mentality === 'Park the Bus')) {
      midBonus += 0.9;
      possBonus += 2.0;
    }

    // 10. Underdog adjustments & stubborn risk
    if (own.underdogAdapted) {
      defBonus += 1.3;
      xgMult *= 1.04;
    }
    if (own.stubbornHighRisk) {
      defBonus -= 1.3;
      oppXgMult *= 1.05;
    }

    // 11. Manager adaptability execution efficiency when shifted away from kickoff plan
    const shifted =
      own.inForm !== (side === 'H' ? baseHInForm : baseAInForm) ||
      own.mentality === 'Control' ||
      own.mentality === 'Park the Bus' ||
      own.mentality === 'All-Out Attack';
    if (shifted) {
      const execBoost = (own.adaptability - 10) * 0.08;
      midBonus += execBoost * 0.6;
      defBonus += execBoost * 0.6;
    }

    // 12. On-field Captain / Vice-Captain composure & Derby atmosphere intensity
    const leadEffect = getCachedLeadership(side);
    const highPressureScale = isKnockout || rivalry.isDerby || scoreDiff < 0 ? 1.15 : 0.65;
    defBonus += leadEffect.composureBonus * highPressureScale;
    midBonus += leadEffect.composureBonus * 0.35;
    if (rivalry.isDerby) {
      const intScale = 0.8 + (rivalry.intensity / 100) * 0.4;
      shotRateMult *= 1 + 0.055 * intScale;
      xgMult *= 1 + 0.025 * intScale;
      staminaDrainMult *= 1.06;
    }

    return {
      attBonus,
      midBonus,
      defBonus,
      shotRateMult,
      oppShotMult,
      xgMult,
      oppXgMult,
      possBonus,
      staminaDrainMult,
    };
  };

  type CombinedEvent =
    | { kind: 'shot'; minute: number; side: 'H' | 'A' }
    | { kind: 'card'; minute: number; side: 'H' | 'A'; cardType: 'Y' | 'R' }
    | { kind: 'injury'; minute: number; side: 'H' | 'A'; player: string; weeks: number; careerEnding?: boolean; diagnosis?: string }
    | { kind: 'sub'; minute: number; side: 'H' | 'A' };

  const currentGk = (side: 'H' | 'A') => {
    const arr = onFieldArr[side];
    for (let i = 0; i < arr.length; i++) {
      if (arr[i].position === 'GK') return arr[i];
    }
    return null;
  };

  const removePlayer = (side: 'H' | 'A', playerName: string, minute: number) => {
    const p = onField[side][playerName];
    if (!p) return null;
    track[playerName].minutes += Math.max(0, minute - (onSince[playerName] ?? 0));
    delete onField[side][playerName];
    invalidateFieldCache(side);
    return p;
  };

  const pickBestFitBenchPlayer = (
    side: 'H' | 'A',
    targetPositions: string[],
    options?: {
      preferYoungRotation?: boolean;
      requireDirectOrCompat?: boolean;
    }
  ): { player: Player | null; isDirectOrCompat: boolean } => {
    const available = bench[side];
    if (!available.length) return { player: null, isDirectOrCompat: false };

    let chosen: Player | null = null;
    let chosenCompat = false;
    let bestScore = -Infinity;

    for (const p of available) {
      const direct = targetPositions.some((tp) => isNaturalWingEquivalent(p.position, tp));
      const adjacentNat = targetPositions.some((tp) => isAdjacentRoleEquivalent(p.position, tp));
      const isBackup = targetPositions.some((tp) => isNaturalWingEquivalent(p.backup_position, tp) || isAdjacentRoleEquivalent(p.backup_position, tp));
      const isClubTrained = targetPositions.some((tp) => isNaturalWingEquivalent(p.club_trained_position, tp) || isAdjacentRoleEquivalent(p.club_trained_position, tp));
      const compat = targetPositions.some((tp) => (POSITION_COMPAT[tp] || [tp]).includes(p.position));
      if (options?.requireDirectOrCompat && !direct && !adjacentNat && !isBackup && !isClubTrained && !compat) continue;
      if (!targetPositions.includes('GK') && p.position === 'GK') continue;

      const benchCond = p.condition ?? 100;
      const benchSharp = p.sharpness ?? 75;
      let score =
        (p.overall ?? 60) * (0.72 + 0.28 * (benchCond / 100)) + (p.attributes?.Stamina ?? 60) * 0.04;
      if (benchSharp < 60) score -= (60 - benchSharp) * 0.08;
      if (direct) score += targetPositions.includes(p.position) ? 10 : 9.6;
      else if (adjacentNat) score += 8.4;
      else if (isBackup) score += 6 + ((p.backup_skill ?? 65) - 50) * 0.06;
      else if (isClubTrained) score += 4 + ((p.club_trained_skill ?? 55) - 50) * 0.05;
      else if (compat) score += 4;
      else score -= 8;

      if (options?.preferYoungRotation) {
        if ((p.age ?? 25) <= 22) score += 11;
        else if ((p.age ?? 25) <= 25) score += 5;
        if ((p.overall ?? 70) <= 74) score += 2;
      }
      score += rng.uniform(-1.0, 1.0);
      if (score > bestScore) {
        bestScore = score;
        chosen = p;
        chosenCompat = direct || adjacentNat || isBackup || isClubTrained || compat;
      }
    }

    if (!chosen && !options?.requireDirectOrCompat) {
      const nonGk = available.filter((p) => p.position !== 'GK');
      const pool = nonGk.length ? nonGk : available;
      chosen = pool[0] || null;
      if (chosen) {
        chosenCompat = targetPositions.some(
          (tp) => isNaturalWingEquivalent(chosen!.position, tp) || (POSITION_COMPAT[tp] || []).includes(chosen!.position)
        );
      }
    }

    return { player: chosen, isDirectOrCompat: chosenCompat };
  };

  const executeTargetedSub = (
    side: 'H' | 'A',
    minute: number,
    outgoingPlayer: Player,
    incomingPlayer: Player,
    injuryWeeks = 0,
    careerEnding = false,
    diagnosis?: string
  ): boolean => {
    if (!onField[side][outgoingPlayer.name]) return false;
    const bIdx = bench[side].indexOf(incomingPlayer);
    if (bIdx === -1) return false;
    if (subsUsed[side] >= subLimit[side]) return false;

    const outgoing = removePlayer(side, outgoingPlayer.name, minute);
    if (injuryWeeks > 0 && outgoing) {
      outgoing.season_stats = outgoing.season_stats || blankSeasonStats();
      outgoing.season_stats.injured_weeks = Math.max(outgoing.season_stats.injured_weeks || 0, injuryWeeks);
      outgoing.season_stats.injuries = (outgoing.season_stats.injuries || 0) + 1;
      outgoing.season_stats.injury_log = outgoing.season_stats.injury_log || [];
      outgoing.season_stats.injury_log.push({
        weeks: injuryWeeks,
        competition: matchLabel || bucket,
        ...(careerEnding ? { career_ending: true, diagnosis } : {}),
      });
      if (careerEnding) {
        outgoing.career_ending_injury = {
          competition: matchLabel || bucket,
          diagnosis: diagnosis || 'Catastrophic career-ending injury',
          age: outgoing.age,
        };
      }
      rawEvents.push({
        minute,
        type: 'I',
        team: side,
        player: outgoingPlayer.name,
        weeks: injuryWeeks,
        careerEnding,
        diagnosis,
      });
    }

    bench[side].splice(bIdx, 1);
    subsUsed[side] += 1;
    onField[side][incomingPlayer.name] = incomingPlayer;
    onSince[incomingPlayer.name] = minute;
    invalidateFieldCache(side);
    if (track[incomingPlayer.name]) {
      track[incomingPlayer.name].assignedSlot =
        track[outgoingPlayer.name]?.assignedSlot || outgoingPlayer.position;
    }
    rawEvents.push({
      minute,
      type: 'S',
      team: side,
      out: outgoingPlayer.name,
      in: incomingPlayer.name,
    });
    return true;
  };

  const pickFatiguedCandidate = (side: 'H' | 'A', preferredPositions?: string[]): Player | null => {
    const active = onFieldArr[side].filter((p) => p.position !== 'GK');
    if (!active.length) return null;
    const subset = preferredPositions?.length
      ? active.filter((p) => preferredPositions.includes(p.position))
      : active;
    const pool = subset.length ? subset : active;
    let worst: Player | null = null;
    let minScore = Infinity;
    for (const p of pool) {
      const staminaVal = staminaMap[p.name] ?? 70;
      const condVal = p.condition ?? 100;
      const val = staminaVal * 0.48 + condVal * 0.22 + (p.overall ?? 65) * 0.30 + rng.uniform(-2, 2);
      if (val < minScore) {
        minScore = val;
        worst = p;
      }
    }
    return worst;
  };

  // Reaction: Injury Tactical Reshape when bench lacks compatible replacement
  const handleInjuryReaction = (
    side: 'H' | 'A',
    minute: number,
    outgoingName: string,
    injuryWeeks: number,
    careerEnding = false,
    diagnosis?: string
  ) => {
    const outgoing = removePlayer(side, outgoingName, minute);
    if (!outgoing) return;
    outgoing.season_stats = outgoing.season_stats || blankSeasonStats();
    outgoing.season_stats.injured_weeks = Math.max(outgoing.season_stats.injured_weeks || 0, injuryWeeks);
    outgoing.season_stats.injuries = (outgoing.season_stats.injuries || 0) + 1;
    outgoing.season_stats.injury_log = outgoing.season_stats.injury_log || [];
    outgoing.season_stats.injury_log.push({
      weeks: injuryWeeks,
      competition: matchLabel || bucket,
      ...(careerEnding ? { career_ending: true, diagnosis } : {}),
    });
    if (careerEnding) {
      outgoing.career_ending_injury = {
        competition: matchLabel || bucket,
        diagnosis: diagnosis || 'Catastrophic career-ending injury',
        age: outgoing.age,
      };
    }
    rawEvents.push({
      minute,
      type: 'I',
      team: side,
      player: outgoingName,
      weeks: injuryWeeks,
      careerEnding,
      diagnosis,
    });

    const st = tacState[side];
    const outgoingSlot = track[outgoingName]?.assignedSlot || outgoing.position;
    let replacement: Player | null = null;
    let isCompatFit = false;

    if (subsUsed[side] < subLimit[side] && bench[side].length) {
      const directAttempt = pickBestFitBenchPlayer(side, [outgoingSlot], { requireDirectOrCompat: true });
      if (directAttempt.player) {
        replacement = directAttempt.player;
        isCompatFit = true;
      } else {
        const fallbackAttempt = pickBestFitBenchPlayer(side, [outgoingSlot]);
        replacement = fallbackAttempt.player;
        isCompatFit = fallbackAttempt.isDirectOrCompat;
      }
      if (replacement) {
        const bIdx = bench[side].indexOf(replacement);
        if (bIdx !== -1) bench[side].splice(bIdx, 1);
        subsUsed[side] += 1;
        onField[side][replacement.name] = replacement;
        onSince[replacement.name] = minute;
        invalidateFieldCache(side);
        if (track[replacement.name]) track[replacement.name].assignedSlot = outgoingSlot;
        rawEvents.push({ minute, type: 'S', team: side, out: outgoingName, in: replacement.name });
      }
    }

    // If no direct or compatible replacement existed on bench (or out of subs), dynamically adapt formation
    if (!isCompatFit && st.adaptability >= 7) {
      const onCount = onFieldArr[side].length;
      if (onCount >= 11) {
        const prevForm = st.inForm;
        let reshaped = prevForm;
        if (outgoing.position === 'ST') {
          reshaped = st.dnaFamily === 'attacking_possession' ? '4-2-3-1' : '4-5-1';
        } else if (outgoing.position === 'LW' || outgoing.position === 'RW') {
          reshaped = '3-5-2';
        } else if (outgoing.position === 'CB') {
          reshaped = '4-1-4-1';
        } else if (outgoing.position === 'CDM' || outgoing.position === 'CM') {
          reshaped = '4-4-2';
        }
        if (reshaped !== prevForm) {
          st.inForm = reshaped;
          emitTacticalEvent(
            side,
            Math.min(matchEndLimitRef.current, minute),
            `Injury Reshape: ${prevForm} → ${reshaped}`,
            `No direct bench cover for ${outgoing.position} (${outgoingName})`,
            st.inForm
          );
        }
      }
    }
  };

  // Reaction: Immediate Red Card Rebalance
  const handleRedCardReaction = (side: 'H' | 'A', minute: number, sentOff: Player) => {
    const st = tacState[side];
    const adjustMin = Math.min(matchEndLimitRef.current, minute + 1);
    const prevForm = st.inForm;
    const onCount = onFieldArr[side].length;

    // If a CB was sent off (or <2 CBs remain), sub off an attacker for a backup CB if available
    const activeCBs = onFieldArr[side].filter((p) => p.position === 'CB').length;
    if ((sentOff.position === 'CB' || activeCBs < 2) && subsUsed[side] < subLimit[side]) {
      const cbPick = pickBestFitBenchPlayer(side, ['CB'], { requireDirectOrCompat: true });
      const expendable = pickFatiguedCandidate(side, ['CAM', 'LW', 'RW', 'ST', 'LM', 'RM']);
      if (cbPick.player && expendable) {
        executeTargetedSub(side, adjustMin, expendable, cbPick.player);
      }
    }

    if (onCount <= 10) {
      const tenManForm = getRedCardTenManFormation(st.dnaFamily, prevForm, sentOff.position);
      st.inForm = tenManForm;
      st.outForm = st.dnaFamily === 'attacking_possession' ? '4-4-1' : '5-3-1';
      if (st.mentality !== 'All-Out Attack') {
        st.mentality = st.dnaFamily === 'attacking_possession' ? 'Balanced' : 'Defensive';
        st.lineHeight = st.dnaFamily === 'attacking_possession' ? 'Standard' : 'Low';
      }
      st.redCardRebalanced = true;
      syncProfileFromState(st, { defensiveLine: st.lineHeight === 'Low' ? 2 : 3, pressingIntensity: Math.max(1, st.profile.pressingIntensity - 1) });
      emitTacticalEvent(
        side,
        adjustMin,
        `Red Card Rebalance: ${prevForm} → ${tenManForm}`,
        `${sentOff.name} (${sentOff.position}) sent off`,
        tenManForm
      );
    }
  };

  const completeNaturalSub = (side: 'H' | 'A', minute: number): boolean => {
    if (subsUsed[side] >= subLimit[side] || !bench[side].length) return false;
    const outgoing = pickFatiguedCandidate(side);
    if (!outgoing) return false;
    const outgoingSlot = track[outgoing.name]?.assignedSlot || outgoing.position;
    const sideClub = side === 'H' ? hInfo : aInfo;
    const sideGoals = side === 'H' ? homeGoals : awayGoals;
    const oppGoals = side === 'H' ? awayGoals : homeGoals;
    const preferYoungRotation =
      (sideClub.manager?.season_plan?.financialStance === 'ACADEMY_PIPELINE' ||
        bucket === 'cup' ||
        bucket === 'domestic_cup') &&
      sideGoals >= oppGoals;
    const { player: replacement } = pickBestFitBenchPlayer(side, [outgoingSlot], { preferYoungRotation });
    if (!replacement) return false;
    return executeTargetedSub(side, minute, outgoing, replacement);
  };

  const matchEndLimitRef = { current: MATCH_MINUTES };

  // Dynamic Team Defense ref updated per window so shot xG responds to live shifts & fatigue
  const teamDef: Record<'H' | 'A', number> = { H: preH.def, A: preA.def };

  let possWeightedSum = 0;
  let possMinutesTotal = 0;
  const shotCarry: Record<'H' | 'A', number> = { H: 0, A: 0 };

  const processWindow = (wStart: number, wEnd: number, isET: boolean) => {
    const wLen = Math.max(1, wEnd - wStart + 1);
    const midMin = (wStart + wEnd) / 2;
    const curH = computeBaseUnitRatings('H');
    const curA = computeBaseUnitRatings('A');
    const modH = getSideModifiers('H', midMin, homeGoals - awayGoals);
    const modA = getSideModifiers('A', midMin, awayGoals - homeGoals);

    const hAtt = curH.att + modH.attBonus;
    const hMid = curH.mid + modH.midBonus;
    const hDef = curH.def + modH.defBonus;
    const aAtt = curA.att + modA.attBonus;
    const aMid = curA.mid + modA.midBonus;
    const aDef = curA.def + modA.defBonus;

    teamDef.H = hDef;
    teamDef.A = aDef;

    const segHPoss = clampFloat(
      50 +
        (hMid - aMid) * POSSESSION_SLOPE +
        (modH.possBonus - modA.possBonus) +
        (homeEdge ? HOME_POSSESSION : 0.0) +
        rng.uniform(-2.5, 2.5),
      28,
      72
    );
    possWeightedSum += segHPoss * wLen;
    possMinutesTotal += wLen;

    const shotRate90 = (att: number, oppDef: number, poss: number, boost: number, ownModMult: number, oppAllowedMult: number) => {
      const edge = Math.max(0.45, 1.0 + SHOT_ATT_SLOPE * (att - oppDef));
      const flow = Math.max(0.6, 1.0 + SHOT_MID_SLOPE * (poss - 50));
      return SHOT_BASE * edge * flow * boost * ownModMult * oppAllowedMult * (isET ? ET_SHOT_SCALE : 1.0);
    };

    const tier2ShotRateMult = isTier2Match ? 0.9 : 1.0;
    const hWindowMean =
      shotRate90(hAtt, aDef, segHPoss, homeEdge ? HOME_SHOT_BOOST : 1.0, modH.shotRateMult, modA.oppShotMult) *
      tier2ShotRateMult *
      (wLen / MATCH_MINUTES);
    const aWindowMean =
      shotRate90(aAtt, hDef, 100 - segHPoss, homeEdge ? 1.0 / HOME_SHOT_BOOST : 1.0, modA.shotRateMult, modH.oppShotMult) *
      tier2ShotRateMult *
      (wLen / MATCH_MINUTES);

    const hNoise = Math.max(0, rng.gauss(hWindowMean, Math.sqrt(SHOT_NOISE * (wLen / MATCH_MINUTES))));
    const aNoise = Math.max(0, rng.gauss(aWindowMean, Math.sqrt(SHOT_NOISE * (wLen / MATCH_MINUTES))));
    const hTotalFloat = shotCarry.H + (wLen >= 30 ? hNoise : hWindowMean * rng.uniform(0.75, 1.25));
    const aTotalFloat = shotCarry.A + (wLen >= 30 ? aNoise : aWindowMean * rng.uniform(0.75, 1.25));
    const hSegShots = Math.max(0, Math.floor(hTotalFloat));
    const aSegShots = Math.max(0, Math.floor(aTotalFloat));
    shotCarry.H = hTotalFloat - hSegShots;
    shotCarry.A = aTotalFloat - aSegShots;

    if (hSegShots > 0) {
      const hCornerExtra =
        (tacState.H.profile.attackingWidth >= 4 ? 0.14 : 0) +
        (tacState.H.profile.hitEarlyCrosses ? 0.12 : 0) +
        (tacState.H.profile.overlapUnderlap ? 0.1 : 0);
      homeCorners += rng.random() < 0.34 * hSegShots + hCornerExtra ? 1 : 0;
    }
    if (aSegShots > 0) {
      const aCornerExtra =
        (tacState.A.profile.attackingWidth >= 4 ? 0.14 : 0) +
        (tacState.A.profile.hitEarlyCrosses ? 0.12 : 0) +
        (tacState.A.profile.overlapUnderlap ? 0.1 : 0);
      awayCorners += rng.random() < 0.34 * aSegShots + aCornerExtra ? 1 : 0;
    }

    // Offsides driven by opponent defensive line & offsideTrap vs own counter/directness
    for (const side of ['H', 'A'] as const) {
      const ownP = tacState[side].profile;
      const oppP = tacState[side === 'H' ? 'A' : 'H'].profile;
      const off90 =
        0.7 +
        Math.max(0, oppP.defensiveLine - 2) * 0.52 +
        (oppP.offsideTrap ? 1.5 : 0) +
        (ownP.counterAttack ? 0.55 : 0) +
        (ownP.passingDirectness >= 4 ? 0.35 : 0);
      const offWin = off90 * (wLen / MATCH_MINUTES);
      const offCount =
        (rng.random() < Math.min(0.85, offWin) ? 1 : 0) +
        (offWin > 0.45 && rng.random() < (offWin - 0.35) * 0.4 ? 1 : 0);
      if (side === 'H') homeOffsides += offCount;
      else awayOffsides += offCount;
    }

    const windowEvents: CombinedEvent[] = [];
    for (let i = 0; i < hSegShots; i++) windowEvents.push({ kind: 'shot', minute: rng.randint(wStart, wEnd), side: 'H' });
    for (let i = 0; i < aSegShots; i++) windowEvents.push({ kind: 'shot', minute: rng.randint(wStart, wEnd), side: 'A' });

    // Cards & Injuries scaled proportionally to window duration & tactical pressing
    for (const side of ['H', 'A'] as const) {
      const st = tacState[side];
      const oppP = tacState[side === 'H' ? 'A' : 'H'].profile;
      const pressIntensityBonus = 0.88 + st.profile.pressingIntensity * 0.055;
      const counterPressBonus = st.profile.counterPress ? 1.07 : 1.0;
      const dribbleFoulBonus = oppP.runAtDefence ? 1.05 : 1.0;
      const leadDisc = getCachedLeadership(side).disciplineDampening;
      const derbyCardMult = rivalry.isDerby ? 1.14 + rivalry.intensity * 0.0018 : 1.0;
      const pressCardBoost =
        pressIntensityBonus *
        counterPressBonus *
        dribbleFoulBonus *
        leadDisc *
        derbyCardMult *
        (st.pressing >= 85 ? 1.06 : st.pressing <= 40 ? 0.92 : 1.0);
      const expectedYellows = 1.05 * (wLen / MATCH_MINUTES) * pressCardBoost * (isET ? 0.85 : 1.0);
      const yCount =
        (rng.random() < Math.min(0.85, expectedYellows) ? 1 : 0) +
        (expectedYellows > 0.35 && rng.random() < expectedYellows * 0.22 ? 1 : 0);
      for (let i = 0; i < yCount; i++) {
        windowEvents.push({ kind: 'card', minute: rng.randint(Math.max(wStart, 6), wEnd), side, cardType: 'Y' });
      }
      const redProb = (isET ? 0.004 : 0.015) * (wLen / (isET ? 30 : MATCH_MINUTES)) * pressCardBoost;
      if (rng.random() < redProb) {
        windowEvents.push({ kind: 'card', minute: rng.randint(Math.max(wStart, 12), wEnd), side, cardType: 'R' });
      }

      // Per-window injury check ONLY on active onField players (rotated-off stars cannot be injured!)
      const activePlayers = [...onFieldArr[side]];
      rng.shuffle(activePlayers);
      const injWindowScale = (wLen / MATCH_MINUTES) * (st.pressing >= 80 || st.profile.counterPress ? 1.15 : 1.0);
      for (const p of activePlayers) {
        const curStam = staminaMap[p.name] ?? 80;
        const playerFatigueBoost = curStam < 35 ? 1.45 : 1.0;
        if (rng.random() < injWindowScale * playerFatigueBoost * 2.5) {
          const outcome = attemptInjury(p, rng, curStam, side === 'H' ? hInfo : aInfo, {
            allowCareerEnding: !isFriendly,
            isFriendly,
          });
          if (outcome) {
            windowEvents.push({
              kind: 'injury',
              minute: rng.randint(wStart, wEnd),
              side,
              player: p.name,
              weeks: outcome.weeks,
              careerEnding: outcome.careerEnding,
              diagnosis: outcome.diagnosis,
            });
            break;
          }
        }
      }
    }

    const priority: Record<CombinedEvent['kind'], number> = { card: 0, injury: 1, sub: 2, shot: 3 };
    windowEvents.sort((a, b) => a.minute - b.minute || priority[a.kind] - priority[b.kind]);

    for (const ev of windowEvents) {
      const side = ev.side;
      if (ev.kind === 'card') {
        const activeOutfield = onFieldArr[side].filter((p) => p.position !== 'GK');
        if (!activeOutfield.length) continue;
        if (side === 'H') homeFouls += 1;
        else awayFouls += 1;
        const weights = activeOutfield.map((p) => {
          const moralDiscipline = 1 + Math.max(0, 72 - (p.attributes?.Moral ?? 75)) * 0.012;
          return Math.max(1.0, (p.attributes?.Aggression ?? 60) ** 1.48 * moralDiscipline);
        });
        const booked = rng.weightedChoice(activeOutfield, weights);
        const name = booked.name;
        if (ev.cardType === 'Y') {
          track[name].yellow += 1;
          rawEvents.push({ minute: ev.minute, type: 'Y', team: side, player: name });
          if (track[name].yellow >= 2) {
            track[name].red += 1;
            rawEvents.push({ minute: ev.minute, type: 'R', team: side, player: name });
            const sentOff = removePlayer(side, name, ev.minute);
            if (sentOff) handleRedCardReaction(side, ev.minute, sentOff);
          }
        } else {
          track[name].red += 1;
          rawEvents.push({ minute: ev.minute, type: 'R', team: side, player: name });
          const sentOff = removePlayer(side, name, ev.minute);
          if (sentOff) handleRedCardReaction(side, ev.minute, sentOff);
        }
      } else if (ev.kind === 'injury') {
        handleInjuryReaction(side, ev.minute, ev.player, ev.weeks, ev.careerEnding, ev.diagnosis);
      } else if (ev.kind === 'sub') {
        completeNaturalSub(side, ev.minute);
      } else if (ev.kind === 'shot') {
        const activePlayers = onFieldArr[side];
        const attProfile = tacState[side].profile;
        let sd = shotDistCache[side];
        if (!sd || sd.profile !== attProfile) {
          sd = { profile: attProfile, res: computeShotDist(activePlayers, attProfile) };
          shotDistCache[side] = sd;
        }
        const [outfield, weights] = sd.res;
        if (!outfield.length) continue;
        const shooter = rng.weightedChoice(outfield, weights);
        const shooterName = shooter.name;
        const defSide: 'H' | 'A' = side === 'H' ? 'A' : 'H';
        const oppGk = currentGk(defSide);
        const oppGkRating = goalkeeperRating(oppGk);
        const defSideArr = onFieldArr[defSide];
        let defPosSum = 0;
        let defPosCnt = 0;
        for (let i = 0; i < defSideArr.length; i++) {
          const pl = defSideArr[i];
          if (pl.position === 'CB' || pl.position === 'LB' || pl.position === 'RB' || pl.position === 'CDM') {
            defPosSum += pl.attributes?.Positioning ?? 65;
            defPosCnt++;
          }
        }
        const defPosAvg = defPosCnt ? defPosSum / defPosCnt : 65;
        const oppGkReflexes = oppGk?.attributes?.Reflexes ?? oppGk?.attributes?.Goalkeeping ?? 65;
        const attStyle = tacState[side].style;
        const defProfile = tacState[defSide].profile;
        const attMod = side === 'H' ? modH : modA;
        const defMod = defSide === 'H' ? modH : modA;

        track[shooterName].shots += 1;
        if (side === 'H') homeShotsTaken++;
        else awayShotsTaken++;

        let shotXg = computeShotXg(
          shooter,
          oppGkRating,
          (teamDef[defSide] - 72.0) * XG_DEF_SLOPE,
          defPosAvg,
          oppGkReflexes
        );
        shotXg *= attMod.xgMult * defMod.oppXgMult;
        if (isTier2Match) shotXg *= 0.72;
        const menDown = Math.max(0, 11 - onFieldArr[side].length);
        const oppMenDown = Math.max(0, 11 - onFieldArr[defSide].length);
        shotXg *= Math.max(0.72, 1.0 - 0.07 * menDown + 0.035 * oppMenDown);
        if (homeEdge && side === 'H') shotXg *= HOME_XG_BOOST;
        if (ev.minute > MATCH_MINUTES) shotXg *= ET_XG_FATIGUE;
        if ((shooter.season_stats?.injured_weeks || 0) > 0) shotXg *= 0.82;
        const shooterCond = shooter.condition ?? 100;
        const shooterSharp = shooter.sharpness ?? 75;
        if ((staminaMap[shooterName] ?? 80) < 42 || (ev.minute >= 75 && (shooter.attributes?.Stamina ?? 65) < 60)) {
          shotXg *= 0.95;
        } else if (
          ev.minute >= 80 &&
          ((shooter.traits || []).includes('Big-Game Clutch') || (shooter.attributes?.Composure ?? 65) >= 85)
        ) {
          shotXg = Math.min(0.65, shotXg * 1.08);
        }
        if (shooterCond < 60) {
          shotXg *= Math.max(0.86, 1.0 - (60 - shooterCond) * 0.003);
        }
        if (shooterSharp < 60) {
          shotXg *= Math.max(0.90, 1.0 - (60 - shooterSharp) * 0.0025);
        }
        shotXg = Math.max(0.01, Math.min(0.65, shotXg));

        const traits = shooter.traits || [];
        const tech = shooter.attributes?.Technique ?? 65;
        let onTargetProb = 0.4 + (tech - 65) * 0.0015 + (attProfile.workBallIntoBox ? 0.025 : 0) - (attProfile.shootOnSight ? 0.02 : 0);
        if (traits.includes('Clinical Finisher') || traits.includes('Finesse Shot')) onTargetProb += 0.04;
        if (shooterSharp < 60) onTargetProb -= (60 - shooterSharp) * 0.0018;
        else if (shooterSharp >= 85) onTargetProb += (shooterSharp - 85) * 0.001;
        onTargetProb = Math.max(0.25, Math.min(0.62, onTargetProb));

        const shooterClubName = side === 'H' ? homeName : awayName;
        const scorerTier: 1 | 2 | 'INTL' = !isClubMatch
          ? 'INTL'
          : matchOpts?.clubTierMap?.[shooterClubName] ?? 1;
        const shotType = chooseShotType(shooter, attProfile, defProfile, attStyle, shotXg, rng, {
          shooterTier: scorerTier,
          isTier2Match,
        });
        const calibrated = calibrateShotByType(shotType, shotXg, onTargetProb, shooter);
        shotXg = calibrated.shotXg;
        onTargetProb = calibrated.onTargetProb;

        if (shotType === 'Penalty') {
          if (defSide === 'H') homeFouls += 1;
          else awayFouls += 1;
        }
        if (shotXg >= 0.24) {
          if (side === 'H') homeBigChances++;
          else awayBigChances++;
        }
        track[shooterName].xg = Math.round((track[shooterName].xg + shotXg) * 1000) / 1000;
        if (side === 'H') homeXgTotal += shotXg;
        else awayXgTotal += shotXg;

        const isGoal = rng.random() < shotXg;
        const isOnTarget = isGoal || rng.random() < onTargetProb;

        addShotTypeCount(track[shooterName].shot_types, shotType, 1, isOnTarget ? 1 : 0);
        addShotTypeCount(matchShotTypes[side], shotType, 1, isOnTarget ? 1 : 0);

        if (isOnTarget) {
          track[shooterName].on_target += 1;
          if (side === 'H') homeOnTarget++;
          else awayOnTarget++;
          if (isGoal) {
            track[shooterName].goals += 1;
            const oppClubName = side === 'H' ? awayName : homeName;
            const oppClubObj = defSide === 'H' ? hInfo : aInfo;
            const goalType = shotType;
            track[shooterName].goal_types[goalType] = (track[shooterName].goal_types[goalType] || 0) + 1;
            matchGoalTypes[side][goalType] = (matchGoalTypes[side][goalType] || 0) + 1;

            const activeGk = currentGk(defSide);
            if (activeGk) track[activeGk.name].conceded += 1;
            let assistName: string | null = null;
            const assistPool = onFieldArr[side].filter(
              (p) => p.position !== 'GK' && p.name !== shooterName
            );
            const allowAssist =
              goalType !== 'Penalty' &&
              goalType !== 'Free Kick' &&
              (goalType === 'Solo Run' ? rng.random() < 0.25 : rng.random() < 0.8);
            if (assistPool.length && allowAssist) {
              const aWeights = assistPool.map((p) => {
                const vis = p.attributes?.Vision ?? 60;
                const pas = p.attributes?.Passing ?? 60;
                const crs = p.attributes?.Crossing ?? 60;
                const flankOverlapBoost =
                  (attProfile.overlapUnderlap || attProfile.hitEarlyCrosses) &&
                  ['LB', 'RB', 'LW', 'RW', 'LM', 'RM'].includes(p.position)
                    ? 12
                    : 0;
                const base =
                  goalType === 'Header'
                    ? crs * 1.65 + pas * 0.85 + vis * 0.7
                    : goalType === 'Counter'
                    ? vis * 1.45 + pas * 1.25 + (p.attributes?.Pace ?? 60) * 0.5
                    : vis * 1.2 + pas * 1.2 + crs * 0.8;
                return (base + flankOverlapBoost + ((p.traits || []).includes('Killer Through-Balls') ? 10 : 0)) ** 2;
              });
              const assister = rng.weightedChoice(assistPool, aWeights);
              assistName = assister.name;
              track[assistName].assists += 1;
              track[assistName].key_passes += 1;
            }
            if (side === 'H') homeGoals++;
            else awayGoals++;

            const docCtx: GoalDocumentationContext = {
              season: matchOpts?.season || 2026,
              week: matchOpts?.week ?? 1,
              competition: matchOpts?.competitionLabel || matchLabel || bucket,
              stage: matchOpts?.stage || matchLabel,
              league: null,
              homeTeam: homeName,
              awayTeam: awayName,
              homeScore: homeGoals,
              awayScore: awayGoals,
              homeTier,
              awayTier,
              isNationMatch: !isClubMatch,
              isDerby: rivalry.isDerby,
              rivalryLabel: rivalry.label,
              attLineup: onFieldArr[side],
              defLineup: onFieldArr[defSide],
              defLeaguePlayers: oppClubObj?.players || [],
            };
            if (!isFriendly) {
              const isClutchMoment = ev.minute >= 80 && Math.abs(homeGoals - awayGoals) <= 1;
              const iconic = maybeCreateIconicGoalDocumentation({
                shooter,
                scorerClub: shooterClubName,
                opponent: oppClubName,
                scorerTier,
                goalType,
                minute: ev.minute,
                shotXg,
                isClutch: isClutchMoment,
                ctx: docCtx,
                rng,
              });
              if (iconic) {
                matchIconicGoals.push(iconic);
                shooter.iconic_goals = [...(shooter.iconic_goals || []), iconic];
                if (isClubMatch) {
                  const scClub = side === 'H' ? hInfo : aInfo;
                  scClub.iconic_goals = [...(scClub.iconic_goals || []), iconic];
                }
                matchOpts?.onIconicGoal?.(iconic);
              }
            }

            rawEvents.push({
              minute: ev.minute,
              type: 'G',
              team: side,
              scorer: shooterName,
              assist: assistName,
              goalType,
            });
          } else {
            if (oppGk) track[oppGk.name].saves += 1;
            if (rng.random() < 0.42 + (attProfile.attackingWidth >= 4 ? 0.06 : 0)) {
              if (side === 'H') homeCorners += 1;
              else awayCorners += 1;
            }
          }
        }
      }
    }

    // Drain stamina for all on-field players based on segment pressing, Workrate & Stamina resistance
    for (const side of ['H', 'A'] as const) {
      const st = tacState[side];
      const mod = side === 'H' ? modH : modA;
      const pressFactor = 0.75 + (st.pressing / 100) * 0.5;
      const arr = onFieldArr[side];
      for (let i = 0; i < arr.length; i++) {
        const p = arr[i];
        const res = Math.max(
          0.65,
          ((p.attributes?.Stamina ?? 68) * 0.68 + (p.attributes?.Workrate ?? 68) * 0.32) / 70
        );
        const drain = (wLen / MATCH_MINUTES) * 38 * mod.staminaDrainMult * pressFactor / res;
        staminaMap[p.name] = Math.max(12, (staminaMap[p.name] ?? 85) - drain);
      }
    }

    // ---------------- End-of-Window Manager Decision Checkpoint ----------------
    const checkpointMin = wEnd;
    for (const side of ['H', 'A'] as const) {
      const st = tacState[side];
      const ownGoals = side === 'H' ? homeGoals : awayGoals;
      const oppGoals = side === 'H' ? awayGoals : homeGoals;
      const goalDiff = ownGoals - oppGoals;
      const ownBaseStr = side === 'H' ? baseStrengthH : baseStrengthA;
      const oppBaseStr = side === 'H' ? baseStrengthA : baseStrengthH;
      const onCount = onFieldArr[side].length;

      // Reset defensive protect-lead lock if team falls behind
      if (goalDiff < 0 && st.protectLeadApplied) {
        st.protectLeadApplied = false;
      }

      // Adaptability thresholds determine how early the manager reads the match state
      const chase2Min = st.adaptability >= 13 ? 55 : st.adaptability >= 8 ? 60 : 70;
      const chase1Min = st.adaptability >= 13 ? 65 : st.adaptability >= 8 ? 70 : 76;
      const protectMin = st.adaptability >= 13 ? 70 : st.adaptability >= 8 ? 75 : 82;
      const rotateMin = st.adaptability >= 12 ? 65 : 70;

      // 1. Leading by 3+ goals: Rotate key high-OVR stars to save stamina & prevent injuries
      if (goalDiff >= 3 && checkpointMin >= rotateMin && !st.starRotationApplied) {
        st.starRotationApplied = true;
        st.mentality = st.dnaFamily === 'attacking_possession' ? 'Control' : 'Balanced';
        st.pressing = 42;
        st.tempo = 44;
        syncProfileFromState(st, { pressingIntensity: 2, tempo: 2, timeWasting: 4 });

        let rotatedCount = 0;
        const subBudget = Math.min(2, subLimit[side] - subsUsed[side]);
        while (rotatedCount < subBudget && bench[side].length) {
          const stars = onFieldArr[side]
            .filter((p) => p.position !== 'GK')
            .sort((a, b) => (b.overall ?? 70) - (a.overall ?? 70) || (staminaMap[a.name] ?? 70) - (staminaMap[b.name] ?? 70));
          const star = stars[0];
          if (!star || (star.overall ?? 60) < 74) break;
          const youthPick = pickBestFitBenchPlayer(side, [star.position], { preferYoungRotation: true });
          if (!youthPick.player) break;
          if (executeTargetedSub(side, checkpointMin, star, youthPick.player)) {
            rotatedCount++;
            st.tacticalSubCount++;
          } else {
            break;
          }
        }
        emitTacticalEvent(
          side,
          checkpointMin,
          `Squad Rotation: ${ownGoals}-${oppGoals} Lead`,
          rotatedCount > 0 ? 'Rest key stars & give bench minutes' : 'Control tempo & preserve stamina',
          st.inForm
        );
        continue;
      }

      // 2. Trailing by 2+ (after 55'/60') or trailing by 1 (after 65'/70') -> DNA-preserving Attacking Shift
      const needChaseStage: 0 | 1 | 2 =
        goalDiff <= -2 && checkpointMin >= chase2Min
          ? 2
          : goalDiff === -1 && checkpointMin >= chase1Min
          ? 1
          : 0;

      if (needChaseStage > st.chaseStage) {
        st.chaseStage = needChaseStage;
        const prevForm = st.inForm;
        const shift = getAggressiveDnaShift(st.dnaFamily, prevForm, st.dna.primary_style);
        const nextForm = onCount >= 11 ? shift.nextInForm : prevForm;
        st.inForm = nextForm;
        st.outForm = onCount >= 11 ? shift.nextOutForm : st.outForm;
        st.style = shift.nextStyle;
        st.mentality = st.dnaFamily === 'attacking_possession' ? 'All-Out Attack' : 'Attacking';
        st.pressing = st.dnaFamily === 'attacking_possession' ? 90 : 78;
        st.tempo = 86;
        st.lineHeight = 'High';
        syncProfileFromState(st, { defensiveLine: 5, tempo: 5, pressingIntensity: 5, timeWasting: 1 });

        // Bring on fresh impact attacker, sacrificing tired CDM/CB (keep >=2 CBs)
        if (subsUsed[side] < subLimit[side] && bench[side].length) {
          const activeCBCount = onFieldArr[side].filter((p) => p.position === 'CB').length;
          const sacPositions = activeCBCount >= 3 ? ['CDM', 'CB', 'CM'] : ['CDM', 'CM', 'LB', 'RB'];
          const sacrifice = pickFatiguedCandidate(side, sacPositions);
          const impactAtt = pickBestFitBenchPlayer(side, ['ST', 'CAM', 'LW', 'RW'], { requireDirectOrCompat: true });
          if (sacrifice && impactAtt.player) {
            executeTargetedSub(side, checkpointMin, sacrifice, impactAtt.player);
            st.tacticalSubCount++;
          }
        }

        const formPart = nextForm !== prevForm ? `${prevForm} → ${nextForm}` : nextForm;
        emitTacticalEvent(
          side,
          checkpointMin,
          `${shift.mentalityLabel}: ${formPart}`,
          `Trailing ${ownGoals}-${oppGoals} · Chasing Goal`,
          st.inForm
        );
        continue;
      }

      // 3. Leading by 1 late (70'+) vs stronger or equal opponent -> DNA-preserving Lead Protection
      const vsStrongOrEqual = oppBaseStr >= ownBaseStr - 1.2;
      if (goalDiff === 1 && checkpointMin >= protectMin && vsStrongOrEqual && !st.protectLeadApplied && st.adaptability > 5) {
        st.protectLeadApplied = true;
        const prevForm = st.inForm;
        const shift = getProtectLeadDnaShift(st.dnaFamily, prevForm, st.dna.primary_style);
        const nextForm = onCount >= 11 ? shift.nextInForm : prevForm;
        st.inForm = nextForm;
        st.outForm = onCount >= 11 ? shift.nextOutForm : st.outForm;
        st.style = shift.nextStyle;

        if (st.dnaFamily === 'attacking_possession') {
          st.mentality = 'Control';
          st.pressing = 60;
          st.tempo = 44;
          st.lineHeight = 'Standard';
          syncProfileFromState(st, { defensiveLine: 3, tempo: 2, timeWasting: 4 });
        } else {
          st.mentality = 'Park the Bus';
          st.pressing = 36;
          st.tempo = 34;
          st.lineHeight = 'Low';
          syncProfileFromState(st, { defensiveLine: 1, lowBlock: true, pressingIntensity: 1, tempo: 1, timeWasting: 5 });
        }

        // Bring on fresh defensive shield (CDM/CB) for tired winger/CAM/striker
        if (subsUsed[side] < subLimit[side] && bench[side].length) {
          const tiredAtt = pickFatiguedCandidate(side, ['LW', 'RW', 'CAM', 'ST', 'LM', 'RM']);
          const freshDef = pickBestFitBenchPlayer(side, ['CDM', 'CB', 'CM'], { requireDirectOrCompat: true });
          if (tiredAtt && freshDef.player) {
            executeTargetedSub(side, checkpointMin, tiredAtt, freshDef.player);
            st.tacticalSubCount++;
          }
        }

        const formPart = nextForm !== prevForm ? `${prevForm} → ${nextForm}` : nextForm;
        emitTacticalEvent(
          side,
          checkpointMin,
          `${shift.mentalityLabel}: ${formPart}`,
          `Protecting ${ownGoals}-${oppGoals} lead`,
          st.inForm
        );
        continue;
      }

      // 4. Routine fresh-legs rotation at standard tactical windows (60', 75', 105')
      if (
        (checkpointMin === 60 || checkpointMin === 75 || checkpointMin === 105) &&
        subsUsed[side] < Math.max(1, subLimit[side] - (checkpointMin < 75 ? 2 : 1))
      ) {
        completeNaturalSub(side, checkpointMin);
      }
    }
  };

  // ---------------- Regular time (90') ----------------
  const regWindows: Array<[number, number]> = [
    [1, 45],
    [46, 60],
    [61, 65],
    [66, 70],
    [71, 75],
    [76, 82],
    [83, 90],
  ];
  for (const [wStart, wEnd] of regWindows) {
    processWindow(wStart, wEnd, false);
  }
  let matchEnd = MATCH_MINUTES;

  // ---------------- Extra Time (Knockouts level after 90') ----------------
  let wentExtraTime = false;
  const allowExtraTime = matchOpts?.allowExtraTime ?? true;
  if (isKnockout && allowExtraTime && homeGoals === awayGoals && hXi.length && aXi.length) {
    wentExtraTime = true;
    matchEnd = EXTRA_TIME_MINUTES;
    matchEndLimitRef.current = EXTRA_TIME_MINUTES;
    if (matchOpts?.extraSubInET ?? true) {
      subLimit.H += 1;
      subLimit.A += 1;
    }
    for (const [wStart, wEnd] of [
      [91, 105],
      [106, 120],
    ] as Array<[number, number]>) {
      processWindow(wStart, wEnd, true);
    }
  }

  const hPoss = possMinutesTotal > 0 ? clampFloat(possWeightedSum / possMinutesTotal, 28, 72) : 50;
  homeCorners = Math.max(1, homeCorners);
  awayCorners = Math.max(1, awayCorners);

  for (const side of ['H', 'A'] as const) {
    const arr = onFieldArr[side];
    for (let i = 0; i < arr.length; i++) {
      const pname = arr[i].name;
      track[pname].minutes += Math.max(0, matchEnd - (onSince[pname] ?? 0));
    }
  }

  for (const side of ['H', 'A'] as const) {
    const activeOutfield = onFieldArr[side].filter((p) => p.position !== 'GK');
    if (activeOutfield.length) {
      const kpWeights = activeOutfield.map(
        (p) =>
          ((p.attributes?.Vision ?? 60) * 1.3 +
            (p.attributes?.Passing ?? 60) * 1.1 +
            (p.attributes?.Technique ?? 60) * 0.7) **
          2
      );
      const count = rng.randint(2, 5);
      for (let i = 0; i < count; i++) {
        const creator = rng.weightedChoice(activeOutfield, kpWeights);
        track[creator.name].key_passes += 1;
      }
    }
  }

  for (const [pname, entry] of Object.entries(track)) {
    entry.team_conceded = playerSide[pname] === 'H' ? awayGoals : homeGoals;
  }

  // Cameo appearances (< 15') are not rated so they don't dilute averages with free 6.0s
  const validRatings: Record<string, number> = {};
  let motm: string | null = null;
  let bestRating = -Infinity;
  for (const [pname, entry] of Object.entries(track)) {
    if (entry.minutes < 15) continue;
    const r = calculateRating(
      entry,
      entry.player.position || 'CM',
      entry.player.attributes || {},
      entry.team_conceded ?? 0,
      entry.minutes,
      rng
    );
    validRatings[pname] = r;
    if (r > bestRating) {
      bestRating = r;
      motm = pname;
    }
  }

  const isInternationalMatch =
    bucket === 'world_cup' || bucket === 'nations_league' || bucket === 'allover_league';

  for (const [pname, entry] of Object.entries(track)) {
    if (entry.minutes > 0) {
      const p = entry.player;
      const minutesPlayed = entry.minutes;
      const stamina = p.attributes?.Stamina ?? 65;
      const fatigueLost = (minutesPlayed / 90) * (100 - stamina * 0.45) * (isFriendly ? 0.78 : 1.0);
      p.condition = clamp((p.condition ?? 100) - fatigueLost, 20, 100);
      const isStarter = entry.started;
      const sharpnessGain = isStarter ? 5 : 3;
      p.sharpness = clamp((p.sharpness ?? 75) + sharpnessGain, 40, 100);
      currentMatchweekPlayedPlayers.add(p);
    }
    // Friendlies build fitness/sharpness & produce box scores, but never count in Golden Boot, Ballon d'Or, or career stats
    if (isFriendly || entry.minutes <= 0) continue;
    const p = entry.player;
    const cleanSheet =
      ['GK', 'CB', 'LB', 'RB', 'CDM'].includes(p.position) &&
      entry.team_conceded === 0 &&
      entry.minutes >= 60;
    const rating = validRatings[pname];

    if (isInternationalMatch) {
      const si = (p.seasonInternationalStats = p.seasonInternationalStats || blankSeasonInternationalStats());
      si.apps += 1;
      si.minutes += entry.minutes;
      if (entry.started) si.starts += 1;
      else si.sub_apps += 1;
      si.goals += entry.goals;
      si.assists += entry.assists;
      si.shots += entry.shots;
      si.key_passes += entry.key_passes;
      si.yellow_cards += entry.yellow;
      si.red_cards += entry.red;
      si.xg = Math.round(((si.xg || 0) + entry.xg) * 1000) / 1000;
      if (p.position === 'GK') {
        si.saves += entry.saves;
        si.goals_conceded += entry.conceded;
      }
      if (cleanSheet) si.clean_sheets += 1;
      if (rating !== undefined) {
        si.rating_sum += rating;
        si.rating_count += 1;
        p.recent_ratings = [...(p.recent_ratings || []), rating].slice(-10);
      }
      if (pname === motm) si.motm += 1;

      const sb = (si[bucket] = si[bucket] || blankCompetitionStats());
      sb.apps += 1;
      sb.starts = (sb.starts || 0) + (entry.started ? 1 : 0);
      sb.sub_apps = (sb.sub_apps || 0) + (entry.started ? 0 : 1);
      sb.goals += entry.goals;
      sb.assists += entry.assists;
      sb.minutes += entry.minutes;
      sb.shots = (sb.shots || 0) + entry.shots;
      sb.key_passes = (sb.key_passes || 0) + entry.key_passes;
      sb.yellow_cards = (sb.yellow_cards || 0) + entry.yellow;
      sb.red_cards = (sb.red_cards || 0) + entry.red;
      sb.xg = Math.round(((sb.xg || 0) + entry.xg) * 1000) / 1000;
      if (p.position === 'GK') {
        sb.saves = (sb.saves || 0) + entry.saves;
        sb.goals_conceded = (sb.goals_conceded || 0) + entry.conceded;
      }
      if (cleanSheet) sb.clean_sheets = (sb.clean_sheets || 0) + 1;
      if (rating !== undefined) {
        sb.rating_sum = (sb.rating_sum || 0) + rating;
        sb.rating_count = (sb.rating_count || 0) + 1;
      }
      if (pname === motm) sb.motm += 1;

      const ci = (p.internationalStats = p.internationalStats || blankCareerInternationalStats());
      ci.caps += 1;
      if (entry.started) ci.starts += 1;
      else ci.sub_apps += 1;
      ci.minutes += entry.minutes;
      ci.goals += entry.goals;
      ci.assists += entry.assists;
      ci.shots += entry.shots;
      ci.key_passes += entry.key_passes;
      ci.yellow_cards += entry.yellow;
      ci.red_cards += entry.red;
      ci.xg = Math.round(((ci.xg || 0) + entry.xg) * 1000) / 1000;
      ci.goal_types = ci.goal_types || {};
      for (const [gt, cnt] of Object.entries(entry.goal_types || {}) as Array<[GoalType, number]>) {
        if (cnt > 0) ci.goal_types[gt] = (ci.goal_types[gt] || 0) + cnt;
      }
      ci.shot_types = ci.shot_types || {};
      mergeShotTypeMaps(ci.shot_types, entry.shot_types || {});
      if (p.position === 'GK') {
        ci.saves += entry.saves;
        ci.goals_conceded += entry.conceded;
      }
      if (cleanSheet) ci.clean_sheets += 1;
      if (rating !== undefined) {
        ci.rating_sum += rating;
        ci.rating_count += 1;
      }
      if (pname === motm) ci.motm += 1;
      if (bucket === 'world_cup') {
        ci.world_cup_apps += 1;
        ci.world_cup_goals += entry.goals;
      }
      continue;
    }

    const s = (p.season_stats = p.season_stats || blankSeasonStats());
    s.apps += 1;
    s.minutes += entry.minutes;
    if (entry.started) s.starts += 1;
    else s.sub_apps += 1;
    s.goals += entry.goals;
    s.assists += entry.assists;
    s.shots += entry.shots;
    s.key_passes += entry.key_passes;
    s.yellow_cards += entry.yellow;
    s.red_cards += entry.red;
    s.xg = Math.round(((s.xg || 0) + entry.xg) * 1000) / 1000;
    s.goal_types = s.goal_types || {};
    for (const [gt, cnt] of Object.entries(entry.goal_types) as Array<[GoalType, number]>) {
      if (cnt > 0) s.goal_types[gt] = (s.goal_types[gt] || 0) + cnt;
    }
    s.shot_types = s.shot_types || {};
    mergeShotTypeMaps(s.shot_types, entry.shot_types);
    if (p.position === 'GK') {
      s.saves += entry.saves;
      s.goals_conceded += entry.conceded;
    }
    if (cleanSheet) s.clean_sheets += 1;
    if (rating !== undefined) {
      s.rating_sum += rating;
      s.rating_count += 1;
      p.recent_ratings = [...(p.recent_ratings || []), rating].slice(-10);
    }
    if (pname === motm) s.motm += 1;

    const comp = (s[bucket] = s[bucket] || blankCompetitionStats());
    comp.apps += 1;
    comp.starts = (comp.starts || 0) + (entry.started ? 1 : 0);
    comp.sub_apps = (comp.sub_apps || 0) + (entry.started ? 0 : 1);
    comp.goals += entry.goals;
    comp.assists += entry.assists;
    comp.minutes += entry.minutes;
    comp.shots = (comp.shots || 0) + entry.shots;
    comp.key_passes = (comp.key_passes || 0) + entry.key_passes;
    comp.yellow_cards = (comp.yellow_cards || 0) + entry.yellow;
    comp.red_cards = (comp.red_cards || 0) + entry.red;
    comp.xg = Math.round(((comp.xg || 0) + entry.xg) * 1000) / 1000;
    if (p.position === 'GK') {
      comp.saves = (comp.saves || 0) + entry.saves;
      comp.goals_conceded = (comp.goals_conceded || 0) + entry.conceded;
    }
    if (cleanSheet) comp.clean_sheets = (comp.clean_sheets || 0) + 1;
    if (rating !== undefined) {
      comp.rating_sum = (comp.rating_sum || 0) + rating;
      comp.rating_count = (comp.rating_count || 0) + 1;
    }
    if (pname === motm) comp.motm += 1;

    if (bucket === 'champions') {
      p.career_stats = p.career_stats || blankCareerStats();
      p.career_stats.champions_cup_apps = (p.career_stats.champions_cup_apps || 0) + 1;
    } else if (bucket === 'second_champions') {
      p.career_stats = p.career_stats || blankCareerStats();
      p.career_stats.second_champions_cup_apps = (p.career_stats.second_champions_cup_apps || 0) + 1;
    }

    // Track match positional usage (exact -> wing-pair -> adjacent natural -> compat) and per-slot counts
    if (entry.assignedSlot) {
      p.position_apps = p.position_apps || {
        native: 0,
        backup: 0,
        club_trained: 0,
        compat: 0,
        season_native: 0,
        season_backup: 0,
        season_club_trained: 0,
        season_compat: 0,
        by_slot: {},
      };
      p.position_apps.by_slot = p.position_apps.by_slot || {};
      p.position_apps.by_slot[entry.assignedSlot] = (p.position_apps.by_slot[entry.assignedSlot] || 0) + 1;

      const slotCompatList = POSITION_COMPAT[entry.assignedSlot] || [entry.assignedSlot];
      if (isNaturalWingEquivalent(p.position, entry.assignedSlot)) {
        p.position_apps.native = (p.position_apps.native || 0) + 1;
        p.position_apps.season_native = (p.position_apps.season_native || 0) + 1;
      } else if (p.backup_position && isNaturalWingEquivalent(p.backup_position, entry.assignedSlot)) {
        p.position_apps.backup = (p.position_apps.backup || 0) + 1;
        p.position_apps.season_backup = (p.position_apps.season_backup || 0) + 1;
      } else if (p.club_trained_position && isNaturalWingEquivalent(p.club_trained_position, entry.assignedSlot)) {
        p.position_apps.club_trained = (p.position_apps.club_trained || 0) + 1;
        p.position_apps.season_club_trained = (p.position_apps.season_club_trained || 0) + 1;
      } else if (isAdjacentRoleEquivalent(p.position, entry.assignedSlot)) {
        p.position_apps.native = (p.position_apps.native || 0) + 1;
        p.position_apps.season_native = (p.position_apps.season_native || 0) + 1;
      } else if (p.backup_position && isAdjacentRoleEquivalent(p.backup_position, entry.assignedSlot)) {
        p.position_apps.backup = (p.position_apps.backup || 0) + 1;
        p.position_apps.season_backup = (p.position_apps.season_backup || 0) + 1;
      } else if (p.club_trained_position && isAdjacentRoleEquivalent(p.club_trained_position, entry.assignedSlot)) {
        p.position_apps.club_trained = (p.position_apps.club_trained || 0) + 1;
        p.position_apps.season_club_trained = (p.position_apps.season_club_trained || 0) + 1;
      } else if (
        slotCompatList.includes(p.position) ||
        (p.backup_position && slotCompatList.includes(p.backup_position)) ||
        (p.club_trained_position && slotCompatList.includes(p.club_trained_position))
      ) {
        p.position_apps.compat = (p.position_apps.compat || 0) + 1;
        p.position_apps.season_compat = (p.position_apps.season_compat || 0) + 1;
      }
    }
  }

  rawEvents.sort((a, b) => a.minute - b.minute);
  const compactEvents: MatchEventTuple[] = rawEvents.map((e) => {
    if (e.type === 'G') {
      return [
        e.minute,
        'G',
        e.team,
        e.scorer as string,
        (e.assist as string | null) ?? null,
        (e.goalType as GoalType) || 'Open Play',
      ];
    }
    if (e.type === 'Y' || e.type === 'R') return [e.minute, e.type, e.team, e.player as string, null];
    if (e.type === 'S') return [e.minute, 'S', e.team, e.out as string, e.in as string];
    if (e.type === 'T') {
      return [
        e.minute,
        'T',
        e.team,
        e.headline as string,
        (e.reason as string | null) ?? null,
        (e.formation as string | undefined) || undefined,
      ];
    }
    if (e.careerEnding) {
      return [
        e.minute,
        'I',
        e.team,
        e.player as string,
        e.weeks as number,
        true,
        (e.diagnosis as string | undefined) || undefined,
      ];
    }
    return [e.minute, 'I', e.team, e.player as string, e.weeks as number];
  });

  const homeCapPlayer = hInfo.captain_id ? hInfo.players?.find((pl) => pl.id === hInfo.captain_id) : undefined;
  const awayCapPlayer = aInfo.captain_id ? aInfo.players?.find((pl) => pl.id === aInfo.captain_id) : undefined;
  const result: MatchResult = {
    h: homeName,
    a: awayName,
    sc: `${homeGoals}-${awayGoals}`,
    hg: homeGoals,
    ag: awayGoals,
    pos: [Math.round(hPoss), Math.round(100 - hPoss)],
    shots: [homeShotsTaken, awayShotsTaken],
    sot: [homeOnTarget, awayOnTarget],
    xg: [Math.round(homeXgTotal * 100) / 100, Math.round(awayXgTotal * 100) / 100],
    corners: [homeCorners, awayCorners],
    fouls: [homeFouls, awayFouls],
    offsides: [homeOffsides, awayOffsides],
    bigChances: [homeBigChances, awayBigChances],
    goalTypes: matchGoalTypes,
    shotTypes: matchShotTypes,
    ev: compactEvents,
    motm,
    ratings: validRatings,
    ...(homeCapPlayer ? { homeCaptain: homeCapPlayer.name } : {}),
    ...(awayCapPlayer ? { awayCaptain: awayCapPlayer.name } : {}),
    ...(matchOpts?.week !== undefined ? { week: matchOpts.week } : {}),
    ...(matchOpts?.season !== undefined ? { season: matchOpts.season } : {}),
    ...(matchOpts?.competitionLabel || matchLabel
      ? { competition: matchOpts?.competitionLabel || matchLabel }
      : {}),
    ...(matchIconicGoals.length ? { iconicGoals: matchIconicGoals } : {}),
    ...(rivalry.isDerby
      ? {
          isDerby: true,
          rivalryLabel: rivalry.label,
          rivalryIntensity: rivalry.intensity,
        }
      : {}),
    ...(isFriendly ? { isFriendly: true } : {}),
    ...(matchOpts?.isKeyFriendly ? { isKeyFriendly: true } : {}),
    ...(matchOpts?.friendlyLabel ? { friendlyLabel: matchOpts.friendlyLabel } : {}),
  };
  if (wentExtraTime) result.et = true;

  const hLeadEnd = getCachedLeadership('H');
  const aLeadEnd = getCachedLeadership('A');

  let decidedOnPens = false;
  if (isKnockout) {
    if (homeGoals === awayGoals) {
      if (matchOpts?.allowPenalties !== false) {
        const hKeeper = currentGk('H') || hXi.find((p) => p.position === 'GK') || hXi[0] || null;
        const aKeeper = currentGk('A') || aXi.find((p) => p.position === 'GK') || aXi[0] || null;
        let hPens = 0;
        let aPens = 0;
        if (hKeeper && aKeeper) {
          [hPens, aPens] = penaltyShootout(
            onFieldArr.H,
            onFieldArr.A,
            hKeeper,
            aKeeper,
            rng,
            hLeadEnd.penaltyBonus,
            aLeadEnd.penaltyBonus
          );
        } else {
          [hPens, aPens] = rng.random() < 0.5 ? [1, 0] : [0, 1];
        }
        result.pens = { H: hPens, A: aPens };
        result.winner = hPens > aPens ? homeName : awayName;
        decidedOnPens = true;
      } else {
        result.winner = homeXgTotal >= awayXgTotal ? homeName : awayName;
      }
    } else {
      result.winner = homeGoals > awayGoals ? homeName : awayName;
    }
  }

  const moraleScale = isFriendly ? 0.35 : 1.0;
  const derbyMoraleMult = (rivalry.isDerby ? 1.45 : 1.0) * moraleScale;
  const hLossShield = hLeadEnd.composureBonus > 0 ? Math.min(0.45, hLeadEnd.composureBonus * 0.3) : 0;
  const aLossShield = aLeadEnd.composureBonus > 0 ? Math.min(0.45, aLeadEnd.composureBonus * 0.3) : 0;

  if (decidedOnPens) {
    const winnerSide = result.winner === homeName ? 'H' : 'A';
    const loserShield = winnerSide === 'H' ? aLossShield : hLossShield;
    adjustMorale(winnerSide === 'H' ? hInfo : aInfo, +1.0 * derbyMoraleMult);
    adjustMorale(winnerSide === 'H' ? aInfo : hInfo, Math.min(-0.3, (-0.8 + loserShield) * derbyMoraleMult));
  } else if (homeGoals > awayGoals) {
    const boost = homeGoals - awayGoals >= 3 ? 0.35 : 0.0;
    adjustMorale(hInfo, (+1.1 + boost) * derbyMoraleMult);
    adjustMorale(aInfo, Math.min(-0.4 * moraleScale, (-0.9 - boost + aLossShield) * derbyMoraleMult));
  } else if (awayGoals > homeGoals) {
    const boost = awayGoals - homeGoals >= 3 ? 0.35 : 0.0;
    adjustMorale(aInfo, (+1.2 + boost) * derbyMoraleMult);
    adjustMorale(hInfo, Math.min(-0.4 * moraleScale, (-0.9 - boost + hLossShield) * derbyMoraleMult));
  } else {
    adjustMorale(hInfo, +0.1 * moraleScale);
    adjustMorale(aInfo, +0.1 * moraleScale);
  }

  if (isClubMatch && !isFriendly && rivalry.isDerby) {
    recordDerbyMatchResult(
      hInfo,
      aInfo,
      homeName,
      awayName,
      homeGoals,
      awayGoals,
      result.winner,
      matchOpts?.season || 0,
      rivalry,
      {
        competition: matchLabel || bucket,
        pens: result.pens,
        motm,
      }
    );
  }

  return result;
}

export function recoverInjuries(clubs: Record<string, Club>, teamNames?: string[], rng?: RNG) {
  const selected = teamNames ? teamNames.map((t) => clubs[t]).filter(Boolean) : Object.values(clubs);
  for (const club of selected) {
    const med = getClubMedicalProfile(club);
    for (const p of club.players || []) {
      p.season_stats = p.season_stats || blankSeasonStats();
      if ((p.season_stats.injured_weeks || 0) > 0) {
        p.season_stats.injured_weeks = Math.max(0, p.season_stats.injured_weeks - 1);
        if (p.season_stats.injured_weeks > 0 && rng && rng.random() < med.extraRecoveryChance) {
          p.season_stats.injured_weeks = Math.max(0, p.season_stats.injured_weeks - 1);
        }
      }
    }
  }
}

export function generateFixtures(clubNames: string[], rng: RNG): Array<Array<[string, string]>> {
  const list = [...clubNames];
  if (list.length < 2) return [];
  if (list.length % 2 === 1) list.push('__BYE__');
  const n = list.length;
  let teams = [...list];
  const fixtures: Array<Array<[string, string]>> = [];
  for (let r = 0; r < n - 1; r++) {
    const week: Array<[string, string]> = [];
    for (let i = 0; i < Math.floor(n / 2); i++) {
      let home = teams[i];
      let away = teams[n - 1 - i];
      if (home === '__BYE__' || away === '__BYE__') continue;
      if (rng.random() < 0.5) [home, away] = [away, home];
      week.push([home, away]);
    }
    if (week.length) fixtures.push(week);
    teams = [teams[0], teams[teams.length - 1], ...teams.slice(1, -1)];
  }
  const mirrored = fixtures.map((week) => week.map(([h, a]) => [a, h] as [string, string]));
  return [...fixtures, ...mirrored];
}

export function roundRobinGroup(teams: string[]): Array<Array<[string, string]>> {
  const list = [...teams];
  if (list.length < 2) return [];
  if (list.length % 2 === 1) list.push('__BYE__');
  const n = list.length;
  let rotation = [...list];
  const weeks: Array<Array<[string, string]>> = [];
  for (let r = 0; r < n - 1; r++) {
    const week: Array<[string, string]> = [];
    for (let i = 0; i < Math.floor(n / 2); i++) {
      const a = rotation[i];
      const b = rotation[n - 1 - i];
      if (a !== '__BYE__' && b !== '__BYE__') week.push([a, b]);
    }
    if (week.length) weeks.push(week);
    rotation = [rotation[0], rotation[rotation.length - 1], ...rotation.slice(1, -1)];
  }
  return weeks;
}

export function extractHattricks(
  match: MatchResult,
  competitionName: string,
  leagueCode: string | null,
  week?: number,
  year?: number
) {
  const scorerGoals: Record<string, number[]> = {};
  const scorerSide: Record<string, 'H' | 'A'> = {};
  for (const ev of match.ev || []) {
    if (ev[1] === 'G') {
      const scorer = ev[3];
      const side = ev[2];
      if (!scorerGoals[scorer]) {
        scorerGoals[scorer] = [];
        scorerSide[scorer] = side;
      }
      scorerGoals[scorer].push(ev[0]);
    }
  }
  const out = [];
  for (const [scorer, minutes] of Object.entries(scorerGoals)) {
    if (minutes.length >= 3) {
      const side = scorerSide[scorer];
      out.push({
        player: scorer,
        club: side === 'H' ? match.h : match.a,
        opponent: side === 'H' ? match.a : match.h,
        score: match.sc,
        goals: minutes.length,
        minutes: [...minutes].sort((a, b) => a - b),
        competition: competitionName,
        league: leagueCode,
        motm: match.motm,
        ...(week !== undefined ? { week } : match.week !== undefined ? { week: match.week } : {}),
        ...(year !== undefined ? { year } : match.season !== undefined ? { year: match.season } : {}),
      });
    }
  }
  return out;
}

export function isStandardChampionsCup(cup?: CustomCupTemplate): boolean {
  if (!cup) return true;
  return (
    cup.frequency === 'ANNUAL' &&
    cup.qualificationType === 'TOP_N_PER_LEAGUE' &&
    (cup.topNPerLeague ?? 2) === 2 &&
    cup.formatType === 'GROUP_STAGE_THEN_KNOCKOUT' &&
    (cup.groupCount ?? 4) === 4 &&
    cup.knockoutLegs === 'SINGLE_LEG'
  );
}

export function isStandardCwc(cup?: CustomCupTemplate): boolean {
  if (!cup) return true;
  return (
    cup.frequency === 'QUADRENNIAL' &&
    cup.qualificationType === 'ALL_CLUBS' &&
    cup.formatType === 'GROUP_STAGE_THEN_KNOCKOUT' &&
    cup.knockoutLegs === 'SINGLE_LEG'
  );
}

export const currentMatchweekPlayedPlayers = new Set<Player>();

export function processMatchweekRecoveryAndDecay(
  db: Record<string, LeagueEntry>,
  playedSet: Set<Player>,
  isPreSeason = false
) {
  for (const lg of Object.values(db)) {
    for (const club of Object.values(lg.clubs)) {
      for (const p of club.players || []) {
        if (!playedSet.has(p)) {
          p.condition = clamp((p.condition ?? 100) + 25, 20, 100);
          if (!isPreSeason) {
            p.sharpness = clamp((p.sharpness ?? 75) - 3, 40, 100);
          }
        }
      }
    }
  }
  playedSet.clear();
}


export function simulateSeason(
  prevStateInput: StateFile,
  targetSeason?: number,
  seed?: number | null,
  onProgress?: SimProgressCallback
): SimResult {
  const activeSeed =
    seed !== undefined && seed !== null && Number.isFinite(seed)
      ? Math.floor(seed)
      : Math.floor(Math.random() * 2147483647) + 1;
  const rng = new RNG(activeSeed);
  const { state } = migrateState(prevStateInput, activeSeed);

  // Re-register any custom formations / styles inside worker or host scope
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

  const season = targetSeason ?? state.meta.year + 1;
  const techBaseYear = state.meta.tech_base_year ?? DEFAULT_TECH_BASE_YEAR;
  state.meta.tech_base_year = techBaseYear;
  const isCupYear = season % 4 === 0;
  const isWorldCupYear = season % 4 === 2;
  const db = state.players;
  const allTimeRecords = state.records;
  const history = state.history;
  const retiredPlayers = state.retired_players;
  const freeAgents: Player[] = (state.free_agents = state.free_agents || []);
  const clubHistories = state.club_histories;

  currentMatchweekPlayedPlayers.clear();

  ensureNationsInitialized(state, season, rng);
  ensureUniverseManagers(state, season, rng);
  seedClubHistoricRivalries(db);
  ensureUniverseLeadership(db);
  resetSeasonInternationalStatsForNewSeason(state);
  resolveEndOfSeasonLoans(db, season - 1, rng);
  progressAndRetireReserves(state, season, rng);

  const preSeasonInDebt = new Map<Club, boolean>();
  // Off-season morale regression halfway back to 75.0 & season finance ledger reset
  for (const [lgCode, lg] of Object.entries(db)) {
    for (const club of Object.values(lg.clubs)) {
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
      preSeasonInDebt.set(club, fin.balance < 0);
      fin.league_wealth_tier = getLeagueWealthTier(lgCode, lg);
      fin.season_revenue = emptySeasonRevenue();
      fin.season_expenses = emptySeasonExpenses();
      fin.weekly_wage_bill = calculateSquadWageBill(club.players || [], fin.league_wealth_tier);
    }
  }

  onProgress?.('Player Progression & Youth Intake', 8);

  const usedNames = new Set<string>();
  for (const rp of retiredPlayers) if (rp.name) usedNames.add(rp.name);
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

  const retiredList: YearbookDigest['retiredThisYear'] = [];
  let totalNewgens = 0;

  for (const [lgCode, lg] of Object.entries(db)) {
    const wealthTier = getLeagueWealthTier(lgCode, lg);
    const isTier2 = isTier2League(lgCode, lg);
    for (const [cname, club] of Object.entries(lg.clubs)) {
      const prevSeasonByPlayer = new Map<Player, { stats: SeasonStats; ovr: number }>();

      // Roll up previous simulated season stats into career_stats before blanking for new season
      for (const p of club.players) {
        const s = p.season_stats || blankSeasonStats();
        prevSeasonByPlayer.set(p, { stats: s, ovr: p.overall });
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
        p.previous_season_overall = prevSeasonByPlayer.get(p)?.ovr ?? p.overall;
        p.condition = 100;
        p.sharpness = 75;
      }

      const survivors: Player[] = [];
      for (const p of club.players) {
        const prevInfo = prevSeasonByPlayer.get(p);
        // Players retiring via career-ending injury preserve their age/OVR at injury unless naturally progressing
        if (!p.career_ending_injury) {
          progressPlayer(p, rng, season, cname, club, wealthTier, isTier2, prevInfo?.stats, techBaseYear);
        }
        const verdict = evaluateRetirement(p, rng, prevInfo?.stats, prevInfo?.ovr);
        if (verdict.retire) {
          const peakOvr = p.peak_overall ?? p.overall;
          retiredList.push({
            name: p.name,
            age: p.age,
            club: cname,
            league: lgCode,
            overall: p.overall,
            peak_overall: peakOvr,
            position: p.position,
            career_apps: p.career_stats.apps,
            career_goals: p.career_stats.goals,
            career_assists: p.career_stats.assists,
            career_seasons: p.career_stats.seasons,
            career_motm: p.career_stats.motm,
            career_champions_cup_wins: p.career_stats.champions_cup_wins || 0,
            career_ballon_dor_wins: p.career_stats.ballon_dor_wins || 0,
            career_xg: p.career_stats.xg || 0.0,
            retirement_reason: verdict.reason,
            retirement_detail: verdict.detail,
          });
          retiredPlayers.push({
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
            career_stats: p.career_stats,
            retired_year: season,
            retirement_reason: verdict.reason,
            retirement_detail: verdict.detail,
            internationalRetired: p.internationalRetired,
            internationalRetiredYear: p.internationalRetiredYear,
            internationalStats: p.internationalStats,
          });
        } else {
          survivors.push(p);
        }
      }
      club.players = survivors;
      if (club.finances) club.finances.weekly_wage_bill = calculateSquadWageBill(club.players, wealthTier);
    }
  }

  ageAndCleanFreeAgents(freeAgents, retiredPlayers, season, rng);
  const internationalRetirements = processInternationalRetirements(state, season, rng);

  let activeGenerationalCount = 0;
  const newgenClubOrder: Array<{ lgCode: string; cname: string; club: Club }> = [];
  for (const [lgCode, lg] of Object.entries(db)) {
    for (const [cname, club] of Object.entries(lg.clubs)) {
      for (const p of club.players) {
        if (p.squad_role === 'Generational') activeGenerationalCount++;
      }
      newgenClubOrder.push({ lgCode, cname, club });
    }
  }
  rng.shuffle(newgenClubOrder);

  for (const { lgCode, cname, club } of newgenClubOrder) {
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
    const veteranPos = current
      .filter((p) => p.age >= 29 && p.position !== 'GK')
      .map((p) => p.position);
    if (!needed.length) needed = veteranPos.length ? veteranPos : ['CM', 'ST', 'CB'];
    const forced: string[] = Array.from({ length: Math.max(0, 2 - (posCount.GK || 0)) }, () => 'GK');
    const isTier2Club = isTier2League(lgCode, db[lgCode]);

    // Every club promotes 2 academy graduates each season (3 for Academy Pipeline / Strong Academy clubs)
    const effAcademy = getEffectiveFacilityLevel(club, 'academy', season, techBaseYear);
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
        season,
        rng,
        lgCode,
        cname,
        allowGenerational,
        isTier2Club,
        db[lgCode],
        club,
        techBaseYear
      );
      if (ng.squad_role === 'Generational') {
        activeGenerationalCount++;
      }
      current.push(ng);
      const idx = needed.indexOf(ng.position);
      if (idx !== -1) needed.splice(idx, 1);
      if (!needed.length) needed = veteranPos.length ? veteranPos : ['CM', 'ST', 'CB', 'GK'];
    }
    if (club.finances) club.finances.weekly_wage_bill = calculateSquadWageBill(club.players, club.finances.league_wealth_tier);
  }

  // Re-sync club captains & U21 mentorships after retirements & youth intake, and build blueprints
  ensureUniverseLeadership(db);
  buildAllClubBlueprints(state, season, undefined, techBaseYear);
  ensureFreeAgentPool(db, freeAgents, season, rng, 150, retiredPlayers);

  onProgress?.('Summer Transfer Window', 16);
  const rejectedTransfers: RejectedTransferRecord[] = [];
  const seasonLoans: LoanAgreementRecord[] = [];
  const summerTouchedClubs = new Set<Club>();
  const summerPromotedClubNames = new Set<string>();
  const maxLoansInByClub = new Map<string, number>();
  for (const lg of Object.values(db)) {
    for (const [cname, club] of Object.entries(lg.clubs)) {
      const targets = getClubSeasonDealTargets(cname, club, season);
      if (targets.isPromoted) summerPromotedClubNames.add(cname);
      maxLoansInByClub.set(cname, targets.maxLoansInSeason);
    }
  }
  trimOverWageSquadsBeforeWindow(db, freeAgents, season, 'Summer', {
    touchedClubsOut: summerTouchedClubs,
  });
  runTransferWindow(db, season, rng, 'Summer', undefined, rejectedTransfers, summerTouchedClubs, undefined, {
    freeAgents,
    retiredPlayers,
    reserveLoanSlots: true,
  });
  const summerDealsAfterTx = countSeasonClubDeals(db, season, freeAgents, retiredPlayers);
  const summerLoanRemainingArrivals = new Map<string, number>();
  for (const lg of Object.values(db)) {
    for (const [cname, club] of Object.entries(lg.clubs)) {
      const targets = getClubSeasonDealTargets(cname, club, season);
      const curArr = summerDealsAfterTx.get(cname)?.arrivals ?? 0;
      summerLoanRemainingArrivals.set(cname, Math.max(0, targets.summerArrivalsTarget - curArr));
    }
  }
  runLoanMarketWindow(db, season, 'Summer', 6, rng, {
    maxLoans: 340,
    maxPerClubThisCall: 4,
    seasonLoansLog: seasonLoans,
    touchedClubsOut: summerTouchedClubs,
    remainingArrivalsByClub: summerLoanRemainingArrivals,
    maxLoansInByClub,
    promotedClubNames: summerPromotedClubNames,
  });
  finalizeTransferWindowTargets(db, freeAgents, season, 'Summer', rng, {
    retiredPlayers,
    touchedClubsOut: summerTouchedClubs,
  });

  // Any remaining expired free-agent (0 yrs) who was not poached signs a 1-year survival extension at their club
  for (const [lgCode, lg] of Object.entries(db)) {
    const wealthTier = getLeagueWealthTier(lgCode, lg);
    const isTier2Club = isTier2League(lgCode, lg);
    for (const club of Object.values(lg.clubs)) {
      let wageChanged = false;
      const overBudget = Boolean(
        club.finances &&
          (club.finances.weekly_wage_bill > club.finances.wage_budget || (club.finances.consecutive_deficit_years || 0) >= 1)
      );
      for (const p of club.players) {
        if ((p.contract_years_remaining ?? 1) <= 0) {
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
          p.release_clause = calculateReleaseClause(p.market_value, p.squad_role || 'Squad', p.overall, season + p.overall);
          wageChanged = true;
        }
      }
      if (wageChanged) {
        summerTouchedClubs.add(club);
        if (club.finances) {
          club.finances.weekly_wage_bill = calculateSquadWageBill(club.players, wealthTier);
        }
      }
    }
  }

  const preSeasonPredictions = computePreSeasonPredictions(state);
  // Refresh full long-term manager blueprints (touched clubs) and captain/mentor pairings post-transfer window
  ensureUniverseLeadership(db);
  buildAllClubBlueprints(state, season, preSeasonPredictions, techBaseYear, summerTouchedClubs);

  // League Simulation
  onProgress?.('League Season Simulation', 25);

  const leagueData: Record<string, { name: string; weeks: MatchResult[][]; champion: string | null }> = {};
  const standingsSummary: Record<string, { name: string; table: StandingRow[] }> = {};
  const leaguePositions: Record<string, Record<string, number>> = {};
  const notableMatches: YearbookDigest['notableMatches'] = [];
  const allHattricks: ReturnType<typeof extractHattricks> = [];
  const seasonIconicGoals: IconicGoalRecord[] = [];
  const onIconicGoal = (g: IconicGoalRecord) => {
    seasonIconicGoals.push(g);
  };
  const clubTierMap: Record<string, 1 | 2> = {};
  const preSeasonClubMap: Record<string, Club> = {};
  for (const [lgCode, lgInfo] of Object.entries(db)) {
    const t = getLeagueTier(lgCode, lgInfo);
    for (const [cname, cObj] of Object.entries(lgInfo.clubs || {})) {
      clubTierMap[cname] = t;
      preSeasonClubMap[cname] = cObj;
    }
  }

  // Pre-Season Friendlies (Weeks 1..5): match sharpness, gate revenue & full match records; excluded from Golden Boot & Ballon d'Or
  onProgress?.('Pre-Season Friendlies', 18);
  const preSeasonSchedule = generatePreSeasonFriendlies(state, rng);
  const friendliesByWeek: Array<{ week: number; matches: MatchResult[] }> = [];
  for (let week = PRESEASON_START_WEEK; week <= PRESEASON_END_WEEK; week++) {
    for (const lgInfo of Object.values(db)) recoverInjuries(lgInfo.clubs, undefined, rng);
    const weekFixtures = preSeasonSchedule[week] || [];
    const weekFriendlyMatches: MatchResult[] = [];
    for (const fix of weekFixtures) {
      const hClub = preSeasonClubMap[fix.home];
      const aClub = preSeasonClubMap[fix.away];
      if (!hClub || !aClub) continue;
      const fm = simulateMatch(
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
          week,
          competitionLabel: fix.isKeyFriendly
            ? fix.friendlyLabel || 'Key Pre-Season Friendly'
            : 'Pre-Season Friendly',
          stage: `Pre-Season Wk ${week}`,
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
          { isDerby: fm.isDerby, rivalryIntensity: fm.rivalryIntensity }
        );
        const friendlyGate = revenueM * (fix.isKeyFriendly ? 0.45 : 0.25);
        hFin.balance += friendlyGate;
        hFin.season_revenue.matchday_tickets += friendlyGate;
      }
      weekFriendlyMatches.push(fm);
    }
    if (weekFriendlyMatches.length > 0) {
      friendliesByWeek.push({ week, matches: weekFriendlyMatches });
    }
    processMatchweekRecoveryAndDecay(db, currentMatchweekPlayedPlayers, true);
  }
  // Carry pre-season match sharpness into League MW 1 while topping up pre-league fitness
  for (const lgInfo of Object.values(db)) {
    for (const club of Object.values(lgInfo.clubs)) {
      for (const p of club.players || []) {
        p.condition = clamp((p.condition ?? 100) + 15, 20, 100);
      }
    }
  }

  // Schedule & resolve batch club training tasks (positions & traits scaled by facilities)
  autoScheduleClubTrainingTasks(state, season, 1, rng);

  const leagueFixtures: Record<string, Array<Array<[string, string]>>> = {};
  const leagueTables: Record<string, Record<string, Omit<StandingRow, 'pos' | 'club'>>> = {};
  const leagueWeeks: Record<string, MatchResult[][]> = {};
  const leagueBiggestWins: Record<string, { margin: number; home?: string; away?: string; score?: string; match: MatchResult | null }> = {};

  for (const [lgCode, lgInfo] of Object.entries(db)) {
    const clubNames = Object.keys(lgInfo.clubs);
    leagueFixtures[lgCode] = generateFixtures(clubNames, rng);
    leagueTables[lgCode] = {};
    for (const c of clubNames) leagueTables[lgCode][c] = { P: 0, W: 0, D: 0, L: 0, GF: 0, GA: 0, Pts: 0 };
    leagueWeeks[lgCode] = [];
    leagueBiggestWins[lgCode] = { margin: 0, match: null };
  }

  const maxMatchweeks = Math.max(...Object.values(leagueFixtures).map((f) => f.length), 0);
  const batchLeagueMwWeekMap: Record<number, number> = (() => {
    const blocked = new Set<number>([1, 2, 10, 11, 17, 26, 27, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52]);
    const slots: number[] = [];
    for (let w = 3; w <= 37; w++) {
      if (!blocked.has(w)) slots.push(w);
    }
    const extras = [11, 27, 2];
    let ei = 0;
    while (slots.length < maxMatchweeks && ei < extras.length) {
      slots.push(extras[ei++]);
    }
    slots.sort((a, b) => a - b);
    const out: Record<number, number> = {};
    for (let i = 0; i < maxMatchweeks; i++) {
      out[i + 1] = slots[i] ?? Math.min(37, 3 + i);
    }
    return out;
  })();
  const weeksPerMw = 52 / Math.max(1, maxMatchweeks);
  const winterWindowWeek = Math.max(1, Math.floor(maxMatchweeks / 2));
  let winterWindowRan = false;

  // International League Cycle Scheduling (2-Year Cycle: Odd year starts, Even year concludes)
  const startsIntlCycle = season % 2 === 1;
  const concludesIntlCycle = season % 2 === 0 && Boolean(state.international_cycle?.active);
  if (startsIntlCycle) {
    initializeInternationalCycle(state, season, rng);
  }
  const intlBreakWeeks = new Map<number, 1 | 2 | 3>([
    [8, 1],
    [15, 2],
    [22, 3],
  ]);

  for (let mwIdx = 0; mwIdx < maxMatchweeks; mwIdx++) {
    const mwNum = mwIdx + 1;
    if (!winterWindowRan && mwNum === winterWindowWeek + 1) {
      const winterTouched = new Set<Club>();
      evaluateWinterLoanRecalls(db, season, 6, {
        seasonLoansLog: seasonLoans,
        touchedClubsOut: winterTouched,
      });
      runTransferWindow(db, season, rng, 'Winter', undefined, rejectedTransfers, winterTouched, undefined, {
        freeAgents,
        retiredPlayers,
        reserveLoanSlots: true,
      });
      const winterDealsAfterTx = countSeasonClubDeals(db, season, freeAgents, retiredPlayers);
      const winterLoanRemainingArrivals = new Map<string, number>();
      const winterLoanCaps = new Map<string, number>();
      for (const lg of Object.values(db)) {
        for (const [cname, club] of Object.entries(lg.clubs)) {
          const targets = getClubSeasonDealTargets(cname, club, season);
          const d = winterDealsAfterTx.get(cname);
          winterLoanRemainingArrivals.set(cname, Math.max(0, targets.totalArrivalsTarget - (d?.arrivals ?? 0)));
          winterLoanCaps.set(cname, Math.max(0, targets.maxLoansInSeason - (d?.loansIn ?? 0)));
        }
      }
      runLoanMarketWindow(db, season, 'Winter', 22, rng, {
        maxLoans: 150,
        maxPerClubThisCall: 2,
        seasonLoansLog: seasonLoans,
        touchedClubsOut: winterTouched,
        remainingArrivalsByClub: winterLoanRemainingArrivals,
        maxLoansInByClub: winterLoanCaps,
        promotedClubNames: summerPromotedClubNames,
      });
      finalizeTransferWindowTargets(db, freeAgents, season, 'Winter', rng, {
        retiredPlayers,
        touchedClubsOut: winterTouched,
      });
      for (const c of winterTouched) {
        if (c.finances) {
          c.finances.weekly_wage_bill = calculateSquadWageBill(c.players || [], c.finances.league_wealth_tier);
        }
      }
      winterWindowRan = true;
    }

    // Weekly recurring operating costs across all clubs (normalized to 52 weeks across league calendar)
    for (const [lgCode, lgInfo] of Object.entries(db)) {
      const wealthTier = getLeagueWealthTier(lgCode, lgInfo);
      const isTier2 = isTier2League(lgCode, lgInfo);
      for (const club of Object.values(lgInfo.clubs)) {
        const fin = club.finances;
        if (!fin) continue;
        const wageCostM = (fin.weekly_wage_bill * weeksPerMw) / 1000;
        const { stadiumCostM, academyCostM, facilityUpkeepCostM, staffAdminCostM } = computeFacilityUpkeepWeeklyM(
          club,
          wealthTier,
          isTier2,
          weeksPerMw
        );
        fin.season_expenses.player_wages += wageCostM;
        fin.season_expenses.stadium_maintenance += stadiumCostM;
        fin.season_expenses.academy_operations += academyCostM;
        fin.season_expenses.facility_upkeep = (fin.season_expenses.facility_upkeep || 0) + facilityUpkeepCostM;
        fin.season_expenses.staff_and_admin += staffAdminCostM;
        fin.balance -= wageCostM + stadiumCostM + academyCostM + facilityUpkeepCostM + staffAdminCostM;
      }
    }

    for (const lgInfo of Object.values(db)) recoverInjuries(lgInfo.clubs, undefined, rng);

    for (const [lgCode, lgInfo] of Object.entries(db)) {
      const fixtures = leagueFixtures[lgCode];
      if (mwIdx >= fixtures.length) continue;
      const wealthTier = getLeagueWealthTier(lgCode, lgInfo);
      const isTier2 = isTier2League(lgCode, lgInfo);
      const clubs = lgInfo.clubs;
      const table = leagueTables[lgCode];
      const sortedClubsForPos = Object.entries(table)
        .sort((a, b) => b[1].Pts - a[1].Pts || (b[1].GF - b[1].GA) - (a[1].GF - a[1].GA))
        .map(([cn]) => cn);
      const totalLeagueClubs = Math.max(2, sortedClubsForPos.length);
      const mwWeek = batchLeagueMwWeekMap[mwNum] ?? Math.min(37, mwNum + 2);
      const weekMatches: MatchResult[] = [];
      for (const [home, away] of fixtures[mwIdx]) {
        const match = simulateMatch(
          home,
          away,
          clubs[home],
          clubs[away],
          rng,
          false,
          'league',
          `League MW${mwNum}`,
          {
            season,
            week: mwWeek,
            competitionLabel: lgInfo.name,
            stage: `MW ${mwNum}`,
            clubTierMap,
            onIconicGoal,
          }
        );
        allHattricks.push(...extractHattricks(match, `${lgInfo.name} MW${mwNum}`, lgCode, mwWeek, season));

        // Home club earns matchday ticket revenue based on stadium capacity + real demand (derbies boost attendance!)
        const hFin = clubs[home]?.finances;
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
        const biggest = leagueBiggestWins[lgCode];
        if (margin > biggest.margin) {
          leagueBiggestWins[lgCode] = { margin, home, away, score: `${hg}-${ag}`, match };
        }
        weekMatches.push(match);
      }
      leagueWeeks[lgCode].push(weekMatches);
    }

    // Spaced mid-season International Break Matchdays (European Nations League & Allover World League)
    const breakWindow = intlBreakWeeks.get(mwNum);
    if (breakWindow && state.international_cycle?.active) {
      const breakWeek = ([10, 17, 26] as const)[breakWindow - 1] ?? 17;
      runInternationalBreakWindow(state, season, breakWindow, rng, { simulateMatch, onIconicGoal }, breakWeek);
    }

    processMatchweekRecoveryAndDecay(db, currentMatchweekPlayedPlayers);

    if (mwNum % 10 === 0 && maxMatchweeks > 0) {
      onProgress?.(`League Matchweek ${mwNum}/${maxMatchweeks}`, 25 + Math.round((mwNum / maxMatchweeks) * 30));
    }
  }

  // Complete active batch club training tasks & schedule second-half focus
  for (const lgInfo of Object.values(db)) {
    for (const club of Object.values(lgInfo.clubs)) {
      for (const t of club.ongoing_tasks || []) {
        if (t.status === 'ACTIVE') {
          applyCompletedTrainingTask(club, t, season, t.completionWeek || 22);
        }
      }
    }
  }
  autoScheduleClubTrainingTasks(state, season, 21, rng);
  for (const lgInfo of Object.values(db)) {
    for (const club of Object.values(lgInfo.clubs)) {
      for (const t of club.ongoing_tasks || []) {
        if (t.status === 'ACTIVE') {
          applyCompletedTrainingTask(club, t, season, t.completionWeek || 36);
        }
      }
      if (club.ongoing_tasks?.length) {
        club.ongoing_tasks = club.ongoing_tasks.filter((t) => t.status === 'COMPLETED').slice(0, 10);
      }
    }
  }

  for (const [lgCode, lgInfo] of Object.entries(db)) {
    const wealthTier = getLeagueWealthTier(lgCode, lgInfo);
    const isTier2 = isTier2League(lgCode, lgInfo);
    const ranked = Object.entries(leagueTables[lgCode]).sort((a, b) => {
      if (b[1].Pts !== a[1].Pts) return b[1].Pts - a[1].Pts;
      const gdA = a[1].GF - a[1].GA;
      const gdB = b[1].GF - b[1].GA;
      if (gdB !== gdA) return gdB - gdA;
      return b[1].GF - a[1].GF;
    });
    standingsSummary[lgCode] = {
      name: lgInfo.name,
      table: ranked.map(([club, st], idx) => ({ pos: idx + 1, club, ...st })),
    };
    leaguePositions[lgCode] = {};
    const nClubsLg = ranked.length;
    ranked.forEach(([clubName], idx) => {
      const pos = idx + 1;
      leaguePositions[lgCode][clubName] = pos;
      const cObj = lgInfo.clubs[clubName];
      if (cObj?.finances) {
        const rep = cObj.reputation ?? (isTier2 ? 2.4 : 3.5);
        const posPrizeM = (LEAGUE_POS_BASE_PRIZE_MLN[pos - 1] ?? 1.2) * (isTier2 ? 0.34 : 1.0) * wealthTier * 0.78;
        const parachuteBonusM =
          isTier2 && cObj.division_history?.[String(season - 1)]?.tier === 1
            ? Math.round(6.5 * wealthTier * 100) / 100
            : 0;
        const tvM =
          isTier2
            ? (8.5 + Math.max(0, nClubsLg - pos) * 0.55 + Math.max(0, rep - 1.8) * 1.6) * wealthTier * 0.85 +
              parachuteBonusM
            : (13.5 + Math.max(0, nClubsLg - pos) * 1.15 + Math.max(0, rep - 3.0) * 4.2) * wealthTier * 0.72;
        const commM =
          (isTier2
            ? 2.2 + Math.max(0, rep - 1.8) * 2.6 + (pos <= 3 ? 1.0 : 0)
            : 3.2 + Math.max(0, rep - 2.5) * 6.8 + (pos <= 4 ? 2.5 : 0)) *
          wealthTier *
          0.7;
        cObj.finances.season_revenue.prize_money += posPrizeM;
        cObj.finances.season_revenue.tv_broadcast += tvM;
        cObj.finances.season_revenue.commercial_sponsors += commM;
        cObj.finances.balance += posPrizeM + tvM + commM;
      }
    });
    leagueData[lgCode] = {
      name: lgInfo.name,
      weeks: leagueWeeks[lgCode],
      champion: ranked.length ? ranked[0][0] : null,
    };
    if (ranked.length) {
      const champName = ranked[0][0];
      if (isTier2) {
        lgInfo.clubs[champName].trophies.tier2_titles = (lgInfo.clubs[champName].trophies.tier2_titles || 0) + 1;
      } else {
        lgInfo.clubs[champName].trophies.league_titles += 1;
      }
      const bw = leagueBiggestWins[lgCode];
      if (bw.margin >= 4 && bw.home && bw.away && bw.score) {
        notableMatches.push({ league: lgCode, home: bw.home, away: bw.away, score: bw.score, margin: bw.margin });
      }
    }
  }

  // Track club histories
  for (const [lgCode, data] of Object.entries(standingsSummary)) {
    if (!clubHistories[lgCode]) clubHistories[lgCode] = {};
    for (const row of data.table) {
      if (!clubHistories[lgCode][row.club]) clubHistories[lgCode][row.club] = {};
      clubHistories[lgCode][row.club][String(season)] = row.pos;
    }
  }

  const clubLookup: Record<string, Club> = {};
  const clubLeague: Record<string, string> = {};
  for (const [lgCode, lgInfo] of Object.entries(db)) {
    for (const [cname, cinfo] of Object.entries(lgInfo.clubs)) {
      clubLookup[cname] = cinfo;
      clubLeague[cname] = lgCode;
    }
  }

  // ==================================================
  // CHAMPIONS CUP (Built-in 12-team Tier 1 OR Custom Cup override)
  // ==================================================
  onProgress?.('Continental & Custom Cups', 60);

  const t1LeagueCodes = Object.keys(db).filter((lg) => !isTier2League(lg, db[lg]));
  const t1ClubCount = t1LeagueCodes.reduce((s, lg) => s + Object.keys(db[lg]?.clubs || {}).length, 0);

  const cupDefs = state.cups;
  const runBuiltinChampions =
    (!cupDefs || (Boolean(cupDefs.champions_cup) && isStandardChampionsCup(cupDefs.champions_cup))) &&
    t1ClubCount >= 12;

  let championsData: ChampionsData | null = null;
  let championsWinner: string | null = null;
  let championsRunnerUp: string | null = null;
  let championsAwards: ChampionsAwards | null = null;
  const championsHattricks: ReturnType<typeof extractHattricks> = [];
  const championsRuns: Record<string, string> = {};
  const knockoutMatchesForHealth: Array<{ et?: boolean; pens?: { H: number; A: number } | null }> = [];
  const allChMatches: MatchResult[] = [];

  if (runBuiltinChampions) {
    const championsEntries: Array<{ club: string; league: string; pot: number }> = [];
    for (let rank = 1; rank <= 20 && championsEntries.length < 12; rank++) {
      for (const lgCode of t1LeagueCodes) {
        if (championsEntries.length >= 12) break;
        const row = standingsSummary[lgCode]?.table.find((r) => r.pos === rank);
        if (row && !championsEntries.some((e) => e.club === row.club)) {
          championsEntries.push({ club: row.club, league: lgCode, pot: row.pos });
        }
      }
    }

    if (championsEntries.length === 12) {
      const drawChampionsGroups = (entries: typeof championsEntries) => {
        for (let attempt = 0; attempt < 200; attempt++) {
          const groups: Record<string, typeof championsEntries> = { A: [], B: [], C: [], D: [] };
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
      };

      const chGroups = drawChampionsGroups(championsEntries);
      const creditChPrize = (cname: string, amountM: number) => {
        const fin = clubLookup[cname]?.finances;
        if (!fin || amountM <= 0) return;
        fin.balance += amountM;
        fin.season_revenue.prize_money += amountM;
      };
      const creditChGate = (homeName: string, _awayName: string, mult = 1.0) => {
        const hFin = clubLookup[homeName]?.finances;
        if (!hFin) return;
        const lgCode = clubLeague[homeName];
        const gateM = 1.0 * mult * getLeagueWealthTier(lgCode, db[lgCode]);
        hFin.balance += gateM;
        hFin.season_revenue.matchday_tickets += gateM;
      };
      for (const entry of championsEntries) creditChPrize(entry.club, 4.2);

      const championsGroupsStandings: Record<string, StandingRow[]> = {};
      const championsGroupResults: Record<string, MatchResult[]> = {};
      const championsGroupWinners: string[] = [];

      currentMatchweekPlayedPlayers.clear();
      const chGroupMeta: Record<
        string,
        {
          teams: string[];
          table: Record<string, Omit<StandingRow, 'pos' | 'club'>>;
          pairs: Array<[string, string]>;
          matchRecords: MatchResult[];
        }
      > = {};

      for (const letter of ['A', 'B', 'C', 'D']) {
        const teams = chGroups[letter].map((t) => t.club);
        const table: Record<string, Omit<StandingRow, 'pos' | 'club'>> = {};
        for (const t of teams) table[t] = { P: 0, W: 0, D: 0, L: 0, GF: 0, GA: 0, Pts: 0 };
        const pairs: Array<[string, string]> = [
          [teams[0], teams[1]],
          [teams[1], teams[2]],
          [teams[0], teams[2]],
        ];
        rng.shuffle(pairs);
        chGroupMeta[letter] = { teams, table, pairs, matchRecords: [] };
      }

      for (let mdIdx = 0; mdIdx < 3; mdIdx++) {
        const chMdWeek = [12, 14, 16][mdIdx] ?? 16;
        for (const letter of ['A', 'B', 'C', 'D']) {
          const meta = chGroupMeta[letter];
          recoverInjuries(clubLookup, meta.teams);
          let [home, away] = meta.pairs[mdIdx];
          if (rng.random() < 0.5) [home, away] = [away, home];
          const m = simulateMatch(
            home,
            away,
            clubLookup[home],
            clubLookup[away],
            rng,
            false,
            'champions',
            `Champions Cup Group ${letter}`,
            {
              season,
              week: chMdWeek,
              competitionLabel: 'Champions Cup',
              stage: `Group ${letter}`,
              clubTierMap,
              onIconicGoal,
            }
          );
          creditChGate(home, away, 1.0);
          championsHattricks.push(...extractHattricks(m, `Champions Cup Group ${letter}`, null, chMdWeek, season));
          allChMatches.push(m);
          const { hg, ag } = m;
          const table = meta.table;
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
            creditChPrize(home, 1.05);
          } else if (ag > hg) {
            table[away].W += 1;
            table[away].Pts += 3;
            table[home].L += 1;
            creditChPrize(away, 1.05);
          } else {
            table[home].D += 1;
            table[away].D += 1;
            table[home].Pts += 1;
            table[away].Pts += 1;
            creditChPrize(home, 0.38);
            creditChPrize(away, 0.38);
          }
          meta.matchRecords.push(m);
        }
        processMatchweekRecoveryAndDecay(db, currentMatchweekPlayedPlayers);
      }

      for (const letter of ['A', 'B', 'C', 'D']) {
        const meta = chGroupMeta[letter];
        const ranked = Object.entries(meta.table).sort((a, b) => {
          if (b[1].Pts !== a[1].Pts) return b[1].Pts - a[1].Pts;
          const gdA = a[1].GF - a[1].GA;
          const gdB = b[1].GF - b[1].GA;
          if (gdB !== gdA) return gdB - gdA;
          return b[1].GF - a[1].GF;
        });
        championsGroupsStandings[letter] = ranked.map(([c, st], idx) => ({ pos: idx + 1, club: c, ...st }));
        championsGroupResults[letter] = meta.matchRecords;
        championsGroupWinners.push(ranked[0][0]);
      }

      const sfTeams: Array<[string, string]> = [
        [championsGroupWinners[0], championsGroupWinners[1]],
        [championsGroupWinners[2], championsGroupWinners[3]],
      ];
      const championsSemis: MatchResult[] = [];
      const sfWinners: string[] = [];
      sfTeams.forEach(([home, away], idx) => {
        creditChPrize(home, 3.6);
        creditChPrize(away, 3.6);
        recoverInjuries(clubLookup, [home, away]);
        const m = simulateMatch(
          home,
          away,
          clubLookup[home],
          clubLookup[away],
          rng,
          true,
          'champions',
          `Champions Cup SF${idx + 1}`,
          {
            season,
            week: 27,
            competitionLabel: 'Champions Cup',
            stage: `Semi-Final ${idx + 1}`,
            clubTierMap,
            onIconicGoal,
          }
        );
        creditChGate(home, away, 0.9);
        creditChGate(away, home, 0.9);
        championsHattricks.push(...extractHattricks(m, `Champions Cup SF${idx + 1}`, null, 27, season));
        allChMatches.push(m);
        championsSemis.push(m);
        knockoutMatchesForHealth.push(m);
        sfWinners.push(m.winner!);
      });
      processMatchweekRecoveryAndDecay(db, currentMatchweekPlayedPlayers);

      let [sfHome, sfAway] = [sfWinners[0], sfWinners[1]];
      if (rng.random() < 0.5) [sfHome, sfAway] = [sfAway, sfHome];
      recoverInjuries(clubLookup, [sfHome, sfAway]);
      const championsFinal = simulateMatch(
        sfHome,
        sfAway,
        clubLookup[sfHome],
        clubLookup[sfAway],
        rng,
        true,
        'champions',
        'Champions Cup FINAL',
        {
          season,
          week: 39,
          competitionLabel: 'Champions Cup',
          stage: 'Final',
          clubTierMap,
          onIconicGoal,
        }
      );
      creditChGate(sfHome, sfAway, 1.3);
      creditChGate(sfAway, sfHome, 1.3);
      championsHattricks.push(...extractHattricks(championsFinal, 'Champions Cup FINAL', null, 39, season));
      allChMatches.push(championsFinal);
      knockoutMatchesForHealth.push(championsFinal);
      championsWinner = championsFinal.winner!;
      championsRunnerUp = championsWinner === championsFinal.h ? championsFinal.a : championsFinal.h;
      processMatchweekRecoveryAndDecay(db, currentMatchweekPlayedPlayers);

      creditChPrize(championsWinner, 10.5);
      creditChPrize(championsRunnerUp, 6.5);
      clubLookup[championsWinner].trophies.champions_cup_titles += 1;
      clubLookup[championsWinner].trophies.champions_cup_finals += 1;
      clubLookup[championsRunnerUp].trophies.champions_cup_finals += 1;
      for (const p of clubLookup[championsWinner].players) {
        p.career_stats.champions_cup_wins = (p.career_stats.champions_cup_wins || 0) + 1;
      }

      const getChampionsRun = (teamName: string): string | null => {
        if (teamName === championsWinner) return 'WINNER';
        if (teamName === championsRunnerUp) return 'RUNNER-UP';
        for (const m of championsSemis) {
          if (m.h === teamName || m.a === teamName) return 'SEMIFINAL';
        }
        for (const letter of ['A', 'B', 'C', 'D']) {
          if (championsGroupsStandings[letter][0]?.club === teamName) return 'GROUP_WINNER';
        }
        for (const letter of ['A', 'B', 'C', 'D']) {
          if (championsGroupsStandings[letter].some((r) => r.club === teamName)) return 'GROUP';
        }
        return null;
      };

      for (const lg of Object.values(db)) {
        for (const cname of Object.keys(lg.clubs)) {
          const run = getChampionsRun(cname);
          if (run) championsRuns[cname] = run;
        }
      }

      const champActiveHere: Array<{ club: string; league: string; player: Player }> = [];
      for (const [lgCode, lgInfo] of Object.entries(db)) {
        for (const [cname, cinfo] of Object.entries(lgInfo.clubs)) {
          for (const p of cinfo.players) {
            if ((p.season_stats?.champions?.apps || 0) > 0) {
              champActiveHere.push({ club: cname, league: lgCode, player: p });
            }
          }
        }
      }

      if (champActiveHere.length) {
        const gbC = champActiveHere.reduce((best, cur) => {
          const bs = best.player.season_stats.champions;
          const cs = cur.player.season_stats.champions;
          if (cs.goals !== bs.goals) return cs.goals > bs.goals ? cur : best;
          return cs.assists > bs.assists ? cur : best;
        });
        const mvpPool = champActiveHere.filter((e) => e.player.season_stats.champions.apps >= 3);
        const mvp = mvpPool.length
          ? mvpPool.reduce((best, cur) =>
              competitionAvgRating(cur.player, 'champions') > competitionAvgRating(best.player, 'champions')
                ? cur
                : best
            )
          : null;
        const gkPool = champActiveHere.filter((e) => e.player.position === 'GK');
        const ggC = gkPool.length
          ? gkPool.reduce((best, cur) =>
              (cur.player.season_stats.champions.clean_sheets || 0) >
              (best.player.season_stats.champions.clean_sheets || 0)
                ? cur
                : best
            )
          : null;

        championsAwards = {
          golden_boot: { name: gbC.player.name, club: gbC.club, g: gbC.player.season_stats.champions.goals },
          mvp: mvp
            ? { name: mvp.player.name, club: mvp.club, r: competitionAvgRating(mvp.player, 'champions') }
            : null,
          golden_glove: ggC
            ? { name: ggC.player.name, club: ggC.club, cs: ggC.player.season_stats.champions.clean_sheets || 0 }
            : null,
        };
      }

      const mapChKo = (m: MatchResult): ChampionsKnockoutMatch => ({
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
      });

      championsData = {
        groups: championsGroupsStandings,
        group_results: championsGroupResults,
        semis: championsSemis.map(mapChKo),
        final: mapChKo(championsFinal),
        champion: championsWinner,
        runner_up: championsRunnerUp,
      };
    }
  }

  // ==================================================
  // SECOND CHAMPIONS CUP (Built-in 12-team Tier 2 Top 2 per League)
  // ==================================================
  const t2LeagueCodes = Object.keys(db).filter((lg) => isTier2League(lg, db[lg]));
  let secondChampionsData: ChampionsData | null = null;
  let secondChampionsWinner: string | null = null;
  let secondChampionsRunnerUp: string | null = null;
  let secondChampionsAwards: ChampionsAwards | null = null;
  const secondChampionsHattricks: ReturnType<typeof extractHattricks> = [];
  const secondChampionsRuns: Record<string, string> = {};

  if (t2LeagueCodes.length >= 2) {
    const scEntries: Array<{ club: string; league: string; pot: number }> = [];
    for (let rank = 1; rank <= 2 && scEntries.length < 12; rank++) {
      for (const lgCode of t2LeagueCodes) {
        if (scEntries.length >= 12) break;
        const row = standingsSummary[lgCode]?.table.find((r) => r.pos === rank);
        if (row && !scEntries.some((e) => e.club === row.club)) {
          scEntries.push({ club: row.club, league: lgCode, pot: row.pos });
        }
      }
    }

    if (scEntries.length === 12) {
      const drawSecondGroups = (entries: typeof scEntries) => {
        for (let attempt = 0; attempt < 200; attempt++) {
          const groups: Record<string, typeof scEntries> = { A: [], B: [], C: [], D: [] };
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
      };

      const scGroups = drawSecondGroups(scEntries);
      const creditScPrize = (cname: string, amountM: number) => {
        const fin = clubLookup[cname]?.finances;
        if (!fin || amountM <= 0) return;
        fin.balance += amountM;
        fin.season_revenue.prize_money += amountM;
      };
      const creditScGate = (homeName: string, _awayName: string, mult = 1.0) => {
        const hFin = clubLookup[homeName]?.finances;
        if (!hFin) return;
        const lgCode = clubLeague[homeName];
        const gateM = 0.48 * mult * getLeagueWealthTier(lgCode, db[lgCode]);
        hFin.balance += gateM;
        hFin.season_revenue.matchday_tickets += gateM;
      };
      for (const entry of scEntries) creditScPrize(entry.club, 1.4);

      const scGroupsStandings: Record<string, StandingRow[]> = {};
      const scGroupResults: Record<string, MatchResult[]> = {};
      const scGroupWinners: string[] = [];

      currentMatchweekPlayedPlayers.clear();
      const scGroupMeta: Record<
        string,
        {
          teams: string[];
          table: Record<string, Omit<StandingRow, 'pos' | 'club'>>;
          pairs: Array<[string, string]>;
          matchRecords: MatchResult[];
        }
      > = {};

      for (const letter of ['A', 'B', 'C', 'D']) {
        const teams = scGroups[letter].map((t) => t.club);
        const table: Record<string, Omit<StandingRow, 'pos' | 'club'>> = {};
        for (const t of teams) table[t] = { P: 0, W: 0, D: 0, L: 0, GF: 0, GA: 0, Pts: 0 };
        const pairs: Array<[string, string]> = [
          [teams[0], teams[1]],
          [teams[1], teams[2]],
          [teams[0], teams[2]],
        ];
        rng.shuffle(pairs);
        scGroupMeta[letter] = { teams, table, pairs, matchRecords: [] };
      }

      for (let mdIdx = 0; mdIdx < 3; mdIdx++) {
        const scMdWeek = [12, 14, 16][mdIdx] ?? 16;
        for (const letter of ['A', 'B', 'C', 'D']) {
          const meta = scGroupMeta[letter];
          recoverInjuries(clubLookup, meta.teams);
          let [home, away] = meta.pairs[mdIdx];
          if (rng.random() < 0.5) [home, away] = [away, home];
          const m = simulateMatch(
            home,
            away,
            clubLookup[home],
            clubLookup[away],
            rng,
            false,
            'second_champions',
            `Second Champions Cup Group ${letter}`,
            {
              season,
              week: scMdWeek,
              competitionLabel: 'Second Champions Cup',
              stage: `Group ${letter}`,
              clubTierMap,
              onIconicGoal,
            }
          );
          creditScGate(home, away, 1.0);
          secondChampionsHattricks.push(...extractHattricks(m, `Second Champions Cup Group ${letter}`, null, scMdWeek, season));
          const { hg, ag } = m;
          const table = meta.table;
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
            creditScPrize(home, 0.42);
          } else if (ag > hg) {
            table[away].W += 1;
            table[away].Pts += 3;
            table[home].L += 1;
            creditScPrize(away, 0.42);
          } else {
            table[home].D += 1;
            table[away].D += 1;
            table[home].Pts += 1;
            table[away].Pts += 1;
            creditScPrize(home, 0.16);
            creditScPrize(away, 0.16);
          }
          meta.matchRecords.push(m);
        }
        processMatchweekRecoveryAndDecay(db, currentMatchweekPlayedPlayers);
      }

      for (const letter of ['A', 'B', 'C', 'D']) {
        const meta = scGroupMeta[letter];
        const ranked = Object.entries(meta.table).sort((a, b) => {
          if (b[1].Pts !== a[1].Pts) return b[1].Pts - a[1].Pts;
          const gdA = a[1].GF - a[1].GA;
          const gdB = b[1].GF - b[1].GA;
          if (gdB !== gdA) return gdB - gdA;
          return b[1].GF - a[1].GF;
        });
        scGroupsStandings[letter] = ranked.map(([c, st], idx) => ({ pos: idx + 1, club: c, ...st }));
        scGroupResults[letter] = meta.matchRecords;
        scGroupWinners.push(ranked[0][0]);
      }

      const scSfTeams: Array<[string, string]> = [
        [scGroupWinners[0], scGroupWinners[1]],
        [scGroupWinners[2], scGroupWinners[3]],
      ];
      const scSemis: MatchResult[] = [];
      const scSfWinners: string[] = [];
      scSfTeams.forEach(([home, away], idx) => {
        creditScPrize(home, 1.3);
        creditScPrize(away, 1.3);
        recoverInjuries(clubLookup, [home, away]);
        const m = simulateMatch(
          home,
          away,
          clubLookup[home],
          clubLookup[away],
          rng,
          true,
          'second_champions',
          `Second Champions Cup SF${idx + 1}`,
          {
            season,
            week: 27,
            competitionLabel: 'Second Champions Cup',
            stage: `Semi-Final ${idx + 1}`,
            clubTierMap,
            onIconicGoal,
          }
        );
        creditScGate(home, away, 0.9);
        creditScGate(away, home, 0.9);
        secondChampionsHattricks.push(...extractHattricks(m, `Second Champions Cup SF${idx + 1}`, null, 27, season));
        scSemis.push(m);
        knockoutMatchesForHealth.push(m);
        scSfWinners.push(m.winner!);
      });
      processMatchweekRecoveryAndDecay(db, currentMatchweekPlayedPlayers);

      let [scSfHome, scSfAway] = [scSfWinners[0], scSfWinners[1]];
      if (rng.random() < 0.5) [scSfHome, scSfAway] = [scSfAway, scSfHome];
      recoverInjuries(clubLookup, [scSfHome, scSfAway]);
      const scFinal = simulateMatch(
        scSfHome,
        scSfAway,
        clubLookup[scSfHome],
        clubLookup[scSfAway],
        rng,
        true,
        'second_champions',
        'Second Champions Cup FINAL',
        {
          season,
          week: 39,
          competitionLabel: 'Second Champions Cup',
          stage: 'Final',
          clubTierMap,
          onIconicGoal,
        }
      );
      creditScGate(scSfHome, scSfAway, 1.3);
      creditScGate(scSfAway, scSfHome, 1.3);
      secondChampionsHattricks.push(...extractHattricks(scFinal, 'Second Champions Cup FINAL', null, 39, season));
      knockoutMatchesForHealth.push(scFinal);
      secondChampionsWinner = scFinal.winner!;
      secondChampionsRunnerUp = secondChampionsWinner === scFinal.h ? scFinal.a : scFinal.h;
      processMatchweekRecoveryAndDecay(db, currentMatchweekPlayedPlayers);

      creditScPrize(secondChampionsWinner, 3.6);
      creditScPrize(secondChampionsRunnerUp, 2.0);
      clubLookup[secondChampionsWinner].trophies.second_champions_cup_titles =
        (clubLookup[secondChampionsWinner].trophies.second_champions_cup_titles || 0) + 1;
      clubLookup[secondChampionsWinner].trophies.second_champions_cup_finals =
        (clubLookup[secondChampionsWinner].trophies.second_champions_cup_finals || 0) + 1;
      clubLookup[secondChampionsRunnerUp].trophies.second_champions_cup_finals =
        (clubLookup[secondChampionsRunnerUp].trophies.second_champions_cup_finals || 0) + 1;
      for (const p of clubLookup[secondChampionsWinner].players) {
        p.career_stats.second_champions_cup_wins = (p.career_stats.second_champions_cup_wins || 0) + 1;
      }

      const getSecondChampionsRun = (teamName: string): string | null => {
        if (teamName === secondChampionsWinner) return 'WINNER';
        if (teamName === secondChampionsRunnerUp) return 'RUNNER-UP';
        for (const m of scSemis) {
          if (m.h === teamName || m.a === teamName) return 'SEMIFINAL';
        }
        for (const letter of ['A', 'B', 'C', 'D']) {
          if (scGroupsStandings[letter][0]?.club === teamName) return 'GROUP_WINNER';
        }
        for (const letter of ['A', 'B', 'C', 'D']) {
          if (scGroupsStandings[letter].some((r) => r.club === teamName)) return 'GROUP';
        }
        return null;
      };

      for (const lg of Object.values(db)) {
        for (const cname of Object.keys(lg.clubs)) {
          const run = getSecondChampionsRun(cname);
          if (run) secondChampionsRuns[cname] = run;
        }
      }

      const scActiveHere: Array<{ club: string; league: string; player: Player }> = [];
      for (const [lgCode, lgInfo] of Object.entries(db)) {
        for (const [cname, cinfo] of Object.entries(lgInfo.clubs)) {
          for (const p of cinfo.players) {
            if ((p.season_stats?.second_champions?.apps || 0) > 0) {
              scActiveHere.push({ club: cname, league: lgCode, player: p });
            }
          }
        }
      }

      if (scActiveHere.length) {
        const gbSc = scActiveHere.reduce((best, cur) => {
          const bs = best.player.season_stats.second_champions!;
          const cs = cur.player.season_stats.second_champions!;
          if (cs.goals !== bs.goals) return cs.goals > bs.goals ? cur : best;
          return cs.assists > bs.assists ? cur : best;
        });
        const mvpPool = scActiveHere.filter((e) => (e.player.season_stats.second_champions?.apps || 0) >= 3);
        const mvp = mvpPool.length
          ? mvpPool.reduce((best, cur) =>
              competitionAvgRating(cur.player, 'second_champions') >
              competitionAvgRating(best.player, 'second_champions')
                ? cur
                : best
            )
          : null;
        const gkPool = scActiveHere.filter((e) => e.player.position === 'GK');
        const ggSc = gkPool.length
          ? gkPool.reduce((best, cur) =>
              (cur.player.season_stats.second_champions?.clean_sheets || 0) >
              (best.player.season_stats.second_champions?.clean_sheets || 0)
                ? cur
                : best
            )
          : null;

        secondChampionsAwards = {
          golden_boot: {
            name: gbSc.player.name,
            club: gbSc.club,
            g: gbSc.player.season_stats.second_champions!.goals,
          },
          mvp: mvp
            ? { name: mvp.player.name, club: mvp.club, r: competitionAvgRating(mvp.player, 'second_champions') }
            : null,
          golden_glove: ggSc
            ? {
                name: ggSc.player.name,
                club: ggSc.club,
                cs: ggSc.player.season_stats.second_champions?.clean_sheets || 0,
              }
            : null,
        };
      }

      const mapScKo = (m: MatchResult): ChampionsKnockoutMatch => ({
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
      });

      secondChampionsData = {
        groups: scGroupsStandings,
        group_results: scGroupResults,
        semis: scSemis.map(mapScKo),
        final: mapScKo(scFinal),
        champion: secondChampionsWinner,
        runner_up: secondChampionsRunnerUp,
      };
    }
  }

  // ==================================================
  // CLUB WORLD CUP (192-club Tier 1 + Tier 2 expansion OR 96-club fallback)
  // ==================================================
  const runBuiltinCwc =
    (!cupDefs || (Boolean(cupDefs.club_world_cup) && isStandardCwc(cupDefs.club_world_cup))) &&
    isCupYear &&
    Object.keys(clubLookup).length >= 96;

  let cupData: CupData | null = null;
  let cupWinner: string | null = null;
  let cupRunnerUp: string | null = null;

  if (runBuiltinCwc) {
    const allClubs = Object.keys(clubLookup);
    const isExpandedCwc = allClubs.length >= 192;
    const numGroups = isExpandedCwc ? 32 : 16;
    onProgress?.(isExpandedCwc ? 'Club World Cup (192 Clubs)' : 'Club World Cup (96 Clubs)', 72);
    const creditCwcPrize = (cname: string, amountM: number) => {
      const fin = clubLookup[cname]?.finances;
      if (!fin || amountM <= 0) return;
      fin.balance += amountM;
      fin.season_revenue.prize_money += amountM;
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

    currentMatchweekPlayedPlayers.clear();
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
              week: 41,
              competitionLabel: 'Club World Cup',
              stage: `Group ${letter}`,
              clubTierMap,
              onIconicGoal,
            }
          );
          creditCwcGate(home, away, 1.0);
          allHattricks.push(...extractHattricks(m, `CWC Group ${letter}`, null, 41, season));
          const { hg, ag } = m;
          const table = meta.table;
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
      const ranked = Object.entries(meta.table).sort((a, b) => {
        if (b[1].Pts !== a[1].Pts) return b[1].Pts - a[1].Pts;
        const gdA = a[1].GF - a[1].GA;
        const gdB = b[1].GF - b[1].GA;
        if (gdB !== gdA) return gdB - gdA;
        return b[1].GF - a[1].GF;
      });
      groupStandings[letter] = ranked.map(([c, st], idx) => ({ pos: idx + 1, club: c, ...st }));
      groupResults[letter] = meta.weekData;
      ranked.slice(0, 2).forEach(([club, st], idx) => {
        qualifiers.push({ club, group: letter, pos: idx + 1, pts: st.Pts });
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
    const firstRoundPrize = isExpandedCwc ? 0.75 : 1.1;
    const firstRoundGate = isExpandedCwc ? 1.0 : 1.2;
    const firstRoundRes: MatchResult[] = [];
    for (const [home, away] of firstRoundPairs) {
      creditCwcPrize(home, firstRoundPrize);
      creditCwcPrize(away, firstRoundPrize);
      recoverInjuries(clubLookup, [home, away]);
      const m = simulateMatch(
        home,
        away,
        clubLookup[home],
        clubLookup[away],
        rng,
        true,
        'cup',
        `CWC ${firstRoundName}`,
        {
          season,
          week: 41,
          competitionLabel: 'Club World Cup',
          stage: firstRoundName,
          clubTierMap,
          onIconicGoal,
        }
      );
      creditCwcGate(home, away, firstRoundGate);
      allHattricks.push(...extractHattricks(m, `CWC ${firstRoundName}`, null, 41, season));
      firstRoundRes.push(m);
      knockoutMatchesForHealth.push(m);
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
          week: 41,
          competitionLabel: 'Club World Cup',
          stage: rname,
          clubTierMap,
          onIconicGoal,
        });
        creditCwcGate(home, away, koGates[rname] ?? 1.5);
        allHattricks.push(...extractHattricks(m, `CWC ${rname}`, null, 41, season));
        res.push(m);
        knockoutMatchesForHealth.push(m);
        winners.push(m.winner!);
      }
      knockoutRounds[rname] = res;
      processMatchweekRecoveryAndDecay(db, currentMatchweekPlayedPlayers);
    }

    recoverInjuries(clubLookup, [winners[0], winners[1]]);
    const finalMatch = simulateMatch(
      winners[0],
      winners[1],
      clubLookup[winners[0]],
      clubLookup[winners[1]],
      rng,
      true,
      'cup',
      'CWC FINAL',
      {
        season,
        week: 41,
        competitionLabel: 'Club World Cup',
        stage: 'Final',
        clubTierMap,
        onIconicGoal,
      }
    );
    creditCwcGate(winners[0], winners[1], 2.2);
    allHattricks.push(...extractHattricks(finalMatch, 'CWC FINAL', null, 41, season));
    knockoutMatchesForHealth.push(finalMatch);
    knockoutRounds.FINAL = [finalMatch];
    cupWinner = finalMatch.winner!;
    cupRunnerUp = cupWinner === finalMatch.h ? finalMatch.a : finalMatch.h;
    creditCwcPrize(cupWinner, 10.0);
    creditCwcPrize(cupRunnerUp, 5.8);
    clubLookup[cupWinner].trophies.cwc_titles += 1;
    processMatchweekRecoveryAndDecay(db, currentMatchweekPlayedPlayers);

    const koFormatted: Record<string, ChampionsKnockoutMatch[]> = {};
    for (const [r, matches] of Object.entries(knockoutRounds)) {
      koFormatted[r] = matches.map((m) => ({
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
      }));
    }
    cupData = {
      groups: groupStandings,
      group_results: groupResults,
      knockout: koFormatted,
      champion: cupWinner,
    };
  }

  // ==================================================
  // DYNAMIC & CUSTOM CUPS (Sandbox Cups)
  // ==================================================
  const customCupsDb: Record<string, DynamicCupData> = {};
  const customCupChampions: Record<string, string> = {};
  const customCupRunnersUp: Record<string, string> = {};
  const customCupAwards: NonNullable<YearbookDigest['customCupAwards']> = {};

  if (cupDefs) {
    for (const cupTemplate of Object.values(cupDefs)) {
      if (cupTemplate.id === 'champions_cup' && runBuiltinChampions) continue;
      if (cupTemplate.id === 'club_world_cup' && runBuiltinCwc) continue;

      currentMatchweekPlayedPlayers.clear();
      const res = simulateCustomCup(
        cupTemplate,
        db,
        standingsSummary,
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
        customCupChampions[cupTemplate.id] = res.champion;
        customCupRunnersUp[cupTemplate.id] = res.runner_up;
        customCupAwards[cupTemplate.id] = {
          name: res.name,
          shortName: res.shortName,
          champion: res.champion,
          runner_up: res.runner_up,
          golden_boot: res.golden_boot,
          mvp: res.mvp ?? null,
          color: res.color,
        };
        for (const rMatches of Object.values(res.rounds || {})) {
          for (const km of rMatches) {
            knockoutMatchesForHealth.push(km);
          }
        }
      }
    }
  }

  // ==================================================
  // ALL-TIER DOMESTIC CUPS (Tier 1 + Tier 2 Per Nation)
  // ==================================================
  onProgress?.('Domestic National Cups', 75);
  currentMatchweekPlayedPlayers.clear();
  const domesticCupsSim = simulateAllDomesticCupsSeason(
    state,
    season,
    rng,
    simulateMatch,
    recoverInjuries,
    () => processMatchweekRecoveryAndDecay(db, currentMatchweekPlayedPlayers),
    preSeasonPredictions,
    onIconicGoal
  );
  allHattricks.push(...domesticCupsSim.hattricks);
  for (const dc of Object.values(domesticCupsSim.domesticCupsDb)) {
    for (const rMatches of Object.values(dc.rounds || {})) {
      for (const km of rMatches) knockoutMatchesForHealth.push(km);
    }
  }
  const domesticCupWinnerClubs = new Set(Object.values(domesticCupsSim.champions));

  // ==================================================
  // INTERNATIONAL TOURNAMENTS (ENL / Allover Finals + Summer World Cup)
  // ==================================================
  let nationsLeagueData: NationsLeagueSeasonData | null = null;
  let alloverLeagueData: AlloverLeagueSeasonData | null = null;
  let worldCupData: WorldCupData | null = null;

  if (concludesIntlCycle) {
    onProgress?.('International League Finals', 78);
    const finalized = finalizeInternationalCycle(state, season, rng, { simulateMatch, onIconicGoal });
    nationsLeagueData = finalized.nationsLeague;
    alloverLeagueData = finalized.alloverLeague;
  } else if (startsIntlCycle && state.international_cycle?.active) {
    const snap = buildYear1CycleSnapshots(state);
    nationsLeagueData = snap.nationsLeague;
    alloverLeagueData = snap.alloverLeague;
  }

  if (nationsLeagueData) {
    for (const grp of [...Object.values(nationsLeagueData.leagueA), ...Object.values(nationsLeagueData.leagueB)]) {
      for (const m of grp.matches) allHattricks.push(...extractHattricks(m, 'European Nations League', null, m.week ?? 17, season));
    }
    if (nationsLeagueData.finalFour) {
      for (const km of [
        ...nationsLeagueData.finalFour.semis,
        ...(nationsLeagueData.finalFour.third_place ? [nationsLeagueData.finalFour.third_place] : []),
        nationsLeagueData.finalFour.final,
      ]) {
        knockoutMatchesForHealth.push(km);
      }
    }
  }
  if (alloverLeagueData) {
    for (const grp of Object.values(alloverLeagueData.groups)) {
      for (const m of grp.matches) allHattricks.push(...extractHattricks(m, 'Allover World League', null, m.week ?? 26, season));
    }
    if (alloverLeagueData.knockout) {
      for (const km of [
        ...alloverLeagueData.knockout.QF,
        ...alloverLeagueData.knockout.SF,
        ...alloverLeagueData.knockout.FINAL,
      ]) {
        knockoutMatchesForHealth.push(km);
      }
    }
  }

  // Summer World Cup (season % 4 === 2, NEVER in CWC year season % 4 === 0)
  if (isWorldCupYear) {
    onProgress?.('World Cup (32 Nations)', 82);
    worldCupData = simulateWorldCup(state, season, rng, { simulateMatch, onIconicGoal });
    for (const grpWeeks of Object.values(worldCupData.group_results)) {
      for (const wk of grpWeeks) {
        for (const m of wk) allHattricks.push(...extractHattricks(m, 'World Cup', null, m.week ?? 42, season));
      }
    }
    for (const roundMatches of Object.values(worldCupData.knockout)) {
      for (const km of roundMatches) knockoutMatchesForHealth.push(km);
    }
  }

  currentMatchweekPlayedPlayers.clear();
  recomputeWorldRanks(state.nations || {}, season);

  const cupRuns: Record<string, string> = {};
  if (isCupYear && cupData) {
    const getCwcRun = (teamName: string): string | null => {
      if (teamName === cupData!.champion) return 'CHAMPION';
      for (const roundName of ['R64', 'R32', 'R16', 'QF', 'SF', 'FINAL']) {
        for (const m of cupData!.knockout[roundName] || []) {
          if ((m.home === teamName || m.away === teamName) && m.winner !== teamName) {
            return roundName === 'FINAL' ? 'RUNNER-UP' : roundName;
          }
        }
      }
      for (const results of Object.values(cupData!.group_results)) {
        for (const week of results) {
          for (const m of week) {
            if (m.h === teamName || m.a === teamName) return 'GROUP';
          }
        }
      }
      return null;
    };
    for (const lg of Object.values(db)) {
      for (const cname of Object.keys(lg.clubs)) {
        const run = getCwcRun(cname);
        if (run) cupRuns[cname] = run;
      }
    }
  }

  onProgress?.("Ballon d'Or Vote & Records", 86);

  const allActive: Array<{ club: string; league: string; player: Player }> = [];
  for (const [lgCode, lgInfo] of Object.entries(db)) {
    for (const [cname, cinfo] of Object.entries(lgInfo.clubs)) {
      for (const p of cinfo.players) {
        if ((p.season_stats?.apps || 0) > 0) {
          allActive.push({ club: cname, league: lgCode, player: p });
        }
      }
    }
  }

  const seasonGames: Record<string, number> = {};
  for (const [lgCode, lgInfo] of Object.entries(db)) {
    seasonGames[lgCode] = Math.max(1, (Object.keys(lgInfo.clubs).length - 1) * 2);
  }

  const worldCupRuns: Record<string, string> = {};
  if (worldCupData) {
    for (const rows of Object.values(worldCupData.groups)) {
      for (const r of rows) worldCupRuns[r.club] = 'GROUP';
    }
    for (const m of worldCupData.knockout.R16) {
      worldCupRuns[m.home] = 'R16';
      worldCupRuns[m.away] = 'R16';
    }
    for (const m of worldCupData.knockout.QF) {
      worldCupRuns[m.home] = 'QF';
      worldCupRuns[m.away] = 'QF';
    }
    for (const m of worldCupData.knockout.SF) {
      worldCupRuns[m.home] = 'SF';
      worldCupRuns[m.away] = 'SF';
    }
    worldCupRuns[worldCupData.third_place] = 'THIRD_PLACE';
    worldCupRuns[worldCupData.runner_up] = 'RUNNER-UP';
    worldCupRuns[worldCupData.champion] = 'WINNER';
  }
  const regionalRuns: Record<string, string> = {};
  if (nationsLeagueData?.phase === 'YEAR_2_FINALS') {
    if (nationsLeagueData.runner_up) regionalRuns[nationsLeagueData.runner_up] = 'RUNNER-UP';
    if (nationsLeagueData.champion) regionalRuns[nationsLeagueData.champion] = 'WINNER';
  }
  if (alloverLeagueData?.phase === 'YEAR_2_FINALS') {
    if (alloverLeagueData.runner_up) regionalRuns[alloverLeagueData.runner_up] = 'RUNNER-UP';
    if (alloverLeagueData.champion) regionalRuns[alloverLeagueData.champion] = 'WINNER';
  }

  const ballonDor = computeBallonDorFromState(
    {
      meta: { year: season, generated: new Date().toISOString(), seed: activeSeed, sim_version: SIM_VERSION, economy_version: 4 },
      players: db,
      records: allTimeRecords,
      history,
      retired_players: retiredPlayers,
      club_histories: clubHistories,
      nations: state.nations,
      international_cycle: state.international_cycle,
    },
    null,
    500,
    rng.randint(1, 2147483647),
    undefined,
    {
      leaguePositions,
      championsRuns,
      secondChampionsRuns,
      cupRuns,
      worldCupRuns,
      regionalRuns,
    }
  );
  const bdorRankByKey: Record<string, number> = {};
  if (ballonDor) {
    for (const c of ballonDor.top_100 || ballonDor.top_10) {
      bdorRankByKey[c.id || c.name] = c.rank;
    }
    const winnerCand = ballonDor.top_10[0];
    if (winnerCand) {
      const winnerEntry = allActive.find((e) =>
        winnerCand.id ? playerKey(e.player) === winnerCand.id : e.player.name === winnerCand.name
      );
      if (winnerEntry) {
        winnerEntry.player.career_stats.ballon_dor_wins =
          (winnerEntry.player.career_stats.ballon_dor_wins || 0) + 1;
      }
    }
    const runnerCand = ballonDor.top_10[1];
    if (runnerCand) {
      const runnerEntry = allActive.find((e) =>
        runnerCand.id ? playerKey(e.player) === runnerCand.id : e.player.name === runnerCand.name
      );
      if (runnerEntry) {
        runnerEntry.player.career_stats.ballon_dor_runner_ups =
          (runnerEntry.player.career_stats.ballon_dor_runner_ups || 0) + 1;
      }
    }
  }

  // Matches snapshot used for Golden Boy & Team of the Season context
  const awardMatchesSnapshot: MatchesDatabase = {
    year: season,
    leagues: leagueData,
    champions_cup: championsData,
    second_champions_cup: secondChampionsData,
    cup: cupData,
    domestic_cups: Object.keys(domesticCupsSim.domesticCupsDb).length ? domesticCupsSim.domesticCupsDb : undefined,
    custom_cups: Object.keys(customCupsDb).length ? customCupsDb : undefined,
    world_cup: worldCupData,
    nations_league: nationsLeagueData,
    allover_league: alloverLeagueData,
  };
  const extraAwards = computeGoldenBoyAndTots(
    {
      meta: { year: season, generated: new Date().toISOString(), seed: activeSeed, sim_version: SIM_VERSION, economy_version: 4 },
      players: db,
      records: allTimeRecords,
      history,
      retired_players: retiredPlayers,
      club_histories: clubHistories,
      nations: state.nations,
      international_cycle: state.international_cycle,
    },
    awardMatchesSnapshot
  );
  if (extraAwards.goldenBoy.length > 0) {
    const gbWinner = extraAwards.goldenBoy[0];
    const gbEntry = allActive.find((e) =>
      gbWinner.id ? playerKey(e.player) === gbWinner.id : e.player.name === gbWinner.name
    );
    if (gbEntry) {
      gbEntry.player.career_stats.golden_boy_wins =
        (gbEntry.player.career_stats.golden_boy_wins || 0) + 1;
    }
  }
  if (extraAwards.worldTots?.players?.length) {
    for (const tp of extraAwards.worldTots.players) {
      const totsEntry = allActive.find((e) =>
        tp.id ? playerKey(e.player) === tp.id : e.player.name === tp.name
      );
      if (totsEntry) {
        totsEntry.player.career_stats.tots_selections =
          (totsEntry.player.career_stats.tots_selections || 0) + 1;
      }
    }
  }

  // Real Logical Puskás Award & Folklore Archives
  const archivedIconicGoals: IconicGoalRecord[] = [
    ...(state.iconic_goals || []),
    ...seasonIconicGoals,
  ].slice(-300);
  const seasonHattrickRecords: HistoricalHattrickRecord[] = [
    ...allHattricks,
    ...championsHattricks,
    ...secondChampionsHattricks,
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
  const archivedHistoricalHattricks: HistoricalHattrickRecord[] = [
    ...(state.historical_hattricks || []),
    ...seasonHattrickRecords,
  ].slice(-500);

  const puskasRes = computeSeasonPuskasAward(
    {
      ...state,
      meta: { ...state.meta, year: season },
      players: db,
      iconic_goals: archivedIconicGoals,
    },
    awardMatchesSnapshot
  );
  if (puskasRes.winner) {
    const pWinner = allActive.find((e) =>
      puskasRes.winner?.playerId
        ? playerKey(e.player) === puskasRes.winner.playerId
        : e.player.name === puskasRes.winner?.playerName
    );
    if (pWinner) {
      pWinner.player.career_stats.puskas_wins = (pWinner.player.career_stats.puskas_wins || 0) + 1;
    }
  }

  // Records
  const newRecords: YearbookDigest['newRecords'] = [];
  const checkRecord = (
    key: string,
    value: number,
    meta: { player?: string; club?: string; team?: string; home?: string; away?: string; score?: string }
  ) => {
    const cur = allTimeRecords[key];
    if (!cur) {
      allTimeRecords[key] = { value, year: season, tied_years: [], ...meta };
      newRecords.push({ record: key, value, year: season, ...meta });
      return;
    }
    if (value > cur.value) {
      allTimeRecords[key] = { value, year: season, tied_years: [], ...meta };
      newRecords.push({ record: key, value, year: season, ...meta });
    } else if (value === cur.value) {
      cur.tied_years = cur.tied_years || [];
      cur.tied_years.push(season);
    }
  };

  for (const [lgCode, data] of Object.entries(standingsSummary)) {
    if (!data.table.length) continue;
    const champ = data.table[0];
    checkRecord(`most_pts_${lgCode}`, champ.Pts, { team: champ.club });
    checkRecord(`biggest_gd_${lgCode}`, champ.GF - champ.GA, { team: champ.club });
  }

  if (allActive.length) {
    const topG = allActive.reduce((b, c) =>
      c.player.season_stats.goals > b.player.season_stats.goals ? c : b
    );
    checkRecord('most_goals_season', topG.player.season_stats.goals, {
      player: topG.player.name,
      club: topG.club,
    });
    const qualRated = allActive.filter((e) => e.player.season_stats.apps >= 15);
    if (qualRated.length) {
      const topR = qualRated.reduce((b, c) =>
        playerAvgRating(c.player) > playerAvgRating(b.player) ? c : b
      );
      checkRecord('highest_avg_rating', playerAvgRating(topR.player), {
        player: topR.player.name,
        club: topR.club,
      });
    }
    const topM = allActive.reduce((b, c) =>
      c.player.season_stats.motm > b.player.season_stats.motm ? c : b
    );
    checkRecord('most_motm_season', topM.player.season_stats.motm, {
      player: topM.player.name,
      club: topM.club,
    });
    const topXgP = allActive.reduce((b, c) =>
      (c.player.season_stats.xg || 0) > (b.player.season_stats.xg || 0) ? c : b
    );
    if ((topXgP.player.season_stats.xg || 0) > 0) {
      checkRecord('most_xg_season', Math.round((topXgP.player.season_stats.xg || 0) * 100) / 100, {
        player: topXgP.player.name,
        club: topXgP.club,
      });
    }
  }

  const champActive = allActive.filter((e) => (e.player.season_stats?.champions?.apps || 0) > 0);
  if (champActive.length) {
    const chTopG = champActive.reduce((b, c) =>
      c.player.season_stats.champions.goals > b.player.season_stats.champions.goals ? c : b
    );
    checkRecord('champions_cup_most_goals_season', chTopG.player.season_stats.champions.goals, {
      player: chTopG.player.name,
      club: chTopG.club,
    });
    const chRated = champActive.filter((e) => e.player.season_stats.champions.apps >= 3);
    if (chRated.length) {
      const chBest = chRated.reduce((b, c) =>
        competitionAvgRating(c.player, 'champions') > competitionAvgRating(b.player, 'champions') ? c : b
      );
      checkRecord('champions_cup_highest_avg_rating', competitionAvgRating(chBest.player, 'champions'), {
        player: chBest.player.name,
        club: chBest.club,
      });
    }
    const chTopM = champActive.reduce((b, c) =>
      c.player.season_stats.champions.motm > b.player.season_stats.champions.motm ? c : b
    );
    if (chTopM.player.season_stats.champions.motm > 0) {
      checkRecord('champions_cup_most_motm', chTopM.player.season_stats.champions.motm, {
        player: chTopM.player.name,
        club: chTopM.club,
      });
    }
  }

  let biggestChMargin = 0;
  let biggestChMatch: MatchResult | null = null;
  for (const m of allChMatches) {
    const margin = Math.abs(m.hg - m.ag);
    if (margin > biggestChMargin) {
      biggestChMargin = margin;
      biggestChMatch = m;
    }
  }
  if (biggestChMatch && biggestChMargin > 0) {
    checkRecord('champions_cup_biggest_win', biggestChMargin, {
      home: biggestChMatch.h,
      away: biggestChMatch.a,
      score: biggestChMatch.sc,
    });
  }

  for (const bm of notableMatches) {
    if (bm.margin > (allTimeRecords.biggest_win_margin?.value ?? 0)) {
      checkRecord('biggest_win_margin', bm.margin, {
        home: bm.home,
        away: bm.away,
        score: bm.score,
      });
    }
  }

  // International All-Time Records
  if (worldCupData?.awards?.golden_boot && worldCupData.awards.golden_boot.g > 0) {
    checkRecord('world_cup_most_goals_tournament', worldCupData.awards.golden_boot.g, {
      player: worldCupData.awards.golden_boot.name,
      team: worldCupData.awards.golden_boot.nation,
    });
  }
  const intlActive = allActive.filter((e) => (e.player.internationalStats?.caps || 0) > 0);
  if (intlActive.length) {
    const topCaps = intlActive.reduce((b, c) =>
      (c.player.internationalStats?.caps || 0) > (b.player.internationalStats?.caps || 0) ? c : b
    );
    if ((topCaps.player.internationalStats?.caps || 0) > 0) {
      checkRecord('most_international_caps', topCaps.player.internationalStats!.caps, {
        player: topCaps.player.name,
        team: topCaps.player.nationality,
      });
    }
    const topIntlGoals = intlActive.reduce((b, c) =>
      (c.player.internationalStats?.goals || 0) > (b.player.internationalStats?.goals || 0) ? c : b
    );
    if ((topIntlGoals.player.internationalStats?.goals || 0) > 0) {
      checkRecord('most_international_goals', topIntlGoals.player.internationalStats!.goals, {
        player: topIntlGoals.player.name,
        team: topIntlGoals.player.nationality,
      });
    }
  }

  // World Health computation
  const computeWorldHealth = (): WorldHealthStats => {
    let games = 0;
    let goals = 0;
    let homeW = 0;
    let draws = 0;
    for (const data of Object.values(leagueData)) {
      for (const wk of data.weeks) {
        for (const m of wk) {
          games += 1;
          goals += m.hg + m.ag;
          if (m.hg > m.ag) homeW += 1;
          else if (m.hg === m.ag) draws += 1;
        }
      }
    }
    const ovrs: number[] = [];
    const ages: number[] = [];
    let nTr = 0;
    for (const lg of Object.values(db)) {
      for (const c of Object.values(lg.clubs)) {
        for (const p of c.players) {
          ovrs.push(p.overall);
          ages.push(p.age);
          nTr += (p.career_stats?.transfers || []).filter(
            (t) => t.season === season && t.to !== 'Free Agency'
          ).length;
        }
      }
    }
    for (const fa of freeAgents) {
      nTr += (fa.career_stats?.transfers || []).filter(
        (t) => t.season === season && t.to !== 'Free Agency'
      ).length;
    }
    const sumOvr = ovrs.reduce((s, v) => s + v, 0);
    const sumAge = ages.reduce((s, v) => s + v, 0);
    return {
      year: season,
      games,
      goals_per_game: Math.round((goals / Math.max(1, games)) * 100) / 100,
      home_win_pct: Math.round((1000 * homeW) / Math.max(1, games)) / 10,
      draw_pct: Math.round((1000 * draws) / Math.max(1, games)) / 10,
      mean_ovr: Math.round((sumOvr / Math.max(1, ovrs.length)) * 10) / 10,
      players_90plus: ovrs.filter((o) => o >= 90).length,
      players_95plus: ovrs.filter((o) => o >= 95).length,
      mean_age: Math.round((sumAge / Math.max(1, ages.length)) * 10) / 10,
      players: ovrs.length,
      transfers: nTr,
      extra_time_games: knockoutMatchesForHealth.filter((m) => Boolean(m.et)).length,
      shootouts: knockoutMatchesForHealth.filter((m) => Boolean(m.pens)).length,
      knockout_games: knockoutMatchesForHealth.length,
    };
  };

  const worldHealth = computeWorldHealth();

  // Milestones (check cumulative career INCLUDING current season)
  const seasonMilestones: YearbookDigest['seasonMilestones'] = [];
  const thresholds: Array<[keyof Player['career_stats'], number, string]> = [
    ['apps', 100, 'Centurion'],
    ['apps', 300, 'Veteran'],
    ['apps', 500, 'Iron Man'],
    ['goals', 50, 'Half-Century'],
    ['goals', 100, 'Century Scorer'],
    ['goals', 200, 'Double Century'],
    ['goals', 300, 'Elite Striker'],
    ['assists', 100, 'Playmaker'],
    ['motm', 50, 'Big-Game Player'],
    ['champions_cup_wins', 1, 'Champion of Europe'],
    ['champions_cup_wins', 3, 'European Dynasty'],
    ['ballon_dor_wins', 2, "Back-to-Back Ballon d'Or"],
  ];
  for (const lgInfo of Object.values(db)) {
    for (const [cname, cinfo] of Object.entries(lgInfo.clubs)) {
      for (const p of cinfo.players) {
        const cw = careerWithSeason(p);
        for (const [stat, threshold, label] of thresholds) {
          const curVal = Number(cw[stat] ?? 0);
          const seenKey = `${stat}_${threshold}`;
          const prev = p._milestones_seen?.[seenKey];
          if (curVal >= threshold && !prev) {
            seasonMilestones.push({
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

  // Manager of season
  let managerOfSeason: YearbookDigest['managerOfSeason'] = null;
  for (const [lg, data] of Object.entries(standingsSummary)) {
    const preds = preSeasonPredictions[lg] || {};
    for (const row of data.table) {
      const ppos = preds[row.club] || 0;
      if (!ppos) continue;
      const delta = ppos - row.pos;
      if (!managerOfSeason || delta > managerOfSeason.delta) {
        const mgr = db[lg].clubs[row.club].manager;
        managerOfSeason = {
          league: lg,
          club: row.club,
          delta,
          predicted: ppos,
          actual: row.pos,
          manager: mgr?.name || 'Unknown',
          style: mgr?.preferred_style || '?',
        };
      }
    }
  }

  // Bounded, mean-reverting Dynamic Club Reputation Drift (league finish, cups & facilities prestige)
  const repChanges: RepChangeEntry[] = [];
  for (const [lgCode, data] of Object.entries(standingsSummary)) {
    const nClubs = data.table.length;
    if (!nClubs) continue;
    const lgTier = getLeagueTier(lgCode, db[lgCode]);
    const targetRep = lgTier === 2 ? 2.35 : 3.75;
    const minRep = lgTier === 2 ? 1.4 : 2.5;
    const maxRep = lgTier === 2 ? 3.6 : 5.0;
    const preds = preSeasonPredictions[lgCode] || {};
    for (const row of data.table) {
      const club = db[lgCode].clubs[row.club];
      const old = club.reputation ?? (lgTier === 2 ? 2.4 : 3.5);
      const pos = row.pos;
      let delta = ((preds[row.club] ?? pos) - pos) / Math.max(1, nClubs - 1) * 0.1;
      if (pos === 1) delta += 0.04;
      else if (pos <= 3) delta += 0.02;
      else if (pos >= nClubs - 2) delta -= 0.03;
      const chRun = championsRuns[row.club];
      if (chRun === 'WINNER') delta += 0.08;
      else if (chRun === 'RUNNER-UP') delta += 0.04;
      else if (chRun === 'SEMIFINAL') delta += 0.02;
      const scRun = secondChampionsRuns[row.club];
      if (scRun === 'WINNER') delta += 0.04;
      else if (scRun === 'RUNNER-UP') delta += 0.02;
      if (isCupYear && cupRuns[row.club] === 'CHAMPION') delta += 0.05;
      if (domesticCupWinnerClubs.has(row.club)) delta += 0.025;
      delta += computeFacilityReputationDelta(club, lgTier === 2, season, techBaseYear);
      delta -= (old - targetRep) * 0.015;
      const updated = Math.round(Math.max(minRep, Math.min(maxRep, old + delta)) * 100) / 100;
      if (updated !== old) {
        club.reputation = updated;
        repChanges.push({
          club: row.club,
          league: lgCode,
          old,
          new: updated,
          delta: Math.round((updated - old) * 100) / 100,
        });
      }
    }
  }

  // Record Season Snapshot into every active player's career_stats.season_history (for Best Seasons & Season Log)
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

  // Finalize End-of-Season Financial Ledgers, Taxes/Dividends/Debt Interest & Compute Next-Season FFP Budgets
  for (const [lgCode, lgInfo] of Object.entries(db)) {
    const isT2Lg = isTier2League(lgCode, lgInfo);
    const lgPositionsMap = leaguePositions[lgCode] || {};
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

      // Trophy & Top-Finish Squad Bonuses, Profit Tax, Excess-Cash Owner Dividend Sweep, and Debt Interest
      const lgPos = lgPositionsMap[cname] ?? 8;
      let trophyBonusPct = 0;
      if (lgPos === 1 || championsRuns[cname] === 'WINNER') trophyBonusPct += 0.035;
      else if (lgPos <= 4 || secondChampionsRuns[cname] === 'WINNER') trophyBonusPct += 0.015;
      if (isCupYear && cupRuns[cname] === 'CHAMPION') trophyBonusPct += 0.025;
      if (domesticCupWinnerClubs.has(cname)) trophyBonusPct += 0.015;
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

  // Run Smart Board Governance (Staff Audit/Hiring/Firing, Facility Upgrades & Culture Investments)
  state.players = db;
  const governanceSummary = runAnnualBoardGovernance(
    state,
    standingsSummary,
    preSeasonPredictions,
    season,
    rng
  );
  // Sync budgets, cash balances, Lifetime Extremes & Debt Milestones after board facility investments
  const pushClubDebtEvent = (
    club: Club,
    type: 'ENTERED_DEBT' | 'DEBT_SPIRAL' | 'FFP_SANCTION' | 'BAILOUT_RESTRUCTURE' | 'DEBT_CLEARED',
    severity: 'INFO' | 'WARNING' | 'SEVERE',
    balanceAfter: number,
    summary: string
  ) => {
    const fin = club.finances;
    if (!fin) return;
    fin.debt_events = fin.debt_events || [];
    fin.debt_events.unshift({
      year: season,
      type,
      severity,
      balance: Math.round(balanceAfter * 100) / 100,
      summary,
    });
    if (fin.debt_events.length > 60) fin.debt_events = fin.debt_events.slice(0, 60);
    if (club.board) {
      club.board.recent_actions = club.board.recent_actions || [];
      club.board.recent_actions.unshift({ year: season, category: 'DEBT', summary });
      if (club.board.recent_actions.length > 400) club.board.recent_actions = club.board.recent_actions.slice(0, 400);
    }
  };

  for (const [lgCode, lgInfo] of Object.entries(db)) {
    const isT2Lg = isTier2League(lgCode, lgInfo);
    for (const club of Object.values(lgInfo.clubs)) {
      const fin = club.finances;
      if (!fin) continue;
      fin.balance = Math.round(fin.balance * 100) / 100;
      const preInDebt = preSeasonInDebt.get(club) ?? false;
      fin.debt_events = fin.debt_events || [];

      if (fin.peak_balance_ever === undefined || fin.balance > fin.peak_balance_ever) {
        fin.peak_balance_ever = fin.balance;
        fin.peak_balance_year = season;
      }
      if (fin.lowest_balance_ever === undefined || fin.balance < fin.lowest_balance_ever) {
        fin.lowest_balance_ever = fin.balance;
        fin.lowest_balance_year = season;
      }

      if (fin.balance < 0) {
        fin.seasons_in_debt = (fin.seasons_in_debt || 0) + 1;
        const w = Math.max(0.5, fin.league_wealth_tier);
        const severeThresh = -(isT2Lg ? 14 : 50) * w;
        const warnThresh = -(isT2Lg ? 4 : 15) * w;
        const severity: 'INFO' | 'WARNING' | 'SEVERE' =
          fin.balance <= severeThresh ? 'SEVERE' : fin.balance <= warnThresh ? 'WARNING' : 'INFO';

        if (!preInDebt) {
          pushClubDebtEvent(
            club,
            'ENTERED_DEBT',
            severity,
            fin.balance,
            `Entered net financial debt ($${fin.balance.toFixed(1)}M cash reserve, $${(fin.season_expenses.debt_interest || 0).toFixed(2)}M interest).`
          );
        } else if ((fin.consecutive_deficit_years || 0) >= 3 || fin.balance <= severeThresh) {
          const bailoutM =
            Math.round((Math.abs(fin.balance) + (isT2Lg ? 3.5 : 12.0) * w) * 100) / 100;
          fin.balance = Math.round((fin.balance + bailoutM) * 100) / 100;
          fin.consecutive_deficit_years = 0;
          club.reputation = Math.round(Math.max(isT2Lg ? 1.4 : 2.5, (club.reputation ?? 3.0) - 0.08) * 100) / 100;
          club.morale = Math.round(Math.max(35, (club.morale ?? 75) - 4) * 10) / 10;
          pushClubDebtEvent(
            club,
            'BAILOUT_RESTRUCTURE',
            'SEVERE',
            fin.balance,
            `Emergency owner debt bailout injected +$${bailoutM.toFixed(1)}M to restore solvency; club reputation took a hit.`
          );
        } else if ((fin.consecutive_deficit_years || 0) >= 2) {
          pushClubDebtEvent(
            club,
            'DEBT_SPIRAL',
            severity,
            fin.balance,
            `Remained in debt for ${fin.consecutive_deficit_years} consecutive years ($${fin.balance.toFixed(1)}M reserve, $${(fin.season_expenses.debt_interest || 0).toFixed(2)}M interest).`
          );
        }
      } else if (preInDebt && fin.balance >= 0) {
        pushClubDebtEvent(
          club,
          'DEBT_CLEARED',
          'INFO',
          fin.balance,
          `Cleared net debt and returned to positive reserves (+$${fin.balance.toFixed(1)}M).`
        );
      }

      const lastRev = fin.financial_history?.[fin.financial_history.length - 1]?.total_revenue || 0;
      const refreshed = computeDynamicBudgets(
        fin,
        club.reputation,
        fin.league_wealth_tier,
        lastRev,
        club.board?.culture
      );
      fin.transfer_budget = refreshed.transfer_budget;
      fin.wage_budget = refreshed.wage_budget;
      if (fin.financial_history?.length) {
        fin.financial_history[fin.financial_history.length - 1].balance = Math.round(fin.balance * 100) / 100;
      }
    }
  }

  // Compute Promotion & Relegation Outcomes & Record Division History (BEFORE yearbook & club swap)
  const promotionsRelegations: Record<string, PromotionRelegationSummary> = {};
  const promotedClubNames = new Set<string>();
  const relegatedClubNames = new Set<string>();

  for (const [lgCode, lgInfo] of Object.entries(db)) {
    if (getLeagueTier(lgCode, lgInfo) !== 1) continue;
    const t2Code = getPairedLeague(lgCode, lgInfo) ?? TIER1_TO_TIER2_MAP[lgCode];
    if (!t2Code || !db[t2Code]) continue;
    const t1Table = standingsSummary[lgCode]?.table || [];
    const t2Table = standingsSummary[t2Code]?.table || [];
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

  for (const [lgCode, data] of Object.entries(standingsSummary)) {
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

  const leagueChamps: Record<string, string> = {};
  for (const [lg, data] of Object.entries(standingsSummary)) {
    if (data.table.length) leagueChamps[lg] = data.table[0].club;
  }

  // Manager Lifecycle: aging, career W/D/L & trophy tracking, board confidence/sackings, 70+ retirements, & pool hiring
  const managerChanges = runEndOfSeasonManagerLifecycle(state, {
    standingsSummary,
    preSeasonPredictions,
    championsRuns,
    secondChampionsRuns,
    cupRuns,
    promotedClubNames,
    relegatedClubNames,
    managerOfSeasonClub: managerOfSeason?.club ?? null,
    season,
    rng,
  });

  const matchesDb: MatchesDatabase = {
    year: season,
    leagues: leagueData,
    champions_cup: championsData,
    second_champions_cup: secondChampionsData,
    cup: cupData,
    domestic_cups: Object.keys(domesticCupsSim.domesticCupsDb).length ? domesticCupsSim.domesticCupsDb : undefined,
    custom_cups: Object.keys(customCupsDb).length ? customCupsDb : undefined,
    world_cup: worldCupData,
    nations_league: nationsLeagueData,
    allover_league: alloverLeagueData,
    ...(friendliesByWeek.length > 0 ? { friendlies: friendliesByWeek } : {}),
  };

  // Final end-of-season dynamic market value sync before yearbook & archives
  for (const lgInfo of Object.values(db)) {
    for (const club of Object.values(lgInfo.clubs)) {
      for (const p of club.players || []) {
        recalculatePlayerMarketValue(p);
      }
    }
  }

  // Evolve dynamic rivalries from tight title races, Champions Cup knockouts & marquee transfers
  const seasonTransfersForRivalries = allActive.flatMap(({ player }) =>
    (player.career_stats?.transfers || [])
      .filter((t) => t.season === season && t.from !== 'Free Agency' && t.to !== 'Free Agency')
      .map((t) => ({
        season: t.season,
        player: player.name,
        position: player.position,
        age: player.age,
        overall: player.overall,
        market_value: player.market_value,
        fee_paid: t.fee_paid,
        from: t.from,
        from_lg: t.from_lg,
        to: t.to,
        to_lg: t.to_lg,
      }))
  );
  const champKoPairs: Array<[string, string]> = [];
  if (championsData) {
    for (const m of championsData.semis || []) champKoPairs.push([m.home, m.away]);
    if (championsData.final) champKoPairs.push([championsData.final.home, championsData.final.away]);
  }
  const secKoPairs: Array<[string, string]> = [];
  if (secondChampionsData) {
    for (const m of secondChampionsData.semis || []) secKoPairs.push([m.home, m.away]);
    if (secondChampionsData.final) secKoPairs.push([secondChampionsData.final.home, secondChampionsData.final.away]);
  }
  updateDynamicRivalries(
    db,
    standingsSummary,
    champKoPairs,
    secKoPairs,
    seasonTransfersForRivalries,
    season
  );

  const digest = buildYearbookDigest(
    {
      meta: {
        year: season,
        generated: new Date().toISOString(),
        seed: activeSeed,
        sim_version: SIM_VERSION,
        economy_version: 4,
        facilities_version: 2,
        tech_base_year: techBaseYear,
      },
      players: db,
      records: allTimeRecords,
      history,
      retired_players: retiredPlayers,
      free_agents: freeAgents,
      club_histories: clubHistories,
      cups: state.cups,
      custom_formations: state.custom_formations,
      custom_tactical_styles: state.custom_tactical_styles,
      nations: state.nations,
      international_cycle: state.international_cycle,
      manager_pool: state.manager_pool,
      retired_managers: state.retired_managers,
    },
    matchesDb,
    {
      retiredThisYear: retiredList,
      internationalRetirements,
      totalNewgens,
      preSeasonPredictions,
      championsAwards,
      secondChampionsAwards,
      domesticCupAwards: Object.keys(domesticCupsSim.awards).length ? domesticCupsSim.awards : undefined,
      customCupAwards: Object.keys(customCupAwards).length ? customCupAwards : undefined,
      promotionsRelegations: Object.keys(promotionsRelegations).length ? promotionsRelegations : undefined,
      ballonDor,
      goldenBoy: extraAwards.goldenBoy,
      worldTots: extraAwards.worldTots,
      leagueTots: extraAwards.leagueTots,
      managerOfSeason,
      seasonMilestones,
      notableMatches,
      newRecords,
      allHattricks,
      championsHattricks,
      secondChampionsHattricks,
      worldHealth,
      repChanges,
      rejectedTransfers,
      thisSeasonLoans: seasonLoans.length ? seasonLoans : undefined,
      puskas: puskasRes.winner,
      puskasTop5: puskasRes.top5,
      iconicGoals: seasonIconicGoals,
      seasonHattricks: seasonHattrickRecords,
      facilityUpgrades: governanceSummary.facilityUpgrades,
      facilityDowngrades: governanceSummary.facilityDowngrades,
      abandonedFacilitiesCount: governanceSummary.abandonedFacilitiesCount,
      boardActions: governanceSummary.boardActions,
      managerChanges,
    }
  );

  // Build per-season Award Winners summary for Past Winners Archive
  const awardSummary: SeasonAwardWinnersSummary = {
    golden_boot: digest.globalBoot,
    manager_of_season: managerOfSeason
      ? {
          league: managerOfSeason.league,
          club: managerOfSeason.club,
          manager: managerOfSeason.manager,
          delta: managerOfSeason.delta,
        }
      : null,
    champions_golden_boot: digest.championsAwards?.golden_boot ?? null,
    champions_mvp: digest.championsAwards?.mvp ?? null,
    champions_golden_glove: digest.championsAwards?.golden_glove ?? null,
    second_champions_golden_boot: digest.secondChampionsAwards?.golden_boot ?? null,
    second_champions_mvp: digest.secondChampionsAwards?.mvp ?? null,
    second_champions_golden_glove: digest.secondChampionsAwards?.golden_glove ?? null,
    cwc_golden_boot: digest.cupAwards?.golden_boot ?? null,
    world_cup_awards: worldCupData?.awards ?? null,
    nations_league_awards: nationsLeagueData?.awards ?? null,
    allover_league_awards: alloverLeagueData?.awards ?? null,
    ballon_dor_podium: (ballonDor?.top_10 || []).slice(0, 3).map((c) => ({
      rank: c.rank,
      name: c.name,
      club: c.club,
      league: c.league,
      position: c.position,
      vote_pct: c.vote_pct,
    })),
    golden_boy: extraAwards.goldenBoy[0]
      ? {
          name: extraAwards.goldenBoy[0].name,
          club: extraAwards.goldenBoy[0].club,
          league: extraAwards.goldenBoy[0].league,
          age: extraAwards.goldenBoy[0].age,
          position: extraAwards.goldenBoy[0].position,
          avg_rating: extraAwards.goldenBoy[0].avg_rating,
        }
      : null,
    puskas: puskasRes.winner,
    puskas_top5: puskasRes.top5,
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

  history.push({
    year: season,
    league_champions: leagueChamps,
    champions_cup_champion: championsWinner,
    champions_cup_runner_up: championsRunnerUp,
    second_champions_cup_champion: secondChampionsWinner,
    second_champions_cup_runner_up: secondChampionsRunnerUp,
    cup_champion: cupWinner,
    cup_runner_up: cupRunnerUp,
    world_cup_champion: worldCupData?.champion ?? null,
    world_cup_runner_up: worldCupData?.runner_up ?? null,
    nations_league_champion: nationsLeagueData?.champion ?? null,
    allover_league_champion: alloverLeagueData?.champion ?? null,
    custom_cup_champions: Object.keys(customCupChampions).length ? customCupChampions : undefined,
    custom_cup_runners_up: Object.keys(customCupRunnersUp).length ? customCupRunnersUp : undefined,
    domestic_cup_champions: Object.keys(domesticCupsSim.champions).length ? domesticCupsSim.champions : undefined,
    domestic_cup_runners_up: Object.keys(domesticCupsSim.runnersUp).length ? domesticCupsSim.runnersUp : undefined,
    promotions_relegations: Object.keys(promotionsRelegations).length ? promotionsRelegations : undefined,
    ballon_dor: ballonDor?.winner ?? null,
    golden_boy: extraAwards.goldenBoy[0]?.name ?? null,
    puskas: puskasRes.winner?.playerName ?? null,
    world: worldHealth,
    award_winners: awardSummary,
  });

  onProgress?.('Compiling Yearbook & Leaderboards', 95);

  const stateOut: StateFile = {
    meta: {
      year: season,
      generated: new Date().toISOString(),
      seed: activeSeed,
      sim_version: SIM_VERSION,
      economy_version: 4,
      facilities_version: 2,
      tech_base_year: techBaseYear,
      currentWeek: 52,
      seasonEnded: true,
      sim_mode: 'season',
    },
    players: db,
    records: allTimeRecords,
    history,
    retired_players: retiredPlayers,
    free_agents: freeAgents,
    club_histories: clubHistories,
    cups: state.cups,
    custom_formations: state.custom_formations,
    custom_tactical_styles: state.custom_tactical_styles,
    nations: state.nations,
    international_cycle: state.international_cycle ?? null,
    manager_pool: state.manager_pool ?? [],
    retired_managers: state.retired_managers ?? [],
    iconic_goals: archivedIconicGoals,
    historical_hattricks: archivedHistoricalHattricks,
  };

  const yearbookText = renderYearbookText(stateOut, matchesDb, digest);

  // Resolve end-of-season player loans back to parent clubs (or exercise buy options) BEFORE promo/rel wage adjustments
  resolveEndOfSeasonLoans(db, season, rng, { seasonLoansLog: seasonLoans });

  // Execute Promotion & Relegation Club Swaps for Next Season (AFTER yearbook/digest compilation!)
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
        // Tier-1 promotion solidarity/broadcast advance & Tier-1 budget reset (without Tier-2 lastRev drag)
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
      // Standard relegation wage-drop clauses bring Tier 1 contracts down toward Tier 2 market reality
      for (const p of club.players || []) {
        const t2Market = calculateWeeklyWage(
          p.overall,
          p.squad_role || 'Squad',
          p.age || 24,
          club.reputation,
          t2Wealth
        );
        const oldWage = p.weekly_wage ?? t2Market;
        if (oldWage > t2Market * 1.15) {
          p.weekly_wage = Math.max(
            2,
            Math.round(t2Market * 1.15 + Math.max(0, oldWage - t2Market) * 0.2)
          );
        }
      }
      for (const co of club.coaches || []) {
        co.weekly_wage = Math.max(1, Math.round((co.weekly_wage || 3) * 0.58));
      }
      for (const me of club.medical_staff || []) {
        me.weekly_wage = Math.max(1, Math.round((me.weekly_wage || 2) * 0.58));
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

  // Ensure newly promoted/relegated clubs and newly appointed managers start with fresh multi-season blueprints & leadership
  ensureUniverseLeadership(stateOut.players);
  buildAllClubBlueprints(stateOut, season + 1, undefined, techBaseYear);

  onProgress?.('Season Complete', 100);

  return { state: stateOut, matchesDb, digest, yearbookText };
}
