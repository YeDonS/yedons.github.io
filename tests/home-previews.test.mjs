import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { renderPreview } from '../showcase/static.mjs';
import { getContinuityCase } from '../drama/continuity-model.mjs';

function preview(type) {
  const html = renderPreview(type);
  const [markup, payload] = html.split('<script type="application/json">');
  return { markup, data: JSON.parse(payload.split('</script>')[0]) };
}

test('the film preview publishes each matched cut before JavaScript loads', () => {
  const { markup, data } = preview('drama');
  const variants = getContinuityCase('en').variants;
  assert.equal(data.variants.length, variants.length);
  for (const [index, original] of variants.entries()) {
    const shown = data.variants[index];
    assert.equal(shown.id, original.id);
    assert.equal(shown.line, original.line);
    assert.equal(shown.alternateFace, original.face !== variants[0].face);
    assert.ok(markup.includes(original.line));
  }
});

test('each advisor preview pairs the supplied opening with Morgan’s recorded reply from that branch', async () => {
  const path = new URL('../advice/dialogue-example-en.json', import.meta.url);
  const recording = JSON.parse(await readFile(path, 'utf8')).result;
  const { markup, data } = preview('advice');
  assert.deepEqual(data.variants.map(variant => variant.id), ['original', 'edited']);
  for (const variant of data.variants) {
    const branch = recording[variant.id];
    assert.equal(variant.shared + variant.edit, branch.opening);
    assert.equal(variant.response, branch.turns[0].morgan.line);
    assert.equal(variant.sameType, branch.turns[0].morgan.action === recording.original.turns[0].morgan.action);
    assert.ok(markup.includes(variant.response));
  }
});
