import type { HandleSpec, ScreenPt } from './gizmo-handles';
import { GizmoLayers } from './gizmo/layers';
import type { BiomeKey, GizmoRenderState, GizmoViewport } from './gizmo/types';

export * from './gizmo/types';
export { buildItemPaths } from './gizmo/item-paths';

export class GizmoOverlayRenderer {
  readonly svg: SVGSVGElement;

  private readonly layers: GizmoLayers;

  constructor(container: HTMLElement, viewport: GizmoViewport) {
    this.layers = new GizmoLayers(container, viewport);
    this.svg = this.layers.svg;
  }

  get projectedNodes(): (ScreenPt | null)[] {
    return this.layers.projectedNodes;
  }

  get projectedItems(): Map<string, { anchor: ScreenPt; halfWpx: number }> {
    return this.layers.projectedItems;
  }

  get projectedSummit(): ScreenPt | null {
    return this.layers.projectedSummit;
  }

  set projectedSummit(value: ScreenPt | null) {
    this.layers.projectedSummit = value;
  }

  get projectedBiomes(): Record<BiomeKey, { x: number; pillY: number } | null> {
    return this.layers.projectedBiomes;
  }

  get activeHandles(): HandleSpec[] {
    return this.layers.activeHandles;
  }

  set activeHandles(value: HandleSpec[]) {
    this.layers.activeHandles = value;
  }

  refreshRect(): void {
    this.layers.refreshRect();
  }

  project = (wx: number, wy: number): ScreenPt | null => this.layers.project(wx, wy);

  clientToLocal(clientX: number, clientY: number): ScreenPt {
    return this.layers.clientToLocal(clientX, clientY);
  }

  hideGhost(): void {
    this.layers.hideGhost();
  }

  renderFrame(state: GizmoRenderState): void {
    this.layers.renderFrame(state);
  }

  destroy(): void {
    this.layers.destroy();
  }
}
