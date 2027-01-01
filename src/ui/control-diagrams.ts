import { escapeHtml } from './html';
import {
  formatKeyLabel,
  type GamepadAction,
  type GamepadBindings,
  type GamepadScheme,
  type Keybinds,
} from './settings';

const GP_ACTION_SHORT: Record<GamepadAction, string> = {
  spot1: 'Spot Power 1',
  spot2: 'Spot Power 2',
  snap: 'Snap to Gary',
  restart: 'Restart',
  pause: 'Pause',
  requisition: 'Requisition',
};

function labelForButton(
  buttonIndex: number,
  bindings: GamepadBindings,
  fallback: string,
  extra?: string,
): { text: string; active: boolean } {
  for (const action of Object.keys(bindings) as GamepadAction[]) {
    if (bindings[action] === buttonIndex) {
      return { text: GP_ACTION_SHORT[action], active: true };
    }
  }
  if (extra) return { text: extra, active: false };
  return { text: fallback, active: false };
}

/** Live Heaven HR inline SVG controller diagram reflecting active preset & custom bindings. */
export function renderGamepadDiagram(scheme: GamepadScheme, bindings: GamepadBindings): string {
  const boundSet = new Set(Object.values(bindings));
  const isTrigger = scheme === 'trigger';
  const isSouthpaw = scheme === 'southpaw';

  const lt = labelForButton(6, bindings, '—');
  const lb = labelForButton(4, bindings, '—');
  const rt = isTrigger
    ? { text: 'Hold: Drag Gust', active: true }
    : labelForButton(7, bindings, '—');
  const rb = labelForButton(5, bindings, '—');
  const view = labelForButton(8, bindings, '—');
  const start = labelForButton(9, bindings, 'Pause');
  const btnY = labelForButton(3, bindings, '—');
  const btnB = labelForButton(1, bindings, !boundSet.has(1) ? 'Spot 2 / Back' : 'Back');
  const btnX = labelForButton(2, bindings, !boundSet.has(2) ? 'Spot 1' : '—');
  const btnA = labelForButton(0, bindings, 'Confirm');

  const lsLabel = isTrigger
    ? 'Aim / Drag Gust'
    : isSouthpaw
      ? 'Gust (Aim & Release)'
      : 'Aim Reticle';
  const rsLabel = isTrigger
    ? '—'
    : isSouthpaw
      ? 'Aim Reticle'
      : 'Gust (Aim & Release)';
  const rsActive = !isTrigger;

  const stroke = (active: boolean) => (active ? '#ffd447' : '#7ec8e3');
  const textFill = (active: boolean) => (active ? '#ffd447' : '#9db6cc');

  return `<svg class="settings-diagram-svg" viewBox="0 0 640 286" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <rect x="195" y="18" width="54" height="42" rx="14" fill="#2c3d55" stroke="${stroke(lt.active)}" stroke-width="2.4"/>
    <text x="222" y="44" text-anchor="middle" fill="${lt.active ? '#ffd447' : '#bce9f9'}" font-weight="800" font-size="13">LT</text>
    <rect x="391" y="18" width="54" height="42" rx="14" fill="#2c3d55" stroke="${stroke(rt.active)}" stroke-width="2.4"/>
    <text x="418" y="44" text-anchor="middle" fill="${rt.active ? '#ffd447' : '#bce9f9'}" font-weight="800" font-size="13">RT</text>

    <path d="M180 76 Q216 56 262 70 L256 86 Q216 76 184 90 Z" fill="#3b5372" stroke="${stroke(lb.active)}" stroke-width="2.4"/>
    <text x="220" y="79" text-anchor="middle" fill="#fff7e2" font-weight="800" font-size="12">LB</text>
    <path d="M460 76 Q424 56 378 70 L384 86 Q424 76 456 90 Z" fill="#3b5372" stroke="${stroke(rb.active)}" stroke-width="2.4"/>
    <text x="420" y="79" text-anchor="middle" fill="#fff7e2" font-weight="800" font-size="12">RB</text>

    <path d="M188 84 C235 70 405 70 452 84 C485 94 504 148 510 216 C514 256 486 272 460 262 C434 252 416 216 394 212 L246 212 C224 216 206 252 180 262 C154 272 126 256 130 216 C136 148 155 94 188 84 Z"
          fill="#141b28" stroke="#7ec8e3" stroke-width="2.8"/>

    <circle cx="222" cy="142" r="23" fill="#2c3d55" stroke="#ffd447" stroke-width="2.8"/>
    <circle cx="222" cy="142" r="14" fill="#1d2b3e" stroke="#ffd447" stroke-width="1.4"/>
    <text x="222" y="147" text-anchor="middle" fill="#ffd447" font-weight="800" font-size="13">LS</text>

    <g fill="#253348" stroke="#7ec8e3" stroke-width="1.9">
      <rect x="260" y="174" width="16" height="44" rx="4"/>
      <rect x="246" y="188" width="44" height="16" rx="4"/>
    </g>

    <circle cx="294" cy="132" r="9.5" fill="#2c3d55" stroke="${stroke(view.active)}" stroke-width="2"/>
    <circle cx="346" cy="132" r="9.5" fill="#2c3d55" stroke="${stroke(start.active)}" stroke-width="2"/>

    <circle cx="372" cy="194" r="23" fill="#2c3d55" stroke="${stroke(rsActive)}" stroke-width="2.8"/>
    <circle cx="372" cy="194" r="14" fill="#1d2b3e" stroke="${stroke(rsActive)}" stroke-width="1.4"/>
    <text x="372" y="199" text-anchor="middle" fill="${rsActive ? '#ffd447' : '#9db6cc'}" font-weight="800" font-size="13">RS</text>

    <g font-weight="800" font-size="12" text-anchor="middle">
      <circle cx="426" cy="114" r="12.5" fill="#2c3d55" stroke="${stroke(btnY.active)}" stroke-width="2.1"/>
      <text x="426" y="118" fill="${btnY.active ? '#ffd447' : '#bce9f9'}">Y</text>
      <circle cx="400" cy="140" r="12.5" fill="#2c3d55" stroke="${stroke(btnX.active)}" stroke-width="2.1"/>
      <text x="400" y="144" fill="${btnX.active ? '#ffd447' : '#bce9f9'}">X</text>
      <circle cx="452" cy="140" r="12.5" fill="#2c3d55" stroke="${stroke(btnB.active)}" stroke-width="2.1"/>
      <text x="452" y="144" fill="${btnB.active ? '#ffd447' : '#bce9f9'}">B</text>
      <circle cx="426" cy="166" r="12.5" fill="#253348" stroke="${stroke(btnA.active)}" stroke-width="2"/>
      <text x="426" y="170" fill="${btnA.active ? '#ffd447' : '#9db6cc'}">A</text>
    </g>

    <g stroke="#7ec8e3" stroke-width="1.6" fill="none" stroke-linecap="round">
      <polyline points="195,40 135,40"/>
      <polyline points="184,76 135,76"/>
      <polyline points="294,122 294,100 135,100" opacity="0.75"/>
      <polyline points="199,142 135,142"/>
      <polyline points="246,196 135,196"/>
      <polyline points="445,40 505,40"/>
      <polyline points="456,76 505,76"/>
      <polyline points="346,122 346,100 505,100"/>
      <polyline points="439,114 480,114 490,124 505,124"/>
      <polyline points="465,140 505,148"/>
      <polyline points="439,166 480,166 490,174 505,174"/>
      <polyline points="395,194 476,194 490,208 505,208"/>
    </g>

    <g font-size="12.5" font-weight="700" text-anchor="end">
      <text x="128" y="44" fill="${textFill(lt.active)}">${escapeHtml(lt.text)}</text>
      <text x="128" y="80" fill="${textFill(lb.active)}">${escapeHtml(lb.text)}</text>
      <text x="128" y="104" fill="${textFill(view.active)}">${escapeHtml(view.text)}</text>
      <text x="128" y="146" fill="#ffd447">${escapeHtml(lsLabel)}</text>
      <text x="128" y="200" fill="#9db6cc">Menu Nav</text>
    </g>
    <g font-size="12.5" font-weight="700" text-anchor="start">
      <text x="512" y="44" fill="${textFill(rt.active)}">${escapeHtml(rt.text)}</text>
      <text x="512" y="80" fill="${textFill(rb.active)}">${escapeHtml(rb.text)}</text>
      <text x="512" y="104" fill="${textFill(start.active)}">${escapeHtml(start.text)}</text>
      <text x="512" y="128" fill="${textFill(btnY.active)}">${escapeHtml(btnY.text)}</text>
      <text x="512" y="152" fill="${textFill(btnB.active)}">${escapeHtml(btnB.text)}</text>
      <text x="512" y="178" fill="${textFill(btnA.active)}">${escapeHtml(btnA.text)}</text>
      <text x="512" y="212" fill="${textFill(rsActive)}">${escapeHtml(rsLabel)}</text>
    </g>
  </svg>`;
}

