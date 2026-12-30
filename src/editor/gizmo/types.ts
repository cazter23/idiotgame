import type { CustomItem, CustomItemKind, CustomLevelDoc, CustomPropKind } from '../../sim/custom-level';
import type { Pt } from '../../sim/level';
import type { HandleKind, HandleSpec, ScreenPt } from '../gizmo-handles';
import type { PrefabDef } from '../prefabs';
import type { EditorSelection } from '../selection';
import type { RepeatSettings, SnapSettings } from '../settings';
import type { TerrainBrushMode, TerrainBrushSettings } from '../terrain-brush';
import type { EditorTool } from '../types';

export const SVG_NS = 'http://www.w3.org/2000/svg';
export const INK = '#1e2433';
export const GOLD = '#f2b84b';
export const CREAM = '#fff7e6';
export const DANGER = '#ef4444';
export const TEAL = '#2f9e95';
export const LINK_PINK = '#ec4899';

export interface GizmoOptions {
  snap: SnapSettings;
  brush: TerrainBrushSettings;
  repeat: RepeatSettings;
  repeatTemplate?: CustomItem | null;
  prefab: PrefabDef | null;
  clipboardPreview: { items: CustomItem[]; label?: string } | null;
}

export interface GizmoViewport {
  worldToScreen: (x: number, y: number) => { x: number; y: number } | null;
  screenToWorld: (clientX: number, clientY: number) => Pt | null;
}

export type BiomeKey = 'alpineX' | 'ridgeX';

export type HoverTarget =
  | { kind: 'none' }
  | { kind: 'handle'; handle: HandleSpec }
  | { kind: 'summit' }
  | { kind: 'biome'; biome: BiomeKey }
  | { kind: 'item'; id: string }
  | { kind: 'node'; index: number }
  | { kind: 'segment'; afterIndex: number; worldPt: Pt; screenPt: ScreenPt };

export type ActiveDrag =
  | { kind: 'pan'; lastClientX: number; lastClientY: number; moved: boolean; deselectOnClick: boolean }
  | {
      kind: 'node';
      index: number;
      indices: number[];
      origins: { index: number; x: number; y: number }[];
      startWorld: Pt;
      startClientX: number;
      startClientY: number;
      moved: boolean;
    }
  | { kind: 'summit'; grabOffsetX: number; startClientX: number; startClientY: number; moved: boolean; warnedClamp: boolean }
  | { kind: 'biome'; biome: BiomeKey; startClientX: number; startClientY: number; moved: boolean }
  | {
      kind: 'item';
      id: string;
      items: { id: string; offsetX: number; offsetY: number; anchor: Pt }[];
      primaryId: string;
      primaryX: number;
      primaryAnchorY: number;
      startWorld: Pt;
      startClientX: number;
      startClientY: number;
      moved: boolean;
    }
  | {
      kind: 'marquee';
      startLocal: ScreenPt;
      currentLocal: ScreenPt;
      additive: boolean;
      startClientX: number;
      startClientY: number;
      moved: boolean;
    }
  | {
      kind: 'repeat';
      start: Pt;
      current: Pt;
      startClientX: number;
      startClientY: number;
      moved: boolean;
    }
  | {
      kind: 'brush';
      mode: TerrainBrushMode;
      targetY: number;
      lastWorld: Pt;
      startClientX: number;
      startClientY: number;
      moved: boolean;
    }
  | {
      kind: 'handle';
      handleKind: HandleKind;
      itemId: string;
      startClientX: number;
      startClientY: number;
      moved: boolean;
      origX: number;
      origSpan: number;
      origOffset: number;
    };

export interface GizmoRenderState {
  doc: CustomLevelDoc;
  tool: EditorTool;
  placeKind: CustomItemKind;
  placePropKind?: CustomPropKind;
  selection: EditorSelection;
  options: GizmoOptions;
  hover: HoverTarget;
  drag: ActiveDrag | null;
  pointerClient: ScreenPt | null;
  spaceHeld: boolean;
  linkingPadId?: string | null;
}

export function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs?: Record<string, string>,
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  }
  return el;
}

export function fmt(n: number): string {
  return Number.isFinite(n) ? n.toFixed(1) : '0';
}

export function getSlopeColor(a: Pt, b: Pt): string {
  const dx = Math.max(1, Math.abs(b.x - a.x));
  const dy = Math.abs(b.y - a.y);
  const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
  if (deg <= 26) return '#8ee38b';
  if (deg <= 48) return '#f6b73c';
  return '#f26a5b';
}

export function truncateText(text: string, maxLen: number): string {
  const trimmed = text.trim();
  if (trimmed.length <= maxLen) return trimmed;
  return `${trimmed.slice(0, maxLen - 1)}…`;
}
