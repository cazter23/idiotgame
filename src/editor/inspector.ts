import {
  CUSTOM_LIMITS,
  getTriggerPadTargets,
  type CustomItem,
  type CustomLevelDoc,
  type ValidationIssue,
} from '../sim/custom-level';
import { getCatalogEntry, type FieldDef } from './catalog';
import { writeTriggerPadTargets } from './trigger-links';
import {
  DEFAULT_TRIGGER_TARGET_KINDS,
  GOLD_INK,
  describeCourseLength,
  describeFieldHint,
  formatClearTime,
  makeDetails,
  readItemProp,
  shouldShowField,
  writeItemProp,
  type ConditionalFieldDef,
  type InspectorCallbacks,
  type MountedUpdater,
} from './inspector-controls';
import { mountCourseSettingsPanel } from './inspector-world';
import { objectArtSvg } from './object-art';
import type { AlignMode } from './operations';
import { getSelectedItemIds, getSelectedNodeIndices, type EditorSelection } from './selection';
import type { TerrainGenOptions } from './types';
import { SURFACE_Y_MAX, SURFACE_Y_MIN, clamp, isEditableElement } from './utils';

export { formatClearTime, type InspectorCallbacks };

export class EditorInspector {
  private mounted: MountedUpdater | null = null;
  private readonly sectionOpen = new Map<string, boolean>([
    ['identity', true],
    ['identity-story', false],
    ['look', true],
    ['look-fine-tune', false],
    ['biomes', false],
    ['terrain', false],
    ['loadout', true],
    ['inspection', true],
    ['item-placement', true],
    ['item-properties', true],
  ]);
  private openSpotSlot: 0 | 1 | null = null;
  private readonly genState: TerrainGenOptions = {
    length: 4800,
    steepness: 0.25,
    roughness: 0.4,
    peaks: 2,
    seed: 1337,
  };
  private readonly handleKeyDown: (e: KeyboardEvent) => void;
  private readonly handleKeyUp: (e: KeyboardEvent) => void;

  constructor(
    private readonly host: HTMLElement,
    private readonly cb: InspectorCallbacks,
  ) {
    this.handleKeyDown = (e: KeyboardEvent) => {
      if (isEditableElement(e.target)) {
        if (e.key === 'Escape' && e.target instanceof HTMLElement) {
          e.target.blur();
        }
        e.stopPropagation();
      }
    };
    this.handleKeyUp = (e: KeyboardEvent) => {
      if (isEditableElement(e.target)) {
        e.stopPropagation();
      }
    };
    this.host.addEventListener('keydown', this.handleKeyDown);
    this.host.addEventListener('keyup', this.handleKeyUp);
  }

  render(
    doc: CustomLevelDoc,
    selection: EditorSelection,
    issues: readonly ValidationIssue[],
  ): void {
    const resolved = this.resolveSelection(doc, selection);
    const sig = this.signatureFor(resolved, doc);
    if (this.mounted && this.mounted.signature === sig) {
      this.mounted.update(doc, issues);
      return;
    }

    this.host.textContent = '';
    if (resolved.kind === 'item') {
      const item = doc.items.find((it) => it.id === resolved.id);
      if (item) {
        this.mounted = this.mountItem(sig, doc, item, issues);
        return;
      }
    } else if (resolved.kind === 'items') {
      const ids = getSelectedItemIds(resolved).filter((id) => doc.items.some((it) => it.id === id));
      if (ids.length > 0) {
        this.mounted = this.mountMultiItems(sig, doc, ids, issues);
        return;
      }
    } else if (resolved.kind === 'node') {
      this.mounted = this.mountNode(sig, doc, resolved.index);
      return;
    } else if (resolved.kind === 'nodes') {
      const indices = getSelectedNodeIndices(resolved).filter((i) => i >= 0 && i < doc.surface.length);
      if (indices.length > 0) {
        this.mounted = this.mountMultiNodes(sig, doc, indices);
        return;
      }
    } else if (resolved.kind === 'summit') {
      this.mounted = this.mountSummit(sig, doc);
      return;
    }

    this.mounted = this.mountCourseSettings(sig, doc, issues);
  }

  /** Open a collapsible section by id (including any enclosing parent drawer). */
  openSection(id: string): void {
    this.sectionOpen.set(id, true);
    const details = this.host.querySelector<HTMLDetailsElement>(`details[data-section="${id}"]`);
    if (details) {
      details.open = true;
      let parent = details.parentElement?.closest('details') as HTMLDetailsElement | null;
      while (parent) {
        parent.open = true;
        if (parent.dataset.section) this.sectionOpen.set(parent.dataset.section, true);
        parent = parent.parentElement?.closest('details') as HTMLDetailsElement | null;
      }
    }
  }

  destroy(): void {
    this.host.removeEventListener('keydown', this.handleKeyDown);
    this.host.removeEventListener('keyup', this.handleKeyUp);
    this.host.textContent = '';
    this.mounted = null;
  }

  private resolveSelection(doc: CustomLevelDoc, sel: EditorSelection): EditorSelection {
    if (sel.kind === 'item') {
      return doc.items.some((it) => it.id === sel.id) ? sel : { kind: 'none' };
    }
    if (sel.kind === 'items') {
      const ids = sel.ids.filter((id) => doc.items.some((it) => it.id === id));
      if (ids.length === 0) return { kind: 'none' };
      if (ids.length === 1) return { kind: 'item', id: ids[0] };
      return { kind: 'items', ids };
    }
    if (sel.kind === 'node') {
      return sel.index >= 0 && sel.index < doc.surface.length ? sel : { kind: 'none' };
    }
    if (sel.kind === 'nodes') {
      const indices = sel.indices.filter((i) => i >= 0 && i < doc.surface.length);
      if (indices.length === 0) return { kind: 'none' };
      if (indices.length === 1) return { kind: 'node', index: indices[0] };
      return { kind: 'nodes', indices };
    }
    return sel;
  }

  private signatureFor(sel: EditorSelection, doc: CustomLevelDoc): string {
    if (sel.kind === 'item') {
      const item = doc.items.find((it) => it.id === sel.id);
      return item ? `item:${item.id}:${item.kind}` : 'none';
    }
    if (sel.kind === 'items') {
      const kinds = [...new Set(sel.ids.map((id) => doc.items.find((it) => it.id === id)?.kind ?? ''))].join(',');
      return `items:${sel.ids.join(',')}:${kinds}`;
    }
    if (sel.kind === 'node') {
      return `node:${sel.index}`;
    }
    if (sel.kind === 'nodes') {
      return `nodes:${sel.indices.join(',')}`;
    }
    return sel.kind;
  }

