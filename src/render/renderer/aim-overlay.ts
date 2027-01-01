import * as THREE from 'three';
import { POWERS } from '../../sim/config';
import type { Gary } from '../../sim/gary';
import { gustStrength, hasGroundColumnPower } from '../../sim/powers';
import type { Sim } from '../../sim/sim';
import { AUDITOR_CRIMSON, COOP_GOLD, COOP_SKY } from '../coop-accent';
import { toLen, toX, toY } from '../coords';
import type { GaryView } from '../gary-view';
import { viewOf } from '../hazards';

export const DANGER_DASH_LEN = 0.34;
export const DANGER_DASH_GAP = 0.2;
export const DANGER_DASH_MAX = 64;

/** What the input layer wants drawn as a preview (gust drag + live cursor reticle). */
export interface AimPreview {
  dragStart: { x: number; y: number } | null;
  dragNow: { x: number; y: number };
  cursorClient: { x: number; y: number } | null;
  /** Optional secondary P2 preview shown during local Co-Op. */
  p2?: {
    dragStart: { x: number; y: number } | null;
    dragNow: { x: number; y: number };
    cursorClient: { x: number; y: number } | null;
  };
  /** True while a local 2P session (Committee of Gods or The Auditor's Shift) is active. */
  coopActive?: boolean;
  /** Optional explicit per-player reticle/drag hex colors (e.g., Guardian Gold vs Auditor Crimson). */
  p1Color?: number;
  p2Color?: number;
}

export interface AimWidget {
  group: THREE.Group;
  ring: THREE.Mesh;
  shaft: THREE.Mesh;
  head: THREE.Mesh;
  meshes: THREE.Mesh[];
}

export interface ReticleWidget {
  group: THREE.Group;
  cursor: THREE.Group;
  guide: THREE.Mesh;
  base: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  softMat: THREE.MeshBasicMaterial;
}

export function createAimWidget(color: number): AimWidget {
  const group = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.96, 1, 48),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.45, depthTest: false }),
  );
  const shaft = new THREE.Mesh(
    new THREE.BoxGeometry(1, 0.14, 0.01),
    new THREE.MeshBasicMaterial({ color, depthTest: false }),
  );
  const head = new THREE.Mesh(
    new THREE.ConeGeometry(0.28, 0.5, 3),
    new THREE.MeshBasicMaterial({ color, depthTest: false }),
  );
  const meshes = [ring, shaft, head];
  group.add(ring, shaft, head);
  group.renderOrder = 20;
  group.children.forEach((c) => (c.renderOrder = 20));
  group.visible = false;
  return { group, ring, shaft, head, meshes };
}

export function createReticleWidget(color: number): ReticleWidget {
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7, depthTest: false });
  const softMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, depthTest: false });
  const cursor = new THREE.Group();
  const rRing = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.28, 24), mat);
  const rTickH = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.045), mat);
  const rTickV = new THREE.Mesh(new THREE.PlaneGeometry(0.045, 0.68), mat);
  cursor.add(rRing, rTickH, rTickV);
  const guide = new THREE.Mesh(new THREE.PlaneGeometry(0.04, 1), softMat);
  // Ground footprint bar matching pillar width so Q/F placement reads directly on the slope.
  const base = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.12), mat);
  group.add(cursor, guide, base);
  group.traverse((o) => (o.renderOrder = 18));
  group.visible = false;
  return { group, cursor, guide, base, mat, softMat };
}

export function createDangerLine(
  outerMat: THREE.MeshBasicMaterial,
  innerMat: THREE.MeshBasicMaterial,
  sharedGeo?: THREE.BufferGeometry,
): {
  group: THREE.Group;
  outer: THREE.InstancedMesh;
  inner: THREE.InstancedMesh;
} {
  const group = new THREE.Group();
  const dashGeo = sharedGeo ?? new THREE.PlaneGeometry(1, 1);
  const outer = new THREE.InstancedMesh(dashGeo, outerMat, DANGER_DASH_MAX);
  const inner = new THREE.InstancedMesh(dashGeo, innerMat, DANGER_DASH_MAX);
  for (const dashes of [outer, inner]) {
    dashes.count = 0;
    dashes.frustumCulled = false;
    dashes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(dashes);
  }
  outer.renderOrder = 15;
  inner.renderOrder = 16;
  group.visible = false;
  return { group, outer, inner };
}

