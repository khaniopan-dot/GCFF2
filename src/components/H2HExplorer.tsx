import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowLeftRight, CheckCircle2, ChevronDown, Play, Search, Square, X } from 'lucide-react';
import { formatMarketValue } from '../engine/generator';
import { NATIONAL_TEAMS_32 } from '../engine/constants';
import type {
  InspectorTarget,
  MatchesDatabase,
  StateFile,
  YearbookDigest,
} from '../types/gcff';
import { resolveNationalTeamState } from '../utils/nationHelpers';
import { NationFlag } from './common/NationFlag';
import {
  buildAllPlayersCatalog,
  computeGlobalClubRankings,
  getPlayerPositionalRanks,
  scanClubH2H,
  scanNationH2H,
  scanPlayerH2H,
  type ClubH2HResult,
  type GlobalClubRankRow,
  type PlayerCatalogItem,
  type PlayerH2HResult,
} from '../utils/worldAnalytics';

interface SearchableEntityInputProps<T> {
  label: string;
  accentClass: string;
  items: T[];
  value: string;
  onSelect: (value: string) => void;
  getKey: (item: T) => string;
  getValue: (item: T) => string;
  getSearchFields: (item: T) => string[];
  renderRow: (item: T, isSelected: boolean) => ReactNode;
  selectedSummary?: ReactNode;
  placeholder: string;
}

