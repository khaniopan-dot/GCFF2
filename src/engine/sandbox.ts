import {
  ALL_32_NATION_NAMES,
  CLUB_COLORS,
  FORMATIONS,
  LEAGUES_CLUBS,
  LEAGUE_NATION_MAP,
  MANAGER_FIRST,
  MANAGER_LAST,
  MANAGER_STYLES,
  OUTFIELD_TRAITS,
  GK_TRAITS,
  POSITION_COMPAT,
  REQUIRED_ATTRS,
  STADIUM_NAMES,
  STYLE_FORMS,
  STYLE_MODS,
  computeDeterministicAdaptability,
  deriveManagerTacticalDNA,
  normalizeNationality,
  registerCustomFormation,
  registerCustomTacticalStyle,
} from './constants';
import {
  blankCareerInternationalStats,
  blankCareerStats,
  blankClubTrophies,
  blankSeasonInternationalStats,
  blankSeasonStats,
  clamp,
  createInitialNationsMap,
  marketValue,
  pickNameWithNationality,
} from './generator';
import { RNG } from './rng';
import type {
  Club,
  ClubTrophies,
  CustomClubTemplate,
  CustomCupTemplate,
  CustomDatabase,
  CustomFormation,
  CustomFormationSlot,
  CustomLeagueTemplate,
  CustomPlayerTemplate,
  CustomTacticalStyle,
  LeagueEntry,
  Player,
  PlayerAttributes,
  StateFile,
} from '../types/gcff';

