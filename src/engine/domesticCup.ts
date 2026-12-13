import {
  getDomesticCupConfig,
  getLeagueTier,
  getLeagueWealthTier,
  getPairedLeague,
  isTier2League,
} from './constants';
import {
  calculateReleaseClause,
  recalculatePlayerMarketValue,
} from './generator';
import type { RNG } from './rng';
import type {
  ChampionsKnockoutMatch,
  Club,
  DomesticCupConfig,
  DomesticCupData,
  DomesticCupGiantKilling,
  IconicGoalRecord,
  LeagueEntry,
  LiveDomesticCupState,
  MatchResult,
  Player,
  SeasonStats,
  StateFile,
  WeeklyNewsEvent,
} from '../types/gcff';

export const DOMESTIC_CUP_PRELIM_WEEK = 7;
export const DOMESTIC_CUP_OPENING_WEEK = 10;
export const DOMESTIC_CUP_R16_WEEK = 17;
export const DOMESTIC_CUP_QF_WEEK = 25;
export const DOMESTIC_CUP_SF1_WEEK = 32;
export const DOMESTIC_CUP_SF2_WEEK = 34;
export const DOMESTIC_CUP_FINAL_WEEK = 42;

export interface DomesticCupClubEntry {
  club: string;
  league: string;
  tier: 1 | 2;
  seedRank: number;
}

export interface DomesticCupLeagueGroup {
  config: DomesticCupConfig;
  tier1Code: string;
  tier2Code?: string;
  tier1Clubs: DomesticCupClubEntry[];
  tier2Clubs: DomesticCupClubEntry[];
  allClubs: DomesticCupClubEntry[];
}

export type SimulateMatchFn = (
  homeName: string,
  awayName: string,
  hInfo: Club,
  aInfo: Club,
  rng: RNG,
  isKnockout?: boolean,
  bucket?:
    | 'league'
    | 'cup'
    | 'domestic_cup'
    | 'champions'
    | 'second_champions'
    | 'world_cup'
    | 'nations_league'
    | 'allover_league',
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

function mapKoMatch(m: MatchResult): ChampionsKnockoutMatch {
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
    ...(m.isDerby
      ? {
          isDerby: true,
          rivalryLabel: m.rivalryLabel,
          rivalryIntensity: m.rivalryIntensity,
        }
      : {}),
  };
}

function largestPow2AtMost(n: number): number {
  let p = 2;
  while (p * 2 <= n) p *= 2;
  return Math.min(p, n);
}

function rankClubsForSeed(
  state: StateFile,
  lgCode: string,
  season: number,
  preSeasonPredictions?: Record<string, Record<string, number>>
): string[] {
  const db = state.players;
  const clubs = Object.keys(db[lgCode]?.clubs || {});
  const prevYearKey = String(season - 1);
  const histMap = state.club_histories?.[lgCode] || {};
  const preds = preSeasonPredictions?.[lgCode] || {};

  return [...clubs].sort((a, b) => {
    const ha = histMap[a]?.[prevYearKey];
    const hb = histMap[b]?.[prevYearKey];
    if (ha !== undefined && hb !== undefined) return ha - hb;
    if (ha !== undefined) return -1;
    if (hb !== undefined) return 1;
    const pa = preds[a];
    const pb = preds[b];
    if (pa !== undefined && pb !== undefined) return pa - pb;
    return (db[lgCode].clubs[b]?.reputation || 0) - (db[lgCode].clubs[a]?.reputation || 0);
  });
}

export function buildDomesticCupGroupsForState(
  state: StateFile,
  season: number,
  preSeasonPredictions?: Record<string, Record<string, number>>
): DomesticCupLeagueGroup[] {
  const db = state.players || {};
  const groups: DomesticCupLeagueGroup[] = [];
  const usedTier2 = new Set<string>();

  for (const [lgCode, lgInfo] of Object.entries(db)) {
    if (isTier2League(lgCode, lgInfo)) continue;
    const pairedCode = getPairedLeague(lgCode, lgInfo);
    const tier2Code = pairedCode && db[pairedCode] ? pairedCode : undefined;
    if (tier2Code) usedTier2.add(tier2Code);

    const config = getDomesticCupConfig(lgCode, lgInfo, tier2Code);
    const t1Names = rankClubsForSeed(state, lgCode, season, preSeasonPredictions);
    const t2Names = tier2Code ? rankClubsForSeed(state, tier2Code, season, preSeasonPredictions) : [];

    const tier1Clubs: DomesticCupClubEntry[] = t1Names.map((club, idx) => ({
      club,
      league: lgCode,
      tier: 1,
      seedRank: idx + 1,
    }));
    const tier2Clubs: DomesticCupClubEntry[] = t2Names.map((club, idx) => ({
      club,
      league: tier2Code!,
      tier: 2,
      seedRank: t1Names.length + idx + 1,
    }));
    const allClubs = [...tier1Clubs, ...tier2Clubs];
    if (allClubs.length >= 4) {
      groups.push({
        config,
        tier1Code: lgCode,
        tier2Code,
        tier1Clubs,
        tier2Clubs,
        allClubs,
      });
    }
  }

  return groups;
}

