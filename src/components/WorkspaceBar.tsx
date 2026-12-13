import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  FolderPlus,
  Loader2,
  Pencil,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { describeWeekPhase, getWindowStateForWeek } from '../engine/weeklySimulator';
import { NATIONAL_TEAMS_32 } from '../engine/constants';
import { computeManagerRating } from '../engine/managerAI';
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
  activeWeek?: number | null;
  availableWeeks?: number[];
  isSwitchingYear?: boolean;
  isSwitchingWeek?: boolean;
  isViewingPastSnapshot?: boolean;
  state: StateFile | null;
  matchesDb: MatchesDatabase | null;
  yearbookText: string;
  onSelectSave: (saveId: string) => void;
  onSelectYear: (year: number) => void;
  onSelectWeek?: (week: number) => void;
  onJumpToLive?: () => void;
  onResumeFromWeek?: () => void;
  onRenameSave?: (saveId: string, newName: string) => Promise<void> | void;
  onOpenNewWorld: () => void;
  onOpenImport: () => void;
  onDeleteSave: (saveId: string) => void;
  onInspect: (target: InspectorTarget) => void;
  onJumpToDatabaseSearch: (query: string) => void;
  onOpenBookmarks?: () => void;
  bookmarksCount?: number;
  shortlistCount?: number;
  driveConnected?: boolean;
}

interface QuickHit {
  kind: 'player' | 'retired' | 'club' | 'nation' | 'league' | 'manager';
  kindLabel?: string;
  label: string;
  sub: string;
  ovr?: number;
  matchRank?: number;
  nation?: string;
  leagueHint?: string;
  target: InspectorTarget;
}

function scoreQueryMatch(q: string, candidate: string, alt?: string): number {
  const c = candidate.toLowerCase();
  const a = (alt || '').toLowerCase();
  if (c === q || (a && a === q)) return 0;
  if (c.startsWith(q) || (a && a.startsWith(q))) return 1;
  return 2;
}

