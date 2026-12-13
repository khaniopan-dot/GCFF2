import { loadSeasonBundle } from '../storage/db';
import { getLeagueTier } from '../engine/constants';
import {
  extractAllMatchesFromDb,
  type NormalizedSeasonMatch,
} from './worldAnalytics';
import type {
  GoalType,
  MatchesDatabase,
  MatchResult,
  StateFile,
} from '../types/gcff';

export type MatchScopeMode = 'all_seasons' | 'current_season' | 'year_range';

export type MatchCompFilter =
  | 'ALL'
  | 'league'
  | 'domestic_cup'
  | 'champions'
  | 'second_champions'
  | 'cup'
  | 'world_cup'
  | 'nations_league'
  | 'allover_league'
  | 'custom'
  | 'friendly';

export type MatchPresetId =
  | 'all_classics'
  | 'crazy_comebacks'
  | 'heartbreak_heroics'
  | 'late_drama'
  | 'solo_carry'
  | 'et_pens_epics'
  | 'chaotic_thrillers'
  | 'big_stage_ko'
  | 'all_matches';

export type MatchStoryFilter =
  | 'ALL'
  | 'comeback_win'
  | 'comeback_any'
  | 'crazy_comeback_2'
  | 'lead_swings'
  | 'late_drama'
  | 'et_or_pens'
  | 'pens_only'
  | 'high_scoring_close'
  | 'red_card_drama'
  | 'xg_heist'
  | 'hattrick';

export type PlayerTrailingAction =
  | 'any'
  | 'scored_while_trailing'
  | 'scored_equalizer'
  | 'scored_2_while_trailing_or_eq'
  | 'late_goal'
  | 'scored_winner';

export type PlayerTeamOutcomeFilter =
  | 'any'
  | 'won'
  | 'comeback_win'
  | 'lost'
  | 'heroic_loss_et_pens'
  | 'lost_et_pens'
  | 'won_et_pens'
  | 'drew';

export type PlayerCarryFilter =
  | 'any'
  | 'carry_50_goals'
  | 'heavy_carry_65_ga'
  | 'all_team_goals';

export type MatchSortMode =
  | 'classic_score'
  | 'comeback_depth'
  | 'late_drama'
  | 'player_impact'
  | 'total_goals'
  | 'margin_asc'
  | 'margin_desc'
  | 'total_xg'
  | 'season_desc'
  | 'season_asc';

export interface PlayerConditionFilter {
  playerQuery: string;
  minGoals: number;
  minAssists: number;
  minGa: number;
  minRating: number;
  minTeamTrailing: number;
  trailingAction: PlayerTrailingAction;
  carryMode: PlayerCarryFilter;
  teamOutcome: PlayerTeamOutcomeFilter;
  motmOnly: boolean;
  spectacleGoalOnly: boolean;
}

export interface MatchSearchQuery {
  presetId: MatchPresetId;
  teamQuery: string;
  opponentQuery: string;
  competition: MatchCompFilter;
  tier: 'ALL' | '1' | '2' | 'INTL';
  stageMode: 'ALL' | 'FINAL' | 'SF' | 'KO_ONLY' | 'GROUP_ONLY';
  stageText: string;
  storyFilter: MatchStoryFilter;
  minComeback: number;
  minGoals: number | null;
  maxMargin: number | null;
  excludeBlowouts: boolean;
  includeFriendlies: boolean;
  playerCond: PlayerConditionFilter;
  sortBy: MatchSortMode;
}

export interface PlayerMatchHeroics {
  name: string;
  side: 'H' | 'A';
  goals: number;
  assists: number;
  ga: number;
  rating: number | null;
  isMotm: boolean;
  goalsWhileTrailing: number;
  goalsAfterTrailingBy2: number;
  goalsAfterTrailingBy3: number;
  equalizersScored: number;
  goAheadGoals: number;
  scoredWinner: boolean;
  lateGoals: number;
  etGoals: number;
  maxTeamDeficit: number;
  teamGoals: number;
  teamGoalShare: number;
  teamGaShare: number;
  teamOutcome: 'won' | 'won_et_pens' | 'drew' | 'lost' | 'lost_et_pens';
  spectacleGoals: number;
  goalMinutes: number[];
  goalTypes: GoalType[];
  carryScore: number;
}

export interface MatchStorySummary {
  winnerSide: 'H' | 'A' | 'D';
  maxHomeDeficit: number;
  maxAwayDeficit: number;
  comebackWinDeficit: number;
  comebackNonLossDeficit: number;
  leadChanges: number;
  equalizersCount: number;
  wentET: boolean;
  decidedInET: boolean;
  decidedOnPens: boolean;
  latestGoalMinute: number;
  lateEqualizerMinute: number | null;
  lateWinnerMinute: number | null;
  hasLateDrama: boolean;
  redCards: number;
  redCardOvercome: boolean;
  isXgHeist: boolean;
  hasHattrick: boolean;
  spectacleGoals: number;
  isBlowout: boolean;
  isCloseThriller: boolean;
  classicBaseScore: number;
  storyTags: string[];
  playerPerfMap: Map<string, PlayerMatchHeroics>;
}

export interface IndexedArchiveMatch {
  key: string;
  year: number;
  compKind: NormalizedSeasonMatch['compKind'] | 'friendly';
  compLabel: string;
  stage: string;
  isKnockout: boolean;
  isInternational: boolean;
  home: string;
  away: string;
  match: MatchResult;
  story: MatchStorySummary;
}

export interface MatchSearchHit {
  entry: IndexedArchiveMatch;
  classicScore: number;
  spotlightPlayer: PlayerMatchHeroics | null;
}

