import * as THREE from 'three';

export const PITCH_LENGTH = 105; // meters along X (-52.5 .. +52.5)
export const PITCH_WIDTH = 68; // meters along Z (-34 .. +34)
export const GOAL_WIDTH = 7.32;
export const GOAL_HEIGHT = 2.44;
export const GOAL_DEPTH = 2.2;

const _projVec = new THREE.Vector3();

/**
 * Exact 2D GCFF highlight coordinate (x: 0..100, y: 0..64) -> 3D pitch world coordinates (meters).
 * Home attacks +X (x=100 -> +52.5), Away attacks -X (x=0 -> -52.5).
 * Top of 2D canvas (y=0) maps to -Z (-34m), bottom (y=64) maps to +Z (+34m).
 */
export function map2dTo3dPitch(
  x2d: number,
  y2d: number,
  heightMeters = 0,
  out: THREE.Vector3 = _projVec
): THREE.Vector3 {
  const worldX = ((x2d / 100) - 0.5) * PITCH_LENGTH;
  const worldZ = ((y2d / 64) - 0.5) * PITCH_WIDTH;
  return out.set(worldX, heightMeters, worldZ);
}

function createSkyDomeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#050914'); // deep night zenith
  grad.addColorStop(0.28, '#0c162b');
  grad.addColorStop(0.46, '#162645'); // dusk indigo
  grad.addColorStop(0.54, '#213559'); // stadium horizon glow
  grad.addColorStop(0.66, '#131d30');
  grad.addColorStop(1.0, '#0b111d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStandSeatingTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#182132';
  ctx.fillRect(0, 0, 512, 256);

  const rowH = 16;
  const rows = 256 / rowH;
  const seatColors = ['#25324a', '#2c3d59', '#1e293b', '#334155', '#b45309', '#0284c7'];

  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    // Concrete step shadow
    ctx.fillStyle = '#0f1623';
    ctx.fillRect(0, y, 512, 4);

    // Seat dots / stylized crowd speckles
    for (let x = 2; x < 512; x += 8) {
      const hash = Math.abs(Math.sin(r * 31.7 + x * 17.3) * 1000) % 1;
      const colorIdx =
        hash > 0.91 ? 4 : hash > 0.82 ? 5 : Math.floor(hash * 4) % 4;
      ctx.fillStyle = seatColors[colorIdx];
      ctx.fillRect(x, y + 5, 6, 9);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 2);
  return tex;
}

function createPitchTurfTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 1326;
  const ctx = canvas.getContext('2d')!;

  // Base deep pitch surround
  ctx.fillStyle = '#183f26';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Margin around regulation markings inside the texture
  const padX = 78;
  const padY = 54;
  const w = canvas.width - padX * 2;
  const h = canvas.height - padY * 2;

  // Alternating mowed grass stripes (18 bands across 105m)
  const stripes = 18;
  const stripeW = w / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#1f5432' : '#246039';
    ctx.fillRect(padX + i * stripeW, padY, stripeW + 0.5, h);
  }

  // Subtle organic turf grain noise
  for (let i = 0; i < 14000; i++) {
    const rx = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const ry = (Math.sin(i * 78.233) * 19341.123) % 1;
    const px = Math.abs(rx) * canvas.width;
    const py = Math.abs(ry) * canvas.height;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.028)' : 'rgba(0,0,0,0.038)';
    ctx.fillRect(px, py, 2, 2);
  }

  // Crisp regulation white pitch lines (scaled from 105m x 68m)
  const sx = w / PITCH_LENGTH;
  const sy = h / PITCH_WIDTH;
  const cx = padX + w / 2;
  const cy = padY + h / 2;

  ctx.strokeStyle = 'rgba(241, 245, 249, 0.92)';
  ctx.fillStyle = 'rgba(241, 245, 249, 0.92)';
  ctx.lineWidth = 4.2;

  // Outer touchline & goal lines
  ctx.strokeRect(padX, padY, w, h);

  // Halfway line
  ctx.beginPath();
  ctx.moveTo(cx, padY);
  ctx.lineTo(cx, padY + h);
  ctx.stroke();

  // Center circle (9.15m radius) & spot
  ctx.beginPath();
  ctx.arc(cx, cy, 9.15 * sx, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
  ctx.fill();

  // Left & right penalty boxes (16.5m deep, 40.32m wide) + 6-yard boxes (5.5m deep, 18.32m wide)
  const penW = 16.5 * sx;
  const penH = 40.32 * sy;
  const sixW = 5.5 * sx;
  const sixH = 18.32 * sy;

  ctx.strokeRect(padX, cy - penH / 2, penW, penH);
  ctx.strokeRect(padX, cy - sixH / 2, sixW, sixH);
  ctx.beginPath();
  ctx.arc(padX + 11 * sx, cy, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(padX + 11 * sx, cy, 9.15 * sx, -0.92, 0.92);
  ctx.stroke();

  ctx.strokeRect(padX + w - penW, cy - penH / 2, penW, penH);
  ctx.strokeRect(padX + w - sixW, cy - sixH / 2, sixW, sixH);
  ctx.beginPath();
  ctx.arc(padX + w - 11 * sx, cy, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(padX + w - 11 * sx, cy, 9.15 * sx, Math.PI - 0.92, Math.PI + 0.92);
  ctx.stroke();

  // Corner arcs (1m radius)
  const cr = 1.4 * sx;
  ctx.beginPath();
  ctx.arc(padX, padY, cr, 0, Math.PI / 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(padX + w, padY, cr, Math.PI / 2, Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(padX + w, padY + h, cr, Math.PI, Math.PI * 1.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(padX, padY + h, cr, Math.PI * 1.5, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

function createNetTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.55)';
  ctx.lineWidth = 3;
  const step = 16;
  for (let i = 0; i <= 128; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 128);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(128, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 3);
  return tex;
}

function createAdBoardTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;

  const panels = [
    { bg: '#0f172a', accent: '#f59e0b', text: 'GCFF STUDIO 3D LAB' },
    { bg: '#111827', accent: '#38bdf8', text: 'CHAMPS CUP SERIES' },
    { bg: '#172033', accent: '#10b981', text: 'LIVE MATCH ENGINE' },
    { bg: '#0b0f17', accent: '#f59e0b', text: 'ATTEMPT 2 · ARENA' },
  ];

  const pw = canvas.width / panels.length;
  panels.forEach((p, idx) => {
    const x = idx * pw;
    ctx.fillStyle = p.bg;
    ctx.fillRect(x, 0, pw, canvas.height);
    ctx.fillStyle = p.accent;
    ctx.fillRect(x, 0, pw, 6);
    ctx.fillRect(x, canvas.height - 6, pw, 6);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(p.text, x + pw / 2, canvas.height / 2);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(4, 1);
  return tex;
}

function buildGoalAssembly(
  side: 'left' | 'right',
  postMat: THREE.Material,
  netMat: THREE.Material
): THREE.Group {
  const goal = new THREE.Group();
  const dir = side === 'left' ? -1 : 1;
  const halfW = GOAL_WIDTH / 2;
  const postRadius = 0.08;

  const postGeo = new THREE.CylinderGeometry(postRadius, postRadius, GOAL_HEIGHT, 12);
  const leftPost = new THREE.Mesh(postGeo, postMat);
  leftPost.position.set(0, GOAL_HEIGHT / 2, -halfW);
  leftPost.castShadow = true;

  const rightPost = new THREE.Mesh(postGeo, postMat);
  rightPost.position.set(0, GOAL_HEIGHT / 2, halfW);
  rightPost.castShadow = true;

  const crossbarGeo = new THREE.CylinderGeometry(postRadius, postRadius, GOAL_WIDTH + postRadius * 2, 12);
  crossbarGeo.rotateX(Math.PI / 2);
  const crossbar = new THREE.Mesh(crossbarGeo, postMat);
  crossbar.position.set(0, GOAL_HEIGHT, 0);
  crossbar.castShadow = true;

  const backGroundGeo = new THREE.CylinderGeometry(0.05, 0.05, GOAL_WIDTH, 10);
  backGroundGeo.rotateX(Math.PI / 2);
  const backGroundBar = new THREE.Mesh(backGroundGeo, postMat);
  backGroundBar.position.set(dir * GOAL_DEPTH, 0.05, 0);

  const sideGroundGeo = new THREE.CylinderGeometry(0.05, 0.05, GOAL_DEPTH, 10);
  sideGroundGeo.rotateZ(Math.PI / 2);
  const sideBarA = new THREE.Mesh(sideGroundGeo, postMat);
  sideBarA.position.set((dir * GOAL_DEPTH) / 2, 0.05, -halfW);
  const sideBarB = new THREE.Mesh(sideGroundGeo, postMat);
  sideBarB.position.set((dir * GOAL_DEPTH) / 2, 0.05, halfW);

  const topDepth = GOAL_DEPTH * 0.65;
  const topBarGeo = new THREE.CylinderGeometry(0.045, 0.045, topDepth, 8);
  topBarGeo.rotateZ(Math.PI / 2);
  const topBarA = new THREE.Mesh(topBarGeo, postMat);
  topBarA.position.set((dir * topDepth) / 2, GOAL_HEIGHT, -halfW);
  const topBarB = new THREE.Mesh(topBarGeo, postMat);
  topBarB.position.set((dir * topDepth) / 2, GOAL_HEIGHT, halfW);

  const backNetGeo = new THREE.PlaneGeometry(GOAL_WIDTH, Math.hypot(GOAL_HEIGHT, GOAL_DEPTH * 0.35));
  const backNet = new THREE.Mesh(backNetGeo, netMat);
  backNet.position.set(dir * (GOAL_DEPTH * 0.82), GOAL_HEIGHT / 2, 0);
  backNet.rotation.y = side === 'left' ? Math.PI / 2 : -Math.PI / 2;
  backNet.rotation.order = 'YXZ';
  backNet.rotation.x = 0.28;

  const sideNetGeo = new THREE.PlaneGeometry(GOAL_DEPTH * 0.88, GOAL_HEIGHT);
  const sideNetA = new THREE.Mesh(sideNetGeo, netMat);
  sideNetA.position.set((dir * GOAL_DEPTH) / 2.2, GOAL_HEIGHT / 2, -halfW);
  const sideNetB = new THREE.Mesh(sideNetGeo, netMat);
  sideNetB.position.set((dir * GOAL_DEPTH) / 2.2, GOAL_HEIGHT / 2, halfW);

  const roofNetGeo = new THREE.PlaneGeometry(topDepth, GOAL_WIDTH);
  roofNetGeo.rotateX(-Math.PI / 2);
  const roofNet = new THREE.Mesh(roofNetGeo, netMat);
  roofNet.position.set((dir * topDepth) / 2, GOAL_HEIGHT, 0);

  goal.add(
    leftPost,
    rightPost,
    crossbar,
    backGroundBar,
    sideBarA,
    sideBarB,
    topBarA,
    topBarB,
    backNet,
    sideNetA,
    sideNetB,
    roofNet
  );

  goal.position.set(dir * (PITCH_LENGTH / 2), 0, 0);
  return goal;
}

function buildCornerFlag(
  x: number,
  z: number,
  poleMat: THREE.Material,
  flagMat: THREE.Material
): THREE.Group {
  const flag = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 8), poleMat);
  pole.position.y = 0.75;
  pole.castShadow = true;

  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), flagMat);
  cap.position.y = 1.52;

  const pennant = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.02), flagMat);
  pennant.position.set(0.22, 1.32, 0);
  pennant.castShadow = true;

  flag.add(pole, cap, pennant);
  flag.position.set(x, 0, z);
  return flag;
}

