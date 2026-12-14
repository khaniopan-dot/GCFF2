import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Flame, Pin, Sparkles, Target, Trophy } from 'lucide-react';
import { posSuffix } from '../engine/generator';
import { DOMESTIC_CUP_CONFIGS, getLeagueTier } from '../engine/constants';
import { NationFlag } from './common/NationFlag';
import { StudioIcon } from './common/StudioIcon';
import {
  enhanceHistoricalHattrickFolklore,
  enhanceIconicGoalFolklore,
  formatFolkloreText,
} from '../utils/aiFolklore';
import {
  computeAllTimeInternationalLeaders,
  computeDynastyEras,
  computeWorldNationRankings,
  getWorldCupPastWinners,
} from '../utils/worldAnalytics';
import {
  computeMilestoneWatch,
  computeRivalryAlmanac,
  type MilestoneCategory,
} from '../utils/universeObservatory';
import { formatWeekTag, getLeagueMwWeekMap } from '../utils/matchWeekHelpers';
import type {
  CareerLeaderEntry,
  HistoricalHattrickRecord,
  IconicGoalRecord,
  InspectorTarget,
  MatchesDatabase,
  StateFile,
  YearbookDigest,
} from '../types/gcff';

export type RecordsTab =
  | 'leaders'
  | 'milestones'
  | 'rivalries'
  | 'international'
  | 'records'
  | 'trophies'
  | 'dynasties'
  | 'trajectories'
  | 'chronicle'
  | 'folklore'
  | 'world_health';

interface RecordsViewProps {
  state: StateFile;
  matchesDb?: MatchesDatabase | null;
  digest: YearbookDigest;
  initialTab?: RecordsTab;
  shortlist?: string[];
  onToggleShortlist?: (playerIdOrName: string) => void;
  onCompareClubH2H?: (clubA: string, clubB: string) => void;
  onInspect: (target: InspectorTarget) => void;
  onUpdateState?: (newState: StateFile) => void;
}
type LeaderMetric = 'goals' | 'apps' | 'assists' | 'motm' | 'clean_sheets' | 'xg' | 'ballon_dor';
type IntlLeaderMetric = 'mostCaps' | 'topScorers' | 'topAssists' | 'mostCleanSheets' | 'youngestDebutants' | 'mostTrophies';

const METRIC_LABELS: Array<{ key: LeaderMetric; label: string; statField: keyof CareerLeaderEntry['career']; isFloat?: boolean }> = [
  { key: 'goals', label: 'Career Goals', statField: 'goals' },
  { key: 'apps', label: 'Career Appearances', statField: 'apps' },
  { key: 'assists', label: 'Career Assists', statField: 'assists' },
  { key: 'motm', label: 'Career MOTM', statField: 'motm' },
  { key: 'clean_sheets', label: 'Clean Sheets', statField: 'clean_sheets' },
  { key: 'xg', label: 'Career xG', statField: 'xg', isFloat: true },
  { key: 'ballon_dor', label: "Ballon d'Or Wins", statField: 'ballon_dor_wins' },
];

