import { useState } from 'react';
import { Edit3, PlusCircle, RefreshCw, UserPlus, X } from 'lucide-react';
import type { Club, Player, PlayerAttributes, StateFile } from '../../types/gcff';
import { ALL_32_NATION_NAMES, STYLE_FORMS, deriveManagerTacticalDNA, normalizeNationality } from '../../engine/constants';
import {
  blankCareerInternationalStats,
  blankCareerStats,
  blankSeasonInternationalStats,
  blankSeasonStats,
} from '../../engine/generator';
import { getNationFlag } from '../../utils/nationHelpers';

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
  const [editClubRep, setEditClubRep] = useState(80);
  const [editAcademyRating, setEditAcademyRating] = useState(75);
  const [editStyle, setEditStyle] = useState('Balanced');
  const [editAdaptability, setEditAdaptability] = useState(12);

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

  const filteredPlayers = allPlayers.filter(({ clubName, player }) =>
    player.name.toLowerCase().includes(playerSearch.toLowerCase()) ||
    clubName.toLowerCase().includes(playerSearch.toLowerCase())
  );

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
    setTransferTargetClub(clubName);
  };

  const handleSelectClubForEdit = (cname: string, c: Club) => {
    setSelectedClubName(cname);
    setEditClubRep(c.reputation || 80);
    setEditAcademyRating(c.academy_rating || 75);
    setEditStyle(c.playing_style || 'Balanced');
    setEditAdaptability(c.manager?.adaptability ?? 12);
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

    for (const lgInfo of Object.values(newState.players || {})) {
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
              attributes: buildAttributes(editPace, editAcc, editStam, editDrib, editPass, editFin, editTack, editGk),
            };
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
    for (const lgInfo of Object.values(newState.players || {})) {
      for (const [cname, c] of Object.entries(lgInfo.clubs || {})) {
        if (cname === origClubName) {
          const idx = c.players.findIndex((p) => p.name === origPlayerName);
          if (idx !== -1) {
            movedPlayer = c.players.splice(idx, 1)[0];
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
    for (const lgInfo of Object.values(newState.players || {})) {
      for (const [cname, c] of Object.entries(lgInfo.clubs || {})) {
        if (cname === transferTargetClub) {
          c.players.push(movedPlayer);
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

    const newPlayer: Player = {
      id: `live_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: newName.trim(),
      nationality: newNat.trim() || 'England',
      position: newPos,
      squad_role: 'Squad',
      overall: Number(newOvr),
      potential: Math.min(99, Number(newOvr) + 4),
      age: Number(newAge),
      height_cm: 182,
      preferred_foot: 'Right',
      contract_years_remaining: 4,
      market_value: Number(newOvr) >= 84 ? 60000000 : Number(newOvr) >= 78 ? 25000000 : 8000000,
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

    for (const lgInfo of Object.values(newState.players || {})) {
      for (const [cname, c] of Object.entries(lgInfo.clubs || {})) {
        if (cname === newClubName) {
          if (!c.players) c.players = [];
          c.players.push(newPlayer);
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

    for (const lgInfo of Object.values(newState.players || {})) {
      for (const [cname, c] of Object.entries(lgInfo.clubs || {})) {
        if (cname === selectedClubName) {
          c.reputation = Number(editClubRep);
          c.academy_rating = Number(editAcademyRating);
          c.playing_style = editStyle;
          if (c.manager) {
            c.manager.adaptability = Math.max(1, Math.min(20, Math.round(editAdaptability)));
            c.manager.tactical_dna = deriveManagerTacticalDNA(
              editStyle,
              c.in_possession_formation || '4-3-3',
              c.manager.preferred_style
            );
          }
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
                Gen-6 In-Game Live Editor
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
            <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-2">
              Search Database
            </span>
            <input
              type="text"
              placeholder="Search player or club..."
              value={playerSearch}
              onChange={(e) => setPlayerSearch(e.target.value)}
              className="w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-1.5 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-amber-400 focus:outline-none mb-2.5"
            />

            <div className="flex-1 min-h-0 overflow-y-auto space-y-1 pr-1">
              {activeTab === 'editClub' ? (
                allClubs.map(({ clubName, club }) => {
                  const isSelected = selectedClubName === clubName;
                  return (
                    <button
                      key={clubName}
                      type="button"
                      onClick={() => handleSelectClubForEdit(clubName, club)}
                      className={`flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-xs transition-colors ${
                        isSelected
                          ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40 font-semibold'
                          : 'bg-[#121824] text-slate-300 hover:bg-white/[0.06] border border-white/5'
                      }`}
                    >
                      <span className="truncate">{clubName}</span>
                      <span className="font-mono text-[10px] text-slate-500">Rep {club.reputation}</span>
                    </button>
                  );
                })
              ) : (
                filteredPlayers.map(({ leagueCode, clubName, player }) => {
                  const key = `${clubName}::${player.name}`;
                  const isSelected = selectedPlayerKey === key;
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
                        <div className="truncate text-[10px] text-slate-500">{clubName}</div>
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
                      <label className="block text-slate-400 mb-1">Nationality</label>
                      <select
                        value={editNat}
                        onChange={(e) => setEditNat(e.target.value)}
                        className="w-full rounded border border-white/10 bg-[#0B0F17] px-3 py-1.5 font-mono text-slate-100"
                      >
                        {ALL_32_NATION_NAMES.map((nat) => (
                          <option key={nat} value={nat}>
                            {getNationFlag(nat)} {nat}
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
                        {allClubs.map(({ clubName }) => (
                          <option key={clubName} value={clubName}>{clubName}</option>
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
                      {allClubs.map(({ clubName }) => (
                        <option key={clubName} value={clubName}>{clubName}</option>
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
                    <label className="block text-slate-400 mb-1">Nationality</label>
                    <select
                      value={newNat}
                      onChange={(e) => setNewNat(e.target.value)}
                      className="w-full rounded border border-white/10 bg-[#0B0F17] px-3 py-1.5 font-mono text-slate-100"
                    >
                      {ALL_32_NATION_NAMES.map((nat) => (
                        <option key={nat} value={nat}>
                          {getNationFlag(nat)} {nat}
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
                      <label className="block text-slate-400 mb-1">Club Reputation (1–100)</label>
                      <input
                        type="number"
                        min={10}
                        max={100}
                        value={editClubRep}
                        onChange={(e) => setEditClubRep(Number(e.target.value))}
                        className="w-full rounded border border-white/10 bg-[#0B0F17] px-3 py-1.5 font-mono text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">Playing Style</label>
                      <select
                        value={editStyle}
                        onChange={(e) => setEditStyle(e.target.value)}
                        className="w-full rounded border border-white/10 bg-[#0B0F17] px-3 py-1.5 font-mono text-slate-100"
                      >
                        {Object.keys(STYLE_FORMS).map((st) => (
                          <option key={st} value={st}>{st}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">Academy Rating (1–100)</label>
                      <input
                        type="number"
                        min={10}
                        max={100}
                        value={editAcademyRating}
                        onChange={(e) => setEditAcademyRating(Number(e.target.value))}
                        className="w-full rounded border border-white/10 bg-[#0B0F17] px-3 py-1.5 font-mono text-slate-100"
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
