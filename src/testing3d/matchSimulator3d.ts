import {
  isAdjacentRoleEquivalent,
  isNaturalWingEquivalent,
  POSITION_COMPAT,
  resolveFormationSlots,
} from '../engine/constants';
import { getNationalTeamClubProxy } from '../engine/international';
import type {
  Club,
  GoalType,
  MatchesDatabase,
  MatchResult,
  Player,
  StateFile,
} from '../types/gcff';
import type { ActorPoseState } from './types';

const PITCH_LENGTH_M = 105;
const PITCH_WIDTH_M = 68;
const ACTOR_RADIUS_M = 0.56;
const MIN_ACTOR_SEP_M = ACTOR_RADIUS_M * 2;
const GOAL_HALF_W_M = 3.66;

export const MATCH_TOTAL_MINUTES = 90;
export const SIM_SECONDS_PER_MINUTE = 1.1; // ~99s full match at 1x

export interface SelectableMatchOption {
  id: string;
  label: string;
  competition: string;
  match: MatchResult;
}

export interface PitchPlayerRuntime {
  slotIndex: number;
  side: 'H' | 'A';
  id: string;
  name: string;
  shortName: string;
  slotPos: string;
  jerseyNum: number;
  skinHex: string;
  inPossX: number; // 0..100
  inPossY: number; // 0..64
  outPossX: number; // 0..100
  outPossY: number; // 0..64
  pace: number;
  passing: number;
  vision: number;
  dribbling: number;
  finishing: number;
  tackling: number;
  positioning: number;
  offTheBall: number;
  tempo: number;
  wx: number;
  wz: number;
  vx: number;
  vz: number;
  speedMps: number;
  pose: ActorPoseState;
  kickPulse: number;
  sentOff: boolean;
  subbedInAtMin: number | null;
  yellowCards: number;
  goals: number;
  assists: number;
  saves: number;
  keyPasses: number;
  passesCompleted: number;
}

export interface LiveFeedItem {
  id: string;
  minute: number;
  side: 'H' | 'A';
  kind: 'G' | 'SAVE' | 'MISS' | 'Y' | 'R' | 'S' | 'CORNER' | 'FOUL' | 'OFFSIDE';
  text: string;
}

export interface LiveMatchStatsSnapshot {
  minute: number;
  clockText: string;
  homeName: string;
  awayName: string;
  homeColors: { primary: string; secondary: string };
  awayColors: { primary: string; secondary: string };
  homeFormation: string;
  awayFormation: string;
  homeOutFormation: string;
  awayOutFormation: string;
  homeStyle: string;
  awayStyle: string;
  homeGoals: number;
  awayGoals: number;
  homePossPct: number;
  awayPossPct: number;
  homePasses: number;
  awayPasses: number;
  homeShots: number;
  awayShots: number;
  homeSot: number;
  awaySot: number;
  homeSaves: number;
  awaySaves: number;
  homeKeyPasses: number;
  awayKeyPasses: number;
  homeBigChances: number;
  awayBigChances: number;
  homeXg: number;
  awayXg: number;
  homeCorners: number;
  awayCorners: number;
  homeFouls: number;
  awayFouls: number;
  homeOffsides: number;
  awayOffsides: number;
  homeYellows: number;
  awayYellows: number;
  homeReds: number;
  awayReds: number;
  homeSubs: number;
  awaySubs: number;
  homeGoalTypes: Partial<Record<GoalType, number>>;
  awayGoalTypes: Partial<Record<GoalType, number>>;
  aiStatusText: string;
  eventBannerText: string | null;
  recentFeed: LiveFeedItem[];
  finished: boolean;
}

export interface MatchFrameView {
  ballX: number;
  ballY: number;
  ballHeight: number;
  ballCarrierIndex: number | null;
  refX: number;
  refY: number;
  refVx: number;
  refVz: number;
  refSpeedMps: number;
  refPose: ActorPoseState;
  players: PitchPlayerRuntime[];
  stats: LiveMatchStatsSnapshot;
}

interface ScheduledMatchEvent {
  id: string;
  minute: number;
  kind: 'G' | 'SAVE' | 'MISS' | 'Y' | 'R' | 'S' | 'CORNER' | 'FOUL' | 'OFFSIDE';
  side: 'H' | 'A';
  primaryPlayer: string;
  secondaryPlayer: string | null;
  goalType?: GoalType;
  xgDelta: number;
  isBigChance?: boolean;
  isKeyPass?: boolean;
}

type EnginePlayState =
  | 'OPEN_PLAY'
  | 'STOPPAGE_FOUL_CARD'
  | 'SET_PIECE_WALKUP'
  | 'BALL_FLIGHT'
  | 'GOAL_CELEBRATE';

type SetPieceType = 'KICKOFF' | 'FREE_KICK' | 'PENALTY' | 'CORNER' | 'GOAL_KICK' | 'THROW_IN';

