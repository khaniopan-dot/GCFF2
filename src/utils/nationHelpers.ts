import {
  LEAGUE_NATION_MAP,
  LEGACY_NAT_CODE_MAP,
  NATION_LEAGUE_MAP,
  NATIONAL_TEAM_BY_CODE,
  NATIONAL_TEAM_BY_NAME,
  NATIONAL_TEAMS_32,
  normalizeNationality,
} from '../engine/constants';
import type {
  MatchesDatabase,
  MatchResult,
  NationalTeamState,
  Player,
  RetiredPlayer,
  StateFile,
  YearbookDigest,
} from '../types/gcff';
import { extractAllMatchesFromDb } from './worldAnalytics';

export const NATION_FLAGS: Record<string, string> = {
  France: 'FRA',
  Spain: 'ESP',
  England: 'ENG',
  Germany: 'GER',
  Italy: 'ITA',
  Portugal: 'POR',
  Netherlands: 'NED',
  Belgium: 'BEL',
  Croatia: 'CRO',
  Denmark: 'DEN',
  Switzerland: 'SUI',
  Poland: 'POL',
  Serbia: 'SRB',
  Scotland: 'SCO',
  Argentina: 'ARG',
  Brazil: 'BRA',
  Uruguay: 'URU',
  Colombia: 'COL',
  Ecuador: 'ECU',
  Chile: 'CHI',
  Morocco: 'MAR',
  Senegal: 'SEN',
  Nigeria: 'NGA',
  Egypt: 'EGY',
  'Ivory Coast': 'CIV',
  Japan: 'JPN',
  'South Korea': 'KOR',
  Australia: 'AUS',
  'Saudi Arabia': 'KSA',
  USA: 'USA',
  Mexico: 'MEX',
  Canada: 'CAN',
};

export function getNationFlag(rawNameOrCode?: string | null, leagueHint?: string | null): string {
  if (!rawNameOrCode && !leagueHint) return 'INT';
  const trimmed = (rawNameOrCode || '').trim();
  if (trimmed && NATION_FLAGS[trimmed]) return NATION_FLAGS[trimmed];
  const byCode = NATIONAL_TEAM_BY_CODE[trimmed.toUpperCase()];
  if (byCode && NATION_FLAGS[byCode.name]) return NATION_FLAGS[byCode.name];
  const normalized = normalizeNationality(rawNameOrCode, leagueHint);
  return NATION_FLAGS[normalized] || 'INT';
}

export type NationFlagLayout =
  | 'v3'
  | 'v3_canada'
  | 'v3_mexico'
  | 'v3_senegal'
  | 'h2'
  | 'h3'
  | 'h3_spain'
  | 'h3_argentina'
  | 'h3_colombia'
  | 'h3_ecuador'
  | 'h3_serbia'
  | 'h3_egypt'
  | 'h3_croatia'
  | 'nordic'
  | 'cross_eng'
  | 'saltire_sco'
  | 'swiss'
  | 'portugal'
  | 'brazil'
  | 'uruguay'
  | 'chile'
  | 'morocco'
  | 'japan'
  | 'korea'
  | 'australia'
  | 'ksa'
  | 'usa'
  | 'globe';

export interface NationFlagSpec {
  code: string;
  name: string;
  layout: NationFlagLayout;
  colors: string[];
  accent?: string;
}

