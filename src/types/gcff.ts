export type Position =
  | 'GK'
  | 'CB'
  | 'LB'
  | 'RB'
  | 'CDM'
  | 'CM'
  | 'CAM'
  | 'LM'
  | 'RM'
  | 'LW'
  | 'RW'
  | 'ST';

export type SquadRole =
  | 'Generational'
  | 'Star'
  | 'Important'
  | 'Starting'
  | 'Squad'
  | 'Fringe';

export interface PlayerAttributes {
  Finishing: number;
  Longshots: number;
  Dribbling: number;
  Technique: number;
  Flair: number;
  Composure: number;
  Aggression: number;
  Tackling: number;
  Pace: number;
  Acceleration: number;
  Stamina: number;
  Goalkeeping: number;
  Punching_Tendency: number;
  Rushing_Out_Tendency: number;
  Jumping_Reach: number;
  Heading: number;
  Vision: number;
  Crossing: number;
  Passing: number;
  Tempo: number;
  Positioning: number;
  Workrate: number;
  Off_the_Ball: number;
  Reflexes: number;
  Moral: number;
  [key: string]: number;
}

export interface CompetitionStats {
  apps: number;
  starts?: number;
  sub_apps?: number;
  minutes: number;
  goals: number;
  assists: number;
  shots?: number;
  key_passes?: number;
  yellow_cards?: number;
  red_cards?: number;
  saves?: number;
  clean_sheets?: number;
  goals_conceded?: number;
  motm: number;
  rating_sum?: number;
  rating_count?: number;
  xg?: number;
}

export type RetirementReason =
  | 'NATURAL_AGE'
  | 'VETERAN_LONGEVITY'
  | 'CAREER_ENDING_INJURY'
  | 'EARLY_PHYSICAL_DECLINE'
  | 'LACK_OF_PLAYING_TIME'
  | 'LOSS_OF_MOTIVATION';

export interface InjuryLogEntry {
  weeks: number;
  competition: string;
  career_ending?: boolean;
  diagnosis?: string;
}

export type GoalType =
  | 'Open Play'
  | 'Counter'
  | 'Header'
  | 'Long Shot'
  | 'Curler'
  | 'Near-Post Blast'
  | 'Volley'
  | 'Chip'
  | 'Tap-In'
  | 'Free Kick'
  | 'Solo Run'
  | 'Acrobatic'
  | 'Bicycle Kick'
  | 'Direct Corner'
  | 'Penalty';

/**
 * Compact per-shot-type counter:
 * - number: total shots taken of this type (when on-target breakdown isn't stored separately)
 * - [shots, onTarget]: total shots taken + shots on target (saved + scored)
 */
export type ShotTypeEntry = number | [number, number];


export interface SeasonStats {
  apps: number;
  starts: number;
  sub_apps: number;
  minutes: number;
  goals: number;
  assists: number;
  shots: number;
  key_passes: number;
  yellow_cards: number;
  red_cards: number;
  saves: number;
  clean_sheets: number;
  goals_conceded: number;
  motm: number;
  injuries: number;
  injured_weeks: number;
  rating_sum: number;
  rating_count: number;
  xg: number;
  goal_types?: Partial<Record<GoalType, number>>;
  shot_types?: Partial<Record<GoalType, ShotTypeEntry>>;
  injury_log: InjuryLogEntry[];
  league: CompetitionStats;
  cup: CompetitionStats;
  domestic_cup?: CompetitionStats;
  champions: CompetitionStats;
  second_champions?: CompetitionStats;
}

export interface PlayerLoanInfo {
  active: boolean;
  parentClub: string;
  parentLeague: string;
  loanClub: string;
  loanLeague: string;
  startSeason: number;
  startWeek: number;
  endSeason: number;
  window: 'Summer' | 'Winter';
  wageSplitPct: number; // e.g. 0.65 paid by loan club
  originalWeeklyWage: number; // $K/wk restored upon return
  loanFeeM: number;
  optionToBuyM?: number | null;
  recallEligible?: boolean;
  canPlayAgainstParent?: boolean;
  reason?: string;
}

export interface LoanAgreementRecord {
  id: string;
  season: number;
  window: 'Summer' | 'Winter';
  playerId: string;
  playerName: string;
  position: string;
  ovr: number;
  potential: number;
  age: number;
  from: string;
  from_lg: string;
  from_tier?: 1 | 2;
  to: string;
  to_lg: string;
  to_tier?: 1 | 2;
  wageSplitPct: number;
  loanFeeM: number;
  optionToBuyM?: number | null;
  reason?: string;
  appsAtLoanClub?: number;
  goalsAtLoanClub?: number;
  assistsAtLoanClub?: number;
  avgRatingAtLoanClub?: number;
  ovrDelta?: number;
  status: 'ACTIVE' | 'RETURNED' | 'RECALLED' | 'OPTION_EXERCISED';
  returnedSeason?: number;
}

export interface TransferRecord {
  season: number;
  window?: string;
  kind?: string;
  from: string;
  from_lg: string;
  from_tier?: 1 | 2;
  to: string;
  to_lg: string;
  to_tier?: 1 | 2;
  fee_paid?: number; // $M
  wage_agreed?: number; // $K per week
  is_free_agent?: boolean;
  prev_goals: number;
  prev_assists: number;
  prev_rating: number;
  age_at_transfer: number;
  overall_at_transfer: number;
  market_value_at_transfer: number;
  bdor_wins_at_transfer: number;
  career_goals_at_transfer: number;
  career_apps_at_transfer: number;
}

export interface PlayerSeasonSnapshot {
  year: number;
  club: string;
  league: string;
  league_tier?: 1 | 2;
  age: number;
  overall: number;
  apps: number;
  starts: number;
  minutes: number;
  goals: number;
  assists: number;
  motm: number;
  clean_sheets: number;
  saves: number;
  xg: number;
  avg_rating: number;
  ballon_dor_rank?: number;
}

export interface CareerStats {
  apps: number;
  starts: number;
  goals: number;
  assists: number;
  minutes: number;
  motm: number;
  clean_sheets: number;
  saves: number;
  seasons: number;
  transfers: TransferRecord[];
  champions_cup_apps: number;
  champions_cup_wins: number;
  second_champions_cup_apps?: number;
  second_champions_cup_wins?: number;
  domestic_cup_wins?: number;
  xg: number;
  ballon_dor_wins: number;
  ballon_dor_runner_ups?: number;
  yellow_cards?: number;
  red_cards?: number;
  injuries?: number;
  injured_weeks?: number;
  goal_types?: Partial<Record<GoalType, number>>;
  shot_types?: Partial<Record<GoalType, ShotTypeEntry>>;
  season_history?: PlayerSeasonSnapshot[];
  loan_spells?: LoanAgreementRecord[];
  captain_seasons?: number;
  golden_boy_wins?: number;
  tots_selections?: number;
  puskas_wins?: number;
}

export type Confederation =
  | 'Europe'
  | 'South America'
  | 'Africa'
  | 'Asia'
  | 'North/Central America';

export type InternationalTournamentKind =
  | 'WORLD_CUP'
  | 'EUROPEAN_NATIONS_LEAGUE'
  | 'ALLOVER_WORLD_LEAGUE';

export interface InternationalCallUpEntry {
  year: number;
  nation: string;
  tournament: string;
  apps: number;
  goals: number;
  assists: number;
  avg_rating: number;
}

export interface SeasonInternationalStats {
  apps: number;
  starts: number;
  sub_apps: number;
  minutes: number;
  goals: number;
  assists: number;
  shots: number;
  key_passes: number;
  yellow_cards: number;
  red_cards: number;
  saves: number;
  clean_sheets: number;
  goals_conceded: number;
  motm: number;
  rating_sum: number;
  rating_count: number;
  xg: number;
  trophies_won?: string[];
  world_cup: CompetitionStats;
  nations_league: CompetitionStats;
  allover_league: CompetitionStats;
}

export interface CareerInternationalStats {
  caps: number;
  starts: number;
  sub_apps: number;
  minutes: number;
  goals: number;
  assists: number;
  shots: number;
  key_passes: number;
  yellow_cards: number;
  red_cards: number;
  saves: number;
  clean_sheets: number;
  goals_conceded: number;
  motm: number;
  rating_sum: number;
  rating_count: number;
  xg: number;
  world_cup_apps: number;
  world_cup_goals: number;
  world_cup_wins: number;
  nations_league_wins: number;
  allover_league_wins: number;
  tournament_trophies: number;
  call_up_history: InternationalCallUpEntry[];
  goal_types?: Partial<Record<GoalType, number>>;
  shot_types?: Partial<Record<GoalType, ShotTypeEntry>>;
}