const SKIN_TONES = ['#e7bfa5', '#d9a47e', '#b57b56', '#7d4e34', '#f1ccb0'];

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makePrng(seed: number): () => number {
  let a = seed || 1337;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

function toWorldX(x2d: number): number {
  return (x2d / 100 - 0.5) * PITCH_LENGTH_M;
}

function toWorldZ(y2d: number): number {
  return (y2d / 64 - 0.5) * PITCH_WIDTH_M;
}

function toNormX(wx: number): number {
  return (wx / PITCH_LENGTH_M + 0.5) * 100;
}

function toNormY(wz: number): number {
  return (wz / PITCH_WIDTH_M + 0.5) * 64;
}

function shortName(name: string): string {
  const parts = name.trim().split(/\s+/);
  return parts.length > 1 ? parts[parts.length - 1] : name;
}

function hexDistance(a: string, b: string): number {
  const parse = (h: string) => {
    const c = h.replace('#', '');
    const n = parseInt(c.length === 3 ? c.replace(/(.)/g, '$1$1') : c, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  try {
    const [r1, g1, b1] = parse(a);
    const [r2, g2, b2] = parse(b);
    return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
  } catch {
    return 200;
  }
}

function resolveAwayKitColors(
  home: { primary: string; secondary: string },
  away: { primary: string; secondary: string }
): { primary: string; secondary: string } {
  if (hexDistance(home.primary, away.primary) > 105) return away;
  if (hexDistance(home.primary, away.secondary) > 105) {
    return { primary: away.secondary, secondary: away.primary };
  }
  return hexDistance(home.primary, '#38bdf8') > 130
    ? { primary: '#38bdf8', secondary: '#0f172a' }
    : { primary: '#f8fafc', secondary: '#1e293b' };
}

function getFormationCoords(
  formation: string,
  side: 'H' | 'A'
): Array<{ pos: string; x: number; y: number }> {
  const slots = resolveFormationSlots(formation);
  const bandOf: Record<string, number> = {
    GK: 0,
    LB: 1,
    CB: 1,
    RB: 1,
    CDM: 2,
    LM: 3,
    CM: 3,
    RM: 3,
    CAM: 4,
    LW: 5,
    RW: 5,
    ST: 5,
  };
  const xByBand: Record<number, number> = { 0: 5.2, 1: 20, 2: 31, 3: 40, 4: 50, 5: 62 };
  const hasAttWing = slots.some((s) => s === 'LW' || s === 'RW') && slots.includes('ST');

  const buckets = new Map<number, Array<{ idx: number; pos: string }>>();
  slots.forEach((pos, idx) => {
    const b = bandOf[pos] ?? 3;
    const arr = buckets.get(b) ?? [];
    arr.push({ idx, pos });
    buckets.set(b, arr);
  });

  const out: Array<{ pos: string; x: number; y: number }> = new Array(slots.length);
  for (const [band, items] of buckets.entries()) {
    const count = items.length;
    const sideRank = (p: string) => (p.startsWith('L') ? 0 : p.startsWith('R') ? 2 : 1);
    const ordered = [...items].sort((a, b) => sideRank(a.pos) - sideRank(b.pos) || a.idx - b.idx);

    ordered.forEach((item, i) => {
      let y = 32;
      if (count === 2) y = i === 0 ? 22 : 42;
      else if (count === 3) y = [13, 32, 51][i];
      else if (count === 4) y = [9, 24, 40, 55][i];
      else if (count === 5) y = [7, 19, 32, 45, 57][i];

      if (item.pos === 'LW' || item.pos === 'LM') y = Math.min(y, 11);
      if (item.pos === 'RW' || item.pos === 'RM') y = Math.max(y, 53);

      let x = xByBand[band] ?? 40;
      if (band === 5 && hasAttWing) {
        x = item.pos === 'ST' ? 64 : 55;
      }
      if (band === 1 && (item.pos === 'LB' || item.pos === 'RB') && count >= 4) {
        x = 23;
      }

      out[item.idx] = {
        pos: item.pos,
        x: side === 'A' ? 100 - x : x,
        y: side === 'A' ? 64 - y : y,
      };
    });
  }
  return out;
}

const JERSEY_BY_POS: Record<string, number[]> = {
  GK: [1, 13],
  RB: [2, 12],
  LB: [3, 19],
  CB: [4, 5, 6, 15],
  CDM: [6, 16],
  CM: [8, 14, 18],
  LM: [11, 21],
  RM: [7, 20],
  CAM: [10, 21],
  LW: [11, 7],
  RW: [7, 20],
  ST: [9, 17, 22],
};

function findClubInState(state: StateFile | null | undefined, name: string): Club | null {
  if (!state) return null;
  for (const lg of Object.values(state.players || {})) {
    if (lg.clubs?.[name]) return lg.clubs[name];
  }
  return getNationalTeamClubProxy(name, state);
}

function buildSyntheticSquad(side: 'H' | 'A', namesHint: string[], formation: string): Player[] {
  const slots = resolveFormationSlots(formation);
  const pool = [...slots, 'GK', 'CB', 'CM', 'LW', 'ST'];
  const uniqueHint = Array.from(new Set(namesHint.filter(Boolean)));
  return pool.map((pos, idx) => {
    const customName = idx > 0 ? uniqueHint.shift() : undefined;
    const baseName = customName || `${side === 'H' ? 'Home' : 'Away'} ${pos} #${idx + 1}`;
    const ovr = 79 + ((idx * 3) % 9);
    return {
      id: `${side}_syn_${idx}`,
      name: baseName,
      age: 24,
      nationality: 'England',
      position: pos as Player['position'],
      squad_role: idx < 11 ? 'Starting' : 'Squad',
      height_cm: pos === 'GK' ? 191 : pos === 'CB' ? 187 : 178,
      preferred_foot: idx % 4 === 0 ? 'Left' : 'Right',
      traits: [],
      overall: ovr,
      potential: ovr + 2,
      market_value: 25,
      weekly_wage: 45,
      contract_until: 2030,
      contract_years_remaining: 3,
      attributes: {
        Finishing: pos === 'ST' ? 84 : 68,
        Longshots: 75,
        Dribbling: 79,
        Technique: 79,
        Flair: 76,
        Composure: 78,
        Aggression: 72,
        Tackling: ['CB', 'CDM', 'LB', 'RB'].includes(pos) ? 81 : 56,
        Pace: ['LW', 'RW', 'ST', 'LB', 'RB'].includes(pos) ? 84 : 73,
        Acceleration: 81,
        Stamina: 82,
        Goalkeeping: pos === 'GK' ? 83 : 20,
        Punching_Tendency: 55,
        Rushing_Out_Tendency: 55,
        Jumping_Reach: 76,
        Heading: pos === 'CB' || pos === 'ST' ? 80 : 65,
        Vision: ['CAM', 'CM', 'CDM'].includes(pos) ? 84 : 73,
        Crossing: 76,
        Passing: 81,
        Tempo: 77,
        Positioning: 78,
        Workrate: 79,
        Off_the_Ball: 80,
        Reflexes: pos === 'GK' ? 84 : 20,
        Moral: 80,
      },
      career_stats: {
        apps: 10,
        starts: 10,
        goals: 0,
        assists: 0,
        minutes: 900,
        motm: 0,
        clean_sheets: 0,
        saves: 0,
        seasons: 1,
        transfers: [],
        champions_cup_apps: 0,
        champions_cup_wins: 0,
        xg: 0,
        ballon_dor_wins: 0,
      },
      season_stats: {
        apps: 1,
        starts: 1,
        sub_apps: 0,
        minutes: 90,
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
        rating_sum: 7,
        rating_count: 1,
        xg: 0,
        injury_log: [],
        league: { apps: 1, minutes: 90, goals: 0, assists: 0, motm: 0 },
        cup: { apps: 0, minutes: 0, goals: 0, assists: 0, motm: 0 },
        champions: { apps: 0, minutes: 0, goals: 0, assists: 0, motm: 0 },
      },
    };
  });
}

function assignPlayersToFormation(
  clubPlayers: Player[],
  formation: string,
  outFormation: string,
  side: 'H' | 'A',
  subBenchOutNames: Set<string>,
  eventNames: Set<string>
): { starters: PitchPlayerRuntime[]; bench: Player[] } {
  const slots = resolveFormationSlots(formation);
  const inCoords = getFormationCoords(formation, side);
  const outSlots = resolveFormationSlots(outFormation);
  const outCoords = getFormationCoords(outFormation, side);

  const remaining = [...clubPlayers].sort((a, b) => b.overall - a.overall);
  const assigned: Array<Player | null> = new Array(slots.length).fill(null);

  const pickForSlot = (idx: number, pred: (p: Player) => boolean) => {
    if (assigned[idx]) return;
    const candidates = remaining.filter(pred);
    if (!candidates.length) return;
    candidates.sort((a, b) => {
      const aMust = eventNames.has(a.name) && !subBenchOutNames.has(a.name) ? 20 : 0;
      const bMust = eventNames.has(b.name) && !subBenchOutNames.has(b.name) ? 20 : 0;
      return b.overall + bMust - (a.overall + aMust);
    });
    const picked = candidates[0];
    assigned[idx] = picked;
    const remIdx = remaining.indexOf(picked);
    if (remIdx !== -1) remaining.splice(remIdx, 1);
  };

  slots.forEach((s, i) => pickForSlot(i, (p) => p.position === s));
  slots.forEach((s, i) => pickForSlot(i, (p) => isNaturalWingEquivalent(p.position, s)));
  slots.forEach((s, i) =>
    pickForSlot(
      i,
      (p) => isAdjacentRoleEquivalent(p.position, s) && (s === 'GK' ? p.position === 'GK' : p.position !== 'GK')
    )
  );
  slots.forEach((s, i) =>
    pickForSlot(
      i,
      (p) => (POSITION_COMPAT[s] || [s]).includes(p.position) && (s === 'GK' ? p.position === 'GK' : p.position !== 'GK')
    )
  );
  slots.forEach((_s, i) => {
    if (!assigned[i] && remaining.length > 0) assigned[i] = remaining.shift() || null;
  });

  const usedNums = new Set<number>();
  const usedOutIdx = new Set<number>();

  const starters: PitchPlayerRuntime[] = slots.map((slotPos, idx) => {
    const p = assigned[idx];
    const ic = inCoords[idx] || { pos: slotPos, x: side === 'H' ? 35 : 65, y: 32 };

    let oIdx = outSlots.findIndex((os, j) => !usedOutIdx.has(j) && os === slotPos);
    if (oIdx === -1) {
      oIdx = outSlots.findIndex((os, j) => !usedOutIdx.has(j) && isNaturalWingEquivalent(slotPos, os));
    }
    if (oIdx === -1) {
      oIdx = outSlots.findIndex((os, j) => !usedOutIdx.has(j) && isAdjacentRoleEquivalent(slotPos, os));
    }
    if (oIdx === -1) oIdx = outSlots.findIndex((_os, j) => !usedOutIdx.has(j));
    if (oIdx !== -1) usedOutIdx.add(oIdx);
    const oc = (oIdx !== -1 ? outCoords[oIdx] : null) || ic;

    const candidates = JERSEY_BY_POS[slotPos] || [idx + 1];
    let jerseyNum = candidates.find((n) => !usedNums.has(n)) ?? 0;
    if (!jerseyNum) {
      jerseyNum = 1;
      while (usedNums.has(jerseyNum)) jerseyNum++;
    }
    usedNums.add(jerseyNum);

    const a = p?.attributes;
    const ovr = p?.overall ?? 75;
    const name = p?.name || `${side === 'H' ? 'Home' : 'Away'} #${jerseyNum}`;

    return {
      slotIndex: idx,
      side,
      id: p?.id || `${side}_${idx}`,
      name,
      shortName: shortName(name),
      slotPos,
      jerseyNum,
      skinHex: SKIN_TONES[hashStr(name) % SKIN_TONES.length],
      inPossX: ic.x,
      inPossY: ic.y,
      outPossX: oc.x,
      outPossY: oc.y,
      pace: a?.Pace ?? clamp(ovr - 4, 55, 95),
      passing: a?.Passing ?? clamp(ovr - 4, 55, 95),
      vision: a?.Vision ?? clamp(ovr - 5, 50, 95),
      dribbling: a?.Dribbling ?? clamp(ovr - 5, 50, 95),
      finishing: a?.Finishing ?? clamp(ovr - 6, 45, 96),
      tackling: a?.Tackling ?? clamp(ovr - 8, 40, 94),
      positioning: a?.Positioning ?? clamp(ovr - 5, 50, 95),
      offTheBall: a?.Off_the_Ball ?? clamp(ovr - 5, 45, 95),
      tempo: a?.Tempo ?? clamp(ovr - 4, 50, 94),
      // Kickoff positions strictly in own half
      wx: toWorldX(side === 'H' ? Math.min(47, ic.x) : Math.max(53, ic.x)),
      wz: toWorldZ(ic.y),
      vx: 0,
      vz: 0,
      speedMps: 0,
      pose: 'normal',
      kickPulse: 0,
      sentOff: false,
      subbedInAtMin: null,
      yellowCards: 0,
      goals: 0,
      assists: 0,
      saves: 0,
      keyPasses: 0,
      passesCompleted: 0,
    };
  });

  return { starters, bench: remaining };
}

const FALLBACK_SHOWCASE_MATCHES: SelectableMatchOption[] = [
  {
    id: 'preset_derby_3_2',
    label: 'Preset · North London Classic 3–2 (Curler, Header, Penalty, Red Card, Subs)',
    competition: 'Premier League Preset',
    match: {
      h: 'Northbridge FC',
      a: 'Eastgate United',
      sc: '3-2',
      hg: 3,
      ag: 2,
      pos: [56, 44],
      shots: [16, 11],
      sot: [7, 5],
      xg: [2.42, 1.58],
      corners: [7, 4],
      fouls: [9, 13],
      offsides: [2, 3],
      bigChances: [4, 2],
      goalTypes: {
        H: { Curler: 1, Header: 1, Penalty: 1 },
        A: { Counter: 1, 'Long Shot': 1 },
      },
      ev: [
        [12, 'G', 'H', 'M. Sterling', 'B. Vance', 'Curler'],
        [24, 'Y', 'A', 'D. Kowalski', null],
        [31, 'G', 'A', 'L. Silva', 'J. Morales', 'Counter'],
        [43, 'G', 'H', 'E. Navarro', 'K. Tanaka', 'Header'],
        [58, 'Y', 'H', 'C. Okafor', null],
        [63, 'S', 'A', 'J. Morales', 'R. Haddad'],
        [67, 'G', 'A', 'R. Haddad', null, 'Long Shot'],
        [72, 'R', 'A', 'D. Kowalski', null],
        [76, 'S', 'H', 'B. Vance', 'T. Lindqvist'],
        [84, 'G', 'H', 'E. Navarro', null, 'Penalty'],
      ],
      motm: 'E. Navarro',
      ratings: { 'E. Navarro': 8.9, 'M. Sterling': 8.3 },
    },
  },
  {
    id: 'preset_tactical_1_1',
    label: 'Preset · European Tactical Chess 1–1 (Tap-In, Free Kick, Saves)',
    competition: 'Champions Cup Preset',
    match: {
      h: 'Atlético Sol',
      a: 'FC Nordstern',
      sc: '1-1',
      hg: 1,
      ag: 1,
      pos: [48, 52],
      shots: [11, 14],
      sot: [5, 6],
      xg: [1.31, 1.64],
      corners: [4, 6],
      fouls: [12, 10],
      offsides: [3, 1],
      bigChances: [2, 3],
      goalTypes: {
        H: { 'Tap-In': 1 },
        A: { 'Free Kick': 1 },
      },
      ev: [
        [19, 'Y', 'H', 'P. Delgado', null],
        [37, 'G', 'H', 'G. Costa', 'I. Mendez', 'Tap-In'],
        [54, 'S', 'H', 'I. Mendez', 'A. Moretti'],
        [64, 'Y', 'A', 'H. Weber', null],
        [71, 'S', 'A', 'F. Gruber', 'K. Lindholm'],
        [79, 'G', 'A', 'K. Lindholm', null, 'Free Kick'],
      ],
      motm: 'K. Lindholm',
      ratings: { 'K. Lindholm': 8.4, 'G. Costa': 7.9 },
    },
  },
];

export function collectSelectableMatches(
  state: StateFile | null | undefined,
  matchesDb: MatchesDatabase | null | undefined
): SelectableMatchOption[] {
  const options: SelectableMatchOption[] = [];
  const seen = new Set<string>();

  const pushMatch = (id: string, competition: string, m: MatchResult | undefined) => {
    if (!m || !m.h || !m.a || seen.has(id)) return;
    seen.add(id);
    options.push({
      id,
      label: `${m.h} ${m.sc} ${m.a} · ${competition}`,
      competition,
      match: m,
    });
  };

  if (state?.live_season?.thisWeekMatches?.length) {
    state.live_season.thisWeekMatches.forEach((item, idx) => {
      pushMatch(`live_${idx}_${item.match.h}_${item.match.a}`, item.competition, item.match);
    });
  }

  if (matchesDb?.champions_cup) {
    matchesDb.champions_cup.semis?.forEach((k, i) => {
      if (k.ev) {
        pushMatch(`cc_sf_${i}`, 'Champions Cup SF', {
          h: k.home,
          a: k.away,
          sc: k.score,
          hg: Number(k.score.split('-')[0]) || 0,
          ag: Number(k.score.split('-')[1]) || 0,
          pos: k.pos || [50, 50],
          shots: k.shots || [10, 10],
          sot: k.sot || [4, 4],
          xg: k.xg || [1.2, 1.2],
          corners: k.corners,
          fouls: k.fouls,
          bigChances: k.bigChances,
          goalTypes: k.goalTypes,
          ev: k.ev || [],
          motm: k.motm,
          ratings: k.ratings || {},
        });
      }
    });
    if (matchesDb.champions_cup.final?.ev) {
      const f = matchesDb.champions_cup.final;
      pushMatch(`cc_final`, 'Champions Cup Final', {
        h: f.home,
        a: f.away,
        sc: f.score,
        hg: Number(f.score.split('-')[0]) || 0,
        ag: Number(f.score.split('-')[1]) || 0,
        pos: f.pos || [50, 50],
        shots: f.shots || [10, 10],
        sot: f.sot || [4, 4],
        xg: f.xg || [1.2, 1.2],
        corners: f.corners,
        fouls: f.fouls,
        bigChances: f.bigChances,
        goalTypes: f.goalTypes,
        ev: f.ev || [],
        motm: f.motm,
        ratings: f.ratings || {},
      });
    }
  }

  if (matchesDb?.leagues) {
    for (const [lgKey, lgData] of Object.entries(matchesDb.leagues)) {
      const weeks = lgData.weeks || [];
      for (let w = weeks.length - 1; w >= Math.max(0, weeks.length - 3); w--) {
        const wkMatches = weeks[w] || [];
        for (let i = 0; i < Math.min(4, wkMatches.length); i++) {
          pushMatch(`lg_${lgKey}_w${w}_${i}`, `${lgData.name || lgKey} W${w + 1}`, wkMatches[i]);
          if (options.length >= 42) break;
        }
        if (options.length >= 42) break;
      }
      if (options.length >= 42) break;
    }
  }

  if (matchesDb?.friendlies?.length) {
    matchesDb.friendlies.slice(-2).forEach((fr, wIdx) => {
      fr.matches.slice(0, 4).forEach((m, i) => {
        pushMatch(`fr_${wIdx}_${i}`, m.friendlyLabel || 'Pre-Season Friendly', m);
      });
    });
  }

  return [...options, ...FALLBACK_SHOWCASE_MATCHES];
}

function buildScheduledEvents(
  match: MatchResult,
  homePlayers: PitchPlayerRuntime[],
  awayPlayers: PitchPlayerRuntime[],
  rng: () => number
): { events: ScheduledMatchEvent[]; homeTargetPasses: number; awayTargetPasses: number } {
  const events: ScheduledMatchEvent[] = [];
  const usedMinutes = new Set<number>();

  const pickFreeMinute = (minLo: number, minHi: number): number => {
    for (let attempt = 0; attempt < 25; attempt++) {
      const m = Number((minLo + rng() * (minHi - minLo)).toFixed(2));
      const key = Math.round(m * 1.4);
      if (!usedMinutes.has(key)) {
        usedMinutes.add(key);
        return m;
      }
    }
    return Number((minLo + rng() * (minHi - minLo)).toFixed(2));
  };

  const buildGoalTypePool = (side: 'H' | 'A', needed: number): GoalType[] => {
    const out: GoalType[] = [];
    const map = match.goalTypes?.[side];
    if (map) {
      for (const [gt, cnt] of Object.entries(map)) {
        for (let k = 0; k < (cnt || 0); k++) out.push(gt as GoalType);
      }
    }
    while (out.length < needed) out.push('Open Play');
    return out;
  };

  const hGoalPool = buildGoalTypePool('H', match.hg);
  const aGoalPool = buildGoalTypePool('A', match.ag);

  let hGoalsFromEv = 0;
  let aGoalsFromEv = 0;
  let hYellows = 0;
  let aYellows = 0;
  let hReds = 0;
  let aReds = 0;

  (match.ev || []).forEach((tuple, idx) => {
    const min = clamp(Number(tuple[0]) || 45, 2, 93.0);
    const kind = tuple[1];
    const side = tuple[2];
    const p1 = tuple[3];

    if (kind === 'G') {
      const pool = side === 'H' ? hGoalPool : aGoalPool;
      let gt = tuple[5];
      if (gt) {
        const poolIdx = pool.indexOf(gt);
        if (poolIdx !== -1) pool.splice(poolIdx, 1);
      } else {
        gt = pool.shift() || 'Open Play';
      }
      if (side === 'H') hGoalsFromEv++;
      else aGoalsFromEv++;

      events.push({
        id: `ev_g_${idx}`,
        minute: min,
        kind: 'G',
        side,
        primaryPlayer: p1,
        secondaryPlayer: tuple[4] ?? null,
        goalType: gt,
        xgDelta: 0,
        isBigChance: gt !== 'Long Shot' && gt !== 'Direct Corner',
        isKeyPass: Boolean(tuple[4]),
      });
    } else if (kind === 'Y') {
      if (side === 'H') hYellows++;
      else aYellows++;
      events.push({ id: `ev_y_${idx}`, minute: min, kind: 'Y', side, primaryPlayer: p1, secondaryPlayer: null, xgDelta: 0 });
    } else if (kind === 'R') {
      if (side === 'H') hReds++;
      else aReds++;
      events.push({ id: `ev_r_${idx}`, minute: min, kind: 'R', side, primaryPlayer: p1, secondaryPlayer: null, xgDelta: 0 });
    } else if (kind === 'S') {
      events.push({
        id: `ev_s_${idx}`,
        minute: min,
        kind: 'S',
        side,
        primaryPlayer: p1,
        secondaryPlayer: tuple[4] ?? null,
        xgDelta: 0,
      });
    }
  });

  const pickAttacker = (side: 'H' | 'A') => {
    const list = (side === 'H' ? homePlayers : awayPlayers).filter((p) => p.slotPos !== 'GK');
    return list[Math.floor(rng() * Math.max(1, list.length))]?.name || `${side} Striker`;
  };
  for (let i = hGoalsFromEv; i < match.hg; i++) {
    events.push({
      id: `bf_gh_${i}`,
      minute: pickFreeMinute(8, 88),
      kind: 'G',
      side: 'H',
      primaryPlayer: pickAttacker('H'),
      secondaryPlayer: pickAttacker('H'),
      goalType: hGoalPool.shift() || 'Open Play',
      xgDelta: 0,
      isBigChance: true,
      isKeyPass: true,
    });
  }
  for (let i = aGoalsFromEv; i < match.ag; i++) {
    events.push({
      id: `bf_ga_${i}`,
      minute: pickFreeMinute(8, 88),
      kind: 'G',
      side: 'A',
      primaryPlayer: pickAttacker('A'),
      secondaryPlayer: pickAttacker('A'),
      goalType: aGoalPool.shift() || 'Open Play',
      xgDelta: 0,
      isBigChance: true,
      isKeyPass: true,
    });
  }

  const hShots = Math.max(match.hg, match.shots?.[0] ?? match.hg);
  const aShots = Math.max(match.ag, match.shots?.[1] ?? match.ag);
  const hSot = clamp(match.sot?.[0] ?? match.hg, match.hg, hShots);
  const aSot = clamp(match.sot?.[1] ?? match.ag, match.ag, aShots);

  const hSavesNeeded = Math.max(0, aSot - match.ag);
  const aSavesNeeded = Math.max(0, hSot - match.hg);
  const hMissNeeded = Math.max(0, hShots - hSot);
  const aMissNeeded = Math.max(0, aShots - aSot);

  // Align Big Chances accurately with MatchResult.bigChances without inventing phantom extras
  const hBigTotal = match.bigChances?.[0] ?? match.hg;
  const aBigTotal = match.bigChances?.[1] ?? match.ag;

  const reconcileGoalBigChances = (side: 'H' | 'A', limit: number): number => {
    const goals = events.filter((e) => e.side === side && e.kind === 'G');
    let used = 0;
    for (const g of goals) {
      if (g.isBigChance && used < limit) used++;
      else g.isBigChance = false;
    }
    if (used < limit) {
      for (const g of goals) {
        if (!g.isBigChance && used < limit) {
          g.isBigChance = true;
          used++;
        }
      }
    }
    return Math.max(0, limit - used);
  };

  let hBigRem = reconcileGoalBigChances('H', hBigTotal);
  let aBigRem = reconcileGoalBigChances('A', aBigTotal);

  for (let i = 0; i < aSavesNeeded; i++) {
    const isBig = hBigRem > 0;
    if (isBig) hBigRem--;
    events.push({
      id: `ev_sv_a_${i}`,
      minute: pickFreeMinute(4, 87),
      kind: 'SAVE',
      side: 'H',
      primaryPlayer: pickAttacker('H'),
      secondaryPlayer: pickAttacker('H'),
      xgDelta: 0,
      isBigChance: isBig,
      isKeyPass: isBig || rng() < 0.55,
    });
  }
  for (let i = 0; i < hSavesNeeded; i++) {
    const isBig = aBigRem > 0;
    if (isBig) aBigRem--;
    events.push({
      id: `ev_sv_h_${i}`,
      minute: pickFreeMinute(4, 87),
      kind: 'SAVE',
      side: 'A',
      primaryPlayer: pickAttacker('A'),
      secondaryPlayer: pickAttacker('A'),
      xgDelta: 0,
      isBigChance: isBig,
      isKeyPass: isBig || rng() < 0.55,
    });
  }
  for (let i = 0; i < hMissNeeded; i++) {
    const isBig = hBigRem > 0;
    if (isBig) hBigRem--;
    events.push({
      id: `ev_ms_h_${i}`,
      minute: pickFreeMinute(4, 87),
      kind: 'MISS',
      side: 'H',
      primaryPlayer: pickAttacker('H'),
      secondaryPlayer: pickAttacker('H'),
      xgDelta: 0,
      isBigChance: isBig,
      isKeyPass: isBig || rng() < 0.4,
    });
  }
  for (let i = 0; i < aMissNeeded; i++) {
    const isBig = aBigRem > 0;
    if (isBig) aBigRem--;
    events.push({
      id: `ev_ms_a_${i}`,
      minute: pickFreeMinute(4, 87),
      kind: 'MISS',
      side: 'A',
      primaryPlayer: pickAttacker('A'),
      secondaryPlayer: pickAttacker('A'),
      xgDelta: 0,
      isBigChance: isBig,
      isKeyPass: isBig || rng() < 0.4,
    });
  }

  const distributeXg = (side: 'H' | 'A', totalXg: number) => {
    const sideShots = events.filter((e) => e.side === side && (e.kind === 'G' || e.kind === 'SAVE' || e.kind === 'MISS'));
    if (!sideShots.length || totalXg <= 0) return;
    const weights = sideShots.map((e) =>
      e.kind === 'G' ? (e.goalType === 'Penalty' ? 0.76 : 0.34) : e.isBigChance ? 0.24 : e.kind === 'SAVE' ? 0.12 : 0.06
    );
    const wSum = weights.reduce((a, b) => a + b, 0) || 1;
    let running = 0;
    sideShots.forEach((e, idx) => {
      if (idx === sideShots.length - 1) {
        e.xgDelta = Math.max(0, Number((totalXg - running).toFixed(2)));
      } else {
        const val = Number(((weights[idx] / wSum) * totalXg).toFixed(2));
        e.xgDelta = val;
        running += val;
      }
    });
  };
  distributeXg('H', match.xg?.[0] ?? Number((hShots * 0.12).toFixed(2)));
  distributeXg('A', match.xg?.[1] ?? Number((aShots * 0.12).toFixed(2)));

  // Exact optional stats (0 if missing on older records, never invent phantom corners/offsides/fouls)
  const hFoulsTotal = Math.max(hYellows + hReds, match.fouls?.[0] ?? hYellows + hReds);
  const aFoulsTotal = Math.max(aYellows + aReds, match.fouls?.[1] ?? aYellows + aReds);
  const pickDefender = (side: 'H' | 'A') => {
    const list = (side === 'H' ? homePlayers : awayPlayers).filter((p) => p.slotPos !== 'GK');
    return list[Math.floor(rng() * Math.max(1, list.length))]?.name || 'Defender';
  };
  for (let i = hYellows + hReds; i < hFoulsTotal; i++) {
    events.push({ id: `ev_fl_h_${i}`, minute: pickFreeMinute(3, 86), kind: 'FOUL', side: 'H', primaryPlayer: pickDefender('H'), secondaryPlayer: null, xgDelta: 0 });
  }
  for (let i = aYellows + aReds; i < aFoulsTotal; i++) {
    events.push({ id: `ev_fl_a_${i}`, minute: pickFreeMinute(3, 86), kind: 'FOUL', side: 'A', primaryPlayer: pickDefender('A'), secondaryPlayer: null, xgDelta: 0 });
  }

  const hCorners = match.corners?.[0] ?? 0;
  const aCorners = match.corners?.[1] ?? 0;
  for (let i = 0; i < hCorners; i++) {
    events.push({ id: `ev_cr_h_${i}`, minute: pickFreeMinute(5, 87), kind: 'CORNER', side: 'H', primaryPlayer: pickAttacker('H'), secondaryPlayer: null, xgDelta: 0 });
  }
  for (let i = 0; i < aCorners; i++) {
    events.push({ id: `ev_cr_a_${i}`, minute: pickFreeMinute(5, 87), kind: 'CORNER', side: 'A', primaryPlayer: pickAttacker('A'), secondaryPlayer: null, xgDelta: 0 });
  }

  const hOff = match.offsides?.[0] ?? 0;
  const aOff = match.offsides?.[1] ?? 0;
  for (let i = 0; i < hOff; i++) {
    events.push({ id: `ev_of_h_${i}`, minute: pickFreeMinute(6, 86), kind: 'OFFSIDE', side: 'H', primaryPlayer: pickAttacker('H'), secondaryPlayer: null, xgDelta: 0 });
  }
  for (let i = 0; i < aOff; i++) {
    events.push({ id: `ev_of_a_${i}`, minute: pickFreeMinute(6, 86), kind: 'OFFSIDE', side: 'A', primaryPlayer: pickAttacker('A'), secondaryPlayer: null, xgDelta: 0 });
  }

  events.sort((a, b) => a.minute - b.minute);

  const posH = clamp(match.pos?.[0] ?? 50, 22, 78);
  const totalPassPool = 680 + Math.round((rng() - 0.5) * 90);
  const homeTargetPasses = Math.round((totalPassPool * posH) / 100);
  const awayTargetPasses = totalPassPool - homeTargetPasses;

  return { events, homeTargetPasses, awayTargetPasses };
}

export class MatchEngine3D {
  public readonly match: MatchResult;
  public readonly players: PitchPlayerRuntime[];
  public readonly homeColors: { primary: string; secondary: string };
  public readonly awayColors: { primary: string; secondary: string };
  public readonly homeFormation: string;
  public readonly awayFormation: string;
  public readonly homeOutFormation: string;
  public readonly awayOutFormation: string;
  public readonly homeStyle: string;
  public readonly awayStyle: string;

  private readonly homeBench: Player[];
  private readonly awayBench: Player[];
  private readonly schedule: ScheduledMatchEvent[];
  private readonly homeTargetPasses: number;
  private readonly awayTargetPasses: number;
  private readonly rng: () => number;

  private nextEventIdx = 0;
  private minute = 0;
  private playState: EnginePlayState = 'SET_PIECE_WALKUP';
  private stateTimer = 0;

  // Continuous Ball State (NEVER teleports — moves via carry, roll, pass, or flight)
  private ballWX = 0;
  private ballWZ = 0;
  private ballHeight = 0;
  private carrierIdx: number | null = null;
  private possSide: 'H' | 'A' = 'H';
  private tackleCooldown = 0;

  // Anti-ping-pong memory so AI circulates naturally
  private lastPasserIdx = -1;
  private prevPasserIdx = -1;

  // Open-play pass flight
  private passActive = false;
  private passFromIdx = -1;
  private passToIdx = -1;
  private passStartX = 0;
  private passStartZ = 0;
  private passStartH = 0;
  private passTargetX = 0;
  private passTargetZ = 0;
  private passElapsed = 0;
  private passDuration = 0.5;
  private passPeakHeight = 0;
  private aiCarryTimer = 0.65;

  // Queued director events waiting for causal on-pitch moments
  private pendingAttackEvent: ScheduledMatchEvent | null = null;
  private pendingCornerEvent: ScheduledMatchEvent | null = null;
  private pendingFoulEvent: ScheduledMatchEvent | null = null;
  private pendingOffsideEvent: ScheduledMatchEvent | null = null;
  private attackBuildTimer = 0;
  private causalWaitTimer = 0;
  private soloRunTimer = 0;
  private crossSetupLaunched = false;
  private causalCornerDeflect = false;
  private throwInCooldown = 20;

  // Active stoppage / set-piece / shot flight state
  private activeEvent: ScheduledMatchEvent | null = null;
  private setPieceType: SetPieceType = 'KICKOFF';
  private setPieceSide: 'H' | 'A' = 'H';
  private setPieceSpotX = 0;
  private setPieceSpotZ = 0;
  private setPieceTakerIdx = 9;
  private setPieceTargetIdx = 7;
  private setPieceMinPause = 0.85;

  private flightStartX = 0;
  private flightStartZ = 0;
  private flightTargetX = 0;
  private flightTargetZ = 0;
  private flightSwerveZ = 0;
  private flightPeakH = 0.8;
  private flightEndH = 0.2;
  private flightDuration = 0.85;
  private eventShooterIdx = 9;
  private eventAssisterIdx = 7;
  private eventGkIdx = 11;
  private stoppageFoulerIdx = -1;

  // Referee continuous state
  private refWX = -4;
  private refWZ = 8;
  private refVx = 0;
  private refVz = 0;
  private refSpeedMps = 0;
  private refPose: ActorPoseState = 'normal';

  // Live Stat Tallies
  private homeGoals = 0;
  private awayGoals = 0;
  private homeShots = 0;
  private awayShots = 0;
  private homeSot = 0;
  private awaySot = 0;
  private homeSaves = 0;
  private awaySaves = 0;
  private homeKeyPasses = 0;
  private awayKeyPasses = 0;
  private homeBigChances = 0;
  private awayBigChances = 0;
  private homeXg = 0;
  private awayXg = 0;
  private homeCorners = 0;
  private awayCorners = 0;
  private homeFouls = 0;
  private awayFouls = 0;
  private homeOffsides = 0;
  private awayOffsides = 0;
  private homeYellows = 0;
  private awayYellows = 0;
  private homeReds = 0;
  private awayReds = 0;
  private homeSubs = 0;
  private awaySubs = 0;
  private homeAiPasses = 0;
  private awayAiPasses = 0;
  private homeGoalTypes: Partial<Record<GoalType, number>> = {};
  private awayGoalTypes: Partial<Record<GoalType, number>> = {};
  private aiStatusText = 'Kickoff · Teams taking starting shape';
  private eventBannerText: string | null = null;
  private bannerTimer = 0;
  private recentFeed: LiveFeedItem[] = [];
  public onSubstitution?: (slotGlobalIdx: number, newJerseyNum: number) => void;

  constructor(match: MatchResult, state: StateFile | null | undefined) {
    this.match = match;
    this.rng = makePrng(hashStr(`${match.h}_${match.a}_${match.sc}_${match.week || 0}`));

    const homeClub = findClubInState(state, match.h);
    const awayClub = findClubInState(state, match.a);

    this.homeFormation = homeClub?.in_possession_formation || '4-3-3';
    this.homeOutFormation = homeClub?.out_of_possession_formation || this.homeFormation;
    this.awayFormation = awayClub?.in_possession_formation || '4-2-3-1';
    this.awayOutFormation = awayClub?.out_of_possession_formation || this.awayFormation;
    this.homeStyle = homeClub?.playing_style || 'Balanced';
    this.awayStyle = awayClub?.playing_style || 'Counter-Attack';

    const rawHomeColors = homeClub?.colors || { primary: '#f59e0b', secondary: '#1e293b' };
    const rawAwayColors = awayClub?.colors || { primary: '#38bdf8', secondary: '#0f172a' };
    this.homeColors = rawHomeColors;
    this.awayColors = resolveAwayKitColors(rawHomeColors, rawAwayColors);

    const hEvNames = new Set((match.ev || []).filter((e) => e[2] === 'H').map((e) => e[3]));
    const aEvNames = new Set((match.ev || []).filter((e) => e[2] === 'A').map((e) => e[3]));
    const hSubOut = new Set((match.ev || []).filter((e) => e[1] === 'S' && e[2] === 'H').map((e) => e[3]));
    const aSubOut = new Set((match.ev || []).filter((e) => e[1] === 'S' && e[2] === 'A').map((e) => e[3]));

    const homeSquad = homeClub?.players?.length
      ? homeClub.players
      : buildSyntheticSquad('H', Array.from(hEvNames), this.homeFormation);
    const awaySquad = awayClub?.players?.length
      ? awayClub.players
      : buildSyntheticSquad('A', Array.from(aEvNames), this.awayFormation);

    const hAssigned = assignPlayersToFormation(homeSquad, this.homeFormation, this.homeOutFormation, 'H', hSubOut, hEvNames);
    const aAssigned = assignPlayersToFormation(awaySquad, this.awayFormation, this.awayOutFormation, 'A', aSubOut, aEvNames);

    this.players = [...hAssigned.starters, ...aAssigned.starters];
    this.homeBench = hAssigned.bench;
    this.awayBench = aAssigned.bench;

    const built = buildScheduledEvents(match, hAssigned.starters, aAssigned.starters, this.rng);
    this.schedule = built.events;
    this.homeTargetPasses = built.homeTargetPasses;
    this.awayTargetPasses = built.awayTargetPasses;

    // Start cleanly with a brisk Kickoff walkup from center circle
    this.setPieceType = 'KICKOFF';
    this.setPieceSide = 'H';
    this.setPieceSpotX = 0;
    this.setPieceSpotZ = 0;
    this.setPieceTakerIdx = this.pickSlotPlayer('H', ['ST', 'CAM', 'CM']);
    this.setPieceTargetIdx = this.pickSlotPlayer('H', ['CM', 'CDM']);
    this.players[this.setPieceTakerIdx].wx = -0.9;
    this.players[this.setPieceTakerIdx].wz = 0;
    this.ballWX = 0;
    this.ballWZ = 0;
    this.setPieceMinPause = 0.7;
  }

  private pickSlotPlayer(side: 'H' | 'A', roles: string[]): number {
    const start = side === 'H' ? 0 : 11;
    for (const r of roles) {
      for (let i = start; i < start + 11; i++) {
        if (!this.players[i].sentOff && this.players[i].slotPos === r) return i;
      }
    }
    return start + 5;
  }

  private findPlayerIndexByName(side: 'H' | 'A', name: string | null | undefined, fallbackAttacking = true): number {
    const start = side === 'H' ? 0 : 11;
    const end = start + 11;
    if (name) {
      for (let i = start; i < end; i++) {
        if (!this.players[i].sentOff && this.players[i].name === name) return i;
      }
      const sn = shortName(name);
      for (let i = start; i < end; i++) {
        if (!this.players[i].sentOff && this.players[i].shortName === sn) return i;
      }
    }
    if (fallbackAttacking) {
      let best = start + 9;
      let bestScore = -1;
      for (let i = start; i < end; i++) {
        const p = this.players[i];
        if (p.sentOff || p.slotPos === 'GK') continue;
        const sc = p.finishing + (p.slotPos === 'ST' ? 25 : ['LW', 'RW', 'CAM'].includes(p.slotPos) ? 16 : 0);
        if (sc > bestScore) {
          bestScore = sc;
          best = i;
        }
      }
      return best;
    }
    return start + 5;
  }

  private pushFeed(ev: LiveFeedItem): void {
    this.recentFeed.unshift(ev);
    if (this.recentFeed.length > 8) this.recentFeed.length = 8;
  }

  private hasPendingEvents(): boolean {
    return Boolean(
      this.pendingAttackEvent ||
        this.pendingCornerEvent ||
        this.pendingFoulEvent ||
        this.pendingOffsideEvent ||
        this.causalCornerDeflect
    );
  }

  private isMatchFinished(): boolean {
    return (
      this.minute >= MATCH_TOTAL_MINUTES &&
      this.nextEventIdx >= this.schedule.length &&
      this.playState === 'OPEN_PLAY' &&
      !this.hasPendingEvents()
    );
  }

  public jumpToNextEvent(): void {
    const startIdx = this.nextEventIdx;
    let safety = 0;
    while (safety < 700 && !this.isMatchFinished()) {
      this.step(0.08);
      safety++;
      if (
        this.nextEventIdx > startIdx ||
        (this.playState === 'SET_PIECE_WALKUP' && this.stateTimer < 0.2 && safety > 3)
      ) {
        break;
      }
    }
  }

  public step(dt: number): void {
    if (this.isMatchFinished()) {
      this.aiStatusText = `Full Time · ${this.match.h} ${this.homeGoals}–${this.awayGoals} ${this.match.a}`;
      for (const p of this.players) {
        p.vx = 0;
        p.vz = 0;
        p.speedMps = 0;
        p.kickPulse = Math.max(0, p.kickPulse - dt * 3);
      }
      this.refSpeedMps = 0;
      return;
    }

    const maxStep = 0.035;
    let rem = Math.min(0.45, Math.max(0.001, dt));
    while (rem > 0.0001) {
      const h = Math.min(maxStep, rem);
      this.stepSub(h);
      rem -= h;
    }
  }

  private moveBallSmoothlyToward(tx: number, tz: number, speedMps: number, dt: number): boolean {
    const dx = tx - this.ballWX;
    const dz = tz - this.ballWZ;
    const dist = Math.hypot(dx, dz);
    if (dist <= speedMps * dt + 0.08) {
      this.ballWX = tx;
      this.ballWZ = tz;
      return true;
    }
    this.ballWX += (dx / dist) * speedMps * dt;
    this.ballWZ += (dz / dist) * speedMps * dt;
    return false;
  }

  private stepSub(dt: number): void {
    this.tackleCooldown = Math.max(0, this.tackleCooldown - dt);
    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - dt);
      if (this.bannerTimer === 0) this.eventBannerText = null;
    }

    const clockRunning = this.playState === 'OPEN_PLAY';
    if (clockRunning) {
      const clockCap = this.nextEventIdx < this.schedule.length || this.hasPendingEvents() ? 96.0 : MATCH_TOTAL_MINUTES;
      this.minute = Math.min(clockCap, this.minute + dt / SIM_SECONDS_PER_MINUTE);
      this.throwInCooldown = Math.max(0, this.throwInCooldown - dt);
    }

    // Consume scheduled events strictly in chronological order when open play has no active causal setup
    if (this.playState === 'OPEN_PLAY' && !this.hasPendingEvents() && this.nextEventIdx < this.schedule.length) {
      const due = this.schedule[this.nextEventIdx];
      if (this.minute >= due.minute) {
        this.nextEventIdx++;
        if (due.kind === 'S') {
          this.executeSubstitution(due);
        } else {
          this.routeScheduledEvent(due);
        }
      }
    }

    // State machine step
    if (this.playState === 'OPEN_PLAY') {
      this.stepOpenPlayAI(dt);
    } else if (this.playState === 'STOPPAGE_FOUL_CARD') {
      this.stepStoppageFoulCard(dt);
    } else if (this.playState === 'SET_PIECE_WALKUP') {
      this.stepSetPieceWalkup(dt);
    } else if (this.playState === 'BALL_FLIGHT') {
      this.stepBallFlight(dt);
    } else if (this.playState === 'GOAL_CELEBRATE') {
      this.stepGoalCelebrate(dt);
    }

    // Continuous velocity-clamped movement + full collision solver for all 22 players + REF
    this.updateAllActorsPhysics(dt);
  }

  private executeSubstitution(ev: ScheduledMatchEvent): void {
    const side = ev.side;
    const outIdx = this.findPlayerIndexByName(side, ev.primaryPlayer, false);
    const slotPlayer = this.players[outIdx];
    const bench = side === 'H' ? this.homeBench : this.awayBench;

    let inCandidate: Player | undefined;
    if (ev.secondaryPlayer) {
      const bIdx = bench.findIndex((p) => p.name === ev.secondaryPlayer);
      if (bIdx !== -1) inCandidate = bench.splice(bIdx, 1)[0];
    }
    if (!inCandidate && bench.length > 0) inCandidate = bench.shift();

    const inName = ev.secondaryPlayer || inCandidate?.name || `${side} Sub`;
    const newNum = clamp(slotPlayer.jerseyNum + 11, 12, 39);

    slotPlayer.id = inCandidate?.id || `${slotPlayer.id}_sub`;
    slotPlayer.name = inName;
    slotPlayer.shortName = shortName(inName);
    slotPlayer.jerseyNum = newNum;
    slotPlayer.subbedInAtMin = Math.round(ev.minute);
    slotPlayer.yellowCards = 0;
    if (inCandidate?.attributes) {
      slotPlayer.pace = inCandidate.attributes.Pace;
      slotPlayer.passing = inCandidate.attributes.Passing;
      slotPlayer.vision = inCandidate.attributes.Vision;
      slotPlayer.dribbling = inCandidate.attributes.Dribbling;
      slotPlayer.finishing = inCandidate.attributes.Finishing;
      slotPlayer.offTheBall = inCandidate.attributes.Off_the_Ball;
    }

    if (side === 'H') this.homeSubs++;
    else this.awaySubs++;

    this.onSubstitution?.(outIdx, newNum);
    this.eventBannerText = `SUB (${side === 'H' ? this.match.h : this.match.a}): ${shortName(inName)} replaces ${shortName(ev.primaryPlayer)}`;
    this.bannerTimer = 2.6;
    this.pushFeed({
      id: ev.id,
      minute: Math.round(ev.minute),
      side,
      kind: 'S',
      text: `${Math.round(ev.minute)}' SUB: ${shortName(inName)} on for ${shortName(ev.primaryPlayer)}`,
    });
  }

  private routeScheduledEvent(ev: ScheduledMatchEvent): void {
    const defSide = ev.side === 'H' ? 'A' : 'H';
    this.eventShooterIdx = this.findPlayerIndexByName(ev.side, ev.primaryPlayer, true);
    this.eventAssisterIdx = ev.secondaryPlayer
      ? this.findPlayerIndexByName(ev.side, ev.secondaryPlayer, false)
      : this.pickSlotPlayer(ev.side, ['CAM', 'CM', 'LW', 'RW']);
    if (this.eventAssisterIdx === this.eventShooterIdx) {
      this.eventAssisterIdx = this.pickSlotPlayer(ev.side, ['CM', 'CDM', 'RB', 'LB']);
    }
    this.eventGkIdx = defSide === 'H' ? 0 : 11;
    this.causalWaitTimer = 0;

    // 1. Fouls / Yellow / Red Cards -> Trigger causally on defender challenge near ball
    if (ev.kind === 'Y' || ev.kind === 'R' || ev.kind === 'FOUL') {
      this.pendingFoulEvent = ev;
      this.stoppageFoulerIdx = this.findPlayerIndexByName(ev.side, ev.primaryPlayer, false);
      return;
    }

    // 2. Offside -> Trigger causally on forward through-ball
    if (ev.kind === 'OFFSIDE') {
      this.pendingOffsideEvent = ev;
      return;
    }

    // 3. Corner -> Build attacking wing/shot deflection behind goal line BEFORE corner walkup
    if (ev.kind === 'CORNER' || (ev.kind === 'G' && ev.goalType === 'Direct Corner')) {
      this.pendingCornerEvent = ev;
      return;
    }

    // 4. Open-Play & Set-Piece Goals ('Penalty', 'Free Kick', etc.), Saves & Misses
    this.pendingAttackEvent = ev;
    this.attackBuildTimer = 0;
    this.soloRunTimer = 0;
    this.crossSetupLaunched = false;
    this.activeEvent = null;
  }

  private triggerFoulStoppage(ev: ScheduledMatchEvent, foulerIdx: number): void {
    const defSide = ev.side === 'H' ? 'A' : 'H';
    this.pendingFoulEvent = null;
    this.activeEvent = ev;
    this.passActive = false;
    this.carrierIdx = null;
    this.ballHeight = 0;
    this.stoppageFoulerIdx = foulerIdx;
    this.playState = 'STOPPAGE_FOUL_CARD';
    this.stateTimer = 0;
    this.possSide = defSide;

    if (ev.side === 'H') this.homeFouls++;
    else this.awayFouls++;

    if (ev.kind === 'Y') {
      if (ev.side === 'H') this.homeYellows++;
      else this.awayYellows++;
      this.players[foulerIdx].yellowCards++;
      this.refPose = 'card_yellow';
      this.eventBannerText = `YELLOW CARD: ${this.players[foulerIdx].name}`;
      this.bannerTimer = 2.4;
      this.aiStatusText = `Foul & Yellow Card for ${this.players[foulerIdx].shortName}`;
      this.pushFeed({
        id: ev.id,
        minute: Math.round(ev.minute),
        side: ev.side,
        kind: 'Y',
        text: `${Math.round(ev.minute)}' Yellow Card: ${this.players[foulerIdx].shortName}`,
      });
    } else if (ev.kind === 'R') {
      if (ev.side === 'H') this.homeReds++;
      else this.awayReds++;
      this.players[foulerIdx].sentOff = true;
      this.refPose = 'card_red';
      this.eventBannerText = `RED CARD! ${this.players[foulerIdx].name} sent off!`;
      this.bannerTimer = 3.0;
      this.aiStatusText = `RED CARD! ${this.players[foulerIdx].shortName} sent off`;
      this.pushFeed({
        id: ev.id,
        minute: Math.round(ev.minute),
        side: ev.side,
        kind: 'R',
        text: `${Math.round(ev.minute)}' RED CARD: ${this.players[foulerIdx].shortName}`,
      });
    } else {
      this.aiStatusText = `Whistle! Foul by ${this.players[foulerIdx].shortName}`;
    }
  }

  private launchCornerDeflection(ev: ScheduledMatchEvent, attackerIdx: number): void {
    const attDir = ev.side === 'H' ? 1 : -1;
    const defSide = ev.side === 'H' ? 'A' : 'H';
    this.pendingCornerEvent = null;
    this.causalCornerDeflect = true;
    this.activeEvent = ev;
    this.eventShooterIdx = attackerIdx;
    this.eventGkIdx = defSide === 'H' ? 0 : 11;

    this.players[attackerIdx].kickPulse = 1.0;
    const cornerSign = this.ballWZ >= 0 ? 1 : -1;
    this.players[this.eventGkIdx].pose = cornerSign > 0 ? 'dive_right' : 'dive_left';

    this.playState = 'BALL_FLIGHT';
    this.stateTimer = 0;
    this.carrierIdx = null;
    this.passActive = false;
    this.flightStartX = this.ballWX;
    this.flightStartZ = this.ballWZ;
    this.flightTargetX = attDir * 52.8;
    this.flightTargetZ = cornerSign * (6.2 + this.rng() * 3.5);
    this.flightSwerveZ = 0;
    this.flightPeakH = 1.45;
    this.flightEndH = 0.05;
    const dist = Math.hypot(this.flightTargetX - this.flightStartX, this.flightTargetZ - this.flightStartZ);
    this.flightDuration = clamp(dist / 25, 0.38, 0.95);
    this.aiStatusText = `${this.players[attackerIdx].shortName} drives shot deflected behind!`;
  }

  private enterSetPieceWalkup(
    type: SetPieceType,
    side: 'H' | 'A',
    spotX: number,
    spotZ: number,
    minPauseSec: number
  ): void {
    this.playState = 'SET_PIECE_WALKUP';
    this.stateTimer = 0;
    this.setPieceType = type;
    this.setPieceSide = side;
    this.possSide = side;
    this.setPieceSpotX = spotX;
    this.setPieceSpotZ = spotZ;
    this.setPieceMinPause = minPauseSec;
    this.carrierIdx = null;
    this.passActive = false;

    if (type === 'CORNER') {
      this.setPieceTakerIdx =
        this.activeEvent?.kind === 'G' && this.activeEvent.goalType === 'Direct Corner'
          ? this.eventShooterIdx
          : this.pickSlotPlayer(side, ['LW', 'RW', 'LM', 'RM', 'CAM']);
      this.setPieceTargetIdx = this.pickSlotPlayer(side, ['ST', 'CB', 'CM']);
    } else if (type === 'PENALTY' || (type === 'FREE_KICK' && this.activeEvent?.kind === 'G')) {
      this.setPieceTakerIdx = this.eventShooterIdx;
      this.setPieceTargetIdx = this.eventShooterIdx;
    } else if (type === 'GOAL_KICK') {
      this.setPieceTakerIdx = side === 'H' ? 0 : 11;
      this.setPieceTargetIdx = this.pickSlotPlayer(side, ['CB', 'LB', 'RB']);
    } else if (type === 'KICKOFF') {
      this.setPieceTakerIdx = this.pickSlotPlayer(side, ['ST', 'CAM', 'CM']);
      this.setPieceTargetIdx = this.pickSlotPlayer(side, ['CM', 'CDM']);
    } else if (type === 'THROW_IN') {
      this.setPieceTakerIdx = this.pickNearestSideThrower(side, spotX, spotZ);
      this.setPieceTargetIdx = this.pickBestThrowTarget(side, this.setPieceTakerIdx, spotX, spotZ);
    } else {
      this.setPieceTakerIdx = this.pickSlotPlayer(side, ['CDM', 'CM', 'CB', 'LB', 'RB']);
      this.setPieceTargetIdx = this.pickSlotPlayer(side, ['CM', 'CAM', 'LW', 'RW']);
    }
  }

  private pickNearestSideThrower(side: 'H' | 'A', spotX: number, spotZ: number): number {
    const start = side === 'H' ? 0 : 11;
    let best = start + 2;
    let bestScore = 9999;
    for (let i = start; i < start + 11; i++) {
      const p = this.players[i];
      if (p.sentOff || p.slotPos === 'GK') continue;
      const roleBonus = ['LB', 'RB', 'LM', 'RM', 'LW', 'RW'].includes(p.slotPos) ? -8 : 0;
      const sc = Math.hypot(p.wx - spotX, p.wz - spotZ) + roleBonus;
      if (sc < bestScore) {
        bestScore = sc;
        best = i;
      }
    }
    return best;
  }

  private pickBestThrowTarget(side: 'H' | 'A', takerIdx: number, spotX: number, spotZ: number): number {
    const start = side === 'H' ? 0 : 11;
    let best = start + 5;
    let bestDist = 9999;
    for (let i = start; i < start + 11; i++) {
      const p = this.players[i];
      if (i === takerIdx || p.sentOff || p.slotPos === 'GK') continue;
      const d = Math.hypot(p.wx - spotX, p.wz - spotZ);
      if (d > 5 && d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    return best;
  }

  private stepStoppageFoulCard(dt: number): void {
    this.stateTimer += dt;
    this.ballHeight = 0;

    const pauseDur = this.refPose === 'normal' ? 0.95 : 1.35;
    if (this.stateTimer >= pauseDur) {
      this.refPose = 'normal';
      const fkSpotX = clamp(this.ballWX, -45, 45);
      const fkSpotZ = clamp(this.ballWZ, -28, 28);
      this.activeEvent = null;
      this.enterSetPieceWalkup('FREE_KICK', this.possSide, fkSpotX, fkSpotZ, 0.9);
      this.aiStatusText = `Players setting up for free kick`;
    }
  }

  private stepSetPieceWalkup(dt: number): void {
    this.stateTimer += dt;

    // Ball rolls smoothly along turf to the set piece spot
    const ballSpeed = this.setPieceType === 'KICKOFF' ? 22 : 15;
    const ballAtSpot = this.moveBallSmoothlyToward(this.setPieceSpotX, this.setPieceSpotZ, ballSpeed, dt);
    this.ballHeight = this.setPieceType === 'THROW_IN' && ballAtSpot ? 1.85 : 0;

    const taker = this.players[this.setPieceTakerIdx];
    const distTaker = Math.hypot(taker.wx - this.setPieceSpotX, taker.wz - this.setPieceSpotZ);

    if (this.setPieceType === 'THROW_IN' && ballAtSpot && distTaker < 1.85) {
      taker.pose = 'throw_in';
    }

    // Wait for ball + taker arrival + brief tactical setup (with clean 3.1s safety cap so set pieces never bog down)
    const takerReady = distTaker <= 1.55 || this.stateTimer >= 3.1;
    if (!ballAtSpot || !takerReady || this.stateTimer < this.setPieceMinPause) {
      return;
    }

    taker.kickPulse = 1.0;

    if (this.setPieceType === 'THROW_IN') {
      const target = this.pickBestThrowTarget(this.setPieceSide, this.setPieceTakerIdx, this.setPieceSpotX, this.setPieceSpotZ);
      this.setPieceTargetIdx = target;
      const mate = this.players[target];
      this.launchPass(this.setPieceTakerIdx, target, 1.9, 1.85);
      this.playState = 'OPEN_PLAY';
      this.activeEvent = null;
      this.aiStatusText = `Throw-in: #${taker.jerseyNum} ${taker.shortName} → #${mate.jerseyNum} ${mate.shortName}`;
      return;
    }

    if (this.setPieceType === 'KICKOFF' || this.setPieceType === 'GOAL_KICK' || (this.setPieceType === 'FREE_KICK' && !this.activeEvent)) {
      const target = this.players[this.setPieceTargetIdx];
      this.launchPass(this.setPieceTakerIdx, this.setPieceTargetIdx, this.setPieceType === 'GOAL_KICK' ? 1.6 : 0.14);
      this.playState = 'OPEN_PLAY';
      this.activeEvent = null;
      this.aiStatusText = `${
        this.setPieceType === 'GOAL_KICK' ? 'Goal Kick' : this.setPieceType === 'KICKOFF' ? 'Kickoff' : 'Free Kick'
      }: #${taker.jerseyNum} ${taker.shortName} → #${target.jerseyNum} ${target.shortName}`;
      return;
    }

    if (this.setPieceType === 'CORNER' && (!this.activeEvent || this.activeEvent.kind === 'CORNER')) {
      const boxTarget = this.players[this.setPieceTargetIdx];
      this.launchPass(this.setPieceTakerIdx, this.setPieceTargetIdx, 3.1);
      this.playState = 'OPEN_PLAY';
      this.activeEvent = null;
      this.aiStatusText = `Corner whipped into box toward #${boxTarget.jerseyNum} ${boxTarget.shortName}`;
      return;
    }

    // Set-piece Goal Shot ('Penalty', 'Free Kick', 'Direct Corner')
    if (this.activeEvent) {
      this.fireShotFromPlayer(this.activeEvent, this.setPieceTakerIdx);
    }
  }

  private fireShotFromPlayer(ev: ScheduledMatchEvent, shooterIdx: number): void {
    const attDir = ev.side === 'H' ? 1 : -1;
    const shooter = this.players[shooterIdx];
    const gt = ev.goalType;

    shooter.kickPulse = 1.0;
    if (gt === 'Header') shooter.pose = 'jump';
    else if (gt === 'Volley') shooter.pose = 'volley';
    else if (gt === 'Bicycle Kick') shooter.pose = 'bicycle';
    else if (gt === 'Acrobatic') shooter.pose = 'acrobatic';

    this.playState = 'BALL_FLIGHT';
    this.stateTimer = 0;
    this.activeEvent = ev;
    this.causalCornerDeflect = false;
    this.eventShooterIdx = shooterIdx;
    this.carrierIdx = null;
    this.passActive = false;

    this.flightStartX = this.ballWX;
    this.flightStartZ = this.ballWZ;

    const goalLineX = attDir * 52.5;
    let cornerZ = (this.rng() < 0.5 ? -1 : 1) * (1.7 + this.rng() * 1.45);

    if (ev.kind === 'G') {
      if (gt === 'Near-Post Blast') {
        const sign = Math.abs(this.ballWZ) > 0.5 ? Math.sign(this.ballWZ) : 1;
        cornerZ = sign * 2.95;
      }

      this.flightTargetX = goalLineX + attDir * 1.2;
      this.flightTargetZ = cornerZ;
      this.flightSwerveZ =
        gt === 'Curler'
          ? -Math.sign(this.ballWZ || cornerZ) * 3.15
          : gt === 'Free Kick'
          ? -Math.sign(cornerZ) * 2.75
          : gt === 'Direct Corner'
          ? -Math.sign(this.ballWZ || 1) * 3.65
          : 0;

      this.flightPeakH =
        gt === 'Chip'
          ? 4.35
          : gt === 'Direct Corner'
          ? 2.65
          : gt === 'Free Kick'
          ? 2.45
          : gt === 'Long Shot' || gt === 'Bicycle Kick'
          ? 2.2
          : gt === 'Curler' || gt === 'Header'
          ? 1.95
          : gt === 'Acrobatic'
          ? 1.8
          : gt === 'Volley'
          ? 1.55
          : gt === 'Near-Post Blast' || gt === 'Counter'
          ? 0.9
          : gt === 'Tap-In'
          ? 0.28
          : 1.15;

      this.flightEndH =
        gt === 'Tap-In' ? 0.2 : gt === 'Header' ? 0.32 : gt === 'Long Shot' || gt === 'Free Kick' ? 1.55 : 1.05;

      const shotSpeed =
        gt === 'Chip'
          ? 17
          : gt === 'Long Shot' || gt === 'Near-Post Blast'
          ? 32
          : gt === 'Counter' || gt === 'Volley'
          ? 28
          : 25;
      const dist = Math.hypot(this.flightTargetX - this.flightStartX, this.flightTargetZ - this.flightStartZ);
      this.flightDuration = clamp(dist / shotSpeed, 0.38, 1.25);
      this.players[this.eventGkIdx].pose = cornerZ > 0 ? 'dive_right' : 'dive_left';
      this.aiStatusText = `SHOT (${gt || 'Open Play'}) by ${shooter.shortName}!`;
    } else if (ev.kind === 'SAVE') {
      this.flightTargetX = goalLineX - attDir * 0.7;
      this.flightTargetZ = cornerZ * 0.8;
      this.flightSwerveZ = (this.rng() - 0.5) * 1.0;
      this.flightPeakH = 1.45;
      this.flightEndH = 1.1;
      const dist = Math.hypot(this.flightTargetX - this.flightStartX, this.flightTargetZ - this.flightStartZ);
      this.flightDuration = clamp(dist / 25, 0.42, 1.05);
      this.players[this.eventGkIdx].pose = this.flightTargetZ > 0 ? 'dive_right' : 'dive_left';
      this.aiStatusText = `Shot on target by ${shooter.shortName}!`;
    } else {
      // Miss wide or over bar -> rolls past goal line for goal kick
      this.flightTargetX = goalLineX + attDir * 2.2;
      this.flightTargetZ = (this.rng() < 0.5 ? -1 : 1) * (4.6 + this.rng() * 2.2);
      this.flightSwerveZ = 0;
      this.flightPeakH = 2.4;
      this.flightEndH = 0.05;
      const dist = Math.hypot(this.flightTargetX - this.flightStartX, this.flightTargetZ - this.flightStartZ);
      this.flightDuration = clamp(dist / 24, 0.42, 1.05);
      this.aiStatusText = `${shooter.shortName} pulls the trigger!`;
    }

    if (ev.side === 'H') {
      this.homeShots++;
      this.homeXg = Number((this.homeXg + ev.xgDelta).toFixed(2));
      if (ev.isBigChance) this.homeBigChances++;
      if (ev.isKeyPass) {
        this.homeKeyPasses++;
        this.players[this.eventAssisterIdx].keyPasses++;
      }
      if (ev.kind === 'G' || ev.kind === 'SAVE') this.homeSot++;
    } else {
      this.awayShots++;
      this.awayXg = Number((this.awayXg + ev.xgDelta).toFixed(2));
      if (ev.isBigChance) this.awayBigChances++;
      if (ev.isKeyPass) {
        this.awayKeyPasses++;
        this.players[this.eventAssisterIdx].keyPasses++;
      }
      if (ev.kind === 'G' || ev.kind === 'SAVE') this.awaySot++;
    }
  }

  private stepBallFlight(dt: number): void {
    const ev = this.activeEvent!;
    this.stateTimer += dt;
    const p = clamp(this.stateTimer / this.flightDuration, 0, 1);

    this.ballWX = lerp(this.flightStartX, this.flightTargetX, p);
    this.ballWZ =
      lerp(this.flightStartZ, this.flightTargetZ, p) + Math.sin(p * Math.PI) * this.flightSwerveZ;
    this.ballHeight = Math.sin(p * Math.PI) * (this.flightPeakH * 0.65) + p * this.flightEndH;

    if (p < 1) return;

    const shooter = this.players[this.eventShooterIdx];
    const gk = this.players[this.eventGkIdx];
    shooter.pose = 'normal';
    gk.pose = 'normal';

    if (this.causalCornerDeflect) {
      this.causalCornerDeflect = false;
      const attDir = ev.side === 'H' ? 1 : -1;
      const cornerZ = this.ballWZ < 0 ? -33.2 : 33.2;
      if (ev.kind === 'CORNER') {
        if (ev.side === 'H') this.homeCorners++;
        else this.awayCorners++;
        this.activeEvent = null;
      }
      this.enterSetPieceWalkup('CORNER', ev.side, attDir * 51.8, cornerZ, 1.05);
      this.aiStatusText = `Deflected behind! Corner won (${ev.side === 'H' ? this.match.h : this.match.a})`;
      return;
    }

    if (ev.kind === 'G') {
      shooter.goals++;
      if (ev.secondaryPlayer) this.players[this.eventAssisterIdx].assists++;
      const gt = ev.goalType || 'Open Play';
      if (ev.side === 'H') {
        this.homeGoals++;
        this.homeGoalTypes[gt] = (this.homeGoalTypes[gt] || 0) + 1;
      } else {
        this.awayGoals++;
        this.awayGoalTypes[gt] = (this.awayGoalTypes[gt] || 0) + 1;
      }
      shooter.pose = 'celebrate';
      const astTxt = ev.secondaryPlayer ? ` · Ast: ${shortName(ev.secondaryPlayer)}` : '';
      this.eventBannerText = `GOAL (${gt})! ${shooter.name}${astTxt}`;
      this.bannerTimer = 3.0;
      this.aiStatusText = this.eventBannerText;
      this.pushFeed({
        id: ev.id,
        minute: Math.round(ev.minute),
        side: ev.side,
        kind: 'G',
        text: `${Math.round(ev.minute)}' GOAL (${gt}): ${shooter.shortName}${astTxt}`,
      });
      this.playState = 'GOAL_CELEBRATE';
      this.stateTimer = 0;
    } else if (ev.kind === 'SAVE') {
      gk.saves++;
      if (ev.side === 'H') this.awaySaves++;
      else this.homeSaves++;
      this.aiStatusText = `SAVE! ${gk.shortName} denies ${shooter.shortName}`;
      this.pushFeed({
        id: ev.id,
        minute: Math.round(ev.minute),
        side: ev.side === 'H' ? 'A' : 'H',
        kind: 'SAVE',
        text: `${Math.round(ev.minute)}' Save by ${gk.shortName} (${shooter.shortName} shot)`,
      });
      this.activeEvent = null;
      this.possSide = ev.side === 'H' ? 'A' : 'H';
      this.carrierIdx = this.eventGkIdx;
      this.ballHeight = 0;
      this.aiCarryTimer = 0.75;
      this.playState = 'OPEN_PLAY';
    } else {
      // Missed shot -> Goal Kick walkup
      this.activeEvent = null;
      const defSide = ev.side === 'H' ? 'A' : 'H';
      const gkX = defSide === 'H' ? -47.0 : 47.0;
      this.enterSetPieceWalkup('GOAL_KICK', defSide, gkX, 2.2, 0.85);
      this.aiStatusText = `Shot wide by ${shooter.shortName} · Goal kick`;
    }
  }

  private stepGoalCelebrate(dt: number): void {
    this.stateTimer += dt;
    this.ballHeight = Math.max(0, this.ballHeight - dt * 3.0);
    if (this.stateTimer >= 1.45) {
      this.players[this.eventShooterIdx].pose = 'normal';
      const concededSide = this.activeEvent?.side === 'H' ? 'A' : 'H';
      this.activeEvent = null;
      this.enterSetPieceWalkup('KICKOFF', concededSide, 0, 0, 0.75);
      this.eventBannerText = `KICKOFF · ${concededSide === 'H' ? this.match.h : this.match.a} restart`;
      this.bannerTimer = 1.6;
      this.aiStatusText = `Teams back in own halves for kickoff`;
    }
  }

  private launchPass(fromIdx: number, toIdx: number, peakH: number, startH = 0): void {
    const from = this.players[fromIdx];
    const to = this.players[toIdx];
    const attDir = from.side === 'H' ? 1 : -1;
    const dist = Math.hypot(to.wx - from.wx, to.wz - from.wz);
    const isThrough = peakH < 1.2 && (to.wx - from.wx) * attDir > 9;

    this.passActive = true;
    this.passFromIdx = fromIdx;
    this.passToIdx = toIdx;
    this.passStartX = this.ballWX;
    this.passStartZ = this.ballWZ;
    this.passStartH = startH;
    this.passTargetX = clamp(to.wx + to.vx * 0.22 + attDir * (isThrough ? 1.5 : 0.2), -50, 50);
    this.passTargetZ = clamp(to.wz + to.vz * 0.22, -32.2, 32.2);
    this.passElapsed = 0;
    this.passDuration = clamp(dist / (peakH > 1.8 ? 22 : 23), 0.28, 1.15);
    this.passPeakHeight = peakH;

    from.kickPulse = 0.85;
    this.prevPasserIdx = this.lastPasserIdx;
    this.lastPasserIdx = fromIdx;
    this.carrierIdx = null;
  }

  private stepOpenPlayAI(dt: number): void {
    if (this.pendingAttackEvent) this.attackBuildTimer += dt;
    if (this.pendingCornerEvent || this.pendingFoulEvent || this.pendingOffsideEvent) {
      this.causalWaitTimer += dt;
    }

    // 1. Pass in flight -> smooth trajectory & interception checks
    if (this.passActive) {
      this.passElapsed += dt;
      const p = clamp(this.passElapsed / this.passDuration, 0, 1);
      this.ballWX = lerp(this.passStartX, this.passTargetX, p);
      this.ballWZ = lerp(this.passStartZ, this.passTargetZ, p);
      this.ballHeight = lerp(this.passStartH, 0, p) + Math.sin(p * Math.PI) * this.passPeakHeight;

      // Causal Offside Check on forward through-ball
      if (this.pendingOffsideEvent && this.players[this.passFromIdx].side === this.pendingOffsideEvent.side && p > 0.35) {
        const ev = this.pendingOffsideEvent;
        const attDir = ev.side === 'H' ? 1 : -1;
        if ((this.passTargetX - this.passStartX) * attDir > 4 || this.causalWaitTimer > 1.7) {
          this.pendingOffsideEvent = null;
          this.passActive = false;
          this.carrierIdx = null;
          this.ballHeight = 0;
          if (ev.side === 'H') this.homeOffsides++;
          else this.awayOffsides++;
          const defSide = ev.side === 'H' ? 'A' : 'H';
          this.enterSetPieceWalkup('FREE_KICK', defSide, clamp(this.passTargetX, -44, 44), clamp(this.passTargetZ, -27, 27), 0.85);
          this.aiStatusText = `Offside flag against ${this.players[this.eventShooterIdx].shortName}!`;
          return;
        }
      }

      // Ground pass interception check
      if (!this.hasPendingEvents() && this.ballHeight < 0.72 && p > 0.22 && p < 0.82 && this.tackleCooldown <= 0) {
        const oppStart = this.players[this.passFromIdx].side === 'H' ? 11 : 0;
        for (let j = oppStart; j < oppStart + 11; j++) {
          const opp = this.players[j];
          if (opp.sentOff || opp.slotPos === 'GK') continue;
          if (Math.hypot(opp.wx - this.ballWX, opp.wz - this.ballWZ) < 1.15) {
            this.passActive = false;
            this.ballHeight = 0;
            this.carrierIdx = j;
            this.possSide = opp.side;
            this.tackleCooldown = 1.05;
            this.aiCarryTimer = 0.6;
            opp.kickPulse = 0.6;
            this.aiStatusText = `Intercepted by #${opp.jerseyNum} ${opp.shortName}!`;
            return;
          }
        }
      }

      if (p >= 1) {
        this.passActive = false;
        this.ballHeight = 0;
        this.carrierIdx = this.passToIdx;
        const receiver = this.players[this.passToIdx];
        receiver.passesCompleted++;
        if (receiver.side === 'H') this.homeAiPasses++;
        else this.awayAiPasses++;

        // Execute cross/cutback finish or open-play strike right when pass arrives
        if (this.pendingAttackEvent && this.pendingAttackEvent.side === receiver.side) {
          const ev = this.pendingAttackEvent;
          const attDir = ev.side === 'H' ? 1 : -1;
          const gt = ev.goalType;
          const isCrossFinish =
            this.crossSetupLaunched ||
            gt === 'Header' ||
            gt === 'Volley' ||
            gt === 'Bicycle Kick' ||
            gt === 'Acrobatic' ||
            gt === 'Tap-In';

          if (this.passToIdx === this.eventShooterIdx && ((isCrossFinish && this.crossSetupLaunched) || (gt !== 'Solo Run' && receiver.wx * attDir > 18))) {
            this.pendingAttackEvent = null;
            this.fireShotFromPlayer(ev, this.passToIdx);
            return;
          }
          if (this.attackBuildTimer > 4.2) {
            this.pendingAttackEvent = null;
            this.fireShotFromPlayer(ev, this.passToIdx);
            return;
          }
        }

        // Organic Throw-In when sideline pass drifts just out over touchline
        if (
          !this.hasPendingEvents() &&
          this.throwInCooldown <= 0 &&
          Math.abs(receiver.wz) > 28.5 &&
          this.rng() < 0.42
        ) {
          this.throwInCooldown = 20 + this.rng() * 8;
          const throwSide: 'H' | 'A' = receiver.side === 'H' ? 'A' : 'H';
          const touchZ = receiver.wz >= 0 ? 34.0 : -34.0;
          this.enterSetPieceWalkup('THROW_IN', throwSide, clamp(receiver.wx, -46, 46), touchZ, 0.75);
          this.aiStatusText = `Ball out over touchline · Throw-in (${throwSide === 'H' ? this.match.h : this.match.a})`;
          return;
        }

        this.aiCarryTimer = clamp(1.05 - (receiver.tempo / 100) * 0.5 + (this.rng() - 0.5) * 0.3, 0.38, 1.15);
      }
      return;
    }

    if (this.carrierIdx === null) {
      this.carrierIdx = this.pickSlotPlayer(this.possSide, ['CM', 'CDM', 'CAM']);
    }

    const carrier = this.players[this.carrierIdx];
    this.possSide = carrier.side;
    const attDir = carrier.side === 'H' ? 1 : -1;

    // Smooth ball dribble tether at carrier's foot
    const dirX = Math.abs(carrier.vx) > 0.25 ? Math.sign(carrier.vx) : attDir;
    this.moveBallSmoothlyToward(carrier.wx + dirX * 0.82, carrier.wz + 0.12, 15, dt);
    this.ballHeight = 0;

    // Causal Foul trigger: wait for pressing defender challenge near carrier
    if (this.pendingFoulEvent) {
      const fev = this.pendingFoulEvent;
      const fouler = this.players[this.stoppageFoulerIdx];
      const foulDist = Math.hypot(fouler.wx - carrier.wx, fouler.wz - carrier.wz);
      if ((carrier.side !== fev.side && foulDist < 2.7) || this.causalWaitTimer > 1.9) {
        this.triggerFoulStoppage(fev, this.stoppageFoulerIdx);
        return;
      }
    }

    // Causal Offside fallback timeout
    if (this.pendingOffsideEvent && this.causalWaitTimer > 2.2) {
      const oev = this.pendingOffsideEvent;
      this.pendingOffsideEvent = null;
      if (oev.side === 'H') this.homeOffsides++;
      else this.awayOffsides++;
      const defSide = oev.side === 'H' ? 'A' : 'H';
      this.enterSetPieceWalkup('FREE_KICK', defSide, clamp(this.ballWX, -44, 44), clamp(this.ballWZ, -27, 27), 0.85);
      this.aiStatusText = `Offside flag against ${this.players[this.eventShooterIdx].shortName}!`;
      return;
    }

    // Causal Corner deflection trigger
    if (this.pendingCornerEvent && this.pendingCornerEvent.side === carrier.side) {
      if (carrier.wx * attDir > 25 || this.causalWaitTimer > 2.1) {
        this.launchCornerDeflection(this.pendingCornerEvent, this.carrierIdx);
        return;
      }
    }

    // Live Pressing Tackle Turnover (and sideline touchline tackle -> Throw-In!)
    const oppStart = carrier.side === 'H' ? 11 : 0;
    if (this.tackleCooldown <= 0 && carrier.slotPos !== 'GK') {
      for (let j = oppStart; j < oppStart + 11; j++) {
        const opp = this.players[j];
        if (opp.sentOff || opp.slotPos === 'GK') continue;
        const d = Math.hypot(opp.wx - carrier.wx, opp.wz - carrier.wz);
        if (d < 1.25) {
          // Near touchline -> knock out for Throw-In occasionally
          if (!this.hasPendingEvents() && this.throwInCooldown <= 0 && Math.abs(carrier.wz) > 29.5) {
            this.throwInCooldown = 20 + this.rng() * 8;
            const touchZ = carrier.wz >= 0 ? 34.0 : -34.0;
            this.enterSetPieceWalkup('THROW_IN', carrier.side, clamp(carrier.wx, -46, 46), touchZ, 0.75);
            this.aiStatusText = `Tackled out of play · Throw-in (${carrier.side === 'H' ? this.match.h : this.match.a})`;
            return;
          }

          const boost =
            this.pendingAttackEvent?.side === opp.side || this.pendingCornerEvent?.side === opp.side ? 0.36 : 0;
          const winProb = clamp(0.18 + ((opp.tackling - carrier.dribbling) / 100) * 0.22 + boost, 0.1, 0.65);
          this.tackleCooldown = 1.15;
          if (this.rng() < winProb) {
            opp.kickPulse = 0.75;
            this.carrierIdx = j;
            this.possSide = opp.side;
            this.lastPasserIdx = -1;
            this.aiCarryTimer = 0.55;
            this.aiStatusText = `Tackle won by #${opp.jerseyNum} ${opp.shortName}!`;
            return;
          }
          break;
        }
      }
    }

    // Goal-Type Specific Choreography for Pending Attack Events
    if (this.pendingAttackEvent && this.pendingAttackEvent.side === carrier.side) {
      const ev = this.pendingAttackEvent;
      const gt = ev.goalType;

      // Set-piece Goals ('Penalty', 'Free Kick') trigger causally when attacker reaches zone!
      if (ev.kind === 'G' && gt === 'Penalty' && (carrier.wx * attDir > 34 || this.attackBuildTimer > 1.8)) {
        this.pendingAttackEvent = null;
        this.activeEvent = ev;
        this.enterSetPieceWalkup('PENALTY', ev.side, attDir * 41.5, 0, 1.25);
        this.aiStatusText = `PENALTY! ${this.players[this.eventShooterIdx].shortName} steps up to the spot`;
        return;
      }
      if (ev.kind === 'G' && gt === 'Free Kick' && (carrier.wx * attDir > 24 || this.attackBuildTimer > 1.8)) {
        this.pendingAttackEvent = null;
        this.activeEvent = ev;
        this.enterSetPieceWalkup('FREE_KICK', ev.side, attDir * 29.5, clamp(carrier.wz, -9, 9), 1.2);
        this.aiStatusText = `Foul outside the box! ${this.players[this.eventShooterIdx].shortName} over the free kick`;
        return;
      }

      // Cross / Cutback setup ('Header', 'Volley', 'Bicycle Kick', 'Acrobatic', 'Tap-In')
      if (
        !this.crossSetupLaunched &&
        (gt === 'Header' || gt === 'Volley' || gt === 'Bicycle Kick' || gt === 'Acrobatic' || gt === 'Tap-In')
      ) {
        if (this.carrierIdx !== this.eventShooterIdx && (carrier.wx * attDir > 18 || this.attackBuildTimer > 1.7)) {
          this.crossSetupLaunched = true;
          const crossH = gt === 'Tap-In' ? 0.12 : gt === 'Bicycle Kick' ? 2.85 : gt === 'Header' ? 2.55 : 2.3;
          this.launchPass(this.carrierIdx, this.eventShooterIdx, crossH);
          this.aiStatusText =
            gt === 'Tap-In'
              ? `Low cutback across the six-yard box by ${carrier.shortName}!`
              : `Whipped cross into the box by ${carrier.shortName}!`;
          return;
        }
      }

      // 'Solo Run': let shooter visibly weave & carry forward into the box before firing!
      if (gt === 'Solo Run' && this.carrierIdx === this.eventShooterIdx) {
        this.soloRunTimer += dt;
        this.aiStatusText = `SOLO RUN! ${carrier.shortName} weaving past defenders!`;
        if ((carrier.wx * attDir >= 35 && this.soloRunTimer >= 0.85) || this.soloRunTimer >= 1.65) {
          this.pendingAttackEvent = null;
          this.fireShotFromPlayer(ev, this.carrierIdx);
          return;
        }
        return;
      }

      // 'Long Shot': fire from 24–30m range!
      if (gt === 'Long Shot' && this.carrierIdx === this.eventShooterIdx && carrier.wx * attDir >= 21) {
        this.pendingAttackEvent = null;
        this.fireShotFromPlayer(ev, this.carrierIdx);
        return;
      }

      // Standard box strike
      if (this.carrierIdx === this.eventShooterIdx && carrier.wx * attDir > 27) {
        this.pendingAttackEvent = null;
        this.fireShotFromPlayer(ev, this.carrierIdx);
        return;
      }
      if (this.attackBuildTimer > 4.4 && carrier.wx * attDir > 14) {
        this.pendingAttackEvent = null;
        this.fireShotFromPlayer(ev, this.carrierIdx);
        return;
      }
    }

    this.aiCarryTimer -= dt;
    if (this.aiCarryTimer > 0) return;

    // 3. Coded Passing Brain: realistic ground pass distance, progressive triangles, & rare GK backpasses
    let nearestOppDist = 99;
    for (let j = oppStart; j < oppStart + 11; j++) {
      const opp = this.players[j];
      if (opp.sentOff) continue;
      const d = Math.hypot(opp.wx - carrier.wx, opp.wz - carrier.wz);
      if (d < nearestOppDist) nearestOppDist = d;
    }

    if (nearestOppDist > 5.2 && carrier.dribbling >= 74 && carrier.wx * attDir < 33 && this.rng() < 0.34) {
      this.aiCarryTimer = 0.55;
      this.aiStatusText = `Carry: #${carrier.jerseyNum} ${carrier.shortName} driving into space`;
      return;
    }

    const teamStart = carrier.side === 'H' ? 0 : 11;
    let bestTargetIdx = -1;
    let bestScore = -9999;

    for (let i = teamStart; i < teamStart + 11; i++) {
      if (i === this.carrierIdx) continue;
      const mate = this.players[i];
      if (mate.sentOff) continue;

      const dx = mate.wx - carrier.wx;
      const dz = mate.wz - carrier.wz;
      const dist = Math.hypot(dx, dz);
      // Ground passes capped <= 28m; >28m only allowed for lofted wing switches by high-vision players
      const isLongSwitch = dist > 28 && Math.abs(dz) > 16 && carrier.vision >= 72;
      if (dist < 4.5 || (dist > 28 && !isLongSwitch) || dist > 42) continue;

      let laneClearance = 12;
      const lenSq = dx * dx + dz * dz;
      for (let j = oppStart; j < oppStart + 11; j++) {
        const opp = this.players[j];
        if (opp.sentOff) continue;
        const proj = clamp(((opp.wx - carrier.wx) * dx + (opp.wz - carrier.wz) * dz) / lenSq, 0, 1);
        const cx = carrier.wx + proj * dx;
        const cz = carrier.wz + proj * dz;
        const dLane = Math.hypot(opp.wx - cx, opp.wz - cz);
        if (dLane < laneClearance) laneClearance = dLane;
      }

      const forwardGain = dx * attDir;
      const switchBonus = isLongSwitch ? 12 : 0;
      const spaceScore = clamp(laneClearance, 0, 8) * 3.6;
      const sweetSpot = 18 - Math.abs(dist - 15) * 0.55;
      const antiPingPong = i === this.lastPasserIdx ? -38 : i === this.prevPasserIdx ? -16 : 0;
      const gkPenalty =
        mate.slotPos === 'GK' ? (carrier.wx * attDir > -10 && nearestOppDist > 3.5 ? -70 : -30) : 0;

      let chanceBonus = 0;
      if (this.pendingAttackEvent && this.pendingAttackEvent.side === carrier.side) {
        if (i === this.eventShooterIdx) chanceBonus = 36;
        else if (i === this.eventAssisterIdx) chanceBonus = 28;
      } else if (this.pendingCornerEvent && this.pendingCornerEvent.side === carrier.side) {
        if (['LW', 'RW', 'LM', 'RM', 'ST'].includes(mate.slotPos)) chanceBonus = 30;
      }

      const noise = (this.rng() - 0.5) * 12;
      const score =
        sweetSpot +
        spaceScore +
        forwardGain * (0.52 + (carrier.vision - 60) * 0.012) +
        switchBonus +
        antiPingPong +
        gkPenalty +
        chanceBonus +
        noise;

      if (score > bestScore) {
        bestScore = score;
        bestTargetIdx = i;
      }
    }

    if (bestTargetIdx === -1) {
      this.aiCarryTimer = 0.4;
      return;
    }

    const target = this.players[bestTargetIdx];
    const passDist = Math.hypot(target.wx - carrier.wx, target.wz - carrier.wz);
    const isSwitch = passDist > 26 && Math.abs(target.wz - carrier.wz) > 15;
    const isThrough = !isSwitch && (target.wx - carrier.wx) * attDir > 10;
    const peakH = isSwitch ? 2.85 : isThrough ? 0.55 : 0.12;

    this.launchPass(this.carrierIdx, bestTargetIdx, peakH);
    this.aiStatusText = `${isSwitch ? 'Switch' : isThrough ? 'Through Ball' : 'Pass'}: #${carrier.jerseyNum} ${carrier.shortName} → #${target.jerseyNum} ${target.shortName}`;
  }

  private getSetPieceTarget(p: PitchPlayerRuntime, idx: number): { wx: number; wz: number } {
    const attDir = p.side === 'H' ? 1 : -1;
    const spDir = this.setPieceSide === 'H' ? 1 : -1;
    const isAttacking = p.side === this.setPieceSide;

    if (idx === this.setPieceTakerIdx) {
      if (this.setPieceType === 'THROW_IN') {
        return {
          wx: this.setPieceSpotX,
          wz: this.setPieceSpotZ + Math.sign(this.setPieceSpotZ || 1) * 0.45,
        };
      }
      return { wx: this.setPieceSpotX - attDir * 0.85, wz: this.setPieceSpotZ };
    }

    if (this.setPieceType === 'KICKOFF') {
      const ownX = p.side === 'H' ? Math.min(-3.0, toWorldX(p.outPossX)) : Math.max(3.0, toWorldX(p.outPossX));
      let oz = toWorldZ(p.outPossY);
      if (!isAttacking && Math.hypot(ownX, oz) < 9.6) {
        oz = (oz >= 0 ? 1 : -1) * 9.8;
      }
      return { wx: ownX, wz: oz };
    }

    if (this.setPieceType === 'CORNER') {
      const cSign = Math.sign(this.setPieceSpotZ) || 1;
      if (isAttacking) {
        if (p.slotPos === 'GK') return { wx: -spDir * 44, wz: 0 };
        if (p.slotPos === 'LB' || p.slotPos === 'RB') return { wx: spDir * 6, wz: p.slotPos === 'LB' ? -13 : 13 };
        if (p.slotPos === 'CAM') return { wx: spDir * 34, wz: -cSign * 4.5 };
        if (p.slotPos === 'CDM') return { wx: spDir * 24, wz: cSign * 7 };
        if (p.slotPos === 'LW' || p.slotPos === 'RW' || p.slotPos === 'LM' || p.slotPos === 'RM') {
          return { wx: spDir * 47, wz: cSign * 19 };
        }
        // ST + CBs crowd 6yd–12yd box
        return { wx: spDir * (43.5 + (idx % 3) * 2.2), wz: ((idx % 4) - 1.5) * 3.4 };
      }
      // Defending ALL 11 players reposition
      if (p.slotPos === 'GK') return { wx: spDir * 51.4, wz: cSign * 0.6 };
      if (p.slotPos === 'ST') return { wx: spDir * 18, wz: -cSign * 4 };
      if (p.slotPos === 'LW' || p.slotPos === 'RW') return { wx: spDir * 30, wz: cSign * 11 };
      return { wx: spDir * (45.2 + (idx % 4) * 1.4), wz: ((idx % 5) - 2) * 3.1 };
    }

    if (this.setPieceType === 'PENALTY') {
      if (p.slotPos === 'GK') {
        return { wx: p.side === this.setPieceSide ? -spDir * 49 : spDir * 51.8, wz: 0 };
      }
      return { wx: spDir * 33.2, wz: ((idx % 7) - 3) * 3.6 };
    }

    if (this.setPieceType === 'FREE_KICK') {
      const inRange = this.setPieceSpotX * spDir > 16;
      if (inRange) {
        if (!isAttacking) {
          if (p.slotPos === 'GK') return { wx: spDir * 51.4, wz: -Math.sign(this.setPieceSpotZ || 1) * 1.4 };
          if (['CB', 'CDM', 'CM'].includes(p.slotPos)) {
            const wallIdx = idx % 3;
            return {
              wx: clamp(this.setPieceSpotX + spDir * 9.2, -48, 48),
              wz: lerp(this.setPieceSpotZ, 0, 0.35) + (wallIdx - 1) * 1.05,
            };
          }
          if (p.slotPos === 'ST') return { wx: spDir * 21, wz: 0 };
          return { wx: spDir * 42.5, wz: ((idx % 5) - 2) * 4.2 };
        }
        if (p.slotPos === 'GK') return { wx: -spDir * 45, wz: 0 };
        if (p.slotPos === 'LB' || p.slotPos === 'RB') return { wx: spDir * 14, wz: p.slotPos === 'LB' ? -15 : 15 };
        return { wx: spDir * (38 + (idx % 3) * 2), wz: ((idx % 4) - 1.5) * 4.5 };
      }
      // Midfield/deep FK: shift full tactical blocks cleanly
      const shiftX = toNormX(this.setPieceSpotX) - 50;
      const base = isAttacking ? p.inPossX : p.outPossX;
      const baseZ = isAttacking ? p.inPossY : p.outPossY;
      return {
        wx: p.slotPos === 'GK' ? (p.side === 'H' ? -49.5 : 49.5) : toWorldX(clamp(base + shiftX * 0.35, 8, 92)),
        wz: p.slotPos === 'GK' ? 0 : toWorldZ(baseZ),
      };
    }

    if (this.setPieceType === 'GOAL_KICK') {
      if (isAttacking) {
        if (p.slotPos === 'CB') return { wx: spDir * -41, wz: idx % 2 === 0 ? -11 : 11 };
        if (p.slotPos === 'LB' || p.slotPos === 'RB') return { wx: spDir * -27, wz: p.slotPos === 'LB' ? -25 : 25 };
        if (p.slotPos === 'CDM') return { wx: spDir * -33, wz: 0 };
        return { wx: toWorldX(p.inPossX), wz: toWorldZ(p.inPossY) };
      }
      if (p.slotPos === 'GK') return { wx: -spDir * 49.5, wz: 0 };
      return { wx: spDir * clamp(toWorldX(p.outPossX) * spDir, -24, 30), wz: toWorldZ(p.outPossY) };
    }

    // THROW_IN: whole team shifts toward active sideline corridor
    const sideSign = Math.sign(this.setPieceSpotZ || 1);
    const latPull = sideSign * 11;
    if (p.slotPos === 'GK') return { wx: p.side === 'H' ? -49.5 : 49.5, wz: 0 };
    if (idx === this.setPieceTargetIdx) {
      return {
        wx: clamp(this.setPieceSpotX + spDir * 7, -46, 46),
        wz: clamp(this.setPieceSpotZ - sideSign * 7.5, -28, 28),
      };
    }
    const base = isAttacking ? p.inPossX : p.outPossX;
    const baseY = isAttacking ? p.inPossY : p.outPossY;
    return {
      wx: clamp(lerp(toWorldX(base), this.setPieceSpotX, 0.38), -46, 46),
      wz: clamp(toWorldZ(baseY) * 0.65 + latPull, -30, 30),
    };
  }

  private updateAllActorsPhysics(dt: number): void {
    const ballNormX = toNormX(this.ballWX);
    const ballNormY = toNormY(this.ballWZ);

    const defSide: 'H' | 'A' = this.possSide === 'H' ? 'A' : 'H';
    const defStart = defSide === 'H' ? 0 : 11;
    let presser1 = -1;
    let presser2 = -1;
    let d1 = 9999;
    let d2 = 9999;
    if (this.playState === 'OPEN_PLAY') {
      for (let i = defStart; i < defStart + 11; i++) {
        const p = this.players[i];
        if (p.sentOff || p.slotPos === 'GK') continue;
        const d = Math.hypot(p.wx - this.ballWX, p.wz - this.ballWZ);
        if (d < d1) {
          d2 = d1;
          presser2 = presser1;
          d1 = d;
          presser1 = i;
        } else if (d < d2) {
          d2 = d;
          presser2 = i;
        }
      }
    }

    for (let i = 0; i < this.players.length; i++) {
      const p = this.players[i];
      p.kickPulse = Math.max(0, p.kickPulse - dt * 2.8);
      if (p.pose === 'throw_in' && this.playState === 'OPEN_PLAY' && p.kickPulse <= 0.08) {
        p.pose = 'normal';
      }

      if (p.sentOff) {
        const offZ = -37.2;
        const dx = 0 - p.wx;
        const dz = offZ - p.wz;
        const d = Math.hypot(dx, dz);
        if (d > 0.5) {
          const spd = 3.6;
          p.vx = (dx / d) * spd;
          p.vz = (dz / d) * spd;
          p.wx += p.vx * dt;
          p.wz += p.vz * dt;
          p.speedMps = spd;
        } else {
          p.vx = 0;
          p.vz = 0;
          p.speedMps = 0;
        }
        continue;
      }

      const inPoss = p.side === this.possSide;
      const attDir = p.side === 'H' ? 1 : -1;
      const baseX = inPoss ? p.inPossX : p.outPossX;
      const baseY = inPoss ? p.inPossY : p.outPossY;

      let targetWX = toWorldX(baseX);
      let targetWZ = toWorldZ(baseY);
      let urgency = 0; // 0=calm step, 1=run, 2=sprint, 3=brisk set-piece jog

      if (this.playState === 'SET_PIECE_WALKUP') {
        const spTarget = this.getSetPieceTarget(p, i);
        targetWX = spTarget.wx;
        targetWZ = spTarget.wz;
        const dToSpot = Math.hypot(targetWX - p.wx, targetWZ - p.wz);
        urgency = dToSpot > 2.2 ? 3 : 0;
      } else if (this.playState === 'STOPPAGE_FOUL_CARD') {
        if (i === this.stoppageFoulerIdx) {
          targetWX = p.wx;
          targetWZ = p.wz;
        }
      } else if (this.playState === 'GOAL_CELEBRATE') {
        if (i === this.eventShooterIdx) {
          targetWX = clamp(this.ballWX - attDir * 6, -44, 44);
          targetWZ = p.wz >= 0 ? Math.min(28, p.wz + 9) : Math.max(-28, p.wz - 9);
          urgency = 2;
        } else {
          targetWX = p.side === 'H' ? Math.min(-3.0, toWorldX(p.outPossX)) : Math.max(3.0, toWorldX(p.outPossX));
          targetWZ = toWorldZ(p.outPossY);
          urgency = 3;
        }
      } else {
        if (p.slotPos === 'GK') {
          targetWX = p.side === 'H' ? -49.5 : 49.5;
          if (inPoss && Math.abs(this.ballWX) < 35) targetWX += attDir * 3.2;
          targetWZ = clamp(this.ballWZ * 0.28, -3.4, 3.4);
          // For 'Chip' goals, opposing GK visibly rushes out to the edge of the box!
          if (this.pendingAttackEvent?.goalType === 'Chip' && p.side !== this.pendingAttackEvent.side) {
            const chipAttDir = this.pendingAttackEvent.side === 'H' ? 1 : -1;
            targetWX = chipAttDir * 39.5;
            targetWZ = clamp(this.ballWZ * 0.3, -2.5, 2.5);
            urgency = 2;
          }
          if (this.playState === 'BALL_FLIGHT' && i === this.eventGkIdx && (p.pose === 'dive_left' || p.pose === 'dive_right')) {
            targetWZ = clamp(this.flightTargetZ, -3.5, 3.5);
            urgency = 2;
          }
        } else {
          const shiftX = (ballNormX - 50) * (inPoss ? 0.38 : 0.3);
          const shiftY = (ballNormY - 32) * 0.24;
          targetWX = toWorldX(clamp(baseX + shiftX, 7, 93));
          targetWZ = toWorldZ(clamp(baseY + shiftY, 5, 59));

          if (i === this.carrierIdx) {
            const weave = this.soloRunTimer > 0 ? Math.sin(this.soloRunTimer * 6.5) * 6.5 : Math.sin(this.minute * 1.2 + i) * 2.5;
            targetWX = clamp(p.wx + attDir * 8.0, -45, 45);
            targetWZ = clamp(p.wz + weave, -29, 29);
            urgency = this.soloRunTimer > 0 ? 2 : 1;
          } else if (this.passActive && i === this.passToIdx) {
            targetWX = this.passTargetX;
            targetWZ = this.passTargetZ;
            urgency = 2;
          } else if (this.pendingFoulEvent && i === this.stoppageFoulerIdx) {
            targetWX = this.ballWX;
            targetWZ = this.ballWZ;
            urgency = 2;
          } else if (i === presser1) {
            targetWX = this.ballWX;
            targetWZ = this.ballWZ;
            urgency = 2;
          } else if (i === presser2) {
            targetWX = this.ballWX - attDir * 6.5;
            targetWZ = lerp(this.ballWZ, 0, 0.35);
            urgency = 1;
          } else if (inPoss && (p.slotPos === 'ST' || p.slotPos === 'LW' || p.slotPos === 'RW')) {
            targetWX = clamp(targetWX + attDir * (5.2 + (p.offTheBall - 70) * 0.14), -48, 48);
            urgency = this.pendingAttackEvent?.goalType === 'Counter' ? 2 : 1;
          } else if (inPoss && (p.slotPos === 'LB' || p.slotPos === 'RB') && this.ballWX * attDir > 0) {
            targetWX = clamp(targetWX + attDir * 8.0, -45, 45);
            urgency = 1;
          }

          if (this.pendingAttackEvent && this.pendingAttackEvent.side === p.side && i === this.eventShooterIdx) {
            const gt = this.pendingAttackEvent.goalType;
            if (gt === 'Curler') {
              targetWX = attDir * 34;
              targetWZ = p.wz >= 0 ? 13 : -13;
            } else if (gt === 'Near-Post Blast') {
              targetWX = attDir * 44;
              targetWZ = p.wz >= 0 ? 7.5 : -7.5;
            } else if (gt === 'Tap-In') {
              targetWX = attDir * 47.5;
              targetWZ = -Math.sign(this.ballWZ || 1) * 2.5;
            } else if (gt === 'Long Shot') {
              targetWX = attDir * 26;
              targetWZ = clamp(p.wz, -8, 8);
            } else {
              targetWX = clamp(attDir * 41, -48, 48);
            }
            urgency = 2;
          } else if (this.pendingAttackEvent && this.pendingAttackEvent.side === p.side && i === this.eventAssisterIdx) {
            const gt = this.pendingAttackEvent.goalType;
            if (gt === 'Header' || gt === 'Volley' || gt === 'Bicycle Kick' || gt === 'Acrobatic' || gt === 'Tap-In') {
              targetWX = gt === 'Tap-In' ? attDir * 47 : attDir * 39;
              targetWZ = (p.wz >= 0 ? 1 : -1) * (gt === 'Tap-In' ? 12 : 21);
              urgency = 2;
            }
          }
        }
      }

      const dx = targetWX - p.wx;
      const dz = targetWZ - p.wz;
      const dist = Math.hypot(dx, dz);
      const maxSpd =
        urgency === 3
          ? i === this.setPieceTakerIdx && dist > 4
            ? 6.4
            : 5.5
          : urgency === 2
          ? 6.3 + (p.pace / 100) * 2.5
          : urgency === 1
          ? 4.6 + (p.pace / 100) * 1.8
          : 2.5;

      if (dist > 0.22) {
        const desiredSpd = Math.min(maxSpd, dist * 2.6);
        p.vx = lerp(p.vx, (dx / dist) * desiredSpd, Math.min(1, dt * 8));
        p.vz = lerp(p.vz, (dz / dist) * desiredSpd, Math.min(1, dt * 8));
      } else {
        p.vx = lerp(p.vx, 0, Math.min(1, dt * 10));
        p.vz = lerp(p.vz, 0, Math.min(1, dt * 10));
      }

      p.wx += p.vx * dt;
      p.wz += p.vz * dt;
      p.speedMps = Math.hypot(p.vx, p.vz);
    }

    // Referee movement
    let targetRefX = clamp(this.ballWX - 7.5, -42, 42);
    let targetRefZ = clamp(this.ballWZ + 9.0, -28, 28);
    if (this.playState === 'STOPPAGE_FOUL_CARD' && this.stoppageFoulerIdx >= 0) {
      const f = this.players[this.stoppageFoulerIdx];
      targetRefX = f.wx - 2.0;
      targetRefZ = f.wz + 1.8;
    }
    const rdx = targetRefX - this.refWX;
    const rdz = targetRefZ - this.refWZ;
    const rdist = Math.hypot(rdx, rdz);
    if (rdist > 0.35) {
      const rSpd = Math.min(6.0, rdist * 2.5);
      this.refVx = (rdx / rdist) * rSpd;
      this.refVz = (rdz / rdist) * rSpd;
      this.refWX += this.refVx * dt;
      this.refWZ += this.refVz * dt;
      this.refSpeedMps = rSpd;
    } else {
      this.refVx = 0;
      this.refVz = 0;
      this.refSpeedMps = 0;
    }

    // Circular collision separation (no phasing!)
    const maxHalfX = PITCH_LENGTH_M / 2 + 2.2;
    const maxHalfZ = PITCH_WIDTH_M / 2 + 2.0;
    const pitchHalfX = PITCH_LENGTH_M / 2;

    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < this.players.length; i++) {
        const a = this.players[i];
        if (a.sentOff) continue;

        for (let j = i + 1; j < this.players.length; j++) {
          const b = this.players[j];
          if (b.sentOff) continue;
          const dx = b.wx - a.wx;
          const dz = b.wz - a.wz;
          const dSq = dx * dx + dz * dz;
          if (dSq < MIN_ACTOR_SEP_M * MIN_ACTOR_SEP_M) {
            const d = Math.sqrt(dSq);
            if (d > 0.0001) {
              const overlap = (MIN_ACTOR_SEP_M - d) * 0.5;
              a.wx -= (dx / d) * overlap;
              a.wz -= (dz / d) * overlap;
              b.wx += (dx / d) * overlap;
              b.wz += (dz / d) * overlap;
            } else {
              a.wx -= MIN_ACTOR_SEP_M * 0.5;
              b.wx += MIN_ACTOR_SEP_M * 0.5;
            }
          }
        }

        const rdx2 = this.refWX - a.wx;
        const rdz2 = this.refWZ - a.wz;
        const rdSq = rdx2 * rdx2 + rdz2 * rdz2;
        if (rdSq < MIN_ACTOR_SEP_M * MIN_ACTOR_SEP_M && rdSq > 0.0001) {
          const rd = Math.sqrt(rdSq);
          const overlap = (MIN_ACTOR_SEP_M - rd) * 0.5;
          a.wx -= (rdx2 / rd) * overlap;
          a.wz -= (rdz2 / rd) * overlap;
          this.refWX += (rdx2 / rd) * overlap;
          this.refWZ += (rdz2 / rd) * overlap;
        }

        for (const gx of [-pitchHalfX, pitchHalfX]) {
          for (const gz of [-GOAL_HALF_W_M, GOAL_HALF_W_M]) {
            const dx = a.wx - gx;
            const dz = a.wz - gz;
            const dSq = dx * dx + dz * dz;
            const minPost = ACTOR_RADIUS_M + 0.14;
            if (dSq < minPost * minPost && dSq > 0.00001) {
              const d = Math.sqrt(dSq);
              a.wx += (dx / d) * (minPost - d);
              a.wz += (dz / d) * (minPost - d);
            }
          }
        }

        a.wx = clamp(a.wx, -maxHalfX, maxHalfX);
        a.wz = clamp(a.wz, -maxHalfZ, maxHalfZ);
      }
    }
  }

  public getFrameView(): MatchFrameView {
    const progress = clamp(this.minute / MATCH_TOTAL_MINUTES, 0, 1);
    const finished = this.isMatchFinished();

    const liveHPasses = finished
      ? this.homeTargetPasses
      : Math.max(this.homeAiPasses, Math.round(this.homeTargetPasses * progress));
    const liveAPasses = finished
      ? this.awayTargetPasses
      : Math.max(this.awayAiPasses, Math.round(this.awayTargetPasses * progress));
    const totalP = Math.max(1, liveHPasses + liveAPasses);
    const homePossPct = finished
      ? this.match.pos?.[0] ?? Math.round((liveHPasses / totalP) * 100)
      : Math.round((liveHPasses / totalP) * 100);

    const minInt = Math.floor(this.minute);
    const secInt = Math.floor((this.minute - minInt) * 60);
    const clockText =
      minInt >= 90
        ? `90+${minInt - 90}:${String(secInt).padStart(2, '0')}`
        : `${String(minInt).padStart(2, '0')}:${String(secInt).padStart(2, '0')}`;

    return {
      ballX: toNormX(this.ballWX),
      ballY: toNormY(this.ballWZ),
      ballHeight: this.ballHeight,
      ballCarrierIndex: this.carrierIdx,
      refX: toNormX(this.refWX),
      refY: toNormY(this.refWZ),
      refVx: this.refVx,
      refVz: this.refVz,
      refSpeedMps: this.refSpeedMps,
      refPose: this.refPose,
      players: this.players,
      stats: {
        minute: this.minute,
        clockText,
        homeName: this.match.h,
        awayName: this.match.a,
        homeColors: this.homeColors,
        awayColors: this.awayColors,
        homeFormation: this.homeFormation,
        awayFormation: this.awayFormation,
        homeOutFormation: this.homeOutFormation,
        awayOutFormation: this.awayOutFormation,
        homeStyle: this.homeStyle,
        awayStyle: this.awayStyle,
        homeGoals: this.homeGoals,
        awayGoals: this.awayGoals,
        homePossPct,
        awayPossPct: 100 - homePossPct,
        homePasses: liveHPasses,
        awayPasses: liveAPasses,
        homeShots: this.homeShots,
        awayShots: this.awayShots,
        homeSot: this.homeSot,
        awaySot: this.awaySot,
        homeSaves: this.homeSaves,
        awaySaves: this.awaySaves,
        homeKeyPasses: this.homeKeyPasses,
        awayKeyPasses: this.awayKeyPasses,
        homeBigChances: this.homeBigChances,
        awayBigChances: this.awayBigChances,
        homeXg: this.homeXg,
        awayXg: this.awayXg,
        homeCorners: this.homeCorners,
        awayCorners: this.awayCorners,
        homeFouls: this.homeFouls,
        awayFouls: this.awayFouls,
        homeOffsides: this.homeOffsides,
        awayOffsides: this.awayOffsides,
        homeYellows: this.homeYellows,
        awayYellows: this.awayYellows,
        homeReds: this.homeReds,
        awayReds: this.awayReds,
        homeSubs: this.homeSubs,
        awaySubs: this.awaySubs,
        homeGoalTypes: this.homeGoalTypes,
        awayGoalTypes: this.awayGoalTypes,
        aiStatusText: this.aiStatusText,
        eventBannerText: this.eventBannerText,
        recentFeed: this.recentFeed,
        finished,
      },
    };
  }
}