export function initLiveDomesticCupsForSeason(
  state: StateFile,
  season: number,
  rng: RNG,
  preSeasonPredictions?: Record<string, Record<string, number>>
): Record<string, LiveDomesticCupState> {
  const groups = buildDomesticCupGroupsForState(state, season, preSeasonPredictions);
  const out: Record<string, LiveDomesticCupState> = {};

  for (const grp of groups) {
    const { config, tier1Clubs, tier2Clubs, allClubs } = grp;
    const total = allClubs.length;
    const r16Target = total >= 20 ? 16 : largestPow2AtMost(total);

    const usePrelimLayout =
      config.hasPreliminaryRound && tier2Clubs.length >= 4 && tier1Clubs.length >= 4 && total >= 16;

    let prelimPool: string[] = [];
    let prelimByes: string[] = [];
    let midTier1Queue: string[] = [];
    let topTier1Byes: string[] = [];
    let r32Byes: string[] = [];

    if (usePrelimLayout) {
      const topByeCount = Math.min(r16Target / 2, Math.floor(tier1Clubs.length / 2));
      topTier1Byes = tier1Clubs.slice(0, topByeCount).map((e) => e.club);
      const midT1 = tier1Clubs.slice(topByeCount).map((e) => e.club);
      midTier1Queue = midT1;

      const r16NeedFromOpening = r16Target - topByeCount;
      const openingSize = r16NeedFromOpening * 2;
      const t2NeededForOpening = Math.max(0, openingSize - midT1.length);
      const prelimMatches = Math.max(
        0,
        Math.min(Math.floor(tier2Clubs.length / 2), tier2Clubs.length - t2NeededForOpening)
      );

      if (prelimMatches > 0) {
        // Highest-ranked T2 clubs get byes if fewer than half play Prelim; for 16 T2 -> 8 needed => all 16 play
        const t2Names = tier2Clubs.map((e) => e.club);
        const byeCount = Math.max(0, t2Names.length - prelimMatches * 2);
        prelimByes = t2Names.slice(0, byeCount);
        prelimPool = t2Names.slice(byeCount);
        if (config.seedTopTeams) {
          // Keep top vs bottom ordering in prelimPool for seeded pairing
        } else {
          rng.shuffle(prelimPool);
        }
      } else {
        prelimByes = tier2Clubs.map((e) => e.club);
      }
    } else {
      // All-in opening bracket
      const allNames = allClubs.map((e) => e.club);
      if (total === 32 || total === 16 || total === 8) {
        prelimByes = allNames;
      } else {
        // Trim excess clubs down to largestPow2AtMost(total) via opening preliminary ties
        const targetBracket = largestPow2AtMost(total);
        const excessMatches = total - targetBracket;
        const byeCount = total - excessMatches * 2;
        r32Byes = allNames.slice(0, byeCount);
        prelimPool = allNames.slice(byeCount);
      }
      if (!config.seedTopTeams) {
        rng.shuffle(prelimByes);
      }
    }

    const clubTierMap: Record<string, 1 | 2> = {};
    const clubSeedMap: Record<string, number> = {};
    for (const c of allClubs) {
      clubTierMap[c.club] = c.tier;
      clubSeedMap[c.club] = c.seedRank;
    }

    out[config.id] = {
      config,
      clubTierMap,
      clubSeedMap,
      prelimPool,
      prelimByes,
      midTier1Queue,
      topTier1Byes,
      r32Byes,
      activeTeams: [],
      semiLeg1Pairs: [],
      semiLeg1Matches: [],
      rounds: {},
      giantKillings: [],
      prelimDone: prelimPool.length < 2,
      openingDone: false,
      r16Done: false,
      qfDone: false,
      sfLeg1Done: !config.twoLeggedSemis,
      sfDone: false,
      finalDone: false,
      champion: null,
      runnerUp: null,
    };
  }

  return out;
}

