import test from 'node:test';
import assert from 'node:assert/strict';
import { applyTrace, distinctSources, newTrace, residents, restoreTrace } from '../advice/source-data.mjs';

test('the visitor sees overlapping sources emerge only as residents are traced', () => {
  const draft = newTrace();
  assert.equal(applyTrace(draft, 'inspect', 'p6').shared.seen.length, 0);
  let run = applyTrace(draft, 'before', 'open');
  run = applyTrace(run, 'inspect', 'p6');
  run = applyTrace(run, 'inspect', 'p6');
  assert.deepEqual(run.shared.seen, ['p6']);
  for (const { id } of residents) run = applyTrace(run, 'inspect', id);
  assert.deepEqual(distinctSources(run.shared.seen, 'shared'), ['brief']);
  assert.equal(applyTrace(run, 'mode', 'separate').mode, 'shared');
  run = applyTrace(run, 'after', 'check');
  run = applyTrace(run, 'mode', 'separate');
  assert.deepEqual(run.separate.seen, []);
  for (const { id } of residents) run = applyTrace(run, 'inspect', id);
  run = applyTrace(run, 'after', 'keep');
  assert.equal(distinctSources(run.separate.seen, 'separate').length, 3);
  assert.deepEqual([run.before, run.shared.after, run.separate.after], ['open', 'check', 'keep']);
  assert.deepEqual(restoreTrace(JSON.parse(JSON.stringify(run))), run);
});
test('share restoration rejects impossible traces and decisions cannot overwrite a recorded choice', () => {
  const empty = newTrace();
  assert.equal(restoreTrace({ ...empty, shared: { seen: ['p6'], after: null } }), null);
  assert.equal(restoreTrace({ ...empty, before: 'keep', shared: { seen: [], after: 'open' } }), null);
  assert.equal(restoreTrace({ ...empty, selected: '<img>' }), null);
  assert.equal(restoreTrace({ ...empty, mode: 'separate' }), null);
  assert.equal(restoreTrace({ ...empty, mode: ['shared'] }), null);
  assert.equal(restoreTrace({ ...empty, before: ['keep'] }), null);
  assert.deepEqual(distinctSources(['unknown'], 'shared'), []);
  const first = applyTrace(empty, 'before', 'check');
  assert.equal(applyTrace(first, 'before', 'open').before, 'check');
});
