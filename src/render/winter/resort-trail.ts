import * as THREE from 'three';
import { glacier } from '../resort-detail';
import { resort } from '../../sim/levels/resort';
import type { WinterRun } from '../../sim/winter';
import { makeContactShadow } from '../materials';
import { makeBear } from '../models';
import {
  BOX_GEO as cube,
  CONE_GEO as cone,
  DODEC_GEO as rockChip,
  ICO_GEO as snow,
  PLANE_GEO as waterPlaneGeo,
  makeGroup as group,
} from '../mountain-kit';
import {
  abyssMat,
  bubbleMat,
  cherry,
  fangAuroraMat,
  fangDarkMat,
  fangGlowMat,
  fangMidMat,
  frost,
  honey,
  ink,
  mistMat,
  rippleMat,
  shard,
  shape,
  beam,
  splashMat,
  tipWhiteMat,
  vehicle,
  white,
  wood,
  type WinterContext,
} from './materials';

export function buildResortGaps(ctx: WinterContext) {
  const { root, sim, moves } = ctx;
    for (const [a, b, floor] of resort.gaps) {
      const span = b - a;
      const pit = group(root, a, -floor, 0);
      const isRiver = a === resort.river.x;
      const isAurora = a >= 16400;
      const leftLipY = floor - sim.heightAt(a - 18);
      const rightLipY = floor - sim.heightAt(b + 18);

      if (isRiver) {
        // Fast glacial mountain river interior: cobble floor, terraced canyon back-wall ledges,
        // hanging icicles, sunken footbridge/resort wreckage, light shafts, darting fish,
        // racing current streaks, and ceiling foam crests hugging beneath the ice crust.
        const riverH = 580; // river.y = 3880 vs gap floor = 4460
        const bed = new THREE.Mesh(cube, abyssMat);
        bed.position.set(span / 2, -16, -8);
        bed.scale.set(span + 12, 36, 150);
        pit.add(bed);
        const rockCount = Math.max(6, Math.floor(span / 62));
        for (let i = 0; i < rockCount; i++) {
          const rx = (i + .5) * (span / rockCount) + Math.sin(i * 4.1) * 14;
          const rw = 44 + (i % 3) * 18;
          const rh = 28 + ((i * 7) % 3) * 14;
          shape(pit, i % 2 ? ink : 0x355373, rx, rh * .38, (i % 3 - 1) * 26, rw, rh, rw * .85, i * .7, rockChip);
        }
        // Terraced back-wall rocky canyon shelves with hanging under-ice stalactites.
        for (let i = 0; i < 3; i++) {
          const sx = 90 + i * (span - 180) / 2;
          const sy = 185 + (i % 2) * 155;
          shape(pit, 0x1c3d5c, sx, sy, -48, 128 + (i % 2) * 34, 24, 26, i % 2 ? -.09 : .08, rockChip);
          for (let k = 0; k < 2; k++) {
            const st = new THREE.Mesh(shard, fangMidMat);
            st.position.set(sx + (k - .5) * 44, sy - 26, -44);
            st.scale.set(13, 38 + k * 14, 11);
            st.rotation.z = Math.PI;
            pit.add(st);
          }
        }
        // Slapstick sunken river wreckage behind z = -30 (callback to collapsing bridge uphill!).
        const plank = group(pit, span * .36, 26, -34);
        shape(plank, wood, 0, 12, 0, 92, 10, 22, .22);
        shape(plank, 0x7a4b2a, -18, 22, 2, 14, 26, 12, -.48);
        shape(plank, honey, 32, 18, 10, 22, 6, 6, .5);
        // Jammed pine log wedged between boulders on the right side.
        const log = group(pit, span * .72, 42, -32);
        shape(log, 0x5c3a22, 0, 0, 0, 118, 20, 20, -.32);
        shape(log, 0x1f6d6c, -36, 12, 6, 28, 18, 14, .4, cone);
        // Lost yellow ski pole + red barrel resting on the cobble bed.
        const lostPole = group(pit, span * .52, 24, -30);
        beam(lostPole, honey, -26, -8, 26, 24, 0, 4.5);
        shape(lostPole, ink, 16, 15, 0, 15, 15, 5, .45, snow);
        const barrel = group(pit, span * .18, 30, -34);
        shape(barrel, cherry, 0, 0, 0, 34, 42, 32, .62);
        shape(barrel, ink, 0, 8, 0, 36, 5, 34, .62);
        shape(barrel, ink, 0, -8, 0, 36, 5, 34, .62);
        // Diagonal sunlit caustic shafts slicing down through the center ice fracture.
        for (const [lx, rot, w] of [[span * .44, -.24, 88], [span * .62, -.19, 62]] as const) {
          const shaft = new THREE.Mesh(waterPlaneGeo, mistMat);
          shaft.position.set(lx, riverH * .54, -22);
          shaft.scale.set(w, riverH * .94, 1);
          shaft.rotation.z = rot;
          pit.add(shaft);
        }
        // Horizontal current ribbons streaking downstream (proves it's a rushing river!).
        const currents = Array.from({ length: 7 }, (_, i) => {
          const m = new THREE.Mesh(waterPlaneGeo, rippleMat);
          m.scale.set(58 + (i % 3) * 34, 4 + (i % 2) * 2.5, 1);
          pit.add(m);
          return { m, y: 120 + (i * 68) % 390, z: (i % 2 ? -14 : 14) - 8, spd: .42 + (i % 3) * .16, off: i / 7 };
        });
        // Small school of darting fish silhouettes holding against the river current.
        const fishSchool = Array.from({ length: 6 }, (_, i) => {
          const fg = group(pit, span * .5, 220 + (i % 3) * 65, -26 - (i % 2) * 10);
          shape(fg, 0x0f2f4a, 0, 0, 0, 22, 10, 6, 0, snow);
          shape(fg, 0x0f2f4a, -13, 0, 0, 12, 12, 3, Math.PI / 2, shard);
          return { fg, baseX: 70 + (i * 64) % (span - 140), baseY: 165 + (i % 3) * 72 + (i > 2 ? 140 : 0), phase: i * 1.4 };
        });
        // Rising/sweeping bubbles carried downstream + compact foam crests hugging under the ice ceiling.
        const bubbles = Array.from({ length: 8 }, (_, i) => {
          const m = new THREE.Mesh(snow, bubbleMat);
          m.scale.setScalar(5 + (i % 3) * 3.5);
          pit.add(m);
          return { m, off: i / 8, lane: (i % 3 - 1) * 16 };
        });
        const foam = Array.from({ length: 6 }, (_, i) => {
          const m = new THREE.Mesh(snow, splashMat);
          m.scale.set(36 + (i % 3) * 14, 10, 22);
          pit.add(m);
          return m;
        });
        moves.push((_s, t, x) => {
          pit.visible = x > a - 1300 && x < b + 1300;
          if (!pit.visible) return;
          currents.forEach((c) => {
            const p = (t * c.spd + c.off) % 1;
            c.m.position.set(14 + p * (span - 28), c.y + Math.sin(t * 4 + c.off * 9) * 8, c.z);
          });
          fishSchool.forEach((f) => {
            const swim = Math.sin(t * 2.1 + f.phase) * 34;
            f.fg.position.set(f.baseX + swim, f.baseY + Math.cos(t * 3.2 + f.phase) * 10, f.fg.position.z);
            f.fg.rotation.y = Math.cos(t * 2.1 + f.phase) > 0 ? 0 : Math.PI;
          });
          bubbles.forEach((bu) => {
            const p = (t * .55 + bu.off) % 1;
            bu.m.position.set(22 + p * (span - 44), 60 + p * (riverH - 85) + Math.sin(t * 6 + bu.off * 11) * 10, bu.lane);
          });
          foam.forEach((m, i) => {
            const p = ((t * .65 + i / foam.length) % 1);
            m.position.set(24 + p * (span - 48), riverH - 22 + Math.sin(t * 7 + i * 2) * 4, (i % 2 ? 16 : -16));
          });
        });
        continue;
      }

      // Deep dark abyss slab so the crevasse bottom reads as genuinely ominous and bottomless.
      const abyss = new THREE.Mesh(cube, abyssMat);
      abyss.position.set(span / 2, -18, -6);
      abyss.scale.set(span + 24, 48, 175);
      pit.add(abyss);

      const addFang = (
        x: number,
        y: number,
        z: number,
        w: number,
        h: number,
        tilt: number,
        mat: THREE.Material,
        tip = false,
        cluster = false,
      ) => {
        const m = new THREE.Mesh(shard, mat);
        m.position.set(x, y + Math.cos(tilt) * h * .5, z);
        m.scale.set(w, h, w * .92);
        m.rotation.set(0, x * .13 + z * .07, tilt);
        pit.add(m);
        if (tip) {
          const cap = new THREE.Mesh(shard, tipWhiteMat);
          cap.position.set(x - Math.sin(tilt) * h * .72, y + Math.cos(tilt) * h * .72, z);
          cap.scale.set(w * .42, h * .34, w * .42);
          cap.rotation.set(0, x * .13 + z * .07, tilt);
          pit.add(cap);
        }
        if (cluster) {
          // Asymmetric sidekick crystal bud emerging from the base of the main spire
          const side = (Math.floor(x) % 2 === 0 ? 1 : -1);
          const subH = h * 0.56;
          const subTilt = tilt + side * 0.28;
          const sub = new THREE.Mesh(shard, mat);
          sub.position.set(x + side * w * 0.36, y + Math.cos(subTilt) * subH * 0.46, z + side * 8);
          sub.scale.set(w * 0.62, subH, w * 0.58);
          sub.rotation.set(0.08 * side, x * 0.2, subTilt);
          pit.add(sub);
        }
      };

      // Stepped glacial ice ledges & frost shelves breaking up the vertical crevasse walls.
      for (const [side, lipY] of [
        [-1, leftLipY],
        [1, rightLipY],
      ] as const) {
        const wx = side < 0 ? 18 : span - 18;
        for (let k = 0; k < 2; k++) {
          const ly = Math.min(lipY - 70, 72 + k * 102);
          if (ly < 50) continue;
          const ledge = new THREE.Mesh(rockChip, k === 0 ? fangDarkMat : fangMidMat);
          ledge.position.set(wx, ly, (k === 0 ? -18 : 14) * side);
          ledge.scale.set(46 + k * 10, 26, 54);
          ledge.rotation.set(0.1, side * 0.5, side * -0.18);
          pit.add(ledge);
        }
      }

      // Leave low saddles in front of the wrecks. A dark distant face anchors each
      // fan so the luminous points stay distinct even at the bottom of Last Chair.
      const fans = Math.max(3, Math.round(span / 170));
      for (let i = 0; i < fans; i++) {
        const x = (i + .5) * span / fans;
        const h = 106 + Math.sin(a + i * 4.7) * 62;
        const tilt = Math.sin(i * 2.4) * .3;
        addFang(x, -8, -68, 92, h + 40, tilt, fangDarkMat, false, true);
        addFang(x - 24, -6, -31, 48, h, tilt + .26, fangMidMat, false, true);
        addFang(x + 21, -4, -19, 32, h * .78, tilt - .23, isAurora ? fangAuroraMat : fangGlowMat, true);
        addFang(x - 12, -4, 43, 39, 32 + (i % 3) * 9, .28, fangMidMat, false, true);
      }

      // Giant inward-leaning ice spears jutting out of both vertical chasm walls like open jaws.
      for (let k = 0; k < 2; k++) {
        const wyL = Math.min(leftLipY - 90, 95 + k * 105);
        const wyR = Math.min(rightLipY - 90, 95 + k * 105);
        if (wyL > 65) addFang(14, wyL, k ? -22 : 16, 30, 88 + k * 18, -1.05, isAurora ? fangAuroraMat : fangGlowMat, true);
        if (wyR > 65) addFang(span - 14, wyR, k ? 18 : -20, 30, 88 + k * 18, 1.05, isAurora ? fangAuroraMat : fangGlowMat, true);
      }

      glacier(pit, span, leftLipY, rightLipY);

      // Slapstick ski-resort wreckage skewered among the spires (unique storytelling per crevasse!).
      if (a === 3340) {
        // Dead Man's Gap: crumpled old sled + snapped skis & impaled beanie.
        const oldSled = vehicle(pit, 'sled');
        oldSled.position.set(span * .44, 68, 12);
        oldSled.rotation.set(.2, .3, -.62);
        shape(pit, cherry, span * .66, 98, 8, 14, 72, 5, .38);
        shape(pit, honey, span * .69, 92, 12, 12, 64, 5, -.25);
        shape(pit, cherry, span * .28, 122, 10, 22, 18, 20, .3, snow);
      } else if (a === resort.liftGapX) {
        // Last Chair chasm: two wrecked old chairlift seats wedged in the abyss!
        for (const [frac, ang] of [[.34, -.72], [.72, .85]] as const) {
          const wreckedChair = vehicle(pit, 'chair');
          wreckedChair.scale.setScalar(.86);
          wreckedChair.position.set(span * frac, 37, 8);
          wreckedChair.rotation.set(.15, .2, ang);
        }
      } else if (a === 11340) {
        // Black Diamond & Halfpipe: snapped snowboard jammed nose-first into the ice fangs.
        const stuckBoard = vehicle(pit, 'board');
        stuckBoard.position.set(span * .42, 82, 10);
        stuckBoard.rotation.set(.18, .35, -1.12);
      } else if (a === resort.bridgeGapX) {
        // Crumbling bridge pit: splintered bridge planks wedged across the teeth.
        for (let k = 0; k < 4; k++) {
          shape(pit, k % 2 ? wood : honey, span * (.25 + k * .17), 62 + (k % 2) * 28, (k - 1.5) * 14, 74, 10, 14, (k % 2 ? .42 : -.38));
        }
      }

      // Warning flag posts on both cliff lips.
      for (const x of [a - 22, b + 22]) {
        const post = group(pit, x - a, floor - sim.heightAt(x), -18);
        shape(post, ink, 0, 28, 0, 6, 60, 6);
        for (const y of [20, 38, 56]) shape(post, honey, 0, y, 0, 8, 9, 8);
        shape(post, cherry, 13, 54, 0, 19, 30, 6, -Math.PI / 2, cone);
      }

      // Slowly rising cold crevasse mist drifting up between the fangs.
      const mistCount = Math.min(8, Math.max(4, Math.floor(span / 110)));
      const mists = Array.from({ length: mistCount }, (_, i) => {
        const m = new THREE.Mesh(snow, mistMat);
        m.scale.set(62 + (i % 3) * 24, 24 + (i % 2) * 10, 38);
        pit.add(m);
        return m;
      });
      moves.push((_s, t, x) => {
        pit.visible = x > a - 1300 && x < b + 1300;
        if (!pit.visible) return;
        mists.forEach((m, i) => {
          const cycle = (t * .22 + i / mists.length) % 1;
          m.position.set(
            ((i + .5) / mists.length) * span + Math.sin(t * .9 + i * 2.1) * 28,
            34 + cycle * 135,
            (i % 2 ? 26 : -24),
          );
          const s = Math.sin(cycle * Math.PI);
          m.scale.y = Math.max(1, (22 + (i % 2) * 10) * (.5 + s * .8));
        });
      });
    }

}

