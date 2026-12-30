import {
  CUSTOM_LIMITS,
  getTriggerPadTargets,
  sampleSurfaceY,
  type CustomItem,
  type CustomLevelDoc,
} from '../../sim/custom-level';
import type { Pt } from '../../sim/level';
import { createCatalogItem, getCatalogEntry, getPropKindOption } from '../catalog';
import {
  computeHandles,
  type HandleSpec,
  type ScreenPt,
} from '../gizmo-handles';
import {
  getEditorItemAnchor,
  getGhostWarning,
  getItemHalfSpan,
  PHASE_STAGGER_KINDS,
} from '../item-geometry';
import { buildRepeatItems } from '../operations';
import {
  getSelectedItemIds,
  getSelectedNodeIndices,
  isItemSelected,
  isNodeSelected,
} from '../selection';
import { clamp } from '../utils';
import { getItemBadgePill, getItemBadgeText, buildItemPaths } from './item-paths';
import {
  CREAM,
  DANGER,
  GOLD,
  INK,
  LINK_PINK,
  TEAL,
  fmt,
  getSlopeColor,
  svgEl,
  type BiomeKey,
  type GizmoOptions,
  type GizmoRenderState,
  type GizmoViewport,
} from './types';

interface ItemVisual {
  group: SVGGElement;
  shape: SVGPathElement;
  accent: SVGPathElement;
  halo: SVGRectElement;
  pill: SVGRectElement;
  label: SVGTextElement;
  lock: SVGPathElement;
}

interface PreviewVisual {
  group: SVGGElement;
  shape: SVGPathElement;
  pill: SVGRectElement;
  label: SVGTextElement;
}

interface NodeVisual {
  group: SVGGElement;
  ring: SVGCircleElement;
  dot: SVGCircleElement;
}

interface HandleVisual {
  group: SVGGElement;
  shape: SVGPathElement;
  label: SVGTextElement;
}

interface BiomeMarkerVisual {
  group: SVGGElement;
  line: SVGLineElement;
  pill: SVGRectElement;
  text: SVGTextElement;
}

interface MidgroundMarkerVisual {
  group: SVGGElement;
  line: SVGLineElement;
  pill: SVGRectElement;
  text: SVGTextElement;
}


export class GizmoLayers {
  readonly svg: SVGSVGElement;

  readonly projectedNodes: (ScreenPt | null)[] = [];
  readonly projectedItems = new Map<string, { anchor: ScreenPt; halfWpx: number }>();
  projectedSummit: ScreenPt | null = null;
  readonly projectedBiomes: Record<BiomeKey, { x: number; pillY: number } | null> = { alpineX: null, ridgeX: null };
  activeHandles: HandleSpec[] = [];

  private rectLeft = 0;
  private rectTop = 0;
  private rectHeight = 720;

  private readonly layerGrid: SVGGElement;
  private readonly layerRestricted: SVGGElement;
  private readonly layerTerrain: SVGGElement;
  private readonly layerMarkers: SVGGElement;
  private readonly layerLinks: SVGGElement;
  private readonly layerItems: SVGGElement;
  private readonly layerSelection: SVGGElement;
  private readonly layerHandles: SVGGElement;
  private readonly layerGhost: SVGGElement;
  private readonly layerGuide: SVGGElement;

  private readonly gridPath: SVGPathElement;
  private readonly selectionRect: SVGRectElement;
  private readonly selectionLabelBg: SVGRectElement;
  private readonly selectionLabel: SVGTextElement;
  private readonly marqueeRect: SVGRectElement;
  private readonly brushCircle: SVGCircleElement;
  private readonly brushCenter: SVGPathElement;
  private readonly brushLabel: SVGTextElement;
  private readonly repeatLine: SVGPathElement;
  private readonly repeatLabel: SVGTextElement;
  private readonly dynamicGuides: SVGGElement;
  private readonly guideSignature = { value: '' };
  private readonly previewVisuals: PreviewVisual[] = [];

  private readonly restrictedStartRect: SVGRectElement;
  private readonly restrictedSummitRect: SVGRectElement;

  private readonly terrainBacking: SVGPolylineElement;
  private readonly segmentPool: SVGLineElement[] = [];
  private readonly nodePool: NodeVisual[] = [];
  private readonly handlePool: HandleVisual[] = [];
  private readonly linkPool: SVGLineElement[] = [];
  private readonly liveLinkLine: SVGLineElement;
  private readonly itemVisuals = new Map<string, ItemVisual>();
  private readonly midgroundPool: MidgroundMarkerVisual[] = [];

  private readonly insertPreviewGroup: SVGGElement;
  private readonly insertPreviewCircle: SVGCircleElement;
  private readonly insertPreviewPlus: SVGPathElement;

  private readonly startGroup: SVGGElement;
  private readonly startPole: SVGLineElement;
  private readonly startFlag: SVGPathElement;
  private readonly startText: SVGTextElement;

  private readonly summitGroup: SVGGElement;
  private readonly summitLine: SVGLineElement;
  private readonly summitHalo: SVGCircleElement;
  private readonly summitPole: SVGLineElement;
  private readonly summitFlag: SVGPathElement;
  private readonly summitText: SVGTextElement;

  private readonly biomeVisuals: Record<BiomeKey, BiomeMarkerVisual>;

  private readonly ghostGroup: SVGGElement;
  private readonly ghostGuide: SVGLineElement;
  private readonly ghostShape: SVGPathElement;
  private readonly ghostPill: SVGRectElement;
  private readonly ghostLabel: SVGTextElement;
  private readonly ghostCoord: SVGTextElement;

