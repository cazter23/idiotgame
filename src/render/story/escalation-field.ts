import type { Group, Object3D } from 'three';
import type { Sim } from '../../sim/sim';
import { toX, toY } from '../coords';
import { Kit, group, ink, cream, gold, teal, red, ease, pulse } from './kit';
import { moon } from './ridge';
import { makeCourier } from './visitors';
import {
  paintHeavenSeal,
  paintLadderGlyph,
  paintMuralPanel,
  paintOfficeHieroglyphs,
  paintPowerMedallion,
  paintRoyalMarmot,
  paintWindGuardianAlcove,
} from './ancient-mural';
import { label, line, rect, type Paint } from '../audacity/studio';

const bamboo = 0xd6b06c,
  bambooDark = 0x8d5f2e,
  thatch = 0xc98b44,
  basalt = 0x42384c,
  rust = 0x964a38,
  hibiscus = 0xf2576b,
  sandstone = 0xd6a262,
  lapis = 0x244d8a,
  lapisDark = 0x162e59,
  goldBright = 0xffe478;

function paintStoneReview(c: Paint) {
  rect(c, '#3d3345', 0, 0, 100, 100);
  rect(c, '#52455c', 4, 4, 92, 92, 4);
  rect(c, '#2d2536', 8, 8, 84, 18, 2);
  label(c, 'TIKI SPA GUEST BOOK', 50, 17, 6.8, '#ffd84d');
  label(c, '★ ★ ★ ★ ★', 50, 35, 11.5, '#ffd84d');
  label(c, '5/5 VERY WARM', 50, 52, 9.6, '#fff4cf');
  label(c, 'BOOTS GONE.', 50, 65, 9.6, '#ffad66');
  line(c, '#7a6882', 1.2, 14, 75, 86, 75);
  label(c, 'OPEN FOREVER · VERIFIED', 50, 85, 5.8, '#8be6dc');
}

function paintRejectedTablet(c: Paint) {
  rect(c, '#d6a468', 0, 0, 100, 100);
  rect(c, '#244d8a', 4, 4, 92, 14);
  label(c, 'CELESTIAL TRANSIT FORM', 50, 11, 6.5, '#fff3cf');
  // Carved stairs & little ancient builders on the stone
  for (let i = 0; i < 4; i++) rect(c, '#8c5d32', 16 + i * 10, 46 - i * 6, 12, 4);
  line(c, '#6b4528', 1.6, 14, 58, 86, 58);
  line(c, '#6b4528', 1.4, 14, 66, 72, 66);
  // Crack across corner
  line(c, '#4b3120', 2.2, 74, 4, 66, 28, 78, 44, 68, 62);
  // Modern-looking administrative rejection stamp across an ancient tablet!
  c.save();
  c.translate(50, 68);
  c.rotate(-0.18);
  rect(c, '#a83630', -43, -15, 86, 30, 3);
  rect(c, '#fff3d6', -39, -11, 78, 22, 2);
  label(c, 'APPLICATION', 0, -3.5, 8.8, '#a83630');
  label(c, 'INCOMPLETE', 0, 6.5, 9.2, '#a83630');
  c.restore();
}

