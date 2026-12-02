import { useMemo } from 'react';
import { Award, Briefcase, Calendar, Shield, TrendingUp, Trophy, UserCheck, Users } from 'lucide-react';
import { getLeagueTier, STYLE_MODS } from '../../engine/constants';
import { posSuffix } from '../../engine/generator';
import { buildAdvancedManagerBlueprint } from '../../engine/managerAI';
import { NationFlag } from '../common/NationFlag';
import type {
  Club,
  ClubManager,
  InspectorTarget,
  PoolManager,
  RetiredManager,
  StateFile,
  YearbookDigest,
} from '../../types/gcff';

export interface ManagerDetailBodyProps {
  kind: 'active' | 'pool' | 'retired';
  manager: ClubManager | PoolManager | RetiredManager;
  clubName?: string;
  leagueCode?: string;
  clubObj?: Club;
  state: StateFile;
  digest?: YearbookDigest | null;
  onInspect: (t: InspectorTarget) => void;
}

function retirementReasonLabel(reason?: string): string {
  switch (reason) {
    case 'VETERAN_LONGEVITY':
      return 'Retired After Distinguished Veteran Career';
    case 'STEPPED_DOWN_ON_HIGH':
      return 'Stepped Down at the Top';
    case 'BURNOUT_AFTER_SACK':
      return 'Retired Following Departure';
    case 'NATURAL_AGE':
    default:
      return 'Natural Retirement';
  }
}

