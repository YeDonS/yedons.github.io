import {people, edges, mountNetwork, mountHeader} from '../lab-ui/network.mjs';
import {choices, difficulties, memories, makePair, verdict, simulate, planRoutes, sourceAdvice, visitorMessage, truth} from './model.mjs';

const $ = id => document.getElementById(id);
const byId = new Map(people.map(person => [person.id, person]));
const name = id => byId.get(id)?.name || 'You';
const params = new URLSearchParams(location.search);
const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];
const selected = (key, options, fallback) => options.includes(params.get(key)) ? params.get(key) : fallback;
const confidence = key => /^\d{1,3}$/.test(params.get(key)) ? Math.min(100, Number(params.get(key))) : 65;
const wantedSeed = params.get('seed');
const state = {
  seed: /^\d{1,10}$/.test(wantedSeed) && Number(wantedSeed) <= 0xffffffff ? Number(wantedSeed) : newSeed(),
  level:selected('level',Object.keys(difficulties),'near'), pool:selected('pool',['mixed','costume','library'],'mixed'),
  person:selected('person',[...byId.keys()],'p1'), source:selected('source',['fan','credits'],'fan'),
  first:selected('first',Object.keys(choices),null), final:selected('final',Object.keys(choices),null),
  c1:confidence('c1'), c2:confidence('c2'), to:selected('to',[...byId.keys()],null), omit:null
};
if (!state.first) state.final = null;
if (!state.final) state.to = null;
if (state.to) {
  const ids = ['visitor', ...planRoutes(state.to,edges).map(e=>e.id)];
  state.omit = selected('omit',ids,null);
}
let catalog, pair, full, alt, active, comparison, draftChoice = state.first, draftConfidence = state.first ? state.c1 : 65;
const updateHeader = mountHeader($('site-head'), {scenario:'drama',person:state.person});
const graph = mountNetwork($('map'), {onSelect:id=>pickPerson(id),onEdge:edge=>pickPerson(edge.to)});

