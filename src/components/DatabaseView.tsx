import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowDown, ArrowUp, Download, Lock, RotateCcw, Search, Tag, TrendingDown, TrendingUp, Upload, X } from 'lucide-react';
import { downloadCsvFile } from '../utils/exportFiles';
import {
  ALL_32_NATION_NAMES,
  FORMATIONS,
  MANAGER_STYLES,
  NATIONAL_TEAMS_32,
  STYLE_FORMS,
  getLeagueTier,
  normalizeNationality,
} from '../engine/constants';
import {
  calculateSquadWageBill,
  careerWithSeason,
  createInitialClubFinances,
  formatMarketValue,
  playerAvgRating,
} from '../engine/generator';
import { BOARD_CULTURE_LABELS } from '../engine/facilities';
import { computeManagerRating } from '../engine/managerAI';
import {
  getLeagueNationName,
  isNationalTeamName,
  resolveNationalTeamState,
} from '../utils/nationHelpers';
import {
  getConditionStatus,
  getPlayerCondition,
  getPlayerSharpness,
  getSharpnessStatus,
} from '../utils/fitnessHelpers';
import {
  getPlayerValuationSignal,
  type MarketValueSignal,
} from '../utils/valuationHelpers';
import { NationFlag } from './common/NationFlag';
import { StudioIcon } from './common/StudioIcon';
import {
  computeGlobalClubRankings,
  computePositionalRankings,
  knockoutToMatch,
} from '../utils/worldAnalytics';
import { formatWeekTag, getLeagueMwWeekMap, resolveMatchCalendarWeek } from '../utils/matchWeekHelpers';
import { H2HExplorer } from './H2HExplorer';
import type {
  ChampionsKnockoutMatch,
  InspectorTarget,
  MatchesDatabase,
  MatchResult,
  Player,
  RetiredPlayer,
  StateFile,
  YearbookDigest,
} from '../types/gcff';

export type DbMode =
  | 'players'
  | 'clubs'
  | 'managers'
  | 'nations'
  | 'matches'
  | 'world_rankings'
  | 'positional_ranks'
  | 'h2h'
  | 'bookmarks_shortlist';

interface DatabaseViewProps {
  state: StateFile;
  matchesDb: MatchesDatabase | null;
  digest: YearbookDigest;
  initialSearch: string;
  saveId?: string;
  years?: number[];
  initialMode?: DbMode;
  initialH2H?: { mode: 'club' | 'player' | 'nation'; entityA: string; entityB?: string } | null;
  bookmarks?: Array<{ type: 'club' | 'league' | 'nation' | 'player'; id: string; label: string; sub?: string }>;
  shortlist?: string[];
  onToggleBookmark?: (item: { type: 'club' | 'league' | 'nation' | 'player'; id: string; label: string; sub?: string }) => void;
  onToggleShortlist?: (playerIdOrName: string) => void;
  onInspect: (target: InspectorTarget) => void;
  onAttachMatchesFile: (file: File) => void;
}

type StatusFilter = 'all' | 'active' | 'retired';
type PlayerSortKey =
  | 'overall'
  | 'peak_overall'
  | 'potential'
  | 'age'
  | 'market_value'
  | 'condition'
  | 'sharpness'
  | 'season_goals'
  | 'season_assists'
  | 'season_cs'
  | 'season_saves'
  | 'season_motm'
  | 'season_rating'
  | 'career_goals'
  | 'career_cs'
  | 'career_apps'
  | 'bdor'
  | 'intl_caps'
  | 'intl_goals';
type ClubSortKey =
  | 'reputation'
  | 'morale'
  | 'avg_ovr'
  | 'top11_ovr'
  | 'squad_value'
  | 'balance'
  | 'wage_bill'
  | 'net_pl'
  | 'transfer_spend'
  | 'trophies'
  | 'academy'
  | 'scouting'
  | 'capacity'
  | 'league_pos';
type NationSortKey = 'world_rank' | 'ranking_points' | 'wc_titles' | 'total_titles' | 'pool_count' | 'morale';
type ManagerStatusFilter = 'all' | 'active' | 'pool' | 'retired';
type ManagerSortKey = 'rating' | 'age' | 'wage' | 'confidence' | 'win_pct' | 'trophies' | 'tenure' | 'adaptability';
type MatchCompFilter =
  | 'ALL'
  | 'league'
  | 'domestic_cup'
  | 'champions'
  | 'second_champions'
  | 'cup'
  | 'world_cup'
  | 'nations_league'
  | 'allover_league'
  | 'custom';
type MatchOutcomeFilter =
  | 'ALL'
  | 'home_win'
  | 'away_win'
  | 'draw'
  | 'pens'
  | 'high_scoring'
  | 'blowout'
  | 'hattrick'
  | 'red_card'
  | 'clean_sheet';
type MatchSortKey = 'order' | 'total_goals' | 'margin' | 'total_xg' | 'total_shots' | 'home_poss';

interface FlatPlayerRow {
  key: string;
  id: string;
  name: string;
  status: 'active' | 'retired';
  retiredYear?: number;
  club: string;
  league: string;
  leagueTier: 1 | 2;
  position: string;
  role: string;
  nationality: string;
  age: number;
  overall: number;
  peakOverall: number;
  potential: number;
  marketValue: number;
  condition: number;
  sharpness: number;
  seasonApps: number;
  seasonGoals: number;
  seasonAssists: number;
  seasonCleanSheets: number;
  seasonSaves: number;
  seasonMotm: number;
  seasonXg: number;
  seasonRating: number;
  careerApps: number;
  careerGoals: number;
  careerAssists: number;
  careerCleanSheets: number;
  bdorWins: number;
  intlCaps: number;
  intlGoals: number;
  intlRetired: boolean;
  traits: string[];
  backupPosition?: string | null;
  clubTrainedPosition?: string | null;
  contractYears?: number;
  releaseClause?: number | null;
  hasCareerInjury?: boolean;
  isLoaned?: boolean;
  loanParent?: string;
  loanParentLeague?: string;
  valuationSignal?: MarketValueSignal;
  searchText: string;
  rawActive?: Player;
  rawRetired?: RetiredPlayer;
}

interface FlatClubRow {
  name: string;
  league: string;
  leagueTier: 1 | 2;
  reputation: number;
  morale: number;
  style: string;
  inFormation: string;
  outFormation: string;
  formations: string;
  manager: string;
  stadium: string;
  capacity: number;
  academy: number;
  scouting: number;
  boardCulture: string;
  avgOvr: number;
  top11Ovr: number;
  squadValue: number;
  squadCount: number;
  balance: number;
  weeklyWageBill: number;
  netProfitLoss: number;
  transferSpend: number;
  domesticCups: number;
  trophiesTotal: number;
  leaguePos: number;
  hasAbandonedFacility?: boolean;
  searchText: string;
  colors: { primary: string; secondary: string };
}

interface FlatNationRow {
  name: string;
  code: string;
  confederation: string;
  domesticLeague: string | null;
  enlDivision?: 'A' | 'B';
  regionalLeague: string;
  worldRank: number;
  rankingPoints: number;
  morale: number;
  manager: string;
  style: string;
  formation: string;
  wcTitles: number;
  enlTitles: number;
  awlTitles: number;
  totalTitles: number;
  poolCount: number;
  searchText: string;
  colors: { primary: string; secondary: string };
}

interface FlatMatchRow {
  key: string;
  order: number;
  competition:
    | 'league'
    | 'domestic_cup'
    | 'champions'
    | 'second_champions'
    | 'cup'
    | 'world_cup'
    | 'nations_league'
    | 'allover_league'
    | 'custom';
  competitionLabel: string;
  leagueCode: string | null;
  homeLeague: string | null;
  awayLeague: string | null;
  isInternational: boolean;
  stage: string;
  isKnockout: boolean;
  home: string;
  away: string;
  score: string;
  hg: number;
  ag: number;
  totalGoals: number;
  margin: number;
  totalXg: number;
  totalShots: number;
  homePoss: number;
  awayPoss: number;
  hasTelemetry: boolean;
  pens: { H: number; A: number } | null;
  winner: string | null;
  motm: string | null;
  scorers: string[];
  playersInvolved: string[];
  hasHattrick: boolean;
  redCards: number;
  yellowCards: number;
  calWeek: number | null;
  searchText: string;
  match: MatchResult;
}

const POSITIONS = ['ALL', 'GK', 'CB', 'LB', 'RB', 'CDM', 'CM', 'CAM', 'LM', 'RM', 'LW', 'RW', 'ST'];
const ROLES = ['ALL', 'Generational', 'Star', 'Important', 'Starting', 'Squad', 'Fringe'];
const STYLES = ['ALL', ...Object.keys(STYLE_FORMS)];
const FORMATION_KEYS = ['ALL', ...Object.keys(FORMATIONS)];
const PAGE_SIZE = 50;

interface FlatManagerRow {
  key: string;
  id: string;
  name: string;
  status: 'active' | 'pool' | 'retired';
  age: number;
  nationality: string;
  club: string;
  league: string;
  leagueTier: 1 | 2 | null;
  preferredStyle: string;
  dnaStyle: string;
  rating: number;
  reputation: number;
  weeklyWage: number;
  contractYears: number;
  yearsAtClub: number;
  boardConfidence: number;
  adaptability: number;
  winPct: number;
  trophiesTotal: number;
  seasons: number;
  matches: number;
  retiredYear?: number;
  availabilityReason?: string;
  searchText: string;
}

function parseScorePair(sc: string): [number, number] {
  const parts = String(sc || '0-0').split('-');
  const h = Number.parseInt(parts[0] || '0', 10);
  const a = Number.parseInt(parts[1] || '0', 10);
  return [Number.isNaN(h) ? 0 : h, Number.isNaN(a) ? 0 : a];
}

function toFullMatchFallback(k: ChampionsKnockoutMatch): MatchResult {
  const [hg, ag] = parseScorePair(k.score);
  return {
    h: k.home,
    a: k.away,
    sc: k.score,
    hg,
    ag,
    pos: k.pos ?? [0, 0],
    shots: k.shots ?? [0, 0],
    sot: k.sot ?? [0, 0],
    xg: k.xg ?? [0, 0],
    corners: k.corners,
    fouls: k.fouls,
    bigChances: k.bigChances,
    goalTypes: k.goalTypes,
    ev: k.ev ?? [],
    motm: k.motm ?? null,
    ratings: k.ratings ?? {},
    et: k.et,
    pens: k.pens ?? undefined,
    winner: k.winner,
    week: k.week,
    iconicGoals: k.iconicGoals,
  };
}

function isFullMatchObj(m: unknown): m is MatchResult {
  return Boolean(m && typeof m === 'object' && 'ev' in m && 'pos' in m && 'shots' in m);
}

