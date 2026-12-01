import type { Player } from '../types/gcff';

export type ConditionTier = 'peak' | 'fit' | 'tired' | 'fatigued' | 'exhausted';
export type SharpnessTier = 'razor' | 'match_fit' | 'rusty';
export type InjuryRiskLevel = 'normal' | 'elevated' | 'critical';

export interface ConditionStatus {
  value: number;
  tier: ConditionTier;
  label: string;
  shortLabel: string;
  needsRotation: boolean;
  barClass: string;
  textClass: string;
  badgeClass: string;
}

export interface SharpnessStatus {
  value: number;
  tier: SharpnessTier;
  label: string;
  shortLabel: string;
  isRusty: boolean;
  barClass: string;
  textClass: string;
  badgeClass: string;
}

export interface InjuryRiskProfile {
  level: InjuryRiskLevel;
  multiplier: number;
  conditionMultiplier: number;
  isInjuryProne: boolean;
  label: string;
  detail: string;
  textClass: string;
  badgeClass: string;
}

export function getPlayerCondition(player: Pick<Player, 'condition'>): number {
  const raw = player.condition;
  if (typeof raw !== 'number' || Number.isNaN(raw)) return 100;
  return Math.max(0, Math.min(100, Math.round(raw)));
}

export function getPlayerSharpness(player: Pick<Player, 'sharpness'>): number {
  const raw = player.sharpness;
  if (typeof raw !== 'number' || Number.isNaN(raw)) return 75;
  return Math.max(0, Math.min(100, Math.round(raw)));
}

export function getConditionStatus(condition: number): ConditionStatus {
  const value = Math.max(0, Math.min(100, Math.round(condition)));
  if (value >= 85) {
    return {
      value,
      tier: 'peak',
      label: 'Peak Fit',
      shortLabel: 'Peak',
      needsRotation: false,
      barClass: 'bg-emerald-400',
      textClass: 'text-emerald-400',
      badgeClass: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300',
    };
  }
  if (value >= 72) {
    return {
      value,
      tier: 'fit',
      label: 'Match Fit',
      shortLabel: 'Fit',
      needsRotation: false,
      barClass: 'bg-emerald-500',
      textClass: 'text-emerald-300',
      badgeClass: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
    };
  }
  if (value >= 70) {
    return {
      value,
      tier: 'tired',
      label: 'Rotation Advised',
      shortLabel: 'Rotate',
      needsRotation: true,
      barClass: 'bg-amber-400',
      textClass: 'text-amber-300',
      badgeClass: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
    };
  }
  if (value >= 50) {
    return {
      value,
      tier: 'fatigued',
      label: 'Heavily Fatigued',
      shortLabel: 'Fatigued',
      needsRotation: true,
      barClass: 'bg-orange-400',
      textClass: 'text-orange-300',
      badgeClass: 'border-orange-500/40 bg-orange-500/10 text-orange-300',
    };
  }
  return {
    value,
    tier: 'exhausted',
    label: 'Exhausted',
    shortLabel: 'Exhausted',
    needsRotation: true,
    barClass: 'bg-rose-500',
    textClass: 'text-rose-400',
    badgeClass: 'border-rose-500/45 bg-rose-500/15 text-rose-300',
  };
}

export function getSharpnessStatus(sharpness: number): SharpnessStatus {
  const value = Math.max(0, Math.min(100, Math.round(sharpness)));
  if (value >= 85) {
    return {
      value,
      tier: 'razor',
      label: 'Razor Sharp',
      shortLabel: 'Sharp',
      isRusty: false,
      barClass: 'bg-sky-400',
      textClass: 'text-sky-300',
      badgeClass: 'border-sky-500/35 bg-sky-500/10 text-sky-300',
    };
  }
  if (value >= 60) {
    return {
      value,
      tier: 'match_fit',
      label: 'Match Rhythm',
      shortLabel: 'Rhythm',
      isRusty: false,
      barClass: 'bg-sky-500/80',
      textClass: 'text-slate-200',
      badgeClass: 'border-white/15 bg-white/5 text-slate-300',
    };
  }
  return {
    value,
    tier: 'rusty',
    label: 'Unsharp / Rusty',
    shortLabel: 'Rusty',
    isRusty: true,
    barClass: 'bg-amber-400',
    textClass: 'text-amber-300',
    badgeClass: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
  };
}

export function getInjuryRiskProfile(player: Pick<Player, 'condition' | 'age' | 'traits'>): InjuryRiskProfile {
  const cond = getPlayerCondition(player);
  const isInjuryProne = (player.traits || []).includes('Injury Prone');
  const conditionMultiplier = cond < 50 ? 2.8 : cond < 70 ? 1.6 : 1.0;
  const ageMult = (player.age ?? 25) >= 32 ? 1.4 : (player.age ?? 25) <= 20 ? 0.8 : 1.0;
  const totalMult = Math.round(conditionMultiplier * (isInjuryProne ? 3.0 : 1.0) * ageMult * 10) / 10;

  if (cond < 50) {
    return {
      level: 'critical',
      multiplier: totalMult,
      conditionMultiplier,
      isInjuryProne,
      label: 'Critical Risk (2.8x)',
      detail: 'Exhausted condition (<50%) triggers 2.8x match injury probability.',
      textClass: 'text-rose-400',
      badgeClass: 'border-rose-500/45 bg-rose-500/15 text-rose-300',
    };
  }
  if (cond < 70) {
    return {
      level: 'elevated',
      multiplier: totalMult,
      conditionMultiplier,
      isInjuryProne,
      label: 'Elevated Risk (1.6x)',
      detail: 'Fatigued condition (<70%) triggers 1.6x match injury probability.',
      textClass: 'text-orange-300',
      badgeClass: 'border-orange-500/40 bg-orange-500/10 text-orange-300',
    };
  }
  if (isInjuryProne) {
    return {
      level: 'elevated',
      multiplier: totalMult,
      conditionMultiplier,
      isInjuryProne,
      label: 'Prone (3.0x Trait)',
      detail: 'Injury Prone trait increases baseline risk even when physically fresh.',
      textClass: 'text-amber-300',
      badgeClass: 'border-amber-500/35 bg-amber-500/10 text-amber-300',
    };
  }
  return {
    level: 'normal',
    multiplier: totalMult,
    conditionMultiplier,
    isInjuryProne,
    label: 'Normal Risk (1.0x)',
    detail: 'Physically recovered with baseline injury probability.',
    textClass: 'text-emerald-400',
    badgeClass: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  };
}

export function getFitnessTooltip(player: Pick<Player, 'name' | 'position' | 'overall' | 'condition' | 'sharpness' | 'age' | 'traits'>): string {
  const cond = getConditionStatus(getPlayerCondition(player));
  const sharp = getSharpnessStatus(getPlayerSharpness(player));
  const risk = getInjuryRiskProfile(player);
  const warnings: string[] = [];
  if (cond.value < 50) warnings.push('CRITICAL INJURY RISK 2.8x');
  else if (cond.value < 70) warnings.push('FATIGUED · 1.6x INJURY RISK');
  else if (cond.value < 72) warnings.push('ROTATE ADVISED');
  if (sharp.isRusty) warnings.push('UNSHARP');
  const warnSuffix = warnings.length ? ` · ⚠ ${warnings.join(' | ')}` : '';
  return `${player.name} (${player.position}, OVR ${player.overall}) · Fit ${cond.value}% (${cond.label}) · Sharp ${sharp.value}% (${sharp.label}) · ${risk.label}${warnSuffix}`;
}
