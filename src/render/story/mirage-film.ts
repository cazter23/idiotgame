import * as T from 'three';
import { Kit, group, contact, ease, lerp, pulse, ink, red, gold, cream } from './kit';
import { makeActor } from './gary-poses';
import { makeJanet, chair } from './staff';
import { makeAuditor } from './visitors';
import { officeSet } from './office-set';
import { file, stack } from './props-story';
import { snapshot } from './garden-set';
import { cloud } from './ridge';
import { paintMuralPanel, paintPowerMedallion } from './ancient-mural';
import { label, line, navy, rect, type Paint } from '../audacity/studio';
import type { ShotFn } from './sizzle-film';

const sand = 0xe5b86e,
  sandLight = 0xf5d699,
  sandDark = 0xb87e42,
  sandstone = 0xd6a262,
  lapis = 0x244d8a,
  lapisDark = 0x162e59,
  bronze = 0x8f6233,
  goldBright = 0xffe478,
  cyanGlow = 0x52f0ff;

const POWER_HEX = [0x8de7ff, 0x9ee04d, 0xd2d9ea, 0xffffff, 0xffd84d, 0x52f0ff] as const;

function paintTransitPanel(c: Paint, active: boolean) {
  rect(c, '#2d2836', 0, 0, 100, 100);
  rect(c, '#50423b', 4, 4, 92, 92, 4);
  rect(c, '#1c1824', 8, 8, 84, 24, 2);
  label(c, 'DEPT. OF TRANSIT', 50, 16, 7.6, '#c7a468');
  label(c, 'DECOMMISSIONED · ~2000 BC', 50, 26, 5.1, '#9d8a78');
  // Central status screen
  rect(c, active ? '#6e171e' : '#182421', 10, 38, 80, 32, 3);
  if (active) {
    c.strokeStyle = '#ff6b4a';
    c.lineWidth = 2.2;
    c.strokeRect(11, 39, 78, 30);
    label(c, 'DECOMMISSIONED', 50, 47, 7.2, '#ffd84d');
    label(c, 'CELESTIAL TRANSIT', 50, 56, 7.2, '#ffffff');
    label(c, 'SYSTEM ACTIVE', 50, 64.5, 7.8, '#ff7b59');
  } else {
    label(c, 'OFFLINE', 50, 54, 10, '#49635d');
  }
  label(c, 'DO NOT TOUCH', 50, 84, 7.5, '#d6b272');
}

function paintTerminationOrder(c: Paint) {
  rect(c, '#fff6df', 0, 0, 100, 100);
  rect(c, '#b3242c', 4, 4, 92, 18);
  label(c, 'INTERNAL COMPLIANCE', 50, 10.5, 7.4, '#fff6df');
  label(c, 'EXECUTIVE DIRECTIVE · ORDER #994', 50, 18.5, 5.2, '#ffd84d');
  c.strokeStyle = '#c92e36';
  c.lineWidth = 3;
  c.strokeRect(8, 28, 84, 36);
  label(c, 'TERMINATE', 50, 38, 12.2, '#b3242c');
  label(c, 'GUARDIAN ASSIGNMENT', 50, 49, 6.8, '#1d1e30');
  label(c, 'IMMEDIATELY', 50, 58.5, 10.5, '#b3242c');
  line(c, '#b8a088', 1, 10, 71, 90, 71);
  label(c, 'SUBJECT: GARY · CAMPUS BREACH', 50, 78, 5.6, navy);
  label(c, 'EFFECTIVE UPON RECEIPT', 50, 87, 5.4, '#7a5248');
}

function paintStickyNote(c: Paint) {
  rect(c, '#ffe875', 0, 0, 100, 100);
  rect(c, '#f2d24b', 0, 0, 100, 16);
  label(c, 'good luck', 50, 48, 15, '#2b3252');
  label(c, '— prev.', 58, 72, 13, '#4c5475');
}

function buildGear(k: Kit, p: T.Group, radius: number, col: number, teeth = 12) {
  const g = group(p);
  k.ring(g, col, 0, 0, 0, radius, radius * 0.16);
  k.oval(g, col, 0, 0, 0, radius * 0.45, radius * 0.45, 0.16);
  for (let i = 0; i < teeth; i++) {
    const a = (i * Math.PI * 2) / teeth;
    const t = k.box(g, col, Math.cos(a) * (radius + radius * 0.16), Math.sin(a) * (radius + radius * 0.16), 0, radius * 0.24, radius * 0.28, 0.14);
    t.rotation.z = a;
  }
  for (let i = 0; i < 4; i++) {
    const spoke = k.box(g, col, 0, 0, 0, radius * 1.9, radius * 0.14, 0.1);
    spoke.rotation.z = (i * Math.PI) / 4;
  }
  return g;
}

