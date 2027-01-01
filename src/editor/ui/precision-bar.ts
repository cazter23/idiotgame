import { PHASE_STAGGER_KINDS } from '../item-geometry';
import {
  SNAP_STEP_OPTIONS,
  type RepeatAlign,
  type RepeatMode,
  type RepeatSettings,
  type SnapSettings,
} from '../settings';
import type { TerrainBrushMode, TerrainBrushSettings } from '../terrain-brush';
import type { EditorUiState } from './types';

export interface PrecisionBarCallbacks {
  onSnapChange?: (settings: Partial<SnapSettings>) => void;
  onBrushChange?: (settings: Partial<TerrainBrushSettings>) => void;
  onRepeatChange?: (settings: Partial<RepeatSettings>) => void;
}

export class EditorPrecisionBar {
  readonly element: HTMLDivElement;
  private readonly snapToggle: HTMLInputElement;
  private readonly snapStep: HTMLSelectElement;
  private readonly gridToggle: HTMLInputElement;
  private readonly brushPanel: HTMLDivElement;
  private readonly brushMode: HTMLSelectElement;
  private readonly brushRadius: HTMLInputElement;
  private readonly brushRadiusVal: HTMLSpanElement;
  private readonly brushStrength: HTMLInputElement;
  private readonly brushStrengthVal: HTMLSpanElement;
  private readonly repeatPanel: HTMLDivElement;
  private readonly repeatMode: HTMLSelectElement;
  private readonly repeatSpacingWrap: HTMLSpanElement;
  private readonly repeatSpacing: HTMLInputElement;
  private readonly repeatSpacingVal: HTMLSpanElement;
  private readonly repeatCountWrap: HTMLSpanElement;
  private readonly repeatCount: HTMLInputElement;
  private readonly repeatCountVal: HTMLSpanElement;
  private readonly repeatAlign: HTMLSelectElement;
  private readonly repeatStaggerWrap: HTMLSpanElement;
  private readonly repeatStagger: HTMLInputElement;
  private readonly repeatStaggerVal: HTMLSpanElement;