export interface Player {
  id: string;
  name: string;
  nationality: string;
  position: string;
  squad_role: SquadRole | string;
  overall: number;
  peak_overall?: number;
  peak_overall_year?: number;
  peak_club?: string;
  potential: number;
  age: number;
  height_cm: number;
  preferred_foot: string;
  attributes: PlayerAttributes;
  traits: string[];
  backup_position?: string | null;
  backup_skill?: number; // 0-100 secondary position instinct
  club_trained_position?: string | null; // Optional coach-drilled role (most players have none)
  club_trained_skill?: number; // 0-100 club-trained positional instinct
  club_trained_by?: string | null; // Club that coached/drilled the club-trained position
  club_trained_season?: number; // Season year when the club-trained position was drilled
  position_apps?: {
    native: number;
    backup: number;
    club_trained: number;
    compat?: number;
    season_native?: number;
    season_backup?: number;
    season_club_trained?: number;
    season_compat?: number;
    by_slot?: Record<string, number>;
  };
  contract_years_remaining: number;
  weekly_wage?: number; // $K per week
  release_clause?: number | null; // $M (null if none)
  market_value: number;
  recent_ratings?: number[]; // Rolling last 10 match ratings (each 4.5-10.0)
  previous_season_overall?: number; // Snapshot of prior season OVR for seasonal momentum
  career_stats: CareerStats;
  season_stats: SeasonStats;
  condition?: number; // 0 to 100, defaults to 100
  sharpness?: number; // 0 to 100, defaults to 75
  internationalRetired?: boolean;
  internationalRetiredYear?: number;
  seasonInternationalStats?: SeasonInternationalStats;
  internationalStats?: CareerInternationalStats;
  is_national_reserve?: boolean;
  domestic_club_label?: string;
  career_ending_injury?: {
    competition: string;
    diagnosis: string;
    age: number;
  } | null;
  morale_drivers?: PlayerMoraleDriver[];
  morale_summary?: string;
  is_captain?: boolean;
  is_vice_captain?: boolean;
  mentored_by?: {
    mentorId: string;
    mentorName: string;
    roleScore?: number;
  } | null;
  _milestones_seen?: Record<string, boolean>;
  _dev_acc?: number;
  retiring_at_contract_end?: boolean;
  transfer_listed?: boolean;
  transfer_list_reason?: string;
  loan_info?: PlayerLoanInfo | null;
  trait_trained_by?: Record<string, { club: string; season: number; week: number; quality: number }>;
  iconic_goals?: IconicGoalRecord[];
  pending_transfer?: {
    to: string;
    toLg: string;
    effectiveWindow: 'Summer' | 'Winter';
    effectiveSeason: number;
    feeM: number;
    wageK: number;
    agreedWeek: number;
    agreedSeason: number;
    kind: 'ambition' | 'surplus' | 'peer' | 'youth';
    isFreeAgent: boolean;
  } | null;
}

export interface PlayerMoraleDriver {
  id: string;
  label: string;
  delta: number;
  impact: 'positive' | 'negative' | 'neutral';
  detail: string;
}

export interface RetiredPlayer {
  id: string;
  name: string;
  age_at_retirement: number;
  club_at_retirement: string;
  league_at_retirement: string;
  overall_at_retirement: number;
  peak_overall?: number;
  peak_overall_year?: number;
  peak_club?: string;
  position: string;
  nationality: string;
  career_stats: CareerStats;
  retired_year: number;
  retirement_reason?: RetirementReason;
  retirement_detail?: string;
  internationalRetired?: boolean;
  internationalRetiredYear?: number;
  internationalStats?: CareerInternationalStats;
}

export interface ClubTrophies {
  league_titles: number;
  tier2_titles?: number;
  domestic_cup_titles?: number;
  domestic_cup_finals?: number;
  champions_cup_titles: number;
  champions_cup_finals: number;
  second_champions_cup_titles?: number;
  second_champions_cup_finals?: number;
  cwc_titles: number;
  custom_cups_titles?: Record<string, number>;
}

export interface DivisionHistoryEntry {
  league: string;
  league_name?: string;
  tier: 1 | 2;
  pos: number;
  pts?: number;
  status?: 'CHAMPION' | 'PROMOTED' | 'RELEGATED';
}

export interface PromotionRelegationSummary {
  tier1: string;
  tier1_name: string;
  tier2: string;
  tier2_name: string;
  relegated: Array<{ club: string; pos: number; pts: number }>;
  promoted: Array<{ club: string; pos: number; pts: number }>;
}

export interface NationTrophies {
  world_cup_titles: number;
  world_cup_finals: number;
  world_cup_third_place: number;
  nations_league_titles: number;
  nations_league_finals: number;
  allover_league_titles: number;
  allover_league_finals: number;
}

export type TacticalMentalityTendency =
  | 'Attacking'
  | 'Possession'
  | 'Balanced'
  | 'Pragmatic'
  | 'Defensive';

export interface TacticalDNA {
  primary_style: string;
  preferred_formation: string;
  mentality_tendency: TacticalMentalityTendency;
}

export interface ClubOngoingTask {
  id: string;
  kind: 'POSITION_TRAINING' | 'TRAIT_TRAINING';
  playerId: string;
  playerName: string;
  playerPos: string;
  targetPosition?: string;
  targetTrait?: string;
  startedSeason: number;
  startedWeek: number;
  completionWeek: number;
  totalWeeks: number;
  weeksRemaining: number;
  facilitySpeedMult: number;
  qualityScore: number;
  notes: string;
  status: 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
}

export interface HistoricalHattrickRecord {
  id: string;
  year: number;
  week?: number;
  player: string;
  club: string;
  opponent: string;
  score: string;
  goals: number;
  minutes: number[];
  competition: string;
  league: string | null;
  motm: string | null;
  aiFolklore?: string;
  enhancedAt?: string;
}

export interface IconicGoalRecord {
  id: string;
  season: number;
  week: number;
  competition: string;
  stage: string;
  league: string | null;
  minute: number;
  scorerId: string;
  scorerName: string;
  scorerClub: string;
  scorerPos: string;
  scorerOvr: number;
  scorerTier: 1 | 2 | 'INTL';
  opponent: string;
  isNationMatch?: boolean;
  homeTeam: string;
  awayTeam: string;
  scoreline: string;
  goalType: GoalType;
  defendersBeatenCount: number;
  defendersBeatenNames: string[];
  bestDefenderBeaten: {
    name: string;
    ovr: number;
    pos: string;
    club?: string;
  } | null;
  narrative: string;
  puskasScore: number;
  aiFolklore?: string;
  enhancedAt?: string;
}

export interface PuskasContender {
  rank: number;
  goalId?: string;
  playerId?: string;
  playerName: string;
  club: string;
  league: string;
  position: string;
  opponent: string;
  competition: string;
  stage: string;
  season: number;
  week: number;
  minute: number;
  scoreline: string;
  goalType: GoalType;
  defendersBeatenCount: number;
  bestDefenderBeatenName?: string | null;
  puskasScore: number;
  narrative: string;
  aiFolklore?: string;
}

export type ManagerPlayerAction =
  | 'CORNERSTONE'
  | 'KEY_STARTER'
  | 'WONDERKID_FAST_TRACK'
  | 'SUCCESSION_HEIR'
  | 'ROTATION_BRIDGE'
  | 'EXTEND_URGENT'
  | 'SELL_HIGH'
  | 'EXPIRING_CASHOUT'
  | 'POSITION_CONVERSION'
  | 'SURPLUS_OFFLOAD'
  | 'TWILIGHT_MENTOR';

export interface ManagerPlayerPlan {
  playerId: string;
  playerName: string;
  position: string;
  age: number;
  overall: number;
  potential: number;
  action: ManagerPlayerAction;
  priority: 'Critical' | 'High' | 'Medium' | 'Low';
  targetMinutesPct: number;
  contractDirective:
    | 'Lock Long-Term'
    | 'Renew Fairly'
    | 'Sell Before Expiry'
    | 'Let Expire / Offload'
    | 'Monitor';
  successionPair?: {
    role: 'Mentor' | 'Heir';
    counterpartName: string;
    counterpartOvr: number;
    position: string;
  };
  trainingFocus?: string;
  conversionTarget?: string;
  reasoning: string[];
}

export interface ManagerFacilityPlanItem {
  facility: keyof ClubFacilities;
  label: string;
  currentRaw: number;
  currentEffective: number;
  targetLevel: number;
  priority: 'Critical' | 'High' | 'Medium' | 'Maintenance';
  action:
    | 'Restore Abandoned'
    | 'Urgent Tech Defense'
    | 'Expand Capacity'
    | 'Upgrade Next'
    | 'Hold & Maintain'
    | 'Scale Back';
  estimatedCostM: number;
  rationale: string;
}