export const NATION_FLAG_SPECS: Record<string, NationFlagSpec> = {
  France: { code: 'FRA', name: 'France', layout: 'v3', colors: ['#002654', '#FFFFFF', '#CE1126'] },
  Spain: { code: 'ESP', name: 'Spain', layout: 'h3_spain', colors: ['#AA151B', '#F1BF00', '#AA151B'], accent: '#7A1C1C' },
  England: { code: 'ENG', name: 'England', layout: 'cross_eng', colors: ['#FFFFFF', '#CE1124'] },
  Germany: { code: 'GER', name: 'Germany', layout: 'h3', colors: ['#000000', '#DD0000', '#FFCE00'] },
  Italy: { code: 'ITA', name: 'Italy', layout: 'v3', colors: ['#009246', '#FFFFFF', '#CE2B37'] },
  Portugal: { code: 'POR', name: 'Portugal', layout: 'portugal', colors: ['#006600', '#FF0000'], accent: '#FFCC00' },
  Netherlands: { code: 'NED', name: 'Netherlands', layout: 'h3', colors: ['#AE1C28', '#FFFFFF', '#21468B'] },
  Belgium: { code: 'BEL', name: 'Belgium', layout: 'v3', colors: ['#000000', '#FDDA24', '#EF3340'] },
  Croatia: { code: 'CRO', name: 'Croatia', layout: 'h3_croatia', colors: ['#FF0000', '#FFFFFF', '#171796'], accent: '#171796' },
  Denmark: { code: 'DEN', name: 'Denmark', layout: 'nordic', colors: ['#C8102E', '#FFFFFF'] },
  Switzerland: { code: 'SUI', name: 'Switzerland', layout: 'swiss', colors: ['#D52B1E', '#FFFFFF'] },
  Poland: { code: 'POL', name: 'Poland', layout: 'h2', colors: ['#FFFFFF', '#DC143C'] },
  Serbia: { code: 'SRB', name: 'Serbia', layout: 'h3_serbia', colors: ['#C6363C', '#0C4076', '#FFFFFF'], accent: '#EDB92E' },
  Scotland: { code: 'SCO', name: 'Scotland', layout: 'saltire_sco', colors: ['#005EB8', '#FFFFFF'] },
  Argentina: { code: 'ARG', name: 'Argentina', layout: 'h3_argentina', colors: ['#74ACDF', '#FFFFFF', '#74ACDF'], accent: '#F6B40E' },
  Brazil: { code: 'BRA', name: 'Brazil', layout: 'brazil', colors: ['#009C3B', '#FFDF00', '#002776'], accent: '#FFFFFF' },
  Uruguay: { code: 'URU', name: 'Uruguay', layout: 'uruguay', colors: ['#FFFFFF', '#0038A8'], accent: '#FCD116' },
  Colombia: { code: 'COL', name: 'Colombia', layout: 'h3_colombia', colors: ['#FCD116', '#003893', '#CE1126'] },
  Ecuador: { code: 'ECU', name: 'Ecuador', layout: 'h3_ecuador', colors: ['#FFD100', '#0033A0', '#EF3340'], accent: '#8B5E34' },
  Chile: { code: 'CHI', name: 'Chile', layout: 'chile', colors: ['#FFFFFF', '#D52B1E', '#0039A6'] },
  Morocco: { code: 'MAR', name: 'Morocco', layout: 'morocco', colors: ['#C1272D', '#006233'] },
  Senegal: { code: 'SEN', name: 'Senegal', layout: 'v3_senegal', colors: ['#00853F', '#FDEF42', '#E31B23'] },
  Nigeria: { code: 'NGA', name: 'Nigeria', layout: 'v3', colors: ['#008751', '#FFFFFF', '#008751'] },
  Egypt: { code: 'EGY', name: 'Egypt', layout: 'h3_egypt', colors: ['#CE1126', '#FFFFFF', '#000000'], accent: '#C09300' },
  'Ivory Coast': { code: 'CIV', name: 'Ivory Coast', layout: 'v3', colors: ['#F77F00', '#FFFFFF', '#009E60'] },
  Japan: { code: 'JPN', name: 'Japan', layout: 'japan', colors: ['#FFFFFF', '#BC002D'] },
  'South Korea': { code: 'KOR', name: 'South Korea', layout: 'korea', colors: ['#FFFFFF', '#CD2E3A', '#0047A0'], accent: '#000000' },
  Australia: { code: 'AUS', name: 'Australia', layout: 'australia', colors: ['#00008B', '#FFFFFF', '#FF0000'] },
  'Saudi Arabia': { code: 'KSA', name: 'Saudi Arabia', layout: 'ksa', colors: ['#006C35', '#FFFFFF'] },
  USA: { code: 'USA', name: 'USA', layout: 'usa', colors: ['#B22234', '#FFFFFF', '#3C3B6E'] },
  Mexico: { code: 'MEX', name: 'Mexico', layout: 'v3_mexico', colors: ['#006847', '#FFFFFF', '#CE1126'], accent: '#8B5A2B' },
  Canada: { code: 'CAN', name: 'Canada', layout: 'v3_canada', colors: ['#FF0000', '#FFFFFF', '#FF0000'] },
};

