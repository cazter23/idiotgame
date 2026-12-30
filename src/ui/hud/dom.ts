export function el(tag: string, cls: string, parent: HTMLElement) {
  const e = document.createElement(tag);
  e.className = cls;
  parent.appendChild(e);
  return e;
}

export function elBefore(tag: string, cls: string, parent: HTMLElement, sibling: HTMLElement) {
  const element = document.createElement(tag);
  element.className = cls;
  // Mount overlays between existing siblings without adding layout wrappers.
  const children = Array.from(parent.children);
  const index = children.indexOf(sibling);
  if (index < 0) {
    parent.appendChild(element);
    return element;
  }
  parent.append(element, ...children.slice(index));
  return element;
}

export function clampBubbleX(x: number, bubble: HTMLElement, viewWidth: number): number {
  if (x <= 0 || x >= viewWidth) return x;
  const halfWidth = Math.min(viewWidth * 0.28, Math.max((bubble.offsetWidth || 120) * 0.5 + 10, 74));
  return Math.max(halfWidth, Math.min(viewWidth - halfWidth, x));
}