function buildFloodlightTower(x: number, z: number): THREE.Group {
  const tower = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.7 });
  const headMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.35,
    metalness: 0.6,
  });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfde68a,
    emissiveIntensity: 1.6,
    roughness: 0.2,
  });

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.78, 30, 10), steelMat);
  mast.position.y = 15;

  const crossArm = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.5, 0.55), steelMat);
  crossArm.position.y = 30.2;

  const lampHousing = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.3, 0.7), headMat);
  lampHousing.position.set(0, 31.4, 0);

  const lampPanel = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 1.85), bulbMat);
  lampPanel.position.set(0, 31.4, 0.37);

  tower.add(mast, crossArm, lampHousing, lampPanel);
  tower.position.set(x, 0, z);
  tower.lookAt(0, 4, 0);
  return tower;
}

function buildDugout(x: number, z: number, accentHex: number): THREE.Group {
  const dugout = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.45 });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.35,
    metalness: 0.2,
    transparent: true,
    opacity: 0.85,
  });
  const seatMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.55, metalness: 0.1 });

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.8, 0.14), frameMat);
  backWall.position.set(0, 0.9, -0.6);
  backWall.castShadow = true;

  const roof = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.1, 1.5), roofMat);
  roof.position.set(0, 1.82, 0.05);
  roof.rotation.x = 0.08;

  const bench = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.45, 0.55), seatMat);
  bench.position.set(0, 0.32, -0.15);

  dugout.add(backWall, roof, bench);
  dugout.position.set(x, 0, z);
  return dugout;
}

