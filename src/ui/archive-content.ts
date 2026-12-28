import { STORY_CASE_IDS, STORY_DISCOVERY_IDS, STORY_FILMS_BY_CASE, type StoryCaseId } from '../sim/story-state';
import type { CareerState } from '../sim/citations';
import { DISCOVERIES } from '../sim/story-discoveries';

export const CASE_NOTES: Record<StoryCaseId, readonly [string, string]> = {
  tutorial: ['A family walking route with a cottage, a pond and a view of the Practice Sun. Gary left his breakfast under the window drawing. His assignment was on Janet’s desk before the kettle boiled. The application box was blank.', 'nice hill'],
  'mt-blunder': ['The autumn timber reserve closed when its safety board ran out of room. Rangers paid for bear-proof bins with surplus honey. The bears learned to open the bins and now attend picnics as stakeholders. The mill still lists “downhill” as its emergency brake.', 'bears were friendly'],
  'mt-wipeout': ['The resort once advertised guaranteed snowfall. These days it snows indoors and the chairlift occasionally serves as a weather vane. Maintenance found a brass hatch marked WEATHER AFFAIRS. Their key fits. Their key has always fit.', 'snow is cold apparently'],
  'mt-sizzle': ['Tiki Spa sold its first “Erupt & Restore” weekend on a geological technicality. Management kept the towels folded through three evacuation orders. The guest ledger lists a complimentary steam treatment for everyone within the blast radius.', 'water too spicy'],
  'mt-mirage': ['The builders aligned bronze mirrors, hourglasses and a sundial to chart a physical route to Heaven. Their final alignment matched the Heaven HR seal. Their transit application appears to have arrived, judging by the receipt. Nobody has located a decision.', 'lots of suns'],
  'mt-audacity': ['Sky Campus houses Weather Affairs, Afterlife Processing, Shrine Registration, Gravity and Solar Relations. Each department spent centuries blaming the others for the incidents downstairs. They now have a shared mailing list. The ladder is still missing.', 'nice office'],
};

export interface IncidentDocument {
  title: string;
  form: string;
  style: 'form' | 'memo' | 'field' | 'diagram' | 'receipt' | 'letter';
  lines: readonly string[];
  mark: string;
}

