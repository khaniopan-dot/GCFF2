import { computeBallonDorFromState } from '../engine/ballonDor';
import { migrateState, playerAvgRating, recalculatePlayerMarketValue } from '../engine/generator';
import type { CustomDatabase, PlayerSeasonSnapshot, SaveSlot, SeasonBundle } from '../types/gcff';

const DB_NAME = 'gcff_studio_db';
const DB_VERSION = 3;
const SAVES_STORE = 'saves';
const SEASONS_STORE = 'seasons';
const WEEKS_STORE = 'weeks';
const DATABASES_STORE = 'databases';
const ACTIVE_SAVE_KEY = 'gcff_active_save_id';
const CURRENT_BACKFILL_VERSION = 1;
const SEASON_CACHE_MAX = 12;
const WEEK_CACHE_MAX = 18;

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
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
      if (!db.objectStoreNames.contains(WEEKS_STORE)) {
        const wStore = db.createObjectStore(WEEKS_STORE, { keyPath: ['saveId', 'year', 'week'] });
        wStore.createIndex('bySaveYear', ['saveId', 'year'], { unique: false });
        wStore.createIndex('bySave', 'saveId', { unique: false });
      }
      if (!db.objectStoreNames.contains(DATABASES_STORE)) {
        db.createObjectStore(DATABASES_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      db.onclose = () => {
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
  });
  return dbPromise;
}

async function compressToGzipBytes(data: unknown): Promise<Uint8Array> {
  const jsonText = JSON.stringify(data);
  if (typeof CompressionStream === 'undefined') {
    return new TextEncoder().encode(jsonText);
  }
  const stream = new Blob([jsonText], { type: 'application/json' })
    .stream()
    .pipeThrough(new CompressionStream('gzip'));
  const buffer = await new Response(stream).arrayBuffer();
  return new Uint8Array(buffer);
}