export function resolveRoleColors(
  sim: Sim,
  p: AimPreview,
  roleP1Color: THREE.Color,
  roleP2Color: THREE.Color,
): { p1Hex: number; p2Hex: number; p1: THREE.Color; p2: THREE.Color } {
  const auditorActor = sim.auditorShift?.auditorActor ?? null;
  const friendGuardian = sim.friendMode?.guardianActor ?? null;
  const p1Hex = p.p1Color ?? (auditorActor === 1 ? AUDITOR_CRIMSON : COOP_GOLD);
  const p2Hex =
    p.p2Color ??
    (auditorActor === 2
      ? AUDITOR_CRIMSON
      : auditorActor === 1 || friendGuardian === 2
        ? COOP_GOLD
        : COOP_SKY);
  roleP1Color.setHex(p1Hex);
  roleP2Color.setHex(p2Hex);
  return { p1Hex, p2Hex, p1: roleP1Color, p2: roleP2Color };
}

export function updateAimWidget(
  group: THREE.Group,
  ring: THREE.Mesh,
  shaft: THREE.Mesh,
  head: THREE.Mesh,
  meshes: THREE.Mesh[],
  dragStart: { x: number; y: number } | null,
  dragNow: { x: number; y: number },
  fixedColor: THREE.Color | null,
  aimColor: THREE.Color,
  aimStartColor: THREE.Color,
  aimEndColor: THREE.Color,
): void {
  if (!dragStart) {
    group.visible = false;
    return;
  }
  group.visible = true;
  const sx = toX(dragStart.x);
  const sy = toY(dragStart.y);
  const ex = toX(dragNow.x);
  const ey = toY(dragNow.y);
  group.position.set(sx, sy, 1);
  const ringRadius = toLen(POWERS.gust.radius);
  ring.scale.set(ringRadius, ringRadius, 1);
  const len = Math.hypot(dragNow.x - dragStart.x, dragNow.y - dragStart.y);
  const frac = gustStrength(len) / POWERS.gust.maxStrength;
  const color = fixedColor
    ? aimColor.copy(fixedColor)
    : aimColor.copy(aimStartColor).lerp(aimEndColor, frac);
  for (const m of meshes) (m.material as THREE.MeshBasicMaterial).color.copy(color);
  const dx = ex - sx;
  const dy = ey - sy;
  const l = Math.hypot(dx, dy);
  const ang = Math.atan2(dy, dx);
  shaft.visible = head.visible = l > 0.1;
  shaft.scale.x = Math.max(0.01, l);
  shaft.position.set(dx / 2, dy / 2, 0);
  shaft.rotation.z = ang;
  head.position.set(dx, dy, 0);
  head.rotation.z = ang - Math.PI / 2;
}

export function updateReticleWidget(
  sim: Sim,
  camera: THREE.PerspectiveCamera,
  screenToWorld: (cx: number, cy: number) => { x: number; y: number },
  highContrast: boolean,
  group: THREE.Group,
  cursor: THREE.Group,
  guide: THREE.Mesh,
  base: THREE.Mesh,
  cursorClient: { x: number; y: number } | null,
  allowGroundColumn = true,
): void {
  if (!cursorClient) {
    group.visible = false;
    return;
  }
  camera.updateMatrixWorld();
  const w = screenToWorld(cursorClient.x, cursorClient.y);
  const groundY = sim.terrain.heightAt(w.x);
  const cfg = POWERS.earth;
  const pillarH = Math.min(cfg.maxHeight, Math.max(cfg.minHeight, groundY - w.y));
  const wx = toX(w.x);
  const wy = toY(w.y);
  const gy = toY(groundY);
  const topY = gy + toLen(pillarH);

  group.visible = true;
  cursor.scale.setScalar(highContrast ? 1.4 : 1);
  guide.scale.x = highContrast ? 2.2 : 1;
  base.scale.y = highContrast ? 1.8 : 1;
  cursor.position.set(wx, wy, 1.1);
  const hasGroundColumn = allowGroundColumn && hasGroundColumnPower(sim.loadout);
  base.visible = hasGroundColumn;
  guide.visible = hasGroundColumn;
  if (hasGroundColumn) {
    base.position.set(wx, gy + 0.08, 1.1);
    base.scale.x = toLen(cfg.width);
    const span = Math.max(0.1, topY - gy);
    guide.scale.y = span;
    guide.position.set(wx, gy + span / 2, 1.05);
  }
}

