import * as THREE from 'three';
import { audacity } from '../../sim/levels/mt-audacity';
import type { Pt } from '../../sim/level';
import { Studio, rect, line, ivory } from './studio';

/**
 * Build real 3D floating Art-Deco marble-and-brass sky-island decks, vaulted open archways,
 * tapered inverted sky-island keels, and chamfered Return-to-Sender Void drop shafts.
 * Every walkable top slab stays flush with the sim collision surface (verified by audacity-scenery.test.ts).
 */
export function buildDecks(studio: Studio, pts: readonly Pt[]) {
  let lastDeckEnd: Pt | null = null;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1],
      b = pts[i];
    const x = (a.x + b.x) / 2,
      y = (a.y + b.y) / 2;
    // Leave the simulation's catch floors and near-vertical risers out of the walking surface.
    if (audacity.voids.some((v) => x > v.x1 && x < v.x2) || b.x - a.x < 12) continue;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const angle = Math.atan2(a.y - b.y, b.x - a.x);
    const night = x > 10000;
    const touchesVoidL = audacity.voids.some((v) => Math.abs(a.x - v.x2) < 16);
    const touchesVoidR = audacity.voids.some((v) => Math.abs(b.x - v.x1) < 16);
    const sharesStart = Boolean(lastDeckEnd && Math.hypot(lastDeckEnd.x - a.x, lastDeckEnd.y - a.y) < 1);
    const padL = touchesVoidL ? 0.2 : 0.15;
    const padR = touchesVoidR ? 0.2 : 0.15;
    const slabLen = length + padL + padR;
    const slabOff = (padR - padL) * 0.5;
    // Microscopic alternating z-stagger eliminates coplanar Z-fighting across adjacent slab miters.
    const zBias = (i % 2) * 0.014;
    const zCenter = -1.44 + zBias;

    // 1) Layered 3D marble, brass, and navy Art-Deco deck cornice.
    for (const [drop, height, depth, color] of [
      [5, 10, 6.0, 0xfff2dc],
      [12.5, 4.8, 6.18, 0xffcc63],
      [21, 12.6, 5.92, 0x263454],
      [29.8, 4.8, 6.1, 0xe9a854],
      [42, 18, 5.55, night ? 0x575684 : 0x7a7b9e],
    ] as const) {
      studio.solid(
        x + slabOff * Math.cos(angle) + drop * Math.sin(angle),
        y - slabOff * Math.sin(angle) + drop * Math.cos(angle),
        zCenter,
        slabLen,
        height,
        depth,
        color,
        angle,
      );
    }

    // Brass-and-navy keystone cap strictly below the marble walking top at slope inflection joints (zero top Z-fighting!).
    const prev = pts[i - 2];
    if (prev && sharesStart && !touchesVoidL && a.x - prev.x >= 12) {
      const prevAngle = Math.atan2(prev.y - a.y, a.x - prev.x);
      if (Math.abs(prevAngle - angle) > 0.04) {
        studio.solid(a.x, a.y + 24, -1.44, 18, 38, 6.28, 0x263454);
        studio.solid(a.x, a.y + 22, 1.79, 12, 22, 0.14, 0xce9048);
        // Clean brass expansion threshold bridging the marble miter crease slightly proud of the floor.
        studio.solid(a.x, a.y - 0.45, -1.44, 6.5, 0.9, 6.04, 0xe9a854);
      }
    }

    // Clean, wider marble tile joints strictly inside the promenade rails (zero rail intersection, zero subpixel flicker!).
    const joints = Math.floor(length / 128);
    const seamDrop = -0.35;
    for (let j = 1; j < joints; j++) {
      const u = j / joints;
      studio.solid(
        a.x + (b.x - a.x) * u + seamDrop * Math.sin(angle),
        a.y + (b.y - a.y) * u + seamDrop * Math.cos(angle),
        -1.44,
        3.4,
        0.55,
        4.92,
        0xdccbb4,
        angle,
      );
    }
    const railDrop = -0.42;
    const railLen = Math.max(4, length - 4);
    for (const z of [-3.98, 1.1]) {
      studio.solid(
        x + railDrop * Math.sin(angle),
        y + railDrop * Math.cos(angle),
        z,
        railLen,
        0.68,
        0.12,
        0xca9458,
        angle,
      );
    }

    // 2) Real 3D vaulted marble-and-navy arch bays below the deck (replaces flat 2D arcade wallpaper!).
    const stoneCol = night ? 0x626092 : 0x8a89ad;
    const shadeCol = night ? 0x45456d : 0x616288;
    const bayCount = Math.max(1, Math.round(length / 240));
    const bayW = (b.x - a.x) / bayCount;
    const pierH = 215;

    for (let j = 0; j < bayCount; j++) {
      const u = (j + 0.5) / bayCount;
      const bx = a.x + (b.x - a.x) * u;
      const by = a.y + (b.y - a.y) * u;

      // Protruding 3D brass Art-Deco diamond medallion & speed-lines cleanly proud of the navy frieze.
      studio.solid(bx, by + 21, 1.66, 16, 16, 0.16, 0xffe69e, Math.PI / 4);
      studio.solid(bx, by + 21, 1.79, 9, 9, 0.1, 0xce9048, Math.PI / 4);
      for (const s of [-1, 1]) {
        studio.solid(bx + s * Math.min(48, bayW * 0.24), by + 18, 1.62, Math.min(42, bayW * 0.2), 3, 0.1, 0xce9048, angle);
        studio.solid(bx + s * Math.min(42, bayW * 0.21), by + 24, 1.62, Math.min(30, bayW * 0.15), 3, 0.1, 0xce9048, angle);
      }

      if (length >= 110) {
        // Real 3D arched vault ring spanning between piers with open sky visible beneath!
        const archSpan = Math.min(182, Math.max(76, bayW - 56));
        studio.solid(bx, by + 138, 1.15, archSpan + 18, archSpan * 0.92, 1.2, 0x263454, 0, 'arch');
        studio.solid(bx, by + 138, 1.32, archSpan, archSpan * 0.84, 0.85, 0xffe69e, 0, 'arch');
        studio.solid(bx, by + 138, -2.8, archSpan + 12, archSpan * 0.88, 1.1, shadeCol, 0, 'arch');
        // Central brass keystone block crowning each arch.
        studio.solid(bx, by + 62, 1.48, 22, 34, 0.45, 0xe9a854);
        studio.solid(bx, by + 62, 1.78, 12, 22, 0.14, 0xfff4db);
      }
    }

    // 3D fluted marble piers with capitals & stepped corbel bases at every bay joint (skip duplicate pier at shared start).
    const rawPierPts = length < 110 ? [0.5] : Array.from({ length: bayCount + 1 }, (_, k) => k / bayCount);
    const pierPts = sharesStart && length >= 110 ? rawPierPts.slice(1) : rawPierPts;
    for (const u of pierPts) {
      const px = a.x + (b.x - a.x) * u;
      const py = a.y + (b.y - a.y) * u;
      const pw = length < 110 ? Math.min(length * 0.86, 56) : 52;
      // Front & rear paired 3D piers giving genuine diorama thickness when panning!
      studio.solid(px, py + 48 + pierH * 0.5, 0.92, pw, pierH, 1.25, stoneCol);
      studio.solid(px, py + 48 + pierH * 0.5, 1.42, pw * 0.62, pierH - 12, 0.48, 0xfff2dc, 0, 'cyl');
      studio.solid(px, py + 48 + pierH * 0.5, -2.95, pw * 0.92, pierH, 1.2, shadeCol);
      // Gilded capital & stepped navy/brass plinth base.
      studio.solid(px, py + 62, 0.92, pw + 18, 20, 1.55, 0xe9a854);
      studio.solid(px, py + 48 + pierH - 10, 0.92, pw + 20, 24, 1.6, 0x263454);
      studio.solid(px, py + 48 + pierH - 22, 0.96, pw + 14, 10, 1.65, 0xffe69e);
    }

    // 3) Tapered 3D Art-Deco Floating-Island Keel beneath every substantial deck so the stage truly floats!
    if (length >= 130) {
      const keelBaseY = y + 48 + pierH;
      const keelW = Math.min(length * 0.92, 780);
      const keelCount = Math.max(1, Math.round(length / 680));
      for (let k = 0; k < keelCount; k++) {
        const u = (k + 0.5) / keelCount;
        const kx = a.x + (b.x - a.x) * u;
        const ky = a.y + (b.y - a.y) * u + 48 + pierH;
        const kw = Math.min(keelW, (length / keelCount) * 0.92);
        // 3 stepped inverted-pyramid marble & navy keel tiers + downward brass spire crystal!
        studio.solid(kx, ky + 28, -1.2, kw, 56, 4.9, 0x263454);
        studio.solid(kx, ky + 14, 1.32, kw * 0.96, 10, 0.28, 0xe9a854);
        studio.solid(kx, ky + 88, -1.2, kw * 0.72, 68, 3.8, stoneCol);
        studio.solid(kx, ky + 146, -1.2, kw * 0.44, 58, 2.7, shadeCol);
        studio.solid(kx, ky + 178, -1.2, kw * 0.24, 24, 2.0, 0xe9a854);
        studio.solid(kx, ky + 228, -1.2, Math.min(96, kw * 0.26), 88, 1.9, 0xffd559, Math.PI, 'cone');
        void keelBaseY;
      }
    } else if (touchesVoidL || touchesVoidR) {
      // Narrow parapet island cap beside a void gets a tapered brass plumb-finial underneath.
      studio.solid(x, y + 275, -1.0, Math.max(24, length * 0.72), 48, 3.6, 0x263454);
      studio.solid(x, y + 322, -1.0, Math.max(20, length * 0.56), 54, 2.2, 0xe9a854, Math.PI, 'cone');
    }

    // 4) Chamfered 3D parapet drop trim flanking Return-to-Sender Voids so every gap reads as a clean sky abyss.
    if (touchesVoidL) {
      studio.solid(a.x + 8, a.y + 130, -1.2, 18, 235, 5.4, 0x263454);
      studio.solid(a.x + 4, a.y + 130, 1.62, 8, 225, 0.2, 0xffa424);
    }
    if (touchesVoidR) {
      studio.solid(b.x - 8, b.y + 130, -1.2, 18, 235, 5.4, 0x263454);
      studio.solid(b.x - 4, b.y + 130, 1.62, 8, 225, 0.2, 0xffa424);
    }

    // Solid Archive Spire vertical tower risers (recessed between front/rear piers and below deck cornice so zero faces z-fight).
    if (a.y < pts[i - 2]?.y && a.x - pts[i - 2].x < 8) {
      const topY = a.y + 52;
      const botY = pts[i - 2].y - 1;
      const rh = Math.max(10, botY - topY);
      studio.solid(a.x + 14, topY + rh / 2, -1.15, 28, rh, 2.2, 0x404266);
      studio.solid(a.x + 10, topY + rh / 2, -0.02, 7, rh, 0.08, 0xd0924c);
    }

    lastDeckEnd = b;
    studio.flush();
  }
}

