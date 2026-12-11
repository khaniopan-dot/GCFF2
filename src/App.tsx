import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import { AwardsView } from './components/AwardsView';
import { CompetitionsView } from './components/CompetitionsView';
import { DatabaseView, type DbMode } from './components/DatabaseView';
import { ImportModal } from './components/ImportModal';
import { InspectorDrawer } from './components/InspectorDrawer';
import { OverviewView } from './components/OverviewView';
import { RecordsView } from './components/RecordsView';
import { SimModal } from './components/SimModal';
import { TopBar } from './components/TopBar';
import { UpdatesModal } from './components/UpdatesModal';
import { WelcomeView } from './components/WelcomeView';
import { WorkspaceBar } from './components/WorkspaceBar';
import { LiveEditorModal } from './components/sandbox/LiveEditorModal';
import { AskAiModal } from './components/AskAiModal';
import { runBuildDigest, runGenerateWorld, runSimulateSeason } from './engine/workerClient';
import { getLeagueWealthTier, isTier2League } from './engine/constants';
import { computeFacilityUpkeepWeeklyM, getClubMedicalProfile } from './engine/facilities';
import { clamp } from './engine/generator';
import {
  deleteSave,
  getActiveSaveId,
  getCachedSeasonBundle,
  listSaves,
  loadAiChatMessages,
  loadAndPrepareSeasonBundle,
  loadSeasonBundle,
  prefetchAdjacentSeasons,
  renameSave,
  saveAiChatMessages,
  saveSeasonBundle,
  setActiveSaveId,
} from './storage/db';
import { scanSeasonFilesForTalk } from './utils/seasonScanner';
import { buildQueryEntityDossiers, buildUniverseFacts } from './utils/universeContext';
import {
  describeToolCallForUi,
  executeUniverseToolCall,
  type UniverseToolCall,
} from './utils/universeTools';
import type {
  AiChatMessage,
  AppSection,
  InspectorTarget,
  MatchesDatabase,
  SaveSlot,
  SeasonBundle,
  SeasonTalkData,
  StateFile,
} from './types/gcff';

function createWelcomeChatMessage(year: number, seasonsCount: number): AiChatMessage {
  return {
    id: 'welcome',
    role: 'model',
    isSystem: true,
    text: `Hello! I'm your AI Football Desk Host & Universe Oracle. I now have direct tool access to your entire universe (Season ${year}, ${seasonsCount} seasons simulated)—every matchday & box score, every player's attributes & 5-year OVR forecast, club squads, transfers, H2H rivalries, and historical archives.\n\nAsk me anything—no detail is off limits!`,
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  };
}

async function waitForApiHealthy(maxWaitMs = 9000): Promise<void> {
  const deadline = Date.now() + maxWaitMs;
  let delay = 900;
  while (Date.now() < deadline) {
    try {
      const res = await fetch('/api/health', {
        cache: 'no-store',
        signal: AbortSignal.timeout(3000),
      });
      const text = await res.text();
      if (res.ok && text.trim().startsWith('{')) {
        return;
      }
    } catch {
      // keep polling until deadline
    }
    await new Promise((r) => setTimeout(r, delay));
    delay = Math.min(2500, delay + 600);
  }
}

