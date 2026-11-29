import {lang,tr,onLanguageChange} from '../lab-ui/language.mjs';
import {gsap, mountEvidence, unmountEvidence} from '../lab-ui/study-motion.mjs';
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

function leaveExampleLink() {
  const url=new URL(location.href);
  if (!url.searchParams.has('example')) return;
  url.searchParams.delete('example');
  history.replaceState(history.state,'',url);
}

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
  let navigatedRound=0, navigationRun=null;
  let watchRound=1, watchTimer=null, watchMotion=null, watchEvidence=null;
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
    const model='<a href="https://huggingface.co/Qwen/Qwen2.5-3B-Instruct" target="_blank" rel="noopener noreferrer">Qwen2.5-3B-Instruct</a>';
    if (!navigator.gpu && typeof WebAssembly==='undefined') {
      return tr('This browser can play the recorded '+model+' comparison. Live generation needs WebGPU or WebAssembly.',
        '此浏览器可以查看 '+model+' 的录制对照。实时推演需要 WebGPU 或 WebAssembly。');
    }
    return modelReady ? tr(model+' is ready on this device.',model+' 已在这台设备上就绪。') :
      tr('Live replies use '+model+' on your device. On your first live run, this browser retrieves about 1.7 GB on GPU or 2.0 GB on CPU from Hugging Face and can reuse the files later. A CPU run can take several minutes.',
        '实时推演在你的设备上运行 '+model+'。首次点「在本机推演」后，这个浏览器从 Hugging Face 获取约 1.7 GB（GPU）或 2.0 GB（CPU）的模型文件，之后可复用缓存。CPU 推演可能需要几分钟。');
  }
  function renderFrame() {
    clearWatch();
    host.classList.add('dl-lab');
    host.innerHTML = contextMarkup()+`<section class="dl-editor" aria-labelledby="dl-write-title">
      <div class="dl-editor-head"><h2 id="dl-write-title">${tr('Your message as Avery','以 Avery 的身份写私信')}</h2>
      <button type="button" class="dl-text" data-do="copy">${tr('Copy original into edit','复制到改写栏')}</button></div>
      <div class="dl-inputs">${branches.map(editorCard).join('')}</div>
      <div class="dl-controls"><fieldset class="dl-rounds"><legend>${tr('Morgan’s replies','Morgan 回应次数')}</legend>
      ${[2,3].map(n=>`<button type="button" data-rounds="${n}" aria-pressed="${draft.rounds===n}">${n}</button>`).join('')}</fieldset>
      <div class="dl-run-actions"><button type="button" class="dl-secondary" data-do="example"></button>
      <button type="button" class="dl-primary" data-do="run"></button>
      <button type="button" class="dl-secondary" data-do="cancel" hidden>${tr('Cancel','取消')}</button>
      </div></div>
      <p class="dl-device">${deviceInfo()}</p>
      <div class="dl-progress" hidden><progress></progress><span></span><small class="dl-sr" role="status"></small></div><p class="dl-status" role="status" aria-live="polite"></p></section>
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
    const example=$('[data-do="example"]');
    example.disabled=current?.kind==='example';
    example.textContent=current?.kind==='run' ? tr('Stop & open example','停止并看示例') :
      tr('Play example · no model download','看录制示例 · 免下载模型');
    $('[data-do="cancel"]').hidden=!current;
    const run=$('[data-do="run"]');
    run.disabled=!!current || !draft.original.trim() || !draft.edited.trim() || (!navigator.gpu && typeof WebAssembly==='undefined');
    run.textContent=current?.kind==='run' ? tr('Running on this device…','正在本机运行…') :
      modelReady ? tr('Run both replies','实时推演两条回复') : tr('Run my replies on this device','在本机推演我的回复');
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
    const announcement=progress.querySelector('[role="status"]');
    meter.removeAttribute('value'); meter.max=1;
    let phaseText;
    if (step?.speaker) {
      meter.max=step.total; meter.value=step.completed;
      phaseText=[roundLabel(step.round),branchLabel(step.branch),step.speaker].join(' · ');
      label.textContent=phaseText;
    } else {
      const processor=step?.backend==='cpu' ? 'CPU' : 'GPU';
      const phases={
        check:tr('Checking this device','正在检测设备'),
        runtime:tr('Starting the '+processor+' runtime','正在启动 '+processor+' 运行组件'),
        weights:tr('Retrieving model files','正在读取模型文件'),
        device:tr('Loading model into '+processor+' memory','正在将模型载入 '+processor+' 内存'),
        compile:tr('Preparing GPU computation','正在准备 GPU 计算'),
        ready:tr('Model ready','模型已就绪'),
      };
      phaseText=phases[step?.phase] || phases.check;
      const details=[phaseText];
      if (step?.phase==='weights' && !step.loadedBytes) {
        details.push(tr('Waiting for the first file','等待首个文件就绪'));
      }
      if (step?.loadedBytes>0) {
        details.push(Math.round(step.loadedBytes/1e6)+' / '+Math.round(step.totalBytes/1e6)+' MB');
        if (step.totalFiles) details.push(tr(step.files+' of '+step.totalFiles+' files',step.files+' / '+step.totalFiles+' 个文件'));
      }
      if (Number.isFinite(step?.progress) && step.progress>0 && step.progress<=1) {
        meter.value=step.progress;
        details.push(step.progress<.01 ? '<1%' : Math.floor(step.progress*100)+'%');
      }
      if (current.waiting) details.push(tr('Still waiting for a progress update','仍在等待新的进度'));
      label.textContent=details.join(' · ');
    }
    meter.setAttribute('aria-label',label.textContent);
    if (announcement.textContent!==phaseText) announcement.textContent=phaseText;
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
    const difference=data.differences?.find(item=>item.round===n);
    return `<section class="dl-turn${difference?.actionChanged ? ' dl-changed' : ''}${navigatedRound===n ? ' dl-target' : ''}" aria-labelledby="dl-turn-${n}"><header><h4 tabindex="-1" id="dl-turn-${n}">${roundLabel(n)} · Morgan</h4>
      ${difference ? `<span>${changeLabel(difference)}</span>` : ''}</header>
      <div class="dl-pair">${branches.map((b,i)=>outputCell(turns[i],'morgan',b,data.language)).join('')}</div>
      ${turns.some(t=>t?.avery) ? `<h5 tabindex="-1" id="dl-avery-${n}">Avery · ${tr('follow-up','跟进回复')}${data.firstGeneratedDifference?.speaker==='Avery' && data.firstGeneratedDifference.round===n ? `<span> · ${tr('Conversation first diverges here','两条对话从这里分开')}</span>` : ''}</h5><div class="dl-pair dl-follow">${branches.map((b,i)=>outputCell(turns[i],'avery',b,data.language)).join('')}</div>` : ''}</section>`;
  }
  function changeLabel(row) {
    if (row.actionChanged) return row.wordingChanged ? tr('Different response types','回应类型不同') : tr('Same words, different labels','措辞相同，标签不同');
    return row.wordingChanged ? tr('New wording, same type','措辞不同，类型相同') : tr('Same words and type','措辞和类型均相同');
  }
  function watchPanel(data) {
    const rounds = data.differences.map((difference, index) => {
      const pair = branches.map(branch => {
        const response = data[branch].turns[index].morgan;
        const tag = tr(...(actionLabels[response.action] || actionLabels.other));
        const opening = branch==='original' ? tr('After Avery’s original opening','听过 Avery 原开场后') : tr('After Avery’s edited opening','听过 Avery 改写的开场后');
        return `<div class="dl-watch-branch"><strong>${opening}</strong><blockquote lang="${escape(data.language)}">${escape(response.line)}</blockquote><span>${escape(tag)}</span></div>`;
      }).join('');
      return `<div class="dl-watch-pair" data-watch-round="${difference.round}" aria-hidden="true" inert>${pair}</div>`;
    }).join('');
    return `<section class="dl-watch" aria-labelledby="dl-watch-title"><div class="dl-watch-head">
      <h3 id="dl-watch-title">${tr('Morgan, side by side','并排看 Morgan 的回应')}</h3>
      <span data-watch-index></span></div><div class="dl-watch-screen">${rounds}</div>
      <div class="dl-watch-readout" aria-live="polite"><div data-watch-verdict></div></div>
      <div class="dl-watch-controls"><button type="button" data-do="watch-play"></button>
      <button type="button" data-do="watch-back">${tr('Previous round','上一轮')}</button>
      <button type="button" data-do="watch-forward">${tr('Next round','下一轮')}</button></div></section>`;
  }
  function stopWatch() {
    clearTimeout(watchTimer);
    watchTimer=null;
    const play=$('[data-do="watch-play"]');
    if (play) {
      play.textContent=tr('Play comparison','播放对照');
      play.setAttribute('aria-pressed','false');
    }
  }
  function clearWatch() {
    stopWatch();
    watchMotion?.revert();
    watchMotion=null;
    if (watchEvidence) unmountEvidence(watchEvidence);
    watchEvidence=null;
  }
  function showWatch(animate=false) {
    const panel=$('.dl-watch');
    if (!panel || !result) return;
    watchMotion?.revert();
    watchMotion=null;
    for (const row of panel.querySelectorAll('[data-watch-round]')) {
      const active=Number(row.dataset.watchRound)===watchRound;
      row.inert=!active;
      row.setAttribute('aria-hidden',String(!active));
    }
    const difference=result.differences[watchRound-1];
    panel.dataset.typeChange=String(difference.actionChanged);
    $('[data-watch-index]').textContent=roundLabel(watchRound)+' / '+result.rounds;
    watchEvidence=$('[data-watch-verdict]');
    const reading=difference.actionChanged && !difference.wordingChanged
      ? tr('Same wording · different model labels','措辞相同 · 模型分类不同')
      : difference.actionChanged ? tr('Different wording · different model labels','措辞不同 · 模型分类不同')
      : difference.wordingChanged ? tr('Different wording · same model label','措辞不同 · 模型分类相同')
      : tr('Same wording · same model label','措辞相同 · 模型分类相同');
    mountEvidence(watchEvidence,reading,{animate});
    $('[data-do="watch-back"]').disabled=watchRound===1;
    $('[data-do="watch-forward"]').disabled=watchRound===result.rounds;
    const play=$('[data-do="watch-play"]');
    play.textContent=watchTimer ? tr('Pause','暂停') : tr('Play comparison','播放对照');
    play.setAttribute('aria-pressed',String(!!watchTimer));
    if (animate) {
      watchMotion=gsap.matchMedia();
      watchMotion.add('(prefers-reduced-motion: no-preference)',()=>{
        const row=panel.querySelector('[aria-hidden="false"]');
        gsap.fromTo(row.querySelectorAll('blockquote'),{y:4,opacity:.55},{y:0,opacity:1,stagger:.08,duration:.3,ease:'power2.out',clearProps:'opacity,transform'});
      },panel);
    }
  }
  function scheduleWatch() {
    // Give the longer of these two actual responses time to be read.
    const length=Math.max(...branches.map(b=>result[b].turns[watchRound-1].morgan.line.length));
    const dwell=Math.min(14000,Math.max(6500,length*(result.language==='zh'?180:76)));
    watchTimer=setTimeout(()=>{
      watchTimer=null;
      if (host.hidden || document.hidden || !result || !$('.dl-watch')) {stopWatch();return;}
      watchRound++;
      if (watchRound<result.rounds) scheduleWatch();
      showWatch(true);
    },dwell);
  }
  function firstJump(label,round,speaker='Morgan') {
    return `<button type="button" class="dl-jump" data-jump="${round}" data-speaker="${speaker}">${label} · ${roundLabel(round)}</button>`;
  }
  function roundMap(data) {
    const jumps=[];
    if (data.firstGeneratedDifference?.speaker==='Avery') {
      jumps.push(firstJump(tr('First difference · Avery','最早分歧 · Avery'),data.firstGeneratedDifference.round,'Avery'));
    }
    if (data.firstWordingChange) jumps.push(firstJump(tr('First change in Morgan’s wording','Morgan 措辞首次不同'),data.firstWordingChange));
    if (data.firstActionChange) jumps.push(firstJump(tr('First change in type','类型首次不同'),data.firstActionChange));
    return `<section class="dl-round-map" aria-labelledby="dl-map-heading"><h3 id="dl-map-heading">${tr('Where do Morgan’s replies differ?','Morgan 从哪一轮开始回应得不一样？')}</h3>
      <p>${tr('The two openings are supplied. With the same history, perspectives and seeds, the model writes the next turns and labels Morgan’s responses.','两句开场由人给定。两边的经历、各自知道的事和随机种子相同，后续对话和 Morgan 的回应类型由模型生成。')}</p>
      <div class="dl-round-links">${data.differences.map(row=>`<button type="button" data-round-link data-jump="${row.round}" aria-controls="dl-turn-${row.round}" ${row.round===navigatedRound ? 'aria-current="location"' : ''} class="dl-beat${row.actionChanged ? ' dl-type-change' : ''}"><strong>${roundLabel(row.round)}</strong><span>${changeLabel(row)}</span></button>`).join('')}</div>
      ${jumps.length ? `<div class="dl-first-links">${jumps.join('')}</div>` : ''}</section>`;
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
    clearWatch();
    const output=$('.dl-output'), data=partial || result;
    if (data!==navigationRun) {navigationRun=data;navigatedRound=0;watchRound=1;}
    if (!data) {output.replaceChildren();return;}
    const complete=!partial;
    const titles={example:tr('Recorded model example','录制的模型示例'),shared:tr('Shared model conversation','分享的模型对话'),saved:tr('Last run in this tab','本标签页上次的推演')};
    const title=(complete && titles[source]) || tr('Conversation comparison','两条对话逐轮对照');
    const model=typeof data.model==='string' ? data.model : data.model?.name;
    const turnsShown=complete ? data.rounds : Math.max(...branches.map(b=>data[b].turns.length));
    output.innerHTML=`<div class="dl-results-heading"><h2 tabindex="-1">${title}</h2><small>${tr('Model simulation','模型模拟')} · ${languageName(data.language)}${model ? ' · '+escape(model) : ''}</small></div>
      <p class="dl-stale"${isStale() && complete ? '' : ' hidden'}>${tr('Your draft has changed. These are the replies from the last run.','草稿已修改，以下对话对应上次运行时的开场。')}</p>
      ${complete ? watchPanel(data)+roundMap(data)+conditions(data) : ''}
      <div class="dl-pair dl-branch-titles">${branches.map(b=>`<strong class="dl-${b}"><i aria-hidden="true"></i>${branchLabel(b)}</strong>`).join('')}</div>
      <div class="dl-opening"><h4>Avery · ${tr('Opening message','开场私信')}</h4><div class="dl-pair">${branches.map(b=>`<div class="dl-cell dl-${b}"><p lang="${data.language}">${escape(data[b].opening)}</p></div>`).join('')}</div></div>
      ${Array.from({length:turnsShown},(_,i)=>transcriptRow(data,i+1)).join('')}
      ${complete ? `<p class="dl-method">${tr('Wording compares the generated lines. The model labels Morgan’s main action in each reply.','措辞按两栏原话比较。每条回复的主要行动由模型归类。')}</p>
      <div class="dl-tools">${source==='example' || source==='shared' ? `<button type="button" class="dl-secondary" data-do="use-example">${tr('Edit these openings','用这组开场改写')}</button>` : `<button type="button" class="dl-secondary" data-do="edit">${tr('Revise a reply','再改一句')}</button>`}
      <button type="button" class="dl-secondary" data-do="share">${tr('Share conversation text','分享对话全文')}</button><button type="button" class="dl-text" data-do="download">${tr('Download this run','下载本轮记录')}</button></div><div class="dl-share-result" role="status"></div>` : ''}`;
    if (complete) showWatch();
  }
  function cancel(announce=true) {
    if (!current) return;
    const work=current;
    current=null; clearTimeout(work.waitTimer); work.controller.abort();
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
    leaveExampleLink();
    const input = {...context,channel:'private',language:lang(),rounds:draft.rounds,original:draft.original.trim(),edited:draft.edited.trim()};
    const work = {kind:'run',controller:new AbortController(),progress:{stage:'load',phase:'check',backend}};
    current=work; status=null;
    partial={...input,original:{opening:input.original,turns:[]},edited:{opening:input.edited,turns:[]}};
    controls(); showStatus(); renderOutput();
    try {
      const {runLiveDialogue}=await import('./dialogue-run.mjs');
      const output=await runLiveDialogue(input,{
        signal:work.controller.signal, backend,
        onProgress:update=>{
          if (current!==work) return;
          clearTimeout(work.waitTimer); work.progress=update; work.waiting=false;
          if (update.stage==='load') work.waitTimer=setTimeout(()=>{
            if (current===work) {work.waiting=true;showStatus();}
          },20000);
          showStatus();
        },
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
      clearTimeout(work.waitTimer);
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
    leaveExampleLink(); draft[branch]=event.target.value; draft.language=lang(); save(); controls();
    const stale=$('.dl-stale');if(stale)stale.hidden=!isStale();
    if(status?.kind==='copy' || status?.kind==='complete'){status=null;showStatus();}
  });
  host.addEventListener('click',async event=>{
    const button=event.target.closest('button'); if(!button || !host.contains(button) || button.disabled) return;
    const action=button.dataset.do;
    if (action==='cancel') {cancel();return;}
    if (action==='example') {
      if (current?.kind==='run') cancel(false);
      await loadExample();return;
    }
    if (current) return;
    if (action==='watch-play' && result) {
      if (watchTimer) {stopWatch();return;}
      if (watchRound===result.rounds) watchRound=1;
      scheduleWatch();showWatch(true);return;
    }
    if ((action==='watch-back' || action==='watch-forward') && result) {
      stopWatch();
      watchRound=Math.min(result.rounds,Math.max(1,watchRound+(action==='watch-forward'?1:-1)));
      showWatch(true);return;
    }
    if (button.dataset.rounds) {
      leaveExampleLink();draft.rounds=Number(button.dataset.rounds);save();controls();
      const stale=$('.dl-stale'); if(stale)stale.hidden=!isStale();
    } else if (action==='copy') {
      leaveExampleLink();draft.edited=draft.original; const edit=$('[data-opening="edited"]'); edit.value=draft.edited;edit.focus(); edit.setSelectionRange(edit.value.length,edit.value.length);
      status={kind:'copy'};save();controls();showStatus();
      const stale=$('.dl-stale'); if(stale)stale.hidden=!isStale();
    } else if (action==='run' || action==='cpu') {
      await generate(action==='cpu' ? 'cpu' : undefined);
    } else if (action==='view') {
      $('.dl-results-heading h2')?.focus();
    } else if (action==='edit') {
      $('[data-opening="edited"]').focus();
    } else if (button.dataset.jump) {
      stopWatch();
      navigatedRound=Number(button.dataset.jump);
      for (const step of host.querySelectorAll('[data-round-link]')) {
        if (Number(step.dataset.jump)===navigatedRound) step.setAttribute('aria-current','location');
        else step.removeAttribute('aria-current');
      }
      $('.dl-turn.dl-target')?.classList.remove('dl-target');
      const target=$((button.dataset.speaker==='Avery' ? '#dl-avery-' : '#dl-turn-')+navigatedRound);
      target?.closest('.dl-turn').classList.add('dl-target');
      target?.focus({preventScroll:true}); target?.scrollIntoView({block:'start'});
    } else if (action==='use-example' && result) {
      leaveExampleLink(); context=tidyContext(result);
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
  else if (!location.hash && new URL(location.href).searchParams.get('example')==='1') {
    queueMicrotask(()=>{if (!host.hidden && !current) void loadExample();});
  }
  onLanguageChange(updateLanguage);
  document.addEventListener('visibilitychange',()=>{if(document.hidden) stopWatch();});
  return {refresh,deactivate:()=>{stopWatch();cancel(false);}};
}
