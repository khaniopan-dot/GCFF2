import { POSITION_COMPAT, resolveFormationSlots } from '../../engine/constants';
import { playerAvgRating } from '../../engine/generator';
import type { InspectorTarget, MatchEventTuple, Player } from '../../types/gcff';

export interface PitchNodeMeta {
  player: Player;
  slotPos: string;
  rating?: number;
  goals?: number;
  assists?: number;
  yellow?: number;
  red?: number;
  injuredWeeks?: number;
  subbedInMin?: number;
  subbedOutMin?: number;
  replacedBy?: string;
  replacedWho?: string;
  isMotm?: boolean;
}

interface TacticalPitchProps {
  formation: string;
  nodes: PitchNodeMeta[];
  primaryColor?: string;
  secondaryColor?: string;
  mode: 'match' | 'club';
  onInspectPlayer?: (p: Player) => void;
  title?: string;
  subtitle?: string;
}

// 2D pitch coordinates: x = 0..100 (left to right), y = 0..100 (top = attacking goal, bottom = own GK)
function getSlotCoordinates(formation: string): Array<{ pos: string; x: number; y: number }> {
  const slots = resolveFormationSlots(formation);

  // Group slots into tactical bands (rows) for clean horizontal distribution
  const rowOrder: Record<string, number> = {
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

  // Custom y-levels per formation so 4-2-3-1, 4-4-2, 4-1-4-1, 4-2-1-3 look authentic
  const yByRow: Record<number, number> = {
    0: 89, // GK
    1: 72, // DEF
    2: 55, // CDM
    3: 44, // MID
    4: 30, // CAM
    5: 15, // ATT
  };

  // If a formation has both LW/RW and ST on row 5, nudge ST slightly ahead of wingers for 4-3-3 / 3-4-3
  const hasAttWing = slots.some((s) => s === 'LW' || s === 'RW') && slots.includes('ST');
  const hasCamAndWing = slots.includes('CAM') && slots.some((s) => s === 'LW' || s === 'RW');

  // Bucket slots by row
  const buckets = new Map<number, Array<{ idx: number; pos: string }>>();
  slots.forEach((pos, idx) => {
    const r = rowOrder[pos] ?? 3;
    const arr = buckets.get(r) || [];
    arr.push({ idx, pos });
    buckets.set(r, arr);
  });

  const coords: Array<{ pos: string; x: number; y: number }> = new Array(slots.length);

  for (const [row, items] of buckets.entries()) {
    const count = items.length;
    // Sort left-to-right within row: L* -> C* -> R*
    const sideRank = (p: string) => {
      if (p.startsWith('L')) return 0;
      if (p.startsWith('R')) return 2;
      return 1;
    };
    const ordered = [...items].sort((a, b) => sideRank(a.pos) - sideRank(b.pos) || a.idx - b.idx);

    ordered.forEach((item, posInRow) => {
      let x = 50;
      if (count === 2) x = posInRow === 0 ? 33 : 67;
      else if (count === 3) x = [20, 50, 80][posInRow];
      else if (count === 4) x = [15, 38, 62, 85][posInRow];
      else if (count === 5) x = [12, 31, 50, 69, 88][posInRow];

      // Specific side nudges
      if (item.pos === 'LB' && count === 4) x = 14;
      if (item.pos === 'RB' && count === 4) x = 86;
      if (item.pos === 'LW' || item.pos === 'LM') x = Math.min(x, 18);
      if (item.pos === 'RW' || item.pos === 'RM') x = Math.max(x, 82);

      let y = yByRow[row] ?? 50;
      if (row === 5 && hasAttWing) {
        if (item.pos === 'ST') y = 13;
        else if (item.pos === 'LW' || item.pos === 'RW') y = hasCamAndWing ? 26 : 21;
      }
      if (row === 4 && hasCamAndWing && item.pos === 'CAM') {
        y = 32;
      }
      if (row === 1 && (item.pos === 'LB' || item.pos === 'RB') && count >= 5) {
        y = 65;
        x = item.pos === 'LB' ? 12 : 88;
      } else if (row === 1 && (item.pos === 'LB' || item.pos === 'RB') && count >= 4) {
        y = 69;
      }

      coords[item.idx] = { pos: item.pos, x, y };
    });
  }

  return coords;
}

export function assignPlayersToFormationSlots(players: Player[], formation: string): Array<{ slotPos: string; player: Player | null }> {
  const slots = resolveFormationSlots(formation);
  const remaining = [...players];
  const assigned: Array<{ slotPos: string; player: Player | null }> = slots.map((s) => ({ slotPos: s, player: null }));

  // Pass 1: exact Native position matches
  slots.forEach((slot, idx) => {
    const exactIdx = remaining.findIndex((p) => p.position === slot);
    if (exactIdx !== -1) {
      assigned[idx].player = remaining.splice(exactIdx, 1)[0];
    }
  });

  // Pass 2: Backup position matches
  slots.forEach((slot, idx) => {
    if (assigned[idx].player || slot === 'GK') return;
    const backupIdx = remaining.findIndex(
      (p) => p.position !== 'GK' && p.backup_position === slot && (p.backup_skill ?? 65) >= 45
    );
    if (backupIdx !== -1) {
      assigned[idx].player = remaining.splice(backupIdx, 1)[0];
    }
  });

  // Pass 3: Club-Trained position matches
  slots.forEach((slot, idx) => {
    if (assigned[idx].player || slot === 'GK') return;
    const trainedIdx = remaining.findIndex(
      (p) => p.position !== 'GK' && p.club_trained_position === slot && (p.club_trained_skill ?? 0) >= 35
    );
    if (trainedIdx !== -1) {
      assigned[idx].player = remaining.splice(trainedIdx, 1)[0];
    }
  });

  // Pass 4: compatible positions
  slots.forEach((slot, idx) => {
    if (assigned[idx].player) return;
    const compat = POSITION_COMPAT[slot] || [slot];
    const compatIdx = remaining.findIndex((p) => compat.includes(p.position) && (slot === 'GK' ? p.position === 'GK' : p.position !== 'GK'));
    if (compatIdx !== -1) {
      assigned[idx].player = remaining.splice(compatIdx, 1)[0];
    }
  });

  // Pass 5: any remaining player
  slots.forEach((_slot, idx) => {
    if (assigned[idx].player) return;
    if (remaining.length > 0) {
      assigned[idx].player = remaining.shift() || null;
    }
  });

  return assigned;
}

export function selectBestXiForClub(roster: Player[], formation: string): { starters: Player[]; bench: Player[] } {
  const slots = resolveFormationSlots(formation);
  const remaining = [...roster].sort((a, b) => b.overall - a.overall);
  const starters: Player[] = [];

  for (const slot of slots) {
    let pool = remaining;
    if (slot === 'GK') {
      const gks = remaining.filter((p) => p.position === 'GK');
      if (gks.length > 0) pool = gks;
    } else {
      const compat = POSITION_COMPAT[slot] || [slot];
      const fitPool = remaining.filter(
        (p) =>
          p.position !== 'GK' &&
          (p.position === slot ||
            p.backup_position === slot ||
            p.club_trained_position === slot ||
            compat.includes(p.position))
      );
      if (fitPool.length > 0) pool = fitPool;
      else {
        const outfield = remaining.filter((p) => p.position !== 'GK');
        if (outfield.length > 0) pool = outfield;
      }
    }
    if (pool.length === 0) continue;

    let best = pool[0];
    let bestScore = -Infinity;
    for (const p of pool) {
      let sc = p.overall;
      if (p.position === slot) sc += 5;
      else if (p.backup_position === slot) sc += 3.5 + Math.max(0, ((p.backup_skill ?? 70) - 55) / 25);
      else if (p.club_trained_position === slot) sc += 2.2 + Math.max(0, ((p.club_trained_skill ?? 45) - 45) / 30);
      else if ((POSITION_COMPAT[slot] || []).includes(p.position)) sc += 1.5;
      if ((p.season_stats?.injured_weeks || 0) > 0) sc -= 4;
      if (sc > bestScore) {
        bestScore = sc;
        best = p;
      }
    }
    const rIdx = remaining.indexOf(best);
    if (rIdx !== -1) remaining.splice(rIdx, 1);
    starters.push(best);
  }

  return { starters, bench: remaining };
}

export function shortPlayerName(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length <= 1) return name;
  return parts[parts.length - 1];
}