interface KeySpec {
  id: string;
  label: string;
  x: number;
  y: number;
  w: number;
}

const KEY_ROWS: readonly KeySpec[] = [
  { id: 'escape', label: 'Esc', x: 38, y: 48, w: 34 },
  { id: '1', label: '1', x: 78, y: 48, w: 26 },
  { id: '2', label: '2', x: 108, y: 48, w: 26 },
  { id: '3', label: '3', x: 138, y: 48, w: 26 },
  { id: '4', label: '4', x: 168, y: 48, w: 26 },
  { id: '5', label: '5', x: 198, y: 48, w: 26 },
  { id: '6', label: '6', x: 228, y: 48, w: 26 },
  { id: '7', label: '7', x: 258, y: 48, w: 26 },
  { id: '8', label: '8', x: 288, y: 48, w: 26 },
  { id: '9', label: '9', x: 318, y: 48, w: 26 },
  { id: '0', label: '0', x: 348, y: 48, w: 26 },

  { id: 'tab', label: 'Tab', x: 38, y: 78, w: 38 },
  { id: 'q', label: 'Q', x: 82, y: 78, w: 26 },
  { id: 'w', label: 'W', x: 112, y: 78, w: 26 },
  { id: 'e', label: 'E', x: 142, y: 78, w: 26 },
  { id: 'r', label: 'R', x: 172, y: 78, w: 26 },
  { id: 't', label: 'T', x: 202, y: 78, w: 26 },
  { id: 'y', label: 'Y', x: 232, y: 78, w: 26 },
  { id: 'u', label: 'U', x: 262, y: 78, w: 26 },
  { id: 'i', label: 'I', x: 292, y: 78, w: 26 },
  { id: 'o', label: 'O', x: 322, y: 78, w: 26 },
  { id: 'p', label: 'P', x: 352, y: 78, w: 26 },

  { id: 'caps', label: 'Caps', x: 38, y: 108, w: 46 },
  { id: 'a', label: 'A', x: 90, y: 108, w: 26 },
  { id: 's', label: 'S', x: 120, y: 108, w: 26 },
  { id: 'd', label: 'D', x: 150, y: 108, w: 26 },
  { id: 'f', label: 'F', x: 180, y: 108, w: 26 },
  { id: 'g', label: 'G', x: 210, y: 108, w: 26 },
  { id: 'h', label: 'H', x: 240, y: 108, w: 26 },
  { id: 'j', label: 'J', x: 270, y: 108, w: 26 },
  { id: 'k', label: 'K', x: 300, y: 108, w: 26 },
  { id: 'l', label: 'L', x: 330, y: 108, w: 26 },

  { id: 'shift', label: 'Shift', x: 38, y: 138, w: 58 },
  { id: 'z', label: 'Z', x: 102, y: 138, w: 26 },
  { id: 'x', label: 'X', x: 132, y: 138, w: 26 },
  { id: 'c', label: 'C', x: 162, y: 138, w: 26 },
  { id: 'v', label: 'V', x: 192, y: 138, w: 26 },
  { id: 'b', label: 'B', x: 222, y: 138, w: 26 },
  { id: 'n', label: 'N', x: 252, y: 138, w: 26 },
  { id: 'm', label: 'M', x: 282, y: 138, w: 26 },

  { id: ' ', label: 'Space', x: 120, y: 168, w: 174 },
];

