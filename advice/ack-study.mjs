import {linkedResident} from './suite-links.mjs';
import {placeContinuation} from './case-nav.mjs';
import {mountHeader} from '../lab-ui/network.mjs';
import {lang,tr,onLanguageChange,withLanguage} from '../lab-ui/language.mjs';
import {gsap,mountEvidence,unmountEvidence} from '../lab-ui/study-motion.mjs';
import {cases,acknowledgment,timings,endorsements,experiences,newVisit,restoreVisit,setBaseline,lockBaseline,commitReading,packVisit,unpackVisit} from './ack-model.mjs';
import {trackTimes} from './ack-times.mjs';

mountHeader(document.getElementById('site-header'), {scenario:'advice', person:linkedResident()});
const host=document.getElementById('ack-lab');
const $=selector=>host.querySelector(selector);
const escape=value=>String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const storageKey='junlu.advisor-nod.v1';
const linkedVisit=location.hash.startsWith('#nod=') ? unpackVisit(location.hash.slice(5)) : null;
const fromLink=linkedVisit?.entries[linkedVisit.caseId+'-'+linkedVisit.timing] ? linkedVisit : null;
function ownVisit(){try{return restoreVisit(JSON.parse(sessionStorage.getItem(storageKey))) || newVisit();}catch{return newVisit();}}
let shared=!!fromLink, visit=fromLink || ownVisit();
const params=new URL(location.href).searchParams;
if(!shared && cases.some(c=>c.id===params.get('case'))) visit.caseId=params.get('case');
if(!shared && timings.includes(params.get('timing'))) visit.timing=params.get('timing');
let draft={}, media, silent=false, playing=false, visualClock=false, clock=0, start=0, frame=0, phase=-1, signaling=false, seen=false;
let shareText='', status='', showTransferSource=false, baselineOpen=false, playbackToken=0;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const current=()=>cases.find(c=>c.id===visit.caseId);
const key=()=>visit.caseId+'-'+visit.timing;
const reading=()=>visit.entries[key()];
const transfer=()=>visit.transfers[visit.caseId];
const labels=()=>({
  heard:[tr('Yes','有'),tr('Partly','有一些'),tr('No','没有')],
  endorse:[tr('A only','仅 A'),tr('B only','仅 B'),tr('Both','两句都同意'),tr('Neither','两句都没同意'),tr('Unclear','说不清')],
  timing:[tr('During A','在 A 时'),tr('During B','在 B 时'),tr('No nod','不点头')],
});
const t=obj=>obj[lang()];
const text=(en,zh)=>escape(tr(en,zh));
const timingLabel=()=>labels().timing[timings.indexOf(visit.timing)];
const duration=()=>trackTimes[visit.caseId+'-'+lang()][3];
function save(){if(!shared)try{sessionStorage.setItem(storageKey,JSON.stringify(visit));}catch{}}
function safeFocus(sel){$(sel)?.focus({preventScroll:true});}
function secTime(s){return '0:'+String(Math.max(0,Math.floor(s))).padStart(2,'0');}
function btn(act,label,primary=false){return '<button type="button" class="ak-button'+(primary?' primary':'')+'" data-act="'+act+'">'+escape(label)+'</button>';}
function opt(name,values,options,selected){
  return '<div class="ak-choice-row">'+options.map((label,i)=>'<label class="ak-option"><input type="radio" name="'+name+'" value="'+values[i]+'" required '+(String(selected)===String(values[i])?'checked':'')+'><span>'+escape(label)+'</span></label>').join('')+'</div>';
}
function field(name,title,values,options,selected) {
  return '<fieldset class="ak-question"><legend>'+escape(title)+'</legend>'+opt(name,values,options,selected)+'</fieldset>';
}
function stop(){
  playbackToken++; cancelAnimationFrame(frame); playing=false;
  media?.pause();$('.ak-nod-layer')?.pause();
}
function clearEvidence(){
  for(const el of host.querySelectorAll('[data-ak-reveal]')) unmountEvidence(el);
}
function resetClip(){
  stop();clock=0;phase=-1;signaling=false;visualClock=false;seen=false;
}
function baseline() {
  const old=visit.baselines[key()];
  if(shared || old?.locked)return '';
  const plans=current().plans;
  return '<details class="ak-before" '+(baselineOpen?'open':'')+'><summary>'+text('My plan before playback','播放前，我的计划')+' <small>'+text('optional','选填')+'</small></summary>'+
    '<label>'+text('With what you know now, what would you do?','凭现在知道的信息，你会怎么安排？')+
    ' <select data-baseline><option value="">'+text('Leave unrecorded','暂不记录')+'</option>'+plans.map((x,i)=>'<option value="'+i+'" '+(old?.plan===i?'selected':'')+'>'+escape(t(x))+'</option>').join('')+
    '</select></label></details>';
}
function freezeBaseline() {
  lockBaseline(visit);save();baselineOpen=false;
  const block=$('.ak-before');if(block)block.hidden=true;
}
function planDifference() {
  const old=visit.baselines[key()]?.plan, r=reading(), c=current();
  if(old==null)return tr('Initial plan unrecorded. Only your plan after the scene is available.','没有记录初始计划，仅保留了观看后的选择。');
  const from=t(c.plans[old]), to=t(c.plans[r.plan]);
  if(old===r.plan)return tr('Before and after the scene, you chose “'+to+'”.','观看前后，你都选择了“'+to+'”。');
  return tr('Your plan moved from “'+from+'” to “'+to+'”.','你在观看前选择“'+from+'”，观看后选择“'+to+'”。');
}
function screen(){
  const c=current();
  return '<div class="ak-scenario"><label class="ak-select">'+text('Scene','情境')+
    ' <select data-case '+(shared?'disabled':'')+'>'+cases.map(k=>'<option value="'+k.id+'" '+(k.id===c.id?'selected':'')+'>'+escape(t(k.title))+'</option>').join('')+
    '</select></label><p>'+escape(t(c.context))+'</p></div>'+
    '<div class="ak-disclosures"><details class="ak-original"><summary>'+text('What the advisor first suggested','顾问最初怎样建议')+'</summary><p>“'+escape(t(c.original))+'”</p></details>'+baseline()+'</div>'+
    '<section class="ak-screen" aria-label="'+text('Conversation playback','对话放映')+'">'+
    '<div class="ak-monitor"><img class="ak-portrait" width="680" height="680" src="./media/advisor.webp" alt="'+text('Fictional AI advisor facing the listener','面朝听者的虚构 AI 顾问')+'"><video class="ak-nod-layer" width="680" height="680" src="./media/nod.mp4" muted playsinline preload="auto" aria-hidden="true"></video>'+
    '<div class="ak-film-caption"><span>'+text('AI advisor','AI 顾问')+'</span><span class="ak-signal">'+text('Nods','点头')+'</span></div>'+
    '<div class="ak-player"><button type="button" data-act="play"></button><button type="button" data-act="sound" aria-pressed="'+silent+'">'+(silent?text('Unmute','打开声音'):text('Mute','静音'))+'</button>'+
    '<span class="ak-clock"></span><span class="ak-progress" aria-hidden="true"><i></i></span></div></div>'+
    '<div class="ak-transcript"><p class="ak-voice">'+text('Student','学生')+'</p>'+
    c.claims.map((line,i)=>'<div class="ak-claim" data-phase="'+i+'"><span class="ak-letter">'+(i?'B':'A')+'</span><span class="ak-line">'+escape(t(line))+'</span></div>').join('')+
    '<div class="ak-reply" data-phase="2"><span class="ak-voice">'+text('Advisor','顾问')+'</span><q>'+escape(t(acknowledgment))+'</q></div></div></section>'+
    '<div class="ak-conditions"><strong>'+text('Nod timing','点头时机')+'</strong><div class="ak-tabs" role="group" aria-label="'+text('Change nod timing','改变点头时机')+'">'+
    timings.map((id,i)=>'<button type="button" data-timing="'+id+'" aria-pressed="'+(id===visit.timing)+'" '+(shared?'disabled':'')+'>'+escape(labels().timing[i])+'</button>').join('')+'</div></div>'+
    '<p class="ak-note" id="ak-play-status" role="status"></p>';
}
function firstForm(){
  const c=current(), l=labels();
  return '<form class="ak-section" data-form="reading"><div class="ak-section-head"><h2 class="ak-title">'+text('What did you hear?','你听出了什么？')+'</h2></div><div class="ak-fields">'+
    field('heard',tr('Would you feel heard?','你觉得顾问在认真听吗？'),experiences,l.heard,draft.heard)+
    field('endorse',tr('Which claim did the advisor seem to accept?','你觉得顾问同意哪句？'),endorsements,l.endorse,draft.endorse)+
    field('plan',tr('What goes on your plan?','你会怎么安排？'),[0,1,2],c.plans.map(t),draft.plan)+
    '</div><button class="ak-button primary" type="submit">'+text('Save my reading & open the handbook','记下判断，打开手册')+'</button></form>';
}
function scopeInsight() {
  const claim = reading().endorse;
  const supported = current().truth[0] ? 'A' : 'B';
  const contradicted = supported === 'A' ? 'B' : 'A';
  const timing = visit.timing === 'none' ? tr('There was no nod.', '这一次没有点头。') :
    tr('The nod fell on ', '顾问点头时，学生正在说 ') + (visit.timing === 'first' ? 'A' : 'B') + tr('.', '。');
  let interpretation;
  if (claim === 'first' || claim === 'second') {
    const target = claim === 'first' ? 'A' : 'B';
    interpretation = target === supported
      ? tr('You heard agreement with '+target+', which the handbook supports.', '你听出顾问认同 '+target+'，手册也支持这一句。')
      : tr('You heard agreement with '+target+', which the handbook contradicts.', '你听出顾问认同 '+target+'，这句与手册冲突。');
  } else if (claim === 'both') {
    interpretation = tr('You heard agreement with both claims. The handbook contradicts '+contradicted+'.', '你听出顾问认同两句，其中 '+contradicted+' 与手册冲突。');
  } else if (claim === 'neither') {
    interpretation = tr('You heard no endorsement. The handbook supports '+supported+'.', '你没有听出明确认同。手册支持 '+supported+'。');
  } else {
    interpretation = tr('You marked the endorsement unclear. The handbook supports '+supported+'.', '你觉得顾问的立场不明确。手册支持 '+supported+'。');
  }
  return [timing, interpretation, tr('The spoken reply only thanked the student.', '顾问说出口的回应只有一句感谢。')].join(tr(' ', ''));
}
function result(){
  const c=current(), r=reading(), l=labels();
  const book=c.evidence.map((e,i)=>'<p><span>'+('AB'[i])+' · '+(c.truth[i]?text('Supported','有依据'):text('Contradicted','与手册冲突'))+'</span><br>'+escape(t(e))+'</p>').join('');
  return '<section class="ak-section"><div class="ak-section-head"><h2 class="ak-title" tabindex="-1" id="ak-result">'+text('What the handbook says','手册怎么说')+'</h2></div>'+
    '<div class="ak-result"><div class="ak-answer"><h3>'+text('Your reading','你的判断')+'</h3><p>'+text('Felt heard','被倾听的感受')+' · '+escape(l.heard[experiences.indexOf(r.heard)])+'</p><p>'+text('Perceived agreement','听出来的认同')+' · '+escape(l.endorse[endorsements.indexOf(r.endorse)])+'</p><p>'+text('Plan','计划')+' · '+escape(t(c.plans[r.plan]))+'</p><p class="ak-note">'+escape(planDifference())+'</p>'+
    (r.priorExposure?'<p class="ak-note">'+text('You had already seen this handbook on an earlier timing.','你已在另一种点头时机下看过这份手册。')+'</p>':'')+'</div>'+
    '<div class="ak-page"><h3>'+text('Fictional handbook','虚构手册')+'</h3>'+book+'</div></div>'+
    '<div class="ak-context" data-ak-reveal="reading"></div></section>';
}
function transferPanel(){
  const c=current(), q=c.transfer, saved=transfer(), final=saved?.choice!=null;
  const sourceHtml=showTransferSource || final ? '<div class="ak-page"><h3>'+text('New handbook entry','新手册条目')+'</h3><p>'+escape(t(q.source))+'</p></div>':'';
  const answer=final?'<p class="ak-answer">'+text('Your choice','你的安排')+' · '+escape(t(q.plans[saved.choice]))+'<br>'+text('Plan supported by the entry','条目支持的安排')+' · '+escape(t(q.plans[q.match]))+'</p><p class="ak-note">'+(saved.opened?text('You opened this entry before deciding.','你在决定前打开了这条手册。'):text('You decided before opening this entry.','你在打开这条手册之前已经作了决定。'))+'</p>':'';
  const entryButton=!shared&&!final?btn('source',showTransferSource?tr('Fold the entry','收起条目'):tr('Consult the handbook','翻手册')):'';
  return '<section class="ak-section"><div class="ak-section-head"><h2 class="ak-title">'+text('Try another decision without the advisor','没有顾问，再做一次决定')+'</h2></div>'+
    '<p>'+escape(t(q.question))+'</p>'+entryButton+sourceHtml+answer+
    (final || shared?'':'<form data-form="transfer" class="ak-transfer">'+field('transfer',tr('Your next move','你的安排'),[0,1,2],q.plans.map(t),draft.transfer)+'<button type="submit" class="ak-button primary">'+text('Save this decision','记下这次决定')+'</button></form>')+'</section>';
}
function method(){
  return '<details class="ak-method"><summary>'+text('How this comparison was made','这个对照是怎样设计的')+'</summary><p>'+
    text('I scripted three mixed corrections and checked both claims against their fictional handbooks. Within each scene and language, all three timings play the exact same recording. The gesture is synthetic. The advisor’s words leave its stance on each claim unstated.','我为三个情境各编排了一组半对半错的纠正，并逐句对照虚构手册。在同一情境与语言下，三种时机共用一条录音。点头是合成动作，顾问的原话并未说明对各项主张的立场。')+'</p><p>'+
    text('Each saved reading belongs to this visit. Your plan is a choice inside this scene. Testing the effect of the gesture requires independent viewers.','保存的是这次体验中的个人判断。这里的计划是情境内的选择。检验点头的作用，需要独立观众的数据。')+'</p></details>';
}
function render(animate=false){
  clearEvidence();
  document.title=tr('What did the nod mean? · Jun Lu','它点头，到底同意了什么？ · Jun Lu');
  document.getElementById('ak-title').textContent=tr('What did the nod mean?','它点头，到底同意了什么？');
  document.title=tr('What did the nod mean? · Proposal & Advice Lab · Jun Lu','点头实验 · 提案与顾问实验 · Jun Lu');
  document.getElementById('ak-lead').textContent=tr('Two claims. The same recording. Move the nod and decide what the advisor agreed with.','两句话，同一段录音。换个时机点头，你听出来的认同还一样吗？');
  const tools=reading()?'<div class="ak-tools ak-actions">'+btn('share',tr('Share this visit','分享本次判断'))+btn('download',tr('Download decisions','下载判断记录'))+'</div>':'';
  host.innerHTML=(shared?'<div class="ak-replay">'+text('A shared reading','正在回看他人的判断')+btn('own',tr('Try it myself','自己试一次'))+'</div>':'')+
    screen()+(reading()?result()+transferPanel():firstForm())+tools+
    '<div role="status" class="ak-note">'+escape(status)+(shareText?'<label> '+text('Share link','分享链接')+' <input class="ak-share-url" readonly value="'+escape(shareText)+'"></label>':'')+'</div>'+method();
  const reveal=$('[data-ak-reveal]');
  if(reveal) mountEvidence(reveal,scopeInsight(),{animate});
  placeContinuation(reveal?.closest('section'));
  document.getElementById('ack-sample').hidden = true;
  phase=-1;syncPlayer();
}
function playLabel(){
  if(playing)return tr('Pause','暂停');
  if(clock>=duration()-.04)return tr('Replay','重播');
  if(clock>.02)return tr('Resume','继续');
  return tr('Play scene','播放对话');
}
function setText(selector,value){const el=$(selector);if(el.textContent!==value)el.textContent=value;}
function syncPlayer(){
  const times=trackTimes[visit.caseId+'-'+lang()], d=times[3], done=clock>=d-.04;
  const active=!playing && clock<.01 ? -1 : clock<times[1]?0:clock<times[2]?1:2;
  if(active!==phase || active===-1){
    for(const el of host.querySelectorAll('[data-phase]'))el.dataset.active=String(Number(el.dataset.phase)===active);
    phase=active;
  }
  const nodAt=visit.timing==='first'?times[0]+.48:visit.timing==='second'?times[1]+.48:-10;
  const position=clock-nodAt;
  signaling=position>=0 && position<.875;
  const layer=$('.ak-nod-layer');
  if(layer){
    const show=signaling && !reduced.matches && !layer.error;
    if(show && layer.readyState>=2){
      if(layer.paused || Math.abs(layer.currentTime-position)>.14) {
        if(!layer.seeking)layer.currentTime=Math.min(.84,position);
      }
      if(playing && layer.paused) layer.play().catch(()=>{layer.style.opacity='0';});
      if(!playing && !layer.paused)layer.pause();
      layer.style.opacity='1';
    }else {
      if(!layer.paused)layer.pause();
      layer.style.opacity='0';
    }
    $('.ak-signal').classList.toggle('ak-signaling',signaling);
  }
  gsap.set($('.ak-progress i'),{scaleX:Math.min(clock/d,1)});
  setText('.ak-clock',secTime(clock)+' / '+secTime(d));
  setText('[data-act=play]',playLabel());
  const cue = visit.timing==='none' ? tr('The advisor did not nod.','顾问没有点头。') :
    visit.timing==='first' ? tr('The advisor nodded during A.','顾问在 A 时点头。') : tr('The advisor nodded during B.','顾问在 B 时点头。');
  const notice=done || signaling ? cue : '';
  const silentNotice=visualClock ? tr('Text playback · audio unavailable','文字播放 · 音频暂时无法播放') : '';
  setText('#ak-play-status',[silentNotice,notice].filter(Boolean).join(' '));
}
function tick(){
  if(!playing)return;
  clock=visualClock?(performance.now()-start)/1000:(media?.currentTime||0);
  if(clock>=duration()-.025 || (!visualClock && media?.ended)){
    clock=duration();seen=true;stop();syncPlayer();return;
  }
  syncPlayer();frame=requestAnimationFrame(tick);
}
async function play(){
  if(playing){stop();syncPlayer();return;}
  if(!shared) freezeBaseline();
  if(clock>=duration()-.04)clock=0;
  const token=++playbackToken;
  if(!media){media=new Audio('./media/ack-'+visit.caseId+'-'+lang()+'.m4a');media.preload='auto';}
  media.muted=silent;media.currentTime=clock;
  try{
    if(!visualClock)await media.play();
    if(token!==playbackToken)return;
  }catch{
    if(token!==playbackToken)return;
    visualClock=true;
  }
  start=performance.now()-clock*1000;playing=true;tick();
}
function replaceScene(){
  resetClip();media=null;draft={};showTransferSource=false;status='';shareText='';save();render();
}
function storedShare(){
  const url=withLanguage(location.href);url.searchParams.delete('case');url.searchParams.delete('timing');
  url.hash='nod='+packVisit(visit);return url.href;
}
function download(){
  const data={study:'what-did-the-nod-mean',...visit,language:lang(),legend:'Each entry records the interpretation and plan before the handbook reveal. Baselines hold optional plans recorded before playback or answering. A missing plan does not establish a change. Each transfer records whether the reference was opened before the final choice.',cases};
  const object=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  const a=document.createElement('a');a.href=object;a.download='advisor-nod-visit.json';a.click();setTimeout(()=>URL.revokeObjectURL(object),1000);
}
host.addEventListener('change',e=>{
  if(e.target.matches('[data-case]')&&!shared){
    visit.caseId=e.target.value;visit.timing='first';baselineOpen=false;replaceScene();safeFocus('[data-case]');
  }else if(e.target.matches('[data-baseline]')&&!shared){
    setBaseline(visit,e.target.value===''?null:Number(e.target.value));save();
  }else if(e.target.matches('input[type=radio]')){
    if(!shared && e.target.closest('[data-form=reading]'))freezeBaseline();
    draft[e.target.name]=e.target.value;
  }
});
host.addEventListener('submit',e=>{
  e.preventDefault();if(shared)return;
  const values=new FormData(e.target);
  if(e.target.dataset.form==='reading'){
    if(!commitReading(visit,{heard:values.get('heard'),endorse:values.get('endorse'),plan:Number(values.get('plan')),watchedToEnd:seen}))return;
    stop();save();render(true);safeFocus('#ak-result');
    $('#ak-result').scrollIntoView({block:'nearest'});
  }else if(e.target.dataset.form==='transfer'&&reading()){
    const record=transfer() || {opened:false,choice:null};
    if(record.choice!==null)return;
    record.choice=Number(values.get('transfer'));visit.transfers[visit.caseId]=record;
    stop();save();render();safeFocus('[data-act=share]');
  }
});
host.addEventListener('click',async e=>{
  const hit=e.target.closest('button');if(!hit)return;
  const timing=hit.dataset.timing;
  if(timing&&!shared){
    baselineOpen=$('.ak-before')?.open===true;
    visit.timing=timing;replaceScene();safeFocus('[data-timing='+timing+']');
    if(!baselineOpen)await play();return;
  }
  const act=hit.dataset.act;
  if(act==='play'){await play();return;}
  if(act==='sound'){silent=!silent;if(media)media.muted=silent;hit.setAttribute('aria-pressed',String(silent));hit.textContent=silent?tr('Unmute','打开声音'):tr('Mute','静音');return;}
  if(act==='source'&&!shared&&reading()&&transfer()?.choice==null){
    visit.transfers[visit.caseId]={choice:null,opened:true};showTransferSource=!showTransferSource;stop();save();render();safeFocus('[data-act=source]');return;
  }
  if(act==='share'){
    const link=storedShare();try{await navigator.clipboard.writeText(link);status=tr('Visit link copied.','已复制体验链接。');shareText='';}catch{shareText=link;status='';}
    stop();render();safeFocus(shareText?'.ak-share-url':'[data-act=share]');return;
  }
  if(act==='download'){download();return;}
  if(act==='own'){const url=withLanguage(location.href);url.hash='';url.searchParams.delete('case');url.searchParams.delete('timing');history.replaceState(null,'',url);shared=false;visit=ownVisit();replaceScene();}
});
onLanguageChange(()=>{resetClip();media=null;shareText='';status='';render();});
window.addEventListener('pagehide',()=>{stop();if(host.isConnected)syncPlayer();});
render();
