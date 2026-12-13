import { useMemo, useState } from 'react';
import { ArrowLeftRight, Play, Sparkles } from 'lucide-react';
import { getNationalTeamClubProxy } from '../../engine/international';
import { getMatchRivalryInfo } from '../../engine/leadership';
import { enhanceIconicGoalFolklore, formatFolkloreText } from '../../utils/aiFolklore';
import {
  formatWeekTag,
  getLeagueMwWeekMap,
  resolveMatchCalendarWeek,
} from '../../utils/matchWeekHelpers';
import {
  isNationalTeamName,
  resolveNationalTeamState,
} from '../../utils/nationHelpers';
import { unpackShotTypeEntry } from '../../utils/shotTypeHelpers';
import type { Club, GoalType, IconicGoalRecord, InspectorTarget, MatchResult, Player, StateFile } from '../../types/gcff';
import { NationFlag } from '../common/NationFlag';
import { StudioIcon } from '../common/StudioIcon';
import { MatchHighlightsModal } from './MatchHighlightsModal';
import {
  buildMatchPitchState,
  selectBestXiForClub,
  shortPlayerName,
  TacticalPitch,
} from './TacticalPitch';

interface MatchDetailBodyProps {
  match: MatchResult;
  subtitle?: string;
  state: StateFile;
  onInspect: (t: InspectorTarget) => void;
  onUpdateState?: (newState: StateFile) => void;
}

type MatchTab = 'pitch' | 'stats' | 'ratings';
type EventFilter = 'ALL' | 'G' | 'S' | 'T' | 'C';