/** 005A — The Way Upstairs (20s) */
export function buildMirageIntro(
  k: Kit,
  outside: T.Group,
  hr: T.Group,
  actor: ReturnType<typeof makeActor>,
  shot: ShotFn,
) {
  // ---- SHOT 1: Sunlit Desert Landscape & Three Mirage Suns ----
  const desert = group(outside);
  k.box(desert, sand, 0, -1.6, -2.5, 28, 3.2, 12, 0.25);
  k.oval(desert, sandLight, -4.5, -0.25, -4.2, 9.5, 1.8, 5.2);
  k.oval(desert, sandDark, 5.2, -0.35, -5.8, 11, 2.2, 6.2);
  // Distant monumental pyramids & obelisks on the horizon
  for (const [px, py, pz, s] of [
    [-7.5, -0.4, -14.5, 6.5],
    [6.8, -0.4, -16, 8.2],
    [-1.2, -0.4, -18, 5.4],
  ]) {
    k.prop(desert, 0xc7894c, px, py + s * 0.48, pz, s * 1.3, s, s * 1.3, 'cone');
    k.prop(desert, gold, px, py + s * 0.9, pz, s * 0.25, s * 0.22, s * 0.25, 'cone');
  }
  // Three shimmering friendly Mirage Suns with soft solar rays & heat-haze halos!
  const mirages = [-2.4, 0.45, 3.1].map((mx, i) => {
    const m = group(desert, mx, 1.45 + (i === 1 ? -0.25 : 0.28), -2.2 - Math.abs(i - 1) * 1.1);
    const disc = k.oval(m, goldBright, 0, 0, 0, 1.25, 1.25, 0.18);
    disc.material.emissive.setHex(0xc98a18);
    const rays = group(m, 0, 0, -0.06);
    for (let j = 0; j < 8; j++) {
      const a = (j * Math.PI) / 4;
      const petal = k.prop(rays, 0xffe988, Math.cos(a) * 0.86, Math.sin(a) * 0.86, 0, 0.28, 0.42, 0.08, 'cone');
      petal.rotation.z = a - Math.PI / 2;
      petal.material.emissive.setHex(0xd4941a);
    }
    const halo = k.ring(m, 0xfff5c0, 0, 0, -0.05, 0.82, 0.06);
    halo.material.emissive.setHex(0xb87e18);
    const haze = k.ring(m, 0xfff7d4, 0, 0, -0.08, 1.15, 0.03);
    haze.material.emissive.setHex(0xc99632);
    // Cute friendly mirage eyes & smile
    for (const s of [-1, 1]) k.oval(m, ink, s * 0.2, 0.12, 0.12, 0.1, 0.14, 0.05);
    const sm = k.ring(m, ink, 0, -0.05, 0.12, 0.16, 0.025, Math.PI);
    sm.rotation.z = Math.PI;
    return { m, rays, haze };
  });
  // Sparkly sand poof particles when Gary runs right through the middle mirage!
  const poof = Array.from({ length: 12 }, (_, i) => k.oval(desert, i % 2 ? goldBright : sandLight, 0.45, 1.2, -2.1, 0.22));

  // ---- SHOT 2: Weathered Ancient Sandstone Mural Wall (3 sequentially illuminated panels!) ----
  const temple = group(outside);
  k.box(temple, sandstone, 0, -1.5, -2.2, 22, 3, 9, 0.18);
  // Monumental sandstone wall behind Gary
  k.box(temple, 0xc79256, 0, 2.3, -2.2, 12.6, 5.2, 0.9, 0.08);
  k.box(temple, lapis, 0, 4.75, -1.85, 12.8, 0.46, 0.95);
  k.box(temple, gold, 0, 4.46, -1.78, 12.8, 0.14, 0.98);
  // Place lotus columns BETWEEN the 3 carved panels so zero columns ever occlude the mural art!
  for (const cx of [-4.65, -1.55, 1.55, 4.65]) {
    k.drum(temple, 0xd8a86a, cx, 2.3, -1.7, 0.52, 4.8);
    k.drum(temple, lapis, cx, 4.3, -1.7, 0.68, 0.42);
    k.drum(temple, gold, cx, 0.15, -1.7, 0.68, 0.34);
  }
  // 3 carved panels with dual unlit/lit layers for crisp sequential golden illumination!
  const muralPanels = ([0, 1, 2] as const).map((idx) => {
    const px = (idx - 1) * 3.1;
    const holder = group(temple, px, 2.15, -1.72);
    k.box(holder, lapisDark, 0, 0, -0.04, 2.52, 2.52, 0.12);
    const dim = k.print(holder, `mural-dim-${idx}`, 0, 0, 0.04, 2.38, 2.38, (c) => paintMuralPanel(c, idx, 0.08));
    const lit = k.print(holder, `mural-lit-${idx}`, 0, 0, 0.06, 2.38, 2.38, (c) => paintMuralPanel(c, idx, 1.0));
    const rim = k.box(holder, goldBright, 0, 0, 0.01, 2.58, 2.58, 0.05);
    rim.material.emissive.setHex(0xd4961a);
    return { holder, dim, lit, rim };
  });
  // Glowing golden dust motes rising off activated panels
  const motes = Array.from({ length: 18 }, (_, i) => k.oval(temple, i % 3 === 0 ? cyanGlow : goldBright, 0, 1, -1.3, 0.09));
  const wallGear = buildGear(k, temple, 0.95, gold, 10);
  wallGear.position.set(5.15, 2.1, -1.62);

  // Gary rig shared across Shot 1 & Shot 2
  const garyWrap = group(outside);
  garyWrap.add(actor.root);
  const shade = contact(garyWrap, 0, 0.02, 0, 1.05, 0.72);

  // ---- SHOT 3: Forgotten Corner of Heaven HR — Decommissioned Transit Panel & Spinning Chair ----
  const controlRoom = group(hr);
  // Dim mahogany corner architecture
  k.box(controlRoom, 0x5c3734, 0, -1.5, 0, 16, 0.25, 12);
  k.box(controlRoom, 0x73493e, 0, 2.2, -3.4, 16, 8, 0.25);
  k.box(controlRoom, 0x264b59, 0, -0.35, -3.22, 16, 2.2, 0.2);
  // Cobwebs in corners!
  for (const [cx, cy] of [
    [-2.5, 2.8],
    [1.8, 2.9],
  ]) {
    for (let i = 0; i < 4; i++) {
      k.wire(controlRoom, cream, 0.008, [cx, cy, -2.9], [cx + 0.85, cy - i * 0.26, -2.9]);
    }
    k.wire(controlRoom, cream, 0.007, [cx + 0.2, cy - 0.1, -2.9], [cx + 0.45, cy - 0.35, -2.9], [cx + 0.25, cy - 0.65, -2.9]);
  }
  // Dusty Brass Transit Control Console (left-center)
  const consoleGroup = group(controlRoom, -1.35, -1.35, -1.25);
  consoleGroup.rotation.y = 0.24;
  k.box(consoleGroup, 0x3b3342, 0, 1.25, 0, 2.35, 2.55, 1.25, 0.08);
  k.box(consoleGroup, bronze, 0, 2.35, 0.56, 2.15, 1.48, 0.2, 0.04);
  const panelOff = k.print(consoleGroup, 'transit-off', 0, 2.35, 0.68, 1.98, 1.32, (c) => paintTransitPanel(c, false));
  const panelOn = k.print(consoleGroup, 'transit-on', 0, 2.35, 0.7, 1.98, 1.32, (c) => paintTransitPanel(c, true));
  // Antique brass toggle switches & analog gauges
  for (let i = -2; i <= 2; i++) {
    k.drum(consoleGroup, gold, i * 0.35, 1.25, 0.66, 0.14, 0.14).rotation.x = Math.PI / 2;
    k.box(consoleGroup, cream, i * 0.35, 1.32, 0.76, 0.05, 0.22, 0.05).rotation.x = i % 2 ? 0.45 : -0.45;
  }
  // Exposed brass clockwork gears waking up on console side
  const conGearA = buildGear(k, consoleGroup, 0.36, gold, 8);
  conGearA.position.set(1.22, 2.25, 0.35);
  conGearA.rotation.y = Math.PI / 2;
  const conGearB = buildGear(k, consoleGroup, 0.24, bronze, 8);
  conGearB.position.set(1.22, 1.65, 0.55);
  conGearB.rotation.y = Math.PI / 2;
  // Obsolete dome alarm beacon atop console
  k.drum(consoleGroup, bronze, 0, 2.68, 0.1, 0.48, 0.24);
  const beaconDome = k.oval(consoleGroup, red, 0, 2.95, 0.1, 0.42, 0.48, 0.42);
  const beaconLight = new T.PointLight(0xff4a24, 0, 5.5);
  beaconLight.position.set(0, 3.1, 0.6);
  consoleGroup.add(beaconLight);
  // Falling dust cloud when panel wakes up
  const dustPuffs = Array.from({ length: 8 }, () => k.oval(consoleGroup, 0xd8cdb8, 0, 2.6, 0.75, 0.28));

  // Auditor's side desk tucked cleanly to the far right so the spinning swivel chair & transit panel are 100% unobstructed!
  k.box(controlRoom, 0x6f3e34, 3.15, -0.7, -0.4, 1.5, 1.4, 1.1, 0.08);
  const audChair = chair(k, 0x22365b);
  controlRoom.add(audChair.base);
  audChair.base.position.set(1.55, -0.05, -0.58);
  const auditor = makeAuditor(k, 'FORMAL INVESTIGATION');
  controlRoom.add(auditor.root);
  auditor.root.scale.setScalar(0.84);

  return {
    isOutside: (t: number) => t < 13.0,
    draw(t: number, r: boolean) {
      const m = r ? 0 : t;
      if (t < 5.0) {
        // Shot 1: Three Mirage Suns -> Gary runs through empty air!
        desert.visible = true;
        temple.visible = false;
        garyWrap.visible = true;
        const run = ease(t, 1.65, 3.45);
        const skid = ease(t, 3.45, 4.15);
        const popT = ease(t, 3.25, 4.05);
        mirages.forEach(({ m: mg, rays, haze }, i) => {
          const fade = 1 - ease(t, 3.22 + i * 0.08, 3.72 + i * 0.08);
          mg.visible = fade > 0.02;
          mg.position.y = 1.45 + (i === 1 ? -0.25 : 0.28) + (r ? 0 : Math.sin(m * 4 + i * 2) * 0.14);
          mg.scale.setScalar(fade * (1 + (r ? 0 : 0.05 * Math.sin(m * 9 + i))));
          rays.rotation.z = r ? 0 : m * (0.6 + i * 0.15);
          haze.scale.setScalar(1 + (r ? 0 : 0.12 * Math.sin(m * 7 + i)));
        });
        poof.forEach((p, i) => {
          const a = (i * Math.PI * 2) / 12;
          p.visible = popT > 0 && popT < 1 && !r;
          p.position.set(0.45 + Math.cos(a) * popT * 1.4, 1.2 + Math.sin(a) * popT * 1.1, -2.1 + Math.sin(i) * popT * 0.5);
          p.scale.setScalar(0.28 * (1 - popT));
        });
        garyWrap.position.set(-1.35 + run * 2.2 + skid * 0.65, 0.08, 1.15 - run * 3.15 - skid * 0.55);
        garyWrap.rotation.y = 2.45 - 0.6 * run + 1.1 * skid;
        actor.act(
          t < 1.65
            ? { pose: 'waveBig', time: m }
            : t < 3.45
              ? { pose: 'offer', time: t - 1.65 }
              : { pose: 'headTiltCurious', time: t - 3.45 },
          r,
        );
        if (t >= 1.65 && t < 3.55) {
          const stride = r ? 0 : Math.sin(t * 16);
          actor.rig.hipL.rotation.x = stride * 0.75;
          actor.rig.hipR.rotation.x = -stride * 0.75;
          actor.rig.torso.rotation.x = 0.28;
        } else if (t >= 3.55) {
          // Hugging empty air in hilarious betrayal!
          actor.rig.shoulderL.rotation.set(-1.15, 0, 0.35);
          actor.rig.shoulderR.rotation.set(-1.15, 0, -0.35);
          actor.rig.mouth.visible = true;
          actor.smile.visible = false;
          actor.rig.mouth.scale.y = 0.35;
        }
        shade.visible = true;
        shot(0.15 + 0.3 * run, 1.28, -0.65 - 1.1 * run, 6.4 - 0.8 * skid, 0.06, 0.08);
      } else if (t < 13.0) {
        // Shot 2: Animated 3-panel Ancient Sandstone Mural!
        desert.visible = false;
        temple.visible = true;
        garyWrap.visible = true;
        const walk = ease(t, 5.2, 11.4);
        const stepIn = ease(t, 9.6, 11.2);
        const touch = pulse(t, 6.0, 6.4, 12.2, 12.8);
        // Step closer to the sandstone wall at Panel 3 (slightly left of the carved stairs) so Gary visibly traces it!
        garyWrap.position.set(-3.4 + walk * 5.75, 0.06, lerp(-0.78, -1.24, stepIn));
        garyWrap.rotation.y = Math.PI - 0.22 - 0.36 * stepIn;
        actor.act(
          { pose: 'idleBreath', time: m },
          r,
          { pose: 'reach', time: t - 6.0 },
          touch,
        );
        actor.rig.head.rotation.x = -0.22 - 0.14 * stepIn;
        if (stepIn > 0.2) {
          actor.rig.shoulderR.rotation.x = -1.62 - 0.18 * (r ? 0 : Math.sin(m * 5));
          actor.rig.shoulderR.rotation.z = 0.25;
        }
        if (!r && t > 6.5 && t < 11.2) {
          const st = Math.sin(t * 7) * 0.32;
          actor.rig.hipL.rotation.x = st;
          actor.rig.hipR.rotation.x = -st;
        }
        // Sequential illumination across Panel 0 (6.2s), Panel 1 (8.2s), Panel 2 (10.2s)
        muralPanels.forEach(({ lit, rim }, i) => {
          const on = ease(t, 6.2 + i * 2.0, 6.95 + i * 2.0);
          lit.visible = on > 0.25;
          rim.visible = on > 0.15;
          rim.scale.setScalar(0.96 + 0.05 * on);
        });
        wallGear.rotation.z = r ? 0.3 : -ease(t, 6.2, 13.0) * 2.4;
        motes.forEach((mt, i) => {
          const panelIdx = i % 3;
          const on = ease(t, 6.2 + panelIdx * 2.0, 7.2 + panelIdx * 2.0);
          mt.visible = on > 0.1 && !r;
          const rise = ((m * 0.45 + i * 0.29) % 1);
          mt.position.set((panelIdx - 1) * 3.1 + Math.sin(i * 4.7 + m) * 1.15, 0.95 + rise * 2.6, -1.35 + Math.cos(i) * 0.25);
          mt.scale.setScalar(0.08 * Math.sin(rise * Math.PI) * on);
        });
        // Smooth horizontal dolly revealing Panel 1 -> Panel 2 -> angled close-up on Panel 3's stairs!
        const dolly = r ? (t < 8.2 ? 0 : t < 10.2 ? 0.5 : 1) : ease(t, 5.6, 11.8);
        const stairPush = r ? Number(t >= 10.4) : ease(t, 10.1, 12.6);
        shot(-3.0 + dolly * 6.1, 1.92 + 0.15 * stairPush, -1.55, 5.15 - 0.85 * stairPush, -0.18 * stairPush, 0.04);
      } else {
        // Shot 3: Forgotten Heaven HR Transit Panel Wakes Up + Auditor's Spinning Chair!
        const wake = ease(t, 14.05, 14.45);
        const alarmed = t >= 14.15;
        const bolt = ease(t, 15.85, 16.55);
        const spinT = Math.max(0, t - 16.0);
        panelOff.visible = !alarmed;
        panelOn.visible = alarmed;
        const glowPulse = alarmed ? (r ? 1.5 : (1.4 + 1.1 * Math.sin((t - 14.15) * 6.5)) * wake) : 0;
        beaconLight.intensity = glowPulse;
        beaconDome.material.emissive.setHex(alarmed ? 0xc82414 : 0x000000);
        conGearA.rotation.x = r ? 0 : Math.max(0, t - 14.15) * 2.6;
        conGearB.rotation.x = r ? 0 : -Math.max(0, t - 14.15) * 3.9;
        // Dust puffs shake off dusty panel on activation
        const dp = ease(t, 14.1, 15.1);
        dustPuffs.forEach((d, i) => {
          d.visible = dp > 0 && dp < 1 && !r;
          d.position.set(-0.9 + i * 0.26, 2.55 - dp * (1.2 + (i % 3) * 0.35), 0.78 + dp * 0.35);
          d.scale.setScalar(0.28 * (1 - dp));
        });
        // Auditor sits -> genuine alarm! -> stands & bolts offscreen right!
        auditor.root.visible = bolt < 0.99;
        auditor.root.position.set(1.65 + bolt * 4.4, -0.02 + Math.sin(bolt * Math.PI) * 0.35, -0.52);
        auditor.root.rotation.y = -0.52 + bolt * 1.65;
        auditor.act(t < 15.0 ? 'paperwork' : 'disbelief', t < 15.0 ? t - 13.0 : t - 15.0, r);
        // Empty swivel chair spins frantically; crane down smoothly onto the spinning seat for a clean exit match!
        audChair.seat.rotation.y = r ? (bolt > 0.3 ? 1.8 : -0.4) : -0.4 + spinT * (14.5 - spinT * 1.4);
        const pan = r ? Number(t >= 15.1) : ease(t, 14.9, 15.95);
        const chairCrane = r ? 0 : ease(t, 18.4, 20.0);
        shot(
          lerp(-0.45 + 0.65 * pan, 1.55, chairCrane),
          lerp(0.85 - 0.22 * pan, -0.35, chairCrane),
          lerp(-0.95, -0.58, chairCrane),
          lerp(6.25 - 0.25 * pan, 2.35, chairCrane),
          lerp(0.04 - 0.08 * pan, 0, chairCrane),
          lerp(0.08, 1.12, chairCrane),
        );
      }
    },
  };
}

