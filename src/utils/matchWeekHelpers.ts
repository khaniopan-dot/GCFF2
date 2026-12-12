import type { LiveSeasonSchedule, MatchResult } from '../types/gcff';

export interface MatchWeekContext {
  competition?: string;
  stage?: string;
  mwIndex?: number;
  leagueMwWeekMap?: Record<number, number>;
  groupMatchIndex?: number;
  defaultWeek?: number;
}

/**
 * Maps league matchweek numbers (1..30) to calendar weeks (1..52).
 * Inverts LiveSeasonSchedule.league_mw_week_map (which maps calendar week -> matchweek number).
 */
export function getLeagueMwWeekMap(
  live?: LiveSeasonSchedule | null
): Record<number, number> {
  const map: Record<number, number> = {};
  if (!live?.league_mw_week_map) {
    // Default fallback: matchweeks distributed across the calendar
    for (let mw = 1; mw <= 30; mw++) {
      map[mw] = mw <= 15 ? 4 + mw : 8 + mw;
    }
    return map;
  }

  for (const [calStr, mwVal] of Object.entries(live.league_mw_week_map)) {
    const cal = Number(calStr);
    const mw = Number(mwVal);
    if (!isNaN(cal) && !isNaN(mw)) {
      map[mw] = cal;
      map[cal] = cal; // Allow identity lookup if calendar week passed directly
    }
  }
  return map;
}

/**
 * Resolves the calendar week (Wk 1..52) for any fixture across all competitions.
 */
export function resolveMatchCalendarWeek(
  match?: Partial<MatchResult> | null | any,
  ctx?: MatchWeekContext
): number {
  if (typeof match?.week === 'number' && match.week >= 1 && match.week <= 52) {
    return match.week;
  }
  if (typeof match?.calWeek === 'number' && match.calWeek >= 1 && match.calWeek <= 52) {
    return match.calWeek;
  }

  const comp = (ctx?.competition || match?.competition || '').toLowerCase();
  const stage = (ctx?.stage || match?.stage || '').toLowerCase();
  const mwIdx = ctx?.mwIndex;
  const groupIdx = ctx?.groupMatchIndex;
  const mwMap = ctx?.leagueMwWeekMap;

  // 1. League matchweek index
  if (typeof mwIdx === 'number') {
    const mwNum = mwIdx + 1;
    if (mwMap && mwMap[mwNum]) return mwMap[mwNum];
    if (mwMap && mwMap[mwIdx]) return mwMap[mwIdx];
    return mwNum <= 15 ? 4 + mwNum : 8 + mwNum;
  }

  // Parse matchweek from stage string (e.g. "MW 14", "Matchweek 8")
  const mwMatch = stage.match(/(?:mw|matchweek)\s*(\d+)/i);
  if (mwMatch) {
    const mwNum = parseInt(mwMatch[1], 10);
    if (mwMap && mwMap[mwNum]) return mwMap[mwNum];
    return mwNum <= 15 ? 4 + mwNum : 8 + mwNum;
  }

  // 2. Domestic Cup tournament rounds
  if (
    (comp.includes('cup') || comp.includes('shield') || comp.includes('trophy') || comp.includes('copa') || comp.includes('coupe') || comp.includes('pokal')) &&
    !comp.includes('champions') &&
    !comp.includes('world') &&
    !comp.includes('custom') &&
    !comp.includes('nations')
  ) {
    if (stage.includes('prelim')) return 4;
    if (stage.includes('opening') || stage.includes('r32') || stage.includes('round of 32')) return 8;
    if (stage.includes('r16') || stage.includes('round of 16')) return 15;
    if (stage.includes('quarter') || stage.includes('qf')) return 24;
    if (stage.includes('leg 1') || stage.includes('sf1')) return 31;
    if (stage.includes('semi') || stage.includes('sf')) return 33;
    if (stage.includes('final')) return 40;
    return 15;
  }

  // 3. Champions Cup & 2nd Champions Cup
  if (comp.includes('champions')) {
    if (stage.includes('final')) return 39;
    if (stage.includes('semi')) return 27;
    if (stage.includes('group') || groupIdx !== undefined) {
      if (groupIdx === 0) return 12;
      if (groupIdx === 1) return 14;
      if (groupIdx === 2) return 16;
      return 14;
    }
    return 27;
  }

  // 4. Club World Cup
  if (comp.includes('cwc') || comp.includes('club world')) {
    return 41;
  }

  // 5. FIFA World Cup
  if (comp.includes('world cup')) {
    return 42;
  }

  // 6. International Nations League & Allover
  if (comp.includes('nations') || comp.includes('allover')) {
    return 43;
  }

  // 7. Custom / Dynamic Cups
  if (comp.includes('custom') || stage.includes('final')) {
    return 40;
  }

  if (typeof ctx?.defaultWeek === 'number') return ctx.defaultWeek;
  return 15;
}

/**
 * Formats a clean "Wk X" badge label for any calendar week number or match object.
 */
export function formatWeekTag(
  val: number | { week?: number; calWeek?: number } | null | undefined,
  ctx?: MatchWeekContext
): string {
  if (typeof val === 'number') {
    return `Wk ${val}`;
  }
  if (val && typeof (val as any).calWeek === 'number') {
    return `Wk ${(val as any).calWeek}`;
  }
  if (val && typeof val.week === 'number' && val.week >= 1 && val.week <= 52) {
    return `Wk ${val.week}`;
  }
  const resolved = resolveMatchCalendarWeek(val, ctx);
  return `Wk ${resolved}`;
}