function buildPairings(
  teams: string[],
  liveCup: LiveDomesticCupState,
  roundKey: string,
  rng: RNG
): Array<[string, string]> {
  const { config, clubTierMap, clubSeedMap } = liveCup;
  const pool = [...teams];

  let rawPairs: Array<[string, string]> = [];
  if (config.seedTopTeams && roundKey !== 'FINAL') {
    pool.sort((a, b) => (clubSeedMap[a] ?? 99) - (clubSeedMap[b] ?? 99));
    const half = Math.floor(pool.length / 2);
    for (let i = 0; i < half; i++) {
      rawPairs.push([pool[i], pool[pool.length - 1 - i]]);
    }
  } else {
    rng.shuffle(pool);
    for (let i = 0; i + 1 < pool.length; i += 2) {
      rawPairs.push([pool[i], pool[i + 1]]);
    }
  }

  // Apply home-advantage rules
  return rawPairs.map(([a, b]) => {
    const tierA = clubTierMap[a] ?? 1;
    const tierB = clubTierMap[b] ?? 1;
    if (config.lowerTierHomeAdvantage && roundKey !== 'FINAL' && tierA !== tierB) {
      return tierA === 2 ? [a, b] : [b, a];
    }
    if (config.seedTopTeams && (roundKey === 'R16' || roundKey === 'QF')) {
      const seedA = clubSeedMap[a] ?? 99;
      const seedB = clubSeedMap[b] ?? 99;
      return seedA <= seedB ? [a, b] : [b, a];
    }
    return rng.random() < 0.5 ? [a, b] : [b, a];
  });
}

function computeRoundExtrasRule(config: DomesticCupConfig, roundKey: string, isLeg1 = false): {
  isKnockout: boolean;
  allowExtraTime: boolean;
  allowPenalties: boolean;
  neutralVenue: boolean;
} {
  if (isLeg1) {
    return { isKnockout: false, allowExtraTime: false, allowPenalties: false, neutralVenue: false };
  }
  if (roundKey === 'FINAL') {
    return { isKnockout: true, allowExtraTime: true, allowPenalties: true, neutralVenue: true };
  }
  if (config.straightToPensEarly) {
    // FNL Coupe de la République: straight to pens for ALL rounds pre-Final
    // GNL DFB-Meisterpokal: straight to pens in Opening (R32) & R16, ET from QF onward
    const earlyRound =
      config.ruleVariant === 'OPEN_STRAIGHT_PENS' ||
      roundKey === 'Prelim' ||
      roundKey === 'R32' ||
      roundKey === 'R24' ||
      roundKey === 'R16';
    return {
      isKnockout: true,
      allowExtraTime: !earlyRound,
      allowPenalties: true,
      neutralVenue: false,
    };
  }
  return {
    isKnockout: true,
    allowExtraTime: true,
    allowPenalties: true,
    neutralVenue: false,
  };
}

function findClubLookup(db: Record<string, LeagueEntry>): {
  clubLookup: Record<string, Club>;
  clubLeague: Record<string, string>;
} {
  const clubLookup: Record<string, Club> = {};
  const clubLeague: Record<string, string> = {};
  for (const [lgCode, lgInfo] of Object.entries(db)) {
    for (const [cname, club] of Object.entries(lgInfo.clubs || {})) {
      clubLookup[cname] = club;
      clubLeague[cname] = lgCode;
    }
  }
  return { clubLookup, clubLeague };
}

function creditCupFinance(
  clubLookup: Record<string, Club>,
  clubLeague: Record<string, string>,
  db: Record<string, LeagueEntry>,
  home: string,
  away: string,
  prizeWinM: number,
  prizeLoseM: number,
  winner: string | null | undefined,
  gateBaseM: number,
  neutralVenue = false
) {
  const hLg = clubLeague[home];
  const aLg = clubLeague[away];
  const hWealth = hLg ? getLeagueWealthTier(hLg, db[hLg]) : 1.0;
  const aWealth = aLg ? getLeagueWealthTier(aLg, db[aLg]) : 1.0;

  if (neutralVenue) {
    for (const [cname, w] of [
      [home, hWealth],
      [away, aWealth],
    ] as Array<[string, number]>) {
      const fin = clubLookup[cname]?.finances;
      if (fin) {
        const g = Math.round(gateBaseM * 0.85 * w * 100) / 100;
        fin.balance += g;
        fin.season_revenue.matchday_tickets += g;
      }
    }
  } else {
    const hFin = clubLookup[home]?.finances;
    if (hFin) {
      const g = Math.round(gateBaseM * hWealth * 100) / 100;
      hFin.balance += g;
      hFin.season_revenue.matchday_tickets += g;
    }
  }

  if (winner) {
    const loser = winner === home ? away : home;
    const wFin = clubLookup[winner]?.finances;
    if (wFin && prizeWinM > 0) {
      wFin.balance += prizeWinM;
      wFin.season_revenue.prize_money += prizeWinM;
    }
    const lFin = clubLookup[loser]?.finances;
    if (lFin && prizeLoseM > 0) {
      lFin.balance += prizeLoseM;
      lFin.season_revenue.prize_money += prizeLoseM;
    }
  }
}