export interface ManagerStaffingPlan {
  desiredCoaches: number;
  currentCoaches: number;
  missingCoachSpecialties: CoachSpecialty[];
  desiredMedics: number;
  currentMedics: number;
  missingMedicRoles: MedicalRole[];
  notes: string;
}

export type FinancialStance =
  | 'WARCHEST_PUSH'
  | 'STRATEGIC_UPGRADE'
  | 'BALANCED_GROWTH'
  | 'ACADEMY_PIPELINE'
  | 'FFP_AUSTERITY';

export interface ManagerSeasonBlueprint {
  season: number;
  horizonLabel: string;
  clubObjective: string;
  expectedLeaguePos: number;
  tacticalMandate: string;
  financialStance: FinancialStance;
  financialDirective: string;
  recruitmentPriorities: Array<{
    position: string;
    urgency: 'Critical' | 'High' | 'Monitor';
    minOvrTarget: number;
    rationale: string;
  }>;
  academyDirective: string;
  facilityRoadmap: ManagerFacilityPlanItem[];
  staffingPlan: ManagerStaffingPlan;
  playerPlans: ManagerPlayerPlan[];
}

export interface ManagerClubSpell {
  club: string;
  league: string;
  from_year: number;
  to_year?: number;
  exit_reason?: string;
}

export interface ManagerCareerStats {
  seasons: number;
  matches: number;
  wins: number;
  draws: number;
  losses: number;
  league_titles: number;
  tier2_titles: number;
  champions_cups: number;
  second_champions_cups?: number;
  cwc_titles: number;
  manager_of_season_awards: number;
  promotions: number;
  relegations: number;
  times_sacked: number;
  clubs_managed: ManagerClubSpell[];
}

export interface ClubManager {
  id?: string;
  name: string;
  age: number;
  nationality?: string;
  preferred_style: string;
  rating?: number; // 0..100 managerial rating
  reputation?: number; // 1.0..5.0
  weekly_wage?: number; // $K per week
  contract_years_remaining?: number;
  years_at_club?: number;
  tenure_start_year?: number;
  board_confidence?: number; // 0..100
  expected_league_pos?: number;
  tactic_bonus: { att: number; mid: number; def: number };
  tactical_dna?: TacticalDNA;
  adaptability?: number; // 1..20
  career_stats?: ManagerCareerStats;
  season_plan?: ManagerSeasonBlueprint;
}

export interface PoolManager extends ClubManager {
  id: string;
  nationality: string;
  rating: number;
  reputation: number;
  weekly_wage: number;
  last_club?: string;
  last_league?: string;
  unemployed_since?: number;
  availability_reason?: string;
}

export type ManagerRetirementReason =
  | 'NATURAL_AGE'
  | 'VETERAN_LONGEVITY'
  | 'BURNOUT_AFTER_SACK'
  | 'STEPPED_DOWN_ON_HIGH';

export interface RetiredManager {
  id: string;
  name: string;
  nationality: string;
  age_at_retirement: number;
  retired_year: number;
  last_club?: string;
  last_league?: string;
  rating: number;
  reputation: number;
  preferred_style: string;
  tactical_dna?: TacticalDNA;
  adaptability?: number;
  retirement_reason: ManagerRetirementReason;
  career_stats: ManagerCareerStats;
}

export interface ManagerChangeEvent {
  year: number;
  type: 'RETIRED' | 'SACKED' | 'HIRED' | 'POACHED' | 'CONTRACT_RENEWED';
  club?: string;
  league?: string;
  managerName: string;
  managerAge: number;
  managerRating: number;
  replacementName?: string;
  replacementAge?: number;
  replacementRating?: number;
  reason: string;
}

export interface ClubSeasonRevenue {
  tv_broadcast: number; // $M
  prize_money: number; // $M
  matchday_tickets: number; // $M
  commercial_sponsors: number; // $M
  player_sales: number; // $M
}

export interface ClubSeasonExpenses {
  player_wages: number; // $M
  transfer_fees: number; // $M
  stadium_maintenance: number; // $M
  academy_operations: number; // $M
  facility_upkeep?: number; // $M (Training Complex, Scouting Network & Medical Center upkeep)
  staff_and_admin: number; // $M (Manager, Coaching, Medical Staff & Admin)
  bonuses_and_taxes?: number; // $M (Match/trophy bonuses, corporate profit tax & shareholder dividends)
  debt_interest?: number; // $M (Interest serviced on negative cash balance)
}

export interface ClubDebtEvent {
  year: number;
  type:
    | 'ENTERED_DEBT'
    | 'DEBT_SPIRAL'
    | 'FFP_SANCTION'
    | 'BAILOUT_RESTRUCTURE'
    | 'DEBT_CLEARED';
  severity?: 'INFO' | 'WARNING' | 'SEVERE';
  balance: number; // $M after event
  summary: string;
}

export interface ClubFinancialSnapshot {
  year: number;
  balance: number; // $M
  total_revenue: number; // $M
  total_expenses: number; // $M
  net: number; // $M
  transfer_spend: number; // $M
  transfer_income: number; // $M
  wage_bill: number; // weekly $K
}

export interface ClubFinances {
  balance: number; // Cash reserves ($M)
  transfer_budget: number; // Available transfer spend ($M)
  wage_budget: number; // Weekly wage cap ($K)
  weekly_wage_bill: number; // Current weekly total ($K)
  league_wealth_tier: number; // Multiplier (e.g. 1.0..1.5)
  net_profit_loss: number; // Current season net ($M)
  consecutive_deficit_years?: number;
  peak_balance_ever?: number;
  peak_balance_year?: number;
  lowest_balance_ever?: number;
  lowest_balance_year?: number;
  seasons_in_debt?: number;
  debt_events?: ClubDebtEvent[];
  season_revenue: ClubSeasonRevenue;
  season_expenses: ClubSeasonExpenses;
  financial_history: ClubFinancialSnapshot[];
}

export type CoachSpecialty = 'Defensive' | 'Attacking' | 'Midfield' | 'Mental';

export type MedicalRole =
  | 'Head Physio'
  | 'Sports Scientist'
  | 'Rehab Specialist'
  | 'Trauma Doctor'
  | 'Conditioning Coach';

export type BoardCulture =
  | 'SCOUTING_FIRST'
  | 'ACADEMY_FACTORY'
  | 'INFRASTRUCTURE_FIRST'
  | 'GALACTICO_SPENDERS'
  | 'BALANCED_AMBITION';

export interface ClubFacilities {
  academy: number; // Uncapped perpetual rating (baseline 0-100+, advancing vs tech obsolescence)
  scouting: number; // Uncapped perpetual rating
  training_complex: number; // Uncapped perpetual rating
  medical_center: number; // Uncapped perpetual rating
  stadium_tier: number; // 1-8+ uncapped expanding stadium tiers
}

export interface ClubCoach {
  id: string;
  name: string;
  age: number;
  nationality: string;
  rating: number; // 0-100
  specialties: CoachSpecialty[]; // Max 2 per coach, most have 1
  weekly_wage: number; // $K/wk
  contract_years_remaining: number;
  tactical_affinity: string;
  is_corrupt?: boolean;
  performance_score: number; // 0-100
  years_at_club: number;
  players_developed: number;
}

export interface ClubMedicalStaff {
  id: string;
  name: string;
  age: number;
  nationality: string;
  role: MedicalRole;
  rating: number; // 0-100
  weekly_wage: number; // $K/wk
  contract_years_remaining: number;
  is_corrupt?: boolean;
  performance_score: number; // 0-100
  years_at_club: number;
  injuries_treated: number;
}

export interface BoardActionLog {
  year: number;
  category: 'FACILITY' | 'STAFF_FIRE' | 'STAFF_HIRE' | 'PLAYER_ISSUE' | 'BUDGET' | 'DEBT';
  summary: string;
}

export interface DerbyMatchRecord {
  year: number;
  competition: string;
  home: string;
  away: string;
  hg: number;
  ag: number;
  winner?: string;
  pens?: { H: number; A: number };
  motm?: string | null;
}

export interface ClubRivalry {
  opponent: string;
  intensity: number; // 1..100
  label: string;
  reason: string;
  isHistoric?: boolean;
  matches?: number;
  wins?: number;
  draws?: number;
  losses?: number;
  lastMeetingYear?: number;
  recent_matches?: DerbyMatchRecord[];
}

