import * as THREE from 'three';
import type { PowerFxId } from '../sim/citations';
import { POWERS } from '../sim/config';
import type { NimbusPad } from '../sim/powers';
import { toLen, toX, toY } from './coords';
import { part, toon } from './materials';
import { getPowerFxRecipe } from './power-fx-themes';

/** Fade/pulse warning starts this long before an active Nimbus Cloud dissolves. */
const FADE_WARN_MS = 800;
/** Elastic squash-and-stretch duration after a bounce. */
const SQUASH_MS = 380;

// Shared module-level geometries & materials (zero per-cast GPU geometry leaks).
const LOBE_MAIN = new THREE.SphereGeometry(0.46, 14, 10);
const LOBE_SIDE = new THREE.SphereGeometry(0.34, 12, 9);
const UNDERSIDE_GEO = new THREE.SphereGeometry(0.42, 12, 8);
const HALO_GEO = new THREE.TorusGeometry(0.86, 0.055, 8, 28);
const BOLT_GEO = new THREE.BoxGeometry(0.05, 0.34, 0.04);

const CLOUD_MAT_BASE = toon(0xfffbf0, { emissive: 0x26241c });
const UNDERSIDE_MAT_BASE = toon(0xdbe8f5, { emissive: 0x16202e });
const HALO_MAT_BASE = toon(0xffd966, { emissive: 0xd99b1a });
const BOLT_MAT_CYAN = new THREE.MeshBasicMaterial({ color: 0x8ff6ff, transparent: true, opacity: 0.9 });
const BOLT_MAT_GOLD = new THREE.MeshBasicMaterial({ color: 0xffe870, transparent: true, opacity: 0.9 });

interface NimbusParts {
  root: THREE.Group;
  body: THREE.Group;
  halo: THREE.Mesh;
  bolts: THREE.Group;
  cloudMat: THREE.MeshToonMaterial;
  underMat: THREE.MeshToonMaterial;
  haloMat: THREE.MeshToonMaterial;
}

/**
 * Stylized 3-lobe golden-rimmed springy Nimbus Cloud cushion with elastic squash-and-stretch on bounce,
 * gentle fade pulse in its final 0.8 s, and electric arcs when charged by a storm cloud.
 */
export class NimbusView {
  private pads = new Map<number, NimbusParts>();
  private live = new Set<number>();
  private powerFxId: PowerFxId = 'classic';

  constructor(private parent: THREE.Object3D) {}

  setPowerFxTheme(id: PowerFxId) {
    if (this.powerFxId === id) return;
    this.powerFxId = id;
    const recipe = getPowerFxRecipe(id).nimbus;
    for (const v of this.pads.values()) {
      v.cloudMat.color.setHex(recipe.cloud);
      v.cloudMat.emissive.setHex(recipe.cloudEmissive);
      v.underMat.color.setHex(recipe.under);
      v.underMat.emissive.setHex(recipe.underEmissive);
      v.haloMat.color.setHex(recipe.halo);
      v.haloMat.emissive.setHex(recipe.haloEmissive);
    }
  }

