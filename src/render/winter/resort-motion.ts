import * as THREE from 'three';
import type { WinterRun } from '../../sim/winter';
import { resort } from '../../sim/levels/resort';
import { WIPEOUT } from '../../sim/config';
import {
  BOX_GEO as cube,
  CONE_GEO as cone,
  DODEC_GEO as rockChip,
  ICO_GEO as snow,
  PLANE_GEO as waterPlaneGeo,
  makeGroup as group,
} from '../mountain-kit';
import {
  bubbleMat,
  cherry,
  crackGlowMat,
  fangGlowMat,
  fangMidMat,
  frost,
  glassBackMat,
  glassFrontMat,
  honey,
  ink,
  lake,
  mistMat,
  rippleMat,
  shard,
  splashMat,
  tipWhiteMat,
  waveBellyMat,
  waveCrestMat,
  wavePlumeMat,
  white,
  beam,
  shape,
  type WinterContext,
} from './materials';

export function buildFrozenRiver(ctx: WinterContext) {
  const { root, moves } = ctx;
    // Frozen River: full-depth gradient water column down to the riverbed (y = -580),
    // snow-overhung rocky banks on both lips, and varied fractured crust tiles.
    const river = resort.river;
    const current = group(root, river.x, -river.y, 0);
    const span = river.end - river.x;
    const riverDepth = 582;
    const rBack = new THREE.Mesh(waterPlaneGeo, glassBackMat);
    rBack.position.set(span / 2, -riverDepth / 2 - 4, -56);
    rBack.scale.set(span + 8, riverDepth, 1);
    const rFront = new THREE.Mesh(waterPlaneGeo, glassFrontMat);
    rFront.position.set(span / 2, -riverDepth / 2 - 4, 48);
    rFront.scale.set(span + 4, riverDepth, 1);
    current.add(rBack, rFront);
    for (const [bx, dir] of [[-12, 1], [span + 12, -1]] as const) {
      shape(current, 0x2a5678, bx, -riverDepth / 2, -10, 34, riverDepth, 128);
      shape(current, frost, bx + dir * 10, -8, 0, 42, 18, 126);
      shape(current, white, bx + dir * 6, 4, 4, 38, 11, 130, -dir * .08, snow);
      for (let k = 0; k < 3; k++) {
        const ih = 26 + k * 14;
        const ic = new THREE.Mesh(shard, k % 2 ? fangGlowMat : tipWhiteMat);
        ic.position.set(bx + dir * (16 + k * 6), -18 - ih * .5, (k - 1) * 26);
        ic.scale.set(11, ih, 11);
        ic.rotation.z = Math.PI + dir * .08;
        current.add(ic);
      }
    }
    // Continuous translucent ice crust spanning the Frozen River with branching spiderweb cracks
    // and hinged jagged slabs that tilt/drop with ice shards when Gary breaks through!
    const crust = group(current);
    const slabCount = 4;
    const slabW = span / slabCount;
    const riverSlabs = Array.from({ length: slabCount }, (_, si) => {
      const cx = (si + .5) * slabW;
      const sg = group(crust, cx, -6, 0);
      const slabMatCol = si % 2 ? 0xc2ecff : 0xd5f4ff;
      shape(sg, slabMatCol, 0, 0, 0, slabW + 2, 13, 122);
      // Thin frosted snow top lip + translucent deep-blue underside edge.
      shape(sg, 0xf2fbff, 0, 6.2, 42, slabW - 10, 2.2, 26);
      shape(sg, 0x3f95bf, 0, -7, 56, slabW, 4, 10);
      // Branching hairline spiderweb fractures across top surface & front cutaway face.
      const cracks: { x: number; y: number; z: number; len: number; w: number; rz: number; ry: number; front: boolean }[] = [
        { x: (si % 2 ? -8 : 10), y: 7.2, z: 0, len: 48, w: 1.9, rz: 0, ry: Math.PI / 2 + (si % 2 ? .28 : -.24), front: false },
        { x: (si % 2 ? 8 : -10), y: 7.2, z: 28, len: 36, w: 1.4, rz: 0, ry: .54 * (si % 2 ? -1 : 1), front: false },
        { x: -16, y: 7.2, z: -22, len: 42, w: 1.3, rz: 0, ry: -.46, front: false },
        { x: 18, y: 7.2, z: -16, len: 34, w: 1.2, rz: 0, ry: .72, front: false },
        { x: -12 + si * 5, y: 1, z: 61.5, len: 13, w: 1.7, rz: -1.18, ry: 0, front: true },
        { x: -6 + si * 5, y: -4, z: 61.5, len: 11, w: 1.3, rz: -2.06, ry: 0, front: true },
      ];
      const glowBars = cracks.map((c) => {
        const cg = group(sg, c.x, c.y, c.z);
        cg.rotation.set(0, c.ry, c.rz);
        if (c.front) {
          shape(cg, 0x164a72, 0, 0, 0, c.len, c.w, .9);
        } else {
          shape(cg, 0x164a72, 0, 0, 0, c.len, .55, c.w);
        }
        const gl = new THREE.Mesh(cube, crackGlowMat);
        gl.scale.set(c.len * .92, c.front ? c.w * .46 : .35, c.front ? .65 : c.w * .55);
        gl.position.set(c.front ? 1.1 : 0, c.front ? 0 : .18, c.front ? .2 : c.w * .7);
        cg.add(gl);
        return gl;
      });
      // Hanging underside icicle teeth so the slab reads thick & glacial when plunging.
      for (const ix of [-slabW * .26, slabW * .22]) {
        const ic = new THREE.Mesh(shard, fangGlowMat);
        ic.position.set(ix, -16, 18);
        ic.scale.set(14, 22, 12);
        ic.rotation.z = Math.PI + (si % 2 ? .08 : -.08);
        sg.add(ic);
      }
      return { sg, cx, side: si < slabCount / 2 ? -1 : 1, glowBars };
    });
    const riverShards = Array.from({ length: 10 }, (_, i) => {
      const m = new THREE.Mesh(shard, i % 2 ? fangGlowMat : tipWhiteMat);
      m.visible = false;
      current.add(m);
      return { m, ox: span * (.12 + (i / 10) * .76), vx: (i - 4.5) * 42, vy: 110 + (i % 4) * 38 };
    });
    moves.push((s, t, gx) => {
      if (!s.brokenRiver) {
        crust.visible = true;
        const near = gx > river.x - 140 && gx < river.end + 60;
        const shudder = near ? Math.sin(t * 48) * 1.1 : 0;
        riverSlabs.forEach((r, si) => {
          r.sg.position.set(r.cx, -6 + shudder * (si === 1 || si === 2 ? 1 : .4), 0);
          r.sg.rotation.set(0, 0, 0);
          r.sg.scale.set(1, 1, 1);
          r.glowBars.forEach(gl => { gl.visible = near; });
        });
        riverShards.forEach(sh => { sh.m.visible = false; });
        return;
      }
      const age = Math.max(0, t - s.riverBrokenAt / 1000);
      const active = Number.isFinite(s.riverBrokenAt) && age < 1.05;
      crust.visible = active;
      if (!active) return;
      riverSlabs.forEach((r, si) => {
        const delay = (si === 1 || si === 2 ? 0 : .08);
        const u = Math.max(0, age - delay);
        r.sg.position.set(r.cx + r.side * u * 28, -6 - 380 * u * u, 0);
        r.sg.rotation.z = r.side * u * (si === 1 || si === 2 ? 1.35 : .85);
        r.sg.rotation.x = (si % 2 ? .4 : -.3) * u;
        r.sg.scale.setScalar(Math.max(.05, 1 - u * .85));
      });
      riverShards.forEach((sh) => {
        sh.m.visible = age < .85;
        if (!sh.m.visible) return;
        sh.m.position.set(sh.ox + sh.vx * age, 4 + sh.vy * age - 460 * age * age, 34);
        sh.m.rotation.set(age * 5, age * 3, age * 6);
        sh.m.scale.set(12 * (1 - age * .9), 22 * (1 - age * .9), 8 * (1 - age * .9));
      });
    });

}