export const DOCUMENTS: Readonly<Record<string, IncidentDocument>> = {
  'doc-001-c1': { title: 'Intern Contract', form: 'MP–01  /  Temporary appointment', style: 'form', lines: [
    'Appointee — Probationary Intern. Assigned mortal — Gary.',
    'Keep Gary alive until he reaches the ridge. Remain unseen. If he thanks a rock, allow the rock to accept. Overtime is counted in mortal minutes, which Human Resources insists are shorter.',
    'Authorised by Janet, Mortal Protection. Applicant signature: [field left blank].',
  ], mark: 'DUPLICATE' },
  'doc-001-c2': { title: 'Negligible-Risk Assessment', form: 'MP–02  /  Forecast worksheet', style: 'memo', lines: [
    'Objective — Touch the Practice Sun. Expected duration — 15 minutes. Assessment — Negligible.',
    'Pond depth was estimated using the depth of the pond on the brochure. The bear was assessed from a distance at which it looked quite small.',
    'Janet, in pencil — Keep the original. I want to know who ticked that box.',
  ], mark: 'REVIEW OVERDUE' },
  'doc-001-d1': { title: "Gary's Drawing", form: 'Recovered from the cottage window', style: 'field', lines: [
    'Crayon on the back of a breakfast menu. Two friends, one little curl of wind and a butter thumbprint. The Sun has been given both of Gary’s good gloves.',
    '“sun can have the warm one” — gary',
  ], mark: 'PLEASE RETURN' },
  'doc-001-d2': { title: 'Non-Disclosure Leaflet', form: 'Orientation circular  /  Page 1 of 1', style: 'field', lines: [
    'DO NOT DISCLOSE IN 1347.',
    'The minutes of the meeting remain sealed. This includes the minutes spent asking whether the minutes were sealed.',
    'Found on the fence. One corner smells faintly of toast.',
  ], mark: 'CONTROLLED COPY' },
  'doc-002-c1': { title: 'Geological Liability Waiver', form: 'GL–8  /  Release of sediment', style: 'form', lines: [
    'By raising a pillar, the guardian accepts responsibility for everything above the pillar, including any human who has mistaken it for a lift.',
    'Witness — One boulder. Name withheld pending determination of divine status.',
  ], mark: 'WITNESSED' },
  'doc-002-c2': { title: 'First Compliance Notice', form: 'Internal Compliance  /  Courtesy copy', style: 'memo', lines: [
    'At least one miracle has acquired its own congregation. Kindly identify the party responsible for the miracle, the congregation and the small bowl of honey.',
    'The Auditor has scheduled a preliminary observation. Please behave exactly as you would if nobody were observing.',
  ], mark: 'NOTICE NO. 1' },
  'doc-002-d1': { title: "Ranger's Last Entry", form: 'Water-damaged notebook', style: 'field', lines: [
    'The bears asked for a second chair. By “asked” I mean they moved the first chair into my office while I was in it.',
    'Honey delivery due Thursday. Have left the gate key in the usual place. If the usual place is gone, the mill has started up again.',
  ], mark: 'FOUND OPEN' },
  'doc-002-d2': { title: 'Rock Deity Registration', form: 'Shrine Registration  /  Claim 002-R', style: 'form', lines: [
    'Applicant — Mossy boulder. Duties — Standing in place. Claimed miracle — Being there when needed.',
    'Objections invited from any competing deity. Applicant has waived the right to a verbal hearing by declining to speak.',
  ], mark: 'PROVISIONAL' },
  'doc-003-c1': { title: 'Reinstatement Receipt', form: 'Afterlife Processing  /  Mortal copy', style: 'receipt', lines: [
    'Item returned — Gary. Condition — Cold. Accessories may arrive separately.',
    'Retain this receipt for your next visit. If arriving before your next visit, please allow the previous Gary to leave first.',
  ], mark: 'BALANCE 0' },
  'doc-003-c2': { title: 'Retrieval Authorisation', form: 'Mortal Protection  /  Exceptional issue', style: 'letter', lines: [
    'You have my permission to retrieve him. If anyone asks, the blanket is standard issue. If Gary asks, tell him it was already there.',
    'P.S. Please make sure it reaches his feet. — Janet',
  ], mark: 'APPROVED' },
  'doc-003-d1': { title: 'Snow Maintenance Schedule', form: 'Weather Affairs  /  Crank diagram', style: 'diagram', lines: [
    'WIND IN → CRANK → SNOW OUT',
    'Two turns clockwise for powder. One turn back to stop. If the cloud starts following you home, close the hatch and put in a ticket.',
    'Last inspection — illegible beneath an inch of fresh powder.',
  ], mark: 'DO NOT OVERWIND' },
  'doc-003-d2': { title: 'Redacted Guardian Pass', form: 'Mortal Protection  /  Brass lapel issue', style: 'memo', lines: [
    'Name — █████████. Assignment — ███████. Return stamped — [blank].',
    'The reverse is polished clean except for a scratched wind curl. The clip was bent outward, as though pulled off in a hurry.',
  ], mark: 'ACCESS REVOKED' },
  'doc-004-c1': { title: 'Formal Investigation', form: 'Internal Compliance  /  Order of inquiry', style: 'memo', lines: [
    'Subject — Excessive intervention. Evidence — A mortal survived in circumstances previously invoiced as unsurvivable.',
    'Kindly provide a complete list of miracles, including any you are planning to perform after reading this notice.',
  ], mark: 'FORMAL INQUIRY' },
  'doc-004-c2': { title: 'Temporal Exception', form: 'Gravity Office annex  /  Timekeeping', style: 'form', lines: [
    'An exception has been granted for one interval that was longer on the inside.',
    'Timesheet instructions — Enter the end before the beginning. Any duplicate Janet should initial the duplicate column and take the rest of the day off.',
  ], mark: 'FILED YESTERDAY' },
  'doc-004-d1': { title: 'Five-Star Spa Review', form: 'Tiki Spa guest book  /  Basalt edition', style: 'field', lines: [
    '★★★★★  VERY WARM. BOOTS GONE.',
    'Management reply — Delighted you enjoyed our exclusive basalt foot treatment. We are unable to return your deposit while it remains liquid.',
  ], mark: 'GUEST VERIFIED' },
  'doc-004-d2': { title: 'Overdue Valve Inspection', form: 'Geothermal work order  /  Carbon copy', style: 'receipt', lines: [
    'Isolate steam before turning the wheel. To isolate steam, turn the wheel.',
    'Next inspection — 2019. Rescheduled due to steam. The original inspector has been moved to a cooler desk.',
  ], mark: 'PAST DUE' },
  'doc-005-c1': { title: 'Termination Order', form: 'Internal Compliance  /  Service copy', style: 'memo', lines: [
    'Cease unsanctioned mortal protection upon receipt. This notice may be delivered by wind, provided the wind does not make a life-saving difference.',
    'Reason — Repeated survival outside approved parameters. Review officer — ███████.',
  ], mark: 'TERMINATION ISSUED' },
  'doc-005-c2': { title: "Janet's Unsigned Recommendation", form: 'Unsent  /  Recovered from Janet’s outbox', style: 'letter', lines: [
    'I have reviewed the same incidents as Compliance. They count how often this guardian broke procedure. I count how often Gary got another morning.',
    'He is beginning to look for someone when he is frightened. I recommend we let that someone stay.',
    'Signed — __________________',
  ], mark: 'DRAFT' },
  'doc-005-d1': { title: 'Ancient Wind Diagram', form: 'Lapis rubbing  /  Translated margin', style: 'diagram', lines: [
    'MIRROR → WIND CURL → UPPER DOOR',
    'Place one hand flat on the stone. If the breeze returns, someone above has heard you.',
    'The last panel shows an empty stair and a figure leaving its lamp lit.',
  ], mark: 'TRANSLATION PARTIAL' },
  'doc-005-d2': { title: 'Incomplete Transit Form', form: 'Builders’ tablet  /  Duplicate inscription', style: 'field', lines: [
    'Purpose of visit — To find out where the wind comes from. Estimated party size — A small civilisation.',
    'Required attachment — Proof of arrival. Applicant’s note — We thought that was what the door was for.',
  ], mark: 'APPLICATION PENDING' },
  'doc-006-c1': { title: 'Permanent Contract', form: 'Mortal Protection  /  Tenure copy', style: 'form', lines: [
    'Appointment confirmed. The guardian may continue the work of keeping Gary alive and may use their own judgement in doing so.',
    'All prior contracts are superseded. The blank space for the applicant’s name has been retained at Janet’s request. “They know who they are.”',
  ], mark: 'APPOINTED' },
  'doc-006-c2': { title: 'Retirement Denial', form: 'Solar Relations  /  Personnel reply', style: 'letter', lines: [
    'Your request for early retirement cannot be approved. The proposed replacement is a very bright desk lamp and has yet to demonstrate photosynthesis.',
    'Your request for a quiet afternoon is approved. Leave the porch light on if you want company.',
  ], mark: 'PARTIALLY APPROVED' },
  'doc-006-d1': { title: 'Employee Directory', form: 'Sky Campus  /  Brass lobby board', style: 'form', lines: [
    'Weather Affairs — Collect a wrench. Afterlife Processing — Collect a number. Gravity — Please collect anything that falls.',
    'Marmot. Employment start date — Before time. Reports to — Nobody. Security clearance — Yes.',
  ], mark: 'CURRENT DIRECTORY' },
  'doc-006-d2': { title: 'Pending Appeal Ticket', form: 'Transit Appeals  /  Customer stub', style: 'receipt', lines: [
    'Ticket 0001. Estimated wait — 4,000 years. Please remain near the door.',
    'In the event of the collapse of your civilisation, retain this ticket. Transfer to a descendant incurs no additional processing fee.',
  ], mark: 'NOW SERVING 0000' },
};