export function MatchDetailBody({ match, subtitle, state, onInspect, onUpdateState }: MatchDetailBodyProps) {
  const [tab, setTab] = useState<MatchTab>('pitch');
  const [activeSide, setActiveSide] = useState<'H' | 'A'>('H');
  const [showAfterSubs, setShowAfterSubs] = useState<boolean>(true);
  const [formationPhase, setFormationPhase] = useState<'in' | 'out'>('in');
  const [eventFilter, setEventFilter] = useState<EventFilter>('ALL');
  const [showHighlights, setShowHighlights] = useState<boolean>(false);
  const [enhancingGoalId, setEnhancingGoalId] = useState<string | null>(null);
  const [enhanceError, setEnhanceError] = useState<string | null>(null);
  const [localFolkloreOverrides, setLocalFolkloreOverrides] = useState<Record<string, string>>({});

  const {
    homeClub,
    awayClub,
    homeLeague,
    awayLeague,
    homeIsNation,
    awayIsNation,
    allPlayersMap,
  } = useMemo(() => {
    let hClub: Club | null = null;
    let aClub: Club | null = null;
    let hLg = '';
    let aLg = '';
    const map = new Map<string, Player>();

    for (const [lgCode, lgInfo] of Object.entries(state.players || {})) {
      for (const [cname, c] of Object.entries(lgInfo.clubs || {})) {
        if (cname === match.h) {
          hClub = c;
          hLg = lgCode;
        }
        if (cname === match.a) {
          aClub = c;
          aLg = lgCode;
        }
        for (const p of c.players || []) {
          map.set(p.name, p);
        }
      }
    }

    for (const nat of Object.values(state.nations || {})) {
      for (const rp of nat.reserve_players || []) {
        if (!map.has(rp.name)) map.set(rp.name, rp);
      }
    }

    for (const rp of state.retired_players || []) {
      if (!map.has(rp.name)) {
        map.set(rp.name, {
          id: rp.id,
          name: rp.name,
          nationality: rp.nationality || 'England',
          position: rp.position,
          squad_role: 'Retired',
          overall: rp.overall_at_retirement,
          potential: rp.overall_at_retirement,
          age: rp.age_at_retirement,
          height_cm: 180,
          preferred_foot: 'Right',
          attributes: {} as Player['attributes'],
          traits: [],
          contract_years_remaining: 0,
          market_value: 0,
          career_stats: rp.career_stats,
          season_stats: {} as Player['season_stats'],
          internationalStats: rp.internationalStats,
        });
      }
    }

    const hIsNat = !hClub && isNationalTeamName(match.h, state);
    const aIsNat = !aClub && isNationalTeamName(match.a, state);

    if (hIsNat) {
      hClub = getNationalTeamClubProxy(match.h, state);
      if (!hClub) {
        const nat = resolveNationalTeamState(match.h, state);
        if (nat) {
          hClub = {
            id: nat.id,
            reputation: 4.2,
            playing_style: nat.playing_style,
            in_possession_formation: nat.in_possession_formation,
            out_of_possession_formation: nat.out_of_possession_formation,
            stadium: { name: `${nat.name} National Arena`, capacity: 60000 },
            manager: nat.manager,
            academy_rating: 3,
            colors: nat.colors,
            trophies: { league_titles: 0, champions_cup_titles: 0, champions_cup_finals: 0, cwc_titles: 0 },
            players: [],
          };
        }
      }
    }
    if (aIsNat) {
      aClub = getNationalTeamClubProxy(match.a, state);
      if (!aClub) {
        const nat = resolveNationalTeamState(match.a, state);
        if (nat) {
          aClub = {
            id: nat.id,
            reputation: 4.2,
            playing_style: nat.playing_style,
            in_possession_formation: nat.in_possession_formation,
            out_of_possession_formation: nat.out_of_possession_formation,
            stadium: { name: `${nat.name} National Arena`, capacity: 60000 },
            manager: nat.manager,
            academy_rating: 3,
            colors: nat.colors,
            trophies: { league_titles: 0, champions_cup_titles: 0, champions_cup_finals: 0, cwc_titles: 0 },
            players: [],
          };
        }
      }
    }

    return {
      homeClub: hClub,
      awayClub: aClub,
      homeLeague: hLg,
      awayLeague: aLg,
      homeIsNation: hIsNat,
      awayIsNation: aIsNat,
      allPlayersMap: map,
    };
  }, [state, match.h, match.a]);

  const hasTelemetry = match.pos[0] + match.pos[1] > 0 || match.shots[0] + match.shots[1] > 0;
  const hasRatings = Object.keys(match.ratings || {}).length > 0;

  const sideClub = activeSide === 'H' ? homeClub : awayClub;
  const sideLeague = activeSide === 'H' ? homeLeague : awayLeague;
  const sideIsNation = activeSide === 'H' ? homeIsNation : awayIsNation;
  const sideName = activeSide === 'H' ? match.h : match.a;
  const tacticalEventsForSide = useMemo(
    () =>
      (match.ev || []).filter(
        (e): e is [number, 'T', 'H' | 'A', string, string | null, string?] =>
          e[1] === 'T' && e[2] === activeSide
      ),
    [match.ev, activeSide]
  );

  const dynamicFinalFormation = useMemo(() => {
    for (let i = tacticalEventsForSide.length - 1; i >= 0; i--) {
      if (tacticalEventsForSide[i][5]) return tacticalEventsForSide[i][5]!;
    }
    return null;
  }, [tacticalEventsForSide]);

  const formation =
    formationPhase === 'in'
      ? (showAfterSubs && dynamicFinalFormation ? dynamicFinalFormation : sideClub?.in_possession_formation || '4-3-3')
      : sideClub?.out_of_possession_formation || '4-4-2';

  const pitchData = useMemo(() => {
    const clubPlayers = sideClub?.players || [];
    if (hasRatings) {
      return buildMatchPitchState(
        activeSide,
        clubPlayers,
        allPlayersMap,
        formation,
        match.ratings || {},
        match.ev || [],
        match.motm,
        showAfterSubs
      );
    }
    // Fallback if summary record lacks match ratings: show club's Best XI in formation
    const best = selectBestXiForClub(clubPlayers, formation);
    return {
      nodes: best.starters.map((p, idx) => ({
        player: p,
        slotPos: p.position || (idx === 0 ? 'GK' : 'CM'),
      })),
      usedSubs: [],
      unusedBench: best.bench,
    };
  }, [sideClub, hasRatings, activeSide, allPlayersMap, formation, match.ratings, match.ev, match.motm, showAfterSubs]);

  const homeAndAwayRatings = useMemo(() => {
    const hNames = new Set((homeClub?.players || []).map((p) => p.name));
    const aNames = new Set((awayClub?.players || []).map((p) => p.name));
    const subIn = new Map<string, { side: 'H' | 'A'; min: number }>();
    const subOut = new Map<string, { side: 'H' | 'A'; min: number }>();
    const goals = new Map<string, number>();
    const assists = new Map<string, number>();
    const yellows = new Map<string, number>();
    const reds = new Map<string, number>();

    for (const ev of match.ev || []) {
      if (ev[1] === 'S') {
        subOut.set(ev[3], { side: ev[2], min: ev[0] });
        subIn.set(ev[4], { side: ev[2], min: ev[0] });
      } else if (ev[1] === 'G') {
        goals.set(ev[3], (goals.get(ev[3]) || 0) + 1);
        if (ev[4]) assists.set(ev[4], (assists.get(ev[4]) || 0) + 1);
      } else if (ev[1] === 'Y') {
        yellows.set(ev[3], (yellows.get(ev[3]) || 0) + 1);
      } else if (ev[1] === 'R') {
        reds.set(ev[3], (reds.get(ev[3]) || 0) + 1);
      }
    }

    const homeRows: Array<{ name: string; rating: number; pos: string; roleTag: string; g: number; a: number; y: number; r: number }> = [];
    const awayRows: Array<{ name: string; rating: number; pos: string; roleTag: string; g: number; a: number; y: number; r: number }> = [];

    for (const [pname, rating] of Object.entries(match.ratings || {})) {
      const pObj = allPlayersMap.get(pname);
      const pos = pObj?.position || '—';
      const inEv = subIn.get(pname);
      const outEv = subOut.get(pname);
      const roleTag = inEv ? `↑ ${inEv.min}'` : outEv ? `↓ ${outEv.min}'` : 'XI';
      const row = {
        name: pname,
        rating,
        pos,
        roleTag,
        g: goals.get(pname) || 0,
        a: assists.get(pname) || 0,
        y: yellows.get(pname) || 0,
        r: reds.get(pname) || 0,
      };
      const isH = inEv?.side === 'H' || outEv?.side === 'H' || (hNames.has(pname) && !aNames.has(pname));
      const isA = inEv?.side === 'A' || outEv?.side === 'A' || (aNames.has(pname) && !hNames.has(pname));
      if (isH) homeRows.push(row);
      else if (isA) awayRows.push(row);
      else homeRows.push(row);
    }

    homeRows.sort((a, b) => b.rating - a.rating);
    awayRows.sort((a, b) => b.rating - a.rating);
    return { homeRows, awayRows };
  }, [match.ratings, match.ev, homeClub, awayClub, allPlayersMap]);

  const filteredEvents = useMemo(() => {
    const evs = match.ev || [];
    if (eventFilter === 'ALL') return evs;
    if (eventFilter === 'G') return evs.filter((e) => e[1] === 'G');
    if (eventFilter === 'S') return evs.filter((e) => e[1] === 'S');
    if (eventFilter === 'T') return evs.filter((e) => e[1] === 'T');
    return evs.filter((e) => e[1] === 'Y' || e[1] === 'R' || e[1] === 'I');
  }, [match.ev, eventFilter]);

  const shotAndGoalTypesSummary = useMemo(() => {
    const hGoalsMap: Record<string, number> = { ...(match.goalTypes?.H || {}) };
    const aGoalsMap: Record<string, number> = { ...(match.goalTypes?.A || {}) };
    if (Object.keys(hGoalsMap).length === 0 && Object.keys(aGoalsMap).length === 0) {
      for (const ev of match.ev || []) {
        if (ev[1] === 'G') {
          const gt = ev[5] || 'Open Play';
          if (ev[2] === 'H') hGoalsMap[gt] = (hGoalsMap[gt] || 0) + 1;
          else aGoalsMap[gt] = (aGoalsMap[gt] || 0) + 1;
        }
      }
    }

    const hasShotTypes = Boolean(match.shotTypes && (Object.keys(match.shotTypes.H || {}).length > 0 || Object.keys(match.shotTypes.A || {}).length > 0));
    const keysSet = new Set<string>([
      ...Object.keys(hGoalsMap),
      ...Object.keys(aGoalsMap),
      ...Object.keys(match.shotTypes?.H || {}),
      ...Object.keys(match.shotTypes?.A || {}),
    ]);
    const rows = Array.from(keysSet).map((k) => {
      const hGoal = hGoalsMap[k] || 0;
      const aGoal = aGoalsMap[k] || 0;
      const hShotInfo = unpackShotTypeEntry(match.shotTypes?.H?.[k as GoalType]);
      const aShotInfo = unpackShotTypeEntry(match.shotTypes?.A?.[k as GoalType]);
      const hShots = hasShotTypes ? Math.max(hGoal, hShotInfo.shots) : 0;
      const aShots = hasShotTypes ? Math.max(aGoal, aShotInfo.shots) : 0;
      return {
        type: k,
        h: hGoal,
        a: aGoal,
        hShots,
        aShots,
        hSot: hasShotTypes ? Math.min(hShots, Math.max(hGoal, hShotInfo.onTarget)) : 0,
        aSot: hasShotTypes ? Math.min(aShots, Math.max(aGoal, aShotInfo.onTarget)) : 0,
      };
    });
    rows.sort((r1, r2) => {
      if (hasShotTypes) {
        return r2.hShots + r2.aShots - (r1.hShots + r1.aShots) || r2.h + r2.a - (r1.h + r1.a);
      }
      return r2.h + r2.a - (r1.h + r1.a);
    });
    return { hasShotTypes, rows };
  }, [match.goalTypes, match.shotTypes, match.ev]);

  const rivalryMeta = useMemo(() => {
    if (homeIsNation || awayIsNation) return null;
    if (match.isDerby) {
      return {
        isDerby: true,
        label: match.rivalryLabel || 'Fierce Derby',
        intensity: match.rivalryIntensity ?? 80,
        isHistoric: false,
      };
    }
    const resolved = getMatchRivalryInfo(match.h, match.a, homeClub ?? undefined, awayClub ?? undefined);
    return resolved.isDerby ? resolved : null;
  }, [match.isDerby, match.rivalryLabel, match.rivalryIntensity, match.h, match.a, homeClub, awayClub, homeIsNation, awayIsNation]);

  const calWeek = useMemo(
    () =>
      resolveMatchCalendarWeek(match, {
        competition: match.competition || subtitle,
        leagueMwWeekMap: getLeagueMwWeekMap(state.live_season),
      }),
    [match, subtitle, state.live_season]
  );

  const matchIconicGoals = useMemo<IconicGoalRecord[]>(() => {
    const byKey = new Map<string, IconicGoalRecord>();
    const putGoal = (g: IconicGoalRecord, prefer = false) => {
      const key = g.id || `${g.season}_${g.week}_${g.scorerName}_${g.minute}`;
      const existing = byKey.get(key);
      if (!existing || prefer || (g.aiFolklore && !existing.aiFolklore)) {
        byKey.set(key, g);
      }
    };
    for (const g of match.iconicGoals || []) {
      putGoal(g);
    }
    for (const g of state.iconic_goals || []) {
      const sameTeams = g.homeTeam === match.h && g.awayTeam === match.a && g.scoreline === match.sc;
      const sameWeek = !calWeek || g.week === calWeek;
      if (sameTeams && sameWeek) {
        putGoal(g, true);
      }
    }
    return Array.from(byKey.values()).map((g) => {
      const override = localFolkloreOverrides[g.id];
      return override ? { ...g, aiFolklore: override } : g;
    });
  }, [match.iconicGoals, match.h, match.a, match.sc, state.iconic_goals, calWeek, localFolkloreOverrides]);

  const handleEnhanceGoal = async (goal: IconicGoalRecord) => {
    setEnhanceError(null);
    setEnhancingGoalId(goal.id);
    try {
      const res = await enhanceIconicGoalFolklore(goal);
      const formatted = formatFolkloreText(res);
      setLocalFolkloreOverrides((prev) => ({ ...prev, [goal.id]: formatted }));

      if (onUpdateState) {
        const nextState = structuredClone(state) as StateFile;
        const applyList = (arr?: IconicGoalRecord[]) => {
          if (!arr) return;
          for (const item of arr) {
            if (
              item.id === goal.id ||
              (item.scorerName === goal.scorerName &&
                item.season === goal.season &&
                item.week === goal.week &&
                item.minute === goal.minute)
            ) {
              item.aiFolklore = formatted;
            }
          }
        };
        applyList(nextState.iconic_goals);
        applyList(nextState.live_season?.iconicGoals);
        for (const lg of Object.values(nextState.players || {})) {
          for (const cl of Object.values(lg.clubs || {})) {
            for (const p of cl.players || []) {
              applyList(p.iconic_goals);
            }
          }
        }
        onUpdateState(nextState);
      }
    } catch (err) {
      setEnhanceError(err instanceof Error ? err.message : 'Failed to enhance goal folklore.');
    } finally {
      setEnhancingGoalId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Match Scoreboard Banner */}
      <div className="rounded-lg border border-white/10 bg-[#121824] p-5">
        {match.isFriendly && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-sky-400/20 pb-2 text-xs">
            <span className="font-semibold text-amber-300">
              {match.isKeyFriendly ? '★ Key Pre-Season Friendly' : 'Pre-Season Friendly'}
              {match.friendlyLabel ? ` · ${match.friendlyLabel}` : ''}
            </span>
            <span className="font-mono text-[11px] text-slate-400">
              Sharpness Only · Excluded from Golden Boot &amp; Ballon d&apos;Or
            </span>
          </div>
        )}
        {rivalryMeta && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-amber-400/20 pb-2 text-xs">
            <span className="font-semibold text-amber-400">
              {rivalryMeta.label || 'Fierce Derby'}
            </span>
            <span className="font-mono text-[11px] text-slate-300 tabular-nums">
              Intensity {rivalryMeta.intensity}/100 · High-Tempo Derby Atmosphere
            </span>
          </div>
        )}
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() =>
              onInspect(
                homeIsNation
                  ? { kind: 'nation', name: match.h }
                  : { kind: 'club', name: match.h, league: homeLeague }
              )
            }
            className="flex flex-1 items-center justify-end gap-2.5 text-right group"
          >
            <span className="inline-flex items-center gap-2 font-display text-lg font-bold text-slate-100 group-hover:text-amber-400">
              {homeIsNation && <NationFlag nation={match.h} size="md" />}
              <span>{match.h}</span>
            </span>
            {homeClub?.colors && (
              <span
                className="h-5 w-5 shrink-0 rounded border border-white/20"
                style={{
                  background: `linear-gradient(135deg, ${homeClub.colors.primary} 50%, ${homeClub.colors.secondary} 50%)`,
                }}
              />
            )}
          </button>

          <div className="rounded-md border border-white/15 bg-[#0B0F17] px-4 py-2 font-mono text-2xl font-bold text-amber-400 tabular-nums shrink-0">
            {match.sc}
          </div>

          <button
            type="button"
            onClick={() =>
              onInspect(
                awayIsNation
                  ? { kind: 'nation', name: match.a }
                  : { kind: 'club', name: match.a, league: awayLeague }
              )
            }
            className="flex flex-1 items-center justify-start gap-2.5 text-left group"
          >
            {awayClub?.colors && (
              <span
                className="h-5 w-5 shrink-0 rounded border border-white/20"
                style={{
                  background: `linear-gradient(135deg, ${awayClub.colors.primary} 50%, ${awayClub.colors.secondary} 50%)`,
                }}
              />
            )}
            <span className="inline-flex items-center gap-2 font-display text-lg font-bold text-slate-100 group-hover:text-amber-400">
              {awayIsNation && <NationFlag nation={match.a} size="md" />}
              <span>{match.a}</span>
            </span>
          </button>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-center gap-3 text-xs text-slate-400">
          {calWeek && (
            <span className="rounded border border-sky-400/35 bg-sky-400/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-sky-300 tabular-nums">
              {formatWeekTag(calWeek)}
            </span>
          )}
          {match.pens && (
            <span className="font-mono text-amber-300 tabular-nums">
              Penalties: {match.pens.H}–{match.pens.A} (Winner: {match.winner})
            </span>
          )}
          {match.motm && (
            <button
              type="button"
              onClick={() => onInspect({ kind: 'player', name: match.motm! })}
              className="text-amber-400 hover:underline"
            >
              MOTM: {match.motm}
            </button>
          )}
          {subtitle && !subtitle.startsWith('MOTM:') && <span>{subtitle}</span>}
          {hasTelemetry && (
            <span className="font-mono text-slate-400 tabular-nums">
              xG {match.xg[0].toFixed(2)} – {match.xg[1].toFixed(2)}
            </span>
          )}
          {(match.homeCaptain || match.awayCaptain) && (
            <span className="text-slate-400">
              Captains:{' '}
              {match.homeCaptain && (
                <button
                  type="button"
                  onClick={() =>
                    onInspect({
                      kind: 'player',
                      name: match.homeCaptain!,
                      club: homeIsNation ? undefined : match.h,
                      league: homeLeague || undefined,
                    })
                  }
                  className="text-slate-200 hover:text-amber-400 hover:underline"
                >
                  {match.homeCaptain} (H)
                </button>
              )}
              {match.homeCaptain && match.awayCaptain ? ' · ' : ''}
              {match.awayCaptain && (
                <button
                  type="button"
                  onClick={() =>
                    onInspect({
                      kind: 'player',
                      name: match.awayCaptain!,
                      club: awayIsNation ? undefined : match.a,
                      league: awayLeague || undefined,
                    })
                  }
                  className="text-slate-200 hover:text-amber-400 hover:underline"
                >
                  {match.awayCaptain} (A)
                </button>
              )}
            </span>
          )}
        </div>
      </div>

      {/* Iconic Goal Documentation */}
      {matchIconicGoals.length > 0 && (
        <div className="space-y-3">
          {enhanceError && (
            <div className="rounded-md border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-300">
              {enhanceError}
            </div>
          )}
          {matchIconicGoals.map((goal) => (
            <div
              key={goal.id}
              className="rounded-lg border border-amber-400/35 bg-gradient-to-br from-amber-500/[0.08] via-[#121824] to-[#121824] p-4 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded border border-amber-400/45 bg-amber-400/15 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-amber-300">
                    Iconic Goal Documentation
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-sky-300">
                    {formatWeekTag(goal.week)} · {goal.minute}&apos; · {goal.goalType}
                  </span>
                  <span className="rounded border border-emerald-400/35 bg-emerald-400/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-300 tabular-nums">
                    Puskás {goal.puskasScore.toFixed(1)}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={enhancingGoalId === goal.id}
                  onClick={() => handleEnhanceGoal(goal)}
                  className="inline-flex items-center gap-1.5 rounded border border-amber-400/40 bg-amber-400/10 px-2.5 py-1 text-[11px] font-semibold text-amber-300 hover:bg-amber-400/20 disabled:opacity-50"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>
                    {enhancingGoalId === goal.id
                      ? 'Enhancing Chronicle...'
                      : goal.aiFolklore
                      ? 'Regenerate AI Folklore'
                      : 'Enhance Folklore (AI)'}
                  </span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
                <button
                  type="button"
                  onClick={() =>
                    onInspect({
                      kind: 'player',
                      name: goal.scorerName,
                      id: goal.scorerId,
                      club: goal.isNationMatch ? undefined : goal.scorerClub,
                    })
                  }
                  className="font-semibold text-amber-300 hover:underline"
                >
                  {goal.scorerName} ({goal.scorerPos}, {goal.scorerOvr} OVR)
                </button>
                <span className="text-slate-500">·</span>
                <span>{goal.scorerClub}</span>
                {goal.defendersBeatenCount > 0 && (
                  <>
                    <span className="text-slate-500">·</span>
                    <span className="font-mono text-[11px] text-slate-200">
                      Beat {goal.defendersBeatenCount} defender{goal.defendersBeatenCount === 1 ? '' : 's'}
                      {goal.defendersBeatenNames.length > 0
                        ? `: ${goal.defendersBeatenNames.join(', ')}`
                        : ''}
                    </span>
                  </>
                )}
              </div>

              {goal.bestDefenderBeaten && (
                <div className="rounded border border-white/10 bg-[#0B0F17]/75 px-3 py-1.5 text-[11px] text-slate-300">
                  Best Defender Beaten:{' '}
                  <button
                    type="button"
                    onClick={() => onInspect({ kind: 'player', name: goal.bestDefenderBeaten!.name })}
                    className="font-semibold text-sky-300 hover:underline"
                  >
                    {goal.bestDefenderBeaten.name}
                  </button>{' '}
                  <span className="font-mono text-slate-400">
                    ({goal.bestDefenderBeaten.pos}, {goal.bestDefenderBeaten.ovr} OVR
                    {goal.bestDefenderBeaten.club ? ` · ${goal.bestDefenderBeaten.club}` : ''})
                  </span>
                </div>
              )}

              <p className="text-xs leading-relaxed text-slate-200">{goal.narrative}</p>

              {goal.aiFolklore && (
                <div className="rounded-md border border-amber-400/25 bg-[#0B0F17]/90 px-3.5 py-2.5 text-xs leading-relaxed text-amber-100">
                  <div className="mb-1 flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-amber-400">
                    <Sparkles className="h-3 w-3" />
                    <span>Archival AI Chronicle</span>
                  </div>
                  {goal.aiFolklore}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Sub-page Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
        <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#121824] p-1">
          {(
            [
              ['pitch', 'Pitch & Lineups'],
              ['stats', 'Stats & Timeline'],
              ['ratings', 'Player Ratings'],
            ] as const
          ).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                tab === k ? 'bg-amber-400 text-[#0B0F17] font-semibold' : 'text-slate-300 hover:text-white'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tab === 'pitch' && (
            <button
              type="button"
              onClick={() => setActiveSide((s) => (s === 'H' ? 'A' : 'H'))}
              className="inline-flex items-center gap-1.5 rounded-md border border-amber-400/40 bg-amber-400/10 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-400/20 whitespace-nowrap shrink-0"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              Switch to {activeSide === 'H' ? match.a : match.h}
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowHighlights(true)}
            className="inline-flex items-center gap-1.5 rounded-md bg-amber-400 px-3.5 py-1.5 text-xs font-semibold text-[#0B0F17] hover:bg-amber-300 transition-colors whitespace-nowrap shrink-0"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            Watch Highlights
          </button>
        </div>
      </div>

      {/* SUB-PAGE 1: PITCH & LINEUPS (FM 2D VIEW) */}
      {tab === 'pitch' && (
        <div className="space-y-4">
          {/* Side Selector + XI Mode + Shape Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 rounded-md border border-white/10 bg-[#121824] p-1">
              <button
                type="button"
                onClick={() => setActiveSide('H')}
                className={`rounded px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  activeSide === 'H' ? 'bg-white/15 text-amber-400 font-semibold' : 'text-slate-400 hover:text-white'
                }`}
              >
                Home · {match.h}
              </button>
              <button
                type="button"
                onClick={() => setActiveSide('A')}
                className={`rounded px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  activeSide === 'A' ? 'bg-white/15 text-amber-400 font-semibold' : 'text-slate-400 hover:text-white'
                }`}
              >
                Away · {match.a}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {hasRatings && (
                <div className="flex items-center gap-1 rounded-md border border-white/10 bg-[#121824] p-1">
                  <button
                    type="button"
                    onClick={() => setShowAfterSubs(false)}
                    className={`rounded px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${
                      !showAfterSubs ? 'bg-amber-400 text-[#0B0F17] font-semibold' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Starting XI
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAfterSubs(true)}
                    className={`rounded px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${
                      showAfterSubs ? 'bg-amber-400 text-[#0B0F17] font-semibold' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    After Subs ({pitchData.usedSubs.length})
                  </button>
                </div>
              )}

              <div className="flex items-center gap-1 rounded-md border border-white/10 bg-[#121824] p-1">
                <button
                  type="button"
                  onClick={() => setFormationPhase('in')}
                  className={`rounded px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${
                    formationPhase === 'in' ? 'bg-white/15 text-slate-100 font-semibold' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  In Poss ({showAfterSubs && dynamicFinalFormation ? dynamicFinalFormation : sideClub?.in_possession_formation || '4-3-3'})
                </button>
                <button
                  type="button"
                  onClick={() => setFormationPhase('out')}
                  className={`rounded px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${
                    formationPhase === 'out' ? 'bg-white/15 text-slate-100 font-semibold' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Out Poss ({sideClub?.out_of_possession_formation || '4-4-2'})
                </button>
              </div>
            </div>
          </div>

          {!hasRatings && (
            <div className="rounded-md border border-white/10 bg-[#121824] px-3.5 py-2.5 text-xs text-slate-400">
              This knockout summary record omitted match ratings and substitution events; displaying each club&apos;s expected tactical Best XI.
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-start">
            {/* 2D Football Manager Pitch (7 cols) */}
            <div className="lg:col-span-7">
              <TacticalPitch
                formation={formation}
                nodes={pitchData.nodes}
                primaryColor={sideClub?.colors?.primary || (activeSide === 'H' ? '#d97706' : '#0284c7')}
                secondaryColor={sideClub?.colors?.secondary || '#0f172a'}
                mode={hasRatings ? 'match' : 'club'}
                title={`${sideName} · ${sideClub?.playing_style || 'Balanced'}`}
                subtitle={`${showAfterSubs && hasRatings ? 'Full-Time XI (Subs Applied)' : 'Starting XI'} · ${
                  formationPhase === 'in' ? 'In Possession' : 'Out of Possession'
                }`}
                onInspectPlayer={(p) =>
                  onInspect({
                    kind: 'player',
                    name: p.name,
                    club: sideIsNation ? undefined : sideName,
                    league: sideIsNation ? undefined : sideLeague,
                    id: p.id,
                  })
                }
              />
              <div className="mt-2 flex flex-wrap items-center gap-3 px-1 text-[11px] text-slate-400">
                <span>Click any player node to open dossier</span>
                <span>·</span>
                <span className="text-amber-400 font-mono">G = Goal</span>
                <span className="text-sky-400 font-mono">A = Assist</span>
                <span className="text-emerald-300 font-mono">↑ = Sub ON</span>
                <span className="text-red-300 font-mono">↓ = Sub OFF</span>
              </div>
            </div>

            {/* Substitutions & Bench Sidebar (5 cols) */}
            <div className="lg:col-span-5 space-y-4">
              {/* Substitutions Used */}
              <div className="rounded-lg border border-white/10 bg-[#121824] p-4">
                <div className="flex items-center justify-between border-b border-white/10 pb-2">
                  <h3 className="font-display text-sm font-semibold text-slate-100">
                    Substitutions ({pitchData.usedSubs.length})
                  </h3>
                  <span className="text-[11px] text-slate-400">{sideName}</span>
                </div>
                {pitchData.usedSubs.length === 0 ? (
                  <p className="mt-3 text-xs text-slate-500">
                    {hasRatings ? 'No substitutions made by this side.' : 'Substitution log unavailable for summary records.'}
                  </p>
                ) : (
                  <div className="mt-2.5 space-y-2.5">
                    {pitchData.usedSubs.map((sub, i) => (
                      <div
                        key={i}
                        className="rounded-md border border-white/10 bg-[#0B0F17]/75 p-2.5 text-xs"
                      >
                        <div className="flex items-center justify-between font-mono text-[11px] text-slate-400 tabular-nums">
                          <span>Minute {sub.minute}&apos;</span>
                          {(sub.inGoals > 0 || sub.inAssists > 0) && (
                            <span className="text-amber-400 font-semibold">
                              Impact: {sub.inGoals > 0 ? `${sub.inGoals}G ` : ''}
                              {sub.inAssists > 0 ? `${sub.inAssists}A` : ''}
                            </span>
                          )}
                        </div>
                        <div className="mt-1.5 flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onInspect({ kind: 'player', name: sub.inName, club: sideName })}
                            className="truncate font-medium text-emerald-300 hover:underline text-left"
                          >
                            ↑ {shortPlayerName(sub.inName)} ({sub.inPlayer?.position || '—'})
                          </button>
                          <span className="font-mono text-[11px] font-bold text-emerald-400 tabular-nums shrink-0">
                            {sub.inRating !== undefined ? sub.inRating.toFixed(2) : '—'}
                          </span>
                        </div>
                        <div className="mt-1 flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onInspect({ kind: 'player', name: sub.outName, club: sideName })}
                            className="truncate text-red-300/90 hover:underline text-left"
                          >
                            ↓ {shortPlayerName(sub.outName)} ({sub.outPlayer?.position || '—'})
                          </button>
                          <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                            {sub.outRating !== undefined ? sub.outRating.toFixed(2) : '—'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Tactical Shifts Summary */}
              {tacticalEventsForSide.length > 0 && (
                <div className="rounded-lg border border-emerald-400/20 bg-[#121824] p-4">
                  <div className="flex items-center justify-between border-b border-white/10 pb-2">
                    <h3 className="font-display text-sm font-semibold text-emerald-300">
                      Tactical Shifts ({tacticalEventsForSide.length})
                    </h3>
                    {sideClub?.manager?.adaptability !== undefined && (
                      <span className="font-mono text-[10px] text-slate-400">
                        Adaptability {sideClub.manager.adaptability}/20
                      </span>
                    )}
                  </div>
                  <div className="mt-2.5 space-y-2">
                    {tacticalEventsForSide.map((te, i) => (
                      <div key={i} className="rounded-md border border-white/10 bg-[#0B0F17]/75 px-2.5 py-2 text-xs">
                        <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                          <span className="text-emerald-300 font-semibold">{te[0]}&apos; · {te[3]}</span>
                          {te[5] && (
                            <span className="rounded bg-emerald-400/15 px-1.5 py-0.5 text-[10px] text-emerald-300">
                              {te[5]}
                            </span>
                          )}
                        </div>
                        {te[4] && <div className="mt-0.5 text-[11px] text-slate-400">{te[4]}</div>}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Unused Bench */}
              <div className="rounded-lg border border-white/10 bg-[#121824] p-4">
                <h3 className="font-display text-sm font-semibold text-slate-100 border-b border-white/10 pb-2">
                  Bench / Reserves ({pitchData.unusedBench.length})
                </h3>
                {pitchData.unusedBench.length === 0 ? (
                  <p className="mt-3 text-xs text-slate-500">No unused squad members listed.</p>
                ) : (
                  <div className="mt-2 divide-y divide-white/5">
                    {pitchData.unusedBench.map((p) => (
                      <button
                        key={p.id || p.name}
                        type="button"
                        onClick={() =>
                          onInspect({ kind: 'player', name: p.name, club: sideName, league: sideLeague, id: p.id })
                        }
                        className="flex w-full items-center justify-between py-2 px-1 text-xs hover:bg-white/[0.04] rounded"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-8 font-mono text-[11px] text-slate-400 text-left shrink-0">
                            {p.position}
                          </span>
                          <span className="truncate text-slate-200">{p.name}</span>
                        </div>
                        <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums shrink-0">
                          {(p.season_stats?.injured_weeks || 0) > 0 && (
                            <span className="text-red-400">INJ {p.season_stats.injured_weeks}w</span>
                          )}
                          <span className="font-semibold text-amber-400">{p.overall}</span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUB-PAGE 2: STATS & TIMELINE */}
      {tab === 'stats' && (
        <div className="space-y-5">
          {hasTelemetry ? (
            <div className="space-y-3.5 rounded-lg border border-white/10 bg-[#121824] p-5 text-xs">
              {[
                { label: 'Possession %', h: match.pos[0], a: match.pos[1], fmt: (v: number) => `${v}%` },
                { label: 'Total Shots', h: match.shots[0], a: match.shots[1], fmt: (v: number) => String(v) },
                { label: 'Shots on Target', h: match.sot[0], a: match.sot[1], fmt: (v: number) => String(v) },
                {
                  label: 'Expected Goals (xG)',
                  h: match.xg[0],
                  a: match.xg[1],
                  fmt: (v: number) => v.toFixed(2),
                },
                ...(match.bigChances
                  ? [{ label: 'Big Chances', h: match.bigChances[0], a: match.bigChances[1], fmt: (v: number) => String(v) }]
                  : []),
                ...(match.corners
                  ? [{ label: 'Corners', h: match.corners[0], a: match.corners[1], fmt: (v: number) => String(v) }]
                  : []),
                ...(match.fouls
                  ? [{ label: 'Fouls Committed', h: match.fouls[0], a: match.fouls[1], fmt: (v: number) => String(v) }]
                  : []),
                ...(match.offsides
                  ? [{ label: 'Offsides', h: match.offsides[0], a: match.offsides[1], fmt: (v: number) => String(v) }]
                  : []),
                {
                  label: 'xG per Shot',
                  h: match.shots[0] > 0 ? match.xg[0] / match.shots[0] : 0,
                  a: match.shots[1] > 0 ? match.xg[1] / match.shots[1] : 0,
                  fmt: (v: number) => v.toFixed(2),
                },
              ].map((row) => {
                const total = Math.max(0.01, row.h + row.a);
                const hPct = Math.round((row.h / total) * 100);
                return (
                  <div key={row.label}>
                    <div className="flex items-center justify-between font-mono tabular-nums mb-1">
                      <span className="w-16 text-left font-bold text-slate-100">{row.fmt(row.h)}</span>
                      <span className="font-sans text-slate-400">{row.label}</span>
                      <span className="w-16 text-right font-bold text-slate-100">{row.fmt(row.a)}</span>
                    </div>
                    <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full bg-amber-400 transition-[width]"
                        style={{ width: `${hPct}%` }}
                      />
                      <div
                        className="h-full bg-sky-400 transition-[width]"
                        style={{ width: `${100 - hPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
              <div className="flex items-center justify-between pt-1 text-[11px] text-slate-400">
                <span className="text-amber-400">{match.h}</span>
                <span className="text-sky-400">{match.a}</span>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-white/10 bg-[#121824] px-4 py-3 text-xs text-slate-400">
              Summary match record — detailed shot telemetry and minute-by-minute events were omitted in this knockout bracket entry.
            </div>
          )}

          {/* Shots & Goal Types Breakdown */}
          {shotAndGoalTypesSummary.rows.length > 0 && (
            <div className="rounded-lg border border-white/10 bg-[#121824] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2 mb-3">
                <h3 className="font-display text-xs font-semibold text-slate-100">
                  {shotAndGoalTypesSummary.hasShotTypes
                    ? 'Shots & Goals Breakdown (Goals / Attempts)'
                    : 'Goal Types Breakdown'}
                </h3>
                <div className="flex items-center gap-3 text-[11px] font-mono">
                  <span className="text-amber-400">{match.h}</span>
                  <span className="text-sky-400">{match.a}</span>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                {shotAndGoalTypesSummary.rows.map((gt) => (
                  <div
                    key={gt.type}
                    className="flex items-center justify-between rounded border border-white/10 bg-[#0B0F17]/75 px-2.5 py-1.5 text-xs"
                    title={
                      shotAndGoalTypesSummary.hasShotTypes
                        ? `${gt.type}: ${match.h} ${gt.h}G/${gt.hShots}Att (${gt.hSot} SoT) · ${match.a} ${gt.a}G/${gt.aShots}Att (${gt.aSot} SoT)`
                        : undefined
                    }
                  >
                    <span className="text-slate-300 truncate">{gt.type}</span>
                    {shotAndGoalTypesSummary.hasShotTypes ? (
                      <span className="font-mono text-[11px] font-bold tabular-nums shrink-0 ml-2">
                        <span className="text-amber-400">
                          {gt.h}/{gt.hShots}
                        </span>
                        <span className="text-slate-600 mx-1">·</span>
                        <span className="text-sky-400">
                          {gt.a}/{gt.aShots}
                        </span>
                      </span>
                    ) : (
                      <span className="font-mono text-[11px] font-bold tabular-nums shrink-0 ml-2">
                        <span className="text-amber-400">{gt.h}</span>
                        <span className="text-slate-600 mx-0.5">-</span>
                        <span className="text-sky-400">{gt.a}</span>
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 0'-90' Match Event Ribbon */}
          {match.ev.length > 0 && (
            <div className="rounded-lg border border-white/10 bg-[#121824] p-4">
              <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono mb-2">
                <span>0&apos;</span>
                <span>HT (45&apos;)</span>
                <span>FT (90&apos;)</span>
              </div>
              <div className="relative h-8 rounded bg-[#0B0F17] border border-white/10">
                <div className="absolute left-1/2 top-0 bottom-0 w-px bg-white/15" />
                {match.ev.map((ev, i) => {
                  const [min, type, side, p1] = ev;
                  const gType = type === 'G' ? ev[5] : undefined;
                  const pct = Math.min(97, Math.max(3, (min / 90) * 100));
                  const topClass = side === 'H' ? 'top-1' : 'bottom-1';
                    const dotColor =
                    type === 'G'
                      ? 'bg-amber-400 text-[#0B0F17]'
                      : type === 'R'
                      ? 'bg-red-500 text-white'
                      : type === 'S'
                      ? 'bg-sky-400 text-[#0B0F17]'
                      : type === 'T'
                      ? 'bg-emerald-400 text-[#0B0F17]'
                      : type === 'I'
                      ? 'bg-rose-400 text-[#0B0F17]'
                      : 'bg-amber-200 text-[#0B0F17]';
                  return (
                    <span
                      key={i}
                      style={{ left: `${pct}%` }}
                      title={`${min}' ${type}: ${p1}${gType ? ` (${gType})` : ''}`}
                      className={`absolute -translate-x-1/2 ${topClass} flex h-3 w-3 items-center justify-center rounded-full font-mono text-[8px] font-bold ${dotColor}`}
                    >
                      {type}
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          {/* Chronological Feed */}
          <section>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-sm font-semibold text-slate-100">Match Events</h3>
              <div className="flex items-center gap-1 rounded border border-white/10 bg-[#121824] p-0.5 text-[11px]">
                {(
                  [
                    ['ALL', 'All'],
                    ['G', 'Goals'],
                    ['S', 'Subs'],
                    ['T', 'Tactics'],
                    ['C', 'Cards / Inj'],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setEventFilter(k)}
                    className={`rounded px-2.5 py-1 font-medium whitespace-nowrap ${
                      eventFilter === k ? 'bg-amber-400 text-[#0B0F17] font-semibold' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            {filteredEvents.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">
                {hasTelemetry ? 'No events matching this filter.' : 'No timeline events stored for this summary record.'}
              </p>
            ) : (
              <div className="mt-2 divide-y divide-white/5 rounded-md border border-white/10 bg-[#121824] px-3">
                {filteredEvents.map((ev, idx) => {
                  const [min, type, side, p1, p2] = ev;
                  const teamName = side === 'H' ? match.h : match.a;
                  return (
                    <div key={idx} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-8 font-mono text-slate-400 tabular-nums shrink-0">{min}&apos;</span>
                        {type === 'G' && (
                          <span className="text-amber-400 font-semibold truncate">
                            GOAL:{' '}
                            <button
                              type="button"
                              onClick={() => onInspect({ kind: 'player', name: p1 })}
                              className="hover:underline"
                            >
                              {p1}
                            </button>
                            {ev[5] && (
                              <span className="ml-1.5 rounded border border-amber-400/35 bg-amber-400/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-amber-300">
                                {ev[5]}
                              </span>
                            )}
                            {p2 && (
                              <span className="font-normal text-slate-300">
                                {' '}
                                (assist:{' '}
                                <button
                                  type="button"
                                  onClick={() => onInspect({ kind: 'player', name: p2 })}
                                  className="hover:underline text-sky-300"
                                >
                                  {p2}
                                </button>
                                )
                              </span>
                            )}
                          </span>
                        )}
                        {type === 'Y' && (
                          <span className="text-amber-300 truncate">
                            Yellow Card:{' '}
                            <button
                              type="button"
                              onClick={() => onInspect({ kind: 'player', name: p1 })}
                              className="hover:underline"
                            >
                              {p1}
                            </button>
                          </span>
                        )}
                        {type === 'R' && (
                          <span className="text-red-400 font-semibold truncate">
                            Red Card:{' '}
                            <button
                              type="button"
                              onClick={() => onInspect({ kind: 'player', name: p1 })}
                              className="hover:underline"
                            >
                              {p1}
                            </button>
                          </span>
                        )}
                        {type === 'S' && (
                          <span className="text-sky-400 truncate">
                            Sub:{' '}
                            <button
                              type="button"
                              onClick={() => onInspect({ kind: 'player', name: p2 })}
                              className="font-medium text-emerald-300 hover:underline"
                            >
                              {p2}
                            </button>{' '}
                            replaces{' '}
                            <button
                              type="button"
                              onClick={() => onInspect({ kind: 'player', name: p1 })}
                              className="text-slate-300 hover:underline"
                            >
                              {p1}
                            </button>
                          </span>
                        )}
                        {type === 'I' && (
                          <span className="text-red-400 truncate">
                            {ev[5] ? (
                              <span className="font-semibold text-red-300">Career-Ending Injury: </span>
                            ) : (
                              'Injury: '
                            )}
                            <button
                              type="button"
                              onClick={() => onInspect({ kind: 'player', name: p1 })}
                              className="hover:underline"
                            >
                              {p1}
                            </button>{' '}
                            {ev[5]
                              ? `(${ev[6] ? `${ev[6]} · ` : ''}career over)`
                              : `(${p2} wks)`}
                          </span>
                        )}
                        {type === 'T' && (
                          <span className="text-emerald-300 truncate">
                            Tactical Shift: <span className="font-semibold">{p1}</span>
                            {ev[5] && (
                              <span className="ml-1.5 rounded border border-emerald-400/35 bg-emerald-400/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-emerald-300">
                                {ev[5]}
                              </span>
                            )}
                            {p2 && <span className="font-normal text-slate-400"> · {p2}</span>}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-500 shrink-0">{teamName}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* SUB-PAGE 3: PLAYER RATINGS (SIDE BY SIDE) */}
      {tab === 'ratings' && (
        <div>
          {!hasRatings ? (
            <p className="text-xs text-slate-500">No player match ratings stored for this match record.</p>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {[
                { label: match.h, rows: homeAndAwayRatings.homeRows, clubName: match.h },
                { label: match.a, rows: homeAndAwayRatings.awayRows, clubName: match.a },
              ].map((side) => (
                <div key={side.label} className="rounded-lg border border-white/10 bg-[#121824] overflow-hidden">
                  <div className="border-b border-white/10 px-3.5 py-2.5 font-display text-sm font-semibold text-slate-100">
                    {side.label}
                  </div>
                  <div className="divide-y divide-white/5">
                    {side.rows.map((r) => (
                      <button
                        key={r.name}
                        type="button"
                        onClick={() => onInspect({ kind: 'player', name: r.name, club: side.clubName })}
                        className="flex w-full items-center justify-between px-3.5 py-2 text-xs hover:bg-white/[0.04]"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-7 font-mono text-[11px] text-slate-400 text-left shrink-0">{r.pos}</span>
                          <span
                            className={`inline-flex items-center gap-1 truncate ${
                              r.name === match.motm ? 'font-semibold text-amber-400' : 'text-slate-200'
                            }`}
                          >
                            <span className="truncate">{r.name}</span>
                            {r.name === match.motm && <StudioIcon name="star" size="xs" alt="Man of the Match" />}
                          </span>
                          <span className="font-mono text-[10px] text-slate-500 shrink-0">{r.roleTag}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                          {r.g > 0 && <span className="text-[11px] text-amber-400">{r.g}G</span>}
                          {r.a > 0 && <span className="text-[11px] text-sky-400">{r.a}A</span>}
                          {r.r > 0 && <span className="text-[11px] text-red-400">R</span>}
                          <span
                            className={`font-bold ${
                              r.rating >= 8.0
                                ? 'text-emerald-400'
                                : r.rating >= 7.0
                                ? 'text-amber-300'
                                : 'text-slate-300'
                            }`}
                          >
                            {r.rating.toFixed(2)}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {showHighlights && (
        <MatchHighlightsModal
          match={match}
          title={`${match.h} vs ${match.a}${subtitle ? ` · ${subtitle}` : ''}`}
          state={state}
          onClose={() => setShowHighlights(false)}
        />
      )}
    </div>
  );
}
