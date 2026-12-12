import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  Activity,
  Box,
  ChevronDown,
  ChevronUp,
  Eye,
  FastForward,
  FileUp,
  Pause,
  Play,
  RotateCcw,
  Video,
} from 'lucide-react';
import { buildStadiumPitch, map2dTo3dPitch } from '../testing3d/pitchBuilder';
import {
  animatePlayerRig,
  createFootballModel,
  createPlayerModel,
  createSharedActorAssets,
  getLocomotionState,
  getStanceTargetSpeed,
  setRigJerseyNumber,
  type FootballRig,
  type PlayerActorRig,
} from '../testing3d/playerModels';
import {
  collectSelectableMatches,
  MatchEngine3D,
  type LiveMatchStatsSnapshot,
} from '../testing3d/matchSimulator3d';
import type {
  CameraPresetId,
  GlbInspectionReport,
  LocomotionStance,
  PlayerModelTier,
  SceneMetrics,
  TestingSceneMode,
} from '../testing3d/types';
import type { MatchesDatabase, StateFile } from '../types/gcff';

// Pre-allocated math helpers (zero GC inside animation loop)
const _tmpPos = new THREE.Vector3();
const _targetCamPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _ballWorld = new THREE.Vector3();
const _rollAxis = new THREE.Vector3();

function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (!obj.geometry.userData?.shared) {
        obj.geometry.dispose();
      }
      if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
      else obj.material.dispose();
    } else if (obj instanceof THREE.Sprite) {
      obj.material.map?.dispose();
      obj.material.dispose();
    }
  });
}

function setGroupWireframe(root: THREE.Object3D, enabled: boolean): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if ('wireframe' in m) {
          (m as THREE.MeshStandardMaterial).wireframe = enabled;
        }
      }
    }
  });
}

function getCameraTargetForPreset(
  preset: CameraPresetId,
  mode: TestingSceneMode,
  ballPos: THREE.Vector3,
  outPos: THREE.Vector3,
  outLook: THREE.Vector3
): void {
  if (mode === 'model_lab' || mode === 'glb_preview') {
    if (preset === 'tactical') {
      outPos.set(0, 8.5, 8.5);
      outLook.set(0, 0.9, 0);
    } else if (preset === 'behind_goal') {
      outPos.set(-4.2, 1.9, 0);
      outLook.set(0, 1.0, 0);
    } else {
      outPos.set(3.2, 2.3, 4.4);
      outLook.set(0, 1.0, 0);
    }
    return;
  }

  switch (preset) {
    case 'tactical':
      outPos.set(0, 86, 22);
      outLook.set(0, 0, 0);
      break;
    case 'behind_goal':
      outPos.set(66, 9.5, 0);
      outLook.set(16, 1.2, 0);
      break;
    case 'ball_follow':
      outPos.set(ballPos.x - 16, 11.5, ballPos.z + 20);
      outLook.set(ballPos.x + 2, 0.8, ballPos.z);
      break;
    case 'broadcast':
    default:
      outPos.set(0, 38, 62);
      outLook.set(0, 0, 2);
      break;
  }
}

interface TestingViewProps {
  state?: StateFile | null;
  matchesDb?: MatchesDatabase | null;
}

