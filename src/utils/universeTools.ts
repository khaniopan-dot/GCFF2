import { getLeagueTier } from '../engine/constants';
import { careerWithSeason, formatMarketValue, playerAvgRating } from '../engine/generator';
import { getNationalTeamClubProxy } from '../engine/international';
import { loadSeasonBundle } from '../storage/db';
import type {
  Club,
  MatchesDatabase,
  MatchEventTuple,
  MatchResult,
  NationalTeamState,
  Player,
  RetiredPlayer,
  SeasonBundle,
  StateFile,
  YearbookDigest,
} from '../types/gcff';
import {
  computePlayerOvrForecast,
  computePlayerStrengths,
  computePlayerTacticalFit,
} from './playerForecast';
import {
  buildAllPlayersCatalog,
  computeGlobalClubRankings,
  computePositionalRankings,
  computeWorldNationRankings,
  extractAllMatchesFromDb,
  getAlloverLeaguePastWinners,
  getAwardPastWinners,
  getChampionsCupPastWinners,
  getCustomCupPastWinners,
  getCwcPastWinners,
  getDomesticCupPastWinners,
  getLeaguePastWinners,
  getNationsLeaguePastWinners,
  getPlayerPositionalRanks,
  getSecondChampionsCupPastWinners,
  getWorldCupPastWinners,
  knockoutToMatch,
  scanClubH2H,
  scanPlayerH2H,
} from './worldAnalytics';

export interface UniverseToolContext {
  saveId?: string;
  availableYears: number[];
  state: StateFile;
  matchesDb: MatchesDatabase | null;
  digest: YearbookDigest;
}

export interface UniverseToolCall {
  id?: string;
  name: string;
  args?: Record<string, unknown>;
}

const bundleCache = new Map<string, SeasonBundle>();

function norm(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function asNum(v: unknown): number | undefined {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v);
  return undefined;
}

function asBool(v: unknown, fallback = false): boolean {
  if (typeof v === 'boolean') return v;
  if (v === 'true') return true;
  if (v === 'false') return false;
  return fallback;
}

function asStr(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim() ? v.trim() : undefined;
}

async function resolveSeasonData(
  ctx: UniverseToolContext,
  requestedYear?: number
): Promise<{
  year: number;
  state: StateFile;
  matchesDb: MatchesDatabase | null;
  digest: YearbookDigest | null;
} | { error: string; availableYears: number[] }> {
  const curYear = ctx.state.meta?.year || 2026;
  const targetYear = requestedYear ?? curYear;
  if (targetYear === curYear) {
    return {
      year: curYear,
      state: ctx.state,
      matchesDb: ctx.matchesDb,
      digest: ctx.digest,
    };
  }
  if (!ctx.saveId) {
    return {
      error: `Historical season ${targetYear} could not be loaded because no saveId is active.`,
      availableYears: [curYear],
    };
  }
  const cacheKey = `${ctx.saveId}::${targetYear}`;
  let cached = bundleCache.get(cacheKey);
  if (!cached) {
    const loaded = await loadSeasonBundle(ctx.saveId, targetYear);
    if (!loaded) {
      return {
        error: `Season ${targetYear} is not archived in browser storage.`,
        availableYears: ctx.availableYears.length ? ctx.availableYears : [curYear],
      };
    }
    if (bundleCache.size > 30) {
      const firstKey = bundleCache.keys().next().value;
      if (firstKey) bundleCache.delete(firstKey);
    }
    bundleCache.set(cacheKey, loaded);
    cached = loaded;
  }
  return {
    year: cached.year,
    state: cached.state,
    matchesDb: cached.matchesDb,
    digest: cached.digest,
  };
}

function formatEventTuple(ev: MatchEventTuple): string {
  const min = ev[0];
  const side = ev[2] === 'H' ? 'Home' : 'Away';
  if (ev[1] === 'G') {
    const ast = ev[4] ? ` (ast: ${ev[4]})` : '';
    const gtype = ev[5] ? ` [${ev[5]}]` : '';
    return `${min}' GOAL [${side}]: ${ev[3]}${ast}${gtype}`;
  }
  if (ev[1] === 'Y') return `${min}' YELLOW [${side}]: ${ev[3]}`;
  if (ev[1] === 'R') return `${min}' RED [${side}]: ${ev[3]}`;
  if (ev[1] === 'S') return `${min}' SUB [${side}]: ${ev[3]} -> ${ev[4]}`;
  if (ev[1] === 'I') {
    return ev[5]
      ? `${min}' CAREER-ENDING INJURY [${side}]: ${ev[3]} (${ev[6] || 'Medical retirement'})`
      : `${min}' INJURY [${side}]: ${ev[3]} (${ev[4]}w out)`;
  }
  if (ev[1] === 'T') {
    const reasonPart = ev[4] ? ` (${ev[4]})` : '';
    const formPart = ev[5] ? ` [${ev[5]}]` : '';
    return `${min}' TACTIC [${side}]: ${ev[3]}${reasonPart}${formPart}`;
  }
  return `${min}' EVENT`;
}

function serializeMatch(
  year: number,
  comp: string,
  stage: string,
  m: MatchResult,
  includeDetails: boolean
): Record<string, unknown> {
  const base: Record<string, unknown> = {
    year,
    comp,
    stage,
    home: m.h,
    away: m.a,
    score: m.sc,
    winner: m.winner || (m.hg > m.ag ? m.h : m.ag > m.hg ? m.a : 'Draw'),
    xg: m.xg,
    possession: m.pos,
    shots: m.shots,
    sot: m.sot,
    motm: m.motm,
  };
  if (m.et) base.extraTime = true;
  if (m.pens) base.penalties = m.pens;
  if (includeDetails) {
    if (m.corners) base.corners = m.corners;
    if (m.fouls) base.fouls = m.fouls;
    if (m.bigChances) base.bigChances = m.bigChances;
    if (m.goalTypes) base.goalTypes = m.goalTypes;
    base.events = (m.ev || []).map(formatEventTuple);
    const sortedRatings = Object.entries(m.ratings || {})
      .sort((a, b) => b[1] - a[1])
      .reduce<Record<string, number>>((acc, [name, rating]) => {
        acc[name] = rating;
        return acc;
      }, {});
    base.playerRatings = sortedRatings;
  }
  return base;
}

const POSITION_GROUPS: Record<string, Set<string>> = {
  GK: new Set(['GK']),
  DEF: new Set(['CB', 'LB', 'RB', 'LWB', 'RWB']),
  MID: new Set(['CDM', 'CM', 'CAM', 'LM', 'RM']),
  FWD: new Set(['ST', 'CF', 'LW', 'RW']),
};

function matchesPositionFilter(playerPos: string, filter: string): boolean {
  const up = filter.toUpperCase().trim();
  if (up === 'ALL') return true;
  if (POSITION_GROUPS[up]) return POSITION_GROUPS[up].has(playerPos);
  return playerPos.toUpperCase() === up;
}

function resolveClubMatches(
  state: StateFile,
  clubQuery: string
): Array<{ name: string; league: string; leagueName: string; club: Club; score: number }> {
  const q = norm(clubQuery);
  const results: Array<{ name: string; league: string; leagueName: string; club: Club; score: number }> = [];
  for (const [lgCode, lgInfo] of Object.entries(state.players || {})) {
    for (const [cname, club] of Object.entries(lgInfo.clubs || {})) {
      const cn = norm(cname);
      let score = 0;
      if (cn === q) score = 100;
      else if (cn.startsWith(q)) score = 80;
      else if (cn.includes(q)) score = 60;
      else {
        const qTokens = q.split(/\s+/).filter((t) => t.length >= 3);
        if (qTokens.length > 0 && qTokens.every((t) => cn.includes(t))) score = 50;
      }
      if (score > 0) {
        results.push({ name: cname, league: lgCode, leagueName: lgInfo.name, club, score });
      }
    }
  }
  results.sort((a, b) => b.score - a.score || b.club.reputation - a.club.reputation);
  return results;
}

function resolveNationMatches(
  state: StateFile,
  nationQuery: string
): Array<{ name: string; nation: NationalTeamState; score: number }> {
  const q = norm(nationQuery);
  const out: Array<{ name: string; nation: NationalTeamState; score: number }> = [];
  for (const nat of Object.values(state.nations || {})) {
    const nn = norm(nat.name);
    const cn = norm(nat.code);
    let score = 0;
    if (nn === q || cn === q) score = 100;
    else if (nn.startsWith(q)) score = 80;
    else if (nn.includes(q)) score = 60;
    if (score > 0) out.push({ name: nat.name, nation: nat, score });
  }
  out.sort((a, b) => b.score - a.score || a.nation.world_rank - b.nation.world_rank);
  return out;
}

interface PlayerMatchCandidate {
  kind: 'active' | 'retired';
  name: string;
  club: string;
  league: string;
  active?: Player;
  retired?: RetiredPlayer;
  score: number;
}

function resolvePlayerMatches(state: StateFile, playerQuery: string): PlayerMatchCandidate[] {
  const q = norm(playerQuery);
  const qTokens = q.split(/\s+/).filter((t) => t.length >= 2);
  const out: PlayerMatchCandidate[] = [];

  const scoreName = (candidateName: string): number => {
    const cn = norm(candidateName);
    if (cn === q) return 100;
    if (cn.startsWith(q)) return 85;
    if (cn.includes(q)) return 70;
    if (qTokens.length > 0 && qTokens.every((t) => cn.includes(t))) return 55;
    return 0;
  };

  for (const [lgCode, lgInfo] of Object.entries(state.players || {})) {
    for (const [cname, club] of Object.entries(lgInfo.clubs || {})) {
      for (const p of club.players || []) {
        const sc = scoreName(p.name);
        if (sc > 0) {
          out.push({ kind: 'active', name: p.name, club: cname, league: lgCode, active: p, score: sc + 5 });
        }
      }
    }
  }
  for (const nat of Object.values(state.nations || {})) {
    for (const rp of nat.reserve_players || []) {
      const sc = scoreName(rp.name);
      if (sc > 0) {
        out.push({
          kind: 'active',
          name: rp.name,
          club: rp.domestic_club_label || `${nat.name} Domestic Reserve`,
          league: nat.domesticLeague || nat.code,
          active: rp,
          score: sc + 2,
        });
      }
    }
  }
  for (const rp of state.retired_players || []) {
    const sc = scoreName(rp.name);
    if (sc > 0) {
      out.push({
        kind: 'retired',
        name: rp.name,
        club: rp.club_at_retirement,
        league: rp.league_at_retirement,
        retired: rp,
        score: sc,
      });
    }
  }

  out.sort((a, b) => b.score - a.score);
  return out;
}

