import {
  formatMarketValue,
  getMarketValuationBreakdown,
  type MarketValuationBreakdown,
  type ValuationDriverTag,
} from '../engine/generator';
import type { Player } from '../types/gcff';

export type MarketSignalKind =
  | 'form_surge'
  | 'expiring_bargain'
  | 'form_slump'
  | 'contract_lock'
  | 'neutral';

export interface MarketValueSignal {
  breakdown: MarketValuationBreakdown;
  kind: MarketSignalKind;
  isExpiringBargain: boolean;
  isFormSurge: boolean;
  isMomentumSurge: boolean;
  isFormSlump: boolean;
  isContractLocked: boolean;
  headlineBadge: string | null;
  shortTag: string | null;
  textClass: string;
  badgeClass: string;
  tooltip: string;
}

export function formatMultiplierPct(mult: number): string {
  const pct = Math.round((mult - 1) * 100);
  if (pct === 0) return '0% (1.00x)';
  return `${pct > 0 ? '+' : ''}${pct}% (${mult.toFixed(2)}x)`;
}

export function getPlayerValuationSignal(
  player: Pick<
    Player,
    | 'overall'
    | 'potential'
    | 'age'
    | 'squad_role'
    | 'contract_years_remaining'
    | 'recent_ratings'
    | 'season_stats'
    | 'position'
    | 'previous_season_overall'
    | 'career_stats'
    | 'market_value'
  >
): MarketValueSignal {
  const breakdown = getMarketValuationBreakdown(player);
  const isExpiringBargain = breakdown.contractYears <= 1;
  const isFormSurge = breakdown.formMultiplier >= 1.08;
  const isMomentumSurge = breakdown.momentumMultiplier >= 1.06;
  const isFormSlump = breakdown.formMultiplier <= 0.92;
  const isContractLocked = breakdown.contractYears >= 4;

  let kind: MarketSignalKind = 'neutral';
  let headlineBadge: string | null = null;
  let shortTag: string | null = null;
  let textClass = 'text-slate-300';
  let badgeClass = 'border-white/10 bg-white/5 text-slate-300';

  if (isExpiringBargain && isFormSurge) {
    kind = 'expiring_bargain';
    headlineBadge = `${breakdown.contractYears === 0 ? 'Bosman Free' : 'Expiring ≤1y'} · Hot Form`;
    shortTag = breakdown.contractYears === 0 ? 'Free · Hot' : `Exp -42% · ${breakdown.recentFormAvg.toFixed(1)}`;
    textClass = 'text-amber-300';
    badgeClass = 'border-amber-500/45 bg-amber-500/15 text-amber-300';
  } else if (isExpiringBargain) {
    kind = 'expiring_bargain';
    headlineBadge =
      breakdown.contractYears === 0 ? 'Expired Contract (-60%)' : 'Expiring Deal (-42% Bargain)';
    shortTag = breakdown.contractYears === 0 ? 'Bosman Free' : 'Expiring -42%';
    textClass = 'text-amber-300';
    badgeClass = 'border-amber-500/40 bg-amber-500/10 text-amber-300';
  } else if (isFormSurge || (isMomentumSurge && breakdown.netDeltaPct >= 14)) {
    kind = 'form_surge';
    headlineBadge =
      breakdown.recentGamesCount > 0
        ? `Form Surge (${breakdown.recentFormAvg.toFixed(2)} avg)`
        : 'Momentum Surge';
    shortTag =
      breakdown.recentGamesCount > 0
        ? `Surge +${Math.round((breakdown.formMultiplier - 1) * 100)}% (${breakdown.recentFormAvg.toFixed(1)})`
        : `Momentum +${Math.round((breakdown.momentumMultiplier - 1) * 100)}%`;
    textClass = 'text-emerald-400';
    badgeClass = 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300';
  } else if (isFormSlump) {
    kind = 'form_slump';
    headlineBadge = `Form Dip (${breakdown.recentFormAvg.toFixed(2)} avg)`;
    shortTag = `Dip ${Math.round((breakdown.formMultiplier - 1) * 100)}%`;
    textClass = 'text-rose-400';
    badgeClass = 'border-rose-500/40 bg-rose-500/10 text-rose-300';
  } else if (isContractLocked) {
    kind = 'contract_lock';
    headlineBadge = `Long-Term Lock (${breakdown.contractYears}y)`;
    shortTag = `${breakdown.contractYears}y Lock +${Math.round((breakdown.contractMultiplier - 1) * 100)}%`;
    textClass = 'text-sky-400';
    badgeClass = 'border-sky-500/35 bg-sky-500/10 text-sky-300';
  }

  const formPart =
    breakdown.recentGamesCount > 0
      ? `Last ${breakdown.recentGamesCount}g Form: ${breakdown.recentFormAvg.toFixed(2)} (${formatMultiplierPct(breakdown.formMultiplier)})`
      : 'Form: Baseline (1.00x)';
  const contractPart = `Contract (${breakdown.contractYears}y): ${formatMultiplierPct(breakdown.contractMultiplier)}`;
  const momentumPart = `Momentum: ${formatMultiplierPct(breakdown.momentumMultiplier)}`;
  const basePart = `Base ${formatMarketValue(breakdown.baseValue)} -> Dynamic ${formatMarketValue(player.market_value ?? breakdown.finalValue)}`;

  const tooltip = `${basePart} | ${formPart} | ${contractPart} | ${momentumPart}`;

  return {
    breakdown,
    kind,
    isExpiringBargain,
    isFormSurge,
    isMomentumSurge,
    isFormSlump,
    isContractLocked,
    headlineBadge,
    shortTag,
    textClass,
    badgeClass,
    tooltip,
  };
}

export function getTagDisplayMeta(tag: ValuationDriverTag): { label: string; cls: string } {
  switch (tag) {
    case 'free_agent_discount':
      return { label: 'Expired Contract (-60%)', cls: 'border-amber-500/45 bg-amber-500/15 text-amber-300' };
    case 'expiring_discount':
      return { label: 'Final Year Bargain (-42%)', cls: 'border-amber-500/40 bg-amber-500/10 text-amber-300' };
    case 'short_contract':
      return { label: '2y Term (-10%)', cls: 'border-white/15 bg-white/5 text-slate-300' };
    case 'contract_premium':
      return { label: 'Long-Term Security', cls: 'border-sky-500/35 bg-sky-500/10 text-sky-300' };
    case 'form_surge':
      return { label: 'Hot 10-Game Form', cls: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300' };
    case 'form_dip':
      return { label: 'Cold Form Dip', cls: 'border-rose-500/40 bg-rose-500/10 text-rose-300' };
    case 'momentum_surge':
      return { label: 'Seasonal Momentum', cls: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300' };
    case 'momentum_dip':
      return { label: 'Cooling Momentum', cls: 'border-orange-500/35 bg-orange-500/10 text-orange-300' };
  }
}