/**
 * 005B — The Door (35s)
 * Crown jewel of Phase 8:
 * Shot 1 (0–9s): Monumental Sun-Dial Crown awakening & soaring 3D golden staircase unfolding into clouds
 * Shot 2 (9–15s): Comically mundane beige "HEAVEN HR · STAFF ONLY" door — knock, wait, unlocked!
 * Shot 3 (15–21s): Crisis upstairs — smooth warning beacon & TERMINATE GUARDIAN ASSIGNMENT IMMEDIATELY
 * Shot 4 (21–27s): Quiet emotional heart — alarm fades, Gary's ID photo, cold mug, reports, Janet takes off headset
 * Shot 5 (27–35s): Bottom executive drawer opens — 6 gleaming power authorisations align into Mt. Audacity's 6-power ring!
 */
export function buildMirageOutro(
  k: Kit,
  outside: T.Group,
  hr: T.Group,
  actor: ReturnType<typeof makeActor>,
  shot: ShotFn,
) {
  // ---- SHOT 1 (0–9s): Monumental Sun-Dial Crown & Unfolding Celestial Staircase ----
  const crown = group(outside);
  // Tiered limestone & lapis amphitheater dais
  k.drum(crown, sandstone, 0, -1.2, -1.5, 14.2, 2.4);
  k.drum(crown, sandLight, 0, -0.05, -1.5, 11.4, 0.25);
  k.ring(crown, lapis, 0, 0.09, -1.5, 5.2, 0.24).rotation.x = Math.PI / 2;
  k.ring(crown, gold, 0, 0.11, -1.5, 4.6, 0.12).rotation.x = Math.PI / 2;
  k.ring(crown, gold, 0, 0.11, -1.5, 2.8, 0.1).rotation.x = Math.PI / 2;

  // Flanking ancient sandstone obelisk pylons framing the scale
  for (const [ox, oz, h] of [
    [-5.8, -3.6, 7.6],
    [5.8, -3.6, 7.6],
    [-8.2, -7.8, 9.4],
    [8.2, -7.8, 9.4],
  ]) {
    k.box(crown, sandstone, ox, h * 0.45, oz, 1.35, h, 1.35, 0.06);
    k.prop(crown, gold, ox, h * 0.95 + 0.5, oz, 1.45, 1.2, 1.45, 'cone');
    k.box(crown, lapis, ox, h * 0.65, oz + 0.68, 0.72, h * 0.45, 0.08);
  }

  // Three colossal concentric bronze & gold astronomical rings rotating into alignment!
  const ringOuter = group(crown, 0, 3.6, -2.5);
  k.ring(ringOuter, bronze, 0, 0, 0, 4.85, 0.22);
  k.ring(ringOuter, gold, 0, 0, 0, 4.55, 0.08);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    k.oval(ringOuter, i % 2 ? lapis : goldBright, Math.cos(a) * 4.85, Math.sin(a) * 4.85, 0, 0.34);
  }
  const ringMid = group(crown, 0, 3.6, -2.5);
  k.ring(ringMid, lapis, 0, 0, 0, 3.75, 0.18);
  k.ring(ringMid, goldBright, 0, 0, 0, 3.5, 0.07);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    k.box(ringMid, gold, Math.cos(a) * 3.75, Math.sin(a) * 3.75, 0, 0.28, 0.48, 0.24).rotation.z = a;
  }
  const ringInner = group(crown, 0, 3.6, -2.5);
  k.ring(ringInner, gold, 0, 0, 0, 2.55, 0.14);
  const capstone = k.prop(ringInner, cyanGlow, 0, 0, 0, 1.15, 1.7, 1.15, 'cone');
  capstone.material.emissive.setHex(0x28a4c2);
  const capstoneBot = k.prop(ringInner, goldBright, 0, -0.75, 0, 1.15, 1.3, 1.15, 'cone');
  capstoneBot.rotation.z = Math.PI;
  capstoneBot.material.emissive.setHex(0xd49a1a);

  // Diagonal golden sunbeam striking the central capstone crystal!
  const beamMat = new T.MeshBasicMaterial({
    color: 0xffe882,
    transparent: true,
    opacity: 0.72,
    blending: T.AdditiveBlending,
    depthWrite: false,
  });
  const sunBeam = new T.Mesh(k.own(new T.CylinderGeometry(0.18, 0.44, 16, 14)), beamMat);
  sunBeam.position.set(-5.2, 8.6, -2.5);
  sunBeam.rotation.z = -0.82;
  crown.add(sunBeam);
  k.release.push(() => beamMat.dispose());

  // Falling sand cascades spilling from awakened stone rings (deterministic!)
  const sandStreamMat = new T.MeshBasicMaterial({ color: 0xf4cf7c, transparent: true, opacity: 0.8 });
  const sandStreams = new T.InstancedMesh(k.own(new T.IcosahedronGeometry(0.14, 0)), sandStreamMat, 36);
  sandStreams.frustumCulled = false;
  crown.add(sandStreams);
  k.release.push(() => {
    sandStreams.dispose();
    sandStreamMat.dispose();
  });

  // Parting heavenly twilight clouds high above the crown!
  const cloudsL = group(crown, -3.5, 11.2, -9.5);
  const cloudsR = group(crown, 3.5, 11.2, -9.5);
  for (let i = 0; i < 6; i++) {
    cloud(k, cloudsL, -i * 1.9, Math.sin(i * 2) * 0.9, -i * 0.6).scale.setScalar(2.6);
    cloud(k, cloudsR, i * 1.9, Math.cos(i * 2) * 0.9, -i * 0.6).scale.setScalar(2.6);
  }

  // THE MONUMENTAL GOLDEN STAIRCASE — 26 genuine 3D sculpted marble & gold steps ascending into Heaven!
  const STAIR_COUNT = 26;
  const stairsGroup = group(crown, 0, 0.25, -2.6);
  const steps = Array.from({ length: STAIR_COUNT }, (_, i) => {
    const step = group(stairsGroup, 0, i * 0.62, -i * 0.72);
    const w = lerp(3.4, 2.35, i / STAIR_COUNT);
    const tread = k.box(step, 0xfff5dc, 0, 0, 0, w, 0.26, 0.86, 0.04);
    tread.material.emissive.setHex(0x6e4b16);
    const goldEdge = k.box(step, goldBright, 0, 0.08, 0.42, w + 0.14, 0.12, 0.1, 0.02);
    goldEdge.material.emissive.setHex(0xd49218);
    // Side balustrades every 2 steps for architectural grandeur
    if (i % 2 === 0) {
      for (const s of [-1, 1]) {
        k.drum(step, gold, s * (w * 0.5 + 0.08), 0.44, 0, 0.11, 0.82);
        k.oval(step, goldBright, s * (w * 0.5 + 0.08), 0.88, 0, 0.18).material.emissive.setHex(0xd49218);
      }
    }
    return step;
  });
  // Celestial floating light motes ascending around the golden staircase
  const moteMat = new T.MeshBasicMaterial({ color: 0xffe98f });
  const stairMotes = new T.InstancedMesh(k.own(new T.OctahedronGeometry(0.14, 0)), moteMat, 48);
  stairMotes.frustumCulled = false;
  stairsGroup.add(stairMotes);
  k.release.push(() => {
    stairMotes.dispose();
    moteMat.dispose();
  });

  // ---- SHOT 2 (9–15s): Comically Mundane Ordinary Office Door ("HEAVEN HR · STAFF ONLY") ----
  const doorway = group(outside);
  // Top 5 golden steps terminating abruptly at a plain office landing!
  for (let i = 0; i < 5; i++) {
    const sy = -0.95 + i * 0.24;
    const sz = 2.4 - i * 0.45;
    k.box(doorway, 0xfff5dc, 0, sy, sz, 3.1, 0.24, 0.52, 0.03);
    k.box(doorway, goldBright, 0, sy + 0.09, sz + 0.24, 3.15, 0.08, 0.08);
  }
  k.box(doorway, 0xebe1cf, 0, 0.02, -0.35, 3.8, 0.24, 2.2, 0.03);
  // Surrounding clouds framing the utterly ordinary office wall!
  for (const [cx, cy, cz] of [
    [-3.6, 0.5, -1.6],
    [3.6, 0.5, -1.6],
    [-2.8, 3.6, -2.5],
    [2.9, 3.8, -2.5],
    [0, -1.3, -1.2],
  ])
    cloud(k, doorway, cx, cy, cz).scale.setScalar(1.9);
  // Plain beige drywall frame & fluorescent transom bar
  k.box(doorway, 0xd8cdb8, -1.45, 1.55, -1.15, 1.5, 3.1, 0.28);
  k.box(doorway, 0xd8cdb8, 1.45, 1.55, -1.15, 1.5, 3.1, 0.28);
  k.box(doorway, 0xd8cdb8, 0, 2.75, -1.15, 4.4, 0.72, 0.28);
  // Mundane buzzing pale fluorescent tube above doorway
  const fluor = k.box(doorway, 0xe8fff5, 0, 2.68, -0.96, 1.55, 0.09, 0.09);
  fluor.material.emissive.setHex(0xb8e8dc);
  // Warm teasing hallway light strip behind the door (NEVER revealing the full Phase 9 reception hall!)
  const hallGlow = k.box(doorway, 0xfff0c8, 0, 1.25, -1.85, 1.85, 2.55, 0.1);
  hallGlow.material.emissive.setHex(0xffe19c);
  // Dark wood jamb
  for (const s of [-1, 1]) k.box(doorway, 0x6c5144, s * 0.72, 1.25, -1.12, 0.14, 2.52, 0.34);
  k.box(doorway, 0x6c5144, 0, 2.48, -1.12, 1.58, 0.14, 0.34);
  // Rubber doorstop wedge on floor
  k.prop(doorway, 0x3b3844, -0.58, 0.19, -0.92, 0.16, 0.12, 0.26, 'cone').rotation.x = Math.PI / 2;

  // Hinged completely ordinary beige hollow-core office door!
  const doorPivot = group(doorway, -0.65, 0.14, -1.1);
  k.box(doorPivot, 0xcabca4, 0.65, 1.15, 0, 1.3, 2.3, 0.09, 0.015);
  // Recessed molding panels & mundane frosted privacy window
  k.box(doorPivot, 0xbaab92, 0.65, 0.62, 0.05, 0.92, 0.88, 0.02);
  k.box(doorPivot, 0x6c5144, 0.65, 1.72, 0.05, 0.84, 0.66, 0.03);
  const frostPane = k.box(doorPivot, 0xdfe8e6, 0.65, 1.72, 0.068, 0.74, 0.56, 0.02);
  frostPane.material.emissive.setHex(0x6e7b7a);
  // Small deadpan blue-and-cream office plaque mounted cleanly above eye level: HEAVEN HR / STAFF ONLY
  k.box(doorPivot, 0x224c64, 0.65, 1.46, 0.06, 0.86, 0.34, 0.024, 0.01);
  k.text(doorPivot, 'HEAVEN HR', 0.65, 1.535, 0.08, 0.74, 0.125, '#fff6df');
  k.text(doorPivot, 'STAFF ONLY', 0.65, 1.385, 0.08, 0.72, 0.115, '#ffd84d');
  // Pivoting brushed-brass door lever handle
  const doorHandle = group(doorPivot, 1.16, 1.04, 0.07);
  k.oval(doorHandle, gold, 0, 0, 0, 0.12, 0.18, 0.04);
  k.box(doorHandle, gold, -0.1, 0, 0.05, 0.22, 0.055, 0.05, 0.01);

  // Gary rig shared across Shot 1 & Shot 2
  const garyWrap = group(outside);
  garyWrap.add(actor.root);
  contact(garyWrap, 0, 0.02, 0, 1.0, 0.7);

  // ---- SHOTS 3, 4 & 5 (15–35s): Heaven HR Crisis -> Janet's Decision -> 6 Executive Seals ----
  const office = officeSet(k, 2.05),
    janet = makeJanet(k),
    auditor = makeAuditor(k, 'FORMAL INVESTIGATION');
  hr.add(office.root, janet.root, auditor.root);
  office.keys.visible = office.name.visible = office.phone.visible = office.assignment.visible = office.printer.base.visible = false;
  office.stationery.visible = false;
  // Hide default bottom-right drawer so our custom glowing executive drawer shines!
  office.drawer.visible = false;
  janet.root.position.set(0.08, 0, 0);
  auditor.root.position.set(-2.35, 0.25, -0.75);
  auditor.root.rotation.y = 0.45;
  auditor.root.scale.setScalar(0.86);

  // Dedicated smooth emergency red beacon light (Shot 3) + warm intimate desk lamp (Shot 4-5)
  const crisisLight = new T.PointLight(0xff3824, 0, 9);
  crisisLight.position.set(2.4, 2.6, 1.2);
  hr.add(crisisLight);
  const warmLamp = new T.PointLight(0xffcb78, 0, 7.5);
  warmLamp.position.set(0.25, 1.9, 2.1);
  hr.add(warmLamp);

  // Desk items for Shot 3 & Shot 4 (Janet's Decision):
  // 1) Crimson TERMINATE GUARDIAN ASSIGNMENT IMMEDIATELY directive (elevated above desk layers so every word reads!)
  const termOrder = group(hr, 0.05, 0.34, 1.38);
  termOrder.rotation.set(-Math.PI / 2, 0, -0.03);
  k.box(termOrder, red, 0, 0, -0.014, 1.08, 1.24, 0.026, 0.01);
  k.print(termOrder, 'terminate-order', 0, 0, 0.012, 1.02, 1.18, paintTerminationOrder);

  // 2) Gary's original First-Day mid-blink ID photo in a tiny brass frame + affectionate gold star sticker!
  const firstPhoto = group(hr, -1.18, 0.06, 1.28);
  firstPhoto.rotation.y = 0.34;
  k.box(firstPhoto, gold, 0, 0.34, 0, 0.62, 0.72, 0.06, 0.02);
  k.print(firstPhoto, 'gary-day1-photo', 0, 0.34, 0.036, 0.52, 0.61, snapshot);
  k.text(firstPhoto, '★', 0.2, 0.61, 0.048, 0.16, 0.16, '#ffd84d');
  // Original Case #001 file sitting right beside the frame for Janet's hand to rest on!
  const caseOneFile = file(k, 'Assignment', 'CASE 001');
  hr.add(caseOneFile);
  caseOneFile.rotation.set(-Math.PI / 2, 0, 0.12);
  caseOneFile.position.set(-0.98, 0.038, 1.62);

  // 3) Towering stack of successful rescue reports (Cases 001-005!) right side of desk
  const rescueStack = stack(k, 14);
  hr.add(rescueStack);
  rescueStack.position.set(1.56, 0.01, 1.24);
  const stackTag = group(hr, 1.56, 1.24, 1.24);
  stackTag.rotation.set(-Math.PI / 2, 0, -0.14);
  k.box(stackTag, cream, 0, 0, 0, 0.66, 0.36, 0.02);
  k.text(stackTag, 'RESCUES: 001–005', 0, 0, 0.016, 0.6, 0.12, '#1f4e5f');

  // Detached headset prop that rests gently beside Janet's cold mug once she removes it in Shot 4!
  const deskHeadset = group(hr, 0.62, 0.08, 1.18);
  deskHeadset.rotation.set(Math.PI / 2 - 0.15, 0.25, 0.45);
  k.wire(deskHeadset, ink, 0.025, [-0.28, 0, 0], [-0.24, 0.2, 0], [0, 0.32, 0], [0.24, 0.2, 0], [0.28, 0, 0]);
  k.oval(deskHeadset, ink, -0.28, 0, 0, 0.14, 0.2, 0.18);
  k.oval(deskHeadset, gold, -0.32, 0, 0, 0.06, 0.14, 0.14);
  deskHeadset.visible = false;

  // Shot 5: Locked Bottom Executive Drawer containing the SIX GLEAMING DIVINE AUTHORISATIONS!
  const execDrawer = group(hr, 0.08, -0.62, 1.45);
  k.box(execDrawer, 0x88483b, 0, 0, 0, 2.05, 0.34, 1.65, 0.04);
  k.box(execDrawer, 0x182545, 0, 0.13, 0, 1.88, 0.1, 1.48, 0.02);
  k.box(execDrawer, gold, 0, 0.02, 0.85, 0.56, 0.09, 0.1);
  // Warm golden glow emanating from inside the executive drawer
  const drawerGlow = new T.PointLight(0xffd85c, 0, 4.5);
  drawerGlow.position.set(0, 0.72, 0.15);
  execDrawer.add(drawerGlow);
  // Tiny unsigned sticky note in drawer corner ("good luck — prev.")
  const prevNote = group(execDrawer, -0.68, 0.2, 0.48);
  prevNote.rotation.set(-Math.PI / 2, 0, 0.22);
  k.print(prevNote, 'prev-guardian-note', 0, 0, 0.01, 0.38, 0.38, paintStickyNote);

  // Six Executive Power Authorisations — positioned to seamlessly match PromotionCeremony's 6-power ring!
  // Exact canonical order: Gust(0), Earth(1), Boulder(2), Nimbus(3), Tether(4), Chrono(5)
  // Exact PromotionCeremony angles: -90° + idx * 60° (clockwise from 12 o'clock!)
  const ringStage = group(hr, 0.08, 0.18, 1.72);
  const ringAura = k.ring(ringStage, goldBright, 0, 0.0, -0.05, 0.84, 0.03);
  ringAura.material.emissive.setHex(0xd4961a);
  ringAura.visible = false;
  const seals = POWER_HEX.map((hex, idx) => {
    const s = group(ringStage);
    const body = k.drum(s, hex, 0, 0, 0, 0.42, 0.055);
    body.rotation.x = Math.PI / 2;
    body.material.emissive.setHex(hex);
    body.material.emissiveIntensity = 0.28;
    const rim = k.ring(s, goldBright, 0, 0, 0.01, 0.21, 0.022);
    rim.material.emissive.setHex(0xc88d18);
    k.print(s, `exec-seal-${idx}`, 0, 0, 0.034, 0.4, 0.4, (c) => paintPowerMedallion(c, idx, true));
    return s;
  });

  const tmp = new T.Object3D();

  return {
    isOutside: (t: number) => t < 15.0,
    isRingFinale: (t: number) => t >= 33.0,
    draw(t: number, r: boolean) {
      const m = r ? 0 : t;
      if (t < 9.0) {
        // ---- SHOT 1 (0–9s): Monumental Sun-Dial Alignment & Golden Staircase Unfolding ----
        crown.visible = true;
        doorway.visible = false;
        garyWrap.visible = true;
        const beamLock = ease(t, 0.2, 2.1);
        const align = ease(t, 1.9, 4.7);
        const cloudPart = ease(t, 3.6, 7.6);
        const rumble = r ? 0 : pulse(t, 2.2, 2.7, 5.2, 6.2) * 0.065;

        // Golden sunbeam locks onto central capstone crystal
        sunBeam.scale.set(0.55 + 0.65 * beamLock, 1, 0.55 + 0.65 * beamLock);
        beamMat.opacity = 0.35 + 0.48 * beamLock;
        capstone.scale.setScalar(1 + 0.18 * beamLock + (r ? 0 : 0.05 * Math.sin(m * 9)));

        // Massive concentric astronomical rings rotate smoothly into celestial lock!
        ringOuter.rotation.set(0.42 * (1 - align), 0.35 * (1 - align), align * 1.45);
        ringMid.rotation.set(-0.55 * (1 - align), -0.6 * (1 - align), -align * 2.1);
        ringInner.rotation.set(0.28 * (1 - align), align * 3.14, align * 0.8);

        // Falling sand spilling out of awakened ancient mechanisms
        for (let i = 0; i < 36; i++) {
          const drop = ((m * 0.72 + i * 0.23) % 1);
          const angle = (i * Math.PI * 2) / 36;
          const active = align > 0.05 && !r ? 1 : 0;
          tmp.position.set(Math.cos(angle) * 4.5, 4.2 - drop * 4.5, -2.5 + Math.sin(angle) * 2.1);
          tmp.scale.setScalar(active * (0.45 + 0.45 * (1 - drop)));
          tmp.updateMatrix();
          sandStreams.setMatrixAt(i, tmp.matrix);
        }
        sandStreams.instanceMatrix.needsUpdate = true;

        // Clouds part dramatically above the Sun-Dial Crown
        cloudsL.position.x = -3.5 - cloudPart * 5.8;
        cloudsR.position.x = 3.5 + cloudPart * 5.8;

        // 26 golden 3D steps unfold section-by-section soaring straight into the sky!
        steps.forEach((step, i) => {
          const startAt = 3.85 + i * 0.145;
          const u = r ? Number(t >= 4.2) : ease(t, startAt, startAt + 0.62);
          step.visible = u > 0.01;
          step.position.set(0, i * 0.62 - (1 - u) * 0.95, -i * 0.72);
          step.scale.set(0.25 + 0.75 * u, u, u);
        });
        for (let i = 0; i < 48; i++) {
          const prog = ((m * 0.22 + i * 0.19) % 1);
          const vis = t > 4.2 && !r ? 1 : 0;
          tmp.position.set(Math.sin(i * 3.7 + m * 1.4) * 2.4, prog * 16.5, -prog * 18.0 + Math.cos(i) * 1.2);
          tmp.scale.setScalar(vis * Math.sin(prog * Math.PI) * 1.25);
          tmp.rotation.set(m + i, m * 1.5, i);
          tmp.updateMatrix();
          stairMotes.setMatrixAt(i, tmp.matrix);
        }
        stairMotes.instanceMatrix.needsUpdate = true;

        // Tiny Gary at the foot of the monumental Sun-Dial staring up in pure wonder!
        garyWrap.position.set(-1.35, 0.06, 2.35);
        garyWrap.scale.setScalar(0.68);
        garyWrap.rotation.y = Math.PI - 0.32;
        actor.act(
          { pose: 'idleBreath', time: m },
          r,
          { pose: 'realise', time: t - 5.2 },
          ease(t, 5.2, 6.0),
        );
        actor.rig.head.rotation.x = -0.58 * ease(t, 3.8, 5.5);

        // Sweeping monumental camera: establish tiny Gary & rings -> soar dramatically upward along the unfolding staircase!
        const soar = r ? Number(t >= 5.2) : ease(t, 4.35, 8.95);
        const rx = rumble * Math.sin(m * 47);
        const ry = rumble * Math.cos(m * 39);
        shot(
          -0.25 * (1 - soar) + rx,
          2.25 + soar * 9.8 + ry,
          0.2 - soar * 9.2,
          10.8 + soar * 3.6,
          -0.18 + soar * 0.34,
          0.14 - soar * 0.18,
        );
      } else if (t < 15.0) {
        // ---- SHOT 2 (9–15s): Comically Mundane "HEAVEN HR · STAFF ONLY" Office Door ----
        crown.visible = false;
        doorway.visible = true;
        garyWrap.visible = true;
        garyWrap.scale.setScalar(1.0);

        const climb = ease(t, 9.2, 10.65);
        const knock = pulse(t, 10.95, 11.2, 12.05, 12.35);
        const lookL = pulse(t, 12.35, 12.65, 12.85, 13.1);
        const lookR = pulse(t, 12.85, 13.15, 13.3, 13.55);
        const grab = ease(t, 13.4, 13.82);
        const open = ease(t, 13.85, 14.65);

        // Gary climbs the last golden steps slightly left-of-center so HEAVEN HR / STAFF ONLY plaque stays 100% readable!
        garyWrap.position.set(-0.42 + 0.12 * open, 0.16 - 0.48 * (1 - climb), 1.48 - 1.65 * climb - 0.14 * open);
        garyWrap.rotation.y = Math.PI - 0.28;
        actor.act(
          t < 10.8
            ? { pose: 'idleBreath', time: m }
            : t < 12.4
              ? { pose: 'knockDoor', time: t - 10.95 }
              : t < 13.4
                ? { pose: 'headTiltCurious', time: t - 12.4 }
                : { pose: 'reach', time: t - 13.4 },
          r,
        );
        if (climb < 0.99 && !r) {
          const st = Math.sin(t * 10) * 0.48;
          actor.rig.hipL.rotation.x = st;
          actor.rig.hipR.rotation.x = -st;
        }
        if (knock > 0.1) {
          actor.rig.head.rotation.x = -0.06;
        }
        actor.rig.head.rotation.y += (lookR - lookL) * 0.55;
        actor.rig.head.rotation.z += open * 0.22;

        // Brass lever turns down as Gary grabs it -> ordinary office door swings smoothly inward — UNLOCKED!
        actor.rig.shoulderR.rotation.x -= 0.48 * grab;
        doorHandle.rotation.z = -0.45 * pulse(t, 13.65, 13.85, 14.05, 14.35);
        doorPivot.rotation.y = open * 0.68;
        // Subtle fluorescent hum flicker (disabled in Reduced Motion)
        fluor.material.emissiveIntensity = r ? 0.7 : 0.68 + 0.08 * Math.sin(m * 28);

        const push = r ? Number(t >= 13.4) : ease(t, 10.5, 14.6);
        shot(0.14, 1.32 + 0.08 * (1 - push), -0.55, 5.1 - 0.85 * push, 0.34 - 0.08 * push, 0.05);
      } else {
        // ---- SHOTS 3, 4 & 5 (15–35s): Crisis Upstairs -> Janet's Decision -> Final Authorisation ----
        office.setStage(4, t - 15, r);
        const alarmFade = 1 - ease(t, 20.85, 22.05);
        const lampWarm = ease(t, 21.0, 22.4);
        // Smooth 0.9 Hz pulse during Shot 3 (NO rapid strobing! Static warm glow in Reduced Motion)
        crisisLight.intensity = alarmFade * (r ? 1.8 : 1.5 + 1.1 * Math.sin((t - 15) * 5.6));
        warmLamp.intensity = lampWarm * 2.4;

        // Auditor reacts urgently to security breach in Shot 3, then departs for Shot 4-5 quiet moment
        auditor.root.visible = t < 21.2;
        auditor.act('paperwork', t - 15, r);
        auditor.root.position.set(-2.35 + 0.45 * Math.sin(m * 1.4) * alarmFade, 0.25, -0.75);

        // Termination directive slides boldly into view above desk clutter in Shot 3, rests beside Gary's photo in Shot 4
        const orderSlide = ease(t, 16.0, 16.95);
        termOrder.visible = t >= 15.8 && t < 27.3;
        termOrder.position.set(0.05, 0.34, 0.65 + 0.78 * orderSlide);
        termOrder.rotation.z = -0.03;

        firstPhoto.visible = t < 31.8;
        caseOneFile.visible = t < 31.8;
        rescueStack.visible = stackTag.visible = t < 31.8;

        // Shot 4 (21–27s): Janet's quiet, unhurried emotional turn — eyes, breath, shoulders drop, headset comes off!
        const quiet = ease(t, 21.2, 22.4);
        const lookPhoto = pulse(t, 24.5, 25.0, 25.4, 25.9);
        const lookDoor = pulse(t, 25.5, 25.95, 26.2, 26.65);
        const headsetOff = ease(t, 25.9, 26.75);
        const drawerOpen = ease(t, 27.15, 28.95);
        const slideSeals = ease(t, 29.35, 31.35);
        const ringRise = ease(t, 32.15, 34.45);

        // Carry Janet's headset smoothly in her right hand from her ear down onto the desk!
        janet.headset.visible = headsetOff < 0.16;
        deskHeadset.visible = headsetOff >= 0.16 && t < 31.8;
        if (deskHeadset.visible) {
          const carry = ease(headsetOff, 0.16, 0.92);
          deskHeadset.position.set(
            lerp(0.46, 0.62, carry),
            lerp(1.02, 0.08, carry) + Math.sin(carry * Math.PI) * 0.14,
            lerp(0.22, 1.18, carry),
          );
          deskHeadset.rotation.set(
            lerp(0.08, Math.PI / 2 - 0.15, carry),
            lerp(0, 0.25, carry),
            lerp(0, 0.45, carry),
          );
        }

        if (t < 21.0) {
          janet.root.position.y = 0;
          janet.act('nervous', t - 15, 4, r, { look: -0.25, raise: 0.2 });
        } else if (t < 27.0) {
          // Deeply expressive quiet performance: eyes track photo -> door -> shoulders drop -> hand rests on Case 001 file
          janet.act('sympathy', t - 21.0, 4, r, {
            look: -0.68 * lookPhoto + 0.75 * lookDoor,
            raise: 0,
          });
          // Gentle breath & shoulder lowering
          const settle = ease(t, 24.8, 26.2);
          janet.root.position.y = -0.065 * settle;
          janet.head.rotation.x += 0.14 * quiet - 0.06 * lookDoor;
          // Left hand gently rests on Gary's original Case #001 file
          const restHand = ease(t, 25.1, 26.0);
          janet.left(lerp(-0.42, -0.78, restHand), lerp(0.14, 0.09, restHand), lerp(0.85, 1.42, restHand));
          if (headsetOff > 0.05 && headsetOff < 0.85) {
            janet.right(0.52, lerp(0.95, 0.18, headsetOff), lerp(0.2, 1.12, headsetOff));
          } else {
            janet.right(0.55, 0.12, 1.02);
          }
        } else {
          // Shot 5: Quiet resolve — opens bottom executive drawer & slides all six authorisations forward!
          janet.root.position.y = -0.055;
          janet.act('sympathy', t - 27.0, 4, r, { look: 0, raise: 0 });
          if (t < 29.2) {
            janet.right(0.28, -0.35 + 0.25 * drawerOpen, 1.25 + 0.55 * drawerOpen);
            janet.left(-0.45, 0.12, 1.15);
          } else {
            janet.left(-0.48, 0.14, 1.1 + 0.65 * slideSeals);
            janet.right(0.58, 0.14, 1.1 + 0.65 * slideSeals);
          }
        }
        janet.doc.visible = false;
        janet.stamp.visible = false;
        janet.mug.root.position.set(0.92, 0.012, 0.96);

        // Executive bottom drawer opens smoothly, spilling golden light!
        execDrawer.visible = t >= 27.0 && ringRise < 0.85;
        execDrawer.position.set(0.08, -0.62, 1.32 + 1.18 * drawerOpen);
        drawerGlow.intensity = 2.8 * drawerOpen * (1 - ringRise * 0.5);

        // Six Gleaming Divine Authorisations: inside drawer -> parabolic lift clear of desk lip -> EXACT 6-power ring!
        ringStage.visible = t >= 27.2;
        const stageY = lerp(-0.42, 0.14, slideSeals) + Math.sin(slideSeals * Math.PI) * 0.2 + ringRise * 1.12;
        const stageZ = lerp(2.26, 1.88, slideSeals) + ringRise * 0.78;
        ringStage.position.set(0.08, stageY, stageZ);
        ringStage.rotation.x = lerp(-Math.PI / 2, 0, ringRise);
        ringAura.visible = ringRise > 0.22;
        ringAura.scale.setScalar(0.55 + 0.55 * ringRise);
        ringAura.rotation.z = r ? 0 : m * 0.45;

        seals.forEach((seal, idx) => {
          // Drawer layout: neat 2 rows of 3; Ring layout: EXACT PromotionCeremony hexagonal circle!
          const drawerX = ((idx % 3) - 1) * 0.52;
          const drawerY = (idx < 3 ? 0.26 : -0.26);
          const angle = ((-90 + idx * 60) * Math.PI) / 180;
          // Note: CSS rotate(-90 + idx*60) + translateX(+R) puts idx=0 at top (0, +R), clockwise!
          const ringR = 0.84;
          const ringX = Math.cos(-angle) * ringR;
          const ringY = Math.sin(-angle) * ringR;
          const spread = ease(t, 31.85, 33.85);
          seal.position.set(lerp(drawerX, ringX, spread), lerp(drawerY, ringY, spread), 0.04 * spread);
          const sc = 0.8 + 0.32 * spread;
          seal.scale.setScalar(sc);
        });

        // Camera choreography across Shots 3, 4 & 5!
        if (t < 16.5) {
          // Establish Crisis Upstairs
          shot(-0.35, 1.05, 0.45, 5.45, 0.08, 0.14);
        } else if (t < 21.0) {
          // Push crisply onto TERMINATE GUARDIAN ASSIGNMENT IMMEDIATELY so player reads every word
          const pushOrder = r ? 1 : ease(t, 16.5, 17.6);
          shot(0.05, 0.88 - 0.52 * pushOrder, 1.42, 4.4 - 2.25 * pushOrder, 0.02, 0.25 + 1.12 * pushOrder);
        } else if (t < 22.9) {
          // Shot 4A: Slow intimate hold on Gary's first-day ID photo + gold star sticker
          const drift = r ? 0.5 : ease(t, 21.0, 22.9);
          shot(-1.12, 0.42, 1.28, 2.15 - 0.28 * drift, 0.26, 0.16);
        } else if (t < 24.8) {
          // Shot 4B: Drift across cold chipped mug & towering stack of rescue reports
          const drift = r ? 0.5 : ease(t, 22.9, 24.8);
          shot(lerp(0.85, 1.52, drift), lerp(0.32, 0.72, drift), 1.15, 2.75, -0.14, 0.22);
        } else if (t < 27.0) {
          // Shot 4C: Intimate, quiet close-up on Janet's emotional decision
          const hold = r ? 0.5 : ease(t, 24.8, 27.0);
          shot(0.08, 1.05 - 0.08 * hold, 0.25, 3.05 - 0.32 * hold, 0.04, 0.05);
        } else if (t < 29.4) {
          // Shot 5A: Bottom locked drawer opens with warm golden glow
          const low = r ? 1 : ease(t, 27.0, 28.6);
          shot(0.08, lerp(0.45, -0.35, low), 1.95, 3.15, 0.06, 0.42);
        } else if (t < 32.1) {
          // Shot 5B: Janet slides the six golden authorisations toward the player ("I suppose you'll be needing these.")
          shot(0.08, 0.78, 0.85, 3.95, 0, 0.16);
        } else {
          // Shot 5C: Seamless alignment straight into the glowing 6-power ring with full top/bottom clearance!
          const alignCam = r ? 1 : ease(t, 32.15, 34.45);
          shot(
            0.08,
            lerp(0.62, stageY, alignCam),
            lerp(1.55, stageZ, alignCam),
            lerp(3.85, 4.55, alignCam),
            0,
            lerp(0.32, 0.02, alignCam),
          );
        }
      }
    },
  };
}
