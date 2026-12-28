import * as THREE from 'three';
import { SUNNY } from '../sim/config';
import { Chasm, StormCloud } from '../sim/hazards';
import type { Sim } from '../sim/sim';
import type { SunnyRun } from '../sim/sunny';
import { part } from './materials';

const cube = new THREE.BoxGeometry();
const sphere = new THREE.IcosahedronGeometry(0.5, 1);
const cone = new THREE.ConeGeometry(0.5, 1, 7);
const shard = new THREE.ConeGeometry(0.5, 1, 3);
const rockGeo = new THREE.DodecahedronGeometry(0.5, 0);
const cyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);

const sparkMat = new THREE.MeshToonMaterial({ color: 0xfff08a, emissive: 0xffe46b, emissiveIntensity: 0.9 });
const hotTipMat = new THREE.MeshToonMaterial({ color: 0xff8a2b, emissive: 0xff5a1f, emissiveIntensity: 0.85 });
const smokeMat = new THREE.MeshBasicMaterial({ color: 0x3b414d, transparent: true, opacity: 0.45, depthWrite: false });
const boltCoreMat = new THREE.MeshBasicMaterial({ color: 0xfffbe0, transparent: true, opacity: 0.95, depthWrite: false });
const boltGlowMat = new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.48, depthWrite: false });
const waterMat = new THREE.MeshToonMaterial({ color: 0x7ce6ff, emissive: 0x2692ba, emissiveIntensity: 0.35 });

const wood = 0x9c6538;
const darkWood = 0x6b4322;
const cherry = 0xe63946;
const honey = 0xffc234;
const straw = 0xf0d27a;
const ink = 0x283444;
const white = 0xfaf8f2;
const steel = 0xa8bac9;
const darkSteel = 0x5c6d7d;
const grass = 0x5da93e;
const rockDark = 0x585d66;
const rockLight = 0x7f858f;

const shadowMat = new THREE.MeshBasicMaterial({ color: 0x1b1d2b, transparent: true, opacity: 0.34, depthWrite: false });
const shadowDisc = new THREE.CircleGeometry(0.5, 16);

function contactShadow(parent: THREE.Object3D, rx: number, rz: number, y = 1.2) {
  const m = new THREE.Mesh(shadowDisc, shadowMat);
  m.rotation.x = -Math.PI / 2;
  m.scale.set(rx, rz, 1);
  m.position.y = y;
  parent.add(m);
  return m;
}

function group(parent: THREE.Object3D, x = 0, y = 0, z = 0) {
  const node = new THREE.Group();
  parent.add(node);
  node.position.set(x, y, z);
  return node;
}

function shape(
  parent: THREE.Object3D,
  color: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  angle = 0,
  geo: THREE.BufferGeometry = cube,
) {
  const node = part(geo, color, { outline: false, castShadow: false });
  node.position.set(x, y, z);
  node.scale.set(w, h, d);
  node.rotation.z = angle;
  parent.add(node);
  return node;
}

function beam(
  parent: THREE.Object3D,
  color: number,
  x: number,
  y: number,
  x2: number,
  y2: number,
  z: number,
  w: number,
) {
  return shape(parent, color, (x + x2) / 2, (y + y2) / 2, z, Math.hypot(x2 - x, y2 - y), w, w, Math.atan2(y2 - y, x2 - x));
}

/**
 * Construct once on Renderer. All geometry and materials are shared module-wide
 * so repeated restarts keep GPU geometry and texture counts completely flat.
 */
export class SunnyView {
  private root = new THREE.Group();
  private run?: SunnyRun;
  private generation = -1;
  private moves: ((s: SunnyRun, t: number, gx: number, alpha: number) => void)[] = [];

  constructor(private readonly scene: THREE.Scene) {
    this.root.scale.setScalar(1 / 40);
    scene.add(this.root);
  }

