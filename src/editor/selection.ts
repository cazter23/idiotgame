import type { CustomItem, CustomLevelDoc } from '../sim/custom-level';

export type EditorSelection =
  | { kind: 'none' }
  | { kind: 'node'; index: number }
  | { kind: 'nodes'; indices: number[] }
  | { kind: 'item'; id: string }
  | { kind: 'items'; ids: string[] }
  | { kind: 'summit' };

export function getSelectedItemIds(sel: EditorSelection): string[] {
  if (sel.kind === 'item') return [sel.id];
  if (sel.kind === 'items') return [...sel.ids];
  return [];
}

export function getSelectedNodeIndices(sel: EditorSelection): number[] {
  if (sel.kind === 'node') return [sel.index];
  if (sel.kind === 'nodes') return [...sel.indices];
  return [];
}

export function makeItemSelection(ids: readonly string[]): EditorSelection {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return { kind: 'none' };
  if (unique.length === 1) return { kind: 'item', id: unique[0] };
  return { kind: 'items', ids: unique };
}

export function makeNodeSelection(indices: readonly number[]): EditorSelection {
  const unique = [...new Set(indices)].sort((a, b) => a - b);
  if (unique.length === 0) return { kind: 'none' };
  if (unique.length === 1) return { kind: 'node', index: unique[0] };
  return { kind: 'nodes', indices: unique };
}

export function getSelectedItems(doc: CustomLevelDoc, sel: EditorSelection): CustomItem[] {
  const ids = new Set(getSelectedItemIds(sel));
  if (ids.size === 0) return [];
  return doc.items.filter((item) => ids.has(item.id));
}

export function isItemSelected(sel: EditorSelection, id: string): boolean {
  return sel.kind === 'item' ? sel.id === id : sel.kind === 'items' ? sel.ids.includes(id) : false;
}

export function isNodeSelected(sel: EditorSelection, index: number): boolean {
  return sel.kind === 'node' ? sel.index === index : sel.kind === 'nodes' ? sel.indices.includes(index) : false;
}

export function selectionCount(sel: EditorSelection, doc?: CustomLevelDoc): number {
  if (sel.kind === 'item') return doc && !doc.items.some((it) => it.id === sel.id) ? 0 : 1;
  if (sel.kind === 'items') {
    if (!doc) return sel.ids.length;
    const ids = new Set(sel.ids);
    return doc.items.filter((it) => ids.has(it.id)).length;
  }
  if (sel.kind === 'node') return 1;
  if (sel.kind === 'nodes') return sel.indices.length;
  if (sel.kind === 'summit') return 1;
  return 0;
}