export interface GoldenBoyCandidate {
  rank: number;
  id: string;
  name: string;
  club: string;
  league: string;
  league_tier?: 1 | 2;
  position: string;
  age: number;
  overall: number;
  potential: number;
  apps: number;
  goals: number;
  assists: number;
  clean_sheets: number;
  avg_rating: number;
  motm: number;
  score: number;
  club_trophy?: string | null;
}

export interface TeamOfTheSeasonPlayer {
  slot: string;
  id: string;
  name: string;
  club: string;
  league: string;
  league_tier?: 1 | 2;
  position: string;
  age: number;
  overall: number;
  apps: number;
  goals: number;
  assists: number;
  clean_sheets: number;
  saves: number;
  avg_rating: number;
  motm: number;
  tots_score: number;
  is_captain?: boolean;
}

export interface TeamOfTheSeasonXI {
  title: string;
  formation: string;
  players: TeamOfTheSeasonPlayer[];
  avg_rating: number;
  total_goals: number;
}

export interface ClubBoard {
  culture: BoardCulture;
  ambition: number; // 1-10
  fiscal_prudence: number; // 1-10
  patience: number; // 1-10
  last_upgrade_year?: number;
  recent_actions: BoardActionLog[];
}

export interface Club {
  id: string;
  reputation: number;
  playing_style: string;
  in_possession_formation: string;
  out_of_possession_formation: string;
  stadium: { name: string; capacity: number };
  manager: ClubManager;
  academy_rating: number;
  academy_focus?: string;
  facilities?: ClubFacilities;
  abandoned_facilities?: Partial<Record<keyof ClubFacilities, boolean>>;
  coaches?: ClubCoach[]; // max 5
  medical_staff?: ClubMedicalStaff[]; // max 5
  board?: ClubBoard;
  colors: { primary: string; secondary: string };
  trophies: ClubTrophies;
  division_history?: Record<string, DivisionHistoryEntry>;
  finances?: ClubFinances;
  squad_size?: number;
  morale?: number;
  captain_id?: string | null;
  vice_captain_id?: string | null;
  rivalries?: ClubRivalry[];
  ongoing_tasks?: ClubOngoingTask[];
  iconic_goals?: IconicGoalRecord[];
  players: Player[];
}

export interface NationalTeamState {
  id: string;
  name: string;
  code: string;
  confederation: Confederation;
  domesticLeague?: string;
  colors: { primary: string; secondary: string };
  playing_style: string;
  in_possession_formation: string;
  out_of_possession_formation: string;
  manager: ClubManager;
  morale: number;
  ranking_points: number;
  world_rank: number;
  rank_history?: Record<string, number>;
  nations_league_division?: 'A' | 'B';
  trophies: NationTrophies;
  current_squad_ids?: string[];
  reserve_players?: Player[];
}

export interface WorldCupAwards {
  golden_ball: { name: string; nation: string; r: number; g: number; a: number } | null;
  golden_boot: { name: string; nation: string; g: number; a: number } | null;
  golden_glove: { name: string; nation: string; cs: number; saves: number } | null;
  best_young_player: { name: string; nation: string; age: number; r: number; g: number } | null;
}

export interface RegionalTournamentAwards {
  mvp: { name: string; nation: string; r: number; g: number; a: number } | null;
  top_scorer: { name: string; nation: string; g: number; a: number } | null;
  golden_glove?: { name: string; nation: string; cs: number } | null;
}

export interface LeagueEntry {
  name: string;
  tier?: 1 | 2;
  paired_league?: string;
  reputation?: number;
  promotion_spots?: number;
  relegation_spots?: number;
  clubs: Record<string, Club>;
}

export interface AllTimeRecord {
  value: number;
  year: number;
  tied_years?: number[];
  player?: string;
  club?: string;
  team?: string;
  home?: string;
  away?: string;
  score?: string;
}

export interface WorldHealthStats {
  year: number;
  games: number;
  goals_per_game: number;
  home_win_pct: number;
  draw_pct: number;
  mean_ovr: number;
  players_90plus: number;
  players_95plus: number;
  mean_age: number;
  players: number;
  transfers: number;
  extra_time_games: number;
  shootouts: number;
  knockout_games: number;
}

export interface RepChangeEntry {
  club: string;
  league: string;
  old: number;
  new: number;
  delta: number;
}

export interface SeasonAwardWinnersSummary {
  golden_boot?: { name: string; club: string; league: string; goals: number; assists?: number } | null;
  manager_of_season?: { league: string; club: string; manager: string; delta: number } | null;
  champions_golden_boot?: { name: string; club: string; g: number } | null;
  champions_mvp?: { name: string; club: string; r: number } | null;
  champions_golden_glove?: { name: string; club: string; cs: number } | null;
  second_champions_golden_boot?: { name: string; club: string; g: number } | null;
  second_champions_mvp?: { name: string; club: string; r: number } | null;
  second_champions_golden_glove?: { name: string; club: string; cs: number } | null;
  cwc_golden_boot?: { name: string; club: string; g: number } | null;
  world_cup_awards?: WorldCupAwards | null;
  nations_league_awards?: RegionalTournamentAwards | null;
  allover_league_awards?: RegionalTournamentAwards | null;
  ballon_dor_podium?: Array<{
    rank: number;
    name: string;
    club: string;
    league: string;
    position: string;
    vote_pct: number;
  }>;
  golden_boy?: {
    name: string;
    club: string;
    league: string;
    age: number;
    position: string;
    avg_rating: number;
  } | null;
  league_awards?: Record<
    string,
    {
      golden_boot: { name: string; club: string; g: number };
      golden_glove: { name: string; club: string; cs: number } | null;
      playmaker: { name: string; club: string; a: number };
      player_of_season: { name: string; club: string; r: number };
      young_player: { name: string; club: string; age: number; r: number } | null;
    }
  >;
  puskas?: PuskasContender | null;
  puskas_top5?: PuskasContender[];
}

export interface SeasonHistoryEntry {
  year: number;
  league_champions: Record<string, string>;
  champions_cup_champion?: string | null;
  champions_cup_runner_up?: string | null;
  second_champions_cup_champion?: string | null;
  second_champions_cup_runner_up?: string | null;
  cup_champion?: string | null;
  cup_runner_up?: string | null;
  world_cup_champion?: string | null;
  world_cup_runner_up?: string | null;
  nations_league_champion?: string | null;
  allover_league_champion?: string | null;
  custom_cup_champions?: Record<string, string>;
  custom_cup_runners_up?: Record<string, string>;
  domestic_cup_champions?: Record<string, string>;
  domestic_cup_runners_up?: Record<string, string>;
  promotions_relegations?: Record<string, PromotionRelegationSummary>;
  ballon_dor?: string | null;
  golden_boy?: string | null;
  puskas?: string | null;
  world?: WorldHealthStats;
  award_winners?: SeasonAwardWinnersSummary;
}

export type ClubHistories = Record<string, Record<string, Record<string, number>>>;

export interface CyclePlayerAccum {
  id: string;
  name: string;
  nation: string;
  pos: string;
  apps: number;
  goals: number;
  assists: number;
  motm: number;
  clean_sheets: number;
  saves: number;
  rating_sum: number;
  rating_count: number;
}

export interface CycleGroupBucket {
  division?: 'A' | 'B';
  teams: string[];
  standings: StandingRow[];
  matches: MatchResult[];
  fixtures: Array<[string, string]>;
  playedCount: number;
}

export interface InternationalCycleState {
  cycleId: string;
  startYear: number;
  endYear: number;
  active: boolean;
  nationsLeague: {
    leagueA: Record<string, CycleGroupBucket>;
    leagueB: Record<string, CycleGroupBucket>;
    playerStats: Record<string, CyclePlayerAccum>;
  };
  alloverLeague: {
    groups: Record<string, CycleGroupBucket>;
    playerStats: Record<string, CyclePlayerAccum>;
  };
}

export interface TacticalProfile {
  // 7 Sliders (1 to 5)
  attackingWidth: number;
  tempo: number;
  passingDirectness: number;
  defensiveLine: number;
  pressingIntensity: number;
  creativeFreedom: number;
  timeWasting: number;
  // 11 Specific Instructions
  playOutOfDefence: boolean;
  workBallIntoBox: boolean;
  shootOnSight: boolean;
  hitEarlyCrosses: boolean;
  counterPress: boolean;
  counterAttack: boolean;
  lowBlock: boolean;
  preventShortGkDistribution: boolean;
  offsideTrap: boolean;
  runAtDefence: boolean;
  overlapUnderlap: boolean;
}

export type SeasonWeekPhase =
  | 'PRESEASON_SUMMER_WINDOW'
  | 'LEAGUE_ACTION'
  | 'INTL_BREAK'
  | 'CHAMPIONS_WEEK'
  | 'WINTER_WINDOW'
  | 'LATE_SEASON'
  | 'CUPS_WINDOW'
  | 'AWARDS_CEREMONY'
  | 'SEASON_ROLLUP'
  | 'SEASON_ENDED';

