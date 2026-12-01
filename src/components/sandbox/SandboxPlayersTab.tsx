import { useState } from 'react';
import {
  Edit2,
  Lock,
  Plus,
  Search,
  Tag,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wand2,
} from 'lucide-react';
import type {
  CustomDatabase,
  CustomPlayerTemplate,
  PlayerAttributes,
} from '../../types/gcff';
import {
  ALL_32_NATION_NAMES,
  ATTRIBUTE_GROUPS,
  GK_TRAITS,
  OUTFIELD_TRAITS,
  getLeagueWealthTier,
  normalizeNationality,
} from '../../engine/constants';
import {
  calculateReleaseClause,
  calculateWeeklyWage,
  formatMarketValue,
  getMarketValuationBreakdownFromParts,
  marketValue,
} from '../../engine/generator';
import { calculatePlayerAttributes } from '../../engine/sandbox';
import { formatMultiplierPct } from '../../utils/valuationHelpers';
import { NationFlag } from '../common/NationFlag';

function meanRating(ratings?: number[]): number {
  if (!ratings || ratings.length === 0) return 6.75;
  const sum = ratings.reduce((acc, r) => acc + r, 0);
  return Math.round((sum / ratings.length) * 100) / 100;
}

function buildRatingsForFormAvg(avg: number): number[] {
  if (Math.abs(avg - 6.75) < 0.08) return [];
  const clamped = Math.max(5.0, Math.min(9.5, Math.round(avg * 100) / 100));
  return Array.from({ length: 10 }, () => clamped);
}

interface SandboxPlayersTabProps {
  database: CustomDatabase;
  initialPlayer?: { lgCode: string; clubName: string; player?: CustomPlayerTemplate } | null;
  onClearInitialPlayer?: () => void;
  onSavePlayer: (lgCode: string, clubName: string, player: CustomPlayerTemplate, origClub?: string) => void;
  onDeletePlayer: (lgCode: string, clubName: string, playerId: string) => void;
}

const POSITIONS = ['GK', 'CB', 'LB', 'RB', 'CDM', 'CM', 'CAM', 'LM', 'RM', 'LW', 'RW', 'ST'];
const SQUAD_ROLES = ['Generational', 'Star', 'Important', 'Starting', 'Squad', 'Fringe'];
const NATIONALITIES = ALL_32_NATION_NAMES;

