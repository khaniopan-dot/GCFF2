import { careerWithSeason, playerAvgRating } from '../engine/generator';
import { getLeagueTier, normalizeNationality } from '../engine/constants';
import { loadSeasonBundle } from '../storage/db';
import type {
  ChampionsKnockoutMatch,
  Club,
  MatchesDatabase,
  MatchResult,
  Player,
  RetiredPlayer,
  StateFile,
  YearbookDigest,
} from '../types/gcff';

export interface GlobalClubRankRow {
  rank: number;
  name: string;
  league: string;
  leagueName: string;
  tier: 1 | 2;
  powerScore: number;
  reputation: number;
  avgOvr: number;
  top11Ovr: number;
  morale: number;
  leaguePos: number;
  trophiesTotal: number;
  squadValue: number;
  style: string;
  manager: string;
  colors: { primary: string; secondary: string };
}

export interface PositionalRankRow {
  rank: number;
  id: string;
  name: string;
  position: string;
  status: 'active' | 'retired';
  club: string;
  league: string;
  age: number;
  retiredYear?: number;
  currentOvr: number;
  peakOvr: number;
  peakYear?: number;
  peakClub?: string;
  avgRating: number;
  apps: number;
  goals: number;
  assists: number;
  motm: number;
  cleanSheets: number;
  saves: number;
  goalsConceded: number;
  keyPasses: number;
  bdorWins: number;
  chCupWins: number;
  score: number;
}

export interface NormalizedSeasonMatch {
  year: number;
  compLabel: string;
  compKind: 'league' | 'champions' | 'second_champions' | 'cup' | 'custom' | 'world_cup' | 'nations_league' | 'allover_league';
  stage: string;
  match: MatchResult;
}

function parseScorePair(sc: string): [number, number] {
  const parts = String(sc || '0-0').split('-');
  const h = Number.parseInt(parts[0] || '0', 10);
  const a = Number.parseInt(parts[1] || '0', 10);
  return [Number.isNaN(h) ? 0 : h, Number.isNaN(a) ? 0 : a];
}

export function knockoutToMatch(km: ChampionsKnockoutMatch): MatchResult {
  const [hg, ag] = parseScorePair(km.score);
  return {
    h: km.home,
    a: km.away,
    sc: km.score,
    hg,
    ag,
    pos: km.pos ?? [0, 0],
    shots: km.shots ?? [0, 0],
    sot: km.sot ?? [0, 0],
    xg: km.xg ?? [0, 0],
    corners: km.corners,
    fouls: km.fouls,
    bigChances: km.bigChances,
    goalTypes: km.goalTypes,
    ev: km.ev ?? [],
    motm: km.motm ?? null,
    ratings: km.ratings ?? {},
    et: km.et,
    pens: km.pens ?? undefined,
    winner: km.winner,
  };
}

export function extractAllMatchesFromDb(
  matchesDb: MatchesDatabase,
  year: number
): NormalizedSeasonMatch[] {
  const out: NormalizedSeasonMatch[] = [];

  for (const [lgCode, lgData] of Object.entries(matchesDb.leagues || {})) {
    (lgData.weeks || []).forEach((wk, idx) => {
      for (const m of wk) {
        out.push({
          year,
          compLabel: lgCode,
          compKind: 'league',
          stage: `MW ${idx + 1}`,
          match: m,
        });
      }
    });
  }

  if (matchesDb.champions_cup) {
    const cc = matchesDb.champions_cup;
    for (const [letter, gms] of Object.entries(cc.group_results || {})) {
      for (const raw of gms) {
        if ('ev' in raw && 'pos' in raw) {
          out.push({
            year,
            compLabel: 'Champions Cup',
            compKind: 'champions',
            stage: `Group ${letter}`,
            match: raw,
          });
        } else {
          const [hg, ag] = parseScorePair(raw.sc);
          out.push({
            year,
            compLabel: 'Champions Cup',
            compKind: 'champions',
            stage: `Group ${letter}`,
            match: {
              h: raw.h,
              a: raw.a,
              sc: raw.sc,
              hg,
              ag,
              pos: [0, 0],
              shots: [0, 0],
              sot: [0, 0],
              xg: [0, 0],
              ev: [],
              motm: null,
              ratings: {},
            },
          });
        }
      }
    }
    (cc.semis || []).forEach((km, idx) => {
      out.push({
        year,
        compLabel: 'Champions Cup',
        compKind: 'champions',
        stage: `SF ${idx + 1}`,
        match: knockoutToMatch(km),
      });
    });
    if (cc.final) {
      out.push({
        year,
        compLabel: 'Champions Cup',
        compKind: 'champions',
        stage: 'Final',
        match: knockoutToMatch(cc.final),
      });
    }
  }

  if (matchesDb.second_champions_cup) {
    const scc = matchesDb.second_champions_cup;
    for (const [letter, gms] of Object.entries(scc.group_results || {})) {
      for (const raw of gms) {
        if ('ev' in raw && 'pos' in raw) {
          out.push({
            year,
            compLabel: 'Second Champions Cup',
            compKind: 'second_champions',
            stage: `Group ${letter}`,
            match: raw,
          });
        } else {
          const [hg, ag] = parseScorePair(raw.sc);
          out.push({
            year,
            compLabel: 'Second Champions Cup',
            compKind: 'second_champions',
            stage: `Group ${letter}`,
            match: {
              h: raw.h,
              a: raw.a,
              sc: raw.sc,
              hg,
              ag,
              pos: [0, 0],
              shots: [0, 0],
              sot: [0, 0],
              xg: [0, 0],
              ev: [],
              motm: null,
              ratings: {},
            },
          });
        }
      }
    }
    (scc.semis || []).forEach((km, idx) => {
      out.push({
        year,
        compLabel: 'Second Champions Cup',
        compKind: 'second_champions',
        stage: `SF ${idx + 1}`,
        match: knockoutToMatch(km),
      });
    });
    if (scc.final) {
      out.push({
        year,
        compLabel: 'Second Champions Cup',
        compKind: 'second_champions',
        stage: 'Final',
        match: knockoutToMatch(scc.final),
      });
    }
  }

  if (matchesDb.cup) {
    const cwc = matchesDb.cup;
    for (const [letter, weeks] of Object.entries(cwc.group_results || {})) {
      weeks.forEach((wk, wIdx) => {
        for (const m of wk) {
          out.push({
            year,
            compLabel: 'Club World Cup',
            compKind: 'cup',
            stage: `Grp ${letter} W${wIdx + 1}`,
            match: m,
          });
        }
      });
    }
    for (const round of ['R64', 'R32', 'R16', 'QF', 'SF', 'FINAL']) {
      for (const km of cwc.knockout?.[round] || []) {
        out.push({
          year,
          compLabel: 'Club World Cup',
          compKind: 'cup',
          stage: round,
          match: knockoutToMatch(km),
        });
      }
    }
  }

  for (const cupData of Object.values(matchesDb.custom_cups || {})) {
    const label = cupData.shortName || cupData.name;
    for (const [grp, gms] of Object.entries(cupData.group_results || {})) {
      for (const m of gms || []) {
        out.push({
          year,
          compLabel: label,
          compKind: 'custom',
          stage: `Grp ${grp}`,
          match: m,
        });
      }
    }
    for (const [roundName, kms] of Object.entries(cupData.rounds || {})) {
      for (const km of kms || []) {
        out.push({
          year,
          compLabel: label,
          compKind: 'custom',
          stage: roundName,
          match: knockoutToMatch(km),
        });
      }
    }
  }

  if (matchesDb.world_cup) {
    const wc = matchesDb.world_cup;
    for (const [letter, weeks] of Object.entries(wc.group_results || {})) {
      weeks.forEach((wk, wIdx) => {
        for (const m of wk) {
          out.push({
            year,
            compLabel: 'World Cup',
            compKind: 'world_cup',
            stage: `Group ${letter} MD${wIdx + 1}`,
            match: m,
          });
        }
      });
    }
    for (const round of ['R16', 'QF', 'SF', 'THIRD_PLACE', 'FINAL'] as const) {
      for (const km of wc.knockout[round] || []) {
        out.push({
          year,
          compLabel: 'World Cup',
          compKind: 'world_cup',
          stage: round === 'THIRD_PLACE' ? '3rd Place' : round,
          match: knockoutToMatch(km),
        });
      }
    }
  }

  if (matchesDb.nations_league) {
    const nl = matchesDb.nations_league;
    for (const [grp, data] of Object.entries(nl.leagueA || {})) {
      for (const m of data.matches || []) {
        out.push({
          year,
          compLabel: 'European Nations League',
          compKind: 'nations_league',
          stage: `League A ${grp}`,
          match: m,
        });
      }
    }
    for (const [grp, data] of Object.entries(nl.leagueB || {})) {
      for (const m of data.matches || []) {
        out.push({
          year,
          compLabel: 'European Nations League',
          compKind: 'nations_league',
          stage: `League B ${grp}`,
          match: m,
        });
      }
    }
    if (nl.finalFour) {
      nl.finalFour.semis.forEach((km, idx) => {
        out.push({
          year,
          compLabel: 'European Nations League',
          compKind: 'nations_league',
          stage: `SF ${idx + 1}`,
          match: knockoutToMatch(km),
        });
      });
      if (nl.finalFour.third_place) {
        out.push({
          year,
          compLabel: 'European Nations League',
          compKind: 'nations_league',
          stage: '3rd Place',
          match: knockoutToMatch(nl.finalFour.third_place),
        });
      }
      out.push({
        year,
        compLabel: 'European Nations League',
        compKind: 'nations_league',
        stage: 'Final',
        match: knockoutToMatch(nl.finalFour.final),
      });
    }
  }

  if (matchesDb.allover_league) {
    const al = matchesDb.allover_league;
    for (const [grp, data] of Object.entries(al.groups || {})) {
      for (const m of data.matches || []) {
        out.push({
          year,
          compLabel: 'Allover World League',
          compKind: 'allover_league',
          stage: `Group ${grp}`,
          match: m,
        });
      }
    }
    if (al.knockout) {
      for (const round of ['QF', 'SF', 'FINAL'] as const) {
        for (const km of al.knockout[round] || []) {
          out.push({
            year,
            compLabel: 'Allover World League',
            compKind: 'allover_league',
            stage: round,
            match: knockoutToMatch(km),
          });
        }
      }
    }
  }

  return out;
}