export function buildLake(ctx: WinterContext, w: WinterRun) {
  const { root, moves } = ctx;
    // Detailed glacial Lake Hypothermia: seamless full-depth gradient water reaching the snowy floor
    // (no floating mid-air shelf, no black bed slab), grounded cobbles & kelp, vibrant hero fish,
    // bobbing warning buoy, and varied ice floe fractures.
    const lakeW = lake.width * lake.count;
    const lakeDepth = 280; // floor is y = 4680 vs lake.y = 4400
    const lakeGroup = group(root, lake.x, -lake.y, 0);
    for (let i = 0; i < 9; i++) {
      const rx = 38 + i * (lakeW - 76) / 8 + Math.sin(i * 3.1) * 18;
      const rw = 46 + (i % 3) * 20;
      const rh = 24 + ((i * 5) % 3) * 14;
      shape(lakeGroup, i % 2 ? 0x1e4066 : 0x2c5680, rx, -lakeDepth + rh * .38, -32 - (i % 3) * 14, rw, rh, rw * .8, i * .6, rockChip);
    }
    // Rich underwater kelp/pondweed clusters (multi-blade swaying fronds behind Gary).
    const kelps: { mesh: THREE.Object3D; phase: number }[] = [];
    for (let i = 0; i < 7; i++) {
      const kx = 64 + i * (lakeW - 128) / 6;
      const cluster = group(lakeGroup, kx, -lakeDepth + 6, -34 + (i % 2) * 18);
      const blades = 2 + (i % 2);
      for (let b = 0; b < blades; b++) {
        const bh = 54 + ((i + b) % 3) * 28;
        const frond = shape(cluster, (i + b) % 2 ? 0x116670 : 0x1f8e88, (b - 0.5) * 12, bh * 0.48, b * 4, 11, bh, 5, (b - 0.5) * 0.2, shard);
        kelps.push({ mesh: frond, phase: i * 1.3 + b * 0.7 });
      }
    }
    // Rocky back-wall shelf ledges + under-ice stalactites adding glacial depth.
    for (let i = 0; i < 4; i++) {
      const sx = 95 + i * (lakeW - 190) / 3;
      shape(lakeGroup, 0x1a3b5c, sx, -142 - (i % 2) * 44, -48, 128 + (i % 2) * 42, 22, 28, (i % 2 ? 0.08 : -0.06), rockChip);
      for (let k = 0; k < 2; k++) {
        const st = new THREE.Mesh(shard, fangMidMat);
        st.position.set(sx + (k - 0.5) * 48, -162 - (i % 2) * 44, -46);
        st.scale.set(14, 34 + k * 14, 12);
        st.rotation.z = Math.PI;
        lakeGroup.add(st);
      }
    }
    // Slapstick sunken ski-resort props resting behind Gary on the lakebed cobbles (lost ski boot + bent ski pole).
    const lostBoot = group(lakeGroup, lakeW * 0.28, -lakeDepth + 24, -34);
    shape(lostBoot, cherry, 0, 12, 0, 16, 28, 18, 0.35);
    shape(lostBoot, ink, 12, 3, 2, 24, 12, 18, 0.35);
    const lostPole = group(lakeGroup, lakeW * 0.62, -lakeDepth + 28, -32);
    beam(lostPole, honey, -24, -8, 22, 26, 0, 4.5);
    shape(lostPole, ink, 14, 16, 0, 14, 14, 5, 0.5, snow);
    // Diagonal sunlit caustic light shaft pouring down through the open-water hole.
    const holeX = ((resort.openWater[0] ?? 3) + .5) * lake.width;
    const beamShaft = new THREE.Mesh(waterPlaneGeo, mistMat);
    beamShaft.position.set(holeX - 28, -lakeDepth * 0.45, -18);
    beamShaft.scale.set(110, lakeDepth * 0.92, 1);
    beamShaft.rotation.z = -0.22;
    lakeGroup.add(beamShaft);
    // Icy snow-overhung shoreline ledges on both banks descending cleanly to the floor
    for (const [bx, dir] of [[-10, 1], [lakeW + 10, -1]] as const) {
      shape(lakeGroup, 0x286794, bx, -lakeDepth / 2, -16, 34, lakeDepth + 4, 146);
      shape(lakeGroup, frost, bx + dir * 10, -6, 0, 38, 18, 128);
      shape(lakeGroup, white, bx + dir * 6, 5, 2, 34, 10, 132, -dir * .08, snow);
      for (let k = 0; k < 3; k++) {
        const ih = 24 + k * 14;
        const ic = new THREE.Mesh(shard, k % 2 ? fangGlowMat : tipWhiteMat);
        ic.position.set(bx + dir * (16 + k * 6), -16 - ih * .5, (k - 1) * 26);
        ic.scale.set(11, ih, 11);
        ic.rotation.z = Math.PI + dir * .08;
        lakeGroup.add(ic);
      }
    }
    // Single seamless glacial gradient from surface meniscus (-4) down to snowy basin floor (-284)
    const lakeWaterBack = new THREE.Mesh(waterPlaneGeo, glassBackMat);
    lakeWaterBack.position.set(lakeW / 2, -lakeDepth / 2 - 4, -56);
    lakeWaterBack.scale.set(lakeW + 12, lakeDepth, 1);
    const lakeWaterFront = new THREE.Mesh(waterPlaneGeo, glassFrontMat);
    lakeWaterFront.position.set(lakeW / 2, -lakeDepth / 2 - 4, 48);
    lakeWaterFront.scale.set(lakeW + 6, lakeDepth, 1);
    lakeGroup.add(lakeWaterBack, lakeWaterFront);
    // Animated surface meniscus ripples along the top of the lake
    const ripples = Array.from({ length: 12 }, (_, i) => {
      const m = new THREE.Mesh(cube, rippleMat);
      m.scale.set(42 + (i % 3) * 18, 3.6, 6);
      lakeGroup.add(m);
      return { mesh: m, baseX: (i + .5) * (lakeW / 12), z: i % 2 ? 52 : -44, phase: i * .9 };
    });
    // Rising trapped air bubbles drifting up from the lakebed cobbles
    const bubbles = Array.from({ length: 10 }, (_, i) => {
      const m = new THREE.Mesh(snow, bubbleMat);
      const r = 5 + (i % 3) * 3.5;
      m.scale.setScalar(r);
      lakeGroup.add(m);
      return { mesh: m, baseX: 45 + ((i * 83) % (lakeW - 90)), z: (i % 3 - 1) * 24, speed: .22 + (i % 4) * .06, phase: i * .37 };
    });
    // Lively school of 8 darting minnows at two depths behind Gary.
    const minnows = Array.from({ length: 8 }, (_, i) => {
      const m = group(lakeGroup, 0, -90 - (i % 4) * 34, -26 - (i % 2) * 14);
      shape(m, i % 3 === 0 ? 0x9ceeff : i % 2 ? 0x7fd8f0 : 0x5ab7d6, 0, 0, 0, 20 + (i % 3) * 5, 9, 6, 0, snow);
      shape(m, 0xbef6ff, -12, 0, 0, 11, 10, 4, -Math.PI / 2, cone);
      return { node: m, baseX: 85 + (i % 4) * 155 + (i >= 4 ? 50 : 0), amp: 48 + (i % 3) * 20, speed: 1.2 + (i % 4) * .35, phase: i * 1.35, y: -92 - (i % 4) * 34 };
    });
    // Slapstick red/white warning buoy bobbing in the open-water hole
    const buoy = group(lakeGroup, holeX, -8, -14);
    shape(buoy, cherry, 0, 10, 0, 18, 22, 18, 0, snow);
    shape(buoy, white, 0, 12, 0, 20, 6, 20);
    beam(buoy, ink, 0, 20, 0, 42, 0, 3);
    shape(buoy, honey, 0, 44, 0, 9, 9, 9, 0, snow);
    // Hero golden-orange alpine fish placed cleanly near the sunlit front plane so colors stay vibrant
    const fish = group(lakeGroup, 520, -68, 56);
    shape(fish, 0xff9b26, 0, 0, 0, 42, 22, 14, 0, snow);
    const fishTail = shape(fish, cherry, -22, 0, 0, 24, 20, 6, -Math.PI / 2, cone);
    shape(fish, cherry, 4, 11, 0, 16, 10, 4, .35, shard);
    shape(fish, white, 12, 4, 6.5, 7, 7, 3, 0, snow);
    shape(fish, ink, 13.5, 4, 8, 3.8, 3.8, 3, 0, snow);
    moves.push((_s, t, x) => {
      lakeGroup.visible = x > lake.x - 1300 && x < lake.x + lakeW + 1300;
      if (!lakeGroup.visible) return;
      const fx = lakeW * .68 + Math.sin(t * 1.45) * 115;
      const vx = Math.cos(t * 1.45);
      fish.position.set(fx, -68 + Math.sin(t * 3.1) * 14, 56);
      fish.scale.x = vx >= 0 ? 1 : -1;
      fish.rotation.z = Math.cos(t * 3.1) * .18;
      fishTail.rotation.y = Math.sin(t * 13) * .42;
      buoy.position.y = -6 + Math.sin(t * 2.8) * 5;
      buoy.rotation.z = Math.sin(t * 2.1 + .6) * .22;
      for (const r of ripples) {
        r.mesh.position.set(r.baseX + Math.sin(t * 1.7 + r.phase) * 14, -4 + Math.sin(t * 3.4 + r.phase) * 2.2, r.z);
      }
      for (const b of bubbles) {
        const u = (t * b.speed + b.phase) % 1;
        b.mesh.position.set(b.baseX + Math.sin(t * 3.2 + b.phase * 6) * 9, -264 + u * 250, b.z);
        const s = Math.sin(u * Math.PI);
        b.mesh.scale.setScalar((4 + (b.phase * 10 % 4)) * (.35 + s * .8));
      }
      for (const m of minnows) {
        const dir = Math.cos(t * m.speed + m.phase);
        m.node.position.set(m.baseX + Math.sin(t * m.speed + m.phase) * m.amp, m.y + Math.sin(t * 2.4 + m.phase) * 7, m.node.position.z);
        m.node.scale.x = dir >= 0 ? 1 : -1;
      }
      for (const k of kelps) {
        k.mesh.rotation.z = Math.sin(t * 1.9 + k.phase) * .2;
      }
    });

    // Progressive cracking ice floes: two-half slab geometry, continuously growing fracture spiderweb,
    // pre-break frost flash + shudder, and animated split-apart sink & splash when shattered!
    for (let fi = 0; fi < w.floes.length; fi++) {
      const f = w.floes[fi];
      const node = group(root, f.x, -lake.y, 0);
      const halfW = (lake.width - 3) / 2;
      const halves = [-1, 1].map((side) => {
        const half = group(node, 0, 0, 0);
        const cx = side * (halfW / 2 + .5);
        // Deep cyan translucent ice body + bright frost deck + snow-rimmed front edge
        shape(half, 0x249fd0, cx, -15, 0, halfW, 17, 114);
        shape(half, 0x62ccf0, cx, -7.5, 58, halfW - 1, 9, 4);
        shape(half, frost, cx, -3.2, 0, halfW + .6, 6.2, 120);
        shape(half, white, cx, -1.2, 58.8, halfW - 4, 3.2, 4.2);
        // Underside hanging icicle teeth so each floe looks thick and glacial
        const ic = new THREE.Mesh(shard, fangGlowMat);
        ic.position.set(cx + side * 6, -29 - (fi % 2) * 5, 22 * side);
        ic.scale.set(14, 18 + (fi % 3) * 6, 12);
        ic.rotation.z = Math.PI + side * .1;
        half.add(ic);
        return { half, side };
      });

      // Jagged branching spiderweb fracture network radiating from impact center (tapered zig-zag segments).
      const crackSpec: { x: number; y: number; z: number; len: number; w: number; rz: number; ry: number; front: boolean; start: number; end: number }[] = [
        // Main jagged fault zigzagging across top surface
        { x: 0, y: .14, z: 0, len: 34, w: 2.2, rz: 0, ry: Math.PI / 2 + .24, front: false, start: .04, end: .26 },
        { x: 8, y: .14, z: 24, len: 38, w: 1.8, rz: 0, ry: Math.PI / 2 - .32, front: false, start: .14, end: .38 },
        { x: -6, y: .14, z: -26, len: 36, w: 1.6, rz: 0, ry: Math.PI / 2 + .36, front: false, start: .2, end: .46 },
        // Front cross-section lightning forks racing downward
        { x: -2, y: -5, z: 60.6, len: 13, w: 2.1, rz: -1.1, ry: 0, front: true, start: .06, end: .32 },
        { x: 3, y: -13, z: 60.6, len: 14, w: 1.7, rz: -2.02, ry: 0, front: true, start: .18, end: .46 },
        { x: -1, y: -21, z: 60.6, len: 12, w: 1.3, rz: -1.24, ry: 0, front: true, start: .32, end: .6 },
        // Radial branching spurs across top deck
        { x: -16, y: .14, z: 10, len: 42, w: 1.4, rz: 0, ry: .52, front: false, start: .26, end: .58 },
        { x: -34, y: .14, z: 22, len: 24, w: 1.0, rz: 0, ry: .96, front: false, start: .42, end: .72 },
        { x: 18, y: .14, z: -6, len: 44, w: 1.4, rz: 0, ry: -.48, front: false, start: .34, end: .66 },
        { x: 34, y: .14, z: -18, len: 24, w: 1.0, rz: 0, ry: -.92, front: false, start: .5, end: .8 },
        // Secondary side edge cracks & final cross-stress shear
        { x: -21, y: -7.5, z: 60.6, len: 16, w: 1.4, rz: -.96, ry: 0, front: true, start: .46, end: .78 },
        { x: 22, y: -8.5, z: 60.6, len: 16, w: 1.4, rz: -2.18, ry: 0, front: true, start: .56, end: .88 },
        { x: 0, y: .14, z: 32, len: 74, w: 1.6, rz: 0, ry: .06, front: false, start: .68, end: .98 },
      ];
      const crackMeshes = crackSpec.map((c) => {
        const g = group(node, c.x, c.y, c.z);
        g.rotation.set(0, c.ry, c.rz);
        // Flush deep glacier-navy hairline fissure (flat on top or flush on front face — never a thick rod)
        const dark = c.front
          ? shape(g, 0x164a72, 0, 0, 0, c.len, c.w, .9)
          : shape(g, 0x164a72, 0, 0, 0, c.len, .55, c.w);
        // Thin crystalline cyan-white refraction highlight hugging the fissure edge
        const glow = new THREE.Mesh(cube, crackGlowMat);
        if (c.front) {
          glow.position.set(1.2, 0, .2);
          glow.scale.set(c.len * .92, c.w * .48, .65);
        } else {
          glow.position.set(0, .16, c.w * .72);
          glow.scale.set(c.len * .94, .35, c.w * .55);
        }
        g.add(glow);
        return { g, dark, glow, start: c.start, end: c.end };
      });
      // Thin center fault flash seam that gleams icy-white when the floe is about to give way
      const stressBar = new THREE.Mesh(cube, crackGlowMat);
      stressBar.position.set(0, .32, 0);
      stressBar.scale.set(3.5, .7, 118);
      stressBar.visible = false;
      node.add(stressBar);

      // Water splash droplets that burst up when this floe shatters
      const splashGroup = group(root, f.x, -lake.y, 26);
      const splashDrops = Array.from({ length: 7 }, (_, i) => {
        const m = new THREE.Mesh(snow, splashMat);
        splashGroup.add(m);
        return { m, vx: (i - 3) * 26 + (i % 2 ? 7 : -7), vy: 95 + (3 - Math.abs(i - 3)) * 28, r: 9 + (i % 3) * 5 };
      });
      splashGroup.visible = false;

      moves.push((_s, t, x) => {
        const near = Math.abs(f.x - x) < 1100;
        const breakAge = f.broken && f.brokenAt >= 0 ? t - f.brokenAt / 1000 : -1;
        const breaking = breakAge >= 0 && breakAge < .88;
        node.visible = near && (!f.broken || breaking);
        splashGroup.visible = near && breakAge >= 0 && breakAge < .58;

        if (splashGroup.visible) {
          splashGroup.position.set(f.x, -lake.y, 26);
          const u = breakAge / .58;
          for (const d of splashDrops) {
            d.m.position.set(d.vx * breakAge, Math.max(-18, d.vy * breakAge - 260 * breakAge * breakAge), 0);
            d.m.scale.setScalar(Math.max(.1, d.r * (1 - u * .85)));
          }
        }
        if (!node.visible) return;

        node.position.x = f.x;
        if (breaking) {
          // Hinged split-apart & sink into the icy water!
          node.position.y = -lake.y - f.offset;
          node.rotation.z = 0;
          stressBar.visible = false;
          for (const c of crackMeshes) c.g.visible = false;
          const sink = breakAge * breakAge * 215;
          const fade = Math.max(.05, 1 - Math.max(0, (breakAge - .42) / .46));
          for (const { half, side } of halves) {
            half.position.set(side * (6 + breakAge * 26), -sink, 0);
            half.rotation.z = side * breakAge * 1.45;
            half.scale.setScalar(fade);
          }
          return;
        }

        // Intact (or cracking) floe: subtle shudder as cracks approach critical failure
        const crit = THREE.MathUtils.clamp((f.cracks - .62) / .38, 0, 1);
        const shudderX = crit > 0 ? Math.sin(t * 54 + fi * 2) * crit * 2.4 : 0;
        const shudderY = crit > 0 ? Math.cos(t * 46 + fi) * crit * 1.8 : 0;
        node.position.set(f.x + shudderX, -lake.y - f.offset - crit * 4 + shudderY, 0);
        node.rotation.z = -f.tilt;
        for (const { half } of halves) {
          half.position.set(0, 0, 0);
          half.rotation.z = 0;
          half.scale.setScalar(1);
        }
        for (const c of crackMeshes) {
          const p = THREE.MathUtils.clamp((f.cracks - c.start) / Math.max(.01, c.end - c.start), 0, 1);
          c.g.visible = p > 0;
          if (!c.g.visible) continue;
          // Grow smoothly along the crack axis and widen slightly under heavy stress
          c.g.scale.set(p, .55 + p * .6 + crit * .45, .6 + p * .5);
          c.glow.visible = p > .25;
        }
        stressBar.visible = crit > .15;
        if (stressBar.visible) {
          const pulse = .5 + .5 * Math.sin(t * 28 + fi);
          stressBar.scale.set(3 + crit * 7 * (.6 + pulse * .6), 2.4, 118 * crit);
        }
      });
    }

}

