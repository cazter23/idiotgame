import { isTypingTarget } from './snapshot';

export interface DebugHotkeyHandlers {
  isKeybindCapturing: () => boolean;
  canDrawOverlay?: () => boolean;
  isFrozen: () => boolean;
  toggleDrawer: () => void;
  toggleOverlay: () => void;
  toggleFreeze: () => void;
  stepTick: () => void;
  warpBookmark: (dir: -1 | 1) => void;
  adjustTimeScale: (dir: -1 | 1) => void;
  toggleInvincible: () => void;
  toggleInfiniteFaith: () => void;
  toggleIgnoreLures: () => void;
  cycleZeal: () => void;
  spawnBoulder: () => void;
  electrifyPillar: () => void;
  dropFeather: () => void;
  triggerMiracle: () => void;
  killSelected: () => void;
  instantWin: () => void;
}

export function handleDebugKeyDown(event: KeyboardEvent, h: DebugHotkeyHandlers): void {
  if (event.defaultPrevented || event.repeat) return;
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (h.isKeybindCapturing()) return;
  if (isTypingTarget(event.target)) return;

  const key = event.key ?? '';
  const lower = key.length === 1 ? key.toLowerCase() : key;
  const code = event.code ?? '';

  if (key === 'F2' || code === 'F2' || key === '`' || code === 'Backquote') {
    event.preventDefault();
    h.toggleDrawer();
    return;
  }
  if (lower === 'v') {
    event.preventDefault();
    h.toggleOverlay();
    return;
  }
  if (h.canDrawOverlay && !h.canDrawOverlay()) return;
  if (code === 'Backslash' || key === '\\' || key === '|') {
    event.preventDefault();
    if (event.shiftKey || key === '|') h.stepTick();
    else h.toggleFreeze();
    return;
  }

  const action = (() => {
    switch (lower) {
      case '[':
        return () => h.warpBookmark(-1);
      case ']':
        return () => h.warpBookmark(1);
      case '-':
        return () => h.adjustTimeScale(-1);
      case '=':
      case '+':
        return () => h.adjustTimeScale(1);
      case '.':
        return h.isFrozen() ? () => h.stepTick() : undefined;
      case 'g':
        return () => h.toggleInvincible();
      case 'i':
        return () => h.toggleInfiniteFaith();
      case 'h':
        return () => h.toggleIgnoreLures();
      case 'z':
        return () => h.cycleZeal();
      case 'b':
        return () => h.spawnBoulder();
      case 'e':
        return () => h.electrifyPillar();
      case 'l':
        return () => h.dropFeather();
      case 't':
        return () => h.triggerMiracle();
      case 'k':
        return () => h.killSelected();
      case '0':
        return () => h.instantWin();
      default:
        return undefined;
    }
  })();
  if (!action) return;
  event.preventDefault();
  action();
}
