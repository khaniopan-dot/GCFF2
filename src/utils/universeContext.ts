import type { BoardCulture, ClubFacilities, ClubTrophies, DivisionHistoryEntry, Player, PromotionRelegationSummary, RetiredPlayer, StateFile, YearbookDigest } from '../types/gcff';
import { getLeagueTier } from '../engine/constants';
import { formatMarketValue, playerAvgRating } from '../engine/generator';
import {
  computeWorldNationRankings,
  getAlloverLeaguePastWinners,
  getNationsLeaguePastWinners,
  getWorldCupPastWinners,
} from './worldAnalytics';

export interface OldestPlayerFact {
  name: string;
  age: number;
  club: string;
  league: string;
  status: 'active' | 'retired';
  retiredYear?: number;
  overall: number;
  peakOvr: number;
  position: string;
  goals: number;
  apps: number;
  bdorWins: number;
}

export interface UniverseFacts {
  currentYear: number;
  startYear: number;
  totalSeasonsSimulated: number;
  totalActivePlayers: number;
  totalRetiredPlayers: number;
  totalClubs: number;

  oldestEverPlayers: OldestPlayerFact[];
  youngestActivePlayers: Array<{
    name: string;
    age: number;
    club: string;
    league: string;
    position: string;
    overall: number;
    potential: number;
  }>;
  oldestActivePlayers: Array<{
    name: string;
    age: number;
    club: string;
    league: string;
    position: string;
    overall: number;
  }>;

  ballonDorLeaders: Array<{
    name: string;
    wins: number;
    years: number[];
    club: string;
    status: 'active' | 'retired';
    peakOvr: number;
    position: string;
  }>;

  topGoalscorers: Array<{
    name: string;
    goals: number;
    apps: number;
    club: string;
    status: 'active' | 'retired';
    bdorWins: number;
    peakOvr: number;
  }>;

  topAppearances: Array<{
    name: string;
    apps: number;
    goals: number;
    club: string;
    status: 'active' | 'retired';
    peakOvr: number;
  }>;

  highestPeakPlayers: Array<{
    name: string;
    peakOvr: number;
    peakYear?: number;
    peakClub?: string;
    currentOvr: number;
    status: 'active' | 'retired';
    position: string;
  }>;

  topClubsByTrophies: Array<{
    name: string;
    league: string;
    leagueTier: 1 | 2;
    leagueTitles: number;
    tier2Titles: number;
    domesticCupTitles: number;
    championsCupTitles: number;
    secondChampionsCupTitles: number;
    cwcTitles: number;
    totalTrophies: number;
    reputation: number;
  }>;

  topClubsCurrent: Array<{
    name: string;
    league: string;
    reputation: number;
    morale: number;
  }>;

  recordsSummary: Array<{
    key: string;
    label: string;
    value: number | string;
    holder?: string;
    club?: string;
    year?: number;
  }>;

  recentSeasons: Array<{
    year: number;
    championsCup?: string | null;
    secondChampionsCup?: string | null;
    cup?: string | null;
    ballonDor?: string | null;
    worldCup?: string | null;
    nationsLeague?: string | null;
    alloverLeague?: string | null;
    customCupChampions?: Record<string, string>;
    domesticCupChampions?: Record<string, string>;
    promotionsRelegations?: Record<string, PromotionRelegationSummary>;
    leagueWinners: Record<string, string>;
  }>;

  allSeasonsSummary: Array<{
    year: number;
    championsCup?: string | null;
    secondChampionsCup?: string | null;
    cup?: string | null;
    ballonDor?: string | null;
    worldCup?: string | null;
    nationsLeague?: string | null;
    alloverLeague?: string | null;
    customCupChampions?: Record<string, string>;
    domesticCupChampions?: Record<string, string>;
    promotionsRelegations?: Record<string, PromotionRelegationSummary>;
    leagueWinners: Record<string, string>;
  }>;

  fifaWorldRankings?: Array<{
    rank: number;
    name: string;
    code: string;
    confederation: string;
    domesticLeague: string | null;
    points: number;
    division: string | null;
    regionalLeague: string;
    worldCupTitles: number;
    nationsLeagueTitles: number;
    alloverLeagueTitles: number;
  }>;

  fifaWorldRankingsTop15?: Array<{
    rank: number;
    name: string;
    code: string;
    confederation: string;
    domesticLeague: string | null;
    points: number;
    division: string | null;
    regionalLeague: string;
    worldCupTitles: number;
    nationsLeagueTitles: number;
    alloverLeagueTitles: number;
  }>;

  internationalRecentWinners?: {
    worldCup: Array<{ year: number; champion: string; runnerUp: string | null }>;
    nationsLeague: Array<{ year: number; champion: string }>;
    alloverLeague: Array<{ year: number; champion: string }>;
  };

  leagueStandings: Record<
    string,
    {
      name: string;
      tier: 1 | 2;
      table: Array<{
        pos: number;
        club: string;
        P: number;
        W: number;
        D: number;
        L: number;
        GF: number;
        GA: number;
        Pts: number;
      }>;
    }
  >;

  clubsDirectory: Array<{
    name: string;
    league: string;
    leagueTier: 1 | 2;
    rep: number;
    morale: number;
    style: string;
    inFormation: string;
    outFormation: string;
    manager: string;
    managerAdaptability?: number;
    managerDna?: string;
    trophies: number;
  }>;

