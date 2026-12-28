import { ellipse, label, line, rect, type Paint } from '../audacity/studio';

const sand = '#d8ae74',
  sandLight = '#efd098',
  sandDark = '#996d3f',
  lapis = '#244d8a',
  lapisDark = '#17315c',
  goldInk = '#f8c84c',
  goldBright = '#fff2a6',
  carve = '#5e3c24';

function panelFrame(c: Paint, glow: number) {
  rect(c, sand, 0, 0, 100, 100);
  // Subtle sandstone masonry lines
  c.strokeStyle = 'rgba(94,60,36,0.22)';
  c.lineWidth = 1;
  for (const y of [25, 50, 75]) line(c, 'rgba(94,60,36,0.22)', 0.9, 4, y, 96, y);
  // Lapis & gold ancient border
  rect(c, lapis, 2, 2, 96, 6);
  rect(c, lapis, 2, 92, 96, 6);
  rect(c, lapis, 2, 2, 5, 96);
  rect(c, lapis, 93, 2, 5, 96);
  const rim = glow > 0.4 ? goldBright : goldInk;
  for (let i = 0; i < 9; i++) {
    rect(c, rim, 9 + i * 10, 4, 4, 2);
    rect(c, rim, 9 + i * 10, 94, 4, 2);
  }
  if (glow > 0.05) {
    c.fillStyle = `rgba(255, 224, 118, ${(0.22 * glow).toFixed(3)})`;
    c.fillRect(7, 8, 86, 84);
  }
}

function carvedBuilder(c: Paint, x: number, y: number, col: string, reachUp = false) {
  ellipse(c, col, x, y - 13, 3.8, 3.8);
  // Tunic silhouette
  c.fillStyle = col;
  c.beginPath();
  c.moveTo(x - 4, y - 8);
  c.lineTo(x + 4, y - 8);
  c.lineTo(x + 6, y + 6);
  c.lineTo(x - 6, y + 6);
  c.closePath();
  c.fill();
  line(c, col, 2.2, x - 3, y + 6, x - 4, y + 13);
  line(c, col, 2.2, x + 3, y + 6, x + 4, y + 13);
  if (reachUp) {
    line(c, col, 2.1, x - 3, y - 6, x - 9, y - 14);
    line(c, col, 2.1, x + 3, y - 6, x + 10, y - 15);
  } else {
    line(c, col, 2.1, x - 3, y - 6, x - 8, y - 1);
    line(c, col, 2.1, x + 3, y - 6, x + 9, y - 3);
  }
}

function windCurlGlyph(c: Paint, x: number, y: number, s: number, col: string) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  c.strokeStyle = col;
  c.lineWidth = 3.2;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(-16, 4);
  c.bezierCurveTo(2, 6, 15, -10, 6, -12);
  c.quadraticCurveTo(-2, -13, 1, -5);
  c.quadraticCurveTo(4, 1, 13, 0);
  c.stroke();
  line(c, col, 2.4, -10, 10, 8, 10);
  c.restore();
}

function miniLadder(c: Paint, x: number, y: number, h: number, col: string) {
  line(c, col, 2, x - 4, y, x - 3, y - h);
  line(c, col, 2, x + 4, y, x + 5, y - h);
  for (let i = 1; i <= 5; i++) {
    const ry = y - (h * i) / 6;
    line(c, col, 1.5, x - 3.6, ry, x + 4.4, ry);
  }
}

/**
 * Shared 3-panel Ancient Builders' Mural (used identically in 005A and Mt. Mirage's temple wall!).
 * panel 0: Observing the Sun + Wind Guardian curl + Heaven HR star
 * panel 1: Aligning bronze mirrors + colossal hourglass + 6 power rings + wooden ladder glyph
 * panel 2: Golden beam activating the celestial staircase + supervising royal marmot
 */
