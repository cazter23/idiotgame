import type { CustomItemKind } from '../sim/custom-level';
import { safeLocalStorage } from './utils';

export const ORIENTATION_STORAGE_KEY = 'kga:editor-orientation:v1';

export type OrientationStatus = 'new' | 'done' | 'skipped';

export type OrientationStepId =
  | 'navigate'
  | 'sculpt'
  | 'bear'
  | 'pit'
  | 'powers'
  | 'playtest'
  | 'save';

export type OrientationSignal =
  | { type: 'camera' }
  | { type: 'terrain' }
  | { type: 'powers' }
  | { type: 'playtest' }
  | { type: 'save' }
  | { type: 'place'; kind: CustomItemKind };

export interface OrientationStep {
  id: OrientationStepId;
  title: string;
  /** Short Heaven HR memo line shown above the instruction. */
  memo: string;
  instruction: string;
  tip: string;
}

export const ORIENTATION_STEPS: readonly OrientationStep[] = [
  {
    id: 'navigate',
    title: 'Look Around the Mountain',
    memo: 'HEAVEN HR · ORIENTATION 1/7',
    instruction:
      'Drag the mountain to pan, or scroll to zoom in and out. You can also use the Profile scrubber or press the left and right arrow keys.',
    tip: 'On touch screens: pinch to zoom and use two fingers to pan.',
  },
  {
    id: 'sculpt',
    title: 'Sculpt the Trail',
    memo: 'HEAVEN HR · ORIENTATION 2/7',
    instruction:
      'Pick the Sculpt tool (T), then drag a terrain node up or down. Click any slope segment to add a new node.',
    tip: 'Gentle slopes keep Gary and your hazards happy. Red hatch marks are restricted clearance zones.',
  },
  {
    id: 'bear',
    title: 'Place a Bear',
    memo: 'HEAVEN HR · ORIENTATION 3/7',
    instruction:
      'Find Grizzly Bear in the Objects palette, then click the mountain to place it. Keep hazards clear of Base Camp and the Summit.',
    tip: 'You can also drag an object card straight onto the mountain from the palette.',
  },
  {
    id: 'pit',
    title: 'Dig a Pit',
    memo: 'HEAVEN HR · ORIENTATION 4/7',
    instruction:
      'Pick a pit from the Objects palette — Fish Pond, Spike Chasm, Molten Lava Pit, or Quicksand Pit — and place it on the trail.',
    tip: 'Pits carve into the ground. Leave a little room between two pits.',
  },
  {
    id: 'powers',
    title: 'Choose Gary’s Powers',
    memo: 'HEAVEN HR · ORIENTATION 5/7',
    instruction:
      'Open the Loadout & Rules section in the Inspector and add or swap a power in Slot 1 or Slot 2.',
    tip: 'Gust is always equipped. The other two slots shape how you can rescue Gary.',
  },
  {
    id: 'playtest',
    title: 'Give It a Test Run',
    memo: 'HEAVEN HR · ORIENTATION 6/7',
    instruction:
      'Press ▶ Test (or Ctrl+Enter) to try your mountain live. Press Ctrl+Enter again to come back to editing.',
    tip: 'Playtesting never costs you anything — experiment freely.',
  },
  {
    id: 'save',
    title: 'File Your Paperwork',
    memo: 'HEAVEN HR · ORIENTATION 7/7',
    instruction:
      'Click Save (or press Ctrl+S) to store this mountain in My Blueprints. You can also export a portable .kga.json copy anytime.',
    tip: 'Autosave keeps a rolling draft, but Save gives your mountain a permanent blueprint slot.',
  },
];

const PIT_KINDS = new Set<CustomItemKind>(['pond', 'chasm', 'lavaPit', 'quicksand']);

export function orientationStepAcceptSignal(
  step: Pick<OrientationStep, 'id'>,
  signal: OrientationSignal,
): boolean {
  switch (step.id) {
    case 'navigate':
      return signal.type === 'camera';
    case 'sculpt':
      return signal.type === 'terrain';
    case 'bear':
      return signal.type === 'place' && signal.kind === 'bear';
    case 'pit':
      return signal.type === 'place' && PIT_KINDS.has(signal.kind);
    case 'powers':
      return signal.type === 'powers';
    case 'playtest':
      return signal.type === 'playtest';
    case 'save':
      return signal.type === 'save';
  }
}

export function readOrientationStatus(storage?: Storage | null): OrientationStatus {
  const store = storage === undefined ? safeLocalStorage() : storage;
  if (!store) return 'new';
  try {
    const raw = store.getItem(ORIENTATION_STORAGE_KEY);
    if (raw === 'done' || raw === 'skipped') return raw;
  } catch {
    // Ignore storage failures — treat as a fresh browser.
  }
  return 'new';
}

export function writeOrientationStatus(status: Exclude<OrientationStatus, 'new'>, storage?: Storage | null): boolean {
  const store = storage === undefined ? safeLocalStorage() : storage;
  if (!store) return false;
  try {
    store.setItem(ORIENTATION_STORAGE_KEY, status);
    return true;
  } catch {
    return false;
  }
}
