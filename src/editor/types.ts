import type { OrientationStatus } from './orientation';

export type EditorTool = 'select' | 'terrain' | 'place' | 'erase' | 'repeat';

export type EditorMode = 'edit' | 'playtest' | 'verify';

export type DocumentLoadSource = 'blueprint' | 'template' | 'import' | 'remix' | 'recovery';

export interface DocumentLoadOrigin {
  title?: string;
  author?: string;
  shortCode?: string;
  courseId?: string;
}

export interface DocumentLoadRequest {
  source?: DocumentLoadSource;
  origin?: DocumentLoadOrigin;
  returnToBlueprints?: boolean;
  targetLabel?: string;
}

export type TerrainStampKind = 'mesa' | 'switchback' | 'bowl' | 'staircase' | 'cliffDrop';

export interface TerrainGenOptions {
  length: number;
  steepness: number;
  roughness: number;
  peaks: number;
  seed: number;
}

export interface EditorViewportBounds {
  xMin: number;
  xMax: number;
  camX: number;
}

export interface EditorWelcomeState {
  visible: boolean;
  resumeName?: string;
  resumeUpdatedAt?: number;
  firstTime: boolean;
  orientationStatus: OrientationStatus;
  blueprintCount: number;
  storageAvailable?: boolean;
}
