import { getLeagueTier } from './constants';
import { playerAvgRating } from './generator';
import type {
  GoldenBoyCandidate,
  MatchesDatabase,
  Player,
  StateFile,
  TeamOfTheSeasonPlayer,
  TeamOfTheSeasonXI,
} from '../types/gcff';

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function deriveSeasonGamesMap(state: StateFile): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [lgCode, lgInfo] of Object.entries(state.players || {})) {
    const n = Object.keys(lgInfo.clubs || {}).length;
    out[lgCode] = Math.max(10, (n - 1) * 2);
  }
  return out;
}

function deriveClubTrophyLabel(
  clubName: string,
  leagueCode: string,
  matchesDb: MatchesDatabase | null
): string | null {
  if (matchesDb?.champions_cup?.champion === clubName) return 'Champions Cup';
  if (matchesDb?.cup?.champion === clubName) return 'Club World Cup';
  if (matchesDb?.second_champions_cup?.champion === clubName) return '2nd ChCup';
  const lgChamp = matchesDb?.leagues?.[leagueCode]?.champion;
  if (lgChamp === clubName) return `${leagueCode} Champions`;
  return null;
}

/**
 * Calibrated role-fair season performance score used for Golden Boy and World/League TOTS.
 * Balances GK clean sheets & saves, defenders' defensive solidity, midfield playmaking, and forward output.
 */
function scoreSeasonPlayerPerformance(
  p: Player,
  tier: 1 | 2,
  chWinnerClub: string | null,
  lgChampionClub: string | null,
  clubName: string,
  expectedGames: number
): number {
  const s = p.season_stats;
  if (!s || s.apps <= 0) return -999;

  const apps = s.apps;
  const avg = playerAvgRating(p);
  const reliability = clamp(apps / Math.max(14, expectedGames * 0.72), 0.35, 1.08);
  const pos = p.position;

  // Base match rating component (biggest shared driver across all 11 positions)
  const ratingScore = Math.max(0, avg - 6.15) * 32;

  // Role-specific statistical production
  let roleProd = 0;
  if (pos === 'GK') {
    const csRate = s.clean_sheets / apps;
    const saveRate = s.saves / apps;
    roleProd = csRate * 38 + Math.min(4.5, saveRate) * 4.5 + Math.max(0, 1.4 - s.goals_conceded / apps) * 10;
  } else if (pos === 'CB') {
    const csRate = s.clean_sheets / apps;
    roleProd = csRate * 32 + (s.goals / apps) * 26 + (s.assists / apps) * 18;
  } else if (pos === 'LB' || pos === 'RB') {
    const csRate = s.clean_sheets / apps;
    roleProd = csRate * 24 + (s.assists / apps) * 34 + (s.goals / apps) * 26;
  } else if (pos === 'CDM') {
    const csRate = s.clean_sheets / apps;
    roleProd = csRate * 16 + (s.assists / apps) * 30 + (s.goals / apps) * 26 + Math.min(2.2, (s.key_passes || 0) / apps) * 6;
  } else if (pos === 'CM' || pos === 'LM' || pos === 'RM') {
    roleProd = (s.goals / apps) * 32 + (s.assists / apps) * 38 + Math.min(2.8, (s.key_passes || 0) / apps) * 6.5;
  } else if (pos === 'CAM') {
    roleProd = (s.goals / apps) * 34 + (s.assists / apps) * 40 + Math.min(3.2, (s.key_passes || 0) / apps) * 6;
  } else if (pos === 'LW' || pos === 'RW') {
    roleProd = (s.goals / apps) * 38 + (s.assists / apps) * 34 + Math.min(3.0, (s.key_passes || 0) / apps) * 4;
  } else {
    // ST
    roleProd = (s.goals / apps) * 42 + (s.assists / apps) * 24;
  }

  const motmBonus = Math.min(12, (s.motm || 0) * 1.35);
  const champsApps = s.champions?.apps || 0;
  const champsRatingBonus =
    champsApps >= 3
      ? Math.max(0, ((s.champions.rating_sum ?? 0) / Math.max(1, s.champions.rating_count ?? 1) - 6.6) * 10) +
        champsApps * 0.65
      : 0;
  const ovrContext = Math.max(0, (p.overall - 68) * 0.65);

  const trophyBonus =
    (clubName === chWinnerClub ? 10 : 0) +
    (clubName === lgChampionClub ? 5 : 0);

  const tierMult = tier === 1 ? 1.0 : 0.68;

  const raw = (ratingScore + roleProd + motmBonus + champsRatingBonus + ovrContext + trophyBonus) * reliability * tierMult;
  return Math.round(raw * 10) / 10;
}

const TOTS_433_SLOTS: Array<{ slot: string; accepts: string[]; fallback: string[] }> = [
  { slot: 'GK', accepts: ['GK'], fallback: ['GK'] },
  { slot: 'LB', accepts: ['LB'], fallback: ['RB', 'CB'] },
  { slot: 'CB', accepts: ['CB'], fallback: ['CDM'] },
  { slot: 'CB', accepts: ['CB'], fallback: ['CDM'] },
  { slot: 'RB', accepts: ['RB'], fallback: ['LB', 'CB'] },
  { slot: 'CDM', accepts: ['CDM'], fallback: ['CM'] },
  { slot: 'CM', accepts: ['CM'], fallback: ['CDM', 'CAM', 'LM', 'RM'] },
  { slot: 'CAM', accepts: ['CAM'], fallback: ['CM', 'LW', 'RW'] },
  { slot: 'LW', accepts: ['LW', 'LM'], fallback: ['RW', 'CAM', 'ST'] },
  { slot: 'RW', accepts: ['RW', 'RM'], fallback: ['LW', 'CAM', 'ST'] },
  { slot: 'ST', accepts: ['ST'], fallback: ['LW', 'RW', 'CAM'] },
];

