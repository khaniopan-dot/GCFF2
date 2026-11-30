import { useEffect, useState } from 'react';
import { Database, FilePlus, ShieldAlert, Upload } from 'lucide-react';
import type {
  CustomClubTemplate,
  CustomCupTemplate,
  CustomDatabase,
  CustomFormation,
  CustomLeagueTemplate,
  CustomPlayerTemplate,
  CustomTacticalStyle,
} from '../../types/gcff';
import {
  cloneCustomDatabase,
  createBlankCustomDatabase,
  validateCustomDatabase,
} from '../../engine/sandbox';
import {
  deleteDatabase,
  listDatabases,
  saveDatabase,
} from '../../storage/db';
import { SandboxOverviewHeader, type SandboxTab } from './SandboxOverviewHeader';
import { SandboxLeaguesTab } from './SandboxLeaguesTab';
import { SandboxClubsTab } from './SandboxClubsTab';
import { SandboxPlayersTab } from './SandboxPlayersTab';
import { SandboxFormationsTab } from './SandboxFormationsTab';
import { SandboxTacticsTab } from './SandboxTacticsTab';
import { SandboxValidationTab } from './SandboxValidationTab';
import { SandboxCupsTab } from './SandboxCupsTab';

interface SandboxEditorViewProps {
  onLaunchWorld: (database: CustomDatabase) => void;
  onNotify: (msg: string) => void;
}