  currentSeasonDigest: {
    championsCupWinner?: string | null;
    championsCupRunnerUp?: string | null;
    secondChampionsCupWinner?: string | null;
    secondChampionsCupRunnerUp?: string | null;
    cwcWinner?: string | null;
    promotionsRelegations?: Record<string, PromotionRelegationSummary>;
    globalGoldenBoot?: { name: string; club: string; league: string; goals: number; assists: number } | null;
    managerOfSeason?: { league: string; club: string; manager: string; delta: number; predicted: number; actual: number } | null;
    ballonDorTop15: Array<{
      rank: number;
      name: string;
      club: string;
      league: string;
      position: string;
      age: number;
      overall: number;
      goals: number;
      assists: number;
      avgRating: number;
      votePct: number;
    }>;
    topTransfers: Array<{
      player: string;
      pos: string;
      from: string;
      to: string;
      age: number;
      ovr: number;
      value: string;
    }>;
    notableRetirements: Array<{
      name: string;
      pos: string;
      age: number;
      club: string;
      peakOvr: number;
      careerApps: number;
      careerGoals: number;
      bdorWins: number;
    }>;
    headlines: string[];
    isWorldCupYear?: boolean;
    worldCup?: YearbookDigest['worldCupSummary'];
    nationsLeague?: YearbookDigest['nationsLeagueSummary'];
    alloverLeague?: YearbookDigest['alloverLeagueSummary'];
    customCups?: Array<{
      name: string;
      shortName: string;
      champion: string;
      runnerUp: string;
    }>;
    domesticCups?: Array<{
      tier1Code: string;
      name: string;
      champion: string;
      runnerUp: string;
    }>;
    seasonLoansCount?: number;
    notableLoans?: Array<{
      player: string;
      from: string;
      to: string;
      window: string;
      status: string;
    }>;
    earlyInternationalRetirements?: YearbookDigest['internationalRetirements'];
  };
}

/**
 * Builds an ultra-fast, pre-aggregated in-memory summary index of the entire universe.
 * Runs in under 5 milliseconds without loading disk/IndexedDB files.
 */
