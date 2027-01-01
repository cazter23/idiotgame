import * as THREE from 'three';
import { resort } from '../../sim/levels/resort';
import { WIPEOUT } from '../../sim/config';
import { cableY, type WinterRun } from '../../sim/winter';
import { part } from '../materials';
import {
  BOX_GEO as cube,
  CONE_GEO as cone,
  DODEC_GEO as rockChip,
  ICO_GEO as snow,
  makeGroup as group,
} from '../mountain-kit';
import {
  sparkMat,
  beam,
  chair,
  cherry,
  frost,
  honey,
  ink,
  passenger,
  rideAngle,
  shape,
  shard,
  snowman,
  vehicle,
  white,
  wood,
  type WinterContext,
} from './materials';

export interface PaddleMats {
  mat10?: THREE.MeshBasicMaterial;
  mat2?: THREE.MeshBasicMaterial;
}

export interface ChairGearOptions {
  beaconMat: THREE.MeshBasicMaterial;
  ownedMats: THREE.Material[];
  ownedTexs: THREE.Texture[];
  paddle: PaddleMats;
}

export function buildResortMarkers(ctx: WinterContext) {
  const { root, sim, moves } = ctx;
    for (const r of resort.rides) {
      if (r.kind === 'chair') continue;
      const model = vehicle(root, r.kind);
      model.position.set(r.x, -sim.heightAt(r.x), 0);
      model.rotation.z = -sim.slopeAt(r.x);
      const marker = shape(model, honey, 0, 60, 0, 19, 17, 16, Math.PI, cone);
      moves.push((s, t, x) => {
        model.visible = s.available(r.x) && Math.abs(x - r.x) < 1200;
        marker.position.y = 60 + 5 * Math.sin(t * 5);
      });
    }
    for (const x of resort.rolls) {
      // Sculpted wind-carved snow-roll drift with a perched starter snowball and resort stake.
      const mound = group(root, x + 80, -sim.heightAt(x + 80), 0);
      mound.rotation.z = -sim.slopeAt(x + 80);
      // Soft glacier-blue shadow base tucked along the slope
      shape(mound, 0x9cd6f0, -8, -4, -14, 178, 30, 68, .05, snow);
      shape(mound, frost, 6, 4, -8, 152, 34, 62, -.06, snow);
      // Smooth tapered windward crest sweeping up into a curled snow lip
      shape(mound, white, -38, 6, 6, 86, 28, 56, .16, snow);
      shape(mound, white, 8, 14, 8, 108, 38, 58, -.04, snow);
      shape(mound, white, 54, 5, 6, 72, 24, 52, -.24, snow);
      // Perched starter snowball poised right on the crest
      shape(mound, frost, 16, 36, 10, 44, 42, 42, .25, snow);
      shape(mound, white, 14, 39, 13, 38, 36, 36, -.15, snow);
      // Jaunty red-striped alpine marker stake poking from the back bank
      beam(mound, ink, -52, 6, -46, 56, -24, 5);
      shape(mound, cherry, -47, 46, -24, 16, 12, 6, .12);
      shape(mound, white, -47, 46, -20.5, 16, 4, 2, .12);
      moves.push((s, _t, gx) => { mound.visible = !s.rolled(x) && Math.abs(gx - x) < 1200; });
    }
    // The final gate echoes the race bib colours and frames the last launch.
    const gateX = resort.summitLip - 90;
    const finish = group(root, gateX, -sim.heightAt(gateX), -59);
    for (const side of [-1, 1]) {
      const x = side * 102;
      const foot = sim.heightAt(gateX) - sim.heightAt(gateX + x);
      beam(finish, ink, x, foot, x, 205, 0, 10);
      shape(finish, cherry, x, foot + 32, 0, 22, 74, 22);
      for (const dy of [18, 35]) shape(finish, white, x, foot + dy, 0, 23, 8, 23);
      shape(finish, honey, x, 207, 0, 17, 17, 17, 0, snow);
    }
    shape(finish, cherry, 0, 190.5, 2, 227, 52, 6);
    shape(finish, white, 0, 218, 2, 230, 6, 9);
    shape(finish, ink, 0, 190.5, 4, 210, 40, 4.5);
    for (let i = 0; i < 12; i++) for (let j = 0; j < 2; j++) {
      shape(finish, (i + j) % 2 ? ink : white, (i - 5.5) * 17, 182 + j * 17, 6.5, 17, 17, 4);
    }
    moves.push((_s, _t, x) => { finish.visible = Math.abs(x - gateX) < 1150; });

    for (const x of resort.jumps) {
      const arrow = group(root, x, -sim.heightAt(x) - 2, -36);
      shape(arrow, ink, 0, 39, 0, 5, 84, 6);
      shape(arrow, cherry, 0, 76, 0, 45, 26, 7, .15);
      for (const dx of [-9, 5]) {
        beam(arrow, white, dx - 5, 68, dx + 4, 76, 5, 4);
        beam(arrow, white, dx + 4, 76, dx - 5, 84, 5, 4);
      }
    }

}