  private mountItem(
    signature: string,
    doc: CustomLevelDoc,
    item: CustomItem,
    issues: readonly ValidationIssue[],
  ): MountedUpdater {
    const entry = getCatalogEntry(item.kind);
    const itemId = item.id;

    const wrap = document.createElement('div');
    wrap.className = 'ed-insp-wrap';

    // Header
    const header = document.createElement('div');
    header.className = 'ed-insp-header';

    const thumb = document.createElement('span');
    thumb.className = 'ed-insp-thumb';
    thumb.style.setProperty('--ed-thumb-accent', entry.color);
    thumb.innerHTML = objectArtSvg(item.kind);

    const titleWrap = document.createElement('div');
    titleWrap.className = 'ed-insp-title-wrap';

    const title = document.createElement('h3');
    title.className = 'ed-insp-title';
    title.textContent = entry.label;

    const blurb = document.createElement('p');
    blurb.className = 'ed-insp-blurb';
    blurb.textContent = entry.blurb;

    titleWrap.append(title, blurb);
    header.append(thumb, titleWrap);
    wrap.appendChild(header);

    // Position X row (collapsible placement section)
    const placeSec = makeDetails('item-placement', 'Position & Placement', true, this.sectionOpen);

    const posSection = document.createElement('div');
    posSection.className = 'ed-insp-field-card';

    const posLabelRow = document.createElement('div');
    posLabelRow.className = 'ed-insp-row-head';

    const posLabel = document.createElement('label');
    posLabel.className = 'ed-insp-label';
    posLabel.textContent = 'Distance along trail (X)';

    const focusBtn = document.createElement('button');
    focusBtn.type = 'button';
    focusBtn.className = 'ed-mini-btn';
    focusBtn.textContent = 'Focus';
    focusBtn.title = 'Focus camera on this item (F)';
    focusBtn.addEventListener('click', () => {
      const curX = Number(xInput.value);
      if (Number.isFinite(curX)) this.cb.onFocusX(curX);
    });

    posLabelRow.append(posLabel, focusBtn);

    const xInput = document.createElement('input');
    xInput.type = 'number';
    xInput.className = 'ed-input';
    xInput.step = '10';
    xInput.min = '0';
    xInput.max = String(doc.summitX);
    xInput.value = String(Math.round(item.x));
    xInput.addEventListener('change', () => {
      const raw = Number(xInput.value);
      if (!Number.isFinite(raw)) return;
      this.cb.onMutate((d) => {
        const target = d.items.find((it) => it.id === itemId);
        if (!target || target.locked) return;
        target.x = Math.round(clamp(raw, 0, d.summitX));
      }, true);
    });

    const posHint = document.createElement('p');
    posHint.className = 'ed-insp-hint';
    posHint.textContent = `0 px is Base Camp and ${Math.round(doc.summitX).toLocaleString()} px is the Summit. Keep hazards out of the red hatched clearance zones.`;

    posSection.append(posLabelRow, xInput, posHint);
    placeSec.body.appendChild(posSection);
    wrap.appendChild(placeSec.details);

    // Dynamic catalog fields
    const fieldUpdaters: Array<(cur: CustomItem, nextDoc: CustomLevelDoc) => void> = [];
    const fields = entry.fields as readonly ConditionalFieldDef[];
    if (fields.length > 0 || (item.kind as string) === 'triggerPad') {
      const propsSec = makeDetails('item-properties', 'Properties & Tuning', true, this.sectionOpen);
      const fieldsSection = document.createElement('div');
      fieldsSection.className = 'ed-insp-field-card';

      for (const field of fields) {
        const { el, sync } = this.buildFieldControl(itemId, field, item, doc);
        fieldsSection.appendChild(el);
        fieldUpdaters.push((cur, nextDoc) => {
          el.hidden = !shouldShowField(field, cur);
          sync(cur, nextDoc);
        });
      }

      if (item.kind === 'triggerPad') {
        const { el, sync } = this.buildTriggerPadTargetsControl(itemId, item, doc);
        fieldsSection.appendChild(el);
        fieldUpdaters.push(sync);
      }

      propsSec.body.appendChild(fieldsSection);
      wrap.appendChild(propsSec.details);
    }

    // Inline issues for this item
    const itemIssuesBox = document.createElement('div');
    itemIssuesBox.className = 'ed-insp-item-issues';
    wrap.appendChild(itemIssuesBox);

    // Actions row
    const actions = document.createElement('div');
    actions.className = 'ed-insp-actions';

    let currentLocked = Boolean(item.locked);
    const lockBtn = document.createElement('button');
    lockBtn.type = 'button';
    lockBtn.className = 'ed-btn ed-btn-secondary';
    lockBtn.textContent = currentLocked ? 'Unlock' : 'Lock';
    lockBtn.title = 'Lock this object against accidental movement or deletion';
    lockBtn.addEventListener('click', () => {
      this.cb.onToggleItemLock?.(itemId, !currentLocked);
    });

    const dupBtn = document.createElement('button');
    dupBtn.type = 'button';
    dupBtn.className = 'ed-btn ed-btn-secondary';
    dupBtn.textContent = 'Duplicate';
    dupBtn.title = 'Duplicate selected item (Ctrl+D)';
    dupBtn.addEventListener('click', () => this.cb.onDuplicateItem(itemId));

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'ed-btn ed-btn-danger';
    delBtn.textContent = 'Delete';
    delBtn.title = 'Delete selected item (Delete / Backspace)';
    delBtn.addEventListener('click', () => this.cb.onDeleteItem(itemId));

    actions.append(lockBtn, dupBtn, delBtn);
    wrap.appendChild(actions);

    this.host.appendChild(wrap);

    const update = (nextDoc: CustomLevelDoc, nextIssues: readonly ValidationIssue[]) => {
      const cur = nextDoc.items.find((it) => it.id === itemId);
      if (!cur) return;
      currentLocked = Boolean(cur.locked);
      xInput.max = String(nextDoc.summitX);
      xInput.disabled = currentLocked;
      xInput.title = currentLocked ? 'Locked — unlock to move this object' : '';
      posHint.textContent = currentLocked
        ? '🔒 Locked — protected from accidental movement and deletion. Unlock below to edit its position.'
        : `0 px is Base Camp and ${Math.round(nextDoc.summitX).toLocaleString()} px is the Summit. Keep hazards out of the red hatched clearance zones.`;
      if (document.activeElement !== xInput) {
        xInput.value = String(Math.round(cur.x));
      }
      lockBtn.textContent = currentLocked ? 'Unlock' : 'Lock';
      lockBtn.title = currentLocked ? 'Unlock this object for editing' : 'Lock this object against accidental movement or deletion';
      dupBtn.disabled = currentLocked;
      dupBtn.title = currentLocked ? 'Unlock to duplicate' : 'Duplicate selected item (Ctrl+D)';
      delBtn.disabled = currentLocked;
      delBtn.title = currentLocked ? 'Unlock to delete' : 'Delete selected item (Delete / Backspace)';
      title.textContent = `${entry.label}${currentLocked ? ' · Locked' : ''}`;
      for (const sync of fieldUpdaters) {
        sync(cur, nextDoc);
      }
      const relevant = nextIssues.filter((iss) => iss.itemId === itemId);
      itemIssuesBox.textContent = '';
      itemIssuesBox.hidden = relevant.length === 0;
      for (const iss of relevant) {
        const pill = document.createElement('div');
        pill.className = `ed-issue-row is-${iss.severity}`;
        const tag = document.createElement('span');
        tag.className = 'ed-issue-dot';
        tag.textContent = iss.severity === 'error' ? '!' : '▲';
        const msg = document.createElement('span');
        msg.className = 'ed-issue-msg';
        msg.textContent = iss.message;
        pill.append(tag, msg);
        itemIssuesBox.appendChild(pill);
      }
    };

    update(doc, issues);
    return { signature, update };
  }

