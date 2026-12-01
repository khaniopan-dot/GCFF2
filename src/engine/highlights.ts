import { POSITION_COMPAT, isAdjacentRoleEquivalent, isNaturalWingEquivalent, resolveFormationSlots } from './constants';
import { getNationalTeamClubProxy } from './international';
import { RNG } from './rng';
import type { Club, GoalType, MatchEventTuple, MatchResult, Player, StateFile } from '../types/gcff';

export interface HighlightSlotPlayer {
  id: string;
  name: string;
  shortName: string;
  position: string;
  slotPos: string;
  jerseyNum: number;
  overall: number;
  pace: number;
  acceleration: number;
  stamina: number;
  dribbling: number;
  passing: number;
  finishing: number;
  tackling: number;
  positioning: number;
  workrate: number;
  offTheBall: number;
  reflexes: number;
  goalkeeping: number;
  matchRating: number;
  condition?: number;
  sharpness?: number;
  baseX: number; // 0..100 horizontal (Home attacks right -> 100, Away attacks left -> 0)
  baseY: number; // 0..64
  outBaseX?: number; // Out-of-possession defensive anchor X
  outBaseY?: number; // Out-of-possession defensive anchor Y
  formX: number; // 0..100 vertical formation card X (left to right)
  formY: number; // 0..100 vertical formation card Y (top=attack, bottom=GK)
  justSubbedIn?: boolean;
}

export interface HighlightSubAction {
  minute: number;
  timeSec: number;
  side: 'H' | 'A';
  outName: string;
  inName: string;
  inPlayer: HighlightSlotPlayer;
}

export interface HighlightTimelineEvent {
  id: string;
  timeSec: number;
  minute: number;
  side: 'H' | 'A';
  kind: 'G' | 'SAVE' | 'MISS' | 'Y' | 'R' | 'S' | 'I' | 'T' | 'PEN_GOAL' | 'PEN_MISS';
  primaryPlayer: string;
  secondaryPlayer?: string | null;
  formation?: string;
  detailText: string;
  commentary: string;
  xgValue: number;
  homeScoreAfter: number;
  awayScoreAfter: number;
  penRound?: number;
  penHomeAfter?: number;
  penAwayAfter?: number;
}

export type KeyframeMode =
  | 'kickoff'
  | 'carry'
  | 'pass'
  | 'cross'
  | 'throw_prep'
  | 'throw'
  | 'corner_prep'
  | 'corner'
  | 'shot'
  | 'goal'
  | 'celebrate'
  | 'save'
  | 'miss'
  | 'card'
  | 'sub'
  | 'tactic'
  | 'injury'
  | 'halftime'
  | 'fulltime'
  | 'stop';

export interface BallKeyframe {
  timeSec: number;
  x: number;
  y: number;
  side: 'H' | 'A';
  fromPlayer?: string;
  toPlayer?: string;
  carrierName?: string;
  focusPlayer?: string;
  otherPlayer?: string;
  cardKind?: 'Y' | 'R';
  mode: KeyframeMode;
  commentary?: string;
}

export interface PenaltyKick {
  index: number;
  round: number;
  side: 'H' | 'A';
  taker: string;
  keeper: string;
  scored: boolean;
  targetY: number;
  keeperDiveY: number;
  startSec: number;
  kickSec: number;
  endSec: number;
}

export interface MatchHighlightScript {
  match: MatchResult;
  homeClubName: string;
  awayClubName: string;
  homeShort: string;
  awayShort: string;
  homeColors: { primary: string; secondary: string };
  awayColors: { primary: string; secondary: string };
  homeFormation: string;
  awayFormation: string;
  homeOutFormation: string;
  awayOutFormation: string;
  homeStarters: HighlightSlotPlayer[];
  awayStarters: HighlightSlotPlayer[];
  subs: HighlightSubAction[];
  events: HighlightTimelineEvent[];
  keyframes: BallKeyframe[];
  hasExtraTime: boolean;
  hasPenalties: boolean;
  penalties: PenaltyKick[];
  regularEndSec: number;
  extraTimeEndSec: number;
  totalDurationSec: number;
}

export interface PitchDotState {
  name: string;
  shortName: string;
  slotPos: string;
  jerseyNum: number;
  side: 'H' | 'A';
  x: number;
  y: number;
  vx: number;
  vy: number;
  pace: number;
  hasBall: boolean;
  isReceivingPass?: boolean;
  isPasser?: boolean;
  justSubbedIn?: boolean;
  card?: 'Y' | 'R' | null;
  actionTag?: 'Y' | 'R' | 'INJ' | 'SUB_OUT' | 'SUB_IN' | null;
}

export interface ActivePassVisual {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  fromName: string;
  toName: string;
  side: 'H' | 'A';
  progress: number; // 0..1
  kind: 'pass' | 'cross' | 'throw' | 'corner' | 'shot';
}

export interface RefereePitchState {
  x: number;
  y: number;
  card: 'Y' | 'R' | null;
  whistle: boolean;
}

export interface LiveFormationSlot {
  name: string;
  shortName: string;
  slotPos: string;
  jerseyNum: number;
  formX: number;
  formY: number;
  liveRating: number;
  goals: number;
  assists: number;
  yellow: number;
  justSubbedIn: boolean;
  isRedCarded: boolean;
}

