import {
  CUSTOM_LIMITS,
  sampleSurfaceY,
  type CustomItem,
  type CustomLevelDoc,
} from '../../sim/custom-level';
import type { Pt } from '../../sim/level';
import { createCatalogItem, getCatalogEntry, getPropKindOption } from '../catalog';
import type { ScreenPt } from '../gizmo-handles';
import {
  getEditorItemAnchor,
  getGhostWarning,
  PHASE_STAGGER_KINDS,
} from '../item-geometry';
import { buildRepeatItems } from '../operations';
import { clamp } from '../utils';
import { buildItemPaths } from './item-paths';
import { snapWorldX, type PreviewVisual, type ProjectFn } from './svg-helpers';
import {
  CREAM,
  DANGER,
  GOLD,
  INK,
  fmt,
  svgEl,
  type GizmoRenderState,
  type GizmoViewport,
} from './types';

export interface PreviewLayerDeps {
  layerGhost: SVGGElement;
  layerGuide: SVGGElement;
  viewport: GizmoViewport;
  project: ProjectFn;
}

export class PreviewLayer {
  private readonly ghostGroup: SVGGElement;
  private readonly ghostGuide: SVGLineElement;
  private readonly ghostShape: SVGPathElement;
  private readonly ghostPill: SVGRectElement;
  private readonly ghostLabel: SVGTextElement;
  private readonly ghostCoord: SVGTextElement;

  private readonly previewVisuals: PreviewVisual[] = [];
  private readonly repeatLine: SVGPathElement;
  private readonly repeatLabel: SVGTextElement;

  constructor(private readonly deps: PreviewLayerDeps) {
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
    deps.layerGhost.appendChild(this.ghostGroup);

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
    deps.layerGuide.append(this.repeatLine, this.repeatLabel);
  }

  hideGhost(): void {
    this.ghostGroup.setAttribute('visibility', 'hidden');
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
      this.deps.layerGhost.appendChild(group);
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
      const anchorSp = this.deps.project(anchorWorld.x, anchorWorld.y);
      if (!anchorSp) {
        pv.group.setAttribute('visibility', 'hidden');
        continue;
      }
      const warning = getGhostWarning(item, doc);
      const color = warning ? DANGER : entry.color;
      const { shapeD } = buildItemPaths(item, doc.surface, color, this.deps.project);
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

  renderGhost(state: GizmoRenderState): void {
    const { doc, tool, placeKind, placePropKind, options, pointerClient, drag } = state;
    this.hidePreviews();
    if ((tool !== 'place' && !options.clipboardPreview) || !pointerClient || drag) {
      this.ghostGroup.setAttribute('visibility', 'hidden');
      return;
    }

    const world = this.deps.viewport.screenToWorld(pointerClient.x, pointerClient.y);
    if (!world || !Number.isFinite(world.x) || !Number.isFinite(world.y)) {
      this.ghostGroup.setAttribute('visibility', 'hidden');
      return;
    }

    const prefab = options.prefab;
    const clip = options.clipboardPreview;
    if (prefab || clip) {
      const targetX = snapWorldX(options, world.x, 40, Math.max(40, doc.summitX - 40));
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
      const firstAnchor = firstWorld ? this.deps.project(firstWorld.x, firstWorld.y) : null;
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

    const clampedX = snapWorldX(options, world.x, 40, Math.max(40, doc.summitX - 40));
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
    const anchorSp = this.deps.project(anchorWorld.x, anchorWorld.y);
    const groundSp = this.deps.project(previewItem.x, groundY);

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

    const { shapeD } = buildItemPaths(previewItem, doc.surface, displayColor, this.deps.project);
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

  renderRepeatPreview(state: GizmoRenderState): void {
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
      const world = this.deps.viewport.screenToWorld(pointerClient.x, pointerClient.y);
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
    const showPhase =
      options.repeat.phaseStaggerMs > 0 && PHASE_STAGGER_KINDS.has(activeKind) && built.items.length > 1;
    this.renderItemPreviews(doc, built.items, showPhase);

    const a = this.deps.project(start.x, start.y);
    const b = this.deps.project(end.x, end.y);
    if (options.repeat.align === 'ground' && built.items.length >= 2) {
      const pts: string[] = [];
      for (const item of built.items) {
        const anchor = getEditorItemAnchor(item, doc.surface);
        const sp = this.deps.project(anchor.x, anchor.y);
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
      const mid = this.deps.project(labelWorldX, labelWorldY) ?? a;
      const topY =
        options.repeat.align === 'ground' ? mid.y - 28 : Math.min(a.y, b?.y ?? a.y) - 24;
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

  destroy(): void {
    this.previewVisuals.length = 0;
  }
}
