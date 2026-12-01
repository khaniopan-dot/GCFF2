import { useState } from 'react';
import { Edit2, Plus, Search, Trash2 } from 'lucide-react';
import { ALL_32_NATION_NAMES, LEAGUE_NATION_MAP, getLeagueWealthTier } from '../../engine/constants';
import type { CustomDatabase, CustomLeagueTemplate } from '../../types/gcff';
import { NationFlag } from '../common/NationFlag';
import { StudioIcon } from '../common/StudioIcon';

interface SandboxLeaguesTabProps {
  database: CustomDatabase;
  onUpdateLeague: (code: string, updated: CustomLeagueTemplate) => void;
  onCreateLeague: (newLeague: CustomLeagueTemplate) => void;
  onDeleteLeague: (code: string) => void;
  onSelectLeagueForClubs: (code: string) => void;
}

export function SandboxLeaguesTab({
  database,
  onUpdateLeague,
  onCreateLeague,
  onDeleteLeague,
  onSelectLeagueForClubs,
}: SandboxLeaguesTabProps) {
  const [search, setSearch] = useState('');
  const [tierFilter, setTierFilter] = useState<'ALL' | 1 | 2>('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCode, setEditingCode] = useState<string | null>(null);

  // Form State
  const [formCode, setFormCode] = useState('');
  const [formName, setFormName] = useState('');
  const [formCountry, setFormCountry] = useState('England');
  const [formReputation, setFormReputation] = useState(4.5);
  const [formTier, setFormTier] = useState(1);
  const [formPairedLeague, setFormPairedLeague] = useState('');
  const [formPromoSpots, setFormPromoSpots] = useState(3);
  const [formRelSpots, setFormRelSpots] = useState(3);
  const [formError, setFormError] = useState<string | null>(null);

  const leaguesList = Object.values(database.leagues || {});
  const filtered = leaguesList.filter((lg) => {
    if (tierFilter !== 'ALL' && (lg.tier || 1) !== tierFilter) return false;
    const q = search.toLowerCase();
    return (
      lg.name.toLowerCase().includes(q) ||
      lg.code.toLowerCase().includes(q) ||
      (lg.country || '').toLowerCase().includes(q)
    );
  });

  const handleOpenCreate = () => {
    setEditingCode(null);
    setFormCode('');
    setFormName('');
    setFormCountry('International');
    setFormReputation(4.0);
    setFormTier(1);
    setFormPairedLeague('');
    setFormPromoSpots(3);
    setFormRelSpots(3);
    setFormError(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (lg: CustomLeagueTemplate) => {
    setEditingCode(lg.code);
    setFormCode(lg.code);
    setFormName(lg.name);
    setFormCountry(lg.country || LEAGUE_NATION_MAP[lg.code] || 'International');
    setFormReputation(lg.reputation || 4.0);
    setFormTier(lg.tier || 1);
    setFormPairedLeague(lg.paired_league || '');
    setFormPromoSpots(lg.promotion_spots ?? 3);
    setFormRelSpots(lg.relegation_spots ?? 3);
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = formCode.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '');
    const cleanName = formName.trim();

    if (!cleanCode) {
      setFormError('League Code is required (e.g. MLS, BUNDESLIGA, SERIE_A)');
      return;
    }
    if (!cleanName) {
      setFormError('League Name is required (e.g. Major League Soccer)');
      return;
    }

    if (!editingCode && database.leagues[cleanCode]) {
      setFormError(`League code "${cleanCode}" already exists. Please choose a unique code.`);
      return;
    }

    const cleanPaired = formPairedLeague.trim().toUpperCase() || undefined;
    const promoSpots = formTier === 2 && cleanPaired ? Math.max(0, Math.min(8, formPromoSpots)) : undefined;
    const relSpots = formTier === 1 && cleanPaired ? Math.max(0, Math.min(8, formRelSpots)) : undefined;

    if (editingCode) {
      const existing = database.leagues[editingCode];
      onUpdateLeague(editingCode, {
        ...existing,
        name: cleanName,
        country: formCountry.trim(),
        reputation: formReputation,
        tier: formTier,
        paired_league: cleanPaired,
        promotion_spots: promoSpots,
        relegation_spots: relSpots,
      });
    } else {
      onCreateLeague({
        code: cleanCode,
        name: cleanName,
        country: formCountry.trim(),
        reputation: formReputation,
        tier: formTier,
        paired_league: cleanPaired,
        promotion_spots: promoSpots,
        relegation_spots: relSpots,
        clubs: {},
      });
    }

    setModalOpen(false);
  };

  return (
    <div className="p-6 space-y-6">
      {/* Search & Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-100">
            Competition League Structure
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Create custom national or continental top-flights, edit tier standings, and assign member clubs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-md border border-white/10 bg-[#121824] p-0.5 text-xs">
            {(
              [
                ['ALL', 'All Tiers'],
                [1, 'Tier 1'],
                [2, 'Tier 2'],
              ] as const
            ).map(([val, lbl]) => (
              <button
                key={String(val)}
                type="button"
                onClick={() => setTierFilter(val)}
                className={`rounded px-2.5 py-1 font-medium whitespace-nowrap ${
                  tierFilter === val ? 'bg-amber-400 text-[#0B0F17] font-semibold' : 'text-slate-400 hover:text-white'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search leagues..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-48 sm:w-56 rounded-md border border-white/10 bg-[#121824] pl-8 pr-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={handleOpenCreate}
            className="inline-flex items-center gap-1.5 rounded-md bg-amber-400 px-3.5 py-1.5 text-xs font-semibold text-[#0B0F17] hover:bg-amber-300 transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Create League</span>
          </button>
        </div>
      </div>

      {/* Grid of League Cards */}
      {leaguesList.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/15 bg-[#101522] p-12 text-center">
          <div className="text-sm font-semibold text-slate-200">No leagues created yet</div>
          <p className="mt-1 text-xs text-slate-400">
            This blank Sandbox database starts with zero presets. Create your first league to begin adding clubs and players.
          </p>
          <button
            type="button"
            onClick={handleOpenCreate}
            className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-amber-400 px-4 py-2 text-xs font-semibold text-[#0B0F17] hover:bg-amber-300 transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Create League</span>
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/10 bg-[#101522] p-12 text-center text-slate-400 text-xs">
          No leagues found matching &quot;{search}&quot;.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((lg) => {
            const clubList = Object.values(lg.clubs || {});
            const totalPlayers = clubList.reduce((acc, c) => acc + (c.players || []).length, 0);

            return (
              <div
                key={lg.code}
                className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#111726] p-4 hover:border-white/20 transition-all shadow-sm"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-400/10 border border-amber-400/25 font-mono text-xs font-bold text-amber-400">
                        {lg.code}
                      </div>
                      <div>
                        <h3 className="font-semibold text-sm text-slate-100 leading-tight">
                          {lg.name}
                        </h3>
                        <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-0.5">
                          <span className="inline-flex items-center gap-1.5">
                            <NationFlag nation={lg.country || LEAGUE_NATION_MAP[lg.code]} size="xs" />
                            <span>{lg.country || LEAGUE_NATION_MAP[lg.code] || 'International'}</span>
                          </span>
                          <span>·</span>
                          <span>Tier {lg.tier || 1}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(lg)}
                        className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                        title="Edit League metadata"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (confirm(`Delete league "${lg.name}" (${lg.code}) and all its member clubs?`)) {
                            onDeleteLeague(lg.code);
                          }
                        }}
                        className="rounded p-1 text-slate-400 hover:bg-red-500/20 hover:text-red-300"
                        title="Delete league"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Stat Strip */}
                  <div className="mt-4 grid grid-cols-4 gap-2 rounded-lg bg-[#0B0F17] p-2 text-center text-xs">
                    <div>
                      <div className="font-mono text-sm font-bold text-amber-400 tabular-nums">
                        {clubList.length}
                      </div>
                      <div className="text-[10px] text-slate-400">Clubs</div>
                    </div>
                    <div>
                      <div className="font-mono text-sm font-bold text-slate-200 tabular-nums">
                        {totalPlayers}
                      </div>
                      <div className="text-[10px] text-slate-400">Players</div>
                    </div>
                    <div>
                      <div className="inline-flex items-center gap-1 font-mono text-sm font-bold text-emerald-400 tabular-nums">
                        <StudioIcon name="star" size="xs" alt="Reputation" />
                        <span>{(lg.reputation || 4.0).toFixed(1)}</span>
                      </div>
                      <div className="text-[10px] text-slate-400">Rep</div>
                    </div>
                    <div>
                      <div className="font-mono text-sm font-bold text-sky-400 tabular-nums">
                        ×{getLeagueWealthTier(lg.code).toFixed(2)}
                      </div>
                      <div className="text-[10px] text-slate-400">Wealth</div>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-white/5 pt-3">
                  <span className="text-[11px] text-slate-400 truncate">
                    {lg.paired_league
                      ? `Paired: ${lg.paired_league} (${(lg.tier || 1) === 2 ? `↑${lg.promotion_spots ?? 3}` : `↓${lg.relegation_spots ?? 3}`})`
                      : clubList.length === 0
                      ? 'No clubs yet'
                      : `${clubList.length} member clubs`}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectLeagueForClubs(lg.code)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-amber-400 hover:text-amber-300"
                  >
                    <span>Manage Clubs &rarr;</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit League Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-xl border border-white/15 bg-[#121824] p-6 shadow-2xl">
            <h3 className="font-display text-base font-bold text-slate-100">
              {editingCode ? `Edit League: ${editingCode}` : 'Create New League'}
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              Set competition identity, country, reputation weight, and pyramid tier.
            </p>

            {formError && (
              <div className="mt-3 rounded bg-red-500/20 border border-red-500/30 px-3 py-2 text-xs text-red-200">
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="block font-medium text-slate-300">League Code (3-10 Chars)</label>
                <input
                  type="text"
                  disabled={Boolean(editingCode)}
                  placeholder="e.g. MLS, SAUDI, JLEAGUE, SERIE_A"
                  value={formCode}
                  onChange={(e) => setFormCode(e.target.value.toUpperCase())}
                  className="mt-1 w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 font-mono text-xs text-slate-100 focus:border-amber-400 focus:outline-none disabled:opacity-50"
                  required
                />
              </div>

              <div>
                <label className="block font-medium text-slate-300">Competition Name</label>
                <input
                  type="text"
                  placeholder="e.g. Major League Soccer"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="mt-1 w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-300">Nation / Region</label>
                  <input
                    type="text"
                    list="sandbox-nations-list"
                    placeholder="e.g. England, Italy, Spain..."
                    value={formCountry}
                    onChange={(e) => setFormCountry(e.target.value)}
                    className="mt-1 w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                  />
                  <datalist id="sandbox-nations-list">
                    <option value="International" />
                    {ALL_32_NATION_NAMES.map((nat) => (
                      <option key={nat} value={nat} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block font-medium text-slate-300">Pyramid Tier</label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={formTier}
                    onChange={(e) => setFormTier(Number(e.target.value) || 1)}
                    className="mt-1 w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 font-mono text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-300">Paired League (Pro/Rel)</label>
                  <select
                    value={formPairedLeague}
                    onChange={(e) => setFormPairedLeague(e.target.value)}
                    className="mt-1 w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 font-mono text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                  >
                    <option value="">None (Standalone)</option>
                    {leaguesList
                      .filter((l) => l.code !== (editingCode || formCode.trim().toUpperCase()))
                      .map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.code} — {l.name} (T{l.tier || 1})
                        </option>
                      ))}
                  </select>
                </div>
                {formPairedLeague && (
                  <div>
                    <label className="block font-medium text-slate-300">
                      {formTier === 2 ? 'Promotion Spots (↑)' : 'Relegation Spots (↓)'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={8}
                      value={formTier === 2 ? formPromoSpots : formRelSpots}
                      onChange={(e) => {
                        const val = Number(e.target.value) || 0;
                        if (formTier === 2) setFormPromoSpots(val);
                        else setFormRelSpots(val);
                      }}
                      className="mt-1 w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 font-mono text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="font-medium text-slate-300">Prestige &amp; Reputation</label>
                  <span className="inline-flex items-center gap-1 font-mono text-amber-400 font-semibold tabular-nums">
                    <StudioIcon name="star" size="xs" alt="Reputation" />
                    <span>{formReputation.toFixed(1)} / 5.0</span>
                  </span>
                </div>
                <input
                  type="range"
                  min={1.0}
                  max={5.0}
                  step={0.1}
                  value={formReputation}
                  onChange={(e) => setFormReputation(Number(e.target.value))}
                  className="mt-1.5 w-full accent-amber-400 cursor-pointer"
                />
              </div>

              <div className="mt-6 flex items-center justify-end gap-2 border-t border-white/10 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-md border border-white/10 px-3 py-1.5 text-xs text-slate-300 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-md bg-amber-400 px-4 py-1.5 text-xs font-semibold text-[#0B0F17] hover:bg-amber-300"
                >
                  {editingCode ? 'Save League' : 'Create League'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
