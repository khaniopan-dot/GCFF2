import { useMemo, useState } from 'react';
import { Activity, AlertTriangle, ArrowLeftRight, Award, Calendar, CheckCircle2, DollarSign, Flag, Globe, Lock, Shield, Sparkles, Tag, TrendingDown, TrendingUp, Trophy, Zap } from 'lucide-react';
import { ADJACENT_ROLE_MAP, ATTRIBUTE_GROUPS, NATURAL_WING_PAIR, getLeagueTier, isNaturalWingEquivalent, isRedundantClubTrainedRole, normalizeNationality } from '../../engine/constants';
import {
  careerWithSeason,
  competitionAvgRating,
  formatMarketValue,
  playerAvgRating,
  posSuffix,
} from '../../engine/generator';
import {
  getConditionStatus,
  getInjuryRiskProfile,
  getPlayerCondition,
  getPlayerSharpness,
  getSharpnessStatus,
} from '../../utils/fitnessHelpers';
import {
  formatMultiplierPct,
  getPlayerValuationSignal,
  getTagDisplayMeta,
} from '../../utils/valuationHelpers';
import {
  getNationCode,
  scanSeasonInternationalMatches,
} from '../../utils/nationHelpers';
import { NationFlag } from '../common/NationFlag';
import { StudioIcon } from '../common/StudioIcon';
import { getPlayerPositionalRanks } from '../../utils/worldAnalytics';
import {
  computePlayerOvrForecast,
  computePlayerStrengths,
  computePlayerTacticalFit,
  type PlayerOvrForecast,
} from '../../utils/playerForecast';
import { computePlayerMoraleProfile } from '../../utils/moraleHelpers';
import { buildAdvancedManagerBlueprint } from '../../engine/managerAI';
import { isTraitCompatibleWithPlayer } from '../../engine/traitsAndTraining';
import { formatWeekTag, getLeagueMwWeekMap, resolveMatchCalendarWeek } from '../../utils/matchWeekHelpers';
import { enhanceIconicGoalFolklore, formatFolkloreText } from '../../utils/aiFolklore';
import { unpackShotTypeEntry } from '../../utils/shotTypeHelpers';
import type {
  CareerInternationalStats,
  ChampionsKnockoutMatch,
  Club,
  GoalType,
  IconicGoalRecord,
  InspectorTarget,
  ManagerPlayerAction,
  MatchesDatabase,
  MatchResult,
  Player,
  PlayerSeasonSnapshot,
  RetiredPlayer,
  RetirementReason,
  SeasonInternationalStats,
  ShotTypeEntry,
  StateFile,
  YearbookDigest,
} from '../../types/gcff';

function ShotAndGoalTypeCards({
  title,
  goalTypes,
  shotTypes,
}: {
  title: string;
  goalTypes?: Record<string, number>;
  shotTypes?: Partial<Record<GoalType, ShotTypeEntry>>;
}) {
  const keys = Array.from(
    new Set([...Object.keys(goalTypes || {}), ...Object.keys(shotTypes || {})])
  );
  if (keys.length === 0) return null;

  const items = keys
    .map((gt) => {
      const goals = goalTypes?.[gt] || 0;
      const unpacked = unpackShotTypeEntry(shotTypes?.[gt as GoalType]);
      const shots = unpacked.shots > 0 ? Math.max(goals, unpacked.shots) : 0;
      const wasted = shots > 0 ? Math.max(0, shots - goals) : 0;
      const convPct = shots > 0 ? Math.round((goals / shots) * 1000) / 10 : null;
      return { gt, goals, shots, wasted, convPct };
    })
    .filter((it) => it.goals > 0 || it.shots > 0)
    .sort((a, b) => b.shots - a.shots || b.goals - a.goals);

  if (items.length === 0) return null;

  return (
    <div className="mt-3 rounded border border-white/10 bg-[#121824] p-3">
      <div className="text-[11px] font-semibold text-slate-300 mb-2">{title}</div>
      <div className="flex flex-wrap gap-1.5">
        {items.map((it) => (
          <span
            key={it.gt}
            className="inline-flex items-center gap-1.5 rounded border border-white/10 bg-[#0B0F17] px-2 py-0.5 text-[11px]"
            title={
              it.shots > 0
                ? `${it.gt}: ${it.goals}G from ${it.shots} shots (${it.wasted} wasted · ${it.convPct?.toFixed(1)}% conv)`
                : `${it.gt}: ${it.goals}G`
            }
          >
            <span className="text-slate-300">{it.gt}</span>
            {it.shots > 0 ? (
              <span className="font-mono font-bold tabular-nums">
                <span className="text-amber-400">{it.goals}</span>
                <span className="text-slate-500">/</span>
                <span className="text-sky-300">{it.shots}</span>
                <span className="text-slate-500 font-normal ml-1">
                  ({it.convPct?.toFixed(0)}%)
                </span>
              </span>
            ) : (
              <span className="font-mono font-bold text-amber-400 tabular-nums">
                {it.goals}
              </span>
            )}
          </span>
        ))}
      </div>
    </div>
  );
}

function formatRetirementReasonBadge(reason?: RetirementReason): { label: string; cls: string } {
  switch (reason) {
    case 'CAREER_ENDING_INJURY':
      return {
        label: 'Career-Ending Injury',
        cls: 'border-red-500/40 bg-red-500/15 text-red-300',
      };
    case 'EARLY_PHYSICAL_DECLINE':
      return {
        label: 'Early Physical Decline',
        cls: 'border-orange-500/40 bg-orange-500/15 text-orange-300',
      };
    case 'LACK_OF_PLAYING_TIME':
      return {
        label: 'Lack of Playing Time',
        cls: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
      };
    case 'LOSS_OF_MOTIVATION':
      return {
        label: 'Loss of Motivation',
        cls: 'border-violet-500/40 bg-violet-500/15 text-violet-300',
      };
    case 'VETERAN_LONGEVITY':
      return {
        label: 'Veteran Longevity',
        cls: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
      };
    case 'NATURAL_AGE':
    default:
      return {
        label: 'Natural Retirement',
        cls: 'border-white/15 bg-white/5 text-slate-300',
      };
  }
}

interface ActivePlayerDetailProps {
  player: Player;
  club: string;
  league: string;
  state: StateFile;
  matchesDb?: MatchesDatabase | null;
  digest?: YearbookDigest | null;
  onInspect: (t: InspectorTarget) => void;
  onCompareH2H?: (kind: 'club' | 'player' | 'nation', name: string) => void;
  onUpdateState?: (newState: StateFile) => void;
}

interface RetiredPlayerDetailProps {
  player: RetiredPlayer;
  state: StateFile;
  onInspect: (t: InspectorTarget) => void;
  onCompareH2H?: (kind: 'club' | 'player' | 'nation', name: string) => void;
  onUpdateState?: (newState: StateFile) => void;
}

type ActivePlayerTab = 'overview' | 'attributes' | 'career' | 'compare' | 'international';
type RetiredPlayerTab = 'summary' | 'international' | 'legacy';
type CompSplit = 'total' | 'league' | 'cup' | 'domestic_cup' | 'champions' | 'second_champions';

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
    shotTypes: km.shotTypes,
    ev: km.ev ?? [],
    motm: km.motm ?? null,
    ratings: km.ratings ?? {},
    pens: km.pens ?? undefined,
    winner: km.winner,
    week: km.week,
    et: km.et,
    iconicGoals: km.iconicGoals,
    ...(km.isDerby ? { isDerby: true, rivalryLabel: km.rivalryLabel, rivalryIntensity: km.rivalryIntensity } : {}),
  };
}

function avgAttr(attrs: Record<string, number> | undefined, keys: string[]): number {
  if (!attrs || keys.length === 0) return 0;
  let sum = 0;
  for (const k of keys) sum += attrs[k] ?? 50;
  return sum / keys.length;
}

type RoleBucket = 'GK' | 'CB' | 'FB' | 'CDM' | 'MID' | 'FWD';
function getRoleBucket(pos: string | undefined): RoleBucket {
  if (pos === 'GK') return 'GK';
  if (pos === 'CB') return 'CB';
  if (pos === 'LB' || pos === 'RB' || pos === 'LWB' || pos === 'RWB') return 'FB';
  if (pos === 'CDM') return 'CDM';
  if (pos === 'CM' || pos === 'CAM' || pos === 'LM' || pos === 'RM') return 'MID';
  return 'FWD';
}