export function WorkspaceBar({
  saves,
  activeSave,
  activeYear,
  activeWeek = null,
  availableWeeks = [],
  isSwitchingYear = false,
  isSwitchingWeek = false,
  isViewingPastSnapshot = false,
  state,
  matchesDb,
  yearbookText,
  onSelectSave,
  onSelectYear,
  onSelectWeek,
  onJumpToLive,
  onResumeFromWeek,
  onRenameSave,
  onOpenNewWorld,
  onOpenImport,
  onDeleteSave,
  onInspect,
  onJumpToDatabaseSearch,
  onOpenBookmarks,
  bookmarksCount = 0,
  shortlistCount = 0,
  driveConnected = false,
}: WorkspaceBarProps) {
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [searchFocused, setSearchFocused] = useState(false);
  const [activeHitIdx, setActiveHitIdx] = useState(-1);
  const [exportOpen, setExportOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmRewind, setConfirmRewind] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState('');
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
        setActiveHitIdx(-1);
        setExportOpen(false);
        setConfirmDelete(false);
        setConfirmRewind(false);
        setRenaming(false);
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

  useEffect(() => {
    setRenaming(false);
    setConfirmRewind(false);
    setConfirmDelete(false);
  }, [activeSave?.id, activeYear, activeWeek]);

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
          matchRank: scoreQueryMatch(q, nat.name, nat.code),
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
          matchRank: scoreQueryMatch(q, lgCode, lgInfo.name),
          nation: mappedNation || undefined,
          leagueHint: lgCode,
          target: { kind: 'league', code: lgCode },
        });
      }
      for (const [cname, club] of Object.entries(lgInfo.clubs || {})) {
        if (cname.toLowerCase().includes(q)) {
          hits.push({
            kind: 'club',
            label: cname,
            sub: `${lgCode} · Rep ${club.reputation.toFixed(1)} · ${club.playing_style}`,
            ovr: Math.round(70 + club.reputation * 5),
            matchRank: scoreQueryMatch(q, cname),
            target: { kind: 'club', name: cname, league: lgCode },
          });
        }
        if (club.manager?.name && club.manager.name.toLowerCase().includes(q)) {
          const m = club.manager;
          const rtg = computeManagerRating(m, club.reputation ?? 3.3);
          hits.push({
            kind: 'manager',
            kindLabel: 'Manager',
            label: m.name,
            sub: `${cname} (${lgCode}) · Rating ${rtg} · ${m.preferred_style}`,
            ovr: rtg,
            matchRank: scoreQueryMatch(q, m.name),
            nation: m.nationality,
            target: {
              kind: 'manager',
              id: m.id,
              name: m.name,
              club: cname,
              league: lgCode,
              status: 'active',
            },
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
              matchRank: scoreQueryMatch(q, p.name, p.id),
              target: { kind: 'player', name: p.name, club: cname, league: lgCode, id: p.id },
            });
          }
        }
      }
    }

    for (const pm of state.manager_pool || []) {
      if (pm.name.toLowerCase().includes(q) || (pm.last_club || '').toLowerCase().includes(q)) {
        hits.push({
          kind: 'manager',
          kindLabel: 'Pool Mgr',
          label: pm.name,
          sub: `Free Agent${pm.last_club ? ` (ex-${pm.last_club})` : ''} · Rating ${pm.rating} · ${pm.preferred_style}`,
          ovr: pm.rating,
          matchRank: scoreQueryMatch(q, pm.name),
          nation: pm.nationality,
          target: { kind: 'manager', id: pm.id, name: pm.name, status: 'pool' },
        });
      }
    }

    for (const rm of state.retired_managers || []) {
      if (rm.name.toLowerCase().includes(q) || (rm.last_club || '').toLowerCase().includes(q)) {
        hits.push({
          kind: 'manager',
          kindLabel: 'Ret. Mgr',
          label: rm.name,
          sub: `Retired ${rm.retired_year}${rm.last_club ? ` (${rm.last_club})` : ''} · Rating ${rm.rating}`,
          ovr: rm.rating,
          matchRank: scoreQueryMatch(q, rm.name),
          nation: rm.nationality,
          target: { kind: 'manager', id: rm.id, name: rm.name, status: 'retired' },
        });
      }
    }

    for (const rp of state.retired_players || []) {
      if (rp.name.toLowerCase().includes(q) || rp.club_at_retirement.toLowerCase().includes(q)) {
        hits.push({
          kind: 'retired',
          label: rp.name,
          sub: `Retired ${rp.retired_year} · ${rp.position} · ${rp.club_at_retirement} · ${rp.career_stats?.goals || 0}G`,
          ovr: rp.overall_at_retirement,
          matchRank: scoreQueryMatch(q, rp.name, rp.id),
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

    hits.sort((a, b) => (a.matchRank ?? 2) - (b.matchRank ?? 2) || (b.ovr ?? 100) - (a.ovr ?? 100));
    return hits.slice(0, 12);
  }, [deferredQuery, state]);

  useEffect(() => {
    setActiveHitIdx(-1);
  }, [deferredQuery]);

  if (!state || !activeSave) return null;

  const currentYearVal = activeYear ?? activeSave.latestYear;
  const yearIdx = activeSave.years.indexOf(currentYearVal);
  const prevYearVal = yearIdx > 0 ? activeSave.years[yearIdx - 1] : null;
  const nextYearVal = yearIdx >= 0 && yearIdx < activeSave.years.length - 1 ? activeSave.years[yearIdx + 1] : null;

  const resolvedWeek =
    activeWeek ??
    state.live_season?.currentWeek ??
    state.meta?.currentWeek ??
    null;
  const sortedWeeks = availableWeeks.length > 0
    ? availableWeeks
    : resolvedWeek !== null
    ? [resolvedWeek]
    : [];
  const weekIdx = resolvedWeek !== null ? sortedWeeks.indexOf(resolvedWeek) : -1;
  const prevWeekVal = weekIdx > 0 ? sortedWeeks[weekIdx - 1] : null;
  const nextWeekVal = weekIdx >= 0 && weekIdx < sortedWeeks.length - 1 ? sortedWeeks[weekIdx + 1] : null;

  const livePhaseInfo =
    state.live_season && resolvedWeek !== null
      ? {
          label:
            state.live_season.phaseLabel ||
            describeWeekPhase(resolvedWeek, currentYearVal, state.live_season.league_mw_week_map || {}).phaseLabel,
          windowState: state.live_season.windowState ?? getWindowStateForWeek(resolvedWeek),
        }
      : resolvedWeek !== null
      ? {
          label: describeWeekPhase(resolvedWeek, currentYearVal, {}).phaseLabel,
          windowState: getWindowStateForWeek(resolvedWeek),
        }
      : null;

  const canResumeHere =
    Boolean(isViewingPastSnapshot) &&
    currentYearVal === activeSave.latestYear &&
    resolvedWeek !== null &&
    resolvedWeek < (activeSave.currentWeek ?? 52) &&
    Boolean(onResumeFromWeek);

  const submitRename = async () => {
    const trimmed = renameDraft.trim();
    if (trimmed && trimmed !== activeSave.name && onRenameSave) {
      await onRenameSave(activeSave.id, trimmed);
    }
    setRenaming(false);
  };

  return (
    <div className="border-b border-white/10 bg-[#111723]">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-6 py-2.5">
        {/* Left: Save & Season Selector */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <label htmlFor="save-select" className="text-xs text-slate-400 whitespace-nowrap">
              Universe
            </label>
            {renaming ? (
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  autoFocus
                  value={renameDraft}
                  onChange={(e) => setRenameDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void submitRename();
                    else if (e.key === 'Escape') setRenaming(false);
                  }}
                  maxLength={48}
                  aria-label="Rename universe"
                  className="w-40 rounded-md border border-amber-400/60 bg-[#0B0F17] px-2 py-1 text-xs font-medium text-slate-100 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void submitRename()}
                  className="rounded border border-emerald-500/40 bg-emerald-500/15 p-1 text-emerald-300 hover:bg-emerald-500/25"
                  title="Save name"
                >
                  <Check className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setRenaming(false)}
                  className="rounded border border-white/10 p-1 text-slate-400 hover:text-white"
                  title="Cancel rename"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <>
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
                {onRenameSave && (
                  <button
                    type="button"
                    onClick={() => {
                      setRenameDraft(activeSave.name);
                      setRenaming(true);
                    }}
                    title="Rename current universe"
                    className="inline-flex items-center rounded-md border border-white/10 bg-white/[0.03] p-1.5 text-slate-400 hover:border-amber-400/40 hover:text-amber-300 transition-colors"
                  >
                    <Pencil className="h-3 w-3" />
                  </button>
                )}
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <label htmlFor="year-select" className="text-xs text-slate-400 whitespace-nowrap">
              Season
            </label>
            {activeSave.years.length > 1 && (
              <button
                type="button"
                disabled={prevYearVal === null}
                onClick={() => prevYearVal !== null && onSelectYear(prevYearVal)}
                title={prevYearVal !== null ? `Previous Season (${prevYearVal})` : 'Oldest saved season'}
                className="inline-flex items-center rounded-md border border-white/10 bg-[#0B0F17] p-1.5 text-slate-300 hover:border-amber-400/40 hover:text-amber-300 disabled:opacity-30 disabled:pointer-events-none transition-colors"
                aria-label="Previous season"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
            )}
            <select
              id="year-select"
              value={currentYearVal}
              onChange={(e) => onSelectYear(Number(e.target.value))}
              className="rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 font-mono text-xs font-semibold text-amber-400 tabular-nums focus:border-amber-400 focus:outline-none"
            >
              {activeSave.years.map((y) => (
                <option key={y} value={y}>
                  {y} {y % 4 === 0 ? '(CWC)' : y % 4 === 2 ? '(WC)' : ''}
                </option>
              ))}
            </select>
            {activeSave.years.length > 1 && (
              <button
                type="button"
                disabled={nextYearVal === null}
                onClick={() => nextYearVal !== null && onSelectYear(nextYearVal)}
                title={nextYearVal !== null ? `Next Season (${nextYearVal})` : 'Latest saved season'}
                className="inline-flex items-center rounded-md border border-white/10 bg-[#0B0F17] p-1.5 text-slate-300 hover:border-amber-400/40 hover:text-amber-300 disabled:opacity-30 disabled:pointer-events-none transition-colors"
                aria-label="Next season"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            )}
            {isSwitchingYear && (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400 shrink-0" aria-label="Loading season" />
            )}
          </div>

          {sortedWeeks.length > 0 && resolvedWeek !== null && onSelectWeek && (
            <div className="flex items-center gap-1.5">
              <label htmlFor="week-select" className="text-xs text-slate-400 whitespace-nowrap">
                Week
              </label>
              {sortedWeeks.length > 1 && (
                <button
                  type="button"
                  disabled={prevWeekVal === null}
                  onClick={() => prevWeekVal !== null && onSelectWeek(prevWeekVal)}
                  title={prevWeekVal !== null ? `Previous Week (Wk ${prevWeekVal})` : 'Earliest saved week'}
                  className="inline-flex items-center rounded-md border border-white/10 bg-[#0B0F17] p-1.5 text-slate-300 hover:border-amber-400/40 hover:text-amber-300 disabled:opacity-30 disabled:pointer-events-none transition-colors"
                  aria-label="Previous week"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
              )}
              <select
                id="week-select"
                value={resolvedWeek}
                onChange={(e) => onSelectWeek(Number(e.target.value))}
                className="rounded-md border border-white/10 bg-[#0B0F17] px-2 py-1.5 font-mono text-xs font-semibold text-sky-300 tabular-nums focus:border-amber-400 focus:outline-none"
              >
                {sortedWeeks.map((w) => (
                  <option key={w} value={w}>
                    Wk {w}/52
                  </option>
                ))}
              </select>
              {sortedWeeks.length > 1 && (
                <button
                  type="button"
                  disabled={nextWeekVal === null}
                  onClick={() => nextWeekVal !== null && onSelectWeek(nextWeekVal)}
                  title={nextWeekVal !== null ? `Next Week (Wk ${nextWeekVal})` : 'Latest week in this season'}
                  className="inline-flex items-center rounded-md border border-white/10 bg-[#0B0F17] p-1.5 text-slate-300 hover:border-amber-400/40 hover:text-amber-300 disabled:opacity-30 disabled:pointer-events-none transition-colors"
                  aria-label="Next week"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              )}
              {isSwitchingWeek && (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400 shrink-0" aria-label="Loading week" />
              )}
            </div>
          )}

          {livePhaseInfo && (
            <div className="hidden xl:flex items-center gap-2 border-l border-white/10 pl-3 text-[11px]">
              <span className="font-medium text-slate-300 whitespace-nowrap">{livePhaseInfo.label}</span>
              {livePhaseInfo.windowState ? (
                <span
                  className={`border px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide whitespace-nowrap ${
                    livePhaseInfo.windowState.isDeadlineDay
                      ? 'border-red-500/50 bg-red-500/15 text-red-300'
                      : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  }`}
                >
                  {livePhaseInfo.windowState.isDeadlineDay
                    ? `${livePhaseInfo.windowState.windowName} Deadline Day`
                    : `${livePhaseInfo.windowState.windowName} Window · Closes Wk ${livePhaseInfo.windowState.closesWeek}`}
                </span>
              ) : (
                <span className="border border-white/10 bg-white/[0.03] px-1.5 py-0.5 font-mono text-[10px] text-slate-400 whitespace-nowrap">
                  Window Closed
                </span>
              )}
            </div>
          )}

          {isViewingPastSnapshot && onJumpToLive && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onJumpToLive}
                className="inline-flex items-center gap-1 rounded-md border border-sky-400/40 bg-sky-400/15 px-2.5 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-400/25 transition-colors whitespace-nowrap shrink-0"
              >
                Jump to Live
              </button>
              {canResumeHere && (
                confirmRewind ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmRewind(false);
                        onResumeFromWeek?.();
                      }}
                      className="rounded-md bg-amber-400 px-2.5 py-1 text-xs font-semibold text-[#0B0F17] hover:bg-amber-300 whitespace-nowrap"
                    >
                      Overwrite Future Wks?
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmRewind(false)}
                      className="rounded-md border border-white/10 px-2 py-1 text-xs text-slate-300 hover:text-white"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmRewind(true)}
                    title={`Discard weeks after Wk ${resolvedWeek} and resume simulating from here`}
                    className="inline-flex items-center gap-1 rounded-md border border-amber-400/40 bg-amber-400/10 px-2.5 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-400/20 transition-colors whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Resume from Wk {resolvedWeek}
                  </button>
                )
              )}
            </div>
          )}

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
                {driveConnected ? 'Confirm Delete (Local + Drive)' : 'Confirm Delete'}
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
              title={driveConnected ? 'Delete current universe (from browser & Google Drive)' : 'Delete current universe'}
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
                if (!query.trim()) return;
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setSearchFocused(true);
                  const maxIdx = quickHits.length > 0 ? quickHits.length : -1;
                  setActiveHitIdx((prev) => (prev >= maxIdx ? 0 : prev + 1));
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setSearchFocused(true);
                  const maxIdx = quickHits.length > 0 ? quickHits.length : -1;
                  setActiveHitIdx((prev) => (prev <= 0 ? maxIdx : prev - 1));
                } else if (e.key === 'Enter') {
                  e.preventDefault();
                  if (activeHitIdx >= 0 && activeHitIdx < quickHits.length) {
                    onInspect(quickHits[activeHitIdx].target);
                    setSearchFocused(false);
                    setActiveHitIdx(-1);
                  } else {
                    onJumpToDatabaseSearch(query.trim());
                    setSearchFocused(false);
                    setActiveHitIdx(-1);
                  }
                }
              }}
              placeholder="Search players, managers, clubs, nations, traits... ( / )"
              className="w-full rounded-md border border-white/10 bg-[#0B0F17] py-1.5 pl-8 pr-8 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setActiveHitIdx(-1);
                }}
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
                    No matching entity in Season {state.meta.year}.
                  </div>
                ) : (
                  <div className="divide-y divide-white/5">
                    {quickHits.map((hit, idx) => (
                      <button
                        key={`${hit.kind}_${hit.label}_${idx}`}
                        type="button"
                        onMouseEnter={() => setActiveHitIdx(idx)}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          onInspect(hit.target);
                          setSearchFocused(false);
                        }}
                        className={`flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors ${
                          activeHitIdx === idx ? 'bg-amber-400/10' : 'hover:bg-white/[0.05]'
                        }`}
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
                          {hit.kindLabel
                            ? hit.kindLabel
                            : hit.kind === 'nation'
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
                      onMouseEnter={() => setActiveHitIdx(quickHits.length)}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        onJumpToDatabaseSearch(query.trim());
                        setSearchFocused(false);
                      }}
                      className={`flex w-full items-center justify-center px-3 py-2 text-xs font-medium text-amber-400 transition-colors ${
                        activeHitIdx === quickHits.length ? 'bg-amber-400/15' : 'bg-white/[0.03] hover:bg-white/[0.06]'
                      }`}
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
