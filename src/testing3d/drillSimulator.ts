export interface DrillActorSpec {
  id: string;
  side: 'H' | 'A' | 'REF';
  jerseyNum: number;
  baseX: number; // 0..100
  baseY: number; // 0..64
  skinHex: string;
}

export interface DrillFrameOutput {
  phaseLabel: string;
  clockSec: number;
  ballX: number; // 0..100
  ballY: number; // 0..64
  ballHeight: number; // meters above ground
  ballCarrierId: string | null;
  kickerId: string | null;
  kickPulse: number; // 0..1
  actors: Array<{
    id: string;
    x: number;
    y: number;
    vx: number; // meters/sec along pitch X
    vy: number; // meters/sec along pitch Z
    speedMps: number; // true 3D ground speed in m/s
    hasBall: boolean;
  }>;
}

export const DRILL_DURATION_SEC = 16.0;

const PITCH_LENGTH_M = 105;
const PITCH_WIDTH_M = 68;
const ACTOR_COLLISION_RADIUS_M = 0.56;
const MIN_ACTOR_SEPARATION_M = ACTOR_COLLISION_RADIUS_M * 2;
const GOAL_HALF_WIDTH_M = 3.66;

const SKIN_TONES = ['#e7bfa5', '#d9a47e', '#b57b56', '#7d4e34', '#f1ccb0'];

// 11 Home (4-3-3, attacks -> 100) + 11 Away (4-2-3-1, attacks -> 0) + 1 Referee
export const DRILL_ROSTER: DrillActorSpec[] = [
  // Home GK + Back 4 + Mid 3 + Front 3
  { id: 'H1', side: 'H', jerseyNum: 1, baseX: 5.5, baseY: 32, skinHex: SKIN_TONES[0] },
  { id: 'H2', side: 'H', jerseyNum: 2, baseX: 25, baseY: 54, skinHex: SKIN_TONES[1] },
  { id: 'H4', side: 'H', jerseyNum: 4, baseX: 24, baseY: 39, skinHex: SKIN_TONES[2] },
  { id: 'H5', side: 'H', jerseyNum: 5, baseX: 24, baseY: 25, skinHex: SKIN_TONES[3] },
  { id: 'H3', side: 'H', jerseyNum: 3, baseX: 27, baseY: 11, skinHex: SKIN_TONES[4] },
  { id: 'H6', side: 'H', jerseyNum: 6, baseX: 43, baseY: 32, skinHex: SKIN_TONES[1] },
  { id: 'H8', side: 'H', jerseyNum: 8, baseX: 52, baseY: 20, skinHex: SKIN_TONES[0] },
  { id: 'H10', side: 'H', jerseyNum: 10, baseX: 55, baseY: 44, skinHex: SKIN_TONES[2] },
  { id: 'H7', side: 'H', jerseyNum: 7, baseX: 68, baseY: 53, skinHex: SKIN_TONES[3] },
  { id: 'H9', side: 'H', jerseyNum: 9, baseX: 73, baseY: 32, skinHex: SKIN_TONES[4] },
  { id: 'H11', side: 'H', jerseyNum: 11, baseX: 67, baseY: 12, skinHex: SKIN_TONES[1] },

  // Away GK + Back 4 + Double Pivot + AM 3 + ST
  { id: 'A1', side: 'A', jerseyNum: 1, baseX: 96.5, baseY: 32, skinHex: SKIN_TONES[4] },
  { id: 'A2', side: 'A', jerseyNum: 2, baseX: 80, baseY: 12, skinHex: SKIN_TONES[2] },
  { id: 'A4', side: 'A', jerseyNum: 4, baseX: 81, baseY: 25, skinHex: SKIN_TONES[0] },
  { id: 'A5', side: 'A', jerseyNum: 5, baseX: 81, baseY: 39, skinHex: SKIN_TONES[3] },
  { id: 'A3', side: 'A', jerseyNum: 3, baseX: 79, baseY: 52, skinHex: SKIN_TONES[1] },
  { id: 'A6', side: 'A', jerseyNum: 6, baseX: 68, baseY: 24, skinHex: SKIN_TONES[2] },
  { id: 'A8', side: 'A', jerseyNum: 8, baseX: 67, baseY: 40, skinHex: SKIN_TONES[4] },
  { id: 'A7', side: 'A', jerseyNum: 7, baseX: 56, baseY: 14, skinHex: SKIN_TONES[0] },
  { id: 'A10', side: 'A', jerseyNum: 10, baseX: 54, baseY: 32, skinHex: SKIN_TONES[3] },
  { id: 'A11', side: 'A', jerseyNum: 11, baseX: 56, baseY: 50, skinHex: SKIN_TONES[1] },
  { id: 'A9', side: 'A', jerseyNum: 9, baseX: 45, baseY: 32, skinHex: SKIN_TONES[2] },

  // Referee
  { id: 'REF', side: 'REF', jerseyNum: 0, baseX: 47, baseY: 37, skinHex: SKIN_TONES[0] },
];