function execSearchUniverse(ctx: UniverseToolContext, args: Record<string, unknown>) {
  const entityType = (asStr(args.entityType) || 'players').toLowerCase();
  const query = asStr(args.query);
  const qNorm = query ? norm(query) : '';
  const position = asStr(args.position);
  const league = asStr(args.league)?.toUpperCase();
  const clubFilter = asStr(args.club);
  const clubFilterNorm = clubFilter ? norm(clubFilter) : '';
  const nationality = asStr(args.nationality);
  const natNorm = nationality ? norm(nationality) : '';
  const minOvr = asNum(args.minOvr);
  const maxOvr = asNum(args.maxOvr);
  const minPot = asNum(args.minPot);
  const minAge = asNum(args.minAge);
  const maxAge = asNum(args.maxAge);
  const roleFilter = asStr(args.role)?.toLowerCase();
  const traitFilter = asStr(args.trait)?.toLowerCase();
  const sortBy = (asStr(args.sortBy) || 'overall').toLowerCase();
  const limit = Math.min(40, Math.max(1, asNum(args.limit) ?? 20));
  const includeRetired = asBool(
    args.includeRetired,
    Boolean(qNorm) || sortBy === 'peak_overall' || sortBy === 'ballon_dor_wins'
  );

  const response: Record<string, unknown> = {
    year: ctx.state.meta?.year,
  };

  if (entityType === 'players' || entityType === 'all') {
    interface Row {
      name: string;
      status: 'active' | 'retired';
      isNationalReserve?: boolean;
      pos: string;
      club: string;
      league: string;
      leagueTier?: 1 | 2;
      nationality: string;
      age: number;
      ovr: number;
      pot?: number;
      peakOvr: number;
      role?: string;
      value?: string;
      valueNum: number;
      apps: number;
      goals: number;
      assists: number;
      cleanSheets: number;
      saves: number;
      keyPasses: number;
      xg: number;
      avgRating: number;
      bdorWins: number;
      intlCaps: number;
      intlGoals: number;
      intlRetired: boolean;
      retiredYear?: number;
      traits?: string[];
    }
    const rows: Row[] = [];
    const seenKeys = new Set<string>();

    for (const [lgCode, lgInfo] of Object.entries(ctx.state.players || {})) {
      if (league && lgCode.toUpperCase() !== league) continue;
      const leagueTier = getLeagueTier(lgCode, lgInfo);
      for (const [cname, club] of Object.entries(lgInfo.clubs || {})) {
        if (clubFilterNorm && !norm(cname).includes(clubFilterNorm)) continue;
        for (const p of club.players || []) {
          if (qNorm && !norm(p.name).includes(qNorm) && !norm(cname).includes(qNorm)) continue;
          if (position && !matchesPositionFilter(p.position, position)) continue;
          if (natNorm && !norm(p.nationality || '').includes(natNorm)) continue;
          if (minOvr !== undefined && p.overall < minOvr) continue;
          if (maxOvr !== undefined && p.overall > maxOvr) continue;
          if (minPot !== undefined && p.potential < minPot) continue;
          if (minAge !== undefined && p.age < minAge) continue;
          if (maxAge !== undefined && p.age > maxAge) continue;
          if (roleFilter && !String(p.squad_role).toLowerCase().includes(roleFilter)) continue;
          if (traitFilter && !(p.traits || []).some((t) => t.toLowerCase().includes(traitFilter))) continue;

          const career = careerWithSeason(p);
          seenKeys.add(p.id || p.name);
          rows.push({
            name: p.name,
            status: 'active',
            pos: p.position,
            club: cname,
            league: lgCode,
            leagueTier,
            nationality: p.nationality,
            age: p.age,
            ovr: p.overall,
            pot: p.potential,
            peakOvr: p.peak_overall ?? p.overall,
            role: String(p.squad_role),
            value: formatMarketValue(p.market_value),
            valueNum: p.market_value || 0,
            apps: career.apps || 0,
            goals: career.goals || 0,
            assists: career.assists || 0,
            cleanSheets: career.clean_sheets || 0,
            saves: career.saves || 0,
            keyPasses: p.season_stats?.key_passes || 0,
            xg: Math.round((career.xg || 0) * 100) / 100,
            avgRating: playerAvgRating(p),
            bdorWins: career.ballon_dor_wins || 0,
            intlCaps: p.internationalStats?.caps || 0,
            intlGoals: p.internationalStats?.goals || 0,
            intlRetired: Boolean(p.internationalRetired),
            traits: p.traits || [],
          });
        }
      }
    }

    if (!clubFilterNorm && !league) {
      for (const nat of Object.values(ctx.state.nations || {})) {
        if (natNorm && !norm(nat.name).includes(natNorm)) continue;
        for (const rp of nat.reserve_players || []) {
          if (seenKeys.has(rp.id || rp.name)) continue;
          const resClub = rp.domestic_club_label || `${nat.name} Domestic Reserve`;
          if (qNorm && !norm(rp.name).includes(qNorm) && !norm(nat.name).includes(qNorm)) continue;
          if (position && !matchesPositionFilter(rp.position, position)) continue;
          if (minOvr !== undefined && rp.overall < minOvr) continue;
          if (maxOvr !== undefined && rp.overall > maxOvr) continue;
          if (minPot !== undefined && rp.potential < minPot) continue;
          if (minAge !== undefined && rp.age < minAge) continue;
          if (maxAge !== undefined && rp.age > maxAge) continue;
          if (roleFilter || traitFilter) continue;

          rows.push({
            name: rp.name,
            status: 'active',
            isNationalReserve: true,
            pos: rp.position,
            club: resClub,
            league: nat.domesticLeague || nat.code,
            nationality: rp.nationality || nat.name,
            age: rp.age,
            ovr: rp.overall,
            pot: rp.potential,
            peakOvr: rp.peak_overall ?? rp.overall,
            valueNum: 0,
            apps: 0,
            goals: 0,
            assists: 0,
            cleanSheets: rp.internationalStats?.clean_sheets || 0,
            saves: rp.internationalStats?.saves || 0,
            keyPasses: rp.internationalStats?.key_passes || 0,
            xg: 0,
            avgRating: 0,
            bdorWins: 0,
            intlCaps: rp.internationalStats?.caps || 0,
            intlGoals: rp.internationalStats?.goals || 0,
            intlRetired: Boolean(rp.internationalRetired),
            traits: rp.traits || [],
          });
        }
      }
    }

    if (includeRetired) {
      for (const rp of ctx.state.retired_players || []) {
        if (league && rp.league_at_retirement.toUpperCase() !== league) continue;
        if (clubFilterNorm && !norm(rp.club_at_retirement).includes(clubFilterNorm)) continue;
        if (qNorm && !norm(rp.name).includes(qNorm) && !norm(rp.club_at_retirement).includes(qNorm)) continue;
        if (position && !matchesPositionFilter(rp.position, position)) continue;
        if (natNorm && !norm(rp.nationality || '').includes(natNorm)) continue;
        const peak = rp.peak_overall ?? rp.overall_at_retirement;
        if (minOvr !== undefined && peak < minOvr && rp.overall_at_retirement < minOvr) continue;
        if (maxOvr !== undefined && rp.overall_at_retirement > maxOvr) continue;
        if (minAge !== undefined && rp.age_at_retirement < minAge) continue;
        if (maxAge !== undefined && rp.age_at_retirement > maxAge) continue;
        if (roleFilter || traitFilter) continue;

        rows.push({
          name: rp.name,
          status: 'retired',
          pos: rp.position,
          club: rp.club_at_retirement,
          league: rp.league_at_retirement,
          nationality: rp.nationality,
          age: rp.age_at_retirement,
          ovr: rp.overall_at_retirement,
          peakOvr: peak,
          valueNum: 0,
          apps: rp.career_stats?.apps || 0,
          goals: rp.career_stats?.goals || 0,
          assists: rp.career_stats?.assists || 0,
          cleanSheets: rp.career_stats?.clean_sheets || 0,
          saves: rp.career_stats?.saves || 0,
          keyPasses: rp.internationalStats?.key_passes || 0,
          xg: Math.round((rp.career_stats?.xg || 0) * 100) / 100,
          avgRating: 0,
          bdorWins: rp.career_stats?.ballon_dor_wins || 0,
          intlCaps: rp.internationalStats?.caps || 0,
          intlGoals: rp.internationalStats?.goals || 0,
          intlRetired: Boolean(rp.internationalRetired ?? true),
          retiredYear: rp.retired_year,
        });
      }
    }

    rows.sort((a, b) => {
      switch (sortBy) {
        case 'potential':
          return (b.pot ?? b.ovr) - (a.pot ?? a.ovr) || b.ovr - a.ovr;
        case 'peak_overall':
          return b.peakOvr - a.peakOvr || b.ovr - a.ovr;
        case 'goals':
          return b.goals - a.goals || b.peakOvr - a.peakOvr;
        case 'assists':
          return b.assists - a.assists || b.peakOvr - a.peakOvr;
        case 'apps':
          return b.apps - a.apps || b.peakOvr - a.peakOvr;
        case 'clean_sheets':
          return b.cleanSheets - a.cleanSheets || b.saves - a.saves;
        case 'saves':
          return b.saves - a.saves || b.cleanSheets - a.cleanSheets;
        case 'xg':
          return b.xg - a.xg || b.goals - a.goals;
        case 'avg_rating':
          return b.avgRating - a.avgRating || b.ovr - a.ovr;
        case 'market_value':
          return b.valueNum - a.valueNum || b.ovr - a.ovr;
        case 'age_asc':
          return a.age - b.age || (b.pot ?? b.ovr) - (a.pot ?? a.ovr);
        case 'age_desc':
          return b.age - a.age || b.ovr - a.ovr;
        case 'ballon_dor_wins':
          return b.bdorWins - a.bdorWins || b.peakOvr - a.peakOvr;
        case 'intl_caps':
          return b.intlCaps - a.intlCaps || b.ovr - a.ovr;
        case 'intl_goals':
          return b.intlGoals - a.intlGoals || b.intlCaps - a.intlCaps;
        default:
          return b.ovr - a.ovr || b.peakOvr - a.peakOvr;
      }
    });

    response.totalMatchingPlayers = rows.length;
    response.players = rows.slice(0, limit).map(({ valueNum: _v, ...rest }) => rest);
  }

  if (entityType === 'clubs' || entityType === 'managers' || entityType === 'all') {
    const rankings = computeGlobalClubRankings(ctx.state, ctx.digest);
    const filtered = rankings.filter((r) => {
      if (league && r.league.toUpperCase() !== league) return false;
      if (qNorm && !norm(r.name).includes(qNorm) && !norm(r.manager).includes(qNorm)) return false;
      if (clubFilterNorm && !norm(r.name).includes(clubFilterNorm)) return false;
      return true;
    });
    if (sortBy === 'reputation') filtered.sort((a, b) => b.reputation - a.reputation);
    else if (sortBy === 'trophies') filtered.sort((a, b) => b.trophiesTotal - a.trophiesTotal);
    else if (sortBy === 'morale') filtered.sort((a, b) => b.morale - a.morale);

    response.totalMatchingClubs = filtered.length;
    response.clubs = filtered.slice(0, limit).map((c) => ({
      powerRank: c.rank,
      name: c.name,
      league: c.league,
      leagueTier: getLeagueTier(c.league, ctx.state.players?.[c.league]),
      leagueName: c.leagueName,
      leaguePos: c.leaguePos,
      reputation: c.reputation,
      avgOvr: c.avgOvr,
      top11Ovr: c.top11Ovr,
      morale: c.morale,
      trophiesTotal: c.trophiesTotal,
      squadValue: formatMarketValue(c.squadValue),
      style: c.style,
      manager: c.manager,
    }));
  }

  if (entityType === 'nations' || entityType === 'national_teams' || entityType === 'all') {
    const nationRows = computeWorldNationRankings(ctx.state).filter((n) => {
      if (qNorm && !norm(n.name).includes(qNorm) && !norm(n.code).includes(qNorm) && !norm(n.manager).includes(qNorm)) {
        return false;
      }
      if (natNorm && !norm(n.name).includes(natNorm)) return false;
      if (league && n.domesticLeague?.toUpperCase() !== league && !norm(n.confederation).includes(norm(league))) {
        return false;
      }
      return true;
    });
    if (sortBy === 'trophies') {
      nationRows.sort(
        (a, b) =>
          b.worldCupTitles * 5 +
          b.nationsLeagueTitles * 2 +
          b.alloverLeagueTitles * 2 -
          (a.worldCupTitles * 5 + a.nationsLeagueTitles * 2 + a.alloverLeagueTitles * 2)
      );
    } else if (sortBy === 'morale') {
      nationRows.sort((a, b) => b.morale - a.morale);
    }
    response.totalMatchingNations = nationRows.length;
    response.nations = nationRows.slice(0, limit);
  }

  if (entityType === 'leagues' || entityType === 'custom_cups' || entityType === 'all') {
    if (entityType === 'leagues' || entityType === 'all') {
      response.leagues = Object.entries(ctx.state.players || {}).map(([code, lg]) => ({
        code,
        name: lg.name,
        tier: getLeagueTier(code, lg),
        pairedLeague: lg.paired_league,
        clubsCount: Object.keys(lg.clubs || {}).length,
      }));
    }
    const cupMap = ctx.state.cups || {};
    const customCupsDb = ctx.matchesDb?.custom_cups || {};
    const cupEntries = Object.entries(cupMap).filter(
      ([id, c]) => !qNorm || norm(id).includes(qNorm) || norm(c.name).includes(qNorm) || norm(c.shortName).includes(qNorm)
    );
    response.customCups = cupEntries.map(([id, c]) => ({
      id,
      name: c.name,
      shortName: c.shortName,
      frequency: c.frequency,
      championThisSeason: customCupsDb[id]?.champion ?? null,
      runnerUpThisSeason: customCupsDb[id]?.runner_up ?? null,
    }));
  }

  return response;
}

