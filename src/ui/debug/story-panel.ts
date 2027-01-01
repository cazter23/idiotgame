import type { StoryDirector } from '../../cinematics/director';
import type { CinematicDefinition, CinematicFrameState } from '../../cinematics/types';
import { GARY_SKINS, type GarySkinId } from '../../sim/citations';
import type { CeremonyPreviewPreset } from '../promotion-ceremony';
import { button, el, iconButton, syncActive } from './dom-helpers';

export interface StoryPreviewFn {
  (opts: {
    filmId: string;
    skinOverride: GarySkinId | null;
    reducedMotion: boolean;
    startScene?: number;
  }): Promise<boolean> | boolean;
}

export function buildStorySection(
  parent: HTMLElement,
  drawer: HTMLElement,
  director: StoryDirector,
  previewStory: StoryPreviewFn,
  isReducedMotion: () => boolean,
  onStatus: (text: string) => void,
): () => void {
  const films = director.registry.listMeta();
  const storySec = el('div', 'debug-card', parent);
  el('div', 'debug-subhead', storySec).textContent = 'Story Preview';
  const filmRow = el('div', 'debug-row', storySec);
  el('span', 'debug-label', filmRow).textContent = 'Cinematic';
  const filmSelect = el('select', 'debug-select', filmRow);
  filmSelect.dataset.storySelect = 'true';
  filmSelect.setAttribute('aria-label', 'Select cinematic to preview');
  for (const meta of films) {
    const opt = el('option', '', filmSelect);
    opt.value = meta.id;
    opt.textContent = `${meta.id} · ${meta.title}`;
  }

  const skinRow = el('div', 'debug-row', storySec);
  el('span', 'debug-label', skinRow).textContent = 'Outfit';
  const skinSelect = el('select', 'debug-select', skinRow);
  skinSelect.dataset.storySkin = 'true';
  skinSelect.setAttribute('aria-label', 'Override Gary skin for preview');
  const defaultOpt = el('option', '', skinSelect);
  defaultOpt.value = '';
  defaultOpt.textContent = 'Default (Equipped)';
  for (const skin of GARY_SKINS) {
    const opt = el('option', '', skinSelect);
    opt.value = skin.id;
    opt.textContent = skin.name;
  }

  const actionRow = el('div', 'debug-pills debug-util-row', storySec);
  const launchBtn = iconButton(actionRow, 'debug-btn', 'camera', 'Preview');
  launchBtn.dataset.storyLaunch = 'true';
  const exitBtn = iconButton(actionRow, 'debug-btn debug-btn-danger', 'trash', 'Exit');
  exitBtn.dataset.storyExit = 'true';
  exitBtn.disabled = true;

  const readout = el('div', 'debug-status debug-story-readout', storySec);
  readout.textContent = 'Idle · Select a cinematic';

  const scrubber = el('input', 'debug-story-scrubber', storySec);
  scrubber.type = 'range';
  scrubber.min = '0';
  scrubber.max = String(films[0]?.duration ?? 1);
  scrubber.step = '0.05';
  scrubber.value = '0';
  scrubber.disabled = true;
  scrubber.setAttribute('aria-label', 'Cinematic timeline scrubber');

  const transportRow = el('div', 'debug-pills debug-util-row', storySec);
  const pauseBtn = button(transportRow, 'debug-mini', 'Pause', 'Pause / resume cinematic');
  pauseBtn.dataset.storyPause = 'true';
  pauseBtn.disabled = true;
  const restartBtn = button(transportRow, 'debug-mini', 'Restart', 'Restart from 0.0s');
  restartBtn.dataset.storyRestart = 'true';
  restartBtn.disabled = true;
  const stepBackBtn = button(transportRow, 'debug-mini', '-1f', 'Step back 1 frame (60 Hz)');
  stepBackBtn.dataset.storyStepBack = 'true';
  stepBackBtn.disabled = true;
  const stepFwdBtn = button(transportRow, 'debug-mini', '+1f', 'Step forward 1 frame (60 Hz)');
  stepFwdBtn.dataset.storyStepFwd = 'true';
  stepFwdBtn.disabled = true;

  const speedRow = el('div', 'debug-seg debug-story-speeds', storySec);
  const speedBtns: HTMLButtonElement[] = [];
  for (const rate of [0.25, 0.5, 1, 2] as const) {
    const btn = button(speedRow, 'debug-seg-btn', `${rate}×`);
    btn.dataset.storySpeed = String(rate);
    if (rate === 1) syncActive(btn, true);
    btn.addEventListener('click', () => {
      director.player.setSpeed(rate);
      for (const other of speedBtns) syncActive(other, Number(other.dataset.storySpeed) === rate);
    });
    speedBtns.push(btn);
  }

  const chapterList = el('div', 'debug-bookmarks debug-story-chapters', storySec);
  let chapterBtns: HTMLButtonElement[] = [];
  let builtChaptersFor = '';

  const populateChapters = (def: CinematicDefinition) => {
    chapterList.replaceChildren();
    chapterBtns = [];
    scrubber.max = String(def.duration);
    def.chapters.forEach((ch, idx) => {
      const b = button(chapterList, 'debug-bookmark', `${idx + 1}. ${ch.name}`, `Jump to ${ch.start}s`);
      b.dataset.storyChapter = String(idx);
      b.addEventListener('click', () => {
        if (director.isFilmOpen && director.currentFilmId === def.id) {
          director.player.goToScene(idx);
        } else {
          void launch(idx);
        }
      });
      chapterBtns.push(b);
    });
  };

  const rebuildChapterBtns = (filmId: string) => {
    if (builtChaptersFor === filmId) return;
    builtChaptersFor = filmId;
    chapterList.replaceChildren();
    chapterBtns = [];
    const def = director.registry.get(filmId);
    if (def) {
      populateChapters(def);
      return;
    }
    const meta = director.registry.getMeta(filmId);
    if (meta) scrubber.max = String(meta.duration);
    void director.registry
      .resolve(filmId)
      .then((loaded) => {
        if (loaded && builtChaptersFor === filmId) populateChapters(loaded);
      })
      .catch(() => {
        if (builtChaptersFor === filmId) builtChaptersFor = '';
      });
  };

  const launch = (startScene = 0) => {
    const filmId = filmSelect.value;
    if (!filmId) return;
    const skinOverride = (skinSelect.value || null) as GarySkinId | null;
    onStatus(`Previewing cinematic: ${filmId}`);
    return previewStory({
      filmId,
      skinOverride,
      reducedMotion: isReducedMotion(),
      startScene,
    });
  };

  launchBtn.addEventListener('click', () => {
    void launch(0);
  });
  exitBtn.addEventListener('click', () => {
    director.cancelAll();
    onStatus('Exited story preview');
  });
  pauseBtn.addEventListener('click', () => {
    director.player.togglePause();
  });
  restartBtn.addEventListener('click', () => {
    director.player.seekTime(0);
  });
  stepBackBtn.addEventListener('click', () => {
    director.player.pause();
    director.player.stepFrames(-1);
  });
  stepFwdBtn.addEventListener('click', () => {
    director.player.pause();
    director.player.stepFrames(1);
  });
  scrubber.addEventListener('input', () => {
    if (!director.isFilmOpen) return;
    director.player.seekTime(Number(scrubber.value));
  });
  filmSelect.addEventListener('change', () => rebuildChapterBtns(filmSelect.value));

  const syncStory = (state: CinematicFrameState | null) => {
    const active = Boolean(state && director.isFilmOpen);
    drawer.classList.toggle('is-story-preview', active);
    exitBtn.disabled = !active;
    scrubber.disabled = !active;
    pauseBtn.disabled = !active;
    restartBtn.disabled = !active;
    stepBackBtn.disabled = !active;
    stepFwdBtn.disabled = !active;
    if (!active || !state) {
      readout.textContent = 'Idle · Select a cinematic';
      pauseBtn.textContent = 'Pause';
      chapterBtns.forEach((b) => b.classList.remove('is-here'));
      return;
    }
    if (director.currentFilmId && filmSelect.value !== director.currentFilmId) {
      filmSelect.value = director.currentFilmId;
      rebuildChapterBtns(director.currentFilmId);
    }
    scrubber.max = String(state.duration);
    scrubber.value = state.time.toFixed(2);
    pauseBtn.textContent = state.paused ? 'Resume' : 'Pause';
    readout.textContent =
      `${state.time.toFixed(1)}s / ${state.duration.toFixed(1)}s · Ch ${state.chapter + 1}/${chapterBtns.length || 1} (${state.chapterDef.name})` +
      (state.paused ? ' · PAUSED' : '');
    chapterBtns.forEach((b, i) => b.classList.toggle('is-here', i === state.chapter));
  };

  if (films[0]) rebuildChapterBtns(films[0].id);
  const unsub = director.subscribeState(syncStory);
  syncStory(director.player.frameState);
  return () => {
    unsub();
    drawer.classList.remove('is-story-preview');
  };
}

export function buildPromotionSection(
  parent: HTMLElement,
  previewPromotion: (preset: CeremonyPreviewPreset, reducedMotion: boolean) => void,
  isReducedMotion: () => boolean,
  onStatus: (text: string) => void,
): void {
  const promoCard = el('div', 'debug-card', parent);
  el('div', 'debug-subhead', promoCard).textContent = 'Promotion Ceremony';
  const promoBtns = el('div', 'debug-pills debug-util-row', promoCard);
  const presets: ReadonlyArray<[CeremonyPreviewPreset, string]> = [
    ['blunder', 'Blunder (only)'],
    ['wipeout', 'Wipeout + Nimbus'],
    ['sizzle', 'Sizzle + Tether'],
    ['mirage', 'Mirage + Chrono'],
    ['audacity', 'Mt. Audacity Finale'],
    ['multi', 'Multi-Promotion'],
  ];
  for (const [preset, label] of presets) {
    const btn = iconButton(promoBtns, 'debug-btn', 'sparkles', label);
    btn.dataset.previewPromotion = preset;
    btn.addEventListener('click', () => {
      previewPromotion(preset, isReducedMotion());
      onStatus(`Previewing promotion: ${label}`);
    });
  }
}