export function buildDriftsAndMitten(ctx: WinterContext, w: WinterRun) {
  const { root, sim, moves } = ctx;
    const mitten = group(root);
    shape(mitten, cherry, 0, 0, 0, 12, 22, 14, 0, snow);
    shape(mitten, ink, 0, -9, 0, 11, 5, 13);
    shape(mitten, 0xe4ad53, 0, 13, 0, 21, 7, 12, .3);
    moves.push((_s, t, x) => {
      const drift = w.drifts.find(d => d.tunnel && d.depth > 55 && Math.abs(x - d.x) < 23);
      mitten.visible = !!drift && !w.ride && sim.gary.alive && sim.gary.feetY > sim.heightAt(x) - 25;
      if (drift) mitten.position.set(x + 18, -sim.heightAt(x) + drift.depth + 5 * Math.sin(t * 18), 42);
    });
    for (let di = 0; di < w.drifts.length; di++) {
      const d = w.drifts[di];
      const slope = -sim.slopeAt(d.x);
      const node = group(root, d.x, -sim.heightAt(d.x), 0);
      node.rotation.z = slope;
      // Sculpted overlapping wind-swept snowdrifts rather than tall bulbous pillars.
      const bank = shape(node, 0xa8dbf2, -6, 0, -24, 86, 1, 56, .12, snow);
      const crest = shape(node, white, 4, 0, -14, 78, 1, 42, -.08, snow);
      const apron = shape(node, di % 2 ? white : 0xeef9ff, 2, 0, 26, 74, 1, 24, .06, snow);
      const holeRim = shape(node, white, 0, 12, 34, 48, 28, 10, 0, snow);
      const hole = shape(node, 0x4b7fa3, 0, 10, 39, 36, 22, 10, 0, snow);
      moves.push((_s, _t, x) => {
        node.visible = d.depth > 0 && Math.abs(x - d.x) < 1000;
        // Keep foreground powder waist-deep so Gary and patrolling bears stay clearly visible above the drifts.
        bank.scale.y = d.depth * 0.86;
        bank.position.y = d.depth * 0.22;
        crest.scale.y = d.depth * 0.72;
        crest.position.y = d.depth * 0.26;
        apron.scale.y = d.depth * 0.44;
        apron.position.y = d.depth * 0.12;
        holeRim.visible = hole.visible = d.tunnel && d.depth > 38;
      });
    }

}

