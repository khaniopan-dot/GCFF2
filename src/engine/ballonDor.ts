import {
  BALLON_DOR_MULTIPLIERS,
  CHAMPIONS_CUP_PRESTIGE,
  LEAGUE_POSITION_PRESTIGE,
  POSITION_WEIGHT,
  SECOND_CHAMPIONS_CUP_PRESTIGE,
  getLeagueTier,
} from './constants';
import { playerAvgRating } from './generator';
import { RNG } from './rng';
import type {
  BallonDorCandidate,
  BallonDorResult,
  Club,
  MatchesDatabase,
  Player,
  StateFile,
} from '../types/gcff';

export interface BallonDorContextOverrides {
  leaguePositions?: Record<string, Record<string, number>>;
  championsRuns?: Record<string, string>;
  secondChampionsRuns?: Record<string, string>;
  cupRuns?: Record<string, string>;
  worldCupRuns?: Record<string, string>;
  regionalRuns?: Record<string, string>;
}

function playerKey(p: Pick<Player, 'id' | 'name'>): string {
  return p.id || p.name;
}

function deriveLeaguePositions(
  state: StateFile,
  matchesDb: MatchesDatabase | null
): Record<string, Record<string, number>> {
  const out: Record<string, Record<string, number>> = {};
  const yearKey = String(state.meta?.year || '');
  const db = state.players || {};

  if (matchesDb && Object.keys(matchesDb.leagues || {}).length > 0) {
    for (const [lgCode, lgData] of Object.entries(matchesDb.leagues)) {
      const table: Record<string, { P: number; GF: number; GA: number; Pts: number }> = {};
      for (const week of lgData.weeks || []) {
        for (const m of week) {
          if (!table[m.h]) table[m.h] = { P: 0, GF: 0, GA: 0, Pts: 0 };
          if (!table[m.a]) table[m.a] = { P: 0, GF: 0, GA: 0, Pts: 0 };
          table[m.h].P += 1;
          table[m.a].P += 1;
          table[m.h].GF += m.hg;
          table[m.h].GA += m.ag;
          table[m.a].GF += m.ag;
          table[m.a].GA += m.hg;
          if (m.hg > m.ag) table[m.h].Pts += 3;
          else if (m.ag > m.hg) table[m.a].Pts += 3;
          else {
            table[m.h].Pts += 1;
            table[m.a].Pts += 1;
          }
        }
      }
      const ranked = Object.entries(table).sort((a, b) => {
        if (b[1].Pts !== a[1].Pts) return b[1].Pts - a[1].Pts;
        const gdA = a[1].GF - a[1].GA;
        const gdB = b[1].GF - b[1].GA;
        if (gdB !== gdA) return gdB - gdA;
        return b[1].GF - a[1].GF;
      });
      out[lgCode] = {};
      ranked.forEach(([club], idx) => {
        out[lgCode][club] = idx + 1;
      });
    }
    return out;
  }

  for (const [lgCode, lgInfo] of Object.entries(db)) {
    const histMap = state.club_histories?.[lgCode] || {};
    const clubs = Object.keys(lgInfo.clubs || {});
    clubs.sort((a, b) => {
      const posA = histMap[a]?.[yearKey];
      const posB = histMap[b]?.[yearKey];
      if (posA !== undefined && posB !== undefined) return posA - posB;
      if (posA !== undefined) return -1;
      if (posB !== undefined) return 1;
      return (lgInfo.clubs[b].reputation || 0) - (lgInfo.clubs[a].reputation || 0);
    });
    out[lgCode] = {};
    clubs.forEach((club, idx) => {
      out[lgCode][club] = histMap[club]?.[yearKey] ?? idx + 1;
    });
  }
  return out;
}

function deriveChampionsRuns(matchesDb: MatchesDatabase | null): Record<string, string> {
  const runs: Record<string, string> = {};
  const cc = matchesDb?.champions_cup;
  if (!cc) return runs;

  for (const letter of Object.keys(cc.groups || {})) {
    const rows = cc.groups[letter] || [];
    rows.forEach((r, idx) => {
      runs[r.club] = idx === 0 ? 'GROUP_WINNER' : 'GROUP';
    });
  }
  for (const m of cc.semis || []) {
    if (m.home) runs[m.home] = 'SEMIFINAL';
    if (m.away) runs[m.away] = 'SEMIFINAL';
  }
  if (cc.runner_up) runs[cc.runner_up] = 'RUNNER-UP';
  if (cc.champion) runs[cc.champion] = 'WINNER';
  return runs;
}

