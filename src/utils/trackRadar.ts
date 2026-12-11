import { getLeagueTier } from '../engine/constants';
import { playerAvgRating } from '../engine/generator';
import type {
  InspectorTarget,
  MatchesDatabase,
  Player,
  StateFile,
  YearbookDigest,
} from '../types/gcff';

export type TrackRadarCategory =
  | 'ALL'
  | 'wonderkid'
  | 'loanee'
  | 'record_chase'
  | 'title_race'
  | 'relegation'
  | 'giant_killing'
  | 'contract'
  | 'manager';

export interface TrackRadarItem {
  id: string;
  category: Exclude<TrackRadarCategory, 'ALL'>;
  badge: string;
  accent: 'amber' | 'emerald' | 'sky' | 'rose' | 'violet';
  title: string;
  subtitle: string;
  metric: string;
  reason: string;
  inspectTarget: InspectorTarget;
  shortlistId?: string;
  bookmarkItem?: {
    type: 'club' | 'league' | 'nation' | 'player';
    id: string;
    label: string;
    sub?: string;
  };
  priority: number;
}

export function buildTrackRadar(
  state: StateFile,
  matchesDb: MatchesDatabase | null,
  digest: YearbookDigest | null
): TrackRadarItem[] {
  const items: TrackRadarItem[] = [];
  const curYear = state.meta?.year || 2026;
  const seenIds = new Set<string>();

  const pushUnique = (item: TrackRadarItem) => {
    if (seenIds.has(item.id)) return;
    seenIds.add(item.id);
    items.push(item);
  };

  // Flatten active players once
  const activePool: Array<{ player: Player; club: string; league: string; tier: 1 | 2 }> = [];
  for (const [lgCode, lgInfo] of Object.entries(state.players || {})) {
    const tier = getLeagueTier(lgCode, lgInfo);
    for (const [cname, club] of Object.entries(lgInfo.clubs || {})) {
      for (const p of club.players || []) {
        activePool.push({ player: p, club: cname, league: lgCode, tier });
      }
    }
  }

  // 1. Wonderkids & Breakout Youth
  const wonderkids = activePool
    .filter(
      ({ player }) =>
        player.age <= 21 &&
        (player.potential >= 86 ||
          player.overall - (player.previous_season_overall ?? player.overall) >= 3 ||
          (player.season_stats?.apps >= 6 && playerAvgRating(player) >= 7.15))
    )
    .map((entry) => {
      const { player } = entry;
      const ovrJump = player.overall - (player.previous_season_overall ?? player.overall);
      const avgR = playerAvgRating(player);
      const score =
        (player.potential - 80) * 3.2 +
        Math.max(0, ovrJump) * 6 +
        (avgR > 0 ? (avgR - 6.7) * 14 : 0) +
        (player.season_stats?.goals || 0) * 0.7 +
        (22 - player.age) * 1.8;
      return { ...entry, ovrJump, avgR, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);

  for (const wk of wonderkids) {
    const p = wk.player;
    const pid = p.id || p.name;
    const g = p.season_stats?.goals || 0;
    const a = p.season_stats?.assists || 0;
    const metric =
      wk.avgR > 0
        ? `${p.overall}/${p.potential} POT · ${wk.avgR.toFixed(2)}★`
        : `${p.overall}/${p.potential} POT · Age ${p.age}`;
    const reason =
      wk.ovrJump >= 3
        ? `Surged +${wk.ovrJump} OVR (${p.age}y ${p.position}) with ${g}G ${a}A in ${wk.league}.`
        : wk.avgR >= 7.15
        ? `Breakout ${wk.avgR.toFixed(2)} avg rating across ${p.season_stats?.apps || 0} apps (${g}G ${a}A).`
        : `High-ceiling ${p.position} prospect (${p.potential} POT) maturing at ${wk.club}.`;

    pushUnique({
      id: `wk-${pid}`,
      category: 'wonderkid',
      badge: 'Wonderkid',
      accent: 'amber',
      title: p.name,
      subtitle: `${p.position} · ${wk.club} (${wk.league})`,
      metric,
      reason,
      inspectTarget: { kind: 'player', name: p.name, club: wk.club, league: wk.league, id: p.id },
      shortlistId: pid,
      bookmarkItem: { type: 'player', id: pid, label: p.name, sub: wk.club },
      priority: 82 + Math.min(18, wk.score * 0.35),
    });
  }

  // 2. Loanees to Watch (active loanees excelling or recently recalled)
  const activeLoanees = activePool
    .filter(({ player }) => Boolean(player.loan_info?.active))
    .map((entry) => {
      const p = entry.player;
      const avgR = playerAvgRating(p);
      const apps = p.season_stats?.apps || 0;
      const ga = (p.season_stats?.goals || 0) + (p.season_stats?.assists || 0);
      const score = p.potential * 0.9 + avgR * 8 + apps * 0.45 + ga * 1.1;
      return { ...entry, avgR, apps, ga, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  for (const ln of activeLoanees) {
    const p = ln.player;
    const loan = p.loan_info!;
    const pid = p.id || p.name;
    const optionTag = loan.optionToBuyM ? ` · $${loan.optionToBuyM}M Buy Option` : '';
    pushUnique({
      id: `loan-${pid}`,
      category: 'loanee',
      badge: 'On Loan',
      accent: 'sky',
      title: p.name,
      subtitle: `${loan.parentClub} → ${ln.club} (${ln.league})`,
      metric:
        ln.apps > 0
          ? `${ln.apps} apps · ${p.season_stats?.goals || 0}G ${p.season_stats?.assists || 0}A`
          : `${p.overall} OVR / ${p.potential} POT`,
      reason: `Developing away from parent club ${loan.parentClub}${optionTag}.`,
      inspectTarget: { kind: 'player', name: p.name, club: ln.club, league: ln.league, id: p.id },
      shortlistId: pid,
      bookmarkItem: { type: 'player', id: pid, label: p.name, sub: `${ln.club} (Loan)` },
      priority: 79 + Math.min(15, ln.apps * 0.3 + ln.ga * 0.4),
    });
  }

  // Also highlight any standout recalled loanee in seasonLoans
  const recalledLoans = (digest?.thisSeasonLoans || state.live_season?.seasonLoans || []).filter(
    (l) => l.status === 'RECALLED'
  );
  for (const rec of recalledLoans.slice(0, 1)) {
    const found = activePool.find(
      ({ player }) => player.id === rec.playerId || player.name === rec.playerName
    );
    if (found) {
      const pid = found.player.id || found.player.name;
      pushUnique({
        id: `loan-rec-${pid}`,
        category: 'loanee',
        badge: 'Recalled',
        accent: 'rose',
        title: rec.playerName,
        subtitle: `Recalled by ${rec.from} from ${rec.to}`,
        metric: `${found.player.overall} OVR · ${found.player.position}`,
        reason: `${rec.from} triggered a Winter recall after ${rec.appsAtLoanClub ?? 0} apps at ${rec.to}.`,
        inspectTarget: {
          kind: 'player',
          name: found.player.name,
          club: found.club,
          league: found.league,
          id: found.player.id,
        },
        shortlistId: pid,
        priority: 81,
      });
    }
  }

  // 3. Tight League Title Races & Relegation Dogfights
  const standingsMap = digest?.standings || {};
  for (const [lgCode, sData] of Object.entries(standingsMap)) {
    const table = sData.table || [];
    if (table.length < 4) continue;
    const p1 = table[0];
    const p2 = table[1];
    const gamesPlayed = p1.P || 0;
    const tier = sData.tier ?? getLeagueTier(lgCode, state.players?.[lgCode]);
    if (gamesPlayed >= 8 && p1.Pts - p2.Pts <= 3) {
      const gap = p1.Pts - p2.Pts;
      pushUnique({
        id: `title-${lgCode}`,
        category: 'title_race',
        badge: tier === 2 ? `${lgCode} Promotion` : `${lgCode} Title Race`,
        accent: 'amber',
        title: `${p1.club} vs ${p2.club}`,
        subtitle: `${sData.name} · Matchweek ${gamesPlayed}`,
        metric: gap === 0 ? `Tied on ${p1.Pts} pts` : `${gap} pt gap (${p1.Pts}–${p2.Pts})`,
        reason: `${p1.club} (#1) and ${p2.club} (#2) are locked in a razor-thin race for the ${lgCode} crown.`,
        inspectTarget: { kind: 'league', code: lgCode },
        bookmarkItem: { type: 'league', id: lgCode, label: `${lgCode} (${sData.name})` },
        priority: 86 + (3 - gap) * 3 + Math.min(6, gamesPlayed * 0.15),
      });
    }

    const lgEntry = state.players?.[lgCode];
    const relSpots = lgEntry?.relegation_spots ?? (tier === 1 && lgEntry?.paired_league ? 3 : 0);
    if (tier === 1 && relSpots > 0 && table.length > relSpots + 2 && gamesPlayed >= 12) {
      const safeClub = table[table.length - relSpots - 1];
      const dropClub = table[table.length - relSpots];
      const gap = safeClub.Pts - dropClub.Pts;
      if (gap <= 3) {
        pushUnique({
          id: `rel-${lgCode}`,
          category: 'relegation',
          badge: `${lgCode} Drop Zone`,
          accent: 'rose',
          title: `${dropClub.club} chasing ${safeClub.club}`,
          subtitle: `${sData.name} Relegation Battle`,
          metric: gap === 0 ? `Level on ${dropClub.Pts} pts` : `${gap} pts from safety`,
          reason: `${dropClub.club} (#${dropClub.pos}) sits within one win of overtaking ${safeClub.club} (#${safeClub.pos}).`,
          inspectTarget: { kind: 'league', code: lgCode },
          bookmarkItem: { type: 'club', id: dropClub.club, label: dropClub.club, sub: lgCode },
          priority: 77 + (3 - gap) * 2,
        });
      }
    }
  }

  // 4. Domestic Cup Giant-Killings
  const dCups = matchesDb?.domestic_cups || {};
  for (const cup of Object.values(dCups)) {
    const gk = cup.giant_killings?.[cup.giant_killings.length - 1];
    if (gk) {
      pushUnique({
        id: `gk-${cup.id}-${gk.winner}-${gk.loser}`,
        category: 'giant_killing',
        badge: cup.shortName,
        accent: 'violet',
        title: `${gk.winner} stun ${gk.loser}`,
        subtitle: `${cup.name} · ${gk.round}`,
        metric: gk.pens ? `${gk.score} (${gk.pens} pens)` : gk.score,
        reason: `Tier ${gk.winnerTier} side ${gk.winner} knocked out Tier ${gk.loserTier} ${gk.loser} in ${cup.country}.`,
        inspectTarget: { kind: 'competition', compType: 'domestic_cup', id: cup.tier1Code },
        bookmarkItem: { type: 'club', id: gk.winner, label: gk.winner, sub: `${cup.shortName} Giant-Killer` },
        priority: 88,
      });
    }
  }

  // 5. Record Chasers & Ballon d'Or / Scoring Streaks
  const seasonGoalRec = state.records?.most_goals_season?.value ?? 40;
  const topScorers = activePool
    .filter(({ player }) => (player.season_stats?.goals || 0) >= 18)
    .sort((a, b) => (b.player.season_stats?.goals || 0) - (a.player.season_stats?.goals || 0))
    .slice(0, 2);

  for (const sc of topScorers) {
    const p = sc.player;
    const g = p.season_stats?.goals || 0;
    const pct = Math.round((g / Math.max(1, seasonGoalRec)) * 100);
    if (pct >= 55) {
      const pid = p.id || p.name;
      pushUnique({
        id: `rec-g-${pid}`,
        category: 'record_chase',
        badge: g >= seasonGoalRec ? 'New Record' : 'Record Chase',
        accent: 'amber',
        title: `${p.name} (${g} goals)`,
        subtitle: `${sc.club} · ${sc.league}`,
        metric: `${g} / ${seasonGoalRec} record`,
        reason:
          g >= seasonGoalRec
            ? `Shattered the all-time single-season scoring record (${seasonGoalRec}) in ${curYear}!`
            : `Only ${seasonGoalRec - g} goals shy of the all-time single-season record (${seasonGoalRec}).`,
        inspectTarget: { kind: 'player', name: p.name, club: sc.club, league: sc.league, id: p.id },
        shortlistId: pid,
        priority: g >= seasonGoalRec ? 95 : 83,
      });
    }
  }

  // Live Ballon d'Or leader race
  const bdorTop = digest?.ballonDor?.top_10 || state.live_season?.liveBallonDorRace || [];
  if (bdorTop.length >= 2) {
    const leader = bdorTop[0];
    const runner = bdorTop[1];
    const pMatch = activePool.find(({ player }) => player.name === leader.name);
    if (pMatch) {
      const pid = pMatch.player.id || pMatch.player.name;
      pushUnique({
        id: `bdor-race-${curYear}`,
        category: 'record_chase',
        badge: "Ballon d'Or Race",
        accent: 'amber',
        title: `${leader.name} leading podium`,
        subtitle: `${leader.club} · Ahead of ${runner.name}`,
        metric: `${leader.goals}G ${leader.assists}A · ${leader.avg_rating.toFixed(2)}★`,
        reason: `Front-runner for the ${curYear} Ballon d'Or ahead of ${runner.name} (${runner.club}).`,
        inspectTarget: { kind: 'player', name: leader.name, club: leader.club, league: leader.league, id: pMatch.player.id },
        shortlistId: pid,
        priority: 85,
      });
    }
  }

  // 6. Expiring High-Value Stars (Bosman Watch)
  const expiringStars = activePool
    .filter(
      ({ player }) =>
        player.contract_years_remaining <= 1 &&
        !player.loan_info?.active &&
        !player.retiring_at_contract_end &&
        player.overall >= 80 &&
        player.age <= 31
    )
    .sort((a, b) => b.player.overall - a.player.overall)
    .slice(0, 2);

  for (const ex of expiringStars) {
    const p = ex.player;
    const pid = p.id || p.name;
    pushUnique({
      id: `contract-${pid}`,
      category: 'contract',
      badge: 'Contract Watch',
      accent: 'emerald',
      title: p.name,
      subtitle: `${p.position} · ${ex.club} (${ex.league})`,
      metric: `${p.overall} OVR · ${p.contract_years_remaining}y left`,
      reason: `Star ${p.age}-year-old entering final year at ${ex.club} — prime free-agency or renewal drama.`,
      inspectTarget: { kind: 'player', name: p.name, club: ex.club, league: ex.league, id: p.id },
      shortlistId: pid,
      priority: 74 + Math.max(0, p.overall - 80),
    });
  }

  // 7. Overachieving / Under-Fire Managers & Clubs
  for (const [lgCode, sData] of Object.entries(standingsMap)) {
    const preds = digest?.preSeasonPredictions?.[lgCode] || state.live_season?.preSeasonPredictions?.[lgCode];
    if (!preds) continue;
    for (const row of sData.table || []) {
      if ((row.P || 0) < 10) continue;
      const expected = preds[row.club];
      if (!expected) continue;
      const delta = expected - row.pos;
      const clubObj = state.players?.[lgCode]?.clubs?.[row.club];
      if (!clubObj) continue;
      if (delta >= 5) {
        pushUnique({
          id: `surge-${lgCode}-${row.club}`,
          category: 'manager',
          badge: 'Dark Horse',
          accent: 'emerald',
          title: `${row.club} (${clubObj.manager?.name || 'Coach'})`,
          subtitle: `${lgCode} · Predicted #${expected}, Now #${row.pos}`,
          metric: `+${delta} places above forecast`,
          reason: `${clubObj.playing_style} setup has propelled ${row.club} to ${row.Pts} pts in ${row.P} matches.`,
          inspectTarget: { kind: 'club', name: row.club, league: lgCode },
          bookmarkItem: { type: 'club', id: row.club, label: row.club, sub: lgCode },
          priority: 80 + Math.min(10, delta),
        });
      } else if (delta <= -5 && (clubObj.reputation || 0) >= 3.5) {
        pushUnique({
          id: `crisis-${lgCode}-${row.club}`,
          category: 'manager',
          badge: 'Pressure On',
          accent: 'rose',
          title: `${row.club} slumping to #${row.pos}`,
          subtitle: `${lgCode} · Predicted #${expected}`,
          metric: `${delta} places vs forecast`,
          reason: `Heavyweights ${row.club} (${clubObj.manager?.name || 'Coach'}) face mounting pressure at ${clubObj.morale ?? 75} morale.`,
          inspectTarget: { kind: 'club', name: row.club, league: lgCode },
          bookmarkItem: { type: 'club', id: row.club, label: row.club, sub: lgCode },
          priority: 79 + Math.min(10, Math.abs(delta)),
        });
      }
    }
  }

  return items.sort((a, b) => b.priority - a.priority).slice(0, 20);
}
