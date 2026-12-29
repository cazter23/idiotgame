import * as THREE from 'three';
import { decorateChrono } from './chrono-skins';
import type { ChronoSkinId, PowerFxId } from '../sim/citations';
import { POWERS } from '../sim/config';
import type { ChronoBubble } from '../sim/powers';
import type { Sim } from '../sim/sim';
import { toLen, toX, toY } from './coords';
import { getPowerFxRecipe } from './power-fx-themes';
import { COOP_TORUS_GEO, coopAccentHex, makeCoopMaterial } from './coop-accent';

// Shared module-level geometries (zero per-cast GPU geometry leaks).
const DOME_GEO = new THREE.SphereGeometry(1, 24, 16);
const RING_GEO = new THREE.TorusGeometry(1, 0.028, 8, 40);
const INNER_RING_GEO = new THREE.TorusGeometry(0.84, 0.015, 6, 32);
const HAND_LONG_GEO = new THREE.BoxGeometry(0.038, 0.62, 0.02);
const HAND_SHORT_GEO = new THREE.BoxGeometry(0.052, 0.4, 0.02);
const MOTE_GEO = new THREE.OctahedronGeometry(0.09, 0);
const SHATTER_RING_GEO = new THREE.RingGeometry(0.86, 1.04, 32);
const ARROW_SHAFT_GEO = new THREE.CylinderGeometry(0.052, 0.052, 1, 8);
const ARROW_HEAD_GEO = new THREE.ConeGeometry(0.15, 0.34, 8);

const MOTE_COUNT = 8;
const MAX_BANK_ARROWS = 6;

interface BankArrowParts {
  group: THREE.Group;
  shaft: THREE.Mesh;
  head: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
}

interface ChronoParts {
  root: THREE.Group;
  decor: ReturnType<typeof decorateChrono>;
  dome: THREE.Mesh;
  outerRing: THREE.Mesh;
  innerRing: THREE.Mesh;
  clockPivot: THREE.Group;
  longHand: THREE.Group;
  shortHand: THREE.Group;
  motes: THREE.Mesh[];
  shatterRing: THREE.Mesh;
  coopRing: THREE.Mesh;
  coopRingMat: THREE.MeshBasicMaterial;
  domeMat: THREE.MeshBasicMaterial;
  ringMat: THREE.MeshBasicMaterial;
  handMat: THREE.MeshBasicMaterial;
  moteMat: THREE.MeshBasicMaterial;
  shatterMat: THREE.MeshBasicMaterial;
  arrows: BankArrowParts[];
}

const _heatLow = new THREE.Color(0x5ef2ff);
const _heatMid = new THREE.Color(0xffd94a);
const _heatHigh = new THREE.Color(0xff5a2b);
const _tmpColor = new THREE.Color();

/**
 * Classic 3D view for Power #6 (Chrono Bubble):
 * - Translucent golden-cyan stasis dome with rotating clock-dial rings & ticking hands
 * - Orbiting suspended time motes
 * - Pulsing rim warning during the final 500 ms before auto-shatter
 * - Crisp expanding shatter ring on dissolve/pop
 * - Bright 3D Kinetic Bank Arrow attached to any frozen projectile with banked velocity!
 */
export class ChronoView {
  private bubbles = new Map<number, ChronoParts>();
  private live = new Set<number>();
  private skin: ChronoSkinId = 'classic';
  private powerFxId: PowerFxId = 'classic';
  private quality: 'low' | 'medium' | 'high' = 'high';
  private reducedMotion = false;

  constructor(private parent: THREE.Object3D) {}

  setChronoSkin(id: ChronoSkinId) {
    if (this.skin === id) return;
    this.clear();
    this.skin = id;
  }

  setQuality(quality: 'low' | 'medium' | 'high') {
    this.quality = quality;
  }

  setReducedMotion(reducedMotion: boolean) {
    this.reducedMotion = reducedMotion;
  }

  setPowerFxTheme(id: PowerFxId) {
    if (this.powerFxId === id) return;
    this.powerFxId = id;
    for (const v of this.bubbles.values()) this.applyPalette(v);
  }

