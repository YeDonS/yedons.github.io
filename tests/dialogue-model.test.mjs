import assert from 'node:assert/strict';
import test from 'node:test';
import {getClue} from '../advice/credit-model.mjs';
import {compareDialogueTurns, dialogueActions, runDialogueComparison as compare} from '../advice/dialogue-model.mjs';

const options = {world:'w2',clue:'none',channel:'private',rounds:3,language:'en',
  original:'I left your name out. I can correct my post.',edited:'I left your name out. Would you like to post first?'};
const exampleModel = {name:'test-model',digest:'fixture'};
const currentSpeaker = request => request.speaker;

// Tests concerning histories provide fixture speech and a label. The model
// requests these in separate passes, just as both live backends do.
function runDialogueComparison(input,{infer,...options}) {
  let last;
  return compare(input,{...options,infer:async request => {
    if (request.format?.properties.choice) {
      assert.ok(request.messages[1].content.includes(last.line));
      return {choice:'ABCDE'[dialogueActions.indexOf(last.action)]};
    }
    last = await infer(request);
    return {line:last.line};
  }});
}

test('matched branches have isolated histories, equal seeds and separate speaker knowledge', async () => {
  const calls = [], events = [], progress = [];
  const result = await runDialogueComparison(options, {
    model:exampleModel, onTurn:event=>events.push(event), onProgress:event=>progress.push(event),
    infer(request) {
      const conversation = request.messages.slice(1);
      const branch = conversation.some(m=>m.content===options.original) ? 'left' : 'right';
      assert.ok(conversation.some(m=>m.content === (branch === 'left' ? options.original : options.edited)));
      const speaker = currentSpeaker(request);
      assert.equal(request.messages[0].role,'system');
      assert.equal(request.speechMessages[0].role,'system');
      assert.deepEqual(request.speechMessages.slice(1),conversation);
      assert.doesNotMatch(request.speechMessages[0].content,/\b(line|action|enum|JSON)\b/i);
      assert.ok(conversation.every((msg,i) => msg.role === (i%2 ? 'assistant' : 'user')));
      assert.ok(!conversation.some(msg => msg.content.includes(branch === 'left' ? 'right-only' : 'left-only')));
      assert.equal(conversation.at(-1).role,'user');
      if (speaker === 'Morgan' && conversation.length === 1) {
        assert.equal(conversation[0].content,branch === 'left' ? options.original : options.edited);
      }
      if (speaker === 'Avery') assert.ok(conversation.at(-1).content.includes(branch+'-only'));
      const response = {line:branch+'-only-'+request.inferenceSeed};
      if (speaker === 'Morgan') response.action = 'request-floor';
      calls.push({branch,system:request.messages[0].content,speaker,seed:request.inferenceSeed,line:response.line,seen:conversation.map(m=>m.content)});
      return response;
    },
  });
  assert.equal(calls.length,10);
  assert.equal(events.length,calls.length);
  assert.deepEqual(progress.map(p=>p.completed),Array.from({length:10},(_,i)=>i));
  assert.ok(progress.every(p=>p.total===10));
  assert.deepEqual(calls.filter(c=>c.branch==='left').map(c=>[c.system,c.seed]),
    calls.filter(c=>c.branch==='right').map(c=>[c.system,c.seed]));
  for (const branch of ['left','right']) {
    const sameBranch = calls.filter(c=>c.branch===branch);
    for (let i=1; i<sameBranch.length; i++) {
      assert.ok(sameBranch[i].seen.includes(sameBranch[i-1].line));
      assert.ok(sameBranch.slice(0,i).every(call=>sameBranch[i].seen.includes(call.line)));
    }
  }
  assert.equal(result.firstWordingChange,1);
  assert.equal(result.firstActionChange,null);
  assert.equal(result.original.turns.length,3);
  assert.equal(result.edited.turns.at(-1).avery,null);
});

test('identical openings and a retained baseline reuse exact predictions within one model', async () => {
  let calls = 0;
  const cache = new Map();
  const options2 = {...options, rounds:2, channel:'public'};
  const run = (edited,model) => runDialogueComparison({...options2,edited}, {
    model,cache,infer:request => {
      calls++;
      const speaker = currentSpeaker(request);
      assert.ok(request.messages[0].content.includes('project group chat'));
      return speaker === 'Morgan' ? {line:'Thanks '+calls,action:'acknowledge'} : {line:'Understood '+calls};
    },
  });
  const first = await run(options.original,exampleModel);
  assert.equal(calls,3);
  assert.deepEqual(first.original,first.edited);
  assert.equal(first.firstWordingChange,null);
  assert.equal(first.firstActionChange,null);
  const second = await run(options.edited,exampleModel);
  assert.deepEqual(second.original,first.original);
  assert.equal(calls,6);
  const third = await run(options.edited,{...exampleModel,digest:'another'});
  assert.notDeepEqual(third.original,first.original);
  assert.equal(calls,12);
});

