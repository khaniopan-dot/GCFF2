import {
  ALL_32_NATION_NAMES,
  GK_ATTRS,
  LEAGUE_NATION_MAP,
  NATIONAL_TEAMS_32,
  NATIONAL_TEAM_BY_NAME,
  NON_DEV_ATTRS,
  STYLE_FORMS,
  computeDeterministicAdaptability,
  deriveManagerTacticalDNA,
  getLeagueTier,
  getPairedLeague,
} from './constants';
import {
  blankCareerInternationalStats,
  blankSeasonInternationalStats,
  clamp,
  createInitialNationsMap,
  generatePlayer,
  pickNameWithNationality,
} from './generator';
import { RNG } from './rng';
import type {
  AlloverLeagueSeasonData,
  ChampionsKnockoutMatch,
  Club,
  CycleGroupBucket,
  CyclePlayerAccum,
  IconicGoalRecord,
  InternationalCycleState,
  MatchResult,
  NationalTeamState,
  NationsLeagueSeasonData,
  Player,
  RegionalTournamentAwards,
  StandingRow,
  StateFile,
  WorldCupAwards,
  WorldCupData,
} from '../types/gcff';

export type MatchSimFn = (
  homeName: string,
  awayName: string,
  hInfo: Club,
  aInfo: Club,
  rng: RNG,
  isKnockout?: boolean,
  bucket?: 'league' | 'cup' | 'champions' | 'second_champions' | 'world_cup' | 'nations_league' | 'allover_league',
  matchLabel?: string,
  matchOpts?: {
    allowExtraTime?: boolean;
    allowPenalties?: boolean;
    maxSubs?: number;
    extraSubInET?: boolean;
    neutralVenue?: boolean;
    season?: number;
    week?: number;
    competitionLabel?: string;
    stage?: string;
    onIconicGoal?: (g: IconicGoalRecord) => void;
  }
) => MatchResult;

export interface InternationalSimDeps {
  simulateMatch: MatchSimFn;
  onIconicGoal?: (g: IconicGoalRecord) => void;
}

const DEF_POSITIONS = new Set(['CB', 'LB', 'RB']);
const MID_POSITIONS = new Set(['CDM', 'CM', 'CAM', 'LM', 'RM']);
const FWD_POSITIONS = new Set(['LW', 'RW', 'ST']);

function playerKey(p: Pick<Player, 'id' | 'name'>): string {
  return p.id || p.name;
}

export function ensureNationsInitialized(state: StateFile, season: number, rng?: RNG): Record<string, NationalTeamState> {
  const defaults = createInitialNationsMap(season, rng);
  if (!state.nations || Object.keys(state.nations).length < 32) {
    state.nations = state.nations || {};
    for (const [name, spec] of Object.entries(defaults)) {
      if (!state.nations[name]) state.nations[name] = spec;
    }
  }
  for (const [name, nat] of Object.entries(state.nations)) {
    if (nat.confederation !== 'Europe' && nat.nations_league_division) {
      delete nat.nations_league_division;
    } else if (nat.confederation === 'Europe' && !nat.nations_league_division) {
      nat.nations_league_division = defaults[name]?.nations_league_division || 'B';
    }
    if (nat.manager) {
      if (!nat.manager.tactical_dna) {
        nat.manager.tactical_dna = deriveManagerTacticalDNA(
          nat.playing_style || 'Balanced',
          nat.in_possession_formation || '4-3-3',
          nat.manager.preferred_style
        );
      }
      if (nat.manager.adaptability === undefined || nat.manager.adaptability === null) {
        const natRep = Math.min(5.0, Math.max(2.5, ((nat.ranking_points || 1600) - 1250) / 140));
        nat.manager.adaptability = computeDeterministicAdaptability(
          nat.manager.name || name,
          natRep,
          nat.manager.preferred_style
        );
      }
    }
  }
  recomputeWorldRanks(state.nations, season);
  return state.nations;
}

export function recomputeWorldRanks(nations: Record<string, NationalTeamState>, season?: number): void {
  const ordered = Object.values(nations).sort(
    (a, b) => b.ranking_points - a.ranking_points || a.name.localeCompare(b.name)
  );
  ordered.forEach((nat, idx) => {
    nat.world_rank = idx + 1;
    if (season !== undefined) {
      nat.rank_history = nat.rank_history || {};
      nat.rank_history[String(season)] = idx + 1;
    }
  });
}

function updateFifaRankingsAfterMatch(
  homeNat: NationalTeamState,
  awayNat: NationalTeamState,
  match: MatchResult,
  importanceWeight: number
): void {
  const dr = homeNat.ranking_points - awayNat.ranking_points;
  const expectedH = 1 / (1 + Math.pow(10, -dr / 600));
  const expectedA = 1 - expectedH;

  let actualH = 0.5;
  let actualA = 0.5;
  if (match.hg > match.ag) {
    actualH = 1.0;
    actualA = 0.0;
  } else if (match.ag > match.hg) {
    actualH = 0.0;
    actualA = 1.0;
  } else if (match.pens) {
    if (match.winner === homeNat.name) {
      actualH = 0.75;
      actualA = 0.5;
    } else if (match.winner === awayNat.name) {
      actualH = 0.5;
      actualA = 0.75;
    }
  }

  const gdBonus = Math.min(0.45, Math.max(0, Math.abs(match.hg - match.ag) - 1) * 0.12);
  const weight = importanceWeight * (1 + gdBonus);

  homeNat.ranking_points = Math.max(
    1100,
    Math.round((homeNat.ranking_points + weight * (actualH - expectedH)) * 10) / 10
  );
  awayNat.ranking_points = Math.max(
    1100,
    Math.round((awayNat.ranking_points + weight * (actualA - expectedA)) * 10) / 10
  );
}

export function resetSeasonInternationalStatsForNewSeason(state: StateFile): void {
  for (const lg of Object.values(state.players || {})) {
    for (const club of Object.values(lg.clubs || {})) {
      for (const p of club.players || []) {
        p.seasonInternationalStats = blankSeasonInternationalStats();
        if (!p.internationalStats) p.internationalStats = blankCareerInternationalStats();
      }
    }
  }
  for (const nat of Object.values(state.nations || {})) {
    for (const rp of nat.reserve_players || []) {
      rp.seasonInternationalStats = blankSeasonInternationalStats();
      if (!rp.internationalStats) rp.internationalStats = blankCareerInternationalStats();
    }
  }
}

export function progressAndRetireReserves(state: StateFile, season: number, rng: RNG): void {
  for (const nat of Object.values(state.nations || {})) {
    const survivors: Player[] = [];
    for (const rp of nat.reserve_players || []) {
      rp.age += 1;
      if (rp.age >= 29) {
        rp.overall = Math.max(60, rp.overall - rng.randint(1, 2));
      } else if (rp.age <= 24 && rp.overall < (rp.potential || rp.overall + 3)) {
        rp.overall = Math.min(rp.potential || 80, rp.overall + rng.randint(0, 2));
      }
      rp.condition = 100;
      rp.sharpness = 75;
      if (rp.age <= 32) {
        survivors.push(rp);
      }
    }
    nat.reserve_players = survivors;
    // Reset national morale softly toward 75 each season
    nat.morale = Math.round((75.0 + ((nat.morale ?? 75.0) - 75.0) * 0.5) * 10) / 10;
  }
}

