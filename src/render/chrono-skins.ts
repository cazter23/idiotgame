import * as THREE from 'three';
import type { ChronoSkinId } from '../sim/citations';

const axis = new THREE.Vector3(0, 0, 1);
const disk = new THREE.CircleGeometry(1, 32);
const hoop = new THREE.TorusGeometry(1, 0.045, 6, 48);
const sphere = new THREE.SphereGeometry(1, 16, 10);
const box = new THREE.BoxGeometry();
const label = new THREE.PlaneGeometry(2, 2);
const shine = new THREE.TorusGeometry(1, 0.045, 6, 20, 0.85);
const gearShape = new THREE.Shape();
for (let i = 0; i < 40; i++) {
  const a = i * Math.PI / 20;
  const r = i % 4 < 2 ? 1 : 0.78;
  if (!i) gearShape.moveTo(r, 0);
  else gearShape.lineTo(r * Math.cos(a), r * Math.sin(a));
}
gearShape.closePath();
const hub = new THREE.Path();
hub.absarc(0, 0, 0.49, 0, Math.PI * 2, true);
gearShape.holes.push(hub);
const gear = new THREE.ExtrudeGeometry(gearShape, { depth: 0.1, bevelEnabled: false });
const sandCone = new THREE.ConeGeometry(1, 1, 12);
const capCylinder = new THREE.CylinderGeometry(1, 1, 1, 16);