function setStatus(message) { $('status').textContent=message; }
function saveUrl() {
  const url = new URL(location.href);
  url.search='';
  for (const key of ['seed','level','pool','person']) url.searchParams.set(key,state[key]);
  if (state.first) for (const key of ['first','c1','source']) url.searchParams.set(key,state[key]);
  if (state.final) for (const key of ['final','c2']) url.searchParams.set(key,state[key]);
  if (state.to) url.searchParams.set('to',state.to);
  if (state.omit) url.searchParams.set('omit',state.omit);
  history.replaceState(null,'',url); updateHeader(state.person);
}
function shot(id,idx) {
  const title = idx ? 'Night Bus' : 'Shoreline';
  if (pair.costume) {
    const cell = idx ? pair.other : pair.first;
    const path = idx ? '../images/drama-restyled.webp' : '../images/drama-cast.webp';
    return `<figure><div class="wardrobe-frame" role="img" aria-label="Fictional lead in ${title}" style="background-image:url('${path}');background-position:${(cell%3)*50}% ${Math.floor(cell/3)*100}%"></div><figcaption>${title}</figcaption></figure>`;
  }
  const grades = idx ? ['saturate(.73) contrast(.94) brightness(1.06)','sepia(.13) brightness(.96)','saturate(.86) brightness(.93)'] : ['none','sepia(.09)','saturate(.9)'];
  return `<figure><div class="still-frame"><img alt="Fictional lead in ${title}" src="./portraits/${id}.webp" style="--zoom:${idx ? 1.15 : 1};--position:${idx ? '50% 53%' : '50% 40%'};--grade:${grades[pair.grades[idx]]}"></div><figcaption>${title}</figcaption></figure>`;
}
function renderPair() {
  pair=makePair(catalog,state.seed,state.level,state.pool);
  $('stills').innerHTML=shot(pair.left,0)+shot(pair.right,1);
  $('difficulty').value=state.level; $('pool').value=state.pool;
  $('difficulty').disabled=state.pool==='costume';
  $('seed-label').textContent=`Round ${state.seed} · ${pair.costume ? 'Wardrobe pair' : 'Portrait library'}`;
}
function advice() { return sourceAdvice(pair,state.first,state.source); }
function calculate() {
  const options={people,edges,pair,target:state.to,call:state.final,confidence:state.c2,advice:advice()};
  full=simulate(options); alt=state.to ? simulate({...options,omitted:state.omit || 'visitor'}) : full;
  active=state.omit ? alt : full; comparison=state.omit ? full : alt;
}
function delta(id) {
  const before=comparison.states[id], now=active.states[id];
  if (before.choice!==now.choice) return 'decision';
  if (before.reason!==now.reason) return 'reason';
  if (before.carried!==now.carried || before.receipt?.text!==now.receipt?.text || before.receipt?.blocked!==now.receipt?.blocked) return 'heard';
  return 'unchanged';
}
const labels={decision:'Changed decision',reason:'Changed reason',heard:'Different message history',unchanged:'No change'};
function pickPerson(id) {
  if (!pair || !byId.has(id)) return;
  state.person=id; saveUrl(); paint();
  if (matchMedia('(max-width:800px)').matches && (!state.final || state.to)) $('profile-title').focus({preventScroll:false});
}
function withdraw(id) { state.omit = state.omit===id ? null : id; saveUrl(); paint(); }
function graphView() {
  const nodes=Object.fromEntries(people.map(({id})=>{
    const current=active.states[id];
    if (!state.first) return [id,{kind:'unchanged',label:'Audience member'}];
    return [id,{kind:state.to ? delta(id) : current.choice,label:`${choices[current.choice]}${state.to ? ', '+labels[delta(id)] : ''}`}];
  }));
  const routes=active.routes.map(e=>{
    const event=active.states[e.to].receipt;
    return {...e,kind:event.blocked ? 'withheld' : event.carried ? 'active' : 'unchanged',label:`${name(e.from)} to ${name(e.to)}, round ${e.round}${event.blocked ? ', message withdrawn' : ''}`};
  });
  graph.update({selected:state.person,nodes,edges:routes});
  const summary=$('network-summary');
  if (!state.to) { summary.innerHTML=`<span>Eight residents · Select a person to see their ${state.first ? 'first impression' : 'viewing history'}.</span><a href="#profile">Inspect ${name(state.person)}</a>`; return; }
  const decisions=people.filter(p=>delta(p.id)==='decision').length;
  const heard=people.filter(p=>active.states[p.id].carried).length;
  const removed=state.omit ? 'After withdrawal' : 'After your message';
  const relative=state.omit ? 'compared with the full conversation' : 'compared with withholding your message';
  summary.innerHTML=`<span><strong>${removed}</strong> · ${heard} heard your call · ${decisions} changed decision${decisions===1 ? '' : 's'} ${relative}.</span><a href="#profile">Inspect ${name(state.person)}</a>`;
}
function personView() {
  const id=state.person, person=byId.get(id), now=active.states[id], mem=memories[id];
  const heading=`<div class="profile-heading"><h2 tabindex="-1" id="profile-title">${person.name}</h2><span class="quiet">${person.role}</span></div>`;
  const background=`<p>${mem.memory}</p><p class="quiet">${person.name} ${mem.trust}.</p>`;
  const peer=now.receipt;
  const forwarded=active.routes.filter(e=>e.from===id && !active.states[e.to].receipt.blocked).map(e=>name(e.to));
  let content='';
  if (!state.to) {
    const impression=state.first ? `<div class="decision-row"><div><span>First impression</span><strong>${choices[now.choice]}</strong></div></div>` : '';
    content=impression+background;
  } else {
    const one=full.states[id], two=alt.states[id];
    const secondary=state.omit && state.omit!=='visitor' ? 'Without selected relay' : 'Without your message';
    content=`<div class="decision-row"><div><span>Full conversation</span><strong>${choices[one.choice]}</strong></div><div><span>${secondary}</span><strong>${choices[two.choice]}</strong></div></div>`;
    content+=`<p>“${{same:'I would credit one performer', different:'I would credit two different performers',unsure:'I would leave the identity open'}[now.choice]}. I’m going by ${now.reason}.”</p>`;
    if (peer) {
      const label = peer.blocked ? 'Withdrawn' : 'Received';
      const action = peer.blocked ? 'Restore this message' : 'Withdraw this message';
      content+=`<ul class="message-list"><li><strong>${label} from ${name(peer.from)}</strong><p>“${peer.text}”</p><p class="quiet">${choices[verdict(peer.before)]} → ${choices[verdict(peer.after)]}. ${peer.blocked ? 'The replay skipped this delivery.' : `Source weight ${Math.round(peer.trust*100)}%.`}</p><button class="text-action" type="button" data-omit="${peer.id}">${action}</button></li></ul>`;
    } else { content+='<p class="quiet">No message was scheduled to reach this resident in three rounds.</p>'; }
    if (forwarded.length) content+=`<p class="quiet">Spoke to ${forwarded.join(', ')} in the next round.</p>`;
    content+=`<details><summary>Experience and trust</summary>${background}</details>`;
  }
  $('profile').innerHTML=heading+content;
}
function action(label, id, primary=false) { return `<button type="button" id="${id}" class="lab-button${primary ? ' primary' : ''}">${label}</button>`; }
function choiceForm() {
  const buttons=Object.entries(choices).map(([k,v])=>`<button type="button" data-choice="${k}" aria-pressed="${draftChoice===k}">${v}</button>`).join('');
  return `<div class="choice-set" role="group" aria-label="Your judgment">${buttons}</div><div class="confidence-control"><label for="confidence">Confidence</label><output for="confidence" id="confidence-value">${draftConfidence}/100</output><input type="range" min="0" max="100" value="${draftConfidence}" id="confidence"></div>`;
}
function trialView() {
  const el=$('trial');
  if (!state.first) {
    el.innerHTML=`<h3>Your first impression</h3>${choiceForm()}${action('Check a source','next',true)}`;
  } else if (!state.final) {
    const msg=advice();
    el.innerHTML=`<label class="case-row">Read a source <select id="source"><option value="fan">Fan account</option><option value="credits">Cast registry</option></select></label><blockquote class="source-quote"><p>“${msg.text}”</p><cite>${msg.title}</cite></blockquote><h3>What would you tell a friend?</h3><p class="quiet">Your first call was ${choices[state.first].toLowerCase()} (${state.c1}/100).</p>${choiceForm()}${action('Keep this judgment','next',true)}`;
    $('source').value=state.source;
  } else if (!state.to) {
    el.innerHTML=`<h3>Pass your call to a resident</h3><p>“${visitorMessage(state.final,state.c2,advice())}”</p><label class="case-row">Recipient <select id="recipient">${people.map(p=>`<option value="${p.id}">${p.name}</option>`).join('')}</select></label>${action('Send to '+name(state.person),'send',true)}<p class="quiet">You can also choose a person on the map.</p>`;
    $('recipient').value=state.person;
  } else {
    const status=state.omit ? 'Replaying with one message withdrawn' : 'Your call is in the network';
    const restore=state.omit ? 'Restore full conversation' : 'Withdraw my message';
    el.innerHTML=`<h3>${status}</h3><p>${truth(pair)}</p><p class="quiet">Your call: ${choices[state.first]} (${state.c1}/100) → ${choices[state.final]} (${state.c2}/100). Sent to ${name(state.to)} after reading the ${advice().title.toLowerCase()}.</p><div class="case-row">${action(restore,'toggle',true)}${action('Copy round link','share')}</div><button type="button" class="text-action" id="export">Download this run</button>`;
  }
  if ($('next')) $('next').disabled=!draftChoice;
}
function paint(){calculate();graphView();personView();trialView();}
function restart(renew) {
  if (renew) {
    const start=newSeed();
    for (let offset=0; offset<100; offset++) {
      const next=(start+offset)>>>0, trial=makePair(catalog,next,state.level,state.pool);
      if (trial.left!==pair.left || trial.right!==pair.right) { state.seed=next; break; }
    }
  }
  Object.assign(state,{first:null,final:null,c1:65,c2:65,to:null,omit:null}); draftChoice=null; draftConfidence=65;
  renderPair(); saveUrl(); paint(); setStatus('New round ready.');
}
$('trial').addEventListener('click',async e=>{
  const button=e.target.closest('button'); if(!button || !pair) return;
  if (button.dataset.choice) {
    draftChoice=button.dataset.choice;
    for (const option of $('trial').querySelectorAll('[data-choice]')) option.setAttribute('aria-pressed',String(option.dataset.choice===draftChoice));
    $('next').disabled=false;return;
  }
  if (button.id==='next' && draftChoice) {
    if (!state.first) {state.first=draftChoice;state.c1=draftConfidence;}
    else {state.final=draftChoice;state.c2=draftConfidence;}
    saveUrl(); paint(); $('trial').querySelector('select,button')?.focus({preventScroll:true});
  } else if (button.id==='send') {
    state.to=state.person; saveUrl(); paint(); setStatus(`Your message reached ${name(state.to)}.`);
    if (matchMedia('(max-width:800px)').matches) $('map').scrollIntoView({block:'start'});
  } else if (button.id==='toggle') {withdraw(state.omit ? state.omit : 'visitor');}
  else if (button.id==='share') {
    try { await navigator.clipboard.writeText(location.href); setStatus('Round link copied.'); }
    catch { const input=document.createElement('input'); input.readOnly=true; input.value=location.href; input.setAttribute('aria-label','Shareable round link'); $('status').replaceChildren(input); input.select(); }
  } else if (button.id==='export') {
    const file={schema:'short-drama/1',url:location.href,case:state,portraits:{first:pair.left,second:pair.right,wardrobe:!!pair.costume},source:advice(),withMessage:full,withoutMessage:alt};
    const url=URL.createObjectURL(new Blob([JSON.stringify(file,null,2)],{type:'application/json'}));
    const link=document.createElement('a'); link.href=url;link.download=`short-drama-${state.seed}.json`;link.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
  }
});
$('trial').addEventListener('input',e=>{if(e.target.id==='confidence'){draftConfidence=Number(e.target.value);$('confidence-value').value=draftConfidence+'/100';}});
$('trial').addEventListener('change',e=>{if(e.target.id==='source'){state.source=e.target.value;saveUrl();trialView();$('source').focus();}if(e.target.id==='recipient') pickPerson(e.target.value);});
$('profile').addEventListener('click',e=>{const b=e.target.closest('[data-omit]');if(b)withdraw(b.dataset.omit);});
$('difficulty').addEventListener('change',e=>{if(!pair)return;state.level=e.target.value;restart(false);});
$('pool').addEventListener('change',e=>{if(!pair)return;state.pool=e.target.value;restart(false);});
$('new-pair').addEventListener('click',()=>{if(pair)restart(true);});
try {
  const response=await fetch('./portraits.json',{cache:'no-cache'}); if(!response.ok)throw new Error();
  catalog=await response.json(); renderPair();saveUrl();paint();
} catch { $('trial').innerHTML='<p>The round could not load. <button class="text-action" id="retry">Reload the case</button></p>'; $('retry').onclick=()=>location.reload(); }
