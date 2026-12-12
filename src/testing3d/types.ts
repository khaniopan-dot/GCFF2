export type TestingSceneMode = 'pitch_drill' | 'model_lab' | 'glb_preview';

export type PlayerModelTier = 'articulated' | 'tactical_lod';

export type CameraPresetId = 'broadcast' | 'tactical' | 'behind_goal' | 'ball_follow';

export type LocomotionStance = 'auto' | 'idle' | 'jog' | 'run' | 'sprint';

export type ActorPoseState =
  | 'normal'
  | 'dive_left'
  | 'dive_right'
  | 'jump'
  | 'celebrate'
  | 'card_yellow'
  | 'card_red'
  | 'throw_in'
  | 'volley'
  | 'bicycle'
  | 'acrobatic';

export interface SceneMetrics {
  drawCalls: number;
  triangles: number;
  actorCount: number;
  partsPerPlayer: number;
  softwareWebGL: boolean;
}

export interface GlbInspectionReport {
  fileName: string;
  meshCount: number;
  triangleCount: number;
  materialCount: number;
  hasSkeleton: boolean;
  boneCount: number;
  animationNames: string[];
  dimensionsMeters: { x: number; y: number; z: number };
}