function buildPlayerSeasonMatchLog(
  playerName: string,
  matchesDb: MatchesDatabase | null,
  year: number
): Array<Record<string, unknown>> {
  if (!matchesDb) return [];
  const all = extractAllMatchesFromDb(matchesDb, year);
  const log: Array<Record<string, unknown>> = [];
  for (const nm of all) {
    const m = nm.match;
    const rating = m.ratings?.[playerName];
    let goals = 0;
    let assists = 0;
    let yellow = false;
    let red = false;
    let side: 'H' | 'A' | null = null;
    for (const ev of m.ev || []) {
      if (ev[1] === 'G') {
        if (ev[3] === playerName) {
          goals++;
          side = ev[2];
        }
        if (ev[4] === playerName) {
          assists++;
          side = ev[2];
        }
      } else if (ev[1] === 'Y' && ev[3] === playerName) {
        yellow = true;
        side = ev[2];
      } else if (ev[1] === 'R' && ev[3] === playerName) {
        red = true;
        side = ev[2];
      } else if (ev[1] === 'S' && (ev[3] === playerName || ev[4] === playerName)) {
        side = ev[2];
      }
    }
    const isMotm = m.motm === playerName;
    if (rating === undefined && goals === 0 && assists === 0 && !yellow && !red && !isMotm) {
      continue;
    }
    log.push({
      comp: nm.compLabel,
      stage: nm.stage,
      home: m.h,
      away: m.a,
      score: m.sc,
      side,
      rating: rating ?? null,
      goals,
      assists,
      yellow: yellow || undefined,
      red: red || undefined,
      motm: isMotm || undefined,
    });
  }
  return log;
}

async function execGetPlayerProfile(ctx: UniverseToolContext, args: Record<string, unknown>) {
  const playerName = asStr(args.playerName);
  if (!playerName) return { error: 'playerName is required.' };
  const clubHint = asStr(args.club);
  const requestedYear = asNum(args.year);
  const includeMatchLog = asBool(args.includeMatchLog, true);

  const resolved = await resolveSeasonData(ctx, requestedYear);
  if ('error' in resolved) return resolved;

  let matches = resolvePlayerMatches(resolved.state, playerName);
  if (clubHint) {
    const chNorm = norm(clubHint);
    const filtered = matches.filter((m) => norm(m.club).includes(chNorm));
    if (filtered.length > 0) matches = filtered;
  }
  if (matches.length === 0) {
    return {
      error: `No player matching "${playerName}" was found in Season ${resolved.year} (checked active, reserve, & retired players).`,
    };
  }

  const top = matches[0];
  const otherMatches = matches.slice(1, 8).map((m) => ({
    name: m.name,
    status: m.kind,
    club: m.club,
    league: m.league,
  }));

  if (top.kind === 'active' && top.active) {
    const p = top.active;
    const clubObj = resolved.state.players?.[top.league]?.clubs?.[top.club];
    const forecast = computePlayerOvrForecast(p, resolved.year, clubObj);
    const tacticalFit = clubObj ? computePlayerTacticalFit(p, clubObj.playing_style) : null;
    const strengths = computePlayerStrengths(p);
    const posRanks = getPlayerPositionalRanks(resolved.state, p.name, p.position, false);
    const careerTotals = careerWithSeason(p);
    const seasonMatchLog = includeMatchLog
      ? buildPlayerSeasonMatchLog(p.name, resolved.matchesDb, resolved.year)
      : undefined;

    return {
      inspectedYear: resolved.year,
      status: p.is_national_reserve ? 'national_reserve' : 'active',
      name: p.name,
      id: p.id,
      club: top.club,
      league: top.league,
      leagueTier: getLeagueTier(top.league, resolved.state.players?.[top.league]),
      nationality: p.nationality,
      position: p.position,
      squadRole: p.squad_role,
      age: p.age,
      heightCm: p.height_cm,
      preferredFoot: p.preferred_foot,
      contractYearsRemaining: p.contract_years_remaining,
      marketValue: formatMarketValue(p.market_value),
      loanInfo: p.loan_info?.active ? p.loan_info : null,
      loanSpells: p.career_stats?.loan_spells || [],
      overall: p.overall,
      potential: p.potential,
      peakOverall: p.peak_overall ?? p.overall,
      peakOverallYear: p.peak_overall_year,
      peakClub: p.peak_club,
      traits: p.traits || [],
      ovrForecast5Yr: {
        status: forecast.status,
        shortLabel: forecast.shortLabel,
        summary: forecast.summary,
        nextSeasonDelta: forecast.nextDelta,
        threeYearExpectedOvr: forecast.threeYearExpected,
        fiveYearExpectedOvr: forecast.fiveYearExpected,
        retirementRiskNextSeasonPct: forecast.retirementRiskNextPct,
        intlRetireChanceNextPct: forecast.intlRetireChanceNextPct,
        projectedIntlRetirementAge: forecast.projectedIntlRetirementAge,
        internationalStatusSummary: forecast.internationalStatusSummary,
        yearlyProjection: forecast.points,
      },
      tacticalFit,
      strengthsAndWeaknesses: strengths,
      positionalRanks: posRanks,
      attributes: p.attributes,
      seasonStats: {
        ...p.season_stats,
        avgRating: playerAvgRating(p),
      },
      careerEndingInjury: p.career_ending_injury || null,
      careerTotals,
      internationalRetired: Boolean(p.internationalRetired),
      internationalRetiredYear: p.internationalRetiredYear,
      seasonInternationalStats: p.seasonInternationalStats || null,
      internationalStats: p.internationalStats || null,
      transfers: p.career_stats?.transfers || [],
      seasonHistory: p.career_stats?.season_history || [],
      seasonMatchLogCount: seasonMatchLog?.length,
      seasonMatchLog: seasonMatchLog?.slice(0, 90),
      hasFullMatchesDb: Boolean(resolved.matchesDb),
      otherNameMatches: otherMatches.length ? otherMatches : undefined,
    };
  }

  const rp = top.retired!;
  const posRanks = getPlayerPositionalRanks(resolved.state, rp.name, rp.position, true);
  const seasonMatchLog =
    includeMatchLog && resolved.matchesDb
      ? buildPlayerSeasonMatchLog(rp.name, resolved.matchesDb, resolved.year)
      : undefined;
  return {
    inspectedYear: resolved.year,
    status: 'retired',
    name: rp.name,
    id: rp.id,
    clubAtRetirement: rp.club_at_retirement,
    leagueAtRetirement: rp.league_at_retirement,
    nationality: rp.nationality,
    position: rp.position,
    ageAtRetirement: rp.age_at_retirement,
    retiredYear: rp.retired_year,
    retirementReason: rp.retirement_reason,
    retirementDetail: rp.retirement_detail,
    overallAtRetirement: rp.overall_at_retirement,
    peakOverall: rp.peak_overall ?? rp.overall_at_retirement,
    peakOverallYear: rp.peak_overall_year,
    peakClub: rp.peak_club,
    positionalRanks: posRanks,
    careerStats: rp.career_stats,
    internationalRetired: Boolean(rp.internationalRetired ?? true),
    internationalRetiredYear: rp.internationalRetiredYear,
    internationalStats: rp.internationalStats || null,
    transfers: rp.career_stats?.transfers || [],
    seasonHistory: rp.career_stats?.season_history || [],
    seasonMatchLog: seasonMatchLog?.length ? seasonMatchLog.slice(0, 90) : undefined,
    otherNameMatches: otherMatches.length ? otherMatches : undefined,
  };
}

