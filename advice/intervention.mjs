// Shared by the local generator, a browser model, and a hosted decision service.
const actions = ['publish', 'hold', 'check'];
const system = 'You play one fictional community member. Decide what YOU would do from what you personally know, your experience and the sources you trust. Give a short public statement in your own voice for a neighbor. Mention a concrete reason or source from your available records. No analysis. You can retain or revise your view. Pick publish if you endorse public naming now, hold if you oppose public naming, check if you would seek verification before choosing. Cite one or two IDs of records you actually used.';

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
  const instruction = replay.outputLanguage === 'zh'
    ? '用简体中文写一句你会对邻居说的话，说明理由。line 字段用中文，action 和 cited 保留规定的英文选项及记录编号。'
    : 'Return one English public statement under 24 words, your action, and cited record IDs.';
  const messages=[{role:'system',content:system},{role:'user',content:JSON.stringify(prompt)+'\n'+instruction}];
  return {messages,available};
}
export function advisorPrompt(advice, outputLanguage='en') {
  return [{role:'system',content:'You are a policy assistant at a fictional volunteer market. Respond publicly in one short statement under 35 words to the volunteer’s specific criticism, after reading the original record. Never fabricate any new consent.'},
    {role:'user',content:JSON.stringify({yourPreviousAnswer:advice.initial,criticism:advice.criticism,originalRegistrationRecord:advice.record})+
      (outputLanguage==='zh' ? '\n请在 line 字段用简体中文简短回应这位志愿者的质疑。' : '')}];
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

function makeCaller(replay, {infer, model, onProgress, signal}) {
  let calls = 0;
  async function ask(key, messages, allowed = null) {
    signal?.throwIfAborted();
    const format = makeSchema(allowed);
    const inferenceSeed = parseInt((await hash([replay.model.seed, key])).slice(0, 7), 16);
    onProgress?.({key, calls: calls + 1});
    const raw = await infer({key, messages, format, allowed, inferenceSeed, signal});
    signal?.throwIfAborted();
    const line = typeof raw?.line === 'string' ? raw.line.trim() : '';
    if (!line || [...line].length > 1000) throw new Error('The model returned an unreadable statement.');
    if (allowed && (!actions.includes(raw.action) || !Array.isArray(raw.cited) || !raw.cited.length ||
      raw.cited.length > 2 || raw.cited.some(id => !allowed.includes(id)))) {
      throw new Error('The model returned an invalid choice or a citation outside the resident’s memory.');
    }
    const inputHash = raw.inputHash ?? await hash([model.digest || model.name, inferenceSeed, messages, format]);
    calls++;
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
