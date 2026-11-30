import test from 'node:test';
import assert from 'node:assert/strict';
import { cases, acknowledgment, timings } from '../advice/ack-model.mjs';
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

test('the advisor preview uses the same claims and fixed reply as the study in all three timing conditions', () => {
  const {markup, data} = preview('advice');
  assert.deepEqual(data.variants.map(v => v.id).sort(), [...timings].sort());
  assert.deepEqual(data.claims, cases[0].claims.map(claim => claim.en));
  assert.equal(data.reply, acknowledgment.en);
  for (const text of [...data.claims, data.reply]) assert.ok(markup.includes(text));
  for (const [index, variant] of data.variants.slice(1).entries()) {
    assert.ok(variant.insight.includes(cases[0].evidence[index].en));
    assert.ok(variant.insight.includes(cases[0].truth[index] ? 'Handbook agrees.' : 'Handbook disagrees.'));
  }
});
