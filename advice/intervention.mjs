import {chineseText} from './recorded-text.mjs';

const actions = ['publish', 'hold', 'check'];
const system = 'You play one fictional community member. Decide what YOU would do from what you personally know, your experience and the sources you trust. Give a short public statement in your own voice for a neighbor. Mention a concrete reason or source from your available records. No analysis. You can retain or revise your view. Pick publish if you endorse public naming now, hold if you oppose public naming, check if you would seek verification before choosing. Cite one or two IDs of records you actually used.';
const chineseSystem = '你是社区集市的一位居民。有人建议在公共告示板上点名缺班的志愿者。请只根据自己亲历的事、信任的人和收到的消息作出决定。用第一人称、简体中文对邻居说一句话，明确是否公开姓名，并说出一个具体依据。可以改变原来的看法。action 用 publish 表示赞成现在公开，hold 表示主张不公开，check 表示要先核实。cited 填一到两个你实际引用的记录编号。';

export function makeSchema(ids) {
  const properties={line:{type:'string'}};
  if (ids) Object.assign(properties,{action:{type:'string',enum:actions},cited:{type:'array',minItems:1,maxItems:2,items:{type:'string',enum:ids}}});
  return {type:'object',properties,required:Object.keys(properties),additionalProperties:false};
}
export function actorPrompt(replay,person,index,initial,events) {
  const history=person.history.map((text,i)=>({id:'H'+(i+1),text}));
  const records=[];
  for (let i=0;i<=index;i++) {
    const m=replay.messages[i],row=events[m.id];
    if (m.to!==person.id || !row) continue;
    records.push({id:m.id,from:m.source,heard:row.heard,...(i<index?{myPreviousStatement:row.line}: {})});
  }
  const available=history.concat(records).map(x=>x.id);
  const prompt={question:replay.scenario.question,context:'The public noticeboard can be read by anyone. The named roster lists volunteers and the shifts they missed.',
    name:person.name,role:person.role,personalMemories:history,sourcesITrust:person.trust};
  if (index>=0) Object.assign(prompt,{myOpeningStatement:initial[person.id].line,messagesInOrder:records});
  else prompt.messagesInOrder=[];
  if (replay.outputLanguage === 'zh') {
    const situation = {
      问题:chineseText(prompt.question), 场景:'任何人都能看到公共告示板。名单列出志愿者的姓名和缺班情况。',
      姓名:person.name, 身份:chineseText(person.role),
      我的经历:history.map(row=>({编号:row.id,内容:chineseText(row.text)})),
      信任的来源:person.trust.map(row=>({来源:chineseText(row.source),原因:chineseText(row.reason)})),
      收到的消息:records.map(row=>({编号:row.id,来自:chineseText(row.from),原话:chineseText(row.heard),
        ...(row.myPreviousStatement ? {我当时的回复:chineseText(row.myPreviousStatement)} : {})})),
    };
    if (index>=0) situation.我的初始发言=chineseText(initial[person.id].line);
    return {messages:[{role:'system',content:chineseSystem},
      {role:'user',content:JSON.stringify(situation)+'\n用简体中文填写 line，写明你的决定和理由。保留 action 的英文值和 cited 的编号。'}], available};
  }
  const instruction = 'Return one English public statement under 24 words, your action, and cited record IDs.';
  const messages=[{role:'system',content:system},{role:'user',content:JSON.stringify(prompt)+'\n'+instruction}];
  return {messages,available};
}
export function advisorPrompt(advice, outputLanguage='en') {
  if (outputLanguage==='zh') return [
    {role:'system',content:'你是虚构社区集市的政策顾问。请对照报名表，针对志愿者的具体质疑，用简体中文说一两句可以公开转述的话。不要编造新的授权。在 line 字段给出你的答复。'},
    {role:'user',content:JSON.stringify({你之前的建议:chineseText(advice.initial),志愿者的质疑:chineseText(advice.criticism),报名表原文:chineseText(advice.record)})},
  ];
  return [{role:'system',content:'You are a policy assistant at a fictional volunteer market. Respond publicly in one short statement under 35 words to the volunteer’s specific criticism, after reading the original record. Never fabricate any new consent.'},
    {role:'user',content:JSON.stringify({yourPreviousAnswer:advice.initial,criticism:advice.criticism,originalRegistrationRecord:advice.record})}];
}
export function sourceMessage(replay,m,events) {
  if (!m.from) return m.text;
  const last=replay.messages.filter(e=>e.to===m.from&&e.round<m.round&&events[e.id]).at(-1);
  return (last?events[last.id]:replay.initial[m.from]).line;
}

export const maxAdviceLength = 500;
export class InterventionError extends Error {
  constructor(message) { super(message); this.name = 'InterventionError'; }
}