export function processInternationalRetirements(
  state: StateFile,
  season: number,
  rng: RNG
): Array<{ name: string; nation: string; age: number; overall: number; caps: number; goals: number; club: string }> {
  const nations = ensureNationsInitialized(state, season, rng);
  const isWorldCupYear = season % 4 === 2;
  const isPostWorldCupYear = season % 4 === 3;

  // Gather active club players by nation to determine each nation's squad threshold OVR
  const poolByNation: Record<string, Array<{ player: Player; club: string; league: string }>> = {};
  for (const n of ALL_32_NATION_NAMES) poolByNation[n] = [];

  for (const [lgCode, lg] of Object.entries(state.players || {})) {
    for (const [cname, club] of Object.entries(lg.clubs || {})) {
      for (const p of club.players || []) {
        if (!p.internationalRetired && poolByNation[p.nationality]) {
          poolByNation[p.nationality].push({ player: p, club: cname, league: lgCode });
        }
      }
    }
  }

  const retiredNow: Array<{
    name: string;
    nation: string;
    age: number;
    overall: number;
    caps: number;
    goals: number;
    club: string;
  }> = [];

  for (const [nationName, entries] of Object.entries(poolByNation)) {
    const sorted = [...entries].sort((a, b) => b.player.overall - a.player.overall);
    const thresholdIdx = Math.min(Math.max(0, sorted.length - 1), 24);
    const nationThresholdOvr = sorted.length >= 20 ? sorted[thresholdIdx].player.overall : 72;

    for (const { player: p, club } of entries) {
      if (p.internationalRetired) continue;
      const age = p.age;
      const isGk = p.position === 'GK';

      let prob = 0;
      if (age >= 35) {
        prob = isGk && p.overall >= 85 ? 0.65 : 1.0;
      } else if (age === 34) {
        prob = isGk && p.overall >= 85 ? 0.45 : 0.78;
      } else if (age === 33) {
        prob = 0.52;
      } else if (age === 32) {
        prob = 0.28;
      } else if (age === 31) {
        prob = 0.14;
      } else if (age === 30) {
        prob = 0.04;
      }

      // Drop below national squad threshold accelerates international retirement
      if (age >= 29 && p.overall < nationThresholdOvr - 4) {
        prob = Math.max(prob, age >= 31 ? 0.72 : age === 30 ? 0.55 : 0.35);
      }

      if (prob <= 0) continue;
      if (isWorldCupYear && age <= 33 && p.overall >= nationThresholdOvr - 2) {
        prob *= 0.65;
      } else if (isPostWorldCupYear && age >= 31) {
        prob = Math.min(1.0, prob + 0.12);
      }

      if (rng.random() < prob) {
        p.internationalRetired = true;
        p.internationalRetiredYear = season;
        const intl = p.internationalStats;
        if ((intl?.caps || 0) >= 5 || p.overall >= 79) {
          retiredNow.push({
            name: p.name,
            nation: nationName,
            age: p.age,
            overall: p.overall,
            caps: intl?.caps || 0,
            goals: intl?.goals || 0,
            club,
          });
        }
      }
    }

    // Reserve players retire slightly earlier once past 31
    const nat = nations[nationName];
    if (nat?.reserve_players) {
      for (const rp of nat.reserve_players) {
        if (!rp.internationalRetired && rp.age >= 31 && rng.random() < 0.35) {
          rp.internationalRetired = true;
          rp.internationalRetiredYear = season;
        }
      }
    }
  }

  retiredNow.sort((a, b) => b.caps - a.caps || b.overall - a.overall);
  return retiredNow;
}

function collectUsedPlayerNames(state: StateFile): Set<string> {
  const used = new Set<string>();
  for (const rp of state.retired_players || []) if (rp.name) used.add(rp.name);
  for (const lg of Object.values(state.players || {})) {
    for (const c of Object.values(lg.clubs || {})) {
      for (const p of c.players || []) used.add(p.name);
    }
  }
  for (const nat of Object.values(state.nations || {})) {
    for (const rp of nat.reserve_players || []) used.add(rp.name);
  }
  return used;
}

function generateReserveForNation(
  nation: NationalTeamState,
  position: string,
  usedNames: Set<string>,
  season: number,
  counter: number,
  rng: RNG
): Player {
  const [name] = pickNameWithNationality(usedNames, rng, nation.name, true);
  const spec = NATIONAL_TEAM_BY_NAME[nation.name];
  const rankTierOvr =
    nation.ranking_points >= 1750
      ? 'Important'
      : nation.ranking_points >= 1650
      ? 'Starting'
      : nation.ranking_points >= 1580
      ? 'Squad'
      : 'Fringe';
  const role = rng.random() < 0.35 ? rankTierOvr : nation.ranking_points >= 1650 ? 'Squad' : 'Fringe';
  const age = rng.randint(19, 28);
  const domesticLabel = spec?.domesticLeague
    ? `${nation.name} Domestic (${spec.domesticLeague})`
    : `${nation.name} Domestic XI`;

  const reserve = generatePlayer(
    `NAT_${nation.code}_RES`,
    domesticLabel,
    season,
    counter,
    name,
    nation.name,
    position,
    age,
    role,
    nation.playing_style || 'Balanced',
    rng
  );
  // Keep reserve OVR realistic (~66-79) so genuine club stars always take precedence
  if (reserve.overall > 78) {
    const cap = rng.randint(72, 78);
    const delta = cap - reserve.overall;
    reserve.overall = cap;
    reserve.peak_overall = cap;
    for (const k of Object.keys(reserve.attributes)) {
      if (NON_DEV_ATTRS.has(k)) continue;
      if (reserve.position !== 'GK' && GK_ATTRS.has(k)) continue;
      reserve.attributes[k] = Math.max(25, Math.min(92, reserve.attributes[k] + delta));
    }
  }
  reserve.is_national_reserve = true;
  reserve.domestic_club_label = domesticLabel;
  return reserve;
}

export function selectNationalSquad(
  nation: NationalTeamState,
  state: StateFile,
  season: number,
  rng: RNG,
  usedNames?: Set<string>
): Player[] {
  const namesSet = usedNames || collectUsedPlayerNames(state);
  const domesticLeague = nation.domesticLeague;

  interface Candidate {
    player: Player;
    score: number;
    isReserve: boolean;
  }

  const candidates: Candidate[] = [];
  const seenKeys = new Set<string>();

  const scoreCandidate = (p: Player, lgCode: string | null): number => {
    let score = p.overall;
    const lgTier = lgCode ? getLeagueTier(lgCode, state.players?.[lgCode]) : 1;
    // +4 OVR domestic league selection preference bonus (Tier 1), and Tier 2 competition penalty
    if (lgTier === 1 && domesticLeague && lgCode === domesticLeague) {
      score += 4.0;
    } else if (lgTier === 2) {
      score -= 5.5;
      if (domesticLeague && lgCode === getPairedLeague(domesticLeague)) {
        score += 1.0;
      }
    }
    const inj = p.season_stats?.injured_weeks || 0;
    if (inj > 0) score -= 24.0;

    const s = p.season_stats;
    if (s && s.apps >= 4 && s.rating_count > 0) {
      const avgR = s.rating_sum / s.rating_count;
      score += Math.max(-2.0, Math.min(3.0, (avgR - 6.85) * 2.5));
    }
    score += rng.uniform(-0.8, 0.8);
    return score;
  };

  for (const [lgCode, lg] of Object.entries(state.players || {})) {
    for (const club of Object.values(lg.clubs || {})) {
      for (const p of club.players || []) {
        if (p.nationality !== nation.name) continue;
        if (p.internationalRetired || p.career_ending_injury) continue;
        const key = playerKey(p);
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);
        candidates.push({
          player: p,
          score: scoreCandidate(p, lgCode),
          isReserve: false,
        });
      }
    }
  }

  for (const rp of nation.reserve_players || []) {
    if (rp.nationality !== nation.name) continue;
    if (rp.internationalRetired) continue;
    const key = playerKey(rp);
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    candidates.push({
      player: rp,
      // Reserves are domestic-based, but scored conservatively below club stars
      score: rp.overall + (domesticLeague ? 1.5 : 0) + ((rp.season_stats?.injured_weeks || 0) > 0 ? -24 : 0),
      isReserve: true,
    });
  }

  candidates.sort((a, b) => b.score - a.score || b.player.overall - a.player.overall);

  // Pick 25-man balanced squad: 3 GK, 8 DEF, 8 MID, 6 FWD
  const squad: Player[] = [];
  const pickedKeys = new Set<string>();

  const pickByBucket = (
    countNeeded: number,
    predicate: (pos: string) => boolean,
    fallbackPosList: string[]
  ) => {
    const picked: Player[] = [];
    for (const c of candidates) {
      if (picked.length >= countNeeded) break;
      const k = playerKey(c.player);
      if (pickedKeys.has(k)) continue;
      if (predicate(c.player.position)) {
        picked.push(c.player);
        pickedKeys.add(k);
      }
    }
    // Safety Net: auto-generate realistic domestic reserves if nation lacks depth in this line
    let safetyCounter = (nation.reserve_players?.length || 0) + 1;
    while (picked.length < countNeeded) {
      const pos = fallbackPosList[(picked.length + safetyCounter) % fallbackPosList.length];
      const reserve = generateReserveForNation(nation, pos, namesSet, season, safetyCounter++, rng);
      nation.reserve_players = nation.reserve_players || [];
      nation.reserve_players.push(reserve);
      picked.push(reserve);
      pickedKeys.add(playerKey(reserve));
    }
    squad.push(...picked);
  };

  pickByBucket(3, (pos) => pos === 'GK', ['GK']);
  pickByBucket(8, (pos) => DEF_POSITIONS.has(pos), ['CB', 'CB', 'LB', 'RB']);
  pickByBucket(8, (pos) => MID_POSITIONS.has(pos), ['CM', 'CDM', 'CAM', 'CM']);
  pickByBucket(6, (pos) => FWD_POSITIONS.has(pos), ['ST', 'LW', 'RW', 'ST']);

  nation.current_squad_ids = squad.map((p) => playerKey(p));
  return squad;
}

