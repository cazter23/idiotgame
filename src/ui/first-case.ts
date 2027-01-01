import { LEVELS } from '../sim/level';
import { STORY_CASE_IDS, STORY_FILMS_BY_CASE, type StoryCaseId } from '../sim/story-state';
import { DISCOVERIES } from '../sim/story-discoveries';
import type { CinematicRegistry } from '../cinematics/registry';
import type { CareerStore } from './career-store';
import { CASE_NOTES, DOCUMENTS, PERSONNEL, caseEntered, documentAvailable, filmAvailable, filmRequiresClear } from './archive-content';
import { archivePortrait, reelIllustration } from './archive-art';
import { renderLevelPoster } from './level-posters';
import { formatClimbTime, formatSprintTime, courseRevision, isCurrentCourseRevision, type RecordsByLevel, type SprintRecordsByLevel } from './run-records';
import { getSummitPhoto } from './summit-photos';
import './first-case.css';

const SECTIONS = ['Case Files', 'Field Footage', 'Personnel', 'Incident Documents'] as const;
type Section = typeof SECTIONS[number];

const levels = STORY_CASE_IDS.map(id => LEVELS.find(level => level.id === id)!);
const numberOf = (id: StoryCaseId) => String(STORY_CASE_IDS.indexOf(id) + 1).padStart(3, '0');
const levelName = (id: StoryCaseId) => levels[STORY_CASE_IDS.indexOf(id)].name;
const documentIds = (id: StoryCaseId) => Object.keys(DOCUMENTS).filter(key => key.startsWith('doc-' + numberOf(id)));
const shortCaseLabel = (name: string) => name.replace(/^Sunny\s+/, '');
const shortPersonLabel = (id: string, name: string) => {
  switch (id) {
    case 'guardian': return 'You';
    case 'sun': return 'Sun';
    case 'auditor': return 'Auditor';
    case 'reception': return 'Intake';
    case 'marmot': return 'Marmot';
    default: return name;
  }
};

