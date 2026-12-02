import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  FolderPlus,
  Search,
  Trash2,
  Upload,
  ChevronDown,
  X,
} from 'lucide-react';
import { NATIONAL_TEAMS_32 } from '../engine/constants';
import { getLeagueNationName, resolveNationalTeamState } from '../utils/nationHelpers';
import { NationFlag } from './common/NationFlag';
import { StudioIcon } from './common/StudioIcon';
import type {
  InspectorTarget,
  MatchesDatabase,
  SaveSlot,
  StateFile,
} from '../types/gcff';
import {
  exportClubsJson,
  exportMatchesJson,
  exportPlayersJson,
  exportStateJson,
  exportYearbookTxt,
} from '../utils/exportFiles';

interface WorkspaceBarProps {
  saves: SaveSlot[];
  activeSave: SaveSlot | null;
  activeYear: number | null;
  state: StateFile | null;
  matchesDb: MatchesDatabase | null;
  yearbookText: string;
  onSelectSave: (saveId: string) => void;
  onSelectYear: (year: number) => void;
  onOpenNewWorld: () => void;
  onOpenImport: () => void;
  onDeleteSave: (saveId: string) => void;
  onInspect: (target: InspectorTarget) => void;
  onJumpToDatabaseSearch: (query: string) => void;
  onOpenBookmarks?: () => void;
  bookmarksCount?: number;
  shortlistCount?: number;
}

interface QuickHit {
  kind: 'player' | 'retired' | 'club' | 'nation' | 'league';
  label: string;
  sub: string;
  ovr?: number;
  nation?: string;
  leagueHint?: string;
  target: InspectorTarget;
}

