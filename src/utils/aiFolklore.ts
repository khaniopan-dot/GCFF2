import type { HistoricalHattrickRecord, IconicGoalRecord } from '../types/gcff';

export interface EnhanceMomentResponse {
  headline: string;
  enhancedText: string;
}

export function formatFolkloreText(res: EnhanceMomentResponse): string {
  return `${res.headline} — ${res.enhancedText}`;
}

export async function enhanceIconicGoalFolklore(
  goal: IconicGoalRecord
): Promise<EnhanceMomentResponse> {
  const res = await fetch('/api/enhance-iconic-moment', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    cache: 'no-store',
    body: JSON.stringify({
      kind: 'iconic_goal',
      payload: {
        player: goal.scorerName,
        playerId: goal.scorerId,
        playerPos: goal.scorerPos,
        playerOvr: goal.scorerOvr,
        club: goal.scorerClub,
        opponent: goal.opponent,
        homeTeam: goal.homeTeam,
        awayTeam: goal.awayTeam,
        scoreline: goal.scoreline,
        year: goal.season,
        week: goal.week,
        minute: goal.minute,
        competition: goal.competition,
        stage: goal.stage,
        goalType: goal.goalType,
        defendersBeatenCount: goal.defendersBeatenCount,
        defendersBeatenNames: goal.defendersBeatenNames,
        bestDefenderBeaten: goal.bestDefenderBeaten ?? null,
        puskasScore: goal.puskasScore,
        scorerTier: goal.scorerTier,
        baseNarrative: goal.narrative,
      },
    }),
  });

  const data = (await res.json()) as Partial<EnhanceMomentResponse> & { error?: string };
  if (!res.ok || !data.headline || !data.enhancedText) {
    throw new Error(data.error || `Failed to enhance folklore (HTTP ${res.status}).`);
  }
  return { headline: data.headline, enhancedText: data.enhancedText };
}

export async function enhanceHistoricalHattrickFolklore(
  hattrick: HistoricalHattrickRecord
): Promise<EnhanceMomentResponse> {
  const isKnockoutOrFinal = /final|semi|quarter|qf|sf|r16|r32|cup|knockout/i.test(
    hattrick.competition || ''
  );
  const res = await fetch('/api/enhance-iconic-moment', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    cache: 'no-store',
    body: JSON.stringify({
      kind: 'historical_match',
      payload: {
        player: hattrick.player,
        club: hattrick.club,
        opponent: hattrick.opponent,
        goalsInMatch: hattrick.goals,
        scoreline: hattrick.score,
        year: hattrick.year,
        week: hattrick.week,
        competition: hattrick.competition,
        league: hattrick.league,
        motm: hattrick.motm,
        isKnockoutOrFinal,
        hattrickMinutes: hattrick.minutes,
      },
    }),
  });

  const data = (await res.json()) as Partial<EnhanceMomentResponse> & { error?: string };
  if (!res.ok || !data.headline || !data.enhancedText) {
    throw new Error(data.error || `Failed to enhance historical moment (HTTP ${res.status}).`);
  }
  return { headline: data.headline, enhancedText: data.enhancedText };
}
