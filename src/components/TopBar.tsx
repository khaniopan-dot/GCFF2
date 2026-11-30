import { History, Sparkles } from 'lucide-react';
import { CURRENT_GENERATION } from '../data/changelog';
import type { AppSection } from '../types/gcff';

interface TopBarProps {
  activeSection: AppSection;
  onNavigate: (section: AppSection) => void;
  hasActiveWorld: boolean;
  currentYear: number | null;
  onPrimaryAction: () => void;
  isSimulating: boolean;
  onOpenLiveEditor?: () => void;
  onOpenAskAi?: () => void;
  onOpenUpdates?: () => void;
  onSimulateWeek?: () => void;
}

const NAV_ITEMS: Array<{ id: AppSection; label: string; alwaysEnabled?: boolean }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'database', label: 'Database' },
  { id: 'competitions', label: 'Competitions' },
  { id: 'awards', label: 'Awards' },
  { id: 'records', label: 'Records' },
  { id: 'sandbox', label: 'Sandbox', alwaysEnabled: true },
];

export function TopBar({
  activeSection,
  onNavigate,
  hasActiveWorld,
  currentYear,
  onPrimaryAction,
  isSimulating,
  onOpenLiveEditor,
  onOpenAskAi,
  onOpenUpdates,
  onSimulateWeek,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0B0F17]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 sm:px-6 py-3">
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
            const isClickable = item.alwaysEnabled || hasActiveWorld;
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
                    ? 'text-amber-400'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-0.5 h-[2px] bg-amber-400"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Updates + Ask AI + Live Editor + Simulate Week + Primary CTA */}
        <div className="order-2 lg:order-3 flex items-center gap-2 shrink-0">
          {onOpenUpdates && (
            <button
              type="button"
              onClick={onOpenUpdates}
              className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium text-slate-300 border border-white/10 bg-white/[0.04] hover:bg-white/[0.09] hover:text-white rounded-md transition-colors whitespace-nowrap shrink-0"
              title={`Update Logs (${CURRENT_GENERATION})`}
            >
              <History className="h-3.5 w-3.5 text-amber-400" />
              <span className="hidden sm:inline">Updates</span>
              <span className="font-mono text-[11px] text-amber-400">{CURRENT_GENERATION}</span>
            </button>
          )}
          {hasActiveWorld && onOpenAskAi && (
            <button
              type="button"
              disabled={isSimulating}
              onClick={onOpenAskAi}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-amber-300 border border-amber-400/40 bg-amber-400/10 hover:bg-amber-400/20 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0"
              title="Ask AI Desk & Universe Oracle"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Ask AI
            </button>
          )}
          {hasActiveWorld && onOpenLiveEditor && (
            <button
              type="button"
              disabled={isSimulating}
              onClick={onOpenLiveEditor}
              className="px-3 py-2 text-xs font-semibold text-slate-300 border border-white/15 bg-white/5 hover:bg-white/10 hover:text-white disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0"
              title="In-Game Live Editor (Edit players, transfers, club finances & reputation)"
            >
              Live Editor
            </button>
          )}
          {hasActiveWorld && onSimulateWeek && (
            <button
              type="button"
              disabled={isSimulating}
              onClick={onSimulateWeek}
              className="px-3 py-2 text-xs font-semibold text-slate-200 border border-white/15 bg-white/10 hover:bg-white/15 hover:text-white disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0"
              title="Simulate 1 week (advance weekly wages, injuries, and fixture progress)"
            >
              Simulate Week
            </button>
          )}
          <button
            type="button"
            disabled={isSimulating}
            onClick={onPrimaryAction}
            className="px-4 py-2 text-xs font-semibold text-[#0B0F17] bg-amber-400 hover:bg-amber-300 disabled:opacity-60 disabled:cursor-wait rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0F17]"
          >
            {isSimulating
              ? 'Simulating...'
              : hasActiveWorld
              ? `Simulate ${currentYear ? currentYear + 1 : 'Season'}`
              : 'Create World'}
          </button>
        </div>
      </div>
    </header>
  );
}
