import assert from 'node:assert/strict';
import test from 'node:test';
import { STORY_CASE_IDS, STORY_DISCOVERY_IDS, STORY_DOCUMENT_IDS, parseStoryState } from '../src/sim/story-state';
import { emptyCareerState } from '../src/sim/citations';
import { DISCOVERIES } from '../src/sim/story-discoveries';
import { DOCUMENTS, documentAvailable, filmAvailable } from '../src/ui/archive-content';

test('archive documents and field discoveries match the canonical index', () => {
  assert.deepEqual(Object.keys(DOCUMENTS).sort(), [...STORY_DOCUMENT_IDS].sort());
  assert.deepEqual(Object.keys(DISCOVERIES).sort(), [...STORY_DISCOVERY_IDS].sort());
  for (const [index, caseId] of STORY_CASE_IDS.entries()) {
    const prefix = String(index + 1).padStart(3, '0');
    for (const suffix of ['d1', 'd2']) {
      const id = `${prefix}-${suffix}`;
      assert.equal(DISCOVERIES[id].caseId, caseId);
      assert.equal(DISCOVERIES[id].documentId, `doc-${id}`);
      assert.ok(DOCUMENTS[DISCOVERIES[id].documentId].lines.length);
    }
  }
});

test('archives distinguish clears, entry, implementation and discoveries', () => {
  const state = emptyCareerState();
  state.story.enteredCases.push('tutorial');
  assert.ok(filmAvailable(state, 'tutorial', '001A', true));
  assert.ok(!filmAvailable(state, 'tutorial', '001A', false));
  assert.ok(!filmAvailable(state, 'tutorial', 'showcase', true));
  assert.ok(!filmAvailable(state, 'tutorial', '001C', true));
  assert.ok(!documentAvailable(state, 'tutorial', 'doc-001-c1'));
  const legacy = parseStoryState({ enteredCases: ['tutorial'] }, [], true);
  assert.ok(documentAvailable({ ...state, story: legacy }, 'tutorial', 'doc-001-c1'));
  state.campaignClears.push('tutorial');
  assert.ok(documentAvailable(state, 'tutorial', 'doc-001-c1'));
  assert.ok(filmAvailable(state, 'tutorial', '001C', true));
  assert.ok(!documentAvailable(state, 'tutorial', 'doc-001-d1'));
  state.story.discoveries.push('001-d1');
  assert.ok(documentAvailable(state, 'tutorial', 'doc-001-d1'));
  assert.ok(!documentAvailable(state, 'tutorial', 'doc-001-d2'));
});