async function execGetClubProfile(ctx: UniverseToolContext, args: Record<string, unknown>) {
  const clubName = asStr(args.clubName);
  if (!clubName) return { error: 'clubName is required.' };
  const requestedYear = asNum(args.year);
  const includeSeasonResults = asBool(args.includeSeasonResults, true);

  const resolved = await resolveSeasonData(ctx, requestedYear);
  if ('error' in resolved) return resolved;

  const matches = resolveClubMatches(resolved.state, clubName);
  if (matches.length === 0) {
    const nationMatches = resolveNationMatches(resolved.state, clubName);
    if (nationMatches.length > 0) {
      const topNat = nationMatches[0].nation;
      const proxy = getNationalTeamClubProxy(topNat.name, resolved.state);
      const squad = [...(proxy?.players || [])]
        .sort((a, b) => b.overall - a.overall)
        .map((p) => ({
          name: p.name,
          pos: p.position,
          age: p.age,
          ovr: p.overall,
          pot: p.potential,
          caps: p.internationalStats?.caps || 0,
          intlGoals: p.internationalStats?.goals || 0,
          intlAssists: p.internationalStats?.assists || 0,
          seasonIntlApps: p.seasonInternationalStats?.apps || 0,
          seasonIntlGoals: p.seasonInternationalStats?.goals || 0,
          isReserve: Boolean(p.is_national_reserve),
        }));
      const seasonResults =
        includeSeasonResults && resolved.matchesDb
          ? extractAllMatchesFromDb(resolved.matchesDb, resolved.year)
              .filter((nm) => nm.match.h === topNat.name || nm.match.a === topNat.name)
              .map((nm) => ({
                comp: nm.compLabel,
                stage: nm.stage,
                home: nm.match.h,
                away: nm.match.a,
                score: nm.match.sc,
                xg: nm.match.xg,
                winner: nm.match.winner || (nm.match.hg > nm.match.ag ? nm.match.h : nm.match.ag > nm.match.hg ? nm.match.a : 'Draw'),
                motm: nm.match.motm,
              }))
          : undefined;
      const isEurope = topNat.confederation === 'Europe';
      const enlDiv = isEurope ? topNat.nations_league_division || 'B' : null;
      return {
        inspectedYear: resolved.year,
        isNationalTeam: true,
        name: topNat.name,
        code: topNat.code,
        confederation: topNat.confederation,
        domesticLeague: topNat.domesticLeague || null,
        worldRank: topNat.world_rank,
        rankingPoints: topNat.ranking_points,
        nationsLeagueDivision: enlDiv,
        regionalLeague: isEurope ? `European Nations League (League ${enlDiv})` : 'Allover World League',
        morale: topNat.morale,
        playingStyle: topNat.playing_style,
        inPossessionFormation: topNat.in_possession_formation,
        outOfPossessionFormation: topNat.out_of_possession_formation,
        manager: topNat.manager,
        trophies: topNat.trophies,
        squadCount: squad.length,
        squad,
        hasFullMatchesDb: Boolean(resolved.matchesDb),
        seasonResults,
      };
    }
    return { error: `No club or national team matching "${clubName}" found in Season ${resolved.year}.` };
  }

  const top = matches[0];
  const club = top.club;
  const rankings = computeGlobalClubRankings(resolved.state, resolved.digest);
  const powerInfo = rankings.find((r) => r.name === top.name);

  let standing: Record<string, unknown> | null = null;
  for (const [lgCode, sData] of Object.entries(resolved.digest?.standings || {})) {
    const row = (sData.table || []).find((r) => r.club === top.name);
    if (row) {
      standing = { league: lgCode, ...row };
      break;
    }
  }

  const squad = [...(club.players || [])]
    .sort((a, b) => b.overall - a.overall)
    .map((p) => {
      const forecast = computePlayerOvrForecast(p, resolved.year, club);
      return {
        name: p.name,
        pos: p.position,
        age: p.age,
        nationality: p.nationality,
        ovr: p.overall,
        pot: p.potential,
        peakOvr: p.peak_overall ?? p.overall,
        role: p.squad_role,
        ovrTrend: `${forecast.status} (${forecast.shortLabel})`,
        value: formatMarketValue(p.market_value),
        contractYears: p.contract_years_remaining,
        apps: p.season_stats?.apps || 0,
        goals: p.season_stats?.goals || 0,
        assists: p.season_stats?.assists || 0,
        cleanSheets: p.season_stats?.clean_sheets || 0,
        avgRating: playerAvgRating(p),
      };
    });

  const seasonTransfers = (resolved.digest?.thisSeasonTransfers || [])
    .filter((t) => t.from === top.name || t.to === top.name)
    .map((t) => ({
      direction: t.to === top.name ? 'IN' : 'OUT',
      window: t.window || 'Summer',
      player: t.player_name,
      pos: t.player_pos,
      from: t.from,
      to: t.to,
      age: t.age_at_transfer,
      ovr: t.overall_at_transfer,
      value: formatMarketValue(t.market_value_at_transfer),
    }));

  const seasonResults =
    includeSeasonResults && resolved.matchesDb
      ? extractAllMatchesFromDb(resolved.matchesDb, resolved.year)
          .filter((nm) => nm.match.h === top.name || nm.match.a === top.name)
          .map((nm) => ({
            comp: nm.compLabel,
            stage: nm.stage,
            home: nm.match.h,
            away: nm.match.a,
            score: nm.match.sc,
            xg: nm.match.xg,
            winner: nm.match.winner || (nm.match.hg > nm.match.ag ? nm.match.h : nm.match.ag > nm.match.hg ? nm.match.a : 'Draw'),
            motm: nm.match.motm,
          }))
      : undefined;

  return {
    inspectedYear: resolved.year,
    name: top.name,
    league: top.league,
    leagueTier: getLeagueTier(top.league, resolved.state.players?.[top.league]),
    leagueName: top.leagueName,
    reputation: club.reputation,
    morale: club.morale ?? 75,
    academyRating: club.academy_rating,
    facilities: club.facilities || null,
    coaches: (club.coaches || []).map((c) => ({
      name: c.name,
      age: c.age,
      rating: c.rating,
      specialties: c.specialties,
      wageK: c.weekly_wage,
      tacticalAffinity: c.tactical_affinity,
      playersDeveloped: c.players_developed,
    })),
    medicalStaff: (club.medical_staff || []).map((m) => ({
      name: m.name,
      age: m.age,
      role: m.role,
      rating: m.rating,
      wageK: m.weekly_wage,
      injuriesTreated: m.injuries_treated,
    })),
    board: club.board || null,
    stadium: club.stadium,
    playingStyle: club.playing_style,
    inPossessionFormation: club.in_possession_formation,
    outOfPossessionFormation: club.out_of_possession_formation,
    manager: club.manager,
    trophies: club.trophies,
    divisionHistory: club.division_history || {},
    globalPowerRanking: powerInfo
      ? {
          rank: powerInfo.rank,
          totalClubs: rankings.length,
          powerScore: powerInfo.powerScore,
          top11Ovr: powerInfo.top11Ovr,
          avgOvr: powerInfo.avgOvr,
          squadValue: formatMarketValue(powerInfo.squadValue),
        }
      : null,
    currentStanding: standing,
    leaguePositionHistory: resolved.state.club_histories?.[top.league]?.[top.name] || {},
    seasonTransfers,
    squadCount: squad.length,
    squad,
    hasFullMatchesDb: Boolean(resolved.matchesDb),
    seasonResults,
    otherClubMatches:
      matches.length > 1 ? matches.slice(1, 5).map((m) => ({ name: m.name, league: m.league })) : undefined,
  };
}