  private palette() {
    switch (this.skin) {
      case 'grandfather': return { dome: 0xf5b346, ring: 0xffcf56, hand: 0x522510, mote: 0xffcc46, shatter: 0xffda70 };
      case 'universe': return { dome: 0x5412ab, ring: 0x8ceaff, hand: 0xffed8c, mote: 0xf9aaff, shatter: 0xb576ff };
      case 'bubblegum': return { dome: 0xff52bc, ring: 0xff7dc5, hand: 0xffffff, mote: 0x96ffee, shatter: 0xff88d6 };
      case 'heaven-hr': return { dome: 0xffedc0, ring: 0xf94c36, hand: 0xdb2415, mote: 0xfbe7bc, shatter: 0xff6841 };
      case 'hourglass': return { dome: 0xffdf9a, ring: 0xd9a441, hand: 0x45d6cc, mote: 0xffca5a, shatter: 0xffe39a };
    }
    const recipe = getPowerFxRecipe(this.powerFxId);
    if (this.powerFxId === 'classic') {
      return {
        dome: 0x52e8ff,
        ring: 0xffdf68,
        hand: 0xfff3b8,
        mote: 0x8ef7ff,
        shatter: 0xffe478,
      };
    }
    return {
      dome: recipe.gustStreaks[0] ?? 0x52e8ff,
      ring: recipe.nimbus.halo,
      hand: recipe.sparkles[0] ?? 0xfff3b8,
      mote: recipe.nimbus.ring,
      shatter: recipe.nimbus.halo,
    };
  }

  private applyPalette(v: ChronoParts) {
    const pal = this.palette();
    v.domeMat.color.setHex(pal.dome);
    v.ringMat.color.setHex(pal.ring);
    v.handMat.color.setHex(pal.hand);
    v.moteMat.color.setHex(pal.mote);
    v.shatterMat.color.setHex(pal.shatter);
  }

