import { useMemo, useState } from 'react';
import {
  Calendar,
  Compass,
  Copy,
  Check,
  Download,
  FastForward,
  FileText,
  Flame,
  Globe,
  Newspaper,
  Pin,
  Play,
  Star,
  TrendingDown,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import type {
  AppSection,
  ChampionsKnockoutMatch,
  InspectorTarget,
  MatchesDatabase,
  MatchResult,
  StateFile,
  WeeklyNewsEvent,
  YearbookDigest,
} from '../types/gcff';
import { formatMarketValue, posSuffix } from '../engine/generator';
import { getLeagueTier } from '../engine/constants';
import {
  computeLiveUnderperformers,
  PRESEASON_END_WEEK,
  type WeeklyAdvanceMode,
} from '../engine/weeklySimulator';
import { renderWeekbookText } from '../engine/weekbook';
import { exportWeekbookTxt, exportYearbookTxt } from '../utils/exportFiles';
import {
  getInternationalCycleStatus,
  getLeagueNationName,
} from '../utils/nationHelpers';
import { NationFlag } from './common/NationFlag';
import { StudioIcon } from './common/StudioIcon';
import { LeagueLogo } from './common/LeagueLogo';
import { CompetitionLogo } from './common/CompetitionLogo';
import {
  computeSeasonMatchSuperlatives,
  computeWorldNationRankings,
} from '../utils/worldAnalytics';
import {
  computeGoalDnaReport,
  computeMilestoneWatch,
  computeRivalryAlmanac,
} from '../utils/universeObservatory';
import { formatWeekTag, getLeagueMwWeekMap } from '../utils/matchWeekHelpers';
import { buildTrackRadar, type TrackRadarCategory } from '../utils/trackRadar';
import { CURRENT_GENERATION } from '../data/changelog';

interface OverviewViewProps {
  state: StateFile;
  matchesDb: MatchesDatabase | null;
  digest: YearbookDigest;
  yearbookText: string;
  onInspect: (target: InspectorTarget) => void;
  onNavigate: (section: AppSection) => void;
  onOpenRecordsTab?: (tab: 'milestones' | 'rivalries') => void;
  onOpenAwardsTab?: (tab: 'goal_dna' | 'transfers') => void;
  onOpenSimModal: () => void;
  onSimulateWeek?: () => void;
  onAdvanceWeeks?: (mode: WeeklyAdvanceMode, count?: number) => void;
  onStartNextSeason?: () => void;
  onOpenSeasonEnd?: () => void;
  isSimulating?: boolean;
  isViewingPastSnapshot?: boolean;
  bookmarks?: Array<{ type: 'club' | 'league' | 'nation' | 'player'; id: string; label: string; sub?: string }>;
  shortlist?: string[];
  onToggleBookmark?: (item: { type: 'club' | 'league' | 'nation' | 'player'; id: string; label: string; sub?: string }) => void;
  onToggleShortlist?: (playerIdOrName: string) => void;
}

export function OverviewView({
  state,
  matchesDb,
  digest,
  yearbookText,
  onInspect,
  onNavigate,
  onOpenRecordsTab,
  onOpenAwardsTab,
  onOpenSimModal,
  onSimulateWeek,
  onAdvanceWeeks,
  onStartNextSeason,
  onOpenSeasonEnd,
  isSimulating = false,
  isViewingPastSnapshot = false,
  bookmarks = [],
  shortlist = [],
  onToggleBookmark,
  onToggleShortlist,
}: OverviewViewProps) {
  const [showRawYearbook, setShowRawYearbook] = useState(false);
  const [rawFilter, setRawFilter] = useState('');
  const [copied, setCopied] = useState(false);
  const [leagueTierView, setLeagueTierView] = useState<'all' | 1 | 2>(1);
  const [newsFilter, setNewsFilter] = useState<'all' | WeeklyNewsEvent['category']>('all');
  const [raceLimit, setRaceLimit] = useState<10 | 25>(10);
  const [pressureTab, setPressureTab] = useState<'under' | 'over'>('under');
  const [matchCompFilter, setMatchCompFilter] = useState<string>('ALL');
  const [showAllWeekMatches, setShowAllWeekMatches] = useState(false);
  const [matchCenterTab, setMatchCenterTab] = useState<'results' | 'upcoming'>('results');
  const [upcomingLgFilter, setUpcomingLgFilter] = useState<string>('ALL');
  const [showWeekbook, setShowWeekbook] = useState(false);
  const [weekbookFilter, setWeekbookFilter] = useState('');
  const [weekbookCopied, setWeekbookCopied] = useState(false);
  const [radarFilter, setRadarFilter] = useState<TrackRadarCategory>('ALL');

  const live = state.live_season ?? null;
  const leagueMwWeekMap = useMemo(() => getLeagueMwWeekMap(live), [live]);
  const trackItems = useMemo(
    () => buildTrackRadar(state, matchesDb, digest),
    [state, matchesDb, digest]
  );
  const filteredTrackItems = useMemo(
    () =>
      radarFilter === 'ALL'
        ? trackItems
        : trackItems.filter((item) => item.category === radarFilter),
    [trackItems, radarFilter]
  );
  const underperformers = useMemo(
    () => (live ? computeLiveUnderperformers(state, live) : []),
    [state, live]
  );

  const clubsCount = useMemo(() => {
    let total = 0;
    for (const lgObj of Object.values(state.players || {})) {
      total += Object.keys(lgObj.clubs || {}).length;
    }
    return total;
  }, [state.players]);

  const leagueTierStats = useMemo(() => {
    const entries = Object.entries(digest.standings || {});
    let t1 = 0;
    let t2 = 0;
    for (const [lgCode, data] of entries) {
      const tier = data.tier ?? getLeagueTier(lgCode, state.players?.[lgCode]);
      if (tier === 2) t2++;
      else t1++;
    }
    return { total: entries.length, t1, t2, hasTier2: t2 > 0 };
  }, [digest.standings, state.players]);

  const isBootstrapOnly =
    !digest.hasMatchesDb &&
    state.history.length === 0 &&
    Object.values(digest.standings).every((s) => s.table.every((r) => r.P === 0));

  const rawChampionsWinner = matchesDb?.champions_cup?.champion || null;
  const championsWinner = rawChampionsWinner && rawChampionsWinner !== 'TBD' ? rawChampionsWinner : null;
  const championsRunner =
    championsWinner && matchesDb?.champions_cup?.runner_up !== 'TBD'
      ? matchesDb?.champions_cup?.runner_up || null
      : null;
  const rawChampionsFinal = matchesDb?.champions_cup?.final || null;
  const championsFinal =
    rawChampionsFinal && rawChampionsFinal.home !== 'TBD' && rawChampionsFinal.away !== 'TBD'
      ? rawChampionsFinal
      : null;
  const rawSecWinner = matchesDb?.second_champions_cup?.champion || null;
  const secondChampionsWinner = rawSecWinner && rawSecWinner !== 'TBD' ? rawSecWinner : null;
  const secondChampionsRunner =
    secondChampionsWinner && matchesDb?.second_champions_cup?.runner_up !== 'TBD'
      ? matchesDb?.second_champions_cup?.runner_up || null
      : null;
  const rawSecFinal = matchesDb?.second_champions_cup?.final || null;
  const secondChampionsFinal =
    rawSecFinal && rawSecFinal.home !== 'TBD' && rawSecFinal.away !== 'TBD' ? rawSecFinal : null;
  const isLeagueComplete = !live || live.seasonEnded || live.currentWeek >= 40;
  const isCeremonyComplete = !live || live.seasonEnded || Boolean(live.awardsCeremonyCompleted);
  const cwcWinner = matchesDb?.cup?.champion || null;
  const cwcFinal = matchesDb?.cup?.knockout?.FINAL?.[0] || null;
  const cwcTeamCount =
    Object.keys(matchesDb?.cup?.groups || {}).length * 6 || clubsCount;

  const toKnockoutMatch = (k: ChampionsKnockoutMatch): MatchResult => {
    const parts = String(k.score || '0-0').split('-');
    const hg = Number.parseInt(parts[0] || '0', 10) || 0;
    const ag = Number.parseInt(parts[1] || '0', 10) || 0;
    return {
      h: k.home,
      a: k.away,
      sc: k.score,
      hg,
      ag,
      pos: k.pos ?? [0, 0],
      shots: k.shots ?? [0, 0],
      sot: k.sot ?? [0, 0],
      xg: k.xg ?? [0, 0],
      corners: k.corners,
      fouls: k.fouls,
      bigChances: k.bigChances,
      goalTypes: k.goalTypes,
      shotTypes: k.shotTypes,
      ev: k.ev ?? [],
      motm: k.motm ?? null,
      ratings: k.ratings ?? {},
      et: k.et,
      pens: k.pens ?? undefined,
      winner: k.winner,
      week: k.week,
      iconicGoals: k.iconicGoals,
    };
  };

  const bdorWinner = digest.ballonDor?.top_10?.[0] || null;
  const latestHistory = state.history?.[state.history.length - 1];

  const filteredYearbookLines = useMemo(() => {
    if (!showRawYearbook) return '';
    const q = rawFilter.trim().toLowerCase();
    if (!q) return yearbookText;
    return yearbookText
      .split('\n')
      .filter((line) => line.toLowerCase().includes(q))
      .join('\n');
  }, [showRawYearbook, rawFilter, yearbookText]);

  const weekbookText = useMemo(
    () => (live || showWeekbook ? renderWeekbookText(state, matchesDb, digest) : ''),
    [live, showWeekbook, state, matchesDb, digest]
  );

  const filteredWeekbookLines = useMemo(() => {
    if (!showWeekbook || !weekbookText) return '';
    const q = weekbookFilter.trim().toLowerCase();
    if (!q) return weekbookText;
    return weekbookText
      .split('\n')
      .filter((line) => line.toLowerCase().includes(q))
      .join('\n');
  }, [showWeekbook, weekbookFilter, weekbookText]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(yearbookText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleCopyWeekbook = async () => {
    try {
      await navigator.clipboard.writeText(weekbookText);
      setWeekbookCopied(true);
      setTimeout(() => setWeekbookCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const intlStatus = useMemo(
    () => getInternationalCycleStatus(digest.year, state, digest, matchesDb),
    [digest, state, matchesDb]
  );
  const top5Nations = useMemo(() => computeWorldNationRankings(state).slice(0, 5), [state]);
  const matchSuperlatives = useMemo(
    () => computeSeasonMatchSuperlatives(state, matchesDb, digest),
    [state, matchesDb, digest]
  );
  const observatoryPulse = useMemo(() => {
    if (isBootstrapOnly) {
      return {
        imminent: [],
        topRivalries: [],
        topSeasonDerbies: [],
        spectacularGoals: [],
        seasonGoalsTotal: 0,
      };
    }
    const ms = computeMilestoneWatch(state, digest);
    const riv = computeRivalryAlmanac(state, matchesDb);
    const dna = computeGoalDnaReport(state, matchesDb, digest);
    return {
      imminent: ms.imminentMilestones.slice(0, 4),
      topRivalries: riv.pairs.slice(0, 3),
      topSeasonDerbies: riv.seasonDerbies.slice(0, 3),
      spectacularGoals: dna.seasonBreakdown.filter((r) => r.isSpectacular && r.count > 0).slice(0, 5),
      seasonGoalsTotal: dna.seasonTotal,
    };
  }, [isBootstrapOnly, state, digest, matchesDb]);

  const filteredNews = useMemo(() => {
    if (!live?.weeklyNews) return [];
    if (newsFilter === 'all') return live.weeklyNews;
    return live.weeklyNews.filter((ev) => ev.category === newsFilter);
  }, [live?.weeklyNews, newsFilter]);

  const matchComps = useMemo(() => {
    if (!live?.thisWeekMatches?.length) return [];
    const seen = new Set<string>();
    const list: string[] = [];
    for (const item of live.thisWeekMatches) {
      if (!seen.has(item.competition)) {
        seen.add(item.competition);
        list.push(item.competition);
      }
    }
    return list;
  }, [live?.thisWeekMatches]);

  const hasDomesticCupThisWeek = useMemo(() => {
    return (live?.thisWeekMatches || []).some((m) =>
      m.competition.toLowerCase().includes('cup') ||
      m.competition.includes('·')
    );
  }, [live?.thisWeekMatches]);

  const hasFriendliesThisWeek = useMemo(
    () => (live?.thisWeekMatches || []).some((m) => Boolean(m.match.isFriendly)),
    [live?.thisWeekMatches]
  );

  const hasKeyFriendliesThisWeek = useMemo(
    () => (live?.thisWeekMatches || []).some((m) => Boolean(m.match.isKeyFriendly)),
    [live?.thisWeekMatches]
  );

  const filteredMatches = useMemo(() => {
    if (!live?.thisWeekMatches?.length) return [];
    if (matchCompFilter === 'KEY_FRIENDLIES') {
      return live.thisWeekMatches.filter((m) => Boolean(m.match.isKeyFriendly));
    }
    if (matchCompFilter === 'ALL_FRIENDLIES') {
      return live.thisWeekMatches.filter((m) => Boolean(m.match.isFriendly));
    }
    if (matchCompFilter === 'DOMESTIC_CUPS') {
      return live.thisWeekMatches.filter(
        (m) =>
          !m.match.isFriendly &&
          (m.competition.toLowerCase().includes('cup') || m.competition.includes('·'))
      );
    }
    if (matchCompFilter === 'ALL' || !matchComps.includes(matchCompFilter)) {
      if (showAllWeekMatches) return live.thisWeekMatches;
      const cupMatches = live.thisWeekMatches.filter(
        (m) =>
          !m.match.isFriendly &&
          (m.competition.toLowerCase().includes('cup') || m.competition.includes('·'))
      );
      if (cupMatches.length > 0) {
        const leagueMatches = live.thisWeekMatches.filter((m) => !cupMatches.includes(m));
        return [...cupMatches, ...leagueMatches.slice(0, Math.max(16, 40 - cupMatches.length))];
      }
      return live.thisWeekMatches.slice(0, 36);
    }
    return live.thisWeekMatches.filter((m) => m.competition === matchCompFilter);
  }, [live?.thisWeekMatches, matchCompFilter, matchComps, showAllWeekMatches]);

  const upcomingFriendlies = useMemo(() => {
    if (!live || live.seasonEnded || live.currentWeek >= PRESEASON_END_WEEK) return null;
    const nextWk = live.currentWeek + 1;
    const list = live.preseason_friendlies?.[nextWk] || [];
    if (list.length === 0) return null;
    return { week: nextWk, fixtures: list };
  }, [live]);

  const upcomingSlate = useMemo(() => {
    if (!live || live.seasonEnded) return null;
    const nextMwIdx = live.league_mw_played;
    const lgCodes = Object.keys(live.league_fixtures || {});
    if (lgCodes.length === 0) return null;
    const mwToCalWeek: Record<number, number> = {};
    for (const [calWkStr, mwNum] of Object.entries(live.league_mw_week_map || {})) {
      mwToCalWeek[Number(mwNum)] = Number(calWkStr);
    }
    const nextMw = nextMwIdx + 1;
    const calWk = mwToCalWeek[nextMw] ?? null;
    const targetCodes =
      upcomingLgFilter !== 'ALL' && live.league_fixtures?.[upcomingLgFilter]
        ? [upcomingLgFilter]
        : lgCodes;
    const items: Array<{
      league: string;
      leagueName: string;
      mw: number;
      calWk: number | null;
      home: string;
      away: string;
    }> = [];
    for (const lg of targetCodes) {
      const fixtures = live.league_fixtures?.[lg]?.[nextMwIdx] || [];
      const lgName = state.players?.[lg]?.name || lg;
      for (const [home, away] of fixtures) {
        items.push({ league: lg, leagueName: lgName, mw: nextMw, calWk, home, away });
      }
    }
    if (items.length === 0) return null;
    return {
      mw: nextMw,
      calWk,
      leagues: lgCodes,
      items: upcomingLgFilter === 'ALL' ? items.slice(0, 24) : items,
      totalItems: items.length,
    };
  }, [live, state.players, upcomingLgFilter]);

  const underList = useMemo(
    () => underperformers.filter((u) => u.status === 'CRISIS' || u.status === 'UNDERPERFORMING'),
    [underperformers]
  );
  const overList = useMemo(
    () =>
      underperformers
        .filter((u) => u.status === 'OVERACHIEVING')
        .slice()
        .sort((a, b) => b.delta - a.delta),
    [underperformers]
  );

  const isLiveSeasonEnded = Boolean(live && (live.seasonEnded || live.currentWeek >= 52));
  const simDisabled = isSimulating || isViewingPastSnapshot;

  return (
    <div className="mx-auto max-w-[1440px] space-y-8 px-6 py-8">
      {/* Season Header & Bootstrap Banner */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-6">
        <div>
          <p className="text-xs font-medium text-amber-400">
            {live
              ? `Live Season ${live.season} · Week ${live.currentWeek}/52 · ${live.phaseLabel}`
              : `GCFF Season Almanac · ${digest.isCupYear ? 'League, Champions Cup & Club World Cup Year' : 'League & Champions Cup Year'} · ${intlStatus.cycleLabel}`}
          </p>
          <h1 className="mt-1.5 font-display text-3xl font-bold tracking-tight text-slate-100 [text-wrap:balance]">
            {live ? `Season ${digest.year} Live Command Hub` : `Season ${digest.year} Executive Yearbook`}
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            {clubsCount.toLocaleString()} clubs across {leagueTierStats.total} divisions
            {leagueTierStats.hasTier2 ? ` (${leagueTierStats.t1} Tier 1 · ${leagueTierStats.t2} Tier 2)` : ''} ·{' '}
            {Object.keys(state.nations || {}).length || 32} National Teams · {digest.activeCount.toLocaleString()} active players ·{' '}
            {digest.retiredTotalCount.toLocaleString()} retired players archived
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => exportYearbookTxt(digest.year, yearbookText)}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-white/[0.08] transition-colors whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Download yearbook_{digest.year}.txt
          </button>

          {live ? (
            isLiveSeasonEnded ? (
              <button
                type="button"
                disabled={simDisabled}
                onClick={() => (onStartNextSeason ? onStartNextSeason() : onOpenSeasonEnd?.())}
                className="inline-flex items-center gap-1.5 rounded-md bg-emerald-400 px-3.5 py-2 text-xs font-semibold text-[#0B0F17] hover:bg-emerald-300 disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
              >
                <Play className="h-3.5 w-3.5" />
                Start Season {live.season + 1}
              </button>
            ) : (
              <button
                type="button"
                disabled={simDisabled}
                onClick={() => onSimulateWeek?.()}
                className="inline-flex items-center gap-1.5 rounded-md bg-amber-400 px-3.5 py-2 text-xs font-semibold text-[#0B0F17] hover:bg-amber-300 disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
              >
                <Play className="h-3.5 w-3.5" />
                Sim Week {live.currentWeek + 1}
              </button>
            )
          ) : (
            <button
              type="button"
              onClick={onOpenSimModal}
              className="inline-flex items-center gap-1.5 rounded-md bg-amber-400 px-3.5 py-2 text-xs font-semibold text-[#0B0F17] hover:bg-amber-300 transition-colors whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5" />
              Simulate {digest.year + 1}
            </button>
          )}
        </div>
      </div>

      {/* Quick Section Jump Bar */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-white/5 pb-3 text-xs text-slate-400">
        <span className="font-medium text-slate-500">Jump to:</span>
        {[
          ...(live ? [{ id: 'ov-live-hub', label: 'Live Hub & Races' }] : []),
          { id: 'ov-kpis', label: 'Key Metrics' },
          { id: 'ov-champions', label: 'League Champions & Honors' },
          { id: 'ov-pulse', label: 'Season Pulse' },
          ...(!isBootstrapOnly ? [{ id: 'ov-observatory', label: 'Observatory' }] : []),
          { id: 'ov-drama', label: 'Matchday Superlatives' },
          { id: 'ov-intl', label: 'International' },
          { id: 'ov-weekbook', label: 'Weekbook' },
          { id: 'ov-yearbook', label: 'Plain-Text Yearbook' },
        ].map((anchor) => (
          <button
            key={anchor.id}
            type="button"
            onClick={() => {
              document.getElementById(anchor.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            className="font-medium text-slate-300 hover:text-amber-400 transition-colors whitespace-nowrap"
          >
            {anchor.label}
          </button>
        ))}
      </div>

      {isBootstrapOnly && !live && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-amber-400/30 bg-amber-400/[0.06] px-5 py-4">
          <div className="max-w-2xl">
            <h2 className="font-display text-sm font-semibold text-amber-300">
              Bootstrap World Ready ({digest.year})
            </h2>
            <p className="mt-1 text-xs text-slate-300">
              This is a freshly generated starting database matching PlayerGeneration. Browse all{' '}
              {clubsCount.toLocaleString()} clubs and ~{digest.activeCount.toLocaleString()} players in the Database tab now, or click Simulate {digest.year + 1}{' '}
              to run the first full competitive season.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenSimModal}
            className="rounded-md bg-amber-400 px-4 py-2 text-xs font-semibold text-[#0B0F17] hover:bg-amber-300 transition-colors whitespace-nowrap shrink-0"
          >
            Run Season {digest.year + 1}
          </button>
        </div>
      )}

      {/* LIVE WEEK-BY-WEEK COMMAND HUB */}
      {live && (
        <section id="ov-live-hub" className="scroll-mt-28 space-y-5">
          {/* Status & Weekly Advance Controls */}
          <div className="rounded-lg border border-white/10 bg-[#121824] p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="border border-amber-400/40 bg-amber-400/10 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-300 tabular-nums">
                  S{live.season} · WK {live.currentWeek}/52
                </span>
                <span className="font-display text-sm font-semibold text-slate-100">
                  {live.phaseLabel}
                </span>
                {live.windowState?.open ? (
                  <span
                    className={`border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide ${
                      live.windowState.isDeadlineDay
                        ? 'border-amber-400/50 bg-amber-400/15 text-amber-300'
                        : 'border-emerald-400/40 bg-emerald-500/10 text-emerald-300'
                    }`}
                  >
                    {live.windowState.isDeadlineDay
                      ? `${live.windowState.windowName} Deadline Day`
                      : `${live.windowState.windowName} Window Open · Closes Wk ${live.windowState.closesWeek}`}
                  </span>
                ) : (
                  <span className="border border-white/10 bg-white/[0.03] px-2 py-0.5 font-mono text-[10px] text-slate-400 uppercase tracking-wide">
                    {live.currentWeek < 20 ? 'Transfer Window Closed · Winter Wk 20' : 'Transfer Windows Closed'}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {isLiveSeasonEnded ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onOpenSeasonEnd?.()}
                      className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/[0.08]"
                    >
                      <Trophy className="h-3.5 w-3.5 text-amber-400" />
                      Season {live.season} Review
                    </button>
                    <button
                      type="button"
                      disabled={simDisabled}
                      onClick={() => onStartNextSeason?.()}
                      className="inline-flex items-center gap-1.5 rounded-md bg-emerald-400 px-3.5 py-1.5 text-xs font-semibold text-[#0B0F17] hover:bg-emerald-300 disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      <Play className="h-3.5 w-3.5" />
                      Start Season {live.season + 1} (Week 1)
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={simDisabled}
                      onClick={() => onSimulateWeek?.()}
                      className="inline-flex items-center gap-1.5 rounded-md bg-amber-400 px-3 py-1.5 text-xs font-semibold text-[#0B0F17] hover:bg-amber-300 disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      <Play className="h-3.5 w-3.5" />
                      Sim Week {live.currentWeek + 1}
                    </button>
                    <button
                      type="button"
                      disabled={simDisabled}
                      onClick={() => onAdvanceWeeks?.('count', 4)}
                      className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 font-mono text-[11px] font-medium text-slate-200 hover:border-amber-400/40 disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      <FastForward className="h-3 w-3 text-amber-400" />
                      +4 Wks
                    </button>
                    <button
                      type="button"
                      disabled={simDisabled}
                      onClick={() => onAdvanceWeeks?.('next_event')}
                      className="rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:border-amber-400/40 disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      Next Event
                    </button>
                    {live.currentWeek < 23 && (
                      <button
                        type="button"
                        disabled={simDisabled}
                        onClick={() => onAdvanceWeeks?.('deadline')}
                        className="rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:border-amber-400/40 disabled:opacity-45 disabled:cursor-not-allowed"
                      >
                        {live.currentWeek < 6 ? 'Summer Deadline' : 'Winter Deadline'}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={simDisabled}
                      onClick={() => onAdvanceWeeks?.('season_end')}
                      className="rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-[11px] font-medium text-slate-300 hover:border-white/25 disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      Finish Season
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={onOpenSimModal}
                  className="rounded-md border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[11px] font-medium text-slate-400 hover:text-slate-200"
                >
                  Batch Season Sim
                </button>
              </div>
            </div>

            {isViewingPastSnapshot && (
              <div className="rounded border border-amber-400/35 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
                Viewing historical snapshot (Week {live.currentWeek}/52). Use <span className="font-semibold">Jump to Live</span> or <span className="font-semibold">Resume from Wk {live.currentWeek}</span> in the top workspace bar to simulate forward.
              </div>
            )}

            {/* 52-Week Living Calendar Milestones */}
            {live.upcomingMilestones && live.upcomingMilestones.length > 0 && (
              <div className="border-t border-white/10 pt-3">
                <div className="mb-2 flex items-center justify-between text-[11px] text-slate-400">
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-300">
                    <Calendar className="h-3.5 w-3.5 text-amber-400" />
                    Season {live.season} Key Calendar Milestones
                  </span>
                  <span className="font-mono tabular-nums text-slate-500">
                    League MW {live.league_mw_played}/30 · {Math.round((live.currentWeek / 52) * 100)}% Season Elapsed
                  </span>
                </div>
                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  {live.upcomingMilestones.map((m) => (
                    <div
                      key={`${m.week}_${m.label}`}
                      className={`shrink-0 rounded border px-2.5 py-1.5 text-[11px] ${
                        m.current
                          ? 'border-amber-400/60 bg-amber-400/15 text-amber-200'
                          : m.done
                          ? 'border-emerald-500/25 bg-emerald-500/[0.06] text-emerald-300/80'
                          : 'border-white/10 bg-[#0B0F17] text-slate-400'
                      }`}
                    >
                      <div className="font-mono text-[10px] font-bold tabular-nums">
                        WK {m.week} {m.done ? '· DONE' : m.current ? '· NOW' : ''}
                      </div>
                      <div className="whitespace-nowrap font-medium">{m.label}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 2-Column Feed & Matchday Center */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Live Weekly Newsroom */}
            <div className="rounded-lg border border-white/10 bg-[#121824] p-4 flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                <h2 className="inline-flex items-center gap-2 font-display text-sm font-semibold text-slate-100">
                  <Newspaper className="h-4 w-4 text-amber-400" />
                  Live Universe Wire
                </h2>
                <div className="flex flex-wrap items-center gap-1">
                  {(
                    [
                      ['all', 'All'],
                      ['transfer', 'Transfers'],
                      ['loan', 'Loans'],
                      ['cup', 'Cups'],
                      ['match', 'Matches'],
                      ['manager', 'Managers'],
                      ['injury', 'Injuries'],
                      ['contract', 'Contracts'],
                      ['award', 'Awards'],
                      ['finance', 'Finance'],
                    ] as const
                  ).map(([cat, lbl]) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setNewsFilter(cat)}
                      className={`rounded border px-2 py-0.5 text-[10px] font-medium transition-colors ${
                        newsFilter === cat
                          ? 'border-amber-400 bg-amber-400 text-[#0B0F17] font-semibold'
                          : 'border-white/10 bg-[#0B0F17] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-2 max-h-[360px] flex-1 overflow-y-auto divide-y divide-white/5 pr-1">
                {filteredNews.length === 0 ? (
                  <p className="py-10 text-center text-xs text-slate-500">
                    No news recorded yet for this filter. Advance weeks to generate live events.
                  </p>
                ) : (
                  filteredNews.slice(0, 50).map((ev) => {
                    const catTone =
                      ev.category === 'transfer'
                        ? 'border-sky-400/35 text-sky-300'
                        : ev.category === 'loan'
                        ? 'border-emerald-400/35 text-emerald-300'
                        : ev.category === 'cup'
                        ? 'border-amber-400/40 text-amber-300'
                        : ev.category === 'manager'
                        ? 'border-violet-400/35 text-violet-300'
                        : ev.category === 'injury'
                        ? 'border-rose-400/35 text-rose-300'
                        : ev.category === 'award'
                        ? 'border-amber-400/35 text-amber-300'
                        : ev.category === 'finance'
                        ? 'border-emerald-400/35 text-emerald-300'
                        : 'border-white/15 text-slate-300';

                    return (
                      <div key={ev.id} className="py-2.5 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono text-[10px] font-semibold text-slate-500 tabular-nums">
                                WK {ev.week}
                              </span>
                              <span className={`border px-1.5 py-0.2 font-mono text-[9px] uppercase ${catTone}`}>
                                {ev.category}
                              </span>
                              {ev.importance === 'major' && (
                                <span className="border border-amber-400/40 bg-amber-400/10 px-1.5 py-0.2 font-mono text-[9px] font-bold uppercase text-amber-300">
                                  MAJOR
                                </span>
                              )}
                            </div>
                            <div className="mt-1 font-medium text-slate-100">{ev.title}</div>
                            <div className="mt-0.5 text-[11px] text-slate-400">{ev.detail}</div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            {ev.match && (
                              <button
                                type="button"
                                onClick={() =>
                                  onInspect({
                                    kind: 'match',
                                    match: ev.match!,
                                    title: ev.title,
                                    subtitle: ev.detail,
                                  })
                                }
                                className="rounded border border-white/10 bg-[#0B0F17] px-2 py-1 font-mono text-[10px] text-amber-300 hover:border-amber-400/50"
                              >
                                Box Score
                              </button>
                            )}
                            {!ev.match && ev.entityType && ev.entityName && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (ev.entityType === 'player') {
                                    onInspect({
                                      kind: 'player',
                                      name: ev.entityName!,
                                      club: ev.secondaryClub,
                                    });
                                  } else if (ev.entityType === 'club') {
                                    onInspect({ kind: 'club', name: ev.entityName! });
                                  } else if (ev.entityType === 'manager') {
                                    onInspect({
                                      kind: 'manager',
                                      name: ev.entityName!,
                                      club: ev.secondaryClub,
                                    });
                                  } else if (ev.entityType === 'nation') {
                                    onInspect({ kind: 'nation', name: ev.entityName! });
                                  }
                                }}
                                className="rounded border border-white/10 bg-[#0B0F17] px-2 py-1 font-mono text-[10px] text-slate-300 hover:border-amber-400/40 hover:text-amber-300"
                              >
                                Inspect
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Matchday Center */}
            <div className="rounded-lg border border-white/10 bg-[#121824] p-4 flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setMatchCenterTab('results')}
                    className={`rounded border px-2.5 py-1 text-xs font-medium transition-colors ${
                      matchCenterTab === 'results'
                        ? 'border-amber-400 bg-amber-400 text-[#0B0F17] font-semibold'
                        : 'border-white/10 bg-[#0B0F17] text-slate-300 hover:text-white'
                    }`}
                  >
                    Week {live.currentWeek} Results ({live.thisWeekMatches?.length || 0})
                  </button>
                  <button
                    type="button"
                    onClick={() => setMatchCenterTab('upcoming')}
                    className={`rounded border px-2.5 py-1 text-xs font-medium transition-colors ${
                      matchCenterTab === 'upcoming'
                        ? 'border-sky-400 bg-sky-400 text-[#0B0F17] font-semibold'
                        : 'border-white/10 bg-[#0B0F17] text-slate-300 hover:text-white'
                    }`}
                  >
                    Upcoming
                    {upcomingFriendlies
                      ? ` · Wk${upcomingFriendlies.week} Friendlies`
                      : upcomingSlate
                      ? ` · MW${upcomingSlate.mw}`
                      : ''}
                  </button>
                </div>

                {matchCenterTab === 'results' && (matchComps.length > 1 || hasFriendliesThisWeek) && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <select
                      value={matchCompFilter}
                      onChange={(e) => {
                        setMatchCompFilter(e.target.value);
                        setShowAllWeekMatches(false);
                      }}
                      aria-label="Filter matches by competition"
                      className="rounded border border-white/10 bg-[#0B0F17] px-2 py-1 text-[11px] text-slate-200 focus:border-amber-400 focus:outline-none"
                    >
                      <option value="ALL">All Competitions ({live.thisWeekMatches.length})</option>
                      {hasKeyFriendliesThisWeek && (
                        <option value="KEY_FRIENDLIES">★ Key Friendlies (Highlights)</option>
                      )}
                      {hasFriendliesThisWeek && (
                        <option value="ALL_FRIENDLIES">Pre-Season Friendlies (All)</option>
                      )}
                      {hasDomesticCupThisWeek && (
                        <option value="DOMESTIC_CUPS">★ Domestic Cup Ties (All)</option>
                      )}
                      {matchComps.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    {live.thisWeekMatches.length > 36 && matchCompFilter === 'ALL' && (
                      <button
                        type="button"
                        onClick={() => setShowAllWeekMatches((v) => !v)}
                        className="rounded border border-white/10 bg-[#0B0F17] px-2 py-0.5 font-mono text-[10px] text-amber-400 hover:border-amber-400/50"
                      >
                        {showAllWeekMatches ? 'Show Curated' : `Show All ${live.thisWeekMatches.length}`}
                      </button>
                    )}
                  </div>
                )}

                {matchCenterTab === 'upcoming' && upcomingSlate && (
                  <div className="flex items-center gap-2">
                    <select
                      value={upcomingLgFilter}
                      onChange={(e) => setUpcomingLgFilter(e.target.value)}
                      aria-label="Filter upcoming fixtures by league"
                      className="rounded border border-white/10 bg-[#0B0F17] px-2 py-1 text-[11px] text-slate-200 focus:border-sky-400 focus:outline-none"
                    >
                      <option value="ALL">All Leagues (Top 24)</option>
                      {upcomingSlate.leagues.map((lg) => (
                        <option key={lg} value={lg}>
                          {lg} · {state.players?.[lg]?.name || lg}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => onNavigate('competitions')}
                      className="text-[11px] font-medium text-sky-400 hover:underline whitespace-nowrap"
                    >
                      Full Schedule →
                    </button>
                  </div>
                )}
              </div>

              <div className="mt-2 max-h-[360px] flex-1 overflow-y-auto divide-y divide-white/5 pr-1">
                {matchCenterTab === 'upcoming' ? (
                  upcomingFriendlies || upcomingSlate ? (
                    <>
                      {upcomingFriendlies && (
                        <>
                          <div className="py-1.5 text-[11px] font-mono text-amber-300 flex flex-wrap items-center justify-between gap-2">
                            <span>
                              Week {upcomingFriendlies.week} Pre-Season Friendlies ({upcomingFriendlies.fixtures.length} ties)
                            </span>
                            <span className="text-[10px] text-slate-400">
                              Sharpness only · Excluded from Golden Boot &amp; Ballon d&apos;Or
                            </span>
                          </div>
                          {upcomingFriendlies.fixtures.slice(0, 20).map((f, idx) => (
                            <div
                              key={`up_fr_${f.home}_${f.away}_${idx}`}
                              className={`flex items-center justify-between gap-2 py-2 text-xs ${
                                f.isKeyFriendly ? 'bg-amber-400/[0.04] px-1.5 rounded' : ''
                              }`}
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                {f.isKeyFriendly ? (
                                  <span className="rounded border border-amber-400/40 bg-amber-400/10 px-1 font-mono text-[9px] font-semibold text-amber-300 shrink-0">
                                    ★ KEY
                                  </span>
                                ) : (
                                  <span className="rounded border border-white/10 px-1 font-mono text-[9px] text-slate-400 shrink-0">
                                    FR
                                  </span>
                                )}
                                {f.isDerby && (
                                  <span className="border border-rose-400/40 px-1 font-mono text-[9px] text-rose-300 shrink-0">
                                    DERBY
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    onInspect({ kind: 'club', name: f.home, league: f.homeLeague })
                                  }
                                  className="font-medium text-slate-200 hover:text-amber-400 hover:underline truncate"
                                >
                                  {f.home}
                                </button>
                                <span className="text-slate-500">vs</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onInspect({ kind: 'club', name: f.away, league: f.awayLeague })
                                  }
                                  className="font-medium text-slate-200 hover:text-amber-400 hover:underline truncate"
                                >
                                  {f.away}
                                </button>
                              </div>
                              <span className="font-mono text-[10px] text-slate-400 shrink-0">
                                {f.friendlyLabel || `${f.homeLeague} vs ${f.awayLeague}`}
                              </span>
                            </div>
                          ))}
                        </>
                      )}
                      {upcomingSlate && (
                        <>
                          <div className="py-1.5 text-[11px] font-mono text-sky-300 flex items-center justify-between">
                            <span>
                              Next Domestic Round: MW {upcomingSlate.mw} ({upcomingSlate.totalItems} matches)
                            </span>
                            {upcomingSlate.calWk && <span>Calendar Week {upcomingSlate.calWk}</span>}
                          </div>
                          {upcomingSlate.items.slice(0, upcomingFriendlies ? 8 : upcomingSlate.items.length).map((item, idx) => (
                            <div
                              key={`up_${item.league}_${item.home}_${item.away}_${idx}`}
                              className="flex items-center justify-between gap-2 py-2 text-xs"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="font-mono text-[10px] text-amber-400 shrink-0">
                                  [{item.league}]
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onInspect({ kind: 'club', name: item.home, league: item.league })
                                  }
                                  className="font-medium text-slate-200 hover:text-amber-400 hover:underline truncate"
                                >
                                  {item.home}
                                </button>
                                <span className="text-slate-500">vs</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onInspect({ kind: 'club', name: item.away, league: item.league })
                                  }
                                  className="font-medium text-slate-200 hover:text-amber-400 hover:underline truncate"
                                >
                                  {item.away}
                                </button>
                              </div>
                              <span className="font-mono text-[10px] text-slate-500 uppercase shrink-0">
                                {item.calWk ? `Wk ${item.calWk}` : `MW${item.mw}`}
                              </span>
                            </div>
                          ))}
                        </>
                      )}
                    </>
                  ) : (
                    <p className="py-10 text-center text-xs text-slate-500">
                      All 30 domestic matchweeks completed for Season {live.season}. Check{' '}
                      <button
                        type="button"
                        onClick={() => onNavigate('competitions')}
                        className="text-amber-400 hover:underline"
                      >
                        Competitions
                      </button>{' '}
                      for knockout &amp; international brackets.
                    </p>
                  )
                ) : filteredMatches.length > 0 ? (
                  <>
                    {hasFriendliesThisWeek && (
                      <div className="py-1.5 text-[10px] text-slate-400 flex items-center justify-between gap-2">
                        <span>
                          Pre-season friendlies build sharpness only — goals &amp; ratings are excluded from Golden Boot and Ballon d&apos;Or.
                        </span>
                        <button
                          type="button"
                          onClick={() => onNavigate('competitions')}
                          className="font-mono text-amber-400 hover:underline shrink-0"
                        >
                          All Friendlies →
                        </button>
                      </div>
                    )}
                    {filteredMatches.map((item, idx) => (
                    <div
                      key={`${item.competition}_${item.match.h}_${item.match.a}_${idx}`}
                      className={`flex items-center justify-between gap-2 py-2 text-xs ${
                        item.match.isKeyFriendly ? 'bg-amber-400/[0.04] px-1.5 rounded' : ''
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 text-[10px] text-slate-500 flex-wrap">
                          <span className="rounded border border-white/10 bg-[#0B0F17] px-1.5 py-0.2 font-mono text-[9px] font-semibold text-amber-300 shrink-0">
                            {formatWeekTag(item.match.week ?? live.currentWeek, { competition: item.competition })}
                          </span>
                          <span className="truncate">{item.competition}</span>
                          {item.match.isKeyFriendly ? (
                            <span className="rounded border border-amber-400/50 bg-amber-400/15 px-1 font-mono text-[9px] font-semibold text-amber-300">
                              ★ KEY FRIENDLY
                            </span>
                          ) : item.match.isFriendly ? (
                            <span className="rounded border border-sky-400/30 bg-sky-400/10 px-1 font-mono text-[9px] text-sky-300">
                              FRIENDLY
                            </span>
                          ) : (item.competition.toLowerCase().includes('cup') || item.competition.includes('·')) ? (
                            <span className="rounded border border-amber-400/40 bg-amber-400/10 px-1 font-mono text-[9px] text-amber-300">
                              CUP
                            </span>
                          ) : null}
                          {item.match.friendlyLabel && (
                            <span className="font-mono text-[9px] text-slate-400">
                              {item.match.friendlyLabel}
                            </span>
                          )}
                          {item.match.isDerby && (
                            <span className="border border-rose-400/40 px-1 font-mono text-[9px] text-rose-300">
                              DERBY
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 truncate">
                          <button
                            type="button"
                            onClick={() =>
                              onInspect({
                                kind: 'club',
                                name: item.match.h,
                                league: item.league,
                              })
                            }
                            className={`truncate hover:text-amber-400 hover:underline ${
                              item.match.hg > item.match.ag ? 'font-semibold text-slate-100' : 'text-slate-300'
                            }`}
                          >
                            {item.match.h}
                          </button>
                          <span className="text-slate-600">vs</span>
                          <button
                            type="button"
                            onClick={() =>
                              onInspect({
                                kind: 'club',
                                name: item.match.a,
                                league: item.league,
                              })
                            }
                            className={`truncate hover:text-amber-400 hover:underline ${
                              item.match.ag > item.match.hg ? 'font-semibold text-slate-100' : 'text-slate-300'
                            }`}
                          >
                            {item.match.a}
                          </button>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onInspect({
                            kind: 'match',
                            match: item.match,
                            title: item.competition,
                            subtitle: item.match.motm ? `MOTM: ${item.match.motm}` : undefined,
                          })
                        }
                        className="shrink-0 rounded border border-white/10 bg-[#0B0F17] px-2.5 py-1 font-mono text-xs font-bold text-amber-300 tabular-nums hover:border-amber-400/50"
                      >
                        {item.match.sc}
                        {item.match.pens ? ` (${item.match.pens.H}-${item.match.pens.A}p)` : item.match.et ? ' AET' : ''}
                      </button>
                    </div>
                    ))}
                  </>
                ) : upcomingFriendlies ? (
                  <>
                    <div className="py-1.5 text-[11px] font-mono text-amber-300 flex items-center justify-between gap-2">
                      <span>No matches this week · Next up Week {upcomingFriendlies.week} Friendlies</span>
                      <span className="text-[10px] text-slate-400">Sharpness only</span>
                    </div>
                    {upcomingFriendlies.fixtures.slice(0, 14).map((f, idx) => (
                      <div
                        key={`idle_fr_${f.home}_${f.away}_${idx}`}
                        className={`flex items-center justify-between gap-2 py-2 text-xs ${
                          f.isKeyFriendly ? 'bg-amber-400/[0.04] px-1.5 rounded' : ''
                        }`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          {f.isKeyFriendly ? (
                            <span className="rounded border border-amber-400/40 bg-amber-400/10 px-1 font-mono text-[9px] font-semibold text-amber-300 shrink-0">
                              ★ KEY
                            </span>
                          ) : (
                            <span className="rounded border border-white/10 px-1 font-mono text-[9px] text-slate-400 shrink-0">
                              FR
                            </span>
                          )}
                          {f.isDerby && (
                            <span className="border border-rose-400/40 px-1 font-mono text-[9px] text-rose-300 shrink-0">
                              DERBY
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              onInspect({ kind: 'club', name: f.home, league: f.homeLeague })
                            }
                            className="font-medium text-slate-200 hover:text-amber-400 hover:underline truncate"
                          >
                            {f.home}
                          </button>
                          <span className="text-slate-500">vs</span>
                          <button
                            type="button"
                            onClick={() =>
                              onInspect({ kind: 'club', name: f.away, league: f.awayLeague })
                            }
                            className="font-medium text-slate-200 hover:text-amber-400 hover:underline truncate"
                          >
                            {f.away}
                          </button>
                        </div>
                        <span className="font-mono text-[10px] text-slate-400 shrink-0">
                          {f.friendlyLabel || 'Pre-Season'}
                        </span>
                      </div>
                    ))}
                  </>
                ) : upcomingSlate ? (
                  <>
                    <div className="py-1.5 text-[11px] font-mono text-sky-300 flex items-center justify-between">
                      <span>No matches this week · Next up MW {upcomingSlate.mw}</span>
                      {upcomingSlate.calWk && <span>Week {upcomingSlate.calWk}</span>}
                    </div>
                    {upcomingSlate.items.slice(0, 12).map((item, idx) => (
                      <div
                        key={`idle_${item.league}_${item.home}_${item.away}_${idx}`}
                        className="flex items-center justify-between gap-2 py-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono text-[10px] text-amber-400 shrink-0">
                            [{item.league}]
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onInspect({ kind: 'club', name: item.home, league: item.league })
                            }
                            className="font-medium text-slate-200 hover:text-amber-400 hover:underline truncate"
                          >
                            {item.home}
                          </button>
                          <span className="text-slate-500">vs</span>
                          <button
                            type="button"
                            onClick={() =>
                              onInspect({ kind: 'club', name: item.away, league: item.league })
                            }
                            className="font-medium text-slate-200 hover:text-amber-400 hover:underline truncate"
                          >
                            {item.away}
                          </button>
                        </div>
                        <span className="font-mono text-[10px] text-slate-500 uppercase">Scheduled</span>
                      </div>
                    ))}
                  </>
                ) : (
                  <p className="py-10 text-center text-xs text-slate-500">
                    No fixtures played this week ({live.phaseLabel}). Check upcoming milestones above.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* 2-Column Live Ballon d'Or Race & Club Pressure Watch */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Live Ballon d'Or Suspense Race */}
            <div className="rounded-lg border border-white/10 bg-[#121824] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                <div>
                  <h2 className="inline-flex items-center gap-2 font-display text-sm font-semibold text-slate-100">
                    <Trophy className="h-4 w-4 text-amber-400" />
                    Live Ballon d&apos;Or Suspense Race
                  </h2>
                  <div className="mt-0.5 text-[11px] text-slate-400">
                    {live.awardsCeremonyCompleted
                      ? 'Official 500-Coach Ballot Confirmed (Week 49 Ceremony)'
                      : 'Unified 500-coach prestige projection (friendlies excluded) · Locks Week 49'}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  {[10, 25].map((lim) => (
                    <button
                      key={lim}
                      type="button"
                      onClick={() => setRaceLimit(lim as 10 | 25)}
                      className={`rounded border px-2 py-0.5 font-mono text-[11px] ${
                        raceLimit === lim
                          ? 'border-amber-400 bg-amber-400 text-[#0B0F17] font-semibold'
                          : 'border-white/10 bg-[#0B0F17] text-slate-400 hover:text-white'
                      }`}
                    >
                      Top {lim}
                    </button>
                  ))}
                </div>
              </div>

              {live.liveBallonDorRace?.length ? (
                <div className="mt-2 max-h-[340px] overflow-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/10 text-[11px] text-slate-400">
                        <th className="py-1.5 pr-2 font-medium">#</th>
                        <th className="py-1.5 px-1.5 font-medium">Δ</th>
                        <th className="py-1.5 px-2 font-medium">Player</th>
                        <th className="py-1.5 px-2 font-medium text-right">G / A</th>
                        <th className="py-1.5 px-2 font-medium text-right">Avg</th>
                        <th className="py-1.5 pl-2 font-medium text-right">Index</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {live.liveBallonDorRace.slice(0, raceLimit).map((c) => {
                        const d = c.delta ?? 0;
                        return (
                          <tr
                            key={c.id}
                            onClick={() =>
                              onInspect({ kind: 'player', name: c.name, club: c.club, league: c.league })
                            }
                            className="cursor-pointer hover:bg-white/[0.04]"
                          >
                            <td className="py-2 pr-2 font-mono font-bold text-amber-400 tabular-nums">
                              {c.rank}
                            </td>
                            <td className="py-2 px-1.5 font-mono text-[11px] tabular-nums">
                              {d > 0 ? (
                                <span className="inline-flex items-center gap-0.5 text-emerald-400">
                                  <TrendingUp className="h-3 w-3" />
                                  {d}
                                </span>
                              ) : d < 0 ? (
                                <span className="inline-flex items-center gap-0.5 text-rose-400">
                                  <TrendingDown className="h-3 w-3" />
                                  {Math.abs(d)}
                                </span>
                              ) : (
                                <span className="text-slate-600">—</span>
                              )}
                            </td>
                            <td className="py-2 px-2">
                              <div className="font-medium text-slate-100">{c.name}</div>
                              <div className="text-[10px] text-slate-400">
                                {c.club} · {c.position} · {c.overall} OVR
                              </div>
                            </td>
                            <td className="py-2 px-2 text-right font-mono text-slate-200 tabular-nums">
                              {c.goals}/{c.assists}
                            </td>
                            <td className="py-2 px-2 text-right font-mono text-emerald-300 tabular-nums">
                              {c.avg_rating.toFixed(2)}
                            </td>
                            <td className="py-2 pl-2 text-right font-mono font-semibold text-amber-300 tabular-nums">
                              {c.score.toFixed(1)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="py-10 text-center text-xs text-slate-500">
                  Race standings populate once clubs kick off domestic league matchweeks.
                </p>
              )}
            </div>

            {/* Club Pressure & Surprise Watch */}
            <div className="rounded-lg border border-white/10 bg-[#121824] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                <div>
                  <h2 className="inline-flex items-center gap-2 font-display text-sm font-semibold text-slate-100">
                    <Flame className="h-4 w-4 text-rose-400" />
                    Club Pressure &amp; Surprise Watch
                  </h2>
                  <div className="mt-0.5 text-[11px] text-slate-400">
                    Actual vs pre-season expectations · Mid-season hot-seat pressure
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setPressureTab('under')}
                    className={`rounded border px-2 py-0.5 text-[11px] font-medium ${
                      pressureTab === 'under'
                        ? 'border-rose-400/60 bg-rose-500/20 text-rose-200 font-semibold'
                        : 'border-white/10 bg-[#0B0F17] text-slate-400 hover:text-white'
                    }`}
                  >
                    Underperforming ({underList.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPressureTab('over')}
                    className={`rounded border px-2 py-0.5 text-[11px] font-medium ${
                      pressureTab === 'over'
                        ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200 font-semibold'
                        : 'border-white/10 bg-[#0B0F17] text-slate-400 hover:text-white'
                    }`}
                  >
                    Overachievers ({overList.length})
                  </button>
                </div>
              </div>

              {(pressureTab === 'under' ? underList : overList).length > 0 ? (
                <div className="mt-2 max-h-[340px] overflow-auto divide-y divide-white/5 pr-1">
                  {(pressureTab === 'under' ? underList : overList).slice(0, 18).map((u) => {
                    const statusCls =
                      u.status === 'CRISIS'
                        ? 'border-rose-500/50 bg-rose-500/15 text-rose-300'
                        : u.status === 'UNDERPERFORMING'
                        ? 'border-amber-400/45 bg-amber-400/10 text-amber-300'
                        : 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300';
                    const confCls =
                      u.managerConfidence >= 65
                        ? 'text-emerald-400'
                        : u.managerConfidence >= 42
                        ? 'text-amber-300'
                        : 'text-rose-400';

                    return (
                      <div key={`${u.league}_${u.club}`} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onInspect({ kind: 'club', name: u.club, league: u.league })}
                              className="font-semibold text-slate-100 hover:text-amber-400 hover:underline truncate"
                            >
                              {u.club}
                            </button>
                            <span className="font-mono text-[10px] text-slate-500">{u.league}</span>
                            <span className={`border px-1.5 py-0.2 font-mono text-[9px] font-bold uppercase ${statusCls}`}>
                              {u.status}
                            </span>
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-400">
                            Mgr: <span className="text-slate-300">{u.managerName}</span> · Board{' '}
                            <span className={`font-mono font-semibold tabular-nums ${confCls}`}>
                              {u.managerConfidence}/100
                            </span>{' '}
                            · Morale <span className="font-mono tabular-nums">{u.morale}</span>
                          </div>
                        </div>
                        <div className="shrink-0 text-right font-mono tabular-nums">
                          <div className="text-xs font-bold text-slate-100">
                            #{u.actualPos}{' '}
                            <span className="text-[10px] font-normal text-slate-400">
                              (exp #{u.expectedPos})
                            </span>
                          </div>
                          <div
                            className={`text-[10px] font-semibold ${
                              u.delta >= 0 ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {u.delta >= 0 ? `+${u.delta}` : u.delta} places · {u.points} pts
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="py-10 text-center text-xs text-slate-500">
                  {live.league_mw_played < 4
                    ? 'Pressure watch unlocks after Matchweek 4.'
                    : 'No clubs currently flagged in this tier.'}
                </p>
              )}
            </div>
          </div>
        </section>
      )}

      {/* You Might Want to Track — Storyline & Scouting Radar */}
      {trackItems.length > 0 && (
        <section id="ov-radar" className="scroll-mt-28 rounded-lg border border-white/10 bg-[#121824] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
            <div>
              <h2 className="inline-flex items-center gap-2 font-display text-base font-semibold text-slate-100">
                <Compass className="h-4 w-4 text-amber-400" />
                <span>You Might Want to Track</span>
              </h2>
              <p className="text-xs text-slate-400">
                Standout wonderkids, breakout loanees, tight title/relegation races, cup giant-killings &amp; record chases
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  ['ALL', 'All'],
                  ['wonderkid', 'Wonderkids'],
                  ['loanee', 'Loanees'],
                  ['title_race', 'Title Races'],
                  ['relegation', 'Relegation'],
                  ['giant_killing', 'Upsets'],
                  ['record_chase', 'Records'],
                  ['contract', 'Expiring'],
                  ['manager', 'Managers'],
                ] as const
              )
                .filter(([cat]) => cat === 'ALL' || trackItems.some((it) => it.category === cat))
                .map(([cat, lbl]) => {
                  const count =
                    cat === 'ALL' ? trackItems.length : trackItems.filter((it) => it.category === cat).length;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setRadarFilter(cat)}
                      className={`rounded border px-2 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                        radarFilter === cat
                          ? 'border-amber-400 bg-amber-400 text-[#0B0F17] font-semibold'
                          : 'border-white/10 bg-[#0B0F17] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {lbl} ({count})
                    </button>
                  );
                })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
            {filteredTrackItems.slice(0, 8).map((item) => {
              const accentCls =
                item.accent === 'amber'
                  ? 'border-amber-400/35 bg-amber-400/10 text-amber-300'
                  : item.accent === 'emerald'
                  ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-300'
                  : item.accent === 'sky'
                  ? 'border-sky-400/35 bg-sky-500/10 text-sky-300'
                  : item.accent === 'rose'
                  ? 'border-rose-400/35 bg-rose-500/10 text-rose-300'
                  : 'border-violet-400/35 bg-violet-500/10 text-violet-300';
              const isShortlisted = Boolean(item.shortlistId && shortlist.includes(item.shortlistId));
              const isBookmarked = Boolean(
                item.bookmarkItem &&
                  bookmarks.some((b) => b.type === item.bookmarkItem!.type && b.id === item.bookmarkItem!.id)
              );
              return (
                <div
                  key={item.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onInspect(item.inspectTarget)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onInspect(item.inspectTarget);
                    }
                  }}
                  className="group flex cursor-pointer flex-col justify-between rounded-md border border-white/10 bg-[#0B0F17]/75 p-3.5 text-left transition-colors hover:border-amber-400/40"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${accentCls}`}>
                        {item.badge}
                      </span>
                      <div className="flex items-center gap-1">
                        {item.shortlistId && onToggleShortlist && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleShortlist(item.shortlistId!);
                            }}
                            title={isShortlisted ? 'Remove from shortlist' : 'Add to shortlist'}
                            className={`rounded border p-1 transition-colors ${
                              isShortlisted
                                ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300'
                                : 'border-white/10 text-slate-500 hover:text-slate-200'
                            }`}
                          >
                            <Pin className="h-3 w-3" />
                          </button>
                        )}
                        {item.bookmarkItem && onToggleBookmark && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleBookmark(item.bookmarkItem!);
                            }}
                            title={isBookmarked ? 'Remove bookmark' : 'Bookmark'}
                            className={`rounded border p-1 transition-colors ${
                              isBookmarked
                                ? 'border-amber-400/45 bg-amber-400/15 text-amber-300'
                                : 'border-white/10 text-slate-500 hover:text-slate-200'
                            }`}
                          >
                            <Star className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="mt-2 font-display text-sm font-bold text-slate-100 group-hover:text-amber-300 truncate">
                      {item.title}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">{item.subtitle}</div>
                    <div className="mt-1.5 font-mono text-xs font-semibold text-amber-300 tabular-nums">
                      {item.metric}
                    </div>
                  </div>
                  <div className="mt-2 border-t border-white/5 pt-2 text-[11px] text-slate-400 line-clamp-2">
                    {item.reason}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 4-Column KPI Strip */}
      <div id="ov-kpis" className="scroll-mt-28 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-white/10 bg-[#121824] p-5">
          <div className="text-xs text-slate-400">Active / Retired Pool</div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-100 tabular-nums">
            {digest.activeCount.toLocaleString()}
          </div>
          <div className="mt-1.5 text-xs text-slate-400 tabular-nums">
            {digest.retiredThisYear.length} retired this year · {digest.retiredTotalCount} total archived
          </div>
        </div>

        <div className="rounded-lg border border-white/10 bg-[#121824] p-5">
          <div className="text-xs text-slate-400">Transfers, Loans &amp; Youth</div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-100 tabular-nums">
            {digest.thisSeasonTransfers.length}{' '}
            <span className="text-sm font-normal text-slate-400">moves</span>
            {((digest.thisSeasonLoans?.length || live?.seasonLoans?.length || 0) > 0) && (
              <span className="ml-2 text-xs font-normal text-emerald-300">
                · {(digest.thisSeasonLoans?.length || live?.seasonLoans?.length || 0)} loans
              </span>
            )}
          </div>
          <div className="mt-1.5 text-xs text-slate-400 tabular-nums truncate">
            {digest.richestMove
              ? `Top: ${digest.richestMove.player_name} (${
                  digest.richestMove.is_free_agent || digest.richestMove.fee_paid === 0
                    ? 'Free'
                    : digest.richestMove.fee_paid != null
                    ? `$${digest.richestMove.fee_paid.toFixed(1)}M`
                    : formatMarketValue(digest.richestMove.market_value_at_transfer)
                }) · `
              : ''}
            {digest.totalNewgens} newgens · {digest.significantInjuries.length} injuries
          </div>
        </div>

        <div className="rounded-lg border border-white/10 bg-[#121824] p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>{isCeremonyComplete ? "Ballon d'Or Winner" : "Ballon d'Or (Prior / Live)"}</span>
            <StudioIcon name="trophy" size="xs" alt="Ballon d'Or Trophy" />
          </div>
          {bdorWinner ? (
            <>
              <button
                type="button"
                onClick={() =>
                  onInspect({
                    kind: 'player',
                    name: bdorWinner.name,
                    club: bdorWinner.club,
                    league: bdorWinner.league,
                  })
                }
                className="mt-2 block truncate text-left font-display text-lg font-bold text-amber-400 hover:underline"
              >
                {bdorWinner.name}
              </button>
              <div className="mt-1 text-xs text-slate-400 tabular-nums">
                {bdorWinner.club} · {bdorWinner.votes} pts ({bdorWinner.vote_pct}%)
              </div>
            </>
          ) : latestHistory?.ballon_dor ? (
            <>
              <button
                type="button"
                onClick={() => onInspect({ kind: 'player', name: latestHistory.ballon_dor! })}
                className="mt-2 block truncate text-left font-display text-lg font-bold text-amber-400 hover:underline"
              >
                {latestHistory.ballon_dor}
              </button>
              <div className="mt-1 text-xs text-slate-400">From season history</div>
            </>
          ) : (
            <>
              <div className="mt-2 font-display text-lg font-semibold text-slate-500">Pending Season</div>
              <div className="mt-1 text-xs text-slate-500">500-coach ballot runs post-season</div>
            </>
          )}
        </div>

        <div className="rounded-lg border border-white/10 bg-[#121824] p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <button
              type="button"
              onClick={() => onInspect({ kind: 'competition', compType: 'champions_cup' })}
              className="hover:text-amber-300 hover:underline text-left"
            >
              Champions Cup &amp; Records →
            </button>
            <CompetitionLogo competition="champions_cup" size="xs" />
          </div>
          {championsWinner ? (
            <>
              <button
                type="button"
                onClick={() => onInspect({ kind: 'club', name: championsWinner })}
                className="mt-2 block truncate text-left font-display text-lg font-bold text-sky-400 hover:underline"
              >
                {championsWinner}
              </button>
              <div className="mt-1 text-xs text-slate-400 tabular-nums">
                {championsFinal ? (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        onInspect({
                          kind: 'match',
                          match: toKnockoutMatch(championsFinal),
                          title: 'Champions Cup · Final',
                          subtitle: championsFinal.motm ? `MOTM: ${championsFinal.motm}` : undefined,
                        })
                      }
                      className="text-sky-300 hover:text-amber-400 hover:underline font-medium"
                    >
                      Final {championsFinal.score}
                    </button>{' '}
                    vs {championsRunner}
                  </>
                ) : (
                  'Continental champion'
                )}{' '}
                · {digest.newRecords.length} new records
              </div>
              {secondChampionsWinner && (
                <div className="mt-1.5 text-[11px] text-teal-300 truncate">
                  2nd ChCup:{' '}
                  <button
                    type="button"
                    onClick={() => onInspect({ kind: 'club', name: secondChampionsWinner })}
                    className="font-semibold hover:underline"
                  >
                    {secondChampionsWinner}
                  </button>
                  {secondChampionsFinal ? ` (${secondChampionsFinal.score})` : ''}
                </div>
              )}
            </>
          ) : latestHistory?.champions_cup_champion ? (
            <>
              <button
                type="button"
                onClick={() => onInspect({ kind: 'club', name: latestHistory.champions_cup_champion! })}
                className="mt-2 block truncate text-left font-display text-lg font-bold text-sky-400 hover:underline"
              >
                {latestHistory.champions_cup_champion}
              </button>
              <div className="mt-1 text-xs text-slate-400">Continental champion</div>
              {latestHistory.second_champions_cup_champion && (
                <div className="mt-1 text-[11px] text-teal-300 truncate">
                  2nd ChCup: {latestHistory.second_champions_cup_champion}
                </div>
              )}
            </>
          ) : (
            <>
              <div className="mt-2 font-display text-lg font-semibold text-slate-500">Pending Season</div>
              <div className="mt-1 text-xs text-slate-500">Top 2 per league qualify</div>
            </>
          )}
        </div>
      </div>

      {/* Continental & Global Honors + League Champions */}
      <div id="ov-champions" className="scroll-mt-28 grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* League Champions (2 cols) */}
        <section className="lg:col-span-2 rounded-lg border border-white/10 bg-[#121824] p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-100">
                {isLeagueComplete ? 'Domestic League Champions' : 'Domestic League Leaders (Live)'}
              </h2>
              <p className="text-xs text-slate-400">
                {leagueTierView === 2
                  ? 'Top 3 promote to Tier 1 · Top 2 qualify for Second Champions Cup'
                  : 'Top 2 clubs from each Tier 1 league qualify for Champions Cup · Bottom 3 relegate'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {leagueTierStats.hasTier2 && (
                <div className="flex items-center gap-1 rounded-md border border-white/10 bg-[#0B0F17] p-0.5 text-xs">
                  {(
                    [
                      [1, `Tier 1 (${leagueTierStats.t1})`],
                      [2, `Tier 2 (${leagueTierStats.t2})`],
                      ['all', `All (${leagueTierStats.total})`],
                    ] as const
                  ).map(([val, lbl]) => (
                    <button
                      key={String(val)}
                      type="button"
                      onClick={() => setLeagueTierView(val)}
                      className={`rounded px-2.5 py-1 font-medium whitespace-nowrap transition-colors ${
                        leagueTierView === val
                          ? 'bg-amber-400 text-[#0B0F17] font-semibold'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              )}
              <button
                type="button"
                onClick={() => onNavigate('competitions')}
                className="text-xs font-medium text-amber-400 hover:underline whitespace-nowrap"
              >
                Open Standings &amp; Fixtures →
              </button>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {Object.entries(digest.standings)
              .filter(([lgCode, data]) => {
                if (!leagueTierStats.hasTier2 || leagueTierView === 'all') return true;
                const tier = data.tier ?? getLeagueTier(lgCode, state.players?.[lgCode]);
                return tier === leagueTierView;
              })
              .map(([lgCode, data]) => {
                const tier = data.tier ?? getLeagueTier(lgCode, state.players?.[lgCode]);
                const champ = data.table[0];
                const runner = data.table[1];
                const third = data.table[2];
                const pred = champ ? digest.preSeasonPredictions[lgCode]?.[champ.club] : undefined;
                return (
                  <div
                    key={lgCode}
                    className="rounded-md border border-white/10 bg-[#0B0F17]/70 p-4"
                  >
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <div className="flex items-center gap-2 min-w-0">
                        <LeagueLogo code={lgCode} size="sm" />
                        <button
                          type="button"
                          onClick={() => onInspect({ kind: 'league', code: lgCode })}
                          className={`truncate font-mono font-semibold hover:underline ${
                            tier === 2 ? 'text-teal-400' : 'text-sky-400'
                          }`}
                        >
                          {lgCode} · {data.name}
                          {leagueTierStats.hasTier2 ? ` (T${tier})` : ''}
                        </button>
                      </div>
                      {getLeagueNationName(lgCode) ? (
                        <button
                          type="button"
                          onClick={() =>
                            onInspect({ kind: 'nation', name: getLeagueNationName(lgCode)! })
                          }
                          className="inline-flex items-center gap-1.5 hover:text-amber-400"
                        >
                          <NationFlag nation={getLeagueNationName(lgCode)!} size="xs" />
                          <span>{getLeagueNationName(lgCode)}</span>
                        </button>
                      ) : (
                        <span>{data.name}</span>
                      )}
                    </div>
                    {champ && champ.P > 0 ? (
                      <>
                        <div className="mt-2 flex items-baseline justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onInspect({ kind: 'club', name: champ.club, league: lgCode })}
                            className="truncate text-left font-display text-base font-bold text-amber-400 hover:underline"
                          >
                            {champ.club}
                          </button>
                          <span className="font-mono text-sm font-semibold text-slate-100 tabular-nums shrink-0">
                            {champ.Pts} pts
                          </span>
                        </div>
                        <div className="mt-1.5 flex items-center justify-between text-xs text-slate-400 tabular-nums">
                          <span className="truncate">
                            2nd:{' '}
                            <button
                              type="button"
                              onClick={() => runner && onInspect({ kind: 'club', name: runner.club, league: lgCode })}
                              className="text-slate-300 hover:text-white hover:underline"
                            >
                              {runner?.club || '—'}
                            </button>{' '}
                            ({runner?.Pts ?? 0})
                            {tier === 2 && third && (
                              <>
                                {' '}· 3rd ↑:{' '}
                                <button
                                  type="button"
                                  onClick={() => onInspect({ kind: 'club', name: third.club, league: lgCode })}
                                  className="text-emerald-400 hover:underline"
                                >
                                  {third.club}
                                </button>
                              </>
                            )}
                          </span>
                          <span className="shrink-0 ml-2">
                            GD {champ.GF - champ.GA >= 0 ? `+${champ.GF - champ.GA}` : champ.GF - champ.GA}
                            {pred ? ` · Pred #${pred}` : ''}
                          </span>
                        </div>
                      </>
                    ) : (
                      <div className="mt-2 text-xs text-slate-500">
                        {data.table.length || 16} clubs · Pre-season favorite:{' '}
                        <button
                          type="button"
                          onClick={() => champ && onInspect({ kind: 'club', name: champ.club, league: lgCode })}
                          className="text-slate-300 hover:underline"
                        >
                          {champ?.club || '—'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
          </div>

          {(() => {
            const promoRel = digest.promotionsRelegations || latestHistory?.promotions_relegations;
            const entries = promoRel ? Object.values(promoRel) : [];
            if (entries.length === 0) return null;
            return (
              <div className="mt-5 border-t border-white/10 pt-4">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h3 className="font-display text-sm font-semibold text-slate-100">
                    Season {digest.year} Promotion &amp; Relegation Movers
                  </h3>
                  <span className="text-[11px] text-slate-400">Top 3 promoted ↑ · Bottom 3 relegated ↓</span>
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 text-xs">
                  {entries.map((pr) => (
                    <div key={pr.tier1} className="rounded border border-white/10 bg-[#0B0F17]/70 p-3 space-y-1.5">
                      <div className="font-mono text-[11px] font-semibold text-slate-300 flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5">
                          <span>{pr.tier1}</span>
                          <StudioIcon name="exchange" size="xs" alt="Promotion and Relegation" />
                          <span>{pr.tier2}</span>
                        </span>
                        {getLeagueNationName(pr.tier1) && (
                          <NationFlag nation={getLeagueNationName(pr.tier1)!} size="xs" />
                        )}
                      </div>
                      <div className="text-[11px] text-emerald-400 truncate">
                        <span className="font-mono font-bold mr-1">↑</span>
                        {pr.promoted.map((c, idx) => (
                          <span key={c.club}>
                            {idx > 0 ? ', ' : ''}
                            <button
                              type="button"
                              onClick={() => onInspect({ kind: 'club', name: c.club })}
                              className="hover:underline"
                            >
                              {c.club}
                            </button>
                          </span>
                        ))}
                      </div>
                      <div className="text-[11px] text-red-400 truncate">
                        <span className="font-mono font-bold mr-1">↓</span>
                        {pr.relegated.map((c, idx) => (
                          <span key={c.club}>
                            {idx > 0 ? ', ' : ''}
                            <button
                              type="button"
                              onClick={() => onInspect({ kind: 'club', name: c.club })}
                              className="hover:underline"
                            >
                              {c.club}
                            </button>
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}
        </section>

        {/* Global Honors */}
        <section className="rounded-lg border border-white/10 bg-[#121824] p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-semibold text-slate-100">Season Honors</h2>
            <button
              type="button"
              onClick={() => onNavigate('awards')}
              className="text-xs font-medium text-amber-400 hover:underline whitespace-nowrap"
            >
              All Awards →
            </button>
          </div>

          <div className="mt-4 divide-y divide-white/10">
            <div className="py-3">
              <div className="text-xs text-slate-400">
                {isLeagueComplete ? 'World Golden Boot' : 'Golden Boot Leader (Live)'}
              </div>
              {digest.globalBoot && digest.globalBoot.goals > 0 ? (
                <div className="mt-1 flex items-baseline justify-between gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onInspect({
                        kind: 'player',
                        name: digest.globalBoot!.name,
                        club: digest.globalBoot!.club,
                        league: digest.globalBoot!.league,
                      })
                    }
                    className="truncate text-sm font-semibold text-slate-100 hover:text-amber-400"
                  >
                    {digest.globalBoot.name}
                  </button>
                  <span className="font-mono text-xs font-semibold text-amber-400 tabular-nums shrink-0">
                    {digest.globalBoot.goals}G · {digest.globalBoot.assists}A
                  </span>
                </div>
              ) : (
                <div className="mt-1 text-xs text-slate-500">No matches simulated yet</div>
              )}
              {digest.globalBoot && digest.globalBoot.goals > 0 && (
                <div className="text-xs text-slate-400">
                  {digest.globalBoot.club} · {digest.globalBoot.league}
                </div>
              )}
            </div>

            <div className="py-3">
              <div className="text-xs text-slate-400">
                {isLeagueComplete ? 'Manager of the Season' : 'Form Manager (Live)'}
              </div>
              {digest.managerOfSeason ? (
                <>
                  <div className="mt-1 flex items-baseline justify-between gap-2">
                    <span className="truncate text-sm font-semibold text-slate-100">
                      {digest.managerOfSeason.manager}
                    </span>
                    <span className="font-mono text-xs font-semibold text-emerald-400 tabular-nums shrink-0">
                      {digest.managerOfSeason.delta >= 0
                        ? `+${digest.managerOfSeason.delta}`
                        : digest.managerOfSeason.delta}{' '}
                      places
                    </span>
                  </div>
                  <div className="text-xs text-slate-400 tabular-nums">
                    <button
                      type="button"
                      onClick={() =>
                        onInspect({
                          kind: 'club',
                          name: digest.managerOfSeason!.club,
                          league: digest.managerOfSeason!.league,
                        })
                      }
                      className="hover:text-white hover:underline"
                    >
                      {digest.managerOfSeason.club}
                    </button>{' '}
                    ({digest.managerOfSeason.league}) · Pred {digest.managerOfSeason.predicted}
                    {posSuffix(digest.managerOfSeason.predicted)} → {digest.managerOfSeason.actual}
                    {posSuffix(digest.managerOfSeason.actual)}
                  </div>
                </>
              ) : (
                <div className="mt-1 text-xs text-slate-500">Pending league table</div>
              )}
            </div>

            <div className="py-3">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <button
                  type="button"
                  onClick={() => onInspect({ kind: 'competition', compType: 'cwc' })}
                  className="hover:text-emerald-300 hover:underline text-left"
                >
                  Club World Cup ({digest.isCupYear ? 'Active' : 'Next in ' + (digest.year + (4 - (digest.year % 4)))}) →
                </button>
                <CompetitionLogo competition="club_world_cup" size="xs" />
              </div>
              {cwcWinner ? (
                <div className="mt-1 flex items-baseline justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onInspect({ kind: 'club', name: cwcWinner })}
                    className="truncate text-sm font-semibold text-emerald-400 hover:underline"
                  >
                    {cwcWinner}
                  </button>
                  {cwcFinal ? (
                    <button
                      type="button"
                      onClick={() =>
                        onInspect({
                          kind: 'match',
                          match: toKnockoutMatch(cwcFinal),
                          title: 'Club World Cup · FINAL',
                          subtitle: cwcFinal.motm ? `MOTM: ${cwcFinal.motm}` : undefined,
                        })
                      }
                      className="font-mono text-xs text-amber-400 hover:underline tabular-nums"
                    >
                      Final {cwcFinal.score}
                    </button>
                  ) : (
                    <span className="text-xs text-slate-400">{cwcTeamCount}-Club Champion</span>
                  )}
                </div>
              ) : (
                <div className="mt-1 text-xs text-slate-500">
                  {digest.isCupYear ? 'Simulate season to crown CWC winner' : 'Held every 4 years (year % 4 == 0)'}
                </div>
              )}
            </div>

            {(secondChampionsWinner || latestHistory?.second_champions_cup_champion) && (
              <div className="py-3">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <button
                    type="button"
                    onClick={() => onInspect({ kind: 'competition', compType: 'second_champions_cup' })}
                    className="hover:text-teal-300 hover:underline text-left"
                  >
                    Second Champions Cup →
                  </button>
                  <CompetitionLogo competition="second_champions_cup" size="xs" />
                </div>
                <div className="mt-1 flex items-baseline justify-between gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onInspect({
                        kind: 'club',
                        name: secondChampionsWinner || latestHistory!.second_champions_cup_champion!,
                      })
                    }
                    className="truncate text-sm font-semibold text-teal-400 hover:underline"
                  >
                    {secondChampionsWinner || latestHistory?.second_champions_cup_champion}
                  </button>
                  {secondChampionsFinal ? (
                    <button
                      type="button"
                      onClick={() =>
                        onInspect({
                          kind: 'match',
                          match: toKnockoutMatch(secondChampionsFinal),
                          title: 'Second Champions Cup · Final',
                          subtitle: secondChampionsFinal.motm ? `MOTM: ${secondChampionsFinal.motm}` : undefined,
                        })
                      }
                      className="font-mono text-xs text-amber-400 hover:underline tabular-nums"
                    >
                      Final {secondChampionsFinal.score}
                    </button>
                  ) : (
                    <span className="text-xs text-slate-400">Tier 2 Champion</span>
                  )}
                </div>
                {secondChampionsRunner && (
                  <div className="text-xs text-slate-500">vs {secondChampionsRunner}</div>
                )}
              </div>
            )}

            <div className="pt-3">
              <div className="text-xs text-slate-400">Top Scorer Leader</div>
              {digest.topScorers[0] ? (
                <div className="mt-1 flex items-baseline justify-between gap-2 text-xs text-slate-300 tabular-nums">
                  <span>
                    {digest.topScorers[0].name} ({digest.topScorers[0].club})
                  </span>
                  <span className="font-mono text-slate-200">
                    {digest.topScorers[0].goals}G / {digest.topScorers[0].xg} xG
                  </span>
                </div>
              ) : (
                <div className="mt-1 text-xs text-slate-500">—</div>
              )}
            </div>

            {(() => {
              const pk = digest.puskas || live?.puskasWinner;
              if (!pk) return null;
              return (
                <div className="pt-3">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>FIFA Puskás Award</span>
                    <button
                      type="button"
                      onClick={() => onNavigate('awards')}
                      className="text-[11px] text-amber-400 hover:underline"
                    >
                      Top 5 →
                    </button>
                  </div>
                  <div className="mt-1 flex items-baseline justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() =>
                        onInspect({
                          kind: 'player',
                          name: pk.playerName,
                          club: pk.club,
                          league: pk.league,
                          id: pk.playerId,
                        })
                      }
                      className="truncate font-semibold text-amber-300 hover:underline text-left"
                    >
                      {pk.playerName} ({pk.club})
                    </button>
                    <span className="font-mono text-[11px] text-sky-300 shrink-0">
                      {pk.goalType} · {pk.puskasScore.toFixed(1)}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-400 truncate">
                    vs {pk.opponent} ({pk.minute}&apos;{pk.week ? ` · Wk ${pk.week}` : ''})
                  </div>
                </div>
              );
            })()}

            {(() => {
              const cupsFromAwards = digest.domesticCupAwards && Object.keys(digest.domesticCupAwards).length > 0 ? digest.domesticCupAwards : null;
              const cupsFromDb = matchesDb?.domestic_cups && Object.keys(matchesDb.domestic_cups).length > 0 ? matchesDb.domestic_cups : null;
              const cupsFromLive = live?.live_domestic_cups && Object.keys(live.live_domestic_cups).length > 0 ? live.live_domestic_cups : null;
              const activeCups = cupsFromAwards || cupsFromDb || cupsFromLive;
              if (!activeCups || Object.keys(activeCups).length === 0) return null;

              return (
                <div className="pt-3">
                  <div className="flex items-center justify-between text-xs text-slate-400 mb-1.5">
                    <span>National Domestic Cups</span>
                    <button
                      type="button"
                      onClick={() => onNavigate('competitions')}
                      className="text-[11px] text-amber-400 hover:underline"
                    >
                      Brackets →
                    </button>
                  </div>
                  <div className="space-y-1 text-xs">
                    {Object.entries(activeCups).map(([key, item]) => {
                      const cfg = 'config' in item ? item.config : item;
                      const champ = 'champion' in item ? item.champion : null;
                      const short = cfg.shortName || cfg.name || key;
                      const t1 = cfg.tier1Code || key;
                      return (
                        <div key={key} className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              onInspect({ kind: 'competition', compType: 'domestic_cup', id: t1 })
                            }
                            className="truncate text-slate-300 hover:text-amber-300 hover:underline text-left"
                          >
                            {short}
                          </button>
                          {champ && champ !== 'TBD' ? (
                            <button
                              type="button"
                              onClick={() => onInspect({ kind: 'club', name: champ })}
                              className="font-mono font-semibold text-emerald-300 hover:underline shrink-0"
                            >
                              {champ}
                            </button>
                          ) : (
                            <span className="font-mono text-[10px] text-amber-400/80 shrink-0">In Progress</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
          </div>
        </section>
      </div>

      {/* Season Pulse: Transfers, Golden Boy, Retirements & Boardroom Activity */}
      {!isBootstrapOnly && (
        <section id="ov-pulse" className="scroll-mt-28 rounded-lg border border-white/10 bg-[#121824] p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-100">
                Season {digest.year} Market, Retirements &amp; Boardroom Pulse
              </h2>
              <p className="text-xs text-slate-400">
                Top deals, U21 Golden Boy winner, legendary retirements, and club governance events at a glance
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <button
                type="button"
                onClick={() => onNavigate('awards')}
                className="font-medium text-amber-400 hover:underline whitespace-nowrap"
              >
                Awards &amp; Golden Boy →
              </button>
              <button
                type="button"
                onClick={() => onNavigate('records')}
                className="font-medium text-sky-400 hover:underline whitespace-nowrap"
              >
                All-Time Records →
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {/* Column 1: Marquee Transfers + Golden Boy */}
            <div className="rounded-md border border-white/10 bg-[#0B0F17]/75 p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <span className="text-xs font-semibold text-emerald-400">Marquee Transfers &amp; Golden Boy</span>
                <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                  {digest.thisSeasonTransfers.length} DEALS
                </span>
              </div>

              {digest.goldenBoy?.[0] && (
                <div className="rounded border border-amber-400/25 bg-amber-400/[0.06] px-3 py-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-amber-400">
                      {isCeremonyComplete ? 'U21 Golden Boy' : 'U21 Golden Boy Leader (Live)'}
                    </span>
                    <span className="font-mono text-[11px] text-amber-300 tabular-nums">
                      {digest.goldenBoy[0].age}yo · {digest.goldenBoy[0].overall} OVR
                    </span>
                  </div>
                  <div className="mt-1 flex items-baseline justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onInspect({
                          kind: 'player',
                          name: digest.goldenBoy![0].name,
                          club: digest.goldenBoy![0].club,
                          league: digest.goldenBoy![0].league,
                          id: digest.goldenBoy![0].id,
                        })
                      }
                      className="truncate font-semibold text-slate-100 hover:text-amber-400 hover:underline text-left"
                    >
                      {digest.goldenBoy[0].name}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onInspect({
                          kind: 'club',
                          name: digest.goldenBoy![0].club,
                          league: digest.goldenBoy![0].league,
                        })
                      }
                      className="shrink-0 text-[11px] text-slate-400 hover:text-white hover:underline"
                    >
                      {digest.goldenBoy[0].club}
                    </button>
                  </div>
                </div>
              )}

              {digest.thisSeasonTransfers.length === 0 ? (
                <p className="text-xs text-slate-500">No club transfers completed this season.</p>
              ) : (
                <div className="divide-y divide-white/5 text-xs">
                  {[...digest.thisSeasonTransfers]
                    .sort(
                      (a, b) =>
                        (b.fee_paid ?? b.market_value_at_transfer ?? 0) -
                        (a.fee_paid ?? a.market_value_at_transfer ?? 0)
                    )
                    .slice(0, 5)
                    .map((tr, idx) => {
                      const feeLabel =
                        tr.is_free_agent || tr.fee_paid === 0
                          ? 'Free'
                          : tr.fee_paid != null
                          ? `$${tr.fee_paid.toFixed(1)}M`
                          : formatMarketValue(tr.market_value_at_transfer);
                      return (
                        <div key={`${tr.player_name}-${idx}`} className="py-2 space-y-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                onInspect({
                                  kind: 'player',
                                  name: tr.player_name,
                                  club: tr.current_club || tr.to,
                                  league: tr.current_league || tr.to_lg,
                                })
                              }
                              className="truncate font-semibold text-slate-100 hover:text-amber-400 hover:underline text-left"
                            >
                              {tr.player_name}
                            </button>
                            <span className="font-mono font-bold text-emerald-400 tabular-nums shrink-0">
                              {feeLabel}
                            </span>
                          </div>
                          <div className="truncate text-[11px] text-slate-400">
                            {tr.from} → {tr.to} · {tr.player_pos} ({tr.overall_at_transfer} OVR)
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
              {(() => {
                const seasonLoans = digest.thisSeasonLoans || live?.seasonLoans || [];
                if (seasonLoans.length === 0) return null;
                return (
                  <div className="border-t border-white/10 pt-2.5 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-sky-300">Top Loans ({seasonLoans.length})</span>
                      <button
                        type="button"
                        onClick={() => onNavigate('awards')}
                        className="text-amber-400 hover:underline"
                      >
                        Ledger →
                      </button>
                    </div>
                    {seasonLoans.slice(0, 3).map((l) => (
                      <div key={l.id} className="flex items-center justify-between gap-2 text-[11px]">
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
                          className="truncate text-slate-200 hover:text-amber-300 hover:underline text-left"
                        >
                          {l.playerName} <span className="text-slate-500">({l.from} → {l.to})</span>
                        </button>
                        <span className="font-mono text-[10px] text-emerald-300 shrink-0">
                          {l.wageSplitPct <= 1 ? Math.round(l.wageSplitPct * 100) : Math.round(l.wageSplitPct)}%
                          {l.optionToBuyM != null ? ` · Opt $${l.optionToBuyM.toFixed(1)}M` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>

            {/* Column 2: Notable Retirements */}
            <div className="rounded-md border border-white/10 bg-[#0B0F17]/75 p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <span className="text-xs font-semibold text-amber-400">Notable Retirements</span>
                <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                  {digest.retiredThisYear.length} RETIRED
                </span>
              </div>
              {digest.retiredThisYear.length === 0 ? (
                <p className="text-xs text-slate-500">No player retirements recorded this season.</p>
              ) : (
                <div className="divide-y divide-white/5 text-xs">
                  {[...digest.retiredThisYear]
                    .sort(
                      (a, b) =>
                        (b.peak_overall ?? b.overall) - (a.peak_overall ?? a.overall) ||
                        b.career_apps - a.career_apps
                    )
                    .slice(0, 6)
                    .map((rp, idx) => (
                      <div key={`${rp.name}-${idx}`} className="py-2 space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              onInspect({
                                kind: 'player',
                                name: rp.name,
                                club: rp.club,
                                league: rp.league,
                                retired: true,
                              })
                            }
                            className="truncate font-semibold text-slate-100 hover:text-amber-400 hover:underline text-left"
                          >
                            {rp.name}
                          </button>
                          <span className="font-mono text-[11px] text-amber-300 tabular-nums shrink-0">
                            Peak {rp.peak_overall ?? rp.overall} · {rp.age}yo
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 tabular-nums">
                          <span className="truncate">
                            {rp.position} · {rp.club}
                          </span>
                          <span className="font-mono text-slate-300 shrink-0">
                            {rp.career_apps} apps · {rp.career_goals}G/{rp.career_assists}A
                          </span>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>

            {/* Column 3: Boardroom, Manager & Facility Events */}
            <div className="rounded-md border border-white/10 bg-[#0B0F17]/75 p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <span className="text-xs font-semibold text-sky-400">Boardroom &amp; Records</span>
                <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                  {(digest.boardActions?.length || 0) + digest.newRecords.length} EVENTS
                </span>
              </div>
              {(!digest.boardActions || digest.boardActions.length === 0) && digest.newRecords.length === 0 ? (
                <p className="text-xs text-slate-500">Quiet governance year with no major boardroom interventions or broken records.</p>
              ) : (
                <div className="divide-y divide-white/5 text-xs">
                  {(digest.boardActions || []).slice(0, 4).map((ba, idx) => (
                    <div key={`${ba.club}-${ba.category}-${idx}`} className="py-2 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onInspect({ kind: 'club', name: ba.club, league: ba.league })}
                          className="truncate font-semibold text-slate-100 hover:text-amber-400 hover:underline text-left"
                        >
                          {ba.club} ({ba.league})
                        </button>
                        <span className="font-mono text-[10px] text-sky-300 shrink-0">
                          {ba.category}
                        </span>
                      </div>
                      <p className="text-[11px] leading-snug text-slate-400 line-clamp-2">
                        {ba.summary}
                      </p>
                    </div>
                  ))}
                  {digest.newRecords.slice(0, 3).map((rec, idx) => (
                    <div key={`${rec.record}-${idx}`} className="py-2 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-semibold text-amber-300">
                          New Record: {rec.record}
                        </span>
                        <span className="font-mono font-bold text-slate-100 tabular-nums shrink-0">
                          {rec.value}
                        </span>
                      </div>
                      <div className="truncate text-[11px] text-slate-400">
                        {rec.player || rec.club || rec.team || (rec.home && rec.away ? `${rec.home} ${rec.score || ''} ${rec.away}` : `Season ${rec.year}`)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Universe Observatory: Milestone Watch, Derbies & Goal DNA */}
      {!isBootstrapOnly &&
        (observatoryPulse.imminent.length > 0 ||
          observatoryPulse.topRivalries.length > 0 ||
          observatoryPulse.seasonGoalsTotal > 0) && (
          <section id="ov-observatory" className="scroll-mt-28 rounded-lg border border-white/10 bg-[#121824] p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-100">
                  Universe Observatory: Milestones, Derbies &amp; Goal DNA
                </h2>
                <p className="text-xs text-slate-400">
                  Players closing in on career landmarks, fiercest derby storylines, and {CURRENT_GENERATION} finishing styles across the world
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              {/* Column 1: Imminent Career Milestones */}
              <div className="rounded-md border border-white/10 bg-[#0B0F17]/75 p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-white/10 pb-2">
                  <span className="text-xs font-semibold text-emerald-400">Imminent Milestones</span>
                  <button
                    type="button"
                    onClick={() => (onOpenRecordsTab ? onOpenRecordsTab('milestones') : onNavigate('records'))}
                    className="text-[11px] font-medium text-amber-400 hover:underline"
                  >
                    Milestone Watch →
                  </button>
                </div>
                {observatoryPulse.imminent.length === 0 ? (
                  <p className="text-xs text-slate-500">Simulate more matches to surface active milestone chases.</p>
                ) : (
                  <div className="divide-y divide-white/5 text-xs">
                    {observatoryPulse.imminent.map((m) => (
                      <div key={m.id} className="py-2 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              onInspect({
                                kind: 'player',
                                name: m.playerName,
                                club: m.club,
                                league: m.league,
                                id: m.playerId,
                              })
                            }
                            className="truncate font-semibold text-slate-100 hover:text-amber-300 hover:underline text-left"
                          >
                            {m.playerName}
                          </button>
                          <span className="font-mono text-[11px] font-bold text-emerald-300 tabular-nums shrink-0">
                            {m.remaining} away
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-slate-400">
                          <span className="truncate">{m.club} ({m.league})</span>
                          <span className="font-mono text-slate-300 shrink-0">
                            {m.current}/{m.target} {m.categoryLabel}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Column 2: Fiercest Derbies & Rivalries */}
              <div className="rounded-md border border-white/10 bg-[#0B0F17]/75 p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-white/10 pb-2">
                  <span className="text-xs font-semibold text-rose-400">Derby &amp; Rivalry Watch</span>
                  <button
                    type="button"
                    onClick={() => (onOpenRecordsTab ? onOpenRecordsTab('rivalries') : onNavigate('records'))}
                    className="text-[11px] font-medium text-amber-400 hover:underline"
                  >
                    Rivalry Almanac →
                  </button>
                </div>
                {observatoryPulse.topSeasonDerbies.length > 0 ? (
                  <div className="divide-y divide-white/5 text-xs">
                    {observatoryPulse.topSeasonDerbies.map((sd, idx) => (
                      <button
                        key={`${sd.rivalryLabel}-${idx}`}
                        type="button"
                        onClick={() =>
                          onInspect({
                            kind: 'match',
                            match: sd.match,
                            title: `${sd.rivalryLabel} · ${sd.compLabel}`,
                            subtitle: sd.stage,
                          })
                        }
                        className="w-full py-2 text-left hover:bg-white/[0.03] rounded px-1"
                      >
                        <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                          <span className="truncate text-rose-300">{sd.rivalryLabel}</span>
                          <span className="text-slate-500 shrink-0">{sd.compLabel}</span>
                        </div>
                        <div className="mt-0.5 flex items-center justify-between gap-2">
                          <span className="truncate font-semibold text-slate-100">
                            {sd.match.h} vs {sd.match.a}
                          </span>
                          <span className="font-mono font-bold text-amber-400 tabular-nums shrink-0">
                            {sd.match.sc}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                ) : observatoryPulse.topRivalries.length > 0 ? (
                  <div className="divide-y divide-white/5 text-xs">
                    {observatoryPulse.topRivalries.map((rp) => (
                      <div key={rp.key} className="py-2 space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-semibold text-slate-100">{rp.label}</span>
                          <span className="font-mono text-[10px] text-rose-300 shrink-0">
                            {rp.intensity}/100
                          </span>
                        </div>
                        <div className="truncate text-[11px] text-slate-400">
                          {rp.clubA} vs {rp.clubB}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">No derby fixtures recorded yet.</p>
                )}
              </div>

              {/* Column 3: Season Goal DNA & Puskás */}
              <div className="rounded-md border border-white/10 bg-[#0B0F17]/75 p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-white/10 pb-2">
                  <span className="text-xs font-semibold text-sky-400">Season Goal DNA</span>
                  <button
                    type="button"
                    onClick={() => (onOpenAwardsTab ? onOpenAwardsTab('goal_dna') : onNavigate('awards'))}
                    className="text-[11px] font-medium text-amber-400 hover:underline"
                  >
                    Goal DNA Lab →
                  </button>
                </div>
                {observatoryPulse.seasonGoalsTotal === 0 ? (
                  <p className="text-xs text-slate-500">Goal type telemetry populates as matches are simulated.</p>
                ) : (
                  <div className="space-y-2 text-xs">
                    <div className="text-[11px] text-slate-400">
                      Top spectacular finishes across{' '}
                      <span className="font-mono font-semibold text-slate-200 tabular-nums">
                        {observatoryPulse.seasonGoalsTotal.toLocaleString()}
                      </span>{' '}
                      classified goals:
                    </div>
                    <div className="space-y-1.5">
                      {observatoryPulse.spectacularGoals.map((g) => (
                        <div key={g.goalType} className="flex items-center justify-between gap-2">
                          <span className="text-slate-200">{g.goalType}</span>
                          <span className="font-mono text-sky-300 tabular-nums">
                            {g.count.toLocaleString()} <span className="text-slate-500">({g.pct.toFixed(1)}%)</span>
                          </span>
                        </div>
                      ))}
                    </div>
                    {(digest.puskas || live?.puskasWinner) && (
                      <div className="mt-2 rounded border border-amber-400/25 bg-amber-400/[0.06] px-2.5 py-1.5 text-[11px]">
                        <span className="font-mono text-amber-300">Puskás Leader:</span>{' '}
                        <span className="font-semibold text-slate-100">
                          {(digest.puskas || live?.puskasWinner)!.playerName}
                        </span>{' '}
                        <span className="text-slate-400">
                          ({(digest.puskas || live?.puskasWinner)!.goalType})
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

      {/* Matchday Superlatives & Giant-Killings */}
      {!isBootstrapOnly && matchSuperlatives.totalMatches > 0 && (
        <section id="ov-drama" className="scroll-mt-28 rounded-lg border border-white/10 bg-[#121824] p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-100">
                Season {digest.year} Matchday Superlatives &amp; Giant-Killings
              </h2>
              <p className="text-xs text-slate-400">
                Extracted across {matchSuperlatives.totalMatches.toLocaleString()} simulated fixtures · Click any fixture to launch full box score &amp; 2D highlights
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('competitions')}
              className="text-xs font-medium text-amber-400 hover:underline whitespace-nowrap"
            >
              Browse All Fixtures →
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {/* Biggest Upsets */}
            <div className="rounded-md border border-white/10 bg-[#0B0F17]/75 p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <span className="text-xs font-semibold text-amber-400">Biggest Giant-Killings</span>
                <span className="font-mono text-[10px] text-slate-500">RANK GAP</span>
              </div>
              {matchSuperlatives.biggestUpsets.length === 0 ? (
                <p className="text-xs text-slate-500">No major rank-gap upsets recorded this year.</p>
              ) : (
                <div className="divide-y divide-white/5 text-xs">
                  {matchSuperlatives.biggestUpsets.map((u, idx) => (
                    <button
                      key={`${u.stage}-${u.match.h}-${u.match.a}-${idx}`}
                      type="button"
                      onClick={() =>
                        onInspect({
                          kind: 'match',
                          match: u.match,
                          title: `${digest.year} · ${u.compLabel} · ${u.stage}`,
                          subtitle: `Upset: #${u.underdogRank} ${u.underdog} toppled #${u.favoriteRank} ${u.favorite}`,
                        })
                      }
                      className="w-full py-2.5 text-left hover:bg-white/[0.04] px-1 rounded transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-semibold text-emerald-300">
                          #{u.underdogRank} {u.underdog}
                        </span>
                        <span className="font-mono font-bold text-amber-400 tabular-nums shrink-0">
                          {u.match.sc}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-slate-400">
                        <span className="truncate">def. #{u.favoriteRank} {u.favorite}</span>
                        <span className="font-mono text-emerald-400/90 tabular-nums shrink-0">
                          +{u.rankGap} spots
                        </span>
                      </div>
                      <div className="mt-0.5 text-[10px] font-mono text-slate-500 truncate">
                        {formatWeekTag(u.match, { competition: u.compLabel, stage: u.stage, leagueMwWeekMap })} · {u.compLabel} · {u.stage}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Highest-Scoring Thrillers */}
            <div className="rounded-md border border-white/10 bg-[#0B0F17]/75 p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <span className="text-xs font-semibold text-sky-400">Goal-Fest Thrillers</span>
                <span className="font-mono text-[10px] text-slate-500">TOTAL GOALS</span>
              </div>
              {matchSuperlatives.highestScoring.length === 0 ? (
                <p className="text-xs text-slate-500">No 5+ goal thrillers recorded this season.</p>
              ) : (
                <div className="divide-y divide-white/5 text-xs">
                  {matchSuperlatives.highestScoring.map((t, idx) => (
                    <button
                      key={`${t.stage}-${t.match.h}-${t.match.a}-${idx}`}
                      type="button"
                      onClick={() =>
                        onInspect({
                          kind: 'match',
                          match: t.match,
                          title: `${digest.year} · ${t.compLabel} · ${t.stage}`,
                          subtitle: t.match.motm ? `MOTM: ${t.match.motm}` : undefined,
                        })
                      }
                      className="w-full py-2.5 text-left hover:bg-white/[0.04] px-1 rounded transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-medium text-slate-100">
                          {t.match.h} vs {t.match.a}
                        </span>
                        <span className="font-mono font-bold text-amber-400 tabular-nums shrink-0">
                          {t.match.sc}
                          {t.match.pens ? ' (p)' : ''}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-slate-400">
                        <span className="truncate font-mono text-slate-500">
                          {formatWeekTag(t.match, { competition: t.compLabel, stage: t.stage, leagueMwWeekMap })} · {t.compLabel} · {t.stage}
                        </span>
                        <span className="font-mono text-sky-400 tabular-nums shrink-0">
                          {t.totalGoals} goals
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* xG Heists */}
            <div className="rounded-md border border-white/10 bg-[#0B0F17]/75 p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <span className="text-xs font-semibold text-rose-400">Biggest xG Heists</span>
                <span className="font-mono text-[10px] text-slate-500">XG DEFICIT</span>
              </div>
              {matchSuperlatives.xgHeists.length === 0 ? (
                <p className="text-xs text-slate-500">No extreme xG smash-and-grabs recorded.</p>
              ) : (
                <div className="divide-y divide-white/5 text-xs">
                  {matchSuperlatives.xgHeists.map((h, idx) => (
                    <button
                      key={`${h.stage}-${h.match.h}-${h.match.a}-${idx}`}
                      type="button"
                      onClick={() =>
                        onInspect({
                          kind: 'match',
                          match: h.match,
                          title: `${digest.year} · ${h.compLabel} · ${h.stage}`,
                          subtitle: `${h.winner} won despite trailing ${h.winnerXg.toFixed(1)} to ${h.loserXg.toFixed(1)} xG`,
                        })
                      }
                      className="w-full py-2.5 text-left hover:bg-white/[0.04] px-1 rounded transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-semibold text-slate-100">
                          {h.winner} beat {h.loser}
                        </span>
                        <span className="font-mono font-bold text-amber-400 tabular-nums shrink-0">
                          {h.match.sc}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                        <span className="text-slate-400">
                          xG {h.winnerXg.toFixed(2)} vs {h.loserXg.toFixed(2)}
                        </span>
                        <span className="text-rose-400 shrink-0">-{h.xgGap.toFixed(2)} xG</span>
                      </div>
                      <div className="mt-0.5 text-[10px] font-mono text-slate-500 truncate">
                        {formatWeekTag(h.match, { competition: h.compLabel, stage: h.stage, leagueMwWeekMap })} · {h.compLabel} · {h.stage}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Best Single-Match Performances */}
            <div className="rounded-md border border-white/10 bg-[#0B0F17]/75 p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <span className="text-xs font-semibold text-emerald-400">Peak Match Ratings</span>
                <span className="font-mono text-[10px] text-slate-500">SINGLE GAME</span>
              </div>
              {matchSuperlatives.bestPerformances.length === 0 ? (
                <p className="text-xs text-slate-500">No 8.2+ rated performances extracted.</p>
              ) : (
                <div className="divide-y divide-white/5 text-xs">
                  {matchSuperlatives.bestPerformances.map((bp, idx) => (
                    <div key={`${bp.playerName}-${bp.stage}-${idx}`} className="py-2 px-1 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            onInspect({
                              kind: 'player',
                              name: bp.playerName,
                              club: bp.club || undefined,
                              league: bp.league || undefined,
                            })
                          }
                          className="truncate font-semibold text-slate-100 hover:text-amber-400 hover:underline text-left"
                        >
                          {bp.playerName}
                          {bp.position ? ` (${bp.position})` : ''}
                        </button>
                        <span className="font-mono font-bold text-emerald-400 tabular-nums shrink-0">
                          {bp.rating.toFixed(2)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onInspect({
                            kind: 'match',
                            match: bp.match,
                            title: `${digest.year} · ${bp.compLabel} · ${bp.stage}`,
                            subtitle: `${bp.playerName}: ${bp.rating.toFixed(2)} rating`,
                          })
                        }
                        className="flex w-full items-center justify-between gap-2 text-[11px] text-slate-400 hover:text-slate-200 text-left"
                      >
                        <span className="truncate">
                          {bp.match.h} {bp.match.sc} {bp.match.a}
                        </span>
                        <span className="font-mono text-amber-300 tabular-nums shrink-0">
                          {formatWeekTag(bp.match, { competition: bp.compLabel, stage: bp.stage, leagueMwWeekMap })} · {bp.goals}G {bp.assists}A
                        </span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* International Football & National Teams Spotlight */}
      <div id="ov-intl" className="scroll-mt-28 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <section className="rounded-lg border border-white/10 bg-[#121824] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => onInspect({ kind: 'competition', compType: 'world_cup' })}
              className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-400 hover:underline"
            >
              <CompetitionLogo competition="world_cup" size="xs" />
              <span>International Cycle ({digest.year}) →</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('competitions')}
              className="text-xs text-amber-400 hover:underline"
            >
              Brackets →
            </button>
          </div>
          {intlStatus.worldCupChampion ? (
            <div>
              <div className="text-[11px] text-slate-400">World Cup {digest.year} Champion</div>
              <button
                type="button"
                onClick={() => onInspect({ kind: 'nation', name: intlStatus.worldCupChampion! })}
                className="mt-0.5 inline-flex items-center gap-2 font-display text-lg font-bold text-amber-300 hover:underline"
              >
                <NationFlag nation={intlStatus.worldCupChampion} size="md" />
                <span>{intlStatus.worldCupChampion}</span>
              </button>
              {digest.worldCupSummary?.awards?.golden_ball && (
                <div className="mt-1 text-xs text-slate-400">
                  Golden Ball:{' '}
                  <button
                    type="button"
                    onClick={() =>
                      onInspect({
                        kind: 'player',
                        name: digest.worldCupSummary!.awards.golden_ball!.name,
                      })
                    }
                    className="text-slate-200 hover:text-amber-400 hover:underline"
                  >
                    {digest.worldCupSummary.awards.golden_ball.name}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="text-xs text-slate-300">
              {intlStatus.cycleLabel} · Next World Cup in{' '}
              <span className="font-mono font-bold text-amber-400">{intlStatus.nextWorldCupYear}</span>
            </div>
          )}
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/10 text-xs">
            <div>
              <button
                type="button"
                onClick={() => onInspect({ kind: 'competition', compType: 'nations_league' })}
                className="text-[10px] text-slate-500 hover:text-sky-300 hover:underline"
              >
                Nations League →
              </button>
              {intlStatus.enlChampion ? (
                <button
                  type="button"
                  onClick={() => onInspect({ kind: 'nation', name: intlStatus.enlChampion! })}
                  className="inline-flex items-center gap-1.5 font-semibold text-sky-300 hover:underline"
                >
                  <NationFlag nation={intlStatus.enlChampion} size="xs" />
                  <span>{intlStatus.enlChampion}</span>
                </button>
              ) : (
                <span className="block text-slate-400">Group Cycle</span>
              )}
            </div>
            <div>
              <button
                type="button"
                onClick={() => onInspect({ kind: 'competition', compType: 'allover_league' })}
                className="text-[10px] text-slate-500 hover:text-emerald-300 hover:underline"
              >
                Allover League →
              </button>
              {intlStatus.alloverChampion ? (
                <button
                  type="button"
                  onClick={() => onInspect({ kind: 'nation', name: intlStatus.alloverChampion! })}
                  className="inline-flex items-center gap-1.5 font-semibold text-emerald-300 hover:underline"
                >
                  <NationFlag nation={intlStatus.alloverChampion} size="xs" />
                  <span>{intlStatus.alloverChampion}</span>
                </button>
              ) : (
                <span className="block text-slate-400">Group Cycle</span>
              )}
            </div>
          </div>
        </section>

        <section className="rounded-lg border border-white/10 bg-[#121824] p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display text-sm font-semibold text-slate-100">
              FIFA World Rankings Top 5
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('database')}
              className="text-xs text-sky-400 hover:underline"
            >
              All 32 →
            </button>
          </div>
          <div className="divide-y divide-white/5 text-xs">
            {top5Nations.map((n) => (
              <button
                key={n.name}
                type="button"
                onClick={() => onInspect({ kind: 'nation', name: n.name })}
                className="flex w-full items-center justify-between py-1.5 hover:bg-white/[0.03] px-1 rounded"
              >
                <span className="flex items-center gap-1.5 truncate text-slate-200">
                  <span className="font-mono font-bold text-amber-400">#{n.rank}</span>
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

        <section className="rounded-lg border border-white/10 bg-[#121824] p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Early International Retirements
            </h2>
            <span className="font-mono text-[11px] text-slate-500">
              {digest.internationalRetirements?.length || 0}
            </span>
          </div>
          {!digest.internationalRetirements || digest.internationalRetirements.length === 0 ? (
            <p className="text-xs text-slate-500">
              Veterans step down from national duty (typically ages 31–34) while continuing club careers.
            </p>
          ) : (
            <div className="divide-y divide-white/5 max-h-40 overflow-y-auto text-xs">
              {digest.internationalRetirements.slice(0, 6).map((ir) => (
                <button
                  key={`${ir.name}-${ir.nation}`}
                  type="button"
                  onClick={() => onInspect({ kind: 'player', name: ir.name, club: ir.club })}
                  className="flex w-full items-center justify-between py-1.5 hover:bg-white/[0.03] px-1 rounded"
                >
                  <span className="flex items-center gap-1.5 truncate text-slate-200 text-left">
                    <NationFlag nation={ir.nation} size="xs" />
                    <span className="truncate">
                      {ir.name} ({ir.age}yo)
                    </span>
                  </span>
                  <span className="font-mono text-slate-400 tabular-nums shrink-0 ml-2">
                    {ir.caps} caps · {ir.goals}G
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Live Weekly Weekbook Dispatch */}
      <section id="ov-weekbook" className="scroll-mt-28 rounded-lg border border-white/10 bg-[#121824] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Newspaper className="h-4 w-4 text-sky-400" />
            <div>
              <h2 className="font-display text-base font-semibold text-slate-100">
                Plain-Text Weekbook Dispatch (weekbook_{digest.year}_wk
                {live?.currentWeek ?? state.meta.currentWeek ?? 0}.txt)
              </h2>
              <p className="text-xs text-slate-400">
                Live weekly bulletin with match results, pre-agreed deals, injuries, race leaders &amp; league tables
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyWeekbook}
              disabled={!weekbookText}
              className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/[0.08] disabled:opacity-45"
            >
              {weekbookCopied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {weekbookCopied ? 'Copied' : 'Copy Text'}
            </button>
            <button
              type="button"
              onClick={() =>
                exportWeekbookTxt(
                  digest.year,
                  live?.currentWeek ?? state.meta.currentWeek ?? 0,
                  weekbookText || renderWeekbookText(state, matchesDb, digest)
                )
              }
              className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/[0.08]"
            >
              <Download className="h-3.5 w-3.5 text-sky-400" />
              Export TXT
            </button>
            <button
              type="button"
              onClick={() => setShowWeekbook((v) => !v)}
              className="rounded-md border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-sky-400 hover:bg-white/[0.08]"
            >
              {showWeekbook ? 'Collapse Reader' : 'Expand Reader'}
            </button>
          </div>
        </div>

        {showWeekbook && (
          <div className="mt-4 space-y-3">
            <input
              type="text"
              value={weekbookFilter}
              onChange={(e) => setWeekbookFilter(e.target.value)}
              placeholder="Filter lines inside weekbook text..."
              className="w-full max-w-md rounded-md border border-white/10 bg-[#0B0F17] px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
            />
            <pre className="max-h-[520px] overflow-auto rounded-md border border-white/10 bg-[#0B0F17] p-4 font-mono text-xs leading-relaxed text-slate-300">
              {filteredWeekbookLines}
            </pre>
          </div>
        )}
      </section>

      {/* Raw Yearbook Preview */}
      <section id="ov-yearbook" className="scroll-mt-28 rounded-lg border border-white/10 bg-[#121824] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <FileText className="h-4 w-4 text-slate-400" />
            <div>
              <h2 className="font-display text-base font-semibold text-slate-100">
                Plain-Text Yearbook Archive (yearbook_{digest.year}.txt)
              </h2>
              <p className="text-xs text-slate-400">
                Full formatted report compatible with your original 4.py output
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/[0.08]"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy Text'}
            </button>
            <button
              type="button"
              onClick={() => setShowRawYearbook((v) => !v)}
              className="rounded-md border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-amber-400 hover:bg-white/[0.08]"
            >
              {showRawYearbook ? 'Collapse Reader' : 'Expand Reader'}
            </button>
          </div>
        </div>

        {showRawYearbook && (
          <div className="mt-4 space-y-3">
            <input
              type="text"
              value={rawFilter}
              onChange={(e) => setRawFilter(e.target.value)}
              placeholder="Filter lines inside yearbook text..."
              className="w-full max-w-md rounded-md border border-white/10 bg-[#0B0F17] px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
            <pre className="max-h-[520px] overflow-auto rounded-md border border-white/10 bg-[#0B0F17] p-4 font-mono text-xs leading-relaxed text-slate-300">
              {filteredYearbookLines}
            </pre>
          </div>
        )}
      </section>
    </div>
  );
}
