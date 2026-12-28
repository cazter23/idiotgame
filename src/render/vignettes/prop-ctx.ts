import * as THREE from 'three';
import { BiomeMap, biomeInk } from '../biomes';
import { part, toonRamp } from '../materials';
import type { DecorStyle } from '../models';

export interface IncidentBoardState {
  pivot: THREE.Group;
  flipped: boolean;
  flipAge: number;
  wobbleAge: number;
}

export function styleAt(sx: number, biomes: BiomeMap, castShadow = true): DecorStyle {
  return { outline: 0.015, ink: biomeInk(biomes.at(sx)), castShadow };
}

export interface PropBuildCtx {
  disposables: (() => void)[];
  trackGeo<T extends THREE.BufferGeometry>(geo: T): T;
  part(geo: THREE.BufferGeometry, color: number, opts?: Parameters<typeof part>[2]): THREE.Mesh;
  textMaterial(
    text: string,
    width: number,
    height: number,
    opts: { bg: string; fg: string; border?: string; font: string; padding?: number },
  ): THREE.MeshToonMaterial;
}

export function createPropCtx(disposables: (() => void)[]): PropBuildCtx {
  const trackGeo = <T extends THREE.BufferGeometry>(geo: T): T => {
    disposables.push(() => geo.dispose());
    return geo;
  };
  return {
    disposables,
    trackGeo,
    part(geo, color, opts) {
      return part(trackGeo(geo), color, opts);
    },
    textMaterial(text, width, height, opts) {
      if (typeof document === 'undefined') {
        const mat = new THREE.MeshToonMaterial({ color: 0xe7d2a2, gradientMap: toonRamp });
        disposables.push(() => mat.dispose());
        return mat;
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = opts.bg;
      ctx.fillRect(0, 0, width, height);
      if (opts.border) {
        ctx.strokeStyle = opts.border;
        ctx.lineWidth = Math.max(6, Math.round(Math.min(width, height) * 0.08));
        ctx.strokeRect(3, 3, width - 6, height - 6);
      }
      ctx.fillStyle = opts.fg;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = opts.font;
      const pad = opts.padding ?? 0.1;
      const maxW = width * (1 - pad * 2);
      const lines = text.split('\n');
      const lineH = (height * (1 - pad * 2)) / lines.length;
      lines.forEach((line, i) => {
        let size = parseInt(/(\d+)px/.exec(opts.font)?.[1] ?? '48', 10);
        let drawFont = opts.font;
        while (size > 10) {
          ctx.font = drawFont;
          const measured = ctx.measureText(line) as { width?: number } | undefined;
          const textWidth = measured?.width ?? line.length * size * 0.6;
          if (textWidth <= maxW) break;
          size -= 2;
          drawFont = opts.font.replace(/\d+px/, `${size}px`);
        }
        ctx.fillText(line, width / 2, height * pad + lineH * (i + 0.5));
      });
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.MeshToonMaterial({ map: tex, gradientMap: toonRamp });
      disposables.push(() => {
        tex.dispose();
        mat.dispose();
      });
      return mat;
    },
  };
}
