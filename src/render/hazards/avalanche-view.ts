import * as THREE from 'three';
import type { Avalanche } from '../../sim/hazards';
import { toLen, toX, toY } from '../coords';
import { activeGarys } from '../mountain-kit';
import { makeContactShadow, outline, part, toonRamp } from '../materials';
import { SNOW_LUMP } from '../models/shared';
import type { HazardView } from './view';

const CLOUD_GEO = new THREE.IcosahedronGeometry(1, 1);
const CRACK_SLAB_GEO = new THREE.DodecahedronGeometry(0.75, 0);
const FISSURE_GEO = new THREE.ConeGeometry(0.14, 1.8, 4);
const POLE_GEO = new THREE.CylinderGeometry(0.045, 0.055, 2.25, 6);
const PENNANT_GEO = new THREE.ConeGeometry(0.38, 0.92, 3);
const LUMP_GEO = new THREE.IcosahedronGeometry(0.45, 0);
const STREAK_GEO = new THREE.BoxGeometry(1, 0.06, 0.04);
const TRIGGER_ROCK_GEO = new THREE.DodecahedronGeometry(0.68, 0);
const FRONT_PUFFS = 8;
const VENT_PUFFS = 6;
const PEBBLES = 5;
const WIND_STREAKS = 5;

/**
 * Visible pre-break perched avalanche-trigger boulder + overhanging glacier cornice,
 * 3-beat telegraph (wobble & crack -> boulder breaks loose & slams snowpack -> cornice shears & vents),
 * billowing multi-tier curling snow wave front, lumpy katamari snow masses with
 * contact shadows + distinct diverted-safe state, and a slope-grounded runout powder fan!
 */
