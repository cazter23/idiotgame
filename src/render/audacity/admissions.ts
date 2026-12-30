import { audacity } from '../../sim/levels/mt-audacity';
import { type Paint, Studio, brass, light, ivory, navy, label, rect, line } from './studio';

/** Build a sculpted 3D angel clerk bust seated behind a Heaven HR intake desk or cubicle. */
export function buildClerk3D(studio: Studio, x: number, y: number, z: number, flip = false) {
  const dir = flip ? -1 : 1;
  // Feathered 3D wings behind torso.
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      studio.solid(
        x + s * (20 - i * 2),
        y - dir * (6 - i * 5),
        z - 0.18 - i * 0.04,
        24 - i * 2,
        9,
        0.16,
        0xfff4dd,
        -s * dir * 0.45,
        'orb',
      );
    }
  }
  // Navy suit torso, warm cartoon head, dark hair cap, eyes & floating golden halo!
  studio.solid(x, y + dir * 2, z, 30, 36, 0.56, 0x354661, 0, 'orb');
  studio.solid(x, y - dir * 19, z + 0.04, 30, 28, 0.58, 0xffc699, 0, 'orb');
  studio.solid(x - 2, y - dir * 29, z + 0.08, 30, 13, 0.52, 0x3b3044, -0.15, 'orb');
  for (const s of [-1, 1]) {
    studio.solid(x + s * 6, y - dir * 19, z + 0.34, 5, 7, 0.1, 0x1a1c28, 0, 'orb');
  }
  studio.solid(x, y - dir * 42, z, 28, 9, 0.48, 0xffd559, 0, 'ring');
}

/**
 * Build Act 1's true 3D Pearly Gates Grand Archway and 3D Heaven HR Reception Colonnade:
 * - Sculpted 3D fluted Corinthian piers, radial golden sunburst, layered arches & 3D winged HR crest
 * - Deep 3D marble reception hall with protruding mahogany counters, 3D paper stacks, 3D angel clerks,
 *   crimson drapery banners, and framed brass header signboards (compact typography textures only).
 */
