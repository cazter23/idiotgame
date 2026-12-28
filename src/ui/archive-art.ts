import { fieldGary } from './level-posters';

const faces: Record<string, string> = {
  guardian: '<path fill="#477b89" d="M17 117q3-48 43-48t43 48Z"/><path fill="#f9efd4" d="M44 66q-21 1-21-15 0-11 11-12-2-20 19-23 18-3 25 14 17-2 20 14 4 19-17 22Z"/><path fill="none" stroke="#479baf" d="M40 51h28q13 0 11-9-2-6-9-2M46 58h12q9 0 9 6"/><ellipse fill="none" stroke="#bf813d" cx="60" cy="12" rx="19" ry="5"/><rect fill="#e8ba58" x="67" y="86" width="19" height="13" rx="2"/>',
  janet: '<path fill="#42757c" d="M14 118q5-47 46-47t46 47Z"/><circle fill="#523a52" cx="38" cy="35" r="21"/><ellipse fill="none" stroke="#bf813d" cx="63" cy="13" rx="19" ry="5"/><ellipse fill="#fac394" cx="62" cy="58" rx="30" ry="30"/><path fill="#523a52" d="M32 57q-7-36 28-34 25-1 32 25-19-3-26-15-16 20-34 24Z"/><path fill="none" d="M39 50q-8-22 17-29m-20 44q6 11 19 10m-2-15h-9v-7h15v7h-6m6-4h8m0-3h15v7H67Z"/><path fill="#a7554c" d="M75 93h23v20H75Zm23 2h9v11h-9"/>',
  auditor: '<path fill="#26334e" d="M11 120q5-49 49-49t49 49Z"/><path fill="#f4e6cf" d="m44 80 16 33 16-33Z"/><path fill="#bd6c45" d="m56 88 4-5 4 5-2 8 3 14h-10l3-14Z"/><rect fill="#d6a378" x="34" y="28" width="52" height="54" rx="16"/><path fill="#26334e" d="M33 52V26q25-16 55 0v19L69 34 32 49Z"/><path fill="none" d="M41 53h15v9H41Zm22 0h15v9H63Zm-7 3h7m-11 15h15"/><path fill="#c58e43" d="M74 94h15v8H74Z"/>',
  sun: '<path fill="#f4a44d" d="m60 6 10 19 19-13 2 24 24 3-11 20 15 17-23 7 1 22-23-6-14 17-13-17-24 6 2-22-23-7 15-17L6 39l23-3 3-24 19 13Z"/><circle fill="#ffd665" cx="60" cy="59" r="35"/><path fill="none" d="m40 50 10-5m16 0 10 5m-25 28q8-10 17 0"/><ellipse cx="48" cy="59" rx="3" ry="6"/><ellipse cx="71" cy="59" rx="3" ry="6"/><path fill="#bed9dd" d="M87 55q12 14 2 15-8-1-2-15Z"/>',
  reception: '<path fill="#7a6b9e" d="M13 120q3-43 47-43t47 43Z"/><ellipse fill="none" stroke="#bf813d" cx="60" cy="14" rx="19" ry="5"/><path fill="#d6c9de" d="M25 68q-12-14-2-22-2-15 12-17 7-13 19-8 13-11 23 0 14-3 18 12 16 4 11 21 6 13-9 20Z"/><ellipse fill="#b97752" cx="62" cy="60" rx="30" ry="24"/><circle fill="none" stroke="#e9b354" cx="50" cy="57" r="9"/><circle fill="none" stroke="#e9b354" cx="74" cy="57" r="9"/><path fill="none" d="M59 56h6m-10 13q7 7 14 0"/><path fill="#f0d59a" d="M71 95h23v15H71Z"/><path d="M76 100h12m-12 5h9"/>',
  marmot: '<circle fill="#9e6137" cx="37" cy="36" r="13"/><circle fill="#9e6137" cx="83" cy="36" r="13"/><ellipse fill="#a76c3c" cx="60" cy="73" rx="33" ry="43"/><ellipse fill="#e3ba80" cx="60" cy="83" rx="23" ry="27"/><circle cx="47" cy="52" r="4"/><circle cx="73" cy="52" r="4"/><path fill="#654339" d="M54 61h12l-6 6Zm6 5v8m-10 0q6 5 10 0 5 5 10 0"/><rect fill="#b78751" x="56" y="84" width="31" height="30" rx="2" transform="rotate(-10 56 84)"/><path fill="#e5c070" d="M59 83h14v7H59Z"/>',
};

export function archivePortrait(id: string) {
  if (id === 'gary') return fieldGary('classic');
  return `<svg viewBox="0 0 120 120" aria-hidden="true" fill="#302637" stroke="#302637" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">${faces[id]}</svg>`;
}

