import { useState, useEffect } from 'react';
import { Copy, Plus, Save, Sliders, Trash2, Wand2 } from 'lucide-react';
import type { CustomDatabase, CustomTacticalStyle } from '../../types/gcff';

interface SandboxTacticsTabProps {
  database: CustomDatabase;
  onSaveStyle: (name: string, style: CustomTacticalStyle) => void;
  onDeleteStyle: (name: string) => void;
}

const WIDTH_LABELS = ['Very Narrow', 'Narrow', 'Standard', 'Wide', 'Extremely Wide'];
const TEMPO_LABELS = ['Much Lower', 'Lower', 'Standard', 'Higher', 'Much Higher'];
const DIRECTNESS_LABELS = ['Much Shorter', 'Shorter', 'Standard', 'More Direct', 'Route One'];
const DEF_LINE_LABELS = ['Much Deeper', 'Deeper', 'Standard', 'Higher', 'Much Higher'];
const PRESS_LABELS = ['Less Urgent', 'Cautious', 'Standard', 'More Urgent', 'Gegenpress'];
const CREATIVE_LABELS = ['Very Disciplined', 'Disciplined', 'Balanced', 'Expressive', 'Much More Expressive'];
const TIME_WASTING_LABELS = ['Never', 'Rarely', 'Situational', 'Frequently', 'Constantly'];