  private buildTriggerPadTargetsControl(
    itemId: string,
    initialItem: CustomItem,
    initialDoc: CustomLevelDoc,
  ): { el: HTMLElement; sync: (cur: CustomItem, nextDoc: CustomLevelDoc) => void } {
    const wrap = document.createElement('div');
    wrap.className = 'ed-field ed-trigger-targets';

    const label = document.createElement('label');
    label.className = 'ed-insp-label';
    label.textContent = 'Linked Targets';

    const chips = document.createElement('div');
    chips.className = 'ed-trigger-chips';

    const addRow = document.createElement('div');
    addRow.className = 'ed-trigger-add-row';

    const select = document.createElement('select');
    select.className = 'ed-select ed-add-target-select';
    select.dataset.addTarget = itemId;
    select.setAttribute('aria-label', 'Add Target');

    const pickBtn = document.createElement('button');
    pickBtn.type = 'button';
    pickBtn.className = 'ed-btn ed-btn-secondary ed-pick-target-btn';
    pickBtn.dataset.pickTargets = itemId;
    pickBtn.title = 'Pick linked targets directly on the canvas (Esc cancels)';

    addRow.append(select, pickBtn);
    const hint = document.createElement('p');
    hint.className = 'ed-insp-hint';
    hint.textContent = 'Wire multiple triggerable items, set a delay, or pick targets right on the canvas.';
    wrap.append(label, chips, addRow, hint);

    select.addEventListener('change', () => {
      const targetId = select.value;
      if (!targetId) return;
      this.cb.onMutate((d) => {
        const pad = d.items.find((it) => it.id === itemId);
        if (!pad || pad.kind !== 'triggerPad') return;
        const current = getTriggerPadTargets(pad);
        if (current.includes(targetId) || current.length >= 12) return;
        writeTriggerPadTargets(pad, [...current, targetId]);
      }, true);
      select.value = '';
    });

    pickBtn.addEventListener('click', () => {
      this.cb.onToggleLinkPick?.(itemId);
    });

    const sync = (cur: CustomItem, nextDoc: CustomLevelDoc) => {
      if (cur.kind !== 'triggerPad') return;
      const targets = getTriggerPadTargets(cur);
      const byId = new Map(nextDoc.items.map((it) => [it.id, it]));
      chips.textContent = '';
      if (targets.length === 0) {
        const empty = document.createElement('span');
        empty.className = 'ed-insp-hint';
        empty.textContent = 'No targets linked yet.';
        chips.appendChild(empty);
      } else {
        for (const tid of targets) {
          const target = byId.get(tid);
          const targetEntry = target ? getCatalogEntry(target.kind) : null;
          const chip = document.createElement('button');
          chip.type = 'button';
          chip.className = 'ed-trigger-chip';
          chip.dataset.targetId = tid;
          const text = target && targetEntry ? `${targetEntry.shortLabel} @ ${Math.round(target.x)} px` : `${tid} (missing)`;
          chip.textContent = `× ${text}`;
          chip.title = `Unlink ${tid}`;
          chip.addEventListener('click', () => {
            this.cb.onMutate((d) => {
              const pad = d.items.find((it) => it.id === itemId);
              if (!pad || pad.kind !== 'triggerPad') return;
              const remaining = getTriggerPadTargets(pad).filter((id) => id !== tid);
              writeTriggerPadTargets(pad, remaining);
            }, true);
          });
          chips.appendChild(chip);
        }
      }

      const allowedKinds = new Set<string>(DEFAULT_TRIGGER_TARGET_KINDS);
      const candidates = nextDoc.items
        .filter((it) => it.id !== itemId && allowedKinds.has(it.kind) && !targets.includes(it.id))
        .sort((a, b) => a.x - b.x);
      select.textContent = '';
      const placeholder = document.createElement('option');
      placeholder.value = '';
      placeholder.textContent = '+ Add Target';
      select.appendChild(placeholder);
      for (const cand of candidates) {
        const opt = document.createElement('option');
        opt.value = cand.id;
        const candEntry = getCatalogEntry(cand.kind);
        opt.textContent = `${candEntry.shortLabel} @ ${Math.round(cand.x)} px`;
        select.appendChild(opt);
      }
      select.value = '';
      select.disabled = candidates.length === 0 || targets.length >= 12;

      const active = this.cb.getLinkingPadId?.() === itemId;
      pickBtn.textContent = active ? 'Done Picking' : 'Pick on Canvas';
      pickBtn.setAttribute('aria-pressed', String(active));
      pickBtn.classList.toggle('is-active', active);
      pickBtn.disabled = Boolean(cur.locked);
    };

    sync(initialItem, initialDoc);
    return { el: wrap, sync };
  }