export function updateDangerLineFor(
  showDangerLines: boolean,
  highContrast: boolean,
  dummy: THREE.Object3D,
  line: THREE.Group,
  outer: THREE.InstancedMesh,
  inner: THREE.InstancedMesh,
  g: Gary,
  view: GaryView,
): void {
  const show = showDangerLines && g.alive && !!g.target && (g.state === 'obsess' || g.state === 'notice');
  line.visible = show;
  if (!show || !g.target) return;
  let tx: number;
  let ty: number;
  let tz = 0.9;
  // Usually at what he's going for; a hazard's view can point it somewhere clearer (the chasm's coin).
  const point = viewOf(g.target).dangerPoint?.(g.target);
  if (point) {
    ({ x: tx, y: ty, z: tz } = point);
  } else {
    const p = g.target.lurePoint();
    tx = toX(p.x);
    ty = toY(p.y);
  }
  const start = view.rig.root.position;
  const sx = start.x;
  const sy = start.y + 0.3;
  const sz = 0.9;
  const dx = tx - sx;
  const dy = ty - sy;
  const dz = tz - sz;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 0.001) {
    outer.count = inner.count = 0;
    return;
  }
  const ux = dx / dist;
  const uy = dy / dist;
  const uz = dz / dist;
  const angle = Math.atan2(dy, dx);
  // Keep dashes visible all the way to distant targets within the instance budget.
  const period = Math.max(DANGER_DASH_LEN + DANGER_DASH_GAP, dist / DANGER_DASH_MAX);
  let n = 0;
  for (let d = 0; d < dist && n < DANGER_DASH_MAX; d += period) {
    const len = Math.min(DANGER_DASH_LEN, dist - d);
    if (len < 0.04) break;
    const mid = d + len / 2;
    dummy.position.set(sx + ux * mid, sy + uy * mid, sz + uz * mid);
    dummy.rotation.set(0, 0, angle);
    dummy.scale.set(len, highContrast ? 0.34 : 0.2, 1);
    dummy.updateMatrix();
    outer.setMatrixAt(n, dummy.matrix);
    dummy.scale.set(Math.max(0.02, len - 0.07), highContrast ? 0.18 : 0.1, 1);
    dummy.updateMatrix();
    inner.setMatrixAt(n, dummy.matrix);
    n++;
  }
  outer.count = inner.count = n;
  outer.instanceMatrix.needsUpdate = true;
  inner.instanceMatrix.needsUpdate = true;
}

export interface OverlayUpdateState {
  sim: Sim;
  camera: THREE.PerspectiveCamera;
  gary: GaryView;
  gary2: GaryView | null;
  preview: AimPreview;
  showAimReticle: boolean;
  showDangerLines: boolean;
  highContrast: boolean;
  screenToWorld: (cx: number, cy: number) => { x: number; y: number };
  aim1: AimWidget;
  aim2: AimWidget;
  ret1: ReticleWidget;
  ret2: ReticleWidget;
  dangerLine: THREE.Group;
  dangerDashesOuter: THREE.InstancedMesh;
  dangerDashesInner: THREE.InstancedMesh;
  dangerLine2: THREE.Group | null;
  dangerDashesOuter2: THREE.InstancedMesh | null;
  dangerDashesInner2: THREE.InstancedMesh | null;
  dangerDashDummy: THREE.Object3D;
  aimColor: THREE.Color;
  aimStartColor: THREE.Color;
  aimEndColor: THREE.Color;
  roleP1Color: THREE.Color;
  roleP2Color: THREE.Color;
}

