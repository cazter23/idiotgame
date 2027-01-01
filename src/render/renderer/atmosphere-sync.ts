import * as THREE from 'three';
import type { Sim } from '../../sim/sim';
import type { AmbientLife } from '../ambient';
import type { Atmosphere } from '../atmosphere';
import { fromX } from '../coords';
import type { MidgroundView } from '../midground';
import type { MountainPresentation } from '../mountain-presentation';
import type { Flurries, Panorama } from '../panorama';
import type { ShadowSnap } from '../shadow-snap';
import type { SunView } from '../sun-view';
import type { WorldView } from '../world';
import { CAM_DIST, type EditorCamera } from './camera-rig';

/** The sky behind everything: vertical gradient + subtle azimuthal sun-scatter glow, repainted only when colours or sun shift. */
export class SkyGradient {
  readonly texture: THREE.CanvasTexture;
  private ctx: CanvasRenderingContext2D;
  private key = '';

  constructor() {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 256;
    this.ctx = c.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(c);
    this.texture.colorSpace = THREE.SRGBColorSpace;
  }

  invalidate() {
    this.key = '';
    this.texture.needsUpdate = true;
  }

  paint(top: THREE.Color, mid: THREE.Color, horizon: THREE.Color, sunGlow?: THREE.Color, sunNdcX = 0.4, sunNdcY = 0.5) {
    const [t, m, h] = [top, mid, horizon].map((c) => `#${c.getHexString()}`);
    const sg = sunGlow ? `#${sunGlow.getHexString()}` : '';
    const sx = Math.round(((sunNdcX + 1) * 0.5) * 64);
    const sy = Math.round(((1 - sunNdcY) * 0.5) * 256);
    const key = `${t}|${m}|${h}|${sg}|${Math.round(sx / 2)}|${Math.round(sy / 4)}`;
    if (key === this.key) return;
    this.key = key;
    const grad = this.ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, t);
    grad.addColorStop(0.52, m);
    grad.addColorStop(0.84, h);
    grad.addColorStop(1, h);
    this.ctx.fillStyle = grad;
    this.ctx.fillRect(0, 0, 64, 256);

    // Warm azimuthal atmospheric scattering bloom around the sun's sky position.
    if (sunGlow) {
      const r = Math.round(sunGlow.r * 255);
      const g = Math.round(sunGlow.g * 255);
      const b = Math.round(sunGlow.b * 255);
      const rad = this.ctx.createRadialGradient(sx, sy, 2, sx, sy, 92);
      rad.addColorStop(0, `rgba(${r},${g},${b},0.34)`);
      rad.addColorStop(0.45, `rgba(${r},${g},${b},0.12)`);
      rad.addColorStop(1, `rgba(${r},${g},${b},0)`);
      this.ctx.fillStyle = rad;
      this.ctx.fillRect(0, 0, 64, 256);
    }
    this.texture.needsUpdate = true;
  }
}

/** Sunset Sprint dusk progress from the run time: 0 at start, 0.45 by gold, 0.72 by silver, 1 by bronze. */
export function computeSprintSunset(sim: Sim, now = sim.now): number | undefined {
  if (sim.mode !== 'sprint') return undefined;
  const targets = sim.level.sprint;
  if (!targets || targets.bronzeSeconds <= 0) return Math.min(1, Math.max(0, now / 180000));
  const t = now / 1000;
  if (t <= 0) return 0;
  if (t >= targets.bronzeSeconds) return 1;
  const stops: readonly [number, number][] = [
    [0, 0],
    [targets.goldSeconds, 0.45],
    [targets.silverSeconds, 0.72],
    [targets.bronzeSeconds, 1],
  ];
  for (let i = 0; i < stops.length - 1; i++) {
    const [t0, s0] = stops[i];
    const [t1, s1] = stops[i + 1];
    if (t <= t1) {
      const u = t1 <= t0 ? 1 : (t - t0) / (t1 - t0);
      const eased = u * u * (3 - 2 * u);
      return s0 + (s1 - s0) * eased;
    }
  }
  return 1;
}

