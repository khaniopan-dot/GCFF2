import { useMemo, useState } from 'react';
import { Copy, Check, Download, FileText, Globe, MessageSquare, Play, RefreshCw, Sparkles } from 'lucide-react';
import { AiChatSection } from './AiChatSection';
import type {
  AiChatMessage,
  AppSection,
  ChampionsKnockoutMatch,
  InspectorTarget,
  MatchesDatabase,
  MatchResult,
  SeasonTalkData,
  StateFile,
  YearbookDigest,
} from '../types/gcff';
import { formatMarketValue, posSuffix } from '../engine/generator';
import { getLeagueTier } from '../engine/constants';
import { exportYearbookTxt } from '../utils/exportFiles';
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

interface OverviewViewProps {
  state: StateFile;
  matchesDb: MatchesDatabase | null;
  digest: YearbookDigest;
  yearbookText: string;
  seasonTalk?: SeasonTalkData;
  seasonTalkLoading: boolean;
  seasonTalkError: string | null;
  onGenerateSeasonTalk: () => void;
  chatMessages: AiChatMessage[];
  chatLoading: boolean;
  chatLoadingStatus?: string | null;
  onSendChat: (prompt: string, isRetry?: boolean) => void;
  onClearChat: () => void;
  onInspect: (target: InspectorTarget) => void;
  onNavigate: (section: AppSection) => void;
  onOpenSimModal: () => void;
}