// Standard 105:68 vertical diagram coordinate presets for default formations
const DEFAULT_FORMATION_COORDS: Record<string, CustomFormationSlot[]> = {
  '4-3-3': [
    { slotPos: 'GK', x: 50, y: 88 },
    { slotPos: 'LB', x: 15, y: 70 },
    { slotPos: 'CB', x: 38, y: 72 },
    { slotPos: 'CB', x: 62, y: 72 },
    { slotPos: 'RB', x: 85, y: 70 },
    { slotPos: 'CM', x: 28, y: 46 },
    { slotPos: 'CM', x: 50, y: 50 },
    { slotPos: 'CM', x: 72, y: 46 },
    { slotPos: 'LW', x: 20, y: 22 },
    { slotPos: 'ST', x: 50, y: 15 },
    { slotPos: 'RW', x: 80, y: 22 },
  ],
  '4-2-3-1': [
    { slotPos: 'GK', x: 50, y: 88 },
    { slotPos: 'LB', x: 15, y: 70 },
    { slotPos: 'CB', x: 38, y: 72 },
    { slotPos: 'CB', x: 62, y: 72 },
    { slotPos: 'RB', x: 85, y: 70 },
    { slotPos: 'CDM', x: 36, y: 55 },
    { slotPos: 'CDM', x: 64, y: 55 },
    { slotPos: 'CAM', x: 50, y: 34 },
    { slotPos: 'LW', x: 18, y: 26 },
    { slotPos: 'RW', x: 82, y: 26 },
    { slotPos: 'ST', x: 50, y: 14 },
  ],
  '4-4-2': [
    { slotPos: 'GK', x: 50, y: 88 },
    { slotPos: 'LB', x: 15, y: 70 },
    { slotPos: 'CB', x: 38, y: 72 },
    { slotPos: 'CB', x: 62, y: 72 },
    { slotPos: 'RB', x: 85, y: 70 },
    { slotPos: 'LM', x: 15, y: 44 },
    { slotPos: 'CM', x: 38, y: 48 },
    { slotPos: 'CM', x: 62, y: 48 },
    { slotPos: 'RM', x: 85, y: 44 },
    { slotPos: 'ST', x: 36, y: 18 },
    { slotPos: 'ST', x: 64, y: 18 },
  ],
  '3-4-3': [
    { slotPos: 'GK', x: 50, y: 88 },
    { slotPos: 'CB', x: 26, y: 72 },
    { slotPos: 'CB', x: 50, y: 74 },
    { slotPos: 'CB', x: 74, y: 72 },
    { slotPos: 'LM', x: 14, y: 46 },
    { slotPos: 'CM', x: 38, y: 48 },
    { slotPos: 'CM', x: 62, y: 48 },
    { slotPos: 'RM', x: 86, y: 46 },
    { slotPos: 'LW', x: 22, y: 20 },
    { slotPos: 'ST', x: 50, y: 14 },
    { slotPos: 'RW', x: 78, y: 20 },
  ],
  '5-3-2': [
    { slotPos: 'GK', x: 50, y: 88 },
    { slotPos: 'LB', x: 12, y: 64 },
    { slotPos: 'CB', x: 31, y: 72 },
    { slotPos: 'CB', x: 50, y: 74 },
    { slotPos: 'CB', x: 69, y: 72 },
    { slotPos: 'RB', x: 88, y: 64 },
    { slotPos: 'CM', x: 30, y: 46 },
    { slotPos: 'CM', x: 50, y: 44 },
    { slotPos: 'CAM', x: 70, y: 46 },
    { slotPos: 'ST', x: 36, y: 18 },
    { slotPos: 'ST', x: 64, y: 18 },
  ],
  '5-4-1': [
    { slotPos: 'GK', x: 50, y: 88 },
    { slotPos: 'LB', x: 12, y: 65 },
    { slotPos: 'CB', x: 31, y: 72 },
    { slotPos: 'CB', x: 50, y: 74 },
    { slotPos: 'CB', x: 69, y: 72 },
    { slotPos: 'RB', x: 88, y: 65 },
    { slotPos: 'LM', x: 16, y: 44 },
    { slotPos: 'CM', x: 38, y: 48 },
    { slotPos: 'CM', x: 62, y: 48 },
    { slotPos: 'RM', x: 84, y: 44 },
    { slotPos: 'ST', x: 50, y: 16 },
  ],
  '4-5-1': [
    { slotPos: 'GK', x: 50, y: 88 },
    { slotPos: 'LB', x: 15, y: 70 },
    { slotPos: 'CB', x: 38, y: 72 },
    { slotPos: 'CB', x: 62, y: 72 },
    { slotPos: 'RB', x: 85, y: 70 },
    { slotPos: 'LM', x: 15, y: 42 },
    { slotPos: 'CM', x: 35, y: 50 },
    { slotPos: 'CM', x: 65, y: 50 },
    { slotPos: 'CAM', x: 50, y: 34 },
    { slotPos: 'RM', x: 85, y: 42 },
    { slotPos: 'ST', x: 50, y: 16 },
  ],
  '4-1-2-3': [
    { slotPos: 'GK', x: 50, y: 88 },
    { slotPos: 'LB', x: 15, y: 70 },
    { slotPos: 'CB', x: 38, y: 72 },
    { slotPos: 'CB', x: 62, y: 72 },
    { slotPos: 'RB', x: 85, y: 70 },
    { slotPos: 'CDM', x: 50, y: 57 },
    { slotPos: 'CM', x: 34, y: 44 },
    { slotPos: 'CM', x: 66, y: 44 },
    { slotPos: 'LW', x: 20, y: 22 },
    { slotPos: 'ST', x: 50, y: 14 },
    { slotPos: 'RW', x: 80, y: 22 },
  ],
  '4-2-1-3': [
    { slotPos: 'GK', x: 50, y: 88 },
    { slotPos: 'LB', x: 15, y: 70 },
    { slotPos: 'CB', x: 38, y: 72 },
    { slotPos: 'CB', x: 62, y: 72 },
    { slotPos: 'RB', x: 85, y: 70 },
    { slotPos: 'CDM', x: 36, y: 56 },
    { slotPos: 'CDM', x: 64, y: 56 },
    { slotPos: 'CAM', x: 50, y: 38 },
    { slotPos: 'LW', x: 20, y: 22 },
    { slotPos: 'ST', x: 50, y: 14 },
    { slotPos: 'RW', x: 80, y: 22 },
  ],
  '4-4-1-1': [
    { slotPos: 'GK', x: 50, y: 88 },
    { slotPos: 'LB', x: 15, y: 70 },
    { slotPos: 'CB', x: 38, y: 72 },
    { slotPos: 'CB', x: 62, y: 72 },
    { slotPos: 'RB', x: 85, y: 70 },
    { slotPos: 'LM', x: 15, y: 46 },
    { slotPos: 'CM', x: 38, y: 50 },
    { slotPos: 'CM', x: 62, y: 50 },
    { slotPos: 'RM', x: 85, y: 46 },
    { slotPos: 'CAM', x: 50, y: 28 },
    { slotPos: 'ST', x: 50, y: 14 },
  ],
  '4-2-2-2': [
    { slotPos: 'GK', x: 50, y: 88 },
    { slotPos: 'LB', x: 15, y: 70 },
    { slotPos: 'CB', x: 38, y: 72 },
    { slotPos: 'CB', x: 62, y: 72 },
    { slotPos: 'RB', x: 85, y: 70 },
    { slotPos: 'CDM', x: 36, y: 56 },
    { slotPos: 'CDM', x: 64, y: 56 },
    { slotPos: 'CAM', x: 26, y: 36 },
    { slotPos: 'CAM', x: 74, y: 36 },
    { slotPos: 'ST', x: 36, y: 16 },
    { slotPos: 'ST', x: 64, y: 16 },
  ],
  '4-1-4-1': [
    { slotPos: 'GK', x: 50, y: 88 },
    { slotPos: 'LB', x: 15, y: 70 },
    { slotPos: 'CB', x: 38, y: 72 },
    { slotPos: 'CB', x: 62, y: 72 },
    { slotPos: 'RB', x: 85, y: 70 },
    { slotPos: 'CDM', x: 50, y: 58 },
    { slotPos: 'LM', x: 16, y: 42 },
    { slotPos: 'CM', x: 38, y: 46 },
    { slotPos: 'CM', x: 62, y: 46 },
    { slotPos: 'RM', x: 84, y: 42 },
    { slotPos: 'ST', x: 50, y: 16 },
  ],
  '4-2-4': [
    { slotPos: 'GK', x: 50, y: 88 },
    { slotPos: 'LB', x: 14, y: 70 },
    { slotPos: 'CB', x: 38, y: 72 },
    { slotPos: 'CB', x: 62, y: 72 },
    { slotPos: 'RB', x: 86, y: 70 },
    { slotPos: 'CM', x: 36, y: 50 },
    { slotPos: 'CM', x: 64, y: 50 },
    { slotPos: 'LW', x: 16, y: 22 },
    { slotPos: 'ST', x: 38, y: 14 },
    { slotPos: 'ST', x: 62, y: 14 },
    { slotPos: 'RW', x: 84, y: 22 },
  ],
  '3-5-2': [
    { slotPos: 'GK', x: 50, y: 88 },
    { slotPos: 'CB', x: 26, y: 72 },
    { slotPos: 'CB', x: 50, y: 74 },
    { slotPos: 'CB', x: 74, y: 72 },
    { slotPos: 'LM', x: 14, y: 46 },
    { slotPos: 'CDM', x: 50, y: 56 },
    { slotPos: 'CM', x: 36, y: 44 },
    { slotPos: 'CM', x: 64, y: 44 },
    { slotPos: 'RM', x: 86, y: 46 },
    { slotPos: 'ST', x: 36, y: 16 },
    { slotPos: 'ST', x: 64, y: 16 },
  ],
};

