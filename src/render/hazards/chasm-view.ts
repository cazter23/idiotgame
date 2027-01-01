import * as THREE from 'three';
import type { Chasm } from '../../sim/hazards';
import { BACK_Z, FRONT_Z, toX, toY } from '../coords';
import { part, toon, toonVertexColors } from '../materials';
import { COLORS, makeCoin, makeRock } from '../models';
import type { HazardView } from './view';

/** Visual height lift (three.js units) above Chasm.coin so the shiny lure clears foreground spikes and the bottom HUD. */
const COIN_LIFT = 5.5;

// Shared clock for the chasm mist plane, updated while the chasm's coin is active.
const mistClock = { value: 0 };
const BRIDGE_POST_GEO = new THREE.CylinderGeometry(0.06, 0.07, 1.0, 6);

function makeCragRib(side: -1 | 1, width: number, height: number, depth: number, color: number, seed: number) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(0, height);
  s.lineTo(side * (width * 0.55), height);
  s.lineTo(side * (width * (0.85 + 0.1 * Math.sin(seed))), height * 0.76);
  s.lineTo(side * (width * (0.62 + 0.15 * Math.cos(seed * 1.7))), height * 0.54);
  s.lineTo(side * (width * (0.95 + 0.1 * Math.sin(seed * 2.3))), height * 0.3);
  s.lineTo(side * (width * 1.1), 0);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false });
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, toon(color));
  m.castShadow = false;
  m.receiveShadow = true;
  return m;
}