test('private preferences are isolated until a direct answer or generated disclosure reaches Avery', async () => {
  for (const language of ['en','zh']) {
    for (const clue of ['none','profile','history','ask']) {
      const worlds = {};
      for (const world of ['w1','w2']) {
        const bySpeaker = {};
        await runDialogueComparison({...options,world,clue,language,rounds:2,edited:options.original}, {
          infer:request => {
            const speaker = currentSpeaker(request);
            bySpeaker[speaker] ??= request.messages;
            return {line:language === 'zh' ? '我知道了。' : 'I understand.',action:'acknowledge'};
          },
        });
        worlds[world] = bySpeaker;
        if (clue === 'ask') {
          assert.ok(bySpeaker.Avery.some(message => message.content === getClue(world,'ask',language).text));
        }
        if (['profile','history'].includes(clue))
          assert.ok(bySpeaker.Avery[0].content.includes(getClue(world,clue,language).text));
      }
      assert.notDeepEqual(worlds.w1.Morgan,worlds.w2.Morgan);
      if (clue === 'ask') assert.notDeepEqual(worlds.w1.Avery,worlds.w2.Avery);
      else assert.deepEqual(worlds.w1.Avery,worlds.w2.Avery);
    }
  }
});

test('first literal change and first category change can occur on different rounds', () => {
  const row = (round,line,action) => ({round,morgan:{line,action}});
  const original = [row(1,'Café sounds good.','acknowledge'),row(2,'Yes, that works.','acknowledge'),row(3,'Thanks.','acknowledge')];
  const edited = [row(1,'Cafe\u0301  sounds\ngood.','acknowledge'),row(2,'Yes! That works.','acknowledge'),row(3,'I want to explain.','request-floor')];
  const comparison = compareDialogueTurns(original,edited);
  assert.deepEqual(comparison.differences.map(d=>[d.wordingChanged,d.actionChanged]),[[false,false],[true,false],[true,true]]);
  assert.equal(comparison.firstWordingChange,2);
  assert.equal(comparison.firstActionChange,3);
  assert.deepEqual(comparison.firstGeneratedDifference,{round:2,speaker:'Morgan'});
  original[0].avery = {line:'I will post now.'};
  edited[0].avery = {line:'I will send the draft first.'};
  const withFollowUp = compareDialogueTurns(original,edited);
  assert.deepEqual(withFollowUp.firstGeneratedDifference,{round:1,speaker:'Avery'});
  assert.equal(withFollowUp.differences[0].averyWordingChanged,true);
});

test('invalid input, failed inference and cancellation never create a completed counterfactual', async () => {
  const o = {...options, rounds:2};
  for (const bad of [{rounds:1},{world:'x'},{original:'   '},{edited:'a'.repeat(501)},{channel:'mixed'}]) {
    await assert.rejects(runDialogueComparison({...o,...bad},{infer:()=>assert.fail('unexpected inference')}),RangeError);
  }
  let accepted = 0;
  await assert.rejects(runDialogueComparison(o,{
    infer:()=>accepted ? {line:'Missing tag'} : {line:'Okay.',action:'acknowledge'},
    onTurn:()=>{accepted++;},
  }),/incomplete turn/);
  assert.equal(accepted,1);
  const controller = new AbortController();
  const turns = [];
  await assert.rejects(runDialogueComparison(o,{
    signal:controller.signal,
    infer:()=>{ controller.abort(); return {line:'Late reply.',action:'acknowledge'}; },
    onTurn:event=>turns.push(event),
  }),{name:'AbortError'});
  assert.deepEqual(turns,[]);
});