export function paintMuralPanel(c: Paint, panel: 0 | 1 | 2, glow = 0.7) {
  panelFrame(c, glow);
  const accent = glow > 0.35 ? '#fff0a0' : goldInk;
  const lineCol = glow > 0.5 ? '#502e18' : carve;
  const cyanCol = glow > 0.35 ? '#7cf7ff' : '#35a6b8';

  if (panel === 0) {
    // Panel 1: Builders observing the Sun arc across sky + protective wind curl + HR star emblem
    c.strokeStyle = accent;
    c.lineWidth = 1.6;
    c.setLineDash([3, 3]);
    c.beginPath();
    c.arc(50, 74, 44, Math.PI * 1.15, Math.PI * 1.85);
    c.stroke();
    c.setLineDash([]);
    // Sun disc + rays
    ellipse(c, accent, 52, 27, 10, 10);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      line(c, accent, 1.8, 52 + Math.cos(a) * 12, 27 + Math.sin(a) * 12, 52 + Math.cos(a) * 16, 27 + Math.sin(a) * 16);
    }
    // Tiny Heaven HR four-point crest above the Sun
    label(c, '✦', 82, 19, 12, lapis);
    // Stepped desert horizon
    rect(c, sandDark, 7, 79, 86, 13);
    // Two observing builders + protective invisible wind guardian curl beside the mortal
    carvedBuilder(c, 26, 66, lineCol, true);
    carvedBuilder(c, 68, 66, lineCol, true);
    windCurlGlyph(c, 45, 58, 0.85, cyanCol);
    // Astrolabe sightlines
    line(c, lapis, 1.4, 28, 54, 48, 34);
    line(c, lapis, 1.4, 66, 54, 56, 34);
  } else if (panel === 1) {
    // Panel 2: Colossal hourglass + tilting bronze mirrors + 6 divine power medallions + hidden ladder glyph!
    rect(c, sandDark, 7, 81, 86, 11);
    // Colossal central hourglass
    rect(c, lapis, 36, 25, 28, 4);
    rect(c, lapis, 36, 77, 28, 4);
    c.strokeStyle = accent;
    c.lineWidth = 2.4;
    c.beginPath();
    c.moveTo(39, 29);
    c.lineTo(61, 29);
    c.lineTo(50, 53);
    c.lineTo(61, 77);
    c.lineTo(39, 77);
    c.lineTo(50, 53);
    c.closePath();
    c.stroke();
    ellipse(c, cyanCol, 50, 53, 3.2, 3.2);
    // Two giant bronze mirrors reflecting diagonal golden beams
    line(c, accent, 3.2, 16, 48, 28, 36);
    line(c, accent, 2.2, 22, 42, 48, 22);
    line(c, accent, 2.2, 52, 22, 78, 40);
    line(c, accent, 3.2, 72, 36, 84, 48);
    carvedBuilder(c, 22, 68, lineCol, false);
    // Six tiny divine power circles along the top frieze!
    const pCols = ['#8de7ff', '#9ee04d', '#d2d9ea', '#ffffff', '#ffd84d', '#52f0ff'];
    pCols.forEach((col, i) => {
      ellipse(c, lapisDark, 15 + i * 14, 15, 5, 5);
      ellipse(c, col, 15 + i * 14, 15, 2.8, 2.8);
    });
    // Recurring wooden ladder carved cleanly in the right alcove!
    miniLadder(c, 81, 79, 26, lineCol);
  } else {
    // Panel 3: Golden sunbeam activates soaring staircase into the clouds + royal marmot supervising!
    // Golden beam from top-left striking crystal pedestal
    line(c, accent, 3.5, 11, 13, 30, 74);
    ellipse(c, cyanCol, 30, 74, 5.5, 5.5);
    // Soaring golden stepped staircase rising into carved clouds
    for (let i = 0; i < 8; i++) {
      const sx = 30 + i * 6.5;
      const sy = 77 - i * 6.8;
      rect(c, accent, sx, sy, 9, 4.5);
      rect(c, lapis, sx, sy + 4.5, 9, 2);
    }
    // Tiny climbing mortal on mid-stairs
    carvedBuilder(c, 53, 52, lineCol, true);
    // Carved clouds & tiny doorway at upper right
    ellipse(c, sandLight, 79, 25, 13, 6);
    ellipse(c, sandLight, 86, 28, 9, 5);
    rect(c, lapisDark, 79, 13, 9, 13);
    rect(c, accent, 80.5, 14.5, 6, 10);
    label(c, '✦', 83.5, 19.5, 5.5, lapisDark);
    // Supervising tiny pharaoh marmot holding clipboard on lower-right pedestal!
    rect(c, sandDark, 71, 80, 20, 12);
    ellipse(c, lineCol, 80, 72, 6, 8);
    ellipse(c, lineCol, 80, 62, 5, 4.5);
    rect(c, accent, 75, 57, 10, 3);
    rect(c, sandLight, 85, 68, 5, 7);
  }
}

