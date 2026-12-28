import * as THREE from 'three';
import type { NimbusSkinId, PowerFxId } from '../sim/citations';
import { POWERS } from '../sim/config';
import type { NimbusPad } from '../sim/powers';
import { toLen, toX, toY } from './coords';
import { animatePowerModel, buildNimbusSkinModel, type NimbusSkinMatEntry } from './models/power-cosmetics';
import { COOP_RING_GEO, coopAccentHex, makeCoopMaterial } from './coop-accent';

/** Fade/pulse warning starts this long before an active Nimbus Cloud dissolves. */
const FADE_WARN_MS = 800;
/** Elastic squash-and-stretch duration after a bounce. */
const SQUASH_MS = 380;

// Shared module-level geometries & materials (zero per-cast GPU geometry leaks).
const BOLT_GEO = new THREE.BoxGeometry(0.05, 0.34, 0.04);
const BOLT_MAT_CYAN = new THREE.MeshBasicMaterial({ color: 0x8ff6ff, transparent: true, opacity: 0.9 });
const BOLT_MAT_GOLD = new THREE.MeshBasicMaterial({ color: 0xffe870, transparent: true, opacity: 0.9 });
const BOLT_MATS = [BOLT_MAT_CYAN, BOLT_MAT_GOLD] as const;

interface NimbusParts {
  root: THREE.Group;
  body: THREE.Group;
  halo: THREE.Object3D | null;
  bolts: THREE.Group;
  mats: NimbusSkinMatEntry[];
  skinId: NimbusSkinId;
  coopRing: THREE.Mesh;
  coopRingMat: THREE.MeshBasicMaterial;
}

/**
 * Stylized springy Nimbus Cloud cushion with mix-and-match 3D skins, elastic squash-and-stretch on
 * bounce, gentle fade pulse in its final 0.8 s, and electric arcs when charged by a storm cloud.
 */
export class NimbusView {
  private pads = new Map<number, NimbusParts>();
  private live = new Set<number>();
  private powerFxId: PowerFxId = 'classic';
  private nimbusSkin: NimbusSkinId = 'classic';

  constructor(private parent: THREE.Object3D) {}

  setPowerFxTheme(id: PowerFxId) {
    if (this.powerFxId === id) return;
    this.powerFxId = id;
    for (const v of this.pads.values()) {
      if (v.skinId === 'classic') this.populate(v, 'classic');
    }
  }

  setNimbusSkin(id: NimbusSkinId) {
    if (this.nimbusSkin === id) return;
    this.nimbusSkin = id;
    for (const v of this.pads.values()) this.populate(v, id);
  }