export function buildMatchPitchState(
  side: 'H' | 'A',
  clubPlayers: Player[],
  allKnownPlayers: Map<string, Player>,
  formation: string,
  ratings: Record<string, number>,
  events: MatchEventTuple[],
  motm: string | null,
  showAfterSubs: boolean
) {
  const subEvents = events
    .filter((e): e is [number, 'S', 'H' | 'A', string, string] => e[1] === 'S' && e[2] === side);

  const subOutMap = new Map<string, { minute: number; inName: string }>();
  const subInMap = new Map<string, { minute: number; outName: string }>();
  for (const [min, , , outName, inName] of subEvents) {
    subOutMap.set(outName, { minute: min, inName });
    subInMap.set(inName, { minute: min, outName });
  }

  const goalsByPlayer = new Map<string, number>();
  const assistsByPlayer = new Map<string, number>();
  const yellowsByPlayer = new Map<string, number>();
  const redsByPlayer = new Map<string, number>();
  const injuryByPlayer = new Map<string, number>();

  for (const ev of events) {
    if (ev[2] !== side) continue;
    if (ev[1] === 'G') {
      goalsByPlayer.set(ev[3], (goalsByPlayer.get(ev[3]) || 0) + 1);
      if (ev[4]) assistsByPlayer.set(ev[4], (assistsByPlayer.get(ev[4]) || 0) + 1);
    } else if (ev[1] === 'Y') {
      yellowsByPlayer.set(ev[3], (yellowsByPlayer.get(ev[3]) || 0) + 1);
    } else if (ev[1] === 'R') {
      redsByPlayer.set(ev[3], (redsByPlayer.get(ev[3]) || 0) + 1);
    } else if (ev[1] === 'I') {
      injuryByPlayer.set(ev[3], ev[4]);
    }
  }

  // Find side's rated players from clubPlayers + fallback lookup in allKnownPlayers
  const clubPlayerNames = new Set(clubPlayers.map((p) => p.name));
  const sidePlayersByName = new Map<string, Player>();
  for (const p of clubPlayers) sidePlayersByName.set(p.name, p);

  // Also include players who appear in side events even if they later transferred/retired
  for (const ev of events) {
    if (ev[2] !== side || ev[1] === 'T') continue;
    const pNames = ev[1] === 'S' ? [ev[3], ev[4]] : ev[1] === 'G' && ev[4] ? [ev[3], ev[4]] : [ev[3]];
    for (const nm of pNames) {
      if (!sidePlayersByName.has(nm) && allKnownPlayers.has(nm)) {
        sidePlayersByName.set(nm, allKnownPlayers.get(nm)!);
      }
    }
  }

  // Rated players belonging to this side
  const sideRatedNames = Object.keys(ratings).filter(
    (nm) => clubPlayerNames.has(nm) || sidePlayersByName.has(nm)
  );

  // If a rated player belongs to BOTH or neither (unlikely), filter out players belonging strictly to the other side
  const starterNames = sideRatedNames.filter((nm) => !subInMap.has(nm));
  const starterPlayers: Player[] = starterNames
    .map((nm) => sidePlayersByName.get(nm))
    .filter((p): p is Player => Boolean(p));

  // Assign starters to formation slots first
  const slotted = assignPlayersToFormationSlots(starterPlayers, formation);

  // If showAfterSubs is true, swap each subbed-out starter with their replacement in the same slot!
  const nodes: PitchNodeMeta[] = slotted
    .map(({ slotPos, player }) => {
      if (!player) return null;
      let activePlayer = player;
      let subbedOutMin = subOutMap.get(player.name)?.minute;
      let replacedBy = subOutMap.get(player.name)?.inName;
      let subbedInMin: number | undefined;
      let replacedWho: string | undefined;

      if (showAfterSubs && replacedBy) {
        const subPlayer = sidePlayersByName.get(replacedBy) || allKnownPlayers.get(replacedBy);
        if (subPlayer) {
          // Handle rare double-sub on same slot
          let cur = subPlayer;
          let curMin = subOutMap.get(player.name)!.minute;
          let prevName = player.name;
          while (subOutMap.has(cur.name)) {
            const nxt = subOutMap.get(cur.name)!;
            const nxtP = sidePlayersByName.get(nxt.inName) || allKnownPlayers.get(nxt.inName);
            if (!nxtP) break;
            prevName = cur.name;
            cur = nxtP;
            curMin = nxt.minute;
          }
          activePlayer = cur;
          subbedInMin = curMin;
          replacedWho = prevName;
          subbedOutMin = undefined;
          replacedBy = undefined;
        }
      }

      return {
        player: activePlayer,
        slotPos,
        rating: ratings[activePlayer.name],
        goals: goalsByPlayer.get(activePlayer.name) || 0,
        assists: assistsByPlayer.get(activePlayer.name) || 0,
        yellow: yellowsByPlayer.get(activePlayer.name) || 0,
        red: redsByPlayer.get(activePlayer.name) || 0,
        injuredWeeks: injuryByPlayer.get(activePlayer.name),
        subbedOutMin,
        replacedBy,
        subbedInMin,
        replacedWho,
        isMotm: motm === activePlayer.name,
      } as PitchNodeMeta;
    })
    .filter((n): n is PitchNodeMeta => n !== null);

  const usedSubs = subEvents.map(([min, , , outName, inName]) => ({
    minute: min,
    outName,
    outPlayer: sidePlayersByName.get(outName) || allKnownPlayers.get(outName) || null,
    outRating: ratings[outName],
    inName,
    inPlayer: sidePlayersByName.get(inName) || allKnownPlayers.get(inName) || null,
    inRating: ratings[inName],
    inGoals: goalsByPlayer.get(inName) || 0,
    inAssists: assistsByPlayer.get(inName) || 0,
  }));

  const activeSet = new Set(sideRatedNames);
  const unusedBench = clubPlayers
    .filter((p) => !activeSet.has(p.name))
    .sort((a, b) => b.overall - a.overall);

  return { nodes, usedSubs, unusedBench };
}