export function DatabaseView({
  state,
  matchesDb,
  digest,
  initialSearch,
  saveId,
  years,
  initialMode,
  initialH2H,
  bookmarks = [],
  shortlist = [],
  onToggleBookmark,
  onToggleShortlist,
  onInspect,
  onAttachMatchesFile,
}: DatabaseViewProps) {
  const [mode, setMode] = useState<DbMode>(initialMode || 'players');
  const [search, setSearch] = useState(initialSearch);
  const deferredSearch = useDeferredValue(search);
  const [leagueFilter, setLeagueFilter] = useState<string>('ALL');
  const [tierFilter, setTierFilter] = useState<'ALL' | '1' | '2'>('ALL');

  // Positional rankings controls
  const [posRankPos, setPosRankPos] = useState<string>('ALL');
  const [posRankMode, setPosRankMode] = useState<'now' | 'oat'>('now');

  // Players filters
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [posFilter, setPosFilter] = useState<string>('ALL');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [nationalityFilter, setNationalityFilter] = useState<string>('ALL');
  const [minOvr, setMinOvr] = useState<string>('');
  const [maxAge, setMaxAge] = useState<string>('');
  const [maxValueM, setMaxValueM] = useState<string>('');
  const [playerLens, setPlayerLens] = useState<
    | 'ALL'
    | 'shortlisted'
    | 'on_loan'
    | 'wonderkids'
    | 'generational'
    | 'club_trained'
    | 'expiring'
    | 'form_surge'
    | 'form_slump'
    | 'contract_locked'
    | 'fatigued'
    | 'critical_injury_risk'
    | 'unsharp'
    | 'career_injury'
  >('ALL');
  const [sortKey, setSortKey] = useState<PlayerSortKey>('overall');
  const [sortAsc, setSortAsc] = useState(false);

  // Clubs filters
  const [styleFilter, setStyleFilter] = useState<string>('ALL');
  const [formationFilter, setFormationFilter] = useState<string>('ALL');
  const [minRep, setMinRep] = useState<string>('ALL');
  const [minClubOvr, setMinClubOvr] = useState<string>('');
  const [minClubMorale, setMinClubMorale] = useState<string>('');
  const [clubHealthFilter, setClubHealthFilter] = useState<
    'ALL' | 'abandoned' | 'deficit' | 'debt' | 'elite_academy'
  >('ALL');
  const [clubSortKey, setClubSortKey] = useState<ClubSortKey>('reputation');
  const [clubSortAsc, setClubSortAsc] = useState(false);

  // Nations filters
  const [confedFilter, setConfedFilter] = useState<string>('ALL');
  const [nationSortKey, setNationSortKey] = useState<NationSortKey>('world_rank');
  const [nationSortAsc, setNationSortAsc] = useState(true);

  // Managers filters
  const [managerStatusFilter, setManagerStatusFilter] = useState<ManagerStatusFilter>('all');
  const [managerStyleFilter, setManagerStyleFilter] = useState<string>('ALL');
  const [minManagerRating, setMinManagerRating] = useState<string>('');
  const [managerSortKey, setManagerSortKey] = useState<ManagerSortKey>('rating');
  const [managerSortAsc, setManagerSortAsc] = useState(false);

  // Matches filters
  const [matchCompFilter, setMatchCompFilter] = useState<MatchCompFilter>('ALL');
  const [matchStageFilter, setMatchStageFilter] = useState<string>('ALL');
  const [matchOutcomeFilter, setMatchOutcomeFilter] = useState<MatchOutcomeFilter>('ALL');
  const [minMatchGoals, setMinMatchGoals] = useState<string>('');
  const [minMatchMargin, setMinMatchMargin] = useState<string>('');
  const [matchSortKey, setMatchSortKey] = useState<MatchSortKey>('order');
  const [matchSortAsc, setMatchSortAsc] = useState(true);

  const [page, setPage] = useState(1);

  useEffect(() => {
    if (initialSearch) {
      setSearch(initialSearch);
      setMode('players');
      setPage(1);
    }
  }, [initialSearch]);

  useEffect(() => {
    if (initialMode) {
      setMode(initialMode);
      setPage(1);
    }
  }, [initialMode, initialH2H]);

  const leagueCodes = useMemo(() => Object.keys(state.players || {}), [state.players]);

  const visibleLeagueCodes = useMemo(
    () =>
      leagueCodes.filter(
        (lg) => tierFilter === 'ALL' || String(getLeagueTier(lg, state.players?.[lg])) === tierFilter
      ),
    [leagueCodes, tierFilter, state.players]
  );

  const clubLeagueLookup = useMemo(() => {
    const map: Record<string, string> = {};
    for (const [lgCode, lgInfo] of Object.entries(state.players || {})) {
      for (const cname of Object.keys(lgInfo.clubs || {})) {
        map[cname] = lgCode;
      }
    }
    return map;
  }, [state.players]);

  // 1. Players Index (lazy — built only for Players or Bookmarks/Shortlist tabs)
  const allPlayers = useMemo<FlatPlayerRow[]>(() => {
    if (mode !== 'players' && mode !== 'bookmarks_shortlist') return [];
    const rows: FlatPlayerRow[] = [];
    for (const [lgCode, lgInfo] of Object.entries(state.players || {})) {
      const lgTier = getLeagueTier(lgCode, lgInfo);
      for (const [cname, club] of Object.entries(lgInfo.clubs || {})) {
        for (const p of club.players || []) {
          const career = careerWithSeason(p);
          const normNat = normalizeNationality(p.nationality, lgCode, p.id || p.name);
          rows.push({
            key: `A_${p.id}_${p.name}`,
            id: p.id,
            name: p.name,
            status: 'active',
            club: cname,
            league: lgCode,
            leagueTier: lgTier,
            position: p.position,
            role: p.squad_role || 'Squad',
            nationality: normNat,
            age: p.age,
            overall: p.overall,
            peakOverall: p.peak_overall ?? p.overall,
            potential: p.potential ?? p.overall,
            marketValue: p.market_value ?? 0,
            condition: getPlayerCondition(p),
            sharpness: getPlayerSharpness(p),
            seasonApps: p.season_stats?.apps || 0,
            seasonGoals: p.season_stats?.goals || 0,
            seasonAssists: p.season_stats?.assists || 0,
            seasonCleanSheets: p.season_stats?.clean_sheets || 0,
            seasonSaves: p.season_stats?.saves || 0,
            seasonMotm: p.season_stats?.motm || 0,
            seasonXg: Math.round((p.season_stats?.xg || 0) * 10) / 10,
            seasonRating: playerAvgRating(p),
            careerApps: career.apps || 0,
            careerGoals: career.goals || 0,
            careerAssists: career.assists || 0,
            careerCleanSheets: career.clean_sheets || 0,
            bdorWins: career.ballon_dor_wins || 0,
            intlCaps: p.internationalStats?.caps || 0,
            intlGoals: p.internationalStats?.goals || 0,
            intlRetired: Boolean(p.internationalRetired),
            traits: p.traits || [],
            backupPosition: p.backup_position ?? null,
            clubTrainedPosition: p.club_trained_position ?? null,
            contractYears: p.contract_years_remaining,
            releaseClause: p.release_clause ?? null,
            hasCareerInjury: Boolean(p.career_ending_injury),
            isLoaned: Boolean(p.loan_info?.active),
            loanParent: p.loan_info?.active ? p.loan_info.parentClub : undefined,
            loanParentLeague: p.loan_info?.active ? p.loan_info.parentLeague : undefined,
            valuationSignal: getPlayerValuationSignal(p),
            searchText: `${p.name} ${cname} ${p.id} ${normNat} ${p.backup_position || ''} ${p.club_trained_position || ''} ${p.loan_info?.active ? `loan ${p.loan_info.parentClub}` : ''} ${(p.traits || []).join(' ')}`.toLowerCase(),
            rawActive: p,
          });
        }
      }
    }
    for (const rp of state.retired_players || []) {
      const normNat = normalizeNationality(rp.nationality, rp.league_at_retirement, rp.id || rp.name);
      rows.push({
        key: `R_${rp.id}_${rp.name}_${rp.retired_year}`,
        id: rp.id,
        name: rp.name,
        status: 'retired',
        retiredYear: rp.retired_year,
        club: rp.club_at_retirement,
        league: rp.league_at_retirement,
        leagueTier: getLeagueTier(rp.league_at_retirement, state.players?.[rp.league_at_retirement]),
        position: rp.position,
        role: 'Retired',
        nationality: normNat,
        age: rp.age_at_retirement,
        overall: rp.overall_at_retirement,
        peakOverall: rp.peak_overall ?? rp.overall_at_retirement,
        potential: rp.peak_overall ?? rp.overall_at_retirement,
        marketValue: 0,
        condition: 0,
        sharpness: 0,
        seasonApps: 0,
        seasonGoals: 0,
        seasonAssists: 0,
        seasonCleanSheets: 0,
        seasonSaves: 0,
        seasonMotm: 0,
        seasonXg: 0,
        seasonRating: 0,
        careerApps: rp.career_stats?.apps || 0,
        careerGoals: rp.career_stats?.goals || 0,
        careerAssists: rp.career_stats?.assists || 0,
        careerCleanSheets: rp.career_stats?.clean_sheets || 0,
        bdorWins: rp.career_stats?.ballon_dor_wins || 0,
        intlCaps: rp.internationalStats?.caps || 0,
        intlGoals: rp.internationalStats?.goals || 0,
        intlRetired: true,
        traits: [],
        searchText: `${rp.name} ${rp.club_at_retirement} ${rp.id} ${normNat}`.toLowerCase(),
        rawRetired: rp,
      });
    }
    return rows;
  }, [mode, state]);

  const filteredPlayers = useMemo(() => {
    if (mode !== 'players') return [];
    const q = deferredSearch.trim().toLowerCase();
    const minO = minOvr.trim() ? Number(minOvr) : null;
    const maxA = maxAge.trim() ? Number(maxAge) : null;
    const maxV = maxValueM.trim() ? Number(maxValueM) : null;
    const shortlistSet = playerLens === 'shortlisted' ? new Set(shortlist) : null;

    const list = allPlayers.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (tierFilter !== 'ALL' && String(p.leagueTier) !== tierFilter) return false;
      if (leagueFilter !== 'ALL' && p.league !== leagueFilter) return false;
      if (posFilter !== 'ALL' && p.position !== posFilter) return false;
      if (roleFilter !== 'ALL' && p.role !== roleFilter) return false;
      if (nationalityFilter !== 'ALL' && p.nationality !== nationalityFilter) return false;
      if (minO !== null && !Number.isNaN(minO) && p.overall < minO) return false;
      if (maxA !== null && !Number.isNaN(maxA) && p.age > maxA) return false;
      if (
        maxV !== null &&
        !Number.isNaN(maxV) &&
        (p.status !== 'active' || p.marketValue > maxV)
      ) {
        return false;
      }
      if (shortlistSet && (p.status !== 'active' || !shortlistSet.has(p.id || p.name))) {
        return false;
      }
      if (playerLens === 'on_loan' && (p.status !== 'active' || !p.isLoaned)) {
        return false;
      }
      if (playerLens === 'wonderkids' && (p.status !== 'active' || p.age > 21 || p.potential < 86)) {
        return false;
      }
      if (playerLens === 'generational' && (p.status !== 'active' || p.potential < 94)) {
        return false;
      }
      if (playerLens === 'club_trained' && !p.clubTrainedPosition) {
        return false;
      }
      if (
        playerLens === 'expiring' &&
        (p.status !== 'active' || p.contractYears === undefined || p.contractYears > 1)
      ) {
        return false;
      }
      if (playerLens === 'form_surge' && (p.status !== 'active' || !p.valuationSignal?.isFormSurge)) {
        return false;
      }
      if (playerLens === 'form_slump' && (p.status !== 'active' || !p.valuationSignal?.isFormSlump)) {
        return false;
      }
      if (
        playerLens === 'contract_locked' &&
        (p.status !== 'active' || !p.valuationSignal?.isContractLocked)
      ) {
        return false;
      }
      if (playerLens === 'fatigued' && (p.status !== 'active' || p.condition >= 70)) {
        return false;
      }
      if (playerLens === 'critical_injury_risk' && (p.status !== 'active' || p.condition >= 50)) {
        return false;
      }
      if (playerLens === 'unsharp' && (p.status !== 'active' || p.sharpness >= 60)) {
        return false;
      }
      if (playerLens === 'career_injury' && !p.hasCareerInjury) {
        return false;
      }
      if (q && !p.searchText.includes(q)) return false;
      return true;
    });

    const getVal = (p: FlatPlayerRow): number => {
      switch (sortKey) {
        case 'overall':
          return p.overall;
        case 'peak_overall':
          return p.peakOverall;
        case 'potential':
          return p.potential;
        case 'age':
          return p.age;
        case 'market_value':
          return p.marketValue;
        case 'condition':
          return p.status === 'retired' ? -1 : p.condition;
        case 'sharpness':
          return p.status === 'retired' ? -1 : p.sharpness;
        case 'season_goals':
          return p.seasonGoals;
        case 'season_assists':
          return p.seasonAssists;
        case 'season_cs':
          return p.seasonCleanSheets;
        case 'season_saves':
          return p.seasonSaves;
        case 'season_motm':
          return p.seasonMotm;
        case 'season_rating':
          return p.seasonRating;
        case 'career_goals':
          return p.careerGoals;
        case 'career_cs':
          return p.careerCleanSheets;
        case 'career_apps':
          return p.careerApps;
        case 'bdor':
          return p.bdorWins;
        case 'intl_caps':
          return p.intlCaps;
        case 'intl_goals':
          return p.intlGoals;
      }
    };

    list.sort((a, b) => {
      const diff = getVal(a) - getVal(b);
      return sortAsc ? diff : -diff;
    });
    return list;
  }, [
    mode,
    allPlayers,
    deferredSearch,
    statusFilter,
    tierFilter,
    leagueFilter,
    posFilter,
    roleFilter,
    nationalityFilter,
    minOvr,
    maxAge,
    maxValueM,
    playerLens,
    shortlist,
    sortKey,
    sortAsc,
  ]);

  // 2. Clubs Index (lazy — built only when Clubs tab is active)
  const allClubs = useMemo<FlatClubRow[]>(() => {
    if (mode !== 'clubs') return [];
    const posLookup: Record<string, number> = {};
    for (const [lgCode, data] of Object.entries(digest.standings)) {
      for (const row of data.table) {
        posLookup[`${lgCode}::${row.club}`] = row.pos;
      }
    }
    const list: FlatClubRow[] = [];
    for (const [lgCode, lgInfo] of Object.entries(state.players || {})) {
      const lgTier = getLeagueTier(lgCode, lgInfo);
      for (const [cname, club] of Object.entries(lgInfo.clubs || {})) {
        const players = club.players || [];
        const avgOvr = players.length
          ? Math.round((players.reduce((s, p) => s + p.overall, 0) / players.length) * 10) / 10
          : 0;
        const sortedOvrs = [...players].sort((a, b) => b.overall - a.overall).slice(0, 11);
        const top11Ovr = sortedOvrs.length
          ? Math.round((sortedOvrs.reduce((s, p) => s + p.overall, 0) / sortedOvrs.length) * 10) / 10
          : 0;
        const squadValue = players.reduce((s, p) => s + (p.market_value || 0), 0);
        const fin =
          club.finances ??
          createInitialClubFinances(
            club.reputation,
            club.stadium?.capacity || 35000,
            club.academy_rating ?? 0.5,
            players,
            lgCode,
            lgTier
          );
        const weeklyWageBill = fin.weekly_wage_bill ?? calculateSquadWageBill(players);
        const transferSpend = fin.season_expenses?.transfer_fees ?? 0;
        const t = club.trophies;
        const customCupCount = Object.values(t?.custom_cups_titles || {}).reduce((a, b) => a + b, 0);
        const domesticCups = t?.domestic_cup_titles || 0;
        const trophiesTotal =
          (t?.league_titles || 0) +
          (t?.tier2_titles || 0) +
          domesticCups +
          (t?.champions_cup_titles || 0) +
          (t?.second_champions_cup_titles || 0) +
          (t?.cwc_titles || 0) +
          customCupCount;
        list.push({
          name: cname,
          league: lgCode,
          leagueTier: lgTier,
          reputation: club.reputation,
          morale: club.morale ?? 75.0,
          style: club.playing_style,
          inFormation: club.in_possession_formation,
          outFormation: club.out_of_possession_formation,
          formations: `${club.in_possession_formation} / ${club.out_of_possession_formation}`,
          manager: club.manager?.name || 'Unknown',
          stadium: club.stadium?.name || '—',
          capacity: club.stadium?.capacity || 0,
          academy: club.facilities?.academy ?? Math.round((club.academy_rating ?? 0.5) * 100),
          scouting: club.facilities?.scouting ?? Math.round((club.academy_rating ?? 0.5) * 100),
          boardCulture: club.board ? BOARD_CULTURE_LABELS[club.board.culture] : 'Balanced Ambition',
          avgOvr,
          top11Ovr,
          squadValue,
          squadCount: players.length,
          balance: fin.balance ?? 0,
          weeklyWageBill,
          netProfitLoss: fin.net_profit_loss ?? 0,
          transferSpend,
          domesticCups,
          trophiesTotal,
          leaguePos: posLookup[`${lgCode}::${cname}`] ?? 99,
          hasAbandonedFacility: Boolean(
            club.abandoned_facilities &&
              Object.values(club.abandoned_facilities).some(Boolean)
          ),
          searchText: `${cname} ${lgCode} ${club.manager?.name || 'Unknown'} ${club.playing_style} ${club.in_possession_formation} / ${club.out_of_possession_formation} ${club.stadium?.name || ''}`.toLowerCase(),
          colors: club.colors,
        });
      }
    }
    return list;
  }, [mode, state, digest]);

  const filteredClubs = useMemo(() => {
    if (mode !== 'clubs') return [];
    const q = deferredSearch.trim().toLowerCase();
    const minR = minRep !== 'ALL' ? Number(minRep) : null;
    const minO = minClubOvr.trim() ? Number(minClubOvr) : null;
    const minM = minClubMorale.trim() ? Number(minClubMorale) : null;

    const list = allClubs.filter((c) => {
      if (tierFilter !== 'ALL' && String(c.leagueTier) !== tierFilter) return false;
      if (leagueFilter !== 'ALL' && c.league !== leagueFilter) return false;
      if (styleFilter !== 'ALL' && c.style !== styleFilter) return false;
      if (
        formationFilter !== 'ALL' &&
        c.inFormation !== formationFilter &&
        c.outFormation !== formationFilter
      ) {
        return false;
      }
      if (minR !== null && !Number.isNaN(minR) && c.reputation < minR) return false;
      if (minO !== null && !Number.isNaN(minO) && c.avgOvr < minO) return false;
      if (minM !== null && !Number.isNaN(minM) && c.morale < minM) return false;
      if (clubHealthFilter === 'abandoned' && !c.hasAbandonedFacility) return false;
      if (clubHealthFilter === 'deficit' && c.netProfitLoss >= 0) return false;
      if (clubHealthFilter === 'debt' && c.balance >= 0) return false;
      if (clubHealthFilter === 'elite_academy' && c.academy < 85) return false;
      if (q && !c.searchText.includes(q)) return false;
      return true;
    });

    const getVal = (c: FlatClubRow) => {
      switch (clubSortKey) {
        case 'reputation':
          return c.reputation;
        case 'morale':
          return c.morale;
        case 'avg_ovr':
          return c.avgOvr;
        case 'top11_ovr':
          return c.top11Ovr;
        case 'squad_value':
          return c.squadValue;
        case 'balance':
          return c.balance;
        case 'wage_bill':
          return c.weeklyWageBill;
        case 'net_pl':
          return c.netProfitLoss;
        case 'transfer_spend':
          return c.transferSpend;
        case 'trophies':
          return c.trophiesTotal;
        case 'academy':
          return c.academy;
        case 'scouting':
          return c.scouting;
        case 'capacity':
          return c.capacity;
        case 'league_pos':
          return c.leaguePos;
      }
    };

    list.sort((a, b) => {
      const diff = getVal(a) - getVal(b);
      return clubSortAsc ? diff : -diff;
    });
    return list;
  }, [
    mode,
    allClubs,
    deferredSearch,
    tierFilter,
    leagueFilter,
    styleFilter,
    formationFilter,
    minRep,
    minClubOvr,
    minClubMorale,
    clubHealthFilter,
    clubSortKey,
    clubSortAsc,
  ]);

  // 2A-bis. Managers Index (lazy — Active + Free-Agent Pool + Retired)
  const allManagers = useMemo<FlatManagerRow[]>(() => {
    if (mode !== 'managers') return [];
    const rows: FlatManagerRow[] = [];
    for (const [lgCode, lgInfo] of Object.entries(state.players || {})) {
      const tier = getLeagueTier(lgCode, lgInfo) as 1 | 2;
      for (const [cname, c] of Object.entries(lgInfo.clubs || {})) {
        const m = c.manager;
        if (!m) continue;
        const cs = m.career_stats;
        const matches = cs?.matches ?? 0;
        const winPct = matches > 0 ? ((cs?.wins ?? 0) / matches) * 100 : 0;
        const trophiesTotal =
          (cs?.league_titles || 0) +
          (cs?.tier2_titles || 0) +
          (cs?.champions_cups || 0) +
          (cs?.second_champions_cups || 0) +
          (cs?.cwc_titles || 0);
        const rating = computeManagerRating(m, c.reputation ?? 3.3);
        const nat = m.nationality || 'England';
        const dnaStyle = m.tactical_dna?.primary_style || c.playing_style || 'Balanced';
        rows.push({
          key: `active_${m.id || m.name}_${cname}`,
          id: m.id || '',
          name: m.name,
          status: 'active',
          age: m.age,
          nationality: nat,
          club: cname,
          league: lgCode,
          leagueTier: tier,
          preferredStyle: m.preferred_style,
          dnaStyle,
          rating,
          reputation: m.reputation ?? c.reputation ?? 3.2,
          weeklyWage: m.weekly_wage ?? 25,
          contractYears: m.contract_years_remaining ?? 2,
          yearsAtClub: m.years_at_club ?? 0,
          boardConfidence: m.board_confidence ?? 68,
          adaptability: m.adaptability ?? 10,
          winPct,
          trophiesTotal,
          seasons: cs?.seasons ?? 0,
          matches,
          searchText: `${m.name} ${nat} ${cname} ${lgCode} ${m.preferred_style} ${dnaStyle}`.toLowerCase(),
        });
      }
    }
    for (const pm of state.manager_pool || []) {
      const cs = pm.career_stats;
      const matches = cs?.matches ?? 0;
      const winPct = matches > 0 ? ((cs?.wins ?? 0) / matches) * 100 : 0;
      const trophiesTotal =
        (cs?.league_titles || 0) +
        (cs?.tier2_titles || 0) +
        (cs?.champions_cups || 0) +
        (cs?.second_champions_cups || 0) +
        (cs?.cwc_titles || 0);
      const lgCode = pm.last_league || '';
      const lgInfo = lgCode ? state.players?.[lgCode] : undefined;
      const tier = lgCode && lgInfo ? (getLeagueTier(lgCode, lgInfo) as 1 | 2) : null;
      const dnaStyle = pm.tactical_dna?.primary_style || pm.preferred_style;
      rows.push({
        key: `pool_${pm.id || pm.name}`,
        id: pm.id,
        name: pm.name,
        status: 'pool',
        age: pm.age,
        nationality: pm.nationality,
        club: pm.last_club ? `Free Agent (ex-${pm.last_club})` : 'Free Agent Pool',
        league: lgCode || 'POOL',
        leagueTier: tier,
        preferredStyle: pm.preferred_style,
        dnaStyle,
        rating: pm.rating,
        reputation: pm.reputation,
        weeklyWage: pm.weekly_wage,
        contractYears: pm.contract_years_remaining ?? 0,
        yearsAtClub: 0,
        boardConfidence: 0,
        adaptability: pm.adaptability ?? 10,
        winPct,
        trophiesTotal,
        seasons: cs?.seasons ?? 0,
        matches,
        availabilityReason: pm.availability_reason,
        searchText: `${pm.name} ${pm.nationality} ${pm.last_club || ''} ${lgCode} ${pm.preferred_style} ${dnaStyle} free agent pool`.toLowerCase(),
      });
    }
    for (const rm of state.retired_managers || []) {
      const cs = rm.career_stats;
      const matches = cs?.matches ?? 0;
      const winPct = matches > 0 ? ((cs?.wins ?? 0) / matches) * 100 : 0;
      const trophiesTotal =
        (cs?.league_titles || 0) +
        (cs?.tier2_titles || 0) +
        (cs?.champions_cups || 0) +
        (cs?.second_champions_cups || 0) +
        (cs?.cwc_titles || 0);
      const lgCode = rm.last_league || '';
      const lgInfo = lgCode ? state.players?.[lgCode] : undefined;
      const tier = lgCode && lgInfo ? (getLeagueTier(lgCode, lgInfo) as 1 | 2) : null;
      const dnaStyle = rm.tactical_dna?.primary_style || rm.preferred_style;
      rows.push({
        key: `ret_${rm.id || rm.name}_${rm.retired_year}`,
        id: rm.id,
        name: rm.name,
        status: 'retired',
        age: rm.age_at_retirement,
        nationality: rm.nationality,
        club: rm.last_club ? `Retired (ex-${rm.last_club})` : 'Retired',
        league: lgCode || 'RET',
        leagueTier: tier,
        preferredStyle: rm.preferred_style,
        dnaStyle,
        rating: rm.rating,
        reputation: rm.reputation,
        weeklyWage: 0,
        contractYears: 0,
        yearsAtClub: 0,
        boardConfidence: 0,
        adaptability: rm.adaptability ?? 10,
        winPct,
        trophiesTotal,
        seasons: cs?.seasons ?? 0,
        matches,
        retiredYear: rm.retired_year,
        searchText: `${rm.name} ${rm.nationality} ${rm.last_club || ''} ${lgCode} ${rm.preferred_style} retired`.toLowerCase(),
      });
    }
    return rows;
  }, [mode, state.players, state.manager_pool, state.retired_managers]);

  const filteredManagers = useMemo(() => {
    if (mode !== 'managers') return [];
    const q = deferredSearch.trim().toLowerCase();
    const minRtg = minManagerRating.trim() ? Number(minManagerRating) : null;
    const list = allManagers.filter((m) => {
      if (managerStatusFilter !== 'all' && m.status !== managerStatusFilter) return false;
      if (tierFilter !== 'ALL' && m.leagueTier !== null && String(m.leagueTier) !== tierFilter) return false;
      if (leagueFilter !== 'ALL' && m.league !== leagueFilter) return false;
      if (managerStyleFilter !== 'ALL' && m.preferredStyle !== managerStyleFilter) return false;
      if (minRtg !== null && !Number.isNaN(minRtg) && m.rating < minRtg) return false;
      if (q && !m.searchText.includes(q)) return false;
      return true;
    });
    const getVal = (m: FlatManagerRow) => {
      switch (managerSortKey) {
        case 'rating':
          return m.rating;
        case 'age':
          return m.age;
        case 'wage':
          return m.weeklyWage;
        case 'confidence':
          return m.boardConfidence;
        case 'win_pct':
          return m.winPct;
        case 'trophies':
          return m.trophiesTotal;
        case 'tenure':
          return m.yearsAtClub;
        case 'adaptability':
          return m.adaptability;
      }
    };
    list.sort((a, b) => {
      const diff = getVal(a) - getVal(b);
      return managerSortAsc ? diff : -diff;
    });
    return list;
  }, [
    mode,
    allManagers,
    deferredSearch,
    managerStatusFilter,
    tierFilter,
    leagueFilter,
    managerStyleFilter,
    minManagerRating,
    managerSortKey,
    managerSortAsc,
  ]);

  // 2B. National Teams Index (lazy — built only when Nations tab is active)
  const allNations = useMemo<FlatNationRow[]>(() => {
    if (mode !== 'nations') return [];
    const poolCountByNation: Record<string, number> = {};
    for (const [lgCode, lgInfo] of Object.entries(state.players || {})) {
      for (const club of Object.values(lgInfo.clubs || {})) {
        for (const p of club.players || []) {
          if (!p.internationalRetired) {
            const nat = normalizeNationality(p.nationality, lgCode, p.id || p.name);
            poolCountByNation[nat] = (poolCountByNation[nat] || 0) + 1;
          }
        }
      }
    }

    return NATIONAL_TEAMS_32.map((spec) => {
      const n = resolveNationalTeamState(spec.name, state)!;
      const wcTitles = n.trophies?.world_cup_titles || 0;
      const enlTitles = n.trophies?.nations_league_titles || 0;
      const awlTitles = n.trophies?.allover_league_titles || 0;
      const isEurope = n.confederation === 'Europe';
      const domLg = n.domesticLeague || spec.domesticLeague || null;
      const mgrName = n.manager?.name || `${n.name} Head Coach`;
      return {
        name: n.name,
        code: n.code,
        confederation: n.confederation,
        domesticLeague: domLg,
        enlDivision: isEurope ? n.nations_league_division : undefined,
        regionalLeague: isEurope
          ? `ENL ${n.nations_league_division || 'B'}`
          : 'Allover League',
        worldRank: n.world_rank || 16,
        rankingPoints: n.ranking_points || spec.initialPoints,
        morale: n.morale ?? 76,
        manager: mgrName,
        style: n.playing_style || spec.defaultStyle,
        formation: `${n.in_possession_formation || '4-3-3'} / ${n.out_of_possession_formation || '4-4-2'}`,
        wcTitles,
        enlTitles,
        awlTitles,
        totalTitles: wcTitles + enlTitles + awlTitles,
        poolCount: poolCountByNation[n.name] || 0,
        searchText: `${n.name} ${n.code} ${n.confederation} ${mgrName} ${domLg || ''}`.toLowerCase(),
        colors: n.colors || spec.colors,
      };
    });
  }, [mode, state]);

  const filteredNations = useMemo(() => {
    if (mode !== 'nations') return [];
    const q = deferredSearch.trim().toLowerCase();
    const list = allNations.filter((n) => {
      if (confedFilter !== 'ALL' && n.confederation !== confedFilter) return false;
      if (q && !n.searchText.includes(q)) return false;
      return true;
    });

    const getVal = (n: FlatNationRow): number => {
      switch (nationSortKey) {
        case 'world_rank':
          return n.worldRank;
        case 'ranking_points':
          return n.rankingPoints;
        case 'wc_titles':
          return n.wcTitles;
        case 'total_titles':
          return n.totalTitles;
        case 'pool_count':
          return n.poolCount;
        case 'morale':
          return n.morale;
      }
    };

    list.sort((a, b) => {
      const diff = getVal(a) - getVal(b);
      if (diff !== 0) return nationSortAsc ? diff : -diff;
      return a.worldRank - b.worldRank;
    });
    return list;
  }, [mode, allNations, deferredSearch, confedFilter, nationSortKey, nationSortAsc]);

  // Lightweight O(leagues + cups) total match counter so header/badges don't build 4,500 rows unless Matches tab is active
  const totalMatchesCount = useMemo(() => {
    if (!matchesDb) return 0;
    let total = 0;
    for (const lgData of Object.values(matchesDb.leagues || {})) {
      for (const wk of lgData.weeks || []) total += wk.length;
    }
    if (matchesDb.champions_cup) {
      const cc = matchesDb.champions_cup;
      for (const gms of Object.values(cc.group_results || {})) total += gms.length;
      total += (cc.semis || []).length + (cc.final ? 1 : 0);
    }
    if (matchesDb.second_champions_cup) {
      const scc = matchesDb.second_champions_cup;
      for (const gms of Object.values(scc.group_results || {})) total += gms.length;
      total += (scc.semis || []).length + (scc.final ? 1 : 0);
    }
    if (matchesDb.cup) {
      const cwc = matchesDb.cup;
      for (const wks of Object.values(cwc.group_results || {})) {
        for (const wk of wks) total += wk.length;
      }
      for (const kms of Object.values(cwc.knockout || {})) total += (kms || []).length;
    }
    if (matchesDb.world_cup) {
      const wc = matchesDb.world_cup;
      for (const wks of Object.values(wc.group_results || {})) {
        for (const wk of wks) total += wk.length;
      }
      for (const kms of Object.values(wc.knockout || {})) total += (kms || []).length;
    }
    if (matchesDb.nations_league) {
      const nl = matchesDb.nations_league;
      for (const g of Object.values(nl.leagueA || {})) total += (g.matches || []).length;
      for (const g of Object.values(nl.leagueB || {})) total += (g.matches || []).length;
      if (nl.finalFour) {
        total += nl.finalFour.semis.length + (nl.finalFour.third_place ? 1 : 0) + 1;
      }
    }
    if (matchesDb.allover_league) {
      const al = matchesDb.allover_league;
      for (const g of Object.values(al.groups || {})) total += (g.matches || []).length;
      if (al.knockout) {
        for (const kms of Object.values(al.knockout)) total += (kms || []).length;
      }
    }
    for (const cupData of Object.values(matchesDb.custom_cups || {})) {
      for (const gms of Object.values(cupData.group_results || {})) total += (gms || []).length;
      for (const kms of Object.values(cupData.rounds || {})) total += (kms || []).length;
    }
    for (const dcData of Object.values(matchesDb.domestic_cups || {})) {
      for (const kms of Object.values(dcData.rounds || {})) total += (kms || []).length;
    }
    return total;
  }, [matchesDb]);

  // 3. Matches Index (lazy — only built when Matches mode is active)
  const allMatches = useMemo<FlatMatchRow[]>(() => {
    if (mode !== 'matches' || !matchesDb) return [];
    const rows: FlatMatchRow[] = [];
    const leagueMwWeekMap = getLeagueMwWeekMap(state.live_season);
    let seq = 0;

    const pushRow = (
      match: MatchResult,
      competition: FlatMatchRow['competition'],
      competitionLabel: string,
      leagueCode: string | null,
      stage: string,
      isKnockout: boolean,
      isInternational = false,
      weekOpts?: { mwIndex?: number; groupMatchIndex?: number }
    ) => {
      seq += 1;
      const scorerCounts: Record<string, number> = {};
      const scorerSet = new Set<string>();
      const involvedSet = new Set<string>();
      let redCards = 0;
      let yellowCards = 0;

      for (const ev of match.ev || []) {
        const type = ev[1];
        if (type === 'G') {
          const scorer = ev[3];
          const assist = ev[4];
          scorerCounts[scorer] = (scorerCounts[scorer] || 0) + 1;
          scorerSet.add(scorer);
          involvedSet.add(scorer);
          if (assist) {
            scorerSet.add(assist);
            involvedSet.add(assist);
          }
        } else if (type === 'Y') {
          yellowCards++;
          involvedSet.add(ev[3]);
        } else if (type === 'R') {
          redCards++;
          involvedSet.add(ev[3]);
        } else if (type === 'S') {
          involvedSet.add(ev[3]);
          involvedSet.add(ev[4]);
        } else if (type === 'I') {
          involvedSet.add(ev[3]);
        }
      }
      if (match.motm) involvedSet.add(match.motm);
      for (const pname of Object.keys(match.ratings || {})) involvedSet.add(pname);

      const hasHattrick = Object.values(scorerCounts).some((c) => c >= 3);
      const hasTelemetry = match.pos[0] + match.pos[1] > 0 || match.shots[0] + match.shots[1] > 0;
      const playersArr = Array.from(involvedSet);
      const calWeek = resolveMatchCalendarWeek(match, {
        competition: competitionLabel,
        stage,
        mwIndex: weekOpts?.mwIndex,
        groupMatchIndex: weekOpts?.groupMatchIndex,
        leagueMwWeekMap,
      });

      rows.push({
        key: `${competition}_${leagueCode || 'INT'}_${stage}_${seq}`,
        order: seq,
        competition,
        competitionLabel,
        leagueCode,
        homeLeague: isInternational ? null : leagueCode || clubLeagueLookup[match.h] || null,
        awayLeague: isInternational ? null : leagueCode || clubLeagueLookup[match.a] || null,
        isInternational,
        stage,
        isKnockout,
        home: match.h,
        away: match.a,
        score: match.sc,
        hg: match.hg,
        ag: match.ag,
        totalGoals: match.hg + match.ag,
        margin: Math.abs(match.hg - match.ag),
        totalXg: Math.round(((match.xg?.[0] || 0) + (match.xg?.[1] || 0)) * 100) / 100,
        totalShots: (match.shots?.[0] || 0) + (match.shots?.[1] || 0),
        homePoss: match.pos?.[0] || 0,
        awayPoss: match.pos?.[1] || 0,
        hasTelemetry,
        pens: match.pens ?? null,
        winner: match.winner ?? null,
        motm: match.motm ?? null,
        scorers: Array.from(scorerSet),
        playersInvolved: playersArr,
        hasHattrick,
        redCards,
        yellowCards,
        calWeek,
        searchText: `${match.h} ${match.a} ${match.sc} ${stage} ${competitionLabel} ${calWeek ? `wk ${calWeek} week ${calWeek}` : ''} ${match.motm || ''} ${playersArr.join(' ')}`.toLowerCase(),
        match,
      });
    };

    for (const [lgCode, lgData] of Object.entries(matchesDb.leagues || {})) {
      (lgData.weeks || []).forEach((week, idx) => {
        const mw = `MW ${idx + 1}`;
        for (const m of week) {
          pushRow(m, 'league', lgCode, lgCode, mw, false, false, { mwIndex: idx });
        }
      });
    }

    if (matchesDb.champions_cup) {
      const cc = matchesDb.champions_cup;
      for (const letter of Object.keys(cc.group_results || {}).sort()) {
        (cc.group_results[letter] || []).forEach((raw, gIdx) => {
          const full: MatchResult = isFullMatchObj(raw)
            ? raw
            : (() => {
                const [hg, ag] = parseScorePair(raw.sc);
                return {
                  h: raw.h,
                  a: raw.a,
                  sc: raw.sc,
                  hg,
                  ag,
                  pos: [0, 0],
                  shots: [0, 0],
                  sot: [0, 0],
                  xg: [0, 0],
                  ev: [],
                  motm: null,
                  ratings: {},
                };
              })();
          pushRow(full, 'champions', 'Champions Cup', null, `Group ${letter}`, false, false, { groupMatchIndex: gIdx });
        });
      }
      (cc.semis || []).forEach((s, idx) => {
        pushRow(toFullMatchFallback(s), 'champions', 'Champions Cup', null, `SF ${idx + 1}`, true, false);
      });
      if (cc.final) {
        pushRow(toFullMatchFallback(cc.final), 'champions', 'Champions Cup', null, 'Final', true, false);
      }
    }

    if (matchesDb.second_champions_cup) {
      const scc = matchesDb.second_champions_cup;
      for (const letter of Object.keys(scc.group_results || {}).sort()) {
        (scc.group_results[letter] || []).forEach((raw, gIdx) => {
          const full: MatchResult = isFullMatchObj(raw)
            ? raw
            : (() => {
                const [hg, ag] = parseScorePair(raw.sc);
                return {
                  h: raw.h,
                  a: raw.a,
                  sc: raw.sc,
                  hg,
                  ag,
                  pos: [0, 0],
                  shots: [0, 0],
                  sot: [0, 0],
                  xg: [0, 0],
                  ev: [],
                  motm: null,
                  ratings: {},
                };
              })();
          pushRow(full, 'second_champions', '2nd Champions Cup', null, `Group ${letter}`, false, false, { groupMatchIndex: gIdx });
        });
      }
      (scc.semis || []).forEach((s, idx) => {
        pushRow(toFullMatchFallback(s), 'second_champions', '2nd Champions Cup', null, `SF ${idx + 1}`, true, false);
      });
      if (scc.final) {
        pushRow(toFullMatchFallback(scc.final), 'second_champions', '2nd Champions Cup', null, 'Final', true, false);
      }
    }

    if (matchesDb.cup) {
      const cwc = matchesDb.cup;
      for (const letter of Object.keys(cwc.group_results || {}).sort()) {
        (cwc.group_results[letter] || []).forEach((week, mdIdx) => {
          for (const m of week) {
            pushRow(m, 'cup', 'Club World Cup', null, `Group ${letter} · MD ${mdIdx + 1}`, false, false, { groupMatchIndex: mdIdx });
          }
        });
      }
      for (const roundName of ['R64', 'R32', 'R16', 'QF', 'SF', 'FINAL']) {
        for (const km of cwc.knockout?.[roundName] || []) {
          pushRow(toFullMatchFallback(km), 'cup', 'Club World Cup', null, roundName, true, false);
        }
      }
    }

    if (matchesDb.world_cup) {
      const wc = matchesDb.world_cup;
      for (const letter of Object.keys(wc.group_results || {}).sort()) {
        (wc.group_results[letter] || []).forEach((week, mdIdx) => {
          for (const m of week) {
            pushRow(m, 'world_cup', 'World Cup', null, `Group ${letter} · MD ${mdIdx + 1}`, false, true);
          }
        });
      }
      for (const roundName of ['R16', 'QF', 'SF', 'THIRD_PLACE', 'FINAL'] as const) {
        for (const km of wc.knockout?.[roundName] || []) {
          pushRow(
            toFullMatchFallback(km),
            'world_cup',
            'World Cup',
            null,
            roundName === 'THIRD_PLACE' ? '3rd Place' : roundName,
            true,
            true
          );
        }
      }
    }

    if (matchesDb.nations_league) {
      const nl = matchesDb.nations_league;
      for (const grp of Object.keys(nl.leagueA || {}).sort()) {
        for (const m of nl.leagueA[grp]?.matches || []) {
          pushRow(m, 'nations_league', 'European Nations League', null, `League A · Grp ${grp}`, false, true);
        }
      }
      for (const grp of Object.keys(nl.leagueB || {}).sort()) {
        for (const m of nl.leagueB[grp]?.matches || []) {
          pushRow(m, 'nations_league', 'European Nations League', null, `League B · Grp ${grp}`, false, true);
        }
      }
      if (nl.finalFour) {
        nl.finalFour.semis.forEach((km, idx) => {
          pushRow(toFullMatchFallback(km), 'nations_league', 'European Nations League', null, `SF ${idx + 1}`, true, true);
        });
        if (nl.finalFour.third_place) {
          pushRow(
            toFullMatchFallback(nl.finalFour.third_place),
            'nations_league',
            'European Nations League',
            null,
            '3rd Place',
            true,
            true
          );
        }
        pushRow(
          toFullMatchFallback(nl.finalFour.final),
          'nations_league',
          'European Nations League',
          null,
          'Final',
          true,
          true
        );
      }
    }

    if (matchesDb.allover_league) {
      const al = matchesDb.allover_league;
      for (const grp of Object.keys(al.groups || {}).sort()) {
        for (const m of al.groups[grp]?.matches || []) {
          pushRow(m, 'allover_league', 'Allover World League', null, `Group ${grp}`, false, true);
        }
      }
      if (al.knockout) {
        for (const roundName of ['QF', 'SF', 'FINAL'] as const) {
          for (const km of al.knockout[roundName] || []) {
            pushRow(
              toFullMatchFallback(km),
              'allover_league',
              'Allover World League',
              null,
              roundName,
              true,
              true
            );
          }
        }
      }
    }

    for (const cupData of Object.values(matchesDb.custom_cups || {})) {
      const label = cupData.shortName || cupData.name;
      for (const grp of Object.keys(cupData.group_results || {}).sort()) {
        for (const m of cupData.group_results?.[grp] || []) {
          pushRow(m, 'custom', label, null, `Group ${grp}`, false, false);
        }
      }
      for (const [roundName, kms] of Object.entries(cupData.rounds || {})) {
        for (const km of kms || []) {
          pushRow(knockoutToMatch(km), 'custom', label, null, roundName, true, false);
        }
      }
    }

    for (const dcData of Object.values(matchesDb.domestic_cups || {})) {
      const label = dcData.shortName || dcData.name;
      for (const [roundName, kms] of Object.entries(dcData.rounds || {})) {
        for (const km of kms || []) {
          pushRow(knockoutToMatch(km), 'domestic_cup', label, dcData.tier1Code, roundName, true, false);
        }
      }
    }

    return rows;
  }, [mode, matchesDb, clubLeagueLookup, state.live_season]);

  const availableMatchStages = useMemo(() => {
    if (mode !== 'matches') return [];
    const stages = new Set<string>();
    for (const m of allMatches) {
      if (matchCompFilter !== 'ALL' && m.competition !== matchCompFilter) continue;
      stages.add(m.stage);
    }
    return Array.from(stages);
  }, [mode, allMatches, matchCompFilter]);

  const filteredMatches = useMemo(() => {
    if (mode !== 'matches') return [];
    const q = deferredSearch.trim().toLowerCase();
    const minG = minMatchGoals.trim() ? Number(minMatchGoals) : null;
    const minM = minMatchMargin.trim() ? Number(minMatchMargin) : null;

    const list = allMatches.filter((m) => {
      if (matchCompFilter !== 'ALL' && m.competition !== matchCompFilter) return false;
      if (tierFilter !== 'ALL') {
        if (m.isInternational) return false;
        if (m.competition === 'champions' && tierFilter !== '1') return false;
        if (m.competition === 'second_champions' && tierFilter !== '2') return false;
        const lgTier = m.leagueCode ? getLeagueTier(m.leagueCode, state.players?.[m.leagueCode]) : null;
        const homeTier = m.homeLeague ? getLeagueTier(m.homeLeague, state.players?.[m.homeLeague]) : null;
        const awayTier = m.awayLeague ? getLeagueTier(m.awayLeague, state.players?.[m.awayLeague]) : null;
        if (
          m.competition !== 'champions' &&
          m.competition !== 'second_champions' &&
          String(lgTier) !== tierFilter &&
          String(homeTier) !== tierFilter &&
          String(awayTier) !== tierFilter
        ) {
          return false;
        }
      }
      if (
        leagueFilter !== 'ALL' &&
        m.leagueCode !== leagueFilter &&
        m.homeLeague !== leagueFilter &&
        m.awayLeague !== leagueFilter
      ) {
        return false;
      }
      if (matchStageFilter === 'GROUP_ONLY' && m.isKnockout) return false;
      else if (matchStageFilter === 'KO_ONLY' && !m.isKnockout) return false;
      else if (
        matchStageFilter !== 'ALL' &&
        matchStageFilter !== 'GROUP_ONLY' &&
        matchStageFilter !== 'KO_ONLY' &&
        m.stage !== matchStageFilter
      ) {
        return false;
      }

      if (matchOutcomeFilter === 'home_win' && m.hg <= m.ag) return false;
      if (matchOutcomeFilter === 'away_win' && m.ag <= m.hg) return false;
      if (matchOutcomeFilter === 'draw' && m.hg !== m.ag) return false;
      if (matchOutcomeFilter === 'pens' && !m.pens) return false;
      if (matchOutcomeFilter === 'high_scoring' && m.totalGoals < 5) return false;
      if (matchOutcomeFilter === 'blowout' && m.margin < 3) return false;
      if (matchOutcomeFilter === 'hattrick' && !m.hasHattrick) return false;
      if (matchOutcomeFilter === 'red_card' && m.redCards === 0) return false;
      if (matchOutcomeFilter === 'clean_sheet' && m.hg !== 0 && m.ag !== 0) return false;

      if (minG !== null && !Number.isNaN(minG) && m.totalGoals < minG) return false;
      if (minM !== null && !Number.isNaN(minM) && m.margin < minM) return false;

      if (q && !m.searchText.includes(q)) return false;
      return true;
    });

    const getVal = (m: FlatMatchRow): number => {
      switch (matchSortKey) {
        case 'order':
          return m.order;
        case 'total_goals':
          return m.totalGoals;
        case 'margin':
          return m.margin;
        case 'total_xg':
          return m.totalXg;
        case 'total_shots':
          return m.totalShots;
        case 'home_poss':
          return m.homePoss;
      }
    };

    list.sort((a, b) => {
      const diff = getVal(a) - getVal(b);
      if (diff !== 0) return matchSortAsc ? diff : -diff;
      return a.order - b.order;
    });
    return list;
  }, [
    mode,
    allMatches,
    deferredSearch,
    tierFilter,
    state.players,
    leagueFilter,
    matchCompFilter,
    matchStageFilter,
    matchOutcomeFilter,
    minMatchGoals,
    minMatchMargin,
    matchSortKey,
    matchSortAsc,
  ]);

  // 4. Live World Club Rankings (lazy)
  const worldRankings = useMemo(
    () => (mode === 'world_rankings' ? computeGlobalClubRankings(state, digest) : []),
    [mode, state, digest]
  );

  const filteredWorldRankings = useMemo(() => {
    if (mode !== 'world_rankings') return [];
    const q = deferredSearch.trim().toLowerCase();
    return worldRankings.filter((c) => {
      const cTier = getLeagueTier(c.league, state.players?.[c.league]);
      if (tierFilter !== 'ALL' && String(cTier) !== tierFilter) return false;
      if (leagueFilter !== 'ALL' && c.league !== leagueFilter) return false;
      if (q) {
        const hit =
          c.name.toLowerCase().includes(q) ||
          c.league.toLowerCase().includes(q) ||
          c.manager.toLowerCase().includes(q) ||
          c.style.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [mode, worldRankings, deferredSearch, tierFilter, leagueFilter, state.players]);

  // 5. Positional Rankings (Now & OAT, lazy)
  const positionalRankings = useMemo(
    () => (mode === 'positional_ranks' ? computePositionalRankings(state, posRankPos, posRankMode) : []),
    [mode, state, posRankPos, posRankMode]
  );

  const filteredPositionalRankings = useMemo(() => {
    if (mode !== 'positional_ranks') return [];
    const q = deferredSearch.trim().toLowerCase();
    return positionalRankings.filter((r) => {
      const rTier = getLeagueTier(r.league, state.players?.[r.league]);
      if (tierFilter !== 'ALL' && String(rTier) !== tierFilter) return false;
      if (leagueFilter !== 'ALL' && r.league !== leagueFilter) return false;
      if (q) {
        const hit =
          r.name.toLowerCase().includes(q) ||
          r.club.toLowerCase().includes(q) ||
          r.position.toLowerCase().includes(q) ||
          r.league.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [mode, positionalRankings, deferredSearch, tierFilter, leagueFilter, state.players]);

  // Active pagination dataset
  const activeCount =
    mode === 'players'
      ? filteredPlayers.length
      : mode === 'clubs'
      ? filteredClubs.length
      : mode === 'managers'
      ? filteredManagers.length
      : mode === 'nations'
      ? filteredNations.length
      : mode === 'matches'
      ? filteredMatches.length
      : mode === 'world_rankings'
      ? filteredWorldRankings.length
      : filteredPositionalRankings.length;
  const totalPages = Math.max(1, Math.ceil(activeCount / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedPlayers = filteredPlayers.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const pagedClubs = filteredClubs.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const pagedManagers = filteredManagers.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const pagedNations = filteredNations.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const pagedMatches = filteredMatches.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const pagedWorldRankings = filteredWorldRankings.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );
  const pagedPositionalRankings = filteredPositionalRankings.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const toggleSort = (key: PlayerSortKey) => {
    if (sortKey === key) setSortAsc((v) => !v);
    else {
      setSortKey(key);
      setSortAsc(key === 'age');
    }
    setPage(1);
  };

  const toggleClubSort = (key: ClubSortKey) => {
    if (clubSortKey === key) setClubSortAsc((v) => !v);
    else {
      setClubSortKey(key);
      setClubSortAsc(key === 'league_pos');
    }
    setPage(1);
  };

  const toggleNationSort = (key: NationSortKey) => {
    if (nationSortKey === key) setNationSortAsc((v) => !v);
    else {
      setNationSortKey(key);
      setNationSortAsc(key === 'world_rank');
    }
    setPage(1);
  };

  const toggleMatchSort = (key: MatchSortKey) => {
    if (matchSortKey === key) setMatchSortAsc((v) => !v);
    else {
      setMatchSortKey(key);
      setMatchSortAsc(key === 'order');
    }
    setPage(1);
  };

  const resetFilters = () => {
    setSearch('');
    setTierFilter('ALL');
    setLeagueFilter('ALL');
    setStatusFilter('all');
    setPosFilter('ALL');
    setRoleFilter('ALL');
    setNationalityFilter('ALL');
    setMinOvr('');
    setMaxAge('');
    setMaxValueM('');
    setPlayerLens('ALL');
    setStyleFilter('ALL');
    setFormationFilter('ALL');
    setMinRep('ALL');
    setMinClubOvr('');
    setMinClubMorale('');
    setClubHealthFilter('ALL');
    setManagerStatusFilter('all');
    setManagerStyleFilter('ALL');
    setMinManagerRating('');
    setConfedFilter('ALL');
    setMatchCompFilter('ALL');
    setMatchStageFilter('ALL');
    setMatchOutcomeFilter('ALL');
    setMinMatchGoals('');
    setMinMatchMargin('');
    setPage(1);
  };

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (search.trim()) count++;
    if (tierFilter !== 'ALL') count++;
    if (leagueFilter !== 'ALL') count++;
    if (mode === 'players') {
      if (statusFilter !== 'all') count++;
      if (posFilter !== 'ALL') count++;
      if (roleFilter !== 'ALL') count++;
      if (nationalityFilter !== 'ALL') count++;
      if (minOvr.trim()) count++;
      if (maxAge.trim()) count++;
      if (maxValueM.trim()) count++;
      if (playerLens !== 'ALL') count++;
    } else if (mode === 'clubs') {
      if (styleFilter !== 'ALL') count++;
      if (formationFilter !== 'ALL') count++;
      if (minRep !== 'ALL') count++;
      if (minClubOvr.trim()) count++;
      if (minClubMorale.trim()) count++;
      if (clubHealthFilter !== 'ALL') count++;
    } else if (mode === 'managers') {
      if (managerStatusFilter !== 'all') count++;
      if (managerStyleFilter !== 'ALL') count++;
      if (minManagerRating.trim()) count++;
    } else if (mode === 'nations') {
      if (confedFilter !== 'ALL') count++;
    } else if (mode === 'matches') {
      if (matchCompFilter !== 'ALL') count++;
      if (matchStageFilter !== 'ALL') count++;
      if (matchOutcomeFilter !== 'ALL') count++;
      if (minMatchGoals.trim()) count++;
      if (minMatchMargin.trim()) count++;
    }
    return count;
  }, [
    mode,
    search,
    tierFilter,
    leagueFilter,
    statusFilter,
    posFilter,
    roleFilter,
    nationalityFilter,
    minOvr,
    maxAge,
    maxValueM,
    playerLens,
    styleFilter,
    formationFilter,
    minRep,
    minClubOvr,
    minClubMorale,
    clubHealthFilter,
    managerStatusFilter,
    managerStyleFilter,
    minManagerRating,
    confedFilter,
    matchCompFilter,
    matchStageFilter,
    matchOutcomeFilter,
    minMatchGoals,
    minMatchMargin,
  ]);

  const canExportCsv =
    mode === 'players' ||
    mode === 'clubs' ||
    mode === 'managers' ||
    mode === 'nations' ||
    mode === 'world_rankings' ||
    mode === 'positional_ranks';

  const handleExportCsv = () => {
    const yr = state.meta.year;
    if (mode === 'players') {
      downloadCsvFile(
        `gcff_${yr}_players_filtered.csv`,
        [
          'Name',
          'Status',
          'Nationality',
          'Club',
          'League',
          'Tier',
          'Position',
          'BackupPos',
          'ClubTrainedPos',
          'Role',
          'Age',
          'OVR',
          'PeakOVR',
          'POT',
          'ValueM',
          'ReleaseClauseM',
          'ContractYears',
          'Condition',
          'Sharpness',
          'SeasonApps',
          'SeasonGoals',
          'SeasonAssists',
          'SeasonCleanSheets',
          'SeasonRating',
          'CareerApps',
          'CareerGoals',
          'BallonDorWins',
        ],
        filteredPlayers.map((p) => [
          p.name,
          p.status,
          p.nationality,
          p.club,
          p.league,
          p.leagueTier,
          p.position,
          p.backupPosition || '',
          p.clubTrainedPosition || '',
          p.role,
          p.age,
          p.overall,
          p.peakOverall,
          p.potential,
          p.marketValue,
          p.releaseClause ?? '',
          p.contractYears ?? '',
          p.condition,
          p.sharpness,
          p.seasonApps,
          p.seasonGoals,
          p.seasonAssists,
          p.seasonCleanSheets,
          p.seasonRating || '',
          p.careerApps,
          p.careerGoals,
          p.bdorWins,
        ])
      );
    } else if (mode === 'clubs') {
      downloadCsvFile(
        `gcff_${yr}_clubs_filtered.csv`,
        [
          'Club',
          'League',
          'Tier',
          'Pos',
          'Reputation',
          'Manager',
          'Style',
          'Formations',
          'AvgOVR',
          'Top11OVR',
          'SquadValueM',
          'BalanceM',
          'WeeklyWageBillK',
          'NetPL_M',
          'TransferSpendM',
          'Morale',
          'Academy',
          'Scouting',
          'Capacity',
          'Trophies',
        ],
        filteredClubs.map((c) => [
          c.name,
          c.league,
          c.leagueTier,
          c.leaguePos <= 16 ? c.leaguePos : '',
          c.reputation.toFixed(1),
          c.manager,
          c.style,
          c.formations,
          c.avgOvr.toFixed(1),
          c.top11Ovr.toFixed(1),
          c.squadValue.toFixed(1),
          c.balance.toFixed(1),
          c.weeklyWageBill,
          c.netProfitLoss.toFixed(1),
          c.transferSpend.toFixed(1),
          c.morale.toFixed(1),
          c.academy,
          c.scouting,
          c.capacity,
          c.trophiesTotal,
        ])
      );
    } else if (mode === 'managers') {
      downloadCsvFile(
        `gcff_${yr}_managers_filtered.csv`,
        ['Name', 'Status', 'Nationality', 'Club', 'League', 'Style', 'DNA', 'Age', 'Rating', 'Adaptability', 'WageK', 'Confidence', 'WinPct', 'Trophies'],
        filteredManagers.map((m) => [
          m.name,
          m.status,
          m.nationality,
          m.club,
          m.league,
          m.preferredStyle,
          m.dnaStyle,
          m.age,
          m.rating,
          m.adaptability,
          m.weeklyWage,
          m.boardConfidence,
          m.winPct.toFixed(1),
          m.trophiesTotal,
        ])
      );
    } else if (mode === 'nations') {
      downloadCsvFile(
        `gcff_${yr}_nations_filtered.csv`,
        ['Rank', 'Nation', 'Code', 'Confederation', 'RegionalLeague', 'DomesticLeague', 'Manager', 'EloPoints', 'EligiblePool', 'WorldCups', 'TotalTitles', 'Morale'],
        filteredNations.map((n) => [
          n.worldRank,
          n.name,
          n.code,
          n.confederation,
          n.regionalLeague,
          n.domesticLeague || '',
          n.manager,
          n.rankingPoints.toFixed(1),
          n.poolCount,
          n.wcTitles,
          n.totalTitles,
          n.morale.toFixed(1),
        ])
      );
    } else if (mode === 'world_rankings') {
      downloadCsvFile(
        `gcff_${yr}_world_club_rankings.csv`,
        ['Rank', 'Club', 'League', 'Manager', 'Style', 'PowerScore', 'Reputation', 'Top11OVR', 'AvgOVR', 'Morale', 'SquadValueM', 'Trophies'],
        filteredWorldRankings.map((c) => [
          c.rank,
          c.name,
          c.league,
          c.manager,
          c.style,
          c.powerScore.toFixed(1),
          c.reputation.toFixed(1),
          c.top11Ovr.toFixed(1),
          c.avgOvr.toFixed(1),
          c.morale.toFixed(1),
          c.squadValue.toFixed(1),
          c.trophiesTotal,
        ])
      );
    } else if (mode === 'positional_ranks') {
      downloadCsvFile(
        `gcff_${yr}_positional_${posRankPos}_${posRankMode}.csv`,
        ['Rank', 'Name', 'Status', 'Club', 'League', 'Position', 'CurrentOVR', 'PeakOVR', 'Apps', 'Goals', 'Assists', 'CleanSheets', 'Saves', 'AvgRating', 'Score'],
        filteredPositionalRankings.map((r) => [
          r.rank,
          r.name,
          r.status,
          r.club,
          r.league,
          r.position,
          r.currentOvr,
          r.peakOvr,
          r.apps,
          r.goals,
          r.assists,
          r.cleanSheets,
          r.saves,
          r.avgRating.toFixed(2),
          r.score.toFixed(1),
        ])
      );
    }
  };

  const toggleManagerSort = (key: ManagerSortKey) => {
    if (managerSortKey === key) setManagerSortAsc((v) => !v);
    else {
      setManagerSortKey(key);
      setManagerSortAsc(key === 'age');
    }
    setPage(1);
  };

  const ManagerSortHeader = ({ label, k, extraClass = '' }: { label: string; k: ManagerSortKey; extraClass?: string }) => (
    <th className={`px-3 py-2.5 text-right font-medium text-slate-400 ${extraClass}`}>
      <button
        type="button"
        onClick={() => toggleManagerSort(k)}
        className={`inline-flex items-center gap-1 hover:text-white whitespace-nowrap ${
          managerSortKey === k ? 'text-amber-400' : ''
        }`}
      >
        {label}
        {managerSortKey === k && (managerSortAsc ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
      </button>
    </th>
  );

  const SortHeader = ({ label, k }: { label: string; k: PlayerSortKey }) => (
    <th className="px-3 py-2.5 text-right font-medium text-slate-400">
      <button
        type="button"
        onClick={() => toggleSort(k)}
        className={`inline-flex items-center gap-1 hover:text-white whitespace-nowrap ${
          sortKey === k ? 'text-amber-400' : ''
        }`}
      >
        {label}
        {sortKey === k && (sortAsc ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
      </button>
    </th>
  );

  const ClubSortHeader = ({ label, k, extraClass = '' }: { label: string; k: ClubSortKey; extraClass?: string }) => (
    <th className={`px-3 py-2.5 text-right font-medium text-slate-400 ${extraClass}`}>
      <button
        type="button"
        onClick={() => toggleClubSort(k)}
        className={`inline-flex items-center gap-1 hover:text-white whitespace-nowrap ${
          clubSortKey === k ? 'text-amber-400' : ''
        }`}
      >
        {label}
        {clubSortKey === k && (clubSortAsc ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
      </button>
    </th>
  );

  const NationSortHeader = ({
    label,
    k,
    align = 'right',
    extraClass = '',
  }: {
    label: string;
    k: NationSortKey;
    align?: 'left' | 'right';
    extraClass?: string;
  }) => (
    <th
      className={`px-3 py-2.5 font-medium text-slate-400 ${
        align === 'right' ? 'text-right' : 'text-left'
      } ${extraClass}`}
    >
      <button
        type="button"
        onClick={() => toggleNationSort(k)}
        className={`inline-flex items-center gap-1 hover:text-white whitespace-nowrap ${
          nationSortKey === k ? 'text-amber-400' : ''
        }`}
      >
        {label}
        {nationSortKey === k && (nationSortAsc ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
      </button>
    </th>
  );

  const MatchSortHeader = ({
    label,
    k,
    align = 'right',
  }: {
    label: string;
    k: MatchSortKey;
    align?: 'left' | 'right';
  }) => (
    <th className={`px-3 py-2.5 font-medium text-slate-400 ${align === 'right' ? 'text-right' : 'text-left'}`}>
      <button
        type="button"
        onClick={() => toggleMatchSort(k)}
        className={`inline-flex items-center gap-1 hover:text-white whitespace-nowrap ${
          matchSortKey === k ? 'text-amber-400' : ''
        }`}
      >
        {label}
        {matchSortKey === k && (matchSortAsc ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
      </button>
    </th>
  );

  const countsSummary = useMemo(() => {
    let clubs = 0;
    let activeManagers = 0;
    let activePlayers = 0;
    for (const lgInfo of Object.values(state.players || {})) {
      const clubList = Object.values(lgInfo.clubs || {});
      clubs += clubList.length;
      for (const c of clubList) {
        if (c.manager) activeManagers++;
        activePlayers += c.players?.length || 0;
      }
    }
    const retiredPlayers = (state.retired_players || []).length;
    const totalManagers =
      activeManagers + (state.manager_pool?.length || 0) + (state.retired_managers?.length || 0);
    return {
      activePlayers,
      retiredPlayers,
      totalPlayers: activePlayers + retiredPlayers,
      clubs,
      totalManagers,
      nations: NATIONAL_TEAMS_32.length,
    };
  }, [state.players, state.retired_players, state.manager_pool, state.retired_managers]);

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 px-6 py-8">
      {/* Header & Mode Switch */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-100">
            World Database Explorer
          </h1>
          <p className="mt-1 text-xs text-slate-400 tabular-nums">
            Season {state.meta.year} · {countsSummary.activePlayers.toLocaleString()} active players ·{' '}
            {countsSummary.retiredPlayers.toLocaleString()} retired archive · {countsSummary.clubs} clubs · {countsSummary.nations} nations ·{' '}
            {totalMatchesCount.toLocaleString()} matches
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-white/10 bg-[#121824] p-1">
          <button
            type="button"
            onClick={() => {
              setMode('players');
              setPage(1);
            }}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              mode === 'players' ? 'bg-amber-400 text-[#0B0F17] font-semibold' : 'text-slate-300 hover:text-white'
            }`}
          >
            Players ({(mode === 'players' ? filteredPlayers.length : countsSummary.totalPlayers).toLocaleString()})
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('clubs');
              setPage(1);
            }}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              mode === 'clubs' ? 'bg-amber-400 text-[#0B0F17] font-semibold' : 'text-slate-300 hover:text-white'
            }`}
          >
            Clubs ({mode === 'clubs' ? filteredClubs.length : countsSummary.clubs})
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('managers');
              setPage(1);
            }}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              mode === 'managers' ? 'bg-amber-400 text-[#0B0F17] font-semibold' : 'text-slate-300 hover:text-white'
            }`}
          >
            Managers ({mode === 'managers' ? filteredManagers.length : countsSummary.totalManagers})
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('nations');
              setPage(1);
            }}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              mode === 'nations' ? 'bg-amber-400 text-[#0B0F17] font-semibold' : 'text-slate-300 hover:text-white'
            }`}
          >
            Nations ({mode === 'nations' ? filteredNations.length : countsSummary.nations})
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('matches');
              setPage(1);
            }}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              mode === 'matches' ? 'bg-amber-400 text-[#0B0F17] font-semibold' : 'text-slate-300 hover:text-white'
            }`}
          >
            Matches ({(mode === 'matches' ? filteredMatches.length : totalMatchesCount).toLocaleString()})
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('world_rankings');
              setPage(1);
            }}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              mode === 'world_rankings'
                ? 'bg-amber-400 text-[#0B0F17] font-semibold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            World Rankings
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('positional_ranks');
              setPage(1);
            }}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              mode === 'positional_ranks'
                ? 'bg-amber-400 text-[#0B0F17] font-semibold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Positional Ranks
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('h2h');
              setPage(1);
            }}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              mode === 'h2h' ? 'bg-amber-400 text-[#0B0F17] font-semibold' : 'text-slate-300 hover:text-white'
            }`}
          >
            Head-to-Head
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('bookmarks_shortlist');
              setPage(1);
            }}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              mode === 'bookmarks_shortlist' ? 'bg-amber-400 text-[#0B0F17] font-semibold' : 'text-slate-300 hover:text-white'
            }`}
          >
            Bookmarks &amp; Shortlist ({bookmarks.length + shortlist.length})
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      {mode !== 'h2h' && (
      <div className="rounded-lg border border-white/10 bg-[#121824] p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[230px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={
                mode === 'players'
                  ? 'Search name, club, ID, nationality, or trait (e.g. Clinical Finisher)...'
                  : mode === 'clubs' || mode === 'world_rankings'
                  ? 'Search club, manager, playing style, formation, or stadium...'
                  : mode === 'managers'
                  ? 'Search manager name, nationality, club, league, or tactical style...'
                  : mode === 'nations'
                  ? 'Search national team, FIFA code, confederation, coach, or domestic league...'
                  : mode === 'positional_ranks'
                  ? 'Filter ranked players by name, club, or league...'
                  : 'Search club, nation, goalscorer, assister, MOTM, scoreline, or stage...'
              }
              className="w-full rounded-md border border-white/10 bg-[#0B0F17] py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </div>

          {mode !== 'nations' ? (
            <>
              <select
                value={tierFilter}
                onChange={(e) => {
                  const nextTier = e.target.value as 'ALL' | '1' | '2';
                  setTierFilter(nextTier);
                  if (
                    nextTier !== 'ALL' &&
                    leagueFilter !== 'ALL' &&
                    String(getLeagueTier(leagueFilter, state.players?.[leagueFilter])) !== nextTier
                  ) {
                    setLeagueFilter('ALL');
                  }
                  setPage(1);
                }}
                aria-label="Filter by tier"
                className="rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
              >
                <option value="ALL">All Tiers</option>
                <option value="1">Tier 1 (Top Flight)</option>
                <option value="2">Tier 2 (2nd Div)</option>
              </select>
              <select
                value={leagueFilter}
                onChange={(e) => {
                  setLeagueFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by league"
                className="rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
              >
                <option value="ALL">All Leagues</option>
                {visibleLeagueCodes.map((lg) => (
                  <option key={lg} value={lg}>
                    {lg} · T{getLeagueTier(lg, state.players?.[lg])} — {state.players[lg].name}
                  </option>
                ))}
              </select>
            </>
          ) : (
            <select
              value={confedFilter}
              onChange={(e) => {
                setConfedFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by confederation"
              className="rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
            >
              <option value="ALL">All Confederations (32)</option>
              <option value="Europe">Europe (14)</option>
              <option value="South America">South America (6)</option>
              <option value="Africa">Africa (5)</option>
              <option value="Asia">Asia (4)</option>
              <option value="North/Central America">North/Central America (3)</option>
            </select>
          )}

          {mode === 'players' && (
            <>
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as StatusFilter);
                  setPage(1);
                }}
                aria-label="Filter by status"
                className="rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
              >
                <option value="all">Active &amp; Retired</option>
                <option value="active">Active Only</option>
                <option value="retired">Retired Only</option>
              </select>

              <select
                value={posFilter}
                onChange={(e) => {
                  setPosFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by position"
                className="rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
              >
                {POSITIONS.map((pos) => (
                  <option key={pos} value={pos}>
                    {pos === 'ALL' ? 'All Positions' : pos}
                  </option>
                ))}
              </select>

              <select
                value={roleFilter}
                onChange={(e) => {
                  setRoleFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by squad role"
                className="rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r === 'ALL' ? 'All Roles' : r}
                  </option>
                ))}
              </select>

              <select
                value={nationalityFilter}
                onChange={(e) => {
                  setNationalityFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by nationality"
                className="rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
              >
                <option value="ALL">All Nations</option>
                {ALL_32_NATION_NAMES.map((nat) => (
                  <option key={nat} value={nat}>
                    {nat}
                  </option>
                ))}
              </select>

              <input
                type="number"
                placeholder="Min OVR"
                value={minOvr}
                onChange={(e) => {
                  setMinOvr(e.target.value);
                  setPage(1);
                }}
                className="w-24 rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 font-mono text-xs text-slate-100 placeholder:text-slate-500 tabular-nums focus:border-amber-400 focus:outline-none"
              />
              <input
                type="number"
                placeholder="Max Age"
                value={maxAge}
                onChange={(e) => {
                  setMaxAge(e.target.value);
                  setPage(1);
                }}
                className="w-24 rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 font-mono text-xs text-slate-100 placeholder:text-slate-500 tabular-nums focus:border-amber-400 focus:outline-none"
              />
              <input
                type="number"
                placeholder="Max $M"
                title="Maximum market value ($M) for active players"
                value={maxValueM}
                onChange={(e) => {
                  setMaxValueM(e.target.value);
                  setPage(1);
                }}
                className="w-24 rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 font-mono text-xs text-slate-100 placeholder:text-slate-500 tabular-nums focus:border-amber-400 focus:outline-none"
              />
              <select
                value={playerLens}
                onChange={(e) => {
                  setPlayerLens(e.target.value as typeof playerLens);
                  setPage(1);
                }}
                aria-label="Filter by scouting lens"
                className="rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-amber-300 focus:border-amber-400 focus:outline-none"
              >
                <option value="ALL">Scout Lens: All</option>
                <option value="shortlisted">Shortlisted Players ({shortlist.length})</option>
                <option value="on_loan">On Loan Currently</option>
                <option value="wonderkids">Wonderkids (≤21 · 86+ POT)</option>
                <option value="generational">Generational (94+ POT)</option>
                <option value="club_trained">Club-Trained Hybrids</option>
                <option value="expiring">Expiring Bargains (≤1y · -42%)</option>
                <option value="form_surge">In-Form Value Surge (10g Hot)</option>
                <option value="form_slump">Value Dip (Cold 10g Form)</option>
                <option value="contract_locked">Long-Term Contract Lock (4y+)</option>
                <option value="fatigued">Fatigued (&lt;70% Fit · 1.6x Risk)</option>
                <option value="critical_injury_risk">Exhausted (&lt;50% Fit · 2.8x Risk)</option>
                <option value="unsharp">Unsharp / Rusty (&lt;60% Shp)</option>
                <option value="career_injury">Career-Ending Injured</option>
              </select>
            </>
          )}

          {mode === 'clubs' && (
            <>
              <select
                value={styleFilter}
                onChange={(e) => {
                  setStyleFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by playing style"
                className="rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
              >
                {STYLES.map((st) => (
                  <option key={st} value={st}>
                    {st === 'ALL' ? 'All Styles' : st}
                  </option>
                ))}
              </select>

              <select
                value={formationFilter}
                onChange={(e) => {
                  setFormationFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by formation"
                className="rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
              >
                {FORMATION_KEYS.map((fm) => (
                  <option key={fm} value={fm}>
                    {fm === 'ALL' ? 'All Formations' : fm}
                  </option>
                ))}
              </select>

              <select
                value={minRep}
                onChange={(e) => {
                  setMinRep(e.target.value);
                  setPage(1);
                }}
                aria-label="Minimum reputation"
                className="rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
              >
                <option value="ALL">Any Rep</option>
                <option value="5.0">Rep 5.0</option>
                <option value="4.5">Rep 4.5+</option>
                <option value="4.0">Rep 4.0+</option>
                <option value="3.5">Rep 3.5+</option>
              </select>

              <input
                type="number"
                placeholder="Min Avg OVR"
                value={minClubOvr}
                onChange={(e) => {
                  setMinClubOvr(e.target.value);
                  setPage(1);
                }}
                className="w-28 rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 font-mono text-xs text-slate-100 placeholder:text-slate-500 tabular-nums focus:border-amber-400 focus:outline-none"
              />
              <input
                type="number"
                placeholder="Min Morale"
                value={minClubMorale}
                onChange={(e) => {
                  setMinClubMorale(e.target.value);
                  setPage(1);
                }}
                className="w-28 rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 font-mono text-xs text-slate-100 placeholder:text-slate-500 tabular-nums focus:border-amber-400 focus:outline-none"
              />
              <select
                value={clubHealthFilter}
                onChange={(e) => {
                  setClubHealthFilter(e.target.value as typeof clubHealthFilter);
                  setPage(1);
                }}
                aria-label="Filter by club health"
                className="rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-sky-300 focus:border-amber-400 focus:outline-none"
              >
                <option value="ALL">Club Lens: All</option>
                <option value="abandoned">Abandoned Facilities</option>
                <option value="deficit">In Season Deficit</option>
                <option value="debt">Negative Balance (Debt)</option>
                <option value="elite_academy">Elite Academy (85+)</option>
              </select>
            </>
          )}

          {mode === 'managers' && (
            <>
              <select
                value={managerStatusFilter}
                onChange={(e) => {
                  setManagerStatusFilter(e.target.value as ManagerStatusFilter);
                  setPage(1);
                }}
                aria-label="Filter by manager status"
                className="rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active Club Managers</option>
                <option value="pool">Free-Agent Manager Pool</option>
                <option value="retired">Retired Legends</option>
              </select>

              <select
                value={managerStyleFilter}
                onChange={(e) => {
                  setManagerStyleFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by preferred managerial style"
                className="rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
              >
                <option value="ALL">All Styles</option>
                {MANAGER_STYLES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>

              <input
                type="number"
                placeholder="Min Rating"
                value={minManagerRating}
                onChange={(e) => {
                  setMinManagerRating(e.target.value);
                  setPage(1);
                }}
                className="w-28 rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 font-mono text-xs text-slate-100 placeholder:text-slate-500 tabular-nums focus:border-amber-400 focus:outline-none"
              />
            </>
          )}

          {mode === 'matches' && (
            <>
              <select
                value={matchCompFilter}
                onChange={(e) => {
                  setMatchCompFilter(e.target.value as MatchCompFilter);
                  setMatchStageFilter('ALL');
                  setPage(1);
                }}
                aria-label="Filter by competition"
                className="rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
              >
                <option value="ALL">All Competitions</option>
                <option value="league">Domestic Leagues</option>
                <option value="domestic_cup">Domestic Cups</option>
                <option value="champions">Champions Cup</option>
                <option value="second_champions">2nd Champions Cup</option>
                <option value="cup">Club World Cup</option>
                <option value="world_cup">FIFA World Cup</option>
                <option value="nations_league">European Nations League</option>
                <option value="allover_league">Allover World League</option>
                <option value="custom">Custom Cups</option>
              </select>

              <select
                value={matchStageFilter}
                onChange={(e) => {
                  setMatchStageFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by stage"
                className="rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
              >
                <option value="ALL">All Stages</option>
                <option value="GROUP_ONLY">League &amp; Group Stage</option>
                <option value="KO_ONLY">Knockout Rounds Only</option>
                {availableMatchStages.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>

              <select
                value={matchOutcomeFilter}
                onChange={(e) => {
                  setMatchOutcomeFilter(e.target.value as MatchOutcomeFilter);
                  setPage(1);
                }}
                aria-label="Filter by match outcome"
                className="rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
              >
                <option value="ALL">All Outcomes</option>
                <option value="home_win">Home Wins</option>
                <option value="away_win">Away Wins</option>
                <option value="draw">Draws</option>
                <option value="pens">Decided on Penalties</option>
                <option value="high_scoring">Thrillers (5+ Goals)</option>
                <option value="blowout">Blowouts (3+ Margin)</option>
                <option value="hattrick">Hat-Trick Scored</option>
                <option value="red_card">Red Card Shown</option>
                <option value="clean_sheet">Clean Sheet Kept</option>
              </select>

              <input
                type="number"
                placeholder="Min Goals"
                value={minMatchGoals}
                onChange={(e) => {
                  setMinMatchGoals(e.target.value);
                  setPage(1);
                }}
                className="w-24 rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 font-mono text-xs text-slate-100 placeholder:text-slate-500 tabular-nums focus:border-amber-400 focus:outline-none"
              />
              <input
                type="number"
                placeholder="Min Margin"
                value={minMatchMargin}
                onChange={(e) => {
                  setMinMatchMargin(e.target.value);
                  setPage(1);
                }}
                className="w-26 rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 font-mono text-xs text-slate-100 placeholder:text-slate-500 tabular-nums focus:border-amber-400 focus:outline-none"
              />
            </>
          )}

          {mode === 'positional_ranks' && (
            <>
              <div className="flex items-center gap-1 rounded-md border border-white/10 bg-[#0B0F17] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setPosRankMode('now');
                    setPage(1);
                  }}
                  className={`rounded px-2.5 py-1 font-medium transition-colors ${
                    posRankMode === 'now'
                      ? 'bg-amber-400 text-[#0B0F17] font-semibold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Right Now
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPosRankMode('oat');
                    setPage(1);
                  }}
                  className={`rounded px-2.5 py-1 font-medium transition-colors ${
                    posRankMode === 'oat'
                      ? 'bg-amber-400 text-[#0B0F17] font-semibold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  All-Time (OAT)
                </button>
              </div>

              <select
                value={posRankPos}
                onChange={(e) => {
                  setPosRankPos(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter ranked position"
                className="rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
              >
                {POSITIONS.map((pos) => (
                  <option key={pos} value={pos}>
                    {pos === 'ALL' ? 'All Positions' : pos}
                  </option>
                ))}
              </select>
            </>
          )}

          <button
            type="button"
            onClick={resetFilters}
            disabled={activeFilterCount === 0}
            className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-xs text-slate-300 hover:bg-white/[0.08] hover:text-white disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3 w-3" />
            {activeFilterCount > 0 ? `Reset (${activeFilterCount})` : 'Reset'}
          </button>

          {canExportCsv && (
            <button
              type="button"
              onClick={handleExportCsv}
              title={`Export ${activeCount.toLocaleString()} filtered rows as CSV`}
              className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-xs font-medium text-emerald-300 hover:border-emerald-400/40 hover:bg-emerald-500/10 whitespace-nowrap shrink-0"
            >
              <Download className="h-3 w-3" />
              Export CSV
            </button>
          )}
        </div>
      </div>
      )}

      {/* PLAYERS TABLE */}
      {mode === 'players' && (
        <div className="overflow-hidden rounded-lg border border-white/10 bg-[#121824]">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 bg-white/[0.02]">
                  <th className="px-4 py-2.5 font-medium text-slate-400">Player</th>
                  <th className="px-3 py-2.5 font-medium text-slate-400">Club / League</th>
                  <th className="px-3 py-2.5 font-medium text-slate-400">Pos · Role</th>
                  <SortHeader label="Age" k="age" />
                  <SortHeader label="OVR" k="overall" />
                  <SortHeader label="Peak" k="peak_overall" />
                  <SortHeader label="POT" k="potential" />
                  <SortHeader label="Value" k="market_value" />
                  <SortHeader label="Fit" k="condition" />
                  <SortHeader label="Shp" k="sharpness" />
                  {posFilter === 'GK' ? (
                    <>
                      <SortHeader label="CS (Ssn)" k="season_cs" />
                      <SortHeader label="Saves (Ssn)" k="season_saves" />
                      <SortHeader label="Avg" k="season_rating" />
                      <SortHeader label="Career CS" k="career_cs" />
                    </>
                  ) : ['CB', 'LB', 'RB', 'LWB', 'RWB', 'CDM'].includes(posFilter) ? (
                    <>
                      <SortHeader label="CS (Ssn)" k="season_cs" />
                      <SortHeader
                        label={posFilter === 'CB' ? 'MOTM (Ssn)' : 'A (Ssn)'}
                        k={posFilter === 'CB' ? 'season_motm' : 'season_assists'}
                      />
                      <SortHeader label="Avg" k="season_rating" />
                      <SortHeader label="Career CS" k="career_cs" />
                    </>
                  ) : (
                    <>
                      <SortHeader label="G (Ssn)" k="season_goals" />
                      <SortHeader label="A (Ssn)" k="season_assists" />
                      <SortHeader label="Avg" k="season_rating" />
                      <SortHeader label="Career G" k="career_goals" />
                    </>
                  )}
                  <SortHeader label="Career Apps" k="career_apps" />
                  <SortHeader label="Int'l Caps" k="intl_caps" />
                  <SortHeader label="BdO" k="bdor" />
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {pagedPlayers.length === 0 ? (
                  <tr>
                    <td colSpan={17} className="px-4 py-10 text-center text-xs text-slate-400">
                      No players matched the current filters. Try clearing Min OVR or search text.
                    </td>
                  </tr>
                ) : (
                  pagedPlayers.map((p) => (
                    <tr
                      key={p.key}
                      onClick={() =>
                        onInspect({
                          kind: 'player',
                          name: p.name,
                          club: p.club,
                          league: p.league,
                          retired: p.status === 'retired',
                          id: p.id,
                        })
                      }
                      className="cursor-pointer hover:bg-white/[0.04] transition-colors"
                    >
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-1.5 font-semibold text-slate-100">
                          <span>{p.name}</span>
                          {p.status === 'active' && onToggleShortlist && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onToggleShortlist(p.id || p.name);
                              }}
                              className={`rounded px-1 py-0.5 text-[11px] transition-colors ${
                                shortlist.includes(p.id || p.name)
                                  ? 'bg-emerald-500/20 text-emerald-300 font-bold'
                                  : 'text-slate-500 hover:text-slate-300'
                              }`}
                              title={shortlist.includes(p.id || p.name) ? 'Remove from shortlist' : 'Add to shortlist'}
                            >
                              <StudioIcon
                                name="shortlist"
                                size="xs"
                                muted={!shortlist.includes(p.id || p.name)}
                                alt={shortlist.includes(p.id || p.name) ? 'Shortlisted' : 'Add to shortlist'}
                              />
                            </button>
                          )}
                          {p.status === 'retired' && (
                            <span className="ml-2 text-[11px] font-normal text-slate-400">
                              Retired {p.retiredYear}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1 text-[11px] text-slate-500">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onInspect({ kind: 'nation', name: p.nationality });
                            }}
                            className="inline-flex items-center gap-1 text-slate-400 hover:text-amber-400 hover:underline"
                          >
                            <NationFlag nation={p.nationality} size="xs" />
                            <span>{p.nationality}</span>
                          </button>
                          {p.traits.length > 0 && (
                            <span>· {p.traits.slice(0, 2).join(' · ')}</span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onInspect({ kind: 'club', name: p.club, league: p.league });
                          }}
                          className="text-slate-200 hover:text-amber-400 hover:underline text-left"
                        >
                          {p.club}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onInspect({ kind: 'league', code: p.league });
                          }}
                          className="ml-1.5 font-mono text-[11px] text-slate-500 hover:text-amber-400 hover:underline"
                        >
                          {p.league} · T{p.leagueTier}
                        </button>
                        {p.isLoaned && (
                          <div className="mt-0.5 font-mono text-[10px] text-emerald-300">
                            ON LOAN{p.loanParent ? ` from ${p.loanParent}` : ''}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-slate-300">
                        <div>
                          <span className="font-mono font-semibold text-slate-100">{p.position}</span>
                          <span className="mx-1 text-slate-600">·</span>
                          <span
                            className={
                              p.role === 'Generational'
                                ? 'text-amber-400 font-semibold'
                                : p.role === 'Star'
                                ? 'text-sky-400'
                                : 'text-slate-400'
                            }
                          >
                            {p.role}
                          </span>
                        </div>
                        {(p.backupPosition || p.clubTrainedPosition) && (
                          <div className="font-mono text-[10px] text-slate-500">
                            {p.backupPosition ? `2nd ${p.backupPosition}` : ''}
                            {p.backupPosition && p.clubTrainedPosition ? ' · ' : ''}
                            {p.clubTrainedPosition ? (
                              <span className="text-emerald-400/90">CT {p.clubTrainedPosition}</span>
                            ) : null}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                        {p.age}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold tabular-nums text-slate-100">
                        {p.overall}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-amber-400">
                        {p.peakOverall}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-400">
                        {p.potential}
                      </td>
                      <td
                        className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300 whitespace-nowrap"
                        title={
                          p.valuationSignal?.tooltip ||
                          (p.releaseClause
                            ? `Contract: ${p.contractYears ?? '—'}y · Release Clause: $${p.releaseClause.toFixed(1)}M`
                            : undefined)
                        }
                      >
                        {p.status === 'retired' ? (
                          '—'
                        ) : (
                          <div className="inline-flex flex-col items-end">
                            <span>{formatMarketValue(p.marketValue)}</span>
                            {p.valuationSignal?.shortTag ? (
                              <span
                                className={`inline-flex items-center gap-1 text-[9px] font-semibold ${p.valuationSignal.textClass}`}
                              >
                                {p.valuationSignal.isExpiringBargain ? (
                                  <Tag className="h-2.5 w-2.5 shrink-0" />
                                ) : p.valuationSignal.isFormSurge ? (
                                  <TrendingUp className="h-2.5 w-2.5 shrink-0" />
                                ) : p.valuationSignal.isFormSlump ? (
                                  <TrendingDown className="h-2.5 w-2.5 shrink-0" />
                                ) : (
                                  <Lock className="h-2.5 w-2.5 shrink-0" />
                                )}
                                <span>{p.valuationSignal.shortTag}</span>
                              </span>
                            ) : p.contractYears !== undefined ? (
                              <span className="text-[9px] text-slate-500">
                                {p.contractYears}y{p.releaseClause ? ` · RC $${Math.round(p.releaseClause)}M` : ''}
                              </span>
                            ) : null}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        {p.status === 'retired' ? (
                          <span className="font-mono text-slate-600">—</span>
                        ) : (() => {
                          const condStatus = getConditionStatus(p.condition);
                          return (
                            <div title={`${condStatus.label} (${condStatus.value}%)`}>
                              <div className="flex items-center gap-1.5">
                                <div className="h-1.5 w-9 overflow-hidden rounded-full bg-white/10">
                                  <div
                                    className={`h-full ${condStatus.barClass}`}
                                    style={{ width: `${condStatus.value}%` }}
                                  />
                                </div>
                                <span className={`font-mono font-semibold tabular-nums ${condStatus.textClass}`}>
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
                                  {condStatus.value < 50 ? '2.8x Risk' : condStatus.value < 70 ? '1.6x Risk' : 'Rotate'}
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        {p.status === 'retired' ? (
                          <span className="font-mono text-slate-600">—</span>
                        ) : (() => {
                          const sharpStatus = getSharpnessStatus(p.sharpness);
                          return (
                            <div title={`${sharpStatus.label} (${sharpStatus.value}%)`}>
                              <span className={`font-mono font-semibold tabular-nums ${sharpStatus.textClass}`}>
                                {sharpStatus.value}%
                              </span>
                              {sharpStatus.isRusty && (
                                <div className="font-mono text-[9px] text-amber-300">Rusty</div>
                              )}
                            </div>
                          );
                        })()}
                      </td>
                      {posFilter === 'GK' ? (
                        <>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-sky-300">
                            {p.seasonCleanSheets}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                            {p.seasonSaves}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-emerald-400">
                            {p.seasonRating > 0 ? p.seasonRating.toFixed(2) : '—'}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-sky-300">
                            {p.careerCleanSheets}
                          </td>
                        </>
                      ) : ['CB', 'LB', 'RB', 'LWB', 'RWB', 'CDM'].includes(posFilter) ? (
                        <>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-sky-300">
                            {p.seasonCleanSheets}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                            {posFilter === 'CB' ? p.seasonMotm : p.seasonAssists}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-emerald-400">
                            {p.seasonRating > 0 ? p.seasonRating.toFixed(2) : '—'}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-sky-300">
                            {p.careerCleanSheets}
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-200">
                            {p.seasonGoals}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                            {p.seasonAssists}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-emerald-400">
                            {p.seasonRating > 0 ? p.seasonRating.toFixed(2) : '—'}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-200">
                            {p.careerGoals}
                          </td>
                        </>
                      )}
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-400">
                        {p.careerApps}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-sky-300 whitespace-nowrap">
                        {p.intlCaps > 0
                          ? `${p.intlCaps}${p.intlGoals > 0 ? ` (${p.intlGoals}G)` : ''}`
                          : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-amber-400">
                        {p.bdorWins > 0 ? p.bdorWins : '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <PaginationBar
            noun="players"
            total={filteredPlayers.length}
            safePage={safePage}
            totalPages={totalPages}
            onPageChange={setPage}
          />
        </div>
      )}

      {/* CLUBS TABLE */}
      {mode === 'clubs' && (
        <div className="overflow-hidden rounded-lg border border-white/10 bg-[#121824]">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 bg-white/[0.02]">
                  <th className="px-4 py-2.5 font-medium text-slate-400">Club</th>
                  <th className="px-3 py-2.5 font-medium text-slate-400">Manager &amp; Style</th>
                  <th className="px-3 py-2.5 font-medium text-slate-400">Formations (In / Out)</th>
                  <ClubSortHeader label="Pos" k="league_pos" />
                  <ClubSortHeader label="Rep" k="reputation" />
                  <ClubSortHeader label="Avg OVR" k="avg_ovr" />
                  <ClubSortHeader label="Top 11" k="top11_ovr" />
                  <ClubSortHeader label="Squad Value" k="squad_value" />
                  <ClubSortHeader label="Balance" k="balance" />
                  <ClubSortHeader label="Wages/wk" k="wage_bill" />
                  <ClubSortHeader label="Net P/L" k="net_pl" />
                  <ClubSortHeader label="Spend" k="transfer_spend" />
                  <ClubSortHeader label="Morale" k="morale" />
                  <ClubSortHeader label="Academy" k="academy" />
                  <ClubSortHeader label="Scouting" k="scouting" />
                  <ClubSortHeader label="Capacity" k="capacity" />
                  <ClubSortHeader label="Trophies" k="trophies" extraClass="px-4" />
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {pagedClubs.length === 0 ? (
                  <tr>
                    <td colSpan={17} className="px-4 py-10 text-center text-xs text-slate-400">
                      No clubs matched the current filters. Try clearing Style, Formation, or Min Morale.
                    </td>
                  </tr>
                ) : (
                  pagedClubs.map((c) => (
                    <tr
                      key={`${c.league}_${c.name}`}
                      onClick={() => onInspect({ kind: 'club', name: c.name, league: c.league })}
                      className="cursor-pointer hover:bg-white/[0.04] transition-colors"
                    >
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="h-3 w-3 shrink-0 rounded-sm border border-white/20"
                            style={{
                              background: `linear-gradient(135deg, ${c.colors.primary} 50%, ${c.colors.secondary} 50%)`,
                            }}
                            aria-hidden="true"
                          />
                          <div>
                            <div className="flex items-center gap-1.5 font-semibold text-slate-100">
                              <span>{c.name}</span>
                              {onToggleBookmark && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onToggleBookmark({ type: 'club', id: c.name, label: c.name, sub: c.league });
                                  }}
                                  className={`rounded px-1 py-0.5 text-[11px] transition-colors ${
                                    bookmarks.some((b) => b.type === 'club' && b.id === c.name)
                                      ? 'bg-amber-400/20 text-amber-300 font-bold'
                                      : 'text-slate-500 hover:text-slate-300'
                                  }`}
                                  title={bookmarks.some((b) => b.type === 'club' && b.id === c.name) ? 'Remove bookmark' : 'Bookmark club'}
                                >
                                  <StudioIcon
                                    name="star"
                                    size="xs"
                                    muted={!bookmarks.some((b) => b.type === 'club' && b.id === c.name)}
                                    alt={bookmarks.some((b) => b.type === 'club' && b.id === c.name) ? 'Bookmarked' : 'Bookmark club'}
                                  />
                                </button>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-1 text-[11px] text-slate-500">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onInspect({ kind: 'league', code: c.league });
                                }}
                                className="font-mono text-slate-400 hover:text-amber-400 hover:underline"
                              >
                                {c.league} · T{c.leagueTier}
                              </button>
                              {getLeagueNationName(c.league) && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onInspect({
                                      kind: 'nation',
                                      name: getLeagueNationName(c.league)!,
                                    });
                                  }}
                                  className="inline-flex items-center hover:text-amber-400"
                                  title={getLeagueNationName(c.league)!}
                                >
                                  <NationFlag nation={getLeagueNationName(c.league)!} size="xs" />
                                </button>
                              )}
                              <span>
                                · {c.squadCount} players · {c.stadium}
                                {c.hasAbandonedFacility && (
                                  <span className="text-rose-400"> · Abandoned fac.</span>
                                )}
                              </span>
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onInspect({
                              kind: 'manager',
                              name: c.manager,
                              club: c.name,
                              league: c.league,
                              status: 'active',
                            });
                          }}
                          className="text-slate-200 hover:text-amber-400 hover:underline text-left"
                        >
                          {c.manager}
                        </button>
                        <div className="text-[11px] text-slate-400">{c.style} · {c.boardCulture}</div>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-slate-300 whitespace-nowrap">
                        {c.formations}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                        {c.leaguePos <= 16 ? c.leaguePos : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-amber-400">
                        {c.reputation.toFixed(1)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-100">
                        {c.avgOvr.toFixed(1)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-emerald-400">
                        {c.top11Ovr.toFixed(1)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                        {formatMarketValue(c.squadValue)}
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right font-mono tabular-nums ${
                          c.balance >= 0 ? 'text-slate-100' : 'text-red-400'
                        }`}
                      >
                        {c.balance >= 0
                          ? `$${c.balance.toFixed(1)}M`
                          : `-$${Math.abs(c.balance).toFixed(1)}M`}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                        ${c.weeklyWageBill.toLocaleString()}K
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right font-mono tabular-nums ${
                          c.netProfitLoss >= 0 ? 'text-emerald-400' : 'text-red-400'
                        }`}
                      >
                        {c.netProfitLoss >= 0
                          ? `+$${c.netProfitLoss.toFixed(1)}M`
                          : `-$${Math.abs(c.netProfitLoss).toFixed(1)}M`}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-amber-300">
                        ${c.transferSpend.toFixed(1)}M
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                        {c.morale.toFixed(1)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                        {c.academy}/100
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-sky-300">
                        {c.scouting}/100
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-400">
                        {c.capacity.toLocaleString()}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-amber-400">
                        {c.trophiesTotal}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <PaginationBar
            noun="clubs"
            total={filteredClubs.length}
            safePage={safePage}
            totalPages={totalPages}
            onPageChange={setPage}
          />
        </div>
      )}

      {/* MANAGERS TABLE */}
      {mode === 'managers' && (
        <div className="overflow-hidden rounded-lg border border-white/10 bg-[#121824]">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 bg-white/[0.02]">
                  <th className="px-4 py-2.5 font-medium text-slate-400">Manager</th>
                  <th className="px-3 py-2.5 font-medium text-slate-400">Status &amp; Assignment</th>
                  <th className="px-3 py-2.5 font-medium text-slate-400">Style &amp; DNA</th>
                  <ManagerSortHeader label="Age" k="age" />
                  <ManagerSortHeader label="Rating" k="rating" />
                  <ManagerSortHeader label="Adapt" k="adaptability" />
                  <ManagerSortHeader label="Wage/wk" k="wage" />
                  <ManagerSortHeader label="Conf." k="confidence" />
                  <ManagerSortHeader label="Tenure" k="tenure" />
                  <ManagerSortHeader label="Win %" k="win_pct" />
                  <ManagerSortHeader label="Trophies" k="trophies" extraClass="px-4" />
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {pagedManagers.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="px-4 py-10 text-center text-xs text-slate-400">
                      No managers matched the current filters. Try clearing Status, Style, or Min Rating.
                    </td>
                  </tr>
                ) : (
                  pagedManagers.map((m) => {
                    const statusBadge =
                      m.status === 'active'
                        ? { lbl: 'Active', cls: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300' }
                        : m.status === 'pool'
                        ? { lbl: 'Free Agent', cls: 'border-sky-500/35 bg-sky-500/15 text-sky-300' }
                        : { lbl: `Ret. ${m.retiredYear || ''}`, cls: 'border-amber-500/35 bg-amber-500/15 text-amber-300' };
                    return (
                      <tr
                        key={m.key}
                        onClick={() =>
                          onInspect({
                            kind: 'manager',
                            id: m.id || undefined,
                            name: m.name,
                            club: m.status === 'active' ? m.club : undefined,
                            league: m.status === 'active' ? m.league : undefined,
                            status: m.status,
                          })
                        }
                        className="cursor-pointer hover:bg-white/[0.04] transition-colors"
                      >
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2">
                            <NationFlag nation={m.nationality} size="xs" />
                            <div>
                              <div className="font-semibold text-slate-100">{m.name}</div>
                              <div className="text-[11px] text-slate-400">{m.nationality}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${statusBadge.cls}`}>
                              {statusBadge.lbl}
                            </span>
                            {m.status === 'active' ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onInspect({ kind: 'club', name: m.club, league: m.league });
                                }}
                                className="font-medium text-amber-300 hover:underline"
                              >
                                {m.club}
                              </button>
                            ) : (
                              <span className="text-slate-300">{m.club}</span>
                            )}
                          </div>
                          {m.status === 'active' && (
                            <div className="text-[11px] font-mono text-slate-500">
                              {m.league} · {m.contractYears}y contract left
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="text-slate-200">{m.preferredStyle}</div>
                          <div className="text-[11px] text-slate-400">{m.dnaStyle}</div>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                          {m.age}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono font-bold tabular-nums text-amber-400">
                          {m.rating}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                          {m.adaptability}/20
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-emerald-400">
                          {m.status === 'retired' ? '—' : `$${m.weeklyWage}K`}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                          {m.status === 'active' ? (
                            <span
                              className={
                                m.boardConfidence >= 72
                                  ? 'text-emerald-400'
                                  : m.boardConfidence >= 48
                                  ? 'text-amber-300'
                                  : 'text-rose-400'
                              }
                            >
                              {m.boardConfidence}/100
                            </span>
                          ) : (
                            <span className="text-slate-500">—</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                          {m.status === 'active' ? `${m.yearsAtClub}y` : `${m.seasons}s`}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-200">
                          {m.matches > 0 ? `${m.winPct.toFixed(1)}%` : '—'}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-amber-400">
                          {m.trophiesTotal}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <PaginationBar
            noun="managers"
            total={filteredManagers.length}
            safePage={safePage}
            totalPages={totalPages}
            onPageChange={setPage}
          />
        </div>
      )}

      {/* NATIONAL TEAMS TABLE */}
      {mode === 'nations' && (
        <div className="overflow-hidden rounded-lg border border-white/10 bg-[#121824]">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 bg-white/[0.02]">
                  <NationSortHeader label="Rank" k="world_rank" align="left" extraClass="px-4" />
                  <th className="px-3 py-2.5 font-medium text-slate-400">National Team</th>
                  <th className="px-3 py-2.5 font-medium text-slate-400">Confederation</th>
                  <th className="px-3 py-2.5 font-medium text-slate-400">Domestic League</th>
                  <th className="px-3 py-2.5 font-medium text-slate-400">Manager &amp; Style</th>
                  <NationSortHeader label="Elo Pts" k="ranking_points" />
                  <NationSortHeader label="Eligible Pool" k="pool_count" />
                  <NationSortHeader label="WC" k="wc_titles" />
                  <th className="px-3 py-2.5 text-right font-medium text-slate-400">ENL / AWL</th>
                  <NationSortHeader label="Total Titles" k="total_titles" />
                  <NationSortHeader label="Morale" k="morale" extraClass="px-4" />
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {pagedNations.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="px-4 py-10 text-center text-xs text-slate-400">
                      No national teams matched the current search or confederation filter.
                    </td>
                  </tr>
                ) : (
                  pagedNations.map((n) => (
                    <tr
                      key={n.name}
                      onClick={() => onInspect({ kind: 'nation', name: n.name })}
                      className="cursor-pointer hover:bg-white/[0.04] transition-colors"
                    >
                      <td className="px-4 py-2.5 font-mono font-bold tabular-nums text-amber-400">
                        #{n.worldRank}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="h-3 w-3 shrink-0 rounded-sm border border-white/20"
                            style={{
                              background: `linear-gradient(135deg, ${n.colors.primary} 50%, ${n.colors.secondary} 50%)`,
                            }}
                            aria-hidden="true"
                          />
                          <div>
                            <div className="flex items-center gap-1.5 font-semibold text-slate-100">
                              <NationFlag nation={n.name} size="sm" />
                              <span>{n.name}</span>
                            </div>
                            <div className="font-mono text-[11px] text-slate-500">
                              {n.code} · {n.formation}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-slate-300">
                        <span>{n.confederation}</span>
                        {n.confederation === 'Europe' ? (
                          <span className="ml-1.5 rounded border border-sky-400/30 bg-sky-500/10 px-1.5 py-0.5 font-mono text-[10px] text-sky-300">
                            ENL {n.enlDivision || 'B'}
                          </span>
                        ) : (
                          <span
                            title="Allover World League"
                            className="ml-1.5 rounded border border-emerald-400/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300"
                          >
                            AWL
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 font-mono">
                        {n.domesticLeague ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onInspect({ kind: 'league', code: n.domesticLeague! });
                            }}
                            className="text-sky-300 hover:text-amber-400 hover:underline"
                          >
                            {n.domesticLeague} (+4)
                          </button>
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="text-slate-200">{n.manager}</div>
                        <div className="text-[11px] text-slate-400">{n.style}</div>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-100">
                        {n.rankingPoints.toFixed(1)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                        {n.poolCount}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold tabular-nums text-amber-400">
                        {n.wcTitles > 0 ? n.wcTitles : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-sky-300">
                        {n.enlTitles + n.awlTitles > 0 ? n.enlTitles + n.awlTitles : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-emerald-400">
                        {n.totalTitles}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-300">
                        {n.morale.toFixed(1)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <PaginationBar
            noun="nations"
            total={filteredNations.length}
            safePage={safePage}
            totalPages={totalPages}
            onPageChange={setPage}
          />
        </div>
      )}

      {/* MATCHES TABLE */}
      {mode === 'matches' && (
        <>
          {!matchesDb ? (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-white/10 bg-[#121824] px-5 py-6">
              <div>
                <div className="text-sm font-semibold text-slate-200">
                  No match database loaded for Season {state.meta.year}
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  Simulate a season in the app or attach{' '}
                  <code className="font-mono text-slate-200">db_matches_{state.meta.year}.json</code>{' '}
                  from Colab to search, filter, and inspect every league, Champions Cup, and Club World Cup fixture.
                </p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-white/15 bg-white/[0.06] px-3.5 py-2 text-xs font-medium text-slate-100 hover:bg-white/[0.1] whitespace-nowrap shrink-0">
                <Upload className="h-3.5 w-3.5" />
                Attach db_matches_{state.meta.year}.json
                <input
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) onAttachMatchesFile(f);
                  }}
                />
              </label>
            </div>
          ) : (
            <div className="overflow-hidden rounded-lg border border-white/10 bg-[#121824]">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 bg-white/[0.02]">
                      <MatchSortHeader label="Competition · Stage" k="order" align="left" />
                      <th className="px-2.5 py-2.5 font-medium text-slate-400">Wk</th>
                      <th className="px-3 py-2.5 text-right font-medium text-slate-400">Home</th>
                      <th className="px-3 py-2.5 text-center font-medium text-slate-400">Score</th>
                      <th className="px-3 py-2.5 font-medium text-slate-400">Away</th>
                      <MatchSortHeader label="Goals" k="total_goals" />
                      <MatchSortHeader label="Margin" k="margin" />
                      <MatchSortHeader label="Poss" k="home_poss" />
                      <MatchSortHeader label="Shots (SoT)" k="total_shots" />
                      <MatchSortHeader label="xG" k="total_xg" />
                      <th className="px-4 py-2.5 font-medium text-slate-400">MOTM &amp; Highlights</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {pagedMatches.length === 0 ? (
                      <tr>
                        <td colSpan={11} className="px-4 py-10 text-center text-xs text-slate-400">
                          No matches matched the current filters. Try clearing Stage, Outcome, or Min Goals.
                        </td>
                      </tr>
                    ) : (
                      pagedMatches.map((m) => (
                        <tr
                          key={m.key}
                          onClick={() =>
                            onInspect({
                              kind: 'match',
                              match: m.match,
                              title: `${m.competitionLabel} · ${m.stage}`,
                              subtitle: m.motm ? `MOTM: ${m.motm}` : undefined,
                            })
                          }
                          className="cursor-pointer hover:bg-white/[0.04] transition-colors"
                        >
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            <span
                              className={`font-mono font-semibold ${
                                m.competition === 'champions' || m.competition === 'world_cup'
                                  ? 'text-amber-400'
                                  : m.competition === 'domestic_cup'
                                  ? 'text-amber-300'
                                  : m.competition === 'second_champions'
                                  ? 'text-sky-300'
                                  : m.competition === 'cup' || m.competition === 'allover_league'
                                  ? 'text-emerald-400'
                                  : m.competition === 'custom'
                                  ? 'text-violet-400'
                                  : 'text-sky-400'
                              }`}
                            >
                              {m.competitionLabel}
                              {m.competition === 'league' && m.leagueCode
                                ? ` · T${getLeagueTier(m.leagueCode, state.players?.[m.leagueCode])}`
                                : ''}
                            </span>
                            <span className="mx-1.5 text-slate-600">·</span>
                            <span className="text-slate-300">{m.stage}</span>
                          </td>
                          <td className="px-2.5 py-2.5 whitespace-nowrap font-mono text-[11px] font-semibold text-amber-300 tabular-nums">
                            {formatWeekTag(m.calWeek)}
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            {(() => {
                              const homeIsNation = m.isInternational || isNationalTeamName(m.home, state);
                              return (
                                <>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      if (homeIsNation) {
                                        onInspect({ kind: 'nation', name: m.home });
                                      } else {
                                        onInspect({
                                          kind: 'club',
                                          name: m.home,
                                          league: m.homeLeague || undefined,
                                        });
                                      }
                                    }}
                                    className={`inline-flex items-center gap-1.5 hover:text-amber-400 hover:underline ${
                                      m.hg > m.ag || m.winner === m.home
                                        ? 'font-semibold text-slate-100'
                                        : 'text-slate-300'
                                    }`}
                                  >
                                    {homeIsNation && <NationFlag nation={m.home} size="xs" />}
                                    <span>{m.home}</span>
                                  </button>
                                  {m.competition !== 'league' && m.homeLeague && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onInspect({ kind: 'league', code: m.homeLeague! });
                                      }}
                                      className="ml-1.5 font-mono text-[11px] text-slate-500 hover:text-amber-400 hover:underline"
                                    >
                                      {m.homeLeague}·T{getLeagueTier(m.homeLeague, state.players?.[m.homeLeague])}
                                    </button>
                                  )}
                                </>
                              );
                            })()}
                          </td>
                          <td className="px-3 py-2.5 text-center whitespace-nowrap">
                            <span className="inline-block rounded border border-white/10 bg-[#0B0F17] px-2.5 py-0.5 font-mono font-bold text-amber-400 tabular-nums">
                              {m.score}
                            </span>
                            {m.pens && (
                              <div className="mt-0.5 font-mono text-[10px] text-slate-400 tabular-nums">
                                ({m.pens.H}–{m.pens.A} P)
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2.5">
                            {(() => {
                              const awayIsNation = m.isInternational || isNationalTeamName(m.away, state);
                              return (
                                <>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      if (awayIsNation) {
                                        onInspect({ kind: 'nation', name: m.away });
                                      } else {
                                        onInspect({
                                          kind: 'club',
                                          name: m.away,
                                          league: m.awayLeague || undefined,
                                        });
                                      }
                                    }}
                                    className={`inline-flex items-center gap-1.5 hover:text-amber-400 hover:underline ${
                                      m.ag > m.hg || m.winner === m.away
                                        ? 'font-semibold text-slate-100'
                                        : 'text-slate-300'
                                    }`}
                                  >
                                    {awayIsNation && <NationFlag nation={m.away} size="xs" />}
                                    <span>{m.away}</span>
                                  </button>
                                  {m.competition !== 'league' && m.awayLeague && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onInspect({ kind: 'league', code: m.awayLeague! });
                                      }}
                                      className="ml-1.5 font-mono text-[11px] text-slate-500 hover:text-amber-400 hover:underline"
                                    >
                                      {m.awayLeague}·T{getLeagueTier(m.awayLeague, state.players?.[m.awayLeague])}
                                    </button>
                                  )}
                                </>
                              );
                            })()}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-200">
                            {m.totalGoals}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-400">
                            {m.margin}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300 whitespace-nowrap">
                            {m.hasTelemetry ? `${m.homePoss}%–${m.awayPoss}%` : '—'}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300 whitespace-nowrap">
                            {m.hasTelemetry
                              ? `${m.match.shots[0]}(${m.match.sot[0]}) – ${m.match.shots[1]}(${m.match.sot[1]})`
                              : '—'}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-emerald-400 whitespace-nowrap">
                            {m.hasTelemetry
                              ? `${m.match.xg[0].toFixed(2)} – ${m.match.xg[1].toFixed(2)}`
                              : '—'}
                          </td>
                          <td className="px-4 py-2.5 text-xs text-slate-300">
                            <div className="flex flex-wrap items-center gap-x-1.5">
                              {m.motm ? (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onInspect({ kind: 'player', name: m.motm! });
                                  }}
                                  className="font-medium text-amber-400 hover:underline"
                                >
                                  {m.motm}
                                </button>
                              ) : (
                                <span className="text-slate-500">—</span>
                              )}
                              {m.hasHattrick && (
                                <span className="text-[11px] font-medium text-emerald-400">
                                  · Hat-trick
                                </span>
                              )}
                              {m.redCards > 0 && (
                                <span className="text-[11px] font-medium text-red-400">
                                  · {m.redCards} Red
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              <PaginationBar
                noun="matches"
                total={filteredMatches.length}
                safePage={safePage}
                totalPages={totalPages}
                onPageChange={setPage}
              />
            </div>
          )}
        </>
      )}

      {/* LIVE WORLD CLUB RANKINGS */}
      {mode === 'world_rankings' && (
        <div className="overflow-hidden rounded-lg border border-white/10 bg-[#121824]">
          <div className="border-b border-white/10 px-5 py-3.5">
            <h2 className="font-display text-base font-semibold text-slate-100">
              Live Worldwide Club Power Rankings — Season {state.meta.year}
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Ranked dynamically by Top-11 OVR, squad depth, club reputation, current morale, domestic league standing, and major silverware.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 bg-white/[0.02] text-slate-400">
                  <th className="px-4 py-2.5 font-medium">World #</th>
                  <th className="px-3 py-2.5 font-medium">Club</th>
                  <th className="px-3 py-2.5 font-medium">League · Pos</th>
                  <th className="px-3 py-2.5 font-medium">Manager &amp; Style</th>
                  <th className="px-3 py-2.5 text-right font-medium text-amber-400">Power</th>
                  <th className="px-3 py-2.5 text-right font-medium">Rep</th>
                  <th className="px-3 py-2.5 text-right font-medium">Top 11</th>
                  <th className="px-3 py-2.5 text-right font-medium">Avg OVR</th>
                  <th className="px-3 py-2.5 text-right font-medium">Morale</th>
                  <th className="px-3 py-2.5 text-right font-medium">Squad Value</th>
                  <th className="px-4 py-2.5 text-right font-medium">Trophies</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {pagedWorldRankings.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="px-4 py-10 text-center text-xs text-slate-400">
                      No clubs matched the current filter.
                    </td>
                  </tr>
                ) : (
                  pagedWorldRankings.map((c) => (
                    <tr
                      key={`${c.league}_${c.name}`}
                      onClick={() => onInspect({ kind: 'club', name: c.name, league: c.league })}
                      className="cursor-pointer hover:bg-white/[0.04] transition-colors"
                    >
                      <td className="px-4 py-2.5 font-mono font-bold tabular-nums text-amber-400">
                        #{c.rank}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="h-3 w-3 shrink-0 rounded-sm border border-white/20"
                            style={{
                              background: `linear-gradient(135deg, ${c.colors.primary} 50%, ${c.colors.secondary} 50%)`,
                            }}
                            aria-hidden="true"
                          />
                          <span className="font-semibold text-slate-100">{c.name}</span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-slate-300 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onInspect({ kind: 'league', code: c.league });
                          }}
                          className="hover:text-amber-400 hover:underline"
                        >
                          {c.league} · T{getLeagueTier(c.league, state.players?.[c.league])}
                        </button>
                        {getLeagueNationName(c.league) && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onInspect({ kind: 'nation', name: getLeagueNationName(c.league)! });
                            }}
                            className="ml-1 inline-flex items-center hover:opacity-80"
                            title={getLeagueNationName(c.league)!}
                          >
                            <NationFlag nation={getLeagueNationName(c.league)!} size="xs" />
                          </button>
                        )}
                        {c.leaguePos <= 20 ? ` · #${c.leaguePos}` : ''}
                      </td>
                      <td className="px-3 py-2.5 text-slate-300">
                        {c.manager} <span className="text-slate-500">· {c.style}</span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold tabular-nums text-amber-400">
                        {c.powerScore.toFixed(1)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-200">
                        {c.reputation.toFixed(1)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-emerald-400">
                        {c.top11Ovr.toFixed(1)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                        {c.avgOvr.toFixed(1)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                        {c.morale.toFixed(1)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                        {formatMarketValue(c.squadValue)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-amber-300">
                        {c.trophiesTotal}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <PaginationBar
            noun="clubs"
            total={filteredWorldRankings.length}
            safePage={safePage}
            totalPages={totalPages}
            onPageChange={setPage}
          />
        </div>
      )}

      {/* POSITIONAL RANKINGS (NOW & ALL-TIME) */}
      {mode === 'positional_ranks' && (() => {
        const isGkRank = posRankPos === 'GK';
        const isCbRank = posRankPos === 'CB';
        const isDefMidRank = ['LB', 'RB', 'LWB', 'RWB', 'CDM'].includes(posRankPos);
        const isPlaymakerRank = ['CM', 'CAM', 'LM', 'RM'].includes(posRankPos);
        const isAllRank = posRankPos === 'ALL';

        const colHeaders = isGkRank
          ? ['CS', 'Saves', posRankMode === 'now' ? 'Sv%' : 'CS%']
          : isCbRank
          ? ['CS', 'CS%', 'MOTM']
          : isDefMidRank
          ? ['CS', 'A', posRankMode === 'now' ? 'KP' : 'MOTM']
          : isPlaymakerRank
          ? ['A', posRankMode === 'now' ? 'KP' : 'MOTM', 'G']
          : isAllRank
          ? ['Primary', 'Secondary', 'MOTM']
          : ['G', 'A', 'MOTM'];

        return (
        <div className="overflow-hidden rounded-lg border border-white/10 bg-[#121824]">
          <div className="border-b border-white/10 px-5 py-3.5">
            <h2 className="font-display text-base font-semibold text-slate-100">
              {posRankPos === 'ALL' ? 'Global' : posRankPos} Positional Rankings —{' '}
              {posRankMode === 'now' ? `Right Now (${state.meta.year})` : 'All-Time Greatest (Active + Retired)'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              {isGkRank
                ? posRankMode === 'now'
                  ? 'Goalkeepers ranked by current OVR, match rating, clean sheets, saves, and save percentage.'
                  : 'Goalkeepers ranked all-time by Peak OVR, clean sheets, saves, longevity, and major honors.'
                : isCbRank
                ? posRankMode === 'now'
                  ? 'Center backs ranked by current OVR, match rating, clean sheets, and defensive MOTM performances.'
                  : 'Center backs ranked all-time by Peak OVR, career clean sheets, MOTM honors, and major trophies.'
                : posRankMode === 'now'
                ? 'Active players ranked by current OVR, match rating, and role-specific current-season contributions.'
                : 'Active and retired players ranked by Peak OVR, role-adjusted career output, Champions Cup titles, and Ballon d’Or wins.'}
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 bg-white/[0.02] text-slate-400">
                  <th className="px-4 py-2.5 font-medium">#</th>
                  <th className="px-3 py-2.5 font-medium">Player</th>
                  <th className="px-3 py-2.5 font-medium">Club · League</th>
                  <th className="px-3 py-2.5 font-medium">Pos</th>
                  <th className="px-3 py-2.5 text-right font-medium">
                    {posRankMode === 'now' ? 'OVR' : 'Ret/Cur OVR'}
                  </th>
                  <th className="px-3 py-2.5 text-right font-medium text-amber-400">Peak OVR</th>
                  <th className="px-3 py-2.5 text-right font-medium">
                    {posRankMode === 'now' ? 'Ssn Apps' : 'Career Apps'}
                  </th>
                  {colHeaders.map((h) => (
                    <th key={h} className="px-3 py-2.5 text-right font-medium">
                      {h}
                    </th>
                  ))}
                  <th className="px-3 py-2.5 text-right font-medium">Avg</th>
                  <th className="px-3 py-2.5 text-right font-medium">BdO / ChCup</th>
                  <th className="px-4 py-2.5 text-right font-medium text-amber-400">Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {pagedPositionalRankings.length === 0 ? (
                  <tr>
                    <td colSpan={13} className="px-4 py-10 text-center text-xs text-slate-400">
                      No ranked players match the current position or filter.
                    </td>
                  </tr>
                ) : (
                  pagedPositionalRankings.map((r) => {
                    const csPct = r.apps > 0 ? `${Math.round((r.cleanSheets / r.apps) * 100)}%` : '—';
                    const svPct =
                      r.saves + r.goalsConceded > 0
                        ? `${((r.saves / (r.saves + r.goalsConceded)) * 100).toFixed(1)}%`
                        : '—';

                    let c1: string | number = r.goals;
                    let c2: string | number = r.assists;
                    let c3: string | number = r.motm;
                    let c1Color = 'text-slate-200';

                    if (isGkRank) {
                      c1 = r.cleanSheets;
                      c2 = r.saves;
                      c3 = posRankMode === 'now' ? svPct : csPct;
                      c1Color = 'text-sky-300';
                    } else if (isCbRank) {
                      c1 = r.cleanSheets;
                      c2 = csPct;
                      c3 = r.motm;
                      c1Color = 'text-sky-300';
                    } else if (isDefMidRank) {
                      c1 = r.cleanSheets;
                      c2 = r.assists;
                      c3 = posRankMode === 'now' ? r.keyPasses : r.motm;
                      c1Color = 'text-sky-300';
                    } else if (isPlaymakerRank) {
                      c1 = r.assists;
                      c2 = posRankMode === 'now' ? r.keyPasses : r.motm;
                      c3 = r.goals;
                      c1Color = 'text-sky-300';
                    } else if (isAllRank) {
                      if (r.position === 'GK') {
                        c1 = `${r.cleanSheets} CS`;
                        c2 = `${r.saves} Sv`;
                        c1Color = 'text-sky-300';
                      } else if (['CB', 'LB', 'RB', 'LWB', 'RWB', 'CDM'].includes(r.position)) {
                        c1 = `${r.cleanSheets} CS`;
                        c2 = r.position === 'CB' ? `${r.goals}G/${r.assists}A` : `${r.assists} A`;
                        c1Color = 'text-sky-300';
                      } else {
                        c1 = `${r.goals} G`;
                        c2 = `${r.assists} A`;
                      }
                      c3 = r.motm;
                    }

                    return (
                    <tr
                      key={`${r.status}_${r.id}_${r.name}`}
                      onClick={() =>
                        onInspect({
                          kind: 'player',
                          name: r.name,
                          club: r.club,
                          league: r.league,
                          retired: r.status === 'retired',
                          id: r.id,
                        })
                      }
                      className="cursor-pointer hover:bg-white/[0.04] transition-colors"
                    >
                      <td className="px-4 py-2.5 font-mono font-bold tabular-nums text-amber-400">
                        #{r.rank}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-slate-100">
                          {r.name}
                          {r.status === 'retired' && (
                            <span className="ml-2 text-[11px] font-normal text-slate-400">
                              Retired {r.retiredYear}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 tabular-nums">
                          {r.age}yo
                          {r.peakYear ? ` · Peak in ${r.peakYear}` : ''}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-slate-300">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onInspect({ kind: 'club', name: r.club, league: r.league });
                          }}
                          className="hover:text-amber-400 hover:underline"
                        >
                          {r.club}
                        </button>{' '}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onInspect({ kind: 'league', code: r.league });
                          }}
                          className="font-mono text-[11px] text-slate-500 hover:text-amber-400 hover:underline"
                        >
                          {r.league} · T{getLeagueTier(r.league, state.players?.[r.league])}
                        </button>
                      </td>
                      <td className="px-3 py-2.5 font-mono font-semibold text-slate-100">{r.position}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-200">
                        {r.currentOvr}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold tabular-nums text-amber-400">
                        {r.peakOvr}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                        {r.apps}
                      </td>
                      <td className={`px-3 py-2.5 text-right font-mono tabular-nums ${c1Color}`}>
                        {c1}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                        {c2}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                        {c3}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-emerald-400">
                        {r.avgRating > 0 ? r.avgRating.toFixed(2) : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                        {r.bdorWins > 0 || r.chCupWins > 0 ? `${r.bdorWins} / ${r.chCupWins}` : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums text-amber-300">
                        {r.score.toFixed(1)}
                      </td>
                    </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <PaginationBar
            noun="players"
            total={filteredPositionalRankings.length}
            safePage={safePage}
            totalPages={totalPages}
            onPageChange={setPage}
          />
        </div>
        );
      })()}

      {/* HEAD-TO-HEAD EXPLORER */}
      {mode === 'h2h' && (
        <H2HExplorer
          state={state}
          matchesDb={matchesDb}
          digest={digest}
          saveId={saveId}
          years={years}
          initialH2H={initialH2H}
          onInspect={onInspect}
        />
      )}

      {/* BOOKMARKS & SHORTLIST VIEW */}
      {mode === 'bookmarks_shortlist' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-white/10 bg-[#121824] p-6 shadow-xl">
            <h3 className="flex items-center gap-2 font-display text-base font-semibold text-slate-100">
              <StudioIcon name="star" size="sm" alt="Saved Bookmarks" />
              <span>Saved Bookmarks</span>
            </h3>
            <p className="mt-1 text-xs text-slate-400">Quick-access bookmarks for your favorite clubs, leagues, nations, and players.</p>
            {(!bookmarks || bookmarks.length === 0) ? (
              <div className="mt-4 rounded-lg border border-dashed border-white/10 p-8 text-center text-xs text-slate-400">
                No bookmarks saved yet. Click the bookmark/star icon on any club, league, nation, or player profile to pin them here.
              </div>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {bookmarks.map((b) => (
                  <div key={`${b.type}-${b.id}`} className="flex items-center justify-between rounded-lg border border-white/10 bg-[#0B0F17] p-3 transition-colors hover:border-amber-400/40">
                    <div className="truncate">
                      <span className="inline-block rounded bg-amber-400/10 px-1.5 py-0.5 font-mono text-[10px] uppercase text-amber-400 mr-2">{b.type}</span>
                      <span className="font-medium text-slate-200">{b.label}</span>
                      {b.sub && <p className="text-[11px] text-slate-400">{b.sub}</p>}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          if (b.type === 'club') onInspect({ kind: 'club', name: b.id, league: b.sub });
                          else if (b.type === 'league') onInspect({ kind: 'league', code: b.id });
                          else if (b.type === 'nation') onInspect({ kind: 'nation', name: b.id });
                          else if (b.type === 'player') onInspect({ kind: 'player', name: b.id });
                        }}
                        className="rounded px-2 py-1 text-xs font-semibold bg-amber-400/20 text-amber-300 hover:bg-amber-400/30"
                      >
                        View
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleBookmark?.(b)}
                        className="rounded p-1 text-slate-400 hover:text-red-400"
                        title="Remove bookmark"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-white/10 bg-[#121824] p-6 shadow-xl">
            <h3 className="flex items-center gap-2 font-display text-base font-semibold text-slate-100">
              <StudioIcon name="shortlist" size="sm" alt="Transfer Shortlist" />
              <span>Transfer Shortlist</span>
            </h3>
            <p className="mt-1 text-xs text-slate-400">Players you are actively tracking across the season.</p>
            {(!shortlist || shortlist.length === 0) ? (
              <div className="mt-4 rounded-lg border border-dashed border-white/10 p-8 text-center text-xs text-slate-400">
                Your shortlist is empty. Add players to your shortlist from any player profile or database table.
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/10 text-slate-400">
                    <tr>
                      <th className="py-2.5 px-3">Player</th>
                      <th className="py-2.5 px-3">Pos</th>
                      <th className="py-2.5 px-3">Club / League</th>
                      <th className="py-2.5 px-3">Age</th>
                      <th className="py-2.5 px-3">OVR / Pot</th>
                      <th className="py-2.5 px-3">Value</th>
                      <th className="py-2.5 px-3">Season Stats</th>
                      <th className="py-2.5 px-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {shortlist.map((sNameOrId) => {
                      const foundRow = allPlayers.find((p) => p.id === sNameOrId || p.name === sNameOrId);
                      if (!foundRow) {
                        return (
                          <tr key={sNameOrId}>
                            <td colSpan={8} className="py-3 px-3 text-slate-500 italic">Player &quot;{sNameOrId}&quot; not found in active world.</td>
                          </tr>
                        );
                      }
                      return (
                        <tr key={foundRow.key} className="hover:bg-white/[0.03]">
                          <td className="py-3 px-3 font-semibold text-slate-100">{foundRow.name}</td>
                          <td className="py-3 px-3 font-mono text-amber-400">{foundRow.position}</td>
                          <td className="py-3 px-3 text-slate-300">{foundRow.club} ({foundRow.league})</td>
                          <td className="py-3 px-3 font-mono text-slate-300">{foundRow.age}</td>
                          <td className="py-3 px-3 font-mono">
                            <span className="font-bold text-amber-400">{foundRow.overall}</span>
                            <span className="text-slate-500"> / {foundRow.potential}</span>
                          </td>
                          <td
                            className="py-3 px-3 font-mono tabular-nums text-emerald-400"
                            title={foundRow.valuationSignal?.tooltip}
                          >
                            <div>{formatMarketValue(foundRow.marketValue)}</div>
                            {foundRow.valuationSignal?.shortTag && (
                              <div className={`inline-flex items-center gap-1 text-[10px] font-semibold ${foundRow.valuationSignal.textClass}`}>
                                {foundRow.valuationSignal.isExpiringBargain ? (
                                  <Tag className="h-2.5 w-2.5 shrink-0" />
                                ) : foundRow.valuationSignal.isFormSurge ? (
                                  <TrendingUp className="h-2.5 w-2.5 shrink-0" />
                                ) : foundRow.valuationSignal.isFormSlump ? (
                                  <TrendingDown className="h-2.5 w-2.5 shrink-0" />
                                ) : (
                                  <Lock className="h-2.5 w-2.5 shrink-0" />
                                )}
                                <span>{foundRow.valuationSignal.shortTag}</span>
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 font-mono text-slate-300">{foundRow.seasonGoals}G {foundRow.seasonAssists}A ({foundRow.seasonApps} apps)</td>
                          <td className="py-3 px-3 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => onInspect({ kind: 'player', name: foundRow.name, id: foundRow.id })}
                                className="rounded px-2.5 py-1 text-xs font-semibold bg-amber-400/20 text-amber-300 hover:bg-amber-400/30"
                              >
                                Profile
                              </button>
                              <button
                                type="button"
                                onClick={() => onToggleShortlist?.(foundRow.id || foundRow.name)}
                                className="rounded px-2 py-1 text-xs text-red-400 hover:bg-red-500/10"
                              >
                                Remove
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function PaginationBar({
  noun,
  total,
  safePage,
  totalPages,
  onPageChange,
}: {
  noun: string;
  total: number;
  safePage: number;
  totalPages: number;
  onPageChange: (updater: number | ((p: number) => number)) => void;
}) {
  return (
    <div className="flex items-center justify-between border-t border-white/10 px-4 py-3 text-xs text-slate-400">
      <span className="tabular-nums">
        Showing {total === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1}–
        {Math.min(safePage * PAGE_SIZE, total)} of {total.toLocaleString()} {noun}
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange((p) => Math.max(1, p - 1))}
          className="rounded border border-white/10 px-2.5 py-1 text-slate-200 hover:bg-white/[0.06] disabled:opacity-40 whitespace-nowrap"
        >
          Prev
        </button>
        <span className="font-mono tabular-nums">
          {safePage} / {totalPages}
        </span>
        <button
          type="button"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange((p) => Math.min(totalPages, p + 1))}
          className="rounded border border-white/10 px-2.5 py-1 text-slate-200 hover:bg-white/[0.06] disabled:opacity-40 whitespace-nowrap"
        >
          Next
        </button>
      </div>
    </div>
  );
}
