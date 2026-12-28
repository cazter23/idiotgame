import { getTriggerPadTargets, type CustomItem } from '../sim/custom-level';

export type TriggerPadItem = Extract<CustomItem, { kind: 'triggerPad' }>;

export const MAX_TRIGGER_PAD_TARGETS = 12;

/**
 * Write a canonical target list onto a triggerPad:
 * - 0 targets: clear both fields
 * - 1 target: legacy single `targetId` only (keeps KGA1/KGA2 single-target codes clean)
 * - 2+ targets: `targetIds` array plus `targetId = targetIds[0]`
 */
export function writeTriggerPadTargets(pad: TriggerPadItem, ids: readonly string[]): void {
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const raw of ids) {
    if (typeof raw !== 'string') continue;
    const id = raw.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    unique.push(id);
    if (unique.length >= MAX_TRIGGER_PAD_TARGETS) break;
  }
  if (unique.length === 0) {
    delete pad.targetId;
    delete pad.targetIds;
    return;
  }
  pad.targetId = unique[0];
  if (unique.length > 1) pad.targetIds = unique;
  else delete pad.targetIds;
}

export function toggleTriggerPadTarget(
  pad: TriggerPadItem,
  targetId: string,
): 'linked' | 'unlinked' | 'full' | 'same' {
  if (targetId === pad.id) return 'same';
  const current = getTriggerPadTargets(pad);
  if (current.includes(targetId)) {
    writeTriggerPadTargets(
      pad,
      current.filter((id) => id !== targetId),
    );
    return 'unlinked';
  }
  if (current.length >= MAX_TRIGGER_PAD_TARGETS) return 'full';
  writeTriggerPadTargets(pad, [...current, targetId]);
  return 'linked';
}