export function TestingView({ state = null, matchesDb = null }: TestingViewProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const matchOptions = useMemo(() => collectSelectableMatches(state, matchesDb), [state, matchesDb]);
  const [selectedMatchId, setSelectedMatchId] = useState<string>(() => matchOptions[0]?.id || '');

  const selectedOption = useMemo(
    () => matchOptions.find((m) => m.id === selectedMatchId) || matchOptions[0],
    [matchOptions, selectedMatchId]
  );

  const [mode, setMode] = useState<TestingSceneMode>('pitch_drill');
  const [modelTier, setModelTier] = useState<PlayerModelTier>('articulated');
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('broadcast');
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [speed, setSpeed] = useState<1 | 2 | 4 | 8>(1);
  const [wireframe, setWireframe] = useState<boolean>(false);
  const [dockOpen, setDockOpen] = useState<boolean>(true);
  const [statsOpen, setStatsOpen] = useState<boolean>(true);
  const [labStance, setLabStance] = useState<LocomotionStance>('auto');
  const [activeLabLabel, setActiveLabLabel] = useState<string>('Sprint');

  const [liveStats, setLiveStats] = useState<LiveMatchStatsSnapshot | null>(null);
  const [metrics, setMetrics] = useState<SceneMetrics>({
    drawCalls: 0,
    triangles: 0,
    actorCount: 23,
    partsPerPlayer: 10,
    softwareWebGL: false,
  });
  const [glbReport, setGlbReport] = useState<GlbInspectionReport | null>(null);
  const [glbError, setGlbError] = useState<string | null>(null);

  // Refs read by Three.js loop without remounting WebGL
  const modeRef = useRef<TestingSceneMode>(mode);
  const modelTierRef = useRef<PlayerModelTier>(modelTier);
  const cameraPresetRef = useRef<CameraPresetId>(cameraPreset);
  const playingRef = useRef<boolean>(isPlaying);
  const speedRef = useRef<number>(speed);
  const wireframeRef = useRef<boolean>(wireframe);
  const labStanceRef = useRef<LocomotionStance>(labStance);

  const engineRef = useRef<MatchEngine3D | null>(null);
  const cameraTweenRef = useRef<boolean>(true);
  const rebuildActorsTriggerRef = useRef<(() => void) | null>(null);
  const loadGlbFileTriggerRef = useRef<((file: File) => void) | null>(null);

  modeRef.current = mode;
  modelTierRef.current = modelTier;
  cameraPresetRef.current = cameraPreset;
  playingRef.current = isPlaying;
  speedRef.current = speed;
  wireframeRef.current = wireframe;
  labStanceRef.current = labStance;

  // Initialize / reload MatchEngine3D whenever selected match or save changes
  const reloadMatchEngine = () => {
    if (!selectedOption) return;
    const engine = new MatchEngine3D(selectedOption.match, state);
    engineRef.current = engine;
    setLiveStats(engine.getFrameView().stats);
    rebuildActorsTriggerRef.current?.();
  };

  useEffect(() => {
    reloadMatchEngine();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedOption, state]);

  // Toggle dock via 'H' shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key.toLowerCase() === 'h' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        setDockOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Re-apply mode/tier/wireframe transitions cleanly inside existing WebGL context
  useEffect(() => {
    rebuildActorsTriggerRef.current?.();
  }, [mode, modelTier, wireframe]);

  const handleSelectCameraPreset = (preset: CameraPresetId) => {
    setCameraPreset(preset);
    cameraPresetRef.current = preset;
    cameraTweenRef.current = true;
  };

  const handleNextEvent = () => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.jumpToNextEvent();
    setLiveStats(eng.getFrameView().stats);
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param) || '');
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = Math.max(320, container.clientWidth);
    const height = Math.max(360, container.clientHeight);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x111a2b);
    scene.fog = new THREE.FogExp2(0x142035, 0.0032);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.25, 650);
    camera.position.set(0, 38, 62);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.minDistance = 2.0;
    controls.maxDistance = 155;
    controls.target.set(0, 0, 2);

    controls.addEventListener('start', () => {
      cameraTweenRef.current = false;
    });

    // 3-Point Warm/Cool Stadium Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x163321, 0.9);
    hemiLight.position.set(0, 60, 0);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff3d6, 1.9);
    keyLight.position.set(-42, 62, 36);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 10;
    keyLight.shadow.camera.far = 180;
    keyLight.shadow.camera.left = -64;
    keyLight.shadow.camera.right = 64;
    keyLight.shadow.camera.top = 46;
    keyLight.shadow.camera.bottom = -46;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xbae6fd, 0.75);
    rimLight.position.set(48, 36, -42);
    scene.add(rimLight);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const { group: pitchGroup, dispose: disposePitch } = buildStadiumPitch(maxAniso);
    scene.add(pitchGroup);

    const sharedAssets = createSharedActorAssets();
    const actorsRoot = new THREE.Group();
    const labRoot = new THREE.Group();
    const glbRoot = new THREE.Group();
    scene.add(actorsRoot, labRoot, glbRoot);

    let playerRigs: Array<{ rig: PlayerActorRig; stridePhase: number }> = [];
    let refRig: { rig: PlayerActorRig; stridePhase: number } | null = null;
    let drillBallRig: FootballRig | null = null;
    let labHomeRig: PlayerActorRig | null = null;
    let labAwayRig: PlayerActorRig | null = null;
    let labBallRig: FootballRig | null = null;
    let glbMixer: THREE.AnimationMixer | null = null;

    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 3.5, 0.14, 32),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.45 })
    );
    pedestal.position.y = 0.07;
    pedestal.receiveShadow = true;
    labRoot.add(pedestal);

    const rebuildSceneObjects = () => {
      for (const item of playerRigs) {
        actorsRoot.remove(item.rig.root);
        disposeObject3D(item.rig.root);
      }
      playerRigs = [];
      if (refRig) {
        actorsRoot.remove(refRig.rig.root);
        disposeObject3D(refRig.rig.root);
        refRig = null;
      }
      if (drillBallRig) {
        actorsRoot.remove(drillBallRig.root);
        disposeObject3D(drillBallRig.root);
        drillBallRig = null;
      }
      if (labHomeRig) {
        labRoot.remove(labHomeRig.root);
        disposeObject3D(labHomeRig.root);
        labHomeRig = null;
      }
      if (labAwayRig) {
        labRoot.remove(labAwayRig.root);
        disposeObject3D(labAwayRig.root);
        labAwayRig = null;
      }
      if (labBallRig) {
        labRoot.remove(labBallRig.root);
        disposeObject3D(labBallRig.root);
        labBallRig = null;
      }

      const activeMode = modeRef.current;
      const tier = modelTierRef.current;
      const wf = wireframeRef.current;

      actorsRoot.visible = activeMode === 'pitch_drill';
      labRoot.visible = activeMode === 'model_lab';
      glbRoot.visible = activeMode === 'glb_preview';
      pitchGroup.visible = activeMode === 'pitch_drill';

      let partsPerPlayer = tier === 'articulated' ? 10 : 4;
      let actorCount = 0;

      if (activeMode === 'pitch_drill' && engineRef.current) {
        const eng = engineRef.current;
        eng.onSubstitution = (slotIdx, newNum) => {
          const entry = playerRigs[slotIdx];
          if (entry) setRigJerseyNumber(entry.rig, newNum);
        };

        playerRigs = eng.players.map((p, idx) => {
          const colors = p.side === 'H' ? eng.homeColors : eng.awayColors;
          const isGk = p.slotPos === 'GK';
          const rig = createPlayerModel(
            tier,
            {
              primaryHex: isGk
                ? p.side === 'H'
                  ? '#10b981'
                  : '#a855f7'
                : colors.primary,
              secondaryHex: colors.secondary,
              skinHex: p.skinHex,
              jerseyNum: p.jerseyNum,
              isKeeper: isGk,
            },
            sharedAssets
          );
          rig.root.position.set(p.wx, 0, p.wz);
          rig.root.rotation.y = p.side === 'A' ? -Math.PI / 2 : Math.PI / 2;
          setGroupWireframe(rig.root, wf);
          actorsRoot.add(rig.root);
          partsPerPlayer = rig.partCount;
          return { rig, stridePhase: idx * 0.65 };
        });

        const refModel = createPlayerModel(
          tier,
          {
            primaryHex: '#eab308',
            secondaryHex: '#0f172a',
            skinHex: '#e7bfa5',
            jerseyNum: 0,
            isReferee: true,
          },
          sharedAssets
        );
        setGroupWireframe(refModel.root, wf);
        actorsRoot.add(refModel.root);
        refRig = { rig: refModel, stridePhase: 0 };

        drillBallRig = createFootballModel(sharedAssets);
        setGroupWireframe(drillBallRig.root, wf);
        actorsRoot.add(drillBallRig.root);
        actorCount = playerRigs.length + 1;
      } else if (activeMode === 'model_lab') {
        const hc = engineRef.current?.homeColors || { primary: '#f59e0b', secondary: '#1e293b' };
        const ac = engineRef.current?.awayColors || { primary: '#38bdf8', secondary: '#0f172a' };

        labHomeRig = createPlayerModel(
          tier,
          { primaryHex: hc.primary, secondaryHex: hc.secondary, skinHex: '#d9a47e', jerseyNum: 10 },
          sharedAssets
        );
        labHomeRig.root.position.set(-1.1, 0.14, 0);
        labHomeRig.hasBallRing.visible = true;
        setGroupWireframe(labHomeRig.root, wf);

        labAwayRig = createPlayerModel(
          tier,
          { primaryHex: ac.primary, secondaryHex: ac.secondary, skinHex: '#7d4e34', jerseyNum: 4 },
          sharedAssets
        );
        labAwayRig.root.position.set(1.1, 0.14, 0);
        labAwayRig.root.rotation.y = Math.PI;
        setGroupWireframe(labAwayRig.root, wf);

        labBallRig = createFootballModel(sharedAssets);
        labBallRig.root.position.set(0, 0.14, 0.9);
        setGroupWireframe(labBallRig.root, wf);

        labRoot.add(labHomeRig.root, labAwayRig.root, labBallRig.root);
        partsPerPlayer = labHomeRig.partCount;
        actorCount = 2;
      } else {
        setGroupWireframe(glbRoot, wf);
        actorCount = glbRoot.children.length;
      }

      setGroupWireframe(pitchGroup, wf);
      setMetrics((prev) => ({
        ...prev,
        actorCount,
        partsPerPlayer,
        softwareWebGL: isSoftwareGl,
      }));
    };

    rebuildActorsTriggerRef.current = rebuildSceneObjects;
    rebuildSceneObjects();

    // Optional Local GLB/GLTF File Tester
    const gltfLoader = new GLTFLoader();
    loadGlbFileTriggerRef.current = (file: File) => {
      setGlbError(null);
      const blobUrl = URL.createObjectURL(file);
      gltfLoader.load(
        blobUrl,
        (gltf) => {
          URL.revokeObjectURL(blobUrl);
          if (glbMixer) {
            glbMixer.stopAllAction();
            glbMixer = null;
          }
          while (glbRoot.children.length > 0) {
            const child = glbRoot.children[0];
            glbRoot.remove(child);
            disposeObject3D(child);
          }

          const model = gltf.scene;
          const box = new THREE.Box3().setFromObject(model);
          const size = new THREE.Vector3();
          box.getSize(size);
          const maxY = Math.max(0.01, size.y);
          model.scale.setScalar(1.88 / maxY);

          const scaledBox = new THREE.Box3().setFromObject(model);
          const scaledCenter = new THREE.Vector3();
          scaledBox.getCenter(scaledCenter);
          model.position.x -= scaledCenter.x;
          model.position.z -= scaledCenter.z;
          model.position.y -= scaledBox.min.y;

          let meshCount = 0;
          let triangleCount = 0;
          const materials = new Set<THREE.Material>();
          let hasSkeleton = false;
          let boneCount = 0;

          model.traverse((obj) => {
            if (obj instanceof THREE.Mesh) {
              meshCount++;
              obj.castShadow = true;
              obj.receiveShadow = true;
              const geom = obj.geometry;
              if (geom.index) triangleCount += Math.floor(geom.index.count / 3);
              else if (geom.attributes.position)
                triangleCount += Math.floor(geom.attributes.position.count / 3);
              if (Array.isArray(obj.material)) obj.material.forEach((m) => materials.add(m));
              else if (obj.material) materials.add(obj.material);
            }
            if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
              hasSkeleton = true;
              boneCount = Math.max(
                boneCount,
                (obj as THREE.SkinnedMesh).skeleton?.bones?.length || 0
              );
            }
          });

          if (gltf.animations && gltf.animations.length > 0) {
            glbMixer = new THREE.AnimationMixer(model);
            glbMixer.clipAction(gltf.animations[0]).play();
          }

          const pad = new THREE.Mesh(
            new THREE.CylinderGeometry(1.8, 2.0, 0.1, 28),
            new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.4 })
          );
          pad.position.y = -0.05;
          pad.receiveShadow = true;
          glbRoot.add(pad, model);
          setGroupWireframe(glbRoot, wireframeRef.current);

          setGlbReport({
            fileName: file.name,
            meshCount,
            triangleCount,
            materialCount: materials.size,
            hasSkeleton,
            boneCount,
            animationNames: gltf.animations.map((c) => c.name || 'Unnamed Clip'),
            dimensionsMeters: {
              x: Number(size.x.toFixed(2)),
              y: Number(size.y.toFixed(2)),
              z: Number(size.z.toFixed(2)),
            },
          });

          setMode('glb_preview');
          modeRef.current = 'glb_preview';
          cameraPresetRef.current = 'broadcast';
          setCameraPreset('broadcast');
          cameraTweenRef.current = true;
        },
        undefined,
        (err) => {
          URL.revokeObjectURL(blobUrl);
          setGlbError(err instanceof Error ? err.message : 'Failed to parse GLB/GLTF file.');
        }
      );
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;
    let uiSyncAccum = 0;
    let labTime = 0;
    let labHomePhase = 0;
    let labAwayPhase = 1.5;
    let currentLabStateStr = 'Sprint';

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const dt = Math.min(0.06, clock.getDelta());
      const activeMode = modeRef.current;
      const playing = playingRef.current;
      const mult = speedRef.current;

      if (activeMode === 'pitch_drill' && engineRef.current) {
        const eng = engineRef.current;
        if (playing) {
          eng.step(dt * mult);
        }
        const view = eng.getFrameView();
        map2dTo3dPitch(view.ballX, view.ballY, 0, _ballWorld);

        for (let i = 0; i < playerRigs.length; i++) {
          const item = playerRigs[i];
          const p = view.players[i];
          if (!p) continue;

          item.rig.root.position.set(p.wx, 0, p.wz);
          item.rig.hasBallRing.visible = view.ballCarrierIndex === i;

          const targetYaw =
            p.speedMps >= 0.35
              ? Math.atan2(p.vx, p.vz)
              : Math.atan2(_ballWorld.x - p.wx, _ballWorld.z - p.wz);
          const curYaw = item.rig.root.rotation.y;
          let diff = targetYaw - curYaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          item.rig.root.rotation.y = curYaw + diff * Math.min(1, dt * 7);

          if (playing) {
            const cycleRate = p.speedMps < 0.45 ? 1.8 : 2.5 + p.speedMps * 1.45;
            item.stridePhase += dt * Math.min(3, mult) * cycleRate;
          }
          animatePlayerRig(item.rig, item.stridePhase, p.speedMps, p.kickPulse, dt, p.pose);
        }

        if (refRig) {
          map2dTo3dPitch(view.refX, view.refY, 0, _tmpPos);
          refRig.rig.root.position.copy(_tmpPos);
          const targetYaw =
            view.refSpeedMps >= 0.45
              ? Math.atan2(view.refVx, view.refVz)
              : Math.atan2(_ballWorld.x - _tmpPos.x, _ballWorld.z - _tmpPos.z);
          const curYaw = refRig.rig.root.rotation.y;
          let diff = targetYaw - curYaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          refRig.rig.root.rotation.y = curYaw + diff * Math.min(1, dt * 10);

          if (playing) {
            refRig.stridePhase +=
              dt * Math.min(3, mult) * (view.refSpeedMps < 0.45 ? 1.8 : 2.5 + view.refSpeedMps * 1.45);
          }
          animatePlayerRig(
            refRig.rig,
            refRig.stridePhase,
            view.refSpeedMps,
            0,
            dt,
            view.refPose
          );
        }

        if (drillBallRig) {
          const prevX = drillBallRig.root.position.x;
          const prevZ = drillBallRig.root.position.z;
          drillBallRig.root.position.set(_ballWorld.x, 0, _ballWorld.z);
          drillBallRig.ballMesh.position.y = 0.24 + view.ballHeight;

          const shadowScale = Math.max(0.35, 1 - view.ballHeight * 0.14);
          drillBallRig.shadowMesh.scale.setScalar(shadowScale);
          (drillBallRig.shadowMesh.material as THREE.MeshBasicMaterial).opacity = Math.max(
            0.16,
            0.65 - view.ballHeight * 0.12
          );

          const dx = _ballWorld.x - prevX;
          const dz = _ballWorld.z - prevZ;
          const dist = Math.hypot(dx, dz);
          if (dist > 0.001 && dist < 8) {
            _rollAxis.set(dz, 0, -dx).normalize();
            drillBallRig.ballMesh.rotateOnWorldAxis(_rollAxis, dist / 0.24);
          }
        }
      } else if (activeMode === 'model_lab') {
        if (playing) labTime += dt * Math.min(2, mult);
        labRoot.rotation.y = labTime * 0.4;

        const stanceSetting = labStanceRef.current;
        let homeTargetSpeed = 0;
        let awayTargetSpeed = 0;
        if (stanceSetting === 'auto') {
          const cycle = Math.floor(labTime / 2.8) % 4;
          const states = ['idle', 'jog', 'run', 'sprint'] as const;
          const chosen = states[cycle];
          homeTargetSpeed = getStanceTargetSpeed(chosen);
          awayTargetSpeed = getStanceTargetSpeed(states[(cycle + 1) % 4]);
        } else {
          homeTargetSpeed = getStanceTargetSpeed(stanceSetting);
          awayTargetSpeed = homeTargetSpeed;
        }
        const label = getLocomotionState(homeTargetSpeed);
        currentLabStateStr = label.charAt(0).toUpperCase() + label.slice(1);

        if (playing) {
          labHomePhase += dt * (homeTargetSpeed < 0.45 ? 1.8 : 2.5 + homeTargetSpeed * 1.45);
          labAwayPhase += dt * (awayTargetSpeed < 0.45 ? 1.8 : 2.5 + awayTargetSpeed * 1.45);
        }
        if (labHomeRig) {
          animatePlayerRig(
            labHomeRig,
            labHomePhase,
            homeTargetSpeed,
            homeTargetSpeed > 3.5 ? Math.max(0, Math.sin(labTime * 1.8)) : 0,
            dt
          );
        }
        if (labAwayRig) {
          animatePlayerRig(labAwayRig, labAwayPhase, awayTargetSpeed, 0, dt);
        }
        if (labBallRig) {
          labBallRig.ballMesh.rotation.y = labTime * 2.2;
          labBallRig.ballMesh.position.y = 0.24 + Math.abs(Math.sin(labTime * 2.4)) * 0.45;
        }
        _ballWorld.set(0, 0.5, 0);
      } else {
        if (playing && glbMixer) {
          glbMixer.update(dt * Math.min(2, mult));
        } else if (playing) {
          glbRoot.rotation.y += dt * 0.45;
        }
        _ballWorld.set(0, 0.9, 0);
      }

      if (cameraTweenRef.current || cameraPresetRef.current === 'ball_follow') {
        getCameraTargetForPreset(
          cameraPresetRef.current,
          activeMode,
          _ballWorld,
          _targetCamPos,
          _targetLook
        );
        const lambda = cameraPresetRef.current === 'ball_follow' ? 4.2 : 6.0;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetCamPos.x, lambda, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetCamPos.y, lambda, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetCamPos.z, lambda, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLook.x, lambda, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLook.y, lambda, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLook.z, lambda, dt);

        if (
          cameraPresetRef.current !== 'ball_follow' &&
          camera.position.distanceToSquared(_targetCamPos) < 0.04
        ) {
          cameraTweenRef.current = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      // Throttled HUD sync (5 Hz)
      uiSyncAccum += dt;
      if (uiSyncAccum >= 0.2) {
        uiSyncAccum = 0;
        if (activeMode === 'pitch_drill' && engineRef.current) {
          setLiveStats(engineRef.current.getFrameView().stats);
        } else if (activeMode === 'model_lab') {
          setActiveLabLabel(currentLabStateStr);
        }
        setMetrics((prev) => ({
          ...prev,
          drawCalls: renderer.info.render.calls,
          triangles: renderer.info.render.triangles,
        }));
      }

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(320, Math.floor(entry.contentRect.width));
      const h = Math.max(360, Math.floor(entry.contentRect.height));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.dispose();
      if (glbMixer) glbMixer.stopAllAction();
      disposeObject3D(actorsRoot);
      disposeObject3D(labRoot);
      disposeObject3D(glbRoot);
      disposePitch();
      sharedAssets.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const goalTypeSummary = (map: LiveMatchStatsSnapshot['homeGoalTypes']) =>
    Object.entries(map)
      .map(([k, v]) => `${k}×${v}`)
      .join(', ');

  return (
    <div className="relative mx-auto h-[calc(100vh-70px)] min-h-[560px] w-full overflow-hidden bg-[#0B0F17]">
      <div ref={mountRef} className="h-full w-full" />

      {/* Top-Left Scoreboard & Coded AI Readout */}
      <div className="pointer-events-none absolute left-4 top-4 z-10 flex max-w-[min(560px,92vw)] flex-col gap-2">
        <div className="rounded-md border border-white/15 bg-[#0B0F17]/95 px-3.5 py-2 shadow-lg">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-display text-xs font-bold tracking-wide text-sky-300">
              3D MATCH ENGINE · ATTEMPT 5
            </span>
            <span className="border border-white/15 bg-white/[0.05] px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
              CAUSAL FLOW + 15 GOAL TYPES
            </span>
          </div>

          {mode === 'pitch_drill' && liveStats ? (
            <>
              <div className="mt-1.5 flex flex-wrap items-center gap-2.5 text-sm font-bold text-white tabular-nums">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="inline-block h-2.5 w-2.5 rounded-sm border border-white/25"
                    style={{ backgroundColor: liveStats.homeColors.primary }}
                  />
                  {liveStats.homeName}
                </span>
                <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-amber-300">
                  {liveStats.homeGoals} – {liveStats.awayGoals}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  {liveStats.awayName}
                  <span
                    className="inline-block h-2.5 w-2.5 rounded-sm border border-white/25"
                    style={{ backgroundColor: liveStats.awayColors.primary }}
                  />
                </span>
                <span className="ml-auto font-mono text-xs text-emerald-300">
                  {liveStats.finished
                    ? 'FT 90:00'
                    : liveStats.minute >= 90
                    ? `90+${Math.floor(liveStats.minute) - 90}' (${liveStats.clockText})`
                    : `${Math.floor(liveStats.minute)}' (${liveStats.clockText})`}
                </span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[10px] text-slate-400">
                <span>
                  Formations: {liveStats.homeFormation} ({liveStats.homeStyle}) vs {liveStats.awayFormation} ({liveStats.awayStyle})
                </span>
                <span className="text-slate-600">|</span>
                <span>{metrics.drawCalls} draws · {metrics.triangles.toLocaleString()} tris</span>
              </div>
              <div className="mt-1 truncate font-mono text-[11px] text-sky-200">
                {liveStats.aiStatusText}
              </div>
            </>
          ) : (
            <div className="mt-1 flex flex-wrap items-center gap-3 font-mono text-[10px] text-slate-400 tabular-nums">
              <span>
                {mode === 'model_lab'
                  ? `Model Turntable · Stance: ${activeLabLabel}`
                  : glbReport
                  ? `GLB: ${glbReport.fileName}`
                  : 'GLB Model Drop-In Tester'}
              </span>
              <span className="text-slate-600">|</span>
              <span>{metrics.actorCount} actors · {metrics.partsPerPlayer} parts</span>
              <span>{metrics.drawCalls} draws · {metrics.triangles.toLocaleString()} tris</span>
            </div>
          )}
        </div>

        {mode === 'pitch_drill' && liveStats?.eventBannerText && (
          <div className="rounded-md border border-amber-400/50 bg-[#141b29]/95 px-3 py-1.5 text-xs font-semibold text-amber-300 shadow-lg">
            {liveStats.eventBannerText}
          </div>
        )}

        {mode === 'glb_preview' && glbReport && (
          <div className="rounded-md border border-sky-400/30 bg-[#0B0F17]/95 px-3 py-1.5 font-mono text-[10px] text-slate-300 shadow-lg">
            Meshes {glbReport.meshCount} · Mats {glbReport.materialCount} ·{' '}
            {glbReport.hasSkeleton ? `Rigged (${glbReport.boneCount} bones)` : 'Static Mesh'} ·{' '}
            {glbReport.animationNames.length > 0
              ? `Clips: ${glbReport.animationNames.slice(0, 2).join(', ')}`
              : 'No Clips'}
          </div>
        )}

        {glbError && (
          <div className="rounded-md border border-rose-500/40 bg-rose-950/95 px-3 py-1.5 text-xs text-rose-200">
            {glbError}
          </div>
        )}
      </div>

      {/* Top-Right Compact Live Match Stat Board */}
      {mode === 'pitch_drill' && statsOpen && liveStats && (
        <div className="absolute right-4 top-4 z-10 w-[min(320px,90vw)] rounded-md border border-white/15 bg-[#0B0F17]/95 p-3 shadow-xl">
          <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-200">
              <Activity className="h-3.5 w-3.5 text-emerald-400" />
              Live Match Stats
            </span>
            <span className="font-mono text-[10px] text-slate-400">
              {liveStats.finished ? 'FINAL MATCH REPORT' : 'LIVE TELEMETRY'}
            </span>
          </div>

          <div className="mt-2 space-y-1 font-mono text-[11px] tabular-nums">
            {[
              ['Possession', `${liveStats.homePossPct}%`, `${liveStats.awayPossPct}%`],
              ['Passes', String(liveStats.homePasses), String(liveStats.awayPasses)],
              ['Key Passes', String(liveStats.homeKeyPasses), String(liveStats.awayKeyPasses)],
              ['Shots (SoT)', `${liveStats.homeShots} (${liveStats.homeSot})`, `${liveStats.awayShots} (${liveStats.awaySot})`],
              ['GK Saves', String(liveStats.homeSaves), String(liveStats.awaySaves)],
              ['Big Chances', String(liveStats.homeBigChances), String(liveStats.awayBigChances)],
              ['xG', liveStats.homeXg.toFixed(2), liveStats.awayXg.toFixed(2)],
              ['Corners', String(liveStats.homeCorners), String(liveStats.awayCorners)],
              ['Fouls', String(liveStats.homeFouls), String(liveStats.awayFouls)],
              ['Offsides', String(liveStats.homeOffsides), String(liveStats.awayOffsides)],
              ['Cards (Y/R)', `${liveStats.homeYellows}/${liveStats.homeReds}`, `${liveStats.awayYellows}/${liveStats.awayReds}`],
              ['Subs Used', String(liveStats.homeSubs), String(liveStats.awaySubs)],
            ].map(([lbl, hVal, aVal]) => (
              <div key={lbl} className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                <span className="text-left font-semibold text-amber-300">{hVal}</span>
                <span className="text-[10px] text-slate-400">{lbl}</span>
                <span className="text-right font-semibold text-sky-300">{aVal}</span>
              </div>
            ))}
          </div>

          {(Object.keys(liveStats.homeGoalTypes).length > 0 ||
            Object.keys(liveStats.awayGoalTypes).length > 0) && (
            <div className="mt-2 border-t border-white/10 pt-1.5 text-[10px] text-slate-300 space-y-0.5">
              {Object.keys(liveStats.homeGoalTypes).length > 0 && (
                <div>
                  <span className="text-amber-300 font-semibold">Home Types:</span>{' '}
                  {goalTypeSummary(liveStats.homeGoalTypes)}
                </div>
              )}
              {Object.keys(liveStats.awayGoalTypes).length > 0 && (
                <div>
                  <span className="text-sky-300 font-semibold">Away Types:</span>{' '}
                  {goalTypeSummary(liveStats.awayGoalTypes)}
                </div>
              )}
            </div>
          )}

          {liveStats.recentFeed.length > 0 && (
            <div className="mt-2 max-h-24 overflow-y-auto border-t border-white/10 pt-1.5 space-y-0.5 text-[10px] text-slate-300">
              {liveStats.recentFeed.slice(0, 5).map((item) => (
                <div key={item.id} className="truncate">
                  <span
                    className={
                      item.kind === 'G'
                        ? 'text-emerald-300 font-semibold'
                        : item.kind === 'R'
                        ? 'text-rose-400 font-semibold'
                        : item.kind === 'Y'
                        ? 'text-amber-300'
                        : 'text-slate-300'
                    }
                  >
                    {item.text}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Collapsible Bottom Control Dock (Zero backdrop-filter over WebGL) */}
      <div
        className={`fixed bottom-4 left-1/2 z-20 w-[min(980px,96vw)] -translate-x-1/2 transition-transform duration-300 ${
          dockOpen ? 'translate-y-0' : 'translate-y-[calc(100%-26px)]'
        }`}
      >
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setDockOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-t-md border border-b-0 border-white/15 bg-[#101622]/[0.96] px-3.5 py-1 text-[11px] font-medium text-slate-300 hover:text-amber-300"
          >
            {dockOpen ? (
              <>
                <ChevronDown className="h-3.5 w-3.5" />
                <span>Hide Controls (H)</span>
              </>
            ) : (
              <>
                <ChevronUp className="h-3.5 w-3.5" />
                <span>Show Controls (H)</span>
              </>
            )}
          </button>
        </div>

        <div className="rounded-lg border border-white/15 bg-[#101622]/[0.96] px-4 py-2.5 shadow-2xl space-y-2">
          {/* Row 1: Mode + Match Picker + Playback */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1 rounded-md border border-white/10 bg-[#0B0F17] p-0.5 text-xs">
              {(
                [
                  ['pitch_drill', '3D Match Sim'],
                  ['model_lab', 'Model Lab'],
                  ['glb_preview', 'GLB Test'],
                ] as const
              ).map(([id, lbl]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setMode(id);
                    modeRef.current = id;
                    handleSelectCameraPreset('broadcast');
                  }}
                  className={`rounded px-2.5 py-1 font-medium transition-colors ${
                    mode === id
                      ? 'bg-sky-400 text-[#0B0F17] font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            {mode === 'pitch_drill' && (
              <select
                value={selectedOption?.id || ''}
                onChange={(e) => setSelectedMatchId(e.target.value)}
                className="max-w-[330px] truncate rounded border border-white/15 bg-[#0B0F17] px-2.5 py-1 text-xs text-slate-200 focus:border-sky-400 focus:outline-none"
                title="Select real match from active save or built-in stat presets"
              >
                {matchOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            )}

            {mode === 'model_lab' && (
              <div className="flex items-center gap-0.5 rounded-md border border-white/10 bg-[#0B0F17] p-0.5 text-[11px]">
                {(
                  [
                    ['auto', 'Auto'],
                    ['idle', 'Idle'],
                    ['jog', 'Jog'],
                    ['run', 'Run'],
                    ['sprint', 'Sprint'],
                  ] as const
                ).map(([stId, lbl]) => (
                  <button
                    key={stId}
                    type="button"
                    onClick={() => setLabStance(stId)}
                    className={`rounded px-2 py-0.5 font-medium transition-colors ${
                      labStance === stId
                        ? 'bg-emerald-400 text-[#0B0F17] font-semibold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            )}

            {mode === 'glb_preview' && (
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".glb,.gltf"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) loadGlbFileTriggerRef.current?.(f);
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded border border-sky-400/40 bg-sky-400/15 px-3 py-1 text-xs font-semibold text-sky-300 hover:bg-sky-400/25"
                >
                  <FileUp className="h-3.5 w-3.5" />
                  <span>Load .GLB / .GLTF</span>
                </button>
              </div>
            )}

            {/* Playback & Speed */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setIsPlaying((v) => !v)}
                className="inline-flex items-center gap-1 rounded border border-white/15 bg-[#0B0F17] px-2.5 py-1 text-xs font-semibold text-slate-200 hover:border-amber-400/50 hover:text-amber-300"
              >
                {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                <span>{isPlaying ? 'Pause' : 'Play'}</span>
              </button>
              {mode === 'pitch_drill' && (
                <>
                  <button
                    type="button"
                    onClick={handleNextEvent}
                    title="Jump to next key match event"
                    className="inline-flex items-center gap-1 rounded border border-white/15 bg-[#0B0F17] px-2 py-1 text-[11px] font-medium text-sky-300 hover:border-sky-400/50"
                  >
                    <FastForward className="h-3.5 w-3.5" />
                    <span>Next Event</span>
                  </button>
                  <button
                    type="button"
                    onClick={reloadMatchEngine}
                    title="Restart match from kickoff"
                    className="rounded border border-white/15 bg-[#0B0F17] p-1.5 text-slate-300 hover:border-amber-400/50 hover:text-amber-300"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                </>
              )}
              <div className="flex items-center rounded border border-white/10 bg-[#0B0F17] p-0.5 font-mono text-[11px]">
                {([1, 2, 4, 8] as const).map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => setSpeed(sp)}
                    className={`rounded px-1.5 py-0.5 ${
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
          </div>

          {/* Row 2: Camera Presets + Model Tier + Stats/Wireframe */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-slate-400">
                <Video className="h-3.5 w-3.5 text-sky-400" />
                Cam:
              </span>
              {(
                [
                  ['broadcast', 'Broadcast'],
                  ['tactical', 'Tactical Top'],
                  ['behind_goal', 'Behind Goal'],
                  ...(mode === 'pitch_drill' ? ([['ball_follow', 'Ball Follow']] as const) : []),
                ] as const
              ).map(([camId, lbl]) => (
                <button
                  key={camId}
                  type="button"
                  onClick={() => handleSelectCameraPreset(camId)}
                  className={`rounded border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                    cameraPreset === camId
                      ? 'border-sky-400/60 bg-sky-400/15 text-sky-300'
                      : 'border-white/10 bg-[#0B0F17] text-slate-300 hover:text-white'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {mode !== 'glb_preview' && (
                <div className="flex items-center gap-1 rounded border border-white/10 bg-[#0B0F17] p-0.5 text-[11px]">
                  <Box className="ml-1 h-3 w-3 text-amber-400" />
                  {(
                    [
                      ['articulated', 'Articulated (10p)'],
                      ['tactical_lod', 'LOD (4p)'],
                    ] as const
                  ).map(([tierId, lbl]) => (
                    <button
                      key={tierId}
                      type="button"
                      onClick={() => setModelTier(tierId)}
                      className={`rounded px-1.5 py-0.5 font-medium ${
                        modelTier === tierId
                          ? 'bg-amber-400 text-[#0B0F17] font-semibold'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              )}

              {mode === 'pitch_drill' && (
                <button
                  type="button"
                  onClick={() => setStatsOpen((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded border px-2.5 py-0.5 text-[11px] font-medium ${
                    statsOpen
                      ? 'border-emerald-400/60 bg-emerald-400/15 text-emerald-300'
                      : 'border-white/10 bg-[#0B0F17] text-slate-300 hover:text-white'
                  }`}
                >
                  <Activity className="h-3 w-3" />
                  <span>Stats</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setWireframe((v) => !v)}
                className={`inline-flex items-center gap-1 rounded border px-2.5 py-0.5 text-[11px] font-medium ${
                  wireframe
                    ? 'border-amber-400/60 bg-amber-400/15 text-amber-300'
                    : 'border-white/10 bg-[#0B0F17] text-slate-300 hover:text-white'
                }`}
              >
                <Eye className="h-3 w-3" />
                <span>Wireframe</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