/** Live Heaven HR inline SVG Keyboard + Mouse diagram reflecting active keybinds & mouse swap. */
export function renderKeyboardMouseDiagram(keybinds: Keybinds, swapMousePowers: boolean): string {
  const spaceAlt = keybinds.boulder === 'f' && !Object.values(keybinds).includes(' ');
  const primarySet = new Set([keybinds.earth, keybinds.boulder, keybinds.restart]);
  const secondarySet = new Set(['escape', keybinds.pause, keybinds.mute, ...(spaceAlt ? [' '] : [])]);

  const keysSvg = KEY_ROWS.map((k) => {
    const isPrimary = primarySet.has(k.id);
    const isSecondary = !isPrimary && secondarySet.has(k.id);
    const fill = isPrimary ? '#ffd447' : isSecondary ? '#3b5372' : '#1e293d';
    const stroke = isPrimary ? '#fff7e2' : isSecondary ? '#7ec8e3' : '#4a6484';
    const textFill = isPrimary ? '#2a211d' : isSecondary ? '#bce9f9' : '#7089a6';
    const label = k.id === ' ' && spaceAlt ? 'Space (Alt Spot 2)' : k.label;
    return `<rect x="${k.x}" y="${k.y}" width="${k.w}" height="24" rx="5" fill="${fill}" stroke="${stroke}" stroke-width="${isPrimary || isSecondary ? 1.8 : 1.2}"/>` +
      `<text x="${k.x + k.w / 2}" y="${k.y + 16}" text-anchor="middle" fill="${textFill}" font-weight="700" font-size="10.5">${escapeHtml(label)}</text>`;
  }).join('');

  const rmbLabel = swapMousePowers ? 'Spot 2' : 'Spot 1';
  const mmbLabel = swapMousePowers ? 'Spot 1' : 'Spot 2';

  return `<svg class="settings-diagram-svg" viewBox="0 0 640 250" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <rect x="26" y="36" width="368" height="168" rx="12" fill="#141b28" stroke="#7ec8e3" stroke-width="2.2"/>
    ${keysSvg}

    <g font-size="11.5" font-weight="700">
      <text x="30" y="226" fill="#ffd447">Spot 1: ${escapeHtml(formatKeyLabel(keybinds.earth))}</text>
      <text x="128" y="226" fill="#ffd447">Spot 2: ${escapeHtml(formatKeyLabel(keybinds.boulder))}${spaceAlt ? ' / Space' : ''}</text>
      <text x="278" y="226" fill="#ffd447">Restart: ${escapeHtml(formatKeyLabel(keybinds.restart))}</text>
      <text x="30" y="244" fill="#bce9f9">Pause: Esc / ${escapeHtml(formatKeyLabel(keybinds.pause))}</text>
      <text x="176" y="244" fill="#bce9f9">Mute: ${escapeHtml(formatKeyLabel(keybinds.mute))}</text>
    </g>

    <g transform="translate(476, 48)">
      <rect x="0" y="0" width="84" height="132" rx="40" fill="#141b28" stroke="#7ec8e3" stroke-width="2.4"/>
      <line x1="42" y1="0" x2="42" y2="56" stroke="#7ec8e3" stroke-width="2"/>
      <line x1="0" y1="56" x2="84" y2="56" stroke="#7ec8e3" stroke-width="2"/>
      <path d="M40 3 L40 54 L3 54 L3 38 C3 16 18 3 40 3 Z" fill="#ffd44740"/>
      <rect x="35" y="15" width="14" height="28" rx="7" fill="#3b5372" stroke="#ffd447" stroke-width="2"/>
      <text x="21" y="35" text-anchor="middle" fill="#ffd447" font-weight="800" font-size="11">LMB</text>
      <text x="63" y="35" text-anchor="middle" fill="#bce9f9" font-weight="800" font-size="11">RMB</text>
    </g>

    <g font-size="12" font-weight="700" text-anchor="middle">
      <text x="518" y="204" fill="#ffd447">LMB Drag: Gust</text>
      <text x="518" y="222" fill="#bce9f9">RMB: ${rmbLabel} · MMB: ${mmbLabel}</text>
    </g>
  </svg>`;
}