function resolveTwoLegSecondMatch(
  leg1: MatchResult,
  leg2: MatchResult,
  homeClub: Club | undefined,
  awayClub: Club | undefined,
  rng: RNG
): { winner: string; gkItem?: DomesticCupGiantKilling } {
  // leg2.h is aggregate team A (was leg1.a); leg2.a is aggregate team B (was leg1.h)
  const aggHome = leg2.hg + leg1.ag;
  const aggAway = leg2.ag + leg1.hg;
  if (aggHome > aggAway) {
    leg2.winner = leg2.h;
    return { winner: leg2.h };
  }
  if (aggAway > aggHome) {
    leg2.winner = leg2.a;
    return { winner: leg2.a };
  }

  // Aggregate tied after 180 mins -> Extra Time + Penalties on Leg 2
  leg2.et = true;
  const hPower =
    (homeClub?.players || []).slice(0, 11).reduce((s, p) => s + p.overall, 0) /
    Math.max(1, Math.min(11, homeClub?.players?.length || 1));
  const aPower =
    (awayClub?.players || []).slice(0, 11).reduce((s, p) => s + p.overall, 0) /
    Math.max(1, Math.min(11, awayClub?.players?.length || 1));
  const etHomeBias = 0.5 + (hPower - aPower) * 0.012;
  let etH = 0;
  let etA = 0;
  if (rng.random() < 0.34) {
    if (rng.random() < etHomeBias) etH = 1;
    else etA = 1;
  }
  if (etH !== etA) {
    leg2.hg += etH;
    leg2.ag += etA;
    leg2.sc = `${leg2.hg}-${leg2.ag}`;
    leg2.winner = etH > etA ? leg2.h : leg2.a;
    return { winner: leg2.winner };
  }

  // Penalties shootout (best of 5 + sudden death)
  let pH = 0;
  let pA = 0;
  for (let k = 0; k < 5; k++) {
    if (rng.random() < 0.76) pH++;
    if (rng.random() < 0.75) pA++;
  }
  while (pH === pA) {
    const sH = rng.random() < 0.74;
    const sA = rng.random() < 0.74;
    if (sH) pH++;
    if (sA) pA++;
  }
  leg2.pens = { H: pH, A: pA };
  leg2.winner = pH > pA ? leg2.h : leg2.a;
  return { winner: leg2.winner };
}

function recordGiantKilling(
  liveCup: LiveDomesticCupState,
  roundName: string,
  m: MatchResult,
  winner: string
) {
  const loser = winner === m.h ? m.a : m.h;
  const wTier = liveCup.clubTierMap[winner] ?? 1;
  const lTier = liveCup.clubTierMap[loser] ?? 1;
  if (wTier === 2 && lTier === 1) {
    liveCup.giantKillings.push({
      round: roundName,
      winner,
      winnerTier: 2,
      loser,
      loserTier: 1,
      score: m.sc,
      pens: m.pens ? `${m.pens.H}-${m.pens.A}` : null,
    });
  }
}