export function openArchives(
  career: CareerStore,
  registry: CinematicRegistry,
  records: RecordsByLevel,
  sprint: SprintRecordsByLevel,
  replay: (ids: readonly string[], done: (failed?: boolean, cancelled?: boolean) => void) => void,
  paperCue: () => void,
  { drawing, leaflet, snapshot }: Record<'drawing' | 'leaflet' | 'snapshot', (ctx: CanvasRenderingContext2D) => void>,
) {
  const snapshotState = career.value;
  const cleared = (id: StoryCaseId) => snapshotState.campaignClears.includes(id);
  const entered = (id: StoryCaseId) => caseEntered(snapshotState, id);
  const available = (id: StoryCaseId, key: string) => documentAvailable(snapshotState, id, key);
  const allAvailableDocs = () => STORY_CASE_IDS.flatMap(id => documentIds(id).filter(key => available(id, key)));
  const films = STORY_CASE_IDS.flatMap(id => {
    const planned = STORY_FILMS_BY_CASE[id];
    return planned.map(key => ({
      id,
      key,
      meta: registry.getMeta(key),
      unlocked: filmAvailable(snapshotState, id, key, registry.has(key)),
      isClosing: filmRequiresClear(id, key),
    }));
  });
  const playable = films.filter(film => film.meta && film.unlocked).map(film => film.key);
  const personnelAvailable = (person: typeof PERSONNEL[number]) => !person.after || cleared(person.after);

  let section: Section = 'Case Files';
  let selectedCase: StoryCaseId = [...STORY_CASE_IDS].reverse().find(entered) ?? 'tutorial';
  let personId = 'gary';
  let documentView: { key: string; returnFocus: string; scroll: number } | undefined;
  let photoUrl: string | undefined;
  let replaying = false;

  const file = document.createElement('dialog');
  const origin = document.activeElement;
  file.className = 'first-case';
  file.setAttribute('aria-labelledby', 'archive-title');
  file.innerHTML = `
    <header class="archive-mast">
      <div class="archive-mast-row">
        <span class="archive-stamp-mark" aria-hidden="true">✦ Heaven HR</span>
        <h2 id="archive-title" class="archive-mast-title">Case Archives</h2>
        <span class="archive-mast-sub">Internal Records · Box 04</span>
        <button class="archive-close" type="button" aria-label="Return to desk">Close ×</button>
      </div>
      <nav class="archive-tabs" aria-label="Archive sections"></nav>
    </header>
    <div class="archive-body" role="region" aria-label="Archive contents"></div>`;
  document.body.append(file);

  const select = <T extends HTMLElement = HTMLElement>(q: string) => file.querySelector<T>(q)!;
  const tabs = select('.archive-tabs');
  const body = select('.archive-body');
  const close = select<HTMLButtonElement>('.archive-close');

  const btn = (key: string, label: string, extra = '') =>
    `<button type="button" data-key="${key}" ${extra}>${label}</button>`;
  const focus = (key: string) => file.querySelector<HTMLElement>(`[data-key="${key}"]`)?.focus({ preventScroll: true });
  const caseInfo = () => levels[STORY_CASE_IDS.indexOf(selectedCase)];
  const countAvailable = (cases: readonly StoryCaseId[]) =>
    cases.flatMap(id => documentIds(id).filter(key => available(id, key))).length;
  const unreadCount = (keys: readonly string[]) =>
    keys.filter(key => !career.story.readDocuments.includes(key)).length;
  const forgetPhoto = () => {
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    photoUrl = undefined;
  };

  function caseStripHtml() {
    return `<nav class="archive-case-strip" aria-label="Case index">${levels.map((level, i) => {
      const id = STORY_CASE_IDS[i];
      const mark = cleared(id) ? '✓' : entered(id) ? '•' : '◇';
      const label = cleared(id) ? 'Case closed' : entered(id) ? 'Active' : 'Sealed';
      const stateCls = cleared(id) ? ' is-closed' : entered(id) ? ' is-active' : '';
      return btn(
        id,
        `<span class="archive-case-num">${numberOf(id)}</span><span class="archive-case-lbl">${shortCaseLabel(level.name)}</span><span class="archive-case-mark" aria-label="${label}">${mark}</span>`,
        `class="archive-case-pill${stateCls}" aria-pressed="${id === selectedCase}"`,
      );
    }).join('')}</nav>`;
  }

  function dossier() {
    const id = selectedCase;
    const level = caseInfo();
    const [history, assessment] = CASE_NOTES[id];
    const best = records[id];
    const race = sprint[id];
    const isCleared = cleared(id);
    const isEntered = entered(id);
    const briefingVisible = id === 'tutorial' || isEntered;
    const entries = Object.entries(DISCOVERIES).filter(([, entry]) => entry.caseId === id);
    const foundCount = entries.filter(([key]) => snapshotState.story.discoveries.includes(key)).length;

    const landmarkRows = entries.map(([key, entry]) => {
      const found = snapshotState.story.discoveries.includes(key);
      const label = found ? entry.landmark : (entry.hint && isEntered ? entry.hint : 'Unsurveyed field landmark');
      return `<li class="archive-lm-row"><span class="archive-lm-dot${found ? '' : ' is-off'}" aria-hidden="true">${found ? '✓' : '◇'}</span><span>${label}</span></li>`;
    }).join('');

    const docCards = documentIds(id).map(key => {
      const discovery = Object.values(DISCOVERIES).find(entry => entry.documentId === key);
      if (available(id, key)) {
        const doc = DOCUMENTS[key];
        const isUnread = unreadCount([key]) > 0;
        return btn(
          key,
          `<div class="archive-doc-mini-copy"><strong>${doc.title}</strong><small>${doc.style.toUpperCase()} · ${doc.mark}</small></div>${isUnread ? '<span class="archive-badge-new">New</span>' : '<span class="archive-doc-arrow" aria-hidden="true">›</span>'}`,
          `class="archive-doc-mini" data-style="${doc.style}"`,
        );
      }
      const note = !discovery ? 'Clear case to release'
        : discovery.hint ? (isEntered ? discovery.hint : 'Find on casual climb') : 'Not yet surveyed';
      return `<div class="archive-doc-mini is-locked" title="${note}"><div class="archive-doc-mini-copy"><strong>${discovery ? 'Undiscovered document' : 'Sealed case document'}</strong><small>${note}</small></div><span aria-hidden="true">◇</span></div>`;
    }).join('');

    const bestsHtml = best || race
      ? `<div class="archive-bests">
          ${best ? `<div class="archive-best-cell"><small>${isCurrentCourseRevision(best, courseRevision(id)) ? 'Best Time' : 'Archived'}</small><strong>${formatClimbTime(best.fastestMs)}</strong></div>
            <div class="archive-best-cell"><small>Deaths</small><strong>${best.fewestDeaths}</strong></div>` : ''}
          ${race ? `<div class="archive-best-cell"><small>${isCurrentCourseRevision(race, courseRevision(id)) ? 'Sprint' : 'Sprint Arc.'}</small><strong>${formatSprintTime(race.fastestMs)}</strong></div>` : ''}
        </div>`
      : `<div class="archive-best-cell archive-status-cell"><small>Assignment Status</small><strong>${isEntered ? 'In progress' : 'Awaiting entry'}</strong></div>`;

    const briefText = isEntered
      ? history
      : briefingVisible
        ? (level.caseFile?.brief ?? level.subtitle)
        : 'Briefing and route history remain sealed until this casual assignment is entered.';

    body.innerHTML = `${caseStripHtml()}
      <div class="archive-cf-spread">
        <aside class="archive-cf-left">
          <figure class="archive-polaroid">
            ${briefingVisible ? renderLevelPoster(level) : '<div class="archive-sealed-cover" aria-hidden="true">✦</div>'}
            <figcaption><span>${isCleared ? 'Route survey' : briefingVisible ? 'Active survey' : 'Sealed'}</span><span>CASE ${numberOf(id)}</span></figcaption>
          </figure>
          ${bestsHtml}
          <div class="archive-landmarks-wrap">
            <div class="archive-section-lbl">Landmark survey (${foundCount}/${entries.length})</div>
            <ul class="archive-landmarks">${landmarkRows}</ul>
          </div>
        </aside>
        <section class="archive-cf-right">
          <div class="archive-cf-head">
            <div>
              <div class="archive-kicker">CASE #${numberOf(id)} · ${isCleared ? 'CLOSED FILE' : isEntered ? 'ACTIVE ASSIGNMENT' : 'AWAITING ASSIGNMENT'}</div>
              <h3 class="archive-title-lg">${level.name}</h3>
            </div>
            <div class="archive-case-stamp${isCleared ? '' : ' is-active'}">${isCleared ? 'CASE CLOSED' : isEntered ? 'ACTIVE' : 'SEALED'}</div>
          </div>
          <div class="archive-cf-copy-grid">
            <div>
              <div class="archive-section-lbl">${isEntered ? 'Route history & brief' : 'Assignment brief'}</div>
              <p class="archive-copy">${briefText}</p>
            </div>
            ${isCleared
              ? `<aside class="archive-sticky"><small>GARY’S ASSESSMENT</small><span>“${assessment}”</span></aside>`
              : `<aside class="archive-sticky is-pending"><small>GARY’S ASSESSMENT</small><span>Pending summit…</span></aside>`}
          </div>
          ${briefingVisible && (level.caseFile?.hazards?.length ?? 0) > 0
            ? `<div><div class="archive-section-lbl">Hazard forecast</div><ul class="archive-hazards">${level.caseFile!.hazards.map(h => `<li>${h}</li>`).join('')}</ul></div>`
            : ''}
          <div class="archive-docs-block">
            <div class="archive-section-lbl">Attached papers (${countAvailable([id])}/4)</div>
            <div class="archive-doc-grid">${docCards}</div>
          </div>
        </section>
      </div>`;

    if (!isCleared) return;
    const figure = body.querySelector('figure')!;
    void getSummitPhoto(id).then(blob => {
      if (!blob || !file.isConnected || !figure.isConnected) return;
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.alt = 'Gary at the summit on your first clear';
      img.onload = () => {
        if (!figure.isConnected) { URL.revokeObjectURL(url); return; }
        forgetPhoto();
        photoUrl = url;
        const cap = figure.querySelector('figcaption')!;
        cap.innerHTML = `<span>First-clear photo</span><span>CASE ${numberOf(id)}</span>`;
        figure.replaceChildren(img, cap);
      };
      img.onerror = () => URL.revokeObjectURL(url);
      img.src = url;
    });
  }

  function footage() {
    const implementedTotal = films.filter(f => f.meta).length;
    const reelCards = films.map(f => {
      const mName = levelName(f.id);
      if (!f.meta || !f.unlocked) {
        return `<div class="archive-reel is-locked">
          <div class="archive-reel-frame">
            <span class="archive-reel-locked" aria-hidden="true">◇</span>
            <span class="archive-reel-code">${f.key}</span>
          </div>
          <div class="archive-reel-meta">
            <strong>Sealed reel</strong>
            <small>${f.isClosing ? 'Release on clear' : 'Release on entry'}</small>
          </div>
        </div>`;
      }
      const title = f.key === '006C' ? 'One Last Miracle' : f.meta.title;
      return btn(
        f.key,
        `<div class="archive-reel-frame">
          ${reelIllustration(f.key)}
          <span class="archive-reel-code">${f.key}</span>
          <span class="archive-reel-dur">~${Math.round(f.meta.duration)}s</span>
          <span class="archive-reel-pip" aria-hidden="true"><span>▶</span></span>
        </div>
        <div class="archive-reel-meta">
          <strong>${title}</strong>
          <small>${mName}</small>
        </div>`,
        `class="archive-reel" aria-label="Replay ${title}"`,
      );
    }).join('');

    body.innerHTML = `<div class="archive-ff-wrap">
      <div class="archive-ff-toolbar">
        <div>
          <h3>Field Footage</h3>
          <span class="archive-ff-meta">Projection Room · ${playable.length} of ${implementedTotal} reels available</span>
        </div>
        ${playable.length ? btn('playlist', `<span class="archive-ticket-stub" aria-hidden="true">▶</span><span class="archive-ticket-label">Play all · ${playable.length} reels</span>`, 'class="archive-play-all" aria-label="Play all available reels"') : ''}
      </div>
      <div class="archive-ff-grid">
        ${reelCards}
        <div class="archive-reel-summary">
          <strong>${playable.length}/${implementedTotal}</strong>
          <small>Reels<br/>Available</small>
        </div>
      </div>
    </div>`;
  }

  function personnel() {
    const person = PERSONNEL.find(entry => entry.id === personId)!;
    const isOpen = personnelAvailable(person);
    const s = snapshotState;
    const guardian = person.id === 'guardian';

    const strip = `<nav class="archive-person-strip" aria-label="Personnel index">${PERSONNEL.map((entry, i) => {
      const ok = personnelAvailable(entry);
      return btn(
        entry.id,
        `<span class="archive-person-avatar">${ok ? archivePortrait(entry.id) : '<span aria-hidden="true">◇</span>'}</span><span>${ok ? shortPersonLabel(entry.id, entry.name) : `Sealed ${i + 1}`}</span>`,
        `class="archive-person-chip" aria-pressed="${entry.id === personId}"`,
      );
    }).join('')}</nav>`;

    const badgeId = String(PERSONNEL.findIndex(entry => entry.id === person.id) + 101);
    const badgeHtml = `<aside class="archive-per-left">
      <div class="archive-id-badge">
        <div class="archive-id-slot" aria-hidden="true"></div>
        <div class="archive-id-top"><span>HEAVEN HR</span><span>${isOpen ? `ID #${badgeId}` : 'SEALED'}</span></div>
        <div class="archive-id-art">${isOpen ? archivePortrait(person.id) : '<span aria-hidden="true">?</span>'}</div>
        <div class="archive-id-name">${isOpen ? person.name : 'Redacted'}</div>
        <div class="archive-id-sub">${isOpen ? (guardian ? 'Identity protected' : person.dept) : 'Clearance required'}</div>
      </div>
    </aside>`;

    let infoHtml: string;
    if (!isOpen) {
      infoHtml = `<div class="archive-kicker">CLEARANCE REQUIRED</div>
        <h3 class="archive-title-lg">Sealed personnel record</h3>
        <p class="archive-copy">Additional personnel records open as you close campaign cases.</p>
        <p class="archive-redacted" aria-hidden="true">████████ █████<br/>████ █████████████<br/>████████████</p>`;
    } else {
      const notes = person.notes.filter(([id]) => cleared(id));
      const receptionNote = person.id === 'reception'
        ? `<div class="archive-note-card"><b>Intake Desk · ${s.totalDeaths} Deaths</b>“${s.totalDeaths >= 100 ? 'I’ve kept your chair.' : s.totalDeaths >= 1 ? 'Afternoon, Gary.' : 'Please take a number.'}”</div>`
        : '';
      const guardianStats = guardian
        ? `<div class="archive-punch-wrap">
            <div class="archive-section-lbl">${cleared('mt-audacity') ? 'Permanent employee · Career punch card' : 'Career punch card'}</div>
            <dl class="archive-punch-grid">
              <div><dt>Rank</dt><dd>${career.getRank().title}</dd></div>
              <div><dt>Status</dt><dd>${cleared('mt-audacity') ? 'Permanent' : 'Active'}</dd></div>
              <div><dt>Cases</dt><dd>${s.campaignClears.length} / ${STORY_CASE_IDS.length}</dd></div>
              <div><dt>Citations</dt><dd>${s.unlockedCitations.length}</dd></div>
              <div><dt>Gold Stars</dt><dd>${s.goldStars}</dd></div>
              <div><dt>Deaths</dt><dd>${s.totalDeaths}</dd></div>
              <div><dt>Clutch Saves</dt><dd>${s.totalClutchSaves}</dd></div>
              <div><dt>Shrines</dt><dd>${s.totalShrines}</dd></div>
            </dl>
          </div>`
        : '';
      const addendaHtml = notes.length || receptionNote
        ? `<div class="archive-notes-grid">${notes.map(([cid, note]) => `<div class="archive-note-card"><b>Case ${numberOf(cid)} Addendum</b>${note}</div>`).join('')}${receptionNote}</div>`
        : '';
      infoHtml = `<div>
          <div class="archive-kicker">${person.dept}</div>
          <h3 class="archive-title-lg">${person.name}</h3>
        </div>
        <aside class="archive-observation"><small>ADMINISTRATIVE OBSERVATION</small><p>${person.observation}</p></aside>
        <div class="archive-per-two">
          <div><div class="archive-section-lbl">Assignment</div><p class="archive-copy">${person.role}</p></div>
          <div><div class="archive-section-lbl">Known contacts</div><p class="archive-copy">${person.relationship}</p></div>
        </div>
        ${guardianStats}
        ${addendaHtml}`;
    }

    body.innerHTML = `<div class="archive-per-wrap">${strip}<div class="archive-per-spread">${badgeHtml}<section class="archive-per-right">${infoHtml}</section></div></div>`;
  }

  function documentsOverview() {
    const openKeys = allAvailableDocs();
    const total = Object.keys(DOCUMENTS).length;
    const pct = Math.round((openKeys.length / total) * 100);
    const folders = STORY_CASE_IDS.map((id, i) => {
      const list = documentIds(id);
      const found = list.filter(key => available(id, key)).length;
      const rows = list.map(key => {
        const discovery = Object.values(DISCOVERIES).find(entry => entry.documentId === key);
        if (available(id, key)) {
          const doc = DOCUMENTS[key];
          const isUnread = unreadCount([key]) > 0;
          return btn(
            key,
            `<strong>${doc.title}</strong>${isUnread ? '<span class="archive-badge-new">New</span>' : `<span class="archive-slot-kind">${doc.style}</span>`}`,
            `class="archive-slot-btn" data-style="${doc.style}"`,
          );
        }
        const tip = !discovery ? 'Complete the casual assignment to release this file.'
          : discovery.hint ? (entered(id) ? discovery.hint : 'Available on a casual climb.') : 'Field evidence not yet surveyed.';
        return `<div class="archive-slot-btn is-locked" title="${tip}"><strong>${discovery ? 'Undiscovered' : 'Sealed case file'}</strong><span class="archive-slot-kind" aria-hidden="true">◇</span></div>`;
      }).join('');

      return `<section class="archive-folder-box">
        <div class="archive-folder-head"><strong>${numberOf(id)} · ${levels[i].name}</strong><span>${found}/4</span></div>
        <div class="archive-folder-slots">${rows}</div>
      </section>`;
    }).join('');

    body.innerHTML = `<div class="archive-docs-wrap">
      <div class="archive-docs-head">
        <h3>Incident Documents</h3>
        <div class="archive-docs-progress">
          <span>${openKeys.length} / ${total} Filed</span>
          <div class="archive-docs-meter" aria-hidden="true"><i style="width:${pct}%"></i></div>
        </div>
      </div>
      <div class="archive-docs-grid6">${folders}</div>
    </div>`;
  }

  function renderDocumentViewer(key: string) {
    const doc = DOCUMENTS[key];
    const openKeys = allAvailableDocs();
    const idx = openKeys.indexOf(key);
    const hasCycle = openKeys.length > 1 && idx >= 0;
    const prevKey = hasCycle ? openKeys[(idx - 1 + openKeys.length) % openKeys.length] : '';
    const nextKey = hasCycle ? openKeys[(idx + 1) % openKeys.length] : '';
    const illustrated = key.startsWith('doc-001');

    body.innerHTML = `<div class="archive-doc-viewer">
      <div class="archive-doc-nav">
        ${btn('back-document', '‹ Index', 'class="archive-pill-btn"')}
        ${hasCycle ? `<div class="archive-doc-pager">
          <span class="archive-doc-pos">${idx + 1} / ${openKeys.length}</span>
          ${btn(prevKey, '‹ Prev', 'class="archive-pill-btn" data-cycle="1"')}
          ${btn(nextKey, 'Next ›', 'class="archive-pill-btn" data-cycle="1"')}
        </div>` : ''}
      </div>
      <div class="archive-doc-scroll">
        <article class="archive-doc-sheet archive-${doc.style}">
          <div class="archive-doc-kicker">${doc.form}</div>
          <h3>${doc.title}</h3>
          <div class="archive-doc-body">
            ${illustrated ? '<canvas width="280" height="280" aria-hidden="true"></canvas>' : ''}
            ${doc.lines.map(line => `<p>${line}</p>`).join('')}
          </div>
          <div class="archive-doc-stamp">${doc.mark}</div>
        </article>
      </div>
    </div>`;

    const canvas = body.querySelector('canvas');
    const ctx = canvas?.getContext('2d');
    if (ctx) {
      ctx.scale(2.8, 2.8);
      (key.endsWith('d1') ? drawing : key.endsWith('d2') ? leaflet : snapshot)(ctx);
    }
  }

  function render() {
    forgetPhoto();
    file.dataset.section = String(SECTIONS.indexOf(section));
    const allUnread = unreadCount(allAvailableDocs());
    tabs.innerHTML = SECTIONS.map(s =>
      btn(
        s,
        s + (s === 'Incident Documents' && allUnread ? ` <span class="archive-badge-new" aria-label="${allUnread} unread">${allUnread}</span>` : ''),
        `aria-pressed="${s === section}"`,
      ),
    ).join('');

    if (documentView) renderDocumentViewer(documentView.key);
    else if (section === 'Case Files') dossier();
    else if (section === 'Field Footage') footage();
    else if (section === 'Personnel') personnel();
    else documentsOverview();
  }

  function backToIndex() {
    if (!documentView) return;
    const previous = documentView;
    documentView = undefined;
    render();
    body.scrollTop = previous.scroll;
    focus(previous.returnFocus);
  }

  close.onclick = () => file.close();
  file.oncancel = event => {
    if (!documentView) return;
    event.preventDefault();
    backToIndex();
  };
  file.onclose = () => {
    if (replaying || file.open) return;
    forgetPhoto();
    file.remove();
    if (origin instanceof HTMLElement) origin.focus();
  };
  file.onkeydown = event => event.stopPropagation();
  file.onclick = event => {
    const target = (event.target as Element).closest<HTMLButtonElement>('button[data-key]');
    if (!target || target.disabled) return;
    const key = target.dataset.key!;
    paperCue();
    if (key === 'back-document') { backToIndex(); return; }
    if (key === 'playlist' || playable.includes(key)) {
      const position = body.scrollTop;
      replaying = true;
      file.close();
      replay(key === 'playlist' ? playable : [key], (failed, cancelled) => {
        if (!file.isConnected) return;
        replaying = false;
        if (cancelled) {
          forgetPhoto();
          file.remove();
          if (origin instanceof HTMLElement) origin.focus();
          return;
        }
        file.showModal();
        if (failed) {
          body.querySelector('.archive-ff-toolbar')?.insertAdjacentHTML(
            'afterend',
            '<p class="archive-error" role="status">The projector jammed. Try replaying the reel again.</p>',
          );
        }
        body.scrollTop = position;
        focus(key);
      });
      return;
    }
    if (DOCUMENTS[key]) {
      const returnFocus = documentView ? documentView.returnFocus : key;
      const prevScroll = documentView ? documentView.scroll : body.scrollTop;
      documentView = { key, returnFocus, scroll: prevScroll };
      career.markDocumentRead(key);
      render();
      body.scrollTop = 0;
      focus(target.dataset.cycle ? key : 'back-document');
      return;
    }
    documentView = undefined;
    if (target.parentElement === tabs) section = key as Section;
    else if (section === 'Personnel') personId = key;
    else selectedCase = key as StoryCaseId;
    render();
    body.scrollTop = 0;
    focus(key);
  };

  render();
  file.showModal();
  focus(section);
}