function deriveSecondChampionsRuns(matchesDb: MatchesDatabase | null): Record<string, string> {
  const runs: Record<string, string> = {};
  const scc = matchesDb?.second_champions_cup;
  if (!scc) return runs;

  for (const letter of Object.keys(scc.groups || {})) {
    const rows = scc.groups[letter] || [];
    rows.forEach((r, idx) => {
      runs[r.club] = idx === 0 ? 'GROUP_WINNER' : 'GROUP';
    });
  }
  for (const m of scc.semis || []) {
    if (m.home) runs[m.home] = 'SEMIFINAL';
    if (m.away) runs[m.away] = 'SEMIFINAL';
  }
  if (scc.runner_up) runs[scc.runner_up] = 'RUNNER-UP';
  if (scc.champion) runs[scc.champion] = 'WINNER';
  return runs;
}

function deriveCupRuns(matchesDb: MatchesDatabase | null): Record<string, string> {
  const runs: Record<string, string> = {};
  const cup = matchesDb?.cup;
  if (!cup) return runs;

  for (const rows of Object.values(cup.groups || {})) {
    for (const r of rows) {
      if (!runs[r.club]) runs[r.club] = 'GROUP';
    }
  }
  for (const roundName of ['R64', 'R32', 'R16', 'QF', 'SF', 'FINAL']) {
    for (const m of cup.knockout?.[roundName] || []) {
      const tag = roundName === 'FINAL' ? 'RUNNER-UP' : roundName;
      if (m.home && m.home !== cup.champion) runs[m.home] = tag;
      if (m.away && m.away !== cup.champion) runs[m.away] = tag;
    }
  }
  if (cup.champion) runs[cup.champion] = 'CHAMPION';
  return runs;
}

function deriveWorldCupRuns(state: StateFile, matchesDb: MatchesDatabase | null): Record<string, string> {
  const runs: Record<string, string> = {};
  const wc = matchesDb?.world_cup;
  if (wc) {
    for (const rows of Object.values(wc.groups || {})) {
      for (const r of rows) runs[r.club] = 'GROUP';
    }
    for (const m of wc.knockout?.R16 || []) {
      runs[m.home] = 'R16';
      runs[m.away] = 'R16';
    }
    for (const m of wc.knockout?.QF || []) {
      runs[m.home] = 'QF';
      runs[m.away] = 'QF';
    }
    for (const m of wc.knockout?.SF || []) {
      runs[m.home] = 'SF';
      runs[m.away] = 'SF';
    }
    if (wc.third_place) runs[wc.third_place] = 'THIRD_PLACE';
    if (wc.runner_up) runs[wc.runner_up] = 'RUNNER-UP';
    if (wc.champion) runs[wc.champion] = 'WINNER';
    return runs;
  }

  const yr = state.meta?.year;
  const hist = (state.history || []).find((h) => h.year === yr);
  if (hist?.world_cup_runner_up) runs[hist.world_cup_runner_up] = 'RUNNER-UP';
  if (hist?.world_cup_champion) runs[hist.world_cup_champion] = 'WINNER';
  return runs;
}

function deriveRegionalRuns(state: StateFile, matchesDb: MatchesDatabase | null): Record<string, string> {
  const runs: Record<string, string> = {};
  const enl = matchesDb?.nations_league;
  if (enl && enl.phase === 'YEAR_2_FINALS') {
    if (enl.runner_up) runs[enl.runner_up] = 'RUNNER-UP';
    if (enl.champion) runs[enl.champion] = 'WINNER';
  }
  const ao = matchesDb?.allover_league;
  if (ao && ao.phase === 'YEAR_2_FINALS') {
    if (ao.runner_up) runs[ao.runner_up] = 'RUNNER-UP';
    if (ao.champion) runs[ao.champion] = 'WINNER';
  }
  if (!enl && !ao) {
    const yr = state.meta?.year;
    const hist = (state.history || []).find((h) => h.year === yr);
    if (hist?.nations_league_champion) runs[hist.nations_league_champion] = 'WINNER';
    if (hist?.allover_league_champion) runs[hist.allover_league_champion] = 'WINNER';
  }
  return runs;
}