export function RecordsView({
  state,
  matchesDb = null,
  digest,
  initialTab,
  shortlist = [],
  onToggleShortlist,
  onCompareClubH2H,
  onInspect,
  onUpdateState,
}: RecordsViewProps) {
  const [tab, setTab] = useState<RecordsTab>(initialTab || 'leaders');
  const [leaderMetric, setLeaderMetric] = useState<LeaderMetric>('goals');
  const [leaderTierFilter, setLeaderTierFilter] = useState<'all' | 1 | 2>('all');
  const [chronicleTier, setChronicleTier] = useState<1 | 2 | 'all'>(1);
  const [intlMetric, setIntlMetric] = useState<IntlLeaderMetric>('mostCaps');
  const [folkloreFilter, setFolkloreFilter] = useState<'all' | 'goals' | 'hattricks'>('all');
  const [folkloreSearch, setFolkloreSearch] = useState('');
  const [enhancingMomentId, setEnhancingMomentId] = useState<string | null>(null);
  const [folkloreError, setFolkloreError] = useState<string | null>(null);
  const [milestoneCatFilter, setMilestoneCatFilter] = useState<'ALL' | MilestoneCategory>('ALL');
  const [milestoneSearch, setMilestoneSearch] = useState('');
  const [rivalryFilter, setRivalryFilter] = useState<'all' | 'historic' | 'emerging' | 'season'>('all');
  const [rivalryLeagueFilter, setRivalryLeagueFilter] = useState<string>('ALL');
  const [rivalrySearch, setRivalrySearch] = useState('');

  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);

  const hasTier2 = useMemo(
    () => Object.entries(state.players || {}).some(([lg, info]) => getLeagueTier(lg, info) === 2),
    [state.players]
  );

  const activeMetric = METRIC_LABELS.find((m) => m.key === leaderMetric)!;
  const activeLeaders = useMemo(() => {
    const raw = digest.leaderboards[leaderMetric] || [];
    if (!hasTier2 || leaderTierFilter === 'all') return raw;
    return raw.filter((p) => getLeagueTier(p.league, state.players?.[p.league]) === leaderTierFilter);
  }, [digest.leaderboards, leaderMetric, hasTier2, leaderTierFilter, state.players]);
  const intlLeaders = useMemo(
    () =>
      tab === 'international'
        ? computeAllTimeInternationalLeaders(state)
        : {
            mostCaps: [],
            topScorers: [],
            topAssists: [],
            mostCleanSheets: [],
            youngestDebutants: [],
            mostTrophies: [],
          },
    [tab, state]
  );
  const nationRankings = useMemo(
    () => (tab === 'international' || tab === 'trophies' ? computeWorldNationRankings(state) : []),
    [tab, state]
  );
  const wcPastWinners = useMemo(
    () => (tab === 'international' ? getWorldCupPastWinners(state) : []),
    [tab, state]
  );
  const dynastyReport = useMemo(
    () =>
      tab === 'dynasties'
        ? computeDynastyEras(state)
        : { clubDynasties: [], nationDynasties: [], eraTimeline: [] },
    [tab, state]
  );
  const milestoneReport = useMemo(
    () => (tab === 'milestones' ? computeMilestoneWatch(state, digest) : { recordChases: [], imminentMilestones: [] }),
    [tab, state, digest]
  );
  const rivalryReport = useMemo(
    () =>
      tab === 'rivalries'
        ? computeRivalryAlmanac(state, matchesDb)
        : { pairs: [], seasonDerbies: [], historicCount: 0, emergingCount: 0, fiercestPair: null },
    [tab, state, matchesDb]
  );
  const leagueMwWeekMap = useMemo(() => getLeagueMwWeekMap(state.live_season), [state.live_season]);

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 px-6 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-100">
            All-Time Hall of Fame &amp; Historical Archive
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Career &amp; international leaderboards · Milestone chases · World rivalries · Record book · Folklore
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-white/10 bg-[#121824] p-1">
          {(
            [
              ['leaders', 'Career Leaders'],
              ['milestones', 'Milestone Watch'],
              ['rivalries', 'Rivalries & Derbies'],
              ['international', 'International Records'],
              ['records', 'Record Book'],
              ['trophies', 'Trophy Cabinet'],
              ['dynasties', 'Dynasties & Eras'],
              ['trajectories', 'Club Trajectories'],
              ['chronicle', 'Season Chronicle'],
              ['folklore', 'Folklore & Iconic Moments'],
              ['world_health', 'World Health & Rep'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                tab === id ? 'bg-amber-400 text-[#0B0F17] font-semibold' : 'text-slate-300 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: ALL-TIME CAREER LEADERBOARDS */}
      {tab === 'leaders' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {METRIC_LABELS.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => setLeaderMetric(m.key)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    leaderMetric === m.key
                      ? 'bg-white/15 text-amber-400 border border-amber-400/40'
                      : 'border border-white/10 bg-[#121824] text-slate-300 hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            {hasTier2 && (
              <div className="flex items-center gap-1 rounded-md border border-white/10 bg-[#121824] p-0.5 text-xs">
                {(
                  [
                    ['all', 'All Tiers (OAT)'],
                    [1, 'Tier 1'],
                    [2, 'Tier 2'],
                  ] as const
                ).map(([v, lbl]) => (
                  <button
                    key={String(v)}
                    type="button"
                    onClick={() => setLeaderTierFilter(v)}
                    className={`rounded px-2.5 py-1 font-medium whitespace-nowrap ${
                      leaderTierFilter === v ? 'bg-amber-400 text-[#0B0F17] font-semibold' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            )}
          </div>

          <section className="overflow-hidden rounded-lg border border-white/10 bg-[#121824]">
            <div className="border-b border-white/10 px-5 py-3.5">
              <h2 className="font-display text-base font-semibold text-slate-100">
                All-Time {activeMetric.label} (Active &amp; Retired)
              </h2>
            </div>

            {activeLeaders.length === 0 ? (
              <div className="px-5 py-10 text-center text-xs text-slate-500">
                No career statistics recorded yet. Simulate at least one season to populate career leaderboards.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 bg-white/[0.02] text-slate-400">
                      <th className="px-4 py-2.5 font-medium">#</th>
                      <th className="px-3 py-2.5 font-medium">Player</th>
                      <th className="px-3 py-2.5 font-medium">Club · League</th>
                      <th className="px-3 py-2.5 font-medium">Status</th>
                      <th className="px-3 py-2.5 text-right font-medium">Seasons</th>
                      <th className="px-3 py-2.5 text-right font-medium">Apps</th>
                      <th className="px-3 py-2.5 text-right font-medium">Goals</th>
                      <th className="px-3 py-2.5 text-right font-medium">Assists</th>
                      <th className="px-4 py-2.5 text-right font-medium text-amber-400">
                        {activeMetric.label}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {activeLeaders.map((p, idx) => {
                      const val = Number(p.career?.[activeMetric.statField] ?? 0);
                      return (
                        <tr
                          key={`${p.name}_${p.status}_${idx}`}
                          onClick={() =>
                            onInspect({
                              kind: 'player',
                              name: p.name,
                              club: p.club,
                              league: p.league,
                              retired: p.status === 'retired',
                            })
                          }
                          className="cursor-pointer hover:bg-white/[0.04]"
                        >
                          <td className="px-4 py-2.5 font-mono font-bold tabular-nums text-amber-400">
                            {idx + 1}
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="font-semibold text-slate-100">{p.name}</div>
                            <div className="text-[11px] text-slate-400">
                              {p.position} · Age {p.age}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-slate-300">
                            {p.club}{' '}
                            <span className="text-slate-500">
                              ({p.league}
                              {hasTier2 ? ` · T${getLeagueTier(p.league, state.players?.[p.league])}` : ''})
                            </span>
                          </td>
                          <td className="px-3 py-2.5">
                            <span
                              className={
                                p.status === 'active' ? 'text-emerald-400' : 'text-slate-400'
                              }
                            >
                              {p.status === 'active'
                                ? 'Active'
                                : `Retired ${p.retired_year ?? ''}`}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                            {p.career.seasons}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                            {p.career.apps}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-200">
                            {p.career.goals}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                            {p.career.assists}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono text-sm font-bold tabular-nums text-amber-400">
                            {activeMetric.isFloat ? val.toFixed(2) : val}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB: MILESTONE WATCH & RECORD CHASES */}
      {tab === 'milestones' && (() => {
        const q = milestoneSearch.trim().toLowerCase();
        const filteredImminent = milestoneReport.imminentMilestones.filter((m) => {
          if (milestoneCatFilter !== 'ALL' && m.category !== milestoneCatFilter) return false;
          if (!q) return true;
          return (
            m.playerName.toLowerCase().includes(q) ||
            m.club.toLowerCase().includes(q) ||
            m.league.toLowerCase().includes(q) ||
            m.categoryLabel.toLowerCase().includes(q)
          );
        });
        return (
          <div className="space-y-6">
            {/* Chasing the Immortals */}
            <section className="rounded-lg border border-amber-400/25 bg-[#121824] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                <div>
                  <h2 className="flex items-center gap-2 font-display text-base font-semibold text-amber-300">
                    <Trophy className="h-4 w-4 text-amber-400" />
                    <span>Chasing the Immortals — All-Time Record Watch</span>
                  </h2>
                  <p className="text-xs text-slate-400">
                    Current universe record holders alongside the nearest active chasers and estimated seasons to catch the crown
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {milestoneReport.recordChases.map((track) => (
                  <div
                    key={track.key}
                    className="rounded-md border border-white/10 bg-[#0B0F17]/80 p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between border-b border-white/10 pb-2">
                      <span className="font-display text-xs font-semibold text-slate-100">
                        {track.label}
                      </span>
                      <span className="font-mono text-[10px] uppercase text-amber-400">
                        {track.unit}
                      </span>
                    </div>

                    {track.holder ? (
                      <div className="rounded border border-amber-400/30 bg-amber-400/[0.06] px-3 py-2">
                        <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase text-amber-300">
                          <span>Record Holder ({track.holder.status === 'retired' ? 'Retired' : 'Active'})</span>
                          <span>{track.holder.league}</span>
                        </div>
                        <div className="mt-1 flex items-baseline justify-between gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              onInspect({
                                kind: 'player',
                                name: track.holder!.name,
                                club: track.holder!.club,
                                league: track.holder!.league,
                                retired: track.holder!.status === 'retired',
                              })
                            }
                            className="truncate text-sm font-bold text-slate-100 hover:text-amber-300 hover:underline text-left"
                          >
                            {track.holder.name}
                          </button>
                          <span className="font-mono text-base font-bold text-amber-300 tabular-nums shrink-0">
                            {track.holder.value}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {track.holder.position} · {track.holder.club} · Age {track.holder.age}
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500">No record logged yet.</p>
                    )}

                    {track.chasers.length > 0 && (
                      <div className="divide-y divide-white/5 text-xs">
                        {track.chasers.map((ch) => (
                          <div key={`${track.key}-${ch.id}`} className="py-1.5 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() =>
                                  onInspect({
                                    kind: 'player',
                                    name: ch.name,
                                    club: ch.club,
                                    league: ch.league,
                                    id: ch.id,
                                  })
                                }
                                className="truncate font-medium text-slate-200 hover:text-amber-300 hover:underline text-left block"
                              >
                                {ch.name}
                              </button>
                              <div className="text-[10px] text-slate-500 truncate">
                                {ch.club} ({ch.league}) · {ch.age}yo
                              </div>
                            </div>
                            <div className="text-right font-mono tabular-nums shrink-0">
                              <div className="font-semibold text-slate-100">{ch.value}</div>
                              <div className="text-[10px] text-sky-300">
                                -{ch.gap}
                                {ch.estSeasonsLeft ? ` · ~${ch.estSeasonsLeft}s` : ''}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>

            {/* Imminent Career Landmark Milestones */}
            <section className="rounded-lg border border-white/10 bg-[#121824] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                <div>
                  <h2 className="flex items-center gap-2 font-display text-base font-semibold text-slate-100">
                    <Target className="h-4 w-4 text-emerald-400" />
                    <span>Approaching Career Landmarks ({filteredImminent.length})</span>
                  </h2>
                  <p className="text-xs text-slate-400">
                    Active players closing in on century &amp; career milestones — pin any player to your Shortlist to follow along
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={milestoneSearch}
                    onChange={(e) => setMilestoneSearch(e.target.value)}
                    placeholder="Filter player or club..."
                    className="w-44 rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                  <div className="flex flex-wrap items-center gap-1 rounded-md border border-white/10 bg-[#0B0F17] p-0.5 text-xs">
                    {(
                      [
                        ['ALL', 'All'],
                        ['goals', 'Goals'],
                        ['assists', 'Assists'],
                        ['apps', 'Apps'],
                        ['clean_sheets', 'Clean Sheets'],
                        ['caps', "Int'l Caps"],
                      ] as const
                    ).map(([cat, lbl]) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setMilestoneCatFilter(cat)}
                        className={`rounded px-2.5 py-1 transition-colors whitespace-nowrap ${
                          milestoneCatFilter === cat
                            ? 'bg-amber-400 text-[#0B0F17] font-semibold'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {filteredImminent.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500">
                  No active players currently within striking range of this landmark category. Simulate more matches to build career totals!
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {filteredImminent.slice(0, 48).map((item) => {
                    const isPinned = shortlist.includes(item.playerId);
                    return (
                      <div
                        key={item.id}
                        className="rounded-md border border-white/10 bg-[#0B0F17]/80 p-3.5 space-y-2 hover:border-amber-400/35 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="rounded border border-emerald-400/35 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                                {item.categoryLabel} → {item.target}
                              </span>
                              <span className="font-mono text-[10px] text-amber-300 font-bold">
                                {item.remaining} away
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                onInspect({
                                  kind: 'player',
                                  name: item.playerName,
                                  club: item.club,
                                  league: item.league,
                                  id: item.playerId,
                                })
                              }
                              className="mt-1.5 block truncate font-display text-sm font-bold text-slate-100 hover:text-amber-300 hover:underline text-left"
                            >
                              {item.playerName}
                            </button>
                            <div className="text-[11px] text-slate-400 truncate">
                              {item.position} · {item.club} ({item.league}) · {item.age}yo · {item.overall} OVR
                            </div>
                          </div>
                          {onToggleShortlist && (
                            <button
                              type="button"
                              onClick={() => onToggleShortlist(item.playerId)}
                              title={isPinned ? 'Remove from shortlist' : 'Pin to transfer shortlist'}
                              className={`rounded border p-1.5 transition-colors shrink-0 ${
                                isPinned
                                  ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300'
                                  : 'border-white/10 text-slate-500 hover:text-white'
                              }`}
                            >
                              <Pin className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                        <div className="space-y-1">
                          <div className="flex items-center justify-between font-mono text-[11px] tabular-nums">
                            <span className="text-slate-300">
                              {item.current} / {item.target}
                            </span>
                            <span className="text-slate-400">
                              {item.seasonGain > 0 ? `+${item.seasonGain} this season` : `${item.progressPct}%`}
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-amber-400"
                              style={{ width: `${item.progressPct}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Unlocked This Season */}
            {digest.seasonMilestones.length > 0 && (
              <section className="rounded-lg border border-white/10 bg-[#121824] p-5 space-y-3">
                <h2 className="font-display text-base font-semibold text-amber-300">
                  Unlocked in Season {digest.year} ({digest.seasonMilestones.length})
                </h2>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 text-xs">
                  {digest.seasonMilestones.slice(0, 30).map((sm, idx) => (
                    <button
                      key={`${sm.player}-${sm.milestone}-${idx}`}
                      type="button"
                      onClick={() =>
                        onInspect({ kind: 'player', name: sm.player, club: sm.club })
                      }
                      className="flex items-center justify-between rounded border border-white/10 bg-[#0B0F17]/75 px-3 py-2 text-left hover:border-amber-400/40"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-100 truncate">{sm.player}</div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {sm.club} · Age {sm.age}
                        </div>
                      </div>
                      <span className="ml-2 shrink-0 rounded border border-amber-400/35 bg-amber-400/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-300">
                        {sm.milestone}
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            )}
          </div>
        );
      })()}

      {/* TAB: WORLD RIVALRIES & DERBIES ALMANAC */}
      {tab === 'rivalries' && (() => {
        const q = rivalrySearch.trim().toLowerCase();
        const leagueCodes = Object.keys(state.players || {});
        const filteredPairs = rivalryReport.pairs.filter((p) => {
          if (rivalryFilter === 'historic' && !p.isHistoric) return false;
          if (rivalryFilter === 'emerging' && p.isHistoric) return false;
          if (rivalryFilter === 'season' && p.seasonMatches.length === 0) return false;
          if (rivalryLeagueFilter !== 'ALL' && p.leagueA !== rivalryLeagueFilter && p.leagueB !== rivalryLeagueFilter) {
            return false;
          }
          if (q) {
            return (
              p.label.toLowerCase().includes(q) ||
              p.clubA.toLowerCase().includes(q) ||
              p.clubB.toLowerCase().includes(q) ||
              p.reason.toLowerCase().includes(q)
            );
          }
          return true;
        });

        return (
          <div className="space-y-6">
            {/* Summary KPIs */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-lg border border-white/10 bg-[#121824] p-4">
                <div className="text-xs text-slate-400">Active World Rivalries</div>
                <div className="mt-1 font-mono text-2xl font-bold text-slate-100 tabular-nums">
                  {rivalryReport.pairs.length}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  {rivalryReport.historicCount} historic · {rivalryReport.emergingCount} emerging
                </div>
              </div>
              <div className="rounded-lg border border-white/10 bg-[#121824] p-4">
                <div className="text-xs text-slate-400">Season {digest.year} Derby Fixtures</div>
                <div className="mt-1 font-mono text-2xl font-bold text-rose-300 tabular-nums">
                  {rivalryReport.seasonDerbies.length}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  Across leagues, cups &amp; Europe
                </div>
              </div>
              <div className="col-span-2 rounded-lg border border-rose-400/25 bg-[#121824] p-4">
                <div className="text-xs text-rose-300">Fiercest Rivalry in the Universe</div>
                {rivalryReport.fiercestPair ? (
                  <>
                    <div className="mt-1 font-display text-base font-bold text-slate-100 truncate">
                      {rivalryReport.fiercestPair.label} ({rivalryReport.fiercestPair.intensity}/100)
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-400 truncate">
                      {rivalryReport.fiercestPair.clubA} vs {rivalryReport.fiercestPair.clubB} · {rivalryReport.fiercestPair.reason}
                    </div>
                  </>
                ) : (
                  <div className="mt-1 text-xs text-slate-500">No rivalries tracked yet.</div>
                )}
              </div>
            </div>

            {/* Season Derby Fireworks */}
            {rivalryReport.seasonDerbies.length > 0 && (
              <section className="rounded-lg border border-rose-400/25 bg-[#121824] p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                  <h2 className="flex items-center gap-2 font-display text-base font-semibold text-rose-300">
                    <Flame className="h-4 w-4 text-rose-400" />
                    <span>Season {digest.year} Derby Fireworks (Top Clashes)</span>
                  </h2>
                  <span className="text-[11px] text-slate-400">Click any fixture for full Box Score &amp; 2D Highlights</span>
                </div>
                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-3">
                  {rivalryReport.seasonDerbies.slice(0, 9).map((sd, idx) => (
                    <button
                      key={`${sd.rivalryLabel}-${sd.match.h}-${sd.match.a}-${idx}`}
                      type="button"
                      onClick={() =>
                        onInspect({
                          kind: 'match',
                          match: sd.match,
                          title: `${sd.rivalryLabel} · ${sd.compLabel}`,
                          subtitle: sd.stage,
                        })
                      }
                      className="rounded-md border border-white/10 bg-[#0B0F17]/80 p-3 text-left hover:border-rose-400/45 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                        <span className="truncate font-semibold text-rose-300">{sd.rivalryLabel}</span>
                        <span className="text-slate-400 shrink-0">
                          {formatWeekTag(sd.match, { competition: sd.compLabel, stage: sd.stage, leagueMwWeekMap })}
                        </span>
                      </div>
                      <div className="mt-1.5 flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-semibold text-slate-100">
                          {sd.match.h} vs {sd.match.a}
                        </span>
                        <span className="font-mono font-bold text-amber-400 tabular-nums shrink-0">
                          {sd.match.sc}{sd.match.pens ? ' (p)' : ''}
                        </span>
                      </div>
                      <div className="mt-1 text-[10px] text-slate-500 truncate">
                        {sd.compLabel} · {sd.stage}{sd.match.motm ? ` · MOTM: ${sd.match.motm}` : ''}
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* World Rivalry Almanac */}
            <section className="rounded-lg border border-white/10 bg-[#121824] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-100">
                    Global Rivalry Almanac ({filteredPairs.length})
                  </h2>
                  <p className="text-xs text-slate-400">
                    All historic city derbies &amp; emergent title/knockout feuds with lifetime H2H splits
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={rivalrySearch}
                    onChange={(e) => setRivalrySearch(e.target.value)}
                    placeholder="Search club or derby..."
                    className="w-44 rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                  <select
                    value={rivalryLeagueFilter}
                    onChange={(e) => setRivalryLeagueFilter(e.target.value)}
                    aria-label="Filter rivalries by league"
                    className="rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
                  >
                    <option value="ALL">All Leagues</option>
                    {leagueCodes.map((lg) => (
                      <option key={lg} value={lg}>
                        {lg}
                      </option>
                    ))}
                  </select>
                  <div className="flex items-center gap-1 rounded-md border border-white/10 bg-[#0B0F17] p-0.5 text-xs">
                    {(
                      [
                        ['all', 'All'],
                        ['historic', 'Historic'],
                        ['emerging', 'Emerging'],
                        ['season', 'Played This Year'],
                      ] as const
                    ).map(([k, lbl]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setRivalryFilter(k)}
                        className={`rounded px-2.5 py-1 transition-colors whitespace-nowrap ${
                          rivalryFilter === k
                            ? 'bg-rose-400 text-[#0B0F17] font-semibold'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {filteredPairs.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500">
                  No rivalries match this filter. Simulate seasons to allow emergent rivalries to ignite!
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {filteredPairs.slice(0, 50).map((p) => {
                    const totalH2H = Math.max(1, p.winsA + p.draws + p.winsB);
                    const pctA = Math.round((p.winsA / totalH2H) * 100);
                    const pctD = Math.round((p.draws / totalH2H) * 100);
                    const pctB = Math.max(0, 100 - pctA - pctD);
                    return (
                      <div
                        key={p.key}
                        className="rounded-md border border-white/10 bg-[#0B0F17]/80 p-4 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                                p.isHistoric
                                  ? 'border-amber-400/40 bg-amber-400/10 text-amber-300'
                                  : 'border-sky-400/40 bg-sky-500/10 text-sky-300'
                              }`}
                            >
                              {p.isHistoric ? 'Historic' : 'Emerging'}
                            </span>
                            <span className="font-display text-sm font-bold text-slate-100 truncate">
                              {p.label}
                            </span>
                          </div>
                          <span className="font-mono text-xs font-bold text-rose-300 tabular-nums shrink-0">
                            Intensity {p.intensity}/100
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-xs">
                          <button
                            type="button"
                            onClick={() => onInspect({ kind: 'club', name: p.clubA, league: p.leagueA })}
                            className="font-semibold text-emerald-300 hover:underline truncate text-left"
                          >
                            {p.clubA} <span className="text-slate-500">({p.leagueA})</span>
                          </button>
                          <span className="font-mono text-[11px] text-slate-500 shrink-0">vs</span>
                          <button
                            type="button"
                            onClick={() => onInspect({ kind: 'club', name: p.clubB, league: p.leagueB })}
                            className="font-semibold text-sky-300 hover:underline truncate text-right"
                          >
                            {p.clubB} <span className="text-slate-500">({p.leagueB})</span>
                          </button>
                        </div>

                        {p.matches > 0 ? (
                          <div className="space-y-1">
                            <div className="flex h-2 w-full overflow-hidden rounded-full bg-white/10">
                              <div className="bg-emerald-400" style={{ width: `${pctA}%` }} />
                              <div className="bg-slate-500" style={{ width: `${pctD}%` }} />
                              <div className="bg-sky-400" style={{ width: `${pctB}%` }} />
                            </div>
                            <div className="flex items-center justify-between font-mono text-[10px] text-slate-400 tabular-nums">
                              <span className="text-emerald-300">{p.winsA}W</span>
                              <span>{p.draws}D ({p.matches} mtgs)</span>
                              <span className="text-sky-300">{p.winsB}W</span>
                            </div>
                          </div>
                        ) : (
                          <div className="text-[11px] text-slate-500">{p.reason}</div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/5 pt-2 text-[11px]">
                          <span className="text-slate-400 truncate">
                            {p.lastResultSummary
                              ? `Last: ${p.lastResultSummary}`
                              : p.reason}
                          </span>
                          {onCompareClubH2H && (
                            <button
                              type="button"
                              onClick={() => onCompareClubH2H(p.clubA, p.clubB)}
                              className="inline-flex items-center gap-1 rounded border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] font-medium text-amber-300 hover:border-amber-400/50 shrink-0"
                            >
                              <ArrowLeftRight className="h-3 w-3" />
                              Compare H2H
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        );
      })()}

      {/* TAB: INTERNATIONAL RECORDS & WORLD RANKINGS */}
      {tab === 'international' && (
        <div className="space-y-6">
          {/* Metric Selector */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['mostCaps', 'Most Caps'],
                ['topScorers', 'All-Time Top Scorers'],
                ['topAssists', 'Most Int\'l Assists'],
                ['mostCleanSheets', 'Most Clean Sheets'],
                ['youngestDebutants', 'Youngest Debutants'],
                ['mostTrophies', 'Most Int\'l Trophies'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setIntlMetric(k)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                  intlMetric === k
                    ? 'bg-white/15 text-amber-400 border border-amber-400/40'
                    : 'border border-white/10 bg-[#121824] text-slate-300 hover:text-white'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
            <section className="lg:col-span-8 overflow-hidden rounded-lg border border-white/10 bg-[#121824]">
              <div className="border-b border-white/10 px-5 py-3.5">
                <h2 className="font-display text-base font-semibold text-slate-100">
                  All-Time International Leaders
                </h2>
              </div>
              {intlLeaders[intlMetric].length === 0 ? (
                <div className="px-5 py-10 text-center text-xs text-slate-500">
                  No senior international caps recorded yet. Simulate an international break or World Cup season to populate international records.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/10 text-slate-400">
                        <th className="py-2.5 px-3">#</th>
                        <th className="py-2.5 px-3">Player</th>
                        <th className="py-2.5 px-3">Nation</th>
                        <th className="py-2.5 px-3 text-right">Caps</th>
                        <th className="py-2.5 px-3 text-right">Goals</th>
                        <th className="py-2.5 px-3 text-right">Assists</th>
                        <th className="py-2.5 px-3 text-right">
                          {intlMetric === 'youngestDebutants'
                            ? 'Debut Age'
                            : intlMetric === 'mostCleanSheets'
                            ? 'Clean Sheets'
                            : intlMetric === 'mostTrophies'
                            ? 'Trophies'
                            : 'Avg R'}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {intlLeaders[intlMetric].map((r, idx) => (
                        <tr
                          key={`${r.id || r.name}-${idx}`}
                          onClick={() =>
                            onInspect({
                              kind: 'player',
                              name: r.name,
                              club: r.club,
                              league: r.league,
                              retired: r.status === 'retired',
                              id: r.id,
                            })
                          }
                          className="cursor-pointer hover:bg-white/[0.04]"
                        >
                          <td className="py-2.5 px-3 font-mono font-bold text-amber-400 tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-slate-100">{r.name}</div>
                            <div className="text-[11px] text-slate-500">
                              {r.position} · {r.status === 'retired' ? 'Retired' : r.club}
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onInspect({ kind: 'nation', name: r.nation });
                              }}
                              className="inline-flex items-center gap-1.5 hover:text-amber-400 hover:underline"
                            >
                              <NationFlag nation={r.nation} size="xs" />
                              <span>{r.nation}</span>
                            </button>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-slate-200 tabular-nums">
                            {r.caps}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-amber-300 tabular-nums">
                            {r.goals}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-sky-300 tabular-nums">
                            {r.assists}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-400 tabular-nums">
                            {intlMetric === 'youngestDebutants'
                              ? `${r.debutAge ?? '—'}yo (${r.debutYear ?? ''})`
                              : intlMetric === 'mostCleanSheets'
                              ? r.cleanSheets
                              : intlMetric === 'mostTrophies'
                              ? `${r.trophies} (${r.worldCupWins} WC)`
                              : r.avgRating > 0
                              ? r.avgRating.toFixed(2)
                              : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Right Sidebar: Top 10 FIFA Rankings + WC Winners */}
            <div className="lg:col-span-4 space-y-4">
              <section className="rounded-lg border border-white/10 bg-[#121824] p-4">
                <h3 className="font-display text-sm font-semibold text-slate-100 mb-2.5">
                  FIFA World Rankings Top 10
                </h3>
                <div className="divide-y divide-white/5 text-xs">
                  {nationRankings.slice(0, 10).map((n) => (
                    <button
                      key={n.name}
                      type="button"
                      onClick={() => onInspect({ kind: 'nation', name: n.name })}
                      className="flex w-full items-center justify-between py-2 hover:bg-white/[0.03] px-1 rounded"
                    >
                      <span className="inline-flex items-center gap-1.5 truncate text-slate-200">
                        <span className="font-mono text-amber-400 mr-0.5">#{n.rank}</span>
                        <NationFlag nation={n.name} size="xs" />
                        <span className="truncate">{n.name}</span>
                      </span>
                      <span className="font-mono text-slate-400 tabular-nums">
                        {Math.round(n.points)} pts
                      </span>
                    </button>
                  ))}
                </div>
              </section>

              <section className="rounded-lg border border-white/10 bg-[#121824] p-4">
                <h3 className="font-display text-sm font-semibold text-slate-100 mb-2.5">
                  World Cup Winners ({wcPastWinners.length})
                </h3>
                {wcPastWinners.length === 0 ? (
                  <p className="text-xs text-slate-500">No World Cup winners crowned yet.</p>
                ) : (
                  <div className="divide-y divide-white/5 text-xs">
                    {wcPastWinners.map((w) => (
                      <div key={w.year} className="flex items-center justify-between py-2">
                        <span className="font-mono text-amber-400 font-bold">{w.year}</span>
                        <button
                          type="button"
                          onClick={() => onInspect({ kind: 'nation', name: w.champion })}
                          className="inline-flex items-center gap-1.5 font-semibold text-slate-100 hover:text-amber-400"
                        >
                          <NationFlag nation={w.champion} size="xs" />
                          <span>{w.champion}</span>
                        </button>
                        <span className="text-slate-500">
                          {w.runnerUp ? `vs ${w.runnerUp}` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ALL-TIME RECORD BOOK */}
      {tab === 'records' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <section className="rounded-lg border border-white/10 bg-[#121824] p-5">
            <h2 className="font-display text-base font-semibold text-slate-100">
              Records Broken in {digest.year} ({digest.newRecords.length})
            </h2>
            {digest.newRecords.length === 0 ? (
              <p className="mt-4 text-xs text-slate-500">No new records set in {digest.year}.</p>
            ) : (
              <div className="mt-3 divide-y divide-white/5 text-xs">
                {digest.newRecords.map((r, idx) => (
                  <div key={idx} className="py-2.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-mono text-slate-200">{r.record.replace(/_/g, ' ')}</span>
                      <span className="font-mono font-bold text-amber-400 tabular-nums">{r.value}</span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-400">
                      {r.player ? `${r.player} (${r.club || ''})` : r.team ? r.team : r.home ? `${r.home} ${r.score} ${r.away}` : ''}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="lg:col-span-2 rounded-lg border border-white/10 bg-[#121824] p-5">
            <h2 className="font-display text-base font-semibold text-slate-100">
              All-Time Record Book (End of {digest.year})
            </h2>
            {Object.keys(state.records || {}).length === 0 ? (
              <p className="mt-4 text-xs text-slate-500">No all-time records tracked yet.</p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-slate-400">
                      <th className="py-2">Record</th>
                      <th className="py-2">Holder</th>
                      <th className="py-2 text-right">Year</th>
                      <th className="py-2 text-right">Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {Object.entries(state.records).map(([key, r]) => {
                      const holder = r.player
                        ? `${r.player} (${r.club || ''})`
                        : r.team
                        ? r.team
                        : r.home
                        ? `${r.home} ${r.score} ${r.away}`
                        : '—';
                      return (
                        <tr key={key} className="hover:bg-white/[0.03]">
                          <td className="py-2.5 font-mono text-slate-200">{key.replace(/_/g, ' ')}</td>
                          <td className="py-2.5 text-slate-300">
                            {r.player ? (
                              <button
                                type="button"
                                onClick={() => onInspect({ kind: 'player', name: r.player!, club: r.club })}
                                className="hover:text-amber-400 hover:underline"
                              >
                                {holder}
                              </button>
                            ) : r.team ? (
                              <button
                                type="button"
                                onClick={() => onInspect({ kind: 'club', name: r.team! })}
                                className="hover:text-amber-400 hover:underline"
                              >
                                {holder}
                              </button>
                            ) : (
                              holder
                            )}
                          </td>
                          <td className="py-2.5 text-right font-mono tabular-nums text-slate-400">
                            {r.year}
                            {r.tied_years?.length ? ` (+${r.tied_years.length}×)` : ''}
                          </td>
                          <td className="py-2.5 text-right font-mono font-bold tabular-nums text-amber-400">
                            {r.value}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: TROPHY CABINET */}
      {tab === 'trophies' && (
        <section className="overflow-hidden rounded-lg border border-white/10 bg-[#121824]">
          <div className="border-b border-white/10 px-5 py-3.5">
            <h2 className="flex items-center gap-2 font-display text-base font-semibold text-slate-100">
              <StudioIcon name="trophy" size="sm" alt="Trophy Cabinet" />
              <span>All-Time Club Trophy Cabinet</span>
            </h2>
          </div>
          {digest.trophyCabinet.length === 0 ? (
            <div className="px-5 py-10 text-center text-xs text-slate-500">
              No major trophies awarded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 bg-white/[0.02] text-slate-400">
                    <th className="px-4 py-2.5">#</th>
                    <th className="px-3 py-2.5">Club</th>
                    <th className="px-3 py-2.5">League</th>
                    <th className="px-3 py-2.5 text-right">League Titles</th>
                    {hasTier2 && <th className="px-3 py-2.5 text-right">T2 Titles</th>}
                    <th className="px-3 py-2.5 text-right">Dom Cups</th>
                    <th className="px-3 py-2.5 text-right">Champions Cup</th>
                    {hasTier2 && <th className="px-3 py-2.5 text-right">2nd ChCup</th>}
                    <th className="px-3 py-2.5 text-right">ChCup Finals</th>
                    <th className="px-3 py-2.5 text-right">CWC</th>
                    <th className="px-3 py-2.5 text-right">Custom Cups</th>
                    <th className="px-4 py-2.5 text-right text-amber-400">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {digest.trophyCabinet.map((c, idx) => (
                    <tr
                      key={c.club}
                      onClick={() => onInspect({ kind: 'club', name: c.club, league: c.league })}
                      className="cursor-pointer hover:bg-white/[0.04]"
                    >
                      <td className="px-4 py-2.5 font-mono text-slate-400 tabular-nums">{idx + 1}</td>
                      <td className="px-3 py-2.5 font-semibold text-slate-100">{c.club}</td>
                      <td className="px-3 py-2.5 font-mono text-slate-400">
                        {c.league}
                        {hasTier2 ? ` · T${getLeagueTier(c.league, state.players?.[c.league])}` : ''}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">{c.league_titles}</td>
                      {hasTier2 && (
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-emerald-300">
                          {c.tier2_titles ?? 0}
                        </td>
                      )}
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-amber-300">
                        {c.domestic_cups ?? 0}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-sky-400">
                        {c.champions}
                      </td>
                      {hasTier2 && (
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-teal-400">
                          {c.second_champions ?? 0}
                        </td>
                      )}
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-400">
                        {c.champions_finals}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-emerald-400">
                        {c.cwc}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-violet-400">
                        {c.custom_cups ?? 0}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums text-amber-400">
                        {c.total}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* TAB 4: CLUB TRAJECTORIES */}
      {tab === 'trajectories' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="rounded-lg border border-white/10 bg-[#121824] p-5">
            <h2 className="font-display text-base font-semibold text-emerald-400">
              Climbers — Rose from 8th+ into Top 5
            </h2>
            {digest.trajectoryClimbers.length === 0 ? (
              <p className="mt-4 text-xs text-slate-500">
                Requires at least 2 tracked seasons in club_histories.
              </p>
            ) : (
              <div className="mt-3 divide-y divide-white/5 text-xs">
                {digest.trajectoryClimbers.map((tc) => (
                  <button
                    key={tc.club}
                    type="button"
                    onClick={() => onInspect({ kind: 'club', name: tc.club, league: tc.league })}
                    className="flex w-full items-center justify-between py-2.5 text-left hover:bg-white/[0.04]"
                  >
                    <div>
                      <div className="font-semibold text-slate-100">
                        {tc.club} <span className="font-mono text-slate-500">({tc.league})</span>
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Past finishes: {tc.past_years.map((v) => `${v}${posSuffix(v)}`).join(', ')}
                      </div>
                    </div>
                    <span className="font-mono font-bold text-emerald-400 tabular-nums">
                      {tc.past_worst}
                      {posSuffix(tc.past_worst!)} → {tc.current}
                      {posSuffix(tc.current)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-lg border border-white/10 bg-[#121824] p-5">
            <h2 className="font-display text-base font-semibold text-red-400">
              Fallers — Slipped from Top 4 into 10th+
            </h2>
            {digest.trajectoryFallers.length === 0 ? (
              <p className="mt-4 text-xs text-slate-500">
                No major fallers detected (or fewer than 2 tracked seasons).
              </p>
            ) : (
              <div className="mt-3 divide-y divide-white/5 text-xs">
                {digest.trajectoryFallers.map((tf) => (
                  <button
                    key={tf.club}
                    type="button"
                    onClick={() => onInspect({ kind: 'club', name: tf.club, league: tf.league })}
                    className="flex w-full items-center justify-between py-2.5 text-left hover:bg-white/[0.04]"
                  >
                    <div>
                      <div className="font-semibold text-slate-100">
                        {tf.club} <span className="font-mono text-slate-500">({tf.league})</span>
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Past finishes: {tf.past_years.map((v) => `${v}${posSuffix(v)}`).join(', ')}
                      </div>
                    </div>
                    <span className="font-mono font-bold text-red-400 tabular-nums">
                      {tf.past_best}
                      {posSuffix(tf.past_best!)} → {tf.current}
                      {posSuffix(tf.current)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 5: SEASON CHRONICLE & RETIRED BDOR LEGENDS */}
      {tab === 'chronicle' && (
        <div className="space-y-6">
          <section className="overflow-hidden rounded-lg border border-white/10 bg-[#121824]">
            <div className="border-b border-white/10 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-base font-semibold text-slate-100">
                Season History — Past Champions &amp; Ballon d&apos;Or Winners
              </h2>
              {hasTier2 && (
                <div className="flex items-center gap-1 rounded-md border border-white/10 bg-[#0B0F17] p-0.5 text-xs">
                  {(
                    [
                      [1, 'Tier 1 Champs'],
                      [2, 'Tier 2 Champs'],
                      ['all', 'All Divisions'],
                    ] as const
                  ).map(([val, lbl]) => (
                    <button
                      key={String(val)}
                      type="button"
                      onClick={() => setChronicleTier(val)}
                      className={`rounded px-2.5 py-1 font-medium whitespace-nowrap ${
                        chronicleTier === val ? 'bg-amber-400 text-[#0B0F17] font-semibold' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {state.history.length === 0 ? (
              <div className="px-5 py-8 text-center text-xs text-slate-500">
                No completed seasons in history yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 bg-white/[0.02] text-slate-400">
                      <th className="px-4 py-2.5">Year</th>
                      <th className="px-3 py-2.5">League Champions</th>
                      <th className="px-3 py-2.5">Domestic Cups</th>
                      <th className="px-3 py-2.5">Champions Cup</th>
                      {hasTier2 && <th className="px-3 py-2.5">2nd ChCup</th>}
                      <th className="px-3 py-2.5">CWC</th>
                      <th className="px-3 py-2.5">International</th>
                      <th className="px-3 py-2.5">Custom Cups</th>
                      <th className="px-3 py-2.5">Ballon d&apos;Or</th>
                      <th className="px-4 py-2.5">Puskás</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {[...state.history].reverse().map((h) => (
                      <tr key={h.year} className="hover:bg-white/[0.03]">
                        <td className="px-4 py-2.5 font-mono font-bold tabular-nums text-amber-400">
                          {h.year}
                        </td>
                        <td className="px-3 py-2.5 text-slate-300">
                          <div className="flex flex-wrap gap-x-3 gap-y-1">
                            {Object.entries(h.league_champions || {})
                              .filter(([lg]) => {
                                if (!hasTier2 || chronicleTier === 'all') return true;
                                return getLeagueTier(lg, state.players?.[lg]) === chronicleTier;
                              })
                              .map(([lg, club]) => (
                                <span key={lg}>
                                  <button
                                    type="button"
                                    onClick={() => onInspect({ kind: 'league', code: lg })}
                                    className="font-mono text-slate-500 hover:text-amber-400 hover:underline"
                                  >
                                    {lg}:
                                  </button>{' '}
                                  <button
                                    type="button"
                                    onClick={() => onInspect({ kind: 'club', name: club, league: lg })}
                                    className="hover:text-amber-400 hover:underline"
                                  >
                                    {club}
                                  </button>
                                </span>
                              ))}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-xs text-slate-300">
                          {h.domestic_cup_champions && Object.keys(h.domestic_cup_champions).length > 0 ? (
                            <div className="flex flex-wrap gap-x-2.5 gap-y-1">
                              {Object.entries(h.domestic_cup_champions).map(([cupKey, club]) => {
                                const cleanCode = cupKey.replace(/^cup_/, '').toUpperCase();
                                const cfg =
                                  DOMESTIC_CUP_CONFIGS[cleanCode] ||
                                  Object.values(DOMESTIC_CUP_CONFIGS).find(
                                    (c) => c.id.toUpperCase() === cleanCode || c.id === cupKey
                                  );
                                const label = cfg?.shortName || cleanCode;
                                return (
                                  <span key={cupKey}>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onInspect({
                                          kind: 'competition',
                                          compType: 'domestic_cup',
                                          id: cfg?.tier1Code || cleanCode,
                                        })
                                      }
                                      className="font-mono text-slate-400 hover:text-amber-400 hover:underline"
                                    >
                                      {label}:
                                    </button>{' '}
                                    <button
                                      type="button"
                                      onClick={() => onInspect({ kind: 'club', name: club })}
                                      className="hover:text-amber-400 hover:underline"
                                    >
                                      {club}
                                    </button>
                                  </span>
                                );
                              })}
                            </div>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-sky-400 font-medium">
                          {h.champions_cup_champion ? (
                            <button
                              type="button"
                              onClick={() => onInspect({ kind: 'club', name: h.champions_cup_champion! })}
                              className="hover:underline"
                            >
                              {h.champions_cup_champion}
                            </button>
                          ) : (
                            '—'
                          )}
                        </td>
                        {hasTier2 && (
                          <td className="px-3 py-2.5 text-teal-400 font-medium">
                            {h.second_champions_cup_champion ? (
                              <button
                                type="button"
                                onClick={() => onInspect({ kind: 'club', name: h.second_champions_cup_champion! })}
                                className="hover:underline"
                              >
                                {h.second_champions_cup_champion}
                              </button>
                            ) : (
                              '—'
                            )}
                          </td>
                        )}
                        <td className="px-3 py-2.5 text-emerald-400 font-medium">
                          {h.cup_champion ? (
                            <button
                              type="button"
                              onClick={() => onInspect({ kind: 'club', name: h.cup_champion! })}
                              className="hover:underline"
                            >
                              {h.cup_champion}
                            </button>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-xs text-slate-300">
                          {h.world_cup_champion || h.nations_league_champion || h.allover_league_champion ? (
                            <div className="flex flex-wrap gap-x-2.5 gap-y-1">
                              {h.world_cup_champion && (
                                <span>
                                  <span className="font-mono text-[10px] text-amber-400">WC:</span>{' '}
                                  <button
                                    type="button"
                                    onClick={() => onInspect({ kind: 'nation', name: h.world_cup_champion! })}
                                    className="inline-flex items-center gap-1 font-semibold text-amber-300 hover:underline"
                                  >
                                    <NationFlag nation={h.world_cup_champion} size="xs" />
                                    <span>{h.world_cup_champion}</span>
                                  </button>
                                </span>
                              )}
                              {h.nations_league_champion && (
                                <span>
                                  <span className="font-mono text-[10px] text-sky-400">ENL:</span>{' '}
                                  <button
                                    type="button"
                                    onClick={() => onInspect({ kind: 'nation', name: h.nations_league_champion! })}
                                    className="inline-flex items-center gap-1 text-sky-300 hover:underline"
                                  >
                                    <NationFlag nation={h.nations_league_champion} size="xs" />
                                    <span>{h.nations_league_champion}</span>
                                  </button>
                                </span>
                              )}
                              {h.allover_league_champion && (
                                <span>
                                  <span className="font-mono text-[10px] text-emerald-400">AWL:</span>{' '}
                                  <button
                                    type="button"
                                    onClick={() => onInspect({ kind: 'nation', name: h.allover_league_champion! })}
                                    className="inline-flex items-center gap-1 text-emerald-300 hover:underline"
                                  >
                                    <NationFlag nation={h.allover_league_champion} size="xs" />
                                    <span>{h.allover_league_champion}</span>
                                  </button>
                                </span>
                              )}
                            </div>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-violet-300">
                          {h.custom_cup_champions && Object.keys(h.custom_cup_champions).length > 0 ? (
                            <div className="flex flex-wrap gap-x-3 gap-y-1">
                              {Object.entries(h.custom_cup_champions).map(([cupId, club]) => {
                                const cupName =
                                  state.cups?.[cupId]?.shortName ||
                                  state.cups?.[cupId]?.name ||
                                  cupId;
                                return (
                                  <span key={cupId}>
                                    <span className="font-mono text-slate-500">{cupName}:</span>{' '}
                                    <button
                                      type="button"
                                      onClick={() => onInspect({ kind: 'club', name: club })}
                                      className="hover:text-amber-400 hover:underline"
                                    >
                                      {club}
                                    </button>
                                  </span>
                                );
                              })}
                            </div>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-amber-300 font-semibold">
                          {h.ballon_dor ? (
                            <button
                              type="button"
                              onClick={() => onInspect({ kind: 'player', name: h.ballon_dor! })}
                              className="hover:underline"
                            >
                              {h.ballon_dor}
                            </button>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-emerald-300 font-medium">
                          {h.puskas ? (
                            <button
                              type="button"
                              onClick={() => onInspect({ kind: 'player', name: h.puskas! })}
                              className="hover:underline"
                            >
                              {h.puskas}
                            </button>
                          ) : (
                            '—'
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {digest.retiredBdorWinners.length > 0 && (
            <section className="rounded-lg border border-white/10 bg-[#121824] p-5">
              <h2 className="font-display text-base font-semibold text-amber-400">
                Retired Ballon d&apos;Or Legends ({digest.retiredBdorWinners.length})
              </h2>
              <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                {digest.retiredBdorWinners.map((rb) => (
                  <button
                    key={rb.name}
                    type="button"
                    onClick={() =>
                      onInspect({
                        kind: 'player',
                        name: rb.name,
                        club: rb.club_at_retirement,
                        league: rb.league_at_retirement,
                        retired: true,
                      })
                    }
                    className="rounded-md border border-white/10 bg-[#0B0F17]/80 p-4 text-left hover:border-amber-400/40"
                  >
                    <div className="flex items-baseline justify-between">
                      <span className="font-display font-bold text-slate-100">{rb.name}</span>
                      <span className="font-mono text-xs font-semibold text-amber-400">
                        {rb.career_stats.ballon_dor_wins}× BdO
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-slate-400">
                      Retired {rb.retired_year} at {rb.age_at_retirement}yo · {rb.club_at_retirement} ({rb.league_at_retirement})
                    </div>
                    <div className="mt-2 font-mono text-xs text-slate-300 tabular-nums">
                      {rb.career_stats.seasons} yrs · {rb.career_stats.apps} apps · {rb.career_stats.goals}G {rb.career_stats.assists}A
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* TAB 6: WORLD HEALTH & REPUTATION MOVERS */}
      {tab === 'world_health' && (
        <div className="space-y-6">
          {/* World Health KPI Grid */}
          <section className="rounded-lg border border-white/10 bg-[#121824] p-5">
            <h2 className="font-display text-base font-semibold text-slate-100">
              World Health Telemetry — Season {digest.year}
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Global ecosystem diagnostics tracking scoring balance, OVR curve stability, transfer volume, and knockout drama.
            </p>
            {!digest.worldHealth ? (
              <p className="mt-4 text-xs text-slate-500">
                World health telemetry is recorded when simulating a season with the Gen-7.5 engine.
              </p>
            ) : (
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                <div className="rounded-md border border-white/10 bg-[#0B0F17] p-3">
                  <div className="text-[11px] text-slate-400">Matches Played</div>
                  <div className="mt-1 font-mono text-lg font-bold tabular-nums text-slate-100">
                    {digest.worldHealth.games.toLocaleString()}
                  </div>
                </div>
                <div className="rounded-md border border-white/10 bg-[#0B0F17] p-3">
                  <div className="text-[11px] text-slate-400">Goals / Game</div>
                  <div className="mt-1 font-mono text-lg font-bold tabular-nums text-amber-400">
                    {digest.worldHealth.goals_per_game.toFixed(2)}
                  </div>
                </div>
                <div className="rounded-md border border-white/10 bg-[#0B0F17] p-3">
                  <div className="text-[11px] text-slate-400">Home Win / Draw</div>
                  <div className="mt-1 font-mono text-base font-bold tabular-nums text-slate-100">
                    {digest.worldHealth.home_win_pct.toFixed(1)}% / {digest.worldHealth.draw_pct.toFixed(1)}%
                  </div>
                </div>
                <div className="rounded-md border border-white/10 bg-[#0B0F17] p-3">
                  <div className="text-[11px] text-slate-400">Mean OVR · Age</div>
                  <div className="mt-1 font-mono text-base font-bold tabular-nums text-emerald-400">
                    {digest.worldHealth.mean_ovr.toFixed(1)} · {digest.worldHealth.mean_age.toFixed(1)}y
                  </div>
                </div>
                <div className="rounded-md border border-white/10 bg-[#0B0F17] p-3">
                  <div className="text-[11px] text-slate-400">90+ / 95+ Elite</div>
                  <div className="mt-1 font-mono text-base font-bold tabular-nums text-sky-400">
                    {digest.worldHealth.players_90plus} / {digest.worldHealth.players_95plus}
                  </div>
                </div>
                <div className="rounded-md border border-white/10 bg-[#0B0F17] p-3">
                  <div className="text-[11px] text-slate-400">Transfers · ET / Pens</div>
                  <div className="mt-1 font-mono text-base font-bold tabular-nums text-slate-100">
                    {digest.worldHealth.transfers} · {digest.worldHealth.extra_time_games}/{digest.worldHealth.shootouts}
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Reputation Movers + Historical World Health */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-lg border border-white/10 bg-[#121824] p-5">
              <h2 className="font-display text-base font-semibold text-slate-100">
                Club Reputation Drift — Season {digest.year}
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Dynamic club reputation shifts driven by league overachievement, titles, and continental runs.
              </p>
              {!digest.repChanges || digest.repChanges.length === 0 ? (
                <p className="mt-4 text-xs text-slate-500">
                  No club reputation adjustments occurred this season.
                </p>
              ) : (
                <div className="mt-3 max-h-96 overflow-y-auto divide-y divide-white/5 text-xs">
                  {digest.repChanges.map((rc) => (
                    <button
                      key={`${rc.league}_${rc.club}`}
                      type="button"
                      onClick={() => onInspect({ kind: 'club', name: rc.club, league: rc.league })}
                      className="flex w-full items-center justify-between py-2.5 text-left hover:bg-white/[0.04]"
                    >
                      <div>
                        <div className="font-semibold text-slate-100">{rc.club}</div>
                        <div className="font-mono text-[11px] text-slate-500">{rc.league}</div>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <span className="text-slate-400">
                          {rc.old.toFixed(1)} → {rc.new.toFixed(1)}
                        </span>
                        <span
                          className={`ml-2 font-bold ${
                            rc.delta >= 0 ? 'text-emerald-400' : 'text-red-400'
                          }`}
                        >
                          {rc.delta >= 0 ? `+${rc.delta.toFixed(1)}` : rc.delta.toFixed(1)}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-lg border border-white/10 bg-[#121824] p-5">
              <h2 className="font-display text-base font-semibold text-slate-100">
                Multi-Season Ecosystem Trends
              </h2>
              {state.history.filter((h) => h.world).length === 0 ? (
                <p className="mt-4 text-xs text-slate-500">
                  Multi-season trend lines appear as seasons are simulated.
                </p>
              ) : (
                <div className="mt-3 max-h-96 overflow-y-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/10 text-slate-400">
                        <th className="py-1.5">Year</th>
                        <th className="py-1.5 text-right">G/Gm</th>
                        <th className="py-1.5 text-right">Mean OVR</th>
                        <th className="py-1.5 text-right">90+</th>
                        <th className="py-1.5 text-right">Mean Age</th>
                        <th className="py-1.5 text-right">Transfers</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {[...state.history]
                        .reverse()
                        .filter((h) => Boolean(h.world))
                        .map((h) => {
                          const w = h.world!;
                          return (
                            <tr key={h.year} className="hover:bg-white/[0.03]">
                              <td className="py-1.5 font-mono font-bold tabular-nums text-amber-400">
                                {h.year}
                              </td>
                              <td className="py-1.5 text-right font-mono tabular-nums text-slate-200">
                                {w.goals_per_game.toFixed(2)}
                              </td>
                              <td className="py-1.5 text-right font-mono tabular-nums text-emerald-400">
                                {w.mean_ovr.toFixed(1)}
                              </td>
                              <td className="py-1.5 text-right font-mono tabular-nums text-sky-400">
                                {w.players_90plus}
                              </td>
                              <td className="py-1.5 text-right font-mono tabular-nums text-slate-300">
                                {w.mean_age.toFixed(1)}
                              </td>
                              <td className="py-1.5 text-right font-mono tabular-nums text-amber-300">
                                {w.transfers}
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        </div>
      )}
      {/* TAB 7: DYNASTIES & MULTI-SEASON ERAS */}
      {tab === 'dynasties' && (() => {
        const topClub = dynastyReport.clubDynasties[0];
        const longestStreakClub = [...dynastyReport.clubDynasties].sort(
          (a, b) => b.longestLeagueStreak - a.longestLeagueStreak || b.leagueTitles - a.leagueTitles
        )[0];
        const peakWindowClub = [...dynastyReport.clubDynasties].sort(
          (a, b) => b.bestFiveYearTrophies - a.bestFiveYearTrophies || b.totalMajor - a.totalMajor
        )[0];
        const topNation = dynastyReport.nationDynasties[0];

        return (
          <div className="space-y-6">
            {dynastyReport.clubDynasties.length === 0 ? (
              <div className="rounded-lg border border-white/10 bg-[#121824] p-10 text-center text-xs text-slate-400">
                Simulate at least one season to track club dynasties, title streaks, trebles, and golden 5-year windows.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-lg border border-white/10 bg-[#121824] p-4">
                    <div className="text-[11px] text-slate-400">Most Decorated Dynasty</div>
                    {topClub && (
                      <>
                        <button
                          type="button"
                          onClick={() => onInspect({ kind: 'club', name: topClub.club, league: topClub.league || undefined })}
                          className="mt-1 block truncate font-display text-base font-bold text-amber-400 hover:underline"
                        >
                          {topClub.club}
                        </button>
                        <div className="mt-0.5 font-mono text-xs text-slate-300 tabular-nums">
                          {topClub.totalMajor} titles ({topClub.leagueTitles} Lg · {topClub.championsCups} ChCup)
                        </div>
                      </>
                    )}
                  </div>

                  <div className="rounded-lg border border-white/10 bg-[#121824] p-4">
                    <div className="text-[11px] text-slate-400">Longest Tier 1 Title Streak</div>
                    {longestStreakClub && longestStreakClub.longestLeagueStreak > 0 ? (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            onInspect({
                              kind: 'club',
                              name: longestStreakClub.club,
                              league: longestStreakClub.league || undefined,
                            })
                          }
                          className="mt-1 block truncate font-display text-base font-bold text-sky-400 hover:underline"
                        >
                          {longestStreakClub.club}
                        </button>
                        <div className="mt-0.5 font-mono text-xs text-slate-300 tabular-nums">
                          {longestStreakClub.longestLeagueStreak} straight ({longestStreakClub.longestStreakRange})
                        </div>
                      </>
                    ) : (
                      <div className="mt-2 text-xs text-slate-500">Pending Tier 1 history</div>
                    )}
                  </div>

                  <div className="rounded-lg border border-white/10 bg-[#121824] p-4">
                    <div className="text-[11px] text-slate-400">Greatest 5-Season Golden Era</div>
                    {peakWindowClub && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            onInspect({
                              kind: 'club',
                              name: peakWindowClub.club,
                              league: peakWindowClub.league || undefined,
                            })
                          }
                          className="mt-1 block truncate font-display text-base font-bold text-emerald-400 hover:underline"
                        >
                          {peakWindowClub.club}
                        </button>
                        <div className="mt-0.5 font-mono text-xs text-slate-300 tabular-nums">
                          {peakWindowClub.bestFiveYearTrophies} trophies ({peakWindowClub.bestFiveYearRange})
                        </div>
                      </>
                    )}
                  </div>

                  <div className="rounded-lg border border-white/10 bg-[#121824] p-4">
                    <div className="text-[11px] text-slate-400">Top International Nation</div>
                    {topNation ? (
                      <>
                        <button
                          type="button"
                          onClick={() => onInspect({ kind: 'nation', name: topNation.nation })}
                          className="mt-1 inline-flex items-center gap-1.5 font-display text-base font-bold text-amber-300 hover:underline"
                        >
                          <NationFlag nation={topNation.nation} size="xs" />
                          <span>{topNation.nation}</span>
                        </button>
                        <div className="mt-0.5 font-mono text-xs text-slate-300 tabular-nums">
                          {topNation.worldCups} WC · {topNation.enlTitles + topNation.awlTitles} Regional
                        </div>
                      </>
                    ) : (
                      <div className="mt-2 text-xs text-slate-500">No international crowns yet</div>
                    )}
                  </div>
                </div>

                {/* Club Dynasties Leaderboard */}
                <section className="overflow-hidden rounded-lg border border-white/10 bg-[#121824]">
                  <div className="border-b border-white/10 px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display text-base font-semibold text-slate-100">
                      All-Time Club Dynasties, Streaks &amp; Golden Windows ({dynastyReport.clubDynasties.length} Clubs)
                    </h2>
                    <span className="text-xs text-slate-400">
                      Doubles = League + ChCup · Trebles = League + ChCup + CWC
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-white/10 bg-white/[0.02] text-slate-400">
                          <th className="px-4 py-2.5">#</th>
                          <th className="px-3 py-2.5">Club · League</th>
                          <th className="px-3 py-2.5 text-right text-amber-400">Total</th>
                          <th className="px-3 py-2.5 text-right">Lg (T2)</th>
                          <th className="px-3 py-2.5 text-right">ChCup</th>
                          <th className="px-3 py-2.5 text-right">CWC</th>
                          <th className="px-3 py-2.5 text-right">2x / 3x</th>
                          <th className="px-3 py-2.5 text-right">Max Lg Streak</th>
                          <th className="px-3 py-2.5 text-right">Best 5Y Span</th>
                          <th className="px-4 py-2.5 text-right">BdO Players</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5 font-mono tabular-nums">
                        {dynastyReport.clubDynasties.slice(0, 40).map((cd, idx) => (
                          <tr
                            key={cd.club}
                            onClick={() => onInspect({ kind: 'club', name: cd.club, league: cd.league || undefined })}
                            className="cursor-pointer hover:bg-white/[0.04]"
                          >
                            <td className="px-4 py-2.5 text-slate-400">{idx + 1}</td>
                            <td className="px-3 py-2.5 font-sans">
                              <span className="font-semibold text-slate-100">{cd.club}</span>
                              {cd.league && <span className="ml-1.5 font-mono text-[11px] text-slate-500">({cd.league})</span>}
                            </td>
                            <td className="px-3 py-2.5 text-right font-bold text-amber-400">{cd.totalMajor}</td>
                            <td className="px-3 py-2.5 text-right text-slate-200">
                              {cd.leagueTitles}
                              {cd.tier2Titles > 0 ? <span className="text-slate-500"> ({cd.tier2Titles})</span> : ''}
                            </td>
                            <td className="px-3 py-2.5 text-right text-sky-400">
                              {cd.championsCups}
                              {cd.secondChCups > 0 ? <span className="text-slate-500">/{cd.secondChCups}</span> : ''}
                            </td>
                            <td className="px-3 py-2.5 text-right text-emerald-400">{cd.cwcTitles}</td>
                            <td className="px-3 py-2.5 text-right text-slate-300">
                              {cd.doubles}D / {cd.trebles}T
                            </td>
                            <td className="px-3 py-2.5 text-right text-slate-300">
                              {cd.longestLeagueStreak > 0 ? `${cd.longestLeagueStreak} (${cd.longestStreakRange})` : '—'}
                            </td>
                            <td className="px-3 py-2.5 text-right text-emerald-300">
                              {cd.bestFiveYearTrophies > 0 ? `${cd.bestFiveYearTrophies} (${cd.bestFiveYearRange})` : '—'}
                            </td>
                            <td className="px-4 py-2.5 text-right text-amber-300">{cd.bdorWinners}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                {/* National Team Dynasties */}
                {dynastyReport.nationDynasties.length > 0 && (
                  <section className="overflow-hidden rounded-lg border border-white/10 bg-[#121824]">
                    <div className="border-b border-white/10 px-5 py-3.5">
                      <h2 className="font-display text-base font-semibold text-slate-100">
                        International Tournament Dynasties ({dynastyReport.nationDynasties.length} Nations)
                      </h2>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-white/10 bg-white/[0.02] text-slate-400">
                            <th className="px-4 py-2.5">#</th>
                            <th className="px-3 py-2.5">Nation</th>
                            <th className="px-3 py-2.5 text-right text-amber-400">World Cups</th>
                            <th className="px-3 py-2.5 text-right">WC Finals</th>
                            <th className="px-3 py-2.5 text-right">ENL Titles</th>
                            <th className="px-3 py-2.5 text-right">AWL Titles</th>
                            <th className="px-3 py-2.5 text-right">Total</th>
                            <th className="px-4 py-2.5">Winning Years</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5 font-mono tabular-nums">
                          {dynastyReport.nationDynasties.map((nd, idx) => (
                            <tr
                              key={nd.nation}
                              onClick={() => onInspect({ kind: 'nation', name: nd.nation })}
                              className="cursor-pointer hover:bg-white/[0.04]"
                            >
                              <td className="px-4 py-2.5 text-slate-400">{idx + 1}</td>
                              <td className="px-3 py-2.5 font-sans">
                                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-100">
                                  <NationFlag nation={nd.nation} size="xs" />
                                  <span>{nd.nation}</span>
                                </span>
                              </td>
                              <td className="px-3 py-2.5 text-right font-bold text-amber-400">{nd.worldCups}</td>
                              <td className="px-3 py-2.5 text-right text-slate-300">{nd.worldCupFinals}</td>
                              <td className="px-3 py-2.5 text-right text-sky-400">{nd.enlTitles}</td>
                              <td className="px-3 py-2.5 text-right text-emerald-400">{nd.awlTitles}</td>
                              <td className="px-3 py-2.5 text-right font-bold text-slate-100">{nd.totalTitles}</td>
                              <td className="px-4 py-2.5 text-slate-400">
                                {nd.yearsWon.length > 0 ? nd.yearsWon.join(', ') : 'Runner-Up only'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                )}
              </>
            )}
          </div>
        );
      })()}

      {/* TAB: FOLKLORE & ICONIC MOMENTS */}
      {tab === 'folklore' && (() => {
        const goalMap = new Map<string, IconicGoalRecord>();
        for (const g of [
          ...(state.iconic_goals || []),
          ...(state.live_season?.iconicGoals || []),
          ...(digest.iconicGoals || []),
        ]) {
          const existing = goalMap.get(g.id);
          if (!existing || (!existing.aiFolklore && g.aiFolklore)) {
            goalMap.set(g.id, g);
          }
        }
        const allIconicGoals = Array.from(goalMap.values()).sort(
          (a, b) => b.season - a.season || b.puskasScore - a.puskasScore
        );

        const hattrickMap = new Map<string, HistoricalHattrickRecord>();
        const htSources: HistoricalHattrickRecord[] = [
          ...(state.historical_hattricks || []),
          ...(digest.seasonHattricks || []),
          ...(state.live_season?.allHattricks || []).map((h) => ({
            ...h,
            year: h.year ?? state.meta.year,
            id: `ht_${h.year ?? state.meta.year}_${h.player}_${h.club}_${h.opponent}_${h.week ?? 0}`,
          })),
        ];
        for (const h of htSources) {
          const id = h.id || `ht_${h.year}_${h.player}_${h.club}_${h.opponent}_${h.week ?? 0}`;
          const existing = hattrickMap.get(id);
          if (!existing || (!existing.aiFolklore && h.aiFolklore)) {
            hattrickMap.set(id, { ...h, id });
          }
        }
        const allHattricks = Array.from(hattrickMap.values()).sort(
          (a, b) => b.year - a.year || b.goals - a.goals || (b.week ?? 0) - (a.week ?? 0)
        );

        const q = folkloreSearch.trim().toLowerCase();
        const filteredGoals = allIconicGoals.filter((g) => {
          if (!q) return true;
          return (
            g.scorerName.toLowerCase().includes(q) ||
            g.scorerClub.toLowerCase().includes(q) ||
            g.opponent.toLowerCase().includes(q) ||
            g.goalType.toLowerCase().includes(q) ||
            g.competition.toLowerCase().includes(q)
          );
        });
        const filteredHattricks = allHattricks.filter((h) => {
          if (!q) return true;
          return (
            h.player.toLowerCase().includes(q) ||
            h.club.toLowerCase().includes(q) ||
            h.opponent.toLowerCase().includes(q) ||
            h.competition.toLowerCase().includes(q)
          );
        });

        const handleEnhanceGoal = async (g: IconicGoalRecord) => {
          if (enhancingMomentId || !onUpdateState) return;
          setEnhancingMomentId(g.id);
          setFolkloreError(null);
          try {
            const res = await enhanceIconicGoalFolklore(g);
            const formatted = formatFolkloreText(res);
            const nextState: StateFile = JSON.parse(JSON.stringify(state));
            if (nextState.iconic_goals) {
              for (const item of nextState.iconic_goals) {
                if (item.id === g.id) item.aiFolklore = formatted;
              }
            }
            if (nextState.live_season?.iconicGoals) {
              for (const item of nextState.live_season.iconicGoals) {
                if (item.id === g.id) item.aiFolklore = formatted;
              }
            }
            for (const lgObj of Object.values(nextState.players || {})) {
              for (const cl of Object.values(lgObj.clubs || {})) {
                for (const item of cl.iconic_goals || []) {
                  if (item.id === g.id) item.aiFolklore = formatted;
                }
                for (const pl of cl.players || []) {
                  for (const item of pl.iconic_goals || []) {
                    if (item.id === g.id) item.aiFolklore = formatted;
                  }
                }
              }
            }
            onUpdateState(nextState);
          } catch (err) {
            setFolkloreError(err instanceof Error ? err.message : 'Unable to enhance folklore.');
          } finally {
            setEnhancingMomentId(null);
          }
        };

        const handleEnhanceHattrick = async (h: HistoricalHattrickRecord) => {
          const momentId = h.id || `ht_${h.year}_${h.player}_${h.club}_${h.opponent}`;
          if (enhancingMomentId || !onUpdateState) return;
          setEnhancingMomentId(momentId);
          setFolkloreError(null);
          try {
            const res = await enhanceHistoricalHattrickFolklore(h);
            const formatted = formatFolkloreText(res);
            const nextState: StateFile = JSON.parse(JSON.stringify(state));
            nextState.historical_hattricks = nextState.historical_hattricks || [];
            const matchIdx = nextState.historical_hattricks.findIndex(
              (item) =>
                (item.id && item.id === momentId) ||
                (item.year === h.year &&
                  item.player === h.player &&
                  item.opponent === h.opponent &&
                  item.club === h.club)
            );
            if (matchIdx >= 0) {
              nextState.historical_hattricks[matchIdx].aiFolklore = formatted;
              nextState.historical_hattricks[matchIdx].id = momentId;
            } else {
              nextState.historical_hattricks.push({ ...h, id: momentId, aiFolklore: formatted });
            }
            onUpdateState(nextState);
          } catch (err) {
            setFolkloreError(err instanceof Error ? err.message : 'Unable to enhance hat-trick folklore.');
          } finally {
            setEnhancingMomentId(null);
          }
        };

        return (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#121824] p-4">
              <div>
                <h2 className="font-display text-base font-semibold text-amber-300 flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-amber-400" />
                  <span>Folklore &amp; Iconic Moments Archive</span>
                </h2>
                <p className="text-xs text-slate-400">
                  Rare fully documented legendary goals &amp; historic multi-goal performances across eras · Enhance any entry into timeless football folklore
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={folkloreSearch}
                  onChange={(e) => setFolkloreSearch(e.target.value)}
                  placeholder="Filter player, club, competition..."
                  className="w-52 rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                />
                <div className="flex items-center gap-1 rounded-md border border-white/10 bg-[#0B0F17] p-0.5 text-xs">
                  {(
                    [
                      ['all', `All (${filteredGoals.length + filteredHattricks.length})`],
                      ['goals', `Iconic Goals (${filteredGoals.length})`],
                      ['hattricks', `Hat-Tricks (${filteredHattricks.length})`],
                    ] as const
                  ).map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setFolkloreFilter(k)}
                      className={`rounded px-2.5 py-1 transition-colors ${
                        folkloreFilter === k
                          ? 'bg-amber-400 text-[#0B0F17] font-semibold'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {folkloreError && (
              <div className="rounded-md border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300">
                {folkloreError}
              </div>
            )}

            {(folkloreFilter === 'all' || folkloreFilter === 'goals') && (
              <section className="rounded-lg border border-amber-400/25 bg-[#121824] p-5 space-y-3">
                <h3 className="font-display text-sm font-semibold text-amber-300">
                  Rare Documented Iconic Goals ({filteredGoals.length})
                </h3>
                {filteredGoals.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4">
                    No rare documented iconic goals recorded yet. Simulate matches across Tier 1, Champions Cup, World Cup, and CWC stages to unlock legendary goal chronicles.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {filteredGoals.slice(0, 80).map((g) => (
                      <div key={g.id} className="rounded-md border border-white/10 bg-[#0B0F17]/80 p-4 text-xs space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded border border-amber-400/35 bg-amber-400/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                              {g.season} · Wk {g.week} · {g.minute}&apos;
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                onInspect({
                                  kind: 'player',
                                  name: g.scorerName,
                                  club: g.isNationMatch ? undefined : g.scorerClub,
                                  id: g.scorerId,
                                })
                              }
                              className="font-semibold text-slate-100 hover:text-amber-400 hover:underline"
                            >
                              {g.scorerName}
                            </button>
                            <span className="text-slate-400">
                              ({g.scorerClub}) · {g.goalType} vs{' '}
                              <button
                                type="button"
                                onClick={() =>
                                  onInspect(
                                    g.isNationMatch
                                      ? { kind: 'nation', name: g.opponent }
                                      : { kind: 'club', name: g.opponent }
                                  )
                                }
                                className="text-sky-300 hover:underline"
                              >
                                {g.opponent}
                              </button>{' '}
                              ({g.scoreline})
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] font-semibold text-emerald-300">
                              Puskás {g.puskasScore.toFixed(1)}
                            </span>
                            {onUpdateState && (
                              <button
                                type="button"
                                disabled={enhancingMomentId === g.id}
                                onClick={() => handleEnhanceGoal(g)}
                                className="inline-flex items-center gap-1 rounded border border-violet-400/40 bg-violet-500/15 px-2.5 py-1 text-[11px] font-semibold text-violet-200 hover:bg-violet-500/25 disabled:opacity-50"
                              >
                                <Sparkles className="h-3 w-3" />
                                <span>
                                  {enhancingMomentId === g.id
                                    ? 'Enhancing...'
                                    : g.aiFolklore
                                    ? 'Re-enhance Folklore (AI)'
                                    : 'Enhance Folklore (AI)'}
                                </span>
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {g.competition} · {g.stage} · {g.defendersBeatenCount} defenders beaten
                          {g.bestDefenderBeaten
                            ? ` (incl. ${g.bestDefenderBeaten.name}, ${g.bestDefenderBeaten.ovr} OVR)`
                            : ''}
                        </div>
                        <p className="text-slate-200 leading-relaxed">{g.narrative}</p>
                        {g.aiFolklore && (
                          <div className="rounded border border-violet-400/30 bg-violet-500/10 px-3 py-2 text-[11px] text-violet-100 italic">
                            {g.aiFolklore}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {(folkloreFilter === 'all' || folkloreFilter === 'hattricks') && (
              <section className="rounded-lg border border-sky-400/25 bg-[#121824] p-5 space-y-3">
                <h3 className="font-display text-sm font-semibold text-sky-300">
                  Historical Hat-Tricks &amp; Scoring Masterclasses ({filteredHattricks.length})
                </h3>
                {filteredHattricks.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4">
                    No historical hat-tricks archived yet. Simulate seasons or weekly fixtures to build the archive.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {filteredHattricks.slice(0, 80).map((h) => {
                      const momentId = h.id || `ht_${h.year}_${h.player}_${h.club}_${h.opponent}`;
                      return (
                        <div key={momentId} className="rounded-md border border-white/10 bg-[#0B0F17]/80 p-3.5 text-xs space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded border border-sky-400/35 bg-sky-500/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-300">
                                {h.year}{h.week ? ` · Wk ${h.week}` : ''}
                              </span>
                              <button
                                type="button"
                                onClick={() => onInspect({ kind: 'player', name: h.player, club: h.club })}
                                className="font-semibold text-slate-100 hover:text-amber-400 hover:underline"
                              >
                                {h.player}
                              </button>
                              <span className="font-mono font-bold text-amber-400">
                                {h.goals}G
                              </span>
                              <span className="text-slate-400">
                                ({h.club}) vs{' '}
                                <button
                                  type="button"
                                  onClick={() => onInspect({ kind: 'club', name: h.opponent })}
                                  className="text-slate-200 hover:underline"
                                >
                                  {h.opponent}
                                </button>{' '}
                                ({h.score})
                              </span>
                            </div>
                            {onUpdateState && (
                              <button
                                type="button"
                                disabled={enhancingMomentId === momentId}
                                onClick={() => handleEnhanceHattrick(h)}
                                className="inline-flex items-center gap-1 rounded border border-violet-400/40 bg-violet-500/15 px-2.5 py-1 text-[11px] font-semibold text-violet-200 hover:bg-violet-500/25 disabled:opacity-50"
                              >
                                <Sparkles className="h-3 w-3" />
                                <span>
                                  {enhancingMomentId === momentId
                                    ? 'Enhancing...'
                                    : h.aiFolklore
                                    ? 'Re-enhance Match (AI)'
                                    : 'Enhance Folklore (AI)'}
                                </span>
                              </button>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {h.competition}
                            {h.league ? ` (${h.league})` : ''} · Minutes:{' '}
                            <span className="font-mono text-slate-300">
                              {h.minutes.map((m) => `${m}'`).join(', ')}
                            </span>
                            {h.motm ? ` · MOTM: ${h.motm}` : ''}
                          </div>
                          {h.aiFolklore && (
                            <div className="rounded border border-violet-400/30 bg-violet-500/10 px-3 py-2 text-[11px] text-violet-100 italic">
                              {h.aiFolklore}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}
          </div>
        );
      })()}
    </div>
  );
}
