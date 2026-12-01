import { computeBallonDorFromState } from '../engine/ballonDor';
import { marketValue, migrateState, playerAvgRating } from '../engine/generator';
import type { AiChatMessage, CustomDatabase, PlayerSeasonSnapshot, SaveSlot, SeasonBundle } from '../types/gcff';

const DB_NAME = 'gcff_studio_db';
const DB_VERSION = 2;
const SAVES_STORE = 'saves';
const SEASONS_STORE = 'seasons';
const DATABASES_STORE = 'databases';
const ACTIVE_SAVE_KEY = 'gcff_active_save_id';
const AI_CHAT_KEY_PREFIX = 'gcff_ai_chat_';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SAVES_STORE)) {
        db.createObjectStore(SAVES_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(SEASONS_STORE)) {
        const store = db.createObjectStore(SEASONS_STORE, { keyPath: ['saveId', 'year'] });
        store.createIndex('bySave', 'saveId', { unique: false });
      }
      if (!db.objectStoreNames.contains(DATABASES_STORE)) {
        db.createObjectStore(DATABASES_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function getActiveSaveId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_SAVE_KEY);
  } catch {
    return null;
  }
}

export function setActiveSaveId(id: string | null): void {
  try {
    if (id) localStorage.setItem(ACTIVE_SAVE_KEY, id);
    else localStorage.removeItem(ACTIVE_SAVE_KEY);
  } catch {
    // ignore storage restriction
  }
}

