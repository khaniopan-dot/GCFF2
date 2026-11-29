import {
  LEAGUE_NATION_MAP,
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
  France: '🇫🇷',
  Spain: '🇪🇸',
  England: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
  Germany: '🇩🇪',
  Italy: '🇮🇹',
  Portugal: '🇵🇹',
  Netherlands: '🇳🇱',
  Belgium: '🇧🇪',
  Croatia: '🇭🇷',
  Denmark: '🇩🇰',
  Switzerland: '🇨🇭',
  Poland: '🇵🇱',
  Serbia: '🇷🇸',
  Scotland: '🏴󠁧󠁢󠁳󠁣󠁴󠁿',
  Argentina: '🇦🇷',
  Brazil: '🇧🇷',
  Uruguay: '🇺🇾',
  Colombia: '🇨🇴',
  Ecuador: '🇪🇨',
  Chile: '🇨🇱',
  Morocco: '🇲🇦',
  Senegal: '🇸🇳',
  Nigeria: '🇳🇬',
  Egypt: '🇪🇬',
  'Ivory Coast': '🇨🇮',
  Japan: '🇯🇵',
  'South Korea': '🇰🇷',
  Australia: '🇦🇺',
  'Saudi Arabia': '🇸🇦',
  USA: '🇺🇸',
  Mexico: '🇲🇽',
  Canada: '🇨🇦',
};

export function getNationFlag(rawNameOrCode?: string | null, leagueHint?: string | null): string {
  if (!rawNameOrCode && !leagueHint) return '🌍';
  const trimmed = (rawNameOrCode || '').trim();
  if (trimmed && NATION_FLAGS[trimmed]) return NATION_FLAGS[trimmed];
  const byCode = NATIONAL_TEAM_BY_CODE[trimmed.toUpperCase()];
  if (byCode && NATION_FLAGS[byCode.name]) return NATION_FLAGS[byCode.name];
  const normalized = normalizeNationality(rawNameOrCode, leagueHint);
  return NATION_FLAGS[normalized] || '🌍';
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