  constructor(
    container: HTMLElement,
    private readonly viewport: GizmoViewport,
  ) {
    this.svg = svgEl('svg', { class: 'kga-editor-gizmos' });
    Object.assign(this.svg.style, {
      position: 'absolute',
      inset: '0',
      zIndex: '41',
      width: '100%',
      height: '100%',
      overflow: 'hidden',
      userSelect: 'none',
      touchAction: 'none',
      fontFamily: '"Nunito", system-ui, sans-serif',
    });

    const defs = svgEl('defs');
    const pattern = svgEl('pattern', {
      id: 'kga-restricted-hatch',
      width: '12',
      height: '12',
      patternUnits: 'userSpaceOnUse',
      patternTransform: 'rotate(45)',
    });
    const patBg = svgEl('rect', { width: '12', height: '12', fill: DANGER, 'fill-opacity': '0.07' });
    const patStripe = svgEl('line', { x1: '0', y1: '0', x2: '0', y2: '12', stroke: DANGER, 'stroke-width': '3', 'stroke-opacity': '0.2' });
    pattern.append(patBg, patStripe);
    defs.appendChild(pattern);
    this.svg.appendChild(defs);

    this.layerGrid = svgEl('g', { class: 'kga-gizmo-grid', 'pointer-events': 'none' });
    this.layerRestricted = svgEl('g', { class: 'kga-gizmo-restricted', 'pointer-events': 'none' });
    this.layerTerrain = svgEl('g', { class: 'kga-gizmo-terrain' });
    this.layerMarkers = svgEl('g', { class: 'kga-gizmo-markers' });
    this.layerLinks = svgEl('g', { class: 'kga-gizmo-links', 'pointer-events': 'none' });
    this.liveLinkLine = svgEl('line', {
      stroke: GOLD,
      'stroke-width': '2.6',
      'stroke-dasharray': '7 5',
      'stroke-linecap': 'round',
      'stroke-opacity': '0.96',
      visibility: 'hidden',
    });
    this.layerLinks.appendChild(this.liveLinkLine);
    this.layerItems = svgEl('g', { class: 'kga-gizmo-items' });
    this.layerSelection = svgEl('g', { class: 'kga-gizmo-selection', 'pointer-events': 'none' });
    this.layerHandles = svgEl('g', { class: 'kga-gizmo-handles' });
    this.layerGhost = svgEl('g', { class: 'kga-gizmo-ghost', 'pointer-events': 'none' });
    this.layerGuide = svgEl('g', { class: 'kga-gizmo-guides', 'pointer-events': 'none' });

    this.gridPath = svgEl('path', { fill: 'none', stroke: '#cbd5e1', 'stroke-width': '1', 'stroke-opacity': '0.45' });
    this.layerGrid.appendChild(this.gridPath);

    this.svg.append(
      this.layerGrid,
      this.layerRestricted,
      this.layerTerrain,
      this.layerMarkers,
      this.layerLinks,
      this.layerItems,
      this.layerSelection,
      this.layerHandles,
      this.layerGhost,
      this.layerGuide,
    );

    this.restrictedStartRect = svgEl('rect', {
      fill: 'url(#kga-restricted-hatch)',
      stroke: DANGER,
      'stroke-opacity': '0.38',
      'stroke-width': '1.5',
      'stroke-dasharray': '5 4',
    });
    this.restrictedSummitRect = svgEl('rect', {
      fill: 'url(#kga-restricted-hatch)',
      stroke: DANGER,
      'stroke-opacity': '0.38',
      'stroke-width': '1.5',
      'stroke-dasharray': '5 4',
    });
    this.layerRestricted.append(this.restrictedStartRect, this.restrictedSummitRect);

    this.terrainBacking = svgEl('polyline', {
      fill: 'none',
      stroke: INK,
      'stroke-width': '6',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'stroke-opacity': '0.72',
    });
    this.layerTerrain.appendChild(this.terrainBacking);

    this.insertPreviewGroup = svgEl('g', { visibility: 'hidden', 'pointer-events': 'none' });
    this.insertPreviewCircle = svgEl('circle', {
      r: '9',
      fill: CREAM,
      'fill-opacity': '0.88',
      stroke: TEAL,
      'stroke-width': '2',
      'stroke-dasharray': '3 2',
    });
    this.insertPreviewPlus = svgEl('path', {
      stroke: INK,
      'stroke-width': '2',
      'stroke-linecap': 'round',
    });
    this.insertPreviewGroup.append(this.insertPreviewCircle, this.insertPreviewPlus);
    this.layerTerrain.appendChild(this.insertPreviewGroup);

    const makeBiomeVis = (label: string, color: string): BiomeMarkerVisual => {
      const group = svgEl('g', { 'pointer-events': 'none' });
      const line = svgEl('line', {
        stroke: color,
        'stroke-width': '2',
        'stroke-dasharray': '6 5',
        'stroke-opacity': '0.7',
      });
      const pill = svgEl('rect', {
        rx: '6',
        ry: '6',
        width: '52',
        height: '17',
        fill: color,
        stroke: INK,
        'stroke-width': '1.5',
      });
      const text = svgEl('text', {
        fill: CREAM,
        'font-size': '9',
        'font-weight': '900',
        'text-anchor': 'middle',
        'dominant-baseline': 'central',
      });
      text.textContent = label;
      group.append(line, pill, text);
      this.layerMarkers.appendChild(group);
      return { group, line, pill, text };
    };
    this.biomeVisuals = {
      alpineX: makeBiomeVis('ALPINE', '#3b82f6'),
      ridgeX: makeBiomeVis('RIDGE', '#8b5cf6'),
    };

    this.startGroup = svgEl('g', { 'pointer-events': 'none' });
    this.startPole = svgEl('line', { stroke: INK, 'stroke-width': '3', 'stroke-linecap': 'round' });
    this.startFlag = svgEl('path', { fill: TEAL, stroke: INK, 'stroke-width': '2', 'stroke-linejoin': 'round' });
    this.startText = svgEl('text', {
      fill: CREAM,
      'font-size': '10',
      'font-weight': '800',
      'text-anchor': 'middle',
      'dominant-baseline': 'central',
    });
    this.startText.textContent = 'START';
    this.startGroup.append(this.startPole, this.startFlag, this.startText);
    this.layerMarkers.appendChild(this.startGroup);

    this.summitGroup = svgEl('g', { 'pointer-events': 'none' });
    this.summitLine = svgEl('line', {
      stroke: GOLD,
      'stroke-width': '2',
      'stroke-dasharray': '6 5',
      'stroke-opacity': '0.75',
    });
    this.summitHalo = svgEl('circle', {
      r: '22',
      fill: 'none',
      stroke: GOLD,
      'stroke-width': '3',
      visibility: 'hidden',
    });
    this.summitPole = svgEl('line', { stroke: INK, 'stroke-width': '3.5', 'stroke-linecap': 'round' });
    this.summitFlag = svgEl('path', { fill: GOLD, stroke: INK, 'stroke-width': '2', 'stroke-linejoin': 'round' });
    this.summitText = svgEl('text', {
      fill: INK,
      'font-size': '10',
      'font-weight': '900',
      'text-anchor': 'middle',
      'dominant-baseline': 'central',
    });
    this.summitText.textContent = 'SUMMIT';
    this.summitGroup.append(this.summitLine, this.summitHalo, this.summitPole, this.summitFlag, this.summitText);
    this.layerMarkers.appendChild(this.summitGroup);

    this.ghostGroup = svgEl('g', { visibility: 'hidden' });
    this.ghostGuide = svgEl('line', {
      stroke: CREAM,
      'stroke-width': '1.5',
      'stroke-dasharray': '4 4',
      'stroke-opacity': '0.8',
    });
    this.ghostShape = svgEl('path', {
      fill: GOLD,
      'fill-opacity': '0.18',
      stroke: CREAM,
      'stroke-width': '2',
      'stroke-dasharray': '5 4',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    });
    this.ghostPill = svgEl('rect', {
      rx: '7',
      ry: '7',
      width: '38',
      height: '22',
      'fill-opacity': '0.88',
      stroke: INK,
      'stroke-width': '2',
      'stroke-dasharray': '4 2',
    });
    this.ghostLabel = svgEl('text', {
      fill: CREAM,
      'font-size': '11',
      'font-weight': '800',
      'text-anchor': 'middle',
      'dominant-baseline': 'central',
    });
    this.ghostCoord = svgEl('text', {
      fill: CREAM,
      stroke: INK,
      'stroke-width': '3',
      'paint-order': 'stroke',
      'font-size': '11',
      'font-weight': '800',
      'text-anchor': 'middle',
    });
    this.ghostGroup.append(this.ghostGuide, this.ghostShape, this.ghostPill, this.ghostLabel, this.ghostCoord);
    this.layerGhost.appendChild(this.ghostGroup);

    this.selectionRect = svgEl('rect', {
      fill: 'none',
      stroke: GOLD,
      'stroke-width': '2',
      'stroke-dasharray': '6 4',
      rx: '4',
      ry: '4',
      visibility: 'hidden',
    });
    this.selectionLabelBg = svgEl('rect', {
      rx: '7',
      ry: '7',
      height: '20',
      fill: INK,
      stroke: GOLD,
      'stroke-width': '1.5',
      visibility: 'hidden',
    });
    this.selectionLabel = svgEl('text', {
      fill: CREAM,
      'font-size': '10',
      'font-weight': '800',
      'text-anchor': 'middle',
      'dominant-baseline': 'central',
      visibility: 'hidden',
    });
    this.marqueeRect = svgEl('rect', {
      fill: 'rgba(242, 184, 75, 0.12)',
      stroke: GOLD,
      'stroke-width': '1.8',
      'stroke-dasharray': '5 3',
      visibility: 'hidden',
    });
    this.layerSelection.append(this.selectionRect, this.selectionLabelBg, this.selectionLabel, this.marqueeRect);

    this.brushCircle = svgEl('circle', {
      fill: 'rgba(47, 158, 149, 0.10)',
      stroke: TEAL,
      'stroke-width': '2',
      'stroke-dasharray': '5 4',
      visibility: 'hidden',
    });
    this.brushCenter = svgEl('path', {
      stroke: TEAL,
      'stroke-width': '2',
      'stroke-linecap': 'round',
      visibility: 'hidden',
    });
    this.brushLabel = svgEl('text', {
      fill: CREAM,
      stroke: INK,
      'stroke-width': '3',
      'paint-order': 'stroke',
      'font-size': '10',
      'font-weight': '800',
      'text-anchor': 'middle',
      visibility: 'hidden',
    });
    this.repeatLine = svgEl('path', {
      fill: 'none',
      stroke: GOLD,
      'stroke-width': '2',
      'stroke-dasharray': '7 4',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      visibility: 'hidden',
    });
    this.repeatLabel = svgEl('text', {
      fill: CREAM,
      stroke: INK,
      'stroke-width': '3',
      'paint-order': 'stroke',
      'font-size': '11',
      'font-weight': '800',
      'text-anchor': 'middle',
      visibility: 'hidden',
    });
    this.dynamicGuides = svgEl('g', { class: 'kga-gizmo-dynamic-guides' });
    this.layerGuide.append(
      this.brushCircle,
      this.brushCenter,
      this.brushLabel,
      this.repeatLine,
      this.repeatLabel,
      this.dynamicGuides,
    );

    container.appendChild(this.svg);
  }

  refreshRect(): void {
    const r = this.svg.getBoundingClientRect();
    this.rectLeft = r.left;
    this.rectTop = r.top;
    this.rectHeight = Math.max(100, r.height);
  }

  project = (wx: number, wy: number): ScreenPt | null => {
    const p = this.viewport.worldToScreen(wx, wy);
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return null;
    return { x: p.x - this.rectLeft, y: p.y - this.rectTop };
  };

  clientToLocal(clientX: number, clientY: number): ScreenPt {
    return { x: clientX - this.rectLeft, y: clientY - this.rectTop };
  }

  hideGhost(): void {
    this.ghostGroup.setAttribute('visibility', 'hidden');
  }

  renderFrame(state: GizmoRenderState): void {
    this.refreshRect();
    this.renderGrid(state);
    this.renderRestrictedZones(state.doc);
    this.renderTerrain(state);
    this.renderMarkers(state);
    this.renderLinks(state);
    this.renderItems(state);
    this.renderSelectionOverlay(state);
    this.renderHandles(state);
    this.renderGhost(state);
    this.renderRepeatPreview(state);
    this.renderGuides(state);
  }

  destroy(): void {
    this.svg.remove();
    this.itemVisuals.clear();
    this.projectedItems.clear();
    this.segmentPool.length = 0;
    this.nodePool.length = 0;
    this.handlePool.length = 0;
    this.linkPool.length = 0;
    this.midgroundPool.length = 0;
    this.activeHandles.length = 0;
  }

