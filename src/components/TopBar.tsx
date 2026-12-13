import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Cloud, CloudOff, FastForward, History, Play } from 'lucide-react';
import { CURRENT_GENERATION } from '../data/changelog';
import {
  SUMMER_WINDOW_END,
  WINTER_WINDOW_END,
  type WeeklyAdvanceMode,
} from '../engine/weeklySimulator';
import { Gen11Logo } from './common/Gen11Logo';
import type { AppSection } from '../types/gcff';

interface TopBarProps {
  activeSection: AppSection;
  onNavigate: (section: AppSection) => void;
  hasActiveWorld: boolean;
  currentYear: number | null;
  currentWeek?: number | null;
  seasonEnded?: boolean;
  isViewingPastSnapshot?: boolean;
  onPrimaryAction: () => void;
  isSimulating: boolean;
  onOpenLiveEditor?: () => void;
  onOpenUpdates?: () => void;
  onOpenDriveSync?: () => void;
  driveConnected?: boolean;
  driveNeedsReconnect?: boolean;
  drivePendingCount?: number;
  onSimulateWeek?: () => void;
  onAdvanceWeeks?: (mode: WeeklyAdvanceMode, count?: number) => void;
  onStartNextSeason?: () => void;
}

const NAV_ITEMS: Array<{ id: AppSection; label: string; alwaysEnabled?: boolean }> = [
  { id: 'overview', label: 'Live Hub' },
  { id: 'database', label: 'Database' },
  { id: 'competitions', label: 'Competitions' },
  { id: 'awards', label: 'Awards' },
  { id: 'records', label: 'Records' },
  { id: 'testing', label: 'Testing', alwaysEnabled: true },
];

