export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls: string,
  parent: HTMLElement,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  parent.appendChild(node);
  return node;
}

export function button(parent: HTMLElement, cls: string, text: string, title?: string): HTMLButtonElement {
  const b = el('button', cls, parent);
  b.type = 'button';
  b.textContent = text;
  if (title) b.title = title;
  return b;
}

export function addIcon(parent: HTMLElement, name: string): HTMLElement {
  const icon = el('span', 'debug-icon', parent);
  icon.dataset.icon = name;
  icon.setAttribute('aria-hidden', 'true');
  return icon;
}

export function iconButton(
  parent: HTMLElement,
  cls: string,
  icon: string,
  text: string,
  title?: string,
): HTMLButtonElement {
  const b = button(parent, cls, '', title);
  addIcon(b, icon);
  el('span', 'debug-btn-label', b).textContent = text;
  return b;
}

export function setButtonLabel(btn: HTMLElement, text: string) {
  for (let i = 0; i < btn.children.length; i++) {
    const child = btn.children[i];
    if (child.classList.contains('debug-btn-label')) {
      child.textContent = text;
      return;
    }
  }
  btn.textContent = text;
}

export function railButton(parent: HTMLElement, icon: string, label: string, title: string): HTMLButtonElement {
  const b = button(parent, 'debug-rail-btn', '', title);
  addIcon(b, icon);
  el('span', 'debug-btn-label', b).textContent = label;
  return b;
}

export function chip(parent: HTMLElement): HTMLElement {
  return el('span', 'debug-chip', parent);
}

export function syncActive(btn: HTMLElement, on: boolean) {
  if (btn.classList.contains('is-active') !== on) btn.classList.toggle('is-active', on);
  const pressed = String(on);
  if (btn.getAttribute('aria-pressed') !== pressed) btn.setAttribute('aria-pressed', pressed);
}