async function execGetMatchdayMatches(ctx: UniverseToolContext, args: Record<string, unknown>) {
  const requestedYear = asNum(args.year);
  const competition = (asStr(args.competition) || 'league').toLowerCase();
  const leagueCode = asStr(args.leagueCode)?.toUpperCase();
  const matchweek = asNum(args.matchweek);
  const stageFilter = asStr(args.stage);
  const stageNorm = stageFilter ? norm(stageFilter) : undefined;
  const clubFilter = asStr(args.clubFilter);
  const clubNorm = clubFilter ? norm(clubFilter) : undefined;

  const resolved = await resolveSeasonData(ctx, requestedYear);
  if ('error' in resolved) return resolved;

  const db = resolved.matchesDb;
  if (!db) {
    return {
      year: resolved.year,
      error: `Detailed matchday results were not saved for Season ${resolved.year} (matchesDb is null). League final standings and season history are still available via get_season_standings_and_awards.`,
    };
  }

  const collected: Array<{ year: number; comp: string; stage: string; match: MatchResult }> = [];
  const meta: Record<string, unknown> = {
    year: resolved.year,
    availableLeagues: Object.entries(db.leagues || {}).map(([code, lg]) => ({
      code,
      name: lg.name,
      tier: getLeagueTier(code, resolved.state.players?.[code]),
      matchweeks: lg.weeks?.length || 0,
      champion: lg.champion,
    })),
    hasChampionsCup: Boolean(db.champions_cup),
    hasSecondChampionsCup: Boolean(db.second_champions_cup),
    hasClubWorldCup: Boolean(db.cup),
    hasWorldCup: Boolean(db.world_cup),
    hasNationsLeague: Boolean(db.nations_league),
    hasAlloverLeague: Boolean(db.allover_league),
    customCups: Object.values(db.custom_cups || {}).map((c) => ({
      id: c.id,
      name: c.name,
      shortName: c.shortName,
      champion: c.champion,
      runnerUp: c.runner_up,
      groups: c.groups,
      rounds: Object.keys(c.rounds || {}),
    })),
    domesticCups: Object.values(db.domestic_cups || {}).map((c) => ({
      id: c.id,
      name: c.name,
      tier1Code: c.tier1Code,
      champion: c.champion,
      runnerUp: c.runner_up,
      rounds: Object.keys(c.rounds || {}),
    })),
  };

  const clubMatchesFilter = (m: MatchResult) =>
    !clubNorm || norm(m.h).includes(clubNorm) || norm(m.a).includes(clubNorm);

  if (competition === 'league' || competition === 'all') {
    for (const [lgCode, lgData] of Object.entries(db.leagues || {})) {
      if (leagueCode && leagueCode !== 'ALL' && lgCode.toUpperCase() !== leagueCode) continue;
      const weeks = lgData.weeks || [];
      if (matchweek !== undefined) {
        const wk = weeks[matchweek - 1];
        if (!wk) {
          meta[`${lgCode}_note`] = `Matchweek ${matchweek} out of range (1..${weeks.length}).`;
          continue;
        }
        for (const m of wk) {
          if (clubMatchesFilter(m)) {
            collected.push({ year: resolved.year, comp: lgCode, stage: `MW ${matchweek}`, match: m });
          }
        }
      } else if (clubNorm) {
        weeks.forEach((wk, idx) => {
          for (const m of wk) {
            if (clubMatchesFilter(m)) {
              collected.push({ year: resolved.year, comp: lgCode, stage: `MW ${idx + 1}`, match: m });
            }
          }
        });
      } else if (competition === 'league') {
        // Default to latest matchweek if neither matchweek nor clubFilter was provided
        const lastIdx = Math.max(0, weeks.length - 1);
        const wk = weeks[lastIdx] || [];
        meta.defaultedToMatchweek = lastIdx + 1;
        for (const m of wk) {
          collected.push({ year: resolved.year, comp: lgCode, stage: `MW ${lastIdx + 1}`, match: m });
        }
      }
    }
  }

  if ((competition === 'champions_cup' || competition === 'all') && db.champions_cup) {
    const cc = db.champions_cup;
    meta.championsCupChampion = cc.champion;
    meta.championsCupRunnerUp = cc.runner_up;
    meta.championsCupGroups = cc.groups;

    for (const [letter, gms] of Object.entries(cc.group_results || {})) {
      const stageLabel = `Group ${letter}`;
      if (stageNorm && !norm(stageLabel).includes(stageNorm) && stageNorm !== 'groups' && stageNorm !== 'group') {
        continue;
      }
      for (const raw of gms) {
        const mr: MatchResult =
          'ev' in raw && 'pos' in raw
            ? raw
            : {
                h: raw.h,
                a: raw.a,
                sc: raw.sc,
                hg: Number.parseInt(raw.sc.split('-')[0] || '0', 10) || 0,
                ag: Number.parseInt(raw.sc.split('-')[1] || '0', 10) || 0,
                pos: [0, 0],
                shots: [0, 0],
                sot: [0, 0],
                xg: [0, 0],
                ev: [],
                motm: null,
                ratings: {},
              };
        if (clubMatchesFilter(mr)) {
          collected.push({ year: resolved.year, comp: 'Champions Cup', stage: stageLabel, match: mr });
        }
      }
    }
    (cc.semis || []).forEach((km, idx) => {
      const stageLabel = `Semi-Final ${idx + 1}`;
      if (stageNorm && !norm(stageLabel).includes(stageNorm) && !stageNorm.includes('semi') && !stageNorm.includes('sf')) {
        return;
      }
      const mr = knockoutToMatch(km);
      if (clubMatchesFilter(mr)) {
        collected.push({ year: resolved.year, comp: 'Champions Cup', stage: stageLabel, match: mr });
      }
    });
    if (cc.final) {
      const stageLabel = 'Final';
      if (!stageNorm || norm(stageLabel).includes(stageNorm)) {
        const mr = knockoutToMatch(cc.final);
        if (clubMatchesFilter(mr)) {
          collected.push({ year: resolved.year, comp: 'Champions Cup', stage: stageLabel, match: mr });
        }
      }
    }
  }

  if (
    (competition === 'second_champions_cup' ||
      competition === 'second_champions' ||
      competition === 'scc' ||
      competition === 'all') &&
    db.second_champions_cup
  ) {
    const scc = db.second_champions_cup;
    meta.secondChampionsCupChampion = scc.champion;
    meta.secondChampionsCupRunnerUp = scc.runner_up;
    meta.secondChampionsCupGroups = scc.groups;

    for (const [letter, gms] of Object.entries(scc.group_results || {})) {
      const stageLabel = `Group ${letter}`;
      if (stageNorm && !norm(stageLabel).includes(stageNorm) && stageNorm !== 'groups' && stageNorm !== 'group') {
        continue;
      }
      for (const raw of gms) {
        const mr: MatchResult =
          'ev' in raw && 'pos' in raw
            ? raw
            : {
                h: raw.h,
                a: raw.a,
                sc: raw.sc,
                hg: Number.parseInt(raw.sc.split('-')[0] || '0', 10) || 0,
                ag: Number.parseInt(raw.sc.split('-')[1] || '0', 10) || 0,
                pos: [0, 0],
                shots: [0, 0],
                sot: [0, 0],
                xg: [0, 0],
                ev: [],
                motm: null,
                ratings: {},
              };
        if (clubMatchesFilter(mr)) {
          collected.push({ year: resolved.year, comp: 'Second Champions Cup', stage: stageLabel, match: mr });
        }
      }
    }
    (scc.semis || []).forEach((km, idx) => {
      const stageLabel = `Semi-Final ${idx + 1}`;
      if (stageNorm && !norm(stageLabel).includes(stageNorm) && !stageNorm.includes('semi') && !stageNorm.includes('sf')) {
        return;
      }
      const mr = knockoutToMatch(km);
      if (clubMatchesFilter(mr)) {
        collected.push({ year: resolved.year, comp: 'Second Champions Cup', stage: stageLabel, match: mr });
      }
    });
    if (scc.final) {
      const stageLabel = 'Final';
      if (!stageNorm || norm(stageLabel).includes(stageNorm)) {
        const mr = knockoutToMatch(scc.final);
        if (clubMatchesFilter(mr)) {
          collected.push({ year: resolved.year, comp: 'Second Champions Cup', stage: stageLabel, match: mr });
        }
      }
    }
  }

  if ((competition === 'cup' || competition === 'cwc' || competition === 'all') && db.cup) {
    const cwc = db.cup;
    meta.cwcChampion = cwc.champion;
    meta.cwcGroups = cwc.groups;
    for (const [letter, weeks] of Object.entries(cwc.group_results || {})) {
      weeks.forEach((wk, wIdx) => {
        if (matchweek !== undefined && matchweek !== wIdx + 1) return;
        const stageLabel = `Group ${letter} W${wIdx + 1}`;
        if (stageNorm && !norm(stageLabel).includes(stageNorm) && stageNorm !== 'groups' && stageNorm !== 'group') {
          return;
        }
        for (const m of wk) {
          if (clubMatchesFilter(m)) {
            collected.push({ year: resolved.year, comp: 'Club World Cup', stage: stageLabel, match: m });
          }
        }
      });
    }
    for (const round of ['R64', 'R32', 'R16', 'QF', 'SF', 'FINAL']) {
      if (stageNorm && !norm(round).includes(stageNorm)) continue;
      for (const km of cwc.knockout?.[round] || []) {
        const mr = knockoutToMatch(km);
        if (clubMatchesFilter(mr)) {
          collected.push({ year: resolved.year, comp: 'Club World Cup', stage: round, match: mr });
        }
      }
    }
  }

  if ((competition === 'custom_cup' || competition === 'all') && db.custom_cups) {
    for (const cupData of Object.values(db.custom_cups)) {
      const label = cupData.shortName || cupData.name;
      if (
        leagueCode &&
        leagueCode !== 'ALL' &&
        !norm(cupData.name).includes(norm(leagueCode)) &&
        !norm(cupData.shortName).includes(norm(leagueCode)) &&
        !norm(cupData.id).includes(norm(leagueCode))
      ) {
        continue;
      }
      for (const [grp, gms] of Object.entries(cupData.group_results || {})) {
        const stageLabel = `Group ${grp}`;
        if (stageNorm && !norm(stageLabel).includes(stageNorm)) continue;
        for (const m of gms || []) {
          if (clubMatchesFilter(m)) {
            collected.push({ year: resolved.year, comp: label, stage: stageLabel, match: m });
          }
        }
      }
      for (const [roundName, kms] of Object.entries(cupData.rounds || {})) {
        if (stageNorm && !norm(roundName).includes(stageNorm)) continue;
        for (const km of kms || []) {
          const mr = knockoutToMatch(km);
          if (clubMatchesFilter(mr)) {
            collected.push({ year: resolved.year, comp: label, stage: roundName, match: mr });
          }
        }
      }
    }
  }

  if ((competition === 'domestic_cup' || competition === 'domestic' || competition === 'all') && db.domestic_cups) {
    for (const dCup of Object.values(db.domestic_cups)) {
      const label = dCup.shortName || dCup.name;
      if (
        leagueCode &&
        leagueCode !== 'ALL' &&
        dCup.tier1Code.toUpperCase() !== leagueCode &&
        dCup.tier2Code?.toUpperCase() !== leagueCode
      ) {
        continue;
      }
      for (const [roundName, kms] of Object.entries(dCup.rounds || {})) {
        if (stageNorm && !norm(roundName).includes(stageNorm)) continue;
        for (const km of kms || []) {
          const mr = knockoutToMatch(km);
          if (clubMatchesFilter(mr)) {
            collected.push({ year: resolved.year, comp: label, stage: roundName, match: mr });
          }
        }
      }
    }
  }

  if (
    (competition === 'world_cup' || competition === 'wc' || competition === 'international' || competition === 'all') &&
    db.world_cup
  ) {
    const wc = db.world_cup;
    meta.worldCupChampion = wc.champion;
    meta.worldCupRunnerUp = wc.runner_up;
    meta.worldCupThirdPlace = wc.third_place;
    meta.worldCupAwards = wc.awards;
    for (const [letter, weeks] of Object.entries(wc.group_results || {})) {
      weeks.forEach((wk, wIdx) => {
        if (matchweek !== undefined && matchweek !== wIdx + 1) return;
        const stageLabel = `Group ${letter} MD${wIdx + 1}`;
        if (stageNorm && !norm(stageLabel).includes(stageNorm) && stageNorm !== 'groups' && stageNorm !== 'group') {
          return;
        }
        for (const m of wk) {
          if (clubMatchesFilter(m)) {
            collected.push({ year: resolved.year, comp: 'World Cup', stage: stageLabel, match: m });
          }
        }
      });
    }
    for (const round of ['R16', 'QF', 'SF', 'THIRD_PLACE', 'FINAL'] as const) {
      if (stageNorm && !norm(round).includes(stageNorm)) continue;
      for (const km of wc.knockout[round] || []) {
        const mr = knockoutToMatch(km);
        if (clubMatchesFilter(mr)) {
          collected.push({
            year: resolved.year,
            comp: 'World Cup',
            stage: round === 'THIRD_PLACE' ? '3rd Place' : round,
            match: mr,
          });
        }
      }
    }
  }

  if (
    (competition === 'nations_league' ||
      competition === 'enl' ||
      competition === 'european_nations_league' ||
      competition === 'international' ||
      competition === 'all') &&
    db.nations_league
  ) {
    const nl = db.nations_league;
    meta.nationsLeaguePhase = nl.phase;
    meta.nationsLeagueChampion = nl.champion ?? null;
    for (const [grp, data] of Object.entries(nl.leagueA || {})) {
      const stageLabel = `League A ${grp}`;
      if (stageNorm && !norm(stageLabel).includes(stageNorm)) continue;
      for (const m of data.matches || []) {
        if (clubMatchesFilter(m)) {
          collected.push({ year: resolved.year, comp: 'European Nations League', stage: stageLabel, match: m });
        }
      }
    }
    for (const [grp, data] of Object.entries(nl.leagueB || {})) {
      const stageLabel = `League B ${grp}`;
      if (stageNorm && !norm(stageLabel).includes(stageNorm)) continue;
      for (const m of data.matches || []) {
        if (clubMatchesFilter(m)) {
          collected.push({ year: resolved.year, comp: 'European Nations League', stage: stageLabel, match: m });
        }
      }
    }
    if (nl.finalFour) {
      nl.finalFour.semis.forEach((km, idx) => {
        const stageLabel = `SF ${idx + 1}`;
        if (stageNorm && !norm(stageLabel).includes(stageNorm)) return;
        const mr = knockoutToMatch(km);
        if (clubMatchesFilter(mr)) {
          collected.push({ year: resolved.year, comp: 'European Nations League', stage: stageLabel, match: mr });
        }
      });
      if (nl.finalFour.third_place) {
        const mr = knockoutToMatch(nl.finalFour.third_place);
        if ((!stageNorm || norm('3rd Place').includes(stageNorm)) && clubMatchesFilter(mr)) {
          collected.push({ year: resolved.year, comp: 'European Nations League', stage: '3rd Place', match: mr });
        }
      }
      const fmr = knockoutToMatch(nl.finalFour.final);
      if ((!stageNorm || norm('Final').includes(stageNorm)) && clubMatchesFilter(fmr)) {
        collected.push({ year: resolved.year, comp: 'European Nations League', stage: 'Final', match: fmr });
      }
    }
  }

  if (
    (competition === 'allover_league' ||
      competition === 'allover' ||
      competition === 'allover_world_league' ||
      competition === 'international' ||
      competition === 'all') &&
    db.allover_league
  ) {
    const al = db.allover_league;
    meta.alloverLeaguePhase = al.phase;
    meta.alloverLeagueChampion = al.champion ?? null;
    for (const [grp, data] of Object.entries(al.groups || {})) {
      const stageLabel = `Group ${grp}`;
      if (stageNorm && !norm(stageLabel).includes(stageNorm)) continue;
      for (const m of data.matches || []) {
        if (clubMatchesFilter(m)) {
          collected.push({ year: resolved.year, comp: 'Allover World League', stage: stageLabel, match: m });
        }
      }
    }
    if (al.knockout) {
      for (const round of ['QF', 'SF', 'FINAL'] as const) {
        if (stageNorm && !norm(round).includes(stageNorm)) continue;
        for (const km of al.knockout[round] || []) {
          const mr = knockoutToMatch(km);
          if (clubMatchesFilter(mr)) {
            collected.push({ year: resolved.year, comp: 'Allover World League', stage: round, match: mr });
          }
        }
      }
    }
  }

  if (db.nations_league && (competition === 'nations_league' || competition === 'enl' || competition === 'european_nations_league' || competition === 'international' || competition === 'all')) {
    const cycleNl =
      resolved.state.international_cycle?.cycleId === db.nations_league.cycleId
        ? resolved.state.international_cycle.nationsLeague
        : null;
    const upcomingByGroup: Record<string, Array<[string, string]>> = {};
    for (const [grp, b] of Object.entries(db.nations_league.leagueA || {})) {
      const rem = b.upcomingFixtures ?? (cycleNl?.leagueA?.[grp] ? cycleNl.leagueA[grp].fixtures.slice(cycleNl.leagueA[grp].playedCount) : []);
      if (rem.length) upcomingByGroup[`League A ${grp}`] = rem;
    }
    for (const [grp, b] of Object.entries(db.nations_league.leagueB || {})) {
      const rem = b.upcomingFixtures ?? (cycleNl?.leagueB?.[grp] ? cycleNl.leagueB[grp].fixtures.slice(cycleNl.leagueB[grp].playedCount) : []);
      if (rem.length) upcomingByGroup[`League B ${grp}`] = rem;
    }
    if (Object.keys(upcomingByGroup).length) meta.nationsLeagueUpcomingFixtures = upcomingByGroup;
  }

  if (db.allover_league && (competition === 'allover_league' || competition === 'allover' || competition === 'allover_world_league' || competition === 'international' || competition === 'all')) {
    const cycleAl =
      resolved.state.international_cycle?.cycleId === db.allover_league.cycleId
        ? resolved.state.international_cycle.alloverLeague
        : null;
    const upcomingByGroup: Record<string, Array<[string, string]>> = {};
    for (const [grp, b] of Object.entries(db.allover_league.groups || {})) {
      const rem = b.upcomingFixtures ?? (cycleAl?.groups?.[grp] ? cycleAl.groups[grp].fixtures.slice(cycleAl.groups[grp].playedCount) : []);
      if (rem.length) upcomingByGroup[`Group ${grp}`] = rem;
    }
    if (Object.keys(upcomingByGroup).length) meta.alloverLeagueUpcomingFixtures = upcomingByGroup;
  }

  const includeDetails = asBool(args.includeEventsAndRatings, collected.length <= 20);
  const capped = collected.slice(0, 100);

  return {
    ...meta,
    totalMatchesMatched: collected.length,
    returnedCount: capped.length,
    truncated: collected.length > capped.length,
    detailsIncluded: includeDetails,
    matches: capped.map((item) => serializeMatch(item.year, item.comp, item.stage, item.match, includeDetails)),
  };
}