export function admissions(studio: Studio) {
  const gate = audacity.pearlyGates;
  const gx = gate.x;
  const gy = gate.groundY;

  // 1) True 3D Pearly Gates Grand Arch Surround (replaces flat 504×504 entrance billboard!).
  for (const s of [-1, 1]) {
    const cx = gx + s * 168;
    // Heavy 3D marble Corinthian columns with navy plinths, fluted shafts & gilded capitals.
    studio.solid(cx, gy - 128, -2.15, 72, 256, 1.5, 0x263454);
    studio.solid(cx, gy - 132, -1.9, 64, 242, 1.45, 0xfff4db, 0, 'cyl');
    for (const fy of [-248, -26]) {
      studio.solid(cx, gy + fy, -2.0, 96, 36, 1.75, 0xce9048);
      studio.solid(cx, gy + fy - 12, -1.92, 104, 16, 1.85, 0xffe69e);
    }
    // Ionic scroll volutes flanking each capital.
    for (const vs of [-1, 1]) {
      studio.solid(cx + vs * 32, gy - 266, -1.75, 36, 36, 0.8, 0xe9a854, 0, 'orb');
      studio.solid(cx + vs * 32, gy - 266, -1.35, 22, 22, 0.35, 0xfff4db, 0, 'orb');
    }
    // Inner brass hinge frames flanking the sliding doors.
    const x = gx + s * 153;
    for (const j of [-1, 1]) {
      studio.solid(x + j * 19, gy - 121, -1.2, 12, 168, 0.28, 0xffeacf);
      studio.solid(x + j * 19, gy - 121, -1, 5, 150, 0.1, 0xe4b471);
    }
    for (const y of [72, 185]) {
      studio.solid(gx + s * 109, gy - y, -0.6, 63, 16, 0.34, 0x43405a);
      studio.solid(gx + s * 109, gy - y, -0.35, 61, 6, 0.15, 0xfab552);
      studio.solid(gx + s * 120, gy - y, -0.22, 18, 18, 0.13, 0xc98337, 0, 'orb');
    }
  }

  // Concentric 3D vaulted arch rings + glowing radial golden sunburst rays crowning the Pearly Gates!
  studio.solid(gx, gy - 252, -2.35, 396, 396, 1.45, 0x263454, 0, 'arch');
  studio.solid(gx, gy - 252, -2.1, 368, 368, 1.25, 0xe9a854, 0, 'arch');
  studio.solid(gx, gy - 252, -1.9, 326, 326, 1.05, 0xfff4db, 0, 'arch');
  studio.solid(gx, gy - 252, -1.75, 286, 286, 0.9, 0x263454, 0, 'arch');
  // Radial 3D golden sunburst rays in the tympanum arch.
  for (let i = -7; i <= 7; i++) {
    const a = (i * Math.PI) / 16;
    const rx = gx + Math.sin(a) * 86;
    const ry = gy - 252 - Math.cos(a) * 86;
    studio.solid(rx, ry, -2.3, 8, 108, 0.32, i % 2 === 0 ? 0xffe69e : 0xf2b949, -a);
  }
  // Sculpted 3D winged HR Crest crowning the arch center.
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const w = 105 - i * 16;
      const a = -s * (0.48 - i * 0.13);
      studio.solid(gx + s * (78 - i * 8), gy - 364 + i * 14, -1.72 - i * 0.06, w, 20, 0.38, 0xffe69e, a, 'orb');
      studio.solid(gx + s * (78 - i * 8), gy - 360 + i * 14, -1.86 - i * 0.06, w + 4, 22, 0.34, 0x995830, a, 'orb');
    }
  }
  studio.solid(gx, gy - 356, -1.6, 106, 106, 0.72, 0x263454, 0, 'orb');
  studio.solid(gx, gy - 356, -1.42, 92, 92, 0.56, 0xe9a854, 0, 'ring');
  studio.solid(gx, gy - 380, -1.25, 40, 13, 0.32, 0xffe69e, 0, 'ring');
  studio.panel(
    'gateHR',
    gx,
    gy - 350,
    -1.15,
    72,
    46,
    (c) => {
      label(c, 'HR', 36, 24, 34);
    },
    2,
  );
  studio.flush();

  // 2) True 3D Heaven HR Reception Colonnade (4 arched bays from x = -90 .. 1790, z = -4.6 .. -6.5).
  const signHeadings = [
    ['NOW SERVING', '0 0 0 3'],
    ['WALK-INS', 'BY APPOINTMENT'],
    ['WAIT TIME', 'ETERNAL'],
  ] as const;

  for (let i = 0; i < 4; i++) {
    const bx = 145 + i * 470;
    const floorY = 5386;

    // Deep recessed slate-blue hall wall + gilded crown cornice & open upper arch frieze.
    studio.solid(bx, 5138, -6.55, 470, 496, 0.65, 0x4b5c7c);
    studio.solid(bx, 5265, -6.35, 470, 240, 0.45, 0x8294ad);
    studio.solid(bx, 4888, -5.9, 474, 96, 1.5, 0x263454);
    studio.solid(bx, 4932, -5.25, 474, 16, 1.65, 0xe9a854);

    // 3D brass-framed overhead ticker sign housing + compact legible LED sign face.
    studio.solid(bx, 5046, -5.65, 344, 104, 0.72, 0x263454);
    studio.solid(bx, 5000, -5.3, 352, 10, 0.85, 0xce9048);
    studio.solid(bx, 5094, -5.3, 352, 10, 0.85, 0xce9048);
    const [topTxt, botTxt] = signHeadings[i % 3];
    studio.panel(
      'intakeSign' + (i % 3),
      bx,
      5046,
      -5.22,
      328,
      88,
      (c) => {
        rect(c, navy, 0, 0, 328, 88, 6);
        rect(c, brass, 8, 6, 312, 3);
        label(c, topTxt, 164, 28, 20, ivory);
        label(c, botTxt, 164, 64, 24, light);
      },
      1.5,
    );

    // Twin 3D Angel Clerks behind protruding 3D mahogany intake counters with stacked forms!
    for (const dx of [-103, 95]) {
      const cx = bx + dx;
      buildClerk3D(studio, cx, floorY - 166, -5.35);
      // 3D stack of manila forms sitting on the marble desk top beside each clerk.
      for (let j = 0; j < 5; j++) {
        studio.solid(cx + 56, floorY - 154 - j * 9, -4.85, 42, 8, 0.65, j % 2 ? 0xd4966e : 0xfff4db, (j - 2) * 0.04);
      }
      // Crisp OPEN desk plaque resting on the front mahogany counter face (well below clerk's chin!).
      studio.panel(
        'openPlaque',
        cx,
        floorY - 122,
        -4.2,
        70,
        24,
        (c) => {
          rect(c, navy, 0, 0, 70, 24, 4);
          rect(c, brass, 3, 2, 64, 2);
          label(c, 'OPEN', 35, 13, 12);
        },
        2,
      );
    }

    // Protruding 3D mahogany reception counter with cream marble ledge & brass inlay panels!
    studio.solid(bx, floorY - 78, -4.85, 404, 152, 1.25, 0x5c2e3d);
    for (const px of [-98, 98]) {
      studio.solid(bx + px, floorY - 72, -4.2, 174, 118, 0.14, 0x8f4e45);
      studio.solid(bx + px, floorY - 72, -4.12, 38, 38, 0.12, 0xce9048, Math.PI / 4);
    }
    studio.solid(bx, floorY - 156, -4.75, 424, 16, 1.48, 0xfff4db);
    studio.solid(bx, floorY - 146, -4.12, 420, 6, 0.2, 0xce9048);
  }

  // Sculpted 3D marble columns + crimson velvet banners separating & capping all 4 Reception bays!
  for (let i = 0; i <= 4; i++) {
    const colX = -90 + i * 470;
    studio.solid(colX, 5138, -5.55, 68, 504, 1.45, 0xfff4db, 0, 'cyl');
    studio.solid(colX, 4916, -5.45, 92, 34, 1.68, 0xce9048);
    studio.solid(colX, 5368, -5.45, 88, 42, 1.68, 0x263454);
    studio.solid(colX, 5346, -5.42, 80, 12, 1.72, 0xce9048);
    // 3D crimson ceremonial banner hanging down each column face.
    studio.solid(colX, 5074, -4.75, 58, 168, 0.22, 0x8d2d3e);
    studio.solid(colX, 5152, -4.64, 52, 8, 0.16, 0xffe69e);
  }
  studio.flush();

  // 3) Grounded 3D potted topiaries placed strictly on flat Act 1 terraces.
  for (const [x, y] of [
    [-245, 5400],
    [675, 5400],
    [1950, 5320],
    [2760, 5280],
    [3200, 5160],
  ] as const) {
    studio.solid(x, y - 52, -3.3, 10, 110, 0.24, 0x78513d, 0, 'cyl');
    for (let k = 0; k < 3; k++) {
      studio.solid(x, y - 78 - k * 33, -3.38, 86 - k * 18, 74 - k * 5, 1.25, 0x1b273a, 0, 'orb');
      studio.solid(x, y - 78 - k * 33, -3.3, 79 - k * 18, 67 - k * 5, 1.35, 0x3d8074, 0, 'orb');
    }
    studio.solid(x, y - 6, -3.3, 68, 12, 1.4, 0x263454);
    studio.solid(x, y - 26, -3.3, 56, 40, 1.2, 0xffe4b8, 0, 'cyl');
    studio.solid(x, y - 47, -3.3, 66, 10, 1.38, 0xcd8c45);
  }
  studio.flush();

  // 4) Velvet queue stanchion posts & drooping crimson velvet ropes (queue walkway + VIP catwalk).
  for (const [start, y, count, span] of [
    [820, 5360, 6, 173],
    [1060, 5195, 4, 170],
  ]) {
    for (let j = 0; j < count; j++) {
      studio.panel(
        'rope',
        start + span * (j + 0.5),
        y - 21,
        -1.1,
        span,
        42,
        (c) => {
          for (const [stroke, dy] of [
            ['#7a2443', 0],
            ['#ca4e57', -2],
          ] as const) {
            c.beginPath();
            c.moveTo(0, 9 + dy);
            c.quadraticCurveTo(span / 2, 48 + dy, span, 9 + dy);
            c.strokeStyle = stroke;
            c.lineWidth = 4;
            c.stroke();
          }
        },
        2,
      );
    }
    for (let j = 0; j <= count; j++) {
      const x = start + j * span;
      studio.solid(x, y - 17, -1.1, 5, 34, 0.14, 0xb67d31, 0, 'cyl');
      studio.solid(x, y - 35, -1.1, 12, 12, 0.3, 0xf4bb46, 0, 'orb');
    }
  }
  studio.flush();

  // Mount ADMISSIONS & APPLICATION DENIED plaques flush on the recessed lintel face (in front of lintel, behind Gary's z=0 plane).
  studio.panel(
    'gateName',
    gate.x,
    gate.groundY - 257,
    -0.2,
    154,
    20,
    (c) => {
      rect(c, navy, 0, 0, 154, 20);
      label(c, 'ADMISSIONS', 77, 10.5, 15);
    },
    2,
  );
  return studio.panel(
    'denied',
    gate.x,
    gate.groundY - 257,
    -0.14,
    224,
    32,
    (c) => {
      rect(c, '#962a39', 0, 0, 224, 32, 6);
      label(c, 'APPLICATION DENIED', 112, 17, 15, ivory);
    },
    2,
  );
}

export function lattice(c: Paint) {
  rect(c, navy, 0, 0, 40, 168, 4);
  for (let i = 0; i < 4; i++) {
    const y = 8 + i * 39;
    line(c, light, 2.5, 20, y, 35, y + 18, 20, y + 36, 5, y + 18, 20, y);
  }
  for (const x of [2, 35]) rect(c, brass, x, 0, 3, 168);
  for (const y of [2, 163]) rect(c, brass, 0, y, 40, 3);
}
