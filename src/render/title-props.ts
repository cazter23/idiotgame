import * as THREE from 'three';
import { makeBoot, makeHat, type GaryRig } from './gary-model';
import { makeMarmot } from './models';
import { part } from './materials';
import type { TitleAntics } from './title-antics';

const ease = THREE.MathUtils.smoothstep;
const scratchHand = new THREE.Vector3();

/** Reusable props for the title and Locker. None of these objects enter the gameplay rig. */
export class TitleProps {
  private phone = new THREE.Group();
  private pebble = part(new THREE.DodecahedronGeometry(0.09), 0x756466);
  private pillar = part(new THREE.CylinderGeometry(0.49, 0.56, 1, 8), 0xa5673c);
  private ropes = new THREE.Group();
  private costume = new THREE.Group();
  private hat = makeHat('wizard');
  private boots = [makeBoot('tourist'), makeBoot('safety')];
  private recruits: ReturnType<typeof makeMarmot>[] = [];
  private twilight = new THREE.Group();
  private dusk = new THREE.MeshBasicMaterial({ color: 0x161445, transparent: true, depthWrite: false });

  constructor(private stage: THREE.Group, sky: THREE.Group, materials: Set<THREE.Material>, retained: Set<THREE.BufferGeometry>) {
    this.costume.add(this.hat, ...this.boots);
    this.costume.traverse(obj => {
      if (obj instanceof THREE.Mesh) retained.add(obj.geometry);
    });
    const phone = part(new THREE.BoxGeometry(0.15, 0.25, 0.034), 0x25718a);
    const lens = part(new THREE.SphereGeometry(0.024), 0x172039);
    lens.position.set(-0.04, 0.085, 0.02);
    this.phone.add(phone, lens);
    for (const side of [-1, 1]) {
      const rope = part(new THREE.CylinderGeometry(0.008, 0.008, 0.86, 6), 0xffefae, { outline: false });
      rope.rotation.z = side * -0.29;
      rope.position.set(side * 0.47, 0.41, 0);
      this.ropes.add(rope);
    }
    stage.add(this.phone, this.pebble, this.pillar, this.ropes, this.costume);
    materials.add(this.dusk);
    const veil = new THREE.Mesh(new THREE.PlaneGeometry(100, 8), this.dusk);
    veil.renderOrder = 20;
    this.twilight.add(veil);
    const light = new THREE.MeshBasicMaterial({ color: 0xffface, transparent: true, depthWrite: false });
    materials.add(light);
    const stars = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1), light, 70);
    stars.renderOrder = 21;
    const point = new THREE.Object3D();
    for (let i = 0; i < stars.count; i++) {
      const size = 0.012 + (i % 4) * 0.006;
      point.scale.set(size, size * 1.8, size);
      point.position.set(6 * Math.sin(41 * i), 2.4 * Math.cos(12 * i), 0.05);
      point.updateMatrix();
      stars.setMatrixAt(i, point.matrix);
    }
    this.twilight.add(stars);
    this.twilight.position.z = -18;
    sky.add(this.twilight);
  }

  update(a: TitleAntics, g: GaryRig, t: number, eclipse: number) {
    const p = a.progress;
    const env = ease(p, 0, 0.2) * (1 - ease(p, 0.8, 1));
    const trick = a.trick;
    this.twilight.visible = eclipse > 0.01;
    this.dusk.opacity = 0.83 * eclipse;
    this.twilight.scale.y = 0.96 + 0.04 * Math.sin(t * 2);
    this.phone.visible = trick === 'selfie' && env > 0.3;
    if (this.phone.visible) {
      this.phone.position.copy(this.stage.worldToLocal(g.elbowR.localToWorld(scratchHand.set(0, -0.34, 0.04))));
      this.phone.rotation.set(0, g.body.rotation.y - 0.84, -0.13);
    }
    this.pillar.visible = trick === 'pillar';
    this.pillar.scale.y = 0.01 + 0.33 * env;
    this.pillar.position.set(g.root.position.x, this.pillar.scale.y / 2, 0);
    const rockStory = !trick && a.story === 'rock';
    this.pebble.visible = trick === 'pebble' || trick === 'pockets' || rockStory;
    if (trick === 'pebble') {
      const bounce = ease(p, 0.37, 0.91);
      this.pebble.position.set(g.root.position.x + 0.7 * bounce,
        g.root.scale.y * 1.95 + 1.3 * (1 - Math.min(1, p / 0.37) ** 2) + 0.48 * Math.sin(bounce * Math.PI) - 2.15 * bounce ** 3, 0);
      this.pebble.scale.setScalar(env);
      this.pebble.rotation.z = t * 8;
    } else if (trick === 'pockets') {
      this.pebble.position.copy(this.stage.worldToLocal(g.elbowL.localToWorld(scratchHand.set(0, -0.32, 0))));
      this.pebble.scale.setScalar(ease(p, 0.4, 0.52) * env);
    } else if (rockStory) {
      const s = a.storyTime;
      const pickup = ease(s, 0.84, 1.35);
      const drop = ease(s, 3.58, 4.12);
      const hand = this.stage.worldToLocal(g.elbowL.localToWorld(scratchHand.set(0, -0.31, 0)));
      this.pebble.position.set(-0.49, 0.08, 0.3).lerp(hand, pickup);
      this.pebble.position.lerp(hand.set(0.69, 0.08, 0.28), drop);
      this.pebble.rotation.set(0, 1.9 * pickup, 3.8 * drop);
      this.pebble.scale.setScalar(a.storyWeight * ease(s, 0, 0.6) * (1 - ease(s, 5.05, 5.9)));
    }
    this.ropes.visible = trick === 'fly' && p > 0.34 && p < 0.94;
    this.ropes.position.copy(g.root.position);
    this.ropes.position.y += 1.12;
    this.costume.visible = trick === 'mismatch';
    g.bootL.visible = g.bootR.visible = !this.costume.visible;
    if (this.costume.visible) {
      g.hat.visible = false;
      for (const [i, item] of [g.hat, g.bootL, g.bootR].entries()) {
        item.updateWorldMatrix(true, false);
        const prop = this.costume.children[i];
        prop.matrixAutoUpdate = false;
        prop.matrix.copy(this.stage.matrixWorld).invert().multiply(item.matrixWorld);
        prop.matrixWorldNeedsUpdate = true;
      }
    }

    // Build the crowd only once the player has discovered it.
    while (this.recruits.length < a.recruits) {
      const friend = makeMarmot({ beanie: this.recruits.length % 2 === 1 });
      this.stage.add(friend.root);
      this.recruits.push(friend);
    }
    this.recruits.forEach((friend, i) => {
      friend.root.visible = i < a.recruits;
      if (!friend.root.visible) return;
      const wave = Math.sin(t * 5 + i * 0.6);
      const rise = ease(9 - a.armySeconds, 0, 0.32);
      friend.root.position.set([-0.55, 0.56, -1, 1.22, -1.4][i],
        0.045 * (1 + wave) - (i === a.recruits - 1 ? (1 - rise) * 0.9 : 0), i % 2 ? 0.43 : 0.21);
      friend.root.rotation.y = 0.92;
      friend.head.rotation.x = -0.6;
      friend.root.scale.setScalar((0.68 + i * 0.04) * ease(a.armySeconds, 0, 0.5));
      friend.arms.forEach((arm, j) => arm.rotation.x = -2.45 + 0.3 * wave + j * 0.15);
    });
  }
}
