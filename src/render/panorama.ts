import * as THREE from 'three';
import type { LevelVisualTheme } from '../sim/level';
import type { WindState } from '../sim/sim';
import type { Atmosphere } from './atmosphere';
import { seededRng } from './rng';
import { getTheme, type PanoramaStyle } from './themes';

const STYLE_SEEDS: Record<PanoramaStyle, number> = {
  sunny: 32,
  autumn: 112,
  glacier: 224,
  volcanic: 336,
  desert: 448,
};

const panoramaTexCache = new Map<PanoramaStyle, readonly [THREE.CanvasTexture, THREE.CanvasTexture, THREE.CanvasTexture]>();

// Paint three seamless paper cutouts per theme lazily. Their different scroll rates give depth without
// filling the shadow map with thousands of distant trees.
function paint(layer: 0 | 1 | 2, style: PanoramaStyle) {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 640;
  const ctx = canvas.getContext('2d')!;
  const random = seededRng(STYLE_SEEDS[style] + layer);
  function shape(color: string | CanvasGradient, ...points: number[]) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    ctx.closePath();
    ctx.fill();
  }
  function wash(y: number, top: string, bottom: string, h = 225) {
    const gradient = ctx.createLinearGradient(0, y, 0, y + h);
    gradient.addColorStop(0, top);
    gradient.addColorStop(1, bottom);
    return gradient;
  }

  if (style === 'sunny') {
    if (layer === 0) {
      // Place overlapping crags in two passes, lit on their left faces.
      for (let row = 0; row < 2; row++) {
        const light = wash(120, row ? '#92b9d6' : '#bad8ea', '#e2f3ef');
        const dark = wash(120, row ? '#658bb9' : '#94b3d5', '#c4e5ec');
        for (let i = 0; i < 10; i++) {
          const summit = i * 204.8 + random() * 80;
          const y = 83 + row * 62 + random() * 103;
          const w = 172 + random() * 110;
          const h = 200 + random() * 95;
          for (const offset of [-2048, 0, 2048]) {
            ctx.save();
            ctx.translate(summit + offset, y);
            ctx.scale(w / 200, h / 240);
            shape(light, -245,250,-99,93,-79,84,-49,42,-39,43,0,0,61,83,190,240,225,600,-245,600);
            shape(dark, 0,0,36,44,50,48,85,103,108,115,240,250,240,600,-110,600,-15,146,8,94,-9,76);
            shape('#ffffffed', -79,84,-49,42,-39,43,0,0,1,39,-5,69,-19,48,-39,75,-36,60);
            shape('#dce9fa', 0,0,36,44,50,48,75,87,43,65,49,79,17,47,13,61,-5,69);
            shape('#ffffff55', -105,136,-44,79,-65,115);
            shape('#435e9026', 35,74,112,171,64,130);
            ctx.restore();
          }
        }
      }
    } else {
      const near = layer === 2;
      const color = wash(near ? 304 : 242, near ? '#357882' : '#6595ae', near ? '#9bcdbd' : '#c8e8e6');
      function ridge(x: number) {
        const p = x * Math.PI / 1024;
        return (near ? 370 : 304) + Math.sin(3*p + layer)*40 + Math.cos(7*p)*13 + Math.sin(13*p)*6;
      }
      for (let x = 0; x < 2048; x += 6) {
        const y = ridge(x);
        shape(color, x, y, x + 7, ridge(x + 7), x + 7, 640, x, 640);
        // Softer layered evergreen clusters instead of uniform spiky sawteeth.
        const h = (near ? 44 : 22) * (0.35 + random() * 0.85);
        const w = h * (0.3 + random() * 0.12);
        for (const cx of [x, x + (x < 1024 ? 2048 : -2048)]) {
          shape(color, cx, y - h, cx + w * 0.65, y - h * 0.45, cx + w * 0.42, y - h * 0.5, cx + w, y + 6, cx - w, y + 6, cx - w * 0.42, y - h * 0.5, cx - w * 0.65, y - h * 0.45);
        }
      }
      // Subtle translucent valley mist band along the lower ridge base for depth separation.
      const valleyMist = wash(near ? 445 : 375, 'rgba(224, 242, 248, 0)', 'rgba(224, 242, 248, 0.34)', 180);
      ctx.fillStyle = valleyMist;
      ctx.fillRect(0, near ? 445 : 375, 2048, 240);
    }
  } else if (style === 'autumn') {
    if (layer === 0) {
      // Distant moody storm-anvil cloud silhouettes looming behind Thunderhead peaks.
      const anvilWash = wash(40, 'rgba(72, 62, 98, 0.42)', 'rgba(130, 96, 128, 0.0)', 185);
      for (const [ax, ay, aw, ah] of [
        [420, 62, 340, 120],
        [1360, 50, 410, 135],
      ] as const) {
        for (const offset of [-2048, 0, 2048]) {
          shape(
            anvilWash,
            ax + offset - aw * 0.52,
            ay + ah,
            ax + offset - aw * 0.34,
            ay + ah * 0.3,
            ax + offset - aw * 0.48,
            ay + ah * 0.08,
            ax + offset + aw * 0.46,
            ay + ah * 0.05,
            ax + offset + aw * 0.32,
            ay + ah * 0.35,
            ax + offset + aw * 0.5,
            ay + ah,
          );
        }
      }
      // Sharper craggy slate peaks with sparse high snow streaks.
      for (let row = 0; row < 2; row++) {
        const light = wash(110, row ? '#767a94' : '#9698b0', '#dfd2cf');
        const dark = wash(110, row ? '#4b4d68' : '#656784', '#b8a8b4');
        for (let i = 0; i < 11; i++) {
          const summit = i * (2048 / 11) + random() * 68;
          const y = 74 + row * 68 + random() * 98;
          const w = 152 + random() * 96;
          const h = 215 + random() * 105;
          for (const offset of [-2048, 0, 2048]) {
            ctx.save();
            ctx.translate(summit + offset, y);
            ctx.scale(w / 200, h / 240);
            shape(light, -230,255,-112,118,-72,72,-35,34,-12,14,0,0,52,78,185,250,220,600,-230,600);
            shape(dark, 0,0,28,38,44,44,82,110,124,132,235,255,235,600,-95,600,-12,140,12,86,-6,66);
            // Sparse high wind-scoured snow veins along the sharp ridge crest.
            shape('#fff6ebd4', -56,64,-35,34,-12,14,0,0,-3,38,-22,52,-32,46);
            shape('#d7dbe8c0', 0,0,28,38,40,42,16,32,4,44,-3,38);
            shape('#2d2b4530', 30,68,118,182,58,128);
            ctx.restore();
          }
        }
      }
    } else {
      // Warm amber, burnt-sienna, and slate-blue conifer timberlines.
      const near = layer === 2;
      const baseColor = wash(near ? 306 : 244, near ? '#6a463d' : '#7b6172', near ? '#c49674' : '#c8a89d');
      const canopyColors = near
        ? ['#a85832', '#c87e34', '#394f6d', '#864232']
        : ['#8c5b4c', '#a97554', '#586780', '#7c5358'];
      function ridge(x: number) {
        const p = x * Math.PI / 1024;
        return (near ? 372 : 306) + Math.sin(3 * p + layer + 0.4) * 38 + Math.cos(7 * p) * 14 + Math.sin(13 * p) * 7;
      }
      for (let x = 0; x < 2048; x += 4) {
        const h = (near ? 46 : 23) * (0.24 + random());
        const w = h * 0.25;
        const y = ridge(x);
        shape(baseColor, x, y, x + 5, ridge(x + 5), x + 5, 640, x, 640);
        const treeCol = canopyColors[Math.floor(random() * canopyColors.length)];
        for (const cx of [x, x + (x < 1024 ? 2048 : -2048)]) {
          shape(treeCol, cx, y - h, cx + w * 0.72, y - h * 0.44, cx + w * 0.4, y - h * 0.48, cx + w, y + 6, cx - w, y + 6, cx - w * 0.4, y - h * 0.48, cx - w * 0.72, y - h * 0.44);
        }
      }
    }
  } else if (style === 'glacier') {
    if (layer === 0) {
      // Faceted cyan-white crystalline glacier spires & sharp serac ridges.
      for (let row = 0; row < 2; row++) {
        const light = wash(95, row ? '#9ce2f4' : '#d2f5ff', '#eafbff');
        const dark = wash(95, row ? '#4e8cb8' : '#70b3d4', '#bcebf7');
        for (let i = 0; i < 12; i++) {
          const summit = i * (2048 / 12) + random() * 65;
          const y = 64 + row * 68 + random() * 94;
          const w = 140 + random() * 90;
          const h = 230 + random() * 115;
          for (const offset of [-2048, 0, 2048]) {
            ctx.save();
            ctx.translate(summit + offset, y);
            ctx.scale(w / 200, h / 240);
            shape(light, -210,255,-118,125,-66,58,-28,24,0,0,46,66,165,245,205,600,-210,600);
            shape(dark, 0,0,34,54,58,64,98,136,205,255,205,600,-78,600,-8,145,14,74,-6,52);
            // Crisp specular crystalline planes.
            shape('#fffffffa', -66,58,-28,24,0,0,-4,88,-38,76);
            shape('#c9f6ffdd', 0,0,34,54,18,98,-4,88);
            shape('#ffffff75', -98,148,-46,82,-22,126);
            shape('#23547838', 24,78,94,174,46,134);
            ctx.restore();
          }
        }
      }
    } else if (layer === 1) {
      // Layered ice shelves & stepped serac walls.
      const shelfTop = wash(235, '#8cd6ec', '#d8f6ff');
      const shelfShade = wash(250, '#5a9ec2', '#aee4f5');
      function shelf(x: number) {
        const p = x * Math.PI / 1024;
        return 304 + Math.sin(2 * p + 0.6) * 34 + Math.cos(6 * p) * 16 + Math.sin(11 * p) * 7;
      }
      for (let x = 0; x < 2048; x += 16) {
        const y0 = shelf(x);
        const y1 = shelf(x + 16);
        shape(shelfTop, x, y0, x + 17, y1, x + 17, 640, x, 640);
        // Faceted ice-wall step highlights.
        if (random() < 0.42) {
          const sh = 18 + random() * 34;
          const sw = 18 + random() * 26;
          for (const cx of [x, x + (x < 1024 ? 2048 : -2048)]) {
            shape('#e6faffcc', cx, y0 - sh, cx + sw * 0.45, y0 - sh * 0.72, cx + sw * 0.45, y0 + 18, cx, y0 + 14);
            shape(shelfShade, cx + sw * 0.45, y0 - sh * 0.72, cx + sw, y0 + 10, cx + sw * 0.45, y0 + 18);
          }
        }
      }
    } else {
      // Frosted polar pine + jagged ice-wall silhouettes.
      const baseColor = wash(305, '#2b6b82', '#8dd0e4');
      function ridge(x: number) {
        const p = x * Math.PI / 1024;
        return 374 + Math.sin(3 * p + 2.1) * 38 + Math.cos(7 * p) * 14 + Math.sin(13 * p) * 6;
      }
      for (let x = 0; x < 2048; x += 5) {
        const y = ridge(x);
        shape(baseColor, x, y, x + 6, ridge(x + 6), x + 6, 640, x, 640);
        if (random() < 0.28) {
          const sh = 26 + random() * 34;
          const sw = 12 + random() * 14;
          for (const cx of [x, x + (x < 1024 ? 2048 : -2048)]) {
            shape('#a8ebffbb', cx, y - sh, cx + sw * 0.65, y + 6, cx - sw * 0.5, y + 6);
            shape('#4c94b2dd', cx, y - sh, cx + sw * 0.65, y + 6, cx + sw * 0.1, y + 6);
          }
        } else {
          const h = 44 * (0.24 + random());
          const w = h * 0.24;
          for (const cx of [x, x + (x < 1024 ? 2048 : -2048)]) {
            shape(baseColor, cx, y - h, cx + w * 0.7, y - h * 0.44, cx + w * 0.4, y - h * 0.48, cx + w, y + 6, cx - w, y + 6, cx - w * 0.4, y - h * 0.48, cx - w * 0.7, y - h * 0.44);
            shape('#eef9ffaa', cx, y - h, cx + w * 0.36, y - h * 0.72, cx - w * 0.36, y - h * 0.72);
          }
        }
      }
    }
  } else if (style === 'desert') {
    // 'desert': distant stepped sun-pyramids + obelisk skyline, layered terracotta canyon mesas, and sandstone spires/dunes.
    if (layer === 0) {
      // Distant stepped sun-pyramids, temple obelisk silhouettes, and shimmering mirage haze horizon wash.
      const pyrLit = wash(95, '#ebb478', '#f8dfa8', 300);
      const pyrDark = wash(95, '#be7446', '#e3b07a', 300);
      for (const [px, py, w, h] of [
        [280, 126, 330, 265],
        [980, 88, 450, 325],
        [1640, 138, 310, 250],
      ] as const) {
        for (const offset of [-2048, 0, 2048]) {
          ctx.save();
          ctx.translate(px + offset, py);
          shape(pyrLit, -w * 0.55, h, 0, 0, w * 0.14, h, -w * 0.55, 640);
          shape(pyrDark, 0, 0, w * 0.55, h, w * 0.55, 640, -w * 0.08, 640);
          // Stepped masonry terraces across the pyramid faces.
          for (let step = 1; step <= 4; step++) {
            const sy = h * (0.24 * step);
            const sw = w * 0.52 * (sy / h);
            shape('rgba(130, 66, 34, 0.22)', -sw, sy, sw, sy, sw * 1.02, sy + 7, -sw * 1.02, sy + 7);
          }
          // Golden pyramid capstone catching the sun.
          shape('#ffe484', -w * 0.085, h * 0.16, 0, 0, w * 0.085, h * 0.16, 0, h * 0.2);
          ctx.restore();
        }
      }
      // Distant sunlit obelisk spires & temple pylons along the horizon between pyramids.
      for (const [ox, oy, oh] of [
        [630, 238, 125],
        [690, 268, 92],
        [1365, 224, 140],
        [1920, 252, 110],
      ] as const) {
        for (const offset of [-2048, 0, 2048]) {
          const x = ox + offset;
          shape(pyrLit, x - 11, oy + oh, x - 6, oy + 18, x, oy, x + 6, oy + 18, x + 11, oy + oh);
          shape(pyrDark, x, oy, x + 6, oy + 18, x + 11, oy + oh, x + 1, oy + oh);
          shape('#ffe894', x - 6, oy + 18, x, oy, x + 6, oy + 18);
        }
      }
      // Subtle translucent mirage heat-haze bands across the lower horizon.
      const haze = wash(275, 'rgba(255, 240, 196, 0)', 'rgba(255, 232, 178, 0.36)', 185);
      ctx.fillStyle = haze;
      ctx.fillRect(0, 275, 2048, 230);
    } else if (layer === 1) {
      // Layered terracotta mesas & eroded sandstone canyon walls.
      const mesaLit = wash(215, '#c97648', '#ebbc82', 260);
      const mesaDark = wash(220, '#9e5334', '#d49966', 260);
      function ridge(x: number) {
        const p = (x * Math.PI) / 1024;
        return 320 + Math.sin(2 * p + 0.5) * 28 + Math.cos(5 * p) * 14;
      }
      for (let x = 0; x < 2048; x += 12) {
        const y0 = ridge(x);
        const y1 = ridge(x + 12);
        shape(mesaLit, x, y0, x + 13, y1, x + 13, 640, x, 640);
      }
      for (let i = 0; i < 8; i++) {
        const cx = i * 256 + 48 + random() * 110;
        const base = ridge(cx);
        const mw = 95 + random() * 110;
        const mh = 48 + random() * 68;
        for (const offset of [-2048, 0, 2048]) {
          const mx = cx + offset;
          shape(mesaLit, mx - mw * 0.52, base + 20, mx - mw * 0.36, base - mh, mx + mw * 0.34, base - mh, mx + mw * 0.52, base + 20);
          shape(mesaDark, mx + mw * 0.04, base - mh, mx + mw * 0.34, base - mh, mx + mw * 0.52, base + 20, mx + mw * 0.14, base + 20);
          // Horizontal ochre strata across each mesa face.
          shape('rgba(255, 224, 162, 0.25)', mx - mw * 0.38, base - mh * 0.55, mx + mw * 0.36, base - mh * 0.55, mx + mw * 0.4, base - mh * 0.44, mx - mw * 0.4, base - mh * 0.44);
        }
      }
    } else {
      // Sweeping golden desert dunes + sculpted sandstone spires, ruined temple arches & arid desert scrub!
      const duneLit = wash(310, '#b56338', '#e0a262', 250);
      const duneShade = wash(330, '#8d4728', '#c4814a', 250);
      function dune(x: number) {
        const p = (x * Math.PI) / 1024;
        return 384 + Math.sin(3 * p + 1.1) * 34 + Math.cos(6 * p) * 12;
      }
      for (let x = 0; x < 2048; x += 8) {
        const y0 = dune(x);
        const y1 = dune(x + 8);
        shape(duneLit, x, y0, x + 9, y1, x + 9, 640, x, 640);
        if (y1 > y0) shape(duneShade, x, y0 + 8, x + 9, y1 + 8, x + 9, 640, x, 640);
      }
      // Silhouetted sandstone hoodoo spires, weathered temple columns & sparse arid scrub.
      for (let i = 0; i < 16; i++) {
        const sx = i * 128 + 20 + random() * 75;
        const base = dune(sx);
        const sh = 26 + random() * 44;
        const sw = 12 + random() * 18;
        for (const offset of [-2048, 0, 2048]) {
          const cx = sx + offset;
          if (i % 4 === 0) {
            // Broken sandstone arch lintel silhouette.
            shape('#9a4e2c', cx - 22, base + 12, cx - 22, base - sh, cx - 10, base - sh, cx - 10, base + 12);
            shape('#864124', cx + 10, base + 12, cx + 10, base - sh, cx + 22, base - sh, cx + 22, base + 12);
            shape('#b56034', cx - 26, base - sh + 2, cx - 26, base - sh - 10, cx + 26, base - sh - 10, cx + 26, base - sh + 2);
          } else {
            // Wind-eroded sandstone spire.
            shape('#a85832', cx - sw * 0.55, base + 10, cx - sw * 0.25, base - sh, cx + sw * 0.18, base - sh * 0.92, cx + sw * 0.5, base + 10);
            shape('#7d3d22', cx + sw * 0.04, base - sh * 0.96, cx + sw * 0.18, base - sh * 0.92, cx + sw * 0.5, base + 10, cx + sw * 0.08, base + 10);
          }
        }
      }
    }
  } else {
    // 'volcanic': jagged caldera peaks + central glowing volcano cone, dark basalt mesa ridge, lush palm/jungle canopy.
    if (layer === 0) {
      // Back row jagged volcanic crags.
      const backLit = wash(110, '#5a4252', '#a86a5e', 260);
      const backDark = wash(110, '#342436', '#76484e', 260);
      for (let i = 0; i < 9; i++) {
        const summit = i * (2048 / 9) + random() * 75;
        const y = 115 + random() * 95;
        const w = 175 + random() * 110;
        const h = 190 + random() * 90;
        for (const offset of [-2048, 0, 2048]) {
          ctx.save();
          ctx.translate(summit + offset, y);
          ctx.scale(w / 200, h / 240);
          shape(backLit, -240,260,-105,112,-58,54,-20,20,0,0,58,84,185,250,220,600,-240,600);
          shape(backDark, 0,0,34,48,74,108,225,255,225,600,-95,600,-12,135,10,82);
          ctx.restore();
        }
      }
      // Prominent central volcanic caldera cone with glowing amber crater rim & drifting ash plume.
      const volcanoX = 1024;
      const coneY = 128;
      for (const offset of [-2048, 0, 2048]) {
        ctx.save();
        ctx.translate(volcanoX + offset, coneY);
        // Drifting charcoal ash-plume silhouette rising above the crater.
        ctx.fillStyle = 'rgba(46, 36, 46, 0.42)';
        for (const [px, py, rx, ry] of [
          [0, -24, 52, 26],
          [38, -56, 78, 32],
          [104, -82, 108, 38],
          [184, -96, 130, 34],
          [-26, -42, 46, 22],
        ] as const) {
          ctx.beginPath();
          ctx.ellipse(px, py, rx, ry, -0.08, 0, Math.PI * 2);
          ctx.fill();
        }
        // Subtle warm backlit magma glow above the caldera rim.
        const rimGlow = ctx.createRadialGradient(0, -6, 6, 0, -6, 118);
        rimGlow.addColorStop(0, 'rgba(255, 178, 64, 0.72)');
        rimGlow.addColorStop(0.45, 'rgba(255, 102, 34, 0.34)');
        rimGlow.addColorStop(1, 'rgba(255, 82, 24, 0)');
        ctx.fillStyle = rimGlow;
        ctx.beginPath();
        ctx.ellipse(0, -6, 118, 62, 0, 0, Math.PI * 2);
        ctx.fill();

        const coneLit = wash(0, '#4f3644', '#8f5550', 340);
        const coneDark = wash(0, '#2c1e2e', '#623a42', 340);
        shape(coneLit, -340,340,-165,165,-78,44,-54,0,54,0,94,68,260,260,340,560,-340,560);
        shape(coneDark, 8,0,54,0,94,68,260,260,340,560,-70,560,-10,165,24,84);
        // Glowing orange-amber crater rim notch.
        shape('#ff8c2c', -50,2,-22,-8,0,-2,24,-9,50,2,26,12,-24,12);
        shape('#ffd466', -30,1,0,-5,30,1,12,7,-12,7);
        ctx.restore();
      }
    } else if (layer === 1) {
      // Dark basalt mesa & crag ridge (no snow).
      const mesaColor = wash(242, '#4a353e', '#8e5954', 260);
      const mesaShade = wash(250, '#32232d', '#6b4244', 260);
      function ridge(x: number) {
        const p = x * Math.PI / 1024;
        return 312 + Math.sin(3 * p + 0.9) * 34 + Math.cos(6 * p) * 18 + Math.sin(11 * p) * 8;
      }
      for (let x = 0; x < 2048; x += 12) {
        const y0 = ridge(x);
        const y1 = ridge(x + 12);
        shape(mesaColor, x, y0, x + 13, y1, x + 13, 640, x, 640);
        if (random() < 0.22) {
          const mw = 34 + random() * 54;
          const mh = 18 + random() * 34;
          for (const cx of [x, x + (x < 1024 ? 2048 : -2048)]) {
            shape(mesaColor, cx - mw * 0.5, y0 + 10, cx - mw * 0.34, y0 - mh, cx + mw * 0.34, y0 - mh, cx + mw * 0.5, y0 + 10);
            shape(mesaShade, cx, y0 - mh, cx + mw * 0.34, y0 - mh, cx + mw * 0.5, y0 + 10, cx, y0 + 10);
          }
        }
      }
    } else {
      // Lush tropical palm-frond + rounded jungle canopy silhouettes (zero alpine conifers!).
      const canopyColor = wash(305, '#1d694c', '#4ea673', 260);
      const palmColor = '#17543e';
      function ridge(x: number) {
        const p = x * Math.PI / 1024;
        return 378 + Math.sin(3 * p + 2.2) * 32 + Math.cos(7 * p) * 14 + Math.sin(13 * p) * 6;
      }
      // Solid rolling jungle canopy base.
      for (let x = 0; x < 2048; x += 8) {
        const y0 = ridge(x);
        const y1 = ridge(x + 8);
        shape(canopyColor, x, y0, x + 9, y1, x + 9, 640, x, 640);
      }
      // Rounded jungle canopy domes.
      for (let x = 0; x < 2048; x += 18 + random() * 20) {
        const y = ridge(x);
        const rx = 18 + random() * 24;
        const ry = 14 + random() * 18;
        ctx.fillStyle = canopyColor;
        for (const cx of [x, x + (x < 1024 ? 2048 : -2048)]) {
          ctx.beginPath();
          ctx.ellipse(cx, y + 2, rx, ry, 0, Math.PI, Math.PI * 2);
          ctx.fill();
        }
      }
      // Arching tropical palm silhouettes popping above the jungle canopy.
      for (let x = 16; x < 2048; x += 36 + random() * 44) {
        const y = ridge(x);
        const trunkH = 34 + random() * 34;
        const lean = (random() - 0.5) * 18;
        for (const cx of [x, x + (x < 1024 ? 2048 : -2048)]) {
          const topX = cx + lean;
          const topY = y - trunkH;
          ctx.strokeStyle = palmColor;
          ctx.lineWidth = 4.5;
          ctx.beginPath();
          ctx.moveTo(cx, y + 8);
          ctx.quadraticCurveTo(cx + lean * 0.4, y - trunkH * 0.55, topX, topY);
          ctx.stroke();
          // 5 arching fronds radiating from the crown.
          ctx.fillStyle = palmColor;
          for (const [ang, len] of [
            [-2.55, 22],
            [-1.95, 25],
            [-1.15, 24],
            [-0.45, 22],
            [0.15, 18],
          ] as const) {
            const ex = topX + Math.cos(ang) * len;
            const ey = topY + Math.sin(ang) * len + 7;
            const mx = topX + Math.cos(ang) * len * 0.55;
            const my = topY + Math.sin(ang) * len * 0.55 - 5;
            ctx.beginPath();
            ctx.moveTo(topX, topY);
            ctx.quadraticCurveTo(mx, my, ex, ey);
            ctx.quadraticCurveTo(mx, my + 6, topX, topY + 2);
            ctx.closePath();
            ctx.fill();
          }
        }
      }
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  return map;
}

function getPanoramaTextures(style: PanoramaStyle): readonly [THREE.CanvasTexture, THREE.CanvasTexture, THREE.CanvasTexture] {
  let triplet = panoramaTexCache.get(style);
  if (!triplet) {
    triplet = [paint(0, style), paint(1, style), paint(2, style)];
    panoramaTexCache.set(style, triplet);
  }
  return triplet;
}

const STAR_COUNT = 88;

function createStarfield() {
  const random = seededRng(907);
  const positions = new Float32Array(STAR_COUNT * 3);
  const phases = new Float32Array(STAR_COUNT);
  const sizes = new Float32Array(STAR_COUNT);
  const colors = new Float32Array(STAR_COUNT * 3);
  const col = new THREE.Color();
  const palette = [0xffffff, 0xfff5d6, 0xd8f0ff, 0xffe4c4];
  for (let i = 0; i < STAR_COUNT; i++) {
    positions[i * 3] = (random() - 0.5) * 1.08;
    positions[i * 3 + 1] = 0.04 + random() * 0.45;
    positions[i * 3 + 2] = 0;
    phases[i] = random() * Math.PI * 2;
    sizes[i] = 3.0 + random() * 3.6;
    col.setHex(palette[i % palette.length]);
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const uniforms = {
    uTime: { value: 0 },
    uOpacity: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    blending: THREE.AdditiveBlending,
    vertexColors: true,
    uniforms,
    vertexShader: /* glsl */ `
      attribute float aPhase;
      attribute float aSize;
      uniform float uTime;
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        vColor = color;
        vTwinkle = 0.62 + 0.38 * sin(uTime * (1.7 + fract(aPhase) * 1.4) + aPhase);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * (0.85 + 0.3 * vTwinkle);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5)) * 2.0;
        float glow = smoothstep(1.0, 0.0, d);
        glow = glow * glow;
        gl_FragColor = vec4(vColor, glow * vTwinkle * uOpacity);
        #include <colorspace_fragment>
      }`,
  });
  const points = new THREE.Points(geo, mat);
  points.name = 'panoramaStarfield';
  points.visible = false;
  points.frustumCulled = false;
  return { points, geo, mat, uniforms };
}

export class Panorama {
  private currentStyle: PanoramaStyle = 'sunny';
  private layers: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[];
  private layerUniforms: { uFogColor: { value: THREE.Color }; uHaze: { value: number } }[] = [];
  private baseCamY: number | null = null;
  private auroraUniforms = {
    uTime: { value: 0 },
    uOpacity: { value: 0 },
    uFlare: { value: 0 },
  };
  private aurora: THREE.Mesh;
  private auroraFlare = 0;
  private lastAuroraT: number | null = null;
  private starField: THREE.Points;
  private starUniforms: { uTime: { value: number }; uOpacity: { value: number } };
  private starGeo: THREE.BufferGeometry;
  private starMat: THREE.ShaderMaterial;
  private auroraAllowed = true;
  private reducedMotion = false;

  constructor(scene: THREE.Scene) {
    const initialMaps = getPanoramaTextures('sunny');
    this.layers = ([0, 1, 2] as const).map((i) => {
      // Soft translucent layers with true atmospheric perspective haze mix (preserving glowing volcano/snow peaks!).
      const uniforms = { uFogColor: { value: new THREE.Color(0xc4e5fb) }, uHaze: { value: 0.25 } };
      this.layerUniforms.push(uniforms);
      const material = new THREE.MeshBasicMaterial({
        map: initialMaps[i],
        fog: false,
        transparent: true,
        depthWrite: false,
        alphaTest: 0.01,
      });
      material.onBeforeCompile = (shader) => {
        shader.uniforms.uFogColor = uniforms.uFogColor;
        shader.uniforms.uHaze = uniforms.uHaze;
        shader.fragmentShader =
          'uniform vec3 uFogColor; uniform float uHaze;\n' +
          shader.fragmentShader.replace(
            '#include <map_fragment>',
            `#include <map_fragment>
            // Preserve luminous warm volcanic glow while mixing cooler peaks smoothly toward atmospheric haze.
            float glowKeep = smoothstep(0.65, 1.0, diffuseColor.r - diffuseColor.b);
            diffuseColor.rgb = mix(diffuseColor.rgb, uFogColor, uHaze * (1.0 - glowKeep * 0.65));`,
          );
      };
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(), material);
      // Leave room at -20 so SunView's disc/halo can set behind the nearer mountain ridges (-18, -16) while sunbeams (-12) wash across valleys!
      mesh.renderOrder = -22 + i * 3;
      return mesh;
    });
    scene.add(...this.layers);
    // Single undulating Aurora Borealis curtain ribbon mesh (emerald #4cf5b5 + violet #9a6bff).
    const auroraGeo = new THREE.PlaneGeometry(1, 1, 24, 1);
    const auroraMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
      uniforms: this.auroraUniforms,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uOpacity;
        uniform float uFlare;
        varying vec2 vUv;
        void main() {
          float speed = 1.0 + uFlare * 0.95;
          float waveA = sin(vUv.x * 7.5 + uTime * 0.55 * speed) * 0.14 + sin(vUv.x * 15.0 - uTime * 0.38 * speed) * 0.06;
          float waveB = cos(vUv.x * 5.2 - uTime * 0.42 * speed) * 0.12 + sin(vUv.x * 11.5 + uTime * 0.65 * speed) * 0.05;
          float bandA = smoothstep(0.0, 0.22, vUv.y - 0.34 - waveA) * (1.0 - smoothstep(0.56 + waveA, 0.96, vUv.y));
          float bandB = smoothstep(0.0, 0.2, vUv.y - 0.44 - waveB) * (1.0 - smoothstep(0.68 + waveB, 0.98, vUv.y));
          float curtain = 0.65 + 0.35 * sin(vUv.x * 38.0 + uTime * 0.9 * speed + sin(vUv.x * 9.0) * 2.0);
          float edge = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
          vec3 emerald = vec3(0.298, 0.961, 0.710);
          vec3 violet = vec3(0.604, 0.420, 1.000);
          vec3 magenta = vec3(1.0, 0.42, 0.86);
          vec3 col = mix(emerald, mix(violet, magenta, uFlare * 0.55), smoothstep(0.45, 0.85, vUv.y - waveA * 0.5));
          col *= 1.0 + uFlare * 0.45;
          float alpha = clamp((bandA * 0.72 + bandB * 0.48) * curtain * (1.0 + uFlare * 0.75), 0.0, 1.0) * edge * uOpacity;
          gl_FragColor = vec4(col, alpha);
          #include <colorspace_fragment>
        }`,
    });
    this.aurora = new THREE.Mesh(auroraGeo, auroraMat);
    this.aurora.visible = false;
    this.aurora.frustumCulled = false;
    this.aurora.renderOrder = -24;
    // Keep aurora as scene child index 3 (right after the 3 ridge planes).
    scene.add(this.aurora);

    const stars = createStarfield();
    this.starField = stars.points;
    this.starField.renderOrder = -26;
    this.starGeo = stars.geo;
    this.starMat = stars.mat;
    this.starUniforms = stars.uniforms;
    scene.add(this.starField);
  }

  setQuality(quality: 'low' | 'medium' | 'high') {
    this.auroraAllowed = quality !== 'low';
    if (!this.auroraAllowed) {
      this.aurora.visible = false;
      this.starField.visible = false;
    }
  }

  setReducedMotion(reducedMotion: boolean) {
    this.reducedMotion = reducedMotion;
  }

  /** Trigger a dramatic celebratory Aurora Borealis flare on Mt. Wipeout summit boops. */
  triggerAuroraFlare() {
    this.auroraFlare = 1;
  }

  resetFlare() {
    this.auroraFlare = 0;
    this.auroraUniforms.uFlare.value = 0;
    this.lastAuroraT = null;
  }

  update(camera: THREE.PerspectiveCamera, a: Atmosphere, t = 0, theme: LevelVisualTheme = 'sunny') {
    const profile = getTheme(theme);
    const style = profile.panorama.style;
    if (style !== this.currentStyle) {
      this.currentStyle = style;
      this.baseCamY = null;
      const maps = getPanoramaTextures(style);
      for (let i = 0; i < 3; i++) {
        this.layers[i].material.map = maps[i];
        this.layers[i].material.needsUpdate = true;
      }
    }
    if (this.baseCamY === null) this.baseCamY = camera.position.y;
    const altDelta = THREE.MathUtils.clamp((camera.position.y - this.baseCamY) * 0.0022, -0.09, 0.12);

    this.layers.forEach((plane, i) => {
      const depth = 340 - i * 33;
      const height = 2 * depth * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      plane.position.copy(camera.position);
      plane.quaternion.copy(camera.quaternion);
      plane.translateZ(-depth);
      plane.scale.set(height * camera.aspect, height, 1);
      const map = plane.material.map!;
      map.repeat.x = camera.aspect * 640 / 2048;
      map.offset.x = 0.5 - map.repeat.x / 2 + camera.position.x * [0.002, 0.005, 0.009][i];
      // Couple vertical horizon shift to both climb progress AND live camera altitude (so diving into bowls lifts distant peaks!).
      const climbShift = a.climb * (i === 0 ? 0.055 : i * 0.14);
      const altShift = altDelta * (i === 0 ? 0.45 : i === 1 ? 0.85 : 1.15);
      map.offset.y = THREE.MathUtils.clamp(climbShift + altShift, -0.06, 0.36);
      // True aerial perspective mix (keeps snow & volcanic crater glow luminous instead of darkening them!).
      const u = this.layerUniforms[i];
      u.uFogColor.value.copy(a.fog);
      const distFactor = i === 0 ? 0.42 : i === 1 ? 0.28 : 0.16;
      u.uHaze.value = THREE.MathUtils.clamp(distFactor + a.climb * 0.16 + a.dusk * 0.12, 0.12, 0.68);
    });

    const dt = this.lastAuroraT === null ? 1 / 60 : THREE.MathUtils.clamp(t - this.lastAuroraT, 0, 0.1);
    this.lastAuroraT = t;
    if (this.auroraFlare > 0) {
      this.auroraFlare = Math.max(0, this.auroraFlare - dt / 2.4);
    }

    const auroraStrength =
      profile.auroraSky && this.auroraAllowed
        ? Math.min(1, 0.22 + 0.62 * THREE.MathUtils.smoothstep(a.climb, 0.35, 0.72) + this.auroraFlare * 0.32)
        : 0;
    this.aurora.visible = auroraStrength > 0.01;
    if (this.aurora.visible) {
      const depth = 355;
      const height = 2 * depth * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      this.aurora.position.copy(camera.position);
      this.aurora.quaternion.copy(camera.quaternion);
      this.aurora.translateZ(-depth);
      this.aurora.translateY(height * 0.16);
      this.aurora.scale.set(height * camera.aspect * 1.15, height * 0.52, 1);
      this.auroraUniforms.uTime.value = this.reducedMotion ? 0 : t;
      this.auroraUniforms.uOpacity.value = auroraStrength;
      this.auroraUniforms.uFlare.value = this.auroraFlare;
    }

    // Dusk & high-altitude starfield (1 draw call, hidden on low quality or daytime).
    const duskStar = THREE.MathUtils.smoothstep(a.dusk, 0.22, 0.78) * 0.85;
    const starAlpha = THREE.MathUtils.clamp(duskStar + profile.panorama.starBoost(a.climb), 0, 0.9);
    this.starField.visible = this.auroraAllowed && starAlpha >= 0.02;
    if (this.starField.visible) {
      const depth = 360;
      const height = 2 * depth * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      this.starField.position.copy(camera.position);
      this.starField.quaternion.copy(camera.quaternion);
      this.starField.translateZ(-depth);
      this.starField.scale.set(height * camera.aspect, height, 1);
      this.starUniforms.uTime.value = this.reducedMotion ? 0 : t;
      this.starUniforms.uOpacity.value = starAlpha;
    }
  }

  dispose() {
    for (const plane of this.layers) {
      plane.geometry.dispose();
      plane.material.dispose();
      plane.removeFromParent();
    }
    this.aurora.geometry.dispose();
    (this.aurora.material as THREE.Material).dispose();
    this.aurora.removeFromParent();
    this.starGeo.dispose();
    this.starMat.dispose();
    this.starField.removeFromParent();
  }
}

function softFlakeTexture() {
  const size = 32;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.85)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Snow falls behind the action in one draw call. Wrap positions in camera space
 * so there's no empty patch when the view catches up after a fall. */
export class Flurries {
  private positions = new THREE.BufferAttribute(new Float32Array(180 * 3), 3);
  private flakes = new THREE.Points(
    new THREE.BufferGeometry(),
    new THREE.PointsMaterial({
      size: 0.22,
      map: softFlakeTexture(),
      alphaTest: 0.04,
      color: 0xfffbf1,
      transparent: true,
      depthWrite: false,
    }),
  );

  constructor(scene: THREE.Scene) {
    this.flakes.geometry.setAttribute('position', this.positions);
    this.flakes.frustumCulled = false;
    scene.add(this.flakes);
  }

  enabled = true;
  private windShiftX = 0;

  update(
    center: THREE.Vector3,
    dt: number,
    t: number,
    climb: number,
    theme: LevelVisualTheme = 'sunny',
    wind?: WindState,
    reducedMotion = false,
  ) {
    if (!this.enabled) {
      this.flakes.visible = false;
      return;
    }
    const opacity = getTheme(theme).panorama.flurryOpacity(climb);
    this.flakes.visible = opacity > 0;
    if (!this.flakes.visible) return;
    this.flakes.material.opacity = opacity * 0.85;
    this.flakes.position.copy(center);
    if (!reducedMotion && wind && wind.strength > 0) {
      this.windShiftX += dt * wind.dir * wind.strength * 18;
    }
    const motionT = reducedMotion ? 0 : t;
    const wrap = THREE.MathUtils.euclideanModulo;
    for (let i = 0; i < this.positions.count; i++) {
      const speed = 1 + (i % 7) * 0.14;
      const windFactor = 0.75 + (i % 5) * 0.12;
      const x =
        wrap(13.37 * i - center.x - motionT * speed + this.windShiftX * windFactor + Math.sin(motionT + i) * 0.4, 48) -
        24;
      const y = wrap(9.715 * i - center.y - motionT * speed, 20) - 10;
      this.positions.setXYZ(i, x, y, -2 - (i % 13));
    }
    this.positions.needsUpdate = true;
  }
}