/**
 * Build a true 3D distant Art-Deco Cloud City skyline (stepped marble/lavender sky-towers in parallax)
 * and a multi-layered 3D rolling cloud sea + distant miniature mountain peaks far below the floating stage.
 */
export function buildCloudCity(studio: Studio) {
  for (let chunkX = -1600; chunkX < 17600; chunkX += 1600) {
    const dusk = chunkX > 9600;
    const baseY = chunkX < 4200 ? 5400 : chunkX < 6400 ? 4950 : chunkX < 10000 ? 4020 : 3720;
    const slopeShift = dusk ? (chunkX - 11200) * 0.075 : 0;
    const y0 = baseY - slopeShift;

    const towerA = dusk ? 0x7c74ab : 0x9abbe0;
    const towerB = dusk ? 0x998cc2 : 0xbdd4ef;
    const rimGold = dusk ? 0xffd594 : 0xfff0c2;
    const winCol = dusk ? 0x484475 : 0x5c7aa6;

    // 1) True 3D stepped Art-Deco sky-towers at z = -15..-23 (clear atmospheric background separation!).
    for (let i = 0; i < 6; i++) {
      const tx = chunkX + i * 265 + ((i * 73) % 80) - 40;
      const tz = -15.5 - (i % 3) * 3.2;
      const hScale = 1 + ((i * 37 + Math.abs(chunkX)) % 5) * 0.22;
      const topY = y0 - 110 - hScale * 175;
      const w = i % 2 === 0 ? 96 : 68;
      const col = i % 3 === 0 ? towerA : towerB;

      // 3 stepped 3D tower tiers descending into the cloud sea below.
      for (let tier = 0; tier < 3; tier++) {
        const tw = w * (0.62 + tier * 0.34);
        const th = 140 + tier * 110;
        const ty = topY + tier * 96 + th * 0.5;
        studio.solid(tx, ty, tz, tw, th, 2.2 + tier * 0.5, col);
        // Sunlit golden cornice ledge along each tier.
        studio.solid(tx, ty - th * 0.5, tz + 1.15 + tier * 0.25, tw + 8, 8, 0.35, rimGold);
        // Recessed vertical window slits on front face.
        for (const wx of [-0.26, 0, 0.26]) {
          studio.solid(tx + wx * tw, ty - th * 0.18, tz + 1.15 + tier * 0.25, 6, 36, 0.15, winCol);
        }
      }
      // Crown dome or Art-Deco stepped finial + gilded spire needle & halo ring.
      if (i % 2 === 0) {
        studio.solid(tx, topY, tz, w * 0.64, w * 0.64, 2.0, col, 0, 'dome');
      } else {
        studio.solid(tx, topY - 22, tz, w * 0.44, 48, 1.5, col, 0, 'cone');
      }
      studio.solid(tx, topY - 64, tz, 6, 86, 0.22, rimGold, 0, 'cyl');
      studio.solid(tx, topY - 82, tz, 34, 34, 0.28, rimGold, 0, 'ring');
    }

    // 2) Multi-layered 3D rolling cloud sea stretching beneath the entire stage & every void!
    const cloudFront = dusk ? 0xc8b8de : 0xeaf1ff;
    const cloudMid = dusk ? 0xa99bc9 : 0xcde0f7;
    const cloudDeep = dusk ? 0x867aa8 : 0x9ec0e6;
    for (let j = 0; j < 7; j++) {
      const cx = chunkX + j * 235;
      const cy = y0 + 445 + Math.sin(j * 2.1 + chunkX * 0.01) * 38;
      // Near underside cloud layer (z = -5.5), mid bank (z = -11), and deep cloud ocean (z = -17).
      studio.solid(cx, cy - 28, -5.8, 290, 128, 3.6, cloudFront, 0, 'orb');
      studio.solid(cx + 105, cy + 54, -10.8, 360, 156, 4.4, cloudMid, 0, 'orb');
      studio.solid(cx - 80, cy + 160, -16.8, 440, 210, 5.4, cloudDeep, 0, 'orb');
    }

    // 3) Tiny misty distant Earth mountain peaks peeking far below through the deep cloud ocean!
    const peakCol = dusk ? 0x675f91 : 0x7ea1cc;
    const capCol = dusk ? 0xc9bee0 : 0xdeebfa;
    for (let m = 0; m < 2; m++) {
      const mx = chunkX + 360 + m * 820;
      const my = y0 + 620;
      studio.solid(mx, my, -19.5, 340, 220, 4.5, peakCol, 0, 'cone');
      studio.solid(mx, my - 72, -19.3, 128, 76, 2.2, capCol, 0, 'cone');
    }

    studio.flush();
  }
}

