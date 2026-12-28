import * as THREE from 'three';
import type { AuditorLureSign } from '../../sim/auditor-shift';
import type { Sim } from '../../sim/sim';
import { toX, toY } from '../coords';
import { AUDITOR_CRIMSON, COOP_RING_GEO } from '../coop-accent';
import { part, toon } from '../materials';
import type { Follower, HazardView } from './view';

const POST_GEO = new THREE.BoxGeometry(0.11, 1.32, 0.09);
const BOARD_GEO = new THREE.BoxGeometry(1.42, 0.86, 0.09);
const FACE_GEO = new THREE.PlaneGeometry(1.34, 0.78);
const BAR_BG_GEO = new THREE.PlaneGeometry(1.1, 0.1);
const BAR_FILL_GEO = new THREE.PlaneGeometry(1.04, 0.06);
const BAR_BG_MAT = new THREE.MeshBasicMaterial({ color: 0x1b1d2b });

let cachedFaceTex: THREE.CanvasTexture | null = null;
let cachedFaceMat: THREE.MeshBasicMaterial | null = null;

function getSignFaceMaterial(): THREE.MeshBasicMaterial {
  if (cachedFaceMat) return cachedFaceMat;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 148;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      // Corrugated cardboard backing
      ctx.fillStyle = '#e5be82';
      ctx.fillRect(0, 0, 256, 148);
      ctx.strokeStyle = '#c89b5c';
      ctx.lineWidth = 3;
      for (let y = 12; y < 148; y += 14) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(256, y);
        ctx.stroke();
      }
      // Bold crimson hand-painted border
      ctx.strokeStyle = '#c81d25';
      ctx.lineWidth = 8;
      ctx.strokeRect(8, 8, 240, 132);
      // Bold red "FREE HUGS" text
      ctx.fillStyle = '#c81d25';
      ctx.font = '900 42px "Trebuchet MS", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('FREE', 102, 52);
      ctx.fillText('HUGS', 102, 102);
      // Goofy crimson heart on the right side
      ctx.fillStyle = '#ff3847';
      ctx.beginPath();
      ctx.moveTo(202, 108);
      ctx.bezierCurveTo(170, 86, 168, 52, 190, 50);
      ctx.bezierCurveTo(199, 49, 202, 60, 202, 60);
      ctx.bezierCurveTo(202, 60, 205, 49, 214, 50);
      ctx.bezierCurveTo(236, 52, 234, 86, 202, 108);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#151930';
      ctx.lineWidth = 3.5;
      ctx.stroke();
    }
    cachedFaceTex = new THREE.CanvasTexture(canvas);
    cachedFaceTex.colorSpace = THREE.SRGBColorSpace;
    cachedFaceMat = new THREE.MeshBasicMaterial({ map: cachedFaceTex });
    return cachedFaceMat;
  }
  cachedFaceMat = new THREE.MeshBasicMaterial({ color: 0xe5be82 });
  return cachedFaceMat;
}

class LureSignFollower implements Follower {
  readonly object = new THREE.Group();
  private readonly signPivot = new THREE.Group();
  private readonly barFill: THREE.Mesh;
  private readonly barMat: THREE.MeshBasicMaterial;
  private readonly ringMat: THREE.MeshBasicMaterial;

  constructor(private readonly sign: AuditorLureSign) {
    this.object.name = 'auditorLureSign';

    const stake = part(POST_GEO, 0x7a4e2a, { outline: 0.02 });
    stake.position.set(0, 0.64, 0);

    const board = part(BOARD_GEO, 0xd8a869, { outline: 0.025 });
    board.position.set(0, 1.38, 0.02);

    const faceFront = new THREE.Mesh(FACE_GEO, getSignFaceMaterial());
    faceFront.position.set(0, 1.38, 0.072);

    const faceBack = new THREE.Mesh(FACE_GEO, toon(0xc79558));
    faceBack.rotation.y = Math.PI;
    faceBack.position.set(0, 1.38, -0.032);

    const barBg = new THREE.Mesh(BAR_BG_GEO, BAR_BG_MAT);
    barBg.position.set(0, 1.94, 0.08);
    this.barMat = new THREE.MeshBasicMaterial({ color: AUDITOR_CRIMSON });
    this.barFill = new THREE.Mesh(BAR_FILL_GEO, this.barMat);
    this.barFill.position.set(0, 1.94, 0.09);

    this.signPivot.add(stake, board, faceFront, faceBack, barBg, this.barFill);

    this.ringMat = new THREE.MeshBasicMaterial({
      color: AUDITOR_CRIMSON,
      transparent: true,
      opacity: 0.65,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(COOP_RING_GEO, this.ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.06, 0);
    ring.scale.setScalar(0.85);
    ring.renderOrder = 16;

    this.object.add(this.signPivot, ring);
    this.object.position.set(toX(sign.x), toY(sign.y), 0.15);
  }

  update(sim: Sim, _dt: number, t: number, _alpha: number, reducedMotion = false) {
    const s = this.sign;
    this.object.position.set(toX(s.x), toY(s.y), 0.15);
    const total = Math.max(1, s.expiresAt - s.placedAt);
    const left = Math.max(0, s.expiresAt - sim.now);
    const frac = THREE.MathUtils.clamp(left / total, 0.02, 1);

    this.barFill.scale.x = frac;
    this.barFill.position.x = -((1.04 * (1 - frac)) / 2);
    this.barMat.color.setHex(frac > 0.3 ? AUDITOR_CRIMSON : 0xffb347);

    // Pop-in bounce on placement + playful wobble so it stands out in the diorama.
    const age = Math.max(0, sim.now - s.placedAt);
    const pop = age < 200 ? THREE.MathUtils.lerp(0.25, 1.08, age / 200) : age < 320 ? THREE.MathUtils.lerp(1.08, 1, (age - 200) / 120) : 1;
    const fadeScale = left < 350 ? THREE.MathUtils.lerp(0.2, 1, left / 350) : 1;
    this.signPivot.scale.setScalar(pop * fadeScale);
    this.signPivot.rotation.z = reducedMotion ? 0 : Math.sin(t * 5.2 + s.id) * 0.08;
    this.ringMat.opacity = 0.38 + 0.28 * (0.5 + 0.5 * Math.sin(t * 6.5));
  }

  dispose() {
    this.barMat.dispose();
    this.ringMat.dispose();
  }
}

export const LURE_SIGN_VIEW: HazardView<AuditorLureSign> = {
  follow: (sign) => new LureSignFollower(sign),
  dangerPoint: (sign) => ({ x: toX(sign.x), y: toY(sign.y) + 1.35, z: 0.9 }),
};
