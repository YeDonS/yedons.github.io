import {gsap,mountEvidence,unmountEvidence} from '../lab-ui/study-motion.mjs';
import {lang, tr, onLanguageChange} from '../lab-ui/language.mjs';
import {
  getContinuityCase, createContinuityRun, restoreContinuityRun,
  saveInitial, hearViewer, saveFinal, setObjection, setFairness, pinShot, compareShot, reflect, invitationUrl, maxContinuityNoteLength,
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
function readLocal(key=sessionKey) {
  try { return JSON.parse(sessionStorage.getItem(key)); } catch { return null; }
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
  const requestedCut=new URL(location.href).searchParams.get('invite');
  const invite=cuts.includes(requestedCut) ? requestedCut : null;
  let storageKey=sessionKey;
  if(invite) {
    // A new invite gets its own draft; reloading this exact history entry resumes it.
    const ticket=history.state?.lastBusGuest || crypto.randomUUID();
    history.replaceState({...history.state,lastBusGuest:ticket},'');
    storageKey=sessionKey+'.guest.'+ticket;
  }
  const local=readLocal(storageKey);
  let snapshot=invite ? null : readShare();
  let fromShare=!!snapshot;
  let run=snapshot?.run || restoreContinuityRun(local?.run) || createContinuityRun();
  let cut=snapshot?.cut || (cuts.includes(local?.cut) ? local.cut : invite || 'original');
  let season=snapshot || local?.season==='sequel' ? 'sequel' : 'memory';
  let memory=Number.isInteger(local?.memory) && local.memory>=0 && local.memory<3 ? local.memory : 0;
  let drafts=!fromShare && local?.drafts && typeof local.drafts==='object' ? local.drafts : {};
  let editing=!fromShare && local?.editing===cut ? cut : null;
  let peek=null, shareCopy='', audio=null, soundError=false, disposed=false;
  let showReference=false, split=50, spokenCut=null;
  const shotSeconds=4;
  const reelSeconds=shotSeconds*assets.memories.length;
  let position=memory*shotSeconds, playing=false, animation=0, playOrigin=0, lastTick=-1;
  let deskShot=null, selectedReading=0, quoteHost=null, frameMotion=null;
  const clock=seconds=>'0:'+String(Math.floor(seconds)).padStart(2,'0');
  const reduceMotion=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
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
    try { sessionStorage.setItem(storageKey,JSON.stringify({run,cut,season,memory,drafts,editing})); } catch { /* This visit remains usable. */ }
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
  function filmstrip(d) {
    return `<div class="cb-console">
      <div class="cb-transport"><button type="button" class="cb-transport-key" data-cb-action="play-reel" aria-pressed="${playing}"><span aria-hidden="true" class="cb-play-symbol"></span><span data-play-label>${playing ? tr('Pause','暂停') : tr('Play shots','播放镜头')}</span></button>
        <input type="range" min="0" max="${reelSeconds}" step=".1" value="${position}" data-cb-seek aria-label="${tr('Seek through the three shots','定位三个镜头')}" aria-valuetext="${clock(position)} / ${clock(reelSeconds)}">
        <span class="cb-time"><output>${clock(position)}</output> / ${clock(reelSeconds)}</span></div>
      <div class="cb-filmstrip" role="group" aria-label="${tr('Choose a shot','选择镜头')}">${d.memories.map((scene,i)=>`<button type="button" class="cb-shot" data-cb-memory="${i}" aria-pressed="${memory===i}">
        <span class="cb-shot-img"><img src="${escape(assets.memories[i])}" alt=""><span>${clock(i*shotSeconds)}</span></span>
        <strong>${escape(scene.title)}</strong></button>`).join('')}</div></div>`;
  }
  function stopReel() {
    playing=false;cancelAnimationFrame(animation);animation=0;lastTick=-1;
  }
  function updatePlayLabel() {
    const control=$('[data-cb-action="play-reel"]');
    if(!control)return;
    control.setAttribute('aria-pressed',String(playing));
    control.querySelector('[data-play-label]').textContent=playing ? tr('Pause','暂停') : (position>=reelSeconds ? tr('Replay shots','重播镜头') : tr('Play shots','播放镜头'));
  }
  function markPin() {
    const id=data().memories[memory].id, pinned=run.pinnedShot===id;
    const control=$('[data-cb-action="pin"]');
    if(control){
      control.textContent=pinned ? tr('Unpin this shot','取消标记') : tr('Pin this shot','标记这个镜头');
      control.setAttribute('aria-pressed',String(pinned));
    }
    const label=$('[data-pin-label]');
    if(label)label.textContent=run.pinnedShot ? tr('Pinned','已标记')+' · '+byId(data().memories,run.pinnedShot).title : '';
  }
  function moveReel(value,animate) {
    if(season!=='memory')return;
    position=Math.min(reelSeconds,Math.max(0,value));
    const index=Math.min(assets.memories.length-1,Math.floor(position/shotSeconds));
    if(index!==memory){
      memory=index;
      const scene=data().memories[memory], frame=$('.cb-memory-frame img');
      frame.src=assets.memories[memory];frame.alt=scene.text;
      $('.cb-memory-frame .cb-line').textContent=scene.title;
      $('[data-scene-description]').textContent=scene.text;
      $('[data-scene-heading]').textContent=scene.title;
      $('[data-scene-clock]').textContent=clock(index*shotSeconds)+' – '+clock((index+1)*shotSeconds);
      for(const shot of host.querySelectorAll('[data-cb-memory]')) shot.setAttribute('aria-pressed',String(Number(shot.dataset.cbMemory)===index));
      markPin();persist();
      if(animate && !reduceMotion()) {
        frameMotion?.kill();
        frameMotion=gsap.fromTo(frame,{opacity:.65},{opacity:1,duration:.32,clearProps:'opacity',ease:'power2.out'});
      }
    }
    const seek=$('[data-cb-seek]');
    if(seek) {
      seek.value=String(position);seek.setAttribute('aria-valuetext',clock(position)+' / '+clock(reelSeconds));
      seek.style.setProperty('--played',(100*position/reelSeconds)+'%');
      $('.cb-time output').textContent=clock(position);
    }
  }
  function tick(time) {
    if(!playing)return;
    if(time-lastTick>80 || time-playOrigin>=reelSeconds*1000) {
      lastTick=time;moveReel((time-playOrigin)/1000,true);
    }
    if(position>=reelSeconds) {stopReel();updatePlayLabel();return;}
    animation=requestAnimationFrame(tick);
  }
  function renderScene() {
    const d=data(), isMemory=season==='memory', selected=byId(d.variants,cut);
    const evidence=!isMemory && deskShot && byId(d.memories,deskShot);
    const scene=isMemory ? d.memories[memory] : selected;
    if(evidence) {
      const index=d.memories.indexOf(evidence);
      return `<div class="cb-cinema cb-projector" tabindex="-1"><div class="cb-cinema-bar"><span class="cb-film-name">${escape(d.title)}</span>${button('leave-desk',tr('Return to the sequel','回到续集'),'back-film')}</div>
        <figure class="cb-frame"><img src="${escape(assets.memories[index])}" alt="${escape(evidence.text)}"><figcaption><span class="cb-film-label">${tr('Season one','第一季')} · ${clock(index*shotSeconds)}</span><p class="cb-line cb-scene-title">${escape(evidence.title)}</p></figcaption></figure>
        <div class="cb-strip-key">${tr('Rewatch the evidence','回看作为依据的镜头')}</div><div class="cb-filmstrip" role="group" aria-label="${tr('Select a shot to interpret','选择要解读的镜头')}">${d.memories.map((item,i)=>`<button type="button" data-cb-evidence-shot="${item.id}" class="cb-shot" aria-pressed="${deskShot===item.id}"><span class="cb-shot-img"><img src="${escape(assets.memories[i])}" alt=""><span>${clock(i*shotSeconds)}</span></span><strong>${escape(item.title)}</strong></button>`).join('')}</div></div>`;
    }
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
      ${isMemory ? filmstrip(d) : `<div class="cb-cut-menu" role="group" aria-label="${tr('Compare the cuts','对照三个版本')}">${version}</div>
        <div class="cb-encounter"><p>${escape(d.encounter.text)}</p>${sound ? `<div class="cb-voice-actions">${twoLines ? soundButton('original',true)+soundButton(cut,true) : soundButton(cut)}</div>` : ''}</div>
        <p class="cb-audio-status" role="status" ${soundError?'':'hidden'}>${tr('Audio could not play. The full line appears on the still.','音频暂时无法播放，画面上可读完整台词。')}</p>`}
    </div>`;
  }
  function memories() {
    const d=data(), scene=d.memories[memory], pin=run.pinnedShot && byId(d.memories,run.pinnedShot);
    return `<div class="cb-sheet-top"><span>${tr('Shot notebook','镜头手记')}</span><span data-scene-clock>${clock(memory*shotSeconds)} – ${clock((memory+1)*shotSeconds)}</span></div>
      <div class="cb-panel-head"><h2 data-scene-heading tabindex="-1">${escape(scene.title)}</h2></div>
      <p class="cb-scene-description" data-scene-description>${escape(scene.text)}</p>
      <div class="cb-pin-line">${fromShare ? '' : `<button type="button" class="cb-pin" data-cb-action="pin" aria-pressed="${pin?.id===scene.id}">${pin?.id===scene.id ? tr('Unpin this shot','取消标记') : tr('Pin this shot','标记这个镜头')}</button>`}<span data-pin-label>${pin?tr('Pinned','已标记')+' · '+escape(pin.title):''}</span></div>
      <div class="cb-next"><p>${tr('Which moment would you take into the sequel?','看续集时，你会记住哪个瞬间？')}</p>${button('sequel',tr('Compare the sequel','看续集的三个版本'),'primary')}</div>`;
  }
  function form() {
    const d=data(), a=draft(), revision=!!entry().initial;
    const noteOpen=!!a.note || a.detail==='other' || a.showNote;
    return `<form class="cb-form"><div class="cb-panel-head"><h2 tabindex="-1">${escape(revision ? tr('Your judgment now','现在，你怎么想？') : tr('Your reading','你的判断'))}</h2><span>${escape(cutLabel(cut))}</span></div>
      ${group('continuity',tr('Is this still the Aya you know?','她还是你认识的阿遥吗？'),d.continuityOptions,a.continuity)}
      ${group('liking',tr('Do you like this ending?','你喜欢这个结局吗？'),d.likingOptions,a.liking)}
      <div class="cb-detail"><label for="cb-detail-id">${tr('Which detail mattered to you?','哪个细节影响了你？')}</label>
        <select id="cb-detail-id" name="detail"><option value="">${tr('Choose a detail','选一个细节')}</option>${d.detailOptions.map(x=>`<option value="${escape(x.id)}" ${x.id===a.detail?'selected':''}>${escape(x.label)}</option>`).join('')}</select></div>
      ${run.pinnedShot ? `<p class="cb-cited">${tr('Your pinned shot','你标记的镜头')} · ${escape(byId(d.memories,run.pinnedShot).title)}</p>` : ''}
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
  function openDeskButton() {
    return `<div class="cb-desk-launch"><span>${tr('Season one, revisited','重看第一季')}</span>${button('open-desk',tr('One shot, two readings','同一镜头，两种解读'),'secondary')}</div>`;
  }
  function evidencePanel() {
    const d=data(), shot=byId(d.memories,deskShot);
    return `<div class="cb-sheet-top"><span>${tr('Evidence notebook','镜头手记')}</span><span>${escape(shot.title)}</span></div>
      <div class="cb-panel-head"><h2 tabindex="-1">${tr('One shot, two readings','同一镜头，两种解读')}</h2></div>
      <p class="cb-disclosure">${tr('Two fictional viewers look at this exact frame.','两位虚构观众看的都是这一个镜头。')}</p>
      <div class="cb-reading-tabs" role="group" aria-label="${tr('Fictional viewers','虚构观众')}">${['Robin','Jules'].map((name,i)=>`<button type="button" data-cb-reading="${i}" aria-pressed="${selectedReading===i}">${name}</button>`).join('')}</div>
      <blockquote class="cb-desk-quote" data-desk-quote></blockquote>
      <div class="cb-other-reading"><span>${selectedReading===0?'Jules':'Robin'}</span><p>${escape(d.readings[deskShot][1-selectedReading])}</p></div>
      ${fromShare ? '' : `<div class="cb-actions">${button('desk-keep',tr('Keep my judgment','坚持原判断'),'primary')}${button('desk-revise',tr('Revise my judgment','修改判断'),'secondary')}</div>`}`;
  }
  function interpretation() {
    const d=data(), part=entry(), viewer=latestViewer();
    return `${openDeskButton()}<div class="cb-panel-head"><h2 tabindex="-1">${tr('Whose reading would you hear?','你想听谁解释？')}</h2></div>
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
      ${(p.initial.shot || final.shot) ? `<p class="cb-cited">${tr('Shot cited in the first reading','最初判断引用的镜头')} · ${escape(byId(d.memories,p.initial.shot)?.title || '—')}${p.final && p.final.shot!==p.initial.shot ? `<br>${tr('Shot cited in the final reading','最后判断引用的镜头')} · ${escape(byId(d.memories,p.final.shot)?.title || '—')}` : ''}</p>` : ''}
      ${final.note ? `<p class="cb-own-note">${escape(final.note)}</p>` : ''}
      ${p.heard.length ? `<div class="cb-heard"><small>${tr('Read audience perspectives','看过的解读')}</small><div class="cb-voices">${p.heard.map(id=>`<button type="button" data-cb-peek="${id}" aria-pressed="${peek===id}">${escape(byId(d.viewers,id).title)}</button>`).join('')}</div></div>` : ''}
      ${peek && viewer ? `<blockquote class="cb-quote"><p>${escape(viewer.quote[cut])}</p></blockquote>` : ''}
      ${openDeskButton()}
      ${p.final ? [['loss',tr('What feels missing, if anything?','你觉得少了什么吗？')],['keep',tr('What would you want a future writer to keep?','如果再改写一次，你最想保留什么？')]].filter(([field])=>!fromShare||p[field]).map(([field,label])=>
        `<div class="cb-reflect"><label for="cb-${field}">${label}</label>${fromShare ? `<p>${escape(p[field])}</p>` : `<textarea id="cb-${field}" data-cb-${field} rows="2" placeholder="${tr('Optional reflection','可以留空')}">${escape(p[field])}</textarea>`}</div>`).join('') : ''}
      ${ethics()}
      ${fromShare ? '' : `<div class="cb-actions">${button('compare',tr('Try another cut','对照另一版'),'primary')}${button('reopen',tr('Hear another reading','再听一个解读'))}</div>`}`;
  }
  function panel() {
    if (season==='memory') return memories();
    if (deskShot && entry().initial) return evidencePanel();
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
  function guestTools() {
    const recorded=entry().initial ? cut : cuts.find(id=>run.variants[id].initial);
    if(!recorded)return '';
    const url=invitationUrl(location.href,lang(),cut);
    return `<div class="cb-tools">${button('share',tr('Share this reading as a replay','分享判断回放'))}${button('download',tr('Download this visit','下载本次记录'))}
      <span>${fromShare ? tr('The replay includes the shared viewer’s notes.','回放包含分享者写下的文字。') : tr('The replay includes your judgments and notes.','回放包含你的判断和文字。')}</span></div>
      <div class="cb-invitation"><div><strong>${tr('Invite another viewer','邀请另一位观众')}</strong><p>${tr('Ask which shot shaped their reading of Aya. The invitation opens the same cut with a blank notebook.','请对方指出，哪个镜头影响了对阿遥的判断。邀请链接会打开同一版本，手记从空白开始。')}</p></div>
        <div><a data-cb-invitation href="${escape(url)}">${tr('Open guest screening','打开独立放映')}</a>${button('copy-invite',tr('Copy invitation','复制邀请链接'))}</div></div>`;
  }
  function render() {
    if (disposed) return;
    if ($('.cb-comparison')) compareOpen=$('.cb-comparison').open;
    const d=data(), active=host.contains(document.activeElement) ? document.activeElement : null;
    const title=lang()==='zh' ? `<span>${escape(d.hook).replace('。','。</span><span>')}</span>` : escape(d.hook);
    const control=active?.getAttributeNames().find(name=>name.startsWith('data-cb-'));
    const value=control ? active.getAttribute(control) : '';
    if(quoteHost) {unmountEvidence(quoteHost);quoteHost=null;}
    frameMotion?.kill();frameMotion=null;
    host.classList.add('cb');host.dataset.season=season;
    host.innerHTML=`<header class="cb-intro"><h1>${title}</h1><p>${escape(d.setup)}</p></header>
      ${fromShare ? `<div class="cb-replay"><span>${tr('A shared visitor reading','正在回看分享者的判断')}</span>${button('mine',tr('Start my own visit','进入我自己的体验'))}</div>` : ''}
      ${invite ? `<div class="cb-guest" data-guest-screening><strong>${tr('Independent screening','独立放映')} · ${escape(cutLabel(invite))}</strong><a href="?mode=story&amp;lang=${lang()}">${tr('Return to my own visit','返回我的原有记录')}</a></div>` : ''}
      <div class="cb-composition">${renderScene()}<section class="cb-panel" aria-label="${tr('Interactive screening','互动放映')}">${panel()}</section></div>
      <p class="cb-provenance">${tr('The scene, three cuts and questions are scripted. Stills and voice are AI-generated. The audience readings are fictional.','场景、三个版本和提问按研究设计编排。剧照与配音由 AI 生成，观众解读为虚构。')}</p>
      ${acrossCuts(d)}
      ${guestTools()}
      <div class="cb-status" role="status">${escape(outcome)}${shareCopy ? `<input type="url" readonly aria-label="${tr('Share link','分享链接')}" value="${escape(shareCopy)}">` : ''}</div>`;
    if(season==='memory'){moveReel(position,false);updatePlayLabel();}
    quoteHost=$('[data-desk-quote]');
    if(quoteHost)mountEvidence(quoteHost,d.readings[deskShot][selectedReading],{animate:true});
    if (control) {
      const match=Array.from(host.querySelectorAll('['+control+']')).find(el=>el.getAttribute(control)===value &&
        (control!=='data-cb-fair' || el.value===active.value));
      match?.focus({preventScroll:true});
    }
  }
  function clearFeedback() { outcome='';shareCopy=''; }
  function focusPanel() { $('.cb-panel h2')?.focus({preventScroll:true}); }
  function toCut(next) {
    stopReel();deskShot=null;stopSound();cut=next;season='sequel';editing=null;peek=null;reviewOpen=false;soundError=false;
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
    if (event.target.matches('[data-cb-seek]')) {
      stopReel();moveReel(event.target.valueAsNumber,false);updatePlayLabel();return;
    }
    if (!fromShare && event.target.matches('[data-cb-keep], [data-cb-loss]')) {
      const field=event.target, note=[...field.value].slice(0,maxContinuityNoteLength).join('');
      if(field.value!==note)field.value=note;
      run=reflect(run,cut,field.hasAttribute('data-cb-loss')?'loss':'keep',note);persist();return;
    }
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
    const a=draft(), value={continuity:a.continuity,liking:a.liking,detail:a.detail,note:a.note||'',shot:run.pinnedShot};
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
    if(cbAction==='play-reel') {
      if(playing)stopReel();
      else {
        if(position>=reelSeconds)moveReel(0,false);
        playing=true;playOrigin=performance.now()-position*1000;animation=requestAnimationFrame(tick);
      }
      updatePlayLabel();return;
    }
    if(cbAction==='pin' && !fromShare) {
      stopReel();updatePlayLabel();
      const id=data().memories[memory].id;
      run=pinShot(run,run.pinnedShot===id ? null : id);markPin();persist();return;
    }
    if(cbAction==='open-desk' || target.dataset.cbEvidenceShot) {
      if(!entry().initial)return;
      deskShot=target.dataset.cbEvidenceShot || entry().initial.shot || run.pinnedShot || data().memories[fromShare ? 0 : memory].id;
      selectedReading=0;stopSound();
      if(!fromShare) {run=compareShot(run,cut,deskShot);persist();}
      render();if(cbAction==='open-desk')focusPanel();return;
    }
    if(target.dataset.cbReading!==undefined && deskShot) {
      selectedReading=Number(target.dataset.cbReading);render();return;
    }
    if(cbAction==='leave-desk') {deskShot=null;render();focusPanel();return;}
    if(cbAction==='desk-keep'||cbAction==='desk-revise') {
      if(fromShare)return;deskShot=null;reviewOpen=false;peek=null;
      if(cbAction==='desk-keep')run=saveFinal(run,cut,entry().final || entry().initial);
      else editing=cut;
      persist();render();focusPanel();return;
    }
    if (cbCut) { if(cbCut!==cut) toCut(cbCut);return; }
    if (cbSeason || cbAction==='sequel') {
      stopReel();deskShot=null;stopSound();soundError=false;season=cbSeason || 'sequel';clearFeedback();persist();render();
      if(cbAction==='sequel') {
        if(matchMedia('(max-width:675px)').matches) {
          $('.cb-cinema').focus({preventScroll:true});$('.cb-cinema').scrollIntoView({block:'start'});
        } else focusPanel();
      }
      return;
    }
    if (cbMemory!==undefined) {stopReel();moveReel(Number(cbMemory)*shotSeconds,true);updatePlayLabel();clearFeedback();persist();return;}
    if (cbAction==='reference') {stopSound();showReference=!showReference;render();return;}
    if (cbAction==='sound') {play(target.dataset.voice);return;}
    if (cbAction==='download') {saveFile();return;}
    if (cbAction==='share' || cbAction==='copy-invite') {
      const recorded=entry().initial ? cut : cuts.find(id=>run.variants[id].initial);
      const inviting=cbAction==='copy-invite';
      const address=inviting ? invitationUrl(location.href,lang(),cut) : shareUrl(run,recorded);shareCopy='';
      try {await navigator.clipboard.writeText(address);outcome=inviting ? tr('Invitation copied.','已复制独立放映邀请。') : tr('Replay link copied.','已复制回放链接。');}
      catch {shareCopy=address;outcome=inviting ? tr('Copy this invitation.','复制这个邀请链接。') : tr('Copy this replay link.','复制这个回放链接。');}
      render();$('.cb-status input')?.select();return;
    }
    if(cbPeek){peek=peek===cbPeek ? null : cbPeek;render();return;}
    if (cbAction==='mine') {
      location.assign('?mode=story&lang='+lang());return;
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
  const visibility=()=>{if(document.hidden){stopReel();stopSound();updatePlayLabel();updateSoundControl();}};
  document.addEventListener('visibilitychange',visibility);
  const translate=()=>{stopReel();stopSound();soundError=false;clearFeedback();render();};
  const unsubscribe=onLanguageChange(translate);
  function onHash() {
    if(invite || !location.hash.startsWith(sharePrefix))return;
    const shared=readShare(); if(!shared) return;
    stopReel();deskShot=null;stopSound();run=shared.run;cut=shared.cut;season='sequel';fromShare=true;editing=null;peek=null;reviewOpen=false;showReference=false;clearFeedback();render();
  }
  window.addEventListener('hashchange',onHash);
  render();
  return {refresh:render,deactivate(){stopReel();stopSound();},destroy(){
    stopReel();frameMotion?.kill();if(quoteHost)unmountEvidence(quoteHost);document.removeEventListener('visibilitychange',visibility);
    disposed=true;stopSound();unsubscribe();window.removeEventListener('hashchange',onHash);
    host.removeEventListener('click',click);host.removeEventListener('input',input);host.removeEventListener('change',change);host.removeEventListener('submit',submit);
  }};
}