  private snapWorldX(options: GizmoOptions, x: number, min: number, max: number): number {
    const step = options.snap.enabled ? options.snap.step : 0;
    const snapped = step > 0 ? Math.round(x / step) * step : Math.round(x);
    return clamp(snapped, min, max);
  }

  private rectWidth(): number {
    return Math.max(100, this.svg.getBoundingClientRect().width || 1280);
  }

  private renderRestrictedZones(doc: CustomLevelDoc): void {
    const s0 = this.project(0, sampleSurfaceY(doc.surface, 0));
    const s1 = this.project(CUSTOM_LIMITS.minClearanceFromStart, sampleSurfaceY(doc.surface, CUSTOM_LIMITS.minClearanceFromStart));
    if (s0 && s1) {
      const x = Math.min(s0.x, s1.x);
      const w = Math.max(2, Math.abs(s1.x - s0.x));
      this.restrictedStartRect.setAttribute('visibility', 'visible');
      this.restrictedStartRect.setAttribute('x', fmt(x));
      this.restrictedStartRect.setAttribute('y', '0');
      this.restrictedStartRect.setAttribute('width', fmt(w));
      this.restrictedStartRect.setAttribute('height', fmt(this.rectHeight));
    } else {
      this.restrictedStartRect.setAttribute('visibility', 'hidden');
    }

    const eX = doc.summitX - CUSTOM_LIMITS.minClearanceFromSummit;
    const e0 = this.project(eX, sampleSurfaceY(doc.surface, eX));
    const e1 = this.project(doc.summitX, sampleSurfaceY(doc.surface, doc.summitX));
    if (e0 && e1) {
      const x = Math.min(e0.x, e1.x);
      const w = Math.max(2, Math.abs(e1.x - e0.x));
      this.restrictedSummitRect.setAttribute('visibility', 'visible');
      this.restrictedSummitRect.setAttribute('x', fmt(x));
      this.restrictedSummitRect.setAttribute('y', '0');
      this.restrictedSummitRect.setAttribute('width', fmt(w));
      this.restrictedSummitRect.setAttribute('height', fmt(this.rectHeight));
    } else {
      this.restrictedSummitRect.setAttribute('visibility', 'hidden');
    }
  }

  private ensureSegments(count: number): void {
    while (this.segmentPool.length < count) {
      const line = svgEl('line', {
        'stroke-width': '3.4',
        'stroke-linecap': 'round',
        'pointer-events': 'none',
      });
      this.layerTerrain.insertBefore(line, this.insertPreviewGroup);
      this.segmentPool.push(line);
    }
  }

  private ensureNodes(count: number): void {
    while (this.nodePool.length < count) {
      const group = svgEl('g', { 'pointer-events': 'none' });
      const ring = svgEl('circle', {
        r: '11',
        fill: 'none',
        stroke: GOLD,
        'stroke-width': '2.5',
        visibility: 'hidden',
      });
      const dot = svgEl('circle', {
        r: '6',
        fill: CREAM,
        stroke: INK,
        'stroke-width': '2',
      });
      group.append(ring, dot);
      this.layerTerrain.appendChild(group);
      this.nodePool.push({ group, ring, dot });
    }
  }

  private renderTerrain(state: GizmoRenderState): void {
    const { doc, tool, selection, hover, drag, options } = state;
    const surface = doc.surface;
    const n = surface.length;
    this.projectedNodes.length = n;

    const polyPts: string[] = [];
    for (let i = 0; i < n; i++) {
      const sp = this.project(surface[i].x, surface[i].y);
      this.projectedNodes[i] = sp;
      if (sp) polyPts.push(`${fmt(sp.x)},${fmt(sp.y)}`);
    }
    this.terrainBacking.setAttribute('points', polyPts.join(' '));

    const segCount = Math.max(0, n - 1);
    this.ensureSegments(segCount);
    for (let i = 0; i < this.segmentPool.length; i++) {
      const line = this.segmentPool[i];
      if (i >= segCount) {
        line.setAttribute('visibility', 'hidden');
        continue;
      }
      const a = this.projectedNodes[i];
      const b = this.projectedNodes[i + 1];
      if (!a || !b) {
        line.setAttribute('visibility', 'hidden');
        continue;
      }
      line.setAttribute('visibility', 'visible');
      line.setAttribute('x1', fmt(a.x));
      line.setAttribute('y1', fmt(a.y));
      line.setAttribute('x2', fmt(b.x));
      line.setAttribute('y2', fmt(b.y));
      line.setAttribute('stroke', getSlopeColor(surface[i], surface[i + 1]));
    }

    this.ensureNodes(n);
    const prominentNodes = tool === 'terrain';
    for (let i = 0; i < this.nodePool.length; i++) {
      const nv = this.nodePool[i];
      if (i >= n) {
        nv.group.setAttribute('visibility', 'hidden');
        continue;
      }
      const sp = this.projectedNodes[i];
      if (!sp) {
        nv.group.setAttribute('visibility', 'hidden');
        continue;
      }
      const isSelected = isNodeSelected(selection, i);
      const isHovered = hover.kind === 'node' && hover.index === i;
      const isEraseHover = tool === 'erase' && isHovered;

      nv.group.setAttribute('visibility', 'visible');
      nv.group.setAttribute('transform', `translate(${fmt(sp.x)},${fmt(sp.y)})`);

      const radius = isSelected ? 8 : isHovered ? 7.5 : prominentNodes ? 6.5 : 4.5;
      nv.dot.setAttribute('r', fmt(radius));
      nv.dot.setAttribute('fill', isEraseHover ? DANGER : isSelected ? GOLD : isHovered ? '#fde68a' : CREAM);
      nv.dot.setAttribute('opacity', prominentNodes || isSelected || isHovered ? '1' : '0.82');

      if (isSelected || isEraseHover) {
        nv.ring.setAttribute('visibility', 'visible');
        nv.ring.setAttribute('stroke', isEraseHover ? DANGER : GOLD);
        nv.ring.setAttribute('r', isSelected ? '12' : '11');
      } else {
        nv.ring.setAttribute('visibility', 'hidden');
      }
    }

    if (tool === 'terrain' && options.brush.mode === 'nodes' && !drag && hover.kind === 'segment') {
      const { x, y } = hover.screenPt;
      this.insertPreviewGroup.setAttribute('visibility', 'visible');
      this.insertPreviewGroup.setAttribute('transform', `translate(${fmt(x)},${fmt(y)})`);
      this.insertPreviewPlus.setAttribute('d', 'M -4 0 L 4 0 M 0 -4 L 0 4');
    } else {
      this.insertPreviewGroup.setAttribute('visibility', 'hidden');
    }
  }

  private ensureMidgroundPool(count: number): void {
    while (this.midgroundPool.length < count) {
      const group = svgEl('g', { 'pointer-events': 'none' });
      const line = svgEl('line', { stroke: '#64748b', 'stroke-width': '1.5', 'stroke-dasharray': '3 4', 'stroke-opacity': '0.65' });
      const pill = svgEl('rect', { rx: '5', ry: '5', height: '16', fill: '#334155', stroke: INK, 'stroke-width': '1.2', 'fill-opacity': '0.88' });
      const text = svgEl('text', { fill: CREAM, 'font-size': '8.5', 'font-weight': '800', 'text-anchor': 'middle', 'dominant-baseline': 'central' });
      group.append(line, pill, text);
      this.layerMarkers.appendChild(group);
      this.midgroundPool.push({ group, line, pill, text });
    }
  }

