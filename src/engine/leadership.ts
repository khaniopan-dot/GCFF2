import { findHistoricDerby, HISTORIC_DERBIES, getLeagueTier } from './constants';
import type {
  Club,
  ClubRivalry,
  LeagueEntry,
  MatchResult,
  Player,
  StandingRow,
  StateFile,
} from '../types/gcff';

export interface ActiveLeadershipEffect {
  captainOnField: Player | null;
  viceOnField: Player | null;
  leaderName: string | null;
  isViceLeading: boolean;
  composureBonus: number; // Applied to defensive & tactical stability under pressure
  penaltyBonus: number; // Added to penalty shootout conversion probability
  disciplineDampening: number; // Multiplier for yellow/red card probability
}

export interface MatchRivalryMeta {
  isDerby: boolean;
  label?: string;
  intensity: number; // 0..100
  isHistoric: boolean;
}

function unitBucket(pos: string): 'GK' | 'DEF' | 'MID' | 'ATT' {
  if (pos === 'GK') return 'GK';
  if (pos === 'CB' || pos === 'LB' || pos === 'RB') return 'DEF';
  if (pos === 'CDM' || pos === 'CM' || pos === 'CAM' || pos === 'LM' || pos === 'RM') return 'MID';
  return 'ATT';
}

export function computePlayerLeadershipScore(p: Player, clubName?: string): number {
  if (p.career_ending_injury) return -999;
  const a = p.attributes || ({} as Player['attributes']);
  const composure = a.Composure ?? 65;
  const moral = a.Moral ?? 75;
  const workrate = a.Workrate ?? 65;
  const positioning = a.Positioning ?? 65;

  let score =
    (p.overall ?? 65) * 1.15 +
    composure * 0.42 +
    moral * 0.25 +
    workrate * 0.22 +
    positioning * 0.16;

  // Experience & maturity curve
  if (p.age >= 29) score += 13;
  else if (p.age >= 26) score += 9;
  else if (p.age >= 23) score += 3;
  else if (p.age <= 20) score -= 14;
  else score -= 4;

  const seasons = p.career_stats?.seasons ?? 0;
  score += Math.min(10, seasons * 1.4);

  const traits = p.traits || [];
  if (traits.includes('Big-Game Clutch')) score += 5;
  if (traits.includes('One-Club Man') || traits.includes('Loyal')) score += 5;
  if (traits.includes('Set-Piece Specialist')) score += 1.5;

  if (clubName && p.peak_club === clubName) score += 2.5;
  if (p.position === 'GK') score -= 2.5; // Slight outfield preference unless standout GK veteran
  if (p.squad_role === 'Fringe') score -= 10;
  else if (p.squad_role === 'Squad') score -= 4;

  if (p.is_captain) score += 6.5; // Incumbency continuity
  else if (p.is_vice_captain) score += 2.0;

  return Math.round(score * 10) / 10;
}

/**
 * Assigns Captain (C), Vice-Captain (VC), and pairs U21 prospects with veteran mentors.
 */
