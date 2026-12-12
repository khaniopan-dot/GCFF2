import * as THREE from 'three';
import type { ActorPoseState, LocomotionStance, PlayerModelTier } from './types';

export interface PlayerActorRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  torsoGroup: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  selectionRing: THREE.Mesh;
  hasBallRing: THREE.Mesh;
  jerseySprite: THREE.Sprite | null;
  cardMesh: THREE.Mesh | null;
  accentHex: string;
  currentJerseyNum: number;
  partCount: number;
  smoothedSpeedMps: number;
  smoothedDiveRoll: number;
  smoothedBackTilt: number;
  smoothedLiftY: number;
}

export interface FootballRig {
  root: THREE.Group;
  ballMesh: THREE.Mesh;
  shadowMesh: THREE.Mesh;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.58)');
  grad.addColorStop(0.65, 'rgba(0, 0, 0, 0.22)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function drawJerseyBadgeCanvas(
  canvas: HTMLCanvasElement,
  jerseyNum: number,
  accentHex: string
): void {
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = 'rgba(11, 15, 23, 0.86)';
  ctx.beginPath();
  ctx.roundRect(14, 6, 68, 36, 10);
  ctx.fill();

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 22px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(jerseyNum), 48, 25);
}

function createJerseyNumberSprite(jerseyNum: number, accentHex: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 48;
  drawJerseyBadgeCanvas(canvas, jerseyNum, accentHex);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.32, 0.66, 1);
  return sprite;
}

/**
 * Updates an existing player rig's overhead jersey badge in-place (used on substitutions).
 */
export function setRigJerseyNumber(rig: PlayerActorRig, jerseyNum: number): void {
  if (!rig.jerseySprite || rig.currentJerseyNum === jerseyNum) return;
  rig.currentJerseyNum = jerseyNum;
  const tex = rig.jerseySprite.material.map as THREE.CanvasTexture | null;
  if (tex && tex.image instanceof HTMLCanvasElement) {
    drawJerseyBadgeCanvas(tex.image, jerseyNum, rig.accentHex);
    tex.needsUpdate = true;
  }
}

function createFootballTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 128);

  ctx.fillStyle = '#0f172a';
  const patches = [
    [32, 32],
    [96, 32],
    [160, 32],
    [224, 32],
    [64, 96],
    [128, 96],
    [192, 96],
  ];
  for (const [cx, cy] of patches) {
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      const px = cx + Math.cos(a) * 16;
      const py = cy + Math.sin(a) * 16;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function markShared<T extends THREE.BufferGeometry>(geo: T): T {
  geo.userData.shared = true;
  return geo;
}

export interface SharedActorAssets {
  shadowTex: THREE.CanvasTexture;
  ballTex: THREE.CanvasTexture;
  geometries: {
    shadowPlane: THREE.PlaneGeometry;
    hasBallRing: THREE.RingGeometry;
    selectionRing: THREE.RingGeometry;
    pelvis: THREE.CylinderGeometry;
    torso: THREE.CylinderGeometry;
    shoulders: THREE.CapsuleGeometry;
    collar: THREE.TorusGeometry;
    chestBand: THREE.CylinderGeometry;
    thigh: THREE.CylinderGeometry;
    sock: THREE.CylinderGeometry;
    boot: THREE.BoxGeometry;
    sleeve: THREE.CylinderGeometry;
    forearm: THREE.CylinderGeometry;
    hand: THREE.SphereGeometry;
    refCard: THREE.BoxGeometry;
    neck: THREE.CylinderGeometry;
    head: THREE.SphereGeometry;
    hair: THREE.SphereGeometry;
    browCue: THREE.BoxGeometry;
    plinth: THREE.CylinderGeometry;
    dirChevron: THREE.ConeGeometry;
    bust: THREE.CylinderGeometry;
    ball: THREE.SphereGeometry;
    ballShadow: THREE.PlaneGeometry;
  };
  dispose: () => void;
}

export function createSharedActorAssets(): SharedActorAssets {
  const shadowTex = createContactShadowTexture();
  const ballTex = createFootballTexture();

  const shoulders = markShared(new THREE.CapsuleGeometry(0.145, 0.42, 4, 8));
  shoulders.rotateZ(Math.PI / 2);

  const collar = markShared(new THREE.TorusGeometry(0.145, 0.038, 6, 14));
  collar.rotateX(Math.PI / 2);

  const dirChevron = markShared(new THREE.ConeGeometry(0.14, 0.28, 4));
  dirChevron.rotateX(Math.PI / 2);

  const geometries = {
    shadowPlane: markShared(new THREE.PlaneGeometry(1.52, 1.52)),
    hasBallRing: markShared(new THREE.RingGeometry(0.62, 0.78, 24)),
    selectionRing: markShared(new THREE.RingGeometry(0.72, 0.85, 24)),
    pelvis: markShared(new THREE.CylinderGeometry(0.25, 0.27, 0.23, 12)),
    torso: markShared(new THREE.CylinderGeometry(0.295, 0.24, 0.6, 12)),
    shoulders,
    collar,
    chestBand: markShared(new THREE.CylinderGeometry(0.3, 0.28, 0.14, 12)),
    thigh: markShared(new THREE.CylinderGeometry(0.105, 0.088, 0.34, 8)),
    sock: markShared(new THREE.CylinderGeometry(0.082, 0.068, 0.34, 8)),
    boot: markShared(new THREE.BoxGeometry(0.15, 0.11, 0.29)),
    sleeve: markShared(new THREE.CylinderGeometry(0.078, 0.07, 0.21, 8)),
    forearm: markShared(new THREE.CylinderGeometry(0.062, 0.052, 0.32, 8)),
    hand: markShared(new THREE.SphereGeometry(0.068, 8, 8)),
    refCard: markShared(new THREE.BoxGeometry(0.14, 0.22, 0.02)),
    neck: markShared(new THREE.CylinderGeometry(0.085, 0.095, 0.12, 8)),
    head: markShared(new THREE.SphereGeometry(0.205, 14, 12)),
    hair: markShared(new THREE.SphereGeometry(0.215, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.52)),
    browCue: markShared(new THREE.BoxGeometry(0.22, 0.045, 0.08)),
    plinth: markShared(new THREE.CylinderGeometry(0.38, 0.46, 0.16, 16)),
    dirChevron,
    bust: markShared(new THREE.CylinderGeometry(0.24, 0.36, 1.18, 12)),
    ball: markShared(new THREE.SphereGeometry(0.24, 18, 16)),
    ballShadow: markShared(new THREE.PlaneGeometry(0.95, 0.95)),
  };

  return {
    shadowTex,
    ballTex,
    geometries,
    dispose: () => {
      shadowTex.dispose();
      ballTex.dispose();
      Object.values(geometries).forEach((g) => g.dispose());
    },
  };
}

/**
 * Builds either Prototype A ("Articulated Match Pawn", shared-geometry 10-part composite rig)
 * or Prototype B ("Tactical LOD Bust", 4-part lightweight unit).
 * Bottom-center pivot sits strictly at y = 0.
 */
export function createPlayerModel(
  tier: PlayerModelTier,
  opts: {
    primaryHex: string;
    secondaryHex: string;
    skinHex?: string;
    jerseyNum: number;
    isReferee?: boolean;
    isKeeper?: boolean;
  },
  shared: SharedActorAssets
): PlayerActorRig {
  const g = shared.geometries;
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  const torsoGroup = new THREE.Group();
  root.add(bodyGroup);

  const primaryMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(opts.primaryHex),
    roughness: 0.58,
    metalness: 0.06,
  });
  const secondaryMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(opts.secondaryHex),
    roughness: 0.46,
    metalness: 0.14,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(opts.skinHex || '#d9a47e'),
    roughness: 0.72,
    metalness: 0.02,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.3,
    metalness: 0.25,
  });
  const sockMat = new THREE.MeshStandardMaterial({
    color: opts.isReferee ? 0x0f172a : new THREE.Color(opts.primaryHex).lerp(new THREE.Color('#ffffff'), 0.25),
    roughness: 0.62,
    metalness: 0.04,
  });
  const isGk = Boolean(opts.isKeeper || (opts.jerseyNum === 1 && !opts.isReferee));
  const gloveMat = isGk
    ? new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5, metalness: 0.05 })
    : skinMat;

  // Ground contact shadow disc
  const shadowPlane = new THREE.Mesh(
    g.shadowPlane,
    new THREE.MeshBasicMaterial({
      map: shared.shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.02;
  root.add(shadowPlane);

  const hasBallRing = new THREE.Mesh(
    g.hasBallRing,
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    })
  );
  hasBallRing.rotation.x = -Math.PI / 2;
  hasBallRing.position.y = 0.03;
  hasBallRing.visible = false;
  root.add(hasBallRing);

  const selectionRing = new THREE.Mesh(
    g.selectionRing,
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
    })
  );
  selectionRing.rotation.x = -Math.PI / 2;
  selectionRing.position.y = 0.035;
  selectionRing.visible = false;
  root.add(selectionRing);

  const leftLegPivot = new THREE.Group();
  const rightLegPivot = new THREE.Group();
  const leftArmPivot = new THREE.Group();
  const rightArmPivot = new THREE.Group();

  let partCount = 0;
  let cardMesh: THREE.Mesh | null = null;

  if (tier === 'articulated') {
    const pelvis = new THREE.Mesh(g.pelvis, secondaryMat);
    pelvis.position.y = 0.85;
    pelvis.castShadow = true;
    bodyGroup.add(pelvis);

    torsoGroup.position.set(0, 0.94, 0);
    bodyGroup.add(torsoGroup);

    const torso = new THREE.Mesh(g.torso, primaryMat);
    torso.position.y = 0.31;
    torso.castShadow = true;

    const shoulders = new THREE.Mesh(g.shoulders, primaryMat);
    shoulders.position.y = 0.54;
    shoulders.castShadow = true;

    const collar = new THREE.Mesh(g.collar, secondaryMat);
    collar.position.y = 0.62;

    const chestBand = new THREE.Mesh(g.chestBand, secondaryMat);
    chestBand.position.y = 0.41;

    const neck = new THREE.Mesh(g.neck, skinMat);
    neck.position.y = 0.67;

    const head = new THREE.Mesh(g.head, skinMat);
    head.position.y = 0.85;
    head.castShadow = true;

    const hair = new THREE.Mesh(g.hair, bootMat);
    hair.position.y = 0.87;
    hair.rotation.x = -0.14;

    const browCue = new THREE.Mesh(g.browCue, bootMat);
    browCue.position.set(0, 0.88, 0.165);

    torsoGroup.add(torso, shoulders, collar, chestBand, neck, head, hair, browCue);

    leftArmPivot.position.set(-0.37, 0.55, 0);
    const leftSleeve = new THREE.Mesh(g.sleeve, primaryMat);
    leftSleeve.position.y = -0.09;
    const leftArm = new THREE.Mesh(g.forearm, skinMat);
    leftArm.position.y = -0.32;
    leftArm.castShadow = true;
    const leftHand = new THREE.Mesh(g.hand, gloveMat);
    leftHand.position.y = -0.5;
    leftArmPivot.add(leftSleeve, leftArm, leftHand);

    rightArmPivot.position.set(0.37, 0.55, 0);
    const rightSleeve = new THREE.Mesh(g.sleeve, primaryMat);
    rightSleeve.position.y = -0.09;
    const rightArm = new THREE.Mesh(g.forearm, skinMat);
    rightArm.position.y = -0.32;
    rightArm.castShadow = true;
    const rightHand = new THREE.Mesh(g.hand, gloveMat);
    rightHand.position.y = -0.5;
    rightArmPivot.add(rightSleeve, rightArm, rightHand);

    if (opts.isReferee) {
      cardMesh = new THREE.Mesh(
        g.refCard,
        new THREE.MeshBasicMaterial({ color: 0xfacc15 })
      );
      cardMesh.position.set(0, -0.62, 0.04);
      cardMesh.visible = false;
      rightArmPivot.add(cardMesh);
    }

    torsoGroup.add(leftArmPivot, rightArmPivot);

    leftLegPivot.position.set(-0.135, 0.78, 0);
    const leftThigh = new THREE.Mesh(g.thigh, secondaryMat);
    leftThigh.position.y = -0.17;
    leftThigh.castShadow = true;
    const leftSock = new THREE.Mesh(g.sock, sockMat);
    leftSock.position.y = -0.49;
    leftSock.castShadow = true;
    const leftBoot = new THREE.Mesh(g.boot, bootMat);
    leftBoot.position.set(0, -0.71, 0.055);
    leftBoot.castShadow = true;
    leftLegPivot.add(leftThigh, leftSock, leftBoot);

    rightLegPivot.position.set(0.135, 0.78, 0);
    const rightThigh = new THREE.Mesh(g.thigh, secondaryMat);
    rightThigh.position.y = -0.17;
    rightThigh.castShadow = true;
    const rightSock = new THREE.Mesh(g.sock, sockMat);
    rightSock.position.y = -0.49;
    rightSock.castShadow = true;
    const rightBoot = new THREE.Mesh(g.boot, bootMat);
    rightBoot.position.set(0, -0.71, 0.055);
    rightBoot.castShadow = true;
    rightLegPivot.add(rightThigh, rightSock, rightBoot);

    bodyGroup.add(leftLegPivot, rightLegPivot);

    partCount = 10;
  } else {
    bodyGroup.add(torsoGroup);

    const plinth = new THREE.Mesh(g.plinth, secondaryMat);
    plinth.position.y = 0.08;
    plinth.castShadow = true;

    const dirChevron = new THREE.Mesh(g.dirChevron, primaryMat);
    dirChevron.position.set(0, 0.16, 0.44);

    const bust = new THREE.Mesh(g.bust, primaryMat);
    bust.position.y = 0.75;
    bust.castShadow = true;

    const head = new THREE.Mesh(g.head, skinMat);
    head.position.y = 1.54;
    head.castShadow = true;

    torsoGroup.add(plinth, dirChevron, bust, head);
    partCount = 4;
  }

  let jerseySprite: THREE.Sprite | null = null;
  if (!opts.isReferee) {
    jerseySprite = createJerseyNumberSprite(opts.jerseyNum, opts.primaryHex);
    jerseySprite.position.set(0, 2.38, 0);
    bodyGroup.add(jerseySprite);
  }

  return {
    root,
    bodyGroup,
    torsoGroup,
    leftLegPivot,
    rightLegPivot,
    leftArmPivot,
    rightArmPivot,
    selectionRing,
    hasBallRing,
    jerseySprite,
    cardMesh,
    accentHex: opts.primaryHex,
    currentJerseyNum: opts.jerseyNum,
    partCount,
    smoothedSpeedMps: 0,
    smoothedDiveRoll: 0,
    smoothedBackTilt: 0,
    smoothedLiftY: 0,
  };
}