function PlayerRadarChart({ player }: { player: Player }) {
  const isGk = player.position === 'GK';
  const attrs = player.attributes;

  const axes = useMemo(() => {
    if (isGk) {
      return [
        { label: 'Shot Stop', value: avgAttr(attrs, ['Goalkeeping', 'Reflexes']) },
        { label: 'Command', value: avgAttr(attrs, ['Jumping_Reach', 'Heading', 'Punching_Tendency']) },
        { label: 'Sweeping', value: avgAttr(attrs, ['Rushing_Out_Tendency', 'Pace', 'Acceleration']) },
        { label: 'Distrib.', value: avgAttr(attrs, ['Passing', 'Vision', 'Tempo']) },
        { label: 'Pos/Work', value: avgAttr(attrs, ['Positioning', 'Composure', 'Workrate']) },
        { label: 'Aggress.', value: avgAttr(attrs, ['Aggression', 'Stamina']) },
      ];
    }
    return [
      { label: 'Pace/Work', value: avgAttr(attrs, ['Pace', 'Acceleration', 'Stamina', 'Workrate']) },
      { label: 'Attack/OTB', value: avgAttr(attrs, ['Finishing', 'Longshots', 'Heading', 'Off_the_Ball']) },
      { label: 'Passing', value: avgAttr(attrs, ['Passing', 'Vision', 'Crossing', 'Tempo']) },
      { label: 'Dribbling', value: avgAttr(attrs, ['Dribbling', 'Technique', 'Flair']) },
      { label: 'Defending', value: avgAttr(attrs, ['Tackling', 'Positioning', 'Aggression', 'Jumping_Reach']) },
      { label: 'Mental/Pos', value: avgAttr(attrs, ['Composure', 'Positioning', 'Workrate', 'Off_the_Ball']) },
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

function trajectoryTone(status: PlayerOvrForecast['status']) {
  if (status === 'Rising') {
    return {
      text: 'text-emerald-400',
      border: 'border-emerald-400/30',
      stroke: '#34D399',
      band: 'rgba(52, 211, 153, 0.14)',
    };
  }
  if (status === 'Near Ceiling') {
    return {
      text: 'text-sky-400',
      border: 'border-sky-400/30',
      stroke: '#38BDF8',
      band: 'rgba(56, 189, 248, 0.14)',
    };
  }
  if (status === 'Prime Plateau') {
    return {
      text: 'text-amber-400',
      border: 'border-amber-400/30',
      stroke: '#FBBF24',
      band: 'rgba(251, 191, 36, 0.14)',
    };
  }
  if (status === 'Declining') {
    return {
      text: 'text-orange-400',
      border: 'border-orange-400/30',
      stroke: '#FB923C',
      band: 'rgba(251, 146, 60, 0.14)',
    };
  }
  return {
    text: 'text-red-400',
    border: 'border-red-400/30',
    stroke: '#F87171',
    band: 'rgba(248, 113, 113, 0.14)',
  };
}

function OvrTrajectoryCard({
  player,
  currentYear,
  forecast,
}: {
  player: Player;
  currentYear: number;
  forecast: PlayerOvrForecast;
}) {
  const tone = trajectoryTone(forecast.status);

  const histPoints = useMemo(() => {
    const byYear = new Map<number, number>();
    for (const sh of player.career_stats?.season_history || []) {
      if (sh.year < currentYear && sh.overall > 0) byYear.set(sh.year, sh.overall);
    }
    return Array.from(byYear.entries())
      .sort((a, b) => a[0] - b[0])
      .slice(-6)
      .map(([year, ovr]) => ({ year, ovr }));
  }, [player.career_stats?.season_history, currentYear]);

  const allSeries = useMemo(() => {
    const past = histPoints.map((h) => ({ year: h.year, val: h.ovr }));
    const now = { year: currentYear, val: player.overall };
    const fut = forecast.points.map((pt) => ({
      year: pt.year,
      val: pt.expected,
      min: pt.min,
      max: pt.max,
    }));
    const allVals = [
      ...past.map((p) => p.val),
      now.val,
      forecast.potential,
      ...fut.map((p) => p.min),
      ...fut.map((p) => p.max),
    ];
    const minY = Math.max(50, Math.min(...allVals) - 4);
    const maxY = Math.min(99, Math.max(...allVals) + 3);
    const totalCols = Math.max(1, past.length + 1 + fut.length - 1);
    const xAt = (idx: number) => 28 + (idx / totalCols) * 392;
    const yAt = (v: number) => 16 + ((maxY - v) / Math.max(1, maxY - minY)) * 84;

    const pastCoords = [...past, now].map((p, i) => ({ ...p, x: xAt(i), y: yAt(p.val) }));
    const futStartIdx = past.length;
    const futCoords = [
      { year: currentYear, val: player.overall, min: player.overall, max: player.overall },
      ...fut,
    ].map((p, i) => ({
      ...p,
      x: xAt(futStartIdx + i),
      y: yAt(p.val),
      yMin: yAt(p.min),
      yMax: yAt(p.max),
    }));
    const bandPath = [
      ...futCoords.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.yMax.toFixed(1)}`),
      ...futCoords
        .slice()
        .reverse()
        .map((p) => `L ${p.x.toFixed(1)} ${p.yMin.toFixed(1)}`),
      'Z',
    ].join(' ');

    return {
      minY,
      maxY,
      potY: yAt(forecast.potential),
      pastCoords,
      futCoords,
      bandPath,
    };
  }, [histPoints, currentYear, player.overall, forecast]);

  return (
    <section className="border-t border-white/10 pt-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-sm font-semibold text-slate-100">
            OVR Trajectory &amp; 5-Year Development Forecast
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">{forecast.summary}</p>
        </div>
        <div className="text-right font-mono tabular-nums">
          <div className={`text-xs font-bold ${tone.text}`}>
            {forecast.status} · {forecast.shortLabel}
          </div>
          <div className="text-[11px] text-slate-400">
            Peak proj: {forecast.peakExpectedOvr} OVR (age {forecast.peakExpectedAge})
          </div>
        </div>
      </div>

      <div className="rounded-md border border-white/10 bg-[#121824] p-3">
        <svg viewBox="0 0 440 120" className="w-full h-32 select-none">
          <line x1="28" y1="16" x2="420" y2="16" stroke="rgba(255,255,255,0.06)" />
          <line x1="28" y1="100" x2="420" y2="100" stroke="rgba(255,255,255,0.08)" />
          <line
            x1="28"
            y1={allSeries.potY}
            x2="420"
            y2={allSeries.potY}
            stroke="rgba(148,163,184,0.35)"
            strokeDasharray="3 3"
          />
          <text x="24" y={allSeries.potY + 3} textAnchor="end" fill="#94A3B8" fontSize="8.5" fontFamily="monospace">
            {forecast.potential}
          </text>
          <text x="24" y="102" textAnchor="end" fill="#64748B" fontSize="8" fontFamily="monospace">
            {allSeries.minY}
          </text>

          <path d={allSeries.bandPath} fill={tone.band} />

          {allSeries.pastCoords.length >= 2 && (
            <polyline
              fill="none"
              stroke="#FBBF24"
              strokeWidth="2"
              strokeLinejoin="round"
              points={allSeries.pastCoords.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
            />
          )}

          <polyline
            fill="none"
            stroke={tone.stroke}
            strokeWidth="2"
            strokeDasharray="5 3"
            strokeLinejoin="round"
            points={allSeries.futCoords.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
          />

          {allSeries.pastCoords.map((p, idx) => {
            const isNow = idx === allSeries.pastCoords.length - 1;
            return (
              <g key={`past-${p.year}`}>
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={isNow ? '4' : '2.8'}
                  fill="#FBBF24"
                  stroke="#0B0F17"
                  strokeWidth="1"
                />
                <text x={p.x} y="114" textAnchor="middle" fill={isNow ? '#FBBF24' : '#64748B'} fontSize="8" fontFamily="monospace">
                  {String(p.year).slice(-2)}
                </text>
                <title>{`${p.year}: ${p.val} OVR`}</title>
              </g>
            );
          })}

          {allSeries.futCoords.slice(1).map((p) => (
            <g key={`fut-${p.year}`}>
              <circle cx={p.x} cy={p.y} r="3" fill={tone.stroke} stroke="#0B0F17" strokeWidth="1" />
              <text x={p.x} y="114" textAnchor="middle" fill="#94A3B8" fontSize="8" fontFamily="monospace">
                {String(p.year).slice(-2)}
              </text>
              <title>{`${p.year} projected: ${p.val} OVR (range ${p.min}-${p.max})`}</title>
            </g>
          ))}
        </svg>

        <div className="mt-2 grid grid-cols-5 gap-1.5 text-center text-[11px] font-mono tabular-nums">
          {forecast.points.map((pt) => {
            const diff = pt.expected - forecast.currentOvr;
            return (
              <div key={pt.year} className="rounded border border-white/5 bg-[#0B0F17]/75 px-1.5 py-1.5">
                <div className="text-[10px] text-slate-400">
                  {pt.year} · {pt.age}y
                </div>
                <div className="mt-0.5 text-xs font-bold text-slate-100">
                  {pt.expected}{' '}
                  <span
                    className={`text-[10px] ${
                      diff > 0 ? 'text-emerald-400' : diff < 0 ? 'text-red-400' : 'text-slate-400'
                    }`}
                  >
                    ({diff >= 0 ? `+${diff}` : diff})
                  </span>
                </div>
                <div className="text-[10px] text-slate-500">
                  {pt.min}–{pt.max}
                  {pt.retireChancePct >= 1
                    ? ` · ${Math.round(pt.retireChancePct)}% ret`
                    : pt.retireChancePct > 0
                    ? ` · ${pt.retireChancePct.toFixed(1)}% ret`
                    : ''}
                </div>
              </div>
            );
          })}
        </div>

        {(forecast.potentialBlockedByAcademy || (forecast.matchedCoachNames && forecast.matchedCoachNames.length > 0)) && (
          <div className="mt-2.5 border-t border-white/10 pt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
            {forecast.potentialBlockedByAcademy && forecast.clubPotentialCeiling !== undefined ? (
              <span className="text-amber-300">
                Academy cap: growth capped near <span className="font-mono tabular-nums font-semibold">{forecast.clubPotentialCeiling} OVR</span> at current club unless academy upgrades or player transfers (true pot {forecast.potential}).
              </span>
            ) : (
              <span className="text-emerald-300/90">
                Academy headroom unlocked (<span className="font-mono tabular-nums">{forecast.clubPotentialCeiling ?? forecast.potential}</span> club cap).
              </span>
            )}
            {forecast.matchedCoachNames && forecast.matchedCoachNames.length > 0 && (
              <span className="text-slate-400">
                Matched Coaches: <span className="text-slate-200">{forecast.matchedCoachNames.slice(0, 3).join(', ')}</span>
              </span>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

function RetiredOvrArcCard({ history }: { history: PlayerSeasonSnapshot[] | undefined }) {
  const ordered = useMemo(() => {
    const byYear = new Map<number, PlayerSeasonSnapshot>();
    for (const sh of history || []) byYear.set(sh.year, sh);
    return Array.from(byYear.values()).sort((a, b) => a.year - b.year);
  }, [history]);

  if (ordered.length < 2) return null;

  const minOvr = Math.max(50, Math.min(...ordered.map((o) => o.overall)) - 3);
  const maxOvr = Math.min(99, Math.max(...ordered.map((o) => o.overall)) + 2);
  const pts = ordered.map((o, i) => ({
    ...o,
    x: 24 + (i / Math.max(1, ordered.length - 1)) * 392,
    y: 14 + ((maxOvr - o.overall) / Math.max(1, maxOvr - minOvr)) * 78,
  }));

  return (
    <section className="border-t border-white/10 pt-4 space-y-2.5">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-sm font-semibold text-slate-100">Career OVR Progression Arc</h3>
        <span className="font-mono text-[11px] text-slate-400 tabular-nums">
          {ordered[0].year}–{ordered[ordered.length - 1].year}
        </span>
      </div>
      <div className="rounded-md border border-white/10 bg-[#121824] p-3">
        <svg viewBox="0 0 436 106" className="w-full h-24 select-none">
          <line x1="24" y1="14" x2="416" y2="14" stroke="rgba(255,255,255,0.06)" />
          <line x1="24" y1="92" x2="416" y2="92" stroke="rgba(255,255,255,0.08)" />
          <text x="20" y="18" textAnchor="end" fill="#94A3B8" fontSize="8" fontFamily="monospace">
            {maxOvr}
          </text>
          <text x="20" y="95" textAnchor="end" fill="#64748B" fontSize="8" fontFamily="monospace">
            {minOvr}
          </text>
          <polyline
            fill="none"
            stroke="#34D399"
            strokeWidth="2"
            strokeLinejoin="round"
            points={pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
          />
          {pts.map((p) => (
            <g key={p.year}>
              <circle cx={p.x} cy={p.y} r="3" fill="#FBBF24" stroke="#0B0F17" strokeWidth="1" />
              <title>{`${p.year} (${p.age}yo, ${p.club}): ${p.overall} OVR`}</title>
            </g>
          ))}
        </svg>
      </div>
    </section>
  );
}

function BestSeasonsAndLogSection({
  history,
  position,
  state,
  clubDivisionHistory,
  onInspectClub,
}: {
  history: PlayerSeasonSnapshot[] | undefined;
  position?: string;
  state?: StateFile;
  clubDivisionHistory?: Club['division_history'];
  onInspectClub: (club: string, league: string) => void;
}) {
  const role = getRoleBucket(position);
  const isDefensiveRole = role === 'GK' || role === 'CB' || role === 'FB' || role === 'CDM';
  const [showAllSeasons, setShowAllSeasons] = useState(false);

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
    const topAssists = deduped.slice().sort((a, b) => b.assists - a.assists || b.avg_rating - a.avg_rating)[0];
    const topGA = deduped
      .slice()
      .sort((a, b) => b.goals + b.assists - (a.goals + a.assists))[0];
    const topCs = deduped
      .slice()
      .sort((a, b) => (b.clean_sheets || 0) - (a.clean_sheets || 0) || b.avg_rating - a.avg_rating)[0];
    const topSaves = deduped
      .slice()
      .sort((a, b) => (b.saves || 0) - (a.saves || 0) || b.avg_rating - a.avg_rating)[0];
    const topMotm = deduped
      .slice()
      .sort((a, b) => (b.motm || 0) - (a.motm || 0) || b.avg_rating - a.avg_rating)[0];
    const bdorRanked = deduped
      .filter((s) => s.ballon_dor_rank && s.ballon_dor_rank > 0)
      .sort((a, b) => (a.ballon_dor_rank || 999) - (b.ballon_dor_rank || 999))[0];
    return { bestRating, topGoals, topAssists, topGA, topCs, topSaves, topMotm, bdorRanked };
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

              {role === 'GK' ? (
                <>
                  <div className="rounded border border-white/10 bg-[#121824] p-3">
                    <div className="text-[11px] text-slate-400">Most Clean Sheets</div>
                    <div className="mt-1 font-mono text-sm font-bold text-amber-400 tabular-nums">
                      {highlights.topCs.clean_sheets || 0} CS ({highlights.topCs.year})
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {highlights.topCs.apps} apps · {highlights.topCs.club}
                    </div>
                  </div>
                  <div className="rounded border border-white/10 bg-[#121824] p-3">
                    <div className="text-[11px] text-slate-400">Most Saves Season</div>
                    <div className="mt-1 font-mono text-sm font-bold text-sky-400 tabular-nums">
                      {highlights.topSaves.saves || 0} Sv ({highlights.topSaves.year})
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {highlights.topSaves.clean_sheets || 0} CS · {highlights.topSaves.club}
                    </div>
                  </div>
                </>
              ) : role === 'CB' || role === 'CDM' ? (
                <>
                  <div className="rounded border border-white/10 bg-[#121824] p-3">
                    <div className="text-[11px] text-slate-400">Most Clean Sheets</div>
                    <div className="mt-1 font-mono text-sm font-bold text-amber-400 tabular-nums">
                      {highlights.topCs.clean_sheets || 0} CS ({highlights.topCs.year})
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {highlights.topCs.apps} apps · {highlights.topCs.club}
                    </div>
                  </div>
                  <div className="rounded border border-white/10 bg-[#121824] p-3">
                    <div className="text-[11px] text-slate-400">Most MOTM Awards</div>
                    <div className="mt-1 font-mono text-sm font-bold text-sky-400 tabular-nums">
                      {highlights.topMotm.motm || 0} MOTM ({highlights.topMotm.year})
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {highlights.topMotm.clean_sheets || 0} CS · {highlights.topMotm.club}
                    </div>
                  </div>
                </>
              ) : role === 'FB' ? (
                <>
                  <div className="rounded border border-white/10 bg-[#121824] p-3">
                    <div className="text-[11px] text-slate-400">Most Clean Sheets</div>
                    <div className="mt-1 font-mono text-sm font-bold text-amber-400 tabular-nums">
                      {highlights.topCs.clean_sheets || 0} CS ({highlights.topCs.year})
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {highlights.topCs.apps} apps · {highlights.topCs.club}
                    </div>
                  </div>
                  <div className="rounded border border-white/10 bg-[#121824] p-3">
                    <div className="text-[11px] text-slate-400">Top Assists Season</div>
                    <div className="mt-1 font-mono text-sm font-bold text-sky-400 tabular-nums">
                      {highlights.topAssists.assists}A ({highlights.topAssists.year})
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {highlights.topAssists.goals}G {highlights.topAssists.assists}A · {highlights.topAssists.club}
                    </div>
                  </div>
                </>
              ) : role === 'MID' ? (
                <>
                  <div className="rounded border border-white/10 bg-[#121824] p-3">
                    <div className="text-[11px] text-slate-400">Top Assists Season</div>
                    <div className="mt-1 font-mono text-sm font-bold text-amber-400 tabular-nums">
                      {highlights.topAssists.assists}A ({highlights.topAssists.year})
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">{highlights.topAssists.club}</div>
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
                </>
              ) : (
                <>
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
                </>
              )}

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

          <div className="overflow-x-auto rounded-md border border-white/10 bg-[#121824]">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-slate-400">
                  <th className="px-3 py-2">Year</th>
                  <th className="px-2 py-2">Club</th>
                  <th className="px-2 py-2 text-right">Age</th>
                  <th className="px-2 py-2 text-right">OVR</th>
                  <th className="px-2 py-2 text-right">Apps</th>
                  {role === 'GK' ? (
                    <>
                      <th className="px-2 py-2 text-right">CS</th>
                      <th className="px-2 py-2 text-right">Sv</th>
                    </>
                  ) : isDefensiveRole ? (
                    <>
                      <th className="px-2 py-2 text-right">CS</th>
                      <th className="px-2 py-2 text-right">G</th>
                      <th className="px-2 py-2 text-right">A</th>
                    </>
                  ) : role === 'MID' ? (
                    <>
                      <th className="px-2 py-2 text-right">A</th>
                      <th className="px-2 py-2 text-right">G</th>
                    </>
                  ) : (
                    <>
                      <th className="px-2 py-2 text-right">G</th>
                      <th className="px-2 py-2 text-right">A</th>
                    </>
                  )}
                  <th className="px-2 py-2 text-right">MOTM</th>
                  <th className="px-2 py-2 text-right">Avg</th>
                  <th className="px-3 py-2 text-right">BdO</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {(showAllSeasons ? deduped : deduped.slice(0, 12)).map((sh) => {
                  const rowTier = sh.league_tier ?? getLeagueTier(sh.league, state?.players?.[sh.league]);
                  const divEntry =
                    state?.players?.[sh.league]?.clubs?.[sh.club]?.division_history?.[String(sh.year)] ??
                    clubDivisionHistory?.[String(sh.year)];
                  return (
                  <tr key={sh.year} className="hover:bg-white/[0.03]">
                    <td className="px-3 py-2 font-mono font-bold text-amber-400 tabular-nums">{sh.year}</td>
                    <td className="px-2 py-2 truncate max-w-[175px]">
                      <button
                        type="button"
                        onClick={() => onInspectClub(sh.club, sh.league)}
                        className="text-slate-200 hover:text-amber-400 hover:underline"
                      >
                        {sh.club}
                      </button>
                      <span
                        className={`ml-1 font-mono text-[10px] ${
                          rowTier === 2 ? 'text-sky-400' : 'text-slate-500'
                        }`}
                      >
                        {sh.league} · T{rowTier}
                      </span>
                      {divEntry?.status === 'PROMOTED' && (
                        <span className="ml-1 font-mono text-[10px] text-emerald-400" title="Promoted">
                          ↑
                        </span>
                      )}
                      {divEntry?.status === 'RELEGATED' && (
                        <span className="ml-1 font-mono text-[10px] text-rose-400" title="Relegated">
                          ↓
                        </span>
                      )}
                      {divEntry?.status === 'CHAMPION' && (
                        <span className="ml-1 inline-flex items-center align-middle" title="Champion">
                          <StudioIcon name="star" size="xs" alt="Champion" />
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-400">{sh.age}</td>
                    <td className="px-2 py-2 text-right font-mono font-semibold tabular-nums text-slate-100">
                      {sh.overall}
                    </td>
                    <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-300">{sh.apps}</td>
                    {role === 'GK' ? (
                      <>
                        <td className="px-2 py-2 text-right font-mono tabular-nums text-emerald-300">
                          {sh.clean_sheets || 0}
                        </td>
                        <td className="px-2 py-2 text-right font-mono tabular-nums text-sky-300">
                          {sh.saves || 0}
                        </td>
                      </>
                    ) : isDefensiveRole ? (
                      <>
                        <td className="px-2 py-2 text-right font-mono tabular-nums text-emerald-300">
                          {sh.clean_sheets || 0}
                        </td>
                        <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-200">{sh.goals}</td>
                        <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-300">{sh.assists}</td>
                      </>
                    ) : role === 'MID' ? (
                      <>
                        <td className="px-2 py-2 text-right font-mono tabular-nums text-sky-300">{sh.assists}</td>
                        <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-200">{sh.goals}</td>
                      </>
                    ) : (
                      <>
                        <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-200">{sh.goals}</td>
                        <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-300">{sh.assists}</td>
                      </>
                    )}
                    <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-400">{sh.motm}</td>
                    <td className="px-2 py-2 text-right font-mono tabular-nums text-emerald-400">
                      {sh.avg_rating > 0 ? sh.avg_rating.toFixed(2) : '—'}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums text-amber-300">
                      {sh.ballon_dor_rank ? `#${sh.ballon_dor_rank}` : '—'}
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
            {deduped.length > 12 && (
              <div className="border-t border-white/10 px-3 py-2 text-center">
                <button
                  type="button"
                  onClick={() => setShowAllSeasons((prev) => !prev)}
                  className="text-xs font-medium text-amber-400 hover:text-amber-300"
                >
                  {showAllSeasons ? 'Show recent 12 seasons' : `Show all ${deduped.length} seasons`}
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}

function PlayerIconicGoalsSection({
  playerName,
  playerId,
  extraGoals,
  state,
  onInspect,
  onUpdateState,
}: {
  playerName: string;
  playerId?: string;
  extraGoals?: IconicGoalRecord[];
  state: StateFile;
  onInspect: (t: InspectorTarget) => void;
  onUpdateState?: (newState: StateFile) => void;
}) {
  const [enhancingId, setEnhancingId] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const goals = useMemo(() => {
    const map = new Map<string, IconicGoalRecord>();
    const pools = [
      ...(extraGoals || []),
      ...(state.live_season?.iconicGoals || []),
      ...(state.iconic_goals || []),
    ];
    for (const g of pools) {
      if ((playerId && g.scorerId === playerId) || g.scorerName === playerName) {
        const existing = map.get(g.id);
        if (!existing || (!existing.aiFolklore && g.aiFolklore)) {
          map.set(g.id, g);
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => b.season - a.season || b.puskasScore - a.puskasScore);
  }, [extraGoals, state.live_season?.iconicGoals, state.iconic_goals, playerId, playerName]);

  if (goals.length === 0) return null;

  const handleEnhance = async (goal: IconicGoalRecord) => {
    if (enhancingId || !onUpdateState) return;
    setEnhancingId(goal.id);
    setErrMsg(null);
    try {
      const res = await enhanceIconicGoalFolklore(goal);
      const formatted = formatFolkloreText(res);
      const nextState: StateFile = JSON.parse(JSON.stringify(state));
      if (nextState.iconic_goals) {
        for (const item of nextState.iconic_goals) {
          if (item.id === goal.id) item.aiFolklore = formatted;
        }
      }
      if (nextState.live_season?.iconicGoals) {
        for (const item of nextState.live_season.iconicGoals) {
          if (item.id === goal.id) item.aiFolklore = formatted;
        }
      }
      for (const lgObj of Object.values(nextState.players || {})) {
        for (const cl of Object.values(lgObj.clubs || {})) {
          for (const g of cl.iconic_goals || []) {
            if (g.id === goal.id) g.aiFolklore = formatted;
          }
          for (const pl of cl.players || []) {
            for (const g of pl.iconic_goals || []) {
              if (g.id === goal.id) g.aiFolklore = formatted;
            }
          }
        }
      }
      onUpdateState(nextState);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to enhance folklore right now.');
    } finally {
      setEnhancingId(null);
    }
  };

  return (
    <section className="border-t border-white/10 pt-4 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-sm font-semibold text-amber-300 flex items-center gap-1.5">
          <Sparkles className="h-3.5 w-3.5 text-amber-400" />
          <span>Documented Iconic Goals ({goals.length})</span>
        </h3>
        {errMsg && <span className="text-[11px] text-rose-400">{errMsg}</span>}
      </div>
      <div className="space-y-2.5">
        {goals.map((g) => (
          <div key={g.id} className="rounded-md border border-amber-400/25 bg-[#121824] p-3 text-xs space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded border border-amber-400/35 bg-amber-400/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                  S{g.season} · Wk {g.week} · {g.minute}&apos;
                </span>
                <span className="font-semibold text-slate-100">{g.goalType}</span>
                <span className="text-slate-400">
                  vs{' '}
                  <button
                    type="button"
                    onClick={() => onInspect(g.isNationMatch ? { kind: 'nation', name: g.opponent } : { kind: 'club', name: g.opponent })}
                    className="text-sky-300 hover:underline"
                  >
                    {g.opponent}
                  </button>{' '}
                  ({g.scoreline})
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] font-semibold text-emerald-300">
                  Puskás {g.puskasScore.toFixed(1)}
                </span>
                {onUpdateState && (
                  <button
                    type="button"
                    disabled={enhancingId === g.id}
                    onClick={() => handleEnhance(g)}
                    className="inline-flex items-center gap-1 rounded border border-violet-400/40 bg-violet-500/15 px-2 py-0.5 text-[10px] font-semibold text-violet-200 hover:bg-violet-500/25 disabled:opacity-50"
                  >
                    <Sparkles className="h-3 w-3" />
                    <span>{enhancingId === g.id ? 'Enhancing...' : g.aiFolklore ? 'Re-enhance Folklore (AI)' : 'Enhance Folklore (AI)'}</span>
                  </button>
                )}
              </div>
            </div>
            <div className="text-[11px] text-slate-400">
              {g.competition} · {g.stage} · {g.defendersBeatenCount} defenders beaten
              {g.bestDefenderBeaten ? ` (incl. ${g.bestDefenderBeaten.name}, ${g.bestDefenderBeaten.ovr} OVR)` : ''}
            </div>
            <p className="text-slate-200 leading-relaxed">{g.narrative}</p>
            {g.aiFolklore && (
              <div className="rounded border border-violet-400/30 bg-violet-500/10 px-2.5 py-2 text-[11px] text-violet-100 italic">
                {g.aiFolklore}
              </div>
            )}
          </div>
        ))}
      </div>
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
  onUpdateState,
}: ActivePlayerDetailProps) {
  const [tab, setTab] = useState<ActivePlayerTab>('overview');
  const [compSplit, setCompSplit] = useState<CompSplit>('total');
  const [showAllMatchLog, setShowAllMatchLog] = useState(false);
  const [matchLogScope, setMatchLogScope] = useState<'ALL' | 'OFFICIAL' | 'FRIENDLIES'>('ALL');
  const [drillMessage, setDrillMessage] = useState<{ text: string; tone: 'success' | 'error' } | null>(null);
  const validClubTrainedOptions = useMemo(
    () =>
      [
        'CB', 'LB', 'RB',
        'CDM', 'CM', 'CAM', 'LM', 'RM',
        'LW', 'RW', 'ST',
      ].filter((p) => !isRedundantClubTrainedRole(player, p)),
    [player]
  );
  const [selectedTrainedPos, setSelectedTrainedPos] = useState<string>(() => {
    if (player.club_trained_position && !isRedundantClubTrainedRole(player, player.club_trained_position)) {
      return player.club_trained_position;
    }
    return validClubTrainedOptions[0] || '';
  });
  const [selectedDrillAttr, setSelectedDrillAttr] = useState<'Positioning' | 'Workrate' | 'Off_the_Ball' | 'Reflexes' | 'Stamina' | 'Moral'>('Positioning');

  const clubCoaches = useMemo(() => {
    return state.players?.[league]?.clubs?.[club]?.coaches || [];
  }, [state, league, club]);

  const trainedByInfo = useMemo(() => {
    if (!player.club_trained_position) return null;
    const trainerName =
      player.club_trained_by ||
      (!(player.career_stats?.transfers?.length) ? club : null);
    let trainerLeague: string | null = null;
    if (trainerName && state.players) {
      if (state.players[league]?.clubs?.[trainerName]) {
        trainerLeague = league;
      } else {
        for (const [lgCode, lgObj] of Object.entries(state.players)) {
          if (lgObj.clubs?.[trainerName]) {
            trainerLeague = lgCode;
            break;
          }
        }
      }
    }
    return {
      name: trainerName || 'Prior Club',
      league: trainerLeague,
      season: player.club_trained_season,
      clickable: Boolean(trainerName && trainerLeague),
    };
  }, [
    player.club_trained_position,
    player.club_trained_by,
    player.club_trained_season,
    player.career_stats?.transfers?.length,
    club,
    league,
    state.players,
  ]);

  const handleAssignClubTrainedPosition = (newPos: string) => {
    if (!onUpdateState) return;
    if (!newPos || isRedundantClubTrainedRole(player, newPos)) {
      setDrillMessage({
        text: player.position === 'GK'
          ? 'Goalkeepers cannot be retrained into outfield roles.'
          : `Cannot assign ${newPos || 'that role'} as club-trained: it is already covered by ${player.name}'s native or backup instinct.`,
        tone: 'error',
      });
      return;
    }

    // Check synergy
    let synergyBonus = 0;
    let coachName = '';
    for (const c of clubCoaches) {
      const specs = c.specialties || [];
      if (
        (['CB', 'LB', 'RB', 'LWB', 'RWB', 'GK'].includes(newPos) && specs.includes('Defensive')) ||
        (['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(newPos) && specs.includes('Midfield')) ||
        (['LW', 'RW', 'CF', 'ST', 'CAM'].includes(newPos) && specs.includes('Attacking'))
      ) {
        synergyBonus = Math.max(synergyBonus, Math.round(c.rating * 0.1));
        coachName = c.name;
      }
    }

    const initSkill = Math.min(85, 45 + synergyBonus);

    const newState: StateFile = JSON.parse(JSON.stringify(state));
    const targetLeague = newState.players?.[league];
    const targetClub = targetLeague?.clubs?.[club];
    if (!targetClub) return;

    const targetPlayer = targetClub.players.find(
      (p) => (player.id && p.id === player.id) || p.name === player.name
    );
    if (!targetPlayer) return;

    targetPlayer.club_trained_position = newPos;
    targetPlayer.club_trained_skill = initSkill;
    targetPlayer.club_trained_by = club;
    targetPlayer.club_trained_season = state.meta?.year;
    if (!targetPlayer.position_apps) {
      targetPlayer.position_apps = { native: 0, backup: 0, club_trained: 0 };
    }

    onUpdateState(newState);
    setDrillMessage({
      text: `Assigned ${newPos} as club-trained role with Skill ${initSkill}${coachName ? ` (Synergy bonus via Coach ${coachName})` : ''}!`,
      tone: 'success',
    });
  };

  const handleRunIntensiveDrill = (attrKey: 'Positioning' | 'Workrate' | 'Off_the_Ball' | 'Reflexes' | 'Stamina' | 'Moral') => {
    if (!onUpdateState) return;

    const newState: StateFile = JSON.parse(JSON.stringify(state));
    const targetLeague = newState.players?.[league];
    const targetClub = targetLeague?.clubs?.[club];
    if (!targetClub) return;

    const targetPlayer = targetClub.players.find(
      (p) => (player.id && p.id === player.id) || p.name === player.name
    );
    if (!targetPlayer) return;

    if (!targetPlayer.attributes) {
      targetPlayer.attributes = { ...player.attributes };
    }

    const currentVal = targetPlayer.attributes[attrKey] ?? 60;
    const gain = targetPlayer.age <= 23 ? 2 : 1;
    const newVal = Math.min(99, currentVal + gain);
    targetPlayer.attributes[attrKey] = newVal;

    // Moral boost from structured intensive training
    const currentMoral = targetPlayer.attributes.Moral ?? 75;
    targetPlayer.attributes.Moral = Math.min(99, currentMoral + 2);

    const attrLabel = attrKey.replace(/_/g, ' ');
    const nextDrivers = (targetPlayer.morale_drivers || []).filter((d) => d.id !== 'intensive_drill');
    nextDrivers.push({
      id: 'intensive_drill',
      label: 'Intensive Training Boost',
      delta: 2,
      impact: 'positive',
      detail: `Completed intensive ${attrLabel} drill (+2 morale confidence).`,
    });
    targetPlayer.morale_drivers = nextDrivers;

    onUpdateState(newState);
    setDrillMessage({
      text: `Completed 4-week intensive drill: ${attrLabel} increased from ${currentVal} to ${newVal} (+${gain})${targetPlayer.age <= 23 ? ' [Youth acceleration]' : ''}! Morale +2.`,
      tone: 'success',
    });
  };
  const role = getRoleBucket(player.position);
  const combinedCareer = useMemo(() => careerWithSeason(player), [player]);
  const posRanks = useMemo(
    () => getPlayerPositionalRanks(state, player.name, player.position, false),
    [state, player.name, player.position]
  );

  const leagueTier = getLeagueTier(league, state.players?.[league]);
  const s = player.season_stats;
  const activeStats = compSplit === 'total' ? s : s?.[compSplit];
  const avgR =
    compSplit === 'total'
      ? playerAvgRating(player)
      : compSplit === 'second_champions'
      ? s?.second_champions?.rating_count
        ? (s.second_champions.rating_sum || 0) / s.second_champions.rating_count
        : 0
      : compSplit === 'domestic_cup'
      ? s?.domestic_cup?.rating_count
        ? (s.domestic_cup.rating_sum || 0) / s.domestic_cup.rating_count
        : 0
      : competitionAvgRating(player, compSplit);

  const clubObj = state.players?.[league]?.clubs?.[club];
  const leagueEntry = state.players?.[league];
  const standingRow = useMemo(
    () => digest?.standings?.[league]?.table?.find((r) => r.club === club) ?? null,
    [digest, league, club]
  );
  const totalClubsInLeague = Object.keys(leagueEntry?.clubs || {}).length || 16;
  const predictedPos = digest?.preSeasonPredictions?.[league]?.[club];
  const clubBlueprint = useMemo(() => {
    if (!clubObj) return null;
    if (clubObj.manager?.season_plan) return clubObj.manager.season_plan;
    return buildAdvancedManagerBlueprint(
      clubObj,
      league,
      leagueEntry,
      state.meta?.year || 2026,
      state.meta?.tech_base_year,
      {
        predictedPos,
        actualPos: standingRow?.pos,
        totalClubs: totalClubsInLeague,
      }
    );
  }, [clubObj, league, leagueEntry, state.meta?.year, state.meta?.tech_base_year, predictedPos, standingRow?.pos, totalClubsInLeague]);
  const playerManagerPlan = useMemo(
    () =>
      clubBlueprint?.playerPlans.find(
        (pp) => (player.id && pp.playerId === player.id) || pp.playerName === player.name
      ) ?? null,
    [clubBlueprint, player.id, player.name]
  );
  const moraleProfile = useMemo(
    () =>
      computePlayerMoraleProfile(player, clubObj, {
        standingPos: standingRow?.pos,
        totalClubs: totalClubsInLeague,
        predictedPos,
        managerPlan: playerManagerPlan,
      }),
    [player, clubObj, standingRow?.pos, totalClubsInLeague, predictedPos, playerManagerPlan]
  );
  const forecast = useMemo(
    () => computePlayerOvrForecast(player, state.meta?.year || 2026, clubObj, state.meta?.tech_base_year),
    [player, state.meta?.year, state.meta?.tech_base_year, clubObj]
  );
  const clubStyle = clubObj?.playing_style || 'Balanced';
  const tacticalFit = useMemo(
    () => computePlayerTacticalFit(player, clubStyle),
    [player, clubStyle]
  );
  const strengthsWeaknesses = useMemo(() => computePlayerStrengths(player), [player]);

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
    const cs = activeStats?.clean_sheets ?? 0;
    const motm = activeStats?.motm ?? 0;
    const cards = (activeStats?.yellow_cards ?? 0) + (activeStats?.red_cards ?? 0);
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
      minsPerApp: apps > 0 ? Math.round(mins / apps) : null,
      savePct: saves + gc > 0 ? ((saves / (saves + gc)) * 100).toFixed(1) : null,
      gaPer90: mins > 0 ? (gc * f90).toFixed(2) : '0.00',
      saves90: mins > 0 ? (saves * f90).toFixed(2) : '0.00',
      csPct: apps > 0 ? ((cs / apps) * 100).toFixed(1) : '0.0',
      cards90: mins > 0 ? (cards * f90).toFixed(2) : '0.00',
      cs,
      saves,
      motm,
      apps,
    };
  }, [activeStats]);

  // Scan Season Match Log from matchesDb where player recorded rating
  const matchLog = useMemo(() => {
    if (!matchesDb) return [];
    const leagueMwWeekMap = getLeagueMwWeekMap(state.live_season);
    const items: Array<{
      comp: string;
      stage: string;
      calWeek: number | null;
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

    const checkMatch = (
      comp: string,
      stage: string,
      m: MatchResult,
      mwIndex?: number,
      groupMatchIndex?: number
    ) => {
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

      const calWeek = resolveMatchCalendarWeek(m, {
        competition: comp,
        stage,
        mwIndex,
        leagueMwWeekMap,
        groupMatchIndex,
      });

      items.push({
        comp,
        stage,
        calWeek,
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
        for (const m of wk) checkMatch(league, `MW ${wIdx + 1}`, m, wIdx);
      });
    } else {
      for (const [lgCode, lData] of Object.entries(matchesDb.leagues || {})) {
        lData.weeks.forEach((wk, wIdx) => {
          for (const m of wk) checkMatch(lgCode, `MW ${wIdx + 1}`, m, wIdx);
        });
      }
    }

    if (matchesDb.champions_cup) {
      for (const [letter, gms] of Object.entries(matchesDb.champions_cup.group_results || {})) {
        gms.forEach((gm, gIdx) => {
          if ('ev' in gm && 'ratings' in gm) {
            checkMatch('ChCup', `Grp ${letter}`, gm, undefined, gIdx);
          }
        });
      }
      matchesDb.champions_cup.semis?.forEach((km, idx) => {
        checkMatch('ChCup', `SF ${idx + 1}`, knockoutToMatch(km));
      });
      if (matchesDb.champions_cup.final) {
        checkMatch('ChCup', 'Final', knockoutToMatch(matchesDb.champions_cup.final));
      }
    }

    if (matchesDb.second_champions_cup) {
      for (const [letter, gms] of Object.entries(matchesDb.second_champions_cup.group_results || {})) {
        gms.forEach((gm, gIdx) => {
          if ('ev' in gm && 'ratings' in gm) {
            checkMatch('2nd ChCup', `Grp ${letter}`, gm, undefined, gIdx);
          }
        });
      }
      matchesDb.second_champions_cup.semis?.forEach((km, idx) => {
        checkMatch('2nd ChCup', `SF ${idx + 1}`, knockoutToMatch(km));
      });
      if (matchesDb.second_champions_cup.final) {
        checkMatch('2nd ChCup', 'Final', knockoutToMatch(matchesDb.second_champions_cup.final));
      }
    }

    if (matchesDb.cup) {
      for (const [letter, weeks] of Object.entries(matchesDb.cup.group_results || {})) {
        weeks.forEach((wk, wIdx) => {
          for (const m of wk) checkMatch('CWC', `Grp ${letter} W${wIdx + 1}`, m);
        });
      }
      for (const round of ['R64', 'R32', 'R16', 'QF', 'SF', 'FINAL']) {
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

    for (const dCup of Object.values(matchesDb.domestic_cups || {})) {
      const label = dCup.shortName || dCup.name;
      for (const [roundName, kms] of Object.entries(dCup.rounds || {})) {
        for (const km of kms || []) checkMatch(label, roundName, knockoutToMatch(km));
      }
    }

    for (const fr of matchesDb.friendlies || []) {
      for (const m of fr.matches || []) {
        const st = m.friendlyLabel
          ? `${m.friendlyLabel} · Wk ${fr.week}`
          : `Pre-Season Wk ${fr.week}`;
        checkMatch('Friendly', st, m.week !== undefined ? m : { ...m, week: fr.week });
      }
    }

    return items.sort((a, b) => (a.calWeek ?? 99) - (b.calWeek ?? 99));
  }, [matchesDb, league, club, player.name, state.live_season]);

  const filteredMatchLog = useMemo(() => {
    if (matchLogScope === 'OFFICIAL') return matchLog.filter((m) => m.comp !== 'Friendly');
    if (matchLogScope === 'FRIENDLIES') return matchLog.filter((m) => m.comp === 'Friendly');
    return matchLog;
  }, [matchLog, matchLogScope]);

  const hasFriendlyLog = useMemo(() => matchLog.some((m) => m.comp === 'Friendly'), [matchLog]);

  const seasonFormSplits = useMemo(() => {
    if (matchLog.length === 0) return null;
    const competitive = matchLog.filter((m) => m.comp !== 'Friendly');
    const pool = competitive.length > 0 ? competitive : matchLog;
    const home = pool.filter((m) => m.isHome);
    const away = pool.filter((m) => !m.isHome);
    const summarize = (arr: typeof matchLog) => {
      const apps = arr.length;
      const goals = arr.reduce((s, x) => s + x.goals, 0);
      const assists = arr.reduce((s, x) => s + x.assists, 0);
      const cleanSheets = arr.filter((x) => (x.isHome ? x.match.ag === 0 : x.match.hg === 0)).length;
      const avg = apps > 0 ? arr.reduce((s, x) => s + x.rating, 0) / apps : 0;
      return { apps, goals, assists, cleanSheets, avg };
    };
    const sortedByRtg = [...pool].sort((a, b) => b.rating - a.rating);
    return {
      last5: pool.slice(-5),
      bestMatch: sortedByRtg[0],
      worstMatch: sortedByRtg[sortedByRtg.length - 1],
      home: summarize(home),
      away: summarize(away),
    };
  }, [matchLog]);

  // Ballon d'Or rank this year + Career universe rankings + records held
  const careerRanks = useMemo(() => {
    const bdorList = digest?.ballonDor?.top_100?.length
      ? digest.ballonDor.top_100
      : digest?.ballonDor?.top_10 || [];
    const bdorCandidate = bdorList.find((c) => c.name === player.name) || null;
    const allCareerPool: Array<{
      name: string;
      goals: number;
      assists: number;
      apps: number;
      motm: number;
      cleanSheets: number;
      saves: number;
    }> = [];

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
            cleanSheets: cc.clean_sheets || 0,
            saves: cc.saves || 0,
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
        cleanSheets: rp.career_stats?.clean_sheets || 0,
        saves: rp.career_stats?.saves || 0,
      });
    }

    const rankOf = (key: 'goals' | 'assists' | 'apps' | 'motm' | 'cleanSheets' | 'saves') => {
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
      cleanSheetsRank: rankOf('cleanSheets'),
      savesRank: rankOf('saves'),
      recordsHeld,
    };
  }, [state, digest, player.name]);

  // Club & League Positional Comparison
  const positionalCompare = useMemo(() => {
    const clubObj: Club | undefined = state.players?.[league]?.clubs?.[club];
    const fullSquadSorted = (clubObj?.players || [])
      .slice()
      .sort((a, b) => b.overall - a.overall || a.name.localeCompare(b.name));
    const squadIdx = fullSquadSorted.findIndex(
      (p) => (player.id && p.id === player.id) || p.name === player.name
    );
    const prevTeammate = squadIdx > 0 ? fullSquadSorted[squadIdx - 1] : null;
    const nextTeammate =
      squadIdx >= 0 && squadIdx < fullSquadSorted.length - 1 ? fullSquadSorted[squadIdx + 1] : null;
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

    const roleStatLabel =
      role === 'GK' || role === 'CB' || role === 'FB' || role === 'CDM'
        ? 'Clean Sheets Rank'
        : role === 'MID'
        ? 'Assists Rank'
        : 'Goals Rank';
    const roleStatVal = (p: Player) =>
      role === 'GK' || role === 'CB' || role === 'FB' || role === 'CDM'
        ? p.season_stats?.clean_sheets || 0
        : role === 'MID'
        ? p.season_stats?.assists || 0
        : p.season_stats?.goals || 0;

    const leagueStatPeers = [...leaguePosPeers].sort(
      (a, b) => roleStatVal(b) - roleStatVal(a) || playerAvgRating(b) - playerAvgRating(a)
    );
    const lgRoleStatRank =
      leagueStatPeers.findIndex((p) => p.id === player.id || p.name === player.name) + 1;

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
      prevTeammate,
      nextTeammate,
      lgOvrRank,
      lgTotal: leaguePosPeers.length,
      lgRoleStatRank,
      roleStatLabel,
      uniOvrRank,
      uniTotal: universePosPeers.length,
      topUniversePeers,
    };
  }, [state, league, club, player.id, player.name, player.position, role]);

  const normalizedNation = normalizeNationality(
    player.nationality,
    league,
    player.id || player.name
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <div className="flex flex-wrap items-baseline gap-2.5">
            <h2 className="font-display text-2xl font-bold text-slate-100">{player.name}</h2>
            {player.is_captain && (
              <span className="font-mono text-xs font-bold text-amber-400" title="Club Captain">
                [C] Captain
              </span>
            )}
            {!player.is_captain && player.is_vice_captain && (
              <span className="font-mono text-xs font-semibold text-sky-300" title="Club Vice-Captain">
                [VC] Vice-Captain
              </span>
            )}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
            {state.players?.[league]?.clubs?.[club] ? (
              <button
                type="button"
                onClick={() => onInspect({ kind: 'club', name: club, league })}
                className="font-medium text-amber-400 hover:underline"
              >
                {club}
              </button>
            ) : (
              <span className="font-medium text-slate-300">{club}</span>
            )}
            <span>·</span>
            {state.players?.[league] ? (
              <button
                type="button"
                onClick={() => onInspect({ kind: 'league', code: league })}
                className="font-mono text-sky-400 hover:underline"
              >
                {league} · T{leagueTier}
              </button>
            ) : (
              <span>
                {league} · T{leagueTier}
              </span>
            )}
            <span>·</span>
            <span className="font-mono text-slate-200">{player.position}</span>
            <span>·</span>
            <span>{player.squad_role}</span>
            <span>·</span>
            <button
              type="button"
              onClick={() => onInspect({ kind: 'nation', name: normalizedNation })}
              className="inline-flex items-center gap-1.5 text-emerald-400 hover:underline font-medium"
            >
              <NationFlag nation={normalizedNation} size="xs" />
              <span>{normalizedNation}</span>
            </button>
            <span className="font-mono text-[11px] text-slate-500">
              ({player.internationalStats?.caps || 0} caps
              {leagueTier === 2
                ? (player.internationalStats?.caps || 0) > 0
                  ? ' · Tier 2 call-up'
                  : ' · Tier 2 pool'
                : ''}
              )
            </span>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400 tabular-nums">
            <span>
              {player.age}yo · {player.height_cm}cm · {player.preferred_foot} foot
            </span>
            <span>·</span>
            <span>
              Contract{' '}
              <span className={`font-mono font-semibold ${player.contract_years_remaining <= 1 ? 'text-red-400' : 'text-slate-200'}`}>
                {player.contract_years_remaining}y
              </span>
            </span>
            {player.weekly_wage !== undefined && (
              <>
                <span>·</span>
                <span>
                  Wage <span className="font-mono text-emerald-400">${player.weekly_wage}K/wk</span>
                </span>
              </>
            )}
            <span>·</span>
            <span>
              Clause{' '}
              <span className="font-mono text-slate-200">
                {player.release_clause ? `$${player.release_clause.toFixed(1)}M` : 'None'}
              </span>
            </span>
            <span>·</span>
            {(() => {
              const valSig = getPlayerValuationSignal(player);
              return (
                <span title={valSig.tooltip} className="inline-flex items-center gap-1.5">
                  Value{' '}
                  <span className="font-mono font-semibold text-slate-100">
                    {formatMarketValue(player.market_value)}
                  </span>
                  {valSig.shortTag && (
                    <span className={`font-mono text-[10px] font-semibold ${valSig.textClass}`}>
                      ({valSig.shortTag})
                    </span>
                  )}
                </span>
              );
            })()}
            {player.attributes?.Moral !== undefined && (
              <>
                <span>·</span>
                <span>
                  Moral{' '}
                  <span className={`font-mono font-semibold tabular-nums ${moraleProfile.textClass}`}>
                    {moraleProfile.value} ({moraleProfile.statusLabel})
                  </span>
                </span>
              </>
            )}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400 tabular-nums">
            <span>
              Native <span className="font-mono font-semibold text-amber-400">{player.position}</span>
            </span>
            <span>·</span>
            <span>
              Backup{' '}
              <span className="font-mono text-slate-200">
                {player.backup_position ? `${player.backup_position} (${Math.round(player.backup_skill ?? 65)})` : 'None'}
              </span>
            </span>
            <span>·</span>
            <span>
              Club-Trained{' '}
              <span className="font-mono text-emerald-400">
                {player.club_trained_position
                  ? `${player.club_trained_position} (${Math.round(player.club_trained_skill ?? 45)})${trainedByInfo ? ` · ${trainedByInfo.name}` : ''}`
                  : 'None'}
              </span>
            </span>
          </div>
          {(() => {
            const clubRoster = state.players?.[league]?.clubs?.[club]?.players || [];
            const mentees = clubRoster.filter(
              (pl) => pl.mentored_by?.mentorId === player.id || pl.mentored_by?.mentorName === player.name
            );
            const mentorObj = player.mentored_by
              ? clubRoster.find(
                  (pl) => pl.id === player.mentored_by?.mentorId || pl.name === player.mentored_by?.mentorName
                )
              : null;
            if (!player.mentored_by && mentees.length === 0) return null;
            return (
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
                {player.mentored_by && (
                  <span>
                    Mentored by{' '}
                    <button
                      type="button"
                      onClick={() =>
                        onInspect({
                          kind: 'player',
                          name: player.mentored_by!.mentorName,
                          club,
                          league,
                          id: mentorObj?.id ?? player.mentored_by!.mentorId,
                        })
                      }
                      className="font-medium text-emerald-400 hover:text-amber-400 hover:underline"
                    >
                      {player.mentored_by.mentorName}
                    </button>{' '}
                    <span className="text-[11px] text-slate-500">(+18% dev speed)</span>
                  </span>
                )}
                {mentees.length > 0 && (
                  <span>
                    Mentoring{' '}
                    {mentees.map((mt, idx) => (
                      <span key={mt.id || mt.name}>
                        {idx > 0 ? ', ' : ''}
                        <button
                          type="button"
                          onClick={() =>
                            onInspect({
                              kind: 'player',
                              name: mt.name,
                              club,
                              league,
                              id: mt.id,
                            })
                          }
                          className="font-medium text-sky-300 hover:text-amber-400 hover:underline"
                        >
                          {mt.name} ({mt.age}yo)
                        </button>
                      </span>
                    ))}
                  </span>
                )}
              </div>
            );
          })()}
          {player.traits.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-slate-400 mr-0.5">Traits:</span>
              {player.traits.map((tr) => {
                const compat = isTraitCompatibleWithPlayer(tr, player, { relaxedForTraining: true });
                const trainedMeta = player.trait_trained_by?.[tr];
                return (
                  <span
                    key={tr}
                    title={
                      trainedMeta
                        ? `Club-trained at ${trainedMeta.club} (S${trainedMeta.season} Wk ${trainedMeta.week}, Quality ${trainedMeta.quality})`
                        : compat.ok
                        ? `${tr} (In Sync with attributes & profile)`
                        : `At risk of fading: ${compat.reason}`
                    }
                    className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-medium ${
                      trainedMeta
                        ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-300'
                        : compat.ok
                        ? 'border-sky-400/30 bg-sky-500/10 text-sky-300'
                        : 'border-amber-400/35 bg-amber-500/10 text-amber-300'
                    }`}
                  >
                    <span>{tr}</span>
                    {trainedMeta && (
                      <span className="font-mono text-[9px] text-emerald-200/80">
                        ({trainedMeta.club})
                      </span>
                    )}
                    {!compat.ok && (
                      <span className="font-mono text-[9px] text-amber-300">!</span>
                    )}
                  </span>
                );
              })}
            </div>
          )}
          {player.career_ending_injury && (
            <div className="mt-2 rounded-md border border-red-500/40 bg-red-500/10 px-2.5 py-1.5 text-xs text-red-200">
              <span className="font-semibold text-red-300">CAREER-ENDING INJURY:</span>{' '}
              {player.career_ending_injury.diagnosis} ({player.career_ending_injury.competition}) — ruled out for the season and set to retire at season end.
            </div>
          )}
          {player.retiring_at_contract_end && (
            <div className="mt-2 rounded border border-amber-400/40 bg-amber-400/10 px-2.5 py-1.5 text-xs text-amber-200">
              <span className="font-mono font-semibold uppercase text-amber-300">RETIRING AT CONTRACT END:</span>{' '}
              Set to retire upon contract expiry at the conclusion of Season {state.meta?.year} (Week 51).
            </div>
          )}
          {player.pending_transfer && (
            <div className="mt-2 rounded border border-sky-400/40 bg-sky-500/10 px-2.5 py-1.5 text-xs text-sky-200">
              <span className="font-mono font-semibold uppercase text-sky-300">AGREED FUTURE MOVE:</span>{' '}
              Joins{' '}
              <button
                type="button"
                onClick={() =>
                  onInspect({
                    kind: 'club',
                    name: player.pending_transfer!.to,
                    league: player.pending_transfer!.toLg,
                  })
                }
                className="font-semibold text-amber-300 hover:underline"
              >
                {player.pending_transfer.to}
              </button>{' '}
              ({player.pending_transfer.toLg}) · Effective {player.pending_transfer.effectiveWindow} S
              {player.pending_transfer.effectiveSeason} ·{' '}
              {player.pending_transfer.isFreeAgent
                ? 'Bosman Free Transfer'
                : `$${player.pending_transfer.feeM.toFixed(1)}M fee`}{' '}
              · ${player.pending_transfer.wageK}K/wk (agreed Wk {player.pending_transfer.agreedWeek}, S
              {player.pending_transfer.agreedSeason}).
            </div>
          )}
          {player.loan_info?.active && (
            <div className="mt-2 rounded border border-emerald-400/40 bg-emerald-500/10 px-2.5 py-1.5 text-xs text-emerald-200">
              <span className="font-mono font-semibold uppercase text-emerald-300">ON LOAN:</span>{' '}
              Loaned from{' '}
              <button
                type="button"
                onClick={() =>
                  onInspect({
                    kind: 'club',
                    name: player.loan_info!.parentClub,
                    league: player.loan_info!.parentLeague,
                  })
                }
                className="font-semibold text-amber-300 hover:underline"
              >
                {player.loan_info.parentClub}
              </button>{' '}
              ({player.loan_info.parentLeague}) · {player.loan_info.window} S{player.loan_info.startSeason}–S
              {player.loan_info.endSeason} · Wage split {player.loan_info.wageSplitPct}%
              {player.loan_info.loanFeeM > 0 ? ` · Fee $${player.loan_info.loanFeeM.toFixed(1)}M` : ''}
              {player.loan_info.optionToBuyM != null
                ? ` · Buy option $${player.loan_info.optionToBuyM.toFixed(1)}M`
                : ''}
              {player.loan_info.recallEligible ? ' · Recallable' : ''}
              {!player.loan_info.canPlayAgainstParent ? ' · Parent-match barred' : ''}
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
            {(positionalCompare.prevTeammate || positionalCompare.nextTeammate) && (
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  disabled={!positionalCompare.prevTeammate}
                  onClick={() =>
                    positionalCompare.prevTeammate &&
                    onInspect({
                      kind: 'player',
                      name: positionalCompare.prevTeammate.name,
                      club,
                      league,
                      id: positionalCompare.prevTeammate.id,
                    })
                  }
                  className="rounded border border-white/10 bg-[#121824] px-2 py-0.5 text-[11px] text-slate-300 hover:border-amber-400/40 hover:text-white disabled:opacity-35 disabled:pointer-events-none"
                  title={
                    positionalCompare.prevTeammate
                      ? `Previous teammate: ${positionalCompare.prevTeammate.name} (${positionalCompare.prevTeammate.overall})`
                      : undefined
                  }
                >
                  ← Prev
                </button>
                <button
                  type="button"
                  disabled={!positionalCompare.nextTeammate}
                  onClick={() =>
                    positionalCompare.nextTeammate &&
                    onInspect({
                      kind: 'player',
                      name: positionalCompare.nextTeammate.name,
                      club,
                      league,
                      id: positionalCompare.nextTeammate.id,
                    })
                  }
                  className="rounded border border-white/10 bg-[#121824] px-2 py-0.5 text-[11px] text-slate-300 hover:border-amber-400/40 hover:text-white disabled:opacity-35 disabled:pointer-events-none"
                  title={
                    positionalCompare.nextTeammate
                      ? `Next teammate: ${positionalCompare.nextTeammate.name} (${positionalCompare.nextTeammate.overall})`
                      : undefined
                  }
                >
                  Next →
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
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
          <div className="rounded-md border border-white/10 bg-[#121824] px-3.5 py-2 text-center">
            <div className="text-[11px] text-slate-400">OUTLOOK</div>
            <div className={`font-mono text-base font-bold tabular-nums ${trajectoryTone(forecast.status).text}`}>
              {forecast.shortLabel}
            </div>
            <div className="text-[10px] font-mono text-slate-400 tabular-nums">
              Next ~{forecast.points[0]?.expected ?? player.overall}
              {state.live_season && player._dev_acc !== undefined && Math.abs(player._dev_acc) >= 0.05 && (
                <span className={player._dev_acc >= 0 ? 'ml-1 text-emerald-400' : 'ml-1 text-rose-400'}>
                  ({player._dev_acc >= 0 ? '+' : ''}{player._dev_acc.toFixed(1)})
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Multi Sub-Page Tabs */}
      <div className="flex flex-wrap items-center gap-1 rounded-lg border border-white/10 bg-[#121824] p-1 w-fit">
        {(
          [
            ['overview', 'Overview'],
            ['international', `International (${player.internationalStats?.caps || 0})`],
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
          {/* Match Fitness, Sharpness & Injury Risk */}
          {(() => {
            const cond = getConditionStatus(getPlayerCondition(player));
            const sharp = getSharpnessStatus(getPlayerSharpness(player));
            const risk = getInjuryRiskProfile(player);
            const showAlert = cond.needsRotation || sharp.isRusty;
            return (
              <section className="rounded-lg border border-white/10 bg-[#121824] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Activity className="h-4 w-4 text-emerald-400" />
                    <h3 className="font-display text-sm font-semibold text-slate-100">
                      Physical Condition &amp; Match Sharpness
                    </h3>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 font-mono text-[11px] font-semibold ${risk.badgeClass}`}
                    title={risk.detail}
                  >
                    {(risk.level === 'critical' || risk.level === 'elevated') && (
                      <AlertTriangle className="h-3 w-3 shrink-0" />
                    )}
                    <span>{risk.label}</span>
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {/* Physical Condition */}
                  <div className="rounded-md border border-white/10 bg-[#0B0F17] p-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-400">Match Condition</span>
                      <span className={`font-mono font-bold tabular-nums ${cond.textClass}`}>
                        {cond.value}% · {cond.label}
                      </span>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className={`h-full transition-all ${cond.barClass}`}
                        style={{ width: `${cond.value}%` }}
                      />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
                      <span>Floor 20% · Rest +25%/wk</span>
                      <span className="font-mono">Stamina {player.attributes?.Stamina ?? 68}</span>
                    </div>
                  </div>

                  {/* Match Sharpness */}
                  <div className="rounded-md border border-white/10 bg-[#0B0F17] p-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-400">Match Sharpness</span>
                      <span className={`font-mono font-bold tabular-nums ${sharp.textClass}`}>
                        {sharp.value}% · {sharp.label}
                      </span>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className={`h-full transition-all ${sharp.barClass}`}
                        style={{ width: `${sharp.value}%` }}
                      />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
                      <span>Start +5 · Sub +3 · Bench -3/wk</span>
                      <span className="font-mono">{sharp.isRusty ? 'Below 60% penalty' : 'In rhythm'}</span>
                    </div>
                  </div>
                </div>

                {showAlert && (
                  <div
                    className={`flex items-start gap-2 rounded-md border px-3 py-2 text-xs ${
                      cond.value < 50
                        ? 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                        : cond.value < 70
                        ? 'border-orange-500/40 bg-orange-500/10 text-orange-200'
                        : 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                    }`}
                  >
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      {cond.value < 50 ? (
                        <div>
                          <span className="font-semibold">Exhaustion &amp; Critical Injury Risk (2.8x):</span>{' '}
                          Condition is below 50%. CPU managers will rotate this player out and match ratings/xG suffer fatigue penalties until rested.
                        </div>
                      ) : cond.value < 70 ? (
                        <div>
                          <span className="font-semibold">Heavy Fatigue Warning (1.6x Injury Risk):</span>{' '}
                          Condition is below 70%. High fixture congestion is draining match fitness—rotation is strongly advised.
                        </div>
                      ) : cond.needsRotation ? (
                        <div>
                          <span className="font-semibold">Rotation Threshold (&lt;72%):</span>{' '}
                          Selection weight reduced so fresher squad players rotate into starting lineups.
                        </div>
                      ) : null}
                      {sharp.isRusty && (
                        <div>
                          <span className="font-semibold">Match Rustiness (&lt;60% Sharpness):</span>{' '}
                          Lack of recent minutes applies a finishing &amp; match-rating rhythm penalty until minutes are logged.
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </section>
            );
          })()}

          {/* Clubhouse Morale Breakdown & Manager Multi-Season Plan */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Morale Breakdown Card */}
            <section className="rounded-lg border border-white/10 bg-[#121824] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Zap className={`h-4 w-4 ${moraleProfile.textClass}`} />
                  <h3 className="font-display text-sm font-semibold text-slate-100">
                    Player Morale &amp; Clubhouse Drivers
                  </h3>
                </div>
                <span className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 font-mono text-[11px] font-semibold ${moraleProfile.badgeClass}`}>
                  <span>{moraleProfile.value}/100 · {moraleProfile.statusLabel}</span>
                </span>
              </div>

              <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className={`h-full transition-all ${moraleProfile.barClass}`}
                  style={{ width: `${moraleProfile.value}%` }}
                />
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                {moraleProfile.summary}
              </p>

              <div className="space-y-1.5">
                {moraleProfile.drivers.map((drv) => {
                  const sign = drv.delta > 0 ? '+' : '';
                  const toneCls =
                    drv.impact === 'positive'
                      ? 'border-emerald-500/25 bg-emerald-500/[0.06] text-emerald-300'
                      : drv.impact === 'negative'
                      ? 'border-rose-500/25 bg-rose-500/[0.06] text-rose-300'
                      : 'border-white/10 bg-[#0B0F17] text-slate-300';
                  return (
                    <div key={drv.id} className={`rounded-md border px-2.5 py-2 text-xs ${toneCls}`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold">{drv.label}</span>
                        <span className="font-mono font-bold tabular-nums shrink-0">
                          {drv.delta === 0 ? 'Neutral' : `${sign}${drv.delta}`}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400">{drv.detail}</div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Manager's Long-Term Role & Blueprint Card */}
            <section className="rounded-lg border border-white/10 bg-[#121824] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Shield className="h-4 w-4 text-amber-400" />
                  <h3 className="font-display text-sm font-semibold text-slate-100">
                    Manager&apos;s Multi-Season Plan
                  </h3>
                </div>
                {clubObj?.manager && (
                  <button
                    type="button"
                    onClick={() =>
                      onInspect({
                        kind: 'manager',
                        id: clubObj.manager.id,
                        name: clubObj.manager.name,
                        club,
                        league,
                        status: 'active',
                      })
                    }
                    className="text-[11px] font-medium text-amber-400 hover:text-amber-300"
                  >
                    {clubObj.manager.name} ({clubObj.manager.rating ?? 70} OVR) →
                  </button>
                )}
              </div>

              {playerManagerPlan ? (() => {
                const actionMeta: Record<ManagerPlayerAction, { label: string; cls: string }> = {
                  CORNERSTONE: { label: 'Franchise Cornerstone', cls: 'border-amber-400/45 bg-amber-400/15 text-amber-300' },
                  KEY_STARTER: { label: 'Key First-XI Starter', cls: 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300' },
                  WONDERKID_FAST_TRACK: { label: 'Wonderkid Fast-Track', cls: 'border-sky-400/45 bg-sky-500/15 text-sky-300' },
                  SUCCESSION_HEIR: { label: 'Succession Heir', cls: 'border-cyan-400/45 bg-cyan-500/15 text-cyan-300' },
                  ROTATION_BRIDGE: { label: 'Rotation Bridge', cls: 'border-slate-400/35 bg-white/5 text-slate-200' },
                  EXTEND_URGENT: { label: 'Urgent Renewal Target', cls: 'border-violet-400/45 bg-violet-500/15 text-violet-300' },
                  SELL_HIGH: { label: 'Sell at Peak Value', cls: 'border-orange-400/45 bg-orange-500/15 text-orange-300' },
                  EXPIRING_CASHOUT: { label: 'Expiring Cash-Out', cls: 'border-rose-400/45 bg-rose-500/15 text-rose-300' },
                  POSITION_CONVERSION: { label: 'Position Conversion', cls: 'border-indigo-400/45 bg-indigo-500/15 text-indigo-300' },
                  SURPLUS_OFFLOAD: { label: 'Surplus / Offload', cls: 'border-red-500/45 bg-red-500/15 text-red-300' },
                  TWILIGHT_MENTOR: { label: 'Senior Locker Mentor', cls: 'border-teal-400/45 bg-teal-500/15 text-teal-300' },
                };
                const meta = actionMeta[playerManagerPlan.action] || {
                  label: playerManagerPlan.action,
                  cls: 'border-white/15 bg-white/5 text-slate-300',
                };
                const dirCls =
                  playerManagerPlan.contractDirective === 'Lock Long-Term'
                    ? 'text-emerald-300'
                    : playerManagerPlan.contractDirective === 'Sell Before Expiry' ||
                      playerManagerPlan.contractDirective === 'Let Expire / Offload'
                    ? 'text-rose-300'
                    : 'text-sky-300';

                return (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className={`inline-flex items-center rounded border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${meta.cls}`}>
                        {meta.label}
                      </span>
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                        Priority: <strong className="text-slate-200">{playerManagerPlan.priority}</strong>
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 text-xs">
                      <div className="rounded-md border border-white/10 bg-[#0B0F17] p-2.5">
                        <div className="text-[11px] text-slate-400">Target Share of Minutes</div>
                        <div className="mt-1 font-mono text-base font-bold text-amber-400 tabular-nums">
                          {playerManagerPlan.targetMinutesPct}%
                        </div>
                      </div>
                      <div className="rounded-md border border-white/10 bg-[#0B0F17] p-2.5">
                        <div className="text-[11px] text-slate-400">Contract Directive</div>
                        <div className={`mt-1 font-mono text-xs font-bold ${dirCls}`}>
                          {playerManagerPlan.contractDirective}
                        </div>
                      </div>
                    </div>

                    {(playerManagerPlan.trainingFocus || playerManagerPlan.conversionTarget) && (
                      <div className="rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs">
                        <div className="text-[11px] text-slate-400">Development &amp; Tactical Focus</div>
                        <div className="mt-0.5 text-slate-200">
                          {playerManagerPlan.trainingFocus || 'Maintain match sharpness & role cohesion'}
                          {playerManagerPlan.conversionTarget && (
                            <span className="ml-1.5 font-mono text-indigo-300">
                              → Retraining to {playerManagerPlan.conversionTarget}
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    {playerManagerPlan.successionPair && (
                      <div className="rounded-md border border-cyan-500/30 bg-cyan-500/[0.06] px-3 py-2 text-xs flex items-center justify-between gap-2">
                        <div>
                          <div className="text-[11px] text-cyan-300 font-semibold">
                            Succession Pairing ({playerManagerPlan.successionPair.role} · {playerManagerPlan.successionPair.position})
                          </div>
                          <div className="text-slate-300">
                            {playerManagerPlan.successionPair.role === 'Heir'
                              ? 'Prepared to succeed '
                              : 'Mentoring next-in-line '}
                            <button
                              type="button"
                              onClick={() =>
                                onInspect({
                                  kind: 'player',
                                  name: playerManagerPlan.successionPair!.counterpartName,
                                  club,
                                  league,
                                })
                              }
                              className="font-semibold text-amber-300 hover:underline"
                            >
                              {playerManagerPlan.successionPair.counterpartName}
                            </button>{' '}
                            <span className="font-mono text-slate-400">
                              ({playerManagerPlan.successionPair.counterpartOvr} OVR)
                            </span>
                          </div>
                        </div>
                      </div>
                    )}

                    <ul className="space-y-1 text-[11px] text-slate-300 list-disc pl-4">
                      {playerManagerPlan.reasoning.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  </div>
                );
              })() : (
                <div className="rounded-md border border-white/10 bg-[#0B0F17] p-3 text-xs text-slate-400">
                  Attached to a national reserve pool without a club blueprint. Assign player to a league club to generate multi-season role planning.
                </div>
              )}
            </section>
          </div>

          {/* Dynamic Market Valuation & Drivers */}
          {(() => {
            const valSig = getPlayerValuationSignal(player);
            const bd = valSig.breakdown;
            const recentList = (player.recent_ratings || []).slice(-10);
            const deltaSign = bd.netDeltaPct > 0 ? '+' : '';
            const deltaClass =
              bd.netDeltaPct >= 10
                ? 'text-emerald-400'
                : bd.netDeltaPct <= -15
                ? 'text-amber-300'
                : bd.netDeltaPct <= -5
                ? 'text-rose-400'
                : 'text-slate-300';
            const ovrDelta =
              player.previous_season_overall !== undefined
                ? player.overall - player.previous_season_overall
                : 0;

            return (
              <section className="rounded-lg border border-white/10 bg-[#121824] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <DollarSign className="h-4 w-4 text-amber-400" />
                    <h3 className="font-display text-sm font-semibold text-slate-100">
                      Dynamic Market Valuation &amp; Transfer Drivers
                    </h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {valSig.headlineBadge && (
                      <span
                        className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[11px] font-semibold ${valSig.badgeClass}`}
                      >
                        {valSig.isExpiringBargain ? (
                          <Tag className="h-3 w-3 shrink-0" />
                        ) : valSig.isFormSurge ? (
                          <TrendingUp className="h-3 w-3 shrink-0" />
                        ) : valSig.isFormSlump ? (
                          <TrendingDown className="h-3 w-3 shrink-0" />
                        ) : (
                          <Lock className="h-3 w-3 shrink-0" />
                        )}
                        <span>{valSig.headlineBadge}</span>
                      </span>
                    )}
                    <span className="font-mono text-xs text-slate-400 tabular-nums">
                      Base {formatMarketValue(bd.baseValue)} →{' '}
                      <span className="font-bold text-slate-100">
                        {formatMarketValue(player.market_value ?? bd.finalValue)}
                      </span>{' '}
                      <span className={`font-semibold ${deltaClass}`}>
                        ({deltaSign}
                        {bd.netDeltaPct}%)
                      </span>
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {/* 10-Game Form Multiplier */}
                  <div className="rounded-md border border-white/10 bg-[#0B0F17] p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-400">10-Game Form</span>
                      <span
                        className={`font-mono font-bold tabular-nums ${
                          bd.formMultiplier >= 1.08
                            ? 'text-emerald-400'
                            : bd.formMultiplier <= 0.92
                            ? 'text-rose-400'
                            : 'text-slate-200'
                        }`}
                      >
                        {formatMultiplierPct(bd.formMultiplier)}
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between font-mono text-xs tabular-nums">
                      <span className="text-slate-200">
                        {bd.recentGamesCount > 0
                          ? `${bd.recentFormAvg.toFixed(2)} avg (${bd.recentGamesCount}g)`
                          : 'No recent games'}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        Exp {bd.expectedRating.toFixed(2)}
                      </span>
                    </div>
                    {recentList.length > 0 ? (
                      <div className="flex flex-wrap items-center gap-1 pt-0.5">
                        {recentList.map((r, idx) => (
                          <span
                            key={idx}
                            className={`rounded px-1 py-0.5 font-mono text-[10px] tabular-nums ${
                              r >= 7.5
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : r >= 6.8
                                ? 'bg-sky-500/15 text-sky-300'
                                : r < 6.1
                                ? 'bg-rose-500/15 text-rose-300'
                                : 'bg-white/5 text-slate-300'
                            }`}
                          >
                            {r.toFixed(1)}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-500">{bd.formLabel}</div>
                    )}
                  </div>

                  {/* Contract Length Multiplier */}
                  <div className="rounded-md border border-white/10 bg-[#0B0F17] p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-400">Contract Length</span>
                      <span
                        className={`font-mono font-bold tabular-nums ${
                          bd.contractMultiplier <= 0.65
                            ? 'text-amber-300'
                            : bd.contractMultiplier >= 1.1
                            ? 'text-sky-400'
                            : 'text-slate-200'
                        }`}
                      >
                        {formatMultiplierPct(bd.contractMultiplier)}
                      </span>
                    </div>
                    <div className="font-mono text-xs text-slate-200 tabular-nums">
                      {bd.contractYears === 0
                        ? 'Expired / Free Agent Window'
                        : `${bd.contractYears} ${bd.contractYears === 1 ? 'year' : 'years'} remaining`}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {bd.contractLabel}
                      {bd.contractYears <= 1
                        ? ' · AI buyers prioritize discount deal'
                        : bd.contractYears >= 4
                        ? ' · Selling club holds fee leverage'
                        : ''}
                    </div>
                  </div>

                  {/* Seasonal Momentum Multiplier */}
                  <div className="rounded-md border border-white/10 bg-[#0B0F17] p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-400">Seasonal Momentum</span>
                      <span
                        className={`font-mono font-bold tabular-nums ${
                          bd.momentumMultiplier >= 1.06
                            ? 'text-emerald-400'
                            : bd.momentumMultiplier <= 0.94
                            ? 'text-orange-400'
                            : 'text-slate-200'
                        }`}
                      >
                        {formatMultiplierPct(bd.momentumMultiplier)}
                      </span>
                    </div>
                    <div className="font-mono text-xs text-slate-200 tabular-nums">
                      {bd.momentumLabel}
                    </div>
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      {s?.apps
                        ? `${s.apps} apps · ${
                            role === 'GK' || ['CB', 'LB', 'RB', 'CDM'].includes(role)
                              ? `${s.clean_sheets} CS`
                              : `${s.goals}G ${s.assists}A`
                          }${ovrDelta !== 0 ? ` · OVR ${ovrDelta > 0 ? `+${ovrDelta}` : ovrDelta}` : ''}`
                        : ovrDelta !== 0
                        ? `Season OVR trajectory ${ovrDelta > 0 ? `+${ovrDelta}` : ovrDelta}`
                        : 'Neutral pre-season baseline'}
                    </div>
                  </div>
                </div>

                {bd.tags.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    {bd.tags.map((tag) => {
                      const meta = getTagDisplayMeta(tag);
                      return (
                        <span
                          key={tag}
                          className={`rounded border px-2 py-0.5 font-mono text-[10px] font-medium ${meta.cls}`}
                        >
                          {meta.label}
                        </span>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })()}

          {/* Season Stats + Split */}
          <section>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-sm font-semibold text-slate-100">Current Season Stats</h3>
              <div className="flex items-center gap-1 rounded border border-white/10 bg-[#121824] p-0.5 text-[11px]">
                {(
                  [
                    ['total', 'All'],
                    ['league', 'League'],
                    ['domestic_cup', 'Dom. Cup'],
                    ['champions', 'ChCup'],
                    ...(leagueTier === 2 || (s?.second_champions?.apps ?? 0) > 0
                      ? ([['second_champions', '2nd ChCup']] as const)
                      : ([] as const)),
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
              {(role === 'GK'
                ? [
                    ['Apps', activeStats?.apps ?? 0],
                    ['Clean Sheets', activeStats?.clean_sheets ?? 0],
                    ['Saves', activeStats?.saves ?? 0],
                    ['Save %', per90.savePct ? `${per90.savePct}%` : '—'],
                    ['Goals Conceded', activeStats?.goals_conceded ?? 0],
                    ['Avg Rating', avgR > 0 ? avgR.toFixed(2) : '—'],
                  ]
                : role === 'CB'
                ? [
                    ['Apps', activeStats?.apps ?? 0],
                    ['Clean Sheets', activeStats?.clean_sheets ?? 0],
                    ['CS %', `${per90.csPct}%`],
                    ['MOTM', activeStats?.motm ?? 0],
                    ['Goals / Ast', `${activeStats?.goals ?? 0}G / ${activeStats?.assists ?? 0}A`],
                    ['Avg Rating', avgR > 0 ? avgR.toFixed(2) : '—'],
                  ]
                : role === 'FB'
                ? [
                    ['Apps', activeStats?.apps ?? 0],
                    ['Clean Sheets', activeStats?.clean_sheets ?? 0],
                    ['Assists', activeStats?.assists ?? 0],
                    ['Key Passes', activeStats?.key_passes ?? 0],
                    ['MOTM', activeStats?.motm ?? 0],
                    ['Avg Rating', avgR > 0 ? avgR.toFixed(2) : '—'],
                  ]
                : role === 'CDM'
                ? [
                    ['Apps', activeStats?.apps ?? 0],
                    ['Clean Sheets', activeStats?.clean_sheets ?? 0],
                    ['Key Passes', activeStats?.key_passes ?? 0],
                    ['Assists', activeStats?.assists ?? 0],
                    ['MOTM', activeStats?.motm ?? 0],
                    ['Avg Rating', avgR > 0 ? avgR.toFixed(2) : '—'],
                  ]
                : role === 'MID'
                ? [
                    ['Apps', activeStats?.apps ?? 0],
                    ['Assists', activeStats?.assists ?? 0],
                    ['Key Passes', activeStats?.key_passes ?? 0],
                    ['Goals', activeStats?.goals ?? 0],
                    ['MOTM', activeStats?.motm ?? 0],
                    ['Avg Rating', avgR > 0 ? avgR.toFixed(2) : '—'],
                  ]
                : [
                    ['Apps', activeStats?.apps ?? 0],
                    ['Goals', activeStats?.goals ?? 0],
                    ['Assists', activeStats?.assists ?? 0],
                    ['xG', (activeStats?.xg ?? 0).toFixed(1)],
                    ['MOTM', activeStats?.motm ?? 0],
                    ['Avg Rating', avgR > 0 ? avgR.toFixed(2) : '—'],
                  ]
              ).map(([label, val]) => (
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
              {role === 'GK' ? (
                <>
                  <span>MOTM: {activeStats?.motm ?? 0}</span>
                  <span>GA / 90: {per90.gaPer90}</span>
                  <span>Clean Sheet %: {per90.csPct}%</span>
                </>
              ) : role === 'CB' ? (
                <>
                  <span>Key Passes: {activeStats?.key_passes ?? 0}</span>
                  <span>
                    Tackling {player.attributes?.Tackling ?? '—'} · Heading {player.attributes?.Heading ?? '—'}
                  </span>
                </>
              ) : role === 'FB' || role === 'CDM' ? (
                <>
                  <span>Goals: {activeStats?.goals ?? 0}</span>
                  <span>Clean Sheet %: {per90.csPct}%</span>
                  <span>Tackling: {player.attributes?.Tackling ?? '—'}</span>
                </>
              ) : role === 'MID' ? (
                <>
                  <span>xG: {(activeStats?.xg ?? 0).toFixed(1)}</span>
                  <span>Shots: {activeStats?.shots ?? 0}</span>
                </>
              ) : (
                <>
                  <span>Shots: {activeStats?.shots ?? 0}</span>
                  <span>Key Passes: {activeStats?.key_passes ?? 0}</span>
                </>
              )}
              <span>
                Cards: {activeStats?.yellow_cards ?? 0}Y / {activeStats?.red_cards ?? 0}R
              </span>
            </div>

            {compSplit === 'total' && role !== 'GK' && (
              <ShotAndGoalTypeCards
                title={
                  s?.shot_types && Object.keys(s.shot_types).length > 0
                    ? 'Season Shots & Goals by Type (Goals / Attempts)'
                    : 'Season Goal Types'
                }
                goalTypes={s?.goal_types}
                shotTypes={s?.shot_types}
              />
            )}
          </section>

          {/* Per-90 & Finishing Analytics */}
          <section className="border-t border-white/10 pt-4">
            <h3 className="font-display text-sm font-semibold text-slate-100">
              {role === 'GK'
                ? 'Goalkeeping Analytics'
                : role === 'CB' || role === 'FB'
                ? 'Defensive & Per-90 Analytics'
                : 'Per-90 & Efficiency Analytics'}
            </h3>
            <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {(role === 'GK'
                ? [
                    ['Save %', per90.savePct ? `${per90.savePct}%` : '—'],
                    ['GA / 90', per90.gaPer90],
                    ['Clean Sheet %', `${per90.csPct}%`],
                    ['Saves / 90', per90.saves90],
                    ['Clean Sheets', String(per90.cs)],
                    ['Saves', String(per90.saves)],
                    ['MOTM', String(per90.motm)],
                    ['Mins / App', per90.minsPerApp ? `${per90.minsPerApp}'` : '—'],
                  ]
                : role === 'CB' || role === 'FB'
                ? [
                    ['Clean Sheet %', `${per90.csPct}%`],
                    ['Clean Sheets', String(per90.cs)],
                    ['Key Passes / 90', per90.kp90],
                    ['Assists / 90', per90.a90],
                    ['G+A / 90', per90.ga90],
                    ['MOTM', String(per90.motm)],
                    ['Cards / 90', per90.cards90],
                    ['Mins / App', per90.minsPerApp ? `${per90.minsPerApp}'` : '—'],
                  ]
                : role === 'CDM' || role === 'MID'
                ? [
                    ['Assists / 90', per90.a90],
                    ['Key Passes / 90', per90.kp90],
                    ['Goals / 90', per90.g90],
                    ['G+A / 90', per90.ga90],
                    ['xG / 90', per90.xg90],
                    [
                      'G - xG Delta',
                      `${per90.finishingDelta >= 0 ? '+' : ''}${per90.finishingDelta.toFixed(2)}`,
                    ],
                    role === 'CDM' ? ['Clean Sheet %', `${per90.csPct}%`] : ['Shots / 90', per90.shots90],
                    ['Mins / App', per90.minsPerApp ? `${per90.minsPerApp}'` : '—'],
                  ]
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
                  ]
              ).map(([lbl, val]) => (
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

          {/* OVR Trajectory & 5-Year Forecast */}
          <OvrTrajectoryCard
            player={player}
            currentYear={state.meta?.year || 2026}
            forecast={forecast}
          />

          {/* Tactical Fit & Season Form Splits */}
          <section className="border-t border-white/10 pt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-md border border-white/10 bg-[#121824] p-3.5 text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">System Fit ({clubStyle})</span>
                <span className="font-mono font-bold text-amber-400 tabular-nums">
                  {tacticalFit.scorePct}% · {tacticalFit.label}
                </span>
              </div>
              <div className="flex flex-wrap gap-3 text-[11px] font-mono tabular-nums text-slate-300">
                {tacticalFit.keyAttrs.map((ka) => (
                  <span key={ka.attr}>
                    <span className="text-slate-400 font-sans">{ka.attr}:</span> {ka.val}
                  </span>
                ))}
              </div>
            </div>

            <div className="rounded-md border border-white/10 bg-[#121824] p-3.5 text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Season Form &amp; Home/Away</span>
                {seasonFormSplits && (
                  <span className="font-mono text-[11px] text-slate-300 tabular-nums">
                    Peak {seasonFormSplits.bestMatch.rating.toFixed(1)} · Low {seasonFormSplits.worstMatch.rating.toFixed(1)}
                  </span>
                )}
              </div>
              {!seasonFormSplits ? (
                <div className="text-[11px] text-slate-500">
                  Simulate with match database to inspect recent match form and Home/Away splits.
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                  <div className="text-slate-300">
                    {role === 'GK' || role === 'CB'
                      ? `H: ${seasonFormSplits.home.apps}a ${seasonFormSplits.home.cleanSheets}CS (${seasonFormSplits.home.avg.toFixed(2)}) · A: ${seasonFormSplits.away.apps}a ${seasonFormSplits.away.cleanSheets}CS (${seasonFormSplits.away.avg.toFixed(2)})`
                      : role === 'FB' || role === 'CDM'
                      ? `H: ${seasonFormSplits.home.apps}a ${seasonFormSplits.home.cleanSheets}CS/${seasonFormSplits.home.assists}A (${seasonFormSplits.home.avg.toFixed(2)}) · A: ${seasonFormSplits.away.apps}a ${seasonFormSplits.away.cleanSheets}CS/${seasonFormSplits.away.assists}A (${seasonFormSplits.away.avg.toFixed(2)})`
                      : `H: ${seasonFormSplits.home.apps}a ${seasonFormSplits.home.goals}G/${seasonFormSplits.home.assists}A (${seasonFormSplits.home.avg.toFixed(2)}) · A: ${seasonFormSplits.away.apps}a ${seasonFormSplits.away.goals}G/${seasonFormSplits.away.assists}A (${seasonFormSplits.away.avg.toFixed(2)})`}
                  </div>
                  <div className="flex items-center gap-1">
                    {seasonFormSplits.last5.map((m, i) => (
                      <span
                        key={i}
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          m.rating >= 7.8
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : m.rating >= 6.8
                            ? 'bg-amber-500/15 text-amber-300'
                            : 'bg-white/5 text-slate-400'
                        }`}
                      >
                        {m.rating.toFixed(1)}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Season Match Log */}
          <section className="border-t border-white/10 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-sm font-semibold text-slate-100">
                  Season Match Log ({filteredMatchLog.length})
                </h3>
                {hasFriendlyLog && (
                  <div className="inline-flex items-center gap-0.5 rounded border border-white/10 bg-[#121824] p-0.5 text-[11px]">
                    {(
                      [
                        ['ALL', 'All'],
                        ['OFFICIAL', 'Official'],
                        ['FRIENDLIES', 'Friendlies'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setMatchLogScope(id)}
                        className={`rounded px-2 py-0.5 font-medium whitespace-nowrap shrink-0 ${
                          matchLogScope === id
                            ? 'bg-amber-400 text-[#0B0F17] font-semibold'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {filteredMatchLog.length > 0 && (
                <span className="text-[11px] text-slate-400">Click any match to open 2D Pitch</span>
              )}
            </div>

            {!matchesDb ? (
              <p className="mt-2 text-xs text-slate-500">
                Load or simulate with a match database to inspect match-by-match appearances and ratings.
              </p>
            ) : filteredMatchLog.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">
                {matchLog.length > 0
                  ? 'No appearances match the selected competition filter.'
                  : `No rated appearances recorded for this player in ${state.meta.year}.`}
              </p>
            ) : (
              <div className="mt-2 overflow-x-auto rounded-md border border-white/10 bg-[#121824]">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-slate-400">
                      <th className="px-2.5 py-2">Wk</th>
                      <th className="px-3 py-2">Stage</th>
                      <th className="px-2 py-2">Opp</th>
                      <th className="px-2 py-2 text-center">Score</th>
                      <th className="px-2 py-2">Impact</th>
                      <th className="px-3 py-2 text-right">Rtg</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {(showAllMatchLog ? filteredMatchLog : filteredMatchLog.slice(0, 15)).map((item, idx) => (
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
                        <td className="px-2.5 py-2 whitespace-nowrap font-mono text-[11px] font-semibold text-amber-300 tabular-nums">
                          {formatWeekTag(item.calWeek)}
                        </td>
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
                {filteredMatchLog.length > 15 && (
                  <div className="border-t border-white/10 px-3 py-2 text-center">
                    <button
                      type="button"
                      onClick={() => setShowAllMatchLog((prev) => !prev)}
                      className="text-xs font-medium text-amber-400 hover:text-amber-300"
                    >
                      {showAllMatchLog ? 'Show latest 15 matches' : `Show all ${filteredMatchLog.length} matches`}
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>

          {player.career_stats?.loan_spells && player.career_stats.loan_spells.length > 0 && (
            <section className="border-t border-white/10 pt-4">
              <h3 className="font-display text-sm font-semibold text-slate-100">
                Loan Spells History ({player.career_stats.loan_spells.length})
              </h3>
              <div className="mt-2 divide-y divide-white/5 rounded-md border border-white/10 bg-[#121824] px-3 text-xs">
                {player.career_stats.loan_spells.map((ls) => {
                  const wagePct = ls.wageSplitPct <= 1 ? Math.round(ls.wageSplitPct * 100) : Math.round(ls.wageSplitPct);
                  return (
                    <div key={ls.id} className="py-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-semibold text-slate-100">
                          S{ls.season} ({ls.window}) ·{' '}
                          <button
                            type="button"
                            onClick={() => onInspect({ kind: 'club', name: ls.from, league: ls.from_lg })}
                            className="text-sky-400 hover:underline"
                          >
                            {ls.from}
                          </button>{' '}
                          <span className="font-mono text-[10px] text-slate-500">({ls.from_lg})</span> →{' '}
                          <button
                            type="button"
                            onClick={() => onInspect({ kind: 'club', name: ls.to, league: ls.to_lg })}
                            className="text-emerald-300 hover:underline"
                          >
                            {ls.to}
                          </button>{' '}
                          <span className="font-mono text-[10px] text-slate-500">({ls.to_lg})</span>
                        </div>
                        <span className="rounded border border-emerald-400/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
                          {ls.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                        {wagePct}% wage split
                        {ls.loanFeeM > 0 ? ` · Fee $${ls.loanFeeM.toFixed(1)}M` : ' · Free loan'}
                        {ls.optionToBuyM != null ? ` · Option $${ls.optionToBuyM.toFixed(1)}M` : ''}
                        {' · '}
                        {ls.appsAtLoanClub ?? 0} apps · {ls.goalsAtLoanClub ?? 0}G {ls.assistsAtLoanClub ?? 0}A ·{' '}
                        {ls.avgRatingAtLoanClub ? `${ls.avgRatingAtLoanClub.toFixed(2)} avg` : '— avg'} · OVR{' '}
                        {(ls.ovrDelta ?? 0) >= 0 ? `+${ls.ovrDelta ?? 0}` : ls.ovrDelta}
                        {ls.reason ? ` · ${ls.reason}` : ''}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          <PlayerIconicGoalsSection
            playerName={player.name}
            playerId={player.id}
            state={state}
            onInspect={onInspect}
            onUpdateState={onUpdateState}
          />
        </div>
      )}

      {/* SUB-PAGE 2: ATTRIBUTES & RADAR */}
      {tab === 'attributes' && (
        <div className="space-y-5">
          {(() => {
            const pa = player.position_apps;
            const compatApps = pa?.compat ?? 0;
            const recordedPosApps = (pa?.native ?? 0) + (pa?.backup ?? 0) + (pa?.club_trained ?? 0) + compatApps;
            const totalCareerApps = careerWithSeason(player).apps;
            const emergencyApps = Math.max(0, totalCareerApps - recordedPosApps);
            const nativeWingPair = NATURAL_WING_PAIR[player.position];
            const nativeAdj = ADJACENT_ROLE_MAP[player.position] || [];
            const nativeExtraLabels = Array.from(new Set([nativeWingPair, ...nativeAdj].filter(Boolean) as string[]));
            const backupWingPair = player.backup_position ? NATURAL_WING_PAIR[player.backup_position] : undefined;
            const backupAdj = player.backup_position ? ADJACENT_ROLE_MAP[player.backup_position] || [] : [];
            const backupExtraLabels = Array.from(new Set([backupWingPair, ...backupAdj].filter(Boolean) as string[]));
            const slotEntries = Object.entries(pa?.by_slot || {}).sort((a, b) => b[1] - a[1]);
            return (
              <div className="space-y-2">
                <div className={`grid grid-cols-1 gap-3 text-xs ${compatApps > 0 ? 'sm:grid-cols-4' : 'sm:grid-cols-3'}`}>
                  <div className="rounded-md border border-white/10 bg-[#121824] p-3">
                    <div className="text-[11px] text-slate-400">
                      Native Role (100% Instinct){nativeExtraLabels.length > 0 ? ` · incl. ${nativeExtraLabels.join('/')}` : ''}
                    </div>
                    <div className="mt-1 font-mono text-sm font-bold text-amber-400 tabular-nums">
                      {player.position} · {pa?.native ?? 0} apps
                    </div>
                  </div>
                  <div className="rounded-md border border-white/10 bg-[#121824] p-3">
                    <div className="text-[11px] text-slate-400">
                      Backup Role (Decays if unused){backupExtraLabels.length > 0 ? ` · incl. ${backupExtraLabels.join('/')}` : ''}
                    </div>
                    <div className="mt-1 font-mono text-sm font-bold text-sky-300 tabular-nums">
                      {player.backup_position
                        ? `${player.backup_position} · Skill ${Math.round(player.backup_skill ?? 65)} · ${pa?.backup ?? 0} apps`
                        : 'Unassigned'}
                    </div>
                  </div>
                  <div className="rounded-md border border-white/10 bg-[#121824] p-3">
                    <div className="text-[11px] text-slate-400">Club-Trained Role (Coach Drilled)</div>
                    <div className="mt-1 font-mono text-sm font-bold text-emerald-300 tabular-nums">
                      {player.club_trained_position && !isRedundantClubTrainedRole(player, player.club_trained_position)
                        ? `${player.club_trained_position} · Skill ${Math.round(player.club_trained_skill ?? 45)} · ${pa?.club_trained ?? 0} apps`
                        : 'None'}
                    </div>
                    {player.club_trained_position && !isRedundantClubTrainedRole(player, player.club_trained_position) && trainedByInfo && (
                      <div className="mt-1 text-[11px] text-slate-400">
                        Trained by{' '}
                        {trainedByInfo.clickable ? (
                          <button
                            type="button"
                            onClick={() => onInspect({ kind: 'club', name: trainedByInfo.name, league: trainedByInfo.league! })}
                            className="font-medium text-emerald-300 hover:text-emerald-200 underline decoration-emerald-400/40 underline-offset-2"
                          >
                            {trainedByInfo.name}
                          </button>
                        ) : (
                          <span className="font-medium text-slate-300">{trainedByInfo.name}</span>
                        )}
                        {trainedByInfo.season ? (
                          <span className="font-mono text-slate-500"> ({trainedByInfo.season})</span>
                        ) : null}
                      </div>
                    )}
                  </div>
                  {compatApps > 0 && (
                    <div className="rounded-md border border-white/10 bg-[#121824] p-3">
                      <div className="text-[11px] text-slate-400">Adapted / Compat Slots</div>
                      <div className="mt-1 font-mono text-sm font-bold text-violet-300 tabular-nums">
                        {compatApps} apps
                      </div>
                    </div>
                  )}
                </div>
                {(slotEntries.length > 0 || emergencyApps > 0) && (
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                    {slotEntries.length > 0 && (
                      <span>
                        Slots played:{' '}
                        <span className="font-mono text-slate-200 tabular-nums">
                          {slotEntries.map(([s, cnt]) => `${s} (${cnt})`).join(' · ')}
                        </span>
                      </span>
                    )}
                    {emergencyApps > 0 && (
                      <span>
                        Out-of-position / emergency appearances:{' '}
                        <span className="font-mono text-slate-200 tabular-nums">{emergencyApps}</span>
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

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

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 border-t border-white/10 pt-4 text-xs">
            <div className="rounded-md border border-white/10 bg-[#121824] p-3.5">
              <div className="font-semibold text-emerald-400">Signature Strengths</div>
              <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 font-mono tabular-nums">
                {strengthsWeaknesses.strengths.map((st) => (
                  <span key={st.label} className="text-slate-200">
                    <span className="font-sans text-slate-400">{st.label}:</span>{' '}
                    <strong className="text-emerald-400">{st.val}</strong>
                  </span>
                ))}
              </div>
            </div>
            <div className="rounded-md border border-white/10 bg-[#121824] p-3.5">
              <div className="font-semibold text-amber-400">Development Priorities</div>
              <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 font-mono tabular-nums">
                {strengthsWeaknesses.weaknesses.map((wk) => (
                  <span key={wk.label} className="text-slate-200">
                    <span className="font-sans text-slate-400">{wk.label}:</span>{' '}
                    <strong className="text-amber-300">{wk.val}</strong>
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Positional Role Suitability Matrix */}
          {(() => {
            const a = player.attributes;
            if (!a) return null;
            const roleDefs: Array<{
              key: string;
              label: string;
              matches: (pos: string) => boolean;
              attrScore: number;
            }> = [
              {
                key: 'GK',
                label: 'Goalkeeper',
                matches: (p) => p === 'GK',
                attrScore: 0.42 * (a.Goalkeeping ?? 25) + 0.38 * (a.Reflexes ?? 25) + 0.2 * (a.Positioning ?? 50),
              },
              {
                key: 'CB',
                label: 'Center Back',
                matches: (p) => p === 'CB',
                attrScore:
                  0.38 * (a.Tackling ?? 50) +
                  0.24 * (a.Positioning ?? 50) +
                  0.16 * (a.Strength ?? 50) +
                  0.12 * (a.Pace ?? 50) +
                  0.1 * (a.Passing ?? 50),
              },
              {
                key: 'FB',
                label: 'Fullback',
                matches: (p) => p === 'LB' || p === 'RB' || p === 'LWB' || p === 'RWB',
                attrScore:
                  0.26 * (a.Tackling ?? 50) +
                  0.22 * (a.Pace ?? 50) +
                  0.2 * (a.Stamina ?? 50) +
                  0.17 * (a.Passing ?? 50) +
                  0.15 * (a.Workrate ?? 50),
              },
              {
                key: 'CDM',
                label: 'Holding Mid',
                matches: (p) => p === 'CDM',
                attrScore:
                  0.28 * (a.Tackling ?? 50) +
                  0.24 * (a.Positioning ?? 50) +
                  0.22 * (a.Passing ?? 50) +
                  0.16 * (a.Workrate ?? 50) +
                  0.1 * (a.Stamina ?? 50),
              },
              {
                key: 'CM',
                label: 'Central Mid',
                matches: (p) => p === 'CM',
                attrScore:
                  0.28 * (a.Passing ?? 50) +
                  0.22 * (a.Workrate ?? 50) +
                  0.2 * (a.Dribbling ?? 50) +
                  0.15 * (a.Stamina ?? 50) +
                  0.15 * (a.Off_the_Ball ?? 50),
              },
              {
                key: 'CAM',
                label: 'Playmaker',
                matches: (p) => p === 'CAM' || p === 'AMC',
                attrScore:
                  0.3 * (a.Passing ?? 50) +
                  0.26 * (a.Dribbling ?? 50) +
                  0.2 * (a.Off_the_Ball ?? 50) +
                  0.14 * (a.Finishing ?? 50) +
                  0.1 * (a.Technique ?? 50),
              },
              {
                key: 'W',
                label: 'Wide Attack',
                matches: (p) => p === 'LW' || p === 'RW' || p === 'LM' || p === 'RM',
                attrScore:
                  0.28 * (a.Pace ?? 50) +
                  0.26 * (a.Dribbling ?? 50) +
                  0.2 * (a.Off_the_Ball ?? 50) +
                  0.14 * (a.Finishing ?? 50) +
                  0.12 * (a.Passing ?? 50),
              },
              {
                key: 'ST',
                label: 'Striker',
                matches: (p) => p === 'ST' || p === 'CF',
                attrScore:
                  0.36 * (a.Finishing ?? 50) +
                  0.26 * (a.Off_the_Ball ?? 50) +
                  0.16 * (a.Pace ?? 50) +
                  0.12 * (a.Dribbling ?? 50) +
                  0.1 * (a.Positioning ?? 50),
              },
            ];

            return (
              <section className="rounded-lg border border-white/10 bg-[#121824] p-4 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
                  <h3 className="font-display text-sm font-semibold text-slate-100">
                    Positional Role Suitability
                  </h3>
                  <span className="text-[11px] text-slate-400">
                    Computed from live attributes &amp; 3-position tactical familiarity
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {roleDefs.map((rd) => {
                    const isNative = rd.matches(player.position);
                    const isBackup = Boolean(player.backup_position && rd.matches(player.backup_position));
                    const isTrained = Boolean(
                      player.club_trained_position && rd.matches(player.club_trained_position)
                    );
                    const famMult = isNative
                      ? 1
                      : isBackup
                      ? Math.max(0.75, Math.min(0.98, 0.72 + ((player.backup_skill ?? 65) / 100) * 0.25))
                      : isTrained
                      ? Math.max(0.65, Math.min(0.95, 0.62 + ((player.club_trained_skill ?? 45) / 100) * 0.3))
                      : player.position === 'GK' || rd.key === 'GK'
                      ? 0.4
                      : 0.64;
                    const effFit = Math.max(15, Math.min(99, Math.round(rd.attrScore * famMult)));
                    const famText = isNative
                      ? 'Native 100%'
                      : isBackup
                      ? `Backup · ${Math.round(player.backup_skill ?? 65)}`
                      : isTrained
                      ? `Trained · ${Math.round(player.club_trained_skill ?? 45)}`
                      : 'Out of pos';
                    const tone = isNative
                      ? 'border-amber-400/40 bg-amber-400/10 text-amber-300'
                      : isBackup
                      ? 'border-sky-400/35 bg-sky-400/10 text-sky-300'
                      : isTrained
                      ? 'border-emerald-400/35 bg-emerald-400/10 text-emerald-300'
                      : 'border-white/10 bg-[#0B0F17]/60 text-slate-400';
                    return (
                      <div key={rd.key} className={`rounded border p-2.5 ${tone}`}>
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-mono font-bold text-slate-100">{rd.key}</span>
                          <span className="font-mono text-sm font-bold tabular-nums">{effFit}</span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-300 truncate">{rd.label}</div>
                        <div className="mt-1 font-mono text-[10px] opacity-90">{famText}</div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })()}

          {/* Club Retraining & Intensive Development Drill Studio */}
          <section className="rounded-lg border border-purple-500/30 bg-[#121824] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-100 flex items-center gap-2">
                  <span>Club Retraining &amp; Intensive Drill Studio</span>
                  <span className="rounded bg-purple-500/20 px-1.5 py-0.5 font-mono text-[10px] text-purple-300">
                    Gen-10 Training Studio
                  </span>
                </h3>
                <p className="text-[11px] text-slate-400">
                  Assign club-trained tactical roles with coaching synergy or conduct specialized attribute micro-drills
                </p>
              </div>
              <div className="font-mono text-xs text-slate-300 tabular-nums">
                Current Instincts: Native <strong className="text-amber-400">{player.position}</strong>
                {player.backup_position && (
                  <> · Backup <strong className="text-sky-300">{player.backup_position}</strong></>
                )}
                {player.club_trained_position && !isRedundantClubTrainedRole(player, player.club_trained_position) && (
                  <>
                    {' '}· Trained <strong className="text-emerald-300">{player.club_trained_position}</strong>
                    {trainedByInfo ? <span className="text-slate-400"> ({trainedByInfo.name})</span> : null}
                  </>
                )}
              </div>
            </div>

            {drillMessage && (
              <div
                className={`rounded-md border px-3 py-2 text-xs flex items-center justify-between ${
                  drillMessage.tone === 'success'
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                    : 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                }`}
              >
                <div className="flex items-center gap-2">
                  {drillMessage.tone === 'success' ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  ) : (
                    <Shield className="h-4 w-4 shrink-0 text-rose-400" />
                  )}
                  <span>{drillMessage.text}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setDrillMessage(null)}
                  className="text-slate-400 hover:text-white text-xs ml-2"
                >
                  Dismiss
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
              {/* Module 1: Club-Trained Role Retraining */}
              <div className="rounded-md border border-white/10 bg-[#0B0F17]/70 p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                    <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Assign Club-Trained Position</span>
                  </span>
                  <span className="font-mono text-[11px] text-emerald-400 tabular-nums">
                    {player.club_trained_position && !isRedundantClubTrainedRole(player, player.club_trained_position)
                      ? `Active: ${player.club_trained_position} (${Math.round(player.club_trained_skill ?? 45)} skl${trainedByInfo ? ` · ${trainedByInfo.name}` : ''})`
                      : 'Unassigned'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400">
                  Player learns a customized secondary role. Note: if not played regularly in match fixtures, club-trained instinct gradually decays.
                </p>
                <div className="flex items-center gap-2">
                  <select
                    value={selectedTrainedPos}
                    onChange={(e) => setSelectedTrainedPos(e.target.value)}
                    disabled={validClubTrainedOptions.length === 0}
                    className="flex-1 rounded border border-white/15 bg-[#121824] px-2.5 py-1 text-xs text-slate-200 disabled:opacity-50"
                  >
                    {validClubTrainedOptions.length === 0 ? (
                      <option value="">No eligible outfield retraining roles</option>
                    ) : (
                      validClubTrainedOptions.map((p) => (
                        <option key={p} value={p}>
                          {p} (Target Role)
                        </option>
                      ))
                    )}
                  </select>
                  <button
                    type="button"
                    onClick={() => handleAssignClubTrainedPosition(selectedTrainedPos)}
                    disabled={!onUpdateState || !selectedTrainedPos || validClubTrainedOptions.length === 0}
                    className="rounded bg-emerald-600 hover:bg-emerald-500 px-3 py-1 text-xs font-medium text-white transition-colors disabled:opacity-50 shrink-0 cursor-pointer"
                  >
                    Drill Role
                  </button>
                </div>
                {/* Coaching synergy helper */}
                {clubCoaches.length > 0 && (
                  <div className="text-[10px] text-slate-500 font-mono">
                    Club staff: {clubCoaches.map((c) => `${c.name} (${(c.specialties || []).join('/')} ${c.rating})`).join(' · ')}
                  </div>
                )}
              </div>

              {/* Module 2: Intensive Focus Drill */}
              <div className="rounded-md border border-white/10 bg-[#0B0F17]/70 p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                    <Zap className="h-3.5 w-3.5 text-amber-400" />
                    <span>Specialized Attribute Drill</span>
                  </span>
                  <span className="font-mono text-[11px] text-amber-400 tabular-nums">
                    Current: {player.attributes?.[selectedDrillAttr] ?? 60}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400">
                  Target key functional match-engine attributes: Positioning, Workrate, Off the Ball, Reflexes, or Stamina (+1, +2 for U23).
                </p>
                <div className="flex items-center gap-2">
                  <select
                    value={selectedDrillAttr}
                    onChange={(e) => setSelectedDrillAttr(e.target.value as any)}
                    className="flex-1 rounded border border-white/15 bg-[#121824] px-2.5 py-1 text-xs text-slate-200"
                  >
                    <option value="Positioning">Positioning (Tactical defensive shape)</option>
                    <option value="Workrate">Workrate (Motor &amp; pressing engine)</option>
                    <option value="Off_the_Ball">Off the Ball (Attacking runs into space)</option>
                    <option value="Reflexes">Reflexes (Reaction speed &amp; agility)</option>
                    <option value="Stamina">Stamina (90-min physical endurance)</option>
                    <option value="Moral">Moral (Confidence &amp; mental form)</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => handleRunIntensiveDrill(selectedDrillAttr)}
                    disabled={!onUpdateState}
                    className="rounded bg-amber-600 hover:bg-amber-500 px-3 py-1 text-xs font-medium text-white transition-colors disabled:opacity-50 shrink-0 cursor-pointer"
                  >
                    Run Drill
                  </button>
                </div>
                <div className="text-[10px] text-slate-500 font-mono">
                  Age {player.age}yo · {player.age <= 23 ? 'Eligible for +2 youth growth acceleration' : 'Senior regimen (+1 boost)'}
                </div>
              </div>
            </div>
          </section>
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
              {(role === 'GK'
                ? [
                    ['Seasons', combinedCareer.seasons],
                    ['Apps', combinedCareer.apps],
                    ['Starts', combinedCareer.starts || 0],
                    ['Clean Sheets', combinedCareer.clean_sheets || 0],
                    ['Saves', combinedCareer.saves || 0],
                    ['MOTM', combinedCareer.motm],
                  ]
                : role === 'CB' || role === 'FB' || role === 'CDM'
                ? [
                    ['Seasons', combinedCareer.seasons],
                    ['Apps', combinedCareer.apps],
                    ['Clean Sheets', combinedCareer.clean_sheets || 0],
                    ['Assists', combinedCareer.assists],
                    ['Goals', combinedCareer.goals],
                    ['MOTM', combinedCareer.motm],
                  ]
                : role === 'MID'
                ? [
                    ['Seasons', combinedCareer.seasons],
                    ['Apps', combinedCareer.apps],
                    ['Assists', combinedCareer.assists],
                    ['Goals', combinedCareer.goals],
                    ['Starts', combinedCareer.starts || 0],
                    ['MOTM', combinedCareer.motm],
                  ]
                : [
                    ['Seasons', combinedCareer.seasons],
                    ['Apps', combinedCareer.apps],
                    ['Starts', combinedCareer.starts || 0],
                    ['Goals', combinedCareer.goals],
                    ['Assists', combinedCareer.assists],
                    ['MOTM', combinedCareer.motm],
                  ]
              ).map(([label, val]) => (
                <div key={String(label)} className="rounded border border-white/10 bg-[#121824] p-2.5">
                  <div className="text-[11px] text-slate-400">{label}</div>
                  <div className="mt-1 font-mono text-sm font-bold text-slate-100 tabular-nums">{val}</div>
                </div>
              ))}
            </div>

            <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4 text-xs">
              {(role === 'GK'
                ? [
                    [
                      'Career CS %',
                      combinedCareer.apps > 0
                        ? `${(((combinedCareer.clean_sheets || 0) / combinedCareer.apps) * 100).toFixed(1)}%`
                        : '0.0%',
                    ],
                    [
                      'Saves / App',
                      combinedCareer.apps > 0
                        ? ((combinedCareer.saves || 0) / combinedCareer.apps).toFixed(2)
                        : '0.00',
                    ],
                    ['ChCup Apps / Titles', `${combinedCareer.champions_cup_apps || 0} / ${combinedCareer.champions_cup_wins || 0}`],
                    ["Ballon d'Or Wins", String(combinedCareer.ballon_dor_wins || 0)],
                  ]
                : role === 'CB' || role === 'FB' || role === 'CDM'
                ? [
                    [
                      'Career CS %',
                      combinedCareer.apps > 0
                        ? `${(((combinedCareer.clean_sheets || 0) / combinedCareer.apps) * 100).toFixed(1)}%`
                        : '0.0%',
                    ],
                    ['Career G + A', String((combinedCareer.goals || 0) + (combinedCareer.assists || 0))],
                    ['ChCup Apps / Titles', `${combinedCareer.champions_cup_apps || 0} / ${combinedCareer.champions_cup_wins || 0}`],
                    ["Ballon d'Or Wins", String(combinedCareer.ballon_dor_wins || 0)],
                  ]
                : [
                    ['Career xG', (combinedCareer.xg || 0).toFixed(2)],
                    ['Career Minutes', (combinedCareer.minutes || 0).toLocaleString()],
                    ['ChCup Apps / Titles', `${combinedCareer.champions_cup_apps || 0} / ${combinedCareer.champions_cup_wins || 0}`],
                    ["Ballon d'Or Wins", String(combinedCareer.ballon_dor_wins || 0)],
                  ]
              ).map(([lbl, val]) => (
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

            <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4 text-xs">
              {[
                {
                  lbl: 'Captain Seasons',
                  val: combinedCareer.captain_seasons || 0,
                  tone: (combinedCareer.captain_seasons || 0) > 0 ? 'text-amber-300' : 'text-slate-100',
                },
                {
                  lbl: 'Golden Boy Wins',
                  val: combinedCareer.golden_boy_wins || 0,
                  tone: (combinedCareer.golden_boy_wins || 0) > 0 ? 'text-emerald-400' : 'text-slate-100',
                },
                {
                  lbl: 'World TOTS Selections',
                  val: combinedCareer.tots_selections || 0,
                  tone: (combinedCareer.tots_selections || 0) > 0 ? 'text-sky-300' : 'text-slate-100',
                },
                {
                  lbl: 'Puskás Awards',
                  val: combinedCareer.puskas_wins || 0,
                  tone: (combinedCareer.puskas_wins || 0) > 0 ? 'text-amber-400' : 'text-slate-100',
                },
              ].map((item) => (
                <div key={item.lbl} className="rounded border border-white/10 bg-[#121824] p-2.5">
                  <div className="text-[11px] text-slate-400">{item.lbl}</div>
                  <div className={`mt-0.5 font-mono text-xs font-bold tabular-nums ${item.tone}`}>
                    {item.val}
                  </div>
                </div>
              ))}
            </div>

            {(() => {
              const hist = player.career_stats?.season_history || [];
              let t1S = 0;
              let t1A = 0;
              let t1G = 0;
              let t2S = 0;
              let t2A = 0;
              let t2G = 0;
              for (const sh of hist) {
                const t = sh.league_tier ?? getLeagueTier(sh.league, state.players?.[sh.league]);
                if (t === 2) {
                  t2S++;
                  t2A += sh.apps || 0;
                  t2G += sh.goals || 0;
                } else {
                  t1S++;
                  t1A += sh.apps || 0;
                  t1G += sh.goals || 0;
                }
              }
              return (
                <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-3 text-xs">
                  <div className="rounded border border-white/10 bg-[#121824] p-2.5">
                    <div className="text-[11px] text-amber-300/90">Tier 1 Experience</div>
                    <div className="mt-0.5 font-mono font-bold text-slate-100 tabular-nums">
                      {t1S} seasons · {t1A} apps · {t1G}G
                    </div>
                  </div>
                  <div className="rounded border border-white/10 bg-[#121824] p-2.5">
                    <div className="text-[11px] text-sky-300/90">Tier 2 Experience</div>
                    <div className="mt-0.5 font-mono font-bold text-slate-100 tabular-nums">
                      {t2S} seasons · {t2A} apps · {t2G}G
                    </div>
                  </div>
                  <div className="rounded border border-white/10 bg-[#121824] p-2.5">
                    <div className="text-[11px] text-slate-400">2nd ChCup Apps / Titles</div>
                    <div className="mt-0.5 font-mono font-bold text-slate-100 tabular-nums">
                      {combinedCareer.second_champions_cup_apps || 0} / {combinedCareer.second_champions_cup_wins || 0}
                    </div>
                  </div>
                  <div className="rounded border border-white/10 bg-[#121824] p-2.5">
                    <div className="text-[11px] text-amber-400/90">Domestic Cup Titles</div>
                    <div className="mt-0.5 font-mono font-bold text-slate-100 tabular-nums">
                      {combinedCareer.domestic_cup_wins || 0}
                    </div>
                  </div>
                </div>
              );
            })()}
            {role !== 'GK' && (
              <ShotAndGoalTypeCards
                title={
                  combinedCareer.shot_types && Object.keys(combinedCareer.shot_types).length > 0
                    ? 'Career Shots & Goals by Type (Goals / Attempts)'
                    : 'Career Goal Types'
                }
                goalTypes={combinedCareer.goal_types}
                shotTypes={combinedCareer.shot_types}
              />
            )}
          </section>

          <BestSeasonsAndLogSection
            history={player.career_stats?.season_history}
            position={player.position}
            state={state}
            clubDivisionHistory={state.players?.[league]?.clubs?.[club]?.division_history}
            onInspectClub={(cName, lg) => onInspect({ kind: 'club', name: cName, league: lg })}
          />

          {/* All-Time Universe Standings */}
          <section className="border-t border-white/10 pt-4">
            <h3 className="font-display text-sm font-semibold text-slate-100">
              All-Time Universe Standing (of {careerRanks.totalPool} active + retired)
            </h3>
            <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {(role === 'GK'
                ? [
                    ['Career Clean Sheets Rank', careerRanks.cleanSheetsRank],
                    ['Career Saves Rank', careerRanks.savesRank],
                    ['Career Apps Rank', careerRanks.appsRank],
                    ['Career MOTM Rank', careerRanks.motmRank],
                  ]
                : role === 'CB' || role === 'FB' || role === 'CDM'
                ? [
                    ['Career Clean Sheets Rank', careerRanks.cleanSheetsRank],
                    ['Career Assists Rank', careerRanks.assistsRank],
                    ['Career Apps Rank', careerRanks.appsRank],
                    ['Career MOTM Rank', careerRanks.motmRank],
                  ]
                : role === 'MID'
                ? [
                    ['Career Assists Rank', careerRanks.assistsRank],
                    ['Career Goals Rank', careerRanks.goalsRank],
                    ['Career Apps Rank', careerRanks.appsRank],
                    ['Career MOTM Rank', careerRanks.motmRank],
                  ]
                : [
                    ['Career Goals Rank', careerRanks.goalsRank],
                    ['Career Assists Rank', careerRanks.assistsRank],
                    ['Career Apps Rank', careerRanks.appsRank],
                    ['Career MOTM Rank', careerRanks.motmRank],
                  ]
              ).map(([lbl, rnk]) => (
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

          {/* Contract & Financial Terms */}
          <section className="border-t border-white/10 pt-4">
            <h3 className="font-display text-sm font-semibold text-slate-100">
              Contract &amp; Financial Terms
            </h3>
            <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
              {[
                { label: 'Market Value', val: formatMarketValue(player.market_value), cls: 'text-amber-400' },
                {
                  label: 'Weekly Wage',
                  val: player.weekly_wage !== undefined ? `$${player.weekly_wage}K/wk` : '—',
                  cls: 'text-emerald-400',
                },
                {
                  label: 'Annual Cost',
                  val:
                    player.weekly_wage !== undefined
                      ? `$${((player.weekly_wage * 52) / 1000).toFixed(2)}M/yr`
                      : '—',
                  cls: 'text-slate-100',
                },
                {
                  label: 'Contract Expiry',
                  val: `${player.contract_years_remaining} ${player.contract_years_remaining === 1 ? 'year' : 'years'}`,
                  cls: player.contract_years_remaining <= 1 ? 'text-red-400' : 'text-slate-100',
                },
                {
                  label: 'Release Clause',
                  val: player.release_clause ? `$${player.release_clause.toFixed(1)}M` : 'None',
                  cls: 'text-sky-400',
                },
              ].map((card) => (
                <div key={card.label} className="rounded border border-white/10 bg-[#121824] p-2.5">
                  <div className="text-[11px] text-slate-400">{card.label}</div>
                  <div className={`mt-0.5 font-mono text-xs font-bold tabular-nums ${card.cls}`}>
                    {card.val}
                  </div>
                </div>
              ))}
            </div>
            {(() => {
              const bd = getPlayerValuationSignal(player).breakdown;
              return (
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded border border-white/10 bg-[#0B0F17] px-3 py-2 text-[11px] text-slate-400">
                  <span>
                    Dynamic Valuation Formula: Base{' '}
                    <span className="font-mono font-semibold text-slate-200">
                      {formatMarketValue(bd.baseValue)}
                    </span>
                  </span>
                  <span className="font-mono tabular-nums text-slate-300">
                    Form {bd.formMultiplier.toFixed(2)}x · Contract {bd.contractMultiplier.toFixed(2)}x · Momentum{' '}
                    {bd.momentumMultiplier.toFixed(2)}x
                  </span>
                </div>
              );
            })()}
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
                {player.career_stats.transfers.map((t, i) => {
                  const isRelease = Boolean(t.kind === 'release' || t.to === 'Free Agency');
                  const isFree = Boolean(t.is_free_agent || t.fee_paid === 0);
                  const feeLabel = isRelease
                    ? 'Released to Free Agency'
                    : isFree
                    ? 'Free Transfer (Bosman)'
                    : t.fee_paid !== undefined
                    ? `Fee ${formatMarketValue(t.fee_paid * 1_000_000)}`
                    : `Val ${formatMarketValue(t.market_value_at_transfer)}`;
                  const fromFA = t.from === 'Free Agency' || t.from_lg === 'FA';
                  const toFA = t.to === 'Free Agency' || t.to_lg === 'FA';
                  const fromTier = fromFA ? undefined : t.from_tier ?? getLeagueTier(t.from_lg, state.players?.[t.from_lg]);
                  const toTier = toFA ? undefined : t.to_tier ?? getLeagueTier(t.to_lg, state.players?.[t.to_lg]);
                  return (
                    <div key={i} className="py-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-semibold text-slate-100">
                          {t.season} ({t.window || 'Summer'}) ·{' '}
                          {fromFA ? (
                            <span className="text-slate-300">Free Agency</span>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => onInspect({ kind: 'club', name: t.from, league: t.from_lg })}
                                className="text-sky-400 hover:underline"
                              >
                                {t.from}
                              </button>{' '}
                              <span className="font-mono text-[10px] text-slate-500">({t.from_lg} · T{fromTier})</span>
                            </>
                          )}{' '}
                          →{' '}
                          {toFA ? (
                            <span className="text-slate-300">Free Agency</span>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => onInspect({ kind: 'club', name: t.to, league: t.to_lg })}
                                className="text-amber-400 hover:underline"
                              >
                                {t.to}
                              </button>{' '}
                              <span className="font-mono text-[10px] text-slate-500">({t.to_lg} · T{toTier})</span>
                            </>
                          )}
                          {fromTier && toTier && fromTier !== toTier && (
                            <span
                              className={`ml-1.5 font-mono text-[10px] ${
                                fromTier > toTier ? 'text-emerald-400' : 'text-rose-400'
                              }`}
                            >
                              {fromTier > toTier ? '↑ Step Up' : '↓ Tier 1→2'}
                            </span>
                          )}
                        </div>
                        <span
                          className={`font-mono tabular-nums ${
                            isRelease ? 'text-slate-400' : isFree ? 'text-emerald-400 font-semibold' : 'text-amber-400'
                          }`}
                        >
                          {feeLabel}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                        Age {t.age_at_transfer} · OVR {t.overall_at_transfer}
                        {t.wage_agreed !== undefined && !isRelease ? ` · Wage $${t.wage_agreed}K/wk` : ''} · Prev season:{' '}
                        {t.prev_goals}G {t.prev_assists}A ({t.prev_rating?.toFixed?.(2) ?? '—'} rtg)
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Career Loan Spells History */}
          {player.career_stats?.loan_spells && player.career_stats.loan_spells.length > 0 && (
            <section className="border-t border-white/10 pt-4">
              <h3 className="font-display text-sm font-semibold text-slate-100">
                Loan Spells History ({player.career_stats.loan_spells.length})
              </h3>
              <div className="mt-2 divide-y divide-white/5 rounded-md border border-white/10 bg-[#121824] px-3 text-xs">
                {player.career_stats.loan_spells.map((ls) => {
                  const wagePct = ls.wageSplitPct <= 1 ? Math.round(ls.wageSplitPct * 100) : Math.round(ls.wageSplitPct);
                  return (
                    <div key={ls.id} className="py-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-semibold text-slate-100">
                          S{ls.season} ({ls.window}) ·{' '}
                          <button
                            type="button"
                            onClick={() => onInspect({ kind: 'club', name: ls.from, league: ls.from_lg })}
                            className="text-sky-400 hover:underline"
                          >
                            {ls.from}
                          </button>{' '}
                          <span className="font-mono text-[10px] text-slate-500">({ls.from_lg})</span> →{' '}
                          <button
                            type="button"
                            onClick={() => onInspect({ kind: 'club', name: ls.to, league: ls.to_lg })}
                            className="text-emerald-300 hover:underline"
                          >
                            {ls.to}
                          </button>{' '}
                          <span className="font-mono text-[10px] text-slate-500">({ls.to_lg})</span>
                        </div>
                        <span className="rounded border border-emerald-400/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
                          {ls.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                        {wagePct}% wage split
                        {ls.loanFeeM > 0 ? ` · Fee $${ls.loanFeeM.toFixed(1)}M` : ' · Free loan'}
                        {ls.optionToBuyM != null ? ` · Option $${ls.optionToBuyM.toFixed(1)}M` : ''}
                        {' · '}
                        {ls.appsAtLoanClub ?? 0} apps · {ls.goalsAtLoanClub ?? 0}G {ls.assistsAtLoanClub ?? 0}A ·{' '}
                        {ls.avgRatingAtLoanClub ? `${ls.avgRatingAtLoanClub.toFixed(2)} avg` : '— avg'} · OVR{' '}
                        {(ls.ovrDelta ?? 0) >= 0 ? `+${ls.ovrDelta ?? 0}` : ls.ovrDelta}
                        {ls.reason ? ` · ${ls.reason}` : ''}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          <PlayerIconicGoalsSection
            playerName={player.name}
            playerId={player.id}
            extraGoals={player.iconic_goals}
            state={state}
            onInspect={onInspect}
            onUpdateState={onUpdateState}
          />

          {/* Season Injury Log */}
          {player.season_stats.injury_log?.length > 0 && (
            <section className="border-t border-white/10 pt-4">
              <h3 className="font-display text-sm font-semibold text-slate-100">
                Season Injury Log ({player.season_stats.injury_log.length})
              </h3>
              <div className="mt-2 divide-y divide-white/5 rounded-md border border-white/10 bg-[#121824] px-3 text-xs">
                {player.season_stats.injury_log.map((inj, i) => (
                  <div key={i} className="flex items-center justify-between gap-2 py-2">
                    <div className="min-w-0">
                      <span className="text-slate-300">{inj.competition}</span>
                      {inj.career_ending && (
                        <span className="ml-2 rounded border border-red-500/40 bg-red-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-red-300">
                          CAREER-ENDING
                        </span>
                      )}
                      {inj.diagnosis && (
                        <span className="ml-1.5 text-[11px] text-red-300/90">
                          ({inj.diagnosis})
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-red-400 tabular-nums shrink-0">
                      {inj.career_ending ? 'Career Over' : `${inj.weeks} weeks`}
                    </span>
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
              <div className="text-[11px] text-slate-400">
                League {player.position} {positionalCompare.roleStatLabel}
              </div>
              <div className="mt-1 font-mono text-lg font-bold text-slate-100 tabular-nums">
                #{positionalCompare.lgRoleStatRank}{' '}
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
                    {role === 'GK' ? (
                      <>
                        <th className="px-2 py-2 text-right">CS</th>
                        <th className="px-2 py-2 text-right">Sv</th>
                      </>
                    ) : role === 'CB' || role === 'FB' || role === 'CDM' ? (
                      <>
                        <th className="px-2 py-2 text-right">CS</th>
                        <th className="px-2 py-2 text-right">A</th>
                        <th className="px-2 py-2 text-right">G</th>
                      </>
                    ) : role === 'MID' ? (
                      <>
                        <th className="px-2 py-2 text-right">A</th>
                        <th className="px-2 py-2 text-right">KP</th>
                        <th className="px-2 py-2 text-right">G</th>
                      </>
                    ) : (
                      <>
                        <th className="px-2 py-2 text-right">G</th>
                        <th className="px-2 py-2 text-right">A</th>
                      </>
                    )}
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
                        {role === 'GK' ? (
                          <>
                            <td className="px-2 py-2 text-right font-mono tabular-nums text-emerald-300">
                              {tm.season_stats?.clean_sheets || 0}
                            </td>
                            <td className="px-2 py-2 text-right font-mono tabular-nums text-sky-300">
                              {tm.season_stats?.saves || 0}
                            </td>
                          </>
                        ) : role === 'CB' || role === 'FB' || role === 'CDM' ? (
                          <>
                            <td className="px-2 py-2 text-right font-mono tabular-nums text-emerald-300">
                              {tm.season_stats?.clean_sheets || 0}
                            </td>
                            <td className="px-2 py-2 text-right font-mono tabular-nums">
                              {tm.season_stats?.assists || 0}
                            </td>
                            <td className="px-2 py-2 text-right font-mono tabular-nums">
                              {tm.season_stats?.goals || 0}
                            </td>
                          </>
                        ) : role === 'MID' ? (
                          <>
                            <td className="px-2 py-2 text-right font-mono tabular-nums text-sky-300">
                              {tm.season_stats?.assists || 0}
                            </td>
                            <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-300">
                              {tm.season_stats?.key_passes || 0}
                            </td>
                            <td className="px-2 py-2 text-right font-mono tabular-nums">
                              {tm.season_stats?.goals || 0}
                            </td>
                          </>
                        ) : (
                          <>
                            <td className="px-2 py-2 text-right font-mono tabular-nums">{tm.season_stats?.goals || 0}</td>
                            <td className="px-2 py-2 text-right font-mono tabular-nums">
                              {tm.season_stats?.assists || 0}
                            </td>
                          </>
                        )}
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
                    {role === 'GK' ? (
                      <>
                        <th className="px-2 py-2 text-right">CS</th>
                        <th className="px-2 py-2 text-right">Sv</th>
                      </>
                    ) : role === 'CB' || role === 'FB' || role === 'CDM' ? (
                      <>
                        <th className="px-2 py-2 text-right">CS</th>
                        <th className="px-2 py-2 text-right">A</th>
                        <th className="px-2 py-2 text-right">G</th>
                      </>
                    ) : role === 'MID' ? (
                      <>
                        <th className="px-2 py-2 text-right">A</th>
                        <th className="px-2 py-2 text-right">KP</th>
                        <th className="px-2 py-2 text-right">G</th>
                      </>
                    ) : (
                      <>
                        <th className="px-2 py-2 text-right">G</th>
                        <th className="px-2 py-2 text-right">A</th>
                      </>
                    )}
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
                        {role === 'GK' ? (
                          <>
                            <td className="px-2 py-2 text-right font-mono tabular-nums text-emerald-300">
                              {entry.player.season_stats?.clean_sheets || 0}
                            </td>
                            <td className="px-2 py-2 text-right font-mono tabular-nums text-sky-300">
                              {entry.player.season_stats?.saves || 0}
                            </td>
                          </>
                        ) : role === 'CB' || role === 'FB' || role === 'CDM' ? (
                          <>
                            <td className="px-2 py-2 text-right font-mono tabular-nums text-emerald-300">
                              {entry.player.season_stats?.clean_sheets || 0}
                            </td>
                            <td className="px-2 py-2 text-right font-mono tabular-nums">
                              {entry.player.season_stats?.assists || 0}
                            </td>
                            <td className="px-2 py-2 text-right font-mono tabular-nums">
                              {entry.player.season_stats?.goals || 0}
                            </td>
                          </>
                        ) : role === 'MID' ? (
                          <>
                            <td className="px-2 py-2 text-right font-mono tabular-nums text-sky-300">
                              {entry.player.season_stats?.assists || 0}
                            </td>
                            <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-300">
                              {entry.player.season_stats?.key_passes || 0}
                            </td>
                            <td className="px-2 py-2 text-right font-mono tabular-nums">
                              {entry.player.season_stats?.goals || 0}
                            </td>
                          </>
                        ) : (
                          <>
                            <td className="px-2 py-2 text-right font-mono tabular-nums">
                              {entry.player.season_stats?.goals || 0}
                            </td>
                            <td className="px-2 py-2 text-right font-mono tabular-nums">
                              {entry.player.season_stats?.assists || 0}
                            </td>
                          </>
                        )}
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

      {/* SUB-PAGE 5: INTERNATIONAL */}
      {tab === 'international' && (
        <PlayerInternationalTab
          playerName={player.name}
          playerId={player.id}
          position={player.position}
          nationName={normalizedNation}
          isRetiredPlayer={false}
          internationalRetired={Boolean(player.internationalRetired)}
          internationalRetiredYear={player.internationalRetiredYear}
          careerIntl={player.internationalStats}
          seasonIntl={player.seasonInternationalStats}
          attributes={player.attributes}
          forecast={forecast}
          state={state}
          matchesDb={matchesDb}
          onInspect={onInspect}
        />
      )}
    </div>
  );
}

function PlayerInternationalTab({
  playerName,
  playerId,
  position,
  nationName,
  isRetiredPlayer,
  internationalRetired,
  internationalRetiredYear,
  careerIntl,
  seasonIntl,
  attributes,
  forecast,
  state,
  matchesDb,
  onInspect,
}: {
  playerName: string;
  playerId?: string;
  position: string;
  nationName: string;
  isRetiredPlayer: boolean;
  internationalRetired: boolean;
  internationalRetiredYear?: number;
  careerIntl?: CareerInternationalStats;
  seasonIntl?: SeasonInternationalStats;
  attributes?: Record<string, number>;
  forecast?: PlayerOvrForecast;
  state: StateFile;
  matchesDb?: MatchesDatabase | null;
  onInspect: (t: InspectorTarget) => void;
}) {
  const nationObj = state.nations?.[nationName];
  const inCurrentSquad = Boolean(
    nationObj?.current_squad_ids?.some((id) => id === playerId || id === playerName)
  );
  const role = getRoleBucket(position);
  const caps = careerIntl?.caps || 0;
  const starts = careerIntl?.starts || 0;
  const subApps = Math.max(0, caps - starts);
  const goals = careerIntl?.goals || 0;
  const assists = careerIntl?.assists || 0;
  const cs = careerIntl?.clean_sheets || 0;
  const saves = careerIntl?.saves || 0;
  const goalsConceded = careerIntl?.goals_conceded || 0;
  const keyPasses = careerIntl?.key_passes || 0;
  const shots = careerIntl?.shots || 0;
  const xg = careerIntl?.xg || 0;
  const motm = careerIntl?.motm || 0;
  const minutes = careerIntl?.minutes || 0;
  const yellowCards = careerIntl?.yellow_cards || 0;
  const redCards = careerIntl?.red_cards || 0;
  const wcApps = careerIntl?.world_cup_apps || 0;
  const wcGoals = careerIntl?.world_cup_goals || 0;
  const avgRating =
    careerIntl && (careerIntl.rating_count || 0) > 0
      ? (careerIntl.rating_sum / careerIntl.rating_count).toFixed(2)
      : '—';

  const intlPer90 = useMemo(() => {
    const mins = minutes;
    const g90 = mins > 0 ? ((goals / mins) * 90).toFixed(2) : '—';
    const a90 = mins > 0 ? ((assists / mins) * 90).toFixed(2) : '—';
    const kp90 = mins > 0 ? ((keyPasses / mins) * 90).toFixed(2) : '—';
    const ga90 = mins > 0 ? (((goals + assists) / mins) * 90).toFixed(2) : '—';
    const xg90 = mins > 0 ? ((xg / mins) * 90).toFixed(2) : '—';
    const shots90 = mins > 0 ? ((shots / mins) * 90).toFixed(2) : '—';
    const saves90 = mins > 0 ? ((saves / mins) * 90).toFixed(2) : '—';
    const gaPer90 = mins > 0 ? ((goalsConceded / mins) * 90).toFixed(2) : '—';
    const cards90 = mins > 0 ? (((yellowCards + redCards * 2) / mins) * 90).toFixed(2) : '—';
    const savePct =
      saves + goalsConceded > 0
        ? ((saves / (saves + goalsConceded)) * 100).toFixed(1)
        : null;
    const csPct = caps > 0 ? ((cs / caps) * 100).toFixed(1) : '0.0';
    const finishingDelta = goals - xg;
    const minsPerApp = caps > 0 && mins > 0 ? Math.round(mins / caps) : 0;
    const minPerGoal = goals > 0 && mins > 0 ? Math.round(mins / goals) : 0;
    return {
      mins,
      g90,
      a90,
      kp90,
      ga90,
      xg90,
      shots90,
      saves90,
      gaPer90,
      cards90,
      savePct,
      csPct,
      finishingDelta,
      minsPerApp,
      minPerGoal,
    };
  }, [minutes, goals, assists, keyPasses, xg, shots, saves, goalsConceded, yellowCards, redCards, caps, cs]);

  const callUps = useMemo(
    () => [...(careerIntl?.call_up_history || [])].sort((a, b) => b.year - a.year),
    [careerIntl]
  );
  const seasonIntlMatches = useMemo(
    () => scanSeasonInternationalMatches(matchesDb || null, playerName, 'player'),
    [matchesDb, playerName]
  );

  const statusHeadline = isRetiredPlayer
    ? internationalRetired
      ? `Retired from International Duty${internationalRetiredYear ? ` (${internationalRetiredYear})` : ''}`
      : caps > 0
      ? `Former ${nationName} International`
      : `Uncapped · ${nationName}`
    : internationalRetired
    ? `Retired from International Duty${internationalRetiredYear ? ` (${internationalRetiredYear})` : ''} · Active for Club`
    : caps === 0
    ? `Uncapped · Eligible for ${nationName}`
    : inCurrentSquad
    ? `Active Senior Squad · ${nationName}`
    : `Capped International · ${nationName}`;

  const debutYear = callUps.length ? callUps[callUps.length - 1].year : '—';

  return (
    <div className="space-y-5">
      {/* Status Banner */}
      <div className="rounded-lg border border-white/10 bg-[#121824] p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <NationFlag nation={nationName} size="lg" />
          <div>
            <div className="text-sm font-semibold text-slate-100">{statusHeadline}</div>
            <div className="mt-0.5 text-xs text-slate-400">
              National Eligibility:{' '}
              <button
                type="button"
                onClick={() => onInspect({ kind: 'nation', name: nationName })}
                className="font-medium text-amber-400 hover:underline"
              >
                {nationName} ({getNationCode(nationName)})
              </button>
              {nationObj && (
                <span className="ml-2 font-mono text-slate-400">
                  · FIFA #{nationObj.world_rank} · {nationObj.confederation}
                </span>
              )}
            </div>
          </div>
        </div>

        {!isRetiredPlayer && forecast && (
          <div className="text-right text-xs">
            <div className="text-slate-400">{forecast.internationalStatusSummary}</div>
            {!internationalRetired && forecast.projectedIntlRetirementAge && (
              <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                Est. Intl Retirement ~age {forecast.projectedIntlRetirementAge} · Next yr risk{' '}
                {forecast.intlRetireChanceNextPct}%
              </div>
            )}
          </div>
        )}
      </div>

      {/* Career International Stats (Role-Highlighted like Overview) */}
      <section>
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <h3 className="font-display text-sm font-semibold text-slate-100">
            Senior International Totals
          </h3>
          <span className="font-mono text-[11px] text-slate-400">
            {position} · {role === 'GK' ? 'Goalkeeper' : role === 'CB' ? 'Centre-Back' : role === 'FB' ? 'Full-Back' : role === 'CDM' ? 'Defensive Mid' : role === 'MID' ? 'Midfielder' : 'Attacker'} Profile
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
          {(role === 'GK'
            ? [
                ['Caps', String(caps)],
                ['Clean Sheets', String(cs)],
                ['Saves', String(saves)],
                ['Save %', intlPer90.savePct ? `${intlPer90.savePct}%` : '—'],
                ['Goals Conceded', String(goalsConceded)],
                ['Avg Rating', avgRating],
              ]
            : role === 'CB'
            ? [
                ['Caps', String(caps)],
                ['Clean Sheets', String(cs)],
                ['CS %', `${intlPer90.csPct}%`],
                ['MOTM', String(motm)],
                ['Goals / Ast', `${goals}G / ${assists}A`],
                ['Avg Rating', avgRating],
              ]
            : role === 'FB'
            ? [
                ['Caps', String(caps)],
                ['Clean Sheets', String(cs)],
                ['Assists', String(assists)],
                ['Key Passes', String(keyPasses)],
                ['MOTM', String(motm)],
                ['Avg Rating', avgRating],
              ]
            : role === 'CDM'
            ? [
                ['Caps', String(caps)],
                ['Clean Sheets', String(cs)],
                ['Key Passes', String(keyPasses)],
                ['Assists', String(assists)],
                ['MOTM', String(motm)],
                ['Avg Rating', avgRating],
              ]
            : role === 'MID'
            ? [
                ['Caps', String(caps)],
                ['Assists', String(assists)],
                ['Key Passes', String(keyPasses)],
                ['Goals', String(goals)],
                ['MOTM', String(motm)],
                ['Avg Rating', avgRating],
              ]
            : [
                ['Caps', String(caps)],
                ['Goals', String(goals)],
                ['Assists', String(assists)],
                ['xG', xg.toFixed(1)],
                ['MOTM', String(motm)],
                ['Avg Rating', avgRating],
              ]
          ).map(([lbl, val]) => (
            <div key={lbl} className="rounded border border-white/10 bg-[#121824] p-2.5">
              <div className="text-[11px] text-slate-400">{lbl}</div>
              <div className="mt-1 font-mono text-sm font-bold text-slate-100 tabular-nums">{val}</div>
            </div>
          ))}
        </div>

        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-400 font-mono tabular-nums">
          <span>Starts/Sub: {starts} / {subApps}</span>
          <span>Minutes: {minutes.toLocaleString()}</span>
          {role === 'GK' ? (
            <>
              <span>MOTM: {motm}</span>
              <span>GA / 90: {intlPer90.gaPer90}</span>
              <span>Clean Sheet %: {intlPer90.csPct}%</span>
            </>
          ) : role === 'CB' ? (
            <>
              <span>Key Passes: {keyPasses}</span>
              {attributes && (
                <span>
                  Tackling {attributes.Tackling ?? '—'} · Heading {attributes.Heading ?? '—'}
                </span>
              )}
            </>
          ) : role === 'FB' || role === 'CDM' ? (
            <>
              <span>Goals: {goals}</span>
              <span>Clean Sheet %: {intlPer90.csPct}%</span>
              {attributes && <span>Tackling: {attributes.Tackling ?? '—'}</span>}
            </>
          ) : role === 'MID' ? (
            <>
              <span>xG: {xg.toFixed(1)}</span>
              <span>Shots: {shots}</span>
            </>
          ) : (
            <>
              <span>Shots: {shots}</span>
              <span>Key Passes: {keyPasses}</span>
            </>
          )}
          <span>Cards: {yellowCards}Y / {redCards}R</span>
        </div>

        <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4 text-xs">
          <div className="rounded border border-white/10 bg-[#121824] px-3 py-2 flex items-center justify-between">
            <span className="text-slate-400">World Cup Apps</span>
            <span className="font-mono font-bold text-amber-400 tabular-nums">{wcApps}</span>
          </div>
          {role === 'GK' ? (
            <div className="rounded border border-white/10 bg-[#121824] px-3 py-2 flex items-center justify-between">
              <span className="text-slate-400">Saves / 90</span>
              <span className="font-mono font-bold text-sky-300 tabular-nums">{intlPer90.saves90}</span>
            </div>
          ) : role === 'CB' || role === 'FB' || role === 'CDM' ? (
            <div className="rounded border border-white/10 bg-[#121824] px-3 py-2 flex items-center justify-between">
              <span className="text-slate-400">Clean Sheets</span>
              <span className="font-mono font-bold text-emerald-300 tabular-nums">{cs}</span>
            </div>
          ) : (
            <div className="rounded border border-white/10 bg-[#121824] px-3 py-2 flex items-center justify-between">
              <span className="text-slate-400">World Cup Goals</span>
              <span className="font-mono font-bold text-amber-300 tabular-nums">{wcGoals}</span>
            </div>
          )}
          <div className="rounded border border-white/10 bg-[#121824] px-3 py-2 flex items-center justify-between">
            <span className="text-slate-400">
              {role === 'GK' ? 'GA / 90' : role === 'FWD' ? 'Goals / 90' : 'Key Passes'}
            </span>
            <span className="font-mono font-bold text-slate-200 tabular-nums">
              {role === 'GK' ? intlPer90.gaPer90 : role === 'FWD' ? intlPer90.g90 : keyPasses}
            </span>
          </div>
          <div className="rounded border border-white/10 bg-[#121824] px-3 py-2 flex items-center justify-between">
            <span className="text-slate-400">Debut Year</span>
            <span className="font-mono font-bold text-sky-400 tabular-nums">{debutYear}</span>
          </div>
        </div>
      </section>

      {/* International Per-90 & Role Analytics */}
      {caps > 0 && (
        <section className="border-t border-white/10 pt-4">
          <h3 className="font-display text-sm font-semibold text-slate-100">
            {role === 'GK'
              ? 'International Goalkeeping Analytics'
              : role === 'CB' || role === 'FB'
              ? 'International Defensive & Per-90 Analytics'
              : 'International Per-90 & Efficiency Analytics'}
          </h3>
          <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {(role === 'GK'
              ? [
                  ['Save %', intlPer90.savePct ? `${intlPer90.savePct}%` : '—'],
                  ['GA / 90', intlPer90.gaPer90],
                  ['Clean Sheet %', `${intlPer90.csPct}%`],
                  ['Saves / 90', intlPer90.saves90],
                  ['Clean Sheets', String(cs)],
                  ['Saves', String(saves)],
                  ['MOTM', String(motm)],
                  ['Mins / Cap', intlPer90.minsPerApp ? `${intlPer90.minsPerApp}'` : '—'],
                ]
              : role === 'CB' || role === 'FB'
              ? [
                  ['Clean Sheet %', `${intlPer90.csPct}%`],
                  ['Clean Sheets', String(cs)],
                  ['Key Passes / 90', intlPer90.kp90],
                  ['Assists / 90', intlPer90.a90],
                  ['G+A / 90', intlPer90.ga90],
                  ['MOTM', String(motm)],
                  ['Cards / 90', intlPer90.cards90],
                  ['Mins / Cap', intlPer90.minsPerApp ? `${intlPer90.minsPerApp}'` : '—'],
                ]
              : role === 'CDM' || role === 'MID'
              ? [
                  ['Assists / 90', intlPer90.a90],
                  ['Key Passes / 90', intlPer90.kp90],
                  ['Goals / 90', intlPer90.g90],
                  ['G+A / 90', intlPer90.ga90],
                  ['xG / 90', intlPer90.xg90],
                  [
                    'G - xG Delta',
                    minutes > 0
                      ? `${intlPer90.finishingDelta >= 0 ? '+' : ''}${intlPer90.finishingDelta.toFixed(2)}`
                      : '—',
                  ],
                  role === 'CDM' ? ['Clean Sheet %', `${intlPer90.csPct}%`] : ['Shots / 90', intlPer90.shots90],
                  ['Mins / Cap', intlPer90.minsPerApp ? `${intlPer90.minsPerApp}'` : '—'],
                ]
              : [
                  ['Goals / 90', intlPer90.g90],
                  ['Assists / 90', intlPer90.a90],
                  ['xG / 90', intlPer90.xg90],
                  [
                    'G - xG Delta',
                    minutes > 0
                      ? `${intlPer90.finishingDelta >= 0 ? '+' : ''}${intlPer90.finishingDelta.toFixed(2)}`
                      : '—',
                  ],
                  ['G+A / 90', intlPer90.ga90],
                  ['Shots / 90', intlPer90.shots90],
                  ['Key Passes / 90', intlPer90.kp90],
                  ['Mins / Goal', intlPer90.minPerGoal ? `${intlPer90.minPerGoal}'` : '—'],
                ]
            ).map(([lbl, val]) => (
              <div key={lbl} className="rounded border border-white/10 bg-[#121824] p-3">
                <div className="text-[11px] text-slate-400">{lbl}</div>
                <div
                  className={`mt-1 font-mono text-sm font-bold tabular-nums ${
                    lbl === 'G - xG Delta' && minutes > 0
                      ? intlPer90.finishingDelta > 0
                        ? 'text-emerald-400'
                        : intlPer90.finishingDelta < 0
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
      )}

      {/* International Trophy Cabinet */}
      <section className="border-t border-white/10 pt-4">
        <div className="flex items-center gap-2 mb-2.5">
          <Trophy className="h-3.5 w-3.5 text-amber-400" />
          <h3 className="font-display text-sm font-semibold text-slate-100">
            International Trophy Cabinet
          </h3>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {[
            ['World Cup Titles', careerIntl?.world_cup_wins || 0, 'text-amber-400'],
            ['Nations League Titles', careerIntl?.nations_league_wins || 0, 'text-sky-400'],
            ['Allover League Titles', careerIntl?.allover_league_wins || 0, 'text-emerald-400'],
            ['Total Int\'l Trophies', careerIntl?.tournament_trophies || 0, 'text-slate-100'],
          ].map(([lbl, val, tone]) => (
            <div key={String(lbl)} className="rounded border border-white/10 bg-[#121824] p-3 text-center">
              <div className="text-[11px] text-slate-400">{lbl}</div>
              <div className={`mt-1 font-mono text-lg font-bold tabular-nums ${tone}`}>{val}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Current Season International Split */}
      {seasonIntl && seasonIntl.apps > 0 && (
        <section className="border-t border-white/10 pt-4">
          <h3 className="font-display text-sm font-semibold text-slate-100 mb-2.5">
            Season {state.meta.year} International Competition Split
          </h3>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {(
              [
                ['World Cup', seasonIntl.world_cup],
                ['European Nations League', seasonIntl.nations_league],
                ['Allover World League', seasonIntl.allover_league],
              ] as const
            ).map(([compName, block]) => {
              const avgR =
                (block.rating_count ?? 0) > 0
                  ? ((block.rating_sum ?? 0) / (block.rating_count ?? 1)).toFixed(2)
                  : '—';
              const summaryLine =
                role === 'GK'
                  ? `${block.apps} apps · ${block.clean_sheets ?? 0}CS · ${block.saves ?? 0}Sv · ${block.goals_conceded ?? 0}GA · Avg ${avgR}`
                  : role === 'CB' || role === 'FB' || role === 'CDM'
                  ? `${block.apps} apps · ${block.clean_sheets ?? 0}CS · ${block.assists}A · ${block.key_passes ?? 0}KP · Avg ${avgR}`
                  : role === 'MID'
                  ? `${block.apps} apps · ${block.assists}A · ${block.key_passes ?? 0}KP · ${block.goals}G · Avg ${avgR}`
                  : `${block.apps} apps · ${block.goals}G · ${block.assists}A · ${(block.xg ?? 0).toFixed(1)}xG · Avg ${avgR}`;
              return (
                <div key={compName} className="rounded border border-white/10 bg-[#121824] p-3 text-xs">
                  <div className="font-medium text-slate-200">{compName}</div>
                  <div className="mt-1 font-mono text-slate-400 tabular-nums">
                    {summaryLine}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Season International Match Log */}
      {seasonIntlMatches.length > 0 && (
        <section className="border-t border-white/10 pt-4">
          <div className="flex items-center gap-2 mb-2.5">
            <Calendar className="h-3.5 w-3.5 text-sky-400" />
            <h3 className="font-display text-sm font-semibold text-slate-100">
              Season {state.meta.year} International Match Log ({seasonIntlMatches.length})
            </h3>
          </div>
          <div className="divide-y divide-white/5 rounded-md border border-white/10 bg-[#121824]">
            {seasonIntlMatches.map((row, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() =>
                  onInspect({
                    kind: 'match',
                    match: row.match,
                    title: `${row.compLabel} · ${row.stage}`,
                    subtitle: `${row.year}`,
                  })
                }
                className="flex w-full items-center justify-between px-3.5 py-2.5 text-xs hover:bg-white/[0.04]"
              >
                <div className="truncate text-left">
                  <span className="font-mono text-[10px] font-semibold text-amber-300 mr-2">
                    {formatWeekTag(row.match, { competition: row.compLabel, stage: row.stage })}
                  </span>
                  <span className="text-slate-400 mr-2">
                    {row.compLabel} · {row.stage}
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-100">
                    <NationFlag nation={row.match.h} size="xs" />
                    <span>{row.match.h}</span>
                    <span className="font-mono text-amber-300">{row.match.sc}</span>
                    <NationFlag nation={row.match.a} size="xs" />
                    <span>{row.match.a}</span>
                  </span>
                </div>
                <div className="flex items-center gap-2.5 font-mono shrink-0 ml-2 tabular-nums">
                  {(row.goals || 0) > 0 && <span className="text-amber-400">{row.goals}G</span>}
                  {(row.assists || 0) > 0 && <span className="text-sky-400">{row.assists}A</span>}
                  {row.rating !== undefined && (
                    <span className="font-bold text-emerald-400">{row.rating.toFixed(2)}</span>
                  )}
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Tournament Call-Up History */}
      <section className="border-t border-white/10 pt-4">
        <div className="flex items-center gap-2 mb-2.5">
          <Flag className="h-3.5 w-3.5 text-amber-400" />
          <h3 className="font-display text-sm font-semibold text-slate-100">
            International Call-Up &amp; Tournament History ({callUps.length})
          </h3>
        </div>
        {callUps.length === 0 ? (
          <p className="text-xs text-slate-500">
            {caps === 0
              ? `No senior national team call-ups recorded yet for ${playerName}.`
              : 'Historical call-up breakdown unavailable for legacy records.'}
          </p>
        ) : (
          <div className="overflow-x-auto rounded-md border border-white/10 bg-[#121824]">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-white/10 text-left text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-2 px-3">Year</th>
                  <th className="py-2 px-3">Tournament</th>
                  <th className="py-2 px-3 text-right">Apps</th>
                  <th className="py-2 px-3 text-right">Goals</th>
                  <th className="py-2 px-3 text-right">Assists</th>
                  <th className="py-2 px-3 text-right">Avg Rating</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {callUps.map((cu, idx) => (
                  <tr key={`${cu.year}-${cu.tournament}-${idx}`} className="hover:bg-white/[0.03]">
                    <td className="py-2 px-3 font-mono text-slate-300 tabular-nums">{cu.year}</td>
                    <td className="py-2 px-3 text-slate-100">{cu.tournament}</td>
                    <td className="py-2 px-3 text-right font-mono text-slate-200 tabular-nums">
                      {cu.apps}
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-amber-400 tabular-nums">
                      {cu.goals}
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-sky-400 tabular-nums">
                      {cu.assists}
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-emerald-400 tabular-nums">
                      {cu.avg_rating > 0 ? cu.avg_rating.toFixed(2) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export function RetiredPlayerDetailBody({
  player,
  state,
  onInspect,
  onCompareH2H,
  onUpdateState,
}: RetiredPlayerDetailProps) {
  const [tab, setTab] = useState<RetiredPlayerTab>('summary');
  const role = getRoleBucket(player.position);
  const c = player.career_stats;
  const posRanks = useMemo(
    () => getPlayerPositionalRanks(state, player.name, player.position, true),
    [state, player.name, player.position]
  );

  const rates = useMemo(() => {
    const apps = c.apps || 0;
    const seasons = c.seasons || 0;
    const cs = c.clean_sheets || 0;
    const saves = c.saves || 0;
    return {
      goalsPerApp: apps > 0 ? (c.goals / apps).toFixed(2) : '0.00',
      assistsPerApp: apps > 0 ? (c.assists / apps).toFixed(2) : '0.00',
      gaPerApp: apps > 0 ? ((c.goals + c.assists) / apps).toFixed(2) : '0.00',
      appsPerSeason: seasons > 0 ? (apps / seasons).toFixed(1) : '0.0',
      minPerGoal: c.goals > 0 ? Math.round(c.minutes / c.goals) : null,
      csPct: apps > 0 ? ((cs / apps) * 100).toFixed(1) : '0.0',
      savesPerApp: apps > 0 ? (saves / apps).toFixed(2) : '0.00',
      motmPct: apps > 0 ? ((c.motm / apps) * 100).toFixed(1) : '0.0',
    };
  }, [c]);

  const legacyData = useMemo(() => {
    const pool: Array<{
      name: string;
      goals: number;
      assists: number;
      apps: number;
      motm: number;
      cleanSheets: number;
      saves: number;
      bdor: number;
    }> = [];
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
            cleanSheets: cc.clean_sheets || 0,
            saves: cc.saves || 0,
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
        cleanSheets: rp.career_stats?.clean_sheets || 0,
        saves: rp.career_stats?.saves || 0,
        bdor: rp.career_stats?.ballon_dor_wins || 0,
      });
    }

    const rankOf = (key: 'goals' | 'assists' | 'apps' | 'motm' | 'cleanSheets' | 'saves' | 'bdor') => {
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
      cleanSheetsRank: rankOf('cleanSheets'),
      savesRank: rankOf('saves'),
      bdorRank: rankOf('bdor'),
      recordsHeld,
    };
  }, [state, player.name]);

  const peakOvr = Math.max(
    player.peak_overall ?? 0,
    player.overall_at_retirement,
    ...(c.season_history || []).map((sh) => sh.overall)
  );

  const normalizedNation = normalizeNationality(
    player.nationality,
    player.league_at_retirement,
    player.id || player.name
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-100">{player.name}</h2>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
            <span>Retired {player.retired_year} at age {player.age_at_retirement} · Last club:</span>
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
            </button>
            {(() => {
              const retTier = getLeagueTier(
                player.league_at_retirement,
                state.players?.[player.league_at_retirement]
              );
              return state.players?.[player.league_at_retirement] ? (
                <button
                  type="button"
                  onClick={() => onInspect({ kind: 'league', code: player.league_at_retirement })}
                  className="font-mono text-sky-400 hover:underline"
                >
                  ({player.league_at_retirement} · T{retTier})
                </button>
              ) : (
                <span>
                  ({player.league_at_retirement} · T{retTier})
                </span>
              );
            })()}
            <span>· {player.position} ·</span>
            <button
              type="button"
              onClick={() => onInspect({ kind: 'nation', name: normalizedNation })}
              className="inline-flex items-center gap-1.5 text-emerald-400 hover:underline font-medium"
            >
              <NationFlag nation={normalizedNation} size="xs" />
              <span>{normalizedNation}</span>
            </button>
            <span className="font-mono text-[11px] text-slate-500">
              ({player.internationalStats?.caps || 0} caps)
            </span>
          </div>
          {player.peak_club && (
            <div className="mt-1 text-[11px] text-slate-400">
              Peak Era: <span className="text-slate-200 font-medium">{player.peak_club}</span>
              {player.peak_overall_year ? ` (${player.peak_overall_year})` : ''}
            </div>
          )}
          {(player.retirement_reason || player.retirement_detail) && (() => {
            const badge = formatRetirementReasonBadge(player.retirement_reason);
            return (
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px]">
                <span className={`rounded border px-2 py-0.5 font-medium ${badge.cls}`}>
                  {badge.label}
                </span>
                {player.retirement_detail && (
                  <span className="text-slate-400">{player.retirement_detail}</span>
                )}
              </div>
            );
          })()}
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
      <div className="flex flex-wrap items-center gap-1 rounded-lg border border-white/10 bg-[#121824] p-1 w-fit">
        {(
          [
            ['summary', 'Career Summary'],
            ['international', `International (${player.internationalStats?.caps || 0})`],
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
            {(role === 'GK'
              ? [
                  ['Seasons', c.seasons],
                  ['Apps', c.apps],
                  ['Starts', c.starts || 0],
                  ['Clean Sheets', c.clean_sheets || 0],
                  ['Saves', c.saves || 0],
                  ['MOTM', c.motm],
                ]
              : role === 'CB' || role === 'FB' || role === 'CDM'
              ? [
                  ['Seasons', c.seasons],
                  ['Apps', c.apps],
                  ['Clean Sheets', c.clean_sheets || 0],
                  ['Assists', c.assists],
                  ['Goals', c.goals],
                  ['MOTM', c.motm],
                ]
              : role === 'MID'
              ? [
                  ['Seasons', c.seasons],
                  ['Apps', c.apps],
                  ['Assists', c.assists],
                  ['Goals', c.goals],
                  ['Starts', c.starts || 0],
                  ['MOTM', c.motm],
                ]
              : [
                  ['Seasons', c.seasons],
                  ['Apps', c.apps],
                  ['Starts', c.starts || 0],
                  ['Goals', c.goals],
                  ['Assists', c.assists],
                  ['MOTM', c.motm],
                ]
            ).map(([label, val]) => (
              <div key={String(label)} className="rounded border border-white/10 bg-[#121824] p-2.5">
                <div className="text-[11px] text-slate-400">{label}</div>
                <div className="mt-1 font-mono text-sm font-bold text-slate-100 tabular-nums">{val}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            {(role === 'GK'
              ? [
                  ['Clean Sheet %', `${rates.csPct}%`],
                  ['Saves / App', rates.savesPerApp],
                  ['Total Minutes', c.minutes.toLocaleString()],
                  ['ChCup Apps / Wins', `${c.champions_cup_apps || 0} / ${c.champions_cup_wins || 0}`],
                  ["Ballon d'Or Wins", String(c.ballon_dor_wins || 0)],
                ]
              : role === 'CB' || role === 'FB' || role === 'CDM'
              ? [
                  ['Clean Sheet %', `${rates.csPct}%`],
                  ['Career G + A', String((c.goals || 0) + (c.assists || 0))],
                  ['Starts', String(c.starts || 0)],
                  ['ChCup Apps / Wins', `${c.champions_cup_apps || 0} / ${c.champions_cup_wins || 0}`],
                  ["Ballon d'Or Wins", String(c.ballon_dor_wins || 0)],
                ]
              : [
                  ['Career xG', (c.xg || 0).toFixed(2)],
                  ['Career G + A', String((c.goals || 0) + (c.assists || 0))],
                  ['Total Minutes', c.minutes.toLocaleString()],
                  ['ChCup Apps / Wins', `${c.champions_cup_apps || 0} / ${c.champions_cup_wins || 0}`],
                  ["Ballon d'Or Wins", String(c.ballon_dor_wins || 0)],
                ]
            ).map(([lbl, val]) => (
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

          {(() => {
            const hist = c.season_history || [];
            let t1S = 0;
            let t1A = 0;
            let t1G = 0;
            let t2S = 0;
            let t2A = 0;
            let t2G = 0;
            for (const sh of hist) {
              const t = sh.league_tier ?? getLeagueTier(sh.league, state.players?.[sh.league]);
              if (t === 2) {
                t2S++;
                t2A += sh.apps || 0;
                t2G += sh.goals || 0;
              } else {
                t1S++;
                t1A += sh.apps || 0;
                t1G += sh.goals || 0;
              }
            }
            return (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 text-xs">
                <div className="rounded border border-white/10 bg-[#121824] p-2.5">
                  <div className="text-[11px] text-amber-300/90">Tier 1 Experience</div>
                  <div className="mt-0.5 font-mono font-bold text-slate-100 tabular-nums">
                    {t1S} seasons · {t1A} apps · {t1G}G
                  </div>
                </div>
                <div className="rounded border border-white/10 bg-[#121824] p-2.5">
                  <div className="text-[11px] text-sky-300/90">Tier 2 Experience</div>
                  <div className="mt-0.5 font-mono font-bold text-slate-100 tabular-nums">
                    {t2S} seasons · {t2A} apps · {t2G}G
                  </div>
                </div>
                <div className="rounded border border-white/10 bg-[#121824] p-2.5">
                  <div className="text-[11px] text-slate-400">2nd ChCup Apps / Titles</div>
                  <div className="mt-0.5 font-mono font-bold text-slate-100 tabular-nums">
                    {c.second_champions_cup_apps || 0} / {c.second_champions_cup_wins || 0}
                  </div>
                </div>
                <div className="rounded border border-white/10 bg-[#121824] p-2.5">
                  <div className="text-[11px] text-amber-400/90">Domestic Cup Titles</div>
                  <div className="mt-0.5 font-mono font-bold text-slate-100 tabular-nums">
                    {c.domestic_cup_wins || 0}
                  </div>
                </div>
                <div className="rounded border border-white/10 bg-[#121824] p-2.5">
                  <div className="text-[11px] text-amber-300/90">Puskás Awards</div>
                  <div className="mt-0.5 font-mono font-bold text-amber-400 tabular-nums">
                    {c.puskas_wins || 0}
                  </div>
                </div>
              </div>
            );
          })()}

          {role !== 'GK' && (
            <ShotAndGoalTypeCards
              title={
                c.shot_types && Object.keys(c.shot_types).length > 0
                  ? 'Career Shots & Goals by Type (Goals / Attempts)'
                  : 'Career Goal Types'
              }
              goalTypes={c.goal_types}
              shotTypes={c.shot_types}
            />
          )}

          <section className="border-t border-white/10 pt-4">
            <h3 className="font-display text-sm font-semibold text-slate-100">Career Longevity &amp; Efficiency</h3>
            <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {(role === 'GK'
                ? [
                    ['Clean Sheet %', `${rates.csPct}%`],
                    ['Saves / App', rates.savesPerApp],
                    ['Apps / Season', rates.appsPerSeason],
                    ['MOTM Rate', `${rates.motmPct}%`],
                  ]
                : role === 'CB' || role === 'FB' || role === 'CDM'
                ? [
                    ['Clean Sheet %', `${rates.csPct}%`],
                    ['Assists / App', rates.assistsPerApp],
                    ['(G + A) / App', rates.gaPerApp],
                    ['Apps / Season', rates.appsPerSeason],
                  ]
                : role === 'MID'
                ? [
                    ['Assists / App', rates.assistsPerApp],
                    ['Goals / App', rates.goalsPerApp],
                    ['(G + A) / App', rates.gaPerApp],
                    ['Apps / Season', rates.appsPerSeason],
                  ]
                : [
                    ['Goals / App', rates.goalsPerApp],
                    ['(G + A) / App', rates.gaPerApp],
                    ['Apps / Season', rates.appsPerSeason],
                    ['Mins / Goal', rates.minPerGoal ? `${rates.minPerGoal}'` : '—'],
                  ]
              ).map(([lbl, val]) => (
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

          <RetiredOvrArcCard history={c.season_history} />

          <BestSeasonsAndLogSection
            history={c.season_history}
            position={player.position}
            state={state}
            clubDivisionHistory={
              state.players?.[player.league_at_retirement]?.clubs?.[player.club_at_retirement]?.division_history
            }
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
              {(role === 'GK'
                ? [
                    ['Clean Sheets', legacyData.cleanSheetsRank],
                    ['Saves', legacyData.savesRank],
                    ['Apps', legacyData.appsRank],
                    ['MOTM', legacyData.motmRank],
                    ["Ballon d'Or", (c.ballon_dor_wins || 0) > 0 ? legacyData.bdorRank : null],
                  ]
                : role === 'CB' || role === 'FB' || role === 'CDM'
                ? [
                    ['Clean Sheets', legacyData.cleanSheetsRank],
                    ['Assists', legacyData.assistsRank],
                    ['Apps', legacyData.appsRank],
                    ['MOTM', legacyData.motmRank],
                    ["Ballon d'Or", (c.ballon_dor_wins || 0) > 0 ? legacyData.bdorRank : null],
                  ]
                : role === 'MID'
                ? [
                    ['Assists', legacyData.assistsRank],
                    ['Goals', legacyData.goalsRank],
                    ['Apps', legacyData.appsRank],
                    ['MOTM', legacyData.motmRank],
                    ["Ballon d'Or", (c.ballon_dor_wins || 0) > 0 ? legacyData.bdorRank : null],
                  ]
                : [
                    ['Goals', legacyData.goalsRank],
                    ['Assists', legacyData.assistsRank],
                    ['Apps', legacyData.appsRank],
                    ['MOTM', legacyData.motmRank],
                    ["Ballon d'Or", (c.ballon_dor_wins || 0) > 0 ? legacyData.bdorRank : null],
                  ]
              ).map(([lbl, rnk]) => (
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
                {c.transfers.map((t, i) => {
                  const isRelease = Boolean(t.kind === 'release' || t.to === 'Free Agency');
                  const isFree = Boolean(t.is_free_agent || t.fee_paid === 0);
                  const feeLabel = isRelease
                    ? 'Released'
                    : isFree
                    ? 'Free (Bosman)'
                    : t.fee_paid !== undefined
                    ? `Fee ${formatMarketValue(t.fee_paid * 1_000_000)}`
                    : formatMarketValue(t.market_value_at_transfer);
                  const fromFA = t.from === 'Free Agency' || t.from_lg === 'FA';
                  const toFA = t.to === 'Free Agency' || t.to_lg === 'FA';
                  const fromTier = fromFA ? undefined : t.from_tier ?? getLeagueTier(t.from_lg, state.players?.[t.from_lg]);
                  const toTier = toFA ? undefined : t.to_tier ?? getLeagueTier(t.to_lg, state.players?.[t.to_lg]);
                  return (
                    <div key={i} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                      <div className="text-slate-200">
                        <span className="font-mono text-slate-400">{t.season}</span> ({t.window || 'Summer'}):{' '}
                        {fromFA ? (
                          <span className="text-slate-300 font-medium">Free Agency</span>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => onInspect({ kind: 'club', name: t.from, league: t.from_lg })}
                              className="text-sky-400 hover:underline font-medium"
                            >
                              {t.from}
                            </button>{' '}
                            <span className="font-mono text-[10px] text-slate-500">({t.from_lg} · T{fromTier})</span>
                          </>
                        )}{' '}
                        →{' '}
                        {toFA ? (
                          <span className="text-slate-300 font-medium">Free Agency</span>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => onInspect({ kind: 'club', name: t.to, league: t.to_lg })}
                              className="text-amber-400 hover:underline font-medium"
                            >
                              {t.to}
                            </button>{' '}
                            <span className="font-mono text-[10px] text-slate-500">({t.to_lg} · T{toTier})</span>
                          </>
                        )}
                        {fromTier && toTier && fromTier !== toTier && (
                          <span
                            className={`ml-1.5 font-mono text-[10px] ${
                              fromTier > toTier ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {fromTier > toTier ? '↑ Step Up' : '↓ Tier 1→2'}
                          </span>
                        )}
                      </div>
                      <span className="font-mono text-slate-400 tabular-nums">
                        {t.overall_at_transfer} OVR ·{' '}
                        <span className={isRelease ? 'text-slate-400' : isFree ? 'text-emerald-400' : 'text-amber-400'}>
                          {feeLabel}
                        </span>
                        {t.wage_agreed !== undefined && !isRelease ? ` · $${t.wage_agreed}K/wk` : ''}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* SUB-PAGE 3: INTERNATIONAL */}
      {tab === 'international' && (
        <PlayerInternationalTab
          playerName={player.name}
          playerId={player.id}
          position={player.position}
          nationName={normalizedNation}
          isRetiredPlayer={true}
          internationalRetired={Boolean(player.internationalRetired)}
          internationalRetiredYear={player.internationalRetiredYear}
          careerIntl={player.internationalStats}
          state={state}
          onInspect={onInspect}
        />
      )}
    </div>
  );
}