const DEFAULT_TACTICAL_STYLES: Record<string, CustomTacticalStyle> = {
  'Tiki-Taka': {
    id: 'style_tiki_taka',
    name: 'Tiki-Taka',
    description: 'Extreme possession control through short passes, fluid triangles, and high pressing.',
    attackingWidth: 3,
    tempo: 2,
    passingDirectness: 1,
    defensiveLine: 4,
    pressingIntensity: 5,
    creativeFreedom: 4,
    timeWasting: 1,
    playOutOfDefence: true,
    workBallIntoBox: true,
    shootOnSight: false,
    hitEarlyCrosses: false,
    counterPress: true,
    counterAttack: false,
    lowBlock: false,
    preventShortGkDistribution: true,
    offsideTrap: true,
    runAtDefence: false,
    overlapUnderlap: true,
    modAtt: 0,
    modMid: 3,
    modDef: -1,
  },
  Gegenpress: {
    id: 'style_gegenpress',
    name: 'Gegenpress',
    description: 'Relentless high-intensity pressing to win the ball immediately in the attacking third.',
    attackingWidth: 4,
    tempo: 5,
    passingDirectness: 3,
    defensiveLine: 5,
    pressingIntensity: 5,
    creativeFreedom: 3,
    timeWasting: 1,
    playOutOfDefence: true,
    workBallIntoBox: false,
    shootOnSight: true,
    hitEarlyCrosses: false,
    counterPress: true,
    counterAttack: true,
    lowBlock: false,
    preventShortGkDistribution: true,
    offsideTrap: true,
    runAtDefence: true,
    overlapUnderlap: true,
    modAtt: 1,
    modMid: 3,
    modDef: -1,
  },
  'Counter-Attack': {
    id: 'style_counter_attack',
    name: 'Counter-Attack',
    description: 'Compact defensive block absorbing pressure before launching lethal, direct vertical breaks.',
    attackingWidth: 2,
    tempo: 4,
    passingDirectness: 4,
    defensiveLine: 2,
    pressingIntensity: 2,
    creativeFreedom: 2,
    timeWasting: 3,
    playOutOfDefence: false,
    workBallIntoBox: false,
    shootOnSight: true,
    hitEarlyCrosses: true,
    counterPress: false,
    counterAttack: true,
    lowBlock: true,
    preventShortGkDistribution: false,
    offsideTrap: false,
    runAtDefence: true,
    overlapUnderlap: false,
    modAtt: 1,
    modMid: -2,
    modDef: 2,
  },
  'Total Football': {
    id: 'style_total_football',
    name: 'Total Football',
    description: 'Fluid universal positional interchange where any outfield player can take over any role.',
    attackingWidth: 4,
    tempo: 4,
    passingDirectness: 2,
    defensiveLine: 4,
    pressingIntensity: 4,
    creativeFreedom: 5,
    timeWasting: 1,
    playOutOfDefence: true,
    workBallIntoBox: true,
    shootOnSight: true,
    hitEarlyCrosses: false,
    counterPress: true,
    counterAttack: true,
    lowBlock: false,
    preventShortGkDistribution: true,
    offsideTrap: true,
    runAtDefence: true,
    overlapUnderlap: true,
    modAtt: 1,
    modMid: 2,
    modDef: 1,
  },
  'Wing Play': {
    id: 'style_wing_play',
    name: 'Wing Play',
    description: 'Stretches pitch to maximum width and overloads flanks for aerial crosses into the box.',
    attackingWidth: 5,
    tempo: 3,
    passingDirectness: 3,
    defensiveLine: 3,
    pressingIntensity: 3,
    creativeFreedom: 3,
    timeWasting: 2,
    playOutOfDefence: true,
    workBallIntoBox: false,
    shootOnSight: false,
    hitEarlyCrosses: true,
    counterPress: false,
    counterAttack: true,
    lowBlock: false,
    preventShortGkDistribution: false,
    offsideTrap: false,
    runAtDefence: true,
    overlapUnderlap: true,
    modAtt: 2,
    modMid: 0,
    modDef: -1,
  },
  'Park the Bus': {
    id: 'style_park_the_bus',
    name: 'Park the Bus',
    description: 'Ultra-defensive low block packing the penalty area and denying all space.',
    attackingWidth: 1,
    tempo: 1,
    passingDirectness: 4,
    defensiveLine: 1,
    pressingIntensity: 1,
    creativeFreedom: 1,
    timeWasting: 5,
    playOutOfDefence: false,
    workBallIntoBox: false,
    shootOnSight: false,
    hitEarlyCrosses: false,
    counterPress: false,
    counterAttack: false,
    lowBlock: true,
    preventShortGkDistribution: false,
    offsideTrap: false,
    runAtDefence: false,
    overlapUnderlap: false,
    modAtt: -3,
    modMid: -1,
    modDef: 4,
  },
  Balanced: {
    id: 'style_balanced',
    name: 'Balanced',
    description: 'Pragmatic flexible setup adapting to match situations without over-committing.',
    attackingWidth: 3,
    tempo: 3,
    passingDirectness: 3,
    defensiveLine: 3,
    pressingIntensity: 3,
    creativeFreedom: 3,
    timeWasting: 2,
    playOutOfDefence: true,
    workBallIntoBox: false,
    shootOnSight: false,
    hitEarlyCrosses: false,
    counterPress: false,
    counterAttack: false,
    lowBlock: false,
    preventShortGkDistribution: false,
    offsideTrap: false,
    runAtDefence: false,
    overlapUnderlap: false,
    modAtt: 0,
    modMid: 0,
    modDef: 0,
  },
  'Direct Football': {
    id: 'style_direct_football',
    name: 'Direct Football',
    description: 'Fast, forward-thinking passing seeking rapid transitions into the opposition defensive third.',
    attackingWidth: 3,
    tempo: 4,
    passingDirectness: 4,
    defensiveLine: 3,
    pressingIntensity: 3,
    creativeFreedom: 2,
    timeWasting: 2,
    playOutOfDefence: false,
    workBallIntoBox: false,
    shootOnSight: true,
    hitEarlyCrosses: true,
    counterPress: false,
    counterAttack: true,
    lowBlock: false,
    preventShortGkDistribution: false,
    offsideTrap: false,
    runAtDefence: true,
    overlapUnderlap: false,
    modAtt: 2,
    modMid: -2,
    modDef: 0,
  },
};

