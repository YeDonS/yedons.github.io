import {linkedResident, replayAddress} from './suite-links.mjs';
import {placeContinuation} from './case-nav.mjs';
import { mountHeader } from '../lab-ui/network.mjs';
import { lang, tr, onLanguageChange } from '../lab-ui/language.mjs';
import { gsap, mountEvidence, unmountEvidence } from '../lab-ui/study-motion.mjs';
import { residents, documents, decisions, conditions, sourceIdFor, distinctSources, newTrace, restoreTrace, applyTrace } from './source-data.mjs';

const host = document.getElementById('source-study');
const slot = 'junlu.source-trace.v1';
const sharePrefix = '#source-trace=';
const tx = item => item[lang()];
mountHeader(document.getElementById('site-header'), { scenario: 'advice', person: linkedResident() });
const residentAt = id => residents.find(person => person.id === id);
const shareWasRequested = location.hash.startsWith(sharePrefix);
let local = readSession();
let shared = readShare();
let state = shared || local || newTrace();
let readOnly = !!shared;
let traceAnimation = null;
let excerpt = null;
let status = shareWasRequested && !shared ? tr('This link could not be read. Your own visit is open.', '分享链接无法还原，已打开你自己的体验。') : '';
let copiedUrl = '';

function readSession() {
  try { return restoreTrace(JSON.parse(sessionStorage.getItem(slot))); } catch { return null; }
}
function readShare() {
  if (!location.hash.startsWith(sharePrefix) || location.hash.length > 1800) return null;
  try { return restoreTrace(JSON.parse(decodeURIComponent(location.hash.slice(sharePrefix.length)))); } catch { return null; }
}
function save() {
  if (readOnly) return;
  local = state;
  try { sessionStorage.setItem(slot, JSON.stringify(state)); } catch { /* In-memory visit still works. */ }
}
function urlForRun() {
  const link = replayAddress();
  link.searchParams.set('lang', lang());
  link.hash = sharePrefix + encodeURIComponent(JSON.stringify(state));
  return link.href;
}
function decisionButtons(action) {
  return '<div class="st-options">' + Object.entries(decisions).map(([id, label]) =>
    '<button type="button" data-act="' + action + '" data-id="' + id + '">' + tx(label) + '</button>'
  ).join('') + '</div>';
}

