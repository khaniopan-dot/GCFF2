import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import { AwardsView, type AwardsTab } from './components/AwardsView';
import { CompetitionsView } from './components/CompetitionsView';
import { DatabaseView, type DbMode } from './components/DatabaseView';
import { ImportModal } from './components/ImportModal';
import { InspectorDrawer } from './components/InspectorDrawer';
import { OverviewView } from './components/OverviewView';
import { RecordsView, type RecordsTab } from './components/RecordsView';
import { SeasonEndModal } from './components/SeasonEndModal';
import { SimModal } from './components/SimModal';
import { TopBar } from './components/TopBar';
import { TestingView } from './components/TestingView';
import { UpdatesModal } from './components/UpdatesModal';
import { WelcomeView } from './components/WelcomeView';
import { WorkspaceBar } from './components/WorkspaceBar';
import { LiveEditorModal } from './components/sandbox/LiveEditorModal';
import {
  runAdvanceWeeks,
  runBuildDigest,
  runGenerateWorld,
  runInitWeeklySeason,
  runRolloverSeason,
  runSimulateSeason,
  runSimulateWeek,
} from './engine/workerClient';
import type { WeeklyAdvanceMode } from './engine/weeklySimulator';
import type { User } from 'firebase/auth';
import { DriveSyncModal } from './components/DriveSyncModal';
import {
  deleteSave,
  getActiveSaveId,
  getCachedSeasonBundle,
  listSaves,
  listWeeksForYear,
  loadAndPrepareSeasonBundle,
  loadWeekSnapshot,
  prefetchAdjacentSeasons,
  prefetchAdjacentWeeks,
  renameSave,
  saveSeasonBundle,
  saveSeasonBundleRaw,
  saveWeekSnapshotsBatch,
  setActiveSaveId,
  truncateWeeksAfter,
} from './storage/db';
import {
  buildDriveSyncPlan,
  deleteSaveFromDrive,
  downloadSeasonFromDrive,
  DriveAuthExpiredError,
  executeConfirmedDrivePush,
  listDriveAppDataFiles,
  pullSelectedCloudSavesToLocal,
  readKnownDriveSaveIds,
  type DriveSyncPlan,
} from './storage/driveSync';
import {
  getAccessToken,
  googleSignIn,
  initGoogleAuth,
  logoutGoogle,
} from './storage/googleAuth';
import type {
  AppSection,
  InspectorTarget,
  MatchesDatabase,
  SaveSlot,
  SeasonBundle,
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
  const [recordsInitialTab, setRecordsInitialTab] = useState<RecordsTab | undefined>(undefined);
  const [awardsInitialTab, setAwardsInitialTab] = useState<AwardsTab | undefined>(undefined);
  const [initialH2H, setInitialH2H] = useState<{
    mode: 'club' | 'player' | 'nation';
    entityA: string;
    entityB?: string;
  } | null>(null);
  const [inspector, setInspector] = useState<InspectorTarget | null>(null);

  const [showNewWorld, setShowNewWorld] = useState(false);
  const [simModalOpen, setSimModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [liveEditorOpen, setLiveEditorOpen] = useState(false);
  const [updatesOpen, setUpdatesOpen] = useState(false);
  const [driveSyncOpen, setDriveSyncOpen] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);

  const [driveUser, setDriveUser] = useState<User | null>(null);
  const [driveToken, setDriveToken] = useState<string | null>(null);
  const [driveNeedsReconnect, setDriveNeedsReconnect] = useState(false);
  const [drivePlan, setDrivePlan] = useState<DriveSyncPlan | null>(null);
  const [driveChecking, setDriveChecking] = useState(false);
  const [driveSyncing, setDriveSyncing] = useState(false);
  const [driveStatusText, setDriveStatusText] = useState('');
  const [driveErrorMsg, setDriveErrorMsg] = useState<string | null>(null);
  const [lastDriveSyncedAt, setLastDriveSyncedAt] = useState<string | null>(null);
  const [localDirtyCount, setLocalDirtyCount] = useState(0);
  const [pendingDriveDeletes, setPendingDriveDeletes] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('gcff_drive_pending_deletes');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [bookmarks, setBookmarks] = useState<Array<{ type: 'club' | 'league' | 'nation' | 'player'; id: string; label: string; sub?: string }>>([]);
  const [shortlist, setShortlist] = useState<string[]>([]);

  useEffect(() => {
    if (!activeSave) {
      setBookmarks([]);
      setShortlist([]);
      return;
    }
    try {
      const b = localStorage.getItem(`gcff_bookmarks_${activeSave.id}`);
      if (b) setBookmarks(JSON.parse(b));
      else setBookmarks([]);
      const s = localStorage.getItem(`gcff_shortlist_${activeSave.id}`);
      if (s) setShortlist(JSON.parse(s));
      else setShortlist([]);
    } catch {
      setBookmarks([]);
      setShortlist([]);
    }
  }, [activeSave]);

  const handleToggleBookmark = (item: { type: 'club' | 'league' | 'nation' | 'player'; id: string; label: string; sub?: string }) => {
    if (!activeSave) return;
    setBookmarks((cur) => {
      const exists = cur.some((b) => b.type === item.type && b.id === item.id);
      const next = exists ? cur.filter((b) => !(b.type === item.type && b.id === item.id)) : [...cur, item];
      try {
        localStorage.setItem(`gcff_bookmarks_${activeSave.id}`, JSON.stringify(next));
      } catch {}
      return next;
    });
    setLocalDirtyCount((c) => c + 1);
    notify(`Updated bookmarks for ${item.label}`);
  };

  const handleToggleShortlist = (playerIdOrName: string) => {
    if (!activeSave) return;
    setShortlist((cur) => {
      const exists = cur.includes(playerIdOrName);
      const next = exists ? cur.filter((id) => id !== playerIdOrName) : [...cur, playerIdOrName];
      try {
        localStorage.setItem(`gcff_shortlist_${activeSave.id}`, JSON.stringify(next));
      } catch {}
      setLocalDirtyCount((c) => c + 1);
      notify(exists ? 'Removed player from shortlist' : 'Added player to transfer shortlist!');
      return next;
    });
  };

  const handleSimulateWeek = async () => {
    if (!activeSave || !bundle || isWorking) return;
    if (isViewingPastWeek) {
      notify('Viewing a past snapshot — click Jump to Live or Resume from Week first.');
      return;
    }
    const isFinished =
      Boolean(bundle.state.live_season?.seasonEnded) ||
      Boolean(bundle.state.meta?.seasonEnded) ||
      (!bundle.state.live_season && (bundle.state.history || []).some((h) => h.year === bundle.year));
    if (isFinished) {
      await handleStartNextSeason();
      return;
    }

    setIsWorking(true);
    setErrorMsg(null);
    const curWk = bundle.state.live_season?.currentWeek ?? bundle.state.meta?.currentWeek ?? 0;
    const targetWk = Math.min(52, curWk + 1);
    setProgressText(`Simulating Season ${bundle.year} · Week ${targetWk}/52...`);
    setProgressPct(45);
    try {
      const nextBundle = await runSimulateWeek(bundle);
      const updatedSlot = await saveSeasonBundle(activeSave.name, activeSave.id, nextBundle);
      const savedWk = nextBundle.state.live_season?.currentWeek ?? nextBundle.state.meta?.currentWeek ?? targetWk;
      const weeks = await listWeeksForYear(activeSave.id, nextBundle.year);
      setActiveSave(updatedSlot);
      setSaves((prev) => prev.map((s) => (s.id === updatedSlot.id ? updatedSlot : s)));
      setBundle(nextBundle);
      setActiveWeek(savedWk);
      setAvailableWeeks(weeks.length ? weeks : [savedWk]);
      setLocalDirtyCount((c) => c + 1);
      setProgressPct(100);
      const phase = nextBundle.state.live_season?.phaseLabel || `Week ${savedWk}`;
      notify(`Week ${savedWk}/52 complete · ${phase}`);
      if (savedWk >= 52 || nextBundle.state.live_season?.seasonEnded) {
        setSeasonEndModalOpen(true);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to simulate week.');
    } finally {
      setIsWorking(false);
      setProgressText('');
      setProgressPct(0);
    }
  };

  const handleAdvanceWeeks = async (mode: WeeklyAdvanceMode, count?: number) => {
    if (!activeSave || !bundle || isWorking) return;
    if (isViewingPastWeek) {
      notify('Viewing a past snapshot — click Jump to Live or Resume from Week first.');
      return;
    }
    setIsWorking(true);
    setErrorMsg(null);
    setProgressText('Simulating weekly calendar...');
    setProgressPct(5);
    try {
      const output = await runAdvanceWeeks(bundle, mode, count, null, (stage, pct) => {
        setProgressText(stage);
        setProgressPct(pct);
      });
      const finalBundle = output.finalBundle;
      const finalWk = finalBundle.state.live_season?.currentWeek ?? finalBundle.state.meta?.currentWeek ?? 0;
      const updatedSlot = await saveWeekSnapshotsBatch(
        activeSave.name,
        activeSave.id,
        finalBundle.year,
        output.snapshots,
        finalBundle
      );
      const weeks = await listWeeksForYear(activeSave.id, finalBundle.year);
      setActiveSave(updatedSlot);
      setSaves((prev) => prev.map((s) => (s.id === updatedSlot.id ? updatedSlot : s)));
      setBundle(finalBundle);
      setActiveWeek(finalWk);
      setAvailableWeeks(weeks.length ? weeks : [finalWk]);
      setLocalDirtyCount((c) => c + 1);
      const stepsCount = output.snapshots.length;
      notify(
        stepsCount > 0
          ? `Advanced ${stepsCount} week${stepsCount === 1 ? '' : 's'} → Wk ${finalWk}/52 (${finalBundle.state.live_season?.phaseLabel || 'Ready'})`
          : `Season ${finalBundle.year} already at Week ${finalWk}`
      );
      if (finalWk >= 52 || finalBundle.state.live_season?.seasonEnded) {
        setSeasonEndModalOpen(true);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to advance weeks.');
    } finally {
      setIsWorking(false);
      setProgressText('');
      setProgressPct(0);
    }
  };

  const handleStartNextSeason = async () => {
    if (!activeSave || !bundle || isWorking) return;
    setIsWorking(true);
    setErrorMsg(null);
    const nextYear = (bundle.state.meta?.year || bundle.year) + 1;
    setProgressText(`Rolling over to Season ${nextYear} (Week 0)...`);
    setProgressPct(35);
    try {
      let nextBundle: SeasonBundle;
      if (bundle.state.live_season) {
        nextBundle = await runRolloverSeason(bundle);
      } else {
        // Legacy or batch-completed state: year Y stats/age already rolled up in simulateSeason
        nextBundle = await runInitWeeklySeason(bundle.state, nextYear);
        nextBundle.saveId = activeSave.id;
      }
      const updatedSlot = await saveSeasonBundle(activeSave.name, activeSave.id, nextBundle);
      const allSaves = await listSaves();
      setSaves(allSaves);
      setActiveSave(allSaves.find((s) => s.id === activeSave.id) || updatedSlot);
      setBundle(nextBundle);
      setActiveWeek(0);
      setAvailableWeeks([0]);
      setLocalDirtyCount((c) => c + 1);
      setSeasonEndModalOpen(false);
      setSection('overview');
      notify(`Season ${nextBundle.year} ready! Click Sim Week 1 to open the Summer Window.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to start next season.');
    } finally {
      setIsWorking(false);
      setProgressText('');
      setProgressPct(0);
    }
  };

  const handleSaveLiveEditorState = async (newState: StateFile) => {
    if (!activeSave || !bundle) return;
    const updatedBundle: SeasonBundle = {
      ...bundle,
      state: newState,
      updatedAt: new Date().toISOString(),
    };
    const updatedSlot = await saveSeasonBundle(activeSave.name, activeSave.id, updatedBundle);
    setActiveSave(updatedSlot);
    setSaves((prev) => prev.map((s) => (s.id === updatedSlot.id ? updatedSlot : s)));
    setBundle(updatedBundle);
    setLocalDirtyCount((c) => c + 1);
  };

  const [isWorking, setIsWorking] = useState(false);
  const [simStopRequested, setSimStopRequested] = useState(false);
  const simAbortRef = useRef(false);
  const [switchingYear, setSwitchingYear] = useState<number | null>(null);
  const [switchingWeek, setSwitchingWeek] = useState(false);
  const [activeWeek, setActiveWeek] = useState<number | null>(null);
  const [availableWeeks, setAvailableWeeks] = useState<number[]>([]);
  const [seasonEndModalOpen, setSeasonEndModalOpen] = useState(false);
  const selectYearSeqRef = useRef(0);
  const selectWeekSeqRef = useRef(0);
  const [progressText, setProgressText] = useState('');
  const [progressPct, setProgressPct] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const backToTopRef = useRef(false);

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
      setActiveWeek(null);
      setAvailableWeeks([]);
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
    let loaded = await loadAndPrepareSeasonBundle(targetSave.id, targetSave.name, targetYear);
    if (!loaded) {
      const token = getAccessToken();
      if (token) {
        try {
          const files = await listDriveAppDataFiles(token);
          const remoteBundle = await downloadSeasonFromDrive(token, files, targetSave.id, targetYear);
          if (remoteBundle) {
            await saveSeasonBundleRaw(targetSave.name, targetSave.id, remoteBundle, targetSave);
            loaded = await loadAndPrepareSeasonBundle(targetSave.id, targetSave.name, targetYear);
          }
        } catch {
          // ignore silent cloud fetch error here; user can inspect in Drive Sync modal
        }
      }
    }
    setBundle(loaded);
    if (loaded) {
      const wks = await listWeeksForYear(targetSave.id, loaded.year);
      const resolvedWk = loaded.state.live_season?.currentWeek ?? loaded.state.meta?.currentWeek ?? null;
      setActiveWeek(resolvedWk);
      setAvailableWeeks(wks.length ? wks : resolvedWk !== null ? [resolvedWk] : []);
    } else {
      setActiveWeek(null);
      setAvailableWeeks([]);
    }
  }, []);

  const refreshDrivePlan = useCallback(
    async (tokenOverride?: string | null, deletesOverride?: string[]) => {
      const token = tokenOverride ?? getAccessToken();
      if (!token) return null;
      setDriveChecking(true);
      setDriveErrorMsg(null);
      setDriveStatusText('Checking Google Drive app data...');
      try {
        const plan = await buildDriveSyncPlan(token, deletesOverride ?? pendingDriveDeletes);
        setDrivePlan(plan);
        setLastDriveSyncedAt(new Date().toISOString());
        return plan;
      } catch (err) {
        if (err instanceof DriveAuthExpiredError) {
          setDriveToken(null);
          setDriveNeedsReconnect(true);
        }
        setDriveErrorMsg(err instanceof Error ? err.message : 'Failed to check Google Drive.');
        return null;
      } finally {
        setDriveChecking(false);
        setDriveStatusText('');
      }
    },
    [pendingDriveDeletes]
  );

  useEffect(() => {
    const unsub = initGoogleAuth((snap) => {
      setDriveUser(snap.user);
      setDriveToken(snap.accessToken);
      setDriveNeedsReconnect(snap.needsReconnect);
      if (!snap.user) {
        setDrivePlan(null);
      } else if (snap.accessToken) {
        void refreshDrivePlan(snap.accessToken);
      }
    });
    return unsub;
  }, [refreshDrivePlan]);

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

  // Warm adjacent seasons & weeks in RAM during idle time for instant stepper clicks
  useEffect(() => {
    if (!activeSave || !bundle) return;
    prefetchAdjacentSeasons(activeSave.id, activeSave.name, activeSave.years, bundle.year);
    if (availableWeeks.length > 1 && activeWeek !== null) {
      prefetchAdjacentWeeks(activeSave.id, bundle.year, availableWeeks, activeWeek);
    }
  }, [activeSave, bundle, availableWeeks, activeWeek]);

  // Always open Overview (and other sections/saves) cleanly at the top of the page
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [section, activeSave?.id, showNewWorld]);

  // Show floating Back-to-Top button after scrolling down (only trigger state on threshold cross)
  useEffect(() => {
    const onScroll = () => {
      const next = window.scrollY > 420;
      if (next !== backToTopRef.current) {
        backToTopRef.current = next;
        setShowBackToTop(next);
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleSelectSave = async (saveId: string) => {
    setErrorMsg(null);
    setSwitchingYear(null);
    setSwitchingWeek(false);
    setSeasonEndModalOpen(false);
    selectYearSeqRef.current += 1;
    selectWeekSeqRef.current += 1;
    await refreshFromDb(saveId);
    setShowNewWorld(false);
  };

  const handleSelectYear = async (year: number) => {
    if (!activeSave) return;
    if (bundle?.year === year && switchingYear === null && activeWeek === (bundle.state.live_season?.currentWeek ?? bundle.state.meta?.currentWeek ?? null)) {
      return;
    }
    const seq = ++selectYearSeqRef.current;
    selectWeekSeqRef.current += 1;
    setErrorMsg(null);

    const cached = getCachedSeasonBundle(activeSave.id, year);
    if (cached) {
      setSwitchingYear(null);
      const wks = await listWeeksForYear(activeSave.id, year);
      if (seq !== selectYearSeqRef.current) return;
      const wk = cached.state.live_season?.currentWeek ?? cached.state.meta?.currentWeek ?? null;
      startTransition(() => {
        setBundle(cached);
        setActiveWeek(wk);
        setAvailableWeeks(wks.length ? wks : wk !== null ? [wk] : []);
      });
      return;
    }

    setSwitchingYear(year);
    try {
      let prepared = await loadAndPrepareSeasonBundle(activeSave.id, activeSave.name, year);
      if (!prepared) {
        const token = getAccessToken();
        if (token) {
          const files = drivePlan?.remoteFiles || (await listDriveAppDataFiles(token));
          const remoteBundle = await downloadSeasonFromDrive(token, files, activeSave.id, year);
          if (remoteBundle) {
            await saveSeasonBundleRaw(activeSave.name, activeSave.id, remoteBundle, activeSave);
            prepared = await loadAndPrepareSeasonBundle(activeSave.id, activeSave.name, year);
          }
        } else if (driveUser) {
          notify(`Season ${year} is in Google Drive — reconnect Drive Sync to download it.`);
        }
      }
      const wks = await listWeeksForYear(activeSave.id, year);
      if (seq !== selectYearSeqRef.current) return;
      if (prepared) {
        const wk = prepared.state.live_season?.currentWeek ?? prepared.state.meta?.currentWeek ?? null;
        startTransition(() => {
          setBundle(prepared);
          setActiveWeek(wk);
          setAvailableWeeks(wks.length ? wks : wk !== null ? [wk] : []);
          setSwitchingYear(null);
        });
      } else {
        setSwitchingYear(null);
      }
    } catch (err) {
      if (seq === selectYearSeqRef.current) {
        setSwitchingYear(null);
        if (err instanceof DriveAuthExpiredError) {
          setDriveToken(null);
          setDriveNeedsReconnect(true);
        }
        setErrorMsg(err instanceof Error ? err.message : `Failed to load Season ${year}.`);
      }
    }
  };

  const handleSelectWeek = async (week: number) => {
    if (!activeSave || !bundle) return;
    if (activeWeek === week && !switchingWeek) return;
    const seq = ++selectWeekSeqRef.current;
    setErrorMsg(null);
    setSwitchingWeek(true);
    try {
      const snap = await loadWeekSnapshot(activeSave.id, bundle.year, week);
      if (seq !== selectWeekSeqRef.current) return;
      if (snap) {
        startTransition(() => {
          setBundle(snap);
          setActiveWeek(week);
          setSwitchingWeek(false);
        });
      } else {
        setSwitchingWeek(false);
        notify(`Week ${week} snapshot unavailable.`);
      }
    } catch (err) {
      if (seq === selectWeekSeqRef.current) {
        setSwitchingWeek(false);
        setErrorMsg(err instanceof Error ? err.message : `Failed to load Week ${week}.`);
      }
    }
  };

  const handleJumpToLive = async () => {
    if (!activeSave) return;
    setErrorMsg(null);
    await refreshFromDb(activeSave.id, activeSave.latestYear);
    notify(`Returned to live week (${activeSave.latestYear}${activeSave.currentWeek !== undefined ? ` · Wk ${activeSave.currentWeek}` : ''})`);
  };

  const handleResumeFromWeek = async () => {
    if (!activeSave || !bundle || activeWeek === null || isWorking) return;
    setIsWorking(true);
    setErrorMsg(null);
    try {
      const updatedSlot = await truncateWeeksAfter(
        activeSave.name,
        activeSave.id,
        bundle.year,
        activeWeek,
        bundle
      );
      const wks = await listWeeksForYear(activeSave.id, bundle.year);
      setActiveSave(updatedSlot);
      setSaves((prev) => prev.map((s) => (s.id === updatedSlot.id ? updatedSlot : s)));
      setAvailableWeeks(wks.length ? wks : [activeWeek]);
      setLocalDirtyCount((c) => c + 1);
      notify(`Timeline rewound to Season ${bundle.year} Week ${activeWeek}. Ready to simulate forward.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to rewind timeline.');
    } finally {
      setIsWorking(false);
    }
  };

  const handleCreateWorld = async (
    saveName: string,
    season: number,
    seed: number | null
  ) => {
    setIsWorking(true);
    setErrorMsg(null);
    setProgressText('Initializing universe & rosters...');
    setProgressPct(10);
    try {
      const payload = await runGenerateWorld(season, seed, (stage, pct) => {
        setProgressText(stage);
        setProgressPct(pct);
      });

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
      setLocalDirtyCount((c) => c + 1);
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

  const handleRunSimulation = async (seasonsCount: number, seed: number | null) => {
    if (!activeSave) return;
    setIsWorking(true);
    setSimStopRequested(false);
    simAbortRef.current = false;
    setErrorMsg(null);
    let completedCount = 0;
    let lastYear = activeSave.latestYear;
    try {
      const latestBundle = await loadAndPrepareSeasonBundle(activeSave.id, activeSave.name, activeSave.latestYear);
      if (!latestBundle) throw new Error('Could not load latest season state.');

      let currentState = latestBundle.state;
      lastYear = currentState.meta.year;

      for (let i = 0; i < seasonsCount; i++) {
        if (i > 0 && simAbortRef.current) break;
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
        completedCount++;
      }

      await refreshFromDb(activeSave.id, lastYear);
      setLocalDirtyCount((c) => c + 1);
      setSimModalOpen(false);
      setSection('overview');
      if (simAbortRef.current && completedCount < seasonsCount) {
        notify(`Stopped early after ${completedCount} season${completedCount === 1 ? '' : 's'} (saved through ${lastYear})`);
      } else {
        notify(
          seasonsCount === 1
            ? `Season ${lastYear} simulation complete`
            : `Simulated ${seasonsCount} seasons through ${lastYear}`
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Season simulation failed.');
    } finally {
      setIsWorking(false);
      setSimStopRequested(false);
      simAbortRef.current = false;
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
      setLocalDirtyCount((c) => c + 1);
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
      setLocalDirtyCount((c) => c + 1);
      notify(`Attached match database for Season ${bundle.year}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to attach match database.');
    } finally {
      setIsWorking(false);
    }
  };

  const handleRenameSave = async (saveId: string, newName: string) => {
    await renameSave(saveId, newName);
    const updated = await listSaves();
    setSaves(updated);
    const matched = updated.find((s) => s.id === saveId);
    if (matched) setActiveSave(matched);
    setLocalDirtyCount((c) => c + 1);
    notify(`Renamed universe to "${newName}"`);
  };

  const handleDeleteSave = async (saveId: string) => {
    const saveName = saves.find((s) => s.id === saveId)?.name || 'Universe';
    await deleteSave(saveId);
    await refreshFromDb(null);
    setInspector(null);

    const token = driveToken ?? getAccessToken();
    const existsRemotely = Boolean(drivePlan?.remoteManifest?.saves?.[saveId]);
    const knownRemotely = readKnownDriveSaveIds().includes(saveId);
    const unknownRemote = Boolean(driveUser && !drivePlan?.remoteManifest);

    if (token) {
      setDriveSyncing(true);
      setDriveStatusText(`Deleting "${saveName}" from Google Drive...`);
      setDriveErrorMsg(null);
      try {
        const res = await deleteSaveFromDrive(token, saveId);
        const nextDeletes = pendingDriveDeletes.filter((id) => id !== saveId);
        if (nextDeletes.length !== pendingDriveDeletes.length) {
          setPendingDriveDeletes(nextDeletes);
          try {
            if (nextDeletes.length > 0) {
              localStorage.setItem('gcff_drive_pending_deletes', JSON.stringify(nextDeletes));
            } else {
              localStorage.removeItem('gcff_drive_pending_deletes');
            }
          } catch {}
        }
        await refreshDrivePlan(token, nextDeletes);
        if (res.deletedFilesCount > 0 || res.hadRemoteManifestEntry) {
          notify(
            `Deleted "${saveName}" from browser & Google Drive (${res.deletedFilesCount} cloud file${
              res.deletedFilesCount === 1 ? '' : 's'
            } removed)`
          );
        } else {
          notify(`Deleted "${saveName}"`);
        }
      } catch (err) {
        if (err instanceof DriveAuthExpiredError) {
          setDriveToken(null);
          setDriveNeedsReconnect(true);
        }
        setPendingDriveDeletes((prev) => {
          if (prev.includes(saveId)) return prev;
          const next = [...prev, saveId];
          try {
            localStorage.setItem('gcff_drive_pending_deletes', JSON.stringify(next));
          } catch {}
          return next;
        });
        setLocalDirtyCount((c) => c + 1);
        setDriveErrorMsg(
          err instanceof Error
            ? `Failed to delete "${saveName}" from Google Drive: ${err.message}`
            : `Failed to delete "${saveName}" from Google Drive.`
        );
        notify(`Deleted "${saveName}" locally. Open Drive Sync to also delete it from Google Drive.`);
      } finally {
        setDriveSyncing(false);
        setDriveStatusText('');
      }
      return;
    }

    if (existsRemotely || knownRemotely || unknownRemote) {
      setPendingDriveDeletes((prev) => {
        if (prev.includes(saveId)) return prev;
        const next = [...prev, saveId];
        try {
          localStorage.setItem('gcff_drive_pending_deletes', JSON.stringify(next));
        } catch {}
        return next;
      });
      setLocalDirtyCount((c) => c + 1);
      notify(
        driveUser
          ? `Deleted "${saveName}" locally. Reconnect Google Drive to also delete its cloud backup.`
          : `Deleted "${saveName}" locally. Sign in to Google Drive to also delete its cloud backup.`
      );
      return;
    }

    notify(`Deleted "${saveName}"`);
  };

  const handleDriveSignIn = async () => {
    setDriveErrorMsg(null);
    try {
      const { user, accessToken } = await googleSignIn();
      setDriveUser(user);
      setDriveToken(accessToken);
      setDriveNeedsReconnect(false);
      await refreshDrivePlan(accessToken);
      setDriveSyncOpen(true);
    } catch (err) {
      setDriveToken(null);
      setDriveNeedsReconnect(true);
      setDriveErrorMsg(err instanceof Error ? err.message : 'Google sign-in failed.');
      setDriveSyncOpen(true);
    }
  };

  const handleDriveSignOut = async () => {
    await logoutGoogle();
    setDriveUser(null);
    setDriveToken(null);
    setDriveNeedsReconnect(false);
    setDrivePlan(null);
    notify('Disconnected from Google Drive');
  };

  const handleOpenDriveSync = async () => {
    setDriveSyncOpen(true);
    if (driveToken) {
      await refreshDrivePlan(driveToken);
    }
  };

  const handleDownloadCloudSaves = async (saveIds?: string[]) => {
    const token = driveToken ?? getAccessToken();
    if (!token || !drivePlan) return;
    setDriveSyncing(true);
    setDriveErrorMsg(null);
    try {
      const res = await pullSelectedCloudSavesToLocal(token, drivePlan, saveIds, (msg) =>
        setDriveStatusText(msg)
      );
      await refreshFromDb(activeSave?.id || res.updatedSaveIds[0] || null);
      // Reload active bookmarks/shortlist in case cloud updated them
      const curId = activeSave?.id || res.updatedSaveIds[0];
      if (curId) {
        try {
          const b = localStorage.getItem(`gcff_bookmarks_${curId}`);
          if (b) setBookmarks(JSON.parse(b));
          const s = localStorage.getItem(`gcff_shortlist_${curId}`);
          if (s) setShortlist(JSON.parse(s));
        } catch {}
      }
      await refreshDrivePlan(token);
      notify(`Downloaded ${res.downloadedCount} season archive(s) from Google Drive`);
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        setDriveToken(null);
        setDriveNeedsReconnect(true);
      }
      setDriveErrorMsg(err instanceof Error ? err.message : 'Failed to download from Google Drive.');
    } finally {
      setDriveSyncing(false);
      setDriveStatusText('');
    }
  };

  const handleConfirmPushToDrive = async (options: {
    uploadSeasons: boolean;
    deleteFromDrive: boolean;
    updateMetadata: boolean;
  }) => {
    const token = driveToken ?? getAccessToken();
    if (!token || !drivePlan) return;
    setDriveSyncing(true);
    setDriveErrorMsg(null);
    try {
      const res = await executeConfirmedDrivePush(token, drivePlan, options, (msg) =>
        setDriveStatusText(msg)
      );
      let nextDeletes = pendingDriveDeletes;
      if (options.deleteFromDrive) {
        nextDeletes = [];
        setPendingDriveDeletes([]);
        try {
          localStorage.removeItem('gcff_drive_pending_deletes');
        } catch {}
      }
      setLocalDirtyCount(0);
      await refreshDrivePlan(token, nextDeletes);
      notify(
        `Google Drive synced (${res.uploadedCount} uploaded, ${res.deletedCount} removed)`
      );
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        setDriveToken(null);
        setDriveNeedsReconnect(true);
      }
      setDriveErrorMsg(err instanceof Error ? err.message : 'Failed to sync with Google Drive.');
    } finally {
      setDriveSyncing(false);
      setDriveStatusText('');
    }
  };

  const handleDiscardPendingDeletes = async () => {
    setPendingDriveDeletes([]);
    try {
      localStorage.removeItem('gcff_drive_pending_deletes');
    } catch {}
    if (driveToken) {
      await refreshDrivePlan(driveToken, []);
    }
  };



  const hasActiveWorld = Boolean(bundle && activeSave && !showNewWorld);
  const currentLiveWeek = bundle
    ? (activeWeek ?? bundle.state.live_season?.currentWeek ?? bundle.state.meta?.currentWeek ?? 0)
    : 0;
  const isSeasonEnded = Boolean(
    bundle &&
      (bundle.state.live_season?.seasonEnded ||
        bundle.state.meta?.seasonEnded ||
        (!bundle.state.live_season && (bundle.state.history || []).some((h) => h.year === bundle.year)) ||
        currentLiveWeek >= 52)
  );
  const isViewingPastWeek = Boolean(
    activeSave &&
      bundle &&
      (bundle.year < activeSave.latestYear ||
        (activeSave.currentWeek !== undefined && currentLiveWeek < activeSave.currentWeek))
  );

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100">
      <TopBar
        activeSection={section}
        onNavigate={(sec) => {
          if (sec === section && !showNewWorld) {
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
          setSection(sec);
          setShowNewWorld(false);
          if (sec !== 'database') {
            setDbInitialMode(undefined);
          }
          if (sec !== 'records') {
            setRecordsInitialTab(undefined);
          }
          if (sec !== 'awards') {
            setAwardsInitialTab(undefined);
          }
        }}
        hasActiveWorld={hasActiveWorld}
        currentYear={bundle?.year ?? activeSave?.latestYear ?? null}
        currentWeek={currentLiveWeek}
        seasonEnded={isSeasonEnded}
        isViewingPastSnapshot={isViewingPastWeek}
        isSimulating={isWorking}
        onOpenLiveEditor={() => setLiveEditorOpen(true)}
        onOpenUpdates={() => setUpdatesOpen(true)}
        onOpenDriveSync={() => void handleOpenDriveSync()}
        driveConnected={Boolean(driveUser && driveToken && !driveNeedsReconnect)}
        driveNeedsReconnect={driveNeedsReconnect}
        drivePendingCount={
          driveUser
            ? (drivePlan?.toUploadSeasons.length ?? 0) +
                (drivePlan?.toDownloadSaves.length ?? 0) +
                (drivePlan?.toDeleteFromDrive.length ?? 0) +
                (drivePlan?.metadataOnlyUpdates.length ?? 0) || localDirtyCount
            : 0
        }
        onSimulateWeek={handleSimulateWeek}
        onAdvanceWeeks={handleAdvanceWeeks}
        onStartNextSeason={handleStartNextSeason}
        onPrimaryAction={() => {
          if (hasActiveWorld) {
            setSimModalOpen(true);
          } else {
            setShowNewWorld(true);
          }
        }}
      />

      {hasActiveWorld && bundle && activeSave && section !== 'testing' && (
        <WorkspaceBar
          saves={saves}
          activeSave={activeSave}
          activeYear={switchingYear ?? bundle.year}
          activeWeek={activeWeek ?? currentLiveWeek}
          availableWeeks={availableWeeks}
          isSwitchingYear={switchingYear !== null}
          isSwitchingWeek={switchingWeek}
          isViewingPastSnapshot={isViewingPastWeek}
          state={bundle.state}
          matchesDb={bundle.matchesDb}
          yearbookText={bundle.yearbookText}
          onSelectSave={handleSelectSave}
          onSelectYear={handleSelectYear}
          onSelectWeek={handleSelectWeek}
          onJumpToLive={handleJumpToLive}
          onResumeFromWeek={handleResumeFromWeek}
          onRenameSave={handleRenameSave}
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
          onOpenBookmarks={() => {
            setDbInitialMode('bookmarks_shortlist');
            setSection('database');
          }}
          bookmarksCount={bookmarks.length}
          shortlistCount={shortlist.length}
          driveConnected={Boolean(driveUser && driveToken && !driveNeedsReconnect)}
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

      {section === 'testing' ? (
        <main>
          <TestingView state={bundle?.state ?? null} matchesDb={bundle?.matchesDb ?? null} />
        </main>
      ) : initializing ? (
        <div className="mx-auto max-w-[1440px] px-6 py-16 text-center text-xs text-slate-400">
          Loading GCFF Studio repository...
        </div>
      ) : !hasActiveWorld || !bundle ? (
        <WelcomeView
          onCreateWorld={handleCreateWorld}
          onImportFiles={(sf, mf, label) => handleImportFiles(sf, mf, 'new', label)}
          hasActiveWorld={Boolean(bundle && activeSave)}
          onCancelNewWorld={() => setShowNewWorld(false)}
          isWorking={isWorking}
          progressText={progressText}
          progressPct={progressPct}
          errorMsg={errorMsg}
          driveUserEmail={driveUser?.email ?? null}
          driveNeedsReconnect={driveNeedsReconnect}
          onDriveSignIn={() => void handleDriveSignIn()}
          onOpenDriveSync={() => void handleOpenDriveSync()}
        />
      ) : (
        <main className="pb-16">
          {section === 'overview' && (
            <OverviewView
              state={bundle.state}
              matchesDb={bundle.matchesDb}
              digest={bundle.digest}
              yearbookText={bundle.yearbookText}
              onInspect={(t) => setInspector(t)}
              onNavigate={(sec) => setSection(sec)}
              onOpenRecordsTab={(t) => {
                setRecordsInitialTab(t);
                setSection('records');
              }}
              onOpenAwardsTab={(t) => {
                setAwardsInitialTab(t);
                setSection('awards');
              }}
              onOpenSimModal={() => setSimModalOpen(true)}
              onSimulateWeek={handleSimulateWeek}
              onAdvanceWeeks={handleAdvanceWeeks}
              onStartNextSeason={handleStartNextSeason}
              onOpenSeasonEnd={() => setSeasonEndModalOpen(true)}
              isSimulating={isWorking}
              isViewingPastSnapshot={isViewingPastWeek}
              bookmarks={bookmarks}
              shortlist={shortlist}
              onToggleBookmark={handleToggleBookmark}
              onToggleShortlist={handleToggleShortlist}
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
              bookmarks={bookmarks}
              shortlist={shortlist}
              onToggleBookmark={handleToggleBookmark}
              onToggleShortlist={handleToggleShortlist}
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
              saveId={activeSave?.id}
              years={activeSave?.years}
              initialTab={awardsInitialTab}
              onInspect={(t) => setInspector(t)}
              onAttachMatchesFile={handleAttachMatchesFile}
            />
          )}

          {section === 'records' && (
            <RecordsView
              state={bundle.state}
              matchesDb={bundle.matchesDb}
              digest={bundle.digest}
              initialTab={recordsInitialTab}
              shortlist={shortlist}
              onToggleShortlist={handleToggleShortlist}
              onCompareClubH2H={(clubA, clubB) => {
                setInitialH2H({ mode: 'club', entityA: clubA, entityB: clubB });
                setDbInitialMode('h2h');
                setSection('database');
              }}
              onInspect={(t) => setInspector(t)}
              onUpdateState={handleSaveLiveEditorState}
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
          bookmarks={bookmarks}
          shortlist={shortlist}
          onToggleBookmark={handleToggleBookmark}
          onToggleShortlist={handleToggleShortlist}
          onClose={() => setInspector(null)}
          onInspect={(t) => setInspector(t)}
          onCompareH2H={(kind, name) => {
            setInspector(null);
            setInitialH2H({ mode: kind, entityA: name });
            setDbInitialMode('h2h');
            setSection('database');
          }}
          onUpdateState={handleSaveLiveEditorState}
        />
      )}

      {activeSave && (
        <SimModal
          open={simModalOpen}
          latestYear={activeSave.latestYear}
          currentWeek={activeSave.currentWeek ?? currentLiveWeek}
          leaguesCount={bundle ? Object.keys(bundle.state.players || {}).length : 12}
          clubsCount={
            bundle
              ? Object.values(bundle.state.players || {}).reduce(
                  (acc, lg) => acc + Object.keys(lg.clubs || {}).length,
                  0
                )
              : 192
          }
          isSimulating={isWorking}
          stopRequested={simStopRequested}
          progressText={progressText}
          progressPct={progressPct}
          onClose={() => setSimModalOpen(false)}
          onRunSimulation={handleRunSimulation}
          onFinishCurrentSeason={() => {
            setSimModalOpen(false);
            void handleAdvanceWeeks('season_end');
          }}
          onRequestStop={() => {
            simAbortRef.current = true;
            setSimStopRequested(true);
          }}
        />
      )}

      <SeasonEndModal
        open={seasonEndModalOpen}
        bundle={bundle}
        isWorking={isWorking}
        onStartNextSeason={() => void handleStartNextSeason()}
        onClose={() => setSeasonEndModalOpen(false)}
      />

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

      <UpdatesModal
        open={updatesOpen}
        onClose={() => setUpdatesOpen(false)}
      />

      <DriveSyncModal
        open={driveSyncOpen}
        user={driveUser}
        needsReconnect={driveNeedsReconnect}
        isChecking={driveChecking}
        isSyncing={driveSyncing}
        statusText={driveStatusText}
        errorMsg={driveErrorMsg}
        plan={drivePlan}
        lastSyncedAt={lastDriveSyncedAt}
        onClose={() => setDriveSyncOpen(false)}
        onSignIn={() => void handleDriveSignIn()}
        onSignOut={() => void handleDriveSignOut()}
        onRefreshPlan={() => void refreshDrivePlan()}
        onDownloadCloudSaves={(ids) => void handleDownloadCloudSaves(ids)}
        onConfirmPushToDrive={(opts) => void handleConfirmPushToDrive(opts)}
        onDiscardPendingDeletes={() => void handleDiscardPendingDeletes()}
      />

      {showBackToTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-[#121824] px-3 py-2 text-xs font-semibold text-slate-200 shadow-xl hover:border-amber-400/50 hover:text-amber-300 transition-colors"
          aria-label="Back to top"
        >
          <ArrowUp className="h-3.5 w-3.5 text-amber-400" />
          <span>Top</span>
        </button>
      )}

      {toastMsg && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 rounded-md border border-emerald-400/30 bg-[#121824] px-4 py-2.5 text-xs font-medium text-emerald-300 shadow-2xl">
          {toastMsg}
        </div>
      )}
    </div>
  );
}
