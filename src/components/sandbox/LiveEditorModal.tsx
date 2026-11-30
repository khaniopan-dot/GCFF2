import { useState } from 'react';
import { Edit3, PlusCircle, RefreshCw, UserPlus, X } from 'lucide-react';
import type { BoardCulture, Club, Player, PlayerAttributes, StateFile } from '../../types/gcff';
import {
  ALL_32_NATION_NAMES,
  FORMATIONS,
  STYLE_FORMS,
  deriveManagerTacticalDNA,
  getLeagueTier,
  getLeagueWealthTier,
  normalizeNationality,
} from '../../engine/constants';
import {
  blankCareerInternationalStats,
  blankCareerStats,
  blankSeasonInternationalStats,
  blankSeasonStats,
  calculateReleaseClause,
  calculateSquadWageBill,
  calculateWeeklyWage,
  createInitialClubFinances,
  marketValue,
} from '../../engine/generator';
import {
  BOARD_CULTURES,
  BOARD_CULTURE_LABELS,
  ensureClubFacilitiesAndStaff,
  stadiumTierFromCapacity,
  syncAcademyRating,
} from '../../engine/facilities';
import { NationFlag } from '../common/NationFlag';

interface LiveEditorModalProps {
  open: boolean;
  state: StateFile;
  onClose: () => void;
  onSaveState: (newState: StateFile) => void;
  onNotify: (msg: string) => void;
}