export function buildChairAndRiderGear(ctx: WinterContext, opts: ChairGearOptions): THREE.Group {
  const { root, sim, moves } = ctx;
    const cables: THREE.Mesh[] = [];
    for (let i = 0; i < 32; i++) {
      const x = chair.x + i * (chair.end - chair.x) / 32;
      const x2 = x + (chair.end - chair.x) / 32;
      cables.push(beam(root, ink, x, -cableY(x), x2, -cableY(x2), -22, 5));
      beam(root, ink, x, -cableY(x), x2, -cableY(x2), -108, 4);
    }
    for (const x of [chair.x, chair.end]) {
      const base = -sim.heightAt(x);
      beam(root, ink, x, base, x, -cableY(x), -43, 16);
      // Striped crash padding below the ladder keeps the playable chair silhouette clear.
      shape(root, cherry, x, base + 32, -43, 34, 70, 34);
      for (const y of [38, 53]) shape(root, white, x, base + y, -43, 35, 7, 35);
      shape(root, honey, x, -cableY(x), -33, 90, 14, 40);
      for (const dx of [-32, 32]) {
        beam(root, ink, x, -cableY(x) - 48, x + dx, -cableY(x), -43, 6);
        shape(root, ink, x + dx, -cableY(x) + 4, -26, 20, 20, 14, 0, snow);
        shape(root, honey, x + dx, -cableY(x) + 4, -18, 9, 9, 4, 0, snow);
      }
      for (let y = base + 75; y < -cableY(x) - 24; y += 18) shape(root, 0x7495b2, x, y, -33, 21, 4, 5);
    }
    // Blinking red warning beacon atop the far chairlift tower, escalating with cableStress.
    const beaconMat = opts.beaconMat;
    const beacon = new THREE.Mesh(snow, beaconMat);
    beacon.position.set(chair.end, -cableY(chair.end) + 26, -33);
    beacon.scale.setScalar(18);
    root.add(beacon);
    moves.push((s, t, gx) => {
      beacon.visible = Math.abs(gx - chair.end) < 1600;
      if (!beacon.visible) return;
      const freq = 3 + s.cableStress * 18;
      const on = Math.sin(t * freq) > (s.cableStress > 0.3 ? -0.15 : 0.45);
      beaconMat.color.setHex(on ? 0xff3b4c : 0x5c1922);
      beacon.scale.setScalar(on ? 20 + s.cableStress * 10 : 14);
    });
    // Deadpan judge score paddle behind the halfpipe backflip landing ('10' on stomp, '2' on flub).
    if (!opts.paddle.mat10 || !opts.paddle.mat2) {
      const makeScoreTex = (label: string, accent: string) => {
        const c = document.createElement('canvas');
        c.width = 128; c.height = 128;
        const g = c.getContext('2d');
        if (g) {
          g.fillStyle = '#fff6df';
          g.fillRect(0, 0, 128, 128);
          g.strokeStyle = '#151930';
          g.lineWidth = 10;
          g.strokeRect(5, 5, 118, 118);
          g.fillStyle = accent;
          g.font = 'bold 78px Trebuchet MS, Arial, sans-serif';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText(label, 64, 68);
        }
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        opts.ownedTexs.push(tex);
        return tex;
      };
      opts.paddle.mat10 = new THREE.MeshBasicMaterial({ map: makeScoreTex('10', '#168dba') });
      opts.paddle.mat2 = new THREE.MeshBasicMaterial({ map: makeScoreTex('2', '#e63344') });
      opts.ownedMats.push(opts.paddle.mat10, opts.paddle.mat2);
    }
    const paddleMat10 = opts.paddle.mat10;
    const paddleMat2 = opts.paddle.mat2;
    const paddle = group(root, resort.backflipLanding + 115, -sim.heightAt(resort.backflipLanding + 115), -74);
    beam(paddle, ink, 0, 0, 0, 74, 0, 6);
    const paddleCard = new THREE.Mesh(cube, paddleMat10);
    paddleCard.position.set(0, 92, 0);
    paddleCard.scale.set(54, 54, 5);
    paddle.add(paddleCard);
    paddle.visible = false;
    moves.push((s, t) => {
      const res = s.flipResult;
      const age = res ? t - res.at / 1000 : -1;
      paddle.visible = !!res && age >= 0 && age < 3.4;
      if (!paddle.visible || !res) return;
      paddleCard.material = res.score === 10 ? paddleMat10 : paddleMat2;
      const pop = age < 0.25 ? Math.sin((age / 0.25) * Math.PI * 0.5) * 1.15 : 1 + Math.sin(age * 6) * 0.04;
      paddle.scale.setScalar(pop);
      paddle.rotation.z = age < 0.35 ? Math.sin(age * 24) * 0.16 * (1 - age / 0.35) : 0;
    });
    for (let i = 0; i < 3; i++) {
      const seat = vehicle(root, 'chair');
      seat.scale.setScalar(.78);
      if (i === 1) passenger(seat);
      else snowman(seat);
      moves.push((_s, t) => {
        const x = chair.end - ((t * 122 + i * 760) % (chair.end - chair.x));
        seat.position.set(x, -cableY(x) - 90, -90);
        seat.rotation.z = Math.sin(t * 2 + i) * .1;
      });
    }
    const seat = vehicle(root, 'chair');
    const fray = group(seat, 0, WIPEOUT.liftArm, -22);
    const stress = shape(fray, cherry, 0, 0, 14, 1, 1, 1, 0, snow);
    const strands = Array.from({ length: 7 }, (_, i) => beam(fray, i % 2 ? cherry : honey,
      0, 0, (i-3)*10, -15 - i*2, 10, 4));
    // Trolley friction sparks spraying off the pulley wheel while the cable frays.
    const liftSparks = Array.from({ length: 6 }, (_, i) => {
      const m = new THREE.Mesh(shard, sparkMat);
      m.scale.set(5, 16, 4);
      m.visible = false;
      fray.add(m);
      return { m, phase: i / 6 };
    });
    moves.push((s, t, _x, alpha) => {
      const dt = t - s.snappedAt / 1000;
      const detached = Number.isFinite(dt);
      const chairX = THREE.MathUtils.lerp(s.previousChairX, s.chairX, alpha);
      const swing = THREE.MathUtils.lerp(s.previousSwing, s.swing, alpha);
      strands.forEach((wire, i) => { wire.visible = s.cableStress * strands.length > i; });
      stress.scale.setScalar(s.cableStress * (17 + Math.sin(t * 21) * 5));
      fray.rotation.z = Math.sin(t * 30) * s.cableStress * .3;
      const sparking = !detached && s.cableStress > 0.35;
      liftSparks.forEach((sp, i) => {
        sp.m.visible = sparking;
        if (!sparking) return;
        const u = (t * 2.8 + sp.phase) % 1;
        sp.m.position.set((i % 2 ? 1 : -1) * u * 34, -u * u * 48 + (1 - u) * 10, 12);
        sp.m.rotation.z = (i % 2 ? -0.9 : 0.9) + u * 2.2;
        sp.m.scale.set(4.5 * (1 - u * 0.6), 18 * (1 - u * 0.7), 4);
      });
      seat.visible = !detached || dt < 1.2;
      seat.position.set(chairX + Math.sin(swing) * WIPEOUT.liftArm,
        -cableY(chairX) - Math.cos(swing) * WIPEOUT.liftArm - (detached ? 450 * dt * dt : 0), 0);
      seat.rotation.z = swing + (detached ? 4 * dt : 0);
      for (const c of cables) {
        const dist = c.position.x - chairX;
        c.visible = !detached || Math.abs(dist) >= 90;
        c.position.y = -cableY(c.position.x) + (detached ? 0 :
          Math.sin(t * 30 + dist * .024) * s.cableStress * 4 * Math.exp(-Math.abs(dist) / 160));
      }
    });

    const ends = [-1, 1].map(side => ({ side, wire: shape(root, ink, 0, 0, -22, 80, 5, 5) }));
    moves.push((s, t) => {
      const dt = t - s.snappedAt / 1000;
      for (const { side, wire } of ends) {
        wire.visible = Number.isFinite(dt);
        if (!wire.visible) continue;
        const angle = Math.min(1, dt * 5) * 1.25 + Math.sin(dt * 12) * Math.exp(-dt * 2) * .35;
        const anchor = s.chairX + side * 90;
        wire.position.set(anchor - side * Math.cos(angle) * 40, -cableY(anchor) - Math.sin(angle) * 40, -22);
        wire.rotation.z = side * angle;
      }
    });
    const sled = vehicle(root, 'sled'), board = vehicle(root, 'board');
    const cracks = group(sled, 0, 18, 19);
    beam(cracks, ink, -7, 4, 3, -2, 0, 3);
    beam(cracks, ink, 3, -2, -3, -5, 0, 3);
    beam(cracks, ink, -3, -5, 5, -10, 0, 3);
    const wreckedSled = group(root), wreckedBoard = vehicle(root, 'board');
    const halves = [-1, 1].map(side => {
      const half = group(wreckedSled);
      for (const z of [-14, 14]) {
        shape(half, ink, 0, 3, z, 43, 5, 5);
        shape(half, cherry, side * 7, 11, z, 6, 13, 6);
        if (side > 0) beam(half, cherry, 19, 4, 31, 23, z, 5);
      }
      for (let i = -2; i <= 2; i++) {
        shape(half, i % 2 ? honey : wood, 0, 17, i * 8, 40 + i * side * 3, 6, 7, i * .04);
      }
      return { half, side };
    });
    wreckedSled.visible = wreckedBoard.visible = false;
    const scarf = group(root);
    const ribbons = Array.from({ length: 8 }, (_, i) => {
      const taper = 1 - i * 0.045;
      return shape(scarf, i === 6 ? honey : cherry, -i * 6.5, 0, 0, 12.5, 8.2 * taper, 5.2 * taper);
    });
    const ball = group(root);
    shape(ball, frost, 0, 0, 0, 2, 2, 2, 0, snow);
    for (let i = 0; i < 10; i++) {
      const a = i * .628;
      shape(ball, i % 2 ? white : frost, Math.sin(a) * .82, Math.cos(a) * .82, .15, .52, .49, .56, a, snow);
    }
    // A boot and a mitten stick out of the rolling shell. A window keeps Gary's face readable.
    shape(ball, ink, .23, 1.03, .15, .36, .24, .33, .24, snow);
    shape(ball, cherry, -.95, -.36, .1, .28, .39, .3, .6, snow);
    const fractures = Array.from({length: 6}, (_, i) => {
      const mark = group(ball);
      mark.rotation.z = i * Math.PI / 3;
      beam(mark, ink, .07, .85, -.06, .68, .82, .035);
      beam(mark, ink, -.06, .68, .12, .46, .94, .04);
      return mark;
    });
    // A blue shadow around Gary keeps the spinning shell legible against white powder.
    shape(ball, 0x75bfde, 0, .15, .94, 1.06, 1.25, .12, 0, snow);
    const cargo = Array.from({ length: 5 }, (_, i) => shape(ball, i % 2 ? cherry : wood, Math.sin(i * 2) * .86, Math.cos(i * 2) * .86, .54, .18, .73, .2, i * 2));
    moves.push((s, t, _x, alpha) => {
      const g = sim.gary;
      const ride = g.alive ? s.ride : null;
      const stepSq = (g.x - g.previousX) ** 2 + (g.y - g.previousY) ** 2;
      const a = stepSq < 2500 ? alpha : 1;
      const gx = THREE.MathUtils.lerp(g.previousX, g.x, a);
      const gy = THREE.MathUtils.lerp(g.previousY, g.y, a);
      const feetY = THREE.MathUtils.lerp(g.previousFeetY, g.feetY, a);
      const angle = rideAngle(s, sim.now, a);
      const spin = Math.abs(s.spin - s.previousSpin) < Math.PI ? THREE.MathUtils.lerp(s.previousSpin, s.spin, a) : s.spin;
      sled.visible = ride === 'sled';
      cracks.visible = s.props.some(p => p.kind === 'tree' && p.hitAt >= 0);
      board.visible = ride === 'board';
      ball.visible = ride === 'ball';
      scarf.visible = sled.visible || board.visible;
      if (scarf.visible) {
        const model = sled.visible ? sled : board;
        const landAge = t - s.landedAt / 1000;
        const squash = landAge >= 0 && landAge < .26 ? Math.sin(landAge / .26 * Math.PI) * .16 : 0;
        const carveLeft = s.carveUntil / 1000 - t;
        const carveEnv = carveLeft > 0 ? Math.sin(Math.min(1, carveLeft / .52) * Math.PI) : 0;
        const buzz = g.grounded(sim.now) ? Math.sin(t * 42) * Math.min(.7, Math.abs(g.body.velocity.x) * .05) : 0;
        // Rotate the board around Gary's centre of mass so boots stay on the bindings.
        const offset = ride === 'board' ? feetY - gy : 0;
        model.position.set(gx - offset * Math.sin(angle), -feetY + buzz + offset * (1 - Math.cos(angle)), carveEnv * 14);
        model.rotation.z = -angle;
        model.rotation.x = carveEnv * .22;
        model.scale.set(1 + squash * .45, 1 - squash, 1);
        const velMag = Math.abs(g.body.velocity.x);
        ribbons.forEach((bit, i) => {
          const step = Math.min(7.5, 4.2 + velMag * 0.36);
          bit.position.x = -i * step;
          bit.position.y = Math.sin(t * (14 + velMag * .6) - i * .85) * i * .68 - i * .22;
          bit.rotation.z = Math.cos(t * (14 + velMag * .6) - i * .85) * 0.14;
        });
      }
      wreckedSled.visible = s.wrecked?.kind === 'sled';
      wreckedBoard.visible = s.wrecked?.kind === 'board';
      if (s.wrecked) {
        const wr = s.wrecked;
        const model = wr.kind === 'sled' ? wreckedSled : wreckedBoard;
        model.position.set(wr.x, -wr.y, 6);
        model.rotation.z = -wr.angle;
        if (wr.kind === 'sled') for (const { half, side } of halves) {
          const age = t - wr.at / 1000;
          const split = 1 - Math.exp(-age * 7);
          half.position.set(side * (21 + 26 * split), Math.max(0, age * (side > 0 ? 170 : 90) - 230 * age * age), side * 13);
          half.rotation.z = side * split * .65 + Math.min(age, .72) * (side > 0 ? 6 : -3);
        }
      }
      if (ball.visible) {
        fractures.forEach((m, i) => { m.visible = s.crushing * 7 > i; });
        ball.position.set(gx, -feetY + s.radius, 0);
        ball.scale.setScalar(s.radius);
        ball.rotation.z = -spin;
        const n = s.props.filter(p => p.packed).length;
        cargo.forEach((bit, i) => { bit.visible = i < n; });
      }
    });
  return scarf;
}

