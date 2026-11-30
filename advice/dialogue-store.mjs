import {replayAddress} from './suite-links.mjs';
import {compareDialogueTurns,dialogueActions,maxReplyLength,getSeedSchedule} from './dialogue-model.mjs';
import {lang} from '../lab-ui/language.mjs';

const modelShape = value => value && typeof value.name === 'string' && value.name.length <= 100 &&
  typeof value.digest === 'string' && /^[a-f0-9]{40,64}$/.test(value.digest);
function plainLine(value,max) {
  return typeof value === 'string' && value.trim().length > 0 && [...value].length <= max &&
    !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(value);
}
function pack(data) {
  const side = branch => [branch.opening,...branch.turns.map(turn=>{
    const row=[turn.morgan.line,turn.morgan.action,turn.avery?.line ?? null];
    const flags=(turn.morgan.retried ? 1 : 0) | (turn.avery?.retried ? 2 : 0) |
      (turn.morgan.echoed ? 4 : 0) | (turn.avery?.echoed ? 8 : 0);
    if (flags) row.push(flags);
    return row;
  })];
  return [1,data.model.name,data.model.digest,data.world,data.clue,data.language,data.channel,data.rounds,
    side(data.original),side(data.edited)];
}
function unpack(data) {
  if (!Array.isArray(data) || data.length !== 10) return null;
  const [version,name,digest,world,clue,language,channel,rounds,left,right] = data;
  const model={name,digest};
  if (version !== 1 || !modelShape(model) || !['w1','w2'].includes(world) ||
    !['none','ask','profile','history'].includes(clue) || !['en','zh'].includes(language) ||
    channel !== 'private' || ![2,3].includes(rounds)) return null;
  function branch(arr) {
    if (!Array.isArray(arr) || arr.length !== rounds+1 || !plainLine(arr[0],maxReplyLength)) return null;
    const turns=[];
    for (let round=1;round<=rounds;round++) {
      const row=arr[round];
      if (!Array.isArray(row) || ![3,4].includes(row.length)) return null;
      const [line,action,reply,flags=0] = row;
      if (!Number.isInteger(flags) || flags<0 || flags>15 ||
          (round===rounds && (flags & 10)) ||
          ((flags & 4) && !(flags & 1)) || ((flags & 8) && !(flags & 2))) return null;
      if (!plainLine(line,600) || !dialogueActions.includes(action) ||
          (round===rounds ? reply!==null : !plainLine(reply,600))) return null;
      const morgan={line,action}, avery=reply===null ? null : {line:reply};
      if (flags & 1) morgan.retried=true;
      if (flags & 2) avery.retried=true;
      if (flags & 4) morgan.echoed=true;
      if (flags & 8) avery.echoed=true;
      turns.push({round,morgan,avery});
    }
    return {opening:arr[0],turns};
  }
  const original=branch(left),edited=branch(right);
  if (!original || !edited) return null;
  return {version,model,world,clue,language,channel,rounds,original,edited,
    seedSchedule:getSeedSchedule(rounds),
    ...compareDialogueTurns(original.turns,edited.turns)};
}

export function validateDialogue(data) {
  try { return data?.version === 1 ? unpack(pack(data)) : null; }
  catch { return null; }
}

export function dialogueURL(result, base=location.href) {
  const compact=pack(result);
  if (!unpack(compact)) throw Error('Incomplete dialogue.');
  const bytes=new TextEncoder().encode(JSON.stringify(compact));
  const encoded=btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  const address=replayAddress(base);
  address.searchParams.set('lang',lang()); address.searchParams.set('mode','live');
  address.hash='dialogue='+encoded;
  return address.href;
}

export function readDialogueReplay(address=location.href) {
  const fragment=new URL(address).hash;
  if (!fragment.startsWith('#dialogue=') || fragment.length>52000) return null;
  try {
    const encoded=fragment.slice(10).replaceAll('-','+').replaceAll('_','/');
    const bytes=Uint8Array.from(atob(encoded), c=>c.charCodeAt(0));
    return unpack(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)));
  } catch { return null; }
}

export async function shareDialogue(result) {
  const url=dialogueURL(result);
  try { await navigator.clipboard.writeText(url); return {url,copied:true}; }
  catch { return {url,copied:false}; }
}
export async function loadDialogueExample(language) {
  const path=new URL('./dialogue-example-'+(language==='zh'?'zh':'en')+'.json',import.meta.url);
  path.search=new URL(import.meta.url).search;
  const response=await fetch(path);
  if (!response.ok) throw Error('Recording unavailable.');
  const {result}=await response.json();
  const verified=unpack(pack(result));
  if (!verified) throw Error('Invalid recording.');
  return verified;
}

export function downloadDialogue(result,origin='live') {
  const blob=new Blob([JSON.stringify({schema:'morgan-dialogue/1',origin,result},null,2)+'\n'],{type:'application/json'});
  const href=URL.createObjectURL(blob);
  const link=document.createElement('a');
  link.href=href; link.download='after-the-talk-dialogue.json'; link.click();
  setTimeout(()=>URL.revokeObjectURL(href),10000);
}
