import * as THREE from 'three';
import { audacity } from '../../sim/levels/mt-audacity';
import type { AudacityRun } from '../../sim/audacity';
import type { Sim } from '../../sim/sim';
import { toX, toY } from '../coords';
import { ARC_GEO, BOX_GEO, BRASS_MAT, CLOUD_MAT, FROST_MAT, SPHERE_GEO, TEAL_GLOW, TEAL_RING, boxed, outlined, type AudacityBuildContext } from './view-kit';
import { buildFinaleMoonHero, buildNervousSunHero, type FinaleMoonRig, type NervousSunRig } from './cast';
import { RING_GEO, PLANE_GEO } from '../mountain-kit';

function makeLightBridgeMat(): {
  mat: THREE.ShaderMaterial;
  uniforms: {
    uTime: { value: number };
    uAlpha: { value: number };
    uFlicker: { value: number };
    uSweep: { value: number };
  };
} {
  const uniforms = {
    uTime: { value: 0 },
    uAlpha: { value: 1 },
    uFlicker: { value: 0 },
    uSweep: { value: 2 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uAlpha;
      uniform float uFlicker, uSweep;
      varying vec2 vUv;
      void main() {
        float wave = fract(vUv.x*12. - uTime*.6);
        float filigree = abs(abs(wave-.5)*2. - abs(vUv.y-.5)*2.);
        float stripe = 1.0-smoothstep(.04,.12,filigree);
        float edge = smoothstep(0.0, 0.2, vUv.y) * (1.0 - smoothstep(0.8, 1.0, vUv.y));
        float blink = uFlicker > 0.5 && uTime > 0. ? (0.35 + 0.65 * step(0.0, sin(uTime * 28.0))) : 1.0;
        vec3 col = mix(vec3(.22,.85,1.),vec3(1.,1.,.76),stripe);
        col = mix(vec3(1.,.61,.12),col,edge);
        col += vec3(.6,.5,.3)*pow(wave,8.);
        // The whole span is walkable immediately. Sweep a highlight over the inlay on activation.
        float segment = floor(vUv.x * 14.) / 14.;
        col += vec3(1.,.86,.47) * (1.-smoothstep(.0,.19,abs(segment-uSweep)));
        if (uFlicker > 0.5) col = mix(col, vec3(1.0, 0.35, 0.22), 0.5);
        gl_FragColor = vec4(col, uAlpha * blink * (1.0 - 0.22 * edge));
        #include <colorspace_fragment>
      }`,
  });
  return { mat, uniforms };
}

function makeBridgeGhostMat(): { mat: THREE.ShaderMaterial; uniforms: { uTime: { value: number } } } {
  const uniforms = { uTime: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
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
        float dash = step(0.45, fract(vUv.x * 11.0 - uTime * 1.4));
        float pulse = 0.26 + 0.16 * sin(uTime * 4.2);
        gl_FragColor = vec4(1.0, 0.86, 0.42, dash * pulse);
        #include <colorspace_fragment>
      }`,
  });
  return { mat, uniforms };
}

export interface FinaleState {
  sunGroup?: THREE.Group;
  sunFrost?: THREE.Mesh;
  sunLasso?: THREE.Mesh;
  sunCloud?: THREE.Group;
  sunCloudSwirls?: THREE.Group;
  sunHero?: NervousSunRig;
  finaleMoon?: THREE.Group;
  moonHero?: FinaleMoonRig;
  bridgeEntries: {
    group: THREE.Group;
    ghost: THREE.Mesh;
    uniforms: {
      uTime: { value: number };
      uAlpha: { value: number };
      uFlicker: { value: number };
      uSweep: { value: number };
    };
    ghostUniforms: { uTime: { value: number } };
    litAt: number;
  }[];
}

