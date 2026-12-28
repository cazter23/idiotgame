import type { Object3D } from 'three';
import { DISCOVERIES } from '../../sim/story-discoveries';

export interface FieldLandmark {
  id: string;
  object: Object3D;
}

// Register the actual visible prop (or a child placed at the detail to be framed).
export function registerLandmarks(caseId: string, objects: Record<string, Object3D>): FieldLandmark[] {
  return Object.entries(objects).flatMap(([id, object]) =>
    DISCOVERIES[id]?.caseId === caseId ? [{ id, object }] : []);
}