export function buildUniverseFacts(
  state: StateFile,
  digest?: YearbookDigest | null
): UniverseFacts {
  const currentYear = state.meta?.year || 2026;
  const history = state.history || [];
  const startYear = history.length > 0 ? history[0].year : currentYear;
  const totalSeasonsSimulated = history.length;

  const allActive: Array<{ player: Player; club: string; league: string }> = [];
  const clubsList: Array<{
    name: string;
    league: string;
    leagueTier: 1 | 2;
    rep: number;
    morale: number;
    style: string;
    inFormation: string;
    outFormation: string;
    manager: string;
    managerAdaptability?: number;
    managerDna?: string;
    trophies: ClubTrophies;
  }> = [];

  for (const [lgCode, lgInfo] of Object.entries(state.players || {})) {
    const leagueTier = getLeagueTier(lgCode, lgInfo);
    for (const [cname, club] of Object.entries(lgInfo.clubs || {})) {
      const dna = club.manager?.tactical_dna;
      clubsList.push({
        name: cname,
        league: lgCode,
        leagueTier,
        rep: club.reputation || (leagueTier === 2 ? 2.4 : 3.5),
        morale: club.morale || 75,
        style: club.playing_style || 'Balanced',
        inFormation: club.in_possession_formation || '4-3-3',
        outFormation: club.out_of_possession_formation || '4-4-2',
        manager: club.manager?.name || 'Unknown',
        managerAdaptability: club.manager?.adaptability,
        managerDna: dna ? `${dna.mentality_tendency} · ${dna.primary_style} (${dna.preferred_formation})` : undefined,
        trophies: club.trophies || { league_titles: 0, tier2_titles: 0, champions_cup_titles: 0, champions_cup_finals: 0, second_champions_cup_titles: 0, second_champions_cup_finals: 0, cwc_titles: 0 },
      });
      for (const p of club.players || []) {
        allActive.push({ player: p, club: cname, league: lgCode });
      }
    }
  }

  const retired = state.retired_players || [];

  // 1. Oldest ever players (active + retired)
  const allOldestCandidates: OldestPlayerFact[] = [];
  for (const item of allActive) {
    const p = item.player;
    allOldestCandidates.push({
      name: p.name,
      age: p.age,
      club: item.club,
      league: item.league,
      status: 'active',
      overall: p.overall,
      peakOvr: p.peak_overall ?? p.overall,
      position: p.position,
      goals: (p.career_stats?.goals || 0) + (p.season_stats?.goals || 0),
      apps: (p.career_stats?.apps || 0) + (p.season_stats?.apps || 0),
      bdorWins: p.career_stats?.ballon_dor_wins || 0,
    });
  }
  for (const rp of retired) {
    allOldestCandidates.push({
      name: rp.name,
      age: rp.age_at_retirement,
      club: rp.club_at_retirement,
      league: rp.league_at_retirement,
      status: 'retired',
      retiredYear: rp.retired_year,
      overall: rp.overall_at_retirement,
      peakOvr: rp.peak_overall ?? rp.overall_at_retirement,
      position: rp.position,
      goals: rp.career_stats?.goals || 0,
      apps: rp.career_stats?.apps || 0,
      bdorWins: rp.career_stats?.ballon_dor_wins || 0,
    });
  }
  allOldestCandidates.sort((a, b) => b.age - a.age || b.apps - a.apps || b.peakOvr - a.peakOvr);
  const oldestEverPlayers = allOldestCandidates.slice(0, 10);

  // 2. Youngest active wonderkids & oldest active
  const activeSortedByAge = [...allActive].sort((a, b) => a.player.age - b.player.age || b.player.potential - a.player.potential);
  const youngestActivePlayers = activeSortedByAge.slice(0, 12).map((i) => ({
    name: i.player.name,
    age: i.player.age,
    club: i.club,
    league: i.league,
    position: i.player.position,
    overall: i.player.overall,
    potential: i.player.potential,
  }));
  const oldestActivePlayers = [...allActive]
    .sort((a, b) => b.player.age - a.player.age)
    .slice(0, 10)
    .map((i) => ({
      name: i.player.name,
      age: i.player.age,
      club: i.club,
      league: i.league,
      position: i.player.position,
      overall: i.player.overall,
    }));

  // 3. Ballon d'Or winners list across all history
  const bdorWinMap = new Map<string, { wins: number; years: number[]; club: string; status: 'active' | 'retired'; peakOvr: number; position: string }>();

  for (const h of history) {
    if (h.ballon_dor) {
      const winnerName = h.ballon_dor;
      const existing = bdorWinMap.get(winnerName) || { wins: 0, years: [], club: '', status: 'retired', peakOvr: 0, position: '' };
      existing.wins += 1;
      existing.years.push(h.year);
      bdorWinMap.set(winnerName, existing);
    }
  }

  for (const item of allActive) {
    const p = item.player;
    const wins = p.career_stats?.ballon_dor_wins || 0;
    if (wins > 0 || bdorWinMap.has(p.name)) {
      const rec = bdorWinMap.get(p.name) || { wins, years: [], club: item.club, status: 'active', peakOvr: p.peak_overall ?? p.overall, position: p.position };
      rec.wins = Math.max(rec.wins, wins);
      rec.club = item.club;
      rec.status = 'active';
      rec.peakOvr = Math.max(rec.peakOvr, p.peak_overall ?? p.overall);
      rec.position = p.position;
      bdorWinMap.set(p.name, rec);
    }
  }
  for (const rp of retired) {
    const wins = rp.career_stats?.ballon_dor_wins || 0;
    if (wins > 0 || bdorWinMap.has(rp.name)) {
      const rec = bdorWinMap.get(rp.name) || { wins, years: [], club: rp.club_at_retirement, status: 'retired', peakOvr: rp.peak_overall ?? rp.overall_at_retirement, position: rp.position };
      rec.wins = Math.max(rec.wins, wins);
      if (!rec.club) rec.club = rp.club_at_retirement;
      rec.peakOvr = Math.max(rec.peakOvr, rp.peak_overall ?? rp.overall_at_retirement);
      rec.position = rp.position;
      bdorWinMap.set(rp.name, rec);
    }
  }

  const ballonDorLeaders = Array.from(bdorWinMap.entries())
    .map(([name, data]) => ({ name, ...data }))
    .sort((a, b) => b.wins - a.wins || b.peakOvr - a.peakOvr);

  // 4. All-time top goalscorers
  const allCareerScorers = allOldestCandidates
    .filter((p) => p.goals > 0)
    .sort((a, b) => b.goals - a.goals);
  const topGoalscorers = allCareerScorers.slice(0, 15).map((p) => ({
    name: p.name,
    goals: p.goals,
    apps: p.apps,
    club: p.club,
    status: p.status,
    bdorWins: p.bdorWins,
    peakOvr: p.peakOvr,
  }));

  // 5. All-time appearances
  const allAppearances = [...allOldestCandidates].sort((a, b) => b.apps - a.apps);
  const topAppearances = allAppearances.slice(0, 15).map((p) => ({
    name: p.name,
    apps: p.apps,
    goals: p.goals,
    club: p.club,
    status: p.status,
    peakOvr: p.peakOvr,
  }));

  // 6. Highest peak ratings in history
  const allPeaks = [...allOldestCandidates].sort((a, b) => b.peakOvr - a.peakOvr || b.overall - a.overall);
  const highestPeakPlayers = allPeaks.slice(0, 15).map((p) => ({
    name: p.name,
    peakOvr: p.peakOvr,
    currentOvr: p.overall,
    status: p.status,
    position: p.position,
  }));

  // 7. Top clubs by trophies
  const topClubsByTrophies = clubsList
    .map((c) => {
      const lt = c.trophies.league_titles || 0;
      const t2 = c.trophies.tier2_titles || 0;
      const dc = c.trophies.domestic_cup_titles || 0;
      const cc = c.trophies.champions_cup_titles || 0;
      const scc = c.trophies.second_champions_cup_titles || 0;
      const cwc = c.trophies.cwc_titles || 0;
      const custom = Object.values(c.trophies.custom_cups_titles || {}).reduce((s, v) => s + (v || 0), 0);
      return {
        name: c.name,
        league: c.league,
        leagueTier: c.leagueTier,
        leagueTitles: lt,
        tier2Titles: t2,
        domesticCupTitles: dc,
        championsCupTitles: cc,
        secondChampionsCupTitles: scc,
        cwcTitles: cwc,
        totalTrophies: lt + t2 + dc + cc + scc + cwc + custom,
        reputation: c.rep,
      };
    })
    .sort((a, b) => b.totalTrophies - a.totalTrophies || b.championsCupTitles - a.championsCupTitles || b.reputation - a.reputation)
    .slice(0, 15);

  // 8. Top clubs current (reputation & morale)
  const topClubsCurrent = [...clubsList]
    .sort((a, b) => b.rep - a.rep)
    .slice(0, 12)
    .map((c) => ({
      name: c.name,
      league: c.league,
      reputation: c.rep,
      morale: c.morale,
    }));

  // 9. Records Summary
  const recordsSummary: Array<{
    key: string;
    label: string;
    value: number | string;
    holder?: string;
    club?: string;
    year?: number;
  }> = [];

  const rawRecords = state.records || {};
  const recordLabels: Record<string, string> = {
    most_goals_season: 'Most Goals in a Single Season',
    most_assists_season: 'Most Assists in a Single Season',
    highest_match_rating_season: 'Highest Avg Match Rating in a Season',
    most_clean_sheets_season: 'Most Clean Sheets in a Season',
    champions_cup_most_goals_season: 'Champions Cup Most Goals in a Season',
    biggest_league_win: 'Biggest Margin League Win',
    highest_scoring_match: 'Highest Scoring Match',
  };

  for (const [k, rec] of Object.entries(rawRecords)) {
    recordsSummary.push({
      key: k,
      label: recordLabels[k] || k.replace(/_/g, ' '),
      value: rec.score ? `${rec.value} (${rec.score})` : rec.value,
      holder: rec.player || (rec.home && rec.away ? `${rec.home} vs ${rec.away}` : undefined),
      club: rec.club || rec.team,
      year: rec.year,
    });
  }

  // 10. All seasons recap & recent seasons
  const allSeasonsSummary = [...history].reverse().map((h) => ({
    year: h.year,
    championsCup: h.champions_cup_champion,
    secondChampionsCup: h.second_champions_cup_champion ?? null,
    cup: h.cup_champion,
    ballonDor: h.ballon_dor,
    worldCup: h.world_cup_champion ?? null,
    nationsLeague: h.nations_league_champion ?? null,
    alloverLeague: h.allover_league_champion ?? null,
    customCupChampions: h.custom_cup_champions,
    domesticCupChampions: h.domestic_cup_champions,
    promotionsRelegations: h.promotions_relegations,
    leagueWinners: h.league_champions || {},
  }));
  const recentSeasons = allSeasonsSummary.slice(0, 5);

  const fifaWorldRankings = computeWorldNationRankings(state).map((n) => ({
    rank: n.rank,
    name: n.name,
    code: n.code,
    confederation: n.confederation,
    domesticLeague: n.domesticLeague,
    points: n.points,
    division: n.division,
    regionalLeague: n.regionalLeague,
    worldCupTitles: n.worldCupTitles,
    nationsLeagueTitles: n.nationsLeagueTitles,
    alloverLeagueTitles: n.alloverLeagueTitles,
  }));
  const fifaWorldRankingsTop15 = fifaWorldRankings.slice(0, 15);

  const internationalRecentWinners = {
    worldCup: getWorldCupPastWinners(state).slice(0, 8).map((w) => ({
      year: w.year,
      champion: w.champion,
      runnerUp: w.runnerUp,
    })),
    nationsLeague: getNationsLeaguePastWinners(state).slice(0, 8).map((w) => ({
      year: w.year,
      champion: w.champion,
    })),
    alloverLeague: getAlloverLeaguePastWinners(state).slice(0, 8).map((w) => ({
      year: w.year,
      champion: w.champion,
    })),
  };

  // 11. League standings from digest
  const leagueStandings: UniverseFacts['leagueStandings'] = {};
  for (const [lgCode, s] of Object.entries(digest?.standings || {})) {
    leagueStandings[lgCode] = {
      name: s.name,
      tier: s.tier ?? getLeagueTier(lgCode, state.players?.[lgCode]),
      table: s.table.map((r) => ({
        pos: r.pos,
        club: r.club,
        P: r.P,
        W: r.W,
        D: r.D,
        L: r.L,
        GF: r.GF,
        GA: r.GA,
        Pts: r.Pts,
      })),
    };
  }

  // 12. Compact directory of all clubs
  const clubsDirectory = clubsList
    .sort((a, b) => b.rep - a.rep)
    .map((c) => ({
      name: c.name,
      league: c.league,
      leagueTier: c.leagueTier,
      rep: c.rep,
      morale: c.morale,
      style: c.style,
      inFormation: c.inFormation,
      outFormation: c.outFormation,
      manager: c.manager,
      managerAdaptability: c.managerAdaptability,
      managerDna: c.managerDna,
      trophies:
        (c.trophies.league_titles || 0) +
        (c.trophies.tier2_titles || 0) +
        (c.trophies.domestic_cup_titles || 0) +
        (c.trophies.champions_cup_titles || 0) +
        (c.trophies.second_champions_cup_titles || 0) +
        (c.trophies.cwc_titles || 0) +
        Object.values(c.trophies.custom_cups_titles || {}).reduce((s, v) => s + (v || 0), 0),
    }));

  // 13. Current season digest snapshot
  const latestHist = history[history.length - 1];
  const currentSeasonDigest: UniverseFacts['currentSeasonDigest'] = {
    championsCupWinner: latestHist?.champions_cup_champion ?? null,
    championsCupRunnerUp: latestHist?.champions_cup_runner_up ?? null,
    secondChampionsCupWinner: latestHist?.second_champions_cup_champion ?? null,
    secondChampionsCupRunnerUp: latestHist?.second_champions_cup_runner_up ?? null,
    cwcWinner: latestHist?.cup_champion ?? null,
    promotionsRelegations: digest?.promotionsRelegations ?? latestHist?.promotions_relegations,
    globalGoldenBoot: digest?.globalBoot ?? null,
    managerOfSeason: digest?.managerOfSeason
      ? {
          league: digest.managerOfSeason.league,
          club: digest.managerOfSeason.club,
          manager: digest.managerOfSeason.manager,
          delta: digest.managerOfSeason.delta,
          predicted: digest.managerOfSeason.predicted,
          actual: digest.managerOfSeason.actual,
        }
      : null,
    ballonDorTop15: (digest?.ballonDor?.top_100 || digest?.ballonDor?.top_10 || []).slice(0, 15).map((b) => ({
      rank: b.rank,
      name: b.name,
      club: b.club,
      league: b.league,
      position: b.position,
      age: b.age,
      overall: b.overall,
      goals: b.goals,
      assists: b.assists,
      avgRating: b.avg_rating,
      votePct: b.vote_pct,
    })),
    topTransfers: (digest?.thisSeasonTransfers || []).slice(0, 15).map((t) => ({
      player: t.player_name,
      pos: t.player_pos,
      from: t.from,
      to: t.to,
      age: t.age_at_transfer,
      ovr: t.overall_at_transfer,
      value: formatMarketValue(t.market_value_at_transfer),
    })),
    notableRetirements: (digest?.retiredThisYear || []).slice(0, 12).map((r) => ({
      name: r.name,
      pos: r.position,
      age: r.age,
      club: r.club,
      peakOvr: r.peak_overall ?? r.overall,
      careerApps: r.career_apps,
      careerGoals: r.career_goals,
      bdorWins: r.career_ballon_dor_wins,
    })),
    headlines: (digest?.headlines || []).slice(0, 12),
    isWorldCupYear: digest?.isWorldCupYear ?? currentYear % 4 === 2,
    worldCup: digest?.worldCupSummary ?? null,
    nationsLeague: digest?.nationsLeagueSummary ?? null,
    alloverLeague: digest?.alloverLeagueSummary ?? null,
    customCups: digest?.customCupAwards
      ? Object.values(digest.customCupAwards).map((c) => ({
          name: c.name,
          shortName: c.shortName,
          champion: c.champion,
          runnerUp: c.runner_up,
        }))
      : undefined,
    domesticCups: digest?.domesticCupAwards
      ? Object.values(digest.domesticCupAwards).map((c) => ({
          tier1Code: c.tier1Code,
          name: c.name,
          champion: c.champion,
          runnerUp: c.runner_up,
        }))
      : undefined,
    seasonLoansCount: digest?.thisSeasonLoans?.length ?? state.live_season?.seasonLoans?.length ?? 0,
    notableLoans: (digest?.thisSeasonLoans || state.live_season?.seasonLoans || []).slice(0, 12).map((l) => ({
      player: l.playerName,
      from: l.from,
      to: l.to,
      window: l.window,
      status: l.status,
    })),
    earlyInternationalRetirements: (digest?.internationalRetirements || []).slice(0, 10),
  };

  return {
    currentYear,
    startYear,
    totalSeasonsSimulated,
    totalActivePlayers: allActive.length,
    totalRetiredPlayers: retired.length,
    totalClubs: clubsList.length,
    oldestEverPlayers,
    youngestActivePlayers,
    oldestActivePlayers,
    ballonDorLeaders,
    topGoalscorers,
    topAppearances,
    highestPeakPlayers,
    topClubsByTrophies,
    topClubsCurrent,
    recordsSummary,
    recentSeasons,
    allSeasonsSummary,
    fifaWorldRankings,
    fifaWorldRankingsTop15,
    internationalRecentWinners,
    leagueStandings,
    clubsDirectory,
    currentSeasonDigest,
  };
}