export interface TransferWindowState {
  windowName: 'Summer' | 'Winter';
  open: boolean;
  opensWeek: number;
  closesWeek: number;
  isDeadlineDay: boolean;
}

export interface CalendarMilestone {
  week: number;
  label: string;
  category: 'window' | 'league' | 'europe' | 'intl' | 'cups' | 'awards' | 'finance' | 'season_end';
  done: boolean;
  current: boolean;
}

export interface WeeklyNewsEvent {
  id: string;
  week: number;
  season: number;
  category: 'transfer' | 'loan' | 'match' | 'cup' | 'injury' | 'retirement' | 'manager' | 'finance' | 'award' | 'contract';
  importance: 'major' | 'standard';
  title: string;
  detail: string;
  entityType?: 'player' | 'club' | 'manager' | 'nation';
  entityName?: string;
  secondaryClub?: string;
  match?: MatchResult;
}

export interface LiveBallonDorContender {
  rank: number;
  prevRank?: number;
  delta?: number;
  id: string;
  name: string;
  club: string;
  league: string;
  position: string;
  age: number;
  overall: number;
  apps: number;
  goals: number;
  assists: number;
  motm: number;
  clean_sheets: number;
  avg_rating: number;
  score: number;
}

export interface LiveUnderperformerEntry {
  club: string;
  league: string;
  tier: 1 | 2;
  actualPos: number;
  expectedPos: number;
  delta: number;
  points: number;
  played: number;
  managerName: string;
  managerConfidence: number;
  morale: number;
  status: 'CRISIS' | 'UNDERPERFORMING' | 'OVERACHIEVING';
}

export interface LiveChampionsGroupMeta {
  teams: string[];
  table: Record<string, Omit<StandingRow, 'pos' | 'club'>>;
  pairs: Array<[string, string]>;
  matchRecords: MatchResult[];
  mdPlayed: number;
}

export interface LiveChampionsCupState {
  isSecondTier: boolean;
  entries: Array<{ club: string; league: string; pot: number }>;
  groupMeta: Record<string, LiveChampionsGroupMeta>;
  semisPlayed: boolean;
  finalPlayed: boolean;
  sfTeams: Array<[string, string]>;
  sfWinners: string[];
  semis: MatchResult[];
  finalMatch: MatchResult | null;
  allMatches: MatchResult[];
  champion: string | null;
  runnerUp: string | null;
}

export interface LiveSeasonSchedule {
  season: number;
  currentWeek: number; // 0..52
  seasonEnded: boolean;
  phase: SeasonWeekPhase;
  phaseLabel: string;
  windowState: TransferWindowState | null;
  league_fixtures: Record<string, Array<Array<[string, string]>>>;
  league_tables: Record<string, Record<string, Omit<StandingRow, 'pos' | 'club'>>>;
  league_mw_played: number;
  league_mw_week_map: Record<number, number>;
  champions_cup_qualifiers: Array<{ club: string; league: string; pot: number }>;
  second_champions_cup_qualifiers: Array<{ club: string; league: string; pot: number }>;
  live_champions?: LiveChampionsCupState | null;
  live_second_champions?: LiveChampionsCupState | null;
  preSeasonPredictions: Record<string, Record<string, number>>;
  preSeasonInDebt: Record<string, boolean>;
  retiredThisYear: YearbookDigest['retiredThisYear'];
  internationalRetirements: NonNullable<YearbookDigest['internationalRetirements']>;
  totalNewgens: number;
  rejectedTransfers: RejectedTransferRecord[];
  allHattricks: Array<{
    player: string;
    club: string;
    opponent: string;
    score: string;
    goals: number;
    minutes: number[];
    competition: string;
    league: string | null;
    motm: string | null;
    year?: number;
    week?: number;
  }>;
  championsHattricks: Array<{
    player: string;
    club: string;
    opponent: string;
    score: string;
    goals: number;
    minutes: number[];
    competition: string;
    league: string | null;
    motm: string | null;
    year?: number;
    week?: number;
  }>;
  secondChampionsHattricks: Array<{
    player: string;
    club: string;
    opponent: string;
    score: string;
    goals: number;
    minutes: number[];
    competition: string;
    league: string | null;
    motm: string | null;
    year?: number;
    week?: number;
  }>;
  notableMatches: YearbookDigest['notableMatches'];
  newRecords: YearbookDigest['newRecords'];
  seasonMilestones: YearbookDigest['seasonMilestones'];
  managerChanges: ManagerChangeEvent[];
  repChanges: RepChangeEntry[];
  facilityUpgrades: NonNullable<YearbookDigest['facilityUpgrades']>;
  facilityDowngrades: NonNullable<YearbookDigest['facilityDowngrades']>;
  abandonedFacilitiesCount: number;
  boardActions: NonNullable<YearbookDigest['boardActions']>;
  promotionsRelegations?: Record<string, PromotionRelegationSummary>;
  liveBallonDorRace: LiveBallonDorContender[];
  prevBallonDorRanks: Record<string, number>;
  awardsCeremonyCompleted: boolean;
  rollupCompleted: boolean;
  weeklyNews: WeeklyNewsEvent[];
  weekEvents: Record<number, WeeklyNewsEvent[]>;
  upcomingMilestones: CalendarMilestone[];
  thisWeekMatches: Array<{ competition: string; league?: string; match: MatchResult }>;
  preAgreedTransfers?: PreAgreedTransfer[];
  nextSummerPreAgreed?: PreAgreedTransfer[];
  preAgreedExecutedThisWindow?: number;
  seasonLoans?: LoanAgreementRecord[];
  live_domestic_cups?: Record<string, LiveDomesticCupState>;
  iconicGoals?: IconicGoalRecord[];
  puskasWinner?: PuskasContender | null;
  puskasTop5?: PuskasContender[];
  preseason_friendlies?: Record<number, PreSeasonFriendlyFixture[]>;
  preseason_friendly_results?: PreSeasonFriendlyResult[];
}

export interface PreSeasonFriendlyFixture {
  week: number;
  home: string;
  away: string;
  homeLeague: string;
  awayLeague: string;
  isKeyFriendly?: boolean;
  friendlyLabel?: string;
  isDerby?: boolean;
  rivalryLabel?: string;
}

export interface PreSeasonFriendlyResult {
  week: number;
  isKeyFriendly?: boolean;
  friendlyLabel?: string;
  match: MatchResult;
}

export type DomesticCupRuleVariant =
  | 'OPEN_DRAW_ET_PENS'
  | 'PRELIM_TWO_LEG_SEMIS'
  | 'UNDERDOG_HOME_STRAIGHT_PENS_EARLY'
  | 'PRELIM_SEEDED_BRACKET'
  | 'OPEN_STRAIGHT_PENS'
  | 'SEEDED_TWO_LEG_SEMIS';

export interface DomesticCupConfig {
  id: string;
  name: string;
  shortName: string;
  country: string;
  tier1Code: string;
  tier2Code?: string;
  color: string;
  ruleVariant: DomesticCupRuleVariant;
  ruleSummary: string;
  rulesHeadline?: string;
  hasPreliminaryRound: boolean;
  twoLeggedSemis: boolean;
  straightToPensEarly: boolean;
  lowerTierHomeAdvantage: boolean;
  seedTopTeams: boolean;
  winnerPrizeM: number;
  runnerUpPrizeM: number;
}

export interface DomesticCupGiantKilling {
  round: string;
  winner: string;
  winnerTier: number;
  loser: string;
  loserTier: number;
  score: string;
  pens?: string | null;
}

export interface DomesticCupData {
  id: string;
  name: string;
  shortName: string;
  country: string;
  tier1Code: string;
  tier2Code?: string;
  color: string;
  ruleVariant: DomesticCupRuleVariant;
  ruleSummary: string;
  rounds: Record<string, ChampionsKnockoutMatch[]>;
  champion: string;
  runner_up: string;
  golden_boot?: { name: string; club: string; g: number } | null;
  mvp?: { name: string; club: string; r: number } | null;
  golden_glove?: { name: string; club: string; cs: number } | null;
  giant_killings?: DomesticCupGiantKilling[];
}