export function assignClubCaptainsAndMentors(club: Club, clubName: string, isTier2 = false): void {
  const active = (club.players || []).filter((p) => !p.career_ending_injury);
  if (!active.length) {
    club.captain_id = null;
    club.vice_captain_id = null;
    return;
  }

  const scored = active
    .map((p) => ({
      player: p,
      score: computePlayerLeadershipScore(p, clubName),
    }))
    .sort((a, b) => b.score - a.score || b.player.overall - a.player.overall || b.player.age - a.player.age);

  // Respect existing captain if still an important squad member within 8 leadership pts of the top challenger
  let captain = scored[0].player;
  if (club.captain_id) {
    const existing = scored.find((s) => s.player.id === club.captain_id);
    if (
      existing &&
      existing.player.squad_role !== 'Fringe' &&
      scored[0].score - existing.score < 8.0
    ) {
      captain = existing.player;
    }
  }

  const viceCandidate = scored.find((s) => s.player.id !== captain.id)?.player ?? null;

  club.captain_id = captain.id;
  club.vice_captain_id = viceCandidate?.id ?? null;

  for (const p of club.players || []) {
    p.is_captain = p.id === club.captain_id;
    p.is_vice_captain = p.id === club.vice_captain_id;
    p.mentored_by = null;
  }

  // Pair U21 prospects (age <= 21) with veteran leaders (age >= 26, or captain/vice aged >= 24)
  const minMentorOvr = isTier2 ? 62 : 71;
  const eligibleMentors = scored
    .filter(({ player: m }) => {
      if (m.id === club.captain_id || m.id === club.vice_captain_id) return m.age >= 24;
      return m.age >= 26 && m.overall >= minMentorOvr && m.squad_role !== 'Fringe';
    })
    .map(({ player: m, score }) => ({
      mentor: m,
      score,
      unit: unitBucket(m.position),
      menteeCount: 0,
    }));

  if (!eligibleMentors.length) return;

  const u21Prospects = active
    .filter((p) => p.age <= 21 && p.id !== club.captain_id && p.id !== club.vice_captain_id)
    .sort((a, b) => (b.potential ?? b.overall) - (a.potential ?? a.overall) || b.overall - a.overall);

  for (const youth of u21Prospects) {
    const yUnit = unitBucket(youth.position);
    let bestPool = eligibleMentors.filter((m) => m.unit === yUnit && m.menteeCount < 3);
    if (!bestPool.length && yUnit !== 'GK') {
      bestPool = eligibleMentors.filter((m) => m.unit !== 'GK' && m.menteeCount < 3);
    }
    if (!bestPool.length) {
      bestPool = eligibleMentors.filter((m) => m.menteeCount < 3);
    }
    if (!bestPool.length) break;

    bestPool.sort((a, b) => {
      const aCap = a.mentor.is_captain ? 8 : a.mentor.is_vice_captain ? 4 : 0;
      const bCap = b.mentor.is_captain ? 8 : b.mentor.is_vice_captain ? 4 : 0;
      return b.score + bCap - b.menteeCount * 6 - (a.score + aCap - a.menteeCount * 6);
    });

    const chosen = bestPool[0];
    chosen.menteeCount += 1;
    youth.mentored_by = {
      mentorId: chosen.mentor.id,
      mentorName: chosen.mentor.name,
      roleScore: Math.round(chosen.score),
    };
  }
}

export function ensureUniverseLeadership(db: Record<string, LeagueEntry>): void {
  for (const [lgCode, lgInfo] of Object.entries(db || {})) {
    const isT2 = getLeagueTier(lgCode, lgInfo) === 2;
    for (const [cname, club] of Object.entries(lgInfo.clubs || {})) {
      assignClubCaptainsAndMentors(club, cname, isT2);
    }
  }
}

/**
 * Evaluates on-pitch leadership presence for match composure, discipline, and shootout poise.
 */
export function getActiveLeadershipOnPitch(
  onFieldPlayers: Player[],
  club?: Club
): ActiveLeadershipEffect {
  let captainOnField: Player | null = null;
  let viceOnField: Player | null = null;

  for (const p of onFieldPlayers) {
    if (p.is_captain || (club?.captain_id && p.id === club.captain_id)) {
      captainOnField = p;
    } else if (p.is_vice_captain || (club?.vice_captain_id && p.id === club.vice_captain_id)) {
      viceOnField = p;
    }
  }

  const activeLeader = captainOnField || viceOnField;
  if (!activeLeader) {
    return {
      captainOnField: null,
      viceOnField: null,
      leaderName: null,
      isViceLeading: false,
      composureBonus: -0.35,
      penaltyBonus: -0.01,
      disciplineDampening: 1.05,
    };
  }

  const isVice = !captainOnField;
  const comp = activeLeader.attributes?.Composure ?? 68;
  const moral = activeLeader.attributes?.Moral ?? 75;
  const traits = activeLeader.traits || [];
  const rawQuality = Math.max(0, (comp * 0.65 + moral * 0.35 - 64) / 32); // ~0..1.1
  const clutchExtra = traits.includes('Big-Game Clutch') ? 0.22 : 0;
  const scale = isVice ? 0.6 : 1.0;

  return {
    captainOnField,
    viceOnField,
    leaderName: activeLeader.name,
    isViceLeading: isVice,
    composureBonus: Math.round(((0.45 + rawQuality * 0.8 + clutchExtra) * scale) * 100) / 100,
    penaltyBonus: Math.round(((0.015 + rawQuality * 0.025 + (clutchExtra > 0 ? 0.01 : 0)) * scale) * 1000) / 1000,
    disciplineDampening: isVice ? 0.94 : 0.89,
  };
}

/**
 * Seeds historic city/regional derbies onto Club.rivalries across all leagues without clobbering existing tallies.
 */
