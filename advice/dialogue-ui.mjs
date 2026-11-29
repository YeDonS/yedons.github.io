import {lang,tr,onLanguageChange} from '../lab-ui/language.mjs';
import {getCreditCase,getClue,getDebrief} from './credit-model.mjs';
import {readDialogueReplay,loadDialogueExample,shareDialogue,downloadDialogue,validateDialogue} from './dialogue-store.mjs';

const branches = ['original','edited'];
const draftKey = 'junlu.credit.dialogue.inputs.v1';
const resultKey = 'junlu.credit.dialogue.last-run.v1';
const starters = {
  en:['I left your name out. I’m sorry. I’ll correct the group now.','I left your name out. I’m sorry. How would you like me to put this right?'],
  zh:['展示时我漏提了你，对不起。我现在就去群里更正。','展示时我漏提了你，对不起。你希望我怎么补救？'],
};
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const branchLabel = key => key === 'original' ? tr('Original reply','原回复') : tr('Edited reply','改写回复');
const actionLabels = {
  acknowledge:['Acknowledges','接受或确认'], 'request-public':['Asks for public credit','请公开补署名'],
  'request-floor':['Asks to speak personally','希望自己说明'], clarify:['Asks for clarification','请求澄清'], other:['Other response','其他回应'],
};
const roundLabel = round => tr('Round '+round,'第 '+round+' 轮');
const languageName = code => code === 'zh' ? tr('Chinese','中文') : tr('English','英文');
const tidyContext = value => ({world:value?.world === 'w2' ? 'w2' : 'w1',clue:['profile','history','ask'].includes(value?.clue) ? value.clue : 'none'});
const sameContext = (a,b) => a.world === b.world && a.clue === b.clue;

function readDraft() {
  try {
    const saved=JSON.parse(sessionStorage.getItem(draftKey));
    if (saved && branches.every(branch => typeof saved[branch] === 'string' && saved[branch].length <= 500) &&
      [2,3].includes(saved.rounds) && ['en','zh'].includes(saved.language)) return saved;
  } catch { /* Storage is optional. */ }
  return null;
}
function startDraft(language) {
  return {original:starters[language][0],edited:starters[language][1],rounds:3,language};
}
function readLocalResult() {
  try { return validateDialogue(JSON.parse(sessionStorage.getItem(resultKey))); } catch { return null; }
}

