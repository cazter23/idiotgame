import * as THREE from 'three';
import { toX, toY, toLen } from '../coords';
import { toonRamp } from '../materials';

export type Cleanup = (...release: (() => void)[]) => void;
export type Paint = CanvasRenderingContext2D;
export const navy = '#263454',
  brass = '#ce9048',
  light = '#ffe69e',
  ivory = '#fff4db';

export function gradient(c: Paint, y: number, h: number, ...colors: string[]) {
  const fill = c.createLinearGradient(0, y, 0, y + h);
  colors.forEach((color, i) => fill.addColorStop(i / (colors.length - 1), color));
  return fill;
}

export function rect(c: Paint, fill: string | CanvasGradient, x: number, y: number, w: number, h: number, r = 0) {
  c.fillStyle = fill;
  if (!r) c.fillRect(x, y, w, h);
  else {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  }
}

export function ellipse(c: Paint, fill: string | CanvasGradient, x: number, y: number, rx: number, ry = rx, angle = 0) {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
  c.fill();
}

export function line(c: Paint, color: string, width: number, ...points: number[]) {
  c.beginPath();
  for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}

export function label(c: Paint, text: string, x: number, y: number, size: number, color = light) {
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = 'bold ' + size + 'px sans-serif';
  c.fillStyle = color;
  c.fillText(text, x, y);
}

export function glow(c: Paint, x: number, y: number, r: number, color: string) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, color.slice(0, 7) + '00');
  ellipse(c, g, x, y, r);
}

const plane = new THREE.PlaneGeometry();
const cube = new THREE.BoxGeometry();
const orb = new THREE.SphereGeometry(0.5, 12, 8);
const trim = new THREE.TorusGeometry(0.465, 0.035, 6, 32);
const cyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
const cone = new THREE.ConeGeometry(0.5, 1, 8);
const dome = new THREE.SphereGeometry(0.5, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5);
const arch = new THREE.TorusGeometry(0.5, 0.085, 8, 18, Math.PI);
const surface = new THREE.MeshToonMaterial({ gradientMap: toonRamp });
type Instance = { matrix: THREE.Matrix4; color: number };
export type SolidShape = 'box' | 'orb' | 'ring' | 'cyl' | 'cone' | 'dome' | 'arch';

const SHAPES: Record<SolidShape, THREE.BufferGeometry> = {
  box: cube,
  orb,
  ring: trim,
  cyl,
  cone,
  dome,
  arch,
};

/** Painted architectural reliefs share textures between bays. Batch solid details per
 * room so the camera can cull whole rooms, including all their fittings. */
export class Studio {
  private batches = new Map<THREE.BufferGeometry, Instance[]>();
  private cards = new Map<string, THREE.MeshBasicMaterial>();
  constructor(
    readonly root: THREE.Group,
    readonly cleanup: Cleanup,
  ) {}

  panel(id: string, x: number, y: number, z: number, w: number, h: number, paint: (c: Paint) => void, resolution = 1) {
    let mat = this.cards.get(id);
    if (!mat) {
      const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
      const c = canvas?.getContext('2d') ?? null;
      if (canvas && c) {
        canvas.width = Math.ceil(w * resolution);
        canvas.height = Math.ceil(h * resolution);
        c.scale(resolution, resolution);
        paint(c);
        const map = new THREE.CanvasTexture(canvas);
        map.colorSpace = THREE.SRGBColorSpace;
        mat = new THREE.MeshBasicMaterial({ map, alphaTest: 0.45, fog: false });
        const owned = mat;
        this.cleanup(
          () => map.dispose(),
          () => owned.dispose(),
        );
      } else {
        mat = new THREE.MeshBasicMaterial({ color: 0xfff4db, fog: false });
        const owned = mat;
        this.cleanup(() => owned.dispose());
      }
      this.cards.set(id, mat);
    }
    const mesh = new THREE.Mesh(plane, mat);
    mesh.scale.set(toLen(w), toLen(h), 1);
    mesh.position.set(toX(x), toY(y), z);
    this.root.add(mesh);
    return mesh;
  }

  solid(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    depth: number,
    color: number,
    angle = 0,
    shape: SolidShape = 'box',
  ) {
    const geo = SHAPES[shape];
    const m = new THREE.Matrix4().makeRotationZ(angle);
    m.scale(new THREE.Vector3(toLen(w), toLen(h), depth));
    m.setPosition(toX(x), toY(y), z);
    if (!this.batches.has(geo)) this.batches.set(geo, []);
    this.batches.get(geo)!.push({ matrix: m, color });
  }

  flush() {
    for (const [geo, list] of this.batches) {
      const batch = new THREE.InstancedMesh(geo, surface, list.length);
      list.forEach(({ matrix, color }, i) => {
        batch.setMatrixAt(i, matrix);
        batch.setColorAt(i, new THREE.Color(color));
      });
      batch.receiveShadow = true;
      this.root.add(batch);
      this.cleanup(() => batch.dispose());
    }
    this.batches.clear();
  }
}
