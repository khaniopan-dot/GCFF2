import { useMemo, useState } from 'react';
import { Upload } from 'lucide-react';
import { getDomesticCupConfig, getLeagueTier, getPairedLeague } from '../engine/constants';
import { buildDomesticCupGroupsForState } from '../engine/domesticCup';
import {
  getLeagueNationName,
  getInternationalCycleStatus,
} from '../utils/nationHelpers';
import { NationFlag } from './common/NationFlag';
import { StudioIcon } from './common/StudioIcon';
import {
  computeWorldNationRankings,
  getAlloverLeaguePastWinners,
  getChampionsCupPastWinners,
  getCustomCupPastWinners,
  getCwcPastWinners,
  getDomesticCupPastWinners,
  getLeaguePastWinners,
  getNationsLeaguePastWinners,
  getSecondChampionsCupPastWinners,
  getWorldCupPastWinners,
} from '../utils/worldAnalytics';
import { formatWeekTag } from '../utils/matchWeekHelpers';
import type {
  ChampionsKnockoutMatch,
  Confederation,
  InspectorTarget,
  MatchesDatabase,
  MatchResult,
  PreSeasonFriendlyFixture,
  StateFile,
  YearbookDigest,
} from '../types/gcff';

interface CompetitionsViewProps {
  state: StateFile;
  matchesDb: MatchesDatabase | null;
  digest: YearbookDigest;
  onInspect: (target: InspectorTarget) => void;
  onAttachMatchesFile: (file: File) => void;
}

type CompTab =
  | 'leagues'
  | 'preseason'
  | 'domestic_cups'
  | 'champions'
  | 'second_champions'
  | 'cwc'
  | 'custom_cups'
  | 'world_cup'
  | 'nations_league'
  | 'allover_league'
  | 'fifa_rankings';

function parseScorePair(sc: string): [number, number] {
  const parts = String(sc || '0-0').split('-');
  const h = Number.parseInt(parts[0] || '0', 10);
  const a = Number.parseInt(parts[1] || '0', 10);
  return [Number.isNaN(h) ? 0 : h, Number.isNaN(a) ? 0 : a];
}

function knockoutToMatchResult(k: ChampionsKnockoutMatch): MatchResult {
  const [hg, ag] = parseScorePair(k.score);
  return {
    h: k.home,
    a: k.away,
    sc: k.score,
    hg,
    ag,
    pos: k.pos ?? [0, 0],
    shots: k.shots ?? [0, 0],
    sot: k.sot ?? [0, 0],
    xg: k.xg ?? [0, 0],
    corners: k.corners,
    fouls: k.fouls,
    bigChances: k.bigChances,
    goalTypes: k.goalTypes,
    shotTypes: k.shotTypes,
    ev: k.ev ?? [],
    motm: k.motm ?? null,
    ratings: k.ratings ?? {},
    et: k.et,
    pens: k.pens ?? undefined,
    winner: k.winner,
    week: k.week,
    iconicGoals: k.iconicGoals,
    ...(k.isDerby ? { isDerby: true, rivalryLabel: k.rivalryLabel, rivalryIntensity: k.rivalryIntensity } : {}),
  };
}

function trimmedGroupMatchFallback(m: { h: string; a: string; sc: string }): MatchResult {
  const [hg, ag] = parseScorePair(m.sc);
  return {
    h: m.h,
    a: m.a,
    sc: m.sc,
    hg,
    ag,
    pos: [0, 0],
    shots: [0, 0],
    sot: [0, 0],
    xg: [0, 0],
    ev: [],
    motm: null,
    ratings: {},
  };
}

function getGroupUpcomingFixtures(
  bucket: {
    standings: Array<{ club: string }>;
    matches: Array<{ h: string; a: string }>;
    upcomingFixtures?: Array<[string, string]>;
  },
  cycleBucket: { fixtures: Array<[string, string]>; playedCount: number } | undefined,
  cycleMatches: boolean,
  doubleLeg: boolean
): Array<[string, string]> {
  if (bucket.upcomingFixtures && bucket.upcomingFixtures.length > 0) {
    return bucket.upcomingFixtures;
  }
  if (cycleMatches && cycleBucket && cycleBucket.fixtures.length > cycleBucket.playedCount) {
    return cycleBucket.fixtures.slice(cycleBucket.playedCount);
  }
  const teams = bucket.standings.map((r) => r.club);
  if (teams.length < 2) return [];
  const playedKeys = new Set<string>();
  for (const m of bucket.matches) {
    playedKeys.add(doubleLeg ? `${m.h}|${m.a}` : [m.h, m.a].sort().join('|'));
  }
  const remaining: Array<[string, string]> = [];
  for (let i = 0; i < teams.length; i++) {
    for (let j = i + 1; j < teams.length; j++) {
      const a = teams[i];
      const b = teams[j];
      if (doubleLeg) {
        if (!playedKeys.has(`${a}|${b}`)) remaining.push([a, b]);
        if (!playedKeys.has(`${b}|${a}`)) remaining.push([b, a]);
      } else {
        const key = [a, b].sort().join('|');
        if (!playedKeys.has(key)) remaining.push([a, b]);
      }
    }
  }
  return remaining;
}

