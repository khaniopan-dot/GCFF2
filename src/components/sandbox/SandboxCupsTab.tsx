import { useMemo, useState } from 'react';
import { Copy, Edit2, Plus, Search, Shield, Trash2, Trophy } from 'lucide-react';
import type {
  CupExtraTimeRule,
  CupFormatType,
  CupFrequency,
  CupKnockoutLegs,
  CupQualificationType,
  CupTiebreaker,
  CustomCupTemplate,
  CustomDatabase,
} from '../../types/gcff';

interface SandboxCupsTabProps {
  database: CustomDatabase;
  onSaveCup: (cup: CustomCupTemplate) => void;
  onDeleteCup: (cupId: string) => void;
}

const PRESET_COLORS = [
  '#F59E0B',
  '#3B82F6',
  '#10B981',
  '#EC4899',
  '#8B5CF6',
  '#EF4444',
  '#06B6D4',
  '#84CC16',
];

const QUALIFICATION_LABELS: Record<CupQualificationType, string> = {
  ALL_CLUBS: 'All Clubs in Universe',
  TOP_N_PER_LEAGUE: 'Top N Clubs Per League',
  TOP_N_TOTAL_BY_REP: 'Top N Clubs Globally by Reputation',
  SPECIFIC_LEAGUES: 'All Clubs from Selected Leagues',
  LEAGUE_CHAMPIONS_ONLY: 'League Champions Only',
  MANUAL_CLUBS: 'Manually Selected Clubs',
};

const FORMAT_LABELS: Record<CupFormatType, string> = {
  KNOCKOUT_ONLY: 'Knockout Bracket Only',
  GROUP_STAGE_THEN_KNOCKOUT: 'Group Stage + Knockout',
  ROUND_ROBIN_LEAGUE: 'Round-Robin League Table',
  SUPER_CUP_SINGLE_MATCH: 'Super Cup (Single Final)',
};

const CUP_PRESETS: Array<{ label: string; make: () => CustomCupTemplate }> = [
  {
    label: 'World Knockout 64',
    make: () => ({
      id: `cup_world64_${Date.now()}`,
      name: 'World Challenge Shield',
      shortName: 'WCS',
      description: '64-club global knockout cup seeded by club reputation.',
      reputation: 4.4,
      color: '#8B5CF6',
      frequency: 'ANNUAL',
      qualificationType: 'TOP_N_TOTAL_BY_REP',
      targetTeamsCount: 64,
      seeding: 'REPUTATION',
      formatType: 'KNOCKOUT_ONLY',
      knockoutLegs: 'SINGLE_LEG',
      extraTimeRule: 'EXTRA_TIME_AND_PENS',
      awayGoalsRule: false,
      neutralFinal: true,
      hasThirdPlacePlayoff: false,
      maxSubs: 5,
      extraSubInET: true,
      foreignPlayerLimit: 0,
      prizeMoneyWinnerMln: 55,
      prizeMoneyRunnerUpMln: 25,
    }),
  },
  {
    label: 'Top-4 Super League Cup',
    make: () => ({
      id: `cup_superleague_${Date.now()}`,
      name: 'Elite Super Cup',
      shortName: 'ESC',
      description: 'Top 4 clubs per league compete in 4 groups of 6 with two-legged knockout ties.',
      reputation: 4.9,
      color: '#3B82F6',
      frequency: 'ANNUAL',
      qualificationType: 'TOP_N_PER_LEAGUE',
      topNPerLeague: 4,
      targetTeamsCount: 24,
      seeding: 'LEAGUE_POS',
      formatType: 'GROUP_STAGE_THEN_KNOCKOUT',
      groupCount: 4,
      teamsPerGroup: 6,
      groupLegs: 1,
      advancingPerGroup: 2,
      tiebreaker: 'GD',
      knockoutLegs: 'TWO_LEGS',
      extraTimeRule: 'EXTRA_TIME_AND_PENS',
      awayGoalsRule: false,
      neutralFinal: true,
      hasThirdPlacePlayoff: false,
      maxSubs: 5,
      extraSubInET: true,
      foreignPlayerLimit: 0,
      prizeMoneyWinnerMln: 110,
      prizeMoneyRunnerUpMln: 60,
    }),
  },
  {
    label: 'Champions Clash (Super Cup)',
    make: () => ({
      id: `cup_clash_${Date.now()}`,
      name: 'Grand Champions Clash',
      shortName: 'GCC',
      description: 'Top 2 reputation champions clash in a one-off winner-takes-all showcase.',
      reputation: 4.5,
      color: '#10B981',
      frequency: 'ANNUAL',
      qualificationType: 'LEAGUE_CHAMPIONS_ONLY',
      targetTeamsCount: 2,
      seeding: 'REPUTATION',
      formatType: 'SUPER_CUP_SINGLE_MATCH',
      knockoutLegs: 'SINGLE_LEG',
      extraTimeRule: 'EXTRA_TIME_AND_PENS',
      awayGoalsRule: false,
      neutralFinal: true,
      hasThirdPlacePlayoff: false,
      maxSubs: 5,
      extraSubInET: true,
      foreignPlayerLimit: 0,
      prizeMoneyWinnerMln: 25,
      prizeMoneyRunnerUpMln: 10,
    }),
  },
];

