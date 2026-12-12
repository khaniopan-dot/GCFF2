import {
  DEFAULT_TECH_BASE_YEAR,
  getEffectiveFacilityLevel,
} from './facilities';
import {
  BACKUP_POSITION_MAP,
  GK_TRAITS,
  OUTFIELD_TRAITS,
  TRAIT_ATTRIBUTE_RULES,
} from './constants';
import type { RNG } from './rng';
import type {
  Club,
  ClubOngoingTask,
  LiveSeasonSchedule,
  Player,
  StateFile,
  WeeklyNewsEvent,
} from '../types/gcff';

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function isPlayerRedundantPosition(p: Player, targetPos: string): boolean {
  if (!targetPos) return true;
  if (p.position === targetPos || p.backup_position === targetPos) return true;
  const wingPairs: Record<string, string> = {
    LW: 'LM',
    LM: 'LW',
    RW: 'RM',
    RM: 'RW',
  };
  if (wingPairs[p.position] === targetPos || wingPairs[p.backup_position || ''] === targetPos) {
    return true;
  }
  return false;
}

export function isTraitCompatibleWithPlayer(
  trait: string,
  player: Player,
  opts?: { relaxedForTraining?: boolean }
): { ok: boolean; reason?: string } {
  const rule = TRAIT_ATTRIBUTE_RULES[trait];
  if (!rule) return { ok: true };

  const isGk = player.position === 'GK';
  if (rule.isGk && !isGk) {
    return { ok: false, reason: `${trait} is exclusively for goalkeepers.` };
  }
  if (!rule.isGk && isGk && trait !== 'Big-Game Clutch') {
    return { ok: false, reason: `${trait} is an outfield trait.` };
  }
  if (rule.allowedPositions && !rule.allowedPositions.includes(player.position)) {
    const canViaBackup =
      (player.backup_position && rule.allowedPositions.includes(player.backup_position)) ||
      (player.club_trained_position && rule.allowedPositions.includes(player.club_trained_position));
    if (!canViaBackup) {
      return { ok: false, reason: `${trait} suits ${rule.allowedPositions.join('/')} profiles.` };
    }
  }
  if (rule.excludedPositions && rule.excludedPositions.includes(player.position)) {
    return { ok: false, reason: `${player.position} players cannot adopt ${trait}.` };
  }
  const h = player.height_cm ?? 180;
  if (rule.minHeightCm && h < rule.minHeightCm) {
    return { ok: false, reason: `Requires physical frame ≥ ${rule.minHeightCm}cm (currently ${h}cm).` };
  }
  if (rule.maxHeightCm && h > rule.maxHeightCm) {
    return { ok: false, reason: `Height ${h}cm exceeds agile cap (${rule.maxHeightCm}cm).` };
  }

  const slack = opts?.relaxedForTraining ? 8 : 0;
  for (const [attr, minVal] of Object.entries(rule.minAttrs || {})) {
    const actual = player.attributes?.[attr] ?? 50;
    if (actual < minVal - slack) {
      return {
        ok: false,
        reason: `${attr.replace(/_/g, ' ')} (${actual}) below required ${minVal - slack}.`,
      };
    }
  }
  return { ok: true };
}

/**
 * Generates or reconciles initial player traits strictly synced with attributes, height, and position.
 */
