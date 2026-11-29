import { useMemo, useState } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { formatMarketValue, playerAvgRating, posSuffix } from '../../engine/generator';
import { computeGlobalClubRankings } from '../../utils/worldAnalytics';
import type {
  ChampionsKnockoutMatch,
  Club,
  InspectorTarget,
  MatchesDatabase,
  MatchResult,
  StateFile,
  YearbookDigest,
} from '../../types/gcff';
import { selectBestXiForClub, TacticalPitch } from './TacticalPitch';

interface ClubDetailBodyProps {
  name: string;
  league: string;
  leagueName: string;
  club: Club;
  state: StateFile;
  matchesDb?: MatchesDatabase | null;
  digest?: YearbookDigest | null;
  onInspect: (t: InspectorTarget) => void;
  onCompareH2H?: (kind: 'club' | 'player', name: string) => void;
}

type ClubTab = 'overview' | 'squad' | 'results' | 'history';
type PosGroup = 'ALL' | 'GK' | 'DEF' | 'MID' | 'FWD';
type SquadSort = 'ovr' | 'pot' | 'age' | 'val' | 'goals' | 'avg';
type CompFilter = 'ALL' | 'League' | 'Champions Cup' | 'CWC' | 'Custom Cups';

function knockoutToMatch(km: ChampionsKnockoutMatch): MatchResult {
  const parts = String(km.score || '0-0').split('-');
  const hg = Number.parseInt(parts[0] || '0', 10) || 0;
  const ag = Number.parseInt(parts[1] || '0', 10) || 0;
  return {
    h: km.home,
    a: km.away,
    sc: km.score,
    hg,
    ag,
    pos: km.pos ?? [0, 0],
    shots: km.shots ?? [0, 0],
    sot: km.sot ?? [0, 0],
    xg: km.xg ?? [0, 0],
    corners: km.corners,
    fouls: km.fouls,
    bigChances: km.bigChances,
    goalTypes: km.goalTypes,
    ev: km.ev ?? [],
    motm: km.motm ?? null,
    ratings: km.ratings ?? {},
    pens: km.pens ?? undefined,
    winner: km.winner,
  };
}

function posBucket(pos: string): Exclude<PosGroup, 'ALL'> {
  if (pos === 'GK') return 'GK';
  if (pos === 'CB' || pos === 'LB' || pos === 'RB') return 'DEF';
  if (pos === 'CDM' || pos === 'CM' || pos === 'CAM' || pos === 'LM' || pos === 'RM') return 'MID';
  return 'FWD';
}