async function decompressGzipBytes<T>(bytes: Uint8Array): Promise<T> {
  const isGzip = bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
  if (isGzip && typeof DecompressionStream !== 'undefined') {
    const stream = new Blob([bytes as unknown as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'));
    const text = await new Response(stream).text();
    return JSON.parse(text) as T;
  }
  const text = new TextDecoder().decode(bytes);
  return JSON.parse(text) as T;
}

async function compressSeasonPayload(bundle: SeasonBundle): Promise<Uint8Array> {
  return compressToGzipBytes({
    state: bundle.state,
    matchesDb: bundle.matchesDb,
    digest: bundle.digest,
    yearbookText: bundle.yearbookText,
    seasonTalk: bundle.seasonTalk,
    updatedAt: bundle.updatedAt,
  });
}

function parseSeasonBundleRecord(
  rec: SeasonBundle | { saveId: string; year: number; updatedAt?: string; _compressed?: Uint8Array }
): Promise<SeasonBundle> {
  if ('_compressed' in rec && rec._compressed) {
    const rawBytes = rec._compressed instanceof Uint8Array ? rec._compressed : new Uint8Array(rec._compressed);
    return decompressGzipBytes<Omit<SeasonBundle, 'saveId' | 'year'>>(rawBytes).then((payload) => ({
      saveId: rec.saveId,
      year: rec.year,
      ...payload,
    }));
  }
  return Promise.resolve(rec as SeasonBundle);
}

async function compressAndStoreSeasonLegacy(saveId: string, year: number, bundle: SeasonBundle): Promise<void> {
  try {
    const compressed = await compressSeasonPayload(bundle);
    const db = await openDb();
    const tx = db.transaction(SEASONS_STORE, 'readwrite');
    tx.objectStore(SEASONS_STORE).put({
      saveId,
      year,
      updatedAt: bundle.updatedAt || new Date().toISOString(),
      _compressed: compressed,
    });
  } catch {
    // Non-critical background storage optimization
  }
}

let hasCleanedUpStaleWeeks = false;
async function backgroundCleanupStaleWeeks(db: IDBDatabase): Promise<void> {
  if (hasCleanedUpStaleWeeks) return;
  hasCleanedUpStaleWeeks = true;
  try {
    const tx = db.transaction([SAVES_STORE, WEEKS_STORE], 'readwrite');
    const savesStore = tx.objectStore(SAVES_STORE);
    const weeksStore = tx.objectStore(WEEKS_STORE);
    const bySaveYear = weeksStore.index('bySaveYear');
    const savesReq = savesStore.getAll();
    savesReq.onsuccess = () => {
      const saves = (savesReq.result as SaveSlot[]) || [];
      for (const slot of saves) {
        if (slot.years && slot.years.length > 2) {
          const pruneYears = slot.years.slice(0, slot.years.length - 2);
          let modified = false;
          const weeksByYear = { ...(slot.weeksByYear || {}) };
          for (const py of pruneYears) {
            if (weeksByYear[py]) {
              delete weeksByYear[py];
              modified = true;
            }
            const cReq = bySaveYear.openCursor(IDBKeyRange.only([slot.id, py]));
            cReq.onsuccess = () => {
              const c = cReq.result;
              if (c) {
                c.delete();
                c.continue();
              }
            };
          }
          if (modified) {
            slot.weeksByYear = weeksByYear;
            savesStore.put(slot);
          }
        }
      }
    };
  } catch {
    // Non-critical background maintenance
  }
}

// In-memory LRU cache of prepared SeasonBundles keyed by `${saveId}::${year}`
const seasonCache = new Map<string, SeasonBundle>();
const weekCache = new Map<string, SeasonBundle>();
const inflightSeasonLoads = new Map<string, Promise<SeasonBundle | null>>();
const verifiedBundles = new WeakSet<SeasonBundle>();
const verifiedSeasonKeys = new Set<string>();

function cacheKey(saveId: string, year: number): string {
  return `${saveId}::${year}`;
}

function weekCacheKey(saveId: string, year: number, week: number): string {
  return `${saveId}::${year}::${week}`;
}

export function getCachedWeekBundle(saveId: string, year: number, week: number): SeasonBundle | null {
  const key = weekCacheKey(saveId, year, week);
  const hit = weekCache.get(key);
  if (!hit) return null;
  weekCache.delete(key);
  weekCache.set(key, hit);
  return hit;
}

function setCachedWeekBundle(saveId: string, year: number, week: number, bundle: SeasonBundle): void {
  const key = weekCacheKey(saveId, year, week);
  if (weekCache.has(key)) weekCache.delete(key);
  weekCache.set(key, bundle);
  while (weekCache.size > WEEK_CACHE_MAX) {
    const oldestKey = weekCache.keys().next().value;
    if (oldestKey === undefined) break;
    weekCache.delete(oldestKey);
  }
}

export function getCachedSeasonBundle(saveId: string, year: number): SeasonBundle | null {
  const key = cacheKey(saveId, year);
  const hit = seasonCache.get(key);
  if (!hit) return null;
  // Refresh LRU order
  seasonCache.delete(key);
  seasonCache.set(key, hit);
  return hit;
}

function setCachedSeasonBundle(saveId: string, bundle: SeasonBundle): void {
  const key = cacheKey(saveId, bundle.year);
  if (seasonCache.has(key)) {
    seasonCache.delete(key);
  }
  seasonCache.set(key, bundle);
  while (seasonCache.size > SEASON_CACHE_MAX) {
    const oldestKey = seasonCache.keys().next().value;
    if (oldestKey === undefined) break;
    seasonCache.delete(oldestKey);
  }
}

function invalidateSaveCache(saveId: string): void {
  const prefix = `${saveId}::`;
  for (const key of Array.from(seasonCache.keys())) {
    if (key.startsWith(prefix)) seasonCache.delete(key);
  }
  for (const key of Array.from(weekCache.keys())) {
    if (key.startsWith(prefix)) weekCache.delete(key);
  }
  for (const key of Array.from(verifiedSeasonKeys)) {
    if (key.startsWith(prefix)) verifiedSeasonKeys.delete(key);
  }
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

export async function listSaves(): Promise<SaveSlot[]> {
  const db = await openDb();
  void backgroundCleanupStaleWeeks(db);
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
  if (bundle.state?.meta && bundle.state.meta.backfill_version === undefined) {
    bundle.state.meta.backfill_version = CURRENT_BACKFILL_VERSION;
  }
  const wk = bundle.state?.live_season?.currentWeek ?? bundle.state?.meta?.currentWeek;

  const compressedSeason = await compressSeasonPayload(bundle);
  const compressedWeek = wk !== undefined ? await compressToGzipBytes(bundle) : null;

  return new Promise((resolve, reject) => {
    const tx = db.transaction([SAVES_STORE, SEASONS_STORE, WEEKS_STORE], 'readwrite');
    const savesStore = tx.objectStore(SAVES_STORE);
    const seasonsStore = tx.objectStore(SEASONS_STORE);
    const weeksStore = tx.objectStore(WEEKS_STORE);

    const getReq = savesStore.get(saveId);
    getReq.onsuccess = () => {
      const existing = getReq.result as SaveSlot | undefined;
      const now = new Date().toISOString();
      const yearsSet = new Set<number>(existing?.years || []);
      yearsSet.add(bundle.year);
      const years = Array.from(yearsSet).sort((a, b) => a - b);
      const weeksByYear: Record<number, number[]> = { ...(existing?.weeksByYear || {}) };
      if (wk !== undefined) {
        const wSet = new Set<number>(weeksByYear[bundle.year] || []);
        wSet.add(wk);
        weeksByYear[bundle.year] = Array.from(wSet).sort((a, b) => a - b);
      }

      // Auto-prune weekly snapshots older than recent 2 seasons to prevent unneeded storage bloat
      if (years.length > 2) {
        const pruneYears = years.slice(0, years.length - 2);
        const bySaveYear = weeksStore.index('bySaveYear');
        for (const py of pruneYears) {
          delete weeksByYear[py];
          const cursorReq = bySaveYear.openCursor(IDBKeyRange.only([saveId, py]));
          cursorReq.onsuccess = () => {
            const c = cursorReq.result;
            if (c) {
              c.delete();
              c.continue();
            }
          };
        }
      }

      const seasonUpdatedAt: Record<number, string> = {
        ...(existing?.seasonUpdatedAt || {}),
        [bundle.year]: bundle.updatedAt || now,
      };
      const slot: SaveSlot = {
        id: saveId,
        name: existing?.name || saveName,
        years,
        latestYear: years[years.length - 1],
        currentWeek: wk ?? existing?.currentWeek,
        weeksByYear,
        seasonUpdatedAt,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };
      savesStore.put(slot);
      seasonsStore.put({
        saveId,
        year: bundle.year,
        updatedAt: bundle.updatedAt || now,
        _compressed: compressedSeason,
      });
      if (wk !== undefined && compressedWeek) {
        weeksStore.put({ saveId, year: bundle.year, week: wk, _compressed: compressedWeek });
      }
      tx.oncomplete = () => {
        verifiedBundles.add(bundle);
        verifiedSeasonKeys.add(cacheKey(saveId, bundle.year));
        setCachedSeasonBundle(saveId, bundle);
        if (wk !== undefined) setCachedWeekBundle(saveId, bundle.year, wk, bundle);
        resolve(slot);
      };
    };
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveWeekSnapshotsBatch(
  saveName: string,
  saveId: string,
  year: number,
  snapshots: Array<{ week: number; bundle: SeasonBundle }>,
  finalBundle: SeasonBundle
): Promise<SaveSlot> {
  const db = await openDb();
  if (finalBundle.state?.meta && finalBundle.state.meta.backfill_version === undefined) {
    finalBundle.state.meta.backfill_version = CURRENT_BACKFILL_VERSION;
  }
  const finalWk =
    finalBundle.state?.live_season?.currentWeek ??
    finalBundle.state?.meta?.currentWeek ??
    (snapshots.length ? snapshots[snapshots.length - 1].week : 0);

  const compressedFinalSeason = await compressSeasonPayload(finalBundle);
  const compressedFinalWeek = await compressToGzipBytes(finalBundle);
  const compressedSnapshots = await Promise.all(
    snapshots.map(async (s) => {
      if (s.bundle.state?.meta && s.bundle.state.meta.backfill_version === undefined) {
        s.bundle.state.meta.backfill_version = CURRENT_BACKFILL_VERSION;
      }
      return {
        week: s.week,
        bundle: s.bundle,
        _compressed: await compressToGzipBytes(s.bundle),
      };
    })
  );

  return new Promise((resolve, reject) => {
    const tx = db.transaction([SAVES_STORE, SEASONS_STORE, WEEKS_STORE], 'readwrite');
    const savesStore = tx.objectStore(SAVES_STORE);
    const seasonsStore = tx.objectStore(SEASONS_STORE);
    const weeksStore = tx.objectStore(WEEKS_STORE);

    const getReq = savesStore.get(saveId);
    getReq.onsuccess = () => {
      const existing = getReq.result as SaveSlot | undefined;
      const now = new Date().toISOString();
      const yearsSet = new Set<number>(existing?.years || []);
      yearsSet.add(year);
      const years = Array.from(yearsSet).sort((a, b) => a - b);

      const weeksByYear: Record<number, number[]> = { ...(existing?.weeksByYear || {}) };
      const wSet = new Set<number>(weeksByYear[year] || []);
      for (const s of snapshots) wSet.add(s.week);
      wSet.add(finalWk);
      weeksByYear[year] = Array.from(wSet).sort((a, b) => a - b);

      // Keep detailed weekly snapshots for recent 2 seasons to avoid excessive IndexedDB bloat
      if (years.length > 2) {
        const pruneYears = years.slice(0, years.length - 2);
        const bySaveYear = weeksStore.index('bySaveYear');
        for (const py of pruneYears) {
          delete weeksByYear[py];
          const cursorReq = bySaveYear.openCursor(IDBKeyRange.only([saveId, py]));
          cursorReq.onsuccess = () => {
            const c = cursorReq.result;
            if (c) {
              c.delete();
              c.continue();
            }
          };
        }
      }

      const seasonUpdatedAt: Record<number, string> = {
        ...(existing?.seasonUpdatedAt || {}),
        [year]: finalBundle.updatedAt || now,
      };
      const slot: SaveSlot = {
        id: saveId,
        name: existing?.name || saveName,
        years,
        latestYear: years[years.length - 1],
        currentWeek: finalWk,
        weeksByYear,
        seasonUpdatedAt,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };
      savesStore.put(slot);
      seasonsStore.put({
        saveId,
        year,
        updatedAt: finalBundle.updatedAt || now,
        _compressed: compressedFinalSeason,
      });
      for (const s of compressedSnapshots) {
        weeksStore.put({ saveId, year, week: s.week, _compressed: s._compressed });
      }
      weeksStore.put({ saveId, year, week: finalWk, _compressed: compressedFinalWeek });

      tx.oncomplete = () => {
        verifiedBundles.add(finalBundle);
        verifiedSeasonKeys.add(cacheKey(saveId, year));
        setCachedSeasonBundle(saveId, finalBundle);
        for (const s of snapshots) {
          setCachedWeekBundle(saveId, year, s.week, s.bundle);
        }
        setCachedWeekBundle(saveId, year, finalWk, finalBundle);
        resolve(slot);
      };
    };
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadWeekSnapshot(
  saveId: string,
  year: number,
  week: number
): Promise<SeasonBundle | null> {
  const cached = getCachedWeekBundle(saveId, year, week);
  if (cached) return cached;

  const db = await openDb();
  const fromWeeks = await new Promise<SeasonBundle | null>((resolve, reject) => {
    const tx = db.transaction(WEEKS_STORE, 'readonly');
    const req = tx.objectStore(WEEKS_STORE).get([saveId, year, week]);
    req.onsuccess = async () => {
      try {
        const rec = req.result as { bundle?: SeasonBundle; _compressed?: Uint8Array } | undefined;
        if (!rec) {
          resolve(null);
          return;
        }
        if (rec._compressed) {
          const rawBytes = rec._compressed instanceof Uint8Array ? rec._compressed : new Uint8Array(rec._compressed);
          const b = await decompressGzipBytes<SeasonBundle>(rawBytes);
          resolve(b);
          return;
        }
        resolve(rec.bundle || null);
      } catch (err) {
        reject(err);
      }
    };
    req.onerror = () => reject(req.error);
  });
  if (fromWeeks) {
    setCachedWeekBundle(saveId, year, week, fromWeeks);
    return fromWeeks;
  }
  const fallback = await loadSeasonBundle(saveId, year);
  if (fallback && (fallback.state?.live_season?.currentWeek ?? fallback.state?.meta?.currentWeek ?? 0) === week) {
    setCachedWeekBundle(saveId, year, week, fallback);
    return fallback;
  }
  return null;
}

export async function listWeeksForYear(saveId: string, year: number): Promise<number[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(WEEKS_STORE, 'readonly');
    const idx = tx.objectStore(WEEKS_STORE).index('bySaveYear');
    const req = idx.getAllKeys(IDBKeyRange.only([saveId, year]));
    req.onsuccess = () => {
      const keys = (req.result as Array<[string, number, number]>) || [];
      const weeks = keys.map((k) => k[2]).sort((a, b) => a - b);
      resolve(weeks);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function truncateWeeksAfter(
  saveName: string,
  saveId: string,
  year: number,
  keepThroughWeek: number,
  restoredBundle: SeasonBundle
): Promise<SaveSlot> {
  const db = await openDb();
  for (const key of Array.from(weekCache.keys())) {
    if (key.startsWith(`${saveId}::${year}::`)) {
      const wkNum = Number(key.split('::')[2]);
      if (wkNum > keepThroughWeek) weekCache.delete(key);
    }
  }

  const [compressedSeason, compressedWeek] = await Promise.all([
    compressSeasonPayload(restoredBundle),
    compressToGzipBytes(restoredBundle),
  ]);

  return new Promise((resolve, reject) => {
    const tx = db.transaction([SAVES_STORE, SEASONS_STORE, WEEKS_STORE], 'readwrite');
    const savesStore = tx.objectStore(SAVES_STORE);
    const seasonsStore = tx.objectStore(SEASONS_STORE);
    const weeksStore = tx.objectStore(WEEKS_STORE);

    const bySaveYear = weeksStore.index('bySaveYear');
    const cursorReq = bySaveYear.openCursor(IDBKeyRange.only([saveId, year]));
    cursorReq.onsuccess = () => {
      const c = cursorReq.result;
      if (c) {
        const rec = c.value as { week: number };
        if (rec.week > keepThroughWeek) {
          c.delete();
        }
        c.continue();
      }
    };

    const getReq = savesStore.get(saveId);
    getReq.onsuccess = () => {
      const existing = getReq.result as SaveSlot | undefined;
      const now = new Date().toISOString();
      const years = Array.from(new Set([...(existing?.years || []), year]))
        .filter((y) => y <= year)
        .sort((a, b) => a - b);
      const weeksByYear: Record<number, number[]> = { ...(existing?.weeksByYear || {}) };
      weeksByYear[year] = (weeksByYear[year] || [0, keepThroughWeek])
        .filter((w) => w <= keepThroughWeek);
      if (!weeksByYear[year].includes(keepThroughWeek)) {
        weeksByYear[year].push(keepThroughWeek);
        weeksByYear[year].sort((a, b) => a - b);
      }

      const seasonUpdatedAt: Record<number, string> = {
        ...(existing?.seasonUpdatedAt || {}),
        [year]: restoredBundle.updatedAt || now,
      };
      const slot: SaveSlot = {
        id: saveId,
        name: existing?.name || saveName,
        years,
        latestYear: year,
        currentWeek: keepThroughWeek,
        weeksByYear,
        seasonUpdatedAt,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };
      savesStore.put(slot);
      seasonsStore.put({
        saveId,
        year,
        updatedAt: restoredBundle.updatedAt || now,
        _compressed: compressedSeason,
      });
      weeksStore.put({
        saveId,
        year,
        week: keepThroughWeek,
        _compressed: compressedWeek,
      });
      tx.oncomplete = () => {
        setCachedSeasonBundle(saveId, restoredBundle);
        setCachedWeekBundle(saveId, year, keepThroughWeek, restoredBundle);
        resolve(slot);
      };
    };
    tx.onerror = () => reject(tx.error);
  });
}

let weekPrefetchTimer: number | null = null;

export function prefetchAdjacentWeeks(
  saveId: string,
  year: number,
  weeks: number[],
  activeWeek: number
): void {
  if (weekPrefetchTimer !== null) {
    window.clearTimeout(weekPrefetchTimer);
    weekPrefetchTimer = null;
  }
  const idx = weeks.indexOf(activeWeek);
  if (idx < 0 || weeks.length <= 1) return;
  const targets: number[] = [];
  if (idx > 0) targets.push(weeks[idx - 1]);
  if (idx < weeks.length - 1) targets.push(weeks[idx + 1]);
  const uncached = targets.filter((w) => !getCachedWeekBundle(saveId, year, w));
  if (!uncached.length) return;

  weekPrefetchTimer = window.setTimeout(() => {
    weekPrefetchTimer = null;
    for (const w of uncached) {
      void loadWeekSnapshot(saveId, year, w).catch(() => {});
    }
  }, 100);
}

export async function loadSeasonBundle(saveId: string, year: number): Promise<SeasonBundle | null> {
  const cached = getCachedSeasonBundle(saveId, year);
  if (cached) return cached;

  const db = await openDb();
  const rawRecord = await new Promise<
    SeasonBundle | { saveId: string; year: number; updatedAt?: string; _compressed?: Uint8Array } | null
  >((resolve, reject) => {
    const tx = db.transaction(SEASONS_STORE, 'readonly');
    const store = tx.objectStore(SEASONS_STORE);
    const req = store.get([saveId, year]);
    req.onsuccess = () => resolve((req.result as any) || null);
    req.onerror = () => reject(req.error);
  });

  if (!rawRecord) return null;

  const bundle = await parseSeasonBundleRecord(rawRecord);
  setCachedSeasonBundle(saveId, bundle);

  // If this was an old uncompressed record, quietly re-compress in background to free storage
  if (!('_compressed' in rawRecord)) {
    void compressAndStoreSeasonLegacy(saveId, year, bundle);
  }

  return bundle;
}

export async function saveSeasonBundleRaw(
  saveName: string,
  saveId: string,
  bundle: SeasonBundle,
  remoteSlot?: SaveSlot
): Promise<SaveSlot> {
  const db = await openDb();
  const wk = bundle.state?.live_season?.currentWeek ?? bundle.state?.meta?.currentWeek;
  const [compressedSeason, compressedWeek] = await Promise.all([
    compressSeasonPayload({ ...bundle, saveId }),
    wk !== undefined ? compressToGzipBytes({ ...bundle, saveId }) : Promise.resolve(null),
  ]);
  return new Promise((resolve, reject) => {
    const tx = db.transaction([SAVES_STORE, SEASONS_STORE, WEEKS_STORE], 'readwrite');
    const savesStore = tx.objectStore(SAVES_STORE);
    const seasonsStore = tx.objectStore(SEASONS_STORE);
    const weeksStore = tx.objectStore(WEEKS_STORE);

    const getReq = savesStore.get(saveId);
    getReq.onsuccess = () => {
      const existing = getReq.result as SaveSlot | undefined;
      const now = new Date().toISOString();
      const years = Array.from(
        new Set([...(existing?.years || []), ...(remoteSlot?.years || []), bundle.year])
      ).sort((a, b) => a - b);
      const weeksByYear: Record<number, number[]> = { ...(existing?.weeksByYear || {}) };
      if (wk !== undefined) {
        const wSet = new Set<number>(weeksByYear[bundle.year] || []);
        wSet.add(wk);
        weeksByYear[bundle.year] = Array.from(wSet).sort((a, b) => a - b);
      }
      const seasonUpdatedAt: Record<number, string> = {
        ...(existing?.seasonUpdatedAt || {}),
        ...(remoteSlot?.seasonUpdatedAt || {}),
        [bundle.year]: bundle.updatedAt || remoteSlot?.updatedAt || now,
      };
      const slot: SaveSlot = {
        id: saveId,
        name: remoteSlot?.name || existing?.name || saveName,
        years,
        latestYear: years[years.length - 1],
        currentWeek:
          bundle.year === years[years.length - 1]
            ? wk ?? remoteSlot?.currentWeek ?? existing?.currentWeek
            : existing?.currentWeek ?? remoteSlot?.currentWeek,
        weeksByYear,
        seasonUpdatedAt,
        createdAt: existing?.createdAt || remoteSlot?.createdAt || now,
        updatedAt: remoteSlot?.updatedAt || existing?.updatedAt || now,
      };
      savesStore.put(slot);
      seasonsStore.put({
        saveId,
        year: bundle.year,
        updatedAt: bundle.updatedAt || now,
        _compressed: compressedSeason,
      });
      if (wk !== undefined && compressedWeek) {
        weeksStore.put({
          saveId,
          year: bundle.year,
          week: wk,
          _compressed: compressedWeek,
        });
      }
      tx.oncomplete = () => {
        setCachedSeasonBundle(saveId, { ...bundle, saveId });
        if (wk !== undefined) setCachedWeekBundle(saveId, bundle.year, wk, { ...bundle, saveId });
        resolve(slot);
      };
    };
    tx.onerror = () => reject(tx.error);
  });
}

export async function upsertSaveSlotMetadata(remoteSlot: SaveSlot): Promise<SaveSlot> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(SAVES_STORE, 'readwrite');
    const savesStore = tx.objectStore(SAVES_STORE);
    const getReq = savesStore.get(remoteSlot.id);
    getReq.onsuccess = () => {
      const existing = getReq.result as SaveSlot | undefined;
      const years = Array.from(
        new Set([...(existing?.years || []), ...(remoteSlot.years || [])])
      ).sort((a, b) => a - b);
      const merged: SaveSlot = {
        ...remoteSlot,
        years,
        latestYear: years[years.length - 1] ?? remoteSlot.latestYear,
        weeksByYear: existing?.weeksByYear || remoteSlot.weeksByYear,
        seasonUpdatedAt: {
          ...(existing?.seasonUpdatedAt || {}),
          ...(remoteSlot.seasonUpdatedAt || {}),
        },
        createdAt: existing?.createdAt || remoteSlot.createdAt,
        updatedAt:
          existing && new Date(existing.updatedAt).getTime() > new Date(remoteSlot.updatedAt).getTime()
            ? existing.updatedAt
            : remoteSlot.updatedAt,
      };
      savesStore.put(merged);
      tx.oncomplete = () => resolve(merged);
    };
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadAllSeasonsForSave(saveId: string): Promise<SeasonBundle[]> {
  const db = await openDb();
  const rawList = await new Promise<any[]>((resolve, reject) => {
    const tx = db.transaction(SEASONS_STORE, 'readonly');
    const store = tx.objectStore(SEASONS_STORE);
    const idx = store.index('bySave');
    const req = idx.getAll(IDBKeyRange.only(saveId));
    req.onsuccess = () => resolve((req.result as any[]) || []);
    req.onerror = () => reject(req.error);
  });

  const parsed = await Promise.all(rawList.map((r) => parseSeasonBundleRecord(r)));
  parsed.sort((a, b) => a.year - b.year);
  for (const b of parsed) {
    setCachedSeasonBundle(saveId, b);
  }
  return parsed;
}

interface TrackedPeakInfo {
  peakOvr: number;
  peakYear: number;
  peakClub: string;
  snapshots: Map<number, PlayerSeasonSnapshot>;
}

/**
 * Repairs legacy saves loaded from IndexedDB where earlier seasons pre-dated Gen-5 peak_overall / season_history / Top-100 Ballon d'Or.
 * Uses fast read-only checks first to avoid deep cloning or scanning all seasons on modern/already-verified bundles.
 */
export async function backfillBundleFromHistory(
  saveId: string,
  saveName: string,
  bundle: SeasonBundle
): Promise<SeasonBundle> {
  const key = cacheKey(saveId, bundle.year);
  if (verifiedBundles.has(bundle) || verifiedSeasonKeys.has(key)) {
    setCachedSeasonBundle(saveId, bundle);
    return bundle;
  }

  const state = bundle.state;
  const targetYear = bundle.year;
  const isModernFlagged =
    state.meta?.backfill_version === CURRENT_BACKFILL_VERSION &&
    (state.meta?.economy_version ?? 0) >= 4 &&
    (!bundle.digest?.ballonDor || (bundle.digest.ballonDor.top_100?.length ?? 0) > 10);

  if (isModernFlagged) {
    verifiedBundles.add(bundle);
    verifiedSeasonKeys.add(key);
    setCachedSeasonBundle(saveId, bundle);
    return bundle;
  }

  const needsEcoMigration = (state.meta?.economy_version ?? 0) < 4;
  const simSeasonsCount = state.history?.length || 0;

  let needsHistoryScan = false;
  for (const rp of state.retired_players || []) {
    const histLen = rp.career_stats?.season_history?.length || 0;
    if (
      rp.peak_overall === undefined ||
      !rp.peak_overall_year ||
      (rp.peak_overall <= rp.overall_at_retirement && rp.age_at_retirement >= 31) ||
      (histLen === 0 && (rp.career_stats?.seasons || 0) > 0 && simSeasonsCount > 0)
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
            (p.age >= 29 && p.peak_overall <= p.overall && (p.career_stats?.seasons || 0) > 0 && histLen === 0 && simSeasonsCount > 0)
          ) {
            needsHistoryScan = true;
            break outer;
          }
        }
      }
    }
  }

  let needsVeteranPotentialFix = false;
  vetOuter: for (const lg of Object.values(state.players || {})) {
    for (const club of Object.values(lg.clubs || {})) {
      for (const p of club.players || []) {
        if (p.age >= 30 && p.potential > p.overall) {
          needsVeteranPotentialFix = true;
          break vetOuter;
        }
      }
    }
  }

  const needsBdorTop100 = Boolean(
    bundle.digest?.ballonDor &&
      (!bundle.digest.ballonDor.top_100 || bundle.digest.ballonDor.top_100.length <= 10)
  );

  // Fast exit without cloning anything when no repairs are required
  if (!needsEcoMigration && !needsHistoryScan && !needsVeteranPotentialFix && !needsBdorTop100) {
    verifiedBundles.add(bundle);
    verifiedSeasonKeys.add(key);
    setCachedSeasonBundle(saveId, bundle);
    return bundle;
  }

  let changed = false;
  // Clone only mutable state & digest (never deep-clone matchesDb or yearbookText)
  const working: SeasonBundle = {
    ...bundle,
    state: structuredClone(bundle.state),
    digest: structuredClone(bundle.digest),
  };

  if (needsEcoMigration) {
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
      mapKey: string,
      ovr: number,
      yr: number,
      club: string,
      snapshot?: PlayerSeasonSnapshot
    ) => {
      if (!mapKey) return;
      let rec = map.get(mapKey);
      if (!rec) {
        rec = { peakOvr: ovr, peakYear: yr, peakClub: club, snapshots: new Map() };
        map.set(mapKey, rec);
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
  if (needsVeteranPotentialFix) {
    for (const lg of Object.values(wState.players || {})) {
      for (const club of Object.values(lg.clubs || {})) {
        for (const p of club.players || []) {
          if (p.age >= 30 && p.potential > p.overall) {
            p.peak_overall = Math.max(p.peak_overall ?? p.overall, p.overall);
            p.potential =
              p.age >= 31
                ? p.overall
                : Math.max(p.overall, Math.round((p.overall + p.potential) / 2));
            recalculatePlayerMarketValue(p);
            changed = true;
          }
        }
      }
    }
  }

  // Backfill Ballon d'Or Top 100 on older saves that only persisted Top 10
  if (needsBdorTop100 && working.digest?.ballonDor) {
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
    working.state.meta.backfill_version = CURRENT_BACKFILL_VERSION;
    working.updatedAt = new Date().toISOString();
    await saveSeasonBundle(saveName, saveId, working);
    verifiedBundles.add(working);
    verifiedSeasonKeys.add(key);
    setCachedSeasonBundle(saveId, working);
    return working;
  }

  verifiedBundles.add(bundle);
  verifiedSeasonKeys.add(key);
  setCachedSeasonBundle(saveId, bundle);
  return bundle;
}

/**
 * Loads, repairs (if legacy), and caches a season bundle, deduplicating concurrent requests for the same year.
 */
export async function loadAndPrepareSeasonBundle(
  saveId: string,
  saveName: string,
  year: number
): Promise<SeasonBundle | null> {
  const cached = getCachedSeasonBundle(saveId, year);
  if (cached) return cached;

  const key = cacheKey(saveId, year);
  const existingInflight = inflightSeasonLoads.get(key);
  if (existingInflight) return existingInflight;

  const task = (async () => {
    try {
      const raw = await loadSeasonBundle(saveId, year);
      if (!raw) return null;
      return await backfillBundleFromHistory(saveId, saveName, raw);
    } finally {
      inflightSeasonLoads.delete(key);
    }
  })();

  inflightSeasonLoads.set(key, task);
  return task;
}

let prefetchTimer: number | null = null;

/**
 * Quietly warms the in-memory cache for previous & next seasons during browser idle time so stepper clicks are instant.
 */
export function prefetchAdjacentSeasons(
  saveId: string,
  saveName: string,
  years: number[],
  activeYear: number
): void {
  if (prefetchTimer !== null) {
    window.clearTimeout(prefetchTimer);
    prefetchTimer = null;
  }
  const idx = years.indexOf(activeYear);
  if (idx < 0 || years.length <= 1) return;

  const targets: number[] = [];
  if (idx > 0) targets.push(years[idx - 1]);
  if (idx < years.length - 1) targets.push(years[idx + 1]);
  const uncached = targets.filter((y) => !getCachedSeasonBundle(saveId, y));
  if (uncached.length === 0) return;

  prefetchTimer = window.setTimeout(() => {
    prefetchTimer = null;
    const runNext = async (i: number) => {
      if (i >= uncached.length) return;
      try {
        await loadAndPrepareSeasonBundle(saveId, saveName, uncached[i]);
      } catch {
        // ignore background prefetch errors
      }
      if (i + 1 < uncached.length) {
        window.setTimeout(() => void runNext(i + 1), 80);
      }
    };
    void runNext(0);
  }, 140);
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
  invalidateSaveCache(saveId);
  try {
    localStorage.removeItem(`gcff_bookmarks_${saveId}`);
    localStorage.removeItem(`gcff_shortlist_${saveId}`);
    if (getActiveSaveId() === saveId) {
      setActiveSaveId(null);
    }
  } catch {
    // ignore storage errors
  }
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([SAVES_STORE, SEASONS_STORE, WEEKS_STORE], 'readwrite');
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
    const weeksStore = tx.objectStore(WEEKS_STORE);
    const wIdx = weeksStore.index('bySave');
    const wCursorReq = wIdx.openCursor(IDBKeyRange.only(saveId));
    wCursorReq.onsuccess = () => {
      const cursor = wCursorReq.result;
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
