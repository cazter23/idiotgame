import * as T from 'three';
import { makeContactShadow } from './materials';
import { makeGary, type GaryRig } from './gary-model';
import { buildFinaleMoonHero, buildNervousSunHero } from './audacity/cast';
import { group, lastShrine, office, porch, sky, vista } from './ending-sets';
import { memories } from './ending-memories';
import type { CinematicContext } from '../cinematics/types';
import { Kit } from './story/kit';
import { snapshots } from './story/snapshots';
import { stitch } from './story/front-porch';
import { cabinet, registry } from './story/records';
import { coffee } from './story/props-story';
import { makeJanet } from './story/staff';
import type { EndingTimeline } from '../ending-timeline';

const { smoothstep, lerp } = T.MathUtils;

function pose(r: GaryRig, t: number) {
  r.root.position.set(-1.05, 0.43, 0);
  r.root.rotation.set(0, 0, 0);
  r.body.rotation.y = 0.38;
  r.torso.rotation.x = 0.035 * Math.sin(t * 3);
  r.head.rotation.set(0, 0, 0.025 * Math.sin(t * 2));
  r.hat.position.y = 0.23;
  r.hat.rotation.z = 0;
  r.mouth.scale.y = 0.45;
  r.eyeL.scale.y = r.eyeR.scale.y = r.pupilL.scale.y = r.pupilR.scale.y = t % 3.1 > 3 ? 0.1 : 1;
  r.shoulderL.rotation.set(0, 0, -0.16);
  r.shoulderR.rotation.set(0, 0, 0.16);
  r.elbowL.rotation.x = r.elbowR.rotation.x = -0.23;
  r.hipL.rotation.set(0, 0, 0);
  r.hipR.rotation.set(0, 0, 0);
  r.kneeL.rotation.x = r.kneeR.rotation.x = 0;
  r.skinExtras?.update(t, 0, !t);
}

function sit(r: GaryRig, t: number, amount: number) {
  r.root.position.y -= amount * 0.51;
  r.root.position.z = amount * 0.18;
  r.hipL.rotation.x = r.hipR.rotation.x = -1.57 * amount;
  r.kneeL.rotation.x = (1.3 + Math.sin(4 * t) * 0.38) * amount;
  r.kneeR.rotation.x = (1.3 - Math.sin(4 * t) * 0.38) * amount;
}

