import { sampleSurfaceY, type CustomLevelDoc } from '../sim/custom-level';
import { getCatalogEntry } from './catalog';
import type { EditorViewportBounds } from './types';

const SVG_NS = 'http://www.w3.org/2000/svg';

const PIT_COLORS: Record<string, string> = {
  pond: '#2b9cd8',
  chasm: '#475569',
  lavaPit: '#e8512c',
  quicksand: '#d49d43',
};

function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number>,
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

export class EditorMinimap {
  readonly track: HTMLDivElement;
  readonly readout: HTMLSpanElement;
  private readonly svg: SVGSVGElement;
  private readonly viewportEl: HTMLDivElement;
  private scrubbing = false;
  private lastSig = '';
  private currentDoc: CustomLevelDoc | null = null;

  constructor(private readonly onPanToX: (x: number) => void) {
    this.track = document.createElement('div');
    this.track.className = 'ed-minimap-track';
    this.track.dataset.tour = 'minimap';
    this.track.title = 'Click or drag to pan along the mountain profile';

    this.svg = svgEl('svg', {
      class: 'ed-minimap-svg',
      viewBox: '0 0 1000 32',
      preserveAspectRatio: 'none',
    });

    this.viewportEl = document.createElement('div');
    this.viewportEl.className = 'ed-minimap-viewport';
    this.viewportEl.hidden = true;

    this.track.append(this.svg, this.viewportEl);

    this.readout = document.createElement('span');
    this.readout.className = 'ed-minimap-readout';
    this.readout.textContent = '0 px';

    this.wirePointer();
  }

