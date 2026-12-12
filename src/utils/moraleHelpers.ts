import { playerAvgRating } from '../engine/generator';
import type {
  Club,
  ManagerPlayerPlan,
  Player,
  PlayerMoraleDriver,
} from '../types/gcff';

export interface PlayerMoraleProfile {
  value: number;
  statusLabel: string;
  badgeClass: string;
  textClass: string;
  barClass: string;
  netSentiment: number;
  summary: string;
  drivers: PlayerMoraleDriver[];
}

const ROLE_EXPECTED_APPS: Record<string, number> = {
  Generational: 24,
  Star: 22,
  Important: 18,
  Starting: 15,
  Squad: 8,
  Fringe: 3,
};

export function getMoraleTone(value: number): {
  statusLabel: string;
  badgeClass: string;
  textClass: string;
  barClass: string;
} {
  if (value >= 88) {
    return {
      statusLabel: 'Euphoric',
      badgeClass: 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300',
      textClass: 'text-emerald-400',
      barClass: 'bg-emerald-400',
    };
  }
  if (value >= 76) {
    return {
      statusLabel: 'High Spirits',
      badgeClass: 'border-sky-400/45 bg-sky-500/15 text-sky-300',
      textClass: 'text-sky-400',
      barClass: 'bg-sky-400',
    };
  }
  if (value >= 63) {
    return {
      statusLabel: 'Content',
      badgeClass: 'border-slate-400/35 bg-white/5 text-slate-300',
      textClass: 'text-slate-200',
      barClass: 'bg-slate-300',
    };
  }
  if (value >= 50) {
    return {
      statusLabel: 'Unsettled',
      badgeClass: 'border-amber-400/45 bg-amber-500/15 text-amber-300',
      textClass: 'text-amber-300',
      barClass: 'bg-amber-400',
    };
  }
  return {
    statusLabel: 'Unhappy / Low',
    badgeClass: 'border-rose-400/45 bg-rose-500/15 text-rose-300',
    textClass: 'text-rose-400',
    barClass: 'bg-rose-400',
  };
}

