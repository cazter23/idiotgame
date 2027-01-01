import * as THREE from 'three';
import type { CustomLookDef, LevelVisualTheme } from '../sim/level';
import type { WindState } from '../sim/sim';
import type { Atmosphere } from './atmosphere';
import { seededRng } from './rng';
import { resolveTheme, type PanoramaStyle } from './themes';

// Inlined from sizzle-islands.ts so the canvas painter modules split cleanly out of the main bundle.
const ISLAND_SHADER = /* glsl */ `
if (uIsland.x >= 0.0) {
  float climb = uIsland.y;
  float t = uIsland.z;
  float heat = smoothstep(.32,.72,climb);
  vec2 q = vec2(vMapUv.x*2048.0-1110.0,vMapUv.y*640.0-512.0);
  if (uIsland.x < .5) {
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.08,.027,.11)+diffuseColor.rgb*.36,heat*(1.0-diffuseColor.r));
    float blast = pow(.5+.5*sin(t*1.3),5.0)*heat;
    float rise = max(q.y,0.);
    float drift = rise*(.42+.12*sin(t*.43))+sin(rise*.058-t*.75)*rise*.09;
    float plume = abs(q.x-drift)/(10.+heat*22.+rise*(.26+.32*heat));
    float smoke = (1.-smoothstep(.42,1.,plume+.11*sin(rise*.23-t*1.6))) *
      smoothstep(-3.,6.,q.y)*(1.-smoothstep(28.+heat*80.,87.+heat*110.,rise));
    vec3 ash = mix(vec3(.96,.84,.68),vec3(.12,.056,.14),smoothstep(.08,.56,climb));
    diffuseColor.rgb=mix(diffuseColor.rgb,ash,smoke);
    diffuseColor.a=max(diffuseColor.a,smoke*.86);
    float glow = exp(-length(q*vec2(.8,1.))/(24.+41.*heat+blast*22.));
    diffuseColor.rgb+=vec3(1.,.25,.019)*glow*(.31+heat+blast);
    diffuseColor.a=max(diffuseColor.a,glow*heat);
    // Short ballistic trails above the rim, confined to the distant cone.
    if (rise>0. && abs(q.x)<135. && heat>0. && t>0.) {
      float lane=floor(q.x/11.);
      float age=fract(t*.53+sin(lane*37.)*28.);
      float height=(1.-abs(lane)*.076)*(72.+blast*52.);
      float trail=abs(rise-4.*age*(1.-age)*height);
      float spark=(1.-smoothstep(0.,6.,trail))*(1.-smoothstep(.06,.2,abs(fract(q.x/11.)-.5)));
      diffuseColor.rgb+=vec3(1.,.55,.12)*spark*heat;
      diffuseColor.a=max(diffuseColor.a,spark*heat);
    }
  } else if (uIsland.x < 1.5) {
    // Short reflections break up the surface without drawing continuous stripes
    // across the screen. The lake has a darker shelf at its distant shore.
    float ripple=sin(q.y*.57+t*.82+sin(q.x*.074+q.y*.19));
    float glint=smoothstep(.82,1.,ripple)*smoothstep(.4,.96,cos(q.x*.046+q.y*.59-t*.51));
    float channel=sin(q.y*.09+sin(q.x*.016+t*.2)+sin(q.x*.028-q.y*.05));
    float bank=-151.+7.*sin(q.x*.012)+3.*sin(q.x*.043);
    vec3 lake=mix(vec3(.32,.024,.039),vec3(.75,.096,.024),smoothstep(-.84,.7,channel));
    lake=mix(lake,vec3(.095,.035,.09),smoothstep(bank-18.,bank,q.y));
    diffuseColor.a*=1.-heat*smoothstep(bank-1.,bank+2.,q.y);
    diffuseColor.rgb=mix(diffuseColor.rgb,lake,heat)+vec3(.29,.17,.08)*glint;
  } else {
    // Replace the treeline with an uneven rim of basalt and distant lava falls.
    float ridgeX=fract(vMapUv.x)*6.283185;
    float ridge=-209.+38.*sin(5.*ridgeX)+23.*cos(9.*ridgeX)+7.*floor(1.6*sin(37.*ridgeX));
    float rock=1.-smoothstep(ridge-1.,ridge+1.,q.y);
    float drops=sin(13.*ridgeX+.02*sin(q.y*.08));
    vec3 wall=vec3(.064,.021,.071)+.019*sin(68.*ridgeX);
    if(drops>.992) wall+=vec3(.64,.12,.02)*(.86+.14*sin(q.y*.13-t*3.));
    diffuseColor.rgb=mix(diffuseColor.rgb,wall,heat);
    diffuseColor.a=mix(diffuseColor.a,rock,heat);
  }
}`;

type AsyncPanoramaStyle = 'autumn' | 'glacier' | 'desert' | 'volcanic';
type PanoramaPainter = (ctx: CanvasRenderingContext2D, layer: number, random: () => number) => void;

const ASYNC_PAINTER_LOADERS: Readonly<Record<AsyncPanoramaStyle, () => Promise<PanoramaPainter>>> = {
  autumn: async () => (await import('./blunder-valley')).paintTimberValley,
  glacier: async () => (await import('./wipeout-range')).paintWinterRange,
  desert: async () => {
    const { paintKingdom } = await import('./mirage-kingdom');
    return (ctx, layer) => paintKingdom(ctx, layer);
  },
  volcanic: async () => (await import('./sizzle-islands')).paintIslands,
};

function isAsyncStyle(style: PanoramaStyle): style is AsyncPanoramaStyle {
  return style in ASYNC_PAINTER_LOADERS;
}