export function advanceDomesticCupWeek(
  state: StateFile,
  liveCups: Record<string, LiveDomesticCupState>,
  week: number,
  season: number,
  rng: RNG,
  simulateMatch: SimulateMatchFn,
  weekNews?: WeeklyNewsEvent[],
  thisWeekMatches?: Array<{ competition: string; match: MatchResult }>,
  allHattricks?: Array<{
    player: string;
    club: string;
    opponent: string;
    score: string;
    goals: number;
    minutes: number[];
    competition: string;
    league: string | null;
    motm: string | null;
    week?: number;
    year?: number;
  }>,
  recoverInjuriesFn?: (clubs: Record<string, Club>, teamNames?: string[], rng?: RNG) => void,
  onIconicGoal?: (g: IconicGoalRecord) => void
): void {
  const db = state.players;
  const { clubLookup, clubLeague } = findClubLookup(db);
  const clubTierMap: Record<string, 1 | 2> = {};
  for (const [lgCode, lgInfo] of Object.entries(db)) {
    const t = getLeagueTier(lgCode, lgInfo);
    for (const cn of Object.keys(lgInfo.clubs || {})) clubTierMap[cn] = t;
  }

  for (const liveCup of Object.values(liveCups)) {
    const { config } = liveCup;
    const wTier = getLeagueWealthTier(config.tier1Code, db[config.tier1Code]);
    const prizeMult = Math.max(0.55, wTier);

    const runRoundPairs = (
      roundKey: string,
      pairs: Array<[string, string]>,
      prizeWinM: number,
      prizeLoseM: number,
      gateBaseM: number,
      isLeg1 = false
    ): { winners: string[]; matches: MatchResult[] } => {
      const rule = computeRoundExtrasRule(config, roundKey, isLeg1);
      const winners: string[] = [];
      const matches: MatchResult[] = [];
      const koList: ChampionsKnockoutMatch[] = [];

      for (const [home, away] of pairs) {
        const hClub = clubLookup[home];
        const aClub = clubLookup[away];
        if (!hClub || !aClub) continue;
        recoverInjuriesFn?.(clubLookup, [home, away], rng);

        const label = `${config.shortName} ${roundKey}`;
        const m = simulateMatch(
          home,
          away,
          hClub,
          aClub,
          rng,
          rule.isKnockout,
          'domestic_cup',
          label,
          {
            allowExtraTime: rule.allowExtraTime,
            allowPenalties: rule.allowPenalties,
            neutralVenue: rule.neutralVenue,
            season,
            week,
            competitionLabel: config.name,
            stage: roundKey,
            clubTierMap,
            onIconicGoal,
          }
        );
        matches.push(m);
        koList.push(mapKoMatch(m));
        thisWeekMatches?.push({ competition: `${config.name} · ${roundKey}`, match: m });

        if (!isLeg1) {
          const winTeam = m.winner || (m.hg >= m.ag ? home : away);
          winners.push(winTeam);
          creditCupFinance(
            clubLookup,
            clubLeague,
            db,
            home,
            away,
            Math.round(prizeWinM * prizeMult * 100) / 100,
            Math.round(prizeLoseM * prizeMult * 100) / 100,
            winTeam,
            gateBaseM,
            rule.neutralVenue
          );
          recordGiantKilling(liveCup, roundKey, m, winTeam);
        } else {
          creditCupFinance(clubLookup, clubLeague, db, home, away, 0, 0, null, gateBaseM, false);
        }

        if (allHattricks) {
          const scorerGoals: Record<string, number[]> = {};
          const scorerSide: Record<string, 'H' | 'A'> = {};
          for (const ev of m.ev || []) {
            if (ev[1] === 'G') {
              scorerGoals[ev[3]] = scorerGoals[ev[3]] || [];
              scorerGoals[ev[3]].push(ev[0]);
              scorerSide[ev[3]] = ev[2];
            }
          }
          for (const [pl, mins] of Object.entries(scorerGoals)) {
            if (mins.length >= 3) {
              allHattricks.push({
                player: pl,
                club: scorerSide[pl] === 'H' ? m.h : m.a,
                opponent: scorerSide[pl] === 'H' ? m.a : m.h,
                score: m.sc,
                goals: mins.length,
                minutes: [...mins].sort((a, b) => a - b),
                competition: label,
                league: config.tier1Code,
                motm: m.motm,
                week,
                year: season,
              });
            }
          }
        }
      }

      liveCup.rounds[roundKey] = koList;
      return { winners, matches };
    };

    // 1. Week 7: Preliminary Round (for Prelim leagues or odd-count custom brackets)
    if (week === DOMESTIC_CUP_PRELIM_WEEK && !liveCup.prelimDone) {
      if (liveCup.prelimPool.length >= 2) {
        const pairs = buildPairings(liveCup.prelimPool, liveCup, 'Prelim', rng);
        const { winners } = runRoundPairs('Prelim', pairs, 0.25, 0.08, 0.24);
        liveCup.activeTeams = [...liveCup.prelimByes, ...winners];
      } else {
        liveCup.activeTeams = [...liveCup.prelimByes];
      }
      liveCup.prelimDone = true;
    }

    // 2. Week 10: Opening Round (R32 or R24)
    if (week === DOMESTIC_CUP_OPENING_WEEK && !liveCup.openingDone) {
      let openingEntrants: string[] = [];
      let roundName = 'R32';
      if (config.hasPreliminaryRound && liveCup.midTier1Queue.length > 0) {
        openingEntrants = [...liveCup.activeTeams, ...liveCup.midTier1Queue];
        roundName = 'R24';
      } else {
        openingEntrants = liveCup.prelimDone && liveCup.activeTeams.length > 0
          ? [...liveCup.activeTeams]
          : [...liveCup.prelimByes];
        roundName = openingEntrants.length > 16 ? 'R32' : openingEntrants.length > 8 ? 'R16' : 'QF';
      }

      if (openingEntrants.length >= 2) {
        const pairs = buildPairings(openingEntrants, liveCup, roundName, rng);
        const { winners } = runRoundPairs(roundName, pairs, 0.45, 0.14, 0.34);
        const carryByes = liveCup.r32Byes || [];
        if (config.hasPreliminaryRound && liveCup.topTier1Byes.length > 0) {
          liveCup.activeTeams = [...winners, ...liveCup.topTier1Byes, ...carryByes];
        } else {
          liveCup.activeTeams = [...winners, ...carryByes];
        }
      }
      liveCup.openingDone = true;

      const gk = liveCup.giantKillings.filter((g) => g.round === roundName);
      if (weekNews && gk.length > 0) {
        const topUpset = gk[0];
        weekNews.push({
          id: `domcup_upset_${config.id}_${season}_${week}`,
          week,
          season,
          category: 'cup',
          importance: 'major',
          title: `${config.shortName} Cinderellas: ${topUpset.winner} stun ${topUpset.loser}!`,
          detail: `Tier 2 ${topUpset.winner} knocked out Tier 1 ${topUpset.loser} (${topUpset.score}${
            topUpset.pens ? ` · ${topUpset.pens} pens` : ''
          }) in ${roundName}.`,
          entityType: 'club',
          entityName: topUpset.winner,
          secondaryClub: topUpset.loser,
        });
      }
    }

    // 3. Week 17: Round of 16 (skip if opening already narrowed to 8 or fewer)
    if (week === DOMESTIC_CUP_R16_WEEK && !liveCup.r16Done) {
      if (liveCup.activeTeams.length > 8) {
        const pairs = buildPairings(liveCup.activeTeams, liveCup, 'R16', rng);
        const { winners } = runRoundPairs('R16', pairs, 0.85, 0.25, 0.46);
        liveCup.activeTeams = winners;
      }
      liveCup.r16Done = true;
    }

    // 4. Week 25: Quarter-Finals
    if (week === DOMESTIC_CUP_QF_WEEK && !liveCup.qfDone) {
      if (liveCup.activeTeams.length >= 4) {
        const pairs = buildPairings(liveCup.activeTeams, liveCup, 'QF', rng);
        const { winners } = runRoundPairs('QF', pairs, 1.45, 0.45, 0.62);
        liveCup.activeTeams = winners;
      }
      liveCup.qfDone = true;
    }

    // 5. Week 32: Semi-Final Leg 1 (Only for Two-Legged Semi Cups)
    if (week === DOMESTIC_CUP_SF1_WEEK && config.twoLeggedSemis && !liveCup.sfLeg1Done) {
      if (liveCup.activeTeams.length >= 4) {
        const pairs = buildPairings(liveCup.activeTeams, liveCup, 'SF Leg 1', rng);
        liveCup.semiLeg1Pairs = pairs;
        const { matches } = runRoundPairs('SF Leg 1', pairs, 0, 0, 0.72, true);
        liveCup.semiLeg1Matches = matches;
      }
      liveCup.sfLeg1Done = true;
    }

    // 6. Week 34: Semi-Finals (Leg 2 for two-legged, single leg otherwise)
    if (week === DOMESTIC_CUP_SF2_WEEK && !liveCup.sfDone) {
      if (config.twoLeggedSemis && liveCup.semiLeg1Pairs.length > 0 && liveCup.semiLeg1Matches.length > 0) {
        const leg2Pairs: Array<[string, string]> = liveCup.semiLeg1Pairs.map(([h, a]) => [a, h]);
        const leg2Ko: ChampionsKnockoutMatch[] = [];
        const winners: string[] = [];

        leg2Pairs.forEach(([home, away], idx) => {
          const hClub = clubLookup[home];
          const aClub = clubLookup[away];
          if (!hClub || !aClub) return;
          recoverInjuriesFn?.(clubLookup, [home, away], rng);
          const leg2 = simulateMatch(
            home,
            away,
            hClub,
            aClub,
            rng,
            false,
            'domestic_cup',
            `${config.shortName} SF Leg 2`,
            {
              allowExtraTime: false,
              allowPenalties: false,
              season,
              week,
              competitionLabel: config.name,
              stage: 'SF Leg 2',
              clubTierMap,
              onIconicGoal,
            }
          );
          const leg1 = liveCup.semiLeg1Matches[idx];
          const { winner } = resolveTwoLegSecondMatch(leg1, leg2, hClub, aClub, rng);
          winners.push(winner);
          leg2Ko.push(mapKoMatch(leg2));
          thisWeekMatches?.push({ competition: `${config.name} · SF Leg 2`, match: leg2 });
          creditCupFinance(
            clubLookup,
            clubLeague,
            db,
            home,
            away,
            Math.round(2.4 * prizeMult * 100) / 100,
            Math.round(0.8 * prizeMult * 100) / 100,
            winner,
            0.78,
            false
          );
          recordGiantKilling(liveCup, 'SF', leg2, winner);
          if (allHattricks) {
            const scorerGoals: Record<string, number[]> = {};
            const scorerSide: Record<string, 'H' | 'A'> = {};
            for (const ev of leg2.ev || []) {
              if (ev[1] === 'G') {
                scorerGoals[ev[3]] = scorerGoals[ev[3]] || [];
                scorerGoals[ev[3]].push(ev[0]);
                scorerSide[ev[3]] = ev[2];
              }
            }
            for (const [pl, mins] of Object.entries(scorerGoals)) {
              if (mins.length >= 3) {
                allHattricks.push({
                  player: pl,
                  club: scorerSide[pl] === 'H' ? leg2.h : leg2.a,
                  opponent: scorerSide[pl] === 'H' ? leg2.a : leg2.h,
                  score: leg2.sc,
                  goals: mins.length,
                  minutes: [...mins].sort((a, b) => a - b),
                  competition: `${config.shortName} SF Leg 2`,
                  league: config.tier1Code,
                  motm: leg2.motm,
                  week,
                  year: season,
                });
              }
            }
          }
        });
        liveCup.rounds['SF Leg 2'] = leg2Ko;
        liveCup.activeTeams = winners;
      } else if (liveCup.activeTeams.length >= 2) {
        const pairs = buildPairings(liveCup.activeTeams, liveCup, 'SF', rng);
        const { winners } = runRoundPairs('SF', pairs, 2.4, 0.8, 0.78);
        liveCup.activeTeams = winners;
      }
      liveCup.sfDone = true;
    }

    // 7. Week 42: Domestic Cup Final!
    if (week === DOMESTIC_CUP_FINAL_WEEK && !liveCup.finalDone) {
      if (liveCup.activeTeams.length >= 2) {
        const finalists: [string, string] = [liveCup.activeTeams[0], liveCup.activeTeams[1]];
        const { winners, matches } = runRoundPairs('FINAL', [finalists], 5.6, 2.4, 1.35);
        const champion = winners[0];
        const runnerUp = champion === finalists[0] ? finalists[1] : finalists[0];
        liveCup.champion = champion;
        liveCup.runnerUp = runnerUp;

        const cObj = clubLookup[champion];
        const rObj = clubLookup[runnerUp];
        if (cObj) {
          cObj.trophies.domestic_cup_titles = (cObj.trophies.domestic_cup_titles || 0) + 1;
          cObj.trophies.domestic_cup_finals = (cObj.trophies.domestic_cup_finals || 0) + 1;
          for (const p of cObj.players || []) {
            p.career_stats.domestic_cup_wins = (p.career_stats.domestic_cup_wins || 0) + 1;
          }
        }
        if (rObj) {
          rObj.trophies.domestic_cup_finals = (rObj.trophies.domestic_cup_finals || 0) + 1;
        }

        if (weekNews && matches[0]) {
          const fm = matches[0];
          weekNews.push({
            id: `domcup_final_${config.id}_${season}`,
            week,
            season,
            category: 'cup',
            importance: 'major',
            title: `${config.name} Winner: ${champion}!`,
            detail: `${champion} defeated ${runnerUp} ${fm.sc}${
              fm.pens ? ` (${fm.pens.H}-${fm.pens.A} pens)` : fm.et ? ' (AET)' : ''
            } to lift the ${config.name}.`,
            entityType: 'club',
            entityName: champion,
            secondaryClub: runnerUp,
          });
        }
      }
      liveCup.finalDone = true;
    }
  }
}

