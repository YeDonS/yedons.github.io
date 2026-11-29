import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createContinuityRun, getContinuityCase, hearViewer, restoreContinuityRun,
  saveFinal, saveInitial, setFairness, setObjection, pinShot, compareShot, reflect, invitationUrl,
} from '../drama/continuity-model.mjs';

const first={continuity:'different',liking:'like',detail:'line',note:'Her silence meant something to me.'};
const second={continuity:'same',liking:'like',detail:'sea',note:'I remembered her looking across the road.'};

test('both languages provide the same scene controls, roles and response choices',()=>{
  const en=getContinuityCase('en'), zh=getContinuityCase('zh-Hans');
  assert.equal(zh.hook,'你认得这张脸。你还认得她吗？');
  for (const field of ['memories','variants','continuityOptions','likingOptions','detailOptions','viewers','fairnessOptions']) {
    assert.deepEqual(en[field].map(i=>i.id),zh[field].map(i=>i.id));
  }
  for (const story of [en,zh]) {
    assert.equal(story.memories.length,3);
    const [original,swap,rewrite]=story.variants;
    assert.equal(original.line,swap.line);
    assert.notEqual(original.face,swap.face);
    assert.equal(original.face,rewrite.face);
    assert.notEqual(original.line,rewrite.line);
    for (const viewer of story.viewers) {
      assert.deepEqual(Object.keys(viewer.quote),story.variants.map(v=>v.id));
      assert.equal(new Set(Object.values(viewer.quote)).size,3);
    }
  }
  assert.equal(zh.variants[0].line,'我想留在这里。');
  assert.equal(zh.variants[2].line,'明早，我想坐一次去海边的车。');
});

test('each cut keeps its first reading when a viewer leads to a different answer',()=>{
  const fresh=createContinuityRun();
  assert.throws(()=>hearViewer(fresh,'rewrite','regular'),RangeError);
  assert.throws(()=>saveFinal(fresh,'rewrite',second),RangeError);
  const committed=saveInitial(fresh,'rewrite',first);
  assert.equal(fresh.variants.rewrite.initial,null);
  assert.throws(()=>saveInitial(committed,'rewrite',second),RangeError);
  assert.throws(()=>saveInitial(committed,'swap',{...first,liking:undefined}),RangeError);
  let run=hearViewer(committed,'rewrite','regular');
  run=saveFinal(run,'rewrite',second);
  assert.deepEqual(run.variants.rewrite.initial,first);
  assert.deepEqual(run.variants.rewrite.final,second);
  assert.equal(run.variants.swap.initial,null);
  assert.equal(hearViewer(run,'rewrite','regular'),run);
  const next=hearViewer(run,'rewrite','newcomer');
  assert.equal(next.variants.rewrite.final,null);
  assert.deepEqual(next.variants.rewrite.heard,['regular','newcomer']);
  assert.deepEqual(next.variants.rewrite.initial,first);
  assert.deepEqual(restoreContinuityRun(JSON.parse(JSON.stringify(next))),next);
  const other=saveInitial(run,'swap',{...first,continuity:'same',liking:'dislike'});
  assert.deepEqual(other.variants.rewrite,run.variants.rewrite);
  assert.equal(other.variants.swap.initial.liking,'dislike');
});

test('holding a judgment, objecting to a cut and naming who was treated unfairly are separate choices',()=>{
  const initial=saveInitial(createContinuityRun(),'original',first);
  assert.throws(()=>setObjection(initial,'original',true),RangeError);
  const held=saveFinal(initial,'original',first);
  assert.deepEqual(held.variants.original.heard,[]);
  assert.deepEqual(held.variants.original.final,first);
  assert.equal(held.variants.original.objection,false);
  assert.throws(()=>setFairness(held,'original',['character']),RangeError);
  const objected=setObjection(held,'original',true);
  assert.deepEqual(setFairness(objected,'original',['nobody']).variants.original.fairness,['nobody']);
  assert.throws(()=>setFairness(objected,'original',['character','nobody']),RangeError);
  const answered=setFairness(objected,'original',['character','viewers']);
  assert.deepEqual(restoreContinuityRun(answered),answered);
  assert.deepEqual(setObjection(answered,'original',false).variants.original.fairness,[]);
  assert.equal(hearViewer(answered,'original','creator').variants.original.objection,false);
});

test('replays reject impossible phases, unknown codes and oversized notes',()=>{
  const fresh=createContinuityRun();
  assert.throws(()=>saveInitial(fresh,'rewrite',{...first,note:'🎬'.repeat(281)}),RangeError);
  const valid=saveInitial(fresh,'rewrite',{...first,note:'🎬'.repeat(280)});
  assert.deepEqual(restoreContinuityRun(valid),valid);
  for (const bad of [{heard:['creator']},{heard:['no-such-viewer']},{final:first},{objection:true},{fairness:['nobody']}]) {
    assert.equal(restoreContinuityRun({...fresh,variants:{...fresh.variants,original:{...fresh.variants.original,...bad}}}),null);
  }
  assert.equal(restoreContinuityRun({...valid,caseId:'other'}),null);
});

test('original shots can be pinned before a reading and interpreted after one',()=>{
  const fresh=pinShot(createContinuityRun(),'sea');
  assert.throws(()=>pinShot(fresh,'unknown'),RangeError);
  assert.throws(()=>compareShot(fresh,'rewrite','sea'),RangeError);
  let run=saveInitial(fresh,'rewrite',{...first,shot:fresh.pinnedShot});
  run=compareShot(run,'rewrite','sea');
  assert.equal(compareShot(run,'rewrite','sea'),run);
  run=pinShot(run,'wait');
  run=saveFinal(run,'rewrite',{...second,shot:run.pinnedShot});
  run=reflect(run,'rewrite','keep','Keep her deciding for herself.');
  run=reflect(run,'rewrite','loss','I missed the silence.');
  assert.equal(run.variants.rewrite.initial.shot,'sea');
  assert.equal(run.variants.rewrite.final.shot,'wait');
  assert.deepEqual(restoreContinuityRun(JSON.parse(JSON.stringify(run))),run);
  const legacy=JSON.parse(JSON.stringify(createContinuityRun()));
  delete legacy.pinnedShot;
  for(const variant of Object.values(legacy.variants)){delete variant.comparedShots;delete variant.keep;delete variant.loss;}
  assert.deepEqual(restoreContinuityRun(legacy),createContinuityRun());
  for(const language of ['en','zh'])for(const shot of getContinuityCase(language).memories){
    const pair=getContinuityCase(language).readings[shot.id];
    assert.equal(new Set(pair).size,2);
  }
});

test('an invitation contains only the named cut and language even when copied from a private replay',()=>{
  const url=new URL(invitationUrl('https://study.example/drama/?person=p3&seed=17#last-bus=private-notes','zh','rewrite'));
  assert.equal(url.pathname,'/drama/');
  assert.deepEqual(Object.fromEntries(url.searchParams),{lang:'zh',mode:'story',invite:'rewrite'});
  assert.equal(url.hash,'');
  assert.throws(()=>invitationUrl(url,'en','unknown'),RangeError);
});
