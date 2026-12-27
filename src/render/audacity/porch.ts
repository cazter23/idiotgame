import { Studio, rect, label, ivory } from './studio';

/**
 * Build Act 4's full 3D Sun's Front Porch & Storybook Observatory Cottage:
 * - Sculpted 3D warm clapboard cottage with corner pilasters, recessed glowing arched windows & mullions,
 *   3D domed scalloped navy-shingle observatory roof with gilded eaves & smiling sun medallion,
 *   recessed 3D round teal Hobbit-style front door, 3D red `SUN` mailbox, and 3D carved mahogany rocking chair!
 */
export function porch(studio: Studio, x: number, y: number) {
  const cx = x + 119;

  // 1) 3D Cottage Body, Clapboard Trim, Corner Pilasters & Chimney (z = -6.0 .. -7.6).
  studio.solid(cx, y - 122, -6.7, 434, 244, 2.35, 0x263454);
  studio.solid(cx, y - 122, -6.58, 418, 232, 2.28, 0xf6a96b);
  // Subtle horizontal 3D clapboard siding courses across the front facade.
  for (let sy = 22; sy <= 220; sy += 24) {
    studio.solid(cx, y - sy, -5.42, 416, 4, 0.14, 0xd47d54);
  }
  // Stepped ivory corner pilasters framing the facade.
  for (const side of [-1, 1]) {
    const px = cx + side * 204;
    studio.solid(px, y - 118, -5.25, 24, 236, 0.72, 0xffedc1);
    for (const h of [15, 224]) studio.solid(px, y - h, -5.2, 38, 22, 0.92, 0xdb8639);
  }
  // Brick chimney with navy & gold crown cap rising behind the right roof slope.
  studio.solid(cx + 144, y - 314, -6.6, 52, 118, 1.15, 0x263454);
  studio.solid(cx + 144, y - 312, -6.48, 42, 108, 1.05, 0xba624a);
  studio.solid(cx + 144, y - 370, -6.55, 68, 20, 1.35, 0x263454);
  studio.solid(cx + 144, y - 378, -6.5, 64, 7, 1.38, 0xffe69e);

  // 2) Twin Recessed 3D Glowing Arched Windows with Mullions & Ivory Sills!
  for (const side of [-1, 1]) {
    const wx = cx + side * 144;
    const wy = y - 126;
    studio.solid(wx, wy, -5.46, 84, 96, 0.34, 0x263454);
    studio.solid(wx, wy - 44, -5.46, 84, 62, 0.34, 0x263454, 0, 'dome');
    studio.solid(wx, wy, -5.32, 68, 82, 0.22, 0xffe87a);
    studio.solid(wx, wy - 38, -5.32, 68, 52, 0.22, 0xffe87a, 0, 'dome');
    // 3D cross mullions & protruding ivory sill.
    studio.solid(wx, wy - 8, -5.18, 7, 94, 0.14, 0x263454);
    studio.solid(wx, wy - 4, -5.18, 72, 7, 0.14, 0x263454);
    studio.solid(wx, wy + 52, -5.12, 98, 13, 0.56, 0xfff4db);
  }

  // 3) Recessed 3D Round Teal Hobbit-Style Front Door, Brass Handle & Stone Stoop!
  const doorY = y - 102;
  studio.solid(cx, doorY, -5.48, 214, 214, 0.52, 0x263454, 0, 'orb');
  studio.solid(cx, doorY, -5.32, 198, 198, 0.44, 0xfff4db, 0, 'orb');
  studio.solid(cx, doorY, -5.22, 178, 178, 0.36, 0xce9048, 0, 'orb');
  studio.solid(cx, doorY, -5.14, 158, 158, 0.3, 0x34747a, 0, 'orb');
  for (let j = -2; j <= 2; j++) {
    const h = Math.sqrt(Math.max(100, 74 ** 2 - (j * 26) ** 2)) * 2;
    studio.solid(cx + j * 26, doorY, -4.98, 4, h, 0.08, 0x224d5c);
  }
  // Round brass porthole window & gleaming brass doorknob!
  studio.solid(cx, doorY - 34, -4.96, 48, 48, 0.2, 0x263454, 0, 'orb');
  studio.solid(cx, doorY - 34, -4.88, 36, 36, 0.18, 0xfff7b8, 0, 'orb');
  studio.solid(cx + 50, doorY + 10, -4.84, 22, 22, 0.28, 0xce9048, 0, 'orb');
  studio.solid(cx + 52, doorY + 8, -4.7, 11, 11, 0.16, 0xffe69e, 0, 'orb');
  // Stepped ivory front stoop + crisp "PLEASE DON'T" doormat plaque!
  studio.solid(cx, y - 8, -4.95, 232, 16, 1.35, 0xfff4db);
  studio.solid(cx, y - 20, -4.65, 184, 14, 0.95, 0x7e4147);
  studio.panel(
    'doormat',
    cx,
    y - 20,
    -4.14,
    168,
    24,
    (c) => {
      rect(c, '#7e4147', 0, 0, 168, 24, 4);
      label(c, "PLEASE DON'T", 84, 13, 15, ivory);
    },
    2,
  );

  // 4) Sculpted 3D Domed Scalloped Navy-Shingle Observatory Roof, Protruding Eaves & Sun Medallion!
  studio.solid(cx, y - 236, -6.55, 492, 294, 2.75, 0x263454, 0, 'dome');
  studio.solid(cx, y - 240, -6.42, 468, 272, 2.6, 0x3b4d7c, 0, 'dome');
  // 3D scalloped shingle courses hugging the curved observatory roof front!
  for (let row = 0; row < 4; row++) {
    const ry = y - 252 - row * 28;
    const n = 5 - Math.floor(row * 0.7);
    const rz = -5.22 - row * 0.14;
    for (let i = -n; i <= n; i++) {
      studio.solid(cx + i * 38, ry, rz, 38, 24, 0.34, row % 2 === 0 ? 0x4b6394 : 0x374974, 0, 'orb');
    }
  }
  // Thick overhanging navy & gilded eaves beam studded with warm fairy bulbs.
  studio.solid(cx, y - 244, -5.6, 542, 36, 2.85, 0x263454);
  studio.solid(cx, y - 244, -5.5, 530, 22, 2.95, 0xe9a854);
  for (let i = -9; i <= 9; i++) {
    studio.solid(cx + i * 26, y - 242, -4.02, 8, 8, 0.18, 0xffe69e, 0, 'orb');
  }
  // Sculpted 3D Smiling-Sun Gable Medallion!
  studio.solid(cx, y - 274, -4.85, 110, 110, 0.75, 0x263454, 0, 'orb');
  studio.solid(cx, y - 274, -4.55, 96, 96, 0.56, 0xce9048, 0, 'ring');
  studio.solid(cx, y - 274, -4.45, 46, 46, 0.42, 0xffe69e, 0, 'orb');
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    studio.solid(cx + Math.sin(a) * 34, y - 274 + Math.cos(a) * 34, -4.44, 5, 12, 0.18, 0xffe69e, -a);
  }
  for (const s of [-1, 1]) studio.solid(cx + s * 8, y - 277, -4.22, 4, 7, 0.1, 0x263454, 0, 'orb');
  studio.solid(cx, y - 266, -4.22, 12, 4, 0.1, 0x263454);

  // 5) Crisp Ivory Picket Fence flanking both sides of the cottage!
  for (const side of [-1, 1]) {
    const px = cx + side * 204;
    for (let i = 0; i < 9; i++) {
      const fx = px + side * (40 + i * 21);
      studio.solid(fx, y - 32, -4.2, 15, 64, 0.24, 0xfff4dc);
      studio.solid(fx, y - 63, -4.2, 12, 12, 0.24, 0xfff4dc, Math.PI / 4);
    }
    for (const h of [16, 45]) studio.solid(px + side * 121, y - h, -4.35, 189, 9, 0.18, 0xbba8a3);
  }

  // 6) Sculpted 3D Red `SUN` Mailbox on a timber post!
  const mx = x + 15;
  studio.solid(mx, y - 38, -2.55, 14, 76, 0.36, 0x263454);
  studio.solid(mx - 4, y - 82, -2.55, 78, 42, 0.92, 0xa8333c);
  studio.solid(mx - 4, y - 102, -2.55, 78, 30, 0.92, 0xc23e48, 0, 'dome');
  studio.solid(mx - 4, y - 62, -2.52, 82, 10, 0.96, 0x263454);
  // Raised golden mail flag on the right side.
  studio.solid(mx + 22, y - 106, -2.02, 5, 38, 0.12, 0x263454);
  studio.solid(mx + 31, y - 120, -2.02, 18, 12, 0.14, 0xffe69e);
  studio.panel(
    'mailLabel',
    mx - 8,
    y - 82,
    -2.05,
    56,
    26,
    (c) => {
      label(c, 'SUN', 28, 14, 20, ivory);
    },
    2,
  );

  // 7) Sculpted 3D Mahogany Porch Rocking Chair with Golden Cushion & Steaming Mug!
  const rx = x + 240;
  const rz = -3.72;
  // Curved rockers & angled legs.
  studio.solid(rx, y - 8, rz + 0.3, 118, 10, 0.18, 0x263454, -0.05);
  studio.solid(rx, y - 10, rz - 0.3, 118, 10, 0.18, 0x6e362b, -0.05);
  for (const lx of [-34, 28]) {
    for (const lz of [-0.28, 0.28]) {
      studio.solid(rx + lx, y - 28, rz + lz, 10, 38, 0.18, 0x7d3d30);
    }
  }
  // Wooden seat base & plump sun-gold cushion!
  studio.solid(rx - 4, y - 48, rz, 86, 13, 0.88, 0x994c38);
  studio.solid(rx - 6, y - 59, rz, 74, 15, 0.8, 0xf7cf5c, 0, 'orb');
  // Slatted reclining mahogany backrest & crown rail.
  for (const sx of [-18, 0, 18]) {
    studio.solid(rx + 28 + sx * 0.15, y - 88, rz + sx * 0.016, 10, 72, 0.16, 0x994c38, -0.26);
  }
  studio.solid(rx + 40, y - 120, rz, 24, 16, 0.92, 0x7d3d30, -0.2);
  studio.solid(rx + 42, y - 122, rz, 20, 6, 0.94, 0xffe69e, -0.2);
  // Armrests + steaming ivory tea mug!
  for (const lz of [-0.36, 0.36]) {
    studio.solid(rx - 2, y - 74, rz + lz, 82, 9, 0.16, 0xb35c42);
  }
  studio.solid(rx - 30, y - 88, rz + 0.34, 18, 20, 0.36, 0xfff4db, 0, 'cyl');
  studio.solid(rx - 20, y - 88, rz + 0.34, 10, 11, 0.14, 0xfff4db, 0, 'ring');

  // 8) 3D Sunflowers framing the porch cleanly right of PERMANENT TENURE and right of the rocking chair!
  for (const [i, dx] of [-185, -152, -119, 314, 340, 366].entries()) {
    const sx = x + dx;
    const h = 46 + Math.sin(i * 4) * 12;
    studio.solid(sx, y - h / 2, -3.55, 5, h, 0.16, 0x347063, 0, 'cyl');
    for (let j = 0; j < 8; j++) {
      const a = (j * Math.PI) / 4;
      studio.solid(sx + Math.cos(a) * 11, y - h + Math.sin(a) * 11, -3.5, 13, 13, 0.25, 0xffbc35, 0, 'orb');
    }
    studio.solid(sx, y - h, -3.4, 18, 18, 0.26, 0x743a36, 0, 'orb');
  }
  studio.flush();
}