  private build(sim: Sim, _s: SunnyRun) {
    const root = this.root;
    const moves = this.moves;

    // ------------------------------------------------------------------ Beat 1: Base Camp Hat Toy + Pond Diving Plank + Rubber Ducky
    const hat = group(root, SUNNY.hatStartX, -sim.heightAt(SUNNY.hatStartX) + 8, 12);
    // Straw sun-hat brim + crown + red ribbon + fluttering folded trail map
    shape(hat, straw, 0, 0, 0, 34, 5, 34, 0, cyl);
    shape(hat, straw, 0, 7, 0, 19, 11, 19, 0, cyl);
    shape(hat, cherry, 0, 3.8, 0, 20.5, 3.6, 20.5, 0, cyl);
    const mapFlap = shape(hat, white, 10, 6, 8, 14, 10, 1.5, 0.3);
    shape(mapFlap, 0x4ca66b, 0, 0, 0.6, 0.7, 0.55, 0.5);
    const hatShadow = contactShadow(root, 44, 30, 0);
    hatShadow.position.z = 12;
    moves.push((s, t, gx, alpha) => {
      const hx = THREE.MathUtils.lerp(s.hat.previousX, s.hat.x, alpha);
      const hy = THREE.MathUtils.lerp(s.hat.previousY, s.hat.y, alpha);
      const ha = THREE.MathUtils.lerp(s.hat.previousAngle, s.hat.angle, alpha);
      hat.visible = Math.abs(hx - gx) < 1200;
      hatShadow.visible = hat.visible;
      if (!hat.visible) return;
      const idleBob = !s.hat.gusted ? Math.sin(t * 3.2) * 1.4 : 0;
      hat.position.set(hx, -hy + idleBob, 12);
      hat.rotation.z = -ha;
      mapFlap.rotation.y = Math.sin(t * (s.hat.gusted ? 18 : 6)) * 0.45;
      const groundY = sim.heightAt(hx);
      const lift = Math.max(0, groundY - hy);
      const fade = THREE.MathUtils.clamp(1 - lift / 140, 0, 1);
      hatShadow.position.set(hx, -groundY + 1.5, 12);
      hatShadow.rotation.set(-Math.PI / 2, 0, -sim.slopeAt(hx), 'ZYX');
      hatShadow.scale.set(44 * (0.55 + 0.45 * fade), 30 * (0.55 + 0.45 * fade), 1);
      hatShadow.visible = fade > 0.08;
    });

    // Mortised timber diving springboard projecting out over the left pond bank
    const plankBaseX = SUNNY.plankX - 30;
    const plankBaseY = -sim.heightAt(plankBaseX) + 3;
    const plankAnchor = group(root, plankBaseX, plankBaseY, 0);
    // Mossy bank footing stones & timber pilings with diagonal knee-braces
    for (const [fx, fy, fz, fw] of [
      [4, -22, -17, 16],
      [4, -22, 17, 16],
      [24, -27, -17, 18],
      [24, -27, 17, 18],
    ] as const) {
      shape(plankAnchor, 0x767a72, fx, fy, fz, fw, 12, 14, 0, sphere);
    }
    shape(plankAnchor, darkWood, 4, -13, -17, 8, 30, 8, 0, cyl);
    shape(plankAnchor, darkWood, 4, -13, 17, 8, 30, 8, 0, cyl);
    shape(plankAnchor, darkWood, 24, -18, -17, 8, 38, 8, 0, cyl);
    shape(plankAnchor, darkWood, 24, -18, 17, 8, 38, 8, 0, cyl);
    // Cross-tie beams and diagonal fulcrum knee-braces
    shape(plankAnchor, darkWood, 4, -3, 0, 7, 7, 40);
    shape(plankAnchor, darkWood, 24, -4, 0, 8, 8, 40);
    beam(plankAnchor, darkWood, 6, -20, 23, -5, -17, 5);
    beam(plankAnchor, darkWood, 6, -20, 23, -5, 17, 5);
    // Fulcrum roller & rusted iron hinge straps
    shape(plankAnchor, 0x5c626c, 24, 0.5, 0, 7, 6, 38, Math.PI / 2, cyl);
    const plankPivot = group(plankAnchor, 8, 2.5, 0);
    // Three weathered longitudinal board slats with cross-battens and brass carriage bolts
    for (const [sz, tone] of [
      [-11, wood],
      [0, 0xac7847],
      [11, wood],
    ] as const) {
      shape(plankPivot, tone, 26, 0, sz, 56, 5.4, 10.2);
    }
    for (const bx of [6, 24, 42]) {
      shape(plankPivot, darkWood, bx, -3.2, 0, 4.5, 3, 33);
    }
    for (const bz of [-11, 11]) {
      shape(plankPivot, 0x454952, 6, 3.2, bz, 3, 1.8, 3, 0, cyl);
      shape(plankPivot, 0x454952, 24, 3.2, bz, 3, 1.8, 3, 0, cyl);
    }
    // Crisp painted cream-and-cherry diving tip stripes + grip pad
    shape(plankPivot, white, 46.5, 3.0, 0, 9.5, 1.5, 33);
    shape(plankPivot, cherry, 52.8, 0.4, 0, 4.4, 6.2, 33.4);
    shape(plankPivot, honey, 40, 3.0, 0, 3.5, 1.4, 33);
    moves.push((s, t, gx, alpha) => {
      plankAnchor.visible = Math.abs(plankBaseX - gx) < 1100;
      if (!plankAnchor.visible) return;
      const flex = THREE.MathUtils.lerp(s.previousPlankFlex, s.plankFlex, alpha);
      const springWave = s.plankSprungAt >= 0 && t - s.plankSprungAt / 1000 < 0.7
        ? Math.sin((t - s.plankSprungAt / 1000) * 32) * Math.exp(-(t - s.plankSprungAt / 1000) * 5.5) * 0.22
        : 0;
      plankPivot.rotation.z = -flex * 0.28 + springWave;
    });

    // Cheerful yellow rubber ducky bobbing on the pond surface
    const duck = group(root, 1045, -2911, 22);
    shape(duck, honey, 0, 4, 0, 20, 13, 14, 0, sphere);
    shape(duck, honey, 8, 13, 0, 12, 12, 11, 0, sphere);
    shape(duck, 0xff7b24, 15, 12, 0, 7, 4, 6, 0, cone);
    shape(duck, ink, 11, 15, 5.2, 2.5, 2.5, 2, 0, sphere);
    moves.push((_s, t, gx) => {
      duck.visible = Math.abs(1045 - gx) < 1100;
      if (!duck.visible) return;
      duck.position.set(1045 + Math.sin(t * 1.1) * 26, -2911 + Math.sin(t * 3.4) * 2.4, 22);
      duck.rotation.z = Math.sin(t * 2.6) * 0.14;
      duck.scale.x = Math.cos(t * 1.1) >= 0 ? 1 : -1;
    });

    // ------------------------------------------------------------------ Beat 2: Bear Picnic Campsite + Splintering Bridge Planks
    const picnicX = SUNNY.picnicX;
    const picnicSlope = THREE.MathUtils.clamp(-sim.slopeAt(picnicX) * 0.7, -0.14, 0.14);
    // Sit behind the trail verge (z = -76 => -1.9 units) so the patrolling bear never clips through the table.
    const picnic = group(root, picnicX, -sim.heightAt(picnicX) - 2, -76);
    picnic.rotation.z = picnicSlope;
    contactShadow(picnic, 112, 52, 2);
    // Rustic wooden picnic table + benches + checkered red/white cloth + honey pot + basket of apples
    for (const sx of [-38, 38]) {
      beam(picnic, darkWood, sx, 0, sx * 0.72, 34, -14, 6);
      beam(picnic, darkWood, sx, 0, sx * 0.72, 34, 14, 6);
    }
    shape(picnic, wood, 0, 35, 0, 92, 6, 44);
    shape(picnic, cherry, 0, 38.6, 0, 62, 2.4, 46);
    for (let i = -2; i <= 2; i += 2) shape(picnic, white, i * 11, 39.2, 0, 9, 2.2, 46.5);
    // Benches
    shape(picnic, darkWood, 0, 17, 27, 86, 5, 10);
    shape(picnic, darkWood, 0, 17, -27, 86, 5, 10);
    // Honey pot + woven basket with apples
    shape(picnic, honey, -16, 47, 4, 16, 17, 16, 0, sphere);
    shape(picnic, wood, -16, 55, 4, 12, 4, 12, 0, cyl);
    shape(picnic, straw, 18, 45, 2, 24, 13, 18);
    for (const [ax, ay, az] of [[12, 53, 4], [20, 54, -2], [24, 52, 6]] as const) {
      shape(picnic, cherry, ax, ay, az, 8, 8, 8, 0, sphere);
    }
    moves.push((s, t, gx) => {
      const broken = s.picnicBrokenAt >= 0;
      const age = broken ? t - s.picnicBrokenAt / 1000 : -1;
      picnic.visible = Math.abs(picnicX - gx) < 1200 && (!broken || age < 0.35);
      if (!picnic.visible) return;
      if (broken) {
        picnic.rotation.z = age * 2.8;
        picnic.scale.set(1 + age * 0.4, Math.max(0.05, 1 - age * 2.6), 1);
      } else {
        picnic.rotation.z = picnicSlope;
        picnic.scale.set(1, 1, 1);
      }
    });

    // Dynamic snapping plank halves tumbling down into the Chasm pit when the center panel opens
    const chasm = sim.hazardsOf(Chasm)[0];
    if (chasm) {
      const snapGroup = group(root, chasm.midX, -chasm.def.topY - 3, 6);
      const snapHalves = Array.from({ length: 4 }, (_, i) => {
        const side = i % 2 === 0 ? -1 : 1;
        const m = shape(snapGroup, i % 2 === 0 ? wood : darkWood, side * 14, 0, (i - 1.5) * 14, 24, 5, 14);
        return { m, side, vx: side * (35 + (i % 3) * 18), spin: side * (5.2 + i * 1.1) };
      });
      snapGroup.visible = false;
      moves.push((s, t, gx) => {
        const age = s.bridgeSnappedAt >= 0 ? t - s.bridgeSnappedAt / 1000 : -1;
        snapGroup.visible = age >= 0 && age < 0.85 && Math.abs(chasm.midX - gx) < 1100;
        if (!snapGroup.visible) return;
        const fade = Math.max(0.05, 1 - Math.max(0, (age - 0.55) / 0.3));
        for (const h of snapHalves) {
          h.m.position.set(h.side * 10 + h.vx * age, -360 * age * age + 28 * age, h.m.position.z);
          h.m.rotation.z = h.spin * age;
          h.m.scale.set(24 * fade, 5 * fade, 14 * fade);
        }
      });
    }

    // ------------------------------------------------------------------ Beat 3: Sacrificial Quarry Barricade & Teetering Stack
    const barX = SUNNY.barricadeX;
    const barricade = group(root, barX, -sim.heightAt(barX), 4);
    barricade.rotation.z = -sim.slopeAt(barX);
    for (const sx of [-24, 24]) {
      beam(barricade, darkWood, sx, 0, sx * 0.85, 48, -14, 6);
      beam(barricade, darkWood, sx, 0, sx * 0.85, 48, 14, 6);
    }
    // Bright yellow-and-black striped quarry warning board
    shape(barricade, honey, 0, 38, 12, 68, 15, 5);
    for (let i = -2; i <= 2; i++) shape(barricade, ink, i * 13, 38, 15, 6, 15.4, 2, -0.4);
    shape(barricade, wood, 0, 18, 10, 62, 8, 5);
    moves.push((s, t, gx) => {
      const broken = s.barricadeBrokenAt >= 0;
      const age = broken ? t - s.barricadeBrokenAt / 1000 : -1;
      barricade.visible = Math.abs(barX - gx) < 1200 && (!broken || age < 0.32);
      if (!barricade.visible) return;
      if (broken) {
        barricade.position.x = barX - age * 140;
        barricade.rotation.z = -sim.slopeAt(barX) + age * 4.5;
        barricade.scale.setScalar(Math.max(0.05, 1 - age * 3));
      } else {
        barricade.position.x = barX;
        barricade.rotation.z = -sim.slopeAt(barX);
        barricade.scale.setScalar(1);
      }
    });

    // Teetering 3-boulder quarry stack at the top of Tier 2 (x = 4235)
    const stackX = SUNNY.stackX;
    const stackBase = group(root, stackX, -sim.heightAt(stackX) - 8, 2);
    contactShadow(stackBase, 88, 46, 7);
    // Cracked wooden retaining chock framing the base
    shape(stackBase, darkWood, -28, 12, 8, 12, 28, 38, 0.25);
    shape(stackBase, honey, -30, 22, 16, 16, 6, 4, 0.25);
    const stackRocks = group(stackBase, 0, 0, 0);
    shape(stackRocks, 0x3b4048, -6, 20, 0, 44, 38, 40, 0.2, rockGeo);
    shape(stackRocks, rockDark, 18, 18, -8, 36, 34, 34, -0.4, rockGeo);
    const topRock = shape(stackRocks, 0x8d95a3, 4, 52, 4, 38, 36, 36, 0.35, rockGeo);
    // Painted amber smash bullseye seated flush on the front face of the top rock (never floating above it).
    const targetMark = shape(topRock, honey, 0, 0.04, 0.5, 0.48, 0.08, 0.48, 0, cyl);
    targetMark.rotation.x = Math.PI / 2;
    shape(targetMark, ink, 0, 0.42, 0, 0.58, 0.14, 0.58, 0, cyl);
    moves.push((s, t, gx) => {
      const shattered = s.stackState === 'shattered';
      const age = shattered && s.stackShatteredAt >= 0 ? t - s.stackShatteredAt / 1000 : -1;
      stackBase.visible = Math.abs(stackX - gx) < 1250 && (!shattered || (age >= 0 && age < 0.28));
      if (!stackBase.visible) return;
      if (shattered) {
        stackRocks.scale.setScalar(Math.max(0.04, 1 - age * 3.4));
        stackRocks.position.y = age * 45;
      } else {
        stackRocks.scale.setScalar(1);
        stackRocks.position.y = 0;
        const wob = s.stackState === 'wobbling' ? 1 : 0.22;
        stackRocks.rotation.z = Math.sin(t * (wob > 0.5 ? 11 : 2.6)) * 0.085 * wob;
        topRock.rotation.z = 0.35 + Math.sin(t * 14 + 0.8) * 0.14 * wob;
        targetMark.visible = s.stackState === 'wobbling';
        const bs = 0.44 + 0.06 * Math.sin(t * 7);
        targetMark.scale.set(bs, 0.08, bs);
      }
    });

    // ------------------------------------------------------------------ Beat 4: Sacrificial Metal Trail Pole + Demo Bolt + Victory Kicker
    const poleX = SUNNY.demoPoleX;
    const poleGroundY = -sim.heightAt(poleX);
    const poleH = SUNNY.demoPoleHeight;
    const poleRoot = group(root, poleX, poleGroundY, -14);
    shape(poleRoot, darkSteel, 0, 4, 0, 18, 10, 18);
    const poleLower = group(poleRoot, 0, 6, 0);
    shape(poleLower, steel, 0, poleH * 0.26, 0, 7, poleH * 0.52, 7, 0, cyl);
    const poleUpper = group(poleLower, 0, poleH * 0.5, 0);
    shape(poleUpper, steel, 0, poleH * 0.25, 0, 6, poleH * 0.5, 6, 0, cyl);
    // Trail direction pennant anchored firmly into the shaft with a gold collar clamp.
    shape(poleUpper, honey, 0, poleH * 0.36, 0, 9, 13, 9, 0, cyl);
    shape(poleUpper, cherry, 11, poleH * 0.36, 0, 22, 11, 3.2, -0.04);
    const poleFinial = new THREE.Mesh(sphere, part(sphere, steel, { outline: false }).material);
    poleFinial.position.set(0, poleH * 0.52, 0);
    poleFinial.scale.setScalar(13);
    poleUpper.add(poleFinial);
    const steelMat = poleFinial.material;
    // Rising dark smoke puffs from the scorched pole tip after the demo bolt
    const smokes = Array.from({ length: 4 }, () => {
      const m = new THREE.Mesh(sphere, smokeMat);
      poleUpper.add(m);
      return m;
    });
    // Jagged demo lightning bolt segments arcing from the storm cloud to the pole finial
    const storm = sim.hazardsOf(StormCloud)[0];
    const demoBoltGroup = group(root);
    const boltSegments = Array.from({ length: 6 }, () => {
      const seg = group(demoBoltGroup);
      const glow = new THREE.Mesh(cube, boltGlowMat);
      const core = new THREE.Mesh(cube, boltCoreMat);
      seg.add(glow, core);
      return { seg, glow, core };
    });
    demoBoltGroup.visible = false;
    moves.push((s, t, gx) => {
      poleRoot.visible = Math.abs(poleX - gx) < 1200;
      const boltAge = s.demoBoltAt >= 0 ? t - s.demoBoltAt / 1000 : -1;
      if (poleRoot.visible) {
        if (s.poleBent) {
          const bendAge = Math.max(0, boltAge);
          const snap = 1 - Math.exp(-bendAge * 14);
          const wobble = Math.sin(bendAge * 26) * Math.exp(-bendAge * 4.5) * 0.14;
          poleUpper.rotation.z = -0.56 * snap + wobble;
          poleFinial.material = bendAge < 2.2 ? hotTipMat : steelMat;
          smokes.forEach((m, i) => {
            const show = bendAge < 6.5;
            m.visible = show;
            if (!show) return;
            const u = (t * 0.65 + i / smokes.length) % 1;
            m.position.set(Math.sin(t * 3 + i) * 6 + u * 16, poleH * 0.56 + u * 58, 0);
            m.scale.setScalar(6 + Math.sin(u * Math.PI) * 14);
          });
        } else {
          poleUpper.rotation.z = 0;
          poleFinial.material = steelMat;
          smokes.forEach((m) => { m.visible = false; });
        }
      }

      const showBolt = storm && boltAge >= 0 && boltAge < 0.4;
      demoBoltGroup.visible = !!showBolt;
      if (showBolt && storm) {
        const x0 = storm.centre.x;
        const y0 = -storm.centre.y - 16;
        const x1 = poleX;
        const y1 = poleGroundY + poleH;
        const fade = 1 - boltAge / 0.4;
        boltCoreMat.opacity = fade;
        boltGlowMat.opacity = 0.52 * fade;
        for (let i = 0; i < boltSegments.length; i++) {
          const u0 = i / boltSegments.length;
          const u1 = (i + 1) / boltSegments.length;
          const k0 = i === 0 ? 0 : Math.sin(i * 4.3 + s.demoBoltAt) * 18;
          const k1 = i === boltSegments.length - 1 ? 0 : Math.sin((i + 1) * 4.3 + s.demoBoltAt) * 18;
          const ax = x0 + (x1 - x0) * u0 + k0;
          const ay = y0 + (y1 - y0) * u0;
          const bx = x0 + (x1 - x0) * u1 + k1;
          const by = y0 + (y1 - y0) * u1;
          const len = Math.hypot(bx - ax, by - ay);
          const { seg, glow, core } = boltSegments[i];
          seg.position.set((ax + bx) / 2, (ay + by) / 2, 22);
          seg.rotation.z = Math.atan2(by - ay, bx - ax);
          glow.scale.set(len + 4, 18, 3);
          core.scale.set(len + 2, 6, 4);
        }
      }
    });

    // Celebratory snow-dusted timber victory kicker right before the Practice Sun!
    const kickX = SUNNY.kickerX;
    const kicker = group(root, kickX, -sim.heightAt(kickX) - 4, -4);
    kicker.rotation.z = -sim.slopeAt(kickX);
    contactShadow(kicker, 74, 42, 3);
    shape(kicker, 0x5c422c, -2, -2, 0, 56, 12, 38, 0.08);
    shape(kicker, white, -4, 4, 0, 58, 14, 44, 0.14, sphere);
    shape(kicker, darkWood, 2, 7, 0, 48, 8, 34, 0.24);
    shape(kicker, wood, 4, 11, 0, 46, 5, 36, 0.24);
    shape(kicker, honey, 18, 15.5, 0, 12, 3, 37, 0.24);
    for (const [fx, fy, c] of [[-18, 10, cherry], [-10, 11, honey], [20, 17, white]] as const) {
      shape(kicker, c, fx, fy, 17, 5.5, 5.5, 5, 0, sphere);
    }
    moves.push((s, t, gx) => {
      kicker.visible = Math.abs(kickX - gx) < 1100;
      if (!kicker.visible) return;
      const age = s.kickerAt >= 0 ? t - s.kickerAt / 1000 : -1;
      const bounce = age >= 0 && age < 0.45 ? Math.sin(age * 28) * Math.exp(-age * 6) * 0.3 : 0;
      kicker.scale.set(1 - bounce * 0.4, 1 + bounce, 1);
    });

    // ------------------------------------------------------------------ Pooled 3D Debris (64 shared meshes, zero allocations)
    const debris = Array.from({ length: 64 }, () => shape(root, wood, 0, 0, 0, 1, 1, 1));
    const woodMat = debris[0].material;
    const darkWoodMat = part(cube, darkWood, { outline: false }).material;
    const paintYellowMat = part(cube, honey, { outline: false }).material;
    const paintInkMat = part(cube, ink, { outline: false }).material;
    const rockDarkMat = part(rockGeo, rockDark, { outline: false }).material;
    const rockLightMat = part(rockGeo, rockLight, { outline: false }).material;
    const fruitMat = part(sphere, cherry, { outline: false }).material;
    const leafGreenMat = part(shard, grass, { outline: false }).material;
    const leafGoldMat = part(shard, honey, { outline: false }).material;

    moves.push((s, t) => {
      for (let i = 0; i < debris.length; i++) {
        const mesh = debris[i];
        const bit = s.debris[i];
        mesh.visible = !!bit;
        if (!bit) continue;
        const age = Math.max(0, t * 1000 - bit.born);
        const frac = THREE.MathUtils.clamp(age / bit.life, 0, 1);
        const fade = frac > 0.7 ? Math.max(0.01, (1 - frac) / 0.3) : 1;
        const sz = bit.size * fade;
        mesh.position.set(bit.x, -bit.y, 18 + (bit.seed - 0.5) * 16);
        mesh.rotation.set(bit.kind === 'spark' ? 0 : bit.angle * 0.55, bit.kind === 'spark' ? 0 : bit.seed * 6.28, bit.angle);
        if (bit.kind === 'rock') {
          mesh.geometry = rockGeo;
          mesh.scale.set(14 * sz, 12 * sz, 11 * sz);
          mesh.material = bit.seed > 0.5 ? rockDarkMat : rockLightMat;
        } else if (bit.kind === 'spark') {
          mesh.geometry = shard;
          mesh.rotation.set(0, 0, bit.angle - Math.PI / 2);
          mesh.scale.set(5.5 * sz, 22 * sz * (1 - frac * 0.55), 4 * sz);
          mesh.material = sparkMat;
        } else if (bit.kind === 'water') {
          mesh.geometry = sphere;
          mesh.scale.set(9 * sz, 11 * sz, 8 * sz);
          mesh.material = waterMat;
        } else if (bit.kind === 'fruit') {
          mesh.geometry = sphere;
          mesh.scale.setScalar(10 * sz);
          mesh.material = fruitMat;
        } else if (bit.kind === 'leaf') {
          mesh.geometry = shard;
          mesh.scale.set(9 * sz, 14 * sz, 3.5 * sz);
          mesh.material = bit.seed > 0.45 ? leafGreenMat : leafGoldMat;
        } else if (bit.kind === 'paint') {
          mesh.geometry = cube;
          mesh.scale.set(22 * sz, 6 * sz, 4 * sz);
          mesh.material = bit.seed > 0.4 ? paintYellowMat : paintInkMat;
        } else {
          mesh.geometry = cube;
          mesh.scale.set((20 + bit.seed * 10) * sz, 5 * sz, 6 * sz);
          mesh.material = bit.seed > 0.5 ? woodMat : darkWoodMat;
        }
      }
    });
  }

  update(sim: Sim, title: boolean, alpha = 1) {
    const s = sim.sunny;
    if (this.run !== s || this.generation !== (s?.generation ?? -1)) {
      this.generation = s?.generation ?? -1;
      this.root.clear();
      this.moves.length = 0;
      this.run = s;
      if (s) this.build(sim, s);
    }
    this.root.visible = !!s && !title;
    if (!s || title) return;
    const g = sim.gary;
    const stepSq = (g.x - g.previousX) ** 2 + (g.y - g.previousY) ** 2;
    const a = stepSq < 2500 ? alpha : 1;
    const gx = THREE.MathUtils.lerp(g.previousX, g.x, a);
    const t = sim.now / 1000;
    for (const move of this.moves) move(s, t, gx, a);
  }

  dispose() {
    this.root.clear();
    this.moves.length = 0;
    this.scene.remove(this.root);
  }
}