export interface QueryEntityDossiers {
  matchedPlayers: Array<{
    name: string;
    status: 'active' | 'retired';
    club: string;
    league: string;
    position: string;
    nationality: string;
    age: number;
    overall: number;
    peakOverall?: number;
    peakYear?: number;
    potential?: number;
    squadRole?: string;
    marketValue?: string;
    traits?: string[];
    topAttributes?: Record<string, number>;
    seasonStats?: {
      apps: number;
      goals: number;
      assists: number;
      motm: number;
      xg: number;
      avgRating: number;
      cleanSheets: number;
    };
    careerStats: {
      apps: number;
      goals: number;
      assists: number;
      motm: number;
      seasons: number;
      bdorWins: number;
      championsCupWins: number;
      transfers: Array<{ year: number; from: string; to: string; ovr: number }>;
    };
    internationalRetired?: boolean;
    internationalRetiredYear?: number;
    seasonInternationalStats?: {
      apps: number;
      goals: number;
      assists: number;
      motm: number;
      avgRating: number;
      cleanSheets: number;
    };
    internationalStats?: {
      caps: number;
      goals: number;
      assists: number;
      motm: number;
      avgRating: number;
      worldCupApps: number;
      worldCupGoals: number;
      worldCupWins: number;
      nationsLeagueWins: number;
      alloverLeagueWins: number;
      tournamentTrophies: number;
    };
    retiredYear?: number;
  }>;
  matchedClubs: Array<{
    name: string;
    league: string;
    leagueTier: 1 | 2;
    reputation: number;
    morale: number;
    playingStyle: string;
    inPossessionFormation: string;
    outOfPossessionFormation: string;
    manager: string;
    stadium: string;
    capacity: number;
    academyRating: number;
    facilities?: ClubFacilities;
    coachesCount?: number;
    medicalStaffCount?: number;
    boardCulture?: BoardCulture;
    trophies: {
      leagueTitles: number;
      tier2Titles: number;
      championsCupTitles: number;
      championsCupFinals: number;
      secondChampionsCupTitles: number;
      secondChampionsCupFinals: number;
      cwcTitles: number;
    };
    divisionHistory?: Record<string, DivisionHistoryEntry>;
    currentStanding?: { pos: number; P: number; W: number; D: number; L: number; GF: number; GA: number; Pts: number };
    squad: Array<{
      name: string;
      pos: string;
      age: number;
      ovr: number;
      pot: number;
      role: string;
      apps: number;
      goals: number;
      assists: number;
      rating: number;
    }>;
  }>;
  matchedNations?: Array<{
    name: string;
    code: string;
    confederation: string;
    domesticLeague?: string | null;
    worldRank: number;
    rankingPoints: number;
    nationsLeagueDivision?: string | null;
    playingStyle: string;
    inPossessionFormation: string;
    outOfPossessionFormation: string;
    manager: string;
    morale: number;
    trophies: {
      worldCupTitles: number;
      worldCupFinals: number;
      worldCupThirdPlace: number;
      nationsLeagueTitles: number;
      alloverLeagueTitles: number;
    };
    topEligiblePlayers: Array<{
      name: string;
      pos: string;
      age: number;
      ovr: number;
      club: string;
      league: string;
      caps: number;
      intlGoals: number;
    }>;
  }>;
  matchedSeasons: Array<{
    year: number;
    leagueChampions: Record<string, string>;
    championsCupChampion?: string | null;
    championsCupRunnerUp?: string | null;
    cupChampion?: string | null;
    worldCupChampion?: string | null;
    worldCupRunnerUp?: string | null;
    nationsLeagueChampion?: string | null;
    alloverLeagueChampion?: string | null;
    ballonDor?: string | null;
    awardWinners?: unknown;
  }>;
  topActivePlayersByPos?: Record<string, Array<{ name: string; club: string; league: string; age: number; ovr: number; pot: number; goals: number; assists: number }>>;
}

