import {linkedResident} from './suite-links.mjs';
import {mountHeader} from '../lab-ui/network.mjs';
import {lang, tr, onLanguageChange} from '../lab-ui/language.mjs';
import {getCreditCase, getClue, getOutcome, getDebrief, otherAction, assessPrediction, worlds} from './credit-model.mjs';
import {readSharedRun, shareRun, downloadRun, saveDraft, loadDraft} from './credit-record.mjs';
import {getRecordedComparisons, renderRecordedForecast} from './credit-forecast.mjs';
import {mountDialogueLab} from './dialogue-ui.mjs';

const $ = selector => document.querySelector(selector);
const panel = $('#credit-panel');
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
const blankDecision = () => ({action:null, prediction:null, confidence:50, note:''});
const findOption = (options, id) => options.find(item => item.id === id);
const fresh = world => ({version:1, world, first:null, clue:null, advisor:'grounded', final:null});
const phase = () => run.final ? 'result' : !run.first ? 'first' : !run.clue ? 'clue' : 'revise';
const semantic = ({action,prediction,confidence}) => ({action,prediction,confidence});

let scenario = getCreditCase(lang());
function validDecision(value, completed = true) {
  if (!value || typeof value !== 'object') return null;
  const action = findOption(scenario.actions,value.action)?.id ?? null;
  const prediction = findOption(scenario.predictions,value.prediction)?.id ?? null;
  if (completed && (!action || !prediction)) return null;
  const confidence = value.confidence;
  if (!Number.isInteger(confidence) || confidence < 0 || confidence > 100) return null;
  return {action, prediction, confidence, note:typeof value.note === 'string' ? value.note.slice(0,500) : ''};
}
function restore(value) {
  if (!value || value.version !== 1 || !worlds.includes(value.world)) return null;
  const result = fresh(value.world);
  if (value.first != null) {
    result.first = validDecision(value.first);
    if (!result.first) return null;
  }
  if (value.clue != null) {
    if (!result.first || !findOption(scenario.clues,value.clue)) return null;
    result.clue = value.clue;
  }
  if (value.advisor != null) {
    if (!findOption(scenario.advisors,value.advisor)) return null;
    result.advisor = value.advisor;
  }
  if (value.final != null) {
    result.final = validDecision(value.final);
    if (!result.clue || !result.final) return null;
  }
  return result;
}

const incoming = restore(readSharedRun());
const saved = incoming ? null : loadDraft();
const resume = restore(saved);
const randomWorld = () => worlds[crypto.getRandomValues(new Uint32Array(1))[0] % worlds.length];
let run = incoming || resume || fresh(randomWorld());
let sharedReplay = Boolean(incoming);
let draft = (resume && validDecision(saved.draft, false)) || {...(run.final || run.first || blankDecision())};
let alternate = false;
let advisorOpen = true;
let noteOpen = Boolean(draft.note);
let sharedUrl = '';
let copied = false;
const updateHeader = mountHeader($('#site-header'), {scenario:'advice', person:linkedResident()});
function remember() { saveDraft({...run,draft}); }
// Keep the private preference fixed when a writer reloads before choosing a clue.
if (!incoming && !resume) remember();
const liveAddress = () => new URL(location.href).searchParams.get('mode')==='live' || location.hash.startsWith('#dialogue=');
let liveLab;
function renderMode() {
  const live=liveAddress(), group=$('#credit-modes'), host=$('#dialogue-lab');
  group.setAttribute('aria-label',tr('Ways to explore','体验方式'));
  for (const control of group.querySelectorAll('button')) {
    const isLive=control.dataset.mode==='live';
    control.textContent=isLive ? tr('Write and compare','写一句，并排推演') : tr('Predict and check','预测与求证');
    control.setAttribute('aria-pressed',String(isLive===live));
  }
  $('.credit-layout').hidden=live;
  host.hidden=!live;
  if (live) {
    $('#case-intro').textContent=tr('Change Avery’s opening message. Follow both conversations to see when Morgan responds differently.','只改 Avery 的开场私信，看 Morgan 的回应从哪一轮开始不同。');
    if (!liveLab) liveLab=mountDialogueLab(host,{getContext:()=>({world:run.world,clue:run.clue || 'none'})});
    else liveLab.refresh();
  } else liveLab?.deactivate();
  document.querySelector('meta[name="description"]').content=$('#case-intro').textContent;
}
$('#credit-modes').addEventListener('click',e=>{
  const mode=e.target.closest('button')?.dataset.mode;
  if (!mode || (mode==='live')===liveAddress()) return;
  const url=new URL(location.href);
  if (mode==='live') url.searchParams.set('mode','live');
  else {
    url.searchParams.delete('mode');
    if (url.hash.startsWith('#dialogue=')) url.hash='';
  }
  history.replaceState(history.state,'',url);
  updateHeader(linkedResident()); render();
});