export interface AtmosphereSyncContext {
  sim: Sim;
  atmo: Atmosphere;
  activePresentations: MountainPresentation[];
  stormMood: number;
  stormSkyTint: THREE.Color;
  stormFogTint: THREE.Color;
  sky: SkyGradient;
  panorama: Panorama;
  snow: Flurries;
  fog: THREE.Fog;
  hemi: THREE.HemisphereLight;
  sun: THREE.DirectionalLight;
  sunCenter: THREE.Vector3;
  shadowSnap: ShadowSnap;
  camTarget: THREE.Vector3;
  camera: THREE.PerspectiveCamera;
  editorCamera: EditorCamera | null;
  reducedMotion: boolean;
  colorblindSafe: boolean;
  dangerInnerMat: THREE.MeshBasicMaterial;
  world: WorldView;
  midground: MidgroundView;
  ambient: AmbientLife;
  sunView: SunView;
  t: number;
}

/** Time of day for wherever the camera is on the climb: sky, fog, light, clouds and the sun. Returns the smoothed stormMood. */
export function applyAtmosphereStep(ctx: AtmosphereSyncContext, dt: number, summit?: Sim): number {
  const a = ctx.atmo.sample(fromX(ctx.camTarget.x), computeSprintSunset(ctx.sim));
  let wantStorm = 0;
  let tintSunGlow = false;
  for (const presentation of ctx.activePresentations) {
    const mood = presentation.stormMood?.(ctx.sim);
    if (!mood) continue;
    wantStorm = Math.max(wantStorm, mood.level);
    if (mood.tintSunGlow) tintSunGlow = true;
  }
  const stormMood = ctx.stormMood + (wantStorm - ctx.stormMood) * (1 - Math.exp(-dt * (wantStorm ? 1.8 : 1.1)));
  if (stormMood > 0.01) {
    a.skyTop.lerp(ctx.stormSkyTint, stormMood * 0.26);
    a.skyMid.lerp(ctx.stormSkyTint, stormMood * 0.16);
    a.fog.lerp(ctx.stormFogTint, stormMood * 0.28);
    a.lightIntensity *= 1 - stormMood * 0.18;
    if (tintSunGlow) a.sunGlow.lerp(ctx.stormFogTint, stormMood * 0.42);
  }
  ctx.sky.paint(a.skyTop, a.skyMid, a.skyHorizon, a.sunGlow, a.sun.x, a.sun.y);
  ctx.panorama.update(
    ctx.camera,
    a,
    ctx.reducedMotion ? 0 : ctx.t,
    ctx.sim.level.visualTheme ?? 'sunny',
    ctx.sim.level.themeOverrides,
  );
  ctx.snow.update(
    ctx.camTarget,
    dt,
    ctx.t,
    a.climb,
    ctx.sim.level.visualTheme ?? 'sunny',
    ctx.sim.wind,
    ctx.reducedMotion,
    ctx.sim.level.themeOverrides,
  );
  ctx.fog.color.copy(a.fog);
  const extraDist = ctx.editorCamera
    ? Math.max(0, CAM_DIST / Math.max(0.15, Math.min(3.5, ctx.editorCamera.zoom)) - CAM_DIST)
    : 0;
  const fogDensity = ctx.sim.level.themeOverrides?.fogDensity;
  if (fogDensity !== undefined) {
    if (fogDensity <= 0.02) {
      ctx.fog.near = 900;
      ctx.fog.far = 1600;
    } else {
      const inv = 1 / Math.max(0.15, fogDensity);
      ctx.fog.near = 54 * inv + extraDist;
      ctx.fog.far = 340 * inv + extraDist;
    }
  } else {
    ctx.fog.near = 54 + extraDist;
    ctx.fog.far = 340 + extraDist;
  }
  ctx.hemi.color.copy(a.hemiSky);
  ctx.hemi.groundColor.copy(a.hemiGround);
  ctx.hemi.intensity = a.hemiIntensity;
  ctx.sun.color.copy(a.light);
  ctx.sun.intensity = a.lightIntensity;
  const map = ctx.sun.shadow.mapSize;
  const sc = ctx.sun.shadow.camera;
  const center = ctx.shadowSnap.snap(
    ctx.sunCenter.set(ctx.camTarget.x, ctx.camTarget.y - 2, 0),
    a.lightFrom,
    (sc.right - sc.left) / map.x,
    (sc.top - sc.bottom) / map.y,
  );
  ctx.sun.position.copy(center).add(a.lightFrom);
  ctx.sun.target.position.copy(center);
  if (ctx.colorblindSafe) ctx.dangerInnerMat.color.setHex(0xffb52e);
  else ctx.dangerInnerMat.color.copy(a.danger);
  ctx.world.applyAtmosphere(a);
  ctx.midground.applyAtmosphere(a);
  ctx.ambient.applyAtmosphere(a);
  // Keep the campaign sun golden on Mt. Mirage (eclipse shadow mechanics stay local to the Eclipse Wheel & prisms).
  ctx.sunView.update(ctx.camera, a, ctx.t, ctx.sim.level.themeOverrides?.skyFx, summit);
  return stormMood;
}

