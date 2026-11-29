import { Sparkles } from 'lucide-react';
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
}

const NAV_ITEMS: Array<{ id: AppSection; label: string; alwaysEnabled?: boolean }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'database', label: 'Database' },
  { id: 'competitions', label: 'Competitions' },
  { id: 'awards', label: 'Awards' },
  { id: 'records', label: 'Records' },
  { id: 'sandbox', label: 'Sandbox Editor', alwaysEnabled: true },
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
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0B0F17]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-8 px-6 py-3.5">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('overview')}
          className="font-display text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0 hover:text-amber-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded"
        >
          GCFF Studio
        </button>

        {/* Zone 2: Navigation links */}
        <nav className="flex items-center gap-6 overflow-x-auto" aria-label="Primary navigation">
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
                    className="absolute inset-x-0 -bottom-[15px] h-[2px] bg-amber-400"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Ask AI + Live Editor + Primary CTA */}
        <div className="flex items-center gap-2 shrink-0">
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
              title="Gen-6 In-Game Live Editor (Edit players, transfers, club reputation)"
            >
              Live Editor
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
