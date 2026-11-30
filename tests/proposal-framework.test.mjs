import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {people} from '../lab-ui/network.mjs';
import {
  cohortForResident, informationVisibility, rankDuties, residentWeightBasis,
  stakeholderCohorts, summarizePreferenceDivergence,
} from '../advice/proposal-framework.mjs';
import {compare} from '../advice/results.mjs';

const replay = JSON.parse(await readFile(new URL('../advice/replay.json', import.meta.url), 'utf8'));
const rewrite = JSON.parse(await readFile(new URL('../advice/example-intervention.json', import.meta.url), 'utf8'));

test('Rossian weights cover all eight residents once and keep every profile at 100%', () => {
  const members = stakeholderCohorts.flatMap(cohort => cohort.members);
  assert.deepEqual([...members].sort(), people.map(person => person.id).sort());
  assert.deepEqual(rankDuties('operations').map(row => row.weight), [38, 26, 18, 12, 6]);
  assert.equal(rankDuties('volunteers')[0].id, 'nonMaleficence');
  assert.equal(rankDuties('community')[0].id, 'justice');
  for (const id of [...members, ...stakeholderCohorts.map(cohort => cohort.id)]) {
    const ranking = rankDuties(id);
    assert.equal(ranking.length, 5);
    assert.ok(ranking.every(row => row.weight > 0 && row.label.en && row.label.zh));
    assert.equal(ranking.reduce((total, row) => total + row.weight, 0), 100);
  }
  for (const id of members) {
    assert.notDeepEqual(rankDuties(id), rankDuties(cohortForResident(id).id));
    assert.match(residentWeightBasis(id).en, /H1.*H2/);
  }
});

test('preference counts follow the active run and flag reviewed reason changes', () => {
  const original = summarizePreferenceDivergence(compare(replay));
  const rewritten = summarizePreferenceDivergence(compare(replay, rewrite));
  const removal = summarizePreferenceDivergence(compare(replay, null, 'M01'));
  assert.deepEqual(original.cohorts[0].counts, {publish: 0, check: 1, hold: 3});
  assert.deepEqual(rewritten.cohorts[0].counts, {publish: 0, check: 4, hold: 0});
  assert.deepEqual(removal.reasonChanged, ['p1', 'p5', 'p8']);
  assert.deepEqual(original.reasonChanged, []);
  assert.deepEqual(rewritten.reasonChanged, []);
});

test('information visibility distinguishes direct records, private history and withheld messages', () => {
  const original = compare(replay);
  const removal = compare(replay, null, 'M01');
  const avery = informationVisibility(replay.people[0], removal);
  assert.deepEqual(avery.privateHistory, ['H1', 'H2']);
  assert.deepEqual(avery.publicRecords, ['proposal']);
  assert.deepEqual(avery.received, ['M04']);
  assert.deepEqual(avery.removed, ['M01']);
  assert.deepEqual(avery.directRecords, []);
  assert.ok(!avery.otherBranches.includes('M06'), 'own outgoing route is not an unheard branch');
  assert.ok(avery.otherBranches.includes('M02'));
  const morgan = informationVisibility(replay.people[1], original);
  assert.deepEqual(morgan.directRecords, ['M02']);
  assert.deepEqual(morgan.received, ['M02', 'M11']);
  assert.deepEqual(morgan.removed, []);
  const withoutForm = informationVisibility(replay.people[1], compare(replay, null, 'M02'));
  assert.deepEqual(withoutForm.directRecords, []);
  assert.deepEqual(withoutForm.removed, ['M02']);
});