const SPECTACLE_GOAL_TYPES = new Set<GoalType>([
  'Bicycle Kick',
  'Acrobatic',
  'Direct Corner',
  'Solo Run',
  'Volley',
  'Long Shot',
  'Chip',
  'Curler',
  'Free Kick',
]);

const INTL_COMP_KINDS = new Set(['world_cup', 'nations_league', 'allover_league']);

function normStr(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function inferIsKnockout(compKind: IndexedArchiveMatch['compKind'], stage: string, m: MatchResult): boolean {
  if (m.winner || m.et || m.pens) return true;
  if (compKind === 'league' || compKind === 'friendly') return false;
  if (compKind === 'domestic_cup') return true;
  const s = stage.toLowerCase();
  if (s.includes('group') || s.startsWith('grp ') || s.startsWith('league ') || s.startsWith('mw ')) {
    return false;
  }
  return (
    s.includes('final') ||
    s.includes('sf') ||
    s.includes('qf') ||
    s.includes('r16') ||
    s.includes('r32') ||
    s.includes('r64') ||
    s.includes('3rd') ||
    s.includes('semi') ||
    s.includes('round')
  );
}

const storyWeakCache = new WeakMap<MatchResult, MatchStorySummary>();

export function analyzeMatchStory(
  m: MatchResult,
  stageHint = '',
  isKnockoutHint = false
): MatchStorySummary {
  const cached = storyWeakCache.get(m);
  if (cached) return cached;

  const hg = m.hg;
  const ag = m.ag;
  const margin = Math.abs(hg - ag);
  const totalGoals = hg + ag;

  let winnerSide: 'H' | 'A' | 'D' = 'D';
  if (m.winner) {
    winnerSide = m.winner === m.h ? 'H' : m.winner === m.a ? 'A' : 'D';
  } else if (hg > ag) {
    winnerSide = 'H';
  } else if (ag > hg) {
    winnerSide = 'A';
  } else if (m.pens) {
    winnerSide = m.pens.H > m.pens.A ? 'H' : m.pens.A > m.pens.H ? 'A' : 'D';
  }

  const eventsSorted = [...(m.ev || [])].sort((a, b) => a[0] - b[0]);
  const goalEvents: Array<[number, 'H' | 'A', string, string | null, GoalType?]> = [];
  let redCards = 0;
  let redHomeMin: number | null = null;
  let redAwayMin: number | null = null;
  const sideHints = new Map<string, 'H' | 'A'>();

  for (const ev of eventsSorted) {
    if (ev[1] === 'G') {
      goalEvents.push([ev[0], ev[2], ev[3], ev[4], ev[5]]);
      sideHints.set(ev[3], ev[2]);
      if (ev[4]) sideHints.set(ev[4], ev[2]);
    } else if (ev[1] === 'R') {
      redCards += 1;
      sideHints.set(ev[3], ev[2]);
      if (ev[2] === 'H' && redHomeMin === null) redHomeMin = ev[0];
      if (ev[2] === 'A' && redAwayMin === null) redAwayMin = ev[0];
    } else if (ev[1] === 'Y' || ev[1] === 'I') {
      sideHints.set(ev[3], ev[2]);
    } else if (ev[1] === 'S') {
      sideHints.set(ev[3], ev[2]);
      sideHints.set(ev[4], ev[2]);
    }
  }

  let curH = 0;
  let curA = 0;
  let maxHomeDeficit = 0;
  let maxAwayDeficit = 0;
  let lastNonTiedLeader: 'H' | 'A' | null = null;
  let leadChanges = 0;
  let equalizersCount = 0;
  let lateEqualizerMinute: number | null = null;
  let latestGoalMinute = 0;
  let spectacleGoals = 0;
  let wentET = Boolean(m.et);

  // Decisive regular/ET winner goal index (scoreline winner after final play)
  let winningGoalIdx = -1;
  if (hg !== ag) {
    const winSideGoalScore = hg > ag ? 'H' : 'A';
    const targetDecisiveGoalCount = (winSideGoalScore === 'H' ? ag : hg) + 1;
    let runningWinGoals = 0;
    for (let i = 0; i < goalEvents.length; i++) {
      if (goalEvents[i][1] === winSideGoalScore) {
        runningWinGoals++;
        if (runningWinGoals === targetDecisiveGoalCount) {
          winningGoalIdx = i;
          break;
        }
      }
    }
  }
  const lateWinnerMinute =
    winningGoalIdx >= 0 && goalEvents[winningGoalIdx][0] >= 85
      ? goalEvents[winningGoalIdx][0]
      : null;

  interface TempPerf {
    name: string;
    side: 'H' | 'A';
    goals: number;
    assists: number;
    goalsWhileTrailing: number;
    goalsAfterTrailingBy2: number;
    goalsAfterTrailingBy3: number;
    equalizersScored: number;
    goAheadGoals: number;
    scoredWinner: boolean;
    lateGoals: number;
    etGoals: number;
    spectacleGoals: number;
    goalMinutes: number[];
    goalTypes: GoalType[];
  }

  const tempPerfs = new Map<string, TempPerf>();
  const ensurePerf = (name: string, side: 'H' | 'A'): TempPerf => {
    let p = tempPerfs.get(name);
    if (!p) {
      p = {
        name,
        side,
        goals: 0,
        assists: 0,
        goalsWhileTrailing: 0,
        goalsAfterTrailingBy2: 0,
        goalsAfterTrailingBy3: 0,
        equalizersScored: 0,
        goAheadGoals: 0,
        scoredWinner: false,
        lateGoals: 0,
        etGoals: 0,
        spectacleGoals: 0,
        goalMinutes: [],
        goalTypes: [],
      };
      tempPerfs.set(name, p);
    }
    return p;
  };

  for (let i = 0; i < goalEvents.length; i++) {
    const [minute, side, scorer, assist, goalType] = goalEvents[i];
    if (minute > latestGoalMinute) latestGoalMinute = minute;
    if (minute > 90) wentET = true;

    const teamBefore = side === 'H' ? curH : curA;
    const oppBefore = side === 'H' ? curA : curH;
    const deficitBefore = oppBefore - teamBefore;

    if (side === 'H') curH++;
    else curA++;

    const teamAfter = side === 'H' ? curH : curA;
    const oppAfter = side === 'H' ? curA : curH;

    if (curA - curH > maxHomeDeficit) maxHomeDeficit = curA - curH;
    if (curH - curA > maxAwayDeficit) maxAwayDeficit = curH - curA;

    const wasEqualizer = teamAfter === oppAfter;
    const wasGoAhead = teamBefore <= oppBefore && teamAfter > oppAfter;

    if (wasEqualizer) {
      equalizersCount++;
      if (minute >= 80) {
        lateEqualizerMinute = minute;
      }
    }

    const leaderNow: 'H' | 'A' | 'T' = curH > curA ? 'H' : curA > curH ? 'A' : 'T';
    if (leaderNow !== 'T') {
      if (lastNonTiedLeader !== null && lastNonTiedLeader !== leaderNow) {
        leadChanges++;
      }
      lastNonTiedLeader = leaderNow;
    }

    const isSpec = Boolean(goalType && SPECTACLE_GOAL_TYPES.has(goalType));
    if (isSpec) spectacleGoals++;

    const sp = ensurePerf(scorer, side);
    sp.goals++;
    sp.goalMinutes.push(minute);
    if (goalType) sp.goalTypes.push(goalType);
    if (deficitBefore > 0) sp.goalsWhileTrailing++;
    if (deficitBefore >= 2) sp.goalsAfterTrailingBy2++;
    if (deficitBefore >= 3) sp.goalsAfterTrailingBy3++;
    if (wasEqualizer) sp.equalizersScored++;
    if (wasGoAhead) sp.goAheadGoals++;
    if (i === winningGoalIdx) sp.scoredWinner = true;
    if (minute >= 80) sp.lateGoals++;
    if (minute > 90) sp.etGoals++;
    if (isSpec) sp.spectacleGoals++;

    if (assist) {
      const ap = ensurePerf(assist, side);
      ap.assists++;
    }
  }

  // Also include players from m.ratings & motm even if they didn't score/assist (e.g. dominant 9.4 GK/CM)
  for (const pname of Object.keys(m.ratings || {})) {
    if (!tempPerfs.has(pname)) {
      ensurePerf(pname, sideHints.get(pname) || 'H');
    }
  }
  if (m.motm && !tempPerfs.has(m.motm)) {
    ensurePerf(m.motm, sideHints.get(m.motm) || (winnerSide === 'A' ? 'A' : 'H'));
  }

  const decidedOnPens = Boolean(m.pens);
  const decidedInET = wentET && !decidedOnPens && hg !== ag;

  let comebackWinDeficit = 0;
  let comebackNonLossDeficit = 0;
  if (winnerSide === 'H') {
    comebackWinDeficit = maxHomeDeficit;
    comebackNonLossDeficit = maxHomeDeficit;
  } else if (winnerSide === 'A') {
    comebackWinDeficit = maxAwayDeficit;
    comebackNonLossDeficit = maxAwayDeficit;
  } else {
    // Draw: if a side trailed by 2+ and forced a draw
    comebackNonLossDeficit = Math.max(maxHomeDeficit, maxAwayDeficit);
  }

  const redCardOvercome =
    (redHomeMin !== null && (winnerSide === 'H' || (winnerSide === 'D' && hg === ag))) ||
    (redAwayMin !== null && (winnerSide === 'A' || (winnerSide === 'D' && hg === ag)));

  const hXg = m.xg?.[0] || 0;
  const aXg = m.xg?.[1] || 0;
  const isXgHeist =
    (winnerSide === 'H' && aXg - hXg >= 1.15) ||
    (winnerSide === 'A' && hXg - aXg >= 1.15);

  const hasLateDrama =
    lateEqualizerMinute !== null ||
    lateWinnerMinute !== null ||
    (wentET && goalEvents.some((g) => g[0] >= 105));

  const isBlowout = (margin >= 4 && Math.min(hg, ag) <= 1) || margin >= 5;
  const isCloseThriller =
    margin <= 2 && totalGoals >= 4 && Math.min(hg, ag) >= 2;

  let maxPlayerGoals = 0;
  const playerPerfMap = new Map<string, PlayerMatchHeroics>();
  for (const tp of tempPerfs.values()) {
    if (tp.goals > maxPlayerGoals) maxPlayerGoals = tp.goals;
    const teamGoals = tp.side === 'H' ? hg : ag;
    const teamDeficit = tp.side === 'H' ? maxHomeDeficit : maxAwayDeficit;
    const ga = tp.goals + tp.assists;
    const rating = m.ratings?.[tp.name] ?? null;
    const isMotm = m.motm === tp.name;

    let teamOutcome: PlayerMatchHeroics['teamOutcome'] = 'drew';
    if (winnerSide === tp.side) {
      teamOutcome = decidedOnPens || decidedInET ? 'won_et_pens' : 'won';
    } else if (winnerSide !== 'D') {
      teamOutcome = decidedOnPens || decidedInET ? 'lost_et_pens' : 'lost';
    }

    const teamGoalShare = teamGoals > 0 ? tp.goals / teamGoals : 0;
    const teamGaShare = teamGoals > 0 ? Math.min(1.5, ga / teamGoals) : 0;

    // Concrete impact ranking metric for Spotlight & Carry sorting
    const carryScore =
      tp.goals * 16 +
      tp.assists * 9 +
      tp.equalizersScored * 14 +
      tp.goalsAfterTrailingBy2 * 15 +
      tp.goalsWhileTrailing * 7 +
      tp.etGoals * 6 +
      (tp.scoredWinner ? 12 : 0) +
      (isMotm ? 8 : 0) +
      teamGoalShare * 18 +
      (rating ?? 6.5) * 2;

    playerPerfMap.set(tp.name, {
      name: tp.name,
      side: tp.side,
      goals: tp.goals,
      assists: tp.assists,
      ga,
      rating,
      isMotm,
      goalsWhileTrailing: tp.goalsWhileTrailing,
      goalsAfterTrailingBy2: tp.goalsAfterTrailingBy2,
      goalsAfterTrailingBy3: tp.goalsAfterTrailingBy3,
      equalizersScored: tp.equalizersScored,
      goAheadGoals: tp.goAheadGoals,
      scoredWinner: tp.scoredWinner,
      lateGoals: tp.lateGoals,
      etGoals: tp.etGoals,
      maxTeamDeficit: teamDeficit,
      teamGoals,
      teamGoalShare,
      teamGaShare,
      teamOutcome,
      spectacleGoals: tp.spectacleGoals,
      goalMinutes: tp.goalMinutes,
      goalTypes: tp.goalTypes,
      carryScore,
    });
  }

  const hasHattrick = maxPlayerGoals >= 3;

  // Compute balanced Classic Match priority score (rewards drama & comebacks, penalizes blowouts)
  let classicBaseScore = 0;
  classicBaseScore += comebackWinDeficit * 26;
  if (comebackNonLossDeficit > comebackWinDeficit) {
    classicBaseScore += comebackNonLossDeficit * 18;
  }
  classicBaseScore += Math.min(4, leadChanges) * 15;
  classicBaseScore += Math.min(4, equalizersCount) * 7;
  if (wentET) classicBaseScore += 18;
  if (decidedOnPens) classicBaseScore += 20;
  if (lateEqualizerMinute !== null) {
    classicBaseScore += lateEqualizerMinute >= 90 ? 24 : 16;
  }
  if (lateWinnerMinute !== null) {
    classicBaseScore += lateWinnerMinute >= 90 ? 26 : 18;
  }
  if (isCloseThriller) {
    classicBaseScore += 14 + Math.min(hg, ag) * 6 + Math.min(10, totalGoals) * 2;
  } else if (margin <= 1 && totalGoals >= 2) {
    classicBaseScore += 8 + totalGoals * 1.5;
  }
  if (redCardOvercome) classicBaseScore += 16;
  if (isXgHeist) classicBaseScore += 10;
  if (hasHattrick && margin <= 2) classicBaseScore += 16;
  else if (maxPlayerGoals >= 4 && margin <= 3) classicBaseScore += 20;
  classicBaseScore += Math.min(15, spectacleGoals * 5);
  if (m.isDerby) classicBaseScore += 12;

  const stLower = stageHint.toLowerCase();
  if (stLower.includes('final') && !stLower.includes('semi') && !stLower.includes('quarter')) {
    classicBaseScore += 24;
  } else if (stLower.includes('sf') || stLower.includes('semi')) {
    classicBaseScore += 15;
  } else if (isKnockoutHint) {
    classicBaseScore += 8;
  }

  if (isBlowout) {
    classicBaseScore -= 40 + (margin - 3) * 8;
  } else if (totalGoals === 0 && !decidedOnPens) {
    classicBaseScore -= 12;
  }

  // Factual story tags (rendered as clean unboxed text separated by ·)
  const storyTags: string[] = [];
  if (comebackWinDeficit >= 2) {
    storyTags.push(`${comebackWinDeficit}-goal comeback win`);
  } else if (comebackNonLossDeficit >= 2) {
    storyTags.push(`Recovered ${comebackNonLossDeficit}-goal deficit`);
  } else if (comebackWinDeficit === 1) {
    storyTags.push('Comeback win');
  }
  if (leadChanges >= 2) {
    storyTags.push(`${leadChanges} lead swings`);
  }
  if (lateWinnerMinute !== null) {
    storyTags.push(`${lateWinnerMinute}' winner`);
  } else if (lateEqualizerMinute !== null) {
    storyTags.push(`${lateEqualizerMinute}' equalizer`);
  }
  if (wentET && decidedOnPens) {
    storyTags.push('ET + Pens');
  } else if (decidedOnPens) {
    storyTags.push('Penalties');
  } else if (wentET) {
    storyTags.push('Extra Time');
  }
  if (redCardOvercome) {
    storyTags.push('10-man resilience');
  }
  if (hasHattrick) {
    storyTags.push('Hat-trick');
  }
  if (isXgHeist && storyTags.length < 4) {
    storyTags.push('xG smash-and-grab');
  }

  const summary: MatchStorySummary = {
    winnerSide,
    maxHomeDeficit,
    maxAwayDeficit,
    comebackWinDeficit,
    comebackNonLossDeficit,
    leadChanges,
    equalizersCount,
    wentET,
    decidedInET,
    decidedOnPens,
    latestGoalMinute,
    lateEqualizerMinute,
    lateWinnerMinute,
    hasLateDrama,
    redCards,
    redCardOvercome,
    isXgHeist,
    hasHattrick,
    spectacleGoals,
    isBlowout,
    isCloseThriller,
    classicBaseScore,
    storyTags: storyTags.slice(0, 4),
    playerPerfMap,
  };

  storyWeakCache.set(m, summary);
  return summary;
}

const archiveCacheBySaveYear = new Map<string, IndexedArchiveMatch[]>();
const ARCHIVE_CACHE_MAX_YEARS = 80;

function indexMatchesFromDb(
  matchesDb: MatchesDatabase,
  year: number
): IndexedArchiveMatch[] {
  const normalized = extractAllMatchesFromDb(matchesDb, year);
  const out: IndexedArchiveMatch[] = new Array(normalized.length + (matchesDb.friendlies?.length ? 20 : 0));
  let ptr = 0;

  for (let i = 0; i < normalized.length; i++) {
    const nm = normalized[i];
    const isKnockout = inferIsKnockout(nm.compKind, nm.stage, nm.match);
    const isInternational = INTL_COMP_KINDS.has(nm.compKind);
    out[ptr++] = {
      key: `${year}_${nm.compKind}_${nm.compLabel}_${nm.stage}_${i}`,
      year,
      compKind: nm.compKind,
      compLabel: nm.compLabel,
      stage: nm.stage,
      isKnockout,
      isInternational,
      home: nm.match.h,
      away: nm.match.a,
      match: nm.match,
      story: analyzeMatchStory(nm.match, nm.stage, isKnockout),
    };
  }

  for (const fr of matchesDb.friendlies || []) {
    for (let j = 0; j < (fr.matches || []).length; j++) {
      const m = fr.matches[j];
      const stage = m.stage || `Wk ${fr.week}`;
      out[ptr++] = {
        key: `${year}_friendly_${fr.week}_${j}`,
        year,
        compKind: 'friendly',
        compLabel: m.friendlyLabel || 'Friendly',
        stage,
        isKnockout: false,
        isInternational: false,
        home: m.h,
        away: m.a,
        match: m,
        story: analyzeMatchStory(m, stage, false),
      };
    }
  }

  out.length = ptr;
  return out;
}

export function getCachedArchiveYear(saveId: string | undefined, year: number): IndexedArchiveMatch[] | null {
  const key = `${saveId || 'current'}::${year}`;
  const hit = archiveCacheBySaveYear.get(key);
  if (!hit) return null;
  archiveCacheBySaveYear.delete(key);
  archiveCacheBySaveYear.set(key, hit);
  return hit;
}

function setCachedArchiveYear(saveId: string | undefined, year: number, entries: IndexedArchiveMatch[]): void {
  const key = `${saveId || 'current'}::${year}`;
  if (archiveCacheBySaveYear.has(key)) archiveCacheBySaveYear.delete(key);
  archiveCacheBySaveYear.set(key, entries);
  while (archiveCacheBySaveYear.size > ARCHIVE_CACHE_MAX_YEARS) {
    const oldest = archiveCacheBySaveYear.keys().next().value;
    if (oldest === undefined) break;
    archiveCacheBySaveYear.delete(oldest);
  }
}

export interface ArchiveScanProgress {
  scanned: number;
  total: number;
  currentYear: number;
  totalIndexed: number;
  done: boolean;
}

export async function loadArchiveMatchesForYears(params: {
  saveId?: string;
  targetYears: number[];
  currentYear: number;
  currentMatchesDb: MatchesDatabase | null;
  signal?: AbortSignal;
  onProgress?: (prog: ArchiveScanProgress, accumulated: IndexedArchiveMatch[]) => void;
}): Promise<IndexedArchiveMatch[]> {
  const { saveId, targetYears, currentYear, currentMatchesDb, signal, onProgress } = params;
  const sortedYears = Array.from(new Set(targetYears)).sort((a, b) => b - a);
  const total = Math.max(1, sortedYears.length);
  const collected: IndexedArchiveMatch[] = [];
  const visited = new Set<number>();

  // Always check active in-memory season first for instant feedback
  if (currentMatchesDb && sortedYears.includes(currentYear)) {
    const indexed = indexMatchesFromDb(currentMatchesDb, currentYear);
    setCachedArchiveYear(saveId, currentYear, indexed);
    collected.push(...indexed);
    visited.add(currentYear);
    onProgress?.(
      {
        scanned: visited.size,
        total,
        currentYear,
        totalIndexed: collected.length,
        done: visited.size >= sortedYears.length,
      },
      [...collected]
    );
  }

  let loopCount = 0;
  for (const yr of sortedYears) {
    if (signal?.aborted) break;
    if (visited.has(yr)) continue;

    let yrEntries = getCachedArchiveYear(saveId, yr);
    if (!yrEntries && saveId) {
      const bundle = await loadSeasonBundle(saveId, yr);
      if (signal?.aborted) break;
      if (bundle?.matchesDb) {
        yrEntries = indexMatchesFromDb(bundle.matchesDb, yr);
        setCachedArchiveYear(saveId, yr, yrEntries);
      } else {
        yrEntries = [];
      }
    }

    visited.add(yr);
    if (yrEntries && yrEntries.length > 0) {
      collected.push(...yrEntries);
    }

    loopCount++;
    const shouldEmit = loopCount % 3 === 0 || visited.size === sortedYears.length;
    if (shouldEmit) {
      onProgress?.(
        {
          scanned: visited.size,
          total,
          currentYear: yr,
          totalIndexed: collected.length,
          done: visited.size >= sortedYears.length,
        },
        [...collected]
      );
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }

  return collected;
}

function matchesPlayerCondition(
  perf: PlayerMatchHeroics,
  cond: PlayerConditionFilter
): boolean {
  if (perf.goals < cond.minGoals) return false;
  if (perf.assists < cond.minAssists) return false;
  if (perf.ga < cond.minGa) return false;
  if (cond.minRating > 0 && (perf.rating ?? 0) < cond.minRating) return false;
  if (cond.motmOnly && !perf.isMotm) return false;
  if (cond.spectacleGoalOnly && perf.spectacleGoals === 0) return false;

  if (cond.minTeamTrailing > 0 && perf.maxTeamDeficit < cond.minTeamTrailing) {
    return false;
  }

  if (cond.trailingAction === 'scored_while_trailing' && perf.goalsWhileTrailing < 1) {
    return false;
  } else if (cond.trailingAction === 'scored_equalizer' && perf.equalizersScored < 1) {
    return false;
  } else if (
    cond.trailingAction === 'scored_2_while_trailing_or_eq' &&
    (perf.goalsWhileTrailing < 2 || (perf.equalizersScored < 1 && perf.goalsAfterTrailingBy2 < 1))
  ) {
    return false;
  } else if (cond.trailingAction === 'late_goal' && perf.lateGoals < 1) {
    return false;
  } else if (cond.trailingAction === 'scored_winner' && !perf.scoredWinner) {
    return false;
  }

  if (cond.carryMode === 'carry_50_goals') {
    if (perf.goals < 2 || perf.teamGoalShare < 0.5) return false;
  } else if (cond.carryMode === 'heavy_carry_65_ga') {
    if (perf.ga < 3 || perf.teamGaShare < 0.65) return false;
  } else if (cond.carryMode === 'all_team_goals') {
    if (perf.goals < 2 || perf.teamGoalShare < 0.99) return false;
  }

  if (cond.teamOutcome === 'won') {
    if (perf.teamOutcome !== 'won' && perf.teamOutcome !== 'won_et_pens') return false;
  } else if (cond.teamOutcome === 'comeback_win') {
    if (
      (perf.teamOutcome !== 'won' && perf.teamOutcome !== 'won_et_pens') ||
      perf.maxTeamDeficit < 1
    ) {
      return false;
    }
  } else if (cond.teamOutcome === 'lost') {
    if (perf.teamOutcome !== 'lost' && perf.teamOutcome !== 'lost_et_pens') return false;
  } else if (cond.teamOutcome === 'heroic_loss_et_pens') {
    if (perf.teamOutcome !== 'lost_et_pens') return false;
    if (perf.equalizersScored < 1 && perf.goalsWhileTrailing < 1) return false;
  } else if (cond.teamOutcome === 'lost_et_pens') {
    if (perf.teamOutcome !== 'lost_et_pens') return false;
  } else if (cond.teamOutcome === 'won_et_pens') {
    if (perf.teamOutcome !== 'won_et_pens') return false;
  } else if (cond.teamOutcome === 'drew') {
    if (perf.teamOutcome !== 'drew') return false;
  }

  return true;
}

export function hasActivePlayerFilters(cond: PlayerConditionFilter): boolean {
  return Boolean(
    cond.playerQuery.trim() ||
      cond.minGoals > 0 ||
      cond.minAssists > 0 ||
      cond.minGa > 0 ||
      cond.minRating > 0 ||
      cond.minTeamTrailing > 0 ||
      cond.trailingAction !== 'any' ||
      cond.carryMode !== 'any' ||
      cond.teamOutcome !== 'any' ||
      cond.motmOnly ||
      cond.spectacleGoalOnly
  );
}

function getCompPrestigeBonus(compKind: IndexedArchiveMatch['compKind']): number {
  if (compKind === 'world_cup') return 16;
  if (compKind === 'champions' || compKind === 'cup') return 12;
  if (compKind === 'nations_league' || compKind === 'allover_league') return 9;
  if (compKind === 'domestic_cup') return 7;
  if (compKind === 'second_champions' || compKind === 'custom') return 5;
  if (compKind === 'friendly') return -8;
  return 0;
}

export function evaluateMatchSearch(
  entries: IndexedArchiveMatch[],
  query: MatchSearchQuery,
  stateForTiers: StateFile,
  clubLeagueLookup: Record<string, string>
): MatchSearchHit[] {
  const teamQ = normStr(query.teamQuery);
  const oppQ = normStr(query.opponentQuery);
  const stageQ = normStr(query.stageText);
  const playerQ = normStr(query.playerCond.playerQuery);
  const playerFiltersActive = hasActivePlayerFilters(query.playerCond);

  const hits: MatchSearchHit[] = [];

  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    const m = e.match;
    const s = e.story;

    if (!query.includeFriendlies && e.compKind === 'friendly' && query.competition !== 'friendly') {
      continue;
    }
    if (query.competition !== 'ALL' && e.compKind !== query.competition) continue;

    if (query.tier !== 'ALL') {
      if (query.tier === 'INTL') {
        if (!e.isInternational) continue;
      } else {
        if (e.isInternational) continue;
        if (e.compKind === 'champions' && query.tier !== '1') continue;
        if (e.compKind === 'second_champions' && query.tier !== '2') continue;
        const hLg = clubLeagueLookup[e.home];
        const aLg = clubLeagueLookup[e.away];
        const hTier = hLg ? String(getLeagueTier(hLg, stateForTiers.players?.[hLg])) : null;
        const aTier = aLg ? String(getLeagueTier(aLg, stateForTiers.players?.[aLg])) : null;
        if (
          e.compKind !== 'champions' &&
          e.compKind !== 'second_champions' &&
          hTier !== query.tier &&
          aTier !== query.tier
        ) {
          continue;
        }
      }
    }

    if (query.stageMode === 'FINAL') {
      const stL = e.stage.toLowerCase();
      if (!stL.includes('final') || stL.includes('semi') || stL.includes('quarter')) continue;
    } else if (query.stageMode === 'SF') {
      const stL = e.stage.toLowerCase();
      if (!stL.includes('sf') && !stL.includes('semi')) continue;
    } else if (query.stageMode === 'KO_ONLY') {
      if (!e.isKnockout) continue;
    } else if (query.stageMode === 'GROUP_ONLY') {
      if (e.isKnockout) continue;
    }

    if (
      stageQ &&
      !normStr(e.stage).includes(stageQ) &&
      !normStr(e.compLabel).includes(stageQ)
    ) {
      continue;
    }

    // Team + optional opponent matching
    const homeLower = normStr(e.home);
    const awayLower = normStr(e.away);
    if (teamQ && oppQ) {
      const forward = homeLower.includes(teamQ) && awayLower.includes(oppQ);
      const reverse = homeLower.includes(oppQ) && awayLower.includes(teamQ);
      if (!forward && !reverse) continue;
    } else if (teamQ) {
      if (!homeLower.includes(teamQ) && !awayLower.includes(teamQ)) continue;
    } else if (oppQ) {
      if (!homeLower.includes(oppQ) && !awayLower.includes(oppQ)) continue;
    }

    const totalGoals = m.hg + m.ag;
    const margin = Math.abs(m.hg - m.ag);

    if (query.excludeBlowouts && s.isBlowout) continue;
    if (query.minGoals !== null && !Number.isNaN(query.minGoals) && totalGoals < query.minGoals) {
      continue;
    }
    if (query.maxMargin !== null && !Number.isNaN(query.maxMargin) && margin > query.maxMargin) {
      continue;
    }
    if (query.minComeback > 0 && s.comebackNonLossDeficit < query.minComeback) {
      continue;
    }

    // Match Story filter
    if (query.storyFilter === 'comeback_win' && s.comebackWinDeficit < 1) continue;
    if (query.storyFilter === 'comeback_any' && s.comebackNonLossDeficit < 1) continue;
    if (query.storyFilter === 'crazy_comeback_2' && s.comebackNonLossDeficit < 2) continue;
    if (query.storyFilter === 'lead_swings' && s.leadChanges < 2) continue;
    if (query.storyFilter === 'late_drama' && !s.hasLateDrama) continue;
    if (query.storyFilter === 'et_or_pens' && !s.wentET && !s.decidedOnPens) continue;
    if (query.storyFilter === 'pens_only' && !s.decidedOnPens) continue;
    if (query.storyFilter === 'high_scoring_close' && !s.isCloseThriller) continue;
    if (query.storyFilter === 'red_card_drama' && !s.redCardOvercome) continue;
    if (query.storyFilter === 'xg_heist' && !s.isXgHeist) continue;
    if (query.storyFilter === 'hattrick' && !s.hasHattrick) continue;

    // Require minimum baseline tension on "all_classics" preset so 0-0 or routine 2-0 league games don't flood
    if (query.presetId === 'all_classics' && !playerFiltersActive) {
      const hasInterestingElement =
        s.comebackNonLossDeficit >= 1 ||
        s.leadChanges >= 1 ||
        s.wentET ||
        s.decidedOnPens ||
        s.hasLateDrama ||
        s.isCloseThriller ||
        s.redCardOvercome ||
        s.hasHattrick ||
        s.spectacleGoals >= 2 ||
        m.isDerby;
      if (!hasInterestingElement) continue;
    }

    // Player Conditions evaluation
    let spotlightPlayer: PlayerMatchHeroics | null = null;
    if (playerFiltersActive) {
      let bestCandidate: PlayerMatchHeroics | null = null;
      for (const perf of s.playerPerfMap.values()) {
        if (playerQ && !normStr(perf.name).includes(playerQ)) continue;
        // If Team Query was also specified alongside Player Name/Condition, ensure if player is matched, they or the match involves the team (match team already checked above!)
        if (!matchesPlayerCondition(perf, query.playerCond)) continue;
        if (!bestCandidate || perf.carryScore > bestCandidate.carryScore) {
          bestCandidate = perf;
        }
      }
      if (!bestCandidate) continue;
      spotlightPlayer = bestCandidate;
    } else {
      // Pick top standout performance (MOTM or highest carryScore with >= 2 G/A)
      if (m.motm && s.playerPerfMap.has(m.motm)) {
        spotlightPlayer = s.playerPerfMap.get(m.motm) || null;
      } else {
        for (const perf of s.playerPerfMap.values()) {
          if (perf.ga >= 2 && (!spotlightPlayer || perf.carryScore > spotlightPlayer.carryScore)) {
            spotlightPlayer = perf;
          }
        }
      }
    }

    const classicScore =
      s.classicBaseScore +
      getCompPrestigeBonus(e.compKind) +
      (spotlightPlayer ? Math.min(20, spotlightPlayer.carryScore * 0.16) : 0);

    hits.push({
      entry: e,
      classicScore,
      spotlightPlayer,
    });
  }

  hits.sort((a, b) => {
    const ma = a.entry.match;
    const mb = b.entry.match;
    const sa = a.entry.story;
    const sb = b.entry.story;

    if (query.sortBy === 'comeback_depth') {
      return (
        sb.comebackNonLossDeficit - sa.comebackNonLossDeficit ||
        sb.comebackWinDeficit - sa.comebackWinDeficit ||
        b.classicScore - a.classicScore
      );
    }
    if (query.sortBy === 'late_drama') {
      const lateA = Math.max(sa.lateWinnerMinute ?? 0, sa.lateEqualizerMinute ?? 0, sa.latestGoalMinute);
      const lateB = Math.max(sb.lateWinnerMinute ?? 0, sb.lateEqualizerMinute ?? 0, sb.latestGoalMinute);
      return lateB - lateA || b.classicScore - a.classicScore;
    }
    if (query.sortBy === 'player_impact') {
      const pa = a.spotlightPlayer?.carryScore ?? 0;
      const pb = b.spotlightPlayer?.carryScore ?? 0;
      return pb - pa || b.classicScore - a.classicScore;
    }
    if (query.sortBy === 'total_goals') {
      return mb.hg + mb.ag - (ma.hg + ma.ag) || Math.abs(ma.hg - ma.ag) - Math.abs(mb.hg - mb.ag);
    }
    if (query.sortBy === 'margin_asc') {
      return Math.abs(ma.hg - ma.ag) - Math.abs(mb.hg - mb.ag) || b.classicScore - a.classicScore;
    }
    if (query.sortBy === 'margin_desc') {
      return Math.abs(mb.hg - mb.ag) - Math.abs(ma.hg - ma.ag);
    }
    if (query.sortBy === 'total_xg') {
      const xgA = (ma.xg?.[0] || 0) + (ma.xg?.[1] || 0);
      const xgB = (mb.xg?.[0] || 0) + (mb.xg?.[1] || 0);
      return xgB - xgA || b.classicScore - a.classicScore;
    }
    if (query.sortBy === 'season_desc') {
      return b.entry.year - a.entry.year || b.classicScore - a.classicScore;
    }
    if (query.sortBy === 'season_asc') {
      return a.entry.year - b.entry.year || b.classicScore - a.classicScore;
    }
    return b.classicScore - a.classicScore || b.entry.year - a.entry.year;
  });

  return hits;
}

export const DEFAULT_PLAYER_CONDITION: PlayerConditionFilter = {
  playerQuery: '',
  minGoals: 0,
  minAssists: 0,
  minGa: 0,
  minRating: 0,
  minTeamTrailing: 0,
  trailingAction: 'any',
  carryMode: 'any',
  teamOutcome: 'any',
  motmOnly: false,
  spectacleGoalOnly: false,
};

export function buildPresetQuery(presetId: MatchPresetId): MatchSearchQuery {
  const base: MatchSearchQuery = {
    presetId,
    teamQuery: '',
    opponentQuery: '',
    competition: 'ALL',
    tier: 'ALL',
    stageMode: 'ALL',
    stageText: '',
    storyFilter: 'ALL',
    minComeback: 0,
    minGoals: null,
    maxMargin: 3,
    excludeBlowouts: true,
    includeFriendlies: false,
    playerCond: { ...DEFAULT_PLAYER_CONDITION },
    sortBy: 'classic_score',
  };

  switch (presetId) {
    case 'crazy_comebacks':
      return {
        ...base,
        storyFilter: 'crazy_comeback_2',
        minComeback: 2,
        sortBy: 'comeback_depth',
      };
    case 'heartbreak_heroics':
      return {
        ...base,
        maxMargin: 2,
        playerCond: {
          ...DEFAULT_PLAYER_CONDITION,
          minGoals: 2,
          minTeamTrailing: 1,
          trailingAction: 'scored_equalizer',
          teamOutcome: 'heroic_loss_et_pens',
        },
        sortBy: 'player_impact',
      };
    case 'late_drama':
      return {
        ...base,
        storyFilter: 'late_drama',
        maxMargin: 2,
        sortBy: 'late_drama',
      };
    case 'solo_carry':
      return {
        ...base,
        maxMargin: 3,
        playerCond: {
          ...DEFAULT_PLAYER_CONDITION,
          minGoals: 3,
          carryMode: 'carry_50_goals',
        },
        sortBy: 'player_impact',
      };
    case 'et_pens_epics':
      return {
        ...base,
        storyFilter: 'et_or_pens',
        minGoals: 2,
        maxMargin: 2,
        sortBy: 'classic_score',
      };
    case 'chaotic_thrillers':
      return {
        ...base,
        storyFilter: 'high_scoring_close',
        minGoals: 5,
        maxMargin: 2,
        sortBy: 'classic_score',
      };
    case 'big_stage_ko':
      return {
        ...base,
        stageMode: 'FINAL',
        maxMargin: 3,
        sortBy: 'classic_score',
      };
    case 'all_matches':
      return {
        ...base,
        maxMargin: null,
        excludeBlowouts: false,
        sortBy: 'season_desc',
      };
    case 'all_classics':
    default:
      return base;
  }
}

export const MATCH_PRESET_META: Array<{
  id: MatchPresetId;
  label: string;
  hint: string;
}> = [
  { id: 'all_classics', label: 'All Golden Classics', hint: 'Balanced classic & dramatic matches (no 20-0 blowouts)' },
  { id: 'crazy_comebacks', label: 'Crazy Comebacks (2+ Down)', hint: 'Teams recovering from 2+ goal deficits' },
  { id: 'heartbreak_heroics', label: 'Heartbreak Heroics', hint: 'Mbappé 2022 style: equalized/carried from behind, lost in ET/Pens' },
  { id: 'late_drama', label: 'Late Winners & 85\'+ Drama', hint: 'Matches leveled or decided in the dying minutes' },
  { id: 'solo_carry', label: 'Solo Carry Jobs', hint: 'Hat-tricks & 50%+ goal carry performances' },
  { id: 'et_pens_epics', label: 'ET & Penalty Epics', hint: 'Knockout marathons decided in Extra Time or Penalties' },
  { id: 'chaotic_thrillers', label: 'High-Scoring Thrillers', hint: '5+ goal end-to-end classics separated by <= 2 goals' },
  { id: 'big_stage_ko', label: 'Major Finals', hint: 'Cup, Champions, Club WC & World Cup Finals' },
  { id: 'all_matches', label: 'Raw Archive', hint: 'Every recorded match with custom filters' },
];
