import { useState } from 'react';
import { Play, X } from 'lucide-react';
import { CURRENT_GENERATION } from '../data/changelog';

interface SimModalProps {
  open: boolean;
  latestYear: number;
  isSimulating: boolean;
  progressText: string;
  progressPct: number;
  onClose: () => void;
  onRunSimulation: (seasonsCount: number, seed: number | null) => void;
}

export function SimModal({
  open,
  latestYear,
  isSimulating,
  progressText,
  progressPct,
  onClose,
  onRunSimulation,
}: SimModalProps) {
  const [seasonsCount, setSeasonsCount] = useState(1);
  const [seedInput, setSeedInput] = useState('');

  if (!open) return null;

  const targetEndYear = latestYear + seasonsCount;
  const simYears = Array.from({ length: seasonsCount }, (_, i) => latestYear + i + 1);
  const includesCwc = simYears.some((y) => y % 4 === 0);
  const includesWc = simYears.some((y) => y % 4 === 2);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]">
      <div className="w-full max-w-md rounded-lg border border-white/15 bg-[#121824] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <h2 className="font-display text-lg font-semibold text-slate-100">
            Simulate Season{seasonsCount > 1 ? 's' : ''}
          </h2>
          <button
            type="button"
            disabled={isSimulating}
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-white/[0.06] hover:text-white disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4 text-xs">
          <p className="text-slate-300 leading-relaxed">
            Runs the full {CURRENT_GENERATION} engine from <span className="font-mono text-amber-400">{latestYear}</span>{' '}
            through{' '}
            <span className="font-mono text-amber-400">
              {seasonsCount === 1 ? latestYear + 1 : `${latestYear + 1}–${targetEndYear}`}
            </span>
            : Summer &amp; Winter transfers, player progression, retirements, youth intake, 30
            matchweeks across 6 leagues, Champions Cup{includesCwc ? ', Club World Cup (96 clubs)' : ''},
            {includesWc ? ' FIFA World Cup (32 nations),' : ''} European Nations League, Allover World League,
            FIFA World Rankings, 500-coach Ballon d&apos;Or vote, and yearbook generation.
          </p>

          <div>
            <label className="block font-medium text-slate-300" htmlFor="sim-count">
              Seasons to Simulate Consecutively (Type or Select Years)
            </label>
            <div className="mt-1.5 flex items-center gap-2">
              <input
                id="sim-count"
                type="number"
                min={1}
                max={200}
                disabled={isSimulating}
                value={seasonsCount}
                onChange={(e) => {
                  const val = Number.parseInt(e.target.value, 10);
                  setSeasonsCount(Number.isNaN(val) ? 1 : Math.max(1, Math.min(200, val)));
                }}
                className="w-24 rounded-md border border-white/10 bg-[#0B0F17] px-3 py-1.5 font-mono text-xs font-bold text-amber-400 focus:border-amber-400 focus:outline-none tabular-nums text-center"
              />
              <div className="flex flex-1 items-center gap-1.5 overflow-x-auto">
                {[1, 5, 10, 25, 50, 100].map((n) => (
                  <button
                    key={n}
                    type="button"
                    disabled={isSimulating}
                    onClick={() => setSeasonsCount(n)}
                    className={`rounded-md border px-2.5 py-1.5 font-mono text-xs font-semibold tabular-nums transition-colors whitespace-nowrap ${
                      seasonsCount === n
                        ? 'border-amber-400 bg-amber-400 text-[#0B0F17]'
                        : 'border-white/10 bg-[#0B0F17] text-slate-300 hover:text-white'
                    }`}
                  >
                    {n}y
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="block font-medium text-slate-300" htmlFor="sim-seed">
              Random Seed (Optional)
            </label>
            <input
              id="sim-seed"
              type="number"
              disabled={isSimulating}
              placeholder="Random (crypto-backed)"
              value={seedInput}
              onChange={(e) => setSeedInput(e.target.value)}
              className="mt-1.5 w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-amber-400 focus:outline-none"
            />
          </div>

          {isSimulating && (
            <div className="rounded-md border border-amber-400/30 bg-[#0B0F17] p-3">
              <div className="flex items-center justify-between text-slate-200">
                <span>{progressText || 'Simulating...'}</span>
                <span className="font-mono text-amber-400 tabular-nums">{progressPct}%</span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full bg-amber-400 transition-all duration-150"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          )}
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5 border-t border-white/10 pt-4">
          <button
            type="button"
            disabled={isSimulating}
            onClick={onClose}
            className="rounded-md border border-white/10 px-3.5 py-2 text-xs font-medium text-slate-300 hover:text-white disabled:opacity-40"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isSimulating}
            onClick={() =>
              onRunSimulation(seasonsCount, seedInput.trim() ? Number(seedInput) : null)
            }
            className="inline-flex items-center gap-1.5 rounded-md bg-amber-400 px-4 py-2 text-xs font-semibold text-[#0B0F17] hover:bg-amber-300 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            {isSimulating ? 'Simulating...' : `Start Simulation`}
          </button>
        </div>
      </div>
    </div>
  );
}