function sourcePoint(id) {
  if (id === 'brief') return 50;
  return [19, 50, 81][residents.findIndex(person => person.independent === id)];
}
function branchPath(index, target) {
  const start = [19, 50, 81][index];
  return 'M ' + start + ',74 C ' + start + ',50 ' + target + ',53 ' + target + ',23';
}
function diagram() {
  const round = state[state.mode];
  const found = distinctSources(round.seen, state.mode);
  const branches = residents.map((person, index) => {
    const observed = round.seen.includes(person.id);
    const x = [19, 50, 81][index];
    const path = observed ? branchPath(index, sourcePoint(sourceIdFor(person.id, state.mode))) : 'M ' + x + ',74 L ' + x + ',49';
    return '<path class="st-route' + (observed ? ' is-traced' : '') + (observed && state.selected === person.id ? ' is-current' : '') + '" data-path="' + person.id + '" d="' + path + '" vector-effect="non-scaling-stroke" pathLength="1"/>';
  }).join('');
  const sourceTitle = !state.before ? tr('Sources hidden','待追溯的来源') :
    found.length ? tr('Documents found','已找到的资料') : tr('Select a resident to trace the source','点一位居民，追溯出处');
  return `<section class="st-board" aria-labelledby="st-network-title">
    <div class="st-boardhead"><h2 id="st-network-title">${tr('The source map','来源关系图')}</h2><span>${tr(round.seen.length + ' / ' + residents.length + ' traced', '已追溯 ' + round.seen.length + ' / ' + residents.length + ' 人')}</span></div>
    <div class="st-diagram">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" class="st-wires">${branches}</svg>
      <p class="st-layer-label">${sourceTitle}</p>
      ${found.map(id => `<div class="st-doc" style="--x:${sourcePoint(id)}%" data-doc="${id}"><span class="st-paper-icon" aria-hidden="true"></span><span>${tx(documents[id].title)}</span></div>`).join('')}
      ${!found.length ? '<span class="st-veiled" aria-hidden="true">···</span>' : ''}
      <div class="st-residents" role="group" aria-label="${tr('View a resident’s statement and source','查看居民的说法与出处')}">
        ${residents.map((person, index) => `<button type="button" class="st-person" data-act="inspect" data-id="${person.id}" aria-pressed="${person.id === state.selected}" style="--x:${[19, 50, 81][index]}%">
          <img width="64" height="64" src="/drama/portraits/${person.portrait}.webp" alt="">
          <span>${person.name}</span></button>`).join('')}
      </div></div>
    <div class="st-mapfoot">${found.length ? tr(round.seen.length + ' traced · ' + found.length + (found.length === 1 ? ' distinct source' : ' distinct sources'), '已查 ' + round.seen.length + ' 人 · ' + found.length + ' 个不同出处') : tr('Tap a face to hear the recommendation.','点选面孔，查看本人的建议。')}</div>
  </section>`;
}
function inspection() {
  const person = residentAt(state.selected);
  const traced = state[state.mode].seen.includes(person.id);
  const doc = documents[sourceIdFor(person.id, state.mode)];
  const after = state[state.mode].after;
  let choice = '';
  if (!state.before) choice = '<h3>' + tr('Your first decision','先做一个决定') + '</h3>' + decisionButtons('before');
  else if (!traced && !readOnly) choice = '<button type="button" class="st-primary" data-act="inspect" data-id="' + person.id + '">' + tr('Trace this source','追溯这条建议') + '</button>';
  else if (traced && state[state.mode].seen.length < residents.length) {
    const next = residents.find(item => !state[state.mode].seen.includes(item.id));
    if (!readOnly) choice = '<button type="button" class="st-next" data-act="inspect" data-id="' + next.id + '">' + tr('Trace ' + next.name + '’s source','追溯 ' + next.name + ' 的出处') + '</button>';
  } else if (state[state.mode].seen.length === residents.length && !after && !readOnly) {
    choice = '<h3>' + tr('Now, what would you do?','看完出处，现在你会怎么做？') + '</h3>' + decisionButtons('after');
  }
  return `<section class="st-inspector" aria-labelledby="st-person-title">
    <div class="st-label">${tr('Resident’s statement','居民的说法')}</div>
    <h2 id="st-person-title">${person.name}</h2>
    <blockquote>${tx(person.words)}</blockquote>
    ${traced ? `<div class="st-document"><div class="st-label">${tr(person.name + '’s source', person.name + ' 的出处')}</div>
      <h3>${tx(doc.title)}</h3><small>${tx(doc.byline)}</small><div data-source-excerpt></div><p class="st-limit">${tx(doc.limit)}</p></div>` : ''}
    ${choice ? '<div class="st-choice">' + choice + '</div>' : ''}
  </section>`;
}
function results() {
  const round = state[state.mode];
  const found = distinctSources(round.seen, state.mode).length;
  if (!state.before) return '';
  const resultLine = id => {
    const after = state[id].after;
    if (!after) return '';
    const change = after === state.before ? tr('Kept','维持原判') : tr('Revised','改判');
    return `<li><span>${tx(conditions[id])}</span><strong>${tx(decisions[after])}</strong><small>${change}</small></li>`;
  };
  return `<section class="st-result" aria-label="${tr('Recorded decisions','已记录的决定')}"><div>
    <h2>${tr('Your decisions','你的决定')}</h2><ul><li><span>${tr('Before checking','查看出处前')}</span><strong>${tx(decisions[state.before])}</strong></li>${resultLine('shared')}${resultLine('separate')}</ul></div>
    <div class="st-interpret">${round.seen.length === 3 ? `<strong>${tr('3 recommendations · ' + found + (found === 1 ? ' source' : ' sources'), '3 条建议 · ' + found + ' 个出处')}</strong><p>${state.mode === 'shared' ? tr('All three statements repeat a single briefing. Its underlying observations are still unknown.','三个人都沿用同一份简报。简报依据哪些原始观察，仍然未知。') : tr('Each statement now traces to a different first-hand record. Each covers only its own observation.','三条建议分别指向三份独立的一手记录，每份只涵盖了有限的观察。')}</p>` : `<p>${tr('Trace each resident to see what they relied on.','逐一查看三位居民各自依据了什么。')}</p>`}
    ${state.mode === 'shared' && state.shared.after && !readOnly ? '<button type="button" class="st-next" data-act="mode" data-id="separate">' + tr('Compare separate records','对照独立记录') + '</button>' : ''}
    </div></section>`;
}