export function TopBar({
  activeSection,
  onNavigate,
  hasActiveWorld,
  currentYear,
  currentWeek = 0,
  seasonEnded = false,
  isViewingPastSnapshot = false,
  onPrimaryAction,
  isSimulating,
  onOpenLiveEditor,
  onOpenUpdates,
  onOpenDriveSync,
  driveConnected = false,
  driveNeedsReconnect = false,
  drivePendingCount = 0,
  onSimulateWeek,
  onAdvanceWeeks,
  onStartNextSeason,
}: TopBarProps) {
  const [advanceOpen, setAdvanceOpen] = useState(false);
  const advanceRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (advanceRef.current && !advanceRef.current.contains(e.target as Node)) {
        setAdvanceOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAdvanceOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const safeWeek = currentWeek ?? 0;
  const nextWeek = Math.min(52, safeWeek + 1);
  const isEnd = Boolean(seasonEnded || safeWeek >= 52);

  return (
    <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0B0F17]/[0.98]">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-x-5 gap-y-2 px-4 sm:px-6 py-3">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('overview')}
          className="font-display text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0 hover:text-amber-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded"
        >
          GCFF Studio
        </button>

        {/* Zone 2: Non-scrollable navigation links */}
        <nav
          className="order-3 w-full lg:order-2 lg:w-auto flex flex-wrap items-center gap-x-4 gap-y-1.5 xl:gap-x-6 border-t border-white/5 pt-2 lg:border-t-0 lg:pt-0"
          aria-label="Primary navigation"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            const isClickable = Boolean(hasActiveWorld || item.alwaysEnabled);
            return (
              <button
                key={item.id}
                type="button"
                disabled={!isClickable}
                onClick={() => onNavigate(item.id)}
                className={`relative py-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded ${
                  !isClickable
                    ? 'text-slate-600 cursor-not-allowed'
                    : isActive
                    ? item.id === 'testing'
                      ? 'text-sky-400'
                      : 'text-amber-400'
                    : item.id === 'testing'
                    ? 'text-sky-300/80 hover:text-sky-300'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className={`absolute inset-x-0 -bottom-0.5 h-[2px] ${
                      item.id === 'testing' ? 'bg-sky-400' : 'bg-amber-400'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Updates + Ask AI + Live Editor + Primary Weekly CTA + Advance + Secondary Season Sim */}
        <div className="order-2 lg:order-3 flex items-center gap-2 shrink-0">
          {onOpenUpdates && (
            <button
              type="button"
              onClick={onOpenUpdates}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-300 border border-white/10 bg-white/[0.04] hover:bg-white/[0.09] hover:text-white rounded-md transition-colors whitespace-nowrap shrink-0"
              title={`Update Logs (${CURRENT_GENERATION})`}
            >
              <History className="h-3.5 w-3.5 text-amber-400" />
              <span className="hidden sm:inline">Updates</span>
              <Gen11Logo size="xs" />
            </button>
          )}
          {onOpenDriveSync && (
            <button
              type="button"
              onClick={onOpenDriveSync}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border rounded-md transition-colors whitespace-nowrap shrink-0 ${
                driveNeedsReconnect
                  ? 'border-amber-400/40 bg-amber-400/10 text-amber-300 hover:bg-amber-400/20'
                  : driveConnected
                  ? 'border-sky-400/40 bg-sky-400/10 text-sky-200 hover:bg-sky-400/20'
                  : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/[0.09] hover:text-white'
              }`}
              title={
                driveNeedsReconnect
                  ? 'Google Drive session expired — click to reconnect'
                  : driveConnected
                  ? 'Google Drive Sync connected'
                  : 'Connect Google Drive for cloud backup & sync'
              }
            >
              {driveConnected ? (
                <Cloud className="h-3.5 w-3.5 text-sky-400" />
              ) : (
                <CloudOff className="h-3.5 w-3.5 text-slate-400" />
              )}
              <span className="hidden md:inline">
                {driveNeedsReconnect ? 'Reconnect Drive' : driveConnected ? 'Drive Sync' : 'Cloud Sync'}
              </span>
              {drivePendingCount > 0 && (
                <span className="rounded bg-amber-400 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#0B0F17] leading-none">
                  {drivePendingCount}
                </span>
              )}
            </button>
          )}
          {hasActiveWorld && onOpenLiveEditor && (
            <button
              type="button"
              disabled={isSimulating}
              onClick={onOpenLiveEditor}
              className="px-2.5 py-2 text-xs font-semibold text-slate-300 border border-white/15 bg-white/5 hover:bg-white/10 hover:text-white disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0"
              title="In-Game Live Editor (Edit players, transfers, club finances & reputation)"
            >
              Live Editor
            </button>
          )}

          {hasActiveWorld ? (
            <>
              {/* Secondary Batch Season Sim */}
              <button
                type="button"
                disabled={isSimulating}
                onClick={onPrimaryAction}
                title="Batch Season Simulator (fast multi-season simulation)"
                className="px-2.5 py-2 text-xs font-semibold text-slate-300 border border-white/15 bg-white/[0.04] hover:bg-white/10 hover:text-white disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                Season Sim
              </button>

              {/* Quick Advance Dropdown */}
              {onAdvanceWeeks && (
                <div className="relative" ref={advanceRef}>
                  <button
                    type="button"
                    disabled={isSimulating || isEnd || isViewingPastSnapshot}
                    onClick={() => setAdvanceOpen((v) => !v)}
                    title={
                      isViewingPastSnapshot
                        ? 'Viewing past snapshot — jump to live week or resume here'
                        : isEnd
                        ? 'Season ended — start next season'
                        : 'Quick advance multiple weeks'
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-semibold text-slate-200 border border-white/15 bg-white/[0.06] hover:bg-white/12 hover:text-white disabled:opacity-45 disabled:cursor-not-allowed rounded-md transition-colors whitespace-nowrap shrink-0"
                  >
                    <FastForward className="h-3.5 w-3.5 text-amber-400" />
                    <span>+Advance</span>
                    <ChevronDown className="h-3 w-3 text-slate-400" />
                  </button>

                  {advanceOpen && (
                    <div className="absolute right-0 top-full z-40 mt-1.5 w-52 rounded-lg border border-white/15 bg-[#121824] py-1 shadow-2xl">
                      <button
                        type="button"
                        onClick={() => {
                          setAdvanceOpen(false);
                          onAdvanceWeeks('count', 4);
                        }}
                        className="flex w-full items-center justify-between px-3.5 py-2 text-left text-xs text-slate-200 hover:bg-white/[0.06]"
                      >
                        <span>+4 Weeks</span>
                        <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                          → Wk {Math.min(52, safeWeek + 4)}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAdvanceOpen(false);
                          onAdvanceWeeks('next_event');
                        }}
                        className="flex w-full items-center justify-between px-3.5 py-2 text-left text-xs text-slate-200 hover:bg-white/[0.06]"
                      >
                        <span>Next Major Event</span>
                        <span className="font-mono text-[11px] text-amber-400">Milestone</span>
                      </button>
                      {safeWeek < WINTER_WINDOW_END && (
                        <button
                          type="button"
                          onClick={() => {
                            setAdvanceOpen(false);
                            onAdvanceWeeks('deadline');
                          }}
                          className="flex w-full items-center justify-between px-3.5 py-2 text-left text-xs text-slate-200 hover:bg-white/[0.06]"
                        >
                          <span>
                            {safeWeek < SUMMER_WINDOW_END ? 'Summer Deadline Day' : 'Winter Deadline Day'}
                          </span>
                          <span className="font-mono text-[11px] text-emerald-400 tabular-nums">
                            Wk {safeWeek < SUMMER_WINDOW_END ? SUMMER_WINDOW_END : WINTER_WINDOW_END}
                          </span>
                        </button>
                      )}
                      <div className="my-1 border-t border-white/10" />
                      <button
                        type="button"
                        onClick={() => {
                          setAdvanceOpen(false);
                          onAdvanceWeeks('season_end');
                        }}
                        className="flex w-full items-center justify-between px-3.5 py-2 text-left text-xs font-medium text-amber-300 hover:bg-white/[0.06]"
                      >
                        <span>End of Season</span>
                        <span className="font-mono text-[11px] text-amber-400 tabular-nums">Wk 52</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Primary Weekly CTA */}
              {isEnd ? (
                <button
                  type="button"
                  disabled={isSimulating || isViewingPastSnapshot}
                  onClick={onStartNextSeason ?? onPrimaryAction}
                  title={
                    isViewingPastSnapshot
                      ? 'Viewing past snapshot — jump to live week to start next season'
                      : `Roll over to Season ${(currentYear ?? 2026) + 1} Week 0`
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0B0F17] bg-amber-400 hover:bg-amber-300 disabled:opacity-55 disabled:cursor-not-allowed rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0F17]"
                >
                  <Play className="h-3.5 w-3.5" />
                  {isSimulating ? 'Rolling Over...' : `Start ${(currentYear ?? 2026) + 1}`}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isSimulating || isViewingPastSnapshot}
                  onClick={onSimulateWeek ?? onPrimaryAction}
                  title={
                    isViewingPastSnapshot
                      ? 'Viewing historical week — click Jump to Live or Resume from Week in the workspace bar'
                      : `Simulate Week ${nextWeek} of 52`
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0B0F17] bg-amber-400 hover:bg-amber-300 disabled:opacity-55 disabled:cursor-not-allowed rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0F17]"
                >
                  <Play className="h-3.5 w-3.5" />
                  {isSimulating ? 'Simulating...' : `Sim Week ${nextWeek}`}
                </button>
              )}
            </>
          ) : (
            <button
              type="button"
              disabled={isSimulating}
              onClick={onPrimaryAction}
              className="px-4 py-2 text-xs font-semibold text-[#0B0F17] bg-amber-400 hover:bg-amber-300 disabled:opacity-60 disabled:cursor-wait rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0F17]"
            >
              {isSimulating ? 'Simulating...' : 'Create World'}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
