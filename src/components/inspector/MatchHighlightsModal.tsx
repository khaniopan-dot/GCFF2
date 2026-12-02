import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FastForward, Loader2, Pause, Play, RotateCcw, Tag, X } from 'lucide-react';
import {
  evaluateHighlightFrame,
  generateMatchHighlightsAsync,
  type HighlightFrameState,
  type LiveFormationSlot,
  type MatchHighlightScript,
} from '../../engine/highlights';
import type { MatchResult, StateFile } from '../../types/gcff';

interface MatchHighlightsModalProps {
  match: MatchResult;
  title?: string;
  state: StateFile;
  onClose: () => void;
}

const SPEED_PRESETS = [0.25, 0.5, 1, 2, 4] as const;

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [128, 128, 128];
  return [
    Number.parseInt(clean.slice(0, 2), 16) || 0,
    Number.parseInt(clean.slice(2, 4), 16) || 0,
    Number.parseInt(clean.slice(4, 6), 16) || 0,
  ];
}

function hexDistance(hexA: string, hexB: string): number {
  const [r1, g1, b1] = parseHexRgb(hexA);
  const [r2, g2, b2] = parseHexRgb(hexB);
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
}

function isLightHex(hex: string): boolean {
  const [r, g, b] = parseHexRgb(hex);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.62;
}

interface LiveFormationCardProps {
  clubName: string;
  clubShort: string;
  formation: string;
  slots: LiveFormationSlot[];
  fillColor: string;
  borderColor: string;
  side: 'H' | 'A';
}