function SearchableEntityInput<T>({
  label,
  accentClass,
  items,
  value,
  onSelect,
  getKey,
  getValue,
  getSearchFields,
  renderRow,
  selectedSummary,
  placeholder,
}: SearchableEntityInputProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const [query, setQuery] = useState(value);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(0);

  // Sync display text when external selection changes (Swap, deep-link, world reload)
  useEffect(() => {
    setQuery(value);
    setEditing(false);
  }, [value]);

  // Close on click outside
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setEditing(false);
        setQuery(value);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [value]);

  const { matches, totalMatches } = useMemo(() => {
    const raw = editing ? query.trim().toLowerCase() : '';
    if (!raw) {
      return { matches: items.slice(0, 80), totalMatches: items.length };
    }

    const tokens = raw.split(/\s+/).filter(Boolean);
    const scored: { item: T; score: number }[] = [];

    for (const item of items) {
      const fields = getSearchFields(item).map((f) => f.toLowerCase());
      const primary = fields[0] || '';
      const combined = fields.join(' ');
      if (!tokens.every((tok) => combined.includes(tok))) continue;

      let score = 0;
      if (primary === raw) score = 100;
      else if (primary.startsWith(raw)) score = 80;
      else if (primary.includes(` ${raw}`)) score = 60;
      else if (primary.includes(raw)) score = 45;
      else score = 20;

      scored.push({ item, score });
    }

    scored.sort((a, b) => b.score - a.score);
    return {
      matches: scored.slice(0, 80).map((s) => s.item),
      totalMatches: scored.length,
    };
  }, [items, editing, query, getSearchFields]);

  useEffect(() => {
    setHighlightIdx(0);
  }, [query, open]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const el = listRef.current.children[highlightIdx] as HTMLElement | undefined;
    if (el) el.scrollIntoView({ block: 'nearest' });
  }, [highlightIdx, open]);

  const commitSelection = (item: T) => {
    const nextVal = getValue(item);
    onSelect(nextVal);
    setQuery(nextVal);
    setEditing(false);
    setOpen(false);
    inputRef.current?.blur();
  };

  return (
    <div ref={containerRef} className="relative rounded-lg border border-white/10 bg-[#121824] p-4 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className={`text-[11px] font-semibold uppercase tracking-wider ${accentClass}`}>
          {label}
        </span>
        {selectedSummary && (
          <span className="truncate text-[11px] font-mono text-slate-400">
            {selectedSummary}
          </span>
        )}
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          value={query}
          placeholder={placeholder}
          onFocus={(e) => {
            setOpen(true);
            e.currentTarget.select();
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setEditing(true);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              if (!open) setOpen(true);
              else setHighlightIdx((idx) => (matches.length ? (idx + 1) % matches.length : 0));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              if (!open) setOpen(true);
              else setHighlightIdx((idx) => (matches.length ? (idx - 1 + matches.length) % matches.length : 0));
            } else if (e.key === 'Enter') {
              if (open && matches[highlightIdx]) {
                e.preventDefault();
                commitSelection(matches[highlightIdx]);
              }
            } else if (e.key === 'Escape') {
              e.preventDefault();
              setOpen(false);
              setEditing(false);
              setQuery(value);
              inputRef.current?.blur();
            }
          }}
          className="w-full rounded-md border border-white/15 bg-[#0B0F17] py-2 pl-9 pr-14 text-sm font-semibold text-slate-100 placeholder:font-normal placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
        />

        <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1">
          {query && (
            <button
              type="button"
              tabIndex={-1}
              aria-label={`Clear ${label}`}
              onClick={() => {
                setQuery('');
                setEditing(true);
                setOpen(true);
                inputRef.current?.focus();
              }}
              className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            tabIndex={-1}
            aria-label={`Toggle ${label} list`}
            onClick={() => {
              if (open) {
                setOpen(false);
                setEditing(false);
                setQuery(value);
              } else {
                setEditing(false);
                setOpen(true);
                inputRef.current?.focus();
              }
            }}
            className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-slate-200"
          >
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
          </button>
        </div>

        {open && (
          <div className="absolute left-0 right-0 top-full z-30 mt-1.5 overflow-hidden rounded-md border border-white/15 bg-[#0B0F17] shadow-2xl">
            <div ref={listRef} role="listbox" className="max-h-72 overflow-y-auto divide-y divide-white/5">
              {matches.length === 0 ? (
                <div className="px-3 py-4 text-center text-xs text-slate-500">
                  No matches found in database for &ldquo;{query}&rdquo;.
                </div>
              ) : (
                matches.map((item, idx) => {
                  const selected = getValue(item) === value;
                  const active = idx === highlightIdx;
                  return (
                    <button
                      key={getKey(item)}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onMouseEnter={() => setHighlightIdx(idx)}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        commitSelection(item);
                      }}
                      className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors ${
                        active
                          ? 'bg-amber-400/15 text-slate-100'
                          : selected
                          ? 'bg-white/[0.05] text-slate-100'
                          : 'text-slate-300 hover:bg-white/[0.04]'
                      }`}
                    >
                      {renderRow(item, selected)}
                    </button>
                  );
                })
              )}
            </div>
            <div className="flex items-center justify-between border-t border-white/10 bg-[#121824] px-3 py-1.5 text-[10px] font-mono text-slate-400">
              <span>
                {totalMatches > matches.length
                  ? `Showing top ${matches.length} of ${totalMatches} matches`
                  : `${totalMatches} in database`}
              </span>
              <span>↑↓ navigate · Enter select · Esc cancel</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

interface ScanControlBarProps {
  state: 'idle' | 'scanning' | 'paused' | 'done';
  progress: { scanned: number; total: number; found: number; currentYear: number } | null;
  matchesCount: number;
  totalYears: number;
  onStop: () => void;
  onResume: () => void;
}

function ScanControlBar({
  state,
  progress,
  matchesCount,
  totalYears,
  onStop,
  onResume,
}: ScanControlBarProps) {
  const total = progress?.total || totalYears || 1;
  const scanned = progress?.scanned || 0;
  const pct = Math.min(100, Math.round((scanned / total) * 100));

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#0B0F17] px-4 py-3 text-xs">
        <div className="flex items-center gap-3">
          {state === 'scanning' ? (
            <div className="flex items-center gap-2 text-amber-400">
              <span className="relative flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-75"></span>
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-amber-500"></span>
              </span>
              <span className="font-semibold">
                Scanning Season {progress?.currentYear || ''} ({scanned} / {total} seasons · {pct}%)
              </span>
            </div>
          ) : state === 'paused' ? (
            <div className="flex items-center gap-2 text-amber-300">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-400"></span>
              <span className="font-medium">
                Scan stopped at season {scanned} of {total}. Showing {matchesCount} matches found so far.
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span className="font-medium text-slate-300">
                {scanned > 0 ? `Scanned ${scanned} seasons · ${matchesCount} direct meetings found` : `${total} seasons archive available`}
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          {state === 'scanning' ? (
            <button
              type="button"
              onClick={onStop}
              className="inline-flex items-center gap-1.5 rounded-md border border-red-500/40 bg-red-500/15 px-3 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-500/25 transition-colors"
              title="Stop background season scanning"
            >
              <Square className="h-3 w-3 fill-current" />
              Stop Scan
            </button>
          ) : (
            <button
              type="button"
              onClick={onResume}
              className="inline-flex items-center gap-1.5 rounded-md border border-amber-400/40 bg-amber-400/15 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-400/25 transition-colors"
              title={state === 'paused' ? 'Resume scan across remaining seasons' : 'Re-scan all seasons'}
            >
              <Play className="h-3 w-3 fill-current" />
              {state === 'paused' ? 'Resume / Complete Scan' : 'Re-scan All Seasons'}
            </button>
          )}
        </div>
      </div>

      {state === 'scanning' && (
        <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full bg-amber-400 transition-all duration-150"
            style={{ width: `${pct}%` }}
          />
        </div>
      )}
    </div>
  );
}

interface NationRankOption {
  rank: number;
  name: string;
  code: string;
  confederation: string;
  domesticLeague: string | null;
  points: number;
  division: string | null;
  style: string;
  manager: string;
  morale: number;
  worldCupTitles: number;
  worldCupFinals: number;
  nationsLeagueTitles: number;
  alloverLeagueTitles: number;
}

interface H2HExplorerProps {
  state: StateFile;
  matchesDb: MatchesDatabase | null;
  digest: YearbookDigest;
  saveId?: string;
  years?: number[];
  initialH2H?: { mode: 'club' | 'player' | 'nation'; entityA: string; entityB?: string } | null;
  onInspect: (t: InspectorTarget) => void;
}

export function H2HExplorer({
  state,
  matchesDb,
  digest,
  saveId,
  years = [],
  initialH2H,
  onInspect,
}: H2HExplorerProps) {
  const [mode, setMode] = useState<'club' | 'player' | 'nation'>(initialH2H?.mode || 'club');

  const clubRankings = useMemo(
    () => computeGlobalClubRankings(state, digest),
    [state, digest]
  );
  const playerCatalog = useMemo(() => buildAllPlayersCatalog(state), [state]);
  const nationRankings = useMemo<NationRankOption[]>(() => {
    const list = NATIONAL_TEAMS_32.map((spec) => {
      const nat = resolveNationalTeamState(spec.name, state)!;
      return {
        rank: nat.world_rank,
        name: nat.name,
        code: nat.code,
        confederation: nat.confederation,
        domesticLeague: nat.domesticLeague || null,
        points: nat.ranking_points,
        division: nat.confederation === 'Europe' ? nat.nations_league_division || null : null,
        style: nat.playing_style,
        manager: nat.manager?.name || 'National Coach',
        morale: nat.morale ?? 75,
        worldCupTitles: nat.trophies?.world_cup_titles || 0,
        worldCupFinals: nat.trophies?.world_cup_finals || 0,
        nationsLeagueTitles: nat.trophies?.nations_league_titles || 0,
        alloverLeagueTitles: nat.trophies?.allover_league_titles || 0,
      };
    });
    list.sort((a, b) => a.rank - b.rank || b.points - a.points);
    return list;
  }, [state]);

  // Selection states
  const [clubA, setClubA] = useState<string>(
    initialH2H?.mode === 'club' && initialH2H.entityA
      ? initialH2H.entityA
      : clubRankings[0]?.name || ''
  );
  const [clubB, setClubB] = useState<string>(
    initialH2H?.mode === 'club' && initialH2H.entityB
      ? initialH2H.entityB
      : clubRankings[1]?.name || ''
  );

  const [playerA, setPlayerA] = useState<string>(
    initialH2H?.mode === 'player' && initialH2H.entityA
      ? initialH2H.entityA
      : playerCatalog[0]?.name || ''
  );
  const [playerB, setPlayerB] = useState<string>(
    initialH2H?.mode === 'player' && initialH2H.entityB
      ? initialH2H.entityB
      : playerCatalog[1]?.name || ''
  );

  const [nationA, setNationA] = useState<string>(
    initialH2H?.mode === 'nation' && initialH2H.entityA
      ? initialH2H.entityA
      : nationRankings[0]?.name || 'France'
  );
  const [nationB, setNationB] = useState<string>(
    initialH2H?.mode === 'nation' && initialH2H.entityB
      ? initialH2H.entityB
      : nationRankings[1]?.name || 'Argentina'
  );

  const [scanState, setScanState] = useState<'idle' | 'scanning' | 'paused' | 'done'>('idle');
  const [scanProgress, setScanProgress] = useState<{ scanned: number; total: number; found: number; currentYear: number } | null>(null);
  const [scanTrigger, setScanTrigger] = useState(0);
  const abortControllerRef = useRef<AbortController | null>(null);

  const [clubH2H, setClubH2H] = useState<ClubH2HResult | null>(null);
  const [playerH2H, setPlayerH2H] = useState<PlayerH2HResult | null>(null);
  const [nationH2H, setNationH2H] = useState<ClubH2HResult | null>(null);

  // Sync incoming deep-link from Inspector
  useEffect(() => {
    if (!initialH2H) return;
    setMode(initialH2H.mode);
    if (initialH2H.mode === 'club' && initialH2H.entityA) {
      setClubA(initialH2H.entityA);
      if (initialH2H.entityB) {
        setClubB(initialH2H.entityB);
      } else {
        const pickedA = clubRankings.find((c) => c.name === initialH2H.entityA);
        const rival =
          clubRankings.find(
            (c) => c.name !== initialH2H.entityA && c.league === pickedA?.league
          ) || clubRankings.find((c) => c.name !== initialH2H.entityA);
        if (rival) setClubB(rival.name);
      }
    } else if (initialH2H.mode === 'player' && initialH2H.entityA) {
      setPlayerA(initialH2H.entityA);
      if (initialH2H.entityB) {
        setPlayerB(initialH2H.entityB);
      } else {
        const pickedA = playerCatalog.find((p) => p.name === initialH2H.entityA);
        const peer =
          playerCatalog.find(
            (p) => p.name !== initialH2H.entityA && p.position === pickedA?.position
          ) || playerCatalog.find((p) => p.name !== initialH2H.entityA);
        if (peer) setPlayerB(peer.name);
      }
    } else if (initialH2H.mode === 'nation' && initialH2H.entityA) {
      setNationA(initialH2H.entityA);
      if (initialH2H.entityB) {
        setNationB(initialH2H.entityB);
      } else {
        const pickedA = nationRankings.find((n) => n.name === initialH2H.entityA);
        const rival =
          nationRankings.find(
            (n) => n.name !== initialH2H.entityA && n.confederation === pickedA?.confederation
          ) || nationRankings.find((n) => n.name !== initialH2H.entityA);
        if (rival) setNationB(rival.name);
      }
    }
  }, [initialH2H, clubRankings, playerCatalog, nationRankings]);

  const handleStopScan = () => {
    abortControllerRef.current?.abort();
    setScanState('paused');
  };

  const handleResumeOrRestart = () => {
    setScanTrigger((t) => t + 1);
  };

  // Run Club H2H scan across seasons
  useEffect(() => {
    if (mode !== 'club' || !clubA || !clubB || clubA === clubB) {
      setClubH2H(null);
      setScanState('idle');
      setScanProgress(null);
      return;
    }

    abortControllerRef.current?.abort();
    const ac = new AbortController();
    abortControllerRef.current = ac;

    setScanState('scanning');
    setScanProgress({ scanned: 0, total: Math.max(1, years.length), found: 0, currentYear: state.meta.year });

    scanClubH2H(clubA, clubB, saveId, years, state.meta.year, matchesDb, {
      signal: ac.signal,
      onProgress: (p) => {
        if (!ac.signal.aborted) setScanProgress(p);
      },
    })
      .then((res) => {
        if (!ac.signal.aborted) {
          setClubH2H(res);
          setScanState('done');
        }
      })
      .catch((err) => {
        if (!ac.signal.aborted) {
          console.warn('Club H2H scan error:', err);
          setScanState('done');
        }
      });

    return () => {
      ac.abort();
    };
  }, [mode, clubA, clubB, saveId, years, state.meta.year, matchesDb, scanTrigger]);

  // Run Player H2H scan across seasons
  useEffect(() => {
    if (mode !== 'player' || !playerA || !playerB || playerA === playerB) {
      setPlayerH2H(null);
      setScanState('idle');
      setScanProgress(null);
      return;
    }

    abortControllerRef.current?.abort();
    const ac = new AbortController();
    abortControllerRef.current = ac;

    setScanState('scanning');
    setScanProgress({ scanned: 0, total: Math.max(1, years.length), found: 0, currentYear: state.meta.year });

    scanPlayerH2H(playerA, playerB, saveId, years, state.meta.year, state, matchesDb, {
      signal: ac.signal,
      onProgress: (p) => {
        if (!ac.signal.aborted) setScanProgress(p);
      },
    })
      .then((res) => {
        if (!ac.signal.aborted) {
          setPlayerH2H(res);
          setScanState('done');
        }
      })
      .catch((err) => {
        if (!ac.signal.aborted) {
          console.warn('Player H2H scan error:', err);
          setScanState('done');
        }
      });

    return () => {
      ac.abort();
    };
  }, [mode, playerA, playerB, saveId, years, state, matchesDb, scanTrigger]);

  // Run Nation H2H scan across seasons
  useEffect(() => {
    if (mode !== 'nation' || !nationA || !nationB || nationA === nationB) {
      setNationH2H(null);
      if (mode === 'nation') {
        setScanState('idle');
        setScanProgress(null);
      }
      return;
    }

    abortControllerRef.current?.abort();
    const ac = new AbortController();
    abortControllerRef.current = ac;

    setScanState('scanning');
    setScanProgress({ scanned: 0, total: Math.max(1, years.length), found: 0, currentYear: state.meta.year });

    scanNationH2H(nationA, nationB, saveId, years, state.meta.year, matchesDb, {
      signal: ac.signal,
      onProgress: (p) => {
        if (!ac.signal.aborted) setScanProgress(p);
      },
    })
      .then((res) => {
        if (!ac.signal.aborted) {
          setNationH2H(res);
          setScanState('done');
        }
      })
      .catch((err) => {
        if (!ac.signal.aborted) {
          console.warn('Nation H2H scan error:', err);
          setScanState('done');
        }
      });

    return () => {
      ac.abort();
    };
  }, [mode, nationA, nationB, saveId, years, state.meta.year, matchesDb, scanTrigger]);

  const clubAData = clubRankings.find((c) => c.name === clubA);
  const clubBData = clubRankings.find((c) => c.name === clubB);
  const playerAData = playerCatalog.find((p) => p.name === playerA);
  const playerBData = playerCatalog.find((p) => p.name === playerB);
  const nationAData = nationRankings.find((n) => n.name === nationA);
  const nationBData = nationRankings.find((n) => n.name === nationB);

  const playerARanks = useMemo(
    () =>
      playerAData
        ? getPlayerPositionalRanks(
            state,
            playerAData.name,
            playerAData.position,
            playerAData.status === 'retired'
          )
        : null,
    [state, playerAData]
  );
  const playerBRanks = useMemo(
    () =>
      playerBData
        ? getPlayerPositionalRanks(
            state,
            playerBData.name,
            playerBData.position,
            playerBData.status === 'retired'
          )
        : null,
    [state, playerBData]
  );

  const getClubSearchFields = useMemo(
    () => (c: GlobalClubRankRow) => [c.name, c.league, c.leagueName || ''],
    []
  );
  const getPlayerSearchFields = useMemo(
    () => (p: PlayerCatalogItem) => [
      p.name,
      p.club,
      p.position,
      p.league,
      p.nationality,
      p.status === 'retired' ? 'retired' : 'active',
    ],
    []
  );
  const getNationSearchFields = useMemo(
    () => (n: NationRankOption) => [n.name, n.code, n.confederation, n.domesticLeague || '', n.manager],
    []
  );

  return (
    <div className="space-y-6">
      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-white/10 bg-[#121824] p-4">
        <div>
          <h2 className="font-display text-base font-bold text-slate-100">
            Head-to-Head Matchup &amp; Tale-of-the-Tape Explorer
          </h2>
          <p className="text-xs text-slate-400">
            Compares ratings, career &amp; international output, and scans all simulated seasons ({years.length || 1} saved) for direct meetings.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-md border border-white/10 bg-[#0B0F17] p-1 text-xs">
          <button
            type="button"
            onClick={() => setMode('club')}
            className={`rounded px-3.5 py-1.5 font-semibold transition-colors whitespace-nowrap shrink-0 ${
              mode === 'club' ? 'bg-amber-400 text-[#0B0F17]' : 'text-slate-300 hover:text-white'
            }`}
          >
            Club vs Club
          </button>
          <button
            type="button"
            onClick={() => setMode('nation')}
            className={`rounded px-3.5 py-1.5 font-semibold transition-colors whitespace-nowrap shrink-0 ${
              mode === 'nation' ? 'bg-amber-400 text-[#0B0F17]' : 'text-slate-300 hover:text-white'
            }`}
          >
            Nation vs Nation
          </button>
          <button
            type="button"
            onClick={() => setMode('player')}
            className={`rounded px-3.5 py-1.5 font-semibold transition-colors whitespace-nowrap shrink-0 ${
              mode === 'player' ? 'bg-amber-400 text-[#0B0F17]' : 'text-slate-300 hover:text-white'
            }`}
          >
            Player vs Player
          </button>
        </div>
      </div>

      {/* CLUB VS CLUB */}
      {mode === 'club' && (
        <div className="space-y-6">
          {/* Selectors */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-11 items-center">
            <div className="md:col-span-5">
              <SearchableEntityInput<GlobalClubRankRow>
                label="Club A"
                accentClass="text-amber-400"
                items={clubRankings}
                value={clubA}
                onSelect={setClubA}
                getKey={(c) => `${c.league}_${c.name}`}
                getValue={(c) => c.name}
                getSearchFields={getClubSearchFields}
                selectedSummary={
                  clubAData
                    ? `#${clubAData.rank} · ${clubAData.league} · Rep ${clubAData.reputation.toFixed(1)}`
                    : undefined
                }
                placeholder="Type any club name or league..."
                renderRow={(c, isSelected) => (
                  <>
                    <div className="min-w-0">
                      <div className={`truncate font-semibold ${isSelected ? 'text-amber-400' : 'text-slate-100'}`}>
                        #{c.rank} {c.name}
                      </div>
                      <div className="truncate text-[11px] text-slate-400">
                        {c.leagueName || c.league} ({c.league})
                      </div>
                    </div>
                    <div className="shrink-0 text-right font-mono text-[11px] text-slate-300 tabular-nums">
                      <div>Rep {c.reputation.toFixed(1)}</div>
                      <div className="text-slate-500">XI {c.top11Ovr.toFixed(1)}</div>
                    </div>
                  </>
                )}
              />
            </div>

            <div className="md:col-span-1 flex justify-center">
              <button
                type="button"
                onClick={() => {
                  const tmp = clubA;
                  setClubA(clubB);
                  setClubB(tmp);
                }}
                className="rounded-md border border-white/15 bg-[#121824] p-2.5 text-slate-300 hover:border-amber-400 hover:text-amber-400"
                title="Swap clubs"
              >
                <ArrowLeftRight className="h-4 w-4" />
              </button>
            </div>

            <div className="md:col-span-5">
              <SearchableEntityInput<GlobalClubRankRow>
                label="Club B"
                accentClass="text-sky-400"
                items={clubRankings}
                value={clubB}
                onSelect={setClubB}
                getKey={(c) => `${c.league}_${c.name}`}
                getValue={(c) => c.name}
                getSearchFields={getClubSearchFields}
                selectedSummary={
                  clubBData
                    ? `#${clubBData.rank} · ${clubBData.league} · Rep ${clubBData.reputation.toFixed(1)}`
                    : undefined
                }
                placeholder="Type any club name or league..."
                renderRow={(c, isSelected) => (
                  <>
                    <div className="min-w-0">
                      <div className={`truncate font-semibold ${isSelected ? 'text-sky-400' : 'text-slate-100'}`}>
                        #{c.rank} {c.name}
                      </div>
                      <div className="truncate text-[11px] text-slate-400">
                        {c.leagueName || c.league} ({c.league})
                      </div>
                    </div>
                    <div className="shrink-0 text-right font-mono text-[11px] text-slate-300 tabular-nums">
                      <div>Rep {c.reputation.toFixed(1)}</div>
                      <div className="text-slate-500">XI {c.top11Ovr.toFixed(1)}</div>
                    </div>
                  </>
                )}
              />
            </div>
          </div>

          {clubA !== clubB && clubAData && clubBData && (
            <ScanControlBar
              state={scanState}
              progress={scanProgress}
              matchesCount={clubH2H?.matches.length || 0}
              totalYears={years.length}
              onStop={handleStopScan}
              onResume={handleResumeOrRestart}
            />
          )}

          {clubA === clubB ? (
            <div className="rounded-lg border border-white/10 bg-[#121824] p-8 text-center text-xs text-slate-400">
              Select two different clubs to compare head-to-head history and profile metrics.
            </div>
          ) : (
            clubAData &&
            clubBData && (
              <>
                {/* H2H Scoreboard + Tale of Tape */}
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                  {/* H2H Record */}
                  <section className="lg:col-span-5 rounded-lg border border-white/10 bg-[#121824] p-5 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between text-xs text-slate-400">
                        <span>All-Time H2H Series</span>
                        <span className="font-mono tabular-nums">
                          {scanState === 'scanning' ? 'Scanning seasons...' : `${clubH2H?.scannedSeasons || 0} seasons scanned`}
                        </span>
                      </div>

                      <div className="mt-4 grid grid-cols-3 gap-3 text-center">
                        <div className="rounded-md border border-amber-400/25 bg-[#0B0F17] p-3">
                          <div className="font-mono text-2xl font-bold text-amber-400 tabular-nums">
                            {clubH2H?.winsA ?? 0}
                          </div>
                          <div className="mt-0.5 truncate text-[11px] font-medium text-slate-200">
                            {clubAData.name} Wins
                          </div>
                        </div>
                        <div className="rounded-md border border-white/10 bg-[#0B0F17] p-3">
                          <div className="font-mono text-2xl font-bold text-slate-300 tabular-nums">
                            {clubH2H?.draws ?? 0}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-400">Draws</div>
                        </div>
                        <div className="rounded-md border border-sky-400/25 bg-[#0B0F17] p-3">
                          <div className="font-mono text-2xl font-bold text-sky-400 tabular-nums">
                            {clubH2H?.winsB ?? 0}
                          </div>
                          <div className="mt-0.5 truncate text-[11px] font-medium text-slate-200">
                            {clubBData.name} Wins
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 space-y-2 border-t border-white/10 pt-3 text-xs">
                      <div className="flex items-center justify-between font-mono tabular-nums">
                        <span className="text-slate-400 font-sans">Aggregate Goals</span>
                        <span className="text-slate-100">
                          <strong className="text-amber-400">{clubH2H?.goalsA ?? 0}</strong> –{' '}
                          <strong className="text-sky-400">{clubH2H?.goalsB ?? 0}</strong>
                        </span>
                      </div>
                      <div className="flex items-center justify-between font-mono tabular-nums">
                        <span className="text-slate-400 font-sans">Biggest {clubAData.name} Win</span>
                        <span className="text-slate-200">
                          {clubH2H?.biggestWinA
                            ? `${clubH2H.biggestWinA.score} (${clubH2H.biggestWinA.year})`
                            : '—'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between font-mono tabular-nums">
                        <span className="text-slate-400 font-sans">Biggest {clubBData.name} Win</span>
                        <span className="text-slate-200">
                          {clubH2H?.biggestWinB
                            ? `${clubH2H.biggestWinB.score} (${clubH2H.biggestWinB.year})`
                            : '—'}
                        </span>
                      </div>
                    </div>
                  </section>

                  {/* Tale of the Tape */}
                  <section className="lg:col-span-7 rounded-lg border border-white/10 bg-[#121824] p-5">
                    <div className="flex items-center justify-between border-b border-white/10 pb-3">
                      <button
                        type="button"
                        onClick={() =>
                          onInspect({ kind: 'club', name: clubAData.name, league: clubAData.league })
                        }
                        className="font-display text-sm font-bold text-amber-400 hover:underline text-left flex items-center gap-1.5"
                      >
                        <span>{clubAData.name}</span>
                        <span className="rounded bg-amber-400/20 px-1 py-0.5 font-mono text-[10px] text-amber-300">
                          T{clubAData.tier}
                        </span>
                      </button>
                      <span className="text-[11px] font-mono text-slate-500">TALE OF THE TAPE</span>
                      <button
                        type="button"
                        onClick={() =>
                          onInspect({ kind: 'club', name: clubBData.name, league: clubBData.league })
                        }
                        className="font-display text-sm font-bold text-sky-400 hover:underline text-right flex items-center justify-end gap-1.5"
                      >
                        <span className="rounded bg-purple-400/20 px-1 py-0.5 font-mono text-[10px] text-purple-300">
                          T{clubBData.tier}
                        </span>
                        <span>{clubBData.name}</span>
                      </button>
                    </div>

                    <div className="mt-3 divide-y divide-white/5 text-xs">
                      {[
                        {
                          label: 'Global Power Rank',
                          a: `#${clubAData.rank}`,
                          b: `#${clubBData.rank}`,
                          win: clubAData.rank < clubBData.rank ? 'A' : clubBData.rank < clubAData.rank ? 'B' : null,
                        },
                        {
                          label: 'Top-11 Avg OVR',
                          a: clubAData.top11Ovr.toFixed(1),
                          b: clubBData.top11Ovr.toFixed(1),
                          win: clubAData.top11Ovr > clubBData.top11Ovr ? 'A' : clubBData.top11Ovr > clubAData.top11Ovr ? 'B' : null,
                        },
                        {
                          label: 'Squad Avg OVR',
                          a: clubAData.avgOvr.toFixed(1),
                          b: clubBData.avgOvr.toFixed(1),
                          win: clubAData.avgOvr > clubBData.avgOvr ? 'A' : clubBData.avgOvr > clubAData.avgOvr ? 'B' : null,
                        },
                        {
                          label: 'Reputation',
                          a: clubAData.reputation.toFixed(1),
                          b: clubBData.reputation.toFixed(1),
                          win: clubAData.reputation > clubBData.reputation ? 'A' : clubBData.reputation > clubAData.reputation ? 'B' : null,
                        },
                        {
                          label: 'Morale',
                          a: clubAData.morale.toFixed(1),
                          b: clubBData.morale.toFixed(1),
                          win: clubAData.morale > clubBData.morale ? 'A' : clubBData.morale > clubAData.morale ? 'B' : null,
                        },
                        {
                          label: 'Squad Value',
                          a: formatMarketValue(clubAData.squadValue),
                          b: formatMarketValue(clubBData.squadValue),
                          win: clubAData.squadValue > clubBData.squadValue ? 'A' : clubBData.squadValue > clubAData.squadValue ? 'B' : null,
                        },
                        {
                          label: 'Major Trophies',
                          a: String(clubAData.trophiesTotal),
                          b: String(clubBData.trophiesTotal),
                          win: clubAData.trophiesTotal > clubBData.trophiesTotal ? 'A' : clubBData.trophiesTotal > clubAData.trophiesTotal ? 'B' : null,
                        },
                      ].map((row) => (
                        <div key={row.label} className="grid grid-cols-3 items-center py-2 font-mono tabular-nums">
                          <span className={row.win === 'A' ? 'font-bold text-amber-400' : 'text-slate-300'}>
                            {row.a}
                          </span>
                          <span className="text-center font-sans text-slate-400">{row.label}</span>
                          <span className={`text-right ${row.win === 'B' ? 'font-bold text-sky-400' : 'text-slate-300'}`}>
                            {row.b}
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>
                </div>

                {/* Match Archive Table */}
                <section className="rounded-lg border border-white/10 bg-[#121824] p-5">
                  <h3 className="font-display text-sm font-semibold text-slate-100">
                    Recorded Head-to-Head Meetings ({clubH2H?.matches.length ?? 0})
                  </h3>
                  {!clubH2H || clubH2H.matches.length === 0 ? (
                    <p className="mt-3 text-xs text-slate-500">
                      {scanState === 'scanning'
                        ? 'Scanning saved seasons for fixtures...'
                        : 'No direct competitive matches found between these two clubs across saved seasons.'}
                    </p>
                  ) : (
                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-white/10 text-slate-400">
                            <th className="py-2 pr-3">Season</th>
                            <th className="py-2 pr-3">Competition · Stage</th>
                            <th className="py-2 text-right pr-3">Home</th>
                            <th className="py-2 text-center px-2">Score</th>
                            <th className="py-2 pl-3">Away</th>
                            <th className="py-2 text-right">xG</th>
                            <th className="py-2 pl-4">MOTM</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                          {clubH2H.matches.map((nm, idx) => (
                            <tr
                              key={`${nm.year}_${nm.stage}_${idx}`}
                              onClick={() =>
                                onInspect({
                                  kind: 'match',
                                  match: nm.match,
                                  title: `${nm.year} · ${nm.compLabel} · ${nm.stage}`,
                                  subtitle: nm.match.motm ? `MOTM: ${nm.match.motm}` : undefined,
                                })
                              }
                              className="cursor-pointer hover:bg-white/[0.04]"
                            >
                              <td className="py-2 pr-3 font-mono font-bold text-amber-400 tabular-nums">
                                {nm.year}
                              </td>
                              <td className="py-2 pr-3 text-slate-300">
                                {nm.compLabel} · <span className="font-mono text-slate-400">{nm.stage}</span>
                              </td>
                              <td className={`py-2 pr-3 text-right ${nm.match.hg > nm.match.ag ? 'font-semibold text-slate-100' : 'text-slate-300'}`}>
                                {nm.match.h}
                              </td>
                              <td className="py-2 px-2 text-center">
                                <span className="rounded border border-white/10 bg-[#0B0F17] px-2 py-0.5 font-mono font-bold text-amber-400 tabular-nums">
                                  {nm.match.sc}
                                </span>
                                {nm.match.pens && (
                                  <span className="ml-1 font-mono text-[10px] text-slate-400">
                                    ({nm.match.pens.H}-{nm.match.pens.A}p)
                                  </span>
                                )}
                              </td>
                              <td className={`py-2 pl-3 ${nm.match.ag > nm.match.hg ? 'font-semibold text-slate-100' : 'text-slate-300'}`}>
                                {nm.match.a}
                              </td>
                              <td className="py-2 text-right font-mono text-slate-400 tabular-nums">
                                {nm.match.xg[0] + nm.match.xg[1] > 0
                                  ? `${nm.match.xg[0].toFixed(1)}–${nm.match.xg[1].toFixed(1)}`
                                  : '—'}
                              </td>
                              <td className="py-2 pl-4 text-slate-300">{nm.match.motm || '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </>
            )
          )}
        </div>
      )}

      {/* PLAYER VS PLAYER */}
      {mode === 'player' && (
        <div className="space-y-6">
          {/* Selectors */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-11 items-center">
            <div className="md:col-span-5">
              <SearchableEntityInput<PlayerCatalogItem>
                label="Player A"
                accentClass="text-amber-400"
                items={playerCatalog}
                value={playerA}
                onSelect={setPlayerA}
                getKey={(p) => `${p.id}_${p.name}`}
                getValue={(p) => p.name}
                getSearchFields={getPlayerSearchFields}
                selectedSummary={
                  playerAData
                    ? `${playerAData.position} · ${playerAData.club} · Peak ${playerAData.peakOvr}${playerAData.status === 'retired' ? ' · Ret' : ''}`
                    : undefined
                }
                placeholder={`Type any of ${playerCatalog.length.toLocaleString()} players (active or retired)...`}
                renderRow={(p, isSelected) => (
                  <>
                    <div className="min-w-0">
                      <div className={`truncate font-semibold ${isSelected ? 'text-amber-400' : 'text-slate-100'}`}>
                        {p.name}{' '}
                        {p.bdorWins > 0 && (
                          <span className="ml-1 text-[10px] font-mono text-amber-400">
                            ({p.bdorWins}× BdO)
                          </span>
                        )}
                      </div>
                      <div className="truncate text-[11px] text-slate-400">
                        {p.position} · {p.club} ({p.league}) · {p.status === 'retired' ? `Retired ${p.retiredYear || ''}` : `${p.age}yo`}
                      </div>
                    </div>
                    <div className="shrink-0 text-right font-mono text-[11px] tabular-nums">
                      <div className="font-semibold text-emerald-400">Peak {p.peakOvr}</div>
                      <div className="text-slate-400">
                        {p.status === 'retired' ? `Ret ${p.currentOvr}` : `OVR ${p.currentOvr}`}
                      </div>
                    </div>
                  </>
                )}
              />
            </div>

            <div className="md:col-span-1 flex justify-center">
              <button
                type="button"
                onClick={() => {
                  const tmp = playerA;
                  setPlayerA(playerB);
                  setPlayerB(tmp);
                }}
                className="rounded-md border border-white/15 bg-[#121824] p-2.5 text-slate-300 hover:border-amber-400 hover:text-amber-400"
                title="Swap players"
              >
                <ArrowLeftRight className="h-4 w-4" />
              </button>
            </div>

            <div className="md:col-span-5">
              <SearchableEntityInput<PlayerCatalogItem>
                label="Player B"
                accentClass="text-sky-400"
                items={playerCatalog}
                value={playerB}
                onSelect={setPlayerB}
                getKey={(p) => `${p.id}_${p.name}`}
                getValue={(p) => p.name}
                getSearchFields={getPlayerSearchFields}
                selectedSummary={
                  playerBData
                    ? `${playerBData.position} · ${playerBData.club} · Peak ${playerBData.peakOvr}${playerBData.status === 'retired' ? ' · Ret' : ''}`
                    : undefined
                }
                placeholder={`Type any of ${playerCatalog.length.toLocaleString()} players (active or retired)...`}
                renderRow={(p, isSelected) => (
                  <>
                    <div className="min-w-0">
                      <div className={`truncate font-semibold ${isSelected ? 'text-sky-400' : 'text-slate-100'}`}>
                        {p.name}{' '}
                        {p.bdorWins > 0 && (
                          <span className="ml-1 text-[10px] font-mono text-amber-400">
                            ({p.bdorWins}× BdO)
                          </span>
                        )}
                      </div>
                      <div className="truncate text-[11px] text-slate-400">
                        {p.position} · {p.club} ({p.league}) · {p.status === 'retired' ? `Retired ${p.retiredYear || ''}` : `${p.age}yo`}
                      </div>
                    </div>
                    <div className="shrink-0 text-right font-mono text-[11px] tabular-nums">
                      <div className="font-semibold text-emerald-400">Peak {p.peakOvr}</div>
                      <div className="text-slate-400">
                        {p.status === 'retired' ? `Ret ${p.currentOvr}` : `OVR ${p.currentOvr}`}
                      </div>
                    </div>
                  </>
                )}
              />
            </div>
          </div>

          {playerA !== playerB && playerAData && playerBData && (
            <ScanControlBar
              state={scanState}
              progress={scanProgress}
              matchesCount={playerH2H?.matches.length || 0}
              totalYears={years.length}
              onStop={handleStopScan}
              onResume={handleResumeOrRestart}
            />
          )}

          {playerA === playerB ? (
            <div className="rounded-lg border border-white/10 bg-[#121824] p-8 text-center text-xs text-slate-400">
              Select two different players to compare career numbers and shared matches.
            </div>
          ) : (
            playerAData &&
            playerBData && (
              <>
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                  {/* Direct Shared-Pitch Summary */}
                  <section className="lg:col-span-5 rounded-lg border border-white/10 bg-[#121824] p-5 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between text-xs text-slate-400">
                        <span>Direct Matchups on Same Pitch</span>
                        <span className="font-mono tabular-nums">
                          {scanState === 'scanning' ? 'Scanning...' : `${playerH2H?.scannedSeasons || 0} seasons`}
                        </span>
                      </div>

                      <div className="mt-4 grid grid-cols-3 gap-3 text-center">
                        <div className="rounded-md border border-amber-400/25 bg-[#0B0F17] p-3">
                          <div className="font-mono text-2xl font-bold text-amber-400 tabular-nums">
                            {playerH2H?.winsA ?? 0}
                          </div>
                          <div className="mt-0.5 truncate text-[11px] font-medium text-slate-200">
                            {playerAData.name.split(' ').pop()} Wins
                          </div>
                        </div>
                        <div className="rounded-md border border-white/10 bg-[#0B0F17] p-3">
                          <div className="font-mono text-2xl font-bold text-slate-300 tabular-nums">
                            {playerH2H?.draws ?? 0}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-400">
                            Draws ({playerH2H?.teammateCount ?? 0} Teammate)
                          </div>
                        </div>
                        <div className="rounded-md border border-sky-400/25 bg-[#0B0F17] p-3">
                          <div className="font-mono text-2xl font-bold text-sky-400 tabular-nums">
                            {playerH2H?.winsB ?? 0}
                          </div>
                          <div className="mt-0.5 truncate text-[11px] font-medium text-slate-200">
                            {playerBData.name.split(' ').pop()} Wins
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 space-y-2 border-t border-white/10 pt-3 text-xs font-mono tabular-nums">
                      <div className="flex items-center justify-between">
                        <span className="font-sans text-slate-400">Goals in Shared Matches</span>
                        <span>
                          <strong className="text-amber-400">{playerH2H?.statsAInH2H.goals ?? 0}</strong> –{' '}
                          <strong className="text-sky-400">{playerH2H?.statsBInH2H.goals ?? 0}</strong>
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="font-sans text-slate-400">Assists in Shared Matches</span>
                        <span>
                          <strong className="text-amber-400">{playerH2H?.statsAInH2H.assists ?? 0}</strong> –{' '}
                          <strong className="text-sky-400">{playerH2H?.statsBInH2H.assists ?? 0}</strong>
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="font-sans text-slate-400">Avg Rating in Shared Matches</span>
                        <span>
                          <strong className="text-amber-400">
                            {playerH2H?.statsAInH2H.avgRating ? playerH2H.statsAInH2H.avgRating.toFixed(2) : '—'}
                          </strong>{' '}
                          –{' '}
                          <strong className="text-sky-400">
                            {playerH2H?.statsBInH2H.avgRating ? playerH2H.statsBInH2H.avgRating.toFixed(2) : '—'}
                          </strong>
                        </span>
                      </div>
                    </div>
                  </section>

                  {/* Career Comparison */}
                  <section className="lg:col-span-7 rounded-lg border border-white/10 bg-[#121824] p-5">
                    <div className="flex items-center justify-between border-b border-white/10 pb-3">
                      <button
                        type="button"
                        onClick={() =>
                          onInspect({
                            kind: 'player',
                            name: playerAData.name,
                            club: playerAData.club,
                            league: playerAData.league,
                            retired: playerAData.status === 'retired',
                            id: playerAData.id,
                          })
                        }
                        className="font-display text-sm font-bold text-amber-400 hover:underline text-left"
                      >
                        {playerAData.name} ({playerAData.position})
                      </button>
                      <span className="text-[11px] font-mono text-slate-500">CAREER COMPARISON</span>
                      <button
                        type="button"
                        onClick={() =>
                          onInspect({
                            kind: 'player',
                            name: playerBData.name,
                            club: playerBData.club,
                            league: playerBData.league,
                            retired: playerBData.status === 'retired',
                            id: playerBData.id,
                          })
                        }
                        className="font-display text-sm font-bold text-sky-400 hover:underline text-right"
                      >
                        {playerBData.name} ({playerBData.position})
                      </button>
                    </div>

                    <div className="mt-3 divide-y divide-white/5 text-xs">
                      {[
                        {
                          label: playerAData.status === 'retired' || playerBData.status === 'retired' ? 'Current / Retired OVR' : 'Current OVR',
                          a: `${playerAData.currentOvr}${playerAData.status === 'retired' ? ' (Ret)' : ''}`,
                          b: `${playerBData.currentOvr}${playerBData.status === 'retired' ? ' (Ret)' : ''}`,
                          win: playerAData.currentOvr > playerBData.currentOvr ? 'A' : playerBData.currentOvr > playerAData.currentOvr ? 'B' : null,
                        },
                        {
                          label: 'Peak Career OVR',
                          a: `${playerAData.peakOvr}${playerAData.peakYear ? ` (${playerAData.peakYear})` : ''}`,
                          b: `${playerBData.peakOvr}${playerBData.peakYear ? ` (${playerBData.peakYear})` : ''}`,
                          win: playerAData.peakOvr > playerBData.peakOvr ? 'A' : playerBData.peakOvr > playerAData.peakOvr ? 'B' : null,
                        },
                        {
                          label: 'All-Time Pos Rank (OAT)',
                          a: playerARanks?.oatRank ? `#${playerARanks.oatRank} ${playerAData.position}` : '—',
                          b: playerBRanks?.oatRank ? `#${playerBRanks.oatRank} ${playerBData.position}` : '—',
                          win: null,
                        },
                        {
                          label: 'Career Appearances',
                          a: String(playerAData.apps),
                          b: String(playerBData.apps),
                          win: playerAData.apps > playerBData.apps ? 'A' : playerBData.apps > playerAData.apps ? 'B' : null,
                        },
                        {
                          label: 'Career Goals',
                          a: String(playerAData.goals),
                          b: String(playerBData.goals),
                          win: playerAData.goals > playerBData.goals ? 'A' : playerBData.goals > playerAData.goals ? 'B' : null,
                        },
                        {
                          label: 'Career Assists',
                          a: String(playerAData.assists),
                          b: String(playerBData.assists),
                          win: playerAData.assists > playerBData.assists ? 'A' : playerBData.assists > playerAData.assists ? 'B' : null,
                        },
                        {
                          label: 'Career xG',
                          a: playerAData.xg.toFixed(1),
                          b: playerBData.xg.toFixed(1),
                          win: playerAData.xg > playerBData.xg ? 'A' : playerBData.xg > playerAData.xg ? 'B' : null,
                        },
                        {
                          label: 'Nationality',
                          a: (
                            <span className="inline-flex items-center gap-1.5">
                              <NationFlag nation={playerAData.nationality} size="xs" />
                              <span>{playerAData.nationality}</span>
                            </span>
                          ),
                          b: (
                            <span className="inline-flex items-center justify-end gap-1.5">
                              <NationFlag nation={playerBData.nationality} size="xs" />
                              <span>{playerBData.nationality}</span>
                            </span>
                          ),
                          win: null,
                        },
                        {
                          label: 'Int’l Caps · Goals',
                          a: `${playerAData.intlCaps} · ${playerAData.intlGoals}G`,
                          b: `${playerBData.intlCaps} · ${playerBData.intlGoals}G`,
                          win:
                            playerAData.intlCaps > playerBData.intlCaps
                              ? 'A'
                              : playerBData.intlCaps > playerAData.intlCaps
                              ? 'B'
                              : null,
                        },
                        {
                          label: 'Int’l Trophies / Avg',
                          a: `${playerAData.intlTrophies} · ${playerAData.intlAvgRating > 0 ? playerAData.intlAvgRating.toFixed(2) : '—'}`,
                          b: `${playerBData.intlTrophies} · ${playerBData.intlAvgRating > 0 ? playerBData.intlAvgRating.toFixed(2) : '—'}`,
                          win:
                            playerAData.intlTrophies > playerBData.intlTrophies
                              ? 'A'
                              : playerBData.intlTrophies > playerAData.intlTrophies
                              ? 'B'
                              : null,
                        },
                        {
                          label: 'MOTM / ChCup / BdO',
                          a: `${playerAData.motm} · ${playerAData.chCupWins} · ${playerAData.bdorWins}`,
                          b: `${playerBData.motm} · ${playerBData.chCupWins} · ${playerBData.bdorWins}`,
                          win: playerAData.bdorWins > playerBData.bdorWins ? 'A' : playerBData.bdorWins > playerAData.bdorWins ? 'B' : null,
                        },
                      ].map((row: { label: string; a: ReactNode; b: ReactNode; win: string | null }) => (
                        <div key={row.label} className="grid grid-cols-3 items-center py-2 font-mono tabular-nums">
                          <span className={row.win === 'A' ? 'font-bold text-amber-400' : 'text-slate-300'}>
                            {row.a}
                          </span>
                          <span className="text-center font-sans text-slate-400">{row.label}</span>
                          <span className={`text-right ${row.win === 'B' ? 'font-bold text-sky-400' : 'text-slate-300'}`}>
                            {row.b}
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>
                </div>

                {/* Shared Match History */}
                <section className="rounded-lg border border-white/10 bg-[#121824] p-5">
                  <h3 className="font-display text-sm font-semibold text-slate-100">
                    Matches Featuring Both Players ({playerH2H?.matches.length ?? 0})
                  </h3>
                  {!playerH2H || playerH2H.matches.length === 0 ? (
                    <p className="mt-3 text-xs text-slate-500">
                      {scanState === 'scanning'
                        ? 'Scanning saved seasons for shared appearances...'
                        : 'No recorded matches found where both players appeared on the pitch together.'}
                    </p>
                  ) : (
                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-white/10 text-slate-400">
                            <th className="py-2 pr-3">Season</th>
                            <th className="py-2 pr-3">Comp · Stage</th>
                            <th className="py-2 pr-3">Fixture</th>
                            <th className="py-2 text-center px-2">Score</th>
                            <th className="py-2 text-right pr-3">{playerAData.name.split(' ').pop()}</th>
                            <th className="py-2 text-right">{playerBData.name.split(' ').pop()}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                          {playerH2H.matches.map((row, idx) => (
                            <tr
                              key={`${row.year}_${row.stage}_${idx}`}
                              onClick={() =>
                                onInspect({
                                  kind: 'match',
                                  match: row.match,
                                  title: `${row.year} · ${row.compLabel} · ${row.stage}`,
                                  subtitle: row.match.motm ? `MOTM: ${row.match.motm}` : undefined,
                                })
                              }
                              className="cursor-pointer hover:bg-white/[0.04]"
                            >
                              <td className="py-2 pr-3 font-mono font-bold text-amber-400 tabular-nums">
                                {row.year}
                              </td>
                              <td className="py-2 pr-3 text-slate-300">
                                {row.compLabel} · <span className="font-mono text-slate-400">{row.stage}</span>
                                {row.sameTeam && (
                                  <span className="ml-2 text-[11px] text-emerald-400">Teammates</span>
                                )}
                              </td>
                              <td className="py-2 pr-3 text-slate-200">
                                {row.match.h} vs {row.match.a}
                              </td>
                              <td className="py-2 px-2 text-center font-mono font-bold text-amber-400 tabular-nums">
                                {row.match.sc}
                              </td>
                              <td className="py-2 pr-3 text-right font-mono tabular-nums text-amber-300">
                                {row.ratingA.toFixed(2)}
                                {row.goalsA > 0 ? ` · ${row.goalsA}G` : ''}
                                {row.assistsA > 0 ? ` · ${row.assistsA}A` : ''}
                              </td>
                              <td className="py-2 text-right font-mono tabular-nums text-sky-300">
                                {row.ratingB.toFixed(2)}
                                {row.goalsB > 0 ? ` · ${row.goalsB}G` : ''}
                                {row.assistsB > 0 ? ` · ${row.assistsB}A` : ''}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </>
            )
          )}
        </div>
      )}

      {/* NATION VS NATION */}
      {mode === 'nation' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-11 items-center">
            <div className="md:col-span-5">
              <SearchableEntityInput<NationRankOption>
                label="Nation A"
                accentClass="text-amber-400"
                items={nationRankings}
                value={nationA}
                onSelect={setNationA}
                getKey={(n) => n.code}
                getValue={(n) => n.name}
                getSearchFields={getNationSearchFields}
                selectedSummary={
                  nationAData ? (
                    <span className="inline-flex items-center gap-1.5">
                      <NationFlag nation={nationAData.name} size="xs" />
                      <span>
                        #{nationAData.rank} · {nationAData.confederation} · {Math.round(nationAData.points)} pts
                      </span>
                    </span>
                  ) : undefined
                }
                placeholder="Type any of 32 national teams..."
                renderRow={(n, isSelected) => (
                  <>
                    <div className="min-w-0">
                      <div className={`flex items-center gap-1.5 truncate font-semibold ${isSelected ? 'text-amber-400' : 'text-slate-100'}`}>
                        <NationFlag nation={n.name} size="xs" />
                        <span className="truncate">
                          #{n.rank} {n.name} <span className="font-mono text-[10px] text-slate-400">({n.code})</span>
                        </span>
                      </div>
                      <div className="truncate text-[11px] text-slate-400">
                        {n.confederation}{n.domesticLeague ? ` · ${n.domesticLeague}` : ''} · {n.manager}
                      </div>
                    </div>
                    <div className="shrink-0 text-right font-mono text-[11px] text-slate-300 tabular-nums">
                      <div>{Math.round(n.points)} pts</div>
                      <div className="text-slate-500">WC {n.worldCupTitles}</div>
                    </div>
                  </>
                )}
              />
            </div>

            <div className="md:col-span-1 flex justify-center">
              <button
                type="button"
                onClick={() => {
                  const tmp = nationA;
                  setNationA(nationB);
                  setNationB(tmp);
                }}
                className="rounded-md border border-white/15 bg-[#121824] p-2.5 text-slate-300 hover:border-amber-400 hover:text-amber-400"
                title="Swap nations"
              >
                <ArrowLeftRight className="h-4 w-4" />
              </button>
            </div>

            <div className="md:col-span-5">
              <SearchableEntityInput<NationRankOption>
                label="Nation B"
                accentClass="text-sky-400"
                items={nationRankings}
                value={nationB}
                onSelect={setNationB}
                getKey={(n) => n.code}
                getValue={(n) => n.name}
                getSearchFields={getNationSearchFields}
                selectedSummary={
                  nationBData ? (
                    <span className="inline-flex items-center gap-1.5">
                      <NationFlag nation={nationBData.name} size="xs" />
                      <span>
                        #{nationBData.rank} · {nationBData.confederation} · {Math.round(nationBData.points)} pts
                      </span>
                    </span>
                  ) : undefined
                }
                placeholder="Type any of 32 national teams..."
                renderRow={(n, isSelected) => (
                  <>
                    <div className="min-w-0">
                      <div className={`flex items-center gap-1.5 truncate font-semibold ${isSelected ? 'text-sky-400' : 'text-slate-100'}`}>
                        <NationFlag nation={n.name} size="xs" />
                        <span className="truncate">
                          #{n.rank} {n.name} <span className="font-mono text-[10px] text-slate-400">({n.code})</span>
                        </span>
                      </div>
                      <div className="truncate text-[11px] text-slate-400">
                        {n.confederation}{n.domesticLeague ? ` · ${n.domesticLeague}` : ''} · {n.manager}
                      </div>
                    </div>
                    <div className="shrink-0 text-right font-mono text-[11px] text-slate-300 tabular-nums">
                      <div>{Math.round(n.points)} pts</div>
                      <div className="text-slate-500">WC {n.worldCupTitles}</div>
                    </div>
                  </>
                )}
              />
            </div>
          </div>

          {nationA !== nationB && nationAData && nationBData && (
            <ScanControlBar
              state={scanState}
              progress={scanProgress}
              matchesCount={nationH2H?.matches.length || 0}
              totalYears={years.length}
              onStop={handleStopScan}
              onResume={handleResumeOrRestart}
            />
          )}

          {nationA === nationB ? (
            <div className="rounded-lg border border-white/10 bg-[#121824] p-8 text-center text-xs text-slate-400">
              Select two different national teams to compare World Cup, ENL, and Allover League head-to-head history.
            </div>
          ) : (
            nationAData &&
            nationBData && (
              <>
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                  <section className="lg:col-span-5 rounded-lg border border-white/10 bg-[#121824] p-5 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between text-xs text-slate-400">
                        <span>All-Time International Series</span>
                        <span className="font-mono tabular-nums">
                          {scanState === 'scanning' ? 'Scanning seasons...' : `${nationH2H?.scannedSeasons || 0} seasons scanned`}
                        </span>
                      </div>

                      <div className="mt-4 grid grid-cols-3 gap-3 text-center">
                        <div className="rounded-md border border-amber-400/25 bg-[#0B0F17] p-3">
                          <div className="font-mono text-2xl font-bold text-amber-400 tabular-nums">
                            {nationH2H?.winsA ?? 0}
                          </div>
                          <div className="mt-0.5 flex items-center justify-center gap-1 truncate text-[11px] font-medium text-slate-200">
                            <NationFlag nation={nationAData.name} size="xs" />
                            <span className="truncate">{nationAData.name}</span>
                          </div>
                        </div>
                        <div className="rounded-md border border-white/10 bg-[#0B0F17] p-3">
                          <div className="font-mono text-2xl font-bold text-slate-300 tabular-nums">
                            {nationH2H?.draws ?? 0}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-400">Draws</div>
                        </div>
                        <div className="rounded-md border border-sky-400/25 bg-[#0B0F17] p-3">
                          <div className="font-mono text-2xl font-bold text-sky-400 tabular-nums">
                            {nationH2H?.winsB ?? 0}
                          </div>
                          <div className="mt-0.5 flex items-center justify-center gap-1 truncate text-[11px] font-medium text-slate-200">
                            <NationFlag nation={nationBData.name} size="xs" />
                            <span className="truncate">{nationBData.name}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 space-y-2 border-t border-white/10 pt-3 text-xs">
                      <div className="flex items-center justify-between font-mono tabular-nums">
                        <span className="text-slate-400 font-sans">Aggregate Goals</span>
                        <span className="text-slate-100">
                          <strong className="text-amber-400">{nationH2H?.goalsA ?? 0}</strong> –{' '}
                          <strong className="text-sky-400">{nationH2H?.goalsB ?? 0}</strong>
                        </span>
                      </div>
                      <div className="flex items-center justify-between font-mono tabular-nums">
                        <span className="text-slate-400 font-sans">Biggest {nationAData.name} Win</span>
                        <span className="text-slate-200">
                          {nationH2H?.biggestWinA
                            ? `${nationH2H.biggestWinA.score} (${nationH2H.biggestWinA.year})`
                            : '—'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between font-mono tabular-nums">
                        <span className="text-slate-400 font-sans">Biggest {nationBData.name} Win</span>
                        <span className="text-slate-200">
                          {nationH2H?.biggestWinB
                            ? `${nationH2H.biggestWinB.score} (${nationH2H.biggestWinB.year})`
                            : '—'}
                        </span>
                      </div>
                    </div>
                  </section>

                  <section className="lg:col-span-7 rounded-lg border border-white/10 bg-[#121824] p-5">
                    <div className="flex items-center justify-between border-b border-white/10 pb-3">
                      <button
                        type="button"
                        onClick={() => onInspect({ kind: 'nation', name: nationAData.name })}
                        className="inline-flex items-center gap-1.5 font-display text-sm font-bold text-amber-400 hover:underline text-left"
                      >
                        <NationFlag nation={nationAData.name} size="xs" />
                        <span>{nationAData.name} ({nationAData.code})</span>
                      </button>
                      <span className="text-[11px] font-mono text-slate-500">NATIONAL TALE OF THE TAPE</span>
                      <button
                        type="button"
                        onClick={() => onInspect({ kind: 'nation', name: nationBData.name })}
                        className="inline-flex items-center gap-1.5 font-display text-sm font-bold text-sky-400 hover:underline text-right"
                      >
                        <NationFlag nation={nationBData.name} size="xs" />
                        <span>{nationBData.name} ({nationBData.code})</span>
                      </button>
                    </div>

                    <div className="mt-3 divide-y divide-white/5 text-xs">
                      {[
                        {
                          label: 'FIFA World Rank',
                          a: `#${nationAData.rank}`,
                          b: `#${nationBData.rank}`,
                          win: nationAData.rank < nationBData.rank ? 'A' : nationBData.rank < nationAData.rank ? 'B' : null,
                        },
                        {
                          label: 'FIFA Elo Points',
                          a: String(Math.round(nationAData.points)),
                          b: String(Math.round(nationBData.points)),
                          win: nationAData.points > nationBData.points ? 'A' : nationBData.points > nationAData.points ? 'B' : null,
                        },
                        {
                          label: 'Confederation',
                          a: nationAData.confederation,
                          b: nationBData.confederation,
                          win: null,
                        },
                        {
                          label: 'Domestic / Regional League',
                          a: [
                            nationAData.domesticLeague,
                            nationAData.confederation === 'Europe'
                              ? `ENL Div ${nationAData.division || 'B'}`
                              : 'Allover World League',
                          ]
                            .filter(Boolean)
                            .join(' · '),
                          b: [
                            nationBData.domesticLeague,
                            nationBData.confederation === 'Europe'
                              ? `ENL Div ${nationBData.division || 'B'}`
                              : 'Allover World League',
                          ]
                            .filter(Boolean)
                            .join(' · '),
                          win: null,
                        },
                        {
                          label: 'Head Coach · Style',
                          a: `${nationAData.manager} (${nationAData.style})`,
                          b: `${nationBData.manager} (${nationBData.style})`,
                          win: null,
                        },
                        {
                          label: 'World Cup Titles (Finals)',
                          a: `${nationAData.worldCupTitles} (${nationAData.worldCupFinals})`,
                          b: `${nationBData.worldCupTitles} (${nationBData.worldCupFinals})`,
                          win: nationAData.worldCupTitles > nationBData.worldCupTitles ? 'A' : nationBData.worldCupTitles > nationAData.worldCupTitles ? 'B' : null,
                        },
                        {
                          label: 'Regional Titles (ENL/AWL)',
                          a: String(nationAData.nationsLeagueTitles + nationAData.alloverLeagueTitles),
                          b: String(nationBData.nationsLeagueTitles + nationBData.alloverLeagueTitles),
                          win:
                            nationAData.nationsLeagueTitles + nationAData.alloverLeagueTitles >
                            nationBData.nationsLeagueTitles + nationBData.alloverLeagueTitles
                              ? 'A'
                              : nationBData.nationsLeagueTitles + nationBData.alloverLeagueTitles >
                                nationAData.nationsLeagueTitles + nationAData.alloverLeagueTitles
                              ? 'B'
                              : null,
                        },
                      ].map((row) => (
                        <div key={row.label} className="grid grid-cols-3 items-center py-2 font-mono tabular-nums">
                          <span className={`truncate ${row.win === 'A' ? 'font-bold text-amber-400' : 'text-slate-300'}`}>
                            {row.a}
                          </span>
                          <span className="text-center font-sans text-slate-400">{row.label}</span>
                          <span className={`truncate text-right ${row.win === 'B' ? 'font-bold text-sky-400' : 'text-slate-300'}`}>
                            {row.b}
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>
                </div>

                <section className="rounded-lg border border-white/10 bg-[#121824] p-5">
                  <h3 className="font-display text-sm font-semibold text-slate-100">
                    Recorded International Meetings ({nationH2H?.matches.length ?? 0})
                  </h3>
                  {!nationH2H || nationH2H.matches.length === 0 ? (
                    <p className="mt-3 text-xs text-slate-500">
                      {scanState === 'scanning'
                        ? 'Scanning saved seasons for international fixtures...'
                        : 'No direct World Cup, Nations League, or Allover League meetings recorded across saved seasons.'}
                    </p>
                  ) : (
                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-white/10 text-slate-400">
                            <th className="py-2 pr-3">Season</th>
                            <th className="py-2 pr-3">Competition · Stage</th>
                            <th className="py-2 text-right pr-3">Home</th>
                            <th className="py-2 text-center px-2">Score</th>
                            <th className="py-2 pl-3">Away</th>
                            <th className="py-2 text-right">xG</th>
                            <th className="py-2 pl-4">MOTM</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                          {nationH2H.matches.map((nm, idx) => (
                            <tr
                              key={`${nm.year}_${nm.stage}_${idx}`}
                              onClick={() =>
                                onInspect({
                                  kind: 'match',
                                  match: nm.match,
                                  title: `${nm.year} · ${nm.compLabel} · ${nm.stage}`,
                                  subtitle: nm.match.motm ? `MOTM: ${nm.match.motm}` : undefined,
                                })
                              }
                              className="cursor-pointer hover:bg-white/[0.04]"
                            >
                              <td className="py-2 pr-3 font-mono font-bold text-amber-400 tabular-nums">
                                {nm.year}
                              </td>
                              <td className="py-2 pr-3 text-slate-300">
                                {nm.compLabel} · <span className="font-mono text-slate-400">{nm.stage}</span>
                              </td>
                              <td className={`py-2 pr-3 text-right ${nm.match.hg > nm.match.ag ? 'font-semibold text-slate-100' : 'text-slate-300'}`}>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onInspect({ kind: 'nation', name: nm.match.h });
                                  }}
                                  className="inline-flex items-center gap-1.5 hover:text-amber-400 hover:underline"
                                >
                                  <NationFlag nation={nm.match.h} size="xs" />
                                  <span>{nm.match.h}</span>
                                </button>
                              </td>
                              <td className="py-2 px-2 text-center">
                                <span className="rounded border border-white/10 bg-[#0B0F17] px-2 py-0.5 font-mono font-bold text-amber-400 tabular-nums">
                                  {nm.match.sc}
                                </span>
                                {nm.match.pens && (
                                  <span className="ml-1 font-mono text-[10px] text-slate-400">
                                    ({nm.match.pens.H}-{nm.match.pens.A}p)
                                  </span>
                                )}
                              </td>
                              <td className={`py-2 pl-3 ${nm.match.ag > nm.match.hg ? 'font-semibold text-slate-100' : 'text-slate-300'}`}>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onInspect({ kind: 'nation', name: nm.match.a });
                                  }}
                                  className="inline-flex items-center gap-1.5 hover:text-amber-400 hover:underline"
                                >
                                  <NationFlag nation={nm.match.a} size="xs" />
                                  <span>{nm.match.a}</span>
                                </button>
                              </td>
                              <td className="py-2 text-right font-mono text-slate-400 tabular-nums">
                                {nm.match.xg[0] + nm.match.xg[1] > 0
                                  ? `${nm.match.xg[0].toFixed(1)}–${nm.match.xg[1].toFixed(1)}`
                                  : '—'}
                              </td>
                              <td className="py-2 pl-4 text-slate-300">{nm.match.motm || '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </>
            )
          )}
        </div>
      )}
    </div>
  );
}
