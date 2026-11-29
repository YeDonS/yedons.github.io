import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dialogueURL,readDialogueReplay,validateDialogue} from '../advice/dialogue-store.mjs';
import {getSeedSchedule} from '../advice/dialogue-model.mjs';

const base='https://yedons.github.io/advice/after-the-talk.html?unrelated=1#case=old';
const branch=(opening,finalAction) => ({opening,turns:[
  {round:1,morgan:{line:'先把海报给我看看。',action:'clarify'},avery:{line:'好，我把草稿发给你。'}},
  {round:2,morgan:{line:'可以。',action:finalAction},avery:null},
]});
const sample={version:1,world:'w2',clue:'history',language:'zh',channel:'private',rounds:2,
  model:{name:'test',digest:'1'.repeat(40)},original:branch('我可以先发给你看。','acknowledge'),
  edited:branch('我可以先发给你看吗？','request-floor')};

test('a shared snapshot restores Unicode text and each speaker, independent of other page state', () => {
  const value=structuredClone(sample);
  value.edited.turns[0].avery.line='好的，先发给你。🎞️';
  value.edited.turns[0].avery.retried=true;
  value.edited.turns[0].avery.echoed=true;
  const url=new URL(dialogueURL(value,base));
  assert.equal(url.searchParams.get('mode'),'live');
  assert.equal(url.searchParams.has('unrelated'),false);
  assert.equal(url.pathname,new URL(base).pathname);
  const restored=readDialogueReplay(url);
  assert.deepEqual(restored.edited,value.edited);
  assert.deepEqual(restored.original,value.original);
  assert.deepEqual(restored.seedSchedule,getSeedSchedule(2));
  assert.deepEqual(restored.firstGeneratedDifference,{round:1,speaker:'Avery'});
  assert.equal(restored.firstActionChange,2);
  assert.equal(restored.firstWordingChange,null);
});

test('stored comparisons are reconstructed from real turns and invalid input is rejected', () => {
  const value=validateDialogue({...sample,firstActionChange:1,differences:[{wordingChanged:true}]});
  assert.equal(value.firstActionChange,2);
  assert.equal(value.firstGeneratedDifference,null);
  for (const change of [{world:'w3'},{rounds:3},{original:branch('','clarify')},{channel:'not-a-channel'},
    {edited:branch('okay','something')},{edited:branch('a'.repeat(501),'acknowledge')}]) {
    const bad={...sample,...change};
    assert.equal(validateDialogue(bad),null);
    assert.throws(()=>dialogueURL(bad,base));
  }
  for (const hash of ['#case=old','#dialogue=🌿','#dialogue=AA','#dialogue='+('x'.repeat(52000))]) {
    assert.equal(readDialogueReplay(new URL(hash,base)),null);
  }
});