const GLOBE_FALLBACK_SPEC: NationFlagSpec = {
  code: 'INT',
  name: 'International',
  layout: 'globe',
  colors: ['#0F172A', '#38BDF8', '#34D399'],
};

export function getNationFlagSpec(rawNameOrCode?: string | null, leagueHint?: string | null): NationFlagSpec {
  if (!rawNameOrCode && !leagueHint) return GLOBE_FALLBACK_SPEC;
  const trimmed = (rawNameOrCode || '').trim();
  if (trimmed && NATION_FLAG_SPECS[trimmed]) return NATION_FLAG_SPECS[trimmed];
  const lower = trimmed.toLowerCase();
  if (lower) {
    const ciSpec = Object.values(NATION_FLAG_SPECS).find((s) => s.name.toLowerCase() === lower);
    if (ciSpec) return ciSpec;
  }
  const upper = trimmed.toUpperCase();
  const byCode = NATIONAL_TEAM_BY_CODE[upper];
  if (byCode && NATION_FLAG_SPECS[byCode.name]) return NATION_FLAG_SPECS[byCode.name];
  const legacyName = LEGACY_NAT_CODE_MAP[upper];
  if (legacyName && NATION_FLAG_SPECS[legacyName]) return NATION_FLAG_SPECS[legacyName];
  if (leagueHint && LEAGUE_NATION_MAP[leagueHint]) {
    const byLeague = LEAGUE_NATION_MAP[leagueHint];
    if (NATION_FLAG_SPECS[byLeague]) return NATION_FLAG_SPECS[byLeague];
  }
  return GLOBE_FALLBACK_SPEC;
}

export function getNationCode(rawNameOrCode?: string | null): string {
  const trimmed = (rawNameOrCode || '').trim();
  if (NATIONAL_TEAM_BY_NAME[trimmed]) return NATIONAL_TEAM_BY_NAME[trimmed].code;
  const upper = trimmed.toUpperCase();
  if (NATIONAL_TEAM_BY_CODE[upper]) return NATIONAL_TEAM_BY_CODE[upper].code;
  const normalized = normalizeNationality(trimmed);
  return NATIONAL_TEAM_BY_NAME[normalized]?.code || upper.slice(0, 3) || 'INT';
}

export function getLeagueNationName(leagueCode?: string | null): string | null {
  if (!leagueCode) return null;
  return LEAGUE_NATION_MAP[leagueCode] || null;
}

export function getNationDomesticLeague(nationName?: string | null): string | null {
  if (!nationName) return null;
  return NATION_LEAGUE_MAP[nationName] || NATIONAL_TEAM_BY_NAME[nationName]?.domesticLeague || null;
}

export function isNationalTeamName(name?: string | null, state?: StateFile | null): boolean {
  if (!name) return false;
  if (state?.nations?.[name]) return true;
  return Boolean(NATIONAL_TEAM_BY_NAME[name]);
}

