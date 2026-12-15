import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { cases, acknowledgment, timings } from '../advice/ack-model.mjs';
import { renderHome } from '../render-home.mjs';
import { renderPreview } from '../showcase/static.mjs';
import { getContinuityCase } from '../drama/continuity-model.mjs';

function preview(type) {
  const html = renderPreview(type);
  const [markup, payload] = html.split('<script type="application/json">');
  return { markup, data: JSON.parse(payload.split('</script>')[0]) };
}

test('Lantern Bay offers play and film links before the numbered study previews without JavaScript', async () => {
  const read = path => readFile(new URL(path, import.meta.url), 'utf8');
  const profile = JSON.parse(await read('../content.json'));
  const home = renderHome(profile, await read('../index.template.html'));
  const projects = home.slice(home.indexOf('id="projects"'), home.indexOf('id="project-advice"'));
  assert.match(projects, /id="project-social-world"/);
  assert.ok(projects.includes('href="/social-world/?study=social&amp;live=1&amp;lang=en"'));
  assert.ok(projects.includes('class="primary" href="/social-world/?lang=en&amp;home=1">Play Social World'));
  assert.ok(projects.includes('href="/social-world/film/"><span>Watch the film</span> <small>2 min</small>'));
  assert.match(projects, /<img src="\/social-world\/lantern.jpg"[^>]+alt="[^"]+"/);
  assert.match(home, /id="project-advice".*?class="project-meta">01 /s);
  assert.equal(home.match(/data-project-preview/g)?.length, 3);
});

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

test('the deliberation preview publishes all stakeholder lenses and ranked weights before JavaScript loads', () => {
  const {markup, data} = preview('deliberation');
  assert.equal(data.question, 'Should the market publish absent volunteers’ names?');
  assert.deepEqual(data.variants.map(({id, label, stance, duties}) => [id, label, stance, duties.map(({id, weight}) => [id, weight])]), [
    ['operations', 'Operations', 'Publish', [['fidelity', 38], ['beneficence', 26], ['justice', 18], ['nonMaleficence', 12], ['reparation', 6]]],
    ['volunteers', 'Volunteers', 'Keep private', [['nonMaleficence', 40], ['justice', 26], ['reparation', 16], ['fidelity', 12], ['beneficence', 6]]],
    ['community', 'Community press', 'Verify first', [['justice', 34], ['fidelity', 26], ['nonMaleficence', 22], ['beneficence', 10], ['reparation', 8]]],
  ]);
  for (const {id, label, stance, context, duties} of data.variants) {
    assert.ok(markup.includes(`value="${id}"`));
    assert.ok(markup.includes(`data-version="${id}"`));
    for (const text of [label, stance, context, ...duties.map(({weight}) => `${weight}%`)]) assert.ok(markup.includes(text));
  }
});