  private populate(v: NimbusParts, skinId: NimbusSkinId) {
    for (const entry of v.mats) entry.mat.dispose();
    v.body.clear();
    v.skinId = skinId;

    const build = buildNimbusSkinModel(skinId, this.powerFxId);
    v.mats = build.mats;
    v.halo = build.halo;
    v.body.add(build.group);

    const bolts = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const bolt = new THREE.Mesh(BOLT_GEO, BOLT_MATS[i % BOLT_MATS.length]);
      bolt.castShadow = false;
      bolt.receiveShadow = false;
      bolts.add(bolt);
    }
    bolts.visible = false;
    v.bolts = bolts;
    v.body.add(bolts);
  }

  update(nimbuses: readonly NimbusPad[], now: number, t: number, reduced = false, coopActive = false) {
    const live = this.live;
    live.clear();
    const cfg = POWERS.nimbus;

    for (const pad of nimbuses) {
      live.add(pad.id);
      let v = this.pads.get(pad.id);
      if (!v) {
        const root = new THREE.Group();
        const body = new THREE.Group();
        const coopRingMat = makeCoopMaterial();
        const coopRing = new THREE.Mesh(COOP_RING_GEO, coopRingMat);
        coopRing.name = 'coopNimbusRing';
        coopRing.rotation.x = -Math.PI / 2;
        coopRing.position.y = -0.16;
        coopRing.renderOrder = 17;
        coopRing.visible = false;
        root.add(body, coopRing);
        v = {
          root,
          body,
          halo: null,
          bolts: new THREE.Group(),
          mats: [],
          skinId: this.nimbusSkin,
          coopRing,
          coopRingMat,
        };
        this.populate(v, this.nimbusSkin);
        this.pads.set(pad.id, v);
        this.parent.add(root);
      }

      animatePowerModel(v.body.children[0], reduced ? 0 : t);
      const elapsed = now - pad.phaseAt;
      const widthScale = toLen(pad.width) / 2.1;
      const bob = Math.sin(t * 3.8 + pad.id * 1.4) * 0.055;
      v.root.position.set(toX(pad.x), toY(pad.y) + bob, 0);
      v.coopRing.visible = coopActive && pad.actor !== undefined;
      if (v.coopRing.visible) {
        v.coopRingMat.color.setHex(coopAccentHex(pad.actor));
        v.coopRing.scale.setScalar(Math.max(0.4, toLen(pad.width) * 0.62));
      }

      // Base scale & opacity across windup -> active -> dissolve.
      let sx = widthScale;
      let sy = 1;
      let sz = 1;
      let opacity = 1;

      if (pad.phase === 'windup') {
        const u = THREE.MathUtils.clamp(elapsed / Math.max(1, cfg.windupMs), 0, 1);
        const pop = 0.35 + 0.65 * (1 - (1 - u) * (1 - u));
        sx *= pop;
        sy *= pop * 0.85;
        sz *= pop;
        opacity = 0.55 + 0.45 * u;
      } else if (pad.phase === 'dissolve') {
        const u = THREE.MathUtils.clamp(elapsed / Math.max(1, cfg.dissolveMs), 0, 1);
        const shrink = 1 - u * 0.45;
        sx *= shrink;
        sy *= shrink;
        sz *= shrink;
        opacity = 1 - u;
      } else {
        const remaining =
          pad.electrifiedUntil !== undefined ? Math.max(0, pad.electrifiedUntil - now) : Math.max(0, cfg.holdMs - elapsed);
        if (remaining <= FADE_WARN_MS) {
          const frac = 1 - remaining / FADE_WARN_MS;
          const pulse = 0.5 + 0.5 * Math.sin(t * (14 + frac * 16) + pad.id);
          opacity = THREE.MathUtils.lerp(1, 0.42, frac * (0.55 + 0.45 * pulse));
          sx *= 1 + 0.04 * frac * pulse;
        }
      }

      // Elastic squash-and-stretch on bounce: squashes flat (1.38, 0.55, 1.25) and rebounds smoothly.
      const bounceAge = now - pad.lastBounceAt;
      if (bounceAge >= 0 && bounceAge < SQUASH_MS) {
        const u = bounceAge / SQUASH_MS;
        const env = Math.exp(-u * 4.8) * Math.cos(u * Math.PI * 2.5);
        sx *= 1 + 0.38 * env;
        sy *= Math.max(0.45, 1 - 0.45 * env);
        sz *= 1 + 0.25 * env;
      }

      v.body.scale.set(sx, sy, sz);
      if (v.halo) v.halo.rotation.z = t * 1.4 + pad.id;

      const electrified = pad.electrifiedUntil !== undefined && now < pad.electrifiedUntil;
      if (electrified) {
        const pulse = 0.5 + 0.5 * Math.sin(t * 28 + pad.id);
        for (const entry of v.mats) {
          entry.mat.emissive.setRGB(
            Math.min(1, entry.baseEmissive.r + 0.24 + 0.25 * pulse),
            Math.min(1, entry.baseEmissive.g + 0.56 + 0.3 * pulse),
            Math.min(1, entry.baseEmissive.b + 0.72 + 0.25 * pulse),
          );
        }
        v.bolts.visible = true;
        v.bolts.children.forEach((b, i) => {
          const a = t * 8 + (i * Math.PI) / 2;
          b.position.set(Math.cos(a) * 0.92, Math.sin(a * 1.6) * 0.22 + 0.08, Math.sin(a) * 0.42);
          b.rotation.set(Math.sin(t * 18 + i), 0, Math.cos(t * 22 + i) * 0.8);
          b.scale.setScalar(0.8 + 0.35 * Math.sin(t * 32 + i * 2));
        });
      } else {
        for (const entry of v.mats) entry.mat.emissive.copy(entry.baseEmissive);
        v.bolts.visible = false;
      }

      for (const entry of v.mats) entry.mat.opacity = opacity * entry.baseOpacity;
    }

    for (const [id, v] of this.pads) {
      if (!live.has(id)) {
        this.disposePad(v);
        this.pads.delete(id);
      }
    }
  }

  private disposePad(v: NimbusParts) {
    for (const entry of v.mats) entry.mat.dispose();
    v.coopRingMat.dispose();
    this.parent.remove(v.root);
  }

  clear() {
    for (const v of this.pads.values()) this.disposePad(v);
    this.pads.clear();
  }
}
