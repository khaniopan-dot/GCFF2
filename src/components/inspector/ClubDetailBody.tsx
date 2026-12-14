import { useMemo, useState } from 'react';
import { AlertTriangle, ArrowLeftRight, CheckCircle2, Landmark, Lock, Sparkles, Tag, TrendingDown, TrendingUp, Wallet, Wrench } from 'lucide-react';
import {
  getLeagueTier,
  getLeagueWealthTier,
  getPairedLeague,
  isRedundantClubTrainedRole,
  normalizeNationality,
  STYLE_MODS,
} from '../../engine/constants';
import {
  calculateReleaseClause,
  calculateSquadWageBill,
  calculateWeeklyWage,
  createInitialClubFinances,
  formatMarketValue,
  playerAvgRating,
  posSuffix,
} from '../../engine/generator';
import { StudioIcon } from '../common/StudioIcon';
import {
  BOARD_CULTURE_LABELS,
  MAX_COACHES_PER_CLUB,
  MAX_MEDICAL_STAFF_PER_CLUB,
  computeFacilityUpkeepWeeklyM,
  computeMatchdayDemandAndRevenue,
  computeStaffWeeklyWageBillK,
  getClubDevelopmentProfile,
  getClubMedicalProfile,
  getEffectiveFacilityLevel,
  getTechObsolescenceDrift,
  isFacilityAbandoned,
  stadiumTierFromCapacity,
} from '../../engine/facilities';
import { buildAdvancedManagerBlueprint } from '../../engine/managerAI';
import {
  computeTrainingSpeedAndQuality,
  getEligiblePositionTargets,
  getEligibleTraitTargets,
  startClubTrainingTask,
} from '../../engine/traitsAndTraining';
import { enhanceIconicGoalFolklore, formatFolkloreText } from '../../utils/aiFolklore';
import {
  formatWeekTag,
  getLeagueMwWeekMap,
  resolveMatchCalendarWeek,
} from '../../utils/matchWeekHelpers';
import { getLeagueNationName, getNationCode } from '../../utils/nationHelpers';
import {
  getConditionStatus,
  getPlayerCondition,
  getPlayerSharpness,
  getSharpnessStatus,
} from '../../utils/fitnessHelpers';
import { getPlayerValuationSignal } from '../../utils/valuationHelpers';
import { computePlayerOvrForecast } from '../../utils/playerForecast';
import { computeGlobalClubRankings } from '../../utils/worldAnalytics';
import type {
  BoardActionLog,
  ChampionsKnockoutMatch,
  Club,
  ClubFinances,
  DerbyMatchRecord,
  IconicGoalRecord,
  InspectorTarget,
  LoanAgreementRecord,
  ManagerPlayerAction,
  MatchesDatabase,
  MatchResult,
  StateFile,
  TransferRecord,
  YearbookDigest,
} from '../../types/gcff';
import { NationFlag } from '../common/NationFlag';
import { TacticalProfilePanel } from './TacticalProfilePanel';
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
  onCompareH2H?: (kind: 'club' | 'player' | 'nation', name: string) => void;
  onUpdateState?: (newState: StateFile) => void;
}