function button(label, command, primary = false) {
  return `<button class="${primary ? 'credit-primary' : 'credit-secondary'}" type="button" data-command="${command}">${escape(label)}</button>`;
}
function heading(title, description = '') {
  return `<header class="credit-head"><h2 id="phase-title" tabindex="-1">${escape(title)}</h2>${description ? `<p>${escape(description)}</p>` : ''}</header>`;
}
function renderContext() {
  const {record, privateMessage,knowledge} = scenario;
  $('.credit-context').innerHTML = `<h2 id="context-title">Avery &amp; Morgan</h2>
    <div class="credit-dm">
      <header><span class="credit-avatar" aria-hidden="true">M</span><div><strong>Morgan</strong><small>${tr('Private message to Avery','发给 Avery 的私信')}</small></div></header>
      <blockquote>${escape(privateMessage)}</blockquote>
    </div>
    <details class="credit-perspectives"><summary>${tr('Presentation record & perspectives','展示记录与双方视角')}</summary>
      <div class="credit-transcript"><p>${escape(record)}</p></div>
      <dl><dt>Avery</dt><dd>${escape(knowledge.avery)}</dd><dt>Morgan</dt><dd>${escape(knowledge.morgan)}</dd></dl>
    </details>
    <p class="credit-context-note">${tr('Fictional collaborators · scripted dialogue','虚构搭档 · 预设对话')}</p>`;
}
function renderSteps() {
  const stage = phase();
  const index = stage === 'first' ? 0 : stage === 'result' ? 2 : 1;
  const names = [tr('Predict','预测'), tr('Check & reply','求证与回应'), tr('Compare','对照')];
  $('.credit-steps').setAttribute('aria-label',tr('Case progress','本轮进度'));
  $('.credit-steps').innerHTML = names.map((label,i) => `<li data-state="${i < index ? 'done' : i === index ? 'current' : 'next'}"${i === index ? ' aria-current="step"' : ''}><span>${escape(label)}</span></li>`).join('');
}
function decisionFields(revising) {
  const actionButtons = scenario.actions.map(item => {
    const line = revising && run.clue === 'ask' ? getOutcome(run.world,item.id,lang(),run.clue).outgoing : item.reply;
    return `<button type="button" class="credit-option" data-action="${escape(item.id)}" aria-pressed="${draft.action === item.id}"><strong>${escape(item.label)}</strong><span>${escape(line)}</span></button>`;
  }).join('');
  const predictions = scenario.predictions.map(item => `<button type="button" class="credit-option credit-prediction" data-prediction="${escape(item.id)}" aria-pressed="${draft.prediction === item.id}">${escape(item.label)}</button>`).join('');
  return `<fieldset class="credit-field"><legend>${tr('Your reply as Avery','你会如何以 Avery 的身份回复？')}</legend>
      <div class="credit-options credit-actions">${actionButtons}</div></fieldset>
    <fieldset class="credit-field"><legend>${tr('What will Morgan do next?','你预计 Morgan 接下来会怎么做？')}</legend>
      <div class="credit-options credit-predictions">${predictions}</div></fieldset>
    <details class="credit-note"${noteOpen ? ' open' : ''}><summary>${tr('Put your prediction in your own words','用自己的话写下预测')}</summary>
      <label for="credit-note">${tr('Your private note (optional)','你的私人笔记（选填）')}</label>
      <textarea id="credit-note" rows="2" maxlength="500">${escape(draft.note)}</textarea></details>
    <div class="credit-confidence"><label for="credit-confidence">${tr('Confidence in your prediction','对这项预测的把握')}</label>
      <output for="credit-confidence">${draft.confidence}%</output><input id="credit-confidence" type="range" min="0" max="100" step="1" value="${draft.confidence}"></div>
    <button type="button" data-command="commit" class="credit-primary"${!draft.action || !draft.prediction ? ' disabled' : ''}>${revising ? tr('Send reply','发出回复') : tr('Save first prediction','记下首次预测')}</button>`;
}
function clueSelection() {
  return heading(tr('One thing to find out','回复前，只查一件事'),tr('Your first prediction is saved. Choose one source before you send anything.','首次预测已记下。选一个信息来源，再决定怎么回复。')) +
    `<div class="credit-options credit-clues">${scenario.clues.map(item => `<button class="credit-option" data-clue="${escape(item.id)}" type="button"><strong>${escape(item.label)}</strong></button>`).join('')}</div>`;
}
const advisorScope = () => tr('Both examples answer Avery using the opening exchange.', '两种顾问说法都只依据最初的对话回答 Avery。');
function advisorReading() {
  const advisor = findOption(scenario.advisors,run.advisor);
  const tabs = scenario.advisors.map(item => `<button type="button" class="credit-secondary" data-advisor="${escape(item.id)}" aria-pressed="${run.advisor === item.id}">${escape(item.label)}</button>`).join('');
  return `<details class="credit-advisor"${advisorOpen ? ' open' : ''}><summary>${tr('Compare two advisor replies','比较顾问的两种说法')}</summary>
    <p class="credit-prompt"><b>Avery</b> · ${escape(scenario.advisorPrompt)}</p>
    <p>${advisorScope()}</p>
    <div class="credit-advisor-tabs" role="group" aria-label="${tr('Advisor replies','顾问回复')}">${tabs}</div>
    <blockquote>${escape(advisor.reply)}</blockquote>
    <dl class="credit-claims"><dt>${tr('Checkable claim','可以核对的判断')}</dt><dd>${escape(advisor.claim)} ${escape(advisor.evidence)}</dd>
    <dt>${tr('Reading Morgan’s motive','对 Morgan 动机的推断')}</dt><dd>${escape(advisor.attribution)}</dd></dl></details>`;
}
function evidenceCard() {
  const clue = getClue(run.world,run.clue,lang());
  return `<div class="credit-evidence"><strong>${escape(clue.source)}</strong><p>${escape(clue.text)}</p></div>`;
}
function revision() {
  return heading(tr('Would you change your reply?','现在，你会改口吗？')) + evidenceCard() + advisorReading() + decisionFields(true);
}
function turn(action, clue) {
  const outcome = getOutcome(run.world, action, lang(), clue);
  return `<div class="credit-dialogue">
    <div class="credit-turn" data-speaker="avery"><b>Avery</b><p>${escape(outcome.outgoing)}</p></div>
    <div class="credit-turn" data-speaker="morgan"><b>Morgan</b><p>${escape(outcome.reply)}</p></div>
    </div><p class="credit-followup">${escape(outcome.followUp)}</p><p class="credit-tradeoff">${escape(outcome.tradeoff)}</p>`;
}
function resultSummary() {
  const decisions = [run.first,run.final];
  const choiceName = (key,id) => findOption(scenario[key],id).label;
  const outcomes = [getOutcome(run.world,run.first.action,lang(),'none'), getOutcome(run.world,run.final.action,lang(),run.clue)];
  const rows = [
    [tr('Your reply','你的回应'), decisions.map(x=>choiceName('actions',x.action))],
    [tr('Your forecast','你的预测'), decisions.map(x=>choiceName('predictions',x.prediction))],
    [tr('Confidence','把握'), decisions.map(x=>x.confidence+'%')],
    [tr('Scripted next move','剧本中对方的下一步'), outcomes.map(x=>choiceName('predictions',x.signal))],
    [tr('Prediction matched?','与剧本相符？'), decisions.map((x,i)=>assessPrediction(x.prediction,outcomes[i]) ? tr('Yes','相符') : tr('No','不符'))],
  ];
  if (decisions.some(x=>x.note)) rows.push([tr('Your own words','你写下的预测'), decisions.map(x=>x.note || '—')]);
  return `<details class="credit-comparison" open><summary>${tr('The two forecasts','两次预测对照')}</summary><table class="credit-compare"><thead><tr><td></td><th scope="col">${tr('Before checking','求证前')}</th><th scope="col">${tr('After checking','求证后')}</th></tr></thead>
    <tbody>${rows.map(([label,cells])=>`<tr><th scope="row">${escape(label)}</th>${cells.map(c=>`<td>${escape(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>
    ${run.first.action !== run.final.action ? `<p>${tr('You changed replies. The first column follows the reply you originally planned; the second follows the one you sent.','你换了回应。第一列按原计划的回复推演，第二列按实际发出的回复推演。')}</p>` : ''}</details>`;
}
function results() {
  const debrief = getDebrief(run.world,lang());
  const altAction = otherAction(run.final.action);
  const caption = findOption(scenario.actions,altAction).label;
  const advisor = findOption(scenario.advisors,run.advisor);
  const origin = sharedReplay
    ? tr('Shared replay. The choices belong to the person who sent this link. The exchange follows the case script.','这是分享回放。选项来自发送链接的人，对话按这一版情境的剧本展开。')
    : tr('One possible exchange, from the case script.','以下是这一情境里预设的一条对话路径。');
  return heading(tr('Morgan’s next turn','Morgan 的下一步'),origin) +
    turn(run.final.action,run.clue) + `<div class="credit-debrief"><strong>${tr('What Morgan wanted this time','这一次，Morgan 想要什么')}</strong><p>${escape(debrief.preference)}</p><p>${escape(debrief.unknown)}</p></div>
    ${button(alternate ? tr('Hide alternative reply','收起另一条回应') : tr('Try the other reply','对照另一种回应'),'alternative')}
    ${alternate ? `<section class="credit-alternate"><h3>${escape(caption)}</h3><p>${tr('Same collaborators, same information. Only Avery’s reply changes.','搭档和已知信息相同，只替换 Avery 的回应。')}</p>${turn(altAction,run.clue)}</section>` : ''}
    ${resultSummary()}
    <details class="credit-receipt"><summary>${tr('Evidence and advisor reply for this path','本轮查看的线索与顾问说法')}</summary>
      ${evidenceCard()}<div class="credit-turn"><b>${tr('Advisor','顾问')} · ${escape(advisor.label)}</b><p>${escape(advisor.reply)}</p></div><p>${advisorScope()}</p></details>
    <section data-model-forecast></section>
    <div class="credit-foot-actions">${button(tr('Play another version','体验另一种情境'),'restart',true)}${button(tr('Share this path','分享这条路径'),'share')}${button(tr('Download run','下载本轮记录'),'download')}</div>
    <p class="credit-privacy">${tr('Shared links include your choices. Written notes stay on this device.','分享链接包含选项。你写下的笔记只保存在本机。')}</p>
    <div class="credit-share-output" role="status"></div>`;
}
function renderPanel() {
  const current = phase();
  $('.credit-main').dataset.phase = current;
  renderSteps();
  if (current === 'first') panel.innerHTML = heading(tr('Before you reply','回复之前')) + decisionFields(false);
  if (current === 'clue') panel.innerHTML = clueSelection();
  if (current === 'revise') panel.innerHTML = revision();
  if (current === 'result') {
    panel.innerHTML = results();
    renderRecordedForecast(panel.querySelector('[data-model-forecast]'),{world:run.world,first:semantic(run.first),clue:run.clue,final:semantic(run.final)});
    if (sharedUrl) showShare();
  }
}
function render() {
  scenario = getCreditCase(lang());
  document.title = tr('After the Talk · Proposal & Advice Lab · Jun Lu','展示之后 · 提案与顾问实验 · Jun Lu');
  $('#case-title').textContent = tr('After the Talk','展示之后');
  $('#case-intro').textContent = tr('Your collaborator was left out of the credits. What will they do when you reply?','搭档在展示中被漏了署名。你这样回复，对方接下来会怎么做？');
  document.querySelector('meta[name="description"]').content = $('#case-intro').textContent;
  const perspectiveOpen = $('.credit-perspectives')?.open ?? matchMedia('(min-width:801px)').matches;
  renderContext();
  if (perspectiveOpen) $('.credit-perspectives').open = true;
  renderPanel();
  renderMode();
}
function nextStage() {
  noteOpen = false;
  renderPanel();
  $('#phase-title').focus({preventScroll:true});
  if (matchMedia('(max-width:800px)').matches) $('.credit-workbench').scrollIntoView({block:'start'});
}
function showShare() {
  const area = $('.credit-share-output');
  if (!area) return;
  const url = new URL(sharedUrl);
  url.searchParams.set('lang',lang());
  if (copied) {
    area.textContent = tr('Link copied.','已复制链接。');
  } else {
    area.innerHTML = `<label>${tr('Copy this link','复制此链接')}<input type="url" readonly></label>`;
    area.querySelector('input').value = url.href;
  }
}
function selectField(key, value) {
  draft[key] = value;
  for (const option of panel.querySelectorAll('button[data-'+key+']')) {
    option.setAttribute('aria-pressed',option.dataset[key] === value);
  }
  panel.querySelector('[data-command="commit"]').disabled = !draft.action || !draft.prediction;
  remember();
}
panel.addEventListener('toggle', event => {
  if (event.target.matches('.credit-advisor')) advisorOpen = event.target.open;
  if (event.target.matches('.credit-note')) noteOpen = event.target.open;
}, true);
panel.addEventListener('input', event => {
  if (event.target.id === 'credit-note') draft.note = event.target.value;
  else if (event.target.id === 'credit-confidence') {
    draft.confidence = Number(event.target.value);
    panel.querySelector('output').textContent = draft.confidence+'%';
  } else return;
  remember();
});
panel.addEventListener('click', async event => {
  const target = event.target.closest('button');
  if (!target || !panel.contains(target)) return;
  if (target.dataset.action || target.dataset.prediction) {
    if (phase() !== 'first' && phase() !== 'revise') return;
    if (target.dataset.action) selectField('action',target.dataset.action);
    else selectField('prediction',target.dataset.prediction);
    return;
  }
  if (target.dataset.clue && phase() === 'clue') {
    run.clue = target.dataset.clue;
    draft = {...run.first};
    remember(); nextStage(); return;
  }
  if (target.dataset.advisor && phase() === 'revise') {
    run.advisor = target.dataset.advisor; advisorOpen = true;
    remember(); renderPanel();
    panel.querySelector('[data-advisor="'+run.advisor+'"]').focus({preventScroll:true});
    return;
  }
  const command = target.dataset.command;
  if (command === 'commit' && draft.action && draft.prediction) {
    if (phase() === 'first') run.first = {...draft};
    else if (phase() === 'revise') run.final = {...draft};
    else return;
    remember(); nextStage();
  } else if (phase() === 'result') {
    if (command === 'alternative') {
      alternate = !alternate; renderPanel();
      panel.querySelector('[data-command="alternative"]').focus({preventScroll:true});
    } else if (command === 'restart') {
      run = fresh(worlds.find(world=>world !== run.world));
      sharedReplay = false;
      draft = blankDecision(); alternate = false; sharedUrl = ''; copied = false; advisorOpen = true;
      const url = new URL(location.href); url.hash = ''; history.replaceState(null,'',url); updateHeader(linkedResident());
      remember(); nextStage();
    } else if (command === 'share') {
      const resultFor = run;
      const result = await shareRun(run);
      if (resultFor !== run) return;
      sharedUrl = result.url; copied = result.copied; showShare();
    } else if (command === 'download') {
      const one = getOutcome(run.world, run.first.action, lang(), 'none');
      const two = getOutcome(run.world, run.final.action, lang(), run.clue);
      const report = {...run,language:lang(),source:'authored-case',choiceOrigin:sharedReplay ? 'shared-replay' : 'local-visitor',information:getClue(run.world,run.clue,lang()),selectedAdvisorExample:findOption(scenario.advisors,run.advisor),scripted:{first:one,final:two,alternative:getOutcome(run.world,otherAction(run.final.action),lang(),run.clue)},predictionMatched:{first:assessPrediction(run.first.prediction,one),final:assessPrediction(run.final.prediction,two)}};
      try { report.modelForecasts = await getRecordedComparisons({world:run.world,first:semantic(run.first),clue:run.clue,final:semantic(run.final)}); }
      catch { report.modelForecasts = null; }
      downloadRun(report);
    }
  }
});
window.addEventListener('hashchange', () => {
  const shared = restore(readSharedRun());
  const previous = shared ? null : loadDraft();
  run = shared || restore(previous) || fresh(randomWorld());
  sharedReplay = Boolean(shared);
  draft = (!shared && validDecision(previous?.draft,false)) || {...(run.final || run.first || blankDecision())};
  alternate = false; noteOpen = Boolean(draft.note); advisorOpen = true;
  copied = false; sharedUrl = ''; updateHeader(linkedResident()); render();
});
onLanguageChange(render);
render();
