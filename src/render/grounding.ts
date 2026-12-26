import * as THREE from 'three';
import type { Sim } from '../sim/sim';
import { toX, toY } from './coords';
import { part } from './materials';

const COL_SHAFT_GEO = new THREE.CylinderGeometry(0.28, 0.36, 1, 8);
const COL_CAP_GEO = new THREE.BoxGeometry(0.86, 0.22, 0.86);
const COL_BASE_GEO = new THREE.BoxGeometry(0.96, 0.26, 0.96);
const OBELISK_GEO = new THREE.CylinderGeometry(0.18, 0.34, 1, 4);
const POST_GEO = new THREE.BoxGeometry(0.24, 1, 0.24);
const LINTEL_GEO = new THREE.BoxGeometry(1, 0.44, 0.72);
const BASALT_PIER_GEO = new THREE.CylinderGeometry(0.34, 0.46, 1, 6);

const _groundBox = new THREE.Box3();
const _groundSize = new THREE.Vector3();

/** Topmost walkable terrain surface Y (px, y-down) at simX, avoiding chasm floor drops at chasm lips. */
export function solidSurfaceY(sim: Sim, simX: number): number {
  const surface = sim.level.surface;
  let best = Infinity;
  for (let i = 0; i < surface.length - 1; i++) {
    const a = surface[i];
    const b = surface[i + 1];
    if (a.x === b.x) continue;
    const lo = Math.min(a.x, b.x);
    const hi = Math.max(a.x, b.x);
    if (simX < lo || simX > hi) continue;
    const t = (simX - a.x) / (b.x - a.x);
    best = Math.min(best, a.y + t * (b.y - a.y));
  }
  return Number.isFinite(best) ? best : sim.terrain.heightAt(simX);
}

/**
 * Compute world Y for an un-tilted flat-bottomed prop at `simX`, sinking it by `halfWidth * |tan(slope)|`
 * (plus `extraBurial`) so its downhill edge stays firmly seated into steep slopes instead of floating.
 */
export function slopeSinkY(
  sim: Sim,
  simX: number,
  halfWidthUnits: number,
  extraBurial = 0.06,
  maxSink = 1.4,
): number {
  const baseY = toY(solidSurfaceY(sim, simX));
  const slope = Math.abs(Math.tan(sim.slopeAt(simX)));
  const sink = Math.min(maxSink, halfWidthUnits * Math.min(slope, 1.0) + extraBurial);
  return baseY - sink;
}

/** Plant an arbitrary Object3D at `(simX, z)` using its measured horizontal half-width (capped to `maxHalfW`). */
export function plantPropOnSlope(
  obj: THREE.Object3D,
  sim: Sim,
  simX: number,
  z: number,
  extraBurial = 0.06,
  maxHalfW = 1.6,
): void {
  obj.updateMatrixWorld(true);
  const hw = Math.min(maxHalfW, _groundBox.setFromObject(obj).getSize(_groundSize).x * 0.5);
  obj.position.set(toX(simX), slopeSinkY(sim, simX, hw, extraBurial), z);
}

/**
 * Find the highest solid support Y (world units, y-up) beneath `(simX, topWorldY)`: checks both terrain
 * and any elevated static platform directly underneath so columns terminate cleanly on a platform deck
 * rather than piercing through it unnecessarily.
 */
function supportFloorY(sim: Sim, simX: number, topWorldY: number): number {
  let floorY = toY(sim.terrain.heightAt(simX) + 50);
  for (const p of sim.level.platforms ?? []) {
    if (simX >= p.x1 - 8 && simX <= p.x2 + 8) {
      const py = toY(p.y + 8);
      if (py < topWorldY - 0.3 && py > floorY) floorY = py;
    }
  }
  return floorY;
}

export type SupportStyle = 'sandstone' | 'obelisk' | 'timber' | 'basalt' | 'alpine';

