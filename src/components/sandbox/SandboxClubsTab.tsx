import { useState } from 'react';
import {
  Edit2,
  Plus,
  Search,
  Trash2,
  Users,
  Wand2,
} from 'lucide-react';
import {
  LEAGUE_NATION_MAP,
  deriveManagerTacticalDNA,
  getLeagueTier,
  getLeagueWealthTier,
  normalizeNationality,
} from '../../engine/constants';
import type {
  BoardCulture,
  CustomClubTemplate,
  CustomDatabase,
  CustomPlayerTemplate,
  Player,
} from '../../types/gcff';
import { createInitialClubFinances } from '../../engine/generator';
import {
  BOARD_CULTURES,
  BOARD_CULTURE_LABELS,
  stadiumTierFromCapacity,
} from '../../engine/facilities';
import { autoFillClubRoster } from '../../engine/sandbox';
import { getLeagueNationName } from '../../utils/nationHelpers';
import { NationFlag } from '../common/NationFlag';

interface SandboxClubsTabProps {
  database: CustomDatabase;
  selectedLeagueFilter?: string;
  onUpdateClub: (leagueCode: string, clubName: string, updated: CustomClubTemplate) => void;
  onCreateClub: (leagueCode: string, newClub: CustomClubTemplate) => void;
  onDeleteClub: (leagueCode: string, clubName: string) => void;
  onOpenPlayerModal: (leagueCode: string, clubName: string, player?: CustomPlayerTemplate) => void;
}

