import { getLeagueTier } from './constants';
import { clampFloat } from './generator';
import { RNG } from './rng';
import type {
  ChampionsKnockoutMatch,
  Club,
  CustomCupTemplate,
  DynamicCupData,
  IconicGoalRecord,
  LeagueEntry,
  MatchResult,
  StandingRow,
} from '../types/gcff';

export type SimulateMatchFn = (
  homeName: string,
  awayName: string,
  hInfo: Club,
  aInfo: Club,
  rng: RNG,
  isKnockout?: boolean,
  bucket?: 'league' | 'cup' | 'champions' | 'second_champions',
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
    clubTierMap?: Record<string, 1 | 2>;
    onIconicGoal?: (g: IconicGoalRecord) => void;
  }
) => MatchResult;

function sortGroupTable(
  table: Record<string, Omit<StandingRow, 'pos' | 'club'>>,
  groupMatches: MatchResult[],
  tiebreaker: 'GD' | 'H2H' | 'GF'
): StandingRow[] {
  const h2hPoints: Record<string, Record<string, number>> = {};
  const h2hGd: Record<string, Record<string, number>> = {};
  if (tiebreaker === 'H2H') {
    for (const m of groupMatches) {
      h2hPoints[m.h] = h2hPoints[m.h] || {};
      h2hPoints[m.a] = h2hPoints[m.a] || {};
      h2hGd[m.h] = h2hGd[m.h] || {};
      h2hGd[m.a] = h2hGd[m.a] || {};
      h2hGd[m.h][m.a] = (h2hGd[m.h][m.a] || 0) + (m.hg - m.ag);
      h2hGd[m.a][m.h] = (h2hGd[m.a][m.h] || 0) + (m.ag - m.hg);
      if (m.hg > m.ag) h2hPoints[m.h][m.a] = (h2hPoints[m.h][m.a] || 0) + 3;
      else if (m.ag > m.hg) h2hPoints[m.a][m.h] = (h2hPoints[m.a][m.h] || 0) + 3;
      else {
        h2hPoints[m.h][m.a] = (h2hPoints[m.h][m.a] || 0) + 1;
        h2hPoints[m.a][m.h] = (h2hPoints[m.a][m.h] || 0) + 1;
      }
    }
  }

  const ranked = Object.entries(table).sort(([cA, stA], [cB, stB]) => {
    if (stB.Pts !== stA.Pts) return stB.Pts - stA.Pts;
    if (tiebreaker === 'H2H') {
      const pA = h2hPoints[cA]?.[cB] ?? 0;
      const pB = h2hPoints[cB]?.[cA] ?? 0;
      if (pB !== pA) return pB - pA;
      const gdH2h = (h2hGd[cB]?.[cA] ?? 0) - (h2hGd[cA]?.[cB] ?? 0);
      if (gdH2h !== 0) return gdH2h;
    }
    if (tiebreaker === 'GF') {
      if (stB.GF !== stA.GF) return stB.GF - stA.GF;
      return stB.GF - stB.GA - (stA.GF - stA.GA);
    }
    const gdA = stA.GF - stA.GA;
    const gdB = stB.GF - stB.GA;
    if (gdB !== gdA) return gdB - gdA;
    return stB.GF - stA.GF;
  });

  return ranked.map(([club, st], idx) => ({ pos: idx + 1, club, ...st }));
}

function roundRobinMatches(teams: string[], legs: 1 | 2): Array<Array<[string, string]>> {
  const list = [...teams];
  if (list.length % 2 === 1) list.push('__BYE__');
  const n = list.length;
  const firstLeg: Array<Array<[string, string]>> = [];
  let rot = [...list];
  for (let r = 0; r < n - 1; r++) {
    const wk: Array<[string, string]> = [];
    for (let i = 0; i < n / 2; i++) {
      const a = rot[i];
      const b = rot[n - 1 - i];
      if (a !== '__BYE__' && b !== '__BYE__') {
        wk.push(r % 2 === 0 ? [a, b] : [b, a]);
      }
    }
    if (wk.length) firstLeg.push(wk);
    rot = [rot[0], rot[rot.length - 1], ...rot.slice(1, -1)];
  }
  if (legs === 2) {
    const secondLeg = firstLeg.map((wk) => wk.map(([h, a]) => [a, h] as [string, string]));
    return [...firstLeg, ...secondLeg];
  }
  return firstLeg;
}