export function updateAllOverlays(s: OverlayUpdateState): void {
  const mp = Boolean(s.preview.coopActive || s.sim.isLocalMp);
  const garyActor = s.sim.friendMode?.garyActor ?? null;
  const colors = mp ? resolveRoleColors(s.sim, s.preview, s.roleP1Color, s.roleP2Color) : null;
  if (garyActor === 1) s.aim1.group.visible = false;
  else {
    updateAimWidget(
      s.aim1.group, s.aim1.ring, s.aim1.shaft, s.aim1.head, s.aim1.meshes,
      s.preview.dragStart, s.preview.dragNow, colors ? colors.p1 : null, s.aimColor, s.aimStartColor, s.aimEndColor,
    );
  }
  if (mp && s.preview.p2 && garyActor !== 2) {
    updateAimWidget(
      s.aim2.group, s.aim2.ring, s.aim2.shaft, s.aim2.head, s.aim2.meshes,
      s.preview.p2.dragStart, s.preview.p2.dragNow, colors ? colors.p2 : s.roleP2Color, s.aimColor, s.aimStartColor, s.aimEndColor,
    );
  } else {
    s.aim2.group.visible = false;
  }

  if (!s.showAimReticle || !s.sim.powers.enabled) {
    s.ret1.group.visible = s.ret2.group.visible = false;
  } else {
    const auditorActor = s.sim.auditorShift?.auditorActor ?? null;
    const p1Color = colors ? colors.p1Hex : 0xfff3a0;
    const p2Color = colors ? colors.p2Hex : 0x5cc8ff;
    s.ret1.mat.color.setHex(p1Color);
    s.ret1.softMat.color.setHex(p1Color);
    s.ret2.mat.color.setHex(p2Color);
    s.ret2.softMat.color.setHex(p2Color);
    if (garyActor === 1) s.ret1.group.visible = false;
    else {
      updateReticleWidget(
        s.sim, s.camera, s.screenToWorld, s.highContrast,
        s.ret1.group, s.ret1.cursor, s.ret1.guide, s.ret1.base,
        mp ? s.preview.cursorClient : s.preview.dragStart ? null : s.preview.cursorClient,
        auditorActor !== 1,
      );
    }
    if (mp && s.preview.p2?.cursorClient && garyActor !== 2) {
      updateReticleWidget(
        s.sim, s.camera, s.screenToWorld, s.highContrast,
        s.ret2.group, s.ret2.cursor, s.ret2.guide, s.ret2.base,
        s.preview.p2.cursorClient,
        auditorActor !== 2,
      );
    } else {
      s.ret2.group.visible = false;
    }
  }

  updateDangerLineFor(
    s.showDangerLines, s.highContrast, s.dangerDashDummy,
    s.dangerLine, s.dangerDashesOuter, s.dangerDashesInner, s.sim.gary, s.gary,
  );
  if (s.dangerLine2 && s.dangerDashesOuter2 && s.dangerDashesInner2 && s.gary2 && s.sim.gary2) {
    updateDangerLineFor(
      s.showDangerLines, s.highContrast, s.dangerDashDummy,
      s.dangerLine2, s.dangerDashesOuter2, s.dangerDashesInner2, s.sim.gary2, s.gary2,
    );
  } else if (s.dangerLine2) {
    s.dangerLine2.visible = false;
  }
}

export function disposeOverlayGroup(group: THREE.Group): void {
  const mats = new Set<THREE.Material>();
  const geos = new Set<THREE.BufferGeometry>();
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      geos.add(obj.geometry);
      const m = obj.material;
      if (Array.isArray(m)) m.forEach((mat) => mats.add(mat));
      else if (m) mats.add(m);
    }
  });
  geos.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
}
