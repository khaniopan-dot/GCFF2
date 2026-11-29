import { useState, useRef, useEffect } from 'react';
import { Copy, Plus, RotateCcw, Trash2 } from 'lucide-react';
import type { CustomDatabase, CustomFormation, CustomFormationSlot } from '../../types/gcff';

interface SandboxFormationsTabProps {
  database: CustomDatabase;
  onSaveFormation: (name: string, formation: CustomFormation) => void;
  onDeleteFormation: (name: string) => void;
}

const POSITIONS = ['GK', 'CB', 'LB', 'RB', 'CDM', 'CM', 'CAM', 'LM', 'RM', 'LW', 'RW', 'ST'];

export function SandboxFormationsTab({
  database,
  onSaveFormation,
  onDeleteFormation,
}: SandboxFormationsTabProps) {
  const formationNames = Object.keys(database.formations || {});
  const [selectedFormationName, setSelectedFormationName] = useState<string>(
    formationNames[0] || '4-3-3'
  );

  const activeFormation = database.formations[selectedFormationName] || {
    name: selectedFormationName,
    slots: [
      { slotPos: 'GK', x: 50, y: 88 },
      { slotPos: 'LB', x: 15, y: 70 },
      { slotPos: 'CB', x: 38, y: 72 },
      { slotPos: 'CB', x: 62, y: 72 },
      { slotPos: 'RB', x: 85, y: 70 },
      { slotPos: 'CM', x: 28, y: 46 },
      { slotPos: 'CM', x: 50, y: 50 },
      { slotPos: 'CM', x: 72, y: 46 },
      { slotPos: 'LW', x: 20, y: 22 },
      { slotPos: 'ST', x: 50, y: 15 },
      { slotPos: 'RW', x: 80, y: 22 },
    ],
  };

  const [currentSlots, setCurrentSlots] = useState<CustomFormationSlot[]>(activeFormation.slots);
  const [formationNameInput, setFormationNameInput] = useState<string>(activeFormation.name);
  const [selectedSlotIndex, setSelectedSlotIndex] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);

  const pitchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (database.formations[selectedFormationName]) {
      setCurrentSlots(database.formations[selectedFormationName].slots);
      setFormationNameInput(selectedFormationName);
      setSelectedSlotIndex(null);
      setHasChanges(false);
    }
  }, [selectedFormationName, database.formations]);

  const handlePitchClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (selectedSlotIndex === null || !pitchRef.current) return;
    const rect = pitchRef.current.getBoundingClientRect();
    const clickX = ((e.clientX - rect.left) / rect.width) * 100;
    const clickY = ((e.clientY - rect.top) / rect.height) * 100;

    const clampedX = Math.max(10, Math.min(90, Math.round(clickX)));
    const clampedY = Math.max(10, Math.min(90, Math.round(clickY)));

    setCurrentSlots((prev) => {
      const next = [...prev];
      next[selectedSlotIndex] = { ...next[selectedSlotIndex], x: clampedX, y: clampedY };
      return next;
    });
    setHasChanges(true);
  };

  const handleSlotSelect = (idx: number, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedSlotIndex(idx);
  };

  const handleChangeSlotPos = (newPos: string) => {
    if (selectedSlotIndex === null) return;
    setCurrentSlots((prev) => {
      const next = [...prev];
      next[selectedSlotIndex] = { ...next[selectedSlotIndex], slotPos: newPos };
      return next;
    });
    setHasChanges(true);
  };

  const handleSave = () => {
    const cleanName = formationNameInput.trim();
    if (!cleanName) return;

    onSaveFormation(cleanName, {
      name: cleanName,
      slots: currentSlots,
    });
    setSelectedFormationName(cleanName);
    setHasChanges(false);
  };

  const handleCreateNew = () => {
    const newName = `Custom ${formationNames.length + 1}`;
    const baseSlots = [...activeFormation.slots];
    setCurrentSlots(baseSlots);
    setFormationNameInput(newName);
    setSelectedFormationName(newName);
    setSelectedSlotIndex(null);
    setHasChanges(true);
  };

  const isStandardPreset = [
    '4-3-3',
    '4-2-3-1',
    '4-4-2',
    '3-4-3',
    '5-3-2',
    '5-4-1',
    '4-5-1',
    '4-1-2-3',
    '4-2-1-3',
    '4-4-1-1',
    '4-2-2-2',
    '4-1-4-1',
  ].includes(selectedFormationName);

  return (
    <div className="p-6 space-y-6">
      {/* Header and formation selection */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-100">
            Interactive Tactical Formation Designer
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Click any player dot to select and change their role, or click the pitch to reposition their coordinate.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={selectedFormationName}
            onChange={(e) => setSelectedFormationName(e.target.value)}
            className="rounded-md border border-white/10 bg-[#121824] px-3 py-1.5 text-xs font-semibold text-slate-100 focus:border-amber-400 focus:outline-none"
          >
            {formationNames.map((fn) => (
              <option key={fn} value={fn}>
                {fn}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleCreateNew}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-[#121824] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:text-white hover:bg-white/[0.08]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Formation</span>
          </button>
        </div>
      </div>

      {/* Main Pitch + Controls Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-6 items-start">
        {/* Pitch Area */}
        <div className="rounded-xl border border-white/10 bg-[#111623] p-4 flex flex-col items-center">
          <div className="w-full max-w-[460px]">
            {/* Tactical Pitch Surface */}
            <div
              ref={pitchRef}
              onClick={handlePitchClick}
              className="relative aspect-[68/105] w-full rounded-xl border border-white/15 bg-gradient-to-b from-[#113F2B] via-[#0E3624] to-[#113F2B] overflow-hidden shadow-2xl cursor-crosshair select-none"
            >
              {/* Pitch markings */}
              <div className="pointer-events-none absolute inset-3 rounded border border-white/25">
                {/* Halfway Line & Circle */}
                <div className="absolute inset-x-0 top-1/2 border-t border-white/20" />
                <div className="absolute left-1/2 top-1/2 h-20 w-20 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/20" />
                <div className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/40" />

                {/* Top Penalty Box */}
                <div className="absolute top-0 left-1/2 h-[18%] w-[54%] -translate-x-1/2 border-b border-x border-white/20" />
                <div className="absolute top-0 left-1/2 h-[7%] w-[24%] -translate-x-1/2 border-b border-x border-white/20" />

                {/* Bottom Penalty Box */}
                <div className="absolute bottom-0 left-1/2 h-[18%] w-[54%] -translate-x-1/2 border-t border-x border-white/20" />
                <div className="absolute bottom-0 left-1/2 h-[7%] w-[24%] -translate-x-1/2 border-t border-x border-white/20" />
              </div>

              {/* 11 Player Dots */}
              {currentSlots.map((slot, idx) => {
                const isSelected = selectedSlotIndex === idx;
                const isGk = slot.slotPos === 'GK';

                return (
                  <div
                    key={idx}
                    onClick={(e) => handleSlotSelect(idx, e)}
                    style={{ left: `${slot.x}%`, top: `${slot.y}%` }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center cursor-pointer transition-transform ${
                      isSelected ? 'scale-115 z-30' : 'hover:scale-105 z-20'
                    }`}
                  >
                    <div
                      className={`flex h-8 w-8 items-center justify-center rounded-full border font-mono text-[10px] font-bold shadow-md ${
                        isSelected
                          ? 'border-amber-400 bg-amber-400 text-[#0B0F17] ring-4 ring-amber-400/30'
                          : isGk
                          ? 'border-yellow-400 bg-[#701A3A] text-white'
                          : 'border-white/30 bg-[#0F172A] text-white hover:border-amber-400'
                      }`}
                    >
                      {slot.slotPos}
                    </div>
                    <span className="mt-0.5 rounded bg-black/60 px-1 py-0.2 font-mono text-[9px] text-slate-300">
                      {idx + 1}
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="mt-2 text-center text-[11px] text-slate-400">
              Click any position dot above to select it, then click on the pitch to place it.
            </div>
          </div>
        </div>

        {/* Formation Controls Sidebar */}
        <div className="space-y-4">
          <div className="rounded-xl border border-white/10 bg-[#121824] p-5 space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300">Formation Name</label>
              <input
                type="text"
                value={formationNameInput}
                onChange={(e) => {
                  setFormationNameInput(e.target.value);
                  setHasChanges(true);
                }}
                className="mt-1 w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs font-bold text-slate-100 focus:border-amber-400 focus:outline-none"
              />
            </div>

            {/* Selected Slot Inspector */}
            {selectedSlotIndex !== null ? (
              <div className="rounded-lg border border-amber-400/30 bg-[#0B0F17] p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-xs text-amber-400">
                    Slot #{selectedSlotIndex + 1}: {currentSlots[selectedSlotIndex]?.slotPos}
                  </span>
                  <span className="font-mono text-[11px] text-slate-400">
                    X: {currentSlots[selectedSlotIndex]?.x}% · Y: {currentSlots[selectedSlotIndex]?.y}%
                  </span>
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Change Position Role:</label>
                  <div className="flex flex-wrap gap-1">
                    {POSITIONS.map((pos) => (
                      <button
                        key={pos}
                        type="button"
                        onClick={() => handleChangeSlotPos(pos)}
                        className={`rounded px-2 py-1 font-mono text-[10.5px] font-semibold transition-colors ${
                          currentSlots[selectedSlotIndex]?.slotPos === pos
                            ? 'bg-amber-400 text-[#0B0F17]'
                            : 'bg-white/10 text-slate-300 hover:bg-white/15'
                        }`}
                      >
                        {pos}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-white/10 bg-[#0B0F17] p-3 text-center text-xs text-slate-400">
                Click a player dot on the pitch to modify their tactical role.
              </div>
            )}

            {/* Actions */}
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={handleSave}
                disabled={!formationNameInput.trim()}
                className="flex-1 rounded-md bg-amber-400 py-2 text-xs font-semibold text-[#0B0F17] hover:bg-amber-300 disabled:opacity-50"
              >
                Save Formation
              </button>

              {!isStandardPreset && (
                <button
                  type="button"
                  onClick={() => {
                    if (confirm(`Delete formation "${selectedFormationName}"?`)) {
                      onDeleteFormation(selectedFormationName);
                      setSelectedFormationName('4-3-3');
                    }
                  }}
                  className="rounded-md border border-red-500/30 bg-red-500/10 p-2 text-red-300 hover:bg-red-500/20"
                  title="Delete this custom formation"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