export function loadAiChatMessages(saveId: string): AiChatMessage[] | null {
  try {
    const raw = localStorage.getItem(`${AI_CHAT_KEY_PREFIX}${saveId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? (parsed as AiChatMessage[]) : null;
  } catch {
    return null;
  }
}

export function saveAiChatMessages(saveId: string, messages: AiChatMessage[]): void {
  const limits = [250, 150, 80, 30];
  for (const cap of limits) {
    try {
      const trimmed = messages.slice(-cap);
      localStorage.setItem(`${AI_CHAT_KEY_PREFIX}${saveId}`, JSON.stringify(trimmed));
      return;
    } catch {
      // try smaller slice on QuotaExceededError
    }
  }
}

export function clearAiChatMessages(saveId: string): void {
  try {
    localStorage.removeItem(`${AI_CHAT_KEY_PREFIX}${saveId}`);
  } catch {
    // ignore storage restriction
  }
}

export async function listSaves(): Promise<SaveSlot[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(SAVES_STORE, 'readonly');
    const store = tx.objectStore(SAVES_STORE);
    const req = store.getAll();
    req.onsuccess = () => {
      const list = (req.result as SaveSlot[]).sort(
        (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );
      resolve(list);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function saveSeasonBundle(saveName: string, saveId: string, bundle: SeasonBundle): Promise<SaveSlot> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([SAVES_STORE, SEASONS_STORE], 'readwrite');
    const savesStore = tx.objectStore(SAVES_STORE);
    const seasonsStore = tx.objectStore(SEASONS_STORE);

    const getReq = savesStore.get(saveId);
    getReq.onsuccess = () => {
      const existing = getReq.result as SaveSlot | undefined;
      const now = new Date().toISOString();
      const yearsSet = new Set<number>(existing?.years || []);
      yearsSet.add(bundle.year);
      const years = Array.from(yearsSet).sort((a, b) => a - b);
      const slot: SaveSlot = {
        id: saveId,
        name: existing?.name || saveName,
        years,
        latestYear: years[years.length - 1],
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };
      savesStore.put(slot);
      seasonsStore.put(bundle);
      tx.oncomplete = () => resolve(slot);
    };
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadSeasonBundle(saveId: string, year: number): Promise<SeasonBundle | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(SEASONS_STORE, 'readonly');
    const store = tx.objectStore(SEASONS_STORE);
    const req = store.get([saveId, year]);
    req.onsuccess = () => resolve((req.result as SeasonBundle) || null);
    req.onerror = () => reject(req.error);
  });
}

export async function loadAllSeasonsForSave(saveId: string): Promise<SeasonBundle[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(SEASONS_STORE, 'readonly');
    const store = tx.objectStore(SEASONS_STORE);
    const idx = store.index('bySave');
    const req = idx.getAll(IDBKeyRange.only(saveId));
    req.onsuccess = () => {
      const list = ((req.result as SeasonBundle[]) || []).sort((a, b) => a.year - b.year);
      resolve(list);
    };
    req.onerror = () => reject(req.error);
  });
}

interface TrackedPeakInfo {
  peakOvr: number;
  peakYear: number;
  peakClub: string;
  snapshots: Map<number, PlayerSeasonSnapshot>;
}

/**
 * Repairs legacy saves loaded from IndexedDB where earlier seasons pre-dated Gen-5 peak_overall / season_history / Top-100 Ballon d'Or.
 */
export async function backfillBundleFromHistory(
  saveId: string,
  saveName: string,
  bundle: SeasonBundle
): Promise<SeasonBundle> {
  const state = bundle.state;
  const targetYear = bundle.year;

  let needsHistoryScan = false;
  for (const rp of state.retired_players || []) {
    const histLen = rp.career_stats?.season_history?.length || 0;
    if (
      rp.peak_overall === undefined ||
      !rp.peak_overall_year ||
      (rp.peak_overall <= rp.overall_at_retirement && rp.age_at_retirement >= 31) ||
      (histLen === 0 && (rp.career_stats?.seasons || 0) > 0)
    ) {
      needsHistoryScan = true;
      break;
    }
  }
  if (!needsHistoryScan) {
    outer: for (const lg of Object.values(state.players || {})) {
      for (const club of Object.values(lg.clubs || {})) {
        for (const p of club.players || []) {
          const histLen = p.career_stats?.season_history?.length || 0;
          if (
            p.peak_overall === undefined ||
            !p.peak_overall_year ||
            (p.age >= 29 && p.peak_overall <= p.overall && (p.career_stats?.seasons || 0) > 0 && histLen === 0) ||
            (histLen < (p.career_stats?.seasons || 0))
          ) {
            needsHistoryScan = true;
            break outer;
          }
        }
      }
    }
  }

  let changed = false;
  const working: SeasonBundle = structuredClone(bundle);
  if ((working.state.meta?.economy_version ?? 0) < 3) {
    const { state: migrated } = migrateState(working.state, working.state.meta?.seed);
    working.state = migrated;
    changed = true;
  }
  const wState = working.state;

  if (needsHistoryScan) {
    const allBundles = (await loadAllSeasonsForSave(saveId)).filter((b) => b.year <= targetYear);
    const byId = new Map<string, TrackedPeakInfo>();
    const byName = new Map<string, TrackedPeakInfo>();

    const recordPeak = (
      map: Map<string, TrackedPeakInfo>,
      key: string,
      ovr: number,
      yr: number,
      club: string,
      snapshot?: PlayerSeasonSnapshot
    ) => {
      if (!key) return;
      let rec = map.get(key);
      if (!rec) {
        rec = { peakOvr: ovr, peakYear: yr, peakClub: club, snapshots: new Map() };
        map.set(key, rec);
      } else if (ovr > rec.peakOvr) {
        rec.peakOvr = ovr;
        rec.peakYear = yr;
        rec.peakClub = club;
      }
      if (snapshot && !rec.snapshots.has(snapshot.year)) {
        rec.snapshots.set(snapshot.year, snapshot);
      }
    };

    for (const b of allBundles) {
      const bdorRankByKey = new Map<string, number>();
      const bdorPool = b.digest?.ballonDor?.top_100?.length
        ? b.digest.ballonDor.top_100
        : b.digest?.ballonDor?.top_10 || [];
      for (const c of bdorPool) {
        if (c.id) bdorRankByKey.set(c.id, c.rank);
        bdorRankByKey.set(c.name, c.rank);
      }

      for (const [lgCode, lg] of Object.entries(b.state?.players || {})) {
        for (const [cname, club] of Object.entries(lg.clubs || {})) {
          for (const p of club.players || []) {
            const s = p.season_stats;
            const snap: PlayerSeasonSnapshot | undefined =
              s && s.apps > 0
                ? {
                    year: b.year,
                    club: cname,
                    league: lgCode,
                    age: p.age,
                    overall: p.overall,
                    apps: s.apps,
                    starts: s.starts,
                    minutes: s.minutes,
                    goals: s.goals,
                    assists: s.assists,
                    motm: s.motm,
                    clean_sheets: s.clean_sheets,
                    saves: s.saves,
                    xg: Math.round((s.xg || 0) * 100) / 100,
                    avg_rating: playerAvgRating(p),
                    ballon_dor_rank: (p.id && bdorRankByKey.get(p.id)) || bdorRankByKey.get(p.name),
                  }
                : undefined;
            const bestOvr = Math.max(p.overall, p.peak_overall ?? p.overall);
            const bestYr =
              p.peak_overall && p.peak_overall > p.overall && p.peak_overall_year
                ? p.peak_overall_year
                : b.year;
            const bestClub =
              p.peak_overall && p.peak_overall > p.overall && p.peak_club ? p.peak_club : cname;
            if (p.id) recordPeak(byId, p.id, bestOvr, bestYr, bestClub, snap);
            recordPeak(byName, p.name, bestOvr, bestYr, bestClub, snap);
          }
        }
      }
    }

    const mergeHistory = (
      existing: PlayerSeasonSnapshot[] | undefined,
      tracked: TrackedPeakInfo | undefined
    ): PlayerSeasonSnapshot[] => {
      const map = new Map<number, PlayerSeasonSnapshot>();
      if (tracked) {
        for (const [yr, sh] of tracked.snapshots.entries()) map.set(yr, sh);
      }
      for (const sh of existing || []) map.set(sh.year, sh);
      return Array.from(map.values()).sort((a, b) => a.year - b.year);
    };

    for (const lg of Object.values(wState.players || {})) {
      for (const [cname, club] of Object.entries(lg.clubs || {})) {
        for (const p of club.players || []) {
          const tracked = (p.id && byId.get(p.id)) || byName.get(p.name);
          if (tracked) {
            const merged = mergeHistory(p.career_stats?.season_history, tracked);
            if (merged.length > (p.career_stats?.season_history?.length || 0)) {
              p.career_stats.season_history = merged;
              changed = true;
            }
            const peakOvr = Math.max(tracked.peakOvr, p.overall, ...merged.map((m) => m.overall));
            if (peakOvr > (p.peak_overall ?? 0) || !p.peak_overall_year) {
              p.peak_overall = Math.max(p.peak_overall ?? 0, peakOvr);
              if (tracked.peakOvr >= p.peak_overall) {
                p.peak_overall_year = tracked.peakYear;
                p.peak_club = tracked.peakClub;
              } else {
                p.peak_overall_year = p.peak_overall_year ?? wState.meta.year;
                p.peak_club = p.peak_club ?? cname;
              }
              changed = true;
            }
          }
        }
      }
    }

    for (const rp of wState.retired_players || []) {
      const tracked = (rp.id && byId.get(rp.id)) || byName.get(rp.name);
      if (tracked) {
        const merged = mergeHistory(rp.career_stats?.season_history, tracked);
        if (merged.length > (rp.career_stats?.season_history?.length || 0)) {
          rp.career_stats.season_history = merged;
          changed = true;
        }
        const peakOvr = Math.max(tracked.peakOvr, rp.overall_at_retirement, ...merged.map((m) => m.overall));
        if (peakOvr > (rp.peak_overall ?? 0) || !rp.peak_overall_year) {
          rp.peak_overall = Math.max(rp.peak_overall ?? 0, peakOvr);
          if (tracked.peakOvr >= rp.peak_overall) {
            rp.peak_overall_year = tracked.peakYear;
            rp.peak_club = tracked.peakClub;
          } else {
            rp.peak_overall_year = rp.peak_overall_year ?? rp.retired_year;
            rp.peak_club = rp.peak_club ?? rp.club_at_retirement;
          }
          changed = true;
        }
      }
    }

    if (working.digest) {
      const rpByName = new Map((wState.retired_players || []).map((r) => [r.name, r]));
      if (working.digest.retiredThisYear) {
        working.digest.retiredThisYear = working.digest.retiredThisYear.map((r) => {
          const updated = rpByName.get(r.name);
          return updated ? { ...r, peak_overall: updated.peak_overall } : r;
        });
      }
      if (working.digest.retiredBdorWinners) {
        working.digest.retiredBdorWinners = working.digest.retiredBdorWinners.map((r) => {
          const updated = rpByName.get(r.name);
          return updated || r;
        });
      }
    }
  }

  // Normalize stale high potential on already-declined active veterans
  for (const lg of Object.values(wState.players || {})) {
    for (const club of Object.values(lg.clubs || {})) {
      for (const p of club.players || []) {
        if (p.age >= 30 && p.potential > p.overall) {
          p.peak_overall = Math.max(p.peak_overall ?? p.overall, p.overall);
          p.potential =
            p.age >= 31
              ? p.overall
              : Math.max(p.overall, Math.round((p.overall + p.potential) / 2));
          p.market_value = marketValue(p.overall, p.potential, p.age, p.squad_role || 'Squad');
          changed = true;
        }
      }
    }
  }

  // Backfill Ballon d'Or Top 100 on older saves that only persisted Top 10
  if (
    working.digest?.ballonDor &&
    (!working.digest.ballonDor.top_100 || working.digest.ballonDor.top_100.length <= 10)
  ) {
    const hydrated = computeBallonDorFromState(
      wState,
      working.matchesDb,
      working.digest.ballonDor.num_coaches || 500,
      wState.meta?.seed ?? targetYear * 7919,
      working.digest.ballonDor.top_10
    );
    if (hydrated && (hydrated.top_100?.length || 0) > (working.digest.ballonDor.top_100?.length || 0)) {
      working.digest.ballonDor = hydrated;
      changed = true;
    }
  }

  if (changed) {
    working.updatedAt = new Date().toISOString();
    await saveSeasonBundle(saveName, saveId, working);
  }
  return working;
}

export async function renameSave(saveId: string, newName: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(SAVES_STORE, 'readwrite');
    const store = tx.objectStore(SAVES_STORE);
    const req = store.get(saveId);
    req.onsuccess = () => {
      const slot = req.result as SaveSlot | undefined;
      if (slot) {
        slot.name = newName;
        slot.updatedAt = new Date().toISOString();
        store.put(slot);
      }
      tx.oncomplete = () => resolve();
    };
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteSave(saveId: string): Promise<void> {
  clearAiChatMessages(saveId);
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([SAVES_STORE, SEASONS_STORE], 'readwrite');
    tx.objectStore(SAVES_STORE).delete(saveId);
    const seasonsStore = tx.objectStore(SEASONS_STORE);
    const idx = seasonsStore.index('bySave');
    const cursorReq = idx.openCursor(IDBKeyRange.only(saveId));
    cursorReq.onsuccess = () => {
      const cursor = cursorReq.result;
      if (cursor) {
        cursor.delete();
        cursor.continue();
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listDatabases(): Promise<CustomDatabase[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DATABASES_STORE, 'readonly');
    const store = tx.objectStore(DATABASES_STORE);
    const req = store.getAll();
    req.onsuccess = () => {
      const list = (req.result as CustomDatabase[])
        .filter((d) => !d.isDefault && d.id !== 'db_gcff_default')
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
      resolve(list);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function getDatabase(id: string): Promise<CustomDatabase | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DATABASES_STORE, 'readonly');
    const store = tx.objectStore(DATABASES_STORE);
    const req = store.get(id);
    req.onsuccess = () => resolve((req.result as CustomDatabase) || null);
    req.onerror = () => reject(req.error);
  });
}

export async function saveDatabase(database: CustomDatabase): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DATABASES_STORE, 'readwrite');
    const store = tx.objectStore(DATABASES_STORE);
    store.put(database);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteDatabase(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DATABASES_STORE, 'readwrite');
    const store = tx.objectStore(DATABASES_STORE);
    store.delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