export const DEFAULT_CUSTOM_CUPS: Record<string, CustomCupTemplate> = {
  champions_cup: {
    id: 'champions_cup',
    name: 'Continental Champions Cup',
    shortName: 'CCC',
    description: 'Premier continental championship gathering the top 2 clubs from every league in an elite group and knockout format.',
    reputation: 5.0,
    color: '#3B82F6',
    frequency: 'ANNUAL',
    qualificationType: 'TOP_N_PER_LEAGUE',
    targetTeamsCount: 12,
    topNPerLeague: 2,
    seeding: 'LEAGUE_POS',
    formatType: 'GROUP_STAGE_THEN_KNOCKOUT',
    groupCount: 4,
    teamsPerGroup: 3,
    groupLegs: 1,
    advancingPerGroup: 1,
    tiebreaker: 'GD',
    knockoutLegs: 'SINGLE_LEG',
    extraTimeRule: 'EXTRA_TIME_AND_PENS',
    awayGoalsRule: false,
    neutralFinal: true,
    hasThirdPlacePlayoff: false,
    maxSubs: 5,
    extraSubInET: true,
    prizeMoneyWinnerMln: 100,
    prizeMoneyRunnerUpMln: 50,
  },
  club_world_cup: {
    id: 'club_world_cup',
    name: 'Club World Cup',
    shortName: 'CWC',
    description: 'Quadrennial global tournament bringing together the greatest football powerhouses from around the world.',
    reputation: 4.8,
    color: '#F59E0B',
    frequency: 'QUADRENNIAL',
    qualificationType: 'ALL_CLUBS',
    targetTeamsCount: 96,
    seeding: 'REPUTATION',
    formatType: 'GROUP_STAGE_THEN_KNOCKOUT',
    groupCount: 16,
    teamsPerGroup: 6,
    groupLegs: 1,
    advancingPerGroup: 2,
    tiebreaker: 'GD',
    knockoutLegs: 'SINGLE_LEG',
    extraTimeRule: 'EXTRA_TIME_AND_PENS',
    awayGoalsRule: false,
    neutralFinal: true,
    hasThirdPlacePlayoff: true,
    maxSubs: 5,
    extraSubInET: true,
    prizeMoneyWinnerMln: 150,
    prizeMoneyRunnerUpMln: 75,
  },
  super_cup: {
    id: 'super_cup',
    name: 'Continental Super Cup',
    shortName: 'SUP',
    description: 'Annual four-team tournament featuring reigning champions and top contenders.',
    reputation: 4.2,
    color: '#10B981',
    frequency: 'ANNUAL',
    qualificationType: 'LEAGUE_CHAMPIONS_ONLY',
    targetTeamsCount: 4,
    seeding: 'REPUTATION',
    formatType: 'KNOCKOUT_ONLY',
    knockoutLegs: 'SINGLE_LEG',
    extraTimeRule: 'EXTRA_TIME_AND_PENS',
    awayGoalsRule: false,
    neutralFinal: true,
    hasThirdPlacePlayoff: false,
    maxSubs: 5,
    extraSubInET: true,
    prizeMoneyWinnerMln: 30,
    prizeMoneyRunnerUpMln: 15,
  },
  fa_trophy: {
    id: 'fa_trophy',
    name: 'Association Cup of Nations',
    shortName: 'FAC',
    description: 'Traditional open knockout tournament with high drama, extra time, and penalty shootouts.',
    reputation: 4.0,
    color: '#EC4899',
    frequency: 'ANNUAL',
    qualificationType: 'TOP_N_TOTAL_BY_REP',
    targetTeamsCount: 32,
    seeding: 'UNSEEDED',
    formatType: 'KNOCKOUT_ONLY',
    knockoutLegs: 'SINGLE_LEG',
    extraTimeRule: 'EXTRA_TIME_AND_PENS',
    awayGoalsRule: false,
    neutralFinal: true,
    hasThirdPlacePlayoff: false,
    maxSubs: 5,
    extraSubInET: true,
    prizeMoneyWinnerMln: 40,
    prizeMoneyRunnerUpMln: 20,
  },
};

