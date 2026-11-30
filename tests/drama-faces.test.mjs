import assert from 'node:assert/strict';
import {access, readFile} from 'node:fs/promises';
import test from 'node:test';
import {makeFaceSet, pairForModel} from '../drama/face-pairs.mjs';
import {getObservations, markExposed, recordFirstJudgment} from '../drama/recognition.mjs';

test('a replay or a repeat answer cannot become a new human observation', t => {
  const entries = new Map();
  const storage = {
    get length() { return entries.size; },
    key(index) { return [...entries.keys()][index]; },
    getItem(key) { return entries.get(key) ?? null; },
    setItem(key, value) { entries.set(key, value); },
  };
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {configurable:true, value:storage});
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });

  markExposed('shared');
  recordFirstJudgment('shared', 'different');
  recordFirstJudgment('answered', 'unsure');
  markExposed('answered');
  recordFirstJudgment('answered', 'same');
  assert.deepEqual(Object.keys(getObservations()), ['answered']);
  assert.deepEqual(getObservations().answered, {same:0, different:0, unsure:1, n:1});
});

test('both verdicts use distinct displayed images and the cosine measured for those stills', async () => {
  const root = new URL('../drama/', import.meta.url);
  const data = JSON.parse(await readFile(new URL('face-study-v1.json', root), 'utf8'));
  await Promise.all(data.nodes.map(node => access(new URL(node.image, root))));
  const sourceIndex = new Map(data.nodes.map((node, index) => [node.id, index]));

  for (let seed = 0; seed < 64; seed++) {
    const set = makeFaceSet(data, seed);
    const visible = new Map(set.nodes.map(node => [node.id, node]));
    assert.equal(new Set(set.nodes.map(n => n.image)).size, set.nodes.length);
    assert.equal(set.edges.length, set.nodes.length * (set.nodes.length - 1) / 2);
    assert.ok(set.edges.some(edge => edge.id === set.defaultEdgeId));
    const verdicts = new Set();
    for (const edge of set.edges) {
      const [i, j] = [sourceIndex.get(edge.a), sourceIndex.get(edge.b)].sort((a,b) => a-b);
      assert.equal(edge.id, [edge.a, edge.b].sort().join('~'));
      assert.equal(edge.score, data.scores[i][j-i-1] / data.scale);
      assert.ok(Number.isFinite(edge.score) && Math.abs(edge.score) <= 1);
      const pair = pairForModel(set, edge, seed);
      assert.equal(pair.same, visible.get(edge.a).identity === visible.get(edge.b).identity);
      verdicts.add(pair.same);
    }
    assert.equal(verdicts.size, 2);
  }
});

test('a published faces-v1 link preserves its original map and measured pair', async () => {
  const data = JSON.parse(await readFile(new URL('../drama/face-study-v1.json', import.meta.url)));
  const set = makeFaceSet(data, 3784984511);
  assert.equal(set.defaultEdgeId, 'sa6562d3d~sc1b4b804');
  assert.equal(set.edges.find(edge => edge.id === set.defaultEdgeId).score, .3971);
});

test('the filters produce reproducible, measured sets within the requested collection', async () => {
  const data = JSON.parse(await readFile(new URL('../drama/face-study-v1.json', import.meta.url)));
  const index = new Map(data.nodes.map((node,i) => [node.id,i]));
  for (const collection of ['mixed','library','costume']) {
    const configs = ['broad','near','closest'].map(difficulty => ({collection,difficulty}));
    const sets = configs.map(options => makeFaceSet(data, 81282, options));
    assert.ok(new Set(sets.map(set => set.nodes.map(n => n.id).sort().join(','))).size > 1);
    for (const [position,set] of sets.entries()) {
      assert.deepEqual(set, makeFaceSet(data, 81282, configs[position]));
      assert.equal(new Set(set.nodes.map(node => node.id)).size,8);
      assert.equal(set.edges.length,28);
      const identities = set.nodes.map(node => node.identity);
      if (collection === 'costume') {
        assert.ok(identities.every(id => id.startsWith('c')));
        assert.equal(new Set(identities).size,4);
      }
      if (collection === 'library') {
        assert.ok(identities.every(id => id.startsWith('p')));
        assert.equal(new Set(identities).size,8);
      }
      for (const edge of set.edges) {
        const [i,j] = [index.get(edge.a),index.get(edge.b)].sort((a,b)=>a-b);
        assert.equal(edge.score,data.scores[i][j-i-1]/data.scale);
      }
    }
  }
});