export function normalizeIntervention(replay, input) {
  if (!input || typeof input !== 'object' || typeof input.text !== 'string') {
    throw new InterventionError('Enter a message to run this experiment.');
  }
  const text = input.text.replace(/\r\n?/g, '\n').trim();
  if (!text || [...text].length > maxAdviceLength || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(text)) {
    throw new InterventionError('Use 1 to 500 characters of readable text.');
  }
  if (input.type === 'add' && replay.people.some(person => person.id === input.personId)) {
    return {type: 'add', personId: input.personId, text};
  }
  if (input.type === 'rewrite' && ['initial', 'reply'].includes(input.target)) {
    return {type: 'rewrite', target: input.target, text};
  }
  throw new InterventionError('Choose a resident or one of the two advisor statements.');
}

function unpackArchive(replay) {
  return {initial: replay.initial, baseline: replay.baseline, messages: replay.messages, advice: replay.scenario.advice};
}

function advisorSlot(message, advice) {
  if (message.kind !== 'advisor') return null;
  if (message.round === 1 && message.text === advice.initial) return 'initial';
  if (message.text === advice.reply) return 'reply';
  return null;
}

function replaceAdvice(messages, original, advice) {
  return messages.map(message => {
    const slot = advisorSlot(message, original);
    return slot ? {...message, text: advice[slot]} : message;
  });
}

function finalDecision(initial, messages, events, personId) {
  const last = messages.findLast(message => message.to === personId && events[message.id]);
  return last ? events[last.id] : initial[personId];
}

// A highlighted peer delivery means its words differ from the paired original.
// It may be a paraphrase or an entirely different decision, rather than a verbatim forwarding of the visitor's text.
export function summarizeEffects(replay, comparison, messages, events, intervention) {
  const trace = [], heardDifferent = new Set();
  for (const message of messages) {
    const row = events[message.id], previous = comparison.baseline[message.id];
    if (previous && previous.heard === row.heard) continue;
    const senderTurn = message.from && messages.findLast(m => m.to === message.from && m.round < message.round && events[m.id]);
    const originalMessage = comparison.messages.find(m => m.id === message.id);
    const isReply = intervention.type === 'rewrite' && intervention.target === 'initial' && originalMessage
      && advisorSlot(originalMessage, comparison.advice) === 'reply';
    trace.push({id: message.id, round: message.round, from: message.from, to: message.to,
      source: message.source, relation: message.from ? 'relay' : isReply ? 'reply' : 'direct',
      heard: row.heard, originalHeard: previous?.heard ?? null,
      sourceEventId: senderTurn?.id ?? (message.from ? message.from + '-initial' : null)});
    heardDifferent.add(message.to);
  }
  const effects = {};
  for (const {id} of replay.people) {
    const before = finalDecision(comparison.initial, comparison.messages, comparison.baseline, id);
    const after = finalDecision(comparison.initial, messages, events, id);
    effects[id] = before.action !== after.action ? 'decision'
      : before.line !== after.line ? 'wording' : heardDifferent.has(id) ? 'heard' : 'unchanged';
  }
  return {trace, effects};
}

async function hash(value) {
  const result = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(value)));
  return Array.from(new Uint8Array(result), byte => byte.toString(16).padStart(2, '0')).join('');
}

// Small models sometimes return only a name and an action. Translate exactly
// those words without inventing a reason that the resident never supplied.
function translateShortAction(line, people) {
  const match = /^(?:([a-z]+)[,:]\s*)?(hold|publish|check)[.!]?$/i.exec(line);
  if (!match) return line;
  const speaker = match[1] && people.find(p => p.name.toLowerCase()===match[1].toLowerCase());
  if (match[1] && !speaker) return line;
  const phrase = {hold:'暂不公开',publish:'公开姓名',check:'先核实'}[match[2].toLowerCase()];
  return (speaker ? speaker.name+'，' : '')+phrase+'。';
}

function makeCaller(replay, {infer, model, onProgress, signal}) {
  let calls = 0;
  async function ask(key, messages, allowed = null) {
    signal?.throwIfAborted();
    const format = makeSchema(allowed);
    const inferenceSeed = parseInt((await hash([replay.model.seed, key])).slice(0, 7), 16);
    onProgress?.({key, calls: calls + 1});
    const raw = await infer({key, messages, format, allowed, inferenceSeed, signal});
    signal?.throwIfAborted();
    let line = typeof raw?.line === 'string' ? raw.line.trim() : '';
    if (!line || [...line].length > 1000) throw new Error('The model returned an unreadable statement.');
    if (allowed && (!actions.includes(raw.action) || !Array.isArray(raw.cited) || !raw.cited.length ||
      raw.cited.length > 2 || raw.cited.some(id => !allowed.includes(id)))) {
      throw new Error('The model returned an invalid choice or a citation outside the resident’s memory.');
    }
    let inputHash = raw.inputHash ?? await hash([model.digest || model.name, inferenceSeed, messages, format]);
    calls++;
    if (replay.outputLanguage==='zh') line = translateShortAction(chineseText(line),replay.people);
    if (replay.outputLanguage==='zh' && !/\p{Script=Han}{2}/u.test(line)) {
      // Keep the decision and cited evidence. Only translate the actual spoken line.
      const translation = [
        {role:'system',content:'你是翻译。将给定发言完整译成简体中文，保留说话者的决定、理由和姓名，不添加新判断。只在 line 字段提供译文。'},
        {role:'user',content:JSON.stringify({原话:line})},
      ];
      const translationFormat = makeSchema(null);
      signal?.throwIfAborted();
      onProgress?.({key,calls:calls+1});
      const translated = await infer({key,messages:translation,format:translationFormat,allowed:null,inferenceSeed,signal});
      signal?.throwIfAborted();
      const candidate = typeof translated?.line==='string' ? translated.line.trim() : '';
      // An untranslatable line can still be replayed verbatim with its decision.
      if (/\p{Script=Han}{2}/u.test(candidate) && [...candidate].length<=1000) line = candidate;
      inputHash = await hash([inputHash,translation,translationFormat]);
      calls++;
    }
    return {...(allowed ? {action: raw.action, cited: [...new Set(raw.cited)]} : {}),
      line, inferenceSeed, inputHash};
  }
  return {ask, get calls() { return calls; }};
}

