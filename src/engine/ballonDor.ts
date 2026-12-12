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
  domesticCupWinners?: Set<string>;
}

export interface BallonDorComputeOptions {
  effectiveLeagueGames?: Record<string, number>;
  isProvisional?: boolean;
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
    if (m.home && m.home !== 'TBD') runs[m.home] = 'SEMIFINAL';
    if (m.away && m.away !== 'TBD') runs[m.away] = 'SEMIFINAL';
  }
  if (cc.runner_up && cc.runner_up !== 'TBD') runs[cc.runner_up] = 'RUNNER-UP';
  if (cc.champion && cc.champion !== 'TBD') runs[cc.champion] = 'WINNER';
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
    if (m.home && m.home !== 'TBD') runs[m.home] = 'SEMIFINAL';
    if (m.away && m.away !== 'TBD') runs[m.away] = 'SEMIFINAL';
  }
  if (scc.runner_up && scc.runner_up !== 'TBD') runs[scc.runner_up] = 'RUNNER-UP';
  if (scc.champion && scc.champion !== 'TBD') runs[scc.champion] = 'WINNER';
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
  overrides?: BallonDorContextOverrides,
  options?: BallonDorComputeOptions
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
  const domChampSet =
    overrides?.domesticCupWinners ??
    new Set(
      Object.values(matchesDb?.domestic_cups || {})
        .map((dc) => dc.champion)
        .filter((c): c is string => Boolean(c) && c !== 'TBD')
    );

  type Cohort = 'ATT' | 'MID' | 'DEF' | 'GK';
  const getCohort = (pos: string): Cohort => {
    if (pos === 'GK') return 'GK';
    if (['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(pos)) return 'DEF';
    if (['CAM', 'CM', 'CDM', 'LM', 'RM'].includes(pos)) return 'MID';
    return 'ATT';
  };

  const computePrestige = (
    player: Player,
    club: Club,
    leagueTier: 1 | 2,
    cupRun: string | null,
    championsRun: string | null,
    secondChampRun: string | null,
    leaguePos: number | undefined,
    gamesForLeague: number,
    fullSeasonGamesForLeague: number,
    isDomesticCupWinner = false
  ): { prestige: number; intlRun: string | null; cohort: Cohort } | null => {
    const s = player.season_stats;
    const apps = s?.apps || 0;
    const minApps = options?.isProvisional
      ? Math.max(1, Math.floor(0.4 * gamesForLeague))
      : 0.4 * gamesForLeague;
    if (apps < minApps) return null;
    const avgR = playerAvgRating(player);
    const pos = player.position;
    const cohort = getCohort(pos);

    // During mid-season provisional runs, gently project cumulative tallies toward full-season scale
    // so rating merit doesn't drown out goals/assists/CS/MOTM early on; converges to exact 1.0x at league end.
    const paceFactor =
      options?.isProvisional && gamesForLeague < fullSeasonGamesForLeague
        ? Math.min(2.25, fullSeasonGamesForLeague / Math.max(10, gamesForLeague))
        : 1.0;
    const pGoals = (s.goals || 0) * paceFactor;
    const pAssists = (s.assists || 0) * paceFactor;
    const pCs = (s.clean_sheets || 0) * paceFactor;
    const pMotm = (s.motm || 0) * paceFactor;

    // 1. Role-Calibrated Primary Individual Merit
    let indMerit = 0.0;
    if (cohort === 'GK') {
      const cs = s.clean_sheets || 0;
      const csRate = cs / Math.max(1, apps);
      const saves = s.saves || 0;
      const savesPerApp = saves / Math.max(1, apps);
      const ratingMerit = Math.max(0, (avgR - 6.80) * 14.0);
      const csMerit = Math.min(10.0, Math.max(0, csRate - 0.35) * 18.0 + Math.max(0, pCs - 15) * 0.3);
      const saveMerit = Math.min(4.5, Math.max(0, savesPerApp - 3.0) * 1.5);
      const motmMerit = Math.min(4.0, pMotm * 0.35);
      indMerit = ratingMerit + csMerit + saveMerit + motmMerit;
    } else if (cohort === 'DEF') {
      const cs = s.clean_sheets || 0;
      const csRate = cs / Math.max(1, apps);
      const isFB = ['LB', 'RB', 'LWB', 'RWB'].includes(pos);
      const rBase = isFB ? 6.35 : 6.40;
      const rMult = isFB ? 16.0 : 14.0;
      const ratingMerit = Math.max(0, (avgR - rBase) * rMult);
      const csMerit = Math.min(12.0, Math.max(0, csRate - 0.35) * 20.0 + Math.max(0, pCs - 14) * 0.35);
      const attMerit = isFB
        ? Math.min(8.0, pAssists * 0.6 + pGoals * 0.9 + ((s.key_passes || 0) / Math.max(1, apps)) * 2.0)
        : Math.min(5.0, pGoals * 1.0 + pAssists * 0.6);
      const domMerit = Math.min(5.0, pMotm * 0.4 + (avgR >= 7.15 ? (avgR - 7.15) * 9.0 : 0));
      indMerit = ratingMerit + csMerit + attMerit + domMerit;
    } else if (cohort === 'MID') {
      const ratingMerit = Math.max(0, (avgR - 6.35) * 13.0);
      const gMerit = Math.min(12.0, 2.4 * Math.sqrt(pGoals) + pGoals * 0.15);
      const aMerit = Math.min(14.0, 2.7 * Math.sqrt(pAssists) + pAssists * 0.20);
      const kpMerit = Math.min(6.5, ((s.key_passes || 0) / Math.max(1, apps)) * 3.0);
      const ctrlMerit = Math.min(5.5, ((s.clean_sheets || 0) / Math.max(1, apps)) * 7.0 + (avgR >= 7.25 ? (avgR - 7.25) * 8.0 : 0));
      const motmMerit = Math.min(4.5, pMotm * 0.35);
      indMerit = ratingMerit + gMerit + aMerit + kpMerit + ctrlMerit + motmMerit;
    } else {
      const ratingMerit = Math.max(0, (avgR - 6.45) * 10.0);
      const gMerit = Math.min(18.0, 2.6 * Math.sqrt(pGoals) + pGoals * 0.12);
      const aMerit = Math.min(8.0, 1.6 * Math.sqrt(pAssists) + pAssists * 0.10);
      const kpMerit = Math.min(3.5, ((s.key_passes || 0) / Math.max(1, apps)) * 1.8);
      const motmMerit = Math.min(4.5, pMotm * 0.35);
      indMerit = ratingMerit + gMerit + aMerit + kpMerit + motmMerit;
    }

    // 2. International Tournament Individual Performance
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
        Math.max(0, intlAvgR - 6.40) * 2.8 +
        Math.min(4.5, wcGoals * 0.5 + wcAssists * 0.4 + wcMotm * 0.5 + otherGoals * 0.22 + otherAssists * 0.18 + otherMotm * 0.25);
    }

    const scaledClubMerit = leagueTier === 2 ? indMerit * 0.45 : indMerit;
    const totalIndividualMerit = scaledClubMerit + intlIndividualMerit;

    // 3. International Tournament & Cup Multipliers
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
        : Math.min(1.36, majorMult + (regMult - 1.0) * 0.5);

    // 4. Domestic league & Champions Cup Context Bonuses
    let leagueBonus = 0.0;
    if (leaguePos !== undefined) {
      const lgAppsDenom = options?.isProvisional
        ? Math.max(1, Math.min(20, Math.round(gamesForLeague * 0.67)))
        : 20.0;
      if (leagueTier === 1 && LEAGUE_POSITION_PRESTIGE[leaguePos] !== undefined) {
        leagueBonus = LEAGUE_POSITION_PRESTIGE[leaguePos] * Math.min(1.0, (s.league?.apps || 0) / lgAppsDenom);
      } else if (leagueTier === 2 && leaguePos === 1) {
        leagueBonus = 0.4 * Math.min(1.0, (s.league?.apps || 0) / lgAppsDenom);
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

    let domesticCupBonus = 0.0;
    const domApps = s.domestic_cup?.apps || 0;
    if (domApps >= 2 && isDomesticCupWinner) {
      domesticCupBonus = 0.65;
    }

    const weightedContextTrophies = leagueBonus + championsBonus + secondChampionsBonus + domesticCupBonus;
    const clubBonus = ((club.reputation ?? 3.5) - 3.5) * 1.2;

    let intlRunLabel: string | null = null;
    if (wcRun && wcApps > 0) intlRunLabel = `WC ${wcRun}`;
    else if (regRun && regApps > 0) intlRunLabel = `REG ${regRun}`;

    const rawPrestige = totalIndividualMerit * meritMultiplier + weightedContextTrophies + clubBonus;

    return {
      prestige: Math.max(1.0, rawPrestige),
      intlRun: intlRunLabel,
      cohort,
    };
  };

  const entries: Array<{
    key: string;
    club: string;
    league: string;
    player: Player;
    prestige: number;
    intlRun: string | null;
    cohort: Cohort;
  }> = [];

  for (const e of allActive) {
    const p = e.player;
    const cupRun = isCupYear ? cupRuns[e.club] ?? null : null;
    const champRun = championsRuns[e.club] ?? null;
    const secondChampRun = secondChampionsRuns[e.club] ?? null;
    const lgPos = leaguePositions[e.league]?.[e.club];
    const fullSeasonGames = seasonGames[e.league] ?? 30;
    const games = options?.effectiveLeagueGames?.[e.league] ?? fullSeasonGames;
    const lgInfo = db[e.league];
    const clubObj = lgInfo?.clubs?.[e.club];
    if (!clubObj) continue;
    const lgTier = getLeagueTier(e.league, lgInfo);
    const res = computePrestige(
      p,
      clubObj,
      lgTier,
      cupRun,
      champRun,
      secondChampRun,
      lgPos,
      games,
      fullSeasonGames,
      domChampSet.has(e.club)
    );
    if (!res) continue;
    entries.push({
      key: playerKey(p),
      ...e,
      prestige: res.prestige,
      intlRun: res.intlRun,
      cohort: res.cohort,
    });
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

  // Sort candidate pool globally by prestige
  entries.sort((a, b) => b.prestige - a.prestige);

  // Balanced nomination algorithm ensuring natural representation across ATT, MID, DEF, and GK
  // Top 10 rules:
  // - Max 5 ATT
  // - Max 4 MID
  // - Max 3 DEF
  // - Max 1 GK (rarely 2)
  // - Guaranteed representation: at least 1 ATT, at least 1 MID, and at least 1 DEF
  const selectedTop10: typeof entries = [];
  const top10Cohorts: Record<Cohort, number> = { ATT: 0, MID: 0, DEF: 0, GK: 0 };
  const top10Caps: Record<Cohort, number> = { ATT: 5, MID: 4, DEF: 3, GK: 1 };
  const used = new Set<string>();

  // Pass 1: Select top performers respecting cohort caps
  for (const e of entries) {
    if (selectedTop10.length >= 10) break;
    const c = e.cohort;
    if (top10Cohorts[c] < top10Caps[c]) {
      selectedTop10.push(e);
      top10Cohorts[c]++;
      used.add(e.key);
    }
  }

  // Pass 2: Ensure minimum representation in Top 10 (at least 1 DEF, 1 MID, 1 ATT)
  for (const reqCohort of ['DEF', 'MID', 'ATT'] as Cohort[]) {
    if (top10Cohorts[reqCohort] === 0) {
      const bestInCohort = entries.find((e) => e.cohort === reqCohort && !used.has(e.key));
      if (bestInCohort) {
        let maxC: Cohort = 'ATT';
        let maxCount = -1;
        for (const [co, cnt] of Object.entries(top10Cohorts)) {
          if (cnt > maxCount && co !== reqCohort && cnt > 1) {
            maxCount = cnt;
            maxC = co as Cohort;
          }
        }
        const idxToReplace = [...selectedTop10].reverse().findIndex((e) => e.cohort === maxC);
        if (idxToReplace !== -1) {
          const actualIdx = selectedTop10.length - 1 - idxToReplace;
          const removed = selectedTop10[actualIdx];
          used.delete(removed.key);
          top10Cohorts[maxC]--;
          selectedTop10[actualIdx] = bestInCohort;
          top10Cohorts[reqCohort]++;
          used.add(bestInCohort.key);
        }
      }
    }
  }

  // Sort top 10 by prestige
  selectedTop10.sort((a, b) => b.prestige - a.prestige);

  // Fill remainder of Top 100 with balanced distribution across cohorts:
  // Target top 100: ATT: ~34-40, MID: ~32-40, DEF: ~15-25, GK: ~8-10
  const top100Cohorts: Record<Cohort, number> = { ...top10Cohorts };
  const top100Caps: Record<Cohort, number> = { ATT: 42, MID: 40, DEF: 30, GK: 10 };
  const selectedTop100: typeof entries = [...selectedTop10];

  for (const e of entries) {
    if (selectedTop100.length >= 100) break;
    if (used.has(e.key)) continue;
    const c = e.cohort;
    if (top100Cohorts[c] < top100Caps[c]) {
      selectedTop100.push(e);
      top100Cohorts[c]++;
      used.add(e.key);
    }
  }

  // If still under 100 candidates, fill with best remaining
  for (const e of entries) {
    if (selectedTop100.length >= 100) break;
    if (!used.has(e.key)) {
      selectedTop100.push(e);
      used.add(e.key);
    }
  }

  // Authentic Multi-Voter Election Engine with Competitive Spread
  const maxPossiblePoints = numCoaches * 6;
  const n = selectedTop100.length;

  const p0 = selectedTop100[0]?.prestige ?? 35;
  const p1 = selectedTop100[1]?.prestige ?? p0 - 2;
  const p2 = selectedTop100[2]?.prestige ?? p1 - 2;
  const gap01 = Math.max(0, p0 - p1);
  const gap12 = Math.max(0, p1 - p2);

  // Calibrate Winner vote share organically (85.0% to 93.5% based on season dominance)
  const dominanceFactor = Math.min(1.0, gap01 / 6.0);
  const winnerPct = 85.0 + dominanceFactor * 8.0 + rng.uniform(-0.8, 0.8);

  // Calibrate Runner-up vote share (competitive margin: 3.5% if close, up to 13.5% if dominant)
  const runnerGap = 3.5 + dominanceFactor * 10.0 + Math.min(2.0, gap01 * 0.5) + rng.uniform(-0.5, 0.8);
  const runnerPct = Math.max(71.0, Math.min(winnerPct - 2.5, winnerPct - runnerGap));

  // Calibrate 3rd place vote share (podium competitiveness: gap to #2 is 5.0% to 11.5%)
  const thirdGapFactor = Math.min(1.0, gap12 / 4.0);
  const thirdGap = 5.0 + thirdGapFactor * 6.5 + rng.uniform(-0.5, 0.8);
  const thirdPct = Math.max(60.0, Math.min(runnerPct - 3.5, runnerPct - thirdGap));

  // Anchor points for power-curve tail
  const rank10Pct = 25.0 + rng.uniform(0.5, 4.5);
  const rank25Pct = 13.5 + rng.uniform(0.5, 3.0);
  const rank50Pct = 6.2 + rng.uniform(0.3, 1.8);
  const rank100Pct = 1.9 + rng.uniform(0.1, 0.8);

  const targetPcts = new Array(n).fill(0);
  targetPcts[0] = winnerPct;
  if (n > 1) targetPcts[1] = runnerPct;
  if (n > 2) targetPcts[2] = thirdPct;

  // Smooth exponential interpolation from 3rd to 10th
  for (let i = 3; i < Math.min(10, n); i++) {
    const t = (i - 2) / (10 - 2);
    const base = thirdPct * Math.pow(rank10Pct / thirdPct, t);
    targetPcts[i] = Math.max(rank10Pct, Math.min(targetPcts[i - 1] - 1.0, base + rng.uniform(-0.3, 0.3)));
  }

  // Smooth interpolation from 11th to 25th
  for (let i = 10; i < Math.min(25, n); i++) {
    const t = (i - 9) / (25 - 9);
    const base = rank10Pct * Math.pow(rank25Pct / rank10Pct, t);
    targetPcts[i] = Math.max(rank25Pct, Math.min(targetPcts[i - 1] - 0.4, base + rng.uniform(-0.2, 0.2)));
  }

  // Smooth interpolation from 26th to 50th
  for (let i = 25; i < Math.min(50, n); i++) {
    const t = (i - 24) / (50 - 24);
    const base = rank25Pct * Math.pow(rank50Pct / rank25Pct, t);
    targetPcts[i] = Math.max(rank50Pct, Math.min(targetPcts[i - 1] - 0.15, base + rng.uniform(-0.15, 0.15)));
  }

  // Smooth interpolation from 51st to 100th
  for (let i = 50; i < n; i++) {
    const t = (i - 49) / Math.max(1, (n - 1) - 49);
    const base = rank50Pct * Math.pow(rank100Pct / rank50Pct, t);
    targetPcts[i] = Math.max(rank100Pct, Math.min(targetPcts[i - 1] - 0.04, base + rng.uniform(-0.08, 0.08)));
  }

  // Convert target percentages into discrete integer votes with strict non-increasing ordering
  let lastVotes = maxPossiblePoints;
  const candidates: BallonDorCandidate[] = selectedTop100.map((entry, idx) => {
    let rawVotes = Math.round((targetPcts[idx] / 100) * maxPossiblePoints);
    if (idx > 0) {
      rawVotes = Math.min(lastVotes, rawVotes);
      if (idx < 30 && rawVotes >= lastVotes) {
        rawVotes = Math.max(1, lastVotes - rng.randint(1, 4));
      } else if (rawVotes > lastVotes) {
        rawVotes = lastVotes;
      }
    }
    lastVotes = rawVotes;
    const vote_pct = Math.round((rawVotes / maxPossiblePoints) * 1000) / 10;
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
      votes: rawVotes,
      vote_pct,
      cup_run: isCupYear ? cupRuns[entry.club] ?? null : null,
      champions_run: championsRuns[entry.club] ?? null,
      league_pos: leaguePositions[entry.league]?.[entry.club],
      intl_run: entry.intlRun,
      intl_caps: si?.apps || 0,
      intl_goals: si?.goals || 0,
      intl_assists: si?.assists || 0,
    };
  });

  let top100 = candidates;

  // If existingTop10 is supplied (e.g. from an existing save or previously simulated state),
  // smoothly reconcile and preserve their official spots while standardizing the vote percentages
  if (existingTop10 && existingTop10.length > 0) {
    let officialTop = existingTop10.map((c, idx) => {
      const targetVote = candidates[idx]?.votes ?? c.votes;
      const targetPct = candidates[idx]?.vote_pct ?? c.vote_pct;
      return {
        ...c,
        rank: idx + 1,
        votes: targetVote,
        vote_pct: targetPct,
      };
    });

    const seenIds = new Set(officialTop.map((c) => c.id).filter(Boolean) as string[]);
    const seenNames = new Set(officialTop.map((c) => c.name));
    const tailPool = candidates.filter(
      (c) => !(c.id && seenIds.has(c.id)) && !seenNames.has(c.name)
    );
    const maxTailVotes = officialTop[officialTop.length - 1]?.votes ?? Number.MAX_SAFE_INTEGER;
    const needed = Math.max(0, 100 - officialTop.length);
    let tailLastVotes = maxTailVotes;
    const tail = tailPool.slice(0, needed).map((c, i) => {
      let v = Math.min(c.votes, tailLastVotes);
      if (i > 0 && v >= tailLastVotes) {
        v = Math.max(1, tailLastVotes - 1);
      }
      tailLastVotes = v;
      return {
        ...c,
        rank: officialTop.length + i + 1,
        votes: v,
        vote_pct: Math.round((v / maxPossiblePoints) * 1000) / 10,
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