export function computeGlobalClubRankings(
  state: StateFile,
  digest?: YearbookDigest | null
): GlobalClubRankRow[] {
  const posLookup: Record<string, number> = {};
  if (digest?.standings) {
    for (const [lgCode, data] of Object.entries(digest.standings)) {
      for (const row of data.table || []) {
        posLookup[`${lgCode}::${row.club}`] = row.pos;
      }
    }
  }

  const rows: GlobalClubRankRow[] = [];
  for (const [lgCode, lgInfo] of Object.entries(state.players || {})) {
    for (const [cname, club] of Object.entries(lgInfo.clubs || {})) {
      const players = club.players || [];
      const avgOvr = players.length
        ? Math.round((players.reduce((s, p) => s + p.overall, 0) / players.length) * 10) / 10
        : 0;
      const top11 = [...players].sort((a, b) => b.overall - a.overall).slice(0, 11);
      const top11Ovr = top11.length
        ? Math.round((top11.reduce((s, p) => s + p.overall, 0) / top11.length) * 10) / 10
        : 0;
      const squadValue = players.reduce((s, p) => s + (p.market_value || 0), 0);
      const customCount = Object.values(club.trophies?.custom_cups_titles || {}).reduce(
        (a, b) => a + b,
        0
      );
      const trophiesTotal =
        (club.trophies?.league_titles || 0) +
        (club.trophies?.tier2_titles || 0) +
        (club.trophies?.champions_cup_titles || 0) +
        (club.trophies?.second_champions_cup_titles || 0) +
        (club.trophies?.cwc_titles || 0) +
        customCount;
      const leaguePos = posLookup[`${lgCode}::${cname}`] ?? 99;
      const morale = club.morale ?? 75;
      const posBonus = leaguePos <= 16 ? Math.max(0, (17 - leaguePos) * 0.35) : 0;
      const powerScore =
        Math.round(
          (top11Ovr * 0.45 +
            avgOvr * 0.25 +
            club.reputation * 6.0 +
            (morale - 75) * 0.12 +
            posBonus +
            Math.min(8, trophiesTotal * 0.65)) *
            100
        ) / 100;

      rows.push({
        rank: 0,
        name: cname,
        league: lgCode,
        leagueName: lgInfo.name,
        tier: getLeagueTier(lgCode, lgInfo),
        powerScore,
        reputation: club.reputation,
        avgOvr,
        top11Ovr,
        morale,
        leaguePos,
        trophiesTotal,
        squadValue,
        style: club.playing_style,
        manager: club.manager?.name || 'Head Coach',
        colors: club.colors,
      });
    }
  }

  rows.sort(
    (a, b) =>
      b.powerScore - a.powerScore ||
      b.top11Ovr - a.top11Ovr ||
      b.reputation - a.reputation
  );
  rows.forEach((r, idx) => {
    r.rank = idx + 1;
  });
  return rows;
}