/**
 * Dynamically extracts detailed dossiers for any players, clubs, leagues, positions,
 * or season years mentioned in the current query or recent conversation turns.
 */
export function buildQueryEntityDossiers(
  state: StateFile,
  digest: YearbookDigest | null | undefined,
  queryText: string,
  recentTexts: string[] = []
): QueryEntityDossiers {
  const combinedText = [queryText, ...recentTexts.slice(-4)].join(' ').toLowerCase();
  const tokens = combinedText
    .replace(/[^a-z0-9\s'-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 3);

  const matchedClubs: QueryEntityDossiers['matchedClubs'] = [];
  const matchedPlayers: QueryEntityDossiers['matchedPlayers'] = [];
  const matchedSeasons: QueryEntityDossiers['matchedSeasons'] = [];

  const standingsLookup = new Map<string, { pos: number; P: number; W: number; D: number; L: number; GF: number; GA: number; Pts: number }>();
  for (const s of Object.values(digest?.standings || {})) {
    for (const row of s.table) {
      standingsLookup.set(row.club, row);
    }
  }

  const formatPlayerDossier = (p: Player, club: string, league: string) => {
    const topAttrs = Object.entries(p.attributes || {})
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .reduce<Record<string, number>>((acc, [k, v]) => {
        acc[k] = v;
        return acc;
      }, {});
    return {
      name: p.name,
      status: 'active' as const,
      club,
      league,
      position: p.position,
      nationality: p.nationality,
      age: p.age,
      overall: p.overall,
      peakOverall: p.peak_overall ?? p.overall,
      peakYear: p.peak_overall_year,
      potential: p.potential,
      squadRole: String(p.squad_role),
      marketValue: formatMarketValue(p.market_value),
      loanInfo: p.loan_info?.active ? { parentClub: p.loan_info.parentClub, parentLeague: p.loan_info.parentLeague, wageSplitPct: p.loan_info.wageSplitPct, optionToBuyM: p.loan_info.optionToBuyM ?? null } : undefined,
      traits: p.traits || [],
      topAttributes: topAttrs,
      seasonStats: {
        apps: p.season_stats?.apps || 0,
        goals: p.season_stats?.goals || 0,
        assists: p.season_stats?.assists || 0,
        motm: p.season_stats?.motm || 0,
        xg: Math.round((p.season_stats?.xg || 0) * 100) / 100,
        avgRating: playerAvgRating(p),
        cleanSheets: p.season_stats?.clean_sheets || 0,
      },
      careerStats: {
        apps: (p.career_stats?.apps || 0) + (p.season_stats?.apps || 0),
        goals: (p.career_stats?.goals || 0) + (p.season_stats?.goals || 0),
        assists: (p.career_stats?.assists || 0) + (p.season_stats?.assists || 0),
        motm: (p.career_stats?.motm || 0) + (p.season_stats?.motm || 0),
        seasons: p.career_stats?.seasons || 0,
        bdorWins: p.career_stats?.ballon_dor_wins || 0,
        championsCupWins: p.career_stats?.champions_cup_wins || 0,
        transfers: (p.career_stats?.transfers || []).slice(-8).map((t) => ({
          year: t.season,
          from: t.from,
          to: t.to,
          ovr: t.overall_at_transfer,
        })),
      },
      internationalRetired: Boolean(p.internationalRetired),
      internationalRetiredYear: p.internationalRetiredYear,
      seasonInternationalStats: p.seasonInternationalStats
        ? {
            apps: p.seasonInternationalStats.apps || 0,
            goals: p.seasonInternationalStats.goals || 0,
            assists: p.seasonInternationalStats.assists || 0,
            motm: p.seasonInternationalStats.motm || 0,
            avgRating:
              (p.seasonInternationalStats.rating_count || 0) > 0
                ? Math.round((p.seasonInternationalStats.rating_sum / p.seasonInternationalStats.rating_count) * 100) / 100
                : 0,
            cleanSheets: p.seasonInternationalStats.clean_sheets || 0,
          }
        : undefined,
      internationalStats: p.internationalStats
        ? {
            caps: p.internationalStats.caps || 0,
            goals: p.internationalStats.goals || 0,
            assists: p.internationalStats.assists || 0,
            motm: p.internationalStats.motm || 0,
            avgRating:
              (p.internationalStats.rating_count || 0) > 0
                ? Math.round((p.internationalStats.rating_sum / p.internationalStats.rating_count) * 100) / 100
                : 0,
            worldCupApps: p.internationalStats.world_cup_apps || 0,
            worldCupGoals: p.internationalStats.world_cup_goals || 0,
            worldCupWins: p.internationalStats.world_cup_wins || 0,
            nationsLeagueWins: p.internationalStats.nations_league_wins || 0,
            alloverLeagueWins: p.internationalStats.allover_league_wins || 0,
            tournamentTrophies: p.internationalStats.tournament_trophies || 0,
          }
        : undefined,
    };
  };

  const formatRetiredDossier = (rp: RetiredPlayer) => ({
    name: rp.name,
    status: 'retired' as const,
    club: rp.club_at_retirement,
    league: rp.league_at_retirement,
    position: rp.position,
    nationality: rp.nationality,
    age: rp.age_at_retirement,
    overall: rp.overall_at_retirement,
    peakOverall: rp.peak_overall ?? rp.overall_at_retirement,
    peakYear: rp.peak_overall_year,
    retiredYear: rp.retired_year,
    retirementReason: rp.retirement_reason,
    retirementDetail: rp.retirement_detail,
    internationalRetired: rp.internationalRetired,
    internationalRetiredYear: rp.internationalRetiredYear,
    internationalStats: rp.internationalStats
      ? {
          caps: rp.internationalStats.caps || 0,
          goals: rp.internationalStats.goals || 0,
          assists: rp.internationalStats.assists || 0,
          motm: rp.internationalStats.motm || 0,
          avgRating:
            (rp.internationalStats.rating_count || 0) > 0
              ? Math.round((rp.internationalStats.rating_sum / rp.internationalStats.rating_count) * 100) / 100
              : 0,
          worldCupApps: rp.internationalStats.world_cup_apps || 0,
          worldCupGoals: rp.internationalStats.world_cup_goals || 0,
          worldCupWins: rp.internationalStats.world_cup_wins || 0,
          nationsLeagueWins: rp.internationalStats.nations_league_wins || 0,
          alloverLeagueWins: rp.internationalStats.allover_league_wins || 0,
          tournamentTrophies: rp.internationalStats.tournament_trophies || 0,
        }
      : undefined,
    careerStats: {
      apps: rp.career_stats?.apps || 0,
      goals: rp.career_stats?.goals || 0,
      assists: rp.career_stats?.assists || 0,
      motm: rp.career_stats?.motm || 0,
      seasons: rp.career_stats?.seasons || 0,
      bdorWins: rp.career_stats?.ballon_dor_wins || 0,
      championsCupWins: rp.career_stats?.champions_cup_wins || 0,
      transfers: (rp.career_stats?.transfers || []).slice(-8).map((t) => ({
        year: t.season,
        from: t.from,
        to: t.to,
        ovr: t.overall_at_transfer,
      })),
    },
  });

  // Match clubs (full name or multi-word partial match)
  for (const [lgCode, lgInfo] of Object.entries(state.players || {})) {
    for (const [cname, club] of Object.entries(lgInfo.clubs || {})) {
      const cnameLower = cname.toLowerCase();
      const clubTokens = cnameLower.split(/\s+/).filter((w) => w.length >= 4);
      const isMatch =
        combinedText.includes(cnameLower) ||
        clubTokens.some((w) => tokens.includes(w));

      if (isMatch && matchedClubs.length < 8) {
        matchedClubs.push({
          name: cname,
          league: lgCode,
          leagueTier: getLeagueTier(lgCode, lgInfo),
          reputation: club.reputation,
          morale: club.morale ?? 75,
          playingStyle: club.playing_style,
          inPossessionFormation: club.in_possession_formation,
          outOfPossessionFormation: club.out_of_possession_formation,
          manager: club.manager?.name || 'Unknown',
          stadium: club.stadium?.name || 'Unknown',
          capacity: club.stadium?.capacity || 0,
          academyRating: club.academy_rating,
          facilities: club.facilities,
          coachesCount: club.coaches?.length || 0,
          medicalStaffCount: club.medical_staff?.length || 0,
          boardCulture: club.board?.culture,
          trophies: {
            leagueTitles: club.trophies?.league_titles || 0,
            tier2Titles: club.trophies?.tier2_titles || 0,
            championsCupTitles: club.trophies?.champions_cup_titles || 0,
            championsCupFinals: club.trophies?.champions_cup_finals || 0,
            secondChampionsCupTitles: club.trophies?.second_champions_cup_titles || 0,
            secondChampionsCupFinals: club.trophies?.second_champions_cup_finals || 0,
            cwcTitles: club.trophies?.cwc_titles || 0,
          },
          divisionHistory: club.division_history,
          currentStanding: standingsLookup.get(cname),
          squad: [...(club.players || [])]
            .sort((a, b) => b.overall - a.overall)
            .map((p) => ({
              name: p.name,
              pos: p.position,
              age: p.age,
              ovr: p.overall,
              pot: p.potential,
              role: String(p.squad_role),
              apps: p.season_stats?.apps || 0,
              goals: p.season_stats?.goals || 0,
              assists: p.season_stats?.assists || 0,
              rating: playerAvgRating(p),
            })),
        });
      }

      // Match active players
      for (const p of club.players || []) {
        const pnameLower = p.name.toLowerCase();
        const nameParts = pnameLower.split(/\s+/).filter((w) => w.length >= 4);
        const isPlayerMatch =
          combinedText.includes(pnameLower) ||
          (nameParts.length > 0 && nameParts.every((part) => tokens.includes(part))) ||
          nameParts.some((part) => part.length >= 5 && tokens.includes(part));

        if (isPlayerMatch && matchedPlayers.length < 14) {
          matchedPlayers.push(formatPlayerDossier(p, cname, lgCode));
        }
      }
    }
  }

  // Match retired players
  for (const rp of state.retired_players || []) {
    if (matchedPlayers.length >= 16) break;
    const pnameLower = rp.name.toLowerCase();
    const nameParts = pnameLower.split(/\s+/).filter((w) => w.length >= 4);
    const isMatch =
      combinedText.includes(pnameLower) ||
      (nameParts.length > 0 && nameParts.every((part) => tokens.includes(part))) ||
      nameParts.some((part) => part.length >= 5 && tokens.includes(part));

    if (isMatch) {
      matchedPlayers.push(formatRetiredDossier(rp));
    }
  }

  // Match national teams
  const matchedNations: NonNullable<QueryEntityDossiers['matchedNations']> = [];
  for (const nat of Object.values(state.nations || {})) {
    const nLower = nat.name.toLowerCase();
    const codeLower = nat.code.toLowerCase();
    const isNationMatch =
      combinedText.includes(nLower) ||
      new RegExp(`\\b${codeLower}\\b`).test(combinedText);

    if (isNationMatch && matchedNations.length < 8) {
      const eligible: Array<{
        name: string;
        pos: string;
        age: number;
        ovr: number;
        club: string;
        league: string;
        caps: number;
        intlGoals: number;
      }> = [];
      for (const [lgCode, lgInfo] of Object.entries(state.players || {})) {
        for (const [cname, club] of Object.entries(lgInfo.clubs || {})) {
          for (const p of club.players || []) {
            if (p.nationality === nat.name && !p.internationalRetired) {
              eligible.push({
                name: p.name,
                pos: p.position,
                age: p.age,
                ovr: p.overall,
                club: cname,
                league: lgCode,
                caps: p.internationalStats?.caps || 0,
                intlGoals: p.internationalStats?.goals || 0,
              });
            }
          }
        }
      }
      eligible.sort((a, b) => b.ovr - a.ovr);
      matchedNations.push({
        name: nat.name,
        code: nat.code,
        confederation: nat.confederation,
        domesticLeague: nat.domesticLeague || null,
        worldRank: nat.world_rank,
        rankingPoints: nat.ranking_points,
        nationsLeagueDivision: nat.confederation === 'Europe' ? nat.nations_league_division || null : null,
        playingStyle: nat.playing_style,
        inPossessionFormation: nat.in_possession_formation,
        outOfPossessionFormation: nat.out_of_possession_formation,
        manager: nat.manager?.name || 'National Coach',
        morale: nat.morale ?? 75,
        trophies: {
          worldCupTitles: nat.trophies?.world_cup_titles || 0,
          worldCupFinals: nat.trophies?.world_cup_finals || 0,
          worldCupThirdPlace: nat.trophies?.world_cup_third_place || 0,
          nationsLeagueTitles: nat.trophies?.nations_league_titles || 0,
          alloverLeagueTitles: nat.trophies?.allover_league_titles || 0,
        },
        topEligiblePlayers: eligible.slice(0, 15),
      });
    }
  }

  // Match specific years mentioned (e.g., 2026, 2031)
  const yearMatches = combinedText.match(/\b(19|20|21)\d{2}\b/g);
  if (yearMatches) {
    const wantedYears = new Set(yearMatches.map(Number));
    for (const h of state.history || []) {
      if (wantedYears.has(h.year) && matchedSeasons.length < 6) {
        matchedSeasons.push({
          year: h.year,
          leagueChampions: h.league_champions || {},
          championsCupChampion: h.champions_cup_champion,
          championsCupRunnerUp: h.champions_cup_runner_up,
          cupChampion: h.cup_champion,
          worldCupChampion: h.world_cup_champion ?? null,
          worldCupRunnerUp: h.world_cup_runner_up ?? null,
          nationsLeagueChampion: h.nations_league_champion ?? null,
          alloverLeagueChampion: h.allover_league_champion ?? null,
          ballonDor: h.ballon_dor,
          awardWinners: h.award_winners,
        });
      }
    }
  }

  // If user mentions a position or "best players" / "top players", attach top active players by overall
  const posList = ['GK', 'CB', 'LB', 'RB', 'CDM', 'CM', 'CAM', 'LM', 'RM', 'LW', 'RW', 'ST'];
  const mentionedPositions = posList.filter((pos) => new RegExp(`\\b${pos.toLowerCase()}\\b`).test(combinedText));
  const asksAboutPlayers =
    mentionedPositions.length > 0 ||
    /\b(best|top|highest|rated|squad|star|midfield|forward|striker|defender|keeper|goalkeeper|winger|scout|recommend|sign)\b/.test(combinedText);

  let topActivePlayersByPos: QueryEntityDossiers['topActivePlayersByPos'];
  if (asksAboutPlayers) {
    const targetPositions = mentionedPositions.length > 0 ? mentionedPositions : ['ST', 'CAM', 'CM', 'CB', 'GK'];
    topActivePlayersByPos = {};
    for (const targetPos of targetPositions.slice(0, 5)) {
      const pool: Array<{ name: string; club: string; league: string; age: number; ovr: number; pot: number; goals: number; assists: number }> = [];
      for (const [lgCode, lgInfo] of Object.entries(state.players || {})) {
        for (const [cname, club] of Object.entries(lgInfo.clubs || {})) {
          for (const p of club.players || []) {
            if (p.position === targetPos) {
              pool.push({
                name: p.name,
                club: cname,
                league: lgCode,
                age: p.age,
                ovr: p.overall,
                pot: p.potential,
                goals: p.season_stats?.goals || 0,
                assists: p.season_stats?.assists || 0,
              });
            }
          }
        }
      }
      pool.sort((a, b) => b.ovr - a.ovr || b.pot - a.pot);
      topActivePlayersByPos[targetPos] = pool.slice(0, 8);
    }
  }

  return {
    matchedPlayers,
    matchedClubs,
    matchedNations: matchedNations.length ? matchedNations : undefined,
    matchedSeasons,
    topActivePlayersByPos,
  };
}

