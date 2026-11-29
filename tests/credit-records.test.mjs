import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {conditionKey,forecastInput} from '../advice/credit-observations.mjs';
import {readSharedRun,replayUrl,publicRecord} from '../advice/credit-record.mjs';

test('a shared branch round-trips decisions without either private note', () => {
  const record = {version:1,world:'w2',clue:'ask',advisor:'grounded',
    first:{action:'public',prediction:'acknowledge',confidence:0,note:'my private first thought'},
    final:{action:'private',prediction:'request-floor',confidence:100,note:'my private revision'}};
  const url = replayUrl(record,'https://yedons.github.io/advice/after-the-talk.html?lang=zh&note=secret#old');
  assert.ok(!/note|secret|thought|revision/.test(url));
  assert.deepEqual(readSharedRun(url),publicRecord(record));
  assert.equal(new URL(url).search,'?lang=zh');
  for (const invalid of [url.replace('request-floor','unknown'),url.replace('.100','.101'),url.replace('case=1','case=2')]) {
    assert.equal(readSharedRun(invalid),null);
  }
});

test('archived predictions match visible stimuli and only a direct question distinguishes the two worlds', async () => {
  const data = JSON.parse(await readFile(new URL('../advice/credit-forecasts-v1.json',import.meta.url),'utf8'));
  const conditions = new Set();
  for (const action of ['public','private']) {
    for (const clue of ['none','profile','history','ask']) {
      if (clue !== 'ask') assert.deepEqual(forecastInput('w1',clue,action),forecastInput('w2',clue,action));
      for (const world of ['w1','w2']) {
        const key = conditionKey(world,clue,action);
        const input = forecastInput(world,clue,action);
        assert.deepEqual(Object.keys(input).sort(),['people','proposedReply','records','responseOptions']);
        const output = data.cases[key];
        assert.equal(output.inputHash,createHash('sha256').update(JSON.stringify(input)).digest('hex'));
        assert.ok(input.records.some(r=> r.source === output.basis));
        assert.ok(input.responseOptions.some(r=> r.id === output.prediction));
        assert.equal(typeof output.askFirst,'boolean');
        conditions.add(key);
      }
    }
  }
  assert.equal(conditions.size,10);
  assert.deepEqual([...conditions].sort(),Object.keys(data.cases).sort());
});