/**
 * Creates a default CustomDatabase mirroring the built-in GCFF universe (6 leagues, 96 clubs, default tactics).
 */
export function getDefaultCustomDatabase(): CustomDatabase {
  const leagues: Record<string, CustomLeagueTemplate> = {};
  const rng = new RNG(42);

  const styleKeys = Object.keys(STYLE_FORMS);
  const colorKeys = Object.keys(CLUB_COLORS);

  for (const [lgCode, lgData] of Object.entries(LEAGUES_CLUBS)) {
    const clubs: Record<string, CustomClubTemplate> = {};

    for (const [cname, rep] of lgData.clubs) {
      const style = rng.choice(styleKeys);
      const forms = STYLE_FORMS[style] || { in: '4-3-3', out: '4-4-2' };
      const [primary, secondary] = rng.sample(colorKeys, 2);
      const clubId = `${lgCode}_${cname.replace(/ /g, '')}`;
      const baseName = cname.split(' ')[0];
      const suffix = rng.choice(STADIUM_NAMES);
      const capacity = Math.floor(Math.max(15000, Math.min(85000, rng.gauss(14000 + rep * 9500, 9000))));

      clubs[cname] = {
        id: clubId,
        name: cname,
        short_name: cname.slice(0, 3).toUpperCase(),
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
            tactic_bonus: { att: 0, mid: 0, def: 0 },
            tactical_dna: deriveManagerTacticalDNA(style, forms.in, mStyle),
            adaptability: Math.max(1, Math.min(20, Math.round(rng.gauss(7.5 + rep * 1.6, 3.2)))),
          };
        })(),
        academy_rating: Math.round(Math.min(1.0, Math.max(0.2, rep / 5.0)) * 100) / 100,
        colors: {
          primary: CLUB_COLORS[primary][0],
          secondary: CLUB_COLORS[secondary][0],
        },
        morale: 75.0,
        squad_size: 20,
        players: [],
      };
    }

    leagues[lgCode] = {
      code: lgCode,
      name: lgData.name,
      country: LEAGUE_NATION_MAP[lgCode] || 'International',
      reputation: 4.5,
      tier: 1,
      clubs,
    };
  }

  // Build standard formations map
  const formations: Record<string, CustomFormation> = {};
  for (const [fname, slots] of Object.entries(FORMATIONS)) {
    const coords = DEFAULT_FORMATION_COORDS[fname] || slots.map((p, idx) => ({
      slotPos: p,
      x: 10 + (idx % 4) * 25,
      y: 20 + Math.floor(idx / 4) * 25,
    }));
    formations[fname] = {
      name: fname,
      slots: coords,
    };
  }

  return {
    id: 'db_gcff_default',
    name: 'GCFF Official 96-Club System (Default)',
    description: 'The standard 6-league, 96-club world with Heritage, English, Expensive, German, French, and Spanish top flights.',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    isDefault: true,
    leagues,
    cups: JSON.parse(JSON.stringify(DEFAULT_CUSTOM_CUPS)),
    formations,
    tacticalStyles: { ...DEFAULT_TACTICAL_STYLES },
    freeAgents: [],
  };
}

/**
 * Creates an empty sandbox custom database ready for the user to construct their own leagues and clubs.
 */