function buildBestXiFromPool(
  title: string,
  candidates: Array<{
    player: Player;
    club: string;
    league: string;
    tier: 1 | 2;
    score: number;
  }>
): TeamOfTheSeasonXI | null {
  if (candidates.length < 11) return null;
  const used = new Set<string>();
  const picked: TeamOfTheSeasonPlayer[] = [];

  for (const req of TOTS_433_SLOTS) {
    let pool = candidates.filter((c) => !used.has(c.player.id || c.player.name) && req.accepts.includes(c.player.position));
    if (!pool.length) {
      pool = candidates.filter((c) => !used.has(c.player.id || c.player.name) && req.fallback.includes(c.player.position));
    }
    if (!pool.length) {
      pool = candidates.filter((c) => !used.has(c.player.id || c.player.name));
    }
    if (!pool.length) break;
    pool.sort((a, b) => b.score - a.score || playerAvgRating(b.player) - playerAvgRating(a.player));
    const best = pool[0];
    const p = best.player;
    const s = p.season_stats;
    used.add(p.id || p.name);
    picked.push({
      slot: req.slot,
      id: p.id,
      name: p.name,
      club: best.club,
      league: best.league,
      league_tier: best.tier,
      position: p.position,
      age: p.age,
      overall: p.overall,
      apps: s.apps,
      goals: s.goals,
      assists: s.assists,
      clean_sheets: s.clean_sheets,
      saves: s.saves,
      avg_rating: playerAvgRating(p),
      motm: s.motm,
      tots_score: best.score,
      is_captain: Boolean(p.is_captain),
    });
  }

  if (picked.length === 0) return null;
  const avgRating =
    Math.round((picked.reduce((sum, pl) => sum + pl.avg_rating, 0) / picked.length) * 100) / 100;
  const totalGoals = picked.reduce((sum, pl) => sum + pl.goals, 0);

  return {
    title,
    formation: '4-3-3',
    players: picked,
    avg_rating: avgRating,
    total_goals: totalGoals,
  };
}

export function computeGoldenBoyAndTots(
  state: StateFile,
  matchesDb: MatchesDatabase | null
): {
  goldenBoy: GoldenBoyCandidate[];
  worldTots: TeamOfTheSeasonXI | null;
  leagueTots: Record<string, TeamOfTheSeasonXI>;
} {
  const db = state.players || {};
  const seasonGames = deriveSeasonGamesMap(state);
  const chWinner = matchesDb?.champions_cup?.champion ?? null;

  const scoredAll: Array<{
    player: Player;
    club: string;
    league: string;
    tier: 1 | 2;
    score: number;
  }> = [];

  for (const [lgCode, lgInfo] of Object.entries(db)) {
    const tier = getLeagueTier(lgCode, lgInfo);
    const expGames = seasonGames[lgCode] || 30;
    const lgChamp = matchesDb?.leagues?.[lgCode]?.champion ?? null;
    for (const [cname, cinfo] of Object.entries(lgInfo.clubs || {})) {
      for (const p of cinfo.players || []) {
        const apps = p.season_stats?.apps || 0;
        if (apps < Math.max(6, Math.floor(expGames * 0.35))) continue;
        const score = scoreSeasonPlayerPerformance(p, tier, chWinner, lgChamp, cname, expGames);
        scoredAll.push({ player: p, club: cname, league: lgCode, tier, score });
      }
    }
  }

  // 1. Golden Boy (U21 global ranking, top 10)
  const u21Pool = scoredAll
    .filter((e) => e.player.age <= 21)
    .map((e) => {
      const p = e.player;
      const potFactor = Math.max(0, (p.potential ?? p.overall) - 76) * 0.75;
      const ovrFactor = Math.max(0, p.overall - 68) * 1.1;
      const gbScore = Math.round((e.score + potFactor + ovrFactor) * 10) / 10;
      return { ...e, gbScore };
    })
    .sort((a, b) => b.gbScore - a.gbScore || b.score - a.score);

  const goldenBoy: GoldenBoyCandidate[] = u21Pool.slice(0, 10).map((e, idx) => {
    const p = e.player;
    const s = p.season_stats;
    return {
      rank: idx + 1,
      id: p.id,
      name: p.name,
      club: e.club,
      league: e.league,
      league_tier: e.tier,
      position: p.position,
      age: p.age,
      overall: p.overall,
      potential: p.potential ?? p.overall,
      apps: s.apps,
      goals: s.goals,
      assists: s.assists,
      clean_sheets: s.clean_sheets,
      avg_rating: playerAvgRating(p),
      motm: s.motm,
      score: e.gbScore,
      club_trophy: deriveClubTrophyLabel(e.club, e.league, matchesDb),
    };
  });

  // 2. World Team of the Season (Tier 1 primary pool, fallback all if custom tierless world)
  const tier1Pool = scoredAll.filter((e) => e.tier === 1);
  const worldTots = buildBestXiFromPool(
    `World Team of the Season (${state.meta?.year || 2026})`,
    tier1Pool.length >= 20 ? tier1Pool : scoredAll
  );

  // 3. Per-League Team of the Season
  const leagueTots: Record<string, TeamOfTheSeasonXI> = {};
  for (const [lgCode, lgInfo] of Object.entries(db)) {
    const lgPool = scoredAll.filter((e) => e.league === lgCode);
    const xi = buildBestXiFromPool(`${lgInfo.name || lgCode} Team of the Season`, lgPool);
    if (xi) leagueTots[lgCode] = xi;
  }

  return { goldenBoy, worldTots, leagueTots };
}
