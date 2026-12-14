import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Download,
  Loader2,
  RotateCcw,
  Search,
  Square,
  Upload,
  X,
} from 'lucide-react';
import { NATIONAL_TEAMS_32, getLeagueTier } from '../engine/constants';
import { downloadCsvFile } from '../utils/exportFiles';
import { isNationalTeamName } from '../utils/nationHelpers';
import { NationFlag } from './common/NationFlag';
import {
  buildPresetQuery,
  evaluateMatchSearch,
  hasActivePlayerFilters,
  loadArchiveMatchesForYears,
  MATCH_PRESET_META,
  type ArchiveScanProgress,
  type IndexedArchiveMatch,
  type MatchCompFilter,
  type MatchPresetId,
  type MatchScopeMode,
  type MatchSearchHit,
  type MatchSearchQuery,
  type MatchSortMode,
  type MatchStoryFilter,
  type PlayerCarryFilter,
  type PlayerConditionFilter,
  type PlayerMatchHeroics,
  type PlayerTeamOutcomeFilter,
  type PlayerTrailingAction,
} from '../utils/matchArchiveSearch';
import type {
  InspectorTarget,
  MatchesDatabase,
  StateFile,
} from '../types/gcff';

interface MatchSearcherTabProps {
  state: StateFile;
  matchesDb: MatchesDatabase | null;
  saveId?: string;
  years?: number[];
  clubLeagueLookup: Record<string, string>;
  onInspect: (target: InspectorTarget) => void;
  onAttachMatchesFile: (file: File) => void;
}

const PAGE_SIZE = 50;

const TEAM_OUTCOME_LABELS: Record<PlayerTeamOutcomeFilter, string> = {
  any: 'Any match result',
  won: 'Team won',
  comeback_win: 'Comeback win',
  lost: 'Lost match',
  heroic_loss_et_pens: 'Equalized / carried, lost in ET or Pens',
  lost_et_pens: 'Lost in ET or Pens',
  won_et_pens: 'Won in ET or Pens',
  drew: 'Drew match',
};

function formatSpotlightStat(p: PlayerMatchHeroics): string {
  const parts: string[] = [];
  if (p.goals > 0 && p.assists > 0) parts.push(`${p.goals}G ${p.assists}A`);
  else if (p.goals > 0) parts.push(`${p.goals}G`);
  else if (p.assists > 0) parts.push(`${p.assists}A`);

  if (p.equalizersScored >= 2) parts.push(`${p.equalizersScored} equalizers`);
  else if (p.equalizersScored === 1) parts.push('equalized');
  else if (p.goalsWhileTrailing > 0 && p.maxTeamDeficit >= 2) {
    parts.push(`down ${p.maxTeamDeficit}`);
  }

  if (p.teamGoals >= 2 && p.teamGoalShare >= 0.5) {
    parts.push(`${Math.round(p.teamGoalShare * 100)}% of goals`);
  }
  if (p.rating !== null) parts.push(`${p.rating.toFixed(1)} rtg`);
  return parts.join(' · ');
}