  constructor(cb: PrecisionBarCallbacks) {
    const root = document.createElement('div');
    root.className = 'ed-precision-bar';
    root.setAttribute('role', 'toolbar');
    root.setAttribute('aria-label', 'Precision and brush tools');
    this.element = root;

    const snapGroup = document.createElement('div');
    snapGroup.className = 'ed-precision-group';
    const snapLabel = document.createElement('label');
    snapLabel.className = 'ed-precision-check';
    this.snapToggle = document.createElement('input');
    this.snapToggle.type = 'checkbox';
    this.snapToggle.setAttribute('aria-label', 'Snap to grid');
    const snapText = document.createElement('span');
    snapText.textContent = 'Snap';
    snapLabel.append(this.snapToggle, snapText);

    this.snapStep = document.createElement('select');
    this.snapStep.className = 'ed-precision-select';
    this.snapStep.setAttribute('aria-label', 'Snap increment');
    for (const step of SNAP_STEP_OPTIONS) {
      const o = document.createElement('option');
      o.value = String(step);
      o.textContent = `${step}px`;
      this.snapStep.appendChild(o);
    }
    this.snapStep.addEventListener('change', () => {
      cb.onSnapChange?.({ step: Number(this.snapStep.value) });
    });
    this.snapToggle.addEventListener('change', () => {
      cb.onSnapChange?.({ enabled: this.snapToggle.checked });
    });

    const gridLabel = document.createElement('label');
    gridLabel.className = 'ed-precision-check';
    this.gridToggle = document.createElement('input');
    this.gridToggle.type = 'checkbox';
    this.gridToggle.setAttribute('aria-label', 'Show world grid');
    const gridText = document.createElement('span');
    gridText.textContent = 'Grid';
    gridLabel.append(this.gridToggle, gridText);
    this.gridToggle.addEventListener('change', () => {
      cb.onSnapChange?.({ showGrid: this.gridToggle.checked });
    });
    const snapHint = document.createElement('span');
    snapHint.className = 'ed-precision-hint';
    snapHint.textContent = 'Alt = bypass';
    snapGroup.append(snapLabel, this.snapStep, gridLabel, snapHint);

    this.brushPanel = document.createElement('div');
    this.brushPanel.className = 'ed-precision-group ed-precision-terrain';
    this.brushPanel.hidden = true;
    this.brushMode = document.createElement('select');
    this.brushMode.className = 'ed-precision-select';
    this.brushMode.setAttribute('aria-label', 'Sculpt brush mode');
    const brushModes: readonly { value: TerrainBrushMode; label: string }[] = [
      { value: 'nodes', label: 'Node edit' },
      { value: 'raise', label: 'Raise' },
      { value: 'lower', label: 'Lower' },
      { value: 'smooth', label: 'Smooth' },
      { value: 'flatten', label: 'Flatten' },
    ];
    for (const m of brushModes) {
      const o = document.createElement('option');
      o.value = m.value;
      o.textContent = m.label;
      this.brushMode.appendChild(o);
    }
    this.brushRadius = document.createElement('input');
    this.brushRadius.type = 'range';
    this.brushRadius.className = 'ed-precision-range';
    this.brushRadius.min = '40';
    this.brushRadius.max = '420';
    this.brushRadius.step = '10';
    this.brushRadius.title = 'Brush radius';
    this.brushRadiusVal = document.createElement('span');
    this.brushRadiusVal.className = 'ed-precision-value';
    this.brushStrength = document.createElement('input');
    this.brushStrength.type = 'range';
    this.brushStrength.className = 'ed-precision-range';
    this.brushStrength.min = '0.05';
    this.brushStrength.max = '1';
    this.brushStrength.step = '0.05';
    this.brushStrength.title = 'Brush strength';
    this.brushStrengthVal = document.createElement('span');
    this.brushStrengthVal.className = 'ed-precision-value';
    const emitBrush = () => {
      const mode = (this.brushMode.value as TerrainBrushMode) || 'nodes';
      cb.onBrushChange?.({
        mode,
        radius: Number(this.brushRadius.value),
        strength: Number(this.brushStrength.value),
      });
    };
    this.brushMode.addEventListener('change', () => emitBrush());
    this.brushRadius.addEventListener('input', () => {
      this.brushRadiusVal.textContent = `${this.brushRadius.value}px`;
      emitBrush();
    });
    this.brushStrength.addEventListener('input', () => {
      this.brushStrengthVal.textContent = Number(this.brushStrength.value).toFixed(2);
      emitBrush();
    });
    const radiusLbl = document.createElement('span');
    radiusLbl.className = 'ed-precision-label';
    radiusLbl.textContent = 'R';
    const strengthLbl = document.createElement('span');
    strengthLbl.className = 'ed-precision-label';
    strengthLbl.textContent = 'S';
    this.brushPanel.append(
      this.brushMode,
      radiusLbl,
      this.brushRadius,
      this.brushRadiusVal,
      strengthLbl,
      this.brushStrength,
      this.brushStrengthVal,
    );

    this.repeatPanel = document.createElement('div');
    this.repeatPanel.className = 'ed-precision-group ed-precision-repeat';
    this.repeatPanel.hidden = true;

    this.repeatMode = document.createElement('select');
    this.repeatMode.className = 'ed-precision-select';
    this.repeatMode.setAttribute('aria-label', 'Repeat mode');
    for (const opt of [
      { value: 'spacing', label: 'By Gap' },
      { value: 'count', label: 'Fit Count' },
    ] as const) {
      const o = document.createElement('option');
      o.value = opt.value;
      o.textContent = opt.label;
      this.repeatMode.appendChild(o);
    }

    this.repeatSpacingWrap = document.createElement('span');
    this.repeatSpacingWrap.className = 'ed-precision-seg';
    const spacingLbl = document.createElement('span');
    spacingLbl.className = 'ed-precision-label';
    spacingLbl.textContent = 'Gap';
    this.repeatSpacing = document.createElement('input');
    this.repeatSpacing.type = 'range';
    this.repeatSpacing.className = 'ed-precision-range';
    this.repeatSpacing.min = '40';
    this.repeatSpacing.max = '800';
    this.repeatSpacing.step = '10';
    this.repeatSpacing.title = 'Spacing between repeated copies';
    this.repeatSpacing.setAttribute('aria-label', 'Repeat gap');
    this.repeatSpacingVal = document.createElement('span');
    this.repeatSpacingVal.className = 'ed-precision-value';
    this.repeatSpacingWrap.append(spacingLbl, this.repeatSpacing, this.repeatSpacingVal);

    this.repeatCountWrap = document.createElement('span');
    this.repeatCountWrap.className = 'ed-precision-seg';
    this.repeatCountWrap.hidden = true;
    const countLbl = document.createElement('span');
    countLbl.className = 'ed-precision-label';
    countLbl.textContent = 'Count';
    this.repeatCount = document.createElement('input');
    this.repeatCount.type = 'range';
    this.repeatCount.className = 'ed-precision-range';
    this.repeatCount.min = '2';
    this.repeatCount.max = '24';
    this.repeatCount.step = '1';
    this.repeatCount.title = 'Exact number of copies to fit along drag';
    this.repeatCount.setAttribute('aria-label', 'Repeat count');
    this.repeatCountVal = document.createElement('span');
    this.repeatCountVal.className = 'ed-precision-value';
    this.repeatCountWrap.append(countLbl, this.repeatCount, this.repeatCountVal);

    this.repeatAlign = document.createElement('select');
    this.repeatAlign.className = 'ed-precision-select';
    this.repeatAlign.setAttribute('aria-label', 'Repeat alignment');
    for (const opt of [
      { value: 'ground', label: 'Follow Ground' },
      { value: 'line', label: 'Straight Line' },
    ] as const) {
      const o = document.createElement('option');
      o.value = opt.value;
      o.textContent = opt.label;
      this.repeatAlign.appendChild(o);
    }

    this.repeatStaggerWrap = document.createElement('span');
    this.repeatStaggerWrap.className = 'ed-precision-seg';
    this.repeatStaggerWrap.hidden = true;
    const staggerLbl = document.createElement('span');
    staggerLbl.className = 'ed-precision-label';
    staggerLbl.textContent = 'Wave';
    this.repeatStagger = document.createElement('input');
    this.repeatStagger.type = 'range';
    this.repeatStagger.className = 'ed-precision-range';
    this.repeatStagger.min = '0';
    this.repeatStagger.max = '2000';
    this.repeatStagger.step = '100';
    this.repeatStagger.title = 'Phase offset added per copy for timed hazards';
    this.repeatStagger.setAttribute('aria-label', 'Phase stagger');
    this.repeatStaggerVal = document.createElement('span');
    this.repeatStaggerVal.className = 'ed-precision-value';
    this.repeatStaggerWrap.append(staggerLbl, this.repeatStagger, this.repeatStaggerVal);

    this.repeatMode.addEventListener('change', () => {
      cb.onRepeatChange?.({ mode: (this.repeatMode.value as RepeatMode) || 'spacing' });
    });
    this.repeatSpacing.addEventListener('input', () => {
      this.repeatSpacingVal.textContent = `${this.repeatSpacing.value}px`;
      cb.onRepeatChange?.({ spacing: Number(this.repeatSpacing.value) });
    });
    this.repeatCount.addEventListener('input', () => {
      this.repeatCountVal.textContent = `×${this.repeatCount.value}`;
      cb.onRepeatChange?.({ count: Number(this.repeatCount.value) });
    });
    this.repeatAlign.addEventListener('change', () => {
      cb.onRepeatChange?.({ align: (this.repeatAlign.value as RepeatAlign) || 'ground' });
    });
    this.repeatStagger.addEventListener('input', () => {
      const ms = Number(this.repeatStagger.value);
      this.repeatStaggerVal.textContent = ms > 0 ? `+${(ms / 1000).toFixed(1)}s` : 'Off';
      cb.onRepeatChange?.({ phaseStaggerMs: ms });
    });

    this.repeatPanel.append(
      this.repeatMode,
      this.repeatSpacingWrap,
      this.repeatCountWrap,
      this.repeatAlign,
      this.repeatStaggerWrap,
    );

    root.append(snapGroup, this.brushPanel, this.repeatPanel);
  }