export function syncTraitsForGeneratedPlayer(
  player: Player,
  rng: RNG,
  opts?: { maxTraits?: number; preserveCompatible?: boolean }
): string[] {
  const isGk = player.position === 'GK';
  const pool = isGk ? GK_TRAITS : OUTFIELD_TRAITS;
  const maxTraits = opts?.maxTraits ?? (player.overall >= 88 ? 3 : player.overall >= 79 ? 2 : 1);

  const scored: Array<{ trait: string; score: number }> = [];
  for (const trait of pool) {
    if (trait === 'Injury Prone') {
      const stam = player.attributes?.Stamina ?? 75;
      if (stam < 72 && rng.random() < 0.08) {
        scored.push({ trait, score: 10 });
      }
      continue;
    }
    const compat = isTraitCompatibleWithPlayer(trait, player);
    if (!compat.ok) continue;

    const rule = TRAIT_ATTRIBUTE_RULES[trait];
    let margin = 0;
    const keys = Object.keys(rule?.minAttrs || {});
    for (const k of keys) {
      margin += (player.attributes?.[k] ?? 70) - (rule?.minAttrs?.[k] ?? 70);
    }
    if (trait === 'Aerial Titan' && (player.height_cm ?? 180) >= 190) margin += 6;
    if (trait === 'Speed Merchant' && (player.attributes?.Pace ?? 70) >= 88) margin += 6;
    scored.push({ trait, score: margin + rng.uniform(0, 6) });
  }

  scored.sort((a, b) => b.score - a.score);

  const result: string[] = [];
  if (opts?.preserveCompatible && Array.isArray(player.traits)) {
    for (const t of player.traits) {
      if (t === 'Injury Prone' || isTraitCompatibleWithPlayer(t, player).ok) {
        if (!result.includes(t)) result.push(t);
      }
    }
  }

  for (const item of scored) {
    if (result.length >= maxTraits) break;
    if (result.includes(item.trait)) continue;
    // Slight probability gate so lower-OVR squad players don't all hit cap
    if (result.length > 0 && player.overall < 76 && rng.random() > 0.45) continue;
    result.push(item.trait);
  }

  player.traits = result;
  return result;
}

/**
 * Evaluates existing traits against current attributes/age decline; removes faded traits.
 */
export function evaluateAndPruneLostTraits(
  player: Player
): Array<{ trait: string; reason: string }> {
  if (!Array.isArray(player.traits) || player.traits.length === 0) return [];
  const lost: Array<{ trait: string; reason: string }> = [];
  const kept: string[] = [];

  for (const trait of player.traits) {
    if (trait === 'Injury Prone') {
      kept.push(trait);
      continue;
    }
    const rule = TRAIT_ATTRIBUTE_RULES[trait];
    if (!rule) {
      kept.push(trait);
      continue;
    }
    const h = player.height_cm ?? 180;
    if (rule.minHeightCm && h < rule.minHeightCm) {
      lost.push({ trait, reason: `height ${h}cm below ${rule.minHeightCm}cm` });
      continue;
    }
    if (rule.excludedPositions && rule.excludedPositions.includes(player.position)) {
      lost.push({ trait, reason: `incompatible with ${player.position}` });
      continue;
    }

    let fadedReason: string | null = null;
    for (const [attr, floor] of Object.entries(rule.loseIfBelow || {})) {
      const cur = player.attributes?.[attr] ?? 75;
      if (cur < (floor as number)) {
        fadedReason = `${attr.replace(/_/g, ' ')} fell to ${cur} (<${floor})`;
        break;
      }
    }
    if (fadedReason) {
      lost.push({ trait, reason: fadedReason });
    } else {
      kept.push(trait);
    }
  }

  if (lost.length > 0) {
    player.traits = kept;
  }
  return lost;
}

