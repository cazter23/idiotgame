import type { EditorCamera } from '../render/renderer';
import { sampleSurfaceY, type CustomLevelDoc } from '../sim/custom-level';
import type { Pt } from '../sim/level';
import { getEditorItemAnchor } from './item-geometry';
import {
  getSelectedItemIds,
  getSelectedNodeIndices,
  type EditorSelection,
} from './selection';
import type { EditorViewportBounds } from './types';
import { INSPECTOR_WIDTH_PX, SURFACE_Y_MAX, SURFACE_Y_MIN } from './utils';

export interface CameraViewportRect {
  left: number;
  top: number;
  right: number;
  width: number;
  height: number;
}

export function defaultCameraFor(doc: CustomLevelDoc, rectWidth: number): EditorCamera {
  const zoom = 0.72;
  // Shift camera slightly right of center so START (x=0) sits well inside the left side
  // while leaving room for the right inspector on desktop screens.
  const visibleW = Math.max(480, (rectWidth || 1280) - (rectWidth > 900 ? INSPECTOR_WIDTH_PX : 0));
  const inspectorBiasPx = rectWidth > 900 ? INSPECTOR_WIDTH_PX * 0.5 : 0;
  const focusX = Math.max(240, Math.min(580, visibleW * 0.5 + inspectorBiasPx * 0.65) * 0.85);
  const groundY = sampleSurfaceY(doc.surface, Math.max(0, Math.min(doc.summitX, focusX)));
  return { x: Math.min(focusX, doc.summitX * 0.35), y: groundY - 75, zoom };
}

export function clampCamera(cam: EditorCamera, doc: CustomLevelDoc): EditorCamera {
  const maxX = Math.max(doc.summitX + 800, 2000);
  let minSurfY = SURFACE_Y_MIN;
  let maxSurfY = SURFACE_Y_MAX;
  for (const p of doc.surface) {
    if (p.y < minSurfY) minSurfY = p.y;
    if (p.y > maxSurfY) maxSurfY = p.y;
  }
  cam.x = Math.max(-500, Math.min(maxX, cam.x));
  cam.y = Math.max(minSurfY - 1200, Math.min(maxSurfY + 900, cam.y));
  cam.zoom = Math.max(0.2, Math.min(2.5, cam.zoom));
  return cam;
}

export function computeViewportWorldBounds(
  cam: EditorCamera,
  rect: CameraViewportRect,
  screenToWorld: (clientX: number, clientY: number) => Pt | null,
): EditorViewportBounds | null {
  if (!rect.width || !rect.height) return null;
  const midY = rect.top + rect.height * 0.5;
  const rightPx = rect.right - (rect.width > 900 ? INSPECTOR_WIDTH_PX : 0);
  const leftW = screenToWorld(rect.left, midY);
  const rightW = screenToWorld(Math.max(rect.left + 80, rightPx), midY);
  if (!leftW || !rightW || !Number.isFinite(leftW.x) || !Number.isFinite(rightW.x)) return null;
  return {
    xMin: Math.min(leftW.x, rightW.x),
    xMax: Math.max(leftW.x, rightW.x),
    camX: cam.x,
  };
}

export function panCameraToX(cam: EditorCamera, doc: CustomLevelDoc, x: number): void {
  const clampedX = Math.max(0, Math.min(doc.summitX, x));
  cam.x = clampedX;
  cam.y = sampleSurfaceY(doc.surface, clampedX) - 70;
}

export function focusCameraOnX(cam: EditorCamera, doc: CustomLevelDoc, x: number): void {
  cam.x = x;
  cam.y = sampleSurfaceY(doc.surface, x) - 70;
  if (cam.zoom < 0.65) cam.zoom = 0.72;
}

export function zoomFactorToWheelDelta(factor: number): number {
  return -Math.log(factor) / 0.0012;
}

export function resetCameraForSelection(
  doc: CustomLevelDoc,
  selection: EditorSelection,
  rectWidth: number,
): EditorCamera {
  const itemIds = getSelectedItemIds(selection);
  if (itemIds.length > 0) {
    const selected = doc.items.filter((entry) => itemIds.includes(entry.id));
    if (selected.length > 0) {
      const xs = selected.map((entry) => entry.x);
      const cx = (Math.min(...xs) + Math.max(...xs)) * 0.5;
      const anchors = selected.map((entry) => getEditorItemAnchor(entry, doc.surface));
      const cy = anchors.reduce((sum, a) => sum + a.y, 0) / anchors.length;
      return { x: cx, y: cy - 70, zoom: 0.85 };
    }
  }
  const nodeIndices = getSelectedNodeIndices(selection);
  if (nodeIndices.length > 0) {
    const pts = nodeIndices.map((idx) => doc.surface[idx]).filter((p): p is Pt => Boolean(p));
    if (pts.length > 0) {
      const cx = pts.reduce((sum, p) => sum + p.x, 0) / pts.length;
      const cy = pts.reduce((sum, p) => sum + p.y, 0) / pts.length;
      return { x: cx, y: cy - 70, zoom: 0.85 };
    }
  }
  if (selection.kind === 'summit') {
    return {
      x: doc.summitX,
      y: sampleSurfaceY(doc.surface, doc.summitX) - 90,
      zoom: 0.8,
    };
  }
  return defaultCameraFor(doc, rectWidth);
}