function createNationClubFacade(nation: NationalTeamState, squad: Player[]): Club {
  return {
    id: nation.id,
    reputation: Math.min(5.0, Math.max(2.5, (nation.ranking_points - 1250) / 140)),
    playing_style: nation.playing_style || 'Balanced',
    in_possession_formation: nation.in_possession_formation || STYLE_FORMS.Balanced.in,
    out_of_possession_formation: nation.out_of_possession_formation || STYLE_FORMS.Balanced.out,
    stadium: { name: `${nation.name} National Stadium`, capacity: 65000 },
    manager: nation.manager,
    academy_rating: 0.75,
    colors: nation.colors,
    trophies: {
      league_titles: 0,
      champions_cup_titles: 0,
      champions_cup_finals: 0,
      cwc_titles: 0,
    },
    squad_size: squad.length,
    morale: nation.morale ?? 75.0,
    players: squad,
  };
}

function recoverInternationalSquadInjuries(squads: Record<string, Player[]>, nationNames?: string[]): void {
  const keys = nationNames || Object.keys(squads);
  for (const name of keys) {
    for (const p of squads[name] || []) {
      if (p.season_stats && (p.season_stats.injured_weeks || 0) > 0) {
        p.season_stats.injured_weeks -= 1;
      }
    }
  }
}

function recoverInternationalRoundFitness(
  squads: Record<string, Player[]>,
  matches: MatchResult[],
  nationNames?: string[]
): void {
  const playedNames = new Set<string>();
  for (const m of matches) {
    for (const pname of Object.keys(m.ratings || {})) playedNames.add(pname);
    for (const ev of m.ev || []) {
      if (ev[1] === 'S') {
        playedNames.add(ev[3]);
        playedNames.add(ev[4]);
      } else if (ev[1] === 'G') {
        playedNames.add(ev[3]);
        if (ev[4]) playedNames.add(ev[4]);
      }
    }
  }
  const keys = nationNames || Object.keys(squads);
  for (const name of keys) {
    for (const p of squads[name] || []) {
      if (!playedNames.has(p.name)) {
        p.condition = clamp((p.condition ?? 100) + 25, 20, 100);
        p.sharpness = clamp((p.sharpness ?? 75) - 3, 40, 100);
      }
    }
  }
}

function mapToKnockoutMatch(m: MatchResult): ChampionsKnockoutMatch {
  return {
    home: m.h,
    away: m.a,
    score: m.sc,
    winner: m.winner,
    et: m.et,
    pens: m.pens ?? null,
    motm: m.motm,
    pos: m.pos,
    shots: m.shots,
    sot: m.sot,
    xg: m.xg,
    corners: m.corners,
    fouls: m.fouls,
    bigChances: m.bigChances,
    goalTypes: m.goalTypes,
    shotTypes: m.shotTypes,
    ev: m.ev,
    ratings: m.ratings,
    ...(m.week !== undefined ? { week: m.week } : {}),
    ...(m.competition ? { competition: m.competition } : {}),
    ...(m.iconicGoals?.length ? { iconicGoals: m.iconicGoals } : {}),
  };
}

function sortStandingsRows(
  table: Record<string, Omit<StandingRow, 'pos' | 'club'>>,
  nations: Record<string, NationalTeamState>
): StandingRow[] {
  const ranked = Object.entries(table).sort((a, b) => {
    if (b[1].Pts !== a[1].Pts) return b[1].Pts - a[1].Pts;
    const gdA = a[1].GF - a[1].GA;
    const gdB = b[1].GF - b[1].GA;
    if (gdB !== gdA) return gdB - gdA;
    if (b[1].GF !== a[1].GF) return b[1].GF - a[1].GF;
    return (nations[b[0]]?.ranking_points ?? 1500) - (nations[a[0]]?.ranking_points ?? 1500);
  });
  return ranked.map(([club, st], idx) => ({ pos: idx + 1, club, ...st }));
}

function applyMatchToStandingsTable(
  table: Record<string, Omit<StandingRow, 'pos' | 'club'>>,
  m: MatchResult
): void {
  if (!table[m.h]) table[m.h] = { P: 0, W: 0, D: 0, L: 0, GF: 0, GA: 0, Pts: 0 };
  if (!table[m.a]) table[m.a] = { P: 0, W: 0, D: 0, L: 0, GF: 0, GA: 0, Pts: 0 };
  table[m.h].P += 1;
  table[m.a].P += 1;
  table[m.h].GF += m.hg;
  table[m.h].GA += m.ag;
  table[m.a].GF += m.ag;
  table[m.a].GA += m.hg;
  if (m.hg > m.ag) {
    table[m.h].W += 1;
    table[m.h].Pts += 3;
    table[m.a].L += 1;
  } else if (m.ag > m.hg) {
    table[m.a].W += 1;
    table[m.a].Pts += 3;
    table[m.h].L += 1;
  } else {
    table[m.h].D += 1;
    table[m.a].D += 1;
    table[m.h].Pts += 1;
    table[m.a].Pts += 1;
  }
}

function recordSquadCallUpHistory(
  squads: Record<string, Player[]>,
  season: number,
  tournamentName: string,
  bucketKey: 'world_cup' | 'nations_league' | 'allover_league'
): void {
  for (const [nationName, squad] of Object.entries(squads)) {
    for (const p of squad) {
      p.internationalStats = p.internationalStats || blankCareerInternationalStats();
      p.seasonInternationalStats = p.seasonInternationalStats || blankSeasonInternationalStats();
      const b = p.seasonInternationalStats[bucketKey];
      const apps = b?.apps || 0;
      const goals = b?.goals || 0;
      const assists = b?.assists || 0;
      const rc = b?.rating_count || 0;
      const avgR = rc > 0 ? Math.round(((b?.rating_sum || 0) / rc) * 100) / 100 : 0;

      const hist = (p.internationalStats.call_up_history = p.internationalStats.call_up_history || []);
      const existing = hist.find((e) => e.year === season && e.tournament === tournamentName);
      if (existing) {
        existing.apps = apps;
        existing.goals = goals;
        existing.assists = assists;
        existing.avg_rating = avgR;
      } else {
        hist.push({
          year: season,
          nation: nationName,
          tournament: tournamentName,
          apps,
          goals,
          assists,
          avg_rating: avgR,
        });
      }
    }
  }
}

function awardTournamentWinners(
  squad: Player[],
  trophyName: 'World Cup' | 'European Nations League' | 'Allover World League'
): void {
  for (const p of squad) {
    p.internationalStats = p.internationalStats || blankCareerInternationalStats();
    p.seasonInternationalStats = p.seasonInternationalStats || blankSeasonInternationalStats();
    p.seasonInternationalStats.trophies_won = p.seasonInternationalStats.trophies_won || [];
    if (!p.seasonInternationalStats.trophies_won.includes(trophyName)) {
      p.seasonInternationalStats.trophies_won.push(trophyName);
    }
    p.internationalStats.tournament_trophies += 1;
    if (trophyName === 'World Cup') p.internationalStats.world_cup_wins += 1;
    else if (trophyName === 'European Nations League') p.internationalStats.nations_league_wins += 1;
    else if (trophyName === 'Allover World League') p.internationalStats.allover_league_wins += 1;
  }
}

function roundRobinPairs(teams: string[], doubleRoundRobin = false): Array<Array<[string, string]>> {
  const list = [...teams];
  if (list.length < 2) return [];
  if (list.length % 2 === 1) list.push('__BYE__');
  const n = list.length;
  let rot = [...list];
  const rounds: Array<Array<[string, string]>> = [];
  for (let r = 0; r < n - 1; r++) {
    const md: Array<[string, string]> = [];
    for (let i = 0; i < n / 2; i++) {
      const a = rot[i];
      const b = rot[n - 1 - i];
      if (a !== '__BYE__' && b !== '__BYE__') {
        md.push(r % 2 === 0 ? [a, b] : [b, a]);
      }
    }
    rounds.push(md);
    rot = [rot[0], rot[rot.length - 1], ...rot.slice(1, -1)];
  }
  if (!doubleRoundRobin) return rounds;
  const secondHalf = rounds.map((md) => md.map(([h, a]) => [a, h] as [string, string]));
  return [...rounds, ...secondHalf];
}