export function SandboxClubsTab({
  database,
  selectedLeagueFilter = 'ALL',
  onUpdateClub,
  onCreateClub,
  onDeleteClub,
  onOpenPlayerModal,
}: SandboxClubsTabProps) {
  const [leagueFilter, setLeagueFilter] = useState(selectedLeagueFilter);
  const [tierFilter, setTierFilter] = useState<'ALL' | '1' | '2'>('ALL');
  const [search, setSearch] = useState('');
  const [editingTarget, setEditingTarget] = useState<{ lgCode: string; clubName: string } | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [squadDrawerClub, setSquadDrawerClub] = useState<{ lgCode: string; club: CustomClubTemplate } | null>(null);

  // Form Fields
  const [formName, setFormName] = useState('');
  const [formShortName, setFormShortName] = useState('');
  const [formLeague, setFormLeague] = useState('');
  const [formReputation, setFormReputation] = useState(3.5);
  const [formManagerName, setFormManagerName] = useState('New Manager');
  const [formManagerAge, setFormManagerAge] = useState(48);
  const [formManagerAdaptability, setFormManagerAdaptability] = useState(12);
  const [formPlayingStyle, setFormPlayingStyle] = useState('Balanced');
  const [formInFormation, setFormInFormation] = useState('4-3-3');
  const [formOutFormation, setFormOutFormation] = useState('4-4-2');
  const [formStadiumName, setFormStadiumName] = useState('Grand Arena');
  const [formStadiumCapacity, setFormStadiumCapacity] = useState(45000);
  const [formPrimaryColor, setFormPrimaryColor] = useState('#1E293B');
  const [formSecondaryColor, setFormSecondaryColor] = useState('#F59E0B');
  const [formAcademyRating, setFormAcademyRating] = useState(0.7);
  const [formScouting, setFormScouting] = useState(70);
  const [formTraining, setFormTraining] = useState(70);
  const [formMedical, setFormMedical] = useState(70);
  const [formStadiumTier, setFormStadiumTier] = useState(3);
  const [formBoardCulture, setFormBoardCulture] = useState<BoardCulture>('BALANCED_AMBITION');
  const [formBalance, setFormBalance] = useState(120);
  const [formTransferBudget, setFormTransferBudget] = useState(60);
  const [formWageBudget, setFormWageBudget] = useState(1400);
  const [formAutoFill, setFormAutoFill] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  const leagues = Object.values(database.leagues || {});
  const allClubs: Array<{ lgCode: string; lgName: string; club: CustomClubTemplate }> = [];

  for (const lg of leagues) {
    for (const club of Object.values(lg.clubs || {})) {
      allClubs.push({ lgCode: lg.code, lgName: lg.name, club });
    }
  }

  const visibleLeagues = leagues.filter(
    (lg) => tierFilter === 'ALL' || String(getLeagueTier(lg.code, lg)) === tierFilter
  );

  const filtered = allClubs.filter(({ lgCode, club }) => {
    const tier = getLeagueTier(lgCode, database.leagues[lgCode]);
    if (tierFilter !== 'ALL' && String(tier) !== tierFilter) return false;
    if (leagueFilter !== 'ALL' && lgCode !== leagueFilter) return false;
    const q = search.toLowerCase();
    return (
      club.name.toLowerCase().includes(q) ||
      club.short_name.toLowerCase().includes(q) ||
      club.manager?.name.toLowerCase().includes(q) ||
      club.stadium?.name.toLowerCase().includes(q)
    );
  });

  const dbFormationKeys = Object.keys(database.formations || {});
  const availableFormations = dbFormationKeys.length > 0 ? dbFormationKeys : ['4-3-3', '4-4-2'];
  const dbStyleKeys = Object.keys(database.tacticalStyles || {});
  const availableStyles = dbStyleKeys.length > 0 ? dbStyleKeys : ['Balanced'];

  const handleOpenCreate = () => {
    setEditingTarget(null);
    const defLg =
      (leagueFilter !== 'ALL' ? leagueFilter : visibleLeagues[0]?.code) || leagues[0]?.code || 'NEW';
    const defTier = getLeagueTier(defLg, database.leagues[defLg]);
    const defRep = defTier === 2 ? 2.6 : 3.5;
    setFormName('');
    setFormShortName('');
    setFormLeague(defLg);
    setFormReputation(defRep);
    setFormManagerName('Head Coach');
    setFormManagerAge(48);
    setFormManagerAdaptability(12);
    setFormPlayingStyle(availableStyles[0] || 'Balanced');
    setFormInFormation(availableFormations[0] || '4-3-3');
    setFormOutFormation('4-4-2');
    setFormStadiumName('City Stadium');
    setFormStadiumCapacity(defTier === 2 ? 22000 : 40000);
    setFormPrimaryColor('#0F172A');
    setFormSecondaryColor('#F59E0B');
    setFormAcademyRating(defTier === 2 ? 0.42 : 0.7);
    setFormScouting(defTier === 2 ? 38 : 70);
    setFormTraining(defTier === 2 ? 40 : 70);
    setFormMedical(defTier === 2 ? 38 : 70);
    setFormStadiumTier(defTier === 2 ? 2 : 3);
    setFormBoardCulture('BALANCED_AMBITION');
    const estFin = createInitialClubFinances(
      defRep,
      defTier === 2 ? 22000 : 40000,
      defTier === 2 ? 0.42 : 0.7,
      [],
      defLg,
      defTier
    );
    setFormBalance(Math.round(estFin.balance * 10) / 10);
    setFormTransferBudget(Math.round(estFin.transfer_budget * 10) / 10);
    setFormWageBudget(Math.round(estFin.wage_budget));
    setFormAutoFill(true);
    setFormError(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (lgCode: string, club: CustomClubTemplate) => {
    const tier = getLeagueTier(lgCode, database.leagues[lgCode]);
    const isTier2 = tier === 2;
    const baseAcad = club.facilities?.academy ?? Math.round((club.academy_rating ?? (isTier2 ? 0.42 : 0.7)) * 100);
    setEditingTarget({ lgCode, clubName: club.name });
    setFormName(club.name);
    setFormShortName(club.short_name);
    setFormLeague(lgCode);
    setFormReputation(club.reputation || 3.5);
    setFormManagerName(club.manager?.name || 'Head Coach');
    setFormManagerAge(club.manager?.age || 50);
    setFormManagerAdaptability(club.manager?.adaptability ?? 12);
    setFormPlayingStyle(club.playing_style || 'Balanced');
    setFormInFormation(club.in_possession_formation || '4-3-3');
    setFormOutFormation(club.out_of_possession_formation || '4-4-2');
    setFormStadiumName(club.stadium?.name || 'Stadium');
    setFormStadiumCapacity(club.stadium?.capacity || 40000);
    setFormPrimaryColor(club.colors?.primary || '#0F172A');
    setFormSecondaryColor(club.colors?.secondary || '#F59E0B');
    setFormAcademyRating(Math.max(0.2, Math.min(1.0, baseAcad / 100)));
    setFormScouting(club.facilities?.scouting ?? baseAcad);
    setFormTraining(club.facilities?.training_complex ?? baseAcad);
    setFormMedical(club.facilities?.medical_center ?? baseAcad);
    setFormStadiumTier(
      club.facilities?.stadium_tier ?? stadiumTierFromCapacity(club.stadium?.capacity || 40000, isTier2)
    );
    setFormBoardCulture(club.board?.culture ?? 'BALANCED_AMBITION');
    const fin =
      club.finances ||
      createInitialClubFinances(
        club.reputation || 3.5,
        club.stadium?.capacity || 40000,
        club.academy_rating ?? 0.7,
        (club.players || []) as unknown as Player[],
        lgCode,
        tier
      );
    setFormBalance(Math.round(fin.balance * 10) / 10);
    setFormTransferBudget(Math.round(fin.transfer_budget * 10) / 10);
    setFormWageBudget(Math.round(fin.wage_budget));
    setFormAutoFill(false);
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = formName.trim();
    if (!cleanName) {
      setFormError('Club name is required.');
      return;
    }
    if (!formLeague) {
      setFormError('Please select a league for this club.');
      return;
    }

    const short = formShortName.trim().toUpperCase() || cleanName.slice(0, 3).toUpperCase();
    const clubId = `${formLeague}_${cleanName.replace(/ /g, '')}`;

    if (editingTarget) {
      const origClub = database.leagues[editingTarget.lgCode]?.clubs[editingTarget.clubName];
      const baseFin =
        origClub?.finances ||
        createInitialClubFinances(
          formReputation,
          formStadiumCapacity,
          formAcademyRating,
          (origClub?.players || []) as unknown as Player[],
          formLeague,
          getLeagueTier(formLeague, database.leagues[formLeague])
        );
      const acadInt = Math.max(0, Math.min(100, Math.round(formAcademyRating * 100)));
      const updated: CustomClubTemplate = {
        ...origClub,
        name: cleanName,
        short_name: short,
        reputation: formReputation,
        playing_style: formPlayingStyle,
        in_possession_formation: formInFormation,
        out_of_possession_formation: formOutFormation,
        stadium: { name: formStadiumName.trim() || `${cleanName} Arena`, capacity: formStadiumCapacity },
        manager: {
          name: formManagerName.trim() || 'Head Coach',
          age: formManagerAge,
          preferred_style: formPlayingStyle,
          tactic_bonus: origClub?.manager?.tactic_bonus || { att: 0, mid: 0, def: 0 },
          tactical_dna: deriveManagerTacticalDNA(formPlayingStyle, formInFormation, formPlayingStyle),
          adaptability: Math.max(1, Math.min(20, Math.round(formManagerAdaptability))),
        },
        academy_rating: Math.round(Math.max(0.2, Math.min(1.0, acadInt / 100)) * 100) / 100,
        facilities: {
          academy: acadInt,
          scouting: Math.max(0, Math.min(100, Math.round(formScouting))),
          training_complex: Math.max(0, Math.min(100, Math.round(formTraining))),
          medical_center: Math.max(0, Math.min(100, Math.round(formMedical))),
          stadium_tier: Math.max(1, Math.min(5, Math.round(formStadiumTier))),
        },
        board: {
          culture: formBoardCulture,
          ambition: origClub?.board?.ambition ?? 6,
          fiscal_prudence: origClub?.board?.fiscal_prudence ?? 6,
          patience: origClub?.board?.patience ?? 6,
          last_upgrade_year: origClub?.board?.last_upgrade_year ?? 2025,
          recent_actions: origClub?.board?.recent_actions ?? [],
        },
        colors: { primary: formPrimaryColor, secondary: formSecondaryColor },
        finances: {
          ...baseFin,
          balance: Number(formBalance) || 0,
          transfer_budget: Math.max(0, Number(formTransferBudget) || 0),
          wage_budget: Math.max(100, Number(formWageBudget) || 500),
          league_wealth_tier: getLeagueWealthTier(formLeague, database.leagues[formLeague]),
        },
        players: origClub?.players || [],
      };
      onUpdateClub(editingTarget.lgCode, editingTarget.clubName, updated);
    } else {
      const acadInt = Math.max(0, Math.min(100, Math.round(formAcademyRating * 100)));
      const initFin = createInitialClubFinances(
        formReputation,
        formStadiumCapacity,
        formAcademyRating,
        [],
        formLeague,
        getLeagueTier(formLeague, database.leagues[formLeague])
      );
      const newClub: CustomClubTemplate = {
        id: clubId,
        name: cleanName,
        short_name: short,
        reputation: formReputation,
        playing_style: formPlayingStyle,
        in_possession_formation: formInFormation,
        out_of_possession_formation: formOutFormation,
        stadium: { name: formStadiumName.trim() || `${cleanName} Grounds`, capacity: formStadiumCapacity },
        manager: {
          name: formManagerName.trim() || 'Head Coach',
          age: formManagerAge,
          preferred_style: formPlayingStyle,
          tactic_bonus: { att: 0, mid: 0, def: 0 },
          tactical_dna: deriveManagerTacticalDNA(formPlayingStyle, formInFormation, formPlayingStyle),
          adaptability: Math.max(1, Math.min(20, Math.round(formManagerAdaptability))),
        },
        academy_rating: Math.round(Math.max(0.2, Math.min(1.0, acadInt / 100)) * 100) / 100,
        facilities: {
          academy: acadInt,
          scouting: Math.max(0, Math.min(100, Math.round(formScouting))),
          training_complex: Math.max(0, Math.min(100, Math.round(formTraining))),
          medical_center: Math.max(0, Math.min(100, Math.round(formMedical))),
          stadium_tier: Math.max(1, Math.min(5, Math.round(formStadiumTier))),
        },
        board: {
          culture: formBoardCulture,
          ambition: 6,
          fiscal_prudence: 6,
          patience: 6,
          last_upgrade_year: 2025,
          recent_actions: [],
        },
        colors: { primary: formPrimaryColor, secondary: formSecondaryColor },
        finances: {
          ...initFin,
          balance: Number(formBalance) || 0,
          transfer_budget: Math.max(0, Number(formTransferBudget) || 0),
          wage_budget: Math.max(100, Number(formWageBudget) || 500),
        },
        morale: 75.0,
        squad_size: 20,
        players: [],
      };

      if (formAutoFill) {
        const lgCountry = database.leagues[formLeague]?.country;
        const homeNation =
          lgCountry && lgCountry !== 'International' ? lgCountry : LEAGUE_NATION_MAP[formLeague];
        autoFillClubRoster(
          newClub,
          20,
          undefined,
          homeNation,
          getLeagueTier(formLeague, database.leagues[formLeague]),
          getLeagueWealthTier(formLeague, database.leagues[formLeague])
        );
      }

      onCreateClub(formLeague, newClub);
    }

    setModalOpen(false);
  };

  const handleAutoFillClub = (lgCode: string, club: CustomClubTemplate) => {
    const updated = JSON.parse(JSON.stringify(club)) as CustomClubTemplate;
    const lgCountry = database.leagues[lgCode]?.country;
    const homeNation =
      lgCountry && lgCountry !== 'International' ? lgCountry : LEAGUE_NATION_MAP[lgCode];
    autoFillClubRoster(
      updated,
      20,
      undefined,
      homeNation,
      getLeagueTier(lgCode, database.leagues[lgCode]),
      getLeagueWealthTier(lgCode, database.leagues[lgCode])
    );
    onUpdateClub(lgCode, club.name, updated);
    if (squadDrawerClub && squadDrawerClub.club.name === club.name) {
      setSquadDrawerClub({ lgCode, club: updated });
    }
  };

  return (
    <div className="p-6 space-y-6">
      {/* Top Filter and Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          {/* Tier & League Dropdown filters */}
          <div>
            <select
              value={tierFilter}
              onChange={(e) => {
                const nextTier = e.target.value as 'ALL' | '1' | '2';
                setTierFilter(nextTier);
                if (
                  nextTier !== 'ALL' &&
                  leagueFilter !== 'ALL' &&
                  String(getLeagueTier(leagueFilter, database.leagues[leagueFilter])) !== nextTier
                ) {
                  setLeagueFilter('ALL');
                }
              }}
              aria-label="Filter clubs by tier"
              className="rounded-md border border-white/10 bg-[#121824] px-3 py-1.5 text-xs font-semibold text-slate-100 focus:border-amber-400 focus:outline-none"
            >
              <option value="ALL">All Tiers</option>
              <option value="1">Tier 1 (Top Flight)</option>
              <option value="2">Tier 2 (2nd Div)</option>
            </select>
          </div>
          <div>
            <select
              value={leagueFilter}
              onChange={(e) => setLeagueFilter(e.target.value)}
              className="rounded-md border border-white/10 bg-[#121824] px-3 py-1.5 text-xs font-semibold text-slate-100 focus:border-amber-400 focus:outline-none"
            >
              <option value="ALL">
                {tierFilter === 'ALL' ? `All Leagues (${allClubs.length} Clubs)` : `All Tier ${tierFilter} Leagues (${filtered.length} Clubs)`}
              </option>
              {visibleLeagues.map((lg) => (
                <option key={lg.code} value={lg.code}>
                  {lg.name} ({lg.code} · T{getLeagueTier(lg.code, lg)}) — {Object.keys(lg.clubs || {}).length} clubs
                </option>
              ))}
            </select>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search clubs, manager, stadium..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-56 sm:w-64 rounded-md border border-white/10 bg-[#121824] pl-8 pr-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={handleOpenCreate}
          className="inline-flex items-center gap-1.5 rounded-md bg-amber-400 px-3.5 py-1.5 text-xs font-semibold text-[#0B0F17] hover:bg-amber-300 transition-colors"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Create Club</span>
        </button>
      </div>

      {/* Clubs Grid */}
      {leagues.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/10 bg-[#101522] p-12 text-center text-slate-400 text-xs">
          No leagues exist in this Sandbox database yet. Create a league in the <span className="font-semibold text-slate-200">Leagues</span> tab first before adding clubs.
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/10 bg-[#101522] p-12 text-center text-slate-400 text-xs">
          No clubs found. Click &quot;Create Club&quot; to build a new club.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map(({ lgCode, lgName, club }) => {
            const players = club.players || [];
            const avgOvr = players.length
              ? Math.round((players.reduce((sum, p) => sum + p.overall, 0) / players.length) * 10) / 10
              : 0;

            return (
              <div
                key={`${lgCode}_${club.name}`}
                className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#111726] p-4 hover:border-white/20 transition-all shadow-sm"
              >
                <div>
                  {/* Card Header: Color Swatch + Name + Actions */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="relative h-8 w-8 rounded-lg border border-white/20 shadow overflow-hidden flex items-center justify-center shrink-0">
                        <div
                          className="absolute inset-0"
                          style={{ backgroundColor: club.colors?.primary || '#1E293B' }}
                        />
                        <div
                          className="absolute bottom-0 right-0 h-4 w-4 rounded-tl-md border-t border-l border-white/20"
                          style={{ backgroundColor: club.colors?.secondary || '#F59E0B' }}
                        />
                        <span className="relative z-10 font-mono text-[9px] font-bold text-white drop-shadow">
                          {club.short_name}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-semibold text-sm text-slate-100 truncate" title={club.name}>
                          {club.name}
                        </h3>
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-400 truncate">
                          <NationFlag
                            nation={database.leagues[lgCode]?.country || getLeagueNationName(lgCode)}
                            leagueHint={lgCode}
                            size="xs"
                          />
                          <span className="truncate">
                            {lgCode} · T{getLeagueTier(lgCode, database.leagues[lgCode])} · {lgName}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(lgCode, club)}
                        className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                        title="Edit Club"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (confirm(`Delete club "${club.name}" from ${lgCode}?`)) {
                            onDeleteClub(lgCode, club.name);
                          }
                        }}
                        className="rounded p-1 text-slate-400 hover:bg-red-500/20 hover:text-red-300"
                        title="Delete Club"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Club details snippet */}
                  <div className="mt-3.5 space-y-1.5 text-xs text-slate-300">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-400">Rep &amp; Morale</span>
                      <span className="font-mono font-semibold text-amber-400 tabular-nums">
                        ★ {(club.reputation || 3.5).toFixed(1)} · Morale {(club.morale ?? 75).toFixed(0)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-400">Tactics (In / Out)</span>
                      <span className="truncate max-w-[165px] text-right font-medium text-slate-200">
                        {club.playing_style} · {club.in_possession_formation} / {club.out_of_possession_formation}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-400">Budget / Balance</span>
                      <span className="font-mono text-right text-emerald-400 tabular-nums">
                        {club.finances
                          ? `$${club.finances.transfer_budget.toFixed(0)}M / $${club.finances.balance.toFixed(0)}M`
                          : `Tier ×${getLeagueWealthTier(lgCode, database.leagues[lgCode]).toFixed(2)}`}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-400">Stadium</span>
                      <span className="truncate max-w-[140px] text-right text-slate-300">
                        {club.stadium?.name} ({(club.stadium?.capacity || 0).toLocaleString()})
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-400">Acad / Scout</span>
                      <span className="font-mono text-right text-sky-300 tabular-nums">
                        {club.facilities?.academy ?? Math.round((club.academy_rating ?? 0.65) * 100)} / {club.facilities?.scouting ?? Math.round((club.academy_rating ?? 0.65) * 100)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-400">Squad</span>
                      <div className="flex items-center gap-1">
                        <span className={`font-mono font-semibold ${players.length >= 18 ? 'text-emerald-400' : 'text-amber-400'}`}>
                          {players.length} players
                        </span>
                        {avgOvr > 0 && (
                          <span className="text-slate-500 font-mono">({avgOvr.toFixed(1)} OVR)</span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Bottom Card Actions: Squad Manager & Auto-Fill */}
                <div className="mt-4 flex items-center justify-between border-t border-white/5 pt-3">
                  {players.length < 20 ? (
                    <button
                      type="button"
                      onClick={() => handleAutoFillClub(lgCode, club)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-400 hover:text-sky-300"
                      title="Generate balanced players up to 20 squad members"
                    >
                      <Wand2 className="h-3 w-3" />
                      <span>Auto-fill to 20</span>
                    </button>
                  ) : (
                    <span className="text-[11px] text-slate-500 font-mono">Full Roster</span>
                  )}

                  <button
                    type="button"
                    onClick={() => setSquadDrawerClub({ lgCode, club })}
                    className="inline-flex items-center gap-1 rounded bg-[#0B0F17] px-2 py-1 text-xs font-semibold text-amber-400 hover:text-amber-300 border border-white/10"
                  >
                    <Users className="h-3 w-3" />
                    <span>Squad ({players.length})</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Squad Drawer / Modal */}
      {squadDrawerClub && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm"
          onClick={() => setSquadDrawerClub(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-2xl flex-col bg-[#111726] border-l border-white/15 p-6 shadow-2xl overflow-hidden"
          >
            <div className="flex items-start justify-between border-b border-white/10 pb-4 shrink-0">
              <div className="flex items-center gap-3">
                <div
                  className="h-10 w-10 rounded-lg border border-white/20 flex items-center justify-center font-mono font-bold text-sm text-white"
                  style={{ backgroundColor: squadDrawerClub.club.colors?.primary || '#1E293B' }}
                >
                  {squadDrawerClub.club.short_name}
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-slate-100">
                    {squadDrawerClub.club.name} — Squad Roster
                  </h3>
                  <p className="flex items-center gap-1.5 text-xs text-slate-400">
                    <NationFlag
                      nation={
                        database.leagues[squadDrawerClub.lgCode]?.country ||
                        getLeagueNationName(squadDrawerClub.lgCode)
                      }
                      leagueHint={squadDrawerClub.lgCode}
                      size="xs"
                    />
                    <span>
                      {squadDrawerClub.lgCode} · {squadDrawerClub.club.players?.length || 0} Players ·{' '}
                      {squadDrawerClub.club.in_possession_formation} / {squadDrawerClub.club.out_of_possession_formation}
                    </span>
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSquadDrawerClub(null)}
                className="rounded p-1.5 text-slate-400 hover:text-white hover:bg-white/10"
              >
                &times;
              </button>
            </div>

            <div className="my-3 flex items-center justify-between gap-3 shrink-0">
              <button
                type="button"
                onClick={() =>
                  onOpenPlayerModal(squadDrawerClub.lgCode, squadDrawerClub.club.name)
                }
                className="inline-flex items-center gap-1.5 rounded-md bg-amber-400 px-3 py-1.5 text-xs font-semibold text-[#0B0F17] hover:bg-amber-300"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Create Custom Player</span>
              </button>

              <button
                type="button"
                onClick={() => handleAutoFillClub(squadDrawerClub.lgCode, squadDrawerClub.club)}
                className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/[0.05] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/10"
              >
                <Wand2 className="h-3.5 w-3.5 text-sky-400" />
                <span>Auto-Fill to 20</span>
              </button>
            </div>

            {/* Players Table */}
            <div className="flex-1 overflow-y-auto divide-y divide-white/5 border border-white/10 rounded-lg bg-[#0B0F17]">
              {(!squadDrawerClub.club.players || squadDrawerClub.club.players.length === 0) ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  No players assigned yet. Click &quot;Create Custom Player&quot; or &quot;Auto-Fill to 20&quot;.
                </div>
              ) : (
                squadDrawerClub.club.players.map((p, idx) => (
                  <div
                    key={p.id || idx}
                    className="flex items-center justify-between px-3.5 py-2.5 text-xs hover:bg-white/[0.03]"
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-8 font-mono font-bold text-amber-400">
                        {p.position}
                      </span>
                      <div>
                        <div className="font-semibold text-slate-100">{p.name}</div>
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                          <span>{p.age}yo ·</span>
                          <NationFlag nation={p.nationality} leagueHint={squadDrawerClub.lgCode} size="xs" />
                          <span>
                            {normalizeNationality(p.nationality, squadDrawerClub.lgCode, p.id || p.name)} ·{' '}
                            {p.squad_role}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-4">
                      <div className="text-right font-mono">
                        <span className="font-bold text-emerald-400">{p.overall}</span>
                        <span className="text-slate-500 text-[10px]">/{p.potential}</span>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onOpenPlayerModal(squadDrawerClub.lgCode, squadDrawerClub.club.name, p);
                          }}
                          className="rounded p-1 text-slate-400 hover:text-white hover:bg-white/10"
                          title="Edit Player"
                        >
                          <Edit2 className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (confirm(`Remove ${p.name} from ${squadDrawerClub.club.name}?`)) {
                              const updated = JSON.parse(JSON.stringify(squadDrawerClub.club)) as CustomClubTemplate;
                              updated.players = updated.players.filter((x) => x.id !== p.id);
                              onUpdateClub(squadDrawerClub.lgCode, squadDrawerClub.club.name, updated);
                              setSquadDrawerClub({ lgCode: squadDrawerClub.lgCode, club: updated });
                            }
                          }}
                          className="rounded p-1 text-slate-400 hover:text-red-300 hover:bg-red-500/20"
                          title="Remove Player"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Club Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-xl rounded-xl border border-white/15 bg-[#121824] p-6 shadow-2xl my-8">
            <h3 className="font-display text-base font-bold text-slate-100">
              {editingTarget ? `Edit Club: ${editingTarget.clubName}` : 'Create New Football Club'}
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              Configure identity, stadium, manager, kit colors, and tactical playbook.
            </p>

            {formError && (
              <div className="mt-3 rounded bg-red-500/20 border border-red-500/30 px-3 py-2 text-xs text-red-200">
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-4 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-medium text-slate-300">Club Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Gotham City FC"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    className="mt-1 w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-300">Short Code (3 Chars)</label>
                  <input
                    type="text"
                    maxLength={4}
                    placeholder="e.g. GOT"
                    value={formShortName}
                    onChange={(e) => setFormShortName(e.target.value.toUpperCase())}
                    className="mt-1 w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 font-mono text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-300">Assigned League</label>
                  <select
                    value={formLeague}
                    onChange={(e) => {
                      const nextLg = e.target.value;
                      setFormLeague(nextLg);
                      if (!editingTarget) {
                        const nextTier = getLeagueTier(nextLg, database.leagues[nextLg]);
                        const nextRep = nextTier === 2 ? 2.6 : 3.5;
                        const nextCap = nextTier === 2 ? 22000 : 40000;
                        const nextAcad = nextTier === 2 ? 0.42 : 0.7;
                        setFormReputation(nextRep);
                        setFormStadiumCapacity(nextCap);
                        setFormAcademyRating(nextAcad);
                        setFormScouting(nextTier === 2 ? 38 : 70);
                        setFormTraining(nextTier === 2 ? 40 : 70);
                        setFormMedical(nextTier === 2 ? 38 : 70);
                        setFormStadiumTier(nextTier === 2 ? 2 : 3);
                        const fin = createInitialClubFinances(
                          nextRep,
                          nextCap,
                          nextAcad,
                          [],
                          nextLg,
                          nextTier
                        );
                        setFormBalance(Math.round(fin.balance * 10) / 10);
                        setFormTransferBudget(Math.round(fin.transfer_budget * 10) / 10);
                        setFormWageBudget(Math.round(fin.wage_budget));
                      }
                    }}
                    className="mt-1 w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                  >
                    {leagues.map((lg) => (
                      <option key={lg.code} value={lg.code}>
                        {lg.name} ({lg.code} · T{getLeagueTier(lg.code, lg)})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label className="font-medium text-slate-300">Reputation</label>
                    <span className="font-mono text-amber-400 font-semibold tabular-nums">
                      ★ {formReputation.toFixed(1)} / 5.0
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1.0}
                    max={5.0}
                    step={0.1}
                    value={formReputation}
                    onChange={(e) => setFormReputation(Number(e.target.value))}
                    className="mt-2 w-full accent-amber-400 cursor-pointer"
                  />
                </div>
              </div>

              {/* Manager & Tactics */}
              <div className="rounded-lg border border-white/10 bg-[#0B0F17] p-3 space-y-3">
                <span className="font-semibold text-slate-200">Management &amp; Tactics</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-400 text-[11px]">Manager Name</label>
                    <input
                      type="text"
                      value={formManagerName}
                      onChange={(e) => setFormManagerName(e.target.value)}
                      className="mt-1 w-full rounded border border-white/10 bg-[#121824] px-2.5 py-1.5 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 text-[11px]">Playing Style</label>
                    <select
                      value={formPlayingStyle}
                      onChange={(e) => setFormPlayingStyle(e.target.value)}
                      className="mt-1 w-full rounded border border-white/10 bg-[#121824] px-2.5 py-1.5 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                    >
                      {availableStyles.map((s) => (
                        <option key={s} value={s}>
                          {dbStyleKeys.length === 0 ? `${s} (Neutral Default)` : s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-400 text-[11px]">In-Possession Formation</label>
                    <select
                      value={formInFormation}
                      onChange={(e) => setFormInFormation(e.target.value)}
                      className="mt-1 w-full rounded border border-white/10 bg-[#121824] px-2.5 py-1.5 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                    >
                      {availableFormations.map((f) => (
                        <option key={f} value={f}>
                          {dbFormationKeys.length === 0 ? `${f} (Neutral Default)` : f}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-400 text-[11px]">Out-of-Possession Formation</label>
                    <select
                      value={formOutFormation}
                      onChange={(e) => setFormOutFormation(e.target.value)}
                      className="mt-1 w-full rounded border border-white/10 bg-[#121824] px-2.5 py-1.5 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                    >
                      {availableFormations.map((f) => (
                        <option key={f} value={f}>
                          {dbFormationKeys.length === 0 ? `${f} (Neutral Default)` : f}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="pt-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-400">Manager Adaptability (Tactical DNA Intelligence)</span>
                    <span className="font-mono font-bold text-amber-400 tabular-nums">
                      {formManagerAdaptability} / 20
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={20}
                    step={1}
                    value={formManagerAdaptability}
                    onChange={(e) => setFormManagerAdaptability(Number(e.target.value))}
                    className="mt-1.5 w-full accent-amber-400 cursor-pointer"
                  />
                </div>
              </div>

              {/* Club Finances */}
              <div className="rounded-lg border border-white/10 bg-[#0B0F17] p-3 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-200">Club Finances</span>
                  <button
                    type="button"
                    onClick={() => {
                      const fin = createInitialClubFinances(
                        formReputation,
                        formStadiumCapacity,
                        formAcademyRating,
                        [],
                        formLeague,
                        getLeagueTier(formLeague, database.leagues[formLeague])
                      );
                      setFormBalance(Math.round(fin.balance * 10) / 10);
                      setFormTransferBudget(Math.round(fin.transfer_budget * 10) / 10);
                      setFormWageBudget(Math.round(fin.wage_budget));
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-400 hover:text-sky-300"
                  >
                    <Wand2 className="h-3 w-3" />
                    <span>Auto-scale from Rep &amp; League</span>
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-slate-400 text-[11px]">Cash Balance ($M)</label>
                    <input
                      type="number"
                      step={1}
                      value={formBalance}
                      onChange={(e) => setFormBalance(Number(e.target.value))}
                      className="mt-1 w-full rounded border border-white/10 bg-[#121824] px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 text-[11px]">Transfer Budget ($M)</label>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={formTransferBudget}
                      onChange={(e) => setFormTransferBudget(Number(e.target.value))}
                      className="mt-1 w-full rounded border border-white/10 bg-[#121824] px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 text-[11px]">Wage Budget ($K/wk)</label>
                    <input
                      type="number"
                      min={100}
                      step={25}
                      value={formWageBudget}
                      onChange={(e) => setFormWageBudget(Number(e.target.value))}
                      className="mt-1 w-full rounded border border-white/10 bg-[#121824] px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Stadium & Kit Colors */}
              <div className="rounded-lg border border-white/10 bg-[#0B0F17] p-3 space-y-3">
                <span className="font-semibold text-slate-200">Stadium &amp; Kit Aesthetics</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-400 text-[11px]">Stadium Name</label>
                    <input
                      type="text"
                      value={formStadiumName}
                      onChange={(e) => setFormStadiumName(e.target.value)}
                      className="mt-1 w-full rounded border border-white/10 bg-[#121824] px-2.5 py-1.5 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 text-[11px]">Capacity</label>
                    <input
                      type="number"
                      step={1000}
                      min={5000}
                      max={120000}
                      value={formStadiumCapacity}
                      onChange={(e) => setFormStadiumCapacity(Number(e.target.value) || 30000)}
                      className="mt-1 w-full rounded border border-white/10 bg-[#121824] px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-slate-400 text-[11px]">Primary Kit Color</label>
                    <div className="mt-1 flex items-center gap-2">
                      <input
                        type="color"
                        value={formPrimaryColor}
                        onChange={(e) => setFormPrimaryColor(e.target.value)}
                        className="h-8 w-12 rounded border border-white/15 bg-transparent cursor-pointer p-0.5"
                      />
                      <span className="font-mono text-xs text-slate-300">{formPrimaryColor}</span>
                    </div>
                  </div>
                  <div>
                    <label className="block text-slate-400 text-[11px]">Secondary Kit Color</label>
                    <div className="mt-1 flex items-center gap-2">
                      <input
                        type="color"
                        value={formSecondaryColor}
                        onChange={(e) => setFormSecondaryColor(e.target.value)}
                        className="h-8 w-12 rounded border border-white/15 bg-transparent cursor-pointer p-0.5"
                      />
                      <span className="font-mono text-xs text-slate-300">{formSecondaryColor}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Facilities (0-100) & Board Culture */}
              <div className="rounded-lg border border-white/10 bg-[#0B0F17] p-3 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-200">Facilities (0–100) &amp; Board Culture</span>
                  <span className="font-mono text-[10px] text-slate-400">
                    Tier {formStadiumTier}/5 Stadium
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3 text-[11px]">
                  <div>
                    <div className="flex justify-between text-slate-400 mb-1">
                      <span>Youth Academy</span>
                      <span className="font-mono text-amber-400 tabular-nums">
                        {Math.round(formAcademyRating * 100)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.15}
                      max={1.0}
                      step={0.01}
                      value={formAcademyRating}
                      onChange={(e) => setFormAcademyRating(Number(e.target.value))}
                      className="w-full accent-amber-400 cursor-pointer"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-slate-400 mb-1">
                      <span>Scouting Network</span>
                      <span className="font-mono text-sky-400 tabular-nums">{formScouting}</span>
                    </div>
                    <input
                      type="range"
                      min={15}
                      max={100}
                      step={1}
                      value={formScouting}
                      onChange={(e) => setFormScouting(Number(e.target.value))}
                      className="w-full accent-sky-400 cursor-pointer"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-slate-400 mb-1">
                      <span>Training Complex</span>
                      <span className="font-mono text-emerald-400 tabular-nums">{formTraining}</span>
                    </div>
                    <input
                      type="range"
                      min={15}
                      max={100}
                      step={1}
                      value={formTraining}
                      onChange={(e) => setFormTraining(Number(e.target.value))}
                      className="w-full accent-emerald-400 cursor-pointer"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-slate-400 mb-1">
                      <span>Medical Center</span>
                      <span className="font-mono text-indigo-400 tabular-nums">{formMedical}</span>
                    </div>
                    <input
                      type="range"
                      min={15}
                      max={100}
                      step={1}
                      value={formMedical}
                      onChange={(e) => setFormMedical(Number(e.target.value))}
                      className="w-full accent-indigo-400 cursor-pointer"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">Board Culture</label>
                    <select
                      value={formBoardCulture}
                      onChange={(e) => setFormBoardCulture(e.target.value as BoardCulture)}
                      className="w-full rounded border border-white/10 bg-[#121824] px-2.5 py-1.5 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                    >
                      {BOARD_CULTURES.map((bc) => (
                        <option key={bc} value={bc}>
                          {BOARD_CULTURE_LABELS[bc]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <div className="flex justify-between text-slate-400 mb-1">
                      <span>Stadium Tier (1–5)</span>
                      <span className="font-mono text-amber-400 tabular-nums">Tier {formStadiumTier}</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={5}
                      step={1}
                      value={formStadiumTier}
                      onChange={(e) => setFormStadiumTier(Number(e.target.value))}
                      className="w-full accent-amber-400 cursor-pointer"
                    />
                  </div>
                </div>
              </div>

              {!editingTarget && (
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="checkbox"
                    id="auto-fill-cb"
                    checked={formAutoFill}
                    onChange={(e) => setFormAutoFill(e.target.checked)}
                    className="rounded accent-amber-400 cursor-pointer"
                  />
                  <label htmlFor="auto-fill-cb" className="text-slate-300 cursor-pointer">
                    Auto-generate initial 20-player competitive squad matching club reputation
                  </label>
                </div>
              )}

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
                  {editingTarget ? 'Save Club' : 'Create Club'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