export function ClubDetailBody({
  name,
  league,
  leagueName,
  club,
  state,
  matchesDb,
  digest,
  onInspect,
  onCompareH2H,
}: ClubDetailBodyProps) {
  const [tab, setTab] = useState<ClubTab>('overview');
  const [posGroup, setPosGroup] = useState<PosGroup>('ALL');
  const [sortBy, setSortBy] = useState<SquadSort>('ovr');
  const [formationPhase, setFormationPhase] = useState<'in' | 'out'>('in');
  const [compFilter, setCompFilter] = useState<CompFilter>('ALL');

  const roster = useMemo(() => club.players || [], [club.players]);

  const worldRankInfo = useMemo(() => {
    const all = computeGlobalClubRankings(state, digest);
    const idx = all.findIndex((r) => r.name === name);
    return idx >= 0 ? { rank: idx + 1, total: all.length } : null;
  }, [state, digest, name]);

  const squadMetrics = useMemo(() => {
    const byOvr = [...roster].sort((a, b) => b.overall - a.overall);
    const top11 = byOvr.slice(0, 11);
    const avgOvr = roster.length ? roster.reduce((s, p) => s + p.overall, 0) / roster.length : 0;
    const top11Ovr = top11.length ? top11.reduce((s, p) => s + p.overall, 0) / top11.length : 0;
    const avgAge = roster.length ? roster.reduce((s, p) => s + p.age, 0) / roster.length : 0;
    const totalValue = roster.reduce((s, p) => s + (p.market_value || 0), 0);
    const expiring = roster.filter((p) => (p.contract_years_remaining ?? 5) <= 1).length;
    const injuredNow = roster.filter((p) => (p.season_stats?.injured_weeks || 0) > 0).length;

    const topScorer = [...roster].sort((a, b) => (b.season_stats?.goals || 0) - (a.season_stats?.goals || 0))[0];
    const topAssister = [...roster].sort((a, b) => (b.season_stats?.assists || 0) - (a.season_stats?.assists || 0))[0];
    const topRated = [...roster]
      .filter((p) => (p.season_stats?.apps || 0) >= 5)
      .sort((a, b) => playerAvgRating(b) - playerAvgRating(a))[0];
    const mostValuable = [...roster].sort((a, b) => (b.market_value || 0) - (a.market_value || 0))[0];

    return { avgOvr, top11Ovr, avgAge, totalValue, expiring, injuredNow, topScorer, topAssister, topRated, mostValuable };
  }, [roster]);

  const standingRow = useMemo(
    () => digest?.standings?.[league]?.table?.find((r) => r.club === name) || null,
    [digest, league, name]
  );
  const predictedPos = digest?.preSeasonPredictions?.[league]?.[name];

  const activeFormation =
    formationPhase === 'in'
      ? club.in_possession_formation || '4-3-3'
      : club.out_of_possession_formation || '4-4-2';

  const bestXi = useMemo(() => selectBestXiForClub(roster, activeFormation), [roster, activeFormation]);

  const filteredRoster = useMemo(() => {
    const base = posGroup === 'ALL' ? [...roster] : roster.filter((p) => posBucket(p.position) === posGroup);
    base.sort((a, b) => {
      if (sortBy === 'pot') return b.potential - a.potential || b.overall - a.overall;
      if (sortBy === 'age') return a.age - b.age || b.overall - a.overall;
      if (sortBy === 'val') return (b.market_value || 0) - (a.market_value || 0);
      if (sortBy === 'goals') return (b.season_stats?.goals || 0) - (a.season_stats?.goals || 0);
      if (sortBy === 'avg') return playerAvgRating(b) - playerAvgRating(a);
      return b.overall - a.overall;
    });
    return base;
  }, [roster, posGroup, sortBy]);

  const clubMatches = useMemo(() => {
    if (!matchesDb) return [];
    const list: Array<{
      comp: Exclude<CompFilter, 'ALL'>;
      stage: string;
      isHome: boolean;
      opponent: string;
      scoreFor: number;
      scoreAgainst: number;
      outcome: 'W' | 'D' | 'L';
      xgText: string;
      match: MatchResult;
    }> = [];

    const pushMatch = (comp: Exclude<CompFilter, 'ALL'>, stage: string, m: MatchResult) => {
      if (m.h !== name && m.a !== name) return;
      const isHome = m.h === name;
      const sf = isHome ? m.hg : m.ag;
      const sa = isHome ? m.ag : m.hg;
      let outcome: 'W' | 'D' | 'L' = sf > sa ? 'W' : sf < sa ? 'L' : 'D';
      if (outcome === 'D' && m.winner) {
        outcome = m.winner === name ? 'W' : 'L';
      }
      const hasXg = m.xg && (m.xg[0] > 0 || m.xg[1] > 0);
      list.push({
        comp,
        stage,
        isHome,
        opponent: isHome ? m.a : m.h,
        scoreFor: sf,
        scoreAgainst: sa,
        outcome,
        xgText: hasXg ? `${(isHome ? m.xg[0] : m.xg[1]).toFixed(1)}–${(isHome ? m.xg[1] : m.xg[0]).toFixed(1)}` : '—',
        match: m,
      });
    };

    const lgObj = matchesDb.leagues?.[league];
    if (lgObj) {
      lgObj.weeks.forEach((wk, idx) => {
        for (const m of wk) pushMatch('League', `MW ${idx + 1}`, m);
      });
    }

    if (matchesDb.champions_cup) {
      for (const [letter, gms] of Object.entries(matchesDb.champions_cup.group_results || {})) {
        for (const gm of gms) {
          if ('ev' in gm && 'pos' in gm) {
            pushMatch('Champions Cup', `Group ${letter}`, gm);
          } else if (gm.h === name || gm.a === name) {
            const [hg, ag] = gm.sc.split('-').map((v) => Number.parseInt(v || '0', 10) || 0);
            pushMatch('Champions Cup', `Group ${letter}`, {
              h: gm.h,
              a: gm.a,
              sc: gm.sc,
              hg,
              ag,
              pos: [0, 0],
              shots: [0, 0],
              sot: [0, 0],
              xg: [0, 0],
              ev: [],
              motm: null,
              ratings: {},
            });
          }
        }
      }
      matchesDb.champions_cup.semis?.forEach((km, idx) => {
        pushMatch('Champions Cup', `Semifinal ${idx + 1}`, knockoutToMatch(km));
      });
      if (matchesDb.champions_cup.final) {
        pushMatch('Champions Cup', 'Final', knockoutToMatch(matchesDb.champions_cup.final));
      }
    }

    if (matchesDb.cup) {
      for (const [letter, weeks] of Object.entries(matchesDb.cup.group_results || {})) {
        weeks.forEach((wk, wIdx) => {
          for (const m of wk) pushMatch('CWC', `Group ${letter} W${wIdx + 1}`, m);
        });
      }
      for (const round of ['R32', 'R16', 'QF', 'SF', 'FINAL']) {
        for (const km of matchesDb.cup.knockout?.[round] || []) {
          pushMatch('CWC', round, knockoutToMatch(km));
        }
      }
    }

    for (const cupData of Object.values(matchesDb.custom_cups || {})) {
      const label = cupData.shortName || cupData.name;
      for (const [grp, gms] of Object.entries(cupData.group_results || {})) {
        for (const m of gms || []) pushMatch('Custom Cups', `${label} · Grp ${grp}`, m);
      }
      for (const [roundName, kms] of Object.entries(cupData.rounds || {})) {
        for (const km of kms || []) pushMatch('Custom Cups', `${label} · ${roundName}`, knockoutToMatch(km));
      }
    }

    return list;
  }, [matchesDb, league, name]);

  const filteredClubMatches = useMemo(
    () => (compFilter === 'ALL' ? clubMatches : clubMatches.filter((m) => m.comp === compFilter)),
    [clubMatches, compFilter]
  );

  const hist = state.club_histories?.[league]?.[name] || {};
  const sortedHist = useMemo(
    () => Object.entries(hist).sort((a, b) => Number(a[0]) - Number(b[0])),
    [hist]
  );

  const clubTransfers = useMemo(() => {
    const arrivals: Array<{ player: string; season: number; window?: string; otherClub: string; ovr: number; val: number }> = [];
    const departures: Array<{ player: string; season: number; window?: string; otherClub: string; ovr: number; val: number }> = [];

    const scanTransfers = (pName: string, transfers: Array<{ season: number; window?: string; from: string; to: string; overall_at_transfer: number; market_value_at_transfer: number }>) => {
      for (const tr of transfers || []) {
        if (tr.to === name) {
          arrivals.push({
            player: pName,
            season: tr.season,
            window: tr.window,
            otherClub: tr.from,
            ovr: tr.overall_at_transfer,
            val: tr.market_value_at_transfer,
          });
        } else if (tr.from === name) {
          departures.push({
            player: pName,
            season: tr.season,
            window: tr.window,
            otherClub: tr.to,
            ovr: tr.overall_at_transfer,
            val: tr.market_value_at_transfer,
          });
        }
      }
    };

    for (const lgObj of Object.values(state.players || {})) {
      for (const c of Object.values(lgObj.clubs || {})) {
        for (const p of c.players || []) {
          scanTransfers(p.name, p.career_stats?.transfers || []);
        }
      }
    }
    for (const rp of state.retired_players || []) {
      scanTransfers(rp.name, rp.career_stats?.transfers || []);
    }

    arrivals.sort((a, b) => b.season - a.season || b.val - a.val);
    departures.sort((a, b) => b.season - a.season || b.val - a.val);
    return { arrivals, departures };
  }, [state, name]);

  return (
    <div className="space-y-5">
      {/* Club Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-4">
        <div className="flex items-start gap-3.5">
          <span
            className="mt-0.5 h-11 w-11 shrink-0 rounded-md border border-white/20 shadow"
            style={{
              background: `linear-gradient(135deg, ${club.colors?.primary || '#334155'} 50%, ${
                club.colors?.secondary || '#1E293B'
              } 50%)`,
            }}
            aria-hidden="true"
          />
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-100">{name}</h2>
            <div className="mt-1 text-xs text-slate-400">
              {leagueName} ({league}) · Rep {club.reputation.toFixed(1)} · Academy{' '}
              {club.academy_rating.toFixed(2)} · Morale {(club.morale ?? 75).toFixed(1)}
            </div>
            <div className="mt-1 text-xs text-slate-300">
              {club.stadium?.name} ({club.stadium?.capacity?.toLocaleString()} cap) · {club.playing_style}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
              {worldRankInfo && (
                <span className="rounded border border-white/10 bg-[#121824] px-2 py-0.5 font-mono tabular-nums text-slate-300">
                  <span className="font-bold text-emerald-400">#{worldRankInfo.rank}</span> World (of {worldRankInfo.total})
                </span>
              )}
              {onCompareH2H && (
                <button
                  type="button"
                  onClick={() => onCompareH2H('club', name)}
                  className="inline-flex items-center gap-1 rounded border border-amber-400/35 bg-amber-400/10 px-2.5 py-0.5 font-semibold text-amber-300 hover:bg-amber-400/20"
                >
                  <ArrowLeftRight className="h-3 w-3" />
                  <span>Compare H2H</span>
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {standingRow && standingRow.P > 0 && (
            <div className="rounded-md border border-white/10 bg-[#121824] px-3.5 py-2 text-center">
              <div className="text-[11px] text-slate-400">League Pos</div>
              <div className="font-mono text-xl font-bold text-amber-400 tabular-nums">
                {standingRow.pos}
                {posSuffix(standingRow.pos)}
              </div>
            </div>
          )}
          <div className="rounded-md border border-white/10 bg-[#121824] px-3.5 py-2 text-center">
            <div className="text-[11px] text-slate-400">Top-11 OVR</div>
            <div className="font-mono text-xl font-bold text-slate-100 tabular-nums">
              {squadMetrics.top11Ovr.toFixed(1)}
            </div>
          </div>
        </div>
      </div>

      {/* Multi Sub-Page Tabs */}
      <div className="flex flex-wrap items-center gap-1 rounded-lg border border-white/10 bg-[#121824] p-1 w-fit">
        {(
          [
            ['overview', 'Overview'],
            ['squad', `Squad & Tactics (${roster.length})`],
            ['results', `Season Results (${clubMatches.length})`],
            ['history', 'History & Transfers'],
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

      {/* SUB-PAGE 1: OVERVIEW */}
      {tab === 'overview' && (
        <div className="space-y-5">
          {/* Season Standing Strip */}
          {standingRow && standingRow.P > 0 && (
            <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
              {[
                ['Played', standingRow.P],
                ['W - D - L', `${standingRow.W}-${standingRow.D}-${standingRow.L}`],
                ['GF / GA', `${standingRow.GF} / ${standingRow.GA}`],
                ['GD', standingRow.GF - standingRow.GA >= 0 ? `+${standingRow.GF - standingRow.GA}` : standingRow.GF - standingRow.GA],
                ['Points', standingRow.Pts],
                ['Pre-Season', predictedPos ? `${predictedPos}${posSuffix(predictedPos)}` : '—'],
              ].map(([lbl, val]) => (
                <div key={String(lbl)} className="rounded border border-white/10 bg-[#121824] p-3">
                  <div className="text-[11px] text-slate-400">{lbl}</div>
                  <div className="mt-1 font-mono text-sm font-bold text-slate-100 tabular-nums">{val}</div>
                </div>
              ))}
            </div>
          )}

          {/* Trophy Cabinet */}
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {[
                ['League Titles', club.trophies?.league_titles ?? 0],
                ['Champions Cup', club.trophies?.champions_cup_titles ?? 0],
                ['ChCup Finals', club.trophies?.champions_cup_finals ?? 0],
                ['Club World Cup', club.trophies?.cwc_titles ?? 0],
              ].map(([label, val]) => (
                <div key={String(label)} className="rounded border border-white/10 bg-[#121824] p-3 text-center">
                  <div className="text-[11px] text-slate-400">{label}</div>
                  <div className="mt-1 font-mono text-lg font-bold text-amber-400 tabular-nums">{val}</div>
                </div>
              ))}
            </div>
            {club.trophies?.custom_cups_titles &&
              Object.keys(club.trophies.custom_cups_titles).length > 0 && (
                <div className="rounded border border-white/10 bg-[#121824] p-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                  <span className="text-slate-400 font-medium">Custom Cup Honors:</span>
                  {Object.entries(club.trophies.custom_cups_titles).map(([cupId, cnt]) => {
                    const cupLabel =
                      state.cups?.[cupId]?.name || matchesDb?.custom_cups?.[cupId]?.name || cupId;
                    return (
                      <span key={cupId} className="font-mono text-slate-200 tabular-nums">
                        {cupLabel}: <strong className="text-amber-400">{cnt}</strong>
                      </span>
                    );
                  })}
                </div>
              )}
          </div>

          {/* Tactics & Manager */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-md border border-white/10 bg-[#121824] p-4 text-xs">
              <div className="text-slate-400">Tactical Identity</div>
              <div className="mt-1 font-display text-base font-semibold text-slate-100">
                {club.playing_style}
              </div>
              <div className="mt-1.5 font-mono text-slate-300 tabular-nums">
                In Poss: {club.in_possession_formation} · Out Poss: {club.out_of_possession_formation}
              </div>
              <div className="mt-2 text-slate-400 font-mono tabular-nums">
                Squad Value: {formatMarketValue(squadMetrics.totalValue)} · Avg OVR {squadMetrics.avgOvr.toFixed(1)}
              </div>
            </div>

            <div className="rounded-md border border-white/10 bg-[#121824] p-4 text-xs">
              <div className="text-slate-400">Manager Dossier</div>
              <div className="mt-1 font-display text-base font-semibold text-slate-100">
                {club.manager?.name} ({club.manager?.age}yo)
              </div>
              <div className="mt-1.5 font-mono text-slate-300 tabular-nums">
                Preferred: {club.manager?.preferred_style}
              </div>
              <div className="mt-1 font-mono text-slate-400 tabular-nums">
                ATT {club.manager?.tactic_bonus?.att >= 0 ? '+' : ''}
                {club.manager?.tactic_bonus?.att} · MID {club.manager?.tactic_bonus?.mid >= 0 ? '+' : ''}
                {club.manager?.tactic_bonus?.mid} · DEF {club.manager?.tactic_bonus?.def >= 0 ? '+' : ''}
                {club.manager?.tactic_bonus?.def}
              </div>
            </div>
          </div>

          {/* Club Season Leaders */}
          <section>
            <h3 className="font-display text-sm font-semibold text-slate-100">Squad Leaders</h3>
            <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {[
                {
                  label: 'Top Scorer',
                  p: squadMetrics.topScorer,
                  stat: squadMetrics.topScorer ? `${squadMetrics.topScorer.season_stats?.goals || 0} goals` : '—',
                },
                {
                  label: 'Top Creator',
                  p: squadMetrics.topAssister,
                  stat: squadMetrics.topAssister ? `${squadMetrics.topAssister.season_stats?.assists || 0} assists` : '—',
                },
                {
                  label: 'Highest Rated (5+ apps)',
                  p: squadMetrics.topRated,
                  stat: squadMetrics.topRated ? `${playerAvgRating(squadMetrics.topRated).toFixed(2)} avg` : '—',
                },
                {
                  label: 'Most Valuable Asset',
                  p: squadMetrics.mostValuable,
                  stat: squadMetrics.mostValuable ? formatMarketValue(squadMetrics.mostValuable.market_value) : '—',
                },
              ].map((card) => (
                <div key={card.label} className="rounded-md border border-white/10 bg-[#121824] p-3.5 text-xs">
                  <div className="text-slate-400">{card.label}</div>
                  {card.p ? (
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onInspect({ kind: 'player', name: card.p!.name, club: name, league, id: card.p!.id })}
                        className="truncate font-semibold text-slate-100 hover:text-amber-400"
                      >
                        {card.p.name} ({card.p.position})
                      </button>
                      <span className="font-mono font-bold text-amber-400 tabular-nums shrink-0">
                        {card.stat}
                      </span>
                    </div>
                  ) : (
                    <div className="mt-1 text-slate-500">—</div>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* SUB-PAGE 2: SQUAD & TACTICS */}
      {tab === 'squad' && (
        <div className="space-y-5">
          {/* Squad Health Metrics */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            {[
              ['Avg OVR', squadMetrics.avgOvr.toFixed(1)],
              ['Top-11 OVR', squadMetrics.top11Ovr.toFixed(1)],
              ['Avg Age', `${squadMetrics.avgAge.toFixed(1)}y`],
              ['Total Value', formatMarketValue(squadMetrics.totalValue)],
              ['Expiring (≤1y)', `${squadMetrics.expiring} · ${squadMetrics.injuredNow} Inj`],
            ].map(([lbl, val]) => (
              <div key={String(lbl)} className="rounded border border-white/10 bg-[#121824] p-2.5">
                <div className="text-[11px] text-slate-400">{lbl}</div>
                <div className="mt-0.5 font-mono text-xs font-bold text-slate-100 tabular-nums">{val}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
            {/* Best XI 2D Pitch (5 cols) */}
            <div className="lg:col-span-5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-300">Best XI Formation</span>
                <div className="flex items-center gap-1 rounded border border-white/10 bg-[#121824] p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setFormationPhase('in')}
                    className={`rounded px-2 py-1 whitespace-nowrap ${
                      formationPhase === 'in' ? 'bg-amber-400 text-[#0B0F17] font-semibold' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    In Poss ({club.in_possession_formation})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormationPhase('out')}
                    className={`rounded px-2 py-1 whitespace-nowrap ${
                      formationPhase === 'out' ? 'bg-amber-400 text-[#0B0F17] font-semibold' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Out Poss ({club.out_of_possession_formation})
                  </button>
                </div>
              </div>

              <TacticalPitch
                formation={activeFormation}
                nodes={bestXi.starters.map((p, idx) => ({
                  player: p,
                  slotPos: p.position || (idx === 0 ? 'GK' : 'CM'),
                }))}
                primaryColor={club.colors?.primary || '#d97706'}
                secondaryColor={club.colors?.secondary || '#0f172a'}
                mode="club"
                onInspectPlayer={(p) => onInspect({ kind: 'player', name: p.name, club: name, league, id: p.id })}
              />
            </div>

            {/* Filterable Squad Table (7 cols) */}
            <div className="lg:col-span-7 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1 rounded border border-white/10 bg-[#121824] p-0.5 text-[11px]">
                  {(['ALL', 'GK', 'DEF', 'MID', 'FWD'] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setPosGroup(g)}
                      className={`rounded px-2.5 py-1 font-medium whitespace-nowrap ${
                        posGroup === g ? 'bg-amber-400 text-[#0B0F17] font-semibold' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>

                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SquadSort)}
                  aria-label="Sort squad"
                  className="rounded border border-white/10 bg-[#121824] px-2.5 py-1 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
                >
                  <option value="ovr">Sort: OVR</option>
                  <option value="pot">Sort: Potential</option>
                  <option value="avg">Sort: Avg Rating</option>
                  <option value="goals">Sort: Goals</option>
                  <option value="val">Sort: Value</option>
                  <option value="age">Sort: Youngest</option>
                </select>
              </div>

              <div className="overflow-x-auto rounded-md border border-white/10 bg-[#121824]">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-slate-400">
                      <th className="px-3 py-2">Player</th>
                      <th className="px-2 py-2">Pos</th>
                      <th className="px-2 py-2 text-right">Age</th>
                      <th className="px-2 py-2 text-right">OVR</th>
                      <th className="px-2 py-2 text-right">POT</th>
                      <th className="px-2 py-2 text-right">G</th>
                      <th className="px-2 py-2 text-right">A</th>
                      <th className="px-2 py-2 text-right">Avg</th>
                      <th className="px-3 py-2 text-right">Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {filteredRoster.map((p) => {
                      const avg = playerAvgRating(p);
                      return (
                        <tr
                          key={p.id}
                          onClick={() => onInspect({ kind: 'player', name: p.name, club: name, league, id: p.id })}
                          className="cursor-pointer hover:bg-white/[0.04]"
                        >
                          <td className="px-3 py-2">
                            <div className="font-medium text-slate-100">{p.name}</div>
                            <div className="text-[11px] text-slate-500">
                              {p.squad_role} · {p.contract_years_remaining}y
                            </div>
                          </td>
                          <td className="px-2 py-2 font-mono text-slate-300">{p.position}</td>
                          <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-300">{p.age}</td>
                          <td className="px-2 py-2 text-right font-mono font-bold tabular-nums text-amber-400">
                            {p.overall}
                          </td>
                          <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-400">
                            {p.potential}
                          </td>
                          <td className="px-2 py-2 text-right font-mono tabular-nums">
                            {p.season_stats?.goals || 0}
                          </td>
                          <td className="px-2 py-2 text-right font-mono tabular-nums">
                            {p.season_stats?.assists || 0}
                          </td>
                          <td className="px-2 py-2 text-right font-mono tabular-nums text-emerald-400">
                            {avg > 0 ? avg.toFixed(2) : '—'}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-300">
                            {formatMarketValue(p.market_value)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUB-PAGE 3: SEASON RESULTS */}
      {tab === 'results' && (
        <div className="space-y-4">
          {!matchesDb ? (
            <div className="rounded-lg border border-white/10 bg-[#121824] p-6 text-center text-xs text-slate-400">
              No match database loaded for Season {state.meta.year}. Simulate a season or attach{' '}
              <code className="font-mono text-slate-200">db_matches_{state.meta.year}.json</code> to browse match-by-match club results.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1 rounded border border-white/10 bg-[#121824] p-0.5 text-[11px]">
                  {(['ALL', 'League', 'Champions Cup', 'CWC', 'Custom Cups'] as const).map((cf) => (
                    <button
                      key={cf}
                      type="button"
                      onClick={() => setCompFilter(cf)}
                      className={`rounded px-2.5 py-1 font-medium whitespace-nowrap ${
                        compFilter === cf ? 'bg-amber-400 text-[#0B0F17] font-semibold' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {cf}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1 text-[11px] font-mono">
                  <span className="text-slate-400 mr-1">Form:</span>
                  {filteredClubMatches.slice(-8).map((item, idx) => (
                    <span
                      key={idx}
                      className={`inline-flex h-5 w-5 items-center justify-center rounded font-bold ${
                        item.outcome === 'W'
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                          : item.outcome === 'L'
                          ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                          : 'bg-slate-500/20 text-slate-300 border border-white/15'
                      }`}
                    >
                      {item.outcome}
                    </span>
                  ))}
                </div>
              </div>

              {filteredClubMatches.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">No matches played in this competition.</p>
              ) : (
                <div className="overflow-x-auto rounded-md border border-white/10 bg-[#121824]">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/10 text-slate-400">
                        <th className="px-3 py-2">Comp / Stage</th>
                        <th className="px-2 py-2">H/A</th>
                        <th className="px-3 py-2">Opponent</th>
                        <th className="px-2 py-2 text-center">Score</th>
                        <th className="px-2 py-2 text-right">xG</th>
                        <th className="px-3 py-2">MOTM</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {filteredClubMatches.map((item, idx) => (
                        <tr
                          key={idx}
                          onClick={() =>
                            onInspect({
                              kind: 'match',
                              match: item.match,
                              title: `${item.comp} · ${item.stage}`,
                              subtitle: item.match.motm ? `MOTM: ${item.match.motm}` : undefined,
                            })
                          }
                          className="cursor-pointer hover:bg-white/[0.04]"
                        >
                          <td className="px-3 py-2 text-slate-300 whitespace-nowrap">
                            {item.comp} · <span className="font-mono text-slate-400">{item.stage}</span>
                          </td>
                          <td className="px-2 py-2 font-mono text-slate-400">{item.isHome ? 'H' : 'A'}</td>
                          <td className="px-3 py-2 font-medium text-slate-100">{item.opponent}</td>
                          <td className="px-2 py-2 text-center">
                            <span
                              className={`inline-block rounded border px-2 py-0.5 font-mono font-bold tabular-nums ${
                                item.outcome === 'W'
                                  ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-400'
                                  : item.outcome === 'L'
                                  ? 'border-red-400/30 bg-red-500/10 text-red-400'
                                  : 'border-white/15 bg-[#0B0F17] text-amber-400'
                              }`}
                            >
                              {item.scoreFor}-{item.scoreAgainst}
                              {item.match.pens ? ` (${item.isHome ? item.match.pens.H : item.match.pens.A}-${item.isHome ? item.match.pens.A : item.match.pens.H}p)` : ''}
                            </span>
                          </td>
                          <td className="px-2 py-2 text-right font-mono text-slate-400 tabular-nums">
                            {item.xgText}
                          </td>
                          <td className="px-3 py-2 text-slate-400 truncate max-w-[140px]">
                            {item.match.motm || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* SUB-PAGE 4: HISTORY & TRANSFERS */}
      {tab === 'history' && (
        <div className="space-y-5">
          {/* League Finish Trajectory */}
          <section className="rounded-lg border border-white/10 bg-[#121824] p-4">
            <h3 className="font-display text-sm font-semibold text-slate-100">
              League Finish History ({sortedHist.length} Seasons)
            </h3>
            {sortedHist.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">No completed league seasons recorded yet.</p>
            ) : (
              <>
                {sortedHist.length >= 2 && (
                  <div className="mt-3 overflow-x-auto">
                    <svg viewBox="0 0 420 96" className="h-24 w-full max-w-lg">
                      <line x1="20" y1="14" x2="400" y2="14" stroke="rgba(251,191,36,0.2)" strokeDasharray="3 3" />
                      <line x1="20" y1="82" x2="400" y2="82" stroke="rgba(255,255,255,0.08)" />
                      {(() => {
                        const pts = sortedHist.map(([, pos], i) => {
                          const x = 20 + (i / Math.max(1, sortedHist.length - 1)) * 380;
                          const y = 14 + ((pos - 1) / 15) * 68;
                          return { x, y, pos, yr: sortedHist[i][0] };
                        });
                        const polyline = pts.map((p) => `${p.x},${p.y}`).join(' ');
                        return (
                          <>
                            <polyline
                              fill="none"
                              stroke="#fbbf24"
                              strokeWidth="2"
                              strokeLinejoin="round"
                              points={polyline}
                            />
                            {pts.map((p) => (
                              <g key={p.yr}>
                                <circle
                                  cx={p.x}
                                  cy={p.y}
                                  r="3.5"
                                  fill={p.pos === 1 ? '#fbbf24' : '#38bdf8'}
                                  stroke="#0B0F17"
                                  strokeWidth="1"
                                />
                                <title>{`${p.yr}: ${p.pos}${posSuffix(p.pos)}`}</title>
                              </g>
                            ))}
                          </>
                        );
                      })()}
                    </svg>
                  </div>
                )}
                <div className="mt-2 flex flex-wrap gap-2">
                  {sortedHist.map(([yr, pos]) => (
                    <div
                      key={yr}
                      className="rounded border border-white/10 bg-[#0B0F17]/80 px-2.5 py-1.5 font-mono text-xs tabular-nums"
                    >
                      <span className="text-slate-400">{yr}:</span>{' '}
                      <span className={pos === 1 ? 'font-bold text-amber-400' : 'text-slate-100'}>
                        {pos}
                        {posSuffix(pos)}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </section>

          {/* Club Transfer Ledger */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {[
              { title: `Arrivals (${clubTransfers.arrivals.length})`, rows: clubTransfers.arrivals, dir: 'from' },
              { title: `Departures (${clubTransfers.departures.length})`, rows: clubTransfers.departures, dir: 'to' },
            ].map((block) => (
              <section key={block.title} className="rounded-lg border border-white/10 bg-[#121824] p-4">
                <h3 className="font-display text-sm font-semibold text-slate-100 border-b border-white/10 pb-2">
                  {block.title}
                </h3>
                {block.rows.length === 0 ? (
                  <p className="mt-3 text-xs text-slate-500">No recorded transfers yet.</p>
                ) : (
                  <div className="mt-2 max-h-64 overflow-y-auto divide-y divide-white/5 text-xs">
                    {block.rows.map((tr, i) => (
                      <div key={i} className="py-2 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => onInspect({ kind: 'player', name: tr.player })}
                            className="font-medium text-slate-100 hover:text-amber-400 truncate block text-left"
                          >
                            {tr.player}
                          </button>
                          <div className="text-[11px] text-slate-400 truncate">
                            {tr.season} ({tr.window || 'Summer'}) · {block.dir}{' '}
                            <button
                              type="button"
                              onClick={() => onInspect({ kind: 'club', name: tr.otherClub })}
                              className="text-sky-400 hover:underline"
                            >
                              {tr.otherClub}
                            </button>
                          </div>
                        </div>
                        <div className="text-right font-mono tabular-nums shrink-0">
                          <div className="text-amber-400 font-semibold">{formatMarketValue(tr.val)}</div>
                          <div className="text-[11px] text-slate-400">{tr.ovr} OVR</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
