import { useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  FilePlus,
  Play,
  Save,
  Trash2,
  Upload,
  AlertTriangle,
} from 'lucide-react';
import type { CustomDatabase } from '../../types/gcff';

export type SandboxTab = 'leagues' | 'clubs' | 'players' | 'cups' | 'formations' | 'tactics' | 'validation';

interface SandboxOverviewHeaderProps {
  databases: CustomDatabase[];
  activeDb: CustomDatabase;
  onSelectDb: (id: string) => void;
  onNewDb: () => void;
  onCloneDb: () => void;
  onSaveDb: () => void;
  onDeleteDb: () => void;
  onExportDb: () => void;
  onImportDb: (file: File) => void;
  onLaunchWorld: () => void;
  activeTab: SandboxTab;
  onSelectTab: (tab: SandboxTab) => void;
  hasUnsavedChanges: boolean;
  isValid: boolean;
  warningsCount: number;
}

export function SandboxOverviewHeader({
  databases,
  activeDb,
  onSelectDb,
  onNewDb,
  onCloneDb,
  onSaveDb,
  onDeleteDb,
  onExportDb,
  onImportDb,
  onLaunchWorld,
  activeTab,
  onSelectTab,
  hasUnsavedChanges,
  isValid,
  warningsCount,
}: SandboxOverviewHeaderProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);

  const leaguesCount = Object.keys(activeDb.leagues || {}).length;
  let clubsCount = 0;
  let playersCount = 0;
  for (const lg of Object.values(activeDb.leagues || {})) {
    clubsCount += Object.keys(lg.clubs || {}).length;
    for (const c of Object.values(lg.clubs || {})) {
      playersCount += (c.players || []).length;
    }
  }
  const cupsCount = Object.keys(activeDb.cups || {}).length;
  const formationsCount = Object.keys(activeDb.formations || {}).length;
  const tacticsCount = Object.keys(activeDb.tacticalStyles || {}).length;

  const TABS: Array<{ id: SandboxTab; label: string; count?: number }> = [
    { id: 'leagues', label: 'Leagues', count: leaguesCount },
    { id: 'clubs', label: 'Clubs', count: clubsCount },
    { id: 'players', label: 'Players', count: playersCount },
    { id: 'cups', label: 'Cups & Rules', count: cupsCount },
    { id: 'formations', label: 'Formations', count: formationsCount },
    { id: 'tactics', label: 'Tactics & Sliders', count: tacticsCount },
    { id: 'validation', label: 'Database Health', count: warningsCount > 0 ? warningsCount : undefined },
  ];

  return (
    <div className="border-b border-white/10 bg-[#0E131E] px-6 py-4">
      {/* Top row: Database Selector + Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        {/* Left: DB switcher & metadata */}
        <div className="flex items-center gap-3 min-w-0">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-amber-400">
                Sandbox Pre-Game Editor
              </span>
              {activeDb.isDefault && (
                <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
                  Default Template
                </span>
              )}
              {hasUnsavedChanges && (
                <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-medium text-amber-300 border border-amber-400/30">
                  Unsaved Edits
                </span>
              )}
            </div>
            <div className="mt-1 flex items-center gap-2">
              <select
                value={activeDb.id}
                onChange={(e) => onSelectDb(e.target.value)}
                className="max-w-[280px] sm:max-w-[360px] truncate rounded border border-white/15 bg-[#141B2A] px-2.5 py-1 text-sm font-semibold text-slate-100 focus:border-amber-400 focus:outline-none"
              >
                {databases.map((db) => (
                  <option key={db.id} value={db.id}>
                    {db.name} {db.isDefault ? '(Official Default)' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Right: Actions (Save, Clone, Export, Import, Launch) */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onSaveDb}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
              hasUnsavedChanges
                ? 'bg-amber-400 text-[#0B0F17] hover:bg-amber-300'
                : 'border border-white/15 bg-white/[0.05] text-slate-300 hover:text-white hover:bg-white/[0.08]'
            }`}
            title="Save database modifications to local IndexedDB"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Save Database</span>
          </button>

          <button
            type="button"
            onClick={onCloneDb}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-[#141B2A] px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-white/[0.06] hover:text-white"
            title="Duplicate as a new editable custom database"
          >
            <Copy className="h-3.5 w-3.5 text-slate-400" />
            <span className="hidden sm:inline">Clone</span>
          </button>

          <button
            type="button"
            onClick={onNewDb}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-[#141B2A] px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-white/[0.06] hover:text-white"
            title="Create a fresh blank custom database"
          >
            <FilePlus className="h-3.5 w-3.5 text-slate-400" />
            <span className="hidden sm:inline">New DB</span>
          </button>

          <button
            type="button"
            onClick={onExportDb}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-[#141B2A] px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-white/[0.06] hover:text-white"
            title="Download database JSON file"
          >
            <Download className="h-3.5 w-3.5 text-slate-400" />
            <span className="hidden md:inline">Export</span>
          </button>

          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-white/10 bg-[#141B2A] px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-white/[0.06] hover:text-white">
            <Upload className="h-3.5 w-3.5 text-slate-400" />
            <span className="hidden md:inline">Import</span>
            <input
              type="file"
              accept=".json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onImportDb(f);
                e.target.value = '';
              }}
            />
          </label>

          {!activeDb.isDefault && (
            confirmDelete ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    onDeleteDb();
                    setConfirmDelete(false);
                  }}
                  className="rounded bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-500"
                >
                  Confirm Delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="rounded border border-white/15 px-2 py-1.5 text-xs text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center rounded-md border border-white/10 bg-[#141B2A] p-1.5 text-slate-400 hover:bg-red-500/20 hover:text-red-300"
                title="Delete this custom database"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )
          )}

          <div className="h-4 w-px bg-white/15 mx-1 hidden sm:block" />

          {/* Primary CTA: Launch World */}
          <button
            type="button"
            onClick={onLaunchWorld}
            className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-[#0B0F17] hover:bg-emerald-400 transition-colors whitespace-nowrap shadow-sm"
            title="Create a new football universe using this database"
          >
            <Play className="h-3.5 w-3.5 fill-[#0B0F17]" />
            <span>Launch World</span>
          </button>
        </div>
      </div>

      {/* Summary stat strip */}
      <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-400 border-t border-white/5 pt-2.5">
        <div className="flex items-center gap-1.5">
          <span className="font-semibold text-slate-200">{leaguesCount}</span> Leagues
        </div>
        <span>·</span>
        <div className="flex items-center gap-1.5">
          <span className="font-semibold text-slate-200">{clubsCount}</span> Clubs
        </div>
        <span>·</span>
        <div className="flex items-center gap-1.5">
          <span className="font-semibold text-slate-200">{playersCount}</span> Players
        </div>
        <span>·</span>
        <div className="flex items-center gap-1.5">
          <span className="font-semibold text-slate-200">{cupsCount}</span> Cups
        </div>
        <span>·</span>
        <div className="flex items-center gap-1.5">
          <span className="font-semibold text-slate-200">{formationsCount}</span> Formations
        </div>
        <span>·</span>
        <div className="flex items-center gap-1.5">
          <span className="font-semibold text-slate-200">{tacticsCount}</span> Tactical Styles
        </div>

        <div className="ml-auto flex items-center gap-2">
          {isValid ? (
            <span className="flex items-center gap-1 text-[11px] text-emerald-400 font-medium">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Database Playable
            </span>
          ) : (
            <span className="flex items-center gap-1 text-[11px] text-amber-400 font-medium">
              <AlertTriangle className="h-3.5 w-3.5" />
              Check Diagnostics ({warningsCount})
            </span>
          )}
        </div>
      </div>

      {/* Navigation tabs */}
      <div className="mt-4 flex flex-wrap items-center gap-1 border-t border-white/10 pt-3">
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                isActive
                  ? 'bg-amber-400 text-[#0B0F17]'
                  : 'bg-[#121824] text-slate-300 hover:bg-white/[0.08] hover:text-white border border-white/5'
              }`}
            >
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span
                  className={`rounded px-1.5 py-0.2 font-mono text-[10px] ${
                    isActive ? 'bg-[#0B0F17]/20 text-[#0B0F17]' : 'bg-white/10 text-slate-400'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
