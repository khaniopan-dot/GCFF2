import { CalendarCheck, Play, Trophy, Users, X } from 'lucide-react';
import { getLeagueTier } from '../engine/constants';
import { NationFlag } from './common/NationFlag';
import { StudioIcon } from './common/StudioIcon';
import type { SeasonBundle } from '../types/gcff';

interface SeasonEndModalProps {
  open: boolean;
  bundle: SeasonBundle | null;
  isWorking: boolean;
  onStartNextSeason: () => void;
  onClose: () => void;
}

export function SeasonEndModal({
  open,
  bundle,
  isWorking,
  onStartNextSeason,
  onClose,
}: SeasonEndModalProps) {
  if (!open || !bundle) return null;

  const { state, digest, matchesDb } = bundle;
  const year = state.meta?.year || bundle.year;
  const nextYear = year + 1;

  const leagueEntries = Object.entries(digest.standings || {});
  const tier1Champions = leagueEntries
    .filter(([lgCode, data]) => (data.tier ?? getLeagueTier(lgCode, state.players?.[lgCode])) === 1)
    .map(([lgCode, data]) => ({
      code: lgCode,
      name: data.name,
      champ: data.table?.[0]?.club || '—',
      pts: data.table?.[0]?.Pts ?? 0,
    }));

  const championsCupWinner = matchesDb?.champions_cup?.champion || null;
  const championsCupRunner = matchesDb?.champions_cup?.runner_up || null;
  const secondChWinner = matchesDb?.second_champions_cup?.champion || null;
  const cwcWinner = matchesDb?.cup?.champion || null;
  const worldCupWinner = digest.worldCupSummary?.champion || matchesDb?.world_cup?.champion || null;

  const bdorWinner = digest.ballonDor?.top_10?.[0] || null;
  const goldenBoy = digest.goldenBoy?.[0] || null;
  const puskasWinner = digest.puskas || state.live_season?.puskasWinner || null;
  const promoRel = Object.values(digest.promotionsRelegations || state.live_season?.promotionsRelegations || {});
  const notableRetirees = [...(digest.retiredThisYear || [])]
    .sort((a, b) => (b.peak_overall ?? b.overall) - (a.peak_overall ?? a.overall) || b.career_apps - a.career_apps)
    .slice(0, 6);

  const domesticCupWinners = (() => {
    const list: Array<{ name: string; shortName: string; champion: string; runnerUp?: string }> = [];
    if (matchesDb?.domestic_cups) {
      for (const dc of Object.values(matchesDb.domestic_cups)) {
        if (dc.champion && dc.champion !== 'TBD') {
          list.push({
            name: dc.name,
            shortName: dc.shortName || dc.name,
            champion: dc.champion,
            runnerUp: dc.runner_up !== 'TBD' ? dc.runner_up : undefined,
          });
        }
      }
    } else if (digest?.domesticCupAwards) {
      for (const dc of Object.values(digest.domesticCupAwards)) {
        if (dc.champion && dc.champion !== 'TBD') {
          list.push({
            name: dc.name,
            shortName: dc.shortName || dc.name,
            champion: dc.champion,
            runnerUp: dc.runner_up !== 'TBD' ? dc.runner_up : undefined,
          });
        }
      }
    }
    return list;
  })();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 overflow-y-auto">
      <div className="my-6 w-full max-w-2xl rounded-lg border border-amber-400/35 bg-[#121824] shadow-2xl overflow-hidden">
        <div className="flex items-start justify-between gap-4 border-b border-white/10 bg-[#0B0F17]/75 px-6 py-4">
          <div>
            <div className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-amber-400">
              <CalendarCheck className="h-3.5 w-3.5" />
              <span>Week 52 · Season {year} Complete</span>
            </div>
            <h2 className="mt-1 font-display text-xl font-bold text-slate-100">
              Season {year} Review &amp; Rollover
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              All 52 calendar weeks concluded. Review champions, honors, movers, and retirees before launching Season {nextYear}.
            </p>
          </div>
          <button
            type="button"
            disabled={isWorking}
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-white/[0.06] hover:text-white disabled:opacity-40"
            aria-label="Close season end summary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[70vh] overflow-y-auto divide-y divide-white/10 px-6 py-4 text-xs">
          {/* Top Honors Grid */}
          <div className="pb-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-md border border-white/10 bg-[#0B0F17]/70 p-3.5 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-400">
                <span>Ballon d&apos;Or ({year})</span>
                <StudioIcon name="trophy" size="xs" alt="Ballon d'Or" />
              </div>
              {bdorWinner ? (
                <>
                  <div className="font-display text-base font-bold text-amber-400">{bdorWinner.name}</div>
                  <div className="text-[11px] text-slate-300 font-mono tabular-nums">
                    {bdorWinner.club} ({bdorWinner.league}) · {bdorWinner.vote_pct}% vote
                  </div>
                </>
              ) : (
                <div className="text-slate-500">Not awarded</div>
              )}
              {goldenBoy && (
                <div className="pt-1.5 border-t border-white/10 text-[11px] text-slate-300">
                  Golden Boy: <span className="font-semibold text-emerald-300">{goldenBoy.name}</span>{' '}
                  <span className="text-slate-400">({goldenBoy.club}, {goldenBoy.age}yo)</span>
                </div>
              )}
              {puskasWinner && (
                <div className="pt-1.5 border-t border-white/10 text-[11px] text-slate-300">
                  Puskás Award: <span className="font-semibold text-amber-300">{puskasWinner.playerName}</span>{' '}
                  <span className="text-slate-400">
                    ({puskasWinner.club} · {puskasWinner.goalType} · Wk {puskasWinner.week} · {puskasWinner.puskasScore.toFixed(1)} pts)
                  </span>
                </div>
              )}
            </div>

            <div className="rounded-md border border-white/10 bg-[#0B0F17]/70 p-3.5 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-400">
                <span>Major Tournament Champions</span>
                <Trophy className="h-3.5 w-3.5 text-sky-400" />
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">Champions Cup</span>
                  <span className="font-semibold text-sky-300 truncate">
                    {championsCupWinner || '—'}
                    {championsCupRunner ? ` (vs ${championsCupRunner})` : ''}
                  </span>
                </div>
                {secondChWinner && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">2nd ChCup</span>
                    <span className="font-semibold text-teal-300 truncate">{secondChWinner}</span>
                  </div>
                )}
                {cwcWinner && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">Club World Cup</span>
                    <span className="font-semibold text-emerald-300 truncate">{cwcWinner}</span>
                  </div>
                )}
                {worldCupWinner && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">FIFA World Cup</span>
                    <span className="inline-flex items-center gap-1 font-semibold text-amber-300">
                      <NationFlag nation={worldCupWinner} size="xs" />
                      {worldCupWinner}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Domestic Champions */}
          <div className="py-4 space-y-2">
            <div className="font-semibold text-slate-200">Tier 1 League Champions</div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {tier1Champions.map((lg) => (
                <div
                  key={lg.code}
                  className="flex items-center justify-between gap-2 rounded border border-white/10 bg-[#0B0F17]/65 px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="font-mono text-[10px] text-sky-400">{lg.code}</div>
                    <div className="truncate font-semibold text-slate-100">{lg.champ}</div>
                  </div>
                  <span className="font-mono text-[11px] font-bold text-amber-400 tabular-nums shrink-0">
                    {lg.pts} pts
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* National Domestic Cup Winners */}
          {domesticCupWinners.length > 0 && (
            <div className="py-4 space-y-2">
              <div className="font-semibold text-slate-200">National Domestic Cup Winners</div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {domesticCupWinners.map((dc) => (
                  <div
                    key={dc.name}
                    className="flex items-center justify-between gap-2 rounded border border-white/10 bg-[#0B0F17]/65 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="font-mono text-[10px] text-amber-400">{dc.shortName}</div>
                      <div className="truncate font-semibold text-slate-100">{dc.champion}</div>
                    </div>
                    {dc.runnerUp && (
                      <span className="text-[10px] text-slate-500 truncate shrink-0 max-w-[90px]">
                        ru: {dc.runnerUp}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Promotion / Relegation */}
          {promoRel.length > 0 && (
            <div className="py-4 space-y-2">
              <div className="font-semibold text-slate-200">Promotion &amp; Relegation Movers</div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {promoRel.map((pr) => (
                  <div
                    key={pr.tier1}
                    className="rounded border border-white/10 bg-[#0B0F17]/65 px-3 py-2 space-y-1"
                  >
                    <div className="font-mono text-[10px] font-semibold text-slate-400">
                      {pr.tier1} ↔ {pr.tier2}
                    </div>
                    <div className="truncate text-[11px] text-emerald-400">
                      ↑ {pr.promoted.map((c) => c.club).join(', ')}
                    </div>
                    <div className="truncate text-[11px] text-rose-400">
                      ↓ {pr.relegated.map((c) => c.club).join(', ')}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Notable Retirees */}
          <div className="pt-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-200">
                <Users className="h-3.5 w-3.5 text-amber-400" />
                Notable Retirements ({digest.retiredThisYear?.length || 0} total)
              </span>
            </div>
            {notableRetirees.length === 0 ? (
              <p className="text-slate-500">No player retirements recorded at contract end in Season {year}.</p>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {notableRetirees.map((rp) => (
                  <div
                    key={`${rp.name}-${rp.club}`}
                    className="flex items-center justify-between gap-2 rounded border border-white/10 bg-[#0B0F17]/65 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-slate-100">{rp.name}</div>
                      <div className="truncate text-[11px] text-slate-400">
                        {rp.position} · {rp.club} · {rp.age}yo
                      </div>
                    </div>
                    <div className="text-right font-mono text-[11px] tabular-nums shrink-0">
                      <div className="text-amber-300 font-semibold">Peak {rp.peak_overall ?? rp.overall}</div>
                      <div className="text-slate-400">{rp.career_apps}a · {rp.career_goals}G</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#0B0F17]/75 px-6 py-4">
          <div className="text-xs text-slate-400">
            Rollover executes promotion/relegation swaps, ages squads +1 year, and generates academy youth intake for{' '}
            <span className="font-mono font-semibold text-slate-200">{nextYear}</span>.
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={isWorking}
              onClick={onClose}
              className="rounded-md border border-white/15 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-white/[0.06] hover:text-white disabled:opacity-40"
            >
              Stay in Week 52
            </button>
            <button
              type="button"
              disabled={isWorking}
              onClick={onStartNextSeason}
              className="inline-flex items-center gap-1.5 rounded-md bg-amber-400 px-4 py-2 text-xs font-semibold text-[#0B0F17] hover:bg-amber-300 disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              {isWorking ? `Preparing ${nextYear}...` : `Start Season ${nextYear} (Week 1)`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