type Keyframe = readonly [timeSec: number, value: number];

function smoothstep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Guaranteed C0-continuous piecewise smooth interpolation across arbitrary keyframes.
 * Value at t=0 matches value at t=DRILL_DURATION_SEC when endpoints match,
 * preventing any teleportation inside or across loop boundaries.
 */
function sampleTrack(keys: readonly Keyframe[], t: number): number {
  if (t <= keys[0][0]) return keys[0][1];
  const last = keys[keys.length - 1];
  if (t >= last[0]) return last[1];
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, v0] = keys[i];
    const [t1, v1] = keys[i + 1];
    if (t >= t0 && t <= t1) {
      const span = Math.max(0.0001, t1 - t0);
      return lerp(v0, v1, smoothstep((t - t0) / span));
    }
  }
  return last[1];
}

// Continuous keyframe tracks (0s -> 11.4s attack + celebration, 11.4s -> 16.0s smooth reset jog)
const H6_X: Keyframe[] = [
  [0.0, 43],
  [1.4, 48.5],
  [4.5, 55],
  [11.4, 55],
  [16.0, 43],
];
const H6_Y: Keyframe[] = [
  [0.0, 32],
  [11.4, 32],
  [16.0, 32],
];

const H10_X: Keyframe[] = [
  [0.0, 55],
  [2.3, 56],
  [3.7, 65],
  [6.0, 72],
  [11.4, 74],
  [16.0, 55],
];
const H10_Y: Keyframe[] = [
  [0.0, 44],
  [2.3, 43.5],
  [3.7, 38.5],
  [6.0, 37],
  [11.4, 38],
  [16.0, 44],
];

const H7_X: Keyframe[] = [
  [0.0, 68],
  [5.1, 77],
  [6.8, 89.5],
  [10.2, 92],
  [11.4, 90],
  [16.0, 68],
];
const H7_Y: Keyframe[] = [
  [0.0, 53],
  [5.1, 55],
  [6.8, 56.5],
  [10.2, 50],
  [11.4, 49],
  [16.0, 53],
];

const H9_X: Keyframe[] = [
  [0.0, 73],
  [5.0, 79],
  [8.1, 88.5],
  [9.4, 90.5],
  [11.2, 94.5],
  [16.0, 73],
];
const H9_Y: Keyframe[] = [
  [0.0, 32],
  [5.0, 33],
  [8.1, 34],
  [9.4, 34.5],
  [11.2, 52],
  [16.0, 32],
];

const H11_X: Keyframe[] = [
  [0.0, 67],
  [7.4, 84],
  [10.8, 87],
  [16.0, 67],
];
const H11_Y: Keyframe[] = [
  [0.0, 12],
  [7.4, 22],
  [10.8, 25],
  [16.0, 12],
];

// Away defenders actively press / recover with smooth tracks (shows realistic spacing & collision)
const A3_X: Keyframe[] = [
  [0.0, 79],
  [5.2, 81],
  [7.0, 87.5],
  [11.4, 86],
  [16.0, 79],
];
const A3_Y: Keyframe[] = [
  [0.0, 52],
  [5.2, 54],
  [7.0, 55.2],
  [11.4, 53],
  [16.0, 52],
];

const A5_X: Keyframe[] = [
  [0.0, 81],
  [5.0, 83],
  [8.2, 87.2],
  [11.4, 88],
  [16.0, 81],
];
const A5_Y: Keyframe[] = [
  [0.0, 39],
  [5.0, 36.5],
  [8.2, 35.5],
  [11.4, 37],
  [16.0, 39],
];

const A8_X: Keyframe[] = [
  [0.0, 67],
  [3.6, 65],
  [8.0, 76],
  [11.4, 77],
  [16.0, 67],
];
const A8_Y: Keyframe[] = [
  [0.0, 40],
  [3.6, 39.8],
  [8.0, 38],
  [11.4, 39],
  [16.0, 40],
];

