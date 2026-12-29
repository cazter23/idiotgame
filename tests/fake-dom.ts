export class FakeClassList {
  private classes = new Set<string>();
  add(...names: string[]) { for (const name of names) this.classes.add(name); }
  remove(...names: string[]) { for (const name of names) this.classes.delete(name); }
  toggle(name: string, force?: boolean) {
    const on = force ?? !this.classes.has(name);
    if (on) this.classes.add(name);
    else this.classes.delete(name);
    return on;
  }
  contains(name: string) { return this.classes.has(name); }
  replaceFrom(value: string) { this.classes = new Set(value.split(/\s+/).filter(Boolean)); }
  toString() { return [...this.classes].join(' '); }
}

type Listener = (event: Record<string, unknown>) => void;

const canvasContext = new Proxy(
  { createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }) },
  {
    get(target, prop) {
      if (prop in target) return (target as Record<PropertyKey, unknown>)[prop];
      return () => {};
    },
    set(target, prop, value) {
      (target as Record<PropertyKey, unknown>)[prop] = value;
      return true;
    },
  },
);

export class FakeElement {
  readonly tag: string;
  children: FakeElement[] = [];
  parentNode: FakeElement | null = null;
  readonly style: Record<string, unknown> & { setProperty: (name: string, value: string) => void };
  readonly dataset: Record<string, string> = {};
  readonly classList = new FakeClassList();
  private attrs = new Map<string, string>();
  private listeners = new Map<string, Listener[]>();
  private _text = '';
  innerHTML = '';
  hidden = false;
  inert = false;
  disabled = false;
  checked = false;
  isContentEditable = false;
  value = '';
  type = '';
  title = '';
  id = '';
  tabIndex = 0;
  scrollLeft = 0;
  scrollTop = 0;
  scrollWidth = 0;
  scrollHeight = 100;
  clientHeight = 100;
  clientWidth = 960;
  offsetLeft = 0;
  offsetWidth = 240;
  width = 0;
  height = 0;
  readOnly = false;
  placeholder = '';
  min = '';
  max = '';
  step = '';
  onclick: (() => void) | null = null;

  constructor(tag: string) {
    this.tag = tag;
    const style: Record<string, unknown> & { setProperty: (name: string, value: string) => void } = {
      setProperty(name: string, value: string) {
        style[name] = value;
      },
    };
    this.style = style;
  }

  get className() { return this.classList.toString(); }
  set className(value: string) { this.classList.replaceFrom(value); }
  get textContent(): string {
    if (this.children.length === 0) return this._text;
    return this._text + this.children.map((c) => c.textContent).join('');
  }
  set textContent(value: string) {
    this._text = value;
    for (const child of this.children) child.parentNode = null;
    this.children = [];
  }
  get valueAsNumber() {
    const n = Number(this.value);
    return Number.isFinite(n) ? n : NaN;
  }

  appendChild(child: FakeElement) {
    child.remove();
    child.parentNode = this;
    this.children.push(child);
    return child;
  }
  append(...nodes: Array<FakeElement | string>) {
    for (const node of nodes) {
      if (typeof node === 'string') this._text += node;
      else this.appendChild(node);
    }
  }
  replaceChildren(...nodes: Array<FakeElement | string>) {
    this._text = '';
    for (const child of this.children) child.parentNode = null;
    this.children = [];
    this.append(...nodes);
  }
  insertAdjacentHTML() {}
  remove() {
    if (!this.parentNode) return;
    const index = this.parentNode.children.indexOf(this);
    if (index >= 0) this.parentNode.children.splice(index, 1);
    this.parentNode = null;
  }
  setAttribute(name: string, value: string) { this.attrs.set(name, String(value)); }
  getAttribute(name: string) { return this.attrs.get(name) ?? null; }
  removeAttribute(name: string) { this.attrs.delete(name); }
  addEventListener(type: string, listener: Listener) {
    const list = this.listeners.get(type) ?? [];
    list.push(listener);
    this.listeners.set(type, list);
  }
  removeEventListener(type: string, listener: Listener) {
    const list = this.listeners.get(type);
    if (list) this.listeners.set(type, list.filter((entry) => entry !== listener));
  }
  trigger(type: string, event: Record<string, unknown> = {}) {
    const payload = {
      target: this,
      currentTarget: this,
      preventDefault() {},
      stopPropagation() {},
      ...event,
    };
    for (const listener of [...(this.listeners.get(type) ?? [])]) listener(payload);
  }
  click() { this.trigger('click'); }
  focus() {
    const doc = (globalThis as { document?: { activeElement?: unknown } }).document;
    if (doc) doc.activeElement = this;
    this.trigger('focus');
  }
  blur() {
    const doc = (globalThis as { document?: { activeElement?: unknown } }).document;
    if (doc && doc.activeElement === this) doc.activeElement = null;
  }
  contains(node: FakeElement | null): boolean {
    for (let current = node; current; current = current.parentNode) {
      if (current === this) return true;
    }
    return false;
  }
  matches(selector: string): boolean {
    return selector.split(',').some((raw) => {
      const part = raw.trim();
      if (!part) return false;
      if (part.startsWith('.')) return this.classList.contains(part.slice(1));
      if (part.startsWith('[')) return false;
      return this.tag === part;
    });
  }
  closest(selector: string): FakeElement | null {
    for (let current: FakeElement | null = this; current; current = current.parentNode) {
      if (current.matches(selector)) return current;
    }
    return null;
  }
  querySelectorAll() { return [] as FakeElement[]; }
  findButtonByData(key: string, value: string): FakeElement | null {
    if (this.tag === 'button' && this.dataset[key] === value) return this;
    for (const child of this.children) {
      const match = child.findButtonByData(key, value);
      if (match) return match;
    }
    return null;
  }
  querySelector() { return null as FakeElement | null; }
  getBoundingClientRect() {
    return { left: 0, top: 0, right: 100, bottom: 100, width: 100, height: 100, x: 0, y: 0, toJSON() {} };
  }
  scrollTo(options: { left?: number } | number = {}) {
    if (typeof options === 'number') this.scrollLeft = options;
    else if (typeof options.left === 'number') this.scrollLeft = options.left;
  }
  readonly scrollIntoViewCalls: Array<{ block?: string; behavior?: string }> = [];
  scrollIntoView(options: { block?: string; behavior?: string } = {}) {
    this.scrollIntoViewCalls.push(options);
  }
  getContext(kind: string) { return kind === '2d' ? canvasContext : null; }
}

