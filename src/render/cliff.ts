import * as THREE from 'three';
import type { LevelDef, Pt } from '../sim/level';
import { FRONT_Z, toX, toY } from './coords';

// A repeating print mapped by distance below the turf. The top stays attached to the
// hillside through slope changes, and the bottom fades into the underlying terrain.
export function cliffPrint(surface: Pt[], chasms: LevelDef['chasms'], random: () => number) {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 512;
  const c = canvas.getContext('2d')!;
  const shade = c.createLinearGradient(0, 0, 0, 512);
  shade.addColorStop(0, '#29152df2');
  shade.addColorStop(0.13, '#3f17253a');
  shade.addColorStop(0.26, '#ffd18a18');
  shade.addColorStop(0.85, '#1f183d70');
  shade.addColorStop(1, '#20183200');
  c.fillStyle = shade;
  c.fillRect(0, 0, 2048, 512);
  // Long, uneven sediment layers.
  for (let i = 0; i < 4; i++) {
    c.fillStyle = ['#40183336','#ffd49723','#30153144','#41233b32'][i];
    c.beginPath();
    for (const side of [0, 1]) {
      for (let j = 0; j <= 64; j++) {
        const x = (side ? 64-j : j) * 32;
        const p = x * Math.PI / 1024;
        c.lineTo(x, 70 + i*79 + 16*Math.sin(p*4+i) + 6*Math.sin(p*11) + side*(13+i*7+8*Math.cos(p*7)));
      }
    }
    c.fill();
  }
  for (let i = 0; i < 630; i++) {
    const radius = 1.5 + random() ** 4 * 23;
    c.save();
    c.translate(30 + random()*1988, 37 + random() ** 1.5 * 385);
    c.rotate((random()-0.5)*0.9);
    c.scale(radius, radius*(0.35+random()*.47));
    c.beginPath();
    c.moveTo(-1,0); c.lineTo(-.46,-.9); c.lineTo(.38,-1);
    c.lineTo(1,-.15); c.lineTo(.84,.68); c.lineTo(-.6,.86); c.closePath();
    c.fillStyle = random() < .65 ? '#35183255' : '#ffd59539';
    c.fill();
    c.fillStyle = '#ffdaa337';
    c.beginPath();
    c.moveTo(-1,0); c.lineTo(-.46,-.9); c.lineTo(.38,-1); c.lineTo(.65,-.56);
    c.fill();
    c.restore();
  }
  c.lineCap = 'round';
  for (let x = 25; x < 2000; x += 62 + random()*148) {
    c.beginPath();
    const h = 38 + random()*54;
    c.moveTo(x,0); c.lineTo(x-8,h*.55); c.lineTo(x+5,h*.77); c.lineTo(x-3,h);
    c.moveTo(x-8,h*.55); c.lineTo(x-23,h*.77);
    c.strokeStyle = '#421c26a8'; c.lineWidth = 4; c.stroke();
  }
  // Ammonite impressions.
  for (const x of [312, 1356]) {
    c.save();
    c.translate(x, x === 312 ? 130 : 186);
    c.beginPath();
    for (let p = 0; p < 15; p += .1) c.lineTo(1.65*p*Math.cos(p),1.65*p*Math.sin(p));
    c.lineWidth = 9; c.strokeStyle = '#41203188'; c.stroke();
    c.lineWidth = 5; c.strokeStyle = '#ffe0a673'; c.stroke();
    c.restore();
  }

  const pos: number[] = [], uv: number[] = [];
  for (let i = 1; i < surface.length; i++) {
    const a = surface[i-1], b = surface[i];
    if (b.x <= a.x || chasms.some(ch => a.x >= ch.x1 && b.x <= ch.x2)) continue;
    for (const [p, d] of [[a,0],[a,1],[b,0],[b,0],[a,1],[b,1]] as const) {
      pos.push(toX(p.x), toY(p.y)-d*8, FRONT_Z+.012);
      uv.push(toX(p.x)/32,1-d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv,2));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({map, transparent:true, depthWrite:false}));
}
