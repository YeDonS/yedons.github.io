import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import {cases,timings,newVisit,restoreVisit,setBaseline,lockBaseline,commitReading,packVisit,unpackVisit} from '../advice/ack-model.mjs';
import {trackTimes} from '../advice/ack-times.mjs';

test('each fictional source supports one of two claims, with both truth orders represented',()=>{
  assert.equal(cases.length,3);
  assert.equal(new Set(cases.map(c=>c.truth.join(','))).size,2);
  for (const c of cases){
    assert.equal(c.truth.filter(Boolean).length,1);
    for (const l of ['en','zh']) {
      assert.equal(c.claims.filter(line=>line[l]).length,2);
      assert.equal(c.evidence.filter(line=>line[l]).length,2);
      assert.ok(c.original[l]);
      assert.ok(c.transfer.source[l]);
      assert.ok(c.transfer.plans[c.transfer.match][l]);
    }
  }
});

test('nod conditions reuse each bilingual recording and its measured clause boundaries',async()=>{
  for(const c of cases)for(const l of ['en','zh']){
    const times=trackTimes[c.id+'-'+l];
    assert.equal(times.length,4);
    assert.equal(times[0],0);
    assert.ok(times[1] > 1.36 && times[2] > times[1]+1.36 && times[3]>times[2]);
    const track=await readFile(new URL('../advice/media/ack-'+c.id+'-'+l+'.m4a',import.meta.url));
    assert.equal(track.toString('ascii',4,8),'ftyp');
  }
  assert.ok((await stat(new URL('../advice/media/nod.mp4',import.meta.url))).size>1000);
});

test('readings lock per timing, flag repeat exposure, and preserve transfer-source use in shares',()=>{
  const visit=newVisit();
  const first={heard:'yes',endorse:'second',plan:1,watchedToEnd:true};
  assert.ok(commitReading(visit,first));
  assert.equal(commitReading(visit,{...first,plan:0}),false);
  visit.timing=timings[1];
  assert.ok(commitReading(visit,{...first,endorse:'neither'}));
  visit.transfers.course={opened:true,choice:1};
  assert.equal(visit.entries['course-first'].priorExposure,false);
  assert.equal(visit.entries['course-second'].priorExposure,true);
  assert.deepEqual(unpackVisit(packVisit(visit)),visit);
  assert.equal(unpackVisit('invalid'),null);
  assert.equal(restoreVisit({...visit,timing:'unknown'}),null);
  assert.deepEqual(restoreVisit({...visit,transfers:{field:{opened:true,choice:0}}}).transfers,{});
});

test('optional baseline locks at first exposure and stays unknown on an unrecorded trial',()=>{
  const visit=newVisit();
  assert.ok(setBaseline(visit,0));
  lockBaseline(visit);
  assert.equal(setBaseline(visit,1),false);
  assert.equal(visit.baselines['course-first'].plan,0);
  visit.timing='none'; commitReading(visit,{heard:'mixed',endorse:'unclear',plan:2});
  assert.equal(visit.baselines['course-none'].plan,null);
  const restored=unpackVisit(packVisit(visit));
  assert.deepEqual(restored.baselines,visit.baselines);
  assert.equal(restored.entries['course-none'].plan,2);
});
