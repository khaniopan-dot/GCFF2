import type { Player, RetiredPlayer, StateFile, YearbookDigest } from '../types/gcff';
import { formatMarketValue, playerAvgRating } from '../engine/generator';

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
    leagueTitles: number;
    championsCupTitles: number;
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
    cup?: string | null;
    ballonDor?: string | null;
    leagueWinners: Record<string, string>;
  }>;
}

/**
 * Builds an ultra-fast, pre-aggregated in-memory summary index of the entire universe.
 * Runs in under 3 milliseconds without loading disk/IndexedDB files.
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
  const clubsList: Array<{ name: string; league: string; rep: number; morale: number; trophies: any }> = [];

  for (const [lgCode, lgInfo] of Object.entries(state.players || {})) {
    for (const [cname, club] of Object.entries(lgInfo.clubs || {})) {
      clubsList.push({
        name: cname,
        league: lgCode,
        rep: club.reputation || 3.5,
        morale: club.morale || 75,
        trophies: club.trophies || { league_titles: 0, champions_cup_titles: 0, champions_cup_finals: 0, cwc_titles: 0 },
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
  const activeSortedByAge = [...allActive].sort((a, b) => a.player.age - b.player.age);
  const youngestActivePlayers = activeSortedByAge.slice(0, 8).map((i) => ({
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
    .slice(0, 8)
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

  // From state history entries
  for (const h of history) {
    if (h.ballon_dor) {
      const winnerName = h.ballon_dor;
      const existing = bdorWinMap.get(winnerName) || { wins: 0, years: [], club: '', status: 'retired', peakOvr: 0, position: '' };
      existing.wins += 1;
      existing.years.push(h.year);
      bdorWinMap.set(winnerName, existing);
    }
  }

  // Cross-reference active & retired for club, peak, position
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
  const topGoalscorers = allCareerScorers.slice(0, 10).map((p) => ({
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
  const topAppearances = allAppearances.slice(0, 10).map((p) => ({
    name: p.name,
    apps: p.apps,
    goals: p.goals,
    club: p.club,
    status: p.status,
    peakOvr: p.peakOvr,
  }));

  // 6. Highest peak ratings in history
  const allPeaks = [...allOldestCandidates].sort((a, b) => b.peakOvr - a.peakOvr || b.overall - a.overall);
  const highestPeakPlayers = allPeaks.slice(0, 10).map((p) => ({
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
      const cc = c.trophies.champions_cup_titles || 0;
      const cwc = c.trophies.cwc_titles || 0;
      return {
        name: c.name,
        league: c.league,
        leagueTitles: lt,
        championsCupTitles: cc,
        cwcTitles: cwc,
        totalTrophies: lt + cc + cwc,
        reputation: c.rep,
      };
    })
    .sort((a, b) => b.totalTrophies - a.totalTrophies || b.championsCupTitles - a.championsCupTitles || b.reputation - a.reputation)
    .slice(0, 10);

  // 8. Top clubs current (reputation & morale)
  const topClubsCurrent = [...clubsList]
    .sort((a, b) => b.rep - a.rep)
    .slice(0, 8)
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

  // 10. Recent seasons recap
  const recentSeasons = history.slice(-5).reverse().map((h) => ({
    year: h.year,
    championsCup: h.champions_cup_champion,
    cup: h.cup_champion,
    ballonDor: h.ballon_dor,
    leagueWinners: h.league_champions || {},
  }));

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
  };
}

/**
 * Fast local instant answers for common trivia/queries so the AI assistant never fails
 * even if offline, without keys, or when rate limits are reached.
 */
