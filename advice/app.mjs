import {mountNetwork, mountHeader, personRole} from '../lab-ui/network.mjs';
import {action, effectLabel, compare, api, tokenPattern, fingerprint} from './results.mjs';

import {tr,onLanguageChange,withLanguage} from '../lab-ui/language.mjs';
import {readText,hasTranslation} from './recorded-text.mjs';
import {ui,statusText} from './ui.mjs';
import {
  proposal, stakeholderCohorts, preferenceChoices, rankDuties, cohortForResident,
  residentWeightBasis, summarizePreferenceDivergence, informationVisibility,
} from './proposal-framework.mjs';

const $ = id => document.getElementById(id);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const statuses=new Map();
const tell = (id,text='') => {statuses.set(id,text);$(id).textContent=statusText(text);$(id).hidden=!text;};
function localizeCopy(root) {
  for (const el of root.querySelectorAll('[data-copy]')) {
    if (!el.dataset.copy) el.dataset.copy=el.textContent;
    el.textContent=ui(el.dataset.copy);
  }
  for (const el of root.querySelectorAll('[data-copy-aria]')) el.setAttribute('aria-label',ui(el.dataset.copyAria));
}
const copy = text => `<span data-copy="${esc(text)}">${esc(ui(text))}</span>`;
const rawQuote = text => esc(readText(text));
const localized = ({en, zh}) => tr(en, zh);
const round = value => tr('Round '+value,'第 '+value+' 轮');
const has = (object,key) => Object.hasOwn(object,key);
const updateHeader = mountHeader($('site-header'),{scenario:'advice',person:'p1'});
const savedKey = 'junlu.advice.bookmarks.v1', recordKey = 'junlu.advice.submissions.v1';
const stored = (key,fallback) => {try {return JSON.parse(localStorage.getItem(key)) ?? fallback;} catch {return fallback;}};
const write = (key,value) => localStorage.setItem(key,JSON.stringify(value));
const saved = () => stored(savedKey,[]);
const draft = new Map();
let base, example, data, branch, without, removal, source, selected, selectedEdge, mode, view, graph;
let focusedCohort = null, compareDuties = false;
let panelLocale=()=>{}, draftKey='', running=null, modelLoaded=false, storageEpoch=0, readingKey='', pendingShared=null;
const readings = new Map(), personName = id => data.people.find(p => p.id === id)?.name || id;
function runName(kind=mode,state={branch,without},roster=data) {
  if (kind==='example') return ui('Recorded correction');
  const i=state.branch?.intervention;
  if (i?.type==='add') {const name=roster.people.find(p=>p.id===i.personId)?.name || i.personId;return tr('Advice for '+name,'给 '+name+' 的建议');}
  if (i) return ui(i.target==='initial'?'Rewritten recommendation':'Rewritten correction');
  return state.without ? tr('Without '+state.without,'已撤回 '+state.without) : ui('Original conversation');
}
const snapshot = () => ({caseVersion:data.model.generatedAt,person:selected,without,branch,...(removal ? {removal} : {})});
const isPerson = id => data.people.some(p => p.id === id);
const sourceName = m => m.from ? personName(m.from) : ui(readText(m.source));
const senderTo = m => sourceName(m)+' → '+personName(m.to);
const stablePerson = id => isPerson(id) ? id : 'p1';
const sourceId = id => `<abbr title="${esc(readText(id.text))}">${esc(id.id)}</abbr>`;
const emitReadings = () => Object.fromEntries([...$('ratings').querySelectorAll('select')].filter(i=>i.value).map(i=>[i.name,i.value]));