export function buildDebris(ctx: WinterContext) {
  const { root, moves } = ctx;
    const debris = Array.from({ length: 72 }, () => shape(root, wood, 0, 0, 0, 1, 1, 1));
    const woodMat = debris[0].material;
    const woodLightMat = part(cube, honey, { outline: false }).material;
    const paintRedMat = part(cube, cherry, { outline: false }).material;
    const iceMat = part(shard, frost, { outline: false }).material;
    const iceBrightMat = part(shard, white, { outline: false }).material;
    const snowMat = part(snow, white, { outline: false }).material;
    const pineDarkMat = part(shard, 0x16565a, { outline: false }).material;
    const pineLightMat = part(shard, 0x247d78, { outline: false }).material;
    const coneMat = part(rockChip, 0x7c4627, { outline: false }).material;
    const rockDarkMat = part(rockChip, 0x354760, { outline: false }).material;
    const rockLightMat = part(rockChip, 0x627794, { outline: false }).material;
    moves.push((s, t) => debris.forEach((mesh, i) => {
      const bit = s.debris[i];
      mesh.visible = !!bit;
      if (!bit) return;
      const age = Math.max(0, t * 1000 - bit.born);
      const frac = THREE.MathUtils.clamp(age / bit.life, 0, 1);
      const fade = frac > .72 ? Math.max(.01, (1 - frac) / .28) : 1;
      const sz = bit.size * fade;
      mesh.position.set(bit.x, -bit.y, 18 + (bit.seed - .5) * 16);
      mesh.rotation.set(bit.kind === 'spark' ? 0 : bit.angle * .6, bit.kind === 'spark' ? 0 : bit.seed * 6.28, bit.angle);
      if (bit.kind === 'pine') {
        mesh.geometry = shard;
        mesh.scale.set(11 * sz, 24 * sz, 4.5 * sz);
        mesh.material = bit.seed > .45 ? pineDarkMat : pineLightMat;
      } else if (bit.kind === 'cone') {
        mesh.geometry = rockChip;
        mesh.scale.set(10 * sz, 14 * sz, 10 * sz);
        mesh.material = coneMat;
      } else if (bit.kind === 'rock') {
        mesh.geometry = rockChip;
        const ax = 1.25 - bit.seed * .55;
        const ay = .75 + bit.seed * .6;
        mesh.scale.set(15 * sz * ax, 14 * sz * ay, 12 * sz);
        mesh.material = bit.seed > .5 ? rockDarkMat : rockLightMat;
      } else if (bit.kind === 'spark') {
        mesh.geometry = shard;
        mesh.rotation.set(0, 0, bit.angle - Math.PI / 2);
        mesh.scale.set(6 * sz, 24 * sz * (1 - frac * .55), 4 * sz);
        mesh.material = sparkMat;
      } else if (bit.kind === 'ice') {
        mesh.geometry = shard;
        mesh.scale.set(13 * sz, 22 * sz, 6 * sz);
        mesh.material = bit.seed > .65 ? iceBrightMat : iceMat;
      } else if (bit.kind === 'snow') {
        mesh.geometry = snow;
        const puff = (1 + frac * .25) * sz;
        mesh.scale.set(13 * puff, 11 * puff, 12 * puff);
        mesh.material = snowMat;
      } else if (bit.kind === 'paint') {
        mesh.geometry = cube;
        mesh.scale.set(24 * sz, 6.5 * sz, 4.5 * sz);
        mesh.material = bit.seed > .45 ? paintRedMat : iceBrightMat;
      } else {
        mesh.geometry = cube;
        mesh.scale.set((22 + bit.seed * 12) * sz, 5.5 * sz, 7 * sz);
        mesh.material = bit.seed > .6 ? woodLightMat : woodMat;
      }
    }));

}