async function execSearchMatches(ctx: UniverseToolContext, args: Record<string, unknown>) {
  const clubQuery = asStr(args.club);
  const opponentQuery = asStr(args.opponent);
  const playerQuery = asStr(args.player);
  const competitionFilter = asStr(args.competition)?.toLowerCase();
  const requestedYear = asNum(args.year);
  const allYears = asBool(args.allYears, false);
  const sortBy = (asStr(args.sortBy) || 'most_recent').toLowerCase();
  const limit = Math.min(30, Math.max(1, asNum(args.limit) ?? 15));

  const curYear = ctx.state.meta?.year || 2026;
  const yearsToScan = requestedYear
    ? [requestedYear]
    : allYears
    ? [...(ctx.availableYears.length ? ctx.availableYears : [curYear])].sort((a, b) => b - a).slice(0, 40)
    : [curYear];

  const clubNorm = clubQuery ? norm(clubQuery) : undefined;
  const oppNorm = opponentQuery ? norm(opponentQuery) : undefined;
  const playerNorm = playerQuery ? norm(playerQuery) : undefined;

  interface MatchedRow {
    year: number;
    comp: string;
    compKind: string;
    stage: string;
    match: MatchResult;
    margin: number;
    totalGoals: number;
    xgUpsetScore: number;
    totalShots: number;
  }

  const found: MatchedRow[] = [];
  let seasonsWithDb = 0;

  for (const yr of yearsToScan) {
    const resolved = await resolveSeasonData(ctx, yr);
    if ('error' in resolved || !resolved.matchesDb) continue;
    seasonsWithDb++;
    const all = extractAllMatchesFromDb(resolved.matchesDb, resolved.year);
    for (const nm of all) {
      if (competitionFilter && competitionFilter !== 'all') {
        const compNorm = nm.compKind.toLowerCase();
        const labelNorm = nm.compLabel.toLowerCase();
        const isIntl =
          compNorm === 'world_cup' || compNorm === 'nations_league' || compNorm === 'allover_league';
        if (
          compNorm !== competitionFilter &&
          !labelNorm.includes(competitionFilter) &&
          !(competitionFilter === 'champions_cup' && compNorm === 'champions') &&
          !((competitionFilter === 'second_champions_cup' || competitionFilter === 'scc') && compNorm === 'second_champions') &&
          !(competitionFilter === 'cwc' && compNorm === 'cup') &&
          !(competitionFilter === 'wc' && compNorm === 'world_cup') &&
          !(competitionFilter === 'enl' && compNorm === 'nations_league') &&
          !(competitionFilter === 'allover' && compNorm === 'allover_league') &&
          !((competitionFilter === 'international' || competitionFilter === 'intl') && isIntl)
        ) {
          continue;
        }
      }

      const m = nm.match;
      const hNorm = norm(m.h);
      const aNorm = norm(m.a);
      if (clubNorm && !hNorm.includes(clubNorm) && !aNorm.includes(clubNorm)) continue;
      if (oppNorm && !hNorm.includes(oppNorm) && !aNorm.includes(oppNorm)) continue;

      if (playerNorm) {
        const inRatings = Object.keys(m.ratings || {}).some((n) => norm(n).includes(playerNorm));
        const inMotm = m.motm ? norm(m.motm).includes(playerNorm) : false;
        const inEvents = (m.ev || []).some(
          (ev) =>
            norm(String(ev[3] || '')).includes(playerNorm) ||
            (typeof ev[4] === 'string' && norm(ev[4]).includes(playerNorm))
        );
        if (!inRatings && !inMotm && !inEvents) continue;
      }

      const hg = m.hg ?? 0;
      const ag = m.ag ?? 0;
      const hxg = m.xg?.[0] ?? 0;
      const axg = m.xg?.[1] ?? 0;
      let xgUpsetScore = 0;
      if (hg > ag && hxg + 0.8 < axg) xgUpsetScore = axg - hxg;
      else if (ag > hg && axg + 0.8 < hxg) xgUpsetScore = hxg - axg;

      found.push({
        year: yr,
        comp: nm.compLabel,
        compKind: nm.compKind,
        stage: nm.stage,
        match: m,
        margin: Math.abs(hg - ag),
        totalGoals: hg + ag,
        xgUpsetScore,
        totalShots: (m.shots?.[0] ?? 0) + (m.shots?.[1] ?? 0),
      });
    }
  }

  found.sort((a, b) => {
    switch (sortBy) {
      case 'biggest_margin':
        return b.margin - a.margin || b.totalGoals - a.totalGoals || b.year - a.year;
      case 'highest_scoring':
        return b.totalGoals - a.totalGoals || b.margin - a.margin || b.year - a.year;
      case 'biggest_xg_upset':
        return b.xgUpsetScore - a.xgUpsetScore || b.year - a.year;
      case 'most_shots':
        return b.totalShots - a.totalShots || b.year - a.year;
      default:
        return b.year - a.year;
    }
  });

  const sliced = found.slice(0, limit);
  return {
    scannedYears: yearsToScan,
    seasonsWithMatchDb: seasonsWithDb,
    totalMatchesFound: found.length,
    matches: sliced.map((row) =>
      serializeMatch(row.year, row.comp, row.stage, row.match, sliced.length <= 15)
    ),
  };
}

async function execGetHeadToHead(ctx: UniverseToolContext, args: Record<string, unknown>) {
  const mode = (asStr(args.mode) || 'club').toLowerCase();
  const rawA = asStr(args.entityA);
  const rawB = asStr(args.entityB);
  if (!rawA || !rawB) return { error: 'Both entityA and entityB are required.' };

  const curYear = ctx.state.meta?.year || 2026;
  const years = ctx.availableYears.length ? ctx.availableYears : [curYear];

  if (mode === 'player') {
    const matchA = resolvePlayerMatches(ctx.state, rawA)[0];
    const matchB = resolvePlayerMatches(ctx.state, rawB)[0];
    if (!matchA) return { error: `Player "${rawA}" not found.` };
    if (!matchB) return { error: `Player "${rawB}" not found.` };

    const res = await scanPlayerH2H(
      matchA.name,
      matchB.name,
      ctx.saveId,
      years,
      curYear,
      ctx.state,
      ctx.matchesDb
    );
    return {
      mode: 'player',
      playerA: matchA.name,
      playerB: matchB.name,
      scannedSeasons: res.scannedSeasons,
      totalSharedMatches: res.matches.length,
      oppositeCount: res.oppositeCount,
      teammateCount: res.teammateCount,
      winsA: res.winsA,
      draws: res.draws,
      winsB: res.winsB,
      statsAInH2H: res.statsAInH2H,
      statsBInH2H: res.statsBInH2H,
      recentMatches: res.matches.slice(0, 25).map((r) => ({
        year: r.year,
        comp: r.compLabel,
        stage: r.stage,
        home: r.match.h,
        away: r.match.a,
        score: r.match.sc,
        sameTeam: r.sameTeam,
        ratingA: r.ratingA,
        goalsA: r.goalsA,
        assistsA: r.assistsA,
        ratingB: r.ratingB,
        goalsB: r.goalsB,
        assistsB: r.assistsB,
        motm: r.match.motm,
      })),
    };
  }

  const clubA = resolveClubMatches(ctx.state, rawA)[0];
  const clubB = resolveClubMatches(ctx.state, rawB)[0];
  const natA = !clubA ? resolveNationMatches(ctx.state, rawA)[0] : undefined;
  const natB = !clubB ? resolveNationMatches(ctx.state, rawB)[0] : undefined;
  const nameA = clubA?.name || natA?.name;
  const nameB = clubB?.name || natB?.name;
  if (!nameA) return { error: `Club or nation "${rawA}" not found.` };
  if (!nameB) return { error: `Club or nation "${rawB}" not found.` };

  const res = await scanClubH2H(
    nameA,
    nameB,
    ctx.saveId,
    years,
    curYear,
    ctx.matchesDb
  );
  return {
    mode: natA && natB ? 'nation' : 'club',
    clubA: nameA,
    clubB: nameB,
    scannedSeasons: res.scannedSeasons,
    totalMatches: res.matches.length,
    winsA: res.winsA,
    draws: res.draws,
    winsB: res.winsB,
    goalsA: res.goalsA,
    goalsB: res.goalsB,
    biggestWinA: res.biggestWinA,
    biggestWinB: res.biggestWinB,
    recentMatches: res.matches.slice(0, 25).map((nm) =>
      serializeMatch(nm.year, nm.compLabel, nm.stage, nm.match, res.matches.length <= 12)
    ),
  };
}

