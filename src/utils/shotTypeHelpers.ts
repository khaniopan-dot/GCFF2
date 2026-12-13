import type { GoalType, ShotTypeEntry } from '../types/gcff';

export function unpackShotTypeEntry(entry: ShotTypeEntry | undefined): {
  shots: number;
  onTarget: number;
  hasOnTargetBreakdown: boolean;
} {
  if (entry === undefined || entry === null) {
    return { shots: 0, onTarget: 0, hasOnTargetBreakdown: false };
  }
  if (Array.isArray(entry)) {
    const shots = Math.max(0, entry[0] || 0);
    const onTarget = Math.min(shots, Math.max(0, entry[1] || 0));
    return { shots, onTarget, hasOnTargetBreakdown: true };
  }
  return {
    shots: Math.max(0, Number(entry) || 0),
    onTarget: 0,
    hasOnTargetBreakdown: false,
  };
}

export function addShotTypeCount(
  target: Partial<Record<GoalType, ShotTypeEntry>>,
  shotType: GoalType,
  shotsDelta = 1,
  onTargetDelta = 0
): void {
  const prev = unpackShotTypeEntry(target[shotType]);
  const nextShots = prev.shots + shotsDelta;
  const nextOnTarget = Math.min(nextShots, prev.onTarget + onTargetDelta);
  target[shotType] = [nextShots, nextOnTarget];
}

export function mergeShotTypeMaps(
  dest: Partial<Record<GoalType, ShotTypeEntry>>,
  src: Partial<Record<GoalType, ShotTypeEntry>> | undefined
): void {
  if (!src) return;
  for (const [gt, raw] of Object.entries(src) as Array<[GoalType, ShotTypeEntry | undefined]>) {
    const { shots, onTarget } = unpackShotTypeEntry(raw);
    if (shots <= 0) continue;
    const prev = unpackShotTypeEntry(dest[gt]);
    dest[gt] = [prev.shots + shots, Math.min(prev.shots + shots, prev.onTarget + onTarget)];
  }
}
