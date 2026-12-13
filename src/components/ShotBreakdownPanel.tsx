import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Download, RefreshCw, Square, Upload } from 'lucide-react';
import { downloadCsvFile } from '../utils/exportFiles';
import {
  ALL_GOAL_TYPES,
  computeGoalDnaReport,
} from '../utils/universeObservatory';
import {
  SHOT_COMP_BUCKET_OPTIONS,
  aggregateShotArchives,
  loadMultiSeasonShotArchives,
  summarizeSeasonWithIntl,
  type AggregatedShotReport,
  type BucketShotCounts,
  type SeasonShotArchive,
  type ShotCompBucket,
  type ShotTypeBreakdownRow,
} from '../utils/shotAnalytics';
import type {
  GoalType,
  InspectorTarget,
  MatchesDatabase,
  StateFile,
  YearbookDigest,
} from '../types/gcff';

interface ShotBreakdownPanelProps {
  state: StateFile;
  matchesDb: MatchesDatabase | null;
  digest?: YearbookDigest | null;
  saveId?: string;
  years?: number[];
  onInspect: (target: InspectorTarget) => void;
  onAttachMatchesFile?: (file: File) => void;
}

type ShotScope = 'season' | 'all_seasons' | 'range';
type ShotSortCol =
  | 'shots'
  | 'goals'
  | 'wasted'
  | 'conversionPct'
  | 'onTargetPct'
  | 'saved'
  | 'offTarget';