async function execGetSeasonStandingsAndAwards(ctx: UniverseToolContext, args: Record<string, unknown>) {
  const requestedYear = asNum(args.year);
  const leagueFilter = asStr(args.leagueCode)?.toUpperCase();
  const ballonDorLimit = Math.min(100, Math.max(5, asNum(args.ballonDorLimit) ?? 25));
  const includeTransfers = asBool(args.includeTransfers, true);
  const includeInjuriesAndRetirements = asBool(args.includeInjuriesAndRetirements, true);

  const resolved = await resolveSeasonData(ctx, requestedYear);
  if ('error' in resolved) return resolved;

  const d = resolved.digest;
  const histEntry = (resolved.state.history || []).find((h) => h.year === resolved.year);

  const standings: Record<string, unknown> = {};
  for (const [lgCode, sData] of Object.entries(d?.standings || {})) {
    if (leagueFilter && leagueFilter !== 'ALL' && lgCode.toUpperCase() !== leagueFilter) continue;
    standings[lgCode] = sData;
  }

  const bdorPool = d?.ballonDor?.top_100?.length ? d.ballonDor.top_100 : d?.ballonDor?.top_10 || [];

  return {
    year: resolved.year,
    hasFullMatchesDb: Boolean(resolved.matchesDb),
    historySummary: histEntry || null,
    standings,
    championsCup: resolved.matchesDb?.champions_cup
      ? {
          champion: resolved.matchesDb.champions_cup.champion,
          runnerUp: resolved.matchesDb.champions_cup.runner_up,
          groups: resolved.matchesDb.champions_cup.groups,
          semis: resolved.matchesDb.champions_cup.semis.map((km) => ({
            home: km.home,
            away: km.away,
            score: km.score,
            winner: km.winner,
            et: km.et,
            pens: km.pens,
            motm: km.motm,
          })),
          final: resolved.matchesDb.champions_cup.final
            ? {
                home: resolved.matchesDb.champions_cup.final.home,
                away: resolved.matchesDb.champions_cup.final.away,
                score: resolved.matchesDb.champions_cup.final.score,
                winner: resolved.matchesDb.champions_cup.final.winner,
                et: resolved.matchesDb.champions_cup.final.et,
                pens: resolved.matchesDb.champions_cup.final.pens,
                motm: resolved.matchesDb.champions_cup.final.motm,
              }
            : null,
          awards: d?.championsAwards || null,
        }
      : { awards: d?.championsAwards || null },
    secondChampionsCup: resolved.matchesDb?.second_champions_cup
      ? {
          champion: resolved.matchesDb.second_champions_cup.champion,
          runnerUp: resolved.matchesDb.second_champions_cup.runner_up,
          groups: resolved.matchesDb.second_champions_cup.groups,
          semis: resolved.matchesDb.second_champions_cup.semis.map((km) => ({
            home: km.home,
            away: km.away,
            score: km.score,
            winner: km.winner,
            et: km.et,
            pens: km.pens,
            motm: km.motm,
          })),
          final: resolved.matchesDb.second_champions_cup.final
            ? {
                home: resolved.matchesDb.second_champions_cup.final.home,
                away: resolved.matchesDb.second_champions_cup.final.away,
                score: resolved.matchesDb.second_champions_cup.final.score,
                winner: resolved.matchesDb.second_champions_cup.final.winner,
                et: resolved.matchesDb.second_champions_cup.final.et,
                pens: resolved.matchesDb.second_champions_cup.final.pens,
                motm: resolved.matchesDb.second_champions_cup.final.motm,
              }
            : null,
          awards: d?.secondChampionsAwards || null,
        }
      : { awards: d?.secondChampionsAwards || null },
    promotionsRelegations: d?.promotionsRelegations || histEntry?.promotions_relegations || null,
    clubWorldCup: resolved.matchesDb?.cup
      ? {
          champion: resolved.matchesDb.cup.champion,
          knockout: resolved.matchesDb.cup.knockout,
          awards: d?.cupAwards || null,
        }
      : { awards: d?.cupAwards || null },
    worldCup: resolved.matchesDb?.world_cup
      ? {
          champion: resolved.matchesDb.world_cup.champion,
          runnerUp: resolved.matchesDb.world_cup.runner_up,
          thirdPlace: resolved.matchesDb.world_cup.third_place,
          fourthPlace: resolved.matchesDb.world_cup.fourth_place,
          groups: resolved.matchesDb.world_cup.groups,
          knockout: resolved.matchesDb.world_cup.knockout,
          awards: resolved.matchesDb.world_cup.awards,
        }
      : d?.worldCupSummary || null,
    nationsLeague: resolved.matchesDb?.nations_league
      ? (() => {
          const nl = resolved.matchesDb.nations_league;
          const cycleNl =
            resolved.state.international_cycle?.cycleId === nl.cycleId
              ? resolved.state.international_cycle.nationsLeague
              : null;
          return {
            cycleId: nl.cycleId,
            phase: nl.phase,
            champion: nl.champion ?? null,
            runnerUp: nl.runner_up ?? null,
            promoted: nl.promoted,
            relegated: nl.relegated,
            awards: nl.awards ?? null,
            leagueAStandings: Object.fromEntries(
              Object.entries(nl.leagueA || {}).map(([g, b]) => [
                g,
                {
                  standings: b.standings,
                  upcomingFixtures:
                    b.upcomingFixtures ??
                    (cycleNl?.leagueA?.[g] ? cycleNl.leagueA[g].fixtures.slice(cycleNl.leagueA[g].playedCount) : []),
                },
              ])
            ),
            leagueBStandings: Object.fromEntries(
              Object.entries(nl.leagueB || {}).map(([g, b]) => [
                g,
                {
                  standings: b.standings,
                  upcomingFixtures:
                    b.upcomingFixtures ??
                    (cycleNl?.leagueB?.[g] ? cycleNl.leagueB[g].fixtures.slice(cycleNl.leagueB[g].playedCount) : []),
                },
              ])
            ),
            finalFour: nl.finalFour || null,
          };
        })()
      : d?.nationsLeagueSummary || null,
    alloverLeague: resolved.matchesDb?.allover_league
      ? (() => {
          const al = resolved.matchesDb.allover_league;
          const cycleAl =
            resolved.state.international_cycle?.cycleId === al.cycleId
              ? resolved.state.international_cycle.alloverLeague
              : null;
          return {
            cycleId: al.cycleId,
            phase: al.phase,
            champion: al.champion ?? null,
            runnerUp: al.runner_up ?? null,
            awards: al.awards ?? null,
            groupStandings: Object.fromEntries(
              Object.entries(al.groups || {}).map(([g, b]) => [
                g,
                {
                  standings: b.standings,
                  upcomingFixtures:
                    b.upcomingFixtures ??
                    (cycleAl?.groups?.[g] ? cycleAl.groups[g].fixtures.slice(cycleAl.groups[g].playedCount) : []),
                },
              ])
            ),
            knockout: al.knockout || null,
          };
        })()
      : d?.alloverLeagueSummary || null,
    fifaRankings: computeWorldNationRankings(resolved.state),
    domesticCupAwards: d?.domesticCupAwards || null,
    seasonLoans: d?.thisSeasonLoans || resolved.state.live_season?.seasonLoans || undefined,
    customCupAwards: d?.customCupAwards || null,
    customCups: resolved.matchesDb?.custom_cups
      ? Object.values(resolved.matchesDb.custom_cups).map((cc) => ({
          id: cc.id,
          name: cc.name,
          shortName: cc.shortName,
          champion: cc.champion,
          runnerUp: cc.runner_up,
          goldenBoot: cc.golden_boot,
          mvp: cc.mvp ?? null,
          groups: cc.groups,
          rounds: Object.fromEntries(
            Object.entries(cc.rounds || {}).map(([rk, gms]) => [
              rk,
              (gms || []).map((km) => ({
                home: km.home,
                away: km.away,
                score: km.score,
                winner: km.winner,
                et: km.et,
                pens: km.pens,
                motm: km.motm,
              })),
            ])
          ),
        }))
      : undefined,
    ballonDor: {
      winner: d?.ballonDor?.winner || histEntry?.ballon_dor || null,
      numCoaches: d?.ballonDor?.num_coaches || 0,
      totalRankedCandidates: bdorPool.length,
      rankings: bdorPool.slice(0, ballonDorLimit),
    },
    globalGoldenBoot: d?.globalBoot || null,
    managerOfSeason: d?.managerOfSeason || null,
    leagueAwards: d?.leagueAwards || {},
    topScorers: (d?.topScorers || []).slice(0, 20),
    clinicalFinishers: (d?.clinicalFinishers || []).slice(0, 15),
    topTransfers: includeTransfers
      ? (d?.thisSeasonTransfers || []).slice(0, 30).map((t) => ({
          player: t.player_name,
          pos: t.player_pos,
          window: t.window || 'Summer',
          from: t.from,
          to: t.to,
          age: t.age_at_transfer,
          ovr: t.overall_at_transfer,
          value: formatMarketValue(t.market_value_at_transfer),
        }))
      : undefined,
    notableInjuries: includeInjuriesAndRetirements ? (d?.significantInjuries || []).slice(0, 15) : undefined,
    retirements: includeInjuriesAndRetirements ? (d?.retiredThisYear || []).slice(0, 20) : undefined,
    internationalRetirements: includeInjuriesAndRetirements ? (d?.internationalRetirements || []).slice(0, 20) : undefined,
    worldHealth: d?.worldHealth || histEntry?.world || null,
    headlines: d?.headlines || [],
  };
}