  private renderMarkers(state: GizmoRenderState): void {
    const { doc, selection, hover, drag } = state;

    const alpineX = doc.biomes?.alpineX ?? Math.round(doc.summitX * 0.35);
    const ridgeX = doc.biomes?.ridgeX ?? Math.round(doc.summitX * 0.7);
    const biomeEntries: [BiomeKey, number][] = [
      ['alpineX', alpineX],
      ['ridgeX', ridgeX],
    ];
    for (const [key, bx] of biomeEntries) {
      const vis = this.biomeVisuals[key];
      const groundSp = this.project(bx, sampleSurfaceY(doc.surface, bx));
      const topSp = this.project(bx, sampleSurfaceY(doc.surface, bx) - 240);
      if (groundSp && topSp) {
        const pillY = clamp(topSp.y, 64, this.rectHeight - 160);
        const hovered = hover.kind === 'biome' && hover.biome === key;
        const dragging = drag?.kind === 'biome' && drag.biome === key;
        vis.group.setAttribute('visibility', 'visible');
        vis.line.setAttribute('x1', fmt(groundSp.x));
        vis.line.setAttribute('y1', fmt(groundSp.y));
        vis.line.setAttribute('x2', fmt(groundSp.x));
        vis.line.setAttribute('y2', fmt(pillY + 16));
        vis.pill.setAttribute('x', fmt(groundSp.x - 26));
        vis.pill.setAttribute('y', fmt(pillY));
        vis.pill.setAttribute('stroke', hovered || dragging ? GOLD : INK);
        vis.pill.setAttribute('stroke-width', hovered || dragging ? '2.2' : '1.5');
        vis.text.setAttribute('x', fmt(groundSp.x));
        vis.text.setAttribute('y', fmt(pillY + 8.5));
        this.projectedBiomes[key] = { x: groundSp.x, pillY: pillY + 8.5 };
      } else {
        vis.group.setAttribute('visibility', 'hidden');
        this.projectedBiomes[key] = null;
      }
    }

    const mgMarkers: { x: number; label: string }[] = [];
    if (doc.midground) {
      if (doc.midground.waterfallX !== undefined) mgMarkers.push({ x: doc.midground.waterfallX, label: 'WATERFALL' });
      if (doc.midground.towerX !== undefined) mgMarkers.push({ x: doc.midground.towerX, label: 'TOWER' });
      if (doc.midground.cabinX !== undefined) mgMarkers.push({ x: doc.midground.cabinX, label: 'CABIN' });
      if (doc.midground.cableCar) {
        const midX = Math.round((doc.midground.cableCar.x1 + doc.midground.cableCar.x2) * 0.5);
        mgMarkers.push({ x: midX, label: 'CABLE CAR' });
      }
    }
    this.ensureMidgroundPool(mgMarkers.length);
    for (let i = 0; i < this.midgroundPool.length; i++) {
      const mv = this.midgroundPool[i];
      if (i >= mgMarkers.length) {
        mv.group.setAttribute('visibility', 'hidden');
        continue;
      }
      const m = mgMarkers[i];
      const gy = sampleSurfaceY(doc.surface, m.x);
      const spBase = this.project(m.x, gy);
      const spTop = this.project(m.x, gy - 170);
      if (!spBase || !spTop) {
        mv.group.setAttribute('visibility', 'hidden');
        continue;
      }
      const pillW = Math.max(46, m.label.length * 6.2 + 12);
      mv.group.setAttribute('visibility', 'visible');
      mv.line.setAttribute('x1', fmt(spBase.x));
      mv.line.setAttribute('y1', fmt(spBase.y));
      mv.line.setAttribute('x2', fmt(spTop.x));
      mv.line.setAttribute('y2', fmt(spTop.y));
      mv.pill.setAttribute('x', fmt(spTop.x - pillW * 0.5));
      mv.pill.setAttribute('y', fmt(spTop.y - 16));
      mv.pill.setAttribute('width', fmt(pillW));
      mv.text.setAttribute('x', fmt(spTop.x));
      mv.text.setAttribute('y', fmt(spTop.y - 8));
      mv.text.textContent = m.label;
    }

    const startY = sampleSurfaceY(doc.surface, 0);
    const startSp = this.project(0, startY);
    if (startSp) {
      this.startGroup.setAttribute('visibility', 'visible');
      const x = startSp.x;
      const y = startSp.y;
      this.startPole.setAttribute('x1', fmt(x));
      this.startPole.setAttribute('y1', fmt(y));
      this.startPole.setAttribute('x2', fmt(x));
      this.startPole.setAttribute('y2', fmt(y - 46));
      this.startFlag.setAttribute(
        'd',
        `M ${fmt(x)} ${fmt(y - 46)} L ${fmt(x + 48)} ${fmt(y - 46)} L ${fmt(x + 42)} ${fmt(y - 36)} L ${fmt(x + 48)} ${fmt(y - 26)} L ${fmt(x)} ${fmt(y - 26)} Z`,
      );
      this.startText.setAttribute('x', fmt(x + 22));
      this.startText.setAttribute('y', fmt(y - 36));
    } else {
      this.startGroup.setAttribute('visibility', 'hidden');
    }

    const summitY = sampleSurfaceY(doc.surface, doc.summitX);
    const summitSp = this.project(doc.summitX, summitY);
    const summitTopSp = this.project(doc.summitX, summitY - 260);
    this.projectedSummit = summitSp ? { x: summitSp.x, y: summitSp.y - 42 } : null;

    if (summitSp) {
      this.summitGroup.setAttribute('visibility', 'visible');
      const x = summitSp.x;
      const y = summitSp.y;
      const topY = summitTopSp ? summitTopSp.y : y - 160;
      const isSelected = selection.kind === 'summit';
      const isHovered = hover.kind === 'summit';

      this.summitLine.setAttribute('x1', fmt(x));
      this.summitLine.setAttribute('y1', fmt(y));
      this.summitLine.setAttribute('x2', fmt(x));
      this.summitLine.setAttribute('y2', fmt(topY));

      this.summitPole.setAttribute('x1', fmt(x));
      this.summitPole.setAttribute('y1', fmt(y));
      this.summitPole.setAttribute('x2', fmt(x));
      this.summitPole.setAttribute('y2', fmt(y - 54));

      this.summitFlag.setAttribute(
        'd',
        `M ${fmt(x)} ${fmt(y - 54)} L ${fmt(x + 56)} ${fmt(y - 54)} L ${fmt(x + 50)} ${fmt(y - 42)} L ${fmt(x + 56)} ${fmt(y - 30)} L ${fmt(x)} ${fmt(y - 30)} Z`,
      );
      this.summitText.setAttribute('x', fmt(x + 26));
      this.summitText.setAttribute('y', fmt(y - 42));

      if (isSelected || isHovered) {
        this.summitHalo.setAttribute('visibility', 'visible');
        this.summitHalo.setAttribute('cx', fmt(x + 24));
        this.summitHalo.setAttribute('cy', fmt(y - 42));
        this.summitHalo.setAttribute('r', isSelected ? '28' : '24');
        this.summitHalo.setAttribute('stroke', isSelected ? GOLD : CREAM);
      } else {
        this.summitHalo.setAttribute('visibility', 'hidden');
      }
    } else {
      this.summitGroup.setAttribute('visibility', 'hidden');
    }
  }

  private ensureLinks(count: number): void {
    while (this.linkPool.length < count) {
      const line = svgEl('line', {
        stroke: LINK_PINK,
        'stroke-width': '2.2',
        'stroke-dasharray': '6 4',
        'stroke-linecap': 'round',
        'stroke-opacity': '0.88',
      });
      this.layerLinks.appendChild(line);
      this.linkPool.push(line);
    }
  }

  private renderLinks(state: GizmoRenderState): void {
    const { doc, selection, linkingPadId, pointerClient } = state;
    const byId = new Map(doc.items.map((it) => [it.id, it]));
    const pairs: { a: ScreenPt; b: ScreenPt; selected: boolean }[] = [];
    for (const item of doc.items) {
      if (item.kind !== 'triggerPad') continue;
      const targets = getTriggerPadTargets(item);
      for (const targetId of targets) {
        const target = byId.get(targetId);
        if (!target) continue;
        const aW = getEditorItemAnchor(item, doc.surface);
        const bW = getEditorItemAnchor(target, doc.surface);
        const a = this.project(aW.x, aW.y);
        const b = this.project(bW.x, bW.y);
        if (!a || !b) continue;
        const selected =
          isItemSelected(selection, item.id) ||
          isItemSelected(selection, target.id) ||
          linkingPadId === item.id;
        pairs.push({ a, b, selected });
      }
    }
    this.ensureLinks(pairs.length);
    for (let i = 0; i < this.linkPool.length; i++) {
      const line = this.linkPool[i];
      if (i >= pairs.length) {
        line.setAttribute('visibility', 'hidden');
        continue;
      }
      const p = pairs[i];
      line.setAttribute('visibility', 'visible');
      line.setAttribute('x1', fmt(p.a.x));
      line.setAttribute('y1', fmt(p.a.y));
      line.setAttribute('x2', fmt(p.b.x));
      line.setAttribute('y2', fmt(p.b.y));
      line.setAttribute('stroke', p.selected ? GOLD : LINK_PINK);
      line.setAttribute('stroke-width', p.selected ? '3' : '2');
    }

    let liveVisible = false;
    if (linkingPadId && pointerClient) {
      const pad = byId.get(linkingPadId);
      if (pad && pad.kind === 'triggerPad') {
        const anchorW = getEditorItemAnchor(pad, doc.surface);
        const anchor = this.project(anchorW.x, anchorW.y);
        if (anchor) {
          const cursor = this.clientToLocal(pointerClient.x, pointerClient.y);
          this.liveLinkLine.setAttribute('visibility', 'visible');
          this.liveLinkLine.setAttribute('x1', fmt(anchor.x));
          this.liveLinkLine.setAttribute('y1', fmt(anchor.y));
          this.liveLinkLine.setAttribute('x2', fmt(cursor.x));
          this.liveLinkLine.setAttribute('y2', fmt(cursor.y));
          liveVisible = true;
        }
      }
    }
    if (!liveVisible) this.liveLinkLine.setAttribute('visibility', 'hidden');
  }

