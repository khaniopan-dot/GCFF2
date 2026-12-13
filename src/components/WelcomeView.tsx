import { useState, type DragEvent } from 'react';
import { Database, Play, Upload, FileJson, ArrowLeft, Cloud } from 'lucide-react';
import { GoogleSignInButton } from './DriveSyncModal';
import { Gen11Logo } from './common/Gen11Logo';
import { LeagueLogo } from './common/LeagueLogo';
import { CompetitionLogo } from './common/CompetitionLogo';

interface WelcomeViewProps {
  onCreateWorld: (saveName: string, season: number, seed: number | null) => void;
  onImportFiles: (stateFile: File, matchesFile: File | null, saveName: string) => void;
  hasActiveWorld?: boolean;
  onCancelNewWorld?: () => void;
  isWorking: boolean;
  progressText: string;
  progressPct: number;
  errorMsg: string | null;
  driveUserEmail?: string | null;
  driveNeedsReconnect?: boolean;
  onDriveSignIn?: () => void;
  onOpenDriveSync?: () => void;
}

export function WelcomeView({
  onCreateWorld,
  onImportFiles,
  hasActiveWorld = false,
  onCancelNewWorld,
  isWorking,
  progressText,
  progressPct,
  errorMsg,
  driveUserEmail = null,
  driveNeedsReconnect = false,
  onDriveSignIn,
  onOpenDriveSync,
}: WelcomeViewProps) {
  const [saveName, setSaveName] = useState('GCFF Universe 2026');
  const [startYear, setStartYear] = useState(2026);
  const [seedInput, setSeedInput] = useState('');

  const [stateFile, setStateFile] = useState<File | null>(null);
  const [matchesFile, setMatchesFile] = useState<File | null>(null);
  const [importSaveName, setImportSaveName] = useState('Imported Colab Save');
  const [dragActive, setDragActive] = useState(false);

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const files = Array.from(e.dataTransfer.files).filter((f) => f.name.endsWith('.json'));
    for (const f of files) {
      if (f.name.includes('matches')) setMatchesFile(f);
      else setStateFile(f);
    }
  };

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
            Interactive Simulation Studio &amp; Football Almanac
          </p>
          <Gen11Logo size="md" />
        </div>
        <h1 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-100 [text-wrap:balance]">
          Simulate your football universe or explore any saved season state
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-400">
          Launch a universe using the official 192-club (12 Tier 1 &amp; Tier 2 divisions) &amp; 32-nation GCFF pyramid. Run full seasons with fixture congestion &amp; squad rotation, promotion &amp; relegation, Champions Cup, Second Champions Cup, 192-club Club World Cup, FIFA World Cup, European Nations League, Allover World League, transfers, youth intake, H2H archives, and 500-coach Ballon d&apos;Or voting.
        </p>

        {/* Official Showcase Strip */}
        <div className="mt-5 rounded-lg border border-white/10 bg-[#121824] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/5 pb-2 text-[11px] text-slate-400">
            <span className="font-semibold text-slate-300">Official Pyramid Divisions &amp; Honors</span>
            <span className="font-mono text-emerald-400">GEN-13 Football Studio Engine</span>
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

      {(onDriveSignIn || onOpenDriveSync) && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-sky-400/25 bg-[#121824] px-4 py-3">
          <div className="flex items-center gap-2.5 text-xs text-slate-300">
            <Cloud className="h-4 w-4 text-sky-400 shrink-0" />
            <span>
              {driveUserEmail && !driveNeedsReconnect
                ? `Connected to Google Drive (${driveUserEmail}) — sync or restore cloud universes anytime.`
                : driveNeedsReconnect
                ? `Google Drive session (${driveUserEmail}) needs reconnection to check cloud saves.`
                : 'Sign in with Google to back up universes to your private Google Drive app folder or restore saves from another device.'}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {(!driveUserEmail || driveNeedsReconnect) && onDriveSignIn ? (
              <GoogleSignInButton
                onClick={onDriveSignIn}
                disabled={isWorking}
                label={driveNeedsReconnect ? 'Reconnect Google Drive' : 'Sign in with Google'}
              />
            ) : (
              onOpenDriveSync && (
                <button
                  type="button"
                  onClick={onOpenDriveSync}
                  className="inline-flex items-center gap-1.5 rounded-md border border-sky-400/40 bg-sky-400/15 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-400/25 transition-colors"
                >
                  <Cloud className="h-3.5 w-3.5" />
                  Open Drive Sync
                </button>
              )
            )}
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
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              Initialize a fresh 6 Tier 1 + 6 Tier 2 pyramid with 192 clubs, ~3,840 players, and 32 national teams.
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
              disabled={isWorking}
              onClick={() => {
                onCreateWorld(
                  saveName.trim() || `GCFF Universe ${startYear}`,
                  startYear,
                  seedInput.trim() ? Number(seedInput) : null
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