  private wirePointer(): void {
    const panAtClientX = (clientX: number) => {
      const doc = this.currentDoc;
      if (!doc || doc.summitX <= 0) return;
      const rect = this.track.getBoundingClientRect();
      if (rect.width <= 0) return;
      const t = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const worldX = Math.round(t * doc.summitX);
      this.readout.textContent = `${worldX.toLocaleString()} px`;
      this.onPanToX(worldX);
    };

    this.track.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      this.scrubbing = true;
      try {
        this.track.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture is unsupported in synthetic events.
      }
      panAtClientX(e.clientX);
    });
    this.track.addEventListener('pointermove', (e) => {
      if (!this.scrubbing) return;
      panAtClientX(e.clientX);
    });
    const endScrub = (e: PointerEvent) => {
      if (!this.scrubbing) return;
      this.scrubbing = false;
      try {
        this.track.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore.
      }
    };
    this.track.addEventListener('pointerup', endScrub);
    this.track.addEventListener('pointercancel', endScrub);
  }

  updateViewport(bounds: EditorViewportBounds | null, doc?: CustomLevelDoc): void {
    if (doc) this.currentDoc = doc;
    const activeDoc = doc ?? this.currentDoc;
    if (!bounds || !activeDoc || activeDoc.summitX <= 0) {
      this.viewportEl.hidden = true;
      return;
    }
    const total = Math.max(1, activeDoc.summitX);
    const leftPct = Math.max(0, Math.min(100, (bounds.xMin / total) * 100));
    const rightPct = Math.max(leftPct + 1.5, Math.min(100, (bounds.xMax / total) * 100));
    this.viewportEl.hidden = false;
    this.viewportEl.style.left = `${leftPct}%`;
    this.viewportEl.style.width = `${Math.max(1.5, rightPct - leftPct)}%`;
    if (!this.scrubbing) {
      this.readout.textContent = `${Math.round(Math.max(0, bounds.camX)).toLocaleString()} px`;
    }
  }

  renderIfChanged(doc: CustomLevelDoc): void {
    this.currentDoc = doc;
    const maybeBiomes = (doc as { biomes?: { alpineX: number; ridgeX: number } }).biomes;
    const alpineX = maybeBiomes?.alpineX ?? Math.round(doc.summitX * 0.35);
    const ridgeX = maybeBiomes?.ridgeX ?? Math.round(doc.summitX * 0.7);
    const surfKey = doc.surface.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`).join(';');
    const itemsKey = doc.items
      .map((it) => {
        const w = 'width' in it && typeof it.width === 'number' ? Math.round(it.width) : 0;
        return `${it.kind}:${Math.round(it.x)}:${w}`;
      })
      .join(';');
    const sig = `${doc.summitX}|${alpineX}|${ridgeX}|${surfKey}|${itemsKey}`;
    if (sig === this.lastSig) return;
    this.lastSig = sig;

    this.svg.textContent = '';
    const W = 1000;
    const H = 32;
    const maxX = Math.max(1, doc.summitX);
    const toX = (x: number) => (Math.max(0, Math.min(maxX, x)) / maxX) * W;

    let minY = Infinity;
    let maxY = -Infinity;
    for (const pt of doc.surface) {
      if (pt.y < minY) minY = pt.y;
      if (pt.y > maxY) maxY = pt.y;
    }
    if (!Number.isFinite(minY) || !Number.isFinite(maxY)) {
      minY = 2000;
      maxY = 3200;
    }
    const spanY = Math.max(260, maxY - minY);
    const padTop = 5;
    const padBot = 3;
    const toY = (y: number) => padTop + ((y - minY) / spanY) * (H - padTop - padBot);

    const ax = toX(alpineX);
    const rx = toX(ridgeX);
    this.svg.append(
      svgEl('rect', { x: 0, y: 0, width: ax, height: H, fill: 'rgba(130, 198, 122, 0.16)' }),
      svgEl('rect', { x: ax, y: 0, width: Math.max(0, rx - ax), height: H, fill: 'rgba(148, 178, 198, 0.18)' }),
      svgEl('rect', { x: rx, y: 0, width: Math.max(0, W - rx), height: H, fill: 'rgba(218, 228, 240, 0.34)' }),
    );

    const pts: string[] = [];
    const steps = 64;
    for (let i = 0; i <= steps; i++) {
      const x = (i / steps) * maxX;
      pts.push(`${toX(x).toFixed(1)},${toY(sampleSurfaceY(doc.surface, x)).toFixed(1)}`);
    }
    const areaD = `M0,${H} L${pts.join(' L')} L${W},${H} Z`;
    this.svg.append(
      svgEl('path', {
        d: areaD,
        fill: '#d9c5a0',
        stroke: '#5c4b36',
        'stroke-width': 1.2,
      }),
    );

    this.svg.append(
      svgEl('line', {
        x1: ax, y1: 0, x2: ax, y2: H,
        stroke: '#2f9e95', 'stroke-width': 1, 'stroke-dasharray': '2,2',
      }),
      svgEl('line', {
        x1: rx, y1: 0, x2: rx, y2: H,
        stroke: '#64748b', 'stroke-width': 1, 'stroke-dasharray': '2,2',
      }),
    );

    for (const item of doc.items) {
      const surfY = toY(sampleSurfaceY(doc.surface, item.x));
      if (item.kind in PIT_COLORS && 'width' in item && typeof item.width === 'number') {
        const x1 = toX(item.x - item.width / 2);
        const x2 = toX(item.x + item.width / 2);
        this.svg.append(
          svgEl('rect', {
            x: x1.toFixed(1),
            y: Math.max(2, surfY - 1).toFixed(1),
            width: Math.max(3, x2 - x1).toFixed(1),
            height: Math.max(4, H - surfY + 1).toFixed(1),
            fill: PIT_COLORS[item.kind],
          }),
        );
      } else {
        const color = getCatalogEntry(item.kind).color;
        this.svg.append(
          svgEl('circle', {
            cx: toX(item.x).toFixed(1),
            cy: Math.max(4, Math.min(H - 4, surfY - 2)).toFixed(1),
            r: item.kind === 'checkpoint' ? 3.1 : 2.3,
            fill: color,
            stroke: '#1e2433',
            'stroke-width': 0.6,
          }),
        );
      }
    }

    this.svg.append(
      svgEl('line', { x1: 2, y1: 2, x2: 2, y2: H - 1, stroke: '#16a34a', 'stroke-width': 2.5 }),
      svgEl('circle', {
        cx: W - 5,
        cy: Math.max(6, toY(sampleSurfaceY(doc.surface, maxX)) - 5),
        r: 4,
        fill: '#f2b84b',
        stroke: '#1e2433',
        'stroke-width': 1,
      }),
    );
  }
}