  update(nimbuses: readonly NimbusPad[], now: number, t: number) {
    const live = this.live;
    live.clear();
    const cfg = POWERS.nimbus;
    const nimbusRecipe = getPowerFxRecipe(this.powerFxId).nimbus;

    for (const pad of nimbuses) {
      live.add(pad.id);
      let v = this.pads.get(pad.id);
      if (!v) {
        const root = new THREE.Group();
        const body = new THREE.Group();
        root.add(body);

        const cloudMat = CLOUD_MAT_BASE.clone();
        cloudMat.color.setHex(nimbusRecipe.cloud);
        cloudMat.emissive.setHex(nimbusRecipe.cloudEmissive);
        cloudMat.transparent = true;
        const underMat = UNDERSIDE_MAT_BASE.clone();
        underMat.color.setHex(nimbusRecipe.under);
        underMat.emissive.setHex(nimbusRecipe.underEmissive);
        underMat.transparent = true;
        const haloMat = HALO_MAT_BASE.clone();
        haloMat.color.setHex(nimbusRecipe.halo);
        haloMat.emissive.setHex(nimbusRecipe.haloEmissive);
        haloMat.transparent = true;

        // Soft underside shadow puff.
        const under = new THREE.Mesh(UNDERSIDE_GEO, underMat);
        under.scale.set(2.0, 0.44, 1.08);
        under.position.set(0, -0.16, 0);
        body.add(under);

        // 3 chunky toon cloud lobes.
        const center = part(LOBE_MAIN, 0xfffbf0, { outline: 0.024, castShadow: true });
        center.material = cloudMat;
        center.scale.set(1.25, 0.72, 0.98);
        center.position.set(0, 0.08, 0);

        const left = part(LOBE_SIDE, 0xfffbf0, { outline: 0.022, castShadow: true });
        left.material = cloudMat;
        left.scale.set(1.18, 0.76, 0.92);
        left.position.set(-0.58, -0.02, 0.04);

        const right = part(LOBE_SIDE, 0xfffbf0, { outline: 0.022, castShadow: true });
        right.material = cloudMat;
        right.scale.set(1.18, 0.76, 0.92);
        right.position.set(0.58, -0.02, -0.04);

        // Subtle golden halo rim hugging the cushion.
        const halo = new THREE.Mesh(HALO_GEO, haloMat);
        halo.rotation.x = Math.PI / 2;
        halo.scale.set(1.15, 0.72, 1);
        halo.position.set(0, 0.05, 0);

        // Gold/blue crackle arcs when charged via Static Cushion.
        const bolts = new THREE.Group();
        for (let i = 0; i < 4; i++) {
          const bolt = new THREE.Mesh(BOLT_GEO, i % 2 === 0 ? BOLT_MAT_CYAN : BOLT_MAT_GOLD);
          bolts.add(bolt);
        }
        bolts.visible = false;

        body.add(center, left, right, halo, bolts);
        v = { root, body, halo, bolts, cloudMat, underMat, haloMat };
        this.pads.set(pad.id, v);
        this.parent.add(root);
      }

      const elapsed = now - pad.phaseAt;
      const widthScale = toLen(pad.width) / 2.1;
      const bob = Math.sin(t * 3.8 + pad.id * 1.4) * 0.055;
      v.root.position.set(toX(pad.x), toY(pad.y) + bob, 0);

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
      v.halo.rotation.z = t * 1.4 + pad.id;

      const electrified = pad.electrifiedUntil !== undefined && now < pad.electrifiedUntil;
      if (electrified) {
        const pulse = 0.5 + 0.5 * Math.sin(t * 28 + pad.id);
        v.cloudMat.emissive.setRGB(0.24 + 0.25 * pulse, 0.56 + 0.3 * pulse, 0.72 + 0.25 * pulse);
        v.haloMat.emissive.setRGB(0.75 + 0.25 * pulse, 0.65 + 0.2 * pulse, 0.2);
        v.bolts.visible = true;
        v.bolts.children.forEach((b, i) => {
          const a = t * 8 + (i * Math.PI) / 2;
          b.position.set(Math.cos(a) * 0.92, Math.sin(a * 1.6) * 0.22 + 0.08, Math.sin(a) * 0.42);
          b.rotation.set(Math.sin(t * 18 + i), 0, Math.cos(t * 22 + i) * 0.8);
          b.scale.setScalar(0.8 + 0.35 * Math.sin(t * 32 + i * 2));
        });
      } else {
        v.cloudMat.emissive.setHex(nimbusRecipe.cloudEmissive);
        v.haloMat.emissive.setHex(nimbusRecipe.haloEmissive);
        v.bolts.visible = false;
      }

      v.cloudMat.opacity = opacity;
      v.underMat.opacity = opacity * 0.92;
      v.haloMat.opacity = opacity * 0.92;
    }

    for (const [id, v] of this.pads) {
      if (!live.has(id)) {
        this.disposePad(v);
        this.pads.delete(id);
      }
    }
  }

  private disposePad(v: NimbusParts) {
    v.cloudMat.dispose();
    v.underMat.dispose();
    v.haloMat.dispose();
    this.parent.remove(v.root);
  }

  clear() {
    for (const v of this.pads.values()) this.disposePad(v);
    this.pads.clear();
  }
}
