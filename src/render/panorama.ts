import * as THREE from 'three';
import type { LevelVisualTheme } from '../sim/level';
import type { WindState } from '../sim/sim';
import type { Atmosphere } from './atmosphere';
import { seededRng } from './rng';

// Paint three seamless paper cutouts once. Their different scroll rates give depth without
// filling the shadow map with thousands of distant trees.
function paint(layer: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 640;
  const ctx = canvas.getContext('2d')!;
  const random = seededRng(32 + layer);
  function shape(color: string | CanvasGradient, ...points: number[]) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    ctx.closePath();
    ctx.fill();
  }
  function wash(y: number, top: string, bottom: string) {
    const gradient = ctx.createLinearGradient(0, y, 0, y + 225);
    gradient.addColorStop(0, top);
    gradient.addColorStop(1, bottom);
    return gradient;
  }
  if (layer === 0) {
    // Place overlapping crags in two passes, lit on their left faces.
    for (let row = 0; row < 2; row++) {
      const light = wash(120, row ? '#92b9d6' : '#bad8ea', '#e2f3ef');
      const dark = wash(120, row ? '#658bb9' : '#94b3d5', '#c4e5ec');
      for (let i = 0; i < 10; i++) {
        const summit = i * 204.8 + random() * 80;
        const y = 83 + row * 62 + random() * 103;
        const w = 172 + random() * 110;
        const h = 200 + random() * 95;
        for (const offset of [-2048, 0, 2048]) {
          ctx.save();
          ctx.translate(summit + offset, y);
          ctx.scale(w / 200, h / 240);
          shape(light, -245,250,-99,93,-79,84,-49,42,-39,43,0,0,61,83,190,240,225,600,-245,600);
          shape(dark, 0,0,36,44,50,48,85,103,108,115,240,250,240,600,-110,600,-15,146,8,94,-9,76);
          shape('#ffffffed', -79,84,-49,42,-39,43,0,0,1,39,-5,69,-19,48,-39,75,-36,60);
          shape('#dce9fa', 0,0,36,44,50,48,75,87,43,65,49,79,17,47,13,61,-5,69);
          shape('#ffffff55', -105,136,-44,79,-65,115);
          shape('#435e9026', 35,74,112,171,64,130);
          ctx.restore();
        }
      }
    }
  } else {
    const near = layer === 2;
    const color = wash(near ? 304 : 242, near ? '#357882' : '#6595ae', near ? '#9bcdbd' : '#c8e8e6');
    function ridge(x: number) {
      const p = x * Math.PI / 1024;
      return (near ? 370 : 304) + Math.sin(3*p + layer)*40 + Math.cos(7*p)*13 + Math.sin(13*p)*6;
    }
    for (let x = 0; x < 2048; x += 4) {
      const h = (near ? 48 : 22) * (0.22 + random());
      const w = h * 0.24;
      const y = ridge(x);
      shape(color, x,y,x+5,ridge(x+5),x+5,640,x,640);
      for (const cx of [x, x + (x < 1024 ? 2048 : -2048)]) {
        shape(color, cx,y-h,cx+w*.7,y-h*.43,cx+w*.4,y-h*.47,cx+w,y+6,cx-w,y+6,cx-w*.4,y-h*.47,cx-w*.7,y-h*.43);
      }
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  return map;
}

export class Panorama {
  private layers = [0, 1, 2].map((i) => {
    const material = new THREE.MeshBasicMaterial({ map: paint(i), fog: false, alphaTest: 0.45 });
    return new THREE.Mesh(new THREE.PlaneGeometry(), material);
  });
  private auroraUniforms = {
    uTime: { value: 0 },
    uOpacity: { value: 0 },
  };
  private aurora: THREE.Mesh;
  private auroraAllowed = true;

  constructor(scene: THREE.Scene) {
    scene.add(...this.layers);
    // Single undulating Aurora Borealis curtain ribbon mesh (emerald #4cf5b5 + violet #9a6bff).
    const auroraGeo = new THREE.PlaneGeometry(1, 1, 24, 1);
    const auroraMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
      uniforms: this.auroraUniforms,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          float waveA = sin(vUv.x * 7.5 + uTime * 0.55) * 0.14 + sin(vUv.x * 15.0 - uTime * 0.38) * 0.06;
          float waveB = cos(vUv.x * 5.2 - uTime * 0.42) * 0.12 + sin(vUv.x * 11.5 + uTime * 0.65) * 0.05;
          float bandA = smoothstep(0.0, 0.22, vUv.y - 0.34 - waveA) * (1.0 - smoothstep(0.56 + waveA, 0.96, vUv.y));
          float bandB = smoothstep(0.0, 0.2, vUv.y - 0.44 - waveB) * (1.0 - smoothstep(0.68 + waveB, 0.98, vUv.y));
          float curtain = 0.65 + 0.35 * sin(vUv.x * 38.0 + uTime * 0.9 + sin(vUv.x * 9.0) * 2.0);
          float edge = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
          vec3 emerald = vec3(0.298, 0.961, 0.710);
          vec3 violet = vec3(0.604, 0.420, 1.000);
          vec3 col = mix(emerald, violet, smoothstep(0.45, 0.85, vUv.y - waveA * 0.5));
          float alpha = clamp((bandA * 0.72 + bandB * 0.48) * curtain, 0.0, 1.0) * edge * uOpacity;
          gl_FragColor = vec4(col, alpha);
          #include <colorspace_fragment>
        }`,
    });
    this.aurora = new THREE.Mesh(auroraGeo, auroraMat);
    this.aurora.visible = false;
    this.aurora.frustumCulled = false;
    scene.add(this.aurora);
  }

  setQuality(quality: 'low' | 'medium' | 'high') {
    this.auroraAllowed = quality !== 'low';
    if (!this.auroraAllowed) this.aurora.visible = false;
  }

  update(camera: THREE.PerspectiveCamera, a: Atmosphere, t = 0, theme: LevelVisualTheme = 'sunny') {
    this.layers.forEach((plane, i) => {
      const depth = 340 - i * 33;
      const height = 2 * depth * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      plane.position.copy(camera.position);
      plane.quaternion.copy(camera.quaternion);
      plane.translateZ(-depth);
      plane.scale.set(height * camera.aspect, height, 1);
      const map = plane.material.map!;
      map.repeat.x = camera.aspect * 640 / 2048;
      map.offset.x = 0.5 - map.repeat.x / 2 + camera.position.x * [0.002, 0.005, 0.009][i];
      // As Gary climbs, the tree line sinks below the snowfields.
      map.offset.y = a.climb * (i === 0 ? 0.07 : i * 0.165);
      plane.material.color.setRGB(1, 1, 1).lerp(a.fog, 0.18 + 0.66 * a.climb);
    });

    const auroraStrength =
      theme === 'glacier-aurora' && this.auroraAllowed
        ? 0.22 + 0.62 * THREE.MathUtils.smoothstep(a.climb, 0.35, 0.72)
        : 0;
    this.aurora.visible = auroraStrength > 0.01;
    if (this.aurora.visible) {
      const depth = 355;
      const height = 2 * depth * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      this.aurora.position.copy(camera.position);
      this.aurora.quaternion.copy(camera.quaternion);
      this.aurora.translateZ(-depth);
      this.aurora.translateY(height * 0.16);
      this.aurora.scale.set(height * camera.aspect * 1.15, height * 0.52, 1);
      this.auroraUniforms.uTime.value = t;
      this.auroraUniforms.uOpacity.value = auroraStrength;
    }
  }
}

function softFlakeTexture() {
  const size = 32;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.85)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Snow falls behind the action in one draw call. Wrap positions in camera space
 * so there's no empty patch when the view catches up after a fall. */
export class Flurries {
  private positions = new THREE.BufferAttribute(new Float32Array(180 * 3), 3);
  private flakes = new THREE.Points(
    new THREE.BufferGeometry(),
    new THREE.PointsMaterial({
      size: 0.22,
      map: softFlakeTexture(),
      alphaTest: 0.04,
      color: 0xfffbf1,
      transparent: true,
      depthWrite: false,
    }),
  );

  constructor(scene: THREE.Scene) {
    this.flakes.geometry.setAttribute('position', this.positions);
    this.flakes.frustumCulled = false;
    scene.add(this.flakes);
  }

  enabled = true;
  private windShiftX = 0;

  update(
    center: THREE.Vector3,
    dt: number,
    t: number,
    climb: number,
    theme: LevelVisualTheme = 'sunny',
    wind?: WindState,
    reducedMotion = false,
  ) {
    if (!this.enabled) {
      this.flakes.visible = false;
      return;
    }
    const opacity =
      theme === 'glacier-aurora'
        ? 0.52 + 0.4 * THREE.MathUtils.smoothstep(climb, 0.25, 0.78)
        : theme === 'autumn-storm'
          ? (THREE.MathUtils.smoothstep(climb, 0.24, 0.42) * 0.48 +
              THREE.MathUtils.smoothstep(climb, 0.52, 0.72) * 0.52) *
            (1 - 0.22 * THREE.MathUtils.smoothstep(climb, 0.95, 1.0))
          : THREE.MathUtils.smoothstep(climb, 0.68, 0.82) * (1 - 0.35 * THREE.MathUtils.smoothstep(climb, 0.94, 1.0));
    this.flakes.visible = opacity > 0;
    if (!this.flakes.visible) return;
    this.flakes.material.opacity = opacity * 0.85;
    this.flakes.position.copy(center);
    if (!reducedMotion && wind && wind.strength > 0) {
      this.windShiftX += dt * wind.dir * wind.strength * 18;
    }
    const motionT = reducedMotion ? 0 : t;
    const wrap = THREE.MathUtils.euclideanModulo;
    for (let i = 0; i < this.positions.count; i++) {
      const speed = 1 + (i % 7) * 0.14;
      const windFactor = 0.75 + (i % 5) * 0.12;
      const x =
        wrap(13.37 * i - center.x - motionT * speed + this.windShiftX * windFactor + Math.sin(motionT + i) * 0.4, 48) -
        24;
      const y = wrap(9.715 * i - center.y - motionT * speed, 20) - 10;
      this.positions.setXYZ(i, x, y, -2 - (i % 13));
    }
    this.positions.needsUpdate = true;
  }
}
