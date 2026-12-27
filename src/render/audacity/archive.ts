import { Studio, rect, label, brass, navy, light } from './studio';
import { buildClerk3D } from './admissions';
import { audacity } from '../../sim/levels/mt-audacity';

/**
 * Build Act 2's true 3D Archive Spire filing vaults:
 * - Deep recessed dark-walnut archive bays with protruding 3D drawer grids (plus physically pulled-out
 *   3D drawers overflowing with angled manila folders!)
 * - 3D catwalk gallery balconies with balusters, 3D brass pneumatic return pipes, 3D rolling wooden
 *   library ladders offset forward of the stacks, 3D emerald-shade banker's lamps, and framed exterior towers.
 */
export function archive(studio: Studio) {
  const sp = audacity.spireSpan;
  const spireLeft = sp.x1;
  const spireRight = sp.x1 + 6 * 480 + 2;
  const spireTop = sp.baseY - 5 * 380;

  for (let i = 0; i < 6; i++) {
    const bayX = sp.x1 + 241 + i * 480;

    // Continuous deep walnut back wall for this vertical tower bay.
    studio.solid(bayX, 4400, -6.95, 480, 2280, 0.55, 0x242138);

    for (let j = -1; j < 5; j++) {
      const cy = sp.baseY - 190 - j * 380;
      const topY = cy - 190;
      const botY = cy + 190;
      const variant = (i + j + 6) % 3;

      // 1) Protruding 3D filing cabinet drawer grid (4 wide × 4 tall substantial sculpted drawers per bay-tier).
      for (let col = 0; col < 5; col++) {
        for (let row = 0; row < 4; row++) {
          const dx = bayX - 176 + col * 88;
          const dy = topY + 62 + row * 68;
          const isOpen = (col * 13 + row * 7 + variant * 5 + i) % 11 === 0;
          const woodCol = (col + row + variant) % 2 === 0 ? 0x5c3e43 : 0x6b474a;
          // Recessed dark drawer surround + protruding 3D drawer box + brass pull handle!
          const pullZ = isOpen ? -5.85 : -6.38;
          const depth = isOpen ? 1.1 : 0.55;
          studio.solid(dx, dy, pullZ, 78, 56, depth, woodCol);
          studio.solid(dx, dy - 10, pullZ + depth * 0.52, 26, 10, 0.14, 0xd8b482);
          studio.solid(dx, dy + 10, pullZ + depth * 0.54, 24, 6, 0.16, 0xb8864b);
          if (isOpen) {
            // Angled 3D manila file folders sticking proudly out of the pulled-open drawer!
            for (let f = 0; f < 3; f++) {
              studio.solid(
                dx - 16 + f * 16,
                dy - 28,
                pullZ + 0.18 + f * 0.1,
                34,
                22,
                0.08,
                f % 2 === 0 ? 0xe8c98a : 0xcfa068,
                (f - 1) * 0.14,
              );
            }
          }
        }
      }

      // 2) 3D Upper structural steel/brass ceiling girder & lower gallery balcony catwalk!
      studio.solid(bayX, topY + 14, -5.85, 480, 28, 1.35, 0x1d223d);
      studio.solid(bayX, topY + 26, -5.22, 480, 6, 0.25, 0xb6814c);
      studio.solid(bayX, botY - 14, -5.45, 480, 24, 1.65, 0x292640);
      studio.solid(bayX, botY - 72, -4.75, 480, 7, 0.22, 0xc29258);
      for (let rx = -210; rx <= 210; rx += 60) {
        studio.solid(bayX + rx, botY - 44, -4.78, 5, 52, 0.16, 0x4b3d49);
      }

      // 3) 3D Brass pneumatic return pipe running vertically along the right side of the bay!
      studio.solid(bayX + 206, cy, -5.35, 22, 360, 0.58, 0xa87148, 0, 'cyl');
      studio.solid(bayX + 206, cy - 88, -5.32, 30, 12, 0.68, 0xdba558, 0, 'cyl');
      studio.solid(bayX + 206, cy + 88, -5.32, 30, 12, 0.68, 0xdba558, 0, 'cyl');

      // 4) 3D Rolling wooden library ladder set forward of the filing drawers (alternating bays).
      if (variant === 1) {
        for (const lx of [-152, -96]) {
          studio.solid(bayX + lx, cy + 4, -5.08, 9, 326, 0.26, 0xba844d, -0.14);
        }
        for (let r = 0; r < 8; r++) {
          const ry = topY + 56 + r * 36;
          studio.solid(bayX - 124 + (r - 3.5) * -5, ry, -5.06, 58, 6, 0.18, 0x996b42);
        }
      } else if (variant === 2 && j >= 0 && j <= 3) {
        // 3D Archive Angel Clerk tending the balcony shelves!
        buildClerk3D(studio, bayX - 65, botY - 90, -5.2);
      }

      // 5) 3D Suspended Emerald-Glass Banker's Lamp hanging from the ceiling girder!
      studio.solid(bayX + 86, topY + 62, -4.75, 5, 68, 0.15, 0x263454, 0, 'cyl');
      studio.solid(bayX + 86, topY + 102, -4.75, 68, 34, 1.35, 0x27686d, 0, 'dome');
      studio.solid(bayX + 86, topY + 104, -4.75, 74, 6, 1.4, 0xce9048, 0, 'cyl');
      studio.solid(bayX + 86, topY + 114, -4.75, 34, 16, 0.72, 0xfff2a8, 0, 'orb');
    }

    // Heavy 3D bronze-and-plum vertical divider pier between tower bays.
    studio.solid(bayX - 237, 4400, -5.65, 28, 2280, 1.15, 0x453042);
    studio.solid(bayX - 237, 4400, -5.05, 8, 2280, 0.22, 0xc99250);
    studio.flush();
  }

  // Heavy 3D exterior framing towers & gilded roof parapet crowning the Archive Spire.
  for (const ex of [spireLeft, spireRight]) {
    studio.solid(ex, 4400, -5.75, 62, 2320, 1.55, 0x263454);
    studio.solid(ex, 4400, -5.1, 18, 2300, 0.45, 0xce9048);
    studio.solid(ex, spireTop - 16, -5.4, 86, 46, 1.65, 0xce9048);
  }
  studio.solid((spireLeft + spireRight) * 0.5, spireTop - 14, -5.7, spireRight - spireLeft + 60, 46, 1.45, 0x263454);
  studio.solid((spireLeft + spireRight) * 0.5, spireTop + 12, -5.2, spireRight - spireLeft + 60, 14, 0.5, 0xce9048);
  studio.flush();

  // Crisp brass-framed ARCHIVE 01 / 02 / 03 tier plaques.
  for (const [i, p] of audacity.spirePedals.entries()) {
    studio.panel(
      'section' + i,
      p.x - 118,
      p.y - 236,
      -4.55,
      212,
      91,
      (c) => {
        rect(c, '#a57343', 0, 0, 212, 91, 12);
        rect(c, navy, 4, 4, 204, 83, 9);
        label(c, 'ARCHIVE   0' + (i + 1), 106, 31, 21);
        rect(c, brass, 26, 49, 160, 2);
        label(c, ['LOST SOULS', 'APPEALS', 'LOST APPEALS'][i], 106, 66, 14, light);
      },
      1.5,
    );
  }
}
