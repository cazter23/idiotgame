import type { Pt } from '../../sim/level';
import type { ScreenPt } from '../gizmo-handles';
import { getEditorItemAnchor } from '../item-geometry';
import type { ProjectFn } from './svg-helpers';
import { CREAM, GOLD, INK, TEAL, fmt, svgEl, type GizmoRenderState } from './types';

export interface GuidesLayerDeps {
  layerGuide: SVGGElement;
  project: ProjectFn;
  projectedNodes: (ScreenPt | null)[];
}

export class GuidesLayer {
  private readonly dynamicGuides: SVGGElement;
  private guideSignature = '';

  constructor(private readonly deps: GuidesLayerDeps) {
    this.dynamicGuides = svgEl('g', { class: 'kga-gizmo-dynamic-guides' });
    deps.layerGuide.appendChild(this.dynamicGuides);
  }

  renderDragGuides(state: GizmoRenderState): void {
    const { doc, drag } = state;
    if (!drag || (drag.kind !== 'item' && drag.kind !== 'node')) {
      if (this.guideSignature !== '') {
        this.dynamicGuides.replaceChildren();
        this.guideSignature = '';
      }
      return;
    }

    const parts: {
      kind: 'line' | 'text';
      x1?: number;
      y1?: number;
      x2?: number;
      y2?: number;
      x?: number;
      y?: number;
      text?: string;
      color?: string;
    }[] = [];

    if (drag.kind === 'item') {
      const wanted = new Set(drag.items.map((d) => d.id));
      const current = doc.items.filter((it) => wanted.has(it.id));
      const primary = drag.items.find((d) => d.id === drag.primaryId) ?? drag.items[0];
      const curPrimary = doc.items.find((it) => it.id === primary?.id);
      if (primary && curPrimary) {
        const originWorld = primary.anchor;
        const nowWorld = getEditorItemAnchor(curPrimary, doc.surface);
        const a = this.deps.project(originWorld.x, originWorld.y);
        const b = this.deps.project(nowWorld.x, nowWorld.y);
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
          const a = this.deps.project(wa.x, wa.y);
          const b = this.deps.project(wb.x, wb.y);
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
        const a = this.deps.project(primaryOrigin.x, primaryOrigin.y);
        const b = this.deps.project(primaryNow.x, primaryNow.y);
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
          .map((idx) => ({ idx, p: doc.surface[idx], sp: this.deps.projectedNodes[idx] }))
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

    const sig = JSON.stringify(
      parts.map((p) => ({
        ...p,
        x: p.x !== undefined ? Math.round(p.x) : undefined,
        y: p.y !== undefined ? Math.round(p.y) : undefined,
        x1: p.x1 !== undefined ? Math.round(p.x1) : undefined,
        x2: p.x2 !== undefined ? Math.round(p.x2) : undefined,
        y1: p.y1 !== undefined ? Math.round(p.y1) : undefined,
        y2: p.y2 !== undefined ? Math.round(p.y2) : undefined,
      })),
    );
    if (sig === this.guideSignature) return;
    this.guideSignature = sig;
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
}