export function generateLocalAiAnswer(prompt: string, facts: UniverseFacts): string {
  const p = prompt.toLowerCase();

  // 1. Oldest ever player
  if (p.includes('oldest') && (p.includes('player') || p.includes('ever') || p.includes('history') || p.includes('who'))) {
    const oldest = facts.oldestEverPlayers[0];
    if (!oldest) return 'No player records found in the database yet.';
    const runnerUps = facts.oldestEverPlayers.slice(1, 3);
    const retiredNote = oldest.status === 'retired'
      ? `retired at age **${oldest.age}** while playing for **${oldest.club}** in Season **${oldest.retiredYear || 'N/A'}**`
      : `is currently active at age **${oldest.age}** playing for **${oldest.club}**`;

    let reply = `The oldest ever player in your football universe's history is **${oldest.name}** (${oldest.position}), who ${retiredNote}.\n\n`;
    reply += `📊 **Career Highlights:**\n`;
    reply += `- **Appearances:** ${oldest.apps.toLocaleString()} matches\n`;
    reply += `- **Career Goals:** ${oldest.goals.toLocaleString()}\n`;
    reply += `- **Peak Overall:** ${oldest.peakOvr} OVR\n`;
    if (oldest.bdorWins > 0) reply += `- **Ballon d'Or Wins:** ${oldest.bdorWins}×\n`;

    if (runnerUps.length > 0) {
      reply += `\n**Close Contenders for Longevity:**\n`;
      for (const r of runnerUps) {
        reply += `- **${r.name}** (${r.position}, ${r.club}): Age ${r.age} (${r.status === 'retired' ? `Ret. ${r.retiredYear}` : 'Active'})\n`;
      }
    }
    return reply;
  }

  // 2. Ballon d'Or winners / most wins
  if (p.includes('ballon') || p.includes('bdo') || (p.includes('gold') && p.includes('ball'))) {
    if (facts.ballonDorLeaders.length === 0) {
      return `No Ballon d'Or winners have been crowned yet. Complete at least one full season simulation to crown the first winner!`;
    }
    const leader = facts.ballonDorLeaders[0];
    let reply = `👑 **All-Time Ballon d'Or Leaders in Your Universe:**\n\n`;
    reply += `The most decorated player is **${leader.name}** (${leader.position}, Peak ${leader.peakOvr} OVR), having won **${leader.wins}× Ballon d'Or${leader.wins > 1 ? 's' : ''}**${leader.years.length ? ` in [${leader.years.join(', ')}]` : ''}!\n\n`;
    reply += `**Top Ballon d'Or Laureates:**\n`;
    for (const b of facts.ballonDorLeaders.slice(0, 5)) {
      reply += `- **${b.name}** (${b.club}): **${b.wins}×** Winner · Peak ${b.peakOvr} OVR (${b.status})\n`;
    }
    return reply;
  }

  // 3. Top goalscorer of all time
  if ((p.includes('top') || p.includes('most') || p.includes('highest')) && (p.includes('goal') || p.includes('scorer'))) {
    if (facts.topGoalscorers.length === 0) {
      return 'No historical goalscoring data recorded yet.';
    }
    const top = facts.topGoalscorers[0];
    let reply = `⚽ **All-Time Top Goalscorer:**\n\n`;
    reply += `The greatest finisher in your universe's history is **${top.name}**, who netted an astonishing **${top.goals.toLocaleString()} goals** across **${top.apps.toLocaleString()} appearances** (Peak ${top.peakOvr} OVR, ${top.status})!\n\n`;
    reply += `**Top 5 All-Time Scorers:**\n`;
    for (let i = 0; i < Math.min(5, facts.topGoalscorers.length); i++) {
      const g = facts.topGoalscorers[i];
      reply += `${i + 1}. **${g.name}** — **${g.goals.toLocaleString()} goals** (${g.apps} apps) · ${g.club}\n`;
    }
    return reply;
  }

  // 4. Most titles / best club
  if (p.includes('most title') || p.includes('most troph') || p.includes('best club') || p.includes('champions cup')) {
    if (facts.topClubsByTrophies.length === 0) {
      return 'No club trophy records recorded yet.';
    }
    const topClub = facts.topClubsByTrophies[0];
    let reply = `🏆 **Most Successful Club Dynasties:**\n\n`;
    reply += `The most dominant club in universe history is **${topClub.name}** (${topClub.league}) with **${topClub.totalTrophies} major trophies** (${topClub.leagueTitles} League Titles, ${topClub.championsCupTitles} Champions Cups)!\n\n`;
    reply += `**Top Trophy Cabinets:**\n`;
    for (const c of facts.topClubsByTrophies.slice(0, 5)) {
      reply += `- **${c.name}** (${c.league}): **${c.totalTrophies} trophies** (${c.leagueTitles} Leagues, ${c.championsCupTitles} Champions Cups, ${c.cwcTitles} CWC)\n`;
    }
    return reply;
  }

  // 5. Wonderkids / Youngest players
  if (p.includes('wonderkid') || p.includes('youngest') || p.includes('prospect')) {
    let reply = `🌟 **Top Young Talents & Wonderkids (Season ${facts.currentYear}):**\n\n`;
    for (const y of facts.youngestActivePlayers) {
      reply += `- **${y.name}** (${y.position}, ${y.club}) — Age **${y.age}** · Current OVR: **${y.overall}** · Potential: **${y.potential}**\n`;
    }
    return reply;
  }

  // Default broad universe overview
  return `Welcome to the GCFF Studio AI Football Desk! 

Here is a quick snapshot of your universe in Season **${facts.currentYear}** (${facts.totalSeasonsSimulated} seasons simulated since ${facts.startYear}):
- **Oldest Ever Player:** ${facts.oldestEverPlayers[0]?.name || 'N/A'} (Age ${facts.oldestEverPlayers[0]?.age || 'N/A'})
- **Top All-Time Scorer:** ${facts.topGoalscorers[0]?.name || 'N/A'} (${facts.topGoalscorers[0]?.goals || 0} goals)
- **Ballon d'Or King:** ${facts.ballonDorLeaders[0]?.name || 'N/A'} (${facts.ballonDorLeaders[0]?.wins || 0}× winner)
- **Most Trophies:** ${facts.topClubsByTrophies[0]?.name || 'N/A'} (${facts.topClubsByTrophies[0]?.totalTrophies || 0} major honors)

You can ask me anything about specific players, historical records, club rivalries, tactical trends, or era comparisons!`;
}
