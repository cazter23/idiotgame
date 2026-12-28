import {
  CUSTOM_ITEM_BOUNDS,
  CUSTOM_LIMITS,
  type CustomLevelDoc,
  type ValidationIssue,
} from '../sim/custom-level';
import type {
  CustomBackdropKind,
  CustomCampKind,
  CustomColorKey,
  CustomColorPalette,
  CustomFoliageStyle,
  CustomLookDef,
  CustomMusicTrack,
  CustomRulesDef,
  CustomSkyFx,
  CustomSummitCrownKind,
  CustomSummitSpectacleKind,
  CustomTerrainStyle,
  CustomWeatherKind,
  LevelVisualTheme,
  MidgroundDef,
} from '../sim/level';
import { resolveAllowedLoadout, type SpotPowerKind } from '../sim/powers';
import { POWER_META_BY_KIND } from '../ui/power-meta';
import { THEME_OPTIONS } from './catalog';
import {
  BACKDROP_OPTIONS,
  CAMP_OPTIONS,
  COLOR_SWATCH_DEFS,
  CROWN_OPTIONS,
  FOLIAGE_STYLE_OPTIONS,
  MUSIC_OPTIONS,
  SKY_FX_OPTIONS,
  SPECTACLE_OPTIONS,
  SPOT_POWERS,
  STAMP_BUTTONS,
  TERRAIN_STYLE_OPTIONS,
  WATERFALL_KIND_OPTIONS,
  WEATHER_OPTIONS,
  formatClearTime,
  makeDetails,
  makeSelectField,
  makeSliderField,
  type DocBiomes,
  type DocStory,
  type ExtendedCustomDoc,
  type InspectorCallbacks,
  type MountedUpdater,
} from './inspector-controls';
import { MOOD_PRESETS } from './mood-presets';
import type { TerrainGenOptions } from './types';
import { clamp } from './utils';

export interface CourseSettingsHost {
  readonly container: HTMLElement;
  readonly cb: InspectorCallbacks;
  readonly sectionOpen: Map<string, boolean>;
  readonly genState: TerrainGenOptions;
  getOpenSpotSlot: () => 0 | 1 | null;
  setOpenSpotSlot: (slot: 0 | 1 | null) => void;
  getLastDoc: () => CustomLevelDoc | null;
  getLastIssues: () => readonly ValidationIssue[];
  setLastState: (doc: CustomLevelDoc, issues: readonly ValidationIssue[]) => void;
}