function runSingleInternationalMatch(
  homeName: string,
  awayName: string,
  nations: Record<string, NationalTeamState>,
  squads: Record<string, Player[]>,
  rng: RNG,
  deps: InternationalSimDeps,
  isKnockout: boolean,
  bucket: 'world_cup' | 'nations_league' | 'allover_league',
  matchLabel: string,
  importanceWeight: number,
  neutralVenue: boolean,
  season?: number,
  week?: number
): MatchResult {
  const hNat = nations[homeName];
  const aNat = nations[awayName];
  const hFacade = createNationClubFacade(hNat, squads[homeName] || []);
  const aFacade = createNationClubFacade(aNat, squads[awayName] || []);
  const compLabel =
    bucket === 'world_cup'
      ? 'FIFA World Cup'
      : bucket === 'nations_league'
        ? 'European Nations League'
        : 'Allover World League';
  const m = deps.simulateMatch(homeName, awayName, hFacade, aFacade, rng, isKnockout, bucket, matchLabel, {
    neutralVenue,
    allowExtraTime: isKnockout,
    allowPenalties: isKnockout,
    maxSubs: 5,
    extraSubInET: true,
    season,
    week,
    competitionLabel: compLabel,
    stage: matchLabel,
    onIconicGoal: deps.onIconicGoal,
  });
  hNat.morale = hFacade.morale ?? hNat.morale;
  aNat.morale = aFacade.morale ?? aNat.morale;
  updateFifaRankingsAfterMatch(hNat, aNat, m, importanceWeight);
  return m;
}

// ==================================================
// 1. WORLD CUP (Every 4 Years, Summer Window: season % 4 === 2)
// ==================================================

export function simulateWorldCup(
  state: StateFile,
  season: number,
  rng: RNG,
  deps: InternationalSimDeps
): WorldCupData {
  const nations = ensureNationsInitialized(state, season, rng);
  const usedNames = collectUsedPlayerNames(state);
  const all32 = Object.values(nations).sort((a, b) => b.ranking_points - a.ranking_points);

  // Select 25-man squads for all 32 nations
  const squads: Record<string, Player[]> = {};
  const squadSnapshots: Record<string, string[]> = {};
  for (const nat of all32) {
    const sq = selectNationalSquad(nat, state, season, rng, usedNames);
    squads[nat.name] = sq;
    squadSnapshots[nat.name] = sq.map((p) => p.name);
  }

  // Draw 8 groups of 4 from 4 seeded pots (aiming for confederation balance)
  const pots = [all32.slice(0, 8), all32.slice(8, 16), all32.slice(16, 24), all32.slice(24, 32)];
  const groups: Record<string, string[]> = { A: [], B: [], C: [], D: [], E: [], F: [], G: [], H: [] };
  const groupKeys = Object.keys(groups);

  for (const pot of pots) {
    const shuffledPot = [...pot];
    rng.shuffle(shuffledPot);
    const availableGroups = [...groupKeys];
    rng.shuffle(availableGroups);
    for (const nat of shuffledPot) {
      // Pick group with no same confederation if non-UEFA, or <=2 UEFA if UEFA
      let pickedGroup = availableGroups.find((g) => {
        if (groups[g].length >= 4) return false;
        const sameConf = groups[g].filter((n) => nations[n].confederation === nat.confederation).length;
        return nat.confederation === 'Europe' ? sameConf < 2 : sameConf === 0;
      });
      if (!pickedGroup) {
        pickedGroup = availableGroups.find((g) => groups[g].length < 4) || availableGroups[0];
      }
      groups[pickedGroup].push(nat.name);
    }
  }

  const groupStandings: Record<string, StandingRow[]> = {};
  const groupResults: Record<string, MatchResult[][]> = {};
  const qMap: Record<string, string> = {};

  const wcGroupMeta = groupKeys.map((g) => {
    const teams = groups[g];
    const table: Record<string, Omit<StandingRow, 'pos' | 'club'>> = {};
    for (const t of teams) table[t] = { P: 0, W: 0, D: 0, L: 0, GF: 0, GA: 0, Pts: 0 };
    return { g, teams, table, rounds: roundRobinPairs(teams, false), mdResults: [] as MatchResult[][] };
  });

  const maxWcMd = wcGroupMeta.reduce((mx, gm) => Math.max(mx, gm.rounds.length), 0);
  for (let rIdx = 0; rIdx < maxWcMd; rIdx++) {
    const roundMatches: MatchResult[] = [];
    for (const gm of wcGroupMeta) {
      const pairs = gm.rounds[rIdx];
      if (!pairs) continue;
      recoverInternationalSquadInjuries(squads, gm.teams);
      const wm: MatchResult[] = [];
      for (const [h, a] of pairs) {
        const m = runSingleInternationalMatch(
          h,
          a,
          nations,
          squads,
          rng,
          deps,
          false,
          'world_cup',
          `World Cup Group ${gm.g} MD${rIdx + 1}`,
          45,
          true,
          season,
          42
        );
        applyMatchToStandingsTable(gm.table, m);
        wm.push(m);
        roundMatches.push(m);
      }
      gm.mdResults.push(wm);
    }
    recoverInternationalRoundFitness(squads, roundMatches);
  }

  for (const gm of wcGroupMeta) {
    const sorted = sortStandingsRows(gm.table, nations);
    groupStandings[gm.g] = sorted;
    groupResults[gm.g] = gm.mdResults;
    qMap[`${gm.g}1`] = sorted[0].club;
    qMap[`${gm.g}2`] = sorted[1].club;
  }

  // Round of 16
  const r16Pairs: Array<[string, string]> = [
    [qMap.A1, qMap.B2],
    [qMap.C1, qMap.D2],
    [qMap.E1, qMap.F2],
    [qMap.G1, qMap.H2],
    [qMap.B1, qMap.A2],
    [qMap.D1, qMap.C2],
    [qMap.F1, qMap.E2],
    [qMap.H1, qMap.G2],
  ];

  const playKoRound = (pairs: Array<[string, string]>, label: string, importance: number) => {
    const matches: MatchResult[] = [];
    const winners: string[] = [];
    const losers: string[] = [];
    const participants: string[] = [];
    for (const [h, a] of pairs) {
      recoverInternationalSquadInjuries(squads, [h, a]);
      participants.push(h, a);
      const m = runSingleInternationalMatch(
        h,
        a,
        nations,
        squads,
        rng,
        deps,
        true,
        'world_cup',
        label,
        importance,
        true,
        season,
        42
      );
      matches.push(m);
      const w = m.winner!;
      const l = w === m.h ? m.a : m.h;
      winners.push(w);
      losers.push(l);
    }
    recoverInternationalRoundFitness(squads, matches, participants);
    return { matches, winners, losers };
  };

  const r16 = playKoRound(r16Pairs, 'World Cup R16', 55);
  const qfPairs: Array<[string, string]> = [];
  for (let i = 0; i < r16.winners.length; i += 2) qfPairs.push([r16.winners[i], r16.winners[i + 1]]);
  const qf = playKoRound(qfPairs, 'World Cup QF', 55);
  const sfPairs: Array<[string, string]> = [
    [qf.winners[0], qf.winners[1]],
    [qf.winners[2], qf.winners[3]],
  ];
  const sf = playKoRound(sfPairs, 'World Cup SF', 60);
  const thirdPlace = playKoRound([[sf.losers[0], sf.losers[1]]], 'World Cup 3rd Place', 50);
  const finalRound = playKoRound([[sf.winners[0], sf.winners[1]]], 'World Cup Final', 65);

  const champion = finalRound.winners[0];
  const runnerUp = finalRound.losers[0];
  const thirdName = thirdPlace.winners[0];
  const fourthName = thirdPlace.losers[0];

  nations[champion].trophies.world_cup_titles += 1;
  nations[champion].trophies.world_cup_finals += 1;
  nations[runnerUp].trophies.world_cup_finals += 1;
  nations[thirdName].trophies.world_cup_third_place += 1;

  awardTournamentWinners(squads[champion] || [], 'World Cup');
  recordSquadCallUpHistory(squads, season, `World Cup ${season}`, 'world_cup');

  // Track deep run depth for Golden Ball weighting
  const nationStageWeight: Record<string, number> = {};
  for (const g of groupKeys) for (const r of groupStandings[g]) nationStageWeight[r.club] = 0;
  for (const m of r16.matches) {
    nationStageWeight[m.h] = Math.max(nationStageWeight[m.h] || 0, 0.2);
    nationStageWeight[m.a] = Math.max(nationStageWeight[m.a] || 0, 0.2);
  }
  for (const m of qf.matches) {
    nationStageWeight[m.h] = Math.max(nationStageWeight[m.h] || 0, 0.45);
    nationStageWeight[m.a] = Math.max(nationStageWeight[m.a] || 0, 0.45);
  }
  for (const m of sf.matches) {
    nationStageWeight[m.h] = Math.max(nationStageWeight[m.h] || 0, 0.75);
    nationStageWeight[m.a] = Math.max(nationStageWeight[m.a] || 0, 0.75);
  }
  nationStageWeight[runnerUp] = 1.0;
  nationStageWeight[champion] = 1.35;

  // Compute World Cup Individual Awards
  const wcPlayers: Array<{ player: Player; nation: string }> = [];
  for (const [nationName, squad] of Object.entries(squads)) {
    for (const p of squad) {
      if ((p.seasonInternationalStats?.world_cup?.apps || 0) > 0) {
        wcPlayers.push({ player: p, nation: nationName });
      }
    }
  }

  let goldenBoot: WorldCupAwards['golden_boot'] = null;
  let goldenBall: WorldCupAwards['golden_ball'] = null;
  let goldenGlove: WorldCupAwards['golden_glove'] = null;
  let bestYoung: WorldCupAwards['best_young_player'] = null;

  if (wcPlayers.length) {
    const bootWinner = [...wcPlayers].sort((a, b) => {
      const aw = a.player.seasonInternationalStats!.world_cup;
      const bw = b.player.seasonInternationalStats!.world_cup;
      if (bw.goals !== aw.goals) return bw.goals - aw.goals;
      if (bw.assists !== aw.assists) return bw.assists - aw.assists;
      return (aw.minutes || 0) - (bw.minutes || 0);
    })[0];
    if (bootWinner) {
      const bw = bootWinner.player.seasonInternationalStats!.world_cup;
      goldenBoot = { name: bootWinner.player.name, nation: bootWinner.nation, g: bw.goals, a: bw.assists };
    }

    const ballPool = wcPlayers.filter((x) => x.player.seasonInternationalStats!.world_cup.apps >= 4);
    const ballCand = (ballPool.length ? ballPool : wcPlayers).sort((a, b) => {
      const aw = a.player.seasonInternationalStats!.world_cup;
      const bw = b.player.seasonInternationalStats!.world_cup;
      const aAvg = (aw.rating_count || 0) > 0 ? (aw.rating_sum || 0) / aw.rating_count! : 6.0;
      const bAvg = (bw.rating_count || 0) > 0 ? (bw.rating_sum || 0) / bw.rating_count! : 6.0;
      const aScore = aAvg + aw.goals * 0.2 + aw.assists * 0.14 + aw.motm * 0.22 + (nationStageWeight[a.nation] || 0);
      const bScore = bAvg + bw.goals * 0.2 + bw.assists * 0.14 + bw.motm * 0.22 + (nationStageWeight[b.nation] || 0);
      return bScore - aScore;
    })[0];
    if (ballCand) {
      const bw = ballCand.player.seasonInternationalStats!.world_cup;
      const avgR = (bw.rating_count || 0) > 0 ? Math.round(((bw.rating_sum || 0) / bw.rating_count!) * 100) / 100 : 6.5;
      goldenBall = { name: ballCand.player.name, nation: ballCand.nation, r: avgR, g: bw.goals, a: bw.assists };
    }

    const gkPool = wcPlayers.filter(
      (x) => x.player.position === 'GK' && x.player.seasonInternationalStats!.world_cup.apps >= 3
    );
    if (gkPool.length) {
      const gg = [...gkPool].sort((a, b) => {
        const aw = a.player.seasonInternationalStats!.world_cup;
        const bw = b.player.seasonInternationalStats!.world_cup;
        const aScore = (aw.clean_sheets || 0) * 1.6 + (aw.saves || 0) * 0.08 + (nationStageWeight[a.nation] || 0);
        const bScore = (bw.clean_sheets || 0) * 1.6 + (bw.saves || 0) * 0.08 + (nationStageWeight[b.nation] || 0);
        return bScore - aScore;
      })[0];
      const gw = gg.player.seasonInternationalStats!.world_cup;
      goldenGlove = {
        name: gg.player.name,
        nation: gg.nation,
        cs: gw.clean_sheets || 0,
        saves: gw.saves || 0,
      };
    }

    const youngPool = wcPlayers.filter(
      (x) => x.player.age <= 21 && x.player.seasonInternationalStats!.world_cup.apps >= 2
    );
    if (youngPool.length) {
      const yp = [...youngPool].sort((a, b) => {
        const aw = a.player.seasonInternationalStats!.world_cup;
        const bw = b.player.seasonInternationalStats!.world_cup;
        const aAvg = (aw.rating_count || 0) > 0 ? (aw.rating_sum || 0) / aw.rating_count! : 6.0;
        const bAvg = (bw.rating_count || 0) > 0 ? (bw.rating_sum || 0) / bw.rating_count! : 6.0;
        const aScore = aAvg + aw.goals * 0.18 + aw.assists * 0.12 + (nationStageWeight[a.nation] || 0) * 0.6;
        const bScore = bAvg + bw.goals * 0.18 + bw.assists * 0.12 + (nationStageWeight[b.nation] || 0) * 0.6;
        return bScore - aScore;
      })[0];
      const yw = yp.player.seasonInternationalStats!.world_cup;
      const avgR = (yw.rating_count || 0) > 0 ? Math.round(((yw.rating_sum || 0) / yw.rating_count!) * 100) / 100 : 6.5;
      bestYoung = {
        name: yp.player.name,
        nation: yp.nation,
        age: yp.player.age,
        r: avgR,
        g: yw.goals,
      };
    }
  }

  // Summer tournament ends -> clear player injured_weeks before next club pre-season (injury_log stays preserved)
  for (const squad of Object.values(squads)) {
    for (const p of squad) {
      if (p.season_stats) p.season_stats.injured_weeks = 0;
    }
  }

  recomputeWorldRanks(nations, season);

  return {
    year: season,
    groups: groupStandings,
    group_results: groupResults,
    knockout: {
      R16: r16.matches.map(mapToKnockoutMatch),
      QF: qf.matches.map(mapToKnockoutMatch),
      SF: sf.matches.map(mapToKnockoutMatch),
      THIRD_PLACE: thirdPlace.matches.map(mapToKnockoutMatch),
      FINAL: finalRound.matches.map(mapToKnockoutMatch),
    },
    champion,
    runner_up: runnerUp,
    third_place: thirdName,
    fourth_place: fourthName,
    awards: {
      golden_ball: goldenBall,
      golden_boot: goldenBoot,
      golden_glove: goldenGlove,
      best_young_player: bestYoung,
    },
    squads: squadSnapshots,
  };
}

