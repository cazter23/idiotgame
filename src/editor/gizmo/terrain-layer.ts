import {
  CUSTOM_LIMITS,
  sampleSurfaceY,
  type CustomLevelDoc,
} from '../../sim/custom-level';
import type { ScreenPt } from '../gizmo-handles';
import { isNodeSelected } from '../selection';
import type { NodeVisual, ProjectFn } from './svg-helpers';
import {
  CREAM,
  DANGER,
  GOLD,
  INK,
  TEAL,
  fmt,
  getSlopeColor,
  svgEl,
  type GizmoRenderState,
  type GizmoViewport,
} from './types';

export interface TerrainLayerDeps {
  svg: SVGSVGElement;
  layerGrid: SVGGElement;
  layerRestricted: SVGGElement;
  layerTerrain: SVGGElement;
  layerGuide: SVGGElement;
  viewport: GizmoViewport;
  project: ProjectFn;
  getRectHeight: () => number;
  projectedNodes: (ScreenPt | null)[];
}

export class TerrainLayer {
  private readonly gridPath: SVGPathElement;
  private readonly restrictedStartRect: SVGRectElement;
  private readonly restrictedSummitRect: SVGRectElement;
  private readonly terrainBacking: SVGPolylineElement;
  private readonly segmentPool: SVGLineElement[] = [];
  private readonly nodePool: NodeVisual[] = [];
  private readonly insertPreviewGroup: SVGGElement;
  private readonly insertPreviewCircle: SVGCircleElement;
  private readonly insertPreviewPlus: SVGPathElement;
  private readonly brushCircle: SVGCircleElement;
  private readonly brushCenter: SVGPathElement;
  private readonly brushLabel: SVGTextElement;

  constructor(private readonly deps: TerrainLayerDeps) {
    this.gridPath = svgEl('path', {
      fill: 'none',
      stroke: '#cbd5e1',
      'stroke-width': '1',
      'stroke-opacity': '0.45',
    });
    deps.layerGrid.appendChild(this.gridPath);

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
    deps.layerRestricted.append(this.restrictedStartRect, this.restrictedSummitRect);

    this.terrainBacking = svgEl('polyline', {
      fill: 'none',
      stroke: INK,
      'stroke-width': '6',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'stroke-opacity': '0.72',
    });
    deps.layerTerrain.appendChild(this.terrainBacking);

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
    deps.layerTerrain.appendChild(this.insertPreviewGroup);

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
    deps.layerGuide.append(this.brushCircle, this.brushCenter, this.brushLabel);
  }

  renderGrid(state: GizmoRenderState): void {
    const { options } = state;
    if (!options.snap.showGrid) {
      this.gridPath.setAttribute('visibility', 'hidden');
      return;
    }
    const r = this.deps.svg.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) {
      this.gridPath.setAttribute('visibility', 'hidden');
      return;
    }
    const tl = this.deps.viewport.screenToWorld(r.left, r.top);
    const br = this.deps.viewport.screenToWorld(r.right, r.bottom);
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
      const p0 = this.deps.project(0, 0);
      const p1 = this.deps.project(step, 0);
      if (!p0 || !p1) break;
      if (Math.abs(p1.x - p0.x) >= 26) break;
      step *= 2;
    }
    const parts: string[] = [];
    const startX = Math.ceil(minX / step) * step;
    let verticals = 0;
    for (let x = startX; x <= maxX && verticals < 140; x += step, verticals++) {
      const a = this.deps.project(x, minY);
      const b = this.deps.project(x, maxY);
      if (!a || !b) continue;
      parts.push(`M ${fmt(a.x)} ${fmt(a.y)} L ${fmt(b.x)} ${fmt(b.y)}`);
    }
    const startY = Math.ceil(minY / step) * step;
    let horizontals = 0;
    for (let y = startY; y <= maxY && horizontals < 140; y += step, horizontals++) {
      const a = this.deps.project(minX, y);
      const b = this.deps.project(maxX, y);
      if (!a || !b) continue;
      parts.push(`M ${fmt(a.x)} ${fmt(a.y)} L ${fmt(b.x)} ${fmt(b.y)}`);
    }
    this.gridPath.setAttribute('d', parts.join(' '));
    this.gridPath.setAttribute('visibility', parts.length > 0 ? 'visible' : 'hidden');
  }

  renderRestrictedZones(doc: CustomLevelDoc): void {
    const height = this.deps.getRectHeight();
    const s0 = this.deps.project(0, sampleSurfaceY(doc.surface, 0));
    const s1 = this.deps.project(
      CUSTOM_LIMITS.minClearanceFromStart,
      sampleSurfaceY(doc.surface, CUSTOM_LIMITS.minClearanceFromStart),
    );
    if (s0 && s1) {
      const x = Math.min(s0.x, s1.x);
      const w = Math.max(2, Math.abs(s1.x - s0.x));
      this.restrictedStartRect.setAttribute('visibility', 'visible');
      this.restrictedStartRect.setAttribute('x', fmt(x));
      this.restrictedStartRect.setAttribute('y', '0');
      this.restrictedStartRect.setAttribute('width', fmt(w));
      this.restrictedStartRect.setAttribute('height', fmt(height));
    } else {
      this.restrictedStartRect.setAttribute('visibility', 'hidden');
    }

    const eX = doc.summitX - CUSTOM_LIMITS.minClearanceFromSummit;
    const e0 = this.deps.project(eX, sampleSurfaceY(doc.surface, eX));
    const e1 = this.deps.project(doc.summitX, sampleSurfaceY(doc.surface, doc.summitX));
    if (e0 && e1) {
      const x = Math.min(e0.x, e1.x);
      const w = Math.max(2, Math.abs(e1.x - e0.x));
      this.restrictedSummitRect.setAttribute('visibility', 'visible');
      this.restrictedSummitRect.setAttribute('x', fmt(x));
      this.restrictedSummitRect.setAttribute('y', '0');
      this.restrictedSummitRect.setAttribute('width', fmt(w));
      this.restrictedSummitRect.setAttribute('height', fmt(height));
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
      this.deps.layerTerrain.insertBefore(line, this.insertPreviewGroup);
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
      this.deps.layerTerrain.appendChild(group);
      this.nodePool.push({ group, ring, dot });
    }
  }

  renderTerrain(state: GizmoRenderState): void {
    const { doc, tool, selection, hover, drag, options } = state;
    const surface = doc.surface;
    const n = surface.length;
    const projectedNodes = this.deps.projectedNodes;
    projectedNodes.length = n;

    const polyPts: string[] = [];
    for (let i = 0; i < n; i++) {
      const sp = this.deps.project(surface[i].x, surface[i].y);
      projectedNodes[i] = sp;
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
      const a = projectedNodes[i];
      const b = projectedNodes[i + 1];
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
      const sp = projectedNodes[i];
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

  renderBrushPreview(state: GizmoRenderState): void {
    const { doc, tool, options, pointerClient, spaceHeld } = state;
    const brushActive =
      tool === 'terrain' &&
      options.brush.mode !== 'nodes' &&
      pointerClient !== null &&
      !spaceHeld;
    if (brushActive && pointerClient) {
      const world = this.deps.viewport.screenToWorld(pointerClient.x, pointerClient.y);
      if (world && Number.isFinite(world.x) && Number.isFinite(world.y)) {
        const y = sampleSurfaceY(doc.surface, world.x);
        const c = this.deps.project(world.x, y);
        const e = this.deps.project(world.x + options.brush.radius, y);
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
  }

  destroy(): void {
    this.segmentPool.length = 0;
    this.nodePool.length = 0;
  }
}
