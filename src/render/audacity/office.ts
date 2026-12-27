import * as THREE from 'three';
import type { AudacityRun } from '../../sim/audacity';
import { audacity, type OfficeFurnitureDef } from '../../sim/levels/mt-audacity';
import { Studio, rect, line, ellipse, label, ivory, brass, navy, light } from './studio';
import { buildClerk3D } from './admissions';

/**
 * Build Act 3's true 3D Gravity Office:
 * - Thick 3D recessed arched stone/slate window frames with real 3D mullions opening directly onto the
 *   3D Cloud City & 3D mail airships behind (real parallax!)
 * - 3D recessed brass elevator alcoves (`↑ 99 ↓`) with protruding frames and call panels
 * - 3D mid-depth cubicle partition walls with 3D desks, glowing monitors, ferns & seated 3D angel clerks
 * - 3D brass ceiling beams, finished under-slab moldings, and uncluttered Breaker Island `G CTRL` dial!
 */
export function buildOffice(studio: Studio) {
  const { x1, x2 } = audacity.officeSpan;
  const width = (x2 - x1) / 8;

  for (let i = 0; i < 8; i++) {
    const bx = x1 + width * (i + 0.5);
    const floor = i < 4 ? 3960 : 3840;
    const elevator = i === 3 || i === 7;

    // 1) 3D Ceiling coffer beam, gilded cornice & overhead recessed fluorescent light fixtures.
    studio.solid(bx, 3510, -5.2, width + 4, 178, 3.2, 0x25384e);
    studio.solid(bx, 3596, -4.1, width + 4, 16, 2.2, 0xbe8351);
    for (const side of [-1, 1]) {
      studio.solid(bx + side * 100, 3576, -3.1, 158, 10, 0.45, 0xffebbb);
      studio.solid(bx + side * 100, 3570, -3.25, 168, 22, 0.35, 0x354355);
    }

    // 2) Structural 3D wall piers flanking each bay + walnut wainscoting & finished brass bottom beam.
    for (const side of [-1, 1]) {
      const px = bx + side * (width * 0.5);
      studio.solid(px, 3790, -6.1, 44, 460, 1.45, 0x2a4256);
      studio.solid(px, 3790, -5.45, 22, 452, 0.38, 0x567782);
      studio.solid(px, 3790, -5.22, 6, 448, 0.16, 0xc49862);
    }
    // Lower wainscoting wall & brass under-slab beam molding so voids never expose rough bottoms.
    studio.solid(bx, 3955, -6.2, width + 2, 134, 1.2, 0x624344);
    studio.solid(bx, 3890, -5.58, width + 2, 10, 0.36, 0xcc9160);
    for (let px = -150; px <= 150; px += 100) {
      studio.solid(bx + px, 3952, -5.56, 82, 74, 0.16, 0x7c544b);
      studio.solid(bx + px, 3952, -5.48, 68, 60, 0.1, 0x543940);
    }
    studio.solid(bx, 4022, -6.0, width + 4, 24, 1.5, 0x263454);
    studio.solid(bx, 4012, -5.22, width + 4, 7, 0.28, 0xe9a854);

    if (elevator) {
      // 3D Recessed Brass Elevator Alcove!
      studio.solid(bx, 3748, -6.45, width - 38, 300, 0.85, 0x2c4459);
      studio.solid(bx, 3768, -6.0, 268, 286, 0.88, 0x263454);
      // Twin recessed sliding brushed-brass elevator doors with vertical Art-Deco fluting.
      for (const side of [-1, 1]) {
        const dx = bx + side * 58;
        studio.solid(dx, 3774, -5.78, 108, 266, 0.25, 0xb88952);
        for (let f = -1; f <= 1; f++) {
          studio.solid(dx + f * 24, 3774, -5.62, 5, 240, 0.1, 0x6b4b42);
        }
      }
      // 3D Brass call button box beside the doors.
      studio.solid(bx + 154, 3782, -5.62, 24, 52, 0.26, 0xce9048);
      studio.solid(bx + 154, 3769, -5.46, 10, 10, 0.14, 0x263454, 0, 'orb');
      studio.solid(bx + 154, 3793, -5.46, 10, 10, 0.14, 0xffe69e, 0, 'orb');
      // Crisp floor indicator header plaque mounted on a 3D navy casing.
      studio.solid(bx, 3632, -5.58, 152, 48, 0.45, 0x263454);
      studio.panel(
        'elevHeader',
        bx,
        3632,
        -5.32,
        142,
        40,
        (c) => {
          rect(c, navy, 0, 0, 142, 40, 8);
          label(c, '↑   99   ↓', 71, 21, 20);
        },
        2,
      );
    } else {
      // 3D Recessed Open-Air Arched Panoramic Window opening straight onto the 3D Cloud City!
      studio.solid(bx, 3606, -6.2, width - 36, 48, 1.35, 0x2a4256);
      // 3D Arched window crown ring + brass inner arch trim + thick window sill!
      studio.solid(bx, 3678, -6.05, 314, 168, 1.35, 0x263454, 0, 'arch');
      studio.solid(bx, 3678, -5.75, 286, 144, 0.85, 0xe6c588, 0, 'arch');
      studio.solid(bx, 3882, -5.85, 344, 18, 1.55, 0xf1ce8e);
      // Deep 3D vertical & horizontal steel window mullions casting real parallax against the clouds!
      for (const mx of [-84, 0, 84]) {
        studio.solid(bx + mx, 3756, -5.95, 8, 248, 0.42, 0x485864);
      }
      for (const my of [3682, 3798]) {
        studio.solid(bx, my, -5.95, 294, 8, 0.42, 0x485864);
      }
    }

    // 3) 3D Mid-Depth Cubicle Bays (z = -4.35 .. -5.05) with real desks, monitors, plants & angel clerks!
    if (!elevator && i !== 5) {
      const chair = i % 2 === 1;
      // Fabric cubicle partition wall with brass top cap + mahogany front desk counter.
      studio.solid(bx, floor - 72, -4.85, 356, 134, 0.34, 0x5c797a);
      studio.solid(bx, floor - 140, -4.85, 360, 8, 0.42, 0xb8965c);
      studio.solid(bx, floor - 32, -4.42, 352, 64, 0.82, 0x654f4e);
      studio.solid(bx, floor - 66, -4.38, 362, 12, 0.96, 0xaa7b56);
      // 3D CRT monitor on the desk + pinned sticky notes on the partition wall.
      studio.solid(bx - 16, floor - 94, -4.52, 82, 52, 0.48, 0x3b4956);
      studio.solid(bx - 16, floor - 94, -4.25, 68, 38, 0.1, 0x8ec4b4);
      for (let s = 0; s < 3; s++) {
        studio.solid(bx - 142 + s * 32, floor - 110, -4.64, 24, 28, 0.08, [0xd8c6a3, 0xc3d6bc, 0xc98c72][s]);
      }
      // Either a potted 3D office fern or a seated 3D Angel Clerk!
      if (chair) {
        studio.solid(bx + 76, floor - 86, -4.45, 34, 28, 0.55, 0xa66d52, 0, 'cyl');
        for (let k = -2; k <= 2; k++) {
          studio.solid(bx + 76 + k * 9, floor - 114, -4.45, 16, 44, 0.32, 0x3a6d59, k * 0.22, 'orb');
        }
      } else {
        buildClerk3D(studio, bx + 72, floor - 102, -4.6);
      }
      // Stack of 3D filing papers on the desk right edge.
      for (let p = 0; p < 4; p++) {
        studio.solid(bx + 134 + p * 2, floor - 76 - p * 9, -4.42, 46, 8, 0.55, p % 2 ? 0xcbb78d : 0xe9ddbe);
      }
    }

    // Wall-mounted ETERNITY clock on bays 0, 2, 6 (skips bay 4 to keep Breaker Island clean).
    if (i % 2 === 0 && i !== 4) {
      studio.solid(bx + 196, 3672, -4.3, 86, 86, 0.48, 0x263454, 0, 'orb');
      studio.panel('clock', bx + 196, 3672, -4.0, 84, 84, (c) => {
        ellipse(c, navy, 42, 42, 40);
        ellipse(c, brass, 42, 42, 36);
        ellipse(c, '#f0d9ab', 42, 42, 32);
        for (let k = 0; k < 12; k++)
          ellipse(c, navy, 42 + 26 * Math.cos((k * Math.PI) / 6), 42 + 26 * Math.sin((k * Math.PI) / 6), 2);
        line(c, navy, 4, 24, 29, 42, 42, 43, 20);
        label(c, 'ETERNITY', 42, 56, 8, navy);
      });
    }
    studio.flush();
  }

  // Exterior 3D slate-and-brass architectural corner piers framing both ends of the Gravity Office.
  for (const ex of [x1, x2]) {
    studio.solid(ex, 3765, -5.6, 56, 620, 1.7, 0x25384e);
    studio.solid(ex, 3765, -4.8, 16, 610, 0.45, 0xbe8351);
  }
  // 3D Gravity Control Conduit & Dial Gauge mounted cleanly on Breaker Island (x = 8855, clear of Breaker Box 8965!).
  for (const px of [8748, 8962]) {
    studio.solid(px, 3772, -3.95, 16, 128, 0.42, 0xce9048, 0, 'cyl');
  }
  studio.solid(8855, 3716, -3.95, 224, 16, 0.42, 0xce9048);
  studio.solid(8855, 3716, -3.72, 102, 102, 0.62, 0x263454, 0, 'orb');
  studio.flush();

  studio.panel('gravity', 8855, 3716, -3.38, 250, 190, (c) => {
    rect(c, navy, 22, 0, 206, 40, 6);
    label(c, 'G   CTRL', 125, 20, 19);
    ellipse(c, navy, 125, 104, 48);
    ellipse(c, brass, 125, 104, 43);
    ellipse(c, ivory, 125, 104, 37);
    for (let i = -4; i <= 4; i++) ellipse(c, navy, 125 + Math.sin(i * 0.4) * 31, 104 - Math.cos(i * 0.4) * 31, 2);
    line(c, '#ae4238', 4, 125, 104, 140, 78);
    label(c, 'G', 125, 118, 13, navy);
  });
}

