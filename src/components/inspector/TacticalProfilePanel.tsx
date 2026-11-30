import { useMemo } from 'react';
import { Check, Minus, Sliders } from 'lucide-react';
import { getTacticalProfile, STYLE_FORMS, STYLE_MODS } from '../../engine/constants';
import type { StateFile, TacticalProfile } from '../../types/gcff';

interface TacticalProfilePanelProps {
  styleName: string;
  inFormation?: string;
  outFormation?: string;
  state?: StateFile;
  compact?: boolean;
}

const SLIDER_DEFS: Array<{
  key:
    | 'attackingWidth'
    | 'tempo'
    | 'passingDirectness'
    | 'defensiveLine'
    | 'pressingIntensity'
    | 'creativeFreedom'
    | 'timeWasting';
  label: string;
  scaleLabels: [string, string, string, string, string];
  effect: string;
}> = [
  {
    key: 'attackingWidth',
    label: 'Attacking Width',
    scaleLabels: ['Very Narrow', 'Narrow', 'Standard', 'Wide', 'Extremely Wide'],
    effect: 'Flank touch share, crosses & header threat',
  },
  {
    key: 'tempo',
    label: 'Tempo',
    scaleLabels: ['Much Lower', 'Lower', 'Standard', 'Higher', 'Much Higher'],
    effect: 'Match shot pace & 2nd-half stamina drain',
  },
  {
    key: 'passingDirectness',
    label: 'Passing Directness',
    scaleLabels: ['Much Shorter', 'Shorter', 'Standard', 'More Direct', 'Route One'],
    effect: 'Possession vs. fast vertical transitions',
  },
  {
    key: 'defensiveLine',
    label: 'Defensive Line',
    scaleLabels: ['Much Deeper', 'Deeper', 'Standard', 'Higher', 'Much Higher'],
    effect: 'Midfield compression & counter exposure',
  },
  {
    key: 'pressingIntensity',
    label: 'Pressing Intensity',
    scaleLabels: ['Less Urgent', 'Cautious', 'Standard', 'More Urgent', 'Gegenpress'],
    effect: 'High turnovers, foul rate & stamina load',
  },
  {
    key: 'creativeFreedom',
    label: 'Creative Freedom',
    scaleLabels: ['Very Disciplined', 'Disciplined', 'Balanced', 'Expressive', 'Very Expressive'],
    effect: 'Key passes & through-balls vs. structure',
  },
  {
    key: 'timeWasting',
    label: 'Time Wasting',
    scaleLabels: ['Never', 'Rarely', 'Situational', 'Frequently', 'Constantly'],
    effect: 'Kills late tempo & increases yellow risk',
  },
];

const INSTRUCTION_DEFS: Array<{
  key:
    | 'playOutOfDefence'
    | 'workBallIntoBox'
    | 'shootOnSight'
    | 'hitEarlyCrosses'
    | 'counterPress'
    | 'counterAttack'
    | 'lowBlock'
    | 'preventShortGkDistribution'
    | 'offsideTrap'
    | 'runAtDefence'
    | 'overlapUnderlap';
  label: string;
  phase: 'IP' | 'OOP' | 'TR';
}> = [
  { key: 'playOutOfDefence', label: 'Play Out of Defence', phase: 'IP' },
  { key: 'workBallIntoBox', label: 'Work Ball Into Box', phase: 'IP' },
  { key: 'shootOnSight', label: 'Shoot on Sight', phase: 'IP' },
  { key: 'hitEarlyCrosses', label: 'Hit Early Crosses', phase: 'IP' },
  { key: 'runAtDefence', label: 'Run at Defence', phase: 'IP' },
  { key: 'overlapUnderlap', label: 'Overlap / Underlap', phase: 'IP' },
  { key: 'counterPress', label: 'Counter-Press', phase: 'TR' },
  { key: 'counterAttack', label: 'Counter-Attack', phase: 'TR' },
  { key: 'lowBlock', label: 'Low Block', phase: 'OOP' },
  { key: 'preventShortGkDistribution', label: 'Prevent Short GK Dist.', phase: 'OOP' },
  { key: 'offsideTrap', label: 'Offside Trap', phase: 'OOP' },
];