export function computeTrainingSpeedAndQuality(
  club: Club | null | undefined,
  kind: 'POSITION_TRAINING' | 'TRAIT_TRAINING',
  season: number,
  techBaseYear = DEFAULT_TECH_BASE_YEAR
): {
  totalWeeks: number;
  qualityScore: number;
  facilitySpeedMult: number;
  effectiveTrainingLevel: number;
  coachRating: number;
  maxConcurrentTasks: number;
} {
  const effectiveTraining = club
    ? getEffectiveFacilityLevel(club, 'training_complex', season, techBaseYear)
    : 55;
  const effectiveAcademy = club
    ? getEffectiveFacilityLevel(club, 'academy', season, techBaseYear)
    : 55;
  const coaches = club?.coaches || [];
  const coachRating = coaches.length
    ? coaches.reduce((s, c) => s + (c.rating || 65), 0) / coaches.length
    : 65;

  const combined = effectiveTraining * 0.55 + effectiveAcademy * 0.2 + coachRating * 0.25;
  // Scale speed multiplier: 0.75 (poor facilities ~35) to 1.48 (world-class facilities ~95+)
  const facilitySpeedMult = Number(clamp(0.65 + combined / 120, 0.72, 1.55).toFixed(2));
  const baseWeeks = kind === 'POSITION_TRAINING' ? 11 : 9;
  const totalWeeks = Math.max(4, Math.min(16, Math.round(baseWeeks / facilitySpeedMult)));

  // Better facilities yield noticeably stronger tactical mastery & attribute gains
  const qualityScore = Math.round(clamp(44 + combined * 0.44, 46, 90));
  const maxConcurrentTasks = combined >= 82 ? 4 : combined >= 66 ? 3 : 2;

  return {
    totalWeeks,
    qualityScore,
    facilitySpeedMult,
    effectiveTrainingLevel: Math.round(effectiveTraining),
    coachRating: Math.round(coachRating),
    maxConcurrentTasks,
  };
}

export function getEligiblePositionTargets(player: Player): string[] {
  if (player.position === 'GK') return [];
  const preferred = BACKUP_POSITION_MAP[player.position] || ['CM', 'CDM', 'CAM', 'LW', 'RW', 'ST', 'CB', 'LB', 'RB'];
  const all = ['CB', 'LB', 'RB', 'CDM', 'CM', 'CAM', 'LM', 'RM', 'LW', 'RW', 'ST'];
  const ordered = Array.from(new Set([...preferred, ...all]));
  return ordered.filter((pos) => !isPlayerRedundantPosition(player, pos));
}

export function getEligibleTraitTargets(
  player: Player
): Array<{ trait: string; summary: string; compatible: boolean; reason?: string }> {
  const pool = player.position === 'GK' ? GK_TRAITS : OUTFIELD_TRAITS;
  const existing = new Set(player.traits || []);
  return pool
    .filter((t) => !existing.has(t) && TRAIT_ATTRIBUTE_RULES[t]?.trainable !== false)
    .map((trait) => {
      const check = isTraitCompatibleWithPlayer(trait, player, { relaxedForTraining: true });
      return {
        trait,
        summary: TRAIT_ATTRIBUTE_RULES[trait]?.summary || '',
        compatible: check.ok,
        reason: check.reason,
      };
    });
}

export function startClubTrainingTask(opts: {
  club: Club;
  kind: 'POSITION_TRAINING' | 'TRAIT_TRAINING';
  player: Player;
  target: string;
  season: number;
  currentWeek: number;
  techBaseYear?: number;
}): { ok: boolean; error?: string; task?: ClubOngoingTask } {
  const { club, kind, player, target, season, currentWeek, techBaseYear } = opts;
  club.ongoing_tasks = club.ongoing_tasks || [];
  const activeTasks = club.ongoing_tasks.filter((t) => t.status === 'ACTIVE');

  const metrics = computeTrainingSpeedAndQuality(
    club,
    kind,
    season,
    techBaseYear ?? DEFAULT_TECH_BASE_YEAR
  );

  if (activeTasks.some((t) => t.playerId === player.id)) {
    return { ok: false, error: `${player.name} already has an active training assignment.` };
  }
  if (activeTasks.length >= metrics.maxConcurrentTasks) {
    return {
      ok: false,
      error: `Training complex capacity reached (${metrics.maxConcurrentTasks} concurrent tasks). Upgrade Training Complex to unlock more slots.`,
    };
  }

  if (kind === 'POSITION_TRAINING') {
    if (player.position === 'GK') {
      return { ok: false, error: 'Goalkeepers cannot train outfield positions.' };
    }
    if (isPlayerRedundantPosition(player, target)) {
      return { ok: false, error: `${player.name} already covers ${target}.` };
    }
  } else {
    if ((player.traits || []).includes(target)) {
      return { ok: false, error: `${player.name} already holds ${target}.` };
    }
    const compat = isTraitCompatibleWithPlayer(target, player, { relaxedForTraining: true });
    if (!compat.ok) {
      return { ok: false, error: compat.reason || `${player.name} does not fit ${target}.` };
    }
  }

  const startWk = Math.max(1, currentWeek || 1);
  const completionWeek = Math.min(51, startWk + metrics.totalWeeks);
  const actualDuration = Math.max(2, completionWeek - startWk);

  const task: ClubOngoingTask = {
    id: `task_${season}_${startWk}_${player.id}_${Math.random().toString(36).slice(2, 6)}`,
    kind,
    playerId: player.id,
    playerName: player.name,
    playerPos: player.position,
    ...(kind === 'POSITION_TRAINING' ? { targetPosition: target } : { targetTrait: target }),
    startedSeason: season,
    startedWeek: startWk,
    completionWeek,
    totalWeeks: actualDuration,
    weeksRemaining: actualDuration,
    facilitySpeedMult: metrics.facilitySpeedMult,
    qualityScore: metrics.qualityScore,
    notes:
      kind === 'POSITION_TRAINING'
        ? `Conversion drill to ${target} (${metrics.facilitySpeedMult}x facility speed, ${metrics.qualityScore} target mastery)`
        : `Specialist coaching for ${target} trait (${metrics.facilitySpeedMult}x facility speed, +attribute boost)`,
    status: 'ACTIVE',
  };

  club.ongoing_tasks.unshift(task);
  return { ok: true, task };
}