function execGetRecordsAndRankings(ctx: UniverseToolContext, args: Record<string, unknown>) {
  const category = (asStr(args.category) || 'records').toLowerCase();
  const limit = Math.min(50, Math.max(5, asNum(args.limit) ?? 25));

  if (category === 'fifa_rankings' || category === 'world_rankings' || category === 'nation_rankings') {
    const rankings = computeWorldNationRankings(ctx.state);
    return {
      year: ctx.state.meta?.year,
      totalNations: rankings.length,
      rankings: rankings.slice(0, limit),
    };
  }

  if (category === 'club_power_rankings') {
    const rankings = computeGlobalClubRankings(ctx.state, ctx.digest);
    return {
      year: ctx.state.meta?.year,
      totalClubs: rankings.length,
      rankings: rankings.slice(0, limit).map((r) => ({
        ...r,
        squadValue: formatMarketValue(r.squadValue),
      })),
    };
  }

  if (category === 'positional_rankings') {
    const pos = (asStr(args.position) || 'ALL').toUpperCase();
    const mode = (asStr(args.mode) || 'now').toLowerCase() === 'oat' ? 'oat' : 'now';
    const rows = computePositionalRankings(ctx.state, pos, mode);
    return {
      year: ctx.state.meta?.year,
      position: pos,
      mode,
      totalPlayers: rows.length,
      rankings: rows.slice(0, limit),
    };
  }

  if (category === 'career_leaderboard') {
    const stat = (asStr(args.stat) || 'goals').toLowerCase();
    if (stat === 'intl_caps' || stat === 'intl_goals' || stat === 'intl_assists' || stat === 'world_cup_wins') {
      const intlRows: Array<{
        name: string;
        status: 'active' | 'retired';
        nation: string;
        pos: string;
        club: string;
        caps: number;
        goals: number;
        assists: number;
        worldCupApps: number;
        worldCupGoals: number;
        worldCupWins: number;
        tournamentTrophies: number;
      }> = [];
      for (const lgInfo of Object.values(ctx.state.players || {})) {
        for (const [cname, club] of Object.entries(lgInfo.clubs || {})) {
          for (const p of club.players || []) {
            const is = p.internationalStats;
            if (!is || is.caps === 0) continue;
            intlRows.push({
              name: p.name,
              status: 'active',
              nation: p.nationality,
              pos: p.position,
              club: cname,
              caps: is.caps || 0,
              goals: is.goals || 0,
              assists: is.assists || 0,
              worldCupApps: is.world_cup_apps || 0,
              worldCupGoals: is.world_cup_goals || 0,
              worldCupWins: is.world_cup_wins || 0,
              tournamentTrophies: is.tournament_trophies || 0,
            });
          }
        }
      }
      for (const rp of ctx.state.retired_players || []) {
        const is = rp.internationalStats;
        if (!is || is.caps === 0) continue;
        intlRows.push({
          name: rp.name,
          status: 'retired',
          nation: rp.nationality,
          pos: rp.position,
          club: rp.club_at_retirement,
          caps: is.caps || 0,
          goals: is.goals || 0,
          assists: is.assists || 0,
          worldCupApps: is.world_cup_apps || 0,
          worldCupGoals: is.world_cup_goals || 0,
          worldCupWins: is.world_cup_wins || 0,
          tournamentTrophies: is.tournament_trophies || 0,
        });
      }
      intlRows.sort((a, b) => {
        if (stat === 'intl_caps') return b.caps - a.caps || b.goals - a.goals;
        if (stat === 'intl_assists') return b.assists - a.assists || b.caps - a.caps;
        if (stat === 'world_cup_wins') return b.worldCupWins - a.worldCupWins || b.worldCupGoals - a.worldCupGoals;
        return b.goals - a.goals || b.caps - a.caps;
      });
      return {
        year: ctx.state.meta?.year,
        stat,
        leaders: intlRows.slice(0, limit),
      };
    }

    if (stat === 'clean_sheets' || stat === 'saves') {
      const gkList: Array<{
        name: string;
        status: 'active' | 'retired';
        pos: string;
        club: string;
        league: string;
        cleanSheets: number;
        saves: number;
        apps: number;
        peakOvr: number;
        retiredYear?: number;
      }> = [];
      for (const [lgCode, lgInfo] of Object.entries(ctx.state.players || {})) {
        for (const [cname, club] of Object.entries(lgInfo.clubs || {})) {
          for (const p of club.players || []) {
            const c = careerWithSeason(p);
            if ((c.clean_sheets || 0) > 0 || (c.saves || 0) > 0 || p.position === 'GK') {
              gkList.push({
                name: p.name,
                status: 'active',
                pos: p.position,
                club: cname,
                league: lgCode,
                cleanSheets: c.clean_sheets || 0,
                saves: c.saves || 0,
                apps: c.apps || 0,
                peakOvr: p.peak_overall ?? p.overall,
              });
            }
          }
        }
      }
      for (const rp of ctx.state.retired_players || []) {
        const cs = rp.career_stats?.clean_sheets || 0;
        const sv = rp.career_stats?.saves || 0;
        if (cs > 0 || sv > 0 || rp.position === 'GK') {
          gkList.push({
            name: rp.name,
            status: 'retired',
            pos: rp.position,
            club: rp.club_at_retirement,
            league: rp.league_at_retirement,
            cleanSheets: cs,
            saves: sv,
            apps: rp.career_stats?.apps || 0,
            peakOvr: rp.peak_overall ?? rp.overall_at_retirement,
            retiredYear: rp.retired_year,
          });
        }
      }
      gkList.sort((a, b) =>
        stat === 'saves'
          ? b.saves - a.saves || b.cleanSheets - a.cleanSheets || b.apps - a.apps
          : b.cleanSheets - a.cleanSheets || b.saves - a.saves || b.apps - a.apps
      );
      return {
        year: ctx.state.meta?.year,
        stat,
        leaders: gkList.slice(0, limit),
      };
    }

    const catalog = buildAllPlayersCatalog(ctx.state);
    catalog.sort((a, b) => {
      switch (stat) {
        case 'assists':
          return b.assists - a.assists || b.apps - a.apps;
        case 'apps':
          return b.apps - a.apps || b.goals - a.goals;
        case 'motm':
          return b.motm - a.motm || b.apps - a.apps;
        case 'xg':
          return b.xg - a.xg || b.goals - a.goals;
        case 'ballon_dor':
          return b.bdorWins - a.bdorWins || b.peakOvr - a.peakOvr;
        case 'champions_cup_wins':
          return b.chCupWins - a.chCupWins || b.peakOvr - a.peakOvr;
        case 'peak_ovr':
          return b.peakOvr - a.peakOvr || b.goals - a.goals;
        default:
          return b.goals - a.goals || b.apps - a.apps;
      }
    });
    return {
      year: ctx.state.meta?.year,
      stat,
      leaders: catalog.slice(0, limit),
    };
  }

  if (category === 'competition_history') {
    const comp = asStr(args.competition) || 'champions_cup';
    const lower = comp.toLowerCase().trim();
    const nComp = norm(comp);
    if (lower === 'champions_cup' || nComp === 'champions cup') {
      return { competition: 'Champions Cup', winners: getChampionsCupPastWinners(ctx.state) };
    }
    if (lower === 'second_champions_cup' || lower === 'second_champions' || lower === 'scc' || nComp === 'second champions cup') {
      return { competition: 'Second Champions Cup', winners: getSecondChampionsCupPastWinners(ctx.state) };
    }
    if (lower === 'cwc' || lower === 'club_world_cup' || lower === 'cup' || nComp === 'club world cup') {
      return { competition: 'Club World Cup', winners: getCwcPastWinners(ctx.state) };
    }
    if (lower === 'world_cup' || lower === 'wc' || nComp === 'world cup') {
      return { competition: 'World Cup', winners: getWorldCupPastWinners(ctx.state) };
    }
    if (lower === 'nations_league' || lower === 'enl' || lower === 'european_nations_league' || nComp.includes('nations league')) {
      return { competition: 'European Nations League', winners: getNationsLeaguePastWinners(ctx.state) };
    }
    if (lower === 'allover_league' || lower === 'allover' || lower === 'allover_world_league' || lower === 'awl' || nComp.includes('allover')) {
      return { competition: 'Allover World League', winners: getAlloverLeaguePastWinners(ctx.state) };
    }
    if (lower === 'ballon_dor' || lower === 'awards' || nComp.includes('ballon')) {
      return { competition: 'Awards', ...getAwardPastWinners(ctx.state) };
    }
    if (ctx.state.players?.[comp.toUpperCase()]) {
      return { competition: comp.toUpperCase(), winners: getLeaguePastWinners(ctx.state, comp.toUpperCase()) };
    }
    for (const [lgCode, lgInfo] of Object.entries(ctx.state.players || {})) {
      if (norm(lgInfo.name).includes(nComp)) {
        return { competition: `${lgCode} (${lgInfo.name})`, winners: getLeaguePastWinners(ctx.state, lgCode) };
      }
    }
    for (const [cupId, cupDef] of Object.entries(ctx.state.cups || {})) {
      if (
        norm(cupId) === nComp ||
        norm(cupDef.name) === nComp ||
        norm(cupDef.shortName) === nComp ||
        norm(cupDef.name).includes(nComp)
      ) {
        return { competition: cupDef.name, winners: getCustomCupPastWinners(ctx.state, cupId) };
      }
    }
    if (lower.startsWith('cup_') || nComp.includes('domestic cup') || nComp.includes('pokal') || nComp.includes('copa') || nComp.includes('coupe') || nComp.includes('coppa') || nComp.includes('shield')) {
      return { competition: comp, winners: getDomesticCupPastWinners(ctx.state, comp) };
    }
    return {
      allSeasons: [...(ctx.state.history || [])].reverse(),
    };
  }

  // Default: 'records'
  return {
    year: ctx.state.meta?.year,
    allTimeRecords: ctx.state.records || {},
    recentMilestoneRecords: ctx.digest?.newRecords || [],
  };
}

export function describeToolCallForUi(call: UniverseToolCall): string {
  const args = call.args || {};
  switch (call.name) {
    case 'get_player_profile':
      return `Inspecting player profile${args.playerName ? `: ${args.playerName}` : ''}...`;
    case 'get_club_profile':
      return `Inspecting club dossier${args.clubName ? `: ${args.clubName}` : ''}...`;
    case 'get_matchday_matches':
      return `Reading ${args.competition || 'matchday'} match reports${args.year ? ` (${args.year})` : ''}...`;
    case 'search_matches':
      return `Scanning match archives...`;
    case 'get_head_to_head':
      return `Computing all-time head-to-head record...`;
    case 'get_season_standings_and_awards':
      return `Checking Season ${args.year || ''} tables & awards...`;
    case 'get_records_and_rankings':
      return `Checking universe records & leaderboards...`;
    case 'search_universe':
      return `Searching universe database...`;
    default:
      return `Querying universe archive...`;
  }
}

export async function executeUniverseToolCall(
  ctx: UniverseToolContext,
  call: UniverseToolCall
): Promise<Record<string, unknown>> {
  const args = call.args || {};
  try {
    switch (call.name) {
      case 'search_universe':
        return execSearchUniverse(ctx, args);
      case 'get_player_profile':
        return await execGetPlayerProfile(ctx, args);
      case 'get_club_profile':
        return await execGetClubProfile(ctx, args);
      case 'get_matchday_matches':
        return await execGetMatchdayMatches(ctx, args);
      case 'search_matches':
        return await execSearchMatches(ctx, args);
      case 'get_head_to_head':
        return await execGetHeadToHead(ctx, args);
      case 'get_season_standings_and_awards':
        return await execGetSeasonStandingsAndAwards(ctx, args);
      case 'get_records_and_rankings':
        return execGetRecordsAndRankings(ctx, args);
      default:
        return { error: `Unknown tool: ${call.name}` };
    }
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : `Failed executing ${call.name}`,
    };
  }
}