export function LiveEditorModal({
  open,
  state,
  onClose,
  onSaveState,
  onNotify,
}: LiveEditorModalProps) {
  const [activeTab, setActiveTab] = useState<'editPlayer' | 'transferPlayer' | 'createPlayer' | 'editClub'>('editPlayer');

  // Search & Selection State
  const [playerSearch, setPlayerSearch] = useState('');
  const [sidebarTierFilter, setSidebarTierFilter] = useState<'ALL' | '1' | '2'>('ALL');
  const [selectedPlayerKey, setSelectedPlayerKey] = useState<string | null>(null); // "ClubName::PlayerName"

  // Edit Player Form State
  const [editName, setEditName] = useState('');
  const [editPos, setEditPos] = useState('CM');
  const [editOvr, setEditOvr] = useState(75);
  const [editAge, setEditAge] = useState(24);
  const [editNat, setEditNat] = useState('England');
  const [editIntlRetired, setEditIntlRetired] = useState(false);
  const [editPace, setEditPace] = useState(75);
  const [editAcc, setEditAcc] = useState(75);
  const [editStam, setEditStam] = useState(75);
  const [editDrib, setEditDrib] = useState(75);
  const [editPass, setEditPass] = useState(75);
  const [editFin, setEditFin] = useState(75);
  const [editTack, setEditTack] = useState(75);
  const [editGk, setEditGk] = useState(30);
  const [editVal, setEditVal] = useState(10000000);
  const [editContract, setEditContract] = useState(3);
  const [editWage, setEditWage] = useState(50);
  const [editClause, setEditClause] = useState(0);

  // Transfer Player State
  const [transferTargetClub, setTransferTargetClub] = useState('');

  // Create Player Form State
  const [newClubName, setNewClubName] = useState('');
  const [newName, setNewName] = useState('');
  const [newPos, setNewPos] = useState('ST');
  const [newOvr, setNewOvr] = useState(78);
  const [newAge, setNewAge] = useState(21);
  const [newNat, setNewNat] = useState('England');
  const [newPace, setNewPace] = useState(82);
  const [newAcc, setNewAcc] = useState(82);
  const [newStam, setNewStam] = useState(78);
  const [newDrib, setNewDrib] = useState(78);
  const [newPass, setNewPass] = useState(75);
  const [newFin, setNewFin] = useState(80);
  const [newTack, setNewTack] = useState(40);
  const [newGk, setNewGk] = useState(30);

  // Edit Club State
  const [selectedClubName, setSelectedClubName] = useState('');
  const [editClubRep, setEditClubRep] = useState(3.5);
  const [editMorale, setEditMorale] = useState(75);
  const [editAcademyRating, setEditAcademyRating] = useState(0.7);
  const [editScoutingRating, setEditScoutingRating] = useState(70);
  const [editTrainingRating, setEditTrainingRating] = useState(70);
  const [editMedicalRating, setEditMedicalRating] = useState(70);
  const [editStadiumTier, setEditStadiumTier] = useState(3);
  const [editBoardCulture, setEditBoardCulture] = useState<BoardCulture>('BALANCED_AMBITION');
  const [editStyle, setEditStyle] = useState('Balanced');
  const [editInFormation, setEditInFormation] = useState('4-3-3');
  const [editOutFormation, setEditOutFormation] = useState('4-4-2');
  const [editAdaptability, setEditAdaptability] = useState(12);
  const [editBalance, setEditBalance] = useState(120);
  const [editTransferBudget, setEditTransferBudget] = useState(60);
  const [editWageBudget, setEditWageBudget] = useState(1400);

  if (!open) return null;

  // Gather all players & clubs across leagues
  const allClubs: Array<{ leagueCode: string; clubName: string; club: Club }> = [];
  const allPlayers: Array<{ leagueCode: string; clubName: string; player: Player }> = [];

  for (const [lgCode, lgInfo] of Object.entries(state.players || {})) {
    for (const [cname, c] of Object.entries(lgInfo.clubs || {})) {
      allClubs.push({ leagueCode: lgCode, clubName: cname, club: c });
      for (const p of c.players || []) {
        allPlayers.push({ leagueCode: lgCode, clubName: cname, player: p });
      }
    }
  }

  const q = playerSearch.trim().toLowerCase();
  const filteredClubs = allClubs.filter(({ leagueCode, clubName }) => {
    const tier = getLeagueTier(leagueCode, state.players?.[leagueCode]);
    if (sidebarTierFilter !== 'ALL' && String(tier) !== sidebarTierFilter) return false;
    if (!q) return true;
    return clubName.toLowerCase().includes(q) || leagueCode.toLowerCase().includes(q);
  });

  const filteredPlayers = allPlayers.filter(({ leagueCode, clubName, player }) => {
    const tier = getLeagueTier(leagueCode, state.players?.[leagueCode]);
    if (sidebarTierFilter !== 'ALL' && String(tier) !== sidebarTierFilter) return false;
    if (!q) return true;
    return (
      player.name.toLowerCase().includes(q) ||
      clubName.toLowerCase().includes(q) ||
      leagueCode.toLowerCase().includes(q)
    );
  });

  const handleSelectPlayerForEdit = (clubName: string, p: Player, lgCode?: string) => {
    setSelectedPlayerKey(`${clubName}::${p.name}`);
    setEditName(p.name);
    setEditPos(p.position || 'CM');
    setEditOvr(p.overall || 75);
    setEditAge(p.age || 24);
    setEditNat(normalizeNationality(p.nationality, lgCode, p.id || p.name));
    setEditIntlRetired(Boolean(p.internationalRetired));
    setEditPace(p.attributes?.Pace ?? 75);
    setEditAcc(p.attributes?.Acceleration ?? 75);
    setEditStam(p.attributes?.Stamina ?? 75);
    setEditDrib(p.attributes?.Dribbling ?? 75);
    setEditPass(p.attributes?.Passing ?? 75);
    setEditFin(p.attributes?.Finishing ?? 75);
    setEditTack(p.attributes?.Tackling ?? 75);
    setEditGk(p.attributes?.Goalkeeping ?? 30);
    setEditVal(p.market_value || 10000000);
    setEditContract(p.contract_years_remaining ?? 3);
    const wealth = lgCode ? getLeagueWealthTier(lgCode, state.players?.[lgCode]) : 1.05;
    setEditWage(p.weekly_wage ?? calculateWeeklyWage(p.overall || 75, p.squad_role || 'Starting', p.age || 24, 3.5, wealth));
    setEditClause(p.release_clause ?? 0);
    setTransferTargetClub(clubName);
  };

  const handleSelectClubForEdit = (cname: string, c: Club, lgCode?: string) => {
    const tier = lgCode ? getLeagueTier(lgCode, state.players?.[lgCode]) : 1;
    const isTier2 = tier === 2;
    const acad100 = c.facilities?.academy ?? Math.round((c.academy_rating ?? 0.7) * 100);
    setSelectedClubName(cname);
    setEditClubRep(c.reputation || 3.5);
    setEditMorale(Math.round(c.morale ?? 75));
    setEditAcademyRating(Math.max(0.2, Math.min(1.0, acad100 / 100)));
    setEditScoutingRating(c.facilities?.scouting ?? acad100);
    setEditTrainingRating(c.facilities?.training_complex ?? acad100);
    setEditMedicalRating(c.facilities?.medical_center ?? acad100);
    setEditStadiumTier(
      c.facilities?.stadium_tier ?? stadiumTierFromCapacity(c.stadium?.capacity || 35000, isTier2)
    );
    setEditBoardCulture(c.board?.culture ?? 'BALANCED_AMBITION');
    setEditStyle(c.playing_style || 'Balanced');
    setEditInFormation(c.in_possession_formation || '4-3-3');
    setEditOutFormation(c.out_of_possession_formation || '4-4-2');
    setEditAdaptability(c.manager?.adaptability ?? 12);
    const fin =
      c.finances ||
      createInitialClubFinances(
        c.reputation || 3.5,
        c.stadium?.capacity || 40000,
        c.academy_rating ?? 0.7,
        c.players || [],
        lgCode,
        lgCode ? getLeagueTier(lgCode, state.players?.[lgCode]) : undefined
      );
    setEditBalance(Math.round(fin.balance * 10) / 10);
    setEditTransferBudget(Math.round(fin.transfer_budget * 10) / 10);
    setEditWageBudget(Math.round(fin.wage_budget));
  };

  const buildAttributes = (pace: number, acc: number, stam: number, drib: number, pass: number, fin: number, tack: number, gk: number): PlayerAttributes => ({
    Finishing: fin,
    Longshots: Math.round(fin * 0.9),
    Dribbling: drib,
    Technique: Math.round(drib * 0.95),
    Flair: 70,
    Composure: 75,
    Aggression: 70,
    Tackling: tack,
    Pace: pace,
    Acceleration: acc,
    Stamina: stam,
    Goalkeeping: gk,
    Punching_Tendency: 50,
    Rushing_Out_Tendency: 50,
    Jumping_Reach: 70,
    Heading: 70,
    Vision: pass,
    Crossing: Math.round(pass * 0.9),
    Passing: pass,
    Tempo: 70,
  });

  // 1. Save Player Edits
  const handleSavePlayerEdits = () => {
    if (!selectedPlayerKey) return;
    const [origClubName, origPlayerName] = selectedPlayerKey.split('::');

    const newState: StateFile = JSON.parse(JSON.stringify(state));
    let updated = false;

    for (const [lgCode, lgInfo] of Object.entries(newState.players || {})) {
      const wTier = getLeagueWealthTier(lgCode, lgInfo);
      for (const [cname, c] of Object.entries(lgInfo.clubs || {})) {
        if (cname === origClubName) {
          const idx = c.players.findIndex((p) => p.name === origPlayerName);
          if (idx !== -1) {
            c.players[idx] = {
              ...c.players[idx],
              name: editName.trim() || origPlayerName,
              position: editPos,
              overall: Number(editOvr),
              age: Number(editAge),
              nationality: editNat.trim() || 'England',
              internationalRetired: editIntlRetired,
              internationalRetiredYear: editIntlRetired
                ? c.players[idx].internationalRetiredYear || state.meta.year
                : undefined,
              market_value: Number(editVal),
              contract_years_remaining: Math.max(1, Math.min(7, Number(editContract) || 3)),
              weekly_wage: Math.max(1, Number(editWage) || 10),
              release_clause: Number(editClause) > 0 ? Number(editClause) : null,
              attributes: buildAttributes(editPace, editAcc, editStam, editDrib, editPass, editFin, editTack, editGk),
            };
            if (c.finances) {
              c.finances.weekly_wage_bill = calculateSquadWageBill(c.players, wTier);
            }
            updated = true;
          }
        }
      }
    }

    if (updated) {
      onSaveState(newState);
      onNotify(`Successfully updated player profile for ${editName}`);
    } else {
      onNotify('Player not found in database.');
    }
  };

  // 2. Transfer Player to New Club
  const handleTransferPlayer = () => {
    if (!selectedPlayerKey || !transferTargetClub) return;
    const [origClubName, origPlayerName] = selectedPlayerKey.split('::');
    if (origClubName === transferTargetClub) {
      onNotify('Player is already at this club.');
      return;
    }

    const newState: StateFile = JSON.parse(JSON.stringify(state));
    let movedPlayer: Player | null = null;

    // Remove from source club
    for (const [lgCode, lgInfo] of Object.entries(newState.players || {})) {
      const wTier = getLeagueWealthTier(lgCode, lgInfo);
      for (const [cname, c] of Object.entries(lgInfo.clubs || {})) {
        if (cname === origClubName) {
          const idx = c.players.findIndex((p) => p.name === origPlayerName);
          if (idx !== -1) {
            movedPlayer = c.players.splice(idx, 1)[0];
            if (c.finances) {
              c.finances.weekly_wage_bill = calculateSquadWageBill(c.players, wTier);
            }
          }
        }
      }
    }

    if (!movedPlayer) {
      onNotify('Player not found for transfer.');
      return;
    }

    // Add to target club
    let added = false;
    for (const [lgCode, lgInfo] of Object.entries(newState.players || {})) {
      const wTier = getLeagueWealthTier(lgCode, lgInfo);
      for (const [cname, c] of Object.entries(lgInfo.clubs || {})) {
        if (cname === transferTargetClub) {
          c.players.push(movedPlayer);
          if (c.finances) {
            c.finances.weekly_wage_bill = calculateSquadWageBill(c.players, wTier);
          }
          added = true;
        }
      }
    }

    if (added) {
      onSaveState(newState);
      onNotify(`Successfully transferred ${movedPlayer.name} from ${origClubName} to ${transferTargetClub}!`);
      setSelectedPlayerKey(`${transferTargetClub}::${movedPlayer.name}`);
    } else {
      onNotify('Target club not found.');
    }
  };

  // 3. Create New Custom Player
  const handleCreatePlayer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClubName || !newName.trim()) {
      onNotify('Please specify club and player name.');
      return;
    }

    const calcOvr = Number(newOvr);
    const calcPot = Math.min(99, calcOvr + 4);
    const calcAge = Number(newAge);
    const marketVal = marketValue(calcOvr, calcPot, calcAge, 'Squad');
    const newPlayer: Player = {
      id: `live_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: newName.trim(),
      nationality: newNat.trim() || 'England',
      position: newPos,
      squad_role: 'Squad',
      overall: calcOvr,
      potential: calcPot,
      age: calcAge,
      height_cm: 182,
      preferred_foot: 'Right',
      contract_years_remaining: 4,
      weekly_wage: calculateWeeklyWage(calcOvr, 'Squad', calcAge),
      release_clause: calculateReleaseClause(marketVal, 'Squad', calcOvr, 1),
      market_value: marketVal,
      attributes: buildAttributes(newPace, newAcc, newStam, newDrib, newPass, newFin, newTack, newGk),
      traits: [],
      career_stats: blankCareerStats(),
      season_stats: blankSeasonStats(),
      internationalRetired: false,
      seasonInternationalStats: blankSeasonInternationalStats(),
      internationalStats: blankCareerInternationalStats(),
    };

    const newState: StateFile = JSON.parse(JSON.stringify(state));
    let added = false;

    for (const [lgCode, lgInfo] of Object.entries(newState.players || {})) {
      for (const [cname, c] of Object.entries(lgInfo.clubs || {})) {
        if (cname === newClubName) {
          if (!c.players) c.players = [];
          newPlayer.weekly_wage = calculateWeeklyWage(
            newPlayer.overall,
            newPlayer.squad_role,
            newPlayer.age,
            c.reputation || 3.5,
            getLeagueWealthTier(lgCode, newState.players?.[lgCode])
          );
          c.players.push(newPlayer);
          if (c.finances) {
            c.finances.weekly_wage_bill = calculateSquadWageBill(
              c.players,
              getLeagueWealthTier(lgCode, newState.players?.[lgCode])
            );
          }
          added = true;
        }
      }
    }

    if (added) {
      onSaveState(newState);
      onNotify(`Created custom player ${newPlayer.name} and added to ${newClubName}!`);
      setNewName('');
    } else {
      onNotify('Target club not found in database.');
    }
  };

  // 4. Save Club Edits
  const handleSaveClubEdits = () => {
    if (!selectedClubName) return;
    const newState: StateFile = JSON.parse(JSON.stringify(state));
    let updated = false;

    for (const [lgCode, lgInfo] of Object.entries(newState.players || {})) {
      for (const [cname, c] of Object.entries(lgInfo.clubs || {})) {
        if (cname === selectedClubName) {
          const tier = getLeagueTier(lgCode, newState.players?.[lgCode]);
          c.reputation = Math.max(1.0, Math.min(5.0, Number(editClubRep) || 3.5));
          c.morale = Math.max(20, Math.min(100, Number(editMorale) || 75));
          ensureClubFacilitiesAndStaff(c, lgCode, tier, newState.meta?.year || 2026);
          const acadInt = Math.max(0, Math.min(100, Math.round((Number(editAcademyRating) || 0.7) * 100)));
          c.facilities = {
            academy: acadInt,
            scouting: Math.max(0, Math.min(100, Math.round(Number(editScoutingRating) || acadInt))),
            training_complex: Math.max(0, Math.min(100, Math.round(Number(editTrainingRating) || acadInt))),
            medical_center: Math.max(0, Math.min(100, Math.round(Number(editMedicalRating) || acadInt))),
            stadium_tier: Math.max(1, Math.min(5, Math.round(Number(editStadiumTier) || 3))),
          };
          syncAcademyRating(c);
          if (c.board) {
            c.board.culture = editBoardCulture;
          }
          c.playing_style = editStyle;
          c.in_possession_formation = editInFormation;
          c.out_of_possession_formation = editOutFormation;
          if (c.manager) {
            c.manager.adaptability = Math.max(1, Math.min(20, Math.round(editAdaptability)));
            c.manager.tactical_dna = deriveManagerTacticalDNA(
              editStyle,
              editInFormation || '4-3-3',
              c.manager.preferred_style
            );
          }
          const baseFin =
            c.finances ||
            createInitialClubFinances(
              c.reputation,
              c.stadium?.capacity || 40000,
              c.academy_rating,
              c.players || [],
              lgCode,
              tier
            );
          c.finances = {
            ...baseFin,
            balance: Number(editBalance) || 0,
            transfer_budget: Math.max(0, Number(editTransferBudget) || 0),
            wage_budget: Math.max(100, Number(editWageBudget) || 500),
            weekly_wage_bill: calculateSquadWageBill(c.players || [], getLeagueWealthTier(lgCode, newState.players?.[lgCode])),
          };
          updated = true;
        }
      }
    }

    if (updated) {
      onSaveState(newState);
      onNotify(`Successfully updated club details for ${selectedClubName}`);
    } else {
      onNotify('Club not found.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm">
      <div className="flex h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-amber-400/30 bg-[#121824] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 bg-[#161D2C] px-5 py-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-400/20 text-amber-400">
              <Edit3 className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-display text-base font-bold text-slate-100">
                Gen-7.5 In-Game Live Editor
              </h2>
              <p className="text-[11px] text-slate-400">
                Live database editing: Edit player profiles, move players between clubs, add custom players, and adjust club reputations.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-white/10 p-1.5 text-slate-400 hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex border-b border-white/10 bg-[#0B0F17] px-5 py-2 shrink-0 gap-2">
          {[
            { id: 'editPlayer', label: 'Edit Player Profile', icon: Edit3 },
            { id: 'transferPlayer', label: 'Transfer / Move Player', icon: RefreshCw },
            { id: 'createPlayer', label: 'Create New Live Player', icon: UserPlus },
            { id: 'editClub', label: 'Edit Club Reputation & Rep', icon: PlusCircle },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  isActive
                    ? 'bg-amber-400 text-[#0B0F17]'
                    : 'bg-white/[0.04] text-slate-300 hover:bg-white/[0.08] hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Modal Body */}
        <div className="flex-1 min-h-0 flex flex-col md:grid md:grid-cols-[280px_minmax(0,1fr)] overflow-hidden">
          {/* Left Sidebar: Player / Club Picker */}
          <div className="flex flex-col border-r border-white/10 bg-[#0E131E] p-3 overflow-hidden">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                Search Database
              </span>
              <div className="flex items-center gap-0.5 rounded border border-white/10 bg-[#0B0F17] p-0.5 text-[10px]">
                {(['ALL', '1', '2'] as const).map((tf) => (
                  <button
                    key={tf}
                    type="button"
                    onClick={() => setSidebarTierFilter(tf)}
                    className={`rounded px-1.5 py-0.5 font-mono transition-colors ${
                      sidebarTierFilter === tf
                        ? 'bg-amber-400 text-[#0B0F17] font-bold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {tf === 'ALL' ? 'All' : `T${tf}`}
                  </button>
                ))}
              </div>
            </div>
            <input
              type="text"
              placeholder="Search player, club, or league..."
              value={playerSearch}
              onChange={(e) => setPlayerSearch(e.target.value)}
              className="w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-1.5 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-amber-400 focus:outline-none mb-2.5"
            />

            <div className="flex-1 min-h-0 overflow-y-auto space-y-1 pr-1">
              {activeTab === 'editClub' ? (
                filteredClubs.map(({ leagueCode, clubName, club }) => {
                  const isSelected = selectedClubName === clubName;
                  const tier = getLeagueTier(leagueCode, state.players?.[leagueCode]);
                  return (
                    <button
                      key={`${leagueCode}_${clubName}`}
                      type="button"
                      onClick={() => handleSelectClubForEdit(clubName, club, leagueCode)}
                      className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-xs transition-colors ${
                        isSelected
                          ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40 font-semibold'
                          : 'bg-[#121824] text-slate-300 hover:bg-white/[0.06] border border-white/5'
                      }`}
                    >
                      <div className="min-w-0 truncate">
                        <div className="truncate">{clubName}</div>
                        <div className="font-mono text-[10px] text-slate-500">
                          {leagueCode} · T{tier}
                        </div>
                      </div>
                      <span className="font-mono text-[10px] text-slate-400 shrink-0">
                        ★ {(club.reputation || 3.5).toFixed(1)}
                      </span>
                    </button>
                  );
                })
              ) : (
                filteredPlayers.map(({ leagueCode, clubName, player }) => {
                  const key = `${clubName}::${player.name}`;
                  const isSelected = selectedPlayerKey === key;
                  const tier = getLeagueTier(leagueCode, state.players?.[leagueCode]);
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleSelectPlayerForEdit(clubName, player, leagueCode)}
                      className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs transition-colors ${
                        isSelected
                          ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40 font-semibold'
                          : 'bg-[#121824] text-slate-300 hover:bg-white/[0.06] border border-white/5'
                      }`}
                    >
                      <div className="min-w-0 truncate">
                        <span className="font-medium text-slate-200">{player.name}</span>
                        <div className="truncate text-[10px] text-slate-500">
                          {clubName} · {leagueCode} · T{tier}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                          {player.position}
                        </span>
                        <span className="font-mono text-xs font-bold text-amber-400">
                          {player.overall}
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Area: Form Panels */}
          <div className="flex-1 min-h-0 overflow-y-auto p-5 bg-[#121824]">
            {activeTab === 'editPlayer' && (
              selectedPlayerKey ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between border-b border-white/10 pb-3">
                    <h3 className="font-display text-sm font-semibold text-slate-100">
                      Editing Player: <span className="text-amber-400">{editName}</span>
                    </h3>
                    <button
                      type="button"
                      onClick={handleSavePlayerEdits}
                      className="rounded-md bg-amber-400 px-3.5 py-1.5 text-xs font-semibold text-[#0B0F17] hover:bg-amber-300"
                    >
                      Save Player Changes
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div>
                      <label className="block text-slate-400 mb-1">Player Name</label>
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="w-full rounded border border-white/10 bg-[#0B0F17] px-3 py-1.5 font-mono text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">Position</label>
                      <select
                        value={editPos}
                        onChange={(e) => setEditPos(e.target.value)}
                        className="w-full rounded border border-white/10 bg-[#0B0F17] px-3 py-1.5 font-mono text-slate-100"
                      >
                        {['GK', 'CB', 'LB', 'RB', 'CDM', 'CM', 'LM', 'RM', 'CAM', 'LW', 'RW', 'ST'].map((pos) => (
                          <option key={pos} value={pos}>{pos}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">Overall Rating (OVR)</label>
                      <input
                        type="number"
                        min={40}
                        max={99}
                        value={editOvr}
                        onChange={(e) => setEditOvr(Number(e.target.value))}
                        className="w-full rounded border border-white/10 bg-[#0B0F17] px-3 py-1.5 font-mono text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">Age</label>
                      <input
                        type="number"
                        min={16}
                        max={45}
                        value={editAge}
                        onChange={(e) => setEditAge(Number(e.target.value))}
                        className="w-full rounded border border-white/10 bg-[#0B0F17] px-3 py-1.5 font-mono text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="flex items-center gap-1.5 text-slate-400 mb-1">
                        <span>Nationality</span>
                        <NationFlag nation={editNat} size="xs" />
                      </label>
                      <select
                        value={editNat}
                        onChange={(e) => setEditNat(e.target.value)}
                        className="w-full rounded border border-white/10 bg-[#0B0F17] px-3 py-1.5 font-mono text-slate-100"
                      >
                        {ALL_32_NATION_NAMES.map((nat) => (
                          <option key={nat} value={nat}>
                            {nat}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">Market Value ($)</label>
                      <input
                        type="number"
                        step={1000000}
                        value={editVal}
                        onChange={(e) => setEditVal(Number(e.target.value))}
                        className="w-full rounded border border-white/10 bg-[#0B0F17] px-3 py-1.5 font-mono text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">Contract (Years Left)</label>
                      <input
                        type="number"
                        min={1}
                        max={7}
                        value={editContract}
                        onChange={(e) => setEditContract(Math.max(1, Math.min(7, Number(e.target.value) || 1)))}
                        className="w-full rounded border border-white/10 bg-[#0B0F17] px-3 py-1.5 font-mono text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">Weekly Wage ($K/wk)</label>
                      <input
                        type="number"
                        min={1}
                        step={5}
                        value={editWage}
                        onChange={(e) => setEditWage(Math.max(1, Number(e.target.value) || 1))}
                        className="w-full rounded border border-white/10 bg-[#0B0F17] px-3 py-1.5 font-mono text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">Release Clause ($M, 0=None)</label>
                      <input
                        type="number"
                        min={0}
                        step={1}
                        value={editClause}
                        onChange={(e) => setEditClause(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full rounded border border-white/10 bg-[#0B0F17] px-3 py-1.5 font-mono text-slate-100"
                      />
                    </div>
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={editIntlRetired}
                      onChange={(e) => setEditIntlRetired(e.target.checked)}
                      className="rounded accent-amber-400 cursor-pointer"
                    />
                    <span>Retired from International Duty (remains active for club)</span>
                  </label>

                  <div className="pt-2 border-t border-white/10">
                    <span className="text-xs font-semibold text-slate-300 block mb-2.5">
                      Attributes (20–99)
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                      {[
                        { label: 'Pace', val: editPace, set: setEditPace },
                        { label: 'Acceleration', val: editAcc, set: setEditAcc },
                        { label: 'Stamina', val: editStam, set: setEditStam },
                        { label: 'Dribbling', val: editDrib, set: setEditDrib },
                        { label: 'Passing', val: editPass, set: setEditPass },
                        { label: 'Finishing', val: editFin, set: setEditFin },
                        { label: 'Tackling', val: editTack, set: setEditTack },
                        { label: 'Goalkeeping', val: editGk, set: setEditGk },
                      ].map((attr) => (
                        <div key={attr.label}>
                          <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                            <span>{attr.label}</span>
                            <span className="font-mono font-bold text-amber-400">{attr.val}</span>
                          </div>
                          <input
                            type="range"
                            min={20}
                            max={99}
                            value={attr.val}
                            onChange={(e) => attr.set(Number(e.target.value))}
                            className="w-full accent-amber-400"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex h-full items-center justify-center text-xs text-slate-500">
                  Select a player from the left sidebar to edit their live profile & attributes.
                </div>
              )
            )}

            {activeTab === 'transferPlayer' && (
              selectedPlayerKey ? (
                <div className="space-y-4">
                  <div className="border-b border-white/10 pb-3">
                    <h3 className="font-display text-sm font-semibold text-slate-100">
                      Transfer Player: <span className="text-amber-400">{editName}</span>
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Move this player instantly to any club in the live database.
                    </p>
                  </div>

                  <div className="max-w-md space-y-3 text-xs">
                    <div>
                      <label className="block text-slate-300 mb-1.5 font-medium">
                        Destination Club
                      </label>
                      <select
                        value={transferTargetClub}
                        onChange={(e) => setTransferTargetClub(e.target.value)}
                        className="w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 font-mono text-slate-100"
                      >
                        {allClubs.map(({ leagueCode, clubName }) => (
                          <option key={`${leagueCode}_${clubName}`} value={clubName}>
                            {clubName} ({leagueCode} · T{getLeagueTier(leagueCode, state.players?.[leagueCode])})
                          </option>
                        ))}
                      </select>
                    </div>

                    <button
                      type="button"
                      onClick={handleTransferPlayer}
                      className="inline-flex items-center gap-1.5 rounded-md bg-amber-400 px-4 py-2 text-xs font-semibold text-[#0B0F17] hover:bg-amber-300"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Execute Transfer
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex h-full items-center justify-center text-xs text-slate-500">
                  Select a player from the left sidebar to transfer them.
                </div>
              )
            )}

            {activeTab === 'createPlayer' && (
              <form onSubmit={handleCreatePlayer} className="space-y-4 max-w-xl">
                <div className="border-b border-white/10 pb-3">
                  <h3 className="font-display text-sm font-semibold text-slate-100">
                    Create New Live Player
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Instantly create a custom player and add them into any club&apos;s squad.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-slate-400 mb-1">Target Club</label>
                    <select
                      value={newClubName}
                      onChange={(e) => setNewClubName(e.target.value)}
                      className="w-full rounded border border-white/10 bg-[#0B0F17] px-3 py-1.5 font-mono text-slate-100"
                    >
                      <option value="">Select club...</option>
                      {allClubs.map(({ leagueCode, clubName }) => (
                        <option key={`${leagueCode}_${clubName}`} value={clubName}>
                          {clubName} ({leagueCode} · T{getLeagueTier(leagueCode, state.players?.[leagueCode])})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">Full Name</label>
                    <input
                      type="text"
                      placeholder="e.g. Marco Silva"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      className="w-full rounded border border-white/10 bg-[#0B0F17] px-3 py-1.5 font-mono text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">Position</label>
                    <select
                      value={newPos}
                      onChange={(e) => setNewPos(e.target.value)}
                      className="w-full rounded border border-white/10 bg-[#0B0F17] px-3 py-1.5 font-mono text-slate-100"
                    >
                      {['GK', 'CB', 'LB', 'RB', 'CDM', 'CM', 'LM', 'RM', 'CAM', 'LW', 'RW', 'ST'].map((pos) => (
                        <option key={pos} value={pos}>{pos}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">Overall Rating (OVR)</label>
                    <input
                      type="number"
                      min={50}
                      max={99}
                      value={newOvr}
                      onChange={(e) => setNewOvr(Number(e.target.value))}
                      className="w-full rounded border border-white/10 bg-[#0B0F17] px-3 py-1.5 font-mono text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">Age</label>
                    <input
                      type="number"
                      min={16}
                      max={40}
                      value={newAge}
                      onChange={(e) => setNewAge(Number(e.target.value))}
                      className="w-full rounded border border-white/10 bg-[#0B0F17] px-3 py-1.5 font-mono text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="flex items-center gap-1.5 text-slate-400 mb-1">
                      <span>Nationality</span>
                      <NationFlag nation={newNat} size="xs" />
                    </label>
                    <select
                      value={newNat}
                      onChange={(e) => setNewNat(e.target.value)}
                      className="w-full rounded border border-white/10 bg-[#0B0F17] px-3 py-1.5 font-mono text-slate-100"
                    >
                      {ALL_32_NATION_NAMES.map((nat) => (
                        <option key={nat} value={nat}>
                          {nat}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="pt-2 border-t border-white/10">
                  <span className="text-xs font-semibold text-slate-300 block mb-2.5">
                    Attributes (20–99)
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    {[
                      { label: 'Pace', val: newPace, set: setNewPace },
                      { label: 'Acceleration', val: newAcc, set: setNewAcc },
                      { label: 'Stamina', val: newStam, set: setNewStam },
                      { label: 'Dribbling', val: newDrib, set: setNewDrib },
                      { label: 'Passing', val: newPass, set: setNewPass },
                      { label: 'Finishing', val: newFin, set: setNewFin },
                      { label: 'Tackling', val: newTack, set: setNewTack },
                      { label: 'Goalkeeping', val: newGk, set: setNewGk },
                    ].map((attr) => (
                      <div key={attr.label}>
                        <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                          <span>{attr.label}</span>
                          <span className="font-mono font-bold text-amber-400">{attr.val}</span>
                        </div>
                        <input
                          type="range"
                          min={20}
                          max={99}
                          value={attr.val}
                          onChange={(e) => attr.set(Number(e.target.value))}
                          className="w-full accent-amber-400"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-md bg-amber-400 px-4 py-2 text-xs font-semibold text-[#0B0F17] hover:bg-amber-300"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Add Player to Squad
                </button>
              </form>
            )}

            {activeTab === 'editClub' && (
              selectedClubName ? (
                <div className="space-y-4 max-w-xl">
                  <div className="flex items-center justify-between border-b border-white/10 pb-3">
                    <h3 className="font-display text-sm font-semibold text-slate-100">
                      Editing Club: <span className="text-amber-400">{selectedClubName}</span>
                    </h3>
                    <button
                      type="button"
                      onClick={handleSaveClubEdits}
                      className="rounded-md bg-amber-400 px-3.5 py-1.5 text-xs font-semibold text-[#0B0F17] hover:bg-amber-300"
                    >
                      Save Club Changes
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-slate-400">Club Reputation (1.0–5.0)</label>
                        <span className="font-mono font-bold text-amber-400 tabular-nums">★ {editClubRep.toFixed(1)}</span>
                      </div>
                      <input
                        type="range"
                        min={1.0}
                        max={5.0}
                        step={0.1}
                        value={editClubRep}
                        onChange={(e) => setEditClubRep(Number(e.target.value))}
                        className="mt-2 w-full accent-amber-400 cursor-pointer"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">Playing Style</label>
                      <select
                        value={editStyle}
                        onChange={(e) => setEditStyle(e.target.value)}
                        className="w-full rounded border border-white/10 bg-[#0B0F17] px-3 py-1.5 font-mono text-slate-100"
                      >
                        {Object.keys({ ...STYLE_FORMS, ...(state.custom_tactical_styles || {}) }).map((st) => (
                          <option key={st} value={st}>{st}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">In-Possession Formation</label>
                      <select
                        value={editInFormation}
                        onChange={(e) => setEditInFormation(e.target.value)}
                        className="w-full rounded border border-white/10 bg-[#0B0F17] px-3 py-1.5 font-mono text-slate-100"
                      >
                        {Object.keys({ ...FORMATIONS, ...(state.custom_formations || {}) }).map((fm) => (
                          <option key={fm} value={fm}>{fm}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">Out-of-Possession Formation</label>
                      <select
                        value={editOutFormation}
                        onChange={(e) => setEditOutFormation(e.target.value)}
                        className="w-full rounded border border-white/10 bg-[#0B0F17] px-3 py-1.5 font-mono text-slate-100"
                      >
                        {Object.keys({ ...FORMATIONS, ...(state.custom_formations || {}) }).map((fm) => (
                          <option key={fm} value={fm}>{fm}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-slate-400">Academy (0–100)</label>
                        <span className="font-mono font-bold text-emerald-400 tabular-nums">
                          {Math.round(editAcademyRating * 100)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.15}
                        max={1.0}
                        step={0.01}
                        value={editAcademyRating}
                        onChange={(e) => setEditAcademyRating(Number(e.target.value))}
                        className="mt-2 w-full accent-emerald-400 cursor-pointer"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-slate-400">Scouting Network (0–100)</label>
                        <span className="font-mono font-bold text-sky-400 tabular-nums">{editScoutingRating}</span>
                      </div>
                      <input
                        type="range"
                        min={15}
                        max={100}
                        step={1}
                        value={editScoutingRating}
                        onChange={(e) => setEditScoutingRating(Number(e.target.value))}
                        className="mt-2 w-full accent-sky-400 cursor-pointer"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-slate-400">Training Complex (0–100)</label>
                        <span className="font-mono font-bold text-amber-400 tabular-nums">{editTrainingRating}</span>
                      </div>
                      <input
                        type="range"
                        min={15}
                        max={100}
                        step={1}
                        value={editTrainingRating}
                        onChange={(e) => setEditTrainingRating(Number(e.target.value))}
                        className="mt-2 w-full accent-amber-400 cursor-pointer"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-slate-400">Medical Center (0–100)</label>
                        <span className="font-mono font-bold text-indigo-400 tabular-nums">{editMedicalRating}</span>
                      </div>
                      <input
                        type="range"
                        min={15}
                        max={100}
                        step={1}
                        value={editMedicalRating}
                        onChange={(e) => setEditMedicalRating(Number(e.target.value))}
                        className="mt-2 w-full accent-indigo-400 cursor-pointer"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">Board Culture</label>
                      <select
                        value={editBoardCulture}
                        onChange={(e) => setEditBoardCulture(e.target.value as BoardCulture)}
                        className="w-full rounded border border-white/10 bg-[#0B0F17] px-3 py-1.5 text-slate-100"
                      >
                        {BOARD_CULTURES.map((bc) => (
                          <option key={bc} value={bc}>
                            {BOARD_CULTURE_LABELS[bc]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-slate-400">Stadium Tier (1–5)</label>
                        <span className="font-mono font-bold text-amber-400 tabular-nums">Tier {editStadiumTier}</span>
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={5}
                        step={1}
                        value={editStadiumTier}
                        onChange={(e) => setEditStadiumTier(Number(e.target.value))}
                        className="mt-2 w-full accent-amber-400 cursor-pointer"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-slate-400">Manager Adaptability (1–20)</label>
                        <span className="font-mono font-bold text-amber-400 tabular-nums">{editAdaptability}</span>
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={20}
                        step={1}
                        value={editAdaptability}
                        onChange={(e) => setEditAdaptability(Number(e.target.value))}
                        className="mt-2 w-full accent-amber-400 cursor-pointer"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-slate-400">Clubhouse Morale (20–100)</label>
                        <span className="font-mono font-bold text-sky-400 tabular-nums">{editMorale}</span>
                      </div>
                      <input
                        type="range"
                        min={20}
                        max={100}
                        step={1}
                        value={editMorale}
                        onChange={(e) => setEditMorale(Number(e.target.value))}
                        className="mt-2 w-full accent-sky-400 cursor-pointer"
                      />
                    </div>
                  </div>

                  <div className="pt-2 border-t border-white/10">
                    <span className="text-xs font-semibold text-slate-300 block mb-2.5">
                      Live Club Finances
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      <div>
                        <label className="block text-slate-400 mb-1">Cash Balance ($M)</label>
                        <input
                          type="number"
                          step={1}
                          value={editBalance}
                          onChange={(e) => setEditBalance(Number(e.target.value))}
                          className="w-full rounded border border-white/10 bg-[#0B0F17] px-3 py-1.5 font-mono text-slate-100"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-400 mb-1">Transfer Budget ($M)</label>
                        <input
                          type="number"
                          min={0}
                          step={1}
                          value={editTransferBudget}
                          onChange={(e) => setEditTransferBudget(Number(e.target.value))}
                          className="w-full rounded border border-white/10 bg-[#0B0F17] px-3 py-1.5 font-mono text-slate-100"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-400 mb-1">Wage Budget ($K/wk)</label>
                        <input
                          type="number"
                          min={100}
                          step={25}
                          value={editWageBudget}
                          onChange={(e) => setEditWageBudget(Number(e.target.value))}
                          className="w-full rounded border border-white/10 bg-[#0B0F17] px-3 py-1.5 font-mono text-slate-100"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex h-full items-center justify-center text-xs text-slate-500">
                  Select a club from the left sidebar to edit club reputation and playing style.
                </div>
              )
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
