import { useEffect, useState } from 'react';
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
  getDefaultCustomDatabase,
  validateCustomDatabase,
} from '../../engine/sandbox';
import {
  deleteDatabase,
  getDatabase,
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
  const [databases, setDatabases] = useState<CustomDatabase[]>([]);
  const [activeDb, setActiveDb] = useState<CustomDatabase>(getDefaultCustomDatabase());
  const [activeTab, setActiveTab] = useState<SandboxTab>('leagues');
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [selectedLeagueFilter, setSelectedLeagueFilter] = useState('ALL');

  // Direct player modal bridge
  const [activePlayerTarget, setActivePlayerTarget] = useState<{
    lgCode: string;
    clubName: string;
    player?: CustomPlayerTemplate;
  } | null>(null);

  // Load databases on mount
  useEffect(() => {
    (async () => {
      try {
        const stored = await listDatabases();
        if (stored.length === 0) {
          const def = getDefaultCustomDatabase();
          await saveDatabase(def);
          setDatabases([def]);
          setActiveDb(def);
        } else {
          setDatabases(stored);
          setActiveDb(stored[0]);
        }
      } catch (err) {
        console.error('Failed to load databases from IndexedDB:', err);
      }
    })();
  }, []);

  const handleSelectDb = async (id: string) => {
    if (hasUnsavedChanges && !confirm('You have unsaved changes. Switch database anyway?')) {
      return;
    }
    const found = databases.find((d) => d.id === id);
    if (found) {
      setActiveDb(JSON.parse(JSON.stringify(found)));
      setHasUnsavedChanges(false);
    }
  };

  const handleSaveDb = async () => {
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
      onNotify(`Database "${toSave.name}" saved successfully`);
    } catch (err) {
      alert(`Failed to save database: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleNewDb = async () => {
    const name = prompt('Enter a name for the new custom database:', 'My Custom Football League');
    if (!name) return;
    const blank = createBlankCustomDatabase(name);
    await saveDatabase(blank);
    setDatabases((prev) => [blank, ...prev]);
    setActiveDb(blank);
    setHasUnsavedChanges(false);
    setActiveTab('leagues');
    onNotify(`Created blank database "${name}"`);
  };

  const handleCloneDb = async () => {
    const name = prompt('Enter a name for the cloned copy:', `${activeDb.name} (Custom Copy)`);
    if (!name) return;
    const cloned = cloneCustomDatabase(activeDb, name);
    await saveDatabase(cloned);
    setDatabases((prev) => [cloned, ...prev]);
    setActiveDb(cloned);
    setHasUnsavedChanges(false);
    onNotify(`Cloned database as "${name}"`);
  };

  const handleDeleteDb = async () => {
    if (activeDb.isDefault) {
      alert('The official default database template cannot be deleted.');
      return;
    }
    try {
      await deleteDatabase(activeDb.id);
      const remaining = databases.filter((d) => d.id !== activeDb.id);
      setDatabases(remaining);
      const nextDb = remaining[0] || getDefaultCustomDatabase();
      setActiveDb(nextDb);
      setHasUnsavedChanges(false);
      onNotify(`Database deleted`);
    } catch (err) {
      alert(`Failed to delete database: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleExportDb = () => {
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
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as CustomDatabase;
      if (!parsed || !parsed.leagues) {
        throw new Error('Invalid custom database JSON: missing leagues structure.');
      }
      const imported: CustomDatabase = {
        ...parsed,
        id: `db_import_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: parsed.name ? `${parsed.name} (Imported)` : 'Imported Custom Database',
        isDefault: false,
        updatedAt: new Date().toISOString(),
      };
      await saveDatabase(imported);
      setDatabases((prev) => [imported, ...prev]);
      setActiveDb(imported);
      setHasUnsavedChanges(false);
      onNotify(`Imported database "${imported.name}"`);
    } catch (err) {
      alert(`Failed to import database: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  // League Updates
  const handleUpdateLeague = (code: string, updated: CustomLeagueTemplate) => {
    setActiveDb((prev) => ({
      ...prev,
      leagues: {
        ...prev.leagues,
        [code]: updated,
      },
    }));
    setHasUnsavedChanges(true);
  };

  const handleCreateLeague = (newLeague: CustomLeagueTemplate) => {
    setActiveDb((prev) => ({
      ...prev,
      leagues: {
        ...prev.leagues,
        [newLeague.code]: newLeague,
      },
    }));
    setHasUnsavedChanges(true);
    onNotify(`Created league ${newLeague.name}`);
  };

  const handleDeleteLeague = (code: string) => {
    setActiveDb((prev) => {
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
      const cloned = JSON.parse(JSON.stringify(prev)) as CustomDatabase;
      if (origClub && origClub !== clubName) {
        // Transfer from origClub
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
    setActiveDb((prev) => ({
      ...prev,
      formations: {
        ...prev.formations,
        [name]: formation,
      },
    }));
    setHasUnsavedChanges(true);
    onNotify(`Saved formation ${name}`);
  };

  const handleDeleteFormation = (name: string) => {
    setActiveDb((prev) => {
      const next = { ...prev.formations };
      delete next[name];
      return { ...prev, formations: next };
    });
    setHasUnsavedChanges(true);
    onNotify(`Deleted formation ${name}`);
  };

  const handleSaveStyle = (name: string, style: CustomTacticalStyle) => {
    setActiveDb((prev) => ({
      ...prev,
      tacticalStyles: {
        ...prev.tacticalStyles,
        [name]: style,
      },
    }));
    setHasUnsavedChanges(true);
    onNotify(`Saved tactical style ${name}`);
  };

  const handleDeleteStyle = (name: string) => {
    setActiveDb((prev) => {
      const next = { ...prev.tacticalStyles };
      delete next[name];
      return { ...prev, tacticalStyles: next };
    });
    setHasUnsavedChanges(true);
    onNotify(`Deleted tactical style ${name}`);
  };

  // Custom Cups Updates
  const handleSaveCup = (cup: CustomCupTemplate) => {
    setActiveDb((prev) => ({
      ...prev,
      cups: {
        ...(prev.cups || {}),
        [cup.id]: cup,
      },
    }));
    setHasUnsavedChanges(true);
    onNotify(`Saved custom cup ${cup.name}`);
  };

  const handleDeleteCup = (cupId: string) => {
    setActiveDb((prev) => {
      const next = { ...(prev.cups || {}) };
      delete next[cupId];
      return { ...prev, cups: next };
    });
    setHasUnsavedChanges(true);
    onNotify('Removed custom cup');
  };

  const validation = validateCustomDatabase(activeDb);

  return (
    <div className="mx-auto max-w-[1440px] pb-16">
      {/* Top Pre-Game Editor Bar */}
      <SandboxOverviewHeader
        databases={databases}
        activeDb={activeDb}
        onSelectDb={handleSelectDb}
        onNewDb={handleNewDb}
        onCloneDb={handleCloneDb}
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
    </div>
  );
}