// ==================================================
// 2 & 3. EUROPEAN NATIONS LEAGUE & ALLOVER WORLD LEAGUE (2-Year Parallel Cycle)
// ==================================================

function buildCycleGroup(teams: string[], doubleRoundRobin: boolean, division?: 'A' | 'B'): CycleGroupBucket {
  const rounds = roundRobinPairs(teams, doubleRoundRobin);
  const fixtures: Array<[string, string]> = [];
  for (const r of rounds) fixtures.push(...r);
  return {
    division,
    teams: [...teams],
    standings: teams.map((t, i) => ({ pos: i + 1, club: t, P: 0, W: 0, D: 0, L: 0, GF: 0, GA: 0, Pts: 0 })),
    matches: [],
    fixtures,
    playedCount: 0,
  };
}

function accumulateCyclePlayerStats(
  accum: Record<string, CyclePlayerAccum>,
  match: MatchResult,
  squads: Record<string, Player[]>,
  playedNames: Set<string>
): void {
  const playerMap = new Map<string, { p: Player; nation: string }>();
  for (const [nationName, list] of Object.entries(squads)) {
    for (const p of list) playerMap.set(p.name, { p, nation: nationName });
  }
  const goalCounts: Record<string, number> = {};
  const assistCounts: Record<string, number> = {};
  for (const ev of match.ev || []) {
    if (ev[1] === 'G') {
      goalCounts[ev[3]] = (goalCounts[ev[3]] || 0) + 1;
      if (ev[4]) assistCounts[ev[4]] = (assistCounts[ev[4]] || 0) + 1;
    }
  }
  for (const pname of Object.keys(match.ratings || {})) playedNames.add(pname);
  for (const pname of Object.keys(goalCounts)) playedNames.add(pname);
  for (const pname of Object.keys(assistCounts)) playedNames.add(pname);

  const concededByNation: Record<string, number> = {
    [match.h]: match.ag,
    [match.a]: match.hg,
  };

  for (const pname of playedNames) {
    const info = playerMap.get(pname);
    if (!info) continue;
    const { p, nation } = info;
    const key = playerKey(p);
    if (!accum[key]) {
      accum[key] = {
        id: key,
        name: p.name,
        nation,
        pos: p.position,
        apps: 0,
        goals: 0,
        assists: 0,
        motm: 0,
        clean_sheets: 0,
        saves: 0,
        rating_sum: 0,
        rating_count: 0,
      };
    }
    const acc = accum[key];
    acc.apps += 1;
    acc.goals += goalCounts[pname] || 0;
    acc.assists += assistCounts[pname] || 0;
    if (match.motm === pname) acc.motm += 1;
    if (p.position === 'GK' && (concededByNation[nation] ?? 1) === 0) acc.clean_sheets += 1;
    const r = match.ratings?.[pname];
    if (r !== undefined) {
      acc.rating_sum += r;
      acc.rating_count += 1;
    }
  }
}