export function computePlayerMoraleProfile(
  player: Player,
  club?: Club | null,
  opts?: {
    standingPos?: number;
    totalClubs?: number;
    predictedPos?: number;
    managerPlan?: ManagerPlayerPlan | null;
  }
): PlayerMoraleProfile {
  const value = Math.max(0, Math.min(100, Math.round(player.attributes?.Moral ?? 75)));
  const tone = getMoraleTone(value);
  const drivers: PlayerMoraleDriver[] = [];

  // 1. Club Atmosphere & League Standing
  const clubMorale = club?.morale ?? 75;
  const standingPos = opts?.standingPos;
  const totalClubs = opts?.totalClubs ?? 16;
  const predictedPos = opts?.predictedPos;
  if (clubMorale >= 82 || (standingPos && standingPos <= 3)) {
    const delta = clubMorale >= 88 ? 6 : 4;
    drivers.push({
      id: 'club_atmosphere',
      label: 'Winning Dressing Room',
      delta,
      impact: 'positive',
      detail: `Club morale is ${clubMorale.toFixed(0)}/100${
        standingPos ? ` (${standingPos}${standingPos === 1 ? 'st' : standingPos === 2 ? 'nd' : standingPos === 3 ? 'rd' : 'th'} in league)` : ''
      }, lifting squad confidence.`,
    });
  } else if (clubMorale <= 62 || (standingPos && standingPos >= Math.max(12, totalClubs - 3))) {
    const delta = clubMorale <= 54 ? -6 : -4;
    drivers.push({
      id: 'club_atmosphere',
      label: 'Club Atmosphere Strain',
      delta,
      impact: 'negative',
      detail: `Club morale has dipped to ${clubMorale.toFixed(0)}/100${
        standingPos && predictedPos && standingPos > predictedPos + 2
          ? ` (sitting ${standingPos} vs ${predictedPos} pre-season projection)`
          : ''
      }.`,
    });
  } else {
    drivers.push({
      id: 'club_atmosphere',
      label: 'Steady Club Environment',
      delta: clubMorale >= 75 ? 1 : 0,
      impact: clubMorale >= 75 ? 'positive' : 'neutral',
      detail: `Club morale sits at a stable ${clubMorale.toFixed(0)}/100.`,
    });
  }

  // 2. Playing Time vs Squad Role (scaled proportionally to matches played so early weeks aren't penalized)
  const stats = player.season_stats;
  const apps = stats?.apps ?? 0;
  const starts = stats?.starts ?? 0;
  const subApps = stats?.sub_apps ?? 0;
  const role = String(player.squad_role || 'Squad');
  const expectedApps = ROLE_EXPECTED_APPS[role] ?? 10;
  const clubGamesPlayed = Math.max(
    apps,
    ...(club?.players || []).map((p) => p.season_stats?.apps || 0)
  );
  const hasPlayedSeasonData = clubGamesPlayed > 0;

  if (!hasPlayedSeasonData) {
    const storedPlay = player.morale_drivers?.find((d) => d.id === 'playing_time');
    if (storedPlay) {
      drivers.push(storedPlay);
    } else {
      drivers.push({
        id: 'playing_time',
        label: 'Pre-Season Role Expectation',
        delta: 0,
        impact: 'neutral',
        detail: `Designated ${role} entering the campaign (target ~${expectedApps}+ full-season appearances).`,
      });
    }
  } else if (clubGamesPlayed < 5) {
    drivers.push({
      id: 'playing_time',
      label: apps > 0 ? 'Early Season Action' : 'Early Season Rotation',
      delta: apps >= Math.max(2, clubGamesPlayed - 1) ? 1 : 0,
      impact: apps >= Math.max(2, clubGamesPlayed - 1) ? 'positive' : 'neutral',
      detail: `Logged ${apps} of ${clubGamesPlayed} opening club matches (${role} role — full workload evaluated after 5+ fixtures).`,
    });
  } else {
    const seasonProgress = Math.min(1, clubGamesPlayed / 34);
    const expectedSoFar = Math.max(2, Math.round(expectedApps * seasonProgress));
    const starvedCutoff = Math.max(1, Math.floor(expectedSoFar * 0.42));

    if (apps >= expectedSoFar) {
      const heavyStarter = starts >= Math.max(12, Math.round(expectedSoFar * 0.85));
      drivers.push({
        id: 'playing_time',
        label: heavyStarter ? 'Key Regular Minutes' : 'Satisfied With Playing Time',
        delta: heavyStarter ? 5 : 3,
        impact: 'positive',
        detail: `Logged ${apps} apps (${starts} starts, ${subApps} sub) across ${clubGamesPlayed} club matches — pacing well for ${role} expectations (~${expectedSoFar} expected so far).`,
      });
    } else if (apps <= starvedCutoff && (stats?.injured_weeks ?? 0) < Math.max(3, Math.floor(clubGamesPlayed * 0.4))) {
      const isImportant = ['Generational', 'Star', 'Important', 'Starting'].includes(role);
      const delta = isImportant ? -7 : -3;
      drivers.push({
        id: 'playing_time',
        label: isImportant ? 'Starved of Expected Starts' : 'Limited Match Minutes',
        delta,
        impact: 'negative',
        detail: `Only ${apps} apps (${starts} starts) across ${clubGamesPlayed} club matches despite ${role} status (~${expectedSoFar} expected by this stage).`,
      });
    } else {
      drivers.push({
        id: 'playing_time',
        label: 'Rotational Usage',
        delta: 0,
        impact: 'neutral',
        detail: `${apps} apps (${starts} starts) across ${clubGamesPlayed} club matches (${role} role).`,
      });
    }
  }

  // 3. Recent Form & Match Ratings
  const recent = (player.recent_ratings || []).slice(-10);
  const seasonAvg = stats && stats.rating_count > 0 ? playerAvgRating(player) : 0;
  const formAvg =
    recent.length >= 3
      ? recent.reduce((s, r) => s + r, 0) / recent.length
      : seasonAvg;

  if (formAvg >= 7.2) {
    const delta = formAvg >= 7.55 ? 5 : 3;
    drivers.push({
      id: 'match_form',
      label: 'Strong Match Form',
      delta,
      impact: 'positive',
      detail: `Averaging ${formAvg.toFixed(2)} rating${recent.length >= 3 ? ` over last ${recent.length} games` : ''} — flourishing on the pitch.`,
    });
  } else if (formAvg > 0 && formAvg <= 6.25 && (apps >= 5 || recent.length >= 3)) {
    drivers.push({
      id: 'match_form',
      label: 'Dip in Match Form',
      delta: -4,
      impact: 'negative',
      detail: `Recent ${formAvg.toFixed(2)} rating is weighing on personal confidence.`,
    });
  } else {
    const storedForm = player.morale_drivers?.find((d) => d.id === 'match_form');
    if (storedForm) drivers.push(storedForm);
  }

  // 4. Physical Health & Injury Toll
  const injuries = stats?.injuries ?? 0;
  const injuredWeeks = stats?.injured_weeks ?? 0;
  const cond = player.condition ?? 100;
  if (player.career_ending_injury) {
    drivers.push({
      id: 'injury_toll',
      label: 'Career-Ending Injury Blow',
      delta: -10,
      impact: 'negative',
      detail: `${player.career_ending_injury.diagnosis} has sidelined player for the rest of their career.`,
    });
  } else if (injuries >= 2 || injuredWeeks >= 5) {
    drivers.push({
      id: 'injury_toll',
      label: 'Frustrating Injury Layoffs',
      delta: injuries >= 3 || injuredWeeks >= 10 ? -5 : -3,
      impact: 'negative',
      detail: `Suffered ${injuries} ${injuries === 1 ? 'injury' : 'injuries'} (${injuredWeeks} wks impacted) this campaign.`,
    });
  } else if (cond < 55) {
    drivers.push({
      id: 'injury_toll',
      label: 'Heavy Match Fatigue',
      delta: -2,
      impact: 'negative',
      detail: `Physical condition dropped to ${Math.round(cond)}% from fixture congestion.`,
    });
  }

  // 5. Contract & Manager Strategic Plan
  const yrsLeft = player.contract_years_remaining ?? 2;
  const plan =
    opts?.managerPlan ??
    club?.manager?.season_plan?.playerPlans?.find(
      (pp) => pp.playerId === player.id || pp.playerName === player.name
    );

  if (yrsLeft === 0) {
    drivers.push({
      id: 'contract_plan',
      label: 'Expired Contract Uncertainty',
      delta: -4,
      impact: 'negative',
      detail: 'Contract has reached 0 years remaining; uncertain future heading into free agency.',
    });
  } else if (yrsLeft === 1 && clubMorale < 72) {
    drivers.push({
      id: 'contract_plan',
      label: 'Unresolved Final-Year Deal',
      delta: -2,
      impact: 'negative',
      detail: 'Entering final contract year with talks unresolved amid mixed club form.',
    });
  } else if (yrsLeft >= 4) {
    drivers.push({
      id: 'contract_plan',
      label: 'Long-Term Contract Security',
      delta: 2,
      impact: 'positive',
      detail: `${yrsLeft} years locked on current deal, giving stability at the club.`,
    });
  }

  if (plan) {
    if (plan.action === 'CORNERSTONE' || plan.action === 'WONDERKID_FAST_TRACK') {
      drivers.push({
        id: 'manager_backing',
        label:
          plan.action === 'CORNERSTONE'
            ? 'Manager Cornerstone Backing'
            : 'Fast-Tracked Development Plan',
        delta: 3,
        impact: 'positive',
        detail: `Manager designated ${player.name} as ${
          plan.action === 'CORNERSTONE' ? 'a franchise cornerstone' : 'a fast-tracked youth priority'
        } (${plan.targetMinutesPct}% target mins).`,
      });
    } else if (plan.action === 'SURPLUS_OFFLOAD' || plan.action === 'EXPIRING_CASHOUT') {
      drivers.push({
        id: 'manager_backing',
        label: 'Transfer-Listed in Manager Plan',
        delta: -4,
        impact: 'negative',
        detail: `Manager blueprint marks player for ${
          plan.action === 'SURPLUS_OFFLOAD' ? 'surplus offload' : 'cash-in before contract expiry'
        }.`,
      });
    }
  }

  // 6. Club Captaincy & U21 Mentorship Role Drivers
  if (player.is_captain) {
    drivers.push({
      id: 'captaincy_role',
      label: 'Club Captaincy Responsibility',
      delta: 3,
      impact: 'positive',
      detail: `Wearing the armband lifts stature, dressing-room voice, and big-match poise.`,
    });
  } else if (player.is_vice_captain) {
    drivers.push({
      id: 'captaincy_role',
      label: 'Vice-Captain Leadership',
      delta: 2,
      impact: 'positive',
      detail: `Trusted senior deputy helping steady squad discipline and standards.`,
    });
  } else if (player.mentored_by?.mentorName) {
    drivers.push({
      id: 'mentorship_pair',
      label: `Mentored by ${player.mentored_by.mentorName}`,
      delta: 2,
      impact: 'positive',
      detail: `Guided in training and match preparation by senior club leader ${player.mentored_by.mentorName}.`,
    });
  }

  // 7. Stored event adjustments (e.g., Intensive Drill, Fresh Transfer, Recent Renewal)
  for (const d of player.morale_drivers || []) {
    if (
      d.id === 'intensive_drill' ||
      d.id === 'fresh_transfer' ||
      d.id === 'contract_renewal' ||
      d.id === 'board_summit'
    ) {
      if (!drivers.some((x) => x.id === d.id)) {
        drivers.push(d);
      }
    }
  }

  // 7. Reconcile baseline variance if player morale diverges meaningfully from calculated drivers
  const netSentiment = drivers.reduce((sum, d) => sum + d.delta, 0);
  const impliedLevel = 75 + netSentiment;
  const residual = Math.round(value - impliedLevel);
  if (Math.abs(residual) >= 8) {
    drivers.push({
      id: 'personal_temperament',
      label: residual > 0 ? 'Resilient Mentality' : 'Lingering Morale Hangover',
      delta: Math.max(-8, Math.min(8, Math.round(residual * 0.5))),
      impact: residual > 0 ? 'positive' : 'negative',
      detail:
        residual > 0
          ? 'Maintaining upbeat mentality and strong training-ground professionalism.'
          : 'Still recovering momentum from earlier setbacks or role adjustments.',
    });
  }

  const topPos = drivers
    .filter((d) => d.impact === 'positive')
    .sort((a, b) => b.delta - a.delta)[0];
  const topNeg = drivers
    .filter((d) => d.impact === 'negative')
    .sort((a, b) => a.delta - b.delta)[0];

  let summary = `${player.name}'s morale is ${tone.statusLabel.toLowerCase()} (${value}/100).`;
  if (value >= 78 && topPos) {
    summary = `Boosted primarily by ${topPos.label.toLowerCase()}${
      topNeg ? `, slightly offset by ${topNeg.label.toLowerCase()}` : ''
    }.`;
  } else if (value < 63 && topNeg) {
    summary = `Dragged down primarily by ${topNeg.label.toLowerCase()}${
      topPos ? `, partly cushioned by ${topPos.label.toLowerCase()}` : ''
    }.`;
  } else if (topPos && topNeg) {
    summary = `Balanced between ${topPos.label.toLowerCase()} and ${topNeg.label.toLowerCase()}.`;
  }

  return {
    value,
    ...tone,
    netSentiment: drivers.reduce((s, d) => s + d.delta, 0),
    summary,
    drivers: drivers.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)),
  };
}
