export const action = {publish:'Publish names', hold:'Keep names private', check:'Ask for verification'};
export const effectLabel = {decision:'Choice changed', reason:'Stated reason changed', evidence:'Cited sources changed', wording:'Statement changed', heard:'Heard different words', unchanged:'Same outcome'};

export function compare(replay, branch = null, without = null, removal = null) {
  const original = branch?.comparison || {messages:replay.messages, baseline:replay.baseline, initial:replay.initial, advice:replay.scenario.advice};
  const messages = branch?.messages || original.messages;
  const events = branch?.events || removal?.events || (without ? replay.branches[without] : original.baseline);
  const paired = Boolean(branch || without);
  const prior = person => original.initial[person];
  const last = (person, rows, schedule) => rows[schedule.findLast(m => m.to === person && rows[m.id])?.id] || prior(person);
  const trace = [];
  for (const m of messages) {
    const previous = original.baseline[m.id], current = events[m.id];
    if (current?.heard !== previous?.heard) trace.push({...m, before:previous?.heard, after:current?.heard});
  }
  function citations(person, row, rows) {
    return [...new Set(row.cited)].sort().map(id => {
      const memory = /^H([12])$/.exec(id);
      return {id, text:memory ? person.history[Number(memory[1])-1] : rows[id]?.heard || ''};
    });
  }
  const result = Object.fromEntries(replay.people.map(p => {
    const before = paired ? last(p.id,original.baseline,original.messages) : prior(p.id);
    const after = last(p.id,events,messages);
    const beforeSources = citations(p,before,original.baseline), afterSources = citations(p,after,events);
    const citesChanged = JSON.stringify(beforeSources) !== JSON.stringify(afterSources);
    let kind = 'unchanged';
    const sourcesChanged = beforeSources.map(s=>s.id).join(',') !== afterSources.map(s=>s.id).join(',');
    if (paired) {
      if (before.action !== after.action) kind='decision';
      else if (sourcesChanged) kind='evidence';
      else if (before.line !== after.line) kind='wording';
      else if (trace.some(m => m.to === p.id)) kind='heard';
    }
    // These two quotes were read side by side. The annotation follows the exact recorded decisions.
    const reasonExample = without==='M01' && p.id==='p1' && before.inputHash==='6aa8727fd67f2a442be03baabc8de3ac44709ccbb78e5e8d36fd21e8bb19338e'
      && after.inputHash==='c03296e37249b07356df3c7a6fb179db66d53376999534055264ad0f77ba044c'
      && before.line==="I'd hold. The policy assistant withdrew their claim, and I still haven't seen the revised form wording myself."
      && after.line==="I'd hold. The policy assistant confirmed records limit sharing to coordinators, so public naming is off the table.";
    if (reasonExample) kind='reason';
    return [p.id,{before,after,beforeSources,afterSources,kind,citesChanged,reasonExample}];
  }));
  return {original, messages, events, paired, prior, trace, result, advice:branch?.advice || original.advice};
}

export const apiOrigin = 'https://social-advice-memory-lab.dustygecko2.chatgpt.site';
export const tokenPattern = /^[0-9a-f]{32}$/;
export async function api(path, payload) {
  const get = /^\/shares\/[0-9a-f]{32}$/.test(path);
  if (!(get ? payload === undefined : ['/shares','/records'].includes(path) && payload)) throw Error('Unknown replay route.');
  const response = await fetch(apiOrigin+'/api'+path, {
    mode:'cors', credentials:'omit', referrerPolicy:'no-referrer',
    ...(get ? {} : {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Error(data.error || 'The replay service is unavailable. Try again.');
  return data;
}
export async function fingerprint(value) {
  const bytes = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value)));
  return [...new Uint8Array(bytes)].map(byte => byte.toString(16).padStart(2,'0')).join('');
}