/**
 * Build a biome-matched grounded column/obelisk extending straight from `topWorldY` down into terrain
 * (or an underlying platform) at depth `z`, so elevated hazards never float in mid-air.
 */
export function buildSupportColumn(
  sim: Sim,
  simX: number,
  topWorldY: number,
  z: number,
  style: SupportStyle,
): THREE.Group {
  const g = new THREE.Group();
  const wx = toX(simX);
  const floorY = supportFloorY(sim, simX, topWorldY);
  const h = Math.max(0.9, topWorldY - floorY);
  const midY = floorY + h * 0.5;

  if (style === 'sandstone') {
    const shaft = part(COL_SHAFT_GEO, 0xc98b52, { outline: 0.018, castShadow: true });
    shaft.scale.set(1, h, 1);
    shaft.position.set(wx, midY, z);
    const cap = part(COL_CAP_GEO, 0x9b6232, { outline: 0.014, castShadow: false });
    cap.position.set(wx, topWorldY - 0.11, z);
    const base = part(COL_BASE_GEO, 0x9b6232, { outline: 0.014, castShadow: false });
    const terrainTopY = toY(sim.terrain.heightAt(simX));
    // Seat plinth on the supporting platform deck if terminated above terrain, otherwise on terrain.
    const plinthY = floorY > terrainTopY ? floorY + 0.2 : terrainTopY - 0.12;
    base.position.set(wx, plinthY, z);
    g.add(shaft, cap, base);
  } else if (style === 'obelisk') {
    const shaft = part(OBELISK_GEO, 0xd4965b, { outline: 0.018, castShadow: true });
    shaft.scale.set(1, h, 1);
    shaft.rotation.y = Math.PI / 4;
    shaft.position.set(wx, midY, z);
    const cap = part(COL_CAP_GEO, 0xe8b84b, { outline: 0.014, castShadow: false });
    cap.scale.set(0.82, 0.85, 0.82);
    cap.position.set(wx, topWorldY - 0.09, z);
    g.add(shaft, cap);
  } else if (style === 'basalt') {
    const shaft = part(BASALT_PIER_GEO, 0x3b333d, { outline: 0.018, castShadow: true });
    shaft.scale.set(1, h, 1);
    shaft.position.set(wx, midY, z);
    g.add(shaft);
  } else {
    const colColor = style === 'alpine' ? 0x3a4a5e : 0x6b4528;
    const shaft = part(POST_GEO, colColor, { outline: 0.016, castShadow: true });
    shaft.scale.set(1, h, 1);
    shaft.position.set(wx, midY, z);
    g.add(shaft);
  }
  return g;
}

/**
 * Build a sandstone temple portal arch (twin columns grounded into terrain + overhead lintel beam)
 * framing suspended mechanisms like Sun-Dial Pendulums.
 */
export function buildTempleArch(
  sim: Sim,
  pivotSimX: number,
  pivotSimY: number,
  halfSpanUnits: number,
  z = -1.12,
): THREE.Group {
  const g = new THREE.Group();
  const topY = toY(pivotSimY) + 0.36;
  const spanPx = halfSpanUnits * 40;
  g.add(buildSupportColumn(sim, pivotSimX - spanPx, topY, z, 'sandstone'));
  g.add(buildSupportColumn(sim, pivotSimX + spanPx, topY, z, 'sandstone'));

  const lintel = part(LINTEL_GEO, 0xc2834b, { outline: 0.02, castShadow: true });
  lintel.scale.set(halfSpanUnits * 2 + 1.15, 1, 1);
  lintel.position.set(toX(pivotSimX), topY + 0.14, z);
  g.add(lintel);

  const trim = part(LINTEL_GEO, 0xe8b84b, { outline: 0.012, castShadow: false });
  trim.scale.set(halfSpanUnits * 2 + 0.85, 0.34, 1.08);
  trim.position.set(toX(pivotSimX), topY + 0.34, z);
  g.add(trim);
  return g;
}
