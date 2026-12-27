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
  celestial: 560,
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
      // Towering Pacific Northwest supercell cumulonimbus anvil clouds looming behind granite monoliths.
      const anvilBody = wash(24, 'rgba(54, 42, 86, 0.56)', 'rgba(104, 72, 108, 0.04)', 210);
      const anvilRim = wash(28, 'rgba(244, 182, 146, 0.34)', 'rgba(218, 152, 142, 0.0)', 95);
      const rainVeil = wash(160, 'rgba(72, 66, 104, 0.28)', 'rgba(72, 66, 104, 0.0)', 195);
      for (const [cx, cy, rx, ry] of [
        [430, 118, 280, 68],
        [1410, 106, 320, 74],
      ] as const) {
        for (const offset of [-2048, 0, 2048]) {
          // Subtle slanted virga / rain curtain descending beneath the storm base.
          ctx.fillStyle = rainVeil;
          ctx.beginPath();
          ctx.moveTo(cx + offset - rx * 0.62, cy + ry * 0.42);
          ctx.lineTo(cx + offset + rx * 0.52, cy + ry * 0.42);
          ctx.lineTo(cx + offset + rx * 0.28, cy + ry * 0.42 + 195);
          ctx.lineTo(cx + offset - rx * 0.86, cy + ry * 0.42 + 195);
          ctx.closePath();
          ctx.fill();

          // Paint one smooth continuous supercell anvil silhouette (zero overlapping translucent circle seams!).
          const drawUnifiedAnvil = (fill: string | CanvasGradient, yOff: number, scale: number) => {
            const sx = rx * scale;
            const sy = ry * scale;
            const bx = cx + offset;
            const by = cy + yOff;
            ctx.fillStyle = fill;
            ctx.beginPath();
            ctx.moveTo(bx - sx * 0.92, by + sy * 0.45);
            ctx.quadraticCurveTo(bx - sx * 0.98, by - sy * 0.12, bx - sx * 0.78, by - sy * 0.44);
            ctx.bezierCurveTo(bx - sx * 0.45, by - sy * 0.66, bx + sx * 0.38, by - sy * 0.66, bx + sx * 0.82, by - sy * 0.42);
            ctx.quadraticCurveTo(bx + sx * 1.02, by - sy * 0.16, bx + sx * 0.86, by + sy * 0.45);
            ctx.closePath();
            ctx.fill();
          };
          drawUnifiedAnvil(anvilRim, -10, 0.96);
          drawUnifiedAnvil(anvilBody, 0, 1);
        }
      }

      // Dramatic blocky Pacific Northwest granite monoliths & sheer cathedral escarpments (zero Sunny triangles!).
      const monoLit = wash(95, '#686482', '#d1b5ad', 300);
      const monoMid = wash(95, '#524e6e', '#b3959c', 300);
      const monoDark = wash(95, '#35314f', '#826e84', 300);
      const monolithSpecs: readonly [x: number, y: number, w: number, h: number, kind: 0 | 1 | 2][] = [
        [150, 138, 250, 255, 0],
        [490, 96, 330, 310, 1],
        [845, 146, 260, 245, 2],
        [1180, 112, 290, 285, 0],
        [1540, 88, 360, 320, 1],
        [1895, 134, 270, 260, 2],
      ];
      for (const [mx, my, w, h, kind] of monolithSpecs) {
        for (const offset of [-2048, 0, 2048]) {
          ctx.save();
          ctx.translate(mx + offset, my);
          ctx.scale(w / 240, h / 260);
          if (kind === 0) {
            // Half-Dome style sheared granite monolith: rounded shoulder left, cliff drop right
            shape(monoLit, -210,270,-152,132,-102,42,-58,6,-12,0,18,12,24,118,152,265,210,600,-210,600);
            shape(monoDark, 14,10,36,42,58,128,152,265,210,600,-30,600,-6,154,18,74);
            // Warm copper rim light along granite brow
            shape('rgba(255, 198, 142, 0.34)', -102,42,-58,6,-12,0,14,10,4,22,-48,20,-86,52);
            // Crisp granite fracture striation lines
            shape('rgba(28, 24, 46, 0.28)', -44,44,-28,152,-18,152,-32,44);
          } else if (kind === 1) {
            // Twin-towered cathedral granite massif with flat table notch & misty waterfall chute
            shape(monoLit, -245,275,-176,145,-128,36,-86,4,-44,8,-14,52,26,48,66,0,118,14,158,132,235,275,235,600,-245,600);
            shape(monoMid, -44,8,-14,52,26,48,66,0,58,135,14,220,-52,210);
            shape(monoDark, 66,0,118,14,158,132,235,275,235,600,14,600,42,148,74,64);
            shape('rgba(255, 204, 152, 0.32)', -128,36,-86,4,-44,8,-54,22,-88,20,-116,46);
            shape('rgba(255, 196, 142, 0.28)', 26,48,66,0,118,14,102,26,64,16,32,58);
            // Distant silver highland waterfall spilling out of the saddle notch
            shape('rgba(222, 238, 252, 0.48)', -4,52,8,52,13,225,-7,225);
          } else {
            // Stepped basalt mesa crag with terraced horizontal cliff benches
            shape(monoLit, -225,270,-168,150,-118,140,-96,52,-42,24,48,20,92,68,142,126,215,270,215,600,-225,600);
            shape(monoDark, 38,20,48,20,92,68,142,126,215,270,215,600,-10,600,20,146,42,84);
            shape('rgba(255, 194, 138, 0.3)', -96,52,-42,24,48,20,40,34,-38,38,-86,62);
          }
          ctx.restore();
        }
      }
    } else if (layer === 1) {
      // Mid-far notched timber gorge with rounded autumn maple/larch canopy domes & wooden logging trestle bridges!
      const gorgeColor = wash(240, '#6e4a5d', '#b88b86', 280);
      const canopyColors = ['#b85834', '#d48232', '#943c3c', '#c76c2e', '#465874'];
      function ridge(x: number) {
        const p = (x * Math.PI) / 1024;
        // Deep river canyon notches at x≈520 and x≈1560 for the timber viaduct trestles!
        const notchA = 56 * Math.exp(-(((x - 520) / 135) ** 2));
        const notchB = 48 * Math.exp(-(((x - 1560) / 125) ** 2));
        return 304 + Math.sin(2 * p + 0.5) * 26 + Math.cos(5 * p) * 14 + notchA + notchB;
      }
      // Draw wooden timber logging trestle viaducts spanning the two river canyon notches behind the tree line.
      for (const [tx, tw, deckY] of [
        [520, 220, 316],
        [1560, 200, 314],
      ] as const) {
        for (const offset of [-2048, 0, 2048]) {
          const x0 = tx + offset - tw * 0.5;
          ctx.fillStyle = '#47303c';
          ctx.fillRect(x0, deckY, tw, 7);
          ctx.fillStyle = '#5c3c44';
          ctx.fillRect(x0, deckY - 3, tw, 3);
          // Trestle bent legs + X-bracing struts
          for (let bx = x0 + 18; bx < x0 + tw - 12; bx += 28) {
            ctx.fillStyle = '#432d39';
            ctx.fillRect(bx - 2, deckY + 6, 4, 86);
            ctx.fillRect(bx + 10, deckY + 6, 4, 86);
            ctx.strokeStyle = 'rgba(72, 48, 60, 0.85)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(bx, deckY + 14);
            ctx.lineTo(bx + 12, deckY + 46);
            ctx.moveTo(bx + 12, deckY + 14);
            ctx.lineTo(bx, deckY + 46);
            ctx.stroke();
          }
        }
      }
      for (let x = 0; x < 2048; x += 8) {
        const y0 = ridge(x);
        const y1 = ridge(x + 8);
        shape(gorgeColor, x, y0, x + 9, y1, x + 9, 640, x, 640);
      }
      // Rounded deciduous autumn maple canopy puffs + occasional slender redwood spires
      for (let x = 0; x < 2048; x += 14) {
        const y = ridge(x);
        const col = canopyColors[Math.floor(random() * canopyColors.length)];
        const isRedwood = random() < 0.24;
        for (const cx of [x, x + (x < 1024 ? 2048 : -2048)]) {
          if (isRedwood) {
            const h = 28 + random() * 22;
            const w = 5 + random() * 4;
            shape('#3c4d68', cx, y - h, cx + w, y + 6, cx - w, y + 6);
          } else {
            const rad = 11 + random() * 14;
            ctx.fillStyle = col;
            ctx.beginPath();
            ctx.ellipse(cx, y - rad * 0.45, rad * 1.15, rad * 0.82, 0, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      // Cool lavender-silver valley mist band hugging the gorge floor
      const gorgeMist = wash(358, 'rgba(218, 198, 214, 0)', 'rgba(218, 198, 214, 0.42)', 185);
      ctx.fillStyle = gorgeMist;
      ctx.fillRect(0, 358, 2048, 250);
    } else {
      // Near-far Pacific Northwest timber reserve ridge: bold crimson/gold maple crowns, towering firs,
      // distant ranger lookout silhouettes & warm glowing cabin windows!
      const baseColor = wash(318, '#6e4d54', '#a87d76', 270);
      const canopyColors = ['#bf6342', '#d48d46', '#9e4747', '#c77742', '#445874'];
      function ridge(x: number) {
        const p = (x * Math.PI) / 1024;
        return 378 + Math.sin(3 * p + 2.5) * 34 + Math.cos(7 * p) * 14 + Math.sin(11 * p) * 6;
      }
      for (let x = 0; x < 2048; x += 8) {
        const y0 = ridge(x);
        const y1 = ridge(x + 8);
        shape(baseColor, x, y0, x + 9, y1, x + 9, 640, x, 640);
      }
      for (let x = 0; x < 2048; x += 12) {
        const y = ridge(x);
        const col = canopyColors[Math.floor(random() * canopyColors.length)];
        const isFir = col === '#445874' || random() < 0.34;
        for (const cx of [x, x + (x < 1024 ? 2048 : -2048)]) {
          if (isFir) {
            const h = 38 + random() * 34;
            const w = h * 0.2;
            shape('#445670', cx, y - h, cx + w * 0.65, y - h * 0.42, cx + w * 0.35, y - h * 0.46, cx + w, y + 8, cx - w, y + 8, cx - w * 0.35, y - h * 0.46, cx - w * 0.65, y - h * 0.42);
          } else {
            const rad = 16 + random() * 18;
            ctx.fillStyle = col;
            ctx.beginPath();
            ctx.ellipse(cx, y - rad * 0.55, rad * 1.18, rad * 0.88, 0, 0, Math.PI * 2);
            ctx.fill();
            // Warm sunlit copper highlight on upper-left crown
            ctx.fillStyle = 'rgba(255, 206, 128, 0.16)';
            ctx.beginPath();
            ctx.ellipse(cx - rad * 0.28, y - rad * 0.82, rad * 0.58, rad * 0.4, 0, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      // Silhouetted distant fire-lookout tower & timber water tower + glowing amber ranger windows!
      for (const [lx, isTower] of [
        [340, true],
        [980, false],
        [1690, true],
      ] as const) {
        const ly = ridge(lx);
        for (const offset of [-2048, 0, 2048]) {
          const cx = lx + offset;
          if (isTower) {
            // Tall timber fire-lookout tower silhouette with glowing watch cabin window
            ctx.strokeStyle = '#4e3946';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(cx - 14, ly + 8);
            ctx.lineTo(cx - 7, ly - 44);
            ctx.moveTo(cx + 14, ly + 8);
            ctx.lineTo(cx + 7, ly - 44);
            ctx.moveTo(cx - 11, ly - 10);
            ctx.lineTo(cx + 10, ly - 28);
            ctx.moveTo(cx + 11, ly - 10);
            ctx.lineTo(cx - 10, ly - 28);
            ctx.stroke();
            shape('#573c48', cx - 15, ly - 44, cx + 15, ly - 44, cx + 15, ly - 58, cx - 15, ly - 58);
            shape('#47303e', cx - 20, ly - 58, cx, ly - 70, cx + 20, ly - 58);
            shape('#ffcf78', cx - 9, ly - 48, cx + 9, ly - 48, cx + 9, ly - 54, cx - 9, ly - 54);
          } else {
            // Cozy distant timber ranger bunkhouse with warm lit windows & chimney
            shape('#573d47', cx - 22, ly + 8, cx - 22, ly - 18, cx + 22, ly - 18, cx + 22, ly + 8);
            shape('#47303c', cx - 28, ly - 16, cx, ly - 36, cx + 28, ly - 16);
            shape('#ffd47e', cx - 12, ly - 6, cx - 4, ly - 6, cx - 4, ly - 13, cx - 12, ly - 13);
            shape('#ffd47e', cx + 4, ly - 6, cx + 12, ly - 6, cx + 12, ly - 13, cx + 4, ly - 13);
          }
        }
      }
      const nearMist = wash(448, 'rgba(202, 164, 178, 0)', 'rgba(202, 164, 178, 0.34)', 180);
      ctx.fillStyle = nearMist;
      ctx.fillRect(0, 448, 2048, 220);
    }
  } else if (style === 'glacier') {
    if (layer === 0) {
      // Iconic curved Matterhorn-style cathedral glacier horns & hanging turquoise ice-falls (zero Sunny triangles!).
      const hornLit = wash(70, '#dff8ff', '#a8e4f5', 340);
      const hornIce = wash(80, '#6bc8e4', '#397ea8', 340);
      const hornDark = wash(80, '#366894', '#1f456e', 340);
      const hornSpecs: readonly [x: number, y: number, w: number, h: number, hookDir: 1 | -1][] = [
        [185, 92, 290, 295, 1],
        [560, 56, 375, 345, -1],
        [940, 108, 285, 280, 1],
        [1340, 62, 395, 340, 1],
        [1760, 96, 320, 305, -1],
      ];
      for (const [hx, hy, w, h, dir] of hornSpecs) {
        for (const offset of [-2048, 0, 2048]) {
          ctx.save();
          ctx.translate(hx + offset, hy);
          ctx.scale((w / 240) * dir, h / 260);
          // Concave hooked alpine horn profile + flanking glacial arête shoulders
          shape(
            hornLit,
            -250,280,-176,178,-124,132,-78,86,-42,36,-10,4,12,0,
            28,46,68,94,136,162,235,280,235,600,-250,600,
          );
          // Deep faceted shadow face curving down from the hooked horn crest
          shape(
            hornDark,
            12,0,28,46,68,94,136,162,235,280,235,600,-62,600,
            -28,176,-4,116,-14,68,4,34,
          );
          // Hanging turquoise glacier ice-fall cascading out of the concave cirque bowl
          shape(
            hornIce,
            -114,134,-66,92,-24,108,-42,164,-108,198,-154,188,
          );
          // Glowing white/alpenglow windward snow cornice & serac highlight bands
          shape('#fffffffa', -78,86,-42,36,-10,4,12,0,2,36,-22,56,-46,84);
          shape('rgba(205, 248, 255, 0.72)', -108,142,-58,108,-36,124,-84,162);
          // Crisp cyan crevasse fracture ticks across the hanging glacier
          shape('rgba(28, 84, 128, 0.42)', -94,150,-54,132,-50,140,-90,158);
          shape('rgba(28, 84, 128, 0.36)', -118,174,-72,158,-68,165,-114,182);
          ctx.restore();
        }
      }
    } else if (layer === 1) {
      // Carved glacier cirques, stepped turquoise serac cliffs, and sunlit ski-piste switchback trails!
      const shelfTop = wash(225, '#a6e4f7', '#e6faff', 260);
      const shelfShade = wash(240, '#4f92ba', '#98d6ec', 260);
      function shelf(x: number) {
        const p = (x * Math.PI) / 1024;
        return 304 + Math.sin(2 * p + 0.6) * 34 + Math.cos(6 * p) * 16 + Math.sin(11 * p) * 7;
      }
      for (let x = 0; x < 2048; x += 14) {
        const y0 = shelf(x);
        const y1 = shelf(x + 14);
        shape(shelfTop, x, y0, x + 15, y1, x + 15, 640, x, 640);
        if (random() < 0.44) {
          const sh = 20 + random() * 36;
          const sw = 20 + random() * 28;
          for (const cx of [x, x + (x < 1024 ? 2048 : -2048)]) {
            shape('#eefcffd8', cx, y0 - sh, cx + sw * 0.45, y0 - sh * 0.72, cx + sw * 0.45, y0 + 20, cx, y0 + 16);
            shape(shelfShade, cx + sw * 0.45, y0 - sh * 0.72, cx + sw, y0 + 12, cx + sw * 0.45, y0 + 20);
          }
        }
      }
      // Winding groomed ski-piste ribbons carved diagonally across the distant sunlit snowfields
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const startX of [310, 1280]) {
        for (const offset of [-2048, 0, 2048]) {
          const bx = startX + offset;
          const by = shelf(startX) + 18;
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + 110, by + 34);
          ctx.lineTo(bx + 36, by + 76);
          ctx.lineTo(bx + 168, by + 124);
          ctx.stroke();
        }
      }
      // Subtle translucent cyan glacial mist in the deep cirque basin
      const iceMist = wash(385, 'rgba(182, 236, 252, 0)', 'rgba(182, 236, 252, 0.36)', 190);
      ctx.fillStyle = iceMist;
      ctx.fillRect(0, 385, 2048, 220);
    } else {
      // Near-far ski-resort alpine ridge: snow-draped spruces, cyan ice walls, glowing A-frame ski chalets & lift pylons!
      const baseColor = wash(305, '#3b778e', '#94d0e4', 260);
      function ridge(x: number) {
        const p = (x * Math.PI) / 1024;
        return 374 + Math.sin(3 * p + 2.1) * 36 + Math.cos(7 * p) * 14 + Math.sin(13 * p) * 6;
      }
      for (let x = 0; x < 2048; x += 6) {
        const y = ridge(x);
        shape(baseColor, x, y, x + 7, ridge(x + 7), x + 7, 640, x, 640);
        if (random() < 0.28) {
          const sh = 26 + random() * 34;
          const sw = 12 + random() * 14;
          for (const cx of [x, x + (x < 1024 ? 2048 : -2048)]) {
            shape('#b5f0ffcc', cx, y - sh, cx + sw * 0.65, y + 6, cx - sw * 0.5, y + 6);
            shape('#448babdd', cx, y - sh, cx + sw * 0.65, y + 6, cx + sw * 0.1, y + 6);
          }
        } else {
          const h = 44 * (0.28 + random() * 0.85);
          const w = h * 0.24;
          for (const cx of [x, x + (x < 1024 ? 2048 : -2048)]) {
            shape(baseColor, cx, y - h, cx + w * 0.7, y - h * 0.44, cx + w * 0.4, y - h * 0.48, cx + w, y + 6, cx - w, y + 6, cx - w * 0.4, y - h * 0.48, cx - w * 0.7, y - h * 0.44);
            shape('#f2fbffcc', cx, y - h, cx + w * 0.42, y - h * 0.68, cx - w * 0.42, y - h * 0.68);
          }
        }
      }
      // Three cozy distant A-frame alpine ski chalets & summit lift pylons dotting the ski-resort horizon!
      for (const [cx0, isLift] of [
        [270, false],
        [760, true],
        [1140, false],
        [1680, false],
      ] as const) {
        const cy = ridge(cx0);
        for (const offset of [-2048, 0, 2048]) {
          const cx = cx0 + offset;
          if (isLift) {
            // Distant summit gondola station + twin lift towers & cable span
            shape('#3a6d84', cx - 18, cy + 6, cx - 18, cy - 22, cx + 18, cy - 22, cx + 18, cy + 6);
            shape('#e8f8ff', cx - 22, cy - 20, cx, cy - 34, cx + 22, cy - 20);
            shape('#ffe498', cx - 10, cy - 9, cx + 10, cy - 9, cx + 10, cy - 16, cx - 10, cy - 16);
            // Adjacent lift pylon & cable
            const px = cx + 74;
            const py = ridge((cx0 + 74) % 2048);
            ctx.strokeStyle = '#3d6f86';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(px, py + 6);
            ctx.lineTo(px, py - 34);
            ctx.moveTo(px - 10, py - 32);
            ctx.lineTo(px + 10, py - 32);
            ctx.stroke();
            ctx.strokeStyle = 'rgba(61, 111, 134, 0.6)';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(cx + 12, cy - 18);
            ctx.lineTo(px, py - 32);
            ctx.stroke();
          } else {
            // Steep snow-roofed A-frame ski chalet with warm golden lodge glow
            shape('#40728a', cx - 22, cy + 8, cx, cy - 38, cx + 22, cy + 8);
            shape('#eefaff', cx - 26, cy - 2, cx, cy - 42, cx + 26, cy - 2, cx + 20, cy + 4, cx, cy - 32, cx - 20, cy + 4);
            shape('#ffdf88', cx - 7, cy - 6, cx + 7, cy - 6, cx + 7, cy - 15, cx - 7, cy - 15);
            shape('#ffeaa8', cx - 4, cy - 19, cx + 4, cy - 19, cx, cy - 27);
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
  } else if (style === 'volcanic') {
    // 'volcanic': unmistakable volcanic archipelago & active caldera amphitheater (zero alpine triangles!).
    if (layer === 0) {
      // Serrated dark obsidian caldera walls & collapsed volcanic teeth framing the horizon.
      const backLit = wash(95, '#462a3d', '#8c4444', 280);
      const backDark = wash(95, '#251526', '#572834', 280);
      for (let i = 0; i < 10; i++) {
        const summit = i * (2048 / 10) + random() * 68;
        const y = 132 + random() * 92;
        const w = 165 + random() * 95;
        const h = 175 + random() * 88;
        for (const offset of [-2048, 0, 2048]) {
          ctx.save();
          ctx.translate(summit + offset, y);
          ctx.scale(w / 200, h / 240);
          // Stepped flat-notched caldera crags rather than alpine pyramid triangles
          shape(backLit, -240,260,-145,148,-92,86,-64,26,-26,8,14,22,52,82,118,162,225,255,225,600,-240,600);
          shape(backDark, -10,10,14,22,52,82,118,162,225,255,225,600,-75,600,-24,148,8,92);
          // Warm backlit caldera rim highlight along the jagged upper shoulder
          shape('rgba(255, 134, 52, 0.34)', -64,26,-26,8,14,22,6,34,-26,20,-58,36);
          ctx.restore();
        }
      }
      // TWO iconic hero smoking stratovolcanoes spaced across the 2048px horizon so an active volcano
      // always dominates the skyline wherever Gary climbs!
      for (const [volcanoX, coneY, vScale, plumeDir] of [
        [660, 114, 1.06, 1],
        [1675, 136, 0.88, -1],
      ] as const) {
        for (const offset of [-2048, 0, 2048]) {
          ctx.save();
          ctx.translate(volcanoX + offset, coneY);
          ctx.scale(vScale, vScale);

          // Towering dark volcanic ash plume backlit orange-gold from the crater below!
          for (const [px, py, rx, ry] of [
            [0, -26, 62, 30],
            [plumeDir * 44, -64, 92, 38],
            [plumeDir * 116, -94, 128, 44],
            [plumeDir * 206, -112, 152, 40],
            [-plumeDir * 30, -46, 56, 26],
          ] as const) {
            ctx.fillStyle = 'rgba(34, 22, 36, 0.62)';
            ctx.beginPath();
            ctx.ellipse(px, py, rx, ry, -plumeDir * 0.08, 0, Math.PI * 2);
            ctx.fill();
            // Molten underside glow on the ash plume directly above the crater
            ctx.fillStyle = 'rgba(255, 112, 36, 0.24)';
            ctx.beginPath();
            ctx.ellipse(px, py + ry * 0.42, rx * 0.8, ry * 0.45, -plumeDir * 0.08, 0, Math.PI * 2);
            ctx.fill();
          }

          // Blazing molten caldera halo radiating behind the crater notch
          const rimGlow = ctx.createRadialGradient(0, -8, 10, 0, -8, 148);
          rimGlow.addColorStop(0, 'rgba(255, 206, 86, 0.92)');
          rimGlow.addColorStop(0.38, 'rgba(255, 102, 28, 0.56)');
          rimGlow.addColorStop(0.75, 'rgba(214, 46, 24, 0.2)');
          rimGlow.addColorStop(1, 'rgba(180, 32, 20, 0)');
          ctx.fillStyle = rimGlow;
          ctx.beginPath();
          ctx.ellipse(0, -8, 148, 84, 0, 0, Math.PI * 2);
          ctx.fill();

          const coneLit = wash(0, '#44283a', '#7c3c40', 360);
          const coneDark = wash(0, '#221426', '#4c2230', 360);
          shape(coneLit, -360,350,-178,172,-84,48,-58,0,58,0,98,72,272,268,360,560,-360,560);
          shape(coneDark, 8,0,58,0,98,72,272,268,360,560,-76,560,-12,168,26,86);

          // Bright sinuous lava rivers spilling down the volcano flanks from the caldera rim
          for (const [pts, wGlow, wCore] of [
            [[[-20, 6], [-52, 66], [-98, 126], [-134, 206], [-186, 288]], 9.0, 3.2],
            [[[24, 6], [66, 78], [102, 148], [156, 224], [192, 304]], 8.0, 2.8],
            [[[4, 8], [-14, 84], [18, 158], [-10, 236]], 6.0, 2.1],
          ] as const) {
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.beginPath();
            ctx.moveTo(pts[0][0], pts[0][1]);
            for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]);
            ctx.strokeStyle = 'rgba(255, 92, 22, 0.85)';
            ctx.lineWidth = wGlow;
            ctx.stroke();
            ctx.strokeStyle = 'rgba(255, 234, 122, 0.95)';
            ctx.lineWidth = wCore;
            ctx.stroke();
          }
          // Incandescent crater rim notch
          shape('#ff7b24', -56,3,-24,-9,0,-2,26,-10,56,3,30,14,-28,14);
          shape('#ffe06e', -34,1,0,-6,34,1,14,8,-14,8);
          ctx.restore();
        }
      }
    } else if (layer === 1) {
      // Stepped obsidian caldera cliffs, organ-pipe basalt clusters, distant glowing lava falls & tropical lagoon/caldera shimmer!
      const mesaColor = wash(232, '#3d2836', '#723a3e', 280);
      const mesaShade = wash(240, '#241624', '#4e2530', 280);
      const rimAmber = 'rgba(255, 134, 52, 0.36)';
      function ridge(x: number) {
        const p = x * Math.PI / 1024;
        // Stepped angular caldera profile rather than smooth rolling hills
        const base = 308 + Math.sin(3 * p + 0.9) * 32 + Math.cos(6 * p) * 20 + Math.sin(11 * p) * 9;
        return Math.round(base / 14) * 14;
      }
      for (let x = 0; x < 2048; x += 12) {
        const y0 = ridge(x);
        const y1 = ridge(x + 12);
        shape(mesaColor, x, y0, x + 13, y1, x + 13, 640, x, 640);
        shape(rimAmber, x, y0 - 3, x + 13, y1 - 3, x + 13, y1 + 4, x, y0 + 4);
        const roll = random();
        if (roll < 0.24) {
          const mw = 36 + random() * 54;
          const mh = 20 + random() * 38;
          for (const cx of [x, x + (x < 1024 ? 2048 : -2048)]) {
            shape(mesaColor, cx - mw * 0.5, y0 + 10, cx - mw * 0.36, y0 - mh, cx + mw * 0.36, y0 - mh, cx + mw * 0.5, y0 + 10);
            shape(mesaShade, cx, y0 - mh, cx + mw * 0.36, y0 - mh, cx + mw * 0.5, y0 + 10, cx, y0 + 10);
          }
        } else if (roll < 0.44) {
          // Clustered vertical basalt organ-pipe spires jutting along the caldera rim
          const colH = 30 + random() * 44;
          for (const cx of [x, x + (x < 1024 ? 2048 : -2048)]) {
            shape(mesaColor, cx - 13, y0 + 10, cx - 13, y0 - colH * 0.72, cx - 4, y0 - colH * 0.72, cx - 4, y0 + 10);
            shape(mesaShade, cx - 4, y0 + 10, cx - 4, y0 - colH, cx + 6, y0 - colH, cx + 6, y0 + 10);
            shape(mesaColor, cx + 6, y0 + 10, cx + 6, y0 - colH * 0.58, cx + 15, y0 - colH * 0.58, cx + 15, y0 + 10);
          }
        }
      }
      // Distant glowing magma spillways & waterfalls pouring down the caldera cliffs
      for (const lx of [240, 790, 1280, 1820]) {
        const yTop = ridge(lx) + 4;
        for (const offset of [-2048, 0, 2048]) {
          const cx = lx + offset;
          ctx.fillStyle = 'rgba(255, 92, 22, 0.72)';
          ctx.fillRect(cx - 5, yTop, 10, 210);
          ctx.fillStyle = 'rgba(255, 224, 102, 0.88)';
          ctx.fillRect(cx - 2, yTop, 4, 195);
          const pool = ctx.createRadialGradient(cx, yTop + 175, 4, cx, yTop + 175, 46);
          pool.addColorStop(0, 'rgba(255, 168, 56, 0.65)');
          pool.addColorStop(1, 'rgba(255, 82, 20, 0)');
          ctx.fillStyle = pool;
          ctx.beginPath();
          ctx.ellipse(cx, yTop + 175, 46, 20, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // Warm magma-glow mist band rising from the caldera valley floor below the cliffs
      const magmaMist = wash(430, 'rgba(255, 92, 28, 0)', 'rgba(255, 104, 34, 0.34)', 180);
      ctx.fillStyle = magmaMist;
      ctx.fillRect(0, 430, 2048, 210);
    } else {
      // Deep tropical volcanic jungle canopy + overarching palms + distant warm tiki spa lanterns & geothermal steam wisps!
      const canopyColor = wash(300, '#145444', '#2c7e62', 260);
      const palmColor = '#0f3f34';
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
      // Rounded jungle canopy domes + occasional warm distant spa-resort lantern pinpoints.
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
      // Soft backlit geothermal steam columns curling up above the volcanic valley floor
      for (let i = 0; i < 8; i++) {
        const sx = i * 256 + 60 + random() * 120;
        const sy = ridge(sx);
        for (const offset of [-2048, 0, 2048]) {
          const sg = ctx.createRadialGradient(sx + offset, sy - 24, 6, sx + offset, sy - 24, 68);
          sg.addColorStop(0, 'rgba(255, 216, 178, 0.28)');
          sg.addColorStop(1, 'rgba(255, 160, 112, 0)');
          ctx.fillStyle = sg;
          ctx.beginPath();
          ctx.ellipse(sx + offset, sy - 24, 52, 68, 0.12, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // Arching tropical palm silhouettes popping above the jungle canopy.
      for (let x = 16; x < 2048; x += 34 + random() * 42) {
        const y = ridge(x);
        const trunkH = 38 + random() * 36;
        const lean = (random() - 0.5) * 20;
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
      // Warm golden tiki-resort lantern pinpoints nestled among the far volcanic jungle canopy
      for (let i = 0; i < 14; i++) {
        const lx = i * 146 + 32 + random() * 80;
        const ly = ridge(lx) + 12 + random() * 28;
        for (const offset of [-2048, 0, 2048]) {
          const glow = ctx.createRadialGradient(lx + offset, ly, 1, lx + offset, ly, 14);
          glow.addColorStop(0, 'rgba(255, 214, 102, 0.85)');
          glow.addColorStop(0.5, 'rgba(255, 126, 36, 0.35)');
          glow.addColorStop(1, 'rgba(255, 92, 24, 0)');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(lx + offset, ly, 14, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  } else if (style === 'celestial') {
    if (layer === 0) {
      // Distant floating marble sky-cathedrals & golden spires rising above a cloud sea.
      for (let i = 0; i < 8; i++) {
        const cx = i * 256 + random() * 90;
        const baseY = 230 + random() * 90;
        const spireH = 120 + random() * 95;
        const fill = wash(baseY - spireH, '#fffdf5', '#cbd8f5', spireH + 140);
        const gold = '#f2c952';
        for (const offset of [-2048, 0, 2048]) {
          shape(fill, cx + offset - 58, 640, cx + offset - 46, baseY, cx + offset - 18, baseY - spireH * 0.55, cx + offset, baseY - spireH, cx + offset + 18, baseY - spireH * 0.55, cx + offset + 46, baseY, cx + offset + 58, 640);
          shape(gold, cx + offset - 8, baseY - spireH * 0.65, cx + offset, baseY - spireH - 18, cx + offset + 8, baseY - spireH * 0.65);
        }
      }
    } else {
      // Layered sunlit cumulus cloud ocean + slender marble viaduct silhouettes.
      const near = layer === 2;
      const cloudFill = wash(near ? 310 : 250, near ? '#ffffff' : '#edf2ff', near ? '#d4e0fa' : '#b8c8eb', 280);
      for (let x = 0; x < 2048; x += 64) {
        const y = (near ? 385 : 320) + Math.sin((x * Math.PI) / 512 + layer) * 28;
        const rx = 56 + random() * 44;
        const ry = 32 + random() * 24;
        ctx.fillStyle = cloudFill;
        for (const cx of [x, x + (x < 1024 ? 2048 : -2048)]) {
          ctx.beginPath();
          ctx.ellipse(cx, y, rx, ry, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillRect(cx - rx, y, rx * 2, 640 - y);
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
    uCamX: { value: 0 },
  };
  private aurora: THREE.Mesh;
  private auroraFlare = 0;
  private lastAuroraT: number | null = null;
  private starField: THREE.Points;
  private starUniforms: { uTime: { value: number }; uOpacity: { value: number } };
  private starGeo: THREE.BufferGeometry;
  private starMat: THREE.ShaderMaterial;
  private volcanoGlowUniforms = {
    uTime: { value: 0 },
    uIntensity: { value: 0 },
    uCamX: { value: 0 },
  };
  private volcanoGlow: THREE.Mesh;
  private stormFrontUniforms = {
    uTime: { value: 0 },
    uIntensity: { value: 0 },
    uCamX: { value: 0 },
  };
  private stormFront: THREE.Mesh;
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
            // Preserve soft distant volcanic glow while letting atmospheric perspective push the panorama far back!
            float glowKeep = smoothstep(0.35, 0.85, diffuseColor.r - diffuseColor.b * 0.85);
            diffuseColor.rgb = mix(diffuseColor.rgb, uFogColor, uHaze * (1.0 - glowKeep * 0.48));`,
          );
      };
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(), material);
      mesh.frustumCulled = false;
      // Leave room at -20 so SunView's disc/halo can set behind the nearer mountain ridges (-18, -16) while sunbeams (-12) wash across valleys!
      mesh.renderOrder = -22 + i * 3;
      return mesh;
    });
    scene.add(...this.layers);
    // Single mesh hosting 2 parallax-staggered arched Aurora Borealis curtains via FBM noise (1 draw call, scene child index 3).
    const auroraGeo = new THREE.PlaneGeometry(1, 1, 32, 1);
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
        uniform float uCamX;
        varying vec2 vUv;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float vnoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          float a = hash21(i);
          float b = hash21(i + vec2(1.0, 0.0));
          float c = hash21(i + vec2(0.0, 1.0));
          float d = hash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
        }

        float fbm(vec2 p) {
          float v = 0.0;
          float amp = 0.5;
          for (int i = 0; i < 3; i++) {
            v += amp * vnoise(p);
            p = p * 2.03 + vec2(17.1, 31.7);
            amp *= 0.5;
          }
          return v;
        }

        // Single arched drapery curtain: crisp emerald lower hem, sinuous folds, wispy upward rays.
        vec4 curtainLayer(vec2 uv, float shiftX, float baseY, float height, float scaleX, float speed, float t, float seed) {
          float dx = (uv.x - 0.5) * 1.85;
          float arch = (1.0 - dx * dx) * 0.09;
          float x = (uv.x + shiftX) * scaleX + seed;
          float drift = t * speed;
          float fold = sin(x * 2.15 + drift * 0.35 + fbm(vec2(x * 0.6, seed)) * 2.1) * 0.13
                     + (fbm(vec2(x * 1.05 - drift * 0.14, seed * 0.7)) - 0.5) * 0.12;
          float yBase = baseY + arch + fold;
          float h = uv.y - yBase;
          if (h < -0.025 || h > height) return vec4(0.0);

          // Strong ribbon gaps so bright folds drape organically over the starry sky.
          float cluster = smoothstep(0.28, 0.72, fbm(vec2(x * 0.75 - drift * 0.1, seed + 3.1)));
          // Prominent vertical ray striations driven by domain-warped FBM.
          float warp = fbm(vec2(x * 1.8 + drift * 0.14, h * 1.6 - drift * 0.08)) * 1.35;
          float rays = smoothstep(0.18, 0.82, fbm(vec2(x * 6.8 + warp, h * 0.32 + drift * 0.08)));
          float rayCurtain = 0.22 + 0.78 * rays;

          // Iconic aurora vertical profile: glowing emerald hem launching tall wispy green->violet rays.
          float lowerHem = smoothstep(-0.02, 0.045, h);
          float hemLine = exp(-abs(h - 0.04) * 14.0) * 0.62;
          float upperFade = pow(max(0.0, 1.0 - h / height), 0.92);
          float density = lowerHem * upperFade * rayCurtain * (0.35 + 0.65 * cluster);
          density = clamp(density + hemLine * rayCurtain * (0.35 + 0.65 * cluster), 0.0, 1.0);

          float tCol = clamp(h / height, 0.0, 1.0);
          vec3 emerald = vec3(0.08, 0.92, 0.56);
          vec3 cyan = vec3(0.12, 0.78, 0.94);
          vec3 violet = vec3(0.62, 0.30, 1.00);
          vec3 magenta = vec3(1.00, 0.36, 0.80);
          vec3 col = mix(emerald, cyan, smoothstep(0.18, 0.52, tCol));
          col = mix(col, mix(violet, magenta, 0.16 + uFlare * 0.64), smoothstep(0.45, 0.92, tCol));
          col += emerald * hemLine * 0.32;
          return vec4(col, density);
        }

        void main() {
          float speed = 1.0 + uFlare * 0.95;
          float t = uTime * speed;
          vec4 cA = curtainLayer(vUv, uCamX * 0.008, 0.20, 0.54, 3.2, 0.18, t, 1.7);
          vec4 cB = curtainLayer(vUv, uCamX * 0.0045, 0.36, 0.48, 2.5, -0.15, t, 9.4);
          vec3 col = cA.rgb * cA.a + cB.rgb * cB.a * 0.82;
          col *= 1.0 + uFlare * 0.58;
          float sideEdge = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
          float topEdge = smoothstep(1.0, 0.84, vUv.y);
          float alpha = clamp((cA.a * 0.88 + cB.a * 0.68) * (1.0 + uFlare * 0.65), 0.0, 1.0)
                      * sideEdge * topEdge * uOpacity * 0.92;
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

    // Volcanic caldera sky underglow & rising backlit thermal heat-haze veil (Mt. Sizzle's counterpart to Wipeout's Aurora!).
    const volcanoGlowGeo = new THREE.PlaneGeometry(1, 1);
    const volcanoGlowMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
      uniforms: this.volcanoGlowUniforms,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uIntensity;
        uniform float uCamX;
        varying vec2 vUv;

        void main() {
          // Rising molten caldera glow pooling along the lower horizon with slow swaying heat-plume pillars
          float px = vUv.x * 6.5 + uCamX * 0.008;
          float waveA = sin(px * 1.4 + uTime * 0.35 + sin(vUv.y * 4.5 - uTime * 0.6)) * 0.5 + 0.5;
          float waveB = cos(px * 2.6 - uTime * 0.28 + sin(vUv.y * 6.0 - uTime * 0.85)) * 0.5 + 0.5;
          float plumes = smoothstep(0.25, 0.92, waveA * 0.6 + waveB * 0.4);
          float lowBand = pow(max(0.0, 1.0 - vUv.y * 1.38), 1.85);
          float pillarFade = pow(max(0.0, 1.0 - vUv.y * 1.05), 1.45) * plumes * 0.52;
          float sideFade = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);

          // Crisp organic rising glowing embers drifting across the caldera sky (jittered in both X & Y)
          vec2 eUv = vec2(vUv.x * 36.0 + uCamX * 0.03, vUv.y * 20.0 - uTime * 0.42);
          vec2 cell = floor(eUv);
          vec2 f = fract(eUv);
          float hx = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
          float hy = fract(sin(dot(cell, vec2(269.5, 183.3))) * 43758.5453);
          vec2 eCenter = vec2(0.2 + 0.6 * fract(hx + sin(hy * 6.283 + uTime * 0.9) * 0.14), 0.2 + 0.6 * hy);
          vec2 eDelta = (f - eCenter) * vec2(1.15, 1.0);
          float spark = step(0.86, hx) * smoothstep(0.11, 0.015, length(eDelta)) * (0.45 + 0.55 * sin(uTime * 4.5 + hy * 12.0));

          vec3 crimson = vec3(0.86, 0.16, 0.06);
          vec3 amber = vec3(1.0, 0.54, 0.14);
          vec3 gold = vec3(1.0, 0.86, 0.38);
          vec3 col = mix(crimson, amber, clamp(lowBand * 0.75 + waveA * 0.35, 0.0, 1.0));
          col = mix(col, gold, spark * 0.9);
          float alpha = clamp((lowBand * 0.58 + pillarFade * 0.42 + spark * 0.55) * uIntensity * sideFade, 0.0, 0.85);
          gl_FragColor = vec4(col, alpha);
          #include <colorspace_fragment>
        }`,
    });
    this.volcanoGlow = new THREE.Mesh(volcanoGlowGeo, volcanoGlowMat);
    this.volcanoGlow.name = 'volcanoCalderaGlow';
    this.volcanoGlow.visible = false;
    this.volcanoGlow.frustumCulled = false;
    this.volcanoGlow.renderOrder = -23;
    scene.add(this.volcanoGlow);

    // Gathering supercell storm front: slanted distant rain curtains & soft periodic sheet-lightning flashes in the anvil bank!
    const stormFrontGeo = new THREE.PlaneGeometry(1, 1);
    const stormFrontMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
      uniforms: this.stormFrontUniforms,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uIntensity;
        uniform float uCamX;
        varying vec2 vUv;

        void main() {
          float sideFade = smoothstep(0.0, 0.1, vUv.x) * smoothstep(1.0, 0.9, vUv.x);
          // Slanted distant silver-violet rain-shaft curtains sweeping across upper valleys
          float slantX = vUv.x * 11.0 + vUv.y * 2.2 + uCamX * 0.006;
          float shafts = smoothstep(0.45, 0.92, sin(slantX * 1.9 + uTime * 0.18) * 0.55 + cos(slantX * 3.4 - uTime * 0.12) * 0.45);
          float rainBand = smoothstep(0.18, 0.48, vUv.y) * smoothstep(0.92, 0.52, vUv.y) * shafts * 0.14;

          // Periodic gentle distant sheet-lightning pulse glowing inside one anvil cloud cell (never a harsh strobe)
          float cycle = mod(uTime * 0.24, 1.0);
          float flashA = exp(-pow((cycle - 0.14) / 0.022, 2.0)) + 0.55 * exp(-pow((cycle - 0.19) / 0.016, 2.0));
          float flashCell = floor(uTime * 0.24);
          float fx = 0.22 + 0.56 * fract(sin(flashCell * 91.7) * 43758.5453);
          float fy = 0.72 + 0.12 * fract(sin(flashCell * 43.3) * 19421.312);
          vec2 d = (vUv - vec2(fx, fy)) * vec2(1.15, 2.1);
          float sheetGlow = exp(-dot(d, d) * 8.5) * flashA * smoothstep(0.15, 0.65, uIntensity) * 0.68;

          // Subtle copper-violet sunlit storm-anvil horizon sheen
          float horizonBand = exp(-pow((vUv.y - 0.44) / 0.16, 2.0)) * 0.12;

          vec3 rainCol = vec3(0.56, 0.62, 0.88);
          vec3 boltCol = vec3(0.76, 0.84, 1.0);
          vec3 warmCol = vec3(0.92, 0.54, 0.48);
          vec3 col = rainCol * rainBand + warmCol * horizonBand + boltCol * sheetGlow;
          float alpha = clamp((rainBand + horizonBand + sheetGlow) * uIntensity * sideFade, 0.0, 0.75);
          gl_FragColor = vec4(col, alpha);
          #include <colorspace_fragment>
        }`,
    });
    this.stormFront = new THREE.Mesh(stormFrontGeo, stormFrontMat);
    this.stormFront.name = 'autumnStormFront';
    this.stormFront.visible = false;
    this.stormFront.frustumCulled = false;
    this.stormFront.renderOrder = -23;
    scene.add(this.stormFront);
  }

  setQuality(quality: 'low' | 'medium' | 'high') {
    this.auroraAllowed = quality !== 'low';
    if (!this.auroraAllowed) {
      this.aurora.visible = false;
      this.starField.visible = false;
      this.volcanoGlow.visible = false;
      this.stormFront.visible = false;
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
      // Sunny-grade aerial perspective across every mountain so distant panoramas stay unmistakably behind the playable foreground!
      const u = this.layerUniforms[i];
      u.uFogColor.value.copy(a.fog);
      const isVolc = style === 'volcanic';
      const distFactor = isVolc
        ? i === 0 ? 0.36 : i === 1 ? 0.24 : 0.14
        : i === 0 ? 0.42 : i === 1 ? 0.28 : 0.16;
      u.uHaze.value = THREE.MathUtils.clamp(
        distFactor + a.climb * (isVolc ? 0.12 : 0.15) + a.dusk * (isVolc ? 0.08 : 0.11),
        0.12,
        isVolc ? 0.56 : 0.68,
      );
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
      this.aurora.translateY(height * 0.26);
      this.aurora.scale.set(height * camera.aspect * 1.18, height * 0.48, 1);
      this.auroraUniforms.uTime.value = this.reducedMotion ? 0 : t;
      this.auroraUniforms.uOpacity.value = auroraStrength;
      this.auroraUniforms.uFlare.value = this.auroraFlare;
      this.auroraUniforms.uCamX.value = camera.position.x;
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

    // Volcanic caldera sky underglow & rising backlit heat-haze veil on Mt. Sizzle.
    const volcStrength =
      style === 'volcanic' && this.auroraAllowed
        ? THREE.MathUtils.clamp(0.28 + 0.68 * THREE.MathUtils.smoothstep(a.climb, 0.18, 0.72), 0, 0.95)
        : 0;
    this.volcanoGlow.visible = volcStrength > 0.01;
    if (this.volcanoGlow.visible) {
      const depth = 352;
      const height = 2 * depth * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      this.volcanoGlow.position.copy(camera.position);
      this.volcanoGlow.quaternion.copy(camera.quaternion);
      this.volcanoGlow.translateZ(-depth);
      this.volcanoGlow.scale.set(height * camera.aspect * 1.06, height * 0.92, 1);
      this.volcanoGlowUniforms.uTime.value = this.reducedMotion ? 0 : t;
      this.volcanoGlowUniforms.uIntensity.value = volcStrength;
      this.volcanoGlowUniforms.uCamX.value = camera.position.x;
    }
    // Gathering supercell storm front & distant sheet-lightning veil on Mt. Blunder.
    const stormStrength =
      style === 'autumn' && this.auroraAllowed
        ? THREE.MathUtils.clamp(0.32 + 0.68 * THREE.MathUtils.smoothstep(a.climb, 0.18, 0.72), 0, 0.95)
        : 0;
    this.stormFront.visible = stormStrength > 0.01;
    if (this.stormFront.visible) {
      const depth = 352;
      const height = 2 * depth * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      this.stormFront.position.copy(camera.position);
      this.stormFront.quaternion.copy(camera.quaternion);
      this.stormFront.translateZ(-depth);
      this.stormFront.scale.set(height * camera.aspect * 1.06, height * 0.96, 1);
      this.stormFrontUniforms.uTime.value = this.reducedMotion ? 0 : t;
      this.stormFrontUniforms.uIntensity.value = stormStrength;
      this.stormFrontUniforms.uCamX.value = camera.position.x;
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
    this.volcanoGlow.geometry.dispose();
    (this.volcanoGlow.material as THREE.Material).dispose();
    this.volcanoGlow.removeFromParent();
    this.stormFront.geometry.dispose();
    (this.stormFront.material as THREE.Material).dispose();
    this.stormFront.removeFromParent();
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
