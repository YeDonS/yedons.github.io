import {lang, tr, onLanguageChange} from '../lab-ui/language.mjs';
import {
  getContinuityCase, createContinuityRun, restoreContinuityRun,
  saveInitial, hearViewer, saveFinal, setObjection, setFairness, maxContinuityNoteLength,
} from './continuity-model.mjs';

const cuts = ['original','swap','rewrite'];
const sessionKey = 'junlu.last-bus.v1';
const sharePrefix = '#last-bus=';
const escape = value => String(value ?? '').replace(/[&<>"']/g, c =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const byId = (options,id) => options.find(item=>item.id===id);
const blank = () => ({continuity:'',liking:'',detail:'',note:''});
const defaultMedia = {
  memories:['./continuity-media/memory-1.webp','./continuity-media/memory-2.webp','./continuity-media/memory-3.webp'],
  original:'./continuity-media/ending-original.webp',swap:'./continuity-media/ending-swap.webp',rewrite:'./continuity-media/ending-original.webp',
};
function readLocal() {
  try { return JSON.parse(sessionStorage.getItem(sessionKey)); } catch { return null; }
}
function readShare() {
  if (!location.hash.startsWith(sharePrefix) || location.hash.length>40000) return null;
  try {
    const encoded=location.hash.slice(sharePrefix.length).replaceAll('-','+').replaceAll('_','/');
    const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
    const value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
    const run=restoreContinuityRun(value.run);
    return run && cuts.includes(value.cut) ? {run,cut:value.cut} : null;
  } catch { return null; }
}
function shareUrl(run,cut) {
  const bytes=new TextEncoder().encode(JSON.stringify({run,cut}));
  const encoded=btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  const url=new URL(location.href);
  url.search=''; url.searchParams.set('lang',lang()); url.searchParams.set('mode','story');
  url.hash=sharePrefix+encoded;
  return url.href;
}
function group(name,label,choices,selected) {
  return `<fieldset class="cb-group"><legend>${escape(label)}</legend><div class="cb-choices">${choices.map(choice=>
    `<label><input type="radio" name="${name}" value="${escape(choice.id)}" ${selected===choice.id?'checked':''}><span>${escape(choice.label)}</span></label>`).join('')}</div></fieldset>`;
}
function button(action,label,style='subtle') {
  return `<button type="button" class="cb-${style}" data-cb-action="${action}">${escape(label)}</button>`;
}

export function mountContinuity(host,{media={}}={}) {
  const assets={...defaultMedia,...media};
  const local=readLocal();
  let snapshot=readShare();
  let fromShare=!!snapshot;
  let run=snapshot?.run || restoreContinuityRun(local?.run) || createContinuityRun();
  let cut=snapshot?.cut || (cuts.includes(local?.cut) ? local.cut : 'original');
  let season=snapshot || local?.season==='sequel' ? 'sequel' : 'memory';
  let memory=Number.isInteger(local?.memory) && local.memory>=0 && local.memory<3 ? local.memory : 0;
  let drafts=!fromShare && local?.drafts && typeof local.drafts==='object' ? local.drafts : {};
  let editing=!fromShare && local?.editing===cut ? cut : null;
  let peek=null, shareCopy='', audio=null, soundError=false, disposed=false;
  let showReference=false, split=50, spokenCut=null;
  let outcome=!snapshot && location.hash.startsWith(sharePrefix) ? tr('This shared reading could not be restored. Your own visit is open.','这个链接无法还原分享内容。现在显示的是你自己的体验。') : '';
  const $ = selector=>host.querySelector(selector);
  const data = ()=>getContinuityCase(lang());
  const entry = ()=>run.variants[cut];
  const firstOrFinal = ()=>entry().initial ? 'final' : 'initial';
  const draftKey = ()=>cut+'-'+firstOrFinal();
  function draft() {
    const key=draftKey();
    if (!drafts[key] || typeof drafts[key]!=='object') {
      drafts[key]={...(entry().final || entry().initial || blank())};
    }
    return drafts[key];
  }
  const persist = ()=>{
    if (fromShare) return;
    try { sessionStorage.setItem(sessionKey,JSON.stringify({run,cut,season,memory,drafts,editing})); } catch { /* This visit remains usable. */ }
  };
  function stopSound() {
    if (audio) { audio.onended=null; audio.onerror=null; audio.pause(); audio=null; }
    spokenCut=null;
  }
  function latestViewer() {
    const heard=entry().heard;
    const id=peek || heard.at(-1);
    return byId(data().viewers,id);
  }
  function cutLabel(id) { return byId(data().variants,id).title; }
  function splitText(amount) {
    return tr(`Original ${amount}%, face swap ${100-amount}%`,`原版 ${amount}%，换脸版 ${100-amount}%`);
  }
  function soundLabel(id, paired) {
    if (audio && spokenCut===id) return tr('Stop audio','停止播放');
    if (!paired) return tr('Play dialogue','播放对白');
    return id==='original' ? tr('Play original','听原版') : tr('Play rewrite','听改写版');
  }
  function soundButton(id, paired=false) {
    return `<button type="button" class="cb-audio" data-cb-action="sound" data-voice="${id}" data-paired="${paired}">${soundLabel(id,paired)}</button>`;
  }
  function renderScene() {
    const d=data(), isMemory=season==='memory', selected=byId(d.variants,cut);
    const scene=isMemory ? d.memories[memory] : selected;
    const image=isMemory ? assets.memories[memory] : assets[cut];
    const alt=isMemory ? scene.text : (cut==='swap'
      ? tr('Aya at the wheel with the alternate synthetic face.','换上另一张合成面孔的阿遥坐在驾驶座上。')
      : tr('Aya at the wheel with her original face.','阿遥用原来的面孔坐在驾驶座上。'));
    const sound=assets.audio?.[lang()]?.[cut==='swap'?'original':cut];
    const canCompare=!isMemory && cut!=='original';
    const compare=canCompare && showReference;
    const faceWipe=compare && cut==='swap', twoLines=compare && cut==='rewrite';
    const original=byId(d.variants,'original');
    const faceLayers=faceWipe ? `<img class="cb-orig-layer" src="${escape(assets.original)}" alt="">
      <span class="cb-wipe-divider" aria-hidden="true"><i></i></span>
      <input type="range" class="cb-wipe-range" data-cb-split min="0" max="100" value="${split}"
        aria-label="${tr('Reveal the original face from the left','从左往右显示原版面孔')}" aria-valuetext="${splitText(split)}">` : '';
    const caption=(label,line)=>`<span class="cb-film-label">${escape(label)}</span><p class="cb-line ${isMemory?'cb-scene-title':''}">${escape(line)}</p>`;
    const version=d.variants.map(item=>{
      const active=item.id===cut;
      return `<button type="button" class="cb-cut" data-cb-cut="${item.id}" aria-pressed="${active}"><strong>${escape(item.title)}</strong><span>${escape(item.description)}</span></button>`;
    }).join('');
    return `<div class="cb-cinema" tabindex="-1">
      <div class="cb-cinema-bar"><span class="cb-film-name">${escape(d.title)}</span><div class="cb-season" role="group" aria-label="${tr('Choose a season','选择剧集')}">
        <button type="button" data-cb-season="memory" aria-pressed="${isMemory}">${tr('Season one','第一季')}</button><button type="button" data-cb-season="sequel" aria-pressed="${!isMemory}">${tr('The sequel','续集')}</button>
      </div></div>
      <figure class="cb-frame ${isMemory?'cb-memory-frame':'cb-ending-frame'}" style="--cb-split:${split}%">
        <img src="${escape(image)}" alt="${escape(alt)}" fetchpriority="high">
        ${faceLayers}
        ${canCompare ? `<button type="button" class="cb-reference" data-cb-action="reference" aria-pressed="${compare}">${tr('Compare with original','与原版对照')}</button>` : ''}
        ${twoLines ? `<figcaption class="cb-line-pair"><div>${caption(original.title,original.line)}</div><div>${caption(selected.title,scene.line)}</div></figcaption>`
          : `<figcaption>${caption(isMemory ? tr('Season one','第一季') : faceWipe ? tr('Same spoken line','两版同一句对白') : selected.title,isMemory ? scene.title : scene.line)}</figcaption>`}
      </figure>
      ${faceWipe ? `<p class="cb-wipe-key"><span>${escape(original.title)}</span><span>${tr('Drag the divider','拖动分界线')}</span><span>${escape(selected.title)}</span></p>` : ''}
      ${isMemory ? '' : `<div class="cb-cut-menu" role="group" aria-label="${tr('Compare the cuts','对照三个版本')}">${version}</div>
        <div class="cb-encounter"><p>${escape(d.encounter.text)}</p>${sound ? `<div class="cb-voice-actions">${twoLines ? soundButton('original',true)+soundButton(cut,true) : soundButton(cut)}</div>` : ''}</div>
        <p class="cb-audio-status" role="status" ${soundError?'':'hidden'}>${tr('Audio could not play. The full line appears on the still.','音频暂时无法播放，画面上可读完整台词。')}</p>`}
    </div>`;
  }
  function memories() {
    const d=data();
    return `<div class="cb-panel-head"><h2 tabindex="-1">${tr('Remember her night shift','记住她的夜班')}</h2></div>
      <div class="cb-beats" role="group" aria-label="${tr('Scenes from season one','第一季的镜头')}">${d.memories.map((scene,i)=>
        `<button type="button" class="cb-beat" data-cb-memory="${i}" aria-pressed="${i===memory}"><img src="${escape(assets.memories[i])}" alt=""><span><strong>${escape(scene.title)}</strong><small>${escape(scene.text)}</small></span></button>`).join('')}</div>
      <div class="cb-actions">${button('sequel',tr('Compare the sequel','看续集的三个版本'),'primary')}</div>`;
  }
  function form() {
    const d=data(), a=draft(), revision=!!entry().initial;
    const noteOpen=!!a.note || a.detail==='other' || a.showNote;
    return `<form class="cb-form"><div class="cb-panel-head"><h2 tabindex="-1">${escape(revision ? tr('Your judgment now','现在，你怎么想？') : tr('Your reading','你的判断'))}</h2><span>${escape(cutLabel(cut))}</span></div>
      ${group('continuity',tr('Is this still the Aya you know?','她还是你认识的阿遥吗？'),d.continuityOptions,a.continuity)}
      ${group('liking',tr('Do you like this ending?','你喜欢这个结局吗？'),d.likingOptions,a.liking)}
      <div class="cb-detail"><label for="cb-detail-id">${tr('Which detail mattered to you?','哪个细节影响了你？')}</label>
        <select id="cb-detail-id" name="detail"><option value="">${tr('Choose a detail','选一个细节')}</option>${d.detailOptions.map(x=>`<option value="${escape(x.id)}" ${x.id===a.detail?'selected':''}>${escape(x.label)}</option>`).join('')}</select></div>
      <details class="cb-note" ${noteOpen?'open':''}><summary>${tr('Put it in your own words','用自己的话说')}</summary>
        <textarea name="note" rows="2" aria-label="${tr('Your own observation','你看到的细节')}" placeholder="${tr('Which moment stayed with you?','哪个瞬间让你这么想？')}">${escape(a.note)}</textarea></details>
      <div class="cb-actions"><button type="submit" class="cb-primary" ${validDraft()?'':'disabled'}>${revision ? tr('Save my judgment','记下现在的判断') : tr('Record my first reading','记下我的判断')}</button>
        ${revision ? button('cancel-revision',tr('Cancel','取消')) : ''}</div></form>`;
  }
  function validDraft() {
    const a=draft();
    return !!a.continuity && !!a.liking && !!a.detail && (a.detail!=='other' || !!a.note?.trim());
  }
  function answerLabel(options,id) { return byId(options,id)?.label || ''; }
  function interpretation() {
    const d=data(), part=entry(), viewer=latestViewer();
    return `<div class="cb-panel-head"><h2 tabindex="-1">${tr('Whose reading would you hear?','你想听谁解释？')}</h2></div>
      <p class="cb-disclosure">${tr('Three fictional audience perspectives','三位虚构观众的解读')}</p>
      <div class="cb-voices" role="group" aria-label="${tr('Audience perspectives','观众解读')}">${d.viewers.map(v=>`<button type="button" data-cb-viewer="${v.id}" aria-pressed="${v.id===viewer?.id}">${escape(v.title)}</button>`).join('')}</div>
      ${viewer ? `<blockquote class="cb-quote"><p>${escape(viewer.quote[cut])}</p></blockquote>` : ''}
      <div class="cb-prior"><small>${tr('Your first reading','你最初的判断')}</small><p>${escape(answerLabel(d.continuityOptions,part.initial.continuity))} <span>·</span> ${escape(answerLabel(d.likingOptions,part.initial.liking))}</p></div>
      <div class="cb-actions">${button('hold',tr('Keep my judgment','坚持原判断'),'primary')}${button('revise',tr('Revise my judgment','修改判断'),'secondary')}</div>`;
  }
  function ethics() {
    const d=data(), p=entry();
    if (cut!=='rewrite' || !p.final) return '';
    if (fromShare && !p.objection) return '';
    return `<div class="cb-ethics">${fromShare ? '' : `<label class="cb-objection"><input type="checkbox" data-cb-objection ${p.objection?'checked':''}> ${tr('I have an objection to this rewrite','我对这段改写有异议')}</label>`}
      ${p.objection ? `<fieldset class="cb-group"><legend>${tr('Who, if anyone, was treated unfairly?','你觉得这段改写对谁不公平？')}</legend><div class="cb-choices cb-fair">${d.fairnessOptions.map(x=>`<label><input type="checkbox" value="${x.id}" data-cb-fair ${p.fairness.includes(x.id)?'checked':''} ${fromShare?'disabled':''}><span>${escape(x.label)}</span></label>`).join('')}</div></fieldset>` : ''}</div>`;
  }
  function summary() {
    const d=data(), p=entry(), final=p.final || p.initial, viewer=latestViewer();
    const aspects=[
      [tr('Character continuity','还是她吗'),d.continuityOptions,'continuity'],
      [tr('Ending preference','喜欢结局吗'),d.likingOptions,'liking'],
      [tr('Key detail','关键细节'),d.detailOptions,'detail'],
    ];
    return `<div class="cb-panel-head"><h2 tabindex="-1">${fromShare ? tr('Shared reading','分享的判断') : tr('How your reading changed','判断前后')}</h2><span>${escape(cutLabel(cut))}</span></div>
      <table class="cb-record"><thead><tr><th scope="col"><span class="cb-sr">${tr('Judgment','判断')}</span></th><th scope="col">${tr('First reading','最初')}</th><th scope="col">${p.final ? tr('Final reading','最后') : tr('Still open','待判断')}</th></tr></thead><tbody>${aspects.map(([label,opts,id])=>`<tr><th scope="row">${escape(label)}</th><td>${escape(answerLabel(opts,p.initial[id]))}</td><td class="${p.final && p.initial[id]!==p.final[id]?'cb-changed':''}">${p.final?escape(answerLabel(opts,p.final[id])):'—'}</td></tr>`).join('')}</tbody></table>
      ${final.note ? `<p class="cb-own-note">${escape(final.note)}</p>` : ''}
      ${p.heard.length ? `<div class="cb-heard"><small>${tr('Read audience perspectives','看过的解读')}</small><div class="cb-voices">${p.heard.map(id=>`<button type="button" data-cb-peek="${id}" aria-pressed="${peek===id}">${escape(byId(d.viewers,id).title)}</button>`).join('')}</div></div>` : ''}
      ${peek && viewer ? `<blockquote class="cb-quote"><p>${escape(viewer.quote[cut])}</p></blockquote>` : ''}
      ${ethics()}
      ${fromShare ? '' : `<div class="cb-actions">${button('compare',tr('Try another cut','对照另一版'),'primary')}${button('reopen',tr('Hear another reading','再听一个解读'))}</div>`}`;
  }
  function panel() {
    if (season==='memory') return memories();
    if (fromShare) return entry().initial ? summary() : `<div class="cb-panel-head"><h2>${escape(cutLabel(cut))}</h2></div><p>${tr('This cut has no recorded judgment in the shared visit.','分享者还没有评价这一版。')}</p>`;
    if (!entry().initial || editing===cut) return form();
    if (entry().final && !reviewOpen) return summary();
    return interpretation();
  }
  let reviewOpen=false, compareOpen=false;
  function acrossCuts(d) {
    const recorded=cuts.filter(id=>run.variants[id].initial);
    if (recorded.length<2) return '';
    return `<details class="cb-comparison" ${compareOpen?'open':''}><summary>${fromShare ? tr('Compare the shared readings','对照分享者对各版的判断') : tr('Compare my readings across cuts','对照我对各版的判断')}</summary>
      <table class="cb-record"><thead><tr><th scope="col">${tr('Cut','版本')}</th><th scope="col">${tr('Still Aya?','还是她吗')}</th><th scope="col">${tr('Like the ending?','喜欢结局吗')}</th></tr></thead>
      <tbody>${recorded.map(id=>{
        const row=run.variants[id], a=row.final || row.initial;
        return `<tr><th scope="row">${escape(cutLabel(id))}<small>${row.final ? tr('Final reading','最后判断') : tr('First reading','最初判断')}</small></th><td>${escape(answerLabel(d.continuityOptions,a.continuity))}</td><td>${escape(answerLabel(d.likingOptions,a.liking))}</td></tr>`;
      }).join('')}</tbody></table></details>`;
  }
  function render() {
    if (disposed) return;
    if ($('.cb-comparison')) compareOpen=$('.cb-comparison').open;
    const d=data(), active=host.contains(document.activeElement) ? document.activeElement : null;
    const control=active?.getAttributeNames().find(name=>name.startsWith('data-cb-'));
    const value=control ? active.getAttribute(control) : '';
    host.classList.add('cb');
    host.innerHTML=`<header class="cb-intro"><h1>${escape(d.hook)}</h1><p>${escape(d.setup)}</p></header>
      ${fromShare ? `<div class="cb-replay"><span>${tr('A shared visitor reading','正在回看分享者的判断')}</span>${button('mine',tr('Start my own visit','进入我自己的体验'))}</div>` : ''}
      <div class="cb-composition">${renderScene()}<section class="cb-panel" aria-label="${tr('Interactive screening','互动放映')}">${panel()}</section></div>
      <p class="cb-provenance">${tr('The scene, three cuts and questions are scripted. Stills and voice are AI-generated. The audience readings are fictional.','场景、三个版本和提问按研究设计编排。剧照与配音由 AI 生成，观众解读为虚构。')}</p>
      ${acrossCuts(d)}
      ${Object.values(run.variants).some(p=>p.initial) ? `<div class="cb-tools">${button('share',tr('Share readings and notes','分享判断与文字'))}${button('download',tr('Download this visit','下载本次记录'))}
          <span>${fromShare ? tr('The link includes the shared visitor’s notes.','链接包含分享者写下的文字。') : tr('Saved in this tab. Sharing includes your written notes.','记录留在此标签页，分享链接会包含你写的文字。')}</span></div>` : ''}
      <div class="cb-status" role="status">${escape(outcome)}${shareCopy ? `<input type="url" readonly aria-label="${tr('Share link','分享链接')}" value="${escape(shareCopy)}">` : ''}</div>`;
    if (control) {
      const match=Array.from(host.querySelectorAll('['+control+']')).find(el=>el.getAttribute(control)===value &&
        (control!=='data-cb-fair' || el.value===active.value));
      match?.focus({preventScroll:true});
    }
  }
  function clearFeedback() { outcome='';shareCopy=''; }
  function focusPanel() { $('.cb-panel h2')?.focus({preventScroll:true}); }
  function toCut(next) {
    stopSound();cut=next;season='sequel';editing=null;peek=null;reviewOpen=false;soundError=false;
    if (cut==='original') showReference=false;
    clearFeedback();persist();render();
  }
  function updateSoundControl() {
    for(const control of host.querySelectorAll('[data-cb-action="sound"]')) {
      control.textContent=soundLabel(control.dataset.voice,control.dataset.paired==='true');
    }
    const status=$('.cb-audio-status');
    if(status) status.hidden=!soundError;
  }
  function play(id) {
    const url=assets.audio?.[lang()]?.[id==='swap'?'original':id];
    if (!url) return;
    if (audio && spokenCut===id) {stopSound();updateSoundControl();return;}
    stopSound();
    soundError=false;
    const player=new Audio(url);audio=player;spokenCut=id;
    const finish=failed=>{if(audio!==player)return;stopSound();soundError=failed;updateSoundControl();};
    player.onended=()=>finish(false); player.onerror=()=>finish(true);updateSoundControl();
    player.play().catch(()=>finish(true));
  }
  function change(event) {
    const field=event.target;
    if (fromShare) return;
    if (field.matches('[data-cb-objection]')) {
      run=setObjection(run,cut,field.checked); persist();render();return;
    }
    if (field.matches('[data-cb-fair]')) {
      let ids=Array.from(host.querySelectorAll('[data-cb-fair]:checked'),item=>item.value);
      if (field.checked) ids=field.value==='nobody'?['nobody']:ids.filter(id=>id!=='nobody');
      run=setFairness(run,cut,ids);persist();render();return;
    }
    if (!field.closest('.cb-form')) return;
    if (['liking','continuity','detail'].includes(field.name)) {
      draft()[field.name]=field.value;
      if(field.name==='detail' && field.value==='other') {
        $('.cb-note').open=true;$('.cb-note textarea').focus();
      }
      $('.cb-form [type=submit]').disabled=!validDraft(); persist();
    }
  }
  function input(event) {
    if (event.target.matches('[data-cb-split]')) {
      split=event.target.valueAsNumber;
      event.target.setAttribute('aria-valuetext',splitText(split));
      $('.cb-frame').style.setProperty('--cb-split',split+'%');
      return;
    }
    if (fromShare || !event.target.matches('.cb-form textarea')) return;
    const field=event.target;
    const text=[...field.value].slice(0,maxContinuityNoteLength).join('');
    if (text!==field.value) field.value=text;
    draft().note=text;draft().showNote=true;$('.cb-form [type=submit]').disabled=!validDraft();persist();
  }
  function submit(event) {
    if (!event.target.matches('.cb-form')) return;
    event.preventDefault();
    if(fromShare || !validDraft())return;
    const a=draft(), value={continuity:a.continuity,liking:a.liking,detail:a.detail,note:a.note||''};
    const key=draftKey();
    if (entry().initial) run=saveFinal(run,cut,value);
    else run=saveInitial(run,cut,value);
    delete drafts[key];editing=null;reviewOpen=false;peek=null;clearFeedback();persist();render();focusPanel();
  }
  function saveFile() {
    const file=new Blob([JSON.stringify({origin:fromShare?'shared-replay':'visitor',language:lang(),run},null,2)],{type:'application/json'});
    const url=URL.createObjectURL(file);
    const link=document.createElement('a');link.href=url;link.download='last-bus-reading.json';link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  async function click(event) {
    const target=event.target.closest('button');
    if (!target || !host.contains(target)) return;
    const {cbCut,cbSeason,cbMemory,cbAction,cbViewer,cbPeek}=target.dataset;
    if (cbCut) { if(cbCut!==cut) toCut(cbCut);return; }
    if (cbSeason || cbAction==='sequel') {
      stopSound();soundError=false;season=cbSeason || 'sequel';clearFeedback();persist();render();
      if(cbAction==='sequel') {
        if(matchMedia('(max-width:675px)').matches) {
          $('.cb-cinema').focus({preventScroll:true});$('.cb-cinema').scrollIntoView({block:'start'});
        } else focusPanel();
      }
      return;
    }
    if (cbMemory!==undefined) { memory=Number(cbMemory);clearFeedback();persist();render();return; }
    if (cbAction==='reference') {stopSound();showReference=!showReference;render();return;}
    if (cbAction==='sound') {play(target.dataset.voice);return;}
    if (cbAction==='download') {saveFile();return;}
    if (cbAction==='share') {
      const recorded=entry().initial ? cut : cuts.find(id=>run.variants[id].initial);
      const address=shareUrl(run,recorded);shareCopy='';
      try {await navigator.clipboard.writeText(address);outcome=tr('Link copied.','已复制链接。');}
      catch {shareCopy=address;outcome=tr('Copy the link to share this visit.','复制链接即可分享本次体验。');}
      render();$('.cb-status input')?.select();return;
    }
    if(cbPeek){peek=peek===cbPeek ? null : cbPeek;render();return;}
    if (cbAction==='mine') {
      const url=new URL(location.href); url.hash='';history.replaceState(history.state,'',url);
      const saved=readLocal();run=restoreContinuityRun(saved?.run) || createContinuityRun();drafts=saved?.drafts || {};
      fromShare=false;snapshot=null;editing=null;peek=null;reviewOpen=false;clearFeedback();persist();render();return;
    }
    if (fromShare || season!=='sequel') return;
    if (cbViewer) {run=hearViewer(run,cut,cbViewer);peek=cbViewer;}
    else if(cbAction==='hold') {run=saveFinal(run,cut,entry().initial);reviewOpen=false;peek=null;}
    else if(cbAction==='revise') {editing=cut;}
    else if(cbAction==='cancel-revision') {editing=null;}
    else if(cbAction==='reopen') {reviewOpen=true;peek=null;}
    else if(cbAction==='compare') {
      const next=cuts.find(id=>!run.variants[id].initial) || cuts[(cuts.indexOf(cut)+1)%cuts.length];toCut(next);
      $('.cb-cinema')?.scrollIntoView({block:'nearest'});return;
    } else return;
    clearFeedback();persist();render();if(cbAction==='hold'||cbAction==='revise')focusPanel();
  }
  host.addEventListener('click',click);host.addEventListener('input',input);host.addEventListener('change',change);host.addEventListener('submit',submit);
  const translate=()=>{stopSound();soundError=false;clearFeedback();render();};
  const unsubscribe=onLanguageChange(translate);
  function onHash() {
    if(!location.hash.startsWith(sharePrefix))return;
    const shared=readShare(); if(!shared) return;
    stopSound();run=shared.run;cut=shared.cut;season='sequel';fromShare=true;editing=null;peek=null;reviewOpen=false;showReference=false;clearFeedback();render();
  }
  window.addEventListener('hashchange',onHash);
  render();
  return {refresh:render,deactivate:stopSound,destroy(){
    disposed=true;stopSound();unsubscribe();window.removeEventListener('hashchange',onHash);
    host.removeEventListener('click',click);host.removeEventListener('input',input);host.removeEventListener('change',change);host.removeEventListener('submit',submit);
  }};
}