const disposedPanoramaTextures = new WeakSet<THREE.CanvasTexture>();
const paintedAsyncStyles = new Set<AsyncPanoramaStyle>();
const pendingAsyncPainters = new Map<AsyncPanoramaStyle, Promise<PanoramaPainter>>();

function makeBlankPanoramaTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 640;
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.addEventListener('dispose', () => disposedPanoramaTextures.add(map));
  return map;
}

function loadAsyncPainter(style: AsyncPanoramaStyle): Promise<PanoramaPainter> {
  let promise = pendingAsyncPainters.get(style);
  if (!promise) {
    promise = ASYNC_PAINTER_LOADERS[style]().catch((err) => {
      if (pendingAsyncPainters.get(style) === promise) pendingAsyncPainters.delete(style);
      throw err;
    });
    pendingAsyncPainters.set(style, promise);
  }
  return promise;
}

const WHITE_COLOR = new THREE.Color(0xffffff);

const STYLE_SEEDS: Record<PanoramaStyle, number> = {
  sunny: 32,
  autumn: 112,
  glacier: 224,
  volcanic: 336,
  desert: 448,
  celestial: 560,
  minimal: 672,
  none: 784,
  city: 896,
  monoliths: 1008,
};

const panoramaTexCache = new Map<PanoramaStyle, readonly [THREE.CanvasTexture, THREE.CanvasTexture, THREE.CanvasTexture]>();