  private buildFieldControl(
    itemId: string,
    field: ConditionalFieldDef,
    initialItem: CustomItem,
    initialDoc: CustomLevelDoc,
  ): { el: HTMLElement; sync: (cur: CustomItem, nextDoc: CustomLevelDoc) => void } {
    const row = document.createElement('div');
    row.className = 'ed-field';

    if (field.type === 'number') {
      const head = document.createElement('div');
      head.className = 'ed-insp-row-head';

      const rawUnit = field.unit;
      const isMs = rawUnit === 'ms';
      const isRad = rawUnit === 'rad';
      const displayUnit = isMs ? 's' : isRad ? '°' : rawUnit;

      const label = document.createElement('label');
      label.className = 'ed-insp-label';
      label.textContent = displayUnit ? `${field.label} (${displayUnit})` : field.label;

      // Human-friendly units are shown to creators while the document keeps exact ms/rad values.
      const toDisplay = (raw: number): number =>
        isMs ? Number((raw / 1000).toFixed(2)) : isRad ? Math.round((raw * 180) / Math.PI) : raw;
      const fromDisplay = (display: number): number => {
        const raw = isMs
          ? Math.round(display * 1000)
          : isRad
            ? Number(((display * Math.PI) / 180).toFixed(3))
            : display;
        return clamp(raw, field.min, field.max);
      };
      const displayMin = isMs ? field.min / 1000 : isRad ? Math.round((field.min * 180) / Math.PI) : field.min;
      const displayMax = isMs ? field.max / 1000 : isRad ? Math.round((field.max * 180) / Math.PI) : field.max;
      const displayStep = isMs
        ? Math.max(0.05, Number(((field.step ?? 100) / 1000).toFixed(2)))
        : isRad
          ? 1
          : field.step ?? 1;
      const formatDisplayNumber = (n: number): string => String(Number(n.toFixed(2)));

      const numInput = document.createElement('input');
      numInput.type = 'number';
      numInput.className = 'ed-input ed-input-compact';
      numInput.min = String(displayMin);
      numInput.max = String(displayMax);
      numInput.step = String(displayStep);

      head.append(label, numInput);

      const range = document.createElement('input');
      range.type = 'range';
      range.className = 'ed-range';
      range.min = String(displayMin);
      range.max = String(displayMax);
      range.step = String(displayStep);

      const readVal = (cur: CustomItem): number => {
        const v = readItemProp(cur, field.key);
        return typeof v === 'number' && Number.isFinite(v) ? v : field.defaultValue;
      };

      const applyVal = (displayVal: number, commit: boolean) => {
        if (!Number.isFinite(displayVal)) return;
        const stored = fromDisplay(displayVal);
        this.cb.onMutate((d) => {
          const target = d.items.find((it) => it.id === itemId);
          if (!target) return;
          writeItemProp(target, field.key, stored);
        }, commit);
      };

      range.addEventListener('input', () => {
        const v = Number(range.value);
        numInput.value = String(v);
        applyVal(v, false);
      });
      range.addEventListener('change', () => {
        const v = Number(range.value);
        numInput.value = String(v);
        applyVal(v, true);
      });
      numInput.addEventListener('change', () => {
        const v = Number(numInput.value);
        if (!Number.isFinite(v)) return;
        const clampedDisplay = clamp(v, displayMin, displayMax);
        numInput.value = String(clampedDisplay);
        range.value = String(clampedDisplay);
        applyVal(clampedDisplay, true);
      });

      const initial = toDisplay(readVal(initialItem));
      numInput.value = String(initial);
      range.value = String(initial);

      const meta = document.createElement('div');
      meta.className = 'ed-field-meta';
      const rangeHint = document.createElement('span');
      rangeHint.className = 'ed-field-range';
      if (isMs) {
        rangeHint.textContent = `Range ${formatDisplayNumber(displayMin)}–${formatDisplayNumber(displayMax)} s`;
      } else if (isRad) {
        rangeHint.textContent = `Range ${formatDisplayNumber(displayMin)}–${formatDisplayNumber(displayMax)}°`;
      } else {
        rangeHint.textContent = `Range ${field.min}–${field.max}${rawUnit ? ` ${rawUnit}` : ''}`;
      }
      meta.appendChild(rangeHint);
      const helpText = describeFieldHint(field.key);
      if (helpText) {
        const helpEl = document.createElement('span');
        helpEl.className = 'ed-field-help';
        helpEl.textContent = helpText;
        meta.appendChild(helpEl);
      }

      row.append(head, range, meta);
      return {
        el: row,
        sync: (cur) => {
          const displayVal = toDisplay(readVal(cur));
          if (document.activeElement !== numInput) numInput.value = String(displayVal);
          if (document.activeElement !== range) range.value = String(displayVal);
        },
      };
    }

    if (field.type === 'boolean') {
      const toggleLabel = document.createElement('label');
      toggleLabel.className = 'ed-check-row';

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.className = 'ed-checkbox';

      const readVal = (cur: CustomItem): boolean => {
        const v = readItemProp(cur, field.key);
        return typeof v === 'boolean' ? v : field.defaultValue;
      };

      cb.checked = readVal(initialItem);
      cb.addEventListener('change', () => {
        const checked = cb.checked;
        this.cb.onMutate((d) => {
          const target = d.items.find((it) => it.id === itemId);
          if (!target) return;
          writeItemProp(target, field.key, checked);
        }, true);
      });

      const span = document.createElement('span');
      span.className = 'ed-check-text';
      span.textContent = field.label;

      toggleLabel.append(cb, span);
      row.appendChild(toggleLabel);
      return {
        el: row,
        sync: (cur) => {
          cb.checked = readVal(cur);
        },
      };
    }

    if (field.type === 'select') {
      const label = document.createElement('label');
      label.className = 'ed-insp-label';
      label.textContent = field.label;

      const select = document.createElement('select');
      select.className = 'ed-select';

      for (const opt of field.options) {
        const o = document.createElement('option');
        o.value = String(opt.value);
        o.textContent = opt.label;
        select.appendChild(o);
      }

      const readVal = (cur: CustomItem): string => {
        const v = readItemProp(cur, field.key);
        return v !== undefined && v !== null ? String(v) : String(field.defaultValue);
      };

      select.value = readVal(initialItem);
      select.addEventListener('change', () => {
        const matched = field.options.find((o) => String(o.value) === select.value);
        const typedVal: string | number = matched ? matched.value : select.value;
        this.cb.onMutate((d) => {
          const target = d.items.find((it) => it.id === itemId);
          if (!target) return;
          writeItemProp(target, field.key, typedVal);
        }, true);
      });

      row.append(label, select);
      return {
        el: row,
        sync: (cur) => {
          if (document.activeElement !== select) {
            select.value = readVal(cur);
          }
        },
      };
    }

    if ((field as { type: string }).type === 'targetItem') {
      const allowedKinds = new Set<string>(field.targetKinds ?? DEFAULT_TRIGGER_TARGET_KINDS);
      const label = document.createElement('label');
      label.className = 'ed-insp-label';
      label.textContent = field.label;

      const select = document.createElement('select');
      select.className = 'ed-select';

      const readVal = (cur: CustomItem): string => {
        const v = readItemProp(cur, field.key);
        return typeof v === 'string' ? v : '';
      };

      let lastOptsSig = '';
      const populateOptions = (nextDoc: CustomLevelDoc, currentVal: string) => {
        const candidates = nextDoc.items
          .filter((it) => it.id !== itemId && allowedKinds.has(it.kind))
          .sort((a, b) => a.x - b.x);
        const sig = candidates.map((c) => `${c.id}:${c.kind}:${Math.round(c.x)}`).join('|');
        if (sig === lastOptsSig) return;
        lastOptsSig = sig;
        select.textContent = '';

        const none = document.createElement('option');
        none.value = '';
        none.textContent = candidates.length > 0 ? '— None (Unlinked) —' : '— No linkable items yet —';
        select.appendChild(none);

        for (const cand of candidates) {
          const opt = document.createElement('option');
          opt.value = cand.id;
          const catEntry = getCatalogEntry(cand.kind);
          opt.textContent = `${catEntry.shortLabel} @ ${Math.round(cand.x)} px`;
          select.appendChild(opt);
        }
        select.value = currentVal;
      };

      populateOptions(initialDoc, readVal(initialItem));
      select.addEventListener('change', () => {
        const nextVal = select.value || undefined;
        this.cb.onMutate((d) => {
          const target = d.items.find((it) => it.id === itemId);
          if (!target) return;
          writeItemProp(target, field.key, nextVal);
        }, true);
      });

      row.append(label, select);
      return {
        el: row,
        sync: (cur, nextDoc) => {
          const v = readVal(cur);
          populateOptions(nextDoc, v);
          if (document.activeElement !== select) {
            select.value = v;
          }
        },
      };
    }

    // field.type === 'text'
    const textField = field as Extract<FieldDef, { type: 'text' }>;
    const label = document.createElement('label');
    label.className = 'ed-insp-label';
    label.textContent = textField.label;

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'ed-input';
    input.maxLength = textField.maxLength;
    if (textField.placeholder) input.placeholder = textField.placeholder;

    const readVal = (cur: CustomItem): string => {
      const v = readItemProp(cur, textField.key);
      return typeof v === 'string' ? v : textField.defaultValue;
    };

    input.value = readVal(initialItem);
    input.addEventListener('input', () => {
      const val = input.value;
      this.cb.onMutate((d) => {
        const target = d.items.find((it) => it.id === itemId);
        if (!target) return;
        writeItemProp(target, textField.key, val);
      }, false);
    });
    input.addEventListener('change', () => {
      const val = input.value;
      this.cb.onMutate((d) => {
        const target = d.items.find((it) => it.id === itemId);
        if (!target) return;
        writeItemProp(target, textField.key, val);
      }, true);
    });

    row.append(label, input);
    return {
      el: row,
      sync: (cur) => {
        if (document.activeElement !== input) {
          input.value = readVal(cur);
        }
      },
    };
  }