export function caseEntered(state: CareerState, caseId: StoryCaseId) {
  return state.story.enteredCases.includes(caseId) || state.campaignClears.includes(caseId);
}

export function filmRequiresClear(caseId: StoryCaseId, id: string) {
  return id === STORY_FILMS_BY_CASE[caseId].at(-1) || id === '006B';
}

export function filmAvailable(state: CareerState, caseId: StoryCaseId, id: string, implemented: boolean) {
  const films = STORY_FILMS_BY_CASE[caseId];
  if (!implemented || !films.includes(id)) return false;
  return filmRequiresClear(caseId, id) ? state.campaignClears.includes(caseId) : caseEntered(state, caseId);
}

export function documentAvailable(state: CareerState, caseId: StoryCaseId, id: string) {
  const discovery = STORY_DISCOVERY_IDS.find(key => DISCOVERIES[key].documentId === id);
  if (discovery) return DISCOVERIES[discovery].caseId === caseId && state.story.discoveries.includes(discovery);
  const caseNumber = STORY_CASE_IDS.indexOf(caseId) + 1;
  if (id !== `doc-00${caseNumber}-c1` && id !== `doc-00${caseNumber}-c2`) return false;
  if (state.campaignClears.includes(caseId)) return true;
  // Phase 4 exposed both orientation papers as soon as Case 001 was entered.
  return (id === 'doc-001-c1' || id === 'doc-001-c2') && caseId === 'tutorial' && state.story.legacyOrientationAccess;
}