/** Shared power medallion canvas art matching ALL_POWERS order: gust, earth, boulder, nimbus, tether, chrono. */
export function paintPowerMedallion(c: Paint, index: number, bright = true) {
  const colors = ['#8de7ff', '#9ee04d', '#d2d9ea', '#ffffff', '#ffd84d', '#52f0ff'];
  const col = colors[index] ?? '#ffd84d';
  c.save();
  c.beginPath();
  c.arc(50, 50, 48, 0, Math.PI * 2);
  c.clip();
  rect(c, '#172b52', 0, 0, 100, 100);
  c.strokeStyle = bright ? '#ffe680' : '#c6933c';
  c.lineWidth = 6;
  c.beginPath();
  c.arc(50, 50, 44, 0, Math.PI * 2);
  c.stroke();
  c.strokeStyle = col;
  c.lineWidth = 3;
  c.beginPath();
  c.arc(50, 50, 36, 0, Math.PI * 2);
  c.stroke();

  if (index === 0) {
    // Gust — curling wind
    windCurlGlyph(c, 50, 52, 1.55, col);
  } else if (index === 1) {
    // Earth — rising stone pillar with turf cap
    rect(c, '#c4834b', 37, 40, 26, 36, 3);
    rect(c, col, 34, 32, 32, 11, 4);
    line(c, '#ffe680', 3, 50, 20, 50, 28);
    line(c, '#ffe680', 3, 44, 24, 50, 18, 56, 24);
  } else if (index === 2) {
    // Boulder — falling celestial rock with halo
    ellipse(c, col, 50, 56, 19, 17);
    ellipse(c, '#8d96b0', 44, 60, 8, 6);
    c.strokeStyle = '#ffd84d';
    c.lineWidth = 3.5;
    c.beginPath();
    c.ellipse(50, 31, 16, 5, 0, 0, Math.PI * 2);
    c.stroke();
  } else if (index === 3) {
    // Nimbus — fluffy cloud cushion
    ellipse(c, col, 36, 55, 13, 11);
    ellipse(c, col, 64, 55, 13, 11);
    ellipse(c, col, 50, 47, 17, 14);
    rect(c, col, 34, 54, 32, 12);
    line(c, '#8de7ff', 3, 35, 72, 50, 67, 65, 72);
  } else if (index === 4) {
    // Tether — glowing golden halo + swing rope
    c.strokeStyle = col;
    c.lineWidth = 5;
    c.beginPath();
    c.ellipse(50, 34, 18, 7, 0, 0, Math.PI * 2);
    c.stroke();
    line(c, '#fff6d0', 3.5, 50, 41, 50, 68, 62, 62);
    ellipse(c, col, 50, 69, 5, 5);
  } else {
    // Chrono — cyan clockwork hourglass dome
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(35, 31);
    c.lineTo(65, 31);
    c.lineTo(50, 50);
    c.closePath();
    c.fill();
    c.beginPath();
    c.moveTo(35, 69);
    c.lineTo(65, 69);
    c.lineTo(50, 50);
    c.closePath();
    c.fill();
    rect(c, '#ffe680', 32, 27, 36, 4);
    rect(c, '#ffe680', 32, 69, 36, 4);
  }
  c.restore();
}

/** Discovery 005-d1: Ancient mortal sheltered by a glowing protective curl of wind. */
export function paintWindGuardianAlcove(c: Paint) {
  panelFrame(c, 0.85);
  rect(c, lapisDark, 10, 12, 80, 76);
  // Subtle golden rays behind mortal
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI * 0.85 + (i * Math.PI * 0.7) / 6;
    line(c, 'rgba(255,216,77,0.38)', 1.6, 50, 70, 50 + Math.cos(a) * 38, 70 + Math.sin(a) * 38);
  }
  // Ancient mortal bowing gently with hand raised
  carvedBuilder(c, 34, 67, goldBright, true);
  // Protective giant glowing cyan-gold wind curl curving over them
  windCurlGlyph(c, 61, 44, 1.55, '#7cf7ff');
  label(c, '✦', 50, 22, 11, goldBright);
}

/** Mt. Mirage Prop E: Royal ancient pharaoh marmot holding a modern clipboard. */
export function paintRoyalMarmot(c: Paint) {
  panelFrame(c, 0.55);
  rect(c, lapisDark, 11, 12, 78, 76);
  // Striped pharaoh nemes headdress
  c.fillStyle = '#f8c84c';
  c.beginPath();
  c.moveTo(24, 66);
  c.lineTo(31, 24);
  c.lineTo(69, 24);
  c.lineTo(76, 66);
  c.closePath();
  c.fill();
  for (let y = 30; y <= 60; y += 8) rect(c, lapis, 27, y, 46, 3);
  // Chubby marmot ears, head & ceremonial pharaoh beard
  ellipse(c, '#b97b46', 35, 30, 6, 6);
  ellipse(c, '#b97b46', 65, 30, 6, 6);
  ellipse(c, '#c4864f', 50, 44, 16, 15);
  ellipse(c, '#f0ce93', 50, 49, 10, 8);
  // Deadpan wide eyes & snout
  ellipse(c, '#1d1e30', 43, 41, 2.4, 2.8);
  ellipse(c, '#1d1e30', 57, 41, 2.4, 2.8);
  ellipse(c, '#5e3c24', 50, 47, 3.2, 2.1);
  // Braided royal golden beard
  rect(c, goldInk, 47, 56, 6, 12, 2);
  // Royal torso & unmistakably modern office clipboard!
  ellipse(c, '#b97b46', 50, 74, 19, 13);
  rect(c, '#d7a15e', 60, 56, 19, 25, 2);
  rect(c, '#fff6df', 62.5, 60, 14, 18);
  rect(c, '#95a0b0', 65.5, 54, 8, 5, 1);
  for (let i = 0; i < 4; i++) line(c, '#5e3c24', 1.2, 65, 64 + i * 3.5, 74, 64 + i * 3.5);
}