  private mountNode(signature: string, doc: CustomLevelDoc, index: number): MountedUpdater {
    const wrap = document.createElement('div');
    wrap.className = 'ed-insp-wrap';

    const header = document.createElement('div');
    header.className = 'ed-insp-header';

    const badge = document.createElement('span');
    badge.className = 'ed-insp-badge';
    badge.style.background = '#2f9e95';
    badge.textContent = `N${index + 1}`;

    const titleWrap = document.createElement('div');
    titleWrap.className = 'ed-insp-title-wrap';

    const title = document.createElement('h3');
    title.className = 'ed-insp-title';
    title.textContent = `Terrain Node #${index + 1}`;

    const blurb = document.createElement('p');
    blurb.className = 'ed-insp-blurb';

    titleWrap.append(title, blurb);
    header.append(badge, titleWrap);
    wrap.appendChild(header);

    const sec = document.createElement('div');
    sec.className = 'ed-insp-section';

    const xHead = document.createElement('div');
    xHead.className = 'ed-insp-row-head';
    const xLabel = document.createElement('label');
    xLabel.className = 'ed-insp-label';
    xLabel.textContent = 'Node X (px)';
    const focusBtn = document.createElement('button');
    focusBtn.type = 'button';
    focusBtn.className = 'ed-mini-btn';
    focusBtn.textContent = 'Focus';
    focusBtn.title = 'Focus camera on this node (F)';
    focusBtn.addEventListener('click', () => {
      const x = Number(xInput.value);
      if (Number.isFinite(x)) this.cb.onFocusX(x);
    });
    xHead.append(xLabel, focusBtn);

    const xInput = document.createElement('input');
    xInput.type = 'number';
    xInput.className = 'ed-input';
    xInput.step = '20';
    if (index === 0) {
      xInput.disabled = true;
      xInput.title = 'Base Camp anchor stays at x = 0';
    }
    xInput.addEventListener('change', () => {
      if (index === 0) return;
      const raw = Number(xInput.value);
      if (!Number.isFinite(raw)) return;
      this.cb.onMutate((d) => {
        const pt = d.surface[index];
        if (!pt) return;
        const prev = d.surface[index - 1];
        const next = d.surface[index + 1];
        const minX = prev ? prev.x + 20 : -320;
        const maxX = next ? next.x - 20 : d.summitX + 480;
        pt.x = Math.round(clamp(raw, minX, maxX));
      }, true);
    });

    const yHead = document.createElement('div');
    yHead.className = 'ed-insp-row-head';
    const yLabel = document.createElement('label');
    yLabel.className = 'ed-insp-label';
    yLabel.textContent = 'Node Y (smaller = higher)';
    const yInput = document.createElement('input');
    yInput.type = 'number';
    yInput.className = 'ed-input ed-input-compact';
    yInput.min = '400';
    yInput.max = '6500';
    yInput.step = '10';
    yHead.append(yLabel, yInput);

    const yRange = document.createElement('input');
    yRange.type = 'range';
    yRange.className = 'ed-range';
    yRange.min = String(SURFACE_Y_MIN);
    yRange.max = String(SURFACE_Y_MAX);
    yRange.step = '10';

    const applyY = (val: number, commit: boolean) => {
      if (!Number.isFinite(val)) return;
      const clamped = Math.round(clamp(val, SURFACE_Y_MIN, SURFACE_Y_MAX));
      this.cb.onMutate((d) => {
        const pt = d.surface[index];
        if (!pt) return;
        pt.y = clamped;
      }, commit);
    };

    yRange.addEventListener('input', () => {
      const v = Number(yRange.value);
      yInput.value = String(v);
      applyY(v, false);
    });
    yRange.addEventListener('change', () => {
      const v = Number(yRange.value);
      yInput.value = String(v);
      applyY(v, true);
    });
    yInput.addEventListener('change', () => {
      const v = Number(yInput.value);
      if (!Number.isFinite(v)) return;
      const clamped = Math.round(clamp(v, SURFACE_Y_MIN, SURFACE_Y_MAX));
      yInput.value = String(clamped);
      yRange.value = String(clamped);
      applyY(clamped, true);
    });

    sec.append(xHead, xInput, yHead, yRange);
    wrap.appendChild(sec);

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'ed-btn ed-btn-danger ed-btn-full';
    delBtn.textContent = 'Delete Node';
    delBtn.title = 'Delete this interior terrain node (Delete / Backspace)';
    delBtn.addEventListener('click', () => {
      if (delBtn.disabled) return;
      this.cb.onDeleteNode(index);
    });
    wrap.appendChild(delBtn);

    const tip = document.createElement('div');
    tip.className = 'ed-insp-tip';
    tip.textContent = `Drag this node to sculpt. Click any slope segment in Sculpt mode (T) to insert a new node. Press Delete/Backspace or right-click an interior node to remove it (min ${CUSTOM_LIMITS.minNodes} nodes).`;
    wrap.appendChild(tip);

    this.host.appendChild(wrap);

    const update = (nextDoc: CustomLevelDoc) => {
      const pt = nextDoc.surface[index];
      if (!pt) return;
      const startY = nextDoc.surface[0]?.y ?? 3000;
      const elev = Math.round(startY - pt.y);
      const elevText = `${elev >= 0 ? '+' : ''}${elev} px vs Start`;
      blurb.textContent = `Node ${index + 1} of ${nextDoc.surface.length} · ${elevText}`;
      if (document.activeElement !== xInput) xInput.value = String(Math.round(pt.x));
      if (document.activeElement !== yInput) yInput.value = String(Math.round(pt.y));
      if (document.activeElement !== yRange) yRange.value = String(clamp(Math.round(pt.y), SURFACE_Y_MIN, SURFACE_Y_MAX));

      const isAnchor = index === 0 || index === nextDoc.surface.length - 1;
      const atMin = nextDoc.surface.length <= CUSTOM_LIMITS.minNodes;
      delBtn.disabled = isAnchor || atMin;
      if (isAnchor) {
        delBtn.title = 'Start and Summit anchor nodes cannot be deleted';
      } else if (atMin) {
        delBtn.title = `Course requires at least ${CUSTOM_LIMITS.minNodes} terrain nodes`;
      } else {
        delBtn.title = 'Delete this interior terrain node (Delete / Backspace)';
      }
    };

    update(doc);
    return { signature, update };
  }

