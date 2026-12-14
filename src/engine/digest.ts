import { computeGoldenBoyAndTots } from './awardsExtra';
import { computeBallonDorFromState } from './ballonDor';
import { getLeagueTier } from './constants';
import { computeSeasonPuskasAward } from './goalDocumentation';
import {
  careerWithSeason,
  competitionAvgRating,
  playerAvgRating,
  posSuffix,
} from './generator';
import { getFifaRankingRows } from './international';
import type {
  BallonDorResult,
  CareerLeaderEntry,
  ChampionsAwards,
  Club,
  GoldenBoyCandidate,
  HistoricalHattrickRecord,
  IconicGoalRecord,
  LeagueAwardBlock,
  LoanAgreementRecord,
  MatchesDatabase,
  Player,
  PromotionRelegationSummary,
  PuskasContender,
  RejectedTransferRecord,
  RepChangeEntry,
  RetirementReason,
  SeasonTransferEntry,
  SignificantInjuryEntry,
  StandingRow,
  StateFile,
  TeamOfTheSeasonXI,
  TrajectoryEntry,
  WorldHealthStats,
  YearbookDigest,
} from '../types/gcff';

function formatRetirementReasonLabel(reason?: RetirementReason): string {
  switch (reason) {
    case 'CAREER_ENDING_INJURY':
      return 'Career-Ending Injury';
    case 'EARLY_PHYSICAL_DECLINE':
      return 'Early Physical Decline';
    case 'LACK_OF_PLAYING_TIME':
      return 'Lack of Playing Time';
    case 'LOSS_OF_MOTIVATION':
      return 'Personal / Loss of Motivation';
    case 'VETERAN_LONGEVITY':
      return 'Veteran Longevity';
    case 'NATURAL_AGE':
    default:
      return 'Natural Retirement';
  }
}

export interface DigestExtraContext {
  retiredThisYear?: YearbookDigest['retiredThisYear'];
  internationalRetirements?: YearbookDigest['internationalRetirements'];
  totalNewgens?: number;
  preSeasonPredictions?: Record<string, Record<string, number>>;
  championsAwards?: ChampionsAwards | null;
  secondChampionsAwards?: ChampionsAwards | null;
  cupAwards?: { golden_boot: { name: string; club: string; g: number }; champion: string } | null;
  domesticCupAwards?: YearbookDigest['domesticCupAwards'];
  customCupAwards?: YearbookDigest['customCupAwards'];
  thisSeasonLoans?: LoanAgreementRecord[];
  promotionsRelegations?: Record<string, PromotionRelegationSummary>;
  worldHealth?: WorldHealthStats;
  repChanges?: RepChangeEntry[];
  ballonDor?: BallonDorResult | null;
  goldenBoy?: GoldenBoyCandidate[];
  worldTots?: TeamOfTheSeasonXI | null;
  leagueTots?: Record<string, TeamOfTheSeasonXI>;
  managerOfSeason?: YearbookDigest['managerOfSeason'];
  seasonMilestones?: YearbookDigest['seasonMilestones'];
  notableMatches?: YearbookDigest['notableMatches'];
  newRecords?: YearbookDigest['newRecords'];
  rejectedTransfers?: RejectedTransferRecord[];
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
  }>;
  championsHattricks?: Array<{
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
  }>;
  secondChampionsHattricks?: Array<{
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
  }>;
  puskas?: PuskasContender | null;
  puskasTop5?: PuskasContender[];
  iconicGoals?: IconicGoalRecord[];
  seasonHattricks?: HistoricalHattrickRecord[];
  facilityUpgrades?: YearbookDigest['facilityUpgrades'];
  facilityDowngrades?: YearbookDigest['facilityDowngrades'];
  abandonedFacilitiesCount?: YearbookDigest['abandonedFacilitiesCount'];
  boardActions?: YearbookDigest['boardActions'];
  managerChanges?: YearbookDigest['managerChanges'];
}