function draw({ animate = false, focus = '' } = {}) {
  if (excerpt) { unmountEvidence(excerpt); excerpt = null; }
  traceAnimation?.revert();
  traceAnimation = null;
  document.title = tr('Trace the sources · Proposal & Advice Lab · Jun Lu','追溯意见来源 · 提案与顾问实验 · Jun Lu');
  document.getElementById('st-title').textContent = tr('Three voices. How many sources?', '三人都同意，依据有几份？');
  document.getElementById('st-intro').textContent = tr('At a fictional market, Morgan, Casey and Drew all want the east gate to open thirty minutes earlier on Saturday. What would you do?', '在一个虚构集市里，Morgan、Casey 和 Drew 都建议周六让东门提早半小时开放。你会怎么决定？');
  const canCompare = !!state.shared.after;
  host.innerHTML = `${readOnly ? '<div class="st-shared">' + tr('Viewing a shared visit','正在回看分享的体验') + '<button type="button" data-act="mine">' + tr('Open my own visit','进入我自己的体验') + '</button></div>' : ''}
    ${canCompare ? `<div class="st-switch" role="group" aria-label="${tr('Change the source arrangement','切换来源设置')}"><strong>${tr('Keep the three statements. Change what they read.','保留三人的原话，改变他们读过的资料。')}</strong><div>${Object.entries(conditions).map(([id, label]) => `<button data-act="mode" data-id="${id}" type="button" aria-pressed="${state.mode === id}" ${readOnly && id === 'separate' && !state.separate.seen.length ? 'disabled' : ''}>${tx(label)}</button>`).join('')}</div></div>` : ''}
    <div class="st-layout">${diagram()}${inspection()}</div>${results()}
    <div class="st-tools">${state.before ? '<button type="button" data-act="share">' + tr('Share this visit','分享本次体验') + '</button><button type="button" data-act="download">' + tr('Download decisions','下载本次记录') + '</button>' : ''}
      ${state.shared.after && !readOnly ? '<button type="button" data-act="reset">' + tr('Start over','重新体验') + '</button>' : ''}</div>
    <p class="st-notice" role="status"></p><div data-link-box></div>
    <details class="st-method"><summary>${tr('About this comparison','关于这个对照')}</summary><p>${tr('The residents, their statements and all four documents are scripted. The shared briefing represents an AI summary. Switching sources keeps the recommendation and wording fixed. Both the overlap and the underlying observations change. Deciding whether to open earlier would take a trial at the gate.','居民、原话与四份资料均为本情境编写。共享简报模拟 AI 摘要。切换来源时，三人的建议和措辞保持不变。来源重合的程度和观察内容都会变化。提前开门是否合适，还需要现场试行。')}</p><p>${tr('This tab keeps your choices. A shared link includes the decisions and the sources you opened.','本标签页保留你的选择。分享链接会包含你的决定和查看过的出处。')}</p></details>`;
  placeContinuation(state[state.mode].after && host.querySelector('.st-result'));
  host.querySelector('.st-notice').textContent = status;
  if (copiedUrl) {
    const link = document.createElement('input');
    link.type = 'url'; link.readOnly = true; link.value = copiedUrl;
    link.setAttribute('aria-label', tr('Share link','分享链接'));
    host.querySelector('[data-link-box]').append(link);
  }
  excerpt = host.querySelector('[data-source-excerpt]');
  if (excerpt) mountEvidence(excerpt, tx(documents[sourceIdFor(state.selected, state.mode)].text), { animate });
  const path = host.querySelector('.st-route.is-current');
  if (animate && path) {
    traceAnimation = gsap.matchMedia();
    traceAnimation.add('(prefers-reduced-motion: no-preference)', () => {
      gsap.fromTo(path, { strokeDasharray: '1 1', strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: .58, ease: 'power2.inOut', clearProps: 'strokeDasharray,strokeDashoffset' });
    });
  }
  if (focus) host.querySelector(focus)?.focus({ preventScroll: true });
}

function ownVisit() {
  readOnly = false;
  shared = null;
  state = readSession() || newTrace();
  const url = new URL(location.href); url.hash = ''; history.replaceState(null, '', url);
  draw();
}
function download() {
  const data = { case: 'market-east-gate-v1', language: lang(), visit: state };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a'); link.href = url; link.download = 'market-source-trace.json'; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
host.addEventListener('click', async event => {
  const button = event.target.closest('button[data-act]');
  if (!button || button.disabled) return;
  const { act, id } = button.dataset;
  status = ''; copiedUrl = '';
  if (act === 'share') {
    const url = urlForRun();
    try { await navigator.clipboard.writeText(url); status = tr('Visit link copied.','已复制体验链接。'); }
    catch { copiedUrl = url; status = tr('Copy this link to share the visit.','复制下方链接即可分享。'); }
    draw({ focus: copiedUrl ? '[data-link-box] input' : '[data-act="share"]' }); return;
  }
  if (act === 'download') { download(); return; }
  if (act === 'mine') { ownVisit(); return; }
  if (readOnly) {
    if (act === 'inspect') state = { ...state, selected: id };
    else if (act === 'mode') state = { ...state, mode: id };
    else return;
  } else {
    state = act === 'reset' ? newTrace() : applyTrace(state, act, id);
    save();
  }
  const focus = act === 'inspect' ? '.st-person[data-id="' + state.selected + '"]' :
    act === 'mode' ? '[data-act="mode"][aria-pressed="true"]' :
    act === 'after' ? '[data-act="mode"][data-id="separate"]' :
    act === 'before' ? '.st-person[aria-pressed="true"]' : '';
  draw({ animate: act === 'inspect' && !!state.before, focus });
});
onLanguageChange(() => { status = ''; copiedUrl = ''; draw(); });
draw();