export function ShotBreakdownPanel({
  state,
  matchesDb,
  digest = null,
  saveId,
  years = [],
  onInspect,
  onAttachMatchesFile,
}: ShotBreakdownPanelProps) {
  const currentYear = state.meta?.year || digest?.year || 2026;
  const availableYears = useMemo(
    () =>
      years.length > 0
        ? Array.from(new Set(years)).sort((a, b) => a - b)
        : [currentYear],
    [years, currentYear]
  );
  const canMultiSeason = availableYears.length > 1 && Boolean(saveId);

  const [scope, setScope] = useState<ShotScope>('season');
  const [rangeFrom, setRangeFrom] = useState<number>(availableYears[0] || currentYear);
  const [rangeTo, setRangeTo] = useState<number>(availableYears[availableYears.length - 1] || currentYear);
  const [bucket, setBucket] = useState<ShotCompBucket>('all');
  const [includeFriendlies, setIncludeFriendlies] = useState<boolean>(true);
  const [sortCol, setSortCol] = useState<ShotSortCol>('shots');
  const [sortAsc, setSortAsc] = useState<boolean>(false);
  const [selectedType, setSelectedType] = useState<GoalType>('Bicycle Kick');
  const [specialistMode, setSpecialistMode] = useState<'goals' | 'attempts'>('attempts');
  const [specialistScope, setSpecialistScope] = useState<'season' | 'career'>('season');

  const [multiArchives, setMultiArchives] = useState<
    Array<{ archive: SeasonShotArchive; intlOther?: BucketShotCounts }> | null
  >(null);
  const [scanning, setScanning] = useState<boolean>(false);
  const [scanProgress, setScanProgress] = useState<{ done: number; total: number; yr: number } | null>(null);
  const [scanKeyLoaded, setScanKeyLoaded] = useState<string>('');
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setRangeFrom((prev) => (availableYears.includes(prev) ? prev : availableYears[0] || currentYear));
    setRangeTo((prev) =>
      availableYears.includes(prev) ? prev : availableYears[availableYears.length - 1] || currentYear
    );
  }, [availableYears, currentYear]);

  useEffect(() => {
    setSpecialistScope(scope === 'season' ? 'season' : 'career');
  }, [scope]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const targetYears = useMemo(() => {
    if (scope === 'season') return [currentYear];
    if (scope === 'all_seasons') return availableYears;
    const lo = Math.min(rangeFrom, rangeTo);
    const hi = Math.max(rangeFrom, rangeTo);
    const filtered = availableYears.filter((y) => y >= lo && y <= hi);
    return filtered.length > 0 ? filtered : [currentYear];
  }, [scope, currentYear, availableYears, rangeFrom, rangeTo]);

  const targetKey = `${saveId || 'local'}::${scope}::${targetYears.join(',')}::${
    matchesDb ? 'db' : 'nodb'
  }`;

  const runMultiSeasonScan = async (forceRefresh = false) => {
    if (!forceRefresh && scanKeyLoaded === targetKey && multiArchives) return;
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setScanning(true);
    setScanProgress({ done: 0, total: targetYears.length, yr: targetYears[0] || currentYear });
    try {
      const res = await loadMultiSeasonShotArchives({
        saveId,
        years: targetYears,
        currentYear,
        currentMatchesDb: matchesDb,
        currentState: state,
        signal: ctrl.signal,
        onProgress: (done, total, yr) => {
          setScanProgress({ done, total, yr });
        },
      });
      if (!ctrl.signal.aborted) {
        setMultiArchives(res);
        setScanKeyLoaded(targetKey);
      }
    } finally {
      if (!ctrl.signal.aborted) {
        setScanning(false);
        setScanProgress(null);
      }
    }
  };

  useEffect(() => {
    if (scope === 'season') {
      abortRef.current?.abort();
      setScanning(false);
      setScanProgress(null);
      return;
    }
    void runMultiSeasonScan(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, targetKey]);

  const currentSeasonArchive = useMemo(() => {
    if (!matchesDb) return null;
    return [summarizeSeasonWithIntl(matchesDb, currentYear, state)];
  }, [matchesDb, currentYear, state]);

  const report: AggregatedShotReport | null = useMemo(() => {
    const source =
      scope === 'season'
        ? currentSeasonArchive
        : scanKeyLoaded === targetKey && multiArchives
        ? multiArchives
        : currentSeasonArchive;
    if (!source) return null;
    return aggregateShotArchives(source, bucket, includeFriendlies, state);
  }, [scope, currentSeasonArchive, scanKeyLoaded, targetKey, multiArchives, bucket, includeFriendlies, state]);

  const sortedRows = useMemo<ShotTypeBreakdownRow[]>(() => {
    if (!report) return [];
    const list = [...report.rows];
    list.sort((a, b) => {
      const va = a[sortCol];
      const vb = b[sortCol];
      if (va === vb) return b.shots - a.shots || b.allDbGoals - a.allDbGoals;
      return sortAsc ? va - vb : vb - va;
    });
    return list;
  }, [report, sortCol, sortAsc]);

  const selectedRow = useMemo(
    () => sortedRows.find((r) => r.shotType === selectedType) || sortedRows[0] || null,
    [sortedRows, selectedType]
  );

  const goalDna = useMemo(
    () => computeGoalDnaReport(state, matchesDb ?? null, digest),
    [state, matchesDb, digest]
  );

  const activeSpecialists = useMemo(() => {
    const pool =
      specialistMode === 'attempts'
        ? goalDna.attemptLeadersByType[selectedType]?.[specialistScope] || []
        : goalDna.specialistsByType[selectedType]?.[specialistScope] || [];
    if (pool.length > 0) return pool;
    // Fallback to goal scorers if shot_types not yet populated on players
    return goalDna.specialistsByType[selectedType]?.[specialistScope] || [];
  }, [goalDna, specialistMode, specialistScope, selectedType]);

  const matchingIconic = useMemo(
    () => goalDna.iconicGoalsByType[selectedType] || [],
    [goalDna, selectedType]
  );

  const toggleSort = (col: ShotSortCol) => {
    if (sortCol === col) setSortAsc((p) => !p);
    else {
      setSortCol(col);
      setSortAsc(false);
    }
  };

  const renderSortIcon = (col: ShotSortCol) => {
    if (sortCol !== col) return null;
    return sortAsc ? (
      <ArrowUp className="inline h-3 w-3 ml-1 text-amber-400" />
    ) : (
      <ArrowDown className="inline h-3 w-3 ml-1 text-amber-400" />
    );
  };

  const handleExportCsv = () => {
    if (!report) return;
    const headers = [
      'Shot Type',
      'Spectacular',
      'Attempts',
      'Share %',
      'On Target',
      'On Target %',
      'Saved by GK',
      'Off Target / Blocked',
      'Goals (Tracked)',
      'Wasted',
      'Success / Conversion %',
      'All DB Goals (Incl. Legacy)',
    ];
    const rows = sortedRows.map((r) => [
      r.shotType,
      r.isSpectacular ? 'Yes' : 'No',
      r.shots,
      r.sharePct.toFixed(1),
      r.onTarget,
      r.onTargetPct.toFixed(1),
      r.saved,
      r.offTarget,
      r.goals,
      r.wasted,
      r.conversionPct.toFixed(1),
      r.allDbGoals,
    ]);
    downloadCsvFile(
      `gcff_shots_breakdown_${scope}_${bucket}_s${currentYear}.csv`,
      headers,
      rows
    );
  };

  if (!matchesDb && availableYears.length <= 1) {
    return (
      <div className="rounded-lg border border-white/10 bg-[#121824] p-8 text-center space-y-3">
        <div className="text-sm font-semibold text-slate-200">
          No match database loaded for Season {currentYear}
        </div>
        <p className="text-xs text-slate-400 max-w-md mx-auto">
          Simulate matches or attach a matches database file to analyze every shot attempt, saved chance, and conversion rate across shot types.
        </p>
        {onAttachMatchesFile && (
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-amber-400/40 bg-amber-400/10 px-3 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-400/20">
            <Upload className="h-3.5 w-3.5" />
            Attach Matches JSON
            <input
              type="file"
              accept=".json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onAttachMatchesFile(f);
              }}
            />
          </label>
        )}
      </div>
    );
  }

  const maxAttempts = Math.max(1, ...sortedRows.map((r) => r.shots));

  return (
    <div className="space-y-5">
      {/* Control Header */}
      <div className="rounded-lg border border-white/10 bg-[#121824] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-100">
              Shots Breakdown &amp; Conversion Matrix
            </h2>
            <p className="text-xs text-slate-400">
              Every shot attempt logged from matches in the database — compare attempts, saved vs off-target waste, and real conversion rates by shot type
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {/* Scope switcher */}
            <div className="inline-flex items-center rounded-md border border-white/10 bg-[#0B0F17] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setScope('season')}
                className={`rounded px-2.5 py-1 font-medium whitespace-nowrap transition-colors ${
                  scope === 'season'
                    ? 'bg-amber-400 text-[#0B0F17] font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Season {currentYear}
              </button>
              {canMultiSeason && (
                <>
                  <button
                    type="button"
                    onClick={() => setScope('all_seasons')}
                    className={`rounded px-2.5 py-1 font-medium whitespace-nowrap transition-colors ${
                      scope === 'all_seasons'
                        ? 'bg-amber-400 text-[#0B0F17] font-semibold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    All Seasons ({availableYears.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setScope('range')}
                    className={`rounded px-2.5 py-1 font-medium whitespace-nowrap transition-colors ${
                      scope === 'range'
                        ? 'bg-amber-400 text-[#0B0F17] font-semibold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Year Range
                  </button>
                </>
              )}
            </div>

            {scope !== 'season' && canMultiSeason && (
              scanning ? (
                <button
                  type="button"
                  onClick={() => {
                    abortRef.current?.abort();
                    setScanning(false);
                    setScanProgress(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-red-500/40 bg-red-500/15 px-2.5 py-1 text-xs font-medium text-red-200 hover:bg-red-500/25 whitespace-nowrap"
                >
                  <Square className="h-3 w-3" /> Stop
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void runMultiSeasonScan(true)}
                  className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1 text-xs font-medium text-slate-300 hover:text-white hover:border-white/25 whitespace-nowrap"
                >
                  <RefreshCw className="h-3 w-3" /> Rescan
                </button>
              )
            )}

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={!report}
              className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1 text-xs font-medium text-slate-300 hover:text-white hover:border-white/25 disabled:opacity-40 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" /> CSV
            </button>
          </div>
        </div>

        {/* Filter Row */}
        <div className="flex flex-wrap items-center gap-3 border-t border-white/10 pt-3 text-xs">
          {scope === 'range' && canMultiSeason && (
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400">From</span>
              <select
                value={rangeFrom}
                onChange={(e) => setRangeFrom(Number(e.target.value))}
                aria-label="Start season"
                className="rounded border border-white/10 bg-[#0B0F17] px-2 py-1 font-mono text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
              >
                {availableYears.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
              <span className="text-slate-400">to</span>
              <select
                value={rangeTo}
                onChange={(e) => setRangeTo(Number(e.target.value))}
                aria-label="End season"
                className="rounded border border-white/10 bg-[#0B0F17] px-2 py-1 font-mono text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
              >
                {availableYears.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex items-center gap-2">
            <span className="text-slate-400">Competition:</span>
            <select
              value={bucket}
              onChange={(e) => setBucket(e.target.value as ShotCompBucket)}
              aria-label="Competition filter"
              className="rounded border border-white/10 bg-[#0B0F17] px-2.5 py-1 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
            >
              {SHOT_COMP_BUCKET_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {bucket === 'all' && (
            <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeFriendlies}
                onChange={(e) => setIncludeFriendlies(e.target.checked)}
                className="rounded border-white/20 bg-[#0B0F17] accent-amber-400"
              />
              <span>Include Friendlies</span>
            </label>
          )}

          {report && (
            <div className="ml-auto font-mono text-[11px] text-slate-400 tabular-nums">
              {report.seasonsScanned.length > 1
                ? `${report.seasonsScanned[0]}–${report.seasonsScanned[report.seasonsScanned.length - 1]} (${report.seasonsScanned.length} seasons)`
                : `Season ${report.seasonsScanned[0] || currentYear}`}{' '}
              · {report.totalMatches.toLocaleString()} matches
            </div>
          )}
        </div>

        {/* Multi-season scan progress */}
        {scanning && scanProgress && (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
              <span>Scanning season {scanProgress.yr} matches from database...</span>
              <span>
                {scanProgress.done}/{scanProgress.total}
              </span>
            </div>
            <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full bg-amber-400 transition-all duration-150"
                style={{
                  width: `${Math.round(
                    (scanProgress.done / Math.max(1, scanProgress.total)) * 100
                  )}%`,
                }}
              />
            </div>
          </div>
        )}
      </div>

      {report && (
        <>
          {/* KPI Strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div className="rounded-lg border border-white/10 bg-[#121824] p-3.5">
              <div className="text-[11px] text-slate-400">Tracked Shots</div>
              <div className="mt-1 font-mono text-xl font-bold text-slate-100 tabular-nums">
                {report.trackedShots.toLocaleString()}
              </div>
              <div className="mt-0.5 text-[10px] font-mono text-slate-500 tabular-nums">
                {report.totalShots.toLocaleString()} total DB shots
              </div>
            </div>

            <div className="rounded-lg border border-white/10 bg-[#121824] p-3.5">
              <div className="text-[11px] text-slate-400">On Target</div>
              <div className="mt-1 font-mono text-xl font-bold text-sky-300 tabular-nums">
                {report.trackedSot.toLocaleString()}
              </div>
              <div className="mt-0.5 text-[10px] font-mono text-slate-400 tabular-nums">
                {report.onTargetPct.toFixed(1)}% shot accuracy
              </div>
            </div>

            <div className="rounded-lg border border-white/10 bg-[#121824] p-3.5">
              <div className="text-[11px] text-slate-400">Goals Converted</div>
              <div className="mt-1 font-mono text-xl font-bold text-emerald-400 tabular-nums">
                {report.trackedGoals.toLocaleString()}
              </div>
              <div className="mt-0.5 text-[10px] font-mono text-emerald-300/80 tabular-nums">
                {report.conversionPct.toFixed(1)}% conversion rate
              </div>
            </div>

            <div className="rounded-lg border border-white/10 bg-[#121824] p-3.5">
              <div className="text-[11px] text-slate-400">Shots Wasted</div>
              <div className="mt-1 font-mono text-xl font-bold text-amber-300 tabular-nums">
                {report.trackedWasted.toLocaleString()}
              </div>
              <div className="mt-0.5 text-[10px] font-mono text-slate-400 tabular-nums">
                {report.trackedSaved.toLocaleString()} saved · {report.trackedOffTarget.toLocaleString()} off/blk
              </div>
            </div>

            <div className="rounded-lg border border-white/10 bg-[#121824] p-3.5">
              <div className="text-[11px] text-slate-400">Tracked Coverage</div>
              <div className="mt-1 font-mono text-xl font-bold text-slate-100 tabular-nums">
                {report.trackedMatches.toLocaleString()}
                <span className="text-xs font-normal text-slate-500">
                  /{report.totalMatches.toLocaleString()}
                </span>
              </div>
              <div className="mt-0.5 text-[10px] font-mono text-slate-400 tabular-nums">
                {report.totalMatches > 0
                  ? `${((report.trackedMatches / report.totalMatches) * 100).toFixed(0)}% matches with shot types`
                  : 'No matches yet'}
              </div>
            </div>
          </div>

          {/* Factual Legacy Coverage Notice when untracked matches exist */}
          {report.untrackedMatches > 0 && (
            <div className="rounded-md border border-white/10 bg-[#0B0F17] px-4 py-2.5 text-xs text-slate-400 flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong className="text-slate-200">{report.untrackedMatches.toLocaleString()}</strong> older match
                {report.untrackedMatches === 1 ? '' : 'es'} in this selection pre-date shot-type tracking (aggregate totals only:{' '}
                <span className="font-mono text-slate-300 tabular-nums">
                  {(report.totalShots - report.trackedShots).toLocaleString()}
                </span>{' '}
                shots /{' '}
                <span className="font-mono text-slate-300 tabular-nums">
                  {(report.totalGoals - report.trackedGoals).toLocaleString()}
                </span>{' '}
                goals). Conversion &amp; waste rates below are calculated strictly over tracked matches.
              </span>
            </div>
          )}

          {/* Main 12-Col Matrix + Selected Shot-Type Inspector */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Left 7 Cols: Sortable 15-Type Table */}
            <section className="lg:col-span-7 overflow-hidden rounded-lg border border-white/10 bg-[#121824]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
                <h3 className="font-display text-sm font-semibold text-slate-100">
                  All 15 Shot Archetypes
                </h3>
                <span className="text-[11px] text-slate-400">
                  Click any row to inspect specialists &amp; wasted attempts
                </span>
              </div>

              {report.trackedShots === 0 && report.totalGoals === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  No matches found for this competition filter yet. Simulate fixtures to populate shot-type telemetry.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/10 bg-white/[0.02] text-slate-400 select-none">
                        <th className="py-2.5 pl-4 pr-2 font-medium">Shot Type</th>
                        <th
                          onClick={() => toggleSort('shots')}
                          className="py-2.5 px-2 text-right font-medium cursor-pointer hover:text-white whitespace-nowrap"
                        >
                          Att {renderSortIcon('shots')}
                        </th>
                        <th
                          onClick={() => toggleSort('onTargetPct')}
                          className="py-2.5 px-2 text-right font-medium cursor-pointer hover:text-white whitespace-nowrap"
                        >
                          SoT {renderSortIcon('onTargetPct')}
                        </th>
                        <th
                          onClick={() => toggleSort('saved')}
                          className="py-2.5 px-2 text-right font-medium cursor-pointer hover:text-white whitespace-nowrap"
                        >
                          Saved {renderSortIcon('saved')}
                        </th>
                        <th
                          onClick={() => toggleSort('offTarget')}
                          className="py-2.5 px-2 text-right font-medium cursor-pointer hover:text-white whitespace-nowrap"
                        >
                          Off {renderSortIcon('offTarget')}
                        </th>
                        <th
                          onClick={() => toggleSort('goals')}
                          className="py-2.5 px-2 text-right font-medium cursor-pointer hover:text-white whitespace-nowrap"
                        >
                          Goals {renderSortIcon('goals')}
                        </th>
                        <th
                          onClick={() => toggleSort('wasted')}
                          className="py-2.5 px-2 text-right font-medium cursor-pointer hover:text-white whitespace-nowrap"
                        >
                          Wasted {renderSortIcon('wasted')}
                        </th>
                        <th
                          onClick={() => toggleSort('conversionPct')}
                          className="py-2.5 pl-2 pr-4 text-right font-medium cursor-pointer hover:text-white whitespace-nowrap"
                        >
                          Success % {renderSortIcon('conversionPct')}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {sortedRows.map((row) => {
                        const isSel = selectedType === row.shotType;
                        const attBarW = Math.max(
                          row.shots > 0 ? 3 : 0,
                          Math.round((row.shots / maxAttempts) * 100)
                        );
                        return (
                          <tr
                            key={row.shotType}
                            onClick={() => setSelectedType(row.shotType)}
                            className={`cursor-pointer transition-colors ${
                              isSel ? 'bg-amber-400/10' : 'hover:bg-white/[0.03]'
                            }`}
                          >
                            <td className="py-2.5 pl-4 pr-2">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`font-medium ${
                                    isSel ? 'text-amber-300' : 'text-slate-100'
                                  }`}
                                >
                                  {row.shotType}
                                </span>
                                {row.isSpectacular && (
                                  <span className="text-[10px] font-mono text-sky-400">
                                    Spec
                                  </span>
                                )}
                              </div>
                              <div className="mt-1 h-1 w-24 overflow-hidden rounded-full bg-white/10">
                                <div
                                  className={`h-full rounded-full ${
                                    row.isSpectacular ? 'bg-sky-400' : 'bg-slate-400'
                                  }`}
                                  style={{ width: `${attBarW}%` }}
                                />
                              </div>
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-200">
                              <div>{row.shots.toLocaleString()}</div>
                              <div className="text-[10px] text-slate-500">
                                {row.sharePct.toFixed(1)}%
                              </div>
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono tabular-nums text-sky-300">
                              <div>{row.onTarget.toLocaleString()}</div>
                              <div className="text-[10px] text-slate-500">
                                {row.onTargetPct.toFixed(0)}%
                              </div>
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-300">
                              {row.saved.toLocaleString()}
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-400">
                              {row.offTarget.toLocaleString()}
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-emerald-400">
                              <div>{row.goals.toLocaleString()}</div>
                              {row.allDbGoals > row.goals && (
                                <div
                                  className="text-[10px] font-normal text-slate-500"
                                  title="Total goals including legacy matches before shot-type tracking"
                                >
                                  {row.allDbGoals.toLocaleString()} all
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono tabular-nums text-amber-300">
                              {row.wasted.toLocaleString()}
                            </td>
                            <td className="py-2.5 pl-2 pr-4 text-right font-mono tabular-nums">
                              <span
                                className={`font-bold ${
                                  row.conversionPct >= 40
                                    ? 'text-emerald-400'
                                    : row.conversionPct >= 15
                                    ? 'text-sky-300'
                                    : row.conversionPct > 0
                                    ? 'text-slate-200'
                                    : 'text-slate-500'
                                }`}
                              >
                                {row.shots > 0 ? `${row.conversionPct.toFixed(1)}%` : '—'}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Right 5 Cols: Deep-Dive Card + Specialists + Iconic Folklore */}
            <section className="lg:col-span-5 space-y-4">
              {selectedRow && (
                <div className="rounded-lg border border-amber-400/25 bg-[#121824] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                    <div>
                      <h3 className="font-display text-sm font-semibold text-amber-300">
                        {selectedRow.shotType} Telemetry
                      </h3>
                      <p className="text-[11px] text-slate-400">
                        Outcome funnel across tracked database matches
                      </p>
                    </div>
                    <select
                      value={selectedType}
                      onChange={(e) => setSelectedType(e.target.value as GoalType)}
                      aria-label="Inspect shot type"
                      className="rounded border border-white/10 bg-[#0B0F17] px-2.5 py-1 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
                    >
                      {ALL_GOAL_TYPES.map((gt) => (
                        <option key={gt} value={gt}>
                          {gt}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div className="rounded border border-white/10 bg-[#0B0F17]/75 p-2.5">
                      <div className="text-[10px] text-slate-400">Attempts</div>
                      <div className="mt-0.5 font-mono text-sm font-bold text-slate-100 tabular-nums">
                        {selectedRow.shots.toLocaleString()}
                      </div>
                    </div>
                    <div className="rounded border border-white/10 bg-[#0B0F17]/75 p-2.5">
                      <div className="text-[10px] text-slate-400">Goals</div>
                      <div className="mt-0.5 font-mono text-sm font-bold text-emerald-400 tabular-nums">
                        {selectedRow.goals.toLocaleString()}
                      </div>
                    </div>
                    <div className="rounded border border-white/10 bg-[#0B0F17]/75 p-2.5">
                      <div className="text-[10px] text-slate-400">Went to Waste</div>
                      <div className="mt-0.5 font-mono text-sm font-bold text-amber-300 tabular-nums">
                        {selectedRow.wasted.toLocaleString()}
                      </div>
                    </div>
                    <div className="rounded border border-white/10 bg-[#0B0F17]/75 p-2.5">
                      <div className="text-[10px] text-slate-400">Saved by GK</div>
                      <div className="mt-0.5 font-mono text-sm font-bold text-sky-300 tabular-nums">
                        {selectedRow.saved.toLocaleString()}
                      </div>
                    </div>
                    <div className="rounded border border-white/10 bg-[#0B0F17]/75 p-2.5">
                      <div className="text-[10px] text-slate-400">Off / Blocked</div>
                      <div className="mt-0.5 font-mono text-sm font-bold text-slate-300 tabular-nums">
                        {selectedRow.offTarget.toLocaleString()}
                      </div>
                    </div>
                    <div className="rounded border border-white/10 bg-[#0B0F17]/75 p-2.5">
                      <div className="text-[10px] text-slate-400">Success Rate</div>
                      <div className="mt-0.5 font-mono text-sm font-bold text-emerald-300 tabular-nums">
                        {selectedRow.shots > 0 ? `${selectedRow.conversionPct.toFixed(1)}%` : '—'}
                      </div>
                    </div>
                  </div>

                  {/* Funnel Bar */}
                  {selectedRow.shots > 0 && (
                    <div className="space-y-1">
                      <div className="flex h-2 w-full overflow-hidden rounded-full bg-white/10">
                        <div
                          className="bg-emerald-400"
                          style={{
                            width: `${(selectedRow.goals / selectedRow.shots) * 100}%`,
                          }}
                          title={`Goals: ${selectedRow.goals}`}
                        />
                        <div
                          className="bg-sky-400"
                          style={{
                            width: `${(selectedRow.saved / selectedRow.shots) * 100}%`,
                          }}
                          title={`Saved: ${selectedRow.saved}`}
                        />
                        <div
                          className="bg-slate-500"
                          style={{
                            width: `${(selectedRow.offTarget / selectedRow.shots) * 100}%`,
                          }}
                          title={`Off Target / Blocked: ${selectedRow.offTarget}`}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                        <span className="text-emerald-300">
                          Goal {selectedRow.conversionPct.toFixed(1)}%
                        </span>
                        <span className="text-sky-300">
                          Saved {((selectedRow.saved / selectedRow.shots) * 100).toFixed(1)}%
                        </span>
                        <span>
                          Off/Blk {((selectedRow.offTarget / selectedRow.shots) * 100).toFixed(1)}%
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Player Specialists / Volume Leaders */}
              <div className="rounded-lg border border-white/10 bg-[#121824] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-slate-100">
                      {selectedType} Leaders
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      {specialistMode === 'attempts'
                        ? 'Most attempts, goals & wasted chances'
                        : 'Top goal scorers & conversion rate'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px]">
                    <div className="inline-flex rounded border border-white/10 bg-[#0B0F17] p-0.5">
                      <button
                        type="button"
                        onClick={() => setSpecialistMode('attempts')}
                        className={`rounded px-2 py-0.5 font-medium ${
                          specialistMode === 'attempts'
                            ? 'bg-amber-400 text-[#0B0F17] font-semibold'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Attempts
                      </button>
                      <button
                        type="button"
                        onClick={() => setSpecialistMode('goals')}
                        className={`rounded px-2 py-0.5 font-medium ${
                          specialistMode === 'goals'
                            ? 'bg-amber-400 text-[#0B0F17] font-semibold'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Goals
                      </button>
                    </div>
                    <div className="inline-flex rounded border border-white/10 bg-[#0B0F17] p-0.5">
                      <button
                        type="button"
                        onClick={() => setSpecialistScope('season')}
                        className={`rounded px-2 py-0.5 font-medium ${
                          specialistScope === 'season'
                            ? 'bg-white/15 text-white font-semibold'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        S{currentYear}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSpecialistScope('career')}
                        className={`rounded px-2 py-0.5 font-medium ${
                          specialistScope === 'career'
                            ? 'bg-white/15 text-white font-semibold'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Career
                      </button>
                    </div>
                  </div>
                </div>

                {activeSpecialists.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-500">
                    No player-level {selectedType} attempts logged in this scope yet.
                  </p>
                ) : (
                  <div className="divide-y divide-white/5 text-xs">
                    {activeSpecialists.slice(0, 10).map((sp, idx) => (
                      <div
                        key={`${sp.id}-${idx}`}
                        className="flex items-center justify-between gap-2 py-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-5 font-mono font-bold text-amber-400 tabular-nums">
                            #{idx + 1}
                          </span>
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() =>
                                onInspect({
                                  kind: 'player',
                                  name: sp.name,
                                  club: sp.club,
                                  league: sp.league,
                                  retired: sp.status === 'retired',
                                })
                              }
                              className="truncate font-semibold text-slate-100 hover:text-amber-300 hover:underline text-left block"
                            >
                              {sp.name}
                            </button>
                            <div className="text-[11px] text-slate-400 truncate">
                              {sp.position} · {sp.club} ({sp.league})
                              {sp.status === 'retired' ? ' · Retired' : ''}
                            </div>
                          </div>
                        </div>
                        <div className="text-right font-mono tabular-nums shrink-0">
                          {sp.shotAttempts !== undefined ? (
                            <>
                              <div className="font-bold text-slate-100">
                                <span className="text-emerald-400">{sp.count}G</span>
                                <span className="text-slate-500"> / </span>
                                <span className="text-sky-300">{sp.shotAttempts} Att</span>
                              </div>
                              <div className="text-[10px] text-slate-400">
                                {sp.shotWasted ?? 0} wasted · {(sp.conversionPct ?? 0).toFixed(1)}%
                              </div>
                            </>
                          ) : (
                            <>
                              <div className="font-bold text-emerald-400">{sp.count}G</div>
                              <div className="text-[10px] text-slate-500">
                                {sp.sharePct}% of {sp.totalGoals}G
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Documented Iconic Folklore Goals */}
              {matchingIconic.length > 0 && (
                <div className="rounded-lg border border-sky-400/25 bg-[#121824] p-4 space-y-2.5">
                  <h3 className="font-display text-sm font-semibold text-sky-300">
                    Documented Iconic {selectedType} Goals ({matchingIconic.length})
                  </h3>
                  <div className="space-y-2">
                    {matchingIconic.slice(0, 3).map((ig) => (
                      <div
                        key={ig.id}
                        className="rounded border border-white/10 bg-[#0B0F17]/80 p-3 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              onInspect({
                                kind: 'player',
                                name: ig.scorerName,
                                club: ig.isNationMatch ? undefined : ig.scorerClub,
                                id: ig.scorerId,
                              })
                            }
                            className="font-semibold text-slate-100 hover:text-amber-300 hover:underline text-left"
                          >
                            {ig.scorerName} ({ig.scorerClub})
                          </button>
                          <span className="font-mono text-[11px] font-bold text-amber-300 tabular-nums">
                            Puskás {ig.puskasScore.toFixed(1)}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {ig.season} · Wk {ig.week} · {ig.minute}&apos; vs {ig.opponent} ({ig.scoreline}) · {ig.competition}
                        </div>
                        <p className="text-[11px] text-slate-300 leading-relaxed">
                          {ig.aiFolklore || ig.narrative}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* League Shooting Identity Matrix */}
          {report.leagueRows.length > 0 && (
            <section className="rounded-lg border border-white/10 bg-[#121824] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-base font-semibold text-slate-100">
                  League Shooting Identity ({report.seasonsScanned.length > 1 ? `${report.seasonsScanned.length} Seasons` : `Season ${currentYear}`})
                </h3>
                <span className="text-[11px] text-slate-400">
                  Computed directly from match records
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-slate-400">
                      <th className="py-2 pr-3 font-medium">League</th>
                      <th className="py-2 pr-3 text-right font-medium">Matches</th>
                      <th className="py-2 pr-3 text-right font-medium">Shots/Match</th>
                      <th className="py-2 pr-3 text-right font-medium">Tracked Shots</th>
                      <th className="py-2 pr-3 text-right font-medium">On Target %</th>
                      <th className="py-2 pr-3 text-right font-medium">Conv %</th>
                      <th className="py-2 pr-3 text-right font-medium">Spectacle Att %</th>
                      <th className="py-2 pr-3 text-right font-medium">Long-Range Att %</th>
                      <th className="py-2 font-medium">Top Non-Routine Attempt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {report.leagueRows.map((lg) => (
                      <tr key={lg.leagueCode} className="hover:bg-white/[0.03]">
                        <td className="py-2 pr-3">
                          <button
                            type="button"
                            onClick={() => onInspect({ kind: 'league', code: lg.leagueCode })}
                            className="font-semibold text-slate-100 hover:text-amber-300 hover:underline text-left"
                          >
                            {lg.leagueCode} — {lg.leagueName}
                          </button>
                        </td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums text-slate-300">
                          {lg.totalMatches.toLocaleString()}
                        </td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums text-slate-200">
                          {lg.shotsPerMatch.toFixed(1)}
                        </td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums text-slate-300">
                          {lg.trackedShots.toLocaleString()}
                        </td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums text-sky-300">
                          {lg.onTargetPct.toFixed(1)}%
                        </td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums font-semibold text-emerald-400">
                          {lg.conversionPct.toFixed(1)}%
                        </td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums text-amber-300">
                          {lg.trackedShots > 0 ? `${lg.spectacleAttemptPct.toFixed(1)}%` : '—'}
                        </td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums text-slate-300">
                          {lg.trackedShots > 0 ? `${lg.longRangeAttemptPct.toFixed(1)}%` : '—'}
                        </td>
                        <td className="py-2 font-mono text-[11px] text-amber-200">
                          {lg.mostAttemptedNonRoutine || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