export function resolveNationalTeamState(
  name: string,
  state?: StateFile | null
): NationalTeamState | null {
  const existing = state?.nations?.[name];
  if (existing) return existing;

  const spec = NATIONAL_TEAM_BY_NAME[name] || NATIONAL_TEAM_BY_NAME[normalizeNationality(name)];
  if (!spec) return null;

  const eurSorted = NATIONAL_TEAMS_32.filter((n) => n.confederation === 'Europe').sort(
    (a, b) => b.initialPoints - a.initialPoints
  );
  const eurIdx = eurSorted.findIndex((n) => n.name === spec.name);
  const globalSorted = [...NATIONAL_TEAMS_32].sort((a, b) => b.initialPoints - a.initialPoints);
  const rankIdx = globalSorted.findIndex((n) => n.name === spec.name);

  return {
    id: `NAT_${spec.code}`,
    name: spec.name,
    code: spec.code,
    confederation: spec.confederation,
    domesticLeague: spec.domesticLeague,
    colors: spec.colors,
    playing_style: spec.defaultStyle,
    in_possession_formation: '4-3-3',
    out_of_possession_formation: '4-4-2',
    manager: {
      name: `${spec.name} Head Coach`,
      age: 49,
      preferred_style: spec.defaultStyle,
      tactic_bonus: { att: 1, mid: 1, def: 1 },
    },
    morale: 76,
    ranking_points: spec.initialPoints,
    world_rank: rankIdx >= 0 ? rankIdx + 1 : 16,
    nations_league_division:
      spec.confederation === 'Europe' ? (eurIdx >= 0 && eurIdx < 8 ? 'A' : 'B') : undefined,
    trophies: {
      world_cup_titles: 0,
      world_cup_finals: 0,
      world_cup_third_place: 0,
      nations_league_titles: 0,
      nations_league_finals: 0,
      allover_league_titles: 0,
      allover_league_finals: 0,
    },
    current_squad_ids: [],
    reserve_players: [],
  };
}

export interface NationSquadMemberView {
  player: Player;
  club: string;
  league: string;
  isDomestic: boolean;
  isReserve: boolean;
  selectionScore: number;
  caps: number;
  goals: number;
  assists: number;
  avgRating: number;
}

export interface NationSquadBreakdown {
  nation: NationalTeamState;
  domesticLeague: string | null;
  calledUp: NationSquadMemberView[];
  eligiblePool: NationSquadMemberView[];
  internationalRetireesActive: NationSquadMemberView[];
  internationalRetireesRetired: RetiredPlayer[];
}

const POS_BUCKET_ORDER: Record<string, number> = {
  GK: 0,
  CB: 1,
  LB: 2,
  RB: 2,
  LWB: 2,
  RWB: 2,
  CDM: 3,
  CM: 3,
  LM: 3,
  RM: 3,
  CAM: 3,
  LW: 4,
  RW: 4,
  ST: 4,
};

function playerIdentityKey(p: Player): string {
  return p.id || p.name;
}

