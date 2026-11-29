import {
  CHAMPIONS_CUP_PRESTIGE,
  CUP_PRESTIGE,
  LEAGUE_POSITION_PRESTIGE,
  POSITION_WEIGHT,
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
  cupRuns?: Record<string, string>;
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

function deriveCupRuns(matchesDb: MatchesDatabase | null): Record<string, string> {
  const runs: Record<string, string> = {};
  const cup = matchesDb?.cup;
  if (!cup) return runs;

  for (const rows of Object.values(cup.groups || {})) {
    for (const r of rows) {
      if (!runs[r.club]) runs[r.club] = 'GROUP';
    }
  }
  for (const roundName of ['R32', 'R16', 'QF', 'SF', 'FINAL']) {
    for (const m of cup.knockout?.[roundName] || []) {
      const tag = roundName === 'FINAL' ? 'RUNNER-UP' : roundName;
      if (m.home && m.home !== cup.champion) runs[m.home] = tag;
      if (m.away && m.away !== cup.champion) runs[m.away] = tag;
    }
  }
  if (cup.champion) runs[cup.champion] = 'CHAMPION';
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
  const cupRuns = overrides?.cupRuns || (isCupYear ? deriveCupRuns(matchesDb) : {});

  const computePrestige = (
    player: Player,
    club: Club,
    cupRun: string | null,
    championsRun: string | null,
    leaguePos: number | undefined,
    gamesForLeague: number
  ): number | null => {
    const s = player.season_stats;
    const apps = s?.apps || 0;
    if (apps < 0.4 * gamesForLeague) return null;
    const avgR = playerAvgRating(player);
    const posW = POSITION_WEIGHT[player.position] ?? 1.0;
    const ratingScore = (avgR - 6.0) * 10.0 * posW;
    const contrib =
      ((s.goals * 0.18 + s.assists * 0.30 + (s.motm || 0) * 0.25) / Math.max(1, apps)) * 8.0 +
      Math.min(5.0, (s.goals || 0) * 0.11);

    let leagueBonus = 0.0;
    if (leaguePos !== undefined && LEAGUE_POSITION_PRESTIGE[leaguePos] !== undefined) {
      leagueBonus = LEAGUE_POSITION_PRESTIGE[leaguePos] * Math.min(1.0, (s.league?.apps || 0) / 20.0);
    }
    let championsBonus = 0.0;
    if (championsRun) {
      const chApps = s.champions?.apps || 0;
      if (chApps >= 1) {
        championsBonus = (CHAMPIONS_CUP_PRESTIGE[championsRun] ?? 0) * Math.min(1.0, chApps / 5.0);
      }
    }
    let cupBonus = 0.0;
    if (isCupYear && cupRun) {
      const cupApps = s.cup?.apps || 0;
      if (cupApps >= 2) {
        cupBonus = (CUP_PRESTIGE[cupRun] ?? 0) * Math.min(1.0, cupApps / 6.0);
      }
    }
    const trophyMult = 0.55 + 0.45 * posW;
    const weightedTrophies = (leagueBonus + championsBonus + cupBonus) * trophyMult;
    const clubBonus = ((club.reputation ?? 3.5) - 3.5) * 2.0 * trophyMult;

    const cs = s.clean_sheets || 0;
    const csRate = cs / Math.max(1, apps);
    let defBonus = 0.0;
    if (player.position === 'GK') {
      const savesPerApp = (s.saves || 0) / Math.max(1, apps);
      const historicBoost = csRate >= 0.45 && (championsRun === 'WINNER' || cupRun === 'CHAMPION') ? 2.0 : 0.0;
      defBonus = Math.min(
        6.0,
        Math.max(0, csRate - 0.38) * 18.0 +
          Math.max(0, cs - 19) * 0.30 +
          Math.max(0, savesPerApp - 3.1) * 1.3 +
          historicBoost
      );
    } else if (player.position === 'CB') {
      defBonus = Math.min(
        5.0,
        Math.max(0, csRate - 0.38) * 15.0 +
          Math.max(0, cs - 18) * 0.25 +
          (avgR >= 7.4 ? (avgR - 7.4) * 8.0 : 0)
      );
    } else if (['LB', 'RB', 'LWB', 'RWB'].includes(player.position)) {
      defBonus = Math.min(2.0, Math.max(0, csRate - 0.38) * 8.0 + Math.max(0, cs - 18) * 0.15);
    } else if (['CDM', 'CM'].includes(player.position)) {
      defBonus = Math.min(2.0, Math.max(0, csRate - 0.40) * 6.0 + (avgR >= 7.65 ? (avgR - 7.65) * 3.5 : 0));
    }

    let playmakerBonus = 0.0;
    if (['LB', 'RB', 'LWB', 'RWB'].includes(player.position)) {
      playmakerBonus = Math.min(4.5, Math.max(0, (s.assists || 0) - 8) * 0.50);
    } else if (['CAM', 'CM', 'LM', 'RM', 'LW', 'RW'].includes(player.position)) {
      const kpPerApp = (s.key_passes || 0) / Math.max(1, apps);
      const cap = player.position === 'CM' ? 2.0 : 2.5;
      playmakerBonus = Math.min(cap, (s.assists || 0) * 0.11 + kpPerApp * 0.65);
    }
    const motmBonus = Math.min(4.0, (s.motm || 0) * 0.3);
    return (
      ratingScore +
      contrib +
      weightedTrophies +
      clubBonus +
      defBonus +
      playmakerBonus +
      motmBonus
    );
  };

  const entries: Array<{ key: string; club: string; league: string; player: Player; prestige: number }> = [];
  for (const e of allActive) {
    const p = e.player;
    const cupRun = isCupYear ? cupRuns[e.club] ?? null : null;
    const champRun = championsRuns[e.club] ?? null;
    const lgPos = leaguePositions[e.league]?.[e.club];
    const games = seasonGames[e.league] ?? 30;
    const clubObj = db[e.league]?.clubs?.[e.club];
    if (!clubObj) continue;
    const prestige = computePrestige(p, clubObj, cupRun, champRun, lgPos, games);
    if (prestige === null) continue;
    entries.push({ key: playerKey(p), ...e, prestige });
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

  const bands: Array<[number, number]> = [
    [0.002, 6],
    [0.006, 5],
    [0.015, 4],
    [0.04, 3],
    [0.12, 2],
  ];
  const NOISE_SIGMA = 2.8;
  for (let c = 0; c < numCoaches; c++) {
    const perceptions = entries.map((e) => [e.key, e.prestige + rng.gauss(0, NOISE_SIGMA)] as const);
    perceptions.sort((a, b) => b[1] - a[1]);
    perceptions.forEach(([key], rank) => {
      const pct = rank / n;
      let pts = 1;
      for (const [thresh, bandPts] of bands) {
        if (pct < thresh) {
          pts = bandPts;
          break;
        }
      }
      totalPoints[key] += pts;
    });
  }

  const ranked = Object.entries(totalPoints).sort((a, b) => b[1] - a[1]);
  const mapCandidate = ([key, pts]: [string, number], idx: number): BallonDorCandidate => {
    const entry = entryByKey[key];
    const p = entry.player;
    const s = p.season_stats;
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
    };
  };

  let top100 = ranked.slice(0, 100).map(mapCandidate);

  // Preserve an already-crowned historical top 10 when backfilling older saves to Top 100
  if (existingTop10 && existingTop10.length > 0) {
    const officialTop = existingTop10.map((c, idx) => ({ ...c, rank: idx + 1 }));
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