export function applyCompletedTrainingTask(
  club: Club,
  task: ClubOngoingTask,
  season: number,
  week: number
): boolean {
  const player = (club.players || []).find(
    (p) => p.id === task.playerId || p.name === task.playerName
  );
  if (!player) {
    task.status = 'COMPLETED';
    task.weeksRemaining = 0;
    return false;
  }

  if (task.kind === 'POSITION_TRAINING' && task.targetPosition) {
    if (!isPlayerRedundantPosition(player, task.targetPosition)) {
      player.club_trained_position = task.targetPosition;
      player.club_trained_skill = clamp(task.qualityScore, 48, 86);
      player.club_trained_by = club.id;
      player.club_trained_season = season;
    }
  } else if (task.kind === 'TRAIT_TRAINING' && task.targetTrait) {
    const trait = task.targetTrait;
    player.traits = player.traits || [];
    if (!player.traits.includes(trait)) {
      player.traits.push(trait);
    }
    const rule = TRAIT_ATTRIBUTE_RULES[trait];
    const qualityFactor = clamp((task.qualityScore - 45) / 40, 0.5, 1.35);
    if (rule?.trainingBoosts) {
      for (const [attr, gain] of Object.entries(rule.trainingBoosts)) {
        const cur = player.attributes?.[attr] ?? 70;
        const scaledGain = Math.max(1, Math.round((gain as number) * qualityFactor));
        player.attributes[attr] = clamp(cur + scaledGain, 20, 99);
      }
    }
    player.trait_trained_by = player.trait_trained_by || {};
    player.trait_trained_by[trait] = {
      club: club.id,
      season,
      week,
      quality: task.qualityScore,
    };
  }

  task.status = 'COMPLETED';
  task.weeksRemaining = 0;
  return true;
}

