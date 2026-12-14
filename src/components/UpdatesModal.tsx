import { useState } from 'react';
import { History, X } from 'lucide-react';
import { CURRENT_GENERATION, GENERATION_CHANGELOG } from '../data/changelog';
import { Gen11Logo } from './common/Gen11Logo';
import { Gen10Logo } from './common/Gen10Logo';
import { Gen9Logo } from './common/Gen9Logo';
import { StudioIcon } from './common/StudioIcon';

interface UpdatesModalProps {
  open: boolean;
  onClose: () => void;
}

export function UpdatesModal({ open, onClose }: UpdatesModalProps) {
  const [selectedGen, setSelectedGen] = useState<string>(CURRENT_GENERATION);

  if (!open) return null;

  const activeRelease =
    GENERATION_CHANGELOG.find((r) => r.generation === selectedGen) || GENERATION_CHANGELOG[0];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="updates-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
    >
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-white/15 bg-[#121824] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="rounded-md border border-amber-400/30 bg-amber-400/10 p-2 text-amber-400">
              <History className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h2 id="updates-modal-title" className="font-display text-base font-bold text-slate-100">
                  Engine Update Logs &amp; Generation History
                </h2>
                <Gen11Logo size="sm" />
              </div>
              <p className="text-xs text-slate-400">
                Current Engine: <span className="font-mono font-semibold text-amber-400">{CURRENT_GENERATION}</span> · Release notes and capability evolution
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition-colors"
            aria-label="Close update logs"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Generation Selector Tabs */}
        <div className="border-b border-white/10 bg-[#0B0F17] px-6 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Engine generations">
            {GENERATION_CHANGELOG.map((rel) => {
              const isSelected = rel.generation === activeRelease.generation;
              return (
                <button
                  key={rel.generation}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setSelectedGen(rel.generation)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    isSelected
                      ? 'bg-amber-400 text-[#0B0F17]'
                      : 'border border-white/10 bg-[#121824] text-slate-300 hover:text-white hover:bg-white/[0.06]'
                  }`}
                >
                  {rel.generation}
                  {rel.isCurrent ? ' (Current)' : ''}
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="scroll-surface flex-1 overflow-y-auto p-6 space-y-5">
          <div className="border-b border-white/10 pb-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex-1 min-w-[260px]">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span className="font-mono font-semibold text-amber-400">{activeRelease.generation}</span>
                <span aria-hidden="true">·</span>
                <span>{activeRelease.releasedLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{activeRelease.highlights.length} core pillars</span>
              </div>
              <h3 className="mt-1.5 font-display text-xl font-bold text-slate-100 [text-wrap:balance]">
                {activeRelease.title}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-300">
                {activeRelease.summary}
              </p>
            </div>
            {activeRelease.generation === 'Gen-14' && (
              <div className="rounded-lg border border-amber-400/30 bg-amber-950/20 px-3 py-2 shrink-0">
                <Gen11Logo size="lg" />
              </div>
            )}
            {activeRelease.generation === 'Gen-13' && (
              <div className="rounded-lg border border-amber-400/30 bg-amber-950/20 px-3 py-2 shrink-0">
                <Gen11Logo size="lg" />
              </div>
            )}
            {activeRelease.generation === 'Gen-12' && (
              <div className="rounded-lg border border-amber-400/30 bg-amber-950/20 px-3 py-2 shrink-0">
                <Gen11Logo size="lg" />
              </div>
            )}
            {activeRelease.generation === 'Gen-11' && (
              <div className="rounded-lg border border-amber-400/30 bg-amber-950/20 px-3 py-2 shrink-0">
                <Gen11Logo size="lg" />
              </div>
            )}
            {activeRelease.generation === 'Gen-10' && (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/20 px-3 py-2 shrink-0">
                <Gen10Logo size="lg" />
              </div>
            )}
            {activeRelease.generation === 'Gen-9' && (
              <div className="rounded-lg border border-purple-500/30 bg-purple-950/20 px-3 py-2 shrink-0">
                <Gen9Logo size="lg" className="h-12" />
              </div>
            )}
          </div>

          {(activeRelease.liveFeatures && activeRelease.liveFeatures.length > 0) ||
          (activeRelease.upcomingRoadmap && activeRelease.upcomingRoadmap.length > 0) ? (
            <div className="space-y-6">
              {/* Section 1: Live Features */}
              {activeRelease.liveFeatures && activeRelease.liveFeatures.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between border-b border-emerald-500/20 pb-2">
                    <h4 className="font-display text-xs font-bold uppercase tracking-wider text-emerald-400">
                      What {activeRelease.generation} Brings So Far (Active &amp; Functional)
                    </h4>
                    <span className="font-mono text-[10px] font-semibold text-emerald-400">
                      Live in Studio
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {activeRelease.liveFeatures.map((item) => (
                      <article
                        key={item.area}
                        className="rounded-lg border border-emerald-500/20 bg-[#0B0F17] p-4 transition-colors hover:border-emerald-400/40"
                      >
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                          <StudioIcon name="crest" size="xs" alt="Live feature" />
                          <h5 className="font-display">{item.area}</h5>
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                          {item.summary}
                        </p>
                      </article>
                    ))}
                  </div>
                </div>
              )}

              {/* Section 2: Upcoming Roadmap */}
              {activeRelease.upcomingRoadmap && activeRelease.upcomingRoadmap.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between border-b border-purple-500/25 pb-2">
                    <h4 className="font-display text-xs font-bold uppercase tracking-wider text-purple-300">
                      What More Is Coming in {activeRelease.generation} (Roadmap &amp; Architecture)
                    </h4>
                    <span className="font-mono text-[10px] font-semibold text-purple-300">
                      Planned Milestone
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {activeRelease.upcomingRoadmap.map((item) => (
                      <article
                        key={item.area}
                        className="rounded-lg border border-purple-500/20 bg-[#0B0F17] p-4 transition-colors hover:border-purple-400/40"
                      >
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-purple-300">
                          <StudioIcon name="crest" size="xs" muted alt="Planned milestone" />
                          <h5 className="font-display">{item.area}</h5>
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                          {item.summary}
                        </p>
                      </article>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <h4 className="text-xs font-semibold text-slate-200">
                What {activeRelease.generation} Brings
              </h4>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {activeRelease.highlights.map((item) => (
                  <article
                    key={item.area}
                    className="rounded-lg border border-white/10 bg-[#0B0F17] p-4"
                  >
                    <h5 className="font-display text-xs font-semibold text-amber-400">
                      {item.area}
                    </h5>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                      {item.summary}
                    </p>
                  </article>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-white/10 bg-[#0B0F17] px-6 py-3.5 text-xs">
          <span className="text-slate-400">
            Running <span className="font-mono text-slate-200">{CURRENT_GENERATION}</span> simulation engine
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-amber-400 px-4 py-1.5 text-xs font-semibold text-[#0B0F17] hover:bg-amber-300 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
