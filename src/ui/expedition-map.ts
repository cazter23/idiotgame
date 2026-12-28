import { DEFAULT_CAMPAIGN_ID, type CampaignId } from '../sim/campaigns';

export interface ExpeditionMapDef {
  readonly camps: Record<string, [number, number]>;
  readonly svg: () => string;
}

// Coordinates are shared by the ink trail and the accessible HTML trail markers.
export const camps: Record<string, [number, number]> = {
  tutorial: [149, 471], 'mt-blunder': [344, 333], 'mt-wipeout': [164, 170],
  'mt-sizzle': [514, 173], 'mt-mirage': [638, 432], 'mt-audacity': [698, 126],
};

const grove = (x: number, y: number, snowy = false) =>
  [[0,0,1],[23,-12,.72],[40,9,1.12],[13,14,.8]].map(([dx,dy,k]) =>
    `<g transform="translate(${x+dx} ${y+dy}) scale(${k})">
      <ellipse rx="14" ry="5" fill="#13465b" opacity=".22" stroke="none"/>
      <path d="M0 0v-18" stroke="#64422d" stroke-width="6"/>
      <path fill="${snowy?'#5687ad':'#157858'}" d="M0-49 12-27H7L17-9Q0-4-17-9L-7-27H-12Z"/>
      <path fill="${snowy?'white':'#80d742'}" stroke="none" d="M0-46 9-29 1-32-9-29Z M-5-26-1-27-5-13-13-11Z"/>
    </g>`).join('');

function peak(x:number, y:number, scale:number, light:string, shade:string) {
  return `<g transform="translate(${x} ${y}) scale(${scale})">
    <path fill="${light}" d="M-107 0-52-69-41-72-5-148 5-148 47-88 55-86 107 0Q21 23-107 0Z"/>
    <path fill="${shade}" stroke="none" d="M1-145 46-85 54-83 104-1 50 5 15-46 24-13-14-6-6-93Z"/>
    <path fill="#fffdf1" d="M-47-72-5-148H5L47-88 66-67 31-77 28-60 2-87-10-53-16-79-41-63Z"/>
    <path fill="#acf1ff" stroke="none" d="M3-145 41-91 25-96 26-71 9-99Z"/>
    <path stroke="#fff" opacity=".55" d="M-56-55-81-20m35-22-7 11M-40-24l18-29"/>
  </g>`;
}