export function getLocomotionState(speedMps: number): Exclude<LocomotionStance, 'auto'> {
  if (speedMps < 0.45) return 'idle';
  if (speedMps < 3.4) return 'jog';
  if (speedMps < 6.2) return 'run';
  return 'sprint';
}

export function getStanceTargetSpeed(stance: Exclude<LocomotionStance, 'auto'>): number {
  switch (stance) {
    case 'idle':
      return 0;
    case 'jog':
      return 2.3;
    case 'run':
      return 4.8;
    case 'sprint':
      return 7.8;
  }
}

/**
 * Procedural 4-tier locomotion kinematics (Idle / Jog / Run / Sprint) + action poses
 * (GK Dive, Header Jump, Celebration, Referee Yellow/Red Card).
 */
export function animatePlayerRig(
  rig: PlayerActorRig,
  stridePhase: number,
  targetSpeedMps: number,
  kickImpulse: number,
  dt: number,
  pose: ActorPoseState = 'normal'
): void {
  const safeDt = Math.min(0.1, Math.max(0.001, dt));
  rig.smoothedSpeedMps = THREE.MathUtils.damp(rig.smoothedSpeedMps, targetSpeedMps, 10, safeDt);
  const spd = rig.smoothedSpeedMps;

  let legAmp = 0;
  let armAmp = 0.05;
  let torsoPitch = 0;
  let bobAmp = 0.014;

  if (spd < 0.45) {
    const idleMix = Math.max(0, 1 - spd / 0.45);
    legAmp = (spd / 0.45) * 0.16;
    armAmp = 0.05 * idleMix + 0.14 * (1 - idleMix);
    torsoPitch = 0.015 * (1 - idleMix);
    bobAmp = 0.013;
  } else if (spd < 3.4) {
    const f = (spd - 0.45) / (3.4 - 0.45);
    legAmp = THREE.MathUtils.lerp(0.24, 0.48, f);
    armAmp = THREE.MathUtils.lerp(0.2, 0.42, f);
    torsoPitch = THREE.MathUtils.lerp(0.02, 0.08, f);
    bobAmp = THREE.MathUtils.lerp(0.018, 0.032, f);
  } else if (spd < 6.2) {
    const f = (spd - 3.4) / (6.2 - 3.4);
    legAmp = THREE.MathUtils.lerp(0.48, 0.74, f);
    armAmp = THREE.MathUtils.lerp(0.42, 0.66, f);
    torsoPitch = THREE.MathUtils.lerp(0.08, 0.16, f);
    bobAmp = THREE.MathUtils.lerp(0.032, 0.055, f);
  } else {
    const f = Math.min(1, (spd - 6.2) / 3.0);
    legAmp = THREE.MathUtils.lerp(0.74, 0.96, f);
    armAmp = THREE.MathUtils.lerp(0.66, 0.9, f);
    torsoPitch = THREE.MathUtils.lerp(0.16, 0.27, f);
    bobAmp = THREE.MathUtils.lerp(0.055, 0.08, f);
  }

  const sinPhase = Math.sin(stridePhase);
  const kickAngle = Math.sin(THREE.MathUtils.clamp(kickImpulse, 0, 1) * Math.PI) * 0.95;

  let leftLegX = sinPhase * legAmp;
  let rightLegX = -sinPhase * legAmp - kickAngle;
  let leftArmX = -sinPhase * armAmp;
  let rightArmX = sinPhase * armAmp + kickAngle * 0.35;
  const flare = Math.min(0.18, (spd / 8.5) * 0.14);
  let targetDiveRoll = 0;
  let targetBackTilt = 0;
  let targetLiftY =
    spd < 0.45 ? (0.5 + 0.5 * Math.sin(stridePhase)) * bobAmp : Math.abs(sinPhase) * bobAmp;

  // Special match action poses
  if (pose === 'dive_left' || pose === 'dive_right') {
    targetDiveRoll = pose === 'dive_left' ? 1.18 : -1.18;
    targetLiftY = 0.42;
    leftArmX = -2.65;
    rightArmX = -2.65;
    leftLegX = 0.25;
    rightLegX = -0.25;
    torsoPitch = 0.1;
  } else if (pose === 'jump') {
    targetLiftY = 0.68;
    torsoPitch = -0.18;
    leftArmX = -0.95;
    rightArmX = -0.95;
    leftLegX = 0.38;
    rightLegX = -0.26;
  } else if (pose === 'volley') {
    targetLiftY = 0.44;
    targetDiveRoll = 0.46;
    targetBackTilt = -0.32;
    rightLegX = -1.38;
    leftLegX = 0.28;
    leftArmX = -1.1;
    rightArmX = -0.55;
    torsoPitch = 0.05;
  } else if (pose === 'bicycle') {
    targetLiftY = 0.8;
    targetBackTilt = -1.42;
    rightLegX = -1.26;
    leftLegX = -0.42;
    leftArmX = -0.82;
    rightArmX = -0.82;
    torsoPitch = 0;
  } else if (pose === 'acrobatic') {
    targetLiftY = 0.62;
    targetDiveRoll = 0.92;
    targetBackTilt = -0.56;
    rightLegX = -1.18;
    leftLegX = 0.34;
    leftArmX = -1.25;
    rightArmX = -0.5;
    torsoPitch = 0.08;
  } else if (pose === 'throw_in') {
    const snap = THREE.MathUtils.clamp(kickImpulse, 0, 1);
    leftArmX = -2.78 + snap * 1.45;
    rightArmX = -2.78 + snap * 1.45;
    torsoPitch = -0.16 + snap * 0.44;
    leftLegX = 0.24;
    rightLegX = -0.24;
    targetLiftY = 0.02;
  } else if (pose === 'celebrate') {
    leftArmX = -2.45 + Math.sin(stridePhase * 1.4) * 0.2;
    rightArmX = -2.45 - Math.sin(stridePhase * 1.4) * 0.2;
    targetLiftY += Math.abs(Math.sin(stridePhase * 0.8)) * 0.14;
  } else if (pose === 'card_yellow' || pose === 'card_red') {
    rightArmX = -2.85;
    leftArmX = 0.08;
    torsoPitch = 0;
  }

  if (rig.cardMesh) {
    if (pose === 'card_yellow' || pose === 'card_red') {
      rig.cardMesh.visible = true;
      (rig.cardMesh.material as THREE.MeshBasicMaterial).color.setHex(
        pose === 'card_red' ? 0xef4444 : 0xfacc15
      );
    } else {
      rig.cardMesh.visible = false;
    }
  }

  rig.leftLegPivot.rotation.x = THREE.MathUtils.damp(rig.leftLegPivot.rotation.x, leftLegX, 16, safeDt);
  rig.rightLegPivot.rotation.x = THREE.MathUtils.damp(rig.rightLegPivot.rotation.x, rightLegX, 16, safeDt);
  rig.leftArmPivot.rotation.x = THREE.MathUtils.damp(rig.leftArmPivot.rotation.x, leftArmX, 15, safeDt);
  rig.rightArmPivot.rotation.x = THREE.MathUtils.damp(rig.rightArmPivot.rotation.x, rightArmX, 15, safeDt);
  rig.leftArmPivot.rotation.z = -flare;
  rig.rightArmPivot.rotation.z = flare;

  rig.torsoGroup.rotation.x = THREE.MathUtils.damp(rig.torsoGroup.rotation.x, torsoPitch, 10, safeDt);
  rig.smoothedDiveRoll = THREE.MathUtils.damp(rig.smoothedDiveRoll, targetDiveRoll, 12, safeDt);
  rig.smoothedBackTilt = THREE.MathUtils.damp(rig.smoothedBackTilt, targetBackTilt, 13, safeDt);
  rig.smoothedLiftY = THREE.MathUtils.damp(rig.smoothedLiftY, targetLiftY, 14, safeDt);

  rig.bodyGroup.rotation.z = rig.smoothedDiveRoll;
  rig.bodyGroup.rotation.x = rig.smoothedBackTilt;
  rig.bodyGroup.position.y = rig.smoothedLiftY;
}

export function createFootballModel(shared: SharedActorAssets): FootballRig {
  const root = new THREE.Group();
  const radius = 0.24;

  const ballMesh = new THREE.Mesh(
    shared.geometries.ball,
    new THREE.MeshStandardMaterial({
      map: shared.ballTex,
      roughness: 0.38,
      metalness: 0.05,
    })
  );
  ballMesh.position.y = radius;
  ballMesh.castShadow = true;

  const shadowMesh = new THREE.Mesh(
    shared.geometries.ballShadow,
    new THREE.MeshBasicMaterial({
      map: shared.shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
    })
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.025;

  root.add(ballMesh, shadowMesh);
  return { root, ballMesh, shadowMesh };
}