  private mountMultiItems(
    signature: string,
    doc: CustomLevelDoc,
    ids: readonly string[],
    issues: readonly ValidationIssue[],
  ): MountedUpdater {
    const idSet = new Set(ids);
    const selected = doc.items.filter((it) => idSet.has(it.id));
    const first = selected[0];

    const wrap = document.createElement('div');
    wrap.className = 'ed-insp-wrap';
    const fieldSyncs: Array<(nextDoc: CustomLevelDoc) => void> = [];

    const header = document.createElement('div');
    header.className = 'ed-insp-header';
    const badge = document.createElement('span');
    badge.className = 'ed-insp-badge';
    badge.style.background = GOLD_INK;
    badge.textContent = `${selected.length}×`;
    const titleWrap = document.createElement('div');
    titleWrap.className = 'ed-insp-title-wrap';
    const title = document.createElement('h3');
    title.className = 'ed-insp-title';
    title.textContent = `${selected.length} Objects Selected`;
    const blurb = document.createElement('p');
    blurb.className = 'ed-insp-blurb';
    titleWrap.append(title, blurb);
    header.append(badge, titleWrap);
    wrap.appendChild(header);

    const lockRow = document.createElement('div');
    lockRow.className = 'ed-insp-actions';
    const lockBtn = document.createElement('button');
    lockBtn.type = 'button';
    lockBtn.className = 'ed-btn ed-btn-secondary';
    lockBtn.textContent = '🔒 Lock';
    lockBtn.title = 'Lock all selected objects against accidental movement or deletion';
    lockBtn.addEventListener('click', () => this.cb.onSetSelectionLocked?.(true));
    const unlockBtn = document.createElement('button');
    unlockBtn.type = 'button';
    unlockBtn.className = 'ed-btn ed-btn-secondary';
    unlockBtn.textContent = '🔓 Unlock';
    unlockBtn.title = 'Unlock all selected objects';
    unlockBtn.addEventListener('click', () => this.cb.onSetSelectionLocked?.(false));
    lockRow.append(lockBtn, unlockBtn);
    wrap.appendChild(lockRow);

    const actRow = document.createElement('div');
    actRow.className = 'ed-insp-actions';
    const dupBtn = document.createElement('button');
    dupBtn.type = 'button';
    dupBtn.className = 'ed-btn ed-btn-secondary';
    dupBtn.textContent = 'Duplicate';
    dupBtn.title = 'Duplicate selected group (Ctrl+D)';
    dupBtn.addEventListener('click', () => this.cb.onDuplicateSelection?.());
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'ed-btn ed-btn-danger';
    delBtn.textContent = 'Delete';
    delBtn.title = 'Delete selected unlocked objects (Delete)';
    delBtn.addEventListener('click', () => this.cb.onDeleteSelection?.());
    actRow.append(dupBtn, delBtn);
    wrap.appendChild(actRow);

    // Alignment & distribution.
    const alignSec = document.createElement('div');
    alignSec.className = 'ed-insp-section';
    const alignTitle = document.createElement('div');
    alignTitle.className = 'ed-insp-sec-title';
    alignTitle.textContent = 'Align & Distribute';
    const alignGrid = document.createElement('div');
    alignGrid.className = 'ed-align-grid';
    const alignDefs: { label: string; title: string; mode: AlignMode }[] = [
      { label: '⇤ Left', title: 'Align left edges', mode: 'left' },
      { label: '↔ Center', title: 'Align horizontal centers', mode: 'centerX' },
      { label: '⇥ Right', title: 'Align right edges', mode: 'right' },
      { label: '⤒ Top', title: 'Align top anchors', mode: 'top' },
      { label: '↕ Middle', title: 'Align vertical centers', mode: 'middleY' },
      { label: '⤓ Bottom', title: 'Align bottom anchors', mode: 'bottom' },
    ];
    for (const def of alignDefs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ed-mini-btn';
      btn.textContent = def.label;
      btn.title = def.title;
      btn.addEventListener('click', () => this.cb.onAlignSelection?.(def.mode));
      alignGrid.appendChild(btn);
    }
    const distX = document.createElement('button');
    distX.type = 'button';
    distX.className = 'ed-mini-btn';
    distX.textContent = '⇹ Space X';
    distX.title = 'Distribute selections evenly along X';
    distX.addEventListener('click', () => this.cb.onDistributeSelection?.('x'));
    const distY = document.createElement('button');
    distY.type = 'button';
    distY.className = 'ed-mini-btn';
    distY.textContent = '⇳ Space Y';
    distY.title = 'Distribute elevated selections evenly along Y';
    distY.addEventListener('click', () => this.cb.onDistributeSelection?.('y'));
    alignGrid.append(distX, distY);
    alignSec.append(alignTitle, alignGrid);
    wrap.appendChild(alignSec);

    // Shared catalog properties when every selected object shares one kind.
    const sameKind = Boolean(first) && selected.every((it) => it.kind === first.kind);
    if (sameKind && first) {
      const entry = getCatalogEntry(first.kind);
      const fields = (entry.fields as readonly ConditionalFieldDef[]).filter(
        (f) => (f as { type?: string }).type !== 'targetItem',
      );
      if (fields.length > 0) {
        const propsSec = document.createElement('div');
        propsSec.className = 'ed-insp-section';
        const propsTitle = document.createElement('div');
        propsTitle.className = 'ed-insp-sec-title';
        propsTitle.textContent = `Shared ${entry.label} Properties`;
        propsSec.append(propsTitle);
        const card = document.createElement('div');
        card.className = 'ed-insp-field-card';
        propsSec.appendChild(card);
        wrap.appendChild(propsSec);

        const mutateAll = (key: string, value: unknown) => {
          this.cb.onMutate((d) => {
            for (const item of d.items) {
              if (!idSet.has(item.id) || item.locked) continue;
              if (item.kind !== first.kind) continue;
              writeItemProp(item, key, value);
            }
          }, true);
        };

        for (const field of fields) {
          const row = document.createElement('div');
          row.className = 'ed-field';
          const label = document.createElement('label');
          label.className = 'ed-insp-label';
          const unit = (field as { unit?: string }).unit;
          label.textContent = unit ? `${field.label} (${unit})` : field.label;
          row.appendChild(label);

          const readCurrent = (item: CustomItem): unknown => {
            const v = readItemProp(item, field.key);
            return v !== undefined ? v : field.defaultValue;
          };
          const curVal = readCurrent(first);

          if (field.type === 'number') {
            const input = document.createElement('input');
            input.type = 'number';
            input.className = 'ed-input';
            input.min = String(field.min);
            input.max = String(field.max);
            input.step = String(field.step ?? 1);
            input.value = String(curVal);
            input.addEventListener('change', () => {
              const num = Number(input.value);
              if (!Number.isFinite(num)) return;
              mutateAll(field.key, clamp(num, field.min, field.max));
            });
            row.appendChild(input);
            fieldSyncs.push((nextDoc) => {
              const cur = nextDoc.items.find((it) => idSet.has(it.id));
              if (cur && document.activeElement !== input) input.value = String(readCurrent(cur));
              const lockedAll = [...idSet].every((id) => nextDoc.items.find((it) => it.id === id)?.locked);
              input.disabled = lockedAll;
            });
          } else if (field.type === 'text') {
            const input = document.createElement('input');
            input.type = 'text';
            input.className = 'ed-input';
            input.maxLength = field.maxLength;
            if (field.placeholder) input.placeholder = field.placeholder;
            input.value = typeof curVal === 'string' ? curVal : '';
            input.addEventListener('change', () => {
              mutateAll(field.key, input.value.trim().slice(0, field.maxLength));
            });
            row.appendChild(input);
            fieldSyncs.push((nextDoc) => {
              const cur = nextDoc.items.find((it) => idSet.has(it.id));
              if (cur && document.activeElement !== input) {
                const v = readCurrent(cur);
                input.value = typeof v === 'string' ? v : '';
              }
              const lockedAll = [...idSet].every((id) => nextDoc.items.find((it) => it.id === id)?.locked);
              input.disabled = lockedAll;
            });
          } else if (field.type === 'boolean') {
            const input = document.createElement('input');
            input.type = 'checkbox';
            input.className = 'ed-checkbox';
            input.checked = Boolean(curVal);
            input.addEventListener('change', () => mutateAll(field.key, input.checked));
            row.appendChild(input);
            fieldSyncs.push((nextDoc) => {
              const cur = nextDoc.items.find((it) => idSet.has(it.id));
              if (cur) input.checked = Boolean(readCurrent(cur));
              const lockedAll = [...idSet].every((id) => nextDoc.items.find((it) => it.id === id)?.locked);
              input.disabled = lockedAll;
            });
          } else if (field.type === 'select') {
            const select = document.createElement('select');
            select.className = 'ed-select';
            for (const opt of field.options) {
              const o = document.createElement('option');
              o.value = String(opt.value);
              o.textContent = opt.label;
              o.dataset.realValue = String(opt.value);
              select.appendChild(o);
            }
            select.value = String(curVal);
            select.addEventListener('change', () => {
              const opt = field.options.find((o) => String(o.value) === select.value);
              mutateAll(field.key, opt ? opt.value : select.value);
            });
            row.appendChild(select);
            fieldSyncs.push((nextDoc) => {
              const cur = nextDoc.items.find((it) => idSet.has(it.id));
              if (cur && document.activeElement !== select) select.value = String(readCurrent(cur));
              const lockedAll = [...idSet].every((id) => nextDoc.items.find((it) => it.id === id)?.locked);
              select.disabled = lockedAll;
            });
          }
          card.appendChild(row);
        }
      } else {
        const note = document.createElement('p');
        note.className = 'ed-insp-hint';
        note.textContent = 'This object type has no shared catalog properties — use the placement handles for individual tweaks.';
        wrap.appendChild(note);
      }
    } else {
      const note = document.createElement('p');
      note.className = 'ed-insp-hint';
      note.textContent = 'Mixed object types selected. Position, lock, duplicate, delete, align and distribute actions apply to the whole group.';
      wrap.appendChild(note);
    }

    const issueBox = document.createElement('div');
    issueBox.className = 'ed-insp-item-issues';
    wrap.appendChild(issueBox);

    this.host.appendChild(wrap);

    const update = (nextDoc: CustomLevelDoc, nextIssues: readonly ValidationIssue[]) => {
      const cur = nextDoc.items.filter((it) => idSet.has(it.id));
      if (cur.length === 0) return;
      const lockedCount = cur.filter((it) => it.locked).length;
      const minX = Math.min(...cur.map((it) => it.x));
      const maxX = Math.max(...cur.map((it) => it.x));
      const kindList = [...new Set(cur.map((it) => getCatalogEntry(it.kind).shortLabel))].join(', ');
      blurb.textContent = `${cur.length} ${cur.length === 1 ? 'object' : 'objects'} · ${kindList} · x ${Math.round(minX)}–${Math.round(maxX)}${lockedCount > 0 ? ` · ${lockedCount} locked` : ''}`;
      const allLocked = lockedCount === cur.length;
      dupBtn.disabled = allLocked;
      delBtn.disabled = allLocked;
      lockBtn.disabled = lockedCount === cur.length;
      unlockBtn.disabled = lockedCount === 0;
      for (const sync of fieldSyncs) sync(nextDoc);
      const relevantIds = new Set(cur.map((it) => it.id));
      const relevant = nextIssues.filter((iss) => iss.itemId && relevantIds.has(iss.itemId));
      issueBox.textContent = '';
      issueBox.hidden = relevant.length === 0;
      for (const iss of relevant.slice(0, 6)) {
        const pill = document.createElement('div');
        pill.className = `ed-issue-row is-${iss.severity}`;
        const dot = document.createElement('span');
        dot.className = 'ed-issue-dot';
        dot.textContent = iss.severity === 'error' ? '!' : '▲';
        const msg = document.createElement('span');
        msg.className = 'ed-issue-msg';
        msg.textContent = iss.message;
        pill.append(dot, msg);
        issueBox.appendChild(pill);
      }
      void issues;
    };

    update(doc, issues);
    return { signature, update };
  }

