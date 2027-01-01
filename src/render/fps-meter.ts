import type * as THREE from 'three';
import './fps-meter.css';

export type OverlayMode = 'off' | 'compact' | 'detailed';
export type QualityBadge = 'low' | 'medium' | 'high';

const QUALITY_LABELS: Record<QualityBadge, string> = {
  low: 'LOW',
  medium: 'MED',
  high: 'HIGH',
};

const HISTORY_SIZE = 48;
const GRAPH_W = 56;
const GRAPH_H = 20;
const GRAPH_MAX_MS = 40;
/** Ignore frame deltas larger than this (e.g. returning from a backgrounded tab). */
const MAX_SAMPLE_MS = 250;

/**
 * In-game performance overlay styled to match the Heaven HR HUD.
 * - Compact: status indicator, FPS, frame time, live frame-time sparkline, and quality badge.
 * - Detailed (or `?fps` in the URL): adds 1% low FPS, worst frame, draw calls, triangles, and GPU geo/tex counts.
 */
export class FpsMeter {
  private readonly el: HTMLDivElement;
  private readonly fpsVal: HTMLSpanElement;
  private readonly msVal: HTMLSpanElement;
  private readonly qualityBadge: HTMLSpanElement;
  private readonly details: HTMLDivElement;
  private readonly low1Val: HTMLElement;
  private readonly worstVal: HTMLElement;
  private readonly drawVal: HTMLElement;
  private readonly gpuVal: HTMLElement;
  private readonly graphCtx: CanvasRenderingContext2D | null;

  private mode: OverlayMode = 'off';
  private readonly history = new Float32Array(HISTORY_SIZE);
  private historyIdx = 0;
  private historyCount = 0;
  private frames = 0;
  private worst = 0;
  private last = performance.now();
  private windowStart = this.last;

  constructor(container: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'perf-hud';
    this.el.setAttribute('aria-hidden', 'true');
    this.el.hidden = true;

    const top = document.createElement('div');
    top.className = 'perf-top';

    const dot = document.createElement('span');
    dot.className = 'perf-dot';

    const fpsWrap = document.createElement('span');
    fpsWrap.className = 'perf-fps';
    this.fpsVal = document.createElement('span');
    this.fpsVal.className = 'perf-fps-val';
    this.fpsVal.textContent = '--';
    const fpsUnit = document.createElement('span');
    fpsUnit.className = 'perf-fps-unit';
    fpsUnit.textContent = 'FPS';
    fpsWrap.append(this.fpsVal, fpsUnit);

    this.msVal = document.createElement('span');
    this.msVal.className = 'perf-ms';
    this.msVal.textContent = '-- ms';

    const canvas = document.createElement('canvas');
    canvas.className = 'perf-graph';
    canvas.width = GRAPH_W;
    canvas.height = GRAPH_H;
    this.graphCtx = canvas.getContext('2d');

    this.qualityBadge = document.createElement('span');
    this.qualityBadge.className = 'perf-quality';
    this.qualityBadge.textContent = 'HIGH';

    top.append(dot, fpsWrap, this.msVal, canvas, this.qualityBadge);

    this.details = document.createElement('div');
    this.details.className = 'perf-details';
    this.details.hidden = true;
    this.low1Val = stat(this.details, '1% low', '--');
    this.worstVal = stat(this.details, 'Worst', '-- ms');
    this.drawVal = stat(this.details, 'Scene', '--');
    this.gpuVal = stat(this.details, 'GPU', '--');

    this.el.append(top, this.details);
    container.appendChild(this.el);
  }

  static wanted() {
    return new URLSearchParams(location.search).has('fps');
  }

  setMode(mode: OverlayMode) {
    if (mode === this.mode) return;
    this.mode = mode;
    this.el.hidden = mode === 'off';
    this.details.hidden = mode !== 'detailed';
    if (mode !== 'off') this.resetClock();
  }

  setQuality(quality: QualityBadge) {
    this.qualityBadge.textContent = QUALITY_LABELS[quality];
  }