export interface LiveDomesticCupState {
  config: DomesticCupConfig;
  clubTierMap: Record<string, 1 | 2>;
  clubSeedMap: Record<string, number>;
  prelimPool: string[];
  prelimByes: string[];
  midTier1Queue: string[];
  topTier1Byes: string[];
  r32Byes: string[];
  activeTeams: string[];
  semiLeg1Pairs: Array<[string, string]>;
  semiLeg1Matches: MatchResult[];
  rounds: Record<string, ChampionsKnockoutMatch[]>;
  giantKillings: DomesticCupGiantKilling[];
  prelimDone: boolean;
  openingDone: boolean;
  r16Done: boolean;
  qfDone: boolean;
  sfLeg1Done: boolean;
  sfDone: boolean;
  finalDone: boolean;
  champion: string | null;
  runnerUp: string | null;
}

export interface DomesticCupAwardSummary {
  name: string;
  shortName: string;
  tier1Code: string;
  country: string;
  champion: string;
  runner_up: string;
  golden_boot?: { name: string; club: string; g: number } | null;
  mvp?: { name: string; club: string; r: number } | null;
  golden_glove?: { name: string; club: string; cs: number } | null;
  color: string;
}

export interface PreAgreedTransfer {
  id: string;
  agreedSeason: number;
  agreedWeek: number;
  effectiveSeason: number;
  effectiveWindow: 'Summer' | 'Winter';
  kind: 'ambition' | 'surplus' | 'peer' | 'youth';
  playerId: string;
  playerName: string;
  playerPos: string;
  playerOvr: number;
  from: string;
  fromLg: string;
  to: string;
  toLg: string;
  feeM: number;
  wageK: number;
  isFreeAgent: boolean;
}

export interface StateFile {
  meta: {
    year: number;
    generated: string;
    seed?: number;
    sim_version?: string;
    economy_version?: number;
    facilities_version?: number;
    tech_base_year?: number;
    backfill_version?: number;
    currentWeek?: number;
    seasonEnded?: boolean;
    sim_mode?: 'weekly' | 'season';
  };
  players: Record<string, LeagueEntry>;
  free_agents?: Player[];
  records: Record<string, AllTimeRecord>;
  history: SeasonHistoryEntry[];
  retired_players: RetiredPlayer[];
  club_histories: ClubHistories;
  cups?: Record<string, CustomCupTemplate>;
  custom_formations?: Record<string, string[]>;
  custom_tactical_styles?: Record<
    string,
    {
      att?: number;
      mid?: number;
      def?: number;
      in?: string;
      out?: string;
    } & Partial<TacticalProfile>
  >;
  nations?: Record<string, NationalTeamState>;
  international_cycle?: InternationalCycleState | null;
  manager_pool?: PoolManager[];
  retired_managers?: RetiredManager[];
  live_season?: LiveSeasonSchedule | null;
  iconic_goals?: IconicGoalRecord[];
  historical_hattricks?: HistoricalHattrickRecord[];
}

export type MatchEventTuple =
  | [number, 'G', 'H' | 'A', string, string | null, GoalType?]
  | [number, 'Y' | 'R', 'H' | 'A', string, null]
  | [number, 'S', 'H' | 'A', string, string]
  | [number, 'I', 'H' | 'A', string, number, boolean?, string?]
  | [number, 'T', 'H' | 'A', string, string | null, string?];

export interface MatchResult {
  h: string;
  a: string;
  sc: string;
  hg: number;
  ag: number;
  pos: [number, number];
  shots: [number, number];
  sot: [number, number];
  xg: [number, number];
  corners?: [number, number];
  fouls?: [number, number];
  offsides?: [number, number];
  bigChances?: [number, number];
  goalTypes?: {
    H: Partial<Record<GoalType, number>>;
    A: Partial<Record<GoalType, number>>;
  };
  shotTypes?: {
    H: Partial<Record<GoalType, ShotTypeEntry>>;
    A: Partial<Record<GoalType, ShotTypeEntry>>;
  };
  ev: MatchEventTuple[];
  motm: string | null;
  ratings: Record<string, number>;
  et?: boolean;
  pens?: { H: number; A: number };
  winner?: string;
  isDerby?: boolean;
  rivalryLabel?: string;
  rivalryIntensity?: number;
  homeCaptain?: string | null;
  awayCaptain?: string | null;
  week?: number;
  season?: number;
  competition?: string;
  stage?: string;
  iconicGoals?: IconicGoalRecord[];
  isFriendly?: boolean;
  isKeyFriendly?: boolean;
  friendlyLabel?: string;
}

export interface StandingRow {
  pos: number;
  club: string;
  P: number;
  W: number;
  D: number;
  L: number;
  GF: number;
  GA: number;
  Pts: number;
}

export interface ChampionsKnockoutMatch {
  home: string;
  away: string;
  score: string;
  winner?: string;
  et?: boolean;
  pens?: { H: number; A: number } | null;
  motm: string | null;
  pos?: [number, number];
  shots?: [number, number];
  sot?: [number, number];
  xg?: [number, number];
  corners?: [number, number];
  fouls?: [number, number];
  bigChances?: [number, number];
  goalTypes?: {
    H: Partial<Record<GoalType, number>>;
    A: Partial<Record<GoalType, number>>;
  };
  shotTypes?: {
    H: Partial<Record<GoalType, ShotTypeEntry>>;
    A: Partial<Record<GoalType, ShotTypeEntry>>;
  };
  ev?: MatchEventTuple[];
  ratings?: Record<string, number>;
  isDerby?: boolean;
  rivalryLabel?: string;
  rivalryIntensity?: number;
  week?: number;
  season?: number;
  competition?: string;
  stage?: string;
  iconicGoals?: IconicGoalRecord[];
}

export interface ChampionsData {
  groups: Record<string, StandingRow[]>;
  group_results: Record<string, Array<{ h: string; a: string; sc: string } | MatchResult>>;
  semis: ChampionsKnockoutMatch[];
  final: ChampionsKnockoutMatch;
  champion: string;
  runner_up: string;
}

export interface CupData {
  groups: Record<string, StandingRow[]>;
  group_results: Record<string, MatchResult[][]>;
  knockout: Record<string, ChampionsKnockoutMatch[]>;
  champion: string;
}

export interface WorldCupData {
  year: number;
  groups: Record<string, StandingRow[]>;
  group_results: Record<string, MatchResult[][]>;
  knockout: {
    R16: ChampionsKnockoutMatch[];
    QF: ChampionsKnockoutMatch[];
    SF: ChampionsKnockoutMatch[];
    THIRD_PLACE: ChampionsKnockoutMatch[];
    FINAL: ChampionsKnockoutMatch[];
  };
  champion: string;
  runner_up: string;
  third_place: string;
  fourth_place: string;
  awards: WorldCupAwards;
  squads?: Record<string, string[]>;
}

export interface NationsLeagueSeasonData {
  cycleId: string;
  phase: 'YEAR_1_GROUPS' | 'YEAR_2_FINALS';
  leagueA: Record<string, { standings: StandingRow[]; matches: MatchResult[]; upcomingFixtures?: Array<[string, string]> }>;
  leagueB: Record<string, { standings: StandingRow[]; matches: MatchResult[]; upcomingFixtures?: Array<[string, string]> }>;
  finalFour?: {
    semis: ChampionsKnockoutMatch[];
    third_place?: ChampionsKnockoutMatch;
    final: ChampionsKnockoutMatch;
  };
  champion?: string | null;
  runner_up?: string | null;
  promoted?: string[];
  relegated?: string[];
  awards?: RegionalTournamentAwards | null;
}

export interface AlloverLeagueSeasonData {
  cycleId: string;
  phase: 'YEAR_1_GROUPS' | 'YEAR_2_FINALS';
  groups: Record<string, { standings: StandingRow[]; matches: MatchResult[]; upcomingFixtures?: Array<[string, string]> }>;
  knockout?: {
    QF: ChampionsKnockoutMatch[];
    SF: ChampionsKnockoutMatch[];
    FINAL: ChampionsKnockoutMatch[];
  };
  champion?: string | null;
  runner_up?: string | null;
  awards?: RegionalTournamentAwards | null;
}

export interface MatchesDatabase {
  year: number;
  leagues: Record<
    string,
    {
      name: string;
      champion: string | null;
      weeks: MatchResult[][];
    }
  >;
  champions_cup: ChampionsData | null;
  second_champions_cup?: ChampionsData | null;
  cup: CupData | null;
  custom_cups?: Record<string, DynamicCupData>;
  domestic_cups?: Record<string, DomesticCupData>;
  world_cup?: WorldCupData | null;
  nations_league?: NationsLeagueSeasonData | null;
  allover_league?: AlloverLeagueSeasonData | null;
  friendlies?: Array<{ week: number; matches: MatchResult[] }>;
}

