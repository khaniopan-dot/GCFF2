import type {
  MatchesDatabase,
  StateFile,
  YearbookDigest,
} from '../types/gcff';
import { getLeagueTier } from './constants';
import { computeLiveUnderperformers } from './weeklySimulator';

export function renderWeekbookText(
  state: StateFile,
  matchesDb: MatchesDatabase | null,
  digest: YearbookDigest,
  overrideWeek?: number
): string {
  const L: string[] = [];
  const w = (line = '') => L.push(line);
  const bar = (ch = '=', n = 88) => L.push(ch.repeat(n));
  const pad = (s: string | number, n: number) => String(s).padEnd(n);
  const padL = (s: string | number, n: number) => String(s).padStart(n);

  const live = state.live_season;
  const season = live?.season ?? digest.year;
  const currentWeek = overrideWeek ?? live?.currentWeek ?? state.meta.currentWeek ?? 0;
  const phaseLabel = live?.phaseLabel || (state.meta.seasonEnded ? 'Season Complete' : 'Seasonal Overview');
  const winLabel = live?.windowState?.open
    ? `${live.windowState.windowName} Window Open${live.windowState.isDeadlineDay ? ' (DEADLINE DAY)' : ''}`
    : 'Transfer Window Closed';
  const nextMilestone = live?.upcomingMilestones?.find((m) => m.week > currentWeek);

  bar();
  w(`  GCFF SEASON ${season} — WEEK ${currentWeek}/52 WEEKBOOK`);
  bar();
  w(`  Phase:          ${phaseLabel}`);
  w(`  Market Status:  ${winLabel}`);
  w(`  Matchweeks:     ${live ? `${live.league_mw_played} completed` : 'Full season snapshot'}`);
  if (nextMilestone) {
    w(`  Next Event:     Week ${nextMilestone.week} — ${nextMilestone.label}`);
  }
  w();

  // 1. This Week's Results
  const weekMatches = live?.thisWeekMatches || [];
  bar('-');
  w(`  WEEK ${currentWeek} MATCH RESULTS (${weekMatches.length} fixtures)`);
  bar('-');
  if (!weekMatches.length) {
    w('  No club or international matches were scheduled in this week.');
  } else {
    const grouped = new Map<string, typeof weekMatches>();
    for (const item of weekMatches) {
      const list = grouped.get(item.competition) || [];
      list.push(item);
      grouped.set(item.competition, list);
    }
    for (const [comp, items] of grouped.entries()) {
      w(`  [${comp}]`);
      for (const { match: m } of items.slice(0, 24)) {
        const derbyTag = m.isDerby ? ` [DERBY${m.rivalryLabel ? `: ${m.rivalryLabel}` : ''}]` : '';
        const motmTag = m.motm ? ` · MOTM: ${m.motm}` : '';
        w(`    ${padL(m.h, 24)}  ${pad(m.sc, 7)}  ${pad(m.a, 24)}${derbyTag}${motmTag}`);
      }
      if (items.length > 24) {
        w(`    ... and ${items.length - 24} additional ${comp} matches`);
      }
      w();
    }
  }
  w();

  // 2. Upcoming Schedule Preview
  bar('-');
  w('  UPCOMING SCHEDULE PREVIEW');
  bar('-');
  if (live && !live.seasonEnded) {
    const mwWeekPairs = Object.entries(live.league_mw_week_map || {})
      .map(([calW, mw]) => ({ calW: Number(calW), mw }))
      .sort((a, b) => a.calW - b.calW);
    const nextMw = mwWeekPairs.find((x) => x.calW > currentWeek);
    if (nextMw) {
      w(`  Next Domestic Matchweek: MW${nextMw.mw} (Calendar Week ${nextMw.calW})`);
      for (const [lgCode, fixtures] of Object.entries(live.league_fixtures || {})) {
        const mwFixtures = fixtures[nextMw.mw - 1];
        if (!mwFixtures?.length) continue;
        const lgName = state.players?.[lgCode]?.name || lgCode;
        w(`    [${lgCode}] ${lgName}:`);
        for (const [h, a] of mwFixtures.slice(0, 6)) {
          w(`      - ${h} vs ${a}`);
        }
      }
      w();
    } else {
      w('  All domestic league matchweeks have concluded for this season.');
    }

    const upcomingSpecial = (live.upcomingMilestones || [])
      .filter((m) => m.week > currentWeek)
      .slice(0, 5);
    if (upcomingSpecial.length) {
      w('  Upcoming Calendar Milestones:');
      for (const ms of upcomingSpecial) {
        w(`    · Week ${padL(ms.week, 2)}: ${ms.label}`);
      }
      w();
    }
  } else {
    w('  Season concluded. Start the next season from the Season End panel.');
    w();
  }

  // 3. Week News & Pre-Agreed Moves
  const weekEvents = live?.weekEvents?.[currentWeek] || [];
  const pendingDeals = [...(live?.preAgreedTransfers || []), ...(live?.nextSummerPreAgreed || [])];
  bar('-');
  w(`  WEEK ${currentWeek} HEADLINES, TRANSFERS & DECISIONS (${weekEvents.length})`);
  bar('-');
  if (!weekEvents.length) {
    w('  Quiet week on the news wire.');
  } else {
    for (const ev of weekEvents) {
      const badge = ev.importance === 'major' ? '[MAJOR]' : `[${ev.category.toUpperCase()}]`;
      w(`  ${badge} ${ev.title}`);
      w(`          ${ev.detail}`);
    }
  }
  if (pendingDeals.length) {
    w();
    w(`  Pending Pre-Agreed Transfers (${pendingDeals.length} queued for upcoming windows):`);
    for (const d of pendingDeals.slice(0, 14)) {
      const feeStr = d.isFreeAgent ? 'Free (Bosman)' : `$${d.feeM.toFixed(1)}M`;
      w(
        `    · ${d.playerName} (${d.playerPos}, ${d.playerOvr} OVR): ${d.from} -> ${d.to} · ${feeStr} ($${d.wageK}K/wk) · Effective ${d.effectiveWindow} ${d.effectiveSeason}`
      );
    }
  }
  w();

  // 4. Live Ballon d'Or Top 5 & Club Pressure Watch
  if (live && live.liveBallonDorRace?.length) {
    bar('-');
    w(`  LIVE BALLON D'OR WATCH (TOP 5 AS OF WEEK ${currentWeek})`);
    bar('-');
    for (const c of live.liveBallonDorRace.slice(0, 5)) {
      const dVal = c.delta ?? 0;
      const dStr = dVal > 0 ? `+${dVal}` : dVal < 0 ? `${dVal}` : '=';
      w(
        `  ${c.rank}. ${pad(c.name, 24)} (${pad(c.club, 22)}, ${c.league}) ${padL(c.goals, 2)}G ${padL(c.assists, 2)}A · ${c.avg_rating.toFixed(2)} avg · Score ${c.score.toFixed(1)} [${dStr}]`
      );
    }
    w();
  }

  if (live) {
    const crisis = computeLiveUnderperformers(state, live).filter((u) => u.status === 'CRISIS' || u.status === 'UNDERPERFORMING');
    if (crisis.length) {
      bar('-');
      w(`  CLUB PRESSURE & SACKING WATCH (${crisis.length})`);
      bar('-');
      for (const u of crisis.slice(0, 8)) {
        w(
          `  [${u.status}] ${pad(u.club, 24)} (${u.league}) — Pos ${u.actualPos} vs Exp ${u.expectedPos} · Conf ${u.managerConfidence}% (${u.managerName})`
        );
      }
      w();
    }
  }

  // 5. League Leaders Snapshot (Tier 1 & Tier 2)
  bar('-');
  w(`  LEAGUE STANDINGS SNAPSHOT (WEEK ${currentWeek}/52)`);
  bar('-');
  for (const [lgCode, data] of Object.entries(digest.standings || {})) {
    const tier = data.tier ?? getLeagueTier(lgCode, state.players?.[lgCode]);
    const top3 = data.table.slice(0, 3);
    if (!top3.length) continue;
    const summary = top3.map((r) => `${r.pos}.${r.club}(${r.Pts}pts)`).join(' · ');
    w(`  [${lgCode} · T${tier}] ${summary}`);
  }
  if (matchesDb?.champions_cup) {
    const cc = matchesDb.champions_cup;
    w();
    w(
      `  Champions Cup: ${
        cc.champion !== 'TBD' ? `Winner — ${cc.champion}` : `Group / Knockout in progress (Final Week 39)`
      }`
    );
  }
  if (matchesDb?.second_champions_cup) {
    const scc = matchesDb.second_champions_cup;
    w(
      `  Second Champions Cup: ${
        scc.champion !== 'TBD' ? `Winner — ${scc.champion}` : `Group / Knockout in progress (Final Week 39)`
      }`
    );
  }
  if (matchesDb?.domestic_cups && Object.keys(matchesDb.domestic_cups).length) {
    w();
    w('  Domestic National Cups:');
    for (const dc of Object.values(matchesDb.domestic_cups)) {
      w(
        `    · ${dc.shortName} (${dc.tier1Code}): ${
          dc.champion && dc.champion !== 'TBD' ? `Winner — ${dc.champion}` : 'Bracket Active (Final Week 40)'
        }`
      );
    }
  }
  w();
  bar();
  return L.join('\n');
}