  private resetClock() {
    const now = performance.now();
    this.last = now;
    this.windowStart = now;
    this.frames = 0;
    this.worst = 0;
  }

  /** Call once per rendered frame. */
  frame(renderer: THREE.WebGLRenderer) {
    if (this.mode === 'off') return;
    const now = performance.now();
    const dt = now - this.last;
    this.last = now;

    if (dt > 0 && dt < MAX_SAMPLE_MS) {
      this.history[this.historyIdx] = dt;
      this.historyIdx = (this.historyIdx + 1) % HISTORY_SIZE;
      if (this.historyCount < HISTORY_SIZE) this.historyCount++;
      if (dt > this.worst) this.worst = dt;
      this.frames++;
      this.drawGraph();
    }

    const span = now - this.windowStart;
    if (span < 350 || this.frames === 0) return;

    const avgMs = span / this.frames;
    const fps = (this.frames * 1000) / span;
    this.el.dataset.tier = fps >= 55 ? 'good' : fps >= 40 ? 'warn' : 'low';
    this.fpsVal.textContent = `${Math.round(fps)}`;
    this.msVal.textContent = `${avgMs.toFixed(1)} ms`;

    if (this.mode === 'detailed') {
      const low1 = this.computeOnePercentLow();
      const { render, memory } = renderer.info;
      this.low1Val.textContent = `${Math.round(low1)} fps`;
      this.worstVal.textContent = `${this.worst.toFixed(1)} ms`;
      this.drawVal.textContent = `${render.calls}c · ${(render.triangles / 1000).toFixed(0)}k`;
      this.gpuVal.textContent = `${memory.geometries}g · ${memory.textures}t`;
    }

    this.frames = 0;
    this.worst = 0;
    this.windowStart = now;
  }

  private computeOnePercentLow(): number {
    if (this.historyCount === 0) return 0;
    // With 48 recent frames, the slowest ~2 frames approximate the 1%–4% low tail without allocations.
    let slowest = 0;
    for (let i = 0; i < this.historyCount; i++) {
      if (this.history[i] > slowest) slowest = this.history[i];
    }
    return slowest > 0 ? 1000 / slowest : 0;
  }

  private drawGraph() {
    const ctx = this.graphCtx;
    if (!ctx || this.historyCount === 0) return;
    ctx.clearRect(0, 0, GRAPH_W, GRAPH_H);

    // Subtle 60 fps (16.7 ms) reference line.
    const refY = Math.round(GRAPH_H - (16.67 / GRAPH_MAX_MS) * GRAPH_H) + 0.5;
    ctx.strokeStyle = 'rgba(21, 25, 48, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, refY);
    ctx.lineTo(GRAPH_W, refY);
    ctx.stroke();

    const step = GRAPH_W / HISTORY_SIZE;
    const start = (this.historyIdx - this.historyCount + HISTORY_SIZE) % HISTORY_SIZE;
    for (let i = 0; i < this.historyCount; i++) {
      const ms = this.history[(start + i) % HISTORY_SIZE];
      const h = Math.max(2, Math.min(GRAPH_H - 1, (ms / GRAPH_MAX_MS) * (GRAPH_H - 1)));
      const x = (HISTORY_SIZE - this.historyCount + i) * step;
      ctx.fillStyle = ms <= 18.5 ? '#2ca852' : ms <= 28 ? '#e59a16' : '#d64538';
      ctx.fillRect(x, GRAPH_H - h, Math.max(1, step - 0.35), h);
    }
  }

  dispose() {
    this.el.remove();
  }
}

function stat(parent: HTMLElement, label: string, initial: string) {
  const wrap = document.createElement('div');
  wrap.className = 'perf-stat';
  const name = document.createElement('span');
  name.textContent = label;
  const val = document.createElement('b');
  val.textContent = initial;
  wrap.append(name, val);
  parent.appendChild(wrap);
  return val;
}