export function buildNervousSun(ctx: AudacityBuildContext): FinaleState {
    const state: FinaleState = { bridgeEntries: [] };
    const sg = new THREE.Group();
    sg.position.set(toX(audacity.sunPerches[0].x), toY(audacity.sunPerches[0].y), -1.4);

    // Chrono frost & Tether golden lasso rings
    const frost = new THREE.Mesh(SPHERE_GEO, FROST_MAT);
    frost.scale.set(5.0, 5.0, 2.6);
    frost.visible = false;
    state.sunFrost = frost;
    sg.add(frost);

    const lasso = new THREE.Mesh(RING_GEO, TEAL_RING);
    lasso.scale.setScalar(4.8);
    lasso.visible = false;
    state.sunLasso = lasso;
    sg.add(lasso);

    // Ink-outlined puffy 3D Shyness Cloud seated low enough for the Sun's wide eyes to peek over!
    const cloud = new THREE.Group();
    cloud.position.set(-0.22, -1.25, 1.55);
    const puffs: readonly [number, number, number][] = [
      [-1.38, -0.15, 1.58],
      [0, 0.16, 1.98],
      [1.38, -0.1, 1.62],
      [-0.7, 0.58, 1.28],
      [0.72, 0.54, 1.3],
    ];
    for (const [px, py, sc] of puffs) {
      const puff = outlined(SPHERE_GEO, sc, sc * 0.82, sc * 0.72, CLOUD_MAT, 0.1);
      puff.position.set(px, py, 0);
      cloud.add(puff);
    }
    const swirls = new THREE.Group();
    for (const [sx, sy, rot] of [
      [-1.95, 0.4, 0.25],
      [1.98, 0.25, -2.5],
      [0.15, -0.95, -0.9],
    ] as const) {
      const arc = new THREE.Mesh(ARC_GEO, TEAL_RING);
      arc.scale.setScalar(1.1);
      arc.position.set(sx, sy, 0.56);
      arc.rotation.z = rot;
      swirls.add(arc);
    }
    state.sunCloudSwirls = swirls;
    cloud.add(swirls);
    state.sunCloud = cloud;
    sg.add(cloud);

    // Sculpted 3D toon Nervous Sun hero rig (orb, dual 3D ray rings, unified 3D face, floating mitten-hands).
    state.sunHero = buildNervousSunHero(ctx.studio(sg), sg, cloud);
    state.sunGroup = sg;
    ctx.root.add(sg);

    // Storybook Sculpted 3D Finale Crescent Moon (crisp tapered horns, radial glow, 4-pt diamond stars, expressive face!)
    const moon = new THREE.Group();
    state.moonHero = buildFinaleMoonHero(ctx.studio(moon), moon);
    moon.position.set(toX(14975), toY(3240), -5.2);
    moon.rotation.z = 0.18;
    moon.visible = false;
    state.finaleMoon = moon;
    ctx.root.add(moon);

    // 4 Holographic Light-Bridges + Brass Anchor Pylons + Dotted Retracted Preview!
    for (const b of audacity.lightBridges) {
      const { mat, uniforms } = makeLightBridgeMat();
      const { mat: ghostMat, uniforms: ghostUniforms } = makeBridgeGhostMat();
      ctx.ownMaterial(mat);
      ctx.ownMaterial(ghostMat);
      const dx = toX(b.x2) - toX(b.x1);
      const dy = toY(b.y2) - toY(b.y1);
      const len = Math.max(0.5, Math.hypot(dx, dy) - 0.06);
      const angle = Math.atan2(dy, dx);
      const midX = (toX(b.x1) + toX(b.x2)) * 0.5;
      const midY = (toY(b.y1) + toY(b.y2)) * 0.5 - 0.14;

      const bg = new THREE.Group();
      bg.position.set(midX, midY, 0);
      bg.rotation.z = angle;
      const deck = new THREE.Mesh(BOX_GEO, mat);
      deck.scale.set(len, 0.36, 1.35);
      bg.add(deck);
      ctx.root.add(bg);

      // Dotted holographic preview shown when bridge is retracted so players instantly read the gap!
      const ghost = new THREE.Mesh(PLANE_GEO, ghostMat);
      ghost.scale.set(len, 0.24, 1);
      ghost.position.set(midX, midY + 0.06, 0.12);
      ghost.rotation.z = angle;
      ghost.renderOrder = 3;
      ghost.visible = false;
      ctx.root.add(ghost);

      // Brass bridge emitter pylons on both cliff edges
      for (const [ax, ay] of [
        [b.x1, b.y1],
        [b.x2, b.y2],
      ] as const) {
        const pylon = boxed(0.32, 0.72, 0.42, BRASS_MAT, 0.05);
        pylon.position.set(toX(ax), toY(ay) + 0.34, -0.58);
        const orb = outlined(SPHERE_GEO, 0.26, 0.26, 0.26, TEAL_GLOW, 0.04);
        orb.position.set(toX(ax), toY(ay) + 0.82, -0.58);
        ctx.root.add(pylon, orb);
      }

      state.bridgeEntries.push({ group: bg, ghost, uniforms, ghostUniforms, litAt: 0 });
    }
    return state;
}
export function updateFinale(
  state: FinaleState,
  run: AudacityRun,
  sim: Sim,
  t: number,
  ambient: number,
  reducedMotion: boolean,
  holdPorch: boolean,
): void {
    // 6) Sculpted 3D Nervous Sun Boss, Finale Crescent Moon & Light-Bridges
    const s = run.sun;
    if (state.sunGroup) {
      // Keep the actual 3D Nervous Sun live on its Front Porch through the entire finale (never swap to generic SunView!).
      state.sunGroup.visible = true;
      state.sunGroup.position.set(toX(s.x), toY(s.y), -1.4);
      state.sunHero?.update(holdPorch && sim.won ? { ...s, porchPhase: 'brace' } : s, sim.gary.x, sim.gary.y, s.frozen ? 0 : ambient, reducedMotion);

      if (state.sunFrost) state.sunFrost.visible = s.frozen || (s.mode === 'pinned' && s.pinKind === 'chrono');
      if (state.sunLasso) {
        state.sunLasso.visible = s.mode === 'pinned' && s.pinKind === 'tether';
        state.sunLasso.rotation.z = t * 4.0;
      }
      if (state.sunCloud) {
        state.sunCloud.visible = s.cloudIntegrity > 0.05;
        state.sunCloud.scale.setScalar(Math.max(0.01, s.cloudIntegrity));
        state.sunCloud.position.x = -0.22 + Math.sin(ambient * 2.2) * 0.14;
      }
      if (state.sunCloudSwirls) {
        state.sunCloudSwirls.rotation.z = Math.sin(ambient * 3.0) * 0.18;
      }
    }
    if (state.finaleMoon) {
      state.finaleMoon.visible = s.moonProgress > 0.01;
      if (state.finaleMoon.visible) {
        const ease = 1 - Math.pow(1 - s.moonProgress, 3);
        state.finaleMoon.position.y = toY(3250 - ease * 425) + Math.sin(ambient * 2.2) * 0.14;
        state.finaleMoon.scale.setScalar(0.32 + 0.92 * ease);
        state.finaleMoon.rotation.z = 0.18 + Math.sin(ambient * 1.4) * 0.04;
        state.moonHero?.update(s, ambient, reducedMotion);
      }
    }

    for (let i = 0; i < state.bridgeEntries.length; i++) {
      const b = run.bridges[i];
      const entry = state.bridgeEntries[i];
      entry.uniforms.uTime.value = ambient;
      entry.ghostUniforms.uTime.value = ambient;
      if (b.state === 'retracted') {
        entry.group.visible = false;
        entry.ghost.visible = true;
      } else {
        if (!entry.group.visible || t < entry.litAt) entry.litAt = t;
        entry.uniforms.uSweep.value = reducedMotion ? 2 : (t - entry.litAt) * 2.8;
        entry.group.visible = true;
        entry.ghost.visible = false;
        entry.uniforms.uAlpha.value = b.locked ? 0.96 : 0.84;
        entry.uniforms.uFlicker.value = b.state === 'flicker' ? 1 : 0;
      }
    }
}