export function OverviewView({
  state,
  matchesDb,
  digest,
  yearbookText,
  seasonTalk,
  seasonTalkLoading,
  seasonTalkError,
  onGenerateSeasonTalk,
  chatMessages,
  chatLoading,
  chatLoadingStatus,
  onSendChat,
  onClearChat,
  onInspect,
  onNavigate,
  onOpenSimModal,
}: OverviewViewProps) {
  const [showRawYearbook, setShowRawYearbook] = useState(false);
  const [rawFilter, setRawFilter] = useState('');
  const [copied, setCopied] = useState(false);
  const [aiTab, setAiTab] = useState<'talk' | 'chat'>('chat');
  const [leagueTierView, setLeagueTierView] = useState<'all' | 1 | 2>(1);

  const clubsCount = useMemo(() => {
    let total = 0;
    for (const lgObj of Object.values(state.players || {})) {
      total += Object.keys(lgObj.clubs || {}).length;
    }
    return total;
  }, [state.players]);

  const entitySets = useMemo(() => {
    if (!seasonTalk) return null;
    const clubs = new Set<string>();
    const players = new Set<string>();
    for (const lgObj of Object.values(state.players || {})) {
      for (const [cname, c] of Object.entries(lgObj.clubs || {})) {
        clubs.add(cname);
        for (const p of c.players || []) players.add(p.name);
      }
    }
    for (const rp of state.retired_players || []) players.add(rp.name);
    return { clubs, players };
  }, [seasonTalk, state.players, state.retired_players]);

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

  const championsWinner = matchesDb?.champions_cup?.champion || null;
  const championsRunner = matchesDb?.champions_cup?.runner_up || null;
  const championsFinal = matchesDb?.champions_cup?.final || null;
  const secondChampionsWinner = matchesDb?.second_champions_cup?.champion || null;
  const secondChampionsRunner = matchesDb?.second_champions_cup?.runner_up || null;
  const secondChampionsFinal = matchesDb?.second_champions_cup?.final || null;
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
      ev: k.ev ?? [],
      motm: k.motm ?? null,
      ratings: k.ratings ?? {},
      pens: k.pens ?? undefined,
      winner: k.winner,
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

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(yearbookText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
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

  return (
    <div className="mx-auto max-w-[1440px] space-y-8 px-6 py-8">
      {/* Season Header & Bootstrap Banner */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-6">
        <div>
          <p className="text-xs font-medium text-amber-400">
            GCFF Season Almanac · {digest.isCupYear ? 'League, Champions Cup & Club World Cup Year' : 'League & Champions Cup Year'} · {intlStatus.cycleLabel}
          </p>
          <h1 className="mt-1.5 font-display text-3xl font-bold tracking-tight text-slate-100 [text-wrap:balance]">
            Season {digest.year} Executive Yearbook
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            {clubsCount.toLocaleString()} clubs across {leagueTierStats.total} divisions
            {leagueTierStats.hasTier2 ? ` (${leagueTierStats.t1} Tier 1 · ${leagueTierStats.t2} Tier 2)` : ''} ·{' '}
            {Object.keys(state.nations || {}).length || 32} National Teams · {digest.activeCount.toLocaleString()} active players ·{' '}
            {digest.retiredTotalCount.toLocaleString()} retired players archived
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => exportYearbookTxt(digest.year, yearbookText)}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-white/[0.08] transition-colors whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Download yearbook_{digest.year}.txt
          </button>
          <button
            type="button"
            onClick={onOpenSimModal}
            className="inline-flex items-center gap-1.5 rounded-md bg-amber-400 px-3.5 py-2 text-xs font-semibold text-[#0B0F17] hover:bg-amber-300 transition-colors whitespace-nowrap"
          >
            <Play className="h-3.5 w-3.5" />
            Simulate {digest.year + 1}
          </button>
        </div>
      </div>

      {/* Quick Section Jump Bar */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-white/5 pb-3 text-xs text-slate-400">
        <span className="font-medium text-slate-500">Jump to:</span>
        {[
          { id: 'ov-kpis', label: 'Key Metrics' },
          { id: 'ov-champions', label: 'League Champions & Honors' },
          { id: 'ov-pulse', label: 'Season Pulse' },
          { id: 'ov-drama', label: 'Matchday Superlatives' },
          { id: 'ov-intl', label: 'International' },
          { id: 'ov-ai', label: 'AI Desk & Chat' },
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

      {isBootstrapOnly && (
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
          <div className="text-xs text-slate-400">Transfers &amp; Youth Intake</div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-100 tabular-nums">
            {digest.thisSeasonTransfers.length}{' '}
            <span className="text-sm font-normal text-slate-400">moves</span>
            {(digest.rejectedTransfers?.length || 0) > 0 && (
              <span className="ml-2 text-xs font-normal text-slate-400">
                · {digest.rejectedTransfers!.length} collapsed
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
            <span>Ballon d&apos;Or Winner</span>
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
            <span>Champions Cup &amp; Records</span>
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
                Domestic League Champions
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
              <div className="text-xs text-slate-400">World Golden Boot</div>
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
              <div className="text-xs text-slate-400">Manager of the Season</div>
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
                <span>Club World Cup ({digest.isCupYear ? 'Active' : 'Next in ' + (digest.year + (4 - (digest.year % 4)))})</span>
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
                  <span>Second Champions Cup</span>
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
                      U21 Golden Boy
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
                        {u.compLabel} · {u.stage}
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
                          {t.compLabel} · {t.stage}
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
                        {h.compLabel} · {h.stage}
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
                          {bp.goals}G {bp.assists}A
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
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-400">
              <CompetitionLogo competition="world_cup" size="xs" />
              <span>International Cycle ({digest.year})</span>
            </div>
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
              <div className="text-[10px] text-slate-500">Nations League</div>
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
                <span className="text-slate-400">Group Cycle</span>
              )}
            </div>
            <div>
              <div className="text-[10px] text-slate-500">Allover League</div>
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
                <span className="text-slate-400">Group Cycle</span>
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

      {/* AI Football Desk: Season Talk + Free Chat / Universe Oracle */}
      <section id="ov-ai" className="scroll-mt-28 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="rounded-md border border-amber-400/30 bg-amber-400/10 p-1.5 text-amber-400">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-100">
                AI Football Desk &amp; Historical Oracle
              </h2>
              <p className="text-xs text-slate-400">
                Storyline narrative scanner &amp; conversational universe query desk
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 rounded-md border border-white/10 bg-[#0B0F17] p-1 text-xs">
            <button
              type="button"
              onClick={() => setAiTab('chat')}
              className={`rounded px-3 py-1.5 font-semibold transition-colors flex items-center gap-1.5 ${
                aiTab === 'chat' ? 'bg-amber-400 text-[#0B0F17]' : 'text-slate-300 hover:text-white'
              }`}
            >
              <MessageSquare className="h-3 w-3" />
              Ask AI / Free Chat
            </button>
            <button
              type="button"
              onClick={() => setAiTab('talk')}
              className={`rounded px-3 py-1.5 font-semibold transition-colors ${
                aiTab === 'talk' ? 'bg-amber-400 text-[#0B0F17]' : 'text-slate-300 hover:text-white'
              }`}
            >
              Season {digest.year} Talk
            </button>
          </div>
        </div>

        {aiTab === 'chat' ? (
          <AiChatSection
            state={state}
            digest={digest}
            messages={chatMessages}
            loading={chatLoading}
            loadingStatus={chatLoadingStatus}
            onSendMessage={onSendChat}
            onClearChat={onClearChat}
            onInspect={onInspect}
          />
        ) : (
          <div className="rounded-lg border border-amber-400/25 bg-[#121824] p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="font-display text-lg font-semibold text-slate-100">
                  Season {digest.year} Talk
                </h3>
                <p className="text-xs text-slate-400">
                  Scans tables, multi-year club swings, match xG robberies, transfers, and retirements for the wildest stories
                </p>
              </div>

              <button
                type="button"
                disabled={seasonTalkLoading || isBootstrapOnly}
                onClick={onGenerateSeasonTalk}
                className="inline-flex items-center gap-2 rounded-md bg-amber-400 px-3.5 py-2 text-xs font-semibold text-[#0B0F17] transition-colors hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${seasonTalkLoading ? 'animate-spin' : ''}`} />
                {seasonTalkLoading
                  ? 'Scanning Season Files...'
                  : seasonTalk
                  ? 'Fresh Angle'
                  : 'Generate Season Talk'}
              </button>
            </div>

            {seasonTalkError && (
              <div className="mt-4 rounded-md border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-200">
                {seasonTalkError}
              </div>
            )}

            {isBootstrapOnly ? (
              <p className="mt-4 text-xs text-slate-500">
                Simulate Season {digest.year + 1} first so Season Talk has match timelines, title races, transfers, and retirements to scan.
              </p>
            ) : seasonTalkLoading && !seasonTalk ? (
              <div className="mt-4 rounded-md border border-white/10 bg-[#0B0F17]/70 p-5 text-xs text-slate-400">
                Scanning Season {digest.year} clubs, match xG timelines, historical swings, and retirements...
              </div>
            ) : seasonTalk ? (
              <div className="mt-5 space-y-4">
                <div className="rounded-md border border-white/10 bg-[#0B0F17]/80 px-4 py-3.5 text-sm leading-relaxed text-slate-200">
                  {seasonTalk.opener}
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {seasonTalk.takes.map((take, idx) => {
                    const canInspectClub = take.subject && entitySets?.clubs.has(take.subject);
                    const canInspectPlayer = take.subject && entitySets?.players.has(take.subject);
                    const inspectTarget: InspectorTarget | null = canInspectClub
                      ? { kind: 'club', name: take.subject! }
                      : canInspectPlayer
                      ? { kind: 'player', name: take.subject! }
                      : null;

                    return (
                      <article
                        key={idx}
                        className="flex flex-col justify-between rounded-md border border-white/10 bg-[#0B0F17]/60 p-4"
                      >
                        <div>
                          <h4 className="font-display text-sm font-semibold text-amber-400 leading-snug">
                            {take.hook}
                          </h4>
                          <p className="mt-2 text-xs leading-relaxed text-slate-300">
                            {take.commentary}
                          </p>
                        </div>
                        {inspectTarget && (
                          <div className="mt-3 pt-2 border-t border-white/5">
                            <button
                              type="button"
                              onClick={() => onInspect(inspectTarget)}
                              className="text-[11px] font-medium text-sky-400 hover:text-amber-400 hover:underline"
                            >
                              Inspect {take.subject} →
                            </button>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>

                {seasonTalk.outro && (
                  <div className="text-xs italic text-slate-400">
                    {seasonTalk.outro}
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-4 rounded-md border border-dashed border-white/15 bg-[#0B0F17]/40 px-4 py-4 text-xs text-slate-400">
                No Season Talk generated for {digest.year} yet — hit <span className="font-semibold text-slate-200">Generate Season Talk</span> to scan all files from this season for the wildest storylines.
              </div>
            )}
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