export function escalationField(sim: Sim, parent: Group) {
  const k = new Kit(),
    landmarks: Record<string, Object3D> = {},
    groups: [number, Group][] = [];

  function place(x: number, z = -4.6, yOverride?: number) {
    const groundY = yOverride ?? sim.terrain.heightAt(x);
    const g = group(parent, toX(x), toY(groundY), z);
    groups.push([x, g]);
    return g;
  }

  let animate: (x: number, t: number, r: boolean) => void;

  if (sim.level.id === 'mt-sizzle') {
    // ---- A. TIKI SPA RECEPTION DESK (x = 3420) + BACKGROUND EVENT A: BUSINESS AS USUAL ----
    const desk = place(3420, -4.85);
    // Bamboo counter & corner posts
    k.box(desk, bamboo, 0, 0.58, 0, 3.25, 1.15, 1.35, 0.08);
    for (let i = -3; i <= 3; i++) k.drum(desk, i % 2 ? bambooDark : bamboo, i * 0.44, 0.58, 0.68, 0.17, 1.14);
    for (const s of [-1, 1]) k.drum(desk, bambooDark, s * 1.48, 1.65, -0.35, 0.2, 3.3);
    // Sloped thatched roof with one scorched corner!
    const roof = group(desk, 0, 3.15, 0);
    k.prop(roof, thatch, 0, 0.42, 0, 4.4, 1.15, 2.5, 'cone');
    k.oval(roof, 0x3b2c32, 1.35, 0.08, 0.55, 0.95, 0.52, 0.72);
    // Welcome banner
    k.box(desk, 0x0b4c5b, 0, 2.68, 0.85, 2.75, 0.56, 0.12);
    k.text(desk, 'TIKI SPA  ·  WELCOME!', 0, 2.7, 0.93, 2.5, 0.28, '#ffd84d');
    // Brass reception bell, open guest ledger & folded towel stack on counter
    k.drum(desk, ink, -0.82, 1.19, 0.32, 0.34, 0.06);
    k.oval(desk, gold, -0.82, 1.26, 0.32, 0.3, 0.2, 0.3);
    k.box(desk, 0x6f3328, 0.08, 1.21, 0.25, 0.96, 0.09, 0.62);
    k.box(desk, cream, 0.08, 1.26, 0.25, 0.88, 0.04, 0.54);
    k.text(desk, 'GUESTS: 1', 0.08, 1.29, 0.25, 0.72, 0.16, '#3b242c').rotation.x = -Math.PI / 2;
    for (let i = 0; i < 3; i++) k.box(desk, i === 2 ? 0x453238 : cream, 1.05, 1.22 + i * 0.13, 0.15, 0.62, 0.12, 0.45);
    // Scorched hibiscus decorations
    k.oval(desk, hibiscus, -1.35, 2.42, 0.88, 0.34, 0.34, 0.12);
    k.oval(desk, 0x3e2d34, 1.35, 2.42, 0.88, 0.34, 0.34, 0.12);

    // Background Event A: Resort employee covers EVACUATE sign with "50% OFF · LIMITED TIME ONLY"!
    const clerk = group(desk, 0.12, 1.48, -0.15);
    k.oval(clerk, teal, 0, 0, 0, 0.62, 0.82, 0.48);
    k.oval(clerk, 0xf2ba8e, 0, 0.56, 0.02, 0.58);
    k.box(clerk, hibiscus, 0, 0.82, 0.16, 0.62, 0.12, 0.38);
    for (const s of [-1, 1]) {
      k.oval(clerk, cream, s * 0.38, 0.06, -0.15, 0.58, 0.28, 0.18).rotation.z = s * 0.55;
      k.oval(clerk, ink, s * 0.11, 0.58, 0.28, 0.07, 0.1, 0.05);
    }
    const signBoard = group(desk, -2.28, 0.15, 0.25);
    k.box(signBoard, bambooDark, 0, 1.0, 0, 0.16, 2.1, 0.16);
    k.box(signBoard, 0x8f2e2b, 0, 1.72, 0.09, 1.72, 1.08, 0.1);
    k.text(signBoard, 'EVACUATE', 0, 1.9, 0.16, 1.5, 0.32, '#fff4cf');
    k.text(signBoard, 'VOLCANO ACTIVE', 0, 1.48, 0.16, 1.45, 0.2, '#ffd84d');
    const discountCover = group(signBoard, 0, 2.24, 0.19);
    k.box(discountCover, 0x16808a, 0, -0.52, 0, 1.82, 1.12, 0.08);
    k.box(discountCover, gold, 0, -0.52, -0.02, 1.9, 1.2, 0.05);
    k.text(discountCover, '50% OFF', 0, -0.32, 0.06, 1.56, 0.42, '#ffe86b');
    k.text(discountCover, 'LIMITED TIME ONLY', 0, -0.78, 0.06, 1.62, 0.2, '#fff6df');

    // ---- B. GIANT RESORT THERMOMETER (x = 3600) ----
    const thermo = place(3600, -4.5);
    k.box(thermo, cream, 0, 1.72, 0, 1.15, 3.55, 0.22, 0.08);
    k.box(thermo, 0x0b4c5b, 0, 1.72, -0.04, 1.28, 3.68, 0.16, 0.08);
    k.text(thermo, 'SPA TEMP', 0, 3.16, 0.13, 0.98, 0.22, '#0b4c5b');
    // Temperature ticks along right side
    for (let i = 0; i < 7; i++) k.box(thermo, ink, 0.34, 0.8 + i * 0.32, 0.13, 0.28, 0.05, 0.04);
    // Glass tube & crimson mercury bulb
    k.oval(thermo, 0xd84440, 0, 0.56, 0.16, 0.62);
    k.drum(thermo, 0xd84440, 0, 2.02, 0.15, 0.24, 2.8);
    // Shattered top cap & mercury column dramatically bent/broken sideways past maximum!
    k.wire(thermo, 0xd84440, 0.11, [0, 3.35, 0.15], [0.08, 3.85, 0.15], [0.65, 3.92, 0.15], [1.18, 3.48, 0.15]);
    k.oval(thermo, 0xff8a3c, 1.18, 3.45, 0.15, 0.26);
    const thermoSteam = Array.from({ length: 4 }, (_, i) => k.oval(thermo, cream, 1.18, 3.7 + i * 0.3, 0.15, 0.24));

    // ---- D. STONE GUEST REVIEWS — DISCOVERY 004-d1 (x = 4585, clear of SPA CRANE sign at 4780!) ----
    const reviews = place(4585, -4.05);
    k.box(reviews, basalt, 0, 1.38, 0, 2.48, 2.75, 0.45, 0.12);
    k.box(reviews, 0x5c4f66, 0, 2.72, 0, 2.72, 0.24, 0.56, 0.06);
    landmarks['004-d1'] = k.print(reviews, 'sizzle-reviews', 0, 1.46, 0.25, 2.22, 2.22, paintStoneReview);
    k.oval(reviews, hibiscus, -1.12, 2.68, 0.28, 0.34, 0.34, 0.12);
    k.oval(reviews, gold, 1.12, 2.68, 0.28, 0.34, 0.34, 0.12);

    // ---- BACKGROUND EVENT B: CLASSIFIED DELIVERY (x = 5060) ----
    const delivery = place(5060, -4.4);
    k.oval(delivery, basalt, 0, 0.45, -0.25, 2.1, 1.3, 1.2);
    // Gleaming celestial brass pneumatic tube emerging right out of the volcano rock!
    k.wire(delivery, 0xb86740, 0.18, [-0.95, 0.2, -0.35], [-0.95, 2.25, -0.15], [-0.55, 2.65, 0.1], [-0.15, 2.15, 0.22]);
    k.drum(delivery, gold, -0.15, 2.02, 0.22, 0.44, 0.16);
    const capsule = group(delivery, -0.15, 1.65, 0.22);
    k.oval(capsule, red, 0, 0, 0, 0.26, 0.48, 0.26);
    k.drum(capsule, cream, 0, 0, 0, 0.28, 0.22);
    const courier = makeCourier(k, { lanyard: true, mail: true });
    delivery.add(courier.root);
    courier.root.position.set(0.32, 0.12, 0.26);
    courier.root.scale.setScalar(1.18);

    // ---- C. THE HALF-MELTED LADDER (x = 6560) ----
    const melted = place(6560, -5.35);
    k.oval(melted, basalt, 0.5, 1.4, -0.5, 2.4, 3.1, 1.5);
    const lad = group(melted, -0.25, 0.1, 0.25);
    lad.rotation.z = -0.2;
    // Upper intact wooden rails & rungs (matching recurring ladder proportions!)
    for (const s of [-1, 1]) {
      k.box(lad, 0xa4653c, 0.39 * s, 2.85, 0, 0.114, 3.4, 0.14);
      // Lower charred, comically melted/sagging rail ends!
      k.wire(lad, 0x3b2824, 0.068, [0.39 * s, 1.22, 0], [0.46 * s, 0.65, 0.06], [0.64 * s, 0.14, 0.14]);
      k.oval(lad, 0xd46224, 0.64 * s, 0.12, 0.14, 0.13);
    }
    for (let i = 2; i < 10; i++) k.box(lad, 0xdb9a58, 0, 0.45 + i * 0.39, 0.034, 0.84, 0.093, 0.12);
    // Bottom two rungs sagging & charred!
    for (let i = 0; i < 2; i++) {
      const y = 0.42 + i * 0.39;
      k.wire(lad, i === 0 ? 0x362422 : 0x5c3728, 0.048, [-0.4, y, 0.03], [0, y - 0.18 + i * 0.06, 0.08], [0.4, y, 0.03]);
    }

    // ---- E. EMERGENCY GEOTHERMAL VALVE — DISCOVERY 004-d2 (x = 9260) ----
    const valve = place(9260, -3.95);
    k.drum(valve, 0x5d4c54, 0, 0.72, -0.15, 0.82, 1.55);
    k.drum(valve, 0x735e66, 0, 1.48, 0.15, 0.78, 0.92).rotation.x = Math.PI / 2;
    k.drum(valve, gold, 0, 1.48, 0.42, 0.92, 0.12).rotation.x = Math.PI / 2;
    // Giant rusted valve wheel (muted rusty bronze/terracotta, distinct from gameplay danger red!)
    const wheel = group(valve, 0, 1.48, 0.68);
    landmarks['004-d2'] = k.ring(wheel, rust, 0, 0, 0, 0.68, 0.11);
    for (let i = 0; i < 4; i++) {
      const sp = k.box(wheel, rust, 0, 0, 0, 1.32, 0.1, 0.1);
      sp.rotation.z = (i * Math.PI) / 4;
    }
    k.oval(wheel, gold, 0, 0, 0.06, 0.28);
    // Heavenly maintenance branding plate & overdue inspection tag!
    k.box(valve, teal, 1.25, 1.65, 0.12, 1.58, 0.98, 0.12);
    k.box(valve, gold, 1.25, 1.65, 0.08, 1.68, 1.08, 0.08);
    k.text(valve, 'HEAVEN HR', 1.25, 1.94, 0.2, 1.35, 0.21, '#ffd84d');
    k.text(valve, 'GEOTHERMAL', 1.25, 1.68, 0.2, 1.38, 0.18, '#fff6df');
    k.text(valve, 'DUE: 2019', 1.25, 1.38, 0.2, 1.25, 0.21, '#ffb870');
    const valveSteam = Array.from({ length: 5 }, (_, i) => k.oval(valve, 0xf2f8f8, 0, 2.0 + i * 0.28, 0.3, 0.24));

    // ---- F. COMPLIMENTARY TOWEL RACK (x = 12120) ----
    const towels = place(12120, -4.1);
    for (const s of [-1, 1]) k.drum(towels, bambooDark, s * 0.85, 1.02, 0, 0.14, 2.08);
    k.box(towels, 0x0b4c5b, 0, 2.15, 0.05, 2.15, 0.44, 0.1);
    k.text(towels, 'FREE TOWELS', 0, 2.16, 0.12, 1.85, 0.24, '#ffd84d');
    // Four progressively scorched neatly folded towels (top pristine -> bottom charcoal!)
    const towelCols = [0x35252b, 0x5c3c34, 0xd89f68, cream];
    for (let i = 0; i < 4; i++) {
      const y = 0.45 + i * 0.4;
      k.drum(towels, bamboo, 0, y, 0, 0.08, 1.72).rotation.z = Math.PI / 2;
      k.box(towels, towelCols[i], -0.25 + (i % 2) * 0.38, y + 0.05, 0.06, 0.72, 0.24, 0.34, 0.05);
      if (i === 3) k.oval(towels, hibiscus, 0.18, y + 0.16, 0.25, 0.22, 0.22, 0.08);
    }

    animate = (x, t, r) => {
      // Event A: Clerk flips down 50% OFF over EVACUATE as Gary approaches reception!
      const swap = r ? 0.88 : ease(x, 3160, 3410);
      clerk.position.x = 0.12 + 1.15 * pulse(x, 3080, 3260, 3440, 3580);
      discountCover.rotation.x = -1.65 * (1 - swap);
      discountCover.rotation.z = r ? -0.14 : -0.05 * swap;
      // Thermometer steam wisps
      thermoSteam.forEach((p, i) => {
        const u = ((t * 0.75 + i * 0.25) % 1);
        p.visible = !r;
        p.position.set(1.18 + Math.sin(t * 3 + i) * 0.12, 3.6 + u * 1.1, 0.15);
        p.scale.setScalar(0.18 + 0.2 * Math.sin(u * Math.PI));
      });
      // Event B: Pneumatic mail drop -> marmot checks surroundings, stares deadpan, hides envelope!
      const drop = r ? 1 : ease(x, 4800, 4940);
      const pop = r ? 1 : pulse(x, 4840, 4930, 5200, 5300);
      capsule.position.y = 2.02 - 1.28 * drop;
      capsule.visible = drop > 0.02 && pop > 0.15;
      courier.root.visible = pop > 0.08;
      courier.root.position.y = -0.78 + 0.92 * pop;
      if (delivery.visible) {
        const phase = x < 4980 ? 'check' : x < 5090 ? 'camera' : 'hide';
        courier.act(phase, (x - 4860) / 110, r);
      }
      // Geothermal valve gentle vibration & white steam
      wheel.rotation.z = r ? 0.2 : 0.08 * Math.sin(t * 7);
      valveSteam.forEach((p, i) => {
        const u = ((t * 0.9 + i * 0.2) % 1);
        p.visible = !r;
        p.position.set(-0.2 + u * 0.45, 1.9 + u * 1.25, 0.3);
        p.scale.setScalar(0.22 * Math.sin(u * Math.PI));
      });
    };
  } else {
    // =========================================================================
    // MT. MIRAGE ENVIRONMENTAL STORYTELLING (Section 5.5)
    // =========================================================================

    // ---- A. CARVED TEMPLE MURAL WALL (x = 4180) + BACKGROUND EVENT A: THE MURAL AWAKENS ----
    const muralWall = place(4180, -5.15);
    k.box(muralWall, sandstone, 0, 2.3, -0.35, 8.8, 4.6, 0.55, 0.08);
    k.box(muralWall, lapis, 0, 4.55, -0.1, 9.0, 0.36, 0.65);
    k.box(muralWall, gold, 0, 4.3, -0.05, 9.0, 0.12, 0.68);
    const panels = ([0, 1, 2] as const).map((idx) => {
      const px = (idx - 1) * 2.68;
      const box = group(muralWall, px, 2.25, 0.02);
      k.box(box, lapisDark, 0, 0, -0.04, 2.42, 2.42, 0.1);
      k.print(box, `field-mural-dim-${idx}`, 0, 0, 0.03, 2.28, 2.28, (c) => paintMuralPanel(c, idx, 0.12));
      const lit = k.print(box, `field-mural-lit-${idx}`, 0, 0, 0.05, 2.28, 2.28, (c) => paintMuralPanel(c, idx, 1.0));
      const rim = k.box(box, goldBright, 0, 0, 0.01, 2.48, 2.48, 0.04);
      rim.material.emissive.setHex(0xd4961a);
      return { lit, rim };
    });
    const muralMotes = Array.from({ length: 12 }, (_, i) => k.oval(muralWall, goldBright, (i - 6) * 0.65, 1.4, 0.24, 0.1));

    // ---- F. WIND GUARDIAN MURAL — DISCOVERY 005-d1 (x = 4280) ----
    const windAlcove = place(4280, -4.25);
    k.box(windAlcove, sandstone, 0, 1.65, -0.12, 2.45, 3.25, 0.35, 0.08);
    k.box(windAlcove, gold, 0, 3.22, -0.05, 2.68, 0.24, 0.44);
    landmarks['005-d1'] = k.print(windAlcove, 'wind-guardian-mural', 0, 1.72, 0.1, 2.08, 2.08, paintWindGuardianAlcove);

    // ---- B. SIX DIVINE POWER CARVINGS (x = 5980, above Pendulum Hall sand moat!) ----
    const moatY = Math.min(sim.terrain.heightAt(5980), 4575);
    const powerWall = place(5980, -4.95, moatY);
    k.box(powerWall, sandstone, 0, 2.75, -0.25, 7.6, 2.25, 0.48, 0.08);
    k.box(powerWall, lapis, 0, 3.85, -0.1, 7.8, 0.28, 0.56);
    k.box(powerWall, gold, 0, 1.65, -0.1, 7.8, 0.2, 0.56);
    const medallions = Array.from({ length: 6 }, (_, idx) => {
      const m = group(powerWall, (idx - 2.5) * 1.18, 2.75, 0.06);
      const ring = k.ring(m, gold, 0, 0, 0, 0.48, 0.055);
      ring.material.emissive.setHex(0xb88116);
      k.print(m, `field-power-${idx}`, 0, 0, 0.03, 0.86, 0.86, (c) => paintPowerMedallion(c, idx, true));
      return m;
    });

    // ---- BACKGROUND EVENT B: THE OFFICE REVEAL (x = 6120, above sand moat!) ----
    const officeWall = place(6120, -4.8, Math.min(sim.terrain.heightAt(6120), 4575));
    k.box(officeWall, sandstone, 0, 2.1, -0.22, 3.4, 3.2, 0.42, 0.08);
    const glyphsDim = k.print(officeWall, 'office-glyphs', 0, 2.1, 0.04, 2.95, 2.75, (c) => paintOfficeHieroglyphs(c, false));
    const glyphsHR = k.print(officeWall, 'office-revealed', 0, 2.1, 0.07, 2.95, 2.75, (c) => paintOfficeHieroglyphs(c, true));
    // Warm translucent shifting sand/light beam sweeping across the carving without blocking text!
    const revealBeam = k.box(officeWall, goldBright, 0, 2.1, 0.14, 0.36, 3.2, 0.04);
    revealBeam.rotation.z = -0.22;
    revealBeam.material = revealBeam.material.clone();
    k.release.push(() => revealBeam.material.dispose());
    revealBeam.material.transparent = true;
    revealBeam.material.opacity = 0.34;
    revealBeam.material.depthWrite = false;
    revealBeam.material.emissive.setHex(0xd4961a);

    // ---- G. REJECTED BUILDERS' TABLET — DISCOVERY 005-d2 (x = 7620) ----
    const tablet = place(7620, -4.05);
    k.box(tablet, sandstone, 0, 0.32, 0, 2.2, 0.65, 0.95, 0.06);
    const slab = group(tablet, 0, 1.52, 0.05);
    slab.rotation.z = -0.08;
    k.box(slab, 0xc79256, 0, 0, 0, 1.92, 2.18, 0.26, 0.06);
    landmarks['005-d2'] = k.print(slab, 'rejected-tablet', 0, 0.02, 0.15, 1.72, 1.92, paintRejectedTablet);

    // ---- D. THE LADDER GLYPH (x = 8120) ----
    const ladGlyph = place(8120, -4.65);
    k.box(ladGlyph, sandstone, 0, 1.55, -0.14, 2.25, 2.55, 0.35, 0.08);
    k.print(ladGlyph, 'ladder-glyph', 0, 1.55, 0.07, 1.92, 2.18, paintLadderGlyph);

    // ---- E. ANCIENT MARMOT PORTRAIT (x = 9640) ----
    const pharaohMarmot = place(9640, -4.75);
    k.box(pharaohMarmot, gold, 0, 1.75, -0.16, 2.48, 2.85, 0.36, 0.1);
    k.box(pharaohMarmot, lapis, 0, 1.75, -0.06, 2.26, 2.62, 0.22, 0.08);
    k.print(pharaohMarmot, 'royal-marmot', 0, 1.75, 0.08, 2.02, 2.36, paintRoyalMarmot);

    // ---- C. ANCIENT HEAVEN HR SEAL (x = 10220) ----
    const sealGroup = place(10220, -4.8);
    k.box(sealGroup, sandstone, 0, 2.05, -0.35, 4.4, 4.1, 0.48, 0.12);
    const dialRing = group(sealGroup, 0, 2.15, 0.04);
    k.ring(dialRing, gold, 0, 0, 0, 1.65, 0.15);
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      k.box(dialRing, gold, Math.cos(a) * 1.82, Math.sin(a) * 1.82, 0, 0.24, 0.24, 0.14).rotation.z = a;
    }
    k.print(sealGroup, 'heaven-hr-seal', 0, 2.15, 0.12, 2.95, 2.95, paintHeavenSeal);

    // Subtle peaceful sleepy crescent Moon on far summit twilight horizon (foreshadowing!)
    const duskMoon = place(11680, -6.4, sim.terrain.heightAt(11680) - 210);
    moon(k, duskMoon, 0, 0, 0);

    animate = (x, t, r) => {
      // Event A: Sequential illumination of the 3 carved mural panels as Gary passes beneath!
      panels.forEach(({ lit, rim }, i) => {
        const wake = r ? 1 : ease(x, 3960 + i * 130, 4080 + i * 130);
        lit.visible = wake > 0.25;
        rim.visible = wake > 0.15;
      });
      muralMotes.forEach((m, i) => {
        const active = !r && Math.abs(x - 4180) < 480;
        m.visible = active;
        const rise = ((t * 0.42 + i * 0.23) % 1);
        m.position.y = 0.8 + rise * 3.1;
        m.scale.setScalar(0.11 * Math.sin(rise * Math.PI));
      });
      // Six divine power medallions softly pulse gold as Gary passes beneath
      medallions.forEach((m, i) => {
        const near = ease(x, 5740 + i * 65, 5860 + i * 65);
        m.scale.setScalar(0.94 + 0.1 * near);
      });
      // Event B: Shifting light sweeps across ancient hieroglyphs -> modern Heaven HR office signage!
      const sweep = r ? 1 : ease(x, 5880, 6100);
      glyphsHR.visible = sweep > 0.35;
      glyphsDim.visible = !glyphsHR.visible;
      revealBeam.visible = !r && sweep > 0.05 && sweep < 0.96;
      revealBeam.position.x = -1.6 + sweep * 3.2;
      // Monumental Heaven HR sundial seal rotates slowly
      dialRing.rotation.z = r ? 0 : t * 0.18;
    };
  }

  return {
    landmarks,
    dispose: () => k.dispose(),
    update(x: number, t: number, r: boolean) {
      for (const [at, g] of groups) g.visible = Math.abs(x - at) < 980;
      animate(x, r ? 0 : t, r);
    },
  };
}
