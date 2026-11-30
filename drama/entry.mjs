import {mountHeader} from '../lab-ui/network.mjs';
import {lang, tr, onLanguageChange} from '../lab-ui/language.mjs';

const page=new URL(location.href);
const oldRound=['seed','study','pair','first','final','person','level','pool','to','omit'];
const faceFragment=['#face-explorer','#judgment','#map','#audience','#profile'];
const requested=page.searchParams.get('mode');
const faceView=!page.hash.startsWith('#last-bus=') && requested!=='story' &&
  (requested==='faces' || oldRound.some(key=>page.searchParams.has(key)) || faceFragment.includes(page.hash));
const activeView=faceView ? 'faces' : 'story';

document.getElementById('story-view').hidden=faceView;
document.getElementById('face-view').hidden=!faceView;
document.documentElement.dataset.dramaView=activeView;
const storyText=[...document.querySelectorAll('#story-view [data-zh]')].map(el=>[el,el.textContent]);

function updateNavigation() {
  const nav=document.getElementById('drama-views');
  nav.setAttribute('aria-label',tr('Character identity studies','人物认同研究'));
  for (const link of nav.querySelectorAll('a')) {
    const view=link.dataset.view;
    link.textContent=view==='story' ? tr('Last Bus','末班车') : tr('Face Map','面孔图谱');
    if (view===activeView) {
      link.removeAttribute('href');
      link.setAttribute('aria-current','page');
    } else {
      const target=new URL('./',location.href);
      target.searchParams.set('lang',lang());
      target.searchParams.set('mode',view);
      const person = new URL(location.href).searchParams.get('person');
      if (/^p[1-8]$/.test(person)) target.searchParams.set('person',person);
      link.href=target.pathname+target.search;
    }
  }
  if (faceView) return;
  for (const [el,en] of storyText) el.textContent=tr(en,el.dataset.zh);
  document.title=tr('Last Bus · Character Identity in Short Drama · Jun Lu','末班车 · 短剧中的人物认同 · Jun Lu');
  document.querySelector('meta[name="description"]').content=tr(
    'Compare three cuts of Last Bus to see how Aya’s face, choices, and audience perspectives shape character identity.',
    '对照《末班车》的三个版本，看看阿遥的面孔、选择和不同观众的解读如何影响人物认同。');
  document.querySelector('.drama-skip').textContent=tr('Skip to the study','跳至互动体验');
  document.getElementById('research-prompt').textContent=tr('Why this scene?','为什么做这个场景？');
  document.getElementById('research-origin').textContent=tr(
    'AI short-drama comment sections drew me in. Two viewers could watch the same choice and disagree about whether the character they knew would ever make it.',
    '最早吸引我的是 AI 短剧的评论区。同一张脸、同一个选择，有人觉得「她怎么可能这样做」，也有人觉得她终于替自己做了一次决定。');
  document.getElementById('research-question').textContent=tr(
    'Which details matter to longtime viewers and newcomers, and when do their readings differ from what a face-similarity score suggests? The three viewers here are fictional. Answering that question takes accounts from real audiences.',
    '长期追剧的人和第一次看的人各自认准哪个细节？他们的判断什么时候会和面孔相似度分开？这里的三位观众是虚构的。这个问题要由真实观众的判断和理由来回答。');
}

updateNavigation();
onLanguageChange(updateNavigation);
if (faceView) {
  await import('./drama.mjs');
} else {
  mountHeader(document.getElementById('site-head'),{scenario:'drama',person:page.searchParams.get('person')});
  const {mountContinuity}=await import('./continuity-ui.mjs');
  const audio=Object.fromEntries(['en','zh'].map(language=>{
    const base='./continuity-media/'+language+'-';
    return [language,{original:base+'stay.m4a',swap:base+'stay.m4a',rewrite:base+'sea.m4a'}];
  }));
  mountContinuity(document.getElementById('continuity-case'),{media:{audio}});
}
