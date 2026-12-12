import { useMemo, useState } from 'react';
import { AlertTriangle, Award, Calendar, Crown, Flag, GitCompare, Globe, Shield, Trophy, Users } from 'lucide-react';
import { normalizeNationality } from '../../engine/constants';
import { getNationalTeamClubProxy } from '../../engine/international';
import {
  getConditionStatus,
  getPlayerCondition,
  getPlayerSharpness,
  getSharpnessStatus,
} from '../../utils/fitnessHelpers';
import type {
  InspectorTarget,
  MatchesDatabase,
  NationalTeamState,
  Player,
  StateFile,
  YearbookDigest,
} from '../../types/gcff';
import {
  getNationSquadView,
  resolveNationalTeamState,
  scanSeasonInternationalMatches,
} from '../../utils/nationHelpers';
import { formatWeekTag } from '../../utils/matchWeekHelpers';
import { NationFlag } from '../common/NationFlag';
import { TacticalProfilePanel } from './TacticalProfilePanel';
import { selectBestXiForClub, TacticalPitch } from './TacticalPitch';

interface NationDetailBodyProps {
  nationName: string;
  state: StateFile;
  matchesDb?: MatchesDatabase | null;
  digest?: YearbookDigest | null;
  onInspect: (t: InspectorTarget) => void;
  onCompareH2H?: (kind: 'club' | 'player' | 'nation', name: string) => void;
}

type NationTab = 'overview' | 'squad' | 'results' | 'history';

