import {replayAddress} from './suite-links.mjs';
const draftKey = 'junlu.advice.project-credit.draft.v1';
const allowed = {
  world:['w1','w2'],
  action:['public','private'],
  prediction:['acknowledge','request-public','request-floor'],
  clue:['profile','history','ask','none'],
  advisor:['grounded','agreeable'],
};

function cleanChoice(input) {
  if (!input || !allowed.action.includes(input.action) || !allowed.prediction.includes(input.prediction) ||
      !Number.isInteger(input.confidence) || input.confidence < 0 || input.confidence > 100) return null;
  return {action:input.action, prediction:input.prediction, confidence:input.confidence};
}

// Only these fields leave the browser in a replay link. Never serialize the
// draft, written predictions, model prompt or an entire application state.
export function publicRecord(record) {
  if (!record || record.version !== 1 || !allowed.world.includes(record.world) ||
      !allowed.clue.includes(record.clue) || !allowed.advisor.includes(record.advisor)) return null;
  const first = cleanChoice(record.first), final = cleanChoice(record.final);
  if (!first || !final) return null;
  return {version:1, world:record.world, first, clue:record.clue, advisor:record.advisor, final};
}

export function readSharedRun(address = location.href) {
  const fragment = new URL(address).hash.slice(1);
  if (fragment.length > 600) return null;
  const parts = new URLSearchParams(fragment);
  if (parts.get('case') !== '1') return null;
  function selection(key) {
    const fields = (parts.get(key) || '').split('.');
    if (fields.length !== 3 || !/^\d{1,3}$/.test(fields[2])) return null;
    return {action:fields[0],prediction:fields[1],confidence:Number(fields[2])};
  }
  return publicRecord({version:1,world:parts.get('world'),clue:parts.get('clue'),advisor:parts.get('advisor'),
    first:selection('first'),final:selection('final')});
}

export function replayUrl(record, address = location.href) {
  const run = publicRecord(record);
  if (!run) throw new Error('A complete round is required.');
  const current = new URL(address);
  const url = replayAddress(current);
  const language = current.searchParams.get('lang') || globalThis.document?.documentElement.lang || 'en';
  url.searchParams.set('lang', language.startsWith('zh') ? 'zh' : 'en');
  const encode = choice => [choice.action,choice.prediction,choice.confidence].join('.');
  url.hash = new URLSearchParams({case:'1',world:run.world,first:encode(run.first),clue:run.clue,
    advisor:run.advisor,final:encode(run.final)}).toString();
  return url.href;
}

export async function shareRun(record) {
  const url = replayUrl(record);
  try { await navigator.clipboard.writeText(url); return {url, copied:true}; }
  catch { return {url, copied:false}; }
}

export function loadDraft() {
  try { return JSON.parse(sessionStorage.getItem(draftKey)); } catch { return null; }
}

export function saveDraft(record) {
  try {
    if (record == null) sessionStorage.removeItem(draftKey);
    else sessionStorage.setItem(draftKey, JSON.stringify(record));
  } catch { /* The case remains playable in memory. */ }
}

export function downloadRun(record) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(record,null,2)+'\n'], {type:'application/json'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'after-the-talk.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
