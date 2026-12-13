import {
  listSaves,
  loadSeasonBundle,
  saveSeasonBundleRaw,
  upsertSaveSlotMetadata,
} from './db';
import { invalidateAccessToken } from './googleAuth';
import type { SaveSlot, SeasonBundle } from '../types/gcff';

export interface BookmarkEntry {
  type: 'club' | 'league' | 'nation' | 'player';
  id: string;
  label: string;
  sub?: string;
}

export interface DriveFileMeta {
  id: string;
  name: string;
  modifiedTime?: string;
  size?: string;
}

export interface DriveSaveEntry {
  slot: SaveSlot;
  seasonUpdatedAt: Record<number, string>;
  bookmarks: BookmarkEntry[];
  shortlist: string[];
}

export interface DriveManifest {
  version: 1;
  updatedAt: string;
  saves: Record<string, DriveSaveEntry>;
}

export interface UploadSeasonPlanItem {
  saveId: string;
  saveName: string;
  year: number;
  isOverwrite: boolean;
  localUpdatedAt: string;
  remoteUpdatedAt?: string;
  existingFileId?: string;
}

export interface DownloadSavePlanItem {
  saveId: string;
  saveName: string;
  years: number[];
  latestYear: number;
  remoteUpdatedAt: string;
  isNewToLocal: boolean;
  yearsToDownload: number[];
  hasConflict: boolean;
}

export interface DeleteDriveSavePlanItem {
  saveId: string;
  saveName: string;
  fileIds: string[];
  seasonCount: number;
}

export interface DriveSyncPlan {
  manifestFileId: string | null;
  remoteManifest: DriveManifest | null;
  remoteFiles: DriveFileMeta[];
  toUploadSeasons: UploadSeasonPlanItem[];
  toDownloadSaves: DownloadSavePlanItem[];
  toDeleteFromDrive: DeleteDriveSavePlanItem[];
  metadataOnlyUpdates: Array<{ saveId: string; saveName: string; reason: string }>;
  hasPendingMutations: boolean;
  hasDownloads: boolean;
}

export class DriveAuthExpiredError extends Error {
  constructor(message = 'Your Google Drive session expired. Please reconnect to continue syncing.') {
    super(message);
    this.name = 'DriveAuthExpiredError';
  }
}

const MANIFEST_FILENAME = 'gcff_manifest.json';
const KNOWN_DRIVE_SAVES_KEY = 'gcff_drive_known_save_ids';

