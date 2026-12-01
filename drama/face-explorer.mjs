import { tr, onLanguageChange } from '../lab-ui/language.mjs';

const icons = {
  graph: '<path d="m4 13 6-8 6 7m-12 1 12-1"/><circle cx="4" cy="13" r="2"/><circle cx="10" cy="5" r="2"/><circle cx="16" cy="12" r="2"/>',
  matrix: '<rect x="3" y="3" width="14" height="14" rx="1.6"/><path d="M3 10h14M10 3v14"/>',
};
const icon = name => `<svg class="fx-icon" viewBox="0 0 20 20" aria-hidden="true">${icons[name]}</svg>`;
const escape = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[char]));
const format = n => Number(n).toFixed(2).replace('-0.00', '0.00');
const letter = i => String.fromCharCode(65 + i);
const name = node => tr(node.labelEn, node.labelZh);
const between = (a, b) => a < b ? JSON.stringify([a,b]) : JSON.stringify([b,a]);
const lerp = score => Math.min(1, Math.max(0, (score + .1) / .88));

function placeFaces(nodes, edges) {
  // A convex layout keeps a third portrait off every comparison line. Minimize
  // crossings and favor short links between close neighbors, independent of selection.
  const ids = nodes.map(node => node.id);
  const n = ids.length;
  function cost(order) {
    const slot = new Map(order.map((id,i) => [id,i]));
    const chords = edges.map(edge => {
      const x = slot.get(edge.a), y = slot.get(edge.b);
      return {lo:Math.min(x,y), hi:Math.max(x,y), weight:.3 + lerp(edge.score)};
    });
    let value = 0;
    for (let i = 0; i < chords.length; i++) {
      const a = chords[i], span = a.hi - a.lo;
      value += a.weight * Math.min(span, n - span);
      for (const b of chords.slice(i+1)) {
        if ((a.lo < b.lo && b.lo < a.hi && a.hi < b.hi) ||
            (b.lo < a.lo && a.lo < b.hi && b.hi < a.hi)) value += 3;
      }
    }
    return value;
  }
  let best = ids, bestCost = cost(ids);
  for (const start of [ids, [...ids.filter((_,i)=>i%2===0), ...ids.filter((_,i)=>i%2===1)]]) {
    let order = start, score = cost(order);
    let improved;
    do {
      improved = false;
      let next = order;
      for (let i = 1; i < n; i++) for (let j = i + 1; j < n; j++) {
        const trial = [...order];
        [trial[i], trial[j]] = [trial[j], trial[i]];
        const candidate = cost(trial);
        if (candidate < score - .00001) { score = candidate; next = trial; improved = true; }
      }
      order = next;
    } while (improved);
    if (score < bestCost) { bestCost = score; best = order; }
  }
  return new Map(best.map((id,i) => {
    const theta = ((i-.5)/n) * 2 * Math.PI - Math.PI/2;
    return [id, {x:50+40*Math.cos(theta), y:50+39*Math.sin(theta)}];
  }));
}

function visibleEdges(nodes, edges, selectedId) {
  // Connect the full cast and retain each still's two nearest neighbors.
  const roots = new Map(nodes.map(node => [node.id, node.id]));
  function root(id) {
    while (roots.get(id) !== id) id = roots.get(id);
    return id;
  }
  const chosen = new Set();
  const strongest = [...edges].sort((a, b) => b.score - a.score);
  for (const edge of strongest) {
    const a = root(edge.a), b = root(edge.b);
    if (a !== b) { roots.set(a,b); chosen.add(edge.id); }
  }
  for (const node of nodes) {
    strongest.filter(edge => edge.a === node.id || edge.b === node.id).slice(0, 2).forEach(edge => chosen.add(edge.id));
  }
  const shown = edges.filter(edge => chosen.has(edge.id) && edge.id !== selectedId);
  const selected = edges.find(edge => edge.id === selectedId);
  if (selected) shown.push(selected);
  return shown;
}

