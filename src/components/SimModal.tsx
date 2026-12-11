import { useEffect, useState } from 'react';
import { FastForward, Play, Square, X } from 'lucide-react';
import { CURRENT_GENERATION } from '../data/changelog';

interface SimModalProps {
  open: boolean;
  latestYear: number;
  currentWeek?: number | null;
  leaguesCount?: number;
  clubsCount?: number;
  isSimulating: boolean;
  stopRequested?: boolean;
  progressText: string;
  progressPct: number;
  onClose: () => void;
  onRunSimulation: (seasonsCount: number, seed: number | null) => void;
  onFinishCurrentSeason?: () => void;
  onRequestStop?: () => void;
}

export function SimModal({
  open,
  latestYear,
  currentWeek = null,
  leaguesCount = 12,
  clubsCount = 192,
  isSimulating,
  stopRequested = false,
  progressText,
  progressPct,
  onClose,
  onRunSimulation,
  onFinishCurrentSeason,
  onRequestStop,
}: SimModalProps) {
  const [seasonsCount, setSeasonsCount] = useState(1);
  const [seedInput, setSeedInput] = useState('');
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (!isSimulating) {
      setElapsedSec(0);
      return;
    }
    const start = Date.now();
    const timer = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - start) / 1000));
    }, 500);
    return () => window.clearInterval(timer);
  }, [isSimulating]);

  if (!open) return null;

  const isMidSeason = currentWeek !== null && currentWeek > 0 && currentWeek < 52;
  const targetEndYear = latestYear + seasonsCount;
  const simYears = Array.from({ length: seasonsCount }, (_, i) => latestYear + i + 1);
  const includesCwc = simYears.some((y) => y % 4 === 0);
  const includesWc = simYears.some((y) => y % 4 === 2);
  const cwcDisplayCount = clubsCount >= 192 ? 192 : clubsCount || 96;
  const elapsedLabel =
    elapsedSec >= 60
      ? `${Math.floor(elapsedSec / 60)}m ${String(elapsedSec % 60).padStart(2, '0')}s`
      : `${elapsedSec}s`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="w-full max-w-md rounded-lg border border-white/15 bg-[#121824] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
              Secondary Mode · Fast-Forward
            </div>
            <h2 className="font-display text-lg font-semibold text-slate-100">
              Batch Season Simulator
            </h2>
          </div>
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
          {isMidSeason && onFinishCurrentSeason && (
            <div className="rounded-md border border-amber-400/35 bg-amber-400/[0.08] p-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-semibold text-amber-300">
                  Season {latestYear} in progress (Week {currentWeek}/52)
                </div>
                <div className="text-[11px] text-slate-300 mt-0.5">
                  Finish remaining weeks of {latestYear} instead of skipping straight to {latestYear + 1}.
                </div>
              </div>
              <button
                type="button"
                disabled={isSimulating}
                onClick={onFinishCurrentSeason}
                className="inline-flex items-center gap-1 rounded-md bg-amber-400 px-3 py-1.5 font-semibold text-[#0B0F17] hover:bg-amber-300 disabled:opacity-50 shrink-0 whitespace-nowrap"
              >
                <FastForward className="h-3.5 w-3.5" />
                Finish {latestYear}
              </button>
            </div>
          )}

          <p className="text-slate-300 leading-relaxed">
            Fast-forwards full {CURRENT_GENERATION} seasons in batch from{' '}
            <span className="font-mono text-amber-400">{latestYear}</span> through{' '}
            <span className="font-mono text-amber-400">
              {seasonsCount === 1 ? latestYear + 1 : `${latestYear + 1}–${targetEndYear}`}
            </span>
            : Summer &amp; Winter windows, player &amp; manager progression, retirements, youth intake, 30
            matchweeks across {leaguesCount} divisions, Champions Cup{includesCwc ? `, Club World Cup (${cwcDisplayCount} clubs)` : ''},
            {includesWc ? ' FIFA World Cup (32 nations),' : ''} European Nations League, Allover World League,
            500-coach Ballon d&apos;Or vote, and yearbook generation. Use <span className="text-amber-300 font-medium">Sim Week</span> in the top bar for live week-by-week control.
          </p>

          <div>
            <label className="block font-medium text-slate-300" htmlFor="sim-count">
              Seasons to Batch-Simulate (1–200 Years)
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
            <div className="rounded-md border border-amber-400/30 bg-[#0B0F17] p-3 space-y-2">
              <div className="flex items-center justify-between gap-2 text-slate-200">
                <span className="truncate">{progressText || 'Simulating...'}</span>
                <span className="font-mono text-amber-400 tabular-nums shrink-0">{progressPct}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded bg-white/10">
                <div
                  className="h-full bg-amber-400 transition-all duration-150"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono tabular-nums">
                <span>Elapsed {elapsedLabel}</span>
                {stopRequested && <span className="text-amber-300">Stopping after current year...</span>}
              </div>
            </div>
          )}
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5 border-t border-white/10 pt-4">
          {isSimulating && seasonsCount > 1 && onRequestStop ? (
            <button
              type="button"
              disabled={stopRequested}
              onClick={onRequestStop}
              className="inline-flex items-center gap-1.5 rounded-md border border-red-500/40 bg-red-500/15 px-3.5 py-2 text-xs font-semibold text-red-200 hover:bg-red-500/25 disabled:opacity-50"
            >
              <Square className="h-3 w-3" />
              {stopRequested ? 'Stopping After Year...' : 'Stop After Current Year'}
            </button>
          ) : (
            <button
              type="button"
              disabled={isSimulating}
              onClick={onClose}
              className="rounded-md border border-white/10 px-3.5 py-2 text-xs font-medium text-slate-300 hover:text-white disabled:opacity-40"
            >
              Cancel
            </button>
          )}
          <button
            type="button"
            disabled={isSimulating}
            onClick={() =>
              onRunSimulation(seasonsCount, seedInput.trim() ? Number(seedInput) : null)
            }
            className="inline-flex items-center gap-1.5 rounded-md bg-amber-400 px-4 py-2 text-xs font-semibold text-[#0B0F17] hover:bg-amber-300 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            {isSimulating ? 'Simulating...' : `Run Batch (${seasonsCount}y)`}
          </button>
        </div>
      </div>
    </div>
  );
}