function computeStandingsFromMatches(matchesDb: MatchesDatabase): Record<string, { name: string; table: StandingRow[] }> {
  const out: Record<string, { name: string; table: StandingRow[] }> = {};
  for (const [lgCode, lgData] of Object.entries(matchesDb.leagues || {})) {
    const table: Record<string, Omit<StandingRow, 'pos' | 'club'>> = {};
    for (const week of lgData.weeks || []) {
      for (const m of week) {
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
    }
    const ranked = Object.entries(table).sort((a, b) => {
      if (b[1].Pts !== a[1].Pts) return b[1].Pts - a[1].Pts;
      const gdA = a[1].GF - a[1].GA;
      const gdB = b[1].GF - b[1].GA;
      if (gdB !== gdA) return gdB - gdA;
      return b[1].GF - a[1].GF;
    });
    out[lgCode] = {
      name: lgData.name,
      table: ranked.map(([club, st], idx) => ({ pos: idx + 1, club, ...st })),
    };
  }
  return out;
}

function computeStandingsFallback(state: StateFile): Record<string, { name: string; table: StandingRow[] }> {
  const out: Record<string, { name: string; table: StandingRow[] }> = {};
  const yearKey = String(state.meta.year);
  for (const [lgCode, lgInfo] of Object.entries(state.players || {})) {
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
    out[lgCode] = {
      name: lgInfo.name,
      table: clubs.map((club, idx) => ({
        pos: histMap[club]?.[yearKey] ?? idx + 1,
        club,
        P: 0,
        W: 0,
        D: 0,
        L: 0,
        GF: 0,
        GA: 0,
        Pts: 0,
      })),
    };
  }
  return out;
}

export function computePreSeasonPredictions(state: StateFile): Record<string, Record<string, number>> {
  const predictions: Record<string, Record<string, number>> = {};
  for (const [lgCode, lgInfo] of Object.entries(state.players || {})) {
    const strengths: Array<[string, number]> = [];
    for (const [cname, cinfo] of Object.entries(lgInfo.clubs || {})) {
      const players = cinfo.players || [];
      if (!players.length) continue;
      const avgOvr = players.reduce((s, p) => s + p.overall, 0) / players.length;
      const top11 = [...players].sort((a, b) => b.overall - a.overall).slice(0, 11);
      const top11Avg = top11.reduce((s, p) => s + p.overall, 0) / top11.length;
      const strength = avgOvr * 0.35 + top11Avg * 0.55 + (cinfo.reputation || 3.5) * 2.5;
      strengths.push([cname, strength]);
    }
    strengths.sort((a, b) => b[1] - a[1]);
    predictions[lgCode] = {};
    strengths.forEach(([cname], i) => {
      predictions[lgCode][cname] = i + 1;
    });
  }
  return predictions;
}

export function buildYearbookDigest(
  state: StateFile,
  matchesDb: MatchesDatabase | null = null,
  extra: DigestExtraContext = {}
): YearbookDigest {
  const season = state.meta.year;
  const isCupYear = season % 4 === 0;
  const isWorldCupYear = season % 4 === 2;
  const db = state.players || {};
  const retiredPlayers = state.retired_players || [];
  const clubHistories = state.club_histories || {};
  const history = state.history || [];

  const clubLeague: Record<string, string> = {};
  const clubLookup: Record<string, Club> = {};
  let activeCount = 0;

  const allActive: Array<{ club: string; league: string; player: Player }> = [];
  for (const [lgCode, lgInfo] of Object.entries(db)) {
    for (const [cname, cinfo] of Object.entries(lgInfo.clubs || {})) {
      clubLeague[cname] = lgCode;
      clubLookup[cname] = cinfo;
      for (const p of cinfo.players || []) {
        activeCount++;
        if ((p.season_stats?.apps || 0) > 0) {
          allActive.push({ club: cname, league: lgCode, player: p });
        }
      }
    }
  }

  const rawStandings = matchesDb && Object.keys(matchesDb.leagues || {}).length > 0
    ? computeStandingsFromMatches(matchesDb)
    : computeStandingsFallback(state);

  const standings: YearbookDigest['standings'] = {};
  for (const [lgCode, data] of Object.entries(rawStandings)) {
    standings[lgCode] = {
      name: data.name,
      tier: getLeagueTier(lgCode, db[lgCode]),
      table: data.table,
    };
  }

  const leaguePositions: Record<string, Record<string, number>> = {};
  for (const [lgCode, data] of Object.entries(standings)) {
    leaguePositions[lgCode] = {};
    for (const row of data.table) {
      leaguePositions[lgCode][row.club] = row.pos;
    }
  }

  const preSeasonPredictions = extra.preSeasonPredictions || computePreSeasonPredictions(state);

  // League awards
  const seasonGames: Record<string, number> = {};
  for (const [lgCode, lgInfo] of Object.entries(db)) {
    seasonGames[lgCode] = Math.max(1, (Object.keys(lgInfo.clubs || {}).length - 1) * 2);
  }

  const leagueAwards: Record<string, LeagueAwardBlock> = {};
  for (const lgCode of Object.keys(db)) {
    const leaguePlayers = allActive.filter(
      (e) => e.league === lgCode && (e.player.season_stats?.league?.apps || 0) > 0
    );
    if (!leaguePlayers.length) continue;

    const lStats = (e: { player: Player }) => e.player.season_stats.league;
    const goldenBoot = leaguePlayers.reduce((best, cur) => {
      const bs = lStats(best);
      const cs = lStats(cur);
      if (cs.goals !== bs.goals) return cs.goals > bs.goals ? cur : best;
      return cs.assists > bs.assists ? cur : best;
    });
    const gkPool = leaguePlayers.filter((e) => e.player.position === 'GK');
    const goldenGlove = gkPool.length
      ? gkPool.reduce((best, cur) =>
          (lStats(cur).clean_sheets || 0) > (lStats(best).clean_sheets || 0) ? cur : best
        )
      : null;
    const playmaker = leaguePlayers.reduce((best, cur) =>
      lStats(cur).assists > lStats(best).assists ? cur : best
    );

    const minApps = Math.max(5, Math.floor(seasonGames[lgCode] * 0.25));
    const qualified = leaguePlayers.filter((e) => lStats(e).apps >= minApps);
    const ratingPool = qualified.length ? qualified : leaguePlayers;
    const playerOfSeason = ratingPool.reduce((best, cur) =>
      competitionAvgRating(cur.player, 'league') > competitionAvgRating(best.player, 'league') ? cur : best
    );
    const youngPool = ratingPool.filter((e) => e.player.age <= 21);
    const youngPlayer = youngPool.length
      ? youngPool.reduce((best, cur) =>
          competitionAvgRating(cur.player, 'league') > competitionAvgRating(best.player, 'league') ? cur : best
        )
      : null;

    const top5 = [...qualified]
      .sort((a, b) => competitionAvgRating(b.player, 'league') - competitionAvgRating(a.player, 'league'))
      .slice(0, 5)
      .map((e) => ({
        name: e.player.name,
        club: e.club,
        pos: e.player.position,
        age: e.player.age,
        apps: lStats(e).apps,
        g: lStats(e).goals,
        a: lStats(e).assists,
        motm: lStats(e).motm,
        r: competitionAvgRating(e.player, 'league'),
      }));

    leagueAwards[lgCode] = {
      golden_boot: { name: goldenBoot.player.name, club: goldenBoot.club, g: lStats(goldenBoot).goals },
      golden_glove: goldenGlove
        ? { name: goldenGlove.player.name, club: goldenGlove.club, cs: lStats(goldenGlove).clean_sheets || 0 }
        : null,
      playmaker: { name: playmaker.player.name, club: playmaker.club, a: lStats(playmaker).assists },
      player_of_season: {
        name: playerOfSeason.player.name,
        club: playerOfSeason.club,
        r: competitionAvgRating(playerOfSeason.player, 'league'),
      },
      young_player: youngPlayer
        ? {
            name: youngPlayer.player.name,
            club: youngPlayer.club,
            age: youngPlayer.player.age,
            r: competitionAvgRating(youngPlayer.player, 'league'),
          }
        : null,
      top5_contenders: top5,
    };
  }

  // Champions Cup awards
  let championsAwards = extra.championsAwards ?? null;
  if (!championsAwards) {
    const champActive = allActive.filter((e) => (e.player.season_stats?.champions?.apps || 0) > 0);
    if (champActive.length) {
      const gbC = champActive.reduce((best, cur) => {
        const bs = best.player.season_stats.champions;
        const cs = cur.player.season_stats.champions;
        if (cs.goals !== bs.goals) return cs.goals > bs.goals ? cur : best;
        return cs.assists > bs.assists ? cur : best;
      });
      const mvpPool = champActive.filter((e) => e.player.season_stats.champions.apps >= 3);
      const mvp = mvpPool.length
        ? mvpPool.reduce((best, cur) =>
            competitionAvgRating(cur.player, 'champions') > competitionAvgRating(best.player, 'champions')
              ? cur
              : best
          )
        : null;
      const gkPool = champActive.filter((e) => e.player.position === 'GK');
      const ggC = gkPool.length
        ? gkPool.reduce((best, cur) =>
            (cur.player.season_stats.champions.clean_sheets || 0) >
            (best.player.season_stats.champions.clean_sheets || 0)
              ? cur
              : best
          )
        : null;
      championsAwards = {
        golden_boot: {
          name: gbC.player.name,
          club: gbC.club,
          g: gbC.player.season_stats.champions.goals,
        },
        mvp: mvp
          ? {
              name: mvp.player.name,
              club: mvp.club,
              r: competitionAvgRating(mvp.player, 'champions'),
            }
          : null,
        golden_glove: ggC
          ? {
              name: ggC.player.name,
              club: ggC.club,
              cs: ggC.player.season_stats.champions.clean_sheets || 0,
            }
          : null,
      };
    }
  }

  // Second Champions Cup awards
  let secondChampionsAwards = extra.secondChampionsAwards ?? null;
  if (!secondChampionsAwards) {
    const scActive = allActive.filter((e) => (e.player.season_stats?.second_champions?.apps || 0) > 0);
    if (scActive.length) {
      const gbSc = scActive.reduce((best, cur) => {
        const bs = best.player.season_stats.second_champions!;
        const cs = cur.player.season_stats.second_champions!;
        if (cs.goals !== bs.goals) return cs.goals > bs.goals ? cur : best;
        return cs.assists > bs.assists ? cur : best;
      });
      const mvpPool = scActive.filter((e) => (e.player.season_stats.second_champions?.apps || 0) >= 3);
      const mvpSc = mvpPool.length
        ? mvpPool.reduce((best, cur) =>
            competitionAvgRating(cur.player, 'second_champions') >
            competitionAvgRating(best.player, 'second_champions')
              ? cur
              : best
          )
        : null;
      const gkPoolSc = scActive.filter((e) => e.player.position === 'GK');
      const ggSc = gkPoolSc.length
        ? gkPoolSc.reduce((best, cur) =>
            (cur.player.season_stats.second_champions?.clean_sheets || 0) >
            (best.player.season_stats.second_champions?.clean_sheets || 0)
              ? cur
              : best
          )
        : null;
      secondChampionsAwards = {
        golden_boot: {
          name: gbSc.player.name,
          club: gbSc.club,
          g: gbSc.player.season_stats.second_champions!.goals,
        },
        mvp: mvpSc
          ? {
              name: mvpSc.player.name,
              club: mvpSc.club,
              r: competitionAvgRating(mvpSc.player, 'second_champions'),
            }
          : null,
        golden_glove: ggSc
          ? {
              name: ggSc.player.name,
              club: ggSc.club,
              cs: ggSc.player.season_stats.second_champions?.clean_sheets || 0,
            }
          : null,
      };
    }
  }

  const rawPromotionsRelegations =
    extra.promotionsRelegations ?? history.find((h) => h.year === season)?.promotions_relegations;
  const promotionsRelegations =
    rawPromotionsRelegations && Object.keys(rawPromotionsRelegations).length > 0
      ? rawPromotionsRelegations
      : undefined;

  // Cup awards
  let cupAwards = extra.cupAwards ?? null;
  if (!cupAwards && isCupYear && matchesDb?.cup) {
    const cupCandidates = allActive.filter((e) => (e.player.season_stats?.cup?.apps || 0) > 0);
    if (cupCandidates.length) {
      const gb = cupCandidates.reduce((best, cur) => {
        const bs = best.player.season_stats.cup;
        const cs = cur.player.season_stats.cup;
        if (cs.goals !== bs.goals) return cs.goals > bs.goals ? cur : best;
        return cs.assists > bs.assists ? cur : best;
      });
      cupAwards = {
        golden_boot: { name: gb.player.name, club: gb.club, g: gb.player.season_stats.cup.goals },
        champion: matchesDb.cup.champion,
      };
    }
  }

  let domesticCupAwards = extra.domesticCupAwards;
  if (!domesticCupAwards && matchesDb?.domestic_cups && Object.keys(matchesDb.domestic_cups).length > 0) {
    domesticCupAwards = {};
    for (const [cid, ddata] of Object.entries(matchesDb.domestic_cups)) {
      if (!ddata.champion || ddata.champion === 'TBD') continue;
      domesticCupAwards[cid] = {
        name: ddata.name,
        shortName: ddata.shortName,
        tier1Code: ddata.tier1Code,
        country: ddata.country,
        champion: ddata.champion,
        runner_up: ddata.runner_up,
        golden_boot: ddata.golden_boot,
        mvp: ddata.mvp,
        golden_glove: ddata.golden_glove,
        color: ddata.color,
      };
    }
    if (!Object.keys(domesticCupAwards).length) domesticCupAwards = undefined;
  }

  let customCupAwards = extra.customCupAwards;
  if (!customCupAwards && matchesDb?.custom_cups && Object.keys(matchesDb.custom_cups).length > 0) {
    customCupAwards = {};
    for (const [cid, cdata] of Object.entries(matchesDb.custom_cups)) {
      customCupAwards[cid] = {
        name: cdata.name,
        shortName: cdata.shortName,
        champion: cdata.champion,
        runner_up: cdata.runner_up,
        golden_boot: cdata.golden_boot,
        mvp: cdata.mvp,
        color: cdata.color,
      };
    }
  }

  const globalBootEntry = allActive.length
    ? allActive.reduce((best, cur) =>
        cur.player.season_stats.goals > best.player.season_stats.goals ? cur : best
      )
    : null;
  const globalBoot = globalBootEntry
    ? {
        name: globalBootEntry.player.name,
        club: globalBootEntry.club,
        league: globalBootEntry.league,
        goals: globalBootEntry.player.season_stats.goals,
        assists: globalBootEntry.player.season_stats.assists,
      }
    : null;

  // Manager of season fallback
  let managerOfSeason = extra.managerOfSeason ?? null;
  if (!managerOfSeason) {
    for (const [lg, data] of Object.entries(standings)) {
      const preds = preSeasonPredictions[lg] || {};
      for (const row of data.table) {
        const ppos = preds[row.club] || 0;
        if (!ppos) continue;
        const delta = ppos - row.pos;
        if (!managerOfSeason || delta > managerOfSeason.delta) {
          const mgr = db[lg]?.clubs[row.club]?.manager;
          managerOfSeason = {
            league: lg,
            club: row.club,
            delta,
            predicted: ppos,
            actual: row.pos,
            manager: mgr?.name || 'Unknown',
            style: mgr?.preferred_style || '?',
          };
        }
      }
    }
  }

  const topScorers = [...allActive]
    .sort((a, b) => b.player.season_stats.goals - a.player.season_stats.goals)
    .slice(0, 10)
    .map((e) => ({
      name: e.player.name,
      club: e.club,
      league: e.league,
      goals: e.player.season_stats.goals,
      xg: Math.round((e.player.season_stats.xg || 0) * 10) / 10,
      assists: e.player.season_stats.assists,
      avg: playerAvgRating(e.player),
    }));

  const clinicalFinishers = allActive
    .filter((e) => e.player.season_stats.goals >= 8 && (e.player.season_stats.xg || 0) > 0)
    .sort(
      (a, b) =>
        b.player.season_stats.goals -
        (b.player.season_stats.xg || 0) -
        (a.player.season_stats.goals - (a.player.season_stats.xg || 0))
    )
    .slice(0, 10)
    .map((e) => {
      const xg = e.player.season_stats.xg || 0;
      const g = e.player.season_stats.goals;
      return {
        name: e.player.name,
        club: e.club,
        league: e.league,
        goals: g,
        xg: Math.round(xg * 10) / 10,
        diff: Math.round((g - xg) * 10) / 10,
      };
    });

  // Morale board
  const moraleBoard: Array<{ morale: number; club: string; league: string }> = [];
  for (const [lgCode, lgInfo] of Object.entries(db)) {
    for (const [cname, cinfo] of Object.entries(lgInfo.clubs || {})) {
      moraleBoard.push({ morale: cinfo.morale ?? 75.0, club: cname, league: lgCode });
    }
  }
  moraleBoard.sort((a, b) => b.morale - a.morale);

  // This season transfers
  const thisSeasonTransfers: SeasonTransferEntry[] = [];
  for (const [lgCode, lgInfo] of Object.entries(db)) {
    for (const [cname, cinfo] of Object.entries(lgInfo.clubs || {})) {
      for (const p of cinfo.players || []) {
        for (const t of p.career_stats?.transfers || []) {
          if (t.season === season) {
            thisSeasonTransfers.push({
              ...t,
              player_name: p.name,
              player_pos: p.position,
              current_club: cname,
              current_league: lgCode,
              career_bdor_wins_now: p.career_stats?.ballon_dor_wins || 0,
            });
          }
        }
      }
    }
  }
  for (const fa of state.free_agents || []) {
    for (const t of fa.career_stats?.transfers || []) {
      if (t.season === season) {
        thisSeasonTransfers.push({
          ...t,
          player_name: fa.name,
          player_pos: fa.position,
          current_club: 'Free Agency',
          current_league: 'FA',
          career_bdor_wins_now: fa.career_stats?.ballon_dor_wins || 0,
        });
      }
    }
  }
  const signedTransfers = thisSeasonTransfers.filter((t) => t.to !== 'Free Agency' && t.kind !== 'release');
  const richestPool = signedTransfers.length ? signedTransfers : thisSeasonTransfers;
  const richestMove = richestPool.length
    ? richestPool.reduce((best, cur) =>
        (cur.market_value_at_transfer || 0) > (best.market_value_at_transfer || 0) ? cur : best
      )
    : null;

  // This season loans (collected from active loan spells + extra context)
  const loanMap = new Map<string, LoanAgreementRecord>();
  for (const ls of extra.thisSeasonLoans || state.live_season?.seasonLoans || []) {
    loanMap.set(ls.id, ls);
  }
  for (const lgInfo of Object.values(db)) {
    for (const cinfo of Object.values(lgInfo.clubs || {})) {
      for (const p of cinfo.players || []) {
        for (const ls of p.career_stats?.loan_spells || []) {
          if (ls.season === season && !loanMap.has(ls.id)) {
            loanMap.set(ls.id, ls);
          }
        }
      }
    }
  }
  const thisSeasonLoans = Array.from(loanMap.values());

  // Significant injuries
  const significantInjuries: SignificantInjuryEntry[] = [];
  for (const [lgCode, lgInfo] of Object.entries(db)) {
    for (const [cname, cinfo] of Object.entries(lgInfo.clubs || {})) {
      for (const p of cinfo.players || []) {
        for (const entry of p.season_stats?.injury_log || []) {
          const weeks = entry.weeks || 0;
          if (entry.career_ending || (weeks >= 4 && (p.overall >= 82 || weeks >= 6))) {
            significantInjuries.push({
              name: p.name,
              club: cname,
              league: lgCode,
              overall: p.overall,
              position: p.position,
              age: p.age,
              weeks_out: weeks,
              competition: entry.competition || '?',
              ...(entry.career_ending ? { career_ending: true, diagnosis: entry.diagnosis } : {}),
            });
          }
        }
      }
    }
  }
  significantInjuries.sort(
    (a, b) =>
      Number(Boolean(b.career_ending)) - Number(Boolean(a.career_ending)) ||
      b.weeks_out - a.weeks_out ||
      b.overall - a.overall
  );

  // Trajectories
  const trajectoryClimbers: TrajectoryEntry[] = [];
  const trajectoryFallers: TrajectoryEntry[] = [];
  for (const [lgCode, data] of Object.entries(standings)) {
    for (const row of data.table) {
      const hist = clubHistories[lgCode]?.[row.club] || {};
      const prevYears = Object.entries(hist)
        .filter(([k]) => Number(k) < season)
        .map(([, v]) => v);
      if (!prevYears.length) continue;
      const bestBefore = Math.min(...prevYears);
      const worstBefore = Math.max(...prevYears);
      if (worstBefore >= 8 && row.pos <= 5) {
        trajectoryClimbers.push({
          club: row.club,
          league: lgCode,
          current: row.pos,
          past_worst: worstBefore,
          past_years: prevYears,
        });
      }
      if (bestBefore <= 4 && row.pos >= 10) {
        trajectoryFallers.push({
          club: row.club,
          league: lgCode,
          current: row.pos,
          past_best: bestBefore,
          past_years: prevYears,
        });
      }
    }
  }
  trajectoryClimbers.sort((a, b) => (b.past_worst! - b.current) - (a.past_worst! - a.current));
  trajectoryFallers.sort((a, b) => (b.current - b.past_best!) - (a.current - a.past_best!));

  // All-time career leaders (active + retired, including current season)
  const allLeaders: CareerLeaderEntry[] = [];
  for (const [lgCode, lgInfo] of Object.entries(db)) {
    for (const [cname, cinfo] of Object.entries(lgInfo.clubs || {})) {
      for (const p of cinfo.players || []) {
        allLeaders.push({
          name: p.name,
          status: 'active',
          age: p.age,
          club: cname,
          league: lgCode,
          position: p.position,
          career: careerWithSeason(p),
        });
      }
    }
  }
  for (const rp of retiredPlayers) {
    allLeaders.push({
      name: rp.name,
      status: 'retired',
      age: rp.age_at_retirement,
      club: rp.club_at_retirement,
      league: rp.league_at_retirement,
      position: rp.position,
      retired_year: rp.retired_year,
      career: rp.career_stats,
    });
  }

  const pickLeaderboard = (keyFn: (p: CareerLeaderEntry) => number, topN = 10) =>
    [...allLeaders]
      .sort((a, b) => keyFn(b) - keyFn(a))
      .filter((p) => keyFn(p) > 0)
      .slice(0, topN);

  const leaderboards = {
    goals: pickLeaderboard((p) => p.career?.goals || 0),
    apps: pickLeaderboard((p) => p.career?.apps || 0),
    assists: pickLeaderboard((p) => p.career?.assists || 0),
    motm: pickLeaderboard((p) => p.career?.motm || 0),
    clean_sheets: pickLeaderboard((p) => p.career?.clean_sheets || 0),
    xg: pickLeaderboard((p) => p.career?.xg || 0),
    ballon_dor: pickLeaderboard((p) => p.career?.ballon_dor_wins || 0),
  };

  // Trophy cabinet
  const trophyCabinet: YearbookDigest['trophyCabinet'] = [];
  for (const [lgCode, lgInfo] of Object.entries(db)) {
    for (const [cname, cinfo] of Object.entries(lgInfo.clubs || {})) {
      const t = cinfo.trophies;
      if (!t) continue;
      const customCupsCount = Object.values(t.custom_cups_titles || {}).reduce((s, v) => s + (v || 0), 0);
      const t2Titles = t.tier2_titles || 0;
      const secChampTitles = t.second_champions_cup_titles || 0;
      const domesticCupTitles = t.domestic_cup_titles || 0;
      const total =
        (t.league_titles || 0) +
        t2Titles +
        (t.champions_cup_titles || 0) +
        secChampTitles +
        (t.cwc_titles || 0) +
        domesticCupTitles +
        customCupsCount;
      if (total > 0) {
        trophyCabinet.push({
          club: cname,
          league: lgCode,
          league_titles: t.league_titles || 0,
          tier2_titles: t2Titles,
          champions: t.champions_cup_titles || 0,
          champions_finals: t.champions_cup_finals || 0,
          second_champions: secChampTitles,
          cwc: t.cwc_titles || 0,
          domestic_cups: domesticCupTitles,
          custom_cups: customCupsCount,
          total,
        });
      }
    }
  }
  trophyCabinet.sort((a, b) => b.total - a.total || b.champions - a.champions || b.league_titles - a.league_titles);

  // Twilight players (34+)
  const twilightPlayers: YearbookDigest['twilightPlayers'] = [];
  for (const [lgCode, lgInfo] of Object.entries(db)) {
    for (const [cname, cinfo] of Object.entries(lgInfo.clubs || {})) {
      for (const p of cinfo.players || []) {
        if (p.age >= 34) {
          const cw = careerWithSeason(p);
          twilightPlayers.push({
            name: p.name,
            age: p.age,
            club: cname,
            league: lgCode,
            overall: p.overall,
            position: p.position,
            career_apps: cw.apps || 0,
            career_goals: cw.goals || 0,
            career_assists: cw.assists || 0,
            career_seasons: cw.seasons || 0,
            career_motm: cw.motm || 0,
          });
        }
      }
    }
  }
  twilightPlayers.sort((a, b) => b.age - a.age || b.career_apps - a.career_apps);

  // Retired Ballon d'Or winners
  const bdorWinnerNames = new Set(history.map((h) => h.ballon_dor).filter(Boolean) as string[]);
  const retiredBdorWinners = retiredPlayers
    .filter((rp) => bdorWinnerNames.has(rp.name))
    .sort((a, b) => (b.career_stats?.ballon_dor_wins || 0) - (a.career_stats?.ballon_dor_wins || 0));

  const retiredThisYear = extra.retiredThisYear ?? [];
  const internationalRetirements = extra.internationalRetirements ?? [];
  const totalNewgens = extra.totalNewgens ?? 0;
  let ballonDor = extra.ballonDor ?? null;
  if ((!ballonDor || !ballonDor.top_100 || ballonDor.top_100.length <= 10) && allActive.length > 0) {
    const hydrated = computeBallonDorFromState(
      state,
      matchesDb,
      ballonDor?.num_coaches || 500,
      state.meta?.seed ?? season * 7919,
      ballonDor?.top_10
    );
    if (hydrated) ballonDor = hydrated;
  }
  let goldenBoy = extra.goldenBoy;
  let worldTots = extra.worldTots;
  let leagueTots = extra.leagueTots;
  if ((!goldenBoy || !worldTots || !leagueTots) && allActive.length > 0) {
    const extraAw = computeGoldenBoyAndTots(state, matchesDb);
    goldenBoy = goldenBoy ?? extraAw.goldenBoy;
    worldTots = worldTots ?? extraAw.worldTots;
    leagueTots = leagueTots ?? extraAw.leagueTots;
  }
  const newRecords = extra.newRecords ?? [];
  const notableMatches = extra.notableMatches ?? [];
  const seasonMilestones = extra.seasonMilestones ?? [];

  const worldCupSummary = matchesDb?.world_cup
    ? {
        champion: matchesDb.world_cup.champion,
        runner_up: matchesDb.world_cup.runner_up,
        third_place: matchesDb.world_cup.third_place,
        fourth_place: matchesDb.world_cup.fourth_place,
        awards: matchesDb.world_cup.awards,
      }
    : null;

  const nationsLeagueSummary = matchesDb?.nations_league
    ? {
        cycleId: matchesDb.nations_league.cycleId,
        phase: matchesDb.nations_league.phase,
        champion: matchesDb.nations_league.champion ?? null,
        runner_up: matchesDb.nations_league.runner_up ?? null,
        promoted: matchesDb.nations_league.promoted,
        relegated: matchesDb.nations_league.relegated,
        awards: matchesDb.nations_league.awards ?? null,
      }
    : null;

  const alloverLeagueSummary = matchesDb?.allover_league
    ? {
        cycleId: matchesDb.allover_league.cycleId,
        phase: matchesDb.allover_league.phase,
        champion: matchesDb.allover_league.champion ?? null,
        runner_up: matchesDb.allover_league.runner_up ?? null,
        awards: matchesDb.allover_league.awards ?? null,
      }
    : null;

  const fifaRankings = getFifaRankingRows(state);

  // Build Headlines
  const headlines: string[] = [];
  const champCup = matchesDb?.champions_cup;
  if (champCup?.champion) {
    const chWinner = champCup.champion;
    const chRunner = champCup.runner_up;
    const wLg = clubLeague[chWinner];
    const wLgPos = leaguePositions[wLg]?.[chWinner];
    if (wLgPos === 1) {
      headlines.push(
        `CONTINENTAL DOUBLE — ${chWinner} won the ${season} Champions Cup after already clinching the ${wLg} title. The best team in world football just proved it twice.`
      );
    } else if (wLg && wLgPos) {
      headlines.push(
        `KINGS OF EUROPE — ${chWinner} (${wLg}, ${wLgPos}${posSuffix(wLgPos)} in league) won the ${season} Champions Cup, beating ${chRunner} in the final.`
      );
    }
    if (chRunner) {
      const rLg = clubLeague[chRunner];
      const rPos = leaguePositions[rLg]?.[chRunner];
      if (rPos && rPos > 1) {
        headlines.push(
          `CINDERELLA STORY — ${chRunner} (${rLg}, ${rPos}${posSuffix(rPos)} in league) stormed to the Champions Cup final as a Pot 2 wildcard before falling to ${chWinner}.`
        );
      }
    }
  }
  const secChampCup = matchesDb?.second_champions_cup;
  if (secChampCup?.champion) {
    const scWinner = secChampCup.champion;
    const scRunner = secChampCup.runner_up;
    const swLg = clubLeague[scWinner];
    headlines.push(
      `SECOND CHAMPIONS CUP — ${scWinner}${swLg ? ` (${swLg})` : ''} lifted the ${season} Second Champions Cup${scRunner ? `, defeating ${scRunner} in the final` : ''}.`
    );
  }

  if (promotionsRelegations) {
    const promoHighlights = Object.values(promotionsRelegations)
      .slice(0, 3)
      .map((pr) => {
        const up = pr.promoted.map((p) => p.club).join(', ');
        const down = pr.relegated.map((r) => r.club).join(', ');
        return `${pr.tier1}/${pr.tier2}: ↑ ${up} | ↓ ${down}`;
      });
    if (promoHighlights.length) {
      headlines.push(`PROMOTION & RELEGATION — ${promoHighlights.join(' · ')}.`);
    }
  }
  for (const [, data] of Object.entries(standings)) {
    const t = data.table;
    if (t.length >= 2 && t[0].Pts > 0) {
      const gap = t[0].Pts - t[1].Pts;
      if (gap <= 2) {
        headlines.push(
          `DOWN TO THE WIRE — ${t[0].club} held off ${t[1].club} by just ${gap} point${gap !== 1 ? 's' : ''} to win the ${data.name}. Final tally: ${t[0].Pts} to ${t[1].Pts}.`
        );
      }
    }
  }
  for (const [, data] of Object.entries(standings)) {
    const t = data.table;
    if (t.length >= 2 && t[0].Pts > 0) {
      const gap = t[0].Pts - t[1].Pts;
      if (gap >= 7) {
        headlines.push(
          `TOTAL DOMINANCE — ${t[0].club} ran away with the ${data.name}, finishing ${gap} points clear of ${t[1].club}.`
        );
        break;
      }
    }
  }

  for (const tc of trajectoryClimbers.slice(0, 2)) {
    headlines.push(
      `FAIRY TALE — ${tc.club} (${tc.league}) finished ${tc.current}${posSuffix(tc.current)} after previously sitting as low as ${tc.past_worst}${posSuffix(tc.past_worst!)}. What a turnaround.`
    );
  }
  for (const tf of trajectoryFallers.slice(0, 2)) {
    headlines.push(
      `FALL FROM GRACE — ${tf.club} (${tf.league}) once finished as high as ${tf.past_best}${posSuffix(tf.past_best!)}; this season they slumped to ${tf.current}${posSuffix(tf.current)}.`
    );
  }

  let worstOverall: { lg: string; pts: number; lname: string; club: string; w: number; d: number; l: number } | null = null;
  for (const [lgCode, data] of Object.entries(standings)) {
    if (data.table.length) {
      const bottom = data.table[data.table.length - 1];
      if (bottom.P > 0 && (!worstOverall || bottom.Pts < worstOverall.pts)) {
        worstOverall = {
          lg: lgCode,
          pts: bottom.Pts,
          lname: data.name,
          club: bottom.club,
          w: bottom.W,
          d: bottom.D,
          l: bottom.L,
        };
      }
    }
  }
  if (worstOverall) {
    headlines.push(
      `A SEASON TO FORGET — ${worstOverall.club} finished bottom of the ${worstOverall.lname} with just ${worstOverall.pts} point${worstOverall.pts !== 1 ? 's' : ''} (${worstOverall.w}W ${worstOverall.d}D ${worstOverall.l}L). The rebuild starts now.`
    );
  }

  const youngStars = allActive.filter((e) => e.player.age <= 21 && e.player.season_stats.apps >= 15);
  if (youngStars.length) {
    const star = youngStars.reduce((best, cur) =>
      playerAvgRating(cur.player) > playerAvgRating(best.player) ? cur : best
    );
    headlines.push(
      `BREAKOUT STAR — ${star.player.name} (${star.player.age}yo, ${star.player.position}, ${star.club} in the ${star.league}) averaged ${playerAvgRating(star.player)} across ${star.player.season_stats.apps} matches. Remember the name.`
    );
  }

  const allHts = [
    ...(extra.allHattricks || []),
    ...(extra.championsHattricks || []),
    ...(extra.secondChampionsHattricks || []),
  ];
  if (allHts.length) {
    const bestHt = [...allHts].sort(
      (a, b) => b.goals - a.goals || Math.min(...a.minutes) - Math.min(...b.minutes)
    )[0];
    const goalWord =
      ({ 3: 'a hat-trick', 4: 'a poker', 5: 'a double hat-trick' } as Record<number, string>)[bestHt.goals] ||
      `${bestHt.goals} goals`;
    headlines.push(
      `GOAL MACHINE — ${bestHt.player} of ${bestHt.club} scored ${goalWord} against ${bestHt.opponent} in the ${bestHt.competition}, final score ${bestHt.score}.`
    );
  }

  if (globalBoot && globalBoot.goals > 0) {
    headlines.push(
      `GOLDEN BOOT — ${globalBoot.name} of ${globalBoot.club} (${globalBoot.league}) finishes the season with ${globalBoot.goals} goals and ${globalBoot.assists} assists.`
    );
  }
  if (championsAwards?.golden_boot) {
    const cb = championsAwards.golden_boot;
    headlines.push(
      `CHAMPIONS CUP GOLDEN BOOT — ${cb.name} (${cb.club}) tops the continental scoring charts with ${cb.g} goals.`
    );
  }
  if (ballonDor && ballonDor.top_10.length) {
    const p1 = ballonDor.top_10[0];
    const runner = ballonDor.top_10[1];
    let line = `BALLON D'OR — ${p1.name} (${p1.club}, ${p1.league}) wins with ${p1.votes} points from the ${ballonDor.num_coaches}-coach vote (${p1.vote_pct}% of maximum).`;
    if (runner) {
      line += ` ${runner.name} of ${runner.club} was second with ${runner.votes} pts.`;
    }
    headlines.push(line);
  }
  const careerEndingInjuries = significantInjuries.filter((inj) => inj.career_ending);
  if (careerEndingInjuries.length) {
    for (const cei of careerEndingInjuries.slice(0, 2)) {
      headlines.push(
        `CAREER OVER — ${cei.name} (${cei.club}, ${cei.age}yo, OVR ${cei.overall}) suffered a ${cei.diagnosis || 'catastrophic injury'} in ${cei.competition}, forcing retirement at the end of the season.`
      );
    }
  } else if (significantInjuries.length && significantInjuries[0].weeks_out >= 6) {
    const wi = significantInjuries[0];
    headlines.push(
      `CROCKED — ${wi.name} (${wi.club}, OVR ${wi.overall}) was ruled out for ${wi.weeks_out} weeks with injury during the ${wi.competition}.`
    );
  }
  if (notableMatches.length) {
    const biggest = [...notableMatches].sort((a, b) => b.margin - a.margin)[0];
    if (biggest.margin >= 5) {
      headlines.push(
        `STATEMENT WIN — ${biggest.home} obliterated ${biggest.away} ${biggest.score} in the ${biggest.league}. A ${biggest.margin}-goal humiliation.`
      );
    }
  }
  if (newRecords.length) {
    const r = newRecords[0];
    const extraTxt = r.player ? ` by ${r.player}` : r.team ? ` by ${r.team}` : '';
    headlines.push(
      `HISTORY MADE — ${newRecords.length} record${newRecords.length !== 1 ? 's' : ''} fell this season, including ${r.record.replace(/_/g, ' ')}${extraTxt}.`
    );
  }
  if (totalNewgens >= 10) {
    headlines.push(
      `NEW BLOOD — ${totalNewgens} young players entered the world this season. The next generation is already knocking on the door.`
    );
  }
  if (retiredThisYear.length) {
    const topRetirees = [...retiredThisYear].sort((a, b) => b.career_goals - a.career_goals).slice(0, 3);
    const names = topRetirees.map((r) => `${r.name} (${r.club}, ${r.career_goals} career goals)`);
    if (retiredThisYear.length === 1) {
      const r = retiredThisYear[0];
      headlines.push(
        `END OF AN ERA — ${r.name} of ${r.club} retires at age ${r.age} after ${r.career_seasons} seasons, ${r.career_apps} appearances, and ${r.career_goals} goals.`
      );
    } else if (names.length >= 2) {
      headlines.push(
        `END OF AN ERA — ${retiredThisYear.length} players hung up the boots this season, led by ${names.slice(0, -1).join(', ')}, and ${names[names.length - 1]}.`
      );
    }
    const shockEarly = retiredThisYear
      .filter((r) => r.age < 33 && r.overall >= 74)
      .sort((a, b) => b.overall - a.overall)[0];
    if (shockEarly) {
      const reasonTxt =
        shockEarly.retirement_reason === 'CAREER_ENDING_INJURY'
          ? `following a career-ending injury (${shockEarly.retirement_detail || 'medical retirement'})`
          : `due to ${formatRetirementReasonLabel(shockEarly.retirement_reason).toLowerCase()}`;
      headlines.push(
        `SHOCK EXIT — ${shockEarly.name} (${shockEarly.club}) stunned football by retiring at just ${shockEarly.age} years old (${shockEarly.overall} OVR) ${reasonTxt}.`
      );
    }
    const ironVet = retiredThisYear
      .filter((r) => r.age >= 39)
      .sort((a, b) => b.age - a.age || b.career_apps - a.career_apps)[0];
    if (ironVet) {
      headlines.push(
        `AGELESS ICON — ${ironVet.name} (${ironVet.club}) finally retired at age ${ironVet.age} after ${ironVet.career_apps} career appearances.`
      );
    }
  }
  for (const rb of retiredBdorWinners.filter((r) => r.retired_year === season)) {
    headlines.push(
      `LEGEND HANGS UP — ${rb.name} retires with ${rb.career_stats.ballon_dor_wins || 0}× Ballon d'Or, ${rb.career_stats.goals} career goals, and ${rb.career_stats.apps} appearances.`
    );
  }
  if (twilightPlayers.length) {
    const topThree = twilightPlayers.slice(0, 3);
    const names = topThree.map((p) => `${p.name} (${p.club}, ${p.age}yo, OVR ${p.overall})`);
    if (names.length === 1) {
      headlines.push(`ONE MORE SEASON — ${names[0]} enters what could be the final year of a storied career.`);
    } else if (names.length === 2) {
      headlines.push(`ONE MORE SEASON — ${names[0]} and ${names[1]} approach the final years of their careers.`);
    } else {
      headlines.push(
        `ONE MORE SEASON — ${names[0]}, ${names[1]}, and ${names[2]} are among those approaching the end of their careers.`
      );
    }
  }

  if (worldCupSummary) {
    const gb = worldCupSummary.awards.golden_ball;
    const boot = worldCupSummary.awards.golden_boot;
    let wcLine = `WORLD CHAMPIONS — ${worldCupSummary.champion} lifted the ${season} World Cup, defeating ${worldCupSummary.runner_up} in the final (${worldCupSummary.third_place} took 3rd).`;
    if (gb) wcLine += ` Golden Ball: ${gb.name} (${gb.nation}).`;
    if (boot) wcLine += ` Golden Boot: ${boot.name} (${boot.g}G).`;
    headlines.unshift(wcLine);
  }
  if (nationsLeagueSummary?.phase === 'YEAR_2_FINALS' && nationsLeagueSummary.champion) {
    const mvp = nationsLeagueSummary.awards?.mvp;
    const promo = nationsLeagueSummary.promoted?.join(', ');
    const rel = nationsLeagueSummary.relegated?.join(', ');
    headlines.push(
      `EUROPEAN NATIONS LEAGUE — ${nationsLeagueSummary.champion} beat ${nationsLeagueSummary.runner_up} to win the ${nationsLeagueSummary.cycleId} title.${mvp ? ` MVP: ${mvp.name} (${mvp.nation}).` : ''}${promo ? ` Promoted to League A: ${promo}; Relegated: ${rel}.` : ''}`
    );
  }
  if (alloverLeagueSummary?.phase === 'YEAR_2_FINALS' && alloverLeagueSummary.champion) {
    const mvp = alloverLeagueSummary.awards?.mvp;
    headlines.push(
      `ALLOVER WORLD LEAGUE — ${alloverLeagueSummary.champion} defeated ${alloverLeagueSummary.runner_up} to claim the ${alloverLeagueSummary.cycleId} crown.${mvp ? ` MVP: ${mvp.name} (${mvp.nation}).` : ''}`
    );
  }
  if (internationalRetirements.length) {
    const topIntlRet = internationalRetirements.slice(0, 2);
    const desc = topIntlRet.map((r) => `${r.name} (${r.nation}, ${r.caps} caps)`).join(' and ');
    headlines.push(
      `INTERNATIONAL FAREWELL — ${desc} stepped away from international duty at age ${topIntlRet[0].age} to extend club careers.`
    );
  }

  if (extra.facilityUpgrades?.length) {
    const bigUpg = [...extra.facilityUpgrades].sort((a, b) => b.costM - a.costM)[0];
    headlines.push(
      `BOARD INVESTMENT — ${bigUpg.club} (${bigUpg.league}) unveiled a $${bigUpg.costM}M ${bigUpg.facility} upgrade, headline of ${extra.facilityUpgrades.length} club infrastructure projects this year.`
    );
  }

  if (goldenBoy?.length) {
    const gbWinner = goldenBoy[0];
    headlines.push(
      `GOLDEN BOY (${season}) — ${gbWinner.name} (${gbWinner.age}yo ${gbWinner.position}, ${gbWinner.club}) claimed World U21 Player of the Year (${gbWinner.avg_rating.toFixed(2)} avg, ${gbWinner.goals}G/${gbWinner.assists}A).`
    );
  }

  // Highlight sharpest derby thrillers from league season
  if (matchesDb?.leagues) {
    const derbyCandidates: Array<{ label: string; score: string; h: string; a: string; goals: number; intensity: number }> = [];
    for (const lgObj of Object.values(matchesDb.leagues)) {
      for (const wk of lgObj.weeks || []) {
        for (const m of wk) {
          if (m.isDerby && m.rivalryLabel) {
            derbyCandidates.push({
              label: m.rivalryLabel,
              score: m.sc,
              h: m.h,
              a: m.a,
              goals: m.hg + m.ag,
              intensity: m.rivalryIntensity ?? 80,
            });
          }
        }
      }
    }
    derbyCandidates.sort((a, b) => b.goals * 5 + b.intensity - (a.goals * 5 + a.intensity));
    if (derbyCandidates[0]) {
      const topD = derbyCandidates[0];
      headlines.push(
        `DERBY FIREWORKS — ${topD.h} ${topD.score} ${topD.a} in a fierce ${topD.label} clash.`
      );
    }
  }

  const computedPuskas =
    extra.puskas !== undefined || extra.puskasTop5 !== undefined
      ? { winner: extra.puskas ?? null, top5: extra.puskasTop5 ?? [] }
      : matchesDb
        ? computeSeasonPuskasAward(state, matchesDb)
        : { winner: null, top5: [] };

  const puskasWinner = computedPuskas.winner;
  const puskasTop5 = computedPuskas.top5;
  const seasonIconicGoals =
    extra.iconicGoals ??
    (state.iconic_goals || []).filter((g) => g.season === season);
  const seasonHattricks: HistoricalHattrickRecord[] =
    extra.seasonHattricks ??
    [
      ...(extra.allHattricks || []),
      ...(extra.championsHattricks || []),
      ...(extra.secondChampionsHattricks || []),
    ].map((h, i) => ({
      id: `ht_${season}_${h.week ?? 0}_${i}_${h.player.replace(/\s+/g, '_')}`,
      year: h.year ?? season,
      week: h.week,
      player: h.player,
      club: h.club,
      opponent: h.opponent,
      score: h.score,
      goals: h.goals,
      minutes: h.minutes,
      competition: h.competition,
      league: h.league,
      motm: h.motm,
    }));

  if (puskasWinner) {
    headlines.push(
      `PUSKÁS AWARD (${season}) — ${puskasWinner.playerName} (${puskasWinner.club}) won Goal of the Year for a ${puskasWinner.goalType} vs ${puskasWinner.opponent} (${puskasWinner.minute}', ${puskasWinner.competition}${puskasWinner.week ? ` · Wk ${puskasWinner.week}` : ''}).`
    );
  }
  if (seasonIconicGoals.length > 0) {
    const topIcon = [...seasonIconicGoals].sort((a, b) => b.puskasScore - a.puskasScore)[0];
    headlines.push(
      `FOLKLORE MOMENT — ${topIcon.scorerName} (${topIcon.scorerClub}) etched a legendary ${topIcon.goalType} against ${topIcon.opponent} in ${topIcon.competition} (${topIcon.minute}', ${topIcon.scoreline}).`
    );
  }

  return {
    year: season,
    isCupYear,
    isWorldCupYear,
    hasMatchesDb: Boolean(matchesDb),
    activeCount,
    retiredTotalCount: retiredPlayers.length,
    retiredThisYear,
    internationalRetirements,
    totalNewgens,
    standings,
    preSeasonPredictions,
    championsAwards,
    secondChampionsAwards,
    cupAwards,
    promotionsRelegations,
    worldCupSummary,
    nationsLeagueSummary,
    alloverLeagueSummary,
    fifaRankings,
    domesticCupAwards,
    customCupAwards,
    leagueAwards,
    globalBoot,
    managerOfSeason,
    ballonDor,
    goldenBoy: goldenBoy || [],
    puskas: puskasWinner,
    puskasTop5,
    iconicGoals: seasonIconicGoals,
    seasonHattricks,
    worldTots: worldTots ?? null,
    leagueTots: leagueTots || {},
    topScorers,
    clinicalFinishers,
    moraleBoard,
    richestMove,
    worldHealth: extra.worldHealth,
    repChanges: extra.repChanges,
    leaderboards,
    thisSeasonTransfers,
    thisSeasonLoans,
    rejectedTransfers: extra.rejectedTransfers || [],
    significantInjuries,
    trajectoryClimbers,
    trajectoryFallers,
    trophyCabinet,
    seasonMilestones,
    twilightPlayers,
    retiredBdorWinners,
    headlines,
    notableMatches,
    newRecords,
    facilityUpgrades: extra.facilityUpgrades || [],
    facilityDowngrades: extra.facilityDowngrades || [],
    abandonedFacilitiesCount: extra.abandonedFacilitiesCount ?? 0,
    boardActions: extra.boardActions || [],
    managerChanges: extra.managerChanges || [],
  };
}

export function renderYearbookText(
  state: StateFile,
  matchesDb: MatchesDatabase | null,
  digest: YearbookDigest
): string {
  const L: string[] = [];
  const w = (line = '') => L.push(line);
  const bar = (ch = '=', n = 88) => L.push(ch.repeat(n));
  const pad = (s: string | number, n: number) => String(s).padEnd(n);
  const padL = (s: string | number, n: number) => String(s).padStart(n);

  const season = digest.year;
  const clubLeague: Record<string, string> = {};
  const clubLookup: Record<string, Club> = {};
  for (const [lgCode, lgInfo] of Object.entries(state.players || {})) {
    for (const [cname, cinfo] of Object.entries(lgInfo.clubs || {})) {
      clubLeague[cname] = lgCode;
      clubLookup[cname] = cinfo;
    }
  }

  bar();
  w(`  GCFF ${season} SEASON YEARBOOK`);
  bar();
  w(`  Generated: ${new Date(state.meta.generated || Date.now()).toISOString().slice(0, 16).replace('T', ' ')} UTC`);
  const seasonTypeTags = ['League', 'Champions Cup'];
  if (matchesDb?.second_champions_cup) seasonTypeTags.push('Second Champions Cup');
  if (digest.isCupYear) seasonTypeTags.push('Club World Cup');
  if (digest.isWorldCupYear) seasonTypeTags.push('World Cup');
  if (digest.nationsLeagueSummary || digest.alloverLeagueSummary) {
    seasonTypeTags.push('International Nations Breaks');
  }
  w(`  Season type: ${seasonTypeTags.join(' + ')}`);
  if (state.meta.seed !== undefined) {
    w(`  Simulator v${state.meta.sim_version || '2.0'} · random seed ${state.meta.seed}`);
  }
  w(`  Players retired this year: ${digest.retiredThisYear.length}`);
  w(`  Newgens introduced: ${digest.totalNewgens}`);
  w(`  Active players in the world: ${digest.activeCount}`);
  w(`  Historical records: ${digest.retiredTotalCount} retired players archived, ${Object.keys(state.records || {}).length} all-time records tracked`);
  w();

  const promotedSet = new Set<string>();
  const relegatedSet = new Set<string>();
  for (const pr of Object.values(digest.promotionsRelegations || {})) {
    for (const p of pr.promoted || []) promotedSet.add(p.club);
    for (const r of pr.relegated || []) relegatedSet.add(r.club);
  }

  for (const [lgCode, data] of Object.entries(digest.standings)) {
    const lgTier = data.tier ?? getLeagueTier(lgCode, state.players?.[lgCode]);
    bar();
    w(`  [${lgCode}] ${data.name} (Tier ${lgTier}) — FINAL STANDINGS`);
    bar();
    w(`  ${pad('Pos', 4)}${pad('Club', 30)}${padL('P', 3)}${padL('W', 3)}${padL('D', 3)}${padL('L', 3)}${padL('GF', 4)}${padL('GA', 4)}${padL('GD', 5)}${padL('Pts', 5)}`);
    L.push('  ' + '-'.repeat(84));
    for (const row of data.table) {
      const gd = row.GF - row.GA;
      const gdStr = gd >= 0 ? `+${gd}` : `${gd}`;
      const marker = row.pos === 1 ? 'C ' : '  ';
      const cupTag = row.pos <= 2 ? (lgTier === 2 ? ' [2CC]' : ' [CC]') : '';
      const moveTag = promotedSet.has(row.club) ? ' [PROM]' : relegatedSet.has(row.club) ? ' [REL]' : '';
      w(
        `  ${marker}${pad(row.pos, 2)} ${pad(row.club, 30)}${padL(row.P, 3)}${padL(row.W, 3)}${padL(row.D, 3)}${padL(row.L, 3)}${padL(row.GF, 4)}${padL(row.GA, 4)}${padL(gdStr, 5)}${padL(row.Pts, 5)}${cupTag}${moveTag}`
      );
    }
    w();
  }
  w('  C = Champion · [CC] = Champions Cup (T1 top 2) · [2CC] = Second Champions Cup (T2 top 2) · [PROM] = Promoted · [REL] = Relegated');
  w();

  if (matchesDb?.champions_cup) {
    const cc = matchesDb.champions_cup;
    const ccDone = Boolean(cc.champion && cc.champion !== 'TBD' && cc.final?.home !== 'TBD');
    bar();
    w(`  CHAMPIONS CUP ${season}${ccDone ? '' : ' (IN PROGRESS)'}`);
    bar();
    w('  The 12 finest clubs in world football. Top 2 from every league.');
    w('  One trophy. One champion.');
    w();
    w('  QUALIFIERS:');
    for (const lgCode of Object.keys(digest.standings)) {
      if ((digest.standings[lgCode]?.tier ?? getLeagueTier(lgCode, state.players?.[lgCode])) !== 1) continue;
      const top2 = digest.standings[lgCode].table.slice(0, 2);
      const names = top2.map((r) => `${r.club} (${r.pos === 1 ? 'champion' : '2nd'})`).join(' · ');
      w(`    ${lgCode}: ${names}`);
    }
    w();
    w('  GROUP STAGE:');
    for (const letter of ['A', 'B', 'C', 'D']) {
      const st = cc.groups[letter] || [];
      w(`    Group ${letter}: ${st.map((r) => `${r.club} ${r.Pts}pts`).join(' · ')}`);
    }
    w();
    w('  KNOCKOUT:');
    cc.semis.forEach((m, idx) => {
      const et = m.et ? ' a.e.t.' : '';
      const pens = m.pens ? ` (${m.pens.H}-${m.pens.A} pens)` : '';
      w(`    SF${idx + 1}: ${m.home} ${m.score} ${m.away}${et}${pens}  →  ${m.winner}`);
    });
    if (ccDone) {
      const fEt = cc.final.et ? ' a.e.t.' : '';
      const fPens = cc.final.pens ? ` (${cc.final.pens.H}-${cc.final.pens.A} pens)` : '';
      w(`    FINAL: ${cc.final.home} ${cc.final.score} ${cc.final.away}${fEt}${fPens}  →  ${cc.champion}`);
      w(`           [MOTM: ${cc.final.motm}]`);
      w();
      const trophyCount = clubLookup[cc.champion]?.trophies?.champions_cup_titles || 1;
      w(`  CHAMPIONS: ${cc.champion} (${clubLeague[cc.champion] || '?'}) — ${trophyCount} title${trophyCount !== 1 ? 's' : ''}`);
    } else {
      w('    FINAL: In Progress (Scheduled Week 41, after Domestic League Finale)');
    }
    w();
    if (digest.championsAwards) {
      w(ccDone ? '  CHAMPIONS CUP AWARDS:' : '  CHAMPIONS CUP LEADERS (PROVISIONAL):');
      if (digest.championsAwards.golden_boot) {
        const g = digest.championsAwards.golden_boot;
        w(`    [Boot]  Champions Cup Golden Boot: ${g.name} (${g.club}) — ${g.g} goals`);
      }
      if (digest.championsAwards.mvp) {
        const m = digest.championsAwards.mvp;
        w(`    [MVP]   Champions Cup MVP: ${m.name} (${m.club}) — ${m.r} avg rating`);
      }
      if (digest.championsAwards.golden_glove) {
        const g = digest.championsAwards.golden_glove;
        w(`    [Glove] Champions Cup Golden Glove: ${g.name} (${g.club}) — ${g.cs} clean sheets`);
      }
      w();
    }
  }

  if (matchesDb?.second_champions_cup) {
    const scc = matchesDb.second_champions_cup;
    const sccDone = Boolean(scc.champion && scc.champion !== 'TBD' && scc.final?.home !== 'TBD');
    bar();
    w(`  SECOND CHAMPIONS CUP ${season}${sccDone ? '' : ' (IN PROGRESS)'}`);
    bar();
    w('  The 12 top Tier 2 clubs across world football (Top 2 from every Tier 2 league).');
    w();
    w('  QUALIFIERS:');
    for (const lgCode of Object.keys(digest.standings)) {
      if ((digest.standings[lgCode]?.tier ?? getLeagueTier(lgCode, state.players?.[lgCode])) !== 2) continue;
      const top2 = digest.standings[lgCode].table.slice(0, 2);
      const names = top2.map((r) => `${r.club} (${r.pos === 1 ? 'champion' : '2nd'})`).join(' · ');
      w(`    ${lgCode}: ${names}`);
    }
    w();
    w('  GROUP STAGE:');
    for (const letter of ['A', 'B', 'C', 'D']) {
      const st = scc.groups[letter] || [];
      w(`    Group ${letter}: ${st.map((r) => `${r.club} ${r.Pts}pts`).join(' · ')}`);
    }
    w();
    w('  KNOCKOUT:');
    scc.semis.forEach((m, idx) => {
      const et = m.et ? ' a.e.t.' : '';
      const pens = m.pens ? ` (${m.pens.H}-${m.pens.A} pens)` : '';
      w(`    SF${idx + 1}: ${m.home} ${m.score} ${m.away}${et}${pens}  ->  ${m.winner}`);
    });
    if (sccDone) {
      const fEt = scc.final.et ? ' a.e.t.' : '';
      const fPens = scc.final.pens ? ` (${scc.final.pens.H}-${scc.final.pens.A} pens)` : '';
      w(`    FINAL: ${scc.final.home} ${scc.final.score} ${scc.final.away}${fEt}${fPens}  ->  ${scc.champion}`);
      w(`           [MOTM: ${scc.final.motm}]`);
      w();
      const sccCount = clubLookup[scc.champion]?.trophies?.second_champions_cup_titles || 1;
      w(`  CHAMPIONS: ${scc.champion} (${clubLeague[scc.champion] || '?'}) — ${sccCount} title${sccCount !== 1 ? 's' : ''}`);
    } else {
      w('    FINAL: In Progress (Scheduled Week 41, after Domestic League Finale)');
    }
    w();
    if (digest.secondChampionsAwards) {
      w(sccDone ? '  SECOND CHAMPIONS CUP AWARDS:' : '  SECOND CHAMPIONS CUP LEADERS (PROVISIONAL):');
      if (digest.secondChampionsAwards.golden_boot) {
        const g = digest.secondChampionsAwards.golden_boot;
        w(`    [Boot]  Golden Boot:  ${g.name} (${g.club}) — ${g.g} goals`);
      }
      if (digest.secondChampionsAwards.mvp) {
        const m = digest.secondChampionsAwards.mvp;
        w(`    [MVP]   MVP:          ${m.name} (${m.club}) — ${m.r} avg rating`);
      }
      if (digest.secondChampionsAwards.golden_glove) {
        const g = digest.secondChampionsAwards.golden_glove;
        w(`    [Glove] Golden Glove: ${g.name} (${g.club}) — ${g.cs} clean sheets`);
      }
      w();
    }
  }

  if (digest.promotionsRelegations && Object.keys(digest.promotionsRelegations).length) {
    bar();
    w(`  PROMOTION & RELEGATION — END OF ${season}`);
    bar();
    for (const pr of Object.values(digest.promotionsRelegations)) {
      const up = pr.promoted.map((p) => `${p.club} (${p.pos}${posSuffix(p.pos)}, ${p.pts}pts)`).join(', ');
      const down = pr.relegated.map((r) => `${r.club} (${r.pos}${posSuffix(r.pos)}, ${r.pts}pts)`).join(', ');
      w(`  [${pr.tier1} ⇄ ${pr.tier2}]`);
      w(`    ↑ Promoted to ${pr.tier1_name}:  ${up}`);
      w(`    ↓ Relegated to ${pr.tier2_name}: ${down}`);
    }
    w();
  }

  if (digest.isCupYear && matchesDb?.cup) {
    const cup = matchesDb.cup;
    bar();
    w(`  CLUB WORLD CUP ${season}`);
    bar();
    w(`  CHAMPION: ${cup.champion}`);
    w();
    w('  Group stage qualifiers:');
    for (const letter of Object.keys(cup.groups).sort()) {
      const top2 = cup.groups[letter].slice(0, 2);
      if (top2.length >= 2) {
        w(`    Group ${letter}: ${top2[0].club} (${top2[0].Pts} pts) · ${top2[1].club} (${top2[1].Pts} pts)`);
      }
    }
    w();
    w('  Knockout results:');
    for (const rname of ['R64', 'R32', 'R16', 'QF', 'SF', 'FINAL']) {
      const matches = cup.knockout[rname];
      if (!matches) continue;
      w(`    ${rname}:`);
      for (const m of matches) {
        const etStr = m.et ? ' a.e.t.' : '';
        const pensStr = m.pens ? ` (${m.pens.H}-${m.pens.A} pens)` : '';
        w(`      ${m.home} ${m.score} ${m.away}${etStr}${pensStr}  ->  ${m.winner}  [MOTM: ${m.motm}]`);
      }
    }
    w();
    if (digest.cupAwards) {
      w('  Cup Awards:');
      w(`    [Boot] CWC Golden Boot: ${digest.cupAwards.golden_boot.name} (${digest.cupAwards.golden_boot.club}) — ${digest.cupAwards.golden_boot.g} goals`);
    }
    w();
  }

  if (matchesDb?.custom_cups && Object.keys(matchesDb.custom_cups).length) {
    for (const cdata of Object.values(matchesDb.custom_cups)) {
      bar();
      w(`  ${cdata.name.toUpperCase()} (${cdata.shortName}) ${season}`);
      bar();
      w(`  CHAMPION: ${cdata.champion} (Runner-up: ${cdata.runner_up})`);
      if (cdata.golden_boot) {
        w(`  [Boot] Golden Boot: ${cdata.golden_boot.name} (${cdata.golden_boot.club}) — ${cdata.golden_boot.g} goals`);
      }
      if (cdata.mvp) {
        w(`  [MVP] MVP: ${cdata.mvp.name} (${cdata.mvp.club}) — ${cdata.mvp.r} avg rating`);
      }
      w();
    }
  }

  if (matchesDb?.domestic_cups && Object.keys(matchesDb.domestic_cups).length) {
    bar();
    w(`  DOMESTIC NATIONAL CUPS — ALL TIERS (${season})`);
    bar();
    for (const dcup of Object.values(matchesDb.domestic_cups)) {
      const done = dcup.champion && dcup.champion !== 'TBD';
      w(`  [${dcup.country} · ${dcup.tier1Code}${dcup.tier2Code ? '+' + dcup.tier2Code : ''}] ${dcup.name}`);
      w(`    Rules: ${dcup.ruleSummary}`);
      if (done) {
        w(`    WINNER: ${dcup.champion}  (Runner-up: ${dcup.runner_up})`);
      } else {
        w(`    Status: In Progress`);
      }
      if (dcup.golden_boot) {
        w(`    [Boot] Top Scorer: ${dcup.golden_boot.name} (${dcup.golden_boot.club}) — ${dcup.golden_boot.g} goals`);
      }
      if (dcup.giant_killings?.length) {
        const gk = dcup.giant_killings[0];
        w(`    [Cupset] Giant-Killing: Tier 2 ${gk.winner} shocked ${gk.loser} (${gk.score}) in ${gk.round}`);
      }
      w();
    }
  }

  if (matchesDb?.world_cup) {
    const wc = matchesDb.world_cup;
    bar();
    w(`  FIFA WORLD CUP ${season} (32 NATIONS)`);
    bar();
    w(`  WORLD CHAMPIONS: ${wc.champion}  ·  Runner-up: ${wc.runner_up}  ·  3rd: ${wc.third_place} (4th: ${wc.fourth_place})`);
    w();
    w('  GROUP STAGE:');
    for (const letter of Object.keys(wc.groups).sort()) {
      const st = wc.groups[letter] || [];
      w(`    Group ${letter}: ${st.map((r) => `${r.club} (${r.Pts}pts)`).join(' · ')}`);
    }
    w();
    w('  KNOCKOUT STAGE:');
    for (const rname of ['R16', 'QF', 'SF', 'THIRD_PLACE', 'FINAL'] as const) {
      const ms = wc.knockout[rname];
      if (!ms?.length) continue;
      w(`    ${rname}:`);
      for (const m of ms) {
        const etStr = m.et ? ' a.e.t.' : '';
        const pensStr = m.pens ? ` (${m.pens.H}-${m.pens.A} pens)` : '';
        w(`      ${m.home} ${m.score} ${m.away}${etStr}${pensStr}  ->  ${m.winner}  [MOTM: ${m.motm}]`);
      }
    }
    w();
    w('  WORLD CUP AWARDS:');
    if (wc.awards.golden_ball) {
      const gb = wc.awards.golden_ball;
      w(`    [Ball]  Golden Ball:       ${gb.name} (${gb.nation}) — ${gb.r} avg rating (${gb.g}G ${gb.a}A)`);
    }
    if (wc.awards.golden_boot) {
      const bt = wc.awards.golden_boot;
      w(`    [Boot]  Golden Boot:       ${bt.name} (${bt.nation}) — ${bt.g} goals, ${bt.a} assists`);
    }
    if (wc.awards.golden_glove) {
      const gg = wc.awards.golden_glove;
      w(`    [Glove] Golden Glove:      ${gg.name} (${gg.nation}) — ${gg.cs} clean sheets (${gg.saves} saves)`);
    }
    if (wc.awards.best_young_player) {
      const by = wc.awards.best_young_player;
      w(`    [Young] Best Young Player: ${by.name} (${by.nation}, ${by.age}yo) — ${by.r} avg rating (${by.g}G)`);
    }
    w();
  }

  if (matchesDb?.nations_league) {
    const nl = matchesDb.nations_league;
    bar();
    w(`  EUROPEAN NATIONS LEAGUE (${nl.cycleId} · ${nl.phase === 'YEAR_2_FINALS' ? 'Finals' : 'Year 1 Groups'})`);
    bar();
    for (const [grp, data] of Object.entries(nl.leagueA)) {
      w(`  League A ${grp}: ${data.standings.map((r) => `${r.pos}.${r.club}(${r.Pts}pts)`).join(' · ')}`);
    }
    for (const [grp, data] of Object.entries(nl.leagueB)) {
      w(`  League B ${grp}: ${data.standings.map((r) => `${r.pos}.${r.club}(${r.Pts}pts)`).join(' · ')}`);
    }
    if (nl.finalFour) {
      w();
      w('  FINAL FOUR:');
      nl.finalFour.semis.forEach((m, idx) => {
        w(`    SF${idx + 1}: ${m.home} ${m.score} ${m.away} -> ${m.winner}`);
      });
      if (nl.finalFour.third_place) {
        const tp = nl.finalFour.third_place;
        w(`    3RD: ${tp.home} ${tp.score} ${tp.away} -> ${tp.winner}`);
      }
      const fn = nl.finalFour.final;
      w(`    FINAL: ${fn.home} ${fn.score} ${fn.away} -> CHAMPION: ${nl.champion}`);
    }
    if (nl.promoted?.length || nl.relegated?.length) {
      w(`  Promotion to League A: ${(nl.promoted || []).join(', ')}  |  Relegation to League B: ${(nl.relegated || []).join(', ')}`);
    }
    if (nl.awards?.mvp || nl.awards?.top_scorer) {
      if (nl.awards.mvp) w(`  [MVP] Tournament MVP: ${nl.awards.mvp.name} (${nl.awards.mvp.nation}) — ${nl.awards.mvp.r} avg`);
      if (nl.awards.top_scorer) w(`  [Boot] Top Scorer: ${nl.awards.top_scorer.name} (${nl.awards.top_scorer.nation}) — ${nl.awards.top_scorer.g} goals`);
    }
    w();
  }

  if (matchesDb?.allover_league) {
    const al = matchesDb.allover_league;
    bar();
    w(`  ALLOVER WORLD LEAGUE (${al.cycleId} · ${al.phase === 'YEAR_2_FINALS' ? 'Finals' : 'Year 1 Groups'})`);
    bar();
    for (const [grp, data] of Object.entries(al.groups)) {
      w(`  Group ${grp}: ${data.standings.map((r) => `${r.pos}.${r.club}(${r.Pts}pts)`).join(' · ')}`);
    }
    if (al.knockout) {
      w();
      for (const rname of ['QF', 'SF', 'FINAL'] as const) {
        const ms = al.knockout[rname];
        if (!ms?.length) continue;
        w(`  ${rname}: ${ms.map((m) => `${m.home} ${m.score} ${m.away} -> ${m.winner}`).join(' | ')}`);
      }
      w(`  CHAMPION: ${al.champion} (Runner-up: ${al.runner_up})`);
    }
    if (al.awards?.mvp || al.awards?.top_scorer) {
      if (al.awards.mvp) w(`  [MVP] Tournament MVP: ${al.awards.mvp.name} (${al.awards.mvp.nation}) — ${al.awards.mvp.r} avg`);
      if (al.awards.top_scorer) w(`  [Boot] Top Scorer: ${al.awards.top_scorer.name} (${al.awards.top_scorer.nation}) — ${al.awards.top_scorer.g} goals`);
    }
    w();
  }

  if (digest.fifaRankings?.length) {
    bar();
    w(`  FIFA WORLD RANKINGS — TOP 32 (${season})`);
    bar();
    w(`  ${pad('#', 4)}${pad('Nation', 22)}${pad('Code', 6)}${pad('Confederation', 24)}${padL('Points', 8)}${padL('NL', 4)}${padL('WC', 4)}`);
    L.push('  ' + '-'.repeat(74));
    for (const nr of digest.fifaRankings) {
      w(
        `  ${pad(nr.rank, 4)}${pad(nr.nation, 22)}${pad(nr.code, 6)}${pad(nr.confederation, 24)}${padL(nr.points.toFixed(1), 8)}${padL(nr.division || '-', 4)}${padL(nr.worldCupTitles, 4)}`
      );
    }
    w();
  }

  if (digest.internationalRetirements?.length) {
    bar();
    w(`  INTERNATIONAL RETIREMENTS (REMAIN ACTIVE AT CLUBS) — ${season}`);
    bar();
    for (const ir of digest.internationalRetirements.slice(0, 15)) {
      w(`  - ${pad(ir.name, 24)} ${pad(ir.nation, 16)} Age ${ir.age} (OVR ${ir.overall}) — ${ir.caps} caps, ${ir.goals}G · ${ir.club}`);
    }
    w();
  }

  const liveWeeklyMode = Boolean(state.live_season && !state.live_season.seasonEnded);
  const liveWeekNum = state.live_season?.currentWeek ?? 0;
  const leagueAwardsSettled = !liveWeeklyMode || liveWeekNum >= 40;
  const ceremonySettled = !liveWeeklyMode || Boolean(state.live_season?.awardsCeremonyCompleted);

  bar();
  w(leagueAwardsSettled ? '  LEAGUE AWARDS' : `  LEAGUE AWARDS (PROVISIONAL LEADERS — Week ${liveWeekNum}/52)`);
  bar();
  for (const [lgCode, aw] of Object.entries(digest.leagueAwards)) {
    w();
    w(`  [${lgCode}] ${digest.standings[lgCode]?.name || lgCode}`);
    w(`    [Boot]   Golden Boot:       ${aw.golden_boot.name} (${aw.golden_boot.club}) — ${aw.golden_boot.g} goals`);
    if (aw.golden_glove) {
      w(`    [Glove]  Golden Glove:      ${aw.golden_glove.name} (${aw.golden_glove.club}) — ${aw.golden_glove.cs} clean sheets`);
    }
    w(`    [Assist] Playmaker:         ${aw.playmaker.name} (${aw.playmaker.club}) — ${aw.playmaker.a} assists`);
    w(`    [MVP]    Player of Season:  ${aw.player_of_season.name} (${aw.player_of_season.club}) — ${aw.player_of_season.r} avg rating`);
    if (aw.young_player) {
      w(`    [Young]  Young Player:      ${aw.young_player.name} (${aw.young_player.club}, ${aw.young_player.age}yo) — ${aw.young_player.r} avg rating`);
    }
    if (aw.top5_contenders.length) {
      w();
      w('    Top 5 — Player of Season Contenders:');
      w(`    ${pad('#', 3)}${pad('Name', 26)}${pad('Club', 24)}${pad('Pos', 4)}${padL('Age', 3)}${padL('G', 3)}${padL('A', 3)}${padL('MOTM', 5)}${padL('Avg', 6)}`);
      aw.top5_contenders.forEach((c, idx) => {
        w(`    ${pad(idx + 1, 3)}${pad(c.name, 26)}${pad(c.club, 24)}${pad(c.pos, 4)}${padL(c.age, 3)}${padL(c.g, 3)}${padL(c.a, 3)}${padL(c.motm, 5)}${padL(c.r.toFixed(2), 6)}`);
      });
    }
  }
  w();

  if (digest.globalBoot) {
    bar();
    w(leagueAwardsSettled ? '  GLOBAL AWARDS' : `  GLOBAL AWARDS (PROVISIONAL LEADERS — Week ${liveWeekNum}/52)`);
    bar();
    w(`  [Boot] World Golden Boot:      ${digest.globalBoot.name} (${digest.globalBoot.club}, ${digest.globalBoot.league}) — ${digest.globalBoot.goals} goals`);
    if (digest.managerOfSeason) {
      const m = digest.managerOfSeason;
      const dStr = m.delta >= 0 ? `+${m.delta}` : `${m.delta}`;
      w(`  [Mgr]  Manager of the Season:  ${m.manager} (${m.club}, ${m.league}) — ${dStr} places vs. prediction`);
    }
    w();
  }

  if (digest.ballonDor && digest.ballonDor.top_10.length) {
    bar();
    w(
      ceremonySettled
        ? `  BALLON D'OR — TOP 10 (${digest.ballonDor.num_coaches} head-coach vote)`
        : `  BALLON D'OR — PROJECTED TOP 10 (PROVISIONAL AS OF WEEK ${liveWeekNum}/52)`
    );
    bar();
    w('  500 head coaches rated every eligible player 1-6. Highest total wins.');
    w('  Prestige factors: avg rating (position-weighted), goals/assists, LEAGUE FINISH,');
    w('  CHAMPIONS CUP run, CWC run, club rep, clean sheets, MOTM.');
    w('  Ghost rule: players under 40% of league games are excluded.');
    w();
    for (const p of digest.ballonDor.top_10) {
      const medal = ({ 1: '1st.', 2: '2nd.', 3: '3rd.' } as Record<number, string>)[p.rank] || `${padL(p.rank, 2)}.`;
      const cupTag = p.cup_run ? ` · CWC ${p.cup_run}` : '';
      const champTag = p.champions_run ? ` · ChCup ${p.champions_run}` : '';
      const leagueTag = p.league_pos ? ` · League ${p.league_pos}${posSuffix(p.league_pos)}` : '';
      w(`  ${medal} ${p.name}`);
      w(`       ${p.club} (${p.league}) · ${p.position} · ${p.age}yo · OVR ${p.overall}${leagueTag}${champTag}${cupTag}`);
      w(`       ${p.apps} apps · ${p.goals}G ${p.assists}A · ${p.motm} MOTM · Avg ${p.avg_rating}`);
      w(`       Prestige ${p.prestige} · ${p.votes} pts (${p.vote_pct}% of max)`);
      w();
    }
  }

  if (digest.topScorers.length) {
    bar();
    w('  TOP 10 GLOBAL SCORERS');
    bar();
    digest.topScorers.forEach((p, idx) => {
      w(`  ${padL(idx + 1, 2)}. ${pad(p.name, 26)} (${pad(p.club, 26)}, ${p.league}) ${padL(p.goals, 2)}G (${padL(p.xg.toFixed(1), 5)} xG) ${padL(p.assists, 2)}A  ${p.avg} avg`);
    });
    w();

    bar();
    w('  CLINICAL FINISHERS — GOALS VS. xG (MIN 8 GOALS)');
    bar();
    digest.clinicalFinishers.forEach((p, idx) => {
      const dStr = p.diff >= 0 ? `+${p.diff.toFixed(1)}` : p.diff.toFixed(1);
      w(`  ${padL(idx + 1, 2)}. ${pad(p.name, 26)} (${pad(p.club, 24)}) ${padL(p.goals, 2)}G vs ${padL(p.xg.toFixed(1), 5)} xG (${padL(dStr, 5)})`);
    });
    w();
  }

  bar();
  w(`  GREED, MIND & SURVIVAL — ${season}`);
  bar();
  if (digest.moraleBoard.length) {
    const topM = digest.moraleBoard[0];
    const lowM = digest.moraleBoard[digest.moraleBoard.length - 1];
    w(`  [+] Highest Morale / Hype:  ${topM.club} (${topM.league}) — ${topM.morale.toFixed(1)} morale`);
    w(`  [-] Lowest Morale / Stress: ${lowM.club} (${lowM.league}) — ${lowM.morale.toFixed(1)} morale`);
  }
  if (digest.richestMove) {
    const rm = digest.richestMove;
    w(`  [$] Biggest Money Move:     ${rm.player_name} (${rm.from} -> ${rm.to}, val $${(rm.market_value_at_transfer || 0).toLocaleString()})`);
  }
  w();

  if (digest.worldHealth) {
    const wh = digest.worldHealth;
    bar();
    w(`  WORLD HEALTH — ${season}`);
    bar();
    w(`  Goals/game ${wh.goals_per_game} · home wins ${wh.home_win_pct}% · draws ${wh.draw_pct}% · mean OVR ${wh.mean_ovr} · mean age ${wh.mean_age}`);
    w(`  Players ${wh.players} · 90+ OVR: ${wh.players_90plus} · 95+ OVR: ${wh.players_95plus} · transfers ${wh.transfers}`);
    w(`  Knockout games ${wh.knockout_games} · extra time ${wh.extra_time_games} · shootouts ${wh.shootouts}`);
    const trend = (state.history || []).map((h) => h.world).filter((x): x is WorldHealthStats => Boolean(x)).slice(-8);
    if (trend.length > 1) {
      w();
      w(`  ${pad('Year', 6)}${padL('G/game', 8)}${padL('Home%', 7)}${padL('Draw%', 7)}${padL('MeanOVR', 9)}${padL('90+', 5)}${padL('95+', 5)}${padL('Age', 6)}${padL('Trans', 7)}`);
      for (const t of trend) {
        w(`  ${pad(t.year, 6)}${padL(t.goals_per_game, 8)}${padL(t.home_win_pct, 7)}${padL(t.draw_pct, 7)}${padL(t.mean_ovr, 9)}${padL(t.players_90plus, 5)}${padL(t.players_95plus, 5)}${padL(t.mean_age, 6)}${padL(t.transfers, 7)}`);
      }
    }
    w();
  }

  if (digest.repChanges && digest.repChanges.length) {
    bar();
    w('  REPUTATION MOVERS');
    bar();
    [...digest.repChanges]
      .sort((a, b) => b.delta - a.delta)
      .slice(0, 5)
      .forEach((rc) => {
        const dStr = rc.delta >= 0 ? `+${rc.delta.toFixed(2)}` : rc.delta.toFixed(2);
        w(`  ^ ${rc.club} (${rc.league}): ${rc.old.toFixed(2)} -> ${rc.new.toFixed(2)} (${dStr})`);
      });
    [...digest.repChanges]
      .sort((a, b) => a.delta - b.delta)
      .slice(0, 5)
      .forEach((rc) => {
        const dStr = rc.delta >= 0 ? `+${rc.delta.toFixed(2)}` : rc.delta.toFixed(2);
        w(`  v ${rc.club} (${rc.league}): ${rc.old.toFixed(2)} -> ${rc.new.toFixed(2)} (${dStr})`);
      });
    w();
  }

  if ((digest.facilityUpgrades && digest.facilityUpgrades.length) || (digest.facilityDowngrades && digest.facilityDowngrades.length) || (digest.abandonedFacilitiesCount || 0) > 0) {
    bar();
    w(
      `  BOARD INFRASTRUCTURE — Upgrades: ${digest.facilityUpgrades?.length || 0} · Downgrades: ${digest.facilityDowngrades?.length || 0} · Unupkept/Abandoned: ${digest.abandonedFacilitiesCount || 0}`
    );
    bar();
    if (digest.facilityUpgrades?.length) {
      [...digest.facilityUpgrades]
        .sort((a, b) => b.costM - a.costM)
        .slice(0, 12)
        .forEach((u) => {
          w(`  ^ ${pad(u.club, 24)} (${u.league}) — ${u.facility}: ${u.from} -> ${u.to} ($${u.costM.toFixed(1)}M)`);
        });
    }
    if (digest.facilityDowngrades?.length) {
      digest.facilityDowngrades.slice(0, 10).forEach((d) => {
        w(`  v ${pad(d.club, 24)} (${d.league}) — ${d.facility}: ${d.from} -> ${d.to} (${d.reason}; saved ~$${d.savedUpkeepM.toFixed(1)}M/yr)`);
      });
    }
    w();
  }

  bar();
  w('  ALL-TIME CAREER LEADERS');
  bar();
  w('  Historical records across all active and retired players in the save.');
  w();
  const renderLeaderboard = (
    title: string,
    entries: CareerLeaderEntry[],
    key: keyof CareerLeaderEntry['career'],
    isFloat = false,
    extraFn?: (p: CareerLeaderEntry) => string
  ) => {
    w(`  -- ${title} --`);
    if (!entries.length) {
      w('  No entries yet.');
      w();
      return;
    }
    entries.forEach((p, idx) => {
      const status = p.status === 'active' ? '' : ` (retired ${p.retired_year ?? '?'})`;
      const val = Number(p.career?.[key] ?? 0);
      const vstr = isFloat ? val.toFixed(2) : String(val);
      const ext = extraFn ? ` · ${extraFn(p)}` : '';
      w(`    ${padL(idx + 1, 2)}. ${pad(p.name, 26)} ${pad(p.club, 24)} (${p.league})${status} — ${vstr}${ext}`);
    });
    w();
  };
  renderLeaderboard('Most Career Goals', digest.leaderboards.goals, 'goals', false, (p) => `${p.career.apps || 0} apps`);
  renderLeaderboard('Most Career Appearances', digest.leaderboards.apps, 'apps', false, (p) => `${p.career.goals || 0} goals`);
  renderLeaderboard('Most Career Assists', digest.leaderboards.assists, 'assists');
  renderLeaderboard('Most Career MOTM Awards', digest.leaderboards.motm, 'motm');
  renderLeaderboard('Most Career Clean Sheets', digest.leaderboards.clean_sheets, 'clean_sheets');
  renderLeaderboard('Highest Career xG', digest.leaderboards.xg, 'xg', true, (p) => `${p.career.goals || 0} goals`);
  renderLeaderboard("Most Ballon d'Or Wins", digest.leaderboards.ballon_dor, 'ballon_dor_wins');

  bar();
  w(`  TRANSFER ACTIVITY — ${season}`);
  bar();
  w(`  Total transfers completed: ${digest.thisSeasonTransfers.length}`);
  w();
  const renderTransferRow = (t: SeasonTransferEntry) => {
    const feeLabel = t.is_free_agent ? 'FREE (Bosman)' : t.fee_paid !== undefined ? `$${t.fee_paid}M` : '';
    const wageLabel = t.wage_agreed !== undefined ? `$${t.wage_agreed}K/wk` : '';
    const finSummary = [feeLabel, wageLabel].filter(Boolean).join(' · ');
    w(`    ${t.player_name} (${t.player_pos}, ${t.age_at_transfer}yo, OVR ${t.overall_at_transfer}) [${t.window || 'Summer'}]${finSummary ? ` — ${finSummary}` : ''}`);
    w(`      ${t.from} (${t.from_lg}) -> ${t.to} (${t.to_lg})`);
    w(`      Prev season: ${t.prev_goals}G ${t.prev_assists}A${t.prev_rating > 0 ? ` · ${t.prev_rating} avg` : ''}`);
    w(`      Career: ${t.career_apps_at_transfer} apps · ${t.career_goals_at_transfer} goals${t.bdor_wins_at_transfer > 0 ? ` · ${t.bdor_wins_at_transfer}x Ballon d'Or winner` : ''}`);
    w();
  };
  const bdorTransfers = digest.thisSeasonTransfers.filter((t) => t.bdor_wins_at_transfer > 0);
  if (bdorTransfers.length) {
    w(`  BALLON D'OR WINNERS ON THE MOVE (${bdorTransfers.length}):`);
    bdorTransfers.forEach(renderTransferRow);
  }
  const informTransfers = digest.thisSeasonTransfers.filter(
    (t) => t.prev_goals >= 15 || (t.prev_rating >= 7.5 && t.prev_rating > 0)
  );
  if (informTransfers.length) {
    w(`  IN-FORM MOVES (${informTransfers.length} total):`);
    informTransfers.slice(0, 10).forEach(renderTransferRow);
  }
  if (digest.thisSeasonTransfers.length) {
    w('  HEADLINE SIGNINGS:');
    [...digest.thisSeasonTransfers]
      .sort((a, b) => (b.fee_paid ?? b.overall_at_transfer) - (a.fee_paid ?? a.overall_at_transfer))
      .slice(0, 5)
      .forEach(renderTransferRow);
  }
  if (digest.rejectedTransfers && digest.rejectedTransfers.length) {
    w(`  COLLAPSED / REJECTED BIDS (${digest.rejectedTransfers.length}):`);
    digest.rejectedTransfers.slice(0, 10).forEach((r) => {
      w(`    ${r.player_name} (OVR ${r.player_ovr}): ${r.from} x ${r.to} [$${r.offered_fee}M bid vs $${r.valuation}M val] — ${r.reason}`);
    });
    w();
  }
  if (digest.thisSeasonLoans && digest.thisSeasonLoans.length) {
    w(`  PLAYER LOANS EXECUTED (${digest.thisSeasonLoans.length}):`);
    digest.thisSeasonLoans.slice(0, 12).forEach((ln) => {
      const opt = ln.optionToBuyM ? ` · $${ln.optionToBuyM.toFixed(1)}M option` : '';
      w(`    ${ln.playerName} (${ln.position}, ${ln.ovr} OVR, ${ln.age}yo) [${ln.window}]: ${ln.from} -> ${ln.to} [${ln.status}]${opt}`);
    });
    w();
  }

  bar();
  w(`  SIGNIFICANT INJURIES — ${season}`);
  bar();
  if (digest.significantInjuries.length) {
    w(`  Total significant injuries: ${digest.significantInjuries.length}`);
    w();
    digest.significantInjuries.slice(0, 30).forEach((inj) => {
      const ceTag = inj.career_ending ? ' [CAREER-ENDING]' : '';
      w(`  [INJ] ${inj.name} (${inj.club}, ${inj.league}, ${inj.age}yo, OVR ${inj.overall})${ceTag}`);
      w(
        `      ${
          inj.career_ending
            ? `${inj.diagnosis || 'Career-ending injury'} · Forced retirement (${inj.competition})`
            : `Out for ${inj.weeks_out} weeks · ${inj.competition}`
        }`
      );
    });
  } else {
    w('  No significant injuries (4+ weeks) this season.');
  }
  w();

  if (digest.retiredThisYear.length) {
    bar();
    w(`  RETIREMENTS & FAREWELLS — ${season}`);
    bar();
    const notableRetirees = [...digest.retiredThisYear]
      .sort(
        (a, b) =>
          Number(b.retirement_reason === 'CAREER_ENDING_INJURY') - Number(a.retirement_reason === 'CAREER_ENDING_INJURY') ||
          Number(b.age < 33 || b.age >= 39) - Number(a.age < 33 || a.age >= 39) ||
          b.career_ballon_dor_wins - a.career_ballon_dor_wins ||
          b.overall - a.overall
      )
      .slice(0, 25);
    notableRetirees.forEach((r) => {
      const reasonLbl = formatRetirementReasonLabel(r.retirement_reason);
      w(
        `  [RET] ${r.name} (${r.club}, ${r.league}, ${r.position}, ${r.age}yo, OVR ${r.overall}) — ${reasonLbl}${
          r.retirement_detail ? ` [${r.retirement_detail}]` : ''
        }`
      );
      w(`      Career: ${r.career_seasons} yrs · ${r.career_apps} apps · ${r.career_goals}G ${r.career_assists}A`);
    });
    w();
  }

  bar();
  w('  CLUB TRAJECTORIES');
  bar();
  if (digest.trajectoryClimbers.length || digest.trajectoryFallers.length) {
    if (digest.trajectoryClimbers.length) {
      w('  [^] CLIMBERS:');
      digest.trajectoryClimbers.slice(0, 8).forEach((tc) => {
        w(`    ${tc.club} (${tc.league}) — finished ${tc.current}${posSuffix(tc.current)}`);
      });
      w();
    }
    if (digest.trajectoryFallers.length) {
      w('  [v] FALLERS:');
      digest.trajectoryFallers.slice(0, 8).forEach((tf) => {
        w(`    ${tf.club} (${tf.league}) — finished ${tf.current}${posSuffix(tf.current)}`);
      });
      w();
    }
  } else {
    w('  First year of tracking club histories. Trajectories appear from next season.');
    w();
  }

  bar();
  w('  TROPHY CABINET — ALL-TIME');
  bar();
  if (digest.trophyCabinet.length) {
    w(`  ${pad('#', 3)}${pad('Club', 26)}${pad('Lg', 6)}${padL('T1', 4)}${padL('T2', 4)}${padL('Dom', 5)}${padL('ChCup', 6)}${padL('ChFin', 6)}${padL('2CC', 5)}${padL('CWC', 5)}${padL('Cups', 6)}${padL('Total', 7)}`);
    L.push('  ' + '-'.repeat(88));
    digest.trophyCabinet.slice(0, 25).forEach((c, idx) => {
      w(`  ${pad(idx + 1, 3)}${pad(c.club, 26)}${pad(c.league, 6)}${padL(c.league_titles, 4)}${padL(c.tier2_titles || 0, 4)}${padL(c.domestic_cups || 0, 5)}${padL(c.champions, 6)}${padL(c.champions_finals, 6)}${padL(c.second_champions || 0, 5)}${padL(c.cwc, 5)}${padL(c.custom_cups || 0, 6)}${padL(c.total, 7)}`);
    });
  } else {
    w('  No trophies awarded yet.');
  }
  w();

  if (digest.goldenBoy?.length) {
    bar();
    w(`  WORLD GOLDEN BOY (U21) — ${season}`);
    bar();
    digest.goldenBoy.slice(0, 5).forEach((gb) => {
      w(`  #${gb.rank} ${gb.name} (${gb.age}yo ${gb.position}, ${gb.club} · ${gb.league}) — ${gb.avg_rating.toFixed(2)} avg · ${gb.goals}G ${gb.assists}A`);
    });
    w();
  }

  if (digest.puskas) {
    bar();
    w(`  PUSKÁS AWARD (GOAL OF THE SEASON) — ${season}`);
    bar();
    const pk = digest.puskas;
    w(`  WINNER: ${pk.playerName} (${pk.club}) — ${pk.goalType} vs ${pk.opponent} (${pk.minute}', ${pk.competition}${pk.week ? `, Wk ${pk.week}` : ''}) · ${pk.puskasScore.toFixed(1)} pts`);
    if (digest.puskasTop5 && digest.puskasTop5.length > 1) {
      digest.puskasTop5.slice(1).forEach((c, idx) => {
        w(`    #${idx + 2} ${c.playerName} (${c.club}) — ${c.goalType} vs ${c.opponent} (${c.minute}', ${c.competition}) · ${c.puskasScore.toFixed(1)} pts`);
      });
    }
    w();
  }

  if (digest.iconicGoals?.length) {
    bar();
    w(`  IMMORTAL ICONIC GOALS ARCHIVED — ${season}`);
    bar();
    digest.iconicGoals.slice(0, 8).forEach((ig) => {
      w(`  [${ig.goalType}] ${ig.scorerName} (${ig.scorerClub}) vs ${ig.opponent} — ${ig.minute}' (${ig.competition}, Wk ${ig.week}, ${ig.scoreline})`);
      w(`      ${ig.narrative}`);
    });
    w();
  }

  if (digest.worldTots?.players?.length) {
    bar();
    w(`  WORLD TEAM OF THE SEASON (4-3-3) — ${season}`);
    bar();
    digest.worldTots.players.forEach((tp) => {
      w(`  [${tp.slot.padEnd(3)}] ${pad(tp.name, 26)} ${pad(tp.club, 24)} ${tp.league} · ${tp.avg_rating.toFixed(2)} avg · ${tp.goals}G ${tp.assists}A`);
    });
    w();
  }

  if (digest.managerChanges && digest.managerChanges.length > 0) {
    bar();
    w(`  MANAGERIAL CAROUSEL & RETIREMENTS — ${season}`);
    bar();
    digest.managerChanges.slice(0, 35).forEach((mc) => {
      w(`  [${mc.type}] ${mc.managerName} (${mc.managerAge}yo, RTG ${mc.managerRating})${mc.club ? ` · ${mc.club} (${mc.league || ''})` : ''} — ${mc.reason}`);
    });
    w();
  }

  bar();
  w('  HEADLINES OF THE SEASON');
  bar();
  digest.headlines.forEach((hl) => {
    w(`  ${hl}`);
    w();
  });

  bar();
  w(`  ALL-TIME RECORDS (as of end of ${season})`);
  bar();
  for (const [key, r] of Object.entries(state.records || {})) {
    const extraTxt = r.player
      ? ` — ${r.player} (${r.club || ''})`
      : r.team
      ? ` — ${r.team}`
      : r.home
      ? ` — ${r.home} ${r.score} ${r.away}`
      : '';
    const tied = r.tied_years?.length ? ` [tied ${r.tied_years.length}x]` : '';
    w(`  ${pad(key, 34)} ${padL(r.value, 8)}  (${r.year})${extraTxt}${tied}`);
  }
  w();

  if (state.history?.length) {
    bar();
    w('  SEASON HISTORY — ALL PAST YEARBOOKS');
    bar();
    for (const h of state.history) {
      const lgStr = Object.entries(h.league_champions || {})
        .map(([lg, club]) => `${lg}: ${club}`)
        .join(' | ');
      const chStr = h.champions_cup_champion ? ` | CC: ${h.champions_cup_champion}` : '';
      const sccStr = h.second_champions_cup_champion ? ` | 2CC: ${h.second_champions_cup_champion}` : '';
      const cupStr = h.cup_champion ? ` | CWC: ${h.cup_champion}` : '';
      const wcStr = h.world_cup_champion ? ` | WC: ${h.world_cup_champion}` : '';
      const enlStr = h.nations_league_champion ? ` | ENL: ${h.nations_league_champion}` : '';
      const allStr = h.allover_league_champion ? ` | AWL: ${h.allover_league_champion}` : '';
      const ccCustom = h.custom_cup_champions
        ? Object.entries(h.custom_cup_champions)
            .map(([cname, champ]) => ` | ${cname}: ${champ}`)
            .join('')
        : '';
      const bdStr = h.ballon_dor ? ` | BdO: ${h.ballon_dor}` : '';
      w(`  ${h.year}: ${lgStr}${chStr}${sccStr}${cupStr}${wcStr}${enlStr}${allStr}${ccCustom}${bdStr}`);
    }
    w();
  }

  bar();
  w(`  END OF GCFF ${season} YEARBOOK`);
  bar();
  return L.join('\n');
}