// Paint three seamless paper cutouts per theme lazily. Their different scroll rates give depth without
// filling the shadow map with thousands of distant trees.
function paint(layer: 0 | 1 | 2, style: PanoramaStyle) {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 640;
  const ctx = canvas.getContext('2d')!;
  const random = seededRng(STYLE_SEEDS[style] + layer);
  function shape(color: string | CanvasGradient, ...points: number[]) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    ctx.closePath();
    ctx.fill();
  }
  function wash(y: number, top: string, bottom: string, h = 225) {
    const gradient = ctx.createLinearGradient(0, y, 0, y + h);
    gradient.addColorStop(0, top);
    gradient.addColorStop(1, bottom);
    return gradient;
  }

  if (style === 'sunny') {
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
      for (let x = 0; x < 2048; x += 6) {
        const y = ridge(x);
        shape(color, x, y, x + 7, ridge(x + 7), x + 7, 640, x, 640);
        // Softer layered evergreen clusters instead of uniform spiky sawteeth.
        const h = (near ? 44 : 22) * (0.35 + random() * 0.85);
        const w = h * (0.3 + random() * 0.12);
        for (const cx of [x, x + (x < 1024 ? 2048 : -2048)]) {
          shape(color, cx, y - h, cx + w * 0.65, y - h * 0.45, cx + w * 0.42, y - h * 0.5, cx + w, y + 6, cx - w, y + 6, cx - w * 0.42, y - h * 0.5, cx - w * 0.65, y - h * 0.45);
        }
      }
      // Subtle translucent valley mist band along the lower ridge base for depth separation.
      const valleyMist = wash(near ? 445 : 375, 'rgba(224, 242, 248, 0)', 'rgba(224, 242, 248, 0.34)', 180);
      ctx.fillStyle = valleyMist;
      ctx.fillRect(0, near ? 445 : 375, 2048, 240);
    }
  } else if (style === 'celestial') {
    if (layer === 0) {
      // Distant stepped towers disappear into the cloud sea below the campus.
      for (let i = 0; i < 14; i++) {
        const cx = i * 2048 / 14 + random() * 70;
        const y = 106 + random() * 195;
        const w = 26 + random() * 38;
        for (const offset of [-2048, 0, 2048]) {
          const x = cx + offset;
          for (let tier = 0; tier < 4; tier++) {
            const width = w * (0.4 + tier * 0.55);
            ctx.fillStyle = wash(y, '#abb6e7', '#ede4ff', 290);
            ctx.fillRect(x-width/2, y+tier*37, width, 540);
            ctx.fillStyle = '#fff7df99';
            ctx.fillRect(x-width/2, y+tier*37, width, 4);
            ctx.fillRect(x-width/2, y+tier*37, width*0.25, 36);
          }
          ctx.fillStyle = '#ffdd9e';
          ctx.fillRect(x-1.5,y-54,3,54);
          ctx.beginPath();
          ctx.arc(x,y-44,9,0,Math.PI*2);
          ctx.strokeStyle = '#ffedbc';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }
    } else {
      // Layered sunlit cumulus cloud ocean + slender marble viaduct silhouettes.
      const near = layer === 2;
      const cloudFill = wash(near ? 310 : 250, near ? '#ffffff' : '#edf2ff', near ? '#d4e0fa' : '#b8c8eb', 280);
      for (let x = 0; x < 2048; x += 64) {
        const y = (near ? 385 : 320) + Math.sin((x * Math.PI) / 512 + layer) * 28;
        const rx = 56 + random() * 44;
        const ry = 32 + random() * 24;
        ctx.fillStyle = cloudFill;
        for (const cx of [x, x + (x < 1024 ? 2048 : -2048)]) {
          ctx.beginPath();
          ctx.ellipse(cx, y, rx, ry, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillRect(cx - rx, y, rx * 2, 640 - y);
        }
      }
    }
  } else if (style === 'minimal') {
    // Neutral grayscale layered mountain ridges (tinted live by custom palette + fog).
    const topC = layer === 0 ? '#d8dce6' : layer === 1 ? '#b2bac8' : '#8590a2';
    const botC = layer === 0 ? '#f0f2f7' : layer === 1 ? '#d4dae4' : '#aeb7c6';
    const base = layer === 0 ? 255 : layer === 1 ? 330 : 405;
    const amp = layer === 0 ? 78 : layer === 1 ? 52 : 34;
    const fill = wash(base - amp, topC, botC, 280);
    ctx.beginPath();
    ctx.moveTo(0, 640);
    for (let x = 0; x <= 2048; x += 16) {
      const p = (x * Math.PI) / 1024;
      const y = base - Math.abs(Math.sin(p * (2 + layer) + layer * 1.1)) * amp - Math.cos(p * (5 + layer)) * (amp * 0.28);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(2048, 640);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  } else if (style === 'city') {
    // Neutral silhouetted urban skyline with subtle lit window flecks (tinted live by custom palette).
    const body = layer === 0 ? '#aeb6c4' : layer === 1 ? '#8791a3' : '#657082';
    const lit = layer === 0 ? 'rgba(255,250,235,0.45)' : 'rgba(255,244,210,0.78)';
    const base = layer === 0 ? 370 : layer === 1 ? 425 : 475;
    ctx.fillStyle = body;
    ctx.fillRect(0, base, 2048, 640 - base);
    let x = 0;
    while (x < 2048) {
      const w = 28 + Math.floor(random() * (layer === 0 ? 52 : 68));
      const h = 45 + Math.floor(random() * (layer === 0 ? 195 : layer === 1 ? 150 : 105));
      const top = base - h;
      ctx.fillStyle = body;
      ctx.fillRect(x, top, w - 3, h + 12);
      if (random() > 0.65) {
        ctx.fillRect(x + w * 0.45, top - 24, 3, 24);
      }
      ctx.fillStyle = lit;
      for (let wy = top + 10; wy < base - 8; wy += 12) {
        for (let wx = x + 6; wx < x + w - 10; wx += 10) {
          if (random() > 0.58) ctx.fillRect(wx, wy, 4, 5);
        }
      }
      x += w + Math.floor(random() * 14);
    }
  } else if (style === 'monoliths') {
    // Surreal floating megaliths & tall ancient obelisks (neutral grayscale, tinted live).
    const colLit = layer === 0 ? '#d2d8e4' : layer === 1 ? '#a8b1c4' : '#7e889c';
    const colDark = layer === 0 ? '#adb6c8' : layer === 1 ? '#808aa0' : '#5c667a';
    const count = layer === 0 ? 8 : layer === 1 ? 10 : 7;
    for (let i = 0; i < count; i++) {
      const cx = (i + 0.35 + random() * 0.45) * (2048 / count);
      const w = 36 + random() * (layer === 0 ? 64 : 48);
      const h = 110 + random() * (layer === 0 ? 170 : 130);
      const top = (layer === 0 ? 130 : layer === 1 ? 210 : 285) + random() * 80;
      const floating = i % 3 === 1;
      for (const offset of [-2048, 0, 2048]) {
        const mx = cx + offset;
        const bot = floating ? top + h : 640;
        shape(colLit, mx - w * 0.5, bot, mx - w * 0.38, top, mx, top - 16, mx, bot);
        shape(colDark, mx, top - 16, mx + w * 0.38, top, mx + w * 0.5, bot, mx, bot);
        if (floating) {
          shape(colDark, mx - w * 0.32, bot, mx + w * 0.32, bot, mx, bot + 28);
        }
      }
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.addEventListener('dispose', () => disposedPanoramaTextures.add(map));
  return map;
}

function getPanoramaTextures(style: PanoramaStyle): readonly [THREE.CanvasTexture, THREE.CanvasTexture, THREE.CanvasTexture] {
  let triplet = panoramaTexCache.get(style);
  if (triplet && triplet.some((tex) => disposedPanoramaTextures.has(tex))) {
    panoramaTexCache.delete(style);
    if (isAsyncStyle(style)) paintedAsyncStyles.delete(style);
    triplet = undefined;
  }
  if (!triplet) {
    triplet = isAsyncStyle(style)
      ? [makeBlankPanoramaTexture(), makeBlankPanoramaTexture(), makeBlankPanoramaTexture()]
      : [paint(0, style), paint(1, style), paint(2, style)];
    panoramaTexCache.set(style, triplet);
  }
  return triplet;
}

const STAR_COUNT = 88;

function createStarfield() {
  const random = seededRng(907);
  const positions = new Float32Array(STAR_COUNT * 3);
  const phases = new Float32Array(STAR_COUNT);
  const sizes = new Float32Array(STAR_COUNT);
  const colors = new Float32Array(STAR_COUNT * 3);
  const col = new THREE.Color();
  const palette = [0xffffff, 0xfff5d6, 0xd8f0ff, 0xffe4c4];
  for (let i = 0; i < STAR_COUNT; i++) {
    positions[i * 3] = (random() - 0.5) * 1.08;
    positions[i * 3 + 1] = 0.04 + random() * 0.45;
    positions[i * 3 + 2] = 0;
    phases[i] = random() * Math.PI * 2;
    sizes[i] = 3.0 + random() * 3.6;
    col.setHex(palette[i % palette.length]);
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const uniforms = {
    uTime: { value: 0 },
    uOpacity: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    blending: THREE.AdditiveBlending,
    vertexColors: true,
    uniforms,
    vertexShader: /* glsl */ `
      attribute float aPhase;
      attribute float aSize;
      uniform float uTime;
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        vColor = color;
        vTwinkle = 0.62 + 0.38 * sin(uTime * (1.7 + fract(aPhase) * 1.4) + aPhase);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * (0.85 + 0.3 * vTwinkle);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5)) * 2.0;
        float glow = smoothstep(1.0, 0.0, d);
        glow = glow * glow;
        gl_FragColor = vec4(vColor, glow * vTwinkle * uOpacity);
        #include <colorspace_fragment>
      }`,
  });
  const points = new THREE.Points(geo, mat);
  points.name = 'panoramaStarfield';
  points.visible = false;
  points.frustumCulled = false;
  return { points, geo, mat, uniforms };
}

export class Panorama {
  private currentStyle: PanoramaStyle = 'sunny';
  private layers: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[];
  private layerUniforms: { uHeat: { value: number }; uIsland: { value: THREE.Vector3 }; uFogColor: { value: THREE.Color }; uHaze: { value: number } }[] = [];
  private baseCamY: number | null = null;
  private auroraUniforms = {
    uTime: { value: 0 },
    uOpacity: { value: 0 },
    uFlare: { value: 0 },
    uPolar: { value: 0 },
    uCamX: { value: 0 },
  };
  private aurora: THREE.Mesh;
  private auroraFlare = 0;
  private lastAuroraT: number | null = null;
  private starField: THREE.Points;
  private starUniforms: { uTime: { value: number }; uOpacity: { value: number } };
  private starGeo: THREE.BufferGeometry;
  private starMat: THREE.ShaderMaterial;
  private volcanoGlowUniforms = {
    uTime: { value: 0 },
    uIntensity: { value: 0 },
    uCamX: { value: 0 },
  };
  private volcanoGlow: THREE.Mesh;
  private stormFrontUniforms = {
    uTime: { value: 0 },
    uIntensity: { value: 0 },
    uCamX: { value: 0 },
    uFlashScale: { value: 1 },
  };
  private stormFront: THREE.Mesh;
  private auroraAllowed = true;
  private reducedMotion = false;
  private styleGen = 0;
  private disposed = false;

  constructor(scene: THREE.Scene) {
    const initialMaps = getPanoramaTextures('sunny');
    this.layers = ([0, 1, 2] as const).map((i) => {
      // Soft translucent layers with true atmospheric perspective haze mix (preserving glowing volcano/snow peaks!).
      const uniforms = { uHeat: { value: -1 }, uIsland: { value: new THREE.Vector3(-1, 0, 0) }, uFogColor: { value: new THREE.Color(0xc4e5fb) }, uHaze: { value: 0.25 } };
      this.layerUniforms.push(uniforms);
      const material = new THREE.MeshBasicMaterial({
        map: initialMaps[i],
        fog: false,
        transparent: true,
        depthWrite: false,
        alphaTest: 0.01,
      });
      material.onBeforeCompile = (shader) => {
        shader.uniforms.uHeat = uniforms.uHeat;
        shader.uniforms.uIsland = uniforms.uIsland;
        shader.uniforms.uFogColor = uniforms.uFogColor;
        shader.uniforms.uHaze = uniforms.uHaze;
        shader.fragmentShader =
          'uniform float uHeat; uniform vec3 uIsland; uniform vec3 uFogColor; uniform float uHaze;\n' +
          shader.fragmentShader.replace(
            '#include <map_fragment>',
            `#include <map_fragment>
            if (uHeat >= 0.0) {
              float shimmer = sin(vMapUv.y * 340.0 + uHeat * 3.0 + sin(vMapUv.x * 120.0));
              diffuseColor = vec4(diffuse, opacity) * texture2D(map, vMapUv + vec2(0.00026 * shimmer, 0.0));
            }
            ${ISLAND_SHADER}
            // Preserve soft distant volcanic glow while letting atmospheric perspective push the panorama far back!
            float glowKeep = smoothstep(0.35, 0.85, diffuseColor.r - diffuseColor.b * 0.85);
            diffuseColor.rgb = mix(diffuseColor.rgb, uFogColor, uHaze * (1.0 - glowKeep * 0.48));`,
          );
      };
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(), material);
      mesh.frustumCulled = false;
      // Leave room at -20 so SunView's disc/halo can set behind the nearer mountain ridges (-18, -16) while sunbeams (-12) wash across valleys!
      mesh.renderOrder = -22 + i * 3;
      return mesh;
    });
    scene.add(...this.layers);
    // Single mesh hosting 2 parallax-staggered arched Aurora Borealis curtains via FBM noise (1 draw call, scene child index 3).
    const auroraGeo = new THREE.PlaneGeometry(1, 1, 32, 1);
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
        uniform float uFlare;
        uniform float uPolar;
        uniform float uCamX;
        varying vec2 vUv;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float vnoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          float a = hash21(i);
          float b = hash21(i + vec2(1.0, 0.0));
          float c = hash21(i + vec2(0.0, 1.0));
          float d = hash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
        }

        float fbm(vec2 p) {
          float v = 0.0;
          float amp = 0.5;
          for (int i = 0; i < 3; i++) {
            v += amp * vnoise(p);
            p = p * 2.03 + vec2(17.1, 31.7);
            amp *= 0.5;
          }
          return v;
        }

        // Single arched drapery curtain: crisp emerald lower hem, sinuous folds, wispy upward rays.
        vec4 curtainLayer(vec2 uv, float shiftX, float baseY, float height, float scaleX, float speed, float t, float seed) {
          float dx = (uv.x - 0.5) * 1.85;
          float arch = (1.0 - dx * dx) * 0.09;
          float x = (uv.x + shiftX) * scaleX + seed;
          float drift = t * speed;
          float fold = sin(x * 2.15 + drift * 0.35 + fbm(vec2(x * 0.6, seed)) * 2.1) * 0.13
                     + (fbm(vec2(x * 1.05 - drift * 0.14, seed * 0.7)) - 0.5) * 0.12;
          float yBase = baseY + arch + fold;
          float h = uv.y - yBase;
          if (h < -0.025 || h > height) return vec4(0.0);

          // Strong ribbon gaps so bright folds drape organically over the starry sky.
          float cluster = smoothstep(0.28, 0.72, fbm(vec2(x * 0.75 - drift * 0.1, seed + 3.1)));
          // Prominent vertical ray striations driven by domain-warped FBM.
          float warp = fbm(vec2(x * 1.8 + drift * 0.14, h * 1.6 - drift * 0.08)) * 1.35;
          float rays = smoothstep(0.18, 0.82, fbm(vec2(x * 6.8 + warp, h * 0.32 + drift * 0.08)));
          float rayCurtain = 0.22 + 0.78 * rays;

          // Iconic aurora vertical profile: glowing emerald hem launching tall wispy green->violet rays.
          float lowerHem = smoothstep(-0.02, 0.045, h);
          float hemLine = exp(-abs(h - 0.04) * 14.0) * 0.62;
          float upperFade = pow(max(0.0, 1.0 - h / height), 0.92);
          float density = lowerHem * upperFade * rayCurtain * (0.35 + 0.65 * cluster);
          density = clamp(density + hemLine * rayCurtain * (0.35 + 0.65 * cluster), 0.0, 1.0);

          float tCol = clamp(h / height, 0.0, 1.0);
          vec3 emerald = vec3(0.08, 0.92, 0.56);
          vec3 cyan = vec3(0.12, 0.78, 0.94);
          vec3 violet = vec3(0.62, 0.30, 1.00);
          vec3 magenta = vec3(1.00, 0.36, 0.80);
          vec3 col = mix(emerald, cyan, smoothstep(0.18, 0.52, tCol));
          col = mix(col, mix(violet, magenta, 0.16 + uFlare * 0.64), smoothstep(0.45, 0.92, tCol));
          col += emerald * hemLine * 0.32;
          return vec4(col, density);
        }

        void main() {
          float speed = 1.0 + uFlare * 0.95;
          float t = uTime * speed;
          vec4 cA = curtainLayer(vUv, uCamX * 0.008, 0.20, 0.54, 3.2, 0.18, t, 1.7);
          vec4 cB = curtainLayer(vUv, uCamX * 0.0045, 0.36, 0.48, 2.5, -0.15, t, 9.4);
          vec3 col = cA.rgb * cA.a + cB.rgb * cB.a * 0.82;
          // A saturated green hem and lavender tips survive the additive blend at dusk.
          col *= mix(vec3(1.0), vec3(0.48, 1.36, 0.75), uPolar);
          col *= 1.0 + uFlare * 0.58;
          float sideEdge = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
          float topEdge = smoothstep(1.0, 0.84, vUv.y);
          float alpha = clamp((cA.a * 0.88 + cB.a * 0.68) * (1.0 + uFlare * 0.65), 0.0, 1.0)
                      * sideEdge * topEdge * uOpacity * 0.92;
          gl_FragColor = vec4(col, alpha);
          #include <colorspace_fragment>
        }`,
    });
    this.aurora = new THREE.Mesh(auroraGeo, auroraMat);
    this.aurora.visible = false;
    this.aurora.frustumCulled = false;
    this.aurora.renderOrder = -24;
    // Keep aurora as scene child index 3 (right after the 3 ridge planes).
    scene.add(this.aurora);

    const stars = createStarfield();
    this.starField = stars.points;
    this.starField.renderOrder = -26;
    this.starGeo = stars.geo;
    this.starMat = stars.mat;
    this.starUniforms = stars.uniforms;
    scene.add(this.starField);

    // Volcanic caldera sky underglow & rising backlit thermal heat-haze veil (Mt. Sizzle's counterpart to Wipeout's Aurora!).
    const volcanoGlowGeo = new THREE.PlaneGeometry(1, 1);
    const volcanoGlowMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
      uniforms: this.volcanoGlowUniforms,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uIntensity;
        uniform float uCamX;
        varying vec2 vUv;

        void main() {
          // Rising molten caldera glow pooling along the lower horizon with slow swaying heat-plume pillars
          float px = vUv.x * 6.5 + uCamX * 0.008;
          float waveA = sin(px * 1.4 + uTime * 0.35 + sin(vUv.y * 4.5 - uTime * 0.6)) * 0.5 + 0.5;
          float waveB = cos(px * 2.6 - uTime * 0.28 + sin(vUv.y * 6.0 - uTime * 0.85)) * 0.5 + 0.5;
          float plumes = smoothstep(0.25, 0.92, waveA * 0.6 + waveB * 0.4);
          float lowBand = pow(max(0.0, 1.0 - vUv.y * 1.38), 1.85);
          float pillarFade = pow(max(0.0, 1.0 - vUv.y * 1.05), 1.45) * plumes * 0.52;
          float sideFade = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);

          // Crisp organic rising glowing embers drifting across the caldera sky (jittered in both X & Y)
          vec2 eUv = vec2(vUv.x * 36.0 + uCamX * 0.03, vUv.y * 20.0 - uTime * 0.42);
          vec2 cell = floor(eUv);
          vec2 f = fract(eUv);
          float hx = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
          float hy = fract(sin(dot(cell, vec2(269.5, 183.3))) * 43758.5453);
          vec2 eCenter = vec2(0.2 + 0.6 * fract(hx + sin(hy * 6.283 + uTime * 0.9) * 0.14), 0.2 + 0.6 * hy);
          vec2 eDelta = (f - eCenter) * vec2(1.15, 1.0);
          float spark = step(0.86, hx) * smoothstep(0.11, 0.015, length(eDelta)) * (0.45 + 0.55 * sin(uTime * 4.5 + hy * 12.0));

          vec3 crimson = vec3(0.86, 0.16, 0.06);
          vec3 amber = vec3(1.0, 0.54, 0.14);
          vec3 gold = vec3(1.0, 0.86, 0.38);
          vec3 col = mix(crimson, amber, clamp(lowBand * 0.75 + waveA * 0.35, 0.0, 1.0));
          col = mix(col, gold, spark * 0.9);
          float alpha = clamp((lowBand * 0.58 + pillarFade * 0.42 + spark * 0.55) * uIntensity * sideFade, 0.0, 0.85);
          gl_FragColor = vec4(col, alpha);
          #include <colorspace_fragment>
        }`,
    });
    this.volcanoGlow = new THREE.Mesh(volcanoGlowGeo, volcanoGlowMat);
    this.volcanoGlow.name = 'volcanoCalderaGlow';
    this.volcanoGlow.visible = false;
    this.volcanoGlow.frustumCulled = false;
    this.volcanoGlow.renderOrder = -23;
    scene.add(this.volcanoGlow);

    // Gathering supercell storm front: slanted distant rain curtains & soft periodic sheet-lightning flashes in the anvil bank!
    const stormFrontGeo = new THREE.PlaneGeometry(1, 1);
    const stormFrontMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
      uniforms: this.stormFrontUniforms,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uIntensity;
        uniform float uCamX;
        uniform float uFlashScale;
        varying vec2 vUv;

        void main() {
          float sideFade = smoothstep(0.0, 0.1, vUv.x) * smoothstep(1.0, 0.9, vUv.x);
          // Slanted distant silver-violet rain-shaft curtains sweeping across upper valleys
          float slantX = vUv.x * 11.0 + vUv.y * 2.2 + uCamX * 0.006;
          float shafts = smoothstep(0.45, 0.92, sin(slantX * 1.9 + uTime * 0.18) * 0.55 + cos(slantX * 3.4 - uTime * 0.12) * 0.45);
          float rainBand = smoothstep(0.18, 0.48, vUv.y) * smoothstep(0.92, 0.52, vUv.y) * shafts * 0.14;

          // Periodic gentle distant sheet-lightning pulse glowing inside one anvil cloud cell (never a harsh strobe)
          float cycle = mod(uTime * 0.24, 1.0);
          float flashA = exp(-pow((cycle - 0.14) / 0.022, 2.0)) + 0.55 * exp(-pow((cycle - 0.19) / 0.016, 2.0));
          float flashCell = floor(uTime * 0.24);
          float fx = 0.22 + 0.56 * fract(sin(flashCell * 91.7) * 43758.5453);
          float fy = 0.72 + 0.12 * fract(sin(flashCell * 43.3) * 19421.312);
          vec2 d = (vUv - vec2(fx, fy)) * vec2(1.15, 2.1);
          float sheetGlow = exp(-dot(d, d) * 8.5) * flashA * smoothstep(0.15, 0.65, uIntensity) * 0.68 * uFlashScale;

          // Subtle copper-violet sunlit storm-anvil horizon sheen
          float horizonBand = exp(-pow((vUv.y - 0.44) / 0.16, 2.0)) * 0.12;

          vec3 rainCol = vec3(0.56, 0.62, 0.88);
          vec3 boltCol = vec3(0.76, 0.84, 1.0);
          vec3 warmCol = vec3(0.92, 0.54, 0.48);
          vec3 col = rainCol * rainBand + warmCol * horizonBand + boltCol * sheetGlow;
          float alpha = clamp((rainBand + horizonBand + sheetGlow) * uIntensity * sideFade, 0.0, 0.75);
          gl_FragColor = vec4(col, alpha);
          #include <colorspace_fragment>
        }`,
    });
    this.stormFront = new THREE.Mesh(stormFrontGeo, stormFrontMat);
    this.stormFront.name = 'autumnStormFront';
    this.stormFront.visible = false;
    this.stormFront.frustumCulled = false;
    this.stormFront.renderOrder = -23;
    scene.add(this.stormFront);
  }

  setQuality(quality: 'low' | 'medium' | 'high') {
    this.auroraAllowed = quality !== 'low';
    if (!this.auroraAllowed) {
      this.aurora.visible = false;
      this.starField.visible = false;
      this.volcanoGlow.visible = false;
      this.stormFront.visible = false;
    }
  }

  setReducedMotion(reducedMotion: boolean) {
    this.reducedMotion = reducedMotion;
  }

  setReduceFlashes(enabled: boolean) {
    this.stormFrontUniforms.uFlashScale.value = enabled ? 0.12 : 1;
  }

  /** Trigger a dramatic celebratory Aurora Borealis flare on Mt. Wipeout summit boops. */
  triggerAuroraFlare() {
    this.auroraFlare = 1;
  }

  resetFlare() {
    this.auroraFlare = 0;
    this.auroraUniforms.uFlare.value = 0;
    this.lastAuroraT = null;
  }

  private ensureAsyncStylePainted(
    style: AsyncPanoramaStyle,
    triplet: readonly [THREE.CanvasTexture, THREE.CanvasTexture, THREE.CanvasTexture],
    gen: number,
  ) {
    if (paintedAsyncStyles.has(style)) return;
    void loadAsyncPainter(style)
      .then((painter) => {
        if (this.disposed || gen !== this.styleGen || this.currentStyle !== style) return;
        if (triplet.some((tex) => disposedPanoramaTextures.has(tex))) return;
        if (paintedAsyncStyles.has(style)) return;
        for (const layer of [0, 1, 2] as const) {
          const tex = triplet[layer];
          const canvas = tex.image as HTMLCanvasElement | undefined;
          const ctx = canvas?.getContext?.('2d');
          if (!ctx) continue;
          ctx.clearRect(0, 0, canvas!.width, canvas!.height);
          painter(ctx, layer, seededRng(STYLE_SEEDS[style] + layer));
          tex.needsUpdate = true;
        }
        paintedAsyncStyles.add(style);
      })
      .catch(() => {
        // Keep blank placeholder textures on transient chunk load failure; next switch can retry.
      });
  }

  update(
    camera: THREE.PerspectiveCamera,
    a: Atmosphere,
    t = 0,
    theme: LevelVisualTheme = 'sunny',
    themeOverrides?: CustomLookDef,
  ) {
    if (this.disposed) return;
    const profile = resolveTheme(theme, themeOverrides);
    const style = profile.panorama.style;
    const hideAll = style === 'none';
    if (hideAll) {
      if (this.currentStyle !== style) {
        this.currentStyle = style;
        this.styleGen++;
      }
    } else if (style !== this.currentStyle) {
      this.currentStyle = style;
      this.styleGen++;
      this.baseCamY = null;
      const maps = getPanoramaTextures(style);
      for (let i = 0; i < 3; i++) {
        this.layers[i].material.map = maps[i];
        this.layers[i].material.needsUpdate = true;
      }
      if (isAsyncStyle(style)) {
        this.ensureAsyncStylePainted(style, maps, this.styleGen);
      }
    }
    if (this.baseCamY === null) this.baseCamY = camera.position.y;
    const altDelta = THREE.MathUtils.clamp((camera.position.y - this.baseCamY) * 0.0022, -0.09, 0.12);
    const fogMul = profile.fogDensity ?? 1;
    const isNeutralCustom = style === 'minimal' || style === 'city' || style === 'monoliths';

    this.layers.forEach((plane, i) => {
      plane.visible = !hideAll;
      if (hideAll) return;
      const depth = 340 - i * 33;
      const height = 2 * depth * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      plane.position.copy(camera.position);
      plane.quaternion.copy(camera.quaternion);
      plane.translateZ(-depth);
      plane.scale.set(height * camera.aspect, height, 1);
      const map = plane.material.map!;
      map.repeat.x = camera.aspect * 640 / 2048;
      map.offset.x = 0.5 - map.repeat.x / 2 + camera.position.x * [0.002, 0.005, 0.009][i];
      // Couple vertical horizon shift to both climb progress AND live camera altitude (so diving into bowls lifts distant peaks!).
      const climbShift = a.climb * (i === 0 ? 0.055 : i * 0.14);
      const altShift = altDelta * (i === 0 ? 0.45 : i === 1 ? 0.85 : 1.15);
      map.offset.y = THREE.MathUtils.clamp((style === 'glacier' ? a.climb * 0.14 : style === 'autumn' ? a.climb * 0.095 : climbShift) + altShift, -0.06, 0.36);
      // Tint neutral procedural skylines (and subtly harmonize standard ones) when custom colors are active.
      if (profile.panoramaTint !== undefined) {
        plane.material.color.setHex(profile.panoramaTint);
        if (!isNeutralCustom) plane.material.color.lerp(WHITE_COLOR, 0.55);
      } else if (isNeutralCustom) {
        plane.material.color.copy(a.fog).lerp(a.skyTop, 0.35);
      } else {
        plane.material.color.setHex(0xffffff);
      }
      // Sunny-grade aerial perspective across every mountain so distant panoramas stay unmistakably behind the playable foreground!
      const u = this.layerUniforms[i];
      u.uFogColor.value.copy(a.fog);
      const isVolc = style === 'volcanic';
      u.uIsland.value.set(isVolc ? i : -1, a.climb, this.reducedMotion || !this.auroraAllowed ? 0 : t);
      plane.material.opacity = 1;
      u.uHeat.value = style === 'desert' && i < 2 && !this.reducedMotion && this.auroraAllowed ? t : -1;
      if (style === 'desert') {
        const ascent = THREE.MathUtils.smoothstep(a.climb, 0.62, 0.92);
        if (i === 0) map.offset.x = (1170 + 880 * a.climb) / 2048 - map.repeat.x / 2;
        map.offset.y = [0.015, -0.052, -0.045][i] + ascent * [0.025, 0.055, 0.245][i];
        plane.material.opacity = 1 - THREE.MathUtils.smoothstep(a.climb, 0.81, 0.94);
        u.uHaze.value = (0.12 - i * 0.04 + ascent * 0.19) * fogMul;
        return;
      }
      if (isVolc) {
        // Keep the vent in frame. Sink the lagoon behind the jungle, then expose the crater lake.
        map.offset.y = i === 2 ? 0.14 - 0.27 * THREE.MathUtils.smoothstep(a.climb, 0.04, 0.23) : 0;
        if (i === 0) map.offset.x = (883 + a.climb * 513) / 2048 - map.repeat.x / 2;
        if (i === 1) plane.material.opacity = 1 - THREE.MathUtils.smoothstep(a.climb, 0.09, 0.28)
          + 0.66 * THREE.MathUtils.smoothstep(a.climb, 0.65, 0.82);
        if (i === 2) map.offset.y += 0.19 * THREE.MathUtils.smoothstep(a.climb, 0.67, 0.85);
        u.uHaze.value = THREE.MathUtils.clamp((0.13 + a.climb * 0.13 - i * 0.038) * fogMul, 0, 0.88);
        return;
      }
      const distFactor = i === 0 ? 0.42 : i === 1 ? 0.28 : 0.16;
      const baseHaze =
        style === 'autumn'
          ? 0.34 - 0.07 * i + a.dusk * 0.2
          : style === 'glacier'
            ? 0.24 - 0.055 * i + a.climb * 0.21
            : distFactor + a.climb * 0.15 + a.dusk * 0.11;
      u.uHaze.value = THREE.MathUtils.clamp(baseHaze * fogMul, 0, 0.88);
    });

    const dt = this.lastAuroraT === null ? 1 / 60 : THREE.MathUtils.clamp(t - this.lastAuroraT, 0, 0.1);
    this.lastAuroraT = t;
    if (this.auroraFlare > 0) {
      this.auroraFlare = Math.max(0, this.auroraFlare - dt / 2.4);
    }

    const skyFx = profile.skyFx ?? 'auto';
    const skyLight = style === 'glacier'
      ? 0.98 * THREE.MathUtils.smoothstep(a.climb, 0.36, 0.68) * (1 - 0.78 * THREE.MathUtils.smoothstep(a.climb, 0.89, 1))
      : 0.22 + 0.62 * THREE.MathUtils.smoothstep(a.climb, 0.35, 0.72);
    const wantAurora = skyFx === 'aurora' || skyFx === 'nebula' || (skyFx === 'auto' && profile.auroraSky);
    const auroraStrength =
      wantAurora && this.auroraAllowed
        ? Math.min(1, (skyFx === 'aurora' || skyFx === 'nebula' ? 0.78 : skyLight) + this.auroraFlare * 0.32)
        : 0;
    this.aurora.visible = auroraStrength > 0.01;
    if (this.aurora.visible) {
      const depth = 355;
      const height = 2 * depth * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      this.aurora.position.copy(camera.position);
      this.aurora.quaternion.copy(camera.quaternion);
      this.aurora.translateZ(-depth);
      this.aurora.translateY(height * 0.26);
      this.aurora.scale.set(height * camera.aspect * 1.18, height * 0.48, 1);
      this.auroraUniforms.uTime.value = this.reducedMotion ? 0 : t;
      this.auroraUniforms.uOpacity.value = auroraStrength;
      this.auroraUniforms.uFlare.value = this.auroraFlare;
      this.auroraUniforms.uPolar.value = skyFx === 'nebula' ? 0 : style === 'glacier' || skyFx === 'aurora' ? 1 : 0;
      this.auroraUniforms.uCamX.value = camera.position.x;
    }

    // Dusk & high-altitude starfield (1 draw call, hidden on low quality or daytime).
    const duskStar = THREE.MathUtils.smoothstep(a.dusk, 0.22, 0.78) * 0.85;
    const starAlpha =
      skyFx === 'none'
        ? 0
        : THREE.MathUtils.clamp(duskStar + profile.panorama.starBoost(a.climb), 0, 0.92);
    this.starField.visible = this.auroraAllowed && starAlpha >= 0.02;
    if (this.starField.visible) {
      const depth = 360;
      const height = 2 * depth * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      this.starField.position.copy(camera.position);
      this.starField.quaternion.copy(camera.quaternion);
      this.starField.translateZ(-depth);
      this.starField.scale.set(height * camera.aspect, height, 1);
      this.starUniforms.uTime.value = this.reducedMotion ? 0 : t;
      this.starUniforms.uOpacity.value = starAlpha;
    }

    // Volcanic caldera sky underglow & rising backlit heat-haze veil.
    const volcStrength =
      skyFx === 'emberGlow' && this.auroraAllowed
        ? 0.82
        : skyFx === 'auto' && style === 'volcanic' && this.auroraAllowed
          ? THREE.MathUtils.clamp(0.91 * THREE.MathUtils.smoothstep(a.climb, 0.34, 0.72), 0, 0.95)
          : 0;
    this.volcanoGlow.visible = volcStrength > 0.01;
    if (this.volcanoGlow.visible) {
      const depth = 352;
      const height = 2 * depth * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      this.volcanoGlow.position.copy(camera.position);
      this.volcanoGlow.quaternion.copy(camera.quaternion);
      this.volcanoGlow.translateZ(-depth);
      this.volcanoGlow.scale.set(height * camera.aspect * 1.06, height * 0.92, 1);
      this.volcanoGlowUniforms.uTime.value = this.reducedMotion ? 0 : t;
      this.volcanoGlowUniforms.uIntensity.value = volcStrength;
      this.volcanoGlowUniforms.uCamX.value = camera.position.x;
    }
    // Gathering supercell storm front & distant sheet-lightning veil.
    const stormStrength =
      skyFx === 'stormFront' && this.auroraAllowed
        ? 0.78
        : skyFx === 'auto' && style === 'autumn' && this.auroraAllowed
          ? THREE.MathUtils.smoothstep(a.climb, 0.23, 0.73) * (1 - THREE.MathUtils.smoothstep(a.climb, 0.94, 1))
          : 0;
    this.stormFront.visible = stormStrength > 0.01;
    if (this.stormFront.visible) {
      const depth = 352;
      const height = 2 * depth * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      this.stormFront.position.copy(camera.position);
      this.stormFront.quaternion.copy(camera.quaternion);
      this.stormFront.translateZ(-depth);
      this.stormFront.scale.set(height * camera.aspect * 1.06, height * 0.96, 1);
      this.stormFrontUniforms.uTime.value = this.reducedMotion ? 0 : t;
      this.stormFrontUniforms.uIntensity.value = stormStrength;
      this.stormFrontUniforms.uCamX.value = camera.position.x;
    }
  }

  dispose() {
    this.disposed = true;
    this.styleGen++;
    for (const plane of this.layers) {
      plane.geometry.dispose();
      plane.material.dispose();
      plane.removeFromParent();
    }
    this.aurora.geometry.dispose();
    (this.aurora.material as THREE.Material).dispose();
    this.aurora.removeFromParent();
    this.starGeo.dispose();
    this.starMat.dispose();
    this.starField.removeFromParent();
    this.volcanoGlow.geometry.dispose();
    (this.volcanoGlow.material as THREE.Material).dispose();
    this.volcanoGlow.removeFromParent();
    this.stormFront.geometry.dispose();
    (this.stormFront.material as THREE.Material).dispose();
    this.stormFront.removeFromParent();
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
    themeOverrides?: CustomLookDef,
  ) {
    if (!this.enabled) {
      this.flakes.visible = false;
      return;
    }
    const opacity = resolveTheme(theme, themeOverrides).panorama.flurryOpacity(climb);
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

  dispose() {
    this.flakes.geometry.dispose();
    this.flakes.material.map?.dispose();
    this.flakes.material.dispose();
    this.flakes.removeFromParent();
  }
}