  private createParts(): ChronoParts {
    const pal = this.palette();
    const root = new THREE.Group();
    root.name = 'chronoBubbleRoot';

    const domeMat = new THREE.MeshBasicMaterial({
      color: pal.dome,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const ringMat = new THREE.MeshBasicMaterial({
      color: pal.ring,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const handMat = new THREE.MeshBasicMaterial({
      color: pal.hand,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    const moteMat = new THREE.MeshBasicMaterial({
      color: pal.mote,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    const shatterMat = new THREE.MeshBasicMaterial({
      color: pal.shatter,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const dome = new THREE.Mesh(DOME_GEO, domeMat);
    dome.name = 'chronoDome';
    dome.renderOrder = 5;

    const outerRing = new THREE.Mesh(RING_GEO, ringMat);
    outerRing.name = 'chronoOuterRing';
    outerRing.renderOrder = 6;

    const innerRing = new THREE.Mesh(INNER_RING_GEO, ringMat);
    innerRing.name = 'chronoInnerRing';
    innerRing.renderOrder = 6;

    const clockPivot = new THREE.Group();
    clockPivot.position.z = -0.15;
    const longHand = new THREE.Group();
    const longMesh = new THREE.Mesh(HAND_LONG_GEO, handMat);
    longMesh.position.y = 0.28;
    longHand.add(longMesh);

    const shortHand = new THREE.Group();
    const shortMesh = new THREE.Mesh(HAND_SHORT_GEO, handMat);
    shortMesh.position.y = 0.18;
    shortHand.add(shortMesh);
    // Keep the hands above the tinted dome and below the bank arrows.
    longMesh.renderOrder = shortMesh.renderOrder = 6;
    clockPivot.add(longHand, shortHand);

    const motes: THREE.Mesh[] = [];
    for (let i = 0; i < MOTE_COUNT; i++) {
      const m = new THREE.Mesh(MOTE_GEO, moteMat);
      m.castShadow = false;
      root.add(m);
      motes.push(m);
    }

    const shatterRing = new THREE.Mesh(SHATTER_RING_GEO, shatterMat);
    shatterRing.name = 'chronoShatterRing';
    shatterRing.visible = false;
    shatterRing.renderOrder = 7;
    const coopRingMat = makeCoopMaterial();
    const coopRing = new THREE.Mesh(COOP_TORUS_GEO, coopRingMat);
    coopRing.name = 'coopChronoRing';
    coopRing.renderOrder = 7;
    coopRing.visible = false;

    root.add(dome, outerRing, innerRing, clockPivot, shatterRing, coopRing);

    const arrows: BankArrowParts[] = [];
    for (let i = 0; i < MAX_BANK_ARROWS; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffd94a,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
      });
      const group = new THREE.Group();
      group.name = `chronoBankArrow:${i}`;
      const shaft = new THREE.Mesh(ARROW_SHAFT_GEO, mat);
      const head = new THREE.Mesh(ARROW_HEAD_GEO, mat);
      group.add(shaft, head);
      group.visible = false;
      group.renderOrder = 8;
      this.parent.add(group);
      arrows.push({ group, shaft, head, mat });
    }

    return {
      root,
      decor: decorateChrono(root, this.skin),
      dome,
      outerRing,
      innerRing,
      clockPivot,
      longHand,
      shortHand,
      motes,
      shatterRing,
      coopRing,
      coopRingMat,
      domeMat,
      ringMat,
      handMat,
      moteMat,
      shatterMat,
      arrows,
    };
  }

  private disposeParts(v: ChronoParts) {
    this.parent.remove(v.root);
    v.decor?.dispose();
    v.domeMat.dispose();
    v.ringMat.dispose();
    v.handMat.dispose();
    v.moteMat.dispose();
    v.shatterMat.dispose();
    v.coopRingMat.dispose();
    for (const a of v.arrows) {
      this.parent.remove(a.group);
      a.mat.dispose();
    }
  }

  update(chronos: readonly ChronoBubble[], sim: Pick<Sim, 'now'> & { coop?: unknown; doubleBooking?: unknown }, t: number) {
    const cfg = POWERS.chrono;
    const now = sim.now;
    this.live.clear();

    for (const b of chronos) {
      this.live.add(b.id);
      let v = this.bubbles.get(b.id);
      if (!v) {
        v = this.createParts();
        this.bubbles.set(b.id, v);
        this.parent.add(v.root);
      }

      const r = toLen(b.radius);
      const elapsed = Math.max(0, now - b.phaseAt);
      let scale = r;
      let alpha = 1;
      let warningPulse = 0;

      if (b.phase === 'windup') {
        const u = Math.min(1, elapsed / Math.max(1, cfg.windupMs));
        scale = r * (0.25 + 0.75 * Math.sin(u * (Math.PI / 2)));
        alpha = u;
        v.shatterRing.visible = false;
      } else if (b.phase === 'active') {
        const remaining = Math.max(0, cfg.durationMs - elapsed);
        if (remaining < 500 && !this.reducedMotion) {
          warningPulse = (1 - remaining / 500) * (0.5 + 0.5 * Math.sin(t * 28));
        }
        scale = r * (1 + warningPulse * 0.04);
        alpha = 1;
        v.shatterRing.visible = false;
      } else {
        const u = Math.min(1, elapsed / Math.max(1, cfg.dissolveMs));
        scale = r * (1 + u * 0.24);
        alpha = Math.max(0, 1 - u);
        v.shatterRing.visible = true;
        v.shatterRing.scale.setScalar(1 + u * 0.45);
        v.shatterMat.opacity = (1 - u) * 0.85;
      }

      v.root.position.set(toX(b.x), toY(b.y), 0.15);
      v.root.scale.setScalar(scale);
      v.coopRing.visible = Boolean(sim.coop || sim.doubleBooking) && b.actor !== undefined;
      if (v.coopRing.visible) {
        v.coopRingMat.color.setHex(coopAccentHex(b.actor));
        v.coopRingMat.opacity = 0.7 * alpha;
        v.coopRing.rotation.z = t * 0.4;
      }

      const pop = b.phase === 'dissolve' ? 1 - alpha : 0;
      v.decor?.update(t, alpha, pop, this.reducedMotion);
      v.clockPivot.visible = this.skin !== 'bubblegum' && this.skin !== 'universe' && this.skin !== 'hourglass';
      v.innerRing.visible = this.skin === 'classic' || this.skin === 'universe';
      if (this.skin === 'bubblegum') {
        const wobble = this.reducedMotion ? 0 : Math.sin(t * 5) * 0.035;
        v.dome.scale.set(1 + wobble, 1 - wobble, 1);
      }
      const spinRate = this.reducedMotion ? 0 : 1;
      v.outerRing.rotation.z = t * 0.55 * spinRate;
      v.innerRing.rotation.z = -t * 0.85 * spinRate;
      v.innerRing.rotation.x = Math.sin(t * 0.9 * spinRate) * 0.28;
      // Clock hands tick sharply while stasis holds!
      const tickAngle = this.reducedMotion ? 0 : Math.floor(t * 6) * (Math.PI / 12);
      v.longHand.rotation.z = this.reducedMotion ? -1.05 : -tickAngle;
      v.shortHand.rotation.z = this.reducedMotion ? 1.05 : -tickAngle * 0.15 + 1;

      v.domeMat.opacity = (0.14 + warningPulse * 0.12) * alpha;
      v.ringMat.opacity = (0.82 + warningPulse * 0.18) * alpha;
      v.handMat.opacity = 0.9 * alpha;
      const activeMotes = this.quality === 'low' ? 0 : this.quality === 'medium' ? 4 : MOTE_COUNT;
      v.moteMat.opacity = 0.85 * alpha;
      for (let i = 0; i < MOTE_COUNT; i++) {
        const m = v.motes[i];
        m.visible = i < activeMotes && b.phase !== 'dissolve';
        if (!m.visible) continue;
        const ang = (i / MOTE_COUNT) * Math.PI * 2 + t * 0.65 * spinRate;
        const rad = 0.72 + (i % 3) * 0.12;
        m.position.set(Math.cos(ang) * rad, Math.sin(ang) * rad, ((i % 2) - 0.5) * 0.3);
        m.scale.setScalar(0.08 + 0.03 * Math.sin(t * 4 + i));
      }

      // 3D Kinetic Bank Arrows for frozen projectiles with banked impulse.
      let arrowIdx = 0;
      if (b.phase === 'active') {
        for (const st of b.frozen.values()) {
          if (st.bankedHits <= 0 || arrowIdx >= MAX_BANK_ARROWS) continue;
          const vx = st.savedVx + st.bankedVx;
          const vy = st.savedVy + st.bankedVy;
          const spd = Math.hypot(vx, vy);
          if (spd < 0.25) continue;
          const arrow = v.arrows[arrowIdx++];
          arrow.group.visible = true;
          const heat = Math.min(1, spd / Math.max(1, cfg.maxBankSpeed));
          const len = 0.8 + heat * 1.9;
          arrow.group.position.set(toX(st.body.position.x), toY(st.body.position.y), 0.38);
          // Sim y points down, renderer y points up -> negate vy.
          const angle = Math.atan2(-vy, vx) - Math.PI / 2;
          arrow.group.rotation.z = angle;
          arrow.shaft.scale.set(1 + heat * 0.35, len, 1 + heat * 0.35);
          arrow.shaft.position.y = len * 0.5;
          arrow.head.position.y = len + 0.15;
          arrow.head.scale.setScalar(0.95 + heat * 0.45);
          if (heat < 0.5) _tmpColor.copy(_heatLow).lerp(_heatMid, heat * 2);
          else _tmpColor.copy(_heatMid).lerp(_heatHigh, (heat - 0.5) * 2);
          arrow.mat.color.copy(_tmpColor);
        }
      }
      for (let i = arrowIdx; i < MAX_BANK_ARROWS; i++) {
        v.arrows[i].group.visible = false;
      }
    }

    for (const [id, v] of this.bubbles) {
      if (!this.live.has(id)) {
        this.disposeParts(v);
        this.bubbles.delete(id);
      }
    }
  }

  clear() {
    for (const v of this.bubbles.values()) this.disposeParts(v);
    this.bubbles.clear();
    this.live.clear();
  }

  dispose() {
    this.clear();
  }
}