async function fetchApiJson<T>(url: string, init: RequestInit): Promise<{ ok: boolean; status: number; data: T & { error?: string } }> {
  let retried503 = false;
  for (let attempt = 0; attempt < 4; attempt++) {
    let response: Response;
    try {
      response = await fetch(url, {
        ...init,
        cache: 'no-store',
        signal: init.signal ?? AbortSignal.timeout(35000),
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'TimeoutError') {
        throw new Error('AI request timed out waiting for a response. Please click Retry.');
      }
      if (attempt < 2) {
        await waitForApiHealthy(5000);
        continue;
      }
      throw err;
    }

    const rawText = await response.text();
    const trimmed = rawText.trim();
    const looksLikeHtml = /^<(?:!doctype|html|head|body)\b/i.test(trimmed);

    if (!looksLikeHtml) {
      try {
        const parsed = JSON.parse(rawText) as T & { error?: string };
        if (response.status === 503 && !retried503) {
          retried503 = true;
          await new Promise((r) => setTimeout(r, 1500));
          continue;
        }
        return { ok: response.ok, status: response.status, data: parsed };
      } catch {
        throw new Error(`Unexpected non-JSON response from AI server (HTTP ${response.status}).`);
      }
    }

    // Proxy/container returned an HTML splash or restart page — wait for /api/health JSON and retry
    if (attempt < 3) {
      await waitForApiHealthy(4000 + attempt * 1500);
      continue;
    }

    throw new Error(
      `AI server returned an HTML page instead of JSON (HTTP ${response.status}). Try refreshing the page or clicking Retry.`
    );
  }
  throw new Error('Failed to reach AI server.');
}

export default function App() {
  const [initializing, setInitializing] = useState(true);
  const [saves, setSaves] = useState<SaveSlot[]>([]);
  const [activeSave, setActiveSave] = useState<SaveSlot | null>(null);
  const [bundle, setBundle] = useState<SeasonBundle | null>(null);

  const [section, setSection] = useState<AppSection>('overview');
  const [dbSearch, setDbSearch] = useState('');
  const [dbInitialMode, setDbInitialMode] = useState<DbMode | undefined>(undefined);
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
  const [askAiOpen, setAskAiOpen] = useState(false);
  const [updatesOpen, setUpdatesOpen] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);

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
      notify(exists ? 'Removed player from shortlist' : 'Added player to transfer shortlist!');
      return next;
    });
  };

  const handleSimulateWeek = async () => {
    if (!activeSave || !bundle || isWorking) return;
    setIsWorking(true);
    setProgressText('Simulating next 1 week...');
    setProgressPct(20);
    try {
      const state = structuredClone(bundle.state) as StateFile;
      const currentWk = (state.meta as any).currentWeek || 0;
      const nextWk = currentWk + 1;
      (state.meta as any).currentWeek = nextWk;

      for (const [lgCode, lgInfo] of Object.entries(state.players || {})) {
        const wealthTier = getLeagueWealthTier(lgCode, lgInfo);
        const isTier2 = isTier2League(lgCode, lgInfo);
        for (const club of Object.values(lgInfo.clubs || {})) {
          const med = getClubMedicalProfile(club);
          if (club.finances) {
            const weeklyWageM = ((club.finances.weekly_wage_bill || 50) * 1) / 1000;
            const { stadiumCostM, academyCostM, facilityUpkeepCostM, staffAdminCostM } =
              computeFacilityUpkeepWeeklyM(club, wealthTier, isTier2, 1);
            club.finances.balance -=
              weeklyWageM + stadiumCostM + academyCostM + facilityUpkeepCostM + staffAdminCostM;
            club.finances.season_expenses.player_wages += weeklyWageM;
            club.finances.season_expenses.stadium_maintenance += stadiumCostM;
            club.finances.season_expenses.academy_operations += academyCostM;
            club.finances.season_expenses.facility_upkeep =
              (club.finances.season_expenses.facility_upkeep || 0) + facilityUpkeepCostM;
            club.finances.season_expenses.staff_and_admin += staffAdminCostM;
          }
          for (const p of club.players || []) {
            p.condition = clamp((p.condition ?? 100) + 25, 20, 100);
            p.sharpness = clamp((p.sharpness ?? 75) - 3, 40, 100);
            if (p.season_stats && (p.season_stats.injured_weeks || 0) > 0) {
              p.season_stats.injured_weeks = Math.max(0, p.season_stats.injured_weeks - 1);
              if (p.season_stats.injured_weeks > 0 && Math.random() < med.extraRecoveryChance) {
                p.season_stats.injured_weeks = Math.max(0, p.season_stats.injured_weeks - 1);
              }
            }
          }
        }
      }

      setProgressPct(80);
      const updatedBundle: SeasonBundle = {
        ...bundle,
        state,
        updatedAt: new Date().toISOString(),
      };
      await saveSeasonBundle(activeSave.name, activeSave.id, updatedBundle);
      setBundle(updatedBundle);
      setProgressPct(100);
      notify(`Advanced week ${nextWk} successfully! (Finances, injuries & fitness updated)`);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to simulate week');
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
    await saveSeasonBundle(activeSave.name, activeSave.id, updatedBundle);
    setBundle(updatedBundle);
  };

  const [isWorking, setIsWorking] = useState(false);
  const [simStopRequested, setSimStopRequested] = useState(false);
  const simAbortRef = useRef(false);
  const [switchingYear, setSwitchingYear] = useState<number | null>(null);
  const selectYearSeqRef = useRef(0);
  const [progressText, setProgressText] = useState('');
  const [progressPct, setProgressPct] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [seasonTalkLoading, setSeasonTalkLoading] = useState(false);
  const [seasonTalkError, setSeasonTalkError] = useState<string | null>(null);
  const [talkAttemptCount, setTalkAttemptCount] = useState(0);

  const [chatSessions, setChatSessions] = useState<Record<string, AiChatMessage[]>>({});
  const [chatLoadingBySave, setChatLoadingBySave] = useState<Record<string, boolean>>({});
  const [chatStatusBySave, setChatStatusBySave] = useState<Record<string, string | null>>({});
  const chatSessionsRef = useRef(chatSessions);
  chatSessionsRef.current = chatSessions;
  const chatLoadingRef = useRef(chatLoadingBySave);
  chatLoadingRef.current = chatLoadingBySave;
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
    const loaded = await loadAndPrepareSeasonBundle(targetSave.id, targetSave.name, targetYear);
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

  // Warm adjacent seasons in RAM during idle time for instant stepper clicks
  useEffect(() => {
    if (!activeSave || !bundle) return;
    prefetchAdjacentSeasons(activeSave.id, activeSave.name, activeSave.years, bundle.year);
  }, [activeSave, bundle]);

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
    setSeasonTalkError(null);
    setSwitchingYear(null);
    selectYearSeqRef.current += 1;
    await refreshFromDb(saveId);
    setShowNewWorld(false);
  };

  const handleSelectYear = async (year: number) => {
    if (!activeSave) return;
    if (bundle?.year === year && switchingYear === null) return;
    const seq = ++selectYearSeqRef.current;
    setErrorMsg(null);
    setSeasonTalkError(null);

    const cached = getCachedSeasonBundle(activeSave.id, year);
    if (cached) {
      setSwitchingYear(null);
      startTransition(() => {
        setBundle(cached);
      });
      return;
    }

    setSwitchingYear(year);
    try {
      const prepared = await loadAndPrepareSeasonBundle(activeSave.id, activeSave.name, year);
      if (seq !== selectYearSeqRef.current) return;
      if (prepared) {
        startTransition(() => {
          setBundle(prepared);
          setSwitchingYear(null);
        });
      } else {
        setSwitchingYear(null);
      }
    } catch (err) {
      if (seq === selectYearSeqRef.current) {
        setSwitchingYear(null);
        setErrorMsg(err instanceof Error ? err.message : `Failed to load Season ${year}.`);
      }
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

  const handleRenameSave = async (saveId: string, newName: string) => {
    await renameSave(saveId, newName);
    const updated = await listSaves();
    setSaves(updated);
    const matched = updated.find((s) => s.id === saveId);
    if (matched) setActiveSave(matched);
    notify(`Renamed universe to "${newName}"`);
  };

  const handleDeleteSave = async (saveId: string) => {
    await deleteSave(saveId);
    setChatSessions((prev) => {
      const next = { ...prev };
      delete next[saveId];
      return next;
    });
    await refreshFromDb(null);
    setInspector(null);
    setSeasonTalkError(null);
    notify('Universe deleted');
  };

  // Load persisted AI chat session from localStorage whenever activeSave changes
  useEffect(() => {
    if (!activeSave || !bundle) return;
    const saveId = activeSave.id;
    setChatSessions((prev) => {
      if (prev[saveId]) return prev;
      const stored = loadAiChatMessages(saveId);
      const initial =
        stored || [createWelcomeChatMessage(bundle.state.meta?.year || 2026, bundle.state.history?.length || 0)];
      return { ...prev, [saveId]: initial };
    });
  }, [activeSave, bundle]);

  const activeChatMessages = useMemo(() => {
    if (!activeSave || !bundle) return [];
    return (
      chatSessions[activeSave.id] || [
        createWelcomeChatMessage(bundle.state.meta?.year || 2026, bundle.state.history?.length || 0),
      ]
    );
  }, [activeSave, bundle, chatSessions]);

  const activeChatLoading = activeSave ? Boolean(chatLoadingBySave[activeSave.id]) : false;
  const activeChatStatus = activeSave ? chatStatusBySave[activeSave.id] || null : null;

  const updateChatSession = useCallback((saveId: string, updater: (prev: AiChatMessage[]) => AiChatMessage[]) => {
    setChatSessions((prev) => {
      const current = prev[saveId] || [];
      const next = updater(current);
      saveAiChatMessages(saveId, next);
      return { ...prev, [saveId]: next };
    });
  }, []);

  const handleSendAiChat = useCallback(
    async (prompt: string, isRetry = false) => {
      if (!activeSave || !bundle) return;
      const targetSaveId = activeSave.id;
      if (chatLoadingRef.current[targetSaveId]) return;

      const textToSend = prompt.trim();
      if (!textToSend) return;

      const existing =
        chatSessionsRef.current[targetSaveId] ||
        loadAiChatMessages(targetSaveId) || [
          createWelcomeChatMessage(bundle.state.meta?.year || 2026, bundle.state.history?.length || 0),
        ];

      const historyMessages = existing.filter((m) => !m.isSystem && !m.isError);

      if (!isRetry) {
        const userMsg: AiChatMessage = {
          id: `user_${Date.now()}`,
          role: 'user',
          text: textToSend,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };
        updateChatSession(targetSaveId, () => [...existing.filter((m) => !m.isError), userMsg]);
      } else {
        updateChatSession(targetSaveId, () => existing.filter((m) => !m.isError));
      }

      setChatLoadingBySave((prev) => ({ ...prev, [targetSaveId]: true }));
      setChatStatusBySave((prev) => ({ ...prev, [targetSaveId]: 'Analyzing question & universe archive...' }));

      try {
        const historyForApi = (
          isRetry && historyMessages.length > 0 && historyMessages[historyMessages.length - 1].role === 'user'
            ? historyMessages.slice(0, -1)
            : historyMessages
        ).map((m) => ({ role: m.role, text: m.text }));

        const recentTexts = historyForApi.slice(-4).map((m) => m.text);
        const universeFacts = {
          ...buildUniverseFacts(bundle.state, bundle.digest),
          availableSavedYears: activeSave.years,
          leaguesList: Object.entries(bundle.state.players || {}).map(([code, lg]) => ({
            code,
            name: lg.name,
            clubsCount: Object.keys(lg.clubs || {}).length,
          })),
          customCupsList: Object.entries(bundle.state.cups || {}).map(([id, c]) => ({
            id,
            name: c.name,
            shortName: c.shortName,
            frequency: c.frequency,
          })),
          hasCurrentMatchesDb: Boolean(bundle.matchesDb),
        };
        const entityDossiers = buildQueryEntityDossiers(bundle.state, bundle.digest, textToSend, recentTexts);

        const toolCtx = {
          saveId: targetSaveId,
          availableYears: activeSave.years,
          state: bundle.state,
          matchesDb: bundle.matchesDb,
          digest: bundle.digest,
        };

        interface ChatApiResponse {
          status?: 'tool_calls' | 'final';
          reply?: string;
          functionCalls?: UniverseToolCall[];
          conversationContents?: Array<Record<string, unknown>>;
        }

        let response = await fetchApiJson<ChatApiResponse>('/api/universe-chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: textToSend,
            history: historyForApi,
            context: universeFacts,
            entityDossiers,
          }),
        });

        const MAX_TOOL_ROUNDS = 7;
        let round = 0;

        while (
          response.ok &&
          response.data.status === 'tool_calls' &&
          Array.isArray(response.data.functionCalls) &&
          response.data.functionCalls.length > 0 &&
          Array.isArray(response.data.conversationContents) &&
          round < MAX_TOOL_ROUNDS
        ) {
          round++;
          const calls = response.data.functionCalls;
          setChatStatusBySave((prev) => ({
            ...prev,
            [targetSaveId]: describeToolCallForUi(calls[0]),
          }));

          const toolResults = await Promise.all(
            calls.map(async (fc) => ({
              id: fc.id,
              name: fc.name,
              output: await executeUniverseToolCall(toolCtx, fc),
            }))
          );

          const toolResponseContent = {
            role: 'user',
            parts: toolResults.map((r) => ({
              functionResponse: {
                ...(r.id ? { id: r.id } : {}),
                name: r.name,
                response: { output: r.output },
              },
            })),
          };

          const nextContents = [...response.data.conversationContents, toolResponseContent];

          setChatStatusBySave((prev) => ({
            ...prev,
            [targetSaveId]:
              round >= MAX_TOOL_ROUNDS ? 'Synthesizing final answer...' : 'Cross-checking findings...',
          }));

          response = await fetchApiJson<ChatApiResponse>('/api/universe-chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              conversationContents: nextContents,
              context: universeFacts,
              entityDossiers,
              forceFinalAnswer: round >= MAX_TOOL_ROUNDS,
            }),
          });
        }

        if (!response.ok || !response.data.reply) {
          throw new Error(response.data.error || `AI request failed (${response.status}).`);
        }

        const botMsg: AiChatMessage = {
          id: `bot_${Date.now()}`,
          role: 'model',
          text: response.data.reply,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };

        updateChatSession(targetSaveId, (curr) => [...curr, botMsg]);
      } catch (err) {
        const errorMsg: AiChatMessage = {
          id: `err_${Date.now()}`,
          role: 'model',
          isError: true,
          retryPrompt: textToSend,
          text: err instanceof Error ? err.message : 'Failed to communicate with AI Desk.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };
        updateChatSession(targetSaveId, (curr) => [...curr, errorMsg]);
      } finally {
        setChatLoadingBySave((prev) => ({ ...prev, [targetSaveId]: false }));
        setChatStatusBySave((prev) => ({ ...prev, [targetSaveId]: null }));
      }
    },
    [activeSave, bundle, updateChatSession]
  );

  const handleClearAiChat = useCallback(() => {
    if (!activeSave) return;
    const resetMsg: AiChatMessage = {
      id: `reset_${Date.now()}`,
      role: 'model',
      isSystem: true,
      text: `Conversation cleared. Ask me any question about your universe—players, clubs, tactics, transfers, or historical records!`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    updateChatSession(activeSave.id, () => [resetMsg]);
  }, [activeSave, updateChatSession]);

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

      const { ok, status, data } = await fetchApiJson<SeasonTalkData>('/api/season-talk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          year: bundle.year,
          seedOffset: nextAttempt,
          dossier,
        }),
      });
      if (!ok) {
        throw new Error(data.error || `Season Talk request failed (${status}).`);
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
          if (sec === section && !showNewWorld) {
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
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
        onOpenUpdates={() => setUpdatesOpen(true)}
        onSimulateWeek={handleSimulateWeek}
        onPrimaryAction={() => {
          if (hasActiveWorld) {
            setSimModalOpen(true);
          } else {
            setShowNewWorld(true);
          }
        }}
      />

      {hasActiveWorld && bundle && activeSave && (
        <WorkspaceBar
          saves={saves}
          activeSave={activeSave}
          activeYear={switchingYear ?? bundle.year}
          isSwitchingYear={switchingYear !== null}
          state={bundle.state}
          matchesDb={bundle.matchesDb}
          yearbookText={bundle.yearbookText}
          onSelectSave={handleSelectSave}
          onSelectYear={handleSelectYear}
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
              chatMessages={activeChatMessages}
              chatLoading={activeChatLoading}
              chatLoadingStatus={activeChatStatus}
              onSendChat={handleSendAiChat}
              onClearChat={handleClearAiChat}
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
          onRequestStop={() => {
            simAbortRef.current = true;
            setSimStopRequested(true);
          }}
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
          messages={activeChatMessages}
          loading={activeChatLoading}
          loadingStatus={activeChatStatus}
          onSendMessage={handleSendAiChat}
          onClearChat={handleClearAiChat}
          onInspect={(t) => setInspector(t)}
        />
      )}

      <UpdatesModal
        open={updatesOpen}
        onClose={() => setUpdatesOpen(false)}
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