export function createDrillOutputBuffer(): DrillFrameOutput {
  return {
    phaseLabel: 'Midfield Carry (#6)',
    clockSec: 0,
    ballX: 43.9,
    ballY: 32,
    ballHeight: 0,
    ballCarrierId: 'H6',
    kickerId: null,
    kickPulse: 0,
    actors: DRILL_ROSTER.map((a) => ({
      id: a.id,
      x: a.baseX,
      y: a.baseY,
      vx: 0,
      vy: 0,
      speedMps: 0,
      hasBall: a.id === 'H6',
    })),
  };
}

/**
 * Resolves circular player-to-player & goalpost collisions in 3D metric coordinates
 * so actors never phase through each other or through goalposts.
 */
function resolveDrillCollisions(actors: DrillFrameOutput['actors']): void {
  const n = actors.length;
  const maxHalfX = PITCH_LENGTH_M / 2 + 2.8;
  const maxHalfZ = PITCH_WIDTH_M / 2 + 2.4;
  const pitchHalfX = PITCH_LENGTH_M / 2;

  // Store metric coordinates inline on x/y temporarily? Better: convert in-place using meters
  for (let i = 0; i < n; i++) {
    actors[i].x = ((actors[i].x / 100) - 0.5) * PITCH_LENGTH_M;
    actors[i].y = ((actors[i].y / 64) - 0.5) * PITCH_WIDTH_M;
  }

  // 3 passes of position-based circular separation
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < n; i++) {
      const a = actors[i];
      for (let j = i + 1; j < n; j++) {
        const b = actors[j];
        const dx = b.x - a.x;
        const dz = b.y - a.y;
        const distSq = dx * dx + dz * dz;
        if (distSq < MIN_ACTOR_SEPARATION_M * MIN_ACTOR_SEPARATION_M) {
          const dist = Math.sqrt(distSq);
          if (dist > 0.0001) {
            const overlap = (MIN_ACTOR_SEPARATION_M - dist) * 0.5;
            const nx = dx / dist;
            const nz = dz / dist;
            a.x -= nx * overlap;
            a.y -= nz * overlap;
            b.x += nx * overlap;
            b.y += nz * overlap;
          } else {
            a.x -= MIN_ACTOR_SEPARATION_M * 0.5;
            b.x += MIN_ACTOR_SEPARATION_M * 0.5;
          }
        }
      }

      // Keep actors out of goalpost cylinders (±52.5, ±3.66)
      for (const gx of [-pitchHalfX, pitchHalfX]) {
        for (const gz of [-GOAL_HALF_WIDTH_M, GOAL_HALF_WIDTH_M]) {
          const dx = a.x - gx;
          const dz = a.y - gz;
          const dSq = dx * dx + dz * dz;
          const minPostDist = ACTOR_COLLISION_RADIUS_M + 0.14;
          if (dSq < minPostDist * minPostDist && dSq > 0.00001) {
            const d = Math.sqrt(dSq);
            const push = minPostDist - d;
            a.x += (dx / d) * push;
            a.y += (dz / d) * push;
          }
        }
      }

      // Keep actors within pitch + apron perimeter
      a.x = Math.max(-maxHalfX, Math.min(maxHalfX, a.x));
      a.y = Math.max(-maxHalfZ, Math.min(maxHalfZ, a.y));
    }
  }

  // Convert back to normalized 2D coords (0..100 x 0..64)
  for (let i = 0; i < n; i++) {
    actors[i].x = (actors[i].x / PITCH_LENGTH_M + 0.5) * 100;
    actors[i].y = (actors[i].y / PITCH_WIDTH_M + 0.5) * 64;
  }
}

