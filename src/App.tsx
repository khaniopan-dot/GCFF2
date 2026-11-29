import { useCallback, useEffect, useState } from 'react';
import { AwardsView } from './components/AwardsView';
import { CompetitionsView } from './components/CompetitionsView';
import { DatabaseView, type DbMode } from './components/DatabaseView';
import { ImportModal } from './components/ImportModal';
import { InspectorDrawer } from './components/InspectorDrawer';
import { OverviewView } from './components/OverviewView';
import { RecordsView } from './components/RecordsView';
import { SimModal } from './components/SimModal';
import { TopBar } from './components/TopBar';
import { WelcomeView } from './components/WelcomeView';
import { WorkspaceBar } from './components/WorkspaceBar';
import { SandboxEditorView } from './components/sandbox/SandboxEditorView';
import { LiveEditorModal } from './components/sandbox/LiveEditorModal';
import { AskAiModal } from './components/AskAiModal';
import { runBuildDigest, runGenerateWorld, runSimulateSeason } from './engine/workerClient';
import { generateWorldFromDatabase } from './engine/sandbox';
import {
  backfillBundleFromHistory,
  deleteSave,
  getActiveSaveId,
  getDatabase,
  listSaves,
  loadSeasonBundle,
  saveSeasonBundle,
  setActiveSaveId,
} from './storage/db';
import { scanSeasonFilesForTalk } from './utils/seasonScanner';
import type {
  AppSection,
  CustomDatabase,
  InspectorTarget,
  MatchesDatabase,
  SaveSlot,
  SeasonBundle,
  SeasonTalkData,
  StateFile,
} from './types/gcff';