export function buildResortProps(ctx: WinterContext, w: WinterRun) {
  const { root, sim, moves } = ctx;
    let hutIdx = 0;
    for (const p of w.props) {
      const hut = p.kind === 'hut', tree = p.kind === 'tree' || p.kind === 'scenery', gate = p.kind === 'gate';
      const node = group(root, p.x, -sim.heightAt(p.x), p.kind === 'scenery' ? -145 : hut ? -86 : -12);
      if (p.kind === 'bear') {
        const bear = makeBear('polar');
        bear.root.scale.setScalar(37);
        bear.root.position.y = 24;
        node.add(bear.root);
        // Subtle frosty breath puffs drifting off the patrolling polar bear's snout.
        const breath = Array.from({ length: 2 }, () => shape(node, white, 0, 0, 14, 1, 1, 1, 0, snow));
        moves.push((_s, t, x, alpha) => {
          const age = t - p.broken / 1000;
          const px = THREE.MathUtils.lerp(p.previousX, p.x, alpha);
          node.visible = Math.abs(px - x) < 1300 && (p.broken < 0 || age < .46 && !p.packed);
          if (!node.visible) return;
          node.position.set(px, -sim.heightAt(px), -12);
          if (p.broken >= 0) {
            node.rotation.z = -age * 3.4;
            node.scale.y = Math.max(.02, 1 - age * 2.1);
            breath.forEach(b => { b.visible = false; });
            return;
          }
          node.rotation.z = 0;
          node.scale.y = 1;
          const face = p.dir;
          bear.root.rotation.y = face > 0 ? -.35 : Math.PI + .35;
          const ground = -sim.slopeAt(px);
          bear.root.rotation.z = face > 0 ? ground : -ground;
          bear.legs.forEach((l, i) => { l.rotation.z = Math.sin(t * 7 + (i % 2 ? Math.PI : 0)) * .36; });
          bear.body.position.y = Math.abs(Math.sin(t * 7)) * .04;
          bear.head.rotation.z = Math.sin(t * 3.5) * .06;
          breath.forEach((b, i) => {
            const u = (t * .8 + i * .5 + p.x * .01) % 1;
            b.visible = u < .72;
            if (!b.visible) return;
            const k = u / .72;
            b.position.set(face * (44 + k * 28), 38 + k * 14, 14);
            b.scale.setScalar((4 + 9 * Math.sin(k * Math.PI)) * (1 - k * .45));
          });
        });
        continue;
      }
      if (p.kind === 'rock') {
        shape(node, ink, 0, 30, 0, 82, 84, 70, .2, rockChip);
        shape(node, 0x596780, 5, 36, 6, 69, 69, 58, -.45, rockChip);
        for (const side of [-1, 1]) shape(node, 0x414d65, side * 28, 10, 10, 31, 34, 35, side * .4, rockChip);
        beam(node, ink, 14, 55, 6, 42, 31, 3);
        beam(node, ink, 6, 42, 17, 34, 31, 3);
        shape(node, white, 0, 58, 0, 64, 25, 60, .15, snow);
        for (const side of [-1, 1]) shape(node, cherry, 0, 34, 35, 40, 7, 6, side * .75);
      } else if (p.kind === 'branch') {
        shape(node, wood, 0, 51, -55, 19, 108, 19);
        shape(node, wood, 0, 94, 0, 16, 16, 112);
        shape(node, white, 0, 104, 0, 19, 7, 112);
        shape(node, cherry, 0, 94, 52, 24, 17, 11);
      } else if (hut) {
        // Sequential silhouette cycling guarantees neighboring Snowball Valley cabins never repeat.
        const variant = hutIdx++ % 4;
        const slope = sim.slopeAt(p.x);
        const slopeAng = -Math.atan(slope);
        const wallColor = [0x8b4d32, 0x6b5240, 0x7b6a58, 0x5d4a44][variant];
        const awningColor = [cherry, 0x1e7d74, 0xd46b2c, 0x2f6da3][variant];
        const roofTrimColor = [ink, 0x2a3f57, 0x3b3544, 0x2c3442][variant];
        const footW = [104, 148, 86, 114][variant];
        // Deep stone foundation + corner quoins extending well below any downhill corner (never hovers).
        const baseMesh = shape(node, 0x3b4d63, 0, -40, -2, footW + 10, 86, 104);
        baseMesh.castShadow = true;
        for (const sx of [-1, 1]) {
          shape(node, 0x2b3a4d, sx * (footW * 0.5 + 3), -24, 49, 10, 56, 7);
        }
        // Upper level water-table band tucked directly into the siding + slope-aligned cap slab.
        shape(node, 0x52657d, 0, 1, 50, footW + 11, 8, 6);
        shape(node, 0x6c8099, 0, -3 - Math.abs(slope) * 4, 51, footW + 14, 10, 8, slopeAng);
        // Sculpted snow-drift skirt hugging the front & both sides, pitched along the hillside.
        const skirt = group(node, 0, -2, 0);
        skirt.rotation.z = slopeAng;
        for (const [mx, my, mz, mw, mh, md] of [
          [0, -2, 54, footW * 0.68, 18, 28],
          [-footW * 0.42, 0, 44, 44, 22, 42],
          [footW * 0.42, 0, 44, 44, 22, 42],
          [0, -6, 66, footW * 0.42, 10, 26],
        ] as const) {
          shape(skirt, white, mx, my, mz, mw, mh, md, 0, snow);
        }
        // Small wooden doorstep & shoveled front entry pad tying the doorway visually to the trail.
        shape(skirt, 0x6b452c, variant === 1 ? -26 : variant === 3 ? -22 : 0, 2, 54, 30, 6, 14);
        shape(skirt, 0xdcf0fa, variant === 1 ? -26 : variant === 3 ? -22 : 0, -1, 68, 26, 4, 24);
        // Sloped ground contact shadow under the hut base so it feels firmly planted.
        const shadow = makeContactShadow(1, 0.48);
        shadow.position.set(0, -1, 54);
        shadow.rotation.set(-Math.PI / 2, 0, slopeAng, 'ZYX');
        shadow.scale.set(footW * 1.18, 42, 1);
        node.add(shadow);
        let chimX = 33, chimTop = 148;
        if (variant === 0) {
          // Variant 0: Tall narrow A-frame alpine chalet with triangular loft window & front balcony rail.
          shape(node, wallColor, 0, 42, 0, 96, 86, 94);
          shape(node, wallColor, 0, 92, 0, 56, 48, 92);
          for (const sign of [-1, 1]) {
            shape(node, roofTrimColor, sign * 30, 82, 0, 14, 152, 116, sign * .4);
            shape(node, white, sign * 34, 86, 0, 12, 150, 118, sign * .4);
          }
          shape(node, honey, 0, 92, 48, 32, 34, 4);
          shape(node, roofTrimColor, 0, 92, 51, 3, 34, 3);
          shape(node, roofTrimColor, 0, 28, 48, 24, 58, 6);
          shape(node, roofTrimColor, 0, 62, 56, 62, 6, 14);
          for (const bx of [-24, -8, 8, 24]) shape(node, roofTrimColor, bx, 69, 61, 3, 14, 3);
          shape(node, roofTrimColor, 0, 76, 61, 62, 3, 4);
          chimX = 24; chimTop = 160;
          shape(node, 0x4b5c72, chimX, 130, -22, 18, 48, 20);
          shape(node, white, chimX, 154, -22, 24, 7, 25);
        } else if (variant === 1) {
          // Variant 1: Wide log lodge with offset covered porch awning, stacked firewood, & twin glowing windows.
          shape(node, wallColor, 0, 38, 0, 144, 80, 98);
          for (const sign of [-1, 1]) {
            shape(node, roofTrimColor, sign * 42, 92, 0, 96, 16, 118, -sign * .34);
            shape(node, white, sign * 42, 102, 0, 96, 13, 120, -sign * .34);
          }
          shape(node, roofTrimColor, -26, 26, 50, 26, 54, 5);
          shape(node, awningColor, -26, 58, 56, 46, 8, 18);
          shape(node, white, -26, 63, 56, 48, 5, 19);
          for (const wx of [18, 50]) {
            shape(node, honey, wx, 42, 50, 22, 26, 4);
            shape(node, roofTrimColor, wx, 42, 53, 3, 26, 3);
            shape(node, roofTrimColor, wx, 42, 53, 22, 3, 3);
          }
          // Stacked firewood rack tucked on left end.
          for (let li = 0; li < 3; li++) shape(node, li % 2 ? 0x8f5d34 : 0x5c3a22, -60, 10 + li * 10, 50, 22, 8, 10);
          chimX = -48; chimTop = 136;
          shape(node, 0x4b5c72, chimX, 112, -22, 20, 42, 20);
          shape(node, white, chimX, 133, -22, 25, 7, 25);
        } else if (variant === 2) {
          // Variant 2: Compact ski-patrol ticket kiosk with steep hip roof & big glowing service counter window.
          shape(node, wallColor, 0, 34, 0, 82, 72, 82);
          shape(node, roofTrimColor, 0, 90, 0, 108, 46, 104, 0, cone);
          shape(node, white, 0, 98, 0, 94, 34, 92, 0, cone);
          shape(node, honey, 0, 42, 42, 54, 28, 4);
          shape(node, roofTrimColor, 0, 42, 45, 3, 28, 3);
          shape(node, awningColor, 0, 62, 49, 64, 9, 16);
          shape(node, white, 0, 67, 49, 66, 5, 17);
          // Ski-patrol red cross badge above the counter awning.
          shape(node, white, 0, 21, 43, 18, 18, 3);
          shape(node, cherry, 0, 21, 45, 12, 4, 2);
          shape(node, cherry, 0, 21, 45, 4, 12, 2);
          chimX = 20; chimTop = 128;
          shape(node, 0x4b5c72, chimX, 108, -16, 14, 34, 16);
        } else {
          // Variant 3: Clockhouse gable chalet with side bay bump-out, stone chimney, & eaves icicles.
          shape(node, wallColor, -6, 46, 0, 106, 94, 98);
          shape(node, 0x705846, 48, 34, 2, 28, 68, 72);
          for (const sign of [-1, 1]) {
            shape(node, roofTrimColor, -6 + sign * 30, 104, 0, 78, 15, 116, -sign * .48);
            shape(node, white, -6 + sign * 30, 113, 0, 78, 12, 118, -sign * .48);
          }
          shape(node, roofTrimColor, 50, 72, 2, 36, 10, 78, -.28);
          shape(node, white, 50, 78, 2, 38, 8, 80, -.28);
          shape(node, honey, 48, 42, 39, 16, 22, 4);
          shape(node, roofTrimColor, -22, 28, 50, 24, 56, 5);
          shape(node, honey, 14, 50, 50, 24, 24, 4);
          // Round illuminated clockface near the peak.
          shape(node, white, -6, 86, 50, 22, 22, 4, 0, snow);
          beam(node, ink, -6, 86, -6, 94, 53, 2.5);
          beam(node, ink, -6, 86, 0, 84, 53, 2.5);
          for (let ic = -2; ic <= 2; ic++) {
            const c = new THREE.Mesh(shard, tipWhiteMat);
            c.position.set(-6 + ic * 22, 86, 58);
            c.scale.set(6, 16 + (ic & 1) * 8, 6);
            c.rotation.z = Math.PI;
            node.add(c);
          }
          chimX = -40; chimTop = 152;
          shape(node, 0x4b5c72, chimX, 126, -22, 20, 46, 22);
          shape(node, white, chimX, 149, -22, 26, 7, 26);
        }
        for (let i = 0; i < 4; i++) {
          const puff = shape(node, white, 0, 0, -22, 1, 1, 1, 0, snow);
          moves.push((_s, t) => {
            if (!node.visible) return;
            const life = (t * .5 + i / 4 + p.x) % 1;
            puff.position.set(chimX - 48 * life * life + Math.sin(t * 3 + i) * 3, chimTop + life * 72, -22);
            puff.scale.setScalar(5 + 17 * Math.sin(life * Math.PI));
          });
        }
      } else if (tree) {
        // Stylized Nordic spruce: tapered trunk + 4 staggered overlapping evergreen tiers with flush draped snow caps.
        const seed = Math.abs(Math.sin(p.x * 0.137));
        const hScale = 0.88 + seed * 0.34;
        const wScale = 0.9 + (Math.abs(Math.cos(p.x * 0.21)) * 0.22);
        const greens = [0x114f54, 0x175f63, 0x1e6f72, 0x28807f];
        // Low snow collar grounding the trunk.
        shape(node, white, 0, 6, 0, 52 * wScale, 14, 46 * wScale, 0, snow);
        shape(node, wood, 0, 36 * hScale, 0, 17, 78 * hScale, 17);
        if (p.kind === 'tree') {
          // Crisp red/white practice-pine band wrapped cleanly around the lower trunk.
          shape(node, cherry, 0, 26, 0, 23, 20, 23);
          shape(node, white, 0, 26, 0, 24.5, 6, 24.5);
        }
        const tiers: readonly [number, number, number][] = [
          [72, 108, 72],
          [104, 88, 66],
          [134, 68, 58],
          [162, 46, 52],
        ];
        tiers.forEach(([ty, tw, th], i) => {
          const jitterX = Math.sin(p.x + i * 2.1) * 4;
          const tilt = Math.cos(p.x * 0.7 + i * 1.4) * 0.045;
          const w = tw * wScale;
          const h = th * hScale;
          const y = ty * hScale;
          shape(node, greens[i], jitterX, y, 0, w, h, w * 0.92, tilt, cone);
          // Flush top snow cap resting on the upper slope (never sideways floating macarons).
          shape(node, white, jitterX, y + h * 0.28, 1.5, w * 0.68, h * 0.44, w * 0.64, tilt, cone);
        });
        node.rotation.z = (seed - 0.5) * 0.07;
      } else {
        const h = gate ? 86 : 37;
        for (const dx of [-25, 25]) shape(node, wood, dx, h / 2, 0, 8, h + 14, 9);
        shape(node, cherry, 0, h, 0, 73, 17, 12);
        for (const dx of [-24, 0, 24]) shape(node, white, dx, h, 7.2, 11, 16.5, 1.6, -.4);
        shape(node, white, 0, h + 10.5, 0, 76, 5, 15);
      }
      if (p.kind === 'tree' || p.kind === 'rock') {
        const pine = p.kind === 'tree';
        const burst = group(root, p.x, -sim.heightAt(p.x), 45);
        const bits = Array.from({ length: 17 }, (_, i) => shape(burst,
          pine ? (i % 3 ? white : frost) : (i % 2 ? honey : 0xfff8a5),
          0, 0, 0, 1, 1, 1, 0, pine ? snow : shard));
        moves.push((_s, t) => {
          const age = t - p.hitAt / 1000;
          burst.visible = age >= 0 && age < (pine ? .95 : .38);
          if (!burst.visible) return;
          bits.forEach((bit, i) => {
            const phase = i * 2.4;
            if (pine) {
              const u = Math.max(0, age - (i % 5) * .04);
              bit.position.set(Math.sin(phase) * (24 + u * 132), 62 + i * 5 + u * (90 + i * 7) - u * u * 610, 0);
              bit.scale.setScalar(bit.position.y > 0 ? (14 + i % 4 * 6) * (1 - u) : 0);
            } else {
              const r = 26 + age * 205;
              bit.position.set(-30 + Math.cos(phase) * r, 35 + Math.sin(phase) * r, 0);
              bit.rotation.z = phase - Math.PI / 2;
              bit.scale.set(6, (1 - age / .38) * (22 + i % 3 * 18), 5);
            }
          });
        });
      }
      moves.push((_s, t, x) => {
        const age = t - p.broken / 1000;
        const hitAge = t - p.hitAt / 1000;
        node.visible = Math.abs(p.x - x) < 1300 && (p.broken < 0 || age < .46 && !p.packed);
        if (!node.visible) return;
        if (p.broken >= 0) {
          node.rotation.z = -age * 3.4;
          node.scale.set(1, Math.max(.02, 1 - age * 2.1), 1);
        } else if (hitAge >= 0 && hitAge < 1.1) {
          if (tree) {
            node.rotation.z = -Math.sin(hitAge * 34) * Math.exp(-hitAge * 4.5) * .26;
            node.scale.set(1, 1, 1);
          } else if (p.kind === 'branch') {
            node.rotation.z = Math.sin(hitAge * 36) * Math.exp(-hitAge * 5) * .32;
            node.scale.set(1, 1, 1);
          } else {
            const jolt = Math.sin(hitAge * 46) * Math.exp(-hitAge * 8.5) * .09;
            node.rotation.z = 0;
            node.scale.set(1 + jolt, 1 - jolt, 1);
          }
        } else {
          node.rotation.z = 0;
          node.scale.set(1, 1, 1);
        }
      });
    }

}