export function mountDialogueLab(host,{getContext}) {
  const $ = selector => host.querySelector(selector);
  let owner = tidyContext(getContext()), context = owner;
  const incoming = readDialogueReplay();
  let draft = readDraft() || startDraft(lang());
  if (draft.context && draft.owner && sameContext(owner,draft.owner)) context=tidyContext(draft.context);
  let result = incoming || readLocalResult(), source = incoming ? 'shared' : result ? 'saved' : null;
  let current = null, partial = null, status = null;
  let modelReady = false, detailsOpen = false;
  let lastLanguage = draft.language;
  const save = () => { try {sessionStorage.setItem(draftKey,JSON.stringify({...draft,context,owner}));} catch { /* Draft stays in memory. */ } };

  function contextMarkup() {
    const scene = getCreditCase(lang());
    const prior = tr('Both remember correcting a poster credit last month. Today Avery presented Morgan’s prototype and tests without naming Morgan.',
      '上个月海报的署名出了错，两人一起改过。今天 Avery 展示了 Morgan 设计和测试的原型，却漏提了 Morgan。');
    const avery = context.clue === 'none' ? scene.knowledge.avery : getClue(context.world,context.clue,lang()).text;
    return `<section class="dl-context" aria-labelledby="dl-message-title"><div><h2 id="dl-message-title">Morgan <span>· ${tr('Private message to Avery','发给 Avery 的私信')}</span></h2><blockquote>${escape(scene.privateMessage)}</blockquote></div>
      <details id="dl-context-details"${detailsOpen ? ' open' : ''}><summary>${tr('Shared history & separate perspectives','共同经历与各自视角')}</summary>
      <dl><dt>${tr('Both remember','共同经历')}</dt><dd>${escape(prior)}</dd><dt>Avery</dt><dd>${escape(avery)}</dd><dt>Morgan</dt><dd>${tr('Remembers checking the poster wording and usually handles disagreements privately. Morgan’s preference today is fixed across both paths.',
        '记得上次自己先看过海报的更正措辞，平时也习惯私下处理分歧。这次想怎样补救，在两边都设为同一种意愿。')}</dd></dl></details></section>`;
  }
  function editorCard(branch) {
    const id='dl-'+branch;
    return `<div class="dl-edit-card dl-${branch}"><label for="${id}"><i aria-hidden="true"></i>${branchLabel(branch)}</label>
      <textarea id="${id}" data-opening="${branch}" rows="3" maxlength="500" spellcheck="true"></textarea></div>`;
  }
  function deviceInfo() {
    if (!navigator.gpu && typeof WebAssembly==='undefined') {
      return tr('Live generation needs a browser with WebGPU or WebAssembly. The recorded example opens here.','实时推演需要支持 WebGPU 或 WebAssembly 的浏览器。你也可以在这里打开录制示例。');
    }
    return modelReady ? tr('Qwen runs on this device.','Qwen 在这台设备上运行。') :
      tr('Qwen runs on your device. The first download is about 1.7 GB on GPU or 2.0 GB on CPU. A CPU run can take several minutes.','Qwen 在本机运行，首次下载约 1.7 GB（GPU）或 2.0 GB（CPU）。用 CPU 推演可能需要几分钟。');
  }
  function renderFrame() {
    host.classList.add('dl-lab');
    host.innerHTML = contextMarkup()+`<section class="dl-editor" aria-labelledby="dl-write-title">
      <div class="dl-editor-head"><h2 id="dl-write-title">${tr('Your message as Avery','以 Avery 的身份写私信')}</h2>
      <button type="button" class="dl-text" data-do="copy">${tr('Copy original into edit','复制到改写栏')}</button></div>
      <div class="dl-inputs">${branches.map(editorCard).join('')}</div>
      <div class="dl-controls"><fieldset class="dl-rounds"><legend>${tr('Morgan’s replies','Morgan 回应次数')}</legend>
      ${[2,3].map(n=>`<button type="button" data-rounds="${n}" aria-pressed="${draft.rounds===n}">${n}</button>`).join('')}</fieldset>
      <div class="dl-run-actions"><button type="button" class="dl-primary" data-do="run"></button>
      <button type="button" class="dl-secondary" data-do="cancel" hidden>${tr('Cancel','取消')}</button>
      <button type="button" class="dl-text" data-do="example">${tr('View recorded example','看一组录制示例')}</button></div></div>
      <p class="dl-device">${deviceInfo()}</p>
      <div class="dl-progress" hidden><progress></progress><span></span></div><p class="dl-status" role="status" aria-live="polite"></p></section>
      <div class="dl-output"></div>`;
    for (const branch of branches) $('[data-opening="'+branch+'"]').value=draft[branch];
    $('#dl-context-details').addEventListener('toggle',e=>{ if(e.target.isConnected) detailsOpen=e.target.open; });
    controls(); showStatus(); renderOutput();
  }
  function controls() {
    for (const input of host.querySelectorAll('[data-opening]')) input.readOnly=!!current;
    for (const button of host.querySelectorAll('[data-rounds]')) {
      button.disabled=!!current; button.setAttribute('aria-pressed',String(draft.rounds===Number(button.dataset.rounds)));
    }
    $('[data-do="copy"]').disabled=!!current || !draft.original.trim();
    $('[data-do="example"]').disabled=!!current;
    $('[data-do="cancel"]').hidden=!current;
    const run=$('[data-do="run"]');
    run.disabled=!!current || !draft.original.trim() || !draft.edited.trim() || (!navigator.gpu && typeof WebAssembly==='undefined');
    run.textContent=current?.kind==='run' ? tr('Simulating…','正在推演…') : modelReady ? tr('Run both replies','实时推演两条回复') : tr('Load model & run both','加载模型并推演');
  }
  function statusText() {
    if (!status) return '';
    if (status.kind==='error') return tr('The model could not finish. Your replies are saved in this tab.','模型未能完成推演。你的回复仍保存在当前标签页。');
    if (status.kind==='exampleError') return tr('The example could not be loaded. Try again.','示例暂时无法载入，可以重试。');
    if (status.kind==='badLink') return tr('This link could not restore a conversation. You can start a new comparison here.','这条链接无法还原对话。你可以在这里开始新的对照。');
    if (status.kind==='copy') return tr('Original copied. Edit a sentence in the second field.','已复制，在第二个输入框里改一句即可。');
    if (status.kind==='cancelled') return tr('Simulation cancelled. Your replies are still here.','已取消推演，你写的两句回复仍在。');
    if (status.kind==='complete') return tr('Both conversations are ready.','两条对话已生成。');
    if (status.kind==='example') return tr('Loading the recorded example…','正在读取示例…');
    return '';
  }
  function showStatus() {
    const area=$('.dl-status'); area.replaceChildren();
    const text=statusText(); if (text) area.append(text);
    if (status?.kind==='error' && status.detail) {
      const details=document.createElement('details'), summary=document.createElement('summary'), msg=document.createElement('p');
      summary.textContent=tr('Technical detail','运行详情'); msg.textContent=status.detail; details.append(summary,msg); area.append(details);
    }
    if (status?.cpuRetry) {
      const retry=document.createElement('button'); retry.type='button'; retry.className='dl-secondary';
      retry.dataset.do='cpu'; retry.textContent=tr('Try on CPU','改用 CPU 重试'); area.append(retry);
    }
    if (status?.kind==='complete') {
      const view=document.createElement('button');view.type='button';view.className='dl-text';
      view.dataset.do='view';view.textContent=tr('See where they differ','查看分歧');area.append(' ',view);
    }
    const progress=$('.dl-progress');
    progress.hidden=current?.kind!=='run';
    if (progress.hidden) return;
    const label=progress.querySelector('span'), meter=progress.querySelector('progress'), step=current.progress;
    meter.removeAttribute('value'); meter.max=1;
    if (step?.speaker) {
      meter.max=step.total; meter.value=step.completed;
      label.textContent=[roundLabel(step.round),branchLabel(step.branch),step.speaker].join(' · ');
    } else {
      const cpu = step?.backend==='cpu';
      const preparing = cpu ? tr('Preparing the CPU model','正在准备 CPU 模型') : tr('Preparing the on-device model','正在准备本地模型');
      const measured = Number.isFinite(step?.progress) && step.progress>=0 && step.progress<=1;
      if (measured) meter.value=step.progress;
      label.textContent=preparing+(measured ? ' · '+Math.round(step.progress*100)+'%' : '…');
    }
    meter.setAttribute('aria-label',label.textContent);
  }
  function outputCell(turn,speaker,key,language) {
    const entry=turn?.[speaker];
    if (!entry) return `<div class="dl-cell dl-${key} dl-wait">${tr('Waiting…','等待回应…')}</div>`;
    const tag=speaker==='morgan' ? tr(...(actionLabels[entry.action]||actionLabels.other)) : '';
    const echo=entry.echoed ? tr('Repeats the other person’s words','复述了对方的原话') : '';
    return `<div class="dl-cell dl-${key}"><p lang="${escape(language)}">${escape(entry.line)}</p>${echo ? `<small class="dl-method">${echo}</small>` : ''}${tag ? `<span class="dl-action-tag">${escape(tag)}</span>` : ''}</div>`;
  }
  function transcriptRow(data,n) {
    const turns=branches.map(b=>data[b].turns[n-1]);
    const firstWords=data.firstWordingChange===n, firstAction=data.firstActionChange===n;
    const difference=data.differences?.find(item=>item.round===n);
    const unchangedAction=difference?.wordingChanged && !difference.actionChanged;
    return `<section class="dl-turn${firstAction || firstWords ? ' dl-changed' : ''}" aria-labelledby="dl-turn-${n}"><header><h4 tabindex="-1" id="dl-turn-${n}">${roundLabel(n)} · Morgan</h4>
      ${firstWords ? `<span>${tr('First wording change','措辞首次不同')}</span>` : ''}${firstAction ? `<span>${tr('First action change','回应类型首次不同')}</span>` : ''}${unchangedAction ? `<span>${tr('Same response type','回应类型相同')}</span>` : ''}</header>
      <div class="dl-pair">${branches.map((b,i)=>outputCell(turns[i],'morgan',b,data.language)).join('')}</div>
      ${turns.some(t=>t?.avery) ? `<h5 tabindex="-1" id="dl-avery-${n}">Avery · ${tr('follow-up','跟进回复')}${data.firstGeneratedDifference?.speaker==='Avery' && data.firstGeneratedDifference.round===n ? `<span> · ${tr('Conversation first diverges here','两条对话从这里分开')}</span>` : ''}</h5><div class="dl-pair dl-follow">${branches.map((b,i)=>outputCell(turns[i],'avery',b,data.language)).join('')}</div>` : ''}</section>`;
  }
  function jumpSummary(heading,round,speaker='') {
    return `<div><span>${heading}</span>${round ? `<button type="button" class="dl-jump" data-jump="${round}" data-speaker="${speaker}">${roundLabel(round)}${speaker ? ' · '+speaker : ''}</button>` : `<strong>${tr('No change','各轮相同')}</strong>`}</div>`;
  }
  function conditions(data) {
    const clue=getClue(data.world,data.clue,lang());
    return `<details class="dl-conditions"><summary>${tr('Conditions used in both conversations','本次两条对话的共同条件')}</summary>
      <dl><dt>Avery</dt><dd>${escape(clue.text)}</dd><dt>Morgan</dt><dd>${escape(getDebrief(data.world,lang()).preference)}</dd>
      <dt>${tr('Model','模型')}</dt><dd>${tr('Both paths use the same model, round-by-round seeds and private-message setting.','两条路径使用同一模型、每轮相同的随机种子，两人全程私信。')}</dd></dl></details>`;
  }
  function isStale() {
    return !!result && ['live','saved'].includes(source) && (branches.some(b=>draft[b].trim()!==result[b].opening) || result.rounds!==draft.rounds || !sameContext(context,result));
  }
  function renderOutput() {
    const output=$('.dl-output'), data=partial || result;
    if (!data) {output.replaceChildren();return;}
    const complete=!partial;
    const titles={example:tr('Recorded model example','录制的模型示例'),shared:tr('Shared model conversation','分享的模型对话'),saved:tr('Last run in this tab','本标签页上次的推演')};
    const title=(complete && titles[source]) || tr('Conversation comparison','两条对话逐轮对照');
    const model=typeof data.model==='string' ? data.model : data.model?.name;
    const turnsShown=complete ? data.rounds : Math.max(...branches.map(b=>data[b].turns.length));
    output.innerHTML=`<div class="dl-results-heading"><h2 tabindex="-1">${title}</h2><small>${tr('Model simulation','模型模拟')} · ${languageName(data.language)}${model ? ' · '+escape(model) : ''}</small></div>
      <p class="dl-stale"${isStale() && complete ? '' : ' hidden'}>${tr('Your draft has changed. These are the replies from the last run.','草稿已修改，以下对话对应上次运行时的开场。')}</p>
      ${complete ? `<div class="dl-summary">${jumpSummary(tr('First generated line to differ','最早不同的模型台词'),data.firstGeneratedDifference?.round,data.firstGeneratedDifference?.speaker)}${jumpSummary(tr('Morgan’s wording first differs','Morgan 的措辞最早不同'),data.firstWordingChange)}${jumpSummary(tr('First change in Morgan’s action label','Morgan 的行动标签最早不同'),data.firstActionChange)}</div>${conditions(data)}` : ''}
      <div class="dl-pair dl-branch-titles">${branches.map(b=>`<strong class="dl-${b}"><i aria-hidden="true"></i>${branchLabel(b)}</strong>`).join('')}</div>
      <div class="dl-opening"><h4>Avery · ${tr('Opening message','开场私信')}</h4><div class="dl-pair">${branches.map(b=>`<div class="dl-cell dl-${b}"><p lang="${data.language}">${escape(data[b].opening)}</p></div>`).join('')}</div></div>
      ${Array.from({length:turnsShown},(_,i)=>transcriptRow(data,i+1)).join('')}
      ${complete ? `<p class="dl-method">${tr('Wording compares the generated lines. The model labels Morgan’s main action in each reply.','措辞按两栏原话比较。每条回复的主要行动由模型归类。')}</p>
      <div class="dl-tools">${source==='example' || source==='shared' ? `<button type="button" class="dl-secondary" data-do="use-example">${tr('Edit these openings','用这组开场改写')}</button>` : `<button type="button" class="dl-secondary" data-do="edit">${tr('Revise a reply','再改一句')}</button>`}
      <button type="button" class="dl-secondary" data-do="share">${tr('Share conversation text','分享对话全文')}</button><button type="button" class="dl-text" data-do="download">${tr('Download this run','下载本轮记录')}</button></div><div class="dl-share-result" role="status"></div>` : ''}`;
  }
  function cancel(announce=true) {
    if (!current) return;
    const work=current;
    current=null; work.controller.abort();
    partial=null;
    status=announce ? {kind:'cancelled'} : null;
    controls(); renderOutput(); showStatus();
  }
  function refresh() {
    const next=tidyContext(getContext());
    if (!sameContext(next,owner)) {
      cancel(false); owner=next; context=next; renderFrame();
    }
  }
  async function generate(backend) {
    if (current || !draft.original.trim() || !draft.edited.trim()) return;
    const input = {...context,channel:'private',language:lang(),rounds:draft.rounds,original:draft.original.trim(),edited:draft.edited.trim()};
    const work = {kind:'run',controller:new AbortController(),progress:{stage:'load',backend}};
    current=work; status=null;
    partial={...input,original:{opening:input.original,turns:[]},edited:{opening:input.edited,turns:[]}};
    controls(); showStatus(); renderOutput();
    try {
      const {runLiveDialogue}=await import('./dialogue-run.mjs');
      const output=await runLiveDialogue(input,{
        signal:work.controller.signal, backend,
        onProgress:update=>{if(current===work){work.progress=update;showStatus();}},
        onTurn:event=>{
          if (current!==work || !branches.includes(event.branch)) return;
          const turns=partial[event.branch].turns;
          turns[event.round-1] ??= {round:event.round,morgan:null,avery:null};
          turns[event.round-1][event.speaker==='Morgan' ? 'morgan' : 'avery']={line:event.line,action:event.action,echoed:event.echoed};
          renderOutput();
        },
      });
      if (current!==work) return;
      result=output; source='live'; modelReady=true; status={kind:'complete'};
      save();
      try {sessionStorage.setItem(resultKey,JSON.stringify(result));} catch { /* Download is also available. */ }
    } catch(error) {
      if (current!==work) return;
      status=error?.name==='AbortError' ? {kind:'cancelled'} :
        {kind:'error',detail:error?.message || '',cpuRetry:error?.code==='GPU_ENGINE' && backend!=='cpu'};
    } finally {
      if (current===work) {
        current=null; partial=null; renderFrame();
      }
    }
  }
  async function loadExample() {
    if (current) return;
    const work={kind:'example',controller:new AbortController()};
    current=work; status={kind:'example'}; controls();showStatus();
    try {
      const archived=await loadDialogueExample(lang());
      if (current!==work) return;
      result=archived; source='example'; status=null;
      renderOutput();
      $('.dl-results-heading h2').focus({preventScroll:true});
      $('.dl-output').scrollIntoView({block:'start'});
    } catch {
      if (current===work) status={kind:'exampleError'};
    } finally {
      if (current===work) {current=null;controls();showStatus();}
    }
  }
  function updateLanguage() {
    if (!current && !result && draft.original===starters[lastLanguage][0] && draft.edited===starters[lastLanguage][1]) {
      [draft.original,draft.edited]=starters[lang()];
    }
    lastLanguage=lang(); draft.language=lang(); renderFrame();
  }
  host.addEventListener('input',event=>{
    const branch=event.target.dataset.opening;
    if (!branches.includes(branch) || current) return;
    draft[branch]=event.target.value; draft.language=lang(); save(); controls();
    const stale=$('.dl-stale');if(stale)stale.hidden=!isStale();
    if(status?.kind==='copy' || status?.kind==='complete'){status=null;showStatus();}
  });
  host.addEventListener('click',async event=>{
    const button=event.target.closest('button'); if(!button || !host.contains(button) || button.disabled) return;
    const action=button.dataset.do;
    if (action==='cancel') {cancel();return;}
    if (current) return;
    if (button.dataset.rounds) {
      draft.rounds=Number(button.dataset.rounds);save();controls();
      const stale=$('.dl-stale'); if(stale)stale.hidden=!isStale();
    } else if (action==='copy') {
      draft.edited=draft.original; const edit=$('[data-opening="edited"]'); edit.value=draft.edited;edit.focus(); edit.setSelectionRange(edit.value.length,edit.value.length);
      status={kind:'copy'};save();controls();showStatus();
      const stale=$('.dl-stale'); if(stale)stale.hidden=!isStale();
    } else if (action==='run' || action==='cpu') {
      await generate(action==='cpu' ? 'cpu' : undefined);
    } else if (action==='example') {
      await loadExample();
    } else if (action==='view') {
      $('.dl-results-heading h2')?.focus();
    } else if (action==='edit') {
      $('[data-opening="edited"]').focus();
    } else if (button.dataset.jump) {
      const target=$((button.dataset.speaker==='Avery' ? '#dl-avery-' : '#dl-turn-')+Number(button.dataset.jump)); target?.focus({preventScroll:true}); target?.scrollIntoView({block:'start'});
    } else if (action==='use-example' && result) {
      context=tidyContext(result);
      draft={original:result.original.opening,edited:result.edited.opening,rounds:result.rounds,language:lang()};
      save();renderFrame();
      $('[data-opening="edited"]').focus();
    } else if (action==='download' && result) {
      downloadDialogue(result,source==='saved' ? 'live' : source);
    } else if (action==='share' && result) {
      const sharedResult=result;
      try {
        const link=await shareDialogue(sharedResult);
        if (result!==sharedResult || current) return;
        const area=$('.dl-share-result');
        area.replaceChildren();
        if (link.copied) area.textContent=tr('Conversation link copied.','已复制对话链接。');
        else {
          const label=document.createElement('label');label.textContent=tr('Copy this conversation link','复制本轮对话链接');
          const input=document.createElement('input');input.type='url';input.value=link.url;input.readOnly=true;
          label.append(input);area.append(label);input.focus();input.select();
        }
      } catch {
        if (result===sharedResult && !current) $('.dl-share-result').textContent=tr('Could not create a link. You can download this conversation.','暂时无法生成链接，可下载本轮对话。');
      }
    }
  });
  window.addEventListener('hashchange',()=>{
    if (!location.hash.startsWith('#dialogue=')) return;
    cancel(false);
    const shared=readDialogueReplay();
    if (shared) {
      result=shared; source='shared'; status=null;
    } else {result=null;source=null;status={kind:'badLink'};}
    renderFrame();
    if (shared && !host.hidden) $('.dl-output').scrollIntoView({block:'start'});
  });
  if (!incoming && location.hash.startsWith('#dialogue=')) status={kind:'badLink'};
  updateLanguage();
  if (incoming) queueMicrotask(()=>{if (!host.hidden) $('.dl-output').scrollIntoView({block:'start'});});
  onLanguageChange(updateLanguage);
  return {refresh,deactivate:()=>cancel(false)};
}
