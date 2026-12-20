import type * as THREE from 'three';

/**
 * `?fps` in the URL: a tiny readout in the corner with frames per second, the worst frame, draw calls, triangles
 * and what's on the GPU. Geometries and textures should stay flat across restarts; if they climb, something is
 * being made per climb and never disposed.
 */
export class FpsMeter {
  private el: HTMLDivElement;
  private frames = 0;
  private worst = 0;
  private last = performance.now();
  private windowStart = this.last;

  constructor(container: HTMLElement) {
    this.el = document.createElement('div');
    Object.assign(this.el.style, {
      position: 'absolute',
      left: '50%',
      bottom: '52px',
      transform: 'translateX(-50%)',
      padding: '3px 8px',
      borderRadius: '6px',
      background: 'rgba(20, 22, 34, 0.72)',
      color: '#d8ffd0',
      font: '600 11px/1.35 ui-monospace, Menlo, Consolas, monospace',
      whiteSpace: 'pre',
      pointerEvents: 'none',
      zIndex: '40',
    });
    container.appendChild(this.el);
  }

  static wanted() {
    return new URLSearchParams(location.search).has('fps');
  }

  setVisible(visible: boolean) {
    this.el.style.display = visible ? '' : 'none';
  }

  /** Call once per frame, after rendering. */
  frame(renderer: THREE.WebGLRenderer) {
    const now = performance.now();
    this.worst = Math.max(this.worst, now - this.last);
    this.last = now;
    this.frames++;
    const span = now - this.windowStart;
    if (span < 500) return;
    const fps = (this.frames * 1000) / span;
    const { render, memory } = renderer.info;
    this.el.style.color = fps >= 55 ? '#d8ffd0' : fps >= 40 ? '#ffe9a0' : '#ffb0a0';
    this.el.textContent =
      `${fps.toFixed(0)} fps  worst ${this.worst.toFixed(1)} ms  ` +
      `${render.calls} calls  ${(render.triangles / 1000).toFixed(0)}k tris  ` +
      `${memory.geometries} geo  ${memory.textures} tex`;
    this.frames = 0;
    this.worst = 0;
    this.windowStart = now;
  }
}