/** Draw the small fittings on a single front plate attached to each moving physics body. */
export function furnish(studio: Studio, f: OfficeFurnitureDef) {
  const w = f.width,
    h = f.height;
  const panel = studio.panel(
    f.kind,
    0,
    0,
    0.49,
    w,
    h + 26,
    (c) => {
      if (f.kind === 'desk') {
        rect(c, '#6d4241', 5, 31, w - 10, 13);
        for (let i = 0; i < 2; i++) {
          rect(c, '#be7950', 6 + i * (w / 2 - 5), 32, w / 2 - 7, 10, 1);
          rect(c, light, 12 + i * (w / 2 - 5), 35, 8, 3);
        }
        rect(c, light, 0, 26, w, 2);
        rect(c, navy, 26, 11, 20, 14, 2);
        rect(c, '#9ccec0', 28, 13, 16, 10);
        rect(c, navy, 33, 24, 6, 3);
        rect(c, '#d05642', w - 12, 16, 8, 10, 2);
        line(c, navy, 2, 8, 26, 14, 15, 9, 8);
        ellipse(c, '#285f61', 11, 7, 8, 5, -0.25);
        ellipse(c, '#fff7b4', 11, 10, 4, 2);
      } else if (f.kind === 'cooler') {
        rect(c, navy, 3, 53, w - 6, 22, 3);
        rect(c, '#3c92bc', 5, 52, 8, 8, 2);
        rect(c, '#da5a49', w - 13, 52, 8, 8, 2);
        rect(c, ivory, 8, 71, 16, 2);
        for (let i = 0; i < 3; i++) ellipse(c, '#fcfff6', 10 + i * 4, 35 + i * 5, 2);
      } else if (f.kind === 'cabinet') {
        for (let j = 0; j < 3; j++) {
          const y = 28 + j * 17;
          rect(c, navy, 2, y, w - 4, 16, 1);
          rect(c, '#51777e', 3, y + 1, w - 6, 14);
          rect(c, ivory, 10, y + 3, 16, 5);
          rect(c, light, 12, y + 10, 12, 3);
        }
      } else {
        rect(c, navy, 2, 32, w - 4, 17, 2);
        rect(c, '#78cbbb', 7, 35, 22, 9);
        for (let j = 0; j < 3; j++) ellipse(c, light, 34 + j * 7, 39, 2);
        rect(c, navy, 5, 54, w - 10, 13);
        rect(c, ivory, 9, 62, w - 18, 7);
        rect(c, navy, 3, 23, w - 6, 4);
      }
    },
    3,
  );
  panel.position.y = 13 / 40;
  return panel;
}