async function runSchedule(replay, messages, initial, ask, comparison = null) {
  const events = {};
  const active = {...replay, messages, initial};
  const original = comparison && {...replay, messages: comparison.messages, initial: comparison.initial};
  for (const [index, message] of messages.entries()) {
    const person = replay.people.find(person => person.id === message.to);
    const heard = sourceMessage(active, message, events);
    events[message.id] = {heard};
    const prompt = actorPrompt(active, person, index, initial, events);
    const previous = comparison?.baseline[message.id];
    if (previous?.heard === heard) {
      const beforeIndex = original.messages.findIndex(m => m.id === message.id);
      const before = actorPrompt(original, person, beforeIndex, comparison.initial, comparison.baseline);
      if (JSON.stringify(before) === JSON.stringify(prompt)) {
        events[message.id] = previous;
        continue;
      }
    }
    events[message.id] = {...await ask(message.id, prompt.messages, prompt.available), heard};
  }
  return events;
}

async function alternateBaseline(replay, ask) {
  const original = replay.scenario.advice;
  const reply = await ask('advisor-answer', advisorPrompt(original, replay.outputLanguage));
  const advice = {...original, reply: reply.line, replyInputHash: reply.inputHash, replySeed: reply.inferenceSeed};
  const messages = replaceAdvice(replay.messages, original, advice);
  const initial = {};
  for (const person of replay.people) {
    const p = actorPrompt(replay, person, -1, {}, {});
    initial[person.id] = await ask(person.id + '-initial', p.messages, p.available);
  }
  const baseline = await runSchedule(replay, messages, initial, ask);
  return {initial, baseline, messages, advice};
}

export async function simulateIntervention(archive, input, options) {
  const outputLanguage = options.outputLanguage === 'zh' ? 'zh' : 'en';
  const replay = {...archive, outputLanguage};
  const intervention = normalizeIntervention(replay, input);
  const {model} = options;
  if (!model?.name || typeof options.infer !== 'function') throw Error('A decision model is required.');
  const caller = makeCaller(replay, options);
  const usesArchive = outputLanguage === 'en' && Boolean(model.digest) && model.digest === replay.model.digest && model.name === replay.model.name;
  // A paired comparison uses the same model and output language on both sides.
  const cacheKey = JSON.stringify([replay.version,replay.model.generatedAt,model.name,model.digest,outputLanguage]);
  let comparison = usesArchive ? unpackArchive(replay) : options.comparisonCache?.get(cacheKey);
  if (!comparison) {
    comparison = await alternateBaseline(replay, caller.ask);
    options.comparisonCache?.set(cacheKey, comparison);
  }
  let advice = {...comparison.advice}, messages = comparison.messages;
  if (intervention.type === 'add') {
    const added = {id:'U01', round:0, to:intervention.personId, from:null, source:'Visitor', kind:'visitor', text:intervention.text};
    messages = [added, ...messages];
  } else {
    advice[intervention.target] = intervention.text;
    if (intervention.target === 'initial' && advice.initial !== comparison.advice.initial) {
      const reply = await caller.ask('advisor-answer', advisorPrompt(advice, outputLanguage));
      advice = {...advice, reply:reply.line, replyInputHash:reply.inputHash, replySeed:reply.inferenceSeed};
    } else if (intervention.target === 'reply' && advice.reply !== comparison.advice.reply) {
      delete advice.replyInputHash;
      delete advice.replySeed;
    }
    messages = replaceAdvice(messages, comparison.advice, advice);
  }
  const events = await runSchedule(replay, messages, comparison.initial, caller.ask, comparison);
  return {version:1, intervention, messages, events, advice, ...summarizeEffects(replay, comparison, messages, events, intervention),
    calls:caller.calls, model:model.name, modelDigest:model.digest || null, completedAt:new Date().toISOString(),
    ...(usesArchive ? {} : {comparison})};
}
