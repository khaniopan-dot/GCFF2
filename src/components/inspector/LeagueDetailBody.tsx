import { useMemo, useState } from 'react';
import { Award, Flag, Globe, Landmark, Shield, Trophy, Users } from 'lucide-react';
import {
  getLeagueReputation,
  getLeagueTier,
  getLeagueWealthTier,
  getPairedLeague,
  getDomesticCupConfig,
  LEAGUE_POS_BASE_PRIZE_MLN,
  normalizeNationality,
} from '../../engine/constants';
import { formatMarketValue } from '../../engine/generator';
import type { InspectorTarget, StateFile, YearbookDigest } from '../../types/gcff';
import { getLeagueNationName } from '../../utils/nationHelpers';
import { getLeaguePastWinners } from '../../utils/worldAnalytics';
import { NationFlag } from '../common/NationFlag';
import { LeagueLogo } from '../common/LeagueLogo';
import { StudioIcon } from '../common/StudioIcon';

interface LeagueDetailBodyProps {
  leagueCode: string;
  state: StateFile;
  digest?: YearbookDigest | null;
  onInspect: (t: InspectorTarget) => void;
}

type LeagueTab = 'overview' | 'callups' | 'history';
type CallupFilter = 'all' | 'domestic' | 'foreign';

export function LeagueDetailBody({
  leagueCode,
  state,
  digest,
  onInspect,
}: LeagueDetailBodyProps) {
  const [tab, setTab] = useState<LeagueTab>('overview');
  const [callupFilter, setCallupFilter] = useState<CallupFilter>('all');

  const lgInfo = state.players?.[leagueCode];
  const assignedNation = getLeagueNationName(leagueCode);

  const summary = useMemo(() => {
    if (!lgInfo) return null;
    const clubs = Object.entries(lgInfo.clubs || {});
    let totalPlayers = 0;
    let totalValue = 0;
    let repSum = 0;
    let top11Sum = 0;

    const callups: Array<{
      id: string;
      name: string;
      pos: string;
      club: string;
      nationality: string;
      age: number;
      ovr: number;
      caps: number;
      goals: number;
      isInCurrentSquad: boolean;
      isDomestic: boolean;
    }> = [];

    for (const [cname, club] of clubs) {
      repSum += club.reputation || 0;
      const plist = club.players || [];
      totalPlayers += plist.length;
      totalValue += plist.reduce((s, p) => s + (p.market_value || 0), 0);
      const top11 = [...plist].sort((a, b) => b.overall - a.overall).slice(0, 11);
      if (top11.length) {
        top11Sum += top11.reduce((s, p) => s + p.overall, 0) / top11.length;
      }

      for (const p of plist) {
        const nat = normalizeNationality(p.nationality, leagueCode, p.id || p.name);
        const nationObj = state.nations?.[nat];
        const squadIds = new Set(nationObj?.current_squad_ids || []);
        const isInSquad = squadIds.has(p.id) || squadIds.has(p.name);
        const caps = p.internationalStats?.caps || 0;
        if (isInSquad || caps > 0) {
          callups.push({
            id: p.id,
            name: p.name,
            pos: p.position,
            club: cname,
            nationality: nat,
            age: p.age,
            ovr: p.overall,
            caps,
            goals: p.internationalStats?.goals || 0,
            isInCurrentSquad: isInSquad,
            isDomestic: Boolean(assignedNation && nat === assignedNation),
          });
        }
      }
    }

    callups.sort(
      (a, b) =>
        Number(b.isInCurrentSquad) - Number(a.isInCurrentSquad) ||
        b.caps - a.caps ||
        b.ovr - a.ovr
    );

    const avgRep = clubs.length ? Math.round((repSum / clubs.length) * 100) / 100 : 0;
    const avgTop11Ovr = clubs.length ? Math.round((top11Sum / clubs.length) * 10) / 10 : 0;

    return {
      clubCount: clubs.length,
      totalPlayers,
      totalValue,
      avgRep,
      avgTop11Ovr,
      callups,
      domesticCallupsCount: callups.filter((c) => c.isDomestic).length,
      foreignCallupsCount: callups.filter((c) => !c.isDomestic).length,
    };
  }, [lgInfo, leagueCode, state.nations, assignedNation]);

  const pastWinners = useMemo(
    () => getLeaguePastWinners(state, leagueCode),
    [state, leagueCode]
  );

  if (!lgInfo || !summary) {
    return (
      <div className="rounded-lg border border-white/10 bg-[#121824] p-6 text-sm text-slate-400">
        League &ldquo;{leagueCode}&rdquo; could not be located in Season {state.meta.year}.
      </div>
    );
  }

  const standings = digest?.standings?.[leagueCode]?.table || [];
  const awards = digest?.leagueAwards?.[leagueCode];
  const leagueTier = getLeagueTier(leagueCode, lgInfo);
  const pairedCode = getPairedLeague(leagueCode, lgInfo);
  const hasPairedLeague = Boolean(pairedCode && state.players?.[pairedCode]);
  const promoSpots = lgInfo.promotion_spots ?? (leagueTier === 2 && hasPairedLeague ? 3 : 0);
  const relSpots = lgInfo.relegation_spots ?? (leagueTier === 1 && hasPairedLeague ? 3 : 0);
  const latestHist = state.history?.[state.history.length - 1];
  const promoRelMap = digest?.promotionsRelegations || latestHist?.promotions_relegations;
  const promoRelEntry =
    promoRelMap?.[leagueCode] || (pairedCode ? promoRelMap?.[pairedCode] : undefined);

  const filteredCallups = summary.callups.filter((c) => {
    if (callupFilter === 'domestic') return c.isDomestic;
    if (callupFilter === 'foreign') return !c.isDomestic;
    return true;
  });

  return (
    <div className="space-y-5">
      {/* League Header Card */}
      <div className="rounded-lg border border-white/10 bg-[#121824] p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <LeagueLogo code={leagueCode} size="xl" showTierBadge />
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="rounded border border-amber-400/40 bg-amber-400/10 px-2 py-0.5 font-mono text-xs font-bold text-amber-400">
                  {leagueCode}
                </span>
                <span
                  className={`font-mono text-xs font-semibold ${
                    leagueTier === 2 ? 'text-teal-400' : 'text-amber-300'
                  }`}
                >
                  Tier {leagueTier} · {leagueTier === 2 ? 'Second Division' : 'Top Flight'}
                </span>
                <h2 className="font-display text-2xl font-bold text-slate-100">{lgInfo.name}</h2>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                {assignedNation ? (
                  <button
                    type="button"
                    onClick={() => onInspect({ kind: 'nation', name: assignedNation })}
                    className="inline-flex items-center gap-1.5 text-emerald-400 hover:underline font-medium"
                  >
                    <NationFlag nation={assignedNation} size="sm" />
                    <span>Home Nation: {assignedNation}</span>
                    {state.nations?.[assignedNation]?.world_rank && (
                      <span className="font-mono text-slate-400">
                        (FIFA #{state.nations[assignedNation].world_rank})
                      </span>
                    )}
                  </button>
                ) : (
                  <span>International / Custom Domestic League</span>
                )}
                <span>·</span>
                <span className="font-mono tabular-nums">{summary.clubCount} clubs</span>
                <span>·</span>
                <span className="font-mono tabular-nums">{summary.totalPlayers} players</span>
                <span>·</span>
                <span className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-300">
                  <span>Rep {getLeagueReputation(leagueCode, lgInfo).toFixed(1)}</span>
                  <StudioIcon name="star" size="xs" alt="Reputation" />
                  <span>· Wealth {getLeagueWealthTier(leagueCode, lgInfo).toFixed(2)}x</span>
                </span>
                {hasPairedLeague && pairedCode && (
                  <>
                    <span>·</span>
                    <button
                      type="button"
                      onClick={() => onInspect({ kind: 'league', code: pairedCode })}
                      className="font-mono text-sky-400 hover:underline"
                    >
                      {leagueTier === 1 ? `Feeder: ${pairedCode}` : `Top Flight: ${pairedCode}`}
                    </button>
                  </>
                )}
                {(() => {
                  const t1Code = leagueTier === 2 ? pairedCode || leagueCode : leagueCode;
                  const cupCfg = getDomesticCupConfig(t1Code, state.players?.[t1Code]);
                  return (
                    <>
                      <span>·</span>
                      <button
                        type="button"
                        onClick={() => onInspect({ kind: 'competition', compType: 'domestic_cup', id: t1Code })}
                        className="inline-flex items-center gap-1 font-mono text-amber-300 hover:underline"
                      >
                        <Trophy className="h-3 w-3" />
                        <span>{cupCfg.shortName}</span>
                      </button>
                    </>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-md border border-white/10 bg-[#0B0F17]/75 px-3 py-2">
            <div className="text-[10px] uppercase tracking-wider text-slate-500">Avg Reputation</div>
            <div className="mt-0.5 inline-flex items-center gap-1.5 font-mono text-base font-bold text-amber-400 tabular-nums">
              <span>{summary.avgRep.toFixed(2)}</span>
              <StudioIcon name="star" size="xs" alt="Average Reputation" />
            </div>
          </div>
          <div className="rounded-md border border-white/10 bg-[#0B0F17]/75 px-3 py-2">
            <div className="text-[10px] uppercase tracking-wider text-slate-500">Avg Top-11 OVR</div>
            <div className="mt-0.5 font-mono text-base font-bold text-slate-100 tabular-nums">
              {summary.avgTop11Ovr}
            </div>
          </div>
          <div className="rounded-md border border-white/10 bg-[#0B0F17]/75 px-3 py-2">
            <div className="text-[10px] uppercase tracking-wider text-slate-500">Total Value</div>
            <div className="mt-0.5 font-mono text-base font-bold text-emerald-400 tabular-nums">
              {formatMarketValue(summary.totalValue)}
            </div>
          </div>
          <div className="rounded-md border border-white/10 bg-[#0B0F17]/75 px-3 py-2">
            <div className="text-[10px] uppercase tracking-wider text-slate-500">Internationals</div>
            <div className="mt-0.5 font-mono text-base font-bold text-sky-400 tabular-nums">
              {summary.callups.length}
            </div>
          </div>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#121824] p-1 w-fit">
        {(
          [
            ['overview', 'Table & Awards'],
            ['callups', `National Call-Ups (${summary.callups.length})`],
            ['history', `Past Champions (${pastWinners.length})`],
          ] as const
        ).map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              tab === k ? 'bg-amber-400 text-[#0B0F17] font-semibold' : 'text-slate-300 hover:text-white'
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {/* TAB 1: TABLE & SEASON AWARDS */}
      {tab === 'overview' && (
        <div className="space-y-4">
          {awards && (
            <div className="rounded-lg border border-white/10 bg-[#121824] p-4">
              <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                <Award className="h-3.5 w-3.5 text-amber-400" />
                Season {state.meta.year} League Awards
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() =>
                    onInspect({
                      kind: 'player',
                      name: awards.player_of_season.name,
                      club: awards.player_of_season.club,
                      league: leagueCode,
                    })
                  }
                  className="rounded border border-white/10 bg-[#0B0F17]/75 p-3 text-left hover:border-amber-400/40"
                >
                  <div className="text-[10px] uppercase tracking-wider text-slate-500">
                    Player of the Season
                  </div>
                  <div className="mt-0.5 text-xs font-semibold text-amber-300">
                    {awards.player_of_season.name}
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono">
                    {awards.player_of_season.club} · {awards.player_of_season.r.toFixed(2)} avg
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onInspect({
                      kind: 'player',
                      name: awards.golden_boot.name,
                      club: awards.golden_boot.club,
                      league: leagueCode,
                    })
                  }
                  className="rounded border border-white/10 bg-[#0B0F17]/75 p-3 text-left hover:border-amber-400/40"
                >
                  <div className="text-[10px] uppercase tracking-wider text-slate-500">Golden Boot</div>
                  <div className="mt-0.5 text-xs font-semibold text-slate-100">
                    {awards.golden_boot.name}
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono">
                    {awards.golden_boot.club} · {awards.golden_boot.g} goals
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onInspect({
                      kind: 'player',
                      name: awards.playmaker.name,
                      club: awards.playmaker.club,
                      league: leagueCode,
                    })
                  }
                  className="rounded border border-white/10 bg-[#0B0F17]/75 p-3 text-left hover:border-amber-400/40"
                >
                  <div className="text-[10px] uppercase tracking-wider text-slate-500">Playmaker</div>
                  <div className="mt-0.5 text-xs font-semibold text-slate-100">
                    {awards.playmaker.name}
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono">
                    {awards.playmaker.club} · {awards.playmaker.a} assists
                  </div>
                </button>
                {awards.golden_glove && (
                  <button
                    type="button"
                    onClick={() =>
                      onInspect({
                        kind: 'player',
                        name: awards.golden_glove!.name,
                        club: awards.golden_glove!.club,
                        league: leagueCode,
                      })
                    }
                    className="rounded border border-white/10 bg-[#0B0F17]/75 p-3 text-left hover:border-amber-400/40"
                  >
                    <div className="text-[10px] uppercase tracking-wider text-slate-500">
                      Golden Glove
                    </div>
                    <div className="mt-0.5 text-xs font-semibold text-slate-100">
                      {awards.golden_glove.name}
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono">
                      {awards.golden_glove.club} · {awards.golden_glove.cs} clean sheets
                    </div>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Standings */}
          <div className="rounded-lg border border-white/10 bg-[#121824] overflow-hidden">
            <div className="border-b border-white/10 px-4 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2 font-display text-sm font-semibold text-slate-100">
                <Shield className="h-4 w-4 text-amber-400" />
                Season {state.meta.year} Standings
              </div>
            </div>
            {standings.length === 0 ? (
              <div className="p-4 text-xs text-slate-500">
                Standings unavailable for this league snapshot.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-left text-[11px] uppercase tracking-wider text-slate-500">
                      <th className="py-2.5 px-3">#</th>
                      <th className="py-2.5 px-3">Club</th>
                      <th className="py-2.5 px-3 text-right">P</th>
                      <th className="py-2.5 px-3 text-right">W</th>
                      <th className="py-2.5 px-3 text-right">D</th>
                      <th className="py-2.5 px-3 text-right">L</th>
                      <th className="py-2.5 px-3 text-right">GD</th>
                      <th className="py-2.5 px-3 text-right">Pts</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {standings.map((row) => {
                      const gd = row.GF - row.GA;
                      const isRelZone = leagueTier === 1 && relSpots > 0 && row.pos > standings.length - relSpots;
                      const isProZone = leagueTier === 2 && promoSpots > 0 && row.pos <= promoSpots;
                      const isCupSpot =
                        leagueTier === 1 ? row.pos <= 2 : row.pos <= 2;
                      return (
                        <tr
                          key={row.club}
                          className={`hover:bg-white/[0.03] ${
                            isRelZone
                              ? 'bg-red-500/[0.04]'
                              : isProZone
                              ? 'bg-emerald-500/[0.04]'
                              : ''
                          }`}
                        >
                          <td className="py-2 px-3 font-mono tabular-nums">
                            <span
                              className={
                                row.pos === 1
                                  ? 'font-bold text-amber-400'
                                  : isRelZone
                                  ? 'font-semibold text-red-400'
                                  : isProZone
                                  ? 'font-semibold text-emerald-400'
                                  : isCupSpot
                                  ? 'text-sky-400'
                                  : 'text-slate-400'
                              }
                            >
                              {row.pos}
                            </span>
                            {leagueTier === 1 && row.pos <= 2 && (
                              <span className="ml-1 text-[10px] text-sky-400">CC</span>
                            )}
                            {leagueTier === 2 && isProZone && (
                              <span className="ml-1 text-[10px] text-emerald-400">↑</span>
                            )}
                            {leagueTier === 2 && row.pos <= 2 && (
                              <span className="ml-0.5 text-[10px] text-teal-400">2CC</span>
                            )}
                            {isRelZone && (
                              <span className="ml-1 text-[10px] text-red-400">↓</span>
                            )}
                          </td>
                          <td className="py-2 px-3">
                            <button
                              type="button"
                              onClick={() =>
                                onInspect({ kind: 'club', name: row.club, league: leagueCode })
                              }
                              className={`text-left font-medium hover:text-amber-400 ${
                                row.pos === 1 ? 'text-amber-300 font-semibold' : 'text-slate-100'
                              }`}
                            >
                              {row.club}
                            </button>
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-slate-400 tabular-nums">
                            {row.P}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-slate-300 tabular-nums">
                            {row.W}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-slate-400 tabular-nums">
                            {row.D}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-slate-400 tabular-nums">
                            {row.L}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-slate-300 tabular-nums">
                            {gd >= 0 ? `+${gd}` : gd}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-amber-400 tabular-nums">
                            {row.Pts}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <div className="border-t border-white/10 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                  <span>
                    {leagueTier === 1
                      ? `Top 2: Champions Cup (CC)${relSpots > 0 ? ` · Bottom ${relSpots}: Relegated to ${pairedCode} (↓)` : ''}`
                      : `Top 2: Second Champions Cup (2CC)${promoSpots > 0 ? ` · Top ${promoSpots}: Promoted to ${pairedCode} (↑)` : ''}`}
                  </span>
                  {promoRelEntry && (
                    <span className="font-mono text-[10px] text-slate-300">
                      ↑ {promoRelEntry.promoted.map((x) => x.club).join(', ')} · ↓ {promoRelEntry.relegated.map((x) => x.club).join(', ')}
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* League Wealth Tier & Prize / TV Distribution */}
          {(() => {
            const wealthTier = getLeagueWealthTier(leagueCode, lgInfo);
            const slots = Math.max(summary.clubCount, LEAGUE_POS_BASE_PRIZE_MLN.length);
            const rows = Array.from({ length: Math.min(16, slots) }, (_, i) => {
              const pos = i + 1;
              const basePrize = LEAGUE_POS_BASE_PRIZE_MLN[pos - 1] ?? 1.5;
              const prizeMln = Math.round(basePrize * wealthTier * 10) / 10;
              const tvMln =
                Math.round(
                  (18 + Math.max(0, summary.clubCount - pos) * 1.6 + Math.max(0, summary.avgRep - 3.0) * 6.5) *
                    wealthTier *
                    10
                ) / 10;
              const commMln =
                Math.round(
                  (4.5 + Math.max(0, summary.avgRep - 2.5) * 11.5 + (pos <= 4 ? 3.5 : 0)) *
                    wealthTier *
                    10
                ) / 10;
              return { pos, prizeMln, tvMln, commMln, total: Math.round((prizeMln + tvMln + commMln) * 10) / 10 };
            });

            return (
              <div className="rounded-lg border border-white/10 bg-[#121824] overflow-hidden">
                <div className="border-b border-white/10 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-display text-sm font-semibold text-slate-100">
                    <Landmark className="h-4 w-4 text-emerald-400" />
                    League Wealth Tier &amp; Payout Distribution
                  </div>
                  <span className="font-mono text-xs text-amber-400 tabular-nums">
                    Wealth Multiplier: {wealthTier.toFixed(2)}x
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-white/10 text-left text-[11px] uppercase tracking-wider text-slate-500">
                        <th className="py-2 px-3">Pos</th>
                        <th className="py-2 px-3 text-right">Prize Money</th>
                        <th className="py-2 px-3 text-right">Est. TV Share</th>
                        <th className="py-2 px-3 text-right">Est. Commercial</th>
                        <th className="py-2 px-3 text-right">Total Pool</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5 font-mono tabular-nums">
                      {rows.map((r) => (
                        <tr key={r.pos} className="hover:bg-white/[0.03]">
                          <td className="py-1.5 px-3 text-slate-300">
                            #{r.pos}
                            {r.pos === 1 ? ' (Champ)' : r.pos <= 4 ? ' (Top 4)' : ''}
                          </td>
                          <td className="py-1.5 px-3 text-right text-amber-400">${r.prizeMln.toFixed(1)}M</td>
                          <td className="py-1.5 px-3 text-right text-sky-400">${r.tvMln.toFixed(1)}M</td>
                          <td className="py-1.5 px-3 text-right text-slate-300">${r.commMln.toFixed(1)}M</td>
                          <td className="py-1.5 px-3 text-right font-bold text-emerald-400">
                            ${r.total.toFixed(1)}M
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* TAB 2: ACTIVE NATIONAL TEAM CALL-UPS */}
      {tab === 'callups' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 rounded-md border border-white/10 bg-[#121824] p-1">
              {(
                [
                  ['all', `All (${summary.callups.length})`],
                  ...(assignedNation
                    ? [
                        ['domestic', `${assignedNation} (${summary.domesticCallupsCount})`],
                        ['foreign', `Abroad (${summary.foreignCallupsCount})`],
                      ]
                    : []),
                ] as Array<[CallupFilter, string]>
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setCallupFilter(k)}
                  className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                    callupFilter === k
                      ? 'bg-amber-400 text-[#0B0F17] font-semibold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
            {assignedNation && (
              <span className="text-[11px] text-slate-500">
                <Flag className="inline h-3 w-3 mr-1 text-emerald-400" />
                {leagueTier === 2
                  ? `${assignedNation} Tier 2 players face stricter call-up weighting (rarer national caps)`
                  : `${assignedNation} players here receive a +4 OVR domestic selection bonus`}
              </span>
            )}
          </div>

          <div className="rounded-lg border border-white/10 bg-[#121824] overflow-hidden">
            {filteredCallups.length === 0 ? (
              <div className="p-5 text-xs text-slate-500">
                No capped or called-up internationals match this filter.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-left text-[11px] uppercase tracking-wider text-slate-500">
                      <th className="py-2.5 px-3">Pos</th>
                      <th className="py-2.5 px-3">Player</th>
                      <th className="py-2.5 px-3">Club</th>
                      <th className="py-2.5 px-3">National Team</th>
                      <th className="py-2.5 px-3 text-right">OVR</th>
                      <th className="py-2.5 px-3 text-right">Caps</th>
                      <th className="py-2.5 px-3 text-right">Goals</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {filteredCallups.slice(0, 80).map((c) => (
                      <tr key={c.id || c.name} className="hover:bg-white/[0.03]">
                        <td className="py-2 px-3 font-mono text-slate-400">{c.pos}</td>
                        <td className="py-2 px-3">
                          <button
                            type="button"
                            onClick={() =>
                              onInspect({
                                kind: 'player',
                                name: c.name,
                                club: c.club,
                                league: leagueCode,
                                id: c.id,
                              })
                            }
                            className="font-medium text-slate-100 hover:text-amber-400 text-left"
                          >
                            {c.name}
                          </button>
                          {c.isInCurrentSquad && (
                            <span className="ml-1.5 text-[10px] text-emerald-400">Active XI Pool</span>
                          )}
                        </td>
                        <td className="py-2 px-3">
                          <button
                            type="button"
                            onClick={() =>
                              onInspect({ kind: 'club', name: c.club, league: leagueCode })
                            }
                            className="text-slate-300 hover:text-amber-400 text-left"
                          >
                            {c.club}
                          </button>
                        </td>
                        <td className="py-2 px-3">
                          <button
                            type="button"
                            onClick={() => onInspect({ kind: 'nation', name: c.nationality })}
                            className="inline-flex items-center gap-1.5 text-slate-200 hover:text-amber-400"
                          >
                            <NationFlag nation={c.nationality} size="xs" />
                            <span>{c.nationality}</span>
                          </button>
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-semibold text-amber-400 tabular-nums">
                          {c.ovr}
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-slate-200 tabular-nums">
                          {c.caps}
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-slate-300 tabular-nums">
                          {c.goals}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: PAST CHAMPIONS */}
      {tab === 'history' && (
        <div className="rounded-lg border border-white/10 bg-[#121824] p-4">
          <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            <Trophy className="h-3.5 w-3.5 text-amber-400" />
            {lgInfo.name} Champions Roll
          </div>
          {pastWinners.length === 0 ? (
            <p className="text-xs text-slate-500">No historical league champions recorded yet.</p>
          ) : (
            <div className="divide-y divide-white/5">
              {pastWinners.map((w) => (
                <div
                  key={w.year}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-slate-400 tabular-nums w-10">{w.year}</span>
                    <button
                      type="button"
                      onClick={() =>
                        onInspect({ kind: 'club', name: w.champion, league: leagueCode })
                      }
                      className="font-semibold text-amber-300 hover:underline"
                    >
                      {w.champion}
                    </button>
                  </div>
                  {w.awards?.golden_boot && (
                    <button
                      type="button"
                      onClick={() =>
                        onInspect({
                          kind: 'player',
                          name: w.awards!.golden_boot.name,
                          club: w.awards!.golden_boot.club,
                          league: leagueCode,
                        })
                      }
                      className="text-[11px] text-slate-400 hover:text-amber-300 font-mono"
                    >
                      Boot: {w.awards.golden_boot.name} ({w.awards.golden_boot.g}G)
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