export function getNationSquadView(
  nationName: string,
  state: StateFile
): NationSquadBreakdown | null {
  const nation = resolveNationalTeamState(nationName, state);
  if (!nation) return null;

  const domesticLeague = nation.domesticLeague || getNationDomesticLeague(nation.name);
  const allCompatriots: NationSquadMemberView[] = [];
  const intlRetireesActive: NationSquadMemberView[] = [];

  for (const [lgCode, lgInfo] of Object.entries(state.players || {})) {
    for (const [cname, club] of Object.entries(lgInfo.clubs || {})) {
      for (const p of club.players || []) {
        const nat = normalizeNationality(p.nationality, lgCode, p.id || p.name);
        if (nat !== nation.name && p.nationality !== nation.name) continue;
        const ist = p.internationalStats;
        const caps = ist?.caps || 0;
        const avgRating =
          ist && (ist.rating_count || 0) > 0
            ? Math.round((ist.rating_sum / ist.rating_count) * 100) / 100
            : 0;
        const isDomestic = Boolean(domesticLeague && lgCode === domesticLeague);
        const item: NationSquadMemberView = {
          player: p,
          club: cname,
          league: lgCode,
          isDomestic,
          isReserve: false,
          selectionScore: p.overall + (isDomestic ? 4 : 0),
          caps,
          goals: ist?.goals || 0,
          assists: ist?.assists || 0,
          avgRating,
        };
        if (p.internationalRetired) {
          intlRetireesActive.push(item);
        } else {
          allCompatriots.push(item);
        }
      }
    }
  }

  for (const rp of nation.reserve_players || []) {
    const ist = rp.internationalStats;
    const caps = ist?.caps || 0;
    const avgRating =
      ist && (ist.rating_count || 0) > 0
        ? Math.round((ist.rating_sum / ist.rating_count) * 100) / 100
        : 0;
    const item: NationSquadMemberView = {
      player: rp,
      club: rp.domestic_club_label || `${nation.name} Domestic XI`,
      league: domesticLeague || 'NAT',
      isDomestic: true,
      isReserve: true,
      selectionScore: rp.overall + 4,
      caps,
      goals: ist?.goals || 0,
      assists: ist?.assists || 0,
      avgRating,
    };
    if (!rp.internationalRetired) {
      allCompatriots.push(item);
    }
  }

  const squadIds = new Set(nation.current_squad_ids || []);
  let calledUp: NationSquadMemberView[] = [];
  let eligiblePool: NationSquadMemberView[] = [];

  if (squadIds.size > 0) {
    for (const item of allCompatriots) {
      if (squadIds.has(playerIdentityKey(item.player)) || squadIds.has(item.player.name)) {
        calledUp.push(item);
      } else {
        eligiblePool.push(item);
      }
    }
  }

  // Fallback for legacy saves or incomplete current_squad_ids
  if (calledUp.length === 0 && allCompatriots.length > 0) {
    const ranked = [...allCompatriots].sort(
      (a, b) => b.selectionScore - a.selectionScore || b.player.overall - a.player.overall
    );
    calledUp = ranked.slice(0, 25);
    const chosenSet = new Set(calledUp.map((m) => playerIdentityKey(m.player)));
    eligiblePool = ranked.filter((m) => !chosenSet.has(playerIdentityKey(m.player)));
  }

  calledUp.sort(
    (a, b) =>
      (POS_BUCKET_ORDER[a.player.position] ?? 5) - (POS_BUCKET_ORDER[b.player.position] ?? 5) ||
      b.player.overall - a.player.overall
  );
  eligiblePool.sort(
    (a, b) => b.selectionScore - a.selectionScore || b.player.overall - a.player.overall
  );
  intlRetireesActive.sort(
    (a, b) => b.caps - a.caps || b.player.overall - a.player.overall
  );

  const internationalRetireesRetired = (state.retired_players || [])
    .filter((rp) => {
      const nat = normalizeNationality(rp.nationality, rp.league_at_retirement, rp.id || rp.name);
      return nat === nation.name || rp.nationality === nation.name;
    })
    .sort(
      (a, b) =>
        (b.internationalStats?.caps || 0) - (a.internationalStats?.caps || 0) ||
        (b.peak_overall || b.overall_at_retirement) - (a.peak_overall || a.overall_at_retirement)
    );

  return {
    nation,
    domesticLeague,
    calledUp,
    eligiblePool,
    internationalRetireesActive: intlRetireesActive,
    internationalRetireesRetired,
  };
}

export interface InternationalMatchAppearance {
  year: number;
  compLabel: string;
  compKind: 'world_cup' | 'nations_league' | 'allover_league';
  stage: string;
  match: MatchResult;
  side: 'H' | 'A';
  rating?: number;
  goals?: number;
  assists?: number;
}