export function expeditionMap() {
  const route = 'M149 471C85 400 298 440 344 333S42 302 164 170S380 52 514 173S752 206 638 432C708 355 752 246 698 126';
  return `<svg viewBox="0 0 800 600" preserveAspectRatio="none" aria-hidden="true" class="expedition-art"
    stroke="#22334a" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" fill="none">
    <defs>
      <linearGradient id="sea" x2="0" y2="1"><stop stop-color="#51cbf2"/><stop offset="1" stop-color="#16a5cf"/></linearGradient>
      <linearGradient id="land" x2=".3" y2="1"><stop stop-color="#b1e5ac"/><stop offset="1" stop-color="#82cf49"/></linearGradient>
      <pattern id="ripples" width="100" height="83" patternUnits="userSpaceOnUse">
        <path d="M9 18q7 6 14 0 7 6 14 0m14 40h29m-19 7h8" stroke="white" opacity=".5"/>
      </pattern>
      <path id="isle" d="M37 183Q9 125 80 110L202 65 345 81 432 63 576 75Q690 103 664 206L733 268Q803 298 755 349L774 411Q806 495 664 510L553 480Q511 517 434 486L322 529 216 518Q90 584 43 510L21 435Q7 395 82 369L66 316Q-4 281 53 244Z"/>
    </defs>
    <rect width="800" height="600" fill="url(#sea)"/><rect width="800" height="600" fill="url(#ripples)"/>
    <use href="#isle" stroke="#88f7eb" stroke-width="29" transform="translate(0 12)"/>
    <use href="#isle" fill="#b07446" transform="translate(0 14)"/>
    <use href="#isle" fill="url(#land)"/>
    <path fill="#bdf7ff" d="M37 183Q9 125 80 110L202 65 345 81 381 139Q355 231 284 212T167 270L53 244Z"/>
    <path fill="#ffbc56" d="M393 132 432 63 576 75Q690 103 664 206L605 240 490 202 441 232Z"/>
    <path d="M168 195Q280 246 158 294T250 365Q387 379 349 447T349 521" stroke="#f8ffff" stroke-width="27"/>
    <path d="M168 195Q280 246 158 294T250 365Q387 379 349 447T349 521" stroke="#40c6ed" stroke-width="19"/>
    <path fill="#ffe080" d="M544 276Q575 225 673 214L733 268Q803 298 755 349L774 411Q806 495 664 510L553 480 493 421Z"/>
    <path fill="#f1a347" stroke="none" d="M525 428Q563 302 670 287L617 395Q715 344 756 390L640 473Z"/>
    ${peak(94,155,.73,'#92c6ea','#438add')}${peak(236,150,.86,'#68cde6','#2a87c0')}
    ${peak(162,170,1.05,'#77c4ff','#4776c0')}${grove(45,209,true)}${grove(255,195,true)}
    <path fill="#79435d" d="M409 163Q465 134 478 65L551 64Q566 133 617 162Q516 195 409 163Z"/>
    <path fill="#482a4c" stroke="none" d="M519 67H548Q565 135 610 161L552 168Z"/>
    <path fill="#ff522f" d="M455 126Q475 86 478 65H551L583 141 550 117 541 92 528 128 507 95 479 155 490 98Z"/>
    <ellipse cx="515" cy="65" rx="37" ry="10" fill="#ffdb34"/>
    <path class="lava-sparks" fill="#ff823a" d="M501 58Q502 39 481 29Q505 25 510 57ZM522 56Q526 24 559 20Q535 35 533 55Z M514 31l-7-17 12 3Z"/>
    ${peak(325,305,.98,'#9e90c6','#625899')}${peak(383,326,.79,'#8983c1','#514884')}
    <path fill="#707198" d="M264 202Q238 169 278 163Q301 132 333 158Q391 149 385 198Z"/>
    <path fill="#ffdf45" d="M310 189 292 217H310L302 239 339 204H322L335 189Z"/>
    ${grove(254,312)}${grove(420,327)}${grove(358,458)}
    <path fill="#49983e" d="M42 423Q87 282 185 402Q227 336 294 446Z"/>
    <path fill="#bcf04f" d="M35 470Q149 260 267 470Q156 496 35 470Z"/>
    <path fill="#fff5b0" d="M513 419 600 271 674 415Z"/><path fill="#ea8c43" d="M600 271 674 415 594 417Z"/>
    <path fill="#fff2ab" d="M610 419 694 301 757 420Z"/><path fill="#e69249" d="M694 301 757 420 688 419Z"/>
    <ellipse cx="694" cy="441" rx="42" ry="13" fill="#4cd9d7"/>
    ${grove(41,457)}${grove(240,467)}${grove(468,460)}
    <g stroke="#1a7450" stroke-width="10"><path d="M710 433v-42m0 22q20 0 17-21m-17 12q-14 0-13-14M559 389v-32m0 17q-14 0-11-15"/></g>
    <!-- Planks and rope rails span the meltwater. -->
    <g transform="translate(186 271) rotate(-27)">
      <rect x="-14" y="-30" width="28" height="60" fill="#ebb46f" rx="2"/>
      <path stroke="#865337" d="M-13-20H13M-13-10H13M-13 0H13M-13 10H13M-13 20H13"/>
      <path d="M-16-31Q-9 0-16 31M16-31Q9 0 16 31"/>
      <path stroke="#6d4025" stroke-width="6" d="M-16-29v-9m32 9v-9m-32 70V22m32 10V22"/>
    </g>
    <!-- Camp, wildflowers and a windsock. -->
    <g transform="translate(267 511) rotate(-5)">
      <ellipse rx="45" ry="7" fill="#487736" opacity=".45" stroke="none"/>
      <path fill="#ff9040" d="M-36 0-14-37H18L40 0Z"/>
      <path fill="#ffe573" d="M-36 0-14-37 9 0Z"/>
      <path fill="#692d34" d="M-24 0-13-21-4 0Z"/>
      <path d="M17-37V-67"/><path fill="#ff5439" d="M18-66 44-60 17-51Z"/>
    </g>
    <g stroke="#487736" stroke-width="2">
      ${[[98,521],[120,511],[209,523],[405,407],[450,372],[475,392],[51,331],[72,311]].map(([x,y]) =>
        `<g transform="translate(${x} ${y})"><path d="M0 0v-8M0 0l6-5"/><circle cy="-10" r="5" fill="#fff"/><circle cy="-10" r="2.5" fill="#ffca28" stroke="none"/></g>`
      ).join('')}
    </g>
    <g stroke="#532b3e" fill="#ff7841">
      <path d="m588 142 27 7 10 16 21 6-24 3-13-17-14-2Z"/>
      <path fill="#ae4752" d="m566 111 29-8 17 9-9 8-20-6Z"/>
    </g>
    <path d="m301 169 10 5m26-5-10 5m-14 12q6-7 12 0" stroke-width="4"/>
    <g transform="translate(76 79)">
      <path d="M-92-27Q-33-16 60-35M0-20v12"/>
      <rect x="-17" y="-9" width="34" height="26" rx="6" fill="#ff5154"/>
      <path d="M-16 1H16V-5H-16Z" fill="#fff5d9"/>
    </g>
    <path stroke="#fff" stroke-width="4" d="M670 456q16 4 32 0m-22 8h12M411 566h20m28 0h18"/>
    <g transform="translate(744 542) scale(.78)"><circle r="44" fill="#fff8db"/><circle r="36" stroke-dasharray="1 8"/>
      <path d="M0-50 10 0 0 50-10 0Z" fill="#fff"/><path fill="#ef4933" d="M0-50 10 0H-10Z"/><circle r="5" fill="#ffdd39"/></g>
    <!-- Floating Celestial Sky Campus (Mt. Audacity) rising in golden clouds above the pyramids -->
    <g transform="translate(698 126)">
      <ellipse cx="0" cy="24" rx="76" ry="22" fill="#fffaf0"/>
      <ellipse cx="-42" cy="14" rx="34" ry="18" fill="#ffffff"/>
      <ellipse cx="42" cy="14" rx="36" ry="18" fill="#ffffff"/>
      <ellipse cx="0" cy="8" rx="48" ry="20" fill="#fffdf7"/>
      <path fill="#f7f2e6" d="M-38 8V-30H38V8Z"/>
      <path fill="#ffe066" d="M-46-30Q0-64 46-30Z"/>
      <path stroke="#d6a536" stroke-width="3" d="M-24 6V-28M0 6V-28M24 6V-28"/>
      <circle cx="0" cy="-64" r="14" fill="#fff294"/>
      <circle cx="0" cy="-64" r="22" stroke="#ffe066" stroke-dasharray="5 6"/>
    </g>
    <path d="${route}"
      stroke="#fff5c4" stroke-width="10"/>
    <path d="${route}"
      stroke="#522e29" stroke-width="5" stroke-dasharray="4 13"/>
    <g transform="translate(455 543) rotate(-7)"><path fill="#ad6234" d="M-34 0H34L18 16H-18Z"/>
      <path d="M0-43V0M-2-41-26-6H-2Z" fill="#fff6df"/><path d="M5-30 25-6H5Z" fill="#ff6040"/></g>
  </svg>`;
}

const EXPEDITION_MAPS: Readonly<Record<CampaignId, ExpeditionMapDef>> = {
  [DEFAULT_CAMPAIGN_ID]: { camps, svg: expeditionMap },
};

export function getExpeditionMap(campaignId: CampaignId = DEFAULT_CAMPAIGN_ID): ExpeditionMapDef {
  return EXPEDITION_MAPS[campaignId] ?? EXPEDITION_MAPS[DEFAULT_CAMPAIGN_ID];
}