export function makeEndingFilm(gl: T.WebGLRenderer, ctx: CinematicContext, loadPhoto: (id: string) => Promise<Blob | undefined>) {
  const {skinId:skin, pennant, reducedMotion:reduced} = ctx;
  const set = new Kit();
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(31, 16 / 9, 0.05, 60);
  scene.add(camera);
  const snapshot = snapshots(set, camera, loadPhoto);
  const dusk = sky(false), night = sky(true);
  const ambient = new T.HemisphereLight(0xfff4ec, 0xffb1aa, 1.76);
  const sunLight = new T.DirectionalLight(0xffedc3, 2.05);
  sunLight.position.set(-4, 7, 4);
  const rim = new T.DirectionalLight(0xffb44b, 2.8);
  rim.position.set(2, 4, -5);
  scene.add(ambient, sunLight, rim);
  const hills = group(scene), deck = group(scene), garden = group(scene);
  vista(set, hills);
  porch(set, deck);
  const shrine = lastShrine(set, garden);
  const spark = stitch(set,garden);
  const curl = group(garden);
  set.wire(curl,0x65e4f7,.022,[-1.48,-.16,0],[-.31,.08,0],[.17,.39,0],[.43,.23,0],[.24,.04,0],[.1,.17,0]);
  set.wire(curl,0xaffffc,.012,[-.92,-.17,0],[.07,-.06,0],[.57,.12,0]);
  const hr = group(scene);
  const { clerk, stamp, animate, desk, file, papers } = office(set, hr);
  const cup=coffee(set);
  const mug=cup.root;
  cup.steam.visible=false;
  desk.add(mug);
  const files=cabinet(set,hr,ctx.totalDeaths);
  files.scale.setScalar(.72);
  files.position.set(2.99,0,-1.32);
  const board=registry(set,hr,ctx.totalShrines,ctx.citations??[]);
  board.position.set(.41,2.59,-1.92);
  // Campaign continuity cameo: Janet watching warmly behind the desk in Ch. 3 & sipping calmly during the Mt. Lunacy stinger
  const janet = makeJanet(set);
  hr.add(janet.root);
  janet.root.position.set(0.28, 0.56, -1.24);
  janet.root.rotation.y = 0.16;
  janet.root.scale.setScalar(0.5);
  janet.headset.visible = false;
  set.text(file,'001   /   GARY',-.18,.14,.541,.91,.156,'#713934');
  const r = makeGary(skin, pennant);
  scene.add(r.root);
  const past = group(scene);
  const memory = memories(set, past, r);
  const shadow = makeContactShadow(0.48, 0.31);
  scene.add(shadow);
  const smile = new T.Mesh(new T.TorusGeometry(0.062, 0.011, 6, 18, Math.PI), r.mouth.material);
  smile.rotation.set(0.42, 0, Math.PI);
  smile.position.set(0.01, 0.127, 0.246);
  r.head.add(smile);
  const pencil = group(scene);
  set.prop(pencil, 0xf69426, 0, 0, 0, 0.052, 0.47, 0.052);
  set.prop(pencil, 0x3c2543, 0, -0.25, 0, 0.051, 0.061, 0.052);
  set.prop(pencil, 0xfc645a, 0, 0.25, 0, 0.059, 0.066, 0.058);
  const sun = group(scene), moon = group(scene);
  const solar = buildNervousSunHero(set.studio(sun), sun, new T.Group());
  const lunar = buildFinaleMoonHero(set.studio(moon), moon);
  const sandwich = group(scene);
  [0xffac4c,0x70af49,0xdd4b3d,0xffdf69,0xffb550].forEach((color,i) =>
    set.prop(sandwich, color, 0, i * 0.037, 0, 0.34, i === 0 || i === 4 ? 0.078 : 0.035, 0.29));
  const dots = Array.from({length: 17}, () => set.prop(scene, 0xffbe45, 0, 0, 0, 0.058, 0.058, 0.058, 'orb'));
  const motes = Array.from({length: 42}, (_, i) => {
    const dot = set.prop(scene, 0xffdc69, 0, 0, -1 - i % 4, 1, 1, 1, 'orb');
    dot.material.emissive.setHex(0xffb532);
    return dot;
  });

  function cameraAt(x: number, y: number, distance: number, pan = 0) {
    camera.position.set(x + (reduced ? 0 : pan), y + 0.55, distance);
    camera.lookAt(x, y, 0);
  }

  function draw(line: EndingTimeline) {
    const t = line.time;
    const m = reduced ? 0 : t;
    const i = line.chapter;
    const isOffice = i === 3 || t >= 58.6;
    const isNight = i >= 4 && !isOffice;
    scene.background = isNight ? night : dusk;
    ambient.color.setHex(isNight ? 0xc4ceff : 0xfff4ec);
    rim.color.setHex(isNight ? 0x92caff : 0xffb44b);
    sunLight.intensity = isNight ? 1.23 : 2;
    hr.visible = isOffice;
    past.visible = i === 1;
    hills.visible = !isOffice;
    deck.visible = !isOffice && !past.visible;
    garden.visible = i === 2;
    sandwich.visible = i === 4;
    r.root.visible = !isOffice;
    sun.visible = i === 4 || (i === 1 && t >= 17);
    moon.visible = i === 5 && !isOffice;
    pose(r, m);
    smile.visible = (i === 2 && t >= line.windAt + 0.78) || i === 4;
    r.mouth.visible = !smile.visible;
    pencil.visible = i === 2 && t > 21 && t < 23.1;
    pencil.position.set(0.34 + 0.27 * Math.sin(m * 6), 1.07 + 0.06 * Math.cos(m * 28), 0.44);
    pencil.rotation.z = 0.7 + 0.11 * Math.sin(m * 14);
    if (sun.visible) {
      const scared = i === 1;
      solar.update({
        mode: scared ? 'flinch' : 'porch', porchPhase: 'beaming',
        x: 200, y: 0, pinKind: 'none', cloudIntegrity: 0, boopCount: 0, frozen: reduced,
      }, 0, 90, t, reduced);
      sun.position.set(i === 4 ? 2.25 : 1.42, (i === 4 ? 1.04 : 1.39) + 0.054 * Math.sin(m * 2), -0.51);
      sun.scale.setScalar(i === 4 ? 0.395 : 0.47);
      sun.rotation.y = -0.26;
    }
    motes.forEach((dot, j) => {
      dot.visible = !isOffice;
      dot.position.x = (j * 2.731 % 9) - 4.5 + Math.sin(j + m * 0.54) * 0.25;
      dot.position.y = ((j * 1.37 + m * 0.085) % 4.6) - 1.4;
      dot.scale.setScalar(0.018 + 0.011 * Math.sin(j + m * 3));
    });
    dots.forEach(dot => dot.visible = false);
    snapshot(i===1 ? Math.floor((t-7)/2) : -1,reduced?1:(t-7)%2);
    if (i === 1) {
      const shot = Math.floor((t - 7) / 2);
      const u = reduced ? 0.78 : Math.min(1, (t - 7) % 2 / 1.58);
      memory(shot, u, reduced);
      cameraAt(0, shot === 2 ? 1.33 : 1, shot === 2 ? 6.45 : 5.88 - 0.58 * u, 0.35 - 0.56 * u);
    } else if (i === 2) {
      const build = smoothstep(t, 19.15, 20) - smoothstep(t, 22.7, 23.55);
      const answer = Math.max(0, t - line.windAt);
      const wave = smoothstep(answer, 0.35, 0.96);
      const gust = reduced ? 0 : Math.sin(Math.min(1, answer / 1.7) * Math.PI);
      spark.visible=t>21.9;
      spark.position.set(1.36-1.96*smoothstep(answer,0,1.12),1.49+.041*Math.sin(m*4)+gust*.37,.24);
      spark.rotation.z=m*1.26;
      curl.visible=answer>0 && answer<1.61;
      curl.position.set(reduced?-.1:-3.21+5.88*smoothstep(answer,0,1.61),1.18+gust*.12,.67);
      curl.scale.setScalar(Math.sin(Math.PI*Math.min(1,answer/1.61)));
      const turn = smoothstep(t, 23.4, 24.7);
      r.root.position.x = -0.77 + build * 0.53;
      r.body.rotation.y = (1 - turn) * 1.03;
      r.torso.rotation.x = build * (0.71 + Math.sin(12 * m) * 0.11);
      r.head.rotation.y = turn * (1 - wave) * Math.sin(m * 3) * 0.28;
      r.head.rotation.z += 0.17 * turn - 0.24 * wave;
      r.shoulderL.rotation.x = -build * (1 + Math.sin(m * 11) * 0.4);
      r.shoulderR.rotation.x = -build * 1.06;
      r.shoulderL.rotation.z -= wave * (2.32 + 0.44 * Math.sin(m * 12));
      r.mouth.scale.y += wave * 0.71;
      r.hat.position.y += gust * 0.13;
      r.hat.rotation.z = -gust * 0.36;
      // The reverse close-up looks back across the porch, away from the altar.
      const wide = t < Math.max(29, line.windAt + .79) || reduced;
      shrine.base.visible = shrine.sign.visible = wide;
      shrine.base.scale.setScalar(Math.max(0.001, 0.56 * smoothstep(t, 20, 20.62)));
      shrine.sign.scale.setScalar(Math.max(0.001, smoothstep(t, 21.2, 22.13)));
      shrine.sign.rotation.z = -0.07 + gust * 0.1 * Math.sin(m * 12);
      shrine.leaves.forEach((leaf, j) => {
        const p = (answer - (j % 9) * 0.085) / (1.55 + j % 4 * 0.27);
        leaf.visible = !reduced && p > 0 && p < 1;
        leaf.position.set(-3.4 + p * 6.8, 0.23 + j % 7 * 0.27 + Math.sin(6 * p + j) * 0.44, 0.32 + Math.cos(j + p * 6));
        leaf.rotation.set(j + p * 7, p * 8, j + p * 12);
      });
      const push = reduced ? 0 : smoothstep(t, 29, 33.6);
      // Cut from the readable sign to his face, keeping room for the reply.
      if (wide) cameraAt(0, 1.03, 5.18, -0.23);
      else cameraAt(-1.14, 1.29, 3.65 - 0.46 * push);
    } else if (isOffice) {
      const overtime = i === 5;
      const drop = t - (overtime ? 59.5 : 35.1);
      const hit = t - 39;
      const slam = overtime ? smoothstep(t, 60.44, 61) : 0;
      animate({mode: !overtime && hit < 0 ? 'inspect' : 'onBreak', frozen: reduced}, m);
      if (overtime) {
        janet.act('sip', Math.max(0, t - 58.6), 5, reduced, { look: 0.45, raise: 0.65 });
      } else if (hit < 0) {
        janet.act('brow', Math.max(0, t - 34), 5, reduced, { look: 0.42 });
      } else {
        janet.act('sympathy', Math.max(0, t - 39), 5, reduced, { look: -0.08 });
      }
      janet.doc.visible = janet.stamp.visible = false;
      clerk.position.y = 0.82 - slam * 0.33;
      clerk.rotation.x = slam * 1.57;
      file.position.y = reduced ? 0 : Math.max(0, -drop) ** 2 * 9;
      file.scale.y = overtime ? 0.46 : 1;
      desk.rotation.z = reduced || drop < 0 ? 0 : 0.12 * Math.sin(drop * 17) * Math.exp(-drop * 3);
      stamp.visible = !overtime && hit > -0.7 && hit < 0.76;
      stamp.position.y = 0.41 + (reduced ? 0 : Math.min(4, 12 * hit * hit));
      const sip = overtime ? 0 : smoothstep(t, 39.6, 40.4) - smoothstep(t, 41, 41.6);
      mug.position.set(1.95 - sip * 0.49, 0.01 + sip * 1.08, 0.63);
      mug.rotation.z = sip * 0.65;
      papers.forEach((paper, j) => {
        const u = (drop - j % 8 * 0.043) / (1.35 + j % 5 * 0.27);
        const confetti = !overtime && hit >= 0;
        paper.visible = !overtime && !reduced && (confetti || (u > 0 && u < 1));
        paper.scale.set(confetti ? 0.08 : 0.4, confetti ? 0.14 : 0.54, 0.01);
        if (confetti) {
          paper.rotation.set(hit * 10, j + hit * 7, j + hit * 4);
          paper.position.set(Math.sin(j * 7) * 3.6, 3.6 + (j % 8) * 0.33 - hit * 2, 0.6);
          return;
        }
        paper.position.set(-0.45 + u * Math.cos(j) * 4, 0.28 + 11 * u * (1 - u) - 1.8 * u, Math.sin(j) * u);
        paper.rotation.set(j + 6 * u, u * 9, j + u * 7);
      });
      cameraAt(0.18, 0.97, overtime ? 5.5 : 6.48, 0.3);
    } else if (i === 4) {
      sit(r, m, 1);
      r.root.position.x = 0.55;
      r.shoulderL.rotation.x = -1.86;
      r.shoulderR.rotation.x = -1.74;
      const bite = Math.max(0, Math.sin(m * 2.8));
      sandwich.position.set(0.7, 0.63 + bite * 0.31, 0.58);
      r.head.rotation.x = 0.36 - bite * 0.18;
      cameraAt(0, 0.68, 6.85 + (reduced ? 0 : (t - 43) * 0.14));
    } else {
      const run = smoothstep(t, 56.9, 58.5);
      const stride = Math.sin(m * 16);
      r.root.position.x = -1.76 + 6 * run;
      r.root.position.y += run * Math.abs(stride) * 0.17;
      r.head.rotation.x = -0.53;
      r.body.rotation.y = 0.87;
      if (run > 0) {
        r.hipL.rotation.x = stride * 0.82;
        r.hipR.rotation.x = -stride * 0.82;
        r.shoulderL.rotation.x = r.shoulderR.rotation.x = -1.76;
        r.torso.rotation.x = 0.37;
      }
      moon.position.set(1.59, 1.95, -0.27);
      moon.scale.setScalar(0.51);
      lunar.update({moonSweating: t >= 56}, t, reduced);
      dots.forEach((dot, j) => {
        const f = j / dots.length;
        dot.visible = t >= 54.8 + f * 0.6 && t < 57.22;
        dot.position.set(lerp(-1.36, 1.03, f), 1.39 + f * 0.53, 0.25);
      });
      cameraAt(0, 1.23, reduced ? 6.4 : 4.7 + 1.93 * smoothstep(t, 53.4, 55), -0.2);
    }
    shadow.visible = !isOffice && !(i === 1 && (t >= 17 || (t >= 11 && t < 13)));
    shadow.position.set(r.root.position.x, 0.013, 0);
    gl.render(scene, camera);
  }

  return {draw, dispose() {
    smile.geometry.dispose();
    dusk.dispose();
    night.dispose();
    set.dispose();
    scene.clear();
  }};
}