export function TacticalProfilePanel({
  styleName,
  inFormation,
  outFormation,
  state,
  compact = false,
}: TacticalProfilePanelProps) {
  const { profile, mod, resolvedIn, resolvedOut } = useMemo(() => {
    const base = getTacticalProfile(styleName);
    const custom = state?.custom_tactical_styles?.[styleName];
    const merged: TacticalProfile = custom
      ? {
          attackingWidth: custom.attackingWidth ?? base.attackingWidth,
          tempo: custom.tempo ?? base.tempo,
          passingDirectness: custom.passingDirectness ?? base.passingDirectness,
          defensiveLine: custom.defensiveLine ?? base.defensiveLine,
          pressingIntensity: custom.pressingIntensity ?? base.pressingIntensity,
          creativeFreedom: custom.creativeFreedom ?? base.creativeFreedom,
          timeWasting: custom.timeWasting ?? base.timeWasting,
          playOutOfDefence: custom.playOutOfDefence ?? base.playOutOfDefence,
          workBallIntoBox: custom.workBallIntoBox ?? base.workBallIntoBox,
          shootOnSight: custom.shootOnSight ?? base.shootOnSight,
          hitEarlyCrosses: custom.hitEarlyCrosses ?? base.hitEarlyCrosses,
          counterPress: custom.counterPress ?? base.counterPress,
          counterAttack: custom.counterAttack ?? base.counterAttack,
          lowBlock: custom.lowBlock ?? base.lowBlock,
          preventShortGkDistribution:
            custom.preventShortGkDistribution ?? base.preventShortGkDistribution,
          offsideTrap: custom.offsideTrap ?? base.offsideTrap,
          runAtDefence: custom.runAtDefence ?? base.runAtDefence,
          overlapUnderlap: custom.overlapUnderlap ?? base.overlapUnderlap,
        }
      : base;

    const styleMod =
      STYLE_MODS[styleName] ||
      (custom && (custom.att !== undefined || custom.mid !== undefined || custom.def !== undefined)
        ? { att: custom.att ?? 0, mid: custom.mid ?? 0, def: custom.def ?? 0 }
        : null);

    const forms = STYLE_FORMS[styleName];
    return {
      profile: merged,
      mod: styleMod,
      resolvedIn: inFormation || custom?.in || forms?.in || '4-3-3',
      resolvedOut: outFormation || custom?.out || forms?.out || '4-4-2',
    };
  }, [styleName, inFormation, outFormation, state]);

  const activeInstructionsCount = INSTRUCTION_DEFS.filter((d) => profile[d.key]).length;

  return (
    <div className="rounded-lg border border-white/10 bg-[#121824] p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
        <div className="flex items-center gap-2">
          <Sliders className="h-3.5 w-3.5 text-amber-400" />
          <h4 className="font-display text-xs font-semibold uppercase tracking-wider text-slate-200">
            Tactical Engine Profile · {styleName}
          </h4>
        </div>
        <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-slate-400 tabular-nums">
          <span>
            IP: <strong className="text-slate-100">{resolvedIn}</strong>
          </span>
          <span>
            OOP: <strong className="text-sky-300">{resolvedOut}</strong>
          </span>
          {mod && (
            <span>
              ATT {mod.att >= 0 ? '+' : ''}
              {mod.att.toFixed(1)} · MID {mod.mid >= 0 ? '+' : ''}
              {mod.mid.toFixed(1)} · DEF {mod.def >= 0 ? '+' : ''}
              {mod.def.toFixed(1)}
            </span>
          )}
        </div>
      </div>

      {/* 7 Functional Sliders (1-5) */}
      <div className={`grid grid-cols-1 gap-3 ${compact ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-3'}`}>
        {SLIDER_DEFS.map((s) => {
          const val = Math.max(1, Math.min(5, Math.round(profile[s.key] ?? 3)));
          const label = s.scaleLabels[val - 1];
          return (
            <div key={s.key} className="rounded border border-white/10 bg-[#0B0F17]/75 px-3 py-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-slate-200">{s.label}</span>
                <span className="font-mono text-[11px] font-semibold text-amber-400 tabular-nums">
                  {val}/5 · {label}
                </span>
              </div>
              <div className="mt-2 grid grid-cols-5 gap-1">
                {[1, 2, 3, 4, 5].map((step) => (
                  <div
                    key={step}
                    className={`h-1.5 rounded-sm ${
                      step <= val
                        ? val >= 4
                          ? 'bg-amber-400'
                          : val <= 2
                          ? 'bg-sky-400'
                          : 'bg-emerald-400'
                        : 'bg-white/10'
                    }`}
                  />
                ))}
              </div>
              <div className="mt-1.5 text-[10px] text-slate-500">{s.effect}</div>
            </div>
          );
        })}
      </div>

      {/* 11 Specific Instructions */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-[11px] text-slate-400">
          <span className="font-semibold uppercase tracking-wider">
            Team Instructions ({activeInstructionsCount}/11 Active)
          </span>
          <span className="font-mono text-[10px] text-slate-500">
            IP = In Possession · TR = Transition · OOP = Out of Possession
          </span>
        </div>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-4">
          {INSTRUCTION_DEFS.map((inst) => {
            const active = Boolean(profile[inst.key]);
            return (
              <div
                key={inst.key}
                className={`flex items-center justify-between gap-2 rounded border px-2.5 py-1.5 text-[11px] ${
                  active
                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300 font-medium'
                    : 'border-white/5 bg-[#0B0F17]/40 text-slate-500'
                }`}
              >
                <span className="flex items-center gap-1.5 truncate">
                  {active ? (
                    <Check className="h-3 w-3 shrink-0 text-emerald-400" />
                  ) : (
                    <Minus className="h-3 w-3 shrink-0 text-slate-600" />
                  )}
                  <span className="truncate">{inst.label}</span>
                </span>
                <span className="font-mono text-[9px] text-slate-500 shrink-0">{inst.phase}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