async function loadAsset(file) {
  const response=await fetch(new URL(file,import.meta.url),{cache:'no-cache'});
  if (!response.ok) throw Error('Could not load the recorded conversation.');
  return response.json();
}
function closeStorage() {panelLocale=()=>{};storageEpoch++;$('persist-panel').hidden=true;$('persist-panel').replaceChildren();tell('persist-status');}
function saveAddress() {
  const url = new URL(location.href);
  url.search='';
  url.searchParams.set('case','market');
  if (source) url.searchParams.set('run',source);
  else if (mode==='custom') url.searchParams.set('view','draft');
  else if (mode==='baseline') url.searchParams.set('view','original');
  else if (without) url.searchParams.set('without',without);
  url.searchParams.set('person',selected);
  const unsaved = mode==='custom' && !source ? {snapshot:snapshot(),replay:data===base ? null:data} : null;
  history.replaceState(unsaved,'',withLanguage(url));updateHeader(selected);
  window.dispatchEvent(new Event('market-selection-change'));
}
function setCase({replay=base,custom=null,omitted=null,liveRemoval=null,person=selected,token=null,kind,writeAddress=true}) {
  if (readingKey) readings.set(readingKey,emitReadings());
  if (data!==replay) {draft.clear();draftKey='';}
  data=replay;branch=custom;without=omitted;removal=liveRemoval;source=token;selected=stablePerson(person);selectedEdge=null;mode=kind;
  view=compare(data,branch,without,removal);
  const exchange={record:view.advice.record,initial:view.advice.initial,criticism:view.advice.criticism,reply:view.advice.reply};
  readingKey=JSON.stringify(exchange);
  for (const select of $('ratings').querySelectorAll('select')) select.value=readings.get(readingKey)?.[select.name] || '';
  closeStorage();render();if(writeAddress) saveAddress();
}
function selectPerson(id,focus=true) {
  if (!isPerson(id)) return;
  if (selected!==id) closeStorage();
  selected=id;selectedEdge=null;focusedCohort=null;compareDuties=false;
  $('reason-example').setAttribute('aria-pressed',String(without==='M01' && selected==='p1'));
  drawMap();drawWeightLens();drawPerson();drawEdge();updateForm();saveAddress();
  if (focus && matchMedia('(max-width:760px)').matches) $('person-panel').focus();
}
function selectDelivery(id) {
  const m=view.messages.find(x=>x.id===id);
  if (!m) return;
  selectPerson(m.to,false);selectedEdge=id;drawMap();drawEdge();
  $('edge-detail').scrollIntoView({block:'nearest'});
}
function drawMap() {
  const nodes=Object.fromEntries(data.people.map(p=>[p.id,{kind:view.result[p.id].kind,label:ui(view.paired ? effectLabel[view.result[p.id].kind] : action[view.result[p.id].after.action])}]));
  const edges=view.messages.filter(m=>m.from).map(m=>({id:m.id,from:m.from,to:m.to,kind:m.id===selectedEdge?'active':m.id===without?'removed':view.trace.some(t=>t.id===m.id)?'active':'unchanged',label:`${round(m.round)} · ${senderTo(m)}`}));
  graph.update({selected,nodes,edges});
  const members = stakeholderCohorts.find(cohort => cohort.id === focusedCohort)?.members;
  for (const node of $('network').querySelectorAll('.net-person')) {
    node.toggleAttribute('data-cohort-focus', members?.includes(node.dataset.person) ?? false);
  }
}
function drawProposal() {
  $('proposal-name').textContent=localized(proposal.title);
  $('proposal-title').textContent=localized(proposal.question);
  $('proposal-clause').textContent=localized(proposal.clause);
  $('proposal-axes').innerHTML=proposal.axes.map(axis=>
    `<div><dt>${esc(localized(axis.title))}</dt><dd>${esc(localized(axis.question))}</dd></div>`).join('');
}
function drawCohorts() {
  const summary=summarizePreferenceDivergence(view);
  $('cohort-options').innerHTML=stakeholderCohorts.map((cohort, i)=>{
    const {counts} = summary.cohorts[i];
    return `<button type="button" class="cohort-option" data-cohort="${cohort.id}" aria-pressed="false" aria-controls="duty-rankings">
      <strong>${esc(localized(cohort.name))}</strong>
      <span class="cohort-members">${cohort.members.map(personName).map(esc).join(' · ')}</span>
      <span class="cohort-counts">${Object.entries(preferenceChoices).map(([id,label])=>
        `<span><b>${counts[id]}</b>${esc(localized(label))}</span>`).join('')}</span>
    </button>`;
  }).join('');
  const count=summary.reasonChanged.length;
  $('cohort-reasons').classList.toggle('has-reasons',count > 0);
  $('cohort-reasons').innerHTML=`<strong>${ui('Same choice, different reason')}</strong>
    <span>${tr(`${count} identified in this run`,`本次模拟识别到 ${count} 人`)}</span>`;
}
function drawWeightLens() {
  for (const button of $('cohort-options').querySelectorAll('button')) {
    button.setAttribute('aria-pressed',String(button.dataset.cohort===focusedCohort));
  }
  $('compare-duties').setAttribute('aria-pressed',String(compareDuties));
  const target=$('duty-rankings');
  target.classList.toggle('is-comparing',compareDuties);
  const lenses = compareDuties ? ['operations','volunteers'] : [focusedCohort || selected];
  target.innerHTML=lenses.map(id=>{
    const cohort=stakeholderCohorts.find(item=>item.id===id);
    const basis=residentWeightBasis(id);
    const name=cohort ? localized(cohort.label) : personName(id);
    const subtitle=cohort ? '' : localized(cohortForResident(id).label);
    const rows=rankDuties(id).map(({weight,label})=>`<li>
      <span>${esc(localized(label))}</span><b>${weight}%</b>
      <span class="duty-rail" aria-hidden="true"><i style="--weight:${weight}"></i></span>
    </li>`).join('');
    return `<div class="duty-lens" data-lens="${esc(id)}"><h3>${esc(name)}${subtitle ? ` <span>${esc(subtitle)}</span>` : ''}</h3>
      <ol class="duty-list">${rows}</ol>${basis ? `<p class="duty-basis">${esc(localized(basis))}</p>` : ''}</div>`;
  }).join('');
}
function drawVisibility(person) {
  const {privateHistory, publicRecords, directRecords, received, removed, otherBranches} = informationVisibility(person,view);
  const data = [
    ['Private history', privateHistory.length, privateHistory.join(' · ')],
    ['Public record access', publicRecords.length, tr('Shared proposal', '共享提案')],
    ['Received messages', received.length, directRecords.length
      ? tr(`Original form · ${directRecords.join(', ')}`,`报名表原文 · ${directRecords.join('、')}`)
      : tr('No original form delivered','未收到报名表原文')],
    ['Unheard branches', otherBranches.length + removed.length,
      tr(`${otherBranches.length} other routes · ${removed.length} removed`,`${otherBranches.length} 条其他路径 · 撤回 ${removed.length} 条`)],
  ];
  const linked = (path, label) => {
    const url=withLanguage(path);
    url.searchParams.set('person',person.id);
    return `<a href="${esc(url.pathname+url.search)}">${ui(label)}</a>`;
  };
  $('visibility').innerHTML=`<h3>${ui('Information asymmetry')}</h3><dl>${data.map(([label,count,detail])=>
    `<div><dt>${ui(label)}</dt><dd><b>${count}</b><span>${esc(detail)}</span></dd></div>`).join('')}</dl>
    <div class="visibility-links">${linked('./sources.html','Trace source independence')}${linked('./after-the-talk.html?mode=live&example=1','Compare asymmetric dialogue')}</div>`;
}
function drawEdge() {
  const target=$('edge-detail');const m=view.messages.find(item=>item.id===selectedEdge);
  target.hidden=!m;
  if (!m) return;
  const before=view.original.baseline[m.id], after=view.events[m.id];
  target.innerHTML=`<div class="edge-head"><h3>${esc(senderTo(m))}</h3><button type="button" class="compact-toggle" data-close-edge>${ui('Close')}</button></div><p class="mini-label">${round(m.round)} · ${esc(m.id)}</p>`+
    (view.paired && before?.heard!==after?.heard ? `<p class="mini-label">${ui('Original delivery')}</p><blockquote>${before?.heard ? rawQuote(before.heard) : ui('No message.')}</blockquote><p class="mini-label">${ui('In this run')}</p>` : '')+
    `<blockquote>${after?.heard ? rawQuote(after.heard) : ui('Message removed.')}</blockquote>`+
    (after?`<p><b>${esc(tr(personName(m.to)+'’s reply',personName(m.to)+' 的回应'))}</b> ${rawQuote(after.line)}</p>`:'');
}
function drawControls() {
  const options=[['example',ui('Recorded correction')],['baseline',ui('Original conversation')]];
  if (branch && mode!=='example') options.push(['custom',runName()]);
  $('run-choice').innerHTML=options.map(([v,t])=>`<option value="${v}">${esc(t)}</option>`).join('')+
    `<optgroup label="${ui('Remove one delivery')}">`+data.messages.map(m=>`<option value="${esc(m.id)}">${esc(m.id+' · '+senderTo(m))}</option>`).join('')+'</optgroup>';
  $('run-choice').value=without || mode;
  for (const [id,active] of [['original',mode==='baseline'],['recorded',mode==='example'],['reason-example',without==='M01' && selected==='p1']]) $(id).setAttribute('aria-pressed',String(active));
  const note=$('change-summary');
  if (branch) {
    const i=branch.intervention;
    const original=i.type==='rewrite' ? view.original.advice[i.target] : null;
    const title=i.type==='add' ? tr('Your advice to '+personName(i.personId),'你给 '+personName(i.personId)+' 的建议') : ui(i.target==='reply' ? 'The advisor’s correction' : 'The advisor’s recommendation');
    if (mode==='example') {
      note.innerHTML=`<p class="summary-label">${ui('One recorded edit')}</p><p>${ui('The advisor withdrew its recommendation. In the replay it asks Avery to verify permission first.')}</p><button type="button" class="inline-action" data-show-exact>${ui('Compare the two messages')}</button>`;
    } else note.innerHTML=`<p class="summary-label">${esc(title)}</p><p>${rawQuote(i.text)}</p>`;
    if (original && mode=== 'example') $('change-summary').querySelector('button').onclick=()=>selectDelivery('M04');
  } else if (without) {
    const omitted=data.messages.find(m=>m.id===without);
    note.innerHTML=`<p class="summary-label">${ui('One message removed')}</p><p>${esc(senderTo(omitted))} · ${round(omitted.round)} <button type="button" class="inline-action" data-compare-removed>${ui('Read removed message')}</button></p>`;
    note.querySelector('button').onclick=()=>selectDelivery(without);
  } else note.innerHTML=`<p class="summary-label">${ui('Original conversation')}</p><p>${ui('The advisor recommends posting names. A volunteer challenges the permission claim.')}</p>`;
  const untranslated=branch && (branch.intervention.type==='add' || !hasTranslation(branch.intervention.text) || Object.values(branch.events).some(row=>!hasTranslation(row.line)));
  if (untranslated) {
    const note=document.createElement('p');note.className='mini-label';note.textContent=tr('Custom advice and new replies appear in their original language.','自定义建议与新生成的发言按原文显示。');$('change-summary').append(note);
  }
  const changed=data.people.filter(p=>view.result[p.id].kind==='decision');
  const differentReason=data.people.filter(p=>view.result[p.id].kind==='reason');
  const onlyHeard=data.people.filter(p=>view.result[p.id].kind==='heard');
  $('path').innerHTML=view.paired ? `<span class="path-count">${tr(`${changed.length} changed ${changed.length===1?'choice':'choices'}`,`${changed.length} 人改变了决定`)}</span>`+
    changed.map(p=>`<button type="button" data-person="${esc(p.id)}">${esc(p.name)}</button>`).join('')+
    (differentReason.length ? `<span>${ui('Stated reason changed')}</span>`+differentReason.map(p=>`<button type="button" data-person="${esc(p.id)}">${esc(p.name)}</button>`).join('') : '')+
    (onlyHeard.length?`<span>${ui('Heard a change, kept their statement')}</span>`+onlyHeard.map(p=>`<button type="button" data-person="${esc(p.id)}">${esc(p.name)}</button>`).join(''):'') : `<span>${ui('Choose a resident to see their messages.')}</span>`;
}
function drawPerson() {
  const p=data.people.find(p=>p.id===selected), r=view.result[p.id];
  const evidenceLink = (s,caption) => `<p class="citations">${ui(caption)} ${s.map(sourceId).join(', ')}</p>`;
  function statement(label,entry,sources) {return `<div class="decision-entry"><h3><span>${ui(label)}</span> · ${esc(ui(action[entry.action]))}</h3><blockquote>${rawQuote(entry.line)}</blockquote>${evidenceLink(sources,'Cites')}</div>`;}
  const cues=view.paired && r.before.line===r.after.line && r.before.action===r.after.action ? 'The final choice and statement stayed the same.' : '';
  const citesNote=r.review?.note || (view.paired && r.citesChanged ? 'The cited records or their delivered words changed.' : '');
  $('person-detail').innerHTML=`<div class="person-head"><div><h2>${esc(p.name)}</h2><p>${esc(personRole(p))}</p></div>${view.paired ? `<span class="effect ${r.kind}">${esc(ui(effectLabel[r.kind]))}</span>`:''}</div><div class="comparison">`+
    statement(view.paired?'Original':'Before messages',r.before,r.beforeSources)+statement(view.paired?'In this run':'Final',r.after,r.afterSources)+'</div>'+
    (cues || citesNote ? `<p class="evidence-note">${esc([cues,citesNote].filter(Boolean).map(ui).join(' '))}</p>`:'');
  drawVisibility(p);
  $('write-advice').textContent=tr('Give '+p.name+' advice','给 '+p.name+' 提建议');
  $('memories').innerHTML=`<h4>${ui('Earlier experiences')}</h4><ol>${p.history.map((text,i)=>`<li><small>H${i+1}</small> ${rawQuote(text)}</li>`).join('')}</ol><h4>${ui('Trusted sources')}</h4><ul>${p.trust.map(t=>`<li><b>${esc(ui(readText(t.source)))}</b> · ${rawQuote(t.reason)}</li>`).join('')}</ul>`;
  const incoming=view.messages.filter(m=>m.to===selected),outgoing=view.messages.filter(m=>m.from===selected && view.events[m.id]);
  $('inbox').innerHTML=`<h4>${ui('Received')}</h4><ol class="inbox-list">`+incoming.map(m=>{
    const row=view.events[m.id];return `<li><h4><small>${round(m.round)} · ${esc(m.id)}</small> ${esc(sourceName(m))}</h4><p>${row ? rawQuote(row.heard) : `<i>${ui('Message removed.')}</i>`}</p>`+
      (row?`<p><b>${ui('Reply')}</b> ${rawQuote(row.line)}</p>`:'')+
      (has(data.branches,m.id) && m.id!==without ? `<button type="button" class="inbox-action" data-remove="${esc(m.id)}">${ui('Remove from original and replay')}</button>`:'')+'</li>';
  }).join('')+'</ol>'+(outgoing.length ? `<h4>${ui('Passed on')}</h4><ol class="inbox-list">`+outgoing.map(m=>`<li><button type="button" class="inbox-action" data-delivery="${esc(m.id)}">${esc(senderTo(m))} · ${round(m.round)}</button></li>`).join('')+'</ol>':'');
}
function drawExchange() {
  const a=view.advice;
  const lines=[['Initial advice',a.initial,'initial'],['Volunteer’s criticism',a.criticism],['Advisor’s reply',a.reply,'reply'],['Registration record',a.record]];
  $('exchange').innerHTML='<dl class="exchange-grid">'+lines.map(([label,line,edit])=>`<dt>${esc(ui(label))}</dt><dd>${rawQuote(line)}${edit?` <button type="button" class="exchange-edit" data-edit="${edit}">${ui('Edit')}</button>`:''}</dd>`).join('')+'</dl>';
  const model=branch?.model || removal?.model || data.model.name;
  $('method-content').innerHTML=tr(`<p>Eight fictional residents exchange messages over four scheduled rounds. Each sees their own memories, trusted sources and received messages. A neighbor passes along their most recent statement from a completed round.</p><p>Model for this run: ${esc(model)}. Each edit starts from the original conversation. Changed inputs are run again. New runs use a comparison from the same model and language. For Chinese runs, an English reply gets a translation pass that preserves its action and citations.</p><p>A choice is one of three actions. The map marks a source change when the cited record IDs differ. The inspector also checks whether the words in those records changed. A statement change means the text differs; its meaning can be compared in the two quotes. The volunteer case illustrates a question from my FAccT submission. Human responses require a separate study.</p>`,`<p>八位虚构的居民按预设顺序交流四轮。每个人都只看自己的经历、信任记录和收到的消息，再向邻居转述自己在上一轮的发言。</p><p>本次回放使用 ${esc(model)}。每次改写都从原始对话开始，只要某位居民收到的输入有变化，模型就重新作答。新对话用同一模型、同一语言作对照。如果模型在中文对话中给出英文回复，会再翻译这段发言，保留它的决定和引用。</p><p>居民可选择公开、保密或先核实。引用的记录编号变化时，图中会标出来源改变。人物详情也会比较同一条记录的内容。表述发生变化时，可对照两句原话判断含义。这个志愿者案例展示了我在 FAccT 投稿中探讨的问题。真实的人会怎样回应，还需要单独研究。</p>`);
}
function render() {
  drawControls();drawCohorts();drawWeightLens();drawMap();drawPerson();drawEdge();drawExchange();
  updateForm();updateHeader(selected);$('show-saved').hidden=!saved().length;
}