export function createBlankCustomDatabase(name: string): CustomDatabase {
  return {
    id: `db_custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim() || 'My Custom Football Database',
    description: 'User-created custom football universe created in Sandbox Mode.',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    isDefault: false,
    leagues: {},
    cups: {
      fa_trophy: { ...DEFAULT_CUSTOM_CUPS.fa_trophy },
    },
    formations: {
      '4-3-3': { name: '4-3-3', slots: DEFAULT_FORMATION_COORDS['4-3-3'] },
      '4-2-3-1': { name: '4-2-3-1', slots: DEFAULT_FORMATION_COORDS['4-2-3-1'] },
      '4-4-2': { name: '4-4-2', slots: DEFAULT_FORMATION_COORDS['4-4-2'] },
    },
    tacticalStyles: { ...DEFAULT_TACTICAL_STYLES },
    freeAgents: [],
  };
}

/**
 * Clones any existing database template into a new custom editable copy.
 */
export function cloneCustomDatabase(source: CustomDatabase, newName: string): CustomDatabase {
  const cloned: CustomDatabase = JSON.parse(JSON.stringify(source));
  cloned.id = `db_custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  cloned.name = newName.trim() || `${source.name} (Copy)`;
  cloned.isDefault = false;
  cloned.cups = JSON.parse(JSON.stringify(source.cups || DEFAULT_CUSTOM_CUPS));
  cloned.createdAt = new Date().toISOString();
  cloned.updatedAt = new Date().toISOString();
  return cloned;
}

/**
 * Auto-balances attributes for a player based on their overall rating and position.
 */
export function calculatePlayerAttributes(
  overall: number,
  position: string,
  role = 'Squad',
  seed?: number
): PlayerAttributes {
  const rng = new RNG(seed ?? Date.now() + Math.random() * 1000);
  const base = clamp(overall, 35, 99);
  const isGk = position === 'GK';
  const isAtt = ['ST', 'LW', 'RW', 'CAM'].includes(position);
  const isDef = ['CB', 'LB', 'RB', 'CDM'].includes(position);
  const isWing = ['LW', 'RW', 'LB', 'RB', 'LM', 'RM'].includes(position);

  const attrs: Record<string, number> = {};
  for (const attr of REQUIRED_ATTRS) {
    let val = base + rng.randint(-3, 3);
    if (isGk) {
      if (['Goalkeeping', 'Punching_Tendency', 'Rushing_Out_Tendency'].includes(attr)) {
        val = base + rng.randint(0, 5);
      } else {
        val = Math.max(20, base - 35 + rng.randint(-5, 5));
      }
    } else {
      if (['Goalkeeping', 'Punching_Tendency', 'Rushing_Out_Tendency'].includes(attr)) {
        val = rng.randint(15, 28);
      } else if (isAtt && ['Finishing', 'Longshots', 'Dribbling', 'Technique'].includes(attr)) {
        val = base + rng.randint(2, 7);
      } else if (isDef && ['Tackling', 'Aggression', 'Heading', 'Jumping_Reach'].includes(attr)) {
        val = base + rng.randint(2, 7);
      } else if (isWing && ['Pace', 'Acceleration', 'Crossing', 'Dribbling'].includes(attr)) {
        val = base + rng.randint(3, 8);
      }
    }
    attrs[attr] = clamp(val, 20, 99);
  }

  return attrs as unknown as PlayerAttributes;
}

const DEFAULT_POSITIONS_20 = [
  'GK', 'GK', 'CB', 'CB', 'CB', 'LB', 'RB', 'CDM', 'CM', 'CM',
  'CAM', 'LW', 'RW', 'ST', 'ST', 'CB', 'CM', 'CAM', 'LW', 'RW',
];

/**
 * Fills out a club roster with balanced, generated players up to targetCount (usually 20).
 */
export function autoFillClubRoster(
  club: CustomClubTemplate,
  targetCount = 20,
  seed?: number,
  homeNation?: string
): void {
  const rng = new RNG(seed ?? Date.now() + Math.random() * 1000);
  const existing = club.players || [];
  if (existing.length >= targetCount) return;

  const neededCount = targetCount - existing.length;
  const existingPositions = new Set(existing.map((p) => p.position));
  const usedNames = new Set(existing.map((p) => p.name));

  // Determine needed positions
  const templateSlots = [...DEFAULT_POSITIONS_20];
  const missingSlots: string[] = [];

  for (const slot of templateSlots) {
    const idx = missingSlots.indexOf(slot);
    if (!existingPositions.has(slot) || idx !== -1) {
      missingSlots.push(slot);
    }
  }

  for (let i = 0; i < neededCount; i++) {
    const pos = missingSlots[i] || templateSlots[i % templateSlots.length] || 'CM';
    const baseOvr = Math.round(clamp(club.reputation * 14 + 10 + rng.randint(-3, 3), 50, 90));
    const potBonus = rng.randint(2, 8);
    const age = rng.randint(18, 30);
    const [name, nat] = pickNameWithNationality(usedNames, rng, homeNation, Boolean(homeNation && rng.random() < 0.55));
    const id = `${club.id}_AUTO_${Date.now()}_${i + 1}`;
    const role = i === 0 && club.reputation >= 4.0 ? 'Star' : i < 4 ? 'Starting' : 'Squad';
    const attrs = calculatePlayerAttributes(baseOvr, pos, role, rng.randint(1, 999999));
    const traits = pos === 'GK' ? [rng.choice(GK_TRAITS)] : [rng.choice(OUTFIELD_TRAITS)];

    club.players.push({
      id,
      name,
      shortName: name.split(' ').pop(),
      nationality: nat,
      position: pos,
      squad_role: role,
      overall: baseOvr,
      potential: Math.min(99, baseOvr + potBonus),
      age,
      height_cm: rng.randint(172, 192),
      preferred_foot: rng.choice(['Right', 'Left', 'Both']),
      contract_years_remaining: rng.randint(1, 4),
      market_value: marketValue(baseOvr, baseOvr + potBonus, age, role),
      traits,
      attributes: attrs,
    });
  }
}

/**
 * Converts any CustomDatabase into a pristine, simulation-ready StateFile.
 */
export function generateWorldFromDatabase(
  customDb: CustomDatabase,
  season = 2026,
  seed?: number | null
): StateFile {
  const rng = new RNG(seed);

  // Register custom formations & tactical styles and serialize onto StateFile for Web Worker parity
  const customFormationsMap: Record<string, string[]> = {};
  for (const [fname, form] of Object.entries(customDb.formations || {})) {
    const slots = form.slots.map((s) => s.slotPos);
    registerCustomFormation(fname, slots);
    customFormationsMap[fname] = slots;
  }
  const customStylesMap: NonNullable<StateFile['custom_tactical_styles']> = {};
  for (const [sname, style] of Object.entries(customDb.tacticalStyles || {})) {
    const modSpec = { att: style.modAtt, mid: style.modMid, def: style.modDef, in: '4-3-3', out: '4-4-2' };
    registerCustomTacticalStyle(sname, { att: style.modAtt, mid: style.modMid, def: style.modDef }, { in: '4-3-3', out: '4-4-2' });
    customStylesMap[sname] = modSpec;
  }

  const playersDb: Record<string, LeagueEntry> = {};
  const clubHistories: Record<string, Record<string, Record<string, number>>> = {};

  for (const [lgCode, lgTemplate] of Object.entries(customDb.leagues)) {
    playersDb[lgCode] = { name: lgTemplate.name, clubs: {} };
    clubHistories[lgCode] = {};
    const homeNation = lgTemplate.country && lgTemplate.country !== 'International'
      ? lgTemplate.country
      : LEAGUE_NATION_MAP[lgCode];

    for (const [cname, cTemplate] of Object.entries(lgTemplate.clubs)) {
      const clubCopy: CustomClubTemplate = JSON.parse(JSON.stringify(cTemplate));
      if (!clubCopy.players || clubCopy.players.length < 18) {
        autoFillClubRoster(clubCopy, 20, rng.randint(1, 999999), homeNation);
      }

      const livePlayers: Player[] = clubCopy.players.map((p, idx) => {
        const ovr = p.overall || 75;
        const resolvedNat = normalizeNationality(
          p.nationality || homeNation,
          lgCode,
          p.name || `${clubCopy.id}_${idx}`
        );
        return {
          id: p.id || `${clubCopy.id}_P${String(idx + 1).padStart(2, '0')}`,
          name: p.name,
          nationality: resolvedNat,
          position: p.position || 'CM',
          squad_role: p.squad_role || 'Squad',
          overall: ovr,
          peak_overall: ovr,
          peak_overall_year: season,
          peak_club: cname,
          potential: p.potential || Math.min(99, ovr + 4),
          age: p.age || 24,
          height_cm: p.height_cm || 182,
          preferred_foot: p.preferred_foot || 'Right',
          attributes: p.attributes || calculatePlayerAttributes(ovr, p.position || 'CM'),
          traits: p.traits || [],
          contract_years_remaining: p.contract_years_remaining || 3,
          market_value: p.market_value || marketValue(ovr, p.potential || 79, p.age || 24, p.squad_role || 'Squad'),
          career_stats: blankCareerStats(),
          season_stats: blankSeasonStats(),
          internationalRetired: false,
          seasonInternationalStats: blankSeasonInternationalStats(),
          internationalStats: blankCareerInternationalStats(),
        };
      });

      const trophies: ClubTrophies = {
        ...blankClubTrophies(),
        ...(clubCopy.trophies || {}),
        custom_cups_titles: { ...(clubCopy.trophies?.custom_cups_titles || {}) },
      };

      const liveClub: Club = {
        id: clubCopy.id || `${lgCode}_${cname.replace(/ /g, '')}`,
        reputation: clubCopy.reputation || 3.5,
        playing_style: clubCopy.playing_style || 'Balanced',
        in_possession_formation: clubCopy.in_possession_formation || '4-3-3',
        out_of_possession_formation: clubCopy.out_of_possession_formation || '4-4-2',
        stadium: clubCopy.stadium || { name: `${cname} Stadium`, capacity: 40000 },
        manager: {
          name: clubCopy.manager?.name || 'Head Coach',
          age: clubCopy.manager?.age || 50,
          preferred_style: clubCopy.manager?.preferred_style || clubCopy.playing_style || 'Balanced',
          tactic_bonus: clubCopy.manager?.tactic_bonus || { att: 0, mid: 0, def: 0 },
          tactical_dna:
            clubCopy.manager?.tactical_dna ||
            deriveManagerTacticalDNA(
              clubCopy.playing_style || 'Balanced',
              clubCopy.in_possession_formation || '4-3-3',
              clubCopy.manager?.preferred_style
            ),
          adaptability:
            clubCopy.manager?.adaptability ??
            computeDeterministicAdaptability(
              clubCopy.manager?.name || cname,
              clubCopy.reputation || 3.5,
              clubCopy.manager?.preferred_style
            ),
        },
        academy_rating: clubCopy.academy_rating ?? 0.7,
        colors: clubCopy.colors || { primary: '#1E293B', secondary: '#F8FAFC' },
        trophies,
        squad_size: livePlayers.length,
        morale: clubCopy.morale ?? 75.0,
        players: livePlayers,
      };

      playersDb[lgCode].clubs[cname] = liveClub;
      clubHistories[lgCode][cname] = {};
    }
  }

  return {
    meta: {
      year: season,
      generated: new Date().toISOString(),
    },
    players: playersDb,
    records: {},
    history: [],
    retired_players: [],
    club_histories: clubHistories,
    cups: JSON.parse(JSON.stringify(customDb.cups || {})),
    custom_formations: customFormationsMap,
    custom_tactical_styles: customStylesMap,
    nations: createInitialNationsMap(season, rng),
    international_cycle: null,
  };
}

/**
 * Validates a CustomDatabase and returns actionable error & warning messages.
 */
export function validateCustomDatabase(customDb: CustomDatabase): {
  valid: boolean;
  warnings: string[];
  errors: string[];
  stats: {
    leagues: number;
    clubs: number;
    players: number;
    formations: number;
    styles: number;
    cups: number;
  };
} {
  const warnings: string[] = [];
  const errors: string[] = [];
  const leaguesCount = Object.keys(customDb.leagues || {}).length;
  let clubsCount = 0;
  let playersCount = 0;

  if (leaguesCount === 0) {
    errors.push('Database contains no leagues. Create at least 1 league to simulate.');
  }

  for (const [lgCode, lg] of Object.entries(customDb.leagues || {})) {
    const clubsInLg = Object.keys(lg.clubs || {}).length;
    clubsCount += clubsInLg;
    if (clubsInLg < 2) {
      warnings.push(`League "${lg.name}" (${lgCode}) has only ${clubsInLg} club. Round-robin schedules recommend 4+ clubs.`);
    }
    const expectedNation = LEAGUE_NATION_MAP[lgCode];
    if (expectedNation && lg.country && lg.country !== expectedNation && lg.country !== 'International') {
      warnings.push(
        `League "${lgCode}" maps domestically to ${expectedNation} for international selection, but its country is set to "${lg.country}".`
      );
    }

    for (const [cname, club] of Object.entries(lg.clubs || {})) {
      const pCount = (club.players || []).length;
      playersCount += pCount;
      if (pCount === 0) {
        warnings.push(`Club "${cname}" has 0 players. 20 balanced squad players will be auto-generated when launching a world.`);
      } else if (pCount < 11) {
        warnings.push(`Club "${cname}" has only ${pCount} players. Squad will be auto-filled to 20 on world launch.`);
      }
      const hasGk = (club.players || []).some((p) => p.position === 'GK');
      if (pCount > 0 && !hasGk) {
        warnings.push(`Club "${cname}" has no Goalkeeper (GK). An emergency keeper will be created.`);
      }
    }
  }

  if (playersCount > 0) {
    const natCounts: Record<string, number> = {};
    for (const lg of Object.values(customDb.leagues || {})) {
      for (const c of Object.values(lg.clubs || {})) {
        for (const p of c.players || []) {
          const n = normalizeNationality(p.nationality);
          natCounts[n] = (natCounts[n] || 0) + 1;
        }
      }
    }
    const thinNations = ALL_32_NATION_NAMES.filter((n) => (natCounts[n] || 0) < 25).length;
    if (thinNations > 0) {
      warnings.push(
        `${thinNations} of 32 national teams currently have fewer than 25 club-based players and will receive automatic domestic reserve call-ups during international windows.`
      );
    }
  }

  const cupsCount = Object.keys(customDb.cups || {}).length;
  for (const cup of Object.values(customDb.cups || {})) {
    if (cup.qualificationType === 'SPECIFIC_LEAGUES' && (!cup.eligibleLeagueCodes || cup.eligibleLeagueCodes.length === 0)) {
      warnings.push(`Cup "${cup.name}" uses Specific Leagues qualification with no leagues selected.`);
    }
    if (cup.qualificationType === 'MANUAL_CLUBS' && (!cup.manualClubNames || cup.manualClubNames.length < 2)) {
      warnings.push(`Cup "${cup.name}" uses Manual Clubs qualification with fewer than 2 teams selected.`);
    }
  }

  const formationsCount = Object.keys(customDb.formations || {}).length;
  const stylesCount = Object.keys(customDb.tacticalStyles || {}).length;

  return {
    valid: errors.length === 0,
    warnings,
    errors,
    stats: {
      leagues: leaguesCount,
      clubs: clubsCount,
      players: playersCount,
      formations: formationsCount,
      styles: stylesCount,
      cups: cupsCount,
    },
  };
}