export function readKnownDriveSaveIds(): string[] {
  try {
    const raw = localStorage.getItem(KNOWN_DRIVE_SAVES_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeKnownDriveSaveIds(ids: Iterable<string>): void {
  try {
    localStorage.setItem(KNOWN_DRIVE_SAVES_KEY, JSON.stringify(Array.from(new Set(ids))));
  } catch {
    // ignore storage errors
  }
}

export function addKnownDriveSaveIds(ids: string[]): void {
  if (!ids.length) return;
  const cur = new Set(readKnownDriveSaveIds());
  for (const id of ids) cur.add(id);
  writeKnownDriveSaveIds(cur);
}

export function removeKnownDriveSaveId(saveId: string): void {
  const cur = readKnownDriveSaveIds().filter((id) => id !== saveId);
  writeKnownDriveSaveIds(cur);
}

export function seasonFilename(saveId: string, year: number): string {
  return `gcff_season_${saveId}_${year}.json.gz`;
}

export function readLocalBookmarks(saveId: string): BookmarkEntry[] {
  try {
    const raw = localStorage.getItem(`gcff_bookmarks_${saveId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeLocalBookmarks(saveId: string, items: BookmarkEntry[]): void {
  try {
    localStorage.setItem(`gcff_bookmarks_${saveId}`, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

export function readLocalShortlist(saveId: string): string[] {
  try {
    const raw = localStorage.getItem(`gcff_shortlist_${saveId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeLocalShortlist(saveId: string, items: string[]): void {
  try {
    localStorage.setItem(`gcff_shortlist_${saveId}`, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

async function compressJsonGzip(data: unknown): Promise<{ bytes: Uint8Array; mime: string }> {
  const jsonText = JSON.stringify(data);
  if (typeof CompressionStream === 'undefined') {
    return {
      bytes: new TextEncoder().encode(jsonText),
      mime: 'application/json',
    };
  }
  const stream = new Blob([jsonText], { type: 'application/json' })
    .stream()
    .pipeThrough(new CompressionStream('gzip'));
  const buffer = await new Response(stream).arrayBuffer();
  return {
    bytes: new Uint8Array(buffer),
    mime: 'application/gzip',
  };
}

async function decompressJsonResponse<T>(res: Response): Promise<T> {
  const buf = await res.arrayBuffer();
  const bytes = new Uint8Array(buf);
  const isGzip = bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
  if (isGzip && typeof DecompressionStream !== 'undefined') {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    const text = await new Response(stream).text();
    return JSON.parse(text) as T;
  }
  const text = new TextDecoder().decode(bytes);
  return JSON.parse(text) as T;
}

async function driveFetch(url: string, accessToken: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401) {
    invalidateAccessToken();
    throw new DriveAuthExpiredError();
  }
  if (!res.ok) {
    let errDetail = `Google Drive request failed (HTTP ${res.status})`;
    try {
      const errJson = (await res.json()) as { error?: { message?: string } };
      if (errJson?.error?.message) errDetail = errJson.error.message;
    } catch {
      // ignore parse failure
    }
    if (
      res.status === 403 &&
      /insufficient|scope|permission/i.test(errDetail)
    ) {
      invalidateAccessToken();
      throw new DriveAuthExpiredError(
        'Google Drive permission scope is missing. Click Reconnect Google Drive and check the Google Drive permission box on the consent screen.'
      );
    }
    throw new Error(errDetail);
  }
  return res;
}

export async function listDriveAppDataFiles(accessToken: string): Promise<DriveFileMeta[]> {
  const files: DriveFileMeta[] = [];
  let pageToken: string | undefined;
  do {
    const params = new URLSearchParams({
      spaces: 'appDataFolder',
      pageSize: '200',
      fields: 'nextPageToken,files(id,name,modifiedTime,size)',
    });
    if (pageToken) params.set('pageToken', pageToken);
    const res = await driveFetch(
      `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
      accessToken
    );
    const data = (await res.json()) as {
      nextPageToken?: string;
      files?: DriveFileMeta[];
    };
    if (Array.isArray(data.files)) {
      files.push(...data.files);
    }
    pageToken = data.nextPageToken;
  } while (pageToken);
  return files;
}

export async function fetchDriveManifest(
  accessToken: string,
  files: DriveFileMeta[]
): Promise<{ fileId: string | null; manifest: DriveManifest | null }> {
  const manifestMeta = files.find((f) => f.name === MANIFEST_FILENAME);
  if (!manifestMeta) {
    return { fileId: null, manifest: null };
  }
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(manifestMeta.id)}?alt=media`,
    accessToken
  );
  const manifest = await decompressJsonResponse<DriveManifest>(res);
  return { fileId: manifestMeta.id, manifest };
}

export async function downloadSeasonFromDrive(
  accessToken: string,
  files: DriveFileMeta[],
  saveId: string,
  year: number
): Promise<SeasonBundle | null> {
  const targetName = seasonFilename(saveId, year);
  const file = files.find((f) => f.name === targetName);
  if (!file) return null;
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?alt=media`,
    accessToken
  );
  return decompressJsonResponse<SeasonBundle>(res);
}

async function uploadMultipartDriveFile(
  accessToken: string,
  name: string,
  payloadBytes: Uint8Array,
  mimeType: string,
  existingFileId?: string | null
): Promise<DriveFileMeta> {
  const boundary = `gcff_boundary_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  const metadata: Record<string, unknown> = {
    name,
    mimeType,
  };
  if (!existingFileId) {
    metadata.parents = ['appDataFolder'];
  }

  const preamble =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${mimeType}\r\n\r\n`;
  const closing = `\r\n--${boundary}--`;

  const body = new Blob([preamble, payloadBytes as BlobPart, closing], {
    type: `multipart/related; boundary=${boundary}`,
  });

  const url = existingFileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existingFileId)}?uploadType=multipart&fields=id,name,modifiedTime,size`
    : `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,modifiedTime,size`;

  const res = await driveFetch(url, accessToken, {
    method: existingFileId ? 'PATCH' : 'POST',
    body,
  });
  return (await res.json()) as DriveFileMeta;
}

async function deleteDriveFile(accessToken: string, fileId: string): Promise<boolean> {
  const headers = new Headers();
  headers.set('Authorization', `Bearer ${accessToken}`);
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    { method: 'DELETE', headers }
  );
  if (res.status === 404) {
    return false;
  }
  if (res.status === 401) {
    invalidateAccessToken();
    throw new DriveAuthExpiredError();
  }
  if (!res.ok) {
    let errDetail = `Google Drive request failed (HTTP ${res.status})`;
    try {
      const errJson = (await res.json()) as { error?: { message?: string } };
      if (errJson?.error?.message) errDetail = errJson.error.message;
    } catch {
      // ignore parse failure
    }
    if (res.status === 403 && /insufficient|scope|permission/i.test(errDetail)) {
      invalidateAccessToken();
      throw new DriveAuthExpiredError(
        'Google Drive permission scope is missing. Click Reconnect Google Drive and check the Google Drive permission box on the consent screen.'
      );
    }
    throw new Error(errDetail);
  }
  return true;
}

/**
 * Deletes an entire world save (all season archive files + its entry in gcff_manifest.json) from Google Drive appDataFolder.
 */
export async function deleteSaveFromDrive(
  accessToken: string,
  saveId: string
): Promise<{ deletedFilesCount: number; hadRemoteManifestEntry: boolean }> {
  const remoteFiles = await listDriveAppDataFiles(accessToken);
  const seasonPrefix = `gcff_season_${saveId}_`;
  const matchingFiles = remoteFiles.filter((f) => f.name.startsWith(seasonPrefix));

  let deletedFilesCount = 0;
  const BATCH_SIZE = 6;
  for (let i = 0; i < matchingFiles.length; i += BATCH_SIZE) {
    const batch = matchingFiles.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(batch.map((f) => deleteDriveFile(accessToken, f.id)));
    for (const removed of results) {
      if (removed) deletedFilesCount += 1;
    }
  }

  const { fileId: manifestFileId, manifest } = await fetchDriveManifest(accessToken, remoteFiles);
  let hadRemoteManifestEntry = false;
  if (manifest && manifest.saves && Object.prototype.hasOwnProperty.call(manifest.saves, saveId)) {
    hadRemoteManifestEntry = true;
    const nextSaves = { ...manifest.saves };
    delete nextSaves[saveId];
    const nextManifest: DriveManifest = {
      ...manifest,
      updatedAt: new Date().toISOString(),
      saves: nextSaves,
    };
    const manifestJson = new TextEncoder().encode(JSON.stringify(nextManifest));
    await uploadMultipartDriveFile(
      accessToken,
      MANIFEST_FILENAME,
      manifestJson,
      'application/json',
      manifestFileId
    );
  }

  removeKnownDriveSaveId(saveId);
  return { deletedFilesCount, hadRemoteManifestEntry };
}

function stableJsonEq(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Pure read-only comparison between local IndexedDB saves and Google Drive appDataFolder.
 * Never mutates or deletes any files on Google Drive.
 */
export async function buildDriveSyncPlan(
  accessToken: string,
  pendingDeletedSaveIds: string[] = []
): Promise<DriveSyncPlan> {
  const [localSaves, remoteFiles] = await Promise.all([
    listSaves(),
    listDriveAppDataFiles(accessToken),
  ]);
  const { fileId: manifestFileId, manifest: remoteManifest } = await fetchDriveManifest(
    accessToken,
    remoteFiles
  );

  const remoteByName = new Map(remoteFiles.map((f) => [f.name, f]));
  const localById = new Map(localSaves.map((s) => [s.id, s]));
  const pendingDeleteSet = new Set(pendingDeletedSaveIds);

  const toUploadSeasons: UploadSeasonPlanItem[] = [];
  const toDownloadSaves: DownloadSavePlanItem[] = [];
  const toDeleteFromDrive: DeleteDriveSavePlanItem[] = [];
  const metadataOnlyUpdates: Array<{ saveId: string; saveName: string; reason: string }> = [];

  // 1. Check local saves against Drive
  for (const localSlot of localSaves) {
    if (pendingDeleteSet.has(localSlot.id)) continue;
    const remoteEntry = remoteManifest?.saves?.[localSlot.id];
    const localSeasonUpdates = localSlot.seasonUpdatedAt || {};

    let saveHasSeasonUpload = false;
    for (const yr of localSlot.years) {
      const fname = seasonFilename(localSlot.id, yr);
      const existingFile = remoteByName.get(fname);
      const localTs = localSeasonUpdates[yr] || localSlot.updatedAt;
      const remoteTs = remoteEntry?.seasonUpdatedAt?.[yr] || existingFile?.modifiedTime;

      if (!existingFile) {
        toUploadSeasons.push({
          saveId: localSlot.id,
          saveName: localSlot.name,
          year: yr,
          isOverwrite: false,
          localUpdatedAt: localTs,
        });
        saveHasSeasonUpload = true;
      } else if (remoteTs && new Date(localTs).getTime() > new Date(remoteTs).getTime() + 1000) {
        toUploadSeasons.push({
          saveId: localSlot.id,
          saveName: localSlot.name,
          year: yr,
          isOverwrite: true,
          localUpdatedAt: localTs,
          remoteUpdatedAt: remoteTs,
          existingFileId: existingFile.id,
        });
        saveHasSeasonUpload = true;
      }
    }

    if (remoteEntry && !saveHasSeasonUpload) {
      const localBm = readLocalBookmarks(localSlot.id);
      const localSl = readLocalShortlist(localSlot.id);
      if (remoteEntry.slot.name !== localSlot.name) {
        metadataOnlyUpdates.push({
          saveId: localSlot.id,
          saveName: localSlot.name,
          reason: `Renamed from "${remoteEntry.slot.name}"`,
        });
      } else if (!stableJsonEq(remoteEntry.bookmarks || [], localBm) || !stableJsonEq(remoteEntry.shortlist || [], localSl)) {
        metadataOnlyUpdates.push({
          saveId: localSlot.id,
          saveName: localSlot.name,
          reason: 'Bookmarks / shortlist updated',
        });
      }
    }
  }

  // 2. Check remote saves against local IndexedDB
  const handledDeleteIds = new Set<string>();
  if (remoteManifest) {
    addKnownDriveSaveIds(Object.keys(remoteManifest.saves || {}));
    for (const [saveId, remoteEntry] of Object.entries(remoteManifest.saves || {})) {
      if (pendingDeleteSet.has(saveId)) {
        const matchingFiles = remoteFiles.filter((f) =>
          f.name.startsWith(`gcff_season_${saveId}_`)
        );
        toDeleteFromDrive.push({
          saveId,
          saveName: remoteEntry.slot.name,
          fileIds: matchingFiles.map((f) => f.id),
          seasonCount: matchingFiles.length,
        });
        handledDeleteIds.add(saveId);
        continue;
      }

      const localSlot = localById.get(saveId);
      if (!localSlot) {
        toDownloadSaves.push({
          saveId,
          saveName: remoteEntry.slot.name,
          years: remoteEntry.slot.years,
          latestYear: remoteEntry.slot.latestYear,
          remoteUpdatedAt: remoteEntry.slot.updatedAt,
          isNewToLocal: true,
          yearsToDownload: [remoteEntry.slot.latestYear],
          hasConflict: false,
        });
      } else {
        const missingLocally = remoteEntry.slot.years.filter((y) => !localSlot.years.includes(y));
        const newerOnDriveYears = remoteEntry.slot.years.filter((y) => {
          const rTs = remoteEntry.seasonUpdatedAt?.[y];
          const lTs = localSlot.seasonUpdatedAt?.[y] || localSlot.updatedAt;
          return rTs && new Date(rTs).getTime() > new Date(lTs).getTime() + 1000;
        });
        const yearsToDownload = Array.from(new Set([...missingLocally, ...newerOnDriveYears])).sort(
          (a, b) => a - b
        );
        if (yearsToDownload.length > 0) {
          toDownloadSaves.push({
            saveId,
            saveName: remoteEntry.slot.name,
            years: remoteEntry.slot.years,
            latestYear: remoteEntry.slot.latestYear,
            remoteUpdatedAt: remoteEntry.slot.updatedAt,
            isNewToLocal: false,
            yearsToDownload,
            hasConflict: newerOnDriveYears.length > 0,
          });
        }
      }
    }
  }

  // Also catch any orphaned Drive season files for pending-deleted worlds absent from remoteManifest
  for (const delId of pendingDeleteSet) {
    if (handledDeleteIds.has(delId)) continue;
    const orphanFiles = remoteFiles.filter((f) => f.name.startsWith(`gcff_season_${delId}_`));
    if (orphanFiles.length > 0) {
      toDeleteFromDrive.push({
        saveId: delId,
        saveName: delId,
        fileIds: orphanFiles.map((f) => f.id),
        seasonCount: orphanFiles.length,
      });
    }
  }

  const hasPendingMutations =
    toUploadSeasons.length > 0 ||
    toDeleteFromDrive.length > 0 ||
    metadataOnlyUpdates.length > 0 ||
    (!remoteManifest && localSaves.length > 0);

  return {
    manifestFileId,
    remoteManifest,
    remoteFiles,
    toUploadSeasons,
    toDownloadSaves,
    toDeleteFromDrive,
    metadataOnlyUpdates,
    hasPendingMutations,
    hasDownloads: toDownloadSaves.length > 0,
  };
}

/**
 * Downloads remote-only or newer cloud saves into local IndexedDB without mutating Google Drive.
 */
export async function pullSelectedCloudSavesToLocal(
  accessToken: string,
  plan: DriveSyncPlan,
  selectedSaveIds?: string[],
  onProgress?: (msg: string) => void
): Promise<{ downloadedCount: number; updatedSaveIds: string[] }> {
  const manifest = plan.remoteManifest;
  if (!manifest) return { downloadedCount: 0, updatedSaveIds: [] };

  let downloadedCount = 0;
  const updatedSaveIds: string[] = [];

  for (const item of plan.toDownloadSaves) {
    if (selectedSaveIds && !selectedSaveIds.includes(item.saveId)) continue;
    const entry = manifest.saves[item.saveId];
    if (!entry) continue;

    for (const yr of item.yearsToDownload) {
      onProgress?.(`Downloading ${item.saveName} (${yr}) from Google Drive...`);
      const bundle = await downloadSeasonFromDrive(accessToken, plan.remoteFiles, item.saveId, yr);
      if (bundle) {
        await saveSeasonBundleRaw(entry.slot.name, item.saveId, bundle, entry.slot);
        downloadedCount += 1;
      }
    }

    await upsertSaveSlotMetadata(entry.slot);

    // Hydrate bookmarks & shortlist if local doesn't have any or this is a new save
    if (item.isNewToLocal || readLocalBookmarks(item.saveId).length === 0) {
      if (entry.bookmarks?.length) writeLocalBookmarks(item.saveId, entry.bookmarks);
    }
    if (item.isNewToLocal || readLocalShortlist(item.saveId).length === 0) {
      if (entry.shortlist?.length) writeLocalShortlist(item.saveId, entry.shortlist);
    }
    updatedSaveIds.push(item.saveId);
  }

  return { downloadedCount, updatedSaveIds };
}

/**
 * Executes confirmed mutations (uploads, overwrites, deletes) on Google Drive appDataFolder.
 * Must ONLY be called after explicit user confirmation in the UI.
 */
export async function executeConfirmedDrivePush(
  accessToken: string,
  plan: DriveSyncPlan,
  options: {
    uploadSeasons: boolean;
    deleteFromDrive: boolean;
    updateMetadata: boolean;
  },
  onProgress?: (msg: string) => void
): Promise<{ uploadedCount: number; deletedCount: number }> {
  const nextManifest: DriveManifest = {
    version: 1,
    updatedAt: new Date().toISOString(),
    saves: { ...(plan.remoteManifest?.saves || {}) },
  };

  let uploadedCount = 0;
  let deletedCount = 0;

  if (options.deleteFromDrive) {
    for (const del of plan.toDeleteFromDrive) {
      onProgress?.(`Removing "${del.saveName}" from Google Drive...`);
      const BATCH_SIZE = 6;
      for (let i = 0; i < del.fileIds.length; i += BATCH_SIZE) {
        const batch = del.fileIds.slice(i, i + BATCH_SIZE);
        const results = await Promise.all(batch.map((fid) => deleteDriveFile(accessToken, fid)));
        for (const removed of results) {
          if (removed) deletedCount += 1;
        }
      }
      delete nextManifest.saves[del.saveId];
      removeKnownDriveSaveId(del.saveId);
    }
  }

  const localSaves = await listSaves();
  const deletedIdSet = new Set(
    options.deleteFromDrive ? plan.toDeleteFromDrive.map((d) => d.saveId) : []
  );

  if (options.uploadSeasons) {
    for (const up of plan.toUploadSeasons) {
      onProgress?.(`Compressing & uploading ${up.saveName} (${up.year})...`);
      const bundle = await loadSeasonBundle(up.saveId, up.year);
      if (!bundle) continue;
      const { bytes, mime } = await compressJsonGzip(bundle);
      const uploadedMeta = await uploadMultipartDriveFile(
        accessToken,
        seasonFilename(up.saveId, up.year),
        bytes,
        mime,
        up.existingFileId
      );
      uploadedCount += 1;

      const slot = localSaves.find((s) => s.id === up.saveId);
      if (slot) {
        const existingEntry = nextManifest.saves[slot.id];
        const seasonUpdatedAt: Record<number, string> = {
          ...(existingEntry?.seasonUpdatedAt || {}),
          ...(slot.seasonUpdatedAt || {}),
          [up.year]: uploadedMeta.modifiedTime || up.localUpdatedAt,
        };
        const { weeksByYear: _omitWeeks, ...portableSlot } = slot;
        nextManifest.saves[slot.id] = {
          slot: portableSlot,
          seasonUpdatedAt,
          bookmarks: readLocalBookmarks(slot.id),
          shortlist: readLocalShortlist(slot.id),
        };
      }
    }
  }

  if (options.uploadSeasons || options.updateMetadata || options.deleteFromDrive) {
    // Ensure manifest also reflects renames and bookmarks/shortlist changes for existing synced saves
    for (const slot of localSaves) {
      if (deletedIdSet.has(slot.id)) continue;
      const existing = nextManifest.saves[slot.id];
      if (!existing && !options.uploadSeasons) continue;
      const { weeksByYear: _omitWeeks, ...portableSlot } = slot;
      const mergedSeasonUpdatedAt: Record<number, string> = {
        ...(existing?.seasonUpdatedAt || {}),
      };
      if (options.uploadSeasons) {
        Object.assign(mergedSeasonUpdatedAt, slot.seasonUpdatedAt || {});
      }
      nextManifest.saves[slot.id] = {
        slot: {
          ...portableSlot,
          years: Array.from(
            new Set([...(existing?.slot.years || []), ...portableSlot.years])
          ).sort((a, b) => a - b),
        },
        seasonUpdatedAt: mergedSeasonUpdatedAt,
        bookmarks: readLocalBookmarks(slot.id),
        shortlist: readLocalShortlist(slot.id),
      };
    }

    addKnownDriveSaveIds(Object.keys(nextManifest.saves));
    onProgress?.('Updating Google Drive manifest...');
    const manifestJson = new TextEncoder().encode(JSON.stringify(nextManifest));
    await uploadMultipartDriveFile(
      accessToken,
      MANIFEST_FILENAME,
      manifestJson,
      'application/json',
      plan.manifestFileId
    );
  }

  return { uploadedCount, deletedCount };
}