export function initializeInternationalCycle(
  state: StateFile,
  startYear: number,
  rng: RNG
): InternationalCycleState {
  const nations = ensureNationsInitialized(state, startYear, rng);

  // European Nations League: 14 European teams -> League A (8: 2 groups of 4), League B (6: 2 groups of 3)
  const euroNations = Object.values(nations).filter((n) => n.confederation === 'Europe');
  let leagueATeams = euroNations.filter((n) => n.nations_league_division === 'A').map((n) => n.name);
  let leagueBTeams = euroNations.filter((n) => n.nations_league_division === 'B').map((n) => n.name);

  if (leagueATeams.length !== 8 || leagueBTeams.length !== 6) {
    const sortedEuro = [...euroNations].sort((a, b) => b.ranking_points - a.ranking_points);
    leagueATeams = sortedEuro.slice(0, 8).map((n) => n.name);
    leagueBTeams = sortedEuro.slice(8, 14).map((n) => n.name);
    for (const nm of leagueATeams) nations[nm].nations_league_division = 'A';
    for (const nm of leagueBTeams) nations[nm].nations_league_division = 'B';
  }

  // Serpentine seeded draw within divisions so groups are competitive & balanced
  leagueATeams.sort((a, b) => nations[b].ranking_points - nations[a].ranking_points);
  leagueBTeams.sort((a, b) => nations[b].ranking_points - nations[a].ranking_points);

  const a1 = [leagueATeams[0], leagueATeams[3], leagueATeams[4], leagueATeams[7]];
  const a2 = [leagueATeams[1], leagueATeams[2], leagueATeams[5], leagueATeams[6]];
  const b1 = [leagueBTeams[0], leagueBTeams[3], leagueBTeams[4]];
  const b2 = [leagueBTeams[1], leagueBTeams[2], leagueBTeams[5]];

  // Allover World League: 18 Non-European teams -> 3 Groups of 6
  const nonEuro = Object.values(nations)
    .filter((n) => n.confederation !== 'Europe')
    .sort((a, b) => b.ranking_points - a.ranking_points);
  const gA: string[] = [];
  const gB: string[] = [];
  const gC: string[] = [];
  nonEuro.forEach((n, idx) => {
    const band = Math.floor(idx / 3);
    const posInBand = idx % 3;
    const target = band % 2 === 0 ? [gA, gB, gC][posInBand] : [gC, gB, gA][posInBand];
    target.push(n.name);
  });

  const cycle: InternationalCycleState = {
    cycleId: `${startYear}-${startYear + 1}`,
    startYear,
    endYear: startYear + 1,
    active: true,
    nationsLeague: {
      leagueA: {
        A1: buildCycleGroup(a1, true, 'A'),
        A2: buildCycleGroup(a2, true, 'A'),
      },
      leagueB: {
        B1: buildCycleGroup(b1, true, 'B'),
        B2: buildCycleGroup(b2, true, 'B'),
      },
      playerStats: {},
    },
    alloverLeague: {
      groups: {
        A: buildCycleGroup(gA, false),
        B: buildCycleGroup(gB, false),
        C: buildCycleGroup(gC, false),
      },
      playerStats: {},
    },
  };

  state.international_cycle = cycle;
  return cycle;
}

function advanceCycleGroupWindow(
  bucket: CycleGroupBucket,
  matchesTargetUpTo: number,
  nations: Record<string, NationalTeamState>,
  squads: Record<string, Player[]>,
  rng: RNG,
  deps: InternationalSimDeps,
  compBucket: 'nations_league' | 'allover_league',
  labelPrefix: string,
  importanceWeight: number,
  playerAccum: Record<string, CyclePlayerAccum>,
  season?: number,
  calendarWeek?: number
): MatchResult[] {
  const table: Record<string, Omit<StandingRow, 'pos' | 'club'>> = {};
  for (const row of bucket.standings) {
    table[row.club] = { P: row.P, W: row.W, D: row.D, L: row.L, GF: row.GF, GA: row.GA, Pts: row.Pts };
  }
  const endIdx = Math.min(bucket.fixtures.length, matchesTargetUpTo);
  const newlyPlayed: MatchResult[] = [];
  for (let i = bucket.playedCount; i < endIdx; i++) {
    const [home, away] = bucket.fixtures[i];
    const m = runSingleInternationalMatch(
      home,
      away,
      nations,
      squads,
      rng,
      deps,
      false,
      compBucket,
      labelPrefix,
      importanceWeight,
      false,
      season,
      calendarWeek
    );
    applyMatchToStandingsTable(table, m);
    bucket.matches.push(m);
    newlyPlayed.push(m);
    const participants = new Set<string>(Object.keys(m.ratings || {}));
    accumulateCyclePlayerStats(playerAccum, m, squads, participants);
  }
  bucket.playedCount = endIdx;
  bucket.standings = sortStandingsRows(table, nations);
  return newlyPlayed;
}

export interface InternationalBreakPlayedMatch {
  competition: string;
  match: MatchResult;
}

export function runInternationalBreakWindow(
  state: StateFile,
  season: number,
  windowIdx: 1 | 2 | 3,
  rng: RNG,
  deps: InternationalSimDeps,
  calendarWeek?: number
): InternationalBreakPlayedMatch[] {
  const defaultBreakWeek = windowIdx === 1 ? 12 : windowIdx === 2 ? 19 : 28;
  const breakWeek = calendarWeek ?? defaultBreakWeek;
  const cycle = state.international_cycle;
  if (!cycle || !cycle.active) return [];

  const nations = ensureNationsInitialized(state, season, rng);
  const usedNames = collectUsedPlayerNames(state);
  const squads: Record<string, Player[]> = {};
  for (const nat of Object.values(nations)) {
    squads[nat.name] = selectNationalSquad(nat, state, season, rng, usedNames);
  }

  const isYear1 = season === cycle.startYear;
  // Year 1: windows 1, 2, 3 play 2, 4, 6 matches out of 12 (League A), 1, 2, 3 out of 6 (League B), and 3, 6, 9 out of 15 (Allover)
  // Year 2: windows 1, 2 play remainder of groups (up to total fixtures)
  const enlLeagueATargets = isYear1 ? [2, 4, 6] : [9, 12, 12];
  const enlLeagueBTargets = isYear1 ? [1, 2, 3] : [5, 6, 6];
  const alloverTargets = isYear1 ? [3, 6, 9] : [12, 15, 15];

  const tA = enlLeagueATargets[windowIdx - 1];
  const tB = enlLeagueBTargets[windowIdx - 1];
  const tAll = alloverTargets[windowIdx - 1];

  const playedOut: InternationalBreakPlayedMatch[] = [];

  for (const [gName, grp] of Object.entries(cycle.nationsLeague.leagueA)) {
    const label = `ENL League A (${gName})`;
    const ms = advanceCycleGroupWindow(
      grp,
      tA,
      nations,
      squads,
      rng,
      deps,
      'nations_league',
      `European Nations League A (${gName})`,
      28,
      cycle.nationsLeague.playerStats,
      season,
      breakWeek
    );
    for (const match of ms) playedOut.push({ competition: label, match });
  }
  for (const [gName, grp] of Object.entries(cycle.nationsLeague.leagueB)) {
    const label = `ENL League B (${gName})`;
    const ms = advanceCycleGroupWindow(
      grp,
      tB,
      nations,
      squads,
      rng,
      deps,
      'nations_league',
      `European Nations League B (${gName})`,
      22,
      cycle.nationsLeague.playerStats,
      season,
      breakWeek
    );
    for (const match of ms) playedOut.push({ competition: label, match });
  }
  for (const [gName, grp] of Object.entries(cycle.alloverLeague.groups)) {
    const label = `Allover League Grp ${gName}`;
    const ms = advanceCycleGroupWindow(
      grp,
      tAll,
      nations,
      squads,
      rng,
      deps,
      'allover_league',
      `Allover World League Group ${gName}`,
      26,
      cycle.alloverLeague.playerStats,
      season,
      breakWeek
    );
    for (const match of ms) playedOut.push({ competition: label, match });
  }

  recordSquadCallUpHistory(
    Object.fromEntries(
      Object.entries(squads).filter(([nName]) => nations[nName].confederation === 'Europe')
    ),
    season,
    `European Nations League ${cycle.cycleId}`,
    'nations_league'
  );
  recordSquadCallUpHistory(
    Object.fromEntries(
      Object.entries(squads).filter(([nName]) => nations[nName].confederation !== 'Europe')
    ),
    season,
    `Allover World League ${cycle.cycleId}`,
    'allover_league'
  );
  recomputeWorldRanks(nations, season);
  return playedOut;
}