export function seedClubHistoricRivalries(db: Record<string, LeagueEntry>): void {
  const clubMap = new Map<string, Club>();
  for (const lgInfo of Object.values(db || {})) {
    for (const [cname, club] of Object.entries(lgInfo.clubs || {})) {
      clubMap.set(cname, club);
    }
  }

  const upsert = (club: Club, opponent: string, label: string, intensity: number, reason: string) => {
    club.rivalries = club.rivalries || [];
    const existing = club.rivalries.find((r) => r.opponent === opponent);
    if (existing) {
      existing.isHistoric = true;
      existing.intensity = Math.max(existing.intensity, intensity);
      if (!existing.label) existing.label = label;
      if (!existing.reason) existing.reason = reason;
    } else {
      club.rivalries.push({
        opponent,
        intensity,
        label,
        reason,
        isHistoric: true,
        matches: 0,
        wins: 0,
        draws: 0,
        losses: 0,
      });
    }
  };

  for (const derby of HISTORIC_DERBIES) {
    const [a, b] = derby.clubs;
    const clubA = clubMap.get(a);
    const clubB = clubMap.get(b);
    if (clubA && clubB) {
      upsert(clubA, b, derby.label, derby.intensity, derby.reason);
      upsert(clubB, a, derby.label, derby.intensity, derby.reason);
    }
  }
}

export function getMatchRivalryInfo(
  homeName: string,
  awayName: string,
  hClub?: Club,
  aClub?: Club
): MatchRivalryMeta {
  const historic = findHistoricDerby(homeName, awayName);
  const hRival = hClub?.rivalries?.find((r) => r.opponent === awayName);
  const aRival = aClub?.rivalries?.find((r) => r.opponent === homeName);

  const maxInt = Math.max(historic?.intensity ?? 0, hRival?.intensity ?? 0, aRival?.intensity ?? 0);
  if (historic || maxInt >= 55) {
    return {
      isDerby: true,
      label: historic?.label || hRival?.label || aRival?.label || 'Fierce Rivalry',
      intensity: maxInt || 75,
      isHistoric: Boolean(historic || hRival?.isHistoric || aRival?.isHistoric),
    };
  }
  return { isDerby: false, intensity: 0, isHistoric: false };
}

export function recordDerbyMatchResult(
  hClub: Club | undefined,
  aClub: Club | undefined,
  homeName: string,
  awayName: string,
  hg: number,
  ag: number,
  winnerName: string | undefined,
  season: number,
  rivalry: MatchRivalryMeta,
  extra?: {
    competition?: string;
    pens?: { H: number; A: number };
    motm?: string | null;
  }
): void {
  if (!rivalry.isDerby || !hClub || !aClub) return;

  const matchRecord = {
    year: season,
    competition: extra?.competition || 'League',
    home: homeName,
    away: awayName,
    hg,
    ag,
    ...(winnerName ? { winner: winnerName } : {}),
    ...(extra?.pens ? { pens: extra.pens } : {}),
    ...(extra?.motm ? { motm: extra.motm } : {}),
  };

  const updateOne = (club: Club, oppName: string, isHomeWin: boolean, isDraw: boolean) => {
    club.rivalries = club.rivalries || [];
    let entry = club.rivalries.find((r) => r.opponent === oppName);
    if (!entry) {
      entry = {
        opponent: oppName,
        intensity: rivalry.intensity,
        label: rivalry.label || 'Fierce Rivalry',
        reason: 'Ignited by competitive meetings across competitions.',
        isHistoric: rivalry.isHistoric,
        matches: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        recent_matches: [],
      };
      club.rivalries.push(entry);
    }
    entry.matches = (entry.matches || 0) + 1;
    if (isDraw) entry.draws = (entry.draws || 0) + 1;
    else if (isHomeWin) entry.wins = (entry.wins || 0) + 1;
    else entry.losses = (entry.losses || 0) + 1;
    entry.lastMeetingYear = season;
    entry.recent_matches = entry.recent_matches || [];
    entry.recent_matches.unshift(matchRecord);
    if (entry.recent_matches.length > 40) {
      entry.recent_matches.length = 40;
    }
  };

  const isDraw = hg === ag && !winnerName;
  const homeWon = winnerName ? winnerName === homeName : hg > ag;
  const awayWon = winnerName ? winnerName === awayName : ag > hg;
  updateOne(hClub, awayName, homeWon, isDraw);
  updateOne(aClub, homeName, awayWon, isDraw);
}

/**
 * Forges and evolves dynamic club rivalries from tight title races, Champions Cup knockouts, and marquee poaching transfers.
 */