export interface BallonDorCandidate {
  id?: string;
  rank: number;
  name: string;
  club: string;
  league: string;
  position: string;
  age: number;
  overall: number;
  apps: number;
  goals: number;
  assists: number;
  motm: number;
  avg_rating: number;
  prestige: number;
  votes: number;
  vote_pct: number;
  cup_run: string | null;
  champions_run: string | null;
  league_pos: number | undefined;
  intl_run?: string | null;
  intl_caps?: number;
  intl_goals?: number;
  intl_assists?: number;
}

export interface BallonDorResult {
  top_10: BallonDorCandidate[];
  top_100?: BallonDorCandidate[];
  winner: string | null;
  num_coaches: number;
}

export interface LeagueAwardBlock {
  golden_boot: { name: string; club: string; g: number };
  golden_glove: { name: string; club: string; cs: number } | null;
  playmaker: { name: string; club: string; a: number };
  player_of_season: { name: string; club: string; r: number };
  young_player: { name: string; club: string; age: number; r: number } | null;
  top5_contenders: Array<{
    name: string;
    club: string;
    pos: string;
    age: number;
    apps: number;
    g: number;
    a: number;
    motm: number;
    r: number;
  }>;
}

export interface ChampionsAwards {
  golden_boot: { name: string; club: string; g: number };
  mvp: { name: string; club: string; r: number } | null;
  golden_glove: { name: string; club: string; cs: number } | null;
}

export interface CareerLeaderEntry {
  name: string;
  status: 'active' | 'retired';
  age: number;
  club: string;
  league: string;
  position: string;
  retired_year?: number;
  career: CareerStats;
}

export interface SeasonTransferEntry extends TransferRecord {
  player_name: string;
  player_pos: string;
  current_club: string;
  current_league: string;
  career_bdor_wins_now: number;
}

export interface RejectedTransferRecord {
  season: number;
  window: string;
  player_name: string;
  player_pos: string;
  player_ovr: number;
  from: string;
  to: string;
  offered_fee: number; // $M
  valuation: number; // $M
  reason: string;
}

export interface SignificantInjuryEntry {
  name: string;
  club: string;
  league: string;
  overall: number;
  position: string;
  age: number;
  weeks_out: number;
  competition: string;
  career_ending?: boolean;
  diagnosis?: string;
}

export interface TrajectoryEntry {
  club: string;
  league: string;
  current: number;
  past_worst?: number;
  past_best?: number;
  past_years: number[];
}

export interface YearbookDigest {
  year: number;
  isCupYear: boolean;
  isWorldCupYear?: boolean;
  hasMatchesDb: boolean;
  activeCount: number;
  retiredTotalCount: number;
  retiredThisYear: Array<{
    name: string;
    age: number;
    club: string;
    league: string;
    overall: number;
    peak_overall?: number;
    position: string;
    career_apps: number;
    career_goals: number;
    career_assists: number;
    career_seasons: number;
    career_motm: number;
    career_champions_cup_wins: number;
    career_ballon_dor_wins: number;
    career_xg: number;
    retirement_reason?: RetirementReason;
    retirement_detail?: string;
  }>;
  totalNewgens: number;
  standings: Record<string, { name: string; tier?: 1 | 2; table: StandingRow[] }>;
  preSeasonPredictions: Record<string, Record<string, number>>;
  championsAwards: ChampionsAwards | null;
  secondChampionsAwards?: ChampionsAwards | null;
  cupAwards: { golden_boot: { name: string; club: string; g: number }; champion: string } | null;
  promotionsRelegations?: Record<string, PromotionRelegationSummary>;
  worldCupSummary?: {
    champion: string;
    runner_up: string;
    third_place: string;
    fourth_place: string;
    awards: WorldCupAwards;
  } | null;
  nationsLeagueSummary?: {
    cycleId: string;
    phase: 'YEAR_1_GROUPS' | 'YEAR_2_FINALS';
    champion?: string | null;
    runner_up?: string | null;
    promoted?: string[];
    relegated?: string[];
    awards?: RegionalTournamentAwards | null;
  } | null;
  alloverLeagueSummary?: {
    cycleId: string;
    phase: 'YEAR_1_GROUPS' | 'YEAR_2_FINALS';
    champion?: string | null;
    runner_up?: string | null;
    awards?: RegionalTournamentAwards | null;
  } | null;
  fifaRankings?: Array<{
    rank: number;
    nation: string;
    code: string;
    confederation: Confederation;
    points: number;
    division?: 'A' | 'B';
    worldCupTitles: number;
  }>;
  internationalRetirements?: Array<{
    name: string;
    nation: string;
    age: number;
    overall: number;
    caps: number;
    goals: number;
    club: string;
  }>;
  customCupAwards?: Record<
    string,
    {
      name: string;
      shortName: string;
      champion: string;
      runner_up: string;
      golden_boot?: { name: string; club: string; g: number };
      mvp?: { name: string; club: string; r: number } | null;
      color: string;
    }
  >;
  domesticCupAwards?: Record<string, DomesticCupAwardSummary>;
  thisSeasonLoans?: LoanAgreementRecord[];
  leagueAwards: Record<string, LeagueAwardBlock>;
  globalBoot: { name: string; club: string; league: string; goals: number; assists: number } | null;
  managerOfSeason: {
    league: string;
    club: string;
    delta: number;
    predicted: number;
    actual: number;
    manager: string;
    style: string;
  } | null;
  ballonDor: BallonDorResult | null;
  goldenBoy?: GoldenBoyCandidate[];
  worldTots?: TeamOfTheSeasonXI | null;
  leagueTots?: Record<string, TeamOfTheSeasonXI>;
  topScorers: Array<{
    name: string;
    club: string;
    league: string;
    goals: number;
    xg: number;
    assists: number;
    avg: number;
  }>;
  clinicalFinishers: Array<{
    name: string;
    club: string;
    league: string;
    goals: number;
    xg: number;
    diff: number;
  }>;
  moraleBoard: Array<{ morale: number; club: string; league: string }>;
  richestMove: SeasonTransferEntry | null;
  worldHealth?: WorldHealthStats;
  repChanges?: RepChangeEntry[];
  leaderboards: {
    goals: CareerLeaderEntry[];
    apps: CareerLeaderEntry[];
    assists: CareerLeaderEntry[];
    motm: CareerLeaderEntry[];
    clean_sheets: CareerLeaderEntry[];
    xg: CareerLeaderEntry[];
    ballon_dor: CareerLeaderEntry[];
  };
  thisSeasonTransfers: SeasonTransferEntry[];
  rejectedTransfers?: RejectedTransferRecord[];
  significantInjuries: SignificantInjuryEntry[];
  trajectoryClimbers: TrajectoryEntry[];
  trajectoryFallers: TrajectoryEntry[];
  trophyCabinet: Array<{
    club: string;
    league: string;
    league_titles: number;
    tier2_titles?: number;
    domestic_cups?: number;
    champions: number;
    champions_finals: number;
    second_champions?: number;
    cwc: number;
    custom_cups?: number;
    total: number;
  }>;
  seasonMilestones: Array<{
    player: string;
    club: string;
    age: number;
    milestone: string;
    stat: string;
    value: number;
  }>;
  twilightPlayers: Array<{
    name: string;
    age: number;
    club: string;
    league: string;
    overall: number;
    position: string;
    career_apps: number;
    career_goals: number;
    career_assists: number;
    career_seasons: number;
    career_motm: number;
  }>;
  retiredBdorWinners: RetiredPlayer[];
  headlines: string[];
  notableMatches: Array<{ league: string; home: string; away: string; score: string; margin: number }>;
  newRecords: Array<{ record: string; value: number; year: number; player?: string; club?: string; team?: string; home?: string; away?: string; score?: string }>;
  facilityUpgrades?: Array<{
    club: string;
    league: string;
    facility: string;
    from: number;
    to: number;
    costM: number;
    culture: BoardCulture;
  }>;
  facilityDowngrades?: Array<{
    club: string;
    league: string;
    facility: string;
    from: number;
    to: number;
    savedUpkeepM: number;
    reason: string;
  }>;
  abandonedFacilitiesCount?: number;
  boardActions?: Array<{
    club: string;
    league: string;
    category: BoardActionLog['category'];
    summary: string;
  }>;
  managerChanges?: ManagerChangeEvent[];
  puskas?: PuskasContender | null;
  puskasTop5?: PuskasContender[];
  iconicGoals?: IconicGoalRecord[];
  seasonHattricks?: HistoricalHattrickRecord[];
}

export interface SeasonTalkTake {
  hook: string;
  commentary: string;
  subject?: string;
  subjectType?: 'player' | 'club';
}

export interface SeasonTalkData {
  year: number;
  opener: string;
  takes: SeasonTalkTake[];
  outro: string;
  generatedAt: string;
}