function buildRegionalAwards(
  accum: Record<string, CyclePlayerAccum>,
  eligibleNations?: Set<string>
): RegionalTournamentAwards {
  const list = Object.values(accum).filter(
    (p) => (!eligibleNations || eligibleNations.has(p.nation)) && p.apps > 0
  );
  if (!list.length) return { mvp: null, top_scorer: null, golden_glove: null };

  const scorer = [...list].sort((a, b) => b.goals - a.goals || b.assists - a.assists || b.apps - a.apps)[0];
  const mvpPool = list.filter((p) => p.apps >= 3);
  const mvpCand = [...(mvpPool.length ? mvpPool : list)].sort((a, b) => {
    const aR = a.rating_count > 0 ? a.rating_sum / a.rating_count : 6.0;
    const bR = b.rating_count > 0 ? b.rating_sum / b.rating_count : 6.0;
    const aScore = aR + a.goals * 0.14 + a.assists * 0.1 + a.motm * 0.18;
    const bScore = bR + b.goals * 0.14 + b.assists * 0.1 + b.motm * 0.18;
    return bScore - aScore;
  })[0];

  const gkPool = list.filter((p) => p.pos === 'GK' && p.apps >= 2);
  const gg = gkPool.length
    ? [...gkPool].sort((a, b) => b.clean_sheets - a.clean_sheets || b.rating_sum - a.rating_sum)[0]
    : null;

  return {
    top_scorer: scorer ? { name: scorer.name, nation: scorer.nation, g: scorer.goals, a: scorer.assists } : null,
    mvp: mvpCand
      ? {
          name: mvpCand.name,
          nation: mvpCand.nation,
          r:
            mvpCand.rating_count > 0
              ? Math.round((mvpCand.rating_sum / mvpCand.rating_count) * 100) / 100
              : 6.5,
          g: mvpCand.goals,
          a: mvpCand.assists,
        }
      : null,
    golden_glove: gg ? { name: gg.name, nation: gg.nation, cs: gg.clean_sheets } : null,
  };
}

export function finalizeInternationalCycle(
  state: StateFile,
  season: number,
  rng: RNG,
  deps: InternationalSimDeps
): {
  nationsLeague: NationsLeagueSeasonData | null;
  alloverLeague: AlloverLeagueSeasonData | null;
} {
  const cycle = state.international_cycle;
  if (!cycle || !cycle.active) return { nationsLeague: null, alloverLeague: null };

  const nations = ensureNationsInitialized(state, season, rng);
  const usedNames = collectUsedPlayerNames(state);
  const squads: Record<string, Player[]> = {};
  for (const nat of Object.values(nations)) {
    squads[nat.name] = selectNationalSquad(nat, state, season, rng, usedNames);
  }

  // Ensure all remaining group fixtures are complete
  for (const [gName, grp] of Object.entries(cycle.nationsLeague.leagueA)) {
    advanceCycleGroupWindow(
      grp,
      grp.fixtures.length,
      nations,
      squads,
      rng,
      deps,
      'nations_league',
      `European Nations League A (${gName})`,
      28,
      cycle.nationsLeague.playerStats,
      season,
      43
    );
  }
  for (const [gName, grp] of Object.entries(cycle.nationsLeague.leagueB)) {
    advanceCycleGroupWindow(
      grp,
      grp.fixtures.length,
      nations,
      squads,
      rng,
      deps,
      'nations_league',
      `European Nations League B (${gName})`,
      22,
      cycle.nationsLeague.playerStats,
      season,
      43
    );
  }
  for (const [gName, grp] of Object.entries(cycle.alloverLeague.groups)) {
    advanceCycleGroupWindow(
      grp,
      grp.fixtures.length,
      nations,
      squads,
      rng,
      deps,
      'allover_league',
      `Allover World League Group ${gName}`,
      26,
      cycle.alloverLeague.playerStats,
      season,
      43
    );
  }

  // 1) European Nations League Final Four + Promotion / Relegation
  const a1Table = cycle.nationsLeague.leagueA.A1.standings;
  const a2Table = cycle.nationsLeague.leagueA.A2.standings;
  const b1Table = cycle.nationsLeague.leagueB.B1.standings;
  const b2Table = cycle.nationsLeague.leagueB.B2.standings;

  const enlSf1 = runSingleInternationalMatch(
    a1Table[0].club,
    a2Table[1].club,
    nations,
    squads,
    rng,
    deps,
    true,
    'nations_league',
    'European Nations League SF1',
    35,
    true,
    season,
    43
  );
  const enlSf2 = runSingleInternationalMatch(
    a2Table[0].club,
    a1Table[1].club,
    nations,
    squads,
    rng,
    deps,
    true,
    'nations_league',
    'European Nations League SF2',
    35,
    true,
    season,
    43
  );
  accumulateCyclePlayerStats(cycle.nationsLeague.playerStats, enlSf1, squads, new Set(Object.keys(enlSf1.ratings)));
  accumulateCyclePlayerStats(cycle.nationsLeague.playerStats, enlSf2, squads, new Set(Object.keys(enlSf2.ratings)));
  recoverInternationalRoundFitness(squads, [enlSf1, enlSf2], [a1Table[0].club, a2Table[1].club, a2Table[0].club, a1Table[1].club]);

  const sf1Loser = enlSf1.winner === enlSf1.h ? enlSf1.a : enlSf1.h;
  const sf2Loser = enlSf2.winner === enlSf2.h ? enlSf2.a : enlSf2.h;

  const enlThird = runSingleInternationalMatch(
    sf1Loser,
    sf2Loser,
    nations,
    squads,
    rng,
    deps,
    true,
    'nations_league',
    'European Nations League 3rd Place',
    32,
    true,
    season,
    43
  );
  const enlFinal = runSingleInternationalMatch(
    enlSf1.winner!,
    enlSf2.winner!,
    nations,
    squads,
    rng,
    deps,
    true,
    'nations_league',
    'European Nations League Final',
    40,
    true,
    season,
    43
  );
  accumulateCyclePlayerStats(cycle.nationsLeague.playerStats, enlThird, squads, new Set(Object.keys(enlThird.ratings)));
  accumulateCyclePlayerStats(cycle.nationsLeague.playerStats, enlFinal, squads, new Set(Object.keys(enlFinal.ratings)));
  recoverInternationalRoundFitness(squads, [enlThird, enlFinal], [sf1Loser, sf2Loser, enlSf1.winner!, enlSf2.winner!]);

  const enlChampion = enlFinal.winner!;
  const enlRunnerUp = enlChampion === enlFinal.h ? enlFinal.a : enlFinal.h;
  nations[enlChampion].trophies.nations_league_titles += 1;
  nations[enlChampion].trophies.nations_league_finals += 1;
  nations[enlRunnerUp].trophies.nations_league_finals += 1;
  awardTournamentWinners(squads[enlChampion] || [], 'European Nations League');

  // Relegate bottom 1 from A1 & A2; Promote top 1 from B1 & B2
  const relegated = [a1Table[a1Table.length - 1].club, a2Table[a2Table.length - 1].club];
  const promoted = [b1Table[0].club, b2Table[0].club];
  for (const r of relegated) nations[r].nations_league_division = 'B';
  for (const p of promoted) nations[p].nations_league_division = 'A';

  const leagueANations = new Set([...a1Table.map((r) => r.club), ...a2Table.map((r) => r.club)]);
  const enlAwards = buildRegionalAwards(cycle.nationsLeague.playerStats, leagueANations);
  if (!enlAwards.top_scorer) {
    enlAwards.top_scorer = buildRegionalAwards(cycle.nationsLeague.playerStats).top_scorer;
  }

  // 2) Allover World League Knockouts: 3 Groups of 6 -> Top 2 per group + 2 best 3rd-place -> QF -> SF -> Final
  const groupA = cycle.alloverLeague.groups.A.standings;
  const groupB = cycle.alloverLeague.groups.B.standings;
  const groupC = cycle.alloverLeague.groups.C.standings;

  const thirds = [groupA[2], groupB[2], groupC[2]].sort((a, b) => {
    if (b.Pts !== a.Pts) return b.Pts - a.Pts;
    const gdA = a.GF - a.GA;
    const gdB = b.GF - b.GA;
    if (gdB !== gdA) return gdB - gdA;
    if (b.GF !== a.GF) return b.GF - a.GF;
    return (nations[b.club]?.ranking_points ?? 1500) - (nations[a.club]?.ranking_points ?? 1500);
  });

  const qfSeeds = [
    groupA[0].club,
    groupB[0].club,
    groupC[0].club,
    groupA[1].club,
    groupB[1].club,
    groupC[1].club,
    thirds[0].club,
    thirds[1].club,
  ];
  const alloverQfPairs: Array<[string, string]> = [
    [qfSeeds[0], qfSeeds[7]],
    [qfSeeds[3], qfSeeds[4]],
    [qfSeeds[1], qfSeeds[6]],
    [qfSeeds[2], qfSeeds[5]],
  ];

  const alloverQf: MatchResult[] = [];
  const alloverSfTeams: string[] = [];
  for (const [h, a] of alloverQfPairs) {
    recoverInternationalSquadInjuries(squads, [h, a]);
    const m = runSingleInternationalMatch(
      h,
      a,
      nations,
      squads,
      rng,
      deps,
      true,
      'allover_league',
      'Allover World League QF',
      35,
      true,
      season,
      43
    );
    accumulateCyclePlayerStats(cycle.alloverLeague.playerStats, m, squads, new Set(Object.keys(m.ratings)));
    alloverQf.push(m);
    alloverSfTeams.push(m.winner!);
  }
  recoverInternationalRoundFitness(squads, alloverQf, alloverQfPairs.flat());

  const alloverSf: MatchResult[] = [];
  const alloverFinTeams: string[] = [];
  for (const [h, a] of [
    [alloverSfTeams[0], alloverSfTeams[1]],
    [alloverSfTeams[2], alloverSfTeams[3]],
  ] as Array<[string, string]>) {
    recoverInternationalSquadInjuries(squads, [h, a]);
    const m = runSingleInternationalMatch(
      h,
      a,
      nations,
      squads,
      rng,
      deps,
      true,
      'allover_league',
      'Allover World League SF',
      38,
      true,
      season,
      43
    );
    accumulateCyclePlayerStats(cycle.alloverLeague.playerStats, m, squads, new Set(Object.keys(m.ratings)));
    alloverSf.push(m);
    alloverFinTeams.push(m.winner!);
  }
  recoverInternationalRoundFitness(squads, alloverSf, alloverSfTeams);

  recoverInternationalSquadInjuries(squads, [alloverFinTeams[0], alloverFinTeams[1]]);
  const alloverFinal = runSingleInternationalMatch(
    alloverFinTeams[0],
    alloverFinTeams[1],
    nations,
    squads,
    rng,
    deps,
    true,
    'allover_league',
    'Allover World League Final',
    42,
    true,
    season,
    43
  );
  accumulateCyclePlayerStats(cycle.alloverLeague.playerStats, alloverFinal, squads, new Set(Object.keys(alloverFinal.ratings)));
  recoverInternationalRoundFitness(squads, [alloverFinal], alloverFinTeams);

  const alloverChampion = alloverFinal.winner!;
  const alloverRunnerUp = alloverChampion === alloverFinal.h ? alloverFinal.a : alloverFinal.h;
  nations[alloverChampion].trophies.allover_league_titles += 1;
  nations[alloverChampion].trophies.allover_league_finals += 1;
  nations[alloverRunnerUp].trophies.allover_league_finals += 1;
  awardTournamentWinners(squads[alloverChampion] || [], 'Allover World League');

  const alloverAwards = buildRegionalAwards(cycle.alloverLeague.playerStats);

  recordSquadCallUpHistory(
    Object.fromEntries(
      Object.entries(squads).filter(([nName]) => nations[nName].confederation === 'Europe')
    ),
    season,
    `European Nations League ${cycle.cycleId}`,
    'nations_league'
  );
  recordSquadCallUpHistory(
    Object.fromEntries(
      Object.entries(squads).filter(([nName]) => nations[nName].confederation !== 'Europe')
    ),
    season,
    `Allover World League ${cycle.cycleId}`,
    'allover_league'
  );
  recomputeWorldRanks(nations, season);

  const nationsLeagueOut: NationsLeagueSeasonData = {
    cycleId: cycle.cycleId,
    phase: 'YEAR_2_FINALS',
    leagueA: Object.fromEntries(
      Object.entries(cycle.nationsLeague.leagueA).map(([k, v]) => [k, { standings: v.standings, matches: v.matches }])
    ),
    leagueB: Object.fromEntries(
      Object.entries(cycle.nationsLeague.leagueB).map(([k, v]) => [k, { standings: v.standings, matches: v.matches }])
    ),
    finalFour: {
      semis: [mapToKnockoutMatch(enlSf1), mapToKnockoutMatch(enlSf2)],
      third_place: mapToKnockoutMatch(enlThird),
      final: mapToKnockoutMatch(enlFinal),
    },
    champion: enlChampion,
    runner_up: enlRunnerUp,
    promoted,
    relegated,
    awards: enlAwards,
  };

  const alloverLeagueOut: AlloverLeagueSeasonData = {
    cycleId: cycle.cycleId,
    phase: 'YEAR_2_FINALS',
    groups: Object.fromEntries(
      Object.entries(cycle.alloverLeague.groups).map(([k, v]) => [k, { standings: v.standings, matches: v.matches }])
    ),
    knockout: {
      QF: alloverQf.map(mapToKnockoutMatch),
      SF: alloverSf.map(mapToKnockoutMatch),
      FINAL: [mapToKnockoutMatch(alloverFinal)],
    },
    champion: alloverChampion,
    runner_up: alloverRunnerUp,
    awards: alloverAwards,
  };

  state.international_cycle = null;
  return { nationsLeague: nationsLeagueOut, alloverLeague: alloverLeagueOut };
}