function createEmptyCup(): CustomCupTemplate {
  return {
    id: `cup_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    name: '',
    shortName: '',
    description: '',
    reputation: 4.0,
    color: '#F59E0B',
    frequency: 'ANNUAL',
    qualificationType: 'TOP_N_PER_LEAGUE',
    topNPerLeague: 2,
    targetTeamsCount: 16,
    eligibleLeagueCodes: [],
    manualClubNames: [],
    seeding: 'REPUTATION',
    formatType: 'KNOCKOUT_ONLY',
    groupCount: 4,
    teamsPerGroup: 4,
    groupLegs: 1,
    advancingPerGroup: 2,
    tiebreaker: 'GD',
    knockoutLegs: 'SINGLE_LEG',
    extraTimeRule: 'EXTRA_TIME_AND_PENS',
    awayGoalsRule: false,
    neutralFinal: true,
    hasThirdPlacePlayoff: false,
    maxSubs: 5,
    extraSubInET: true,
    foreignPlayerLimit: 0,
    prizeMoneyWinnerMln: 40,
    prizeMoneyRunnerUpMln: 20,
  };
}

export function SandboxCupsTab({
  database,
  onSaveCup,
  onDeleteCup,
}: SandboxCupsTabProps) {
  const [search, setSearch] = useState('');
  const [clubPickerSearch, setClubPickerSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [isNew, setIsNew] = useState(true);
  const [draft, setDraft] = useState<CustomCupTemplate>(createEmptyCup());
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const leagues = useMemo(() => Object.values(database.leagues || {}), [database.leagues]);
  const allClubs = useMemo(() => {
    const out: Array<{ name: string; league: string; rep: number }> = [];
    for (const [lgCode, lg] of Object.entries(database.leagues || {})) {
      for (const [cname, club] of Object.entries(lg.clubs || {})) {
        out.push({ name: cname, league: lgCode, rep: club.reputation });
      }
    }
    out.sort((a, b) => b.rep - a.rep || a.name.localeCompare(b.name));
    return out;
  }, [database.leagues]);

  const cupsList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return Object.values(database.cups || {}).filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.shortName.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q)
    );
  }, [database.cups, search]);

  const estimatedTeams = useMemo(() => {
    let raw = 0;
    if (draft.qualificationType === 'ALL_CLUBS') raw = allClubs.length;
    else if (draft.qualificationType === 'TOP_N_PER_LEAGUE') {
      raw = leagues.length * Math.max(1, draft.topNPerLeague || 2);
    } else if (draft.qualificationType === 'LEAGUE_CHAMPIONS_ONLY') {
      raw = leagues.length;
    } else if (draft.qualificationType === 'SPECIFIC_LEAGUES') {
      const set = new Set(draft.eligibleLeagueCodes || []);
      raw = allClubs.filter((c) => set.has(c.league)).length;
    } else if (draft.qualificationType === 'MANUAL_CLUBS') {
      raw = (draft.manualClubNames || []).length;
    } else {
      raw = allClubs.length;
    }
    if (draft.targetTeamsCount > 0) return Math.min(raw, draft.targetTeamsCount);
    return raw;
  }, [draft, allClubs, leagues]);

  const openCreate = (preset?: CustomCupTemplate) => {
    setIsNew(true);
    setDraft(preset ? JSON.parse(JSON.stringify(preset)) : createEmptyCup());
    setFormError(null);
    setClubPickerSearch('');
    setModalOpen(true);
  };

  const openEdit = (cup: CustomCupTemplate) => {
    setIsNew(false);
    setDraft(JSON.parse(JSON.stringify(cup)));
    setFormError(null);
    setClubPickerSearch('');
    setModalOpen(true);
  };

  const handleDuplicate = (cup: CustomCupTemplate) => {
    const copy: CustomCupTemplate = {
      ...JSON.parse(JSON.stringify(cup)),
      id: `${cup.id}_copy_${Date.now().toString().slice(-4)}`,
      name: `${cup.name} (Copy)`,
      shortName: `${cup.shortName.slice(0, 3)}2`,
    };
    onSaveCup(copy);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = draft.name.trim();
    const cleanShort = (draft.shortName.trim() || cleanName.slice(0, 3)).toUpperCase();
    if (!cleanName) {
      setFormError('Cup name is required.');
      return;
    }
    if (draft.qualificationType === 'SPECIFIC_LEAGUES' && (!draft.eligibleLeagueCodes || draft.eligibleLeagueCodes.length === 0)) {
      setFormError('Select at least one eligible league for Specific Leagues qualification.');
      return;
    }
    if (draft.qualificationType === 'MANUAL_CLUBS' && (!draft.manualClubNames || draft.manualClubNames.length < 2)) {
      setFormError('Select at least 2 clubs for Manual Clubs qualification.');
      return;
    }
    onSaveCup({
      ...draft,
      name: cleanName,
      shortName: cleanShort,
    });
    setModalOpen(false);
  };

  const toggleLeagueCode = (code: string) => {
    const cur = new Set(draft.eligibleLeagueCodes || []);
    if (cur.has(code)) cur.delete(code);
    else cur.add(code);
    setDraft({ ...draft, eligibleLeagueCodes: Array.from(cur) });
  };

  const toggleManualClub = (cname: string) => {
    const cur = new Set(draft.manualClubNames || []);
    if (cur.has(cname)) cur.delete(cname);
    else cur.add(cname);
    setDraft({ ...draft, manualClubNames: Array.from(cur) });
  };

  return (
    <div className="p-6 space-y-6">
      {/* Header & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-100">
            Custom Cups &amp; Tournament Rules
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Configure qualification rules, group stages, knockout legs, tiebreakers, substitution caps, and prize boosts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter cups..."
              className="w-48 rounded-md border border-white/10 bg-[#121824] py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </div>

          {CUP_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => openCreate(p.make())}
              className="hidden md:inline-flex items-center gap-1 rounded-md border border-white/10 bg-[#121824] px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-white/[0.06] hover:text-white"
            >
              <Plus className="h-3 w-3 text-amber-400" />
              <span>{p.label}</span>
            </button>
          ))}

          <button
            type="button"
            onClick={() => openCreate()}
            className="inline-flex items-center gap-1.5 rounded-md bg-amber-400 px-3.5 py-1.5 text-xs font-semibold text-[#0B0F17] hover:bg-amber-300 transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Custom Cup</span>
          </button>
        </div>
      </div>

      {/* Cup Cards Grid */}
      {cupsList.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/15 bg-[#121824]/60 p-10 text-center">
          <Trophy className="mx-auto h-7 w-7 text-slate-500" />
          <div className="mt-2 text-sm font-semibold text-slate-200">No cups configured</div>
          <p className="mt-1 text-xs text-slate-400">
            Create a custom knockout, group+knockout, round-robin, or super cup tournament for this database.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {cupsList.map((cup) => (
            <div
              key={cup.id}
              className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#121824] p-4"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="h-8 w-8 shrink-0 rounded-md border border-white/15 flex items-center justify-center font-mono text-[11px] font-bold text-[#0B0F17]"
                      style={{ backgroundColor: cup.color || '#F59E0B' }}
                    >
                      {cup.shortName}
                    </span>
                    <div className="min-w-0">
                      <h3 className="truncate font-display text-sm font-bold text-slate-100">
                        {cup.name}
                      </h3>
                      <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                        {cup.frequency} · Rep {cup.reputation.toFixed(1)} · ${cup.prizeMoneyWinnerMln}M Winner
                      </div>
                    </div>
                  </div>
                </div>

                {cup.description && (
                  <p className="mt-2.5 text-xs text-slate-400 leading-relaxed line-clamp-2">
                    {cup.description}
                  </p>
                )}

                <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg border border-white/5 bg-[#0B0F17] p-2.5 text-[11px]">
                  <div>
                    <div className="text-slate-500">Qualification</div>
                    <div className="font-medium text-slate-200 truncate">
                      {QUALIFICATION_LABELS[cup.qualificationType]}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Target Field</div>
                    <div className="font-mono font-semibold text-amber-400 tabular-nums">
                      {cup.targetTeamsCount > 0 ? `${cup.targetTeamsCount} teams` : 'Uncapped'} · {cup.seeding}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Format</div>
                    <div className="font-medium text-slate-200 truncate">
                      {FORMAT_LABELS[cup.formatType]}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Knockout Rules</div>
                    <div className="font-mono text-slate-300 truncate">
                      {cup.knockoutLegs === 'TWO_LEGS' ? '2 Legs' : '1 Leg'} · {cup.maxSubs} Subs
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/10 pt-3">
                <div className="text-[11px] font-mono text-slate-500 truncate">
                  ID: {cup.id}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEdit(cup)}
                    className="inline-flex items-center gap-1 rounded border border-white/10 bg-[#0B0F17] px-2.5 py-1 text-xs font-medium text-slate-200 hover:border-amber-400/50 hover:text-amber-300"
                  >
                    <Edit2 className="h-3 w-3" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDuplicate(cup)}
                    className="inline-flex items-center rounded border border-white/10 bg-[#0B0F17] p-1.5 text-slate-400 hover:text-white"
                    title="Duplicate cup"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  {confirmDeleteId === cup.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteCup(cup.id);
                          setConfirmDeleteId(null);
                        }}
                        className="rounded bg-red-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-red-500"
                      >
                        Remove
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="rounded border border-white/10 px-2 py-1 text-[11px] text-slate-400 hover:text-white"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(cup.id)}
                      className="inline-flex items-center rounded border border-white/10 bg-[#0B0F17] p-1.5 text-slate-400 hover:bg-red-500/20 hover:text-red-300"
                      title="Delete cup"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]">
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-xl border border-white/15 bg-[#0E131D] shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
              <div>
                <h3 className="font-display text-base font-bold text-slate-100">
                  {isNew ? 'Create Custom Cup Competition' : `Edit ${draft.name}`}
                </h3>
                <p className="text-xs text-slate-400">
                  Estimated qualifying field with current database:{' '}
                  <span className="font-mono font-bold text-amber-400 tabular-nums">
                    {estimatedTeams} clubs
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded border border-white/10 px-2.5 py-1 text-xs text-slate-400 hover:text-white"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6 text-xs">
              {formError && (
                <div className="rounded-md border border-red-500/40 bg-red-500/10 px-3.5 py-2 text-red-200">
                  {formError}
                </div>
              )}

              {/* Identity */}
              <section className="space-y-3">
                <h4 className="font-semibold uppercase tracking-wider text-[11px] text-amber-400">
                  1. Identity &amp; Prestige
                </h4>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label className="block text-slate-300 mb-1">Cup Name *</label>
                    <input
                      type="text"
                      value={draft.name}
                      onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                      placeholder="e.g. Global Champions Trophy"
                      className="w-full rounded border border-white/15 bg-[#121824] px-3 py-1.5 text-slate-100 focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-300 mb-1">Short Code</label>
                    <input
                      type="text"
                      maxLength={5}
                      value={draft.shortName}
                      onChange={(e) => setDraft({ ...draft, shortName: e.target.value.toUpperCase() })}
                      placeholder="GCT"
                      className="w-full rounded border border-white/15 bg-[#121824] px-3 py-1.5 font-mono text-slate-100 focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-slate-300 mb-1">Description</label>
                  <input
                    type="text"
                    value={draft.description}
                    onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                    placeholder="Competition format and prestige summary..."
                    className="w-full rounded border border-white/15 bg-[#121824] px-3 py-1.5 text-slate-100 focus:border-amber-400 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 items-center">
                  <div>
                    <label className="block text-slate-300 mb-1">
                      Reputation: <span className="font-mono font-bold text-amber-400">{draft.reputation.toFixed(1)}</span>
                    </label>
                    <input
                      type="range"
                      min={1.0}
                      max={5.0}
                      step={0.1}
                      value={draft.reputation}
                      onChange={(e) => setDraft({ ...draft, reputation: Number(e.target.value) })}
                      className="w-full accent-amber-400"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-300 mb-1">Frequency</label>
                    <select
                      value={draft.frequency}
                      onChange={(e) => setDraft({ ...draft, frequency: e.target.value as CupFrequency })}
                      className="w-full rounded border border-white/15 bg-[#121824] px-2.5 py-1.5 text-slate-100 focus:border-amber-400 focus:outline-none"
                    >
                      <option value="ANNUAL">Annual (Every Year)</option>
                      <option value="BIENNIAL">Biennial (Even Years)</option>
                      <option value="QUADRENNIAL">Quadrennial (Every 4 Years)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-300 mb-1">Badge Accent Color</label>
                    <div className="flex items-center gap-1.5">
                      {PRESET_COLORS.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => setDraft({ ...draft, color: hex })}
                          className={`h-6 w-6 rounded border ${
                            draft.color === hex ? 'border-white scale-110' : 'border-white/15'
                          }`}
                          style={{ backgroundColor: hex }}
                          aria-label={`Color ${hex}`}
                        />
                      ))}
                      <input
                        type="color"
                        value={draft.color}
                        onChange={(e) => setDraft({ ...draft, color: e.target.value })}
                        className="h-6 w-8 cursor-pointer rounded border border-white/15 bg-transparent"
                      />
                    </div>
                  </div>
                </div>
              </section>

              {/* Qualification Rules */}
              <section className="space-y-3 border-t border-white/10 pt-4">
                <h4 className="font-semibold uppercase tracking-wider text-[11px] text-amber-400">
                  2. Qualification &amp; Seeding Rules
                </h4>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block text-slate-300 mb-1">Who Qualifies</label>
                    <select
                      value={draft.qualificationType}
                      onChange={(e) =>
                        setDraft({ ...draft, qualificationType: e.target.value as CupQualificationType })
                      }
                      className="w-full rounded border border-white/15 bg-[#121824] px-2.5 py-1.5 text-slate-100 focus:border-amber-400 focus:outline-none"
                    >
                      {Object.entries(QUALIFICATION_LABELS).map(([k, lbl]) => (
                        <option key={k} value={k}>
                          {lbl}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-300 mb-1">Max Teams Cap (0 = All)</label>
                    <input
                      type="number"
                      min={0}
                      max={256}
                      value={draft.targetTeamsCount}
                      onChange={(e) =>
                        setDraft({ ...draft, targetTeamsCount: Math.max(0, Number(e.target.value) || 0) })
                      }
                      className="w-full rounded border border-white/15 bg-[#121824] px-3 py-1.5 font-mono text-slate-100 tabular-nums focus:border-amber-400 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-300 mb-1">Seeding Method</label>
                    <select
                      value={draft.seeding}
                      onChange={(e) =>
                        setDraft({ ...draft, seeding: e.target.value as 'REPUTATION' | 'LEAGUE_POS' | 'UNSEEDED' })
                      }
                      className="w-full rounded border border-white/15 bg-[#121824] px-2.5 py-1.5 text-slate-100 focus:border-amber-400 focus:outline-none"
                    >
                      <option value="REPUTATION">Seeded by Club Reputation</option>
                      <option value="LEAGUE_POS">Seeded by League Standings</option>
                      <option value="UNSEEDED">Random / Unseeded Draw</option>
                    </select>
                  </div>
                </div>

                {draft.qualificationType === 'TOP_N_PER_LEAGUE' && (
                  <div className="max-w-xs">
                    <label className="block text-slate-300 mb-1">Qualifying Spots Per League</label>
                    <input
                      type="number"
                      min={1}
                      max={16}
                      value={draft.topNPerLeague ?? 2}
                      onChange={(e) =>
                        setDraft({ ...draft, topNPerLeague: Math.max(1, Number(e.target.value) || 1) })
                      }
                      className="w-full rounded border border-white/15 bg-[#121824] px-3 py-1.5 font-mono text-slate-100 tabular-nums focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                )}

                {draft.qualificationType === 'SPECIFIC_LEAGUES' && (
                  <div className="rounded-lg border border-white/10 bg-[#121824] p-3">
                    <div className="text-slate-300 font-medium mb-2">
                      Eligible Leagues ({(draft.eligibleLeagueCodes || []).length} selected)
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {leagues.map((lg) => {
                        const checked = (draft.eligibleLeagueCodes || []).includes(lg.code);
                        return (
                          <button
                            key={lg.code}
                            type="button"
                            onClick={() => toggleLeagueCode(lg.code)}
                            className={`rounded border px-2.5 py-1 text-xs font-medium transition-colors ${
                              checked
                                ? 'border-amber-400 bg-amber-400/20 text-amber-300'
                                : 'border-white/10 bg-[#0B0F17] text-slate-400 hover:text-white'
                            }`}
                          >
                            <span className="font-mono font-bold">{lg.code}</span> · {lg.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {draft.qualificationType === 'MANUAL_CLUBS' && (
                  <div className="rounded-lg border border-white/10 bg-[#121824] p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-slate-300 font-medium">
                        Select Invited Clubs ({(draft.manualClubNames || []).length} selected)
                      </span>
                      <input
                        type="text"
                        value={clubPickerSearch}
                        onChange={(e) => setClubPickerSearch(e.target.value)}
                        placeholder="Search clubs..."
                        className="w-48 rounded border border-white/10 bg-[#0B0F17] px-2.5 py-1 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
                      />
                    </div>
                    <div className="grid max-h-40 grid-cols-2 gap-1.5 overflow-y-auto sm:grid-cols-3">
                      {allClubs
                        .filter(
                          (c) =>
                            !clubPickerSearch.trim() ||
                            c.name.toLowerCase().includes(clubPickerSearch.toLowerCase()) ||
                            c.league.toLowerCase().includes(clubPickerSearch.toLowerCase())
                        )
                        .map((c) => {
                          const selected = (draft.manualClubNames || []).includes(c.name);
                          return (
                            <button
                              key={`${c.league}_${c.name}`}
                              type="button"
                              onClick={() => toggleManualClub(c.name)}
                              className={`flex items-center justify-between rounded border px-2 py-1 text-left text-[11px] ${
                                selected
                                  ? 'border-amber-400 bg-amber-400/15 text-amber-300'
                                  : 'border-white/10 bg-[#0B0F17] text-slate-300 hover:text-white'
                              }`}
                            >
                              <span className="truncate">{c.name}</span>
                              <span className="font-mono text-[10px] text-slate-500 ml-1">{c.league}</span>
                            </button>
                          );
                        })}
                    </div>
                  </div>
                )}
              </section>

              {/* Format & Stages */}
              <section className="space-y-3 border-t border-white/10 pt-4">
                <h4 className="font-semibold uppercase tracking-wider text-[11px] text-amber-400">
                  3. Competition Stages &amp; Format
                </h4>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-slate-300 mb-1">Stage Structure</label>
                    <select
                      value={draft.formatType}
                      onChange={(e) => setDraft({ ...draft, formatType: e.target.value as CupFormatType })}
                      className="w-full rounded border border-white/15 bg-[#121824] px-2.5 py-1.5 text-slate-100 focus:border-amber-400 focus:outline-none"
                    >
                      {Object.entries(FORMAT_LABELS).map(([k, lbl]) => (
                        <option key={k} value={k}>
                          {lbl}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-300 mb-1">Table Tiebreaker</label>
                    <select
                      value={draft.tiebreaker || 'GD'}
                      onChange={(e) => setDraft({ ...draft, tiebreaker: e.target.value as CupTiebreaker })}
                      className="w-full rounded border border-white/15 bg-[#121824] px-2.5 py-1.5 text-slate-100 focus:border-amber-400 focus:outline-none"
                    >
                      <option value="GD">Goal Difference then GF</option>
                      <option value="H2H">Head-to-Head then GD</option>
                      <option value="GF">Goals Scored then GD</option>
                    </select>
                  </div>
                </div>

                {(draft.formatType === 'GROUP_STAGE_THEN_KNOCKOUT' ||
                  draft.formatType === 'ROUND_ROBIN_LEAGUE') && (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 rounded-lg border border-white/10 bg-[#121824] p-3">
                    {draft.formatType === 'GROUP_STAGE_THEN_KNOCKOUT' && (
                      <>
                        <div>
                          <label className="block text-slate-400 mb-1">Groups</label>
                          <input
                            type="number"
                            min={1}
                            max={32}
                            value={draft.groupCount ?? 4}
                            onChange={(e) =>
                              setDraft({ ...draft, groupCount: Math.max(1, Number(e.target.value) || 1) })
                            }
                            className="w-full rounded border border-white/15 bg-[#0B0F17] px-2.5 py-1 font-mono text-slate-100 tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-400 mb-1">Teams / Group</label>
                          <input
                            type="number"
                            min={2}
                            max={12}
                            value={draft.teamsPerGroup ?? 4}
                            onChange={(e) =>
                              setDraft({ ...draft, teamsPerGroup: Math.max(2, Number(e.target.value) || 2) })
                            }
                            className="w-full rounded border border-white/15 bg-[#0B0F17] px-2.5 py-1 font-mono text-slate-100 tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-400 mb-1">Advance / Grp</label>
                          <input
                            type="number"
                            min={1}
                            max={8}
                            value={draft.advancingPerGroup ?? 2}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                advancingPerGroup: Math.max(1, Number(e.target.value) || 1),
                              })
                            }
                            className="w-full rounded border border-white/15 bg-[#0B0F17] px-2.5 py-1 font-mono text-slate-100 tabular-nums"
                          />
                        </div>
                      </>
                    )}
                    <div>
                      <label className="block text-slate-400 mb-1">Group Legs</label>
                      <select
                        value={draft.groupLegs ?? 1}
                        onChange={(e) =>
                          setDraft({ ...draft, groupLegs: Number(e.target.value) === 2 ? 2 : 1 })
                        }
                        className="w-full rounded border border-white/15 bg-[#0B0F17] px-2.5 py-1 text-slate-100"
                      >
                        <option value={1}>Single Round-Robin</option>
                        <option value={2}>Home &amp; Away (2 Legs)</option>
                      </select>
                    </div>
                  </div>
                )}
              </section>

              {/* Knockout & Match Regulations */}
              <section className="space-y-3 border-t border-white/10 pt-4">
                <h4 className="font-semibold uppercase tracking-wider text-[11px] text-amber-400">
                  4. Match Rules, Substitutions &amp; Prize Money
                </h4>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block text-slate-300 mb-1">Knockout Tie Format</label>
                    <select
                      value={draft.knockoutLegs}
                      onChange={(e) => setDraft({ ...draft, knockoutLegs: e.target.value as CupKnockoutLegs })}
                      className="w-full rounded border border-white/15 bg-[#121824] px-2.5 py-1.5 text-slate-100"
                    >
                      <option value="SINGLE_LEG">Single Match Knockout</option>
                      <option value="TWO_LEGS">Two-Legged Aggregate</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-300 mb-1">Extra Time &amp; Penalties</label>
                    <select
                      value={draft.extraTimeRule}
                      onChange={(e) =>
                        setDraft({ ...draft, extraTimeRule: e.target.value as CupExtraTimeRule })
                      }
                      className="w-full rounded border border-white/15 bg-[#121824] px-2.5 py-1.5 text-slate-100"
                    >
                      <option value="EXTRA_TIME_AND_PENS">Extra Time + Penalties</option>
                      <option value="STRAIGHT_PENS">Straight to Penalties</option>
                      <option value="NO_PENS">No Penalties (Extra Time Only)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-300 mb-1">Max Substitutions</label>
                    <select
                      value={draft.maxSubs}
                      onChange={(e) => setDraft({ ...draft, maxSubs: Number(e.target.value) === 3 ? 3 : 5 })}
                      className="w-full rounded border border-white/15 bg-[#121824] px-2.5 py-1.5 text-slate-100"
                    >
                      <option value={5}>5 Substitutions</option>
                      <option value={3}>3 Substitutions</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div>
                    <label className="block text-slate-300 mb-1">Winner Prize ($M)</label>
                    <input
                      type="number"
                      min={0}
                      max={500}
                      value={draft.prizeMoneyWinnerMln}
                      onChange={(e) =>
                        setDraft({ ...draft, prizeMoneyWinnerMln: Math.max(0, Number(e.target.value) || 0) })
                      }
                      className="w-full rounded border border-white/15 bg-[#121824] px-2.5 py-1.5 font-mono text-slate-100 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-300 mb-1">Runner-Up ($M)</label>
                    <input
                      type="number"
                      min={0}
                      max={500}
                      value={draft.prizeMoneyRunnerUpMln}
                      onChange={(e) =>
                        setDraft({ ...draft, prizeMoneyRunnerUpMln: Math.max(0, Number(e.target.value) || 0) })
                      }
                      className="w-full rounded border border-white/15 bg-[#121824] px-2.5 py-1.5 font-mono text-slate-100 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-300 mb-1">Foreign Limit (0=None)</label>
                    <input
                      type="number"
                      min={0}
                      max={11}
                      value={draft.foreignPlayerLimit ?? 0}
                      onChange={(e) =>
                        setDraft({ ...draft, foreignPlayerLimit: Math.max(0, Number(e.target.value) || 0) })
                      }
                      className="w-full rounded border border-white/15 bg-[#121824] px-2.5 py-1.5 font-mono text-slate-100 tabular-nums"
                    />
                  </div>
                  <div className="flex flex-col justify-end space-y-1.5 pb-1">
                    <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.neutralFinal}
                        onChange={(e) => setDraft({ ...draft, neutralFinal: e.target.checked })}
                        className="accent-amber-400"
                      />
                      <span>Neutral Venue Final</span>
                    </label>
                    <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.hasThirdPlacePlayoff}
                        onChange={(e) => setDraft({ ...draft, hasThirdPlacePlayoff: e.target.checked })}
                        className="accent-amber-400"
                      />
                      <span>3rd Place Play-off</span>
                    </label>
                  </div>
                </div>

                <div className="flex flex-wrap gap-5 pt-1">
                  <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.extraSubInET}
                      onChange={(e) => setDraft({ ...draft, extraSubInET: e.target.checked })}
                      className="accent-amber-400"
                    />
                    <span>Extra Sub in Extra Time (+1)</span>
                  </label>
                  {draft.knockoutLegs === 'TWO_LEGS' && (
                    <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.awayGoalsRule}
                        onChange={(e) => setDraft({ ...draft, awayGoalsRule: e.target.checked })}
                        className="accent-amber-400"
                      />
                      <span>Away Goals Rule</span>
                    </label>
                  )}
                </div>
              </section>

              <div className="flex items-center justify-end gap-3 border-t border-white/10 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-md border border-white/10 px-4 py-2 text-xs font-medium text-slate-300 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-md bg-amber-400 px-5 py-2 text-xs font-semibold text-[#0B0F17] hover:bg-amber-300"
                >
                  <Shield className="h-3.5 w-3.5" />
                  <span>{isNew ? 'Create Cup' : 'Save Cup Changes'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