export function SandboxPlayersTab({
  database,
  initialPlayer,
  onClearInitialPlayer,
  onSavePlayer,
  onDeletePlayer,
}: SandboxPlayersTabProps) {
  const [search, setSearch] = useState('');
  const [leagueFilter, setLeagueFilter] = useState('ALL');
  const [clubFilter, setClubFilter] = useState('ALL');
  const [posFilter, setPosFilter] = useState('ALL');
  const [natFilter, setNatFilter] = useState('ALL');

  // Modal State
  const [modalOpen, setModalOpen] = useState(Boolean(initialPlayer));
  const [editingPlayerId, setEditingPlayerId] = useState<string | null>(initialPlayer?.player?.id || null);
  const [origClubName, setOrigClubName] = useState<string | null>(initialPlayer?.clubName || null);

  // Form Fields
  const [formName, setFormName] = useState(initialPlayer?.player?.name || '');
  const [formLeague, setFormLeague] = useState(initialPlayer?.lgCode || Object.keys(database.leagues)[0] || '');
  const [formClub, setFormClub] = useState(initialPlayer?.clubName || '');
  const [formPos, setFormPos] = useState(initialPlayer?.player?.position || 'ST');
  const [formBackupPos, setFormBackupPos] = useState<string>(initialPlayer?.player?.backup_position ?? '');
  const [formBackupSkill, setFormBackupSkill] = useState<number>(initialPlayer?.player?.backup_skill ?? 65);
  const [formTrainedPos, setFormTrainedPos] = useState<string>(initialPlayer?.player?.club_trained_position ?? '');
  const [formTrainedSkill, setFormTrainedSkill] = useState<number>(initialPlayer?.player?.club_trained_skill ?? 45);
  const [formNat, setFormNat] = useState(
    initialPlayer?.player?.nationality
      ? normalizeNationality(initialPlayer.player.nationality, initialPlayer.lgCode)
      : 'England'
  );
  const [formRole, setFormRole] = useState(initialPlayer?.player?.squad_role || 'Starting');
  const [formAge, setFormAge] = useState(initialPlayer?.player?.age || 24);
  const [formHeight, setFormHeight] = useState(initialPlayer?.player?.height_cm || 182);
  const [formFoot, setFormFoot] = useState(initialPlayer?.player?.preferred_foot || 'Right');
  const [formOvr, setFormOvr] = useState(initialPlayer?.player?.overall || 78);
  const [formPot, setFormPot] = useState(initialPlayer?.player?.potential || 84);
  const [formValue, setFormValue] = useState(initialPlayer?.player?.market_value || 15000000);
  const [formContract, setFormContract] = useState(initialPlayer?.player?.contract_years_remaining || 3);
  const [formRecentAvg, setFormRecentAvg] = useState<number>(() =>
    meanRating(initialPlayer?.player?.recent_ratings)
  );
  const [autoSyncDynamic, setAutoSyncDynamic] = useState<boolean>(!initialPlayer?.player);
  const [formWage, setFormWage] = useState(
    initialPlayer?.player?.weekly_wage ??
      calculateWeeklyWage(
        initialPlayer?.player?.overall || 78,
        initialPlayer?.player?.squad_role || 'Starting',
        initialPlayer?.player?.age || 24
      )
  );
  const [formClause, setFormClause] = useState<number>(initialPlayer?.player?.release_clause ?? 0);
  const [formTraits, setFormTraits] = useState<string[]>(initialPlayer?.player?.traits || ['Clinical Finisher']);
  const [formAttrs, setFormAttrs] = useState<Record<string, number>>(() => {
    if (initialPlayer?.player?.attributes) {
      return { ...(initialPlayer.player.attributes as unknown as Record<string, number>) };
    }
    return calculatePlayerAttributes(78, 'ST', 'Starting') as unknown as Record<string, number>;
  });
  const [formError, setFormError] = useState<string | null>(null);

  const recalcDynamicValuation = (overrides?: {
    ovr?: number;
    pot?: number;
    age?: number;
    role?: string;
    contract?: number;
    pos?: string;
    recentAvg?: number;
    lgCode?: string;
    clubName?: string;
  }) => {
    const ovr = overrides?.ovr ?? formOvr;
    const pot = Math.max(ovr, overrides?.pot ?? formPot);
    const age = overrides?.age ?? formAge;
    const role = overrides?.role ?? formRole;
    const contract = overrides?.contract ?? formContract;
    const pos = overrides?.pos ?? formPos;
    const recentAvg = overrides?.recentAvg ?? formRecentAvg;
    const lgCode = overrides?.lgCode ?? formLeague;
    const clubName = overrides?.clubName ?? formClub;
    const clubRep = database.leagues[lgCode]?.clubs[clubName]?.reputation ?? 3.5;
    const ratings = buildRatingsForFormAvg(recentAvg);
    const mv = marketValue(ovr, pot, age, role, {
      contractYearsRemaining: contract,
      recentRatings: ratings,
      position: pos,
    });
    const w = calculateWeeklyWage(ovr, role, age, clubRep, getLeagueWealthTier(lgCode));
    const rc = calculateReleaseClause(mv, role, ovr, 1);
    setFormValue(mv);
    setFormWage(w);
    setFormClause(rc ?? 0);
  };

  // Collect all players across all leagues & clubs
  const allRows: Array<{
    lgCode: string;
    clubName: string;
    clubColors: { primary: string; secondary: string };
    player: CustomPlayerTemplate;
  }> = [];

  for (const [lgCode, lg] of Object.entries(database.leagues || {})) {
    for (const [cname, club] of Object.entries(lg.clubs || {})) {
      for (const p of club.players || []) {
        allRows.push({
          lgCode,
          clubName: cname,
          clubColors: club.colors,
          player: p,
        });
      }
    }
  }

  const filtered = allRows.filter((row) => {
    const normNat = normalizeNationality(row.player.nationality, row.lgCode, row.player.id || row.player.name);
    if (leagueFilter !== 'ALL' && row.lgCode !== leagueFilter) return false;
    if (clubFilter !== 'ALL' && row.clubName !== clubFilter) return false;
    if (posFilter !== 'ALL' && row.player.position !== posFilter) return false;
    if (natFilter !== 'ALL' && normNat !== natFilter) return false;
    const q = search.toLowerCase();
    return (
      row.player.name.toLowerCase().includes(q) ||
      row.clubName.toLowerCase().includes(q) ||
      normNat.toLowerCase().includes(q)
    );
  });

  const availableClubsInSelectedLeague = formLeague
    ? Object.keys(database.leagues[formLeague]?.clubs || {})
    : [];

  const handleOpenCreate = () => {
    const firstLg = Object.keys(database.leagues)[0] || '';
    const firstClub = Object.keys(database.leagues[firstLg]?.clubs || {})[0] || '';
    setEditingPlayerId(null);
    setOrigClubName(null);
    setFormName('');
    setFormLeague(firstLg);
    setFormClub(firstClub);
    setFormPos('ST');
    setFormBackupPos('LW');
    setFormBackupSkill(68);
    setFormTrainedPos('');
    setFormTrainedSkill(45);
    setFormNat('England');
    setFormRole('Starting');
    setFormAge(23);
    setFormHeight(182);
    setFormFoot('Right');
    setFormOvr(78);
    setFormPot(84);
    const defaultVal = marketValue(78, 84, 23, 'Starting', {
      contractYearsRemaining: 3,
      recentRatings: [],
      position: 'ST',
    });
    setFormValue(defaultVal);
    setFormContract(3);
    setFormRecentAvg(6.75);
    setAutoSyncDynamic(true);
    const clubRep = database.leagues[firstLg]?.clubs[firstClub]?.reputation ?? 3.5;
    setFormWage(calculateWeeklyWage(78, 'Starting', 23, clubRep, getLeagueWealthTier(firstLg)));
    setFormClause(calculateReleaseClause(defaultVal, 'Starting', 78, 1) ?? 0);
    setFormTraits(['Clinical Finisher']);
    setFormAttrs(calculatePlayerAttributes(78, 'ST', 'Starting') as unknown as Record<string, number>);
    setFormError(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (lgCode: string, clubName: string, p: CustomPlayerTemplate) => {
    setEditingPlayerId(p.id);
    setOrigClubName(clubName);
    setFormName(p.name);
    setFormLeague(lgCode);
    setFormClub(clubName);
    setFormPos(p.position);
    setFormBackupPos(p.backup_position ?? '');
    setFormBackupSkill(p.backup_skill ?? 65);
    setFormTrainedPos(p.club_trained_position ?? '');
    setFormTrainedSkill(p.club_trained_skill ?? 45);
    setFormNat(normalizeNationality(p.nationality, lgCode, p.id || p.name));
    setFormRole(p.squad_role);
    setFormAge(p.age);
    setFormHeight(p.height_cm || 182);
    setFormFoot(p.preferred_foot || 'Right');
    setFormOvr(p.overall);
    setFormPot(p.potential);
    setFormValue(p.market_value);
    setFormContract(p.contract_years_remaining);
    setFormRecentAvg(meanRating(p.recent_ratings));
    setAutoSyncDynamic(false);
    const clubRep = database.leagues[lgCode]?.clubs[clubName]?.reputation ?? 3.5;
    setFormWage(
      p.weekly_wage ??
        calculateWeeklyWage(p.overall, p.squad_role, p.age, clubRep, getLeagueWealthTier(lgCode))
    );
    setFormClause(p.release_clause ?? 0);
    setFormTraits(p.traits || []);
    setFormAttrs(
      p.attributes
        ? { ...(p.attributes as unknown as Record<string, number>) }
        : (calculatePlayerAttributes(p.overall, p.position, p.squad_role) as unknown as Record<string, number>)
    );
    setFormError(null);
    setModalOpen(true);
  };

  const handleAutoBalanceAttrs = () => {
    const fresh = calculatePlayerAttributes(formOvr, formPos, formRole);
    setFormAttrs(fresh as unknown as Record<string, number>);
  };

  const handleTraitToggle = (trait: string) => {
    setFormTraits((prev) =>
      prev.includes(trait) ? prev.filter((t) => t !== trait) : [...prev, trait]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = formName.trim();
    if (!cleanName) {
      setFormError('Player name is required.');
      return;
    }
    if (!formLeague || !formClub) {
      setFormError('Please assign this player to a valid League and Club.');
      return;
    }

    const playerId = editingPlayerId || `CUSTOM_P_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const customPlayer: CustomPlayerTemplate = {
      id: playerId,
      name: cleanName,
      shortName: cleanName.split(' ').pop(),
      nationality: formNat,
      position: formPos,
      backup_position: formBackupPos ? formBackupPos : null,
      backup_skill: formBackupPos ? Math.max(0, Math.min(100, Number(formBackupSkill) || 65)) : 0,
      club_trained_position: formTrainedPos ? formTrainedPos : null,
      club_trained_skill: formTrainedPos ? Math.max(0, Math.min(100, Number(formTrainedSkill) || 45)) : 0,
      squad_role: formRole,
      overall: formOvr,
      potential: Math.max(formOvr, formPot),
      age: formAge,
      height_cm: formHeight,
      preferred_foot: formFoot,
      contract_years_remaining: Math.max(1, Math.min(7, Number(formContract) || 3)),
      weekly_wage: Math.max(1, Number(formWage) || 10),
      release_clause: formClause > 0 ? Number(formClause) : null,
      market_value: formValue,
      recent_ratings: buildRatingsForFormAvg(formRecentAvg),
      traits: formTraits,
      attributes: formAttrs as unknown as PlayerAttributes,
    };

    onSavePlayer(formLeague, formClub, customPlayer, origClubName || undefined);
    setModalOpen(false);
    onClearInitialPlayer?.();
  };

  return (
    <div className="p-6 space-y-6">
      {/* Search and Filters Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          {/* League Filter */}
          <select
            value={leagueFilter}
            onChange={(e) => {
              setLeagueFilter(e.target.value);
              setClubFilter('ALL');
            }}
            className="rounded-md border border-white/10 bg-[#121824] px-3 py-1.5 text-xs font-semibold text-slate-100 focus:border-amber-400 focus:outline-none"
          >
            <option value="ALL">All Leagues</option>
            {Object.values(database.leagues || {}).map((lg) => (
              <option key={lg.code} value={lg.code}>
                {lg.name} ({lg.code})
              </option>
            ))}
          </select>

          {/* Position Filter */}
          <select
            value={posFilter}
            onChange={(e) => setPosFilter(e.target.value)}
            className="rounded-md border border-white/10 bg-[#121824] px-3 py-1.5 text-xs font-semibold text-slate-100 focus:border-amber-400 focus:outline-none"
          >
            <option value="ALL">All Positions</option>
            {POSITIONS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          {/* Nation Filter */}
          <select
            value={natFilter}
            onChange={(e) => setNatFilter(e.target.value)}
            className="rounded-md border border-white/10 bg-[#121824] px-3 py-1.5 text-xs font-semibold text-slate-100 focus:border-amber-400 focus:outline-none"
          >
            <option value="ALL">All Nations</option>
            {NATIONALITIES.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>

          {/* Search Bar */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search by player or club..."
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
          <span>Create Custom Player</span>
        </button>
      </div>

      {/* Players Master Table */}
      <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#111726]">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-white/10 bg-[#141B2A] text-slate-400">
              <th className="px-3.5 py-2.5 font-medium">Player</th>
              <th className="px-3 py-2.5 font-medium">Club</th>
              <th className="px-2 py-2.5 font-medium">Pos</th>
              <th className="px-2 py-2.5 font-medium">Role</th>
              <th className="px-2 py-2.5 text-right font-medium">OVR</th>
              <th className="px-2 py-2.5 text-right font-medium">POT</th>
              <th className="px-2 py-2.5 text-right font-medium">Age</th>
              <th className="px-3 py-2.5 text-right font-medium">Value</th>
              <th className="px-3 py-2.5 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-12 text-center text-slate-500">
                  No players found matching current filters.
                </td>
              </tr>
            ) : (
              filtered.slice(0, 150).map(({ lgCode, clubName, clubColors, player }) => (
                <tr key={player.id} className="hover:bg-white/[0.03] transition-colors">
                  <td className="px-3.5 py-2.5">
                    <div className="font-semibold text-slate-100">{player.name}</div>
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <NationFlag nation={player.nationality} leagueHint={lgCode} size="xs" />
                      <span>
                        {normalizeNationality(player.nationality, lgCode, player.id || player.name)} ·{' '}
                        {player.height_cm}cm · {player.preferred_foot} foot
                      </span>
                    </div>
                  </td>

                  <td className="px-3 py-2.5 text-slate-300">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="h-2.5 w-2.5 rounded-sm border border-white/20 shrink-0"
                        style={{ backgroundColor: clubColors.primary }}
                      />
                      <span className="truncate max-w-[140px]">{clubName}</span>
                      <span className="text-slate-500 text-[10px]">({lgCode})</span>
                    </div>
                  </td>

                  <td className="px-2 py-2.5 font-mono font-bold text-amber-400">
                    {player.position}
                  </td>

                  <td className="px-2 py-2.5 text-slate-300">
                    <span className="rounded bg-white/[0.05] px-1.5 py-0.5 text-[10.5px]">
                      {player.squad_role}
                    </span>
                  </td>

                  <td className="px-2 py-2.5 text-right font-mono font-bold text-emerald-400 tabular-nums">
                    {player.overall}
                  </td>

                  <td className="px-2 py-2.5 text-right font-mono text-slate-400 tabular-nums">
                    {player.potential}
                  </td>

                  <td className="px-2 py-2.5 text-right font-mono text-slate-300 tabular-nums">
                    {player.age}
                  </td>

                  <td className="px-3 py-2.5 text-right font-mono text-slate-200 tabular-nums">
                    {(() => {
                      const bd = getMarketValuationBreakdownFromParts(
                        player.overall,
                        player.potential,
                        player.age,
                        player.squad_role,
                        {
                          contractYearsRemaining: player.contract_years_remaining,
                          recentRatings: player.recent_ratings,
                          position: player.position,
                        }
                      );
                      const isExp = bd.contractYears <= 1;
                      const isHot = bd.formMultiplier >= 1.08;
                      const isCold = bd.formMultiplier <= 0.92;
                      const isLock = bd.contractYears >= 4;
                      return (
                        <div>
                          <div>{formatMarketValue(player.market_value)}</div>
                          <div className="text-[10px] text-slate-500">
                            ${player.weekly_wage ?? calculateWeeklyWage(player.overall, player.squad_role, player.age)}K/wk · {player.contract_years_remaining}y
                          </div>
                          {isExp ? (
                            <div className="inline-flex items-center gap-0.5 text-[9px] font-semibold text-amber-300">
                              <Tag className="h-2.5 w-2.5" />
                              <span>Exp -42%</span>
                            </div>
                          ) : isHot ? (
                            <div className="inline-flex items-center gap-0.5 text-[9px] font-semibold text-emerald-400">
                              <TrendingUp className="h-2.5 w-2.5" />
                              <span>Form +{Math.round((bd.formMultiplier - 1) * 100)}%</span>
                            </div>
                          ) : isCold ? (
                            <div className="inline-flex items-center gap-0.5 text-[9px] font-semibold text-rose-400">
                              <TrendingDown className="h-2.5 w-2.5" />
                              <span>Dip {Math.round((bd.formMultiplier - 1) * 100)}%</span>
                            </div>
                          ) : isLock ? (
                            <div className="inline-flex items-center gap-0.5 text-[9px] font-semibold text-sky-400">
                              <Lock className="h-2.5 w-2.5" />
                              <span>{bd.contractYears}y +{Math.round((bd.contractMultiplier - 1) * 100)}%</span>
                            </div>
                          ) : null}
                        </div>
                      );
                    })()}
                  </td>

                  <td className="px-3 py-2.5 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(lgCode, clubName, player)}
                        className="rounded p-1 text-slate-400 hover:text-white hover:bg-white/10"
                        title="Edit Player"
                      >
                        <Edit2 className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (confirm(`Delete ${player.name} from ${clubName}?`)) {
                            onDeletePlayer(lgCode, clubName, player.id);
                          }
                        }}
                        className="rounded p-1 text-slate-400 hover:text-red-300 hover:bg-red-500/20"
                        title="Delete Player"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Modal: Create / Edit Custom Player */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-xl border border-white/15 bg-[#121824] p-6 shadow-2xl my-8 max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-white/10 pb-3 shrink-0">
              <div>
                <h3 className="font-display text-base font-bold text-slate-100">
                  {editingPlayerId ? `Edit Player: ${formName}` : 'Create Custom Player'}
                </h3>
                <p className="text-xs text-slate-400">
                  Configure biological data, potential curve, positional role, and full attribute array.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                &times;
              </button>
            </div>

            {formError && (
              <div className="mt-3 rounded bg-red-500/20 border border-red-500/30 px-3 py-2 text-xs text-red-200 shrink-0">
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="scroll-surface mt-4 flex-1 overflow-y-auto pr-1 space-y-4 text-xs">
              {/* Bio & Club */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-medium text-slate-300">Player Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Leo Sterling"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    className="mt-1 w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-300">Native Position</label>
                  <select
                    value={formPos}
                    onChange={(e) => {
                      setFormPos(e.target.value);
                      if (e.target.value === 'GK') {
                        setFormBackupPos('');
                        setFormTrainedPos('');
                      }
                      const fresh = calculatePlayerAttributes(formOvr, e.target.value, formRole);
                      setFormAttrs(fresh as unknown as Record<string, number>);
                    }}
                    className="mt-1 w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                  >
                    {POSITIONS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* 3-Position Instincts: Backup & Club-Trained */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-lg border border-white/10 bg-[#0B0F17] p-3">
                <div>
                  <label className="block text-slate-400 text-[11px]">Backup Pos</label>
                  <select
                    value={formBackupPos}
                    disabled={formPos === 'GK'}
                    onChange={(e) => setFormBackupPos(e.target.value)}
                    className="mt-1 w-full rounded border border-white/10 bg-[#121824] px-2 py-1.5 text-xs text-slate-100 disabled:opacity-50"
                  >
                    <option value="">None</option>
                    {POSITIONS.filter((p) => p !== 'GK' && p !== formPos).map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 text-[11px]">Backup Skill (0–100)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    disabled={!formBackupPos || formPos === 'GK'}
                    value={formBackupSkill}
                    onChange={(e) => setFormBackupSkill(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
                    className="mt-1 w-full rounded border border-white/10 bg-[#121824] px-2 py-1.5 font-mono text-xs text-slate-100 disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 text-[11px]">Club-Trained Pos</label>
                  <select
                    value={formTrainedPos}
                    disabled={formPos === 'GK'}
                    onChange={(e) => setFormTrainedPos(e.target.value)}
                    className="mt-1 w-full rounded border border-white/10 bg-[#121824] px-2 py-1.5 text-xs text-slate-100 disabled:opacity-50"
                  >
                    <option value="">None</option>
                    {POSITIONS.filter((p) => p !== 'GK' && p !== formPos).map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 text-[11px]">Trained Skill (0–100)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    disabled={!formTrainedPos || formPos === 'GK'}
                    value={formTrainedSkill}
                    onChange={(e) => setFormTrainedSkill(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
                    className="mt-1 w-full rounded border border-white/10 bg-[#121824] px-2 py-1.5 font-mono text-xs text-slate-100 disabled:opacity-50"
                  />
                </div>
              </div>

              {/* Club Assignment */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-300">League</label>
                  <select
                    value={formLeague}
                    onChange={(e) => {
                      setFormLeague(e.target.value);
                      const clubsInLg = Object.keys(database.leagues[e.target.value]?.clubs || {});
                      setFormClub(clubsInLg[0] || '');
                    }}
                    className="mt-1 w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                  >
                    {Object.values(database.leagues || {}).map((lg) => (
                      <option key={lg.code} value={lg.code}>
                        {lg.name} ({lg.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-slate-300">Club</label>
                  <select
                    value={formClub}
                    onChange={(e) => setFormClub(e.target.value)}
                    className="mt-1 w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                  >
                    {availableClubsInSelectedLeague.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Age, Nationality, Height, Foot, Role */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div>
                  <label className="block text-slate-300">Age ({formAge}yo)</label>
                  <input
                    type="number"
                    min={16}
                    max={42}
                    value={formAge}
                    onChange={(e) => setFormAge(Number(e.target.value) || 20)}
                    className="mt-1 w-full rounded border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-300">Height ({formHeight}cm)</label>
                  <input
                    type="number"
                    min={160}
                    max={206}
                    value={formHeight}
                    onChange={(e) => setFormHeight(Number(e.target.value) || 180)}
                    className="mt-1 w-full rounded border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="flex items-center gap-1.5 text-slate-300">
                    <span>Nation</span>
                    <NationFlag nation={formNat} size="xs" />
                  </label>
                  <select
                    value={formNat}
                    onChange={(e) => setFormNat(e.target.value)}
                    className="mt-1 w-full rounded border border-white/10 bg-[#0B0F17] px-2 py-1.5 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                  >
                    {NATIONALITIES.map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-300">Foot</label>
                  <select
                    value={formFoot}
                    onChange={(e) => setFormFoot(e.target.value)}
                    className="mt-1 w-full rounded border border-white/10 bg-[#0B0F17] px-2 py-1.5 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                  >
                    <option value="Right">Right</option>
                    <option value="Left">Left</option>
                    <option value="Both">Both</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-300">Role</label>
                  <select
                    value={formRole}
                    onChange={(e) => setFormRole(e.target.value)}
                    className="mt-1 w-full rounded border border-white/10 bg-[#0B0F17] px-2 py-1.5 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                  >
                    {SQUAD_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* OVR & Potential Sliders */}
              <div className="rounded-lg border border-white/10 bg-[#0B0F17] p-3 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-200">Overall Rating &amp; Potential</span>
                  <button
                    type="button"
                    onClick={handleAutoBalanceAttrs}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-400 hover:text-sky-300"
                  >
                    <Wand2 className="h-3 w-3" />
                    <span>Auto-balance attributes from OVR</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <div className="flex justify-between text-[11px]">
                      <span className="text-slate-400">Current Ability (OVR)</span>
                      <span className="font-mono font-bold text-emerald-400">{formOvr}</span>
                    </div>
                    <input
                      type="range"
                      min={40}
                      max={99}
                      value={formOvr}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        const nextPot = Math.max(formPot, v);
                        setFormOvr(v);
                        if (formPot < v) setFormPot(v);
                        if (autoSyncDynamic) recalcDynamicValuation({ ovr: v, pot: nextPot });
                      }}
                      className="mt-1 w-full accent-emerald-400 cursor-pointer"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px]">
                      <span className="text-slate-400">Potential Ceiling (POT)</span>
                      <span className="font-mono font-bold text-amber-400">{formPot}</span>
                    </div>
                    <input
                      type="range"
                      min={40}
                      max={99}
                      value={formPot}
                      onChange={(e) => {
                        const v = Math.max(formOvr, Number(e.target.value));
                        setFormPot(v);
                        if (autoSyncDynamic) recalcDynamicValuation({ pot: v });
                      }}
                      className="mt-1 w-full accent-amber-400 cursor-pointer"
                    />
                  </div>
                </div>
              </div>

              {/* Contract, Wage & Dynamic Valuation */}
              {(() => {
                const previewBd = getMarketValuationBreakdownFromParts(
                  formOvr,
                  Math.max(formOvr, formPot),
                  formAge,
                  formRole,
                  {
                    contractYearsRemaining: formContract,
                    recentRatings: buildRatingsForFormAvg(formRecentAvg),
                    position: formPos,
                  }
                );
                return (
                  <div className="rounded-lg border border-white/10 bg-[#0B0F17] p-3 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-slate-200">Contract &amp; Dynamic Valuation</span>
                      <div className="flex items-center gap-3">
                        <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-400 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={autoSyncDynamic}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setAutoSyncDynamic(checked);
                              if (checked) recalcDynamicValuation();
                            }}
                            className="rounded accent-sky-400 cursor-pointer"
                          />
                          <span>Auto-sync on change</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => recalcDynamicValuation()}
                          className="inline-flex items-center gap-1 rounded border border-sky-500/30 bg-sky-500/10 px-2 py-1 text-[11px] font-medium text-sky-300 hover:bg-sky-500/20"
                        >
                          <Wand2 className="h-3 w-3" />
                          <span>Recalc Dynamic Value, Wage &amp; Clause</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-slate-400 text-[11px]">Contract (Yrs)</label>
                        <input
                          type="number"
                          min={1}
                          max={7}
                          value={formContract}
                          onChange={(e) => {
                            const nextYrs = Math.max(1, Math.min(7, Number(e.target.value) || 1));
                            setFormContract(nextYrs);
                            if (autoSyncDynamic) recalcDynamicValuation({ contract: nextYrs });
                          }}
                          className="mt-1 w-full rounded border border-white/10 bg-[#121824] px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-400 text-[11px]">Weekly Wage ($K)</label>
                        <input
                          type="number"
                          min={1}
                          step={5}
                          value={formWage}
                          onChange={(e) => setFormWage(Math.max(1, Number(e.target.value) || 1))}
                          className="mt-1 w-full rounded border border-white/10 bg-[#121824] px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-400 text-[11px]">Release Clause ($M, 0=None)</label>
                        <input
                          type="number"
                          min={0}
                          step={1}
                          value={formClause}
                          onChange={(e) => setFormClause(Math.max(0, Number(e.target.value) || 0))}
                          className="mt-1 w-full rounded border border-white/10 bg-[#121824] px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-400 text-[11px]">Market Value ($M)</label>
                        <input
                          type="number"
                          min={0.5}
                          step={0.5}
                          value={Math.round((formValue / 1_000_000) * 10) / 10}
                          onChange={(e) => setFormValue(Math.max(500_000, Math.round((Number(e.target.value) || 1) * 1_000_000)))}
                          className="mt-1 w-full rounded border border-white/10 bg-[#121824] px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* Recent 10-Game Form & Live Dynamic Breakdown */}
                    <div className="rounded border border-white/10 bg-[#121824] p-2.5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="text-slate-300 font-medium">
                          Recent 10-Game Form Preset:{' '}
                          <span className="font-mono font-bold text-amber-300">
                            {Math.abs(formRecentAvg - 6.75) < 0.08 ? 'Baseline (Neutral)' : `${formRecentAvg.toFixed(2)} avg`}
                          </span>
                        </span>
                        <div className="flex flex-wrap items-center gap-1">
                          {[
                            { label: 'Slump (5.9)', avg: 5.9 },
                            { label: 'Baseline', avg: 6.75 },
                            { label: 'Hot (7.7)', avg: 7.7 },
                            { label: 'Red-Hot (8.3)', avg: 8.3 },
                          ].map((preset) => {
                            const active = Math.abs(formRecentAvg - preset.avg) < 0.08;
                            return (
                              <button
                                key={preset.label}
                                type="button"
                                onClick={() => {
                                  setFormRecentAvg(preset.avg);
                                  recalcDynamicValuation({ recentAvg: preset.avg });
                                }}
                                className={`rounded px-2 py-0.5 text-[10px] font-mono transition-colors ${
                                  active
                                    ? 'bg-amber-400 text-[#0B0F17] font-semibold'
                                    : 'bg-white/[0.06] text-slate-300 hover:bg-white/10'
                                }`}
                              >
                                {preset.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-400">
                        <span>
                          Base {formatMarketValue(previewBd.baseValue)} → Dynamic{' '}
                          <span className="font-bold text-slate-100">{formatMarketValue(previewBd.finalValue)}</span>
                        </span>
                        <span>
                          Form {formatMultiplierPct(previewBd.formMultiplier)} · Contract{' '}
                          {formatMultiplierPct(previewBd.contractMultiplier)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Traits Multi-selector */}
              <div className="rounded-lg border border-white/10 bg-[#0B0F17] p-3">
                <span className="font-semibold text-slate-200 block mb-2">Player Traits</span>
                <div className="flex flex-wrap gap-1.5">
                  {(formPos === 'GK' ? GK_TRAITS : OUTFIELD_TRAITS).map((trait) => {
                    const active = formTraits.includes(trait);
                    return (
                      <button
                        key={trait}
                        type="button"
                        onClick={() => handleTraitToggle(trait)}
                        className={`rounded px-2 py-1 text-[11px] font-medium transition-colors ${
                          active
                            ? 'bg-amber-400 text-[#0B0F17] font-semibold'
                            : 'bg-white/[0.06] text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        {trait}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Detailed Individual Attributes */}
              <div className="rounded-lg border border-white/10 bg-[#0B0F17] p-3 space-y-4">
                <span className="font-semibold text-slate-200 block">Attribute Matrix (20-99)</span>
                {ATTRIBUTE_GROUPS.map((grp) => (
                  <div key={grp.title}>
                    <div className="font-semibold text-[11px] text-amber-400 mb-1.5">
                      {grp.title}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {grp.keys.map(({ key, label }) => {
                        const val = formAttrs[key] ?? formOvr;
                        return (
                          <div
                            key={key}
                            className="flex items-center justify-between rounded bg-[#121824] px-2 py-1"
                          >
                            <span className="text-slate-400 text-[11px] truncate max-w-[85px]">
                              {label}
                            </span>
                            <input
                              type="number"
                              min={20}
                              max={99}
                              value={val}
                              onChange={(e) => {
                                const v = Math.max(20, Math.min(99, Number(e.target.value) || 20));
                                setFormAttrs((prev) => ({ ...prev, [key]: v }));
                              }}
                              className="w-11 rounded border border-white/10 bg-[#0B0F17] px-1 py-0.5 text-right font-mono text-xs font-bold text-slate-200 focus:border-amber-400 focus:outline-none"
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-white/10 pt-4 shrink-0">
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
                  {editingPlayerId ? 'Save Player' : 'Create Player'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