function observation(edge, entry, nodeById) {
  if (!entry?.n) return null;
  const actuallySame = nodeById.get(edge.a).identity === nodeById.get(edge.b).identity;
  const errors = actuallySame ? entry.different : entry.same;
  const decisive = entry.same + entry.different;
  const kind = errors ? 'error' : decisive ? 'correct' : 'unsure';
  const word = errors ? (actuallySame ? tr('Missed match','漏认同一演员') : tr('False match','错认成同一演员'))
    : decisive ? tr('Correct call','判断正确') : tr('Unsure','不确定');
  return {kind, word};
}

export function mountFaceExplorer(host, {onSelect, onNewSet}) {
  let state = null;
  let tab = 'graph';
  let metric = 'model';
  let anchor = null;
  let previousSeedNodes = '';
  let byId, pairIndex, nodeById, letters, pt;

  function graph(selected) {
    const {nodes,edges} = state;
    const wires = visibleEdges(nodes, edges, state.selectedId).map(edge => {
      const p = pt.get(edge.a), q = pt.get(edge.b);
      const k = lerp(edge.score);
      const level = `color-mix(in srgb, var(--fx-wire-low), var(--fx-wire-high) ${k * 100}%)`;
      const text = `${letters.get(edge.a)} ↔ ${letters.get(edge.b)} · ${tr('model cosine', '模型余弦相似度')} ${format(edge.score)}`;
      const geometry = `x1="${p.x}%" y1="${p.y}%" x2="${q.x}%" y2="${q.y}%"`;
      return `<g class="fx-edge" role="button" tabindex="0" data-edge-id="${escape(edge.id)}" aria-label="${escape(text)}" aria-pressed="${edge.id === selected?.id}" style="--wire:${level};--width:${(1.15 + k*3.5).toFixed(2)}px" data-dim="${Boolean(anchor && edge.a !== anchor && edge.b !== anchor)}"><title>${escape(text)}</title><line class="fx-ink" ${geometry}/><line class="fx-hit" ${geometry}/></g>`;
    }).join('');
    const faces = nodes.map(node => {
      const point = pt.get(node.id);
      const active = node.id === selected?.a || node.id === selected?.b;
      const hint = tr(`Compare ${name(node)} with another still`, `将${name(node)}与另一张剧照比较`);
      return `<button type="button" class="fx-node" style="left:${point.x}%;top:${point.y}%" data-node-id="${escape(node.id)}" data-endpoint="${active}" aria-pressed="${anchor === node.id}" title="${escape(hint)}" aria-label="${escape(hint)}"><img src="${escape(node.image)}" alt="" draggable="false"><span aria-hidden="true">${letters.get(node.id)}</span></button>`;
    }).join('');
    const recorded = selected && state.observations?.[selected.id]?.n;
    const readout = selected ? `<span class="fx-readout-pair">${letters.get(selected.a)} <i>↔</i> ${letters.get(selected.b)}</span><span>${tr('Model cosine','模型余弦相似度')}</span><b>${format(selected.score)}</b>${recorded ? `<span class="fx-recorded">✓ ${tr('First call saved','已记录首次判断')}</span>` : ''}` : '';
    const hint = anchor ? tr(`Choose a partner for ${letters.get(anchor)}.`, `再选一张与 ${letters.get(anchor)} 比较。`) : tr('Select a line, or choose two faces.', '点一条连线，或依次选两张面孔。');
    return `<div class="fx-stage">
      <div class="fx-score">${readout}</div>
      <div class="fx-field"><svg class="fx-wires" width="100%" height="100%" aria-label="${tr('Face similarity links','面孔相似度连线')}">${wires}</svg>${faces}</div>
      <div class="fx-key"><span aria-hidden="true"></span>${tr('Thicker line · higher similarity','线越粗，相似度越高')}</div>
    </div><p class="fx-hint" role="status">${hint}</p>`;
  }

  function matrix(selected) {
    const {nodes,observations = {}} = state;
    const model = metric === 'model';
    const total = state.edges.reduce((acc, edge) => acc + (observations[edge.id]?.n || 0), 0);
    const intro = model ? tr('Pairwise cosine · −1 to 1', '两两余弦相似度 · −1 至 1')
      : tr(`${total} first ${total === 1 ? 'call' : 'calls'} on this device · one per pair`, `本组已记录 ${total} 次首次判断 · 每对限一次，仅本机`);
    const headers = nodes.map((node,i) => `<th scope="col" title="${escape(name(node))}"><span>${letter(i)}</span></th>`).join('');
    const rows = nodes.map((node,i) => {
      const cells = nodes.map(other => {
        const edge = pairIndex.get(between(node.id,other.id));
        if (!edge) return '<td class="fx-self"><span aria-hidden="true">╱</span></td>';
        const result = observation(edge,observations[edge.id],nodeById);
        const title = model ? `${tr('Model cosine','模型余弦相似度')} ${format(edge.score)}` : result?.word || tr('No first call recorded','暂无首次判断');
        const titlePair = `${letters.get(edge.a)} ↔ ${letters.get(edge.b)} · ${title}`;
        const label = model ? format(edge.score).replace(/^(-?)0\./, '$1.') : ({correct:'✓', error:'×', unsure:'?'})[result?.kind] || '–';
        // At the brightest tint, ivory text still exceeds 7:1 on the cobalt well.
        const tint = model ? `style="--tint:${Math.round(10 + lerp(edge.score) * 30)}%"` : '';
        const pairId = escape(edge.id);
        return `<td><button type="button" class="fx-cell" data-state="${model ? 'model' : result?.kind || 'empty'}" data-edge-id="${pairId}" data-cell="${i}-${letters.get(other.id)}" aria-pressed="${selected?.id === edge.id}" aria-label="${escape(titlePair)}" title="${escape(titlePair)}" ${tint}>${label}</button></td>`;
      }).join('');
      return `<tr><th scope="row"><span class="fx-row-name" title="${escape(name(node))}"><img alt="" src="${escape(node.image)}">${letter(i)}</span></th>${cells}</tr>`;
    }).join('');
    const selectedObservation = selected && observation(selected,observations[selected.id],nodeById);
    const key = model ? tr('Brighter cells indicate greater model similarity. Select a cell to compare its stills.', '颜色越亮，模型认为越相似。点选单元格可比较剧照。')
      : tr('✓ Correct   × Misidentified   ? Unsure   – Unjudged', '✓ 正确　× 误认　? 不确定　– 未判断');
    return `<div class="fx-matrix"><div class="fx-subnav" role="group" aria-label="${tr('Matrix measure','矩阵指标')}">${switchButton('model',tr('Model cosine','模型相似度'),model)}${switchButton('observed',tr('My first calls','我的首次判断'),!model)}</div><p class="fx-matrix-caption">${intro}</p>
    <div class="fx-table-wrap"><table class="fx-table"><caption class="fx-sr">${intro}</caption><thead><tr><td></td>${headers}</tr></thead><tbody>${rows}</tbody></table></div>
    <p class="fx-matrix-key">${key}</p>${!model && selectedObservation ? `<p class="fx-result">${letters.get(selected.a)} ↔ ${letters.get(selected.b)} · ${selectedObservation.word}</p>` : ''}${!model && total ? `<button type="button" class="fx-download" data-download>${tr('Export this set’s first calls (CSV)','导出本组首次判断（CSV）')}</button>` : ''}</div>
    ${model ? '' : `<p class="fx-hint">${tr('Audience confusion rates require responses from multiple viewers. These are your own first calls.', '观众混淆率需要收集多位观众的识别数据。此处仅显示你在本机的首次判断。')}</p>`}`;
  }

  function switchButton(mode,label,active,prefix='') {
    return `<button type="button" data-mode="${mode}" aria-pressed="${active}">${prefix}${label}</button>`;
  }
  function downloadJudgments() {
    const rows = [['still_a','still_b','assigned_identity_match','model_cosine','first_answer','n','model_similarity_visible']];
    for (const edge of state.edges) {
      const entry = state.observations?.[edge.id];
      if (!entry?.n) continue;
      const truth = nodeById.get(edge.a).identity === nodeById.get(edge.b).identity ? 'same' : 'different';
      const answer = ['same','different','unsure'].find(choice => entry[choice] === 1);
      rows.push([edge.a,edge.b,truth,edge.score,answer,entry.n,true]);
    }
    const csv = rows.map(row => row.map(field => '"' + String(field).replaceAll('"','""') + '"').join(',')).join('\r\n') + '\r\n';
    const url = URL.createObjectURL(new Blob([csv], {type:'text/csv;charset=utf-8'}));
    const link = document.createElement('a');
    link.href = url; link.download = 'face-map-first-judgments.csv'; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function draw() {
    if (!state) return;
    const active = document.activeElement;
    const restoreFocus = host.contains(active) && active !== host ? Array.from(active.attributes)
      .filter(attr => ['data-mode','data-node-id','data-cell','data-edge-id','data-new-set'].includes(attr.name)) : [];
    const selected = byId.get(state.selectedId);
    host.innerHTML = `<div class="fx-head"><h2>${tr('Still similarity','剧照面孔相似度')}</h2>${state.legacy ? `<button class="fx-new" type="button" data-new-set>${tr('Start a measured set','抽取实测组')}</button>` : ''}</div>
      <div class="fx-controls" role="group" aria-label="${tr('Explore faces','探索面孔')}">${switchButton('graph',tr('Network','关系网'),tab === 'graph',icon('graph'))}${switchButton('matrix',tr('Matrix','矩阵'),tab === 'matrix',icon('matrix'))}</div>
      ${tab === 'graph' ? graph(selected) : matrix(selected)}`;
    if (restoreFocus.length) host.querySelector(restoreFocus.map(attr => `[${attr.name}="${CSS.escape(attr.value)}"]`).join(''))?.focus({preventScroll:true});
  }
  function click(event) {
    const control = event.target.closest('[data-mode],[data-new-set],[data-edge-id],[data-node-id],[data-download]');
    if (!control || !host.contains(control)) return;
    if (control.hasAttribute('data-download')) { downloadJudgments(); return; }
    if (control.hasAttribute('data-new-set')) { anchor = null; onNewSet(); return; }
    if (control.dataset.mode) {
      const mode = control.dataset.mode;
      if (mode === 'model' || mode === 'observed') metric = mode;
      else tab = mode;
      anchor = null; draw(); return;
    }
    if (control.dataset.edgeId) { anchor = null; onSelect(control.dataset.edgeId); draw(); return; }
    const id = control.dataset.nodeId;
    if (anchor && id !== anchor) {
      const edge = pairIndex.get(between(anchor,id));
      anchor = null;
      if (edge) onSelect(edge.id);
    } else anchor = anchor ? null : id;
    draw();
  }
  function keyboard(event) {
    if (event.key === 'Escape' && anchor) { anchor = null; draw(); }
    if (event.target.matches('g[data-edge-id]') && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault(); click(event);
    }
  }
  host.classList.add('face-explorer');
  host.addEventListener('click',click);
  host.addEventListener('keydown',keyboard);
  const unlisten = onLanguageChange(draw);
  return {
    update(next) {
      const key = next.nodes.map(node => node.id).join('|');
      if (key !== previousSeedNodes) {
        anchor = null;
        pt = placeFaces(next.nodes,visibleEdges(next.nodes,next.edges,null));
      }
      previousSeedNodes = key;
      state = next;
      byId = new Map(next.edges.map(edge => [edge.id,edge]));
      pairIndex = new Map(next.edges.map(edge => [between(edge.a,edge.b),edge]));
      nodeById = new Map(next.nodes.map(node => [node.id,node]));
      letters = new Map(next.nodes.map((node,i) => [node.id,letter(i)]));
      draw();
    },
    destroy() {
      host.removeEventListener('click',click); host.removeEventListener('keydown',keyboard);
      unlisten(); host.replaceChildren();
    },
  };
}
