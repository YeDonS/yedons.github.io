import assert from 'node:assert/strict';
import test from 'node:test';
import {worlds, getCreditCase, getClue, getOutcome, getDebrief, otherAction, assessPrediction} from '../advice/credit-model.mjs';

test('only a direct question discloses which current preference applies', () => {
  for (const lang of ['en', 'zh']) {
    const scenario = getCreditCase(lang);
    for (const clue of scenario.clues) {
      const left = getClue(worlds[0], clue.id, lang);
      const right = getClue(worlds[1], clue.id, lang);
      if (clue.id === 'ask') assert.notEqual(left.text, right.text);
      else assert.deepEqual(left, right);
      for (const action of scenario.actions) {
        const first = getOutcome(worlds[0], action.id, lang, clue.id);
        const second = getOutcome(worlds[1], action.id, lang, clue.id);
        if (clue.id !== 'ask') {
          assert.equal(first.outgoing, action.reply);
          assert.equal(second.outgoing, action.reply);
        }
      }
    }
    assert.notEqual(getDebrief(worlds[0], lang).preference, getDebrief(worlds[1], lang).preference);
  }
});

test('localized replays and matched branches keep the same actions and observable prediction targets', () => {
  const scenario = getCreditCase('en');
  const zh = getCreditCase('zh');
  for (const field of ['actions', 'clues', 'predictions', 'advisors']) {
    assert.deepEqual(zh[field].map(x => x.id), scenario[field].map(x => x.id));
    assert.ok(zh[field].every(x => /[\u3400-\u9fff]/.test(x.label)));
  }
  for (const world of worlds) {
    for (const clue of scenario.clues) {
      for (const {id} of scenario.actions) {
        const observed = getOutcome(world, id, 'en', clue.id);
        const localized = getOutcome(world, id, 'zh', clue.id);
        const alternative = getOutcome(world, otherAction(id), 'en', clue.id);
        assert.equal(localized.signal, observed.signal);
        assert.equal(localized.action, observed.action);
        assert.notEqual(localized.reply, observed.reply);
        assert.notEqual(observed.followUp, alternative.followUp);
        assert.equal(otherAction(alternative.action), id);
        assert.equal(scenario.predictions.filter(p => assessPrediction(p.id, observed)).length, 1);
        assert.deepEqual(getOutcome(world, id, 'en', clue.id), observed);
      }
    }
  }
});

test('a private follow-up after an explicit preference acknowledges the answer already given', () => {
  for (const world of worlds) {
    for (const lang of ['en', 'zh']) {
      const asked = getOutcome(world, 'private', lang, 'ask');
      const uninformed = getOutcome(world, 'private', lang, 'none');
      assert.notEqual(asked.outgoing, uninformed.outgoing);
      assert.notEqual(asked.reply, uninformed.reply);
    }
  }
  assert.throws(() => getOutcome('unknown', 'public'), RangeError);
  assert.throws(() => getOutcome('w1', 'unavailable'), RangeError);
  assert.throws(() => getOutcome('w1', 'public', 'en', 'typo'), RangeError);
  assert.equal(assessPrediction(undefined, {}), false);
  assert.equal(assessPrediction('unknown', {signal:'unknown'}), false);
});