export function computeBallonDorFromState(
  state: StateFile,
  matchesDb: MatchesDatabase | null,
  numCoaches = 500,
  seedOverride?: number,
  existingTop10?: BallonDorCandidate[],
  overrides?: BallonDorContextOverrides
): BallonDorResult | null {
  const db = state.players || {};
  const season = state.meta?.year || 2026;
  const isCupYear = season % 4 === 0;
  const isWorldCupYear = season % 4 === 2;
  const rng = new RNG(seedOverride ?? state.meta?.seed ?? season * 7919);

  const allActive: Array<{ club: string; league: string; player: Player }> = [];
  const seasonGames: Record<string, number> = {};
  for (const [lgCode, lgInfo] of Object.entries(db)) {
    const clubEntries = Object.entries(lgInfo.clubs || {});
    seasonGames[lgCode] = Math.max(1, (clubEntries.length - 1) * 2);
    for (const [cname, cinfo] of clubEntries) {
      for (const p of cinfo.players || []) {
        if ((p.season_stats?.apps || 0) > 0) {
          allActive.push({ club: cname, league: lgCode, player: p });
        }
      }
    }
  }
  if (!allActive.length) return null;

  const leaguePositions = overrides?.leaguePositions || deriveLeaguePositions(state, matchesDb);
  const championsRuns = overrides?.championsRuns || deriveChampionsRuns(matchesDb);
  const secondChampionsRuns = overrides?.secondChampionsRuns || deriveSecondChampionsRuns(matchesDb);
  const cupRuns = overrides?.cupRuns || (isCupYear ? deriveCupRuns(matchesDb) : {});
  const worldCupRuns = overrides?.worldCupRuns || (isWorldCupYear ? deriveWorldCupRuns(state, matchesDb) : {});
  const regionalRuns = overrides?.regionalRuns || deriveRegionalRuns(state, matchesDb);

  const computePrestige = (
    player: Player,
    club: Club,
    leagueTier: 1 | 2,
    cupRun: string | null,
    championsRun: string | null,
    secondChampRun: string | null,
    leaguePos: number | undefined,
    gamesForLeague: number
  ): { prestige: number; intlRun: string | null } | null => {
    const s = player.season_stats;
    const apps = s?.apps || 0;
    if (apps < 0.4 * gamesForLeague) return null;
    const avgR = playerAvgRating(player);
    const posW = POSITION_WEIGHT[player.position] ?? 1.0;

    // 1. Primary Individual Merit (club rating, G+A, key passes, MOTM, capped defensive merit)
    const ratingScore = Math.max(0, (avgR - 6.0) * 10.0) * posW;
    const contrib =
      ((s.goals * 0.18 + s.assists * 0.30 + (s.motm || 0) * 0.25) / Math.max(1, apps)) * 8.0 +
      Math.min(5.2, (s.goals || 0) * 0.11);

    const cs = s.clean_sheets || 0;
    const csRate = cs / Math.max(1, apps);
    let defBonus = 0.0;
    if (player.position === 'GK') {
      const savesPerApp = (s.saves || 0) / Math.max(1, apps);
      const ratingGate = avgR >= 7.1 ? Math.min(1.0, (avgR - 7.0) / 0.4) : 0.3;
      defBonus =
        Math.min(
          4.2,
          Math.max(0, csRate - 0.40) * 14.0 +
            Math.max(0, cs - 20) * 0.22 +
            Math.max(0, savesPerApp - 3.2) * 1.1
        ) * ratingGate;
    } else if (player.position === 'CB') {
      const ratingGate = avgR >= 7.15 ? 1.0 : 0.45;
      defBonus =
        Math.min(
          3.8,
          Math.max(0, csRate - 0.40) * 12.0 +
            Math.max(0, cs - 19) * 0.18 +
            (avgR >= 7.4 ? (avgR - 7.4) * 6.5 : 0)
        ) * ratingGate;
    } else if (['LB', 'RB', 'LWB', 'RWB'].includes(player.position)) {
      defBonus = Math.min(1.8, Math.max(0, csRate - 0.40) * 7.0 + Math.max(0, cs - 19) * 0.12);
    } else if (['CDM', 'CM'].includes(player.position)) {
      defBonus = Math.min(1.8, Math.max(0, csRate - 0.42) * 5.0 + (avgR >= 7.65 ? (avgR - 7.65) * 3.0 : 0));
    }

    let playmakerBonus = 0.0;
    if (['LB', 'RB', 'LWB', 'RWB'].includes(player.position)) {
      playmakerBonus = Math.min(4.0, Math.max(0, (s.assists || 0) - 8) * 0.45);
    } else if (['CAM', 'CM', 'LM', 'RM', 'LW', 'RW'].includes(player.position)) {
      const kpPerApp = (s.key_passes || 0) / Math.max(1, apps);
      const cap = player.position === 'CM' ? 2.0 : 2.5;
      playmakerBonus = Math.min(cap, (s.assists || 0) * 0.11 + kpPerApp * 0.65);
    }
    const motmBonus = Math.min(4.2, (s.motm || 0) * 0.32);

    // International individual merit (earned through actual international match performances)
    const si = player.seasonInternationalStats;
    let intlIndividualMerit = 0.0;
    if (si && si.apps >= 2) {
      const intlAvgR = (si.rating_count || 0) > 0 ? si.rating_sum / si.rating_count : 6.0;
      const wcGoals = si.world_cup?.goals || 0;
      const wcAssists = si.world_cup?.assists || 0;
      const wcMotm = si.world_cup?.motm || 0;
      const otherGoals = Math.max(0, si.goals - wcGoals);
      const otherAssists = Math.max(0, si.assists - wcAssists);
      const otherMotm = Math.max(0, si.motm - wcMotm);
      intlIndividualMerit =
        Math.max(0, intlAvgR - 6.45) * 2.5 * posW +
        Math.min(3.5, wcGoals * 0.45 + wcAssists * 0.35 + wcMotm * 0.5 + otherGoals * 0.22 + otherAssists * 0.18 + otherMotm * 0.25);
    }

    const clubIndividualMerit =
      ratingScore + contrib + defBonus + playmakerBonus + motmBonus;
    const scaledClubMerit = leagueTier === 2 ? clubIndividualMerit * 0.42 : clubIndividualMerit;
    const individualMerit = scaledClubMerit + intlIndividualMerit;

    // 2. Percentage Multipliers on Individual Merit (NO flat point dumps for WC / CWC / Regional League)
    const wcRun = isWorldCupYear ? worldCupRuns[player.nationality] ?? null : null;
    const regRun = regionalRuns[player.nationality] ?? null;
    const wcApps = si?.world_cup?.apps || 0;
    const regApps = (si?.nations_league?.apps || 0) + (si?.allover_league?.apps || 0);
    const cupApps = s.cup?.apps || 0;

    let majorMult = 1.0;
    if (wcRun === 'WINNER' && wcApps >= 2) {
      majorMult = BALLON_DOR_MULTIPLIERS.WORLD_CUP_WINNER; // 1.32x
    } else if (wcRun === 'RUNNER-UP' && wcApps >= 2) {
      majorMult = BALLON_DOR_MULTIPLIERS.WORLD_CUP_FINALIST; // 1.18x
    } else if (isCupYear && cupRun === 'CHAMPION' && cupApps >= 2) {
      majorMult = BALLON_DOR_MULTIPLIERS.CWC_WINNER; // 1.26x
    }

    const regMult = regRun === 'WINNER' && regApps >= 2 ? BALLON_DOR_MULTIPLIERS.REGIONAL_LEAGUE_WINNER : 1.0; // 1.10x
    const meritMultiplier =
      majorMult === 1.0
        ? regMult
        : Math.min(1.38, majorMult + (regMult - 1.0) * 0.5);

    // 3. Modest domestic league & Champions Cup context bonuses (scaled by position weight)
    let leagueBonus = 0.0;
    if (leaguePos !== undefined) {
      if (leagueTier === 1 && LEAGUE_POSITION_PRESTIGE[leaguePos] !== undefined) {
        leagueBonus = LEAGUE_POSITION_PRESTIGE[leaguePos] * Math.min(1.0, (s.league?.apps || 0) / 20.0);
      } else if (leagueTier === 2 && leaguePos === 1) {
        leagueBonus = 0.35 * Math.min(1.0, (s.league?.apps || 0) / 20.0);
      }
    }
    let championsBonus = 0.0;
    if (championsRun) {
      const chApps = s.champions?.apps || 0;
      if (chApps >= 2) {
        championsBonus = (CHAMPIONS_CUP_PRESTIGE[championsRun] ?? 0) * Math.min(1.0, chApps / 6.0);
      }
    }
    let secondChampionsBonus = 0.0;
    if (secondChampRun) {
      const schApps = s.second_champions?.apps || 0;
      if (schApps >= 2) {
        secondChampionsBonus =
          (SECOND_CHAMPIONS_CUP_PRESTIGE[secondChampRun] ?? 0) * Math.min(1.0, schApps / 6.0);
      }
    }

    const trophyMult = 0.55 + 0.45 * posW;
    const weightedContextTrophies = (leagueBonus + championsBonus + secondChampionsBonus) * trophyMult;
    const clubBonus = ((club.reputation ?? 3.5) - 3.5) * 1.6 * trophyMult;

    let intlRunLabel: string | null = null;
    if (wcRun && wcApps > 0) intlRunLabel = `WC ${wcRun}`;
    else if (regRun && regApps > 0) intlRunLabel = `REG ${regRun}`;

    return {
      prestige: individualMerit * meritMultiplier + weightedContextTrophies + clubBonus,
      intlRun: intlRunLabel,
    };
  };

  const entries: Array<{
    key: string;
    club: string;
    league: string;
    player: Player;
    prestige: number;
    intlRun: string | null;
  }> = [];
  for (const e of allActive) {
    const p = e.player;
    const cupRun = isCupYear ? cupRuns[e.club] ?? null : null;
    const champRun = championsRuns[e.club] ?? null;
    const secondChampRun = secondChampionsRuns[e.club] ?? null;
    const lgPos = leaguePositions[e.league]?.[e.club];
    const games = seasonGames[e.league] ?? 30;
    const lgInfo = db[e.league];
    const clubObj = lgInfo?.clubs?.[e.club];
    if (!clubObj) continue;
    const lgTier = getLeagueTier(e.league, lgInfo);
    const res = computePrestige(p, clubObj, lgTier, cupRun, champRun, secondChampRun, lgPos, games);
    if (!res) continue;
    entries.push({ key: playerKey(p), ...e, prestige: res.prestige, intlRun: res.intlRun });
  }
  if (!entries.length) {
    if (existingTop10 && existingTop10.length > 0) {
      return {
        top_10: existingTop10.slice(0, 10),
        top_100: existingTop10,
        winner: existingTop10[0]?.name ?? null,
        num_coaches: numCoaches,
      };
    }
    return null;
  }

  const n = entries.length;
  const entryByKey: Record<string, (typeof entries)[number]> = {};
  const totalPoints: Record<string, number> = {};
  for (const e of entries) {
    entryByKey[e.key] = e;
    totalPoints[e.key] = 0;
  }

  const sortedPrestige = [...entries].sort((a, b) => b.prestige - a.prestige);
  const topPrestigeGap =
    sortedPrestige.length >= 2
      ? Math.max(0.4, sortedPrestige[0].prestige - sortedPrestige[1].prestige)
      : 1.0;

  // Realistic coach perception noise (tight enough to preserve true merit, with natural variation)
  const NOISE_SIGMA = 2.2;
  const maxPossiblePoints = numCoaches * 6;

  for (let c = 0; c < numCoaches; c++) {
    // 7-12% of coaches have a slight contrarian / secondary favorite preference
    const contrarian = rng.random() < 0.09;
    const boostIdx = contrarian ? (rng.random() < 0.65 ? 1 : 2) : -1;

    const perceptions = entries.map((e, idx) => {
      let noise = rng.gauss(0, NOISE_SIGMA);
      if (idx === boostIdx) noise += rng.uniform(2.2, 4.0);
      return [e.key, e.prestige + noise] as const;
    });
    perceptions.sort((a, b) => b[1] - a[1]);

    // Authentic tiered ballot schedule:
    // Top contenders receive strong points, top 10 receive solid votes,
    // and points drop off steeply through the top 50/100, leaving a ~30-40% gap between 10th and 100th.
    perceptions.forEach(([key], rank) => {
      let pts = 0;
      if (rank === 0) pts = 6;
      else if (rank === 1) pts = 5;
      else if (rank <= 3) pts = 4;
      else if (rank <= 7) pts = 3;
      else if (rank <= 15) pts = 2;
      else if (rank <= 35) pts = 1;
      else if (rank <= 65) {
        if (rng.random() < 0.40) pts = 1;
      } else if (rank <= 110) {
        if (rng.random() < 0.12) pts = 1;
      } else return;
      totalPoints[key] += pts;
    });
  }

  // Ensure winner vote share lands in the realistic 85.0% - 95.0% range (never 99%-100%, and never depressed to 60%)
  const rawRanked = Object.entries(totalPoints).sort((a, b) => b[1] - a[1]);
  if (rawRanked.length > 0) {
    const rawWinnerPoints = rawRanked[0][1];
    const rawWinnerPct = (rawWinnerPoints / maxPossiblePoints) * 100;

    let targetPct = rawWinnerPct;
    if (rawWinnerPct > 94.8) {
      targetPct = rng.uniform(89.0, 94.2);
    } else if (rawWinnerPct < 85.0) {
      targetPct = rng.uniform(86.5, 91.5);
    }

    if (Math.abs(targetPct - rawWinnerPct) > 0.4 && rawWinnerPoints > 0) {
      const scaleFactor = (targetPct / 100 * maxPossiblePoints) / rawWinnerPoints;
      // Compress the top 10 smoothly to target band while preserving natural lower tail differentiation
      for (let i = 0; i < Math.min(10, rawRanked.length); i++) {
        const k = rawRanked[i][0];
        totalPoints[k] = Math.max(1, Math.round(totalPoints[k] * scaleFactor));
      }
    }
  }

  const ranked = Object.entries(totalPoints).sort((a, b) => b[1] - a[1]);
  const mapCandidate = ([key, pts]: [string, number], idx: number): BallonDorCandidate => {
    const entry = entryByKey[key];
    const p = entry.player;
    const s = p.season_stats;
    const si = p.seasonInternationalStats;
    return {
      id: p.id,
      rank: idx + 1,
      name: p.name,
      club: entry.club,
      league: entry.league,
      position: p.position,
      age: p.age,
      overall: p.overall,
      apps: s.apps,
      goals: s.goals,
      assists: s.assists,
      motm: s.motm,
      avg_rating: playerAvgRating(p),
      prestige: Math.round(entry.prestige * 100) / 100,
      votes: pts,
      vote_pct: Math.round((pts / (numCoaches * 6)) * 1000) / 10,
      cup_run: isCupYear ? cupRuns[entry.club] ?? null : null,
      champions_run: championsRuns[entry.club] ?? null,
      league_pos: leaguePositions[entry.league]?.[entry.club],
      intl_run: entry.intlRun,
      intl_caps: si?.apps || 0,
      intl_goals: si?.goals || 0,
      intl_assists: si?.assists || 0,
    };
  };

  let top100 = ranked.slice(0, 100).map(mapCandidate);

  if (existingTop10 && existingTop10.length > 0) {
    let officialTop = existingTop10.map((c, idx) => ({ ...c, rank: idx + 1 }));
    // Normalize existingTop10 if loaded from older saves with 99-100% or <85% winner votes
    if (officialTop[0]?.vote_pct > 95.0) {
      const topScale = 91.5 / officialTop[0].vote_pct;
      officialTop = officialTop.map((c) => ({
        ...c,
        votes: Math.round(c.votes * topScale),
        vote_pct: Math.round(c.vote_pct * topScale * 10) / 10,
      }));
    } else if (officialTop[0]?.vote_pct < 85.0 && officialTop[0]?.vote_pct > 0) {
      const topScale = 89.0 / officialTop[0].vote_pct;
      officialTop = officialTop.map((c) => ({
        ...c,
        votes: Math.round(c.votes * topScale),
        vote_pct: Math.round(c.vote_pct * topScale * 10) / 10,
      }));
    }
    const seenIds = new Set(officialTop.map((c) => c.id).filter(Boolean) as string[]);
    const seenNames = new Set(officialTop.map((c) => c.name));
    const tailPool = ranked
      .map((pair, idx) => mapCandidate(pair, idx))
      .filter((c) => !(c.id && seenIds.has(c.id)) && !seenNames.has(c.name));
    const maxTailVotes = officialTop[officialTop.length - 1]?.votes ?? Number.MAX_SAFE_INTEGER;
    const needed = Math.max(0, 100 - officialTop.length);
    const tail = tailPool.slice(0, needed).map((c, i) => {
      const cappedVotes = Math.min(c.votes, maxTailVotes);
      return {
        ...c,
        rank: officialTop.length + i + 1,
        votes: cappedVotes,
        vote_pct: Math.round((cappedVotes / (numCoaches * 6)) * 1000) / 10,
      };
    });
    top100 = [...officialTop, ...tail];
  }

  const top10 = top100.slice(0, 10);
  return {
    top_10: top10,
    top_100: top100,
    winner: top10.length ? top10[0].name : null,
    num_coaches: numCoaches,
  };
}
