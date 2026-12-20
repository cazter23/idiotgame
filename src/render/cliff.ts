import * as THREE from 'three';
import type { LevelDef, Pt } from '../sim/level';
import type { Atmosphere } from './atmosphere';
import { DEFAULT_BIOME_MAP, type BiomeMap } from './biomes';
import { FRONT_Z, toX, toY } from './coords';

const TEX_W = 1536;
const TEX_H = 512;
const SUBDIV_PX = 30;
const OFFSETS = [-TEX_W, 0, TEX_W] as const;

function makeCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = TEX_W;
  canvas.height = TEX_H;
  return { canvas, c: canvas.getContext('2d')! };
}

function toTex(canvas: HTMLCanvasElement) {
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.needsUpdate = true;
  return map;
}

/** Deterministic sub-RNG seeded from the caller's stream so each biome texture is independent. */
function localRng(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

/** Warm storybook loam, rounded river cobbles, hanging soil roots, and spiral ammonites. */
function paintMeadow(random: () => number): THREE.CanvasTexture {
  const { canvas, c } = makeCanvas();
  const shade = c.createLinearGradient(0, 0, 0, TEX_H);
  shade.addColorStop(0, '#29152df2');
  shade.addColorStop(0.13, '#3f17253a');
  shade.addColorStop(0.26, '#ffd18a18');
  shade.addColorStop(0.85, '#1f183d70');
  shade.addColorStop(1, '#20183200');
  c.fillStyle = shade;
  c.fillRect(0, 0, TEX_W, TEX_H);

  // Seamless wavy clay/loam sediment layers.
  for (let i = 0; i < 4; i++) {
    c.fillStyle = ['#40183336', '#ffd49723', '#30153144', '#41233b32'][i];
    c.beginPath();
    for (const side of [0, 1]) {
      for (let j = 0; j <= 64; j++) {
        const x = (side ? 64 - j : j) * (TEX_W / 64);
        const p = (x * Math.PI * 2) / TEX_W;
        const y = 70 + i * 79 + 16 * Math.sin(p * 4 + i) + 6 * Math.sin(p * 11) + side * (13 + i * 7 + 8 * Math.cos(p * 7));
        if (side === 0 && j === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
    }
    c.closePath();
    c.fill();
  }

  // Rounded faceted river cobbles wrapped horizontally across the tile seam.
  for (let i = 0; i < 470; i++) {
    const radius = 1.8 + random() ** 4 * 22;
    const x = random() * TEX_W;
    const y = 37 + random() ** 1.5 * 385;
    const rot = (random() - 0.5) * 0.9;
    const sy = 0.42 + random() * 0.42;
    const fill = random() < 0.65 ? '#35183255' : '#ffd59539';
    for (const ox of OFFSETS) {
      if (x + ox < -radius - 10 || x + ox > TEX_W + radius + 10) continue;
      c.save();
      c.translate(x + ox, y);
      c.rotate(rot);
      c.scale(radius, radius * sy);
      c.beginPath();
      c.moveTo(-1, 0);
      c.lineTo(-0.46, -0.9);
      c.lineTo(0.38, -1);
      c.lineTo(1, -0.15);
      c.lineTo(0.84, 0.68);
      c.lineTo(-0.6, 0.86);
      c.closePath();
      c.fillStyle = fill;
      c.fill();
      c.fillStyle = '#ffdaa337';
      c.beginPath();
      c.moveTo(-1, 0);
      c.lineTo(-0.46, -0.9);
      c.lineTo(0.38, -1);
      c.lineTo(0.65, -0.56);
      c.closePath();
      c.fill();
      c.restore();
    }
  }

  // Hanging soil roots beneath the turf overhang.
  c.lineCap = 'round';
  for (let x = 22; x < TEX_W; x += 62 + random() * 145) {
    const h = 38 + random() * 54;
    for (const ox of OFFSETS) {
      if (x + ox < -40 || x + ox > TEX_W + 40) continue;
      c.beginPath();
      c.moveTo(x + ox, 0);
      c.lineTo(x + ox - 8, h * 0.55);
      c.lineTo(x + ox + 5, h * 0.77);
      c.lineTo(x + ox - 3, h);
      c.moveTo(x + ox - 8, h * 0.55);
      c.lineTo(x + ox - 23, h * 0.77);
      c.strokeStyle = '#421c26a8';
      c.lineWidth = 4;
      c.stroke();
    }
  }

  // Ammonite fossil impressions.
  for (const [x, y] of [
    [290, 130],
    [1040, 186],
  ]) {
    c.save();
    c.translate(x, y);
    c.beginPath();
    for (let p = 0; p < 15; p += 0.1) c.lineTo(1.65 * p * Math.cos(p), 1.65 * p * Math.sin(p));
    c.lineWidth = 9;
    c.strokeStyle = '#41203188';
    c.stroke();
    c.lineWidth = 5;
    c.strokeStyle = '#ffe0a673';
    c.stroke();
    c.restore();
  }
  return toTex(canvas);
}

/** Cool charcoal-slate shale with diagonal bedding, chiseled granite blocks, fractures, and quartz veins. */
function paintAlpine(random: () => number): THREE.CanvasTexture {
  const { canvas, c } = makeCanvas();
  const shade = c.createLinearGradient(0, 0, 0, TEX_H);
  shade.addColorStop(0, '#1e242cf0');
  shade.addColorStop(0.14, '#2a313a66');
  shade.addColorStop(0.32, '#cfd6dc14');
  shade.addColorStop(0.84, '#1b202968');
  shade.addColorStop(1, '#1b202900');
  c.fillStyle = shade;
  c.fillRect(0, 0, TEX_W, TEX_H);

  // Diagonal fractured bedding bands (integer wave counts keep tile edges seamless).
  for (let i = 0; i < 5; i++) {
    c.fillStyle = ['#232a3350', '#b7bcc226', '#2b323d46', '#d8dee420', '#1d222b38'][i];
    c.beginPath();
    for (const side of [0, 1]) {
      for (let j = 0; j <= 48; j++) {
        const x = (side ? 48 - j : j) * (TEX_W / 48);
        const p = (x * Math.PI * 2) / TEX_W;
        const y = 58 + i * 74 + 18 * Math.sin(p * 3 + i * 1.1) + 9 * Math.cos(p * 7 - i) + side * (22 + i * 6);
        if (side === 0 && j === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
    }
    c.closePath();
    c.fill();
  }

  // Sharp chiseled granite/slate blocks with lit upper-left bevels.
  for (let i = 0; i < 340; i++) {
    const r = 6 + random() ** 2.4 * 26;
    const x = random() * TEX_W;
    const y = 26 + random() ** 1.35 * 395;
    const rot = (random() - 0.5) * 0.55;
    const sy = 0.48 + random() * 0.46;
    const dark = random() < 0.6;
    for (const ox of OFFSETS) {
      if (x + ox < -r - 12 || x + ox > TEX_W + r + 12) continue;
      c.save();
      c.translate(x + ox, y);
      c.rotate(rot);
      c.scale(r, r * sy);
      c.beginPath();
      c.moveTo(-1, -0.2);
      c.lineTo(-0.35, -0.95);
      c.lineTo(0.7, -0.82);
      c.lineTo(1.05, 0.15);
      c.lineTo(0.42, 0.92);
      c.lineTo(-0.78, 0.78);
      c.closePath();
      c.fillStyle = dark ? '#252c3658' : '#7f879238';
      c.fill();
      // Upper-left lit facet.
      c.beginPath();
      c.moveTo(-1, -0.2);
      c.lineTo(-0.35, -0.95);
      c.lineTo(0.7, -0.82);
      c.lineTo(0.15, -0.1);
      c.closePath();
      c.fillStyle = '#e5ebf233';
      c.fill();
      c.restore();
    }
  }

  // Shorter hairline strata cracks running gently along the dipping bedding planes.
  c.lineCap = 'round';
  c.lineJoin = 'round';
  for (let i = 0; i < 20; i++) {
    const x0 = random() * TEX_W;
    const y0 = 32 + random() * 340;
    const segs = 6 + Math.floor(random() * 3);
    const stepX = 16 + random() * 14;
    const slope = (random() - 0.35) * 0.35;
    for (const ox of OFFSETS) {
      if (x0 + ox + segs * stepX < -30 || x0 + ox > TEX_W + 30) continue;
      c.beginPath();
      let cx = x0 + ox;
      let cy = y0;
      c.moveTo(cx, cy);
      for (let s = 1; s <= segs; s++) {
        cx += stepX;
        cy += stepX * slope + (random() - 0.5) * 7;
        c.lineTo(cx, cy);
      }
      c.strokeStyle = '#181e2678';
      c.lineWidth = 1.8;
      c.stroke();
    }
  }

  // Soft broken quartz mineral streaks aligned roughly parallel to the rock strata.
  for (let i = 0; i < 12; i++) {
    const x0 = random() * TEX_W;
    const y0 = 40 + random() * 320;
    const segs = 5 + Math.floor(random() * 3);
    const stepX = 18 + random() * 14;
    const slope = (random() - 0.35) * 0.28;
    for (const ox of OFFSETS) {
      if (x0 + ox + segs * stepX < -30 || x0 + ox > TEX_W + 30) continue;
      c.beginPath();
      let cx = x0 + ox;
      let cy = y0;
      c.moveTo(cx, cy);
      for (let s = 1; s <= segs; s++) {
        cx += stepX;
        cy += stepX * slope + (random() - 0.5) * 5;
        if (s % 4 === 0) c.moveTo(cx, cy);
        else c.lineTo(cx, cy);
      }
      c.strokeStyle = '#f1f4f83d';
      c.lineWidth = 1.4;
      c.stroke();
    }
  }
  return toTex(canvas);
}

/** Frosted indigo cornice shadows, glacial strata, angular crags, frost lenses, and fine ice fissures. */
function paintRidge(random: () => number): THREE.CanvasTexture {
  const { canvas, c } = makeCanvas();
  const shade = c.createLinearGradient(0, 0, 0, TEX_H);
  shade.addColorStop(0, '#2a375cf2');
  shade.addColorStop(0.14, '#41527d62');
  shade.addColorStop(0.32, '#dff2ff22');
  shade.addColorStop(0.84, '#24315468');
  shade.addColorStop(1, '#24315400');
  c.fillStyle = shade;
  c.fillRect(0, 0, TEX_W, TEX_H);

  // Subtle cornice icicle drips right under the snowy lip.
  c.fillStyle = '#e8f6ff88';
  c.beginPath();
  c.moveTo(0, 0);
  for (let x = 0; x <= TEX_W; x += 24) {
    const p = (x * Math.PI * 2) / TEX_W;
    const drop = 16 + 14 * Math.abs(Math.sin(p * 11)) + 8 * Math.abs(Math.cos(p * 23));
    c.lineTo(x, drop);
  }
  c.lineTo(TEX_W, 0);
  c.closePath();
  c.fill();

  // Glacial blue-grey layered bands.
  for (let i = 0; i < 4; i++) {
    c.fillStyle = ['#3b4b7242', '#d6ecff2e', '#4c608a38', '#f0f8ff26'][i];
    c.beginPath();
    for (const side of [0, 1]) {
      for (let j = 0; j <= 56; j++) {
        const x = (side ? 56 - j : j) * (TEX_W / 56);
        const p = (x * Math.PI * 2) / TEX_W;
        const y = 72 + i * 82 + 12 * Math.sin(p * 5 + i) + 7 * Math.cos(p * 9) + side * (20 + i * 6);
        if (side === 0 && j === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
    }
    c.closePath();
    c.fill();
  }

  // Angular frost-rimmed crags.
  for (let i = 0; i < 310; i++) {
    const r = 5 + random() ** 2.6 * 24;
    const x = random() * TEX_W;
    const y = 30 + random() ** 1.4 * 390;
    const rot = (random() - 0.5) * 0.6;
    const sy = 0.45 + random() * 0.48;
    for (const ox of OFFSETS) {
      if (x + ox < -r - 12 || x + ox > TEX_W + r + 12) continue;
      c.save();
      c.translate(x + ox, y);
      c.rotate(rot);
      c.scale(r, r * sy);
      c.beginPath();
      c.moveTo(-1, 0.1);
      c.lineTo(-0.4, -0.95);
      c.lineTo(0.55, -0.88);
      c.lineTo(1, 0.05);
      c.lineTo(0.5, 0.88);
      c.lineTo(-0.7, 0.8);
      c.closePath();
      c.fillStyle = random() < 0.62 ? '#2c3b614e' : '#a8c6e030';
      c.fill();
      c.beginPath();
      c.moveTo(-1, 0.1);
      c.lineTo(-0.4, -0.95);
      c.lineTo(0.55, -0.88);
      c.lineTo(0.05, -0.15);
      c.closePath();
      c.fillStyle = '#e8f6ff58';
      c.fill();
      c.restore();
    }
  }

  // Faceted icy mineral glints / frost lenses embedded along the glacial strata.
  for (let i = 0; i < 36; i++) {
    const x = random() * TEX_W;
    const y = 36 + random() * 320;
    const w = 10 + random() * 24;
    const h = 3.5 + random() * 5.5;
    const tilt = (random() - 0.5) * 0.28;
    for (const ox of OFFSETS) {
      if (x + ox < -40 || x + ox > TEX_W + 40) continue;
      c.save();
      c.translate(x + ox, y);
      c.rotate(tilt);
      c.beginPath();
      c.moveTo(-w, 0);
      c.lineTo(-w * 0.25, -h);
      c.lineTo(w, -h * 0.15);
      c.lineTo(w * 0.2, h);
      c.closePath();
      c.fillStyle = '#d8f2ff48';
      c.fill();
      c.beginPath();
      c.moveTo(-w * 0.65, -h * 0.1);
      c.lineTo(-w * 0.15, -h * 0.72);
      c.lineTo(w * 0.55, -h * 0.18);
      c.lineTo(0, h * 0.2);
      c.closePath();
      c.fillStyle = '#ffffff58';
      c.fill();
      c.restore();
    }
  }

  // Fine horizontal-leaning jagged ice fissures following the strata.
  c.lineCap = 'round';
  c.lineJoin = 'round';
  for (let i = 0; i < 18; i++) {
    const x0 = random() * TEX_W;
    const y0 = 32 + random() * 290;
    const segs = 6 + Math.floor(random() * 3);
    const stepX = 14 + random() * 14;
    const slope = (random() - 0.5) * 0.28;
    for (const ox of OFFSETS) {
      if (x0 + ox + segs * stepX < -30 || x0 + ox > TEX_W + 30) continue;
      c.beginPath();
      let cx = x0 + ox;
      let cy = y0;
      c.moveTo(cx, cy);
      for (let s = 1; s <= segs; s++) {
        cx += stepX;
        cy += stepX * slope + (random() - 0.5) * 5.5;
        c.lineTo(cx, cy);
      }
      c.strokeStyle = '#cceeff62';
      c.lineWidth = 1.4;
      c.stroke();
    }
  }
  return toTex(canvas);
}

/**
 * A biome-blended repeating print mapped by distance below the turf. The top stays
 * attached to the hillside through slope changes, transitions smoothly between
 * meadow loam, alpine granite, and ridge frost, and gently catches atmosphere light.
 */
let cachedCliffTextures: { meadowTex: THREE.CanvasTexture; alpineTex: THREE.CanvasTexture; ridgeTex: THREE.CanvasTexture } | null = null;

function getCliffTextures(random: () => number) {
  if (!cachedCliffTextures) {
    cachedCliffTextures = {
      meadowTex: paintMeadow(localRng(Math.floor(random() * 1e6) + 1)),
      alpineTex: paintAlpine(localRng(Math.floor(random() * 1e6) + 2)),
      ridgeTex: paintRidge(localRng(Math.floor(random() * 1e6) + 3)),
    };
  }
  return cachedCliffTextures;
}

export function cliffPrint(
  surface: Pt[],
  chasms: LevelDef['chasms'],
  random: () => number,
  biomes: BiomeMap = DEFAULT_BIOME_MAP,
) {
  const { meadowTex, alpineTex, ridgeTex } = getCliffTextures(random);

  const pos: number[] = [];
  const uv: number[] = [];
  const blend: number[] = [];
  for (let i = 1; i < surface.length; i++) {
    const a = surface[i - 1];
    const b = surface[i];
    if (b.x - a.x < 2) continue;
    const midX = (a.x + b.x) * 0.5;
    if (chasms.some((ch) => midX >= ch.x1 && midX <= ch.x2)) continue;
    const steps = Math.max(1, Math.ceil((b.x - a.x) / SUBDIV_PX));
    for (let s = 0; s < steps; s++) {
      const t0 = s / steps;
      const t1 = (s + 1) / steps;
      const p0: Pt = { x: a.x + (b.x - a.x) * t0, y: a.y + (b.y - a.y) * t0 };
      const p1: Pt = { x: a.x + (b.x - a.x) * t1, y: a.y + (b.y - a.y) * t1 };
      for (const [p, d] of [
        [p0, 0],
        [p0, 1],
        [p1, 0],
        [p1, 0],
        [p0, 1],
        [p1, 1],
      ] as const) {
        const bWeights = biomes.blendAt(p.x);
        pos.push(toX(p.x), toY(p.y) - d * 8, FRONT_Z + 0.012);
        uv.push(toX(p.x) / 24, 1 - d);
        blend.push(bWeights.alpine, bWeights.ridge);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('aBlend', new THREE.Float32BufferAttribute(blend, 2));

  const uTint = { value: new THREE.Color(0xffffff) };
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uMeadow: { value: meadowTex },
      uAlpine: { value: alpineTex },
      uRidge: { value: ridgeTex },
      uTint,
    },
    vertexShader: /* glsl */ `
      attribute vec2 aBlend;
      varying vec2 vUv;
      varying vec2 vBlend;
      void main() {
        vUv = uv;
        vBlend = aBlend;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMeadow;
      uniform sampler2D uAlpine;
      uniform sampler2D uRidge;
      uniform vec3 uTint;
      varying vec2 vUv;
      varying vec2 vBlend;
      void main() {
        vec4 m = texture2D(uMeadow, vUv);
        vec4 a = texture2D(uAlpine, vUv);
        vec4 r = texture2D(uRidge, vUv);
        vec4 pm = vec4(m.rgb * m.a, m.a);
        vec4 pa = vec4(a.rgb * a.a, a.a);
        vec4 pr = vec4(r.rgb * r.a, r.a);
        vec4 blended = mix(mix(pm, pa, vBlend.x), pr, vBlend.y);
        vec3 rgb = blended.a > 0.001 ? blended.rgb / blended.a : vec3(0.0);
        gl_FragColor = vec4(rgb * uTint, blended.a);
        #include <colorspace_fragment>
      }`,
  });

  const mesh = new THREE.Mesh(geo, mat);
  return {
    mesh,
    applyAtmosphere(a: Atmosphere) {
      uTint.value.setRGB(1, 1, 1).lerp(a.light, 0.45);
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}