export function finalizeDomesticCupsData(
  liveCups: Record<string, LiveDomesticCupState> | undefined,
  state: StateFile
): {
  domesticCupsDb: Record<string, DomesticCupData>;
  champions: Record<string, string>;
  runnersUp: Record<string, string>;
  awards: Record<
    string,
    {
      name: string;
      shortName: string;
      tier1Code: string;
      country: string;
      champion: string;
      runner_up: string;
      golden_boot: { name: string; club: string; g: number } | null;
      mvp: { name: string; club: string; r: number } | null;
      golden_glove: { name: string; club: string; cs: number } | null;
      color: string;
    }
  >;
} {
  const domesticCupsDb: Record<string, DomesticCupData> = {};
  const champions: Record<string, string> = {};
  const runnersUp: Record<string, string> = {};
  const awards: Record<
    string,
    {
      name: string;
      shortName: string;
      tier1Code: string;
      country: string;
      champion: string;
      runner_up: string;
      golden_boot: { name: string; club: string; g: number } | null;
      mvp: { name: string; club: string; r: number } | null;
      golden_glove: { name: string; club: string; cs: number } | null;
      color: string;
    }
  > = {};

  if (!liveCups) return { domesticCupsDb, champions, runnersUp, awards };

  const db = state.players || {};
  const gkNames = new Set<string>();
  const playerTeamLookup: Record<string, string> = {};
  for (const lg of Object.values(db)) {
    for (const [cname, cobj] of Object.entries(lg.clubs || {})) {
      for (const p of cobj.players || []) {
        playerTeamLookup[p.name] = cname;
        if (p.position === 'GK') gkNames.add(p.name);
      }
    }
  }

  for (const [cupId, lc] of Object.entries(liveCups)) {
    const scorers: Record<string, { club: string; g: number }> = {};
    const ratings: Record<string, { club: string; sum: number; count: number }> = {};
    const cleanSheets: Record<string, { club: string; cs: number }> = {};

    for (const roundMatches of Object.values(lc.rounds)) {
      for (const m of roundMatches) {
        const homeConcededZero = Number(m.score.split('-')[1] ?? 1) === 0;
        const awayConcededZero = Number(m.score.split('-')[0] ?? 1) === 0;

        for (const ev of m.ev || []) {
          if (ev[1] === 'G') {
            const club = ev[2] === 'H' ? m.home : m.away;
            if (!scorers[ev[3]]) scorers[ev[3]] = { club, g: 0 };
            scorers[ev[3]].g += 1;
          }
        }
        if (m.ratings) {
          for (const [pname, r] of Object.entries(m.ratings)) {
            const pClub = playerTeamLookup[pname] || m.home;
            if (!ratings[pname]) ratings[pname] = { club: pClub, sum: 0, count: 0 };
            ratings[pname].sum += r;
            ratings[pname].count += 1;

            if (gkNames.has(pname)) {
              const keptCs = (pClub === m.home && homeConcededZero) || (pClub === m.away && awayConcededZero);
              if (keptCs) {
                if (!cleanSheets[pname]) cleanSheets[pname] = { club: pClub, cs: 0 };
                cleanSheets[pname].cs += 1;
              }
            }
          }
        }
      }
    }

    const topBootEntry = Object.entries(scorers).sort((a, b) => b[1].g - a[1].g)[0];
    const golden_boot = topBootEntry
      ? { name: topBootEntry[0], club: topBootEntry[1].club, g: topBootEntry[1].g }
      : null;

    const topMvpEntry = Object.entries(ratings)
      .filter(([, v]) => v.count >= 2)
      .sort((a, b) => b[1].sum / b[1].count - a[1].sum / a[1].count)[0];
    const mvp = topMvpEntry
      ? {
          name: topMvpEntry[0],
          club: topMvpEntry[1].club,
          r: Math.round((topMvpEntry[1].sum / topMvpEntry[1].count) * 100) / 100,
        }
      : null;

    const topGloveEntry = Object.entries(cleanSheets).sort((a, b) => b[1].cs - a[1].cs)[0];
    const golden_glove = topGloveEntry
      ? { name: topGloveEntry[0], club: topGloveEntry[1].club, cs: topGloveEntry[1].cs }
      : null;

    const champ = lc.champion || 'TBD';
    const rUp = lc.runnerUp || 'TBD';
    if (lc.champion) champions[cupId] = lc.champion;
    if (lc.runnerUp) runnersUp[cupId] = lc.runnerUp;

    domesticCupsDb[cupId] = {
      id: cupId,
      name: lc.config.name,
      shortName: lc.config.shortName,
      country: lc.config.country,
      tier1Code: lc.config.tier1Code,
      tier2Code: lc.config.tier2Code,
      ruleVariant: lc.config.ruleVariant,
      ruleSummary: lc.config.ruleSummary,
      color: lc.config.color,
      champion: champ,
      runner_up: rUp,
      golden_boot,
      mvp,
      golden_glove,
      giant_killings: lc.giantKillings,
      rounds: lc.rounds,
    };

    if (lc.champion) {
      awards[cupId] = {
        name: lc.config.name,
        shortName: lc.config.shortName,
        tier1Code: lc.config.tier1Code,
        country: lc.config.country,
        champion: lc.champion,
        runner_up: rUp,
        golden_boot,
        mvp,
        golden_glove,
        color: lc.config.color,
      };
    }
  }

  return { domesticCupsDb, champions, runnersUp, awards };
}