export function mountCourseSettingsPanel(
  host: CourseSettingsHost,
  signature: string,
  doc: CustomLevelDoc,
  issues: readonly ValidationIssue[],
): MountedUpdater {
  const wrap = document.createElement('div');
  wrap.className = 'ed-insp-wrap';

  const topHead = document.createElement('div');
  topHead.className = 'ed-insp-row-head';
  const topTitle = document.createElement('div');
  topTitle.className = 'ed-insp-sec-title';
  topTitle.textContent = 'Course Settings';
  const certBadge = document.createElement('span');
  certBadge.className = 'ed-cert-pill';
  topHead.append(topTitle, certBadge);
  wrap.appendChild(topHead);

  // ── 1. IDENTITY & STORY ─────────────────────────────────────────────────
  const idSec = makeDetails('identity', 'Identity & Story', true, host.sectionOpen);

  const nameField = document.createElement('div');
  nameField.className = 'ed-field';
  const nameLabel = document.createElement('label');
  nameLabel.className = 'ed-insp-label';
  nameLabel.textContent = 'Course Name';
  const nameInput = document.createElement('input');
  nameInput.type = 'text';
  nameInput.className = 'ed-input';
  nameInput.maxLength = CUSTOM_LIMITS.maxNameLength;
  nameInput.placeholder = 'Mt. Whatever';
  nameInput.addEventListener('input', () => {
    const val = nameInput.value;
    host.cb.onMutate((d) => {
      d.name = val;
    }, false);
  });
  nameInput.addEventListener('change', () => {
    const val = nameInput.value.trim() || 'Untitled Mountain';
    host.cb.onMutate((d) => {
      d.name = val;
    }, true);
  });
  nameField.append(nameLabel, nameInput);

  const authorField = document.createElement('div');
  authorField.className = 'ed-field';
  const authorLabel = document.createElement('label');
  authorLabel.className = 'ed-insp-label';
  authorLabel.textContent = 'Architect (Author)';
  const authorInput = document.createElement('input');
  authorInput.type = 'text';
  authorInput.className = 'ed-input';
  authorInput.maxLength = CUSTOM_LIMITS.maxAuthorLength;
  authorInput.placeholder = 'Junior God';
  authorInput.addEventListener('input', () => {
    const val = authorInput.value;
    host.cb.onMutate((d) => {
      d.author = val;
    }, false);
  });
  authorInput.addEventListener('change', () => {
    const val = authorInput.value.trim();
    host.cb.onMutate((d) => {
      d.author = val || undefined;
    }, true);
  });
  authorField.append(authorLabel, authorInput);

  const briefField = document.createElement('div');
  briefField.className = 'ed-field';
  const briefLabel = document.createElement('label');
  briefLabel.className = 'ed-insp-label';
  briefLabel.textContent = 'Case File Brief';
  const briefInput = document.createElement('textarea');
  briefInput.className = 'ed-textarea';
  briefInput.rows = 2;
  briefInput.maxLength = 180;
  briefInput.placeholder = 'Optional HR mission briefing...';
  const applyStory = (key: keyof DocStory, val: string, commit: boolean) => {
    host.cb.onMutate((d) => {
      const ext = d as ExtendedCustomDoc;
      const next: DocStory = { ...(ext.story ?? {}) };
      const trimmed = commit ? val.trim() : val;
      if (trimmed) next[key] = trimmed;
      else delete next[key];
      ext.story = Object.keys(next).length > 0 ? next : undefined;
    }, commit);
  };
  briefInput.addEventListener('input', () => applyStory('brief', briefInput.value, false));
  briefInput.addEventListener('change', () => applyStory('brief', briefInput.value, true));
  briefField.append(briefLabel, briefInput);

  const epiField = document.createElement('div');
  epiField.className = 'ed-field';
  const epiLabel = document.createElement('label');
  epiLabel.className = 'ed-insp-label';
  epiLabel.textContent = 'Epilogue';
  const epiInput = document.createElement('input');
  epiInput.type = 'text';
  epiInput.className = 'ed-input';
  epiInput.maxLength = 140;
  epiInput.placeholder = 'After-action HR note...';
  epiInput.addEventListener('input', () => applyStory('epilogue', epiInput.value, false));
  epiInput.addEventListener('change', () => applyStory('epilogue', epiInput.value, true));
  epiField.append(epiLabel, epiInput);

  const quoteField = document.createElement('div');
  quoteField.className = 'ed-field';
  const quoteLabel = document.createElement('label');
  quoteLabel.className = 'ed-insp-label';
  quoteLabel.textContent = 'Gary Quote';
  const quoteInput = document.createElement('input');
  quoteInput.type = 'text';
  quoteInput.className = 'ed-input';
  quoteInput.maxLength = 60;
  quoteInput.placeholder = 'e.g. ooh shiny volcano!';
  quoteInput.addEventListener('input', () => applyStory('garyQuote', quoteInput.value, false));
  quoteInput.addEventListener('change', () => applyStory('garyQuote', quoteInput.value, true));
  quoteField.append(quoteLabel, quoteInput);

  const storySec = makeDetails('identity-story', 'Author & Story Notes', false, host.sectionOpen);
  storySec.details.classList.add('ed-insp-subdetails');
  storySec.body.append(authorField, briefField, epiField, quoteField);

  idSec.body.append(nameField, storySec.details);
  wrap.appendChild(idSec.details);

  // ── 2. LOOK & ATMOSPHERE STUDIO ─────────────────────────────────────────
  const lookSec = makeDetails('look', 'Look & Atmosphere', true, host.sectionOpen);

  const mutateLook = (fn: (look: CustomLookDef) => void, commit = true) => {
    host.cb.onMutate((d) => {
      const ext = d as ExtendedCustomDoc;
      const next: CustomLookDef = { ...(ext.look ?? {}) };
      if (next.colors) next.colors = { ...next.colors };
      fn(next);
      if (next.colors && Object.keys(next.colors).length === 0) delete next.colors;
      for (const k of Object.keys(next) as (keyof CustomLookDef)[]) {
        if (next[k] === undefined) delete next[k];
      }
      ext.look = Object.keys(next).length > 0 ? next : undefined;
    }, commit);
  };

  const moodTopRow = document.createElement('div');
  moodTopRow.className = 'ed-insp-row-head';
  const moodLabel = document.createElement('span');
  moodLabel.className = 'ed-insp-label';
  moodLabel.textContent = 'Mood Presets';
  const moodBtnsWrap = document.createElement('div');
  moodBtnsWrap.className = 'ed-inline-btns';
  const randLookBtn = document.createElement('button');
  randLookBtn.type = 'button';
  randLookBtn.className = 'ed-mini-btn ed-mini-primary';
  randLookBtn.textContent = '🎲 Randomize';
  randLookBtn.title = 'Synthesize a fresh original color-harmonized mood';
  randLookBtn.addEventListener('click', () => host.cb.onRandomizeLook());
  const clearLookBtn = document.createElement('button');
  clearLookBtn.type = 'button';
  clearLookBtn.className = 'ed-mini-btn';
  clearLookBtn.textContent = 'Clear';
  clearLookBtn.title = 'Clear all custom look overrides back to base preset';
  clearLookBtn.addEventListener('click', () => {
    host.cb.onMutate((d) => {
      (d as ExtendedCustomDoc).look = undefined;
    }, true);
  });
  moodBtnsWrap.append(randLookBtn, clearLookBtn);
  moodTopRow.append(moodLabel, moodBtnsWrap);

  const moodGrid = document.createElement('div');
  moodGrid.className = 'ed-mood-grid';
  for (const preset of MOOD_PRESETS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ed-mood-btn';
    btn.title = `Apply "${preset.label}" mood`;
    const sw = document.createElement('span');
    sw.className = 'ed-mood-swatch';
    sw.style.background = `linear-gradient(135deg, ${preset.swatches[0]} 0%, ${preset.swatches[1]} 52%, ${preset.swatches[2]} 100%)`;
    const lbl = document.createElement('span');
    lbl.className = 'ed-theme-label';
    lbl.textContent = preset.label;
    btn.append(sw, lbl);
    btn.addEventListener('click', () => {
      host.cb.onMutate((d) => {
        d.theme = preset.baseTheme;
        (d as ExtendedCustomDoc).look = {
          ...preset.look,
          ...(preset.look.colors ? { colors: { ...preset.look.colors } } : {}),
        };
      }, true);
    });
    moodGrid.appendChild(btn);
  }

  const palHeading = document.createElement('div');
  palHeading.className = 'ed-insp-sec-title';
  palHeading.textContent = 'Custom Palette';
  const colorGrid = document.createElement('div');
  colorGrid.className = 'ed-color-grid';
  const colorControls = new Map<
    CustomColorKey,
    { input: HTMLInputElement; clearBtn: HTMLButtonElement; cell: HTMLDivElement }
  >();
  for (const def of COLOR_SWATCH_DEFS) {
    const cell = document.createElement('div');
    cell.className = 'ed-color-cell';
    const top = document.createElement('div');
    top.className = 'ed-color-cell-head';
    const lbl = document.createElement('span');
    lbl.className = 'ed-color-label';
    lbl.textContent = def.label;
    const clr = document.createElement('button');
    clr.type = 'button';
    clr.className = 'ed-color-clear';
    clr.textContent = '×';
    clr.title = `Reset ${def.label} color to auto`;
    clr.hidden = true;
    clr.addEventListener('click', () => {
      mutateLook((l) => {
        if (l.colors) delete l.colors[def.key];
      }, true);
    });
    top.append(lbl, clr);

    const input = document.createElement('input');
    input.type = 'color';
    input.className = 'ed-color-input';
    input.value = def.fallback;
    input.setAttribute('aria-label', def.label);
    input.addEventListener('input', () => {
      const val = input.value;
      mutateLook((l) => {
        l.colors = { ...(l.colors ?? {}), [def.key]: val };
      }, false);
    });
    input.addEventListener('change', () => {
      const val = input.value;
      mutateLook((l) => {
        l.colors = { ...(l.colors ?? {}), [def.key]: val };
      }, true);
    });
    cell.append(top, input);
    colorGrid.appendChild(cell);
    colorControls.set(def.key, { input, clearBtn: clr, cell });
  }

  const todRow = document.createElement('div');
  todRow.className = 'ed-field';
  const todCheckLabel = document.createElement('label');
  todCheckLabel.className = 'ed-check-row';
  const todCb = document.createElement('input');
  todCb.type = 'checkbox';
  todCb.className = 'ed-checkbox';
  const todSpan = document.createElement('span');
  todSpan.textContent = 'Lock Time of Day';
  todCheckLabel.append(todCb, todSpan);
  const todSlider = makeSliderField(
    'Sky Progress',
    0,
    1,
    0.01,
    (v) => `${Math.round(v * 100)}%`,
    (v, commit) => mutateLook((l) => { l.fixedTimeOfDay = v; }, commit),
  );
  todCb.addEventListener('change', () => {
    mutateLook((l) => {
      l.fixedTimeOfDay = todCb.checked ? Number(todSlider.range.value) : undefined;
    }, true);
  });
  todRow.append(todCheckLabel, todSlider.row);

  const terrainStyleCtl = makeSelectField('Terrain Surface', TERRAIN_STYLE_OPTIONS, (v) => {
    mutateLook((l) => { l.terrainStyle = v ? (v as CustomTerrainStyle) : undefined; });
  });
  const skyFxCtl = makeSelectField('Sky FX', SKY_FX_OPTIONS, (v) => {
    mutateLook((l) => { l.skyFx = v ? (v as CustomSkyFx) : undefined; });
  });
  const weatherCtl = makeSelectField('Weather', WEATHER_OPTIONS, (v) => {
    mutateLook((l) => { l.weather = v ? (v as CustomWeatherKind) : undefined; });
  });
  const backdropCtl = makeSelectField('Skyline / Backdrop', BACKDROP_OPTIONS, (v) => {
    mutateLook((l) => { l.backdrop = v ? (v as CustomBackdropKind) : undefined; });
  });
  const foliageStyleCtl = makeSelectField('Foliage Style', FOLIAGE_STYLE_OPTIONS, (v) => {
    mutateLook((l) => { l.foliageStyle = v ? (v as CustomFoliageStyle) : undefined; });
  });
  const musicCtl = makeSelectField('Soundtrack', MUSIC_OPTIONS, (v) => {
    mutateLook((l) => { l.music = v ? (v as CustomMusicTrack) : undefined; });
  });
  const campCtl = makeSelectField('Base Camp', CAMP_OPTIONS, (v) => {
    mutateLook((l) => { l.camp = v ? (v as CustomCampKind) : undefined; });
  });
  const crownCtl = makeSelectField('Summit Crown', CROWN_OPTIONS, (v) => {
    mutateLook((l) => { l.summitCrown = v ? (v as CustomSummitCrownKind) : undefined; });
  });
  const snowyCtl = makeSelectField(
    'Snowy Ridge',
    [
      { value: '', label: 'Auto' },
      { value: 'true', label: 'Snowy Everywhere' },
      { value: 'false', label: 'No Snow' },
    ],
    (v) => {
      mutateLook((l) => { l.snowy = v === '' ? undefined : v === 'true'; });
    },
  );
  const wfKindCtl = makeSelectField('Waterfall Kind', WATERFALL_KIND_OPTIONS, (v) => {
    mutateLook((l) => { l.waterfallKind = v ? (v as 'water' | 'lava') : undefined; });
  });
  const specCtl = makeSelectField('Summit Spectacle', SPECTACLE_OPTIONS, (v) => {
    mutateLook((l) => { l.summitSpectacle = v ? (v as CustomSummitSpectacleKind) : undefined; });
  });

  const fogSlider = makeSliderField(
    'Fog Density',
    0,
    1.5,
    0.05,
    (v) => `${Math.round(v * 100)}%`,
    (v, commit) => mutateLook((l) => { l.fogDensity = Math.abs(v - 1) < 0.01 ? undefined : v; }, commit),
  );
  const foliageDensSlider = makeSliderField(
    'Foliage Density',
    0,
    1.5,
    0.05,
    (v) => `${Math.round(v * 100)}%`,
    (v, commit) => mutateLook((l) => { l.foliageDensity = Math.abs(v - 1) < 0.01 ? undefined : v; }, commit),
  );

  const primaryMixerGrid = document.createElement('div');
  primaryMixerGrid.className = 'ed-mini-grid';
  primaryMixerGrid.append(
    terrainStyleCtl.row,
    skyFxCtl.row,
    weatherCtl.row,
    backdropCtl.row,
    musicCtl.row,
  );

  const fineMixerGrid = document.createElement('div');
  fineMixerGrid.className = 'ed-mini-grid';
  fineMixerGrid.append(
    foliageStyleCtl.row,
    campCtl.row,
    crownCtl.row,
    snowyCtl.row,
    wfKindCtl.row,
    specCtl.row,
  );

  const themeSelectOpts: { value: string; label: string }[] = [
    { value: '', label: 'Auto (Base)' },
    ...THEME_OPTIONS.map((t) => ({ value: t.value, label: t.label })),
  ];
  const baseThemeCtl = makeSelectField(
    'Classic Base Preset',
    THEME_OPTIONS.map((t) => ({ value: t.value, label: t.label })),
    (v) => {
      host.cb.onMutate((d) => {
        d.theme = v as LevelVisualTheme;
      }, true);
    },
  );
  const skyCtl = makeSelectField('Classic Sky Preset', themeSelectOpts, (v) => {
    mutateLook((l) => { l.sky = v ? (v as LevelVisualTheme) : undefined; });
  });
  const palCtl = makeSelectField('Classic Terrain Preset', themeSelectOpts, (v) => {
    mutateLook((l) => { l.palette = v ? (v as LevelVisualTheme) : undefined; });
  });
  const classicGrid = document.createElement('div');
  classicGrid.className = 'ed-mini-grid';
  classicGrid.append(skyCtl.row, palCtl.row);

  const classicHeading = document.createElement('div');
  classicHeading.className = 'ed-insp-sec-title';
  classicHeading.textContent = 'Classic Fallback Presets';
  const classicHint = document.createElement('div');
  classicHint.className = 'ed-insp-sub';
  classicHint.textContent = 'Optional base presets underneath your custom colors and details.';

  const fineTuneSec = makeDetails('look-fine-tune', 'Fine-Tune Palette & Details', false, host.sectionOpen);
  fineTuneSec.details.classList.add('ed-insp-subdetails');
  fineTuneSec.body.append(
    palHeading,
    colorGrid,
    fogSlider.row,
    foliageDensSlider.row,
    fineMixerGrid,
    todRow,
    classicHeading,
    classicHint,
    baseThemeCtl.row,
    classicGrid,
  );

  lookSec.body.append(moodTopRow, moodGrid, primaryMixerGrid, fineTuneSec.details);
  wrap.appendChild(lookSec.details);

  // ── 3. BIOMES & MIDGROUND ───────────────────────────────────────────────
  const bioSec = makeDetails('biomes', 'Biomes & Midground', false, host.sectionOpen);

  const makeCoordRow = (
    labelText: string,
    onChangeX: (x: number) => void,
  ): { row: HTMLDivElement; input: HTMLInputElement; focusBtn: HTMLButtonElement } => {
    const row = document.createElement('div');
    row.className = 'ed-mid-row';
    const lbl = document.createElement('span');
    lbl.className = 'ed-insp-label';
    lbl.textContent = labelText;
    const input = document.createElement('input');
    input.type = 'number';
    input.className = 'ed-input ed-input-compact';
    input.step = '50';
    input.addEventListener('change', () => {
      const v = Number(input.value);
      if (Number.isFinite(v)) onChangeX(Math.round(v));
    });
    const focusBtn = document.createElement('button');
    focusBtn.type = 'button';
    focusBtn.className = 'ed-mini-btn';
    focusBtn.textContent = 'Go';
    focusBtn.title = 'Focus camera on this X coordinate';
    focusBtn.addEventListener('click', () => {
      const v = Number(input.value);
      if (Number.isFinite(v)) host.cb.onFocusX(v);
    });
    row.append(lbl, input, focusBtn);
    return { row, input, focusBtn };
  };

  const mutateBiomes = (fn: (b: DocBiomes, summitX: number) => void) => {
    host.cb.onMutate((d) => {
      const ext = d as ExtendedCustomDoc;
      const cur: DocBiomes = ext.biomes
        ? { ...ext.biomes }
        : { alpineX: Math.round(d.summitX * 0.35), ridgeX: Math.round(d.summitX * 0.7) };
      fn(cur, d.summitX);
      cur.alpineX = clamp(Math.round(cur.alpineX), 200, Math.max(200, d.summitX - 400));
      cur.ridgeX = clamp(Math.round(cur.ridgeX), cur.alpineX + 200, Math.max(cur.alpineX + 200, d.summitX - 100));
      ext.biomes = cur;
    }, true);
  };

  const alpineRow = makeCoordRow('Alpine X', (x) => mutateBiomes((b) => { b.alpineX = x; }));
  const ridgeRow = makeCoordRow('Ridge X', (x) => mutateBiomes((b) => { b.ridgeX = x; }));

  const resetBioBtn = document.createElement('button');
  resetBioBtn.type = 'button';
  resetBioBtn.className = 'ed-mini-btn';
  resetBioBtn.textContent = 'Reset Biomes to 35% / 70%';
  resetBioBtn.addEventListener('click', () => {
    host.cb.onMutate((d) => {
      (d as ExtendedCustomDoc).biomes = undefined;
    }, true);
  });

  const midHeading = document.createElement('div');
  midHeading.className = 'ed-insp-sec-title';
  midHeading.textContent = 'Midground Landmarks';

  const mutateMid = (fn: (m: MidgroundDef, d: CustomLevelDoc) => void) => {
    host.cb.onMutate((d) => {
      const ext = d as ExtendedCustomDoc;
      const next: MidgroundDef = { ...(ext.midground ?? {}) };
      fn(next, d);
      if (next.waterfallX === undefined) delete next.waterfallStyle;
      ext.midground =
        next.waterfallX !== undefined ||
        next.towerX !== undefined ||
        next.cabinX !== undefined ||
        next.cableCar !== undefined
          ? next
          : undefined;
    }, true);
  };

  const makeMidToggleRow = (
    labelText: string,
    onToggle: (checked: boolean) => void,
    onChangeX: (x: number) => void,
  ) => {
    const row = document.createElement('div');
    row.className = 'ed-mid-row';
    const checkLbl = document.createElement('label');
    checkLbl.className = 'ed-check-row';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.className = 'ed-checkbox';
    cb.addEventListener('change', () => onToggle(cb.checked));
    const span = document.createElement('span');
    span.textContent = labelText;
    checkLbl.append(cb, span);

    const input = document.createElement('input');
    input.type = 'number';
    input.className = 'ed-input ed-input-compact';
    input.step = '50';
    input.addEventListener('change', () => {
      const v = Number(input.value);
      if (Number.isFinite(v)) onChangeX(Math.round(v));
    });

    const goBtn = document.createElement('button');
    goBtn.type = 'button';
    goBtn.className = 'ed-mini-btn';
    goBtn.textContent = 'Go';
    goBtn.addEventListener('click', () => {
      const v = Number(input.value);
      if (Number.isFinite(v)) host.cb.onFocusX(v);
    });

    row.append(checkLbl, input, goBtn);
    return { row, cb, input, goBtn };
  };

  const wfRow = makeMidToggleRow(
    'Waterfall',
    (on) => mutateMid((m, d) => { m.waterfallX = on ? Math.round(d.summitX * 0.45) : undefined; }),
    (x) => mutateMid((m) => { m.waterfallX = x; }),
  );
  const wfStyleCtl = makeSelectField(
    'Waterfall Style',
    [
      { value: 'cliff', label: 'Cliff Spillway' },
      { value: 'meadow', label: 'Meadow Terraces' },
    ],
    (v) => mutateMid((m) => { m.waterfallStyle = v as 'cliff' | 'meadow'; }),
  );
  const towerRow = makeMidToggleRow(
    'Watch Tower',
    (on) => mutateMid((m, d) => { m.towerX = on ? Math.round(d.summitX * 0.6) : undefined; }),
    (x) => mutateMid((m) => { m.towerX = x; }),
  );
  const cabinRow = makeMidToggleRow(
    'Cabin',
    (on) => mutateMid((m, d) => { m.cabinX = on ? Math.round(d.summitX * 0.25) : undefined; }),
    (x) => mutateMid((m) => { m.cabinX = x; }),
  );

  const cableCbRow = document.createElement('label');
  cableCbRow.className = 'ed-check-row';
  const cableCb = document.createElement('input');
  cableCb.type = 'checkbox';
  cableCb.className = 'ed-checkbox';
  cableCb.addEventListener('change', () => {
    mutateMid((m, d) => {
      m.cableCar = cableCb.checked
        ? { x1: Math.round(d.summitX * 0.35), x2: Math.round(d.summitX * 0.65) }
        : undefined;
    });
  });
  const cableLbl = document.createElement('span');
  cableLbl.textContent = 'Cable Car Line';
  cableCbRow.append(cableCb, cableLbl);

  const cableCoords = document.createElement('div');
  cableCoords.className = 'ed-mini-grid';
  const cc1Wrap = document.createElement('div');
  cc1Wrap.className = 'ed-field';
  const cc1Lbl = document.createElement('label');
  cc1Lbl.className = 'ed-insp-label';
  cc1Lbl.textContent = 'Cable X1';
  const cc1 = document.createElement('input');
  cc1.type = 'number';
  cc1.className = 'ed-input';
  cc1.step = '50';
  cc1.addEventListener('change', () => {
    const v = Number(cc1.value);
    if (Number.isFinite(v)) mutateMid((m) => { if (m.cableCar) m.cableCar = { ...m.cableCar, x1: Math.round(v) }; });
  });
  cc1Wrap.append(cc1Lbl, cc1);

  const cc2Wrap = document.createElement('div');
  cc2Wrap.className = 'ed-field';
  const cc2Lbl = document.createElement('label');
  cc2Lbl.className = 'ed-insp-label';
  cc2Lbl.textContent = 'Cable X2';
  const cc2 = document.createElement('input');
  cc2.type = 'number';
  cc2.className = 'ed-input';
  cc2.step = '50';
  cc2.addEventListener('change', () => {
    const v = Number(cc2.value);
    if (Number.isFinite(v)) mutateMid((m) => { if (m.cableCar) m.cableCar = { ...m.cableCar, x2: Math.round(v) }; });
  });
  cc2Wrap.append(cc2Lbl, cc2);
  cableCoords.append(cc1Wrap, cc2Wrap);

  bioSec.body.append(
    alpineRow.row,
    ridgeRow.row,
    resetBioBtn,
    midHeading,
    wfRow.row,
    wfStyleCtl.row,
    towerRow.row,
    cabinRow.row,
    cableCbRow,
    cableCoords,
  );
  wrap.appendChild(bioSec.details);

  // ── 4. TERRAIN TOOLS ────────────────────────────────────────────────────
  const terrSec = makeDetails('terrain', 'Terrain Tools', false, host.sectionOpen);
  terrSec.details.dataset.tour = 'terrain-tools';

  const genTitle = document.createElement('div');
  genTitle.className = 'ed-insp-sec-title';
  genTitle.textContent = 'Procedural Generator';

  host.genState.length = Math.round(clamp(doc.summitX, CUSTOM_LIMITS.minLength, CUSTOM_LIMITS.maxLength));
  const genLen = makeSliderField(
    'Length',
    CUSTOM_LIMITS.minLength,
    CUSTOM_LIMITS.maxLength,
    200,
    (v) => `${v} px`,
    (v) => { host.genState.length = v; },
  );
  genLen.range.value = String(host.genState.length);
  genLen.valEl.textContent = `${host.genState.length} px`;

  const genSteep = makeSliderField(
    'Steepness',
    0,
    1,
    0.05,
    (v) => `${Math.round(v * 100)}%`,
    (v) => { host.genState.steepness = v; },
  );
  genSteep.range.value = String(host.genState.steepness);
  genSteep.valEl.textContent = `${Math.round(host.genState.steepness * 100)}%`;

  const genRough = makeSliderField(
    'Roughness',
    0,
    1,
    0.05,
    (v) => `${Math.round(v * 100)}%`,
    (v) => { host.genState.roughness = v; },
  );
  genRough.range.value = String(host.genState.roughness);
  genRough.valEl.textContent = `${Math.round(host.genState.roughness * 100)}%`;

  const genPeaks = makeSliderField(
    'Peaks',
    0,
    5,
    1,
    (v) => String(v),
    (v) => { host.genState.peaks = v; },
  );
  genPeaks.range.value = String(host.genState.peaks);
  genPeaks.valEl.textContent = String(host.genState.peaks);

  const seedRow = document.createElement('div');
  seedRow.className = 'ed-mid-row';
  const seedLbl = document.createElement('span');
  seedLbl.className = 'ed-insp-label';
  seedLbl.textContent = 'Seed';
  const seedInput = document.createElement('input');
  seedInput.type = 'number';
  seedInput.className = 'ed-input ed-input-compact';
  seedInput.value = String(host.genState.seed);
  seedInput.addEventListener('change', () => {
    const v = Number(seedInput.value);
    if (Number.isFinite(v)) host.genState.seed = Math.round(v);
  });
  const seedRoll = document.createElement('button');
  seedRoll.type = 'button';
  seedRoll.className = 'ed-mini-btn';
  seedRoll.textContent = '🎲';
  seedRoll.title = 'Roll a new seed';
  seedRoll.addEventListener('click', () => {
    host.genState.seed = (host.genState.seed * 1664525 + 1013904223) >>> 0;
    host.genState.seed = (host.genState.seed % 90000) + 1000;
    seedInput.value = String(host.genState.seed);
  });
  seedRow.append(seedLbl, seedInput, seedRoll);

  const genBtn = document.createElement('button');
  genBtn.type = 'button';
  genBtn.className = 'ed-btn ed-btn-teal ed-btn-full';
  genBtn.textContent = 'Generate Mountain';
  genBtn.title = 'Replace terrain profile with a procedurally generated slope';
  genBtn.addEventListener('click', () => {
    host.cb.onGenerateTerrain({ ...host.genState });
  });

  const stampTitle = document.createElement('div');
  stampTitle.className = 'ed-insp-sec-title';
  stampTitle.textContent = 'Stamps (at camera X)';
  const stampGrid = document.createElement('div');
  stampGrid.className = 'ed-stamp-grid';
  for (const st of STAMP_BUTTONS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ed-btn ed-btn-secondary ed-btn-sm';
    b.textContent = st.label;
    b.title = st.title;
    b.addEventListener('click', () => host.cb.onApplyTerrainStamp(st.id));
    stampGrid.appendChild(b);
  }

  const camHint = document.createElement('div');
  camHint.className = 'ed-insp-sub';
  camHint.textContent = 'Stamps insert smooth terrain nodes centered near your current camera.';

  terrSec.body.append(
    genTitle,
    genLen.row,
    genSteep.row,
    genRough.row,
    genPeaks.row,
    seedRow,
    genBtn,
    stampTitle,
    stampGrid,
    camHint,
  );
  wrap.appendChild(terrSec.details);

  // ── 5. LOADOUT & COURSE RULES ───────────────────────────────────────────
  const allowedSpotsOf = (d: CustomLevelDoc): SpotPowerKind[] => {
    const allowed = d.rules?.allowedPowers;
    if (!allowed) return [...SPOT_POWERS];
    return SPOT_POWERS.filter((kind) => allowed.includes(kind));
  };

  const loadSec = makeDetails('loadout', 'Loadout & Rules', true, host.sectionOpen);
  loadSec.details.dataset.tour = 'powers';

  const gustPill = document.createElement('div');
  gustPill.className = 'ed-gust-locked';
  const gustIcon = document.createElement('span');
  gustIcon.className = 'ed-power-icon';
  gustIcon.innerHTML = POWER_META_BY_KIND.gust.icon();
  const gustText = document.createElement('span');
  gustText.textContent = 'Gust · Always Equipped (Drag)';
  gustPill.append(gustIcon, gustText);

  const slotsBar = document.createElement('div');
  slotsBar.className = 'ed-power-slots';
  const slot0Chip = document.createElement('div');
  slot0Chip.className = 'ed-power-slot-chip';
  slot0Chip.innerHTML = '<span class="ed-power-slot-tag">Base</span><span>Gust</span>';
  const slot1Chip = document.createElement('div');
  slot1Chip.className = 'ed-power-slot-chip';
  const slot2Chip = document.createElement('div');
  slot2Chip.className = 'ed-power-slot-chip';
  slotsBar.append(slot0Chip, slot1Chip, slot2Chip);

  const powerHint = document.createElement('div');
  powerHint.className = 'ed-insp-sub';
  powerHint.textContent = 'Click an active power to clear its slot, then pick a replacement:';

  const powerGrid = document.createElement('div');
  powerGrid.className = 'ed-power-grid';

  const powerBtns = new Map<SpotPowerKind, { btn: HTMLButtonElement; badge: HTMLSpanElement }>();
  for (const kind of SPOT_POWERS) {
    const meta = POWER_META_BY_KIND[kind];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ed-power-btn';
    btn.dataset.power = kind;
    btn.title = `Equip or unequip ${meta.label}`;

    const badge = document.createElement('span');
    badge.className = 'ed-power-slot-badge';
    badge.hidden = true;

    const ic = document.createElement('span');
    ic.className = 'ed-power-icon';
    ic.innerHTML = meta.icon();

    const lbl = document.createElement('span');
    lbl.className = 'ed-power-label';
    lbl.textContent = meta.label;

    btn.append(badge, ic, lbl);
    btn.addEventListener('click', () => {
      const curDoc = host.getLastDoc() ?? doc;
      const allowedSpots = allowedSpotsOf(curDoc);
      if (!allowedSpots.includes(kind)) return;
      const curSpots = resolveAllowedLoadout(curDoc.loadout, curDoc.rules?.allowedPowers).filter(
        (p): p is SpotPowerKind => p !== 'gust',
      );
      const idx = curSpots.indexOf(kind);
      if (idx !== -1) {
        const clickedSlot: 0 | 1 = idx === 0 ? 0 : 1;
        host.setOpenSpotSlot(host.getOpenSpotSlot() === clickedSlot ? null : clickedSlot);
        update(curDoc, host.getLastIssues());
        return;
      }
      const slotCount = Math.min(2, allowedSpots.length);
      if (slotCount === 0) return;
      const requestedSlot = host.getOpenSpotSlot() ?? (slotCount >= 2 ? 1 : 0);
      const replaceIdx = Math.min(requestedSlot, slotCount - 1);
      host.setOpenSpotSlot(null);
      host.cb.onMutate((d) => {
        const allowedNow = allowedSpotsOf(d);
        const limit = Math.min(2, allowedNow.length);
        if (limit === 0 || !allowedNow.includes(kind)) return;
        const spotsNow = resolveAllowedLoadout(d.loadout, d.rules?.allowedPowers).filter(
          (p): p is SpotPowerKind => p !== 'gust',
        );
        const nextSpots = spotsNow.slice(0, limit);
        if (replaceIdx < nextSpots.length) nextSpots[replaceIdx] = kind;
        else nextSpots.push(kind);
        d.loadout = ['gust', ...new Set(nextSpots)];
      }, true);
    });
    powerBtns.set(kind, { btn, badge });
    powerGrid.appendChild(btn);
  }

  const lockRow = document.createElement('label');
  lockRow.className = 'ed-check-row';
  const lockCb = document.createElement('input');
  lockCb.type = 'checkbox';
  lockCb.className = 'ed-checkbox';
  lockCb.addEventListener('change', () => {
    const checked = lockCb.checked;
    host.cb.onMutate((d) => {
      d.lockedLoadout = checked;
    }, true);
  });
  const lockSpan = document.createElement('span');
  lockSpan.textContent = 'Lock Kit for Players';
  lockRow.append(lockCb, lockSpan);

  const allowedHeading = document.createElement('div');
  allowedHeading.className = 'ed-insp-sec-title';
  allowedHeading.textContent = 'Allowed Powers';
  const allowedHint = document.createElement('div');
  allowedHint.className = 'ed-insp-sub';
  allowedHint.textContent = 'Gust is always allowed. Toggle which Spot powers players may use this course.';
  const allowedRow = document.createElement('div');
  allowedRow.className = 'ed-power-grid ed-allowed-powers';
  const allowedChips = new Map<SpotPowerKind, HTMLButtonElement>();
  for (const kind of SPOT_POWERS) {
    const meta = POWER_META_BY_KIND[kind];
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'ed-power-btn ed-power-chip';
    chip.dataset.allowedPower = kind;
    chip.textContent = meta.label;
    chip.title = `Allow or ban ${meta.label} for this course`;
    chip.setAttribute('aria-pressed', 'true');
    chip.addEventListener('click', () => {
      const curDoc = host.getLastDoc() ?? doc;
      const turningOff = allowedSpotsOf(curDoc).includes(kind);
      host.cb.onMutate((d) => {
        const before = allowedSpotsOf(d);
        const nextAllowed = SPOT_POWERS.filter((p) => (p === kind ? !turningOff : before.includes(p)));
        const ext = d as ExtendedCustomDoc;
        const nextRules: CustomRulesDef = { ...(ext.rules ?? {}) };
        if (nextAllowed.length === SPOT_POWERS.length) {
          delete nextRules.allowedPowers;
        } else {
          nextRules.allowedPowers = ['gust', ...nextAllowed];
        }
        if (nextAllowed.length < SPOT_POWERS.length) {
          d.loadout = [...resolveAllowedLoadout(d.loadout, nextRules.allowedPowers)];
        }
        ext.rules = Object.keys(nextRules).length > 0 ? nextRules : undefined;
      }, true);
      update(host.getLastDoc() ?? doc, host.getLastIssues());
    });
    allowedChips.set(kind, chip);
    allowedRow.appendChild(chip);
  }

  const rulesHeading = document.createElement('div');
  rulesHeading.className = 'ed-insp-sec-title';
  rulesHeading.textContent = 'Course Rules';

  const mutateRules = (fn: (r: CustomRulesDef) => void, commit: boolean) => {
    host.cb.onMutate((d) => {
      const ext = d as ExtendedCustomDoc;
      const next: CustomRulesDef = { ...(ext.rules ?? {}) };
      fn(next);
      if (next.gravityScale === 1) delete next.gravityScale;
      if (next.walkSpeedScale === 1) delete next.walkSpeedScale;
      if (next.faithMaxScale === 1) delete next.faithMaxScale;
      if (next.faithRegenScale === 1) delete next.faithRegenScale;
      if (next.windBias === 0) delete next.windBias;
      if (!next.ironGary) delete next.ironGary;
      if (next.allowedPowers && next.allowedPowers.length === 0) delete next.allowedPowers;
      ext.rules = Object.keys(next).length > 0 ? next : undefined;
    }, commit);
  };

  const RB = CUSTOM_ITEM_BOUNDS;
  const gravCtl = makeSliderField('Gravity', RB.rulesGravityScale.min, RB.rulesGravityScale.max, 0.05, (v) => `${v.toFixed(2)}×`, (v, c) =>
    mutateRules((r) => { r.gravityScale = v; }, c),
  );
  const speedCtl = makeSliderField('Gary Walk Speed', RB.rulesWalkSpeedScale.min, RB.rulesWalkSpeedScale.max, 0.05, (v) => `${v.toFixed(2)}×`, (v, c) =>
    mutateRules((r) => { r.walkSpeedScale = v; }, c),
  );
  const fMaxCtl = makeSliderField('Faith Capacity', RB.rulesFaithMaxScale.min, RB.rulesFaithMaxScale.max, 0.1, (v) => `${v.toFixed(1)}×`, (v, c) =>
    mutateRules((r) => { r.faithMaxScale = v; }, c),
  );
  const fRegCtl = makeSliderField('Faith Regen', RB.rulesFaithRegenScale.min, RB.rulesFaithRegenScale.max, 0.1, (v) => `${v.toFixed(1)}×`, (v, c) =>
    mutateRules((r) => { r.faithRegenScale = v; }, c),
  );
  const windCtl = makeSliderField(
    'Wind Bias',
    RB.rulesWindBias.min,
    RB.rulesWindBias.max,
    0.1,
    (v) => (v > 0 ? `+${v.toFixed(1)}` : v.toFixed(1)),
    (v, c) => mutateRules((r) => { r.windBias = v; }, c),
  );

  const ironRow = document.createElement('label');
  ironRow.className = 'ed-check-row';
  const ironCb = document.createElement('input');
  ironCb.type = 'checkbox';
  ironCb.className = 'ed-checkbox';
  ironCb.addEventListener('change', () => {
    mutateRules((r) => { r.ironGary = ironCb.checked; }, true);
  });
  const ironSpan = document.createElement('span');
  ironSpan.textContent = 'Iron Gary (1-Life)';
  ironRow.append(ironCb, ironSpan);

  loadSec.body.append(
    gustPill,
    slotsBar,
    powerHint,
    powerGrid,
    lockRow,
    allowedHeading,
    allowedHint,
    allowedRow,
    rulesHeading,
    gravCtl.row,
    speedCtl.row,
    fMaxCtl.row,
    fRegCtl.row,
    windCtl.row,
    ironRow,
  );
  wrap.appendChild(loadSec.details);

  // ── 6. HR INSPECTION ────────────────────────────────────────────────────
  const valSec = makeDetails('inspection', 'HR Inspection', true, host.sectionOpen);

  const valHead = document.createElement('div');
  valHead.className = 'ed-insp-val-head';
  const statsEl = document.createElement('span');
  statsEl.className = 'ed-stats-mini';
  valHead.appendChild(statsEl);

  const issuesList = document.createElement('div');
  issuesList.className = 'ed-issues-list';

  valSec.body.append(valHead, issuesList);
  wrap.appendChild(valSec.details);

  host.container.appendChild(wrap);

  const update = (nextDoc: CustomLevelDoc, nextIssues: readonly ValidationIssue[]) => {
    host.setLastState(nextDoc, nextIssues);
    const ext = nextDoc as ExtendedCustomDoc;

    if (document.activeElement !== nameInput) nameInput.value = nextDoc.name;
    if (document.activeElement !== authorInput) authorInput.value = nextDoc.author ?? '';
    if (document.activeElement !== briefInput) briefInput.value = ext.story?.brief ?? '';
    if (document.activeElement !== epiInput) epiInput.value = ext.story?.epilogue ?? '';
    if (document.activeElement !== quoteInput) quoteInput.value = ext.story?.garyQuote ?? '';

    if (nextDoc.verified) {
      certBadge.className = 'ed-cert-pill is-certified';
      certBadge.textContent =
        typeof nextDoc.clearTimeMs === 'number'
          ? `★ CERTIFIED ${formatClearTime(nextDoc.clearTimeMs)}`
          : '★ CERTIFIED';
    } else {
      certBadge.className = 'ed-cert-pill is-draft';
      certBadge.textContent = 'DRAFT';
    }

    const look = ext.look ?? {};
    const colors: CustomColorPalette = look.colors ?? {};
    for (const def of COLOR_SWATCH_DEFS) {
      const ctl = colorControls.get(def.key)!;
      const customHex = colors[def.key];
      ctl.cell.classList.toggle('is-custom', Boolean(customHex));
      ctl.clearBtn.hidden = !customHex;
      if (document.activeElement !== ctl.input) {
        ctl.input.value = customHex ?? def.fallback;
      }
    }
    if (document.activeElement !== baseThemeCtl.select) baseThemeCtl.select.value = nextDoc.theme;
    if (document.activeElement !== skyCtl.select) skyCtl.select.value = look.sky ?? '';
    if (document.activeElement !== palCtl.select) palCtl.select.value = look.palette ?? '';
    if (document.activeElement !== terrainStyleCtl.select) terrainStyleCtl.select.value = look.terrainStyle ?? '';
    if (document.activeElement !== skyFxCtl.select) skyFxCtl.select.value = look.skyFx ?? '';
    if (document.activeElement !== weatherCtl.select) weatherCtl.select.value = look.weather ?? '';
    if (document.activeElement !== backdropCtl.select) backdropCtl.select.value = look.backdrop ?? '';
    if (document.activeElement !== foliageStyleCtl.select) foliageStyleCtl.select.value = look.foliageStyle ?? '';
    if (document.activeElement !== musicCtl.select) musicCtl.select.value = look.music ?? '';
    if (document.activeElement !== snowyCtl.select) {
      snowyCtl.select.value = look.snowy === undefined ? '' : String(look.snowy);
    }
    if (document.activeElement !== wfKindCtl.select) wfKindCtl.select.value = look.waterfallKind ?? '';
    if (document.activeElement !== campCtl.select) campCtl.select.value = look.camp ?? '';
    if (document.activeElement !== crownCtl.select) crownCtl.select.value = look.summitCrown ?? '';
    if (document.activeElement !== specCtl.select) specCtl.select.value = look.summitSpectacle ?? '';
    const fogVal = look.fogDensity ?? 1;
    if (document.activeElement !== fogSlider.range) {
      fogSlider.range.value = String(fogVal);
      fogSlider.valEl.textContent = `${Math.round(fogVal * 100)}%`;
    }
    const fDensVal = look.foliageDensity ?? 1;
    if (document.activeElement !== foliageDensSlider.range) {
      foliageDensSlider.range.value = String(fDensVal);
      foliageDensSlider.valEl.textContent = `${Math.round(fDensVal * 100)}%`;
    }
    const hasTod = typeof look.fixedTimeOfDay === 'number' && Number.isFinite(look.fixedTimeOfDay);
    todCb.checked = hasTod;
    todSlider.row.hidden = !hasTod;
    if (hasTod && document.activeElement !== todSlider.range) {
      todSlider.range.value = String(look.fixedTimeOfDay);
      todSlider.valEl.textContent = `${Math.round((look.fixedTimeOfDay ?? 0.5) * 100)}%`;
    }
    const overrideCount = Object.keys(look).length;
    clearLookBtn.disabled = overrideCount === 0;
    lookSec.meta.textContent = overrideCount > 0 ? `${overrideCount} custom` : nextDoc.theme;

    const alpineX = ext.biomes?.alpineX ?? Math.round(nextDoc.summitX * 0.35);
    const ridgeX = ext.biomes?.ridgeX ?? Math.round(nextDoc.summitX * 0.7);
    if (document.activeElement !== alpineRow.input) alpineRow.input.value = String(Math.round(alpineX));
    if (document.activeElement !== ridgeRow.input) ridgeRow.input.value = String(Math.round(ridgeX));

    const mid = ext.midground ?? {};
    wfRow.cb.checked = mid.waterfallX !== undefined;
    wfRow.input.disabled = mid.waterfallX === undefined;
    wfRow.goBtn.disabled = mid.waterfallX === undefined;
    wfStyleCtl.row.hidden = mid.waterfallX === undefined;
    if (mid.waterfallX !== undefined && document.activeElement !== wfRow.input) {
      wfRow.input.value = String(Math.round(mid.waterfallX));
    } else if (mid.waterfallX === undefined) {
      wfRow.input.value = '';
    }
    wfStyleCtl.select.value = mid.waterfallStyle ?? 'cliff';

    towerRow.cb.checked = mid.towerX !== undefined;
    towerRow.input.disabled = mid.towerX === undefined;
    towerRow.goBtn.disabled = mid.towerX === undefined;
    if (mid.towerX !== undefined && document.activeElement !== towerRow.input) {
      towerRow.input.value = String(Math.round(mid.towerX));
    } else if (mid.towerX === undefined) {
      towerRow.input.value = '';
    }

    cabinRow.cb.checked = mid.cabinX !== undefined;
    cabinRow.input.disabled = mid.cabinX === undefined;
    cabinRow.goBtn.disabled = mid.cabinX === undefined;
    if (mid.cabinX !== undefined && document.activeElement !== cabinRow.input) {
      cabinRow.input.value = String(Math.round(mid.cabinX));
    } else if (mid.cabinX === undefined) {
      cabinRow.input.value = '';
    }

    cableCb.checked = mid.cableCar !== undefined;
    cableCoords.hidden = mid.cableCar === undefined;
    if (mid.cableCar) {
      if (document.activeElement !== cc1) cc1.value = String(Math.round(mid.cableCar.x1));
      if (document.activeElement !== cc2) cc2.value = String(Math.round(mid.cableCar.x2));
    }

    const openSpotSlot = host.getOpenSpotSlot();
    const rules = ext.rules ?? {};
    const activeLoadout = resolveAllowedLoadout(nextDoc.loadout, rules.allowedPowers);
    const spots = activeLoadout.filter((p): p is SpotPowerKind => p !== 'gust');
    const allowedSpots = allowedSpotsOf(nextDoc);
    const allowedSet = new Set<SpotPowerKind>(allowedSpots);
    const slotCount = Math.min(2, allowedSpots.length);
    const s1Label = spots[0] ? POWER_META_BY_KIND[spots[0]].label : '—';
    const s2Label = spots[1] ? POWER_META_BY_KIND[spots[1]].label : '—';
    const openSlot0 = openSpotSlot === 0 && slotCount >= 1;
    const openSlot1 = openSpotSlot === 1 && slotCount >= 2;
    slot1Chip.classList.toggle('is-empty', openSlot0 || slotCount < 1);
    slot1Chip.innerHTML = `<span class="ed-power-slot-tag">Slot 1</span><span>${slotCount < 1 ? '—' : openSlot0 ? 'Pick…' : s1Label}</span>`;
    slot2Chip.classList.toggle('is-empty', openSlot1 || slotCount < 2);
    slot2Chip.innerHTML = `<span class="ed-power-slot-tag">Slot 2</span><span>${slotCount < 2 ? '—' : openSlot1 ? 'Pick…' : s2Label}</span>`;

    for (const [kind, { btn, badge }] of powerBtns) {
      const banned = !allowedSet.has(kind);
      btn.disabled = banned;
      btn.title = banned
        ? 'Disabled in Allowed Powers'
        : `Equip or unequip ${POWER_META_BY_KIND[kind].label}`;
      const sIdx = spots.indexOf(kind);
      const active = !banned && sIdx !== -1 && openSpotSlot !== sIdx;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
      badge.hidden = !active;
      if (active) badge.textContent = `S${sIdx + 1}`;
    }
    for (const [kind, chip] of allowedChips) {
      const on = allowedSet.has(kind);
      chip.classList.toggle('is-active', on);
      chip.setAttribute('aria-pressed', String(on));
    }
    lockCb.checked = Boolean(nextDoc.lockedLoadout);

    const grav = rules.gravityScale ?? 1;
    const spd = rules.walkSpeedScale ?? 1;
    const fMax = rules.faithMaxScale ?? 1;
    const fReg = rules.faithRegenScale ?? 1;
    const wind = rules.windBias ?? 0;
    if (document.activeElement !== gravCtl.range) {
      gravCtl.range.value = String(grav);
      gravCtl.valEl.textContent = `${grav.toFixed(2)}×`;
    }
    if (document.activeElement !== speedCtl.range) {
      speedCtl.range.value = String(spd);
      speedCtl.valEl.textContent = `${spd.toFixed(2)}×`;
    }
    if (document.activeElement !== fMaxCtl.range) {
      fMaxCtl.range.value = String(fMax);
      fMaxCtl.valEl.textContent = `${fMax.toFixed(1)}×`;
    }
    if (document.activeElement !== fRegCtl.range) {
      fRegCtl.range.value = String(fReg);
      fRegCtl.valEl.textContent = `${fReg.toFixed(1)}×`;
    }
    if (document.activeElement !== windCtl.range) {
      windCtl.range.value = String(wind);
      windCtl.valEl.textContent = wind > 0 ? `+${wind.toFixed(1)}` : wind.toFixed(1);
    }
    ironCb.checked = Boolean(rules.ironGary);

    loadSec.meta.textContent = Object.keys(rules).length > 0 ? 'modded' : '';

    const errCount = nextIssues.filter((i) => i.severity === 'error').length;
    const warnCount = nextIssues.filter((i) => i.severity === 'warning').length;
    valSec.meta.textContent = errCount > 0 ? `${errCount} err` : warnCount > 0 ? `${warnCount} warn` : '✓ OK';
    statsEl.textContent = `${nextDoc.surface.length}/${CUSTOM_LIMITS.maxNodes} nodes · ${nextDoc.items.length}/${CUSTOM_LIMITS.maxItems} items`;

    issuesList.textContent = '';
    if (nextIssues.length === 0) {
      const ok = document.createElement('div');
      ok.className = 'ed-issue-ok';
      ok.textContent = '✓ All checks passed — ready to test & certify!';
      issuesList.appendChild(ok);
    } else {
      for (const issue of nextIssues) {
        const isClickable = typeof issue.x === 'number' && Number.isFinite(issue.x);
        const itemEl = document.createElement(isClickable ? 'button' : 'div');
        if (itemEl instanceof HTMLButtonElement) {
          itemEl.type = 'button';
          const jumpX = issue.x as number;
          itemEl.addEventListener('click', () => host.cb.onFocusX(jumpX));
        }
        itemEl.className = `ed-issue-row is-${issue.severity}${isClickable ? ' is-clickable' : ''}`;

        const dot = document.createElement('span');
        dot.className = 'ed-issue-dot';
        dot.textContent = issue.severity === 'error' ? '!' : '▲';

        const msg = document.createElement('span');
        msg.className = 'ed-issue-msg';
        msg.textContent = issue.message;

        itemEl.append(dot, msg);
        if (isClickable) {
          const jump = document.createElement('span');
          jump.className = 'ed-issue-jump';
          jump.textContent = 'Jump →';
          itemEl.appendChild(jump);
        }
        issuesList.appendChild(itemEl);
      }
    }
  };

  update(doc, issues);
  return { signature, update };
}
