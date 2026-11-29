import { useMemo, useState } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { ATTRIBUTE_GROUPS } from '../../engine/constants';
import {
  careerWithSeason,
  competitionAvgRating,
  formatMarketValue,
  playerAvgRating,
  posSuffix,
} from '../../engine/generator';
import { getPlayerPositionalRanks } from '../../utils/worldAnalytics';
import type {
  ChampionsKnockoutMatch,
  Club,
  InspectorTarget,
  MatchesDatabase,
  MatchResult,
  Player,
  PlayerSeasonSnapshot,
  RetiredPlayer,
  StateFile,
  YearbookDigest,
} from '../../types/gcff';

interface ActivePlayerDetailProps {
  player: Player;
  club: string;
  league: string;
  state: StateFile;
  matchesDb?: MatchesDatabase | null;
  digest?: YearbookDigest | null;
  onInspect: (t: InspectorTarget) => void;
  onCompareH2H?: (kind: 'club' | 'player', name: string) => void;
}

interface RetiredPlayerDetailProps {
  player: RetiredPlayer;
  state: StateFile;
  onInspect: (t: InspectorTarget) => void;
  onCompareH2H?: (kind: 'club' | 'player', name: string) => void;
}

type ActivePlayerTab = 'overview' | 'attributes' | 'career' | 'compare';
type RetiredPlayerTab = 'summary' | 'legacy';
type CompSplit = 'total' | 'league' | 'cup' | 'champions';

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

function avgAttr(attrs: Record<string, number> | undefined, keys: string[]): number {
  if (!attrs || keys.length === 0) return 0;
  let sum = 0;
  for (const k of keys) sum += attrs[k] ?? 50;
  return sum / keys.length;
}

