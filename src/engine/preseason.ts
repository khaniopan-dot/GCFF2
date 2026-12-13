import { getLeagueTier } from './constants';
import { getMatchRivalryInfo } from './leadership';
import { RNG } from './rng';
import type { Club, PreSeasonFriendlyFixture, StateFile } from '../types/gcff';

export const PRESEASON_START_WEEK = 1;
export const PRESEASON_END_WEEK = 5;

export function generatePreSeasonFriendlies(
  state: StateFile,
  rng: RNG
): Record<number, PreSeasonFriendlyFixture[]> {
  const db = state.players || {};
  const allClubs: Array<{ club: string; league: string; tier: 1 | 2; info: Club }> = [];
  for (const [lgCode, lgInfo] of Object.entries(db)) {
    const tier = getLeagueTier(lgCode, lgInfo);
    for (const [cname, cObj] of Object.entries(lgInfo.clubs || {})) {
      allClubs.push({ club: cname, league: lgCode, tier, info: cObj });
    }
  }

  // 1. Collect authentic rivalry/derby candidates sorted by intensity & stature
  const derbyCandidates: Array<{
    a: (typeof allClubs)[number];
    b: (typeof allClubs)[number];
    label: string;
    score: number;
  }> = [];
  const seenDerbyPair = new Set<string>();
  for (let i = 0; i < allClubs.length; i++) {
    const ca = allClubs[i];
    for (let j = i + 1; j < allClubs.length; j++) {
      const cb = allClubs[j];
      const riv = getMatchRivalryInfo(ca.club, cb.club, ca.info, cb.info);
      if (!riv.isDerby) continue;
      const key = [ca.club, cb.club].sort().join('||');
      if (seenDerbyPair.has(key)) continue;
      seenDerbyPair.add(key);
      const repSum = (ca.info.reputation ?? 3.0) + (cb.info.reputation ?? 3.0);
      derbyCandidates.push({
        a: ca,
        b: cb,
        label: riv.label ? `Derby Showcase · ${riv.label}` : 'Pre-Season Derby Clash',
        score: riv.intensity * 2 + repSum * 10 + rng.uniform(0, 12),
      });
    }
  }
  derbyCandidates.sort((x, y) => y.score - x.score);

  // 2. Collect cross-league marquee heavyweight clashes
  const eliteT1 = allClubs
    .filter((c) => c.tier === 1 && (c.info.reputation ?? 3.5) >= 3.85)
    .sort((a, b) => (b.info.reputation ?? 3.5) - (a.info.reputation ?? 3.5));
  const marqueePool = eliteT1.slice(0, Math.min(eliteT1.length, 32));
  const marqueeCandidates: Array<{
    a: (typeof allClubs)[number];
    b: (typeof allClubs)[number];
    score: number;
  }> = [];
  for (let i = 0; i < marqueePool.length; i++) {
    for (let j = i + 1; j < marqueePool.length; j++) {
      const ca = marqueePool[i];
      const cb = marqueePool[j];
      if (ca.league === cb.league) continue;
      const repSum = (ca.info.reputation ?? 3.8) + (cb.info.reputation ?? 3.8);
      marqueeCandidates.push({
        a: ca,
        b: cb,
        score: repSum * 10 + rng.uniform(0, 6),
      });
    }
  }
  marqueeCandidates.sort((x, y) => y.score - x.score);

  const usedPairs = new Set<string>();
  const schedule: Record<number, PreSeasonFriendlyFixture[]> = {};

  for (let week = PRESEASON_START_WEEK; week <= PRESEASON_END_WEEK; week++) {
    const busy = new Set<string>();
    const weekFixtures: PreSeasonFriendlyFixture[] = [];

    // Up to 3 highlighted Key Derbies per pre-season week
    let derbiesAdded = 0;
    for (const d of derbyCandidates) {
      if (derbiesAdded >= 3) break;
      const key = [d.a.club, d.b.club].sort().join('||');
      if (usedPairs.has(key) || busy.has(d.a.club) || busy.has(d.b.club)) continue;
      const swap = rng.random() < 0.5;
      const home = swap ? d.b : d.a;
      const away = swap ? d.a : d.b;
      weekFixtures.push({
        week,
        home: home.club,
        away: away.club,
        homeLeague: home.league,
        awayLeague: away.league,
        isKeyFriendly: true,
        isDerby: true,
        rivalryLabel: d.label.replace('Derby Showcase · ', ''),
        friendlyLabel: d.label,
      });
      busy.add(home.club);
      busy.add(away.club);
      usedPairs.add(key);
      derbiesAdded++;
    }

    // Up to 3 highlighted Marquee Tour Clashes per pre-season week
    let marqueesAdded = 0;
    for (const m of marqueeCandidates) {
      if (marqueesAdded >= 3) break;
      const key = [m.a.club, m.b.club].sort().join('||');
      if (usedPairs.has(key) || busy.has(m.a.club) || busy.has(m.b.club)) continue;
      const swap = rng.random() < 0.5;
      const home = swap ? m.b : m.a;
      const away = swap ? m.a : m.b;
      weekFixtures.push({
        week,
        home: home.club,
        away: away.club,
        homeLeague: home.league,
        awayLeague: away.league,
        isKeyFriendly: true,
        friendlyLabel: 'Summer Tour Marquee',
      });
      busy.add(home.club);
      busy.add(away.club);
      usedPairs.add(key);
      marqueesAdded++;
    }

    // Pair remaining clubs for pre-season warmups (Week 1 ~42 warmups; Weeks 2-5 full slate)
    const remaining = allClubs.filter((c) => !busy.has(c.club));
    rng.shuffle(remaining);
    const maxWarmups =
      week === 1 ? Math.min(42, Math.floor(remaining.length / 2)) : Math.floor(remaining.length / 2);
    let warmupsAdded = 0;
    const pairedWarmup = new Set<string>();

    for (let i = 0; i < remaining.length && warmupsAdded < maxWarmups; i++) {
      const ca = remaining[i];
      if (pairedWarmup.has(ca.club)) continue;
      let chosenIdx = -1;
      for (let j = i + 1; j < remaining.length; j++) {
        const cb = remaining[j];
        if (pairedWarmup.has(cb.club)) continue;
        const key = [ca.club, cb.club].sort().join('||');
        if (!usedPairs.has(key) && ca.league !== cb.league) {
          chosenIdx = j;
          break;
        }
      }
      if (chosenIdx === -1) {
        for (let j = i + 1; j < remaining.length; j++) {
          const cb = remaining[j];
          if (pairedWarmup.has(cb.club)) continue;
          const key = [ca.club, cb.club].sort().join('||');
          if (!usedPairs.has(key)) {
            chosenIdx = j;
            break;
          }
        }
      }
      if (chosenIdx === -1) {
        for (let j = i + 1; j < remaining.length; j++) {
          if (!pairedWarmup.has(remaining[j].club)) {
            chosenIdx = j;
            break;
          }
        }
      }
      if (chosenIdx === -1) continue;
      const cb = remaining[chosenIdx];
      const key = [ca.club, cb.club].sort().join('||');
      const riv = getMatchRivalryInfo(ca.club, cb.club, ca.info, cb.info);
      weekFixtures.push({
        week,
        home: ca.club,
        away: cb.club,
        homeLeague: ca.league,
        awayLeague: cb.league,
        isKeyFriendly: false,
        ...(riv.isDerby ? { isDerby: true, rivalryLabel: riv.label } : {}),
        friendlyLabel: 'Pre-Season Friendly',
      });
      pairedWarmup.add(ca.club);
      pairedWarmup.add(cb.club);
      usedPairs.add(key);
      warmupsAdded++;
    }

    schedule[week] = weekFixtures;
  }

  return schedule;
}