function LiveFormationCard({
  clubName,
  clubShort,
  formation,
  slots,
  fillColor,
  borderColor,
  side,
}: LiveFormationCardProps) {
  const jerseyTextColor = isLightHex(fillColor) ? '#0B0F17' : '#F8FAFC';

  return (
    <div className="flex h-[320px] md:h-full md:min-h-0 flex-col rounded-xl border border-white/10 bg-[#111623] overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between gap-1.5 border-b border-white/10 bg-[#161C2C] px-2.5 py-1.5 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className="h-2.5 w-2.5 rounded-sm border border-white/25 shrink-0"
            style={{ backgroundColor: fillColor }}
          />
          <span className="truncate text-[11px] font-semibold text-slate-100" title={clubName}>
            {clubShort} Formation
          </span>
        </div>
        <span className="rounded border border-white/10 bg-[#0B0F17] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-300 shrink-0">
          {formation}
        </span>
      </div>

      {/* Vertical Half-Pitch Tactical Diagram */}
      <div className="relative flex-1 min-h-0 bg-gradient-to-b from-[#131926] to-[#0E131E] overflow-hidden">
        {/* Subtle Tactical Pitch Lines */}
        <div className="pointer-events-none absolute inset-2 rounded border border-white/[0.08]">
          <div className="absolute inset-x-0 top-1/2 border-t border-white/[0.06]" />
          <div className="absolute left-1/2 top-1/2 h-12 w-12 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/[0.06]" />
          <div className="absolute bottom-0 left-1/2 h-[18%] w-[56%] -translate-x-1/2 border-t border-x border-white/[0.08]" />
          <div className="absolute bottom-0 left-1/2 h-[7%] w-[26%] -translate-x-1/2 border-t border-x border-white/[0.08]" />
        </div>

        {/* 11 Live Player Slots (padded cleanly inside 7%..87% vertical band so top/bottom never clip) */}
        {slots.map((slot) => {
          const isGk = slot.slotPos === 'GK';
          const bg = isGk ? (side === 'H' ? '#701A3A' : '#1E293B') : fillColor;
          const bdr = isGk ? '#FBBF24' : borderColor;
          const numColor = isGk ? '#F8FAFC' : jerseyTextColor;
          const ratingTone =
            slot.liveRating >= 7.5
              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/35'
              : slot.liveRating >= 7.0
              ? 'bg-amber-400/20 text-amber-300 border-amber-400/35'
              : slot.liveRating < 6.1
              ? 'bg-red-500/20 text-red-300 border-red-400/35'
              : 'bg-[#0B0F17]/95 text-slate-200 border-white/15';

          const clampedX = Math.max(13, Math.min(87, slot.formX));
          const mappedY = 5 + slot.formY * 0.85;

          return (
            <div
              key={`${slot.slotPos}_${slot.jerseyNum}_${slot.name}`}
              style={{ left: `${clampedX}%`, top: `${mappedY}%` }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center select-none ${
                slot.isRedCarded ? 'opacity-45' : ''
              }`}
              title={`${slot.name} (${slot.slotPos}) · Rating ${slot.liveRating.toFixed(1)}`}
            >
              {/* Jersey Square */}
              <div className="relative">
                <div
                  className="flex h-5 w-5 items-center justify-center rounded border text-[9.5px] font-mono font-bold shadow-sm tabular-nums"
                  style={{
                    backgroundColor: bg,
                    borderColor: bdr,
                    color: numColor,
                  }}
                >
                  {slot.jerseyNum}
                </div>

                {slot.goals > 0 && (
                  <span className="absolute -right-1.5 -top-1 flex h-3 min-w-[12px] items-center justify-center rounded-full bg-amber-400 px-0.5 text-[7.5px] font-bold text-[#0B0F17] shadow">
                    {slot.goals > 1 ? slot.goals : 'G'}
                  </span>
                )}

                {slot.isRedCarded ? (
                  <span className="absolute -left-1 -top-1 h-2 w-1.5 rounded-[1px] bg-red-500 ring-1 ring-black/60" />
                ) : slot.yellow > 0 ? (
                  <span className="absolute -left-1 -top-1 h-2 w-1.5 rounded-[1px] bg-yellow-400 ring-1 ring-black/60" />
                ) : null}

                {slot.justSubbedIn && (
                  <span className="absolute -bottom-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-emerald-400 ring-1 ring-[#0B0F17]" />
                )}
              </div>

              {/* Rating + Pos Pill */}
              <div className="mt-0.5 flex items-center overflow-hidden rounded border border-white/10 bg-[#0B0F17]/95 text-[8.5px] leading-none shadow-sm">
                <span className={`px-1 py-[1.5px] font-mono font-bold tabular-nums border-r border-white/10 ${ratingTone}`}>
                  {slot.liveRating.toFixed(1)}
                </span>
                <span className="px-1 py-[1.5px] font-mono font-medium text-slate-300">
                  {slot.slotPos}
                </span>
              </div>

              {/* Player Surname */}
              <span className="mt-0.5 max-w-[66px] truncate rounded bg-[#0B0F17]/80 px-1 text-[8.5px] font-medium text-slate-200 leading-tight">
                {slot.shortName}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function MatchHighlightsModal({ match, title, state, onClose }: MatchHighlightsModalProps) {
  const [loadingStage, setLoadingStage] = useState('Initializing match feed...');
  const [loadingPct, setLoadingPct] = useState(10);
  const [script, setScript] = useState<MatchHighlightScript | null>(null);

  const [timeSec, setTimeSec] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [speed, setSpeed] = useState<number>(1);
  const [showNames, setShowNames] = useState<boolean>(true);
  const [pitchSize, setPitchSize] = useState<{ w: number; h: number }>({ w: 520, h: 336 });

  const pitchWrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const staticPitchCacheRef = useRef<{ key: string; canvas: HTMLCanvasElement } | null>(null);
  const speedRef = useRef(speed);
  const isPlayingRef = useRef(isPlaying);
  const showNamesRef = useRef(showNames);
  const timeRef = useRef(timeSec);

  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    showNamesRef.current = showNames;
  }, [showNames]);

  useEffect(() => {
    timeRef.current = timeSec;
  }, [timeSec]);

  // On-demand highlight generation when user clicks Watch Highlights
  useEffect(() => {
    let cancelled = false;
    setScript(null);
    setTimeSec(0);
    setIsPlaying(true);

    generateMatchHighlightsAsync(match, state, (stage, pct) => {
      if (!cancelled) {
        setLoadingStage(stage);
        setLoadingPct(pct);
      }
    }).then((built) => {
      if (!cancelled) {
        setScript(built);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [match, state]);

  // Escape key close
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Measure pitch container to compute exact 105:68 box without clipping or stretching
  useEffect(() => {
    const el = pitchWrapRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      const availW = Math.max(240, rect.width - 8);
      const availH = Math.max(155, rect.height - 8);
      const ratio = 105 / 68;
      let w = availW;
      let h = w / ratio;
      if (h > availH) {
        h = availH;
        w = h * ratio;
      }
      setPitchSize({ w: Math.floor(w), h: Math.floor(h) });
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [script]);

  const frame: HighlightFrameState | null = useMemo(() => {
    if (!script) return null;
    return evaluateHighlightFrame(script, timeSec);
  }, [script, timeSec]);

  // Distinct kit colors for 2D dot contrast
  const kitColors = useMemo(() => {
    if (!script) {
      return {
        hFill: '#f8fafc',
        hBorder: '#0f172a',
        aFill: '#f59e0b',
        aBorder: '#78350f',
      };
    }
    const hFill = script.homeColors.primary || '#f8fafc';
    const hBorder =
      script.homeColors.secondary === hFill ? '#0f172a' : script.homeColors.secondary || '#0f172a';
    let aFill = script.awayColors.primary || '#f59e0b';
    let aBorder =
      script.awayColors.secondary === aFill ? '#f8fafc' : script.awayColors.secondary || '#f8fafc';
    if (hexDistance(hFill, aFill) < 95) {
      aFill = isLightHex(hFill) ? '#d97706' : '#f8fafc';
      aBorder = isLightHex(aFill) ? '#0f172a' : '#f8fafc';
    }
    return { hFill, hBorder, aFill, aBorder };
  }, [script]);

  // Direct 60fps 2D pitch renderer using offscreen cached pitch background
  const drawFrameAt = useCallback(
    (targetTimeSec: number) => {
      const canvas = canvasRef.current;
      if (!canvas || !script) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const curFrame = evaluateHighlightFrame(script, targetTimeSec);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(240, pitchSize.w);
      const h = Math.max(155, pitchSize.h);

      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }

      const padX = Math.max(20, Math.round(w * 0.055));
      const padY = Math.max(12, Math.round(h * 0.055));
      const pw = w - padX * 2;
      const ph = h - padY * 2;
      const px = (lx: number) => padX + (lx / 100) * pw;
      const py = (ly: number) => padY + (ly / 64) * ph;
      const goalH = (9.8 / 64) * ph;

      // Build or reuse static pitch canvas
      const cacheKey = `${w}:${h}:${dpr}:${script.homeShort}:${script.awayShort}:${kitColors.hFill}:${kitColors.aFill}`;
      let staticEntry = staticPitchCacheRef.current;
      if (!staticEntry || staticEntry.key !== cacheKey) {
        const offscreen = document.createElement('canvas');
        offscreen.width = w * dpr;
        offscreen.height = h * dpr;
        const octx = offscreen.getContext('2d');
        if (octx) {
          octx.scale(dpr, dpr);

          // Outer grass apron
          octx.fillStyle = '#0F452E';
          octx.fillRect(0, 0, w, h);

          // Mowing stripes across pitch (10 bands)
          const bandW = pw / 10;
          for (let i = 0; i < 10; i++) {
            octx.fillStyle = i % 2 === 0 ? '#113F2B' : '#0E3624';
            octx.fillRect(padX + i * bandW, padY, bandW + 0.5, ph);
          }

          // Rotated endline team codes (Left = Home, Right = Away)
          octx.save();
          octx.font = `700 ${Math.max(9, Math.round(h * 0.042))}px ui-monospace, SFMono-Regular, Menlo, monospace`;
          octx.fillStyle = 'rgba(248, 250, 252, 0.8)';
          octx.textAlign = 'center';
          octx.textBaseline = 'middle';

          octx.save();
          octx.translate(padX * 0.48, h / 2);
          octx.rotate(-Math.PI / 2);
          octx.fillText(script.homeShort, 0, 0);
          octx.restore();

          octx.save();
          octx.translate(w - padX * 0.48, h / 2);
          octx.rotate(Math.PI / 2);
          octx.fillText(script.awayShort, 0, 0);
          octx.restore();
          octx.restore();

          // Pitch markings
          octx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
          octx.lineWidth = 1.3;
          octx.strokeRect(padX, padY, pw, ph);

          // Halfway line & center circle
          octx.beginPath();
          octx.moveTo(px(50), padY);
          octx.lineTo(px(50), padY + ph);
          octx.stroke();

          const centerR = (9.15 / 64) * ph;
          octx.beginPath();
          octx.arc(px(50), py(32), centerR, 0, Math.PI * 2);
          octx.stroke();

          octx.fillStyle = 'rgba(255,255,255,0.6)';
          octx.beginPath();
          octx.arc(px(50), py(32), 2.2, 0, Math.PI * 2);
          octx.fill();

          // Penalty Boxes & 6-Yard Boxes
          const boxW = (16.5 / 100) * pw;
          const boxH = (40.3 / 64) * ph;
          const sixW = (5.5 / 100) * pw;
          const sixH = (18.3 / 64) * ph;

          octx.strokeRect(padX, py(32) - boxH / 2, boxW, boxH);
          octx.strokeRect(padX, py(32) - sixH / 2, sixW, sixH);
          octx.beginPath();
          octx.arc(px(11), py(32), 2, 0, Math.PI * 2);
          octx.fill();
          octx.beginPath();
          octx.arc(px(11), py(32), centerR, -0.64, 0.64);
          octx.stroke();

          octx.strokeRect(padX + pw - boxW, py(32) - boxH / 2, boxW, boxH);
          octx.strokeRect(padX + pw - sixW, py(32) - sixH / 2, sixW, sixH);
          octx.beginPath();
          octx.arc(px(89), py(32), 2, 0, Math.PI * 2);
          octx.fill();
          octx.beginPath();
          octx.arc(px(89), py(32), centerR, Math.PI - 0.64, Math.PI + 0.64);
          octx.stroke();

          // Goal nets
          const netDepth = Math.max(6, Math.round(padX * 0.35));
          octx.strokeStyle = 'rgba(255,255,255,0.6)';
          octx.fillStyle = 'rgba(255,255,255,0.08)';
          octx.fillRect(padX - netDepth, py(32) - goalH / 2, netDepth, goalH);
          octx.strokeRect(padX - netDepth, py(32) - goalH / 2, netDepth, goalH);
          octx.fillRect(padX + pw, py(32) - goalH / 2, netDepth, goalH);
          octx.strokeRect(padX + pw, py(32) - goalH / 2, netDepth, goalH);

          // Corner kit dots
          const cornerR = Math.max(5, Math.min(7.5, padX * 0.28));
          octx.beginPath();
          octx.arc(padX * 0.48, h - padY * 0.72, cornerR, 0, Math.PI * 2);
          octx.fillStyle = kitColors.hFill;
          octx.fill();
          octx.lineWidth = 1.3;
          octx.strokeStyle = 'rgba(255,255,255,0.75)';
          octx.stroke();

          octx.beginPath();
          octx.arc(w - padX * 0.48, h - padY * 0.72, cornerR, 0, Math.PI * 2);
          octx.fillStyle = kitColors.aFill;
          octx.fill();
          octx.stroke();
        }
        staticEntry = { key: cacheKey, canvas: offscreen };
        staticPitchCacheRef.current = staticEntry;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.drawImage(staticEntry.canvas, 0, 0, w, h);

      // Goal flash glow
      if (curFrame.banner?.kind === 'G') {
        ctx.fillStyle = 'rgba(251, 191, 36, 0.22)';
        ctx.fillRect(
          curFrame.banner.side === 'H' ? padX + pw - 20 : padX,
          py(32) - goalH / 2 - 8,
          20,
          goalH + 16
        );
      }

      const dotRadius = Math.max(6.5, Math.min(10.5, pw * 0.02));
      const bx = px(curFrame.ballX);
      const by = py(curFrame.ballY);
      const namesVisible = showNamesRef.current;

      // Draw crisp active pass / cross / throw / shot trajectory & target reticle
      if (curFrame.activePass) {
        const ap = curFrame.activePass;
        const fx = px(ap.fromX);
        const fy = py(ap.fromY);
        const tx = px(ap.toX);
        const ty = py(ap.toY);
        const isShot = ap.kind === 'shot';
        const lineColor = isShot
          ? 'rgba(251, 191, 36, 0.92)'
          : ap.side === 'H'
          ? 'rgba(248, 250, 252, 0.82)'
          : 'rgba(56, 189, 248, 0.85)';

        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(tx, ty);
        ctx.strokeStyle = isShot ? 'rgba(251, 191, 36, 0.35)' : 'rgba(255, 255, 255, 0.34)';
        ctx.lineWidth = 1.3;
        ctx.stroke();
        ctx.restore();

        const grad = ctx.createLinearGradient(fx, fy, bx, by);
        grad.addColorStop(0, 'rgba(255,255,255,0.08)');
        grad.addColorStop(1, lineColor);
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.lineTo(bx, by);
        ctx.strokeStyle = grad;
        ctx.lineWidth = isShot ? 2.6 : 2.1;
        ctx.stroke();

        if (!isShot) {
          ctx.save();
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.arc(tx, ty, dotRadius + 4.5, 0, Math.PI * 2);
          ctx.strokeStyle = lineColor;
          ctx.lineWidth = 1.4;
          ctx.stroke();
          ctx.restore();
        }
      }

      // Draw Referee Dot
      {
        const rx = px(curFrame.referee.x);
        const ry = py(curFrame.referee.y);
        const rr = Math.max(4.8, dotRadius * 0.74);

        ctx.beginPath();
        ctx.arc(rx, ry + 1.2, rr, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(rx, ry, rr, 0, Math.PI * 2);
        ctx.fillStyle = '#0F172A';
        ctx.fill();
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = curFrame.referee.whistle ? '#FACC15' : '#CBD5E1';
        ctx.stroke();

        ctx.font = `700 ${Math.max(6, Math.round(rr * 0.8))}px ui-sans-serif, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#FACC15';
        ctx.fillText('R', rx, ry + 0.4);

        if (curFrame.referee.card) {
          ctx.fillStyle = curFrame.referee.card === 'R' ? '#EF4444' : '#FACC15';
          ctx.fillRect(rx + rr + 1.5, ry - rr - 4, 5.5, 7.5);
          ctx.strokeStyle = '#0B0F17';
          ctx.lineWidth = 0.8;
          ctx.strokeRect(rx + rr + 1.5, ry - rr - 4, 5.5, 7.5);
        }
      }

      // Draw 22 numbered player dots scaled proportionally to pitch width
      for (const dot of curFrame.dots) {
        const dx = px(dot.x);
        const dy = py(dot.y);
        const isGk = dot.slotPos === 'GK';
        const fill =
          dot.side === 'H'
            ? isGk
              ? '#9D174D'
              : kitColors.hFill
            : isGk
            ? '#1E293B'
            : kitColors.aFill;
        const border =
          dot.side === 'H'
            ? isGk
              ? '#FDE047'
              : kitColors.hBorder
            : isGk
            ? '#38BDF8'
            : kitColors.aBorder;

        if (dot.hasBall) {
          ctx.beginPath();
          ctx.arc(dx, dy, dotRadius + 5.5, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(251, 191, 36, 0.16)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.96)';
          ctx.lineWidth = 2.1;
          ctx.stroke();

          const dirAngle = Math.atan2(dot.vy, dot.vx);
          const chevR = dotRadius + 8.5;
          const cxTip = dx + Math.cos(dirAngle) * chevR;
          const cyTip = dy + Math.sin(dirAngle) * chevR;
          ctx.beginPath();
          ctx.moveTo(cxTip, cyTip);
          ctx.lineTo(
            dx + Math.cos(dirAngle - 0.35) * (dotRadius + 5),
            dy + Math.sin(dirAngle - 0.35) * (dotRadius + 5)
          );
          ctx.lineTo(
            dx + Math.cos(dirAngle + 0.35) * (dotRadius + 5),
            dy + Math.sin(dirAngle + 0.35) * (dotRadius + 5)
          );
          ctx.closePath();
          ctx.fillStyle = '#FBBF24';
          ctx.fill();
        } else if (dot.isReceivingPass) {
          ctx.beginPath();
          ctx.arc(dx, dy, dotRadius + 3.2, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.82)';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        } else if (dot.justSubbedIn) {
          ctx.beginPath();
          ctx.arc(dx, dy, dotRadius + 3, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(52, 211, 153, 0.9)';
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }

        if (dot.actionTag === 'Y' || dot.actionTag === 'R') {
          ctx.beginPath();
          ctx.arc(dx, dy, dotRadius + 4.5, 0, Math.PI * 2);
          ctx.strokeStyle = dot.actionTag === 'R' ? '#EF4444' : '#FACC15';
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        ctx.beginPath();
        ctx.arc(dx, dy + 1.5, dotRadius, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(dx, dy, dotRadius, 0, Math.PI * 2);
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = border;
        ctx.stroke();

        ctx.font = `700 ${Math.max(7.5, Math.round(dotRadius * 0.92))}px ui-sans-serif, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = isGk ? '#F8FAFC' : isLightHex(fill) ? '#0B0F17' : '#F8FAFC';
        ctx.fillText(String(dot.jerseyNum), dx, dy + 0.5);

        if (dot.card === 'Y' || dot.card === 'R') {
          ctx.fillStyle = dot.card === 'R' ? '#EF4444' : '#FACC15';
          ctx.fillRect(dx + dotRadius - 2.5, dy - dotRadius - 1.5, 4, 5.5);
        }

        if (namesVisible || dot.hasBall || dot.isReceivingPass || dot.actionTag) {
          ctx.font = `${dot.hasBall ? '700' : '600'} ${Math.max(8, Math.round(dotRadius * 0.95))}px ui-sans-serif, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          const label = dot.shortName;
          const textW = ctx.measureText(label).width;
          ctx.fillStyle = dot.hasBall ? 'rgba(180, 83, 9, 0.92)' : 'rgba(11, 15, 23, 0.78)';
          ctx.fillRect(dx - textW / 2 - 2.5, dy + dotRadius + 1.5, textW + 5, 10);
          ctx.fillStyle = dot.hasBall ? '#FEF3C7' : dot.isReceivingPass ? '#BAE6FD' : '#E2E8F0';
          ctx.fillText(label, dx, dy + dotRadius + 2);
        }
      }

      // Draw Soccer Ball with loft shadow separation
      const ballR = Math.max(3.8, Math.min(4.8, dotRadius * 0.5)) * (1 + curFrame.ballHeight * 0.38);
      const loftOffset = curFrame.ballHeight * 6.5;
      ctx.beginPath();
      ctx.arc(bx + 1.2, by + 2 + loftOffset * 0.85, ballR * 0.9, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(0,0,0,${0.48 - curFrame.ballHeight * 0.16})`;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(bx, by - loftOffset, ballR, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = '#0F172A';
      ctx.stroke();

      ctx.restore();
    },
    [script, kitColors, pitchSize]
  );

  // 60fps direct canvas playback loop with ~13Hz React UI sync
  useEffect(() => {
    if (!script) return;
    let rafId = 0;
    let lastTs = performance.now();
    let lastUiSyncTs = 0;

    drawFrameAt(timeRef.current);

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;

      if (isPlayingRef.current) {
        const nextT = timeRef.current + dt * speedRef.current * 100;
        if (nextT >= script.totalDurationSec) {
          timeRef.current = script.totalDurationSec;
          drawFrameAt(script.totalDurationSec);
          setTimeSec(script.totalDurationSec);
          setIsPlaying(false);
        } else {
          timeRef.current = nextT;
          drawFrameAt(nextT);
          if (now - lastUiSyncTs >= 75) {
            lastUiSyncTs = now;
            setTimeSec(nextT);
          }
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [script, drawFrameAt]);

  // Redraw immediately on pause/scrub/resize/name-toggle
  useEffect(() => {
    if (!isPlayingRef.current) {
      drawFrameAt(timeRef.current);
    }
  }, [drawFrameAt, timeSec, showNames]);

  const visibleEvents = useMemo(() => {
    if (!script) return [];
    return script.events.filter((e) => e.timeSec <= timeSec && e.kind !== 'MISS').reverse();
  }, [script, timeSec]);

  const keyEventsForSkip = useMemo(() => {
    if (!script) return [];
    return script.events.filter((e) =>
      ['G', 'SAVE', 'R', 'Y', 'S', 'T', 'PEN_GOAL', 'PEN_MISS'].includes(e.kind)
    );
  }, [script]);

  const handleJumpNextEvent = () => {
    if (!script) return;
    const next = keyEventsForSkip.find((e) => e.timeSec > timeSec + 8);
    if (next) {
      const target = Math.max(0, next.timeSec - 135);
      setTimeSec(target);
      timeRef.current = target;
      setIsPlaying(true);
    } else {
      setTimeSec(script.totalDurationSec);
      timeRef.current = script.totalDurationSec;
      setIsPlaying(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/85 p-2 sm:p-3"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-full max-h-[96vh] w-full max-w-[1440px] flex-col overflow-hidden rounded-xl border border-white/15 bg-[#0B0F17] shadow-2xl"
      >
        {/* PHASE 1: ON-DEMAND HIGHLIGHT LOADING SCREEN */}
        {!script || !frame ? (
          <>
            <div className="flex items-center justify-between border-b border-white/10 bg-[#111622] px-4 py-2.5 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <span className="text-xs font-semibold text-amber-400 whitespace-nowrap shrink-0">
                  2D Match Highlights
                </span>
                {title && (
                  <>
                    <span className="text-slate-600">·</span>
                    <span className="truncate text-xs text-slate-300">{title}</span>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-md border border-white/10 p-1.5 text-slate-400 hover:bg-white/[0.06] hover:text-white shrink-0"
                aria-label="Close match highlights"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
              <div className="w-full max-w-md rounded-xl border border-white/10 bg-[#121824] p-7">
                <div className="flex items-center justify-center gap-4 mb-5">
                  <span className="font-display text-base font-bold text-slate-100">{match.h}</span>
                  <span className="rounded border border-white/15 bg-[#0B0F17] px-3 py-1 font-mono text-sm font-bold text-amber-400 tabular-nums">
                    {match.sc}
                  </span>
                  <span className="font-display text-base font-bold text-slate-100">{match.a}</span>
                </div>

                <div className="flex items-center justify-center gap-2 text-sm font-medium text-slate-200">
                  <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
                  <span>Generating 2D Highlights</span>
                </div>
                <p className="mt-2 text-xs text-slate-400">{loadingStage}</p>

                <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full bg-amber-400 transition-all duration-200"
                    style={{ width: `${loadingPct}%` }}
                  />
                </div>
                <div className="mt-1.5 font-mono text-[11px] text-slate-500 tabular-nums">
                  {loadingPct}%
                </div>
              </div>
            </div>
          </>
        ) : (
          /* PHASE 2: FM-STYLE 3-COLUMN LIVE BROADCAST THEATER */
          <div className="flex flex-1 min-h-0 flex-col overflow-hidden bg-gradient-to-b from-[#180E22] via-[#0E121D] to-[#0A0E16]">
            {/* TOP BAR: Compact Single-Row Transport + Scorebug + Speed + Close */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#101522]/95 px-3 py-1.5 shrink-0">
              {/* Left: Transport */}
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (timeSec >= script.totalDurationSec) {
                      setTimeSec(0);
                      timeRef.current = 0;
                      setIsPlaying(true);
                    } else {
                      setIsPlaying((p) => !p);
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded bg-amber-400 px-2 py-1 text-[11px] font-semibold text-[#0B0F17] hover:bg-amber-300 whitespace-nowrap shrink-0"
                >
                  {isPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                  {isPlaying ? 'Pause' : timeSec >= script.totalDurationSec ? 'Replay' : 'Play'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setTimeSec(0);
                    timeRef.current = 0;
                    setIsPlaying(true);
                  }}
                  className="inline-flex items-center gap-1 rounded border border-white/10 bg-[#0B0F17] px-2 py-1 text-[11px] text-slate-300 hover:text-white whitespace-nowrap shrink-0"
                  title="Restart highlights"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span className="hidden lg:inline">Restart</span>
                </button>

                <button
                  type="button"
                  onClick={handleJumpNextEvent}
                  className="inline-flex items-center gap-1 rounded border border-white/10 bg-[#0B0F17] px-2 py-1 text-[11px] text-slate-300 hover:text-white whitespace-nowrap shrink-0"
                  title="Jump to next key highlight event"
                >
                  <FastForward className="h-3 w-3 text-amber-400" />
                  <span className="hidden lg:inline">Next</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowNames((s) => !s)}
                  className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] whitespace-nowrap shrink-0 ${
                    showNames
                      ? 'border-amber-400/40 bg-amber-400/10 text-amber-300'
                      : 'border-white/10 bg-[#0B0F17] text-slate-400 hover:text-white'
                  }`}
                  title="Toggle player names on pitch"
                >
                  <Tag className="h-3 w-3" />
                  <span className="hidden xl:inline">Names</span>
                </button>
              </div>

              {/* Center: Broadcast Scorebug */}
              <div className="flex items-center gap-2 rounded border border-white/15 bg-[#0B0F17] px-2.5 py-0.5 shrink-0">
                <span className="font-mono text-[11px] font-bold text-amber-400 tabular-nums pr-1.5 border-r border-white/10">
                  {frame.clockDisplay}
                </span>

                <div className="flex items-center gap-1.5">
                  <span className="hidden xl:inline text-xs font-semibold text-slate-200 max-w-[120px] truncate">
                    {script.homeClubName}
                  </span>
                  <span className="xl:hidden font-mono text-[11px] font-bold text-slate-100">
                    {script.homeShort}
                  </span>
                  <span
                    className="h-3 w-3 rounded-sm border border-white/25 shrink-0"
                    style={{ backgroundColor: kitColors.hFill }}
                  />
                </div>

                <div className="flex items-center gap-1 rounded bg-[#151C2C] px-2 py-0.5 font-mono text-xs font-bold text-white tabular-nums">
                  <span>{frame.homeGoals}</span>
                  <span className="text-slate-500">:</span>
                  <span>{frame.awayGoals}</span>
                  {frame.penState.active && (
                    <span className="ml-1 text-[10px] text-amber-400">
                      ({frame.penState.homeScore}-{frame.penState.awayScore}p)
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <span
                    className="h-3 w-3 rounded-sm border border-white/25 shrink-0"
                    style={{ backgroundColor: kitColors.aFill }}
                  />
                  <span className="hidden xl:inline text-xs font-semibold text-slate-200 max-w-[120px] truncate">
                    {script.awayClubName}
                  </span>
                  <span className="xl:hidden font-mono text-[11px] font-bold text-slate-100">
                    {script.awayShort}
                  </span>
                </div>

                <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                  {frame.phase}
                </span>
              </div>

              {/* Right: Speed Control 0.25x–4x + Close */}
              <div className="flex items-center gap-1.5 shrink-0">
                <div className="flex items-center gap-1.5 rounded border border-white/10 bg-[#0B0F17] px-2 py-0.5">
                  <input
                    type="range"
                    min={0.25}
                    max={4}
                    step={0.25}
                    value={speed}
                    onChange={(e) => setSpeed(Number(e.target.value))}
                    aria-label="Playback speed 0.25x to 4x"
                    className="w-14 sm:w-18 accent-amber-400 cursor-pointer"
                  />
                  <span className="w-10 text-right font-mono text-[11px] font-bold text-amber-400 tabular-nums">
                    {speed}x
                  </span>
                  <div className="hidden sm:flex items-center gap-0.5 pl-1 border-l border-white/10">
                    {SPEED_PRESETS.map((sp) => (
                      <button
                        key={sp}
                        type="button"
                        onClick={() => setSpeed(sp)}
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] tabular-nums whitespace-nowrap ${
                          speed === sp
                            ? 'bg-amber-400 text-[#0B0F17] font-bold'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {sp}x
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  className="rounded border border-white/10 bg-[#0B0F17] p-1 text-slate-400 hover:bg-white/[0.06] hover:text-white shrink-0"
                  aria-label="Close match highlights"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* ALWAYS-VISIBLE TIMELINE SCRUBBER STRIP */}
            <div className="flex items-center gap-2.5 border-b border-white/10 bg-[#0C1019] px-3 py-1 shrink-0">
              <span className="w-8 font-mono text-[11px] font-semibold text-amber-400 tabular-nums">
                {frame.minuteDisplay}&apos;
              </span>
              <div className="relative flex-1 flex items-center">
                <input
                  type="range"
                  min={0}
                  max={script.totalDurationSec}
                  step={5}
                  value={Math.round(timeSec)}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setTimeSec(v);
                    timeRef.current = v;
                  }}
                  aria-label="Match timeline scrubber"
                  className="w-full h-1.5 accent-amber-400 cursor-pointer"
                />
                <div className="pointer-events-none absolute inset-x-1 top-1/2 -translate-y-1/2 h-2">
                  {script.events
                    .filter((e) => e.kind === 'G' || e.kind === 'R')
                    .map((ev) => (
                      <span
                        key={ev.id}
                        style={{ left: `${(ev.timeSec / script.totalDurationSec) * 100}%` }}
                        className={`absolute -top-1.5 h-2 w-1 rounded-full ${
                          ev.kind === 'G' ? 'bg-amber-400' : 'bg-red-500'
                        }`}
                        title={`${ev.kind === 'G' ? 'Goal' : 'Red Card'} ${ev.minute}' ${ev.primaryPlayer}`}
                      />
                    ))}
                </div>
              </div>
              <span className="w-9 text-right font-mono text-[11px] text-slate-400 tabular-nums">
                {script.hasPenalties ? 'PEN' : script.hasExtraTime ? "120'" : "90'"}
              </span>
            </div>

            {/* 3-COLUMN FM BROADCAST STAGE (side-by-side at md+ >=768px, clean vertical scroll stack <768px) */}
            <div className="flex-1 min-h-0 flex flex-col md:grid md:grid-cols-[185px_minmax(0,1fr)_185px] lg:grid-cols-[215px_minmax(0,1fr)_215px] xl:grid-cols-[245px_minmax(0,1fr)_245px] gap-2 p-2 overflow-y-auto md:overflow-hidden">
              {/* LEFT: HOME FORMATION CARD */}
              <div className="order-2 md:order-1 shrink-0 md:min-h-0 md:h-full">
                <LiveFormationCard
                  clubName={script.homeClubName}
                  clubShort={script.homeShort}
                  formation={frame.homeFormation || script.homeFormation}
                  slots={frame.homeFormationSlots}
                  fillColor={kitColors.hFill}
                  borderColor={kitColors.hBorder}
                  side="H"
                />
              </div>

              {/* CENTER: TOP (STATS + EVENTS) & BOTTOM (FULL 2D PITCH) */}
              <div className="order-1 md:order-2 flex flex-col gap-2 shrink-0 md:min-h-0 md:h-full">
                {/* Top Split: Match Stats + Match Events */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 shrink-0">
                  {/* Match Stats Card */}
                  <div className="rounded-xl border border-white/10 bg-[#111623] px-3 py-2 flex flex-col justify-between">
                    <div className="flex items-center justify-between border-b border-white/10 pb-1 mb-1.5">
                      <div className="flex items-center gap-1">
                        <span
                          className="h-2.5 w-2.5 rounded-sm border border-white/25"
                          style={{ backgroundColor: kitColors.hFill }}
                        />
                        <span className="font-mono text-[10.5px] font-bold text-slate-100">
                          {script.homeShort}
                        </span>
                      </div>
                      <span className="text-[10.5px] font-semibold text-slate-300">Match Stats</span>
                      <div className="flex items-center gap-1">
                        <span className="font-mono text-[10.5px] font-bold text-slate-100">
                          {script.awayShort}
                        </span>
                        <span
                          className="h-2.5 w-2.5 rounded-sm border border-white/25"
                          style={{ backgroundColor: kitColors.aFill }}
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      {[
                        {
                          label: 'Shots',
                          h: String(frame.homeShots),
                          a: String(frame.awayShots),
                          pct:
                            frame.homeShots + frame.awayShots > 0
                              ? (frame.homeShots / (frame.homeShots + frame.awayShots)) * 100
                              : 50,
                        },
                        {
                          label: 'Shots On Target',
                          h: String(frame.homeSot),
                          a: String(frame.awaySot),
                          pct:
                            frame.homeSot + frame.awaySot > 0
                              ? (frame.homeSot / (frame.homeSot + frame.awaySot)) * 100
                              : 50,
                        },
                        {
                          label: 'xG',
                          h: frame.homeXg.toFixed(2),
                          a: frame.awayXg.toFixed(2),
                          pct:
                            frame.homeXg + frame.awayXg > 0
                              ? (frame.homeXg / (frame.homeXg + frame.awayXg)) * 100
                              : 50,
                        },
                        {
                          label: 'Possession',
                          h: `${frame.homePossPct}%`,
                          a: `${frame.awayPossPct}%`,
                          pct: frame.homePossPct,
                        },
                      ].map((row) => (
                        <div key={row.label}>
                          <div className="flex items-center justify-between text-[10.5px] leading-tight mb-0.5">
                            <span className="font-mono font-semibold text-slate-100 tabular-nums w-9">
                              {row.h}
                            </span>
                            <span className="text-[10px] text-slate-400">{row.label}</span>
                            <span className="font-mono font-semibold text-slate-100 tabular-nums w-9 text-right">
                              {row.a}
                            </span>
                          </div>
                          <div className="flex h-1 w-full overflow-hidden rounded-full bg-white/10">
                            <div
                              className="h-full transition-all duration-150"
                              style={{ width: `${row.pct}%`, backgroundColor: kitColors.hFill }}
                            />
                            <div
                              className="h-full transition-all duration-150"
                              style={{ width: `${100 - row.pct}%`, backgroundColor: kitColors.aFill }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Match Events Card */}
                  <div className="rounded-xl border border-white/10 bg-[#111623] px-3 py-2 flex flex-col">
                    <div className="flex items-center justify-between border-b border-white/10 pb-1 mb-1 shrink-0">
                      <span className="font-mono text-[10.5px] font-bold text-slate-100">
                        {script.homeShort}
                      </span>
                      <span className="font-mono text-[11px] font-bold text-amber-400 tabular-nums">
                        {frame.homeGoals} : {frame.awayGoals}
                        {frame.penState.active && (
                          <span className="ml-1 text-[10px] text-sky-300">
                            ({frame.penState.homeScore}-{frame.penState.awayScore}p)
                          </span>
                        )}
                      </span>
                      <span className="font-mono text-[10.5px] font-bold text-slate-100">
                        {script.awayShort}
                      </span>
                    </div>

                    {script.hasPenalties && (
                      <div className="mb-1 flex items-center justify-between gap-2 rounded bg-[#0B0F17] px-2 py-0.5 text-[10px] shrink-0">
                        <div className="flex items-center gap-1">
                          {Array.from({ length: Math.max(5, frame.penState.homeKicks.length) }).map(
                            (_, idx) => {
                              const st = frame.penState.homeKicks[idx];
                              return (
                                <span
                                  key={idx}
                                  className={`h-2 w-2 rounded-full border ${
                                    st === 'scored'
                                      ? 'bg-emerald-400 border-emerald-300'
                                      : st === 'missed'
                                      ? 'bg-red-500 border-red-400'
                                      : 'border-white/25'
                                  }`}
                                />
                              );
                            }
                          )}
                        </div>
                        <span className="font-mono text-[9px] text-slate-400">PENS</span>
                        <div className="flex items-center gap-1">
                          {Array.from({ length: Math.max(5, frame.penState.awayKicks.length) }).map(
                            (_, idx) => {
                              const st = frame.penState.awayKicks[idx];
                              return (
                                <span
                                  key={idx}
                                  className={`h-2 w-2 rounded-full border ${
                                    st === 'scored'
                                      ? 'bg-emerald-400 border-emerald-300'
                                      : st === 'missed'
                                      ? 'bg-red-500 border-red-400'
                                      : 'border-white/25'
                                  }`}
                                />
                              );
                            }
                          )}
                        </div>
                      </div>
                    )}

                    <div className="h-[88px] overflow-y-auto pr-1">
                      {visibleEvents.length === 0 ? (
                        <div className="flex h-full items-center justify-center text-[10.5px] text-slate-500">
                          No Match Events Yet
                        </div>
                      ) : (
                        <div className="divide-y divide-white/[0.06]">
                          {visibleEvents.map((ev) => (
                            <button
                              key={ev.id}
                              type="button"
                              onClick={() => {
                                const target = Math.max(0, ev.timeSec - 115);
                                setTimeSec(target);
                                timeRef.current = target;
                              }}
                              className="flex w-full items-center gap-1.5 py-0.5 text-left text-[10.5px] hover:bg-white/[0.04] rounded px-1"
                              title="Click to jump to this moment"
                            >
                              <span className="w-6 font-mono text-[9.5px] text-slate-400 tabular-nums shrink-0">
                                {ev.kind === 'PEN_GOAL' || ev.kind === 'PEN_MISS'
                                  ? 'PEN'
                                  : `${ev.minute}'`}
                              </span>
                              <span className="font-mono text-[9.5px] text-slate-500 shrink-0">
                                {ev.side === 'H' ? script.homeShort : script.awayShort}
                              </span>
                              <span
                                className={`truncate font-medium ${
                                  ev.kind === 'G' || ev.kind === 'PEN_GOAL'
                                    ? 'text-amber-400'
                                    : ev.kind === 'R' || ev.kind === 'PEN_MISS'
                                    ? 'text-red-400'
                                    : ev.kind === 'Y'
                                    ? 'text-yellow-300'
                                    : ev.kind === 'S'
                                    ? 'text-sky-300'
                                    : ev.kind === 'T' || ev.kind === 'SAVE'
                                    ? 'text-emerald-300'
                                    : 'text-slate-300'
                                }`}
                              >
                                {ev.kind === 'G' ? 'GOAL · ' : ''}
                                {ev.detailText}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Live 2D Pitch Canvas Wrapper — measured by ResizeObserver for exact unclipped 105:68 fit */}
                <div
                  ref={pitchWrapRef}
                  className="relative aspect-[105/68] md:aspect-auto md:min-h-0 flex-1 flex items-center justify-center rounded-xl border border-white/15 bg-[#0F452E] overflow-hidden"
                >
                  <canvas
                    ref={canvasRef}
                    style={{ width: `${pitchSize.w}px`, height: `${pitchSize.h}px` }}
                    className="block rounded-lg"
                  />

                  {/* Live On-Ball / Pass / Stoppage Telemetry Strip */}
                  {(frame.carrierName || frame.activePass || frame.stoppageLabel) && (
                    <div className="pointer-events-none absolute bottom-2 left-2.5 flex items-center gap-2 rounded bg-[#0B0F17]/88 px-2.5 py-1 text-[10.5px] text-slate-200 border border-white/10">
                      {frame.stoppageLabel ? (
                        <span className="font-mono font-bold text-amber-300">{frame.stoppageLabel}</span>
                      ) : frame.activePass ? (
                        <span className="font-medium">
                          <span className="text-slate-400">
                            {frame.activePass.kind === 'shot'
                              ? 'Shot:'
                              : frame.activePass.kind === 'cross'
                              ? 'Cross:'
                              : frame.activePass.kind === 'throw'
                              ? 'Throw-in:'
                              : frame.activePass.kind === 'corner'
                              ? 'Corner:'
                              : 'Pass:'}
                          </span>{' '}
                          <span className="font-semibold text-amber-300">{frame.activePass.fromName}</span>
                          {frame.activePass.toName && (
                            <>
                              {' → '}
                              <span className="font-semibold text-sky-300">{frame.activePass.toName}</span>
                            </>
                          )}
                        </span>
                      ) : frame.carrierName ? (
                        <span className="font-medium">
                          <span className="text-slate-400">On ball:</span>{' '}
                          <span className="font-semibold text-amber-300">{frame.carrierName}</span>
                          <span className="text-slate-500"> · </span>
                          <span className="font-mono text-slate-300">
                            {frame.possSide === 'H' ? script.homeShort : script.awayShort}
                          </span>
                        </span>
                      ) : null}
                    </div>
                  )}

                  {/* Live Goal / Card / Sub / HT / FT Flash Banner */}
                  {frame.banner && (
                    <div
                      className={`pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 rounded-md border px-3 py-0.5 text-center shadow-lg ${
                        frame.banner.kind === 'G' || frame.banner.kind === 'PEN_GOAL'
                          ? 'border-amber-400/60 bg-[#0B0F17]/95 text-amber-300'
                          : frame.banner.kind === 'R' || frame.banner.kind === 'PEN_MISS'
                          ? 'border-red-400/60 bg-[#0B0F17]/95 text-red-300'
                          : frame.banner.kind === 'Y'
                          ? 'border-yellow-400/60 bg-[#0B0F17]/95 text-yellow-300'
                          : frame.banner.kind === 'HT' || frame.banner.kind === 'FT' || frame.banner.kind === 'T'
                          ? 'border-emerald-400/50 bg-[#0B0F17]/95 text-emerald-300'
                          : 'border-white/20 bg-[#0B0F17]/95 text-slate-100'
                      }`}
                    >
                      <div className="font-mono text-[9.5px] font-bold tracking-wide">
                        {frame.banner.title}
                        {frame.banner.kind !== 'HT' && frame.banner.kind !== 'FT' && (
                          <>
                            {' · '}
                            {frame.banner.side === 'H' ? script.homeClubName : script.awayClubName}
                          </>
                        )}
                      </div>
                      <div className="text-[10.5px] font-semibold text-white">{frame.banner.subtitle}</div>
                    </div>
                  )}
                </div>
              </div>

              {/* RIGHT: AWAY FORMATION CARD */}
              <div className="order-3 shrink-0 md:min-h-0 md:h-full">
                <LiveFormationCard
                  clubName={script.awayClubName}
                  clubShort={script.awayShort}
                  formation={frame.awayFormation || script.awayFormation}
                  slots={frame.awayFormationSlots}
                  fillColor={kitColors.aFill}
                  borderColor={kitColors.aBorder}
                  side="A"
                />
              </div>
            </div>

            {/* BOTTOM SINGLE-LINE GOLD COMMENTARY BAR */}
            <div className="shrink-0 px-2.5 pb-2">
              <div className="flex items-center justify-center gap-2 rounded-lg bg-amber-400 px-3.5 py-1.5 text-[#0B0F17] shadow-md">
                <span className="rounded bg-[#0B0F17]/15 px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums shrink-0">
                  {frame.minuteDisplay}&apos;
                </span>
                <p className="truncate text-center text-xs font-semibold">
                  {frame.liveCommentary}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