/** Keep traffic far behind hazards: real 3D sculpted Heaven HR mail blimps + drifting memo sheets. */
export function campusTraffic(studio: Studio) {
  const ships = [
    [2050, 4990],
    [7860, 3645],
    [11700, 3260],
    [13900, 3190],
  ].map(([x, y]) => {
    const g = new THREE.Group();
    g.position.set(x / 40, -y / 40, -13.5);
    const bs = new Studio(g, studio.cleanup);
    // 3D cream-and-gold dirigible hull, tail fins, brass gondola & illuminated portholes.
    bs.solid(0, 0, 0, 186, 74, 2.1, 0xfff0c4, 0, 'orb');
    bs.solid(0, -10, 0.25, 178, 34, 1.85, 0xffe09c, 0, 'orb');
    bs.solid(-84, 0, 0, 44, 58, 0.35, 0xa86454, -0.35, 'orb');
    bs.solid(-82, 0, 0, 40, 12, 1.55, 0x8f524a);
    bs.solid(4, 46, 0, 74, 22, 0.9, 0x6b4b5c);
    for (let j = -1.5; j <= 1.5; j++) {
      bs.solid(4 + j * 15, 45, 0.48, 8, 9, 0.14, 0xffe69e);
    }
    for (const sx of [-24, 24]) {
      bs.solid(sx, 28, 0, 4, 26, 0.14, 0x806a78, sx > 0 ? 0.22 : -0.22);
    }
    bs.flush();
    // Crisp painted envelope emblem mounted on the side of the 3D blimp hull.
    bs.panel('mailBadge', 4, 0, 1.12, 44, 30, (c) => {
      rect(c, '#8f6361', 0, 0, 44, 30, 5);
      rect(c, ivory, 3, 3, 38, 24, 3);
      line(c, '#a97869', 3, 3, 5, 22, 18, 41, 5);
    });
    studio.root.add(g);
    return { mesh: g, x: g.position.x, y: g.position.y };
  });

  const letters = Array.from({ length: 24 }, (_, i) => {
    const x = 3480 + ((i * 347) % 2700);
    const mesh = studio.panel('page', x, 0, -4.3, 20, 26, (c) => {
      rect(c, '#e9d5a7', 0, 0, 20, 26);
      for (let j = 0; j < 3; j++) rect(c, '#998975', 3, 5 + j * 5, 14, 2);
    });
    return { mesh, x: mesh.position.x };
  });

  return (t: number) => {
    ships.forEach(({ mesh, x, y }, i) => {
      mesh.position.x = x + Math.sin(t * 0.057 + i) * 11;
      mesh.position.y = y + Math.sin(t * 0.53 + i) * 0.39;
    });
    letters.forEach(({ mesh, x }, i) => {
      mesh.position.y = -(3520 + ((i * 83 + t * 51) % 1950)) / 40;
      mesh.position.x = x + 1.5 * Math.sin(t * 0.9 + i);
      mesh.rotation.z = t * (0.9 + (i % 3)) + i;
      mesh.rotation.y = t * 2 + i;
    });
  };
}