function toKoMatch(m: MatchResult, overrideScore?: string, overrideWinner?: string): ChampionsKnockoutMatch {
  return {
    home: m.h,
    away: m.a,
    score: overrideScore || m.sc,
    winner: overrideWinner || m.winner,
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

function roundTitleForCount(count: number): string {
  if (count <= 2) return 'Final';
  if (count <= 4) return 'Semi-Finals';
  if (count <= 8) return 'Quarter-Finals';
  if (count <= 16) return 'Round of 16';
  if (count <= 32) return 'Round of 32';
  return `Round of ${count}`;
}

export function simulateCustomCup(
  cup: CustomCupTemplate,
  db: Record<string, LeagueEntry>,
  standingsSummary: Record<string, { name: string; table: StandingRow[] }>,
  clubLookup: Record<string, Club>,
  clubLeague: Record<string, string>,
  simulateMatchFn: SimulateMatchFn,
  recoverInjuriesFn: (clubs: Record<string, Club>, teamNames?: string[]) => void,
  rng: RNG,
  season: number,
  onRoundComplete?: () => void,
  onIconicGoal?: (g: IconicGoalRecord) => void
): DynamicCupData | null {
  if (cup.frequency === 'BIENNIAL' && season % 2 !== 0) return null;
  if (cup.frequency === 'QUADRENNIAL' && season % 4 !== 0) return null;

  const leaguePosMap: Record<string, number> = {};
  for (const data of Object.values(standingsSummary)) {
    for (const row of data.table) leaguePosMap[row.club] = row.pos;
  }

  // 1) Qualify teams
  let qualified: string[] = [];
  const allClubNames = Object.keys(clubLookup);

  if (cup.qualificationType === 'ALL_CLUBS') {
    qualified = [...allClubNames];
  } else if (cup.qualificationType === 'MANUAL_CLUBS') {
    qualified = (cup.manualClubNames || []).filter((c) => Boolean(clubLookup[c]));
  } else if (cup.qualificationType === 'LEAGUE_CHAMPIONS_ONLY') {
    for (const data of Object.values(standingsSummary)) {
      if (data.table[0]?.club && clubLookup[data.table[0].club]) {
        qualified.push(data.table[0].club);
      }
    }
  } else if (cup.qualificationType === 'TOP_N_PER_LEAGUE') {
    const topN = Math.max(1, cup.topNPerLeague || 2);
    for (const data of Object.values(standingsSummary)) {
      for (const row of data.table.slice(0, topN)) {
        if (clubLookup[row.club]) qualified.push(row.club);
      }
    }
  } else if (cup.qualificationType === 'SPECIFIC_LEAGUES') {
    const codes = new Set(cup.eligibleLeagueCodes || []);
    for (const [lgCode, lgInfo] of Object.entries(db)) {
      if (!codes.has(lgCode)) continue;
      for (const cname of Object.keys(lgInfo.clubs)) qualified.push(cname);
    }
  } else {
    // TOP_N_TOTAL_BY_REP
    qualified = [...allClubNames].sort(
      (a, b) => (clubLookup[b]?.reputation || 0) - (clubLookup[a]?.reputation || 0)
    );
  }

  // Dedupe & cap to targetTeamsCount (if > 0 and not ALL_CLUBS unbounded)
  qualified = Array.from(new Set(qualified));
  if (cup.targetTeamsCount > 0 && qualified.length > cup.targetTeamsCount) {
    if (cup.seeding === 'LEAGUE_POS') {
      qualified.sort(
        (a, b) =>
          (leaguePosMap[a] ?? 99) - (leaguePosMap[b] ?? 99) ||
          (clubLookup[b]?.reputation || 0) - (clubLookup[a]?.reputation || 0)
      );
    } else if (cup.seeding === 'REPUTATION') {
      qualified.sort((a, b) => (clubLookup[b]?.reputation || 0) - (clubLookup[a]?.reputation || 0));
    } else {
      rng.shuffle(qualified);
    }
    qualified = qualified.slice(0, cup.targetTeamsCount);
  }

  if (qualified.length < 2) return null;

  // Apply final seeding / draw order
  if (cup.seeding === 'REPUTATION') {
    qualified.sort((a, b) => (clubLookup[b]?.reputation || 0) - (clubLookup[a]?.reputation || 0));
  } else if (cup.seeding === 'LEAGUE_POS') {
    qualified.sort(
      (a, b) =>
        (leaguePosMap[a] ?? 99) - (leaguePosMap[b] ?? 99) ||
        (clubLookup[b]?.reputation || 0) - (clubLookup[a]?.reputation || 0)
    );
  } else {
    rng.shuffle(qualified);
  }

  const creditPrize = (clubName: string, amountMln: number) => {
    const club = clubLookup[clubName];
    if (!club?.finances || amountMln <= 0) return;
    const rounded = Math.round(amountMln * 100) / 100;
    club.finances.balance = Math.round((club.finances.balance + rounded) * 100) / 100;
    club.finances.season_revenue.prize_money =
      Math.round((club.finances.season_revenue.prize_money + rounded) * 100) / 100;
  };

  const creditCupGateReceipt = (homeName: string, awayName: string, neutralVenue: boolean) => {
    const hClub = clubLookup[homeName];
    const aClub = clubLookup[awayName];
    if (!hClub) return;
    const cupPrestige = 0.72 + (cup.reputation || 3.5) * 0.14;
    const avgRep = ((hClub.reputation || 3.5) + (aClub?.reputation || 3.5)) / 2;
    if (neutralVenue) {
      // Split neutral venue gate between both clubs
      const gateEach = Math.round((0.35 + avgRep * 0.12) * cupPrestige * 100) / 100;
      for (const c of [hClub, aClub]) {
        if (!c?.finances) continue;
        c.finances.balance = Math.round((c.finances.balance + gateEach) * 100) / 100;
        c.finances.season_revenue.matchday_tickets =
          Math.round((c.finances.season_revenue.matchday_tickets + gateEach) * 100) / 100;
      }
      return;
    }
    if (!hClub.finances) return;
    const cap = hClub.stadium?.capacity || 35000;
    const wealth = hClub.finances.league_wealth_tier || 1.05;
    const fill = Math.min(0.99, 0.72 + ((hClub.morale ?? 75) - 60) * 0.004 + avgRep * 0.03);
    const ticketPrice = wealth * (38 + avgRep * 9) * cupPrestige;
    const gateMln = Math.round(((cap * fill * ticketPrice) / 1_000_000) * 100) / 100;
    hClub.finances.balance = Math.round((hClub.finances.balance + gateMln) * 100) / 100;
    hClub.finances.season_revenue.matchday_tickets =
      Math.round((hClub.finances.season_revenue.matchday_tickets + gateMln) * 100) / 100;
  };

  // Participation bonus for all qualified clubs
  const winnerPrize = Math.max(2, cup.prizeMoneyWinnerMln || 30);
  const runnerUpPrize = Math.max(1, cup.prizeMoneyRunnerUpMln || winnerPrize * 0.5);
  const participationBonus = Math.round(Math.min(4.5, runnerUpPrize * 0.08) * 100) / 100;
  for (const cname of qualified) {
    creditPrize(cname, participationBonus);
  }

  // Per-cup scorer / player rating tracker
  const playerGoals: Record<string, { name: string; club: string; goals: number; assists: number }> = {};
  const playerRatings: Record<string, { name: string; club: string; sum: number; count: number }> = {};
  const recordMatchStats = (m: MatchResult, isNeutral = false) => {
    creditCupGateReceipt(m.h, m.a, isNeutral);
    for (const ev of m.ev || []) {
      if (ev[1] === 'G') {
        const team = ev[2] === 'H' ? m.h : m.a;
        const scorer = ev[3];
        const key = `${team}::${scorer}`;
        if (!playerGoals[key]) playerGoals[key] = { name: scorer, club: team, goals: 0, assists: 0 };
        playerGoals[key].goals += 1;
        if (ev[4]) {
          const aKey = `${team}::${ev[4]}`;
          if (!playerGoals[aKey]) playerGoals[aKey] = { name: ev[4], club: team, goals: 0, assists: 0 };
          playerGoals[aKey].assists += 1;
        }
      }
    }
    for (const [pname, rating] of Object.entries(m.ratings || {})) {
      if (typeof rating !== 'number') continue;
      // Determine side club for rating
      const inH = clubLookup[m.h]?.players.some((p) => p.name === pname);
      const clubName = inH ? m.h : m.a;
      const key = `${clubName}::${pname}`;
      if (!playerRatings[key]) playerRatings[key] = { name: pname, club: clubName, sum: 0, count: 0 };
      playerRatings[key].sum += rating;
      playerRatings[key].count += 1;
    }
  };

  const clubTierMap: Record<string, 1 | 2> = {};
  for (const [lgCode, lgInfo] of Object.entries(db)) {
    const t = getLeagueTier(lgCode, lgInfo);
    for (const cn of Object.keys(lgInfo.clubs || {})) clubTierMap[cn] = t;
  }

  const allowET = cup.extraTimeRule === 'EXTRA_TIME_AND_PENS';
  const allowPens = cup.extraTimeRule !== 'NO_PENS';
  const baseOpts = {
    allowExtraTime: allowET,
    allowPenalties: allowPens,
    maxSubs: cup.maxSubs || 5,
    extraSubInET: cup.extraSubInET ?? true,
    neutralVenue: cup.neutralFinal,
    season,
    week: 40,
    competitionLabel: cup.name,
    clubTierMap,
    onIconicGoal,
  };

  const groupsOut: Record<string, StandingRow[]> = {};
  const groupResultsOut: Record<string, MatchResult[]> = {};
  const roundsOut: Record<string, ChampionsKnockoutMatch[]> = {};
  let champion = qualified[0];
  let runnerUp = qualified[1];

  const playTie = (
    home: string,
    away: string,
    roundLabel: string,
    isFinalMatch: boolean
  ): { matchForDisplay: ChampionsKnockoutMatch; winner: string; loser: string } => {
    if (cup.knockoutLegs === 'TWO_LEGS' && !(isFinalMatch && cup.neutralFinal)) {
      recoverInjuriesFn(clubLookup, [home, away]);
      const leg1 = simulateMatchFn(home, away, clubLookup[home], clubLookup[away], rng, false, 'cup', `${roundLabel} Leg 1`, {
        ...baseOpts,
        stage: `${roundLabel} Leg 1`,
        neutralVenue: false,
      });
      recordMatchStats(leg1);

      recoverInjuriesFn(clubLookup, [home, away]);
      const leg2 = simulateMatchFn(away, home, clubLookup[away], clubLookup[home], rng, false, 'cup', `${roundLabel} Leg 2`, {
        ...baseOpts,
        stage: `${roundLabel} Leg 2`,
        neutralVenue: false,
      });
      recordMatchStats(leg2);

      const aggHome = leg1.hg + leg2.ag;
      const aggAway = leg1.ag + leg2.hg;
      let winner: string;
      let pensObj: { H: number; A: number } | null = null;
      let etUsed = false;

      if (aggHome > aggAway) {
        winner = home;
      } else if (aggAway > aggHome) {
        winner = away;
      } else if (cup.awayGoalsRule && leg2.ag !== leg1.ag) {
        winner = leg2.ag > leg1.ag ? home : away;
      } else {
        // Decider leg goes to extra time / penalties on away's ground (leg2)
        recoverInjuriesFn(clubLookup, [home, away]);
        const decider = simulateMatchFn(
          away,
          home,
          clubLookup[away],
          clubLookup[home],
          rng,
          true,
          'cup',
          `${roundLabel} Decider`,
          { ...baseOpts, stage: `${roundLabel} Decider`, neutralVenue: false }
        );
        // Treat decider goals/pens as resolution when agg level
        winner = decider.winner || (rng.random() < 0.5 ? home : away);
        pensObj = decider.pens ? { H: decider.pens.A, A: decider.pens.H } : null;
        etUsed = Boolean(decider.et);
      }

      const loser = winner === home ? away : home;
      const displayMatch = toKoMatch(leg2, `${aggHome}-${aggAway} agg (${leg1.sc}, ${leg2.sc})`, winner);
      displayMatch.home = home;
      displayMatch.away = away;
      displayMatch.pens = pensObj;
      displayMatch.et = etUsed;
      return { matchForDisplay: displayMatch, winner, loser };
    }

    recoverInjuriesFn(clubLookup, [home, away]);
    const hTeam = isFinalMatch && cup.neutralFinal ? home : home;
    const aTeam = isFinalMatch && cup.neutralFinal ? away : away;
    const neutral = isFinalMatch ? Boolean(cup.neutralFinal) : false;
    const m = simulateMatchFn(
      hTeam,
      aTeam,
      clubLookup[hTeam],
      clubLookup[aTeam],
      rng,
      true,
      'cup',
      roundLabel,
      { ...baseOpts, stage: roundLabel, neutralVenue: neutral }
    );
    recordMatchStats(m, neutral);
    const w = m.winner || (m.hg >= m.ag ? hTeam : aTeam);
    const l = w === hTeam ? aTeam : hTeam;
    return { matchForDisplay: toKoMatch(m, m.sc, w), winner: w, loser: l };
  };

  if (cup.formatType === 'SUPER_CUP_SINGLE_MATCH') {
    const [a, b] = [qualified[0], qualified[1]];
    const tie = playTie(a, b, `${cup.shortName} Final`, true);
    roundsOut.Final = [tie.matchForDisplay];
    champion = tie.winner;
    runnerUp = tie.loser;
    onRoundComplete?.();
  } else if (cup.formatType === 'ROUND_ROBIN_LEAGUE') {
    const table: Record<string, Omit<StandingRow, 'pos' | 'club'>> = {};
    for (const c of qualified) table[c] = { P: 0, W: 0, D: 0, L: 0, GF: 0, GA: 0, Pts: 0 };
    const weeks = roundRobinMatches(qualified, cup.groupLegs || 1);
    const allGroupMatches: MatchResult[] = [];
    weeks.forEach((wk, wIdx) => {
      recoverInjuriesFn(clubLookup, qualified);
      for (const [home, away] of wk) {
        const m = simulateMatchFn(home, away, clubLookup[home], clubLookup[away], rng, false, 'cup', `${cup.shortName} MD${wIdx + 1}`, {
          ...baseOpts,
          stage: `MD${wIdx + 1}`,
          neutralVenue: false,
        });
        recordMatchStats(m);
        allGroupMatches.push(m);
        table[home].P += 1;
        table[away].P += 1;
        table[home].GF += m.hg;
        table[home].GA += m.ag;
        table[away].GF += m.ag;
        table[away].GA += m.hg;
        if (m.hg > m.ag) {
          table[home].W += 1;
          table[home].Pts += 3;
          table[away].L += 1;
        } else if (m.ag > m.hg) {
          table[away].W += 1;
          table[away].Pts += 3;
          table[home].L += 1;
        } else {
          table[home].D += 1;
          table[away].D += 1;
          table[home].Pts += 1;
          table[away].Pts += 1;
        }
      }
      onRoundComplete?.();
    });
    const sorted = sortGroupTable(table, allGroupMatches, cup.tiebreaker || 'GD');
    groupsOut.League = sorted;
    groupResultsOut.League = allGroupMatches;
    champion = sorted[0]?.club || qualified[0];
    runnerUp = sorted[1]?.club || qualified[1];
  } else {
    let knockoutEntrants: string[] = [...qualified];

    if (cup.formatType === 'GROUP_STAGE_THEN_KNOCKOUT') {
      const nGroups = Math.max(1, cup.groupCount || (qualified.length >= 16 ? 4 : 2));
      const groups: Record<string, string[]> = {};
      for (let i = 0; i < nGroups; i++) groups[String.fromCharCode(65 + i)] = [];

      // Snake-pot distribution respects seeding without stacking Group A
      qualified.forEach((team, idx) => {
        const cycle = Math.floor(idx / nGroups);
        const posInCycle = idx % nGroups;
        const gIdx = cycle % 2 === 0 ? posInCycle : nGroups - 1 - posInCycle;
        const letter = String.fromCharCode(65 + gIdx);
        groups[letter].push(team);
      });

      const advancing: Array<{ club: string; pos: number; pts: number; gd: number }> = [];
      const advPerGroup = Math.max(1, cup.advancingPerGroup || 2);

      const groupStates = Object.entries(groups)
        .filter(([, teams]) => teams.length > 0)
        .map(([letter, teams]) => {
          const table: Record<string, Omit<StandingRow, 'pos' | 'club'>> = {};
          for (const c of teams) table[c] = { P: 0, W: 0, D: 0, L: 0, GF: 0, GA: 0, Pts: 0 };
          return {
            letter,
            teams,
            table,
            weeks: roundRobinMatches(teams, cup.groupLegs || 1),
            gMatches: [] as MatchResult[],
          };
        });

      const maxGroupWeeks = groupStates.reduce((mx, gs) => Math.max(mx, gs.weeks.length), 0);
      for (let wIdx = 0; wIdx < maxGroupWeeks; wIdx++) {
        for (const gs of groupStates) {
          const wk = gs.weeks[wIdx];
          if (!wk) continue;
          recoverInjuriesFn(clubLookup, gs.teams);
          for (const [home, away] of wk) {
            const m = simulateMatchFn(
              home,
              away,
              clubLookup[home],
              clubLookup[away],
              rng,
              false,
              'cup',
              `${cup.shortName} Grp ${gs.letter} MD${wIdx + 1}`,
              { ...baseOpts, stage: `Group ${gs.letter}`, neutralVenue: false }
            );
            recordMatchStats(m);
            gs.gMatches.push(m);
            gs.table[home].P += 1;
            gs.table[away].P += 1;
            gs.table[home].GF += m.hg;
            gs.table[home].GA += m.ag;
            gs.table[away].GF += m.ag;
            gs.table[away].GA += m.hg;
            if (m.hg > m.ag) {
              gs.table[home].W += 1;
              gs.table[home].Pts += 3;
              gs.table[away].L += 1;
            } else if (m.ag > m.hg) {
              gs.table[away].W += 1;
              gs.table[away].Pts += 3;
              gs.table[home].L += 1;
            } else {
              gs.table[home].D += 1;
              gs.table[away].D += 1;
              gs.table[home].Pts += 1;
              gs.table[away].Pts += 1;
            }
          }
        }
        onRoundComplete?.();
      }

      for (const gs of groupStates) {
        const sorted = sortGroupTable(gs.table, gs.gMatches, cup.tiebreaker || 'GD');
        groupsOut[gs.letter] = sorted;
        groupResultsOut[gs.letter] = gs.gMatches;
        sorted.slice(0, advPerGroup).forEach((row) => {
          advancing.push({ club: row.club, pos: row.pos, pts: row.Pts, gd: row.GF - row.GA });
        });
      }

      // Cross-seed group winners against runners-up
      const gWinners = advancing.filter((a) => a.pos === 1).map((a) => a.club);
      const others = advancing.filter((a) => a.pos > 1).map((a) => a.club).reverse();
      knockoutEntrants = [];
      for (let i = 0; i < Math.max(gWinners.length, others.length); i++) {
        if (gWinners[i]) knockoutEntrants.push(gWinners[i]);
        if (others[i]) knockoutEntrants.push(others[i]);
      }
    }

    // Knockout bracket (handles non-power-of-2 cleanly via preliminary byes for top seeds)
    let active = [...knockoutEntrants];
    if (active.length >= 2) {
      let pow2 = 1;
      while (pow2 * 2 <= active.length) pow2 *= 2;
      if (active.length > pow2) {
        const playInCount = (active.length - pow2) * 2;
        const byeTeams = active.slice(0, active.length - playInCount);
        const playInTeams = active.slice(active.length - playInCount);
        const prelimRes: ChampionsKnockoutMatch[] = [];
        const prelimWinners: string[] = [];
        for (let i = 0; i < playInTeams.length; i += 2) {
          const tie = playTie(playInTeams[i], playInTeams[i + 1], `${cup.shortName} Prelim`, false);
          prelimRes.push(tie.matchForDisplay);
          prelimWinners.push(tie.winner);
        }
        roundsOut['Preliminary Round'] = prelimRes;
        active = [...byeTeams, ...prelimWinners];
        onRoundComplete?.();
      }

      let sfLosers: string[] = [];
      while (active.length >= 2) {
        const roundName = roundTitleForCount(active.length);
        const isFinal = active.length === 2;
        const isSemis = active.length === 4;
        const roundMatches: ChampionsKnockoutMatch[] = [];
        const nextRound: string[] = [];
        const roundLosers: string[] = [];

        // Pair top-vs-bottom for seeded brackets on first knockout round
        for (let i = 0; i < active.length; i += 2) {
          const tie = playTie(active[i], active[i + 1], `${cup.shortName} ${roundName}`, isFinal);
          roundMatches.push(tie.matchForDisplay);
          nextRound.push(tie.winner);
          roundLosers.push(tie.loser);
          if (isFinal) {
            champion = tie.winner;
            runnerUp = tie.loser;
          }
        }
        roundsOut[roundName] = roundMatches;
        if (isSemis) sfLosers = roundLosers;
        if (!isFinal) {
          const roundBonus =
            roundName === 'Semi-Finals'
              ? runnerUpPrize * 0.45
              : roundName === 'Quarter-Finals'
              ? runnerUpPrize * 0.28
              : runnerUpPrize * 0.14;
          for (const loser of roundLosers) {
            creditPrize(loser, roundBonus);
          }
        }
        active = nextRound;
        onRoundComplete?.();
      }

      if (cup.hasThirdPlacePlayoff && sfLosers.length === 2) {
        const thirdTie = playTie(sfLosers[0], sfLosers[1], `${cup.shortName} 3rd Place`, true);
        roundsOut['3rd Place Play-off'] = [thirdTie.matchForDisplay];
        creditPrize(thirdTie.winner, runnerUpPrize * 0.15);
        onRoundComplete?.();
      }
    }
  }

  // Award trophy, prize money & morale/prestige boost
  creditPrize(champion, winnerPrize);
  creditPrize(runnerUp, runnerUpPrize);

  const champClub = clubLookup[champion];
  if (champClub) {
    champClub.trophies.custom_cups_titles = champClub.trophies.custom_cups_titles || {};
    champClub.trophies.custom_cups_titles[cup.id] =
      (champClub.trophies.custom_cups_titles[cup.id] || 0) + 1;
    const prizeMorale = Math.min(4.0, winnerPrize * 0.04);
    champClub.morale = Math.round(clampFloat((champClub.morale ?? 75) + prizeMorale, 45, 100) * 10) / 10;
  }
  const ruClub = clubLookup[runnerUp];
  if (ruClub) {
    const ruMorale = Math.min(2.0, runnerUpPrize * 0.03);
    ruClub.morale = Math.round(clampFloat((ruClub.morale ?? 75) + ruMorale, 45, 100) * 10) / 10;
  }

  const scorersList = Object.values(playerGoals).sort(
    (a, b) => b.goals - a.goals || b.assists - a.assists
  );
  const topScorer = scorersList[0]
    ? { name: scorersList[0].name, club: scorersList[0].club, g: scorersList[0].goals }
    : undefined;

  const ratedList = Object.values(playerRatings)
    .filter((r) => r.count >= 2)
    .map((r) => ({ name: r.name, club: r.club, r: Math.round((r.sum / r.count) * 100) / 100 }))
    .sort((a, b) => b.r - a.r);
  const mvp = ratedList[0] || null;

  // Keep reference to clubLeague to prevent unused parameter lint warning if needed
  void clubLeague;

  return {
    id: cup.id,
    name: cup.name,
    shortName: cup.shortName,
    reputation: cup.reputation,
    color: cup.color,
    groups: Object.keys(groupsOut).length ? groupsOut : undefined,
    group_results: Object.keys(groupResultsOut).length ? groupResultsOut : undefined,
    rounds: roundsOut,
    champion,
    runner_up: runnerUp,
    golden_boot: topScorer,
    mvp,
  };
}