export function computePositionalRankings(
  state: StateFile,
  position: string,
  mode: 'now' | 'oat'
): PositionalRankRow[] {
  const rows: PositionalRankRow[] = [];

  for (const [lgCode, lgInfo] of Object.entries(state.players || {})) {
    for (const [cname, club] of Object.entries(lgInfo.clubs || {})) {
      for (const p of club.players || []) {
        if (position !== 'ALL' && p.position !== position) continue;
        if (mode === 'now') {
          const avgR = playerAvgRating(p);
          const s = p.season_stats;
          const apps = s?.apps || 0;
          const g = s?.goals || 0;
          const a = s?.assists || 0;
          const cs = s?.clean_sheets || 0;
          const sv = s?.saves || 0;
          const gc = s?.goals_conceded || 0;
          const kp = s?.key_passes || 0;
          const motm = s?.motm || 0;

          let contribBonus = 0;
          if (p.position === 'GK') {
            const svPerApp = apps > 0 ? sv / apps : 0;
            const savePctBonus = sv + gc > 0 ? Math.max(-0.5, ((sv / (sv + gc)) - 0.72) * 8) : 0;
            contribBonus = Math.max(
              -0.5,
              Math.min(6.5, cs * 0.28 + Math.min(2.2, svPerApp * 0.45) + savePctBonus + motm * 0.25)
            );
          } else if (p.position === 'CB') {
            contribBonus = Math.min(6.5, cs * 0.28 + motm * 0.35 + g * 0.14 + a * 0.1 + kp * 0.03);
          } else if (['LB', 'RB', 'LWB', 'RWB'].includes(p.position)) {
            contribBonus = Math.min(6.5, cs * 0.22 + a * 0.20 + kp * 0.04 + motm * 0.25 + g * 0.14);
          } else if (p.position === 'CDM') {
            contribBonus = Math.min(6.5, cs * 0.20 + kp * 0.05 + a * 0.18 + motm * 0.28 + g * 0.14);
          } else if (['CM', 'CAM', 'LM', 'RM'].includes(p.position)) {
            contribBonus = Math.min(6.5, a * 0.20 + kp * 0.05 + g * 0.16 + motm * 0.22);
          } else {
            contribBonus = Math.min(6.5, g * 0.18 + a * 0.12 + motm * 0.18);
          }

          const score =
            Math.round(
              (p.overall * 1.0 +
                (avgR > 0 ? Math.max(-2, (avgR - 6.5) * 3.5) : 0) +
                contribBonus) *
                100
            ) / 100;
          rows.push({
            rank: 0,
            id: p.id,
            name: p.name,
            position: p.position,
            status: 'active',
            club: cname,
            league: lgCode,
            age: p.age,
            currentOvr: p.overall,
            peakOvr: p.peak_overall ?? p.overall,
            peakYear: p.peak_overall_year,
            peakClub: p.peak_club,
            avgRating: avgR,
            apps,
            goals: g,
            assists: a,
            motm,
            cleanSheets: cs,
            saves: sv,
            goalsConceded: gc,
            keyPasses: kp,
            bdorWins: p.career_stats?.ballon_dor_wins || 0,
            chCupWins: p.career_stats?.champions_cup_wins || 0,
            score,
          });
        } else {
          const c = careerWithSeason(p);
          const peakOvr = p.peak_overall ?? p.overall;
          const isGk = p.position === 'GK';
          const isDef = ['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(p.position);
          const isMid = ['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(p.position);
          let rawStatScore = 0;
          if (isGk) {
            rawStatScore =
              (c.clean_sheets || 0) * 0.055 +
              (c.saves || 0) * 0.005 +
              (c.apps || 0) * 0.015 +
              (c.motm || 0) * 0.15;
          } else if (isDef) {
            rawStatScore =
              (c.clean_sheets || 0) * 0.05 +
              (c.apps || 0) * 0.014 +
              (c.motm || 0) * 0.15 +
              (c.assists || 0) * 0.032 +
              (c.goals || 0) * 0.035;
          } else if (isMid) {
            rawStatScore =
              (c.assists || 0) * 0.042 +
              (c.goals || 0) * 0.035 +
              (c.apps || 0) * 0.013 +
              (c.motm || 0) * 0.14 +
              (p.position === 'CDM' ? (c.clean_sheets || 0) * 0.035 : 0);
          } else {
            rawStatScore =
              (c.goals || 0) * 0.04 +
              (c.assists || 0) * 0.032 +
              (c.apps || 0) * 0.012 +
              (c.motm || 0) * 0.12;
          }
          const statScore = Math.min(20, rawStatScore);
          const score =
            Math.round(
              (peakOvr * 1.1 +
                statScore +
                (c.ballon_dor_wins || 0) * 7.5 +
                (c.champions_cup_wins || 0) * 2.5) *
                100
            ) / 100;
          rows.push({
            rank: 0,
            id: p.id,
            name: p.name,
            position: p.position,
            status: 'active',
            club: cname,
            league: lgCode,
            age: p.age,
            currentOvr: p.overall,
            peakOvr,
            peakYear: p.peak_overall_year,
            peakClub: p.peak_club,
            avgRating: playerAvgRating(p),
            apps: c.apps || 0,
            goals: c.goals || 0,
            assists: c.assists || 0,
            motm: c.motm || 0,
            cleanSheets: c.clean_sheets || 0,
            saves: c.saves || 0,
            goalsConceded: 0,
            keyPasses: p.season_stats?.key_passes || 0,
            bdorWins: c.ballon_dor_wins || 0,
            chCupWins: c.champions_cup_wins || 0,
            score,
          });
        }
      }
    }
  }

  if (mode === 'oat') {
    for (const rp of state.retired_players || []) {
      if (position !== 'ALL' && rp.position !== position) continue;
      const c = rp.career_stats;
      const peakOvr = rp.peak_overall ?? rp.overall_at_retirement;
      const isGk = rp.position === 'GK';
      const isDef = ['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(rp.position);
      const isMid = ['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(rp.position);
      let rawStatScore = 0;
      if (isGk) {
        rawStatScore =
          (c.clean_sheets || 0) * 0.055 +
          (c.saves || 0) * 0.005 +
          (c.apps || 0) * 0.015 +
          (c.motm || 0) * 0.15;
      } else if (isDef) {
        rawStatScore =
          (c.clean_sheets || 0) * 0.05 +
          (c.apps || 0) * 0.014 +
          (c.motm || 0) * 0.15 +
          (c.assists || 0) * 0.032 +
          (c.goals || 0) * 0.035;
      } else if (isMid) {
        rawStatScore =
          (c.assists || 0) * 0.042 +
          (c.goals || 0) * 0.035 +
          (c.apps || 0) * 0.013 +
          (c.motm || 0) * 0.14 +
          (rp.position === 'CDM' ? (c.clean_sheets || 0) * 0.035 : 0);
      } else {
        rawStatScore =
          (c.goals || 0) * 0.04 +
          (c.assists || 0) * 0.032 +
          (c.apps || 0) * 0.012 +
          (c.motm || 0) * 0.12;
      }
      const statScore = Math.min(20, rawStatScore);
      const score =
        Math.round(
          (peakOvr * 1.1 +
            statScore +
            (c.ballon_dor_wins || 0) * 7.5 +
            (c.champions_cup_wins || 0) * 2.5) *
            100
        ) / 100;

      const histRatings = (c.season_history || []).filter((sh) => sh.avg_rating > 0);
      const careerAvg = histRatings.length
        ? Math.round(
            (histRatings.reduce((s, sh) => s + sh.avg_rating, 0) / histRatings.length) * 100
          ) / 100
        : 0;

      rows.push({
        rank: 0,
        id: rp.id,
        name: rp.name,
        position: rp.position,
        status: 'retired',
        club: rp.club_at_retirement,
        league: rp.league_at_retirement,
        age: rp.age_at_retirement,
        retiredYear: rp.retired_year,
        currentOvr: rp.overall_at_retirement,
        peakOvr,
        peakYear: rp.peak_overall_year,
        peakClub: rp.peak_club,
        avgRating: careerAvg,
        apps: c.apps || 0,
        goals: c.goals || 0,
        assists: c.assists || 0,
        motm: c.motm || 0,
        cleanSheets: c.clean_sheets || 0,
        saves: c.saves || 0,
        goalsConceded: 0,
        keyPasses: 0,
        bdorWins: c.ballon_dor_wins || 0,
        chCupWins: c.champions_cup_wins || 0,
        score,
      });
    }
  }

  rows.sort(
    (a, b) =>
      b.score - a.score ||
      b.peakOvr - a.peakOvr ||
      b.goals + b.assists - (a.goals + a.assists)
  );
  rows.forEach((r, idx) => {
    r.rank = idx + 1;
  });
  return rows;
}

export function getPlayerPositionalRanks(
  state: StateFile,
  playerName: string,
  position: string,
  retired = false
): {
  nowRank: number | null;
  nowTotal: number;
  oatRank: number | null;
  oatTotal: number;
} {
  const nowList = retired ? [] : computePositionalRankings(state, position, 'now');
  const oatList = computePositionalRankings(state, position, 'oat');
  const nowIdx = nowList.findIndex((r) => r.name === playerName);
  const oatIdx = oatList.findIndex((r) => r.name === playerName);
  return {
    nowRank: nowIdx >= 0 ? nowIdx + 1 : null,
    nowTotal: nowList.length,
    oatRank: oatIdx >= 0 ? oatIdx + 1 : null,
    oatTotal: oatList.length,
  };
}

export function getLeaguePastWinners(state: StateFile, lgCode: string) {
  return [...(state.history || [])]
    .reverse()
    .filter((h) => Boolean(h.league_champions?.[lgCode]))
    .map((h) => ({
      year: h.year,
      champion: h.league_champions[lgCode],
      awards: h.award_winners?.league_awards?.[lgCode] || null,
    }));
}

export function getChampionsCupPastWinners(state: StateFile) {
  return [...(state.history || [])]
    .reverse()
    .filter((h) => Boolean(h.champions_cup_champion))
    .map((h) => ({
      year: h.year,
      champion: h.champions_cup_champion!,
      runnerUp: h.champions_cup_runner_up || null,
      goldenBoot: h.award_winners?.champions_golden_boot || null,
      mvp: h.award_winners?.champions_mvp || null,
      goldenGlove: h.award_winners?.champions_golden_glove || null,
    }));
}

export function getSecondChampionsCupPastWinners(state: StateFile) {
  return [...(state.history || [])]
    .reverse()
    .filter((h) => Boolean(h.second_champions_cup_champion))
    .map((h) => ({
      year: h.year,
      champion: h.second_champions_cup_champion!,
      runnerUp: h.second_champions_cup_runner_up || null,
      goldenBoot: h.award_winners?.second_champions_golden_boot || null,
      mvp: h.award_winners?.second_champions_mvp || null,
      goldenGlove: h.award_winners?.second_champions_golden_glove || null,
    }));
}

export function getCwcPastWinners(state: StateFile) {
  return [...(state.history || [])]
    .reverse()
    .filter((h) => Boolean(h.cup_champion))
    .map((h) => ({
      year: h.year,
      champion: h.cup_champion!,
      runnerUp: h.cup_runner_up || null,
      goldenBoot: h.award_winners?.cwc_golden_boot || null,
    }));
}

export function getCustomCupPastWinners(state: StateFile, cupId: string) {
  return [...(state.history || [])]
    .reverse()
    .filter((h) => Boolean(h.custom_cup_champions?.[cupId]))
    .map((h) => ({
      year: h.year,
      champion: h.custom_cup_champions![cupId],
      runnerUp: h.custom_cup_runners_up?.[cupId] || null,
    }));
}

export function getWorldCupPastWinners(state: StateFile) {
  return [...(state.history || [])]
    .reverse()
    .filter((h) => Boolean(h.world_cup_champion))
    .map((h) => ({
      year: h.year,
      champion: h.world_cup_champion!,
      runnerUp: h.world_cup_runner_up || null,
      awards: h.award_winners?.world_cup_awards || null,
    }));
}

export function getNationsLeaguePastWinners(state: StateFile) {
  return [...(state.history || [])]
    .reverse()
    .filter((h) => Boolean(h.nations_league_champion))
    .map((h) => ({
      year: h.year,
      champion: h.nations_league_champion!,
      awards: h.award_winners?.nations_league_awards || null,
    }));
}

export function getAlloverLeaguePastWinners(state: StateFile) {
  return [...(state.history || [])]
    .reverse()
    .filter((h) => Boolean(h.allover_league_champion))
    .map((h) => ({
      year: h.year,
      champion: h.allover_league_champion!,
      awards: h.award_winners?.allover_league_awards || null,
    }));
}

export function computeWorldNationRankings(state: StateFile) {
  const nations = Object.values(state.nations || {});
  const cycle = state.international_cycle?.active ? state.international_cycle : null;
  const enlGroupByNation: Record<string, string> = {};
  const awlGroupByNation: Record<string, string> = {};
  if (cycle) {
    for (const [grp, bucket] of Object.entries(cycle.nationsLeague.leagueA || {})) {
      for (const team of bucket.teams || []) enlGroupByNation[team] = `A · ${grp}`;
    }
    for (const [grp, bucket] of Object.entries(cycle.nationsLeague.leagueB || {})) {
      for (const team of bucket.teams || []) enlGroupByNation[team] = `B · ${grp}`;
    }
    for (const [grp, bucket] of Object.entries(cycle.alloverLeague.groups || {})) {
      for (const team of bucket.teams || []) awlGroupByNation[team] = grp;
    }
  }

  return nations
    .sort((a, b) => a.world_rank - b.world_rank || b.ranking_points - a.ranking_points)
    .map((n) => {
      const isEurope = n.confederation === 'Europe';
      const division = isEurope ? n.nations_league_division || null : null;
      const awlGroup = !isEurope ? awlGroupByNation[n.name] || null : null;
      const regionalLeague = isEurope
        ? `ENL League ${division || 'B'}`
        : awlGroup
        ? `Allover League · Grp ${awlGroup}`
        : 'Allover World League';
      return {
        rank: n.world_rank,
        name: n.name,
        code: n.code,
        confederation: n.confederation,
        domesticLeague: n.domesticLeague || null,
        points: n.ranking_points,
        division,
        awlGroup,
        enlGroup: isEurope ? enlGroupByNation[n.name] || null : null,
        regionalLeague,
        style: n.playing_style,
        manager: n.manager?.name || 'National Coach',
        morale: n.morale ?? 75,
        worldCupTitles: n.trophies?.world_cup_titles || 0,
        worldCupFinals: n.trophies?.world_cup_finals || 0,
        nationsLeagueTitles: n.trophies?.nations_league_titles || 0,
        alloverLeagueTitles: n.trophies?.allover_league_titles || 0,
        colors: n.colors,
      };
    });
}

export function getAwardPastWinners(state: StateFile) {
  const hist = [...(state.history || [])].reverse();
  return {
    ballonDor: hist
      .filter((h) => Boolean(h.ballon_dor))
      .map((h) => ({
        year: h.year,
        winner: h.ballon_dor!,
        podium: h.award_winners?.ballon_dor_podium || [],
      })),
    worldGoldenBoot: hist
      .filter((h) => Boolean(h.award_winners?.golden_boot))
      .map((h) => ({
        year: h.year,
        ...h.award_winners!.golden_boot!,
      })),
    managerOfSeason: hist
      .filter((h) => Boolean(h.award_winners?.manager_of_season))
      .map((h) => ({
        year: h.year,
        ...h.award_winners!.manager_of_season!,
      })),
    leagueHistory: hist,
  };
}

export interface ClubH2HResult {
  matches: NormalizedSeasonMatch[];
  winsA: number;
  draws: number;
  winsB: number;
  goalsA: number;
  goalsB: number;
  biggestWinA: { score: string; year: number; margin: number } | null;
  biggestWinB: { score: string; year: number; margin: number } | null;
  scannedSeasons: number;
}

export interface ScanH2HOptions {
  signal?: AbortSignal;
  onProgress?: (progress: { scanned: number; total: number; found: number; currentYear: number }) => void;
}

// Session-level memory cache so 200-year saves load once and stay instantaneous
const matchesCacheBySaveYear = new Map<string, NormalizedSeasonMatch[]>();
const clubMapCacheBySaveYear = new Map<string, Record<string, string>>();

export async function scanClubH2H(
  clubA: string,
  clubB: string,
  saveId: string | undefined,
  years: number[],
  currentYear: number,
  currentMatchesDb: MatchesDatabase | null,
  options?: ScanH2HOptions
): Promise<ClubH2HResult> {
  const matches: NormalizedSeasonMatch[] = [];
  const visitedYears = new Set<number>();
  const totalYearsCount = Math.max(1, (years.length > 0 ? years.length : 1));

  const processMatches = (seasonMatches: NormalizedSeasonMatch[], yr: number) => {
    if (visitedYears.has(yr)) return;
    visitedYears.add(yr);
    for (const nm of seasonMatches) {
      const m = nm.match;
      if ((m.h === clubA && m.a === clubB) || (m.h === clubB && m.a === clubA)) {
        matches.push(nm);
      }
    }
  };

  if (currentMatchesDb) {
    const curCacheKey = `${saveId || 'current'}_${currentYear}`;
    let curMatches = matchesCacheBySaveYear.get(curCacheKey);
    if (!curMatches) {
      curMatches = extractAllMatchesFromDb(currentMatchesDb, currentYear);
      matchesCacheBySaveYear.set(curCacheKey, curMatches);
    }
    processMatches(curMatches, currentYear);
    options?.onProgress?.({
      scanned: 1,
      total: totalYearsCount,
      found: matches.length,
      currentYear,
    });
  }

  if (saveId && years.length > 0) {
    let count = 0;
    for (const yr of years) {
      if (options?.signal?.aborted) break;
      if (visitedYears.has(yr)) continue;

      const cacheKey = `${saveId}_${yr}`;
      let seasonMatches = matchesCacheBySaveYear.get(cacheKey);
      if (!seasonMatches) {
        const b = await loadSeasonBundle(saveId, yr);
        if (b?.matchesDb) {
          seasonMatches = extractAllMatchesFromDb(b.matchesDb, yr);
          matchesCacheBySaveYear.set(cacheKey, seasonMatches);
        }
      }

      if (seasonMatches) {
        processMatches(seasonMatches, yr);
      } else {
        visitedYears.add(yr);
      }

      count++;
      options?.onProgress?.({
        scanned: visitedYears.size,
        total: totalYearsCount,
        found: matches.length,
        currentYear: yr,
      });

      // Yield to the main thread every 4 seasons so UI stays smooth & responsive
      if (count % 4 === 0) {
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }
  }

  matches.sort((a, b) => b.year - a.year);

  let winsA = 0;
  let draws = 0;
  let winsB = 0;
  let goalsA = 0;
  let goalsB = 0;
  let biggestWinA: { score: string; year: number; margin: number } | null = null;
  let biggestWinB: { score: string; year: number; margin: number } | null = null;

  for (const nm of matches) {
    const m = nm.match;
    const isAHome = m.h === clubA;
    const gA = isAHome ? m.hg : m.ag;
    const gB = isAHome ? m.ag : m.hg;
    goalsA += gA;
    goalsB += gB;

    if (gA > gB || m.winner === clubA) {
      winsA++;
      const margin = gA - gB;
      if (!biggestWinA || margin > biggestWinA.margin) {
        biggestWinA = { score: `${gA}-${gB}`, year: nm.year, margin };
      }
    } else if (gB > gA || m.winner === clubB) {
      winsB++;
      const margin = gB - gA;
      if (!biggestWinB || margin > biggestWinB.margin) {
        biggestWinB = { score: `${gB}-${gA}`, year: nm.year, margin };
      }
    } else {
      draws++;
    }
  }

  return {
    matches,
    winsA,
    draws,
    winsB,
    goalsA,
    goalsB,
    biggestWinA,
    biggestWinB,
    scannedSeasons: visitedYears.size,
  };
}

export interface PlayerH2HMatchRow {
  year: number;
  compLabel: string;
  stage: string;
  sameTeam: boolean;
  sideA: 'H' | 'A';
  sideB: 'H' | 'A';
  ratingA: number;
  ratingB: number;
  goalsA: number;
  assistsA: number;
  goalsB: number;
  assistsB: number;
  winnerSide: 'A' | 'B' | 'D' | 'SAME';
  match: MatchResult;
}

export interface PlayerH2HResult {
  matches: PlayerH2HMatchRow[];
  oppositeCount: number;
  teammateCount: number;
  winsA: number;
  draws: number;
  winsB: number;
  statsAInH2H: { apps: number; goals: number; assists: number; motm: number; avgRating: number };
  statsBInH2H: { apps: number; goals: number; assists: number; motm: number; avgRating: number };
  scannedSeasons: number;
}

function resolvePlayerCareerSpan(playerName: string, st: StateFile, curYear: number): [number, number] {
  // Check active
  for (const lg of Object.values(st.players || {})) {
    for (const club of Object.values(lg.clubs || {})) {
      for (const p of club.players || []) {
        if (p.name === playerName) {
          let minYr = curYear - Math.max(0, p.age - 16);
          let maxYr = curYear;
          for (const sh of p.career_stats?.season_history || []) {
            minYr = Math.min(minYr, sh.year);
            maxYr = Math.max(maxYr, sh.year);
          }
          return [minYr, maxYr];
        }
      }
    }
  }
  // Check retired
  for (const rp of st.retired_players || []) {
    if (rp.name === playerName) {
      let maxYr = rp.retired_year || curYear;
      let minYr = maxYr - Math.max(0, rp.age_at_retirement - 16);
      for (const sh of rp.career_stats?.season_history || []) {
        minYr = Math.min(minYr, sh.year);
        maxYr = Math.max(maxYr, sh.year);
      }
      return [minYr, maxYr];
    }
  }
  return [curYear - 30, curYear];
}

export async function scanPlayerH2H(
  playerA: string,
  playerB: string,
  saveId: string | undefined,
  years: number[],
  currentYear: number,
  currentState: StateFile,
  currentMatchesDb: MatchesDatabase | null,
  options?: ScanH2HOptions
): Promise<PlayerH2HResult> {
  const matches: PlayerH2HMatchRow[] = [];
  const visitedYears = new Set<number>();

  // ⚡ SMART PRUNING: Calculate career overlap between Player A and Player B.
  // If their careers never overlapped, they could never have shared a pitch!
  const spanA = resolvePlayerCareerSpan(playerA, currentState, currentYear);
  const spanB = resolvePlayerCareerSpan(playerB, currentState, currentYear);
  const overlapMin = Math.max(spanA[0], spanB[0]);
  const overlapMax = Math.min(spanA[1], spanB[1]);

  if (overlapMax < overlapMin) {
    // 100% mathematically impossible to have played together. Return in 0ms!
    return {
      matches: [],
      oppositeCount: 0,
      teammateCount: 0,
      winsA: 0,
      draws: 0,
      winsB: 0,
      statsAInH2H: { apps: 0, goals: 0, assists: 0, motm: 0, avgRating: 0 },
      statsBInH2H: { apps: 0, goals: 0, assists: 0, motm: 0, avgRating: 0 },
      scannedSeasons: 0,
    };
  }

  // Filter only years within their career overlap
  const candidateYears = (years.length > 0 ? years : [currentYear]).filter(
    (yr) => yr >= overlapMin && yr <= overlapMax
  );
  const totalYearsCount = Math.max(1, candidateYears.length);

  const clubMapForState = (st: StateFile): Record<string, string> => {
    const map: Record<string, string> = {};
    for (const lg of Object.values(st.players || {})) {
      for (const [cname, club] of Object.entries(lg.clubs || {})) {
        for (const p of club.players || []) {
          map[p.name] = cname;
          if (p.nationality) map[`__NAT__::${p.name}`] = p.nationality;
        }
      }
    }
    for (const rp of st.retired_players || []) {
      if (rp.nationality) map[`__NAT__::${rp.name}`] = rp.nationality;
    }
    for (const nat of Object.values(st.nations || {})) {
      for (const rp of nat.reserve_players || []) {
        map[rp.name] = nat.name;
        map[`__NAT__::${rp.name}`] = nat.name;
      }
    }
    return map;
  };

  const scanSeasonMatches = (
    seasonMatches: NormalizedSeasonMatch[],
    pClub: Record<string, string>,
    yr: number
  ) => {
    if (visitedYears.has(yr)) return;
    visitedYears.add(yr);

    for (const nm of seasonMatches) {
      const m = nm.match;
      const rA = m.ratings?.[playerA];
      const rB = m.ratings?.[playerB];
      if (rA === undefined || rB === undefined) continue;

      let sideA: 'H' | 'A' | null = null;
      let sideB: 'H' | 'A' | null = null;
      let goalsA = 0;
      let assistsA = 0;
      let goalsB = 0;
      let assistsB = 0;

      for (const ev of m.ev || []) {
        if (ev[1] === 'G') {
          if (ev[3] === playerA) {
            goalsA++;
            sideA = ev[2];
          }
          if (ev[4] === playerA) {
            assistsA++;
            sideA = ev[2];
          }
          if (ev[3] === playerB) {
            goalsB++;
            sideB = ev[2];
          }
          if (ev[4] === playerB) {
            assistsB++;
            sideB = ev[2];
          }
        } else if (ev[1] === 'Y' || ev[1] === 'R' || ev[1] === 'I') {
          if (ev[3] === playerA) sideA = ev[2];
          if (ev[3] === playerB) sideB = ev[2];
        } else if (ev[1] === 'S') {
          if (ev[3] === playerA || ev[4] === playerA) sideA = ev[2];
          if (ev[3] === playerB || ev[4] === playerB) sideB = ev[2];
        }
      }

      if (!sideA) {
        const isIntl = nm.compKind === 'world_cup' || nm.compKind === 'nations_league' || nm.compKind === 'allover_league';
        const cA = isIntl ? (pClub[`__NAT__::${playerA}`] || pClub[playerA]) : pClub[playerA];
        if (cA === m.h) sideA = 'H';
        else if (cA === m.a) sideA = 'A';
      }
      if (!sideB) {
        const isIntl = nm.compKind === 'world_cup' || nm.compKind === 'nations_league' || nm.compKind === 'allover_league';
        const cB = isIntl ? (pClub[`__NAT__::${playerB}`] || pClub[playerB]) : pClub[playerB];
        if (cB === m.h) sideB = 'H';
        else if (cB === m.a) sideB = 'A';
      }

      const resolvedA = sideA || 'H';
      const resolvedB = sideB || 'A';
      const sameTeam = resolvedA === resolvedB;

      let winnerSide: 'A' | 'B' | 'D' | 'SAME' = 'SAME';
      if (!sameTeam) {
        const winClub =
          m.winner || (m.hg > m.ag ? m.h : m.ag > m.hg ? m.a : null);
        if (!winClub) winnerSide = 'D';
        else {
          const aClub = resolvedA === 'H' ? m.h : m.a;
          winnerSide = winClub === aClub ? 'A' : 'B';
        }
      }

      matches.push({
        year: yr,
        compLabel: nm.compLabel,
        stage: nm.stage,
        sameTeam,
        sideA: resolvedA,
        sideB: resolvedB,
        ratingA: rA,
        ratingB: rB,
        goalsA,
        assistsA,
        goalsB,
        assistsB,
        winnerSide,
        match: m,
      });
    }
  };

  if (currentMatchesDb && currentYear >= overlapMin && currentYear <= overlapMax) {
    const curCacheKey = `${saveId || 'current'}_${currentYear}`;
    let curMatches = matchesCacheBySaveYear.get(curCacheKey);
    if (!curMatches) {
      curMatches = extractAllMatchesFromDb(currentMatchesDb, currentYear);
      matchesCacheBySaveYear.set(curCacheKey, curMatches);
    }
    const pClub = clubMapForState(currentState);
    clubMapCacheBySaveYear.set(curCacheKey, pClub);
    scanSeasonMatches(curMatches, pClub, currentYear);
    options?.onProgress?.({
      scanned: 1,
      total: totalYearsCount,
      found: matches.length,
      currentYear,
    });
  }

  if (saveId && candidateYears.length > 0) {
    let count = 0;
    for (const yr of candidateYears) {
      if (options?.signal?.aborted) break;
      if (visitedYears.has(yr)) continue;

      const cacheKey = `${saveId}_${yr}`;
      let seasonMatches = matchesCacheBySaveYear.get(cacheKey);
      let pClub = clubMapCacheBySaveYear.get(cacheKey);

      if (!seasonMatches || !pClub) {
        const b = await loadSeasonBundle(saveId, yr);
        if (b?.matchesDb && b.state) {
          seasonMatches = extractAllMatchesFromDb(b.matchesDb, yr);
          pClub = clubMapForState(b.state);
          matchesCacheBySaveYear.set(cacheKey, seasonMatches);
          clubMapCacheBySaveYear.set(cacheKey, pClub);
        }
      }

      if (seasonMatches && pClub) {
        scanSeasonMatches(seasonMatches, pClub, yr);
      } else {
        visitedYears.add(yr);
      }

      count++;
      options?.onProgress?.({
        scanned: visitedYears.size,
        total: totalYearsCount,
        found: matches.length,
        currentYear: yr,
      });

      if (count % 4 === 0) {
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }
  }

  matches.sort((a, b) => b.year - a.year);

  let oppositeCount = 0;
  let teammateCount = 0;
  let winsA = 0;
  let draws = 0;
  let winsB = 0;
  let sumRA = 0;
  let sumRB = 0;
  let gA = 0;
  let aA = 0;
  let mA = 0;
  let gB = 0;
  let aB = 0;
  let mB = 0;

  for (const row of matches) {
    if (row.sameTeam) teammateCount++;
    else {
      oppositeCount++;
      if (row.winnerSide === 'A') winsA++;
      else if (row.winnerSide === 'B') winsB++;
      else draws++;
    }
    sumRA += row.ratingA;
    sumRB += row.ratingB;
    gA += row.goalsA;
    aA += row.assistsA;
    if (row.match.motm === playerA) mA++;
    gB += row.goalsB;
    aB += row.assistsB;
    if (row.match.motm === playerB) mB++;
  }

  return {
    matches,
    oppositeCount,
    teammateCount,
    winsA,
    draws,
    winsB,
    statsAInH2H: {
      apps: matches.length,
      goals: gA,
      assists: aA,
      motm: mA,
      avgRating: matches.length ? Math.round((sumRA / matches.length) * 100) / 100 : 0,
    },
    statsBInH2H: {
      apps: matches.length,
      goals: gB,
      assists: aB,
      motm: mB,
      avgRating: matches.length ? Math.round((sumRB / matches.length) * 100) / 100 : 0,
    },
    scannedSeasons: visitedYears.size,
  };
}

export interface PlayerCatalogItem {
  name: string;
  id: string;
  position: string;
  nationality: string;
  status: 'active' | 'retired';
  club: string;
  league: string;
  currentOvr: number;
  peakOvr: number;
  peakYear?: number;
  peakClub?: string;
  age: number;
  apps: number;
  goals: number;
  assists: number;
  xg: number;
  motm: number;
  bdorWins: number;
  chCupWins: number;
  intlCaps: number;
  intlGoals: number;
  intlAssists: number;
  intlTrophies: number;
  intlAvgRating: number;
  internationalRetired: boolean;
  retiredYear?: number;
}

export function buildAllPlayersCatalog(state: StateFile): PlayerCatalogItem[] {
  const out: PlayerCatalogItem[] = [];
  for (const [lgCode, lgInfo] of Object.entries(state.players || {})) {
    for (const [cname, club] of Object.entries(lgInfo.clubs || {})) {
      for (const p of club.players || []) {
        const c = careerWithSeason(p);
        let maxHist = p.overall;
        for (const sh of p.career_stats?.season_history || []) {
          if ((sh.overall || 0) > maxHist) maxHist = sh.overall;
        }
        const resolvedPeak = Math.max(p.peak_overall ?? 0, maxHist);
        const ist = p.internationalStats;
        const intlAvgRating =
          ist && (ist.rating_count || 0) > 0
            ? Math.round((ist.rating_sum / ist.rating_count) * 100) / 100
            : 0;
        out.push({
          name: p.name,
          id: p.id,
          position: p.position,
          nationality: normalizeNationality(p.nationality, lgCode, p.id || p.name),
          status: 'active',
          club: cname,
          league: lgCode,
          currentOvr: p.overall,
          peakOvr: resolvedPeak,
          peakYear: p.peak_overall_year,
          peakClub: p.peak_club,
          age: p.age,
          apps: c.apps || 0,
          goals: c.goals || 0,
          assists: c.assists || 0,
          xg: c.xg || 0,
          motm: c.motm || 0,
          bdorWins: c.ballon_dor_wins || 0,
          chCupWins: c.champions_cup_wins || 0,
          intlCaps: ist?.caps || 0,
          intlGoals: ist?.goals || 0,
          intlAssists: ist?.assists || 0,
          intlTrophies: ist?.tournament_trophies || 0,
          intlAvgRating,
          internationalRetired: Boolean(p.internationalRetired),
        });
      }
    }
  }
  for (const rp of state.retired_players || []) {
    const c = rp.career_stats;
    let maxHist = rp.overall_at_retirement;
    for (const sh of rp.career_stats?.season_history || []) {
      if ((sh.overall || 0) > maxHist) maxHist = sh.overall;
    }
    const resolvedPeak = Math.max(rp.peak_overall ?? 0, maxHist);
    const ist = rp.internationalStats;
    const intlAvgRating =
      ist && (ist.rating_count || 0) > 0
        ? Math.round((ist.rating_sum / ist.rating_count) * 100) / 100
        : 0;
    out.push({
      name: rp.name,
      id: rp.id,
      position: rp.position,
      nationality: normalizeNationality(rp.nationality, rp.league_at_retirement, rp.id || rp.name),
      status: 'retired',
      club: rp.club_at_retirement,
      league: rp.league_at_retirement,
      currentOvr: rp.overall_at_retirement,
      peakOvr: resolvedPeak,
      peakYear: rp.peak_overall_year,
      peakClub: rp.peak_club,
      age: rp.age_at_retirement,
      apps: c.apps || 0,
      goals: c.goals || 0,
      assists: c.assists || 0,
      xg: c.xg || 0,
      motm: c.motm || 0,
      bdorWins: c.ballon_dor_wins || 0,
      chCupWins: c.champions_cup_wins || 0,
      intlCaps: ist?.caps || 0,
      intlGoals: ist?.goals || 0,
      intlAssists: ist?.assists || 0,
      intlTrophies: ist?.tournament_trophies || 0,
      intlAvgRating,
      internationalRetired: true,
      retiredYear: rp.retired_year,
    });
  }
  out.sort((a, b) => b.peakOvr - a.peakOvr || b.goals - a.goals);
  return out;
}

export interface InternationalLeaderRow {
  name: string;
  id: string;
  nation: string;
  position: string;
  status: 'active' | 'retired';
  club: string;
  league: string;
  caps: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  motm: number;
  avgRating: number;
  worldCupWins: number;
  worldCupGoals: number;
  trophies: number;
  debutYear?: number;
  debutAge?: number;
}

export function computeAllTimeInternationalLeaders(state: StateFile): {
  mostCaps: InternationalLeaderRow[];
  topScorers: InternationalLeaderRow[];
  topAssists: InternationalLeaderRow[];
  mostCleanSheets: InternationalLeaderRow[];
  youngestDebutants: InternationalLeaderRow[];
  mostTrophies: InternationalLeaderRow[];
} {
  const curYear = state.meta?.year || 2026;
  const rows: InternationalLeaderRow[] = [];
  const seen = new Set<string>();

  const pushPlayer = (
    p: Player | RetiredPlayer,
    status: 'active' | 'retired',
    club: string,
    league: string,
    ageRef: number,
    yearRef: number
  ) => {
    const key = p.id || p.name;
    if (seen.has(key)) return;
    const ist = p.internationalStats;
    if (!ist || (ist.caps || 0) <= 0) return;
    seen.add(key);

    const nation = normalizeNationality(p.nationality, league, key);
    const history = ist.call_up_history || [];
    const firstCallUpYear = history.length
      ? Math.min(...history.map((c) => c.year))
      : undefined;
    const debutAge =
      firstCallUpYear !== undefined
        ? Math.max(15, ageRef - Math.max(0, yearRef - firstCallUpYear))
        : undefined;

    rows.push({
      name: p.name,
      id: p.id,
      nation,
      position: p.position,
      status,
      club,
      league,
      caps: ist.caps || 0,
      goals: ist.goals || 0,
      assists: ist.assists || 0,
      cleanSheets: ist.clean_sheets || 0,
      motm: ist.motm || 0,
      avgRating:
        (ist.rating_count || 0) > 0
          ? Math.round((ist.rating_sum / ist.rating_count) * 100) / 100
          : 0,
      worldCupWins: ist.world_cup_wins || 0,
      worldCupGoals: ist.world_cup_goals || 0,
      trophies: ist.tournament_trophies || 0,
      debutYear: firstCallUpYear,
      debutAge,
    });
  };

  for (const [lgCode, lgInfo] of Object.entries(state.players || {})) {
    for (const [cname, club] of Object.entries(lgInfo.clubs || {})) {
      for (const p of club.players || []) {
        pushPlayer(p, 'active', cname, lgCode, p.age, curYear);
      }
    }
  }
  for (const nat of Object.values(state.nations || {})) {
    for (const rp of nat.reserve_players || []) {
      pushPlayer(
        rp,
        'active',
        rp.domestic_club_label || `${nat.name} Reserves`,
        nat.domesticLeague || 'NAT',
        rp.age,
        curYear
      );
    }
  }
  for (const rp of state.retired_players || []) {
    pushPlayer(
      rp,
      'retired',
      rp.club_at_retirement,
      rp.league_at_retirement,
      rp.age_at_retirement,
      rp.retired_year || curYear
    );
  }

  return {
    mostCaps: [...rows].sort((a, b) => b.caps - a.caps || b.goals - a.goals).slice(0, 25),
    topScorers: [...rows]
      .filter((r) => r.goals > 0)
      .sort((a, b) => b.goals - a.goals || b.caps - a.caps)
      .slice(0, 25),
    topAssists: [...rows]
      .filter((r) => r.assists > 0)
      .sort((a, b) => b.assists - a.assists || b.caps - a.caps)
      .slice(0, 25),
    mostCleanSheets: [...rows]
      .filter((r) => r.cleanSheets > 0)
      .sort((a, b) => b.cleanSheets - a.cleanSheets || b.caps - a.caps)
      .slice(0, 20),
    youngestDebutants: [...rows]
      .filter((r) => r.debutAge !== undefined)
      .sort((a, b) => (a.debutAge ?? 99) - (b.debutAge ?? 99) || b.caps - a.caps)
      .slice(0, 20),
    mostTrophies: [...rows]
      .filter((r) => r.trophies > 0)
      .sort((a, b) => b.trophies - a.trophies || b.worldCupWins - a.worldCupWins || b.caps - a.caps)
      .slice(0, 20),
  };
}

export async function scanNationH2H(
  nationA: string,
  nationB: string,
  saveId: string | undefined,
  years: number[],
  currentYear: number,
  currentMatchesDb: MatchesDatabase | null,
  options?: ScanH2HOptions
): Promise<ClubH2HResult> {
  const full = await scanClubH2H(
    nationA,
    nationB,
    saveId,
    years,
    currentYear,
    currentMatchesDb,
    options
  );
  const intlMatches = full.matches.filter(
    (nm) =>
      nm.compKind === 'world_cup' ||
      nm.compKind === 'nations_league' ||
      nm.compKind === 'allover_league'
  );
  let winsA = 0;
  let draws = 0;
  let winsB = 0;
  let goalsA = 0;
  let goalsB = 0;
  let biggestWinA: { score: string; year: number; margin: number } | null = null;
  let biggestWinB: { score: string; year: number; margin: number } | null = null;

  for (const nm of intlMatches) {
    const m = nm.match;
    const isAHome = m.h === nationA;
    const gA = isAHome ? m.hg : m.ag;
    const gB = isAHome ? m.ag : m.hg;
    goalsA += gA;
    goalsB += gB;
    if (gA > gB || m.winner === nationA) {
      winsA++;
      const margin = gA - gB;
      if (!biggestWinA || margin > biggestWinA.margin) {
        biggestWinA = { score: `${gA}-${gB}`, year: nm.year, margin };
      }
    } else if (gB > gA || m.winner === nationB) {
      winsB++;
      const margin = gB - gA;
      if (!biggestWinB || margin > biggestWinB.margin) {
        biggestWinB = { score: `${gB}-${gA}`, year: nm.year, margin };
      }
    } else {
      draws++;
    }
  }

  return {
    matches: intlMatches,
    winsA,
    draws,
    winsB,
    goalsA,
    goalsB,
    biggestWinA,
    biggestWinB,
    scannedSeasons: full.scannedSeasons,
  };
}

export function findClubObj(
  state: StateFile,
  clubName: string
): { club: Club; league: string } | null {
  for (const [lgCode, lgInfo] of Object.entries(state.players || {})) {
    if (lgInfo.clubs?.[clubName]) {
      return { club: lgInfo.clubs[clubName], league: lgCode };
    }
  }
  return null;
}

export function findActiveOrRetiredPlayer(
  state: StateFile,
  name: string
): { active?: Player; retired?: RetiredPlayer } {
  for (const lgInfo of Object.values(state.players || {})) {
    for (const club of Object.values(lgInfo.clubs || {})) {
      const f = club.players.find((p) => p.name === name);
      if (f) return { active: f };
    }
  }
  const r = (state.retired_players || []).find((rp) => rp.name === name);
  return r ? { retired: r } : {};
}
