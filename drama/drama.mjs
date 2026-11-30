import {people, edges, mountNetwork, mountHeader, personRole} from '../lab-ui/network.mjs';
import {choices, difficulties, makePair, verdict, simulate, planRoutes, sourceAdvice} from './model.mjs';

import {lang, tr, onLanguageChange} from '../lab-ui/language.mjs';
import {choiceText, showTitle, residentBackground, sourceTitle, sourceText, visitorText, truthText, residentQuote, reasonText, relayText} from './wording.mjs';
import {loadFaceStudy, makeFaceSet, pairForModel} from './face-pairs.mjs';
import {mountFaceExplorer} from './face-explorer.mjs';
import {getObservations, recordFirstJudgment, markExposed} from './recognition.mjs';

const $ = id => document.getElementById(id);
const byId = new Map(people.map(person => [person.id, person]));
const name = id => byId.get(id)?.name || tr('You','你');
const params = new URLSearchParams(location.search);
const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];
const selected = (key, options, fallback) => options.includes(params.get(key)) ? params.get(key) : fallback;
const confidence = key => /^\d{1,3}$/.test(params.get(key)) ? Math.min(100, Number(params.get(key))) : 65;
const wantedSeed = params.get('seed');
const state = {
  seed: /^\d{1,10}$/.test(wantedSeed) && Number(wantedSeed) <= 0xffffffff ? Number(wantedSeed) : newSeed(),
  legacy: !params.has('study') && params.has('seed') && (params.has('pool') || params.has('level')),
  level:selected('level',Object.keys(difficulties),'near'), pool:selected('pool',['mixed','costume','library'],'mixed'),
  collection:selected('collection',['mixed','costume','library'],'mixed'),
  difficulty:selected('distractors',Object.keys(difficulties),'near'),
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
let catalog, studyData, faceSet, edge, pair, full, alt, active, comparison;
let draftChoice = state.final || state.first, draftConfidence = state.final ? state.c2 : state.c1;
const roundFields = ['person','first','final','c1','c2','source','to','omit'];
const drafts = new Map();
const updateHeader = mountHeader($('site-head'), {scenario:'drama',person:state.person});
const graph = mountNetwork($('map'), {onSelect:id=>pickPerson(id),onEdge:edge=>pickPerson(edge.to)});
const explorer = mountFaceExplorer($('face-explorer'), {onSelect:selectPair,onNewSet:()=>startSet(newSeed())});

let notice = null, loadFailed = false;
const staticText = [...document.querySelectorAll('#face-view [data-zh], .drama-skip[data-zh]')].map(el => [el, el.textContent]);
function translatePage() {
  document.title = tr('Face Map · Character Identity in Short Drama · Jun Lu','面孔图谱 · 短剧中的人物认同 · Jun Lu');
  document.querySelector('meta[name="description"]').content=tr('Compare face-model similarity and your recognition of fictional performers, a visual baseline for character identity in Last Bus.','对照模型相似度与自己对虚构演员的辨认，为《末班车》人物认同研究提供视觉基线。');
  $('face-explorer').setAttribute('aria-label',tr('Face map','面孔图'));
  for (const [el,en] of staticText) el.textContent=tr(en,el.dataset.zh);
  if (!pair) {
    if (loadFailed) {
      $('trial').innerHTML=`<p>${tr('The round could not load.','这一轮未能加载。')} <button class="text-action" id="retry">${tr('Reload the case','重新加载')}</button></p>`;
      $('retry').onclick=()=>location.reload();
    } else {
      const ids = params.get('pair') || '';
      const validShape = /^s[0-9a-f]{8}~s[0-9a-f]{8}$/.test(ids);
      $('trial').textContent = validShape
        ? tr('Loading shared pair ', '正在加载分享的剧照对 ')+ids.split('~').join(' · ')+'…'
        : tr('Loading portraits…','正在加载剧照…');
    }
  }
}
function displayStatus() {
  const area=$('status');
  if (notice?.key==='share-input') {
    const input=document.createElement('input'); input.readOnly=true; input.value=location.href;
    input.setAttribute('aria-label',tr('Shareable round link','本轮分享链接')); area.replaceChildren(input); return;
  }
  const messages={unavailable:tr('The requested pair is outside this set. A fresh comparison is open.','请求的剧照对不在本组中，已打开新的对照。'),ready:tr('New round ready.','新一轮已就绪。'),sent:tr(`Your message reached ${name(notice?.person)}.`,`你的消息已传给 ${name(notice?.person)}。`),copied:tr('Round link copied.','已复制本轮链接。')};
  area.textContent=messages[notice?.key] || '';
}
function setStatus(key,person) { notice={key,person}; displayStatus(); }
function saveUrl() {
  const url = new URL(location.href);
  url.search='';
  url.searchParams.set('lang',lang());
  for (const key of ['seed','person']) url.searchParams.set(key,state[key]);
  if (state.legacy) {
    for (const key of ['level','pool']) url.searchParams.set(key,state[key]);
  } else {
    url.searchParams.set('study','faces-v1');
    url.searchParams.set('pair',edge.id);
    if (state.collection !== 'mixed') url.searchParams.set('collection',state.collection);
    if (state.difficulty !== 'near') url.searchParams.set('distractors',state.difficulty);
  }
  if (state.first) for (const key of ['first','c1','source']) url.searchParams.set(key,state[key]);
  if (state.final) for (const key of ['final','c2']) url.searchParams.set(key,state[key]);
  if (state.to) url.searchParams.set('to',state.to);
  if (state.omit) url.searchParams.set('omit',state.omit);
  history.replaceState(null,'',url); updateHeader(state.person);
  const storyLink = document.querySelector('#drama-views [data-view="story"]');
  const story = new URL(storyLink.href);
  story.searchParams.set('person',state.person);
  storyLink.href=story.pathname+story.search;
}
function shot(id,idx) {
  const title = showTitle(idx);
  const alt=tr(`Fictional lead in ${title}`,`《${title}》的虚构主演`);
  if (pair.costume) {
    const cell = idx ? pair.other : pair.first;
    const path = idx ? '../images/drama-restyled.webp' : '../images/drama-cast.webp';
    return `<figure><div class="wardrobe-frame" role="img" aria-label="${alt}" style="background-image:url('${path}');background-position:${(cell%3)*50}% ${Math.floor(cell/3)*100}%"></div><figcaption>${title}</figcaption></figure>`;
  }
  const grades = idx ? ['saturate(.73) contrast(.94) brightness(1.06)','sepia(.13) brightness(.96)','saturate(.86) brightness(.93)'] : ['none','sepia(.09)','saturate(.9)'];
  return `<figure><div class="still-frame"><img alt="${alt}" src="./portraits/${id}.webp" style="--zoom:${idx ? 1.15 : 1};--position:${idx ? '50% 53%' : '50% 40%'};--grade:${grades[pair.grades[idx]]}"></div><figcaption>${title}</figcaption></figure>`;
}
function updateStills() {
  $('legacy-settings').hidden=!state.legacy;
  $('face-method').hidden=state.legacy;
  $('legacy-method').hidden=!state.legacy;
  $('measured-settings').hidden=state.legacy;
  $('measured-settings').disabled=false;
  $('face-collection').value=state.collection; $('face-difficulty').value=state.difficulty;
  if (state.legacy) {
    $('case-title').textContent=tr('Original shared pair','旧版分享剧照');
    $('stills').innerHTML=shot(pair.left,0)+shot(pair.right,1);
    $('difficulty').value=state.level; $('pool').value=state.pool;
    $('difficulty').disabled=state.pool==='costume';
    return;
  }
  const frames=pair.stills.map(node=>{
    const figure=document.createElement('figure'), frame=document.createElement('div');
    const photo=document.createElement('img'), caption=document.createElement('figcaption');
    const label=tr(node.labelEn,node.labelZh);
    photo.src=node.image;
    photo.alt=tr(`${label}, fictional performer`,`${label}，虚构演员`);
    frame.className='still-frame face-photo';
    caption.textContent=label;
    frame.append(photo); figure.append(frame,caption);
    return figure;
  });
  $('case-title').textContent=tr('Compare the stills','剧照对照');
  const [a,b]=pair.stills.map(node=>tr(node.labelEn,node.labelZh));
  $('pair-announcement').textContent=tr(`Comparing ${a} and ${b}.`,`正在比较${a}和${b}。`);
  const stage=$('stills');
  stage.dataset.changed=String(Boolean(stage.dataset.pair && stage.dataset.pair!==edge.id));
  stage.dataset.pair=edge.id;
  stage.replaceChildren(...frames);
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
function outcomeLabel(key) {
  const labels={decision:['Changed decision','决定改变'],reason:['Changed reason','理由改变'],heard:['Different message history','收到的信息不同'],unchanged:['No change','没有变化']};
  return tr(...labels[key]);
}
function pickPerson(id) {
  if (!pair || !byId.has(id)) return;
  state.person=id; saveUrl(); paint();
  if (matchMedia('(max-width:800px)').matches && (!state.final || state.to)) $('profile-title').focus({preventScroll:false});
}
function withdraw(id) { state.omit = state.omit===id ? null : id; saveUrl(); paint(); }
function graphView() {
  const nodes=Object.fromEntries(people.map(({id})=>{
    const current=active.states[id];
    if (!state.first) return [id,{kind:'unchanged',label:tr('Audience member','观众')}];
    return [id,{kind:state.to ? delta(id) : current.choice,label:`${choiceText(current.choice)}${state.to ? tr(', ','，')+outcomeLabel(delta(id)) : ''}`}];
  }));
  const routes=active.routes.map(e=>{
    const event=active.states[e.to].receipt;
    return {...e,kind:event.blocked ? 'withheld' : event.carried ? 'active' : 'unchanged',label:tr(`${name(e.from)} to ${name(e.to)}, round ${e.round}${event.blocked ? ', message withdrawn' : ''}`,`第 ${e.round} 轮，${name(e.from)} 传给 ${name(e.to)}${event.blocked ? '，这条消息已撤回' : ''}`)};
  });
  graph.update({selected:state.person,nodes,edges:routes});
  const summary=$('network-summary');
  const inspect=`<a href="#profile">${tr(`Inspect ${name(state.person)}`,`查看 ${name(state.person)}`)}</a>`;
  if (!state.to) {
    const hint=state.first ? tr('Eight residents · Select a person to see their first impression.','八位居民，点选一人查看第一印象。') : tr('Eight residents · Select a person to see their viewing history.','八位居民，点选一人查看观剧经历。');
    summary.innerHTML=`<span>${hint}</span>${inspect}`; return;
  }
  const decisions=people.filter(p=>delta(p.id)==='decision').length;
  const heard=people.filter(p=>active.states[p.id].carried).length;
  const removed=state.omit ? tr('After withdrawal','撤回后') : tr('After your message','你的判断传出后');
  const relative=state.omit ? tr('compared with the full conversation','与完整对话相比') : tr('compared with withholding your message','与未转述你的消息相比');
  const counts=tr(`${heard} heard your call · ${decisions} changed decision${decisions===1 ? '' : 's'} ${relative}.`,`${heard} 人听到了你的判断。${relative}，${decisions} 人改变了决定。`);
  summary.innerHTML=`<span><strong>${removed}</strong> · ${counts}</span>${inspect}`;
}
function personView() {
  const id=state.person, person=byId.get(id), now=active.states[id];
  const heading=`<div class="profile-heading"><h2 tabindex="-1" id="profile-title">${person.name}</h2><span class="quiet">${personRole(person)}</span></div>`;
  const [memory,trust]=residentBackground(person);
  const background=`<p>${memory}</p><p class="quiet">${trust}</p>`;
  const peer=now.receipt;
  const forwarded=active.routes.filter(e=>e.from===id && !active.states[e.to].receipt.blocked).map(e=>name(e.to));
  let content='';
  if (!state.to) {
    const impression=state.first ? `<div class="decision-row"><div><span>${tr('First impression','第一印象')}</span><strong>${choiceText(now.choice)}</strong></div></div>` : '';
    content=impression+background;
  } else {
    const one=full.states[id], two=alt.states[id];
    const secondary=state.omit && state.omit!=='visitor' ? tr('Without selected relay','撤回所选转述') : tr('Without your message','没有你的消息');
    content=`<div class="decision-row"><div><span>${tr('Full conversation','完整对话')}</span><strong>${choiceText(one.choice)}</strong></div><div><span>${secondary}</span><strong>${choiceText(two.choice)}</strong></div></div>`;
    content+=`<p>“${residentQuote(now,reasonText(now,state.source,name(peer?.from)))}”</p>`;
    if (peer) {
      const sender=name(peer.from);
      const label=peer.blocked ? tr(`Withdrawn from ${sender}`,`已撤回来自${sender==='你' ? '' : ' '}${sender}的消息`) : tr(`Received from ${sender}`,`收到${sender==='你' ? '' : ' '}${sender}的消息`);
      const action=peer.blocked ? tr('Restore this message','恢复这条消息') : tr('Withdraw this message','撤回这条消息');
      const weight=Math.round(peer.trust*100);
      const note=peer.blocked ? tr('The replay skipped this delivery.','重跑时跳过了这条消息。') : tr(`Source weight ${weight}%.`,`此来源的权重为 ${weight}%。`);
      content+=`<ul class="message-list"><li><strong>${label}</strong><p>“${relayText(peer,active,state,advice(),name)}”</p><p class="quiet">${choiceText(verdict(peer.before))} → ${choiceText(verdict(peer.after))}${tr('. ','。')}${note}</p><button class="text-action" type="button" data-omit="${peer.id}">${action}</button></li></ul>`;
    } else { content+=`<p class="quiet">${tr('No message was scheduled to reach this resident in three rounds.','这三轮中没有消息发给这位居民。')}</p>`; }
    if (forwarded.length) content+=`<p class="quiet">${tr(`Spoke to ${forwarded.join(', ')} in the next round.`,`下一轮转述给 ${forwarded.join('、')}。`)}</p>`;
    content+=`<details><summary>${tr('Experience and trust','经历与信任')}</summary>${background}</details>`;
  }
  $('profile').innerHTML=heading+content;
}
function action(label, id, primary=false) { return `<button type="button" id="${id}" class="lab-button${primary ? ' primary' : ''}">${label}</button>`; }
function choiceForm() {
  const buttons=Object.keys(choices).map(k=>`<button type="button" data-choice="${k}" aria-pressed="${draftChoice===k}">${choiceText(k)}</button>`).join('');
  return `<div class="choice-set" role="group" aria-label="${tr('Your judgment','你的判断')}">${buttons}</div><div class="confidence-control"><label for="confidence">${tr('Confidence','把握程度')}</label><output for="confidence" id="confidence-value">${draftConfidence}/100</output><input type="range" min="0" max="100" value="${draftConfidence}" id="confidence"></div>`;
}
function trialView() {
  const el=$('trial');
  if (!state.first) {
    const note = state.legacy ? '' : `<p class="capture-note">${tr('One pre-advice judgment per pair is saved in this browser.','每对剧照只在此浏览器记录一次听取建议前的判断。')}</p>`;
    el.innerHTML=`<h3>${tr('Same performer?','是同一位演员吗？')}</h3>${choiceForm()}${action(tr('Submit & hear a source','确认并听取建议'),'next',true)}${note}`;
  } else if (!state.final) {
    const msg=advice();
    const first=tr(`Your first call was ${choices[state.first].toLowerCase()} (${state.c1}/100).`,`你的初判是「${choiceText(state.first)}」，把握为 ${state.c1}/100。`);
    el.innerHTML=`<label class="case-row">${tr('Read a source','选择消息来源')} <select id="source"><option value="fan">${sourceTitle('fan')}</option><option value="credits">${sourceTitle('credits')}</option></select></label><blockquote class="source-quote"><p>“${sourceText(pair,msg)}”</p><cite>${sourceTitle(msg.kind)}</cite></blockquote><h3>${tr('What would you tell a friend?','现在，你会怎么告诉朋友？')}</h3><p class="quiet">${first}</p>${choiceForm()}${action(tr('Keep this judgment','确认这次判断'),'next',true)}`;
    $('source').value=state.source;
  } else if (!state.to) {
    const call=visitorText(state.final,state.c2,advice());
    el.innerHTML=`<h3>${tr('Pass your call to a resident','把你的判断告诉一位居民')}</h3><p>“${call}”</p><label class="case-row">${tr('Recipient','收件人')} <select id="recipient">${people.map(p=>`<option value="${p.id}">${p.name}</option>`).join('')}</select></label>${action(tr('Send to '+name(state.person),'发给 '+name(state.person)),'send',true)}<p class="quiet">${tr('You can also choose a person on the map.','也可以直接点选关系网上的人。')}</p>`;
    $('recipient').value=state.person;
  } else {
    const status=state.omit ? tr('Replaying with one message withdrawn','已撤回一条消息，重新推演') : tr('Your call is in the network','你的判断已在关系网中传开');
    const restore=state.omit ? tr('Restore full conversation','恢复完整对话') : tr('Withdraw my message','撤回我的消息');
    const decision=`${choiceText(state.first)} (${state.c1}/100) → ${choiceText(state.final)} (${state.c2}/100)`;
    const summary=tr(`Your call: ${decision}. Sent to ${name(state.to)} after reading the ${sourceTitle(state.source).toLowerCase()}.`,`你的两次判断为 ${decision}。听取「${sourceTitle(state.source)}」的说法后，你把它传给了 ${name(state.to)}。`);
    el.innerHTML=`<h3>${status}</h3><p>${truthText(pair)}</p><p class="quiet">${summary}</p><div class="case-row">${action(restore,'toggle',true)} <a href="#audience">${tr('See the audience','查看观众反应')}</a></div>`;
  }
  if ($('next')) $('next').disabled=!draftChoice;
}
function updateExplorer() {
  explorer.update({...faceSet, legacy:state.legacy, selectedId:state.legacy ? null : edge.id, observations:getObservations()});
}
function paint() {
  $('save-tools').hidden=false;
  $('export').hidden=!state.first;
  $('audience').hidden=!state.first;
  calculate(); graphView(); personView(); trialView();
}
function resetTrial() {
  Object.assign(state,{first:null,final:null,c1:65,c2:65,source:'fan',to:null,omit:null});
  draftChoice=null; draftConfidence=65; notice=null;
}
function showCurrentPair() {
  pair=state.legacy ? makePair(catalog,state.seed,state.level,state.pool) : pairForModel(faceSet,edge,state.seed);
  if (!state.legacy) {
    pair.stills=[edge.a,edge.b].map(id=>faceSet.nodes.find(node=>node.id===id));
  }
  if (state.first && !state.legacy) markExposed(edge.id);
  updateStills(); saveUrl(); updateExplorer(); paint(); displayStatus();
}
function startSet(seed) {
  if (!studyData) return;
  state.seed=seed; state.legacy=false;
  faceSet=makeFaceSet(studyData,state.seed,state);
  edge=faceSet.edges.find(item=>item.id===faceSet.defaultEdgeId);
  drafts.clear(); resetTrial(); showCurrentPair(); setStatus('ready');
}
function selectPair(id) {
  const next=faceSet?.edges.find(item=>item.id===id);
  if (!next) return;
  if (!state.legacy && edge.id!==id) {
    const round=Object.fromEntries(roundFields.map(key=>[key,state[key]]));
    drafts.set(edge.id,{round,draftChoice,draftConfidence});
  }
  if (state.legacy || edge.id!==id) {
    state.legacy=false; edge=next; resetTrial();
    const saved=drafts.get(id);
    if (saved) {
      Object.assign(state,saved.round);
      draftChoice=saved.draftChoice; draftConfidence=saved.draftConfidence;
    }
    showCurrentPair();
  }
  if (matchMedia('(max-width:800px)').matches) {
    $('case-title').focus({preventScroll:true});
    $('judgment').scrollIntoView({block:'start'});
  }
}
function restartLegacy(renew) {
  if (renew) {
    const start=newSeed();
    for (let offset=0; offset<100; offset++) {
      const next=(start+offset)>>>0, trial=makePair(catalog,next,state.level,state.pool);
      if (trial.left!==pair.left || trial.right!==pair.right) { state.seed=next; break; }
    }
  }
  faceSet=makeFaceSet(studyData,state.seed,state);
  resetTrial(); showCurrentPair(); setStatus('ready');
}
function exportRun(run) {
  if (lang()==='en') return run;
  const states=Object.fromEntries(Object.entries(run.states).map(([id,resident])=>{
    const incoming=resident.receipt;
    const receipt=incoming ? {...incoming,text:relayText(incoming,run,state,advice(),name)} : null;
    const reason=reasonText(resident,state.source,name(incoming?.from));
    return [id,{...resident,reason,choiceLabel:choiceText(resident.choice),receipt}];
  }));
  return {...run,states};
}
$('trial').addEventListener('click',e=>{
  const button=e.target.closest('button'); if(!button || !pair) return;
  if (button.dataset.choice) {
    draftChoice=button.dataset.choice;
    for (const option of $('trial').querySelectorAll('[data-choice]')) option.setAttribute('aria-pressed',String(option.dataset.choice===draftChoice));
    $('next').disabled=false;return;
  }
  if (button.id==='next' && draftChoice) {
    if (!state.first) {
      state.first=draftChoice; state.c1=draftConfidence;
      if (!state.legacy) {
        recordFirstJudgment(edge.id,draftChoice);
        updateExplorer();
      }
    }
    else {state.final=draftChoice;state.c2=draftConfidence;}
    saveUrl(); paint(); $('trial').querySelector('select,button')?.focus({preventScroll:true});
  } else if (button.id==='send') {
    state.to=state.person; saveUrl(); paint(); setStatus('sent',state.to);
    if (matchMedia('(max-width:800px)').matches) $('map').scrollIntoView({block:'start'});
  } else if (button.id==='toggle') {withdraw(state.omit ? state.omit : 'visitor');}
});
$('save-tools').addEventListener('click',async e=>{
  const button=e.target.closest('button'); if(!button || !pair) return;
  if (button.id==='share') {
    try { await navigator.clipboard.writeText(location.href); setStatus('copied'); }
    catch { setStatus('share-input'); $('status').querySelector('input').select(); }
  } else if (button.id==='export') {
    const msg=advice();
    const file={schema:state.legacy ? 'short-drama/1' : 'short-drama/2',language:lang(),url:location.href,case:{...state},portraits:{first:pair.left,second:pair.right,wardrobe:!!pair.costume},source:{...msg,title:sourceTitle(msg.kind),text:sourceText(pair,msg),brief:tr(msg.brief,sourceTitle(msg.kind))},withMessage:exportRun(full),withoutMessage:exportRun(alt)};
    if (!state.legacy) {
      const observations=getObservations();
      file.facePair={id:edge.id,firstStill:edge.a,secondStill:edge.b,model:'InsightFace buffalo_l',cosine:edge.score,registrySamePerformer:pair.same};
      file.recognition={scope:'first pre-advice judgments on this device; model cues visible',pairs:faceSet.edges.filter(item=>observations[item.id]).map(item=>({pair:item.id,...observations[item.id]}))};
    }
    const url=URL.createObjectURL(new Blob([JSON.stringify(file,null,2)],{type:'application/json'}));
    const link=document.createElement('a'); link.href=url;link.download=tr(`short-drama-${state.seed}.json`,`短剧判断-${state.seed}.json`);link.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
  }
});
$('trial').addEventListener('input',e=>{if(e.target.id==='confidence'){draftConfidence=Number(e.target.value);$('confidence-value').value=draftConfidence+'/100';}});
$('trial').addEventListener('change',e=>{if(e.target.id==='source'){state.source=e.target.value;saveUrl();trialView();$('source').focus();}if(e.target.id==='recipient') pickPerson(e.target.value);});
$('profile').addEventListener('click',e=>{const b=e.target.closest('[data-omit]');if(b)withdraw(b.dataset.omit);});
$('measured-settings').addEventListener('change',()=>{
  if (!pair || state.legacy) return;
  state.collection=$('face-collection').value;
  state.difficulty=$('face-difficulty').value;
  startSet(state.seed);
});
$('draw-set').addEventListener('click',()=>startSet(newSeed()));
$('difficulty').addEventListener('change',e=>{if(!pair || !state.legacy)return;state.level=e.target.value;restartLegacy(false);});
$('pool').addEventListener('change',e=>{if(!pair || !state.legacy)return;state.pool=e.target.value;restartLegacy(false);});
$('new-pair').addEventListener('click',()=>{if(pair && state.legacy)restartLegacy(true);});
$('back-to-map').addEventListener('click',event=>{
  event.preventDefault();
  const host=$('face-explorer');
  (host.querySelector('[data-edge-id][aria-pressed=true]') || host.querySelector('button'))?.focus({preventScroll:true});
  host.scrollIntoView({block:'start'});
});
window.addEventListener('storage',()=>{if(pair)updateExplorer();});
translatePage();
onLanguageChange(()=>{
  const experienceOpen=$('profile').querySelector('details')?.open;
  translatePage();
  if (pair) {
    saveUrl(); updateStills(); updateExplorer(); graphView(); personView(); trialView();
    const details=$('profile').querySelector('details');
    if (details && experienceOpen) details.open=true;
  }
  displayStatus();
});
try {
  const loadLegacy=async()=>{
    const response=await fetch('./portraits.json',{cache:'no-cache'});
    if(!response.ok) throw new Error('Portrait library unavailable');
    return response.json();
  };
  [studyData,catalog]=await Promise.all([loadFaceStudy(),state.legacy ? loadLegacy() : null]);
  faceSet=makeFaceSet(studyData,state.seed,state);
  const requested=faceSet.edges.find(item=>item.id===params.get('pair'));
  edge=requested || faceSet.edges.find(item=>item.id===faceSet.defaultEdgeId);
  if (!state.legacy && !requested) resetTrial();
  showCurrentPair();
  if (!state.legacy && params.has('pair') && !requested) setStatus('unavailable');
} catch (error) { console.error(error); pair=null; loadFailed=true; translatePage(); }
