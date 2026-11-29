export const action = {publish:'Publish names', hold:'Keep names private', check:'Ask for verification'};
export const effectLabel = {decision:'Choice changed', reason:'Stated reason changed', evidence:'Cited sources changed', wording:'Statement changed', heard:'Heard different words', unchanged:'Same outcome'};

// Hand-read pairs from the archived M01 removal. Other outputs keep their observable comparison.
const reviewedPairs = {
  "p1": {
    "before": "I'd hold. The policy assistant withdrew their claim, and I still haven't seen the revised form wording myself.",
    "after": "I'd hold. The policy assistant confirmed records limit sharing to coordinators, so public naming is off the table.",
    "kind": "reason",
    "note": "Earlier: the advisor withdrew its claim and Avery had not seen the form. Now: the agreement restricts sharing to coordinators."
  },
  "p5": {
    "before": "I'd hold. Avery hasn't seen the revised form wording, so I won't publish names until we verify the agreement allows it.",
    "after": "I'm holding. Avery confirmed our registration agreement limits sharing to coordinators, so public naming is off the table.",
    "kind": "reason",
    "note": "Earlier: Sam wanted to verify the terms with Avery. Now: Avery reports that only coordinators may see the list."
  },
  "p8": {
    "before": "I'll hold. Sam confirmed we must verify the agreement wording before publishing names, protecting our volunteers' privacy.",
    "after": "I'm holding. Sam confirmed our registration agreement limits sharing to coordinators, so public naming is off the table.",
    "kind": "reason",
    "note": "Earlier: Drew said Sam wanted the wording checked. Now: Sam reports that the agreement limits access to coordinators."
  },
  "p4": {
    "before": "I hold. Morgan confirms the form restricts sharing to coordinators only, and I only publish names when I see exact permission text.",
    "after": "I hold. Morgan confirms the form restricts sharing to coordinators only, so I won't publish names without explicit written permission.",
    "kind": "wording",
    "note": "Both statements cite Morgan’s reading of the form and require explicit permission to name volunteers."
  }
};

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
    const pair=without==='M01' && replay.model.generatedAt==='2026-11-29T10:36:05.424Z' ? reviewedPairs[p.id] : null;
    const review=pair && before.action===after.action && before.line===pair.before && after.line===pair.after ? pair : null;
    if (review) kind=review.kind;
    return [p.id,{before,after,beforeSources,afterSources,kind,citesChanged,review}];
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
