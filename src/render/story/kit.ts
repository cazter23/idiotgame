import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Sets, group } from '../ending-sets';
import { makeContactShadow } from '../materials';
import type { Paint } from '../audacity/studio';
export { group };
export const ink = 0x252039,
  gold = 0xffb939,
  cream = 0xfff2cf,
  red = 0xd84440,
  teal = 0x316476;
export type Point = [number, number, number];
export const { lerp, smoothstep: ease } = T.MathUtils;
export const pulse = (t: number, a: number, b: number, c: number, d: number) => ease(t, a, b) - ease(t, c, d);
const plane = new T.PlaneGeometry(),
  sphere = new T.SphereGeometry(0.5, 28, 18),
  cylinder = new T.CylinderGeometry(0.5, 0.5, 1, 36);
export function contact(p: T.Object3D, x: number, y: number, z: number, w: number, d: number) {
  const m = makeContactShadow(w, d);
  m.position.set(x, y + 0.004, z);
  p.add(m);
  return m;
}
// One kit per film. Only geometry created here and our own paints are released.
export class Kit extends Sets {
  private shapes = new Map<string, T.BufferGeometry>();
  private colors = new Map<number, T.MeshStandardMaterial>();
  private prints = new Map<string, T.MeshBasicMaterial>();
  own<G extends T.BufferGeometry>(g: G) {
    this.release.push(() => g.dispose());
    return g;
  }
  private cached(key: string, create: () => T.BufferGeometry) {
    let g = this.shapes.get(key);
    if (!g) this.shapes.set(key, (g = this.own(create())));
    return g;
  }
  mesh(p: T.Object3D, c: number, g: T.BufferGeometry, x = 0, y = 0, z = 0) {
    let mat = this.colors.get(c);
    if (!mat) {
      mat = new T.MeshStandardMaterial({
        color: c,
        roughness: c === gold ? 0.34 : 0.77,
        metalness: c === gold ? 0.19 : 0,
      });
      this.colors.set(c, mat);
      this.release.push(mat.dispose.bind(mat));
    }
    const m = new T.Mesh(g, mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    p.add(m);
    return m;
  }
  box(p: T.Object3D, c: number, x: number, y: number, z: number, w: number, h: number, d: number, r = 0.04) {
    const m = this.mesh(
      p,
      c,
      this.cached([w, h, d, r].join(), () => new RoundedBoxGeometry(w, h, d, 2, r)),
      x,
      y,
      z,
    );
    return m;
  }
  oval(p: T.Object3D, c: number, x: number, y: number, z: number, w: number, h = w, d = w) {
    const m = this.mesh(p, c, sphere, x, y, z);
    m.scale.set(w, h, d);
    return m;
  }
  drum(p: T.Object3D, c: number, x: number, y: number, z: number, w: number, h: number) {
    const m = this.mesh(p, c, cylinder, x, y, z);
    m.scale.set(w, h, w);
    return m;
  }
  ring(p: T.Object3D, c: number, x: number, y: number, z: number, r: number, width: number, arc = Math.PI * 2) {
    return this.mesh(
      p,
      c,
      this.cached('r' + [r, width, arc], () => new T.TorusGeometry(r, width, 9, 48, arc)),
      x,
      y,
      z,
    );
  }
  wire(p: T.Object3D, c: number, r: number, ...pts: Point[]) {
    return this.mesh(
      p,
      c,
      this.cached(
        'w' + r + ':' + pts,
        () => new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((v) => new T.Vector3(...v))), 24, r, 8),
      ),
    );
  }
  print(p: T.Object3D, key: string, x: number, y: number, z: number, w: number, h: number, paint: (c: Paint) => void) {
    let mat = this.prints.get(key);
    if (!mat) {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 512;
      const ctx = canvas.getContext('2d')!;
      ctx.scale(5.12, 5.12);
      paint(ctx);
      const map = new T.CanvasTexture(canvas);
      map.colorSpace = T.SRGBColorSpace;
      map.anisotropy = 4;
      mat = new T.MeshBasicMaterial({ map, alphaTest: 0.35, side: T.DoubleSide });
      this.prints.set(key, mat);
      const owned = mat;
      this.release.push(() => {
        map.dispose();
        owned.dispose();
      });
    }
    const m = new T.Mesh(plane, mat);
    m.position.set(x, y, z);
    m.scale.set(w, h, 1);
    p.add(m);
    return m;
  }
  text(p: T.Object3D, text: string, x: number, y: number, z: number, w: number, h: number, color = '#fff3ca') {
    return this.print(p, text + color, x, y, z, w, h, (c) => {
      c.fillStyle = color;
      c.font = '900 84px sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(text, 50, 54, 98);
    });
  }
}