export function officeMotion(studio: Studio) {
  const { x1, x2 } = audacity.officeSpan;
  const bayW = (x2 - x1) / 8;

  // Floating zero-G memo sheets & water droplets (only visible during active zero-G!).
  const sheets = Array.from({ length: 24 }, (_, i) => {
    const x = 6720 + i * 134;
    const floor = x < 8040 ? 3960 : x > 8400 ? 3840 : 3960 - (x - 8040) / 3;
    const kind = i % 5;
    const mesh = studio.panel('float' + kind, x, floor - 88, -3.5, 48, 56, (c) => {
      if (kind === 0) {
        ellipse(c, '#78cbef', 24, 28, 6, 9);
        ellipse(c, ivory, 22, 24, 2.5);
      } else {
        rect(c, '#f4e4bf', 11, 10, 26, 35);
        for (let k = 0; k < 4; k++) rect(c, '#9e9286', 15, 15 + k * 6, 17, 2);
      }
    });
    return { mesh, base: mesh.position.clone(), kind };
  });

  // Real 3D brass-and-navy hanging pendant lamps (zero transparent quad overdraw, clear of elevators & G CTRL!).
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffeeb0 });
  studio.cleanup(() => bulbMat.dispose());
  const bulbGeo = new THREE.SphereGeometry(0.42, 10, 8);
  studio.cleanup(() => bulbGeo.dispose());
  const lamps = [0, 1, 2, 4, 6].map((bayIdx) => {
    const lx = x1 + bayW * (bayIdx + 0.5);
    const g = new THREE.Group();
    g.position.set(lx / 40, -3596 / 40, -3.55);
    const ls = new Studio(g, studio.cleanup);
    ls.solid(0, 32, 0, 5, 64, 0.14, 0x263454, 0, 'cyl');
    ls.solid(0, 62, 0, 58, 22, 1.35, 0x263454, 0, 'dome');
    ls.solid(0, 66, 0, 64, 7, 1.4, 0xce9048, 0, 'cyl');
    ls.flush();
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.scale.set(1, 0.65, 1);
    bulb.position.set(0, -1.78, 0);
    g.add(bulb);
    studio.root.add(g);
    return g;
  });

  let returning = false;
  return (o: AudacityRun['office'], t: number, reduced: boolean) => {
    if (!o.active) returning = false;
    else if (o.phase === 'warnOn') returning = true;
    let lift = 0;
    if (!reduced && o.active) {
      if (o.phase === 'warnOff') lift = o.phaseProgress * 0.14;
      else if (o.phase === 'off') lift = 0.14 + 0.86 * Math.min(1, o.phaseProgress * 3);
      else if (o.phase === 'warnOn') lift = 1;
      else if (returning) lift = Math.max(0, 1 - (o.phaseProgress * o.phaseDurationMs) / 360);
    }
    if (o.phase === 'on' && lift === 0) returning = false;
    bulbMat.color.setHex(o.phase.startsWith('warn') && Math.sin(t * 9) > 0 ? 0xff7a45 : 0xffeeb0);
    for (const [i, g] of lamps.entries()) {
      g.rotation.z = lift * Math.sin(t * 3 + i) * 0.42;
    }
    sheets.forEach(({ mesh, base, kind }, i) => {
      mesh.visible = o.active && lift > 0;
      if (!mesh.visible) return;
      mesh.position.x = base.x + lift * Math.sin(t + i);
      mesh.position.y = base.y + lift * (2 + Math.sin(t * 2 + i) * 1.45);
      mesh.rotation.z = kind === 0 ? 0.24 * Math.sin(t * 3) : i + t * 0.9;
    });
  };
}