// A bounded set of printed faces, shared across casts and the Locker.
const prints = new Map<string, THREE.CanvasTexture>();
function print(kind: 'roman' | 'office' | 'stamp' | 'nebula') {
  const cached = prints.get(kind);
  if (cached) return cached;
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const c = canvas.getContext?.('2d');
  if (!c) return null;
  c.translate(256, 256);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  if (kind === 'stamp') {
    c.fillStyle = '#fff3d7';
    c.fillRect(-242, -68, 484, 136);
    c.strokeStyle = c.fillStyle = '#bc201c';
    c.lineWidth = 12;
    c.strokeRect(-238, -64, 476, 128);
    c.font = '900 89px sans-serif';
    c.fillText("TIME’S UP", 0, 4, 438);
  } else if (kind === 'nebula') {
    const glow = c.createRadialGradient(0, 0, 25, 0, 0, 255);
    glow.addColorStop(0, '#20085a00');
    glow.addColorStop(0.68, '#6812d039');
    glow.addColorStop(1, '#e67cffab');
    c.fillStyle = glow;
    c.beginPath();
    c.arc(0, 0, 255, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#fff9ba';
    for (let i = 0; i < 82; i++) {
      const r = 74 + (i * 71) % 169;
      const x = Math.sin(i * 2.4) * r;
      const y = Math.cos(i * 2.4) * r;
      c.fillRect(x - 1, y - 4, 2, 8);
      c.fillRect(x - 4, y - 1, 8, 2);
    }
  } else {
    const roman = kind === 'roman';
    c.fillStyle = roman ? '#ffefb6' : '#fff8e4';
    c.beginPath();
    c.arc(0, 0, 247, 0, Math.PI * 2);
    c.arc(0, 0, 191, 0, Math.PI * 2, true);
    c.fill();
    c.fillStyle = roman ? '#543014' : '#142c45';
    c.font = roman ? 'bold 33px serif' : '900 37px sans-serif';
    const numbers = ['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI'];
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      c.fillText(roman ? numbers[i] : String(i || 12), Math.sin(a) * 218, -Math.cos(a) * 218);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  prints.set(kind, texture);
  return texture;
}

export function decorateChrono(root: THREE.Group, id: ChronoSkinId) {
  if (id === 'classic') return;
  const materials = new Map<THREE.MeshBasicMaterial, number>();
  function part(
    geo: THREE.BufferGeometry,
    color: number,
    x: number,
    y: number,
    size: number,
    parent: THREE.Object3D = root,
    opacityScale = 1,
  ) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false });
    materials.set(mat, opacityScale);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.scale.setScalar(size);
    mesh.position.set(x, y, 0.04);
    mesh.renderOrder = 6;
    parent.add(mesh);
    return mesh;
  }
  function face(kind: Parameters<typeof print>[0]) {
    const mesh = part(label, 0xffffff, 0, 0, 1);
    mesh.material.map = print(kind);
    mesh.visible = Boolean(mesh.material.map);
    return mesh;
  }

  let animate: (t: number, pop: number, reduced: boolean) => void;
  if (id === 'grandfather') {
    part(hoop, 0x74371a, 0, 0, 0.95);
    face('roman');
    const wheels = [-1, 1].map(side => {
      const wheel = part(gear, 0xd17a1f, side * 0.51, -0.26, 0.2);
      part(hoop, 0xffe087, 0, 0, 0.65, wheel);
      return wheel;
    });
    const pendulum = new THREE.Group();
    root.add(pendulum);
    part(box, 0x7c3b18, 0, -0.27, 1, pendulum).scale.set(0.035, 0.54, 0.02);
    part(disk, 0x84401a, 0, -0.56, 0.15, pendulum);
    part(sphere, 0xffcc4a, 0, -0.56, 0.12, pendulum);
    animate = t => {
      pendulum.rotation.z = Math.sin(t * 4) * 0.54;
      wheels[0].rotation.z = t;
      wheels[1].rotation.z = -t;
    };
  } else if (id === 'universe') {
    face('nebula');
    const orbit = part(hoop, 0xd8b3ff, 0, 0, 0.89);
    orbit.scale.y = 0.49;
    orbit.rotation.z = 0.41;
    const hole = part(disk, 0x130f30, 0, 0, 0.09);
    const planets = [0xff9d55, 0x69fff1, 0xff8bbe].map((color, i) => {
      const planet = part(sphere, color, 0, 0, 0.145 - i * 0.025);
      part(disk, 0xfffdd9, -0.28, 0.32, 0.19, planet).position.z = 0.95;
      if (!i) {
        const ring = part(hoop, 0xffec88, 0, 0, 1.6, planet);
        ring.rotation.set(1.18, -0.52, 0);
      }
      return planet;
    });
    animate = (t, pop, reduced) => {
      const collapse = reduced ? 0 : pop;
      hole.scale.setScalar(0.09 + Math.sin(collapse * Math.PI) * 0.22);
      planets.forEach((planet, i) => {
        const a = t * 1.4 + i * 2.094 + collapse;
        planet.position.set(0.89 * Math.cos(a), 0.49 * Math.sin(a), 0.1)
          .applyAxisAngle(axis, 0.41).multiplyScalar(1 - collapse);
      });
    };
  } else if (id === 'bubblegum') {
    const glints = [0xffffff, 0x84fff5, 0xffef80].map((color, i) => {
      const arc = part(shine, color, 0, 0, 0.88);
      arc.rotation.z = 1.87 + i * 1.85;
      return arc;
    });
    const bubbles = Array.from({ length: 7 }, (_, i) => {
      const bubble = part(hoop, i % 2 ? 0xff84d0 : 0xffffff, 0, 0, 0.12);
      part(disk, 0xffffff, -0.35, 0.36, 0.22, bubble);
      return bubble;
    });
    animate = (t, pop, reduced) => {
      glints.forEach((arc, i) => arc.scale.setScalar(0.88 + Math.sin(t * 4 + i) * 0.045));
      bubbles.forEach((bubble, i) => {
        const a = i * Math.PI * 2 / bubbles.length + t * 0.55;
        const r = 0.72 + (reduced ? 0 : pop * 0.71);
        bubble.position.set(Math.cos(a) * r, Math.sin(a) * r, 0.06);
        bubble.scale.setScalar(0.06 + 0.035 * (i % 3) + pop * 0.08);
      });
    };
  } else if (id === 'hourglass') {
    const brass = 0xc08a3e;
    const brassDark = 0x7c5222;
    const sandstone = 0xe8d2a2;
    const turquoise = 0x45d6cc;
    const sand = 0xffc857;
    for (const y of [-0.6, 0.6]) {
      const cap = part(capCylinder, sandstone, 0, y, 1);
      cap.scale.set(0.27, 0.07, 0.22);
      const rim = part(hoop, brass, 0, y, 0.55);
      rim.scale.y = 0.3;
      const inlay = part(box, turquoise, 0, y, 1);
      inlay.scale.set(0.36, 0.05, 0.07);
      inlay.position.z = 0.075;
    }
    for (const x of [-0.32, 0.32]) {
      const rail = part(box, brass, x, 0, 1);
      rail.scale.set(0.045, 1.08, 0.06);
      for (const y of [-0.52, 0.52]) {
        part(sphere, brassDark, x, y, 0.07);
      }
    }
    const waist = part(hoop, turquoise, 0, 0, 0.17);
    const upperGlass = part(hoop, 0x8fe7e0, 0, 0.27, 0.24, root, 0.38);
    upperGlass.scale.y = 1.45;
    const lowerGlass = part(hoop, 0x8fe7e0, 0, -0.27, 0.24, root, 0.38);
    lowerGlass.scale.y = 1.45;
    const upperSand = part(sandCone, sand, 0, 0.27, 1, root, 0.68);
    upperSand.scale.set(0.23, 0.46, 0.16);
    upperSand.rotation.z = Math.PI;
    const lowerSand = part(sandCone, sand, 0, -0.27, 1, root, 0.68);
    lowerSand.scale.set(0.23, 0.46, 0.16);
    const particles = Array.from({ length: 7 }, (_, i) =>
      part(sphere, i % 2 ? 0xffe39a : 0xffc857, 0, 0, 0.05, root, 0.92));
    animate = (t, pop, reduced) => {
      const pulse = 1 + (reduced ? 0 : pop * 0.35);
      particles.forEach((particle, i) => {
        const u = ((i / particles.length) + t * 0.42) % 1;
        const angle = u * Math.PI * 2 + i * 1.7 + t * 1.4;
        const radius = 0.06 + 0.11 * Math.sin(u * Math.PI);
        particle.position.set(Math.cos(angle) * radius, -0.48 + u * 1.02, 0.07 + Math.sin(angle) * 0.03);
        particle.scale.setScalar((0.035 + (i % 3) * 0.012) * pulse);
      });
      lowerSand.scale.y = 0.46 * (0.85 + 0.15 * Math.sin(t * 3));
      waist.rotation.z = t * 0.8;
    };
  } else {
    part(hoop, 0x233855, 0, 0, 0.96);
    face('office');
    const papers = [-1, 1].map(side => {
      const sheet = part(box, 0xfff7dc, side * 0.68, 0, 1);
      sheet.scale.set(0.18, 0.25, 0.02);
      for (let i = 0; i < 3; i++) {
        part(box, i ? 0x435575 : 0xde4937, 0, 0.25 - i * 0.2, 1, sheet).scale.set(0.66, 0.08, 1);
      }
      return sheet;
    });
    const stamp = face('stamp');
    stamp.renderOrder = 7;
    stamp.rotation.z = 0.19;
    animate = (t, pop, reduced) => {
      papers.forEach((sheet, i) => {
        sheet.rotation.z = Math.sin(t * 3 + i) * 0.4;
        sheet.position.y = Math.sin(t * 2 + i) * 0.24;
      });
      stamp.material.opacity = pop > 0 ? Math.min(1, (1 - pop) * 3) : 0;
      stamp.scale.setScalar(reduced ? 0.83 : 0.83 + Math.max(0, 0.32 - pop) * 1.4);
    };
  }
  return {
    update(t: number, alpha: number, pop: number, reduced: boolean) {
      for (const [mat, opacityScale] of materials) mat.opacity = alpha * opacityScale;
      animate(reduced ? 0 : t, pop, reduced);
    },
    dispose() {
      for (const mat of materials.keys()) mat.dispose();
    },
  };
}