export class FakeButtonElement extends FakeElement {}
export class FakeInputElement extends FakeElement {}
export class FakeTextareaElement extends FakeElement {}

interface FakeDocument {
  baseURI: string;
  hidden: boolean;
  activeElement: FakeElement | null;
  body: FakeElement;
  createElement(tag: string): FakeElement;
  createTextNode(text: string): FakeElement;
  addEventListener(): void;
  removeEventListener(): void;
  hasFocus(): boolean;
}

interface FakeWindow {
  addEventListener(type: string, listener: Listener): void;
  removeEventListener(type: string, listener: Listener): void;
  setTimeout(fn: () => void, ms?: number): number;
  clearTimeout(id?: number): void;
}

export interface FakeDom {
  document: FakeDocument;
  window: FakeWindow;
  dispatchWindow(type: string, event: Record<string, unknown>): void;
  restore(): void;
}

export function installFakeDom(): FakeDom {
  const windowListeners = new Map<string, Listener[]>();
  const storage = new Map<string, string>();
  const documentObj: FakeDocument = {
    baseURI: 'http://localhost/',
    hidden: false,
    activeElement: null,
    body: new FakeElement('body'),
    createElement(tag: string) {
      if (tag === 'button') return new FakeButtonElement(tag);
      if (tag === 'input') return new FakeInputElement(tag);
      if (tag === 'textarea') return new FakeTextareaElement(tag);
      return new FakeElement(tag);
    },
    createTextNode(text: string) {
      const node = new FakeElement('#text');
      node.textContent = text;
      return node;
    },
    addEventListener() {},
    removeEventListener() {},
    hasFocus() { return true; },
  };
  const windowObj: FakeWindow = {
    addEventListener(type: string, listener: Listener) {
      const list = windowListeners.get(type) ?? [];
      list.push(listener);
      windowListeners.set(type, list);
    },
    removeEventListener(type: string, listener: Listener) {
      const list = windowListeners.get(type);
      if (list) windowListeners.set(type, list.filter((entry) => entry !== listener));
    },
    setTimeout(fn: () => void, ms?: number) { return globalThis.setTimeout(fn, ms) as unknown as number; },
    clearTimeout(id?: number) { if (id !== undefined) globalThis.clearTimeout(id); },
  };
  const localStorageObj = {
    getItem(key: string) { return storage.get(key) ?? null; },
    setItem(key: string, value: string) { storage.set(key, String(value)); },
    removeItem(key: string) { storage.delete(key); },
    clear() { storage.clear(); },
  };

  const restores: Array<() => void> = [];
  const setGlobal = (name: string, value: unknown) => {
    const prev = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    restores.push(() => {
      if (prev) Object.defineProperty(globalThis, name, prev);
      else delete (globalThis as Record<string, unknown>)[name];
    });
  };
  setGlobal('document', documentObj);
  setGlobal('window', windowObj);
  setGlobal('localStorage', localStorageObj);
  setGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  setGlobal('HTMLElement', FakeElement);
  setGlobal('Element', FakeElement);
  setGlobal('Node', FakeElement);
  setGlobal('HTMLButtonElement', FakeButtonElement);
  setGlobal('HTMLInputElement', FakeInputElement);
  setGlobal('HTMLTextAreaElement', FakeTextareaElement);

  return {
    document: documentObj,
    window: windowObj,
    dispatchWindow(type: string, event: Record<string, unknown>) {
      const payload = { preventDefault() {}, stopPropagation() {}, ...event };
      for (const listener of [...(windowListeners.get(type) ?? [])]) listener(payload);
    },
    restore() {
      for (const restore of restores.reverse()) restore();
    },
  };
}

/** Run a callback with the shared fake DOM installed and guaranteed cleanup. */
export function withFakeDom<T>(fn: (dom: FakeDom) => T): T {
  const dom = installFakeDom();
  try {
    return fn(dom);
  } finally {
    dom.restore();
  }
}
