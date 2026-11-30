import { AlertTriangle, CheckCircle2, Play, Wand2 } from 'lucide-react';
import { ALL_32_NATION_NAMES, LEAGUE_NATION_MAP, normalizeNationality } from '../../engine/constants';
import type { CustomDatabase } from '../../types/gcff';
import { validateCustomDatabase, autoFillClubRoster } from '../../engine/sandbox';
import { NationFlag } from '../common/NationFlag';

interface SandboxValidationTabProps {
  database: CustomDatabase;
  onUpdateDatabase: (updated: CustomDatabase) => void;
  onLaunchWorld: () => void;
}

export function SandboxValidationTab({
  database,
  onUpdateDatabase,
  onLaunchWorld,
}: SandboxValidationTabProps) {
  const result = validateCustomDatabase(database);

  const handleFixAllUnderstaffed = () => {
    const cloned = JSON.parse(JSON.stringify(database)) as CustomDatabase;
    for (const [lgCode, lg] of Object.entries(cloned.leagues || {})) {
      const homeNation =
        lg.country && lg.country !== 'International' ? lg.country : LEAGUE_NATION_MAP[lgCode];
      for (const club of Object.values(lg.clubs || {})) {
        if (!club.players || club.players.length < 20) {
          autoFillClubRoster(club, 20, undefined, homeNation);
        }
      }
    }
    onUpdateDatabase(cloned);
  };

  const nationPoolCounts: Record<string, number> = {};
  for (const [lgCode, lg] of Object.entries(database.leagues || {})) {
    for (const club of Object.values(lg.clubs || {})) {
      for (const p of club.players || []) {
        const nat = normalizeNationality(p.nationality, lgCode, p.id || p.name);
        nationPoolCounts[nat] = (nationPoolCounts[nat] || 0) + 1;
      }
    }
  }
  const fullPoolNationsCount = ALL_32_NATION_NAMES.filter(
    (n) => (nationPoolCounts[n] || 0) >= 25
  ).length;

  const understaffedCount = Object.values(database.leagues || {}).reduce((acc, lg) => {
    return (
      acc +
      Object.values(lg.clubs || {}).filter((c) => !c.players || c.players.length < 18).length
    );
  }, 0);

  return (
    <div className="p-6 space-y-6 max-w-4xl">
      <div>
        <h2 className="font-display text-lg font-bold text-slate-100">
          Database Health &amp; Pre-Launch Diagnostics
        </h2>
        <p className="text-xs text-slate-400 mt-0.5">
          Audits team rosters, goalkeeper availability, league structures, and tactical playbooks before starting a universe.
        </p>
      </div>

      {/* Primary status banner */}
      <div
        className={`rounded-xl border p-5 flex items-start gap-4 ${
          result.valid && result.warnings.length === 0
            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
            : result.valid
            ? 'border-amber-400/30 bg-amber-400/10 text-amber-200'
            : 'border-red-500/30 bg-red-500/10 text-red-200'
        }`}
      >
        {result.valid && result.warnings.length === 0 ? (
          <CheckCircle2 className="h-6 w-6 text-emerald-400 shrink-0 mt-0.5" />
        ) : (
          <AlertTriangle className="h-6 w-6 text-amber-400 shrink-0 mt-0.5" />
        )}

        <div className="flex-1">
          <h3 className="font-bold text-sm">
            {result.valid && result.warnings.length === 0
              ? 'Database 100% Healthy & Simulation-Ready'
              : result.valid
              ? `Database Playable with ${result.warnings.length} Advisory Notice${result.warnings.length > 1 ? 's' : ''}`
              : 'Validation Errors Detected'}
          </h3>
          <p className="text-xs mt-1 opacity-90 leading-relaxed">
            {result.valid
              ? 'All league schedules, fixtures, squad sizes, and player rating contracts are structurally valid and ready to simulate immediately.'
              : 'Please resolve the errors below before launching a universe from this database.'}
          </p>

          {understaffedCount > 0 && (
            <div className="mt-3">
              <button
                type="button"
                onClick={handleFixAllUnderstaffed}
                className="inline-flex items-center gap-1.5 rounded-md bg-amber-400 px-3.5 py-1.5 text-xs font-semibold text-[#0B0F17] hover:bg-amber-300 transition-colors shadow-sm"
              >
                <Wand2 className="h-3.5 w-3.5" />
                <span>Auto-generate squads for all {understaffedCount} understaffed clubs</span>
              </button>
            </div>
          )}
        </div>

        {result.valid && (
          <button
            type="button"
            onClick={onLaunchWorld}
            className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500 px-4 py-2 text-xs font-semibold text-[#0B0F17] hover:bg-emerald-400 shrink-0 transition-colors shadow"
          >
            <Play className="h-3.5 w-3.5 fill-[#0B0F17]" />
            <span>Launch World</span>
          </button>
        )}
      </div>

      {/* Diagnostics List */}
      <div className="space-y-4">
        {result.errors.length > 0 && (
          <div className="rounded-xl border border-red-500/30 bg-[#121824] p-4 space-y-2">
            <h4 className="font-bold text-xs text-red-300 uppercase tracking-wide">Critical Errors</h4>
            <div className="space-y-1 text-xs text-red-200">
              {result.errors.map((err, i) => (
                <div key={i} className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-red-400 shrink-0" />
                  <span>{err}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {result.warnings.length > 0 && (
          <div className="rounded-xl border border-amber-400/25 bg-[#121824] p-4 space-y-2">
            <h4 className="font-bold text-xs text-amber-300 uppercase tracking-wide">
              Advisories &amp; Auto-Adjustments ({result.warnings.length})
            </h4>
            <div className="space-y-1.5 text-xs text-slate-300 max-h-72 overflow-y-auto pr-1">
              {result.warnings.map((warn, i) => (
                <div key={i} className="flex items-start gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-400 shrink-0 mt-1.5" />
                  <span className="leading-relaxed">{warn}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Database Inventory Breakdown */}
        <div className="rounded-xl border border-white/10 bg-[#121824] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-bold text-xs text-slate-200 uppercase tracking-wide">
              Database Elements Inventory
            </h4>
            {(() => {
              const allLgs = Object.values(database.leagues || {});
              const t1 = allLgs.filter((l) => (l.tier || 1) === 1).length;
              const t2 = allLgs.filter((l) => l.tier === 2).length;
              const paired = allLgs.filter((l) => Boolean(l.paired_league)).length;
              return (
                <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                  Tier 1: {t1} · Tier 2: {t2} · Pro/Rel Links: {Math.floor(paired / 2)} pairs
                </span>
              );
            })()}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 text-center">
            <div className="rounded-lg bg-[#0B0F17] p-3 border border-white/5">
              <div className="font-mono text-lg font-bold text-amber-400">
                {result.stats.leagues}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Leagues</div>
            </div>
            <div className="rounded-lg bg-[#0B0F17] p-3 border border-white/5">
              <div className="font-mono text-lg font-bold text-slate-200">
                {result.stats.clubs}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Clubs</div>
            </div>
            <div className="rounded-lg bg-[#0B0F17] p-3 border border-white/5">
              <div className="font-mono text-lg font-bold text-emerald-400">
                {result.stats.players}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Players</div>
            </div>
            <div className="rounded-lg bg-[#0B0F17] p-3 border border-white/5">
              <div className="font-mono text-lg font-bold text-pink-400">
                {result.stats.cups}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Cups</div>
            </div>
            <div className="rounded-lg bg-[#0B0F17] p-3 border border-white/5">
              <div className="font-mono text-lg font-bold text-sky-400">
                {result.stats.formations}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Formations</div>
            </div>
            <div className="rounded-lg bg-[#0B0F17] p-3 border border-white/5">
              <div className="font-mono text-lg font-bold text-purple-400">
                {result.stats.styles}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Tactics</div>
            </div>
          </div>

          <div className="border-t border-white/10 pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5 text-xs">
              <span className="font-semibold text-slate-200">
                32-Nation International Eligibility Coverage
              </span>
              <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                {fullPoolNationsCount}/32 nations at 25+ club players (reserve backfill active for others)
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-8 gap-1.5 text-[11px]">
              {ALL_32_NATION_NAMES.map((nat) => {
                const count = nationPoolCounts[nat] || 0;
                return (
                  <div
                    key={nat}
                    className={`flex items-center justify-between rounded border px-2 py-1 ${
                      count >= 25
                        ? 'border-emerald-500/25 bg-emerald-500/5 text-slate-200'
                        : 'border-white/10 bg-[#0B0F17] text-slate-400'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                      <NationFlag nation={nat} size="xs" />
                      <span className="truncate">{nat}</span>
                    </span>
                    <span
                      className={`ml-1 font-mono font-semibold tabular-nums ${
                        count >= 25 ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    >
                      {count}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
