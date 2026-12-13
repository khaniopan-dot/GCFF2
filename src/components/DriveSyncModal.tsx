import { useEffect, useState } from 'react';
import {
  Cloud,
  CloudDownload,
  CloudOff,
  CloudUpload,
  Loader2,
  LogOut,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { DriveSyncPlan } from '../storage/driveSync';

interface DriveSyncModalProps {
  open: boolean;
  user: User | null;
  needsReconnect: boolean;
  isChecking: boolean;
  isSyncing: boolean;
  statusText: string;
  errorMsg: string | null;
  plan: DriveSyncPlan | null;
  lastSyncedAt: string | null;
  onClose: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onRefreshPlan: () => void;
  onDownloadCloudSaves: (saveIds?: string[]) => void;
  onConfirmPushToDrive: (options: {
    uploadSeasons: boolean;
    deleteFromDrive: boolean;
    updateMetadata: boolean;
  }) => void;
  onDiscardPendingDeletes: () => void;
}

export function GoogleSignInButton({
  onClick,
  disabled = false,
  label = 'Sign in with Google',
}: {
  onClick: () => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="inline-flex items-center justify-center gap-2.5 rounded-md border border-[#747775]/50 bg-white px-3.5 py-2 text-xs font-medium text-[#1F1F1F] shadow-sm hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
    >
      <svg
        version="1.1"
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 48 48"
        className="h-4 w-4 shrink-0"
        aria-hidden="true"
      >
        <path
          fill="#EA4335"
          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
        />
        <path
          fill="#4285F4"
          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
        />
        <path
          fill="#FBBC05"
          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
        />
        <path
          fill="#34A853"
          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
        />
        <path fill="none" d="M0 0h48v48H0z" />
      </svg>
      <span>{label}</span>
    </button>
  );
}

export function DriveSyncModal({
  open,
  user,
  needsReconnect,
  isChecking,
  isSyncing,
  statusText,
  errorMsg,
  plan,
  lastSyncedAt,
  onClose,
  onSignIn,
  onSignOut,
  onRefreshPlan,
  onDownloadCloudSaves,
  onConfirmPushToDrive,
  onDiscardPendingDeletes,
}: DriveSyncModalProps) {
  const [confirmPushOpen, setConfirmPushOpen] = useState(false);
  const [includeUploads, setIncludeUploads] = useState(true);
  const [includeDeletes, setIncludeDeletes] = useState(true);

  useEffect(() => {
    if (!open) {
      setConfirmPushOpen(false);
    }
  }, [open]);

  useEffect(() => {
    if (plan) {
      setIncludeUploads(plan.toUploadSeasons.length > 0 || plan.metadataOnlyUpdates.length > 0 || !plan.remoteManifest);
      setIncludeDeletes(plan.toDeleteFromDrive.length > 0);
    }
  }, [plan]);

  if (!open) return null;

  const isSignedInWithToken = Boolean(user && !needsReconnect);
  const overwriteCount = plan?.toUploadSeasons.filter((u) => u.isOverwrite).length ?? 0;
  const newUploadCount = plan?.toUploadSeasons.filter((u) => !u.isOverwrite).length ?? 0;
  const deleteSaveCount = plan?.toDeleteFromDrive.length ?? 0;
  const metaUpdateCount = plan?.metadataOnlyUpdates.length ?? 0;
  const downloadCount = plan?.toDownloadSaves.length ?? 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drive-sync-title"
    >
      <div className="w-full max-w-2xl overflow-hidden rounded-xl border border-white/15 bg-[#121824] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Cloud className="h-5 w-5 text-sky-400" />
            <div>
              <h2 id="drive-sync-title" className="font-display text-base font-bold text-slate-100">
                Google Drive Cloud Sync
              </h2>
              <p className="text-[11px] text-slate-400">
                Local-first saves in browser IndexedDB + compressed backups in your private Drive app folder
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
            aria-label="Close Drive sync dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[75vh] overflow-y-auto p-5 space-y-5">
          {/* Account Banner */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#0B0F17] p-4">
            {user ? (
              <div className="flex items-center gap-3 min-w-0">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Google user'}
                    className="h-9 w-9 rounded-full border border-white/15 object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-sky-500/20 text-xs font-bold text-sky-300">
                    {(user.email || 'G')[0].toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-slate-100">
                    {user.displayName || 'Google Account'}
                  </div>
                  <div className="truncate text-[11px] text-slate-400">{user.email}</div>
                  {lastSyncedAt && (
                    <div className="text-[10px] text-emerald-400">
                      Last checked: {new Date(lastSyncedAt).toLocaleTimeString()}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2.5 text-xs text-slate-300">
                <CloudOff className="h-4 w-4 text-slate-500" />
                <span>Not connected to Google Drive. Local IndexedDB saves remain active.</span>
              </div>
            )}

            <div className="flex items-center gap-2 shrink-0">
              {!user ? (
                <GoogleSignInButton onClick={onSignIn} disabled={isChecking || isSyncing} />
              ) : needsReconnect ? (
                <>
                  <GoogleSignInButton
                    onClick={onSignIn}
                    disabled={isChecking || isSyncing}
                    label="Reconnect Google Drive"
                  />
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="inline-flex items-center gap-1 rounded-md border border-white/10 px-2.5 py-2 text-xs text-slate-300 hover:bg-white/10 hover:text-white"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign out
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={isChecking || isSyncing}
                    onClick={onRefreshPlan}
                    className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/[0.09] disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${isChecking ? 'animate-spin' : ''}`} />
                    Check Drive
                  </button>
                  <button
                    type="button"
                    disabled={isChecking || isSyncing}
                    onClick={onSignOut}
                    className="inline-flex items-center gap-1 rounded-md border border-white/10 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-white/10 hover:text-white disabled:opacity-50"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign out
                  </button>
                </>
              )}
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
              {errorMsg}
            </div>
          )}

          {(isChecking || isSyncing) && (
            <div className="flex items-center gap-2.5 rounded-lg border border-sky-400/30 bg-sky-400/10 px-3.5 py-2.5 text-xs text-sky-200">
              <Loader2 className="h-4 w-4 animate-spin shrink-0" />
              <span>{statusText || 'Communicating with Google Drive...'}</span>
            </div>
          )}

          {isSignedInWithToken && plan && (
            <>
              {/* Cloud Downloads Section */}
              <div className="rounded-lg border border-white/10 bg-[#0B0F17]/80 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CloudDownload className="h-4 w-4 text-emerald-400" />
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                      Available from Google Drive ({downloadCount})
                    </h3>
                  </div>
                  {downloadCount > 0 && (
                    <button
                      type="button"
                      disabled={isChecking || isSyncing}
                      onClick={() => onDownloadCloudSaves()}
                      className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-[#0B0F17] hover:bg-emerald-400 disabled:opacity-50"
                    >
                      <CloudDownload className="h-3.5 w-3.5" />
                      Download All to Browser
                    </button>
                  )}
                </div>

                {downloadCount === 0 ? (
                  <p className="text-xs text-slate-400">
                    All cloud universes and seasons are already up to date in your browser.
                  </p>
                ) : (
                  <div className="divide-y divide-white/5 rounded-md border border-white/10 bg-[#121824]">
                    {plan.toDownloadSaves.map((item) => (
                      <div
                        key={item.saveId}
                        className="flex items-center justify-between gap-3 px-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-xs font-semibold text-slate-100">
                            <span className="truncate">{item.saveName}</span>
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-mono ${
                                item.isNewToLocal
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : 'bg-amber-400/15 text-amber-300'
                              }`}
                            >
                              {item.isNewToLocal ? 'Cloud Only' : 'Newer on Drive'}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400">
                            Seasons: {item.yearsToDownload.join(', ')} (Total {item.years.length} yrs)
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={isChecking || isSyncing}
                          onClick={() => onDownloadCloudSaves([item.saveId])}
                          className="shrink-0 rounded-md border border-emerald-400/40 bg-emerald-400/10 px-2.5 py-1 text-xs font-medium text-emerald-300 hover:bg-emerald-400/20 disabled:opacity-50"
                        >
                          Download
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Pending Drive Mutations Section */}
              <div className="rounded-lg border border-white/10 bg-[#0B0F17]/80 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CloudUpload className="h-4 w-4 text-amber-400" />
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                      Pending Changes to Push to Drive
                    </h3>
                  </div>
                  {plan.toDeleteFromDrive.length > 0 && (
                    <button
                      type="button"
                      disabled={isChecking || isSyncing}
                      onClick={onDiscardPendingDeletes}
                      className="text-[11px] text-slate-400 hover:text-slate-200 underline"
                    >
                      Keep deleted saves in Drive
                    </button>
                  )}
                </div>

                {!plan.hasPendingMutations ? (
                  <p className="text-xs text-slate-400">
                    Your Google Drive backup matches your local IndexedDB saves.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {plan.toUploadSeasons.length > 0 && (
                      <div className="rounded-md border border-white/10 bg-[#121824] p-3 space-y-1.5">
                        <div className="text-[11px] font-semibold text-slate-200">
                          Season Archives ({newUploadCount} new, {overwriteCount} overwrite
                          {overwriteCount === 1 ? '' : 's'})
                        </div>
                        <div className="max-h-36 overflow-y-auto space-y-1">
                          {plan.toUploadSeasons.map((u) => (
                            <div
                              key={`${u.saveId}_${u.year}`}
                              className="flex items-center justify-between text-[11px] text-slate-300"
                            >
                              <span className="truncate">
                                {u.saveName} — Season {u.year}
                              </span>
                              <span
                                className={`shrink-0 font-mono text-[10px] ${
                                  u.isOverwrite ? 'text-amber-300' : 'text-sky-300'
                                }`}
                              >
                                {u.isOverwrite ? 'OVERWRITE' : 'NEW FILE'}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {metaUpdateCount > 0 && (
                      <div className="rounded-md border border-white/10 bg-[#121824] p-3 space-y-1">
                        <div className="text-[11px] font-semibold text-slate-200">
                          Manifest Updates ({metaUpdateCount})
                        </div>
                        {plan.metadataOnlyUpdates.map((m) => (
                          <div
                            key={m.saveId}
                            className="flex items-center justify-between text-[11px] text-slate-300"
                          >
                            <span className="truncate">{m.saveName}</span>
                            <span className="text-slate-400">{m.reason}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {deleteSaveCount > 0 && (
                      <div className="rounded-md border border-red-500/30 bg-red-500/10 p-3 space-y-1">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-red-200">
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Remove from Google Drive ({deleteSaveCount} universe{deleteSaveCount === 1 ? '' : 's'})</span>
                        </div>
                        {plan.toDeleteFromDrive.map((d) => (
                          <div key={d.saveId} className="text-[11px] text-red-200/90">
                            • {d.saveName} ({d.seasonCount} Drive season file{d.seasonCount === 1 ? '' : 's'})
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Explicit User Confirmation Step before any Drive write/overwrite/delete */}
                    {!confirmPushOpen ? (
                      <div className="flex items-center justify-end pt-1">
                        <button
                          type="button"
                          disabled={isChecking || isSyncing}
                          onClick={() => setConfirmPushOpen(true)}
                          className="inline-flex items-center gap-1.5 rounded-md bg-amber-400 px-3.5 py-2 text-xs font-semibold text-[#0B0F17] hover:bg-amber-300 disabled:opacity-50"
                        >
                          <CloudUpload className="h-3.5 w-3.5" />
                          Review &amp; Push to Google Drive
                        </button>
                      </div>
                    ) : (
                      <div className="rounded-lg border border-amber-400/40 bg-amber-400/10 p-3.5 space-y-3">
                        <div className="text-xs font-semibold text-amber-200">
                          Confirm Google Drive Changes
                        </div>
                        <p className="text-[11px] leading-relaxed text-slate-200">
                          This will update your Google Drive app data folder:
                          {newUploadCount > 0 ? ` upload ${newUploadCount} new season file(s)` : ''}
                          {overwriteCount > 0 ? `, overwrite ${overwriteCount} existing Drive season file(s)` : ''}
                          {metaUpdateCount > 0 ? `, update ${metaUpdateCount} universe metadata/bookmark entry(s)` : ''}
                          {deleteSaveCount > 0 ? `, and permanently delete ${deleteSaveCount} universe(s) from Google Drive` : ''}
                          .
                        </p>
                        {(plan.toUploadSeasons.length > 0 || metaUpdateCount > 0) &&
                          plan.toDeleteFromDrive.length > 0 && (
                            <div className="flex flex-wrap gap-4 text-[11px] text-slate-200">
                              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={includeUploads}
                                  onChange={(e) => setIncludeUploads(e.target.checked)}
                                />
                                Upload / update saves
                              </label>
                              <label className="inline-flex items-center gap-1.5 cursor-pointer text-red-200">
                                <input
                                  type="checkbox"
                                  checked={includeDeletes}
                                  onChange={(e) => setIncludeDeletes(e.target.checked)}
                                />
                                Delete removed universes from Drive
                              </label>
                            </div>
                          )}
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            disabled={isSyncing}
                            onClick={() => setConfirmPushOpen(false)}
                            className="rounded-md border border-white/15 px-3 py-1.5 text-xs text-slate-200 hover:bg-white/10"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={isSyncing || (!includeUploads && !includeDeletes)}
                            onClick={() => {
                              setConfirmPushOpen(false);
                              onConfirmPushToDrive({
                                uploadSeasons: includeUploads && (plan.toUploadSeasons.length > 0 || !plan.remoteManifest),
                                updateMetadata: includeUploads,
                                deleteFromDrive: includeDeletes && plan.toDeleteFromDrive.length > 0,
                              });
                            }}
                            className="inline-flex items-center gap-1.5 rounded-md bg-amber-400 px-3.5 py-1.5 text-xs font-semibold text-[#0B0F17] hover:bg-amber-300 disabled:opacity-50"
                          >
                            Confirm &amp; Sync Drive
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