/** Mt. Mirage Prop D: Carved hieroglyphic wooden ladder climbing into clouds. */
export function paintLadderGlyph(c: Paint) {
  panelFrame(c, 0.35);
  ellipse(c, sandLight, 50, 22, 24, 9);
  ellipse(c, sandLight, 36, 25, 14, 7);
  ellipse(c, sandLight, 65, 25, 14, 7);
  // Distinct tall wooden ladder ascending right into the carved clouds
  line(c, carve, 3.4, 41, 86, 46, 20);
  line(c, carve, 3.4, 57, 86, 62, 20);
  for (let i = 0; i < 8; i++) {
    const y = 80 - i * 8;
    const dx = i * 0.6;
    line(c, goldInk, 2.4, 41 + dx, y, 57 + dx, y);
  }
  carvedBuilder(c, 31, 70, lapisDark, true);
  label(c, '?', 23, 52, 12, lapis);
}

/** Mt. Mirage Prop C: Enormous ancient circular Heaven HR golden crest. */
export function paintHeavenSeal(c: Paint) {
  c.save();
  c.beginPath();
  c.arc(50, 50, 48, 0, Math.PI * 2);
  c.clip();
  rect(c, '#213561', 0, 0, 100, 100);
  c.strokeStyle = goldInk;
  c.lineWidth = 5;
  c.beginPath();
  c.arc(50, 50, 45, 0, Math.PI * 2);
  c.stroke();
  c.strokeStyle = goldBright;
  c.lineWidth = 2;
  c.beginPath();
  c.arc(50, 50, 36, 0, Math.PI * 2);
  c.stroke();
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    line(c, goldInk, 2, 50 + Math.cos(a) * 36, 50 + Math.sin(a) * 36, 50 + Math.cos(a) * 43, 50 + Math.sin(a) * 43);
  }
  // Winged star crest
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      line(c, goldBright, 3.2 - i * 0.6, 50 + s * 10, 46 + i * 5, 50 + s * (30 - i * 4), 40 + i * 6);
    }
  }
  label(c, '✦', 50, 47, 24, goldBright);
  label(c, 'HEAVEN HR', 50, 70, 9.5, goldBright);
  label(c, 'EST. ALWAYS', 50, 81, 6.2, '#9ddcff');
  c.restore();
}

/** Mt. Mirage Background Event B: Hieroglyphs that actually spell Heaven HR office directional signage! */
export function paintOfficeHieroglyphs(c: Paint, revealed: boolean) {
  rect(c, revealed ? '#f4e6c4' : sand, 0, 0, 100, 100);
  rect(c, revealed ? '#1f4e5f' : lapis, 3, 3, 94, 16);
  label(c, revealed ? 'SOLAR RELATIONS →' : '☀   ≋   ☥   →', 50, 11.5, revealed ? 9 : 11, '#fff3cf');
  if (revealed) {
    rect(c, '#c43b3b', 8, 25, 84, 15, 2);
    label(c, 'AUTHORIZED PERSONNEL ONLY', 50, 33, 6.1, '#fff6df');
    rect(c, '#244d8a', 8, 46, 39, 20, 2);
    label(c, 'EXIT  →', 27.5, 56, 8.2, '#fff6df');
    rect(c, '#244d8a', 53, 46, 39, 20, 2);
    label(c, 'TAKE #', 72.5, 56, 8.2, '#ffd84d');
    label(c, 'RESTROOMS · FLOOR ∞', 50, 79, 6.6, '#3b2d35');
    label(c, 'HEAVEN HR FACILITIES', 50, 90, 5.8, '#6e5c4d');
  } else {
    // Ancient-looking carved glyphs mimicking the exact layout above
    for (let row = 0; row < 3; row++) {
      const y = 33 + row * 21;
      line(c, carve, 2, 12, y - 6, 88, y - 6);
      ellipse(c, goldInk, 22, y + 3, 6, 6);
      rect(c, lapis, 37, y - 2, 14, 10);
      windCurlGlyph(c, 68, y + 3, 0.55, carve);
    }
    label(c, '☥  ✦  ☀  ✦  ☥', 50, 91, 9, carve);
  }
}