  private getOrCreateItemVisual(id: string): ItemVisual {
    let vis = this.itemVisuals.get(id);
    if (vis) return vis;

    const group = svgEl('g', { 'pointer-events': 'none' });
    const shape = svgEl('path', {
      'stroke-width': '2',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    });
    const accent = svgEl('path', {
      fill: 'none',
      'stroke-width': '2',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    });
    const halo = svgEl('rect', {
      rx: '10',
      ry: '10',
      fill: 'none',
      stroke: GOLD,
      'stroke-width': '3',
      visibility: 'hidden',
    });
    const pill = svgEl('rect', {
      rx: '7',
      ry: '7',
      stroke: INK,
      'stroke-width': '2',
    });
    const label = svgEl('text', {
      fill: CREAM,
      'font-size': '10.5',
      'font-weight': '800',
      'text-anchor': 'middle',
      'dominant-baseline': 'central',
    });
    const lock = svgEl('path', {
      d: 'M -4.5 -1 L 4.5 -1 L 4.5 4.5 L -4.5 4.5 Z M -2.8 -1 L -2.8 -2.6 A 2.8 2.8 0 0 1 2.8 -2.6 L 2.8 -1',
      fill: CREAM,
      stroke: INK,
      'stroke-width': '1.4',
      'stroke-linejoin': 'round',
      visibility: 'hidden',
    });

    group.append(shape, accent, halo, pill, label, lock);
    this.layerItems.appendChild(group);
    vis = { group, shape, accent, halo, pill, label, lock };
    this.itemVisuals.set(id, vis);
    return vis;
  }

  private renderItems(state: GizmoRenderState): void {
    const { doc, tool, selection, hover } = state;
    const aliveIds = new Set<string>();
    this.projectedItems.clear();

    for (const item of doc.items) {
      aliveIds.add(item.id);
      const vis = this.getOrCreateItemVisual(item.id);
      const entry = getCatalogEntry(item.kind);
      const anchorWorld = getEditorItemAnchor(item, doc.surface);
      const anchorSp = this.project(anchorWorld.x, anchorWorld.y);

      if (!anchorSp) {
        vis.group.setAttribute('visibility', 'hidden');
        continue;
      }

      const isSelected = isItemSelected(selection, item.id);
      const isHovered = hover.kind === 'item' && hover.id === item.id;
      const isEraseHover = tool === 'erase' && isHovered && !item.locked;
      const isLocked = Boolean(item.locked);
      const color = isEraseHover ? DANGER : entry.color;

      vis.group.setAttribute('visibility', 'visible');

      const { shapeD, fillOpacity, accentD, accentDash, accentStroke } = buildItemPaths(item, doc.surface, color, this.project);
      vis.shape.setAttribute('d', shapeD);
      vis.shape.setAttribute('fill', color);
      vis.shape.setAttribute('fill-opacity', fmt(isEraseHover ? Math.max(fillOpacity, 0.32) : fillOpacity));
      vis.shape.setAttribute('stroke', isSelected ? GOLD : isEraseHover ? DANGER : color);
      vis.shape.setAttribute('stroke-width', isSelected ? '2.6' : '2');

      vis.accent.setAttribute('d', accentD);
      vis.accent.setAttribute('stroke', isEraseHover ? DANGER : accentStroke ?? CREAM);
      if (accentDash) vis.accent.setAttribute('stroke-dasharray', accentDash);
      else vis.accent.removeAttribute('stroke-dasharray');

      const badgeText = getItemBadgeText(item, entry.shortLabel, isEraseHover);
      const { width: pillW, height: pillH } = getItemBadgePill(badgeText);
      const px = anchorSp.x - pillW * 0.5;
      const py = anchorSp.y - pillH * 0.5;

      vis.pill.setAttribute('x', fmt(px));
      vis.pill.setAttribute('y', fmt(py));
      vis.pill.setAttribute('width', fmt(pillW));
      vis.pill.setAttribute('height', fmt(pillH));
      vis.pill.setAttribute('fill', color);
      vis.pill.setAttribute('stroke', isSelected ? GOLD : INK);

      vis.label.setAttribute('x', fmt(anchorSp.x));
      vis.label.setAttribute('y', fmt(anchorSp.y + 0.5));
      vis.label.textContent = badgeText;

      if (isSelected || isHovered) {
        vis.halo.setAttribute('visibility', 'visible');
        vis.halo.setAttribute('x', fmt(px - 4));
        vis.halo.setAttribute('y', fmt(py - 4));
        vis.halo.setAttribute('width', fmt(pillW + 8));
        vis.halo.setAttribute('height', fmt(pillH + 8));
        vis.halo.setAttribute('stroke', isEraseHover ? DANGER : isLocked ? '#94a3b8' : isSelected ? GOLD : CREAM);
      } else {
        vis.halo.setAttribute('visibility', 'hidden');
      }

      if (isLocked) {
        vis.lock.setAttribute('visibility', 'visible');
        vis.lock.setAttribute('transform', `translate(${fmt(px + pillW - 5)},${fmt(py - 1)})`);
      } else {
        vis.lock.setAttribute('visibility', 'hidden');
      }

      const halfSpanWorld = getItemHalfSpan(item);
      const rightEdge = this.project(item.x + halfSpanWorld, anchorWorld.y);
      const halfWpx = Math.max(pillW * 0.5, rightEdge ? Math.abs(rightEdge.x - anchorSp.x) : pillW * 0.5);
      this.projectedItems.set(item.id, { anchor: anchorSp, halfWpx });
    }

    for (const [id, vis] of this.itemVisuals) {
      if (!aliveIds.has(id)) {
        vis.group.remove();
        this.itemVisuals.delete(id);
      }
    }
  }

  private ensureHandles(count: number): void {
    while (this.handlePool.length < count) {
      const group = svgEl('g', { 'pointer-events': 'none' });
      const shape = svgEl('path', {
        fill: CREAM,
        stroke: INK,
        'stroke-width': '2',
      });
      const label = svgEl('text', {
        fill: CREAM,
        stroke: INK,
        'stroke-width': '2.5',
        'paint-order': 'stroke',
        'font-size': '9.5',
        'font-weight': '800',
        'text-anchor': 'middle',
      });
      group.append(shape, label);
      this.layerHandles.appendChild(group);
      this.handlePool.push({ group, shape, label });
    }
  }

  private renderHandles(state: GizmoRenderState): void {
    const { doc, tool, selection, hover, drag } = state;
    this.activeHandles.length = 0;

    if (tool === 'select' && selection.kind === 'item') {
      const selectedId = selection.id;
      const selected = doc.items.find((it) => it.id === selectedId);
      if (selected && !selected.locked) {
        this.activeHandles = computeHandles(selected, doc.surface, this.project);
      }
    }

    this.ensureHandles(this.activeHandles.length);
    for (let i = 0; i < this.handlePool.length; i++) {
      const hv = this.handlePool[i];
      if (i >= this.activeHandles.length) {
        hv.group.setAttribute('visibility', 'hidden');
        continue;
      }
      const h = this.activeHandles[i];
      const isHovered = hover.kind === 'handle' && hover.handle.kind === h.kind;
      const isDragging = drag?.kind === 'handle' && drag.handleKind === h.kind;
      const r = isHovered || isDragging ? 7.5 : 6;

      hv.group.setAttribute('visibility', 'visible');
      hv.group.setAttribute('transform', `translate(${fmt(h.sx)},${fmt(h.sy)})`);

      if (h.shape === 'square') {
        hv.shape.setAttribute('d', `M ${fmt(-r)} ${fmt(-r)} L ${fmt(r)} ${fmt(-r)} L ${fmt(r)} ${fmt(r)} L ${fmt(-r)} ${fmt(r)} Z`);
      } else if (h.shape === 'diamond') {
        hv.shape.setAttribute('d', `M 0 ${fmt(-r - 1.5)} L ${fmt(r + 1.5)} 0 L 0 ${fmt(r + 1.5)} L ${fmt(-r - 1.5)} 0 Z`);
      } else {
        hv.shape.setAttribute('d', `M ${fmt(-r)} 0 A ${fmt(r)} ${fmt(r)} 0 1 0 ${fmt(r)} 0 A ${fmt(r)} ${fmt(r)} 0 1 0 ${fmt(-r)} 0 Z`);
      }

      hv.shape.setAttribute('fill', isDragging || isHovered ? GOLD : CREAM);
      hv.shape.setAttribute('stroke', INK);

      hv.label.textContent = h.label;
      hv.label.setAttribute('y', '-13');
    }
  }