export function createRendererLights(scene: THREE.Scene): {
  hemi: THREE.HemisphereLight;
  sun: THREE.DirectionalLight;
} {
  const hemi = new THREE.HemisphereLight(0xdff2ff, 0x6b5a48, 1.4);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -24;
  sc.right = 24;
  sc.top = 16;
  sc.bottom = -16;
  sc.near = 1;
  sc.far = 80;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);
  return { hemi, sun };
}

export function applyQualityPreset(
  quality: 'low' | 'medium' | 'high',
  renderer: THREE.WebGLRenderer,
  sun: THREE.DirectionalLight,
  snow: Flurries,
  panorama: Panorama,
  sunView: SunView,
  world: WorldView,
  fx: { setQuality(q: 'low' | 'medium' | 'high'): void },
): void {
  const dprCap = quality === 'low' ? 1 : quality === 'medium' ? 1.5 : 2;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, dprCap));
  const shadows = quality !== 'low';
  renderer.shadowMap.enabled = shadows;
  sun.castShadow = shadows;
  const mapSize = quality === 'medium' ? 1024 : 2048;
  if (shadows && sun.shadow.mapSize.x !== mapSize) {
    sun.shadow.mapSize.set(mapSize, mapSize);
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
  }
  renderer.shadowMap.needsUpdate = true;
  snow.enabled = shadows;
  panorama.setQuality(quality);
  sunView.setQuality(quality);
  world.setQuality(quality);
  fx.setQuality(quality);
}

export function createContextNoticeElement(): HTMLDivElement {
  const el = document.createElement('div');
  el.className = 'webgl-context-notice';
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');
  el.textContent = 'Graphics context interrupted — restoring…';
  Object.assign(el.style, {
    position: 'absolute', inset: '0', display: 'flex', alignItems: 'center', justifyContent: 'center',
    background: 'rgba(18, 22, 34, 0.78)', color: '#fff7e6', fontFamily: 'system-ui, -apple-system, sans-serif',
    fontSize: '15px', fontWeight: '600', letterSpacing: '0.02em', zIndex: '40', pointerEvents: 'none',
  });
  return el;
}

export function restoreRendererState(
  renderer: THREE.WebGLRenderer,
  sun: THREE.DirectionalLight,
  quality: 'low' | 'medium' | 'high',
): void {
  const dprCap = quality === 'low' ? 1 : quality === 'medium' ? 1.5 : 2;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, dprCap));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const shadows = quality !== 'low';
  renderer.shadowMap.enabled = shadows;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  sun.castShadow = shadows;
  sun.shadow.map?.dispose();
  sun.shadow.map = null;
  renderer.shadowMap.needsUpdate = true;
  renderer.resetState();
}

export function refreshSceneTexturesAfterRestore(scene: THREE.Scene): void {
  const texKeys = [
    'map', 'gradientMap', 'emissiveMap', 'alphaMap', 'roughnessMap',
    'metalnessMap', 'bumpMap', 'normalMap', 'aoMap', 'envMap',
  ] as const;
  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const mat of mats) {
      mat.needsUpdate = true;
      const record = mat as unknown as Record<string, unknown>;
      for (const key of texKeys) {
        const tex = record[key];
        if (tex instanceof THREE.Texture) tex.needsUpdate = true;
      }
      if (mat instanceof THREE.ShaderMaterial && mat.uniforms) {
        for (const uniform of Object.values(mat.uniforms)) {
          if (uniform && uniform.value instanceof THREE.Texture) {
            uniform.value.needsUpdate = true;
          }
        }
      }
    }
  });
}