export function NationDetailBody({
  nationName,
  state,
  matchesDb,
  digest,
  onInspect,
  onCompareH2H,
}: NationDetailBodyProps) {
  const [tab, setTab] = useState<NationTab>('overview');
  const [pitchPhase, setPitchPhase] = useState<'in' | 'out'>('in');

  const nation: NationalTeamState | null = useMemo(
    () => resolveNationalTeamState(nationName, state),
    [nationName, state]
  );

  const squadView = useMemo(
    () => (nation ? getNationSquadView(nation.name, state) : null),
    [nation, state]
  );

  const proxyClub = useMemo(() => {
    if (!nation) return null;
    return getNationalTeamClubProxy(nation.name, state);
  }, [nation, state]);

  const seasonMatches = useMemo(() => {
    if (!nation || !matchesDb) return [];
    return scanSeasonInternationalMatches(matchesDb, nation.name, 'nation');
  }, [matchesDb, nation]);

  const teamStats = useMemo(() => {
    const called = squadView?.calledUp || [];
    const players = called.map((m) => m.player);
    const avgOvr = players.length
      ? Math.round((players.reduce((s, p) => s + p.overall, 0) / players.length) * 10) / 10
      : 0;
    const top11 = [...players].sort((a, b) => b.overall - a.overall).slice(0, 11);
    const top11Ovr = top11.length
      ? Math.round((top11.reduce((s, p) => s + p.overall, 0) / top11.length) * 10) / 10
      : 0;

    const avgFor = (pred: (pos: string) => boolean) => {
      const sub = players.filter((p) => pred(p.position));
      return sub.length
        ? Math.round((sub.reduce((s, p) => s + p.overall, 0) / sub.length) * 10) / 10
        : 0;
    };

    const domesticCount = called.filter((m) => m.isDomestic && !m.isReserve).length;
    const abroadCount = called.filter((m) => !m.isDomestic && !m.isReserve).length;
    const reserveCount = called.filter((m) => m.isReserve).length;

    return {
      avgOvr,
      top11Ovr,
      gkAvg: avgFor((pos) => pos === 'GK'),
      defAvg: avgFor((pos) => ['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(pos)),
      midAvg: avgFor((pos) => ['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(pos)),
      fwdAvg: avgFor((pos) => ['LW', 'RW', 'ST'].includes(pos)),
      domesticCount,
      abroadCount,
      reserveCount,
    };
  }, [squadView]);

  const nationIcons = useMemo(() => {
    if (!nation) return { caps: [], goals: [] };
    const entries: Array<{
      name: string;
      id?: string;
      caps: number;
      goals: number;
      assists: number;
      retired: boolean;
      club: string;
      league: string;
    }> = [];
    const seen = new Set<string>();

    const addPlayer = (
      p: Player,
      club: string,
      league: string,
      retired = false
    ) => {
      const k = p.id || p.name;
      if (seen.has(k)) return;
      const caps = p.internationalStats?.caps || 0;
      if (caps <= 0) return;
      seen.add(k);
      entries.push({
        name: p.name,
        id: p.id,
        caps,
        goals: p.internationalStats?.goals || 0,
        assists: p.internationalStats?.assists || 0,
        retired,
        club,
        league,
      });
    };

    for (const [lgCode, lgInfo] of Object.entries(state.players || {})) {
      for (const [cname, club] of Object.entries(lgInfo.clubs || {})) {
        for (const p of club.players || []) {
          if (normalizeNationality(p.nationality, lgCode, p.id || p.name) === nation.name) {
            addPlayer(p, cname, lgCode, false);
          }
        }
      }
    }
    for (const rp of state.retired_players || []) {
      const nat = normalizeNationality(rp.nationality, rp.league_at_retirement, rp.id || rp.name);
      if (nat !== nation.name) continue;
      const k = rp.id || rp.name;
      if (seen.has(k)) continue;
      const caps = rp.internationalStats?.caps || 0;
      if (caps <= 0) continue;
      seen.add(k);
      entries.push({
        name: rp.name,
        id: rp.id,
        caps,
        goals: rp.internationalStats?.goals || 0,
        assists: rp.internationalStats?.assists || 0,
        retired: true,
        club: rp.club_at_retirement,
        league: rp.league_at_retirement,
      });
    }

    return {
      caps: [...entries].sort((a, b) => b.caps - a.caps || b.goals - a.goals).slice(0, 6),
      goals: [...entries]
        .filter((e) => e.goals > 0)
        .sort((a, b) => b.goals - a.goals || b.caps - a.caps)
        .slice(0, 6),
    };
  }, [nation, state]);

  const nationHistory = useMemo(() => {
    if (!nation) return [];
    const items: Array<{ year: number; title: string; detail: string; isWinner: boolean }> = [];
    for (const h of [...(state.history || [])].reverse()) {
      if (h.world_cup_champion === nation.name) {
        items.push({
          year: h.year,
          title: 'World Cup Champion',
          detail: h.world_cup_runner_up ? `Defeated ${h.world_cup_runner_up} in the Final` : 'World Champions',
          isWinner: true,
        });
      } else if (h.world_cup_runner_up === nation.name) {
        items.push({
          year: h.year,
          title: 'World Cup Runner-Up',
          detail: `Finalists behind ${h.world_cup_champion || 'Champion'}`,
          isWinner: false,
        });
      }
      if (h.nations_league_champion === nation.name) {
        items.push({
          year: h.year,
          title: 'European Nations League Champion',
          detail: 'Final Four Trophy Winner',
          isWinner: true,
        });
      }
      if (h.allover_league_champion === nation.name) {
        items.push({
          year: h.year,
          title: 'Allover World League Champion',
          detail: 'Intercontinental Trophy Winner',
          isWinner: true,
        });
      }
    }
    return items;
  }, [nation, state.history]);

  if (!nation || !squadView) {
    return (
      <div className="rounded-lg border border-white/10 bg-[#121824] p-6 text-sm text-slate-400">
        National team &ldquo;{nationName}&rdquo; could not be resolved in this universe.
      </div>
    );
  }

  const activeFormation =
    pitchPhase === 'in'
      ? nation.in_possession_formation || '4-3-3'
      : nation.out_of_possession_formation || '4-4-2';
  const pitchPlayers = (proxyClub?.players?.length
    ? proxyClub.players
    : squadView.calledUp.map((m) => m.player)) as Player[];
  const bestXi = selectBestXiForClub(pitchPlayers, activeFormation);
  const domesticLgInfo = nation.domesticLeague ? state.players?.[nation.domesticLeague] : undefined;

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="rounded-lg border border-white/10 bg-[#121824] p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-white/20 shadow-inner"
              style={{
                background: `linear-gradient(135deg, ${nation.colors.primary}66 0%, ${nation.colors.secondary}66 100%)`,
              }}
            >
              <NationFlag nation={nation.name} size="lg" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-2xl font-bold text-slate-100">{nation.name}</h2>
                <span className="font-mono text-xs font-semibold text-amber-400">{nation.code}</span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span>{nation.confederation}</span>
                <span>·</span>
                <span className="font-mono text-amber-300 tabular-nums">
                  FIFA #{nation.world_rank} ({Math.round(nation.ranking_points)} pts)
                </span>
                <span>·</span>
                {nation.confederation === 'Europe' ? (
                  <span className="font-mono text-sky-300">
                    ENL League {nation.nations_league_division || 'B'}
                  </span>
                ) : (
                  <span className="font-mono text-emerald-300">
                    Allover World League
                  </span>
                )}
                <span>·</span>
                <span>{nation.playing_style}</span>
                {nation.domesticLeague && domesticLgInfo && (
                  <>
                    <span>·</span>
                    <button
                      type="button"
                      onClick={() =>
                        onInspect({ kind: 'league', code: nation.domesticLeague! })
                      }
                      className="text-emerald-400 hover:underline font-medium"
                    >
                      Domestic: {nation.domesticLeague} ({domesticLgInfo.name})
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onCompareH2H && (
              <button
                type="button"
                onClick={() => onCompareH2H('nation', nation.name)}
                className="inline-flex items-center gap-1.5 rounded-md border border-sky-400/35 bg-sky-400/10 px-3 py-1.5 text-xs font-medium text-sky-300 hover:bg-sky-400/20 whitespace-nowrap"
              >
                <GitCompare className="h-3.5 w-3.5" />
                Compare H2H
              </button>
            )}
          </div>
        </div>

        {/* Trophy & Strength Strip */}
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          <div className="rounded-md border border-white/10 bg-[#0B0F17]/75 px-3 py-2">
            <div className="text-[10px] uppercase tracking-wider text-slate-500">Top-11 OVR</div>
            <div className="mt-0.5 font-mono text-base font-bold text-amber-400 tabular-nums">
              {teamStats.top11Ovr}
            </div>
          </div>
          <div className="rounded-md border border-white/10 bg-[#0B0F17]/75 px-3 py-2">
            <div className="text-[10px] uppercase tracking-wider text-slate-500">25-Man Avg</div>
            <div className="mt-0.5 font-mono text-base font-bold text-slate-100 tabular-nums">
              {teamStats.avgOvr}
            </div>
          </div>
          <div className="rounded-md border border-white/10 bg-[#0B0F17]/75 px-3 py-2">
            <div className="text-[10px] uppercase tracking-wider text-slate-500">World Cups</div>
            <div className="mt-0.5 font-mono text-base font-bold text-amber-300 tabular-nums">
              {nation.trophies?.world_cup_titles || 0}
              {(nation.trophies?.world_cup_finals || 0) > 0 && (
                <span className="ml-1 text-[11px] font-normal text-slate-400">
                  ({nation.trophies.world_cup_finals}F)
                </span>
              )}
            </div>
          </div>
          <div className="rounded-md border border-white/10 bg-[#0B0F17]/75 px-3 py-2">
            <div className="text-[10px] uppercase tracking-wider text-slate-500">
              {nation.confederation === 'Europe' ? 'Nations League' : 'Allover League'}
            </div>
            <div className="mt-0.5 font-mono text-base font-bold text-sky-300 tabular-nums">
              {nation.confederation === 'Europe'
                ? nation.trophies?.nations_league_titles || 0
                : nation.trophies?.allover_league_titles || 0}
            </div>
          </div>
          <div className="rounded-md border border-white/10 bg-[#0B0F17]/75 px-3 py-2">
            <div className="text-[10px] uppercase tracking-wider text-slate-500">Morale</div>
            <div className="mt-0.5 font-mono text-base font-bold text-emerald-400 tabular-nums">
              {Math.round(nation.morale ?? 76)}%
            </div>
          </div>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#121824] p-1 w-fit">
        {(
          [
            ['overview', 'Overview'],
            ['squad', `Squad (${squadView.calledUp.length})`],
            ['results', `Fixtures (${seasonMatches.length})`],
            ['history', `Honors (${nationHistory.length})`],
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

      {/* TAB 1: OVERVIEW */}
      {tab === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Manager & Tactical Setup */}
            <div className="rounded-lg border border-white/10 bg-[#121824] p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                <Shield className="h-3.5 w-3.5 text-amber-400" />
                Technical Staff &amp; System
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <div className="text-slate-500">Head Coach</div>
                  <div className="mt-0.5 font-medium text-slate-100">
                    {nation.manager?.name || 'National Coach'}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Tactical Style</div>
                  <div className="mt-0.5 font-medium text-amber-300">{nation.playing_style}</div>
                </div>
                <div>
                  <div className="text-slate-500">In Possession</div>
                  <div className="mt-0.5 font-mono text-slate-200">
                    {nation.in_possession_formation}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Out of Possession</div>
                  <div className="mt-0.5 font-mono text-slate-200">
                    {nation.out_of_possession_formation}
                  </div>
                </div>
                {nation.manager?.tactical_dna && (
                  <div>
                    <div className="text-slate-500">Tactical DNA</div>
                    <div className="mt-0.5 font-mono text-[11px] text-emerald-300">
                      {nation.manager.tactical_dna.mentality_tendency} · {nation.manager.tactical_dna.preferred_formation}
                    </div>
                  </div>
                )}
                {nation.manager?.adaptability !== undefined && (
                  <div>
                    <div className="text-slate-500">Adaptability</div>
                    <div className="mt-0.5 font-mono text-amber-300 tabular-nums">
                      {nation.manager.adaptability} / 20
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Selection Pool & Domestic Breakdown */}
            <div className="rounded-lg border border-white/10 bg-[#121824] p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                <Users className="h-3.5 w-3.5 text-sky-400" />
                Squad Sourcing &amp; Domestic Bias
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded border border-white/10 bg-[#0B0F17]/75 py-2 px-2">
                  <div className="font-mono text-base font-bold text-emerald-400 tabular-nums">
                    {teamStats.domesticCount}
                  </div>
                  <div className="text-[10px] text-slate-400">Domestic League</div>
                </div>
                <div className="rounded border border-white/10 bg-[#0B0F17]/75 py-2 px-2">
                  <div className="font-mono text-base font-bold text-sky-400 tabular-nums">
                    {teamStats.abroadCount}
                  </div>
                  <div className="text-[10px] text-slate-400">Based Abroad</div>
                </div>
                <div className="rounded border border-white/10 bg-[#0B0F17]/75 py-2 px-2">
                  <div className="font-mono text-base font-bold text-slate-300 tabular-nums">
                    {teamStats.reserveCount}
                  </div>
                  <div className="text-[10px] text-slate-400">Domestic Reserves</div>
                </div>
              </div>
              <p className="text-[11px] text-slate-500">
                {nation.domesticLeague
                  ? `Players active in ${nation.domesticLeague} receive a +4 OVR domestic preference bonus during ${nation.name} squad selection.`
                  : `${nation.name} selects its 25-man squad globally by OVR and international depth across all club leagues.`}
              </p>
            </div>
          </div>

          <TacticalProfilePanel
            styleName={nation.playing_style}
            inFormation={nation.in_possession_formation}
            outFormation={nation.out_of_possession_formation}
            state={state}
            compact={true}
          />

          {/* Positional Line Ratings */}
          <div className="rounded-lg border border-white/10 bg-[#121824] p-4">
            <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
              <Globe className="h-3.5 w-3.5 text-amber-400" />
              Unit Average Ratings (Called-Up 25)
            </div>
            <div className="grid grid-cols-4 gap-3">
              {[
                { label: 'Goalkeepers', val: teamStats.gkAvg },
                { label: 'Defense', val: teamStats.defAvg },
                { label: 'Midfield', val: teamStats.midAvg },
                { label: 'Attack', val: teamStats.fwdAvg },
              ].map((u) => (
                <div key={u.label} className="rounded border border-white/10 bg-[#0B0F17]/75 p-3">
                  <div className="text-[11px] text-slate-400">{u.label}</div>
                  <div className="mt-0.5 font-mono text-lg font-bold text-slate-100 tabular-nums">
                    {u.val || '—'}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* All-Time Nation Icons */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-lg border border-white/10 bg-[#121824] p-4">
              <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                <Flag className="h-3.5 w-3.5 text-sky-400" />
                Most Capped Players
              </div>
              {nationIcons.caps.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No senior international caps logged yet for {nation.name}.
                </p>
              ) : (
                <div className="divide-y divide-white/5">
                  {nationIcons.caps.map((e, idx) => (
                    <button
                      key={e.name}
                      type="button"
                      onClick={() =>
                        onInspect({
                          kind: 'player',
                          name: e.name,
                          club: e.club,
                          league: e.league,
                          retired: e.retired,
                          id: e.id,
                        })
                      }
                      className="flex w-full items-center justify-between py-2 text-xs hover:bg-white/[0.03] px-1 rounded"
                    >
                      <span className="truncate text-slate-200">
                        <span className="font-mono text-slate-500 mr-2">{idx + 1}.</span>
                        {e.name}
                        {e.retired && <span className="ml-1.5 text-[10px] text-slate-500">(Ret)</span>}
                      </span>
                      <span className="font-mono text-sky-400 tabular-nums shrink-0">
                        {e.caps} caps · {e.goals}G
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-lg border border-white/10 bg-[#121824] p-4">
              <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                <Award className="h-3.5 w-3.5 text-amber-400" />
                All-Time Top Scorers
              </div>
              {nationIcons.goals.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No international goals scored yet for {nation.name}.
                </p>
              ) : (
                <div className="divide-y divide-white/5">
                  {nationIcons.goals.map((e, idx) => (
                    <button
                      key={e.name}
                      type="button"
                      onClick={() =>
                        onInspect({
                          kind: 'player',
                          name: e.name,
                          club: e.club,
                          league: e.league,
                          retired: e.retired,
                          id: e.id,
                        })
                      }
                      className="flex w-full items-center justify-between py-2 text-xs hover:bg-white/[0.03] px-1 rounded"
                    >
                      <span className="truncate text-slate-200">
                        <span className="font-mono text-slate-500 mr-2">{idx + 1}.</span>
                        {e.name}
                        {e.retired && <span className="ml-1.5 text-[10px] text-slate-500">(Ret)</span>}
                      </span>
                      <span className="font-mono text-amber-400 tabular-nums shrink-0">
                        {e.goals}G · {e.caps} caps
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SQUAD & TACTICAL XI */}
      {tab === 'squad' && (
        <div className="space-y-5">
          {/* Pitch preview */}
          {bestXi.starters.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Projected Best XI ({activeFormation})
                </span>
                <div className="flex items-center gap-1 rounded-md border border-white/10 bg-[#121824] p-0.5">
                  <button
                    type="button"
                    onClick={() => setPitchPhase('in')}
                    className={`rounded px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${
                      pitchPhase === 'in'
                        ? 'bg-amber-400 text-[#0B0F17] font-semibold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    In Poss ({nation.in_possession_formation || '4-3-3'})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPitchPhase('out')}
                    className={`rounded px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${
                      pitchPhase === 'out'
                        ? 'bg-amber-400 text-[#0B0F17] font-semibold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Out Poss ({nation.out_of_possession_formation || '4-4-2'})
                  </button>
                </div>
              </div>
              <TacticalPitch
                formation={activeFormation}
                nodes={bestXi.starters.map((p) => ({ player: p, slotPos: p.position }))}
                primaryColor={nation.colors.primary}
                secondaryColor={nation.colors.secondary}
                mode="club"
                title={`${nation.name} · ${nation.playing_style}`}
                subtitle={`${nation.confederation} · FIFA #${nation.world_rank}`}
                onInspectPlayer={(p) => {
                  const found = squadView.calledUp.find(
                    (m) => m.player.id === p.id || m.player.name === p.name
                  );
                  onInspect({
                    kind: 'player',
                    name: p.name,
                    club: found?.club,
                    league: found?.league,
                    id: p.id,
                  });
                }}
              />
              <TacticalProfilePanel
                styleName={nation.playing_style}
                inFormation={nation.in_possession_formation}
                outFormation={nation.out_of_possession_formation}
                state={state}
                compact={true}
              />
            </div>
          )}

          {/* 25-Man Squad Table */}
          <div className="rounded-lg border border-white/10 bg-[#121824] overflow-hidden">
            <div className="border-b border-white/10 px-4 py-3 flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-slate-100">
                Current National Squad ({squadView.calledUp.length})
              </h3>
              <span className="text-[11px] text-slate-400 font-mono">
                Domestic {teamStats.domesticCount} · Abroad {teamStats.abroadCount}
                {teamStats.reserveCount > 0 ? ` · Reserve ${teamStats.reserveCount}` : ''}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-left text-[11px] uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 px-3">Pos</th>
                    <th className="py-2.5 px-3">Player</th>
                    <th className="py-2.5 px-3">Club</th>
                    <th className="py-2.5 px-3">Origin</th>
                    <th className="py-2.5 px-3 text-right">Age</th>
                    <th className="py-2.5 px-3 text-right">OVR</th>
                    <th className="py-2.5 px-3">Fit / Shp</th>
                    <th className="py-2.5 px-3 text-right">Caps</th>
                    <th className="py-2.5 px-3 text-right">G / A</th>
                    <th className="py-2.5 px-3 text-right">Avg R</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {squadView.calledUp.map((row) => {
                    const clubExists = Boolean(state.players?.[row.league]?.clubs?.[row.club]);
                    const condStatus = getConditionStatus(getPlayerCondition(row.player));
                    const sharpStatus = getSharpnessStatus(getPlayerSharpness(row.player));
                    return (
                      <tr key={row.player.id || row.player.name} className="hover:bg-white/[0.03]">
                        <td className="py-2 px-3 font-mono text-slate-400">{row.player.position}</td>
                        <td className="py-2 px-3">
                          <button
                            type="button"
                            onClick={() =>
                              onInspect({
                                kind: 'player',
                                name: row.player.name,
                                club: row.isReserve ? undefined : row.club,
                                league: row.isReserve ? undefined : row.league,
                                id: row.player.id,
                              })
                            }
                            className="font-medium text-slate-100 hover:text-amber-400 text-left"
                          >
                            {row.player.name}
                          </button>
                        </td>
                        <td className="py-2 px-3">
                          {clubExists ? (
                            <button
                              type="button"
                              onClick={() =>
                                onInspect({ kind: 'club', name: row.club, league: row.league })
                              }
                              className="text-slate-300 hover:text-amber-400 text-left"
                            >
                              {row.club}
                            </button>
                          ) : (
                            <span className="text-slate-500">{row.club}</span>
                          )}
                          {state.players?.[row.league] && (
                            <button
                              type="button"
                              onClick={() => onInspect({ kind: 'league', code: row.league })}
                              className="ml-1.5 font-mono text-[10px] text-slate-500 hover:text-sky-400"
                            >
                              ({row.league})
                            </button>
                          )}
                        </td>
                        <td className="py-2 px-3 text-[11px]">
                          {row.isReserve ? (
                            <span className="text-slate-400">Reserve</span>
                          ) : row.isDomestic ? (
                            <span className="text-emerald-400 font-medium">Domestic (+4)</span>
                          ) : (
                            <span className="text-sky-400">Abroad</span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-slate-300 tabular-nums">
                          {row.player.age}
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-semibold text-amber-400 tabular-nums">
                          {row.player.overall}
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap" title={`${condStatus.label} (${condStatus.value}%) · ${sharpStatus.label} (${sharpStatus.value}%)`}>
                          <div className="flex items-center gap-1.5">
                            <div className="h-1.5 w-8 overflow-hidden rounded-full bg-white/10">
                              <div className={`h-full ${condStatus.barClass}`} style={{ width: `${condStatus.value}%` }} />
                            </div>
                            <span className={`font-mono text-[11px] font-semibold tabular-nums ${condStatus.textClass}`}>
                              {condStatus.value}%
                            </span>
                            <span className={`font-mono text-[10px] tabular-nums ${sharpStatus.textClass}`}>
                              /{sharpStatus.value}%
                            </span>
                            {condStatus.value < 70 && (
                              <AlertTriangle
                                className={`h-3 w-3 shrink-0 ${
                                  condStatus.value < 50 ? 'text-rose-400' : 'text-orange-400'
                                }`}
                              />
                            )}
                          </div>
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-slate-200 tabular-nums">
                          {row.caps}
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-slate-300 tabular-nums">
                          {row.goals}/{row.assists}
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-slate-300 tabular-nums">
                          {row.avgRating > 0 ? row.avgRating.toFixed(2) : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Eligible Waiting List */}
          {squadView.eligiblePool.length > 0 && (
            <div className="rounded-lg border border-white/10 bg-[#121824] p-4">
              <div className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                Additional Eligible Pool ({squadView.eligiblePool.length})
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {squadView.eligiblePool.slice(0, 16).map((row) => (
                  <button
                    key={row.player.id || row.player.name}
                    type="button"
                    onClick={() =>
                      onInspect({
                        kind: 'player',
                        name: row.player.name,
                        club: row.isReserve ? undefined : row.club,
                        league: row.isReserve ? undefined : row.league,
                        id: row.player.id,
                      })
                    }
                    className="flex items-center justify-between rounded border border-white/5 bg-[#0B0F17]/60 px-3 py-2 text-xs hover:border-amber-400/40"
                  >
                    <div className="truncate text-left">
                      <span className="font-mono text-slate-500 mr-2">{row.player.position}</span>
                      <span className="font-medium text-slate-200">{row.player.name}</span>
                      <span className="ml-1.5 text-[11px] text-slate-500">
                        · {row.club} ({row.league})
                      </span>
                    </div>
                    <span className="font-mono text-amber-400 tabular-nums shrink-0 ml-2">
                      {row.player.overall}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Retired From International Duty */}
          {(squadView.internationalRetireesActive.length > 0 ||
            squadView.internationalRetireesRetired.length > 0) && (
            <div className="rounded-lg border border-white/10 bg-[#121824] p-4 space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Retired From {nation.name} Duty (
                {squadView.internationalRetireesActive.length +
                  squadView.internationalRetireesRetired.length}
                )
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {squadView.internationalRetireesActive.slice(0, 10).map((row) => (
                  <button
                    key={row.player.id || row.player.name}
                    type="button"
                    onClick={() =>
                      onInspect({
                        kind: 'player',
                        name: row.player.name,
                        club: row.club,
                        league: row.league,
                        id: row.player.id,
                      })
                    }
                    className="flex items-center justify-between rounded border border-white/5 bg-[#0B0F17]/60 px-3 py-2 text-xs hover:border-amber-400/40"
                  >
                    <div className="truncate text-left">
                      <span className="text-slate-200 font-medium">{row.player.name}</span>
                      <span className="ml-1.5 text-[11px] text-emerald-400">
                        Active at {row.club}
                      </span>
                    </div>
                    <span className="font-mono text-slate-400 tabular-nums shrink-0 ml-2">
                      {row.caps} caps · {row.goals}G
                    </span>
                  </button>
                ))}
                {squadView.internationalRetireesRetired.slice(0, 10).map((rp) => (
                  <button
                    key={rp.id || rp.name}
                    type="button"
                    onClick={() =>
                      onInspect({ kind: 'player', name: rp.name, retired: true, id: rp.id })
                    }
                    className="flex items-center justify-between rounded border border-white/5 bg-[#0B0F17]/60 px-3 py-2 text-xs hover:border-amber-400/40"
                  >
                    <div className="truncate text-left">
                      <span className="text-slate-300 font-medium">{rp.name}</span>
                      <span className="ml-1.5 text-[11px] text-slate-500">
                        Ret. {rp.retired_year}
                      </span>
                    </div>
                    <span className="font-mono text-slate-400 tabular-nums shrink-0 ml-2">
                      {rp.internationalStats?.caps || 0} caps · {rp.internationalStats?.goals || 0}G
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: SEASON FIXTURES */}
      {tab === 'results' && (
        <div className="rounded-lg border border-white/10 bg-[#121824] p-4">
          <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            <Calendar className="h-3.5 w-3.5 text-amber-400" />
            Season {state.meta.year} International Fixtures ({seasonMatches.length})
          </div>
          {seasonMatches.length === 0 ? (
            <p className="text-xs text-slate-500">
              No international fixtures recorded in Season {state.meta.year} Match DB for {nation.name}.
            </p>
          ) : (
            <div className="divide-y divide-white/5">
              {seasonMatches.map((row, idx) => {
                const m = row.match;
                const won =
                  m.winner === nation.name ||
                  (m.h === nation.name && m.hg > m.ag) ||
                  (m.a === nation.name && m.ag > m.hg);
                const drew = m.hg === m.ag && !m.winner;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() =>
                      onInspect({
                        kind: 'match',
                        match: m,
                        title: `${row.compLabel} · ${row.stage}`,
                        subtitle: `${row.year}`,
                      })
                    }
                    className="flex w-full items-center justify-between py-2.5 px-2 text-xs hover:bg-white/[0.04] rounded"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`font-mono font-bold w-4 shrink-0 ${
                          won ? 'text-emerald-400' : drew ? 'text-amber-300' : 'text-red-400'
                        }`}
                      >
                        {won ? 'W' : drew ? 'D' : 'L'}
                      </span>
                      <div className="truncate text-left flex items-center gap-2">
                        <span className="rounded border border-sky-400/30 bg-sky-400/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-sky-300 shrink-0 tabular-nums">
                          {formatWeekTag(m, { competition: row.compLabel, stage: row.stage })}
                        </span>
                        <span className="text-slate-400 shrink-0">
                          {row.compLabel} · {row.stage}
                        </span>
                        <span className="inline-flex items-center gap-1.5 font-medium text-slate-100 truncate">
                          <NationFlag nation={m.h} size="xs" />
                          <span>{m.h}</span>
                          <span className="text-slate-500">vs</span>
                          <NationFlag nation={m.a} size="xs" />
                          <span>{m.a}</span>
                        </span>
                      </div>
                    </div>
                    <span className="font-mono font-bold text-amber-400 tabular-nums shrink-0 ml-3">
                      {m.sc}
                      {m.pens ? ` (${m.pens.H}-${m.pens.A}p)` : m.et ? ' (ET)' : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: TROPHY HISTORY */}
      {tab === 'history' && (
        <div className="rounded-lg border border-white/10 bg-[#121824] p-4">
          <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            <Trophy className="h-3.5 w-3.5 text-amber-400" />
            International Honors &amp; Finals
          </div>
          {nationHistory.length === 0 ? (
            <p className="text-xs text-slate-500">
              {nation.name} has not yet reached an international final in saved history.
              {digest?.worldCupSummary?.champion === nation.name && ' Won this season World Cup!'}
            </p>
          ) : (
            <div className="divide-y divide-white/5">
              {nationHistory.map((item, idx) => (
                <div key={idx} className="flex items-center justify-between py-2.5 text-xs">
                  <div className="flex items-center gap-2.5">
                    {item.isWinner ? (
                      <Crown className="h-4 w-4 text-amber-400 shrink-0" />
                    ) : (
                      <Award className="h-4 w-4 text-slate-400 shrink-0" />
                    )}
                    <div>
                      <div className={item.isWinner ? 'font-semibold text-amber-300' : 'text-slate-200'}>
                        {item.title}
                      </div>
                      <div className="text-[11px] text-slate-500">{item.detail}</div>
                    </div>
                  </div>
                  <span className="font-mono text-slate-400 tabular-nums">{item.year}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
