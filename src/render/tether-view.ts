import * as THREE from 'three';
import type { PowerFxId } from '../sim/citations';
import { POWERS } from '../sim/config';
import type { TetherAnchor } from '../sim/powers';
import type { Sim } from '../sim/sim';
import { toLen, toX, toY } from './coords';
import { toonRamp } from './materials';
import { getPowerFxRecipe } from './power-fx-themes';

// Shared module-level geometries (zero per-cast GPU geometry leaks).
const HALO_GEO = new THREE.TorusGeometry(0.42, 0.085, 8, 22);
const AURA_GEO = new THREE.CircleGeometry(0.36, 18);
const SPARK_GEO = new THREE.OctahedronGeometry(0.08, 0);
const BEAM_GEO = new THREE.CylinderGeometry(0.065, 0.065, 1, 8, 1, true);
const BEAM_CORE_GEO = new THREE.CylinderGeometry(0.028, 0.028, 1, 6, 1, true);
const END_KNOT_GEO = new THREE.SphereGeometry(0.12, 8, 6);
const RING_GEO = new THREE.RingGeometry(0.32, 0.44, 24);
const RIPPLE_DURATION = 0.28;

// Reusable scratch colors (zero per-frame allocations).
const _beamHotCol = new THREE.Color(0xfff5b8);

interface TetherParts {
  root: THREE.Group;
  haloGroup: THREE.Group;
  haloMesh: THREE.Mesh;
  auraMesh: THREE.Mesh;
  sparks: THREE.Mesh[];
  beamGroup: THREE.Group;
  beamOuter: THREE.Mesh;
  beamCore: THREE.Mesh;
  endKnot: THREE.Mesh;
  haloRipple: THREE.Mesh;
  targetRipple: THREE.Mesh;
  haloMat: THREE.MeshToonMaterial;
  auraMat: THREE.MeshBasicMaterial;
  sparkMat: THREE.MeshBasicMaterial;
  beamMat: THREE.MeshBasicMaterial;
  coreMat: THREE.MeshBasicMaterial;
  haloRippleMat: THREE.MeshBasicMaterial;
  targetRippleMat: THREE.MeshBasicMaterial;
  baseBeamHex: number;
  wasLatched: boolean;
  rippleAge: number;
  sparkAngle: number;
  lastTargetX: number;
  lastTargetY: number;
}

/**
 * 3D view for active Halo Tether anchors: a spinning tilted golden Halo Ring with inner aura,
 * 3 orbiting sparkles, anchor-latch shock ripples, and a tension-reactive elastic glowing beam.
 * Automatically tints with the equipped Divine FX theme.
 */
export class TetherView {
  private anchors = new Map<number, TetherParts>();
  private live = new Set<number>();
  private powerFxId: PowerFxId = 'classic';
  private quality: 'low' | 'medium' | 'high' = 'high';
  private reducedMotion = false;
  private lastT = -1;

  constructor(private parent: THREE.Object3D) {}

  setQuality(quality: 'low' | 'medium' | 'high') {
    this.quality = quality;
  }

  setReducedMotion(reducedMotion: boolean) {
    this.reducedMotion = reducedMotion;
  }

  setPowerFxTheme(id: PowerFxId) {
    if (this.powerFxId === id) return;
    this.powerFxId = id;
    for (const v of this.anchors.values()) this.applyPalette(v);
  }

  private palette() {
    const recipe = getPowerFxRecipe(this.powerFxId);
    return {
      halo: recipe.nimbus.halo,
      haloEmissive: recipe.nimbus.haloEmissive,
      aura: recipe.nimbus.ring,
      spark: recipe.sparkles[0] ?? 0xffe36a,
      beam: recipe.nimbus.halo,
      core: 0xfffdf0,
    };
  }

  private applyPalette(v: TetherParts) {
    const pal = this.palette();
    v.baseBeamHex = pal.beam;
    v.haloMat.color.setHex(pal.halo);
    v.haloMat.emissive.setHex(pal.haloEmissive);
    v.auraMat.color.setHex(pal.aura);
    v.sparkMat.color.setHex(pal.spark);
    v.beamMat.color.setHex(pal.beam);
    v.coreMat.color.setHex(pal.core);
    v.haloRippleMat.color.setHex(pal.halo);
    v.targetRippleMat.color.setHex(pal.halo);
  }

