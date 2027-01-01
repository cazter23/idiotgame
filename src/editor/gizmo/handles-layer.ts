import { computeHandles, type HandleSpec, type ScreenPt } from '../gizmo-handles';
import { getSelectedItemIds, getSelectedNodeIndices } from '../selection';
import { clamp } from '../utils';
import type { HandleVisual, ProjectFn } from './svg-helpers';
import { CREAM, GOLD, INK, fmt, svgEl, type GizmoRenderState } from './types';

export interface HandlesLayerDeps {
  layerSelection: SVGGElement;
  layerHandles: SVGGElement;
  project: ProjectFn;
  getRectWidth: () => number;
  projectedNodes: (ScreenPt | null)[];
  projectedItems: Map<string, { anchor: ScreenPt; halfWpx: number }>;
  activeHandles: HandleSpec[];
}

export class HandlesLayer {
  private readonly selectionRect: SVGRectElement;
  private readonly selectionLabelBg: SVGRectElement;
  private readonly selectionLabel: SVGTextElement;
  private readonly marqueeRect: SVGRectElement;
  private readonly handlePool: HandleVisual[] = [];

  constructor(private readonly deps: HandlesLayerDeps) {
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
    deps.layerSelection.append(this.selectionRect, this.selectionLabelBg, this.selectionLabel, this.marqueeRect);
  }

  renderSelectionOverlay(state: GizmoRenderState): void {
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
        const proj = this.deps.projectedItems.get(item.id);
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
        const sp = this.deps.projectedNodes[idx];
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
      const lx = clamp(x + w * 0.5 - labelW * 0.5, 4, Math.max(4, this.deps.getRectWidth() - labelW - 4));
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
      this.deps.layerHandles.appendChild(group);
      this.handlePool.push({ group, shape, label });
    }
  }

  renderHandles(state: GizmoRenderState): void {
    const { doc, tool, selection, hover, drag } = state;
    const activeHandles = this.deps.activeHandles;
    activeHandles.length = 0;

    if (tool === 'select' && selection.kind === 'item') {
      const selectedId = selection.id;
      const selected = doc.items.find((it) => it.id === selectedId);
      if (selected && !selected.locked) {
        activeHandles.push(...computeHandles(selected, doc.surface, this.deps.project));
      }
    }

    this.ensureHandles(activeHandles.length);
    for (let i = 0; i < this.handlePool.length; i++) {
      const hv = this.handlePool[i];
      if (i >= activeHandles.length) {
        hv.group.setAttribute('visibility', 'hidden');
        continue;
      }
      const h = activeHandles[i];
      const isHovered = hover.kind === 'handle' && hover.handle.kind === h.kind;
      const isDragging = drag?.kind === 'handle' && drag.handleKind === h.kind;
      const r = isHovered || isDragging ? 7.5 : 6;

      hv.group.setAttribute('visibility', 'visible');
      hv.group.setAttribute('transform', `translate(${fmt(h.sx)},${fmt(h.sy)})`);

      if (h.shape === 'square') {
        hv.shape.setAttribute(
          'd',
          `M ${fmt(-r)} ${fmt(-r)} L ${fmt(r)} ${fmt(-r)} L ${fmt(r)} ${fmt(r)} L ${fmt(-r)} ${fmt(r)} Z`,
        );
      } else if (h.shape === 'diamond') {
        hv.shape.setAttribute('d', `M 0 ${fmt(-r - 1.5)} L ${fmt(r + 1.5)} 0 L 0 ${fmt(r + 1.5)} L ${fmt(-r - 1.5)} 0 Z`);
      } else {
        hv.shape.setAttribute(
          'd',
          `M ${fmt(-r)} 0 A ${fmt(r)} ${fmt(r)} 0 1 0 ${fmt(r)} 0 A ${fmt(r)} ${fmt(r)} 0 1 0 ${fmt(-r)} 0 Z`,
        );
      }

      hv.shape.setAttribute('fill', isDragging || isHovered ? GOLD : CREAM);
      hv.shape.setAttribute('stroke', INK);

      hv.label.textContent = h.label;
      hv.label.setAttribute('y', '-13');
    }
  }

  destroy(): void {
    this.handlePool.length = 0;
    this.deps.activeHandles.length = 0;
  }
}