export const CHASM_VIEW: HazardView<Chasm> = {
  build(c, sim, { group, decor, onDispose }) {
    const d = c.def;
    const x1 = toX(d.x1);
    const x2 = toX(d.x2);
    const width = x2 - x1;
    const midX = (x1 + x2) / 2;
    const top = toY(d.topY);
    const floor = toY(d.floorY);
    // Camera sits at (camY + 4, z = 25) looking through the bridge at z = 0, so its sightline hits BACK_Z (-7)
    // at y ≈ top - 1.12. Keep the cavern backdrop and rear crag ribs below that line so no dark box peeks behind the handrail.
    const pitH = Math.max(0.5, top - floor - 1.18);
    const backRibH = Math.max(0.5, top - floor - 1.08);
    const midRibH = Math.max(0.5, top - floor - 0.92);

    // Vertically shaded cavern backdrop tucked cleanly below the camera's bridge sightline.
    const backGeo = new THREE.PlaneGeometry(width, pitH, 1, 6);
    const bPos = backGeo.attributes.position;
    const bCols = new Float32Array(bPos.count * 3);
    const cTop = new THREE.Color(0x362d2a);
    const cMid = new THREE.Color(0x211b19);
    const cBot = new THREE.Color(0x130f0e);
    const cOut = new THREE.Color();
    for (let i = 0; i < bPos.count; i++) {
      const t = THREE.MathUtils.clamp((bPos.getY(i) + pitH * 0.5) / Math.max(0.1, pitH), 0, 1);
      if (t < 0.55) cOut.copy(cBot).lerp(cMid, t / 0.55);
      else cOut.copy(cMid).lerp(cTop, (t - 0.55) / 0.45);
      bCols.set([cOut.r, cOut.g, cOut.b], i * 3);
    }
    backGeo.setAttribute('color', new THREE.BufferAttribute(bCols, 3));
    const backMat = toonVertexColors();
    const back = new THREE.Mesh(backGeo, backMat);
    back.position.set(midX, floor + pitH / 2, BACK_Z + 0.02);
    // Sloped dark roof apron connecting rear cavern wall to underside of bridge planks:
    // strictly below the camera's bridge sightline from above, while sealing out sky/star bleed when viewed from the pit.
    const apronZ0 = BACK_Z + 0.02;
    const apronZ1 = -1.15;
    const apronY0 = floor + pitH;
    const apronY1 = top - 0.22;
    const apronDepth = Math.hypot(apronZ1 - apronZ0, apronY1 - apronY0);
    const apronGeo = new THREE.PlaneGeometry(width + 0.06, apronDepth);
    const apronMat = toon(0x1f1918, { side: THREE.DoubleSide });
    const apron = new THREE.Mesh(apronGeo, apronMat);
    apron.position.set(midX, (apronY0 + apronY1) * 0.5, (apronZ0 + apronZ1) * 0.5);
    apron.rotation.x = Math.PI / 2 - Math.atan2(apronY1 - apronY0, apronZ1 - apronZ0);
    group.add(back, apron);
    onDispose(() => {
      backGeo.dispose();
      backMat.dispose();
      apronGeo.dispose();
      apronMat.dispose();
    });

    // Craggy rim stones flanking the chasm shoulders to soften the vertical cutaway edge.
    const rimStyle = { outline: 0.014, castShadow: false };
    const rimStones: [number, number, number, number][] = [
      [x1 - 0.12, top - 0.28, FRONT_Z - 0.25, 0.38],
      [x1 - 0.08, top - 1.05, FRONT_Z - 0.42, 0.34],
      [x2 + 0.12, top - 0.32, FRONT_Z - 0.25, 0.4],
      [x2 + 0.08, top - 1.12, FRONT_Z - 0.42, 0.33],
    ];
    rimStones.forEach(([rx, ry, rz, sc], idx) => {
      const rock = makeRock(sc, false, idx + 4, 0x5c524a, rimStyle);
      rock.position.set(rx, ry, rz);
      rock.rotation.set(0.15, idx * 1.6, idx < 2 ? -0.18 : 0.18);
      decor.add(rock);
    });

    // Two layered rocky crag wall ribs + overhanging strata shelves framing both walls organically.
    const leftBack = makeCragRib(1, 1.65, backRibH, 0.62, 0x2b2422, 1.2);
    leftBack.position.set(x1, floor, BACK_Z + 0.42);
    const rightBack = makeCragRib(-1, 1.6, backRibH, 0.62, 0x2b2422, 2.7);
    rightBack.position.set(x2, floor, BACK_Z + 0.42);
    const leftMid = makeCragRib(1, 1.18, midRibH, 0.56, 0x3b322e, 4.1);
    leftMid.position.set(x1, floor, BACK_Z + 1.1);
    const rightMid = makeCragRib(-1, 1.12, midRibH, 0.56, 0x3b322e, 5.4);
    rightMid.position.set(x2, floor, BACK_Z + 1.1);
    const leftFore = makeCragRib(1, 0.78, Math.max(0.5, midRibH - 0.35), 0.52, 0x4b403a, 7.3);
    leftFore.position.set(x1, floor, -1.55);
    const rightFore = makeCragRib(-1, 0.74, Math.max(0.5, midRibH - 0.35), 0.52, 0x4b403a, 8.9);
    rightFore.position.set(x2, floor, -1.55);
    decor.add(leftBack, rightBack, leftMid, rightMid, leftFore, rightFore);

    // Gnarled root clusters anchored to soil clods beneath both chasm lips (organic taper, no uniform squiggles).
    const rootMat = toon(0x523927);
    const clodGeo = new THREE.DodecahedronGeometry(0.24, 0);
    const rootSpecs: [number, number, number, number, number][] = [
      [x1 + 0.42, -1.35, 1.35, 0.24, 0.052],
      [x1 + 0.92, -2.05, 1.8, -0.14, 0.044],
      [x1 + 1.35, -2.55, 1.1, 0.18, 0.036],
      [x2 - 0.48, -1.45, 1.45, -0.22, 0.052],
      [x2 - 1.05, -2.2, 1.65, 0.16, 0.042],
      [x2 - 1.45, -2.65, 1.05, -0.15, 0.034],
    ];
    for (const [rx, rz, len, tilt, rad] of rootSpecs) {
      const clod = new THREE.Mesh(clodGeo, toon(0x4a382c));
      clod.scale.set(1.25, 0.65, 1.0);
      clod.position.set(rx, top - 0.12, rz);
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(tilt * 0.75, -len * 0.35, 0.08),
        new THREE.Vector3(-tilt * 0.45, -len * 0.7, -0.05),
        new THREE.Vector3(tilt * 0.3, -len, 0.03),
      ]);
      const vine = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, rad, 5), rootMat);
      vine.position.set(rx, top - 0.1, rz);
      decor.add(clod, vine);
    }

    // Subtle rising pit-mist plane placed behind the coin (z = -0.9 vs coin at z = 0.35).
    const mistH = pitH * 0.56;
    const mistGeo = new THREE.PlaneGeometry(width - 0.08, mistH);
    const mistMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uTime: mistClock },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          float vertical = (1.0 - smoothstep(0.05, 0.96, vUv.y));
          float wispA = 0.5 + 0.5 * sin(vUv.x * 7.5 + uTime * 0.55 + vUv.y * 2.2);
          float wispB = 0.5 + 0.5 * sin(vUv.x * 13.0 - uTime * 0.4 + 1.7);
          float alpha = vertical * (0.45 + 0.55 * wispA * 0.65 + 0.35 * wispB) * 0.24;
          gl_FragColor = vec4(vec3(0.557, 0.647, 0.729), alpha);
          #include <colorspace_fragment>
        }`,
    });
    const mist = new THREE.Mesh(mistGeo, mistMat);
    mist.position.set(midX, floor + mistH * 0.5 + 0.15, -0.9);
    mist.renderOrder = 1;
    group.add(mist);
    onDispose(() => {
      mistGeo.dispose();
      mistMat.dispose();
    });

    // Varied, clustered jagged rock stalagmites & rubble along the pit floor (replaces uniform cone grid).
    const stalGeo = new THREE.ConeGeometry(0.18, 0.68, 5);
    const rubbleGeo = new THREE.DodecahedronGeometry(0.24, 0);
    let stIdx = 0;
    for (let x = x1 + 0.24; x < x2 - 0.16; x += 0.46) {
      for (let z = BACK_Z + 0.75; z < FRONT_Z - 0.22; z += 0.76) {
        stIdx++;
        const jx = Math.sin(stIdx * 4.7) * 0.12;
        const jz = Math.cos(stIdx * 3.1) * 0.14;
        const sx = x + jx;
        const sz = z + jz;
        if (Math.abs(sx - midX) < 0.52 && sz > 0.1) continue;
        const hScale = 0.68 + ((stIdx * 17) % 7) * 0.12;
        const wScale = 0.78 + ((stIdx * 11) % 5) * 0.11;
        const tone = stIdx % 3 === 0 ? 0x767275 : stIdx % 3 === 1 ? 0x999596 : 0xb8b5b4;
        const stal = part(stalGeo, tone, { outline: 0.015, castShadow: false });
        stal.scale.set(wScale, hScale, wScale * 0.92);
        stal.position.set(sx, floor + 0.3 * hScale, sz);
        stal.rotation.set(Math.sin(stIdx * 2.3) * 0.08, stIdx * 1.1, Math.cos(stIdx * 1.9) * 0.14);
        decor.add(stal);
        // Add a low base rubble stone beside every third stalagmite so clusters look rooted in bedrock.
        if (stIdx % 3 === 0) {
          const rock = part(rubbleGeo, 0x564e49, { outline: 0.012, castShadow: false });
          rock.scale.set(1.1, 0.52, 0.95);
          rock.position.set(sx + 0.14, floor + 0.1, sz - 0.08);
          rock.rotation.y = stIdx * 0.8;
          decor.add(rock);
        }
      }
    }

    // Tiny comedic wedged crate + old boot silhouette tucked at the far back-left corner of the spikes.
    const crate = part(new THREE.BoxGeometry(0.62, 0.56, 0.58), 0x8a5d36, { outline: 0.015, castShadow: false });
    crate.position.set(x1 + 0.7, floor + 0.46, -2.5);
    crate.rotation.set(0.18, 0.42, -0.32);
    const bootUpper = part(new THREE.CylinderGeometry(0.09, 0.1, 0.28, 7), 0x5c3c22, { outline: 0.012, castShadow: false });
    bootUpper.position.set(x1 + 1.05, floor + 0.48, -2.42);
    bootUpper.rotation.z = -0.65;
    decor.add(crate, bootUpper);

    // Broken splintered beam jutting from the left wall underneath the bridge (tucked closer on Sunny Foothills).
    const stub = part(
      new THREE.BoxGeometry(sim.level.sunny ? 0.62 : 1.15, 0.15, 0.26),
      0x6f4b2b,
      { outline: 0.014, castShadow: false },
    );
    stub.position.set(sim.level.sunny ? x1 + 0.22 : x1 + 0.46, top - 1.35, -1.0);
    stub.rotation.z = sim.level.sunny ? -0.62 : -0.26;
    decor.add(stub);

    // Timber-stringer rope bridge: twin under-deck logs, irregular weathered planks, lashed posts, catenary ropes.
    // When the chasm has a localized center drop-board panel, leave that narrow gap for the hinged dynamic boards in follow().
    const panelHalfW = c.hasDropPanel ? (c.panelWidth / 40) * 0.5 : 0;
    const stringerMatColor = 0x674224;
    if (panelHalfW > 0) {
      const leftLen = Math.max(0.2, midX - panelHalfW - x1);
      const rightLen = Math.max(0.2, x2 - (midX + panelHalfW));
      for (const sz of [-0.72, 0.72]) {
        const sL = part(new THREE.BoxGeometry(leftLen + 0.25, 0.13, 0.16), stringerMatColor, { outline: 0.012, castShadow: false });
        sL.position.set(x1 + leftLen * 0.5 - 0.08, top - 0.18, sz);
        const sR = part(new THREE.BoxGeometry(rightLen + 0.25, 0.13, 0.16), stringerMatColor, { outline: 0.012, castShadow: false });
        sR.position.set(x2 - rightLen * 0.5 + 0.08, top - 0.18, sz);
        decor.add(sL, sR);
      }
    } else {
      for (const sz of [-0.72, 0.72]) {
        const beam = part(new THREE.BoxGeometry(width + 0.35, 0.14, 0.16), stringerMatColor, { outline: 0.012, castShadow: false });
        beam.position.set(midX, top - 0.18, sz);
        decor.add(beam);
      }
    }
    const plankGeo = new THREE.BoxGeometry(0.35, 0.11, 2.04);
    for (let x = x1 + 0.2, idx = 0; x < x2; x += 0.4, idx++) {
      if (panelHalfW > 0 && Math.abs(x - midX) < panelHalfW - 0.05) continue;
      const tone = idx % 3 === 0 ? 0x9c6b3c : idx % 3 === 1 ? 0x865930 : 0xa67746;
      const p = part(plankGeo, tone, { outline: 0.015 });
      p.scale.set(0.94 + (idx % 3) * 0.05, 1, 0.96 + ((idx * 5) % 3) * 0.04);
      p.position.set(x, top - 0.08 + Math.sin(idx * 2.1) * 0.012, 0);
      p.rotation.set(0, Math.sin(idx * 4.3) * 0.03, Math.sin(x * 13) * 0.05);
      decor.add(p);
    }
    const postLeft = x1 - 0.1;
    const postRight = x2 + 0.1;
    const ropeMat = toon(0xd8b07a);
    const lashingGeo = new THREE.TorusGeometry(0.085, 0.024, 5, 10);
    for (const z of [-1.0, 1.0]) {
      for (const x of [postLeft, postRight]) {
        const post = part(BRIDGE_POST_GEO, COLORS.wood, { outline: 0.015 });
        post.position.set(x, top + 0.45, z);
        post.castShadow = false;
        const lash = new THREE.Mesh(lashingGeo, ropeMat);
        lash.rotation.x = Math.PI / 2;
        lash.position.set(x, top + 0.82, z);
        group.add(post, lash);
      }
      const ropeYAt = (t: number) => top + 0.85 - Math.sin(t * Math.PI) * 0.35;
      const curve = new THREE.CatmullRomCurve3(
        Array.from({ length: 9 }, (_, i) => {
          const t = i / 8;
          return new THREE.Vector3(postLeft + (postRight - postLeft) * t, ropeYAt(t), z);
        }),
      );
      const ropeGeo = new THREE.TubeGeometry(curve, 24, 0.032, 5);
      const rope = new THREE.Mesh(ropeGeo, ropeMat);
      group.add(rope);
      onDispose(() => ropeGeo.dispose());
      // 7 vertical suspension cords tying the handrail rope to the planks.
      for (let i = 1; i <= 7; i++) {
        const t = i / 8;
        const cx = postLeft + (postRight - postLeft) * t;
        const ry = ropeYAt(t);
        const cordH = ry - (top - 0.04);
        const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, cordH, 4), ropeMat);
        cord.position.set(cx, top - 0.04 + cordH * 0.5, z);
        decor.add(cord);
      }
    }
    onDispose(() => {
      clodGeo.dispose();
      stalGeo.dispose();
      rubbleGeo.dispose();
      lashingGeo.dispose();
    });
  },

  // The shiny coin down on the spikes, plus optional hinged center drop-board leaves driven by sim state.
  follow(c) {
    const root = new THREE.Group();
    const coin = makeCoin();
    coin.position.set(toX(c.coin.x), toY(c.coin.y) + COIN_LIFT, 0.35);
    root.add(coin);
    const disc = coin.getObjectByName('coinDisc');
    const glint = coin.getObjectByName('glint');

    let leftLeaf: THREE.Group | null = null;
    let rightLeaf: THREE.Group | null = null;
    const disposables: Array<{ dispose(): void }> = [];
    if (c.hasDropPanel) {
      const midX = toX(c.midX);
      const top = toY(c.def.topY);
      const halfW = (c.panelWidth / 40) * 0.5;
      const leafGeo = new THREE.BoxGeometry(halfW * 0.94, 0.13, 1.98);
      disposables.push(leafGeo);

      leftLeaf = new THREE.Group();
      leftLeaf.position.set(midX - halfW, top - 0.08, 0);
      const leftMesh = part(leafGeo, 0xb07c48, { outline: 0.015 });
      leftMesh.position.x = halfW * 0.5;
      leftLeaf.add(leftMesh);

      rightLeaf = new THREE.Group();
      rightLeaf.position.set(midX + halfW, top - 0.08, 0);
      const rightMesh = part(leafGeo, 0xa26f3e, { outline: 0.015 });
      rightMesh.position.x = -halfW * 0.5;
      rightLeaf.add(rightMesh);

      const leafOutline = leftMesh.getObjectByName('outline');
      if (leafOutline instanceof THREE.Mesh) disposables.push(leafOutline.geometry);

      root.add(leftLeaf, rightLeaf);
    }

    return {
      object: root,
      update(sim, _dt, t) {
        mistClock.value = t;
        coin.visible = c.alluring(sim.now);
        if (disc) disc.rotation.y = t * 2.8;
        if (glint) {
          glint.rotation.z = t * 1.6;
          const base = sim.level.sunny ? 0.5 : 0.95;
          glint.scale.setScalar(base + Math.sin(t * 5) * (sim.level.sunny ? 0.14 : 0.2));
        }
        coin.position.y = toY(c.coin.y) + COIN_LIFT + Math.sin(t * 3) * 0.12;
        if (leftLeaf && rightLeaf) {
          const open = c.panelOpenFraction;
          const eased = 1 - (1 - open) * (1 - open);
          const swing = eased * 1.28;
          leftLeaf.rotation.z = -swing;
          rightLeaf.rotation.z = swing;
        }
      },
      dispose() {
        for (const d of disposables) d.dispose();
      },
    };
  },

  // Point at the coin he's after, down in the pit (the sim's lure point is on the bridge).
  dangerPoint: (c) => ({ x: toX(c.coin.x), y: toY(c.coin.y) + COIN_LIFT, z: 0.35 }),
};