export function scanSeasonInternationalMatches(
  matchesDb: MatchesDatabase | null,
  targetName: string,
  mode: 'nation' | 'player'
): InternationalMatchAppearance[] {
  if (!matchesDb) return [];
  const all = extractAllMatchesFromDb(matchesDb, matchesDb.year);
  const rows: InternationalMatchAppearance[] = [];

  for (const nm of all) {
    if (
      nm.compKind !== 'world_cup' &&
      nm.compKind !== 'nations_league' &&
      nm.compKind !== 'allover_league'
    ) {
      continue;
    }
    const m = nm.match;
    if (mode === 'nation') {
      if (m.h !== targetName && m.a !== targetName) continue;
      rows.push({
        year: nm.year,
        compLabel: nm.compLabel,
        compKind: nm.compKind,
        stage: nm.stage,
        match: m,
        side: m.h === targetName ? 'H' : 'A',
      });
    } else {
      const rating = m.ratings?.[targetName];
      let goals = 0;
      let assists = 0;
      let side: 'H' | 'A' | null = null;
      for (const ev of m.ev || []) {
        if (ev[1] === 'G') {
          if (ev[3] === targetName) {
            goals++;
            side = ev[2];
          }
          if (ev[4] === targetName) {
            assists++;
            side = ev[2];
          }
        } else if (ev[1] === 'Y' || ev[1] === 'R' || ev[1] === 'I') {
          if (ev[3] === targetName) side = ev[2];
        } else if (ev[1] === 'S') {
          if (ev[3] === targetName || ev[4] === targetName) side = ev[2];
        }
      }
      if (rating === undefined && side === null) continue;
      rows.push({
        year: nm.year,
        compLabel: nm.compLabel,
        compKind: nm.compKind,
        stage: nm.stage,
        match: m,
        side: side || 'H',
        rating,
        goals,
        assists,
      });
    }
  }

  return rows;
}

export interface InternationalCycleStatusSummary {
  isWorldCupYear: boolean;
  isCwcYear: boolean;
  cycleLabel: string;
  cyclePhase: 'WORLD_CUP_SUMMER' | 'YEAR_1_GROUPS' | 'YEAR_2_FINALS' | 'OFF_CYCLE';
  worldCupChampion: string | null;
  enlChampion: string | null;
  alloverChampion: string | null;
  nextWorldCupYear: number;
}

export function getInternationalCycleStatus(
  year: number,
  state: StateFile,
  digest?: YearbookDigest | null,
  matchesDb?: MatchesDatabase | null
): InternationalCycleStatusSummary {
  const isWorldCupYear = Boolean(digest?.isWorldCupYear || matchesDb?.world_cup || year % 4 === 2);
  const isCwcYear = Boolean(digest?.isCupYear || matchesDb?.cup || year % 4 === 0);

  const nlPhase =
    matchesDb?.nations_league?.phase ||
    digest?.nationsLeagueSummary?.phase ||
    (state.international_cycle?.active ? 'YEAR_1_GROUPS' : null);

  let cyclePhase: InternationalCycleStatusSummary['cyclePhase'] = 'OFF_CYCLE';
  let cycleLabel = 'International Windows';

  if (isWorldCupYear) {
    cyclePhase = 'WORLD_CUP_SUMMER';
    cycleLabel = 'World Cup Summer + ENL / Allover Breaks';
  } else if (nlPhase === 'YEAR_2_FINALS') {
    cyclePhase = 'YEAR_2_FINALS';
    cycleLabel = 'ENL & Allover Finals Year';
  } else if (nlPhase === 'YEAR_1_GROUPS') {
    cyclePhase = 'YEAR_1_GROUPS';
    cycleLabel = 'ENL & Allover Group Stage (Year 1)';
  }

  let nextWorldCupYear = year;
  while (nextWorldCupYear % 4 !== 2) nextWorldCupYear++;

  return {
    isWorldCupYear,
    isCwcYear,
    cycleLabel,
    cyclePhase,
    worldCupChampion: matchesDb?.world_cup?.champion || digest?.worldCupSummary?.champion || null,
    enlChampion:
      matchesDb?.nations_league?.champion || digest?.nationsLeagueSummary?.champion || null,
    alloverChampion:
      matchesDb?.allover_league?.champion || digest?.alloverLeagueSummary?.champion || null,
    nextWorldCupYear,
  };
}