export function SandboxEditorView({ onLaunchWorld, onNotify }: SandboxEditorViewProps) {
  const [loading, setLoading] = useState(true);
  const [databases, setDatabases] = useState<CustomDatabase[]>([]);
  const [activeDb, setActiveDb] = useState<CustomDatabase | null>(null);
  const [activeTab, setActiveTab] = useState<SandboxTab>('leagues');
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [selectedLeagueFilter, setSelectedLeagueFilter] = useState('ALL');
  const [sandboxError, setSandboxError] = useState<string | null>(null);

  // Inline create / clone naming prompt (avoids browser window.prompt)
  const [nameModalMode, setNameModalMode] = useState<'new' | 'clone' | null>(null);
  const [nameDraft, setNameDraft] = useState('');
  const [emptyCreateName, setEmptyCreateName] = useState('My Sandbox Universe');

  // Direct player modal bridge
  const [activePlayerTarget, setActivePlayerTarget] = useState<{
    lgCode: string;
    clubName: string;
    player?: CustomPlayerTemplate;
  } | null>(null);

  // Load user-created sandbox databases on mount (zero auto-seeded presets)
  useEffect(() => {
    (async () => {
      try {
        await deleteDatabase('db_gcff_default').catch(() => {});
        const stored = await listDatabases();
        setDatabases(stored);
        setActiveDb(stored[0] || null);
      } catch (err) {
        console.error('Failed to load databases from IndexedDB:', err);
        setSandboxError(err instanceof Error ? err.message : 'Failed to load sandbox storage.');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const handleSelectDb = (id: string) => {
    const found = databases.find((d) => d.id === id);
    if (found) {
      setActiveDb(JSON.parse(JSON.stringify(found)));
      setHasUnsavedChanges(false);
      setSandboxError(null);
      setSelectedLeagueFilter('ALL');
    }
  };

  const handleSaveDb = async () => {
    if (!activeDb) return;
    setSandboxError(null);
    try {
      const toSave = { ...activeDb, updatedAt: new Date().toISOString() };
      await saveDatabase(toSave);
      setDatabases((prev) => {
        const exists = prev.some((d) => d.id === toSave.id);
        if (exists) {
          return prev.map((d) => (d.id === toSave.id ? toSave : d));
        }
        return [toSave, ...prev];
      });
      setActiveDb(toSave);
      setHasUnsavedChanges(false);
      onNotify(`Database "${toSave.name}" saved`);
    } catch (err) {
      setSandboxError(`Failed to save database: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleCreateBlankWithName = async (rawName: string) => {
    const cleanName = rawName.trim() || 'My Sandbox Universe';
    setSandboxError(null);
    const blank = createBlankCustomDatabase(cleanName);
    await saveDatabase(blank);
    setDatabases((prev) => [blank, ...prev]);
    setActiveDb(blank);
    setHasUnsavedChanges(false);
    setActiveTab('leagues');
    setSelectedLeagueFilter('ALL');
    setNameModalMode(null);
    onNotify(`Created blank sandbox database "${cleanName}"`);
  };

  const handleCloneWithName = async (rawName: string) => {
    if (!activeDb) return;
    const cleanName = rawName.trim() || `${activeDb.name} (Copy)`;
    setSandboxError(null);
    const cloned = cloneCustomDatabase(activeDb, cleanName);
    await saveDatabase(cloned);
    setDatabases((prev) => [cloned, ...prev]);
    setActiveDb(cloned);
    setHasUnsavedChanges(false);
    setNameModalMode(null);
    onNotify(`Cloned sandbox database as "${cleanName}"`);
  };

  const handleDeleteDb = async () => {
    if (!activeDb) return;
    setSandboxError(null);
    try {
      await deleteDatabase(activeDb.id);
      const remaining = databases.filter((d) => d.id !== activeDb.id);
      setDatabases(remaining);
      setActiveDb(remaining[0] ? JSON.parse(JSON.stringify(remaining[0])) : null);
      setHasUnsavedChanges(false);
      onNotify('Sandbox database deleted');
    } catch (err) {
      setSandboxError(`Failed to delete database: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleExportDb = () => {
    if (!activeDb) return;
    const jsonStr = JSON.stringify(activeDb, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeDb.name.toLowerCase().replace(/[^a-z0-9]/g, '_')}_db.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Database JSON exported');
  };

  const handleImportDb = async (file: File) => {
    setSandboxError(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as CustomDatabase;
      if (!parsed || typeof parsed.leagues !== 'object') {
        throw new Error('Invalid custom database JSON: missing leagues structure.');
      }
      const imported: CustomDatabase = {
        ...parsed,
        id: `db_import_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: parsed.name ? `${parsed.name} (Imported)` : 'Imported Sandbox Database',
        isDefault: false,
        leagues: parsed.leagues || {},
        cups: parsed.cups || {},
        formations: parsed.formations || {},
        tacticalStyles: parsed.tacticalStyles || {},
        freeAgents: parsed.freeAgents || [],
        updatedAt: new Date().toISOString(),
      };
      await saveDatabase(imported);
      setDatabases((prev) => [imported, ...prev]);
      setActiveDb(imported);
      setHasUnsavedChanges(false);
      setActiveTab('leagues');
      onNotify(`Imported database "${imported.name}"`);
    } catch (err) {
      setSandboxError(`Failed to import database: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  // League Updates
  const handleUpdateLeague = (code: string, updated: CustomLeagueTemplate) => {
    setActiveDb((prev) =>
      prev
        ? {
            ...prev,
            leagues: {
              ...prev.leagues,
              [code]: updated,
            },
          }
        : prev
    );
    setHasUnsavedChanges(true);
  };

  const handleCreateLeague = (newLeague: CustomLeagueTemplate) => {
    setActiveDb((prev) =>
      prev
        ? {
            ...prev,
            leagues: {
              ...prev.leagues,
              [newLeague.code]: newLeague,
            },
          }
        : prev
    );
    setHasUnsavedChanges(true);
    onNotify(`Created league ${newLeague.name}`);
  };

  const handleDeleteLeague = (code: string) => {
    setActiveDb((prev) => {
      if (!prev) return prev;
      const nextLeagues = { ...prev.leagues };
      delete nextLeagues[code];
      return { ...prev, leagues: nextLeagues };
    });
    setHasUnsavedChanges(true);
    onNotify(`Deleted league ${code}`);
  };

  // Club Updates
  const handleUpdateClub = (lgCode: string, clubName: string, updated: CustomClubTemplate) => {
    setActiveDb((prev) => {
      if (!prev) return prev;
      const lg = prev.leagues[lgCode];
      if (!lg) return prev;
      const nextClubs = { ...lg.clubs };
      if (clubName !== updated.name) {
        delete nextClubs[clubName];
      }
      nextClubs[updated.name] = updated;

      return {
        ...prev,
        leagues: {
          ...prev.leagues,
          [lgCode]: {
            ...lg,
            clubs: nextClubs,
          },
        },
      };
    });
    setHasUnsavedChanges(true);
  };

  const handleCreateClub = (lgCode: string, newClub: CustomClubTemplate) => {
    setActiveDb((prev) => {
      if (!prev) return prev;
      const lg = prev.leagues[lgCode];
      if (!lg) return prev;
      return {
        ...prev,
        leagues: {
          ...prev.leagues,
          [lgCode]: {
            ...lg,
            clubs: {
              ...lg.clubs,
              [newClub.name]: newClub,
            },
          },
        },
      };
    });
    setHasUnsavedChanges(true);
    onNotify(`Created club ${newClub.name}`);
  };

  const handleDeleteClub = (lgCode: string, clubName: string) => {
    setActiveDb((prev) => {
      if (!prev) return prev;
      const lg = prev.leagues[lgCode];
      if (!lg) return prev;
      const nextClubs = { ...lg.clubs };
      delete nextClubs[clubName];
      return {
        ...prev,
        leagues: {
          ...prev.leagues,
          [lgCode]: {
            ...lg,
            clubs: nextClubs,
          },
        },
      };
    });
    setHasUnsavedChanges(true);
    onNotify(`Deleted club ${clubName}`);
  };

  // Player Updates
  const handleSavePlayer = (
    lgCode: string,
    clubName: string,
    player: CustomPlayerTemplate,
    origClub?: string
  ) => {
    setActiveDb((prev) => {
      if (!prev) return prev;
      const cloned = JSON.parse(JSON.stringify(prev)) as CustomDatabase;
      if (origClub && origClub !== clubName) {
        for (const lg of Object.values(cloned.leagues)) {
          if (lg.clubs[origClub]) {
            lg.clubs[origClub].players = (lg.clubs[origClub].players || []).filter(
              (p) => p.id !== player.id
            );
          }
        }
      }

      const targetLg = cloned.leagues[lgCode];
      if (targetLg && targetLg.clubs[clubName]) {
        const c = targetLg.clubs[clubName];
        c.players = c.players || [];
        const existingIdx = c.players.findIndex((p) => p.id === player.id);
        if (existingIdx !== -1) {
          c.players[existingIdx] = player;
        } else {
          c.players.push(player);
        }
      }

      return cloned;
    });
    setHasUnsavedChanges(true);
    onNotify(`Saved player ${player.name}`);
  };

  const handleDeletePlayer = (lgCode: string, clubName: string, playerId: string) => {
    setActiveDb((prev) => {
      if (!prev) return prev;
      const cloned = JSON.parse(JSON.stringify(prev)) as CustomDatabase;
      const lg = cloned.leagues[lgCode];
      if (lg && lg.clubs[clubName]) {
        lg.clubs[clubName].players = (lg.clubs[clubName].players || []).filter(
          (p) => p.id !== playerId
        );
      }
      return cloned;
    });
    setHasUnsavedChanges(true);
    onNotify('Deleted player');
  };

  // Formations & Tactics Updates
  const handleSaveFormation = (name: string, formation: CustomFormation) => {
    setActiveDb((prev) =>
      prev
        ? {
            ...prev,
            formations: {
              ...prev.formations,
              [name]: formation,
            },
          }
        : prev
    );
    setHasUnsavedChanges(true);
    onNotify(`Saved formation ${name}`);
  };

  const handleDeleteFormation = (name: string) => {
    setActiveDb((prev) => {
      if (!prev) return prev;
      const next = { ...prev.formations };
      delete next[name];
      return { ...prev, formations: next };
    });
    setHasUnsavedChanges(true);
    onNotify(`Deleted formation ${name}`);
  };

  const handleSaveStyle = (name: string, style: CustomTacticalStyle) => {
    setActiveDb((prev) =>
      prev
        ? {
            ...prev,
            tacticalStyles: {
              ...prev.tacticalStyles,
              [name]: style,
            },
          }
        : prev
    );
    setHasUnsavedChanges(true);
    onNotify(`Saved tactical style ${name}`);
  };

  const handleDeleteStyle = (name: string) => {
    setActiveDb((prev) => {
      if (!prev) return prev;
      const next = { ...prev.tacticalStyles };
      delete next[name];
      return { ...prev, tacticalStyles: next };
    });
    setHasUnsavedChanges(true);
    onNotify(`Deleted tactical style ${name}`);
  };

  // Custom Cups Updates
  const handleSaveCup = (cup: CustomCupTemplate) => {
    setActiveDb((prev) =>
      prev
        ? {
            ...prev,
            cups: {
              ...(prev.cups || {}),
              [cup.id]: cup,
            },
          }
        : prev
    );
    setHasUnsavedChanges(true);
    onNotify(`Saved custom cup ${cup.name}`);
  };

  const handleDeleteCup = (cupId: string) => {
    setActiveDb((prev) => {
      if (!prev) return prev;
      const next = { ...(prev.cups || {}) };
      delete next[cupId];
      return { ...prev, cups: next };
    });
    setHasUnsavedChanges(true);
    onNotify('Removed custom cup');
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-[1440px] px-6 py-16 text-center text-xs text-slate-400">
        Loading Sandbox databases...
      </div>
    );
  }

  if (!activeDb) {
    return (
      <div className="mx-auto max-w-[900px] px-6 py-14 space-y-6">
        {sandboxError && (
          <div className="flex items-center justify-between rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs text-red-200">
            <span>{sandboxError}</span>
            <button type="button" onClick={() => setSandboxError(null)} className="font-medium hover:text-white">
              Dismiss
            </button>
          </div>
        )}

        <div className="rounded-xl border border-white/10 bg-[#121824] p-8 shadow-2xl space-y-6">
          <div className="flex items-start gap-4">
            <div className="rounded-lg border border-amber-400/30 bg-amber-400/10 p-3 text-amber-400 shrink-0">
              <Database className="h-6 w-6" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold text-slate-100 [text-wrap:balance]">
                Isolated Sandbox Pre-Game Editor
              </h1>
              <p className="mt-2 text-xs leading-relaxed text-slate-300">
                Sandbox starts completely blank with zero presets. Your standard GCFF worlds never touch Sandbox data unless you explicitly launch from here or pick a Sandbox database when creating a new world.
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-white/10 bg-[#0B0F17] p-5 space-y-4">
            <div>
              <label htmlFor="empty-sandbox-name" className="block text-xs font-medium text-slate-300">
                New Blank Sandbox Database Name
              </label>
              <div className="mt-2 flex flex-col sm:flex-row gap-3">
                <input
                  id="empty-sandbox-name"
                  type="text"
                  value={emptyCreateName}
                  onChange={(e) => setEmptyCreateName(e.target.value)}
                  placeholder="e.g. Custom Super Pyramid"
                  className="flex-1 rounded-md border border-white/15 bg-[#121824] px-3.5 py-2 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleCreateBlankWithName(emptyCreateName)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-md bg-amber-400 px-4 py-2 text-xs font-semibold text-[#0B0F17] hover:bg-amber-300 transition-colors whitespace-nowrap"
                >
                  <FilePlus className="h-3.5 w-3.5" />
                  <span>Create Blank Database</span>
                </button>
                <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-md border border-white/15 bg-[#121824] px-4 py-2 text-xs font-medium text-slate-200 hover:bg-white/[0.06] whitespace-nowrap">
                  <Upload className="h-3.5 w-3.5 text-sky-400" />
                  <span>Import Sandbox JSON</span>
                  <input
                    type="file"
                    accept=".json,application/json"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleImportDb(f);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
            </div>

            <div className="flex items-start gap-2 border-t border-white/5 pt-3 text-[11px] text-slate-400">
              <ShieldAlert className="h-3.5 w-3.5 text-amber-400 shrink-0 mt-0.5" />
              <span>
                Everything in a blank database starts empty (0 leagues, 0 clubs, 0 cups, 0 custom formations, 0 custom tactics). Build only the competitions and entities you want.
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const validation = validateCustomDatabase(activeDb);

  return (
    <div className="mx-auto max-w-[1440px] pb-16">
      {sandboxError && (
        <div className="mx-6 mt-4 flex items-center justify-between rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs text-red-200">
          <span>{sandboxError}</span>
          <button type="button" onClick={() => setSandboxError(null)} className="font-medium hover:text-white">
            Dismiss
          </button>
        </div>
      )}

      {/* Top Pre-Game Editor Bar */}
      <SandboxOverviewHeader
        databases={databases}
        activeDb={activeDb}
        onSelectDb={handleSelectDb}
        onNewDb={() => {
          setNameDraft('My Sandbox Database');
          setNameModalMode('new');
        }}
        onCloneDb={() => {
          setNameDraft(`${activeDb.name} (Copy)`);
          setNameModalMode('clone');
        }}
        onSaveDb={handleSaveDb}
        onDeleteDb={handleDeleteDb}
        onExportDb={handleExportDb}
        onImportDb={handleImportDb}
        onLaunchWorld={() => onLaunchWorld(activeDb)}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        hasUnsavedChanges={hasUnsavedChanges}
        isValid={validation.valid}
        warningsCount={validation.warnings.length}
      />

      {/* Tab Panels */}
      {activeTab === 'leagues' && (
        <SandboxLeaguesTab
          database={activeDb}
          onUpdateLeague={handleUpdateLeague}
          onCreateLeague={handleCreateLeague}
          onDeleteLeague={handleDeleteLeague}
          onSelectLeagueForClubs={(code) => {
            setSelectedLeagueFilter(code);
            setActiveTab('clubs');
          }}
        />
      )}

      {activeTab === 'clubs' && (
        <SandboxClubsTab
          database={activeDb}
          selectedLeagueFilter={selectedLeagueFilter}
          onUpdateClub={handleUpdateClub}
          onCreateClub={handleCreateClub}
          onDeleteClub={handleDeleteClub}
          onOpenPlayerModal={(lgCode, clubName, player) => {
            setActivePlayerTarget({ lgCode, clubName, player });
            setActiveTab('players');
          }}
        />
      )}

      {activeTab === 'players' && (
        <SandboxPlayersTab
          database={activeDb}
          initialPlayer={activePlayerTarget}
          onClearInitialPlayer={() => setActivePlayerTarget(null)}
          onSavePlayer={handleSavePlayer}
          onDeletePlayer={handleDeletePlayer}
        />
      )}

      {activeTab === 'cups' && (
        <SandboxCupsTab
          database={activeDb}
          onSaveCup={handleSaveCup}
          onDeleteCup={handleDeleteCup}
        />
      )}

      {activeTab === 'formations' && (
        <SandboxFormationsTab
          database={activeDb}
          onSaveFormation={handleSaveFormation}
          onDeleteFormation={handleDeleteFormation}
        />
      )}

      {activeTab === 'tactics' && (
        <SandboxTacticsTab
          database={activeDb}
          onSaveStyle={handleSaveStyle}
          onDeleteStyle={handleDeleteStyle}
        />
      )}

      {activeTab === 'validation' && (
        <SandboxValidationTab
          database={activeDb}
          onUpdateDatabase={(updated) => {
            setActiveDb(updated);
            setHasUnsavedChanges(true);
          }}
          onLaunchWorld={() => onLaunchWorld(activeDb)}
        />
      )}

      {/* Inline New / Clone Database Name Modal */}
      {nameModalMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (nameModalMode === 'new') handleCreateBlankWithName(nameDraft);
              else handleCloneWithName(nameDraft);
            }}
            className="w-full max-w-md rounded-xl border border-white/15 bg-[#121824] p-6 shadow-2xl space-y-4"
          >
            <h3 className="font-display text-base font-bold text-slate-100">
              {nameModalMode === 'new' ? 'Create Blank Sandbox Database' : 'Clone Sandbox Database'}
            </h3>
            <p className="text-xs text-slate-400">
              {nameModalMode === 'new'
                ? 'Starts completely empty with zero presets and zero leakage into standard worlds.'
                : `Creates an independent copy of "${activeDb.name}".`}
            </p>
            <input
              type="text"
              autoFocus
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              className="w-full rounded-md border border-white/15 bg-[#0B0F17] px-3 py-2 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
              required
            />
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => setNameModalMode(null)}
                className="rounded-md border border-white/10 px-3 py-1.5 text-xs text-slate-300 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-md bg-amber-400 px-4 py-1.5 text-xs font-semibold text-[#0B0F17] hover:bg-amber-300"
              >
                {nameModalMode === 'new' ? 'Create Blank DB' : 'Clone DB'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