export function buildStadiumPitch(maxAnisotropy: number): {
  group: THREE.Group;
  dispose: () => void;
} {
  const group = new THREE.Group();
  group.name = 'StadiumPitchRoot';

  const skyTex = createSkyDomeTexture();
  const standTex = createStandSeatingTexture();
  const turfTex = createPitchTurfTexture(maxAnisotropy);
  const netTex = createNetTexture();
  const adTex = createAdBoardTexture();

  // Gradient stadium twilight sky dome (replaces empty dark void)
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(285, 24, 16),
    new THREE.MeshBasicMaterial({
      map: skyTex,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    })
  );
  group.add(skyDome);

  // Outer stadium plaza ground extending cleanly into horizon fog
  const outerGroundGeo = new THREE.CircleGeometry(265, 48);
  outerGroundGeo.rotateX(-Math.PI / 2);
  const outerGroundMat = new THREE.MeshStandardMaterial({
    color: 0x111a2b,
    roughness: 0.94,
    metalness: 0.04,
  });
  const outerGround = new THREE.Mesh(outerGroundGeo, outerGroundMat);
  outerGround.position.y = -0.06;
  outerGround.receiveShadow = true;
  group.add(outerGround);

  // Outer concrete concourse ring around stadium bowl
  const concourseRing = new THREE.Mesh(
    new THREE.RingGeometry(82, 118, 48),
    new THREE.MeshStandardMaterial({ color: 0x1a2538, roughness: 0.88, metalness: 0.08 })
  );
  concourseRing.rotation.x = -Math.PI / 2;
  concourseRing.position.y = -0.04;
  group.add(concourseRing);

  // Stadium technical apron / track surround
  const apronGeo = new THREE.PlaneGeometry(PITCH_LENGTH + 22, PITCH_WIDTH + 18);
  apronGeo.rotateX(-Math.PI / 2);
  const apronMat = new THREE.MeshStandardMaterial({
    color: 0x162234,
    roughness: 0.88,
    metalness: 0.08,
  });
  const apron = new THREE.Mesh(apronGeo, apronMat);
  apron.position.y = -0.025;
  apron.receiveShadow = true;
  group.add(apron);

  // Main playable grass + baked crisp markings
  const texMarginScaleX = 2048 / (2048 - 78 * 2);
  const texMarginScaleZ = 1326 / (1326 - 54 * 2);
  const pitchGeo = new THREE.PlaneGeometry(PITCH_LENGTH * texMarginScaleX, PITCH_WIDTH * texMarginScaleZ);
  pitchGeo.rotateX(-Math.PI / 2);
  const pitchMat = new THREE.MeshStandardMaterial({
    map: turfTex,
    roughness: 0.86,
    metalness: 0.02,
  });
  const pitchMesh = new THREE.Mesh(pitchGeo, pitchMat);
  pitchMesh.position.y = 0;
  pitchMesh.receiveShadow = true;
  group.add(pitchMesh);

  // 4-Sided Perimeter LED Ad-Boards
  const adMat = new THREE.MeshStandardMaterial({
    map: adTex,
    roughness: 0.45,
    metalness: 0.1,
    emissive: 0x1e293b,
    emissiveIntensity: 0.28,
  });
  const northAd = new THREE.Mesh(new THREE.BoxGeometry(PITCH_LENGTH + 6, 1.05, 0.35), adMat);
  northAd.position.set(0, 0.525, -(PITCH_WIDTH / 2 + 5.2));
  northAd.castShadow = true;

  const southAd = new THREE.Mesh(new THREE.BoxGeometry(PITCH_LENGTH + 6, 1.05, 0.35), adMat);
  southAd.position.set(0, 0.525, PITCH_WIDTH / 2 + 5.2);
  southAd.castShadow = true;

  const westAd = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.05, PITCH_WIDTH + 6), adMat);
  westAd.position.set(-(PITCH_LENGTH / 2 + 6.4), 0.525, 0);
  westAd.castShadow = true;

  const eastAd = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.05, PITCH_WIDTH + 6), adMat);
  eastAd.position.set(PITCH_LENGTH / 2 + 6.4, 0.525, 0);
  eastAd.castShadow = true;
  group.add(northAd, southAd, westAd, eastAd);

  // Team Technical Dugouts on North sideline
  group.add(buildDugout(-12, -(PITCH_WIDTH / 2 + 3.0), 0xf59e0b));
  group.add(buildDugout(12, -(PITCH_WIDTH / 2 + 3.0), 0x38bdf8));

  // Complete 4-Sided Stepped Stadium Bowl + Roof Canopies
  const standConcreteMat = new THREE.MeshStandardMaterial({
    color: 0x172030,
    roughness: 0.84,
    metalness: 0.12,
  });
  const standSeatingMat = new THREE.MeshStandardMaterial({
    map: standTex,
    roughness: 0.78,
    metalness: 0.08,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x243247,
    roughness: 0.55,
    metalness: 0.35,
  });
  const roofLightStripMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfde68a,
    emissiveIntensity: 0.85,
  });

  // North & South 3-tier Main Stands + Canopies
  const sideTiers = [
    { w: PITCH_LENGTH + 18, h: 2.2, d: 6.5, y: 1.1, z: PITCH_WIDTH / 2 + 10.2 },
    { w: PITCH_LENGTH + 24, h: 2.6, d: 7.2, y: 3.3, z: PITCH_WIDTH / 2 + 16.5 },
    { w: PITCH_LENGTH + 30, h: 3.0, d: 7.6, y: 5.9, z: PITCH_WIDTH / 2 + 23.2 },
  ];
  for (const sideSign of [-1, 1] as const) {
    for (const t of sideTiers) {
      const tier = new THREE.Mesh(new THREE.BoxGeometry(t.w, t.h, t.d), standSeatingMat);
      tier.position.set(0, t.y, sideSign * t.z);
      tier.receiveShadow = true;
      group.add(tier);
    }

    // Outer stadium facade wall behind top tier
    const backWall = new THREE.Mesh(
      new THREE.BoxGeometry(PITCH_LENGTH + 34, 12.5, 1.4),
      standConcreteMat
    );
    backWall.position.set(0, 6.25, sideSign * (PITCH_WIDTH / 2 + 27.6));
    group.add(backWall);

    // Cantilevered roof canopy + warm stadium light strip
    const roof = new THREE.Mesh(new THREE.BoxGeometry(PITCH_LENGTH + 34, 0.8, 16), roofMat);
    roof.position.set(0, 13.0, sideSign * (PITCH_WIDTH / 2 + 20.5));
    roof.rotation.x = sideSign * -0.11;
    group.add(roof);

    const lightStrip = new THREE.Mesh(
      new THREE.BoxGeometry(PITCH_LENGTH + 20, 0.25, 0.45),
      roofLightStripMat
    );
    lightStrip.position.set(0, 12.0, sideSign * (PITCH_WIDTH / 2 + 13.5));
    group.add(lightStrip);
  }

  // East & West Goal-End 2-tier Stands + End Canopies
  const endTiers = [
    { d: PITCH_WIDTH + 16, h: 2.2, w: 6.5, y: 1.1, x: PITCH_LENGTH / 2 + 11.4 },
    { d: PITCH_WIDTH + 24, h: 2.8, w: 7.5, y: 3.4, x: PITCH_LENGTH / 2 + 18.0 },
  ];
  for (const endSign of [-1, 1] as const) {
    for (const t of endTiers) {
      const tier = new THREE.Mesh(new THREE.BoxGeometry(t.w, t.h, t.d), standSeatingMat);
      tier.position.set(endSign * t.x, t.y, 0);
      tier.receiveShadow = true;
      group.add(tier);
    }

    const endWall = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 9.8, PITCH_WIDTH + 30),
      standConcreteMat
    );
    endWall.position.set(endSign * (PITCH_LENGTH / 2 + 22.3), 4.9, 0);
    group.add(endWall);

    const endRoof = new THREE.Mesh(
      new THREE.BoxGeometry(12, 0.7, PITCH_WIDTH + 28),
      roofMat
    );
    endRoof.position.set(endSign * (PITCH_LENGTH / 2 + 17.5), 10.2, 0);
    endRoof.rotation.z = endSign * 0.1;
    group.add(endRoof);
  }

  // 4 Corner Structural Bowl Towers (closes corners so bowl has zero gaps)
  const cornerGeo = new THREE.BoxGeometry(14, 10.5, 14);
  const cxCorner = PITCH_LENGTH / 2 + 17.5;
  const czCorner = PITCH_WIDTH / 2 + 20.5;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const cornerBlock = new THREE.Mesh(cornerGeo, standConcreteMat);
      cornerBlock.position.set(sx * cxCorner, 5.25, sz * czCorner);
      group.add(cornerBlock);
    }
  }

  // Goals (left = Away defends, right = Home defends)
  const postMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.28,
    metalness: 0.35,
  });
  const netMat = new THREE.MeshStandardMaterial({
    map: netTex,
    transparent: true,
    opacity: 0.58,
    side: THREE.DoubleSide,
    depthWrite: false,
    roughness: 0.7,
  });
  group.add(buildGoalAssembly('left', postMat, netMat));
  group.add(buildGoalAssembly('right', postMat, netMat));

  // Corner flags
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.4, metalness: 0.2 });
  const flagMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.65, metalness: 0.05 });
  const hx = PITCH_LENGTH / 2;
  const hz = PITCH_WIDTH / 2;
  group.add(
    buildCornerFlag(-hx, -hz, poleMat, flagMat),
    buildCornerFlag(hx, -hz, poleMat, flagMat),
    buildCornerFlag(-hx, hz, poleMat, flagMat),
    buildCornerFlag(hx, hz, poleMat, flagMat)
  );

  // 4 Tall Corner Floodlight Towers
  group.add(
    buildFloodlightTower(-68, -48),
    buildFloodlightTower(68, -48),
    buildFloodlightTower(-68, 48),
    buildFloodlightTower(68, 48)
  );

  const dispose = () => {
    skyTex.dispose();
    standTex.dispose();
    turfTex.dispose();
    netTex.dispose();
    adTex.dispose();
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  };

  return { group, dispose };
}