export const AVALANCHE_VIEW: HazardView<Avalanche> = {
  follow(av) {
    const object = new THREE.Group();

    // Tall layered overhanging glacier cornice shelf + perched trigger boulder + cyan fault lines + hazard pennant.
    const ridgeGroup = new THREE.Group();
    const shelfBase = part(CRACK_SLAB_GEO, 0x4b6a88, { outline: 0.026, castShadow: true });
    shelfBase.scale.set(2.5, 1.35, 2.0);
    shelfBase.position.set(-0.55, 0.72, -0.45);
    ridgeGroup.add(shelfBase);

    const shelfPivot = new THREE.Group();
    const slabBase = part(CRACK_SLAB_GEO, 0x5c7f9e, { outline: 0.028, castShadow: true });
    slabBase.scale.set(2.9, 1.55, 2.2);
    slabBase.position.set(-0.35, 0.85, -0.35);
    const slabTop = part(SNOW_LUMP, 0xf2fbff, { outline: 0.026, castShadow: true });
    slabTop.scale.set(2.6, 1.05, 1.85);
    slabTop.position.set(-0.08, 1.78, -0.2);
    const lipOverhang = part(SNOW_LUMP, 0xe4f5ff, { outline: 0.02, castShadow: true });
    lipOverhang.scale.set(1.8, 0.68, 1.55);
    lipOverhang.position.set(1.15, 1.62, -0.15);
    lipOverhang.rotation.z = -0.32;
    const fissureMat = new THREE.MeshBasicMaterial({ color: 0x164a78 });
    const fisGlowMat = new THREE.MeshBasicMaterial({ color: 0xc2f5ff, transparent: true, opacity: 0.85 });
    const fisA = new THREE.Mesh(FISSURE_GEO, fissureMat);
    fisA.position.set(0.05, 1.25, 0.95);
    fisA.rotation.z = 0.38;
    const fisB = new THREE.Mesh(FISSURE_GEO, fissureMat);
    fisB.position.set(0.55, 1.0, 0.95);
    fisB.rotation.z = -0.32;
    const fisC = new THREE.Mesh(FISSURE_GEO, fisGlowMat);
    fisC.position.set(0.28, 1.15, 1.02);
    fisC.rotation.z = 0.06;
    shelfPivot.add(slabBase, slabTop, lipOverhang, fisA, fisB, fisC);
    ridgeGroup.add(shelfPivot);

    // Warning pennant post anchored on the back ridge (bends & stays visible as a post-break scar).
    const polePivot = new THREE.Group();
    polePivot.position.set(-0.85, 1.65, -0.45);
    const pole = part(POLE_GEO, 0x3b5068, { outline: 0.018, castShadow: false });
    pole.position.set(0, 1.0, 0);
    const pennant = part(PENNANT_GEO, 0xe63946, { outline: 0.016, emissive: 0x3b0b10, castShadow: false });
    pennant.position.set(0.42, 1.78, 0);
    pennant.rotation.z = -Math.PI / 2;
    polePivot.add(pole, pennant);
    ridgeGroup.add(polePivot);

    // Prominent perched avalanche-trigger boulder resting precariously on the cornice lip before breaking loose!
    const triggerRock = new THREE.Group();
    const rockBody = part(TRIGGER_ROCK_GEO, 0x4b5c74, { outline: 0.028, castShadow: true });
    rockBody.scale.set(1.22, 1.04, 1.08);
    const rockFacet = part(TRIGGER_ROCK_GEO, 0x677c96, { outline: 0.018, castShadow: false });
    rockFacet.scale.set(0.84, 0.72, 0.88);
    rockFacet.position.set(0.24, 0.14, 0.16);
    rockFacet.rotation.set(0.4, 0.5, -0.35);
    const rockCap = part(SNOW_LUMP, 0xf4fbff, { outline: 0.018, castShadow: false });
    rockCap.scale.set(0.76, 0.34, 0.72);
    rockCap.position.set(-0.04, 0.58, 0.04);
    rockCap.rotation.z = -0.14;
    // Crimson/white alpine hazard band painted across the boulder so the eye catches it immediately on approach.
    const rockBand = part(STREAK_GEO, 0xe63946, { outline: false, castShadow: false });
    rockBand.scale.set(0.82, 2.2, 16);
    rockBand.position.set(0.08, 0.02, 0.64);
    rockBand.rotation.z = -0.25;
    triggerRock.add(rockBody, rockFacet, rockCap, rockBand);
    const ROCK_PERCH_X = 0.72;
    const ROCK_PERCH_Y = 2.68;
    triggerRock.position.set(ROCK_PERCH_X, ROCK_PERCH_Y, 0.15);
    ridgeGroup.add(triggerRock);

    // Snow-impact burst puffs where the dislodged trigger boulder slams into the slope at Beat 2.
    const impactMat = new THREE.MeshToonMaterial({
      color: 0xf4fbff,
      emissive: 0x72c8ea,
      emissiveIntensity: 0.25,
      gradientMap: toonRamp,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const impactPuffs = Array.from({ length: 5 }, () => {
      const m = new THREE.Mesh(CLOUD_GEO, impactMat);
      m.visible = false;
      ridgeGroup.add(m);
      return m;
    });

    // Pressurized powder puffs venting out of the spreading crack (Beat 2).
    const ventMat = new THREE.MeshToonMaterial({
      color: 0xeffaff,
      emissive: 0x62b4d8,
      emissiveIntensity: 0.25,
      gradientMap: toonRamp,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
    });
    const vents = Array.from({ length: VENT_PUFFS }, () => {
      const m = new THREE.Mesh(CLOUD_GEO, ventMat);
      m.visible = false;
      ridgeGroup.add(m);
      return m;
    });
    // Warning snow pebbles & icy chips tumbling off the cornice lip (Beat 1 -> 2).
    const pebbles = Array.from({ length: PEBBLES }, (_, i) => {
      const m = part(LUMP_GEO, i % 2 ? 0xd9f2ff : 0x6b8aa8, { outline: 0.016, castShadow: false });
      m.visible = false;
      ridgeGroup.add(m);
      return m;
    });
    // Forward spindrift wind streaks shooting past the ridge during late telegraph.
    const streakMat = new THREE.MeshBasicMaterial({
      color: 0xe8f9ff,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    const streaks = Array.from({ length: WIND_STREAKS }, () => {
      const m = new THREE.Mesh(STREAK_GEO, streakMat);
      m.visible = false;
      ridgeGroup.add(m);
      return m;
    });
    ridgeGroup.visible = true;
    object.add(ridgeGroup);

    // Billowing multi-tier curling snow front + spray crest behind leading edge.
    const frontGroup = new THREE.Group();
    const frontMat = new THREE.MeshToonMaterial({
      color: 0xf4fbff,
      emissive: 0x2a4562,
      emissiveIntensity: 0.25,
      gradientMap: toonRamp,
      transparent: true,
      opacity: 0.92,
    });
    const sprayMat = new THREE.MeshToonMaterial({
      color: 0xd0ecff,
      gradientMap: toonRamp,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    const puffs: THREE.Mesh[] = [];
    for (let i = 0; i < FRONT_PUFFS; i++) {
      const isCrest = i < 4;
      const m = new THREE.Mesh(isCrest ? SNOW_LUMP : CLOUD_GEO, isCrest ? frontMat : sprayMat);
      m.castShadow = i < 3;
      frontGroup.add(m);
      puffs.push(m);
    }
    frontGroup.visible = false;
    object.add(frontGroup);

    // Pool of up to 5 lumpy katamari snow masses with ground contact shadows & clear diverted cue.
    const massSlots: { group: THREE.Group; mat: THREE.MeshToonMaterial; shadow: THREE.Mesh }[] = [];
    for (let i = 0; i < 5; i++) {
      const g = new THREE.Group();
      const mat = new THREE.MeshToonMaterial({
        color: 0xe6f4ff,
        emissive: 0x1a2838,
        emissiveIntensity: 0.2,
        gradientMap: toonRamp,
      });
      const core = new THREE.Mesh(SNOW_LUMP, mat);
      core.castShadow = true;
      core.receiveShadow = true;
      outline(core, 0.028);
      g.add(core);
      for (const [lx, ly, lz, sc] of [
        [0.62, 0.32, 0.24, 0.72],
        [-0.58, -0.28, 0.35, 0.65],
        [0.12, -0.64, -0.22, 0.62],
      ] as const) {
        const lump = part(LUMP_GEO, 0xf2f9ff, { outline: 0.02, castShadow: false });
        lump.position.set(lx, ly, lz);
        lump.scale.setScalar(sc);
        g.add(lump);
      }
      const shadow = makeContactShadow(1, 0.55);
      shadow.visible = false;
      g.visible = false;
      object.add(g, shadow);
      massSlots.push({ group: g, mat, shadow });
    }

    // Slope-grounded runout powder fan at av.def.runoutX.
    const runoutGroup = new THREE.Group();
    const fanMain = part(SNOW_LUMP, 0xecf6ff, { outline: 0.016, castShadow: false });
    fanMain.scale.set(2.5, 0.38, 1.35);
    fanMain.position.y = -0.05;
    const fanBack = part(SNOW_LUMP, 0xd4ebff, { outline: 0.012, castShadow: false });
    fanBack.scale.set(1.65, 0.32, 1.1);
    fanBack.position.set(0.95, 0.02, -0.35);
    runoutGroup.add(fanMain, fanBack);
    object.add(runoutGroup);

    return {
      object,
      update(sim, _dt, t, alpha) {
        // Anchor the cornice & perched trigger rock at av.def.ridgeX so it is visible before triggering and leaves a scar after.
        const ridgeAnchorX = av.state === 'telegraph' ? av.frontX : av.def.ridgeX;
        const ridgeY = toY(sim.terrain.heightAt(ridgeAnchorX));
        const ridgeSlope = sim.slopeAt(ridgeAnchorX);
        const nearRidge = Math.abs(sim.focus.x - ridgeAnchorX) < 1900;
        ridgeGroup.position.set(toX(ridgeAnchorX), ridgeY - 0.14, 0);
        ridgeGroup.rotation.z = -ridgeSlope * 0.42;
        ridgeGroup.visible = nearRidge;

        if (ridgeGroup.visible) {
          if (av.state === 'dormant') {
            // Pre-break perched trigger boulder with readable tension: faint idle creak wobble & occasional snow trickle.
            shelfPivot.visible = true;
            shelfPivot.position.set(0, 0, 0);
            shelfPivot.rotation.z = 0;
            fisA.scale.set(0.55, 0.35, 1);
            fisB.scale.set(0.45, 0.3, 1);
            fisC.scale.set(0.35, 0.28, 1);
            fisGlowMat.opacity = 0.22 + 0.12 * Math.sin(t * 2.8);
            polePivot.rotation.z = -0.1;
            pennant.rotation.y = Math.sin(t * 8.5) * 0.28;
            triggerRock.visible = true;
            const minApproachDist = activeGarys(sim).reduce(
              (min, g) => Math.min(min, Math.abs(g.x - ridgeAnchorX)),
              Infinity,
            );
            const approachBoost = THREE.MathUtils.clamp(1 - minApproachDist / 700, 0, 1);
            const idleTilt = Math.sin(t * (2.6 + approachBoost * 5.2)) * (0.04 + approachBoost * 0.08);
            triggerRock.position.set(ROCK_PERCH_X + idleTilt * 0.25, ROCK_PERCH_Y, 0.15);
            triggerRock.rotation.set(0, 0, -0.12 + idleTilt);
            triggerRock.scale.setScalar(1);
            vents.forEach((v) => { v.visible = false; });
            streaks.forEach((st) => { st.visible = false; });
            impactPuffs.forEach((ip) => { ip.visible = false; });
            // Occasional tiny warning pebbles trickling off the lip as Gary approaches!
            pebbles.forEach((pb, i) => {
              const show = i < 2 && approachBoost > 0.15;
              pb.visible = show;
              if (!show) return;
              const u = (t * 0.55 + i * 0.5) % 1;
              pb.position.set(1.15 + u * 1.6, 1.65 - u * u * 2.1, 0.4);
              pb.scale.setScalar(0.22 * (1 - u * 0.5));
              pb.rotation.set(t * 2 + i, t, -t * 3);
            });
          } else if (av.state === 'telegraph') {
            shelfPivot.visible = true;
            const p = av.telegraphProgress;
            const wobbleBeat = THREE.MathUtils.clamp(p / 0.3, 0, 1);
            const dropBeat = THREE.MathUtils.clamp((p - 0.26) / 0.28, 0, 1);
            const impactBeat = THREE.MathUtils.clamp((p - 0.52) / 0.34, 0, 1);
            const ventBeat = THREE.MathUtils.clamp((p - 0.46) / 0.48, 0, 1);
            const shearBeat = THREE.MathUtils.clamp((p - 0.72) / 0.28, 0, 1);
            const shakeFreq = 34 + p * 38;
            const shakeAmp = 0.05 + p * 0.17;
            ridgeGroup.position.x += Math.sin(t * shakeFreq) * shakeAmp;
            // Beat 1: boulder rocks violently on its perch; Beat 2: tips off & slams slope at p=0.52; Beat 3: rolls into wave!
            triggerRock.visible = p < 0.96;
            if (triggerRock.visible) {
              if (dropBeat <= 0) {
                const rockOsc = Math.sin(t * (26 + wobbleBeat * 24)) * (0.14 + wobbleBeat * 0.24);
                triggerRock.position.set(ROCK_PERCH_X + wobbleBeat * 0.26 + rockOsc * 0.35, ROCK_PERCH_Y + Math.abs(rockOsc) * 0.12, 0.15);
                triggerRock.rotation.set(0, 0, -0.18 - wobbleBeat * 0.32 + rockOsc);
                triggerRock.scale.setScalar(1);
              } else if (p < 0.54) {
                // Parabolic drop off the cornice lip down onto the snowpack ahead!
                const arcX = ROCK_PERCH_X + 0.26 + dropBeat * 1.45;
                const arcY = ROCK_PERCH_Y + dropBeat * 0.38 - dropBeat * dropBeat * 2.72;
                triggerRock.position.set(arcX, arcY, 0.18);
                triggerRock.rotation.set(dropBeat * 0.8, 0, -0.5 - dropBeat * 2.6);
                triggerRock.scale.setScalar(1);
              } else {
                // Bounce & tumble downhill right into the erupting avalanche crest!
                const rollU = (p - 0.54) / 0.42;
                const bounce = Math.abs(Math.sin(rollU * Math.PI * 1.4)) * 0.55 * (1 - rollU * 0.5);
                triggerRock.position.set(ROCK_PERCH_X + 1.71 + rollU * 3.2, 0.34 + bounce - rollU * 0.35, 0.18);
                triggerRock.rotation.set(0.8 + rollU * 1.4, 0, -3.1 - rollU * 5.2);
                triggerRock.scale.setScalar(Math.max(0.25, 1 - rollU * 0.45));
              }
            }
            // Snow-impact burst puffs expanding outward where the trigger rock slammed down!
            impactPuffs.forEach((ip, i) => {
              const show = impactBeat > 0 && impactBeat < 0.98;
              ip.visible = show;
              if (!show) return;
              const spread = (i - 2) * 0.65;
              const sc = (0.45 + impactBeat * 1.15) * (1 - impactBeat * 0.55);
              ip.position.set(ROCK_PERCH_X + 1.65 + spread * (0.4 + impactBeat * 1.3), 0.35 + impactBeat * (1.25 + (i % 2) * 0.5) - impactBeat * impactBeat * 0.5, 0.55 + (i % 2 ? 0.2 : -0.1));
              ip.scale.set(sc * 1.2, sc * 0.85, sc);
              ip.rotation.z = t * 2 + i;
            });
            impactMat.opacity = Math.max(0, 0.85 * (1 - impactBeat));

            // Beat 2->3: cornice leans forward ominously, then shears downward into the wave.
            shelfPivot.rotation.z = -(ventBeat * 0.24 + shearBeat * 0.32);
            shelfPivot.position.set(shearBeat * 0.72, -shearBeat * 0.95, 0);
            fisA.scale.set(0.7 + wobbleBeat * 0.95, 0.45 + wobbleBeat * 1.05, 1);
            fisB.scale.set(0.65 + wobbleBeat * 0.95, 0.4 + wobbleBeat * 1.0, 1);
            fisC.scale.set(0.5 + ventBeat * 1.55, 0.35 + wobbleBeat * 1.25, 1);
            fisGlowMat.opacity = 0.35 + ventBeat * 0.65;
            polePivot.rotation.z = -0.1 - shearBeat * 0.48 + Math.sin(t * 28) * 0.06 * p;
            pennant.rotation.y = Math.sin(t * (20 + p * 24)) * (0.35 + p * 0.48);
            // Venting powder jets hissing out of the fissure.
            vents.forEach((v, i) => {
              v.visible = ventBeat > 0.02;
              if (!v.visible) return;
              const u = (ventBeat * 1.65 + i / VENT_PUFFS) % 1;
              const sc = (0.38 + u * 1.05) * (1 - u * 0.32) * Math.min(1, ventBeat * 1.6);
              v.position.set(0.35 + u * (2.0 + (i % 3) * 0.85), 1.05 + u * (1.6 + (i % 2) * 0.8) - u * u * 0.4, 0.6 + (i % 2 ? 0.35 : -0.15));
              v.scale.set(sc * 1.18, sc * 0.92, sc);
              v.rotation.z = -t * 2.5 + i;
            });
            // Tumbling warning pebbles spilling off the cornice lip ahead of the release.
            pebbles.forEach((pb, i) => {
              const u = Math.max(0, (p * 1.45 - i * 0.14) % 1);
              pb.visible = p > i * 0.08;
              if (!pb.visible) return;
              const sc = (0.28 + (i % 3) * 0.14) * (1 - u * 0.45);
              pb.position.set(1.2 + u * (2.6 + i * 0.4), 1.55 + u * 0.4 - u * u * 3.1, 0.45 + (i % 2 - 0.5) * 0.5);
              pb.scale.setScalar(sc);
              pb.rotation.set(t * 4 + i, t * 2, -t * 6);
            });
            // Wind-pressure spindrift streaks whipping past Gary during late telegraph.
            streaks.forEach((st, i) => {
              st.visible = ventBeat > 0.12;
              if (!st.visible) return;
              const u = (t * 2.4 + i / WIND_STREAKS) % 1;
              st.position.set(1.5 + u * 9.5, 0.65 + (i % 3) * 0.75 + Math.sin(u * Math.PI) * 0.25, 0.35 + (i % 2) * 0.45);
              st.scale.set(1.4 + ventBeat * 2.2, 0.8 + (i % 2) * 0.3, 1);
              st.rotation.z = -ridgeSlope * 0.35;
            });
            ventMat.opacity = Math.min(0.88, ventBeat * 0.92);
            streakMat.opacity = ventBeat * 0.62;
          } else {
            // Post-release sheared scar: exposed rock base + bent warning pennant stay grounded on the ridge.
            shelfPivot.visible = false;
            triggerRock.visible = false;
            polePivot.rotation.z = -0.62;
            pennant.rotation.y = Math.sin(t * 10) * 0.24;
            vents.forEach((v) => { v.visible = false; });
            pebbles.forEach((pb) => { pb.visible = false; });
            streaks.forEach((st) => { st.visible = false; });
            impactPuffs.forEach((ip) => { ip.visible = false; });
          }
        }

        const runoutY = toY(sim.terrain.heightAt(av.def.runoutX));
        const dissAge = av.state === 'dissipated' && Number.isFinite(av.dissipatedAt)
          ? (sim.now - av.dissipatedAt) / 1000
          : -1;
        const dissipating = dissAge >= 0 && dissAge < 1.9;
        runoutGroup.position.set(toX(av.def.runoutX), runoutY - 0.12, -0.35);
        runoutGroup.rotation.z = -sim.slopeAt(av.def.runoutX) * 0.8;
        runoutGroup.visible = av.state !== 'dormant';
        if (runoutGroup.visible) {
          // Swell the runout powder bank smoothly as the avalanche settles into it.
          const settle = av.state === 'dissipated'
            ? (dissAge >= 0 ? Math.min(1, 0.35 + dissAge * 0.7) : 1)
            : 0.45;
          runoutGroup.scale.set(0.75 + settle * 0.4, 0.55 + settle * 0.65, 1);
        }

        const flowing = av.state === 'flowing';
        const emerge = flowing && Number.isFinite(av.flowStartedAt)
          ? THREE.MathUtils.smoothstep((sim.now - av.flowStartedAt) / 1000, 0, 0.45)
          : 1;
        frontGroup.visible = flowing || dissipating;
        if (frontGroup.visible) {
          const diss = dissipating ? Math.min(1, Math.max(0, dissAge / 1.9)) : 0;
          const fade = (1 - diss * diss) * (0.25 + 0.75 * emerge);
          const surgeU = dissipating ? 2.4 * (1 - Math.exp(-dissAge * 2.0)) : 0;
          const fx = toX(av.frontX) + surgeU;
          const energy = Math.min(1, Math.max(0.25, av.frontSpeed / 4.2)) * fade;
          frontMat.opacity = (0.68 + 0.28 * energy) * fade;
          sprayMat.opacity = (0.35 + 0.32 * energy) * fade;
          for (let i = 0; i < puffs.length; i++) {
            const p = puffs[i];
            const isCrest = i < 4;
            const back = (isCrest ? i * 0.68 : (i - 3.5) * 0.92) * (1 + diss * 0.55);
            const px = fx - back;
            const groundH = toY(av.flowY(av.frontX - back * 40));
            const baseLift = (isCrest ? 0.52 + (i % 2) * 0.36 : 1.35 + (i % 3) * 0.42) * emerge;
            const lift = isCrest ? baseLift * (1 - diss * 0.72) : baseLift + diss * 1.15;
            const swell = (isCrest ? 0.92 : 1.18) * (0.85 + 0.25 * Math.sin(t * 12 * (1 - diss * 0.6) + i * 1.5)) * (0.72 + 0.42 * energy) * (1 + diss * 0.32) * (0.4 + 0.6 * emerge);
            p.position.set(px, groundH + lift, isCrest ? -0.18 - (i % 2) * 0.28 : -0.55 - (i % 2) * 0.35);
            p.scale.set(swell * (1.18 + diss * 0.5), swell * Math.max(0.15, 0.88 - diss * 0.45), swell);
            p.rotation.z = -t * (3.8 + i * 0.35) * (1 - diss * 0.7);
          }
        }

        for (let i = 0; i < massSlots.length; i++) {
          const slot = massSlots[i];
          const m = av.masses[i];
          if (!flowing || !m || m.smashed) {
            slot.group.visible = false;
            slot.shadow.visible = false;
            continue;
          }
          slot.group.visible = true;
          const pose = sim.poseBetweenTicks(m.body, alpha);
          const wx = toX(pose.x);
          const wy = toY(pose.y);
          const rU = toLen(m.radius);
          slot.group.position.set(wx, wy, 0.06);
          slot.group.rotation.z = -pose.angle;
          slot.group.scale.setScalar(m.diverted ? rU * 0.88 : rU);
          // Clearly distinguish Gust-diverted safe masses with a frosted-cyan tint & softer silhouette!
          if (m.diverted) {
            slot.mat.color.setHex(0x88e6ff);
            slot.mat.emissive.setHex(0x1b5c78);
            slot.mat.emissiveIntensity = 0.4;
          } else {
            slot.mat.color.setHex(0xf2f9ff);
            slot.mat.emissive.setHex(0x1a2838);
            slot.mat.emissiveIntensity = 0.2;
          }
          const gy = toY(sim.terrain.heightAt(pose.x));
          const clearance = Math.max(0, wy - rU - gy);
          slot.shadow.visible = clearance < 4.5;
          if (slot.shadow.visible) {
            const fade = Math.max(0.25, 1 - clearance / 4.5);
            slot.shadow.position.set(wx, gy + 0.03, 0);
            slot.shadow.rotation.z = -sim.slopeAt(pose.x);
            slot.shadow.scale.set(rU * 1.05 * fade, rU * 0.52 * fade, 1);
          }
        }
      },
      dispose() {
        fissureMat.dispose();
        fisGlowMat.dispose();
        ventMat.dispose();
        streakMat.dispose();
        impactMat.dispose();
        frontMat.dispose();
        sprayMat.dispose();
        for (const slot of massSlots) slot.mat.dispose();
      },
    };
  },
};