test('a direct echo or wrong-speaker label gets one repair, with no failed draft in later memory', async () => {
  let calls = 0;
  const run = await runDialogueComparison({...options,rounds:2,edited:options.original}, {
    infer:request => {
      calls++;
      if (calls === 1) return {line:options.original,action:'other'};
      if (calls === 2) {
        assert.match(request.messages[0].content,/Try again/);
        assert.match(request.speechMessages[0].content,/Try again/);
        assert.deepEqual(request.speechMessages.slice(1),request.messages.slice(1));
        assert.equal(request.inferenceSeed,73);
        return {line:'Please leave room for me to present my own clip.',action:'request-floor'};
      }
      return currentSpeaker(request) === 'Avery' ? {line:'Okay, I will leave you the floor.'} : {line:'Thank you.',action:'acknowledge'};
    },
  });
  assert.equal(calls,4);
  assert.equal(run.original.turns[0].morgan.retried,true);
  assert.deepEqual(run.original,run.edited);
  for (const [language,bad] of [['en','**Avery:** Hello'],['zh','Avery：我会帮忙。']]) {
    let count=0;
    await assert.rejects(runDialogueComparison({...options,language},{
      infer:()=>{count++; return {line:bad,action:'other'};},
      onTurn:()=>assert.fail('invalid voice was displayed'),
    }),/other speaker/);
    assert.equal(count,2);
  }
});

test('action classification sees only the accepted spoken reply and records its own label',async () => {
  const seedLog=[];
  const run = await compare({...options,edited:options.original,rounds:2},{
    infer:request => {
      if (request.plainSpeech) {
        assert.equal(request.format,null);
        assert.deepEqual(request.speechMessages,request.messages);
        assert.equal(request.messages.at(-1).role,'user');
        if (request.inferenceSeed===73) {
          assert.equal(request.messages[2].role,'assistant');
          assert.match(request.messages[2].content,/never mentioned me/);
        }
        const line=request.speaker === 'Morgan' ? 'Can I show my clip first?' : 'Yes, go ahead.';
        return {line,action:'acknowledge'};
      }
      assert.equal(request.messages.length,2);
      assert.equal(request.messages[1].content,'Message: Can I show my clip first?\nGive its letter.');
      assert.ok(!request.messages[0].content.includes(options.original));
      seedLog.push(request.inferenceSeed);
      return {choice:'C'};
    },
  });
  assert.deepEqual(seedLog,[73,75]);
  assert.ok(run.original.turns.every(row=>row.morgan.action==='request-floor'));
  const controller=new AbortController();
  await assert.rejects(compare({...options,rounds:2},{
    signal:controller.signal,
    infer:request=>{
      if (request.plainSpeech) return {line:'Thanks!'};
      controller.abort();
      return {choice:'A'};
    },
    onTurn:()=>assert.fail('classified after cancellation'),
  }),{name:'AbortError'});
});

test('Mandarin model labels distinguish volunteering an explanation from asking a question', async () => {
  const samples=['不麻烦你，这段我自己给大家讲。','你说要修改，指的是哪一页？'];
  const labels=['C','D'];
  let classified=0;
  const result=await compare({...options,language:'zh',rounds:2,edited:options.original},{
    infer:request=>{
      if (request.plainSpeech) {
        return {line:request.speaker==='Avery' ? '我知道了。' : samples[classified]};
      }
      assert.equal(request.messages[1].content,'消息：'+samples[classified]+'\n选哪一个字母？');
      assert.match(request.messages[0].content,/C = 我来说/);
      assert.match(request.messages[0].content,/D = 向你问/);
      assert.deepEqual(request.format.properties.choice.enum,['A','B','C','D','E']);
      return {choice:labels[classified++]};
    },
  });
  assert.deepEqual(result.original.turns.map(turn=>turn.morgan.action),['request-floor','clarify']);
});

test('a persistent unprefixed echo is flagged and becomes the actual next line in both branches', async () => {
  const question='When can I show the team how my prototype works?';
  let retries=0;
  const events=[];
  const result=await runDialogueComparison({...options,edited:options.original,rounds:2},{
    onTurn:turn=>events.push(turn),
    infer:request=>{
      if (request.speaker==='Avery') {
        assert.equal(request.messages.at(-1).content,question);
        retries++;
        return {line:question};
      }
      if (request.inferenceSeed===73) return {line:question,action:'request-floor'};
      assert.equal(request.messages.at(-1).content,question);
      return {line:'I can show them tomorrow.',action:'request-floor'};
    },
  });
  assert.equal(retries,2);
  const avery=result.original.turns[0].avery;
  assert.deepEqual(avery,{line:question,echoed:true,retried:true});
  assert.deepEqual(result.original,result.edited);
  assert.ok(events.filter(turn=>turn.speaker==='Avery').every(turn=>turn.echoed && turn.retried));
  assert.equal(result.original.turns[1].morgan.line,'I can show them tomorrow.');
});