export function SandboxTacticsTab({
  database,
  onSaveStyle,
  onDeleteStyle,
}: SandboxTacticsTabProps) {
  const stylesList = Object.values(database.tacticalStyles || {});
  const [selectedStyleName, setSelectedStyleName] = useState<string>(
    stylesList[0]?.name || 'Balanced'
  );

  const activeStyle =
    database.tacticalStyles[selectedStyleName] ||
    stylesList[0] || {
      id: 'style_custom',
      name: selectedStyleName,
      description: 'Custom tactical identity created in Sandbox Mode.',
      attackingWidth: 3,
      tempo: 3,
      passingDirectness: 3,
      defensiveLine: 3,
      pressingIntensity: 3,
      creativeFreedom: 3,
      timeWasting: 2,
      playOutOfDefence: true,
      workBallIntoBox: false,
      shootOnSight: false,
      hitEarlyCrosses: false,
      counterPress: false,
      counterAttack: false,
      lowBlock: false,
      preventShortGkDistribution: false,
      offsideTrap: false,
      runAtDefence: false,
      overlapUnderlap: false,
      modAtt: 0,
      modMid: 0,
      modDef: 0,
    };

  const [formName, setFormName] = useState(activeStyle.name);
  const [formDesc, setFormDesc] = useState(activeStyle.description || '');
  const [formWidth, setFormWidth] = useState(activeStyle.attackingWidth || 3);
  const [formTempo, setFormTempo] = useState(activeStyle.tempo || 3);
  const [formDirectness, setFormDirectness] = useState(activeStyle.passingDirectness || 3);
  const [formDefLine, setFormDefLine] = useState(activeStyle.defensiveLine || 3);
  const [formPressing, setFormPressing] = useState(activeStyle.pressingIntensity || 3);
  const [formCreative, setFormCreative] = useState(activeStyle.creativeFreedom || 3);
  const [formTimeWasting, setFormTimeWasting] = useState(activeStyle.timeWasting || 2);

  // Instructions
  const [instPlayOut, setInstPlayOut] = useState(activeStyle.playOutOfDefence ?? true);
  const [instWorkBox, setInstWorkBox] = useState(activeStyle.workBallIntoBox ?? false);
  const [instShootSight, setInstShootSight] = useState(activeStyle.shootOnSight ?? false);
  const [instEarlyCross, setInstEarlyCross] = useState(activeStyle.hitEarlyCrosses ?? false);
  const [instCounterPress, setInstCounterPress] = useState(activeStyle.counterPress ?? false);
  const [instCounterAttack, setInstCounterAttack] = useState(activeStyle.counterAttack ?? false);
  const [instLowBlock, setInstLowBlock] = useState(activeStyle.lowBlock ?? false);
  const [instPreventGk, setInstPreventGk] = useState(activeStyle.preventShortGkDistribution ?? false);
  const [instOffsideTrap, setInstOffsideTrap] = useState(activeStyle.offsideTrap ?? false);
  const [instRunDefence, setInstRunDefence] = useState(activeStyle.runAtDefence ?? false);
  const [instOverlap, setInstOverlap] = useState(activeStyle.overlapUnderlap ?? false);

  // Modifiers
  const [modAtt, setModAtt] = useState(activeStyle.modAtt ?? 0);
  const [modMid, setModMid] = useState(activeStyle.modMid ?? 0);
  const [modDef, setModDef] = useState(activeStyle.modDef ?? 0);

  useEffect(() => {
    if (database.tacticalStyles[selectedStyleName]) {
      const s = database.tacticalStyles[selectedStyleName];
      setFormName(s.name);
      setFormDesc(s.description || '');
      setFormWidth(s.attackingWidth || 3);
      setFormTempo(s.tempo || 3);
      setFormDirectness(s.passingDirectness || 3);
      setFormDefLine(s.defensiveLine || 3);
      setFormPressing(s.pressingIntensity || 3);
      setFormCreative(s.creativeFreedom || 3);
      setFormTimeWasting(s.timeWasting || 2);

      setInstPlayOut(s.playOutOfDefence ?? true);
      setInstWorkBox(s.workBallIntoBox ?? false);
      setInstShootSight(s.shootOnSight ?? false);
      setInstEarlyCross(s.hitEarlyCrosses ?? false);
      setInstCounterPress(s.counterPress ?? false);
      setInstCounterAttack(s.counterAttack ?? false);
      setInstLowBlock(s.lowBlock ?? false);
      setInstPreventGk(s.preventShortGkDistribution ?? false);
      setInstOffsideTrap(s.offsideTrap ?? false);
      setInstRunDefence(s.runAtDefence ?? false);
      setInstOverlap(s.overlapUnderlap ?? false);

      setModAtt(s.modAtt ?? 0);
      setModMid(s.modMid ?? 0);
      setModDef(s.modDef ?? 0);
    }
  }, [selectedStyleName, database.tacticalStyles]);

  const handleComputeSuggestedModifiers = () => {
    let att = 0;
    let mid = 0;
    let def = 0;

    if (formTempo >= 4) att += 1;
    if (formDirectness >= 4) {
      att += 1;
      mid -= 1;
    }
    if (formDirectness <= 2) mid += 1;
    if (instShootSight) att += 1;
    if (instEarlyCross) att += 1;
    if (instCounterAttack) att += 1;
    if (instCounterPress) mid += 1;
    if (instLowBlock) {
      def += 2;
      att -= 1;
    }
    if (formDefLine >= 4) {
      mid += 1;
      def -= 1;
    }
    if (formDefLine <= 2) def += 1;
    if (formPressing >= 4) mid += 1;
    if (formWidth >= 4) att += 1;

    setModAtt(Math.max(-4, Math.min(4, att)));
    setModMid(Math.max(-4, Math.min(4, mid)));
    setModDef(Math.max(-4, Math.min(4, def)));
  };

  const handleSave = () => {
    const cleanName = formName.trim();
    if (!cleanName) return;

    const updated: CustomTacticalStyle = {
      id: activeStyle.id || `style_${Date.now()}`,
      name: cleanName,
      description: formDesc.trim(),
      attackingWidth: formWidth,
      tempo: formTempo,
      passingDirectness: formDirectness,
      defensiveLine: formDefLine,
      pressingIntensity: formPressing,
      creativeFreedom: formCreative,
      timeWasting: formTimeWasting,
      playOutOfDefence: instPlayOut,
      workBallIntoBox: instWorkBox,
      shootOnSight: instShootSight,
      hitEarlyCrosses: instEarlyCross,
      counterPress: instCounterPress,
      counterAttack: instCounterAttack,
      lowBlock: instLowBlock,
      preventShortGkDistribution: instPreventGk,
      offsideTrap: instOffsideTrap,
      runAtDefence: instRunDefence,
      overlapUnderlap: instOverlap,
      modAtt,
      modMid,
      modDef,
    };

    onSaveStyle(cleanName, updated);
    setSelectedStyleName(cleanName);
  };

  const handleCreateNew = () => {
    const newName = `Custom Tactic ${stylesList.length + 1}`;
    setFormName(newName);
    setFormDesc('Custom user tactical philosophy.');
    setFormWidth(3);
    setFormTempo(3);
    setFormDirectness(3);
    setFormDefLine(3);
    setFormPressing(3);
    setFormCreative(3);
    setFormTimeWasting(2);

    setInstPlayOut(true);
    setInstWorkBox(false);
    setInstShootSight(false);
    setInstEarlyCross(false);
    setInstCounterPress(false);
    setInstCounterAttack(false);
    setInstLowBlock(false);
    setInstPreventGk(false);
    setInstOffsideTrap(false);
    setInstRunDefence(false);
    setInstOverlap(false);

    setModAtt(0);
    setModMid(0);
    setModDef(0);

    setSelectedStyleName(newName);
  };

  const isDefaultBuiltIn = [
    'Tiki-Taka',
    'Gegenpress',
    'Counter-Attack',
    'Total Football',
    'Wing Play',
    'Park the Bus',
    'Balanced',
    'Direct Football',
  ].includes(selectedStyleName);

  return (
    <div className="p-6 space-y-6">
      {/* Header & Selector */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-100">
            Tactical Philosophy &amp; Instruction Sliders
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Configure team instructions, tempo, passing directness, width, and defensive lines like Football Manager.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={selectedStyleName}
            onChange={(e) => setSelectedStyleName(e.target.value)}
            className="rounded-md border border-white/10 bg-[#121824] px-3 py-1.5 text-xs font-semibold text-slate-100 focus:border-amber-400 focus:outline-none"
          >
            {stylesList.map((s) => (
              <option key={s.name} value={s.name}>
                {s.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleCreateNew}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-[#121824] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:text-white hover:bg-white/[0.08]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Tactic</span>
          </button>
        </div>
      </div>

      {/* Main Grid: Left (Sliders & Instructions) | Right (Simulation Modifiers & Impact) */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-6 items-start">
        {/* Left Column: Sliders & Instructions */}
        <div className="space-y-5">
          {/* Tactic Identity Name & Description */}
          <div className="rounded-xl border border-white/10 bg-[#111726] p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-300">Tactical Style Name</label>
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="mt-1 w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs font-bold text-slate-100 focus:border-amber-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300">Tactical Description</label>
                <input
                  type="text"
                  placeholder="e.g. Ultra high-tempo vertical transitions..."
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  className="mt-1 w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs text-slate-300 focus:border-amber-400 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* 7 Tactical Sliders (FM Style) */}
          <div className="rounded-xl border border-white/10 bg-[#111726] p-4 space-y-4">
            <h3 className="font-semibold text-sm text-slate-200 flex items-center gap-2">
              <Sliders className="h-4 w-4 text-amber-400" />
              <span>Core Tactical Sliders</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-xs">
              {/* Width */}
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-slate-400">Attacking Width</span>
                  <span className="font-mono font-semibold text-amber-400">
                    {WIDTH_LABELS[formWidth - 1]}
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={formWidth}
                  onChange={(e) => setFormWidth(Number(e.target.value))}
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </div>

              {/* Tempo */}
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-slate-400">Match Tempo</span>
                  <span className="font-mono font-semibold text-amber-400">
                    {TEMPO_LABELS[formTempo - 1]}
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={formTempo}
                  onChange={(e) => setFormTempo(Number(e.target.value))}
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </div>

              {/* Directness */}
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-slate-400">Passing Directness</span>
                  <span className="font-mono font-semibold text-amber-400">
                    {DIRECTNESS_LABELS[formDirectness - 1]}
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={formDirectness}
                  onChange={(e) => setFormDirectness(Number(e.target.value))}
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </div>

              {/* Defensive Line */}
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-slate-400">Defensive Line</span>
                  <span className="font-mono font-semibold text-amber-400">
                    {DEF_LINE_LABELS[formDefLine - 1]}
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={formDefLine}
                  onChange={(e) => setFormDefLine(Number(e.target.value))}
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </div>

              {/* Pressing */}
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-slate-400">Pressing Intensity</span>
                  <span className="font-mono font-semibold text-amber-400">
                    {PRESS_LABELS[formPressing - 1]}
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={formPressing}
                  onChange={(e) => setFormPressing(Number(e.target.value))}
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </div>

              {/* Creative Freedom */}
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-slate-400">Creative Freedom</span>
                  <span className="font-mono font-semibold text-amber-400">
                    {CREATIVE_LABELS[formCreative - 1]}
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={formCreative}
                  onChange={(e) => setFormCreative(Number(e.target.value))}
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </div>

              {/* Time Wasting */}
              <div className="sm:col-span-2">
                <div className="flex justify-between mb-1">
                  <span className="text-slate-400">Game Management / Time Wasting</span>
                  <span className="font-mono font-semibold text-amber-400">
                    {TIME_WASTING_LABELS[formTimeWasting - 1]}
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={formTimeWasting}
                  onChange={(e) => setFormTimeWasting(Number(e.target.value))}
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </div>
            </div>
          </div>

          {/* Tactical Instructions Checkboxes */}
          <div className="rounded-xl border border-white/10 bg-[#111726] p-4 space-y-3">
            <h3 className="font-semibold text-sm text-slate-200">Specific Team Instructions</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 text-xs">
              {[
                { label: 'Play Out of Defence', val: instPlayOut, set: setInstPlayOut },
                { label: 'Work Ball Into Box', val: instWorkBox, set: setInstWorkBox },
                { label: 'Shoot On Sight', val: instShootSight, set: setInstShootSight },
                { label: 'Hit Early Crosses', val: instEarlyCross, set: setInstEarlyCross },
                { label: 'Counter-Press', val: instCounterPress, set: setInstCounterPress },
                { label: 'Counter-Attack', val: instCounterAttack, set: setInstCounterAttack },
                { label: 'Low Block / Hold Shape', val: instLowBlock, set: setInstLowBlock },
                { label: 'Prevent Short GK Dist', val: instPreventGk, set: setInstPreventGk },
                { label: 'Offside Trap', val: instOffsideTrap, set: setInstOffsideTrap },
                { label: 'Run At Defence', val: instRunDefence, set: setInstRunDefence },
                { label: 'Overlap / Underlap', val: instOverlap, set: setInstOverlap },
              ].map(({ label, val, set }) => (
                <label
                  key={label}
                  className={`flex items-center gap-2 rounded-lg border p-2 cursor-pointer transition-colors ${
                    val
                      ? 'border-amber-400/40 bg-amber-400/10 text-slate-100'
                      : 'border-white/5 bg-[#0B0F17] text-slate-400 hover:text-white'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={val}
                    onChange={(e) => set(e.target.checked)}
                    className="rounded accent-amber-400 cursor-pointer"
                  />
                  <span className="font-medium text-[11px] leading-tight">{label}</span>
                </label>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Simulation Modifiers & Save Card */}
        <div className="space-y-4">
          <div className="rounded-xl border border-white/10 bg-[#121824] p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <span className="font-semibold text-sm text-slate-100">Engine Match Modifiers</span>
              <button
                type="button"
                onClick={handleComputeSuggestedModifiers}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-400 hover:text-sky-300"
                title="Calculate balanced modifiers based on chosen sliders & instructions"
              >
                <Wand2 className="h-3 w-3" />
                <span>Auto-Calc</span>
              </button>
            </div>

            <p className="text-xs text-slate-400 leading-relaxed">
              These modifiers adjust attack, midfield control, and defensive solidity during match simulation.
            </p>

            {/* Attack Modifier */}
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-300">Attack Weight (Chance Gen)</span>
                <span className="font-mono font-bold text-amber-400">
                  {modAtt > 0 ? `+${modAtt}` : modAtt}
                </span>
              </div>
              <input
                type="range"
                min={-4}
                max={4}
                value={modAtt}
                onChange={(e) => setModAtt(Number(e.target.value))}
                className="w-full accent-amber-400 cursor-pointer"
              />
            </div>

            {/* Midfield Modifier */}
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-300">Midfield Possession / Press</span>
                <span className="font-mono font-bold text-sky-400">
                  {modMid > 0 ? `+${modMid}` : modMid}
                </span>
              </div>
              <input
                type="range"
                min={-4}
                max={4}
                value={modMid}
                onChange={(e) => setModMid(Number(e.target.value))}
                className="w-full accent-sky-400 cursor-pointer"
              />
            </div>

            {/* Defence Modifier */}
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-300">Defensive Solidity</span>
                <span className="font-mono font-bold text-emerald-400">
                  {modDef > 0 ? `+${modDef}` : modDef}
                </span>
              </div>
              <input
                type="range"
                min={-4}
                max={4}
                value={modDef}
                onChange={(e) => setModDef(Number(e.target.value))}
                className="w-full accent-emerald-400 cursor-pointer"
              />
            </div>

            {/* Preferred Goal Types Badge */}
            <div className="rounded-lg bg-[#0B0F17] p-3 text-xs space-y-1.5">
              <span className="text-slate-400 font-medium block">Tendency Goal Types:</span>
              <div className="flex flex-wrap gap-1">
                {instCounterAttack && (
                  <span className="rounded bg-amber-400/15 text-amber-300 px-1.5 py-0.5 text-[10px] font-semibold border border-amber-400/30">
                    Counter
                  </span>
                )}
                {instEarlyCross && (
                  <span className="rounded bg-sky-400/15 text-sky-300 px-1.5 py-0.5 text-[10px] font-semibold border border-sky-400/30">
                    Header
                  </span>
                )}
                {instShootSight && (
                  <span className="rounded bg-purple-400/15 text-purple-300 px-1.5 py-0.5 text-[10px] font-semibold border border-purple-400/30">
                    Long Shot
                  </span>
                )}
                {instRunDefence && (
                  <span className="rounded bg-emerald-400/15 text-emerald-300 px-1.5 py-0.5 text-[10px] font-semibold border border-emerald-400/30">
                    Solo Run
                  </span>
                )}
                {instWorkBox && (
                  <span className="rounded bg-rose-400/15 text-rose-300 px-1.5 py-0.5 text-[10px] font-semibold border border-rose-400/30">
                    Tap-In
                  </span>
                )}
                {!instCounterAttack && !instEarlyCross && !instShootSight && !instRunDefence && !instWorkBox && (
                  <span className="rounded bg-white/10 text-slate-300 px-1.5 py-0.5 text-[10px] font-semibold">
                    Open Play
                  </span>
                )}
              </div>
            </div>

            {/* Save / Delete actions */}
            <div className="flex items-center gap-2 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={handleSave}
                disabled={!formName.trim()}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md bg-amber-400 py-2 text-xs font-semibold text-[#0B0F17] hover:bg-amber-300 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                <span>Save Tactical Style</span>
              </button>

              {!isDefaultBuiltIn && (
                <button
                  type="button"
                  onClick={() => {
                    if (confirm(`Delete tactical style "${selectedStyleName}"?`)) {
                      onDeleteStyle(selectedStyleName);
                      setSelectedStyleName(stylesList[0]?.name || 'Balanced');
                    }
                  }}
                  className="rounded-md border border-red-500/30 bg-red-500/10 p-2 text-red-300 hover:bg-red-500/20"
                  title="Delete this custom tactical style"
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
