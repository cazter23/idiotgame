import { MIX } from './config';
import './controls.css';

const STORAGE_KEY = 'keep-gary-alive:audio';

interface Settings {
  volume: number;
  muted: boolean;
}

function readSettings(): Settings {
  try {
    const saved: Partial<Settings> | null = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    const volume = saved?.volume;
    return {
      volume: typeof volume === 'number' && Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : MIX.defaultVolume,
      muted: saved?.muted === true,
    };
  } catch {
    return { volume: MIX.defaultVolume, muted: false };
  }
}

export function addAudioControls(container: HTMLElement, onVolume: (gain: number) => void) {
  const settings = readSettings();
  const controls = document.createElement('div');
  controls.className = 'audio-controls';
  const mute = document.createElement('button');
  mute.type = 'button';
  const touch = matchMedia('(pointer: coarse)').matches;
  mute.textContent = touch ? 'Mute' : 'Mute (M)';
  if (!touch) mute.setAttribute('aria-keyshortcuts', 'M');
  const volume = document.createElement('input');
  volume.type = 'range';
  volume.setAttribute('aria-label', 'Game volume');
  volume.min = '0';
  volume.max = '100';
  volume.value = String(Math.round(settings.volume * 100));
  controls.append(mute, volume);
  container.appendChild(controls);

  function refresh() {
    mute.setAttribute('aria-pressed', String(settings.muted));
    onVolume(settings.muted ? 0 : settings.volume);
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Audio controls still work for this session when storage is unavailable.
    }
    refresh();
  }

  function toggleMute() {
    settings.muted = !settings.muted;
    save();
  }

  mute.addEventListener('click', toggleMute);
  volume.addEventListener('input', () => {
    settings.volume = volume.valueAsNumber / 100;
    save();
  });
  // Space activates the focused mute button without also dropping a boulder.
  controls.addEventListener('keydown', (event) => {
    if (event.key === ' ') event.stopPropagation();
  });
  window.addEventListener('keydown', (event) => {
    if (event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return;
    const target = event.target;
    if (target instanceof HTMLElement && (target.isContentEditable || target.matches('input:not([type=range]), textarea'))) return;
    if (event.key.toLowerCase() === 'm') toggleMute();
  });
  refresh();
}