export function MatchSearcherTab({
  state,
  matchesDb,
  saveId,
  years = [],
  clubLeagueLookup,
  onInspect,
  onAttachMatchesFile,
}: MatchSearcherTabProps) {
  const currentYear = state.meta.year;
  const allAvailableYears = useMemo(() => {
    const set = new Set<number>(years);
    set.add(currentYear);
    return Array.from(set).sort((a, b) => a - b);
  }, [years, currentYear]);

  const hasMultiSeason = Boolean(saveId && allAvailableYears.length > 1);

  const [scopeMode, setScopeMode] = useState<MatchScopeMode>(() =>
    hasMultiSeason ? 'all_seasons' : 'current_season'
  );
  const [rangeFrom, setRangeFrom] = useState<number>(() => allAvailableYears[0] ?? currentYear);
  const [rangeTo, setRangeTo] = useState<number>(
    () => allAvailableYears[allAvailableYears.length - 1] ?? currentYear
  );

  // Sync year bounds when switching saves
  useEffect(() => {
    setRangeFrom(allAvailableYears[0] ?? currentYear);
    setRangeTo(allAvailableYears[allAvailableYears.length - 1] ?? currentYear);
  }, [saveId, allAvailableYears, currentYear]);

  const [query, setQuery] = useState<MatchSearchQuery>(() => buildPresetQuery('all_classics'));
  const deferredQuery = useDeferredValue(query);
  const [page, setPage] = useState(1);

  const [indexedMatches, setIndexedMatches] = useState<IndexedArchiveMatch[]>([]);
  const [scanning, setScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState<ArchiveScanProgress | null>(null);
  const [rescanNonce, setRescanNonce] = useState(0);
  const abortRef = useRef<AbortController | null>(null);

  const targetYears = useMemo(() => {
    if (scopeMode === 'current_season') return [currentYear];
    if (scopeMode === 'year_range') {
      const lo = Math.min(rangeFrom, rangeTo);
      const hi = Math.max(rangeFrom, rangeTo);
      const filtered = allAvailableYears.filter((y) => y >= lo && y <= hi);
      return filtered.length > 0 ? filtered : [currentYear];
    }
    return allAvailableYears;
  }, [scopeMode, rangeFrom, rangeTo, allAvailableYears, currentYear]);

  useEffect(() => {
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;

    setScanning(true);
    setScanProgress({
      scanned: 0,
      total: Math.max(1, targetYears.length),
      currentYear: targetYears[targetYears.length - 1] ?? currentYear,
      totalIndexed: 0,
      done: false,
    });

    loadArchiveMatchesForYears({
      saveId,
      targetYears,
      currentYear,
      currentMatchesDb: matchesDb,
      signal: ac.signal,
      onProgress: (prog, acc) => {
        if (ac.signal.aborted) return;
        setScanProgress(prog);
        setIndexedMatches(acc);
      },
    })
      .then((finalList) => {
        if (ac.signal.aborted) return;
        setIndexedMatches(finalList);
        setScanning(false);
      })
      .catch(() => {
        if (!ac.signal.aborted) {
          setScanning(false);
        }
      });

    return () => {
      ac.abort();
    };
  }, [saveId, targetYears, currentYear, matchesDb, rescanNonce]);

  // Autocomplete lists (base clubs/nations/players memoized from state; historical archive names merged once scan completes)
  const { baseTeams, basePlayers } = useMemo(() => {
    const teamSet = new Set<string>();
    const playerSet = new Set<string>();

    for (const lg of Object.values(state.players || {})) {
      for (const [cname, club] of Object.entries(lg.clubs || {})) {
        teamSet.add(cname);
        for (const p of club.players || []) playerSet.add(p.name);
      }
    }
    for (const n of NATIONAL_TEAMS_32) teamSet.add(n.name);
    for (const nat of Object.values(state.nations || {})) {
      teamSet.add(nat.name);
      for (const rp of nat.reserve_players || []) playerSet.add(rp.name);
    }
    for (const rp of state.retired_players || []) playerSet.add(rp.name);

    return { baseTeams: teamSet, basePlayers: playerSet };
  }, [state.players, state.nations, state.retired_players]);

  const { teamSuggestions, playerSuggestions } = useMemo(() => {
    const teamSet = new Set<string>(baseTeams);
    const playerSet = new Set<string>(basePlayers);
    if (!scanning) {
      for (const e of indexedMatches) {
        teamSet.add(e.home);
        teamSet.add(e.away);
        for (const pname of e.story.playerPerfMap.keys()) playerSet.add(pname);
      }
    }
    return {
      teamSuggestions: Array.from(teamSet).sort(),
      playerSuggestions: Array.from(playerSet).sort(),
    };
  }, [baseTeams, basePlayers, indexedMatches, scanning]);

  const visibleTeamOptions = useMemo(() => {
    const q = deferredQuery.teamQuery.trim().toLowerCase();
    if (!q) return teamSuggestions.slice(0, 60);
    const out: string[] = [];
    for (const name of teamSuggestions) {
      if (name.toLowerCase().includes(q)) {
        out.push(name);
        if (out.length >= 60) break;
      }
    }
    return out;
  }, [teamSuggestions, deferredQuery.teamQuery]);

  const visibleOppOptions = useMemo(() => {
    const q = deferredQuery.opponentQuery.trim().toLowerCase();
    if (!q) return teamSuggestions.slice(0, 60);
    const out: string[] = [];
    for (const name of teamSuggestions) {
      if (name.toLowerCase().includes(q)) {
        out.push(name);
        if (out.length >= 60) break;
      }
    }
    return out;
  }, [teamSuggestions, deferredQuery.opponentQuery]);

  const visiblePlayerOptions = useMemo(() => {
    const q = deferredQuery.playerCond.playerQuery.trim().toLowerCase();
    if (!q) return playerSuggestions.slice(0, 60);
    const out: string[] = [];
    for (const name of playerSuggestions) {
      if (name.toLowerCase().includes(q)) {
        out.push(name);
        if (out.length >= 60) break;
      }
    }
    return out;
  }, [playerSuggestions, deferredQuery.playerCond.playerQuery]);

  const searchHits = useMemo<MatchSearchHit[]>(() => {
    return evaluateMatchSearch(indexedMatches, deferredQuery, state, clubLeagueLookup);
  }, [indexedMatches, deferredQuery, state, clubLeagueLookup]);

  const totalPages = Math.max(1, Math.ceil(searchHits.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedHits = useMemo(
    () => searchHits.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [searchHits, safePage]
  );

  const playerCondActive = hasActivePlayerFilters(query.playerCond);

  const updateQuery = (patch: Partial<MatchSearchQuery>) => {
    setQuery((prev) => ({ ...prev, ...patch }));
    setPage(1);
  };

  const updatePlayerCond = (patch: Partial<PlayerConditionFilter>) => {
    setQuery((prev) => ({
      ...prev,
      playerCond: { ...prev.playerCond, ...patch },
    }));
    setPage(1);
  };

  const applyPreset = (presetId: MatchPresetId) => {
    const next = buildPresetQuery(presetId);
    // Preserve typed team / player names if user only wants to swap condition template, unless preset doesn't conflict? Keep team/opponent intact so you can switch presets for France or Messi!
    setQuery((prev) => ({
      ...next,
      teamQuery: prev.teamQuery,
      opponentQuery: prev.opponentQuery,
      competition: prev.competition,
      playerCond: {
        ...next.playerCond,
        playerQuery: prev.playerCond.playerQuery,
      },
    }));
    setPage(1);
  };

  const resetAllFilters = () => {
    setQuery(buildPresetQuery('all_classics'));
    setPage(1);
  };

  const handleExportCsv = () => {
    downloadCsvFile(
      `gcff_matches_archive_${currentYear}`,
      [
        'Season',
        'Competition',
        'Stage',
        'Home',
        'Score',
        'Away',
        'Pens',
        'ET',
        'Story',
        'Spotlight Player',
        'Spotlight Stats',
        'MOTM',
        'Total Goals',
        'xG',
      ],
      searchHits.slice(0, 2000).map((h) => [
        h.entry.year,
        h.entry.compLabel,
        h.entry.stage,
        h.entry.home,
        h.entry.match.sc,
        h.entry.away,
        h.entry.match.pens ? `${h.entry.match.pens.H}-${h.entry.match.pens.A}` : '',
        h.entry.story.wentET ? 'Yes' : 'No',
        h.entry.story.storyTags.join(' | '),
        h.spotlightPlayer?.name || '',
        h.spotlightPlayer ? formatSpotlightStat(h.spotlightPlayer) : '',
        h.entry.match.motm || '',
        h.entry.match.hg + h.entry.match.ag,
        `${(h.entry.match.xg?.[0] || 0).toFixed(2)} - ${(h.entry.match.xg?.[1] || 0).toFixed(2)}`,
      ])
    );
  };

  const toggleSort = (modeTarget: MatchSortMode, fallback?: MatchSortMode) => {
    updateQuery({
      sortBy: query.sortBy === modeTarget && fallback ? fallback : modeTarget,
    });
  };

  return (
    <div className="space-y-4">
      {/* Scope, Scan Status, Sort & Export Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#121824] px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-md border border-white/10 bg-[#0B0F17] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => {
                setScopeMode('all_seasons');
                setPage(1);
              }}
              className={`rounded px-2.5 py-1 font-medium whitespace-nowrap transition-colors ${
                scopeMode === 'all_seasons'
                  ? 'bg-amber-400 text-[#0B0F17] font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              All Seasons ({allAvailableYears.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setScopeMode('current_season');
                setPage(1);
              }}
              className={`rounded px-2.5 py-1 font-medium whitespace-nowrap transition-colors ${
                scopeMode === 'current_season'
                  ? 'bg-amber-400 text-[#0B0F17] font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Season {currentYear}
            </button>
            {allAvailableYears.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  setScopeMode('year_range');
                  setPage(1);
                }}
                className={`rounded px-2.5 py-1 font-medium whitespace-nowrap transition-colors ${
                  scopeMode === 'year_range'
                    ? 'bg-amber-400 text-[#0B0F17] font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Year Range
              </button>
            )}
          </div>

          {scopeMode === 'year_range' && allAvailableYears.length > 1 && (
            <div className="flex items-center gap-1.5 text-xs">
              <select
                value={rangeFrom}
                onChange={(e) => {
                  setRangeFrom(Number(e.target.value));
                  setPage(1);
                }}
                aria-label="From season year"
                className="rounded-md border border-white/10 bg-[#0B0F17] px-2 py-1 font-mono text-xs text-slate-200 tabular-nums focus:border-amber-400 focus:outline-none"
              >
                {allAvailableYears.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
              <span className="text-slate-500">to</span>
              <select
                value={rangeTo}
                onChange={(e) => {
                  setRangeTo(Number(e.target.value));
                  setPage(1);
                }}
                aria-label="To season year"
                className="rounded-md border border-white/10 bg-[#0B0F17] px-2 py-1 font-mono text-xs text-slate-200 tabular-nums focus:border-amber-400 focus:outline-none"
              >
                {allAvailableYears.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          )}

          {scanning && scanProgress ? (
            <div className="flex items-center gap-2 text-xs text-amber-300">
              <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
              <span className="font-mono tabular-nums">
                Scanning {scanProgress.scanned}/{scanProgress.total} seasons ({scanProgress.currentYear}) ·{' '}
                {indexedMatches.length.toLocaleString()} indexed
              </span>
              <button
                type="button"
                onClick={() => {
                  abortRef.current?.abort();
                  setScanning(false);
                }}
                className="inline-flex items-center gap-1 rounded border border-white/15 px-2 py-0.5 text-[11px] text-slate-200 hover:bg-white/10 whitespace-nowrap"
              >
                <Square className="h-2.5 w-2.5" />
                Stop
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs text-slate-400 font-mono tabular-nums">
              <span>
                {searchHits.length.toLocaleString()} matches found across{' '}
                {indexedMatches.length.toLocaleString()} archived games
              </span>
              {allAvailableYears.length > 1 && (
                <button
                  type="button"
                  onClick={() => setRescanNonce((n) => n + 1)}
                  className="text-slate-400 hover:text-amber-300 underline font-sans"
                >
                  Refresh
                </button>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="match-sort-select" className="text-xs text-slate-400 whitespace-nowrap">
            Rank by
          </label>
          <select
            id="match-sort-select"
            value={query.sortBy}
            onChange={(e) => updateQuery({ sortBy: e.target.value as MatchSortMode })}
            className="rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
          >
            <option value="classic_score">Golden Classics (Comebacks &amp; Drama)</option>
            <option value="comeback_depth">Biggest Comeback</option>
            <option value="late_drama">Latest Drama (80'+ / ET)</option>
            <option value="player_impact">Player Heroics / Carry</option>
            <option value="total_goals">Most Goals</option>
            <option value="margin_asc">Closest Margin</option>
            <option value="total_xg">Highest xG</option>
            <option value="season_desc">Newest Season First</option>
            <option value="season_asc">Oldest Season First</option>
          </select>

          <button
            type="button"
            onClick={resetAllFilters}
            className="inline-flex items-center gap-1 rounded-md border border-white/10 px-2.5 py-1.5 text-xs text-slate-300 hover:border-amber-400/40 hover:text-amber-300 whitespace-nowrap"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </button>

          {searchHits.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/[0.08] whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          )}
        </div>
      </div>

      {/* Golden Archetype Presets Strip */}
      <div className="flex flex-wrap items-center gap-1.5">
        {MATCH_PRESET_META.map((preset) => (
          <button
            key={preset.id}
            type="button"
            title={preset.hint}
            onClick={() => applyPreset(preset.id)}
            className={`rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              query.presetId === preset.id
                ? 'bg-amber-400 text-[#0B0F17] font-semibold'
                : 'border border-white/10 bg-[#121824] text-slate-300 hover:border-amber-400/40 hover:text-white'
            }`}
          >
            {preset.label}
          </button>
        ))}
      </div>

      {/* Composable Search Workspace (Single flat panel with hairline dividers) */}
      <div className="rounded-lg border border-white/10 bg-[#121824] divide-y divide-white/10">
        {/* Section 1: Teams, Competition & Stage */}
        <div className="p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-200">
              Clubs, Nations, Competitions &amp; Stages
            </span>
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={query.includeFriendlies}
                onChange={(e) => updateQuery({ includeFriendlies: e.target.checked })}
                className="rounded border-white/20 bg-[#0B0F17] accent-amber-400"
              />
              Include Friendlies
            </label>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                list="gcff-match-teams-list"
                value={query.teamQuery}
                onChange={(e) => updateQuery({ teamQuery: e.target.value })}
                placeholder="Club or Nation (e.g. France)"
                aria-label="Team or nation"
                className="w-full rounded-md border border-white/10 bg-[#0B0F17] py-1.5 pl-8 pr-7 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
              {query.teamQuery && (
                <button
                  type="button"
                  onClick={() => updateQuery({ teamQuery: '' })}
                  aria-label="Clear team filter"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            <div className="relative">
              <input
                type="text"
                list="gcff-match-opp-list"
                value={query.opponentQuery}
                onChange={(e) => updateQuery({ opponentQuery: e.target.value })}
                placeholder="Opponent (e.g. Argentina)"
                aria-label="Opponent club or nation"
                className="w-full rounded-md border border-white/10 bg-[#0B0F17] py-1.5 px-2.5 pr-7 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
              {query.opponentQuery && (
                <button
                  type="button"
                  onClick={() => updateQuery({ opponentQuery: '' })}
                  aria-label="Clear opponent filter"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            <select
              value={query.competition}
              onChange={(e) => updateQuery({ competition: e.target.value as MatchCompFilter })}
              aria-label="Filter by competition"
              className="rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
            >
              <option value="ALL">All Competitions</option>
              <option value="world_cup">FIFA World Cup</option>
              <option value="champions">Champions Cup</option>
              <option value="cup">Club World Cup</option>
              <option value="nations_league">European Nations League</option>
              <option value="allover_league">Allover World League</option>
              <option value="domestic_cup">Domestic Cups</option>
              <option value="league">Domestic Leagues</option>
              <option value="second_champions">2nd Champions Cup</option>
              <option value="custom">Custom Cups</option>
              <option value="friendly">Friendlies</option>
            </select>

            <select
              value={query.tier}
              onChange={(e) => updateQuery({ tier: e.target.value as MatchSearchQuery['tier'] })}
              aria-label="Filter by tier"
              className="rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
            >
              <option value="ALL">All Tiers &amp; Intl</option>
              <option value="1">Tier 1 Clubs</option>
              <option value="2">Tier 2 Clubs</option>
              <option value="INTL">International</option>
            </select>

            <select
              value={query.stageMode}
              onChange={(e) =>
                updateQuery({ stageMode: e.target.value as MatchSearchQuery['stageMode'] })
              }
              aria-label="Filter by competition stage"
              className="rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
            >
              <option value="ALL">All Stages</option>
              <option value="FINAL">Finals Only</option>
              <option value="SF">Semifinals</option>
              <option value="KO_ONLY">All Knockout Rounds</option>
              <option value="GROUP_ONLY">League &amp; Group Stage</option>
            </select>

            <input
              type="text"
              value={query.stageText}
              onChange={(e) => updateQuery({ stageText: e.target.value })}
              placeholder="Stage / League (QF, EPL...)"
              aria-label="Custom stage or league code"
              className="rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </div>
        </div>

        {/* Section 2: Player Performance & Conditional Situations */}
        <div className="p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-200">
              Player Performance &amp; Match Situation Conditions
            </span>
            <span className="text-[11px] text-slate-400">
              Leave Player blank to discover any player across history who pulled off these conditions
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
            <div className="relative lg:col-span-2">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-amber-400/80" />
              <input
                type="text"
                list="gcff-match-players-list"
                value={query.playerCond.playerQuery}
                onChange={(e) => updatePlayerCond({ playerQuery: e.target.value })}
                placeholder="Specific Player (or leave empty for Any Player)"
                aria-label="Specific player name"
                className="w-full rounded-md border border-white/10 bg-[#0B0F17] py-1.5 pl-8 pr-7 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
              {query.playerCond.playerQuery && (
                <button
                  type="button"
                  onClick={() => updatePlayerCond({ playerQuery: '' })}
                  aria-label="Clear player filter"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            <select
              value={query.playerCond.minGoals}
              onChange={(e) => updatePlayerCond({ minGoals: Number(e.target.value) })}
              aria-label="Minimum player goals"
              className="rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
            >
              <option value={0}>Player Goals: Any</option>
              <option value={1}>Scored 1+ Goal</option>
              <option value={2}>Scored 2+ Goals</option>
              <option value={3}>Scored 3+ (Hat-trick)</option>
              <option value={4}>Scored 4+ Goals</option>
            </select>

            <select
              value={query.playerCond.minAssists}
              onChange={(e) => updatePlayerCond({ minAssists: Number(e.target.value) })}
              aria-label="Minimum player assists"
              className="rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
            >
              <option value={0}>Player Assists: Any</option>
              <option value={1}>1+ Assist</option>
              <option value={2}>2+ Assists</option>
              <option value={3}>3+ Assists</option>
            </select>

            <select
              value={query.playerCond.minRating}
              onChange={(e) => updatePlayerCond({ minRating: Number(e.target.value) })}
              aria-label="Minimum match rating"
              className="rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
            >
              <option value={0}>Min Rating: Any</option>
              <option value={8.0}>Rating 8.0+</option>
              <option value={8.5}>Rating 8.5+</option>
              <option value={9.0}>Rating 9.0+</option>
              <option value={9.5}>Rating 9.5+</option>
            </select>

            <select
              value={query.playerCond.carryMode}
              onChange={(e) =>
                updatePlayerCond({ carryMode: e.target.value as PlayerCarryFilter })
              }
              aria-label="Team carry condition"
              className="rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
            >
              <option value="any">Carry: Any share</option>
              <option value="carry_50_goals">Carrying team (50%+ goals, min 2G)</option>
              <option value="heavy_carry_65_ga">Heavy carry (65%+ G+A, min 3)</option>
              <option value="all_team_goals">Scored 100% of team goals (2+)</option>
            </select>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
            <select
              value={query.playerCond.minTeamTrailing}
              onChange={(e) => updatePlayerCond({ minTeamTrailing: Number(e.target.value) })}
              aria-label="Minimum trailing deficit"
              className="rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
            >
              <option value={0}>Deficit Faced: Any</option>
              <option value={1}>Team trailed by 1+ goal</option>
              <option value={2}>Team trailed by 2+ goals</option>
              <option value={3}>Team trailed by 3+ goals</option>
            </select>

            <select
              value={query.playerCond.trailingAction}
              onChange={(e) =>
                updatePlayerCond({ trailingAction: e.target.value as PlayerTrailingAction })
              }
              aria-label="Player comeback action"
              className="rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
            >
              <option value="any">Goal Situation: Any</option>
              <option value="scored_while_trailing">Scored while team was trailing</option>
              <option value="scored_equalizer">Scored an equalizer</option>
              <option value="scored_2_while_trailing_or_eq">
                Scored 2+ from behind / to equalize
              </option>
              <option value="late_goal">Scored late (80'+ or ET)</option>
              <option value="scored_winner">Scored match-winning goal</option>
            </select>

            <select
              value={query.playerCond.teamOutcome}
              onChange={(e) =>
                updatePlayerCond({ teamOutcome: e.target.value as PlayerTeamOutcomeFilter })
              }
              aria-label="Player team result"
              className="rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
            >
              {Object.entries(TEAM_OUTCOME_LABELS).map(([k, lbl]) => (
                <option key={k} value={k}>
                  Result: {lbl}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-3 px-1 lg:col-span-2">
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={query.playerCond.motmOnly}
                  onChange={(e) => updatePlayerCond({ motmOnly: e.target.checked })}
                  className="rounded border-white/20 bg-[#0B0F17] accent-amber-400"
                />
                MOTM Winner
              </label>
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={query.playerCond.spectacleGoalOnly}
                  onChange={(e) => updatePlayerCond({ spectacleGoalOnly: e.target.checked })}
                  className="rounded border-white/20 bg-[#0B0F17] accent-amber-400"
                />
                Scored Spectacle Goal
              </label>
            </div>
          </div>
        </div>

        {/* Section 3: Match Drama & Scoreline Guards */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={query.storyFilter}
              onChange={(e) => updateQuery({ storyFilter: e.target.value as MatchStoryFilter })}
              aria-label="Match story pattern"
              className="rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
            >
              <option value="ALL">Story Pattern: Any</option>
              <option value="comeback_any">Any Comeback (Win or Equalized from behind)</option>
              <option value="comeback_win">Comeback Win</option>
              <option value="crazy_comeback_2">Crazy Comeback (2+ Down)</option>
              <option value="lead_swings">2+ Lead Swings</option>
              <option value="late_drama">Late Winner / Equalizer (80'+ or ET)</option>
              <option value="et_or_pens">Went to Extra Time or Penalties</option>
              <option value="pens_only">Penalty Shootouts Only</option>
              <option value="high_scoring_close">High-Scoring Close Game (5+G, Margin &le; 2)</option>
              <option value="red_card_drama">10-Man Resilience (Red Card Win/Draw)</option>
              <option value="xg_heist">xG Smash-and-Grab</option>
              <option value="hattrick">Hat-Trick Scored</option>
            </select>

            <select
              value={query.minComeback}
              onChange={(e) => updateQuery({ minComeback: Number(e.target.value) })}
              aria-label="Minimum comeback deficit"
              className="rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
            >
              <option value={0}>Comeback Size: Any</option>
              <option value={1}>1+ Goal Deficit Recovered</option>
              <option value={2}>2+ Goal Deficit Recovered</option>
              <option value={3}>3+ Goal Deficit Recovered</option>
            </select>

            <input
              type="number"
              min={0}
              placeholder="Min Goals"
              value={query.minGoals ?? ''}
              onChange={(e) =>
                updateQuery({ minGoals: e.target.value.trim() ? Number(e.target.value) : null })
              }
              className="w-24 rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 font-mono text-xs text-slate-100 placeholder:text-slate-500 tabular-nums focus:border-amber-400 focus:outline-none"
            />

            <input
              type="number"
              min={0}
              placeholder="Max Margin"
              value={query.maxMargin ?? ''}
              onChange={(e) =>
                updateQuery({ maxMargin: e.target.value.trim() ? Number(e.target.value) : null })
              }
              title="Cap goal margin to exclude one-sided blowouts (e.g. 2)"
              className="w-26 rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 font-mono text-xs text-slate-100 placeholder:text-slate-500 tabular-nums focus:border-amber-400 focus:outline-none"
            />
          </div>

          <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer whitespace-nowrap">
            <input
              type="checkbox"
              checked={query.excludeBlowouts}
              onChange={(e) => updateQuery({ excludeBlowouts: e.target.checked })}
              className="rounded border-white/20 bg-[#0B0F17] accent-amber-400"
            />
            Exclude 1-Sided Blowouts
          </label>
        </div>
      </div>

      {/* Autocomplete Datalists (capped to 60 filtered options to avoid DOM bloat) */}
      <datalist id="gcff-match-teams-list">
        {visibleTeamOptions.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      <datalist id="gcff-match-opp-list">
        {visibleOppOptions.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      <datalist id="gcff-match-players-list">
        {visiblePlayerOptions.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>

      {/* Results Table or Empty/Upload Notice */}
      {!matchesDb && scopeMode === 'current_season' ? (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-white/10 bg-[#121824] px-5 py-6">
          <div>
            <div className="text-sm font-semibold text-slate-200">
              No match database loaded for Season {currentYear}
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Switch scope to All Seasons to inspect past seasons, or attach{' '}
              <code className="font-mono text-slate-200">db_matches_{currentYear}.json</code>.
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-white/15 bg-white/[0.06] px-3.5 py-2 text-xs font-medium text-slate-100 hover:bg-white/[0.1] whitespace-nowrap shrink-0">
            <Upload className="h-3.5 w-3.5" />
            Attach db_matches_{currentYear}.json
            <input
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onAttachMatchesFile(f);
              }}
            />
          </label>
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-white/10 bg-[#121824]">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 bg-white/[0.02]">
                  <th className="px-3 py-2.5 font-medium text-slate-400">
                    <button
                      type="button"
                      onClick={() => toggleSort('season_desc', 'season_asc')}
                      className="inline-flex items-center gap-1 hover:text-amber-300 whitespace-nowrap"
                    >
                      Season · Stage
                      {query.sortBy === 'season_desc' && <ArrowDown className="h-3 w-3 text-amber-400" />}
                      {query.sortBy === 'season_asc' && <ArrowUp className="h-3 w-3 text-amber-400" />}
                    </button>
                  </th>
                  <th className="px-3 py-2.5 text-right font-medium text-slate-400">Home</th>
                  <th className="px-3 py-2.5 text-center font-medium text-slate-400">Score</th>
                  <th className="px-3 py-2.5 font-medium text-slate-400">Away</th>
                  <th className="px-3 py-2.5 font-medium text-slate-400">
                    <button
                      type="button"
                      onClick={() => toggleSort('comeback_depth', 'classic_score')}
                      className="inline-flex items-center gap-1 hover:text-amber-300 whitespace-nowrap"
                    >
                      Match Story
                      {query.sortBy === 'comeback_depth' && (
                        <ArrowDown className="h-3 w-3 text-amber-400" />
                      )}
                    </button>
                  </th>
                  <th className="px-3 py-2.5 font-medium text-slate-400">
                    <button
                      type="button"
                      onClick={() => toggleSort('player_impact', 'classic_score')}
                      className="inline-flex items-center gap-1 hover:text-amber-300 whitespace-nowrap"
                    >
                      {playerCondActive ? 'Matched Player' : 'Spotlight / MOTM'}
                      {query.sortBy === 'player_impact' && (
                        <ArrowDown className="h-3 w-3 text-amber-400" />
                      )}
                    </button>
                  </th>
                  <th className="px-3 py-2.5 text-right font-medium text-slate-400">
                    <button
                      type="button"
                      onClick={() => toggleSort('total_xg', 'classic_score')}
                      className="inline-flex items-center gap-1 hover:text-amber-300 whitespace-nowrap"
                    >
                      xG
                      {query.sortBy === 'total_xg' && <ArrowDown className="h-3 w-3 text-amber-400" />}
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {pagedHits.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-12 text-center text-xs text-slate-400 space-y-3">
                      <div>
                        {scanning
                          ? 'Scanning saved seasons for matching fixtures...'
                          : 'No archived matches matched every active condition.'}
                      </div>
                      {!scanning && (
                        <button
                          type="button"
                          onClick={resetAllFilters}
                          className="rounded-md border border-amber-400/40 bg-amber-400/10 px-3 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-400/20"
                        >
                          Reset to All Golden Classics
                        </button>
                      )}
                    </td>
                  </tr>
                ) : (
                  pagedHits.map(({ entry: e, spotlightPlayer }) => {
                    const m = e.match;
                    const homeIsNation = e.isInternational || isNationalTeamName(e.home, state);
                    const awayIsNation = e.isInternational || isNationalTeamName(e.away, state);
                    const hLg = clubLeagueLookup[e.home];
                    const aLg = clubLeagueLookup[e.away];
                    const hasXg = (m.xg?.[0] || 0) + (m.xg?.[1] || 0) > 0;

                    return (
                      <tr
                        key={e.key}
                        onClick={() =>
                          onInspect({
                            kind: 'match',
                            match: m,
                            title: `${e.year} · ${e.compLabel} · ${e.stage}`,
                            subtitle: m.motm ? `MOTM: ${m.motm}` : undefined,
                          })
                        }
                        className="cursor-pointer hover:bg-white/[0.04] transition-colors"
                      >
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <span className="font-mono font-semibold text-slate-200 tabular-nums">
                            {e.year}
                          </span>
                          <span className="mx-1.5 text-slate-600">·</span>
                          <span
                            className={`font-medium ${
                              e.compKind === 'champions' || e.compKind === 'world_cup'
                                ? 'text-amber-400'
                                : e.compKind === 'domestic_cup'
                                ? 'text-amber-300'
                                : e.compKind === 'cup' || e.compKind === 'allover_league'
                                ? 'text-emerald-400'
                                : e.compKind === 'second_champions' || e.compKind === 'nations_league'
                                ? 'text-sky-300'
                                : e.compKind === 'custom'
                                ? 'text-violet-300'
                                : e.compKind === 'friendly'
                                ? 'text-slate-400'
                                : 'text-sky-400'
                            }`}
                          >
                            {e.compLabel}
                          </span>
                          <span className="mx-1.5 text-slate-600">·</span>
                          <span className="text-slate-300">{e.stage}</span>
                        </td>

                        <td className="px-3 py-2.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={(ev) => {
                              ev.stopPropagation();
                              if (homeIsNation) {
                                onInspect({ kind: 'nation', name: e.home });
                              } else {
                                onInspect({ kind: 'club', name: e.home, league: hLg });
                              }
                            }}
                            className={`inline-flex items-center gap-1.5 hover:text-amber-400 hover:underline ${
                              e.story.winnerSide === 'H'
                                ? 'font-semibold text-slate-100'
                                : 'text-slate-300'
                            }`}
                          >
                            {homeIsNation && <NationFlag nation={e.home} size="xs" />}
                            <span>{e.home}</span>
                          </button>
                          {!homeIsNation && e.compKind !== 'league' && hLg && (
                            <span className="ml-1.5 font-mono text-[11px] text-slate-500">
                              {hLg}·T{getLeagueTier(hLg, state.players?.[hLg])}
                            </span>
                          )}
                        </td>

                        <td className="px-3 py-2.5 text-center whitespace-nowrap">
                          <span className="inline-block rounded border border-white/10 bg-[#0B0F17] px-2.5 py-0.5 font-mono font-bold text-amber-400 tabular-nums">
                            {m.sc}
                          </span>
                          {(m.pens || e.story.decidedInET) && (
                            <div className="mt-0.5 font-mono text-[10px] text-slate-400 tabular-nums">
                              {m.pens ? `(${m.pens.H}–${m.pens.A} P)` : 'AET'}
                            </div>
                          )}
                        </td>

                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={(ev) => {
                              ev.stopPropagation();
                              if (awayIsNation) {
                                onInspect({ kind: 'nation', name: e.away });
                              } else {
                                onInspect({ kind: 'club', name: e.away, league: aLg });
                              }
                            }}
                            className={`inline-flex items-center gap-1.5 hover:text-amber-400 hover:underline ${
                              e.story.winnerSide === 'A'
                                ? 'font-semibold text-slate-100'
                                : 'text-slate-300'
                            }`}
                          >
                            {awayIsNation && <NationFlag nation={e.away} size="xs" />}
                            <span>{e.away}</span>
                          </button>
                          {!awayIsNation && e.compKind !== 'league' && aLg && (
                            <span className="ml-1.5 font-mono text-[11px] text-slate-500">
                              {aLg}·T{getLeagueTier(aLg, state.players?.[aLg])}
                            </span>
                          )}
                        </td>

                        <td className="px-3 py-2.5 text-slate-300">
                          {e.story.storyTags.length > 0 ? (
                            <span className="text-[11px] text-slate-200">
                              {e.story.storyTags.join(' · ')}
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-500">—</span>
                          )}
                        </td>

                        <td className="px-3 py-2.5 text-xs">
                          {spotlightPlayer ? (
                            <div className="flex flex-wrap items-center gap-x-1.5">
                              <button
                                type="button"
                                onClick={(ev) => {
                                  ev.stopPropagation();
                                  onInspect({ kind: 'player', name: spotlightPlayer.name });
                                }}
                                className="font-medium text-amber-400 hover:underline"
                              >
                                {spotlightPlayer.name}
                              </button>
                              <span className="font-mono text-[11px] text-emerald-400 tabular-nums">
                                {formatSpotlightStat(spotlightPlayer)}
                              </span>
                            </div>
                          ) : (
                            <span className="text-slate-500">—</span>
                          )}
                        </td>

                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-emerald-400 whitespace-nowrap">
                          {hasXg ? `${m.xg[0].toFixed(2)} – ${m.xg[1].toFixed(2)}` : '—'}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {searchHits.length > PAGE_SIZE && (
            <div className="flex items-center justify-between border-t border-white/10 px-4 py-2.5 text-xs text-slate-400">
              <span className="font-mono tabular-nums">
                Showing {(safePage - 1) * PAGE_SIZE + 1}–
                {Math.min(safePage * PAGE_SIZE, searchHits.length)} of{' '}
                {searchHits.length.toLocaleString()} matches
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded border border-white/10 px-2.5 py-1 text-slate-200 hover:bg-white/10 disabled:opacity-35"
                >
                  Prev
                </button>
                <span className="font-mono tabular-nums px-1.5 text-slate-300">
                  {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded border border-white/10 px-2.5 py-1 text-slate-200 hover:bg-white/10 disabled:opacity-35"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
