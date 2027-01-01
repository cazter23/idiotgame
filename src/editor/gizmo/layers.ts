import type { HandleSpec, ScreenPt } from '../gizmo-handles';
import { GuidesLayer } from './guides-layer';
import { HandlesLayer } from './handles-layer';
import { ItemsLayer } from './items-layer';
import { PreviewLayer } from './preview-layer';
import { createRestrictedHatchDefs } from './svg-helpers';
import { TerrainLayer } from './terrain-layer';
import {
  svgEl,
  type BiomeKey,
  type GizmoRenderState,
  type GizmoViewport,
} from './types';

export class GizmoLayers {
  readonly svg: SVGSVGElement;

  readonly projectedNodes: (ScreenPt | null)[] = [];
  readonly projectedItems = new Map<string, { anchor: ScreenPt; halfWpx: number }>();
  readonly projectedBiomes: Record<BiomeKey, { x: number; pillY: number } | null> = {
    alpineX: null,
    ridgeX: null,
  };
  activeHandles: HandleSpec[] = [];

  private rectLeft = 0;
  private rectTop = 0;
  private rectHeight = 720;

  private readonly terrainLayer: TerrainLayer;
  private readonly itemsLayer: ItemsLayer;
  private readonly handlesLayer: HandlesLayer;
  private readonly previewLayer: PreviewLayer;
  private readonly guidesLayer: GuidesLayer;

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

    this.svg.appendChild(createRestrictedHatchDefs());

    const layerGrid = svgEl('g', { class: 'kga-gizmo-grid', 'pointer-events': 'none' });
    const layerRestricted = svgEl('g', { class: 'kga-gizmo-restricted', 'pointer-events': 'none' });
    const layerTerrain = svgEl('g', { class: 'kga-gizmo-terrain' });
    const layerMarkers = svgEl('g', { class: 'kga-gizmo-markers' });
    const layerLinks = svgEl('g', { class: 'kga-gizmo-links', 'pointer-events': 'none' });
    const layerItems = svgEl('g', { class: 'kga-gizmo-items' });
    const layerSelection = svgEl('g', { class: 'kga-gizmo-selection', 'pointer-events': 'none' });
    const layerHandles = svgEl('g', { class: 'kga-gizmo-handles' });
    const layerGhost = svgEl('g', { class: 'kga-gizmo-ghost', 'pointer-events': 'none' });
    const layerGuide = svgEl('g', { class: 'kga-gizmo-guides', 'pointer-events': 'none' });

    this.svg.append(
      layerGrid,
      layerRestricted,
      layerTerrain,
      layerMarkers,
      layerLinks,
      layerItems,
      layerSelection,
      layerHandles,
      layerGhost,
      layerGuide,
    );

    const getRectHeight = () => this.rectHeight;
    const getRectWidth = () => Math.max(100, this.svg.getBoundingClientRect().width || 1280);

    // Order matters: terrainLayer appends brush preview nodes to layerGuide before previewLayer appends repeat/drag guides.
    this.terrainLayer = new TerrainLayer({
      svg: this.svg,
      layerGrid,
      layerRestricted,
      layerTerrain,
      layerGuide,
      viewport: this.viewport,
      project: this.project,
      getRectHeight,
      projectedNodes: this.projectedNodes,
    });

    this.itemsLayer = new ItemsLayer({
      layerMarkers,
      layerLinks,
      layerItems,
      project: this.project,
      clientToLocal: (cx, cy) => this.clientToLocal(cx, cy),
      getRectHeight,
      projectedItems: this.projectedItems,
      projectedBiomes: this.projectedBiomes,
    });

    this.handlesLayer = new HandlesLayer({
      layerSelection,
      layerHandles,
      project: this.project,
      getRectWidth,
      projectedNodes: this.projectedNodes,
      projectedItems: this.projectedItems,
      activeHandles: this.activeHandles,
    });

    this.previewLayer = new PreviewLayer({
      layerGhost,
      layerGuide,
      viewport: this.viewport,
      project: this.project,
    });

    this.guidesLayer = new GuidesLayer({
      layerGuide,
      project: this.project,
      projectedNodes: this.projectedNodes,
    });

    container.appendChild(this.svg);
  }

  get projectedSummit(): ScreenPt | null {
    return this.itemsLayer.projectedSummit;
  }

  set projectedSummit(value: ScreenPt | null) {
    this.itemsLayer.projectedSummit = value;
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
    this.previewLayer.hideGhost();
  }

  renderFrame(state: GizmoRenderState): void {
    this.refreshRect();
    this.terrainLayer.renderGrid(state);
    this.terrainLayer.renderRestrictedZones(state.doc);
    this.terrainLayer.renderTerrain(state);
    this.itemsLayer.renderMarkers(state);
    this.itemsLayer.renderLinks(state);
    this.itemsLayer.renderItems(state);
    this.handlesLayer.renderSelectionOverlay(state);
    this.handlesLayer.renderHandles(state);
    this.previewLayer.renderGhost(state);
    this.previewLayer.renderRepeatPreview(state);
    this.terrainLayer.renderBrushPreview(state);
    this.guidesLayer.renderDragGuides(state);
  }

  destroy(): void {
    this.svg.remove();
    this.terrainLayer.destroy();
    this.itemsLayer.destroy();
    this.handlesLayer.destroy();
    this.previewLayer.destroy();
  }
}