export function getLiveInternationalSnapshots(state: StateFile): {
  nationsLeague: NationsLeagueSeasonData | null;
  alloverLeague: AlloverLeagueSeasonData | null;
} {
  const cycle = state.international_cycle;
  if (!cycle) return { nationsLeague: null, alloverLeague: null };

  return {
    nationsLeague: {
      cycleId: cycle.cycleId,
      phase: 'YEAR_1_GROUPS',
      leagueA: Object.fromEntries(
        Object.entries(cycle.nationsLeague.leagueA).map(([k, v]) => [
          k,
          { standings: v.standings, matches: v.matches, upcomingFixtures: v.fixtures.slice(v.playedCount) },
        ])
      ),
      leagueB: Object.fromEntries(
        Object.entries(cycle.nationsLeague.leagueB).map(([k, v]) => [
          k,
          { standings: v.standings, matches: v.matches, upcomingFixtures: v.fixtures.slice(v.playedCount) },
        ])
      ),
    },
    alloverLeague: {
      cycleId: cycle.cycleId,
      phase: 'YEAR_1_GROUPS',
      groups: Object.fromEntries(
        Object.entries(cycle.alloverLeague.groups).map(([k, v]) => [
          k,
          { standings: v.standings, matches: v.matches, upcomingFixtures: v.fixtures.slice(v.playedCount) },
        ])
      ),
    },
  };
}

export function buildYear1CycleSnapshots(state: StateFile): {
  nationsLeague: NationsLeagueSeasonData | null;
  alloverLeague: AlloverLeagueSeasonData | null;
} {
  return getLiveInternationalSnapshots(state);
}

export function getNationalTeamClubProxy(
  nationName: string,
  state: StateFile
): Club | null {
  const nat = state.nations?.[nationName];
  if (!nat) return null;
  const rng = new RNG(2026);
  const squad: Player[] = [];
  const idSet = new Set(nat.current_squad_ids || []);
  for (const lg of Object.values(state.players || {})) {
    for (const c of Object.values(lg.clubs || {})) {
      for (const p of c.players || []) {
        if (idSet.size > 0 ? idSet.has(playerKey(p)) : p.nationality === nationName && !p.internationalRetired) {
          squad.push(p);
        }
      }
    }
  }
  for (const rp of nat.reserve_players || []) {
    if (idSet.size === 0 || idSet.has(playerKey(rp))) squad.push(rp);
  }
  if (!squad.length) {
    return createNationClubFacade(nat, selectNationalSquad(nat, state, state.meta?.year || 2026, rng));
  }
  return createNationClubFacade(nat, squad);
}

export function getFifaRankingRows(state: StateFile) {
  return Object.values(state.nations || {})
    .sort((a, b) => a.world_rank - b.world_rank || b.ranking_points - a.ranking_points)
    .map((n) => ({
      rank: n.world_rank,
      nation: n.name,
      code: n.code,
      confederation: n.confederation,
      points: n.ranking_points,
      division: n.confederation === 'Europe' ? n.nations_league_division : undefined,
      worldCupTitles: n.trophies?.world_cup_titles || 0,
    }));
}

export function getDomesticLeagueForNation(nationName: string): string | undefined {
  return NATIONAL_TEAM_BY_NAME[nationName]?.domesticLeague;
}

export function getNationForLeague(leagueCode: string): string | undefined {
  return LEAGUE_NATION_MAP[leagueCode];
}

export { NATIONAL_TEAMS_32 };