export interface HighlightFrameState {
  timeSec: number;
  phase: '1H' | 'HT' | '2H' | 'ET1' | 'ET2' | 'PENS' | 'FT';
  clockDisplay: string;
  minuteDisplay: number;
  ballX: number;
  ballY: number;
  ballHeight: number; // 0 = ground, 1 = high arc
  possSide: 'H' | 'A';
  carrierName: string | null;
  activePass: ActivePassVisual | null;
  referee: RefereePitchState;
  stoppageLabel: string | null;
  dots: PitchDotState[];
  homeFormationSlots: LiveFormationSlot[];
  awayFormationSlots: LiveFormationSlot[];
  homeFormation: string;
  awayFormation: string;
  homeGoals: number;
  awayGoals: number;
  homeShots: number;
  awayShots: number;
  homeSot: number;
  awaySot: number;
  homeXg: number;
  awayXg: number;
  homePossPct: number;
  awayPossPct: number;
  liveCommentary: string;
  banner: {
    kind: 'G' | 'SAVE' | 'R' | 'Y' | 'S' | 'I' | 'T' | 'PEN_GOAL' | 'PEN_MISS' | 'HT' | 'FT';
    side: 'H' | 'A';
    title: string;
    subtitle: string;
  } | null;
  penState: {
    active: boolean;
    homeKicks: Array<'scored' | 'missed'>;
    awayKicks: Array<'scored' | 'missed'>;
    homeScore: number;
    awayScore: number;
    currentSide?: 'H' | 'A';
    currentTaker?: string;
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

function easeOutQuad(t: number): number {
  const c = clamp(t, 0, 1);
  return 1 - (1 - c) * (1 - c);
}

function easeOutCubic(t: number): number {
  const c = clamp(t, 0, 1);
  return 1 - Math.pow(1 - c, 3);
}

function easeInOutQuad(t: number): number {
  const c = clamp(t, 0, 1);
  return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
}

function shortName(name: string): string {
  const parts = name.trim().split(/\s+/);
  return parts.length > 1 ? parts[parts.length - 1] : name;
}

function clubAbbrev(name: string): string {
  const words = name.trim().split(/\s+/);
  if (words.length >= 2) {
    return (words[0].slice(0, 2) + words[1].slice(0, 1)).toUpperCase();
  }
  return name.slice(0, 3).toUpperCase();
}

const DEFAULT_JERSEY_BY_POS: Record<string, number[]> = {
  GK: [1, 13],
  RB: [2, 12],
  LB: [3, 19],
  CB: [4, 5, 6, 15],
  CDM: [6, 16],
  CM: [8, 14, 18, 23],
  LM: [11, 21],
  RM: [7, 20],
  CAM: [10, 21],
  LW: [11, 7],
  RW: [7, 20],
  ST: [9, 17, 22],
};

function getFormationLayoutCoords(
  formation: string,
  side: 'H' | 'A'
): Array<{ pos: string; hx: number; hy: number; vx: number; vy: number }> {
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
  const xByBand: Record<number, number> = {
    0: 5.5,
    1: 19,
    2: 30,
    3: 39,
    4: 48,
    5: 59,
  };
  const vyByBand: Record<number, number> = {
    0: 88,
    1: 70,
    2: 55,
    3: 43,
    4: 29,
    5: 15,
  };
  const hasAttWing = slots.some((s) => s === 'LW' || s === 'RW') && slots.includes('ST');

  const buckets = new Map<number, Array<{ idx: number; pos: string }>>();
  slots.forEach((pos, idx) => {
    const b = bandOf[pos] ?? 3;
    const arr: Array<{ idx: number; pos: string }> = buckets.get(b) ?? [];
    arr.push({ idx, pos });
    buckets.set(b, arr);
  });

  const out: Array<{ pos: string; hx: number; hy: number; vx: number; vy: number }> = new Array(slots.length);

  for (const [band, items] of buckets.entries()) {
    const count = items.length;
    const sideRank = (p: string) => (p.startsWith('L') ? 0 : p.startsWith('R') ? 2 : 1);
    const ordered = [...items].sort((a, b) => sideRank(a.pos) - sideRank(b.pos) || a.idx - b.idx);

    ordered.forEach((item, i) => {
      let hy = 32;
      let vx = 50;
      if (count === 2) {
        hy = i === 0 ? 22 : 42;
        vx = i === 0 ? 33 : 67;
      } else if (count === 3) {
        hy = [13, 32, 51][i];
        vx = [22, 50, 78][i];
      } else if (count === 4) {
        hy = [9, 24, 40, 55][i];
        vx = [15, 38, 62, 85][i];
      } else if (count === 5) {
        hy = [7, 19, 32, 45, 57][i];
        vx = [12, 31, 50, 69, 88][i];
      }

      if (item.pos === 'LW' || item.pos === 'LM') {
        hy = Math.min(hy, 11);
        vx = Math.min(vx, 19);
      }
      if (item.pos === 'RW' || item.pos === 'RM') {
        hy = Math.max(hy, 53);
        vx = Math.max(vx, 81);
      }

      let hx = xByBand[band] ?? 38;
      let vy = vyByBand[band] ?? 45;
      if (band === 5 && hasAttWing) {
        if (item.pos === 'ST') {
          hx = 61;
          vy = 13;
        } else if (item.pos === 'LW' || item.pos === 'RW') {
          hx = 53;
          vy = 22;
        }
      }
      if (band === 1 && (item.pos === 'LB' || item.pos === 'RB') && count >= 4) {
        hx = count >= 5 ? 23 : 21;
        vy = count >= 5 ? 64 : 67;
      }

      out[item.idx] = {
        pos: item.pos,
        hx: side === 'A' ? 100 - hx : hx,
        hy: side === 'A' ? 64 - hy : hy,
        vx,
        vy,
      };
    });
  }

  return out;
}

function attachOutOfPossessionCoords(
  starters: HighlightSlotPlayer[],
  outFormation: string,
  side: 'H' | 'A'
): void {
  const outSlots = resolveFormationSlots(outFormation);
  const outCoords = getFormationLayoutCoords(outFormation, side);
  const used = new Set<number>();

  const findMatchIdx = (p: HighlightSlotPlayer): number => {
    if (p.slotPos === 'GK') {
      const gkIdx = outSlots.findIndex((s, j) => !used.has(j) && s === 'GK');
      if (gkIdx !== -1) return gkIdx;
    }
    const exactSlot = outSlots.findIndex((s, j) => !used.has(j) && s === p.slotPos);
    if (exactSlot !== -1) return exactSlot;
    const exactPos = outSlots.findIndex((s, j) => !used.has(j) && s === p.position);
    if (exactPos !== -1) return exactPos;
    const wingPos = outSlots.findIndex(
      (s, j) => !used.has(j) && (isNaturalWingEquivalent(p.slotPos, s) || isNaturalWingEquivalent(p.position, s))
    );
    if (wingPos !== -1) return wingPos;
    const adjPos = outSlots.findIndex(
      (s, j) => !used.has(j) && (isAdjacentRoleEquivalent(p.slotPos, s) || isAdjacentRoleEquivalent(p.position, s))
    );
    if (adjPos !== -1) return adjPos;
    const compat = outSlots.findIndex((s, j) => {
      if (used.has(j)) return false;
      if (s === 'GK' || p.slotPos === 'GK') return false;
      const list = POSITION_COMPAT[s] || [s];
      return list.includes(p.slotPos) || list.includes(p.position);
    });
    if (compat !== -1) return compat;
    return outSlots.findIndex((_s, j) => !used.has(j));
  };

  for (const p of starters) {
    const idx = findMatchIdx(p);
    if (idx !== -1 && outCoords[idx]) {
      used.add(idx);
      p.outBaseX = outCoords[idx].hx;
      p.outBaseY = outCoords[idx].hy;
    } else {
      p.outBaseX = p.baseX;
      p.outBaseY = p.baseY;
    }
  }
}

function remapSlotsToFormation(
  slots: HighlightSlotPlayer[],
  targetFormation: string,
  side: 'H' | 'A'
): HighlightSlotPlayer[] {
  const targetSlots = resolveFormationSlots(targetFormation);
  const coords = getFormationLayoutCoords(targetFormation, side);
  const used = new Set<number>();
  return slots.map((p) => {
    let idx = -1;
    if (p.slotPos === 'GK') {
      idx = targetSlots.findIndex((s, j) => !used.has(j) && s === 'GK');
    }
    if (idx === -1) idx = targetSlots.findIndex((s, j) => !used.has(j) && s === p.slotPos);
    if (idx === -1) {
      idx = targetSlots.findIndex(
        (s, j) => !used.has(j) && (isNaturalWingEquivalent(p.slotPos, s) || isNaturalWingEquivalent(p.position, s))
      );
    }
    if (idx === -1) {
      idx = targetSlots.findIndex(
        (s, j) => !used.has(j) && (isAdjacentRoleEquivalent(p.slotPos, s) || isAdjacentRoleEquivalent(p.position, s))
      );
    }
    if (idx === -1) {
      idx = targetSlots.findIndex((s, j) => {
        if (used.has(j) || s === 'GK' || p.slotPos === 'GK') return false;
        const list = POSITION_COMPAT[s] || [s];
        return list.includes(p.slotPos) || list.includes(p.position);
      });
    }
    if (idx === -1) idx = targetSlots.findIndex((_s, j) => !used.has(j));
    if (idx !== -1 && coords[idx]) {
      used.add(idx);
      return {
        ...p,
        slotPos: targetSlots[idx],
        baseX: coords[idx].hx,
        baseY: coords[idx].hy,
        formX: coords[idx].vx,
        formY: coords[idx].vy,
      };
    }
    return p;
  });
}

function extractSlotAttributes(
  p: Player | undefined,
  slotPos: string,
  ratingsMap: Record<string, number>
): Pick<
  HighlightSlotPlayer,
  | 'overall'
  | 'pace'
  | 'acceleration'
  | 'stamina'
  | 'dribbling'
  | 'passing'
  | 'finishing'
  | 'tackling'
  | 'positioning'
  | 'workrate'
  | 'offTheBall'
  | 'reflexes'
  | 'goalkeeping'
  | 'matchRating'
  | 'condition'
  | 'sharpness'
> {
  const ovr = p?.overall ?? 74;
  const a = p?.attributes;
  const isWideOrFwd = ['LW', 'RW', 'LM', 'RM', 'ST', 'LB', 'RB'].includes(slotPos);
  const defPace = clamp(ovr - (isWideOrFwd ? 2 : 9), 52, 95);
  return {
    overall: ovr,
    pace: a?.Pace ?? defPace,
    acceleration: a?.Acceleration ?? defPace,
    stamina: a?.Stamina ?? clamp(ovr - 4, 55, 95),
    dribbling: a?.Dribbling ?? clamp(ovr - (slotPos === 'CB' ? 14 : 4), 45, 96),
    passing: a?.Passing ?? clamp(ovr - 5, 50, 96),
    finishing: a?.Finishing ?? clamp(ovr - (slotPos === 'ST' ? 1 : 14), 35, 97),
    tackling: a?.Tackling ?? clamp(ovr - (slotPos === 'CB' || slotPos === 'CDM' ? 1 : 22), 30, 96),
    positioning: a?.Positioning ?? clamp(ovr - (slotPos === 'CB' || slotPos === 'CDM' ? 1 : 8), 35, 96),
    workrate: a?.Workrate ?? clamp(ovr - 4, 45, 96),
    offTheBall: a?.Off_the_Ball ?? clamp(ovr - (['ST', 'LW', 'RW', 'CAM'].includes(slotPos) ? 1 : 12), 25, 96),
    reflexes: a?.Reflexes ?? (slotPos === 'GK' ? a?.Goalkeeping ?? ovr : 16),
    goalkeeping: a?.Goalkeeping ?? (slotPos === 'GK' ? ovr : 30),
    matchRating: (p?.name ? ratingsMap[p.name] : undefined) ?? 6.8,
    condition: p?.condition ?? 100,
    sharpness: p?.sharpness ?? 75,
  };
}

function assignRosterToSlots(
  players: Player[],
  formation: string,
  side: 'H' | 'A',
  ratingsMap: Record<string, number>
): HighlightSlotPlayer[] {
  const slots = resolveFormationSlots(formation);
  const coords = getFormationLayoutCoords(formation, side);
  const remaining = [...players];
  const assigned: Array<Player | null> = new Array(slots.length).fill(null);

  // Pass 1: Native position
  slots.forEach((slot, idx) => {
    const i = remaining.findIndex((p) => p.position === slot);
    if (i !== -1) assigned[idx] = remaining.splice(i, 1)[0];
  });
  // Pass 1b: Natural flank equivalent (LW<->LM, RW<->RM)
  slots.forEach((slot, idx) => {
    if (assigned[idx]) return;
    const i = remaining.findIndex((p) => isNaturalWingEquivalent(p.position, slot));
    if (i !== -1) assigned[idx] = remaining.splice(i, 1)[0];
  });
  // Pass 2: Backup position
  slots.forEach((slot, idx) => {
    if (assigned[idx]) return;
    const i = remaining.findIndex(
      (p) =>
        isNaturalWingEquivalent(p.backup_position, slot) &&
        (slot === 'GK' ? p.position === 'GK' : p.position !== 'GK')
    );
    if (i !== -1) assigned[idx] = remaining.splice(i, 1)[0];
  });
  // Pass 3: Club-trained position
  slots.forEach((slot, idx) => {
    if (assigned[idx]) return;
    const i = remaining.findIndex(
      (p) =>
        isNaturalWingEquivalent(p.club_trained_position, slot) &&
        (p.club_trained_skill ?? 50) >= 35 &&
        (slot === 'GK' ? p.position === 'GK' : p.position !== 'GK')
    );
    if (i !== -1) assigned[idx] = remaining.splice(i, 1)[0];
  });
  // Pass 3b: Adjacent tactical roles (CAM<->CM, CDM<->CM, LB<->LM, RB<->RM)
  slots.forEach((slot, idx) => {
    if (assigned[idx]) return;
    const i = remaining.findIndex(
      (p) => isAdjacentRoleEquivalent(p.position, slot) && (slot === 'GK' ? p.position === 'GK' : p.position !== 'GK')
    );
    if (i !== -1) assigned[idx] = remaining.splice(i, 1)[0];
  });
  // Pass 4: Natural compatibility
  slots.forEach((slot, idx) => {
    if (assigned[idx]) return;
    const compat = POSITION_COMPAT[slot] || [slot];
    const i = remaining.findIndex(
      (p) => compat.includes(p.position) && (slot === 'GK' ? p.position === 'GK' : p.position !== 'GK')
    );
    if (i !== -1) assigned[idx] = remaining.splice(i, 1)[0];
  });
  slots.forEach((_slot, idx) => {
    if (assigned[idx]) return;
    if (remaining.length > 0) assigned[idx] = remaining.shift() || null;
  });

  const usedNums = new Set<number>();
  return slots.map((slotPos, idx) => {
    const p = assigned[idx] || undefined;
    const c = coords[idx] || { hx: side === 'H' ? 35 : 65, hy: 32, vx: 50, vy: 50 };
    const candidates = DEFAULT_JERSEY_BY_POS[slotPos] || [idx + 1];
    let jerseyNum = candidates.find((n) => !usedNums.has(n)) ?? 0;
    if (!jerseyNum) {
      jerseyNum = 1;
      while (usedNums.has(jerseyNum)) jerseyNum++;
    }
    usedNums.add(jerseyNum);

    return {
      id: p?.id || `${side}_${idx}`,
      name: p?.name || `${side === 'H' ? 'Home' : 'Away'} #${jerseyNum}`,
      shortName: p ? shortName(p.name) : `#${jerseyNum}`,
      position: p?.position || slotPos,
      slotPos,
      jerseyNum,
      ...extractSlotAttributes(p, slotPos, ratingsMap),
      baseX: c.hx,
      baseY: c.hy,
      formX: c.vx,
      formY: c.vy,
    };
  });
}

function pickBestEleven(club: Club | null, formation: string): Player[] {
  if (!club?.players?.length) return [];
  const slots = resolveFormationSlots(formation);
  const remaining = [...club.players].sort((a, b) => b.overall - a.overall);
  const starters: Player[] = [];
  for (const slot of slots) {
    let pool = remaining;
    if (slot === 'GK') {
      const gks = remaining.filter((p) => p.position === 'GK');
      if (gks.length) pool = gks;
    } else {
      const compat = POSITION_COMPAT[slot] || [slot];
      const outfield = remaining.filter((p) => p.position !== 'GK');
      const nativeOrLearned = outfield.filter(
        (p) =>
          isNaturalWingEquivalent(p.position, slot) ||
          isAdjacentRoleEquivalent(p.position, slot) ||
          isNaturalWingEquivalent(p.backup_position, slot) ||
          isAdjacentRoleEquivalent(p.backup_position, slot) ||
          isNaturalWingEquivalent(p.club_trained_position, slot) ||
          isAdjacentRoleEquivalent(p.club_trained_position, slot) ||
          compat.includes(p.position)
      );
      if (nativeOrLearned.length) {
        pool = [...nativeOrLearned].sort((a, b) => {
          const scoreFit = (pl: Player) => {
            if (pl.position === slot) return pl.overall + 5.2;
            if (isNaturalWingEquivalent(pl.position, slot)) return pl.overall + 5.0;
            if (isAdjacentRoleEquivalent(pl.position, slot)) return pl.overall + 4.3;
            if (isNaturalWingEquivalent(pl.backup_position, slot)) return pl.overall + 2.5 + ((pl.backup_skill ?? 75) - 70) * 0.05;
            if (isAdjacentRoleEquivalent(pl.backup_position, slot)) return pl.overall + 2.0 + ((pl.backup_skill ?? 75) - 70) * 0.05;
            if (isNaturalWingEquivalent(pl.club_trained_position, slot)) return pl.overall + 1 + ((pl.club_trained_skill ?? 58) - 55) * 0.05;
            return pl.overall;
          };
          return scoreFit(b) - scoreFit(a);
        });
      } else if (outfield.length) {
        pool = outfield;
      }
    }
    if (!pool.length) continue;
    const picked = pool[0];
    const idx = remaining.indexOf(picked);
    if (idx !== -1) remaining.splice(idx, 1);
    starters.push(picked);
  }
  return starters;
}

function playerPaceFactor(p: HighlightSlotPlayer, minute: number): number {
  const rawPace = 0.6 * p.pace + 0.34 * p.acceleration + 0.06 * p.workrate;
  const effStam = p.stamina * 0.72 + p.workrate * 0.28;
  const fatigueDrop = minute > 62 ? ((100 - effStam) / 100) * ((minute - 62) / 58) * 0.22 : 0;
  const condFactor = (p.condition ?? 100) < 75 ? 1 - (75 - (p.condition ?? 100)) * 0.0025 : 1;
  const eff = clamp(rawPace * (1 - fatigueDrop) * condFactor, 35, 99);
  // Maps ~50 pace -> 0.78x speed, ~75 -> 1.04x, ~95 -> 1.32x
  return 0.65 + (eff / 100) * 0.68;
}

function buildPenaltySequence(
  hTarget: number,
  aTarget: number,
  hStarters: HighlightSlotPlayer[],
  aStarters: HighlightSlotPlayer[],
  rng: RNG,
  startSec: number
): PenaltyKick[] {
  const totalRounds = Math.max(5, Math.max(hTarget, aTarget) + (Math.abs(hTarget - aTarget) <= 1 ? 1 : 0));
  const hOrder: boolean[] = [];
  const aOrder: boolean[] = [];

  if (hTarget <= 5 && aTarget <= 5) {
    for (let i = 0; i < 5; i++) {
      hOrder.push(i < hTarget);
      aOrder.push(i < aTarget);
    }
    rng.shuffle(hOrder);
    rng.shuffle(aOrder);
  } else {
    const baseScored = Math.min(4, Math.min(hTarget, aTarget));
    for (let i = 0; i < 5; i++) {
      hOrder.push(i < baseScored);
      aOrder.push(i < baseScored);
    }
    rng.shuffle(hOrder);
    rng.shuffle(aOrder);
    let hRem = hTarget - baseScored;
    let aRem = aTarget - baseScored;
    const sdRounds = Math.max(hRem, aRem);
    for (let r = 0; r < sdRounds; r++) {
      hOrder.push(hRem > 0);
      aOrder.push(aRem > 0);
      if (hRem > 0) hRem--;
      if (aRem > 0) aRem--;
    }
  }

  const hKicksPool = [...hStarters].filter((p) => p.slotPos !== 'GK').reverse();
  const aKicksPool = [...aStarters].filter((p) => p.slotPos !== 'GK').reverse();
  const hGk = hStarters.find((p) => p.slotPos === 'GK')?.name || 'Home GK';
  const aGk = aStarters.find((p) => p.slotPos === 'GK')?.name || 'Away GK';

  const kicks: PenaltyKick[] = [];
  const maxR = Math.max(hOrder.length, aOrder.length, totalRounds);
  let cursor = startSec;
  let kIdx = 0;

  for (let r = 0; r < maxR; r++) {
    if (r < hOrder.length) {
      const scored = hOrder[r];
      const taker = hKicksPool[r % Math.max(1, hKicksPool.length)]?.name || 'Home Taker';
      const corner = rng.choice([28.2, 30.5, 33.5, 35.8]);
      const dive = scored ? (corner < 32 ? 35.0 : 29.0) : corner;
      kicks.push({
        index: kIdx++,
        round: r + 1,
        side: 'H',
        taker,
        keeper: aGk,
        scored,
        targetY: corner,
        keeperDiveY: dive,
        startSec: cursor,
        kickSec: cursor + 48,
        endSec: cursor + 98,
      });
      cursor += 105;
    }
    if (r < aOrder.length) {
      const scored = aOrder[r];
      const taker = aKicksPool[r % Math.max(1, aKicksPool.length)]?.name || 'Away Taker';
      const corner = rng.choice([28.2, 30.5, 33.5, 35.8]);
      const dive = scored ? (corner < 32 ? 35.0 : 29.0) : corner;
      kicks.push({
        index: kIdx++,
        round: r + 1,
        side: 'A',
        taker,
        keeper: hGk,
        scored,
        targetY: corner,
        keeperDiveY: dive,
        startSec: cursor,
        kickSec: cursor + 48,
        endSec: cursor + 98,
      });
      cursor += 105;
    }
  }

  return kicks;
}

function hashMatchSeed(match: MatchResult): number {
  const s = `${match.h}_${match.a}_${match.sc}_${match.ev?.length || 0}_${match.xg?.[0] || 0}`;
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h) || 1337;
}

function pickPassCommentary(fromName: string, toName: string, club: string, rng: RNG): string {
  const f = shortName(fromName);
  const t = shortName(toName);
  const lines = [
    `${f} fizzes a crisp pass into ${t}.`,
    `${f} picks out ${t} between the lines.`,
    `${club} move it quickly — ${f} finds ${t} in space.`,
    `Composed switch from ${f} straight to ${t}.`,
    `${f} threads a forward pass to ${t}.`,
    `${t} drops to receive cleanly from ${f}.`,
  ];
  return rng.choice(lines);
}

function pickCarryCommentary(carrierName: string, club: string, x: number, side: 'H' | 'A', rng: RNG): string {
  const c = shortName(carrierName);
  const attackingHalf = side === 'H' ? x > 55 : x < 45;
  if (attackingHalf) {
    return rng.choice([
      `${c} bursts forward into the final third for ${club}!`,
      `Space opening up for ${c} racing toward the box!`,
      `${c} accelerates past a defender and looks up!`,
      `${club} surging forward with ${c} driving at the back line.`,
    ]);
  }
  return rng.choice([
    `${c} drives out calmly from midfield.`,
    `${club} probe patiently with ${c} on the ball.`,
    `${c} strides through the center circle.`,
  ]);
}

function pickGoalCommentary(
  scorer: string,
  assist: string | null | undefined,
  club: string,
  goalType: GoalType | undefined,
  rng: RNG
): string {
  const s = shortName(scorer);
  if (goalType === 'Counter' && assist) {
    return `COUNTER-ATTACK GOAL! ${shortName(assist)} springs ${s} on the break and he buries it!`;
  }
  if (goalType === 'Long Shot') {
    return `WHAT A SCREAMER! ${s} lashes one from 25 yards into the top corner for ${club}!`;
  }
  if (goalType === 'Header' && assist) {
    return `HEADER! ${shortName(assist)} whips it in and ${s} powers a header into the net!`;
  }
  if (goalType === 'Solo Run') {
    return `SENSATIONAL SOLO GOAL! ${s} weaves past markers and slams it home for ${club}!`;
  }
  if (goalType === 'Free Kick') {
    return `FREE KICK SPECIAL! ${s} bends it around the wall and into the corner!`;
  }
  if (goalType === 'Penalty') {
    return `PENALTY GOAL! ${s} sends the keeper the wrong way from 12 yards!`;
  }
  if (assist) {
    const a = shortName(assist);
    return rng.choice([
      `GOAL! ${s} buries it into the bottom corner after a gorgeous ball from ${a}!`,
      `IT'S IN! ${a} splits the defense and ${s} rifles it past the keeper for ${club}!`,
      `Clinical finish! ${s} sweeps it home off ${a}'s pinpoint assist!`,
    ]);
  }
  return rng.choice([
    `GOAL! ${s} smashes it into the back of the net for ${club}!`,
    `Clinical! ${s} finds the corner and the crowd erupts!`,
    `What a strike! ${s} makes no mistake from close range!`,
  ]);
}

function pickSaveCommentary(shooter: string, gk: string | undefined, rng: RNG): string {
  const s = shortName(shooter);
  const k = gk ? shortName(gk) : 'the keeper';
  return rng.choice([
    `Fierce strike from ${s}, but ${k} parries it away brilliantly!`,
    `Sweetly struck by ${s} — ${k} gets down fast to turn it aside!`,
    `Denied! ${s} hits it cleanly, only for ${k} to pull off a huge save!`,
    `${s} tests ${k} from the edge of the area, and the keeper stands tall!`,
  ]);
}

function pickMissCommentary(shooter: string, rng: RNG): string {
  const s = shortName(shooter);
  return rng.choice([
    `${s} pulls the trigger — whistles just wide of the post!`,
    `${s} lets fly from distance — just over the crossbar!`,
    `Big chance for ${s}, dragged narrowly past the far upright!`,
    `${s} whips an effort toward the far corner, just off target.`,
  ]);
}

export function buildMatchHighlights(match: MatchResult, state: StateFile): MatchHighlightScript {
  const rng = new RNG(hashMatchSeed(match));
  const ratingsMap = match.ratings || {};

  let homeClub: Club | null = null;
  let awayClub: Club | null = null;
  const allPlayersMap = new Map<string, Player>();

  for (const lgInfo of Object.values(state.players || {})) {
    for (const [cname, c] of Object.entries(lgInfo.clubs || {})) {
      if (cname === match.h) homeClub = c;
      if (cname === match.a) awayClub = c;
      for (const p of c.players || []) {
        allPlayersMap.set(p.name, p);
      }
    }
  }
  for (const nat of Object.values(state.nations || {})) {
    for (const rp of nat.reserve_players || []) {
      allPlayersMap.set(rp.name, rp);
    }
  }
  if (!homeClub) {
    homeClub = getNationalTeamClubProxy(match.h, state);
    if (homeClub) {
      for (const p of homeClub.players || []) allPlayersMap.set(p.name, p);
    }
  }
  if (!awayClub) {
    awayClub = getNationalTeamClubProxy(match.a, state);
    if (awayClub) {
      for (const p of awayClub.players || []) allPlayersMap.set(p.name, p);
    }
  }

  const homeFormation = homeClub?.in_possession_formation || '4-3-3';
  const awayFormation = awayClub?.in_possession_formation || '4-3-3';
  const homeOutFormation = homeClub?.out_of_possession_formation || '4-4-2';
  const awayOutFormation = awayClub?.out_of_possession_formation || '4-4-2';
  const homeColors = homeClub?.colors || { primary: '#f8fafc', secondary: '#0f172a' };
  const awayColors = awayClub?.colors || { primary: '#d97706', secondary: '#fef3c7' };

  const rawEvents: MatchEventTuple[] = [...(match.ev || [])];

  const subInSetH = new Set<string>();
  const subInSetA = new Set<string>();
  for (const ev of rawEvents) {
    if (ev[1] === 'S') {
      if (ev[2] === 'H') subInSetH.add(ev[4]);
      else subInSetA.add(ev[4]);
    }
  }

  const getStartersForSide = (
    side: 'H' | 'A',
    club: Club | null,
    subIns: Set<string>,
    formation: string
  ): HighlightSlotPlayer[] => {
    const clubPlayers = club?.players || [];
    const clubNames = new Set(clubPlayers.map((p) => p.name));
    const rated = Object.keys(ratingsMap);
    const starterPlayers: Player[] = [];

    if (rated.length > 0 && clubPlayers.length > 0) {
      for (const nm of rated) {
        if (subIns.has(nm)) continue;
        if (clubNames.has(nm)) {
          const pObj = allPlayersMap.get(nm);
          if (pObj) starterPlayers.push(pObj);
        }
      }
    }

    const xiPlayers = starterPlayers.length >= 9 ? starterPlayers : pickBestEleven(club, formation);
    return assignRosterToSlots(xiPlayers, formation, side, ratingsMap);
  };

  const homeStarters = getStartersForSide('H', homeClub, subInSetH, homeFormation);
  const awayStarters = getStartersForSide('A', awayClub, subInSetA, awayFormation);
  attachOutOfPossessionCoords(homeStarters, homeOutFormation, 'H');
  attachOutOfPossessionCoords(awayStarters, awayOutFormation, 'A');

  // Fallback goals if legacy summary match omitted events
  if (rawEvents.length === 0 && (match.hg > 0 || match.ag > 0)) {
    const hAttackers = homeStarters.filter((p) => p.slotPos !== 'GK');
    const aAttackers = awayStarters.filter((p) => p.slotPos !== 'GK');
    for (let i = 0; i < match.hg; i++) {
      const min = rng.randint(5, 88);
      const scorer = rng.choice(hAttackers).name;
      const assister = rng.random() < 0.75 ? rng.choice(hAttackers).name : null;
      rawEvents.push([min, 'G', 'H', scorer, assister === scorer ? null : assister]);
    }
    for (let i = 0; i < match.ag; i++) {
      const min = rng.randint(5, 88);
      const scorer = rng.choice(aAttackers).name;
      const assister = rng.random() < 0.75 ? rng.choice(aAttackers).name : null;
      rawEvents.push([min, 'G', 'A', scorer, assister === scorer ? null : assister]);
    }
    rawEvents.sort((a, b) => a[0] - b[0]);
  }

  const subs: HighlightSubAction[] = [];
  for (const ev of rawEvents) {
    if (ev[1] === 'S') {
      const side = ev[2];
      const outName = ev[3];
      const inName = ev[4];
      const starters = side === 'H' ? homeStarters : awayStarters;
      const outSlot = starters.find((s) => s.name === outName) || starters[starters.length - 1];
      const inObj = allPlayersMap.get(inName);
      let tSec = Math.max(90, Math.min(5320, ev[0] * 60 + rng.randint(-12, 12)));
      if (tSec >= 2635 && tSec <= 2755) tSec = ev[0] <= 45 ? 2625 : 2770;
      subs.push({
        minute: ev[0],
        timeSec: tSec,
        side,
        outName,
        inName,
        inPlayer: {
          id: inObj?.id || `sub_${inName}`,
          name: inName,
          shortName: shortName(inName),
          position: inObj?.position || outSlot.position,
          slotPos: outSlot.slotPos,
          jerseyNum: outSlot.jerseyNum + 11,
          ...extractSlotAttributes(inObj, outSlot.slotPos, ratingsMap),
          baseX: outSlot.baseX,
          baseY: outSlot.baseY,
          outBaseX: outSlot.outBaseX ?? outSlot.baseX,
          outBaseY: outSlot.outBaseY ?? outSlot.baseY,
          formX: outSlot.formX,
          formY: outSlot.formY,
        },
      });
    }
  }

  const hasPenalties = Boolean(match.pens);
  const hasExtraTime = Boolean(match.et || hasPenalties);
  const regularEndSec = 5400;
  const extraTimeEndSec = hasExtraTime ? 7200 : regularEndSec;

  const hPossRatio = (match.pos?.[0] || 50) / 100;
  const hTotalShots = Math.max(match.hg, match.shots?.[0] || match.hg + 4);
  const aTotalShots = Math.max(match.ag, match.shots?.[1] || match.ag + 4);
  const hSotTarget = Math.max(match.hg, match.sot?.[0] || match.hg + 1);
  const aSotTarget = Math.max(match.ag, match.sot?.[1] || match.ag + 1);

  const hNonGoalShots = Math.max(0, hTotalShots - match.hg);
  const aNonGoalShots = Math.max(0, aTotalShots - match.ag);
  const hSavesNeeded = Math.max(0, Math.min(hNonGoalShots, hSotTarget - match.hg));
  const aSavesNeeded = Math.max(0, Math.min(aNonGoalShots, aSotTarget - match.ag));

  const HT_START = 2655;
  const HT_END = 2745;

  const clampPlayTime = (t: number, min: number): number => {
    if (t >= HT_START - 20 && t <= HT_END + 20) {
      return min <= 45 ? HT_START - 25 : HT_END + 25;
    }
    return t;
  };

  interface ScheduledBeat {
    timeSec: number;
    minute: number;
    side: 'H' | 'A';
    kind: 'G' | 'SAVE' | 'MISS' | 'Y' | 'R' | 'S' | 'I' | 'T' | 'THROW' | 'CORNER' | 'HT';
    p1: string;
    p2?: string | null;
    formation?: string;
    goalType?: GoalType;
    xgWeight: number;
  }

  const beats: ScheduledBeat[] = [];

  for (const ev of rawEvents) {
    let tSec = clampPlayTime(Math.max(45, Math.min(5335, ev[0] * 60 + rng.randint(-15, 15))), ev[0]);
    if (ev[1] === 'G') {
      beats.push({
        timeSec: tSec,
        minute: ev[0],
        side: ev[2],
        kind: 'G',
        p1: ev[3],
        p2: ev[4],
        goalType: ev[5],
        xgWeight: 0.36,
      });
    } else if (ev[1] === 'Y') {
      beats.push({ timeSec: tSec, minute: ev[0], side: ev[2], kind: 'Y', p1: ev[3], xgWeight: 0 });
    } else if (ev[1] === 'R') {
      beats.push({ timeSec: tSec, minute: ev[0], side: ev[2], kind: 'R', p1: ev[3], xgWeight: 0 });
    } else if (ev[1] === 'S') {
      const subObj = subs.find((s) => s.minute === ev[0] && s.outName === ev[3] && s.inName === ev[4]);
      tSec = subObj?.timeSec ?? tSec;
      beats.push({
        timeSec: tSec,
        minute: ev[0],
        side: ev[2],
        kind: 'S',
        p1: ev[4],
        p2: ev[3],
        xgWeight: 0,
      });
    } else if (ev[1] === 'I') {
      beats.push({
        timeSec: tSec,
        minute: ev[0],
        side: ev[2],
        kind: 'I',
        p1: ev[3],
        p2: String(ev[4]),
        xgWeight: 0,
      });
    } else if (ev[1] === 'T') {
      beats.push({
        timeSec: ev[0] <= 1 ? 65 : clampPlayTime(Math.max(60, Math.min(5330, ev[0] * 60)), ev[0]),
        minute: ev[0],
        side: ev[2],
        kind: 'T',
        p1: ev[3],
        p2: ev[4],
        formation: ev[5],
        xgWeight: 0,
      });
    }
  }

  // Dedicated Halftime beat
  beats.push({
    timeSec: HT_START,
    minute: 45,
    side: 'H',
    kind: 'HT',
    p1: 'HT',
    xgWeight: 0,
  });

  // Weight shot-takers by Finishing + Longshots + Match Rating so match stats reflect active stars
  const pickWeightedShooter = (side: 'H' | 'A'): string => {
    const outfield = (side === 'H' ? homeStarters : awayStarters).filter((p) => p.slotPos !== 'GK');
    if (!outfield.length) return 'Attacker';
    const weights = outfield.map((p) => {
      const posBoost = ['ST', 'LW', 'RW', 'CAM'].includes(p.slotPos) ? 2.4 : ['CM', 'LM', 'RM'].includes(p.slotPos) ? 1.2 : 0.45;
      return Math.max(
        0.2,
        posBoost * (0.35 + p.finishing / 115 + p.offTheBall / 180 + Math.max(0, p.matchRating - 6.0) * 0.32)
      );
    });
    return rng.weightedChoice(outfield, weights).name;
  };

  const addNonGoalShots = (side: 'H' | 'A', total: number, savesCount: number) => {
    for (let i = 0; i < total; i++) {
      const isSave = i < savesCount;
      let tSec = rng.randint(150, extraTimeEndSec - 110);
      for (let attempt = 0; attempt < 15; attempt++) {
        const collision =
          (tSec >= HT_START - 45 && tSec <= HT_END + 45) ||
          beats.some((b) => Math.abs(b.timeSec - tSec) < 75);
        if (!collision) break;
        tSec = rng.randint(150, extraTimeEndSec - 110);
      }
      if (tSec >= HT_START - 40 && tSec <= HT_END + 40) tSec = HT_END + 65;
      const shooter = pickWeightedShooter(side);
      beats.push({
        timeSec: tSec,
        minute: Math.max(1, Math.min(hasExtraTime ? 120 : 90, Math.ceil(tSec / 60))),
        side,
        kind: isSave ? 'SAVE' : 'MISS',
        p1: shooter,
        xgWeight: isSave ? 0.14 : 0.06,
      });
    }
  };

  addNonGoalShots('H', hNonGoalShots, hSavesNeeded);
  addNonGoalShots('A', aNonGoalShots, aSavesNeeded);

  // Gap-aware helper so Corners & Throw-ins always find open windows even in 30+ shot thrillers
  const findOpenBeatSlot = (preferredMinGap: number): number | null => {
    const halfWindows: Array<[number, number]> = [
      [165, HT_START - 42],
      [HT_END + 42, extraTimeEndSec - 125],
    ];
    const times = beats.map((b) => b.timeSec).sort((a, b) => a - b);

    for (const minGap of [preferredMinGap, Math.round(preferredMinGap * 0.68), 38]) {
      const candidates: Array<{ t: number; span: number }> = [];
      for (const [wStart, wEnd] of halfWindows) {
        if (wEnd - wStart < minGap) continue;
        const inner = times.filter((t) => t > wStart && t < wEnd);
        const pts = [wStart, ...inner, wEnd];
        for (let i = 0; i < pts.length - 1; i++) {
          const span = pts[i + 1] - pts[i];
          if (span >= minGap) {
            const margin = Math.min(18, span * 0.2);
            const lo = pts[i] + margin;
            const hi = pts[i + 1] - margin;
            candidates.push({
              t: Math.round(hi > lo ? rng.uniform(lo, hi) : (pts[i] + pts[i + 1]) * 0.5),
              span,
            });
          }
        }
      }
      if (candidates.length > 0) {
        candidates.sort((a, b) => b.span - a.span);
        const topSlice = candidates.slice(0, Math.min(4, candidates.length));
        return rng.choice(topSlice).t;
      }
    }
    return null;
  };

  // Add realistic Corners & Throw-Ins aligned with match stats
  const totalCorners = (match.corners?.[0] || 3) + (match.corners?.[1] || 3);
  const cornerBeatCount = clamp(Math.round(totalCorners * 0.55), 3, 7);
  const hCornerShare = totalCorners > 0 ? (match.corners?.[0] || 3) / totalCorners : hPossRatio;
  for (let i = 0; i < cornerBeatCount; i++) {
    const tSec = findOpenBeatSlot(78);
    if (tSec === null) break;
    const side: 'H' | 'A' = rng.random() < hCornerShare ? 'H' : 'A';
    const widePool = (side === 'H' ? homeStarters : awayStarters).filter((p) => p.slotPos !== 'GK');
    const taker = widePool.length ? rng.choice(widePool).name : 'Winger';
    beats.push({
      timeSec: tSec,
      minute: Math.max(1, Math.min(hasExtraTime ? 120 : 90, Math.ceil(tSec / 60))),
      side,
      kind: 'CORNER',
      p1: taker,
      xgWeight: 0,
    });
  }

  const throwCount = clamp(6 + Math.round((match.fouls?.[0] || 8) * 0.25), 7, 11);
  for (let i = 0; i < throwCount; i++) {
    const tSec = findOpenBeatSlot(68);
    if (tSec === null) break;
    const side: 'H' | 'A' = rng.random() < hPossRatio ? 'H' : 'A';
    const fbPool = (side === 'H' ? homeStarters : awayStarters).filter((p) =>
      ['LB', 'RB', 'LM', 'RM', 'LW', 'RW'].includes(p.slotPos)
    );
    const fallbackPool = (side === 'H' ? homeStarters : awayStarters).filter((p) => p.slotPos !== 'GK');
    const taker = (fbPool.length ? rng.choice(fbPool) : rng.choice(fallbackPool))?.name || 'Fullback';
    beats.push({
      timeSec: tSec,
      minute: Math.max(1, Math.min(hasExtraTime ? 120 : 90, Math.ceil(tSec / 60))),
      side,
      kind: 'THROW',
      p1: taker,
      xgWeight: 0,
    });
  }

  // Enforce monotonic ordering and minimum spacing between beats
  beats.sort((a, b) => a.timeSec - b.timeSec);
  for (let i = 1; i < beats.length; i++) {
    if (beats[i].kind === 'HT') continue;
    if (beats[i].timeSec - beats[i - 1].timeSec < 40) {
      let shifted = beats[i - 1].timeSec + 42;
      if (shifted >= HT_START - 12 && shifted <= HT_END + 12) shifted = HT_END + 20;
      beats[i].timeSec = Math.min(extraTimeEndSec - 35, shifted);
    }
  }
  beats.sort((a, b) => a.timeSec - b.timeSec);

  // Normalize xG across shots so cumulative xG matches match.xg[0] and match.xg[1] exactly
  const normalizeXg = (side: 'H' | 'A', targetTotal: number) => {
    const shotBeats = beats.filter((b) => b.side === side && b.xgWeight > 0);
    const sumW = shotBeats.reduce((s, b) => s + b.xgWeight, 0);
    if (shotBeats.length > 0 && sumW > 0) {
      for (const b of shotBeats) {
        b.xgWeight = (b.xgWeight / sumW) * targetTotal;
      }
    }
  };
  normalizeXg('H', match.xg?.[0] || hTotalShots * 0.11);
  normalizeXg('A', match.xg?.[1] || aTotalShots * 0.11);

  const playerLookup = new Map<string, HighlightSlotPlayer>();
  for (const p of homeStarters) playerLookup.set(p.name, p);
  for (const p of awayStarters) playerLookup.set(p.name, p);
  for (const s of subs) playerLookup.set(s.inName, s.inPlayer);

  // Active lineup helper for picking realistic passers/receivers at a given timeSec
  const activePoolAt = (side: 'H' | 'A', tSec: number): HighlightSlotPlayer[] => {
    const base = (side === 'H' ? homeStarters : awayStarters).map((p) => ({ ...p }));
    for (const s of subs) {
      if (s.side !== side || s.timeSec > tSec) continue;
      const idx = base.findIndex((p) => p.name === s.outName);
      if (idx !== -1) base[idx] = s.inPlayer;
    }
    return base.filter((p) => p.slotPos !== 'GK');
  };

  const pickWeightedPasser = (side: 'H' | 'A', tSec: number, excludeName?: string): HighlightSlotPlayer => {
    const pool = activePoolAt(side, tSec).filter((p) => p.name !== excludeName);
    const use = pool.length ? pool : activePoolAt(side, tSec);
    const weights = use.map((p) =>
      Math.max(0.25, (p.passing / 100) * 0.65 + (p.dribbling / 100) * 0.35 + Math.max(0, p.matchRating - 6.0) * 0.25)
    );
    return rng.weightedChoice(use, weights);
  };

  const gkOf = (side: 'H' | 'A'): HighlightSlotPlayer | undefined =>
    (side === 'H' ? homeStarters : awayStarters).find((p) => p.slotPos === 'GK');

  const events: HighlightTimelineEvent[] = [];
  const opener = pickWeightedPasser('H', 0);
  const keyframes: BallKeyframe[] = [
    {
      timeSec: 0,
      x: 50,
      y: 32,
      side: 'H',
      carrierName: opener.name,
      mode: 'kickoff',
      commentary: `Kickoff! ${match.h} get us underway against ${match.a}.`,
    },
  ];

  let hScore = 0;
  let aScore = 0;
  let cursorSec = 8;
  let lastSide: 'H' | 'A' = 'H';
  let lastCarrier: string = opener.name;
  let lastX = 50;
  let lastY = 32;

  const pushKey = (kf: BallKeyframe) => {
    const safeT = keyframes.length ? Math.max(keyframes[keyframes.length - 1].timeSec + 4, kf.timeSec) : kf.timeSec;
    keyframes.push({ ...kf, timeSec: safeT });
    lastSide = kf.side;
    if (kf.carrierName) lastCarrier = kf.carrierName;
    else if (kf.toPlayer) lastCarrier = kf.toPlayer;
    lastX = kf.x;
    lastY = kf.y;
    cursorSec = safeT;
  };

  // Crisp realistic possession sequences: quick passes (22-34s) & dribbles (28-44s) — never 50s ants!
  const pushPossessionDrift = (fromSec: number, toSec: number) => {
    let t = Math.max(cursorSec, fromSec);
    while (t + 36 < toSec) {
      const keepPoss = rng.random() < 0.72;
      const side: 'H' | 'A' = keepPoss ? lastSide : rng.random() < hPossRatio ? 'H' : 'A';
      const clubName = side === 'H' ? match.h : match.a;
      const passer =
        side === lastSide && lastCarrier && playerLookup.has(lastCarrier)
          ? playerLookup.get(lastCarrier)!
          : pickWeightedPasser(side, t);

      const doCarry = rng.random() < 0.34;
      if (doCarry) {
        const paceBoost = ((passer.pace + passer.dribbling) / 200) * 6;
        const stepX = side === 'H' ? rng.uniform(5, 11 + paceBoost) : -rng.uniform(5, 11 + paceBoost);
        const nx = clamp(lastX + stepX, 16, 84);
        const ny = clamp(lastY + rng.uniform(-11, 11), 6, 58);
        const dt = rng.randint(26, 40);
        if (t + dt >= toSec) break;
        t += dt;
        pushKey({
          timeSec: t,
          x: nx,
          y: ny,
          side,
          fromPlayer: passer.name,
          carrierName: passer.name,
          mode: 'carry',
          commentary: pickCarryCommentary(passer.name, clubName, nx, side, rng),
        });
      } else {
        const receiver = pickWeightedPasser(side, t, passer.name);
        const isLong = rng.random() < 0.22;
        const baseZoneX = side === 'H' ? clamp(receiver.baseX + rng.uniform(4, 22), 20, 82) : clamp(receiver.baseX - rng.uniform(4, 22), 18, 80);
        const nx = isLong ? (side === 'H' ? rng.uniform(56, 82) : rng.uniform(18, 44)) : baseZoneX;
        const ny = clamp(receiver.baseY + rng.uniform(-9, 9), 5, 59);
        const dt = isLong ? rng.randint(32, 44) : rng.randint(20, 32);
        if (t + dt >= toSec) break;
        t += dt;
        pushKey({
          timeSec: t,
          x: nx,
          y: ny,
          side,
          fromPlayer: passer.name,
          toPlayer: receiver.name,
          carrierName: receiver.name,
          mode: isLong ? 'cross' : 'pass',
          commentary: pickPassCommentary(passer.name, receiver.name, clubName, rng),
        });
      }
    }
  };

  beats.forEach((beat, idx) => {
    if (beat.kind === 'HT') {
      pushPossessionDrift(cursorSec, HT_START - 20);
      pushKey({
        timeSec: HT_START,
        x: 50,
        y: 32,
        side: 'H',
        mode: 'halftime',
        commentary: `Half-time whistle! Both sides head down the tunnel (${hScore}-${aScore}).`,
      });
      const ko2 = pickWeightedPasser('A', HT_END);
      pushKey({
        timeSec: HT_END,
        x: 50,
        y: 32,
        side: 'A',
        carrierName: ko2.name,
        mode: 'kickoff',
        commentary: `Second half underway! ${match.a} kick us off.`,
      });
      return;
    }

    const isAttackHome = beat.side === 'H';
    const clubName = isAttackHome ? match.h : match.a;
    const oppSide: 'H' | 'A' = isAttackHome ? 'A' : 'H';
    const goalX = isAttackHome ? 99.6 : 0.4;
    const defGkX = isAttackHome ? 96.4 : 3.6;
    const oppGk = gkOf(oppSide);
    const oppGkName = oppGk?.name;

    if (beat.kind === 'G' || beat.kind === 'SAVE' || beat.kind === 'MISS') {
      const buildupLead = beat.goalType === 'Counter' || beat.goalType === 'Solo Run' ? 95 : 78;
      const buildupStart = Math.max(cursorSec + 10, beat.timeSec - buildupLead);
      pushPossessionDrift(cursorSec, buildupStart);

      const builder = beat.p2 && beat.p2 !== beat.p1 ? beat.p2 : pickWeightedPasser(beat.side, buildupStart, beat.p1).name;
      const midX =
        beat.goalType === 'Counter'
          ? isAttackHome
            ? rng.uniform(36, 52)
            : rng.uniform(48, 64)
          : isAttackHome
          ? rng.uniform(58, 72)
          : rng.uniform(28, 42);
      const midY = rng.uniform(14, 50);

      pushKey({
        timeSec: Math.max(cursorSec + 12, beat.timeSec - 58),
        x: midX,
        y: midY,
        side: beat.side,
        fromPlayer: lastCarrier || builder,
        toPlayer: builder,
        carrierName: builder,
        mode: 'pass',
        commentary: `${shortName(builder)} picks it up and looks to unlock ${match[isAttackHome ? 'a' : 'h']}'s defense...`,
      });

      const shootX =
        beat.goalType === 'Long Shot' || beat.goalType === 'Free Kick'
          ? isAttackHome
            ? rng.uniform(73, 79)
            : rng.uniform(21, 27)
          : beat.goalType === 'Penalty'
          ? isAttackHome
            ? 88.5
            : 11.5
          : isAttackHome
          ? rng.uniform(83, 92)
          : rng.uniform(8, 17);
      const shootY =
        beat.goalType === 'Penalty'
          ? 32
          : beat.goalType === 'Header'
          ? rng.uniform(26, 38)
          : rng.uniform(20, 44);

      const isAerialAss = beat.goalType === 'Header';
      pushKey({
        timeSec: Math.max(cursorSec + 14, beat.timeSec - 28),
        x: shootX,
        y: shootY,
        side: beat.side,
        fromPlayer: builder,
        toPlayer: beat.p1,
        carrierName: beat.p1,
        mode: isAerialAss ? 'cross' : beat.goalType === 'Solo Run' ? 'carry' : 'pass',
        commentary:
          beat.goalType === 'Penalty'
            ? `Penalty awarded to ${clubName}! ${shortName(beat.p1)} steps up to the spot...`
            : `${shortName(beat.p1)} finds a yard of space inside range — lines up the shot!`,
      });

      if (beat.kind === 'G') {
        const targetY = rng.uniform(28.6, 35.4);
        const comm = pickGoalCommentary(beat.p1, beat.p2, clubName, beat.goalType, rng);
        pushKey({
          timeSec: Math.max(cursorSec + 18, beat.timeSec),
          x: goalX,
          y: targetY,
          side: beat.side,
          fromPlayer: beat.p1,
          carrierName: beat.p1,
          mode: 'goal',
          commentary: comm,
        });
        pushKey({
          timeSec: cursorSec + 34,
          x: isAttackHome ? 91 : 9,
          y: targetY < 32 ? 12 : 52,
          side: beat.side,
          focusPlayer: beat.p1,
          mode: 'celebrate',
          commentary: comm,
        });
        const resetPlayer = pickWeightedPasser(oppSide, cursorSec + 25);
        pushKey({
          timeSec: cursorSec + 28,
          x: 50,
          y: 32,
          side: oppSide,
          carrierName: resetPlayer.name,
          mode: 'kickoff',
          commentary: `${match[isAttackHome ? 'a' : 'h']} restart from the center circle.`,
        });

        if (isAttackHome) hScore++;
        else aScore++;
        events.push({
          id: `ev_${idx}`,
          timeSec: keyframes[keyframes.length - 3].timeSec,
          minute: beat.minute,
          side: beat.side,
          kind: 'G',
          primaryPlayer: beat.p1,
          secondaryPlayer: beat.p2,
          detailText: `${beat.p1}${beat.p2 ? ` (${beat.p2})` : ''}`,
          commentary: comm,
          xgValue: beat.xgWeight,
          homeScoreAfter: hScore,
          awayScoreAfter: aScore,
        });
      } else if (beat.kind === 'SAVE') {
        const targetY = rng.uniform(28.5, 35.5);
        const comm = pickSaveCommentary(beat.p1, oppGkName, rng);
        pushKey({
          timeSec: Math.max(cursorSec + 18, beat.timeSec),
          x: defGkX,
          y: targetY,
          side: beat.side,
          fromPlayer: beat.p1,
          toPlayer: oppGkName,
          carrierName: oppGkName,
          mode: 'save',
          commentary: comm,
        });
        const outlet = pickWeightedPasser(oppSide, cursorSec + 20);
        pushKey({
          timeSec: cursorSec + 26,
          x: isAttackHome ? 78 : 22,
          y: rng.uniform(12, 52),
          side: oppSide,
          fromPlayer: oppGkName,
          toPlayer: outlet.name,
          carrierName: outlet.name,
          mode: 'pass',
          commentary: `${shortName(oppGkName || 'Keeper')} distributes quickly to ${shortName(outlet.name)}.`,
        });

        events.push({
          id: `ev_${idx}`,
          timeSec: keyframes[keyframes.length - 2].timeSec,
          minute: beat.minute,
          side: beat.side,
          kind: 'SAVE',
          primaryPlayer: beat.p1,
          secondaryPlayer: oppGkName,
          detailText: `Saved (${shortName(beat.p1)})`,
          commentary: comm,
          xgValue: beat.xgWeight,
          homeScoreAfter: hScore,
          awayScoreAfter: aScore,
        });
      } else {
        const missY = rng.random() < 0.5 ? rng.uniform(20, 26) : rng.uniform(38, 44);
        const comm = pickMissCommentary(beat.p1, rng);
        pushKey({
          timeSec: Math.max(cursorSec + 18, beat.timeSec),
          x: isAttackHome ? 100.4 : -0.4,
          y: missY,
          side: beat.side,
          fromPlayer: beat.p1,
          mode: 'miss',
          commentary: comm,
        });
        // Goal kick restart by opposing GK
        const outlet = pickWeightedPasser(oppSide, cursorSec + 24);
        pushKey({
          timeSec: cursorSec + 22,
          x: isAttackHome ? 94.5 : 5.5,
          y: 32,
          side: oppSide,
          carrierName: oppGkName,
          mode: 'stop',
          commentary: `Goal kick to ${match[isAttackHome ? 'a' : 'h']}.`,
        });
        pushKey({
          timeSec: cursorSec + 28,
          x: isAttackHome ? 76 : 24,
          y: rng.uniform(14, 50),
          side: oppSide,
          fromPlayer: oppGkName,
          toPlayer: outlet.name,
          carrierName: outlet.name,
          mode: 'pass',
          commentary: `${shortName(oppGkName || 'Keeper')} sends the goal kick to ${shortName(outlet.name)}.`,
        });

        events.push({
          id: `ev_${idx}`,
          timeSec: keyframes[keyframes.length - 3].timeSec,
          minute: beat.minute,
          side: beat.side,
          kind: 'MISS',
          primaryPlayer: beat.p1,
          detailText: `Wide (${shortName(beat.p1)})`,
          commentary: comm,
          xgValue: beat.xgWeight,
          homeScoreAfter: hScore,
          awayScoreAfter: aScore,
        });
      }
    } else if (beat.kind === 'THROW') {
      pushPossessionDrift(cursorSec, Math.max(cursorSec + 10, beat.timeSec - 28));
      const isTopLine = rng.random() < 0.5;
      const outY = isTopLine ? -1.1 : 65.1;
      const throwX = clamp(rng.uniform(22, 78), 16, 84);
      const receiver = pickWeightedPasser(beat.side, beat.timeSec, beat.p1);
      pushKey({
        timeSec: Math.max(cursorSec + 14, beat.timeSec - 10),
        x: throwX,
        y: outY,
        side: beat.side,
        focusPlayer: beat.p1,
        carrierName: beat.p1,
        mode: 'throw_prep',
        commentary: `Ball goes out of play — ${shortName(beat.p1)} jogs over for a ${clubName} throw-in.`,
      });
      const landX = clamp(throwX + (isAttackHome ? rng.uniform(4, 16) : -rng.uniform(4, 16)), 14, 86);
      const landY = isTopLine ? rng.uniform(7, 15) : rng.uniform(49, 57);
      pushKey({
        timeSec: cursorSec + 34,
        x: landX,
        y: landY,
        side: beat.side,
        fromPlayer: beat.p1,
        toPlayer: receiver.name,
        carrierName: receiver.name,
        mode: 'throw',
        commentary: `${shortName(beat.p1)} throws it cleanly into ${shortName(receiver.name)}.`,
      });
    } else if (beat.kind === 'CORNER') {
      pushPossessionDrift(cursorSec, Math.max(cursorSec + 10, beat.timeSec - 32));
      const isTopCorner = rng.random() < 0.5;
      const cornerX = isAttackHome ? 99.4 : 0.6;
      const cornerY = isTopCorner ? 0.8 : 63.2;
      const target = pickWeightedPasser(beat.side, beat.timeSec, beat.p1);
      pushKey({
        timeSec: Math.max(cursorSec + 14, beat.timeSec - 12),
        x: cornerX,
        y: cornerY,
        side: beat.side,
        focusPlayer: beat.p1,
        carrierName: beat.p1,
        mode: 'corner_prep',
        commentary: `Corner kick for ${clubName} — ${shortName(beat.p1)} lines it up as players pack the box.`,
      });
      pushKey({
        timeSec: cursorSec + 36,
        x: isAttackHome ? rng.uniform(88, 93) : rng.uniform(7, 12),
        y: rng.uniform(26, 38),
        side: beat.side,
        fromPlayer: beat.p1,
        toPlayer: target.name,
        carrierName: target.name,
        mode: 'corner',
        commentary: `${shortName(beat.p1)} whips an in-swinging corner into the penalty area!`,
      });
    } else if (beat.kind === 'T') {
      pushPossessionDrift(cursorSec, Math.max(cursorSec + 10, beat.timeSec - 16));
      const comm = `Tactical adjustment from the ${clubName} bench: ${beat.p1}${beat.p2 ? ` (${beat.p2})` : ''}.`;
      const evTime = Math.max(cursorSec + 8, beat.timeSec);
      const midPlayer = pickWeightedPasser(beat.side, evTime).name;
      pushKey({
        timeSec: evTime,
        x: clamp(rng.uniform(38, 62), 34, 66),
        y: clamp(rng.uniform(22, 42), 18, 46),
        side: beat.side,
        carrierName: midPlayer,
        mode: 'tactic',
        commentary: comm,
      });
      events.push({
        id: `ev_${idx}`,
        timeSec: evTime,
        minute: beat.minute,
        side: beat.side,
        kind: 'T',
        primaryPlayer: beat.p1,
        secondaryPlayer: beat.p2,
        formation: beat.formation,
        detailText: beat.p2 ? `${beat.p1} · ${beat.p2}` : beat.p1,
        commentary: comm,
        xgValue: 0,
        homeScoreAfter: hScore,
        awayScoreAfter: aScore,
      });
    } else {
      // Y, R, S, I
      pushPossessionDrift(cursorSec, Math.max(cursorSec + 10, beat.timeSec - 24));
      const foulX = clamp(rng.uniform(28, 72), 20, 80);
      const foulY = clamp(rng.uniform(14, 50), 10, 54);
      let detail = beat.p1;
      let comm = '';
      if (beat.kind === 'Y') {
        detail = `Yellow: ${shortName(beat.p1)}`;
        comm = `Referee blows the whistle and shows a yellow card to ${shortName(beat.p1)}!`;
      } else if (beat.kind === 'R') {
        detail = `Red Card: ${shortName(beat.p1)}`;
        comm = `RED CARD! ${shortName(beat.p1)} is sent off — ${clubName} are down to 10 men!`;
      } else if (beat.kind === 'S') {
        detail = `${shortName(beat.p1)} ↔ ${shortName(beat.p2 || '')}`;
        comm = `Substitution for ${clubName}: ${shortName(beat.p1)} comes on for ${shortName(beat.p2 || '')}.`;
      } else if (beat.kind === 'I') {
        detail = `Injury: ${shortName(beat.p1)} (${beat.p2}w)`;
        comm = `Stoppage in play as ${shortName(beat.p1)} goes down injured.`;
      }

      const oppPlayer = pickWeightedPasser(oppSide, beat.timeSec).name;
      const evTime = Math.max(cursorSec + 14, beat.timeSec);
      pushKey({
        timeSec: evTime,
        x: beat.kind === 'S' ? 50 : foulX,
        y: beat.kind === 'S' ? 63.5 : foulY,
        side: beat.side,
        focusPlayer: beat.p1,
        otherPlayer: beat.kind === 'S' ? beat.p2 || undefined : oppPlayer,
        cardKind: beat.kind === 'Y' || beat.kind === 'R' ? beat.kind : undefined,
        mode: beat.kind === 'S' ? 'sub' : beat.kind === 'I' ? 'injury' : 'card',
        commentary: comm,
      });

      const restartHolder = pickWeightedPasser(
        beat.kind === 'Y' || beat.kind === 'R' ? oppSide : beat.side,
        evTime + 55,
        beat.kind === 'R' ? beat.p1 : undefined
      );
      pushKey({
        timeSec: evTime + 62,
        x: clamp(foulX + (isAttackHome ? -4 : 4), 18, 82),
        y: foulY,
        side: beat.kind === 'Y' || beat.kind === 'R' ? oppSide : beat.side,
        carrierName: restartHolder.name,
        mode: 'stop',
        commentary: `${shortName(restartHolder.name)} restarts play.`,
      });

      events.push({
        id: `ev_${idx}`,
        timeSec: evTime,
        minute: beat.minute,
        side: beat.side,
        kind: beat.kind,
        primaryPlayer: beat.p1,
        secondaryPlayer: beat.p2,
        detailText: detail,
        commentary: comm,
        xgValue: 0,
        homeScoreAfter: hScore,
        awayScoreAfter: aScore,
      });
    }
  });

  pushPossessionDrift(cursorSec, extraTimeEndSec - 20);
  pushKey({
    timeSec: extraTimeEndSec,
    x: 50,
    y: 32,
    side: hScore >= aScore ? 'H' : 'A',
    mode: hasPenalties ? 'stop' : 'fulltime',
    commentary: hasPenalties
      ? `Level after Extra Time! This tie will be decided by a Penalty Shootout!`
      : `Full time whistle! ${match.h} ${match.sc} ${match.a}.`,
  });

  let penalties: PenaltyKick[] = [];
  let totalDurationSec = extraTimeEndSec + 150; // Allow 150 match-sec (~1.5s at 1x) for full-time celebration / walk-off!

  if (match.pens) {
    penalties = buildPenaltySequence(
      match.pens.H,
      match.pens.A,
      homeStarters,
      awayStarters,
      rng,
      extraTimeEndSec + 45
    );
    let penH = 0;
    let penA = 0;
    for (const pk of penalties) {
      if (pk.scored) {
        if (pk.side === 'H') penH++;
        else penA++;
      }
      const comm = pk.scored
        ? `SCORED! ${shortName(pk.taker)} buries it into the corner (${penH}-${penA})!`
        : `SAVED! ${shortName(pk.keeper)} dives and keeps ${shortName(pk.taker)} out (${penH}-${penA})!`;
      events.push({
        id: `pen_${pk.index}`,
        timeSec: pk.kickSec + 12,
        minute: 120,
        side: pk.side,
        kind: pk.scored ? 'PEN_GOAL' : 'PEN_MISS',
        primaryPlayer: pk.taker,
        secondaryPlayer: pk.keeper,
        detailText: `${shortName(pk.taker)} ${pk.scored ? 'scores' : 'misses'} (${penH}-${penA})`,
        commentary: comm,
        xgValue: 0,
        homeScoreAfter: hScore,
        awayScoreAfter: aScore,
        penRound: pk.round,
        penHomeAfter: penH,
        penAwayAfter: penA,
      });
    }
    if (penalties.length > 0) {
      totalDurationSec = penalties[penalties.length - 1].endSec + 150;
    }
  } else {
    pushKey({
      timeSec: totalDurationSec,
      x: 50,
      y: 32,
      side: hScore >= aScore ? 'H' : 'A',
      mode: 'fulltime',
      commentary: `Full time! ${match.h} ${match.sc} ${match.a}.`,
    });
  }

  keyframes.sort((a, b) => a.timeSec - b.timeSec);
  events.sort((a, b) => a.timeSec - b.timeSec);

  return {
    match,
    homeClubName: match.h,
    awayClubName: match.a,
    homeShort: clubAbbrev(match.h),
    awayShort: clubAbbrev(match.a),
    homeColors,
    awayColors,
    homeFormation,
    awayFormation,
    homeOutFormation,
    awayOutFormation,
    homeStarters,
    awayStarters,
    subs,
    events,
    keyframes,
    hasExtraTime,
    hasPenalties,
    penalties,
    regularEndSec,
    extraTimeEndSec,
    totalDurationSec,
  };
}

export async function generateMatchHighlightsAsync(
  match: MatchResult,
  state: StateFile,
  onStage?: (stage: string, pct: number) => void
): Promise<MatchHighlightScript> {
  const waitFrame = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
  onStage?.('Reconstructing starting lineups & player attributes...', 25);
  await waitFrame(140);
  onStage?.('Simulating live passes, throw-ins, cards & xG timeline...', 65);
  const script = buildMatchHighlights(match, state);
  await waitFrame(160);
  onStage?.(
    script.hasPenalties
      ? 'Choreographing Extra Time & Penalty Shootout...'
      : 'Syncing 2D pitch kinematics & broadcast feed...',
    95
  );
  await waitFrame(120);
  onStage?.('Broadcast ready', 100);
  return script;
}

export function evaluateHighlightFrame(
  script: MatchHighlightScript,
  timeSec: number
): HighlightFrameState {
  const clampedT = clamp(timeSec, 0, script.totalDurationSec);

  const penStartSec = script.hasPenalties && script.penalties.length > 0 ? script.extraTimeEndSec + 45 : Infinity;
  const penEndSec =
    script.hasPenalties && script.penalties.length > 0
      ? script.penalties[script.penalties.length - 1].endSec + 15
      : Infinity;

  let phase: HighlightFrameState['phase'] = '1H';
  if (script.hasPenalties && clampedT >= penEndSec) phase = 'FT';
  else if (!script.hasPenalties && clampedT >= script.extraTimeEndSec) phase = 'FT';
  else if (script.hasPenalties && clampedT >= script.extraTimeEndSec) phase = 'PENS';
  else if (script.hasExtraTime && clampedT >= 6300) phase = 'ET2';
  else if (script.hasExtraTime && clampedT >= script.regularEndSec) phase = 'ET1';
  else if (clampedT >= 2655 && clampedT < 2745) phase = 'HT';
  else if (clampedT >= 2745) phase = '2H';

  const displaySec = Math.min(clampedT, script.extraTimeEndSec);
  const mins = Math.floor(displaySec / 60);
  const secs = Math.floor(displaySec % 60);
  const clockDisplay =
    phase === 'PENS'
      ? 'PENS'
      : phase === 'FT'
      ? 'FT'
      : phase === 'HT'
      ? 'HT'
      : `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  const minuteDisplay =
    phase === 'HT' ? 45 : clamp(Math.ceil(displaySec / 60), 0, script.hasExtraTime ? 120 : 90);

  let homeGoals = 0;
  let awayGoals = 0;
  let homeShots = 0;
  let awayShots = 0;
  let homeSot = 0;
  let awaySot = 0;
  let homeXgSum = 0;
  let awayXgSum = 0;
  const hKicks: Array<'scored' | 'missed'> = [];
  const aKicks: Array<'scored' | 'missed'> = [];

  const goalsByPlayer = new Map<string, number>();
  const assistsByPlayer = new Map<string, number>();
  const yellowPlayers = new Set<string>();
  const redPlayers = new Set<string>();
  const redTimes = new Map<string, number>();
  let liveHomeFormation = script.homeFormation;
  let liveAwayFormation = script.awayFormation;

  for (const ev of script.events) {
    if (ev.timeSec > clampedT) break;
    if (ev.kind === 'T' && ev.formation) {
      if (ev.side === 'H') liveHomeFormation = ev.formation;
      else liveAwayFormation = ev.formation;
    } else if (ev.kind === 'G') {
      goalsByPlayer.set(ev.primaryPlayer, (goalsByPlayer.get(ev.primaryPlayer) || 0) + 1);
      if (ev.secondaryPlayer) {
        assistsByPlayer.set(ev.secondaryPlayer, (assistsByPlayer.get(ev.secondaryPlayer) || 0) + 1);
      }
      if (ev.side === 'H') {
        homeGoals++;
        homeShots++;
        homeSot++;
        homeXgSum += ev.xgValue;
      } else {
        awayGoals++;
        awayShots++;
        awaySot++;
        awayXgSum += ev.xgValue;
      }
    } else if (ev.kind === 'SAVE') {
      if (ev.side === 'H') {
        homeShots++;
        homeSot++;
        homeXgSum += ev.xgValue;
      } else {
        awayShots++;
        awaySot++;
        awayXgSum += ev.xgValue;
      }
    } else if (ev.kind === 'MISS') {
      if (ev.side === 'H') {
        homeShots++;
        homeXgSum += ev.xgValue;
      } else {
        awayShots++;
        awayXgSum += ev.xgValue;
      }
    } else if (ev.kind === 'Y') {
      yellowPlayers.add(ev.primaryPlayer);
    } else if (ev.kind === 'R') {
      redPlayers.add(ev.primaryPlayer);
      if (!redTimes.has(ev.primaryPlayer)) redTimes.set(ev.primaryPlayer, ev.timeSec);
    } else if (ev.kind === 'PEN_GOAL' || ev.kind === 'PEN_MISS') {
      const outcome = ev.kind === 'PEN_GOAL' ? 'scored' : 'missed';
      if (ev.side === 'H') hKicks.push(outcome);
      else aKicks.push(outcome);
    }
  }

  const homeXg = Number(homeXgSum.toFixed(2));
  const awayXg = Number(awayXgSum.toFixed(2));

  // Cumulative Possession % from keyframes blended smoothly to final match.pos at FT
  const playT = Math.min(clampedT, script.extraTimeEndSec);
  let hPossTime = 0;
  let aPossTime = 0;
  for (let i = 0; i < script.keyframes.length - 1; i++) {
    const k0 = script.keyframes[i];
    const k1 = script.keyframes[i + 1];
    if (k0.timeSec >= playT) break;
    const segEnd = Math.min(playT, k1.timeSec);
    const dur = Math.max(0, segEnd - k0.timeSec);
    if (k0.side === 'H') hPossTime += dur;
    else aPossTime += dur;
  }
  const rawPoss = hPossTime + aPossTime > 0 ? (hPossTime / (hPossTime + aPossTime)) * 100 : 50;
  const ftBlend = Math.pow(Math.min(1, playT / Math.max(1, script.extraTimeEndSec)), 1.6);
  const targetHomePoss = script.match.pos?.[0] || 50;
  const homePossPct =
    playT < 10
      ? 50
      : clamp(Math.round(lerp(rawPoss, targetHomePoss, ftBlend)), 15, 85);
  const awayPossPct = 100 - homePossPct;

  // Banner + Live Commentary
  let banner: HighlightFrameState['banner'] = null;
  let liveCommentary = script.keyframes[0]?.commentary || `${script.homeClubName} vs ${script.awayClubName}`;

  for (let i = script.keyframes.length - 1; i >= 0; i--) {
    const kf = script.keyframes[i];
    if (kf.timeSec <= clampedT && kf.commentary) {
      liveCommentary = kf.commentary;
      break;
    }
  }

  if (phase === 'HT') {
    banner = {
      kind: 'HT',
      side: homeGoals >= awayGoals ? 'H' : 'A',
      title: 'HALF TIME',
      subtitle: `${script.homeShort} ${homeGoals} - ${awayGoals} ${script.awayShort}`,
    };
  } else if (phase === 'FT') {
    const winSide =
      script.match.winner === script.homeClubName || homeGoals > awayGoals ? 'H' : 'A';
    banner = {
      kind: 'FT',
      side: winSide,
      title: 'FULL TIME',
      subtitle: `${script.homeShort} ${script.match.sc} ${script.awayShort}`,
    };
  } else {
    for (let i = script.events.length - 1; i >= 0; i--) {
      const ev = script.events[i];
      if (ev.timeSec <= clampedT && clampedT - ev.timeSec <= 50) {
        if (['G', 'SAVE', 'R', 'Y', 'S', 'I', 'T', 'PEN_GOAL', 'PEN_MISS'].includes(ev.kind)) {
          liveCommentary = ev.commentary;
        }
        if (
          ev.kind === 'G' ||
          ev.kind === 'R' ||
          ev.kind === 'Y' ||
          ev.kind === 'S' ||
          ev.kind === 'T' ||
          ev.kind === 'PEN_GOAL' ||
          ev.kind === 'PEN_MISS'
        ) {
          const label =
            ev.kind === 'G'
              ? `GOAL · ${ev.minute}'`
              : ev.kind === 'R'
              ? `RED CARD · ${ev.minute}'`
              : ev.kind === 'Y'
              ? `YELLOW CARD · ${ev.minute}'`
              : ev.kind === 'S'
              ? `SUBSTITUTION · ${ev.minute}'`
              : ev.kind === 'T'
              ? `TACTICAL SHIFT · ${ev.minute}'`
              : ev.kind === 'PEN_GOAL'
              ? `PENALTY SCORED`
              : `PENALTY SAVED`;
          banner = {
            kind: ev.kind,
            side: ev.side,
            title: label,
            subtitle: ev.detailText,
          };
          break;
        }
      }
    }
  }

  // Build live side formation cards
  const buildLiveFormation = (starters: HighlightSlotPlayer[], side: 'H' | 'A'): LiveFormationSlot[] => {
    let slots: HighlightSlotPlayer[] = starters.map((s) => ({ ...s, justSubbedIn: false }));
    const liveForm = side === 'H' ? liveHomeFormation : liveAwayFormation;
    const baseForm = side === 'H' ? script.homeFormation : script.awayFormation;
    if (liveForm !== baseForm) {
      slots = remapSlotsToFormation(slots, liveForm, side);
    }
    for (const sub of script.subs) {
      if (sub.side !== side || sub.timeSec > clampedT) continue;
      const idx = slots.findIndex((p) => p.name === sub.outName);
      if (idx !== -1) {
        slots[idx] = {
          ...sub.inPlayer,
          baseX: slots[idx].baseX,
          baseY: slots[idx].baseY,
          outBaseX: slots[idx].outBaseX ?? sub.inPlayer.outBaseX ?? slots[idx].baseX,
          outBaseY: slots[idx].outBaseY ?? sub.inPlayer.outBaseY ?? slots[idx].baseY,
          formX: slots[idx].formX,
          formY: slots[idx].formY,
          justSubbedIn: clampedT - sub.timeSec <= 35,
        };
      }
    }
    const progress = Math.min(1, clampedT / Math.max(1, script.extraTimeEndSec));
    return slots.map((p) => {
      const g = goalsByPlayer.get(p.name) || 0;
      const a = assistsByPlayer.get(p.name) || 0;
      const y = yellowPlayers.has(p.name) ? 1 : 0;
      const r = redPlayers.has(p.name);
      const finalR = script.match.ratings?.[p.name];
      const baseLive = clamp(6.7 + g * 0.95 + a * 0.65 - y * 0.15 - (r ? 1.0 : 0), 4.5, 10.0);
      const liveRating =
        finalR !== undefined
          ? Math.round(lerp(baseLive, finalR, Math.pow(progress, 1.4)) * 10) / 10
          : Math.round(baseLive * 10) / 10;

      return {
        name: p.name,
        shortName: p.shortName,
        slotPos: p.slotPos,
        jerseyNum: p.jerseyNum,
        formX: p.formX,
        formY: p.formY,
        liveRating,
        goals: g,
        assists: a,
        yellow: y,
        justSubbedIn: Boolean(p.justSubbedIn),
        isRedCarded: r,
      };
    });
  };

  const homeFormationSlots = buildLiveFormation(script.homeStarters, 'H');
  const awayFormationSlots = buildLiveFormation(script.awayStarters, 'A');

  const resolvePitchRoster = (starters: HighlightSlotPlayer[], side: 'H' | 'A') => {
    let active: HighlightSlotPlayer[] = starters.map((s) => ({ ...s, justSubbedIn: false }));
    const liveForm = side === 'H' ? liveHomeFormation : liveAwayFormation;
    const baseForm = side === 'H' ? script.homeFormation : script.awayFormation;
    if (liveForm !== baseForm) {
      active = remapSlotsToFormation(active, liveForm, side);
    }
    for (const sub of script.subs) {
      if (sub.side !== side || sub.timeSec > clampedT) continue;
      const idx = active.findIndex((p) => p.name === sub.outName);
      if (idx !== -1) {
        active[idx] = {
          ...sub.inPlayer,
          baseX: active[idx].baseX,
          baseY: active[idx].baseY,
          outBaseX: active[idx].outBaseX ?? sub.inPlayer.outBaseX ?? active[idx].baseX,
          outBaseY: active[idx].outBaseY ?? sub.inPlayer.outBaseY ?? active[idx].baseY,
          justSubbedIn: clampedT - sub.timeSec <= 35,
        };
      }
    }
    // Keep a red-carded player visible briefly while walking off toward touchline (~45s)
    return active.filter((p) => {
      const rTime = redTimes.get(p.name);
      return rTime === undefined || clampedT - rTime < 45;
    });
  };

  const homeActive = resolvePitchRoster(script.homeStarters, 'H');
  const awayActive = resolvePitchRoster(script.awayStarters, 'A');

  // Penalty Shootout & Post-Shootout FT Celebration
  if (script.hasPenalties && clampedT >= penStartSec && script.penalties.length > 0) {
    if (phase === 'FT') {
      const homeWon =
        script.match.winner === script.homeClubName ||
        (script.match.pens ? script.match.pens.H > script.match.pens.A : false);
      const ftProg = clamp((clampedT - penEndSec) / 110, 0, 1);
      const dots: PitchDotState[] = [];
      const addFtDots = (roster: HighlightSlotPlayer[], side: 'H' | 'A', won: boolean) => {
        roster.forEach((p, idx) => {
          const destX = won ? 50 + Math.cos(idx * 0.6 + clampedT * 0.08) * 6 : 48 + (idx - 5) * 1.1;
          const destY = won ? 32 + Math.sin(idx * 0.6 + clampedT * 0.08) * 5 : 65.5;
          dots.push({
            name: p.name,
            shortName: p.shortName,
            slotPos: p.slotPos,
            jerseyNum: p.jerseyNum,
            side,
            x: lerp(50, destX, ftProg),
            y: lerp(32, destY, ftProg),
            vx: 0,
            vy: 0,
            pace: p.pace,
            hasBall: false,
            card: yellowPlayers.has(p.name) ? 'Y' : null,
          });
        });
      };
      addFtDots(homeActive, 'H', homeWon);
      addFtDots(awayActive, 'A', !homeWon);

      return {
        timeSec: clampedT,
        phase: 'FT',
        clockDisplay: 'FT',
        minuteDisplay: 120,
        ballX: 50,
        ballY: 32,
        ballHeight: 0,
        possSide: homeWon ? 'H' : 'A',
        carrierName: null,
        activePass: null,
        referee: { x: 50, y: 29, card: null, whistle: true },
        stoppageLabel: 'FULL TIME',
        dots,
        homeFormationSlots,
        awayFormationSlots,
        homeFormation: liveHomeFormation,
        awayFormation: liveAwayFormation,
        homeGoals,
        awayGoals,
        homeShots,
        awayShots,
        homeSot,
        awaySot,
        homeXg,
        awayXg,
        homePossPct,
        awayPossPct,
        liveCommentary: `${script.match.winner || (homeWon ? script.homeClubName : script.awayClubName)} win on penalties!`,
        banner,
        penState: {
          active: true,
          homeKicks: hKicks,
          awayKicks: aKicks,
          homeScore: hKicks.filter((x) => x === 'scored').length,
          awayScore: aKicks.filter((x) => x === 'scored').length,
        },
      };
    }

    const activePk =
      script.penalties.find((pk) => clampedT >= pk.startSec && clampedT <= pk.endSec) ||
      script.penalties[script.penalties.length - 1];

    const isKickHome = activePk.side === 'H';
    const spotX = 88.5;
    const spotY = 32;
    const goalX = 99.6;

    let ballX = spotX;
    let ballY = spotY;
    let ballHeight = 0;
    let activePass: ActivePassVisual | null = null;
    if (clampedT < activePk.kickSec) {
      liveCommentary = `Round ${activePk.round}: ${shortName(activePk.taker)} places the ball and eyes up ${shortName(activePk.keeper)}...`;
    } else {
      const flightProg = Math.min(1, (clampedT - activePk.kickSec) / 20);
      const endX = activePk.scored ? goalX : 96.8;
      ballX = lerp(spotX, endX, easeOutCubic(flightProg));
      ballY = lerp(spotY, activePk.targetY, easeOutCubic(flightProg));
      ballHeight = 4 * flightProg * (1 - flightProg) * 0.7;
      activePass = {
        fromX: spotX,
        fromY: spotY,
        toX: endX,
        toY: activePk.targetY,
        fromName: activePk.taker,
        toName: activePk.keeper,
        side: activePk.side,
        progress: flightProg,
        kind: 'shot',
      };
      liveCommentary = activePk.scored
        ? `SCORED! ${shortName(activePk.taker)} buries it from 12 yards!`
        : `SAVED! ${shortName(activePk.keeper)} guesses right to deny ${shortName(activePk.taker)}!`;
    }

    const gkDiveProgress =
      clampedT >= activePk.kickSec ? Math.min(1, (clampedT - activePk.kickSec) / 18) : 0;

    const dots: PitchDotState[] = [];
    homeActive.forEach((p, idx) => {
      if (isKickHome && p.name === activePk.taker) {
        const runUp = clampedT < activePk.kickSec ? lerp(81.5, 87.3, (clampedT - activePk.startSec) / 48) : 87.6;
        dots.push({
          name: p.name,
          shortName: p.shortName,
          slotPos: p.slotPos,
          jerseyNum: p.jerseyNum,
          side: 'H',
          x: runUp,
          y: 32,
          vx: 1,
          vy: 0,
          pace: p.pace,
          hasBall: clampedT < activePk.kickSec,
          card: yellowPlayers.has(p.name) ? 'Y' : null,
        });
      } else if (!isKickHome && p.slotPos === 'GK') {
        dots.push({
          name: p.name,
          shortName: p.shortName,
          slotPos: 'GK',
          jerseyNum: p.jerseyNum,
          side: 'H',
          x: 98.2,
          y: lerp(32, activePk.keeperDiveY, gkDiveProgress),
          vx: 0,
          vy: 0,
          pace: p.pace,
          hasBall: false,
        });
      } else {
        dots.push({
          name: p.name,
          shortName: p.shortName,
          slotPos: p.slotPos,
          jerseyNum: p.jerseyNum,
          side: 'H',
          x: 47.5,
          y: 16 + idx * 3.1,
          vx: 0,
          vy: 0,
          pace: p.pace,
          hasBall: false,
        });
      }
    });

    awayActive.forEach((p, idx) => {
      if (!isKickHome && p.name === activePk.taker) {
        const runUp = clampedT < activePk.kickSec ? lerp(81.5, 87.3, (clampedT - activePk.startSec) / 48) : 87.6;
        dots.push({
          name: p.name,
          shortName: p.shortName,
          slotPos: p.slotPos,
          jerseyNum: p.jerseyNum,
          side: 'A',
          x: runUp,
          y: 32,
          vx: 1,
          vy: 0,
          pace: p.pace,
          hasBall: clampedT < activePk.kickSec,
          card: yellowPlayers.has(p.name) ? 'Y' : null,
        });
      } else if (isKickHome && p.slotPos === 'GK') {
        dots.push({
          name: p.name,
          shortName: p.shortName,
          slotPos: 'GK',
          jerseyNum: p.jerseyNum,
          side: 'A',
          x: 98.2,
          y: lerp(32, activePk.keeperDiveY, gkDiveProgress),
          vx: 0,
          vy: 0,
          pace: p.pace,
          hasBall: false,
        });
      } else {
        dots.push({
          name: p.name,
          shortName: p.shortName,
          slotPos: p.slotPos,
          jerseyNum: p.jerseyNum,
          side: 'A',
          x: 52.5,
          y: 16 + idx * 3.1,
          vx: 0,
          vy: 0,
          pace: p.pace,
          hasBall: false,
        });
      }
    });

    return {
      timeSec: clampedT,
      phase: 'PENS',
      clockDisplay,
      minuteDisplay,
      ballX,
      ballY,
      ballHeight,
      possSide: activePk.side,
      carrierName: clampedT < activePk.kickSec ? activePk.taker : null,
      activePass,
      referee: { x: 84, y: 23, card: null, whistle: clampedT < activePk.kickSec + 5 },
      stoppageLabel: `PENALTY · ROUND ${activePk.round}`,
      dots,
      homeFormationSlots,
      awayFormationSlots,
      homeFormation: liveHomeFormation,
      awayFormation: liveAwayFormation,
      homeGoals,
      awayGoals,
      homeShots,
      awayShots,
      homeSot,
      awaySot,
      homeXg,
      awayXg,
      homePossPct,
      awayPossPct,
      liveCommentary,
      banner,
      penState: {
        active: true,
        homeKicks: hKicks,
        awayKicks: aKicks,
        homeScore: hKicks.filter((x) => x === 'scored').length,
        awayScore: aKicks.filter((x) => x === 'scored').length,
        currentSide: activePk.side,
        currentTaker: activePk.taker,
      },
    };
  }

  // Find active keyframe segment [prevKf -> nextKf]
  let kfIdx = 0;
  for (let i = 0; i < script.keyframes.length - 1; i++) {
    if (clampedT >= script.keyframes[i].timeSec && clampedT <= script.keyframes[i + 1].timeSec) {
      kfIdx = i;
      break;
    }
    if (clampedT > script.keyframes[i + 1].timeSec) kfIdx = i + 1;
  }
  const prevKf = script.keyframes[kfIdx];
  const nextKf = script.keyframes[Math.min(script.keyframes.length - 1, kfIdx + 1)];
  const span = Math.max(0.01, nextKf.timeSec - prevKf.timeSec);
  const alpha = clamp((clampedT - prevKf.timeSec) / span, 0, 1);

  const isPassTransition =
    nextKf.mode === 'pass' || nextKf.mode === 'cross' || nextKf.mode === 'throw' || nextKf.mode === 'corner';
  const isShotTransition = nextKf.mode === 'goal' || nextKf.mode === 'save' || nextKf.mode === 'miss';
  const isCarryTransition = nextKf.mode === 'carry';

  let ballX = lerp(prevKf.x, nextKf.x, alpha);
  let ballY = lerp(prevKf.y, nextKf.y, alpha);
  let ballHeight = 0;
  let possSide: 'H' | 'A' = alpha < 0.6 ? prevKf.side : nextKf.side;
  let carrierName: string | null = nextKf.carrierName || prevKf.carrierName || null;
  let activePass: ActivePassVisual | null = null;
  let stoppageLabel: string | null = null;

  if (isPassTransition) {
    // Ball snaps crisply between 0.08 and 0.88 of the keyframe interval
    const flightP = clamp((alpha - 0.08) / 0.8, 0, 1);
    const easedP = easeOutQuad(flightP);
    ballX = lerp(prevKf.x, nextKf.x, easedP);
    ballY = lerp(prevKf.y, nextKf.y, easedP);
    const dist = Math.hypot(nextKf.x - prevKf.x, nextKf.y - prevKf.y);
    const isAerial = nextKf.mode === 'cross' || nextKf.mode === 'corner' || nextKf.mode === 'throw' || dist > 26;
    if (isAerial && flightP > 0 && flightP < 1) {
      ballHeight = 4 * flightP * (1 - flightP) * (nextKf.mode === 'throw' ? 0.65 : 0.95);
    }
    if (flightP < 0.03) {
      carrierName = nextKf.fromPlayer || prevKf.carrierName || null;
      possSide = prevKf.side;
    } else if (flightP < 0.95) {
      carrierName = null;
      possSide = nextKf.side;
      activePass = {
        fromX: prevKf.x,
        fromY: prevKf.y,
        toX: nextKf.x,
        toY: nextKf.y,
        fromName: nextKf.fromPlayer || prevKf.carrierName || '',
        toName: nextKf.toPlayer || nextKf.carrierName || '',
        side: nextKf.side,
        progress: easedP,
        kind:
          nextKf.mode === 'cross'
            ? 'cross'
            : nextKf.mode === 'throw'
            ? 'throw'
            : nextKf.mode === 'corner'
            ? 'corner'
            : 'pass',
      };
    } else {
      carrierName = nextKf.toPlayer || nextKf.carrierName || null;
      possSide = nextKf.side;
    }
  } else if (isShotTransition) {
    const flightP = clamp((alpha - 0.14) / 0.78, 0, 1);
    const easedP = easeOutCubic(flightP);
    ballX = lerp(prevKf.x, nextKf.x, easedP);
    ballY = lerp(prevKf.y, nextKf.y, easedP);
    if (flightP > 0 && flightP < 1) {
      ballHeight = 4 * flightP * (1 - flightP) * 0.72;
    }
    if (flightP < 0.06) {
      carrierName = nextKf.fromPlayer || prevKf.carrierName || null;
    } else {
      carrierName = nextKf.mode === 'save' && flightP >= 0.96 ? nextKf.toPlayer || null : null;
      activePass = {
        fromX: prevKf.x,
        fromY: prevKf.y,
        toX: nextKf.x,
        toY: nextKf.y,
        fromName: nextKf.fromPlayer || '',
        toName: nextKf.toPlayer || '',
        side: nextKf.side,
        progress: easedP,
        kind: 'shot',
      };
    }
  } else if (isCarryTransition) {
    const carrierObj =
      homeActive.find((p) => p.name === (nextKf.carrierName || nextKf.fromPlayer)) ||
      awayActive.find((p) => p.name === (nextKf.carrierName || nextKf.fromPlayer));
    const paceNorm = carrierObj ? playerPaceFactor(carrierObj, minuteDisplay) : 1.0;
    // Higher pace/dribbling reaches target earlier and sprints more decisively
    const easedCarry = easeInOutQuad(clamp(alpha * (0.9 + (paceNorm - 1) * 0.35), 0, 1));
    ballX = lerp(prevKf.x, nextKf.x, easedCarry);
    ballY = lerp(prevKf.y, nextKf.y, easedCarry);
    carrierName = nextKf.carrierName || nextKf.fromPlayer || null;
  } else if (prevKf.mode === 'throw_prep' || nextKf.mode === 'throw_prep') {
    const targetKf = nextKf.mode === 'throw_prep' ? nextKf : prevKf;
    const p = nextKf.mode === 'throw_prep' ? easeOutQuad(alpha) : 1;
    ballX = lerp(prevKf.x, targetKf.x, p);
    ballY = lerp(prevKf.y, targetKf.y, p);
    carrierName = nextKf.mode === 'throw_prep' && alpha < 0.78 ? null : targetKf.focusPlayer || null;
    stoppageLabel = 'THROW-IN';
  } else if (prevKf.mode === 'corner_prep' || nextKf.mode === 'corner_prep') {
    const targetKf = nextKf.mode === 'corner_prep' ? nextKf : prevKf;
    const p = nextKf.mode === 'corner_prep' ? easeOutQuad(alpha) : 1;
    ballX = lerp(prevKf.x, targetKf.x, p);
    ballY = lerp(prevKf.y, targetKf.y, p);
    carrierName = nextKf.mode === 'corner_prep' && alpha < 0.78 ? null : targetKf.focusPlayer || null;
    stoppageLabel = 'CORNER KICK';
  } else if (prevKf.mode === 'card' || nextKf.mode === 'card') {
    const cardKf = prevKf.mode === 'card' ? prevKf : nextKf;
    ballX = cardKf.x;
    ballY = cardKf.y;
    carrierName = null;
    stoppageLabel = cardKf.cardKind === 'R' ? 'RED CARD' : 'YELLOW CARD';
  } else if (prevKf.mode === 'injury' || nextKf.mode === 'injury') {
    const injKf = prevKf.mode === 'injury' ? prevKf : nextKf;
    ballX = injKf.x;
    ballY = injKf.y;
    carrierName = null;
    stoppageLabel = 'INJURY STOPPAGE';
  } else if (prevKf.mode === 'sub' || nextKf.mode === 'sub') {
    const subKf = prevKf.mode === 'sub' ? prevKf : nextKf;
    ballX = subKf.x;
    ballY = subKf.y;
    carrierName = null;
    stoppageLabel = 'SUBSTITUTION';
  } else if (prevKf.mode === 'celebrate' || nextKf.mode === 'celebrate') {
    const celKf = nextKf.mode === 'celebrate' ? nextKf : prevKf;
    ballX = prevKf.x;
    ballY = prevKf.y;
    carrierName = null;
    stoppageLabel = 'GOAL CELEBRATION';
    void celKf;
  } else if (prevKf.mode === 'miss' && nextKf.mode === 'stop') {
    ballX = lerp(prevKf.x, nextKf.x, easeOutQuad(alpha));
    ballY = lerp(prevKf.y, nextKf.y, easeOutQuad(alpha));
    carrierName = alpha >= 0.82 ? nextKf.carrierName || null : null;
    stoppageLabel = 'GOAL KICK';
  } else if (phase === 'HT') {
    ballX = 50;
    ballY = 32;
    carrierName = null;
    stoppageLabel = 'HALF TIME';
  } else if (phase === 'FT') {
    ballX = 50;
    ballY = 32;
    carrierName = null;
    stoppageLabel = 'FULL TIME';
  }

  // Detect active incident context
  const activeIncidentKf =
    prevKf.mode === 'card' || prevKf.mode === 'injury' || prevKf.mode === 'sub'
      ? prevKf
      : nextKf.mode === 'card' || nextKf.mode === 'injury' || nextKf.mode === 'sub'
      ? nextKf
      : null;
  const activeThrowKf =
    nextKf.mode === 'throw_prep' || nextKf.mode === 'throw'
      ? nextKf
      : prevKf.mode === 'throw_prep'
      ? prevKf
      : null;
  const activeCornerKf =
    nextKf.mode === 'corner_prep' || nextKf.mode === 'corner'
      ? nextKf
      : prevKf.mode === 'corner_prep'
      ? prevKf
      : null;
  const activeCelebrationKf =
    nextKf.mode === 'celebrate' ? nextKf : prevKf.mode === 'celebrate' ? prevKf : null;

  // Referee position & card raising
  let refX = clamp(ballX * 0.65 + 50 * 0.35 - 5, 16, 84);
  let refY = clamp(ballY * 0.7 + 32 * 0.3 - 8, 8, 56);
  let refCard: 'Y' | 'R' | null = null;
  let refWhistle = false;

  if (activeIncidentKf && (activeIncidentKf.mode === 'card' || activeIncidentKf.mode === 'injury')) {
    const arriveT = activeIncidentKf === nextKf ? easeOutQuad(alpha) : 1;
    refX = lerp(refX, activeIncidentKf.x - 2.4, arriveT);
    refY = lerp(refY, activeIncidentKf.y - 1.8, arriveT);
    if (activeIncidentKf.mode === 'card' && (activeIncidentKf === prevKf || alpha > 0.35)) {
      refCard = activeIncidentKf.cardKind || 'Y';
      refWhistle = true;
    }
  } else if (phase === 'HT' || phase === 'FT') {
    refX = 50;
    refY = 30.5;
    refWhistle = true;
  }

  // Compute each player dot position with attribute-driven pace, ball anchoring & realistic event movement
  const computeTargetPos = (p: HighlightSlotPlayer, side: 'H' | 'A', idx: number): { x: number; y: number; actionTag: PitchDotState['actionTag']; isRec?: boolean; isPas?: boolean } => {
    const paceFactor = playerPaceFactor(p, minuteDisplay);
    const atkDir = side === 'H' ? 1 : -1;

    // 1. Halftime Tunnel Walk-off & 2H Re-entry
    if (phase === 'HT') {
      const htLocal = clamp((clampedT - 2655) / 90, 0, 1);
      if (htLocal < 0.55) {
        const walkP = easeInOutQuad(htLocal / 0.55);
        const speedBias = clamp(walkP * (0.92 + (paceFactor - 1) * 0.2), 0, 1);
        return {
          x: lerp(p.baseX, 46 + (idx % 5) * 2, speedBias),
          y: lerp(p.baseY, 66.2, speedBias),
          actionTag: null,
        };
      } else {
        const returnP = easeInOutQuad((htLocal - 0.55) / 0.45);
        return {
          x: lerp(46 + (idx % 5) * 2, p.baseX, returnP),
          y: lerp(66.2, p.baseY, returnP),
          actionTag: null,
        };
      }
    }

    // 2. Full-Time Celebration (winners cluster) & Tunnel Walk-off (losers)
    if (phase === 'FT') {
      const ftP = easeOutQuad(clamp((clampedT - script.extraTimeEndSec) / 95, 0, 1));
      const homeWon = homeGoals > awayGoals;
      const awayWon = awayGoals > homeGoals;
      const isWinner = (side === 'H' && homeWon) || (side === 'A' && awayWon);
      const isDraw = homeGoals === awayGoals;

      if (isWinner) {
        const angle = idx * ((Math.PI * 2) / 11) + clampedT * 0.06;
        const cx = side === 'H' ? 44 : 56;
        const cy = 32;
        return {
          x: lerp(p.baseX, cx + Math.cos(angle) * 6.5, ftP),
          y: lerp(p.baseY, cy + Math.sin(angle) * 5.5, ftP),
          actionTag: null,
        };
      } else if (isDraw) {
        const destX = lerp(p.baseX, side === 'H' ? 46 : 54, ftP * 0.7);
        const destY = lerp(p.baseY, 22 + idx * 1.9, ftP * 0.7);
        return { x: destX, y: destY, actionTag: null };
      } else {
        return {
          x: lerp(p.baseX, 47 + (idx % 4) * 2, ftP),
          y: lerp(p.baseY, 66.2, ftP),
          actionTag: null,
        };
      }
    }

    // 3. Red Card Player Walking Off
    const rTime = redTimes.get(p.name);
    if (rTime !== undefined) {
      const walkOffP = easeInOutQuad(clamp((clampedT - rTime) / 42, 0, 1));
      const startX = activeIncidentKf?.x ?? p.baseX;
      const startY = activeIncidentKf?.y ?? p.baseY;
      return {
        x: lerp(startX, clamp(startX + 4, 25, 75), walkOffP),
        y: lerp(startY, 66.5, walkOffP),
        actionTag: 'R',
      };
    }

    // 4. Goal Celebration Sprint
    if (activeCelebrationKf && activeCelebrationKf.side === side) {
      const celP = nextKf.mode === 'celebrate' ? easeOutQuad(alpha) : 1;
      if (p.name === activeCelebrationKf.focusPlayer) {
        return {
          x: lerp(prevKf.x, activeCelebrationKf.x, celP),
          y: lerp(prevKf.y, activeCelebrationKf.y, celP),
          actionTag: null,
        };
      }
      if (p.slotPos !== 'GK') {
        const distToHero = Math.hypot(p.baseX - activeCelebrationKf.x, p.baseY - activeCelebrationKf.y);
        if (distToHero < 48 || idx % 2 === 0) {
          const angle = idx * 0.9;
          return {
            x: lerp(p.baseX, clamp(activeCelebrationKf.x + Math.cos(angle) * 4.5, 4, 96), celP * clamp(paceFactor * 0.85, 0.5, 1)),
            y: lerp(p.baseY, clamp(activeCelebrationKf.y + Math.sin(angle) * 4.5, 4, 60), celP * clamp(paceFactor * 0.85, 0.5, 1)),
            actionTag: null,
          };
        }
      }
    }

    // 5. Card / Injury Incident Crowd & Confrontation
    if (activeIncidentKf && (activeIncidentKf.mode === 'card' || activeIncidentKf.mode === 'injury')) {
      const incP = activeIncidentKf === nextKf ? easeOutQuad(alpha) : 1;
      if (p.name === activeIncidentKf.focusPlayer) {
        return {
          x: activeIncidentKf.x,
          y: activeIncidentKf.y,
          actionTag:
            activeIncidentKf.mode === 'card'
              ? activeIncidentKf.cardKind || 'Y'
              : 'INJ',
        };
      }
      if (p.name === activeIncidentKf.otherPlayer) {
        return {
          x: activeIncidentKf.x + 2.8 * atkDir,
          y: clamp(activeIncidentKf.y + 1.8, 5, 59),
          actionTag: null,
        };
      }
      const d = Math.hypot(p.baseX - activeIncidentKf.x, p.baseY - activeIncidentKf.y);
      if (p.slotPos !== 'GK' && d < 28) {
        const gather = incP * 0.55 * clamp(paceFactor * 0.9, 0.7, 1.15);
        return {
          x: lerp(p.baseX, activeIncidentKf.x + ((idx % 3) - 1) * 4.2, gather),
          y: lerp(p.baseY, activeIncidentKf.y + ((idx % 2 === 0 ? 1 : -1) * 3.8), gather),
          actionTag: null,
        };
      }
    }

    // 6. Substitution Touchline Exchange
    if (activeIncidentKf?.mode === 'sub') {
      const subP = activeIncidentKf === nextKf ? easeInOutQuad(alpha) : easeOutQuad(alpha);
      if (p.name === activeIncidentKf.otherPlayer) {
        return {
          x: lerp(p.baseX, 49.5, subP),
          y: lerp(p.baseY, 65.8, subP),
          actionTag: 'SUB_OUT',
        };
      }
      if (p.name === activeIncidentKf.focusPlayer) {
        return {
          x: lerp(51.5, p.baseX, subP),
          y: lerp(65.8, p.baseY, subP),
          actionTag: 'SUB_IN',
        };
      }
    }

    // 7. Throw-In Touchline Choreography
    if (activeThrowKf) {
      const throwSpotX = prevKf.mode === 'throw_prep' ? prevKf.x : nextKf.x;
      const throwSpotY = prevKf.mode === 'throw_prep' ? prevKf.y : nextKf.y;
      const takerName =
        (prevKf.mode === 'throw_prep' ? prevKf.focusPlayer : null) ||
        nextKf.fromPlayer ||
        nextKf.focusPlayer;
      if (p.name === takerName) {
        if (nextKf.mode === 'throw_prep') {
          const runP = easeOutQuad(alpha);
          return {
            x: lerp(p.baseX, nextKf.x, runP),
            y: lerp(p.baseY, nextKf.y > 32 ? 65.4 : -1.4, runP),
            actionTag: null,
          };
        }
        return {
          x: throwSpotX,
          y: throwSpotY > 32 ? 65.4 : -1.4,
          actionTag: null,
          isPas: true,
        };
      }
      if (p.name === nextKf.toPlayer && nextKf.mode === 'throw') {
        const meetP = easeOutQuad(clamp(alpha * 1.1 * paceFactor, 0, 1));
        return {
          x: lerp(p.baseX, nextKf.x, meetP),
          y: lerp(p.baseY, nextKf.y, meetP),
          actionTag: null,
          isRec: true,
        };
      }
      // Nearby players check toward the touchline
      if (p.slotPos !== 'GK') {
        const dLine = Math.hypot(p.baseX - throwSpotX, p.baseY - throwSpotY);
        if (dLine < 34) {
          const pull = side === activeThrowKf.side ? 0.5 : 0.42;
          return {
            x: lerp(p.baseX, throwSpotX + ((idx % 3) - 1) * 7, pull),
            y: lerp(p.baseY, clamp(throwSpotY, 6, 58), pull),
            actionTag: null,
          };
        }
      }
    }

    // 8. Corner Kick Box Packing
    if (activeCornerKf) {
      const cornerSpotX = prevKf.mode === 'corner_prep' ? prevKf.x : nextKf.x;
      const cornerSpotY = prevKf.mode === 'corner_prep' ? prevKf.y : nextKf.y;
      const takerName =
        (prevKf.mode === 'corner_prep' ? prevKf.focusPlayer : null) ||
        nextKf.fromPlayer ||
        nextKf.focusPlayer;
      if (p.name === takerName) {
        return {
          x: cornerSpotX > 50 ? 99.3 : 0.7,
          y: cornerSpotY < 32 ? 0.8 : 63.2,
          actionTag: null,
          isPas: nextKf.mode === 'corner',
        };
      }
      const atkIsHome = activeCornerKf.side === 'H';
      const boxX = atkIsHome ? 91.5 : 8.5;
      const boxSlotX = clamp(boxX + ((idx % 4) - 1.5) * 3.1, 5, 95);
      const boxSlotY = 21 + (idx % 6) * 4.4;
      if (p.name === nextKf.toPlayer && nextKf.mode === 'corner') {
        const meetP = easeOutQuad(clamp(alpha * 1.12 * paceFactor, 0, 1));
        return {
          x: lerp(lerp(p.baseX, boxSlotX, 0.72), nextKf.x, meetP),
          y: lerp(lerp(p.baseY, boxSlotY, 0.72), nextKf.y, meetP),
          actionTag: null,
          isRec: true,
        };
      }
      if (p.slotPos !== 'GK' && p.slotPos !== 'LB' && p.slotPos !== 'RB') {
        return {
          x: lerp(p.baseX, boxSlotX, 0.72),
          y: lerp(p.baseY, boxSlotY, 0.72),
          actionTag: null,
          isRec: false,
        };
      }
    }

    // 9. Ball Carrier Anchoring (ball stays at the carrier's foot!)
    if (carrierName && p.name === carrierName) {
      const dx = nextKf.x - prevKf.x;
      const dy = nextKf.y - prevKf.y;
      const norm = Math.hypot(dx, dy) || 1;
      // Offset player 0.75 units behind ball direction so the soccer ball sits cleanly on their foot
      return {
        x: clamp(ballX - (dx / norm) * 0.7, 2.5, 97.5),
        y: clamp(ballY - (dy / norm) * 0.7, 2, 62),
        actionTag: null,
      };
    }

    // 10. Passer / Shooter Immediate Origin + Post-Kick Release
    if (isPassTransition && nextKf.fromPlayer === p.name) {
      const releaseDrift = easeOutQuad(clamp((alpha - 0.15) / 0.85, 0, 1));
      const supportX = clamp(p.baseX + (ballX - 50) * 0.35, 6, 94);
      const supportY = clamp(p.baseY + (ballY - 32) * 0.25, 5, 59);
      return {
        x: lerp(prevKf.x, supportX, releaseDrift * 0.5),
        y: lerp(prevKf.y, supportY, releaseDrift * 0.5),
        actionTag: null,
        isPas: alpha < 0.88,
      };
    }
    if (isShotTransition && nextKf.fromPlayer === p.name) {
      return {
        x: prevKf.x,
        y: prevKf.y,
        actionTag: null,
        isPas: alpha < 0.75,
      };
    }

    // 11. Pass Receiver Sprint to Meet Ball (Pace-Scaled!)
    if (isPassTransition && nextKf.toPlayer === p.name) {
      const startSupX = clamp(p.baseX + (prevKf.x - 50) * 0.36, 7, 93);
      const startSupY = clamp(p.baseY + (prevKf.y - 32) * 0.25, 5, 59);
      // Faster players close down the pass arrival spot quicker
      const arriveRate = clamp(0.84 * (0.86 + (paceFactor - 1) * 0.35), 0.72, 1.15);
      const runP = easeOutQuad(clamp(alpha / 0.86 * arriveRate, 0, 1));
      return {
        x: lerp(startSupX, nextKf.x, runP),
        y: lerp(startSupY, nextKf.y, runP),
        actionTag: null,
        isRec: true,
      };
    }

    // 12. Goalkeepers (track shots, dives, angles)
    if (p.slotPos === 'GK') {
      const gkHomeX = 4.2;
      const gkAwayX = 95.8;
      let gkX = side === 'H' ? gkHomeX : gkAwayX;
      let gkY = clamp(32 + (ballY - 32) * 0.28, 25.5, 38.5);
      // Sweep slightly out if own team pushes very high
      if (possSide === side && ((side === 'H' && ballX > 65) || (side === 'A' && ballX < 35))) {
        gkX = side === 'H' ? 7.2 : 92.8;
      }
      // Shot dive toward target Y!
      if (isShotTransition && nextKf.side !== side) {
        const diveP = easeOutCubic(clamp((alpha - 0.15) / 0.7, 0, 1));
        gkY = lerp(gkY, clamp(nextKf.y, 26.5, 37.5), diveP * 0.92);
        gkX = side === 'H' ? lerp(gkHomeX, 2.8, diveP) : lerp(gkAwayX, 97.2, diveP);
      }
      return { x: gkX, y: gkY, actionTag: null };
    }

    // 13. Outfield Tactical Shape + Out-of-Possession Morph + Attribute-Driven Pace Sprints & Pressing
    const inPoss = possSide === side;
    const anchorX = inPoss ? p.baseX : (p.outBaseX ?? p.baseX);
    const anchorY = inPoss ? p.baseY : (p.outBaseY ?? p.baseY);
    const ballShiftX = (ballX - 50) * 0.44;
    const possShiftX = inPoss ? 7.5 * atkDir : -6.0 * atkDir;
    const ballShiftY = (ballY - 32) * 0.26;
    const depthScale = ['ST', 'LW', 'RW', 'CAM'].includes(p.slotPos) ? 1.16 : ['CB', 'CDM'].includes(p.slotPos) ? 0.84 : 1.0;

    // Fast attackers push further into space on attacks; fast defenders recover quicker!
    const paceReach = clamp(paceFactor, 0.72, 1.38);
    const dynamicRunX =
      inPoss && ['ST', 'LW', 'RW', 'LM', 'RM', 'CAM'].includes(p.slotPos)
        ? Math.sin(clampedT * 0.065 + idx * 1.9) * 3.8 * paceReach + (paceReach - 1) * 5.5 * atkDir
        : Math.sin(clampedT * 0.055 + idx * 1.7) * 2.1 * paceReach;
    const dynamicRunY = Math.cos(clampedT * 0.065 + idx * 2.3) * 2.2 * paceReach;

    let x = anchorX + ballShiftX * depthScale + possShiftX + dynamicRunX;
    let y = anchorY + ballShiftY + dynamicRunY;

    // Defenders close down ball carrier based on Tackling + Pace!
    const dist = Math.hypot(x - ballX, y - ballY);
    if (!inPoss && dist < 17) {
      const closeFactor = clamp(0.24 * paceFactor * (0.85 + p.tackling / 400), 0.14, 0.44);
      x = lerp(x, ballX, closeFactor);
      y = lerp(y, ballY, closeFactor);
    }

    return {
      x: clamp(x, 4, 96),
      y: clamp(y, 3.5, 60.5),
      actionTag: null,
    };
  };

  // Sample velocity briefly via 4s delta so arrow chevrons reflect real travel direction & pace
  const dtVel = 4;
  const buildTeamDots = (roster: HighlightSlotPlayer[], side: 'H' | 'A'): PitchDotState[] =>
    roster.map((p, idx) => {
      const pos = computeTargetPos(p, side, idx);
      const isCarrier = Boolean(carrierName && carrierName === p.name && phase !== 'HT' && phase !== 'FT');
      // Subtle velocity estimate toward next keyframe or ball flow
      const targetAngleX = isCarrier ? nextKf.x - prevKf.x : (possSide === side ? 1 : -1) * (side === 'H' ? 1 : -1);
      const targetAngleY = isCarrier ? nextKf.y - prevKf.y : 0;
      const vLen = Math.hypot(targetAngleX, targetAngleY) || 1;
      void dtVel;

      return {
        name: p.name,
        shortName: p.shortName,
        slotPos: p.slotPos,
        jerseyNum: p.jerseyNum,
        side,
        x: pos.x,
        y: pos.y,
        vx: targetAngleX / vLen,
        vy: targetAngleY / vLen,
        pace: p.pace,
        hasBall: isCarrier,
        isReceivingPass: Boolean(pos.isRec),
        isPasser: Boolean(pos.isPas),
        justSubbedIn: p.justSubbedIn,
        card: redPlayers.has(p.name) ? 'R' : yellowPlayers.has(p.name) ? 'Y' : null,
        actionTag: pos.actionTag,
      };
    });

  const dots = [...buildTeamDots(homeActive, 'H'), ...buildTeamDots(awayActive, 'A')];

  return {
    timeSec: clampedT,
    phase,
    clockDisplay,
    minuteDisplay,
    ballX,
    ballY,
    ballHeight,
    possSide,
    carrierName,
    activePass,
    referee: {
      x: refX,
      y: refY,
      card: refCard,
      whistle: refWhistle,
    },
    stoppageLabel,
    dots,
    homeFormationSlots,
    awayFormationSlots,
    homeFormation: liveHomeFormation,
    awayFormation: liveAwayFormation,
    homeGoals,
    awayGoals,
    homeShots,
    awayShots,
    homeSot,
    awaySot,
    homeXg,
    awayXg,
    homePossPct,
    awayPossPct,
    liveCommentary,
    banner,
    penState: {
      active: false,
      homeKicks: [],
      awayKicks: [],
      homeScore: 0,
      awayScore: 0,
    },
  };
}