function updateForm() {
  const type=$('edit-type').value, key=type==='add'?'add/'+selected:type, name=personName(selected);
  if (draftKey!==key || (!draft.has(key) && type!=='add')) {
    const value=draft.get(key) ?? (type==='add'?'':readText(data.scenario.advice[type]));
    if ($('advice-text').value!==value) $('advice-text').value=value;
    draftKey=key;
  }
  $('advice-label').textContent=type==='add'?tr('Advice for '+name,'给 '+name+' 的建议'):ui(type==='initial'?'First recommendation':'Reply to criticism');
  $('timing').textContent=type==='add'?tr(name+' receives this before round 1.',name+' 会在第 1 轮开始前收到这条建议。'):ui(type==='initial'?'Avery and Jordan receive this in round 1. The advisor answers the criticism again.':'Avery receives this in round 2.');
  $('character-count').textContent=[...$('advice-text').value].length+' / 500';
  $('model-info').textContent=ui(navigator.gpu ? (modelLoaded?'Runs on this device.':'First use downloads about 300–350 MB. The model runs on this device.') : 'A WebGPU browser is required for new text. Recorded edits and removals run on this device without a model download.');
  $('run-model').disabled=!!running || !navigator.gpu;
  $('run-model').textContent=ui(running?'Running model…':modelLoaded?'Run browser model':'Download and run model');
  $('cancel-run').hidden=!running;
}
function edit(type) {$('editor').open=true;$('edit-type').value=type;updateForm();$('advice-text').focus();}
function cancelRun() {if(running){running.abort();running=null;tell('run-status','Run cancelled.');updateForm();}}
async function generate(e) {
  e.preventDefault();if (!navigator.gpu || running) return;
  const type=$('edit-type').value, person=selected, text=$('advice-text').value.trim();
  if (!text || [...text].length>500) {tell('run-status','Enter 1 to 500 characters.');$('advice-text').focus();return;}
  if (type!=='add' && (!draft.has(type) || text===data.scenario.advice[type] || text===readText(data.scenario.advice[type]))) {tell('run-status','Change the advisor’s original text before running.');return;}
  const intent=type==='add'?{type:'add',personId:person,text}:{type:'rewrite',target:type,text};
  const replay=data, controller=new AbortController();running=controller;updateForm();tell('run-status','Preparing the model…');
  try {
    const {runBrowserIntervention}=await import('./browser-run.mjs');
    const result=await runBrowserIntervention(replay,intent,{signal:controller.signal,onProgress:msg=>{if (controller===running) tell('run-status',msg);}});
    if (controller!==running) return;
    modelLoaded=true;setCase({replay,custom:result,person:type==='add'?person:'p1',kind:'custom'});
    tell('run-status','Your replay is ready.');$('network-panel').scrollIntoView({block:'start'});
  } catch (error) {
    if (controller===running) {
      const message = error instanceof TypeError && /fetch|network/i.test(error.message)
        ? 'The model download could not finish. Check your connection and retry. Your text is still here.'
        : error.message || 'The model could not finish. Your text is still here.';
      tell('run-status',message);
    }
  }
  finally {if (controller===running) {running=null;updateForm();}}
}
function chooseRun(value) {
  cancelRun();tell('run-status');tell('notice');
  if (value==='example') setCase({replay:base,custom:example,kind:'example'});
  else if (value==='baseline') setCase({replay:data,kind:'baseline'});
  else if (has(data.branches,value)) setCase({replay:data,omitted:value,kind:'remove'});
}
function metrics() {
  const people=Object.values(view.result);
  return {caseVersion:data.model.generatedAt,person:selected,kind:branch?(branch.intervention.type==='add'?'add':'edit'):without?'remove':'baseline',
    reached:new Set(view.trace.filter(m=>view.events[m.id]).map(m=>m.to)).size,
    decisionChanged:view.paired ? people.filter(p=>p.before.action!==p.after.action).length : 0,
    wordingChanged:view.paired ? people.filter(p=>p.before.action===p.after.action && p.before.line!==p.after.line).length : 0,
    ratings:emitReadings()};
}
function openPanel(title,body,actions) {
  closeStorage();const panel=$('persist-panel');panel.hidden=false;
  panel.innerHTML=`<h3>${copy(title)}</h3>${body}<div class="lab-controls" data-actions></div>`;
  const row=panel.querySelector('[data-actions]');
  for (const [id,label,callback] of actions) {const button=document.createElement('button');button.type='button';button.id=id;button.className='lab-button';button.dataset.copy=label;button.textContent=ui(label);button.onclick=()=>callback(button);row.append(button);}
  const close=document.createElement('button');close.type='button';close.className='lab-button';close.dataset.copy='Close';close.textContent=ui('Close');close.onclick=()=>{closeStorage();$('share').focus();};row.append(close);
  return panel;
}
function sharePanel() {
  const current=snapshot(), identity=JSON.stringify(current), known=(source && pendingShared?.identity===identity) ? source : null;
  const panel=openPanel('Share this replay',`<p>${copy('Anyone with the link can read the advice and replies and try another intervention.')}</p>`,[['create-link','Create share link',async button=>{
    const epoch=storageEpoch;button.disabled=true;tell('persist-status','Creating link…');
    try {
      let id=known;
      if (!id) {const result=await api('/shares',current);id=result.id;}
      if (!tokenPattern.test(id)) throw Error('Invalid replay link.');
      if (epoch!==storageEpoch) return;
      source=id;pendingShared={identity};saveAddress();showLink(id);tell('persist-status','Share link ready.');
    } catch (error) {if(epoch===storageEpoch){button.disabled=false;tell('persist-status',error.message);}}
  }]]);
  function showLink(id) {
    const baseUrl=new URL('./',import.meta.url);baseUrl.searchParams.set('run',id);baseUrl.searchParams.set('person',selected);
    panel.querySelector('[data-actions]').querySelector('#create-link')?.remove();
    const section=document.createElement('div');section.innerHTML=`<label>${copy('Share link')} <input type="url" readonly id="shared-url"></label> <button class="lab-button" type="button">${copy('Copy')}</button> <a target="_blank" rel="noopener noreferrer">${copy('Open replay')}</a>`;
    const input=section.querySelector('input');
    panelLocale=()=>{const url=withLanguage(baseUrl);input.value=url.href;section.querySelector('a').href=url.href;};panelLocale();
    section.querySelector('button').onclick=async()=>{try{await navigator.clipboard.writeText(input.value);tell('persist-status','Link copied.');}catch{input.select();tell('persist-status','Select and copy the link.');}};
    panel.querySelector('[data-actions]').before(section);input.focus();input.select();
  }
  if (known) showLink(known);
}
async function saveHere() {
  const state=snapshot(), label=runName()+' · '+personName(selected), cachedData=data===base?null:data, kind=mode;
  const epoch=++storageEpoch;const key=await fingerprint(state);
  if(epoch!==storageEpoch) return;
  try {
    const rows=saved();
    if (!rows.some(b=>b.key===key)) write(savedKey,[{key,label,state,replay:cachedData,kind},...rows]);
    $('show-saved').hidden=false;closeStorage();tell('persist-status','Saved on this device.');
  } catch {tell('persist-status','This browser could not save the replay. A share link can keep a copy instead.');}
}
function savedPanel() {
  const rows=saved(), panel=openPanel('Saved on this device','',[]);
  const list=document.createElement('ol');
  const refreshLabels=[];
  rows.forEach(b=>{
    const item=document.createElement('li');item.className='saved-row';
    const open=document.createElement('button');open.type='button';open.className='lab-button';open.onclick=()=>{cancelRun();restore(b.state,b.replay||base,null,b.state.person,b.kind);};
    const forget=document.createElement('button');forget.type='button';forget.className='compact-toggle';forget.dataset.copy='Forget';forget.textContent=ui('Forget');
    refreshLabels.push(()=>{
      const roster=b.replay || base, person=roster.people.find(p=>p.id===b.state.person);
      const label=runName(b.kind,b.state,roster)+' · '+(person?.name || b.state.person);
      open.textContent=label;forget.setAttribute('aria-label',tr('Forget '+label,'移除 '+label));
    });
    forget.onclick=()=>{try{write(savedKey,saved().filter(s=>s.key!==b.key));$('show-saved').hidden=!saved().length;if(saved().length)savedPanel();else closeStorage();}catch {tell('persist-status','Could not update saved replays.');}};
    item.append(open,forget);list.append(item);
  });panelLocale=()=>refreshLabels.forEach(refresh=>refresh());panelLocale();panel.querySelector('[data-actions]').before(list);
}
const fallbackSubmissions={};
function submission(key) {return stored(recordKey,{})[key] || fallbackSubmissions[key];}
function rememberSubmission(key,entry) {fallbackSubmissions[key]=entry;try{write(recordKey,{...stored(recordKey,{}),[key]:entry});}catch{/* The session still remembers the retry token. */}}
function contributionPanel() {
  const values=metrics();
  // The sharing service normalizes JSON. Compare the actual run so reopening a share reuses the same submission.
  const intent=branch?.intervention;
  const identity=[without,intent?.type,intent?.personId || intent?.target,intent?.text,
    branch?.model || removal?.model || data.model.name,
    view.messages.map(m=>{const row=view.events[m.id];return [m.id,row?.action,row?.line,row?.heard,[...(row?.cited||[])].sort()];})];
  const body=`<p>${copy('Share this simulated result and optional readings with the researcher. The record contains the case version, selected resident, intervention type and outcome counts. Advice text, model replies and visitor names are excluded.')}</p><p data-counts></p><label><input type="checkbox" id="consent"> ${copy('I agree to send this result.')}</label>`;
  const panel=openPanel('Contribute this result',body,[['submit-data','Submit result',async button=>{
    if (!$('consent')?.checked) return;
    const epoch=storageEpoch;button.disabled=true;
    try {
      const key=await fingerprint([identity,values]);if(epoch!==storageEpoch) return;
      let entry=submission(key);
      if (entry?.sent) {tell('persist-status','This result was already submitted on this device.');return;}
      if (!entry) {entry={id:crypto.randomUUID(),sent:false};rememberSubmission(key,entry);}
      await api('/records',{...values,consent:true,submissionId:entry.id});
      rememberSubmission(key,{...entry,sent:true});
      if(epoch===storageEpoch) {button.dataset.copy='Submitted';button.textContent=ui('Submitted');tell('persist-status','Your result was saved.');}
    } catch (error) {if(epoch===storageEpoch){button.disabled=false;tell('persist-status',error.message);}}
  }]]);
  panelLocale=()=>{panel.querySelector('[data-counts]').textContent=tr(
    `${values.reached} reached · ${values.decisionChanged} changed choices · ${values.wordingChanged} changed statements with the same choice.`,
    `${values.reached} 人收到了不同的消息，${values.decisionChanged} 人改变了决定，${values.wordingChanged} 人改变了表述但维持原决定。`);};
  panelLocale();const send=panel.querySelector('#submit-data');send.disabled=true;
  panel.querySelector('#consent').onchange=e=>{send.disabled=!e.target.checked;};
}
function restore(state,replay,token,person,kind=null) {
  const omitted=state.without ?? null;
  if ((omitted && !has(replay.branches,omitted)) || (omitted && state.branch) || (state.removal && !omitted) || !replay.people.some(p=>p.id===state.person)) throw Error('Invalid replay.');
  setCase({replay,custom:state.branch || null,omitted,liveRemoval:state.removal || null,person,token,kind:kind || (state.branch?'custom':omitted?'remove':'baseline')});
  if (token && selected===state.person) pendingShared={identity:JSON.stringify(snapshot())};
}