export function TacticalPitch({
  formation,
  nodes,
  primaryColor = '#f59e0b',
  secondaryColor = '#0f172a',
  mode,
  onInspectPlayer,
  title,
  subtitle,
}: TacticalPitchProps) {
  const coords = getSlotCoordinates(formation);

  return (
    <div className="rounded-lg border border-white/10 bg-[#0D141F] p-3">
      {(title || subtitle) && (
        <div className="mb-2.5 flex items-center justify-between gap-2 px-1">
          <div>
            {title && <div className="font-display text-xs font-semibold text-slate-100">{title}</div>}
            {subtitle && <div className="text-[11px] text-slate-400">{subtitle}</div>}
          </div>
          <span className="font-mono text-xs font-semibold text-amber-400 tabular-nums">{formation}</span>
        </div>
      )}

      <div className="relative w-full aspect-[4/4.35] overflow-hidden rounded-md border border-emerald-500/20 bg-[#0F281E] select-none">
        {/* SVG Football Pitch Markings */}
        <svg
          viewBox="0 0 100 110"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full pointer-events-none"
          aria-hidden="true"
        >
          {/* Alternating subtle grass bands */}
          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
            <rect
              key={i}
              x={0}
              y={i * 11}
              width={100}
              height={11}
              fill={i % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.06)'}
            />
          ))}
          {/* Outer pitch perimeter */}
          <rect x="4" y="4" width="92" height="102" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="0.6" />
          {/* Halfway line & center circle */}
          <line x1="4" y1="55" x2="96" y2="55" stroke="rgba(255,255,255,0.2)" strokeWidth="0.5" />
          <circle cx="50" cy="55" r="10.5" fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="0.5" />
          <circle cx="50" cy="55" r="0.8" fill="rgba(255,255,255,0.3)" />
          {/* Top attacking penalty box */}
          <rect x="24" y="4" width="52" height="15" fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="0.5" />
          <rect x="37" y="4" width="26" height="5.5" fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="0.5" />
          <path d="M 41 19 A 10 10 0 0 0 59 19" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="0.5" />
          {/* Bottom defending penalty box */}
          <rect x="24" y="91" width="52" height="15" fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="0.5" />
          <rect x="37" y="100.5" width="26" height="5.5" fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="0.5" />
          <path d="M 41 91 A 10 10 0 0 1 59 91" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="0.5" />
        </svg>

        {/* Player Nodes */}
        {nodes.map((node, idx) => {
          const coord = coords[idx] || { x: 50, y: 50 };
          const avgOrRating = mode === 'match' ? node.rating : playerAvgRating(node.player);
          const ratingColor =
            (avgOrRating ?? 0) >= 8.0
              ? 'bg-emerald-500 text-[#07110C]'
              : (avgOrRating ?? 0) >= 7.0
              ? 'bg-amber-400 text-[#0B0F17]'
              : 'bg-slate-800 text-slate-200 border border-white/20';

          const isGk = node.slotPos === 'GK';

          return (
            <button
              key={`${node.player.name}_${idx}`}
              type="button"
              onClick={() => onInspectPlayer?.(node.player)}
              style={{ left: `${coord.x}%`, top: `${coord.y}%` }}
              className="group absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center focus:outline-none z-10"
              title={`${node.player.name} (${node.player.position}, OVR ${node.player.overall})`}
            >
              <div className="relative">
                {/* Jersey / Tactical Disk */}
                <div
                  className={`flex h-9 w-9 items-center justify-center rounded-full border-2 font-mono text-[10px] font-bold shadow-md transition-transform group-hover:scale-110 ${
                    node.isMotm ? 'ring-2 ring-amber-400 ring-offset-1 ring-offset-[#0F281E]' : ''
                  }`}
                  style={{
                    backgroundColor: isGk ? '#1E293B' : primaryColor,
                    borderColor: isGk ? '#94A3B8' : secondaryColor === primaryColor ? '#F8FAFC' : secondaryColor,
                    color: '#FFFFFF',
                    textShadow: '0 1px 2px rgba(0,0,0,0.85)',
                  }}
                >
                  {node.slotPos}
                </div>

                {/* Rating / OVR Badge */}
                {mode === 'match' && node.rating !== undefined ? (
                  <span
                    className={`absolute -bottom-1.5 -right-2 rounded px-1 py-0 font-mono text-[9px] font-bold leading-tight tabular-nums shadow ${ratingColor}`}
                  >
                    {node.rating.toFixed(1)}
                  </span>
                ) : (
                  <span className="absolute -bottom-1.5 -right-2 rounded bg-[#0B0F17] border border-white/20 px-1 py-0 font-mono text-[9px] font-bold leading-tight text-amber-400 tabular-nums shadow">
                    {node.player.overall}
                  </span>
                )}

                {/* Event Indicators (Goals, Assists, Cards, Subs) */}
                {(node.goals || 0) > 0 && (
                  <span
                    className="absolute -top-1.5 -left-2 rounded bg-amber-400 px-1 font-mono text-[9px] font-bold leading-tight text-[#0B0F17] shadow"
                    title={`${node.goals} Goal(s)`}
                  >
                    {node.goals! > 1 ? `${node.goals}G` : 'G'}
                  </span>
                )}
                {(node.assists || 0) > 0 && (
                  <span
                    className="absolute -top-1.5 -right-2 rounded bg-sky-400 px-1 font-mono text-[9px] font-bold leading-tight text-[#0B0F17] shadow"
                    title={`${node.assists} Assist(s)`}
                  >
                    {node.assists! > 1 ? `${node.assists}A` : 'A'}
                  </span>
                )}
                {(node.red || 0) > 0 ? (
                  <span
                    className="absolute top-5 -left-1.5 h-2.5 w-2 rounded-[1px] bg-red-500 border border-black/40 shadow"
                    title="Red Card"
                  />
                ) : (node.yellow || 0) > 0 ? (
                  <span
                    className="absolute top-5 -left-1.5 h-2.5 w-2 rounded-[1px] bg-amber-300 border border-black/40 shadow"
                    title="Yellow Card"
                  />
                ) : null}
              </div>

              {/* Player Name Plate */}
              <div className="mt-1.5 max-w-[78px] truncate rounded bg-[#0B0F17]/90 px-1.5 py-0.5 text-[10px] font-medium text-slate-100 group-hover:text-amber-400 shadow">
                {shortPlayerName(node.player.name)}
              </div>

              {/* Sub badge if swapped */}
              {node.subbedOutMin !== undefined && (
                <div className="mt-0.5 font-mono text-[9px] font-semibold text-red-300 bg-[#0B0F17]/80 px-1 rounded tabular-nums">
                  ↓ {node.subbedOutMin}&apos;
                </div>
              )}
              {node.subbedInMin !== undefined && (
                <div className="mt-0.5 font-mono text-[9px] font-semibold text-emerald-300 bg-[#0B0F17]/80 px-1 rounded tabular-nums">
                  ↑ {node.subbedInMin}&apos;
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function pickPlayerTarget(player: Player, club?: string, league?: string): InspectorTarget {
  return { kind: 'player', name: player.name, club, league, id: player.id };
}