export function updateDynamicRivalries(
  db: Record<string, LeagueEntry>,
  standingsSummary: Record<string, { name: string; table: StandingRow[] }>,
  championsKnockoutPairs: Array<[string, string]>,
  secondChampKnockoutPairs: Array<[string, string]>,
  transfers: Array<{
    season?: number;
    player?: string;
    player_name?: string;
    fee_paid?: number;
    from?: string;
    to?: string;
  }>,
  season: number
): Array<{ clubA: string; clubB: string; label: string; intensity: number }> {
  const clubMap = new Map<string, Club>();
  for (const lgInfo of Object.values(db || {})) {
    for (const [cname, club] of Object.entries(lgInfo.clubs || {})) {
      clubMap.set(cname, club);
    }
  }

  const ignited: Array<{ clubA: string; clubB: string; label: string; intensity: number }> = [];

  const bumpRivalry = (aName: string, bName: string, boost: number, label: string, reason: string) => {
    if (!aName || !bName || aName === bName) return;
    const cA = clubMap.get(aName);
    const cB = clubMap.get(bName);
    if (!cA || !cB) return;

    const applyTo = (club: Club, opp: string) => {
      club.rivalries = club.rivalries || [];
      let existing = club.rivalries.find((r) => r.opponent === opp);
      if (existing) {
        existing.intensity = Math.min(99, Math.round(existing.intensity + boost));
        existing.lastMeetingYear = existing.lastMeetingYear ?? season;
      } else if (boost >= 16) {
        club.rivalries.push({
          opponent: opp,
          intensity: Math.min(92, Math.round(48 + boost)),
          label,
          reason,
          isHistoric: false,
          matches: 0,
          wins: 0,
          draws: 0,
          losses: 0,
          lastMeetingYear: season,
        });
      }
    };

    const hadAlready = cA.rivalries?.some((r) => r.opponent === bName);
    applyTo(cA, bName);
    applyTo(cB, aName);
    if (!hadAlready && boost >= 16) {
      const created = cA.rivalries?.find((r) => r.opponent === bName);
      if (created) ignited.push({ clubA: aName, clubB: bName, label: created.label, intensity: created.intensity });
    }
  };

  // 1. Tight Title Races (1st vs 2nd within <= 4 points)
  for (const [lgCode, st] of Object.entries(standingsSummary)) {
    const tbl = st.table || [];
    if (tbl.length >= 2) {
      const first = tbl[0];
      const second = tbl[1];
      const gap = first.Pts - second.Pts;
      if (gap <= 4) {
        bumpRivalry(
          first.club,
          second.club,
          gap <= 1 ? 22 : 17,
          `${lgCode} Title Race Rivalry`,
          `Separated by just ${gap} pt${gap === 1 ? '' : 's'} at the summit of ${st.name} (${season}).`
        );
      }
    }
  }

  // 2. Champions Cup & Second Champions Cup Semifinals/Finals
  for (const [a, b] of championsKnockoutPairs) {
    bumpRivalry(
      a,
      b,
      18,
      'Continental Knockout Feud',
      `High-stakes Champions Cup knockout collision in ${season}.`
    );
  }
  for (const [a, b] of secondChampKnockoutPairs) {
    bumpRivalry(
      a,
      b,
      16,
      '2nd ChCup Knockout Feud',
      `Elimination showdown in the ${season} Second Champions Cup.`
    );
  }

  // 3. Marquee Poaching Transfers (>=$65M)
  for (const tr of transfers || []) {
    if (tr.season === season && (tr.fee_paid ?? 0) >= 65 && tr.from && tr.to && tr.from !== tr.to) {
      const pName = tr.player || tr.player_name || 'a marquee star';
      bumpRivalry(
        tr.from,
        tr.to,
        16,
        'Marquee Transfer Grudge',
        `Sparked by ${pName}'s $${tr.fee_paid!.toFixed(1)}M move from ${tr.from} to ${tr.to} (${season}).`
      );
    }
  }

  // Gentle off-season decay on non-historic rivalries & cap at top 6 rivals per club
  for (const club of clubMap.values()) {
    if (!club.rivalries?.length) continue;
    club.rivalries = club.rivalries
      .map((r) => ({
        ...r,
        intensity: r.isHistoric ? r.intensity : Math.max(30, r.intensity - 2),
      }))
      .sort((a, b) => (b.isHistoric ? 1 : 0) - (a.isHistoric ? 1 : 0) || b.intensity - a.intensity)
      .slice(0, 6);
  }

  return ignited;
}

export function hydrateWorldLeadership(state: StateFile): void {
  if (!state?.players) return;
  ensureUniverseLeadership(state.players);
  seedClubHistoricRivalries(state.players);
}