async function start() {
  const params=new URLSearchParams(location.search);
  [base,example]=await Promise.all([loadAsset('replay.json'),loadAsset('example-intervention.json')]);
  data=base;selected='p1';
  graph=mountNetwork($('network'),{onSelect:id=>selectPerson(id),onEdge:edge=>selectDelivery(edge.id)});
  if (params.has('run')) {
    const token=params.get('run');
    try {
      if (!tokenPattern.test(token)) throw Error('Invalid replay link.');
      const state=await api('/shares/'+token);
      restore(state,state.replay,token,params.get('person') || state.person);
    } catch {setCase({custom:example,person:params.get('person'),kind:'example',writeAddress:false});tell('notice','This shared replay could not be opened. The recorded correction is shown below.');}
  } else if (params.get('view')==='draft' && history.state?.snapshot) {
    restore(history.state.snapshot,history.state.replay || base,null,params.get('person') || history.state.snapshot.person);
  } else if (params.get('view')==='draft') {
    setCase({custom:example,kind:'example',writeAddress:false});tell('notice','This draft was local to its original tab. Use Share replay to send the edited run.');
  } else if (params.get('without') && has(base.branches,params.get('without'))) {
    const omitted=params.get('without');setCase({omitted,person:params.get('person') || base.messages.find(m=>m.id===omitted).to,kind:'remove',writeAddress:false});
  } else if (params.get('view')==='original') setCase({person:params.get('person'),kind:'baseline',writeAddress:false});
  else setCase({custom:example,person:params.get('person'),kind:'example',writeAddress:false});
  $('study').hidden=false;$('loader').hidden=true;
  $('run-choice').onchange=e=>chooseRun(e.target.value);
  $('original').onclick=()=>chooseRun('baseline');$('recorded').onclick=()=>chooseRun('example');
  $('reason-example').onclick=()=>{cancelRun();tell('notice');setCase({replay:base,omitted:'M01',person:'p1',kind:'remove'});};
  $('compare-duties').onclick=()=>{compareDuties=!compareDuties;drawWeightLens();};
  $('study').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
    if (b.dataset.person && !b.closest('.net-stage')) selectPerson(b.dataset.person);
    else if (b.dataset.cohort) {
      focusedCohort=focusedCohort===b.dataset.cohort ? null : b.dataset.cohort;
      compareDuties=false;drawMap();drawWeightLens();
    }
    else if(b.dataset.delivery) selectDelivery(b.dataset.delivery);
    else if(b.dataset.remove) chooseRun(b.dataset.remove);
    else if(b.dataset.edit) edit(b.dataset.edit);
    else if(b.hasAttribute('data-close-edge')) {selectedEdge=null;drawEdge();drawMap();}
  });
  $('write-advice').onclick=()=>edit('add');$('edit-type').onchange=updateForm;
  $('advice-text').oninput=e=>{draft.set(draftKey,e.target.value);updateForm();};
  $('run-form').onsubmit=generate;$('cancel-run').onclick=cancelRun;
  $('ratings').onchange=closeStorage;$('share').onclick=sharePanel;$('save').onclick=saveHere;$('show-saved').onclick=savedPanel;$('contribute').onclick=contributionPanel;
}
function renderLanguage() {
  localizeCopy($('main'));drawProposal();document.title=ui('Proposal & Multi-Agent Deliberation')+' · Jun Lu';
  document.querySelector('meta[name=description]').content=ui('Compare eight simulated residents’ choices, duty rankings, and access to evidence after a single advisor reply changes.');
  if(view && graph) render();
  panelLocale();
  for (const [id,text] of statuses) {$(id).textContent=statusText(text);}
}
onLanguageChange(renderLanguage);
renderLanguage();tell('loader','Opening the neighborhood…');
start().catch(error=>{tell('loader','The conversation could not be loaded. Reload to try again.');console.error(error);});
