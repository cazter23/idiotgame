import * as THREE from 'three';
import type { Pt } from '../sim/level';
import type { Atmosphere } from './atmosphere';
import { DEFAULT_BIOME_MAP, type BiomeMap } from './biomes';
import { FRONT_Z, toX, toY } from './coords';
import { seededRng } from './rng';
import type { CliffStyle } from './themes';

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

/** Glacier Act 1: compacted bright snowpack + embedded blue glacier cobbles. */
function paintGlacierMeadow(random: () => number): THREE.CanvasTexture {
  const { canvas, c } = makeCanvas();
  const shade = c.createLinearGradient(0, 0, 0, TEX_H);
  shade.addColorStop(0, '#2c5b7ef0');
  shade.addColorStop(0.14, '#7ac6e478');
  shade.addColorStop(0.32, '#e4f8ff36');
  shade.addColorStop(0.84, '#244d6e66');
  shade.addColorStop(1, '#244d6e00');
  c.fillStyle = shade;
  c.fillRect(0, 0, TEX_W, TEX_H);

  // Compacted snowpack wave strata.
  for (let i = 0; i < 4; i++) {
    c.fillStyle = ['#e8f8ff24', '#74c2e038', '#ffffff18', '#3b7ca624'][i];
    c.beginPath();
    for (const side of [0, 1]) {
      for (let j = 0; j <= 56; j++) {
        const x = (side ? 56 - j : j) * (TEX_W / 56);
        const p = (x * Math.PI * 2) / TEX_W;
        const y = 64 + i * 78 + 14 * Math.sin(p * 4 + i) + 6 * Math.cos(p * 9) + side * (18 + i * 5);
        if (side === 0 && j === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
    }
    c.closePath();
    c.fill();
  }

  // Embedded faceted blue glacier cobbles.
  for (let i = 0; i < 82; i++) {
    const radius = 3 + random() ** 3.2 * 20;
    const x = random() * TEX_W;
    const y = 34 + random() ** 1.45 * 380;
    const rot = (random() - 0.5) * 0.8;
    const sy = 0.45 + random() * 0.42;
    const fill = random() < 0.58 ? '#3d7da85c' : '#9ee5fa48';
    for (const ox of OFFSETS) {
      if (x + ox < -radius - 10 || x + ox > TEX_W + radius + 10) continue;
      c.save();
      c.translate(x + ox, y);
      c.rotate(rot);
      c.scale(radius, radius * sy);
      c.beginPath();
      c.moveTo(-1, 0);
      c.lineTo(-0.45, -0.9);
      c.lineTo(0.45, -0.95);
      c.lineTo(1, -0.1);
      c.lineTo(0.7, 0.78);
      c.lineTo(-0.62, 0.84);
      c.closePath();
      c.fillStyle = fill;
      c.fill();
      c.fillStyle = '#ffffff62';
      c.beginPath();
      c.moveTo(-1, 0);
      c.lineTo(-0.45, -0.9);
      c.lineTo(0.45, -0.95);
      c.lineTo(0.2, -0.2);
      c.closePath();
      c.fill();
      c.restore();
    }
  }
  return toTex(canvas);
}

/** Glacier Act 2: banded cyan-indigo glacial ice strata + diagonal crystalline fractures. */
function paintGlacierAlpine(random: () => number): THREE.CanvasTexture {
  const { canvas, c } = makeCanvas();
  const shade = c.createLinearGradient(0, 0, 0, TEX_H);
  shade.addColorStop(0, '#184464f2');
  shade.addColorStop(0.16, '#2d7da66a');
  shade.addColorStop(0.36, '#9ceeff2a');
  shade.addColorStop(0.84, '#15385868');
  shade.addColorStop(1, '#15385800');
  c.fillStyle = shade;
  c.fillRect(0, 0, TEX_W, TEX_H);

  // Banded cyan-indigo glacial strata.
  for (let i = 0; i < 6; i++) {
    c.fillStyle = ['#1f567d56', '#7ee6ff3c', '#2b739c4c', '#d8f9ff34', '#18406646', '#60c8e838'][i];
    c.beginPath();
    for (const side of [0, 1]) {
      for (let j = 0; j <= 48; j++) {
        const x = (side ? 48 - j : j) * (TEX_W / 48);
        const p = (x * Math.PI * 2) / TEX_W;
        const y = 48 + i * 64 + 16 * Math.sin(p * 3 + i * 0.9) + 8 * Math.cos(p * 7 - i) + side * (20 + i * 4);
        if (side === 0 && j === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
    }
    c.closePath();
    c.fill();
  }

  // Faceted translucent ice blocks.
  for (let i = 0; i < 65; i++) {
    const r = 7 + random() ** 2.2 * 24;
    const x = random() * TEX_W;
    const y = 26 + random() ** 1.35 * 385;
    const rot = (random() - 0.5) * 0.45;
    for (const ox of OFFSETS) {
      if (x + ox < -r - 12 || x + ox > TEX_W + r + 12) continue;
      c.save();
      c.translate(x + ox, y);
      c.rotate(rot);
      c.scale(r, r * 0.6);
      c.beginPath();
      c.moveTo(-1, -0.15);
      c.lineTo(-0.3, -0.95);
      c.lineTo(0.75, -0.75);
      c.lineTo(1, 0.2);
      c.lineTo(0.35, 0.92);
      c.lineTo(-0.75, 0.72);
      c.closePath();
      c.fillStyle = random() < 0.55 ? '#2059804c' : '#8ae8ff36';
      c.fill();
      c.fillStyle = '#ebfcff5a';
      c.beginPath();
      c.moveTo(-1, -0.15);
      c.lineTo(-0.3, -0.95);
      c.lineTo(0.75, -0.75);
      c.lineTo(0.05, -0.05);
      c.closePath();
      c.fill();
      c.restore();
    }
  }

  // Diagonal crystalline ice fractures.
  c.lineCap = 'round';
  c.lineJoin = 'round';
  for (let i = 0; i < 7; i++) {
    const x0 = random() * TEX_W;
    const y0 = 26 + random() * 320;
    const segs = 5 + Math.floor(random() * 4);
    const stepX = 16 + random() * 14;
    const slope = (random() < 0.5 ? 1 : -1) * (0.28 + random() * 0.35);
    for (const ox of OFFSETS) {
      if (x0 + ox + segs * stepX < -30 || x0 + ox > TEX_W + 30) continue;
      c.beginPath();
      let cx = x0 + ox;
      let cy = y0;
      c.moveTo(cx, cy);
      for (let s = 1; s <= segs; s++) {
        cx += stepX;
        cy += stepX * slope + (random() - 0.5) * 6;
        c.lineTo(cx, cy);
      }
      c.strokeStyle = i % 2 === 0 ? '#e6fbff88' : '#163f5e76';
      c.lineWidth = i % 2 === 0 ? 1.8 : 2.2;
      c.stroke();
    }
  }
  return toTex(canvas);
}

/** Glacier Act 3: deep sapphire ice-vein strata with shimmering white frost lenses. */
function paintGlacierRidge(random: () => number): THREE.CanvasTexture {
  const { canvas, c } = makeCanvas();
  const shade = c.createLinearGradient(0, 0, 0, TEX_H);
  shade.addColorStop(0, '#182b5cf4');
  shade.addColorStop(0.16, '#284a8a68');
  shade.addColorStop(0.36, '#8cd6ff2a');
  shade.addColorStop(0.84, '#1321486e');
  shade.addColorStop(1, '#13214800');
  c.fillStyle = shade;
  c.fillRect(0, 0, TEX_W, TEX_H);

  // Icicle drips along the cornice lip.
  c.fillStyle = '#dff8ff9a';
  c.beginPath();
  c.moveTo(0, 0);
  for (let x = 0; x <= TEX_W; x += 20) {
    const p = (x * Math.PI * 2) / TEX_W;
    const drop = 18 + 16 * Math.abs(Math.sin(p * 13)) + 8 * Math.abs(Math.cos(p * 27));
    c.lineTo(x, drop);
  }
  c.lineTo(TEX_W, 0);
  c.closePath();
  c.fill();

  // Deep sapphire ice-vein strata.
  for (let i = 0; i < 5; i++) {
    c.fillStyle = ['#1d32664e', '#6dc5f238', '#2a468544', '#b8eeff32', '#17285240'][i];
    c.beginPath();
    for (const side of [0, 1]) {
      for (let j = 0; j <= 56; j++) {
        const x = (side ? 56 - j : j) * (TEX_W / 56);
        const p = (x * Math.PI * 2) / TEX_W;
        const y = 62 + i * 74 + 13 * Math.sin(p * 5 + i) + 7 * Math.cos(p * 11) + side * (20 + i * 5);
        if (side === 0 && j === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
    }
    c.closePath();
    c.fill();
  }

  // Shimmering white frost lenses.
  for (let i = 0; i < 20; i++) {
    const x = random() * TEX_W;
    const y = 30 + random() * 345;
    const w = 12 + random() * 26;
    const h = 3.5 + random() * 6;
    const tilt = (random() - 0.5) * 0.34;
    for (const ox of OFFSETS) {
      if (x + ox < -42 || x + ox > TEX_W + 42) continue;
      c.save();
      c.translate(x + ox, y);
      c.rotate(tilt);
      c.beginPath();
      c.moveTo(-w, 0);
      c.lineTo(-w * 0.25, -h);
      c.lineTo(w, -h * 0.15);
      c.lineTo(w * 0.25, h);
      c.closePath();
      c.fillStyle = '#b4ecff5a';
      c.fill();
      c.beginPath();
      c.moveTo(-w * 0.65, -h * 0.1);
      c.lineTo(-w * 0.12, -h * 0.72);
      c.lineTo(w * 0.58, -h * 0.16);
      c.lineTo(0, h * 0.22);
      c.closePath();
      c.fillStyle = '#ffffff82';
      c.fill();
      c.restore();
    }
  }
  return toTex(canvas);
}

/** Volcanic Act 1: rich dark volcanic jungle soil with tangled tropical roots and porous lava stones. */
function paintVolcanicMeadow(random: () => number): THREE.CanvasTexture {
  const { canvas, c } = makeCanvas();
  const shade = c.createLinearGradient(0, 0, 0, TEX_H);
  shade.addColorStop(0, '#241418f4');
  shade.addColorStop(0.14, '#47251d60');
  shade.addColorStop(0.32, '#a8603a1e');
  shade.addColorStop(0.84, '#1b11166c');
  shade.addColorStop(1, '#1b111600');
  c.fillStyle = shade;
  c.fillRect(0, 0, TEX_W, TEX_H);

  // Rich volcanic loam layers.
  for (let i = 0; i < 4; i++) {
    c.fillStyle = ['#3a1f1b46', '#9e5a382c', '#2916184e', '#59332638'][i];
    c.beginPath();
    for (const side of [0, 1]) {
      for (let j = 0; j <= 64; j++) {
        const x = (side ? 64 - j : j) * (TEX_W / 64);
        const p = (x * Math.PI * 2) / TEX_W;
        const y = 66 + i * 80 + 16 * Math.sin(p * 4 + i) + 6 * Math.cos(p * 11) + side * (16 + i * 6);
        if (side === 0 && j === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
    }
    c.closePath();
    c.fill();
  }

  // Porous dark volcanic lava stones.
  for (let i = 0; i < 148; i++) {
    const r = 2.5 + random() ** 3.2 * 22;
    const x = random() * TEX_W;
    const y = 38 + random() ** 1.45 * 380;
    const rot = (random() - 0.5) * 0.9;
    const sy = 0.48 + random() * 0.42;
    for (const ox of OFFSETS) {
      if (x + ox < -r - 10 || x + ox > TEX_W + r + 10) continue;
      c.save();
      c.translate(x + ox, y);
      c.rotate(rot);
      c.scale(r, r * sy);
      c.beginPath();
      c.moveTo(-1, 0);
      c.lineTo(-0.5, -0.88);
      c.lineTo(0.45, -0.95);
      c.lineTo(1, -0.1);
      c.lineTo(0.75, 0.72);
      c.lineTo(-0.68, 0.82);
      c.closePath();
      c.fillStyle = random() < 0.68 ? '#23181a66' : '#78483640';
      c.fill();
      c.fillStyle = '#c47b4a2c';
      c.beginPath();
      c.moveTo(-1, 0);
      c.lineTo(-0.5, -0.88);
      c.lineTo(0.45, -0.95);
      c.lineTo(0.25, -0.2);
      c.closePath();
      c.fill();
      c.restore();
    }
  }

  // Tangled tropical jungle roots hanging beneath the emerald turf.
  c.lineCap = 'round';
  for (let x = 18; x < TEX_W; x += 98 + random() * 158) {
    const h = 48 + random() * 72;
    for (const ox of OFFSETS) {
      if (x + ox < -48 || x + ox > TEX_W + 48) continue;
      c.beginPath();
      c.moveTo(x + ox, 0);
      c.quadraticCurveTo(x + ox - 14, h * 0.38, x + ox + 8, h * 0.66);
      c.quadraticCurveTo(x + ox + 18, h * 0.84, x + ox - 4, h);
      c.moveTo(x + ox - 5, h * 0.44);
      c.lineTo(x + ox - 26, h * 0.72);
      c.moveTo(x + ox + 6, h * 0.62);
      c.lineTo(x + ox + 22, h * 0.88);
      c.strokeStyle = '#3d2219bd';
      c.lineWidth = 4.5;
      c.stroke();
      c.strokeStyle = '#80523258';
      c.lineWidth = 1.6;
      c.stroke();
    }
  }
  return toTex(canvas);
}

/** Volcanic Act 2: stacked vertical/hexagonal charcoal basalt columns with ash seams. */
function paintVolcanicAlpine(random: () => number): THREE.CanvasTexture {
  const { canvas, c } = makeCanvas();
  const shade = c.createLinearGradient(0, 0, 0, TEX_H);
  shade.addColorStop(0, '#18141bf4');
  shade.addColorStop(0.14, '#2f273072');
  shade.addColorStop(0.32, '#8a767222');
  shade.addColorStop(0.84, '#1511186e');
  shade.addColorStop(1, '#15111800');
  c.fillStyle = shade;
  c.fillRect(0, 0, TEX_W, TEX_H);

  // Stacked vertical basalt columns tiled seamlessly across TEX_W.
  const cols = 32;
  const colW = TEX_W / cols;
  for (let i = 0; i < cols; i++) {
    const x = i * colW;
    const topStep = 14 + random() * 34;
    const tone = i % 3 === 0 ? '#2b252d6e' : i % 3 === 1 ? '#3f363e5c' : '#211c2478';
    c.fillStyle = tone;
    c.fillRect(x + 1, topStep, colW - 2, TEX_H - topStep);
    // Left sunlit bevel facet.
    c.fillStyle = '#9a847e28';
    c.fillRect(x + 1, topStep, colW * 0.28, TEX_H - topStep);
    // Deep vertical seam between hexagonal columns.
    c.fillStyle = '#120e168a';
    c.fillRect(x, 0, 2.2, TEX_H);

    // Horizontal ash-filled joint cracks splitting columns into stacked drums.
    let y = topStep + 48 + random() * 52;
    while (y < TEX_H - 35) {
      c.fillStyle = '#120f1688';
      c.fillRect(x + 1, y, colW - 2, 3);
      c.fillStyle = '#b49e9438';
      c.fillRect(x + 1, y + 3, colW - 2, 2.2);
      y += 58 + random() * 78;
    }
  }
  return toTex(canvas);
}

/** Volcanic Act 3: fractured dark obsidian strata threaded with glowing orange-gold magma veins. */
function paintVolcanicRidge(random: () => number): THREE.CanvasTexture {
  const { canvas, c } = makeCanvas();
  const shade = c.createLinearGradient(0, 0, 0, TEX_H);
  shade.addColorStop(0, '#140f1bf6');
  shade.addColorStop(0.16, '#271c2d7c');
  shade.addColorStop(0.38, '#54353c24');
  shade.addColorStop(0.84, '#120d1878');
  shade.addColorStop(1, '#120d1800');
  c.fillStyle = shade;
  c.fillRect(0, 0, TEX_W, TEX_H);

  // Dark fractured obsidian strata plates.
  for (let i = 0; i < 290; i++) {
    const r = 8 + random() ** 2.3 * 26;
    const x = random() * TEX_W;
    const y = 24 + random() ** 1.35 * 390;
    const rot = (random() - 0.5) * 0.6;
    const sy = 0.5 + random() * 0.45;
    for (const ox of OFFSETS) {
      if (x + ox < -r - 12 || x + ox > TEX_W + r + 12) continue;
      c.save();
      c.translate(x + ox, y);
      c.rotate(rot);
      c.scale(r, r * sy);
      c.beginPath();
      c.moveTo(-1, -0.15);
      c.lineTo(-0.42, -0.95);
      c.lineTo(0.68, -0.82);
      c.lineTo(1.02, 0.15);
      c.lineTo(0.45, 0.9);
      c.lineTo(-0.76, 0.78);
      c.closePath();
      c.fillStyle = random() < 0.65 ? '#1b142168' : '#35263a4c';
      c.fill();
      c.fillStyle = '#8c607026';
      c.beginPath();
      c.moveTo(-1, -0.15);
      c.lineTo(-0.42, -0.95);
      c.lineTo(0.68, -0.82);
      c.lineTo(0.05, -0.1);
      c.closePath();
      c.fill();
      c.restore();
    }
  }

  // Bright glowing orange-gold magma veins winding through the obsidian fissures.
  c.lineCap = 'round';
  c.lineJoin = 'round';
  for (let i = 0; i < 24; i++) {
    const x0 = random() * TEX_W;
    const y0 = 26 + random() * 340;
    const segs = 6 + Math.floor(random() * 4);
    const stepX = 18 + random() * 16;
    const slope = (random() - 0.5) * 0.55;
    const pts: [number, number][] = [[x0, y0]];
    let cx = x0;
    let cy = y0;
    for (let s = 1; s <= segs; s++) {
      cx += stepX;
      cy += stepX * slope + (random() - 0.5) * 14;
      pts.push([cx, cy]);
    }
    for (const ox of OFFSETS) {
      if (x0 + ox + segs * stepX < -30 || x0 + ox > TEX_W + 30) continue;
      // Soft outer molten halo.
      c.beginPath();
      c.moveTo(pts[0][0] + ox, pts[0][1]);
      for (let s = 1; s < pts.length; s++) c.lineTo(pts[s][0] + ox, pts[s][1]);
      c.strokeStyle = 'rgba(255, 78, 18, 0.58)';
      c.lineWidth = 7.5;
      c.stroke();
      // Hot orange vein.
      c.strokeStyle = 'rgba(255, 138, 30, 0.92)';
      c.lineWidth = 3.6;
      c.stroke();
      // Incandescent gold core.
      c.strokeStyle = 'rgba(255, 224, 92, 0.96)';
      c.lineWidth = 1.5;
      c.stroke();
    }
  }
  return toTex(canvas);
}

/** Desert sandstone stratified layers: warm ochre, terracotta bands, wind-carved fractures, and golden sand flecks. */
function paintDesert(random: () => number, deep: boolean, masonry = false): THREE.CanvasTexture {
  const { canvas, c } = makeCanvas();
  const shade = c.createLinearGradient(0, 0, 0, TEX_H);
  shade.addColorStop(0, deep ? '#5e2c1ef0' : '#6c3622eb');
  shade.addColorStop(0.16, deep ? '#823f2454' : '#944f2c48');
  shade.addColorStop(0.35, '#ffe0a224');
  shade.addColorStop(0.84, '#4c241c64');
  shade.addColorStop(1, '#3d1d1700');
  c.fillStyle = shade;
  c.fillRect(0, 0, TEX_W, TEX_H);

  // Horizontal stratified sandstone sediment bands.
  const bands = deep
    ? ['#6c321f58', '#e6a86832', '#823c244e', '#f2c87e2c', '#57261948']
    : ['#7d402652', '#f2c07a34', '#944f2d48', '#ffe0a02c', '#69321e44'];
  for (let i = 0; i < bands.length; i++) {
    c.fillStyle = bands[i];
    c.beginPath();
    for (const side of [0, 1]) {
      for (let j = 0; j <= 56; j++) {
        const x = (side ? 56 - j : j) * (TEX_W / 56);
        const p = (x * Math.PI * 2) / TEX_W;
        const y = 52 + i * 82 + 12 * Math.sin(p * 3 + i * 0.9) + 5 * Math.cos(p * 8 - i) + side * (22 + i * 5);
        if (side === 0 && j === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
    }
    c.closePath();
    c.fill();
  }

  // Wind-eroded sandstone flecks & subtle desert pebbles.
  for (let i = 0; i < 320; i++) {
    const r = 2 + random() ** 3 * 16;
    const x = random() * TEX_W;
    const y = 32 + random() * 410;
    const fill = random() < 0.55 ? '#59291944' : '#ffe3a83a';
    for (const ox of OFFSETS) {
      if (x + ox < -r - 8 || x + ox > TEX_W + r + 8) continue;
      c.fillStyle = fill;
      c.beginPath();
      c.ellipse(x + ox, y, r * 1.4, r * 0.45, (random() - 0.5) * 0.2, 0, Math.PI * 2);
      c.fill();
    }
  }
  // Carved sandstone block courses (and gilded pyramid masonry joints in Acts 2-3).
  if (masonry) {
    c.fillStyle = deep ? '#24244f9c' : '#ffd89577';
    c.fillRect(0, 0, TEX_W, TEX_H);
    for (const y of [21, 227]) {
      c.fillStyle = '#2a2755';
      c.fillRect(0, y, TEX_W, 27);
      c.fillStyle = '#edb259';
      c.fillRect(0, y, TEX_W, 4);
      c.fillRect(0, y + 24, TEX_W, 3);
      for (let x = 0; x < TEX_W; x += 32) {
        c.fillStyle = x % 128 ? '#429591' : '#ffe4a0';
        c.beginPath();
        c.moveTo(x, y + 6);
        c.lineTo(x + 15, y + 21);
        c.lineTo(x + 30, y + 6);
        c.fill();
      }
    }
    const rowH = 68;
    for (let row = 0; row < 7; row++) {
      const y = 36 + row * rowH;
      c.fillStyle = '#5c2c1c5a';
      c.fillRect(0, y, TEX_W, 4);
      c.fillStyle = '#ffe59c36';
      c.fillRect(0, y + 4, TEX_W, 2.5);
      const stagger = (row % 2) * 72;
      for (let bx = stagger; bx < TEX_W; bx += 144) {
        c.fillStyle = '#5c2c1c52';
        c.fillRect(bx, y, 4, rowH);
        c.fillStyle = '#ffd97828';
        c.fillRect(bx + 4, y + 4, 2, rowH - 8);
      }
    }
  }
  return toTex(canvas);
}

/**
 * A biome-blended repeating print mapped by distance below the turf. The top stays
 * attached to the hillside through slope changes, transitions smoothly between
 * biome strata, and gently catches atmosphere light (plus pulsing volcanic magma veins).
 */
type CliffTriplet = { meadowTex: THREE.CanvasTexture; alpineTex: THREE.CanvasTexture; ridgeTex: THREE.CanvasTexture };
const cachedCliffTextures = new Map<CliffStyle, CliffTriplet>();

function getCliffTextures(cliffStyle: CliffStyle, random: () => number): CliffTriplet {
  let cached = cachedCliffTextures.get(cliffStyle);
  if (!cached) {
    const seed = Math.floor(random() * 1e6);
    if (cliffStyle === 'glacier') {
      cached = {
        meadowTex: paintGlacierMeadow(seededRng(seed + 11)),
        alpineTex: paintGlacierAlpine(seededRng(seed + 12)),
        ridgeTex: paintGlacierRidge(seededRng(seed + 13)),
      };
    } else if (cliffStyle === 'volcanic') {
      cached = {
        meadowTex: paintVolcanicMeadow(seededRng(seed + 21)),
        alpineTex: paintVolcanicAlpine(seededRng(seed + 22)),
        ridgeTex: paintVolcanicRidge(seededRng(seed + 23)),
      };
    } else if (cliffStyle === 'desert') {
      cached = {
        meadowTex: paintDesert(seededRng(seed + 31), false, false),
        alpineTex: paintDesert(seededRng(seed + 32), true, true),
        ridgeTex: paintDesert(seededRng(seed + 33), false, true),
      };
    } else if (cliffStyle === 'celestial') {
      const paintMarble = (rnd: () => number, tint: string, vein: string) => {
        const { canvas, c } = makeCanvas();
        const g = c.createLinearGradient(0, 0, 0, TEX_H);
        g.addColorStop(0, tint);
        g.addColorStop(0.55, '#d6dcf066');
        g.addColorStop(1, '#7c88b000');
        c.fillStyle = g;
        c.fillRect(0, 0, TEX_W, TEX_H);
        // Fluted marble stonework pilasters + gilded horizontal frieze lines.
        c.fillStyle = '#ffffff38';
        for (let x = 0; x < TEX_W; x += 64) {
          c.fillRect(x, 0, 12, TEX_H * 0.72);
        }
        c.fillStyle = '#f2c95288';
        c.fillRect(0, 18, TEX_W, 8);
        c.fillRect(0, 146, TEX_W, 5);
        c.strokeStyle = vein;
        c.lineWidth = 2.4;
        for (let i = 0; i < 42; i++) {
          const sx = rnd() * TEX_W;
          const sy = 28 + rnd() * 320;
          c.beginPath();
          c.moveTo(sx, sy);
          c.quadraticCurveTo(sx + 48, sy + (rnd() - 0.5) * 44, sx + 96, sy + (rnd() - 0.5) * 32);
          c.stroke();
        }
        return toTex(canvas);
      };
      cached = {
        meadowTex: paintMarble(seededRng(seed + 41), '#fffaf0aa', '#f2c95255'),
        alpineTex: paintMarble(seededRng(seed + 42), '#e6ecffaa', '#8fd8ff55'),
        ridgeTex: paintMarble(seededRng(seed + 43), '#fff4d4aa', '#ffd85966'),
      };
    } else if (cliffStyle === 'grid') {
      const paintGrid = () => {
        const { canvas, c } = makeCanvas();
        const g = c.createLinearGradient(0, 0, 0, TEX_H);
        g.addColorStop(0, '#0c1628cc');
        g.addColorStop(0.7, '#080f1eaa');
        g.addColorStop(1, '#080f1e00');
        c.fillStyle = g;
        c.fillRect(0, 0, TEX_W, TEX_H);
        c.strokeStyle = 'rgba(130, 235, 255, 0.36)';
        c.lineWidth = 2;
        for (let x = 0; x <= TEX_W; x += 48) {
          c.beginPath(); c.moveTo(x, 0); c.lineTo(x, TEX_H * 0.85); c.stroke();
        }
        for (let y = 0; y <= TEX_H * 0.85; y += 48) {
          c.beginPath(); c.moveTo(0, y); c.lineTo(TEX_W, y); c.stroke();
        }
        c.strokeStyle = 'rgba(255, 255, 255, 0.55)';
        c.lineWidth = 3;
        c.beginPath(); c.moveTo(0, 6); c.lineTo(TEX_W, 6); c.stroke();
        return toTex(canvas);
      };
      const t = paintGrid();
      cached = { meadowTex: t, alpineTex: t, ridgeTex: t };
    } else if (cliffStyle === 'crystal') {
      const paintCrystal = (rnd: () => number) => {
        const { canvas, c } = makeCanvas();
        const g = c.createLinearGradient(0, 0, 0, TEX_H);
        g.addColorStop(0, '#ffffff44');
        g.addColorStop(0.65, '#3b2e6633');
        g.addColorStop(1, '#1a123000');
        c.fillStyle = g;
        c.fillRect(0, 0, TEX_W, TEX_H);
        for (let i = 0; i < 95; i++) {
          const cx = rnd() * TEX_W;
          const cy = 20 + rnd() * 340;
          const r = 24 + rnd() * 54;
          const sides = 4 + Math.floor(rnd() * 3);
          const bright = rnd() > 0.45;
          for (const ox of OFFSETS) {
            if (cx + ox < -r || cx + ox > TEX_W + r) continue;
            c.beginPath();
            for (let s = 0; s < sides; s++) {
              const ang = (s / sides) * Math.PI * 2 + (i % 5) * 0.2;
              const px = cx + ox + Math.cos(ang) * r;
              const py = cy + Math.sin(ang) * r * 0.72;
              if (s === 0) c.moveTo(px, py);
              else c.lineTo(px, py);
            }
            c.closePath();
            c.fillStyle = bright ? 'rgba(255, 255, 255, 0.26)' : 'rgba(24, 18, 46, 0.28)';
            c.fill();
            c.strokeStyle = 'rgba(255, 255, 255, 0.48)';
            c.lineWidth = 1.6;
            c.stroke();
          }
        }
        return toTex(canvas);
      };
      const t = paintCrystal(seededRng(seed + 51));
      cached = { meadowTex: t, alpineTex: t, ridgeTex: t };
    } else if (cliffStyle === 'brick') {
      const paintBrick = (rnd: () => number) => {
        const { canvas, c } = makeCanvas();
        const g = c.createLinearGradient(0, 0, 0, TEX_H);
        g.addColorStop(0, '#1e192444');
        g.addColorStop(0.75, '#1e192433');
        g.addColorStop(1, '#1e192400');
        c.fillStyle = g;
        c.fillRect(0, 0, TEX_W, TEX_H);
        const rowH = 38;
        const brickW = 96;
        for (let row = 0; row < 11; row++) {
          const y = 8 + row * rowH;
          const off = (row % 2) * (brickW / 2);
          for (let x = -brickW; x < TEX_W + brickW; x += brickW) {
            const shade = rnd() > 0.5 ? 'rgba(255, 252, 240, 0.2)' : 'rgba(22, 18, 28, 0.22)';
            c.fillStyle = shade;
            c.fillRect(x + off + 3, y + 3, brickW - 6, rowH - 6);
            c.strokeStyle = 'rgba(24, 20, 30, 0.42)';
            c.lineWidth = 2.5;
            c.strokeRect(x + off + 2, y + 2, brickW - 4, rowH - 4);
          }
        }
        return toTex(canvas);
      };
      const t = paintBrick(seededRng(seed + 61));
      cached = { meadowTex: t, alpineTex: t, ridgeTex: t };
    } else if (cliffStyle === 'paper') {
      const paintPaper = (rnd: () => number) => {
        const { canvas, c } = makeCanvas();
        c.strokeStyle = 'rgba(28, 24, 20, 0.24)';
        c.lineWidth = 1.6;
        for (let x = -TEX_H; x < TEX_W + TEX_H; x += 22) {
          c.beginPath();
          c.moveTo(x, 0);
          c.lineTo(x + 140, TEX_H * 0.85);
          c.stroke();
        }
        c.strokeStyle = 'rgba(28, 24, 20, 0.14)';
        for (let i = 0; i < 65; i++) {
          const x = rnd() * TEX_W;
          const y = 16 + rnd() * 340;
          const len = 30 + rnd() * 70;
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(x + len, y + (rnd() - 0.5) * 18);
          c.stroke();
        }
        return toTex(canvas);
      };
      const t = paintPaper(seededRng(seed + 71));
      cached = { meadowTex: t, alpineTex: t, ridgeTex: t };
    } else if (cliffStyle === 'striped') {
      const paintStriped = () => {
        const { canvas, c } = makeCanvas();
        const bands = 9;
        for (let b = 0; b < bands; b++) {
          const yBase = 16 + b * 44;
          c.fillStyle = b % 2 === 0 ? 'rgba(255, 255, 255, 0.28)' : 'rgba(28, 18, 40, 0.18)';
          c.beginPath();
          for (let j = 0; j <= 64; j++) {
            const x = (j / 64) * TEX_W;
            const p = (x * Math.PI * 2) / TEX_W;
            const y = yBase + Math.sin(p * 3 + b * 0.7) * 14;
            if (j === 0) c.moveTo(x, y);
            else c.lineTo(x, y);
          }
          for (let j = 64; j >= 0; j--) {
            const x = (j / 64) * TEX_W;
            const p = (x * Math.PI * 2) / TEX_W;
            const y = yBase + 22 + Math.sin(p * 3 + b * 0.7) * 14;
            c.lineTo(x, y);
          }
          c.closePath();
          c.fill();
        }
        return toTex(canvas);
      };
      const t = paintStriped();
      cached = { meadowTex: t, alpineTex: t, ridgeTex: t };
    } else {
      cached = {
        meadowTex: paintMeadow(seededRng(seed + 1)),
        alpineTex: paintAlpine(seededRng(seed + 2)),
        ridgeTex: paintRidge(seededRng(seed + 3)),
      };
    }
    cachedCliffTextures.set(cliffStyle, cached);
  }
  return cached;
}

export function cliffPrint(
  surface: Pt[],
  chasms: readonly { x1: number; x2: number }[],
  random: () => number,
  biomes: BiomeMap = DEFAULT_BIOME_MAP,
  cliffStyle: CliffStyle = 'alpine',
) {
  const { meadowTex, alpineTex, ridgeTex } = getCliffTextures(cliffStyle, random);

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
        pos.push(toX(p.x), toY(p.y) - d * 12, FRONT_Z + 0.014);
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
  const uTime = { value: 0 };
  const uVolcanicPulse = { value: cliffStyle === 'volcanic' ? 1 : 0 };
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    uniforms: {
      uMeadow: { value: meadowTex },
      uAlpine: { value: alpineTex },
      uRidge: { value: ridgeTex },
      uTint,
      uTime,
      uVolcanicPulse,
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
      uniform float uTime;
      uniform float uVolcanicPulse;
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
        vec3 lit = rgb * uTint;
        if (uVolcanicPulse > 0.5 && vBlend.y > 0.01) {
          float magma = smoothstep(0.32, 0.72, r.r - r.b) * smoothstep(0.55, 0.9, r.r) * vBlend.y;
          float pulse = 0.82 + 0.34 * sin(uTime * 2.2 + vUv.x * 8.0 + vUv.y * 3.0);
          lit = mix(lit, rgb * (1.15 * pulse), magma);
        }
        gl_FragColor = vec4(lit, blended.a);
        #include <colorspace_fragment>
      }`,
  });

  const mesh = new THREE.Mesh(geo, mat);
  return {
    mesh,
    applyAtmosphere(a: Atmosphere) {
      uTint.value.setRGB(1, 1, 1).lerp(a.light, 0.45);
    },
    updateTime(t: number) {
      uTime.value = t;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}
