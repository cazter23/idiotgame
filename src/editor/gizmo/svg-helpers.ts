import type { ScreenPt } from '../gizmo-handles';
import { clamp } from '../utils';
import { DANGER, svgEl, type GizmoOptions } from './types';

export type ProjectFn = (wx: number, wy: number) => ScreenPt | null;

export interface ItemVisual {
  group: SVGGElement;
  shape: SVGPathElement;
  accent: SVGPathElement;
  halo: SVGRectElement;
  pill: SVGRectElement;
  label: SVGTextElement;
  lock: SVGPathElement;
}

export interface PreviewVisual {
  group: SVGGElement;
  shape: SVGPathElement;
  pill: SVGRectElement;
  label: SVGTextElement;
}

export interface NodeVisual {
  group: SVGGElement;
  ring: SVGCircleElement;
  dot: SVGCircleElement;
}

export interface HandleVisual {
  group: SVGGElement;
  shape: SVGPathElement;
  label: SVGTextElement;
}

export interface BiomeMarkerVisual {
  group: SVGGElement;
  line: SVGLineElement;
  pill: SVGRectElement;
  text: SVGTextElement;
}

export interface MidgroundMarkerVisual {
  group: SVGGElement;
  line: SVGLineElement;
  pill: SVGRectElement;
  text: SVGTextElement;
}

export function createRestrictedHatchDefs(): SVGDefsElement {
  const defs = svgEl('defs');
  const pattern = svgEl('pattern', {
    id: 'kga-restricted-hatch',
    width: '12',
    height: '12',
    patternUnits: 'userSpaceOnUse',
    patternTransform: 'rotate(45)',
  });
  const patBg = svgEl('rect', { width: '12', height: '12', fill: DANGER, 'fill-opacity': '0.07' });
  const patStripe = svgEl('line', {
    x1: '0',
    y1: '0',
    x2: '0',
    y2: '12',
    stroke: DANGER,
    'stroke-width': '3',
    'stroke-opacity': '0.2',
  });
  pattern.append(patBg, patStripe);
  defs.appendChild(pattern);
  return defs;
}

export function snapWorldX(options: GizmoOptions, x: number, min: number, max: number): number {
  const step = options.snap.enabled ? options.snap.step : 0;
  const snapped = step > 0 ? Math.round(x / step) * step : Math.round(x);
  return clamp(snapped, min, max);
}