function evaluateCorePositions(
  t: number,
  out: DrillFrameOutput,
  computeCollision: boolean
): void {
  const h6X = sampleTrack(H6_X, t);
  const h6Y = sampleTrack(H6_Y, t);
  const h10X = sampleTrack(H10_X, t);
  const h10Y = sampleTrack(H10_Y, t);
  const h7X = sampleTrack(H7_X, t);
  const h7Y = sampleTrack(H7_Y, t);
  const h9X = sampleTrack(H9_X, t);
  const h9Y = sampleTrack(H9_Y, t);
  const h11X = sampleTrack(H11_X, t);
  const h11Y = sampleTrack(H11_Y, t);
  const a3X = sampleTrack(A3_X, t);
  const a3Y = sampleTrack(A3_Y, t);
  const a5X = sampleTrack(A5_X, t);
  const a5Y = sampleTrack(A5_Y, t);
  const a8X = sampleTrack(A8_X, t);
  const a8Y = sampleTrack(A8_Y, t);

  // Compute exact ball handoff positions from actor positions for seamless C0 continuity
  const h6CarryAtPass = sampleTrack(H6_X, 1.4) + 0.9;
  const h10AtReceive = sampleTrack(H10_X, 2.3) + 0.8;
  const h10YAtReceive = sampleTrack(H10_Y, 2.3) - 0.5;
  const h10AtSwitch = sampleTrack(H10_X, 3.7) + 0.8;
  const h10YAtSwitch = sampleTrack(H10_Y, 3.7) - 0.5;
  const h7AtReceive = sampleTrack(H7_X, 5.1) + 0.9;
  const h7YAtReceive = sampleTrack(H7_Y, 5.1) - 0.4;
  const h7AtCross = sampleTrack(H7_X, 6.8) + 0.9;
  const h7YAtCross = sampleTrack(H7_Y, 6.8) - 0.4;
  const h9AtShot = sampleTrack(H9_X, 8.1) + 0.7;
  const h9YAtShot = sampleTrack(H9_Y, 8.1);
  const h6AtStart = sampleTrack(H6_X, 0.0) + 0.9;
  const h6YAtStart = sampleTrack(H6_Y, 0.0);

  let ballX = h6AtStart;
  let ballY = h6YAtStart;
  let ballHeight = 0;
  let carrier: string | null = null;
  let kicker: string | null = null;
  let kickPulse = 0;
  let phaseLabel = 'Midfield Carry (#6)';

  // Continuous ball timeline across all phases (0.0 -> 16.0 returns cleanly to t=0)
  if (t < 1.4) {
    phaseLabel = 'Midfield Carry (#6)';
    carrier = 'H6';
    ballX = h6X + 0.9;
    ballY = h6Y;
  } else if (t < 2.3) {
    phaseLabel = 'Line-Breaking Pass (#6 → #10)';
    const p = smoothstep((t - 1.4) / 0.9);
    kicker = 'H6';
    kickPulse = Math.max(0, 1 - (t - 1.4) * 3.2);
    ballX = lerp(h6CarryAtPass, h10AtReceive, p);
    ballY = lerp(32, h10YAtReceive, p);
    ballHeight = Math.sin(p * Math.PI) * 0.35;
  } else if (t < 3.7) {
    phaseLabel = 'Half-Space Drive (#10)';
    carrier = 'H10';
    ballX = h10X + 0.8;
    ballY = h10Y - 0.5;
  } else if (t < 5.1) {
    phaseLabel = 'Diagonal Switch (#10 → #7)';
    const p = smoothstep((t - 3.7) / 1.4);
    kicker = 'H10';
    kickPulse = Math.max(0, 1 - (t - 3.7) * 2.8);
    ballX = lerp(h10AtSwitch, h7AtReceive, p);
    ballY = lerp(h10YAtSwitch, h7YAtReceive, p);
    ballHeight = Math.sin(p * Math.PI) * 3.4;
  } else if (t < 6.8) {
    phaseLabel = 'Wing Overlap Run (#7)';
    carrier = 'H7';
    ballX = h7X + 0.9;
    ballY = h7Y - 0.4;
  } else if (t < 8.1) {
    phaseLabel = 'Whipped Box Cross (#7 → #9)';
    const p = smoothstep((t - 6.8) / 1.3);
    kicker = 'H7';
    kickPulse = Math.max(0, 1 - (t - 6.8) * 3.0);
    ballX = lerp(h7AtCross, h9AtShot, p);
    ballY = lerp(h7YAtCross, h9YAtShot, p);
    ballHeight = Math.sin(p * Math.PI) * 2.2;
  } else if (t < 9.3) {
    phaseLabel = 'First-Time Finish (#9)!';
    const p = smoothstep((t - 8.1) / 1.2);
    kicker = 'H9';
    kickPulse = Math.max(0, 1 - (t - 8.1) * 3.0);
    ballX = lerp(h9AtShot, 100.8, p);
    ballY = lerp(h9YAtShot, 29.4, p);
    ballHeight = Math.sin(p * Math.PI) * 1.4 + p * 1.6;
  } else if (t < 11.4) {
    phaseLabel = 'GOAL! Home #9 Celebration';
    const p = smoothstep((t - 9.3) / 1.1);
    ballX = lerp(100.8, 101.2, p);
    ballY = 29.4;
    ballHeight = Math.max(0, (1 - p) * 1.5);
  } else if (t < 13.8) {
    phaseLabel = 'Resetting Shape · Jog Back';
    const p = smoothstep((t - 11.4) / 2.4);
    ballX = lerp(101.2, 50, p);
    ballY = lerp(29.4, 32, p);
    ballHeight = Math.sin(p * Math.PI) * 2.8;
  } else {
    phaseLabel = 'Restarting Drill Build-Up';
    const p = smoothstep((t - 13.8) / (DRILL_DURATION_SEC - 13.8));
    ballX = lerp(50, h6AtStart, p);
    ballY = lerp(32, h6YAtStart, p);
    ballHeight = Math.sin(p * Math.PI) * 0.35;
  }

  out.phaseLabel = phaseLabel;
  out.ballX = ballX;
  out.ballY = ballY;
  out.ballHeight = ballHeight;
  out.ballCarrierId = carrier;
  out.kickerId = kicker;
  out.kickPulse = kickPulse;

  // Compact team shift smoothly attenuates back to 0 during reset phase so t=16 === t=0
  const shiftBlend = t <= 11.4 ? 1 : 1 - smoothstep((t - 11.4) / (DRILL_DURATION_SEC - 11.4));
  const lineShift = (ballX - 50) * 0.26 * shiftBlend;
  const widthShift = (ballY - 32) * shiftBlend;

  for (let i = 0; i < DRILL_ROSTER.length; i++) {
    const spec = DRILL_ROSTER[i];
    const actor = out.actors[i];

    let nx = spec.baseX;
    let ny = spec.baseY;

    if (spec.id === 'H6') {
      nx = h6X;
      ny = h6Y;
    } else if (spec.id === 'H10') {
      nx = h10X;
      ny = h10Y;
    } else if (spec.id === 'H7') {
      nx = h7X;
      ny = h7Y;
    } else if (spec.id === 'H9') {
      nx = h9X;
      ny = h9Y;
    } else if (spec.id === 'H11') {
      nx = h11X;
      ny = h11Y;
    } else if (spec.id === 'A3') {
      nx = a3X;
      ny = a3Y;
    } else if (spec.id === 'A5') {
      nx = a5X;
      ny = a5Y;
    } else if (spec.id === 'A8') {
      nx = a8X;
      ny = a8Y;
    } else if (spec.id === 'A1') {
      nx = 96.5;
      ny = lerp(32, Math.max(27.5, Math.min(36.5, ballY)), 0.52 * shiftBlend);
    } else if (spec.id === 'H1') {
      nx = 5.5;
      ny = lerp(32, ballY, 0.18 * shiftBlend);
    } else if (spec.side === 'REF') {
      nx = lerp(spec.baseX, Math.max(24, Math.min(84, ballX - 8)), shiftBlend);
      ny = lerp(spec.baseY, Math.max(12, Math.min(52, ballY + 7)), shiftBlend);
    } else if (spec.side === 'H') {
      nx = Math.min(92, spec.baseX + lineShift * 0.72);
      ny = spec.baseY + widthShift * 0.14;
    } else {
      nx = Math.max(14, Math.min(92, spec.baseX + lineShift * 0.65));
      ny = spec.baseY + widthShift * 0.22;
    }

    actor.x = nx;
    actor.y = ny;
    actor.hasBall = spec.id === carrier;
  }

  if (computeCollision) {
    resolveDrillCollisions(out.actors);
  }
}

