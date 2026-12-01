import { useState, useEffect, type DragEvent } from 'react';
import { Database, Play, Upload, FileJson, Sliders, ArrowLeft } from 'lucide-react';
import type { CustomDatabase } from '../types/gcff';
import { listDatabases } from '../storage/db';
import { Gen10Logo } from './common/Gen10Logo';
import { LeagueLogo } from './common/LeagueLogo';
import { CompetitionLogo } from './common/CompetitionLogo';

interface WelcomeViewProps {
  onCreateWorld: (saveName: string, season: number, seed: number | null, customDbId?: string | null) => void;
  onImportFiles: (stateFile: File, matchesFile: File | null, saveName: string) => void;
  onOpenSandbox?: () => void;
  hasActiveWorld?: boolean;
  onCancelNewWorld?: () => void;
  isWorking: boolean;
  progressText: string;
  progressPct: number;
  errorMsg: string | null;
}

export function WelcomeView({
  onCreateWorld,
  onImportFiles,
  onOpenSandbox,
  hasActiveWorld = false,
  onCancelNewWorld,
  isWorking,
  progressText,
  progressPct,
  errorMsg,
}: WelcomeViewProps) {
  const [saveName, setSaveName] = useState('GCFF Universe 2026');
  const [startYear, setStartYear] = useState(2026);
  const [seedInput, setSeedInput] = useState('');
  const [dbMode, setDbMode] = useState<'default' | 'custom'>('default');
  const [customDatabases, setCustomDatabases] = useState<CustomDatabase[]>([]);
  const [selectedCustomDbId, setSelectedCustomDbId] = useState<string>('');

  const [stateFile, setStateFile] = useState<File | null>(null);
  const [matchesFile, setMatchesFile] = useState<File | null>(null);
  const [importSaveName, setImportSaveName] = useState('Imported Colab Save');
  const [dragActive, setDragActive] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const dbs = await listDatabases();
        setCustomDatabases(dbs);
        if (dbs.length > 0) {
          setSelectedCustomDbId(dbs[0].id);
        }
      } catch (err) {
        console.error('Failed to list custom databases:', err);
      }
    })();
  }, []);

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const files = Array.from(e.dataTransfer.files).filter((f) => f.name.endsWith('.json'));
    for (const f of files) {
      if (f.name.includes('matches')) setMatchesFile(f);
      else setStateFile(f);
    }
  };

  const selectedDbObj = customDatabases.find((d) => d.id === selectedCustomDbId);
  let customStats = { leagues: 0, clubs: 0, players: 0, cups: 0 };
  if (selectedDbObj) {
    const lgs = Object.values(selectedDbObj.leagues || {});
    customStats.leagues = lgs.length;
    customStats.cups = Object.keys(selectedDbObj.cups || {}).length;
    for (const lg of lgs) {
      const cls = Object.values(lg.clubs || {});
      customStats.clubs += cls.length;
      for (const c of cls) customStats.players += (c.players || []).length;
    }
  }

  return (
    <div className="mx-auto max-w-[1200px] px-6 py-12">
      {hasActiveWorld && onCancelNewWorld && (
        <div className="mb-6">
          <button
            type="button"
            onClick={onCancelNewWorld}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-[#121824] px-3 py-1.5 text-xs font-semibold text-slate-300 hover:text-white hover:bg-white/[0.08] transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Return to Active Universe</span>
          </button>
        </div>
      )}

      <div className="mb-10 max-w-3xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs font-medium text-amber-400">
            Interactive Simulation Studio &amp; Sandbox Almanac
          </p>
          <Gen10Logo size="md" />
        </div>
        <h1 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-100 [text-wrap:balance]">
          Simulate your football universe or explore any saved season state
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-400">
          Launch a universe using the official 192-club (12 Tier 1 &amp; Tier 2 divisions) &amp; 32-nation GCFF pyramid or your own custom leagues, clubs, and cups created in the Sandbox Pre-Game Editor. Run full seasons with fixture congestion &amp; squad rotation, promotion &amp; relegation, Champions Cup, Second Champions Cup, 192-club Club World Cup, FIFA World Cup, European Nations League, Allover World League, custom cups, transfers, youth intake, H2H archives, and 500-coach Ballon d&apos;Or voting.
        </p>

        {/* Official Showcase Strip */}
        <div className="mt-5 rounded-lg border border-white/10 bg-[#121824]/80 p-3.5 backdrop-blur-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/5 pb-2 text-[11px] text-slate-400">
            <span className="font-semibold text-slate-300">Official Pyramid Divisions &amp; Honors</span>
            <span className="font-mono text-emerald-400">GEN-10 Football Studio Engine</span>
          </div>
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider mr-1">Leagues:</span>
              {(['rpl', 'epl', 'efl', 'gnl', 'fnl', 'sfd'] as const).map((code) => (
                <div key={code} className="transition-transform hover:scale-110" title={code.toUpperCase()}>
                  <LeagueLogo code={code} size="md" />
                </div>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider mr-1">Trophies:</span>
              <div title="Champions Cup" className="transition-transform hover:scale-110">
                <CompetitionLogo competition="champions_cup" size="md" />
              </div>
              <div title="Second Champions Cup" className="transition-transform hover:scale-110">
                <CompetitionLogo competition="second_champions_cup" size="md" />
              </div>
              <div title="Club World Cup" className="transition-transform hover:scale-110">
                <CompetitionLogo competition="club_world_cup" size="md" />
              </div>
              <div title="FIFA World Cup" className="transition-transform hover:scale-110">
                <CompetitionLogo competition="fifa_world_cup" size="md" />
              </div>
              <div title="European Nations League" className="transition-transform hover:scale-110">
                <CompetitionLogo competition="european_nations_league" size="md" />
              </div>
              <div title="Allover Nations League" className="transition-transform hover:scale-110">
                <CompetitionLogo competition="allover_nations_league" size="md" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="mb-6 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {errorMsg}
        </div>
      )}

      {isWorking && (
        <div className="mb-6 rounded-lg border border-amber-400/30 bg-[#121824] p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-200">
            <span>{progressText || 'Processing...'}</span>
            <span className="font-mono tabular-nums text-amber-400">{progressPct}%</span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full bg-amber-400 transition-all duration-200"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 items-stretch">
        {/* Generate Fresh World */}
        <section className="flex flex-col justify-between rounded-lg border border-white/10 bg-[#121824] p-6 shadow-xl">
          <div>
            <div className="flex items-center justify-between gap-2.5 text-slate-100">
              <div className="flex items-center gap-2">
                <Database className="h-4 w-4 text-amber-400" />
                <h2 className="font-display text-lg font-semibold">Generate Football Universe</h2>
              </div>
              {onOpenSandbox && (
                <button
                  type="button"
                  onClick={onOpenSandbox}
                  className="inline-flex items-center gap-1 rounded bg-white/5 border border-white/10 px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:text-white hover:bg-white/10"
                >
                  <Sliders className="h-3 w-3 text-amber-400" />
                  <span>Sandbox Editor</span>
                </button>
              )}
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              Select which database template to populate your world with.
            </p>

            <div className="mt-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300" htmlFor="new-save-name">
                  Universe Name
                </label>
                <input
                  id="new-save-name"
                  type="text"
                  value={saveName}
                  onChange={(e) => setSaveName(e.target.value)}
                  className="mt-1.5 w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
                />
              </div>

              {/* Database Choice: Official vs Custom Sandbox */}
              <div className="rounded-lg border border-white/10 bg-[#0B0F17] p-3 space-y-3">
                <label className="block text-xs font-semibold text-slate-200">
                  Select Database to Initialize
                </label>

                <div className="space-y-2">
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="radio"
                      name="db-mode"
                      checked={dbMode === 'default'}
                      onChange={() => setDbMode('default')}
                      className="mt-0.5 accent-amber-400 cursor-pointer"
                    />
                    <div>
                      <div className="text-xs font-medium text-slate-100">
                        GCFF Official Default Database
                      </div>
                      <div className="text-[11px] text-slate-400 leading-tight">
                        6 Tier 1 + 6 Tier 2 paired leagues (Heritage, English, Expensive, German, French, Spanish pyramids), 192 clubs, ~3,840 players, pro/rel &amp; 2nd ChCup.
                      </div>
                    </div>
                  </label>

                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="radio"
                      name="db-mode"
                      checked={dbMode === 'custom'}
                      onChange={() => setDbMode('custom')}
                      className="mt-0.5 accent-amber-400 cursor-pointer"
                    />
                    <div>
                      <div className="text-xs font-medium text-slate-100">
                        Custom Sandbox Database
                      </div>
                      <div className="text-[11px] text-slate-400 leading-tight">
                        Use your own custom leagues, clubs, players, formations, and tactical sliders.
                      </div>
                    </div>
                  </label>
                </div>

                {dbMode === 'custom' && (
                  <div className="pt-2 border-t border-white/10 space-y-2">
                    {customDatabases.length === 0 ? (
                      <div className="text-xs text-slate-400">
                        No custom databases saved yet.{' '}
                        {onOpenSandbox && (
                          <button
                            type="button"
                            onClick={onOpenSandbox}
                            className="text-amber-400 underline font-medium hover:text-amber-300"
                          >
                            Open Sandbox Editor
                          </button>
                        )}{' '}
                        to create one.
                      </div>
                    ) : (
                      <>
                        <label className="block text-[11px] text-slate-400 font-medium">
                          Choose Saved Database:
                        </label>
                        <select
                          value={selectedCustomDbId}
                          onChange={(e) => setSelectedCustomDbId(e.target.value)}
                          className="w-full rounded border border-white/15 bg-[#121824] px-2.5 py-1.5 text-xs font-semibold text-slate-100 focus:border-amber-400 focus:outline-none"
                        >
                          {customDatabases.map((db) => (
                            <option key={db.id} value={db.id}>
                              {db.name}
                            </option>
                          ))}
                        </select>
                        {selectedDbObj && (
                          <div className="text-[11px] text-slate-400">
                            {customStats.leagues} leagues · {customStats.clubs} clubs · {customStats.players} custom players · {customStats.cups} custom cups (only loaded when selected here or launched from Sandbox)
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300" htmlFor="start-year">
                    Bootstrap Season
                  </label>
                  <input
                    id="start-year"
                    type="number"
                    min={1900}
                    max={2500}
                    value={startYear}
                    onChange={(e) => setStartYear(Number(e.target.value) || 2026)}
                    className="mt-1.5 w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 font-mono text-sm text-slate-100 tabular-nums focus:border-amber-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300" htmlFor="world-seed">
                    Random Seed (Optional)
                  </label>
                  <input
                    id="world-seed"
                    type="number"
                    placeholder="Random"
                    value={seedInput}
                    onChange={(e) => setSeedInput(e.target.value)}
                    className="mt-1.5 w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 font-mono text-sm text-slate-100 placeholder:text-slate-600 tabular-nums focus:border-amber-400 focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="mt-8 flex items-center justify-between border-t border-white/10 pt-5">
            <span className="text-xs text-slate-400">
              Saves locally in browser IndexedDB
            </span>
            <button
              type="button"
              disabled={isWorking || (dbMode === 'custom' && !selectedCustomDbId)}
              onClick={() => {
                const targetDbId = dbMode === 'custom' ? selectedCustomDbId : null;
                onCreateWorld(
                  saveName.trim() || `GCFF Universe ${startYear}`,
                  startYear,
                  seedInput.trim() ? Number(seedInput) : null,
                  targetDbId
                );
              }}
              className="inline-flex items-center gap-2 rounded-md bg-amber-400 px-4 py-2 text-xs font-semibold text-[#0B0F17] hover:bg-amber-300 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5 fill-[#0B0F17]" />
              Generate {startYear} World
            </button>
          </div>
        </section>

        {/* Import JSON */}
        <section className="flex flex-col justify-between rounded-lg border border-white/10 bg-[#121824] p-6 shadow-xl">
          <div>
            <div className="flex items-center gap-2.5 text-slate-100">
              <FileJson className="h-4 w-4 text-sky-400" />
              <h2 className="font-display text-lg font-semibold">Import Colab State &amp; Match Files</h2>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              Load <code className="font-mono text-slate-200">state_YYYY.json</code> directly from
              Google Colab. Optionally attach{' '}
              <code className="font-mono text-slate-200">db_matches_YYYY.json</code> for full
              matchweek scores, brackets, and match timelines.
            </p>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
              className={`mt-5 rounded-lg border border-dashed p-5 text-center transition-colors ${
                dragActive
                  ? 'border-amber-400 bg-amber-400/5'
                  : 'border-white/15 bg-[#0B0F17]/60'
              }`}
            >
              <Upload className="mx-auto h-5 w-5 text-slate-400" />
              <p className="mt-2 text-xs text-slate-300">
                Drag and drop <span className="font-mono text-slate-100">state_YYYY.json</span> or{' '}
                <span className="font-mono text-slate-100">db_matches_YYYY.json</span>
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                <label className="cursor-pointer rounded-md border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/[0.09]">
                  {stateFile ? `State: ${stateFile.name}` : 'Select state_YYYY.json'}
                  <input
                    type="file"
                    accept=".json,application/json"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      setStateFile(f);
                    }}
                  />
                </label>
                <label className="cursor-pointer rounded-md border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-white/[0.09]">
                  {matchesFile ? `Matches: ${matchesFile.name}` : 'Attach db_matches (Optional)'}
                  <input
                    type="file"
                    accept=".json,application/json"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      setMatchesFile(f);
                    }}
                  />
                </label>
              </div>
            </div>

            <div className="mt-4">
              <label className="block text-xs font-medium text-slate-300" htmlFor="import-save-name">
                Save Label
              </label>
              <input
                id="import-save-name"
                type="text"
                value={importSaveName}
                onChange={(e) => setImportSaveName(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-8 flex items-center justify-between border-t border-white/10 pt-5">
            <span className="text-xs text-slate-400">
              Legacy Colab schemas auto-migrated
            </span>
            <button
              type="button"
              disabled={!stateFile || isWorking}
              onClick={() => {
                if (stateFile) {
                  onImportFiles(stateFile, matchesFile, importSaveName.trim() || 'Imported Save');
                }
              }}
              className="inline-flex items-center gap-2 rounded-md border border-white/15 bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/15 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5" />
              Load State File
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
