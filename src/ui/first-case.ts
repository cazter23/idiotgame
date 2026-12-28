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

const SECTIONS = ['Field Footage', 'Case Files', 'Personnel', 'Incident Documents'] as const;
type Section = typeof SECTIONS[number];
const levels = STORY_CASE_IDS.map(id => LEVELS.find(level => level.id === id)!);
const numberOf = (id: StoryCaseId) => String(STORY_CASE_IDS.indexOf(id) + 1).padStart(3, '0');
const documentIds = (id: StoryCaseId) => Object.keys(DOCUMENTS).filter(key => key.startsWith('doc-' + numberOf(id)));

export function openArchives(
  career: CareerStore,
  registry: CinematicRegistry,
  records: RecordsByLevel,
  sprint: SprintRecordsByLevel,
  replay: (ids: readonly string[], done: (failed?: boolean) => void) => void,
  paperCue: () => void,
  { drawing, leaflet, snapshot }: Record<'drawing' | 'leaflet' | 'snapshot', (ctx: CanvasRenderingContext2D) => void>,
) {
  const snapshotState = career.value;
  const cleared = (id: StoryCaseId) => snapshotState.campaignClears.includes(id);
  const entered = (id: StoryCaseId) => caseEntered(snapshotState, id);
  const available = (id: StoryCaseId, key: string) => documentAvailable(snapshotState, id, key);
  const films = STORY_CASE_IDS.flatMap(id => {
    const planned = STORY_FILMS_BY_CASE[id];
    return planned.map(key => ({
      id, key, def: registry.get(key),
      unlocked: filmAvailable(snapshotState, id, key, registry.has(key)),
      isClosing: filmRequiresClear(id, key),
    }));
  });
  const playable = films.filter(film => film.def && film.unlocked).map(film => film.key);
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
    <header class="archive-mast"><div class="archive-seal" aria-hidden="true">✦</div>
      <div><small>HEAVEN HR <span>·</span> INTERNAL RECORDS</small><h2 id="archive-title">Case Archives</h2></div>
      <button class="archive-close" type="button">Return to desk <b aria-hidden="true">×</b></button></header>
    <nav class="archive-tabs" aria-label="Archive sections"></nav>
    <div class="archive-drawer"><nav class="archive-index" aria-label="File index"></nav>
      <div class="archive-scroll" tabindex="0" role="region" aria-label="Archive contents"><article class="archive-paper"></article></div></div>`;
  document.body.append(file);
  const select = <T extends HTMLElement = HTMLElement>(q: string) => file.querySelector<T>(q)!;
  const tabs = select('.archive-tabs');
  const index = select('.archive-index');
  const scroll = select('.archive-scroll');
  const paper = select('.archive-paper');
  const close = select<HTMLButtonElement>('.archive-close');
  const heading = (kicker: string, title: string, description = '') =>
    `<div class="archive-heading"><small>${kicker}</small><h3>${title}</h3>${description ? `<p>${description}</p>` : ''}</div>`;
  const button = (key: string, label: string, extra = '') =>
    `<button type="button" data-key="${key}" ${extra}>${label}</button>`;
  const focus = (key: string) => file.querySelector<HTMLElement>(`[data-key="${key}"]`)?.focus({ preventScroll: true });
  const caseInfo = () => levels[STORY_CASE_IDS.indexOf(selectedCase)];
  const counts = (cases: readonly StoryCaseId[]) => cases.flatMap(id => documentIds(id)
    .filter(key => available(id, key))).length;
  const unread = (keys: readonly string[]) => keys.filter(key => !career.story.readDocuments.includes(key)).length;
  const forgetPhoto = () => {
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    photoUrl = undefined;
  };
  const documentRows = (id: StoryCaseId) => documentIds(id).map(key => {
    const discovery = Object.values(DISCOVERIES).find(entry => entry.documentId === key);
    if (available(id, key)) {
      return `<li>${button(key, `<span><strong>${DOCUMENTS[key].title}</strong><small>${discovery?.acknowledgement ?? 'Case paperwork'}</small></span>${unread([key]) ? '<em>Unread</em>' : '<span aria-hidden="true">›</span>'}`)}</li>`;
    }
    const note = !discovery ? 'Complete the casual assignment to release this file.'
      : discovery.hint ? (entered(id) ? discovery.hint : 'Available on a casual climb.') : 'Field evidence awaiting deployment.';
    return `<li class="archive-locked"><span><strong>${discovery ? 'Undiscovered field document' : 'Sealed case document'}</strong><small>${note}</small></span><span aria-hidden="true">◇</span></li>`;
  }).join('');

  function dossier() {
    const id = selectedCase;
    const level = caseInfo();
    const [history, assessment] = CASE_NOTES[id];
    const best = records[id];
    const race = sprint[id];
    const landmarkRows = Object.entries(DISCOVERIES).filter(([, entry]) => entry.caseId === id).map(([key, entry]) => {
      if (snapshotState.story.discoveries.includes(key)) return `<li>✓ ${entry.landmark}</li>`;
      return `<li>◇ ${entry.hint ? (entered(id) ? entry.hint : 'Unsurveyed landmark') : 'Survey awaiting deployment'}</li>`;
    }).join('');
    const briefingVisible = id === 'tutorial' || entered(id);
    paper.innerHTML = heading(`CASE ${numberOf(id)}  /  ${cleared(id) ? 'CLOSED' : entered(id) ? 'ACTIVE ASSIGNMENT' : 'AWAITING ASSIGNMENT'}`, level.name) + `
      <div class="archive-case-hero"><figure class="archive-polaroid">${briefingVisible ? renderLevelPoster(level) : '<div class="archive-sealed-cover" aria-hidden="true">✦</div>'}<figcaption>${cleared(id) ? 'Illustrated route survey' : briefingVisible ? 'Assignment survey' : 'Sealed assignment'}</figcaption></figure>
        <div><h4>Assignment brief</h4><p>${briefingVisible ? level.caseFile?.brief ?? level.subtitle : 'Briefing held until assignment entry.'}</p>
        ${briefingVisible ? `<h4>Hazard forecast</h4><ul class="archive-hazards">${(level.caseFile?.hazards ?? []).map(h => `<li>${h}</li>`).join('')}</ul>` : ''}
        ${cleared(id) ? `<aside class="archive-sticky"><small>GARY’S ASSESSMENT</small><br>${assessment}</aside>` : ''}</div></div>
      <h4>Route history</h4><p>${entered(id) ? history : 'The route history is issued when this assignment begins.'}</p>
      ${best || race ? `<h4>Recorded bests</h4><div class="archive-records">
        ${best ? `<span>Casual${isCurrentCourseRevision(best, courseRevision(id)) ? '' : ' · archived route'} <strong>${formatClimbTime(best.fastestMs)}</strong></span><span>Fewest deaths <strong>${best.fewestDeaths}</strong></span>` : ''}
        ${race ? `<span>Sprint${isCurrentCourseRevision(race, courseRevision(id)) ? '' : ' · archived route'} <strong>${formatSprintTime(race.fastestMs)}</strong></span>` : ''}</div>` : ''}
      <h4>Landmark survey</h4><ul class="archive-landmarks">${landmarkRows}</ul>
      <h4>Attached papers <small>${counts([id])}/4</small></h4><ul class="archive-doc-list">${documentRows(id)}</ul>`;
    if (!cleared(id)) return;
    const figure = paper.querySelector('figure')!;
    void getSummitPhoto(id).then(blob => {
      if (!blob || !file.isConnected || !figure.isConnected) return;
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.alt = 'Gary at the summit on your first clear';
      img.onload = () => {
        if (!figure.isConnected) { URL.revokeObjectURL(url); return; }
        forgetPhoto();
        photoUrl = url;
        figure.replaceChildren(img, figure.querySelector('figcaption')!);
        figure.querySelector('figcaption')!.textContent = 'First-clear photograph';
      };
      img.onerror = () => URL.revokeObjectURL(url);
      img.src = url;
    });
  }

  function footage() {
    paper.classList.add('archive-footage');
    paper.innerHTML = heading('PROJECTION ROOM', 'Field Footage', `${playable.length} of ${films.filter(f => f.def).length} reels available`) +
      (playable.length ? button('playlist', '▶&nbsp; Play all available', 'class="archive-play-all"') : '<p>Enter your first casual assignment to release its opening footage.</p>') +
      STORY_CASE_IDS.map((id, i) => {
        const caseFilms = films.filter(f => f.id === id);
        const label = `<h4><span>${numberOf(id)}</span> ${levels[i].name}</h4>`;
        if (!caseFilms.some(f => f.def)) {
          return `<section class="archive-reels archive-pending">${label}<small>Footage awaiting production</small></section>`;
        }
        return `<section class="archive-reels">${label}<div>${caseFilms.map(f => {
          if (!f.def || !f.unlocked) return `<div class="archive-reel archive-locked"><div class="archive-blank" aria-hidden="true">◇</div><strong>${f.def ? 'Sealed reel' : 'Reel pending'}</strong><small>${!f.def ? 'Footage awaiting production' : f.isClosing ? 'Release on case clear' : 'Release on assignment entry'}</small></div>`;
          const title = f.key === '006C' ? 'One Last Miracle' : f.def.title;
          return `<div class="archive-reel">${reelIllustration(f.key)}<strong>${title}</strong><small>${f.key} · ~${Math.round(f.def.duration)} sec</small>${button(f.key, '▶ Replay', `aria-label="Replay ${title}"`)}</div>`;
        }).join('')}</div></section>`;
      }).join('');
  }

  function personnel() {
    const person = PERSONNEL.find(entry => entry.id === personId)!;
    if (!personnelAvailable(person)) {
      paper.innerHTML = heading('CLEARANCE REQUIRED', 'Sealed personnel record', 'Additional personnel records open as you close campaign cases.') +
        '<p class="archive-redacted" aria-hidden="true">████████ █████<br>████ █████████████<br>████████████</p>';
      return;
    }
    const s = snapshotState;
    const guardian = person.id === 'guardian';
    paper.innerHTML = heading(person.dept, person.name) + `
      <div class="archive-person"><figure class="archive-polaroid">${archivePortrait(person.id)}<figcaption>${guardian ? 'Identity protected' : 'Identification copy'}</figcaption></figure>
      <div><h4>Assignment</h4><p>${person.role}</p><h4>Known contacts</h4><p>${person.relationship}</p></div></div>
      <aside class="archive-observation"><small>ADMINISTRATIVE OBSERVATION</small><p>${person.observation}</p></aside>
      ${person.notes.filter(([id]) => cleared(id)).map(([, note]) => `<p class="archive-addendum">${note}</p>`).join('')}
      ${guardian ? `<dl class="archive-stats"><div><dt>Current rank</dt><dd>${career.getRank().title}</dd></div>
          <div><dt>Employment</dt><dd>${cleared('mt-audacity') ? 'Permanent' : 'Active'}</dd></div>
          <div><dt>Mountains reached</dt><dd>${STORY_CASE_IDS.filter(id => s.mountainsCleared.includes(id)).length}</dd></div>
          <div><dt>Cases closed</dt><dd>${s.campaignClears.length} / ${STORY_CASE_IDS.length}</dd></div>
          <div><dt>Citations earned</dt><dd>${s.unlockedCitations.length}</dd></div>
          <div><dt>Gold Stars on hand</dt><dd>${s.goldStars}</dd></div>
          <div><dt>Lifetime Stars</dt><dd>${s.lifetimeStarsEarned}</dd></div>
          <div><dt>Recorded deaths</dt><dd>${s.totalDeaths}</dd></div>
          <div><dt>Clutch saves</dt><dd>${s.totalClutchSaves}</dd></div>
          <div><dt>Shrines built</dt><dd>${s.totalShrines}</dd></div></dl>` : ''}
      ${person.id === 'reception' ? `<p><strong>${s.totalDeaths} recorded deaths.</strong> “${s.totalDeaths >= 100 ? 'I’ve kept your chair.' : s.totalDeaths > 1 ? 'Afternoon, Gary.' : 'Please take a number.'}”</p>` : ''}`;
  }

  function render() {
    forgetPhoto();
    file.dataset.section = String(SECTIONS.indexOf(section));
    const allUnread = unread(STORY_CASE_IDS.flatMap(id => documentIds(id).filter(key => available(id, key))));
    tabs.innerHTML = SECTIONS.map(s => button(s, s + (s === 'Incident Documents' && allUnread ? ` <span class="archive-count" aria-label="${allUnread} unread">${allUnread}</span>` : ''), `aria-pressed="${s === section}"`)).join('');
    index.hidden = section === 'Field Footage';
    index.innerHTML = section === 'Personnel' ? PERSONNEL.map((person, i) => button(person.id,
      personnelAvailable(person) ? person.name : `◇ Sealed file ${i + 1}`, `aria-pressed="${person.id === personId}"`)).join('')
      : section === 'Field Footage' ? '' : levels.map((level, i) => {
        const id = STORY_CASE_IDS[i];
        return button(id, `<small>${numberOf(id)}</small><span>${level.name}</span>${section === 'Incident Documents' ? `<em>${counts([id])}/4</em>` : cleared(id) ? '<em aria-label="Case closed">✓</em>' : ''}`,
          `aria-pressed="${id === selectedCase}"`);
      }).join('');
    paper.className = 'archive-paper';
    if (documentView) {
      const { key } = documentView;
      const doc = DOCUMENTS[key];
      paper.classList.add('archive-document', 'archive-' + doc.style);
      const illustrated = key.startsWith('doc-001');
      paper.innerHTML = button('back-document', '‹ Back to file index', 'class="archive-back"') +
        heading(doc.form, doc.title) + `<div class="archive-doc-body">${illustrated ? '<canvas width="280" height="280" aria-hidden="true"></canvas>' : ''}
        ${doc.lines.map(line => `<p>${line}</p>`).join('')}</div><div class="archive-stamp">${doc.mark}</div>`;
      const canvas = paper.querySelector('canvas');
      const ctx = canvas?.getContext('2d');
      if (ctx) {
        ctx.scale(2.8, 2.8);
        (key.endsWith('d1') ? drawing : key.endsWith('d2') ? leaflet : snapshot)(ctx);
      }
    } else if (section === 'Case Files') dossier();
    else if (section === 'Field Footage') footage();
    else if (section === 'Personnel') personnel();
    else paper.innerHTML = heading(`COLLECTION · ${counts(STORY_CASE_IDS)} / ${Object.keys(DOCUMENTS).length} FILED`, caseInfo().name) +
      `<ul class="archive-doc-list">${documentRows(selectedCase)}</ul>`;
  }

  function backToIndex() {
    if (!documentView) return;
    const previous = documentView;
    documentView = undefined;
    render();
    scroll.scrollTop = previous.scroll;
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
    if (!target) return;
    const key = target.dataset.key!;
    paperCue();
    if (key === 'back-document') { backToIndex(); return; }
    if (key === 'playlist' || playable.includes(key)) {
      const position = scroll.scrollTop;
      replaying = true;
      file.close();
      replay(key === 'playlist' ? playable : [key], failed => {
        if (!file.isConnected) return;
        replaying = false;
        file.showModal();
        if (failed) select('.archive-heading').insertAdjacentHTML('beforeend', '<p role="status">The projector jammed. Try replaying the reel again.</p>');
        scroll.scrollTop = position;
        focus(key);
      });
      return;
    }
    if (DOCUMENTS[key]) {
      documentView = { key, returnFocus: key, scroll: scroll.scrollTop };
      career.markDocumentRead(key);
      render();
      scroll.scrollTop = 0;
      focus('back-document');
      return;
    }
    documentView = undefined;
    if (target.parentElement === tabs) section = key as Section;
    else if (section === 'Personnel') personId = key;
    else selectedCase = key as StoryCaseId;
    render();
    scroll.scrollTop = 0;
    focus(key);
  };
  render();
  file.showModal();
  focus(section);
}
