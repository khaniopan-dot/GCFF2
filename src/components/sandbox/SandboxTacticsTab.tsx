import { useState, useEffect } from 'react';
import { Plus, Save, Sliders, Trash2, Wand2 } from 'lucide-react';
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
  const dbFormationNames = Object.keys(database.formations || {});
  const availableFormations = dbFormationNames.length > 0 ? dbFormationNames : ['4-3-3', '4-4-2'];

  const [selectedStyleName, setSelectedStyleName] = useState<string>(stylesList[0]?.name || '');
  const [isDrafting, setIsDrafting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [formName, setFormName] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formWidth, setFormWidth] = useState(3);
  const [formTempo, setFormTempo] = useState(3);
  const [formDirectness, setFormDirectness] = useState(3);
  const [formDefLine, setFormDefLine] = useState(3);
  const [formPressing, setFormPressing] = useState(3);
  const [formCreative, setFormCreative] = useState(3);
  const [formTimeWasting, setFormTimeWasting] = useState(2);
  const [formInFormation, setFormInFormation] = useState(availableFormations[0] || '4-3-3');
  const [formOutFormation, setFormOutFormation] = useState(
    availableFormations[1] || availableFormations[0] || '4-4-2'
  );

  // Instructions
  const [instPlayOut, setInstPlayOut] = useState(true);
  const [instWorkBox, setInstWorkBox] = useState(false);
  const [instShootSight, setInstShootSight] = useState(false);
  const [instEarlyCross, setInstEarlyCross] = useState(false);
  const [instCounterPress, setInstCounterPress] = useState(false);
  const [instCounterAttack, setInstCounterAttack] = useState(false);
  const [instLowBlock, setInstLowBlock] = useState(false);
  const [instPreventGk, setInstPreventGk] = useState(false);
  const [instOffsideTrap, setInstOffsideTrap] = useState(false);
  const [instRunDefence, setInstRunDefence] = useState(false);
  const [instOverlap, setInstOverlap] = useState(false);

  // Modifiers
  const [modAtt, setModAtt] = useState(0);
  const [modMid, setModMid] = useState(0);
  const [modDef, setModDef] = useState(0);

  const loadStyleIntoForm = (s: CustomTacticalStyle) => {
    setFormName(s.name);
    setFormDesc(s.description || '');
    setFormWidth(s.attackingWidth || 3);
    setFormTempo(s.tempo || 3);
    setFormDirectness(s.passingDirectness || 3);
    setFormDefLine(s.defensiveLine || 3);
    setFormPressing(s.pressingIntensity || 3);
    setFormCreative(s.creativeFreedom || 3);
    setFormTimeWasting(s.timeWasting || 2);
    setFormInFormation(s.preferredInFormation || availableFormations[0] || '4-3-3');
    setFormOutFormation(
      s.preferredOutFormation || availableFormations[1] || availableFormations[0] || '4-4-2'
    );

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
  };

  useEffect(() => {
    if (isDrafting) return;
    if (selectedStyleName && database.tacticalStyles[selectedStyleName]) {
      loadStyleIntoForm(database.tacticalStyles[selectedStyleName]);
      setConfirmDelete(false);
    } else if (stylesList.length > 0) {
      setSelectedStyleName(stylesList[0].name);
      loadStyleIntoForm(stylesList[0]);
      setConfirmDelete(false);
    } else {
      setSelectedStyleName('');
      setConfirmDelete(false);
    }
  }, [database.id, selectedStyleName, database.tacticalStyles, isDrafting]);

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

    const existing = database.tacticalStyles[selectedStyleName];
    const updated: CustomTacticalStyle = {
      id: (!isDrafting && existing?.id) || `style_${Date.now()}`,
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
      preferredInFormation: formInFormation,
      preferredOutFormation: formOutFormation,
      modAtt,
      modMid,
      modDef,
    };

    onSaveStyle(cleanName, updated);
    setIsDrafting(false);
    setSelectedStyleName(cleanName);
  };

  const handleCreateNew = () => {
    const newName = `Custom Tactic ${stylesList.length + 1}`;
    setFormName(newName);
    setFormDesc('Custom tactical philosophy.');
    setFormWidth(3);
    setFormTempo(3);
    setFormDirectness(3);
    setFormDefLine(3);
    setFormPressing(3);
    setFormCreative(3);
    setFormTimeWasting(2);
    setFormInFormation(availableFormations[0] || '4-3-3');
    setFormOutFormation(availableFormations[1] || availableFormations[0] || '4-4-2');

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

    setConfirmDelete(false);
    setIsDrafting(true);
    setSelectedStyleName(newName);
  };

  const instructionOptions = [
    {
      label: 'Play Out of Defence',
      hint: '+Possession & midfield control; slight press vulnerability vs high traps',
      val: instPlayOut,
      set: setInstPlayOut,
    },
    {
      label: 'Work Ball Into Box',
      hint: 'Higher xG/shot & Tap-In goals; slightly fewer speculative shots',
      val: instWorkBox,
      set: setInstWorkBox,
    },
    {
      label: 'Shoot On Sight',
      hint: '+Shot volume & Long Shot goals; lower average xG per attempt',
      val: instShootSight,
      set: setInstShootSight,
    },
    {
      label: 'Hit Early Crosses',
      hint: '+Crossing volume & Header goals; bypasses crowded central blocks',
      val: instEarlyCross,
      set: setInstEarlyCross,
    },
    {
      label: 'Counter-Press',
      hint: '+Midfield regains & turnover xG; +second-half fatigue & tactical fouls',
      val: instCounterPress,
      set: setInstCounterPress,
    },
    {
      label: 'Counter-Attack',
      hint: '+Fast vertical transitions & Counter goals against high defensive lines',
      val: instCounterAttack,
      set: setInstCounterAttack,
    },
    {
      label: 'Low Block / Hold Shape',
      hint: '+Box defense & clean sheets; -possession share & attacking volume',
      val: instLowBlock,
      set: setInstLowBlock,
    },
    {
      label: 'Prevent Short GK Dist',
      hint: 'Presses GK build-up; penalizes opponent Play Out of Defence',
      val: instPreventGk,
      set: setInstPreventGk,
    },
    {
      label: 'Offside Trap',
      hint: 'Generates opponent offsides & turnover stops; counters Counter-Attack',
      val: instOffsideTrap,
      set: setInstOffsideTrap,
    },
    {
      label: 'Run At Defence',
      hint: '+Solo Run goals, dribbles, & fouls won inside the final third',
      val: instRunDefence,
      set: setInstRunDefence,
    },
    {
      label: 'Overlap / Underlap',
      hint: '+Fullback/winger assists & wide flank overloads',
      val: instOverlap,
      set: setInstOverlap,
    },
  ];

  return (
    <div className="p-6 space-y-6">
      {/* Header & Selector */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-100">
            Tactical Philosophy &amp; Instruction Sliders
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Every slider, instruction, and formation shift feeds directly into the live match engine.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {stylesList.length > 0 && (
            <select
              value={isDrafting ? '' : selectedStyleName}
              onChange={(e) => {
                setIsDrafting(false);
                setSelectedStyleName(e.target.value);
              }}
              className="rounded-md border border-white/10 bg-[#121824] px-3 py-1.5 text-xs font-semibold text-slate-100 focus:border-amber-400 focus:outline-none"
            >
              {isDrafting && <option value="">Editing Draft...</option>}
              {stylesList.map((s) => (
                <option key={s.name} value={s.name}>
                  {s.name}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={handleCreateNew}
            className="inline-flex items-center gap-1.5 rounded-md bg-amber-400 px-3.5 py-1.5 text-xs font-semibold text-[#0B0F17] hover:bg-amber-300 transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Tactic</span>
          </button>
        </div>
      </div>

      {stylesList.length === 0 && !isDrafting ? (
        <div className="rounded-xl border border-dashed border-white/15 bg-[#121824]/60 p-12 text-center">
          <Sliders className="mx-auto h-7 w-7 text-slate-500" />
          <div className="mt-2 text-sm font-semibold text-slate-200">No custom tactical styles yet</div>
          <p className="mt-1 text-xs text-slate-400 max-w-md mx-auto">
            This blank Sandbox database starts with zero preset tactics. Create a tactical style to customize sliders, team instructions, and formation pairings.
          </p>
          <button
            type="button"
            onClick={handleCreateNew}
            className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-amber-400 px-4 py-2 text-xs font-semibold text-[#0B0F17] hover:bg-amber-300 transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Create Tactical Style</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-6 items-start">
          {/* Left Column: Sliders & Instructions */}
          <div className="space-y-5">
            {/* Tactic Identity Name, Description & Preferred Formations */}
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
                <div>
                  <label className="block text-xs font-medium text-slate-300">
                    Preferred In-Possession Formation
                  </label>
                  <select
                    value={formInFormation}
                    onChange={(e) => setFormInFormation(e.target.value)}
                    className="mt-1 w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 font-mono text-xs text-emerald-300 focus:border-amber-400 focus:outline-none"
                  >
                    {availableFormations.map((f) => (
                      <option key={f} value={f}>
                        {dbFormationNames.length === 0 ? `${f} (Neutral Default)` : f}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300">
                    Preferred Out-of-Possession Formation
                  </label>
                  <select
                    value={formOutFormation}
                    onChange={(e) => setFormOutFormation(e.target.value)}
                    className="mt-1 w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 font-mono text-xs text-sky-300 focus:border-amber-400 focus:outline-none"
                  >
                    {availableFormations.map((f) => (
                      <option key={f} value={f}>
                        {dbFormationNames.length === 0 ? `${f} (Neutral Default)` : f}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* 7 Tactical Sliders */}
            <div className="rounded-xl border border-white/10 bg-[#111726] p-4 space-y-4">
              <h3 className="font-semibold text-sm text-slate-200 flex items-center gap-2">
                <Sliders className="h-4 w-4 text-amber-400" />
                <span>Core Tactical Sliders</span>
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-xs">
                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-slate-300">Attacking Width</span>
                    <span className="font-mono font-semibold text-amber-400 tabular-nums">
                      {WIDTH_LABELS[formWidth - 1]} ({formWidth}/5)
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
                  <div className="mt-0.5 text-[10px] text-slate-500">
                    Wide boosts flank wingers/fullbacks, headers, and stretches low blocks.
                  </div>
                </div>

                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-slate-300">Match Tempo</span>
                    <span className="font-mono font-semibold text-amber-400 tabular-nums">
                      {TEMPO_LABELS[formTempo - 1]} ({formTempo}/5)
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
                  <div className="mt-0.5 text-[10px] text-slate-500">
                    Higher tempo accelerates shots/transitions and second-half stamina drain.
                  </div>
                </div>

                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-slate-300">Passing Directness</span>
                    <span className="font-mono font-semibold text-amber-400 tabular-nums">
                      {DIRECTNESS_LABELS[formDirectness - 1]} ({formDirectness}/5)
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
                  <div className="mt-0.5 text-[10px] text-slate-500">
                    Shorter boosts possession &amp; xG/shot; Direct fuels vertical counters.
                  </div>
                </div>

                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-slate-300">Defensive Line</span>
                    <span className="font-mono font-semibold text-amber-400 tabular-nums">
                      {DEF_LINE_LABELS[formDefLine - 1]} ({formDefLine}/5)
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
                  <div className="mt-0.5 text-[10px] text-slate-500">
                    Higher squeezes midfield &amp; offsides, but leaves space behind for pace.
                  </div>
                </div>

                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-slate-300">Pressing Intensity</span>
                    <span className="font-mono font-semibold text-amber-400 tabular-nums">
                      {PRESS_LABELS[formPressing - 1]} ({formPressing}/5)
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
                  <div className="mt-0.5 text-[10px] text-slate-500">
                    Boosts high-turnover xG and disrupts opponent build-up; raises fouls/cards &amp; fatigue.
                  </div>
                </div>

                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-slate-300">Creative Freedom</span>
                    <span className="font-mono font-semibold text-amber-400 tabular-nums">
                      {CREATIVE_LABELS[formCreative - 1]} ({formCreative}/5)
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
                  <div className="mt-0.5 text-[10px] text-slate-500">
                    Expressive lifts high-Flair/Vision star ceiling, Solo Runs, and xG variance.
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <div className="flex justify-between mb-1">
                    <span className="text-slate-300">Game Management / Time Wasting</span>
                    <span className="font-mono font-semibold text-amber-400 tabular-nums">
                      {TIME_WASTING_LABELS[formTimeWasting - 1]} ({formTimeWasting}/5)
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
                  <div className="mt-0.5 text-[10px] text-slate-500">
                    Locks down shot pace and conserves stamina when protecting a lead, slightly elevating yellow cards.
                  </div>
                </div>
              </div>
            </div>

            {/* Tactical Instructions Checkboxes */}
            <div className="rounded-xl border border-white/10 bg-[#111726] p-4 space-y-3">
              <h3 className="font-semibold text-sm text-slate-200">Specific Team Instructions</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 text-xs">
                {instructionOptions.map(({ label, hint, val, set }) => (
                  <label
                    key={label}
                    className={`flex flex-col gap-1 rounded-lg border p-2.5 cursor-pointer transition-colors ${
                      val
                        ? 'border-amber-400/40 bg-amber-400/10 text-slate-100'
                        : 'border-white/5 bg-[#0B0F17] text-slate-400 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={val}
                        onChange={(e) => set(e.target.checked)}
                        className="rounded accent-amber-400 cursor-pointer shrink-0"
                      />
                      <span className="font-medium text-[11px] leading-tight">{label}</span>
                    </span>
                    <span className="text-[10px] leading-snug text-slate-500 pl-5">{hint}</span>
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
                Adjust base Attack, Midfield control, and Defensive ratings alongside your active sliders and formations ({formInFormation} / {formOutFormation}).
              </p>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-300">Attack Weight (Chance Gen)</span>
                  <span className="font-mono font-bold text-amber-400 tabular-nums">
                    {modAtt > 0 ? `+${modAtt}` : modAtt}
                  </span>
                </div>
                <input
                  type="range"
                  min={-4}
                  max={4}
                  step={0.5}
                  value={modAtt}
                  onChange={(e) => setModAtt(Number(e.target.value))}
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-300">Midfield Possession / Press</span>
                  <span className="font-mono font-bold text-sky-400 tabular-nums">
                    {modMid > 0 ? `+${modMid}` : modMid}
                  </span>
                </div>
                <input
                  type="range"
                  min={-4}
                  max={4}
                  step={0.5}
                  value={modMid}
                  onChange={(e) => setModMid(Number(e.target.value))}
                  className="w-full accent-sky-400 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-300">Defensive Solidity</span>
                  <span className="font-mono font-bold text-emerald-400 tabular-nums">
                    {modDef > 0 ? `+${modDef}` : modDef}
                  </span>
                </div>
                <input
                  type="range"
                  min={-4}
                  max={4}
                  step={0.5}
                  value={modDef}
                  onChange={(e) => setModDef(Number(e.target.value))}
                  className="w-full accent-emerald-400 cursor-pointer"
                />
              </div>

              <div className="rounded-lg bg-[#0B0F17] p-3 text-xs space-y-1.5">
                <span className="text-slate-400 font-medium block">Tendency Goal Types:</span>
                <div className="flex flex-wrap gap-1.5 text-[11px] font-medium text-slate-300">
                  {[
                    instCounterAttack && 'Counter',
                    instEarlyCross && 'Header',
                    instShootSight && 'Long Shot',
                    instRunDefence && 'Solo Run',
                    instWorkBox && 'Tap-In',
                  ]
                    .filter(Boolean)
                    .join(' · ') || 'Open Play'}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={!formName.trim()}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md bg-amber-400 py-2 text-xs font-semibold text-[#0B0F17] hover:bg-amber-300 disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>Save Tactical Style</span>
                </button>

                {isDrafting && (
                  <button
                    type="button"
                    onClick={() => setIsDrafting(false)}
                    className="rounded-md border border-white/10 px-3 py-2 text-xs text-slate-300 hover:text-white"
                  >
                    Cancel
                  </button>
                )}

                {!isDrafting && selectedStyleName && database.tacticalStyles[selectedStyleName] && (
                  confirmDelete ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          const target = selectedStyleName;
                          const remaining = stylesList.filter((s) => s.name !== target);
                          onDeleteStyle(target);
                          setSelectedStyleName(remaining[0]?.name || '');
                          setConfirmDelete(false);
                        }}
                        className="rounded bg-red-600 px-2.5 py-2 text-xs font-semibold text-white hover:bg-red-500"
                      >
                        Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="rounded border border-white/10 px-2 py-2 text-xs text-slate-400 hover:text-white"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="rounded-md border border-red-500/30 bg-red-500/10 p-2 text-red-300 hover:bg-red-500/20"
                      title="Delete this custom tactical style"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
