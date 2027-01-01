import { getTriggerPadTargets, sampleSurfaceY } from '../../sim/custom-level';
import { getCatalogEntry } from '../catalog';
import type { ScreenPt } from '../gizmo-handles';
import { getEditorItemAnchor, getItemHalfSpan } from '../item-geometry';
import { isItemSelected } from '../selection';
import { clamp } from '../utils';
import { buildItemPaths, getItemBadgePill, getItemBadgeText } from './item-paths';
import type {
  BiomeMarkerVisual,
  ItemVisual,
  MidgroundMarkerVisual,
  ProjectFn,
} from './svg-helpers';
import {
  CREAM,
  DANGER,
  GOLD,
  INK,
  LINK_PINK,
  TEAL,
  fmt,
  svgEl,
  type BiomeKey,
  type GizmoRenderState,
} from './types';

export interface ItemsLayerDeps {
  layerMarkers: SVGGElement;
  layerLinks: SVGGElement;
  layerItems: SVGGElement;
  project: ProjectFn;
  clientToLocal: (clientX: number, clientY: number) => ScreenPt;
  getRectHeight: () => number;
  projectedItems: Map<string, { anchor: ScreenPt; halfWpx: number }>;
  projectedBiomes: Record<BiomeKey, { x: number; pillY: number } | null>;
}

export class ItemsLayer {
  projectedSummit: ScreenPt | null = null;

  private readonly liveLinkLine: SVGLineElement;
  private readonly linkPool: SVGLineElement[] = [];
  private readonly itemVisuals = new Map<string, ItemVisual>();
  private readonly midgroundPool: MidgroundMarkerVisual[] = [];
  private readonly biomeVisuals: Record<BiomeKey, BiomeMarkerVisual>;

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

  constructor(private readonly deps: ItemsLayerDeps) {
    this.liveLinkLine = svgEl('line', {
      stroke: GOLD,
      'stroke-width': '2.6',
      'stroke-dasharray': '7 5',
      'stroke-linecap': 'round',
      'stroke-opacity': '0.96',
      visibility: 'hidden',
    });
    deps.layerLinks.appendChild(this.liveLinkLine);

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
      deps.layerMarkers.appendChild(group);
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
    deps.layerMarkers.appendChild(this.startGroup);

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
    deps.layerMarkers.appendChild(this.summitGroup);
  }

  private ensureMidgroundPool(count: number): void {
    while (this.midgroundPool.length < count) {
      const group = svgEl('g', { 'pointer-events': 'none' });
      const line = svgEl('line', {
        stroke: '#64748b',
        'stroke-width': '1.5',
        'stroke-dasharray': '3 4',
        'stroke-opacity': '0.65',
      });
      const pill = svgEl('rect', {
        rx: '5',
        ry: '5',
        height: '16',
        fill: '#334155',
        stroke: INK,
        'stroke-width': '1.2',
        'fill-opacity': '0.88',
      });
      const text = svgEl('text', {
        fill: CREAM,
        'font-size': '8.5',
        'font-weight': '800',
        'text-anchor': 'middle',
        'dominant-baseline': 'central',
      });
      group.append(line, pill, text);
      this.deps.layerMarkers.appendChild(group);
      this.midgroundPool.push({ group, line, pill, text });
    }
  }

  renderMarkers(state: GizmoRenderState): void {
    const { doc, selection, hover, drag } = state;
    const rectHeight = this.deps.getRectHeight();

    const alpineX = doc.biomes?.alpineX ?? Math.round(doc.summitX * 0.35);
    const ridgeX = doc.biomes?.ridgeX ?? Math.round(doc.summitX * 0.7);
    const biomeEntries: [BiomeKey, number][] = [
      ['alpineX', alpineX],
      ['ridgeX', ridgeX],
    ];
    for (const [key, bx] of biomeEntries) {
      const vis = this.biomeVisuals[key];
      const groundSp = this.deps.project(bx, sampleSurfaceY(doc.surface, bx));
      const topSp = this.deps.project(bx, sampleSurfaceY(doc.surface, bx) - 240);
      if (groundSp && topSp) {
        const pillY = clamp(topSp.y, 64, rectHeight - 160);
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
        this.deps.projectedBiomes[key] = { x: groundSp.x, pillY: pillY + 8.5 };
      } else {
        vis.group.setAttribute('visibility', 'hidden');
        this.deps.projectedBiomes[key] = null;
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
      const spBase = this.deps.project(m.x, gy);
      const spTop = this.deps.project(m.x, gy - 170);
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
    const startSp = this.deps.project(0, startY);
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
    const summitSp = this.deps.project(doc.summitX, summitY);
    const summitTopSp = this.deps.project(doc.summitX, summitY - 260);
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
      this.deps.layerLinks.appendChild(line);
      this.linkPool.push(line);
    }
  }

  renderLinks(state: GizmoRenderState): void {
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
        const a = this.deps.project(aW.x, aW.y);
        const b = this.deps.project(bW.x, bW.y);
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
        const anchor = this.deps.project(anchorW.x, anchorW.y);
        if (anchor) {
          const cursor = this.deps.clientToLocal(pointerClient.x, pointerClient.y);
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
    this.deps.layerItems.appendChild(group);
    vis = { group, shape, accent, halo, pill, label, lock };
    this.itemVisuals.set(id, vis);
    return vis;
  }

  renderItems(state: GizmoRenderState): void {
    const { doc, tool, selection, hover } = state;
    const aliveIds = new Set<string>();
    const projectedItems = this.deps.projectedItems;
    projectedItems.clear();

    for (const item of doc.items) {
      aliveIds.add(item.id);
      const vis = this.getOrCreateItemVisual(item.id);
      const entry = getCatalogEntry(item.kind);
      const anchorWorld = getEditorItemAnchor(item, doc.surface);
      const anchorSp = this.deps.project(anchorWorld.x, anchorWorld.y);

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

      const { shapeD, fillOpacity, accentD, accentDash, accentStroke } = buildItemPaths(
        item,
        doc.surface,
        color,
        this.deps.project,
      );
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
      const rightEdge = this.deps.project(item.x + halfSpanWorld, anchorWorld.y);
      const halfWpx = Math.max(pillW * 0.5, rightEdge ? Math.abs(rightEdge.x - anchorSp.x) : pillW * 0.5);
      projectedItems.set(item.id, { anchor: anchorSp, halfWpx });
    }

    for (const [id, vis] of this.itemVisuals) {
      if (!aliveIds.has(id)) {
        vis.group.remove();
        this.itemVisuals.delete(id);
      }
    }
  }

  destroy(): void {
    this.itemVisuals.clear();
    this.deps.projectedItems.clear();
    this.linkPool.length = 0;
    this.midgroundPool.length = 0;
  }
}