export interface SeasonBundle {
  saveId: string;
  year: number;
  state: StateFile;
  matchesDb: MatchesDatabase | null;
  digest: YearbookDigest;
  yearbookText: string;
  seasonTalk?: SeasonTalkData;
  updatedAt: string;
}

export interface SaveSlot {
  id: string;
  name: string;
  years: number[];
  latestYear: number;
  currentWeek?: number;
  weeksByYear?: Record<number, number[]>;
  seasonUpdatedAt?: Record<number, string>;
  createdAt: string;
  updatedAt: string;
}

export type AppSection = 'overview' | 'database' | 'competitions' | 'awards' | 'records' | 'testing';

export type CompetitionProfileKind =
  | 'champions_cup'
  | 'second_champions_cup'
  | 'cwc'
  | 'world_cup'
  | 'nations_league'
  | 'allover_league'
  | 'domestic_cup';

export type InspectorTarget =
  | { kind: 'player'; name: string; club?: string; league?: string; retired?: boolean; id?: string }
  | { kind: 'club'; name: string; league?: string }
  | { kind: 'manager'; id?: string; name: string; club?: string; league?: string; status?: 'active' | 'pool' | 'retired' }
  | { kind: 'nation'; name: string }
  | { kind: 'league'; code: string }
  | { kind: 'competition'; compType: CompetitionProfileKind; id?: string; seasonYear?: number }
  | { kind: 'match'; match: MatchResult; title: string; subtitle?: string };

export interface AiChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: string;
  isSystem?: boolean;
  isError?: boolean;
  retryPrompt?: string;
}

// ==========================================
// SANDBOX / FM PRE-GAME EDITOR TYPES
// ==========================================

export interface CustomTacticalStyle {
  id: string;
  name: string;
  description?: string;
  // Sliders (1 to 5)
  attackingWidth: number; // 1 (Very Narrow) .. 5 (Very Wide)
  tempo: number; // 1 (Much Slower) .. 5 (Much Higher)
  passingDirectness: number; // 1 (Shorter) .. 5 (Direct)
  defensiveLine: number; // 1 (Much Deeper) .. 5 (Much Higher)
  pressingIntensity: number; // 1 (Less Urgent) .. 5 (Much More Urgent)
  creativeFreedom: number; // 1 (Disciplined) .. 5 (Expressive)
  timeWasting: number; // 1 (Never) .. 5 (Frequently)
  // Specific Instructions
  playOutOfDefence: boolean;
  workBallIntoBox: boolean;
  shootOnSight: boolean;
  hitEarlyCrosses: boolean;
  counterPress: boolean;
  counterAttack: boolean;
  lowBlock: boolean;
  preventShortGkDistribution: boolean;
  offsideTrap: boolean;
  runAtDefence: boolean;
  overlapUnderlap: boolean;
  // Preferred Formations
  preferredInFormation?: string;
  preferredOutFormation?: string;
  // Simulation Modifiers
  modAtt: number;
  modMid: number;
  modDef: number;
}

export interface CustomFormationSlot {
  slotPos: string;
  x: number; // 0..100 horizontal
  y: number; // 0..100 vertical
}

export interface CustomFormation {
  name: string;
  slots: CustomFormationSlot[]; // Exactly 11 slots
}

export interface CustomPlayerTemplate {
  id: string;
  name: string;
  shortName?: string;
  nationality: string;
  position: string;
  squad_role: SquadRole | string;
  overall: number;
  potential: number;
  age: number;
  height_cm: number;
  preferred_foot: string;
  contract_years_remaining: number;
  weekly_wage?: number;
  release_clause?: number | null;
  market_value: number;
  recent_ratings?: number[];
  traits: string[];
  backup_position?: string | null;
  backup_skill?: number;
  club_trained_position?: string | null;
  club_trained_skill?: number;
  club_trained_by?: string | null;
  attributes: PlayerAttributes;
}

export interface CustomClubTemplate {
  id: string;
  name: string;
  short_name: string;
  reputation: number; // 1.0 .. 5.0
  playing_style: string;
  in_possession_formation: string;
  out_of_possession_formation: string;
  stadium: { name: string; capacity: number };
  manager: {
    name: string;
    age: number;
    preferred_style: string;
    tactic_bonus: { att: number; mid: number; def: number };
    tactical_dna?: TacticalDNA;
    adaptability?: number;
  };
  academy_rating: number;
  facilities?: ClubFacilities;
  coaches?: ClubCoach[];
  medical_staff?: ClubMedicalStaff[];
  board?: ClubBoard;
  colors: { primary: string; secondary: string };
  trophies?: ClubTrophies;
  finances?: ClubFinances;
  morale?: number;
  squad_size?: number;
  players: CustomPlayerTemplate[];
}

export interface CustomLeagueTemplate {
  code: string;
  name: string;
  country?: string;
  reputation?: number;
  tier?: number;
  paired_league?: string;
  promotion_spots?: number;
  relegation_spots?: number;
  clubs: Record<string, CustomClubTemplate>;
}

export type CupQualificationType =
  | 'ALL_CLUBS'
  | 'TOP_N_PER_LEAGUE'
  | 'TOP_N_TOTAL_BY_REP'
  | 'SPECIFIC_LEAGUES'
  | 'LEAGUE_CHAMPIONS_ONLY'
  | 'MANUAL_CLUBS';

export type CupFormatType =
  | 'KNOCKOUT_ONLY'
  | 'GROUP_STAGE_THEN_KNOCKOUT'
  | 'ROUND_ROBIN_LEAGUE'
  | 'SUPER_CUP_SINGLE_MATCH';

export type CupTiebreaker = 'GD' | 'H2H' | 'GF';
export type CupExtraTimeRule = 'EXTRA_TIME_AND_PENS' | 'STRAIGHT_PENS' | 'NO_PENS';
export type CupKnockoutLegs = 'SINGLE_LEG' | 'TWO_LEGS';
export type CupFrequency = 'ANNUAL' | 'BIENNIAL' | 'QUADRENNIAL';

export interface CustomCupTemplate {
  id: string;
  name: string;
  shortName: string;
  description: string;
  reputation: number; // 1.0 to 5.0
  color: string; // Hex color for badge/theme (e.g. #F59E0B)
  frequency: CupFrequency; // ANNUAL, BIENNIAL, QUADRENNIAL

  // Qualification Rules
  qualificationType: CupQualificationType;
  targetTeamsCount: number; // e.g. 2, 4, 8, 12, 16, 32, 64
  topNPerLeague?: number; // e.g. 2 or 4
  eligibleLeagueCodes?: string[]; // e.g. ['RPL', 'EUL']
  manualClubNames?: string[]; // Specific club names if MANUAL_CLUBS
  seeding: 'REPUTATION' | 'LEAGUE_POS' | 'UNSEEDED';

  // Format Structure
  formatType: CupFormatType;

  // Group Stage Rules (if formatType === 'GROUP_STAGE_THEN_KNOCKOUT' or 'ROUND_ROBIN_LEAGUE')
  groupCount?: number; // e.g. 2, 4, 8
  teamsPerGroup?: number; // e.g. 3, 4, 6
  groupLegs?: 1 | 2; // Single round-robin or Home & Away
  advancingPerGroup?: number; // e.g. 1, 2
  tiebreaker?: CupTiebreaker;

  // Knockout Rules
  knockoutLegs: CupKnockoutLegs;
  extraTimeRule: CupExtraTimeRule;
  awayGoalsRule: boolean;
  neutralFinal: boolean;
  hasThirdPlacePlayoff: boolean;

  // Regulations & Prize Rules
  maxSubs: 3 | 5;
  extraSubInET: boolean;
  foreignPlayerLimit?: number; // 0 for none, or e.g. 5
  prizeMoneyWinnerMln: number; // e.g. 50 (millions)
  prizeMoneyRunnerUpMln: number; // e.g. 25
}

export interface DynamicCupData {
  id: string;
  name: string;
  shortName: string;
  reputation: number;
  color: string;
  groups?: Record<string, StandingRow[]>;
  group_results?: Record<string, MatchResult[]>;
  rounds: Record<string, ChampionsKnockoutMatch[]>; // e.g. "Round of 16", "Quarter-Finals", "Semi-Finals", "Final"
  champion: string;
  runner_up: string;
  golden_boot?: { name: string; club: string; g: number };
  mvp?: { name: string; club: string; r: number } | null;
}

export interface CustomDatabase {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  isDefault?: boolean;
  leagues: Record<string, CustomLeagueTemplate>;
  cups: Record<string, CustomCupTemplate>;
  formations: Record<string, CustomFormation>;
  tacticalStyles: Record<string, CustomTacticalStyle>;
  freeAgents: CustomPlayerTemplate[];
}