// Reusable scratch buffer to evaluate exact analytical velocity (m/s) without frame-delta jitter
const _lookAheadBuf: DrillFrameOutput = createDrillOutputBuffer();

/**
 * Evaluates the 11v11 + Referee drill at timeSec (0..DRILL_DURATION_SEC),
 * applying actor-to-actor & goalpost collision separation and smooth metric velocities (m/s).
 */
export function evaluateDrillFrame(rawTimeSec: number, out: DrillFrameOutput): void {
  const t = ((rawTimeSec % DRILL_DURATION_SEC) + DRILL_DURATION_SEC) % DRILL_DURATION_SEC;
  out.clockSec = t;

  evaluateCorePositions(t, out, true);

  // Finite-difference derivative (dt = 0.05s) on the collision-resolved continuous manifold
  const eps = 0.05;
  const tNext = (t + eps) % DRILL_DURATION_SEC;
  evaluateCorePositions(tNext, _lookAheadBuf, true);

  for (let i = 0; i < out.actors.length; i++) {
    const cur = out.actors[i];
    const nxt = _lookAheadBuf.actors[i];
    const vx = (((nxt.x - cur.x) / 100) * PITCH_LENGTH_M) / eps;
    const vz = (((nxt.y - cur.y) / 64) * PITCH_WIDTH_M) / eps;
    cur.vx = vx;
    cur.vy = vz;
    cur.speedMps = Math.hypot(vx, vz);
  }
}