export function ManagerDetailBody({
  kind,
  manager,
  clubName,
  leagueCode,
  clubObj,
  state,
  digest,
  onInspect,
}: ManagerDetailBodyProps) {
  const currentYear = state.meta?.year || 2026;
  const age =
    kind === 'retired'
      ? (manager as RetiredManager).age_at_retirement
      : (manager as ClubManager).age;
  const nationality = manager.nationality || 'England';
  const rating = manager.rating ?? 68;
  const reputation = manager.reputation ?? 3.2;
  const cs = manager.career_stats;

  const standingRow = useMemo(() => {
    if (!clubName || !leagueCode) return null;
    return digest?.standings?.[leagueCode]?.table?.find((r) => r.club === clubName) || null;
  }, [digest, leagueCode, clubName]);

  const activeBlueprint = useMemo(() => {
    if (kind !== 'active' || !clubObj || !leagueCode || !clubName) return null;
    const cm = manager as ClubManager;
    if (cm.season_plan) return cm.season_plan;
    const lgEntry = state.players?.[leagueCode];
    return buildAdvancedManagerBlueprint(
      clubObj,
      leagueCode,
      lgEntry,
      currentYear,
      state.meta?.tech_base_year,
      {
        predictedPos: digest?.preSeasonPredictions?.[leagueCode]?.[clubName],
        actualPos: standingRow?.pos,
        totalClubs: Object.keys(lgEntry?.clubs || {}).length || 16,
      }
    );
  }, [kind, clubObj, leagueCode, clubName, manager, state.players, currentYear, state.meta?.tech_base_year, digest, standingRow?.pos]);

  const winPct = cs && cs.matches > 0 ? ((cs.wins / cs.matches) * 100).toFixed(1) : '0.0';
  const totalTrophies =
    (cs?.league_titles || 0) +
    (cs?.tier2_titles || 0) +
    (cs?.champions_cups || 0) +
    (cs?.second_champions_cups || 0) +
    (cs?.cwc_titles || 0);

  const tacticBonus = (manager as ClubManager).tactic_bonus;
  const clubStyle = clubObj?.playing_style;
  const clubStyleMod = clubStyle ? STYLE_MODS[clubStyle] : undefined;
  const statusBadge =
    kind === 'active'
      ? { label: 'Active Head Coach', cls: 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300' }
      : kind === 'pool'
      ? { label: 'Free-Agent Manager Pool', cls: 'border-sky-400/45 bg-sky-500/15 text-sky-300' }
      : { label: `Retired (${(manager as RetiredManager).retired_year})`, cls: 'border-amber-400/45 bg-amber-400/15 text-amber-300' };

  return (
    <div className="space-y-5">
      {/* Header Profile */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <NationFlag
              nation={nationality}
              size="md"
            />
            <h2 className="font-display text-2xl font-bold text-slate-100 truncate">
              {manager.name}
            </h2>
            <span className={`rounded border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${statusBadge.cls}`}>
              {statusBadge.label}
            </span>
          </div>

          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-300">
            <span>{nationality}</span>
            <span>·</span>
            <span className="font-mono tabular-nums">
              {kind === 'retired' ? `Retired at age ${age}` : `Age ${age}yo`}
            </span>
            <span>·</span>
            <span>Style: <strong className="text-slate-100">{manager.preferred_style}</strong></span>
            {manager.adaptability !== undefined && (
              <>
                <span>·</span>
                <span className="font-mono text-amber-300 tabular-nums">
                  Adaptability {manager.adaptability}/20
                </span>
              </>
            )}
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            {kind === 'active' && clubName && leagueCode && (
              <div className="flex items-center gap-1.5">
                <Briefcase className="h-3.5 w-3.5 text-amber-400" />
                <button
                  type="button"
                  onClick={() => onInspect({ kind: 'club', name: clubName })}
                  className="font-semibold text-amber-300 hover:underline"
                >
                  {clubName}
                </button>
                <button
                  type="button"
                  onClick={() => onInspect({ kind: 'league', code: leagueCode })}
                  className="font-mono text-[11px] text-slate-400 hover:text-slate-200"
                >
                  ({leagueCode}{getLeagueTier(leagueCode, state.players?.[leagueCode]) === 2 ? ' · Tier 2' : ''})
                </button>
              </div>
            )}

            {kind === 'pool' && (
              <div className="text-slate-300">
                {(manager as PoolManager).availability_reason || 'Available in managerial free-agent market'}
                {(manager as PoolManager).last_club && (
                  <span className="text-slate-400">
                    {' '}· Last club:{' '}
                    <button
                      type="button"
                      onClick={() => onInspect({ kind: 'club', name: (manager as PoolManager).last_club! })}
                      className="text-amber-300 hover:underline"
                    >
                      {(manager as PoolManager).last_club}
                    </button>
                  </span>
                )}
              </div>
            )}

            {kind === 'retired' && (
              <div className="text-slate-300">
                {retirementReasonLabel((manager as RetiredManager).retirement_reason)}
                {(manager as RetiredManager).last_club && (
                  <span className="text-slate-400">
                    {' '}· Final club:{' '}
                    <button
                      type="button"
                      onClick={() => onInspect({ kind: 'club', name: (manager as RetiredManager).last_club! })}
                      className="text-amber-300 hover:underline"
                    >
                      {(manager as RetiredManager).last_club}
                    </button>
                  </span>
                )}
              </div>
            )}
          </div>

          {manager.tactical_dna && (
            <div className="mt-2 font-mono text-[11px] text-emerald-300/90">
              Tactical DNA: {manager.tactical_dna.mentality_tendency} · {manager.tactical_dna.primary_style} ({manager.tactical_dna.preferred_formation})
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="rounded-md border border-white/10 bg-[#121824] px-3.5 py-2 text-center">
            <div className="text-[11px] text-slate-400">RATING</div>
            <div className="font-mono text-2xl font-bold text-amber-400 tabular-nums">{rating}</div>
          </div>
          <div className="rounded-md border border-white/10 bg-[#121824] px-3.5 py-2 text-center">
            <div className="text-[11px] text-slate-400">REP</div>
            <div className="font-mono text-2xl font-bold text-emerald-400 tabular-nums">
              {reputation.toFixed(1)}
            </div>
          </div>
          {kind !== 'retired' && (
            <div className="rounded-md border border-white/10 bg-[#121824] px-3.5 py-2 text-center">
              <div className="text-[11px] text-slate-400">WAGE</div>
              <div className="font-mono text-xl font-bold text-slate-100 tabular-nums">
                ${(manager as ClubManager).weekly_wage ?? 25}K
              </div>
              <div className="text-[10px] font-mono text-slate-400">
                {(manager as ClubManager).contract_years_remaining ?? 2}y deal
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Active Tenure & Board Expectations */}
      {kind === 'active' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section className="rounded-lg border border-white/10 bg-[#121824] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-emerald-400" />
                <h3 className="font-display text-sm font-semibold text-slate-100">
                  Board Standing &amp; Job Security
                </h3>
              </div>
              <span className="font-mono text-xs font-bold text-amber-300 tabular-nums">
                {(manager as ClubManager).board_confidence ?? 68}/100
              </span>
            </div>
            {(() => {
              const conf = (manager as ClubManager).board_confidence ?? 68;
              const expPos = (manager as ClubManager).expected_league_pos ?? activeBlueprint?.expectedLeaguePos ?? 6;
              const barCls = conf >= 72 ? 'bg-emerald-400' : conf >= 48 ? 'bg-amber-400' : 'bg-rose-400';
              return (
                <>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                    <div className={`h-full transition-all ${barCls}`} style={{ width: `${Math.min(100, Math.max(0, conf))}%` }} />
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums">
                    <div className="rounded border border-white/10 bg-[#0B0F17] p-2.5">
                      <div className="font-sans text-[11px] text-slate-400">Board Target</div>
                      <div className="mt-1 font-bold text-slate-100">
                        {expPos}{posSuffix(expPos)}
                      </div>
                    </div>
                    <div className="rounded border border-white/10 bg-[#0B0F17] p-2.5">
                      <div className="font-sans text-[11px] text-slate-400">Current Pos</div>
                      <div className="mt-1 font-bold text-amber-400">
                        {standingRow?.pos ? `${standingRow.pos}${posSuffix(standingRow.pos)}` : 'Pre-Season'}
                      </div>
                    </div>
                    <div className="rounded border border-white/10 bg-[#0B0F17] p-2.5">
                      <div className="font-sans text-[11px] text-slate-400">Tenure</div>
                      <div className="mt-1 font-bold text-slate-100">
                        {(manager as ClubManager).years_at_club ?? 0}y
                        <span className="text-[10px] font-normal text-slate-500">
                          {' '}({(manager as ClubManager).tenure_start_year ?? currentYear})
                        </span>
                      </div>
                    </div>
                  </div>
                </>
              );
            })()}
          </section>

          <section className="rounded-lg border border-white/10 bg-[#121824] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-amber-400" />
                <h3 className="font-display text-sm font-semibold text-slate-100">
                  Tactical Contribution &amp; Mandate
                </h3>
              </div>
              {clubName && (
                <button
                  type="button"
                  onClick={() => onInspect({ kind: 'club', name: clubName })}
                  className="text-[11px] font-medium text-amber-400 hover:text-amber-300"
                >
                  Open Club Dossier →
                </button>
              )}
            </div>
            {tacticBonus && (
              <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums">
                {[
                  ['Attack Boost', tacticBonus.att],
                  ['Midfield Boost', tacticBonus.mid],
                  ['Defense Boost', tacticBonus.def],
                ].map(([lbl, val]) => (
                  <div key={String(lbl)} className="rounded border border-white/10 bg-[#0B0F17] p-2.5 text-center">
                    <div className="font-sans text-[11px] text-slate-400">{lbl}</div>
                    <div className={`mt-1 text-base font-bold ${Number(val) > 0 ? 'text-emerald-400' : Number(val) < 0 ? 'text-rose-400' : 'text-slate-300'}`}>
                      {Number(val) >= 0 ? `+${val}` : val}
                    </div>
                  </div>
                ))}
              </div>
            )}
            {activeBlueprint && (
              <div className="rounded border border-white/10 bg-[#0B0F17] p-2.5 text-xs space-y-1">
                <div className="font-semibold text-amber-300">
                  {activeBlueprint.horizonLabel}: {activeBlueprint.clubObjective}
                </div>
                <div className="text-[11px] text-slate-300">{activeBlueprint.financialDirective}</div>
                {clubStyleMod && (
                  <div className="font-mono text-[10px] text-slate-500">
                    Club System: {clubStyle} ({clubObj?.in_possession_formation} / {clubObj?.out_of_possession_formation})
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Career Record Metrics */}
      <section className="rounded-lg border border-white/10 bg-[#121824] p-4 space-y-3">
        <div className="flex items-center justify-between border-b border-white/10 pb-2">
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-amber-400" />
            <h3 className="font-display text-sm font-semibold text-slate-100">
              Career Managerial Record
            </h3>
          </div>
          <span className="font-mono text-xs text-slate-400 tabular-nums">
            {cs?.seasons ?? 0} Seasons · {cs?.matches ?? 0} Matches
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-6 text-xs font-mono tabular-nums">
          {[
            ['W - D - L', cs ? `${cs.wins}-${cs.draws}-${cs.losses}` : '0-0-0', 'text-slate-100'],
            ['Win Rate', `${winPct}%`, 'text-emerald-400'],
            ['Total Trophies', String(totalTrophies), 'text-amber-400'],
            ['League Titles', `${cs?.league_titles ?? 0}${cs?.tier2_titles ? ` (+${cs.tier2_titles} T2)` : ''}`, 'text-slate-100'],
            ['Continental / CWC', `${cs?.champions_cups ?? 0} CC · ${cs?.cwc_titles ?? 0} CWC`, 'text-sky-300'],
            ['MOS Awards', String(cs?.manager_of_season_awards ?? 0), 'text-violet-300'],
          ].map(([lbl, val, tone]) => (
            <div key={String(lbl)} className="rounded border border-white/10 bg-[#0B0F17] p-2.5">
              <div className="font-sans text-[11px] text-slate-400">{lbl}</div>
              <div className={`mt-1 text-sm font-bold ${tone}`}>{val}</div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono text-slate-400 tabular-nums">
          <span className="inline-flex items-center gap-1">
            <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
            Promotions: <strong className="text-slate-200">{cs?.promotions ?? 0}</strong>
          </span>
          <span className="inline-flex items-center gap-1">
            <Calendar className="h-3.5 w-3.5 text-rose-400" />
            Relegations: <strong className="text-slate-200">{cs?.relegations ?? 0}</strong>
          </span>
          <span className="inline-flex items-center gap-1">
            <Users className="h-3.5 w-3.5 text-amber-400" />
            Times Sacked: <strong className="text-slate-200">{cs?.times_sacked ?? 0}</strong>
          </span>
          {(cs?.second_champions_cups ?? 0) > 0 && (
            <span className="inline-flex items-center gap-1">
              <Award className="h-3.5 w-3.5 text-cyan-400" />
              2nd Champions Cups: <strong className="text-slate-200">{cs?.second_champions_cups}</strong>
            </span>
          )}
        </div>
      </section>

      {/* Managerial Career Timeline */}
      <section className="rounded-lg border border-white/10 bg-[#121824] p-4 space-y-3">
        <div className="border-b border-white/10 pb-2 flex items-center justify-between">
          <h3 className="font-display text-sm font-semibold text-slate-100">
            Clubs Managed ({cs?.clubs_managed?.length ?? 0})
          </h3>
          {kind !== 'retired' && (
            <span className="text-[11px] text-slate-400">
              Retires typically in late 60s–76+ or after major longevity
            </span>
          )}
        </div>
        {!cs?.clubs_managed?.length ? (
          <p className="text-xs text-slate-500">
            No prior club appointments logged yet — awaiting first contract assignment.
          </p>
        ) : (
          <div className="divide-y divide-white/5 text-xs">
            {[...cs.clubs_managed].reverse().map((spell, idx) => (
              <div key={`${spell.club}-${spell.from_year}-${idx}`} className="py-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onInspect({ kind: 'club', name: spell.club })}
                    className="font-semibold text-slate-100 hover:text-amber-400"
                  >
                    {spell.club}
                  </button>
                  <span className="font-mono text-[11px] text-slate-400">({spell.league})</span>
                </div>
                <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums">
                  <span className="text-slate-300">
                    {spell.from_year} – {spell.to_year ?? 'Present'}
                  </span>
                  {spell.exit_reason && (
                    <span className="rounded border border-white/10 bg-[#0B0F17] px-2 py-0.5 text-[10px] text-slate-400">
                      {spell.exit_reason}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