export function simulateAllDomesticCupsSeason(
  state: StateFile,
  season: number,
  rng: RNG,
  simulateMatch: SimulateMatchFn,
  recoverInjuriesFn: (clubs: Record<string, Club>, teamNames?: string[], rng?: RNG) => void,
  flushRecoveryFn: () => void,
  preSeasonPredictions?: Record<string, Record<string, number>>,
  onIconicGoal?: (g: IconicGoalRecord) => void
) {
  const liveCups = initLiveDomesticCupsForSeason(state, season, rng, preSeasonPredictions);
  const hattricks: Array<{
    player: string;
    club: string;
    opponent: string;
    score: string;
    goals: number;
    minutes: number[];
    competition: string;
    league: string | null;
    motm: string | null;
    week?: number;
    year?: number;
  }> = [];

  const roundWeeks = [
    DOMESTIC_CUP_PRELIM_WEEK,
    DOMESTIC_CUP_OPENING_WEEK,
    DOMESTIC_CUP_R16_WEEK,
    DOMESTIC_CUP_QF_WEEK,
    DOMESTIC_CUP_SF1_WEEK,
    DOMESTIC_CUP_SF2_WEEK,
    DOMESTIC_CUP_FINAL_WEEK,
  ];

  for (const wk of roundWeeks) {
    advanceDomesticCupWeek(
      state,
      liveCups,
      wk,
      season,
      rng,
      simulateMatch,
      undefined,
      undefined,
      hattricks,
      recoverInjuriesFn,
      onIconicGoal
    );
    flushRecoveryFn();
  }

  const finalized = finalizeDomesticCupsData(liveCups, state);
  return { ...finalized, hattricks };
}

// Re-export helpers to avoid unused warnings if callers need them
export { calculateReleaseClause, recalculatePlayerMarketValue };
export type { SeasonStats, Player };