export function buildAvalanche(ctx: WinterContext) {
  const { root, sim, moves } = ctx;
    // Layered curling alpine avalanche wave: dark icy underbelly + bright forward-curling crest lip
    // + tall translucent backlit powder plume + forward spindrift streaks + mixed resort debris.
    const wall = group(root);
    const belly = Array.from({ length: 8 }, (_, i) => {
      const m = new THREE.Mesh(snow, waveBellyMat);
      m.position.z = -56 - (i % 2) * 16;
      wall.add(m);
      return m;
    });
    const crest = Array.from({ length: 10 }, (_, i) => {
      const m = new THREE.Mesh(snow, waveCrestMat);
      m.position.z = -42 - (i % 3) * 14;
      wall.add(m);
      return m;
    });
    const plumes = Array.from({ length: 10 }, (_, i) => {
      const m = new THREE.Mesh(snow, wavePlumeMat);
      m.position.z = -84 - (i % 2) * 28;
      wall.add(m);
      return m;
    });
    const streaks = Array.from({ length: 8 }, () => {
      const m = new THREE.Mesh(cube, splashMat);
      wall.add(m);
      return m;
    });
    const rocks = Array.from({ length: 5 }, (_, i) => shape(wall, i % 2 ? ink : 0x627493, 0, 0, -24, 43, 37, 36, 0, rockChip));
    const waveDebris = Array.from({ length: 6 }, (_, i) => {
      const m = i % 3 === 0
        ? shape(wall, 0x175f63, 0, 0, -22, 34, 52, 22, 0, cone)
        : i % 3 === 1
          ? shape(wall, cherry, 0, 0, -20, 62, 11, 8)
          : shape(wall, honey, 0, 0, -22, 54, 7, 7);
      return m;
    });
    const rescue = group(root);
    shape(rescue, ink, 0, 0, 0, 90, 13, 4);
    const time = shape(rescue, cherry, 0, 0, 4, 83, 8, 3);
    moves.push((s, t) => {
      const wave = s.wave;
      const dissAge = wave?.state === 'dissipated' && Number.isFinite(wave.dissipatedAt)
        ? t - wave.dissipatedAt / 1000
        : -1;
      const dissipating = dissAge >= 0 && dissAge < 2.25;
      wall.visible = wave?.state === 'flowing' || dissipating;
      if (wave && wall.visible) {
        const diss = dissipating ? THREE.MathUtils.clamp(dissAge / 2.25, 0, 1) : 0;
        const emerge = !dissipating && Number.isFinite(wave.flowStartedAt)
          ? THREE.MathUtils.smoothstep(t - wave.flowStartedAt / 1000, 0, .48)
          : 1;
        const surgeX = dissipating ? 125 * (1 - Math.exp(-dissAge * 2.1)) : 0;
        const fade = dissipating ? 1 - THREE.MathUtils.smoothstep(diss, .18, 1) : 1;
        const env = (0.28 + 0.72 * emerge) * fade;
        wavePlumeMat.opacity = 0.62 * fade * emerge;
        // 1) Dark dense underbelly hugging the ground.
        belly.forEach((b, i) => {
          const x = wave.frontX + surgeX - 42 - i * (68 + diss * 20);
          const sz = Math.max(.5, (128 + (i % 3) * 28 + Math.sin(t * 10 + i * 1.9) * 14) * env);
          b.position.set(x, -wave.flowY(x) + sz * .2 - diss * diss * 92, b.position.z);
          b.scale.set(sz * (1.28 + diss * .35), sz * .72, sz);
          b.rotation.z = -(t * 2.8) - i * 1.2;
        });
        // 2) Bright forward-curling crest lip arcing ahead over the slope.
        crest.forEach((c, i) => {
          const arcFwd = i < 3 ? 28 - i * 8 : 0;
          const x = wave.frontX + surgeX + arcFwd - 18 - i * (58 + diss * 18);
          const base = 148 + (i % 4) * 26 + Math.sin(t * 13 + i * 1.3) * 18;
          const sz = Math.max(.5, base * env * (1 + diss * .16));
          const lift = (i < 3 ? 125 + i * 24 : 108 + (i % 3) * 42) * emerge - diss * diss * 108;
          c.position.set(x, -wave.flowY(x) + lift, c.position.z);
          c.scale.set(sz * (1.22 + diss * .4), sz * Math.max(.2, .86 - diss * .3), sz);
          c.rotation.z = -(t * (3.6 + (i % 3) * .6)) - i;
        });
        // 3) Tall translucent backlit powder plume billowing behind the crest.
        plumes.forEach((p, i) => {
          const x = wave.frontX + surgeX - 115 - i * (72 + diss * 24);
          const sz = Math.max(.5, (215 + i * 24 + Math.sin(t * 6 + i) * 16) * (0.35 + 0.65 * emerge) * fade * (1 + diss * .28));
          p.position.set(x, -wave.flowY(x) + (195 + (i % 3) * 58) * emerge + diss * 82, p.position.z);
          p.scale.set(sz * (1.35 + diss * .32), sz * .92, sz);
          p.rotation.z = -(t * 1.1) - i;
        });
        // Forward wind/spindrift streaks whipping past the leading edge toward Gary.
        streaks.forEach((st, i) => {
          st.visible = !dissipating;
          if (!st.visible) return;
          const u = (t * 2.8 + i / streaks.length) % 1;
          const x = wave.frontX + 20 + u * 260;
          st.position.set(x, -wave.flowY(x) + 34 + (i % 4) * 44, 18 + (i % 2) * 14);
          st.scale.set((54 + (i % 3) * 28) * emerge, 4.5, 4);
          st.rotation.z = -sim.slopeAt(x) * .8;
        });
        rocks.forEach((rock, i) => {
          const baseX = wave.frontX - 80 - i * 102;
          if (dissipating) {
            const rx = baseX + dissAge * (165 + i * 28);
            const ry = -wave.flowY(baseX) + 55 + dissAge * (90 - i * 12) - 270 * dissAge * dissAge;
            rock.position.set(rx, ry, -28);
            rock.scale.setScalar(Math.max(.1, (1 - diss) * (43 - i * 2)));
            rock.rotation.z = -t * (3 + i) * (1 - diss * .5);
          } else {
            rock.position.set(baseX, -wave.flowY(baseX) + (40 + Math.abs(Math.sin(t * 4 + i)) * 128) * emerge, -28);
            rock.scale.set(43 * env, 37 * env, 36 * env);
            rock.rotation.z = -t * (3 + i);
          }
        });
        waveDebris.forEach((db, i) => {
          const bx = wave.frontX + surgeX - 45 - i * 82;
          const lift = (78 + Math.abs(Math.sin(t * 5.2 + i * 1.7)) * 142) * emerge - diss * diss * 96;
          db.position.set(bx, -wave.flowY(bx) + lift, -20);
          db.scale.setScalar(Math.max(.1, env));
          db.rotation.set(t * 2 + i, t * 1.3, -(t * (4 + (i % 3))));
        });
      }
      const danger = Math.max(s.crushing, wave?.burial ?? 0, s.submerged / WIPEOUT.swimMs);
      rescue.visible = danger > 0 && sim.gary.alive;
      rescue.position.set(sim.gary.x, -sim.gary.y + 99, 52);
      time.scale.x = 83 * Math.max(0, 1 - danger);
      time.position.x = (time.scale.x - 83) / 2;
    });

}