export function WorkspaceBar({
  saves,
  activeSave,
  activeYear,
  state,
  matchesDb,
  yearbookText,
  onSelectSave,
  onSelectYear,
  onOpenNewWorld,
  onOpenImport,
  onDeleteSave,
  onInspect,
  onJumpToDatabaseSearch,
  onOpenBookmarks,
  bookmarksCount = 0,
  shortlistCount = 0,
}: WorkspaceBarProps) {
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [searchFocused, setSearchFocused] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const exportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === 'Escape') {
        setSearchFocused(false);
        setExportOpen(false);
        setConfirmDelete(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (exportRef.current && !exportRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const quickHits = useMemo<QuickHit[]>(() => {
    const q = deferredQuery.trim().toLowerCase();
    if (!q || !state) return [];
    const hits: QuickHit[] = [];

    for (const spec of NATIONAL_TEAMS_32) {
      const nat = resolveNationalTeamState(spec.name, state);
      if (!nat) continue;
      if (
        nat.name.toLowerCase().includes(q) ||
        nat.code.toLowerCase().includes(q) ||
        nat.confederation.toLowerCase().includes(q)
      ) {
        hits.push({
          kind: 'nation',
          label: `${nat.name} (${nat.code})`,
          sub: `FIFA #${nat.world_rank} · ${nat.confederation} · ${nat.ranking_points.toFixed(0)} pts`,
          ovr: 105 - (nat.world_rank || 32),
          nation: nat.name,
          target: { kind: 'nation', name: nat.name },
        });
      }
    }

    for (const [lgCode, lgInfo] of Object.entries(state.players || {})) {
      const mappedNation = getLeagueNationName(lgCode);
      if (
        lgCode.toLowerCase().includes(q) ||
        lgInfo.name.toLowerCase().includes(q) ||
        (mappedNation && mappedNation.toLowerCase().includes(q))
      ) {
        hits.push({
          kind: 'league',
          label: `${lgCode} — ${lgInfo.name}`,
          sub: `${mappedNation ? `${mappedNation} · ` : ''}${Object.keys(lgInfo.clubs || {}).length} clubs`,
          ovr: 96,
          nation: mappedNation || undefined,
          leagueHint: lgCode,
          target: { kind: 'league', code: lgCode },
        });
      }
      for (const [cname, club] of Object.entries(lgInfo.clubs || {})) {
        if (
          cname.toLowerCase().includes(q) ||
          club.manager?.name?.toLowerCase().includes(q)
        ) {
          hits.push({
            kind: 'club',
            label: cname,
            sub: `${lgCode} · Rep ${club.reputation.toFixed(1)} · ${club.playing_style}`,
            target: { kind: 'club', name: cname, league: lgCode },
          });
        }
        for (const p of club.players || []) {
          if (
            p.name.toLowerCase().includes(q) ||
            p.id.toLowerCase().includes(q) ||
            (p.traits || []).some((t) => t.toLowerCase().includes(q))
          ) {
            hits.push({
              kind: 'player',
              label: p.name,
              sub: `${p.position} · ${cname} (${lgCode}) · ${p.age}yo · OVR ${p.overall}`,
              ovr: p.overall,
              target: { kind: 'player', name: p.name, club: cname, league: lgCode, id: p.id },
            });
          }
        }
      }
    }

    for (const rp of state.retired_players || []) {
      if (rp.name.toLowerCase().includes(q) || rp.club_at_retirement.toLowerCase().includes(q)) {
        hits.push({
          kind: 'retired',
          label: rp.name,
          sub: `Retired ${rp.retired_year} · ${rp.position} · ${rp.club_at_retirement} · ${rp.career_stats?.goals || 0}G`,
          ovr: rp.overall_at_retirement,
          target: {
            kind: 'player',
            name: rp.name,
            club: rp.club_at_retirement,
            league: rp.league_at_retirement,
            retired: true,
            id: rp.id,
          },
        });
      }
    }

    hits.sort((a, b) => (b.ovr ?? 100) - (a.ovr ?? 100));
    return hits.slice(0, 12);
  }, [deferredQuery, state]);

  if (!state || !activeSave) return null;

  return (
    <div className="border-b border-white/10 bg-[#111723]">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-6 py-2.5">
        {/* Left: Save & Season Selector */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label htmlFor="save-select" className="text-xs text-slate-400 whitespace-nowrap">
              Universe
            </label>
            <select
              id="save-select"
              value={activeSave.id}
              onChange={(e) => onSelectSave(e.target.value)}
              className="rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs font-medium text-slate-100 focus:border-amber-400 focus:outline-none"
            >
              {saves.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.years[0]}–{s.latestYear})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="year-select" className="text-xs text-slate-400 whitespace-nowrap">
              Season
            </label>
            <select
              id="year-select"
              value={activeYear ?? activeSave.latestYear}
              onChange={(e) => onSelectYear(Number(e.target.value))}
              className="rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 font-mono text-xs font-semibold text-amber-400 tabular-nums focus:border-amber-400 focus:outline-none"
            >
              {activeSave.years.map((y) => (
                <option key={y} value={y}>
                  {y} {y % 4 === 0 ? '(CWC)' : y % 4 === 2 ? '(WC)' : ''}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={onOpenNewWorld}
            title="Generate a new football universe"
            className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-white/[0.08] hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <FolderPlus className="h-3.5 w-3.5" />
            New World
          </button>

          {confirmDelete ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setConfirmDelete(false);
                  onDeleteSave(activeSave.id);
                }}
                className="rounded-md bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-500 whitespace-nowrap"
              >
                Confirm Delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="rounded-md border border-white/10 px-2 py-1 text-xs text-slate-300 hover:text-white"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              title="Delete current universe"
              className="inline-flex items-center rounded-md border border-white/10 bg-white/[0.03] p-1.5 text-slate-400 hover:border-red-500/40 hover:text-red-400 transition-colors"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Center/Right: Global Search + Import + Export */}
        <div className="flex flex-1 items-center justify-end gap-2.5 min-w-[260px]">
          <div className="relative w-full max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              ref={searchRef}
              type="text"
              value={query}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && query.trim()) {
                  onJumpToDatabaseSearch(query.trim());
                  setSearchFocused(false);
                }
              }}
              placeholder="Search players, clubs, nations, leagues, traits... ( / )"
              className="w-full rounded-md border border-white/10 bg-[#0B0F17] py-1.5 pl-8 pr-8 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}

            {searchFocused && query.trim().length > 0 && (
              <div className="absolute left-0 right-0 top-full z-40 mt-1.5 overflow-hidden rounded-lg border border-white/15 bg-[#121824] shadow-2xl">
                {quickHits.length === 0 ? (
                  <div className="px-4 py-3 text-xs text-slate-400">
                    No matching player or club in Season {state.meta.year}.
                  </div>
                ) : (
                  <div className="divide-y divide-white/5">
                    {quickHits.map((hit, idx) => (
                      <button
                        key={`${hit.label}_${idx}`}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          onInspect(hit.target);
                          setSearchFocused(false);
                        }}
                        className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-white/[0.05] transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 truncate text-xs font-semibold text-slate-100">
                            {hit.nation && (
                              <NationFlag nation={hit.nation} leagueHint={hit.leagueHint} size="xs" />
                            )}
                            <span className="truncate">{hit.label}</span>
                          </div>
                          <div className="truncate text-[11px] text-slate-400">{hit.sub}</div>
                        </div>
                        <span className="shrink-0 text-[11px] font-medium text-amber-400">
                          {hit.kind === 'nation'
                            ? 'Nation'
                            : hit.kind === 'league'
                            ? 'League'
                            : hit.kind === 'club'
                            ? 'Club'
                            : hit.kind === 'retired'
                            ? 'Retired'
                            : 'Active'}
                        </span>
                      </button>
                    ))}
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        onJumpToDatabaseSearch(query.trim());
                        setSearchFocused(false);
                      }}
                      className="flex w-full items-center justify-center bg-white/[0.03] px-3 py-2 text-xs font-medium text-amber-400 hover:bg-white/[0.06]"
                    >
                      View all results in Database →
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {onOpenBookmarks && (
            <button
              type="button"
              onClick={onOpenBookmarks}
              className="inline-flex items-center gap-1.5 rounded-md border border-amber-400/30 bg-amber-400/10 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-400/20 transition-colors whitespace-nowrap shrink-0"
              title="View saved bookmarks and player shortlist"
            >
              <span className="inline-flex items-center gap-1">
                <StudioIcon name="star" size="xs" alt="Bookmarks" />
                <span>Bookmarks</span>
              </span>
              <span className="font-mono text-[11px] text-amber-400">({bookmarksCount})</span>
              <span className="mx-0.5 text-amber-500/50">·</span>
              <span className="inline-flex items-center gap-1">
                <StudioIcon name="shortlist" size="xs" alt="Shortlist" />
                <span>Shortlist</span>
              </span>
              <span className="font-mono text-[11px] text-emerald-400">({shortlistCount})</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenImport}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/[0.08] transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="h-3.5 w-3.5" />
            Import JSON
          </button>

          <div className="relative" ref={exportRef}>
            <button
              type="button"
              onClick={() => setExportOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/[0.08] transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              Export
              <ChevronDown className="h-3 w-3 text-slate-400" />
            </button>

            {exportOpen && (
              <div className="absolute right-0 top-full z-40 mt-1.5 w-56 rounded-lg border border-white/15 bg-[#121824] py-1 shadow-2xl">
                <button
                  type="button"
                  onClick={() => {
                    exportStateJson(state);
                    setExportOpen(false);
                  }}
                  className="flex w-full items-center justify-between px-3.5 py-2 text-left text-xs text-slate-200 hover:bg-white/[0.06]"
                >
                  <span>state_{state.meta.year}.json</span>
                  <span className="text-[11px] text-slate-400">Save</span>
                </button>
                {matchesDb && (
                  <button
                    type="button"
                    onClick={() => {
                      exportMatchesJson(matchesDb);
                      setExportOpen(false);
                    }}
                    className="flex w-full items-center justify-between px-3.5 py-2 text-left text-xs text-slate-200 hover:bg-white/[0.06]"
                  >
                    <span>db_matches_{state.meta.year}.json</span>
                    <span className="text-[11px] text-slate-400">Matches</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    exportYearbookTxt(state.meta.year, yearbookText);
                    setExportOpen(false);
                  }}
                  className="flex w-full items-center justify-between px-3.5 py-2 text-left text-xs text-slate-200 hover:bg-white/[0.06]"
                >
                  <span>yearbook_{state.meta.year}.txt</span>
                  <span className="text-[11px] text-slate-400">Almanac</span>
                </button>
                <div className="my-1 border-t border-white/10" />
                <button
                  type="button"
                  onClick={() => {
                    exportClubsJson(state);
                    setExportOpen(false);
                  }}
                  className="flex w-full items-center justify-between px-3.5 py-2 text-left text-xs text-slate-300 hover:bg-white/[0.06]"
                >
                  <span>gcff_{state.meta.year}_clubs.json</span>
                  <span className="text-[11px] text-slate-500">Clubs</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exportPlayersJson(state);
                    setExportOpen(false);
                  }}
                  className="flex w-full items-center justify-between px-3.5 py-2 text-left text-xs text-slate-300 hover:bg-white/[0.06]"
                >
                  <span>gcff_{state.meta.year}_players.json</span>
                  <span className="text-[11px] text-slate-500">Players</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