export function advanceClubOngoingTasksWeek(
  state: StateFile,
  live: LiveSeasonSchedule | null | undefined,
  season: number,
  week: number,
  newsQueue: WeeklyNewsEvent[],
  _rng: RNG
): void {
  const db = state.players || {};
  for (const lg of Object.values(db)) {
    for (const [clubName, club] of Object.entries(lg.clubs || {})) {
      if (!club.ongoing_tasks?.length) continue;
      for (const task of club.ongoing_tasks) {
        if (task.status !== 'ACTIVE') continue;
        task.weeksRemaining = Math.max(0, task.completionWeek - week);
        if (week >= task.completionWeek || task.weeksRemaining <= 0) {
          const applied = applyCompletedTrainingTask(club, task, season, week);
          if (applied && live) {
            const what =
              task.kind === 'POSITION_TRAINING'
                ? `${task.playerName} completed ${task.targetPosition} tactical conversion (${task.qualityScore} instinct)`
                : `${task.playerName} mastered the ${task.targetTrait} trait`;
            newsQueue.push({
              id: `news_task_${season}_${week}_${task.id}`,
              week,
              season,
              category: 'manager',
              importance: 'standard',
              title: `${clubName}: Training Milestone Completed`,
              detail: `${what} at ${clubName}'s training complex.`,
              entityType: 'club',
              entityName: clubName,
            });
          }
        }
      }
      // Keep recent completed tasks (up to 12) + all active tasks
      const active = club.ongoing_tasks.filter((t) => t.status === 'ACTIVE');
      const done = club.ongoing_tasks.filter((t) => t.status === 'COMPLETED').slice(0, 10);
      club.ongoing_tasks = [...active, ...done];
    }
  }
}

export function autoScheduleClubTrainingTasks(
  state: StateFile,
  season: number,
  currentWeek: number,
  rng: RNG
): number {
  const techBaseYear = state.meta?.tech_base_year ?? DEFAULT_TECH_BASE_YEAR;
  const db = state.players || {};
  let scheduled = 0;

  for (const lg of Object.values(db)) {
    for (const club of Object.values(lg.clubs || {})) {
      club.ongoing_tasks = club.ongoing_tasks || [];
      const active = club.ongoing_tasks.filter((t) => t.status === 'ACTIVE');
      const metrics = computeTrainingSpeedAndQuality(club, 'TRAIT_TRAINING', season, techBaseYear);
      if (active.length >= Math.min(2, metrics.maxConcurrentTasks)) continue;

      const squad = (club.players || []).filter(
        (p) => !p.career_ending_injury && (p.age ?? 25) <= 28 && !active.some((t) => t.playerId === p.id)
      );
      if (!squad.length) continue;

      // 1. Prioritize Manager Blueprint POSITION_CONVERSION if not yet drilled
      let started = false;
      for (const pp of club.manager?.season_plan?.playerPlans || []) {
        if (pp.action === 'POSITION_CONVERSION' && pp.conversionTarget) {
          const pl = squad.find((x) => x.id === pp.playerId || x.name === pp.playerName);
          if (pl && !pl.club_trained_position && !isPlayerRedundantPosition(pl, pp.conversionTarget)) {
            const res = startClubTrainingTask({
              club,
              kind: 'POSITION_TRAINING',
              player: pl,
              target: pp.conversionTarget,
              season,
              currentWeek,
              techBaseYear,
            });
            if (res.ok) {
              scheduled++;
              started = true;
              break;
            }
          }
        }
      }

      // 2. Otherwise pick a high-upside youth or starter for Trait or Position training
      if (!started && rng.random() < 0.65) {
        const sorted = [...squad].sort((a, b) => (b.potential - b.overall + b.overall * 0.25) - (a.potential - a.overall + a.overall * 0.25));
        const candidate = sorted[0];
        if (candidate) {
          const traitTargets = getEligibleTraitTargets(candidate).filter((t) => t.compatible);
          const posTargets = getEligiblePositionTargets(candidate);
          if (traitTargets.length > 0 && (candidate.traits?.length || 0) < 3 && rng.random() < 0.65) {
            const chosenTrait = rng.choice(traitTargets.slice(0, 4)).trait;
            const res = startClubTrainingTask({
              club,
              kind: 'TRAIT_TRAINING',
              player: candidate,
              target: chosenTrait,
              season,
              currentWeek,
              techBaseYear,
            });
            if (res.ok) scheduled++;
          } else if (posTargets.length > 0 && !candidate.club_trained_position) {
            const res = startClubTrainingTask({
              club,
              kind: 'POSITION_TRAINING',
              player: candidate,
              target: posTargets[0],
              season,
              currentWeek,
              techBaseYear,
            });
            if (res.ok) scheduled++;
          }
        }
      }
    }
  }
  return scheduled;
}