export default function App() {
  const [initializing, setInitializing] = useState(true);
  const [saves, setSaves] = useState<SaveSlot[]>([]);
  const [activeSave, setActiveSave] = useState<SaveSlot | null>(null);
  const [bundle, setBundle] = useState<SeasonBundle | null>(null);

  const [section, setSection] = useState<AppSection>('overview');
  const [dbSearch, setDbSearch] = useState('');
  const [dbInitialMode, setDbInitialMode] = useState<DbMode | undefined>(undefined);
  const [initialH2H, setInitialH2H] = useState<{
    mode: 'club' | 'player';
    entityA: string;
    entityB?: string;
  } | null>(null);
  const [inspector, setInspector] = useState<InspectorTarget | null>(null);

  const [showNewWorld, setShowNewWorld] = useState(false);
  const [simModalOpen, setSimModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [liveEditorOpen, setLiveEditorOpen] = useState(false);
  const [askAiOpen, setAskAiOpen] = useState(false);

  const handleSaveLiveEditorState = async (newState: StateFile) => {
    if (!activeSave || !bundle) return;
    const updatedBundle: SeasonBundle = {
      ...bundle,
      state: newState,
      updatedAt: new Date().toISOString(),
    };
    await saveSeasonBundle(activeSave.name, activeSave.id, updatedBundle);
    setBundle(updatedBundle);
  };

  const [isWorking, setIsWorking] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [progressPct, setProgressPct] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [seasonTalkLoading, setSeasonTalkLoading] = useState(false);
  const [seasonTalkError, setSeasonTalkError] = useState<string | null>(null);
  const [talkAttemptCount, setTalkAttemptCount] = useState(0);

  const notify = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((cur) => (cur === msg ? null : cur));
    }, 3500);
  }, []);

  const refreshFromDb = useCallback(async (preferredSaveId?: string | null, preferredYear?: number) => {
    const allSaves = await listSaves();
    setSaves(allSaves);
    if (allSaves.length === 0) {
      setActiveSave(null);
      setBundle(null);
      setActiveSaveId(null);
      return;
    }
    const targetSave =
      (preferredSaveId && allSaves.find((s) => s.id === preferredSaveId)) || allSaves[0];
    setActiveSave(targetSave);
    setActiveSaveId(targetSave.id);

    const targetYear =
      preferredYear && targetSave.years.includes(preferredYear)
        ? preferredYear
        : targetSave.latestYear;
    const loadedRaw = await loadSeasonBundle(targetSave.id, targetYear);
    const loaded = loadedRaw
      ? await backfillBundleFromHistory(targetSave.id, targetSave.name, loadedRaw)
      : null;
    setBundle(loaded);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const storedId = getActiveSaveId();
        await refreshFromDb(storedId);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to load browser database.');
      } finally {
        setInitializing(false);
      }
    })();
  }, [refreshFromDb]);

  const handleSelectSave = async (saveId: string) => {
    setErrorMsg(null);
    setSeasonTalkError(null);
    await refreshFromDb(saveId);
    setShowNewWorld(false);
  };

  const handleSelectYear = async (year: number) => {
    if (!activeSave) return;
    setErrorMsg(null);
    setSeasonTalkError(null);
    const loaded = await loadSeasonBundle(activeSave.id, year);
    if (loaded) {
      const repaired = await backfillBundleFromHistory(activeSave.id, activeSave.name, loaded);
      setBundle(repaired);
    }
  };

  const handleCreateWorld = async (
    saveName: string,
    season: number,
    seed: number | null,
    customDbId?: string | null
  ) => {
    setIsWorking(true);
    setErrorMsg(null);
    setProgressText('Initializing universe & rosters...');
    setProgressPct(10);
    try {
      let payload;
      if (customDbId) {
        const customDb = await getDatabase(customDbId);
        if (!customDb) throw new Error('Selected custom database was not found in storage.');
        setProgressText(`Building universe from "${customDb.name}"...`);
        setProgressPct(30);
        const state = generateWorldFromDatabase(customDb, season, seed);
        setProgressText('Building database digest & indexes...');
        setProgressPct(70);
        payload = await runBuildDigest(state, null);
      } else {
        payload = await runGenerateWorld(season, seed, (stage, pct) => {
          setProgressText(stage);
          setProgressPct(pct);
        });
      }

      const saveId = `save_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const newBundle: SeasonBundle = {
        saveId,
        year: payload.state.meta.year,
        state: payload.state,
        matchesDb: payload.matchesDb,
        digest: payload.digest,
        yearbookText: payload.yearbookText,
        updatedAt: new Date().toISOString(),
      };
      await saveSeasonBundle(saveName, saveId, newBundle);
      await refreshFromDb(saveId, newBundle.year);
      setShowNewWorld(false);
      setSection('overview');
      notify(`Created ${saveName} (${newBundle.year})`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'World generation failed.');
    } finally {
      setIsWorking(false);
      setProgressPct(0);
    }
  };

  const handleLaunchWorldFromSandbox = async (customDb: CustomDatabase) => {
    setIsWorking(true);
    setErrorMsg(null);
    setProgressText(`Preparing universe from "${customDb.name}"...`);
    setProgressPct(20);
    try {
      const state = generateWorldFromDatabase(customDb, 2026, null);
      setProgressText('Building database digest & indexes...');
      setProgressPct(60);
      const payload = await runBuildDigest(state, null);
      const saveId = `save_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const saveName = customDb.name || 'Custom Sandbox Universe';
      const newBundle: SeasonBundle = {
        saveId,
        year: payload.state.meta.year,
        state: payload.state,
        matchesDb: payload.matchesDb,
        digest: payload.digest,
        yearbookText: payload.yearbookText,
        updatedAt: new Date().toISOString(),
      };
      await saveSeasonBundle(saveName, saveId, newBundle);
      await refreshFromDb(saveId, newBundle.year);
      setShowNewWorld(false);
      setSection('overview');
      notify(`Launched world with custom database "${saveName}" (${newBundle.year})`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Custom universe creation failed.');
    } finally {
      setIsWorking(false);
      setProgressPct(0);
    }
  };

  const handleRunSimulation = async (seasonsCount: number, seed: number | null) => {
    if (!activeSave) return;
    setIsWorking(true);
    setErrorMsg(null);
    try {
      const latestBundleRaw = await loadSeasonBundle(activeSave.id, activeSave.latestYear);
      if (!latestBundleRaw) throw new Error('Could not load latest season state.');
      const latestBundle = await backfillBundleFromHistory(activeSave.id, activeSave.name, latestBundleRaw);

      let currentState = latestBundle.state;
      let lastYear = currentState.meta.year;

      for (let i = 0; i < seasonsCount; i++) {
        const targetYear = currentState.meta.year + 1;
        const stepSeed = seed !== null ? seed + i : null;
        const res = await runSimulateSeason(currentState, targetYear, stepSeed, (stage, pct) => {
          const overallPct = Math.round(((i + pct / 100) / seasonsCount) * 100);
          setProgressText(`Season ${targetYear} (${i + 1}/${seasonsCount}): ${stage}`);
          setProgressPct(overallPct);
        });
        const newBundle: SeasonBundle = {
          saveId: activeSave.id,
          year: res.state.meta.year,
          state: res.state,
          matchesDb: res.matchesDb,
          digest: res.digest,
          yearbookText: res.yearbookText,
          updatedAt: new Date().toISOString(),
        };
        await saveSeasonBundle(activeSave.name, activeSave.id, newBundle);
        currentState = res.state;
        lastYear = res.state.meta.year;
      }

      await refreshFromDb(activeSave.id, lastYear);
      setSimModalOpen(false);
      setSection('overview');
      notify(
        seasonsCount === 1
          ? `Season ${lastYear} simulation complete`
          : `Simulated ${seasonsCount} seasons through ${lastYear}`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Season simulation failed.');
    } finally {
      setIsWorking(false);
      setProgressPct(0);
    }
  };

  const parseJsonFile = async <T,>(file: File): Promise<T> => {
    const text = await file.text();
    return JSON.parse(text) as T;
  };

  const handleImportFiles = async (
    stateFile: File,
    matchesFile: File | null,
    targetMode: 'active' | 'new',
    newSaveName: string
  ) => {
    setIsWorking(true);
    setErrorMsg(null);
    setProgressText('Validating & indexing JSON state...');
    setProgressPct(40);
    try {
      const parsedState = await parseJsonFile<StateFile>(stateFile);
      if (!parsedState || !parsedState.players || !parsedState.meta?.year) {
        throw new Error('Invalid state JSON: missing meta.year or players database.');
      }
      let parsedMatches: MatchesDatabase | null = null;
      if (matchesFile) {
        parsedMatches = await parseJsonFile<MatchesDatabase>(matchesFile);
      }

      const payload = await runBuildDigest(parsedState, parsedMatches);
      const saveId =
        targetMode === 'active' && activeSave
          ? activeSave.id
          : `save_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const saveLabel =
        targetMode === 'active' && activeSave ? activeSave.name : newSaveName;

      const newBundle: SeasonBundle = {
        saveId,
        year: payload.state.meta.year,
        state: payload.state,
        matchesDb: payload.matchesDb,
        digest: payload.digest,
        yearbookText: payload.yearbookText,
        updatedAt: new Date().toISOString(),
      };
      await saveSeasonBundle(saveLabel, saveId, newBundle);
      await refreshFromDb(saveId, newBundle.year);
      setImportModalOpen(false);
      setShowNewWorld(false);
      setSection('overview');
      notify(
        `Imported Season ${newBundle.year}${
          payload.migratedCount ? ` (migrated ${payload.migratedCount} entries)` : ''
        }`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to parse JSON file.');
    } finally {
      setIsWorking(false);
      setProgressPct(0);
    }
  };

  const handleAttachMatchesFile = async (file: File) => {
    if (!activeSave || !bundle) return;
    setIsWorking(true);
    setErrorMsg(null);
    try {
      const parsedMatches = await parseJsonFile<MatchesDatabase>(file);
      if (!parsedMatches || !parsedMatches.leagues) {
        throw new Error('Invalid db_matches JSON file.');
      }
      const payload = await runBuildDigest(bundle.state, parsedMatches);
      const updatedBundle: SeasonBundle = {
        ...bundle,
        state: payload.state,
        matchesDb: payload.matchesDb,
        digest: payload.digest,
        yearbookText: payload.yearbookText,
        updatedAt: new Date().toISOString(),
      };
      await saveSeasonBundle(activeSave.name, activeSave.id, updatedBundle);
      setBundle(updatedBundle);
      notify(`Attached match database for Season ${bundle.year}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to attach match database.');
    } finally {
      setIsWorking(false);
    }
  };

  const handleDeleteSave = async (saveId: string) => {
    await deleteSave(saveId);
    await refreshFromDb(null);
    setInspector(null);
    setSeasonTalkError(null);
    notify('Universe deleted');
  };

  const handleGenerateSeasonTalk = async () => {
    if (!activeSave || !bundle || seasonTalkLoading) return;
    setSeasonTalkLoading(true);
    setSeasonTalkError(null);
    try {
      const prevYear = bundle.year - 1;
      const prevBundle = activeSave.years.includes(prevYear)
        ? await loadSeasonBundle(activeSave.id, prevYear)
        : null;
      const dossier = scanSeasonFilesForTalk(bundle, prevBundle);
      const nextAttempt = talkAttemptCount + 1;
      setTalkAttemptCount(nextAttempt);

      const response = await fetch('/api/season-talk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          year: bundle.year,
          seedOffset: nextAttempt,
          dossier,
        }),
      });
      const data = (await response.json()) as SeasonTalkData & { error?: string };
      if (!response.ok) {
        throw new Error(data.error || `Season Talk request failed (${response.status}).`);
      }

      const updatedBundle: SeasonBundle = {
        ...bundle,
        seasonTalk: data,
        updatedAt: new Date().toISOString(),
      };
      await saveSeasonBundle(activeSave.name, activeSave.id, updatedBundle);
      setBundle(updatedBundle);
      notify(`Season ${bundle.year} talk ready`);
    } catch (err) {
      setSeasonTalkError(err instanceof Error ? err.message : 'Failed to generate Season Talk.');
    } finally {
      setSeasonTalkLoading(false);
    }
  };

  const hasActiveWorld = Boolean(bundle && activeSave && !showNewWorld);

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100">
      <TopBar
        activeSection={section}
        onNavigate={(sec) => {
          setSection(sec);
          setShowNewWorld(false);
          if (sec !== 'database') {
            setDbInitialMode(undefined);
          }
        }}
        hasActiveWorld={hasActiveWorld}
        currentYear={activeSave?.latestYear ?? null}
        isSimulating={isWorking}
        onOpenLiveEditor={() => setLiveEditorOpen(true)}
        onOpenAskAi={() => setAskAiOpen(true)}
        onPrimaryAction={() => {
          if (hasActiveWorld) {
            setSimModalOpen(true);
          } else {
            setShowNewWorld(true);
          }
        }}
      />

      {hasActiveWorld && bundle && activeSave && section !== 'sandbox' && (
        <WorkspaceBar
          saves={saves}
          activeSave={activeSave}
          activeYear={bundle.year}
          state={bundle.state}
          matchesDb={bundle.matchesDb}
          yearbookText={bundle.yearbookText}
          onSelectSave={handleSelectSave}
          onSelectYear={handleSelectYear}
          onOpenNewWorld={() => setShowNewWorld(true)}
          onOpenImport={() => setImportModalOpen(true)}
          onDeleteSave={handleDeleteSave}
          onInspect={(target) => setInspector(target)}
          onJumpToDatabaseSearch={(q) => {
            setDbSearch(q);
            setDbInitialMode('players');
            setInitialH2H(null);
            setSection('database');
          }}
        />
      )}

      {errorMsg && hasActiveWorld && (
        <div className="mx-auto mt-4 max-w-[1440px] px-6">
          <div className="flex items-center justify-between rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs text-red-200">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="font-medium text-red-300 hover:text-white"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {initializing ? (
        <div className="mx-auto max-w-[1440px] px-6 py-16 text-center text-xs text-slate-400">
          Loading GCFF Studio repository...
        </div>
      ) : section === 'sandbox' ? (
        <SandboxEditorView onLaunchWorld={handleLaunchWorldFromSandbox} onNotify={notify} />
      ) : !hasActiveWorld || !bundle ? (
        <WelcomeView
          onCreateWorld={handleCreateWorld}
          onImportFiles={(sf, mf, label) => handleImportFiles(sf, mf, 'new', label)}
          onOpenSandbox={() => setSection('sandbox')}
          hasActiveWorld={Boolean(bundle && activeSave)}
          onCancelNewWorld={() => setShowNewWorld(false)}
          isWorking={isWorking}
          progressText={progressText}
          progressPct={progressPct}
          errorMsg={errorMsg}
        />
      ) : (
        <main className="pb-16">
          {section === 'overview' && (
            <OverviewView
              state={bundle.state}
              matchesDb={bundle.matchesDb}
              digest={bundle.digest}
              yearbookText={bundle.yearbookText}
              seasonTalk={bundle.seasonTalk}
              seasonTalkLoading={seasonTalkLoading}
              seasonTalkError={seasonTalkError}
              onGenerateSeasonTalk={handleGenerateSeasonTalk}
              onInspect={(t) => setInspector(t)}
              onNavigate={(sec) => setSection(sec)}
              onOpenSimModal={() => setSimModalOpen(true)}
            />
          )}

          {section === 'database' && (
            <DatabaseView
              state={bundle.state}
              matchesDb={bundle.matchesDb}
              digest={bundle.digest}
              initialSearch={dbSearch}
              saveId={activeSave?.id}
              years={activeSave?.years}
              initialMode={dbInitialMode}
              initialH2H={initialH2H}
              onInspect={(t) => setInspector(t)}
              onAttachMatchesFile={handleAttachMatchesFile}
            />
          )}

          {section === 'competitions' && (
            <CompetitionsView
              state={bundle.state}
              matchesDb={bundle.matchesDb}
              digest={bundle.digest}
              onInspect={(t) => setInspector(t)}
              onAttachMatchesFile={handleAttachMatchesFile}
            />
          )}

          {section === 'awards' && (
            <AwardsView
              state={bundle.state}
              matchesDb={bundle.matchesDb}
              digest={bundle.digest}
              onInspect={(t) => setInspector(t)}
            />
          )}

          {section === 'records' && (
            <RecordsView
              state={bundle.state}
              digest={bundle.digest}
              onInspect={(t) => setInspector(t)}
            />
          )}
        </main>
      )}

      {bundle && (
        <InspectorDrawer
          target={inspector}
          state={bundle.state}
          matchesDb={bundle.matchesDb}
          digest={bundle.digest}
          onClose={() => setInspector(null)}
          onInspect={(t) => setInspector(t)}
          onCompareH2H={(kind, name) => {
            setInspector(null);
            setInitialH2H({ mode: kind, entityA: name });
            setDbInitialMode('h2h');
            setSection('database');
          }}
        />
      )}

      {activeSave && (
        <SimModal
          open={simModalOpen}
          latestYear={activeSave.latestYear}
          isSimulating={isWorking}
          progressText={progressText}
          progressPct={progressPct}
          onClose={() => setSimModalOpen(false)}
          onRunSimulation={handleRunSimulation}
        />
      )}

      <ImportModal
        open={importModalOpen}
        hasActiveSave={Boolean(activeSave)}
        activeSaveName={activeSave?.name || ''}
        isWorking={isWorking}
        onClose={() => setImportModalOpen(false)}
        onImport={handleImportFiles}
      />

      {bundle && (
        <LiveEditorModal
          open={liveEditorOpen}
          state={bundle.state}
          onClose={() => setLiveEditorOpen(false)}
          onSaveState={handleSaveLiveEditorState}
          onNotify={notify}
        />
      )}

      {bundle && (
        <AskAiModal
          isOpen={askAiOpen}
          onClose={() => setAskAiOpen(false)}
          state={bundle.state}
          digest={bundle.digest}
          onInspect={(t) => setInspector(t)}
        />
      )}

      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-50 rounded-md border border-emerald-400/30 bg-[#121824] px-4 py-2.5 text-xs font-medium text-emerald-300 shadow-2xl">
          {toastMsg}
        </div>
      )}
    </div>
  );
}