  sync(state: EditorUiState): void {
    const snap = state.snap;
    if (snap) {
      if (document.activeElement !== this.snapToggle) this.snapToggle.checked = snap.enabled;
      if (document.activeElement !== this.snapStep) {
        const hasOpt = [...this.snapStep.options].some((o) => Number(o.value) === snap.step);
        if (!hasOpt) {
          const o = document.createElement('option');
          o.value = String(snap.step);
          o.textContent = `${snap.step}px`;
          this.snapStep.appendChild(o);
        }
        this.snapStep.value = String(snap.step);
      }
      if (document.activeElement !== this.gridToggle) this.gridToggle.checked = snap.showGrid;
    }
    const brush = state.brush;
    this.brushPanel.hidden = state.mode !== 'edit' || state.tool !== 'terrain';
    if (brush) {
      if (document.activeElement !== this.brushMode) this.brushMode.value = brush.mode;
      if (document.activeElement !== this.brushRadius) this.brushRadius.value = String(brush.radius);
      this.brushRadiusVal.textContent = `${Math.round(brush.radius)}px`;
      if (document.activeElement !== this.brushStrength) this.brushStrength.value = String(brush.strength);
      this.brushStrengthVal.textContent = Number(brush.strength).toFixed(2);
    }
    const repeat = state.repeat;
    this.repeatPanel.hidden = state.mode !== 'edit' || state.tool !== 'repeat';
    if (repeat) {
      const activeRepeatKind = state.repeatTemplate?.kind ?? state.placeKind;
      if (document.activeElement !== this.repeatMode) this.repeatMode.value = repeat.mode;
      this.repeatSpacingWrap.hidden = repeat.mode !== 'spacing';
      this.repeatCountWrap.hidden = repeat.mode !== 'count';
      if (document.activeElement !== this.repeatSpacing) this.repeatSpacing.value = String(repeat.spacing);
      this.repeatSpacingVal.textContent = `${Math.round(repeat.spacing)}px`;
      if (document.activeElement !== this.repeatCount) this.repeatCount.value = String(repeat.count);
      this.repeatCountVal.textContent = `×${repeat.count}`;
      if (document.activeElement !== this.repeatAlign) this.repeatAlign.value = repeat.align;
      const showStagger = PHASE_STAGGER_KINDS.has(activeRepeatKind);
      this.repeatStaggerWrap.hidden = !showStagger;
      if (document.activeElement !== this.repeatStagger) this.repeatStagger.value = String(repeat.phaseStaggerMs);
      this.repeatStaggerVal.textContent =
        repeat.phaseStaggerMs > 0 ? `+${(repeat.phaseStaggerMs / 1000).toFixed(1)}s` : 'Off';
    }
  }
}
