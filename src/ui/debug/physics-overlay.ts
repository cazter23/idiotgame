import Matter from 'matter-js';
import type { Renderer } from '../../render/renderer';
import { BEAR, GARY, GOAT, SYNERGY, WIND } from '../../sim/config';
import { Bear, Beehive, Goat, Pond } from '../../sim/hazards';
import type { Sim } from '../../sim/sim';
import { HAZARD_COLORS } from './snapshot';

export class DebugPhysicsOverlay {
  readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;

  constructor(private readonly container: HTMLElement) {
    const canvas = document.createElement('canvas');
    canvas.className = 'debug-overlay';
    container.appendChild(canvas);
    const hud = typeof container.querySelector === 'function' ? container.querySelector('.hud') : null;
    if (hud && hud.parentNode === container) container.insertBefore(canvas, hud);
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }

  setVisible(visible: boolean): void {
    const next = visible ? '' : 'none';
    if (this.canvas.style.display !== next) this.canvas.style.display = next;
  }

  draw(sim: Sim, renderer: Renderer): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const rect = this.container.getBoundingClientRect();
    const dpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
    const cssW = Math.max(1, Math.round(rect.width));
    const cssH = Math.max(1, Math.round(rect.height));
    const pixelW = Math.round(cssW * dpr);
    const pixelH = Math.round(cssH * dpr);
    if (this.canvas.width !== pixelW || this.canvas.height !== pixelH) {
      this.canvas.width = pixelW;
      this.canvas.height = pixelH;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    const project = (x: number, y: number) => {
      const p = renderer.worldToScreen(x, y);
      return { x: p.x - rect.left, y: p.y - rect.top };
    };

    const outline = (body: Matter.Body, color: string, dashed = false) => {
      const verts = body.vertices;
      if (!verts?.length) return;
      ctx.beginPath();
      for (let i = 0; i < verts.length; i++) {
        const p = project(verts[i].x, verts[i].y);
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.closePath();
      ctx.setLineDash(dashed ? [3, 3] : []);
      ctx.strokeStyle = 'rgba(21, 25, 48, 0.55)';
      ctx.lineWidth = 3.2;
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.7;
      ctx.stroke();
    };

    const circle = (wx: number, wy: number, wr: number, color: string, dash: number[] = [4, 4], width = 1.25) => {
      if (!(wr > 0)) return;
      const c = project(wx, wy);
      const edge = project(wx + wr, wy);
      const r = Math.hypot(edge.x - c.x, edge.y - c.y);
      if (!(r > 0.5)) return;
      ctx.beginPath();
      ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.setLineDash(dash);
      ctx.stroke();
    };

    const segment = (pts: { x: number; y: number }[], color: string, dash: number[] = [], width = 1.5) => {
      if (pts.length < 2) return;
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        if (i === 0) ctx.moveTo(pts[i].x, pts[i].y);
        else ctx.lineTo(pts[i].x, pts[i].y);
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.setLineDash(dash);
      ctx.stroke();
    };

    const pillTag = (text: string, x: number, y: number, color: string, align: 'left' | 'center' = 'left') => {
      ctx.font = '700 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      const padX = 5;
      const h = 16;
      const w = ctx.measureText(text).width + padX * 2;
      const bx = align === 'center' ? x - w / 2 : x;
      const by = y - h + 3;
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(21, 25, 48, 0.84)';
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') ctx.roundRect(bx, by, w, h, 4);
      else ctx.rect(bx, by, w, h);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.textAlign = 'left';
      ctx.fillText(text, bx + padX, y - 1);
    };

    const label = (text: string, wx: number, wy: number, color: string) => {
      const p = project(wx, wy);
      pillTag(text, p.x + 6, p.y - 6, color, 'left');
    };

    // Zone bands: ice (cyan) and wind (violet with phase + arrow).
    const bracket = (x1: number, x2: number, color: string, text: string, fillAlpha: number) => {
      const left = Math.min(x1, x2);
      const right = Math.max(x1, x2);
      if (right - left < 4) return;
      const y = 76;
      ctx.fillStyle = color;
      ctx.globalAlpha = fillAlpha;
      ctx.fillRect(left, y, right - left, 8);
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.moveTo(left, y + 8);
      ctx.lineTo(left, y);
      ctx.lineTo(right, y);
      ctx.lineTo(right, y + 8);
      ctx.strokeStyle = 'rgba(21, 25, 48, 0.65)';
      ctx.lineWidth = 3;
      ctx.setLineDash([]);
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      pillTag(text, (left + right) / 2, y - 4, color, 'center');
    };

    for (const zone of sim.level.iceZones ?? []) {
      const a = project(zone.x1, sim.terrain.heightAt(zone.x1));
      const b = project(zone.x2, sim.terrain.heightAt(zone.x2));
      bracket(a.x, b.x, '#56e6ff', 'ICE', 0.08);
    }
    for (const zone of sim.level.windZones ?? []) {
      const dir = zone.dir ?? sim.wind.dir;
      const a = project(zone.x1, sim.terrain.heightAt(zone.x1));
      const b = project(zone.x2, sim.terrain.heightAt(zone.x2));
      const arrow = dir > 0 ? '→' : '←';
      const phase = sim.wind.phase === 'calm' ? 'calm' : sim.wind.phase;
      const shelter = sim.wind.sheltered ? ' · SHELTER' : '';
      bracket(a.x, b.x, '#c39cff', `WIND ${phase} ${arrow}${shelter}`, 0.06);
    }

    // Matter.js dynamic bodies + ragdoll parts.
    const ragdollBodies = new Set<Matter.Body>(sim.ragdoll?.bodies ?? []);
    for (const body of Matter.Composite.allBodies(sim.world)) {
      if (body.isStatic) continue;
      let color = '#a6ff8f';
      if (body === sim.gary.body || body.label === 'gary') color = '#7ef9ff';
      else if (ragdollBodies.has(body)) color = '#ff7a7a';
      else if (body.label === 'bear') color = HAZARD_COLORS.bear;
      else if (body.label === 'goat') color = HAZARD_COLORS.goat;
      else if (body.label === 'boulder' || body.label === 'godBoulder') color = HAZARD_COLORS.boulder;
      else if (body.label === 'souvenir') color = 'rgba(255,255,255,0.35)';
      outline(body, color);
    }

    // Earth pillars + electrified zap radius.
    for (const pillar of sim.powers.pillars) {
      const electrified = pillar.electrifiedUntil !== undefined && sim.now < pillar.electrifiedUntil;
      const color = electrified ? '#22e6ff' : pillar.phase === 'rise' ? '#ffd84a' : '#d7d9e8';
      outline(pillar.body, color, pillar.phase === 'windup' || pillar.phase === 'sink');
      if (electrified) {
        circle(pillar.x, pillar.baseY - pillar.h / 2, SYNERGY.pillarZapRadius, '#22e6ff', [2, 5], 1.5);
        label('ZAP', pillar.x, pillar.baseY - pillar.h, '#22e6ff');
      }
    }

    // Alpine windbreak range behind pillars inside wind zones.
    for (const zone of sim.level.windZones ?? []) {
      const dir = zone.dir ?? -1;
      for (const pillar of sim.powers.pillars) {
        if (pillar.phase === 'windup' || pillar.h <= 0) continue;
        if (pillar.x < zone.x1 || pillar.x > zone.x2) continue;
        const y = pillar.baseY - pillar.h / 2;
        const a = project(pillar.x, y);
        const b = project(pillar.x + dir * WIND.windbreakRange, y);
        segment([a, b], '#c39cff', [2, 5], 1.1);
      }
    }

    // Hazard lure radii and special ranges.
    for (const hazard of sim.hazards) {
      if (hazard.removed) continue;
      const color = HAZARD_COLORS[hazard.kind] ?? '#ffffff';
      const lp = hazard.lurePoint();
      ctx.globalAlpha = hazard.passed ? 0.2 : 0.5;
      circle(lp.x, lp.y, hazard.lureRadius, color, [5, 5], 1.1);
      ctx.globalAlpha = 1;

      if (hazard instanceof Bear) {
        circle(hazard.x, hazard.body.position.y, BEAR.shockRadius, '#ffb25c', [2, 4], 1.1);
      } else if (hazard instanceof Goat) {
        circle(hazard.x, hazard.body.position.y, GOAT.shockRadius, '#d6a4ff', [2, 4], 1.1);
      } else if (hazard instanceof Beehive) {
        const groundY = sim.terrain.heightAt(hazard.def.x);
        circle(hazard.def.x, groundY, SYNERGY.hiveSabotageRadius, '#ffd84a', [3, 5], 1.2);
        label('SABOTAGE', hazard.def.x, groundY, '#ffd84a');
      } else if (hazard instanceof Pond) {
        const def = hazard.def;
        const range = SYNERGY.splashChainRange;
        const y = def.surfaceY;
        const l = project(def.x1 - range, y);
        const r = project(def.x2 + range, y);
        segment([l, r], '#6fe4ff', [3, 5], 1.2);
        segment([{ x: l.x, y: l.y - 5 }, { x: l.x, y: l.y + 5 }], '#6fe4ff', [], 1.2);
        segment([{ x: r.x, y: r.y - 5 }, { x: r.x, y: r.y + 5 }], '#6fe4ff', [], 1.2);
        label('SPLASH', (def.x1 + def.x2) / 2, y, '#6fe4ff');
      }
    }

    // Gary's velocity arrow, danger windows and impact warning.
    const g = sim.gary;
    const center = project(g.x, g.y);
    const ringEdge = project(g.x + GARY.radius, g.y);
    const garyR = Math.hypot(ringEdge.x - center.x, ringEdge.y - center.y);
    if (sim.now < g.ignoreImpactUntil || sim.now < g.featherReadyUntil) {
      ctx.beginPath();
      ctx.arc(center.x, center.y, garyR + 5, 0, Math.PI * 2);
      ctx.strokeStyle = '#7dff8a';
      ctx.lineWidth = 2;
      ctx.setLineDash([]);
      ctx.stroke();
      if (sim.now < g.featherReadyUntil) label('FEATHER', g.x, g.y - GARY.radius, '#7dff8a');
    }
    const v = g.body.velocity;
    if (Math.hypot(v.x, v.y) > 0.05) {
      const tip = project(g.x + v.x * 14, g.y + v.y * 14);
      segment([center, tip], '#7ef9ff', [], 2);
      const angle = Math.atan2(tip.y - center.y, tip.x - center.x);
      const head = 6;
      ctx.beginPath();
      ctx.moveTo(tip.x, tip.y);
      ctx.lineTo(tip.x - Math.cos(angle - 0.5) * head, tip.y - Math.sin(angle - 0.5) * head);
      ctx.moveTo(tip.x, tip.y);
      ctx.lineTo(tip.x - Math.cos(angle + 0.5) * head, tip.y - Math.sin(angle + 0.5) * head);
      ctx.strokeStyle = '#7ef9ff';
      ctx.lineWidth = 2;
      ctx.setLineDash([]);
      ctx.stroke();
    }
    const impact = g.impactSinceLastTick();
    if (impact > GARY.lethalImpact * 0.7) {
      pillTag(`! IMP ${impact.toFixed(1)}`, center.x + 14, center.y - 22, '#ff6b6b', 'left');
    }
    ctx.setLineDash([]);
  }

  destroy(): void {
    this.canvas.remove();
  }
}