function PlayerRadarChart({ player }: { player: Player }) {
  const isGk = player.position === 'GK';
  const attrs = player.attributes;

  const axes = useMemo(() => {
    if (isGk) {
      return [
        { label: 'Shot Stop', value: avgAttr(attrs, ['Goalkeeping']) },
        { label: 'Command', value: avgAttr(attrs, ['Jumping_Reach', 'Heading', 'Punching_Tendency']) },
        { label: 'Sweeping', value: avgAttr(attrs, ['Rushing_Out_Tendency', 'Pace', 'Acceleration']) },
        { label: 'Distrib.', value: avgAttr(attrs, ['Passing', 'Vision', 'Tempo']) },
        { label: 'Mental', value: avgAttr(attrs, ['Composure', 'Stamina']) },
        { label: 'Aggress.', value: avgAttr(attrs, ['Aggression']) },
      ];
    }
    return [
      { label: 'Pace/Phys', value: avgAttr(attrs, ['Pace', 'Acceleration', 'Stamina']) },
      { label: 'Shooting', value: avgAttr(attrs, ['Finishing', 'Longshots', 'Heading']) },
      { label: 'Passing', value: avgAttr(attrs, ['Passing', 'Vision', 'Crossing', 'Tempo']) },
      { label: 'Dribbling', value: avgAttr(attrs, ['Dribbling', 'Technique', 'Flair']) },
      { label: 'Defending', value: avgAttr(attrs, ['Tackling', 'Aggression', 'Jumping_Reach']) },
      { label: 'Mental', value: avgAttr(attrs, ['Composure', 'Vision', 'Tempo']) },
    ];
  }, [isGk, attrs]);

  const cx = 135;
  const cy = 120;
  const maxR = 82;
  const rings = [25, 50, 75, 100];

  const pointAt = (idx: number, val: number) => {
    const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / axes.length;
    const r = (Math.max(0, Math.min(100, val)) / 100) * maxR;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    };
  };

  const polygonPoints = axes
    .map((a, i) => {
      const pt = pointAt(i, a.value);
      return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="rounded-lg border border-white/10 bg-[#121824] p-4 flex flex-col items-center">
      <div className="w-full flex items-center justify-between mb-1">
        <h4 className="font-display text-xs font-semibold text-slate-200">
          {isGk ? 'Goalkeeper Radar Profile' : 'Outfield Tactical Radar'}
        </h4>
        <span className="font-mono text-[11px] text-amber-400 tabular-nums">{player.position} · OVR {player.overall}</span>
      </div>
      <svg viewBox="0 0 270 240" className="w-full max-w-[270px] h-auto select-none">
        {rings.map((ring) => {
          const pts = axes
            .map((_, i) => {
              const p = pointAt(i, ring);
              return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
            })
            .join(' ');
          return (
            <polygon
              key={ring}
              points={pts}
              fill="none"
              stroke="rgba(255,255,255,0.1)"
              strokeWidth="1"
            />
          );
        })}

        {axes.map((a, i) => {
          const outer = pointAt(i, 100);
          const lblPos = pointAt(i, 118);
          return (
            <g key={a.label}>
              <line
                x1={cx}
                y1={cy}
                x2={outer.x}
                y2={outer.y}
                stroke="rgba(255,255,255,0.12)"
                strokeWidth="1"
              />
              <text
                x={lblPos.x}
                y={lblPos.y}
                textAnchor="middle"
                dominantBaseline="middle"
                fill="#94A3B8"
                fontSize="9.5"
                fontFamily="ui-sans-serif, system-ui, sans-serif"
              >
                {a.label}
              </text>
            </g>
          );
        })}

        <polygon
          points={polygonPoints}
          fill="rgba(251, 191, 36, 0.22)"
          stroke="#FBBF24"
          strokeWidth="2"
          strokeLinejoin="round"
        />

        {axes.map((a, i) => {
          const pt = pointAt(i, a.value);
          return (
            <g key={`${a.label}-dot`}>
              <circle cx={pt.x} cy={pt.y} r="3.2" fill="#FBBF24" stroke="#0B0F17" strokeWidth="1" />
              <title>{`${a.label}: ${a.value.toFixed(1)}`}</title>
            </g>
          );
        })}
      </svg>

      <div className="mt-1 grid w-full grid-cols-3 gap-1.5 text-[11px] font-mono tabular-nums">
        {axes.map((a) => (
          <div key={a.label} className="flex items-center justify-between rounded bg-[#0B0F17]/75 px-2 py-1 border border-white/5">
            <span className="text-slate-400 font-sans truncate">{a.label}</span>
            <span className="text-amber-400 font-bold ml-1">{Math.round(a.value)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function BestSeasonsAndLogSection({
  history,
  onInspectClub,
}: {
  history: PlayerSeasonSnapshot[] | undefined;
  onInspectClub: (club: string, league: string) => void;
}) {
  const deduped = useMemo(() => {
    const byYear = new Map<number, PlayerSeasonSnapshot>();
    for (const h of history || []) {
      byYear.set(h.year, h);
    }
    return Array.from(byYear.values()).sort((a, b) => b.year - a.year);
  }, [history]);

  const highlights = useMemo(() => {
    if (deduped.length === 0) return null;
    const rated = deduped.filter((s) => s.apps >= 10 && s.avg_rating > 0);
    const bestRating = (rated.length ? rated : deduped)
      .slice()
      .sort((a, b) => b.avg_rating - a.avg_rating)[0];
    const topGoals = deduped.slice().sort((a, b) => b.goals - a.goals || b.avg_rating - a.avg_rating)[0];
    const topGA = deduped
      .slice()
      .sort((a, b) => b.goals + b.assists - (a.goals + a.assists))[0];
    const bdorRanked = deduped
      .filter((s) => s.ballon_dor_rank && s.ballon_dor_rank > 0)
      .sort((a, b) => (a.ballon_dor_rank || 999) - (b.ballon_dor_rank || 999))[0];
    return { bestRating, topGoals, topGA, bdorRanked };
  }, [deduped]);

  return (
    <section className="border-t border-white/10 pt-4 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-sm font-semibold text-slate-100">
          Best Seasons &amp; Career Log ({deduped.length} seasons)
        </h3>
      </div>

      {deduped.length === 0 ? (
        <p className="text-xs text-slate-500">
          No season-by-season snapshots recorded yet. Simulate seasons to build this player&apos;s career archive.
        </p>
      ) : (
        <>
          {highlights && (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 text-xs">
              <div className="rounded border border-white/10 bg-[#121824] p-3">
                <div className="text-[11px] text-slate-400">Peak Rating Season</div>
                <div className="mt-1 font-mono text-sm font-bold text-emerald-400 tabular-nums">
                  {highlights.bestRating.avg_rating.toFixed(2)} ({highlights.bestRating.year})
                </div>
                <div className="text-[11px] text-slate-500 truncate">{highlights.bestRating.club}</div>
              </div>
              <div className="rounded border border-white/10 bg-[#121824] p-3">
                <div className="text-[11px] text-slate-400">Top Scoring Season</div>
                <div className="mt-1 font-mono text-sm font-bold text-amber-400 tabular-nums">
                  {highlights.topGoals.goals}G ({highlights.topGoals.year})
                </div>
                <div className="text-[11px] text-slate-500 truncate">{highlights.topGoals.club}</div>
              </div>
              <div className="rounded border border-white/10 bg-[#121824] p-3">
                <div className="text-[11px] text-slate-400">Best G+A Season</div>
                <div className="mt-1 font-mono text-sm font-bold text-sky-400 tabular-nums">
                  {highlights.topGA.goals + highlights.topGA.assists} G+A ({highlights.topGA.year})
                </div>
                <div className="text-[11px] text-slate-500 truncate">
                  {highlights.topGA.goals}G {highlights.topGA.assists}A · {highlights.topGA.club}
                </div>
              </div>
              <div className="rounded border border-white/10 bg-[#121824] p-3">
                <div className="text-[11px] text-slate-400">Best Ballon d&apos;Or Finish</div>
                <div className="mt-1 font-mono text-sm font-bold text-amber-300 tabular-nums">
                  {highlights.bdorRanked
                    ? `#${highlights.bdorRanked.ballon_dor_rank} (${highlights.bdorRanked.year})`
                    : 'Unranked'}
                </div>
                <div className="text-[11px] text-slate-500 truncate">
                  {highlights.bdorRanked ? highlights.bdorRanked.club : 'Top 100 eligible'}
                </div>
              </div>
            </div>
          )}

          <div className="max-h-72 overflow-y-auto rounded-md border border-white/10 bg-[#121824]">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 bg-[#121824] z-10">
                <tr className="border-b border-white/10 text-slate-400">
                  <th className="px-3 py-2">Year</th>
                  <th className="px-2 py-2">Club</th>
                  <th className="px-2 py-2 text-right">Age</th>
                  <th className="px-2 py-2 text-right">OVR</th>
                  <th className="px-2 py-2 text-right">Apps</th>
                  <th className="px-2 py-2 text-right">G</th>
                  <th className="px-2 py-2 text-right">A</th>
                  <th className="px-2 py-2 text-right">MOTM</th>
                  <th className="px-2 py-2 text-right">Avg</th>
                  <th className="px-3 py-2 text-right">BdO</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {deduped.map((sh) => (
                  <tr key={sh.year} className="hover:bg-white/[0.03]">
                    <td className="px-3 py-2 font-mono font-bold text-amber-400 tabular-nums">{sh.year}</td>
                    <td className="px-2 py-2 truncate max-w-[140px]">
                      <button
                        type="button"
                        onClick={() => onInspectClub(sh.club, sh.league)}
                        className="text-slate-200 hover:text-amber-400 hover:underline"
                      >
                        {sh.club}
                      </button>
                      <span className="ml-1 font-mono text-[10px] text-slate-500">{sh.league}</span>
                    </td>
                    <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-400">{sh.age}</td>
                    <td className="px-2 py-2 text-right font-mono font-semibold tabular-nums text-slate-100">
                      {sh.overall}
                    </td>
                    <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-300">{sh.apps}</td>
                    <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-200">{sh.goals}</td>
                    <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-300">{sh.assists}</td>
                    <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-400">{sh.motm}</td>
                    <td className="px-2 py-2 text-right font-mono tabular-nums text-emerald-400">
                      {sh.avg_rating > 0 ? sh.avg_rating.toFixed(2) : '—'}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums text-amber-300">
                      {sh.ballon_dor_rank ? `#${sh.ballon_dor_rank}` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

export function ActivePlayerDetailBody({
  player,
  club,
  league,
  state,
  matchesDb,
  digest,
  onInspect,
  onCompareH2H,
}: ActivePlayerDetailProps) {
  const [tab, setTab] = useState<ActivePlayerTab>('overview');
  const [compSplit, setCompSplit] = useState<CompSplit>('total');
  const combinedCareer = useMemo(() => careerWithSeason(player), [player]);
  const posRanks = useMemo(
    () => getPlayerPositionalRanks(state, player.name, player.position, false),
    [state, player.name, player.position]
  );

  const s = player.season_stats;
  const activeStats = compSplit === 'total' ? s : s?.[compSplit];
  const avgR =
    compSplit === 'total' ? playerAvgRating(player) : competitionAvgRating(player, compSplit);

  const per90 = useMemo(() => {
    const mins = activeStats?.minutes ?? 0;
    const apps = activeStats?.apps ?? 0;
    const g = activeStats?.goals ?? 0;
    const a = activeStats?.assists ?? 0;
    const xg = activeStats?.xg ?? 0;
    const shots = activeStats?.shots ?? 0;
    const kp = activeStats?.key_passes ?? 0;
    const saves = activeStats?.saves ?? 0;
    const gc = activeStats?.goals_conceded ?? 0;
    const f90 = mins > 0 ? 90 / mins : 0;

    return {
      g90: mins > 0 ? (g * f90).toFixed(2) : '0.00',
      a90: mins > 0 ? (a * f90).toFixed(2) : '0.00',
      ga90: mins > 0 ? ((g + a) * f90).toFixed(2) : '0.00',
      xg90: mins > 0 ? (xg * f90).toFixed(2) : '0.00',
      finishingDelta: g - xg,
      shots90: mins > 0 ? (shots * f90).toFixed(2) : '0.00',
      kp90: mins > 0 ? (kp * f90).toFixed(2) : '0.00',
      minPerGoal: g > 0 ? Math.round(mins / g) : null,
      savePct: saves + gc > 0 ? ((saves / (saves + gc)) * 100).toFixed(1) : null,
      gaPer90: mins > 0 ? (gc * f90).toFixed(2) : '0.00',
      apps,
    };
  }, [activeStats]);

  // Scan Season Match Log from matchesDb where player recorded rating
  const matchLog = useMemo(() => {
    if (!matchesDb) return [];
    const items: Array<{
      comp: string;
      stage: string;
      opponent: string;
      isHome: boolean;
      score: string;
      rating: number;
      goals: number;
      assists: number;
      yellow: number;
      red: number;
      subInMin?: number;
      subOutMin?: number;
      isMotm: boolean;
      match: MatchResult;
    }> = [];

    const checkMatch = (comp: string, stage: string, m: MatchResult) => {
      const rating = m.ratings?.[player.name];
      if (rating === undefined) return;
      const isHome = m.h === club;
      let goals = 0;
      let assists = 0;
      let yellow = 0;
      let red = 0;
      let subInMin: number | undefined;
      let subOutMin: number | undefined;

      for (const ev of m.ev || []) {
        if (ev[1] === 'G') {
          if (ev[3] === player.name) goals++;
          if (ev[4] === player.name) assists++;
        } else if (ev[1] === 'Y' && ev[3] === player.name) {
          yellow++;
        } else if (ev[1] === 'R' && ev[3] === player.name) {
          red++;
        } else if (ev[1] === 'S') {
          if (ev[3] === player.name) subOutMin = ev[0];
          if (ev[4] === player.name) subInMin = ev[0];
        }
      }

      items.push({
        comp,
        stage,
        opponent: isHome ? m.a : m.h,
        isHome,
        score: m.sc,
        rating,
        goals,
        assists,
        yellow,
        red,
        subInMin,
        subOutMin,
        isMotm: m.motm === player.name,
        match: m,
      });
    };

    const lgObj = matchesDb.leagues?.[league];
    if (lgObj) {
      lgObj.weeks.forEach((wk, wIdx) => {
        for (const m of wk) checkMatch(league, `MW ${wIdx + 1}`, m);
      });
    } else {
      for (const [lgCode, lData] of Object.entries(matchesDb.leagues || {})) {
        lData.weeks.forEach((wk, wIdx) => {
          for (const m of wk) checkMatch(lgCode, `MW ${wIdx + 1}`, m);
        });
      }
    }

    if (matchesDb.champions_cup) {
      for (const [letter, gms] of Object.entries(matchesDb.champions_cup.group_results || {})) {
        for (const gm of gms) {
          if ('ev' in gm && 'ratings' in gm) {
            checkMatch('ChCup', `Grp ${letter}`, gm);
          }
        }
      }
      matchesDb.champions_cup.semis?.forEach((km, idx) => {
        checkMatch('ChCup', `SF ${idx + 1}`, knockoutToMatch(km));
      });
      if (matchesDb.champions_cup.final) {
        checkMatch('ChCup', 'Final', knockoutToMatch(matchesDb.champions_cup.final));
      }
    }

    if (matchesDb.cup) {
      for (const [letter, weeks] of Object.entries(matchesDb.cup.group_results || {})) {
        weeks.forEach((wk, wIdx) => {
          for (const m of wk) checkMatch('CWC', `Grp ${letter} W${wIdx + 1}`, m);
        });
      }
      for (const round of ['R32', 'R16', 'QF', 'SF', 'FINAL']) {
        const roundMatches: ChampionsKnockoutMatch[] = matchesDb.cup.knockout?.[round] ?? [];
        for (const km of roundMatches) {
          checkMatch('CWC', round, knockoutToMatch(km));
        }
      }
    }

    for (const cupData of Object.values(matchesDb.custom_cups || {})) {
      const label = cupData.shortName || cupData.name;
      for (const [grp, gms] of Object.entries(cupData.group_results || {})) {
        for (const m of gms || []) checkMatch(label, `Grp ${grp}`, m);
      }
      for (const [roundName, kms] of Object.entries(cupData.rounds || {})) {
        for (const km of kms || []) checkMatch(label, roundName, knockoutToMatch(km));
      }
    }

    return items;
  }, [matchesDb, league, club, player.name]);

  // Ballon d'Or rank this year + Career universe rankings + records held
  const careerRanks = useMemo(() => {
    const bdorList = digest?.ballonDor?.top_100?.length
      ? digest.ballonDor.top_100
      : digest?.ballonDor?.top_10 || [];
    const bdorCandidate = bdorList.find((c) => c.name === player.name) || null;
    const allCareerPool: Array<{ name: string; goals: number; assists: number; apps: number; motm: number }> = [];

    for (const lgObj of Object.values(state.players || {})) {
      for (const c of Object.values(lgObj.clubs || {})) {
        for (const p of c.players || []) {
          const cc = careerWithSeason(p);
          allCareerPool.push({
            name: p.name,
            goals: cc.goals || 0,
            assists: cc.assists || 0,
            apps: cc.apps || 0,
            motm: cc.motm || 0,
          });
        }
      }
    }
    for (const rp of state.retired_players || []) {
      allCareerPool.push({
        name: rp.name,
        goals: rp.career_stats?.goals || 0,
        assists: rp.career_stats?.assists || 0,
        apps: rp.career_stats?.apps || 0,
        motm: rp.career_stats?.motm || 0,
      });
    }

    const rankOf = (key: 'goals' | 'assists' | 'apps' | 'motm') => {
      const sorted = [...allCareerPool].sort((a, b) => b[key] - a[key]);
      const idx = sorted.findIndex((x) => x.name === player.name);
      return idx >= 0 ? idx + 1 : null;
    };

    const recordsHeld = Object.entries(state.records || {})
      .filter(([, rec]) => rec.player === player.name)
      .map(([key, rec]) => ({ key, ...rec }));

    return {
      bdorCandidate,
      totalPool: allCareerPool.length,
      goalsRank: rankOf('goals'),
      assistsRank: rankOf('assists'),
      appsRank: rankOf('apps'),
      motmRank: rankOf('motm'),
      recordsHeld,
    };
  }, [state, digest, player.name]);

  // Club & League Positional Comparison
  const positionalCompare = useMemo(() => {
    const clubObj: Club | undefined = state.players?.[league]?.clubs?.[club];
    const teammates = (clubObj?.players || [])
      .filter((p) => p.position === player.position)
      .sort((a, b) => b.overall - a.overall);

    const leaguePosPeers: Player[] = [];
    for (const c of Object.values(state.players?.[league]?.clubs || {})) {
      for (const p of c.players || []) {
        if (p.position === player.position) leaguePosPeers.push(p);
      }
    }
    leaguePosPeers.sort((a, b) => b.overall - a.overall || playerAvgRating(b) - playerAvgRating(a));
    const lgOvrRank = leaguePosPeers.findIndex((p) => p.id === player.id || p.name === player.name) + 1;

    const leagueGoalPeers = [...leaguePosPeers].sort(
      (a, b) => (b.season_stats?.goals || 0) - (a.season_stats?.goals || 0)
    );
    const lgGoalRank = leagueGoalPeers.findIndex((p) => p.id === player.id || p.name === player.name) + 1;

    const universePosPeers: Array<{ player: Player; clubName: string; lgCode: string }> = [];
    for (const [lgCode, lgInfo] of Object.entries(state.players || {})) {
      for (const [cname, c] of Object.entries(lgInfo.clubs || {})) {
        for (const p of c.players || []) {
          if (p.position === player.position) {
            universePosPeers.push({ player: p, clubName: cname, lgCode });
          }
        }
      }
    }
    universePosPeers.sort(
      (a, b) => b.player.overall - a.player.overall || playerAvgRating(b.player) - playerAvgRating(a.player)
    );
    const uniOvrRank =
      universePosPeers.findIndex((x) => x.player.id === player.id || x.player.name === player.name) + 1;

    const topUniversePeers = universePosPeers.slice(0, 8);

    return {
      teammates,
      lgOvrRank,
      lgTotal: leaguePosPeers.length,
      lgGoalRank,
      uniOvrRank,
      uniTotal: universePosPeers.length,
      topUniversePeers,
    };
  }, [state, league, club, player.id, player.name, player.position]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-100">{player.name}</h2>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <button
              type="button"
              onClick={() => onInspect({ kind: 'club', name: club, league })}
              className="font-medium text-amber-400 hover:underline"
            >
              {club}
            </button>
            <span>·</span>
            <span>{league}</span>
            <span>·</span>
            <span className="font-mono text-slate-200">{player.position}</span>
            <span>·</span>
            <span>{player.squad_role}</span>
            <span>·</span>
            <span>{player.nationality}</span>
          </div>
          <div className="mt-1.5 text-xs text-slate-400 tabular-nums">
            {player.age}yo · {player.height_cm}cm · {player.preferred_foot} foot · Contract{' '}
            {player.contract_years_remaining}y · Value{' '}
            <span className="font-mono text-slate-200">{formatMarketValue(player.market_value)}</span>
          </div>
          {player.traits.length > 0 && (
            <div className="mt-1.5 text-xs text-sky-400">
              Traits: <span className="text-slate-300">{player.traits.join(' · ')}</span>
            </div>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] font-mono tabular-nums text-slate-300">
            {posRanks.nowRank && (
              <span className="rounded border border-white/10 bg-[#121824] px-2 py-0.5">
                <span className="text-amber-400 font-bold">#{posRanks.nowRank}</span> {player.position} Now
              </span>
            )}
            {posRanks.oatRank && (
              <span className="rounded border border-white/10 bg-[#121824] px-2 py-0.5">
                <span className="text-emerald-400 font-bold">#{posRanks.oatRank}</span> {player.position} OAT
              </span>
            )}
            {onCompareH2H && (
              <button
                type="button"
                onClick={() => onCompareH2H('player', player.name)}
                className="inline-flex items-center gap-1 rounded border border-amber-400/35 bg-amber-400/10 px-2.5 py-0.5 font-sans text-[11px] font-semibold text-amber-300 hover:bg-amber-400/20"
              >
                <ArrowLeftRight className="h-3 w-3" />
                <span>Compare H2H</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="rounded-md border border-white/10 bg-[#121824] px-3.5 py-2 text-center">
            <div className="text-[11px] text-slate-400">OVR</div>
            <div className="font-mono text-2xl font-bold text-amber-400 tabular-nums">{player.overall}</div>
          </div>
          <div className="rounded-md border border-white/10 bg-[#121824] px-3.5 py-2 text-center">
            <div className="text-[11px] text-slate-400">POT</div>
            <div className="font-mono text-2xl font-bold text-slate-200 tabular-nums">{player.potential}</div>
          </div>
          <div className="rounded-md border border-white/10 bg-[#121824] px-3.5 py-2 text-center">
            <div className="text-[11px] text-slate-400">PEAK</div>
            <div className="font-mono text-2xl font-bold text-emerald-400 tabular-nums">
              {Math.max(
                player.peak_overall ?? 0,
                player.overall,
                ...(player.career_stats?.season_history || []).map((sh) => sh.overall)
              )}
            </div>
            {player.peak_overall_year && (
              <div className="text-[10px] font-mono text-slate-400 tabular-nums">
                {player.peak_overall_year}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Multi Sub-Page Tabs */}
      <div className="flex flex-wrap items-center gap-1 rounded-lg border border-white/10 bg-[#121824] p-1 w-fit">
        {(
          [
            ['overview', 'Overview'],
            ['attributes', 'Attributes & Radar'],
            ['career', 'Career & Transfers'],
            ['compare', 'Club & League Rank'],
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
          {/* Season Stats + Split */}
          <section>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-sm font-semibold text-slate-100">Current Season Stats</h3>
              <div className="flex items-center gap-1 rounded border border-white/10 bg-[#121824] p-0.5 text-[11px]">
                {(
                  [
                    ['total', 'All'],
                    ['league', 'League'],
                    ['champions', 'ChCup'],
                    ['cup', 'CWC'],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setCompSplit(k)}
                    className={`rounded px-2.5 py-1 whitespace-nowrap ${
                      compSplit === k ? 'bg-amber-400 text-[#0B0F17] font-semibold' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2.5 sm:grid-cols-6">
              {[
                ['Apps', activeStats?.apps ?? 0],
                ['Goals', activeStats?.goals ?? 0],
                ['Assists', activeStats?.assists ?? 0],
                ['xG', (activeStats?.xg ?? 0).toFixed(1)],
                ['MOTM', activeStats?.motm ?? 0],
                ['Avg Rating', avgR > 0 ? avgR.toFixed(2) : '—'],
              ].map(([label, val]) => (
                <div key={String(label)} className="rounded border border-white/10 bg-[#121824] p-2.5">
                  <div className="text-[11px] text-slate-400">{label}</div>
                  <div className="mt-1 font-mono text-sm font-bold text-slate-100 tabular-nums">{val}</div>
                </div>
              ))}
            </div>

            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-400 font-mono tabular-nums">
              <span>
                Starts/Sub: {activeStats?.starts ?? 0} / {activeStats?.sub_apps ?? 0}
              </span>
              <span>Minutes: {activeStats?.minutes ?? 0}</span>
              <span>Shots: {activeStats?.shots ?? 0}</span>
              <span>Key Passes: {activeStats?.key_passes ?? 0}</span>
              <span>Clean Sheets: {activeStats?.clean_sheets ?? 0}</span>
              {player.position === 'GK' && <span>Saves: {activeStats?.saves ?? 0}</span>}
              <span>
                Cards: {activeStats?.yellow_cards ?? 0}Y / {activeStats?.red_cards ?? 0}R
              </span>
            </div>

            {compSplit === 'total' && s?.goal_types && Object.keys(s.goal_types).length > 0 && (
              <div className="mt-3 rounded border border-white/10 bg-[#121824] p-3">
                <div className="text-[11px] font-semibold text-slate-300 mb-2">Season Goal Types</div>
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(s.goal_types)
                    .sort((a, b) => (b[1] || 0) - (a[1] || 0))
                    .map(([gt, cnt]) => (
                      <span
                        key={gt}
                        className="inline-flex items-center gap-1.5 rounded border border-white/10 bg-[#0B0F17] px-2 py-0.5 text-[11px]"
                      >
                        <span className="text-slate-300">{gt}</span>
                        <span className="font-mono font-bold text-amber-400 tabular-nums">{cnt}</span>
                      </span>
                    ))}
                </div>
              </div>
            )}
          </section>

          {/* Per-90 & Finishing Analytics */}
          <section className="border-t border-white/10 pt-4">
            <h3 className="font-display text-sm font-semibold text-slate-100">Per-90 & Efficiency Analytics</h3>
            <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {player.position === 'GK'
                ? [
                    ['Save %', per90.savePct ? `${per90.savePct}%` : '—'],
                    ['GA / 90', per90.gaPer90],
                    ['Clean Sheets', String(activeStats?.clean_sheets ?? 0)],
                    ['Saves', String(activeStats?.saves ?? 0)],
                  ].map(([lbl, val]) => (
                    <div key={lbl} className="rounded border border-white/10 bg-[#121824] p-3">
                      <div className="text-[11px] text-slate-400">{lbl}</div>
                      <div className="mt-1 font-mono text-sm font-bold text-slate-100 tabular-nums">{val}</div>
                    </div>
                  ))
                : [
                    ['Goals / 90', per90.g90],
                    ['Assists / 90', per90.a90],
                    ['xG / 90', per90.xg90],
                    [
                      'G - xG Delta',
                      `${per90.finishingDelta >= 0 ? '+' : ''}${per90.finishingDelta.toFixed(2)}`,
                    ],
                    ['G+A / 90', per90.ga90],
                    ['Shots / 90', per90.shots90],
                    ['Key Passes / 90', per90.kp90],
                    ['Mins / Goal', per90.minPerGoal ? `${per90.minPerGoal}'` : '—'],
                  ].map(([lbl, val]) => (
                    <div key={lbl} className="rounded border border-white/10 bg-[#121824] p-3">
                      <div className="text-[11px] text-slate-400">{lbl}</div>
                      <div
                        className={`mt-1 font-mono text-sm font-bold tabular-nums ${
                          lbl === 'G - xG Delta'
                            ? per90.finishingDelta > 0
                              ? 'text-emerald-400'
                              : per90.finishingDelta < 0
                              ? 'text-red-400'
                              : 'text-slate-100'
                            : 'text-slate-100'
                        }`}
                      >
                        {val}
                      </div>
                    </div>
                  ))}
            </div>
          </section>

          {/* Season Match Log */}
          <section className="border-t border-white/10 pt-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-slate-100">
                Season Match Log ({matchLog.length})
              </h3>
              {matchLog.length > 0 && (
                <span className="text-[11px] text-slate-400">Click any match to open 2D Pitch</span>
              )}
            </div>

            {!matchesDb ? (
              <p className="mt-2 text-xs text-slate-500">
                Load or simulate with a match database to inspect match-by-match appearances and ratings.
              </p>
            ) : matchLog.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">No rated appearances recorded for this player in {state.meta.year}.</p>
            ) : (
              <div className="mt-2 max-h-72 overflow-y-auto rounded-md border border-white/10 bg-[#121824]">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="sticky top-0 bg-[#121824] z-10">
                    <tr className="border-b border-white/10 text-slate-400">
                      <th className="px-3 py-2">Stage</th>
                      <th className="px-2 py-2">Opp</th>
                      <th className="px-2 py-2 text-center">Score</th>
                      <th className="px-2 py-2">Impact</th>
                      <th className="px-3 py-2 text-right">Rtg</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {matchLog.map((item, idx) => (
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
                        <td className="px-3 py-2 whitespace-nowrap text-slate-300">
                          {item.comp} · <span className="font-mono text-slate-400">{item.stage}</span>
                        </td>
                        <td className="px-2 py-2 text-slate-200 truncate max-w-[140px]">
                          <span className="font-mono text-[10px] text-slate-500 mr-1">
                            {item.isHome ? 'vs' : '@'}
                          </span>
                          {item.opponent}
                        </td>
                        <td className="px-2 py-2 text-center font-mono text-slate-300 tabular-nums">
                          {item.score}
                        </td>
                        <td className="px-2 py-2 font-mono text-[11px] tabular-nums whitespace-nowrap">
                          {item.goals > 0 && <span className="text-amber-400 mr-1.5">{item.goals}G</span>}
                          {item.assists > 0 && <span className="text-sky-400 mr-1.5">{item.assists}A</span>}
                          {item.subInMin !== undefined && (
                            <span className="text-emerald-300 mr-1.5">↑{item.subInMin}&apos;</span>
                          )}
                          {item.subOutMin !== undefined && (
                            <span className="text-red-300 mr-1.5">↓{item.subOutMin}&apos;</span>
                          )}
                          {item.yellow > 0 && <span className="text-amber-300 mr-1">Y</span>}
                          {item.red > 0 && <span className="text-red-400 mr-1">R</span>}
                          {item.isMotm && <span className="text-amber-400 font-bold">MOTM</span>}
                          {item.goals === 0 &&
                            item.assists === 0 &&
                            item.subInMin === undefined &&
                            item.subOutMin === undefined &&
                            item.yellow === 0 &&
                            item.red === 0 &&
                            !item.isMotm && <span className="text-slate-600">—</span>}
                        </td>
                        <td
                          className={`px-3 py-2 text-right font-mono font-bold tabular-nums ${
                            item.rating >= 8.0
                              ? 'text-emerald-400'
                              : item.rating >= 7.0
                              ? 'text-amber-300'
                              : 'text-slate-300'
                          }`}
                        >
                          {item.rating.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* SUB-PAGE 2: ATTRIBUTES & RADAR */}
      {tab === 'attributes' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-start">
            <div className="lg:col-span-5">
              <PlayerRadarChart player={player} />
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {ATTRIBUTE_GROUPS.map((grp) => {
                const grpAvg =
                  grp.keys.reduce((sum, { key }) => sum + (player.attributes?.[key] ?? 0), 0) /
                  grp.keys.length;
                return (
                  <div key={grp.title} className="rounded-lg border border-white/10 bg-[#121824] p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-200">{grp.title}</span>
                      <span className="font-mono text-[11px] text-amber-400 tabular-nums">
                        avg {grpAvg.toFixed(1)}
                      </span>
                    </div>
                    <div className="mt-2.5 space-y-2">
                      {grp.keys.map(({ key, label }) => {
                        const val = player.attributes?.[key] ?? 0;
                        const barColor =
                          val >= 85
                            ? 'bg-amber-400'
                            : val >= 75
                            ? 'bg-emerald-400'
                            : val >= 60
                            ? 'bg-sky-400'
                            : 'bg-slate-500';
                        return (
                          <div key={key} className="flex items-center gap-2 text-xs">
                            <span className="w-24 truncate text-slate-400">{label}</span>
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                              <div className={`h-full ${barColor}`} style={{ width: `${val}%` }} />
                            </div>
                            <span className="w-6 text-right font-mono font-semibold text-slate-200 tabular-nums">
                              {val}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* SUB-PAGE 3: CAREER & TRANSFERS */}
      {tab === 'career' && (
        <div className="space-y-5">
          {careerRanks.bdorCandidate && (
            <div className="rounded-lg border border-amber-400/30 bg-amber-400/10 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-amber-300">
                Season {state.meta.year} Ballon d&apos;Or Rank: #{careerRanks.bdorCandidate.rank}
              </span>
              <span className="font-mono text-slate-200 tabular-nums">
                {careerRanks.bdorCandidate.votes} pts ({careerRanks.bdorCandidate.vote_pct.toFixed(1)}% vote share)
              </span>
            </div>
          )}

          {/* Career Totals */}
          <section>
            <h3 className="font-display text-sm font-semibold text-slate-100">Career Totals</h3>
            <div className="mt-2.5 grid grid-cols-3 gap-2.5 sm:grid-cols-6">
              {[
                ['Seasons', combinedCareer.seasons],
                ['Apps', combinedCareer.apps],
                ['Starts', combinedCareer.starts || 0],
                ['Goals', combinedCareer.goals],
                ['Assists', combinedCareer.assists],
                ['MOTM', combinedCareer.motm],
              ].map(([label, val]) => (
                <div key={String(label)} className="rounded border border-white/10 bg-[#121824] p-2.5">
                  <div className="text-[11px] text-slate-400">{label}</div>
                  <div className="mt-1 font-mono text-sm font-bold text-slate-100 tabular-nums">{val}</div>
                </div>
              ))}
            </div>

            <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4 text-xs">
              {[
                ['Career xG', (combinedCareer.xg || 0).toFixed(2)],
                ['ChCup Apps / Titles', `${combinedCareer.champions_cup_apps || 0} / ${combinedCareer.champions_cup_wins || 0}`],
                ['Clean Sheets / Saves', `${combinedCareer.clean_sheets || 0} / ${combinedCareer.saves || 0}`],
                ["Ballon d'Or Wins", String(combinedCareer.ballon_dor_wins || 0)],
              ].map(([lbl, val]) => (
                <div key={lbl} className="rounded border border-white/10 bg-[#121824] p-2.5">
                  <div className="text-[11px] text-slate-400">{lbl}</div>
                  <div
                    className={`mt-0.5 font-mono text-xs font-bold tabular-nums ${
                      lbl === "Ballon d'Or Wins" && (combinedCareer.ballon_dor_wins || 0) > 0
                        ? 'text-amber-400'
                        : 'text-slate-100'
                    }`}
                  >
                    {val}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <BestSeasonsAndLogSection
            history={player.career_stats?.season_history}
            onInspectClub={(cName, lg) => onInspect({ kind: 'club', name: cName, league: lg })}
          />

          {/* All-Time Universe Standings */}
          <section className="border-t border-white/10 pt-4">
            <h3 className="font-display text-sm font-semibold text-slate-100">
              All-Time Universe Standing (of {careerRanks.totalPool} active + retired)
            </h3>
            <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {[
                ['Career Goals Rank', careerRanks.goalsRank],
                ['Career Assists Rank', careerRanks.assistsRank],
                ['Career Apps Rank', careerRanks.appsRank],
                ['Career MOTM Rank', careerRanks.motmRank],
              ].map(([lbl, rnk]) => (
                <div key={String(lbl)} className="rounded border border-white/10 bg-[#121824] p-3">
                  <div className="text-[11px] text-slate-400">{lbl}</div>
                  <div className="mt-1 font-mono text-sm font-bold text-amber-400 tabular-nums">
                    {rnk ? `#${rnk}` : '—'}
                  </div>
                </div>
              ))}
            </div>

            {careerRanks.recordsHeld.length > 0 && (
              <div className="mt-3 rounded-md border border-amber-400/25 bg-[#121824] p-3 text-xs">
                <div className="font-semibold text-amber-400 mb-1.5">All-Time Records Held</div>
                <div className="space-y-1">
                  {careerRanks.recordsHeld.map((r) => (
                    <div key={r.key} className="flex items-center justify-between font-mono tabular-nums">
                      <span className="font-sans text-slate-300">{r.key.replace(/_/g, ' ')}</span>
                      <span className="text-slate-100">
                        {r.value} ({r.year})
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Career Transfer History */}
          <section className="border-t border-white/10 pt-4">
            <h3 className="font-display text-sm font-semibold text-slate-100">
              Career Transfer History ({player.career_stats.transfers?.length || 0})
            </h3>
            {!player.career_stats.transfers || player.career_stats.transfers.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">One-club player — no recorded transfers yet.</p>
            ) : (
              <div className="mt-2 divide-y divide-white/5 rounded-md border border-white/10 bg-[#121824] px-3 text-xs">
                {player.career_stats.transfers.map((t, i) => (
                  <div key={i} className="py-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-semibold text-slate-100">
                        {t.season} ({t.window || 'Summer'}) ·{' '}
                        <button
                          type="button"
                          onClick={() => onInspect({ kind: 'club', name: t.from, league: t.from_lg })}
                          className="text-sky-400 hover:underline"
                        >
                          {t.from}
                        </button>{' '}
                        →{' '}
                        <button
                          type="button"
                          onClick={() => onInspect({ kind: 'club', name: t.to, league: t.to_lg })}
                          className="text-amber-400 hover:underline"
                        >
                          {t.to}
                        </button>
                      </div>
                      <span className="font-mono text-amber-400 tabular-nums">
                        {formatMarketValue(t.market_value_at_transfer)}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                      Age {t.age_at_transfer} · OVR {t.overall_at_transfer} · Prev season: {t.prev_goals}G{' '}
                      {t.prev_assists}A ({t.prev_rating?.toFixed?.(2) ?? '—'} rtg)
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Season Injury Log */}
          {player.season_stats.injury_log?.length > 0 && (
            <section className="border-t border-white/10 pt-4">
              <h3 className="font-display text-sm font-semibold text-slate-100">
                Season Injury Log ({player.season_stats.injury_log.length})
              </h3>
              <div className="mt-2 divide-y divide-white/5 rounded-md border border-white/10 bg-[#121824] px-3 text-xs">
                {player.season_stats.injury_log.map((inj, i) => (
                  <div key={i} className="flex items-center justify-between py-2">
                    <span className="text-slate-300">{inj.competition}</span>
                    <span className="font-mono text-red-400 tabular-nums">{inj.weeks} weeks</span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* SUB-PAGE 4: CLUB & LEAGUE RANK */}
      {tab === 'compare' && (
        <div className="space-y-5">
          {/* Position Standings Summary */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-white/10 bg-[#121824] p-3.5">
              <div className="text-[11px] text-slate-400">League {player.position} OVR Rank</div>
              <div className="mt-1 font-mono text-lg font-bold text-amber-400 tabular-nums">
                #{positionalCompare.lgOvrRank}{' '}
                <span className="text-xs font-normal text-slate-400">of {positionalCompare.lgTotal}</span>
              </div>
            </div>
            <div className="rounded-lg border border-white/10 bg-[#121824] p-3.5">
              <div className="text-[11px] text-slate-400">League {player.position} Goals Rank</div>
              <div className="mt-1 font-mono text-lg font-bold text-slate-100 tabular-nums">
                #{positionalCompare.lgGoalRank}{' '}
                <span className="text-xs font-normal text-slate-400">of {positionalCompare.lgTotal}</span>
              </div>
            </div>
            <div className="rounded-lg border border-white/10 bg-[#121824] p-3.5">
              <div className="text-[11px] text-slate-400">Universe {player.position} OVR Rank</div>
              <div className="mt-1 font-mono text-lg font-bold text-emerald-400 tabular-nums">
                #{positionalCompare.uniOvrRank}{' '}
                <span className="text-xs font-normal text-slate-400">of {positionalCompare.uniTotal}</span>
              </div>
            </div>
          </div>

          {/* Club Positional Depth */}
          <section>
            <h3 className="font-display text-sm font-semibold text-slate-100">
              {club} · {player.position} Depth ({positionalCompare.teammates.length})
            </h3>
            <div className="mt-2 overflow-x-auto rounded-md border border-white/10 bg-[#121824]">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-slate-400">
                    <th className="px-3 py-2">Player</th>
                    <th className="px-2 py-2 text-right">Age</th>
                    <th className="px-2 py-2 text-right">OVR</th>
                    <th className="px-2 py-2 text-right">POT</th>
                    <th className="px-2 py-2 text-right">Apps</th>
                    <th className="px-2 py-2 text-right">G</th>
                    <th className="px-2 py-2 text-right">A</th>
                    <th className="px-3 py-2 text-right">Avg</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {positionalCompare.teammates.map((tm) => {
                    const isSelf = tm.id === player.id || tm.name === player.name;
                    const avg = playerAvgRating(tm);
                    return (
                      <tr
                        key={tm.id}
                        onClick={() => {
                          if (!isSelf) onInspect({ kind: 'player', name: tm.name, club, league, id: tm.id });
                        }}
                        className={`${isSelf ? 'bg-amber-400/10' : 'cursor-pointer hover:bg-white/[0.04]'}`}
                      >
                        <td className="px-3 py-2">
                          <span className={isSelf ? 'font-bold text-amber-400' : 'font-medium text-slate-100'}>
                            {tm.name}
                          </span>
                          <span className="ml-2 text-[10px] text-slate-500">{tm.squad_role}</span>
                        </td>
                        <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-300">{tm.age}</td>
                        <td className="px-2 py-2 text-right font-mono font-bold tabular-nums text-amber-400">
                          {tm.overall}
                        </td>
                        <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-400">{tm.potential}</td>
                        <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-300">
                          {tm.season_stats?.apps || 0}
                        </td>
                        <td className="px-2 py-2 text-right font-mono tabular-nums">{tm.season_stats?.goals || 0}</td>
                        <td className="px-2 py-2 text-right font-mono tabular-nums">
                          {tm.season_stats?.assists || 0}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-emerald-400">
                          {avg > 0 ? avg.toFixed(2) : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Top Universe Peers at Same Position */}
          <section>
            <h3 className="font-display text-sm font-semibold text-slate-100">
              Top {player.position}s Across the Universe
            </h3>
            <div className="mt-2 overflow-x-auto rounded-md border border-white/10 bg-[#121824]">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-slate-400">
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">Player</th>
                    <th className="px-2 py-2">Club</th>
                    <th className="px-2 py-2 text-right">OVR</th>
                    <th className="px-2 py-2 text-right">G</th>
                    <th className="px-2 py-2 text-right">A</th>
                    <th className="px-3 py-2 text-right">Avg</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {positionalCompare.topUniversePeers.map((entry, idx) => {
                    const isSelf = entry.player.id === player.id || entry.player.name === player.name;
                    const avg = playerAvgRating(entry.player);
                    return (
                      <tr
                        key={entry.player.id}
                        onClick={() => {
                          if (!isSelf) {
                            onInspect({
                              kind: 'player',
                              name: entry.player.name,
                              club: entry.clubName,
                              league: entry.lgCode,
                              id: entry.player.id,
                            });
                          }
                        }}
                        className={`${isSelf ? 'bg-amber-400/10' : 'cursor-pointer hover:bg-white/[0.04]'}`}
                      >
                        <td className="px-3 py-2 font-mono text-slate-400 tabular-nums">{idx + 1}</td>
                        <td className="px-3 py-2">
                          <span className={isSelf ? 'font-bold text-amber-400' : 'font-medium text-slate-100'}>
                            {entry.player.name}
                          </span>
                        </td>
                        <td className="px-2 py-2 text-slate-400 truncate max-w-[140px]">
                          {entry.clubName} ({entry.lgCode})
                        </td>
                        <td className="px-2 py-2 text-right font-mono font-bold tabular-nums text-amber-400">
                          {entry.player.overall}
                        </td>
                        <td className="px-2 py-2 text-right font-mono tabular-nums">
                          {entry.player.season_stats?.goals || 0}
                        </td>
                        <td className="px-2 py-2 text-right font-mono tabular-nums">
                          {entry.player.season_stats?.assists || 0}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-emerald-400">
                          {avg > 0 ? avg.toFixed(2) : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

export function RetiredPlayerDetailBody({
  player,
  state,
  onInspect,
  onCompareH2H,
}: RetiredPlayerDetailProps) {
  const [tab, setTab] = useState<RetiredPlayerTab>('summary');
  const c = player.career_stats;
  const posRanks = useMemo(
    () => getPlayerPositionalRanks(state, player.name, player.position, true),
    [state, player.name, player.position]
  );

  const rates = useMemo(() => {
    const apps = c.apps || 0;
    const seasons = c.seasons || 0;
    return {
      goalsPerApp: apps > 0 ? (c.goals / apps).toFixed(2) : '0.00',
      gaPerApp: apps > 0 ? ((c.goals + c.assists) / apps).toFixed(2) : '0.00',
      appsPerSeason: seasons > 0 ? (apps / seasons).toFixed(1) : '0.0',
      minPerGoal: c.goals > 0 ? Math.round(c.minutes / c.goals) : null,
    };
  }, [c]);

  const legacyData = useMemo(() => {
    const pool: Array<{ name: string; goals: number; assists: number; apps: number; motm: number; bdor: number }> = [];
    for (const lgObj of Object.values(state.players || {})) {
      for (const cl of Object.values(lgObj.clubs || {})) {
        for (const p of cl.players || []) {
          const cc = careerWithSeason(p);
          pool.push({
            name: p.name,
            goals: cc.goals || 0,
            assists: cc.assists || 0,
            apps: cc.apps || 0,
            motm: cc.motm || 0,
            bdor: cc.ballon_dor_wins || 0,
          });
        }
      }
    }
    for (const rp of state.retired_players || []) {
      pool.push({
        name: rp.name,
        goals: rp.career_stats?.goals || 0,
        assists: rp.career_stats?.assists || 0,
        apps: rp.career_stats?.apps || 0,
        motm: rp.career_stats?.motm || 0,
        bdor: rp.career_stats?.ballon_dor_wins || 0,
      });
    }

    const rankOf = (key: 'goals' | 'assists' | 'apps' | 'motm' | 'bdor') => {
      const sorted = [...pool].sort((a, b) => b[key] - a[key]);
      const idx = sorted.findIndex((x) => x.name === player.name);
      return idx >= 0 ? idx + 1 : null;
    };

    const recordsHeld = Object.entries(state.records || {})
      .filter(([, rec]) => rec.player === player.name)
      .map(([key, rec]) => ({ key, ...rec }));

    return {
      totalPool: pool.length,
      goalsRank: rankOf('goals'),
      assistsRank: rankOf('assists'),
      appsRank: rankOf('apps'),
      motmRank: rankOf('motm'),
      bdorRank: rankOf('bdor'),
      recordsHeld,
    };
  }, [state, player.name]);

  const peakOvr = Math.max(
    player.peak_overall ?? 0,
    player.overall_at_retirement,
    ...(c.season_history || []).map((sh) => sh.overall)
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-100">{player.name}</h2>
          <div className="mt-1 text-xs text-slate-400">
            Retired {player.retired_year} at age {player.age_at_retirement} · Last club:{' '}
            <button
              type="button"
              onClick={() =>
                onInspect({
                  kind: 'club',
                  name: player.club_at_retirement,
                  league: player.league_at_retirement,
                })
              }
              className="text-amber-400 hover:underline font-medium"
            >
              {player.club_at_retirement}
            </button>{' '}
            ({player.league_at_retirement}) · {player.position} · {player.nationality}
          </div>
          {player.peak_club && (
            <div className="mt-1 text-[11px] text-slate-400">
              Peak Era: <span className="text-slate-200 font-medium">{player.peak_club}</span>
              {player.peak_overall_year ? ` (${player.peak_overall_year})` : ''}
            </div>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] font-mono tabular-nums text-slate-300">
            {posRanks.oatRank && (
              <span className="rounded border border-white/10 bg-[#121824] px-2 py-0.5">
                <span className="text-emerald-400 font-bold">#{posRanks.oatRank}</span> {player.position} OAT
              </span>
            )}
            {onCompareH2H && (
              <button
                type="button"
                onClick={() => onCompareH2H('player', player.name)}
                className="inline-flex items-center gap-1 rounded border border-amber-400/35 bg-amber-400/10 px-2.5 py-0.5 font-sans text-[11px] font-semibold text-amber-300 hover:bg-amber-400/20"
              >
                <ArrowLeftRight className="h-3 w-3" />
                <span>Compare H2H</span>
              </button>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <div className="rounded-md border border-emerald-400/30 bg-[#121824] px-3.5 py-2 text-center">
            <div className="text-[11px] text-slate-400">Peak OVR</div>
            <div className="font-mono text-2xl font-bold text-emerald-400 tabular-nums">
              {peakOvr}
            </div>
            {player.peak_overall_year && (
              <div className="text-[10px] font-mono text-slate-400 tabular-nums">
                {player.peak_overall_year}
              </div>
            )}
          </div>
          <div className="rounded-md border border-white/10 bg-[#121824] px-3.5 py-2 text-center">
            <div className="text-[11px] text-slate-400">Retired OVR</div>
            <div className="font-mono text-2xl font-bold text-slate-300 tabular-nums">
              {player.overall_at_retirement}
            </div>
          </div>
        </div>
      </div>

      {/* Sub-page Tabs */}
      <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#121824] p-1 w-fit">
        {(
          [
            ['summary', 'Career Summary'],
            ['legacy', 'Transfers & Legacy'],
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

      {/* SUB-PAGE 1: CAREER SUMMARY */}
      {tab === 'summary' && (
        <div className="space-y-5">
          <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
            {[
              ['Seasons', c.seasons],
              ['Apps', c.apps],
              ['Starts', c.starts || 0],
              ['Goals', c.goals],
              ['Assists', c.assists],
              ['MOTM', c.motm],
            ].map(([label, val]) => (
              <div key={String(label)} className="rounded border border-white/10 bg-[#121824] p-2.5">
                <div className="text-[11px] text-slate-400">{label}</div>
                <div className="mt-1 font-mono text-sm font-bold text-slate-100 tabular-nums">{val}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            {[
              ['Career xG', (c.xg || 0).toFixed(2)],
              ['Clean Sheets', String(c.clean_sheets || 0)],
              ['Saves', String(c.saves || 0)],
              ['ChCup Apps / Wins', `${c.champions_cup_apps || 0} / ${c.champions_cup_wins || 0}`],
              ["Ballon d'Or Wins", String(c.ballon_dor_wins || 0)],
            ].map(([lbl, val]) => (
              <div key={lbl} className="rounded border border-white/10 bg-[#121824] p-2.5">
                <div className="text-[11px] text-slate-400">{lbl}</div>
                <div
                  className={`mt-1 font-mono text-xs font-bold tabular-nums ${
                    lbl === "Ballon d'Or Wins" && (c.ballon_dor_wins || 0) > 0
                      ? 'text-amber-400'
                      : 'text-slate-100'
                  }`}
                >
                  {val}
                </div>
              </div>
            ))}
          </div>

          <section className="border-t border-white/10 pt-4">
            <h3 className="font-display text-sm font-semibold text-slate-100">Career Longevity & Efficiency</h3>
            <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {[
                ['Goals / App', rates.goalsPerApp],
                ['(G + A) / App', rates.gaPerApp],
                ['Apps / Season', rates.appsPerSeason],
                ['Mins / Goal', rates.minPerGoal ? `${rates.minPerGoal}'` : '—'],
              ].map(([lbl, val]) => (
                <div key={lbl} className="rounded border border-white/10 bg-[#121824] p-3">
                  <div className="text-[11px] text-slate-400">{lbl}</div>
                  <div className="mt-1 font-mono text-sm font-bold text-slate-100 tabular-nums">{val}</div>
                </div>
              ))}
            </div>
            <div className="mt-2 text-xs text-slate-400 font-mono tabular-nums">
              Total Minutes Played: {c.minutes.toLocaleString()}
            </div>
          </section>

          <BestSeasonsAndLogSection
            history={c.season_history}
            onInspectClub={(cName, lg) => onInspect({ kind: 'club', name: cName, league: lg })}
          />
        </div>
      )}

      {/* SUB-PAGE 2: TRANSFERS & LEGACY */}
      {tab === 'legacy' && (
        <div className="space-y-5">
          <section>
            <h3 className="font-display text-sm font-semibold text-slate-100">
              All-Time Universe Ranks (of {legacyData.totalPool} active + retired)
            </h3>
            <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
              {[
                ['Goals', legacyData.goalsRank],
                ['Assists', legacyData.assistsRank],
                ['Apps', legacyData.appsRank],
                ['MOTM', legacyData.motmRank],
                ["Ballon d'Or", (c.ballon_dor_wins || 0) > 0 ? legacyData.bdorRank : null],
              ].map(([lbl, rnk]) => (
                <div key={String(lbl)} className="rounded border border-white/10 bg-[#121824] p-3">
                  <div className="text-[11px] text-slate-400">{lbl}</div>
                  <div className="mt-1 font-mono text-sm font-bold text-amber-400 tabular-nums">
                    {rnk ? `#${rnk}${posSuffix(Number(rnk))}` : '—'}
                  </div>
                </div>
              ))}
            </div>

            {legacyData.recordsHeld.length > 0 && (
              <div className="mt-3 rounded-md border border-amber-400/25 bg-[#121824] p-3 text-xs">
                <div className="font-semibold text-amber-400 mb-1.5">All-Time Records Held</div>
                <div className="space-y-1">
                  {legacyData.recordsHeld.map((r) => (
                    <div key={r.key} className="flex items-center justify-between font-mono tabular-nums">
                      <span className="font-sans text-slate-300">{r.key.replace(/_/g, ' ')}</span>
                      <span className="text-slate-100">
                        {r.value} ({r.year})
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          <section className="border-t border-white/10 pt-4">
            <h3 className="font-display text-sm font-semibold text-slate-100">
              Transfer Ledger ({c.transfers?.length || 0})
            </h3>
            {!c.transfers || c.transfers.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">One-club career — no recorded transfers.</p>
            ) : (
              <div className="mt-2 divide-y divide-white/5 rounded-md border border-white/10 bg-[#121824] px-3 text-xs">
                {c.transfers.map((t, i) => (
                  <div key={i} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <div className="text-slate-200">
                      <span className="font-mono text-slate-400">{t.season}</span> ({t.window || 'Summer'}):{' '}
                      <button
                        type="button"
                        onClick={() => onInspect({ kind: 'club', name: t.from, league: t.from_lg })}
                        className="text-sky-400 hover:underline font-medium"
                      >
                        {t.from}
                      </button>{' '}
                      →{' '}
                      <button
                        type="button"
                        onClick={() => onInspect({ kind: 'club', name: t.to, league: t.to_lg })}
                        className="text-amber-400 hover:underline font-medium"
                      >
                        {t.to}
                      </button>
                    </div>
                    <span className="font-mono text-slate-400 tabular-nums">
                      {t.overall_at_transfer} OVR · {formatMarketValue(t.market_value_at_transfer)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