  private createParts(): TetherParts {
    const pal = this.palette();
    const root = new THREE.Group();

    const haloMat = new THREE.MeshToonMaterial({
      color: pal.halo,
      emissive: pal.haloEmissive,
      emissiveIntensity: 0.7,
      gradientMap: toonRamp,
      transparent: true,
      opacity: 1,
    });
    const auraMat = new THREE.MeshBasicMaterial({
      color: pal.aura,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const sparkMat = new THREE.MeshBasicMaterial({
      color: pal.spark,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    const beamMat = new THREE.MeshBasicMaterial({
      color: pal.beam,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const coreMat = new THREE.MeshBasicMaterial({
      color: pal.core,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const haloRippleMat = new THREE.MeshBasicMaterial({
      color: pal.halo,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const targetRippleMat = new THREE.MeshBasicMaterial({
      color: pal.halo,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const haloGroup = new THREE.Group();
    const haloMesh = new THREE.Mesh(HALO_GEO, haloMat);
    haloMesh.rotation.x = 0.45;
    haloMesh.castShadow = false;
    haloGroup.add(haloMesh);

    const auraMesh = new THREE.Mesh(AURA_GEO, auraMat);
    auraMesh.rotation.x = 0.45;
    haloGroup.add(auraMesh);

    const sparks: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const spark = new THREE.Mesh(SPARK_GEO, sparkMat);
      spark.castShadow = false;
      haloGroup.add(spark);
      sparks.push(spark);
    }
    root.add(haloGroup);

    const beamGroup = new THREE.Group();
    const beamOuter = new THREE.Mesh(BEAM_GEO, beamMat);
    beamOuter.name = 'tetherBeamOuter';
    const beamCore = new THREE.Mesh(BEAM_CORE_GEO, coreMat);
    beamCore.name = 'tetherBeamCore';
    const endKnot = new THREE.Mesh(END_KNOT_GEO, coreMat);
    endKnot.name = 'tetherEndKnot';
    beamGroup.add(beamOuter, beamCore, endKnot);
    beamGroup.visible = false;
    root.add(beamGroup);

    const haloRipple = new THREE.Mesh(RING_GEO, haloRippleMat);
    haloRipple.name = 'tetherHaloRipple';
    haloRipple.visible = false;
    const targetRipple = new THREE.Mesh(RING_GEO, targetRippleMat);
    targetRipple.name = 'tetherTargetRipple';
    targetRipple.visible = false;
    root.add(haloRipple, targetRipple);

    return {
      root,
      haloGroup,
      haloMesh,
      auraMesh,
      sparks,
      beamGroup,
      beamOuter,
      beamCore,
      endKnot,
      haloRipple,
      targetRipple,
      haloMat,
      auraMat,
      sparkMat,
      beamMat,
      coreMat,
      haloRippleMat,
      targetRippleMat,
      baseBeamHex: pal.beam,
      wasLatched: false,
      rippleAge: -1,
      sparkAngle: 0,
      lastTargetX: 0,
      lastTargetY: 0,
    };
  }

  update(tethers: readonly TetherAnchor[], sim: Sim, t: number, alpha = 1, explicitDt?: number) {
    const dt = explicitDt ?? (this.lastT >= 0 ? THREE.MathUtils.clamp(t - this.lastT, 0, 0.1) : 1 / 60);
    this.lastT = t;
    const live = this.live;
    live.clear();
    const cfg = POWERS.tether;
    const now = sim.now;

    for (const a of tethers) {
      live.add(a.id);
      let v = this.anchors.get(a.id);
      if (!v) {
        v = this.createParts();
        v.lastTargetX = toX(a.x);
        v.lastTargetY = toY(a.y);
        this.anchors.set(a.id, v);
        this.parent.add(v.root);
      }

      const ax = toX(a.x);
      const ay = toY(a.y);
      const elapsed = now - a.phaseAt;

      let scale = 1;
      let opacity = 1;
      if (a.phase === 'windup') {
        const u = THREE.MathUtils.clamp(elapsed / Math.max(1, cfg.windupMs), 0, 1);
        scale = 0.35 + 0.65 * u;
        opacity = 0.55 + 0.45 * u;
      } else if (a.phase === 'dissolve') {
        const u = THREE.MathUtils.clamp(elapsed / Math.max(1, cfg.dissolveMs), 0, 1);
        scale = 1 + u * 0.28;
        opacity = 1 - u;
      } else if (a.phase === 'armed') {
        scale = 1 + (this.reducedMotion ? 0 : Math.sin(t * 7 + a.id) * 0.08);
        const remain = Math.max(0, cfg.armMs - elapsed);
        if (remain < 500) opacity = 0.45 + 0.55 * (remain / 500);
      } else if (a.phase === 'latched') {
        scale = 1.12 + (this.reducedMotion ? 0 : Math.sin(t * 14 + a.id) * 0.06);
      }

      // Trigger expanding anchor + target latch ripple rings on the exact frame latch begins.
      if (a.phase === 'latched') {
        if (!v.wasLatched) {
          v.wasLatched = true;
          v.rippleAge = 0;
        }
      } else {
        v.wasLatched = false;
      }

      // Compute elastic tension & position the beam when latched.
      let tension = 0;
      if (a.phase === 'latched' && a.targetBody) {
        const pose = sim.poseBetweenTicks(a.targetBody, alpha);
        const tx = toX(pose.x);
        const ty = toY(pose.y);
        v.lastTargetX = tx;
        v.lastTargetY = ty;
        const dx = tx - ax;
        const dy = ty - ay;
        const len = Math.max(0.05, Math.hypot(dx, dy));
        const restWorld = Math.max(0.5, toLen(a.restLen));
        tension = THREE.MathUtils.clamp((len - restWorld * 0.85) / (restWorld * 0.4), 0, 1);
        const pulse = this.reducedMotion ? 1 : 1 + Math.sin(t * 26) * 0.14 * (0.4 + tension);

        v.beamGroup.visible = true;
        const midX = (ax + tx) * 0.5;
        const midY = (ay + ty) * 0.5;
        const angle = Math.atan2(dy, dx) - Math.PI / 2;

        // Subtle rapid transverse elastic vibration at high tension (> 0.55), disabled on reducedMotion.
        let vibX = 0;
        let vibY = 0;
        if (tension > 0.55 && !this.reducedMotion) {
          const vibAmp = ((tension - 0.55) / 0.45) * 0.065;
          const vib = Math.sin(t * 78 + a.id * 3.1) * vibAmp;
          vibX = (-dy / len) * vib;
          vibY = (dx / len) * vib;
        }

        v.beamOuter.position.set(midX + vibX, midY + vibY, 0.2);
        v.beamOuter.rotation.set(0, 0, angle);
        v.beamOuter.scale.set(pulse * (1 + tension * 0.38), len, 1);

        v.beamCore.position.set(midX, midY, 0.24);
        v.beamCore.rotation.set(0, 0, angle);
        v.beamCore.scale.set(pulse * (0.95 + tension * 0.52), len, 1);

        v.endKnot.position.set(tx, ty, 0.26);
        const knotPulse = this.reducedMotion ? 0 : 0.25 * Math.sin(t * 18);
        v.endKnot.scale.setScalar(0.85 + tension * 0.45 + knotPulse);

        // Shift beam colour smoothly toward incandescent gold-white as tension approaches Slingshot peak.
        v.beamMat.color.setHex(v.baseBeamHex).lerp(_beamHotCol, tension * 0.85);
        v.beamMat.opacity = (0.62 + 0.34 * tension) * opacity;
        v.coreMat.opacity = 0.95 * opacity;
      } else {
        v.beamGroup.visible = false;
        v.beamMat.color.setHex(v.baseBeamHex);
      }

      v.haloGroup.position.set(ax, ay, 0.25);
      v.haloGroup.scale.setScalar(scale);
      v.haloMesh.rotation.z = (this.reducedMotion ? 0 : t * 3.4) + a.id;
      v.auraMesh.rotation.z = this.reducedMotion ? 0 : -t * 1.8;

      const sparkSpeed = this.reducedMotion ? 1.5 : 4.5 + tension * 6.0;
      v.sparkAngle += dt * sparkSpeed;
      for (let i = 0; i < v.sparks.length; i++) {
        const ang = v.sparkAngle + (i * Math.PI * 2) / v.sparks.length + a.id;
        v.sparks[i].position.set(Math.cos(ang) * 0.58, Math.sin(ang) * 0.42, 0.08);
        v.sparks[i].rotation.set(v.sparkAngle, v.sparkAngle * 0.8, ang);
        v.sparks[i].scale.setScalar(0.75 + tension * 0.25 + (this.reducedMotion ? 0 : 0.3 * Math.sin(t * 12 + i * 2)));
      }

      // Animate anchor-latch ripple rings (0.28 s expanding shockwave at anchor & target).
      // Advance rippleAge even on low quality so switching low -> high mid-latch never fires a stale delayed ring.
      if (v.rippleAge >= 0 && v.rippleAge < RIPPLE_DURATION) {
        const showRipple = this.quality !== 'low';
        if (showRipple) {
          const u = v.rippleAge / RIPPLE_DURATION;
          const rScale = 0.45 + u * 1.4;
          const rOpacity = 0.9 * (1 - u);
          v.haloRipple.visible = true;
          v.haloRipple.position.set(ax, ay, 0.3);
          v.haloRipple.scale.setScalar(rScale);
          v.haloRippleMat.opacity = rOpacity;

          v.targetRipple.visible = true;
          v.targetRipple.position.set(v.lastTargetX, v.lastTargetY, 0.3);
          v.targetRipple.scale.setScalar(rScale * 0.92);
          v.targetRippleMat.opacity = rOpacity;
        } else {
          v.haloRipple.visible = false;
          v.targetRipple.visible = false;
        }
        v.rippleAge += dt;
        if (v.rippleAge >= RIPPLE_DURATION) v.rippleAge = -1;
      } else {
        v.haloRipple.visible = false;
        v.targetRipple.visible = false;
        if (v.rippleAge >= RIPPLE_DURATION) v.rippleAge = -1;
      }

      v.haloMat.opacity = opacity;
      v.auraMat.opacity = 0.34 * opacity;
      v.sparkMat.opacity = 0.95 * opacity;
    }

    for (const [id, v] of this.anchors) {
      if (!live.has(id)) {
        this.disposeAnchor(v);
        this.anchors.delete(id);
      }
    }
  }

  private disposeAnchor(v: TetherParts) {
    v.haloMat.dispose();
    v.auraMat.dispose();
    v.sparkMat.dispose();
    v.beamMat.dispose();
    v.coreMat.dispose();
    v.haloRippleMat.dispose();
    v.targetRippleMat.dispose();
    this.parent.remove(v.root);
  }

  clear() {
    for (const v of this.anchors.values()) this.disposeAnchor(v);
    this.anchors.clear();
    this.lastT = -1;
  }
}