  private mountMultiNodes(
    signature: string,
    doc: CustomLevelDoc,
    indices: readonly number[],
  ): MountedUpdater {
    const sorted = [...indices].sort((a, b) => a - b);

    const wrap = document.createElement('div');
    wrap.className = 'ed-insp-wrap';

    const header = document.createElement('div');
    header.className = 'ed-insp-header';
    const badge = document.createElement('span');
    badge.className = 'ed-insp-badge';
    badge.style.background = '#2f9e95';
    badge.textContent = `${sorted.length}×`;
    const titleWrap = document.createElement('div');
    titleWrap.className = 'ed-insp-title-wrap';
    const title = document.createElement('h3');
    title.className = 'ed-insp-title';
    title.textContent = `${sorted.length} Terrain Nodes`;
    const blurb = document.createElement('p');
    blurb.className = 'ed-insp-blurb';
    titleWrap.append(title, blurb);
    header.append(badge, titleWrap);
    wrap.appendChild(header);

    const sec = document.createElement('div');
    sec.className = 'ed-insp-section';
    const info = document.createElement('p');
    info.className = 'ed-insp-hint';
    info.textContent =
      'Shift-click nodes in Sculpt mode to add or remove them from this group. Drag any selected node to move the whole group, or use arrow keys to nudge.';
    sec.appendChild(info);
    wrap.appendChild(sec);

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'ed-btn ed-btn-danger ed-btn-full';
    delBtn.textContent = 'Delete Selected Nodes';
    delBtn.title = 'Delete selected interior terrain nodes';
    delBtn.addEventListener('click', () => {
      if (this.cb.onDeleteNodes) this.cb.onDeleteNodes(sorted);
      else {
        this.cb.onMutate((d) => {
          for (let i = sorted.length - 1; i >= 0; i--) {
            const idx = sorted[i];
            if (idx > 0 && idx < d.surface.length - 1 && d.surface.length > CUSTOM_LIMITS.minNodes) {
              d.surface.splice(idx, 1);
            }
          }
        }, true);
      }
    });
    wrap.appendChild(delBtn);

    this.host.appendChild(wrap);

    const update = (nextDoc: CustomLevelDoc) => {
      const pts = sorted.map((idx) => nextDoc.surface[idx]).filter((p): p is { x: number; y: number } => Boolean(p));
      if (pts.length === 0) return;
      const minX = Math.min(...pts.map((p) => p.x));
      const maxX = Math.max(...pts.map((p) => p.x));
      const minY = Math.min(...pts.map((p) => p.y));
      const maxY = Math.max(...pts.map((p) => p.y));
      blurb.textContent = `Nodes ${sorted.map((i) => `#${i + 1}`).join(', ')} · x ${minX}–${maxX} · y ${minY}–${maxY}`;
      const interior = sorted.filter((idx) => idx > 0 && idx < nextDoc.surface.length - 1);
      delBtn.disabled = interior.length === 0 || nextDoc.surface.length <= CUSTOM_LIMITS.minNodes;
      delBtn.title =
        nextDoc.surface.length <= CUSTOM_LIMITS.minNodes
          ? `Course requires at least ${CUSTOM_LIMITS.minNodes} terrain nodes`
          : interior.length === 0
            ? 'Start and end anchor nodes cannot be deleted'
            : 'Delete selected interior terrain nodes';
    };

    update(doc);
    return { signature, update };
  }