type ClubTab = 'overview' | 'squad' | 'ongoing' | 'strategy' | 'facilities' | 'finances' | 'results' | 'history';
type PlanFilter = 'ALL' | 'CORE' | 'YOUTH' | 'CONTRACTS_SALES' | 'CONVERSION_SURPLUS';
type PosGroup = 'ALL' | 'GK' | 'DEF' | 'MID' | 'FWD';
type SquadSort = 'ovr' | 'pot' | 'age' | 'val' | 'goals' | 'avg' | 'cond' | 'sharp';
type CompFilter = 'ALL' | 'Derbies' | 'League' | 'Domestic Cup' | 'Champions Cup' | '2nd ChCup' | 'CWC' | 'Custom Cups' | 'Friendlies';
type BoardCatFilter = 'ALL' | BoardActionLog['category'];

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
  onUpdateState,
}: ClubDetailBodyProps) {
  const [tab, setTab] = useState<ClubTab>('overview');
  const [planFilter, setPlanFilter] = useState<PlanFilter>('ALL');
  const [posGroup, setPosGroup] = useState<PosGroup>('ALL');
  const [sortBy, setSortBy] = useState<SquadSort>('ovr');
  const [formationPhase, setFormationPhase] = useState<'in' | 'out'>('in');
  const [compFilter, setCompFilter] = useState<CompFilter>('ALL');
  const [boardCatFilter, setBoardCatFilter] = useState<BoardCatFilter>('ALL');
  const [showAllDivHistory, setShowAllDivHistory] = useState(false);
  const [showAllTransfers, setShowAllTransfers] = useState(false);
  const [actionMessage, setActionMessage] = useState<{ text: string; tone: 'success' | 'error' } | null>(null);
  const [selectedFacToUpgrade, setSelectedFacToUpgrade] = useState<'academy' | 'training_complex' | 'scouting' | 'medical_center'>('academy');

  const roster = useMemo(() => club.players || [], [club.players]);
  const [trainKind, setTrainKind] = useState<'POSITION_TRAINING' | 'TRAIT_TRAINING'>('POSITION_TRAINING');
  const [trainPlayerId, setTrainPlayerId] = useState<string>(() => (club.players || [])[0]?.id || (club.players || [])[0]?.name || '');
  const [trainTarget, setTrainTarget] = useState<string>('');
  const [ongoingMsg, setOngoingMsg] = useState<{ text: string; tone: 'success' | 'error' } | null>(null);
  const [enhancingGoalId, setEnhancingGoalId] = useState<string | null>(null);
  const [goalFolkloreError, setGoalFolkloreError] = useState<string | null>(null);

  const loanActivity = useMemo(() => {
    const loanedIn = roster.filter((p) => Boolean(p.loan_info?.active));
    const loanedOut: Array<{ player: (typeof roster)[number]; currentClub: string; currentLeague: string }> = [];
    for (const [lgCode, lgObj] of Object.entries(state.players || {})) {
      for (const [cName, cObj] of Object.entries(lgObj.clubs || {})) {
        for (const p of cObj.players || []) {
          if (p.loan_info?.active && p.loan_info.parentClub === name) {
            loanedOut.push({ player: p, currentClub: cName, currentLeague: lgCode });
          }
        }
      }
    }
    return { loanedIn, loanedOut };
  }, [roster, state.players, name]);

  const clubPendingTransfers = useMemo(() => {
    const allPending = [
      ...(state.live_season?.preAgreedTransfers || []),
      ...(state.live_season?.nextSummerPreAgreed || []),
    ];
    return allPending.filter((pt) => pt.to === name || pt.from === name);
  }, [state.live_season, name]);

  const ongoingTasks = club.ongoing_tasks || [];
  const activeOngoingTasks = ongoingTasks.filter((t) => t.status === 'ACTIVE');
  const completedOngoingTasks = ongoingTasks.filter((t) => t.status === 'COMPLETED');
  const injuredSquad = roster.filter((p) => (p.season_stats?.injured_weeks || 0) > 0);
  const ongoingBadgeCount =
    activeOngoingTasks.length +
    injuredSquad.length +
    loanActivity.loanedIn.length +
    loanActivity.loanedOut.length +
    clubPendingTransfers.length;

  const clubIconicGoals = useMemo(() => {
    const map = new Map<string, IconicGoalRecord>();
    for (const g of state.iconic_goals || []) {
      if (g.scorerClub === name || g.opponent === name || g.homeTeam === name || g.awayTeam === name) {
        map.set(g.id, g);
      }
    }
    for (const g of state.live_season?.iconicGoals || []) {
      if ((g.scorerClub === name || g.opponent === name || g.homeTeam === name || g.awayTeam === name) && !map.has(g.id)) {
        map.set(g.id, g);
      }
    }
    return Array.from(map.values()).sort((a, b) => b.season - a.season || (b.week ?? 0) - (a.week ?? 0));
  }, [state.iconic_goals, state.live_season?.iconicGoals, name]);

  const worldRankInfo = useMemo(() => {
    const all = computeGlobalClubRankings(state, digest);
    const idx = all.findIndex((r) => r.name === name);
    return idx >= 0 ? { rank: idx + 1, total: all.length } : null;
  }, [state, digest, name]);

  const currentYear = state.meta?.year || 2026;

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

    const unitGroups: Record<Exclude<PosGroup, 'ALL'>, { topCount: number; ovrs: number[] }> = {
      GK: { topCount: 1, ovrs: [] },
      DEF: { topCount: 4, ovrs: [] },
      MID: { topCount: 3, ovrs: [] },
      FWD: { topCount: 3, ovrs: [] },
    };
    let risingCount = 0;
    let steadyCount = 0;
    let decliningCount = 0;
    let u21Count = 0;
    let primeCount = 0;
    let vetCount = 0;
    let topProspects = 0;
    const forecastMap = new Map<string, ReturnType<typeof computePlayerOvrForecast>>();

    let totalCondition = 0;
    let totalSharpness = 0;
    let rotationAlertCount = 0;
    let fatiguedCount = 0;
    let criticalRiskCount = 0;
    let rustyCount = 0;

    for (const p of roster) {
      const bucket = posBucket(p.position);
      unitGroups[bucket].ovrs.push(p.overall);

      const condVal = getPlayerCondition(p);
      const sharpVal = getPlayerSharpness(p);
      totalCondition += condVal;
      totalSharpness += sharpVal;
      if (condVal < 72) rotationAlertCount++;
      if (condVal < 70) fatiguedCount++;
      if (condVal < 50) criticalRiskCount++;
      if (sharpVal < 60) rustyCount++;

      const fc = computePlayerOvrForecast(p, currentYear, club, state.meta?.tech_base_year);
      forecastMap.set(p.id || p.name, fc);
      if (fc.status === 'Rising') risingCount++;
      else if (fc.status === 'Declining' || fc.status === 'Steep Decline') decliningCount++;
      else steadyCount++;

      if (p.age <= 21) u21Count++;
      else if (p.age <= 28) primeCount++;
      else vetCount++;

      if (p.age <= 21 && (p.potential ?? p.overall) >= 82) topProspects++;
    }

    const avgCondition = roster.length ? totalCondition / roster.length : 100;
    const avgSharpness = roster.length ? totalSharpness / roster.length : 75;

    const units = (['GK', 'DEF', 'MID', 'FWD'] as const).map((k) => {
      const sorted = [...unitGroups[k].ovrs].sort((a, b) => b - a);
      const starters = sorted.slice(0, unitGroups[k].topCount);
      const starterAvg = starters.length
        ? starters.reduce((s, v) => s + v, 0) / starters.length
        : 0;
      return { unit: k, avg: starterAvg, count: sorted.length, best: sorted[0] || 0 };
    });

    return {
      avgOvr,
      top11Ovr,
      avgAge,
      totalValue,
      expiring,
      injuredNow,
      avgCondition,
      avgSharpness,
      rotationAlertCount,
      fatiguedCount,
      criticalRiskCount,
      rustyCount,
      topScorer,
      topAssister,
      topRated,
      mostValuable,
      units,
      risingCount,
      steadyCount,
      decliningCount,
      u21Count,
      primeCount,
      vetCount,
      topProspects,
      forecastMap,
    };
  }, [roster, currentYear, club]);

  const clubTrainedStats = useMemo(() => {
    const trainedPlayers: Array<{
      id?: string;
      name: string;
      nativePos: string;
      trainedPos: string;
      skill: number;
      apps: number;
      season?: number;
      currentClub: string;
      currentLeague: string;
      isAtClub: boolean;
    }> = [];
    const trainedElsewhereAtClub: Array<{
      id?: string;
      name: string;
      nativePos: string;
      trainedPos: string;
      skill: number;
      trainer: string;
    }> = [];
    const byPosMap = new Map<string, { pos: string; total: number; atClub: number; elsewhere: number }>();

    for (const [lgCode, lgObj] of Object.entries(state.players || {})) {
      for (const [cname, cObj] of Object.entries(lgObj.clubs || {})) {
        for (const p of cObj.players || []) {
          if (!p.club_trained_position || isRedundantClubTrainedRole(p, p.club_trained_position)) continue;
          const resolvedTrainer =
            p.club_trained_by ||
            (cname === name && !(p.career_stats?.transfers?.length) ? name : null);
          if (resolvedTrainer === name) {
            const isAtClub = cname === name;
            trainedPlayers.push({
              id: p.id,
              name: p.name,
              nativePos: p.position,
              trainedPos: p.club_trained_position,
              skill: Math.round(p.club_trained_skill ?? 55),
              apps: p.position_apps?.club_trained ?? 0,
              season: p.club_trained_season,
              currentClub: cname,
              currentLeague: lgCode,
              isAtClub,
            });
            const entry = byPosMap.get(p.club_trained_position) || {
              pos: p.club_trained_position,
              total: 0,
              atClub: 0,
              elsewhere: 0,
            };
            entry.total += 1;
            if (isAtClub) entry.atClub += 1;
            else entry.elsewhere += 1;
            byPosMap.set(p.club_trained_position, entry);
          } else if (cname === name) {
            trainedElsewhereAtClub.push({
              id: p.id,
              name: p.name,
              nativePos: p.position,
              trainedPos: p.club_trained_position,
              skill: Math.round(p.club_trained_skill ?? 55),
              trainer: resolvedTrainer || 'Prior Club',
            });
          }
        }
      }
    }

    trainedPlayers.sort((a, b) => Number(b.isAtClub) - Number(a.isAtClub) || b.skill - a.skill || a.name.localeCompare(b.name));
    const byPosition = Array.from(byPosMap.values()).sort((a, b) => b.total - a.total || a.pos.localeCompare(b.pos));
    return {
      trainedPlayers,
      byPosition,
      atClubCount: trainedPlayers.filter((tp) => tp.isAtClub).length,
      movedCount: trainedPlayers.filter((tp) => !tp.isAtClub).length,
      trainedElsewhereAtClub,
    };
  }, [state.players, name]);

  const standingRow = useMemo(
    () => digest?.standings?.[league]?.table?.find((r) => r.club === name) || null,
    [digest, league, name]
  );
  const predictedPos = digest?.preSeasonPredictions?.[league]?.[name];

  const leagueEntry = state.players?.[league];
  const leagueTier = getLeagueTier(league, leagueEntry);
  const pairedLg = getPairedLeague(league, leagueEntry);
  const totalClubsInLeague = Object.keys(leagueEntry?.clubs || {}).length || 16;

  const blueprint = useMemo(() => {
    if (club.manager?.season_plan) return club.manager.season_plan;
    return buildAdvancedManagerBlueprint(
      club,
      league,
      leagueEntry,
      currentYear,
      state.meta?.tech_base_year,
      {
        predictedPos,
        actualPos: standingRow?.pos,
        totalClubs: totalClubsInLeague,
      }
    );
  }, [club, league, leagueEntry, currentYear, state.meta?.tech_base_year, predictedPos, standingRow?.pos, totalClubsInLeague]);

  const liveFacilityUpkeep = useMemo(
    () => computeFacilityUpkeepWeeklyM(club, getLeagueWealthTier(league, leagueEntry), leagueTier === 2),
    [club, league, leagueEntry, leagueTier]
  );

  const resolvedFinances: ClubFinances = useMemo(() => {
    const wealthTier = getLeagueWealthTier(league, leagueEntry);
    if (club.finances) {
      const liveWageBill = calculateSquadWageBill(roster);
      return {
        ...club.finances,
        weekly_wage_bill: club.finances.weekly_wage_bill > 0 ? club.finances.weekly_wage_bill : liveWageBill,
        league_wealth_tier: club.finances.league_wealth_tier || wealthTier,
      };
    }
    return createInitialClubFinances(
      club.reputation,
      club.stadium?.capacity || 35000,
      club.academy_rating || 1.0,
      roster,
      league,
      getLeagueTier(league, leagueEntry)
    );
  }, [club.finances, club.reputation, club.stadium?.capacity, club.academy_rating, roster, league, leagueEntry]);

  const handleUpgradeFacility = (facKey: 'academy' | 'scouting' | 'training_complex' | 'medical_center') => {
    if (!onUpdateState) return;
    const costM = 12.0;
    const currentBalance = club.finances?.balance ?? resolvedFinances.balance;
    if (currentBalance < costM) {
      setActionMessage({ text: `Insufficient treasury! Upgrade costs $${costM.toFixed(1)}M (Current: $${currentBalance.toFixed(1)}M).`, tone: 'error' });
      return;
    }

    const newState: StateFile = JSON.parse(JSON.stringify(state));
    const targetLeague = newState.players?.[league];
    if (!targetLeague?.clubs?.[name]) return;
    const targetClub = targetLeague.clubs[name];

    if (!targetClub.facilities) {
      targetClub.facilities = {
        academy: 75,
        scouting: 70,
        training_complex: 75,
        medical_center: 70,
        stadium_tier: 3,
      };
    }

    const oldVal = targetClub.facilities[facKey] || 70;
    const newVal = oldVal + 5;
    targetClub.facilities[facKey] = newVal;

    if (!targetClub.finances) {
      targetClub.finances = { ...resolvedFinances };
    }
    targetClub.finances.balance = Math.max(0, (targetClub.finances.balance || 50) - costM);
    if (targetClub.finances.transfer_budget) {
      targetClub.finances.transfer_budget = Math.max(0, targetClub.finances.transfer_budget - (costM * 0.5));
    }

    const facLabels: Record<string, string> = {
      academy: 'Youth Academy',
      scouting: 'Scouting Network',
      training_complex: 'Training Complex',
      medical_center: 'Medical Center',
    };
    const facLabel = facLabels[facKey] || facKey;

    const board = targetClub.board ?? {
      culture: 'BALANCED_AMBITION' as const,
      ambition: 7,
      fiscal_prudence: 6,
      patience: 6,
      last_upgrade_year: currentYear,
      recent_actions: [],
    };
    targetClub.board = board;
    board.last_upgrade_year = currentYear;
    board.recent_actions.unshift({
      year: currentYear,
      category: 'FACILITY',
      summary: `Board approved $${costM.toFixed(1)}M capital project upgrading ${facLabel} to Level ${newVal} (+5 pts).`,
    });

    onUpdateState(newState);
    setActionMessage({ text: `Modernized ${facLabel} to Level ${newVal} (+5 pts) · Treasury -$${costM.toFixed(1)}M`, tone: 'success' });
  };

  const handleDeAbandonFacility = (facKey: 'academy' | 'scouting' | 'training_complex' | 'medical_center' | 'stadium_tier') => {
    if (!onUpdateState) return;
    const costM = 5.0;
    const currentBalance = club.finances?.balance ?? resolvedFinances.balance;
    if (currentBalance < costM) {
      setActionMessage({ text: `Insufficient treasury for emergency refurbishment! Requires $${costM.toFixed(1)}M.`, tone: 'error' });
      return;
    }

    const newState: StateFile = JSON.parse(JSON.stringify(state));
    const targetClub = newState.players?.[league]?.clubs?.[name];
    if (!targetClub) return;

    if (!targetClub.facilities) {
      targetClub.facilities = {
        academy: 75,
        scouting: 70,
        training_complex: 75,
        medical_center: 70,
        stadium_tier: 3,
      };
    }
    if (targetClub.abandoned_facilities) {
      const updated = { ...targetClub.abandoned_facilities };
      delete updated[facKey];
      targetClub.abandoned_facilities = updated;
    }

    if (!targetClub.finances) {
      targetClub.finances = { ...resolvedFinances };
    }
    targetClub.finances.balance = Math.max(0, (targetClub.finances.balance || 50) - costM);

    const facLabels: Record<string, string> = {
      academy: 'Youth Academy',
      scouting: 'Scouting Network',
      training_complex: 'Training Complex',
      medical_center: 'Medical Center',
      stadium_tier: 'Stadium Complex',
    };
    const facLabel = facLabels[facKey] || facKey;

    const board = targetClub.board ?? {
      culture: 'BALANCED_AMBITION' as const,
      ambition: 7,
      fiscal_prudence: 6,
      patience: 6,
      last_upgrade_year: currentYear,
      recent_actions: [],
    };
    targetClub.board = board;
    board.recent_actions.unshift({
      year: currentYear,
      category: 'FACILITY',
      summary: `Emergency $${costM.toFixed(1)}M refurbishment approved: restored ${facLabel} from abandoned status. Multipliers active.`,
    });

    onUpdateState(newState);
    setActionMessage({ text: `Restored ${facLabel} from abandoned status! Multipliers operational · Treasury -$${costM.toFixed(1)}M`, tone: 'success' });
  };

  const handleDownsizeFacility = (facKey: 'academy' | 'scouting' | 'training_complex' | 'medical_center') => {
    if (!onUpdateState) return;
    const newState: StateFile = JSON.parse(JSON.stringify(state));
    const targetClub = newState.players?.[league]?.clubs?.[name];
    if (!targetClub) return;

    if (!targetClub.facilities) {
      targetClub.facilities = {
        academy: 75,
        scouting: 70,
        training_complex: 75,
        medical_center: 70,
        stadium_tier: 3,
      };
    }
    const oldVal = targetClub.facilities[facKey] || 70;
    if (oldVal <= 35) {
      setActionMessage({ text: `Facility already at minimum operational threshold (35).`, tone: 'error' });
      return;
    }
    const newVal = Math.max(30, oldVal - 5);
    targetClub.facilities[facKey] = newVal;

    const facLabels: Record<string, string> = {
      academy: 'Youth Academy',
      scouting: 'Scouting Network',
      training_complex: 'Training Complex',
      medical_center: 'Medical Center',
    };
    const facLabel = facLabels[facKey] || facKey;

    const board = targetClub.board ?? {
      culture: 'BALANCED_AMBITION' as const,
      ambition: 7,
      fiscal_prudence: 6,
      patience: 6,
      last_upgrade_year: currentYear,
      recent_actions: [],
    };
    targetClub.board = board;
    board.recent_actions.unshift({
      year: currentYear,
      category: 'BUDGET',
      summary: `Austerity directive: downsized ${facLabel} to Level ${newVal} (-5 pts) to reduce annual upkeep overhead.`,
    });

    onUpdateState(newState);
    setActionMessage({ text: `Downsized ${facLabel} to Level ${newVal} (-5 pts). Annual upkeep overhead reduced.`, tone: 'success' });
  };

  const handleInjectBoardCapital = () => {
    if (!onUpdateState) return;
    const injectionM = 15.0;
    const newState: StateFile = JSON.parse(JSON.stringify(state));
    const targetClub = newState.players?.[league]?.clubs?.[name];
    if (!targetClub) return;

    if (!targetClub.finances) {
      targetClub.finances = { ...resolvedFinances };
    }
    targetClub.finances.balance = (targetClub.finances.balance || 0) + injectionM;
    if (targetClub.finances.transfer_budget !== undefined) {
      targetClub.finances.transfer_budget += (injectionM * 0.4);
    }

    const board = targetClub.board ?? {
      culture: 'BALANCED_AMBITION' as const,
      ambition: 7,
      fiscal_prudence: 6,
      patience: 6,
      last_upgrade_year: currentYear,
      recent_actions: [],
    };
    targetClub.board = board;
    board.recent_actions.unshift({
      year: currentYear,
      category: 'BUDGET',
      summary: `Owner and board authorized emergency $${injectionM.toFixed(1)}M liquidity infusion to fortify club treasury.`,
    });

    onUpdateState(newState);
    setActionMessage({ text: `Emergency capital injection approved! Treasury +$${injectionM.toFixed(1)}M added to reserves.`, tone: 'success' });
  };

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
      if (sortBy === 'cond') return getPlayerCondition(a) - getPlayerCondition(b) || b.overall - a.overall;
      if (sortBy === 'sharp') return getPlayerSharpness(a) - getPlayerSharpness(b) || b.overall - a.overall;
      return b.overall - a.overall;
    });
    return base;
  }, [roster, posGroup, sortBy]);

  const clubMatches = useMemo(() => {
    if (!matchesDb) return [];
    const mwWeekMap = getLeagueMwWeekMap(state.live_season);
    const list: Array<{
      comp: Exclude<CompFilter, 'ALL'>;
      stage: string;
      calWeek: number | null;
      isHome: boolean;
      opponent: string;
      scoreFor: number;
      scoreAgainst: number;
      outcome: 'W' | 'D' | 'L';
      xgText: string;
      match: MatchResult;
    }> = [];

    const pushMatch = (
      comp: Exclude<CompFilter, 'ALL'>,
      stage: string,
      m: MatchResult,
      mwIndex?: number
    ) => {
      if (m.h !== name && m.a !== name) return;
      const isHome = m.h === name;
      const sf = isHome ? m.hg : m.ag;
      const sa = isHome ? m.ag : m.hg;
      let outcome: 'W' | 'D' | 'L' = sf > sa ? 'W' : sf < sa ? 'L' : 'D';
      if (outcome === 'D' && m.winner) {
        outcome = m.winner === name ? 'W' : 'L';
      }
      const hasXg = m.xg && (m.xg[0] > 0 || m.xg[1] > 0);
      const calWeek = resolveMatchCalendarWeek(m, {
        competition: comp,
        stage,
        mwIndex,
        leagueMwWeekMap: mwWeekMap,
      });
      list.push({
        comp,
        stage,
        calWeek,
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
        for (const m of wk) pushMatch('League', `MW ${idx + 1}`, m, idx);
      });
    }

    if (matchesDb.champions_cup) {
      for (const [letter, gms] of Object.entries(matchesDb.champions_cup.group_results || {})) {
        gms.forEach((gm, gIdx) => {
          if ('ev' in gm && 'pos' in gm) {
            pushMatch('Champions Cup', `Group ${letter}`, gm);
          } else if (gm.h === name || gm.a === name) {
            const [hg, ag] = gm.sc.split('-').map((v) => Number.parseInt(v || '0', 10) || 0);
            const fallbackWeek = resolveMatchCalendarWeek(gm, { competition: 'Champions Cup', stage: `Group ${letter}`, groupMatchIndex: gIdx });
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
              week: (gm as { week?: number }).week ?? fallbackWeek ?? undefined,
            });
          }
        });
      }
      matchesDb.champions_cup.semis?.forEach((km, idx) => {
        pushMatch('Champions Cup', `Semifinal ${idx + 1}`, knockoutToMatch(km));
      });
      if (matchesDb.champions_cup.final) {
        pushMatch('Champions Cup', 'Final', knockoutToMatch(matchesDb.champions_cup.final));
      }
    }

    if (matchesDb.second_champions_cup) {
      for (const [letter, gms] of Object.entries(matchesDb.second_champions_cup.group_results || {})) {
        gms.forEach((gm, gIdx) => {
          if ('ev' in gm && 'pos' in gm) {
            pushMatch('2nd ChCup', `Group ${letter}`, gm);
          } else if (gm.h === name || gm.a === name) {
            const [hg, ag] = gm.sc.split('-').map((v) => Number.parseInt(v || '0', 10) || 0);
            const fallbackWeek = resolveMatchCalendarWeek(gm, { competition: 'Champions Cup', stage: `Group ${letter}`, groupMatchIndex: gIdx });
            pushMatch('2nd ChCup', `Group ${letter}`, {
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
              week: (gm as { week?: number }).week ?? fallbackWeek ?? undefined,
            });
          }
        });
      }
      matchesDb.second_champions_cup.semis?.forEach((km, idx) => {
        pushMatch('2nd ChCup', `Semifinal ${idx + 1}`, knockoutToMatch(km));
      });
      if (matchesDb.second_champions_cup.final) {
        pushMatch('2nd ChCup', 'Final', knockoutToMatch(matchesDb.second_champions_cup.final));
      }
    }

    if (matchesDb.cup) {
      for (const [letter, weeks] of Object.entries(matchesDb.cup.group_results || {})) {
        weeks.forEach((wk, wIdx) => {
          for (const m of wk) pushMatch('CWC', `Group ${letter} W${wIdx + 1}`, m);
        });
      }
      for (const round of ['R64', 'R32', 'R16', 'QF', 'SF', 'FINAL']) {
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

    for (const dCup of Object.values(matchesDb.domestic_cups || {})) {
      const label = dCup.shortName || dCup.name;
      for (const [roundName, kms] of Object.entries(dCup.rounds || {})) {
        for (const km of kms || []) {
          if (km.home === name || km.away === name) {
            const mObj = knockoutToMatch(km);
            const fallbackWk = resolveMatchCalendarWeek(mObj, { competition: 'Domestic Cup', stage: roundName });
            pushMatch('Domestic Cup', `${label} · ${roundName}`, {
              ...mObj,
              week: mObj.week ?? fallbackWk ?? undefined,
            });
          }
        }
      }
    }

    for (const fr of matchesDb.friendlies || []) {
      for (const m of fr.matches || []) {
        const st = m.friendlyLabel
          ? `${m.friendlyLabel} · Wk ${fr.week}`
          : `Pre-Season Wk ${fr.week}`;
        pushMatch('Friendlies', st, m.week !== undefined ? m : { ...m, week: fr.week });
      }
    }

    list.sort((a, b) => (a.calWeek ?? a.match.week ?? 99) - (b.calWeek ?? b.match.week ?? 99));
    return list;
  }, [matchesDb, league, name, state.live_season]);

  const filteredClubMatches = useMemo(() => {
    if (compFilter === 'ALL') return clubMatches;
    if (compFilter === 'Derbies') return clubMatches.filter((m) => Boolean(m.match.isDerby));
    return clubMatches.filter((m) => m.comp === compFilter);
  }, [clubMatches, compFilter]);

  const derbyHistoryRecords = useMemo(() => {
    const items: Array<
      DerbyMatchRecord & {
        opponent: string;
        rivalryLabel: string;
        isHome: boolean;
        scoreFor: number;
        scoreAgainst: number;
        outcome: 'W' | 'D' | 'L';
        pensLabel: string | null;
      }
    > = [];
    for (const r of club.rivalries || []) {
      for (const rm of r.recent_matches || []) {
        const isHome = rm.home === name;
        const scoreFor = isHome ? rm.hg : rm.ag;
        const scoreAgainst = isHome ? rm.ag : rm.hg;
        const outcome: 'W' | 'D' | 'L' = rm.winner
          ? rm.winner === name
            ? 'W'
            : 'L'
          : scoreFor > scoreAgainst
          ? 'W'
          : scoreFor < scoreAgainst
          ? 'L'
          : 'D';
        const pensLabel = rm.pens
          ? isHome
            ? `${rm.pens.H}-${rm.pens.A}p`
            : `${rm.pens.A}-${rm.pens.H}p`
          : null;
        items.push({
          ...rm,
          opponent: r.opponent,
          rivalryLabel: r.label,
          isHome,
          scoreFor,
          scoreAgainst,
          outcome,
          pensLabel,
        });
      }
    }
    items.sort((a, b) => b.year - a.year);
    return items;
  }, [club.rivalries, name]);

  const hist = state.club_histories?.[league]?.[name] || {};
  const sortedHist = useMemo(
    () => Object.entries(hist).sort((a, b) => Number(a[0]) - Number(b[0])),
    [hist]
  );

  const clubTransfers = useMemo(() => {
    type ClubTransferRow = {
      player: string;
      season: number;
      window?: string;
      otherClub: string;
      fromTier?: 1 | 2;
      toTier?: 1 | 2;
      ovr: number;
      val: number;
      feePaid?: number;
      wageAgreed?: number;
      isFree?: boolean;
      isLoan?: boolean;
      isRelease?: boolean;
    };
    const arrivals: ClubTransferRow[] = [];
    const departures: ClubTransferRow[] = [];

    const scanTransfersAndLoans = (
      pName: string,
      transfers: TransferRecord[],
      loans?: LoanAgreementRecord[]
    ) => {
      for (const tr of transfers || []) {
        const isRelease = tr.kind === 'release' || tr.to === 'Free Agency';
        const feeVal =
          tr.is_free_agent || tr.fee_paid === 0
            ? 0
            : tr.fee_paid !== undefined
            ? tr.fee_paid * 1_000_000
            : tr.market_value_at_transfer;
        const fromTier = tr.from_lg === 'FA' ? undefined : tr.from_tier ?? getLeagueTier(tr.from_lg, state.players?.[tr.from_lg]);
        const toTier = tr.to_lg === 'FA' ? undefined : tr.to_tier ?? getLeagueTier(tr.to_lg, state.players?.[tr.to_lg]);
        if (tr.to === name) {
          arrivals.push({
            player: pName,
            season: tr.season,
            window: tr.window,
            otherClub: tr.from,
            fromTier,
            toTier,
            ovr: tr.overall_at_transfer,
            val: feeVal,
            feePaid: tr.fee_paid,
            wageAgreed: tr.wage_agreed,
            isFree: tr.is_free_agent,
          });
        } else if (tr.from === name) {
          departures.push({
            player: pName,
            season: tr.season,
            window: tr.window,
            otherClub: tr.to,
            fromTier,
            toTier,
            ovr: tr.overall_at_transfer,
            val: feeVal,
            feePaid: tr.fee_paid,
            wageAgreed: tr.wage_agreed,
            isFree: tr.is_free_agent,
            isRelease,
          });
        }
      }
      for (const ls of loans || []) {
        const fromTier = ls.from_lg === 'FA' ? undefined : getLeagueTier(ls.from_lg, state.players?.[ls.from_lg]);
        const toTier = ls.to_lg === 'FA' ? undefined : getLeagueTier(ls.to_lg, state.players?.[ls.to_lg]);
        if (ls.to === name) {
          arrivals.push({
            player: pName,
            season: ls.season,
            window: ls.window,
            otherClub: ls.from,
            fromTier,
            toTier,
            ovr: ls.ovr,
            val: (ls.loanFeeM || 0) * 1_000_000,
            feePaid: ls.loanFeeM ?? 0,
            isLoan: true,
          });
        } else if (ls.from === name) {
          departures.push({
            player: pName,
            season: ls.season,
            window: ls.window,
            otherClub: ls.to,
            fromTier,
            toTier,
            ovr: ls.ovr,
            val: (ls.loanFeeM || 0) * 1_000_000,
            feePaid: ls.loanFeeM ?? 0,
            isLoan: true,
          });
        }
      }
    };

    for (const lgObj of Object.values(state.players || {})) {
      for (const c of Object.values(lgObj.clubs || {})) {
        for (const p of c.players || []) {
          scanTransfersAndLoans(p.name, p.career_stats?.transfers || [], p.career_stats?.loan_spells);
        }
      }
    }
    for (const fa of state.free_agents || []) {
      scanTransfersAndLoans(fa.name, fa.career_stats?.transfers || [], fa.career_stats?.loan_spells);
    }
    for (const rp of state.retired_players || []) {
      scanTransfersAndLoans(rp.name, rp.career_stats?.transfers || [], rp.career_stats?.loan_spells);
    }

    arrivals.sort((a, b) => b.season - a.season || b.val - a.val);
    departures.sort((a, b) => b.season - a.season || b.val - a.val);
    const totalInValue = arrivals.reduce((s, x) => s + (x.val || 0), 0);
    const totalOutValue = departures.reduce((s, x) => s + (x.val || 0), 0);
    return { arrivals, departures, totalInValue, totalOutValue };
  }, [state, name]);

  const seasonAnalytics = useMemo(() => {
    const official = clubMatches.filter((m) => m.comp !== 'Friendlies');
    const pool = official.length > 0 ? official : clubMatches;
    if (pool.length === 0) return null;
    let gf = 0;
    let ga = 0;
    let xgf = 0;
    let xga = 0;
    let xgGames = 0;
    let possSum = 0;
    let possGames = 0;
    let shotsSum = 0;
    let cs = 0;
    const home = { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0 };
    const away = { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0 };

    for (const cm of pool) {
      const m = cm.match;
      gf += cm.scoreFor;
      ga += cm.scoreAgainst;
      if (cm.scoreAgainst === 0) cs++;
      if (m.xg && (m.xg[0] > 0 || m.xg[1] > 0)) {
        xgf += cm.isHome ? m.xg[0] : m.xg[1];
        xga += cm.isHome ? m.xg[1] : m.xg[0];
        xgGames++;
      }
      if (m.pos && (m.pos[0] > 0 || m.pos[1] > 0)) {
        possSum += cm.isHome ? m.pos[0] : m.pos[1];
        possGames++;
      }
      if (m.shots && (m.shots[0] > 0 || m.shots[1] > 0)) {
        shotsSum += cm.isHome ? m.shots[0] : m.shots[1];
      }
      const bucket = cm.isHome ? home : away;
      bucket.p++;
      bucket.gf += cm.scoreFor;
      bucket.ga += cm.scoreAgainst;
      if (cm.outcome === 'W') bucket.w++;
      else if (cm.outcome === 'D') bucket.d++;
      else bucket.l++;
    }
    const n = pool.length;
    return {
      played: n,
      gfPerGame: (gf / n).toFixed(2),
      gaPerGame: (ga / n).toFixed(2),
      xgfPerGame: xgGames > 0 ? (xgf / xgGames).toFixed(2) : '—',
      xgaPerGame: xgGames > 0 ? (xga / xgGames).toFixed(2) : '—',
      xgDelta: xgGames > 0 ? gf - xgf : null,
      avgPoss: possGames > 0 ? (possSum / possGames).toFixed(1) : '—',
      shotsPerGame: possGames > 0 ? (shotsSum / possGames).toFixed(1) : '—',
      cleanSheets: cs,
      home,
      away,
    };
  }, [clubMatches]);

  const cupRunLabels = useMemo(() => {
    const runs: Array<{ comp: string; stage: string }> = [];
    const cc = matchesDb?.champions_cup;
    if (cc) {
      if (cc.champion === name) runs.push({ comp: 'Champions Cup', stage: 'Champion' });
      else if (cc.runner_up === name) runs.push({ comp: 'Champions Cup', stage: 'Runner-Up' });
      else if (cc.semis?.some((m) => m.home === name || m.away === name)) {
        runs.push({ comp: 'Champions Cup', stage: 'Semifinalist' });
      } else if (Object.values(cc.groups || {}).some((rows) => rows.some((r) => r.club === name))) {
        runs.push({ comp: 'Champions Cup', stage: 'Group Stage' });
      }
    }
    const sec = matchesDb?.second_champions_cup;
    if (sec) {
      if (sec.champion === name) runs.push({ comp: '2nd ChCup', stage: 'Champion' });
      else if (sec.runner_up === name) runs.push({ comp: '2nd ChCup', stage: 'Runner-Up' });
      else if (sec.semis?.some((m) => m.home === name || m.away === name)) {
        runs.push({ comp: '2nd ChCup', stage: 'Semifinalist' });
      } else if (Object.values(sec.groups || {}).some((rows) => rows.some((r) => r.club === name))) {
        runs.push({ comp: '2nd ChCup', stage: 'Group Stage' });
      }
    }
    const cwc = matchesDb?.cup;
    if (cwc) {
      if (cwc.champion === name) runs.push({ comp: 'Club World Cup', stage: 'Champion' });
      else {
        const koRounds = ['FINAL', 'SF', 'QF', 'R16', 'R32', 'R64'];
        let foundStage: string | null = null;
        for (const r of koRounds) {
          if ((cwc.knockout?.[r] || []).some((m) => m.home === name || m.away === name)) {
            foundStage = r === 'FINAL' ? 'Runner-Up' : r;
            break;
          }
        }
        if (!foundStage && Object.values(cwc.groups || {}).some((rows) => rows.some((r) => r.club === name))) {
          foundStage = 'Group Stage';
        }
        if (foundStage) runs.push({ comp: 'Club World Cup', stage: foundStage });
      }
    }
    for (const cd of Object.values(matchesDb?.custom_cups || {})) {
      if (cd.champion === name) runs.push({ comp: cd.shortName || cd.name, stage: 'Champion' });
      else if (cd.runner_up === name) runs.push({ comp: cd.shortName || cd.name, stage: 'Runner-Up' });
    }
    for (const dCup of Object.values(matchesDb?.domestic_cups || {})) {
      const label = dCup.shortName || dCup.name;
      if (dCup.champion === name) runs.push({ comp: label, stage: 'Champion' });
      else if (dCup.runner_up === name) runs.push({ comp: label, stage: 'Runner-Up' });
      else {
        const order = ['SF Leg 2', 'SF', 'SF Leg 1', 'QF', 'R16', 'R32', 'R24', 'Prelim'];
        for (const r of order) {
          if ((dCup.rounds?.[r] || []).some((m) => m.home === name || m.away === name)) {
            runs.push({ comp: label, stage: r.replace('Leg ', 'L') });
            break;
          }
        }
      }
    }
    return runs;
  }, [matchesDb, name]);

  const clubSilverwareAndSummary = useMemo(() => {
    const leagueYears: number[] = [];
    const tier2Years: number[] = [];
    const domesticCupYears: number[] = [];
    const chCupYears: number[] = [];
    const secChCupYears: number[] = [];
    const cwcYears: number[] = [];
    for (const h of state.history || []) {
      for (const [lgCode, champName] of Object.entries(h.league_champions || {})) {
        if (champName !== name) continue;
        if (getLeagueTier(lgCode, state.players?.[lgCode]) === 2) {
          tier2Years.push(h.year);
        } else {
          leagueYears.push(h.year);
        }
      }
      for (const [, champName] of Object.entries(h.domestic_cup_champions || {})) {
        if (champName === name) domesticCupYears.push(h.year);
      }
      if (h.champions_cup_champion === name) chCupYears.push(h.year);
      if (h.second_champions_cup_champion === name) secChCupYears.push(h.year);
      if (h.cup_champion === name) cwcYears.push(h.year);
    }

    const divMap = new Map<
      number,
      {
        year: number;
        league: string;
        leagueName: string;
        tier: 1 | 2;
        pos: number;
        pts?: number;
        status?: 'CHAMPION' | 'PROMOTED' | 'RELEGATED';
      }
    >();

    for (const [lgCode, lgMap] of Object.entries(state.club_histories || {})) {
      const clubMap = lgMap?.[name];
      if (!clubMap) continue;
      const tier = getLeagueTier(lgCode, state.players?.[lgCode]);
      const lName = state.players?.[lgCode]?.name || lgCode;
      for (const [yrStr, pos] of Object.entries(clubMap)) {
        const yr = Number(yrStr);
        if (!Number.isFinite(yr)) continue;
        divMap.set(yr, { year: yr, league: lgCode, leagueName: lName, tier, pos });
      }
    }

    for (const [yrStr, entry] of Object.entries(club.division_history || {})) {
      const yr = Number(yrStr);
      if (!Number.isFinite(yr)) continue;
      divMap.set(yr, {
        year: yr,
        league: entry.league,
        leagueName: entry.league_name || state.players?.[entry.league]?.name || entry.league,
        tier: entry.tier,
        pos: entry.pos,
        pts: entry.pts,
        status: entry.status,
      });
    }

    const divisionHistory = Array.from(divMap.values()).sort((a, b) => a.year - b.year);
    const tier1Seasons = divisionHistory.filter((d) => d.tier === 1).length;
    const tier2Seasons = divisionHistory.filter((d) => d.tier === 2).length;
    const promotionsCount = divisionHistory.filter((d) => d.status === 'PROMOTED').length;
    const relegationsCount = divisionHistory.filter((d) => d.status === 'RELEGATED').length;

    const positions = divisionHistory.length
      ? divisionHistory.map((d) => d.pos)
      : sortedHist.map(([, pos]) => pos);
    const bestPos = positions.length ? Math.min(...positions) : null;
    const worstPos = positions.length ? Math.max(...positions) : null;
    const avgPos = positions.length ? positions.reduce((s, p) => s + p, 0) / positions.length : null;
    const top4 = positions.filter((p) => p <= 4).length;

    return {
      leagueYears,
      tier2Years,
      domesticCupYears,
      chCupYears,
      secChCupYears,
      cwcYears,
      bestPos,
      worstPos,
      avgPos,
      top4,
      divisionHistory,
      tier1Seasons,
      tier2Seasons,
      promotionsCount,
      relegationsCount,
    };
  }, [state.history, state.players, state.club_histories, club.division_history, name, sortedHist]);

  const clubLegends = useMemo(() => {
    const legends: Array<{
      name: string;
      pos: string;
      peakOvr: number;
      peakYear?: number;
      status: 'active' | 'retired';
      bdorWins: number;
      currentClub?: string;
    }> = [];

    for (const lgObj of Object.values(state.players || {})) {
      for (const [cname, c] of Object.entries(lgObj.clubs || {})) {
        for (const p of c.players || []) {
          const playedHere = p.peak_club === name || cname === name;
          if (!playedHere) continue;
          const peakOvr = p.peak_overall ?? p.overall;
          if (peakOvr >= 86 || (p.career_stats?.ballon_dor_wins || 0) > 0) {
            legends.push({
              name: p.name,
              pos: p.position,
              peakOvr,
              peakYear: p.peak_overall_year,
              status: 'active',
              bdorWins: p.career_stats?.ballon_dor_wins || 0,
              currentClub: cname,
            });
          }
        }
      }
    }
    for (const rp of state.retired_players || []) {
      const peakAtClub = rp.peak_club === name || rp.club_at_retirement === name;
      if (!peakAtClub) continue;
      const peakOvr = rp.peak_overall ?? rp.overall_at_retirement;
      if (peakOvr >= 84 || (rp.career_stats?.ballon_dor_wins || 0) > 0) {
        legends.push({
          name: rp.name,
          pos: rp.position,
          peakOvr,
          peakYear: rp.peak_overall_year,
          status: 'retired',
          bdorWins: rp.career_stats?.ballon_dor_wins || 0,
        });
      }
    }
    legends.sort((a, b) => b.bdorWins - a.bdorWins || b.peakOvr - a.peakOvr);
    return legends.slice(0, 6);
  }, [state.players, state.retired_players, name]);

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
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
              <button
                type="button"
                onClick={() => onInspect({ kind: 'league', code: league })}
                className="font-medium text-sky-400 hover:underline"
              >
                {leagueName} ({league})
              </button>
              <span
                className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                  leagueTier === 1
                    ? 'border-amber-400/35 bg-amber-400/10 text-amber-300'
                    : 'border-sky-400/35 bg-sky-400/10 text-sky-300'
                }`}
              >
                Tier {leagueTier}
              </span>
              {pairedLg && state.players?.[pairedLg] && (
                <button
                  type="button"
                  onClick={() => onInspect({ kind: 'league', code: pairedLg })}
                  className="font-mono text-[11px] text-slate-400 hover:text-amber-300 hover:underline"
                >
                  {leagueTier === 1 ? 'Feeder' : 'Top Flight'}: {pairedLg}
                </button>
              )}
              {getLeagueNationName(league) && (
                <>
                  <span>·</span>
                  <button
                    type="button"
                    onClick={() =>
                      onInspect({ kind: 'nation', name: getLeagueNationName(league)! })
                    }
                    className="inline-flex items-center gap-1.5 text-emerald-400 hover:underline"
                  >
                    <NationFlag nation={getLeagueNationName(league)!} size="xs" />
                    <span>{getLeagueNationName(league)}</span>
                  </button>
                </>
              )}
              <span>
                · Rep {club.reputation.toFixed(1)} · Academy {club.facilities?.academy ?? Math.round((club.academy_rating ?? 0.65) * 100)} · Scouting {club.facilities?.scouting ?? Math.round((club.academy_rating ?? 0.65) * 100)} · Morale{' '}
                {(club.morale ?? 75).toFixed(1)}
              </span>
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
            ['ongoing', ongoingBadgeCount > 0 ? `Ongoing (${ongoingBadgeCount})` : 'Ongoing'],
            ['strategy', 'Long-Term Plan'],
            ['facilities', 'Facilities & Board'],
            ['finances', 'Finances & Wage Bill'],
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

          {/* Live Weekly Club Pulse (Next Fixture, Cash Burn & Hot-Seat Status) */}
          {state.live_season && (() => {
            const live = state.live_season;
            const nextMwIdx = live.league_mw_played;
            const nextRound = live.league_fixtures?.[league]?.[nextMwIdx] || [];
            const nextFixture = nextRound.find(([h, a]) => h === name || a === name) || null;
            const isHomeNext = nextFixture ? nextFixture[0] === name : false;
            const nextOpp = nextFixture ? (isHomeNext ? nextFixture[1] : nextFixture[0]) : null;
            const weeklyPlayerWagesM = (resolvedFinances.weekly_wage_bill || 0) / 1000;
            const totalWeeklyOutflowM = weeklyPlayerWagesM + liveFacilityUpkeep.totalUpkeepM;
            const conf = club.manager?.board_confidence ?? 68;
            const expPos = club.manager?.expected_league_pos ?? blueprint.expectedLeaguePos;
            const posDelta = standingRow && standingRow.P > 0 ? expPos - standingRow.pos : 0;

            return (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
                <div className="rounded border border-white/10 bg-[#121824] p-3">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>Next League Fixture</span>
                    <span className="font-mono text-amber-300 tabular-nums">
                      Wk {live.currentWeek}/52
                    </span>
                  </div>
                  {nextOpp ? (
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onInspect({ kind: 'club', name: nextOpp, league })}
                        className="truncate font-semibold text-slate-100 hover:text-amber-400 hover:underline"
                      >
                        {isHomeNext ? 'vs ' : '@ '}
                        {nextOpp}
                      </button>
                      <span className="shrink-0 border border-white/10 bg-[#0B0F17] px-1.5 py-0.5 font-mono text-[10px] text-slate-300 tabular-nums">
                        MW{nextMwIdx + 1} · {isHomeNext ? 'HOME' : 'AWAY'}
                      </span>
                    </div>
                  ) : (
                    <div className="mt-1.5 text-slate-400">
                      {live.seasonEnded ? 'Domestic campaign concluded' : live.phaseLabel}
                    </div>
                  )}
                </div>

                <div className="rounded border border-white/10 bg-[#121824] p-3">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>Weekly Payroll &amp; Upkeep</span>
                    <span className="font-mono text-slate-300 tabular-nums">
                      Cash ${resolvedFinances.balance.toFixed(1)}M
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-baseline justify-between gap-2 font-mono tabular-nums">
                    <span className="text-sm font-bold text-rose-300">
                      -${totalWeeklyOutflowM.toFixed(2)}M/wk
                    </span>
                    <span className="text-[10px] text-slate-400">
                      Wages ${weeklyPlayerWagesM.toFixed(2)}M · Fac ${liveFacilityUpkeep.totalUpkeepM.toFixed(2)}M
                    </span>
                  </div>
                </div>

                <div className="rounded border border-white/10 bg-[#121824] p-3">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>Board Hot-Seat Monitor</span>
                    <span
                      className={`font-mono font-semibold tabular-nums ${
                        conf >= 70 ? 'text-emerald-400' : conf >= 45 ? 'text-amber-300' : 'text-rose-400'
                      }`}
                    >
                      {conf}/100
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <span className="truncate font-medium text-slate-200">
                      {conf < 42
                        ? 'Under Immediate Sack Threat'
                        : conf < 55
                        ? 'Growing Board Scrutiny'
                        : 'Board Backing Secure'}
                    </span>
                    {standingRow && standingRow.P > 0 && (
                      <span
                        className={`shrink-0 font-mono text-[10px] font-semibold tabular-nums ${
                          posDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {posDelta >= 0 ? `+${posDelta}` : posDelta} vs Exp
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Club Reputation & Morale Meters */}
          {(() => {
            const rep = Math.max(0, Math.min(5, club.reputation ?? 3));
            const moraleVal = Math.max(0, Math.min(100, club.morale ?? 75));
            const repLabel =
              rep >= 4.4 ? 'Global Giant' : rep >= 3.6 ? 'Top-Flight Contender' : rep >= 2.8 ? 'Established Club' : 'Challenger';
            const moraleLabel =
              moraleVal >= 85 ? 'Euphoric' : moraleVal >= 70 ? 'Confident' : moraleVal >= 55 ? 'Steady' : 'Under Pressure';
            return (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
                <div className="rounded border border-white/10 bg-[#121824] p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Club Reputation · <span className="text-amber-300">{repLabel}</span></span>
                    <span className="inline-flex items-center gap-1 font-mono font-bold text-amber-400 tabular-nums">
                      <StudioIcon name="star" size="xs" alt="Reputation" />
                      <span>{rep.toFixed(1)} / 5.0</span>
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div className="h-full bg-amber-400" style={{ width: `${(rep / 5) * 100}%` }} />
                  </div>
                </div>
                <div className="rounded border border-white/10 bg-[#121824] p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Clubhouse Morale · <span className="text-emerald-300">{moraleLabel}</span></span>
                    <span className="font-mono font-bold text-emerald-400 tabular-nums">
                      {moraleVal.toFixed(1)} / 100
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className={`h-full ${moraleVal >= 70 ? 'bg-emerald-400' : moraleVal >= 55 ? 'bg-sky-400' : 'bg-rose-400'}`}
                      style={{ width: `${moraleVal}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Recent 5-Match Form Strip */}
          {clubMatches.length > 0 && (() => {
            const last5 = clubMatches.slice(-5);
            const wins = last5.filter((m) => m.outcome === 'W').length;
            const draws = last5.filter((m) => m.outcome === 'D').length;
            const losses = last5.filter((m) => m.outcome === 'L').length;
            return (
              <div className="rounded-md border border-white/10 bg-[#121824] p-3.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                  <span className="font-display font-semibold text-slate-200">
                    Recent Form (Last {last5.length} Matches)
                  </span>
                  <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                    {wins}W · {draws}D · {losses}L
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
                  {last5.map((m, i) => {
                    const tone =
                      m.outcome === 'W'
                        ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-300'
                        : m.outcome === 'D'
                        ? 'border-amber-400/35 bg-amber-500/10 text-amber-300'
                        : 'border-rose-400/35 bg-rose-500/10 text-rose-300';
                    return (
                      <button
                        key={`${m.comp}_${m.stage}_${i}`}
                        type="button"
                        onClick={() =>
                          onInspect({
                            kind: 'match',
                            match: m.match,
                            title: `${m.comp} · ${m.stage}`,
                            subtitle: m.match.motm ? `MOTM: ${m.match.motm}` : undefined,
                          })
                        }
                        className="flex items-center justify-between gap-2 rounded border border-white/10 bg-[#0B0F17]/70 px-2.5 py-2 text-left hover:border-amber-400/40 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-medium text-slate-200">
                            <span className="font-mono text-[10px] text-slate-500 mr-1">
                              {m.isHome ? 'vs' : '@'}
                            </span>
                            {m.opponent}
                          </div>
                          <div className="font-mono text-[10px] text-slate-400 tabular-nums truncate">
                            <span className="text-amber-300/90">{formatWeekTag(m.calWeek ?? m.match)}</span> · {m.scoreFor}–{m.scoreAgainst} · {m.comp}
                          </div>
                        </div>
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded border font-mono text-[11px] font-bold ${tone}`}
                        >
                          {m.outcome}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* Trophy Cabinet */}
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
              {[
                { label: 'League Titles (T1)', val: club.trophies?.league_titles ?? 0 },
                { label: 'Tier 2 Titles', val: club.trophies?.tier2_titles ?? 0 },
                {
                  label: 'Domestic Cups',
                  val: club.trophies?.domestic_cup_titles ?? 0,
                  onClick: () =>
                    onInspect({
                      kind: 'competition',
                      compType: 'domestic_cup',
                      id:
                        getLeagueTier(league, state.players?.[league]) === 2
                          ? getPairedLeague(league, state.players?.[league]) || league
                          : league,
                    }),
                },
                {
                  label: 'Champions Cup',
                  val: club.trophies?.champions_cup_titles ?? 0,
                  onClick: () => onInspect({ kind: 'competition', compType: 'champions_cup' }),
                },
                {
                  label: '2nd ChCup',
                  val: club.trophies?.second_champions_cup_titles ?? 0,
                  onClick: () => onInspect({ kind: 'competition', compType: 'second_champions_cup' }),
                },
                {
                  label: 'Cont. Finals',
                  val: (club.trophies?.champions_cup_finals ?? 0) + (club.trophies?.second_champions_cup_finals ?? 0),
                },
                {
                  label: 'Club World Cup',
                  val: club.trophies?.cwc_titles ?? 0,
                  onClick: () => onInspect({ kind: 'competition', compType: 'cwc' }),
                },
              ].map((item) => (
                <div
                  key={item.label}
                  onClick={item.onClick}
                  className={`rounded border border-white/10 bg-[#121824] p-3 text-center ${
                    item.onClick ? 'cursor-pointer hover:border-amber-400/40 transition-colors' : ''
                  }`}
                >
                  <div className="text-[11px] text-slate-400">{item.label}</div>
                  <div className="mt-1 font-mono text-lg font-bold text-amber-400 tabular-nums">{item.val}</div>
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
              {(() => {
                const mod = STYLE_MODS[club.playing_style];
                return mod ? (
                  <div className="mt-1 font-mono text-slate-400 tabular-nums">
                    Style Bias: ATT {mod.att >= 0 ? '+' : ''}
                    {mod.att.toFixed(1)} · MID {mod.mid >= 0 ? '+' : ''}
                    {mod.mid.toFixed(1)} · DEF {mod.def >= 0 ? '+' : ''}
                    {mod.def.toFixed(1)}
                  </div>
                ) : null;
              })()}
              <div className="mt-1.5 text-slate-400 font-mono tabular-nums">
                Squad Value: {formatMarketValue(squadMetrics.totalValue)} · Avg OVR {squadMetrics.avgOvr.toFixed(1)}
              </div>
            </div>

            <div className="rounded-md border border-white/10 bg-[#121824] p-4 text-xs space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Manager Dossier</span>
                <button
                  type="button"
                  onClick={() => setTab('strategy')}
                  className="font-mono text-[11px] font-semibold text-amber-400 hover:text-amber-300"
                >
                  Long-Term Blueprint →
                </button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {club.manager?.nationality && (
                    <NationFlag
                      nation={club.manager.nationality}
                      size="xs"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      club.manager?.name &&
                      onInspect({
                        kind: 'manager',
                        id: club.manager.id,
                        name: club.manager.name,
                        club: name,
                        league,
                        status: 'active',
                      })
                    }
                    className="font-display text-base font-semibold text-slate-100 hover:text-amber-400 truncate text-left"
                  >
                    {club.manager?.name} ({club.manager?.age}yo)
                  </button>
                </div>
                <span className="rounded border border-amber-400/35 bg-amber-400/10 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-300 tabular-nums">
                  RTG {club.manager?.rating ?? 70}
                </span>
              </div>
              <div className="font-mono text-slate-300 tabular-nums">
                {club.manager?.preferred_style}
                {club.manager?.adaptability !== undefined && (
                  <span className="ml-2 text-amber-300">· Adapt {club.manager.adaptability}/20</span>
                )}
                <span className="ml-2 text-emerald-300">
                  · ${club.manager?.weekly_wage ?? 25}K/wk ({club.manager?.contract_years_remaining ?? 2}y)
                </span>
              </div>
              {club.manager?.tactical_dna && (
                <div className="font-mono text-[11px] text-emerald-300/90 tabular-nums">
                  DNA: {club.manager.tactical_dna.mentality_tendency} · {club.manager.tactical_dna.primary_style} ({club.manager.tactical_dna.preferred_formation})
                </div>
              )}
              <div className="font-mono text-slate-400 tabular-nums">
                Boost: ATT {club.manager?.tactic_bonus?.att >= 0 ? '+' : ''}
                {club.manager?.tactic_bonus?.att} · MID {club.manager?.tactic_bonus?.mid >= 0 ? '+' : ''}
                {club.manager?.tactic_bonus?.mid} · DEF {club.manager?.tactic_bonus?.def >= 0 ? '+' : ''}
                {club.manager?.tactic_bonus?.def} · Tenure {club.manager?.years_at_club ?? 0}y
              </div>
              {(() => {
                const conf = club.manager?.board_confidence ?? 68;
                const expPos = club.manager?.expected_league_pos ?? blueprint.expectedLeaguePos;
                const confColor =
                  conf >= 72
                    ? 'text-emerald-400'
                    : conf >= 48
                    ? 'text-amber-300'
                    : 'text-rose-400';
                const cs = club.manager?.career_stats;
                return (
                  <div className="pt-1 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                    <span>
                      Board Confidence:{' '}
                      <strong className={confColor}>{conf}/100</strong>{' '}
                      <span className="text-slate-500">
                        (Target {expPos}{posSuffix(expPos)})
                      </span>
                    </span>
                    {cs && cs.matches > 0 && (
                      <span className="text-slate-400">
                        Career {cs.wins}W-{cs.draws}D-{cs.losses}L
                        {cs.league_titles + cs.champions_cups > 0
                          ? ` · ${cs.league_titles + cs.champions_cups} Major`
                          : ''}
                      </span>
                    )}
                  </div>
                );
              })()}
              {cupRunLabels.length > 0 && (
                <div className="font-mono text-[11px] text-amber-300">
                  {cupRunLabels.map((cr) => `${cr.comp}: ${cr.stage}`).join(' · ')}
                </div>
              )}
            </div>
          </div>

          <TacticalProfilePanel
            styleName={club.playing_style}
            inFormation={club.in_possession_formation}
            outFormation={club.out_of_possession_formation}
            state={state}
          />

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

          {/* Pending Pre-Agreed Arrivals & Departures */}
          {state.live_season && (() => {
            const allPending = [
              ...(state.live_season.preAgreedTransfers || []),
              ...(state.live_season.nextSummerPreAgreed || []),
            ];
            const incoming = allPending.filter((pt) => pt.to === name);
            const outgoing = allPending.filter((pt) => pt.from === name);
            if (incoming.length === 0 && outgoing.length === 0) return null;
            return (
              <section className="border-t border-white/10 pt-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-semibold text-sky-300">
                    Pending Pre-Agreed Transfers ({incoming.length + outgoing.length})
                  </h3>
                  <span className="text-[11px] text-slate-400">
                    Registered for next window open
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
                  {incoming.map((pt) => (
                    <div
                      key={`in-${pt.id}`}
                      className="flex items-center justify-between gap-2 rounded border border-emerald-400/25 bg-emerald-500/[0.06] px-3 py-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-emerald-400">+</span>
                          <button
                            type="button"
                            onClick={() =>
                              onInspect({
                                kind: 'player',
                                name: pt.playerName,
                                club: pt.from,
                                league: pt.fromLg,
                                id: pt.playerId,
                              })
                            }
                            className="truncate font-semibold text-slate-100 hover:text-amber-400 hover:underline"
                          >
                            {pt.playerName}
                          </button>
                          <span className="font-mono text-[10px] text-slate-400">
                            ({pt.playerPos} · {pt.playerOvr})
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-400 truncate">
                          From {pt.from} ({pt.fromLg}) · {pt.effectiveWindow} S{pt.effectiveSeason}
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-[11px] text-emerald-300 tabular-nums">
                        {pt.isFreeAgent ? 'Free' : `$${pt.feeM.toFixed(1)}M`}
                      </span>
                    </div>
                  ))}
                  {outgoing.map((pt) => (
                    <div
                      key={`out-${pt.id}`}
                      className="flex items-center justify-between gap-2 rounded border border-amber-400/25 bg-amber-400/[0.05] px-3 py-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-amber-400">-</span>
                          <button
                            type="button"
                            onClick={() =>
                              onInspect({
                                kind: 'player',
                                name: pt.playerName,
                                club: pt.from,
                                league: pt.fromLg,
                                id: pt.playerId,
                              })
                            }
                            className="truncate font-semibold text-slate-100 hover:text-amber-400 hover:underline"
                          >
                            {pt.playerName}
                          </button>
                          <span className="font-mono text-[10px] text-slate-400">
                            ({pt.playerPos} · {pt.playerOvr})
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-400 truncate">
                          To {pt.to} ({pt.toLg}) · {pt.effectiveWindow} S{pt.effectiveSeason}
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-[11px] text-amber-300 tabular-nums">
                        {pt.isFreeAgent ? 'Free' : `$${pt.feeM.toFixed(1)}M`}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            );
          })()}

          {/* Active Loan Deals (In & Out) */}
          {(loanActivity.loanedIn.length > 0 || loanActivity.loanedOut.length > 0) && (
            <section className="border-t border-white/10 pt-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-semibold text-emerald-300">
                  Active Loans ({loanActivity.loanedIn.length} In · {loanActivity.loanedOut.length} Out)
                </h3>
                <span className="text-[11px] text-slate-400">
                  Season-end return &amp; buy-option clauses resolved in June
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
                {loanActivity.loanedIn.map((p) => (
                  <div
                    key={`lin-${p.id}`}
                    className="flex items-center justify-between gap-2 rounded border border-emerald-400/25 bg-emerald-500/[0.06] px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-bold text-emerald-400">IN</span>
                        <button
                          type="button"
                          onClick={() => onInspect({ kind: 'player', name: p.name, club: name, league, id: p.id })}
                          className="truncate font-semibold text-slate-100 hover:text-amber-400 hover:underline"
                        >
                          {p.name}
                        </button>
                        <span className="font-mono text-[10px] text-slate-400">
                          ({p.position} · {p.overall})
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400 truncate">
                        From{' '}
                        <button
                          type="button"
                          onClick={() =>
                            onInspect({
                              kind: 'club',
                              name: p.loan_info!.parentClub,
                              league: p.loan_info!.parentLeague,
                            })
                          }
                          className="text-sky-300 hover:underline"
                        >
                          {p.loan_info!.parentClub}
                        </button>{' '}
                        ({p.loan_info!.parentLeague}) · Wage {p.loan_info!.wageSplitPct}%
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] text-emerald-300 tabular-nums">
                      {p.loan_info!.optionToBuyM != null ? `Opt $${p.loan_info!.optionToBuyM.toFixed(1)}M` : 'Dry Loan'}
                    </span>
                  </div>
                ))}
                {loanActivity.loanedOut.map(({ player: p, currentClub, currentLeague }) => (
                  <div
                    key={`lout-${p.id}`}
                    className="flex items-center justify-between gap-2 rounded border border-sky-400/25 bg-sky-500/[0.06] px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-bold text-sky-400">OUT</span>
                        <button
                          type="button"
                          onClick={() =>
                            onInspect({
                              kind: 'player',
                              name: p.name,
                              club: currentClub,
                              league: currentLeague,
                              id: p.id,
                            })
                          }
                          className="truncate font-semibold text-slate-100 hover:text-amber-400 hover:underline"
                        >
                          {p.name}
                        </button>
                        <span className="font-mono text-[10px] text-slate-400">
                          ({p.position} · {p.overall}/{p.potential})
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400 truncate">
                        At{' '}
                        <button
                          type="button"
                          onClick={() => onInspect({ kind: 'club', name: currentClub, league: currentLeague })}
                          className="text-amber-300 hover:underline"
                        >
                          {currentClub}
                        </button>{' '}
                        ({currentLeague}) · {p.season_stats?.apps || 0} apps ({p.season_stats?.goals || 0}G)
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] text-sky-300 tabular-nums">
                      {p.loan_info?.optionToBuyM != null ? `Opt $${p.loan_info.optionToBuyM.toFixed(1)}M` : 'Development'}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Squad Unit Strengths & Future Outlook */}
          <section className="border-t border-white/10 pt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-sm font-semibold text-slate-100">
                Positional Unit Strength &amp; Squad Development
              </h3>
              <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                U21: {squadMetrics.u21Count} · Prime: {squadMetrics.primeCount} · 29+: {squadMetrics.vetCount} · Top U21 Prospects: {squadMetrics.topProspects}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {squadMetrics.units.map((u) => (
                <div key={u.unit} className="rounded border border-white/10 bg-[#121824] p-3">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>{u.unit} Unit</span>
                    <span className="font-mono tabular-nums">{u.count} pl</span>
                  </div>
                  <div className="mt-1 font-mono text-base font-bold text-amber-400 tabular-nums">
                    {u.avg.toFixed(1)}
                    <span className="ml-1.5 text-[11px] font-normal text-slate-400">top {u.best}</span>
                  </div>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2.5 text-xs font-mono tabular-nums">
              <div className="rounded border border-white/10 bg-[#121824] px-3 py-2 flex items-center justify-between">
                <span className="font-sans text-slate-400">Rising</span>
                <span className="font-bold text-emerald-400">{squadMetrics.risingCount}</span>
              </div>
              <div className="rounded border border-white/10 bg-[#121824] px-3 py-2 flex items-center justify-between">
                <span className="font-sans text-slate-400">Steady / Peak</span>
                <span className="font-bold text-amber-300">{squadMetrics.steadyCount}</span>
              </div>
              <div className="rounded border border-white/10 bg-[#121824] px-3 py-2 flex items-center justify-between">
                <span className="font-sans text-slate-400">Declining</span>
                <span className="font-bold text-red-400">{squadMetrics.decliningCount}</span>
              </div>
            </div>
          </section>

          {/* Club-Trained Positional Retraining Summary */}
          <section className="rounded-lg border border-white/10 bg-[#121824] p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-100">
                  Club-Trained Positions ({clubTrainedStats.trainedPlayers.length} Players)
                </h3>
                <p className="text-[11px] text-slate-400">
                  Players coached by {name} into a new secondary position ({clubTrainedStats.atClubCount} at club · {clubTrainedStats.movedCount} moved elsewhere)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTab('squad')}
                className="rounded border border-white/15 bg-[#0B0F17] px-2.5 py-1 text-[11px] font-medium text-emerald-300 hover:bg-white/5"
              >
                View Full Breakdown →
              </button>
            </div>
            {clubTrainedStats.byPosition.length === 0 ? (
              <div className="text-xs text-slate-500">
                No players have been retrained into a new position by {name} yet.
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {clubTrainedStats.byPosition.map((bp) => (
                  <div
                    key={bp.pos}
                    className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-mono tabular-nums"
                  >
                    <span className="font-bold text-emerald-300">{bp.pos}</span>
                    <span className="ml-1.5 text-slate-300">×{bp.total}</span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Club Leadership, U21 Mentorship & Fierce Rivalries */}
          {(() => {
            const captain = roster.find((p) => p.is_captain || (club.captain_id && p.id === club.captain_id)) || null;
            const viceCaptain =
              roster.find((p) => p.is_vice_captain || (club.vice_captain_id && p.id === club.vice_captain_id)) || null;
            const mentorPairs = roster
              .filter((p) => Boolean(p.mentored_by?.mentorName))
              .sort((a, b) => (b.potential ?? b.overall) - (a.potential ?? a.overall));
            const rivalries = [...(club.rivalries || [])].sort(
              (a, b) => (b.isHistoric ? 1 : 0) - (a.isHistoric ? 1 : 0) || b.intensity - a.intensity
            );
            const findClubLeague = (clubName: string): string => {
              for (const [lgCode, lgInfo] of Object.entries(state.players || {})) {
                if (lgInfo.clubs?.[clubName]) return lgCode;
              }
              return league;
            };

            return (
              <section className="border-t border-white/10 pt-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-slate-100">
                      Club Leadership, U21 Mentorship &amp; Rivalries
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      On-field captaincy composure · Veteran-to-U21 growth links · Historic &amp; emerging derby H2H
                    </p>
                  </div>
                  <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                    {mentorPairs.length} Mentorship{mentorPairs.length === 1 ? '' : 's'} · {rivalries.length} Rival{rivalries.length === 1 ? '' : 's'}
                  </span>
                </div>

                {/* Captain & Vice-Captain */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 text-xs">
                  {[
                    { roleLabel: 'Club Captain (C)', tag: 'C', player: captain, tone: 'text-amber-400' },
                    { roleLabel: 'Vice-Captain (VC)', tag: 'VC', player: viceCaptain, tone: 'text-sky-300' },
                  ].map((item) => (
                    <div
                      key={item.roleLabel}
                      className="rounded-md border border-white/10 bg-[#121824] px-3.5 py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-[11px] text-slate-400">{item.roleLabel}</div>
                        {item.player ? (
                          <button
                            type="button"
                            onClick={() =>
                              onInspect({
                                kind: 'player',
                                name: item.player!.name,
                                club: name,
                                league,
                                id: item.player!.id,
                              })
                            }
                            className="mt-0.5 truncate font-semibold text-slate-100 hover:text-amber-400 text-left block"
                          >
                            [{item.tag}] {item.player.name}{' '}
                            <span className="font-mono text-[11px] font-normal text-slate-400">
                              ({item.player.position} · {item.player.age}yo)
                            </span>
                          </button>
                        ) : (
                          <div className="mt-0.5 text-slate-500">Assigned on next roster sync</div>
                        )}
                      </div>
                      {item.player && (
                        <div className="shrink-0 text-right font-mono tabular-nums">
                          <div className={`text-sm font-bold ${item.tone}`}>{item.player.overall} OVR</div>
                          <div className="text-[10px] text-slate-400">
                            Comp {item.player.attributes?.Composure ?? 65}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Active U21 Mentorships */}
                {mentorPairs.length > 0 && (
                  <div className="rounded-md border border-white/10 bg-[#121824] p-3.5 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
                      <span className="font-semibold text-slate-200">Active U21 Mentorship Pairs</span>
                      <span className="font-mono text-[11px] text-emerald-400 tabular-nums">
                        +18% dev rate · +4% breakthrough
                      </span>
                    </div>
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {mentorPairs.map((mentee) => {
                        const mentorObj = roster.find(
                          (m) => m.id === mentee.mentored_by?.mentorId || m.name === mentee.mentored_by?.mentorName
                        );
                        return (
                          <div
                            key={mentee.id || mentee.name}
                            className="flex items-center justify-between gap-2 py-1 border-b border-white/5 last:border-b-0"
                          >
                            <button
                              type="button"
                              onClick={() =>
                                onInspect({
                                  kind: 'player',
                                  name: mentee.name,
                                  club: name,
                                  league,
                                  id: mentee.id,
                                })
                              }
                              className="truncate text-left font-medium text-slate-100 hover:text-amber-400"
                            >
                              {mentee.name}{' '}
                              <span className="font-mono text-[10px] text-slate-400">
                                ({mentee.position} · {mentee.age}yo)
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onInspect({
                                  kind: 'player',
                                  name: mentee.mentored_by!.mentorName,
                                  club: name,
                                  league,
                                  id: mentorObj?.id ?? mentee.mentored_by!.mentorId,
                                })
                              }
                              className="shrink-0 font-mono text-[11px] text-sky-300 hover:text-amber-400 hover:underline truncate max-w-[160px]"
                              title={`Mentored by ${mentee.mentored_by!.mentorName}`}
                            >
                              ← {mentee.mentored_by!.mentorName}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Fierce Rivalries & Derby Ledger */}
                <div className="rounded-md border border-white/10 bg-[#121824] p-3.5 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
                    <span className="font-semibold text-slate-200">Rivalries &amp; Derby Record</span>
                    <div className="flex items-center gap-3">
                      <span className="text-[11px] text-slate-400">
                        +Gate demand &amp; 1.45x derby intensity
                      </span>
                      {rivalries.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setCompFilter('Derbies');
                            setTab('results');
                          }}
                          className="text-[11px] font-medium text-amber-400 hover:underline whitespace-nowrap shrink-0"
                        >
                          All Derby Matches →
                        </button>
                      )}
                    </div>
                  </div>
                  {rivalries.length === 0 ? (
                    <div className="text-slate-500">
                      No active historic or emergent rivalries forged yet — close title races, knockout clashes, or marquee transfers ignite new feuds.
                    </div>
                  ) : (
                    <div className="divide-y divide-white/5">
                      {rivalries.map((r) => {
                        const oppLg = findClubLeague(r.opponent);
                        const seasonMeetings = clubMatches.filter((cm) => cm.opponent === r.opponent);
                        const archivedMeetings = (r.recent_matches || []).slice(0, 4).map((am) => {
                          const isHome = am.home === name;
                          const scoreFor = isHome ? am.hg : am.ag;
                          const scoreAgainst = isHome ? am.ag : am.hg;
                          const outcome: 'W' | 'D' | 'L' = am.winner
                            ? am.winner === name
                              ? 'W'
                              : 'L'
                            : scoreFor > scoreAgainst
                            ? 'W'
                            : scoreFor < scoreAgainst
                            ? 'L'
                            : 'D';
                          const pensLabel = am.pens
                            ? isHome
                              ? `${am.pens.H}-${am.pens.A}p`
                              : `${am.pens.A}-${am.pens.H}p`
                            : null;
                          return { ...am, isHome, scoreFor, scoreAgainst, outcome, pensLabel };
                        });
                        return (
                          <div key={r.opponent} className="py-2.5 space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onInspect({ kind: 'club', name: r.opponent, league: oppLg })
                                    }
                                    className="font-semibold text-slate-100 hover:text-amber-400 hover:underline"
                                  >
                                    {r.opponent}
                                  </button>
                                  <span className="text-[11px] text-slate-400">
                                    {r.label} · {r.isHistoric ? 'Historic Derby' : 'Dynamic Rivalry'}
                                  </span>
                                </div>
                                <div className="mt-0.5 text-[11px] text-slate-400">
                                  {r.reason}
                                </div>
                              </div>
                              <div className="shrink-0 text-right font-mono tabular-nums">
                                <div className="text-xs font-bold text-amber-400">
                                  Intensity {r.intensity}/100
                                </div>
                                <div className="text-[11px] text-slate-300">
                                  {(r.matches ?? 0) > 0
                                    ? `${r.wins ?? 0}W-${r.draws ?? 0}D-${r.losses ?? 0}L (${r.matches} GP)`
                                    : 'No meetings yet'}
                                </div>
                              </div>
                            </div>
                            {(seasonMeetings.length > 0 || archivedMeetings.length > 0) && (
                              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                {seasonMeetings.map((sm, sIdx) => (
                                  <button
                                    key={`cur-${sIdx}`}
                                    type="button"
                                    onClick={() =>
                                      onInspect({
                                        kind: 'match',
                                        match: sm.match,
                                        title: `${r.label} · ${sm.comp} (${sm.stage})`,
                                        subtitle: sm.match.motm ? `MOTM: ${sm.match.motm}` : undefined,
                                      })
                                    }
                                    className="rounded border border-amber-400/30 bg-[#0B0F17] px-2 py-0.5 font-mono text-[10px] text-slate-200 hover:border-amber-400 tabular-nums whitespace-nowrap"
                                    title={`Inspect ${sm.comp} ${sm.stage}`}
                                  >
                                    <span className="text-amber-300">{currentYear}</span>{' '}
                                    <span className="text-sky-300">{formatWeekTag(sm.calWeek ?? sm.match)}</span>{' '}
                                    {sm.isHome ? 'vs' : '@'}{' '}
                                    <span
                                      className={
                                        sm.outcome === 'W'
                                          ? 'text-emerald-400 font-semibold'
                                          : sm.outcome === 'L'
                                          ? 'text-rose-400 font-semibold'
                                          : 'text-slate-300'
                                      }
                                    >
                                      {sm.scoreFor}-{sm.scoreAgainst} {sm.outcome}
                                    </span>{' '}
                                    <span className="text-slate-500">({sm.stage})</span>
                                  </button>
                                ))}
                                {archivedMeetings
                                  .filter((am) => am.year !== currentYear || seasonMeetings.length === 0)
                                  .map((am, aIdx) => (
                                    <span
                                      key={`hist-${aIdx}`}
                                      className="rounded border border-white/10 bg-[#0B0F17]/70 px-2 py-0.5 font-mono text-[10px] text-slate-400 tabular-nums whitespace-nowrap"
                                    >
                                      {am.year} {am.isHome ? 'vs' : '@'}{' '}
                                      <span
                                        className={
                                          am.outcome === 'W'
                                            ? 'text-emerald-400'
                                            : am.outcome === 'L'
                                            ? 'text-rose-400'
                                            : 'text-slate-300'
                                        }
                                      >
                                        {am.scoreFor}-{am.scoreAgainst} {am.outcome}
                                      </span>
                                      {am.pensLabel ? ` (${am.pensLabel})` : ''}
                                      {am.competition ? ` · ${am.competition}` : ''}
                                    </span>
                                  ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </section>
            );
          })()}

          {/* Season Performance & Home/Away Split */}
          {seasonAnalytics && (
            <section className="border-t border-white/10 pt-4 space-y-3">
              <h3 className="font-display text-sm font-semibold text-slate-100">
                Season Match Analytics ({seasonAnalytics.played} Matches)
              </h3>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 text-xs">
                {[
                  ['Goals For / Against', `${seasonAnalytics.gfPerGame} / ${seasonAnalytics.gaPerGame}`],
                  ['xG For / Against', `${seasonAnalytics.xgfPerGame} / ${seasonAnalytics.xgaPerGame}`],
                  [
                    'G - xG Delta',
                    seasonAnalytics.xgDelta !== null
                      ? `${seasonAnalytics.xgDelta >= 0 ? '+' : ''}${seasonAnalytics.xgDelta.toFixed(1)}`
                      : '—',
                  ],
                  ['Possession · Clean Sheets', `${seasonAnalytics.avgPoss}% · ${seasonAnalytics.cleanSheets} CS`],
                ].map(([lbl, val]) => (
                  <div key={String(lbl)} className="rounded border border-white/10 bg-[#121824] p-3">
                    <div className="text-[11px] text-slate-400">{lbl}</div>
                    <div className="mt-1 font-mono text-sm font-bold text-slate-100 tabular-nums">{val}</div>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 text-xs font-mono tabular-nums">
                {[
                  { label: 'Home Record', data: seasonAnalytics.home },
                  { label: 'Away Record', data: seasonAnalytics.away },
                ].map((side) => (
                  <div
                    key={side.label}
                    className="rounded border border-white/10 bg-[#121824] px-3.5 py-2.5 flex items-center justify-between"
                  >
                    <span className="font-sans text-slate-400">{side.label}</span>
                    <span className="text-slate-100">
                      {side.data.w}W-{side.data.d}D-{side.data.l}L · {side.data.gf}:{side.data.ga}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Club Icons & Peak Alumni */}
          {clubLegends.length > 0 && (
            <section className="border-t border-white/10 pt-4 space-y-2.5">
              <h3 className="font-display text-sm font-semibold text-slate-100">
                Club Icons &amp; Peak Era Alumni
              </h3>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
                {clubLegends.map((leg) => (
                  <button
                    key={`${leg.name}-${leg.status}`}
                    type="button"
                    onClick={() => onInspect({ kind: 'player', name: leg.name, retired: leg.status === 'retired' })}
                    className="rounded border border-white/10 bg-[#121824] px-3 py-2 text-left hover:border-amber-400/40 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-slate-100 truncate">
                        {leg.name} <span className="font-mono text-[11px] text-slate-400">({leg.pos})</span>
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {leg.status === 'retired' ? 'Retired Legend' : leg.currentClub || name}
                        {leg.bdorWins > 0 ? ` · ${leg.bdorWins}x BdO` : ''}
                      </div>
                    </div>
                    <span className="font-mono font-bold text-amber-400 tabular-nums shrink-0">
                      {leg.peakOvr} Peak
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* SUB-PAGE 2: SQUAD & TACTICS */}
      {tab === 'squad' && (
        <div className="space-y-5">
          {/* Squad Health Metrics */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            {[
              ['Avg OVR', squadMetrics.avgOvr.toFixed(1), 'text-slate-100'],
              ['Top-11 OVR', squadMetrics.top11Ovr.toFixed(1), 'text-amber-400'],
              ['Avg Age', `${squadMetrics.avgAge.toFixed(1)}y`, 'text-slate-100'],
              ['Total Value', formatMarketValue(squadMetrics.totalValue), 'text-slate-100'],
              [
                'Squad Fitness',
                `${Math.round(squadMetrics.avgCondition)}% · Shp ${Math.round(squadMetrics.avgSharpness)}%`,
                getConditionStatus(squadMetrics.avgCondition).textClass,
              ],
              ['Expiring / Inj', `${squadMetrics.expiring} Exp · ${squadMetrics.injuredNow} Inj`, 'text-slate-100'],
            ].map(([lbl, val, tone]) => (
              <div key={String(lbl)} className="rounded border border-white/10 bg-[#121824] p-2.5">
                <div className="text-[11px] text-slate-400">{lbl}</div>
                <div className={`mt-0.5 font-mono text-xs font-bold tabular-nums ${tone}`}>{val}</div>
              </div>
            ))}
          </div>

          {(squadMetrics.rotationAlertCount > 0 || squadMetrics.rustyCount > 0) && (
            <div
              className={`flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs ${
                squadMetrics.criticalRiskCount > 0
                  ? 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                  : squadMetrics.fatiguedCount > 0
                  ? 'border-orange-500/40 bg-orange-500/10 text-orange-200'
                  : 'border-amber-500/35 bg-amber-500/10 text-amber-200'
              }`}
            >
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  <strong className="font-semibold">Congestion &amp; Sharpness Watch:</strong>{' '}
                  {squadMetrics.criticalRiskCount > 0
                    ? `${squadMetrics.criticalRiskCount} exhausted (<50%, 2.8x inj)`
                    : null}
                  {squadMetrics.criticalRiskCount > 0 && squadMetrics.fatiguedCount > squadMetrics.criticalRiskCount ? ' · ' : null}
                  {squadMetrics.fatiguedCount > squadMetrics.criticalRiskCount
                    ? `${squadMetrics.fatiguedCount - squadMetrics.criticalRiskCount} fatigued (<70%, 1.6x inj)`
                    : null}
                  {squadMetrics.rotationAlertCount > squadMetrics.fatiguedCount
                    ? `${squadMetrics.fatiguedCount > 0 ? ' · ' : ''}${squadMetrics.rotationAlertCount - squadMetrics.fatiguedCount} rotation advised (<72%)`
                    : null}
                  {squadMetrics.rustyCount > 0
                    ? `${squadMetrics.rotationAlertCount > 0 ? ' · ' : ''}${squadMetrics.rustyCount} rusty (<60% sharpness)`
                    : null}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSortBy('cond')}
                className="rounded border border-white/20 bg-[#0B0F17]/70 px-2 py-0.5 text-[11px] font-semibold text-slate-100 hover:bg-white/10"
              >
                Sort by Lowest Fit
              </button>
            </div>
          )}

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
                  <option value="cond">Sort: Condition (Lowest)</option>
                  <option value="sharp">Sort: Sharpness (Lowest)</option>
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
                      <th className="px-2 py-2">Fit</th>
                      <th className="px-2 py-2 text-right">Shp</th>
                      <th className="px-2 py-2 text-right">Trend</th>
                      <th className="px-2 py-2 text-right">G</th>
                      <th className="px-2 py-2 text-right">A</th>
                      <th className="px-2 py-2 text-right">Avg</th>
                      <th className="px-3 py-2 text-right">Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {filteredRoster.map((p) => {
                      const avg = playerAvgRating(p);
                      const fc = squadMetrics.forecastMap.get(p.id || p.name);
                      const condStatus = getConditionStatus(getPlayerCondition(p));
                      const sharpStatus = getSharpnessStatus(getPlayerSharpness(p));
                      const trendColor =
                        fc?.status === 'Rising'
                          ? 'text-emerald-400'
                          : fc?.status === 'Declining' || fc?.status === 'Steep Decline'
                          ? 'text-red-400'
                          : 'text-slate-400';
                      return (
                        <tr
                          key={p.id}
                          onClick={() => onInspect({ kind: 'player', name: p.name, club: name, league, id: p.id })}
                          className="cursor-pointer hover:bg-white/[0.04]"
                        >
                          <td className="px-3 py-2">
                            <div className="flex items-center gap-1.5 font-medium text-slate-100">
                              <span>{p.name}</span>
                              {p.loan_info?.active && (
                                <span
                                  title={`On loan from ${p.loan_info.parentClub} (${p.loan_info.parentLeague})`}
                                  className="rounded border border-emerald-400/35 bg-emerald-500/15 px-1 py-0.2 font-mono text-[9px] font-semibold text-emerald-300"
                                >
                                  LOAN
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-1">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onInspect({
                                    kind: 'nation',
                                    name: normalizeNationality(p.nationality, league, p.id || p.name),
                                  });
                                }}
                                className="inline-flex items-center gap-1 hover:text-amber-400"
                              >
                                <NationFlag nation={p.nationality} leagueHint={league} size="xs" />
                                <span>{getNationCode(p.nationality)}</span>
                              </button>
                              <span>·</span>
                              <span>
                                {p.squad_role} · {p.contract_years_remaining}y
                              </span>
                              {(p.internationalStats?.caps || 0) > 0 && (
                                <span className="font-mono text-sky-400">
                                  · {p.internationalStats!.caps} caps
                                </span>
                              )}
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
                          <td className="px-2 py-2 whitespace-nowrap" title={`${condStatus.label} (${condStatus.value}%)`}>
                            <div className="flex items-center gap-1.5">
                              <div className="h-1.5 w-10 overflow-hidden rounded-full bg-white/10">
                                <div
                                  className={`h-full ${condStatus.barClass}`}
                                  style={{ width: `${condStatus.value}%` }}
                                />
                              </div>
                              <span className={`font-mono text-[11px] font-semibold tabular-nums ${condStatus.textClass}`}>
                                {condStatus.value}%
                              </span>
                              {condStatus.value < 70 && (
                                <AlertTriangle
                                  className={`h-3 w-3 shrink-0 ${
                                    condStatus.value < 50 ? 'text-rose-400' : 'text-orange-400'
                                  }`}
                                />
                              )}
                            </div>
                            {condStatus.needsRotation && (
                              <div className={`font-mono text-[9px] font-semibold ${condStatus.textClass}`}>
                                {condStatus.value < 50 ? '2.8x Inj' : condStatus.value < 70 ? '1.6x Inj' : 'Rotate'}
                              </div>
                            )}
                          </td>
                          <td className="px-2 py-2 text-right whitespace-nowrap" title={`${sharpStatus.label} (${sharpStatus.value}%)`}>
                            <div className={`font-mono text-[11px] font-semibold tabular-nums ${sharpStatus.textClass}`}>
                              {sharpStatus.value}%
                            </div>
                            {sharpStatus.isRusty && (
                              <div className="font-mono text-[9px] text-amber-300">Rusty</div>
                            )}
                          </td>
                          <td className={`px-2 py-2 text-right font-mono text-[11px] font-semibold tabular-nums ${trendColor}`}>
                            {fc ? fc.shortLabel : '—'}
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
                          <td
                            className="px-3 py-2 text-right font-mono tabular-nums text-slate-300 whitespace-nowrap"
                            title={getPlayerValuationSignal(p).tooltip}
                          >
                            {(() => {
                              const valSig = getPlayerValuationSignal(p);
                              return (
                                <div className="inline-flex flex-col items-end">
                                  <span>{formatMarketValue(p.market_value)}</span>
                                  {valSig.shortTag && (
                                    <span
                                      className={`inline-flex items-center gap-0.5 text-[9px] font-semibold ${valSig.textClass}`}
                                    >
                                      {valSig.isExpiringBargain ? (
                                        <Tag className="h-2.5 w-2.5 shrink-0" />
                                      ) : valSig.isFormSurge ? (
                                        <TrendingUp className="h-2.5 w-2.5 shrink-0" />
                                      ) : valSig.isFormSlump ? (
                                        <TrendingDown className="h-2.5 w-2.5 shrink-0" />
                                      ) : (
                                        <Lock className="h-2.5 w-2.5 shrink-0" />
                                      )}
                                      <span>{valSig.shortTag}</span>
                                    </span>
                                  )}
                                </div>
                              );
                            })()}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <TacticalProfilePanel
            styleName={club.playing_style}
            inFormation={club.in_possession_formation}
            outFormation={club.out_of_possession_formation}
            state={state}
          />

          {/* 8-Zone Positional Depth & Native/Backup/CT Coverage Matrix */}
          <section className="rounded-lg border border-white/10 bg-[#121824] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-100">
                  Positional Depth &amp; 3-Role Coverage Matrix
                </h3>
                <p className="text-[11px] text-slate-400">
                  Evaluates Native specialists plus viable Backup &amp; Club-Trained cover (skill ≥ 45) across all 8 tactical zones
                </p>
              </div>
              <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                {roster.length} total players
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {(
                [
                  { zone: 'GK', label: 'Goalkeeper', positions: ['GK'], minTarget: 2 },
                  { zone: 'CB', label: 'Center Back', positions: ['CB'], minTarget: 3 },
                  { zone: 'FB', label: 'Fullback / WB', positions: ['LB', 'RB', 'LWB', 'RWB'], minTarget: 2 },
                  { zone: 'DM', label: 'Defensive Mid', positions: ['CDM'], minTarget: 1 },
                  { zone: 'CM', label: 'Central Mid', positions: ['CM'], minTarget: 2 },
                  { zone: 'AM', label: 'Attacking Mid', positions: ['CAM'], minTarget: 1 },
                  { zone: 'W', label: 'Wingers / Wide', positions: ['LM', 'RM', 'LW', 'RW'], minTarget: 2 },
                  { zone: 'ST', label: 'Striker', positions: ['ST'], minTarget: 2 },
                ] as const
              ).map((z) => {
                const posSet = new Set<string>(z.positions);
                const natives = roster.filter((p) => posSet.has(p.position)).sort((a, b) => b.overall - a.overall);
                const coverPlayers = roster.filter(
                  (p) =>
                    !posSet.has(p.position) &&
                    ((p.backup_position && posSet.has(p.backup_position) && (p.backup_skill ?? 50) >= 45) ||
                      (p.club_trained_position && posSet.has(p.club_trained_position) && (p.club_trained_skill ?? 0) >= 45))
                );
                const bestOvr = natives[0]?.overall ?? (coverPlayers[0] ? Math.round(coverPlayers[0].overall * 0.9) : 0);
                const expiringInZone = natives.filter((p) => (p.contract_years_remaining ?? 5) <= 1).length;
                const avgZoneAge = natives.length
                  ? natives.reduce((s, p) => s + p.age, 0) / natives.length
                  : 0;
                const effectiveCount = natives.length + coverPlayers.length * 0.6;
                const status =
                  natives.length === 0 && coverPlayers.length === 0
                    ? { text: 'Gap', cls: 'text-rose-400' }
                    : effectiveCount < z.minTarget
                    ? { text: 'Thin', cls: 'text-amber-400' }
                    : expiringInZone >= Math.max(1, natives.length)
                    ? { text: 'Expiring', cls: 'text-orange-400' }
                    : avgZoneAge >= 30
                    ? { text: 'Aging', cls: 'text-yellow-300' }
                    : { text: 'Covered', cls: 'text-emerald-400' };

                return (
                  <div key={z.zone} className="rounded border border-white/10 bg-[#0B0F17]/75 p-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-slate-100">{z.zone}</span>
                      <span className={`font-mono text-[11px] font-semibold ${status.cls}`}>
                        {status.text}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">{z.label}</div>
                    <div className="mt-2 flex items-baseline justify-between font-mono tabular-nums">
                      <span className="text-slate-200">
                        <strong className="text-amber-400">{natives.length}</strong> Nat
                        {coverPlayers.length > 0 && (
                          <span className="text-sky-400"> +{coverPlayers.length} Cov</span>
                        )}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        Top {bestOvr > 0 ? bestOvr : '—'}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center justify-between text-[10px] font-mono text-slate-500 tabular-nums">
                      <span>{natives.length > 0 ? `Avg ${avgZoneAge.toFixed(1)}y` : 'No specialist'}</span>
                      {expiringInZone > 0 && <span className="text-rose-400">{expiringInZone} exp</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Club-Trained Position Development Section */}
          <section className="rounded-lg border border-white/10 bg-[#121824] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-100">
                  Club-Trained Position Development
                </h3>
                <p className="text-[11px] text-slate-400">
                  Total players drilled into a new tactical position by {name} and breakdown by trained role
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums">
                <span className="rounded border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-emerald-300 font-semibold">
                  {clubTrainedStats.trainedPlayers.length} Trained Total
                </span>
                <span className="text-slate-400">
                  {clubTrainedStats.atClubCount} Active · {clubTrainedStats.movedCount} Sold/Moved
                </span>
              </div>
            </div>

            {clubTrainedStats.byPosition.length > 0 && (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-6">
                {clubTrainedStats.byPosition.map((bp) => (
                  <div
                    key={bp.pos}
                    className="rounded border border-emerald-500/25 bg-[#0B0F17]/75 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center justify-between font-mono">
                      <span className="font-bold text-emerald-300">{bp.pos}</span>
                      <span className="font-bold text-slate-100 tabular-nums">{bp.total}</span>
                    </div>
                    <div className="mt-0.5 text-[10px] font-mono text-slate-400 tabular-nums">
                      {bp.atClub} here{bp.elsewhere > 0 ? ` · ${bp.elsewhere} away` : ''}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {clubTrainedStats.trainedPlayers.length === 0 ? (
              <div className="rounded border border-white/10 bg-[#0B0F17]/50 px-3 py-4 text-xs text-slate-500">
                No players currently carry a position drilled by {name}. Coaches only train new roles when squad depth has an unmet tactical slot gap.
              </div>
            ) : (
              <div className="overflow-x-auto rounded border border-white/10 bg-[#0B0F17]/60">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-left text-[11px] uppercase tracking-wider text-slate-500">
                      <th className="py-2 px-3">Player</th>
                      <th className="py-2 px-2">Conversion</th>
                      <th className="py-2 px-2 text-right">Skill</th>
                      <th className="py-2 px-2 text-right">Trained Apps</th>
                      <th className="py-2 px-2 text-right">Drilled</th>
                      <th className="py-2 px-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {clubTrainedStats.trainedPlayers.map((tp) => (
                      <tr key={`${tp.id || tp.name}_${tp.trainedPos}`} className="hover:bg-white/[0.03]">
                        <td className="py-2 px-3">
                          <button
                            type="button"
                            onClick={() =>
                              onInspect({
                                kind: 'player',
                                name: tp.name,
                                club: tp.currentClub,
                                league: tp.currentLeague,
                                id: tp.id,
                              })
                            }
                            className="font-medium text-slate-100 hover:text-amber-400 text-left"
                          >
                            {tp.name}
                          </button>
                        </td>
                        <td className="py-2 px-2 font-mono tabular-nums">
                          <span className="text-amber-400">{tp.nativePos}</span>
                          <span className="mx-1 text-slate-500">→</span>
                          <span className="font-bold text-emerald-300">{tp.trainedPos}</span>
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-200">{tp.skill}</td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-300">{tp.apps}</td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-400">
                          {tp.season ?? '—'}
                        </td>
                        <td className="py-2 px-3 text-right text-[11px]">
                          {tp.isAtClub ? (
                            <span className="font-mono text-emerald-400">At Club</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                onInspect({
                                  kind: 'club',
                                  name: tp.currentClub,
                                  league: tp.currentLeague,
                                })
                              }
                              className="text-slate-300 hover:text-amber-300"
                            >
                              Now at {tp.currentClub}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {clubTrainedStats.trainedElsewhereAtClub.length > 0 && (
              <div className="rounded border border-white/10 bg-[#0B0F17]/40 px-3 py-2 text-[11px] text-slate-400">
                <span className="font-semibold text-slate-300">Signed with prior club-trained roles: </span>
                {clubTrainedStats.trainedElsewhereAtClub.map((te, idx) => (
                  <span key={`${te.id || te.name}_ext`}>
                    {idx > 0 ? ' · ' : ''}
                    <button
                      type="button"
                      onClick={() =>
                        onInspect({ kind: 'player', name: te.name, club: name, league, id: te.id })
                      }
                      className="text-slate-200 hover:text-amber-300"
                    >
                      {te.name}
                    </button>{' '}
                    <span className="font-mono text-emerald-300">({te.trainedPos}</span>
                    <span className="text-slate-500"> by {te.trainer})</span>
                  </span>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* SUB-PAGE: MANAGER & BOARD LONG-TERM SEASON PLAN */}
      {tab === 'strategy' && (() => {
        const stanceBadge: Record<string, { label: string; cls: string }> = {
          WARCHEST_PUSH: { label: 'Warchest Push', cls: 'border-amber-400/45 bg-amber-400/15 text-amber-300' },
          STRATEGIC_UPGRADE: { label: 'Infrastructure Upgrade', cls: 'border-sky-400/45 bg-sky-500/15 text-sky-300' },
          BALANCED_GROWTH: { label: 'Balanced Growth', cls: 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300' },
          ACADEMY_PIPELINE: { label: 'Academy Pipeline', cls: 'border-cyan-400/45 bg-cyan-500/15 text-cyan-300' },
          FFP_AUSTERITY: { label: 'FFP Austerity', cls: 'border-rose-400/45 bg-rose-500/15 text-rose-300' },
        };
        const actionMeta: Record<ManagerPlayerAction, { label: string; cls: string }> = {
          CORNERSTONE: { label: 'Cornerstone', cls: 'border-amber-400/45 bg-amber-400/15 text-amber-300' },
          KEY_STARTER: { label: 'Key Starter', cls: 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300' },
          WONDERKID_FAST_TRACK: { label: 'Wonderkid Fast-Track', cls: 'border-sky-400/45 bg-sky-500/15 text-sky-300' },
          SUCCESSION_HEIR: { label: 'Succession Heir', cls: 'border-cyan-400/45 bg-cyan-500/15 text-cyan-300' },
          ROTATION_BRIDGE: { label: 'Rotation Bridge', cls: 'border-slate-400/35 bg-white/5 text-slate-200' },
          EXTEND_URGENT: { label: 'Extend Urgent', cls: 'border-violet-400/45 bg-violet-500/15 text-violet-300' },
          SELL_HIGH: { label: 'Sell High', cls: 'border-orange-400/45 bg-orange-500/15 text-orange-300' },
          EXPIRING_CASHOUT: { label: 'Expiring Cash-Out', cls: 'border-rose-400/45 bg-rose-500/15 text-rose-300' },
          POSITION_CONVERSION: { label: 'Position Conversion', cls: 'border-indigo-400/45 bg-indigo-500/15 text-indigo-300' },
          SURPLUS_OFFLOAD: { label: 'Surplus Offload', cls: 'border-red-500/45 bg-red-500/15 text-red-300' },
          TWILIGHT_MENTOR: { label: 'Twilight Mentor', cls: 'border-teal-400/45 bg-teal-500/15 text-teal-300' },
        };
        const stMeta = stanceBadge[blueprint.financialStance] || {
          label: blueprint.financialStance,
          cls: 'border-white/15 bg-white/5 text-slate-200',
        };
        const filteredPlans = blueprint.playerPlans.filter((pp) => {
          if (planFilter === 'ALL') return true;
          if (planFilter === 'CORE') return pp.action === 'CORNERSTONE' || pp.action === 'KEY_STARTER' || pp.action === 'TWILIGHT_MENTOR';
          if (planFilter === 'YOUTH') return pp.action === 'WONDERKID_FAST_TRACK' || pp.action === 'SUCCESSION_HEIR' || pp.action === 'ROTATION_BRIDGE';
          if (planFilter === 'CONTRACTS_SALES') return pp.action === 'EXTEND_URGENT' || pp.action === 'SELL_HIGH' || pp.action === 'EXPIRING_CASHOUT';
          return pp.action === 'POSITION_CONVERSION' || pp.action === 'SURPLUS_OFFLOAD';
        });

        return (
          <div className="space-y-5">
            {/* Strategic Mandate Banner */}
            <section className="rounded-lg border border-white/10 bg-[#121824] p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-3">
                <div>
                  <div className="font-mono text-[11px] uppercase tracking-wider text-amber-400">
                    {blueprint.horizonLabel} · Season {blueprint.season}
                  </div>
                  <h3 className="mt-0.5 font-display text-base font-bold text-slate-100">
                    {blueprint.clubObjective}
                  </h3>
                  <p className="mt-1 text-xs text-slate-300">
                    {blueprint.tacticalMandate}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded border px-2.5 py-1 font-mono text-[11px] font-semibold ${stMeta.cls}`}>
                    {stMeta.label}
                  </span>
                  <span className="rounded border border-white/10 bg-[#0B0F17] px-2.5 py-1 font-mono text-[11px] text-slate-300 tabular-nums">
                    Target Finish: {blueprint.expectedLeaguePos}{posSuffix(blueprint.expectedLeaguePos)}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 text-xs">
                <div className="rounded-md border border-white/10 bg-[#0B0F17] p-3">
                  <div className="text-[11px] font-semibold text-emerald-400">Financial &amp; Transfer Mandate</div>
                  <p className="mt-1 text-slate-300 leading-relaxed">{blueprint.financialDirective}</p>
                </div>
                <div className="rounded-md border border-white/10 bg-[#0B0F17] p-3">
                  <div className="text-[11px] font-semibold text-sky-400">Academy &amp; Youth Pathway</div>
                  <p className="mt-1 text-slate-300 leading-relaxed">{blueprint.academyDirective}</p>
                </div>
              </div>
            </section>

            {/* Non-Player Plans: Facility Roadmap + Staffing & Recruitment */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* Facility & Infrastructure Roadmap */}
              <section className="rounded-lg border border-white/10 bg-[#121824] p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-white/10 pb-2">
                  <h3 className="font-display text-sm font-semibold text-slate-100">
                    Non-Player Plan: Facility &amp; Infrastructure Roadmap
                  </h3>
                  <button
                    type="button"
                    onClick={() => setTab('facilities')}
                    className="text-[11px] font-medium text-amber-400 hover:text-amber-300"
                  >
                    Manage Facilities →
                  </button>
                </div>
                <div className="space-y-2.5">
                  {blueprint.facilityRoadmap.map((fr) => {
                    const prCls =
                      fr.priority === 'Critical'
                        ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                        : fr.priority === 'High'
                        ? 'border-amber-400/40 bg-amber-400/15 text-amber-300'
                        : fr.priority === 'Medium'
                        ? 'border-sky-400/40 bg-sky-500/15 text-sky-300'
                        : 'border-white/10 bg-white/5 text-slate-400';
                    return (
                      <div key={fr.facility} className="rounded-md border border-white/10 bg-[#0B0F17] p-3 text-xs space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="font-semibold text-slate-100">{fr.label}</div>
                          <span className={`rounded border px-2 py-0.5 font-mono text-[10px] font-semibold ${prCls}`}>
                            {fr.action} ({fr.priority})
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-slate-400 tabular-nums">
                          <span>
                            Raw {fr.currentRaw} · Eff <strong className="text-slate-200">{fr.currentEffective.toFixed(1)}</strong> → Target{' '}
                            <strong className="text-emerald-400">{fr.targetLevel}</strong>
                          </span>
                          <span>
                            {fr.estimatedCostM > 0 ? `Est. $${fr.estimatedCostM.toFixed(1)}M` : 'Routine upkeep only'}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-300">{fr.rationale}</p>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Coaching, Medical & Recruitment Priorities */}
              <div className="space-y-4">
                <section className="rounded-lg border border-white/10 bg-[#121824] p-4 space-y-3">
                  <div className="border-b border-white/10 pb-2">
                    <h3 className="font-display text-sm font-semibold text-slate-100">
                      Non-Player Plan: Coaching &amp; Medical Staffing
                    </h3>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 text-xs font-mono tabular-nums">
                    <div className="rounded border border-white/10 bg-[#0B0F17] p-2.5">
                      <div className="font-sans text-[11px] text-slate-400">Coaching Staff</div>
                      <div className="mt-1 text-base font-bold text-slate-100">
                        {blueprint.staffingPlan.currentCoaches} / {blueprint.staffingPlan.desiredCoaches}
                      </div>
                      {blueprint.staffingPlan.missingCoachSpecialties.length > 0 && (
                        <div className="mt-1 font-sans text-[11px] text-amber-300">
                          Need: {blueprint.staffingPlan.missingCoachSpecialties.join(', ')}
                        </div>
                      )}
                    </div>
                    <div className="rounded border border-white/10 bg-[#0B0F17] p-2.5">
                      <div className="font-sans text-[11px] text-slate-400">Medical Staff</div>
                      <div className="mt-1 text-base font-bold text-slate-100">
                        {blueprint.staffingPlan.currentMedics} / {blueprint.staffingPlan.desiredMedics}
                      </div>
                      {blueprint.staffingPlan.missingMedicRoles.length > 0 && (
                        <div className="mt-1 font-sans text-[11px] text-rose-300">
                          Need: {blueprint.staffingPlan.missingMedicRoles.join(', ')}
                        </div>
                      )}
                    </div>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{blueprint.staffingPlan.notes}</p>
                </section>

                <section className="rounded-lg border border-white/10 bg-[#121824] p-4 space-y-3">
                  <div className="border-b border-white/10 pb-2">
                    <h3 className="font-display text-sm font-semibold text-slate-100">
                      Squad Recruitment Targets ({blueprint.recruitmentPriorities.length})
                    </h3>
                  </div>
                  {blueprint.recruitmentPriorities.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      All tactical formation slots have adequate depth; window focus is opportunistic upgrades only.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {blueprint.recruitmentPriorities.map((rp, idx) => (
                        <div key={`${rp.position}-${idx}`} className="rounded-md border border-white/10 bg-[#0B0F17] p-2.5 text-xs space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="rounded bg-amber-400/15 px-2 py-0.5 font-mono font-bold text-amber-300">
                                {rp.position}
                              </span>
                              <span className="font-mono text-slate-200 tabular-nums">
                                Target {rp.minOvrTarget}+ OVR
                              </span>
                            </div>
                            <span
                              className={`font-mono text-[11px] font-semibold ${
                                rp.urgency === 'Critical'
                                  ? 'text-rose-400'
                                  : rp.urgency === 'High'
                                  ? 'text-amber-300'
                                  : 'text-slate-400'
                              }`}
                            >
                              {rp.urgency}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400">{rp.rationale}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </div>

            {/* Per-Player Multi-Season Lifecycle Matrix */}
            <section className="rounded-lg border border-white/10 bg-[#121824] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                <div>
                  <h3 className="font-display text-sm font-semibold text-slate-100">
                    Player-by-Player Multi-Season Directives ({filteredPlans.length})
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Guides AI lineup selection, position retraining, contract renewals, and transfer window decisions
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1 rounded border border-white/10 bg-[#0B0F17] p-1 text-[11px]">
                  {(
                    [
                      ['ALL', `All (${blueprint.playerPlans.length})`],
                      ['CORE', 'Core & Mentors'],
                      ['YOUTH', 'Youth & Succession'],
                      ['CONTRACTS_SALES', 'Renewals & Sales'],
                      ['CONVERSION_SURPLUS', 'Retrain & Surplus'],
                    ] as const
                  ).map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setPlanFilter(k)}
                      className={`rounded px-2.5 py-1 whitespace-nowrap ${
                        planFilter === k ? 'bg-amber-400 text-[#0B0F17] font-semibold' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {filteredPlans.map((pp) => {
                  const am = actionMeta[pp.action] || {
                    label: pp.action,
                    cls: 'border-white/15 bg-white/5 text-slate-300',
                  };
                  return (
                    <div
                      key={pp.playerId || pp.playerName}
                      className="rounded-md border border-white/10 bg-[#0B0F17] p-3 text-xs space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() =>
                              onInspect({
                                kind: 'player',
                                id: pp.playerId,
                                name: pp.playerName,
                                club: name,
                                league,
                              })
                            }
                            className="font-semibold text-slate-100 hover:text-amber-400 truncate text-left"
                          >
                            {pp.playerName}
                          </button>
                          <div className="font-mono text-[11px] text-slate-400 tabular-nums">
                            {pp.position} · {pp.age}yo · OVR {pp.overall} / POT {pp.potential}
                          </div>
                        </div>
                        <span className={`shrink-0 rounded border px-2 py-0.5 font-mono text-[10px] font-semibold ${am.cls}`}>
                          {am.label}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] tabular-nums">
                        <span className="text-amber-300">Mins Target: {pp.targetMinutesPct}%</span>
                        <span className="text-slate-500">·</span>
                        <span className="text-sky-300">{pp.contractDirective}</span>
                        {pp.conversionTarget && (
                          <>
                            <span className="text-slate-500">·</span>
                            <span className="text-indigo-300">Retrain → {pp.conversionTarget}</span>
                          </>
                        )}
                      </div>

                      {pp.trainingFocus && (
                        <div className="text-[11px] text-emerald-300/90">
                          Focus: {pp.trainingFocus}
                        </div>
                      )}

                      {pp.successionPair && (
                        <div className="text-[11px] text-cyan-300">
                          {pp.successionPair.role === 'Heir' ? 'Heir to ' : 'Mentoring '}
                          <button
                            type="button"
                            onClick={() =>
                              onInspect({
                                kind: 'player',
                                name: pp.successionPair!.counterpartName,
                                club: name,
                                league,
                              })
                            }
                            className="font-semibold text-amber-300 hover:underline"
                          >
                            {pp.successionPair.counterpartName}
                          </button>{' '}
                          ({pp.successionPair.counterpartOvr} OVR)
                        </div>
                      )}

                      <ul className="space-y-0.5 text-[11px] text-slate-400 list-disc pl-4">
                        {pp.reasoning.map((r, idx) => (
                          <li key={idx}>{r}</li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        );
      })()}

      {/* SUB-PAGE 3: FINANCES & WAGE BILL */}
      {tab === 'finances' && (() => {
        const fin = resolvedFinances;
        const rev = fin.season_revenue;
        const exp = fin.season_expenses;
        const totalRev =
          rev.tv_broadcast +
          rev.prize_money +
          rev.matchday_tickets +
          rev.commercial_sponsors +
          rev.player_sales;
        const facilityUpkeep = exp.facility_upkeep ?? 0;
        const bonusesAndTaxes = exp.bonuses_and_taxes ?? 0;
        const debtInterest = exp.debt_interest ?? 0;
        const totalExp =
          exp.player_wages +
          exp.transfer_fees +
          exp.stadium_maintenance +
          exp.academy_operations +
          facilityUpkeep +
          exp.staff_and_admin +
          bonusesAndTaxes +
          debtInterest;
        const totalInfrastructureUpkeep =
          exp.stadium_maintenance + exp.academy_operations + facilityUpkeep;
        const wageUtilPct = fin.wage_budget > 0 ? Math.min(130, (fin.weekly_wage_bill / fin.wage_budget) * 100) : 0;
        const wageRows = [...roster]
          .map((p) => {
            const w = p.weekly_wage ?? calculateWeeklyWage(p.overall, p.squad_role || 'Squad', p.age || 24, club.reputation, fin.league_wealth_tier);
            const clause = p.release_clause !== undefined ? p.release_clause : calculateReleaseClause(p.market_value, p.squad_role || 'Squad', p.overall);
            return { player: p, weeklyWage: w, annualMln: (w * 52) / 1000, clause };
          })
          .sort((a, b) => b.weeklyWage - a.weeklyWage);

        const revItems = [
          { label: 'TV Broadcast', val: rev.tv_broadcast, color: 'bg-sky-400' },
          { label: 'Prize Money', val: rev.prize_money, color: 'bg-amber-400' },
          { label: 'Commercial & Sponsors', val: rev.commercial_sponsors, color: 'bg-emerald-400' },
          { label: 'Matchday Tickets', val: rev.matchday_tickets, color: 'bg-indigo-400' },
          { label: 'Player Sales', val: rev.player_sales, color: 'bg-teal-400' },
        ];
        const expItems = [
          { label: 'Player Wages', val: exp.player_wages, color: 'bg-rose-400' },
          { label: 'Transfer Fees', val: exp.transfer_fees, color: 'bg-amber-500' },
          { label: 'Stadium Maintenance', val: exp.stadium_maintenance, color: 'bg-orange-400' },
          { label: 'Academy Operations', val: exp.academy_operations, color: 'bg-sky-500' },
          { label: 'Facility Upkeep (Training, Scouting & Med)', val: facilityUpkeep, color: 'bg-cyan-400' },
          { label: 'Manager, Staff & Admin', val: exp.staff_and_admin, color: 'bg-slate-400' },
          ...(bonusesAndTaxes > 0 ? [{ label: 'Bonuses, Profit Tax & Owner Dividends', val: bonusesAndTaxes, color: 'bg-violet-400' }] : []),
          ...(debtInterest > 0 ? [{ label: 'Debt Interest & Overdraft Charges', val: debtInterest, color: 'bg-red-500' }] : []),
        ];
        const finHist = fin.financial_history || [];
        const debtEvents = fin.debt_events || [];
        const peakBal = fin.peak_balance_ever ?? fin.balance;
        const lowBal = fin.lowest_balance_ever ?? fin.balance;
        const seasonsInDebt = fin.seasons_in_debt ?? (fin.balance < 0 ? 1 : 0);

        return (
          <div className="space-y-5">
            {fin.balance < 0 && (
              <div className="flex items-center gap-2.5 rounded-lg border border-rose-500/45 bg-rose-500/15 px-4 py-2.5 text-xs text-rose-200">
                <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
                <span>
                  Club In Net Debt (${fin.balance.toFixed(1)}M cash reserve) — 9% overdraft interest (${debtInterest.toFixed(2)}M this season) and emergency transfer restrictions active.
                </span>
              </div>
            )}

            {(fin.consecutive_deficit_years || 0) > 0 && (
              <div className="flex items-center gap-2.5 rounded-lg border border-red-500/35 bg-red-500/10 px-4 py-2.5 text-xs text-red-200">
                <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
                <span>
                  Financial Fair Play Notice: {fin.consecutive_deficit_years} consecutive deficit{' '}
                  {fin.consecutive_deficit_years === 1 ? 'season' : 'seasons'} recorded — transfer and wage budgets are automatically throttled.
                </span>
              </div>
            )}

            {/* Top KPI Strip */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-lg border border-white/10 bg-[#121824] p-3.5">
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>Club Cash Balance</span>
                  <Landmark className="h-3.5 w-3.5 text-emerald-400" />
                </div>
                <div
                  className={`mt-1 font-mono text-xl font-bold tabular-nums ${
                    fin.balance >= 0 ? 'text-emerald-400' : 'text-red-400'
                  }`}
                >
                  ${fin.balance.toFixed(1)}M
                </div>
                <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                  Wealth Tier: {fin.league_wealth_tier.toFixed(2)}x
                </div>
              </div>

              <div className="rounded-lg border border-white/10 bg-[#121824] p-3.5">
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>Transfer Budget</span>
                  <Wallet className="h-3.5 w-3.5 text-amber-400" />
                </div>
                <div className="mt-1 font-mono text-xl font-bold text-amber-400 tabular-nums">
                  ${fin.transfer_budget.toFixed(1)}M
                </div>
                <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                  Available Fee Headroom
                </div>
              </div>

              <div className="rounded-lg border border-white/10 bg-[#121824] p-3.5">
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>Weekly Wage Bill</span>
                  <span className="font-mono text-[11px] text-slate-300 tabular-nums">
                    {Math.round(wageUtilPct)}% Cap
                  </span>
                </div>
                <div className="mt-1 font-mono text-xl font-bold text-slate-100 tabular-nums">
                  ${fin.weekly_wage_bill.toLocaleString()}K
                  <span className="text-xs font-normal text-slate-400"> / ${fin.wage_budget.toLocaleString()}K</span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className={`h-full transition-[width] ${
                      wageUtilPct > 98
                        ? 'bg-red-500'
                        : wageUtilPct > 85
                        ? 'bg-amber-400'
                        : 'bg-emerald-400'
                    }`}
                    style={{ width: `${Math.min(100, wageUtilPct)}%` }}
                  />
                </div>
              </div>

              <div className="rounded-lg border border-white/10 bg-[#121824] p-3.5">
                <div className="text-[11px] text-slate-400">
                  {state.live_season && !state.live_season.seasonEnded
                    ? `Live Season Net P/L (Wk ${state.live_season.currentWeek}/52)`
                    : 'Season Net Profit / Loss'}
                </div>
                <div
                  className={`mt-1 font-mono text-xl font-bold tabular-nums ${
                    fin.net_profit_loss >= 0 ? 'text-emerald-400' : 'text-red-400'
                  }`}
                >
                  {fin.net_profit_loss >= 0 ? '+' : '-'}${Math.abs(fin.net_profit_loss).toFixed(1)}M
                </div>
                <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                  Annualized Wages: ${((fin.weekly_wage_bill * 52) / 1000).toFixed(1)}M
                </div>
              </div>
            </div>

            {/* Lifetime Financial Extremes & Debt Track */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
              <div className="rounded-lg border border-white/10 bg-[#121824] px-3.5 py-2.5">
                <div className="text-[11px] text-slate-400">Peak Balance Ever</div>
                <div className="mt-0.5 font-mono text-sm font-bold text-emerald-400 tabular-nums">
                  ${peakBal.toFixed(1)}M
                </div>
                <div className="text-[10px] font-mono text-slate-500">
                  {fin.peak_balance_year ? `Season ${fin.peak_balance_year}` : 'Current season'}
                </div>
              </div>
              <div className="rounded-lg border border-white/10 bg-[#121824] px-3.5 py-2.5">
                <div className="text-[11px] text-slate-400">Lowest Balance Ever</div>
                <div
                  className={`mt-0.5 font-mono text-sm font-bold tabular-nums ${
                    lowBal < 0 ? 'text-rose-400' : 'text-slate-200'
                  }`}
                >
                  {lowBal < 0 ? `-$${Math.abs(lowBal).toFixed(1)}M` : `$${lowBal.toFixed(1)}M`}
                </div>
                <div className="text-[10px] font-mono text-slate-500">
                  {fin.lowest_balance_year ? `Season ${fin.lowest_balance_year}` : 'Current season'}
                </div>
              </div>
              <div className="rounded-lg border border-white/10 bg-[#121824] px-3.5 py-2.5">
                <div className="text-[11px] text-slate-400">Seasons in Debt</div>
                <div
                  className={`mt-0.5 font-mono text-sm font-bold tabular-nums ${
                    seasonsInDebt > 0 ? 'text-amber-400' : 'text-slate-200'
                  }`}
                >
                  {seasonsInDebt} {seasonsInDebt === 1 ? 'season' : 'seasons'}
                </div>
                <div className="text-[10px] font-mono text-slate-500">
                  {fin.balance < 0 ? 'Currently negative' : 'Historical tally'}
                </div>
              </div>
              <div className="rounded-lg border border-white/10 bg-[#121824] px-3.5 py-2.5">
                <div className="text-[11px] text-slate-400">Debt &amp; Bailout Events</div>
                <div
                  className={`mt-0.5 font-mono text-sm font-bold tabular-nums ${
                    debtEvents.length > 0 ? 'text-rose-300' : 'text-slate-200'
                  }`}
                >
                  {debtEvents.length} logged
                </div>
                <div className="text-[10px] font-mono text-slate-500">
                  {debtEvents[0] ? `Latest: ${debtEvents[0].year}` : 'Solvent record'}
                </div>
              </div>
            </div>

            {/* Income Statement vs Expenses Breakdown */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="rounded-lg border border-white/10 bg-[#121824] p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-white/10 pb-2">
                  <h3 className="font-display text-sm font-semibold text-emerald-400">
                    Season Income Statement
                  </h3>
                  <span className="font-mono text-sm font-bold text-emerald-400 tabular-nums">
                    ${totalRev.toFixed(1)}M
                  </span>
                </div>
                <div className="space-y-2.5 text-xs">
                  {revItems.map((it) => {
                    const pct = totalRev > 0 ? Math.round((it.val / totalRev) * 100) : 0;
                    return (
                      <div key={it.label}>
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-slate-300">{it.label}</span>
                          <span className="font-mono text-slate-100 tabular-nums">
                            ${it.val.toFixed(1)}M{' '}
                            <span className="text-slate-500 text-[11px]">({pct}%)</span>
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                          <div className={`h-full ${it.color}`} style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-lg border border-white/10 bg-[#121824] p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-white/10 pb-2">
                  <h3 className="font-display text-sm font-semibold text-rose-400">
                    Season Expenses Breakdown
                  </h3>
                  <span className="font-mono text-sm font-bold text-rose-400 tabular-nums">
                    ${totalExp.toFixed(1)}M
                  </span>
                </div>
                <div className="space-y-2.5 text-xs">
                  {expItems.map((it) => {
                    const pct = totalExp > 0 ? Math.round((it.val / totalExp) * 100) : 0;
                    return (
                      <div key={it.label}>
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-slate-300">{it.label}</span>
                          <span className="font-mono text-slate-100 tabular-nums">
                            ${it.val.toFixed(1)}M{' '}
                            <span className="text-slate-500 text-[11px]">({pct}%)</span>
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                          <div className={`h-full ${it.color}`} style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-2 rounded border border-cyan-500/25 bg-cyan-500/[0.06] px-3 py-2 text-[11px] text-slate-300 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    All Infrastructure &amp; Facility Upkeep:{' '}
                    <strong className="font-mono text-cyan-300 tabular-nums">
                      ${totalInfrastructureUpkeep.toFixed(1)}M/yr
                    </strong>
                    {exp.facility_upkeep === undefined && liveFacilityUpkeep.facilityUpkeepCostM > 0 && (
                      <span className="text-slate-400">
                        {' '}
                        (Facilities run-rate ${(liveFacilityUpkeep.facilityUpkeepCostM * 52).toFixed(1)}M/yr)
                      </span>
                    )}
                  </span>
                  <span className="font-mono text-slate-400 tabular-nums">
                    Mgr Wage ${club.manager?.weekly_wage ?? 25}K/wk
                  </span>
                </div>
              </div>
            </div>

            {/* Multi-Season Financial History */}
            <div className="rounded-lg border border-white/10 bg-[#121824] p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <h3 className="font-display text-sm font-semibold text-slate-100">
                  Multi-Season Financial History ({finHist.length})
                </h3>
                <span className="text-[11px] font-mono text-slate-400">
                  Balance · Revenue · Expenses · Net
                </span>
              </div>
              {finHist.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Full annual financial snapshots are logged at the close of each simulated season.
                </p>
              ) : (
                <>
                  {finHist.length >= 2 && (() => {
                    const minVal = Math.min(0, ...finHist.map((h) => h.balance));
                    const maxVal = Math.max(
                      10,
                      ...finHist.flatMap((h) => [h.total_revenue, h.total_expenses, h.balance])
                    );
                    const span = Math.max(10, maxVal - minVal);
                    const yFor = (v: number) => 84 - ((v - minVal) / span) * 70;
                    const toPt = (idx: number, v: number) => {
                      const x = 20 + (idx / Math.max(1, finHist.length - 1)) * 380;
                      return `${x.toFixed(1)},${yFor(v).toFixed(1)}`;
                    };
                    const zeroY = yFor(0);
                    return (
                      <div className="overflow-x-auto">
                        <svg viewBox="0 0 420 96" className="h-24 w-full max-w-xl">
                          <line
                            x1="20"
                            y1={zeroY.toFixed(1)}
                            x2="400"
                            y2={zeroY.toFixed(1)}
                            stroke={minVal < 0 ? 'rgba(244,63,94,0.35)' : 'rgba(255,255,255,0.12)'}
                            strokeDasharray={minVal < 0 ? '2 2' : undefined}
                          />
                          <polyline
                            fill="none"
                            stroke="#34d399"
                            strokeWidth="2"
                            points={finHist.map((h, i) => toPt(i, h.total_revenue)).join(' ')}
                          />
                          <polyline
                            fill="none"
                            stroke="#fb7185"
                            strokeWidth="2"
                            points={finHist.map((h, i) => toPt(i, h.total_expenses)).join(' ')}
                          />
                          <polyline
                            fill="none"
                            stroke="#fbbf24"
                            strokeWidth="1.75"
                            strokeDasharray="3 2"
                            points={finHist.map((h, i) => toPt(i, h.balance)).join(' ')}
                          />
                        </svg>
                        <div className="flex flex-wrap gap-4 text-[10px] font-mono text-slate-400">
                          <span className="text-emerald-400">● Revenue</span>
                          <span className="text-rose-400">● Expenses</span>
                          <span className="text-amber-400">┈ Balance</span>
                          {minVal < 0 && <span className="text-rose-400/80">┈ $0M Solvency Line</span>}
                        </div>
                      </div>
                    );
                  })()}
                  <div className="overflow-x-auto max-h-80 overflow-y-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-white/10 text-left text-[11px] uppercase tracking-wider text-slate-500">
                          <th className="py-2 px-2">Year</th>
                          <th className="py-2 px-2 text-right">Balance</th>
                          <th className="py-2 px-2 text-right">Revenue</th>
                          <th className="py-2 px-2 text-right">Expenses</th>
                          <th className="py-2 px-2 text-right">Net P/L</th>
                          <th className="py-2 px-2 text-right">Spend</th>
                          <th className="py-2 px-2 text-right">Sales</th>
                          <th className="py-2 px-2 text-right">Wage Bill</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5 font-mono tabular-nums">
                        {[...finHist].reverse().map((fh) => (
                          <tr key={fh.year} className="hover:bg-white/[0.03]">
                            <td className="py-1.5 px-2 text-slate-300">{fh.year}</td>
                            <td
                              className={`py-1.5 px-2 text-right font-semibold ${
                                fh.balance < 0 ? 'text-rose-400' : 'text-amber-400'
                              }`}
                            >
                              {fh.balance < 0 ? `-$${Math.abs(fh.balance).toFixed(1)}M` : `$${fh.balance.toFixed(1)}M`}
                            </td>
                            <td className="py-1.5 px-2 text-right text-emerald-400">
                              ${fh.total_revenue.toFixed(1)}M
                            </td>
                            <td className="py-1.5 px-2 text-right text-rose-400">
                              ${fh.total_expenses.toFixed(1)}M
                            </td>
                            <td
                              className={`py-1.5 px-2 text-right font-semibold ${
                                fh.net >= 0 ? 'text-emerald-400' : 'text-red-400'
                              }`}
                            >
                              {fh.net >= 0 ? '+' : '-'}${Math.abs(fh.net).toFixed(1)}M
                            </td>
                            <td className="py-1.5 px-2 text-right text-slate-300">
                              ${fh.transfer_spend.toFixed(1)}M
                            </td>
                            <td className="py-1.5 px-2 text-right text-sky-400">
                              ${fh.transfer_income.toFixed(1)}M
                            </td>
                            <td className="py-1.5 px-2 text-right text-slate-300">
                              ${fh.wage_bill.toLocaleString()}K/wk
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>

            {/* Debt & Financial Crisis Log */}
            <div className="rounded-lg border border-white/10 bg-[#121824] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
                <h3 className="font-display text-sm font-semibold text-slate-100">
                  Debt &amp; Financial Crisis Log ({debtEvents.length})
                </h3>
                <span className="text-[11px] font-mono text-slate-400">
                  Insolvency · Interest · Debt Clearance · Owner Bailouts
                </span>
              </div>
              {debtEvents.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No debt crises, multi-year deficits, or emergency restructures recorded in club history.
                </p>
              ) : (
                <div className="max-h-64 overflow-y-auto divide-y divide-white/5 text-xs">
                  {debtEvents.map((ev, idx) => (
                    <div key={`${ev.year}-${ev.type}-${idx}`} className="py-2 flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-amber-400 tabular-nums">[{ev.year}]</span>
                          <span
                            className={`font-mono text-[10px] font-semibold uppercase ${
                              ev.type === 'DEBT_CLEARED'
                                ? 'text-emerald-400'
                                : ev.severity === 'SEVERE' || ev.type === 'BAILOUT_RESTRUCTURE'
                                ? 'text-rose-400'
                                : ev.severity === 'WARNING' || ev.type === 'DEBT_SPIRAL' || ev.type === 'FFP_SANCTION'
                                ? 'text-amber-300'
                                : 'text-sky-300'
                            }`}
                          >
                            {ev.type.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <div className="mt-0.5 text-slate-300">{ev.summary}</div>
                      </div>
                      <span
                        className={`shrink-0 font-mono text-xs font-semibold tabular-nums ${
                          ev.balance < 0 ? 'text-rose-400' : 'text-emerald-400'
                        }`}
                      >
                        {ev.balance < 0
                          ? `-$${Math.abs(ev.balance).toFixed(1)}M`
                          : `$${ev.balance.toFixed(1)}M`}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Squad Contract & Wage Table */}
            <div className="rounded-lg border border-white/10 bg-[#121824] overflow-hidden">
              <div className="border-b border-white/10 px-4 py-3 flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold text-slate-100">
                  Squad Contracts &amp; Wage Ledger ({wageRows.length})
                </h3>
                <span className="font-mono text-xs text-slate-400 tabular-nums">
                  {squadMetrics.expiring} expiring ≤1y
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-left text-[11px] uppercase tracking-wider text-slate-500">
                      <th className="py-2 px-3">Player</th>
                      <th className="py-2 px-2">Pos</th>
                      <th className="py-2 px-2 text-right">OVR</th>
                      <th className="py-2 px-2">Role</th>
                      <th className="py-2 px-2 text-right">Weekly Wage</th>
                      <th className="py-2 px-2 text-right">Annual Cost</th>
                      <th className="py-2 px-2 text-right">Years Left</th>
                      <th className="py-2 px-3 text-right">Release Clause</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {wageRows.map(({ player: p, weeklyWage, annualMln, clause }) => (
                      <tr
                        key={p.id || p.name}
                        onClick={() => onInspect({ kind: 'player', name: p.name, club: name, league, id: p.id })}
                        className="cursor-pointer hover:bg-white/[0.04]"
                      >
                        <td className="py-2 px-3 font-medium text-slate-100">{p.name}</td>
                        <td className="py-2 px-2 font-mono text-slate-400">{p.position}</td>
                        <td className="py-2 px-2 text-right font-mono font-bold text-amber-400 tabular-nums">
                          {p.overall}
                        </td>
                        <td className="py-2 px-2 text-slate-300">{p.squad_role}</td>
                        <td className="py-2 px-2 text-right font-mono text-emerald-400 tabular-nums">
                          ${weeklyWage.toLocaleString()}K/wk
                        </td>
                        <td className="py-2 px-2 text-right font-mono text-slate-300 tabular-nums">
                          ${annualMln.toFixed(2)}M
                        </td>
                        <td
                          className={`py-2 px-2 text-right font-mono font-semibold tabular-nums ${
                            p.contract_years_remaining <= 1
                              ? 'text-red-400'
                              : p.contract_years_remaining <= 2
                              ? 'text-amber-300'
                              : 'text-slate-300'
                          }`}
                          title={getPlayerValuationSignal(p).tooltip}
                        >
                          <div>{p.contract_years_remaining}y</div>
                          {p.contract_years_remaining <= 1 && (
                            <div className="text-[9px] font-medium text-amber-300">-42% Val</div>
                          )}
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-slate-300 tabular-nums">
                          {clause ? `$${clause.toFixed(1)}M` : 'None'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        );
      })()}

      {/* SUB-PAGE: FACILITIES, STAFF & BOARD */}
      {tab === 'facilities' && (() => {
        const isTier2 = leagueTier === 2;
        const techBaseYear = state.meta?.tech_base_year ?? currentYear;
        const techDrift = getTechObsolescenceDrift(currentYear, techBaseYear);
        const dev = getClubDevelopmentProfile(club, undefined, currentYear, techBaseYear);
        const med = getClubMedicalProfile(club, currentYear, techBaseYear);
        const fac = club.facilities ?? {
          academy: dev.academyRating,
          scouting: dev.scoutingRating,
          training_complex: dev.trainingRating,
          medical_center: med.medicalCenter,
          stadium_tier: stadiumTierFromCapacity(club.stadium?.capacity || 28000, isTier2),
        };
        const coaches = club.coaches || [];
        const medStaff = club.medical_staff || [];
        const board = club.board;
        const leagueClubCount = Object.keys(leagueEntry?.clubs || {}).length || 16;
        const avgPos = standingRow?.pos || Math.ceil(leagueClubCount / 2);
        const wealthTier = getLeagueWealthTier(league, leagueEntry);
        const projectedMatchday = computeMatchdayDemandAndRevenue(
          club,
          undefined,
          avgPos,
          leagueClubCount,
          wealthTier,
          isTier2
        );
        const totalStaffWagesK = computeStaffWeeklyWageBillK(club);
        const recentActions = board?.recent_actions || [];
        const recordedUpkeepM =
          (resolvedFinances.season_expenses.academy_operations || 0) +
          (resolvedFinances.season_expenses.stadium_maintenance || 0) +
          (resolvedFinances.season_expenses.facility_upkeep || 0);
        const annualUpkeepM =
          recordedUpkeepM > 0 ? recordedUpkeepM : liveFacilityUpkeep.totalUpkeepM * 52;

        const facilityRows = [
          {
            key: 'academy' as const,
            label: 'Youth Academy',
            rawVal: fac.academy,
            effVal: getEffectiveFacilityLevel(club, 'academy', currentYear, techBaseYear),
            abandoned: isFacilityAbandoned(club, 'academy'),
            detail: isFacilityAbandoned(club, 'academy')
              ? 'ABANDONED (Unupkept · 0× Multiplier) — Dev cap locked at 76 OVR until funded'
              : `Club Dev Cap: ${dev.clubPotentialCeiling} OVR · Growth Speed ×${dev.academySpeedMult.toFixed(2)}`,
            barColor: 'bg-amber-400',
          },
          {
            key: 'scouting' as const,
            label: 'Scouting Network',
            rawVal: fac.scouting,
            effVal: getEffectiveFacilityLevel(club, 'scouting', currentYear, techBaseYear),
            abandoned: isFacilityAbandoned(club, 'scouting'),
            detail: isFacilityAbandoned(club, 'scouting')
              ? 'ABANDONED (Unupkept · 0× Multiplier) — Intake falls back to bare minimum'
              : `Eff ${dev.scoutingRating} · Newcomer & Wonderkid Quality (Max intake ≤82 OVR)`,
            barColor: 'bg-sky-400',
          },
          {
            key: 'training_complex' as const,
            label: 'Training Complex',
            rawVal: fac.training_complex,
            effVal: getEffectiveFacilityLevel(club, 'training_complex', currentYear, techBaseYear),
            abandoned: isFacilityAbandoned(club, 'training_complex'),
            detail: isFacilityAbandoned(club, 'training_complex')
              ? 'ABANDONED (Unupkept · 0× Multiplier) — Training boost neutralized (×1.00)'
              : `Training Speed ×${dev.trainingSpeedMult.toFixed(2)} · Decline Mitigation -${Math.round(dev.declineMitigation * 100)}%`,
            barColor: 'bg-emerald-400',
          },
          {
            key: 'medical_center' as const,
            label: 'Medical Center',
            rawVal: fac.medical_center,
            effVal: getEffectiveFacilityLevel(club, 'medical_center', currentYear, techBaseYear),
            abandoned: isFacilityAbandoned(club, 'medical_center'),
            detail: isFacilityAbandoned(club, 'medical_center')
              ? 'ABANDONED (Unupkept · 0× Multiplier) — Only medical staff apply'
              : `Injury Risk ×${med.injuryRateMult.toFixed(2)} · Career-End Risk ×${med.careerEndingMult.toFixed(2)} · +1wk Heal ${Math.round(med.extraRecoveryChance * 100)}%`,
            barColor: 'bg-indigo-400',
          },
        ];

        const stadAbandoned = isFacilityAbandoned(club, 'stadium_tier');

        return (
          <div className="space-y-5">
            {/* Top Infrastructure & Stadium Demand */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <section className="rounded-lg border border-white/10 bg-[#121824] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
                  <h3 className="font-display text-sm font-semibold text-slate-100">
                    Club Infrastructure (Uncapped · Tech Adjusted)
                  </h3>
                  <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                    Tech Drift -{techDrift.toFixed(1)} · Upkeep ${annualUpkeepM.toFixed(1)}M/yr
                  </span>
                </div>
                <div className="space-y-3 text-xs">
                  {facilityRows.map((row) => (
                    <div key={row.label}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-slate-200">{row.label}</span>
                        <span className="font-mono font-bold tabular-nums text-slate-100">
                          {row.abandoned ? (
                            <span className="text-rose-400">Abandoned · Raw {row.rawVal}</span>
                          ) : (
                            <>
                              Raw {row.rawVal} <span className="text-slate-400 font-normal">· Eff {row.effVal.toFixed(1)}</span>
                            </>
                          )}
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                        <div
                          className={`h-full ${row.abandoned ? 'bg-rose-500/60' : row.barColor}`}
                          style={{ width: `${Math.min(100, row.abandoned ? 100 : row.effVal)}%` }}
                        />
                      </div>
                      <div
                        className={`mt-1 text-[11px] font-mono tabular-nums ${
                          row.abandoned ? 'text-rose-300' : 'text-slate-400'
                        }`}
                      >
                        {row.detail}
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Stadium & Smart Board Governance */}
              <div className="space-y-4">
                <section className="rounded-lg border border-white/10 bg-[#121824] p-4 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between border-b border-white/10 pb-2">
                    <h3 className="font-display text-sm font-semibold text-slate-100">
                      Stadium &amp; Matchday Demand
                    </h3>
                    <span className={`font-mono font-semibold tabular-nums ${stadAbandoned ? 'text-rose-400' : 'text-amber-400'}`}>
                      {stadAbandoned ? `Tier ${fac.stadium_tier} · Abandoned` : `Tier ${fac.stadium_tier}`}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div>
                      <div className="text-[11px] text-slate-400">Ground &amp; Capacity</div>
                      <div className="mt-0.5 font-medium text-slate-100">{club.stadium?.name}</div>
                      <div className="font-mono text-slate-300 tabular-nums">
                        {(club.stadium?.capacity || 0).toLocaleString()} seats
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-400">Projected Home Demand</div>
                      <div className="mt-0.5 font-mono font-bold text-emerald-400 tabular-nums">
                        {projectedMatchday.attendance.toLocaleString()} ({Math.round(projectedMatchday.fillRate * 100)}% fill)
                      </div>
                      <div className="font-mono text-slate-300 tabular-nums">
                        ~${projectedMatchday.revenueM.toFixed(2)}M / home match
                      </div>
                    </div>
                  </div>
                </section>

                <section className="rounded-lg border border-white/10 bg-[#121824] p-4 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between border-b border-white/10 pb-2">
                    <h3 className="font-display text-sm font-semibold text-slate-100">
                      Board Culture &amp; Governance
                    </h3>
                    <span className="font-mono text-[11px] text-amber-300">
                      {board ? BOARD_CULTURE_LABELS[board.culture] : 'Balanced Ambition'}
                    </span>
                  </div>
                  {board ? (
                    <>
                      <div className="grid grid-cols-4 gap-2 text-center font-mono tabular-nums">
                        <div>
                          <div className="text-[10px] text-slate-400">Ambition</div>
                          <div className="mt-0.5 font-bold text-slate-100">{board.ambition}/10</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-400">Prudence</div>
                          <div className="mt-0.5 font-bold text-slate-100">{board.fiscal_prudence}/10</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-400">Patience</div>
                          <div className="mt-0.5 font-bold text-slate-100">{board.patience}/10</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-400">Last Upg</div>
                          <div className="mt-0.5 font-bold text-amber-400">{board.last_upgrade_year}</div>
                        </div>
                      </div>
                      <div className="border-t border-white/10 pt-2.5 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-slate-300">
                            Board Decisions Archive ({recentActions.length})
                          </span>
                          {recentActions.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1 text-[10px]">
                              {(
                                [
                                  ['ALL', 'All'],
                                  ['FACILITY', 'Facilities'],
                                  ['DEBT', 'Debt'],
                                  ['BUDGET', 'Budget'],
                                  ['STAFF_HIRE', 'Hires'],
                                  ['STAFF_FIRE', 'Fires'],
                                  ['PLAYER_ISSUE', 'Squad'],
                                ] as const
                              ).map(([catKey, catLbl]) => {
                                const cnt =
                                  catKey === 'ALL'
                                    ? recentActions.length
                                    : recentActions.filter((a) => a.category === catKey).length;
                                if (catKey !== 'ALL' && cnt === 0) return null;
                                return (
                                  <button
                                    key={catKey}
                                    type="button"
                                    onClick={() => setBoardCatFilter(catKey)}
                                    className={`rounded border px-1.5 py-0.5 font-mono whitespace-nowrap shrink-0 ${
                                      boardCatFilter === catKey
                                        ? 'border-amber-400 bg-amber-400 text-[#0B0F17] font-semibold'
                                        : 'border-white/10 bg-[#0B0F17] text-slate-400 hover:text-white'
                                    }`}
                                  >
                                    {catLbl} ({cnt})
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                        {recentActions.length === 0 ? (
                          <p className="text-[11px] text-slate-500">
                            No major board interventions logged yet. Investments and audits run at season close.
                          </p>
                        ) : (
                          (() => {
                            const visibleActs =
                              boardCatFilter === 'ALL'
                                ? recentActions
                                : recentActions.filter((a) => a.category === boardCatFilter);
                            return visibleActs.length === 0 ? (
                              <p className="text-[11px] text-slate-500 py-2">
                                No logged decisions in this category.
                              </p>
                            ) : (
                              <div className="max-h-72 overflow-y-auto divide-y divide-white/5 pr-1">
                                {visibleActs.map((act, idx) => {
                                  const catCls =
                                    act.category === 'DEBT'
                                      ? 'text-rose-400'
                                      : act.category === 'FACILITY'
                                      ? 'text-emerald-400'
                                      : act.category === 'STAFF_FIRE'
                                      ? 'text-amber-300'
                                      : act.category === 'BUDGET'
                                      ? 'text-sky-400'
                                      : 'text-slate-400';
                                  return (
                                    <div key={idx} className="py-1.5 text-[11px] text-slate-300">
                                      <span className="font-mono text-amber-400 mr-1.5 tabular-nums">[{act.year}]</span>
                                      <span className={`font-mono mr-1.5 ${catCls}`}>{act.category} ·</span>
                                      <span>{act.summary}</span>
                                    </div>
                                  );
                                })}
                              </div>
                            );
                          })()
                        )}
                      </div>
                    </>
                  ) : (
                    <p className="text-[11px] text-slate-500">
                      Board dossier initializes on first season advance.
                    </p>
                  )}
                </section>
              </div>
            </div>

            {/* 5-Year Technology Obsolescence & Cash Runway Forecast */}
            <section className="rounded-lg border border-white/10 bg-[#121824] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
                <div>
                  <h3 className="font-display text-sm font-semibold text-slate-100">
                    5-Season Technology Obsolescence &amp; Upkeep Runway Forecast
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Projected effective facility ratings if un-upgraded (−1.45/yr tech drift) · Current cash ${resolvedFinances.balance.toFixed(1)}M vs ${annualUpkeepM.toFixed(1)}M/yr upkeep
                  </p>
                </div>
                <span className="font-mono text-[11px] text-amber-300 tabular-nums">
                  {annualUpkeepM > 0 && resolvedFinances.balance > 0
                    ? `${Math.min(99, resolvedFinances.balance / annualUpkeepM).toFixed(1)}y upkeep reserve`
                    : resolvedFinances.balance <= 0
                    ? 'At risk of abandonment'
                    : 'Healthy reserve'}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-left text-[11px] uppercase tracking-wider text-slate-500">
                      <th className="py-2 px-2">Facility</th>
                      <th className="py-2 px-2 text-right">Raw</th>
                      <th className="py-2 px-2 text-right">{currentYear} (Now)</th>
                      {[1, 2, 3, 4, 5].map((off) => (
                        <th key={off} className="py-2 px-2 text-right">
                          {currentYear + off}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 font-mono tabular-nums">
                    {facilityRows.map((row) => (
                      <tr key={row.key} className="hover:bg-white/[0.03]">
                        <td className="py-2 px-2 font-sans font-medium text-slate-200">{row.label}</td>
                        <td className="py-2 px-2 text-right text-slate-400">{row.rawVal}</td>
                        <td className={`py-2 px-2 text-right font-bold ${row.abandoned ? 'text-rose-400' : 'text-amber-400'}`}>
                          {row.abandoned ? '0 (Abnd)' : row.effVal.toFixed(1)}
                        </td>
                        {[1, 2, 3, 4, 5].map((off) => {
                          const proj = row.abandoned
                            ? 0
                            : getEffectiveFacilityLevel(club, row.key, currentYear + off, techBaseYear);
                          const color = row.abandoned
                            ? 'text-rose-400'
                            : proj < 45
                            ? 'text-rose-300'
                            : proj < 68
                            ? 'text-amber-300'
                            : 'text-emerald-400';
                          return (
                            <td key={off} className={`py-2 px-2 text-right ${color}`}>
                              {row.abandoned ? '0.0' : proj.toFixed(1)}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Interactive Board Infrastructure & Capital Management */}
            <section className="rounded-lg border border-purple-500/30 bg-[#121824] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
                <div>
                  <h3 className="font-display text-sm font-semibold text-slate-100 flex items-center gap-2">
                    <span>Board Infrastructure Directives &amp; Capital Actions</span>
                    <span className="rounded bg-purple-500/20 px-1.5 py-0.5 font-mono text-[10px] text-purple-300">
                      Interactive Control
                    </span>
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Authorize real-time capital projects, refurbishment of abandoned assets, or emergency liquidity infusions
                  </p>
                </div>
                <div className="font-mono text-xs text-slate-300 tabular-nums">
                  Treasury Balance: <strong className="text-emerald-400">${(club.finances?.balance ?? resolvedFinances.balance).toFixed(1)}M</strong>
                </div>
              </div>

              {actionMessage && (
                <div
                  className={`rounded-md border px-3 py-2 text-xs flex items-center justify-between ${
                    actionMessage.tone === 'success'
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                      : 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {actionMessage.tone === 'success' ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
                    )}
                    <span>{actionMessage.text}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActionMessage(null)}
                    className="text-slate-400 hover:text-white text-xs ml-2"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                {/* Modernize Capital Project */}
                <div className="rounded-md border border-white/10 bg-[#0B0F17]/70 p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                      <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
                      <span>Modernize Facility (+5 Pts)</span>
                    </span>
                    <span className="font-mono text-[11px] text-amber-400 tabular-nums">
                      $12.0M Capital Cost
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Invest treasury funds into cutting-edge technology to raise raw rating and offset obsolescence drift.
                  </p>
                  <div className="flex items-center gap-2">
                    <select
                      value={selectedFacToUpgrade}
                      onChange={(e) => setSelectedFacToUpgrade(e.target.value as any)}
                      className="flex-1 rounded border border-white/15 bg-[#121824] px-2.5 py-1 text-xs text-slate-200"
                    >
                      <option value="academy">Youth Academy (Raw {fac.academy})</option>
                      <option value="training_complex">Training Complex (Raw {fac.training_complex})</option>
                      <option value="scouting">Scouting Network (Raw {fac.scouting})</option>
                      <option value="medical_center">Medical Center (Raw {fac.medical_center})</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => handleUpgradeFacility(selectedFacToUpgrade)}
                      disabled={!onUpdateState}
                      className="rounded bg-emerald-600 hover:bg-emerald-500 px-3 py-1 text-xs font-medium text-white transition-colors disabled:opacity-50 shrink-0 cursor-pointer"
                    >
                      Upgrade +5
                    </button>
                  </div>
                </div>

                {/* Emergency Board Capital Injection */}
                <div className="rounded-md border border-white/10 bg-[#0B0F17]/70 p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                      <Landmark className="h-3.5 w-3.5 text-purple-400" />
                      <span>Owner Capital Injection</span>
                    </span>
                    <span className="font-mono text-[11px] text-emerald-400 tabular-nums">
                      +$15.0M Liquidity
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Board authorizes an emergency equity contribution from club owners to fortify treasury reserves and prevent default.
                  </p>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[11px] text-slate-500 font-mono">Instant board approval</span>
                    <button
                      type="button"
                      onClick={handleInjectBoardCapital}
                      disabled={!onUpdateState}
                      className="rounded bg-purple-600 hover:bg-purple-500 px-3 py-1 text-xs font-medium text-white transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      Inject +$15.0M Cash
                    </button>
                  </div>
                </div>

                {/* Refurbish Abandoned Assets */}
                <div className="rounded-md border border-white/10 bg-[#0B0F17]/70 p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                      <Wrench className="h-3.5 w-3.5 text-sky-400" />
                      <span>Re-Fund &amp; De-Abandon Asset</span>
                    </span>
                    <span className="font-mono text-[11px] text-amber-400 tabular-nums">
                      $5.0M Refurbishment
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Clear abandonment status on neglected facilities, restoring full development and training multipliers.
                  </p>
                  {(() => {
                    const abandonedKeys = (['academy', 'training_complex', 'scouting', 'medical_center', 'stadium_tier'] as const).filter(
                      (k) => club.abandoned_facilities?.[k]
                    );
                    return abandonedKeys.length > 0 ? (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {abandonedKeys.map((af) => (
                          <button
                            key={af}
                            type="button"
                            onClick={() => handleDeAbandonFacility(af)}
                            className="rounded border border-rose-500/40 bg-rose-500/20 hover:bg-rose-500/30 px-2.5 py-1 text-xs text-rose-200 transition-colors cursor-pointer"
                          >
                            Restore {af.replace('_', ' ')} ($5M)
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-500 italic pt-1">
                        No facilities currently abandoned. All facilities operating normally.
                      </div>
                    );
                  })()}
                </div>

                {/* Austerity Downsize Option */}
                <div className="rounded-md border border-white/10 bg-[#0B0F17]/70 p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                      <TrendingDown className="h-3.5 w-3.5 text-rose-400" />
                      <span>Downsize Facility (-5 Pts)</span>
                    </span>
                    <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                      Cuts Upkeep ~$1.2M/yr
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Scale back overhead on a high-cost facility to protect the club from deficit and insolvency.
                  </p>
                  <div className="flex items-center gap-2">
                    <select
                      id="downsize-select"
                      defaultValue="academy"
                      className="flex-1 rounded border border-white/15 bg-[#121824] px-2.5 py-1 text-xs text-slate-200"
                    >
                      <option value="academy">Youth Academy (Raw {fac.academy})</option>
                      <option value="training_complex">Training Complex (Raw {fac.training_complex})</option>
                      <option value="scouting">Scouting Network (Raw {fac.scouting})</option>
                      <option value="medical_center">Medical Center (Raw {fac.medical_center})</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        const sel = (document.getElementById('downsize-select') as HTMLSelectElement)?.value as any;
                        if (sel) handleDownsizeFacility(sel);
                      }}
                      disabled={!onUpdateState}
                      className="rounded border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 px-3 py-1 text-xs font-medium text-rose-300 transition-colors disabled:opacity-50 shrink-0 cursor-pointer"
                    >
                      Downsize -5
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* Coaching Staff Ledger (Max 5) */}
            <section className="rounded-lg border border-white/10 bg-[#121824] overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
                <div>
                  <h3 className="font-display text-sm font-semibold text-slate-100">
                    Coaching Staff ({coaches.length} / {MAX_COACHES_PER_CLUB})
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Max 2 specialties per coach · Multiplies matched positional player development &amp; potential breakthroughs
                  </p>
                </div>
                <span className="font-mono text-xs text-slate-300 tabular-nums">
                  Avg Coach {dev.avgCoachRating}/100 · Staff Payroll ${totalStaffWagesK.toLocaleString()}K/wk
                </span>
              </div>
              {coaches.length === 0 ? (
                <div className="p-4 text-xs text-slate-500">No coaching staff records yet.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-white/10 text-left text-[11px] uppercase tracking-wider text-slate-500">
                        <th className="py-2 px-4">Coach</th>
                        <th className="py-2 px-2">Nationality</th>
                        <th className="py-2 px-2 text-right">Age</th>
                        <th className="py-2 px-2 text-right">Rating</th>
                        <th className="py-2 px-2">Specialties (Max 2)</th>
                        <th className="py-2 px-2">Tactical Affinity</th>
                        <th className="py-2 px-2 text-right">Developed</th>
                        <th className="py-2 px-2 text-right">Wage</th>
                        <th className="py-2 px-4 text-right">Contract</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {coaches.map((c) => (
                        <tr key={c.id} className="hover:bg-white/[0.03]">
                          <td className="py-2 px-4 font-medium text-slate-100">{c.name}</td>
                          <td className="py-2 px-2 text-slate-300">
                            <span className="inline-flex items-center gap-1.5">
                              <NationFlag nation={c.nationality} size="xs" />
                              <span>{c.nationality}</span>
                            </span>
                          </td>
                          <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-300">{c.age}</td>
                          <td className="py-2 px-2 text-right font-mono font-bold tabular-nums text-amber-400">
                            {c.rating}
                          </td>
                          <td className="py-2 px-2 text-slate-200 font-medium">
                            {c.specialties.join(' / ')}
                          </td>
                          <td className="py-2 px-2 text-slate-400">{c.tactical_affinity}</td>
                          <td className="py-2 px-2 text-right font-mono tabular-nums text-emerald-400">
                            {c.players_developed}
                          </td>
                          <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-300">
                            ${c.weekly_wage}K/wk
                          </td>
                          <td className="py-2 px-4 text-right font-mono tabular-nums text-slate-400">
                            {c.contract_years_remaining}y
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Medical Staff Ledger (Max 5) */}
            <section className="rounded-lg border border-white/10 bg-[#121824] overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
                <div>
                  <h3 className="font-display text-sm font-semibold text-slate-100">
                    Medical Department ({medStaff.length} / {MAX_MEDICAL_STAFF_PER_CLUB})
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Reduces matchday injury rate, mitigates career-ending risk, and speeds rehab recovery
                  </p>
                </div>
                <span className="font-mono text-xs text-slate-300 tabular-nums">
                  Avg Med {med.avgMedRating}/100 · Head {med.headMedRating}/100
                </span>
              </div>
              {medStaff.length === 0 ? (
                <div className="p-4 text-xs text-slate-500">No medical staff records yet.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-white/10 text-left text-[11px] uppercase tracking-wider text-slate-500">
                        <th className="py-2 px-4">Specialist</th>
                        <th className="py-2 px-2">Role</th>
                        <th className="py-2 px-2">Nationality</th>
                        <th className="py-2 px-2 text-right">Age</th>
                        <th className="py-2 px-2 text-right">Rating</th>
                        <th className="py-2 px-2 text-right">Treated</th>
                        <th className="py-2 px-2 text-right">Wage</th>
                        <th className="py-2 px-4 text-right">Contract</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {medStaff.map((m) => (
                        <tr key={m.id} className="hover:bg-white/[0.03]">
                          <td className="py-2 px-4 font-medium text-slate-100">{m.name}</td>
                          <td className="py-2 px-2 text-slate-300">{m.role}</td>
                          <td className="py-2 px-2 text-slate-300">
                            <span className="inline-flex items-center gap-1.5">
                              <NationFlag nation={m.nationality} size="xs" />
                              <span>{m.nationality}</span>
                            </span>
                          </td>
                          <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-300">{m.age}</td>
                          <td className="py-2 px-2 text-right font-mono font-bold tabular-nums text-sky-400">
                            {m.rating}
                          </td>
                          <td className="py-2 px-2 text-right font-mono tabular-nums text-emerald-400">
                            {m.injuries_treated}
                          </td>
                          <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-300">
                            ${m.weekly_wage}K/wk
                          </td>
                          <td className="py-2 px-4 text-right font-mono tabular-nums text-slate-400">
                            {m.contract_years_remaining}y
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
      })()}

      {/* SUB-PAGE: ONGOING CLUB OPERATIONS, TRAINING & COUNTDOWNS */}
      {tab === 'ongoing' && (() => {
        const curWeek = state.live_season?.currentWeek || state.meta?.currentWeek || 1;
        const techBase = state.meta?.tech_base_year;
        const trainingMetrics = computeTrainingSpeedAndQuality(club, trainKind, currentYear, techBase);
        const sortedRosterForTrain = [...roster].sort((a, b) => b.overall - a.overall);
        const selectedPlayer =
          sortedRosterForTrain.find((p) => p.id === trainPlayerId || p.name === trainPlayerId) ||
          sortedRosterForTrain[0] ||
          null;
        const eligiblePositions = selectedPlayer ? getEligiblePositionTargets(selectedPlayer) : [];
        const eligibleTraits = selectedPlayer ? getEligibleTraitTargets(selectedPlayer) : [];
        const resolvedTrainTarget =
          trainKind === 'POSITION_TRAINING'
            ? eligiblePositions.includes(trainTarget)
              ? trainTarget
              : eligiblePositions[0] || ''
            : eligibleTraits.some((et) => et.trait === trainTarget && et.compatible)
            ? trainTarget
            : eligibleTraits.find((et) => et.compatible)?.trait || '';

        const handleLaunchTraining = () => {
          if (!onUpdateState || !selectedPlayer || !resolvedTrainTarget) return;
          const newState: StateFile = JSON.parse(JSON.stringify(state));
          const targetClub = newState.players?.[league]?.clubs?.[name];
          if (!targetClub) return;
          const targetPlayer = (targetClub.players || []).find(
            (p) => p.id === selectedPlayer.id || p.name === selectedPlayer.name
          );
          if (!targetPlayer) return;

          const res = startClubTrainingTask({
            club: targetClub,
            kind: trainKind,
            player: targetPlayer,
            target: resolvedTrainTarget,
            season: currentYear,
            currentWeek: curWeek,
            techBaseYear: techBase,
          });
          if (!res.ok) {
            setOngoingMsg({ text: res.error || 'Could not assign training task.', tone: 'error' });
            return;
          }
          onUpdateState(newState);
          setOngoingMsg({
            text: `Started ${trainKind === 'POSITION_TRAINING' ? `${resolvedTrainTarget} conversion` : `${resolvedTrainTarget} trait coaching`} for ${selectedPlayer.name} — finishes Wk ${res.task!.completionWeek} (${res.task!.totalWeeks} wks).`,
            tone: 'success',
          });
        };

        const handleEnhanceClubIconicGoal = async (goal: IconicGoalRecord) => {
          if (enhancingGoalId) return;
          setEnhancingGoalId(goal.id);
          setGoalFolkloreError(null);
          try {
            const res = await enhanceIconicGoalFolklore(goal);
            const formatted = formatFolkloreText(res);
            if (onUpdateState) {
              const newState: StateFile = JSON.parse(JSON.stringify(state));
              const patchList = (list?: IconicGoalRecord[]) => {
                for (const item of list || []) {
                  if (item.id === goal.id) item.aiFolklore = formatted;
                }
              };
              patchList(newState.iconic_goals);
              if (newState.live_season?.iconicGoals) patchList(newState.live_season.iconicGoals);
              for (const lgObj of Object.values(newState.players || {})) {
                for (const clObj of Object.values(lgObj.clubs || {})) {
                  for (const pl of clObj.players || []) {
                    if (pl.iconic_goals?.length) patchList(pl.iconic_goals);
                  }
                }
              }
              onUpdateState(newState);
            }
          } catch (err) {
            setGoalFolkloreError(err instanceof Error ? err.message : 'Unable to enhance iconic goal folklore.');
          } finally {
            setEnhancingGoalId(null);
          }
        };

        return (
          <div className="space-y-5">
            {/* Facility Training Efficiency KPI Strip */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 text-xs">
              <div className="rounded border border-white/10 bg-[#121824] p-3">
                <div className="text-[11px] text-slate-400">Training Complex Efficiency</div>
                <div className="mt-1 font-mono text-base font-bold text-amber-400 tabular-nums">
                  {trainingMetrics.facilitySpeedMult.toFixed(2)}x Speed
                </div>
                <div className="text-[10px] text-slate-500">
                  Eff. Complex {trainingMetrics.effectiveTrainingLevel} · Coaches {trainingMetrics.coachRating}
                </div>
              </div>
              <div className="rounded border border-white/10 bg-[#121824] p-3">
                <div className="text-[11px] text-slate-400">Completion Duration</div>
                <div className="mt-1 font-mono text-base font-bold text-emerald-400 tabular-nums">
                  {trainingMetrics.totalWeeks} Weeks
                </div>
                <div className="text-[10px] text-slate-500">
                  {trainKind === 'POSITION_TRAINING' ? 'Position Conversion' : 'Trait Coaching'} · S{currentYear} Wk {curWeek}
                </div>
              </div>
              <div className="rounded border border-white/10 bg-[#121824] p-3">
                <div className="text-[11px] text-slate-400">Mastery Quality Ceiling</div>
                <div className="mt-1 font-mono text-base font-bold text-sky-400 tabular-nums">
                  {trainingMetrics.qualityScore}/99
                </div>
                <div className="text-[10px] text-slate-500">Scales tactical instinct &amp; stat gains</div>
              </div>
              <div className="rounded border border-white/10 bg-[#121824] p-3">
                <div className="text-[11px] text-slate-400">Active Drill Slots</div>
                <div className="mt-1 font-mono text-base font-bold text-slate-100 tabular-nums">
                  {activeOngoingTasks.length} / {trainingMetrics.maxConcurrentTasks}
                </div>
                <div className="text-[10px] text-slate-500">Upgrade Training Complex to expand</div>
              </div>
            </div>

            {/* Interactive Training Program Launcher */}
            <section className="rounded-lg border border-amber-400/25 bg-[#121824] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                <div>
                  <h3 className="font-display text-sm font-semibold text-slate-100">
                    Launch Club Position or Trait Training Program
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Assign multi-week coaching assignments synced with weekly calendar progression and facility quality.
                  </p>
                </div>
                <div className="flex items-center gap-1 rounded border border-white/10 bg-[#0B0F17] p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setTrainKind('POSITION_TRAINING')}
                    className={`rounded px-2.5 py-1 font-medium whitespace-nowrap ${
                      trainKind === 'POSITION_TRAINING' ? 'bg-amber-400 text-[#0B0F17] font-semibold' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Position Training
                  </button>
                  <button
                    type="button"
                    onClick={() => setTrainKind('TRAIT_TRAINING')}
                    className={`rounded px-2.5 py-1 font-medium whitespace-nowrap ${
                      trainKind === 'TRAIT_TRAINING' ? 'bg-amber-400 text-[#0B0F17] font-semibold' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Trait Coaching
                  </button>
                </div>
              </div>

              {ongoingMsg && (
                <div
                  className={`flex items-center justify-between gap-2 rounded border px-3 py-2 text-xs ${
                    ongoingMsg.tone === 'success'
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                      : 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                  }`}
                >
                  <span>{ongoingMsg.text}</span>
                  <button
                    type="button"
                    onClick={() => setOngoingMsg(null)}
                    className="text-[11px] text-slate-400 hover:text-white"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 items-end text-xs">
                <div className="sm:col-span-4">
                  <label className="mb-1 block text-[11px] text-slate-400">Squad Player</label>
                  <select
                    value={selectedPlayer?.id || selectedPlayer?.name || ''}
                    onChange={(e) => setTrainPlayerId(e.target.value)}
                    className="w-full rounded border border-white/15 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                  >
                    {sortedRosterForTrain.map((p) => {
                      const busy = activeOngoingTasks.some((t) => t.playerId === p.id);
                      return (
                        <option key={p.id || p.name} value={p.id || p.name}>
                          {p.name} ({p.position} · {p.age}y · {p.overall} OVR){busy ? ' [Busy]' : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div className="sm:col-span-5">
                  <label className="mb-1 block text-[11px] text-slate-400">
                    {trainKind === 'POSITION_TRAINING' ? 'Target Club-Trained Position' : 'Target Synchronized Trait'}
                  </label>
                  {trainKind === 'POSITION_TRAINING' ? (
                    <select
                      value={resolvedTrainTarget}
                      onChange={(e) => setTrainTarget(e.target.value)}
                      disabled={eligiblePositions.length === 0}
                      className="w-full rounded border border-white/15 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-100 disabled:opacity-50 focus:border-amber-400 focus:outline-none"
                    >
                      {eligiblePositions.length === 0 ? (
                        <option value="">No eligible outfield positions</option>
                      ) : (
                        eligiblePositions.map((pos) => (
                          <option key={pos} value={pos}>
                            Convert to {pos} (~{trainingMetrics.totalWeeks} wks · Finish Wk {Math.min(51, curWeek + trainingMetrics.totalWeeks)})
                          </option>
                        ))
                      )}
                    </select>
                  ) : (
                    <select
                      value={resolvedTrainTarget}
                      onChange={(e) => setTrainTarget(e.target.value)}
                      disabled={eligibleTraits.filter((t) => t.compatible).length === 0}
                      className="w-full rounded border border-white/15 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-100 disabled:opacity-50 focus:border-amber-400 focus:outline-none"
                    >
                      {eligibleTraits.filter((t) => t.compatible).length === 0 ? (
                        <option value="">No compatible new traits available</option>
                      ) : (
                        eligibleTraits.map((t) => (
                          <option key={t.trait} value={t.trait} disabled={!t.compatible}>
                            {t.trait} {t.compatible ? `(✓ Fit · ~${trainingMetrics.totalWeeks} wks)` : `(Blocked: ${t.reason})`}
                          </option>
                        ))
                      )}
                    </select>
                  )}
                </div>

                <div className="sm:col-span-3">
                  <button
                    type="button"
                    onClick={handleLaunchTraining}
                    disabled={
                      !onUpdateState ||
                      !selectedPlayer ||
                      !resolvedTrainTarget ||
                      activeOngoingTasks.some((t) => t.playerId === selectedPlayer.id) ||
                      activeOngoingTasks.length >= trainingMetrics.maxConcurrentTasks
                    }
                    className="w-full rounded bg-amber-400 px-3 py-1.5 font-semibold text-[#0B0F17] hover:bg-amber-300 disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                  >
                    {trainKind === 'POSITION_TRAINING' ? 'Start Position Drill' : 'Start Trait Coaching'}
                  </button>
                </div>
              </div>
              {selectedPlayer && trainKind === 'TRAIT_TRAINING' && resolvedTrainTarget && (() => {
                const info = eligibleTraits.find((et) => et.trait === resolvedTrainTarget);
                return info?.summary ? (
                  <div className="text-[11px] text-slate-400">
                    Trait effect: <span className="text-slate-200">{info.summary}</span>
                  </div>
                ) : null;
              })()}
            </section>

            {/* Active Ongoing Tasks */}
            <section className="rounded-lg border border-white/10 bg-[#121824] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
                <h3 className="font-display text-sm font-semibold text-slate-100">
                  Active Coaching &amp; Conversion Assignments ({activeOngoingTasks.length})
                </h3>
                <span className="font-mono text-[11px] text-amber-300 tabular-nums">
                  Current Calendar: S{currentYear} Wk {curWeek}
                </span>
              </div>
              {activeOngoingTasks.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No active coaching assignments right now. Launch one above or advance weekly simulation for CPU managers to assign youth conversion and trait drills.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {activeOngoingTasks.map((task) => {
                    const doneWks = Math.max(0, task.totalWeeks - task.weeksRemaining);
                    const pct = Math.max(5, Math.min(100, Math.round((doneWks / Math.max(1, task.totalWeeks)) * 100)));
                    const targetLabel =
                      task.kind === 'POSITION_TRAINING'
                        ? `Retraining → ${task.targetPosition}`
                        : `Trait Mastery → ${task.targetTrait}`;
                    return (
                      <div key={task.id} className="rounded border border-white/10 bg-[#0B0F17]/75 p-3 text-xs space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                                task.kind === 'POSITION_TRAINING'
                                  ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
                                  : 'border-sky-400/35 bg-sky-500/15 text-sky-300'
                              }`}
                            >
                              {task.kind === 'POSITION_TRAINING' ? 'POS DRILL' : 'TRAIT COACH'}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                onInspect({
                                  kind: 'player',
                                  name: task.playerName || '',
                                  club: name,
                                  league,
                                  id: task.playerId,
                                })
                              }
                              className="font-semibold text-slate-100 hover:text-amber-400 hover:underline"
                            >
                              {task.playerName}
                            </button>
                            <span className="font-mono text-[11px] text-slate-400">({task.playerPos})</span>
                            <span className="font-mono font-semibold text-amber-300">{targetLabel}</span>
                          </div>
                          <div className="font-mono text-[11px] tabular-nums text-slate-200">
                            Wk {task.startedWeek} → <strong className="text-emerald-300">Wk {task.completionWeek}</strong>{' '}
                            <span className="text-slate-400">({task.weeksRemaining} wk left)</span>
                          </div>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                          <div className="h-full bg-amber-400 transition-all" style={{ width: `${pct}%` }} />
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                          <span>{task.notes}</span>
                          <span className="font-mono tabular-nums text-slate-300">
                            {task.facilitySpeedMult.toFixed(2)}x Speed · Target Mastery {task.qualityScore}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Medical Bay Countdowns + Active Loans & Pending Deals */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* Medical Bay Recovery Countdowns */}
              <section className="rounded-lg border border-white/10 bg-[#121824] p-4 space-y-2.5">
                <div className="flex items-center justify-between border-b border-white/10 pb-2">
                  <h3 className="font-display text-sm font-semibold text-rose-300">
                    Medical Bay Recovery Countdowns ({injuredSquad.length})
                  </h3>
                  <span className="font-mono text-[11px] text-slate-400">Med Facility Lvl {Math.round(club.facilities?.medical_center ?? 70)}</span>
                </div>
                {injuredSquad.length === 0 ? (
                  <p className="text-xs text-slate-500">All squad players are medically cleared for selection.</p>
                ) : (
                  <div className="divide-y divide-white/5 text-xs">
                    {injuredSquad.map((p) => {
                      const wksLeft = p.season_stats?.injured_weeks || 0;
                      const latestLog = p.season_stats?.injury_log?.[p.season_stats.injury_log.length - 1];
                      const estReturnWk = Math.min(52, curWeek + wksLeft);
                      return (
                        <div key={p.id || p.name} className="py-2 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => onInspect({ kind: 'player', name: p.name, club: name, league, id: p.id })}
                              className="font-semibold text-slate-100 hover:text-amber-400 hover:underline truncate block text-left"
                            >
                              {p.name} ({p.position} · {p.overall})
                            </button>
                            <div className="text-[11px] text-slate-400 truncate">
                              {latestLog?.diagnosis || 'Match/training knock'}
                              {latestLog?.competition ? ` · ${latestLog.competition}` : ''}
                            </div>
                          </div>
                          <div className="shrink-0 text-right font-mono tabular-nums">
                            <div className="text-rose-300 font-bold">{wksLeft} wks left</div>
                            <div className="text-[10px] text-slate-400">Est. Return Wk {estReturnWk}</div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Active Loans & Pending Moves Summary */}
              <section className="rounded-lg border border-white/10 bg-[#121824] p-4 space-y-2.5">
                <div className="flex items-center justify-between border-b border-white/10 pb-2">
                  <h3 className="font-display text-sm font-semibold text-emerald-300">
                    Active Loans &amp; Pending Transfers ({loanActivity.loanedIn.length + loanActivity.loanedOut.length + clubPendingTransfers.length})
                  </h3>
                  <span className="text-[11px] text-slate-400">Window settlements</span>
                </div>
                {loanActivity.loanedIn.length === 0 && loanActivity.loanedOut.length === 0 && clubPendingTransfers.length === 0 ? (
                  <p className="text-xs text-slate-500">No active loan spells or pre-agreed future moves queued.</p>
                ) : (
                  <div className="divide-y divide-white/5 text-xs max-h-72 overflow-y-auto pr-1">
                    {loanActivity.loanedIn.map((p) => (
                      <div key={`ong-in-${p.id}`} className="py-2 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[10px] font-bold text-emerald-400">LOAN IN</span>
                            <button
                              type="button"
                              onClick={() => onInspect({ kind: 'player', name: p.name, club: name, league, id: p.id })}
                              className="font-semibold text-slate-100 hover:text-amber-400 truncate"
                            >
                              {p.name} ({p.position})
                            </button>
                          </div>
                          <div className="text-[11px] text-slate-400 truncate">
                            From {p.loan_info!.parentClub} · Split {p.loan_info!.wageSplitPct}%
                            {p.loan_info!.loanFeeM > 0 ? ` · Fee $${p.loan_info!.loanFeeM.toFixed(1)}M` : ''}
                            {p.loan_info!.reason ? ` · ${p.loan_info!.reason}` : ''}
                          </div>
                        </div>
                        <span className="shrink-0 font-mono text-[11px] text-emerald-300 tabular-nums">
                          {p.loan_info!.optionToBuyM != null ? `Opt $${p.loan_info!.optionToBuyM.toFixed(1)}M` : 'Dry Loan'}
                        </span>
                      </div>
                    ))}
                    {loanActivity.loanedOut.map(({ player: p, currentClub, currentLeague }) => (
                      <div key={`ong-out-${p.id}`} className="py-2 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[10px] font-bold text-sky-400">LOAN OUT</span>
                            <button
                              type="button"
                              onClick={() => onInspect({ kind: 'player', name: p.name, club: currentClub, league: currentLeague, id: p.id })}
                              className="font-semibold text-slate-100 hover:text-amber-400 truncate"
                            >
                              {p.name} ({p.position})
                            </button>
                          </div>
                          <div className="text-[11px] text-slate-400 truncate">
                            At {currentClub} ({currentLeague}) · {p.season_stats?.apps || 0}a · {p.season_stats?.goals || 0}G {p.season_stats?.assists || 0}A
                            {p.loan_info?.reason ? ` · ${p.loan_info.reason}` : ''}
                          </div>
                        </div>
                        <span className="shrink-0 font-mono text-[11px] text-sky-300 tabular-nums">
                          Ends S{p.loan_info?.endSeason ?? currentYear}
                        </span>
                      </div>
                    ))}
                    {clubPendingTransfers.map((pt) => {
                      const isIncoming = pt.to === name;
                      return (
                        <div key={`ong-pt-${pt.id}`} className="py-2 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className={`font-mono text-[10px] font-bold ${isIncoming ? 'text-amber-300' : 'text-rose-300'}`}>
                                {isIncoming ? 'ARRIVAL' : 'DEPARTURE'}
                              </span>
                              <span className="font-semibold text-slate-100 truncate">{pt.playerName}</span>
                            </div>
                            <div className="text-[11px] text-slate-400 truncate">
                              {isIncoming ? `From ${pt.from}` : `To ${pt.to}`} · {pt.effectiveWindow} S{pt.effectiveSeason}
                            </div>
                          </div>
                          <span className="shrink-0 font-mono text-[11px] text-amber-300 tabular-nums">
                            {pt.isFreeAgent ? 'Free' : `$${pt.feeM.toFixed(1)}M`}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>

            {/* Completed Training Milestones */}
            {completedOngoingTasks.length > 0 && (
              <section className="rounded-lg border border-white/10 bg-[#121824] p-4 space-y-2.5">
                <h3 className="font-display text-sm font-semibold text-slate-100">
                  Completed Coaching Milestones ({completedOngoingTasks.length})
                </h3>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
                  {completedOngoingTasks.map((t) => (
                    <div key={t.id} className="rounded border border-emerald-500/25 bg-emerald-500/[0.05] px-3 py-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-100 truncate">
                          {t.playerName} →{' '}
                          <span className="text-emerald-300">
                            {t.kind === 'POSITION_TRAINING' ? t.targetPosition : t.targetTrait}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400">
                          S{t.startedSeason} Wk {t.startedWeek}–Wk {t.completionWeek} · Mastery {t.qualityScore}
                        </div>
                      </div>
                      <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Club Iconic Goals & Folklore Archive */}
            {clubIconicGoals.length > 0 && (
              <section className="rounded-lg border border-amber-400/25 bg-[#121824] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-amber-300">
                      Club Iconic Goals &amp; Folklore ({clubIconicGoals.length})
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Rare documented moments involving {name} players or fixtures
                    </p>
                  </div>
                  {goalFolkloreError && (
                    <span className="text-[11px] text-rose-300">{goalFolkloreError}</span>
                  )}
                </div>
                <div className="space-y-3">
                  {clubIconicGoals.map((g) => (
                    <div key={g.id} className="rounded border border-white/10 bg-[#0B0F17]/80 p-3 text-xs space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded border border-amber-400/40 bg-amber-400/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                            PUSKÁS {g.puskasScore.toFixed(1)}
                          </span>
                          <button
                            type="button"
                            onClick={() => onInspect({ kind: 'player', name: g.scorerName, club: g.scorerClub, id: g.scorerId })}
                            className="font-semibold text-slate-100 hover:text-amber-400 hover:underline"
                          >
                            {g.scorerName}
                          </button>
                          <span className="font-mono text-[11px] text-slate-400">
                            ({g.scorerClub}) · S{g.season} {formatWeekTag(g.week)} · {g.minute}&apos; · {g.goalType}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleEnhanceClubIconicGoal(g)}
                          disabled={enhancingGoalId === g.id}
                          className="inline-flex items-center gap-1 rounded border border-amber-400/35 bg-amber-400/10 px-2 py-0.5 text-[11px] font-medium text-amber-300 hover:bg-amber-400/20 disabled:opacity-50"
                        >
                          <Sparkles className="h-3 w-3" />
                          <span>{enhancingGoalId === g.id ? 'Enhancing...' : g.aiFolklore ? 'Regenerate AI Folklore' : 'Enhance Folklore (AI)'}</span>
                        </button>
                      </div>
                      <p className="text-slate-300 leading-relaxed">{g.narrative}</p>
                      {g.bestDefenderBeaten && (
                        <div className="text-[11px] text-slate-400">
                          Best Defender Beaten:{' '}
                          <button
                            type="button"
                            onClick={() => onInspect({ kind: 'player', name: g.bestDefenderBeaten!.name })}
                            className="text-sky-300 hover:underline font-medium"
                          >
                            {g.bestDefenderBeaten.name} ({g.bestDefenderBeaten.ovr} OVR)
                          </button>
                        </div>
                      )}
                      {g.aiFolklore && (
                        <div className="rounded border border-amber-400/25 bg-amber-400/[0.06] px-2.5 py-1.5 text-[11px] text-amber-100 leading-relaxed">
                          <span className="font-mono text-[10px] uppercase text-amber-400 mr-1.5">AI Chronicle:</span>
                          {g.aiFolklore}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        );
      })()}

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
                  {(['ALL', 'Derbies', 'League', 'Domestic Cup', 'Champions Cup', '2nd ChCup', 'CWC', 'Custom Cups', 'Friendlies'] as const).map((cf) => (
                    <button
                      key={cf}
                      type="button"
                      onClick={() => setCompFilter(cf)}
                      className={`rounded px-2.5 py-1 font-medium whitespace-nowrap shrink-0 ${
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
                <p className="text-xs text-slate-500 py-4">
                  {compFilter === 'Derbies'
                    ? `No derby clashes played in Season ${state.meta.year}.`
                    : 'No matches played in this competition.'}
                </p>
              ) : (
                <div className="overflow-x-auto rounded-md border border-white/10 bg-[#121824]">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/10 text-slate-400">
                        <th className="px-2.5 py-2">Wk</th>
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
                          <td className="px-2.5 py-2 font-mono text-[11px] font-semibold text-amber-300 tabular-nums whitespace-nowrap">
                            {formatWeekTag(item.calWeek ?? item.match)}
                          </td>
                          <td className="px-3 py-2 text-slate-300 whitespace-nowrap">
                            {item.comp} · <span className="font-mono text-slate-400">{item.stage}</span>
                            {item.match.isDerby && (
                              <span
                                className="ml-2 font-mono text-[10px] font-semibold text-amber-400"
                                title={item.match.rivalryLabel || 'Derby'}
                              >
                                Derby
                              </span>
                            )}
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

              {compFilter === 'Derbies' && (
                <div className="rounded-lg border border-white/10 bg-[#121824] p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
                    <h3 className="font-display text-sm font-semibold text-slate-100">
                      Multi-Season Derby Match Archive ({derbyHistoryRecords.length})
                    </h3>
                    <span className="text-[11px] font-mono text-slate-400">
                      Persisted historical meetings across seasons
                    </span>
                  </div>
                  {derbyHistoryRecords.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No historical derby match logs saved yet. Advance a season to archive rivalry clashes.
                    </p>
                  ) : (
                    <div className="overflow-x-auto max-h-72 overflow-y-auto">
                      <table className="w-full border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-white/10 text-slate-400">
                            <th className="px-2 py-1.5">Year</th>
                            <th className="px-2 py-1.5">Rivalry</th>
                            <th className="px-2 py-1.5">H/A</th>
                            <th className="px-2 py-1.5">Rival</th>
                            <th className="px-2 py-1.5 text-center">Score</th>
                            <th className="px-2 py-1.5">Competition</th>
                            <th className="px-2 py-1.5">MOTM</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5 font-mono tabular-nums">
                          {derbyHistoryRecords.map((dh, idx) => (
                            <tr key={`${dh.year}-${dh.opponent}-${idx}`} className="hover:bg-white/[0.03]">
                              <td className="px-2 py-1.5 text-amber-400 font-bold">{dh.year}</td>
                              <td className="px-2 py-1.5 font-sans text-slate-300">{dh.rivalryLabel}</td>
                              <td className="px-2 py-1.5 text-slate-400">{dh.isHome ? 'H' : 'A'}</td>
                              <td className="px-2 py-1.5 font-sans">
                                <button
                                  type="button"
                                  onClick={() => onInspect({ kind: 'club', name: dh.opponent })}
                                  className="font-medium text-slate-100 hover:text-amber-400 hover:underline"
                                >
                                  {dh.opponent}
                                </button>
                              </td>
                              <td className="px-2 py-1.5 text-center">
                                <span
                                  className={`font-semibold ${
                                    dh.outcome === 'W'
                                      ? 'text-emerald-400'
                                      : dh.outcome === 'L'
                                      ? 'text-rose-400'
                                      : 'text-amber-300'
                                  }`}
                                >
                                  {dh.scoreFor}-{dh.scoreAgainst} {dh.outcome}
                                  {dh.pensLabel ? ` (${dh.pensLabel})` : ''}
                                </span>
                              </td>
                              <td className="px-2 py-1.5 font-sans text-slate-400">
                                {dh.competition || '—'}
                              </td>
                              <td className="px-2 py-1.5 font-sans text-slate-400">
                                {dh.motm || '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* SUB-PAGE 4: HISTORY & TRANSFERS */}
      {tab === 'history' && (
        <div className="space-y-5">
          {/* Historical Summary & Silverware Timeline */}
          <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-5 text-xs">
            {[
              [
                'Best / Worst Finish',
                clubSilverwareAndSummary.bestPos
                  ? `${clubSilverwareAndSummary.bestPos}${posSuffix(clubSilverwareAndSummary.bestPos)} / ${clubSilverwareAndSummary.worstPos}${posSuffix(clubSilverwareAndSummary.worstPos!)}`
                  : '—',
              ],
              [
                'Avg League Pos',
                clubSilverwareAndSummary.avgPos ? clubSilverwareAndSummary.avgPos.toFixed(1) : '—',
              ],
              ['Top-4 Finishes', String(clubSilverwareAndSummary.top4)],
              ['Inflow Value', formatMarketValue(clubTransfers.totalInValue)],
              ['Outflow Value', formatMarketValue(clubTransfers.totalOutValue)],
            ].map(([lbl, val]) => (
              <div key={String(lbl)} className="rounded border border-white/10 bg-[#121824] p-2.5">
                <div className="text-[11px] text-slate-400">{lbl}</div>
                <div className="mt-0.5 font-mono text-sm font-bold text-slate-100 tabular-nums">{val}</div>
              </div>
            ))}
          </section>

          {(clubSilverwareAndSummary.leagueYears.length > 0 ||
            clubSilverwareAndSummary.tier2Years.length > 0 ||
            clubSilverwareAndSummary.chCupYears.length > 0 ||
            clubSilverwareAndSummary.secChCupYears.length > 0 ||
            clubSilverwareAndSummary.cwcYears.length > 0) && (
            <section className="rounded-lg border border-white/10 bg-[#121824] p-3.5 text-xs space-y-1.5">
              <div className="font-display text-sm font-semibold text-slate-100">Championship Timeline</div>
              {clubSilverwareAndSummary.leagueYears.length > 0 && (
                <div className="font-mono text-slate-300 tabular-nums">
                  <span className="font-sans text-amber-400 font-medium">Tier 1 League Titles:</span>{' '}
                  {clubSilverwareAndSummary.leagueYears.join(', ')}
                </div>
              )}
              {clubSilverwareAndSummary.tier2Years.length > 0 && (
                <div className="font-mono text-slate-300 tabular-nums">
                  <span className="font-sans text-sky-400 font-medium">Tier 2 Division Titles:</span>{' '}
                  {clubSilverwareAndSummary.tier2Years.join(', ')}
                </div>
              )}
              {clubSilverwareAndSummary.domesticCupYears.length > 0 && (
                <div className="font-mono text-slate-300 tabular-nums">
                  <span className="font-sans text-amber-400 font-medium">Domestic Cup Titles:</span>{' '}
                  {clubSilverwareAndSummary.domesticCupYears.join(', ')}
                </div>
              )}
              {clubSilverwareAndSummary.chCupYears.length > 0 && (
                <div className="font-mono text-slate-300 tabular-nums">
                  <span className="font-sans text-emerald-400 font-medium">Champions Cup:</span>{' '}
                  {clubSilverwareAndSummary.chCupYears.join(', ')}
                </div>
              )}
              {clubSilverwareAndSummary.secChCupYears.length > 0 && (
                <div className="font-mono text-slate-300 tabular-nums">
                  <span className="font-sans text-cyan-300 font-medium">2nd Champions Cup:</span>{' '}
                  {clubSilverwareAndSummary.secChCupYears.join(', ')}
                </div>
              )}
              {clubSilverwareAndSummary.cwcYears.length > 0 && (
                <div className="font-mono text-slate-300 tabular-nums">
                  <span className="font-sans text-sky-400 font-medium">Club World Cup:</span>{' '}
                  {clubSilverwareAndSummary.cwcYears.join(', ')}
                </div>
              )}
            </section>
          )}

          {/* Division History & Pyramid Trajectory */}
          <section className="rounded-lg border border-white/10 bg-[#121824] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-sm font-semibold text-slate-100">
                Division History &amp; Pyramid Trajectory ({clubSilverwareAndSummary.divisionHistory.length} Seasons)
              </h3>
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums">
                <span className="rounded border border-amber-400/25 bg-amber-400/10 px-2 py-0.5 text-amber-300">
                  T1: {clubSilverwareAndSummary.tier1Seasons}y
                </span>
                <span className="rounded border border-sky-400/25 bg-sky-400/10 px-2 py-0.5 text-sky-300">
                  T2: {clubSilverwareAndSummary.tier2Seasons}y
                </span>
                <span className="rounded border border-emerald-400/25 bg-emerald-400/10 px-2 py-0.5 text-emerald-300">
                  ↑ {clubSilverwareAndSummary.promotionsCount} Pro
                </span>
                <span className="rounded border border-rose-400/25 bg-rose-400/10 px-2 py-0.5 text-rose-300">
                  ↓ {clubSilverwareAndSummary.relegationsCount} Rel
                </span>
              </div>
            </div>

            {clubSilverwareAndSummary.divisionHistory.length === 0 ? (
              <p className="text-xs text-slate-500">No completed league seasons recorded yet.</p>
            ) : (
              <>
                {clubSilverwareAndSummary.divisionHistory.length >= 2 && (
                  <div className="overflow-x-auto">
                    <svg viewBox="0 0 420 96" className="h-24 w-full max-w-lg">
                      <line x1="20" y1="14" x2="400" y2="14" stroke="rgba(251,191,36,0.2)" strokeDasharray="3 3" />
                      <line x1="20" y1="82" x2="400" y2="82" stroke="rgba(255,255,255,0.08)" />
                      {(() => {
                        const rows = clubSilverwareAndSummary.divisionHistory;
                        const pts = rows.map((d, i) => {
                          const x = 20 + (i / Math.max(1, rows.length - 1)) * 380;
                          const y = 14 + ((d.pos - 1) / 15) * 68;
                          return { x, y, ...d };
                        });
                        const polyline = pts.map((p) => `${p.x},${p.y}`).join(' ');
                        return (
                          <>
                            <polyline
                              fill="none"
                              stroke="#94a3b8"
                              strokeWidth="1.75"
                              strokeLinejoin="round"
                              points={polyline}
                            />
                            {pts.map((p) => (
                              <g key={p.year}>
                                <circle
                                  cx={p.x}
                                  cy={p.y}
                                  r="4"
                                  fill={p.tier === 1 ? '#fbbf24' : '#38bdf8'}
                                  stroke="#0B0F17"
                                  strokeWidth="1.2"
                                />
                                <title>{`${p.year} (${p.league} · Tier ${p.tier}): ${p.pos}${posSuffix(p.pos)}${
                                  p.status ? ` · ${p.status}` : ''
                                }`}</title>
                              </g>
                            ))}
                          </>
                        );
                      })()}
                    </svg>
                    <div className="mt-1 flex items-center gap-4 text-[10px] font-mono text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2 w-2 rounded-full bg-amber-400" /> Tier 1 (Top Flight)
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2 w-2 rounded-full bg-sky-400" /> Tier 2 (2nd Division)
                      </span>
                    </div>
                  </div>
                )}

                <div className="overflow-x-auto rounded border border-white/10 bg-[#0B0F17]/60">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="bg-[#121824] text-slate-400">
                      <tr className="border-b border-white/10">
                        <th className="px-3 py-1.5">Year</th>
                        <th className="px-2 py-1.5">League</th>
                        <th className="px-2 py-1.5 text-center">Tier</th>
                        <th className="px-2 py-1.5 text-right">Finish</th>
                        <th className="px-2 py-1.5 text-right">Pts</th>
                        <th className="px-3 py-1.5 text-right">Outcome</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5 font-mono tabular-nums">
                      {(() => {
                        const rev = [...clubSilverwareAndSummary.divisionHistory].reverse();
                        return showAllDivHistory ? rev : rev.slice(0, 12);
                      })().map((d) => (
                        <tr key={d.year} className="hover:bg-white/[0.03]">
                          <td className="px-3 py-1.5 font-bold text-slate-200">{d.year}</td>
                          <td className="px-2 py-1.5 font-sans">
                            <button
                              type="button"
                              onClick={() => onInspect({ kind: 'league', code: d.league })}
                              className="text-sky-400 hover:underline text-left"
                            >
                              {d.league} <span className="text-slate-500">· {d.leagueName}</span>
                            </button>
                          </td>
                          <td className="px-2 py-1.5 text-center">
                            <span className={d.tier === 1 ? 'text-amber-300' : 'text-sky-300'}>T{d.tier}</span>
                          </td>
                          <td
                            className={`px-2 py-1.5 text-right font-semibold ${
                              d.pos === 1 ? 'text-amber-400' : 'text-slate-100'
                            }`}
                          >
                            {d.pos}
                            {posSuffix(d.pos)}
                          </td>
                          <td className="px-2 py-1.5 text-right text-slate-400">
                            {d.pts !== undefined ? d.pts : '—'}
                          </td>
                          <td className="px-3 py-1.5 text-right">
                            {d.status === 'CHAMPION' ? (
                              <span className="text-amber-400 font-semibold">CHAMPION</span>
                            ) : d.status === 'PROMOTED' ? (
                              <span className="text-emerald-400 font-semibold">↑ PROMOTED</span>
                            ) : d.status === 'RELEGATED' ? (
                              <span className="text-rose-400 font-semibold">↓ RELEGATED</span>
                            ) : (
                              <span className="text-slate-500">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {clubSilverwareAndSummary.divisionHistory.length > 12 && (
                    <div className="border-t border-white/10 px-3 py-2 text-center">
                      <button
                        type="button"
                        onClick={() => setShowAllDivHistory((prev) => !prev)}
                        className="text-xs font-medium text-amber-400 hover:text-amber-300"
                      >
                        {showAllDivHistory
                          ? 'Show recent 12 seasons'
                          : `Show all ${clubSilverwareAndSummary.divisionHistory.length} seasons`}
                      </button>
                    </div>
                  )}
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
                  <div className="mt-2 divide-y divide-white/5 text-xs">
                    {(showAllTransfers ? block.rows : block.rows.slice(0, 12)).map((tr, i) => {
                      const tierStep =
                        tr.otherClub !== 'Free Agency' && tr.fromTier && tr.toTier && tr.fromTier !== tr.toTier
                          ? tr.fromTier > tr.toTier
                            ? '↑ T2→T1'
                            : '↓ T1→T2'
                          : null;
                      return (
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
                              {tr.otherClub === 'Free Agency' ? (
                                <span className="text-slate-300">Free Agency</span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => onInspect({ kind: 'club', name: tr.otherClub })}
                                  className="text-sky-400 hover:underline"
                                >
                                  {tr.otherClub}
                                </button>
                              )}
                              {tierStep && (
                                <span
                                  className={`ml-1.5 font-mono text-[10px] ${
                                    tierStep.startsWith('↑') ? 'text-emerald-400' : 'text-rose-400'
                                  }`}
                                >
                                  {tierStep}
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="text-right font-mono tabular-nums shrink-0">
                            <div
                              className={`font-semibold ${
                                tr.isLoan
                                  ? 'text-sky-400'
                                  : tr.isRelease
                                  ? 'text-slate-400'
                                  : tr.isFree || tr.feePaid === 0
                                  ? 'text-emerald-400'
                                  : 'text-amber-400'
                              }`}
                            >
                              {tr.isLoan
                                ? tr.feePaid && tr.feePaid > 0
                                  ? `Loan ($${tr.feePaid.toFixed(1)}M)`
                                  : 'Loan'
                                : tr.isRelease
                                ? 'Released'
                                : tr.isFree || tr.feePaid === 0
                                ? 'Free (Bosman)'
                                : formatMarketValue(tr.val)}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {tr.ovr} OVR{tr.wageAgreed ? ` · $${tr.wageAgreed}K/wk` : ''}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    {block.rows.length > 12 && (
                      <div className="pt-2 text-center">
                        <button
                          type="button"
                          onClick={() => setShowAllTransfers((prev) => !prev)}
                          className="text-xs font-medium text-amber-400 hover:text-amber-300"
                        >
                          {showAllTransfers ? 'Show latest 12' : `Show all ${block.rows.length}`}
                        </button>
                      </div>
                    )}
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