  private renderGrid(state: GizmoRenderState): void {
    const { options } = state;
    if (!options.snap.showGrid) {
      this.gridPath.setAttribute('visibility', 'hidden');
      return;
    }
    const r = this.svg.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) {
      this.gridPath.setAttribute('visibility', 'hidden');
      return;
    }
    const tl = this.viewport.screenToWorld(r.left, r.top);
    const br = this.viewport.screenToWorld(r.right, r.bottom);
    if (!tl || !br) {
      this.gridPath.setAttribute('visibility', 'hidden');
      return;
    }
    const minX = Math.min(tl.x, br.x);
    const maxX = Math.max(tl.x, br.x);
    const minY = Math.min(tl.y, br.y);
    const maxY = Math.max(tl.y, br.y);
    let step = Math.max(1, options.snap.step);
    for (let i = 0; i < 8; i++) {
      const p0 = this.project(0, 0);
      const p1 = this.project(step, 0);
      if (!p0 || !p1) break;
      if (Math.abs(p1.x - p0.x) >= 26) break;
      step *= 2;
    }
    const parts: string[] = [];
    const startX = Math.ceil(minX / step) * step;
    let verticals = 0;
    for (let x = startX; x <= maxX && verticals < 140; x += step, verticals++) {
      const a = this.project(x, minY);
      const b = this.project(x, maxY);
      if (!a || !b) continue;
      parts.push(`M ${fmt(a.x)} ${fmt(a.y)} L ${fmt(b.x)} ${fmt(b.y)}`);
    }
    const startY = Math.ceil(minY / step) * step;
    let horizontals = 0;
    for (let y = startY; y <= maxY && horizontals < 140; y += step, horizontals++) {
      const a = this.project(minX, y);
      const b = this.project(maxX, y);
      if (!a || !b) continue;
      parts.push(`M ${fmt(a.x)} ${fmt(a.y)} L ${fmt(b.x)} ${fmt(b.y)}`);
    }
    this.gridPath.setAttribute('d', parts.join(' '));
    this.gridPath.setAttribute('visibility', parts.length > 0 ? 'visible' : 'hidden');
  }

  private renderSelectionOverlay(state: GizmoRenderState): void {
    const { doc, selection, drag } = state;
    this.selectionRect.setAttribute('visibility', 'hidden');
    this.selectionLabel.setAttribute('visibility', 'hidden');
    this.selectionLabelBg.setAttribute('visibility', 'hidden');
    this.marqueeRect.setAttribute('visibility', 'hidden');

    if (drag?.kind === 'marquee') {
      const a = drag.startLocal;
      const b = drag.currentLocal;
      const x = Math.min(a.x, b.x);
      const y = Math.min(a.y, b.y);
      const w = Math.abs(a.x - b.x);
      const h = Math.abs(a.y - b.y);
      this.marqueeRect.setAttribute('visibility', 'visible');
      this.marqueeRect.setAttribute('x', fmt(x));
      this.marqueeRect.setAttribute('y', fmt(y));
      this.marqueeRect.setAttribute('width', fmt(w));
      this.marqueeRect.setAttribute('height', fmt(h));
    }

    const itemIds = getSelectedItemIds(selection);
    const nodeIndices = getSelectedNodeIndices(selection);
    let count = 0;
    let lockedCount = 0;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    if (itemIds.length > 0) {
      const wanted = new Set(itemIds);
      for (const item of doc.items) {
        if (!wanted.has(item.id)) continue;
        const proj = this.projectedItems.get(item.id);
        if (!proj) continue;
        count++;
        if (item.locked) lockedCount++;
        const halfW = Math.max(proj.halfWpx, 28);
        minX = Math.min(minX, proj.anchor.x - halfW - 6);
        maxX = Math.max(maxX, proj.anchor.x + halfW + 6);
        minY = Math.min(minY, proj.anchor.y - 20);
        maxY = Math.max(maxY, proj.anchor.y + 20);
      }
    } else if (nodeIndices.length > 0) {
      for (const idx of nodeIndices) {
        const sp = this.projectedNodes[idx];
        if (!sp) continue;
        count++;
        minX = Math.min(minX, sp.x - 12);
        maxX = Math.max(maxX, sp.x + 12);
        minY = Math.min(minY, sp.y - 12);
        maxY = Math.max(maxY, sp.y + 12);
      }
    }

    if (count >= 2 && Number.isFinite(minX)) {
      const pad = 8;
      const x = minX - pad;
      const y = minY - pad;
      const w = Math.max(12, maxX - minX + pad * 2);
      const h = Math.max(12, maxY - minY + pad * 2);
      this.selectionRect.setAttribute('visibility', 'visible');
      this.selectionRect.setAttribute('x', fmt(x));
      this.selectionRect.setAttribute('y', fmt(y));
      this.selectionRect.setAttribute('width', fmt(w));
      this.selectionRect.setAttribute('height', fmt(h));
      const label = `${count} selected${lockedCount > 0 ? ` · ${lockedCount} locked` : ''}`;
      const labelW = Math.max(74, label.length * 6.4 + 16);
      const lx = clamp(x + w * 0.5 - labelW * 0.5, 4, Math.max(4, this.rectWidth() - labelW - 4));
      const ly = Math.max(4, y - 26);
      this.selectionLabelBg.setAttribute('visibility', 'visible');
      this.selectionLabelBg.setAttribute('x', fmt(lx));
      this.selectionLabelBg.setAttribute('y', fmt(ly));
      this.selectionLabelBg.setAttribute('width', fmt(labelW));
      this.selectionLabel.setAttribute('visibility', 'visible');
      this.selectionLabel.setAttribute('x', fmt(lx + labelW * 0.5));
      this.selectionLabel.setAttribute('y', fmt(ly + 10));
      this.selectionLabel.textContent = label;
    }
  }

  private hidePreviews(): void {
    for (const pv of this.previewVisuals) pv.group.setAttribute('visibility', 'hidden');
  }

  private ensurePreviewVisual(index: number): PreviewVisual {
    while (this.previewVisuals.length <= index) {
      const group = svgEl('g', { 'pointer-events': 'none' });
      const shape = svgEl('path', {
        'fill-opacity': '0.28',
        'stroke-width': '2',
        'stroke-dasharray': '5 4',
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      });
      const pill = svgEl('rect', {
        rx: '6',
        ry: '6',
        height: '19',
        stroke: INK,
        'stroke-width': '1.5',
        'fill-opacity': '0.86',
      });
      const label = svgEl('text', {
        fill: CREAM,
        'font-size': '9.5',
        'font-weight': '800',
        'text-anchor': 'middle',
        'dominant-baseline': 'central',
      });
      group.append(shape, pill, label);
      this.layerGhost.appendChild(group);
      this.previewVisuals.push({ group, shape, pill, label });
    }
    return this.previewVisuals[index];
  }

  private renderItemPreviews(
    doc: CustomLevelDoc,
    items: readonly CustomItem[],
    showPhaseBadges = false,
  ): void {
    this.hidePreviews();
    const limit = Math.min(items.length, 75);
    for (let i = 0; i < limit; i++) {
      const item = items[i];
      const pv = this.ensurePreviewVisual(i);
      const entry = getCatalogEntry(item.kind);
      const anchorWorld = getEditorItemAnchor(item, doc.surface);
      const anchorSp = this.project(anchorWorld.x, anchorWorld.y);
      if (!anchorSp) {
        pv.group.setAttribute('visibility', 'hidden');
        continue;
      }
      const warning = getGhostWarning(item, doc);
      const color = warning ? DANGER : entry.color;
      const { shapeD } = buildItemPaths(item, doc.surface, color, this.project);
      pv.group.setAttribute('visibility', 'visible');
      pv.shape.setAttribute('d', shapeD);
      pv.shape.setAttribute('fill', color);
      pv.shape.setAttribute('stroke', warning ? DANGER : color);
      const phaseMs =
        showPhaseBadges && 'phaseOffsetMs' in item && typeof item.phaseOffsetMs === 'number'
          ? item.phaseOffsetMs
          : null;
      const label =
        phaseMs !== null && items.length <= 12
          ? `+${(phaseMs / 1000).toFixed(1)}s`
          : items.length <= 10
            ? entry.shortLabel
            : '';
      if (label) {
        const w = Math.max(28, label.length * 5.8 + 12);
        pv.pill.setAttribute('visibility', 'visible');
        pv.pill.setAttribute('x', fmt(anchorSp.x - w * 0.5));
        pv.pill.setAttribute('y', fmt(anchorSp.y - 9));
        pv.pill.setAttribute('width', fmt(w));
        pv.pill.setAttribute('fill', color);
        pv.label.setAttribute('visibility', 'visible');
        pv.label.setAttribute('x', fmt(anchorSp.x));
        pv.label.setAttribute('y', fmt(anchorSp.y + 0.5));
        pv.label.textContent = label;
      } else {
        pv.pill.setAttribute('visibility', 'hidden');
        pv.label.setAttribute('visibility', 'hidden');
      }
    }
    for (let i = limit; i < this.previewVisuals.length; i++) {
      this.previewVisuals[i].group.setAttribute('visibility', 'hidden');
    }
  }

  private showGhostText(
    anchorSp: ScreenPt,
    text: string,
    warning: boolean,
    at?: ScreenPt,
  ): void {
    this.ghostGroup.setAttribute('visibility', 'visible');
    this.ghostGuide.setAttribute('visibility', 'hidden');
    this.ghostShape.setAttribute('d', '');
    this.ghostShape.setAttribute('visibility', 'hidden');
    this.ghostPill.setAttribute('visibility', 'hidden');
    this.ghostLabel.setAttribute('visibility', 'hidden');
    this.ghostCoord.setAttribute('visibility', 'visible');
    const p = at ?? anchorSp;
    this.ghostCoord.setAttribute('x', fmt(p.x));
    this.ghostCoord.setAttribute('y', fmt(p.y));
    this.ghostCoord.setAttribute('fill', warning ? '#fecaca' : CREAM);
    this.ghostCoord.textContent = text;
  }

  private renderRepeatPreview(state: GizmoRenderState): void {
    const { doc, tool, placeKind, placePropKind, drag, pointerClient, options } = state;
    this.repeatLine.setAttribute('visibility', 'hidden');
    this.repeatLabel.setAttribute('visibility', 'hidden');
    if (tool !== 'repeat') {
      return;
    }
    let start: Pt | null = null;
    let end: Pt | null = null;
    if (drag?.kind === 'repeat') {
      start = drag.start;
      end = drag.current;
    } else if (pointerClient) {
      const world = this.viewport.screenToWorld(pointerClient.x, pointerClient.y);
      if (world && Number.isFinite(world.x) && Number.isFinite(world.y)) {
        const step = options.snap.enabled && options.snap.step > 0 ? options.snap.step : 0;
        const sx = step > 0 ? Math.round(world.x / step) * step : Math.round(world.x);
        const sy = step > 0 ? Math.round(world.y / step) * step : Math.round(world.y);
        start = { x: sx, y: sy };
        end = start;
      }
    }
    if (!start || !end) {
      this.hidePreviews();
      return;
    }
    const template = options.repeatTemplate ?? null;
    const activeKind = template?.kind ?? placeKind;
    const activePropKind =
      template?.kind === 'prop'
        ? template.propKind
        : activeKind === 'prop'
          ? placePropKind
          : undefined;
    const entry = getCatalogEntry(activeKind);
    const variant = activeKind === 'prop' && activePropKind ? getPropKindOption(activePropKind) : undefined;
    const create = (id: string, x: number, yOff?: number) =>
      createCatalogItem(activeKind, id, x, yOff, activePropKind);
    let seq = 0;
    const built = buildRepeatItems(
      doc,
      activeKind,
      create,
      start.x,
      start.y,
      end.x,
      end.y,
      {
        mode: options.repeat.mode,
        spacing: options.repeat.spacing,
        count: options.repeat.count,
        align: options.repeat.align,
        phaseStaggerMs: options.repeat.phaseStaggerMs,
        template,
      },
      () => `__repeat_${++seq}`,
    );
    const showPhase = options.repeat.phaseStaggerMs > 0 && PHASE_STAGGER_KINDS.has(activeKind) && built.items.length > 1;
    this.renderItemPreviews(doc, built.items, showPhase);

    const a = this.project(start.x, start.y);
    const b = this.project(end.x, end.y);
    if (options.repeat.align === 'ground' && built.items.length >= 2) {
      const pts: string[] = [];
      for (const item of built.items) {
        const anchor = getEditorItemAnchor(item, doc.surface);
        const sp = this.project(anchor.x, anchor.y);
        if (sp) pts.push(`${pts.length === 0 ? 'M' : 'L'} ${fmt(sp.x)} ${fmt(sp.y)}`);
      }
      if (pts.length >= 2) {
        this.repeatLine.setAttribute('visibility', 'visible');
        this.repeatLine.setAttribute('d', pts.join(' '));
      }
    } else if (a && b && (Math.abs(a.x - b.x) > 2 || Math.abs(a.y - b.y) > 2)) {
      this.repeatLine.setAttribute('visibility', 'visible');
      this.repeatLine.setAttribute('d', `M ${fmt(a.x)} ${fmt(a.y)} L ${fmt(b.x)} ${fmt(b.y)}`);
    }

    if (a) {
      const labelWorldX = (start.x + end.x) * 0.5;
      const labelWorldY =
        options.repeat.align === 'ground' && built.items.length > 0
          ? getEditorItemAnchor(built.items[Math.floor(built.items.length * 0.5)], doc.surface).y
          : (start.y + end.y) * 0.5;
      const mid = this.project(labelWorldX, labelWorldY) ?? a;
      const topY =
        options.repeat.align === 'ground'
          ? mid.y - 28
          : Math.min(a.y, b?.y ?? a.y) - 24;
      const spanDist =
        options.repeat.align === 'ground'
          ? Math.abs(end.x - start.x)
          : Math.hypot(end.x - start.x, end.y - start.y);
      const spacingLabel =
        options.repeat.mode === 'count' && built.items.length > 1 && spanDist >= 4
          ? `${Math.round(spanDist / (built.items.length - 1))}px gap`
          : `${Math.round(options.repeat.spacing)}px`;
      const alignLabel = options.repeat.align === 'ground' ? 'Ground' : 'Line';
      const staggerPart = showPhase ? ` · +${(options.repeat.phaseStaggerMs / 1000).toFixed(1)}s` : '';
      const skippedPart = built.skipped > 0 ? ` · ${built.skipped} skipped` : '';
      const itemLabel = variant?.shortLabel ?? entry.shortLabel;
      this.repeatLabel.setAttribute('visibility', 'visible');
      this.repeatLabel.setAttribute('x', fmt(mid.x));
      this.repeatLabel.setAttribute('y', fmt(Math.max(24, topY)));
      this.repeatLabel.textContent =
        drag?.kind === 'repeat'
          ? `${built.items.length} × ${itemLabel} · ${spacingLabel} · ${alignLabel}${staggerPart}${skippedPart}`
          : `Drag to repeat ${template ? 'copy of ' : ''}${itemLabel} (${alignLabel})`;
    }
  }

  private renderGuides(state: GizmoRenderState): void {
    const { doc, tool, options, pointerClient, spaceHeld, drag } = state;
    const brushActive =
      tool === 'terrain' &&
      options.brush.mode !== 'nodes' &&
      pointerClient !== null &&
      !spaceHeld;
    if (brushActive && pointerClient) {
      const world = this.viewport.screenToWorld(pointerClient.x, pointerClient.y);
      if (world && Number.isFinite(world.x) && Number.isFinite(world.y)) {
        const y = sampleSurfaceY(doc.surface, world.x);
        const c = this.project(world.x, y);
        const e = this.project(world.x + options.brush.radius, y);
        if (c && e) {
          const rpx = Math.max(6, Math.abs(e.x - c.x));
          this.brushCircle.setAttribute('visibility', 'visible');
          this.brushCircle.setAttribute('cx', fmt(c.x));
          this.brushCircle.setAttribute('cy', fmt(c.y));
          this.brushCircle.setAttribute('r', fmt(rpx));
          this.brushCenter.setAttribute('visibility', 'visible');
          this.brushCenter.setAttribute(
            'd',
            `M ${fmt(c.x - 7)} ${fmt(c.y)} L ${fmt(c.x + 7)} ${fmt(c.y)} M ${fmt(c.x)} ${fmt(c.y - 7)} L ${fmt(c.x)} ${fmt(c.y + 7)}`,
          );
          this.brushLabel.setAttribute('visibility', 'visible');
          this.brushLabel.setAttribute('x', fmt(c.x));
          this.brushLabel.setAttribute('y', fmt(Math.max(12, c.y - rpx - 10)));
          this.brushLabel.textContent = `${options.brush.mode.toUpperCase()} · ${Math.round(options.brush.radius)}px`;
        }
      }
    } else {
      this.brushCircle.setAttribute('visibility', 'hidden');
      this.brushCenter.setAttribute('visibility', 'hidden');
      this.brushLabel.setAttribute('visibility', 'hidden');
    }

    if (!drag || (drag.kind !== 'item' && drag.kind !== 'node')) {
      if (this.guideSignature.value !== '') {
        this.dynamicGuides.replaceChildren();
        this.guideSignature.value = '';
      }
      return;
    }

    const parts: { kind: 'line' | 'text'; x1?: number; y1?: number; x2?: number; y2?: number; x?: number; y?: number; text?: string; color?: string }[] = [];

    if (drag.kind === 'item') {
      const wanted = new Set(drag.items.map((d) => d.id));
      const current = doc.items.filter((it) => wanted.has(it.id));
      const primary = drag.items.find((d) => d.id === drag.primaryId) ?? drag.items[0];
      const curPrimary = doc.items.find((it) => it.id === primary?.id);
      if (primary && curPrimary) {
        const originWorld = primary.anchor;
        const nowWorld = getEditorItemAnchor(curPrimary, doc.surface);
        const a = this.project(originWorld.x, originWorld.y);
        const b = this.project(nowWorld.x, nowWorld.y);
        if (a && b) {
          parts.push({ kind: 'line', x1: a.x, y1: a.y, x2: b.x, y2: b.y, color: TEAL });
          const dx = Math.round(nowWorld.x - originWorld.x);
          const dy = Math.round(nowWorld.y - originWorld.y);
          parts.push({
            kind: 'text',
            x: (a.x + b.x) * 0.5,
            y: Math.max(14, (a.y + b.y) * 0.5 - 12),
            text: `${dx >= 0 ? '+' : ''}${dx}, ${dy >= 0 ? '+' : ''}${dy} px`,
            color: TEAL,
          });
        }
      }
      if (current.length >= 2) {
        const sorted = [...current].sort(
          (a, b) => getEditorItemAnchor(a, doc.surface).x - getEditorItemAnchor(b, doc.surface).x,
        );
        for (let i = 0; i < sorted.length - 1; i++) {
          const wa = getEditorItemAnchor(sorted[i], doc.surface);
          const wb = getEditorItemAnchor(sorted[i + 1], doc.surface);
          const a = this.project(wa.x, wa.y);
          const b = this.project(wb.x, wb.y);
          if (!a || !b) continue;
          parts.push({ kind: 'line', x1: a.x, y1: a.y + 14, x2: b.x, y2: b.y + 14, color: GOLD });
          parts.push({
            kind: 'text',
            x: (a.x + b.x) * 0.5,
            y: Math.min(a.y, b.y) + 30,
            text: `${Math.round(Math.abs(wb.x - wa.x))} px`,
            color: GOLD,
          });
        }
      }
    } else {
      const indices = drag.indices;
      const primaryOrigin = drag.origins.find((o) => o.index === drag.index) ?? drag.origins[0];
      const primaryNow = primaryOrigin ? doc.surface[primaryOrigin.index] : undefined;
      if (primaryOrigin && primaryNow) {
        const a = this.project(primaryOrigin.x, primaryOrigin.y);
        const b = this.project(primaryNow.x, primaryNow.y);
        if (a && b) {
          parts.push({ kind: 'line', x1: a.x, y1: a.y, x2: b.x, y2: b.y, color: TEAL });
          const dx = Math.round(primaryNow.x - primaryOrigin.x);
          const dy = Math.round(primaryNow.y - primaryOrigin.y);
          parts.push({
            kind: 'text',
            x: (a.x + b.x) * 0.5,
            y: Math.max(14, (a.y + b.y) * 0.5 - 12),
            text: `${dx >= 0 ? '+' : ''}${dx}, ${dy >= 0 ? '+' : ''}${dy} px`,
            color: TEAL,
          });
        }
      }
      if (indices.length >= 2) {
        const pts = indices
          .map((idx) => ({ idx, p: doc.surface[idx], sp: this.projectedNodes[idx] }))
          .filter((e): e is { idx: number; p: Pt; sp: ScreenPt } => Boolean(e.p && e.sp))
          .sort((a, b) => a.p.x - b.p.x);
        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i].sp;
          const b = pts[i + 1].sp;
          parts.push({ kind: 'line', x1: a.x, y1: a.y + 14, x2: b.x, y2: b.y + 14, color: GOLD });
          parts.push({
            kind: 'text',
            x: (a.x + b.x) * 0.5,
            y: Math.min(a.y, b.y) + 30,
            text: `${Math.round(pts[i + 1].p.x - pts[i].p.x)} px`,
            color: GOLD,
          });
        }
      }
    }

    const sig = JSON.stringify(parts.map((p) => ({ ...p, x: p.x !== undefined ? Math.round(p.x) : undefined, y: p.y !== undefined ? Math.round(p.y) : undefined, x1: p.x1 !== undefined ? Math.round(p.x1) : undefined, x2: p.x2 !== undefined ? Math.round(p.x2) : undefined, y1: p.y1 !== undefined ? Math.round(p.y1) : undefined, y2: p.y2 !== undefined ? Math.round(p.y2) : undefined })));
    if (sig === this.guideSignature.value) return;
    this.guideSignature.value = sig;
    this.dynamicGuides.replaceChildren();
    for (const p of parts) {
      if (p.kind === 'line') {
        const line = svgEl('line', {
          x1: fmt(p.x1 ?? 0),
          y1: fmt(p.y1 ?? 0),
          x2: fmt(p.x2 ?? 0),
          y2: fmt(p.y2 ?? 0),
          stroke: p.color ?? GOLD,
          'stroke-width': '1.6',
          'stroke-dasharray': '4 4',
          'stroke-opacity': '0.9',
        });
        this.dynamicGuides.appendChild(line);
      } else {
        const text = svgEl('text', {
          x: fmt(p.x ?? 0),
          y: fmt(p.y ?? 0),
          fill: p.color ?? CREAM,
          stroke: INK,
          'stroke-width': '3',
          'paint-order': 'stroke',
          'font-size': '10',
          'font-weight': '800',
          'text-anchor': 'middle',
        });
        text.textContent = p.text ?? '';
        this.dynamicGuides.appendChild(text);
      }
    }
  }

  private renderGhost(state: GizmoRenderState): void {
    const { doc, tool, placeKind, placePropKind, options, pointerClient, drag } = state;
    this.hidePreviews();
    if ((tool !== 'place' && !options.clipboardPreview) || !pointerClient || drag) {
      this.ghostGroup.setAttribute('visibility', 'hidden');
      return;
    }

    const world = this.viewport.screenToWorld(pointerClient.x, pointerClient.y);
    if (!world || !Number.isFinite(world.x) || !Number.isFinite(world.y)) {
      this.ghostGroup.setAttribute('visibility', 'hidden');
      return;
    }

    const prefab = options.prefab;
    const clip = options.clipboardPreview;
    if (prefab || clip) {
      const targetX = this.snapWorldX(options, world.x, 40, Math.max(40, doc.summitX - 40));
      const sourceItems = prefab ? prefab.items : clip?.items ?? [];
      let warning = '';
      const previewItems: CustomItem[] = sourceItems.map((it, idx) => {
        const x = clamp(Math.round(targetX + it.x), 0, doc.summitX);
        return { ...it, id: `__preview_${idx}`, x };
      });
      if (doc.items.length + previewItems.length > CUSTOM_LIMITS.maxItems) warning = 'ITEM LIMIT';
      for (const it of previewItems) {
        if (getGhostWarning(it, doc)) {
          warning = warning || getGhostWarning(it, doc) || '';
          break;
        }
      }
      if (prefab?.terrain && doc.surface.length + prefab.terrain.nodes.length > CUSTOM_LIMITS.maxNodes) {
        warning = warning || 'NODE LIMIT';
      }
      this.renderItemPreviews(doc, previewItems);
      const first = previewItems[0];
      const firstWorld = first ? getEditorItemAnchor(first, doc.surface) : null;
      const firstAnchor = firstWorld ? this.project(firstWorld.x, firstWorld.y) : null;
      if (firstAnchor) {
        const name = prefab ? prefab.name : clip?.label || 'Paste';
        this.showGhostText(
          firstAnchor,
          warning ? `⚠ ${warning}` : `${name} · x ${targetX} px`,
          Boolean(warning),
          { x: firstAnchor.x, y: firstAnchor.y - 18 },
        );
      } else {
        this.ghostGroup.setAttribute('visibility', 'hidden');
      }
      return;
    }

    const clampedX = this.snapWorldX(options, world.x, 40, Math.max(40, doc.summitX - 40));
    const entry = getCatalogEntry(placeKind);
    const variant = placeKind === 'prop' && placePropKind ? getPropKindOption(placePropKind) : undefined;
    const shortLabel = variant?.shortLabel ?? entry.shortLabel;
    const itemLabel = variant?.label ?? entry.label;
    const groundY = sampleSurfaceY(doc.surface, clampedX);
    const yOffset = Math.round(clamp(world.y - groundY, -360, 120));
    const previewItem = createCatalogItem(
      placeKind,
      '__ghost__',
      clampedX,
      yOffset,
      placeKind === 'prop' ? placePropKind : undefined,
    );
    const warning = getGhostWarning(previewItem, doc);
    const displayColor = warning ? DANGER : entry.color;

    const anchorWorld = getEditorItemAnchor(previewItem, doc.surface);
    const anchorSp = this.project(anchorWorld.x, anchorWorld.y);
    const groundSp = this.project(previewItem.x, groundY);

    if (!anchorSp) {
      this.ghostGroup.setAttribute('visibility', 'hidden');
      return;
    }

    this.ghostGroup.setAttribute('visibility', 'visible');
    this.ghostShape.setAttribute('visibility', 'visible');
    this.ghostPill.setAttribute('visibility', 'visible');
    this.ghostLabel.setAttribute('visibility', 'visible');
    this.ghostCoord.setAttribute('visibility', 'visible');

    if (groundSp && Math.abs(groundSp.y - anchorSp.y) > 4) {
      this.ghostGuide.setAttribute('visibility', 'visible');
      this.ghostGuide.setAttribute('x1', fmt(anchorSp.x));
      this.ghostGuide.setAttribute('y1', fmt(anchorSp.y));
      this.ghostGuide.setAttribute('x2', fmt(groundSp.x));
      this.ghostGuide.setAttribute('y2', fmt(groundSp.y));
    } else {
      this.ghostGuide.setAttribute('visibility', 'hidden');
    }

    const { shapeD } = buildItemPaths(previewItem, doc.surface, displayColor, this.project);
    this.ghostShape.setAttribute('d', shapeD);
    this.ghostShape.setAttribute('fill', displayColor);
    this.ghostShape.setAttribute('stroke', warning ? DANGER : CREAM);

    const pillW = Math.max(42, shortLabel.length * 6.8 + 18);
    const pillH = 22;
    this.ghostPill.setAttribute('x', fmt(anchorSp.x - pillW * 0.5));
    this.ghostPill.setAttribute('y', fmt(anchorSp.y - pillH * 0.5));
    this.ghostPill.setAttribute('width', fmt(pillW));
    this.ghostPill.setAttribute('height', fmt(pillH));
    this.ghostPill.setAttribute('fill', displayColor);

    this.ghostLabel.setAttribute('x', fmt(anchorSp.x));
    this.ghostLabel.setAttribute('y', fmt(anchorSp.y + 0.5));
    this.ghostLabel.textContent = shortLabel;

    this.ghostCoord.setAttribute('x', fmt(anchorSp.x));
    this.ghostCoord.setAttribute('y', fmt(anchorSp.y - 18));
    this.ghostCoord.setAttribute('fill', warning ? '#fecaca' : CREAM);
    this.ghostCoord.textContent = warning
      ? `⚠ ${warning}`
      : `${itemLabel} · x ${Math.round(previewItem.x)} px`;
  }
}