  private mountSummit(signature: string, doc: CustomLevelDoc): MountedUpdater {
    const wrap = document.createElement('div');
    wrap.className = 'ed-insp-wrap';

    const header = document.createElement('div');
    header.className = 'ed-insp-header';

    const badge = document.createElement('span');
    badge.className = 'ed-insp-badge';
    badge.style.background = '#f2b84b';
    badge.style.color = '#1e2433';
    badge.textContent = 'SUN';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'ed-insp-title-wrap';
    const title = document.createElement('h3');
    title.className = 'ed-insp-title';
    title.textContent = 'Summit & Sun Goal';
    const blurb = document.createElement('p');
    blurb.className = 'ed-insp-blurb';
    blurb.textContent = 'Gary wins when he climbs past this marker and touches the Sun.';
    titleWrap.append(title, blurb);
    header.append(badge, titleWrap);
    wrap.appendChild(header);

    const sec = document.createElement('div');
    sec.className = 'ed-insp-section';

    const head = document.createElement('div');
    head.className = 'ed-insp-row-head';
    const label = document.createElement('label');
    label.className = 'ed-insp-label';
    label.textContent = 'Summit X (px)';
    const numInput = document.createElement('input');
    numInput.type = 'number';
    numInput.className = 'ed-input ed-input-compact';
    numInput.min = String(CUSTOM_LIMITS.minLength);
    numInput.max = String(CUSTOM_LIMITS.maxLength);
    numInput.step = '50';
    head.append(label, numInput);

    const range = document.createElement('input');
    range.type = 'range';
    range.className = 'ed-range';
    range.min = String(CUSTOM_LIMITS.minLength);
    range.max = String(CUSTOM_LIMITS.maxLength);
    range.step = '50';

    const readout = document.createElement('div');
    readout.className = 'ed-summit-readout';

    const applySummit = (raw: number, commit: boolean) => {
      if (!Number.isFinite(raw)) return;
      const clamped = Math.round(clamp(raw, CUSTOM_LIMITS.minLength, CUSTOM_LIMITS.maxLength));
      this.cb.onMutate((d) => {
        const minSafe = d.items.reduce<number>(
          (acc, it) => Math.max(acc, it.x + CUSTOM_LIMITS.minClearanceFromSummit + 20),
          CUSTOM_LIMITS.minLength,
        );
        const safeX = Math.max(clamped, Math.round(minSafe));
        d.summitX = safeX;
        const last = d.surface[d.surface.length - 1];
        if (last && last.x < safeX) {
          last.x = safeX;
        }
      }, commit);
    };

    range.addEventListener('input', () => {
      const v = Number(range.value);
      numInput.value = String(v);
      applySummit(v, false);
    });
    range.addEventListener('change', () => {
      const v = Number(range.value);
      numInput.value = String(v);
      applySummit(v, true);
    });
    numInput.addEventListener('change', () => {
      const v = Number(numInput.value);
      if (!Number.isFinite(v)) return;
      const clamped = Math.round(clamp(v, CUSTOM_LIMITS.minLength, CUSTOM_LIMITS.maxLength));
      numInput.value = String(clamped);
      range.value = String(clamped);
      applySummit(clamped, true);
    });

    const jumpBtn = document.createElement('button');
    jumpBtn.type = 'button';
    jumpBtn.className = 'ed-btn ed-btn-secondary';
    jumpBtn.textContent = 'Focus Summit';
    jumpBtn.title = 'Jump camera to the Summit (F)';
    jumpBtn.addEventListener('click', () => {
      const v = Number(numInput.value);
      if (Number.isFinite(v)) this.cb.onFocusX(v);
    });

    sec.append(head, range, readout, jumpBtn);
    wrap.appendChild(sec);
    this.host.appendChild(wrap);

    const update = (nextDoc: CustomLevelDoc) => {
      const sx = Math.round(nextDoc.summitX);
      if (document.activeElement !== numInput) numInput.value = String(sx);
      if (document.activeElement !== range) range.value = String(sx);
      readout.textContent = `Course Length: ${sx.toLocaleString()} px · ${describeCourseLength(sx)}`;
    };

    update(doc);
    return { signature, update };
  }

  private mountCourseSettings(
    signature: string,
    doc: CustomLevelDoc,
    issues: readonly ValidationIssue[],
  ): MountedUpdater {
    return mountCourseSettingsPanel(
      {
        container: this.host,
        cb: this.cb,
        sectionOpen: this.sectionOpen,
        genState: this.genState,
        getOpenSpotSlot: () => this.openSpotSlot,
        setOpenSpotSlot: (slot) => {
          this.openSpotSlot = slot;
        },
        getLastDoc: () => this.lastDoc,
        getLastIssues: () => this.lastIssues,
        setLastState: (nextDoc, nextIssues) => {
          this.lastDoc = nextDoc;
          this.lastIssues = nextIssues;
        },
      },
      signature,
      doc,
      issues,
    );
  }

  private lastDoc: CustomLevelDoc | null = null;
  private lastIssues: readonly ValidationIssue[] = [];
}