export function CompetitionsView({
  state,
  matchesDb,
  digest,
  onInspect,
  onAttachMatchesFile,
}: CompetitionsViewProps) {
  const leagueCodes = useMemo(() => Object.keys(digest.standings), [digest.standings]);
  const hasTier2 = useMemo(
    () =>
      leagueCodes.some(
        (lg) => (digest.standings[lg]?.tier ?? getLeagueTier(lg, state.players?.[lg])) === 2
      ),
    [leagueCodes, digest.standings, state.players]
  );
  const [leagueTierTab, setLeagueTierTab] = useState<'1' | '2' | 'ALL'>('1');
  const visibleLeagueCodes = useMemo(() => {
    if (!hasTier2 || leagueTierTab === 'ALL') return leagueCodes;
    const filtered = leagueCodes.filter(
      (lg) =>
        String(digest.standings[lg]?.tier ?? getLeagueTier(lg, state.players?.[lg])) === leagueTierTab
    );
    return filtered.length ? filtered : leagueCodes;
  }, [hasTier2, leagueTierTab, leagueCodes, digest.standings, state.players]);

  const [compTab, setCompTab] = useState<CompTab>('leagues');
  const [friendlyWeekFilter, setFriendlyWeekFilter] = useState<number | 'ALL'>('ALL');
  const [friendlyKeyOnly, setFriendlyKeyOnly] = useState<boolean>(false);
  const [selectedLeague, setSelectedLeague] = useState<string>(leagueCodes[0] || 'RPL');
  const [selectedWeek, setSelectedWeek] = useState<number>(1);
  const [matchweekViewMode, setMatchweekViewMode] = useState<'week' | 'derbies'>('week');
  const [cwcGroup, setCwcGroup] = useState<string>('A');
  const [cwcRound, setCwcRound] = useState<string>('FINAL');
  const [cwcGroupWeek, setCwcGroupWeek] = useState<number | 'ALL'>('ALL');

  const activeLg = visibleLeagueCodes.includes(selectedLeague)
    ? selectedLeague
    : visibleLeagueCodes[0] || leagueCodes[0];
  const activeLgTier =
    digest.standings[activeLg]?.tier ?? getLeagueTier(activeLg, state.players?.[activeLg]);
  const activePairedLg = getPairedLeague(activeLg, state.players?.[activeLg]);
  const leagueStanding = digest.standings[activeLg];
  const leagueWeeks = matchesDb?.leagues?.[activeLg]?.weeks || [];
  const liveScheduledMws = state.live_season?.league_fixtures?.[activeLg] || [];
  const totalScheduledMws = Math.max(leagueWeeks.length, liveScheduledMws.length);
  const mwToCalWeek = useMemo(() => {
    const out: Record<number, number> = {};
    for (const [calWkStr, mwNum] of Object.entries(state.live_season?.league_mw_week_map || {})) {
      out[Number(mwNum)] = Number(calWkStr);
    }
    return out;
  }, [state.live_season?.league_mw_week_map]);
  const safeWeek = Math.min(Math.max(1, selectedWeek), Math.max(1, totalScheduledMws));
  const weekMatches = leagueWeeks[safeWeek - 1] || [];
  const scheduledUpcomingFixtures = !leagueWeeks[safeWeek - 1] ? liveScheduledMws[safeWeek - 1] || [] : [];
  const calWeekLabel = mwToCalWeek[safeWeek];
  const leagueDerbies = useMemo(() => {
    const out: Array<{ week: number; match: MatchResult }> = [];
    leagueWeeks.forEach((wk, idx) => {
      for (const m of wk) {
        if (m.isDerby) out.push({ week: idx + 1, match: m });
      }
    });
    return out;
  }, [leagueWeeks]);

  const preSeasonData = useMemo(() => {
    const playedByWeek = new Map<number, MatchResult[]>();
    if (matchesDb?.friendlies?.length) {
      for (const batch of matchesDb.friendlies) {
        playedByWeek.set(batch.week, batch.matches || []);
      }
    } else if (state.live_season?.preseason_friendly_results?.length) {
      for (const r of state.live_season.preseason_friendly_results) {
        const wk = Number(r.week);
        if (!Number.isFinite(wk)) continue;
        const arr = playedByWeek.get(wk) || [];
        arr.push({
          ...r.match,
          week: wk,
          isFriendly: true,
          isKeyFriendly: r.isKeyFriendly ?? r.match.isKeyFriendly,
          friendlyLabel: r.friendlyLabel ?? r.match.friendlyLabel,
        });
        playedByWeek.set(wk, arr);
      }
    }

    const upcomingByWeek = new Map<number, PreSeasonFriendlyFixture[]>();
    if (state.live_season?.preseason_friendlies) {
      for (const [wkStr, fixtures] of Object.entries(state.live_season.preseason_friendlies)) {
        const wk = Number(wkStr);
        if (!playedByWeek.has(wk) && fixtures?.length) {
          upcomingByWeek.set(wk, fixtures);
        }
      }
    }

    const weeks = Array.from(new Set([...playedByWeek.keys(), ...upcomingByWeek.keys()])).sort((a, b) => a - b);
    let totalCount = 0;
    const keyHighlights: Array<{
      week: number;
      played: boolean;
      match?: MatchResult;
      home: string;
      away: string;
      homeLeague?: string;
      awayLeague?: string;
      isDerby?: boolean;
      friendlyLabel?: string;
    }> = [];

    for (const wk of weeks) {
      const playedList = playedByWeek.get(wk);
      if (playedList) {
        totalCount += playedList.length;
        for (const m of playedList) {
          if (m.isKeyFriendly) {
            keyHighlights.push({
              week: wk,
              played: true,
              match: m,
              home: m.h,
              away: m.a,
              isDerby: m.isDerby,
              friendlyLabel: m.friendlyLabel,
            });
          }
        }
      } else {
        const schedList = upcomingByWeek.get(wk) || [];
        totalCount += schedList.length;
        for (const f of schedList) {
          if (f.isKeyFriendly) {
            keyHighlights.push({
              week: wk,
              played: false,
              home: f.home,
              away: f.away,
              homeLeague: f.homeLeague,
              awayLeague: f.awayLeague,
              isDerby: f.isDerby,
              friendlyLabel: f.friendlyLabel,
            });
          }
        }
      }
    }

    return { weeks, playedByWeek, upcomingByWeek, keyHighlights, totalCount };
  }, [matchesDb?.friendlies, state.live_season?.preseason_friendly_results, state.live_season?.preseason_friendlies]);

  const chCup = matchesDb?.champions_cup || null;
  const secCup = matchesDb?.second_champions_cup || null;
  const cwc = matchesDb?.cup || null;
  const cwcGroupKeys = useMemo(() => Object.keys(cwc?.groups || {}).sort(), [cwc]);
  const activeCwcGroup = cwcGroupKeys.includes(cwcGroup) ? cwcGroup : cwcGroupKeys[0] || 'A';
  const hasCwcR64 = (cwc?.knockout?.R64?.length ?? 0) > 0;
  const cwcRoundsList = useMemo(
    () => (hasCwcR64 ? (['R64', 'R32', 'R16', 'QF', 'SF', 'FINAL'] as const) : (['R32', 'R16', 'QF', 'SF', 'FINAL'] as const)),
    [hasCwcR64]
  );
  const totalCwcClubs = cwcGroupKeys.length > 0 ? cwcGroupKeys.length * 6 : hasTier2 ? 192 : 96;
  const totalCwcGroups = cwcGroupKeys.length > 0 ? cwcGroupKeys.length : hasTier2 ? 32 : 16;

  const customCupIds = useMemo(() => {
    const ids = new Set<string>([
      ...Object.keys(matchesDb?.custom_cups || {}),
      ...Object.keys(state.cups || {}),
    ]);
    return Array.from(ids);
  }, [matchesDb?.custom_cups, state.cups]);

  const [selectedCupId, setSelectedCupId] = useState<string>(customCupIds[0] || '');
  const activeCupId = customCupIds.includes(selectedCupId) ? selectedCupId : customCupIds[0] || '';
  const activeCupData = activeCupId ? matchesDb?.custom_cups?.[activeCupId] || null : null;
  const activeCupConfig = activeCupId ? state.cups?.[activeCupId] || null : null;

  const domesticCupGroups = useMemo(() => {
    const arr = buildDomesticCupGroupsForState(state, digest.year);
    const map: Record<string, (typeof arr)[number]> = {};
    for (const g of arr) {
      map[g.tier1Code] = g;
    }
    return map;
  }, [state, digest.year]);
  const domesticCupKeys = useMemo(() => {
    const keys = new Set<string>(Object.keys(domesticCupGroups));
    for (const [k, v] of Object.entries(matchesDb?.domestic_cups || {})) {
      keys.add(v?.tier1Code || k);
    }
    for (const [k, v] of Object.entries(digest.domesticCupAwards || {})) {
      keys.add(v?.tier1Code || k);
    }
    return Array.from(keys);
  }, [domesticCupGroups, matchesDb?.domestic_cups, digest.domesticCupAwards]);

  const [selectedDomesticCup, setSelectedDomesticCup] = useState<string>(domesticCupKeys[0] || 'EPL');
  const activeDomesticCupKey = domesticCupKeys.includes(selectedDomesticCup)
    ? selectedDomesticCup
    : domesticCupKeys[0] || 'EPL';
  const activeDomesticGroup = domesticCupGroups[activeDomesticCupKey] || null;
  const activeDomesticData = useMemo(() => {
    const map = matchesDb?.domestic_cups || {};
    return (
      map[activeDomesticCupKey] ||
      Object.values(map).find(
        (dc) => dc.tier1Code === activeDomesticCupKey || dc.id === activeDomesticCupKey
      ) ||
      null
    );
  }, [matchesDb?.domestic_cups, activeDomesticCupKey]);
  const activeDomesticAward = useMemo(() => {
    const map = digest.domesticCupAwards || {};
    return (
      map[activeDomesticCupKey] ||
      Object.values(map).find((dc) => dc.tier1Code === activeDomesticCupKey) ||
      null
    );
  }, [digest.domesticCupAwards, activeDomesticCupKey]);
  const activeDomesticConfig = useMemo(
    () =>
      activeDomesticGroup?.config ||
      getDomesticCupConfig(activeDomesticCupKey, state.players?.[activeDomesticCupKey]),
    [activeDomesticGroup, activeDomesticCupKey, state.players]
  );

  const [wcGroup, setWcGroup] = useState<string>('A');
  const [wcRound, setWcRound] = useState<'R16' | 'QF' | 'SF' | 'THIRD_PLACE' | 'FINAL'>('FINAL');
  const [fifaConfFilter, setFifaConfFilter] = useState<'ALL' | Confederation>('ALL');

  const wcData = matchesDb?.world_cup || null;
  const enlData = matchesDb?.nations_league || null;
  const alloverData = matchesDb?.allover_league || null;
  const intlStatus = useMemo(
    () => getInternationalCycleStatus(digest.year, state, digest, matchesDb),
    [digest, state, matchesDb]
  );

  const leaguePastWinners = useMemo(
    () => (compTab === 'leagues' && activeLg ? getLeaguePastWinners(state, activeLg) : []),
    [compTab, state, activeLg]
  );
  const championsPastWinners = useMemo(
    () => (compTab === 'champions' ? getChampionsCupPastWinners(state) : []),
    [compTab, state]
  );
  const secCupPastWinners = useMemo(
    () => (compTab === 'second_champions' ? getSecondChampionsCupPastWinners(state) : []),
    [compTab, state]
  );
  const cwcPastWinners = useMemo(
    () => (compTab === 'cwc' ? getCwcPastWinners(state) : []),
    [compTab, state]
  );
  const wcPastWinners = useMemo(
    () => (compTab === 'world_cup' ? getWorldCupPastWinners(state) : []),
    [compTab, state]
  );
  const enlPastWinners = useMemo(
    () => (compTab === 'nations_league' ? getNationsLeaguePastWinners(state) : []),
    [compTab, state]
  );
  const alloverPastWinners = useMemo(
    () => (compTab === 'allover_league' ? getAlloverLeaguePastWinners(state) : []),
    [compTab, state]
  );
  const worldNationRanks = useMemo(
    () => (compTab === 'fifa_rankings' ? computeWorldNationRankings(state) : []),
    [compTab, state]
  );
  const customCupPastWinners = useMemo(
    () => (compTab === 'custom_cups' && activeCupId ? getCustomCupPastWinners(state, activeCupId) : []),
    [compTab, state, activeCupId]
  );
  const domesticCupPastWinners = useMemo(
    () =>
      compTab === 'domestic_cups' && activeDomesticCupKey
        ? getDomesticCupPastWinners(state, activeDomesticCupKey)
        : [],
    [compTab, state, activeDomesticCupKey]
  );

  const isFullMatch = (m: unknown): m is MatchResult =>
    Boolean(m && typeof m === 'object' && 'ev' in m && 'pos' in m);

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 px-6 py-8">
      {/* Header & Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-100">
            Competitions &amp; Match Center
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Season {digest.year} · {leagueCodes.length} Domestic Divisions · Champions Cup ·
            {hasTier2 || secCup ? ' 2nd ChCup ·' : ''} {customCupIds.length} Custom Cups ·{' '}
            {intlStatus.cycleLabel}
            {digest.isCupYear ? ' · Club World Cup' : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-white/10 bg-[#121824] p-1">
          {(
            [
              ['leagues', `Leagues (${leagueCodes.length})`],
              ['preseason', `Pre-Season (${preSeasonData.keyHighlights.length} Key)`],
              ['domestic_cups', `Domestic Cups (${domesticCupKeys.length})`],
              ['champions', 'Champions Cup'],
              ...(hasTier2 || secCup ? ([['second_champions', '2nd ChCup']] as const) : ([] as const)),
              ['cwc', `CWC${digest.isCupYear ? ' (Live)' : ''}`],
              ['custom_cups', `Custom Cups (${customCupIds.length})`],
              ['world_cup', `World Cup${wcData ? ' (Live)' : ''}`],
              ['nations_league', 'Nations League'],
              ['allover_league', 'Allover League'],
              ['fifa_rankings', 'FIFA Rankings'],
            ] as const
          ).map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              onClick={() => setCompTab(id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                compTab === id ? 'bg-amber-400 text-[#0B0F17] font-semibold' : 'text-slate-300 hover:text-white'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      {/* Attach db_matches banner if missing */}
      {!matchesDb && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-white/10 bg-[#121824] px-5 py-4">
          <div>
            <div className="text-sm font-semibold text-slate-200">
              No match database loaded for Season {digest.year}
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              If this state was imported from Colab, attach{' '}
              <code className="font-mono text-slate-200">db_matches_{digest.year}.json</code> to
              unlock matchweek scores, xG telemetry, Champions Cup groups, and CWC brackets.
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-white/15 bg-white/[0.06] px-3.5 py-2 text-xs font-medium text-slate-100 hover:bg-white/[0.1] whitespace-nowrap">
            <Upload className="h-3.5 w-3.5" />
            Attach db_matches_{digest.year}.json
            <input
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onAttachMatchesFile(f);
              }}
            />
          </label>
        </div>
      )}

      {/* TAB 1B: PRE-SEASON FRIENDLIES */}
      {compTab === 'preseason' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-400/25 bg-[#121824] px-5 py-3.5">
            <div>
              <div className="text-xs font-semibold text-amber-300">
                Pre-Season Tour &amp; Key Friendlies (Weeks 1–5)
              </div>
              <p className="mt-0.5 text-xs text-slate-400">
                Builds match sharpness (+5 starter / +3 sub) with lighter fatigue and 7 substitutions. Pre-season goals, assists, clean sheets, and ratings are{' '}
                <span className="text-slate-200 font-medium">excluded from Golden Boot, Ballon d&apos;Or, Golden Boy &amp; career totals</span>.
              </p>
            </div>
            <span className="rounded border border-amber-400/40 bg-amber-400/10 px-2.5 py-1 font-mono text-[11px] font-semibold text-amber-300 tabular-nums">
              {preSeasonData.totalCount} Friendlies · {preSeasonData.keyHighlights.length} Key Ties
            </span>
          </div>

          {preSeasonData.weeks.length === 0 ? (
            <div className="rounded-lg border border-white/10 bg-[#121824] p-8 text-center text-xs text-slate-400">
              No pre-season friendly records stored for Season {digest.year}. Start a live weekly season or roll over to a new season to play Weeks 1–5 friendlies.
            </div>
          ) : (
            <>
              {preSeasonData.keyHighlights.length > 0 && (
                <section className="rounded-lg border border-amber-400/30 bg-[#121824] p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                    <h2 className="font-display text-base font-semibold text-amber-300">
                      ★ Highlighted Key Friendlies &amp; Pre-Season Derbies ({preSeasonData.keyHighlights.length})
                    </h2>
                    <span className="text-[11px] text-slate-400">
                      Marquee rivalries &amp; cross-league summer clashes · Click played ties for Box Score
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                    {preSeasonData.keyHighlights.map((item, idx) =>
                      item.played && item.match ? (
                        <div
                          key={`key_fr_pl_${item.week}_${idx}`}
                          role="button"
                          tabIndex={0}
                          onClick={() =>
                            onInspect({
                              kind: 'match',
                              match: item.match!,
                              title: item.friendlyLabel
                                ? `Pre-Season · ${item.friendlyLabel}`
                                : 'Key Pre-Season Friendly',
                              subtitle: item.match!.motm
                                ? `MOTM: ${item.match!.motm} · Sharpness only`
                                : 'Sharpness only · Excluded from Golden Boot & Ballon d\'Or',
                            })
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              onInspect({
                                kind: 'match',
                                match: item.match!,
                                title: item.friendlyLabel
                                  ? `Pre-Season · ${item.friendlyLabel}`
                                  : 'Key Pre-Season Friendly',
                                subtitle: item.match!.motm
                                  ? `MOTM: ${item.match!.motm} · Sharpness only`
                                  : 'Sharpness only · Excluded from Golden Boot & Ballon d\'Or',
                              });
                            }
                          }}
                          className="cursor-pointer rounded-md border border-amber-400/30 bg-[#0B0F17]/85 p-3.5 text-xs transition-colors hover:border-amber-400/70"
                        >
                          <div className="flex items-center justify-between gap-2 text-[10px]">
                            <span className="font-mono font-semibold text-amber-300">
                              Wk {item.week} · {item.friendlyLabel || 'Key Friendly'}
                            </span>
                            {item.isDerby && (
                              <span className="border border-rose-400/40 px-1 font-mono text-[9px] text-rose-300">
                                DERBY
                              </span>
                            )}
                          </div>
                          <div className="mt-2 flex items-center justify-between gap-2 font-semibold text-slate-100">
                            <span className={`truncate ${item.match.hg > item.match.ag ? 'text-amber-300' : ''}`}>
                              {item.home}
                            </span>
                            <span className="rounded border border-white/15 bg-[#121824] px-2 py-0.5 font-mono tabular-nums text-amber-400 shrink-0">
                              {item.match.sc}
                            </span>
                            <span className={`truncate text-right ${item.match.ag > item.match.hg ? 'text-amber-300' : ''}`}>
                              {item.away}
                            </span>
                          </div>
                          {item.match.motm && (
                            <div className="mt-1.5 text-[11px] text-slate-400 truncate">
                              MOTM: {item.match.motm}
                            </div>
                          )}
                        </div>
                      ) : (
                        <div
                          key={`key_fr_sch_${item.week}_${idx}`}
                          className="rounded-md border border-white/10 bg-[#0B0F17]/65 p-3.5 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2 text-[10px]">
                            <span className="font-mono font-semibold text-sky-300">
                              Wk {item.week} · {item.friendlyLabel || 'Key Friendly'}
                            </span>
                            {item.isDerby && (
                              <span className="border border-rose-400/40 px-1 font-mono text-[9px] text-rose-300">
                                DERBY
                              </span>
                            )}
                          </div>
                          <div className="mt-2 flex items-center justify-between gap-2 font-semibold text-slate-200">
                            <button
                              type="button"
                              onClick={() => onInspect({ kind: 'club', name: item.home, league: item.homeLeague })}
                              className="truncate hover:text-amber-400 hover:underline text-left"
                            >
                              {item.home}
                            </button>
                            <span className="font-mono text-[10px] text-slate-500 shrink-0">VS</span>
                            <button
                              type="button"
                              onClick={() => onInspect({ kind: 'club', name: item.away, league: item.awayLeague })}
                              className="truncate hover:text-amber-400 hover:underline text-right"
                            >
                              {item.away}
                            </button>
                          </div>
                          <div className="mt-1.5 font-mono text-[10px] text-slate-500">
                            Scheduled Week {item.week}
                          </div>
                        </div>
                      )
                    )}
                  </div>
                </section>
              )}

              <section className="rounded-lg border border-white/10 bg-[#121824] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setFriendlyWeekFilter('ALL')}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                        friendlyWeekFilter === 'ALL'
                          ? 'bg-amber-400 text-[#0B0F17] font-semibold'
                          : 'border border-white/10 bg-[#0B0F17] text-slate-300 hover:text-white'
                      }`}
                    >
                      All Weeks (1–5)
                    </button>
                    {preSeasonData.weeks.map((wk) => (
                      <button
                        key={wk}
                        type="button"
                        onClick={() => setFriendlyWeekFilter(wk)}
                        className={`rounded-md px-2.5 py-1 font-mono text-xs font-medium ${
                          friendlyWeekFilter === wk
                            ? 'bg-amber-400 text-[#0B0F17] font-semibold'
                            : 'border border-white/10 bg-[#0B0F17] text-slate-300 hover:text-white'
                        }`}
                      >
                        Wk {wk}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setFriendlyKeyOnly((v) => !v)}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                      friendlyKeyOnly
                        ? 'border-amber-400 bg-amber-400/15 text-amber-300 font-semibold'
                        : 'border-white/10 bg-[#0B0F17] text-slate-300 hover:text-white'
                    }`}
                  >
                    ★ Key Friendlies Only
                  </button>
                </div>

                <div className="space-y-5">
                  {preSeasonData.weeks
                    .filter((wk) => friendlyWeekFilter === 'ALL' || wk === friendlyWeekFilter)
                    .map((wk) => {
                      const played = preSeasonData.playedByWeek.get(wk);
                      const upcoming = preSeasonData.upcomingByWeek.get(wk);
                      if (played) {
                        const list = friendlyKeyOnly ? played.filter((m) => m.isKeyFriendly) : played;
                        if (!list.length) return null;
                        return (
                          <div key={`fr_wk_${wk}`} className="space-y-2">
                            <div className="text-xs font-semibold text-amber-400">
                              Week {wk} Results ({list.length})
                            </div>
                            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-3">
                              {list.map((m, idx) => (
                                <button
                                  key={`fr_m_${wk}_${idx}`}
                                  type="button"
                                  onClick={() =>
                                    onInspect({
                                      kind: 'match',
                                      match: m,
                                      title: m.friendlyLabel
                                        ? `Pre-Season · ${m.friendlyLabel}`
                                        : `Week ${wk} Pre-Season Friendly`,
                                      subtitle: m.motm
                                        ? `MOTM: ${m.motm} · Sharpness only`
                                        : 'Sharpness only · Excluded from Golden Boot & Ballon d\'Or',
                                    })
                                  }
                                  className={`flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs text-left transition-colors hover:border-amber-400/50 ${
                                    m.isKeyFriendly
                                      ? 'border-amber-400/35 bg-amber-400/[0.05]'
                                      : 'border-white/10 bg-[#0B0F17]/75'
                                  }`}
                                >
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-1 text-[10px] text-slate-400">
                                      {m.isKeyFriendly && (
                                        <span className="font-mono font-semibold text-amber-300">★ KEY</span>
                                      )}
                                      {m.isDerby && (
                                        <span className="font-mono text-rose-300">DERBY</span>
                                      )}
                                      {m.friendlyLabel && (
                                        <span className="truncate">{m.friendlyLabel}</span>
                                      )}
                                    </div>
                                    <div className="mt-0.5 truncate text-slate-200 font-medium">
                                      {m.h} <span className="text-slate-500">vs</span> {m.a}
                                    </div>
                                  </div>
                                  <span className="rounded border border-white/10 bg-[#121824] px-2 py-0.5 font-mono font-bold text-amber-300 tabular-nums shrink-0">
                                    {m.sc}
                                  </span>
                                </button>
                              ))}
                            </div>
                          </div>
                        );
                      }
                      if (upcoming) {
                        const list = friendlyKeyOnly ? upcoming.filter((f) => f.isKeyFriendly) : upcoming;
                        if (!list.length) return null;
                        return (
                          <div key={`fr_up_${wk}`} className="space-y-2">
                            <div className="text-xs font-semibold text-sky-300">
                              Week {wk} Scheduled Fixtures ({list.length})
                            </div>
                            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-3">
                              {list.map((f, idx) => (
                                <div
                                  key={`fr_f_${wk}_${idx}`}
                                  className={`flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs ${
                                    f.isKeyFriendly
                                      ? 'border-amber-400/30 bg-amber-400/[0.04]'
                                      : 'border-white/10 bg-[#0B0F17]/60'
                                  }`}
                                >
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-1 text-[10px] text-slate-400">
                                      {f.isKeyFriendly && (
                                        <span className="font-mono font-semibold text-amber-300">★ KEY</span>
                                      )}
                                      {f.isDerby && (
                                        <span className="font-mono text-rose-300">DERBY</span>
                                      )}
                                      <span>{f.friendlyLabel || `${f.homeLeague} vs ${f.awayLeague}`}</span>
                                    </div>
                                    <div className="mt-0.5 truncate text-slate-200">
                                      {f.home} <span className="text-slate-500">vs</span> {f.away}
                                    </div>
                                  </div>
                                  <span className="font-mono text-[10px] text-slate-500 shrink-0">
                                    Wk {wk}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      }
                      return null;
                    })}
                </div>
              </section>
            </>
          )}
        </div>
      )}

      {/* TAB 1: DOMESTIC LEAGUES */}
      {compTab === 'leagues' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {hasTier2 && (
              <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#121824] p-1 text-xs">
                {(
                  [
                    ['1', 'Tier 1 Top Flights'],
                    ['2', 'Tier 2 Divisions'],
                    ['ALL', 'All Divisions'],
                  ] as const
                ).map(([tk, lbl]) => (
                  <button
                    key={tk}
                    type="button"
                    onClick={() => {
                      setLeagueTierTab(tk);
                      setSelectedWeek(1);
                    }}
                    className={`rounded-md px-3 py-1 font-medium whitespace-nowrap transition-colors ${
                      leagueTierTab === tk
                        ? 'bg-amber-400 text-[#0B0F17] font-semibold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1.5">
              {visibleLeagueCodes.map((lg) => (
                <button
                  key={lg}
                  type="button"
                  onClick={() => {
                    setSelectedLeague(lg);
                    setSelectedWeek(1);
                  }}
                  className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    activeLg === lg
                      ? 'bg-white/15 text-amber-400 border border-amber-400/40'
                      : 'border border-white/10 bg-[#121824] text-slate-300 hover:text-white'
                  }`}
                >
                  <span className="font-mono font-semibold">{lg}</span> · {digest.standings[lg].name}
                </button>
              ))}
            </div>
          </div>

          {digest.promotionsRelegations && Object.keys(digest.promotionsRelegations).length > 0 && (
            (() => {
              const pairKey = activeLgTier === 1 ? activeLg : activePairedLg || activeLg;
              const exchange =
                digest.promotionsRelegations?.[pairKey] ||
                Object.values(digest.promotionsRelegations || {}).find(
                  (ex) => ex.tier1 === activeLg || ex.tier2 === activeLg
                );
              if (!exchange) return null;
              return (
                <div className="rounded-lg border border-white/10 bg-[#121824] px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-3">
                  <div className="inline-flex items-center gap-1.5 font-semibold text-slate-200">
                    <span>End-of-Season Exchange ({exchange.tier1}</span>
                    <StudioIcon name="exchange" size="xs" alt="Exchange" />
                    <span>{exchange.tier2})</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
                    <div>
                      <span className="text-emerald-400 font-medium">↑ Promoted: </span>
                      {exchange.promoted.map((item, idx) => (
                        <span key={item.club}>
                          {idx > 0 && ', '}
                          <button
                            type="button"
                            onClick={() => onInspect({ kind: 'club', name: item.club, league: exchange.tier2 })}
                            className="text-slate-100 hover:text-amber-400 hover:underline"
                          >
                            {item.club}
                          </button>
                          <span className="ml-1 font-mono text-[10px] text-slate-500">
                            (#{item.pos}, {item.pts}pt)
                          </span>
                        </span>
                      ))}
                    </div>
                    <div>
                      <span className="text-rose-400 font-medium">↓ Relegated: </span>
                      {exchange.relegated.map((item, idx) => (
                        <span key={item.club}>
                          {idx > 0 && ', '}
                          <button
                            type="button"
                            onClick={() => onInspect({ kind: 'club', name: item.club, league: exchange.tier1 })}
                            className="text-slate-100 hover:text-amber-400 hover:underline"
                          >
                            {item.club}
                          </button>
                          <span className="ml-1 font-mono text-[10px] text-slate-500">
                            (#{item.pos}, {item.pts}pt)
                          </span>
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })()
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
            {/* Standings Table (7 cols) */}
            <section className="lg:col-span-7 overflow-hidden rounded-lg border border-white/10 bg-[#121824]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-100 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onInspect({ kind: 'league', code: activeLg })}
                      className="hover:text-amber-400 hover:underline text-left"
                    >
                      [{activeLg}] {leagueStanding?.name} Standings
                    </button>
                    <span
                      className={`font-mono text-[11px] font-semibold ${
                        activeLgTier === 1 ? 'text-amber-300' : 'text-sky-300'
                      }`}
                    >
                      Tier {activeLgTier}
                    </span>
                    {getLeagueNationName(activeLg) && (
                      <button
                        type="button"
                        onClick={() =>
                          onInspect({ kind: 'nation', name: getLeagueNationName(activeLg)! })
                        }
                        className="inline-flex items-center gap-1.5 text-xs font-normal text-emerald-400 hover:underline"
                      >
                        <NationFlag nation={getLeagueNationName(activeLg)!} leagueHint={activeLg} size="xs" />
                        <span>{getLeagueNationName(activeLg)}</span>
                      </button>
                    )}
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    {activeLgTier === 1
                      ? 'Top 2 qualify for Champions Cup · Bottom 3 relegated to Tier 2'
                      : 'Top 3 promoted to Tier 1 · Top 2 qualify for 2nd Champions Cup'}{' '}
                    · Pred = pre-season rank
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {activePairedLg && digest.standings[activePairedLg] && (
                    <button
                      type="button"
                      onClick={() => {
                        setLeagueTierTab(activeLgTier === 1 ? '2' : '1');
                        setSelectedLeague(activePairedLg);
                        setSelectedWeek(1);
                      }}
                      className="text-xs font-mono text-slate-400 hover:text-amber-300 hover:underline whitespace-nowrap"
                    >
                      {activeLgTier === 1 ? `Feeder: ${activePairedLg}` : `Top Flight: ${activePairedLg}`}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onInspect({ kind: 'league', code: activeLg })}
                    className="text-xs font-medium text-sky-400 hover:underline whitespace-nowrap"
                  >
                    Open League Profile →
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 bg-white/[0.02] text-slate-400">
                      <th className="px-3 py-2.5 font-medium">Pos</th>
                      <th className="px-3 py-2.5 font-medium">Club</th>
                      <th className="px-2 py-2.5 text-right font-medium">Pred</th>
                      <th className="px-2 py-2.5 text-right font-medium">P</th>
                      <th className="px-2 py-2.5 text-right font-medium">W</th>
                      <th className="px-2 py-2.5 text-right font-medium">D</th>
                      <th className="px-2 py-2.5 text-right font-medium">L</th>
                      <th className="px-2 py-2.5 text-right font-medium">GF</th>
                      <th className="px-2 py-2.5 text-right font-medium">GA</th>
                      <th className="px-2 py-2.5 text-right font-medium">GD</th>
                      <th className="px-3 py-2.5 text-right font-medium">Pts</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {(leagueStanding?.table || []).map((row, _, arr) => {
                      const gd = row.GF - row.GA;
                      const pred = digest.preSeasonPredictions[activeLg]?.[row.club];
                      const delta = pred ? pred - row.pos : 0;
                      const isChamp = row.pos === 1 && row.P > 0;
                      const promoSpots = state.players?.[activeLg]?.promotion_spots ?? 3;
                      const relSpots = state.players?.[activeLg]?.relegation_spots ?? 3;
                      const isQ = row.pos <= 2 && row.P > 0;
                      const isPromoted = activeLgTier === 2 && row.pos <= promoSpots && row.P > 0;
                      const isRelegated =
                        activeLgTier === 1 &&
                        hasTier2 &&
                        arr.length >= relSpots + 2 &&
                        row.pos > arr.length - relSpots &&
                        row.P > 0;
                      return (
                        <tr
                          key={row.club}
                          onClick={() => onInspect({ kind: 'club', name: row.club, league: activeLg })}
                          className="cursor-pointer hover:bg-white/[0.04] transition-colors"
                        >
                          <td className="px-3 py-2 font-mono tabular-nums">
                            <span
                              className={
                                isChamp
                                  ? 'font-bold text-amber-400'
                                  : isPromoted
                                  ? 'font-semibold text-emerald-400'
                                  : isQ
                                  ? 'font-semibold text-sky-400'
                                  : isRelegated
                                  ? 'font-semibold text-rose-400'
                                  : 'text-slate-400'
                              }
                            >
                              {row.pos}
                            </span>
                          </td>
                          <td className="px-3 py-2 font-medium text-slate-100">
                            {row.club}
                            {activeLgTier === 1 ? (
                              <>
                                {isChamp && (
                                  <span className="ml-2 text-[11px] font-normal text-amber-400">
                                    Champion
                                  </span>
                                )}
                                {!isChamp && isQ && (
                                  <span className="ml-2 text-[11px] font-normal text-sky-400">
                                    ChCup
                                  </span>
                                )}
                                {isRelegated && (
                                  <span className="ml-2 text-[11px] font-normal text-rose-400">
                                    Relegated ↓
                                  </span>
                                )}
                              </>
                            ) : (
                              <>
                                {isChamp && (
                                  <span className="ml-2 text-[11px] font-normal text-amber-400">
                                    Champion ↑ · 2nd CC
                                  </span>
                                )}
                                {!isChamp && isPromoted && (
                                  <span className="ml-2 text-[11px] font-normal text-emerald-400">
                                    Promoted ↑{row.pos <= 2 ? ' · 2nd CC' : ''}
                                  </span>
                                )}
                              </>
                            )}
                          </td>
                          <td className="px-2 py-2 text-right font-mono text-[11px] tabular-nums text-slate-400">
                            {pred ?? '—'}
                            {pred && row.P > 0 && delta !== 0 && (
                              <span className={`ml-1 ${delta > 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                                ({delta > 0 ? `+${delta}` : delta})
                              </span>
                            )}
                          </td>
                          <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-300">{row.P}</td>
                          <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-300">{row.W}</td>
                          <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-400">{row.D}</td>
                          <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-400">{row.L}</td>
                          <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-300">{row.GF}</td>
                          <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-400">{row.GA}</td>
                          <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-300">
                            {gd > 0 ? `+${gd}` : gd}
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-bold tabular-nums text-slate-100">
                            {row.Pts}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Matchweek Browser (5 cols) */}
            <section className="lg:col-span-5 rounded-lg border border-white/10 bg-[#121824] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-100">
                    {matchweekViewMode === 'derbies' ? 'League Derbies' : 'Matchweek Results'}
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    Click any match for events, xG, and player ratings
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center rounded border border-white/10 bg-[#0B0F17] p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setMatchweekViewMode('week')}
                      className={`rounded px-2 py-0.5 whitespace-nowrap shrink-0 ${
                        matchweekViewMode === 'week'
                          ? 'bg-amber-400 text-[#0B0F17] font-semibold'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      By Week
                    </button>
                    <button
                      type="button"
                      onClick={() => setMatchweekViewMode('derbies')}
                      className={`rounded px-2 py-0.5 whitespace-nowrap shrink-0 ${
                        matchweekViewMode === 'derbies'
                          ? 'bg-amber-400 text-[#0B0F17] font-semibold'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Derbies ({leagueDerbies.length})
                    </button>
                  </div>

                  {matchweekViewMode === 'week' && totalScheduledMws > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={safeWeek <= 1}
                        onClick={() => setSelectedWeek((w) => Math.max(1, w - 1))}
                        className="rounded border border-white/10 px-2 py-1 text-xs text-slate-300 hover:bg-white/[0.06] disabled:opacity-40 whitespace-nowrap shrink-0"
                      >
                        Prev
                      </button>
                      <select
                        value={safeWeek}
                        onChange={(e) => setSelectedWeek(Number(e.target.value))}
                        aria-label="Select matchweek"
                        className="rounded border border-white/10 bg-[#0B0F17] px-2 py-1 font-mono text-xs text-amber-400 tabular-nums focus:outline-none"
                      >
                        {Array.from({ length: totalScheduledMws }, (_, idx) => {
                          const mwNum = idx + 1;
                          const isPlayed = idx < leagueWeeks.length && (leagueWeeks[idx]?.length || 0) > 0;
                          const calWk = mwToCalWeek[mwNum];
                          return (
                            <option key={mwNum} value={mwNum}>
                              MW {mwNum} · {isPlayed ? 'Played' : 'Upcoming'}
                              {calWk ? ` (Wk ${calWk})` : ''}
                            </option>
                          );
                        })}
                      </select>
                      <button
                        type="button"
                        disabled={safeWeek >= totalScheduledMws}
                        onClick={() => setSelectedWeek((w) => Math.min(totalScheduledMws, w + 1))}
                        className="rounded border border-white/10 px-2 py-1 text-xs text-slate-300 hover:bg-white/[0.06] disabled:opacity-40 whitespace-nowrap shrink-0"
                      >
                        Next
                      </button>
                      {leagueWeeks.length < totalScheduledMws && (
                        <button
                          type="button"
                          onClick={() => setSelectedWeek(leagueWeeks.length + 1)}
                          className="rounded border border-sky-400/35 bg-sky-400/10 px-2 py-1 text-xs font-medium text-sky-300 hover:bg-sky-400/20 whitespace-nowrap shrink-0"
                        >
                          Next Up (MW {leagueWeeks.length + 1})
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {matchweekViewMode === 'derbies' ? (
                leagueDerbies.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-500">
                    No derby fixtures recorded in {activeLg} this season.
                  </div>
                ) : (
                  <div className="mt-3 max-h-[540px] overflow-y-auto divide-y divide-white/5 pr-1">
                    {leagueDerbies.map((d, idx) => (
                      <button
                        key={`derby-${d.week}-${d.match.h}-${d.match.a}-${idx}`}
                        type="button"
                        onClick={() =>
                          onInspect({
                            kind: 'match',
                            match: d.match,
                            title: `${activeLg} · MW ${d.week}${d.match.rivalryLabel ? ` · ${d.match.rivalryLabel}` : ''}`,
                            subtitle: d.match.motm ? `MOTM: ${d.match.motm}` : undefined,
                          })
                        }
                        className="flex w-full items-center justify-between gap-2 py-2.5 px-2 text-left text-xs hover:bg-white/[0.04] rounded transition-colors"
                      >
                        <div className="shrink-0 w-28">
                          <div className="font-mono text-[10px] font-semibold text-amber-400">
                            {formatWeekTag(d.match, { competition: activeLg, mwIndex: d.week - 1, leagueMwWeekMap: mwToCalWeek })} · MW {d.week}
                          </div>
                          {d.match.rivalryLabel && (
                            <div className="text-[10px] text-slate-500 truncate">{d.match.rivalryLabel}</div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1 text-right truncate font-medium text-slate-200">
                          {d.match.h}
                        </div>
                        <div className="mx-1 rounded bg-[#0B0F17] border border-amber-400/25 px-2 py-0.5 font-mono font-bold text-amber-400 tabular-nums shrink-0">
                          {d.match.sc}
                        </div>
                        <div className="min-w-0 flex-1 truncate font-medium text-slate-200">
                          {d.match.a}
                        </div>
                      </button>
                    ))}
                  </div>
                )
              ) : weekMatches.length === 0 ? (
                scheduledUpcomingFixtures.length > 0 ? (
                  <div className="mt-3 space-y-2">
                    <div className="flex items-center justify-between rounded border border-sky-400/20 bg-sky-500/[0.06] px-3 py-2 text-xs text-sky-200">
                      <span>
                        Upcoming Schedule · <span className="font-mono font-semibold">MW {safeWeek}</span>
                      </span>
                      <span className="font-mono text-[11px] text-sky-300">
                        {calWeekLabel ? `Calendar Week ${calWeekLabel}` : 'Scheduled'}
                      </span>
                    </div>
                    <div className="divide-y divide-white/5">
                      {scheduledUpcomingFixtures.map(([home, away], idx) => (
                        <div
                          key={`sched-${safeWeek}-${home}-${away}-${idx}`}
                          className="flex items-center justify-between gap-2 py-2.5 px-2 text-xs"
                        >
                          <button
                            type="button"
                            onClick={() => onInspect({ kind: 'club', name: home, league: activeLg })}
                            className="min-w-0 flex-1 text-right truncate font-medium text-slate-200 hover:text-amber-400 hover:underline"
                          >
                            {home}
                          </button>
                          <span className="mx-2 rounded border border-white/10 bg-[#0B0F17] px-2.5 py-0.5 font-mono text-[11px] text-slate-400 shrink-0">
                            vs
                          </span>
                          <button
                            type="button"
                            onClick={() => onInspect({ kind: 'club', name: away, league: activeLg })}
                            className="min-w-0 flex-1 text-left truncate font-medium text-slate-200 hover:text-amber-400 hover:underline"
                          >
                            {away}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="py-10 text-center text-xs text-slate-500">
                    No matchweek fixtures recorded for this season yet.
                  </div>
                )
              ) : (
                <div className="mt-3 divide-y divide-white/5">
                  {weekMatches.map((m, idx) => (
                    <button
                      key={`${m.h}_${m.a}_${idx}`}
                      type="button"
                      onClick={() =>
                        onInspect({
                          kind: 'match',
                          match: m,
                          title: `${activeLg} · Matchweek ${safeWeek}${m.isDerby && m.rivalryLabel ? ` · ${m.rivalryLabel}` : ''}`,
                          subtitle: m.motm ? `MOTM: ${m.motm}` : undefined,
                        })
                      }
                      className="flex w-full items-center justify-between gap-2 py-2.5 px-2 text-left text-xs hover:bg-white/[0.04] rounded transition-colors"
                    >
                      <span className="shrink-0 rounded border border-white/10 bg-[#0B0F17] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-300 tabular-nums">
                        {formatWeekTag(m, { competition: activeLg, mwIndex: safeWeek - 1, leagueMwWeekMap: mwToCalWeek })}
                      </span>
                      <div className="min-w-0 flex-1 text-right truncate font-medium text-slate-200">
                        {m.isDerby && (
                          <span
                            className="mr-1.5 font-mono text-[10px] font-semibold text-amber-400"
                            title={m.rivalryLabel || 'Derby'}
                          >
                            Derby
                          </span>
                        )}
                        {m.h}
                      </div>
                      <div className="mx-2 rounded bg-[#0B0F17] border border-white/10 px-2.5 py-1 font-mono font-bold text-amber-400 tabular-nums shrink-0">
                        {m.sc}
                      </div>
                      <div className="min-w-0 flex-1 truncate font-medium text-slate-200">
                        {m.a}
                      </div>
                      <div className="hidden sm:block shrink-0 font-mono text-[11px] text-slate-500 tabular-nums">
                        {m.xg[0].toFixed(1)}–{m.xg[1].toFixed(1)} xG
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* League Past Winners Archive */}
          <section className="rounded-lg border border-white/10 bg-[#121824] p-5">
            <h2 className="font-display text-base font-semibold text-slate-100">
              [{activeLg}] {leagueStanding?.name} — Past Winners Archive ({leaguePastWinners.length})
            </h2>
            {leaguePastWinners.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">
                No historical champions recorded for {activeLg} yet. Simulate seasons to populate this archive.
              </p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-slate-400">
                      <th className="py-2 pr-3 font-medium">Season</th>
                      <th className="py-2 pr-3 font-medium">Champion</th>
                      <th className="py-2 pr-3 font-medium">Golden Boot</th>
                      <th className="py-2 pr-3 font-medium">Playmaker</th>
                      <th className="py-2 font-medium">Player of Season</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {leaguePastWinners.map((row) => (
                      <tr key={row.year} className="hover:bg-white/[0.03]">
                        <td className="py-2 pr-3 font-mono font-bold tabular-nums text-amber-400">
                          {row.year}
                        </td>
                        <td className="py-2 pr-3">
                          <button
                            type="button"
                            onClick={() => onInspect({ kind: 'club', name: row.champion, league: activeLg })}
                            className="font-semibold text-slate-100 hover:text-amber-400 hover:underline"
                          >
                            {row.champion}
                          </button>
                        </td>
                        <td className="py-2 pr-3 text-slate-300">
                          {row.awards?.golden_boot ? (
                            <button
                              type="button"
                              onClick={() =>
                                onInspect({
                                  kind: 'player',
                                  name: row.awards!.golden_boot.name,
                                  club: row.awards!.golden_boot.club,
                                  league: activeLg,
                                })
                              }
                              className="hover:text-amber-400 hover:underline"
                            >
                              {row.awards.golden_boot.name} ({row.awards.golden_boot.g}G)
                            </button>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="py-2 pr-3 text-slate-300">
                          {row.awards?.playmaker ? (
                            <button
                              type="button"
                              onClick={() =>
                                onInspect({
                                  kind: 'player',
                                  name: row.awards!.playmaker.name,
                                  club: row.awards!.playmaker.club,
                                  league: activeLg,
                                })
                              }
                              className="hover:text-amber-400 hover:underline"
                            >
                              {row.awards.playmaker.name} ({row.awards.playmaker.a}A)
                            </button>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="py-2 text-emerald-400">
                          {row.awards?.player_of_season ? (
                            <button
                              type="button"
                              onClick={() =>
                                onInspect({
                                  kind: 'player',
                                  name: row.awards!.player_of_season.name,
                                  club: row.awards!.player_of_season.club,
                                  league: activeLg,
                                })
                              }
                              className="hover:underline"
                            >
                              {row.awards.player_of_season.name} ({row.awards.player_of_season.r.toFixed(2)})
                            </button>
                          ) : (
                            '—'
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 1B: NATIONAL DOMESTIC CUPS */}
      {compTab === 'domestic_cups' && (
        <div className="space-y-6">
          {domesticCupKeys.length === 0 ? (
            <div className="rounded-lg border border-white/10 bg-[#121824] p-8 text-center text-xs text-slate-400">
              No domestic cup pyramids detected yet.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-1.5">
                {domesticCupKeys.map((cupKey) => {
                  const cfg =
                    domesticCupGroups[cupKey]?.config ||
                    getDomesticCupConfig(cupKey, state.players?.[cupKey]);
                  const dData =
                    matchesDb?.domestic_cups?.[cupKey] ||
                    Object.values(matchesDb?.domestic_cups || {}).find((dc) => dc.tier1Code === cupKey);
                  const aw =
                    digest.domesticCupAwards?.[cupKey] ||
                    Object.values(digest.domesticCupAwards || {}).find((dc) => dc.tier1Code === cupKey);
                  const label = dData?.shortName || aw?.shortName || cfg.shortName;
                  const color = dData?.color || cfg.color || '#F59E0B';
                  const country = dData?.country || aw?.country || cfg.country;
                  return (
                    <button
                      key={cupKey}
                      type="button"
                      onClick={() => setSelectedDomesticCup(cupKey)}
                      className={`inline-flex items-center gap-2 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        activeDomesticCupKey === cupKey
                          ? 'bg-white/15 text-amber-400 border border-amber-400/40'
                          : 'border border-white/10 bg-[#121824] text-slate-300 hover:text-white'
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: color }}
                        aria-hidden="true"
                      />
                      <span className="font-mono font-semibold">{cupKey}</span>
                      <span>· {label}</span>
                      <span className="text-[10px] text-slate-500">({country})</span>
                    </button>
                  );
                })}
              </div>

              {/* Rulebook & Cup Profile Banner */}
              <div className="rounded-lg border border-white/10 bg-[#121824] p-5 flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1.5 max-w-3xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="h-3 w-3 rounded-sm shrink-0"
                      style={{ backgroundColor: activeDomesticConfig.color }}
                      aria-hidden="true"
                    />
                    <h2 className="font-display text-lg font-bold text-slate-100">
                      {activeDomesticConfig.name}
                    </h2>
                    <span className="rounded border border-amber-400/35 bg-amber-400/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-300">
                      {activeDomesticConfig.tier1Code} + {activeDomesticConfig.tier2Code || 'All Tiers'}
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-sky-300">
                    {activeDomesticConfig.rulesHeadline}
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    {activeDomesticConfig.ruleSummary}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-mono text-slate-300">
                    <span>Winner Prize: ${activeDomesticConfig.winnerPrizeM.toFixed(1)}M</span>
                    <span className="text-slate-600">·</span>
                    <span>Runner-up: ${activeDomesticConfig.runnerUpPrizeM.toFixed(1)}M</span>
                    {activeDomesticConfig.hasPreliminaryRound && (
                      <>
                        <span className="text-slate-600">·</span>
                        <span className="text-emerald-300">T2 Preliminary Round</span>
                      </>
                    )}
                    {activeDomesticConfig.twoLeggedSemis && (
                      <>
                        <span className="text-slate-600">·</span>
                        <span className="text-sky-300">2-Legged Semis</span>
                      </>
                    )}
                    {activeDomesticConfig.lowerTierHomeAdvantage && (
                      <>
                        <span className="text-slate-600">·</span>
                        <span className="text-amber-300">Lower-Tier Home Priority</span>
                      </>
                    )}
                    {activeDomesticConfig.straightToPensEarly && (
                      <>
                        <span className="text-slate-600">·</span>
                        <span className="text-violet-300">Early Rounds Straight to Pens</span>
                      </>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onInspect({ kind: 'competition', compType: 'domestic_cup', id: activeDomesticCupKey })
                  }
                  className="rounded-md border border-amber-400/40 bg-amber-400/10 px-3.5 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-400/20 whitespace-nowrap"
                >
                  Open Cup Profile →
                </button>
              </div>

              {/* Podium + Awards */}
              {(() => {
                const champ = activeDomesticData?.champion || activeDomesticAward?.champion;
                const runner = activeDomesticData?.runner_up || activeDomesticAward?.runner_up;
                const gb = activeDomesticData?.golden_boot || activeDomesticAward?.golden_boot;
                const mvp = activeDomesticData?.mvp || activeDomesticAward?.mvp;
                const gg = activeDomesticData?.golden_glove || activeDomesticAward?.golden_glove;
                const isSettled = Boolean(champ && champ !== 'TBD');
                return (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                    <div className="rounded-lg border border-amber-400/30 bg-[#121824] p-5">
                      <div className="text-xs text-amber-400">
                        {isSettled ? `${activeDomesticConfig.shortName} Champion (${digest.year})` : `${activeDomesticConfig.shortName} Status`}
                      </div>
                      {isSettled ? (
                        <>
                          <button
                            type="button"
                            onClick={() => onInspect({ kind: 'club', name: champ! })}
                            className="mt-1.5 font-display text-xl font-bold text-slate-100 hover:text-amber-400 text-left"
                          >
                            {champ}
                          </button>
                          {runner && (
                            <div className="mt-1 text-xs text-slate-400">
                              Runner-up:{' '}
                              <button
                                type="button"
                                onClick={() => onInspect({ kind: 'club', name: runner })}
                                className="hover:text-amber-400 hover:underline"
                              >
                                {runner}
                              </button>
                            </div>
                          )}
                        </>
                      ) : (
                        <>
                          <div className="mt-1.5 font-display text-xl font-bold text-slate-200">
                            {activeDomesticData ? 'In Progress' : 'Scheduled'}
                          </div>
                          <div className="mt-1 text-xs text-slate-400">
                            Final scheduled Week 42 · All {activeDomesticGroup?.allClubs?.length || 32} T1+T2 clubs
                          </div>
                        </>
                      )}
                    </div>

                    {gb && (
                      <div className="rounded-lg border border-white/10 bg-[#121824] p-5">
                        <div className="text-xs text-slate-400">Cup Golden Boot</div>
                        <button
                          type="button"
                          onClick={() => onInspect({ kind: 'player', name: gb.name, club: gb.club })}
                          className="mt-1.5 font-display text-base font-bold text-slate-100 hover:text-amber-400 text-left"
                        >
                          {gb.name}
                        </button>
                        <div className="mt-1 text-xs text-slate-400 tabular-nums">
                          {gb.club} · {gb.g} goals
                        </div>
                      </div>
                    )}

                    {mvp && (
                      <div className="rounded-lg border border-white/10 bg-[#121824] p-5">
                        <div className="text-xs text-slate-400">Cup MVP</div>
                        <button
                          type="button"
                          onClick={() => onInspect({ kind: 'player', name: mvp.name, club: mvp.club })}
                          className="mt-1.5 font-display text-base font-bold text-slate-100 hover:text-amber-400 text-left"
                        >
                          {mvp.name}
                        </button>
                        <div className="mt-1 text-xs text-slate-400 tabular-nums">
                          {mvp.club} · {mvp.r.toFixed(2)} avg
                        </div>
                      </div>
                    )}

                    {gg && (
                      <div className="rounded-lg border border-white/10 bg-[#121824] p-5">
                        <div className="text-xs text-slate-400">Golden Glove</div>
                        <button
                          type="button"
                          onClick={() => onInspect({ kind: 'player', name: gg.name, club: gg.club })}
                          className="mt-1.5 font-display text-base font-bold text-slate-100 hover:text-amber-400 text-left"
                        >
                          {gg.name}
                        </button>
                        <div className="mt-1 text-xs text-slate-400 tabular-nums">
                          {gg.club} · {gg.cs} clean sheets
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Giant-Killings Showcase */}
              {activeDomesticData?.giant_killings && activeDomesticData.giant_killings.length > 0 && (
                <section className="rounded-lg border border-emerald-400/25 bg-emerald-500/[0.05] p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-sm font-semibold text-emerald-300">
                      Giant-Killings &amp; Tier 2 Upsets ({activeDomesticData.giant_killings.length})
                    </h3>
                    <span className="text-[11px] text-slate-400">Lower-tier clubs knocking out Tier 1 opponents</span>
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 text-xs">
                    {activeDomesticData.giant_killings.map((gk, idx) => (
                      <div
                        key={`${gk.winner}-${gk.loser}-${idx}`}
                        className="rounded border border-emerald-400/25 bg-[#0B0F17]/80 px-3.5 py-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => onInspect({ kind: 'club', name: gk.winner })}
                            className="font-semibold text-emerald-300 hover:underline truncate block"
                          >
                            {gk.winner} (T2)
                          </button>
                          <div className="text-[11px] text-slate-400 truncate">
                            beat{' '}
                            <button
                              type="button"
                              onClick={() => onInspect({ kind: 'club', name: gk.loser })}
                              className="text-slate-200 hover:underline"
                            >
                              {gk.loser}
                            </button>{' '}
                            ({gk.round})
                          </div>
                        </div>
                        <span className="font-mono font-bold text-amber-300 tabular-nums shrink-0">
                          {gk.score}
                          {gk.pens ? ` (${gk.pens}p)` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Knockout Rounds */}
              {activeDomesticData && Object.keys(activeDomesticData.rounds || {}).length > 0 ? (
                <section className="rounded-lg border border-white/10 bg-[#121824] p-5 space-y-5">
                  <h2 className="font-display text-base font-semibold text-slate-100">
                    {activeDomesticConfig.name} — Rounds &amp; Bracket
                  </h2>
                  {Object.entries(activeDomesticData.rounds).map(([roundName, matches]) => (
                    <div key={roundName} className="space-y-2">
                      <div className="text-xs font-semibold text-amber-400">{roundName}</div>
                      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                        {(matches || []).map((m, idx) => (
                          <div
                            key={`${roundName}_${idx}`}
                            role="button"
                            tabIndex={0}
                            onClick={() =>
                              onInspect({
                                kind: 'match',
                                match: knockoutToMatchResult(m),
                                title: `${activeDomesticConfig.shortName} · ${roundName}`,
                                subtitle: m.motm ? `MOTM: ${m.motm}` : undefined,
                              })
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                onInspect({
                                  kind: 'match',
                                  match: knockoutToMatchResult(m),
                                  title: `${activeDomesticConfig.shortName} · ${roundName}`,
                                  subtitle: m.motm ? `MOTM: ${m.motm}` : undefined,
                                });
                              }
                            }}
                            className="cursor-pointer rounded-md border border-white/10 bg-[#0B0F17]/80 p-3.5 text-xs transition-colors hover:border-amber-400/40"
                          >
                            <div className="flex items-center justify-between gap-2 font-semibold text-slate-100">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onInspect({ kind: 'club', name: m.home });
                                }}
                                className={`truncate hover:underline ${m.winner === m.home ? 'text-amber-400' : ''}`}
                              >
                                {m.home}
                              </button>
                              <span className="rounded border border-white/15 bg-[#121824] px-2 py-0.5 font-mono tabular-nums text-amber-400 shrink-0">
                                {m.score}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onInspect({ kind: 'club', name: m.away });
                                }}
                                className={`truncate text-right hover:underline ${m.winner === m.away ? 'text-amber-400' : ''}`}
                              >
                                {m.away}
                              </button>
                            </div>
                            <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-400">
                              <span className="truncate">
                                {roundName.includes('Leg 1')
                                  ? '1st Leg'
                                  : m.winner
                                  ? roundName.includes('Leg 2')
                                    ? `Adv (Agg): ${m.winner}`
                                    : roundName === 'FINAL'
                                    ? `Champion: ${m.winner}`
                                    : `Adv: ${m.winner}`
                                  : 'Drawn'}
                                {m.pens ? ` (${m.pens.H}-${m.pens.A}p)` : m.et ? ' (AET)' : ''}
                                {m.motm ? ` · MOTM: ${m.motm}` : ''}
                              </span>
                              <span className="font-mono text-[10px] text-amber-300/90 shrink-0">
                                {formatWeekTag(m, { competition: activeDomesticConfig.shortName, stage: roundName })}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </section>
              ) : (
                <div className="rounded-lg border border-white/10 bg-[#121824] p-6 text-center text-xs text-slate-400">
                  No rounds played yet for {activeDomesticConfig.name} in Season {digest.year}. Advance past Week 7/10 or simulate the season to populate ties.
                </div>
              )}

              {/* Past Winners Archive */}
              <section className="rounded-lg border border-white/10 bg-[#121824] p-5">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h3 className="font-display text-sm font-semibold text-slate-100">
                    {activeDomesticConfig.name} — Past Winners ({domesticCupPastWinners.length})
                  </h3>
                </div>
                {domesticCupPastWinners.length === 0 ? (
                  <p className="text-xs text-slate-500">No historical editions recorded yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-white/10 text-slate-400">
                          <th className="py-2 pr-3">Season</th>
                          <th className="py-2 pr-3">Champion</th>
                          <th className="py-2">Runner-up</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {domesticCupPastWinners.map((row) => (
                          <tr key={row.year} className="hover:bg-white/[0.03]">
                            <td className="py-2 pr-3 font-mono font-bold text-amber-400">{row.year}</td>
                            <td className="py-2 pr-3 font-semibold text-slate-100">
                              <button
                                type="button"
                                onClick={() => onInspect({ kind: 'club', name: row.champion })}
                                className="hover:text-amber-400 hover:underline"
                              >
                                {row.champion}
                              </button>
                            </td>
                            <td className="py-2 text-slate-300">
                              {row.runnerUp ? (
                                <button
                                  type="button"
                                  onClick={() => onInspect({ kind: 'club', name: row.runnerUp! })}
                                  className="hover:text-amber-400 hover:underline"
                                >
                                  {row.runnerUp}
                                </button>
                              ) : (
                                '—'
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      )}

      {/* TAB 2: CHAMPIONS CUP */}
      {compTab === 'champions' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#121824] px-5 py-3">
            <div className="text-xs text-slate-300">
              <strong className="text-amber-300">Champions Cup</strong> · Top 2 from every Tier 1 division · 4 groups of 3 → Semi-Finals → Week 41 Final
            </div>
            <button
              type="button"
              onClick={() => onInspect({ kind: 'competition', compType: 'champions_cup' })}
              className="rounded border border-amber-400/40 bg-amber-400/10 px-3 py-1 text-xs font-semibold text-amber-300 hover:bg-amber-400/20"
            >
              Competition Profile →
            </button>
          </div>
          {!chCup ? (
            <div className="rounded-lg border border-white/10 bg-[#121824] p-8 text-center text-xs text-slate-400">
              Champions Cup data is not available for Season {digest.year}. Simulate a season or attach{' '}
              <code className="font-mono text-slate-200">db_matches_{digest.year}.json</code>.
            </div>
          ) : (
            <>
              {/* Podium + Awards */}
              {(() => {
                const isCcSettled = Boolean(chCup.champion && chCup.champion !== 'TBD');
                return (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                    <div className="rounded-lg border border-amber-400/30 bg-[#121824] p-5">
                      <div className="text-xs text-amber-400">
                        {isCcSettled ? 'Champions Cup Winner' : 'Champions Cup Status'}
                      </div>
                      {isCcSettled ? (
                        <>
                          <button
                            type="button"
                            onClick={() => onInspect({ kind: 'club', name: chCup.champion })}
                            className="mt-1.5 font-display text-xl font-bold text-slate-100 hover:text-amber-400 text-left"
                          >
                            {chCup.champion}
                          </button>
                          <div className="mt-1 text-xs text-slate-400">
                            Runner-up: {chCup.runner_up}
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="mt-1.5 font-display text-xl font-bold text-slate-200">
                            In Progress
                          </div>
                          <div className="mt-1 text-xs text-slate-400">
                            Final scheduled Week 41 (after Domestic Finale)
                          </div>
                        </>
                      )}
                    </div>

                    {digest.championsAwards?.golden_boot && (
                      <div className="rounded-lg border border-white/10 bg-[#121824] p-5">
                        <div className="text-xs text-slate-400">
                          {isCcSettled ? 'Golden Boot' : 'Leader · Golden Boot'}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onInspect({
                              kind: 'player',
                              name: digest.championsAwards!.golden_boot.name,
                              club: digest.championsAwards!.golden_boot.club,
                            })
                          }
                          className="mt-1.5 font-display text-base font-bold text-slate-100 hover:text-amber-400 text-left"
                        >
                          {digest.championsAwards.golden_boot.name}
                        </button>
                        <div className="mt-1 text-xs text-slate-400 tabular-nums">
                          {digest.championsAwards.golden_boot.club} · {digest.championsAwards.golden_boot.g} goals
                        </div>
                      </div>
                    )}

                    {digest.championsAwards?.mvp && (
                      <div className="rounded-lg border border-white/10 bg-[#121824] p-5">
                        <div className="text-xs text-slate-400">
                          {isCcSettled ? 'Tournament MVP' : 'Leader · Tournament MVP'}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onInspect({
                              kind: 'player',
                              name: digest.championsAwards!.mvp!.name,
                              club: digest.championsAwards!.mvp!.club,
                            })
                          }
                          className="mt-1.5 font-display text-base font-bold text-slate-100 hover:text-amber-400 text-left"
                        >
                          {digest.championsAwards.mvp.name}
                        </button>
                        <div className="mt-1 text-xs text-slate-400 tabular-nums">
                          {digest.championsAwards.mvp.club} · {digest.championsAwards.mvp.r} avg rating
                        </div>
                      </div>
                    )}

                    {digest.championsAwards?.golden_glove && (
                      <div className="rounded-lg border border-white/10 bg-[#121824] p-5">
                        <div className="text-xs text-slate-400">
                          {isCcSettled ? 'Golden Glove' : 'Leader · Golden Glove'}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onInspect({
                              kind: 'player',
                              name: digest.championsAwards!.golden_glove!.name,
                              club: digest.championsAwards!.golden_glove!.club,
                            })
                          }
                          className="mt-1.5 font-display text-base font-bold text-slate-100 hover:text-amber-400 text-left"
                        >
                          {digest.championsAwards.golden_glove.name}
                        </button>
                        <div className="mt-1 text-xs text-slate-400 tabular-nums">
                          {digest.championsAwards.golden_glove.club} · {digest.championsAwards.golden_glove.cs} clean sheets
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Knockout Bracket */}
              <section className="rounded-lg border border-white/10 bg-[#121824] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-base font-semibold text-slate-100">
                    Knockout Stage
                  </h2>
                  <span className="text-[11px] text-slate-400">
                    Click match card or score for full stats &amp; timeline
                  </span>
                </div>
                <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
                  {chCup.semis.map((m, idx) => (
                    <div
                      key={idx}
                      role="button"
                      tabIndex={0}
                      onClick={() =>
                        onInspect({
                          kind: 'match',
                          match: knockoutToMatchResult(m),
                          title: `Champions Cup · Semifinal ${idx + 1}`,
                          subtitle: m.motm ? `MOTM: ${m.motm}` : undefined,
                        })
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onInspect({
                            kind: 'match',
                            match: knockoutToMatchResult(m),
                            title: `Champions Cup · Semifinal ${idx + 1}`,
                            subtitle: m.motm ? `MOTM: ${m.motm}` : undefined,
                          });
                        }
                      }}
                      className="cursor-pointer rounded-md border border-white/10 bg-[#0B0F17]/80 p-4 transition-colors hover:border-amber-400/40 hover:bg-[#0B0F17]"
                    >
                      <div className="flex items-center justify-between text-[11px] font-medium text-slate-400">
                        <span>Semifinal {idx + 1}</span>
                        <span className="font-mono text-[10px] text-amber-300">
                          {formatWeekTag(m, { competition: 'Champions Cup', stage: 'Semi-Finals' })}
                        </span>
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-2 text-sm font-semibold text-slate-100">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onInspect({ kind: 'club', name: m.home });
                          }}
                          className={`truncate hover:underline ${m.winner === m.home ? 'text-amber-400' : ''}`}
                        >
                          {m.home}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onInspect({
                              kind: 'match',
                              match: knockoutToMatchResult(m),
                              title: `Champions Cup · Semifinal ${idx + 1}`,
                              subtitle: m.motm ? `MOTM: ${m.motm}` : undefined,
                            });
                          }}
                          className="rounded border border-white/15 bg-[#121824] px-2.5 py-0.5 font-mono tabular-nums text-amber-400 hover:border-amber-400/60 shrink-0"
                        >
                          {m.score}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onInspect({ kind: 'club', name: m.away });
                          }}
                          className={`truncate hover:underline text-right ${m.winner === m.away ? 'text-amber-400' : ''}`}
                        >
                          {m.away}
                        </button>
                      </div>
                      <div className="mt-2 text-[11px] text-slate-400">
                        Winner: <span className="text-slate-200">{m.winner}</span>
                        {m.pens ? ` (${m.pens.H}-${m.pens.A} pens)` : ''}
                        {m.motm ? ` · MOTM: ${m.motm}` : ''}
                      </div>
                    </div>
                  ))}

                  {chCup.final && chCup.final.home !== 'TBD' && chCup.final.away !== 'TBD' ? (
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() =>
                        onInspect({
                          kind: 'match',
                          match: knockoutToMatchResult(chCup.final),
                          title: 'Champions Cup · Final',
                          subtitle: chCup.final.motm ? `MOTM: ${chCup.final.motm}` : undefined,
                        })
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onInspect({
                            kind: 'match',
                            match: knockoutToMatchResult(chCup.final),
                            title: 'Champions Cup · Final',
                            subtitle: chCup.final.motm ? `MOTM: ${chCup.final.motm}` : undefined,
                          });
                        }
                      }}
                      className="cursor-pointer rounded-md border border-amber-400/30 bg-[#0B0F17]/90 p-4 transition-colors hover:border-amber-400/70 hover:bg-[#0B0F17]"
                    >
                      <div className="flex items-center justify-between text-[11px] font-medium text-amber-400">
                        <span>Champions Cup Final</span>
                        <span className="font-mono text-[10px] text-amber-300">
                          {formatWeekTag(chCup.final, { competition: 'Champions Cup', stage: 'Final' })}
                        </span>
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-2 text-sm font-semibold text-slate-100">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onInspect({ kind: 'club', name: chCup.final.home });
                          }}
                          className={`truncate hover:underline ${
                            chCup.final.winner === chCup.final.home ? 'text-amber-400' : ''
                          }`}
                        >
                          {chCup.final.home}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onInspect({
                              kind: 'match',
                              match: knockoutToMatchResult(chCup.final),
                              title: 'Champions Cup · Final',
                              subtitle: chCup.final.motm ? `MOTM: ${chCup.final.motm}` : undefined,
                            });
                          }}
                          className="rounded border border-amber-400/40 bg-[#121824] px-2.5 py-0.5 font-mono tabular-nums text-amber-400 hover:border-amber-400 shrink-0"
                        >
                          {chCup.final.score}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onInspect({ kind: 'club', name: chCup.final.away });
                          }}
                          className={`truncate hover:underline text-right ${
                            chCup.final.winner === chCup.final.away ? 'text-amber-400' : ''
                          }`}
                        >
                          {chCup.final.away}
                        </button>
                      </div>
                      <div className="mt-2 text-[11px] text-slate-400">
                        Champion: <span className="text-amber-300 font-semibold">{chCup.champion}</span>
                        {chCup.final.pens ? ` (${chCup.final.pens.H}-${chCup.final.pens.A} pens)` : ''}
                        {chCup.final.motm ? ` · MOTM: ${chCup.final.motm}` : ''}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-md border border-white/10 bg-[#0B0F17]/75 p-4">
                      <div className="text-[11px] font-medium text-amber-400">Champions Cup Final</div>
                      <div className="mt-2 text-sm font-semibold text-slate-300">
                        Final Matchup Pending
                      </div>
                      <div className="mt-2 text-[11px] text-slate-400">
                        Semifinals Week 29 · Final Week 41 (after Domestic Finale)
                      </div>
                    </div>
                  )}
                </div>
              </section>

              {/* 4 Groups */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {(['A', 'B', 'C', 'D'] as const).map((letter) => {
                  const rows = chCup.groups[letter] || [];
                  const results = chCup.group_results[letter] || [];
                  return (
                    <section key={letter} className="rounded-lg border border-white/10 bg-[#121824] p-4">
                      <h3 className="font-display text-sm font-semibold text-slate-100">
                        Group {letter}
                      </h3>
                      <table className="mt-2.5 w-full border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-white/10 text-slate-400">
                            <th className="py-1.5 font-medium">Club</th>
                            <th className="py-1.5 text-right font-medium">P</th>
                            <th className="py-1.5 text-right font-medium">W</th>
                            <th className="py-1.5 text-right font-medium">D</th>
                            <th className="py-1.5 text-right font-medium">L</th>
                            <th className="py-1.5 text-right font-medium">GD</th>
                            <th className="py-1.5 text-right font-medium">Pts</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                          {rows.map((r) => (
                            <tr key={r.club}>
                              <td className="py-2 font-medium">
                                <button
                                  type="button"
                                  onClick={() => onInspect({ kind: 'club', name: r.club })}
                                  className={`hover:underline ${
                                    r.pos === 1 ? 'text-amber-400 font-semibold' : 'text-slate-200'
                                  }`}
                                >
                                  {r.club}
                                </button>
                              </td>
                              <td className="py-2 text-right font-mono tabular-nums text-slate-300">{r.P}</td>
                              <td className="py-2 text-right font-mono tabular-nums text-slate-300">{r.W}</td>
                              <td className="py-2 text-right font-mono tabular-nums text-slate-400">{r.D}</td>
                              <td className="py-2 text-right font-mono tabular-nums text-slate-400">{r.L}</td>
                              <td className="py-2 text-right font-mono tabular-nums text-slate-300">
                                {r.GF - r.GA >= 0 ? `+${r.GF - r.GA}` : r.GF - r.GA}
                              </td>
                              <td className="py-2 text-right font-mono font-bold tabular-nums text-slate-100">
                                {r.Pts}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>

                      <div className="mt-3 space-y-1 border-t border-white/10 pt-2.5 text-xs">
                        {results.map((m, idx) => {
                          const fullMatch = isFullMatch(m);
                          const matchObj = fullMatch ? m : trimmedGroupMatchFallback(m);
                          return (
                            <button
                              key={idx}
                              type="button"
                              onClick={() =>
                                onInspect({
                                  kind: 'match',
                                  match: matchObj,
                                  title: `Champions Cup · Group ${letter}`,
                                  subtitle: matchObj.motm ? `MOTM: ${matchObj.motm}` : undefined,
                                })
                              }
                              className="flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-slate-300 transition-colors hover:bg-white/[0.04]"
                            >
                              <span className="font-mono text-[10px] text-amber-300/90 shrink-0 w-10 text-left">
                                {formatWeekTag(matchObj, { competition: 'Champions Cup', groupMatchIndex: idx })}
                              </span>
                              <span className="min-w-0 flex-1 truncate text-right">{m.h}</span>
                              <span className="rounded border border-white/10 bg-[#0B0F17] px-2 py-0.5 font-mono font-semibold text-amber-400 tabular-nums shrink-0">
                                {m.sc}
                              </span>
                              <span className="min-w-0 flex-1 truncate text-left">{m.a}</span>
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  );
                })}
              </div>
            </>
          )}

          {/* Champions Cup Past Winners Archive */}
          <section className="rounded-lg border border-white/10 bg-[#121824] p-5">
            <h2 className="font-display text-base font-semibold text-slate-100">
              Champions Cup — Past Winners Archive ({championsPastWinners.length})
            </h2>
            {championsPastWinners.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">
                No Champions Cup seasons completed yet.
              </p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-slate-400">
                      <th className="py-2 pr-3 font-medium">Season</th>
                      <th className="py-2 pr-3 font-medium">Champion</th>
                      <th className="py-2 pr-3 font-medium">Runner-Up</th>
                      <th className="py-2 pr-3 font-medium">Golden Boot</th>
                      <th className="py-2 font-medium">MVP</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {championsPastWinners.map((row) => (
                      <tr key={row.year} className="hover:bg-white/[0.03]">
                        <td className="py-2 pr-3 font-mono font-bold tabular-nums text-amber-400">
                          {row.year}
                        </td>
                        <td className="py-2 pr-3">
                          <button
                            type="button"
                            onClick={() => onInspect({ kind: 'club', name: row.champion })}
                            className="font-semibold text-sky-400 hover:underline"
                          >
                            {row.champion}
                          </button>
                        </td>
                        <td className="py-2 pr-3 text-slate-300">
                          {row.runnerUp ? (
                            <button
                              type="button"
                              onClick={() => onInspect({ kind: 'club', name: row.runnerUp! })}
                              className="hover:text-amber-400 hover:underline"
                            >
                              {row.runnerUp}
                            </button>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="py-2 pr-3 text-slate-300">
                          {row.goldenBoot ? (
                            <button
                              type="button"
                              onClick={() =>
                                onInspect({
                                  kind: 'player',
                                  name: row.goldenBoot!.name,
                                  club: row.goldenBoot!.club,
                                })
                              }
                              className="hover:text-amber-400 hover:underline"
                            >
                              {row.goldenBoot.name} ({row.goldenBoot.g}G)
                            </button>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="py-2 text-slate-300">
                          {row.mvp ? (
                            <button
                              type="button"
                              onClick={() =>
                                onInspect({
                                  kind: 'player',
                                  name: row.mvp!.name,
                                  club: row.mvp!.club,
                                })
                              }
                              className="hover:text-amber-400 hover:underline"
                            >
                              {row.mvp.name} ({row.mvp.r.toFixed(2)})
                            </button>
                          ) : (
                            '—'
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2B: SECOND CHAMPIONS CUP */}
      {compTab === 'second_champions' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#121824] px-5 py-3">
            <div className="text-xs text-slate-300">
              <strong className="text-sky-300">Second Champions Cup</strong> · Top 2 from every Tier 2 division · 4 groups of 3 → Semi-Finals → Week 41 Final
            </div>
            <button
              type="button"
              onClick={() => onInspect({ kind: 'competition', compType: 'second_champions_cup' })}
              className="rounded border border-sky-400/40 bg-sky-400/10 px-3 py-1 text-xs font-semibold text-sky-300 hover:bg-sky-400/20"
            >
              Competition Profile →
            </button>
          </div>
          {!secCup ? (
            <div className="rounded-lg border border-white/10 bg-[#121824] p-8 text-center text-xs text-slate-400">
              Second Champions Cup data is not available for Season {digest.year}. Simulate a Tier 2 season or attach{' '}
              <code className="font-mono text-slate-200">db_matches_{digest.year}.json</code>.
            </div>
          ) : (
            <>
              {(() => {
                const isSecSettled = Boolean(secCup.champion && secCup.champion !== 'TBD');
                return (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                    <div className="rounded-lg border border-sky-400/35 bg-[#121824] p-5">
                      <div className="text-xs text-sky-400">
                        {isSecSettled ? '2nd Champions Cup Winner' : '2nd Champions Cup Status'}
                      </div>
                      {isSecSettled ? (
                        <>
                          <button
                            type="button"
                            onClick={() => onInspect({ kind: 'club', name: secCup.champion })}
                            className="mt-1.5 font-display text-xl font-bold text-slate-100 hover:text-amber-400 text-left"
                          >
                            {secCup.champion}
                          </button>
                          <div className="mt-1 text-xs text-slate-400">
                            Runner-up: {secCup.runner_up}
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="mt-1.5 font-display text-xl font-bold text-slate-200">
                            In Progress
                          </div>
                          <div className="mt-1 text-xs text-slate-400">
                            Final scheduled Week 41 (after Domestic Finale)
                          </div>
                        </>
                      )}
                    </div>

                    {digest.secondChampionsAwards?.golden_boot && (
                      <div className="rounded-lg border border-white/10 bg-[#121824] p-5">
                        <div className="text-xs text-slate-400">
                          {isSecSettled ? 'Golden Boot' : 'Leader · Golden Boot'}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onInspect({
                              kind: 'player',
                              name: digest.secondChampionsAwards!.golden_boot.name,
                              club: digest.secondChampionsAwards!.golden_boot.club,
                            })
                          }
                          className="mt-1.5 font-display text-base font-bold text-slate-100 hover:text-amber-400 text-left"
                        >
                          {digest.secondChampionsAwards.golden_boot.name}
                        </button>
                        <div className="mt-1 text-xs text-slate-400 tabular-nums">
                          {digest.secondChampionsAwards.golden_boot.club} ·{' '}
                          {digest.secondChampionsAwards.golden_boot.g} goals
                        </div>
                      </div>
                    )}

                    {digest.secondChampionsAwards?.mvp && (
                      <div className="rounded-lg border border-white/10 bg-[#121824] p-5">
                        <div className="text-xs text-slate-400">
                          {isSecSettled ? 'Tournament MVP' : 'Leader · Tournament MVP'}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onInspect({
                              kind: 'player',
                              name: digest.secondChampionsAwards!.mvp!.name,
                              club: digest.secondChampionsAwards!.mvp!.club,
                            })
                          }
                          className="mt-1.5 font-display text-base font-bold text-slate-100 hover:text-amber-400 text-left"
                        >
                          {digest.secondChampionsAwards.mvp.name}
                        </button>
                        <div className="mt-1 text-xs text-slate-400 tabular-nums">
                          {digest.secondChampionsAwards.mvp.club} ·{' '}
                          {digest.secondChampionsAwards.mvp.r} avg rating
                        </div>
                      </div>
                    )}

                    {digest.secondChampionsAwards?.golden_glove && (
                      <div className="rounded-lg border border-white/10 bg-[#121824] p-5">
                        <div className="text-xs text-slate-400">
                          {isSecSettled ? 'Golden Glove' : 'Leader · Golden Glove'}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onInspect({
                              kind: 'player',
                              name: digest.secondChampionsAwards!.golden_glove!.name,
                              club: digest.secondChampionsAwards!.golden_glove!.club,
                            })
                          }
                          className="mt-1.5 font-display text-base font-bold text-slate-100 hover:text-amber-400 text-left"
                        >
                          {digest.secondChampionsAwards.golden_glove.name}
                        </button>
                        <div className="mt-1 text-xs text-slate-400 tabular-nums">
                          {digest.secondChampionsAwards.golden_glove.club} ·{' '}
                          {digest.secondChampionsAwards.golden_glove.cs} clean sheets
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Knockout Bracket */}
              <section className="rounded-lg border border-white/10 bg-[#121824] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-base font-semibold text-slate-100">
                    Knockout Stage (Top 2 per Tier 2 League · 12 Clubs)
                  </h2>
                  <span className="text-[11px] text-slate-400">
                    Click match card or score for full stats &amp; timeline
                  </span>
                </div>
                <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
                  {secCup.semis.map((m, idx) => (
                    <div
                      key={idx}
                      role="button"
                      tabIndex={0}
                      onClick={() =>
                        onInspect({
                          kind: 'match',
                          match: knockoutToMatchResult(m),
                          title: `2nd Champions Cup · Semifinal ${idx + 1}`,
                          subtitle: m.motm ? `MOTM: ${m.motm}` : undefined,
                        })
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onInspect({
                            kind: 'match',
                            match: knockoutToMatchResult(m),
                            title: `2nd Champions Cup · Semifinal ${idx + 1}`,
                            subtitle: m.motm ? `MOTM: ${m.motm}` : undefined,
                          });
                        }
                      }}
                      className="cursor-pointer rounded-md border border-white/10 bg-[#0B0F17]/80 p-4 transition-colors hover:border-sky-400/40 hover:bg-[#0B0F17]"
                    >
                      <div className="flex items-center justify-between text-[11px] font-medium text-slate-400">
                        <span>Semifinal {idx + 1}</span>
                        <span className="font-mono text-[10px] text-sky-300">
                          {formatWeekTag(m, { competition: '2nd Champions Cup', stage: 'Semi-Finals' })}
                        </span>
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-2 text-sm font-semibold text-slate-100">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onInspect({ kind: 'club', name: m.home });
                          }}
                          className={`truncate hover:underline ${m.winner === m.home ? 'text-sky-400' : ''}`}
                        >
                          {m.home}
                        </button>
                        <span className="rounded border border-white/15 bg-[#121824] px-2.5 py-0.5 font-mono tabular-nums text-amber-400 shrink-0">
                          {m.score}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onInspect({ kind: 'club', name: m.away });
                          }}
                          className={`truncate hover:underline text-right ${m.winner === m.away ? 'text-sky-400' : ''}`}
                        >
                          {m.away}
                        </button>
                      </div>
                      <div className="mt-2 text-[11px] text-slate-400">
                        Winner: <span className="text-slate-200">{m.winner}</span>
                        {m.pens ? ` (${m.pens.H}-${m.pens.A} pens)` : ''}
                        {m.motm ? ` · MOTM: ${m.motm}` : ''}
                      </div>
                    </div>
                  ))}

                  {secCup.final && secCup.final.home !== 'TBD' && secCup.final.away !== 'TBD' ? (
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() =>
                        onInspect({
                          kind: 'match',
                          match: knockoutToMatchResult(secCup.final),
                          title: '2nd Champions Cup · Final',
                          subtitle: secCup.final.motm ? `MOTM: ${secCup.final.motm}` : undefined,
                        })
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onInspect({
                            kind: 'match',
                            match: knockoutToMatchResult(secCup.final),
                            title: '2nd Champions Cup · Final',
                            subtitle: secCup.final.motm ? `MOTM: ${secCup.final.motm}` : undefined,
                          });
                        }
                      }}
                      className="cursor-pointer rounded-md border border-sky-400/35 bg-[#0B0F17]/90 p-4 transition-colors hover:border-sky-400/70 hover:bg-[#0B0F17]"
                    >
                      <div className="flex items-center justify-between text-[11px] font-medium text-sky-400">
                        <span>2nd Champions Cup Final</span>
                        <span className="font-mono text-[10px] text-sky-300">
                          {formatWeekTag(secCup.final, { competition: '2nd Champions Cup', stage: 'Final' })}
                        </span>
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-2 text-sm font-semibold text-slate-100">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onInspect({ kind: 'club', name: secCup.final.home });
                          }}
                          className={`truncate hover:underline ${
                            secCup.final.winner === secCup.final.home ? 'text-sky-300' : ''
                          }`}
                        >
                          {secCup.final.home}
                        </button>
                        <span className="rounded border border-sky-400/40 bg-[#121824] px-2.5 py-0.5 font-mono tabular-nums text-amber-400 shrink-0">
                          {secCup.final.score}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onInspect({ kind: 'club', name: secCup.final.away });
                          }}
                          className={`truncate hover:underline text-right ${
                            secCup.final.winner === secCup.final.away ? 'text-sky-300' : ''
                          }`}
                        >
                          {secCup.final.away}
                        </button>
                      </div>
                      <div className="mt-2 text-[11px] text-slate-400">
                        Champion: <span className="text-sky-300 font-semibold">{secCup.champion}</span>
                        {secCup.final.pens ? ` (${secCup.final.pens.H}-${secCup.final.pens.A} pens)` : ''}
                        {secCup.final.motm ? ` · MOTM: ${secCup.final.motm}` : ''}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-md border border-white/10 bg-[#0B0F17]/75 p-4">
                      <div className="text-[11px] font-medium text-sky-400">2nd Champions Cup Final</div>
                      <div className="mt-2 text-sm font-semibold text-slate-300">
                        Final Matchup Pending
                      </div>
                      <div className="mt-2 text-[11px] text-slate-400">
                        Semifinals Week 29 · Final Week 41 (after Domestic Finale)
                      </div>
                    </div>
                  )}
                </div>
              </section>

              {/* Groups */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {Object.keys(secCup.groups)
                  .sort()
                  .map((letter) => {
                    const rows = secCup.groups[letter] || [];
                    const results = secCup.group_results?.[letter] || [];
                    return (
                      <section key={letter} className="rounded-lg border border-white/10 bg-[#121824] p-4">
                        <h3 className="font-display text-sm font-semibold text-slate-100">
                          Group {letter}
                        </h3>
                        <table className="mt-2.5 w-full border-collapse text-left text-xs">
                          <thead>
                            <tr className="border-b border-white/10 text-slate-400">
                              <th className="py-1.5 font-medium">Club</th>
                              <th className="py-1.5 text-right font-medium">P</th>
                              <th className="py-1.5 text-right font-medium">W</th>
                              <th className="py-1.5 text-right font-medium">D</th>
                              <th className="py-1.5 text-right font-medium">L</th>
                              <th className="py-1.5 text-right font-medium">GD</th>
                              <th className="py-1.5 text-right font-medium">Pts</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/5">
                            {rows.map((r) => (
                              <tr key={r.club}>
                                <td className="py-2 font-medium">
                                  <button
                                    type="button"
                                    onClick={() => onInspect({ kind: 'club', name: r.club })}
                                    className={`hover:underline ${
                                      r.pos === 1 ? 'text-sky-300 font-semibold' : 'text-slate-200'
                                    }`}
                                  >
                                    {r.club}
                                  </button>
                                </td>
                                <td className="py-2 text-right font-mono tabular-nums text-slate-300">{r.P}</td>
                                <td className="py-2 text-right font-mono tabular-nums text-slate-300">{r.W}</td>
                                <td className="py-2 text-right font-mono tabular-nums text-slate-400">{r.D}</td>
                                <td className="py-2 text-right font-mono tabular-nums text-slate-400">{r.L}</td>
                                <td className="py-2 text-right font-mono tabular-nums text-slate-300">
                                  {r.GF - r.GA >= 0 ? `+${r.GF - r.GA}` : r.GF - r.GA}
                                </td>
                                <td className="py-2 text-right font-mono font-bold tabular-nums text-slate-100">
                                  {r.Pts}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>

                        <div className="mt-3 space-y-1 border-t border-white/10 pt-2.5 text-xs">
                          {results.map((m, idx) => {
                            const fullMatch = isFullMatch(m);
                            const matchObj = fullMatch ? m : trimmedGroupMatchFallback(m);
                            return (
                              <button
                                key={idx}
                                type="button"
                                onClick={() =>
                                  onInspect({
                                    kind: 'match',
                                    match: matchObj,
                                    title: `2nd Champions Cup · Group ${letter}`,
                                    subtitle: matchObj.motm ? `MOTM: ${matchObj.motm}` : undefined,
                                  })
                                }
                                className="flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-slate-300 transition-colors hover:bg-white/[0.04]"
                              >
                                <span className="font-mono text-[10px] text-sky-300/90 shrink-0 w-10 text-left">
                                  {formatWeekTag(matchObj, { competition: '2nd Champions Cup', groupMatchIndex: idx })}
                                </span>
                                <span className="min-w-0 flex-1 truncate text-right">{m.h}</span>
                                <span className="rounded border border-white/10 bg-[#0B0F17] px-2 py-0.5 font-mono font-semibold text-amber-400 tabular-nums shrink-0">
                                  {m.sc}
                                </span>
                                <span className="min-w-0 flex-1 truncate text-left">{m.a}</span>
                              </button>
                            );
                          })}
                        </div>
                      </section>
                    );
                  })}
              </div>
            </>
          )}

          {/* 2nd Champions Cup Past Winners Archive */}
          <section className="rounded-lg border border-white/10 bg-[#121824] p-5">
            <h2 className="font-display text-base font-semibold text-slate-100">
              Second Champions Cup — Past Winners Archive ({secCupPastWinners.length})
            </h2>
            {secCupPastWinners.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">
                No Second Champions Cup seasons completed yet.
              </p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-slate-400">
                      <th className="py-2 pr-3 font-medium">Season</th>
                      <th className="py-2 pr-3 font-medium">Champion</th>
                      <th className="py-2 pr-3 font-medium">Runner-Up</th>
                      <th className="py-2 pr-3 font-medium">Golden Boot</th>
                      <th className="py-2 font-medium">MVP</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {secCupPastWinners.map((row) => (
                      <tr key={row.year} className="hover:bg-white/[0.03]">
                        <td className="py-2 pr-3 font-mono font-bold tabular-nums text-amber-400">
                          {row.year}
                        </td>
                        <td className="py-2 pr-3">
                          <button
                            type="button"
                            onClick={() => onInspect({ kind: 'club', name: row.champion })}
                            className="font-semibold text-sky-300 hover:underline"
                          >
                            {row.champion}
                          </button>
                        </td>
                        <td className="py-2 pr-3 text-slate-300">
                          {row.runnerUp ? (
                            <button
                              type="button"
                              onClick={() => onInspect({ kind: 'club', name: row.runnerUp! })}
                              className="hover:text-amber-400 hover:underline"
                            >
                              {row.runnerUp}
                            </button>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="py-2 pr-3 text-slate-300">
                          {row.goldenBoot ? `${row.goldenBoot.name} (${row.goldenBoot.g}G)` : '—'}
                        </td>
                        <td className="py-2 text-emerald-400">
                          {row.mvp ? `${row.mvp.name} (${row.mvp.r.toFixed(2)})` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: CLUB WORLD CUP */}
      {compTab === 'cwc' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#121824] px-5 py-3">
            <div className="text-xs text-slate-300">
              <strong className="text-emerald-300">Club World Cup</strong> · Quadrennial global tournament uniting all {totalCwcClubs} clubs
            </div>
            <button
              type="button"
              onClick={() => onInspect({ kind: 'competition', compType: 'cwc' })}
              className="rounded border border-emerald-400/40 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20"
            >
              Competition Profile →
            </button>
          </div>
          {!cwc ? (
            <div className="rounded-lg border border-white/10 bg-[#121824] p-8 text-center">
              <h2 className="font-display text-lg font-semibold text-slate-200">
                {digest.isCupYear
                  ? `Club World Cup ${digest.year} Not Simulated Yet`
                  : `Non-CWC Year (${digest.year})`}
              </h2>
              <p className="mx-auto mt-2 max-w-lg text-xs leading-relaxed text-slate-400">
                The {totalCwcClubs}-club Club World Cup ({hasTier2 ? 'Tier 1 + Tier 2 pyramid' : '16 groups'}) takes place every 4 years when{' '}
                <code className="font-mono text-slate-200">SEASON % 4 === 0</code> (2028, 2032, 2036...).
                Next Club World Cup season:{' '}
                <span className="font-mono font-semibold text-amber-400">
                  {digest.year + (4 - (digest.year % 4 || 4)) || digest.year + 4}
                </span>
                .
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-lg border border-emerald-400/30 bg-[#121824] p-5">
                  <div className="text-xs text-emerald-400">Club World Cup Champion ({digest.year})</div>
                  <button
                    type="button"
                    onClick={() => onInspect({ kind: 'club', name: cwc.champion })}
                    className="mt-1.5 font-display text-2xl font-bold text-slate-100 hover:text-emerald-400"
                  >
                    {cwc.champion}
                  </button>
                  <div className="mt-1 text-xs text-slate-400">
                    {totalCwcClubs}-team tournament · {totalCwcGroups} groups of 6 · {hasCwcR64 ? 'R64' : 'R32'} to Final
                  </div>
                </div>
                {digest.cupAwards && (
                  <div className="rounded-lg border border-white/10 bg-[#121824] p-5">
                    <div className="text-xs text-slate-400">CWC Golden Boot</div>
                    <button
                      type="button"
                      onClick={() =>
                        onInspect({
                          kind: 'player',
                          name: digest.cupAwards!.golden_boot.name,
                          club: digest.cupAwards!.golden_boot.club,
                        })
                      }
                      className="mt-1.5 font-display text-xl font-bold text-slate-100 hover:text-amber-400"
                    >
                      {digest.cupAwards.golden_boot.name}
                    </button>
                    <div className="mt-1 text-xs text-slate-400 tabular-nums">
                      {digest.cupAwards.golden_boot.club} · {digest.cupAwards.golden_boot.g} goals
                    </div>
                  </div>
                )}
              </div>

              {/* Knockout Browser */}
              <section className="rounded-lg border border-white/10 bg-[#121824] p-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                  <div>
                    <h2 className="font-display text-base font-semibold text-slate-100">
                      CWC Knockout Rounds
                    </h2>
                    <p className="text-[11px] text-slate-400">
                      Click any tie or scoreline for match telemetry &amp; timeline
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    {cwcRoundsList.map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setCwcRound(r)}
                        className={`rounded px-3 py-1 font-mono text-xs font-medium transition-colors ${
                          cwcRound === r
                            ? 'bg-amber-400 text-[#0B0F17] font-semibold'
                            : 'border border-white/10 text-slate-300 hover:text-white'
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
                  {(cwc.knockout[cwcRound] || []).map((m, idx) => (
                    <div
                      key={idx}
                      role="button"
                      tabIndex={0}
                      onClick={() =>
                        onInspect({
                          kind: 'match',
                          match: knockoutToMatchResult(m),
                          title: `Club World Cup · ${cwcRound}`,
                          subtitle: m.motm ? `MOTM: ${m.motm}` : undefined,
                        })
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onInspect({
                            kind: 'match',
                            match: knockoutToMatchResult(m),
                            title: `Club World Cup · ${cwcRound}`,
                            subtitle: m.motm ? `MOTM: ${m.motm}` : undefined,
                          });
                        }
                      }}
                      className="cursor-pointer rounded-md border border-white/10 bg-[#0B0F17]/80 p-3.5 text-xs transition-colors hover:border-amber-400/40 hover:bg-[#0B0F17]"
                    >
                      <div className="flex items-center justify-between gap-2 font-semibold text-slate-100">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onInspect({ kind: 'club', name: m.home });
                          }}
                          className={`truncate hover:underline ${m.winner === m.home ? 'text-amber-400' : ''}`}
                        >
                          {m.home}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onInspect({
                              kind: 'match',
                              match: knockoutToMatchResult(m),
                              title: `Club World Cup · ${cwcRound}`,
                              subtitle: m.motm ? `MOTM: ${m.motm}` : undefined,
                            });
                          }}
                          className="rounded border border-white/15 bg-[#121824] px-2 py-0.5 font-mono tabular-nums text-amber-400 hover:border-amber-400/60 shrink-0"
                        >
                          {m.score}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onInspect({ kind: 'club', name: m.away });
                          }}
                          className={`truncate text-right hover:underline ${m.winner === m.away ? 'text-amber-400' : ''}`}
                        >
                          {m.away}
                        </button>
                      </div>
                      <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-400">
                        <span className="truncate">
                          Winner: <span className="text-slate-200">{m.winner}</span>
                          {m.pens ? ` (${m.pens.H}-${m.pens.A}p)` : ''}
                          {m.motm ? ` · MOTM: ${m.motm}` : ''}
                        </span>
                        <span className="font-mono text-[10px] text-amber-300/90 shrink-0">
                          {formatWeekTag(m, { competition: 'Club World Cup', stage: cwcRound })}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Groups Browser */}
              <section className="rounded-lg border border-white/10 bg-[#121824] p-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                  <h2 className="font-display text-base font-semibold text-slate-100">
                    CWC Group Stage ({totalCwcGroups} Groups of 6)
                  </h2>
                  <div className="flex flex-wrap gap-1">
                    {cwcGroupKeys.map((letter) => (
                      <button
                        key={letter}
                        type="button"
                        onClick={() => setCwcGroup(letter)}
                        className={`h-7 min-w-8 px-1.5 rounded font-mono text-xs font-medium ${
                          activeCwcGroup === letter
                            ? 'bg-amber-400 text-[#0B0F17] font-bold'
                            : 'border border-white/10 text-slate-300 hover:text-white'
                        }`}
                      >
                        {letter}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-2">
                  <div>
                    <h3 className="text-xs font-medium text-slate-400">Group {activeCwcGroup} Standings</h3>
                    <table className="mt-2 w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-white/10 text-slate-400">
                          <th className="py-1.5">Pos</th>
                          <th className="py-1.5">Club</th>
                          <th className="py-1.5 text-right">P</th>
                          <th className="py-1.5 text-right">W</th>
                          <th className="py-1.5 text-right">D</th>
                          <th className="py-1.5 text-right">L</th>
                          <th className="py-1.5 text-right">GD</th>
                          <th className="py-1.5 text-right">Pts</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {(cwc.groups[activeCwcGroup] || []).map((r) => (
                          <tr key={r.club}>
                            <td className="py-2 font-mono tabular-nums text-slate-400">{r.pos}</td>
                            <td className="py-2">
                              <button
                                type="button"
                                onClick={() => onInspect({ kind: 'club', name: r.club })}
                                className={`hover:underline ${
                                  r.pos <= 2 ? 'text-emerald-400 font-semibold' : 'text-slate-200'
                                }`}
                              >
                                {r.club}
                              </button>
                            </td>
                            <td className="py-2 text-right font-mono tabular-nums">{r.P}</td>
                            <td className="py-2 text-right font-mono tabular-nums">{r.W}</td>
                            <td className="py-2 text-right font-mono tabular-nums text-slate-400">{r.D}</td>
                            <td className="py-2 text-right font-mono tabular-nums text-slate-400">{r.L}</td>
                            <td className="py-2 text-right font-mono tabular-nums">
                              {r.GF - r.GA >= 0 ? `+${r.GF - r.GA}` : r.GF - r.GA}
                            </td>
                            <td className="py-2 text-right font-mono font-bold tabular-nums">{r.Pts}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-medium text-slate-400">
                        Group {activeCwcGroup} Match Rounds
                      </h3>
                      <div className="flex items-center gap-1">
                        {(['ALL', 1, 2, 3, 4, 5] as const).map((wk) => (
                          <button
                            key={String(wk)}
                            type="button"
                            onClick={() => setCwcGroupWeek(wk)}
                            className={`rounded px-2 py-0.5 font-mono text-[11px] font-medium transition-colors ${
                              cwcGroupWeek === wk
                                ? 'bg-amber-400 text-[#0B0F17] font-semibold'
                                : 'border border-white/10 text-slate-400 hover:text-white'
                            }`}
                          >
                            {wk === 'ALL' ? 'All' : `W${wk}`}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="mt-2 max-h-72 overflow-y-auto space-y-2 pr-1">
                      {(cwc.group_results[activeCwcGroup] || []).map((week, wIdx) => {
                        const weekNum = wIdx + 1;
                        if (cwcGroupWeek !== 'ALL' && cwcGroupWeek !== weekNum) return null;
                        return (
                          <div key={wIdx} className="rounded border border-white/10 bg-[#0B0F17]/60">
                            <div className="flex items-center justify-between border-b border-white/5 px-2.5 py-1 font-mono text-[11px] text-slate-400">
                              <span>Round {weekNum}</span>
                              <span className="text-[10px] text-amber-300">
                                {formatWeekTag(week[0], { competition: 'Club World Cup', groupMatchIndex: wIdx })}
                              </span>
                            </div>
                            <div className="divide-y divide-white/5">
                              {week.map((m, mIdx) => (
                                <button
                                  key={`${wIdx}_${mIdx}`}
                                  type="button"
                                  onClick={() =>
                                    onInspect({
                                      kind: 'match',
                                      match: m,
                                      title: `CWC Group ${activeCwcGroup} · Week ${weekNum}`,
                                      subtitle: m.motm ? `MOTM: ${m.motm}` : undefined,
                                    })
                                  }
                                  className="flex w-full items-center justify-between gap-2 px-2.5 py-2 text-xs transition-colors hover:bg-white/[0.04]"
                                >
                                  <span className="min-w-0 flex-1 truncate text-right text-slate-200">
                                    {m.h}
                                  </span>
                                  <span className="rounded border border-white/10 bg-[#121824] px-2 py-0.5 font-mono font-bold text-amber-400 tabular-nums shrink-0">
                                    {m.sc}
                                  </span>
                                  <span className="min-w-0 flex-1 truncate text-left text-slate-200">
                                    {m.a}
                                  </span>
                                </button>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </section>
            </>
          )}

          {/* CWC Past Winners Archive */}
          <section className="rounded-lg border border-white/10 bg-[#121824] p-5">
            <h2 className="font-display text-base font-semibold text-slate-100">
              Club World Cup — Past Winners Archive ({cwcPastWinners.length})
            </h2>
            {cwcPastWinners.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">
                No Club World Cup tournaments completed yet.
              </p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-slate-400">
                      <th className="py-2 pr-3 font-medium">Season</th>
                      <th className="py-2 pr-3 font-medium">Champion</th>
                      <th className="py-2 pr-3 font-medium">Runner-Up</th>
                      <th className="py-2 font-medium">Golden Boot</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {cwcPastWinners.map((row) => (
                      <tr key={row.year} className="hover:bg-white/[0.03]">
                        <td className="py-2 pr-3 font-mono font-bold tabular-nums text-amber-400">
                          {row.year}
                        </td>
                        <td className="py-2 pr-3">
                          <button
                            type="button"
                            onClick={() => onInspect({ kind: 'club', name: row.champion })}
                            className="font-semibold text-emerald-400 hover:underline"
                          >
                            {row.champion}
                          </button>
                        </td>
                        <td className="py-2 pr-3 text-slate-300">
                          {row.runnerUp ? (
                            <button
                              type="button"
                              onClick={() => onInspect({ kind: 'club', name: row.runnerUp! })}
                              className="hover:text-amber-400 hover:underline"
                            >
                              {row.runnerUp}
                            </button>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="py-2 text-slate-300">
                          {row.goldenBoot ? (
                            <button
                              type="button"
                              onClick={() =>
                                onInspect({
                                  kind: 'player',
                                  name: row.goldenBoot!.name,
                                  club: row.goldenBoot!.club,
                                })
                              }
                              className="hover:text-amber-400 hover:underline"
                            >
                              {row.goldenBoot.name} ({row.goldenBoot.g}G)
                            </button>
                          ) : (
                            '—'
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 4: CUSTOM CUPS */}
      {compTab === 'custom_cups' && (
        <div className="space-y-6">
          {customCupIds.length === 0 ? (
            <div className="rounded-lg border border-white/10 bg-[#121824] p-8 text-center text-xs text-slate-400">
              No custom cups are configured in this universe.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-1.5">
                {customCupIds.map((cupId) => {
                  const cd = matchesDb?.custom_cups?.[cupId];
                  const cfg = state.cups?.[cupId];
                  const label = cd?.name || cfg?.name || cupId;
                  const short = cd?.shortName || cfg?.shortName || cupId;
                  const color = cd?.color || cfg?.color || '#A78BFA';
                  return (
                    <button
                      key={cupId}
                      type="button"
                      onClick={() => setSelectedCupId(cupId)}
                      className={`inline-flex items-center gap-2 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        activeCupId === cupId
                          ? 'bg-white/15 text-amber-400 border border-amber-400/40'
                          : 'border border-white/10 bg-[#121824] text-slate-300 hover:text-white'
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: color }}
                        aria-hidden="true"
                      />
                      <span className="font-mono font-semibold">{short}</span>
                      <span>· {label}</span>
                    </button>
                  );
                })}
              </div>

              {!activeCupData ? (
                <div className="rounded-lg border border-white/10 bg-[#121824] p-6 text-center text-xs text-slate-400">
                  <div className="font-semibold text-slate-200">
                    {activeCupConfig?.name || activeCupId} did not run in Season {digest.year}
                  </div>
                  <p className="mt-1 text-slate-500">
                    Frequency: {activeCupConfig?.frequency || 'ANNUAL'} · Past winners remain archived below.
                  </p>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                    <div className="rounded-lg border border-amber-400/30 bg-[#121824] p-5">
                      <div className="text-xs text-amber-400">
                        {activeCupData.name} Champion ({digest.year})
                      </div>
                      <button
                        type="button"
                        onClick={() => onInspect({ kind: 'club', name: activeCupData.champion })}
                        className="mt-1.5 font-display text-xl font-bold text-slate-100 hover:text-amber-400 text-left"
                      >
                        {activeCupData.champion}
                      </button>
                      <div className="mt-1 text-xs text-slate-400">
                        Runner-up:{' '}
                        <button
                          type="button"
                          onClick={() => onInspect({ kind: 'club', name: activeCupData.runner_up })}
                          className="hover:text-amber-400 hover:underline"
                        >
                          {activeCupData.runner_up}
                        </button>
                      </div>
                    </div>

                    {activeCupData.golden_boot && (
                      <div className="rounded-lg border border-white/10 bg-[#121824] p-5">
                        <div className="text-xs text-slate-400">Cup Golden Boot</div>
                        <button
                          type="button"
                          onClick={() =>
                            onInspect({
                              kind: 'player',
                              name: activeCupData.golden_boot!.name,
                              club: activeCupData.golden_boot!.club,
                            })
                          }
                          className="mt-1.5 font-display text-lg font-bold text-slate-100 hover:text-amber-400 text-left"
                        >
                          {activeCupData.golden_boot.name}
                        </button>
                        <div className="mt-1 text-xs text-slate-400 tabular-nums">
                          {activeCupData.golden_boot.club} · {activeCupData.golden_boot.g} goals
                        </div>
                      </div>
                    )}

                    {activeCupData.mvp && (
                      <div className="rounded-lg border border-white/10 bg-[#121824] p-5">
                        <div className="text-xs text-slate-400">Cup MVP</div>
                        <button
                          type="button"
                          onClick={() =>
                            onInspect({
                              kind: 'player',
                              name: activeCupData.mvp!.name,
                              club: activeCupData.mvp!.club,
                            })
                          }
                          className="mt-1.5 font-display text-lg font-bold text-slate-100 hover:text-amber-400 text-left"
                        >
                          {activeCupData.mvp.name}
                        </button>
                        <div className="mt-1 text-xs text-slate-400 tabular-nums">
                          {activeCupData.mvp.club} · {activeCupData.mvp.r.toFixed(2)} avg
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Custom Cup Rounds */}
                  {Object.keys(activeCupData.rounds || {}).length > 0 && (
                    <section className="rounded-lg border border-white/10 bg-[#121824] p-5 space-y-5">
                      <h2 className="font-display text-base font-semibold text-slate-100">
                        {activeCupData.name} — Rounds &amp; Bracket
                      </h2>
                      {Object.entries(activeCupData.rounds).map(([roundName, matches]) => (
                        <div key={roundName} className="space-y-2">
                          <div className="text-xs font-semibold text-amber-400">{roundName}</div>
                          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                            {(matches || []).map((m, idx) => (
                              <div
                                key={`${roundName}_${idx}`}
                                role="button"
                                tabIndex={0}
                                onClick={() =>
                                  onInspect({
                                    kind: 'match',
                                    match: knockoutToMatchResult(m),
                                    title: `${activeCupData.shortName} · ${roundName}`,
                                    subtitle: m.motm ? `MOTM: ${m.motm}` : undefined,
                                  })
                                }
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    onInspect({
                                      kind: 'match',
                                      match: knockoutToMatchResult(m),
                                      title: `${activeCupData.shortName} · ${roundName}`,
                                      subtitle: m.motm ? `MOTM: ${m.motm}` : undefined,
                                    });
                                  }
                                }}
                                className="cursor-pointer rounded-md border border-white/10 bg-[#0B0F17]/80 p-3.5 text-xs transition-colors hover:border-amber-400/40"
                              >
                                <div className="flex items-center justify-between gap-2 font-semibold text-slate-100">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onInspect({ kind: 'club', name: m.home });
                                    }}
                                    className={`truncate hover:underline ${
                                      m.winner === m.home ? 'text-amber-400' : ''
                                    }`}
                                  >
                                    {m.home}
                                  </button>
                                  <span className="rounded border border-white/15 bg-[#121824] px-2 py-0.5 font-mono tabular-nums text-amber-400 shrink-0">
                                    {m.score}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onInspect({ kind: 'club', name: m.away });
                                    }}
                                    className={`truncate text-right hover:underline ${
                                      m.winner === m.away ? 'text-amber-400' : ''
                                    }`}
                                  >
                                    {m.away}
                                  </button>
                                </div>
                                <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-400">
                                  <span className="truncate">
                                    {m.winner ? `Winner: ${m.winner}` : 'Drawn'}
                                    {m.pens ? ` (${m.pens.H}-${m.pens.A}p)` : ''}
                                    {m.motm ? ` · MOTM: ${m.motm}` : ''}
                                  </span>
                                  <span className="font-mono text-[10px] text-amber-300/90 shrink-0">
                                    {formatWeekTag(m, { competition: activeCupData.shortName, stage: roundName })}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </section>
                  )}

                  {/* Custom Cup Groups */}
                  {activeCupData.groups && Object.keys(activeCupData.groups).length > 0 && (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      {Object.keys(activeCupData.groups)
                        .sort()
                        .map((grp) => {
                          const rows = activeCupData.groups![grp] || [];
                          const results = activeCupData.group_results?.[grp] || [];
                          return (
                            <section key={grp} className="rounded-lg border border-white/10 bg-[#121824] p-4">
                              <h3 className="font-display text-sm font-semibold text-slate-100">
                                Group {grp}
                              </h3>
                              <table className="mt-2.5 w-full border-collapse text-left text-xs">
                                <thead>
                                  <tr className="border-b border-white/10 text-slate-400">
                                    <th className="py-1.5 font-medium">Club</th>
                                    <th className="py-1.5 text-right font-medium">P</th>
                                    <th className="py-1.5 text-right font-medium">W</th>
                                    <th className="py-1.5 text-right font-medium">D</th>
                                    <th className="py-1.5 text-right font-medium">L</th>
                                    <th className="py-1.5 text-right font-medium">GD</th>
                                    <th className="py-1.5 text-right font-medium">Pts</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-white/5">
                                  {rows.map((r) => (
                                    <tr key={r.club}>
                                      <td className="py-2 font-medium">
                                        <button
                                          type="button"
                                          onClick={() => onInspect({ kind: 'club', name: r.club })}
                                          className={`hover:underline ${
                                            r.pos <= 2 ? 'text-amber-400 font-semibold' : 'text-slate-200'
                                          }`}
                                        >
                                          {r.club}
                                        </button>
                                      </td>
                                      <td className="py-2 text-right font-mono tabular-nums text-slate-300">{r.P}</td>
                                      <td className="py-2 text-right font-mono tabular-nums text-slate-300">{r.W}</td>
                                      <td className="py-2 text-right font-mono tabular-nums text-slate-400">{r.D}</td>
                                      <td className="py-2 text-right font-mono tabular-nums text-slate-400">{r.L}</td>
                                      <td className="py-2 text-right font-mono tabular-nums text-slate-300">
                                        {r.GF - r.GA >= 0 ? `+${r.GF - r.GA}` : r.GF - r.GA}
                                      </td>
                                      <td className="py-2 text-right font-mono font-bold tabular-nums text-slate-100">
                                        {r.Pts}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>

                              {results.length > 0 && (
                                <div className="mt-3 max-h-56 overflow-y-auto space-y-1 border-t border-white/10 pt-2.5 text-xs">
                                  {results.map((m, idx) => (
                                    <button
                                      key={idx}
                                      type="button"
                                      onClick={() =>
                                        onInspect({
                                          kind: 'match',
                                          match: m,
                                          title: `${activeCupData.shortName} · Group ${grp}`,
                                          subtitle: m.motm ? `MOTM: ${m.motm}` : undefined,
                                        })
                                      }
                                      className="flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-slate-300 transition-colors hover:bg-white/[0.04]"
                                    >
                                      <span className="font-mono text-[10px] text-violet-300/90 shrink-0 w-10 text-left">
                                        {formatWeekTag(m, { competition: activeCupData.shortName })}
                                      </span>
                                      <span className="min-w-0 flex-1 truncate text-right">{m.h}</span>
                                      <span className="rounded border border-white/10 bg-[#0B0F17] px-2 py-0.5 font-mono font-semibold text-amber-400 tabular-nums shrink-0">
                                        {m.sc}
                                      </span>
                                      <span className="min-w-0 flex-1 truncate text-left">{m.a}</span>
                                    </button>
                                  ))}
                                </div>
                              )}
                            </section>
                          );
                        })}
                    </div>
                  )}
                </>
              )}

              {/* Custom Cup Past Winners Archive */}
              <section className="rounded-lg border border-white/10 bg-[#121824] p-5">
                <h2 className="font-display text-base font-semibold text-slate-100">
                  {activeCupData?.name || activeCupConfig?.name || activeCupId} — Past Winners Archive ({customCupPastWinners.length})
                </h2>
                {customCupPastWinners.length === 0 ? (
                  <p className="mt-3 text-xs text-slate-500">
                    No past champions recorded for this cup yet.
                  </p>
                ) : (
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-white/10 text-slate-400">
                          <th className="py-2 pr-3 font-medium">Season</th>
                          <th className="py-2 pr-3 font-medium">Champion</th>
                          <th className="py-2 font-medium">Runner-Up</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {customCupPastWinners.map((row) => (
                          <tr key={row.year} className="hover:bg-white/[0.03]">
                            <td className="py-2 pr-3 font-mono font-bold tabular-nums text-amber-400">
                              {row.year}
                            </td>
                            <td className="py-2 pr-3">
                              <button
                                type="button"
                                onClick={() => onInspect({ kind: 'club', name: row.champion })}
                                className="font-semibold text-amber-300 hover:underline"
                              >
                                {row.champion}
                              </button>
                            </td>
                            <td className="py-2 text-slate-300">
                              {row.runnerUp ? (
                                <button
                                  type="button"
                                  onClick={() => onInspect({ kind: 'club', name: row.runnerUp! })}
                                  className="hover:text-amber-400 hover:underline"
                                >
                                  {row.runnerUp}
                                </button>
                              ) : (
                                '—'
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      )}

      {/* TAB 5: FIFA WORLD CUP */}
      {compTab === 'world_cup' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#121824] px-5 py-3">
            <div className="text-xs text-slate-300">
              <strong className="text-amber-300">FIFA World Cup</strong> · 32 National Teams · Quadrennial Summer Championship
            </div>
            <button
              type="button"
              onClick={() => onInspect({ kind: 'competition', compType: 'world_cup' })}
              className="rounded border border-amber-400/40 bg-amber-400/10 px-3 py-1 text-xs font-semibold text-amber-300 hover:bg-amber-400/20"
            >
              Competition Profile →
            </button>
          </div>
          {!wcData ? (
            <div className="rounded-lg border border-white/10 bg-[#121824] p-6 space-y-2">
              <div className="font-display text-base font-semibold text-slate-100">
                World Cup Scheduled Every 4 Years (Summer Window)
              </div>
              <p className="text-xs text-slate-400">
                Season {digest.year} does not host the World Cup (next scheduled in{' '}
                <span className="font-mono font-semibold text-amber-400">
                  {intlStatus.nextWorldCupYear}
                </span>
                , always separated from the Club World Cup year).
              </p>
            </div>
          ) : (
            <>
              {/* Podium & Awards Banner */}
              <div className="rounded-lg border border-amber-400/30 bg-[#121824] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-medium text-amber-400">
                      World Cup {wcData.year} Champions
                    </div>
                    <button
                      type="button"
                      onClick={() => onInspect({ kind: 'nation', name: wcData.champion })}
                      className="mt-1 inline-flex items-center gap-2 font-display text-2xl font-bold text-slate-100 hover:text-amber-400"
                    >
                      <NationFlag nation={wcData.champion} size="md" />
                      <span>{wcData.champion}</span>
                    </button>
                    <div className="mt-1 text-xs text-slate-400 flex flex-wrap items-center gap-2">
                      <span>Runner-Up:</span>
                      <button
                        type="button"
                        onClick={() => onInspect({ kind: 'nation', name: wcData.runner_up })}
                        className="inline-flex items-center gap-1 text-slate-200 hover:underline"
                      >
                        <NationFlag nation={wcData.runner_up} size="xs" />
                        <span>{wcData.runner_up}</span>
                      </button>
                      <span>· 3rd:</span>
                      <button
                        type="button"
                        onClick={() => onInspect({ kind: 'nation', name: wcData.third_place })}
                        className="inline-flex items-center gap-1 text-slate-200 hover:underline"
                      >
                        <NationFlag nation={wcData.third_place} size="xs" />
                        <span>{wcData.third_place}</span>
                      </button>
                      <span>· 4th:</span>
                      <button
                        type="button"
                        onClick={() => onInspect({ kind: 'nation', name: wcData.fourth_place })}
                        className="inline-flex items-center gap-1 text-slate-300 hover:underline"
                      >
                        <NationFlag nation={wcData.fourth_place} size="xs" />
                        <span>{wcData.fourth_place}</span>
                      </button>
                    </div>
                  </div>
                </div>

                {wcData.awards && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 border-t border-white/10 pt-4">
                    {[
                      {
                        label: 'Golden Ball',
                        item: wcData.awards.golden_ball,
                        meta: wcData.awards.golden_ball
                          ? `${wcData.awards.golden_ball.r.toFixed(2)} avg · ${wcData.awards.golden_ball.g}G ${wcData.awards.golden_ball.a}A`
                          : '',
                      },
                      {
                        label: 'Golden Boot',
                        item: wcData.awards.golden_boot,
                        meta: wcData.awards.golden_boot
                          ? `${wcData.awards.golden_boot.g}G · ${wcData.awards.golden_boot.a}A`
                          : '',
                      },
                      {
                        label: 'Golden Glove',
                        item: wcData.awards.golden_glove,
                        meta: wcData.awards.golden_glove
                          ? `${wcData.awards.golden_glove.cs} CS · ${wcData.awards.golden_glove.saves} SV`
                          : '',
                      },
                      {
                        label: 'Best Young Player',
                        item: wcData.awards.best_young_player,
                        meta: wcData.awards.best_young_player
                          ? `Age ${wcData.awards.best_young_player.age} · ${wcData.awards.best_young_player.r.toFixed(2)} avg`
                          : '',
                      },
                    ].map((aw) => (
                      <div
                        key={aw.label}
                        className="rounded border border-white/10 bg-[#0B0F17]/80 p-3 text-xs"
                      >
                        <div className="text-[10px] uppercase tracking-wider text-slate-500">
                          {aw.label}
                        </div>
                        {aw.item ? (
                          <>
                            <button
                              type="button"
                              onClick={() => onInspect({ kind: 'player', name: aw.item!.name })}
                              className="mt-1 block font-semibold text-amber-300 hover:underline truncate"
                            >
                              {aw.item.name}
                            </button>
                            <div className="text-[11px] text-slate-400 font-mono flex items-center flex-wrap gap-1.5">
                              <button
                                type="button"
                                onClick={() => onInspect({ kind: 'nation', name: aw.item!.nation })}
                                className="inline-flex items-center gap-1 hover:text-white"
                              >
                                <NationFlag nation={aw.item.nation} size="xs" />
                                <span>{aw.item.nation}</span>
                              </button>
                              <span>· {aw.meta}</span>
                            </div>
                          </>
                        ) : (
                          <div className="mt-1 text-slate-500">—</div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Knockout Bracket */}
              <section className="rounded-lg border border-white/10 bg-[#121824] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="font-display text-base font-semibold text-slate-100">
                    Knockout Stage
                  </h2>
                  <div className="flex flex-wrap items-center gap-1 rounded-md border border-white/10 bg-[#0B0F17] p-1">
                    {(
                      [
                        ['R16', 'Round of 16'],
                        ['QF', 'Quarter-Finals'],
                        ['SF', 'Semi-Finals'],
                        ['THIRD_PLACE', '3rd Place'],
                        ['FINAL', 'Final'],
                      ] as const
                    ).map(([rk, lbl]) => (
                      <button
                        key={rk}
                        type="button"
                        onClick={() => setWcRound(rk)}
                        className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                          wcRound === rk
                            ? 'bg-amber-400 text-[#0B0F17] font-semibold'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                  {(wcData.knockout[wcRound] || []).map((km, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() =>
                        onInspect({
                          kind: 'match',
                          match: knockoutToMatchResult(km),
                          title: `World Cup · ${wcRound}`,
                          subtitle: km.motm ? `MOTM: ${km.motm}` : undefined,
                        })
                      }
                      className="flex items-center justify-between rounded-md border border-white/10 bg-[#0B0F17]/75 px-3.5 py-2.5 text-xs hover:border-amber-400/40"
                    >
                      <span className="font-mono text-[10px] text-amber-300/90 shrink-0 w-11 text-left">
                        {formatWeekTag(km, { competition: 'World Cup', stage: wcRound })}
                      </span>
                      <span
                        className={`flex-1 inline-flex items-center justify-end gap-1.5 truncate ${
                          km.winner === km.home ? 'font-bold text-amber-300' : 'text-slate-200'
                        }`}
                      >
                        <NationFlag nation={km.home} size="xs" />
                        <span className="truncate">{km.home}</span>
                      </span>
                      <span className="mx-3 rounded border border-white/10 bg-[#121824] px-2.5 py-1 font-mono font-bold text-amber-400 tabular-nums shrink-0">
                        {km.score}
                        {km.pens ? ` (${km.pens.H}-${km.pens.A}p)` : km.et ? ' ET' : ''}
                      </span>
                      <span
                        className={`flex-1 inline-flex items-center gap-1.5 truncate ${
                          km.winner === km.away ? 'font-bold text-amber-300' : 'text-slate-200'
                        }`}
                      >
                        <NationFlag nation={km.away} size="xs" />
                        <span className="truncate">{km.away}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </section>

              {/* Group Stage Standings & Results */}
              <section className="rounded-lg border border-white/10 bg-[#121824] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="font-display text-base font-semibold text-slate-100">
                    Group Stage (Groups A–H)
                  </h2>
                  <div className="flex flex-wrap items-center gap-1">
                    {Object.keys(wcData.groups).map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setWcGroup(g)}
                        className={`rounded px-2.5 py-1 font-mono text-xs font-semibold ${
                          wcGroup === g
                            ? 'bg-amber-400 text-[#0B0F17]'
                            : 'border border-white/10 bg-[#0B0F17] text-slate-300 hover:text-white'
                        }`}
                      >
                        Grp {g}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                  <div className="lg:col-span-6 overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-white/10 text-left text-slate-500">
                          <th className="py-2 pr-2">#</th>
                          <th className="py-2 pr-2">Nation</th>
                          <th className="py-2 px-1 text-right">P</th>
                          <th className="py-2 px-1 text-right">W</th>
                          <th className="py-2 px-1 text-right">D</th>
                          <th className="py-2 px-1 text-right">L</th>
                          <th className="py-2 px-1 text-right">GD</th>
                          <th className="py-2 pl-2 text-right">Pts</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {(wcData.groups[wcGroup] || []).map((row) => (
                          <tr key={row.club} className="hover:bg-white/[0.03]">
                            <td className="py-2 pr-2 font-mono text-slate-400">{row.pos}</td>
                            <td className="py-2 pr-2">
                              <button
                                type="button"
                                onClick={() => onInspect({ kind: 'nation', name: row.club })}
                                className={`inline-flex items-center gap-1.5 hover:underline font-medium ${
                                  row.pos <= 2 ? 'text-emerald-300' : 'text-slate-200'
                                }`}
                              >
                                <NationFlag nation={row.club} size="xs" />
                                <span>{row.club}</span>
                              </button>
                            </td>
                            <td className="py-2 px-1 text-right font-mono tabular-nums">{row.P}</td>
                            <td className="py-2 px-1 text-right font-mono tabular-nums">{row.W}</td>
                            <td className="py-2 px-1 text-right font-mono tabular-nums">{row.D}</td>
                            <td className="py-2 px-1 text-right font-mono tabular-nums">{row.L}</td>
                            <td className="py-2 px-1 text-right font-mono tabular-nums">
                              {row.GF - row.GA >= 0 ? `+${row.GF - row.GA}` : row.GF - row.GA}
                            </td>
                            <td className="py-2 pl-2 text-right font-mono font-bold text-amber-400 tabular-nums">
                              {row.Pts}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="lg:col-span-6 space-y-1.5">
                    {(wcData.group_results?.[wcGroup] || []).flatMap((wk, wIdx) =>
                      wk.map((m, mIdx) => (
                        <button
                          key={`${wIdx}-${mIdx}`}
                          type="button"
                          onClick={() =>
                            onInspect({
                              kind: 'match',
                              match: m,
                              title: `World Cup · Group ${wcGroup} MD${wIdx + 1}`,
                              subtitle: m.motm ? `MOTM: ${m.motm}` : undefined,
                            })
                          }
                          className="flex w-full items-center justify-between rounded border border-white/5 bg-[#0B0F17]/75 px-3 py-1.5 text-xs hover:border-amber-400/40"
                        >
                          <span className="font-mono text-[10px] text-amber-300/90 w-20 text-left shrink-0">
                            {formatWeekTag(m, { competition: 'World Cup' })} · MD{wIdx + 1}
                          </span>
                          <span className="flex-1 inline-flex items-center justify-end gap-1.5 truncate text-slate-200">
                            <NationFlag nation={m.h} size="xs" />
                            <span className="truncate">{m.h}</span>
                          </span>
                          <span className="mx-2 font-mono font-bold text-amber-400 tabular-nums">
                            {m.sc}
                          </span>
                          <span className="flex-1 inline-flex items-center gap-1.5 truncate text-slate-200">
                            <NationFlag nation={m.a} size="xs" />
                            <span className="truncate">{m.a}</span>
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              </section>
            </>
          )}

          {/* World Cup Past Winners */}
          <section className="rounded-lg border border-white/10 bg-[#121824] p-5">
            <h2 className="font-display text-base font-semibold text-slate-100">
              World Cup Champions Roll ({wcPastWinners.length})
            </h2>
            {wcPastWinners.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">No World Cup tournaments completed yet.</p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-white/10 text-slate-400">
                      <th className="py-2 pr-3">Year</th>
                      <th className="py-2 pr-3">Champion</th>
                      <th className="py-2 pr-3">Runner-Up</th>
                      <th className="py-2 pr-3">Golden Ball</th>
                      <th className="py-2">Golden Boot</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {wcPastWinners.map((w) => (
                      <tr key={w.year} className="hover:bg-white/[0.03]">
                        <td className="py-2 pr-3 font-mono font-bold text-amber-400 tabular-nums">
                          {w.year}
                        </td>
                        <td className="py-2 pr-3">
                          <button
                            type="button"
                            onClick={() => onInspect({ kind: 'nation', name: w.champion })}
                            className="inline-flex items-center gap-1.5 font-semibold text-amber-300 hover:underline"
                          >
                            <NationFlag nation={w.champion} size="xs" />
                            <span>{w.champion}</span>
                          </button>
                        </td>
                        <td className="py-2 pr-3">
                          {w.runnerUp ? (
                            <button
                              type="button"
                              onClick={() => onInspect({ kind: 'nation', name: w.runnerUp! })}
                              className="inline-flex items-center gap-1.5 text-slate-300 hover:underline"
                            >
                              <NationFlag nation={w.runnerUp} size="xs" />
                              <span>{w.runnerUp}</span>
                            </button>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="py-2 pr-3 text-slate-300">
                          {w.awards?.golden_ball ? (
                            <button
                              type="button"
                              onClick={() =>
                                onInspect({ kind: 'player', name: w.awards!.golden_ball!.name })
                              }
                              className="hover:text-amber-300 hover:underline"
                            >
                              {w.awards.golden_ball.name} ({w.awards.golden_ball.nation})
                            </button>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="py-2 text-slate-300">
                          {w.awards?.golden_boot ? (
                            <button
                              type="button"
                              onClick={() =>
                                onInspect({ kind: 'player', name: w.awards!.golden_boot!.name })
                              }
                              className="hover:text-amber-300 hover:underline"
                            >
                              {w.awards.golden_boot.name} ({w.awards.golden_boot.g}G)
                            </button>
                          ) : (
                            '—'
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 6: EUROPEAN NATIONS LEAGUE */}
      {compTab === 'nations_league' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#121824] px-5 py-3">
            <div className="text-xs text-slate-300">
              <strong className="text-sky-300">European Nations League</strong> · 14 European Nations · 2-Year League A/B Promotion &amp; Final Four
            </div>
            <button
              type="button"
              onClick={() => onInspect({ kind: 'competition', compType: 'nations_league' })}
              className="rounded border border-sky-400/40 bg-sky-400/10 px-3 py-1 text-xs font-semibold text-sky-300 hover:bg-sky-400/20"
            >
              Competition Profile →
            </button>
          </div>
          {!enlData ? (
            <div className="rounded-lg border border-white/10 bg-[#121824] p-6 text-xs text-slate-400">
              European Nations League cycle data has not been initialized yet in Season {digest.year}.
            </div>
          ) : (
            <>
              <div className="rounded-lg border border-white/10 bg-[#121824] p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-mono text-sky-400">
                    Cycle {enlData.cycleId} ·{' '}
                    {enlData.phase === 'YEAR_2_FINALS'
                      ? 'Year 2 Finals Completed'
                      : (state.international_cycle?.cycleId === enlData.cycleId &&
                          state.international_cycle.endYear <= digest.year)
                      ? 'Year 2 Group Stage · Finals Week 45'
                      : 'Year 1 Group Stage'}
                  </div>
                  <h2 className="mt-1 font-display text-xl font-bold text-slate-100">
                    {enlData.champion ? (
                      <button
                        type="button"
                        onClick={() => onInspect({ kind: 'nation', name: enlData.champion! })}
                        className="inline-flex items-center gap-2 hover:text-amber-400"
                      >
                        <span>Champion:</span>
                        <NationFlag nation={enlData.champion} size="sm" />
                        <span>{enlData.champion}</span>
                      </button>
                    ) : (
                      '14 European Nations · League A (8) & League B (6)'
                    )}
                  </h2>
                  {(enlData.promoted?.length || enlData.relegated?.length) ? (
                    <div className="mt-1.5 text-xs text-slate-400 flex flex-wrap gap-3">
                      {enlData.promoted?.length ? (
                        <span className="text-emerald-400">
                          Promoted to League A: {enlData.promoted.join(', ')}
                        </span>
                      ) : null}
                      {enlData.relegated?.length ? (
                        <span className="text-red-400">
                          Relegated to League B: {enlData.relegated.join(', ')}
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                </div>
                {enlData.awards && (
                  <div className="flex flex-wrap gap-3 text-xs">
                    {enlData.awards.mvp && (
                      <button
                        type="button"
                        onClick={() => onInspect({ kind: 'player', name: enlData.awards!.mvp!.name })}
                        className="rounded border border-white/10 bg-[#0B0F17] px-3 py-2 text-left hover:border-amber-400/40"
                      >
                        <div className="text-[10px] text-slate-500">MVP</div>
                        <div className="font-semibold text-amber-300">{enlData.awards.mvp.name}</div>
                        <div className="font-mono text-[11px] text-slate-400">
                          {enlData.awards.mvp.nation} · {enlData.awards.mvp.r.toFixed(2)}
                        </div>
                      </button>
                    )}
                    {enlData.awards.top_scorer && (
                      <button
                        type="button"
                        onClick={() =>
                          onInspect({ kind: 'player', name: enlData.awards!.top_scorer!.name })
                        }
                        className="rounded border border-white/10 bg-[#0B0F17] px-3 py-2 text-left hover:border-amber-400/40"
                      >
                        <div className="text-[10px] text-slate-500">Top Scorer</div>
                        <div className="font-semibold text-slate-100">
                          {enlData.awards.top_scorer.name}
                        </div>
                        <div className="font-mono text-[11px] text-slate-400">
                          {enlData.awards.top_scorer.nation} · {enlData.awards.top_scorer.g}G
                        </div>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {enlData.finalFour && (
                <section className="rounded-lg border border-white/10 bg-[#121824] p-5 space-y-3">
                  <h3 className="font-display text-sm font-semibold text-slate-100">Final Four</h3>
                  <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                    {[
                      ...enlData.finalFour.semis.map((m, i) => ({ label: `SF ${i + 1}`, km: m })),
                      ...(enlData.finalFour.third_place
                        ? [{ label: '3rd Place', km: enlData.finalFour.third_place }]
                        : []),
                      { label: 'Final', km: enlData.finalFour.final },
                    ].map(({ label, km }, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() =>
                          onInspect({
                            kind: 'match',
                            match: knockoutToMatchResult(km),
                            title: `European Nations League · ${label}`,
                            subtitle: km.motm ? `MOTM: ${km.motm}` : undefined,
                          })
                        }
                        className="flex items-center justify-between rounded border border-white/10 bg-[#0B0F17]/75 px-3.5 py-2.5 text-xs hover:border-amber-400/40"
                      >
                        <span className="font-mono text-[10px] text-slate-400 w-24 text-left shrink-0">
                          {formatWeekTag(km, { competition: 'European Nations League', stage: label })} · {label}
                        </span>
                        <span className="flex-1 inline-flex items-center justify-end gap-1.5 truncate text-slate-200">
                          <NationFlag nation={km.home} size="xs" />
                          <span className="truncate">{km.home}</span>
                        </span>
                        <span className="mx-3 font-mono font-bold text-amber-400 tabular-nums">
                          {km.score}
                        </span>
                        <span className="flex-1 inline-flex items-center gap-1.5 truncate text-slate-200">
                          <NationFlag nation={km.away} size="xs" />
                          <span className="truncate">{km.away}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {enlData.phase === 'YEAR_1_GROUPS' ? (() => {
                const enlTargetYear =
                  state.international_cycle?.cycleId === enlData.cycleId
                    ? state.international_cycle.endYear
                    : digest.year + 1;
                const aPlayed = Object.values(enlData.leagueA).reduce((s, b) => s + b.matches.length, 0);
                const aTotal = Object.keys(enlData.leagueA).length * 12;
                const bPlayed = Object.values(enlData.leagueB).reduce((s, b) => s + b.matches.length, 0);
                const bTotal = Object.keys(enlData.leagueB).length * 6;
                const isYear2Now = enlTargetYear <= digest.year;
                return (
                  <div className="rounded-lg border border-sky-400/20 bg-sky-500/[0.06] px-4 py-3 text-xs text-slate-300 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-semibold text-sky-300">
                        {isYear2Now ? '2-Year Tournament · Year 2 Final Stretch:' : '2-Year Tournament · Group Stage:'}
                      </span>{' '}
                      {aPlayed + bPlayed} of {aTotal + bTotal} group fixtures played. Remaining matches conclude in{' '}
                      <span className="font-mono text-slate-100">Season {enlTargetYear}</span>{' '}
                      international breaks, followed by the Week 45 Final Four &amp; Promotion/Relegation.
                    </div>
                    <span className="font-mono text-[11px] text-sky-300">
                      League A: {aPlayed}/{aTotal} played · League B: {bPlayed}/{bTotal} played
                    </span>
                  </div>
                );
              })() : (
                <div className="rounded-lg border border-emerald-400/20 bg-emerald-500/[0.05] px-4 py-2.5 text-xs text-slate-300 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <span className="font-semibold text-emerald-300">Cycle Complete:</span> All Year 1 &amp; Year 2 fixtures, Final Four, and Promotion/Relegation settled.
                  </span>
                  <span className="font-mono text-[11px] text-slate-400">
                    Next cycle begins Season {digest.year + 1}–{digest.year + 2}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                {Object.entries(enlData.leagueA).map(([grp, bucket]) => {
                  const activeCycle = state.international_cycle;
                  const cycleMatch = Boolean(activeCycle?.active && activeCycle.cycleId === enlData.cycleId);
                  const upcoming =
                    enlData.phase === 'YEAR_1_GROUPS'
                      ? getGroupUpcomingFixtures(
                          bucket,
                          activeCycle?.nationsLeague?.leagueA?.[grp],
                          cycleMatch,
                          true
                        )
                      : [];
                  const playedCount = bucket.matches.length;
                  return (
                  <section
                    key={`A-${grp}`}
                    className="rounded-lg border border-white/10 bg-[#121824] p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="font-display text-sm font-semibold text-amber-300">
                        League A · Group {grp}
                      </h3>
                      <span className="text-[11px] text-slate-500">Top 2 → Final Four · 4th → Rel.</span>
                    </div>
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-white/10 text-left text-slate-500">
                          <th className="py-1.5">#</th>
                          <th className="py-1.5">Nation</th>
                          <th className="py-1.5 text-right">P</th>
                          <th className="py-1.5 text-right">GD</th>
                          <th className="py-1.5 text-right">Pts</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {bucket.standings.map((row) => (
                          <tr key={row.club}>
                            <td className="py-1.5 font-mono text-slate-400">{row.pos}</td>
                            <td className="py-1.5">
                              <button
                                type="button"
                                onClick={() => onInspect({ kind: 'nation', name: row.club })}
                                className={`inline-flex items-center gap-1.5 hover:underline ${
                                  row.pos <= 2
                                    ? 'text-emerald-300 font-semibold'
                                    : row.pos === 4
                                    ? 'text-red-400'
                                    : 'text-slate-200'
                                }`}
                              >
                                <NationFlag nation={row.club} size="xs" />
                                <span>{row.club}</span>
                              </button>
                            </td>
                            <td className="py-1.5 text-right font-mono tabular-nums">{row.P}</td>
                            <td className="py-1.5 text-right font-mono tabular-nums">
                              {row.GF - row.GA >= 0 ? `+${row.GF - row.GA}` : row.GF - row.GA}
                            </td>
                            <td className="py-1.5 text-right font-mono font-bold text-amber-400 tabular-nums">
                              {row.Pts}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {bucket.matches.length > 0 && (
                      <div className="border-t border-white/10 pt-2.5 space-y-1.5">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Played Matches ({bucket.matches.length})
                        </div>
                        <div className="max-h-40 overflow-y-auto space-y-1">
                          {bucket.matches.map((m, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() =>
                                onInspect({
                                  kind: 'match',
                                  match: m,
                                  title: `ENL League A ${grp}`,
                                  subtitle: m.motm ? `MOTM: ${m.motm}` : undefined,
                                })
                              }
                              className="flex w-full items-center justify-between px-2 py-1 text-xs rounded hover:bg-white/[0.04]"
                            >
                              <span className="font-mono text-[10px] text-amber-300/90 w-11 text-left shrink-0">
                                {formatWeekTag(m, { competition: 'European Nations League' })}
                              </span>
                              <span className="flex-1 text-right truncate text-slate-300">{m.h}</span>
                              <span className="mx-2 font-mono font-bold text-amber-400 tabular-nums">
                                {m.sc}
                              </span>
                              <span className="flex-1 text-left truncate text-slate-300">{m.a}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    {upcoming.length > 0 && (
                      <div className="border-t border-white/10 pt-2.5 space-y-1.5">
                        <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-sky-400">
                          <span>Upcoming Fixtures ({upcoming.length})</span>
                          <span className="font-mono text-slate-500">
                            By Season{' '}
                            {state.international_cycle?.cycleId === enlData.cycleId
                              ? state.international_cycle.endYear
                              : digest.year + 1}
                          </span>
                        </div>
                        <div className="max-h-36 overflow-y-auto space-y-1">
                          {upcoming.map(([hTeam, aTeam], idx) => {
                            const fixIdx = playedCount + idx;
                            const winLabel = fixIdx < 6 ? 'Y1 Break' : fixIdx < 9 ? 'Y2 W1' : 'Y2 W2';
                            return (
                              <div
                                key={`${hTeam}-${aTeam}-${idx}`}
                                className="flex items-center justify-between rounded bg-[#0B0F17]/60 px-2 py-1 text-xs"
                              >
                                <span className="font-mono text-[10px] text-sky-400/80 w-14 shrink-0">
                                  {winLabel}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onInspect({ kind: 'nation', name: hTeam })}
                                  className="flex-1 inline-flex items-center justify-end gap-1.5 truncate text-slate-300 hover:text-amber-300"
                                >
                                  <NationFlag nation={hTeam} size="xs" />
                                  <span className="truncate">{hTeam}</span>
                                </button>
                                <span className="mx-2 font-mono text-[10px] text-slate-500">vs</span>
                                <button
                                  type="button"
                                  onClick={() => onInspect({ kind: 'nation', name: aTeam })}
                                  className="flex-1 inline-flex items-center gap-1.5 truncate text-slate-300 hover:text-amber-300"
                                >
                                  <NationFlag nation={aTeam} size="xs" />
                                  <span className="truncate">{aTeam}</span>
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </section>
                  );
                })}
                {Object.entries(enlData.leagueB).map(([grp, bucket]) => {
                  const activeCycle = state.international_cycle;
                  const cycleMatch = Boolean(activeCycle?.active && activeCycle.cycleId === enlData.cycleId);
                  const upcoming =
                    enlData.phase === 'YEAR_1_GROUPS'
                      ? getGroupUpcomingFixtures(
                          bucket,
                          activeCycle?.nationsLeague?.leagueB?.[grp],
                          cycleMatch,
                          true
                        )
                      : [];
                  const playedCount = bucket.matches.length;
                  return (
                  <section
                    key={`B-${grp}`}
                    className="rounded-lg border border-white/10 bg-[#121824] p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="font-display text-sm font-semibold text-sky-300">
                        League B · Group {grp}
                      </h3>
                      <span className="text-[11px] text-slate-500">1st → Promoted to League A</span>
                    </div>
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-white/10 text-left text-slate-500">
                          <th className="py-1.5">#</th>
                          <th className="py-1.5">Nation</th>
                          <th className="py-1.5 text-right">P</th>
                          <th className="py-1.5 text-right">GD</th>
                          <th className="py-1.5 text-right">Pts</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {bucket.standings.map((row) => (
                          <tr key={row.club}>
                            <td className="py-1.5 font-mono text-slate-400">{row.pos}</td>
                            <td className="py-1.5">
                              <button
                                type="button"
                                onClick={() => onInspect({ kind: 'nation', name: row.club })}
                                className={`inline-flex items-center gap-1.5 hover:underline ${
                                  row.pos === 1 ? 'text-emerald-300 font-semibold' : 'text-slate-200'
                                }`}
                              >
                                <NationFlag nation={row.club} size="xs" />
                                <span>{row.club}</span>
                              </button>
                            </td>
                            <td className="py-1.5 text-right font-mono tabular-nums">{row.P}</td>
                            <td className="py-1.5 text-right font-mono tabular-nums">
                              {row.GF - row.GA >= 0 ? `+${row.GF - row.GA}` : row.GF - row.GA}
                            </td>
                            <td className="py-1.5 text-right font-mono font-bold text-amber-400 tabular-nums">
                              {row.Pts}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {bucket.matches.length > 0 && (
                      <div className="border-t border-white/10 pt-2.5 space-y-1.5">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Played Matches ({bucket.matches.length})
                        </div>
                        <div className="max-h-40 overflow-y-auto space-y-1">
                          {bucket.matches.map((m, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() =>
                                onInspect({
                                  kind: 'match',
                                  match: m,
                                  title: `ENL League B ${grp}`,
                                  subtitle: m.motm ? `MOTM: ${m.motm}` : undefined,
                                })
                              }
                              className="flex w-full items-center justify-between px-2 py-1 text-xs rounded hover:bg-white/[0.04]"
                            >
                              <span className="font-mono text-[10px] text-sky-300/90 w-11 text-left shrink-0">
                                {formatWeekTag(m, { competition: 'European Nations League' })}
                              </span>
                              <span className="flex-1 text-right truncate text-slate-300">{m.h}</span>
                              <span className="mx-2 font-mono font-bold text-amber-400 tabular-nums">
                                {m.sc}
                              </span>
                              <span className="flex-1 text-left truncate text-slate-300">{m.a}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    {upcoming.length > 0 && (
                      <div className="border-t border-white/10 pt-2.5 space-y-1.5">
                        <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-sky-400">
                          <span>Upcoming Fixtures ({upcoming.length})</span>
                          <span className="font-mono text-slate-500">
                            By Season{' '}
                            {state.international_cycle?.cycleId === enlData.cycleId
                              ? state.international_cycle.endYear
                              : digest.year + 1}
                          </span>
                        </div>
                        <div className="max-h-36 overflow-y-auto space-y-1">
                          {upcoming.map(([hTeam, aTeam], idx) => {
                            const fixIdx = playedCount + idx;
                            const winLabel = fixIdx < 3 ? 'Y1 Break' : fixIdx < 5 ? 'Y2 W1' : 'Y2 W2';
                            return (
                              <div
                                key={`${hTeam}-${aTeam}-${idx}`}
                                className="flex items-center justify-between rounded bg-[#0B0F17]/60 px-2 py-1 text-xs"
                              >
                                <span className="font-mono text-[10px] text-sky-400/80 w-14 shrink-0">
                                  {winLabel}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onInspect({ kind: 'nation', name: hTeam })}
                                  className="flex-1 inline-flex items-center justify-end gap-1.5 truncate text-slate-300 hover:text-amber-300"
                                >
                                  <NationFlag nation={hTeam} size="xs" />
                                  <span className="truncate">{hTeam}</span>
                                </button>
                                <span className="mx-2 font-mono text-[10px] text-slate-500">vs</span>
                                <button
                                  type="button"
                                  onClick={() => onInspect({ kind: 'nation', name: aTeam })}
                                  className="flex-1 inline-flex items-center gap-1.5 truncate text-slate-300 hover:text-amber-300"
                                >
                                  <NationFlag nation={aTeam} size="xs" />
                                  <span className="truncate">{aTeam}</span>
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </section>
                  );
                })}
              </div>
            </>
          )}

          {enlPastWinners.length > 0 && (
            <section className="rounded-lg border border-white/10 bg-[#121824] p-5">
              <h3 className="font-display text-sm font-semibold text-slate-100 mb-3">
                European Nations League Champions Roll
              </h3>
              <div className="divide-y divide-white/5 text-xs">
                {enlPastWinners.map((w) => (
                  <div key={w.year} className="flex items-center justify-between py-2">
                    <span className="font-mono text-amber-400 font-bold">{w.year}</span>
                    <button
                      type="button"
                      onClick={() => onInspect({ kind: 'nation', name: w.champion })}
                      className="inline-flex items-center gap-1.5 font-semibold text-slate-100 hover:text-amber-400"
                    >
                      <NationFlag nation={w.champion} size="xs" />
                      <span>{w.champion}</span>
                    </button>
                    <span className="text-slate-400 font-mono">
                      {w.awards?.mvp ? `MVP: ${w.awards.mvp.name}` : '—'}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* TAB 7: ALLOVER WORLD LEAGUE */}
      {compTab === 'allover_league' && (
        <div className="space-y-6">
          {!alloverData ? (
            <div className="rounded-lg border border-white/10 bg-[#121824] p-6 text-xs text-slate-400">
              Allover World League data has not been initialized yet in Season {digest.year}.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#121824] px-5 py-3">
                <div className="text-xs text-slate-300">
                  <strong className="text-emerald-300">Allover World League</strong> · 18 Non-European Nations · 3 Groups of 6 → 8-Team Knockout
                </div>
                <button
                  type="button"
                  onClick={() => onInspect({ kind: 'competition', compType: 'allover_league' })}
                  className="rounded border border-emerald-400/40 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20"
                >
                  Competition Profile →
                </button>
              </div>
              <div className="rounded-lg border border-white/10 bg-[#121824] p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-mono text-emerald-400">
                    Cycle {alloverData.cycleId} ·{' '}
                    {alloverData.phase === 'YEAR_2_FINALS'
                      ? 'Year 2 Finals Completed'
                      : (state.international_cycle?.cycleId === alloverData.cycleId &&
                          state.international_cycle.endYear <= digest.year)
                      ? 'Year 2 Group Stage · Finals Week 45'
                      : 'Year 1 Group Stage'}
                  </div>
                  <h2 className="mt-1 font-display text-xl font-bold text-slate-100">
                    {alloverData.champion ? (
                      <button
                        type="button"
                        onClick={() => onInspect({ kind: 'nation', name: alloverData.champion! })}
                        className="inline-flex items-center gap-2 hover:text-amber-400"
                      >
                        <span>Champion:</span>
                        <NationFlag nation={alloverData.champion} size="sm" />
                        <span>{alloverData.champion}</span>
                      </button>
                    ) : (
                      '18 Non-European Nations · 3 Groups of 6 → Quarter-Finals'
                    )}
                  </h2>
                </div>
                {alloverData.awards && (
                  <div className="flex flex-wrap gap-3 text-xs">
                    {alloverData.awards.mvp && (
                      <button
                        type="button"
                        onClick={() =>
                          onInspect({ kind: 'player', name: alloverData.awards!.mvp!.name })
                        }
                        className="rounded border border-white/10 bg-[#0B0F17] px-3 py-2 text-left hover:border-amber-400/40"
                      >
                        <div className="text-[10px] text-slate-500">MVP</div>
                        <div className="font-semibold text-amber-300">
                          {alloverData.awards.mvp.name}
                        </div>
                        <div className="font-mono text-[11px] text-slate-400">
                          {alloverData.awards.mvp.nation} · {alloverData.awards.mvp.r.toFixed(2)}
                        </div>
                      </button>
                    )}
                    {alloverData.awards.top_scorer && (
                      <button
                        type="button"
                        onClick={() =>
                          onInspect({ kind: 'player', name: alloverData.awards!.top_scorer!.name })
                        }
                        className="rounded border border-white/10 bg-[#0B0F17] px-3 py-2 text-left hover:border-amber-400/40"
                      >
                        <div className="text-[10px] text-slate-500">Top Scorer</div>
                        <div className="font-semibold text-slate-100">
                          {alloverData.awards.top_scorer.name}
                        </div>
                        <div className="font-mono text-[11px] text-slate-400">
                          {alloverData.awards.top_scorer.nation} · {alloverData.awards.top_scorer.g}G
                        </div>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {alloverData.knockout && (
                <section className="rounded-lg border border-white/10 bg-[#121824] p-5 space-y-3">
                  <h3 className="font-display text-sm font-semibold text-slate-100">
                    Knockout Bracket
                  </h3>
                  <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                    {(['QF', 'SF', 'FINAL'] as const).flatMap((rk) =>
                      (alloverData.knockout![rk] || []).map((km, idx) => (
                        <button
                          key={`${rk}-${idx}`}
                          type="button"
                          onClick={() =>
                            onInspect({
                              kind: 'match',
                              match: knockoutToMatchResult(km),
                              title: `Allover World League · ${rk}`,
                              subtitle: km.motm ? `MOTM: ${km.motm}` : undefined,
                            })
                          }
                          className="flex items-center justify-between rounded border border-white/10 bg-[#0B0F17]/75 px-3.5 py-2.5 text-xs hover:border-amber-400/40"
                        >
                          <span className="font-mono text-[10px] text-slate-400 w-20 text-left shrink-0">
                            {formatWeekTag(km, { competition: 'Allover World League', stage: rk })} · {rk}
                          </span>
                          <span className="flex-1 inline-flex items-center justify-end gap-1.5 truncate text-slate-200">
                            <NationFlag nation={km.home} size="xs" />
                            <span className="truncate">{km.home}</span>
                          </span>
                          <span className="mx-3 font-mono font-bold text-amber-400 tabular-nums">
                            {km.score}
                          </span>
                          <span className="flex-1 inline-flex items-center gap-1.5 truncate text-slate-200">
                            <NationFlag nation={km.away} size="xs" />
                            <span className="truncate">{km.away}</span>
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </section>
              )}

              {alloverData.phase === 'YEAR_1_GROUPS' ? (() => {
                const allTargetYear =
                  state.international_cycle?.cycleId === alloverData.cycleId
                    ? state.international_cycle.endYear
                    : digest.year + 1;
                const grpArr = Object.values(alloverData.groups);
                const played = grpArr.reduce((s, b) => s + b.matches.length, 0);
                const total = grpArr.length * 15;
                const isYear2Now = allTargetYear <= digest.year;
                return (
                  <div className="rounded-lg border border-emerald-400/20 bg-emerald-500/[0.06] px-4 py-3 text-xs text-slate-300 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-semibold text-emerald-300">
                        {isYear2Now ? '2-Year Tournament · Year 2 Final Stretch:' : '2-Year Tournament · Group Stage:'}
                      </span>{' '}
                      {played} of {total} group fixtures played. Final group matches conclude in{' '}
                      <span className="font-mono text-slate-100">Season {allTargetYear}</span>,{' '}
                      followed by the Week 45 8-team QF → SF → Final Knockout Bracket.
                    </div>
                    <span className="font-mono text-[11px] text-emerald-300">
                      {played}/{total} played · {Math.max(0, total - played)} upcoming
                    </span>
                  </div>
                );
              })() : (
                <div className="rounded-lg border border-emerald-400/20 bg-emerald-500/[0.05] px-4 py-2.5 text-xs text-slate-300 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <span className="font-semibold text-emerald-300">Cycle Complete:</span> All 15 group matches per group and the QF–Final knockout bracket have concluded.
                  </span>
                  <span className="font-mono text-[11px] text-slate-400">
                    Next cycle begins Season {digest.year + 1}–{digest.year + 2}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
                {Object.entries(alloverData.groups).map(([grp, bucket]) => {
                  const activeCycle = state.international_cycle;
                  const cycleMatch = Boolean(activeCycle?.active && activeCycle.cycleId === alloverData.cycleId);
                  const upcoming =
                    alloverData.phase === 'YEAR_1_GROUPS'
                      ? getGroupUpcomingFixtures(
                          bucket,
                          activeCycle?.alloverLeague?.groups?.[grp],
                          cycleMatch,
                          false
                        )
                      : [];
                  const playedCount = bucket.matches.length;
                  return (
                  <section
                    key={grp}
                    className="rounded-lg border border-white/10 bg-[#121824] p-4 space-y-3"
                  >
                    <h3 className="font-display text-sm font-semibold text-emerald-300">
                      Group {grp}
                    </h3>
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-white/10 text-left text-slate-500">
                          <th className="py-1.5">#</th>
                          <th className="py-1.5">Nation</th>
                          <th className="py-1.5 text-right">P</th>
                          <th className="py-1.5 text-right">GD</th>
                          <th className="py-1.5 text-right">Pts</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {bucket.standings.map((row) => (
                          <tr key={row.club}>
                            <td className="py-1.5 font-mono text-slate-400">{row.pos}</td>
                            <td className="py-1.5">
                              <button
                                type="button"
                                onClick={() => onInspect({ kind: 'nation', name: row.club })}
                                className={`inline-flex items-center gap-1.5 hover:underline ${
                                  row.pos <= 2
                                    ? 'text-emerald-300 font-semibold'
                                    : row.pos === 3
                                    ? 'text-amber-300'
                                    : 'text-slate-200'
                                }`}
                              >
                                <NationFlag nation={row.club} size="xs" />
                                <span>{row.club}</span>
                              </button>
                            </td>
                            <td className="py-1.5 text-right font-mono tabular-nums">{row.P}</td>
                            <td className="py-1.5 text-right font-mono tabular-nums">
                              {row.GF - row.GA >= 0 ? `+${row.GF - row.GA}` : row.GF - row.GA}
                            </td>
                            <td className="py-1.5 text-right font-mono font-bold text-amber-400 tabular-nums">
                              {row.Pts}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {bucket.matches.length > 0 && (
                      <div className="border-t border-white/10 pt-2.5 space-y-1.5">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Played Matches ({bucket.matches.length})
                        </div>
                        <div className="max-h-40 overflow-y-auto space-y-1">
                          {bucket.matches.map((m, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() =>
                                onInspect({
                                  kind: 'match',
                                  match: m,
                                  title: `Allover World League · Group ${grp}`,
                                  subtitle: m.motm ? `MOTM: ${m.motm}` : undefined,
                                })
                              }
                              className="flex w-full items-center justify-between px-2 py-1 text-xs rounded hover:bg-white/[0.04]"
                            >
                              <span className="font-mono text-[10px] text-emerald-300/90 w-11 text-left shrink-0">
                                {formatWeekTag(m, { competition: 'Allover World League' })}
                              </span>
                              <span className="flex-1 text-right truncate text-slate-300">{m.h}</span>
                              <span className="mx-2 font-mono font-bold text-amber-400 tabular-nums">
                                {m.sc}
                              </span>
                              <span className="flex-1 text-left truncate text-slate-300">{m.a}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    {upcoming.length > 0 && (
                      <div className="border-t border-white/10 pt-2.5 space-y-1.5">
                        <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
                          <span>Upcoming Fixtures ({upcoming.length})</span>
                          <span className="font-mono text-slate-500">
                            By Season{' '}
                            {state.international_cycle?.cycleId === alloverData.cycleId
                              ? state.international_cycle.endYear
                              : digest.year + 1}
                          </span>
                        </div>
                        <div className="max-h-36 overflow-y-auto space-y-1">
                          {upcoming.map(([hTeam, aTeam], idx) => {
                            const fixIdx = playedCount + idx;
                            const winLabel = fixIdx < 9 ? 'Y1 Break' : fixIdx < 12 ? 'Y2 W1' : 'Y2 W2';
                            return (
                              <div
                                key={`${hTeam}-${aTeam}-${idx}`}
                                className="flex items-center justify-between rounded bg-[#0B0F17]/60 px-2 py-1 text-xs"
                              >
                                <span className="font-mono text-[10px] text-emerald-400/80 w-14 shrink-0">
                                  {winLabel}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onInspect({ kind: 'nation', name: hTeam })}
                                  className="flex-1 inline-flex items-center justify-end gap-1.5 truncate text-slate-300 hover:text-amber-300"
                                >
                                  <NationFlag nation={hTeam} size="xs" />
                                  <span className="truncate">{hTeam}</span>
                                </button>
                                <span className="mx-2 font-mono text-[10px] text-slate-500">vs</span>
                                <button
                                  type="button"
                                  onClick={() => onInspect({ kind: 'nation', name: aTeam })}
                                  className="flex-1 inline-flex items-center gap-1.5 truncate text-slate-300 hover:text-amber-300"
                                >
                                  <NationFlag nation={aTeam} size="xs" />
                                  <span className="truncate">{aTeam}</span>
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </section>
                  );
                })}
              </div>
            </>
          )}

          {alloverPastWinners.length > 0 && (
            <section className="rounded-lg border border-white/10 bg-[#121824] p-5">
              <h3 className="font-display text-sm font-semibold text-slate-100 mb-3">
                Allover World League Champions Roll
              </h3>
              <div className="divide-y divide-white/5 text-xs">
                {alloverPastWinners.map((w) => (
                  <div key={w.year} className="flex items-center justify-between py-2">
                    <span className="font-mono text-amber-400 font-bold">{w.year}</span>
                    <button
                      type="button"
                      onClick={() => onInspect({ kind: 'nation', name: w.champion })}
                      className="inline-flex items-center gap-1.5 font-semibold text-slate-100 hover:text-amber-400"
                    >
                      <NationFlag nation={w.champion} size="xs" />
                      <span>{w.champion}</span>
                    </button>
                    <span className="text-slate-400 font-mono">
                      {w.awards?.mvp ? `MVP: ${w.awards.mvp.name}` : '—'}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* TAB 8: FIFA WORLD RANKINGS */}
      {compTab === 'fifa_rankings' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                'ALL',
                'Europe',
                'South America',
                'Africa',
                'Asia',
                'North/Central America',
              ] as const
            ).map((conf) => (
              <button
                key={conf}
                type="button"
                onClick={() => setFifaConfFilter(conf)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                  fifaConfFilter === conf
                    ? 'bg-amber-400 text-[#0B0F17] font-semibold'
                    : 'border border-white/10 bg-[#121824] text-slate-300 hover:text-white'
                }`}
              >
                {conf === 'ALL' ? `All Nations (${worldNationRanks.length})` : conf}
              </button>
            ))}
          </div>

          <section className="rounded-lg border border-white/10 bg-[#121824] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-slate-400">
                    <th className="py-2.5 px-3">Rank</th>
                    <th className="py-2.5 px-3">Nation</th>
                    <th className="py-2.5 px-3">Confederation</th>
                    <th className="py-2.5 px-3">Domestic League</th>
                    <th className="py-2.5 px-3">Regional League</th>
                    <th className="py-2.5 px-3">Manager &amp; Style</th>
                    <th className="py-2.5 px-3 text-right">Titles</th>
                    <th className="py-2.5 px-3 text-right">Elo Pts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {worldNationRanks
                    .filter(
                      (n) => fifaConfFilter === 'ALL' || n.confederation === fifaConfFilter
                    )
                    .map((n) => (
                      <tr
                        key={n.name}
                        onClick={() => onInspect({ kind: 'nation', name: n.name })}
                        className="cursor-pointer hover:bg-white/[0.04]"
                      >
                        <td className="py-2.5 px-3 font-mono font-bold text-amber-400 tabular-nums">
                          #{n.rank}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-100">
                          <span className="inline-flex items-center gap-1.5">
                            <NationFlag nation={n.name} size="xs" />
                            <span>{n.name}</span>
                            <span className="font-mono text-[11px] text-slate-500">{n.code}</span>
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-300">{n.confederation}</td>
                        <td className="py-2.5 px-3">
                          {n.domesticLeague && state.players?.[n.domesticLeague] ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onInspect({ kind: 'league', code: n.domesticLeague! });
                              }}
                              className="font-mono text-emerald-400 hover:underline"
                            >
                              {n.domesticLeague}
                            </button>
                          ) : (
                            <span className="text-slate-500">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-mono">
                          {n.confederation === 'Europe' ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setCompTab('nations_league');
                              }}
                              className="text-sky-400 hover:underline"
                            >
                              ENL League {n.division || 'B'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setCompTab('allover_league');
                              }}
                              className="text-emerald-400 hover:underline"
                            >
                              {n.awlGroup ? `Allover · Grp ${n.awlGroup}` : 'Allover League'}
                            </button>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-slate-400">
                          {n.manager} · <span className="text-slate-300">{n.style}</span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-300">
                          {n.worldCupTitles > 0 ? `${n.worldCupTitles} WC ` : ''}
                          {n.nationsLeagueTitles > 0 ? `${n.nationsLeagueTitles} ENL ` : ''}
                          {n.alloverLeagueTitles > 0 ? `${n.alloverLeagueTitles} AWL` : ''}
                          {n.worldCupTitles + n.nationsLeagueTitles + n.alloverLeagueTitles === 0
                            ? '0'
                            : ''}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-100 tabular-nums">
                          {Math.round(n.points)}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

function activeArchiveLgSafe(lg: string): string {
  return lg;
}
