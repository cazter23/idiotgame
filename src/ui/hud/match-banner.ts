import { elBefore } from './dom';
import type { HudPluginHost } from './mode-plugin';

const banners = new WeakMap<HudPluginHost, HTMLElement>();

// Both two-round trays use the same banner position and selector.
export function matchBanner(host: HudPluginHost): HTMLElement {
  const existing = banners.get(host);
  if (existing) return existing;
  const banner = elBefore('div', 'auditor-banner', host.root, host.anchors.route);
  banner.hidden = true;
  banner.setAttribute('role', 'status');
  banners.set(host, banner);
  return banner;
}
