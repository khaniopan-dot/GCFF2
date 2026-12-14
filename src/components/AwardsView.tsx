import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { computeBallonDorFromState } from '../engine/ballonDor';
import { computeGoldenBoyAndTots } from '../engine/awardsExtra';
import { getLeagueTier } from '../engine/constants';
import { formatMarketValue, posSuffix } from '../engine/generator';
import { NationFlag } from './common/NationFlag';
import { StudioIcon } from './common/StudioIcon';
import {
  computeMiscAwards,
  getAlloverLeaguePastWinners,
  getAwardPastWinners,
  getNationsLeaguePastWinners,
  getSecondChampionsCupPastWinners,
  getWorldCupPastWinners,
} from '../utils/worldAnalytics';
import { computeLoanAndMarketRoi } from '../utils/universeObservatory';
import { ShotBreakdownPanel } from './ShotBreakdownPanel';
import type { InspectorTarget, MatchesDatabase, RetirementReason, StateFile, YearbookDigest } from '../types/gcff';

function getRetirementTag(reason?: RetirementReason): { label: string; cls: string } | null {
  switch (reason) {
    case 'CAREER_ENDING_INJURY':
      return { label: 'Career-Ending Injury', cls: 'border-red-500/40 bg-red-500/15 text-red-300' };
    case 'EARLY_PHYSICAL_DECLINE':
      return { label: 'Early Decline', cls: 'border-orange-500/40 bg-orange-500/15 text-orange-300' };
    case 'LACK_OF_PLAYING_TIME':
      return { label: 'Lack of Playing Time', cls: 'border-amber-500/40 bg-amber-500/15 text-amber-300' };
    case 'LOSS_OF_MOTIVATION':
      return { label: 'Loss of Motivation', cls: 'border-violet-500/40 bg-violet-500/15 text-violet-300' };
    case 'VETERAN_LONGEVITY':
      return { label: 'Veteran Longevity', cls: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300' };
    default:
      return null;
  }
}

export type AwardsTab = 'ballon' | 'tots' | 'leagues' | 'international' | 'transfers' | 'medical' | 'past_winners' | 'misc' | 'goal_dna';

interface AwardsViewProps {
  state: StateFile;
  matchesDb?: MatchesDatabase | null;
  digest: YearbookDigest;
  saveId?: string;
  years?: number[];
  initialTab?: AwardsTab;
  onInspect: (target: InspectorTarget) => void;
  onAttachMatchesFile?: (file: File) => void;
}

const BDOR_POS_FILTERS = ['ALL', 'GK', 'CB', 'LB', 'RB', 'CDM', 'CM', 'CAM', 'LM', 'RM', 'LW', 'RW', 'ST'];

export function AwardsView({
  state,
  matchesDb = null,
  digest,
  saveId,
  years = [],
  initialTab,
  onInspect,
  onAttachMatchesFile,
}: AwardsViewProps) {
  const [tab, setTab] = useState<AwardsTab>(initialTab || 'ballon');

  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);
  const [transferFilter, setTransferFilter] = useState<'all' | 'bdor' | 'inform' | 'veteran'>('all');
  const [loanStatusFilter, setLoanStatusFilter] = useState<'ALL' | 'ACTIVE' | 'RETURNED' | 'RECALLED' | 'OPTION_EXERCISED'>('ALL');
  const [transferSearch, setTransferSearch] = useState<string>('');
  const [bdorLimit, setBdorLimit] = useState<number>(25);
  const [bdorSearch, setBdorSearch] = useState<string>('');
  const [bdorPos, setBdorPos] = useState<string>('ALL');

  const leagueCodes = useMemo(() => Object.keys(state.players || {}), [state.players]);
  const hasTier2 = useMemo(
    () => leagueCodes.some((lg) => getLeagueTier(lg, state.players?.[lg]) === 2),
    [leagueCodes, state.players]
  );
  const [leagueAwardsTier, setLeagueAwardsTier] = useState<'1' | '2' | 'ALL'>('1');
  const [archiveTier, setArchiveTier] = useState<'1' | '2' | 'ALL'>('1');
  const [transferTierFilter, setTransferTierFilter] = useState<'all' | 'step_up' | 'tier2'>('all');

  const archiveLeagueOptions = useMemo(() => {
    if (!hasTier2 || archiveTier === 'ALL') return leagueCodes;
    const filtered = leagueCodes.filter(
      (lg) => String(getLeagueTier(lg, state.players?.[lg])) === archiveTier
    );
    return filtered.length ? filtered : leagueCodes;
  }, [hasTier2, archiveTier, leagueCodes, state.players]);

  const [archiveLeague, setArchiveLeague] = useState<string>(leagueCodes[0] || 'RPL');
  const activeArchiveLg = archiveLeagueOptions.includes(archiveLeague)
    ? archiveLeague
    : archiveLeagueOptions[0] || '';

  const deferredTransferSearch = useDeferredValue(transferSearch);
  const deferredBdorSearch = useDeferredValue(bdorSearch);

  const isLiveMode = Boolean(state.live_season && !state.live_season.seasonEnded);
  const liveWeek = state.live_season?.currentWeek ?? 0;
  const isLeagueComplete = !isLiveMode || liveWeek >= 40;
  const isCeremonyComplete = !isLiveMode || Boolean(state.live_season?.awardsCeremonyCompleted);
  const pendingDeals = useMemo(
    () => [
      ...(state.live_season?.preAgreedTransfers || []),
      ...(state.live_season?.nextSummerPreAgreed || []),
    ],
    [state.live_season?.preAgreedTransfers, state.live_season?.nextSummerPreAgreed]
  );

  const pastAwards = useMemo(
    () =>
      tab === 'past_winners'
        ? getAwardPastWinners(state)
        : { ballonDor: [], worldGoldenBoot: [], managerOfSeason: [], puskas: [], leagueHistory: [] },
    [tab, state]
  );
  const secCupPastWinners = useMemo(
    () => (tab === 'past_winners' ? getSecondChampionsCupPastWinners(state) : []),
    [tab, state]
  );
  const miscAwards = useMemo(() => (tab === 'misc' ? computeMiscAwards(state) : []), [tab, state]);
  const loanMarketRoi = useMemo(
    () => (tab === 'transfers' ? computeLoanAndMarketRoi(state, digest) : null),
    [tab, state, digest]
  );

  const LIST_PAGE_SIZE = 60;
  const [transfersPage, setTransfersPage] = useState(1);
  const [loansPage, setLoansPage] = useState(1);
  const [rejectedPage, setRejectedPage] = useState(1);
  const [retirementsPage, setRetirementsPage] = useState(1);
  const [injuriesPage, setInjuriesPage] = useState(1);
  const [milestonesPage, setMilestonesPage] = useState(1);

  useEffect(() => {
    setTransfersPage(1);
    setLoansPage(1);
    setRejectedPage(1);
  }, [deferredTransferSearch, transferFilter, transferTierFilter, loanStatusFilter, digest.year]);

  useEffect(() => {
    setRetirementsPage(1);
    setInjuriesPage(1);
    setMilestonesPage(1);
  }, [digest.year]);

  const extraAwards = useMemo(() => {
    if (tab !== 'tots') {
      return {
        goldenBoy: digest.goldenBoy || [],
        worldTots: digest.worldTots || null,
        leagueTots: digest.leagueTots || {},
      };
    }
    if (digest.goldenBoy?.length && digest.worldTots) {
      return {
        goldenBoy: digest.goldenBoy,
        worldTots: digest.worldTots,
        leagueTots: digest.leagueTots || {},
      };
    }
    return computeGoldenBoyAndTots(state, matchesDb ?? null);
  }, [tab, digest.goldenBoy, digest.worldTots, digest.leagueTots, state, matchesDb]);

  const totsLeagueCodes = useMemo(() => Object.keys(extraAwards.leagueTots || {}), [extraAwards.leagueTots]);
  const [selectedTotsLeague, setSelectedTotsLeague] = useState<string>(leagueCodes[0] || 'RPL');
  const activeTotsLeague = totsLeagueCodes.includes(selectedTotsLeague)
    ? selectedTotsLeague
    : totsLeagueCodes[0] || '';

  const bdorPool = useMemo(() => {
    if (tab !== 'ballon') return [];
    const stored = digest.ballonDor?.top_100;
    if (stored && stored.length > 10) return stored;
    const computed = computeBallonDorFromState(
      state,
      matchesDb ?? null,
      digest.ballonDor?.num_coaches || 500,
      state.meta?.seed ?? state.meta?.year * 7919,
      digest.ballonDor?.top_10
    );
    if (computed?.top_100 && computed.top_100.length > (stored?.length || 0)) {
      return computed.top_100;
    }
    return stored?.length ? stored : digest.ballonDor?.top_10 || [];
  }, [tab, digest.ballonDor, state, matchesDb]);

  const filteredBdor = useMemo(() => {
    if (tab !== 'ballon') return [];
    const q = deferredBdorSearch.trim().toLowerCase();
    return bdorPool
      .filter((p) => {
        if (bdorPos !== 'ALL' && p.position !== bdorPos) return false;
        if (q) {
          const hit =
            p.name.toLowerCase().includes(q) ||
            p.club.toLowerCase().includes(q) ||
            p.league.toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .slice(0, bdorLimit);
  }, [tab, bdorPool, bdorPos, deferredBdorSearch, bdorLimit]);

  const filteredTransfers = useMemo(() => {
    if (tab !== 'transfers') return [];
    const q = deferredTransferSearch.trim().toLowerCase();
    return digest.thisSeasonTransfers.filter((t) => {
      if (transferFilter === 'bdor' && !(t.bdor_wins_at_transfer > 0)) return false;
      if (
        transferFilter === 'inform' &&
        !(t.prev_goals >= 15 || (t.prev_rating >= 7.5 && t.prev_rating > 0))
      ) {
        return false;
      }
      if (transferFilter === 'veteran' && t.age_at_transfer < 34) return false;
      const fromTier = t.from_lg === 'FA' ? undefined : t.from_tier ?? getLeagueTier(t.from_lg, state.players?.[t.from_lg]);
      const toTier = t.to_lg === 'FA' ? undefined : t.to_tier ?? getLeagueTier(t.to_lg, state.players?.[t.to_lg]);
      if (transferTierFilter === 'step_up' && !(fromTier === 2 && toTier === 1)) return false;
      if (transferTierFilter === 'tier2' && fromTier !== 2 && toTier !== 2) return false;
      if (q) {
        const hit =
          t.player_name.toLowerCase().includes(q) ||
          t.from.toLowerCase().includes(q) ||
          t.to.toLowerCase().includes(q) ||
          t.player_pos.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [tab, digest.thisSeasonTransfers, transferFilter, transferTierFilter, deferredTransferSearch, state.players]);

  const loansLedger = useMemo(() => {
    if (tab !== 'transfers') {
      return {
        totalCount: 0,
        activeCount: 0,
        returnedCount: 0,
        optionExercisedCount: 0,
        avgWageSplit: 0,
        filtered: [] as NonNullable<YearbookDigest['thisSeasonLoans']>,
      };
    }
    const rawLoans = digest.thisSeasonLoans || state.live_season?.seasonLoans || [];
    if (rawLoans.length === 0) {
      return {
        totalCount: 0,
        activeCount: 0,
        returnedCount: 0,
        optionExercisedCount: 0,
        avgWageSplit: 0,
        filtered: [] as typeof rawLoans,
      };
    }
    const enrichedLoanMap = new Map(
      (loanMarketRoi?.topLoans || []).map((entry) => [entry.loan.id, entry.loan])
    );
    const seasonLoans = rawLoans.map((l) => enrichedLoanMap.get(l.id) || l);
    const q = deferredTransferSearch.trim().toLowerCase();
    let activeCount = 0;
    let returnedCount = 0;
    let optionExercisedCount = 0;
    let wageSum = 0;
    const filtered: typeof seasonLoans = [];
    for (const l of seasonLoans) {
      if (l.status === 'ACTIVE') activeCount++;
      else if (l.status === 'RETURNED' || l.status === 'RECALLED') returnedCount++;
      else if (l.status === 'OPTION_EXERCISED') optionExercisedCount++;
      const w = l.wageSplitPct || 0;
      wageSum += w <= 1 ? Math.round(w * 100) : Math.round(w);

      if (loanStatusFilter !== 'ALL' && l.status !== loanStatusFilter) continue;
      if (
        q &&
        !l.playerName.toLowerCase().includes(q) &&
        !l.from.toLowerCase().includes(q) &&
        !l.to.toLowerCase().includes(q) &&
        !l.position.toLowerCase().includes(q) &&
        !(l.reason || '').toLowerCase().includes(q)
      ) {
        continue;
      }
      filtered.push(l);
    }
    return {
      totalCount: seasonLoans.length,
      activeCount,
      returnedCount,
      optionExercisedCount,
      avgWageSplit: Math.round(wageSum / Math.max(1, seasonLoans.length)),
      filtered,
    };
  }, [tab, digest.thisSeasonLoans, state.live_season?.seasonLoans, loanMarketRoi, deferredTransferSearch, loanStatusFilter]);

  const filteredRejectedTransfers = useMemo(() => {
    if (tab !== 'transfers') return [];
    const list = digest.rejectedTransfers || [];
    const q = deferredTransferSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (r) =>
        r.player_name.toLowerCase().includes(q) ||
        r.from.toLowerCase().includes(q) ||
        r.to.toLowerCase().includes(q) ||
        r.reason.toLowerCase().includes(q)
    );
  }, [tab, digest.rejectedTransfers, deferredTransferSearch]);

  const sortedRetirements = useMemo(() => {
    if (tab !== 'medical') return [];
    return [...digest.retiredThisYear].sort(
      (a, b) => b.career_ballon_dor_wins - a.career_ballon_dor_wins || b.career_goals - a.career_goals
    );
  }, [tab, digest.retiredThisYear]);

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 px-6 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-100">
            Season {digest.year} Awards, Transfers &amp; Ledger
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Ballon d&apos;Or 500-coach vote · League honors · Clinical xG · Greed, Mind &amp; Survival
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-white/10 bg-[#121824] p-1">
          <button
            type="button"
            onClick={() => setTab('ballon')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
              tab === 'ballon' ? 'bg-amber-400 text-[#0B0F17] font-semibold' : 'text-slate-300 hover:text-white'
            }`}
          >
            Ballon d&apos;Or &amp; xG
          </button>
          <button
            type="button"
            onClick={() => setTab('tots')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
              tab === 'tots' ? 'bg-amber-400 text-[#0B0F17] font-semibold' : 'text-slate-300 hover:text-white'
            }`}
          >
            TOTS &amp; Golden Boy
          </button>
          <button
            type="button"
            onClick={() => setTab('leagues')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
              tab === 'leagues' ? 'bg-amber-400 text-[#0B0F17] font-semibold' : 'text-slate-300 hover:text-white'
            }`}
          >
            League Awards
          </button>
          <button
            type="button"
            onClick={() => setTab('international')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
              tab === 'international' ? 'bg-amber-400 text-[#0B0F17] font-semibold' : 'text-slate-300 hover:text-white'
            }`}
          >
            International Honors
          </button>
          <button
            type="button"
            onClick={() => setTab('transfers')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
              tab === 'transfers' ? 'bg-amber-400 text-[#0B0F17] font-semibold' : 'text-slate-300 hover:text-white'
            }`}
          >
            Transfers &amp; Morale ({digest.thisSeasonTransfers.length}
            {pendingDeals.length > 0 ? ` · ${pendingDeals.length} Pending` : ''})
          </button>
          <button
            type="button"
            onClick={() => setTab('medical')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
              tab === 'medical' ? 'bg-amber-400 text-[#0B0F17] font-semibold' : 'text-slate-300 hover:text-white'
            }`}
          >
            Injuries &amp; Retirements
          </button>
          <button
            type="button"
            onClick={() => setTab('past_winners')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
              tab === 'past_winners' ? 'bg-amber-400 text-[#0B0F17] font-semibold' : 'text-slate-300 hover:text-white'
            }`}
          >
            Past Winners Archive
          </button>
          <button
            type="button"
            onClick={() => setTab('misc')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
              tab === 'misc' ? 'bg-amber-400 text-[#0B0F17] font-semibold' : 'text-slate-300 hover:text-white'
            }`}
          >
            Misc Awards ({miscAwards.filter((m) => Boolean(m.winner)).length})
          </button>
          <button
            type="button"
            onClick={() => setTab('goal_dna')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
              tab === 'goal_dna' ? 'bg-amber-400 text-[#0B0F17] font-semibold' : 'text-slate-300 hover:text-white'
            }`}
          >
            Goal &amp; Shot DNA
          </button>
        </div>
      </div>

      {/* TAB 1: BALLON D'OR & SCORING / xG */}
      {tab === 'ballon' && (
        <div className="space-y-6">
          {state.live_season && !state.live_season.awardsCeremonyCompleted && (
            <section className="rounded-lg border border-amber-400/30 bg-[#121824] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                <div>
                  <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-slate-100">
                    <StudioIcon name="trophy" size="md" alt="Live Ballon d'Or Race" />
                    <span>
                      Live Ballon d&apos;Or Suspense Standings · Week {state.live_season.currentWeek}/52
                    </span>
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Live projection powered by the official 500-coach prestige formula (friendlies excluded) — the final ballot locks on{' '}
                    <span className="font-semibold text-amber-300">Ceremony Night (Week 49)</span>.
                  </p>
                </div>
                <span className="border border-amber-400/40 bg-amber-400/10 px-2.5 py-1 font-mono text-[11px] font-semibold text-amber-300 tabular-nums">
                  LIVE RACE · {state.live_season.liveBallonDorRace?.length || 0} CONTENDERS
                </span>
              </div>

              {state.live_season.liveBallonDorRace?.length ? (
                <div className="mt-3 max-h-[540px] overflow-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/10 text-slate-400">
                        <th className="px-3 py-2 font-medium">#</th>
                        <th className="px-2 py-2 font-medium">Move</th>
                        <th className="px-3 py-2 font-medium">Player</th>
                        <th className="px-3 py-2 font-medium">Club &amp; League</th>
                        <th className="px-2 py-2 text-right font-medium">OVR</th>
                        <th className="px-2 py-2 text-right font-medium">Apps</th>
                        <th className="px-2 py-2 text-right font-medium">G</th>
                        <th className="px-2 py-2 text-right font-medium">A</th>
                        <th className="px-2 py-2 text-right font-medium">CS</th>
                        <th className="px-2 py-2 text-right font-medium">MOTM</th>
                        <th className="px-2 py-2 text-right font-medium">Avg</th>
                        <th className="px-3 py-2 text-right font-medium">Prestige Index</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {state.live_season.liveBallonDorRace.map((c) => {
                        const d = c.delta ?? 0;
                        return (
                          <tr
                            key={c.id}
                            onClick={() =>
                              onInspect({ kind: 'player', name: c.name, club: c.club, league: c.league })
                            }
                            className="cursor-pointer hover:bg-white/[0.04]"
                          >
                            <td className="px-3 py-2.5 font-mono font-bold tabular-nums text-amber-400">
                              {c.rank}
                            </td>
                            <td className="px-2 py-2.5 font-mono text-[11px] font-semibold tabular-nums">
                              {d > 0 ? (
                                <span className="text-emerald-400">▲{d}</span>
                              ) : d < 0 ? (
                                <span className="text-rose-400">▼{Math.abs(d)}</span>
                              ) : (
                                <span className="text-slate-600">—</span>
                              )}
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="font-semibold text-slate-100">{c.name}</div>
                              <div className="text-[11px] text-slate-400">
                                {c.position} · {c.age}yo
                              </div>
                            </td>
                            <td className="px-3 py-2.5 text-slate-300">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onInspect({ kind: 'club', name: c.club, league: c.league });
                                }}
                                className="hover:text-amber-400 hover:underline"
                              >
                                {c.club}
                              </button>
                              <span className="ml-1.5 font-mono text-[11px] text-slate-500">
                                ({c.league})
                              </span>
                            </td>
                            <td className="px-2 py-2.5 text-right font-mono tabular-nums text-slate-200">
                              {c.overall}
                            </td>
                            <td className="px-2 py-2.5 text-right font-mono tabular-nums text-slate-300">
                              {c.apps}
                            </td>
                            <td className="px-2 py-2.5 text-right font-mono tabular-nums text-slate-200">
                              {c.goals}
                            </td>
                            <td className="px-2 py-2.5 text-right font-mono tabular-nums text-slate-200">
                              {c.assists}
                            </td>
                            <td className="px-2 py-2.5 text-right font-mono tabular-nums text-slate-400">
                              {c.clean_sheets}
                            </td>
                            <td className="px-2 py-2.5 text-right font-mono tabular-nums text-slate-300">
                              {c.motm}
                            </td>
                            <td className="px-2 py-2.5 text-right font-mono tabular-nums text-emerald-300">
                              {c.avg_rating.toFixed(2)}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono font-bold tabular-nums text-amber-300">
                              {c.score.toFixed(1)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="py-8 text-center text-xs text-slate-500">
                  Live race contenders unlock once clubs begin domestic matchweeks.
                </p>
              )}
            </section>
          )}

          {(!state.live_season || state.live_season.awardsCeremonyCompleted) && (
          <section className="rounded-lg border border-white/10 bg-[#121824] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
              <div>
                <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-slate-100">
                  <StudioIcon name="trophy" size="md" alt="Ballon d'Or Trophy" />
                  <span>
                    Ballon d&apos;Or — Top {bdorPool.length || 10} ({digest.ballonDor?.num_coaches || 500} Head-Coach Vote)
                  </span>
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  Prestige weighted by position rating, G/A, league tier &amp; finish, Champions Cup
                  run, CWC run, club reputation, clean sheets &amp; MOTM. Ghost rule excludes &lt;40% league apps.
                </p>
              </div>

              {bdorPool.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={bdorSearch}
                    onChange={(e) => setBdorSearch(e.target.value)}
                    placeholder="Filter player or club..."
                    className="w-40 rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                  <select
                    value={bdorPos}
                    onChange={(e) => setBdorPos(e.target.value)}
                    aria-label="Filter Ballon d'Or position"
                    className="rounded-md border border-white/10 bg-[#0B0F17] px-2 py-1 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
                  >
                    {BDOR_POS_FILTERS.map((pos) => (
                      <option key={pos} value={pos}>
                        {pos === 'ALL' ? 'All Pos' : pos}
                      </option>
                    ))}
                  </select>
                  <div className="flex items-center gap-1 rounded-md border border-white/10 bg-[#0B0F17] p-0.5 text-xs">
                    {[10, 25, 50, 100].map((lim) => (
                      <button
                        key={lim}
                        type="button"
                        onClick={() => setBdorLimit(lim)}
                        className={`rounded px-2 py-0.5 font-mono transition-colors ${
                          bdorLimit === lim
                            ? 'bg-amber-400 text-[#0B0F17] font-semibold'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {lim === 100 ? `All (${bdorPool.length})` : `Top ${lim}`}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {bdorPool.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">
                Ballon d&apos;Or voting data is generated when simulating a season or reaching Week 49 Ceremony Night.
              </p>
            ) : filteredBdor.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">
                No Ballon d&apos;Or candidates matched your position/search filter.
              </p>
            ) : (
              <div className="mt-3 max-h-[620px] overflow-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-slate-400">
                      <th className="px-3 py-2 font-medium">#</th>
                      <th className="px-3 py-2 font-medium">Player</th>
                      <th className="px-3 py-2 font-medium">Club &amp; Campaign</th>
                      <th className="px-2 py-2 text-right font-medium">OVR</th>
                      <th className="px-2 py-2 text-right font-medium">Apps</th>
                      <th className="px-2 py-2 text-right font-medium">G</th>
                      <th className="px-2 py-2 text-right font-medium">A</th>
                      <th className="px-2 py-2 text-right font-medium">MOTM</th>
                      <th className="px-2 py-2 text-right font-medium">Avg</th>
                      <th className="px-2 py-2 text-right font-medium">Prestige</th>
                      <th className="px-3 py-2 text-right font-medium">Votes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {filteredBdor.map((p) => (
                      <tr
                        key={`${p.rank}_${p.name}`}
                        onClick={() =>
                          onInspect({ kind: 'player', name: p.name, club: p.club, league: p.league })
                        }
                        className="cursor-pointer hover:bg-white/[0.04]"
                      >
                        <td className="px-3 py-2.5 font-mono font-bold tabular-nums text-amber-400">
                          {p.rank}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-slate-100">{p.name}</div>
                          <div className="text-[11px] text-slate-400">
                            {p.position} · {p.age}yo
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-slate-300">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onInspect({ kind: 'club', name: p.club, league: p.league });
                            }}
                            className="hover:text-amber-400 hover:underline"
                          >
                            {p.club}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onInspect({ kind: 'league', code: p.league });
                            }}
                            className="ml-1 text-slate-500 hover:text-sky-400"
                          >
                            ({p.league} · T{getLeagueTier(p.league, state.players?.[p.league])}
                            {p.league_pos ? ` · ${p.league_pos}${posSuffix(p.league_pos)}` : ''})
                          </button>
                          {(p.champions_run || p.cup_run || p.intl_run) && (
                            <div className="text-[11px] text-sky-400">
                              {[
                                p.champions_run ? `ChCup ${p.champions_run}` : '',
                                p.cup_run ? `CWC ${p.cup_run}` : '',
                                p.intl_run
                                  ? `${p.intl_run}${p.intl_caps ? ` (${p.intl_caps} caps, ${p.intl_goals || 0}G)` : ''}`
                                  : '',
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </div>
                          )}
                        </td>
                        <td className="px-2 py-2.5 text-right font-mono tabular-nums">{p.overall}</td>
                        <td className="px-2 py-2.5 text-right font-mono tabular-nums">{p.apps}</td>
                        <td className="px-2 py-2.5 text-right font-mono tabular-nums">{p.goals}</td>
                        <td className="px-2 py-2.5 text-right font-mono tabular-nums">{p.assists}</td>
                        <td className="px-2 py-2.5 text-right font-mono tabular-nums">{p.motm}</td>
                        <td className="px-2 py-2.5 text-right font-mono tabular-nums text-emerald-400">
                          {p.avg_rating.toFixed(2)}
                        </td>
                        <td className="px-2 py-2.5 text-right font-mono tabular-nums text-slate-300">
                          {p.prestige.toFixed(2)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-amber-400">
                          {p.votes} <span className="text-[11px] font-normal text-slate-400">({p.vote_pct}%)</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          )}

          {/* Top 10 Global Scorers & Clinical Finishers */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-lg border border-white/10 bg-[#121824] p-5">
              <h2 className="font-display text-base font-semibold text-slate-100">
                Top 10 Global Scorers
              </h2>
              <table className="mt-3 w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-slate-400">
                    <th className="py-2">#</th>
                    <th className="py-2">Player</th>
                    <th className="py-2 text-right">G</th>
                    <th className="py-2 text-right">xG</th>
                    <th className="py-2 text-right">A</th>
                    <th className="py-2 text-right">Avg</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {digest.topScorers.map((p, idx) => (
                    <tr
                      key={p.name}
                      onClick={() =>
                        onInspect({ kind: 'player', name: p.name, club: p.club, league: p.league })
                      }
                      className="cursor-pointer hover:bg-white/[0.04]"
                    >
                      <td className="py-2 font-mono text-slate-400 tabular-nums">{idx + 1}</td>
                      <td className="py-2">
                        <div className="font-medium text-slate-100">{p.name}</div>
                        <div className="text-[11px] text-slate-400">
                          {p.club} · {p.league}
                        </div>
                      </td>
                      <td className="py-2 text-right font-mono font-bold tabular-nums text-amber-400">
                        {p.goals}
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums text-slate-400">
                        {p.xg.toFixed(1)}
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums text-slate-300">{p.assists}</td>
                      <td className="py-2 text-right font-mono tabular-nums text-emerald-400">
                        {p.avg.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section className="rounded-lg border border-white/10 bg-[#121824] p-5">
              <h2 className="font-display text-base font-semibold text-slate-100">
                Clinical Finishers — Goals vs. xG (Min 8 Goals)
              </h2>
              <table className="mt-3 w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-slate-400">
                    <th className="py-2">#</th>
                    <th className="py-2">Player</th>
                    <th className="py-2 text-right">Goals</th>
                    <th className="py-2 text-right">xG</th>
                    <th className="py-2 text-right">G − xG</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {digest.clinicalFinishers.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-500">
                        No qualifying finishers yet.
                      </td>
                    </tr>
                  ) : (
                    digest.clinicalFinishers.map((p, idx) => (
                      <tr
                        key={p.name}
                        onClick={() =>
                          onInspect({ kind: 'player', name: p.name, club: p.club, league: p.league })
                        }
                        className="cursor-pointer hover:bg-white/[0.04]"
                      >
                        <td className="py-2 font-mono text-slate-400 tabular-nums">{idx + 1}</td>
                        <td className="py-2">
                          <div className="font-medium text-slate-100">{p.name}</div>
                          <div className="text-[11px] text-slate-400">
                            {p.club} · {p.league}
                          </div>
                        </td>
                        <td className="py-2 text-right font-mono font-bold tabular-nums text-slate-100">
                          {p.goals}
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums text-slate-400">
                          {p.xg.toFixed(1)}
                        </td>
                        <td
                          className={`py-2 text-right font-mono font-semibold tabular-nums ${
                            p.diff >= 0 ? 'text-emerald-400' : 'text-red-400'
                          }`}
                        >
                          {p.diff >= 0 ? `+${p.diff.toFixed(1)}` : p.diff.toFixed(1)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </section>
          </div>

          {/* FIFA Puskas Award — Goal of the Season & Top 5 Contenders */}
          {(() => {
            const puskasWinner = digest.puskas || state.live_season?.puskasWinner || null;
            const puskasTop5 = (digest.puskasTop5 && digest.puskasTop5.length > 0)
              ? digest.puskasTop5
              : state.live_season?.puskasTop5 || [];
            if (!puskasWinner && puskasTop5.length === 0) return null;
            return (
              <section className="rounded-lg border border-amber-400/25 bg-[#121824] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                  <div>
                    <h2 className="font-display text-base font-semibold text-amber-300">
                      FIFA Puskás Award — Goal of the Season
                    </h2>
                    <p className="text-[11px] text-slate-400">
                      Scored by goal technical difficulty, stage leverage, defenders beaten, opponent quality, and distance
                    </p>
                  </div>
                  <span className="rounded border border-amber-400/35 bg-amber-400/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                    {isCeremonyComplete ? `Official ${digest.year} Winner` : `Live Contenders · Wk ${liveWeek}`}
                  </span>
                </div>

                {puskasWinner && (
                  <div className="rounded-lg border border-amber-400/35 bg-gradient-to-br from-amber-400/[0.08] via-[#0B0F17] to-[#0B0F17] p-4 space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded border border-amber-400/40 bg-amber-400/15 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-amber-300">
                            #1 Puskás Winner
                          </span>
                          <span className="rounded border border-sky-400/30 bg-sky-400/10 px-2 py-0.5 font-mono text-[10px] text-sky-300">
                            {puskasWinner.goalType}
                          </span>
                          <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                            {puskasWinner.minute}&apos;{puskasWinner.week ? ` · Wk ${puskasWinner.week}` : ''}
                          </span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-baseline gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              onInspect({
                                kind: 'player',
                                name: puskasWinner.playerName,
                                club: puskasWinner.club,
                                league: puskasWinner.league,
                                id: puskasWinner.playerId,
                              })
                            }
                            className="font-display text-lg font-bold text-slate-100 hover:text-amber-300 hover:underline text-left"
                          >
                            {puskasWinner.playerName}
                          </button>
                          <span className="font-mono text-xs text-slate-400">{puskasWinner.position}</span>
                          <button
                            type="button"
                            onClick={() =>
                              onInspect({
                                kind: 'club',
                                name: puskasWinner.club,
                                league: puskasWinner.league,
                              })
                            }
                            className="text-xs font-medium text-emerald-300 hover:text-amber-300 hover:underline"
                          >
                            {puskasWinner.club} ({puskasWinner.league})
                          </button>
                        </div>
                        <div className="mt-0.5 text-xs text-slate-400">
                          vs <span className="text-slate-200 font-medium">{puskasWinner.opponent}</span> ·{' '}
                          {puskasWinner.competition} ({puskasWinner.stage}) · Final Score {puskasWinner.scoreline}
                          {puskasWinner.defendersBeatenCount > 0 && (
                            <span className="text-sky-300">
                              {' '}· Beat {puskasWinner.defendersBeatenCount} defender{puskasWinner.defendersBeatenCount > 1 ? 's' : ''}
                              {puskasWinner.bestDefenderBeatenName ? ` (incl. ${puskasWinner.bestDefenderBeatenName})` : ''}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono text-[10px] uppercase text-slate-400">Puskás Index</div>
                        <div className="font-mono text-2xl font-bold text-amber-300 tabular-nums">
                          {puskasWinner.puskasScore.toFixed(1)}
                        </div>
                      </div>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-300">
                      {puskasWinner.aiFolklore || puskasWinner.narrative}
                    </p>
                  </div>
                )}

                {puskasTop5.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-white/10 text-slate-400">
                          <th className="py-2 pr-2 font-medium">#</th>
                          <th className="py-2 pr-3 font-medium">Scorer &amp; Club</th>
                          <th className="py-2 pr-3 font-medium">Goal Type</th>
                          <th className="py-2 pr-3 font-medium">Fixture &amp; Stage</th>
                          <th className="py-2 pr-3 font-medium">Time</th>
                          <th className="py-2 text-right font-medium">Score</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {puskasTop5.map((c) => (
                          <tr key={`${c.rank}-${c.playerName}-${c.minute}`} className="hover:bg-white/[0.03]">
                            <td className="py-2 pr-2 font-mono font-bold text-amber-400 tabular-nums">{c.rank}</td>
                            <td className="py-2 pr-3">
                              <button
                                type="button"
                                onClick={() =>
                                  onInspect({
                                    kind: 'player',
                                    name: c.playerName,
                                    club: c.club,
                                    league: c.league,
                                    id: c.playerId,
                                  })
                                }
                                className="font-semibold text-slate-100 hover:text-amber-300 hover:underline text-left"
                              >
                                {c.playerName}
                              </button>
                              <div className="text-[11px] text-slate-400">
                                {c.club} ({c.league}) · {c.position}
                              </div>
                            </td>
                            <td className="py-2 pr-3">
                              <span className="rounded border border-white/10 bg-[#0B0F17] px-2 py-0.5 font-mono text-[10px] text-sky-300">
                                {c.goalType}
                              </span>
                              {c.defendersBeatenCount > 0 && (
                                <div className="mt-0.5 text-[10px] text-slate-500">
                                  Beat {c.defendersBeatenCount} def{c.bestDefenderBeatenName ? ` · ${c.bestDefenderBeatenName}` : ''}
                                </div>
                              )}
                            </td>
                            <td className="py-2 pr-3 text-slate-300">
                              <div>vs {c.opponent} ({c.scoreline})</div>
                              <div className="text-[11px] text-slate-500">
                                {c.competition} · {c.stage}
                              </div>
                            </td>
                            <td className="py-2 pr-3 font-mono text-slate-300 tabular-nums whitespace-nowrap">
                              {c.minute}&apos;{c.week ? ` · Wk ${c.week}` : ''}
                            </td>
                            <td className="py-2 text-right font-mono font-bold text-amber-300 tabular-nums">
                              {c.puskasScore.toFixed(1)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            );
          })()}
        </div>
      )}

      {/* TAB 1B: TEAM OF THE SEASON & WORLD GOLDEN BOY */}
      {tab === 'tots' && (
        <div className="space-y-6">
          {!isCeremonyComplete && (
            <div className="rounded-lg border border-amber-400/30 bg-amber-400/[0.06] px-4 py-3 text-xs text-amber-200 flex flex-wrap items-center justify-between gap-2">
              <span>
                <span className="font-semibold text-amber-300">Provisional Contenders (Week {liveWeek}/52):</span>{' '}
                Official World Golden Boy and Teams of the Season lock at the Week 49 Awards Ceremony.
              </span>
              <span className="font-mono text-[11px] text-amber-300">Live Projection</span>
            </div>
          )}

          {/* World Golden Boy (U21 Top 10) */}
          <section className="rounded-lg border border-white/10 bg-[#121824] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-100">
                  {isCeremonyComplete ? '' : 'Projected · '}World Golden Boy — U21 Top 10 ({digest.year})
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  Role-balanced ranking across all divisions for players aged 21 &amp; under combining match rating, G/A, clean sheets, potential, and trophy runs.
                </p>
              </div>
              {extraAwards.goldenBoy[0] && (
                <div className="text-right text-xs">
                  <div className="text-slate-400">
                    {isCeremonyComplete ? 'Winner' : 'Current Leader'}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onInspect({
                        kind: 'player',
                        name: extraAwards.goldenBoy[0].name,
                        club: extraAwards.goldenBoy[0].club,
                        league: extraAwards.goldenBoy[0].league,
                        id: extraAwards.goldenBoy[0].id,
                      })
                    }
                    className="font-semibold text-amber-400 hover:underline"
                  >
                    {extraAwards.goldenBoy[0].name} ({extraAwards.goldenBoy[0].position}, {extraAwards.goldenBoy[0].age}yo)
                  </button>
                </div>
              )}
            </div>

            {extraAwards.goldenBoy.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500">
                No qualifying U21 players found for this season yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/10 text-slate-400">
                    <tr>
                      <th className="py-2 pr-2">#</th>
                      <th className="py-2 pr-3">Player</th>
                      <th className="py-2 pr-3">Club · League</th>
                      <th className="py-2 pr-2 text-right">Age</th>
                      <th className="py-2 pr-2 text-right">OVR / POT</th>
                      <th className="py-2 pr-2 text-right">Apps</th>
                      <th className="py-2 pr-2 text-right">G / A / CS</th>
                      <th className="py-2 pr-2 text-right">Avg Rtg</th>
                      <th className="py-2 text-right">Score</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {extraAwards.goldenBoy.map((gb) => (
                      <tr
                        key={gb.id || gb.name}
                        className={`hover:bg-white/[0.04] ${gb.rank === 1 ? 'bg-amber-400/[0.06]' : ''}`}
                      >
                        <td className="py-2 pr-2 font-mono font-bold tabular-nums text-amber-400">
                          {gb.rank}
                        </td>
                        <td className="py-2 pr-3">
                          <button
                            type="button"
                            onClick={() =>
                              onInspect({
                                kind: 'player',
                                name: gb.name,
                                club: gb.club,
                                league: gb.league,
                                id: gb.id,
                              })
                            }
                            className="font-semibold text-slate-100 hover:text-amber-400 hover:underline text-left"
                          >
                            {gb.name}
                          </button>
                          <div className="text-[11px] text-slate-400">
                            {gb.position}
                            {gb.club_trophy ? ` · ${gb.club_trophy}` : ''}
                          </div>
                        </td>
                        <td className="py-2 pr-3">
                          <button
                            type="button"
                            onClick={() =>
                              onInspect({ kind: 'club', name: gb.club, league: gb.league })
                            }
                            className="text-slate-200 hover:text-amber-400 hover:underline"
                          >
                            {gb.club}
                          </button>{' '}
                          <span className="font-mono text-[11px] text-slate-400">
                            ({gb.league})
                          </span>
                        </td>
                        <td className="py-2 pr-2 text-right font-mono tabular-nums text-slate-300">
                          {gb.age}
                        </td>
                        <td className="py-2 pr-2 text-right font-mono tabular-nums text-slate-200">
                          {gb.overall} / <span className="text-emerald-400">{gb.potential}</span>
                        </td>
                        <td className="py-2 pr-2 text-right font-mono tabular-nums text-slate-300">
                          {gb.apps}
                        </td>
                        <td className="py-2 pr-2 text-right font-mono tabular-nums text-slate-200">
                          {gb.goals} / {gb.assists} / {gb.clean_sheets}
                        </td>
                        <td className="py-2 pr-2 text-right font-mono font-semibold tabular-nums text-amber-300">
                          {gb.avg_rating.toFixed(2)}
                        </td>
                        <td className="py-2 text-right font-mono font-bold tabular-nums text-amber-400">
                          {gb.score.toFixed(1)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* World Team of the Season (4-3-3) */}
          <section className="rounded-lg border border-white/10 bg-[#121824] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-100">
                  {isCeremonyComplete ? '' : 'Projected · '}
                  {extraAwards.worldTots?.title || `World Team of the Season (${digest.year})`}
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  4-3-3 Role-Fair Best XI selected from top-flight season performance, clean sheets, playmaking &amp; scoring.
                </p>
              </div>
              {extraAwards.worldTots && (
                <div className="font-mono text-xs text-slate-300 tabular-nums">
                  XI Avg Rating: <strong className="text-amber-400">{extraAwards.worldTots.avg_rating.toFixed(2)}</strong> ·{' '}
                  {extraAwards.worldTots.total_goals} Goals
                </div>
              )}
            </div>

            {!extraAwards.worldTots ? (
              <div className="py-6 text-center text-xs text-slate-500">
                World Team of the Season unavailable for this save state.
              </div>
            ) : (
              <div className="space-y-3">
                {[
                  { unit: 'Forwards', slots: extraAwards.worldTots.players.slice(8, 11) },
                  { unit: 'Midfield', slots: extraAwards.worldTots.players.slice(5, 8) },
                  { unit: 'Defense', slots: extraAwards.worldTots.players.slice(1, 5) },
                  { unit: 'Goalkeeper', slots: extraAwards.worldTots.players.slice(0, 1) },
                ].map((line) => (
                  <div key={line.unit}>
                    <div className="mb-1.5 text-[11px] font-medium text-slate-400">{line.unit}</div>
                    <div
                      className={`grid gap-2.5 ${
                        line.slots.length === 1
                          ? 'grid-cols-1 max-w-sm mx-auto'
                          : line.slots.length === 4
                          ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
                          : 'grid-cols-1 sm:grid-cols-3'
                      }`}
                    >
                      {line.slots.map((pl, idx) => (
                        <div
                          key={`${pl.slot}_${pl.id || pl.name}_${idx}`}
                          className="rounded-md border border-white/10 bg-[#0B0F17]/80 p-3 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[11px] font-bold text-amber-400">
                              {pl.slot} · {pl.position}
                            </span>
                            <span className="font-mono font-bold text-emerald-400 tabular-nums">
                              {pl.avg_rating.toFixed(2)} avg
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              onInspect({
                                kind: 'player',
                                name: pl.name,
                                club: pl.club,
                                league: pl.league,
                                id: pl.id,
                              })
                            }
                            className="mt-1 block truncate font-semibold text-slate-100 hover:text-amber-400 hover:underline text-left w-full"
                          >
                            {pl.is_captain ? '[C] ' : ''}
                            {pl.name}
                          </button>
                          <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-slate-400">
                            <button
                              type="button"
                              onClick={() => onInspect({ kind: 'club', name: pl.club, league: pl.league })}
                              className="truncate hover:text-amber-400"
                            >
                              {pl.club} ({pl.league})
                            </button>
                            <span className="shrink-0 font-mono tabular-nums text-slate-300">
                              {pl.overall} OVR
                            </span>
                          </div>
                          <div className="mt-1.5 border-t border-white/10 pt-1.5 font-mono text-[11px] text-slate-300 tabular-nums">
                            {pl.position === 'GK'
                              ? `${pl.apps}a · ${pl.clean_sheets} CS · ${pl.saves} saves`
                              : pl.position === 'CB' || pl.position === 'LB' || pl.position === 'RB'
                              ? `${pl.apps}a · ${pl.clean_sheets} CS · ${pl.goals}G ${pl.assists}A`
                              : `${pl.apps}a · ${pl.goals}G · ${pl.assists}A · ${pl.motm} MOTM`}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Per-League Team of the Season Explorer */}
          <section className="rounded-lg border border-white/10 bg-[#121824] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-100">
                  {isCeremonyComplete ? '' : 'Projected · '}League Team of the Season Explorer
                </h2>
                <p className="text-xs text-slate-400">
                  Inspect the 4-3-3 Best XI for every active Tier 1 and Tier 2 division
                </p>
              </div>
              {totsLeagueCodes.length > 0 && (
                <select
                  value={activeTotsLeague}
                  onChange={(e) => setSelectedTotsLeague(e.target.value)}
                  aria-label="Select League Team of the Season"
                  className="rounded-md border border-white/15 bg-[#0B0F17] px-3 py-1.5 text-xs font-medium text-slate-100 focus:border-amber-400 focus:outline-none"
                >
                  {totsLeagueCodes.map((code) => (
                    <option key={code} value={code}>
                      {code} — {state.players?.[code]?.name || code}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {!activeTotsLeague || !extraAwards.leagueTots[activeTotsLeague] ? (
              <div className="py-6 text-center text-xs text-slate-500">
                No per-league Team of the Season computed for this season yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/10 text-slate-400">
                    <tr>
                      <th className="py-2 pr-2">Slot</th>
                      <th className="py-2 pr-3">Player</th>
                      <th className="py-2 pr-3">Club</th>
                      <th className="py-2 pr-2 text-right">Age</th>
                      <th className="py-2 pr-2 text-right">OVR</th>
                      <th className="py-2 pr-2 text-right">Apps</th>
                      <th className="py-2 pr-2 text-right">Stats</th>
                      <th className="py-2 text-right">Avg Rtg</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {extraAwards.leagueTots[activeTotsLeague].players.map((pl, idx) => (
                      <tr key={`${pl.slot}_${pl.id || pl.name}_${idx}`} className="hover:bg-white/[0.04]">
                        <td className="py-2 pr-2 font-mono font-bold text-amber-400">{pl.slot}</td>
                        <td className="py-2 pr-3">
                          <button
                            type="button"
                            onClick={() =>
                              onInspect({
                                kind: 'player',
                                name: pl.name,
                                club: pl.club,
                                league: pl.league,
                                id: pl.id,
                              })
                            }
                            className="font-semibold text-slate-100 hover:text-amber-400 hover:underline text-left"
                          >
                            {pl.is_captain ? '[C] ' : ''}
                            {pl.name}
                          </button>{' '}
                          <span className="font-mono text-[11px] text-slate-400">({pl.position})</span>
                        </td>
                        <td className="py-2 pr-3">
                          <button
                            type="button"
                            onClick={() =>
                              onInspect({ kind: 'club', name: pl.club, league: pl.league })
                            }
                            className="text-slate-300 hover:text-amber-400 hover:underline"
                          >
                            {pl.club}
                          </button>
                        </td>
                        <td className="py-2 pr-2 text-right font-mono tabular-nums text-slate-300">
                          {pl.age}
                        </td>
                        <td className="py-2 pr-2 text-right font-mono tabular-nums text-slate-200">
                          {pl.overall}
                        </td>
                        <td className="py-2 pr-2 text-right font-mono tabular-nums text-slate-300">
                          {pl.apps}
                        </td>
                        <td className="py-2 pr-2 text-right font-mono tabular-nums text-slate-300">
                          {pl.position === 'GK'
                            ? `${pl.clean_sheets} CS · ${pl.saves} sv`
                            : `${pl.goals}G · ${pl.assists}A · ${pl.clean_sheets} CS`}
                        </td>
                        <td className="py-2 text-right font-mono font-bold tabular-nums text-emerald-400">
                          {pl.avg_rating.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: LEAGUE AWARDS */}
      {tab === 'leagues' && (
        <div className="space-y-6">
          {!isLeagueComplete && (
            <div className="rounded-lg border border-amber-400/30 bg-amber-400/[0.06] px-4 py-3 text-xs text-amber-200 flex flex-wrap items-center justify-between gap-2">
              <span>
                <span className="font-semibold text-amber-300">Provisional League &amp; Cup Races (Week {liveWeek}/52):</span>{' '}
                Official domestic Golden Boot, Playmaker, Golden Glove, and Player of the Season awards lock at Week 40 League Settlement.
              </span>
              <span className="font-mono text-[11px] text-amber-300">Live Standings</span>
            </div>
          )}

          {hasTier2 && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#121824] p-1 w-fit text-xs">
                {(
                  [
                    ['1', 'Tier 1 Top Flights'],
                    ['2', 'Tier 2 Second Divisions'],
                    ['ALL', 'All Divisions'],
                  ] as const
                ).map(([tierKey, lbl]) => (
                  <button
                    key={tierKey}
                    type="button"
                    onClick={() => setLeagueAwardsTier(tierKey)}
                    className={`rounded-md px-3 py-1.5 font-medium whitespace-nowrap transition-colors ${
                      leagueAwardsTier === tierKey
                        ? 'bg-amber-400 text-[#0B0F17] font-semibold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
              <div className="text-xs text-slate-400">
                Showing{' '}
                {
                  Object.entries(digest.leagueAwards).filter(
                    ([lgCode]) =>
                      leagueAwardsTier === 'ALL' ||
                      String(getLeagueTier(lgCode, state.players?.[lgCode])) === leagueAwardsTier
                  ).length
                }{' '}
                divisions
              </div>
            </div>
          )}

          {digest.secondChampionsAwards && (
            <section className="rounded-lg border border-sky-400/25 bg-[#121824] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                <div>
                  <h2 className="font-display text-base font-semibold text-sky-300">
                    Second Champions Cup — Season {digest.year}{' '}
                    {matchesDb?.second_champions_cup?.champion === 'TBD' || !isLeagueComplete
                      ? 'Leaders (Provisional)'
                      : 'Awards'}
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    {matchesDb?.second_champions_cup?.champion === 'TBD' || !isLeagueComplete
                      ? 'Provisional Leaders — Final locks Week 41'
                      : 'Tier 2 continental tournament honors (Golden Boot, MVP, Golden Glove)'}
                  </p>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
                <div className="rounded border border-white/10 bg-[#0B0F17]/75 p-3">
                  <div className="text-slate-400">Golden Boot</div>
                  <button
                    type="button"
                    onClick={() =>
                      onInspect({
                        kind: 'player',
                        name: digest.secondChampionsAwards!.golden_boot.name,
                        club: digest.secondChampionsAwards!.golden_boot.club,
                      })
                    }
                    className="mt-1 font-semibold text-amber-400 hover:underline text-left"
                  >
                    {digest.secondChampionsAwards.golden_boot.name}
                  </button>
                  <div className="text-[11px] text-slate-400 tabular-nums">
                    {digest.secondChampionsAwards.golden_boot.club} ·{' '}
                    {digest.secondChampionsAwards.golden_boot.g}G
                  </div>
                </div>
                {digest.secondChampionsAwards.mvp && (
                  <div className="rounded border border-white/10 bg-[#0B0F17]/75 p-3">
                    <div className="text-slate-400">Tournament MVP</div>
                    <button
                      type="button"
                      onClick={() =>
                        onInspect({
                          kind: 'player',
                          name: digest.secondChampionsAwards!.mvp!.name,
                          club: digest.secondChampionsAwards!.mvp!.club,
                        })
                      }
                      className="mt-1 font-semibold text-emerald-400 hover:underline text-left"
                    >
                      {digest.secondChampionsAwards.mvp.name}
                    </button>
                    <div className="text-[11px] text-slate-400 tabular-nums">
                      {digest.secondChampionsAwards.mvp.club} ·{' '}
                      {digest.secondChampionsAwards.mvp.r.toFixed(2)} avg
                    </div>
                  </div>
                )}
                {digest.secondChampionsAwards.golden_glove && (
                  <div className="rounded border border-white/10 bg-[#0B0F17]/75 p-3">
                    <div className="text-slate-400">Golden Glove</div>
                    <button
                      type="button"
                      onClick={() =>
                        onInspect({
                          kind: 'player',
                          name: digest.secondChampionsAwards!.golden_glove!.name,
                          club: digest.secondChampionsAwards!.golden_glove!.club,
                        })
                      }
                      className="mt-1 font-semibold text-sky-300 hover:underline text-left"
                    >
                      {digest.secondChampionsAwards.golden_glove.name}
                    </button>
                    <div className="text-[11px] text-slate-400 tabular-nums">
                      {digest.secondChampionsAwards.golden_glove.club} ·{' '}
                      {digest.secondChampionsAwards.golden_glove.cs} CS
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}

          {digest.domesticCupAwards && Object.keys(digest.domesticCupAwards).length > 0 && (
            <section className="rounded-lg border border-amber-400/25 bg-[#121824] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                <div>
                  <h2 className="font-display text-base font-semibold text-amber-300">
                    National Domestic Cups — Season {digest.year}
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    All-tier knockout cup champions, Golden Boots, MVPs, and Golden Gloves
                  </p>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3 text-xs">
                {Object.entries(digest.domesticCupAwards).map(([key, dc]) => (
                  <div
                    key={key}
                    className="rounded border border-white/10 bg-[#0B0F17]/75 p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onInspect({ kind: 'competition', compType: 'domestic_cup', id: dc.tier1Code || key })
                        }
                        className="font-semibold text-amber-300 hover:underline text-left truncate"
                      >
                        {dc.name}
                      </button>
                      <span className="font-mono text-[10px] text-slate-500">{dc.tier1Code}</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-400">Winner</span>
                      {dc.champion && dc.champion !== 'TBD' ? (
                        <button
                          type="button"
                          onClick={() => onInspect({ kind: 'club', name: dc.champion! })}
                          className="font-semibold text-emerald-300 hover:underline"
                        >
                          {dc.champion}
                        </button>
                      ) : (
                        <span className="text-slate-500">In Progress</span>
                      )}
                    </div>
                    {dc.golden_boot && (
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-400">Golden Boot</span>
                        <button
                          type="button"
                          onClick={() =>
                            onInspect({ kind: 'player', name: dc.golden_boot!.name, club: dc.golden_boot!.club })
                          }
                          className="text-slate-200 hover:text-amber-400 hover:underline tabular-nums truncate max-w-[65%]"
                        >
                          {dc.golden_boot.name} ({dc.golden_boot.g}G)
                        </button>
                      </div>
                    )}
                    {dc.mvp && (
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-400">MVP</span>
                        <button
                          type="button"
                          onClick={() =>
                            onInspect({ kind: 'player', name: dc.mvp!.name, club: dc.mvp!.club })
                          }
                          className="text-slate-200 hover:text-amber-400 hover:underline tabular-nums truncate max-w-[65%]"
                        >
                          {dc.mvp.name} ({dc.mvp.r.toFixed(2)})
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {Object.entries(digest.leagueAwards).length === 0 ? (
              <div className="lg:col-span-2 rounded-lg border border-white/10 bg-[#121824] p-8 text-center text-xs text-slate-400">
                No league award winners recorded yet. Simulate a season to crown award winners.
              </div>
            ) : (
              Object.entries(digest.leagueAwards)
                .filter(
                  ([lgCode]) =>
                    !hasTier2 ||
                    leagueAwardsTier === 'ALL' ||
                    String(getLeagueTier(lgCode, state.players?.[lgCode])) === leagueAwardsTier
                )
                .map(([lgCode, aw]) => {
                  const lgTier = getLeagueTier(lgCode, state.players?.[lgCode]);
                  return (
                    <section key={lgCode} className="rounded-lg border border-white/10 bg-[#121824] p-5">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="font-display text-base font-semibold text-slate-100">
                          [{lgCode}] {digest.standings[lgCode]?.name}
                        </h2>
                        <span
                          className={`font-mono text-[11px] font-semibold ${
                            lgTier === 1 ? 'text-amber-300' : 'text-sky-300'
                          }`}
                        >
                          Tier {lgTier}
                          {!isLeagueComplete ? ' · Provisional' : ''}
                        </span>
                      </div>
                      <div className="mt-3 divide-y divide-white/5 text-xs">
                  <div className="flex items-center justify-between py-2">
                    <span className="text-slate-400">Golden Boot</span>
                    <button
                      type="button"
                      onClick={() =>
                        onInspect({ kind: 'player', name: aw.golden_boot.name, club: aw.golden_boot.club, league: lgCode })
                      }
                      className="font-medium text-amber-400 hover:underline tabular-nums"
                    >
                      {aw.golden_boot.name} ({aw.golden_boot.club}) · {aw.golden_boot.g}G
                    </button>
                  </div>
                  {aw.golden_glove && (
                    <div className="flex items-center justify-between py-2">
                      <span className="text-slate-400">Golden Glove</span>
                      <button
                        type="button"
                        onClick={() =>
                          onInspect({ kind: 'player', name: aw.golden_glove!.name, club: aw.golden_glove!.club, league: lgCode })
                        }
                        className="font-medium text-slate-200 hover:underline tabular-nums"
                      >
                        {aw.golden_glove.name} ({aw.golden_glove.club}) · {aw.golden_glove.cs} CS
                      </button>
                    </div>
                  )}
                  <div className="flex items-center justify-between py-2">
                    <span className="text-slate-400">Playmaker</span>
                    <button
                      type="button"
                      onClick={() =>
                        onInspect({ kind: 'player', name: aw.playmaker.name, club: aw.playmaker.club, league: lgCode })
                      }
                      className="font-medium text-slate-200 hover:underline tabular-nums"
                    >
                      {aw.playmaker.name} ({aw.playmaker.club}) · {aw.playmaker.a}A
                    </button>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <span className="text-slate-400">Player of Season</span>
                    <button
                      type="button"
                      onClick={() =>
                        onInspect({ kind: 'player', name: aw.player_of_season.name, club: aw.player_of_season.club, league: lgCode })
                      }
                      className="font-medium text-emerald-400 hover:underline tabular-nums"
                    >
                      {aw.player_of_season.name} ({aw.player_of_season.club}) · {aw.player_of_season.r.toFixed(2)}
                    </button>
                  </div>
                  {aw.young_player && (
                    <div className="flex items-center justify-between py-2">
                      <span className="text-slate-400">Young Player (U21)</span>
                      <button
                        type="button"
                        onClick={() =>
                          onInspect({ kind: 'player', name: aw.young_player!.name, club: aw.young_player!.club, league: lgCode })
                        }
                        className="font-medium text-sky-400 hover:underline tabular-nums"
                      >
                        {aw.young_player.name} ({aw.young_player.age}yo, {aw.young_player.club}) · {aw.young_player.r.toFixed(2)}
                      </button>
                    </div>
                  )}
                </div>

                {aw.top5_contenders.length > 0 && (
                  <div className="mt-4 border-t border-white/10 pt-3">
                    <div className="text-[11px] font-medium text-slate-400">
                      Top 5 — Player of Season Contenders
                    </div>
                    <table className="mt-2 w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="text-slate-500">
                          <th className="py-1">#</th>
                          <th className="py-1">Player</th>
                          <th className="py-1 text-right">G</th>
                          <th className="py-1 text-right">A</th>
                          <th className="py-1 text-right">MOTM</th>
                          <th className="py-1 text-right">Avg</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {aw.top5_contenders.map((c, idx) => (
                          <tr
                            key={c.name}
                            onClick={() =>
                              onInspect({ kind: 'player', name: c.name, club: c.club, league: lgCode })
                            }
                            className="cursor-pointer hover:bg-white/[0.04]"
                          >
                            <td className="py-1.5 font-mono text-slate-400">{idx + 1}</td>
                            <td className="py-1.5 text-slate-200">
                              {c.name}{' '}
                              <span className="text-slate-500">
                                ({c.club} · {c.pos})
                              </span>
                            </td>
                            <td className="py-1.5 text-right font-mono tabular-nums">{c.g}</td>
                            <td className="py-1.5 text-right font-mono tabular-nums">{c.a}</td>
                            <td className="py-1.5 text-right font-mono tabular-nums">{c.motm}</td>
                            <td className="py-1.5 text-right font-mono tabular-nums text-emerald-400">
                              {c.r.toFixed(2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
                  );
                })
            )}
          </div>
        </div>
      )}

      {/* TAB 3: TRANSFERS & MORALE */}
      {tab === 'transfers' && (
        <div className="space-y-6">
          {/* Greed, Mind & Survival */}
          <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="rounded-lg border border-white/10 bg-[#121824] p-5">
              <div className="text-xs text-slate-400">Highest Morale / Hype</div>
              {digest.moraleBoard[0] ? (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      onInspect({
                        kind: 'club',
                        name: digest.moraleBoard[0].club,
                        league: digest.moraleBoard[0].league,
                      })
                    }
                    className="mt-1.5 font-display text-lg font-bold text-emerald-400 hover:underline"
                  >
                    {digest.moraleBoard[0].club}
                  </button>
                  <div className="mt-1 font-mono text-xs text-slate-400 tabular-nums">
                    {digest.moraleBoard[0].league} · {digest.moraleBoard[0].morale.toFixed(1)} morale
                  </div>
                </>
              ) : null}
            </div>

            <div className="rounded-lg border border-white/10 bg-[#121824] p-5">
              <div className="text-xs text-slate-400">Lowest Morale / Stress</div>
              {digest.moraleBoard.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const last = digest.moraleBoard[digest.moraleBoard.length - 1];
                      onInspect({ kind: 'club', name: last.club, league: last.league });
                    }}
                    className="mt-1.5 font-display text-lg font-bold text-red-400 hover:underline"
                  >
                    {digest.moraleBoard[digest.moraleBoard.length - 1].club}
                  </button>
                  <div className="mt-1 font-mono text-xs text-slate-400 tabular-nums">
                    {digest.moraleBoard[digest.moraleBoard.length - 1].league} ·{' '}
                    {digest.moraleBoard[digest.moraleBoard.length - 1].morale.toFixed(1)} morale
                  </div>
                </>
              )}
            </div>

            <div className="rounded-lg border border-white/10 bg-[#121824] p-5">
              <div className="text-xs text-slate-400">Biggest Money Move</div>
              {digest.richestMove ? (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      onInspect({
                        kind: 'player',
                        name: digest.richestMove!.player_name,
                        club: digest.richestMove!.current_club,
                        league: digest.richestMove!.current_league,
                      })
                    }
                    className="mt-1.5 font-display text-lg font-bold text-amber-400 hover:underline"
                  >
                    {digest.richestMove.player_name}
                  </button>
                  <div className="mt-1 text-xs text-slate-400 tabular-nums">
                    {digest.richestMove.from} → {digest.richestMove.to} ·{' '}
                    <span className="font-mono font-semibold text-amber-300">
                      {digest.richestMove.is_free_agent || digest.richestMove.fee_paid === 0
                        ? 'Free (Bosman)'
                        : digest.richestMove.fee_paid != null
                        ? `$${digest.richestMove.fee_paid.toFixed(1)}M fee`
                        : formatMarketValue(digest.richestMove.market_value_at_transfer)}
                    </span>
                    {digest.richestMove.wage_agreed ? ` · $${digest.richestMove.wage_agreed}K/wk` : ''}
                  </div>
                </>
              ) : (
                <div className="mt-2 text-xs text-slate-500">No transfers this season</div>
              )}
            </div>
          </section>

          {/* Loan ROI & Club Market Efficiency Observatory */}
          {loanMarketRoi && (loanMarketRoi.topLoans.length > 0 || loanMarketRoi.moneyballClubs.length > 0) && (
            <section className="rounded-lg border border-sky-400/25 bg-[#121824] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                <div>
                  <h2 className="font-display text-base font-semibold text-sky-300">
                    Loan ROI &amp; Club Market Efficiency Observatory
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    Standout loan development returns, parent club pathways, and Moneyball points-per-dollar club efficiency
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                {/* Top Performing Loans */}
                <div className="rounded-md border border-white/10 bg-[#0B0F17]/75 p-4 space-y-2.5">
                  <div className="flex items-center justify-between border-b border-white/10 pb-2 text-xs">
                    <span className="font-semibold text-emerald-300">Top Loan Impact Spells</span>
                    <span className="font-mono text-[10px] text-slate-500">OVR &amp; RATING</span>
                  </div>
                  {loanMarketRoi.topLoans.length === 0 ? (
                    <p className="text-xs text-slate-500">No loan deals recorded yet this season.</p>
                  ) : (
                    <div className="divide-y divide-white/5 text-xs">
                      {loanMarketRoi.topLoans.slice(0, 5).map((entry) => (
                        <div key={entry.loan.id} className="py-2 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() =>
                                onInspect({
                                  kind: 'player',
                                  name: entry.loan.playerName,
                                  club: entry.currentClub,
                                  league: entry.currentLeague,
                                  id: entry.loan.playerId,
                                })
                              }
                              className="truncate font-semibold text-slate-100 hover:text-amber-300 hover:underline text-left block"
                            >
                              {entry.loan.playerName}
                            </button>
                            <div className="text-[10px] text-slate-400 truncate">
                              {entry.loan.from} → {entry.loan.to} · {entry.loan.appsAtLoanClub ?? 0}a · {(entry.loan.goalsAtLoanClub ?? 0)}G/{(entry.loan.assistsAtLoanClub ?? 0)}A
                            </div>
                          </div>
                          <div className="text-right font-mono tabular-nums shrink-0">
                            <div className={`text-xs font-bold ${(entry.loan.ovrDelta ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                              {(entry.loan.ovrDelta ?? 0) >= 0 ? `+${entry.loan.ovrDelta ?? 0}` : entry.loan.ovrDelta} OVR
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {entry.loan.avgRatingAtLoanClub ? `${entry.loan.avgRatingAtLoanClub.toFixed(2)}★` : `${entry.currentOvr} OVR`}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Parent Club Loan Pipelines */}
                <div className="rounded-md border border-white/10 bg-[#0B0F17]/75 p-4 space-y-2.5">
                  <div className="flex items-center justify-between border-b border-white/10 pb-2 text-xs">
                    <span className="font-semibold text-amber-300">Best Parent Loan Pipelines</span>
                    <span className="font-mono text-[10px] text-slate-500">AVG GROWTH</span>
                  </div>
                  {loanMarketRoi.parentPipelines.length === 0 ? (
                    <p className="text-xs text-slate-500">No parent club loan pipelines yet.</p>
                  ) : (
                    <div className="divide-y divide-white/5 text-xs">
                      {loanMarketRoi.parentPipelines.slice(0, 5).map((pp) => (
                        <div key={`${pp.club}-${pp.league}`} className="py-2 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => onInspect({ kind: 'club', name: pp.club, league: pp.league })}
                              className="truncate font-semibold text-slate-100 hover:text-amber-300 hover:underline text-left block"
                            >
                              {pp.club} ({pp.league})
                            </button>
                            <div className="text-[10px] text-slate-400">
                              {pp.loansOut} loanees out · {pp.totalApps} combined apps · {pp.totalGa} G+A
                            </div>
                          </div>
                          <div className={`font-mono text-xs font-bold tabular-nums shrink-0 ${pp.avgOvrDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                            {pp.avgOvrDelta >= 0 ? `+${pp.avgOvrDelta}` : pp.avgOvrDelta} OVR
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Moneyball Top-8 Efficiency */}
                <div className="rounded-md border border-white/10 bg-[#0B0F17]/75 p-4 space-y-2.5">
                  <div className="flex items-center justify-between border-b border-white/10 pb-2 text-xs">
                    <span className="font-semibold text-sky-300">Moneyball Top-8 Efficiency</span>
                    <span className="font-mono text-[10px] text-slate-500">PTS / SPEND</span>
                  </div>
                  {loanMarketRoi.moneyballClubs.length === 0 ? (
                    <p className="text-xs text-slate-500">Unlocks after 4 league matchweeks.</p>
                  ) : (
                    <div className="divide-y divide-white/5 text-xs">
                      {loanMarketRoi.moneyballClubs.slice(0, 5).map((mc) => (
                        <div key={`${mc.club}-${mc.league}`} className="py-2 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => onInspect({ kind: 'club', name: mc.club, league: mc.league })}
                              className="truncate font-semibold text-slate-100 hover:text-amber-300 hover:underline text-left block"
                            >
                              #{mc.leaguePos} {mc.club} ({mc.league})
                            </button>
                            <div className="text-[10px] text-slate-400">
                              {mc.points} pts · Net {mc.netSpendM >= 0 ? `$${mc.netSpendM}M` : `-$${Math.abs(mc.netSpendM)}M`} · Val ${mc.squadValueM}M
                            </div>
                          </div>
                          <div className="font-mono text-xs font-bold text-sky-300 tabular-nums shrink-0">
                            {mc.efficiencyScore.toFixed(1)} idx
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* Pending Pre-Agreed Transfers */}
          {pendingDeals.length > 0 && (
            <section className="rounded-lg border border-sky-400/25 bg-[#121824] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                <div>
                  <h2 className="font-display text-base font-semibold text-sky-300">
                    Pending Pre-Agreed Transfers ({pendingDeals.length})
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    Deals negotiated outside open transfer windows — registered to execute 1-for-1 within the target window cap
                  </p>
                </div>
              </div>
              <div className="mt-3 max-h-[320px] overflow-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-slate-400">
                      <th className="py-2">Player</th>
                      <th className="py-2">Move</th>
                      <th className="py-2">Target Window</th>
                      <th className="py-2 text-right">Fee / Wage</th>
                      <th className="py-2 text-right">Agreed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {pendingDeals.map((pt) => (
                      <tr key={pt.id} className="hover:bg-white/[0.04]">
                        <td className="py-2">
                          <button
                            type="button"
                            onClick={() =>
                              onInspect({
                                kind: 'player',
                                name: pt.playerName,
                                club: pt.from,
                                league: pt.fromLg,
                                id: pt.playerId,
                              })
                            }
                            className="font-semibold text-slate-100 hover:text-amber-400 hover:underline text-left"
                          >
                            {pt.playerName}
                          </button>
                          <div className="text-[11px] text-slate-400 font-mono">
                            {pt.playerPos} · {pt.playerOvr} OVR
                          </div>
                        </td>
                        <td className="py-2">
                          {pt.from === 'Free Agency' || pt.fromLg === 'FA' ? (
                            <span className="text-slate-300">Free Agency</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onInspect({ kind: 'club', name: pt.from, league: pt.fromLg })}
                              className="text-slate-300 hover:text-amber-400 hover:underline"
                            >
                              {pt.from} ({pt.fromLg})
                            </button>
                          )}{' '}
                          <span className="text-slate-500">→</span>{' '}
                          {pt.to === 'Free Agency' || pt.toLg === 'FA' ? (
                            <span className="text-slate-300">Free Agency</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onInspect({ kind: 'club', name: pt.to, league: pt.toLg })}
                              className="font-medium text-sky-300 hover:text-amber-400 hover:underline"
                            >
                              {pt.to} ({pt.toLg})
                            </button>
                          )}
                        </td>
                        <td className="py-2 font-mono text-amber-300">
                          {pt.effectiveWindow} S{pt.effectiveSeason}
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums text-slate-200">
                          {pt.isFreeAgent ? 'Free (Bosman)' : `$${pt.feeM.toFixed(1)}M`} · ${pt.wageK}K/wk
                        </td>
                        <td className="py-2 text-right font-mono text-slate-400">
                          Wk {pt.agreedWeek}, S{pt.agreedSeason}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Loan Deals Ledger */}
          {loansLedger.totalCount > 0 && (() => {
            const loanTotalPages = Math.max(1, Math.ceil(loansLedger.filtered.length / LIST_PAGE_SIZE));
            const safeLoanPage = Math.min(loansPage, loanTotalPages);
            const pagedLoans = loansLedger.filtered.slice(
              (safeLoanPage - 1) * LIST_PAGE_SIZE,
              safeLoanPage * LIST_PAGE_SIZE
            );
            return (
              <section className="rounded-lg border border-emerald-400/25 bg-[#121824] p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                  <div>
                    <h2 className="font-display text-base font-semibold text-emerald-300">
                      Loan Deals — Season {digest.year} ({loansLedger.filtered.length}/{loansLedger.totalCount})
                    </h2>
                    <p className="text-[11px] text-slate-400">
                      Development, depth &amp; austerity loans with wage splits, loan fees, option-to-buy clauses &amp; OVR growth
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    {(['ALL', 'ACTIVE', 'RETURNED', 'RECALLED', 'OPTION_EXERCISED'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setLoanStatusFilter(st)}
                        className={`rounded px-2.5 py-1 text-[11px] font-mono ${
                          loanStatusFilter === st
                            ? 'bg-emerald-400 text-[#0B0F17] font-semibold'
                            : 'border border-white/10 text-slate-300 hover:text-white'
                        }`}
                      >
                        {st === 'ALL' ? 'All' : st.replace(/_/g, ' ')}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 text-xs">
                  <div className="rounded border border-white/10 bg-[#0B0F17]/70 px-3 py-2">
                    <div className="text-[10px] uppercase text-slate-500">Total Loans</div>
                    <div className="font-mono text-base font-bold text-slate-100 tabular-nums">{loansLedger.totalCount}</div>
                  </div>
                  <div className="rounded border border-white/10 bg-[#0B0F17]/70 px-3 py-2">
                    <div className="text-[10px] uppercase text-slate-500">Active</div>
                    <div className="font-mono text-base font-bold text-emerald-300 tabular-nums">{loansLedger.activeCount}</div>
                  </div>
                  <div className="rounded border border-white/10 bg-[#0B0F17]/70 px-3 py-2">
                    <div className="text-[10px] uppercase text-slate-500">Returned / Permanent</div>
                    <div className="font-mono text-base font-bold text-amber-300 tabular-nums">
                      {loansLedger.returnedCount} / {loansLedger.optionExercisedCount}
                    </div>
                  </div>
                  <div className="rounded border border-white/10 bg-[#0B0F17]/70 px-3 py-2">
                    <div className="text-[10px] uppercase text-slate-500">Avg Wage Paid</div>
                    <div className="font-mono text-base font-bold text-sky-300 tabular-nums">{loansLedger.avgWageSplit}%</div>
                  </div>
                </div>

                <div className="max-h-[380px] overflow-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="sticky top-0 z-10 bg-[#121824]">
                      <tr className="border-b border-white/10 text-slate-400">
                        <th className="py-2 pr-2">Player</th>
                        <th className="py-2 pr-2">Window · Wk</th>
                        <th className="py-2 pr-2">Loan Move &amp; Reason</th>
                        <th className="py-2 text-right pr-2">Terms</th>
                        <th className="py-2 text-right pr-2">Loan Output</th>
                        <th className="py-2 pl-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {pagedLoans.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-6 text-center text-slate-500">
                            No loans match the active filter.
                          </td>
                        </tr>
                      ) : (
                        pagedLoans.map((l) => (
                          <tr key={l.id} className="hover:bg-white/[0.04]">
                            <td className="py-2 pr-2">
                              <button
                                type="button"
                                onClick={() =>
                                  onInspect({
                                    kind: 'player',
                                    name: l.playerName,
                                    club: l.to,
                                    league: l.to_lg,
                                    id: l.playerId,
                                  })
                                }
                                className="font-semibold text-slate-100 hover:text-amber-400 hover:underline text-left"
                              >
                                {l.playerName}
                              </button>
                              <div className="font-mono text-[11px] text-slate-400">
                                {l.position} · {l.age}yo · {l.ovr}/{l.potential} POT
                              </div>
                            </td>
                            <td className="py-2 pr-2 text-slate-400 whitespace-nowrap font-mono text-[11px]">
                              <div>{l.window}</div>
                              <div className="text-[10px] text-amber-300/80">
                                S{l.season}{l.returnedSeason ? ` → S${l.returnedSeason}` : ''}
                              </div>
                            </td>
                            <td className="py-2 pr-2">
                              <button
                                type="button"
                                onClick={() => onInspect({ kind: 'club', name: l.from, league: l.from_lg })}
                                className="text-slate-300 hover:text-amber-400 hover:underline"
                              >
                                {l.from} ({l.from_lg})
                              </button>{' '}
                              <span className="text-slate-500">→</span>{' '}
                              <button
                                type="button"
                                onClick={() => onInspect({ kind: 'club', name: l.to, league: l.to_lg })}
                                className="font-medium text-emerald-300 hover:text-amber-400 hover:underline"
                              >
                                {l.to} ({l.to_lg})
                              </button>
                              <div className="text-[10px] text-slate-500">{l.reason}</div>
                            </td>
                            <td className="py-2 pr-2 text-right font-mono tabular-nums text-slate-300 whitespace-nowrap">
                              <div>
                                {(l.wageSplitPct <= 1 ? Math.round(l.wageSplitPct * 100) : Math.round(l.wageSplitPct))}% wage · {l.loanFeeM > 0 ? `$${l.loanFeeM.toFixed(1)}M fee` : 'Free loan'}
                              </div>
                              {l.optionToBuyM != null && (
                                <div className="text-[10px] text-amber-300">
                                  Option ${l.optionToBuyM.toFixed(1)}M
                                </div>
                              )}
                            </td>
                            <td className="py-2 pr-2 text-right font-mono tabular-nums text-slate-300 whitespace-nowrap">
                              <div>
                                {l.appsAtLoanClub ?? 0}a · {l.goalsAtLoanClub ?? 0}G/{l.assistsAtLoanClub ?? 0}A
                                {l.avgRatingAtLoanClub ? ` · ${l.avgRatingAtLoanClub.toFixed(2)}` : ''}
                              </div>
                              <div className={`text-[10px] ${(l.ovrDelta ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                OVR {(l.ovrDelta ?? 0) >= 0 ? `+${l.ovrDelta ?? 0}` : l.ovrDelta}
                              </div>
                            </td>
                            <td className="py-2 pl-2 font-mono text-[11px] whitespace-nowrap">
                              <span
                                className={`rounded border px-1.5 py-0.5 ${
                                  l.status === 'ACTIVE'
                                    ? 'border-emerald-400/35 bg-emerald-400/10 text-emerald-300'
                                    : l.status === 'OPTION_EXERCISED'
                                    ? 'border-amber-400/35 bg-amber-400/10 text-amber-300'
                                    : 'border-white/15 bg-white/[0.04] text-slate-300'
                                }`}
                              >
                                {l.status.replace(/_/g, ' ')}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {loansLedger.filtered.length > LIST_PAGE_SIZE && (
                  <div className="flex items-center justify-between border-t border-white/10 pt-2.5 text-xs text-slate-400">
                    <span className="font-mono tabular-nums">
                      Showing {(safeLoanPage - 1) * LIST_PAGE_SIZE + 1}–{Math.min(safeLoanPage * LIST_PAGE_SIZE, loansLedger.filtered.length)} of {loansLedger.filtered.length}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={safeLoanPage <= 1}
                        onClick={() => setLoansPage((p) => Math.max(1, p - 1))}
                        className="rounded border border-white/10 px-2.5 py-1 text-slate-200 hover:bg-white/10 disabled:opacity-35"
                      >
                        Prev
                      </button>
                      <span className="font-mono tabular-nums px-1.5 text-slate-300">
                        {safeLoanPage} / {loanTotalPages}
                      </span>
                      <button
                        type="button"
                        disabled={safeLoanPage >= loanTotalPages}
                        onClick={() => setLoansPage((p) => Math.min(loanTotalPages, p + 1))}
                        className="rounded border border-white/10 px-2.5 py-1 text-slate-200 hover:bg-white/10 disabled:opacity-35"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </section>
            );
          })()}

          {/* Transfer List */}
          <section className="rounded-lg border border-white/10 bg-[#121824] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
              <h2 className="font-display text-base font-semibold text-slate-100">
                Transfer Activity — Season {digest.year} ({filteredTransfers.length})
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={transferSearch}
                  onChange={(e) => setTransferSearch(e.target.value)}
                  placeholder="Filter player or club..."
                  className="w-44 rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                />
                {hasTier2 && (
                  <div className="flex items-center gap-1 rounded-md border border-white/10 bg-[#0B0F17] p-0.5 text-xs">
                    {(
                      [
                        ['all', 'All Tiers'],
                        ['step_up', 'Tier 2 → Tier 1'],
                        ['tier2', 'Tier 2 Moves'],
                      ] as const
                    ).map(([k, lbl]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setTransferTierFilter(k)}
                        className={`rounded px-2.5 py-1 transition-colors whitespace-nowrap ${
                          transferTierFilter === k
                            ? 'bg-sky-400 text-[#0B0F17] font-semibold'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                )}
                <div className="flex items-center gap-1 rounded-md border border-white/10 bg-[#0B0F17] p-0.5 text-xs">
                  {(
                    [
                      ['all', 'All Moves'],
                      ['bdor', "Ballon d'Or Winners"],
                      ['inform', 'In-Form Moves'],
                      ['veteran', 'Veterans (34+)'],
                    ] as const
                  ).map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setTransferFilter(k)}
                      className={`rounded px-2.5 py-1 transition-colors ${
                        transferFilter === k ? 'bg-amber-400 text-[#0B0F17] font-semibold' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {filteredTransfers.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">
                No transfers match this category in Season {digest.year}.
              </p>
            ) : (() => {
              const transferTotalPages = Math.max(1, Math.ceil(filteredTransfers.length / LIST_PAGE_SIZE));
              const safeTransferPage = Math.min(transfersPage, transferTotalPages);
              const pagedTransfers = filteredTransfers.slice(
                (safeTransferPage - 1) * LIST_PAGE_SIZE,
                safeTransferPage * LIST_PAGE_SIZE
              );
              return (
                <>
                  <div className="mt-3 max-h-[620px] overflow-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead className="sticky top-0 z-10 bg-[#121824]">
                        <tr className="border-b border-white/10 text-slate-400">
                          <th className="py-2">Player</th>
                          <th className="py-2">Window</th>
                          <th className="py-2">Move</th>
                          <th className="py-2 text-right">OVR</th>
                          <th className="py-2 text-right">Fee / Terms</th>
                          <th className="py-2 text-right">Prev Season</th>
                          <th className="py-2 text-right">Career at Move</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {pagedTransfers.map((t, idx) => (
                          <tr
                            key={`${t.player_name}_${(safeTransferPage - 1) * LIST_PAGE_SIZE + idx}`}
                            onClick={() =>
                              onInspect({
                                kind: 'player',
                                name: t.player_name,
                                club: t.current_club,
                                league: t.current_league,
                              })
                            }
                            className="cursor-pointer hover:bg-white/[0.04]"
                          >
                            <td className="py-2.5">
                              <div className="font-semibold text-slate-100">{t.player_name}</div>
                              <div className="text-[11px] text-slate-400">
                                {t.player_pos} · {t.age_at_transfer}yo
                                {t.bdor_wins_at_transfer > 0 ? ` · ${t.bdor_wins_at_transfer}× BdO` : ''}
                              </div>
                            </td>
                            <td className="py-2.5 text-slate-400">{t.window || 'Summer'}</td>
                            <td className="py-2.5 text-slate-200">
                              {(() => {
                                const fromFA = t.from === 'Free Agency' || t.from_lg === 'FA';
                                const toFA = t.to === 'Free Agency' || t.to_lg === 'FA';
                                const fTier = fromFA ? undefined : t.from_tier ?? getLeagueTier(t.from_lg, state.players?.[t.from_lg]);
                                const tTier = toFA ? undefined : t.to_tier ?? getLeagueTier(t.to_lg, state.players?.[t.to_lg]);
                                return (
                                  <>
                                    {t.from}
                                    {!fromFA && (
                                      <>
                                        {' '}
                                        <span className="text-slate-500">
                                          ({t.from_lg} · T{fTier})
                                        </span>
                                      </>
                                    )}{' '}
                                    → <span className={toFA ? 'text-slate-300' : 'text-amber-400'}>{t.to}</span>
                                    {!toFA && (
                                      <>
                                        {' '}
                                        <span className="text-slate-500">
                                          ({t.to_lg} · T{tTier})
                                        </span>
                                      </>
                                    )}
                                    {fTier === 2 && tTier === 1 && (
                                      <span className="ml-1.5 font-mono text-[10px] text-emerald-400">
                                        ↑ Step Up
                                      </span>
                                    )}
                                  </>
                                );
                              })()}
                            </td>
                            <td className="py-2.5 text-right font-mono tabular-nums font-semibold">
                              {t.overall_at_transfer}
                            </td>
                            <td className="py-2.5 text-right font-mono tabular-nums">
                              {(() => {
                                const isRelease = Boolean(t.kind === 'release' || t.to === 'Free Agency');
                                return (
                                  <>
                                    <div
                                      className={
                                        isRelease
                                          ? 'font-semibold text-slate-400'
                                          : t.is_free_agent || t.fee_paid === 0
                                          ? 'font-semibold text-emerald-400'
                                          : 'font-semibold text-amber-300'
                                      }
                                    >
                                      {isRelease
                                        ? 'Released'
                                        : t.is_free_agent || t.fee_paid === 0
                                        ? 'Free (Bosman)'
                                        : t.fee_paid != null
                                        ? `$${t.fee_paid.toFixed(1)}M`
                                        : formatMarketValue(t.market_value_at_transfer)}
                                    </div>
                                    <div className="text-[11px] text-slate-400">
                                      {t.wage_agreed && !isRelease ? `$${t.wage_agreed}K/wk · ` : ''}
                                      Val {formatMarketValue(t.market_value_at_transfer)}
                                    </div>
                                  </>
                                );
                              })()}
                            </td>
                            <td className="py-2.5 text-right font-mono tabular-nums text-slate-300">
                              {t.prev_goals}G {t.prev_assists}A
                              {t.prev_rating > 0 ? ` · ${t.prev_rating}` : ''}
                            </td>
                            <td className="py-2.5 text-right font-mono tabular-nums text-slate-400">
                              {t.career_apps_at_transfer} apps · {t.career_goals_at_transfer}G
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {filteredTransfers.length > LIST_PAGE_SIZE && (
                    <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-2.5 text-xs text-slate-400">
                      <span className="font-mono tabular-nums">
                        Showing {(safeTransferPage - 1) * LIST_PAGE_SIZE + 1}–{Math.min(safeTransferPage * LIST_PAGE_SIZE, filteredTransfers.length)} of {filteredTransfers.length}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={safeTransferPage <= 1}
                          onClick={() => setTransfersPage((p) => Math.max(1, p - 1))}
                          className="rounded border border-white/10 px-2.5 py-1 text-slate-200 hover:bg-white/10 disabled:opacity-35"
                        >
                          Prev
                        </button>
                        <span className="font-mono tabular-nums px-1.5 text-slate-300">
                          {safeTransferPage} / {transferTotalPages}
                        </span>
                        <button
                          type="button"
                          disabled={safeTransferPage >= transferTotalPages}
                          onClick={() => setTransfersPage((p) => Math.min(transferTotalPages, p + 1))}
                          className="rounded border border-white/10 px-2.5 py-1 text-slate-200 hover:bg-white/10 disabled:opacity-35"
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  )}
                </>
              );
            })()}
          </section>

          {/* Rejected Bids & Failed Moves */}
          <section className="rounded-lg border border-white/10 bg-[#121824] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-100">
                  Rejected Bids &amp; Failed Moves ({filteredRejectedTransfers.length})
                </h2>
                <p className="text-xs text-slate-400">
                  Transfer approaches blocked by club valuations, untouchable statuses, FFP budgets, or player demands
                </p>
              </div>
            </div>

            {filteredRejectedTransfers.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                No failed transfer negotiations logged in Season {digest.year}.
              </p>
            ) : (() => {
              const rejTotalPages = Math.max(1, Math.ceil(filteredRejectedTransfers.length / LIST_PAGE_SIZE));
              const safeRejPage = Math.min(rejectedPage, rejTotalPages);
              const pagedRejected = filteredRejectedTransfers.slice(
                (safeRejPage - 1) * LIST_PAGE_SIZE,
                safeRejPage * LIST_PAGE_SIZE
              );
              return (
                <>
                  <div className="mt-3 max-h-[420px] overflow-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead className="sticky top-0 z-10 bg-[#121824]">
                        <tr className="border-b border-white/10 text-slate-400">
                          <th className="py-2">Player</th>
                          <th className="py-2">Window</th>
                          <th className="py-2">Attempted Move</th>
                          <th className="py-2 text-right">Offered vs. Valuation</th>
                          <th className="py-2 pl-4">Collapse Reason</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {pagedRejected.map((r, idx) => (
                          <tr
                            key={`${r.player_name}_${r.to}_${(safeRejPage - 1) * LIST_PAGE_SIZE + idx}`}
                            onClick={() => onInspect({ kind: 'player', name: r.player_name, club: r.from })}
                            className="cursor-pointer hover:bg-white/[0.04]"
                          >
                            <td className="py-2.5">
                              <div className="font-semibold text-slate-100">{r.player_name}</div>
                              <div className="font-mono text-[11px] text-slate-400 tabular-nums">
                                {r.player_pos} · {r.player_ovr} OVR
                              </div>
                            </td>
                            <td className="py-2.5 text-slate-400">{r.window}</td>
                            <td className="py-2.5 text-slate-200">
                              {r.from} → <span className="text-sky-300">{r.to}</span>
                            </td>
                            <td className="py-2.5 text-right font-mono tabular-nums text-slate-300">
                              ${r.offered_fee.toFixed(1)}M{' '}
                              <span className="text-slate-500">vs ${r.valuation.toFixed(1)}M</span>
                            </td>
                            <td className="py-2.5 pl-4 text-rose-300">{r.reason}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {filteredRejectedTransfers.length > LIST_PAGE_SIZE && (
                    <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-2.5 text-xs text-slate-400">
                      <span className="font-mono tabular-nums">
                        Showing {(safeRejPage - 1) * LIST_PAGE_SIZE + 1}–{Math.min(safeRejPage * LIST_PAGE_SIZE, filteredRejectedTransfers.length)} of {filteredRejectedTransfers.length}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={safeRejPage <= 1}
                          onClick={() => setRejectedPage((p) => Math.max(1, p - 1))}
                          className="rounded border border-white/10 px-2.5 py-1 text-slate-200 hover:bg-white/10 disabled:opacity-35"
                        >
                          Prev
                        </button>
                        <span className="font-mono tabular-nums px-1.5 text-slate-300">
                          {safeRejPage} / {rejTotalPages}
                        </span>
                        <button
                          type="button"
                          disabled={safeRejPage >= rejTotalPages}
                          onClick={() => setRejectedPage((p) => Math.min(rejTotalPages, p + 1))}
                          className="rounded border border-white/10 px-2.5 py-1 text-slate-200 hover:bg-white/10 disabled:opacity-35"
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  )}
                </>
              );
            })()}
          </section>
        </div>
      )}

      {/* TAB 4: INJURIES, MILESTONES & RETIREMENTS */}
      {tab === 'medical' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Significant Injuries */}
            <section className="rounded-lg border border-white/10 bg-[#121824] p-5">
              <h2 className="font-display text-base font-semibold text-slate-100">
                Significant Injuries ({digest.significantInjuries.length})
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Career-ending injuries or players sidelined 4+ weeks (82+ OVR or 6+ weeks regardless of rating)
              </p>
              {digest.significantInjuries.length === 0 ? (
                <p className="py-6 text-xs text-slate-500">No significant injuries this season.</p>
              ) : (() => {
                const injTotalPages = Math.max(1, Math.ceil(digest.significantInjuries.length / LIST_PAGE_SIZE));
                const safeInjPage = Math.min(injuriesPage, injTotalPages);
                const pagedInjuries = digest.significantInjuries.slice(
                  (safeInjPage - 1) * LIST_PAGE_SIZE,
                  safeInjPage * LIST_PAGE_SIZE
                );
                return (
                  <>
                    <div className="mt-3 max-h-96 overflow-y-auto divide-y divide-white/5">
                      {pagedInjuries.map((inj, idx) => (
                        <button
                          key={`${inj.name}_${(safeInjPage - 1) * LIST_PAGE_SIZE + idx}`}
                          type="button"
                          onClick={() =>
                            onInspect({ kind: 'player', name: inj.name, club: inj.club, league: inj.league })
                          }
                          className="flex w-full items-center justify-between gap-2 py-2.5 text-left text-xs hover:bg-white/[0.04]"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 font-semibold text-slate-100">
                              <span>{inj.name}</span>
                              <span className="text-slate-400 font-normal">({inj.overall} OVR)</span>
                              {inj.career_ending && (
                                <span className="rounded border border-red-500/40 bg-red-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-red-300">
                                  CAREER-ENDING
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {inj.club} · {inj.league} · {inj.competition}
                              {inj.diagnosis ? ` · ${inj.diagnosis}` : ''}
                            </div>
                          </div>
                          <span className="font-mono font-semibold text-red-400 tabular-nums shrink-0">
                            {inj.career_ending ? 'Career Over' : `${inj.weeks_out} wks`}
                          </span>
                        </button>
                      ))}
                    </div>
                    {digest.significantInjuries.length > LIST_PAGE_SIZE && (
                      <div className="mt-2.5 flex items-center justify-between border-t border-white/10 pt-2 text-xs text-slate-400">
                        <span className="font-mono tabular-nums">
                          {(safeInjPage - 1) * LIST_PAGE_SIZE + 1}–{Math.min(safeInjPage * LIST_PAGE_SIZE, digest.significantInjuries.length)} of {digest.significantInjuries.length}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={safeInjPage <= 1}
                            onClick={() => setInjuriesPage((p) => Math.max(1, p - 1))}
                            className="rounded border border-white/10 px-2 py-0.5 text-slate-200 hover:bg-white/10 disabled:opacity-35"
                          >
                            Prev
                          </button>
                          <span className="font-mono tabular-nums">{safeInjPage}/{injTotalPages}</span>
                          <button
                            type="button"
                            disabled={safeInjPage >= injTotalPages}
                            onClick={() => setInjuriesPage((p) => Math.min(injTotalPages, p + 1))}
                            className="rounded border border-white/10 px-2 py-0.5 text-slate-200 hover:bg-white/10 disabled:opacity-35"
                          >
                            Next
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                );
              })()}
            </section>

            {/* Career Milestones */}
            <section className="rounded-lg border border-white/10 bg-[#121824] p-5">
              <h2 className="font-display text-base font-semibold text-slate-100">
                Career Milestones Reached ({digest.seasonMilestones.length})
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Centurion, Double Century, European Dynasty &amp; Ballon d&apos;Or landmarks
              </p>
              {digest.seasonMilestones.length === 0 ? (
                <p className="py-6 text-xs text-slate-500">No new milestones reached this season.</p>
              ) : (() => {
                const msTotalPages = Math.max(1, Math.ceil(digest.seasonMilestones.length / LIST_PAGE_SIZE));
                const safeMsPage = Math.min(milestonesPage, msTotalPages);
                const pagedMilestones = digest.seasonMilestones.slice(
                  (safeMsPage - 1) * LIST_PAGE_SIZE,
                  safeMsPage * LIST_PAGE_SIZE
                );
                return (
                  <>
                    <div className="mt-3 max-h-96 overflow-y-auto divide-y divide-white/5">
                      {pagedMilestones.map((m, idx) => (
                        <button
                          key={`${m.player}_${(safeMsPage - 1) * LIST_PAGE_SIZE + idx}`}
                          type="button"
                          onClick={() => onInspect({ kind: 'player', name: m.player, club: m.club })}
                          className="flex w-full items-center justify-between py-2.5 text-left text-xs hover:bg-white/[0.04]"
                        >
                          <div>
                            <div className="font-semibold text-slate-100">{m.player}</div>
                            <div className="text-[11px] text-slate-400">
                              {m.club} · {m.age}yo
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="font-medium text-amber-400">{m.milestone}</div>
                            <div className="font-mono text-[11px] text-slate-400 tabular-nums">
                              {m.value} {m.stat}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                    {digest.seasonMilestones.length > LIST_PAGE_SIZE && (
                      <div className="mt-2.5 flex items-center justify-between border-t border-white/10 pt-2 text-xs text-slate-400">
                        <span className="font-mono tabular-nums">
                          {(safeMsPage - 1) * LIST_PAGE_SIZE + 1}–{Math.min(safeMsPage * LIST_PAGE_SIZE, digest.seasonMilestones.length)} of {digest.seasonMilestones.length}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={safeMsPage <= 1}
                            onClick={() => setMilestonesPage((p) => Math.max(1, p - 1))}
                            className="rounded border border-white/10 px-2 py-0.5 text-slate-200 hover:bg-white/10 disabled:opacity-35"
                          >
                            Prev
                          </button>
                          <span className="font-mono tabular-nums">{safeMsPage}/{msTotalPages}</span>
                          <button
                            type="button"
                            disabled={safeMsPage >= msTotalPages}
                            onClick={() => setMilestonesPage((p) => Math.min(msTotalPages, p + 1))}
                            className="rounded border border-white/10 px-2 py-0.5 text-slate-200 hover:bg-white/10 disabled:opacity-35"
                          >
                            Next
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                );
              })()}
            </section>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Retirements this year */}
            <section className="rounded-lg border border-white/10 bg-[#121824] p-5">
              <h2 className="font-display text-base font-semibold text-slate-100">
                Final Whistle — Retired in {digest.year} ({digest.retiredThisYear.length})
              </h2>
              {sortedRetirements.length === 0 ? (
                <p className="py-6 text-xs text-slate-500">
                  No players retired this season (or season loaded from external save).
                </p>
              ) : (() => {
                const retTotalPages = Math.max(1, Math.ceil(sortedRetirements.length / LIST_PAGE_SIZE));
                const safeRetPage = Math.min(retirementsPage, retTotalPages);
                const pagedRetirements = sortedRetirements.slice(
                  (safeRetPage - 1) * LIST_PAGE_SIZE,
                  safeRetPage * LIST_PAGE_SIZE
                );
                return (
                  <>
                    <div className="mt-3 max-h-96 overflow-y-auto divide-y divide-white/5">
                      {pagedRetirements.map((r) => {
                        const tag = getRetirementTag(r.retirement_reason);
                        return (
                          <button
                            key={r.name}
                            type="button"
                            onClick={() =>
                              onInspect({ kind: 'player', name: r.name, club: r.club, league: r.league, retired: true })
                            }
                            className="flex w-full items-center justify-between gap-2 py-2.5 text-left text-xs hover:bg-white/[0.04]"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5 font-semibold text-slate-100">
                                <span>{r.name}</span>
                                {r.career_ballon_dor_wins > 0 && (
                                  <span className="text-amber-400">
                                    ({r.career_ballon_dor_wins}× BdO)
                                  </span>
                                )}
                                {tag && (
                                  <span className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${tag.cls}`}>
                                    {tag.label}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {r.club} ({r.league}) · {r.position} · Age {r.age} · OVR {r.overall}
                              </div>
                              {r.retirement_detail && r.retirement_reason && r.retirement_reason !== 'NATURAL_AGE' && (
                                <div className="text-[10px] text-slate-500 truncate">
                                  {r.retirement_detail}
                                </div>
                              )}
                            </div>
                            <div className="text-right font-mono text-[11px] text-slate-300 tabular-nums shrink-0">
                              {r.career_apps} apps · {r.career_goals}G {r.career_assists}A
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    {sortedRetirements.length > LIST_PAGE_SIZE && (
                      <div className="mt-2.5 flex items-center justify-between border-t border-white/10 pt-2 text-xs text-slate-400">
                        <span className="font-mono tabular-nums">
                          {(safeRetPage - 1) * LIST_PAGE_SIZE + 1}–{Math.min(safeRetPage * LIST_PAGE_SIZE, sortedRetirements.length)} of {sortedRetirements.length}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={safeRetPage <= 1}
                            onClick={() => setRetirementsPage((p) => Math.max(1, p - 1))}
                            className="rounded border border-white/10 px-2 py-0.5 text-slate-200 hover:bg-white/10 disabled:opacity-35"
                          >
                            Prev
                          </button>
                          <span className="font-mono tabular-nums">{safeRetPage}/{retTotalPages}</span>
                          <button
                            type="button"
                            disabled={safeRetPage >= retTotalPages}
                            onClick={() => setRetirementsPage((p) => Math.min(retTotalPages, p + 1))}
                            className="rounded border border-white/10 px-2 py-0.5 text-slate-200 hover:bg-white/10 disabled:opacity-35"
                          >
                            Next
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                );
              })()}
            </section>

            {/* Farewell Watch 34+ */}
            <section className="rounded-lg border border-white/10 bg-[#121824] p-5">
              <h2 className="font-display text-base font-semibold text-slate-100">
                Farewell Watch — Active Veterans 34+ ({digest.twilightPlayers.length})
              </h2>
              {digest.twilightPlayers.length === 0 ? (
                <p className="py-6 text-xs text-slate-500">No active players aged 34 or older.</p>
              ) : (
                <div className="mt-3 max-h-96 overflow-y-auto divide-y divide-white/5">
                  {digest.twilightPlayers.slice(0, 30).map((p) => (
                    <button
                      key={p.name}
                      type="button"
                      onClick={() =>
                        onInspect({ kind: 'player', name: p.name, club: p.club, league: p.league })
                      }
                      className="flex w-full items-center justify-between py-2.5 text-left text-xs hover:bg-white/[0.04]"
                    >
                      <div>
                        <div className="font-semibold text-slate-100">{p.name}</div>
                        <div className="text-[11px] text-slate-400">
                          {p.age}yo · {p.position} · {p.club} ({p.league}) · OVR {p.overall}
                        </div>
                      </div>
                      <div className="text-right font-mono text-[11px] text-slate-300 tabular-nums">
                        {p.career_seasons} yrs · {p.career_apps} apps · {p.career_goals}G
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* TAB 5: PER-AWARD PAST WINNERS ARCHIVE */}
      {tab === 'past_winners' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Ballon d'Or History */}
            <section className="rounded-lg border border-white/10 bg-[#121824] p-5">
              <h2 className="font-display text-base font-semibold text-amber-400">
                Ballon d&apos;Or — Past Winners &amp; Podiums
              </h2>
              {pastAwards.ballonDor.length === 0 ? (
                <p className="mt-4 text-xs text-slate-500">
                  No historical Ballon d&apos;Or winners yet. Simulate seasons to build the archive.
                </p>
              ) : (
                <div className="mt-3 max-h-96 overflow-y-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/10 text-slate-400">
                        <th className="py-2 font-medium">Year</th>
                        <th className="py-2 font-medium">Winner</th>
                        <th className="py-2 font-medium">Runner-Up</th>
                        <th className="py-2 font-medium">3rd Place</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {pastAwards.ballonDor.map((entry) => {
                        const first = entry.podium[0];
                        const second = entry.podium[1];
                        const third = entry.podium[2];
                        return (
                          <tr key={entry.year} className="hover:bg-white/[0.03]">
                            <td className="py-2 font-mono font-bold tabular-nums text-amber-400">
                              {entry.year}
                            </td>
                            <td className="py-2">
                              <button
                                type="button"
                                onClick={() =>
                                  onInspect({
                                    kind: 'player',
                                    name: entry.winner,
                                    club: first?.club,
                                    league: first?.league,
                                  })
                                }
                                className="font-semibold text-slate-100 hover:text-amber-400 hover:underline text-left"
                              >
                                {entry.winner}
                              </button>
                              {first && (
                                <div className="text-[11px] text-slate-400">
                                  {first.club} · {first.vote_pct}%
                                </div>
                              )}
                            </td>
                            <td className="py-2 text-slate-300">
                              {second ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onInspect({
                                      kind: 'player',
                                      name: second.name,
                                      club: second.club,
                                      league: second.league,
                                    })
                                  }
                                  className="hover:text-amber-400 hover:underline text-left"
                                >
                                  {second.name}
                                  <div className="text-[11px] text-slate-500">
                                    {second.club} · {second.vote_pct}%
                                  </div>
                                </button>
                              ) : (
                                '—'
                              )}
                            </td>
                            <td className="py-2 text-slate-300">
                              {third ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onInspect({
                                      kind: 'player',
                                      name: third.name,
                                      club: third.club,
                                      league: third.league,
                                    })
                                  }
                                  className="hover:text-amber-400 hover:underline text-left"
                                >
                                  {third.name}
                                  <div className="text-[11px] text-slate-500">
                                    {third.club} · {third.vote_pct}%
                                  </div>
                                </button>
                              ) : (
                                '—'
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* World Golden Boot & Manager of Season */}
            <div className="space-y-6">
              <section className="rounded-lg border border-white/10 bg-[#121824] p-5">
                <h2 className="font-display text-base font-semibold text-slate-100">
                  World Golden Boot — Past Winners
                </h2>
                {pastAwards.worldGoldenBoot.length === 0 ? (
                  <p className="mt-3 text-xs text-slate-500">
                    Recorded automatically after each simulated season.
                  </p>
                ) : (
                  <div className="mt-3 max-h-56 overflow-y-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-white/10 text-slate-400">
                          <th className="py-1.5">Year</th>
                          <th className="py-1.5">Player</th>
                          <th className="py-1.5">Club</th>
                          <th className="py-1.5 text-right">Goals</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {pastAwards.worldGoldenBoot.map((g) => (
                          <tr
                            key={g.year}
                            onClick={() =>
                              onInspect({ kind: 'player', name: g.name, club: g.club, league: g.league })
                            }
                            className="cursor-pointer hover:bg-white/[0.04]"
                          >
                            <td className="py-1.5 font-mono font-bold tabular-nums text-amber-400">{g.year}</td>
                            <td className="py-1.5 font-semibold text-slate-100">{g.name}</td>
                            <td className="py-1.5 text-slate-400">
                              {g.club} ({g.league})
                            </td>
                            <td className="py-1.5 text-right font-mono font-bold tabular-nums text-amber-300">
                              {g.goals}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <section className="rounded-lg border border-white/10 bg-[#121824] p-5">
                <h2 className="font-display text-base font-semibold text-slate-100">
                  Manager of the Season — Past Winners
                </h2>
                {pastAwards.managerOfSeason.length === 0 ? (
                  <p className="mt-3 text-xs text-slate-500">
                    Recorded automatically after each simulated season.
                  </p>
                ) : (
                  <div className="mt-3 max-h-56 overflow-y-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-white/10 text-slate-400">
                          <th className="py-1.5">Year</th>
                          <th className="py-1.5">Manager</th>
                          <th className="py-1.5">Club</th>
                          <th className="py-1.5 text-right">Overperformance</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {pastAwards.managerOfSeason.map((m) => (
                          <tr
                            key={m.year}
                            onClick={() =>
                              onInspect({ kind: 'club', name: m.club, league: m.league })
                            }
                            className="cursor-pointer hover:bg-white/[0.04]"
                          >
                            <td className="py-1.5 font-mono font-bold tabular-nums text-amber-400">{m.year}</td>
                            <td className="py-1.5 font-semibold text-slate-100">{m.manager}</td>
                            <td className="py-1.5 text-slate-400">
                              {m.club} ({m.league})
                            </td>
                            <td className="py-1.5 text-right font-mono font-bold tabular-nums text-emerald-400">
                              {m.delta >= 0 ? `+${m.delta}` : m.delta}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <section className="rounded-lg border border-amber-400/20 bg-[#121824] p-5">
                <h2 className="font-display text-base font-semibold text-amber-300">
                  FIFA Puskás Award — Past Winners
                </h2>
                {pastAwards.puskas.length === 0 ? (
                  <p className="mt-3 text-xs text-slate-500">
                    Recorded automatically after each simulated season.
                  </p>
                ) : (
                  <div className="mt-3 max-h-56 overflow-y-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-white/10 text-slate-400">
                          <th className="py-1.5">Year</th>
                          <th className="py-1.5">Scorer</th>
                          <th className="py-1.5">Goal Type &amp; Match</th>
                          <th className="py-1.5 text-right">Score</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {pastAwards.puskas.map((p) => (
                          <tr
                            key={p.year}
                            onClick={() =>
                              onInspect({
                                kind: 'player',
                                name: p.winner,
                                club: p.details?.club,
                                league: p.details?.league,
                                id: p.details?.playerId,
                              })
                            }
                            className="cursor-pointer hover:bg-white/[0.04]"
                          >
                            <td className="py-1.5 font-mono font-bold tabular-nums text-amber-400">{p.year}</td>
                            <td className="py-1.5 font-semibold text-slate-100">
                              {p.winner}
                              {p.details?.club ? (
                                <span className="ml-1.5 font-normal text-slate-400">({p.details.club})</span>
                              ) : null}
                            </td>
                            <td className="py-1.5 text-slate-400">
                              {p.details
                                ? `${p.details.goalType} · vs ${p.details.opponent} (${p.details.minute}'${p.details.week ? `, Wk ${p.details.week}` : ''})`
                                : 'Goal of the Season'}
                            </td>
                            <td className="py-1.5 text-right font-mono font-bold tabular-nums text-amber-300">
                              {p.details ? p.details.puskasScore.toFixed(1) : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          </div>

          {/* Second Champions Cup Past Winners */}
          {(hasTier2 || secCupPastWinners.length > 0) && (
            <section className="rounded-lg border border-sky-400/20 bg-[#121824] p-5">
              <h2 className="font-display text-base font-semibold text-sky-300">
                Second Champions Cup — Past Winners Archive ({secCupPastWinners.length})
              </h2>
              {secCupPastWinners.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500">
                  No Second Champions Cup seasons completed yet.
                </p>
              ) : (
                <div className="mt-3 max-h-72 overflow-y-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/10 text-slate-400">
                        <th className="py-2 pr-3 font-medium">Year</th>
                        <th className="py-2 pr-3 font-medium">Champion</th>
                        <th className="py-2 pr-3 font-medium">Runner-Up</th>
                        <th className="py-2 pr-3 font-medium">Golden Boot</th>
                        <th className="py-2 font-medium">MVP</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {secCupPastWinners.map((row) => (
                        <tr key={row.year} className="hover:bg-white/[0.03]">
                          <td className="py-2 pr-3 font-mono font-bold tabular-nums text-amber-400">
                            {row.year}
                          </td>
                          <td className="py-2 pr-3">
                            <button
                              type="button"
                              onClick={() => onInspect({ kind: 'club', name: row.champion })}
                              className="font-semibold text-sky-300 hover:underline"
                            >
                              {row.champion}
                            </button>
                          </td>
                          <td className="py-2 pr-3 text-slate-300">
                            {row.runnerUp ? (
                              <button
                                type="button"
                                onClick={() => onInspect({ kind: 'club', name: row.runnerUp! })}
                                className="hover:text-amber-400 hover:underline"
                              >
                                {row.runnerUp}
                              </button>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="py-2 pr-3 text-slate-300">
                            {row.goldenBoot ? `${row.goldenBoot.name} (${row.goldenBoot.g}G)` : '—'}
                          </td>
                          <td className="py-2 text-emerald-400">
                            {row.mvp ? `${row.mvp.name} (${row.mvp.r.toFixed(2)})` : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* Per-League Historical Awards */}
          <section className="rounded-lg border border-white/10 bg-[#121824] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-100">
                  Domestic League Honor Roll — Season by Season
                </h2>
                <p className="text-xs text-slate-400">
                  Golden Boot, Playmaker, Golden Glove, Player of the Season, and Young Player per year.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {hasTier2 && (
                  <div className="flex items-center gap-1 rounded border border-white/10 bg-[#0B0F17] p-0.5 text-[11px]">
                    {(
                      [
                        ['1', 'Tier 1'],
                        ['2', 'Tier 2'],
                        ['ALL', 'All'],
                      ] as const
                    ).map(([tk, lbl]) => (
                      <button
                        key={tk}
                        type="button"
                        onClick={() => setArchiveTier(tk)}
                        className={`rounded px-2 py-0.5 font-medium ${
                          archiveTier === tk ? 'bg-sky-400 text-[#0B0F17] font-semibold' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                )}
                <div className="flex flex-wrap gap-1.5">
                  {archiveLeagueOptions.map((lg) => (
                    <button
                      key={lg}
                      type="button"
                      onClick={() => setArchiveLeague(lg)}
                      className={`rounded-md px-3 py-1 font-mono text-xs font-medium transition-colors ${
                        activeArchiveLg === lg
                          ? 'bg-amber-400 text-[#0B0F17] font-semibold'
                          : 'border border-white/10 bg-[#0B0F17] text-slate-300 hover:text-white'
                      }`}
                    >
                      {lg}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {pastAwards.leagueHistory.filter((h) => h.award_winners?.league_awards?.[activeArchiveLg]).length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                No per-season domestic award archive recorded for {activeArchiveLg} yet.
              </p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-slate-400">
                      <th className="py-2 pr-3 font-medium">Year</th>
                      <th className="py-2 pr-3 font-medium">Golden Boot</th>
                      <th className="py-2 pr-3 font-medium">Playmaker</th>
                      <th className="py-2 pr-3 font-medium">Golden Glove</th>
                      <th className="py-2 pr-3 font-medium">Player of Season</th>
                      <th className="py-2 font-medium">Young Player</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {pastAwards.leagueHistory
                      .filter((h) => Boolean(h.award_winners?.league_awards?.[activeArchiveLg]))
                      .map((h) => {
                        const aw = h.award_winners!.league_awards![activeArchiveLg]!;
                        return (
                          <tr key={h.year} className="hover:bg-white/[0.03]">
                            <td className="py-2 pr-3 font-mono font-bold tabular-nums text-amber-400">
                              {h.year}
                            </td>
                            <td className="py-2 pr-3">
                              <button
                                type="button"
                                onClick={() =>
                                  onInspect({
                                    kind: 'player',
                                    name: aw.golden_boot.name,
                                    club: aw.golden_boot.club,
                                    league: activeArchiveLg,
                                  })
                                }
                                className="font-medium text-amber-300 hover:underline text-left"
                              >
                                {aw.golden_boot.name}
                              </button>
                              <div className="text-[11px] text-slate-500 tabular-nums">
                                {aw.golden_boot.club} · {aw.golden_boot.g}G
                              </div>
                            </td>
                            <td className="py-2 pr-3">
                              <button
                                type="button"
                                onClick={() =>
                                  onInspect({
                                    kind: 'player',
                                    name: aw.playmaker.name,
                                    club: aw.playmaker.club,
                                    league: activeArchiveLg,
                                  })
                                }
                                className="font-medium text-slate-200 hover:underline text-left"
                              >
                                {aw.playmaker.name}
                              </button>
                              <div className="text-[11px] text-slate-500 tabular-nums">
                                {aw.playmaker.club} · {aw.playmaker.a}A
                              </div>
                            </td>
                            <td className="py-2 pr-3">
                              {aw.golden_glove ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onInspect({
                                      kind: 'player',
                                      name: aw.golden_glove!.name,
                                      club: aw.golden_glove!.club,
                                      league: activeArchiveLg,
                                    })
                                  }
                                  className="font-medium text-slate-200 hover:underline text-left"
                                >
                                  {aw.golden_glove.name}
                                  <div className="text-[11px] text-slate-500 tabular-nums">
                                    {aw.golden_glove.club} · {aw.golden_glove.cs} CS
                                  </div>
                                </button>
                              ) : (
                                '—'
                              )}
                            </td>
                            <td className="py-2 pr-3">
                              <button
                                type="button"
                                onClick={() =>
                                  onInspect({
                                    kind: 'player',
                                    name: aw.player_of_season.name,
                                    club: aw.player_of_season.club,
                                    league: activeArchiveLg,
                                  })
                                }
                                className="font-medium text-emerald-400 hover:underline text-left"
                              >
                                {aw.player_of_season.name}
                              </button>
                              <div className="text-[11px] text-slate-500 tabular-nums">
                                {aw.player_of_season.club} · {aw.player_of_season.r.toFixed(2)}
                              </div>
                            </td>
                            <td className="py-2">
                              {aw.young_player ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onInspect({
                                      kind: 'player',
                                      name: aw.young_player!.name,
                                      club: aw.young_player!.club,
                                      league: activeArchiveLg,
                                    })
                                  }
                                  className="font-medium text-sky-400 hover:underline text-left"
                                >
                                  {aw.young_player.name}
                                  <div className="text-[11px] text-slate-500 tabular-nums">
                                    {aw.young_player.club} · {aw.young_player.r.toFixed(2)}
                                  </div>
                                </button>
                              ) : (
                                '—'
                              )}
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

      {/* TAB: INTERNATIONAL TOURNAMENT AWARDS */}
      {tab === 'international' && (
        <div className="space-y-6">
          {/* Current Season International Honors */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* World Cup */}
            <section className="rounded-lg border border-white/10 bg-[#121824] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-amber-400">
                  World Cup {digest.year}
                </h2>
                <span className="font-mono text-[11px] text-slate-400">
                  {digest.worldCupSummary ? 'Completed' : 'Every 4y'}
                </span>
              </div>
              {digest.worldCupSummary ? (
                <div className="space-y-2.5 text-xs">
                  <div>
                    <span className="text-slate-400">Champion: </span>
                    <button
                      type="button"
                      onClick={() =>
                        onInspect({ kind: 'nation', name: digest.worldCupSummary!.champion })
                      }
                      className="inline-flex items-center gap-1.5 font-semibold text-amber-300 hover:underline"
                    >
                      <NationFlag nation={digest.worldCupSummary.champion} size="xs" />
                      <span>{digest.worldCupSummary.champion}</span>
                    </button>
                  </div>
                  {[
                    ['Golden Ball', digest.worldCupSummary.awards?.golden_ball],
                    ['Golden Boot', digest.worldCupSummary.awards?.golden_boot],
                    ['Golden Glove', digest.worldCupSummary.awards?.golden_glove],
                    ['Best Young Player', digest.worldCupSummary.awards?.best_young_player],
                  ].map(([lbl, item]) => (
                    <div
                      key={String(lbl)}
                      className="rounded border border-white/10 bg-[#0B0F17]/75 p-2.5 flex items-center justify-between"
                    >
                      <span className="text-slate-400">{String(lbl)}</span>
                      {item ? (
                        <button
                          type="button"
                          onClick={() =>
                            onInspect({
                              kind: 'player',
                              name: (item as { name: string }).name,
                            })
                          }
                          className="font-medium text-slate-100 hover:text-amber-400 text-right"
                        >
                          {(item as { name: string }).name}{' '}
                          <span className="text-slate-500">
                            ({(item as { nation: string }).nation})
                          </span>
                        </button>
                      ) : (
                        <span className="text-slate-500">—</span>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  Not a World Cup summer in Season {digest.year}.
                </p>
              )}
            </section>

            {/* European Nations League */}
            <section className="rounded-lg border border-white/10 bg-[#121824] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-sky-400">
                  European Nations League
                </h2>
                <span className="font-mono text-[11px] text-slate-400">
                  {digest.nationsLeagueSummary?.phase === 'YEAR_2_FINALS'
                    ? 'Finals Complete'
                    : digest.nationsLeagueSummary?.phase === 'YEAR_1_GROUPS'
                    ? 'Year 1 Groups'
                    : 'Biennial'}
                </span>
              </div>
              {digest.nationsLeagueSummary?.champion ? (
                <div className="space-y-2.5 text-xs">
                  <div>
                    <span className="text-slate-400">Champion: </span>
                    <button
                      type="button"
                      onClick={() =>
                        onInspect({ kind: 'nation', name: digest.nationsLeagueSummary!.champion! })
                      }
                      className="inline-flex items-center gap-1.5 font-semibold text-sky-300 hover:underline"
                    >
                      <NationFlag nation={digest.nationsLeagueSummary.champion} size="xs" />
                      <span>{digest.nationsLeagueSummary.champion}</span>
                    </button>
                  </div>
                  {[
                    ['Tournament MVP', digest.nationsLeagueSummary.awards?.mvp],
                    ['Top Scorer', digest.nationsLeagueSummary.awards?.top_scorer],
                    ['Golden Glove', digest.nationsLeagueSummary.awards?.golden_glove],
                  ].map(([lbl, item]) => (
                    <div
                      key={String(lbl)}
                      className="rounded border border-white/10 bg-[#0B0F17]/75 p-2.5 flex items-center justify-between"
                    >
                      <span className="text-slate-400">{String(lbl)}</span>
                      {item ? (
                        <button
                          type="button"
                          onClick={() =>
                            onInspect({ kind: 'player', name: (item as { name: string }).name })
                          }
                          className="font-medium text-slate-100 hover:text-amber-400 text-right"
                        >
                          {(item as { name: string }).name}{' '}
                          <span className="text-slate-500">
                            ({(item as { nation: string }).nation})
                          </span>
                        </button>
                      ) : (
                        <span className="text-slate-500">—</span>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  {digest.nationsLeagueSummary?.phase === 'YEAR_1_GROUPS'
                    ? 'Group stage underway — Final Four & awards decided in Year 2.'
                    : 'No European Nations League finals concluded this season.'}
                </p>
              )}
            </section>

            {/* Allover World League */}
            <section className="rounded-lg border border-white/10 bg-[#121824] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-emerald-400">
                  Allover World League
                </h2>
                <span className="font-mono text-[11px] text-slate-400">
                  {digest.alloverLeagueSummary?.phase === 'YEAR_2_FINALS'
                    ? 'Finals Complete'
                    : digest.alloverLeagueSummary?.phase === 'YEAR_1_GROUPS'
                    ? 'Year 1 Groups'
                    : 'Biennial'}
                </span>
              </div>
              {digest.alloverLeagueSummary?.champion ? (
                <div className="space-y-2.5 text-xs">
                  <div>
                    <span className="text-slate-400">Champion: </span>
                    <button
                      type="button"
                      onClick={() =>
                        onInspect({ kind: 'nation', name: digest.alloverLeagueSummary!.champion! })
                      }
                      className="inline-flex items-center gap-1.5 font-semibold text-emerald-300 hover:underline"
                    >
                      <NationFlag nation={digest.alloverLeagueSummary.champion} size="xs" />
                      <span>{digest.alloverLeagueSummary.champion}</span>
                    </button>
                  </div>
                  {[
                    ['Tournament MVP', digest.alloverLeagueSummary.awards?.mvp],
                    ['Top Scorer', digest.alloverLeagueSummary.awards?.top_scorer],
                    ['Golden Glove', digest.alloverLeagueSummary.awards?.golden_glove],
                  ].map(([lbl, item]) => (
                    <div
                      key={String(lbl)}
                      className="rounded border border-white/10 bg-[#0B0F17]/75 p-2.5 flex items-center justify-between"
                    >
                      <span className="text-slate-400">{String(lbl)}</span>
                      {item ? (
                        <button
                          type="button"
                          onClick={() =>
                            onInspect({ kind: 'player', name: (item as { name: string }).name })
                          }
                          className="font-medium text-slate-100 hover:text-amber-400 text-right"
                        >
                          {(item as { name: string }).name}{' '}
                          <span className="text-slate-500">
                            ({(item as { nation: string }).nation})
                          </span>
                        </button>
                      ) : (
                        <span className="text-slate-500">—</span>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  {digest.alloverLeagueSummary?.phase === 'YEAR_1_GROUPS'
                    ? 'Group stage underway — knockout & awards decided in Year 2.'
                    : 'No Allover World League finals concluded this season.'}
                </p>
              )}
            </section>
          </div>

          {/* Historical International Award Winners */}
          <section className="rounded-lg border border-white/10 bg-[#121824] p-5">
            <h2 className="font-display text-base font-semibold text-slate-100 mb-3">
              Historical World Cup &amp; Regional Trophy Winners
            </h2>
            {getWorldCupPastWinners(state).length === 0 &&
            getNationsLeaguePastWinners(state).length === 0 &&
            getAlloverLeaguePastWinners(state).length === 0 ? (
              <p className="text-xs text-slate-500">
                Historical international tournament winners will appear here as cycles conclude.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 text-xs">
                <div>
                  <h3 className="font-semibold text-amber-300 mb-2">World Cup Golden Ball &amp; Winners</h3>
                  <div className="divide-y divide-white/5">
                    {getWorldCupPastWinners(state).map((w) => (
                      <div key={w.year} className="flex items-center justify-between py-2">
                        <span className="font-mono text-slate-400">{w.year}</span>
                        <button
                          type="button"
                          onClick={() => onInspect({ kind: 'nation', name: w.champion })}
                          className="inline-flex items-center gap-1.5 font-semibold text-slate-100 hover:text-amber-400"
                        >
                          <NationFlag nation={w.champion} size="xs" />
                          <span>{w.champion}</span>
                        </button>
                        <span className="text-slate-400">
                          {w.awards?.golden_ball?.name || '—'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <h3 className="font-semibold text-sky-300 mb-2">ENL &amp; Allover Champions</h3>
                  <div className="divide-y divide-white/5">
                    {[
                      ...getNationsLeaguePastWinners(state).map((x) => ({
                        ...x,
                        comp: 'ENL',
                      })),
                      ...getAlloverLeaguePastWinners(state).map((x) => ({
                        ...x,
                        comp: 'Allover',
                      })),
                    ]
                      .sort((a, b) => b.year - a.year)
                      .map((w, i) => (
                        <div key={`${w.year}-${w.comp}-${i}`} className="flex items-center justify-between py-2">
                          <span className="font-mono text-slate-400">
                            {w.year} · {w.comp}
                          </span>
                          <button
                            type="button"
                            onClick={() => onInspect({ kind: 'nation', name: w.champion })}
                            className="inline-flex items-center gap-1.5 font-semibold text-slate-100 hover:text-amber-400"
                          >
                            <NationFlag nation={w.champion} size="xs" />
                            <span>{w.champion}</span>
                          </button>
                          <span className="text-slate-400">{w.awards?.mvp?.name || '—'}</span>
                        </div>
                      ))}
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB: MISC AWARDS & HISTORICAL RECORDS */}
      {tab === 'misc' && (
        <div className="space-y-6">
          <section className="rounded-lg border border-white/10 bg-[#121824] p-5">
            <div className="border-b border-white/10 pb-3">
              <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-slate-100">
                <StudioIcon name="boot" size="md" alt="Misc Awards Emblem" />
                <span>Misc Awards &amp; Historical Oddities</span>
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                All-time minor awards across active &amp; retired players — longevity extremes, red/yellow cards, Ballon d&apos;Or near-misses, transfer records &amp; tactical versatility.
              </p>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {miscAwards.map((aw) => (
                <article
                  key={aw.id}
                  className="flex flex-col justify-between rounded-lg border border-white/10 bg-[#0B0F17]/75 p-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                          {aw.category}
                        </div>
                        <h3 className="mt-0.5 text-sm font-semibold text-slate-100">{aw.title}</h3>
                      </div>
                      {aw.winner && (
                        <span className="font-mono text-sm font-bold tabular-nums text-amber-400">
                          {aw.winner.valueLabel}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] text-slate-400">{aw.subtitle}</p>

                    {aw.winner ? (
                      <div className="mt-3 border-t border-white/10 pt-2.5">
                        <div className="flex items-baseline justify-between gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              onInspect({
                                kind: 'player',
                                name: aw.winner!.name,
                                club: aw.winner!.club,
                                league: aw.winner!.league,
                              })
                            }
                            className="text-left text-sm font-semibold text-white hover:text-amber-400 hover:underline"
                          >
                            {aw.winner.name}
                          </button>
                          <span className="font-mono text-[11px] text-slate-400">
                            {aw.winner.position} · {aw.winner.status === 'retired' ? 'RET' : 'ACT'}
                          </span>
                        </div>
                        <div className="mt-0.5 text-xs text-slate-400">
                          <button
                            type="button"
                            onClick={() =>
                              onInspect({
                                kind: 'club',
                                name: aw.winner!.club,
                                league: aw.winner!.league,
                              })
                            }
                            className="hover:text-sky-300 hover:underline"
                          >
                            {aw.winner.club}
                          </button>{' '}
                          <span className="text-slate-500">({aw.winner.league})</span>
                        </div>
                        <div className="mt-1 font-mono text-[11px] text-slate-300 tabular-nums">
                          {aw.winner.detail}
                        </div>
                      </div>
                    ) : (
                      <div className="mt-3 border-t border-white/10 pt-3 text-xs text-slate-500">
                        No qualifying players yet — simulate seasons to unlock this record.
                      </div>
                    )}
                  </div>

                  {aw.runnersUp.length > 0 && (
                    <div className="mt-3 border-t border-white/5 pt-2">
                      <div className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
                        Contenders
                      </div>
                      <div className="mt-1 space-y-1">
                        {aw.runnersUp.map((r, rIdx) => (
                          <div
                            key={`${aw.id}_${r.name}_${rIdx}`}
                            className="flex items-center justify-between gap-2 text-[11px]"
                          >
                            <button
                              type="button"
                              onClick={() =>
                                onInspect({
                                  kind: 'player',
                                  name: r.name,
                                  club: r.club,
                                  league: r.league,
                                })
                              }
                              className="truncate text-left text-slate-300 hover:text-amber-400 hover:underline"
                            >
                              {rIdx + 2}. {r.name}{' '}
                              <span className="text-slate-500">
                                ({r.club} · {r.position})
                              </span>
                            </button>
                            <span className="shrink-0 font-mono tabular-nums text-slate-400">
                              {r.valueLabel}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </article>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB: GOAL & SHOT DNA */}
      {tab === 'goal_dna' && (
        <ShotBreakdownPanel
          state={state}
          matchesDb={matchesDb ?? null}
          digest={digest}
          saveId={saveId}
          years={years}
          onInspect={onInspect}
          onAttachMatchesFile={onAttachMatchesFile}
        />
      )}
    </div>
  );
}