export const PERSONNEL = [
  { id: 'gary', name: 'Gary', dept: 'Mortal observation  /  Subject 001', after: null,
    role: 'Walks uphill to touch the Sun. Assesses danger by whether it looks lonely.',
    observation: 'Initial risk rating: Negligible. This word is now prohibited in assessments of Gary.',
    relationship: 'Assigned to your protection. Considers the Sun a friend.',
    notes: [['tutorial', 'Has begun drawing little curls of wind alongside his friends.'], ['mt-blunder', 'Attributes a successful rescue to a small patch of moss.'], ['mt-wipeout', 'Now checks for a breeze when he gets scared.'], ['mt-sizzle', 'Offered a slightly singed blanket to the Sun from an active crater rim.'], ['mt-mirage', 'Found a staff entrance in the clouds and knocked politely before entering.'], ['mt-audacity', 'The subject is to be consulted on matters concerning himself. Janet underlined this twice.']] },
  { id: 'guardian', name: 'You, the Guardian', dept: 'Mortal Protection  /  Celestial employee', after: null,
    role: 'Keep one human alive. Exercise judgement over wind, earth and anything the office signs out to you.',
    observation: 'The original application has a blank signature line and a coffee ring that doesn’t match Janet’s mug.',
    relationship: 'Supervised by Janet. Gary may thank a rock on your behalf.',
    notes: [['mt-mirage', 'Status disputed by Compliance. Protection remains on the duty roster.'], ['mt-audacity', 'Permanent appointment entered by Mortal Protection.']] },
  { id: 'janet', name: 'Janet', dept: 'Mortal Protection  /  Shift supervisor', after: null,
    role: 'Assigns field guardians, tidies incident reports and reheats the same coffee.',
    observation: 'Can recognise the sound of an unfiled form from two rooms away.',
    relationship: 'Your supervisor and Compliance’s preferred email recipient.',
    notes: [['mt-wipeout', 'Has started keeping a blanket in the bottom drawer. It is Gary’s size.'], ['mt-sizzle', 'Kept two folders on her desk: one marked INVESTIGATION, one marked PROMOTION. Used the heavier one as a paperweight.'], ['mt-mirage', 'Has asked to see Gary’s next report before Compliance sees it.'], ['mt-audacity', 'Held the exit open. Filed the incident as routine ventilation.']] },
  { id: 'sun', name: 'The Nervous Sun', dept: 'Solar Relations  /  Daylight officer', after: 'tutorial',
    role: 'Provides warmth, photosynthesis and a safe distance between itself and enthusiastic mortals.',
    observation: 'Has requested a smaller operating radius for hugs.',
    relationship: 'Gary’s intended destination. Coordinates sunrise with Weather Affairs.',
    notes: [['mt-sizzle', 'Started to wave from above the caldera, spotted the magma, and filed a formal distance advisory.'], ['mt-audacity', 'Has asked whether Gary is warm enough. This came in on the emergency line.']] },
  { id: 'auditor', name: 'The Auditor', dept: 'Internal Compliance  /  Investigating officer', after: 'mt-blunder',
    role: 'Investigates improbable miracles. Takes notes in ruler-straight columns.',
    observation: 'Redaction requests may be sent to ███████, attention ████.',
    relationship: 'Reviews Janet’s department and the guardian’s interventions.',
    notes: [['mt-wipeout', 'Filed a photograph of a smile as evidence. Requested a second opinion from the rock.'], ['mt-sizzle', 'A separate folder is now required for events that took place twice.'], ['mt-audacity', 'Closeout stamp returned. The impression reads RECEIVED, with a second, smaller stamp reading ALIVE.']] },
  { id: 'reception', name: 'The Receptionist', dept: 'Afterlife Processing  /  Senior intake clerk', after: 'tutorial',
    role: 'Calls the next number. Has infinite patience except when the ticket roll jams.',
    observation: 'Keeps a mortal-sized chair clear of the queue.',
    relationship: 'Coordinates returns with Janet.',
    notes: [['mt-wipeout', 'Asked Supplies to stock warm blankets as well as spare forms.'], ['mt-audacity', 'Kept Gary’s chair clear even after he bypassed the queue. Left a spare ticket on it just in case.']] },
  { id: 'marmot', name: 'The Marmot', dept: 'Staff classification  /  See reverse', after: 'tutorial',
    role: 'Has been observed holding a clipboard correctly.',
    observation: 'Facilities has issued the marmot a smaller badge. The old one still works.',
    relationship: 'Appears in Gary’s vicinity. No reporting line on file.',
    notes: [['mt-sizzle', 'Signed for a pneumatic delivery on volcanic bedrock. No sender listed.'], ['mt-mirage', 'Resembles a royal temple relief dated roughly four thousand years ago.'], ['mt-audacity', 'Employment start date — Before time. Reports to — Nobody.']] },
] as const satisfies readonly {
  id: string; name: string; dept: string; after: StoryCaseId | null;
  role: string; observation: string; relationship: string;
  notes: readonly (readonly [StoryCaseId, string])[];
}[];