export function reelIllustration(id: string) {
  const subjects: Record<string,string> = {
    '002A': '<g transform="rotate(-6 100 60)"><rect x="43" y="9" width="114" height="102" rx="5" fill="#fff2cc" stroke="#6f382b" stroke-width="6"/><path fill="#bf4234" d="M47 13h106v24H47z"/><text x="100" y="31" text-anchor="middle" font-size="14" fill="#fff4cf">CONDEMNED</text><g fill="#965236"><circle cx="74" cy="55" r="12"/><circle cx="126" cy="55" r="12"/><ellipse cx="100" cy="71" rx="33" ry="29"/></g><ellipse cx="100" cy="83" rx="14" ry="11" fill="#f7cb8a"/><g fill="#35263d"><circle cx="87" cy="68" r="4"/><circle cx="113" cy="68" r="4"/><ellipse cx="100" cy="79" rx="6" ry="4"/></g></g>',
    '002B': '<path fill="#355050" d="m150 8-27 37h12l-24 32h16l-21 32h88l-22-32h15l-23-32h12Z"/><path fill="#ca372d" d="M36 61q2-47 34-47 25 0 37 47Z"/><rect x="30" y="51" rx="7" width="84" height="19" fill="#ff7960"/><circle cx="71" cy="14" r="11" fill="#fff6da"/><path fill="none" stroke="#baffff" stroke-width="5" d="M-5 104q95-33 122-9t36-17c-2-20-29-9-16 4s54-6 69-26"/>',
    '003A': '<g transform="rotate(9 100 65)"><rect x="45" y="14" width="110" height="92" rx="8" fill="#468bd3" stroke="#abdeff" stroke-width="5"/><rect x="51" y="20" width="98" height="80" rx="6" fill="none" stroke="#fff" stroke-dasharray="4 3"/><circle cx="100" cy="60" r="18" fill="#ffdb50"/><circle cx="100" cy="60" r="27" fill="none" stroke="#ffdb50" stroke-width="10" stroke-dasharray="4 10"/></g>',
    '003B': '<circle cx="144" cy="31" r="20" fill="#fff5c2"/><circle cx="153" cy="25" r="19" fill="#777cae"/><path fill="none" stroke="#bdfaff" stroke-width="4" d="M-2 56Q51 88 101 56C155 19 63 17 89 50S159 54 213 75"/><path fill="#37556e" d="m44 27-18 34h7L15 96h58L55 61h7Z"/>',
  };
  if (subjects[id]) {
    const alpine = id.startsWith('003');
    return `<svg class="archive-slate" viewBox="0 0 200 120" aria-hidden="true"><rect width="200" height="120" fill="${alpine?'#777cae':'#ffb456'}"/><path fill="${alpine?'#dbeafd':'#b55b40'}" d="M0 89 34 67 87 97 132 76 200 89V120H0Z"/>${subjects[id]}</svg>`;
  }
  if (id === '006C') return '<svg class="archive-slate" viewBox="0 0 200 120" aria-hidden="true"><rect width="200" height="120" fill="#99758e"/><path fill="#eec798" d="M0 83q35-21 67 1 24-24 65-4 43-21 68 2v38H0Z"/><circle fill="#ffeb9a" cx="128" cy="39" r="27"/><path fill="#634b61" d="M14 120V91h75l25-13h35v42Z"/><path fill="#e2b778" d="M114 86h34v7h-47Zm-25 8h59v7H76Z"/><path fill="#553c58" d="M142 35h4v6h-4zm-15 0h4v6h-4zm4 14q5-5 11 0v2h-11Z"/></svg>';

  const scene = id === '001A'
    ? '<path fill="#b78048" d="M0 90h200v30H0z"/><rect x="32" y="18" width="136" height="67" fill="#f5dfaa" rx="4"/><path stroke="#876348" d="M43 65h114m-114 8h85"/><text x="100" y="53" text-anchor="middle" fill="#4d3740" font-size="19">HEAVEN HR</text>'
    : id === '001B'
      ? '<path fill="#8caa62" d="M0 94q76-64 200-21v47H0Z"/><path fill="#fff0c6" d="M46 61h68v47H46Z"/><path fill="#a75b43" d="m37 65 43-41 44 41Z"/><path fill="#60a3a4" d="M58 72h18v17H58Z"/><path fill="#6e463d" d="M89 78h14v30H89Z"/><circle fill="#ffd279" cx="157" cy="33" r="15"/>'
      : '<circle fill="#ffda83" cx="145" cy="35" r="25"/><path fill="#8b6071" d="m0 107 50-37 20 9 35-31 56 60 39-22v34H0Z"/><path fill="#504456" d="m0 120 70-35 28 7 16-24 53 39 33-10v23Z"/>';
  return `<svg class="archive-slate" viewBox="0 0 200 120" aria-hidden="true"><rect width="200" height="120" fill="${id === '001A' ? '#497b81' : id === '001B' ? '#accbc2' : '#eba484'}"/>${scene}</svg>`;
}
