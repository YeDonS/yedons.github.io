import {lang, tr, setLanguage, onLanguageChange, withLanguage} from './language.mjs';

// The two studies use these same fictional residents, coordinates and directed contacts.
export const people = [
  {id:'p1', name:'Avery', role:'Shift coordinator', x:.43, y:.42},
  {id:'p2', name:'Morgan', role:'Volunteer steward', x:.18, y:.45},
  {id:'p3', name:'Jordan', role:'Market operations lead', x:.18, y:.17},
  {id:'p4', name:'Riley', role:'Neighborhood editor', x:.47, y:.78},
  {id:'p5', name:'Sam', role:'Stall captain', x:.70, y:.26},
  {id:'p6', name:'Casey', role:'Welcome desk lead', x:.66, y:.62},
  {id:'p7', name:'Ellis', role:'Returning volunteer', x:.13, y:.75},
  {id:'p8', name:'Drew', role:'Backup crew organizer', x:.87, y:.45},
];
export const edges = [
  {from:'p2', to:'p4'}, {from:'p1', to:'p5'}, {from:'p1', to:'p6'},
  {from:'p3', to:'p7'}, {from:'p5', to:'p8'}, {from:'p6', to:'p4'}, {from:'p7', to:'p2'},
];
const byId = new Map(people.map(person => [person.id, person]));
const roles = {
  p1:'排班协调员', p2:'志愿者事务代表', p3:'集市运营负责人', p4:'社区简报编辑',
  p5:'摊位组长', p6:'接待台负责人', p7:'返场志愿者', p8:'替班协调员',
};
export function personRole(person) {
  return tr(person.role, roles[person.id] || person.role);
}
const outcomes = {
  decision:['Decision changed','决定改变'], reason:['Reason changed','理由改变'],
  wording:['Statement changed','表述改变'], evidence:['Cited sources changed','引用来源改变'],
  heard:['Different message history','收到的消息不同'], unchanged:['Unchanged','没有变化'],
  active:['Active','当前'], same:['Same performer','同一位演员'],
  different:['Different performers','不同演员'], unsure:['Undecided','尚未确定'],
};

function html(tag, className, text) {
  const item = document.createElement(tag);
  item.className = className;
  if (text !== undefined) item.textContent = text;
  return item;
}
function svg(tag, attributes) {
  const item = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attributes)) item.setAttribute(key, value);
  return item;
}

export function mountHeader(container, {scenario, person = new URL(location.href).searchParams.get('person')} = {}) {
  const inner = container.querySelector('.lab-head-inner');
  const crumbs = inner.querySelector('.lab-crumbs');
  const brand = crumbs.querySelector('.lab-brand');
  const translated = [...crumbs.querySelectorAll('[data-crumb-zh]')].map(el => {
    if (el.classList.contains('crumb-case') && scenario === 'drama' && document.getElementById('story-view')?.hidden) {
      return [el, 'Face map', '面孔关系图'];
    }
    return [el, el.textContent, el.dataset.crumbZh];
  });
  const nav = html('nav','lab-navigation');
  const links = [['drama','Character Identity in Short Drama','短剧人物认同'],['advice','Proposal & Advice Lab','提案与顾问实验']].filter(([id]) => id !== scenario).map(([id, en, zh]) => {
    const link = html('a','lab-project-link');
    nav.append(link);
    return {id, en, zh, link};
  });
  const switcher = html('div','lab-languages');
  switcher.setAttribute('role','group');
  const options = [['en','English'],['zh','中文']].map(([value,name]) => {
    const button = html('button','lab-language',name);
    button.type = 'button';
    button.lang = value === 'en' ? 'en' : 'zh-CN';
    button.addEventListener('click',() => setLanguage(value));
    switcher.append(button);
    return {value,button};
  });
  inner.append(nav, switcher);
  function updateSelected(id) {
    person = id;
    for (const {id: destination,link} of links) {
      const url = new URL(`/${destination}/`, location.origin);
      if (byId.has(id)) url.searchParams.set('person',id);
      else url.searchParams.delete('person');
      const target = withLanguage(url);
      link.href = target.pathname + target.search + target.hash;
    }
  }
  function translateHeader() {
    brand.setAttribute('aria-label',tr('Jun Lu, academic homepage','Jun Lu 学术主页'));
    crumbs.setAttribute('aria-label',tr('Breadcrumb','当前位置'));
    for (const [el,en,zh] of translated) el.textContent = tr(en,zh);
    nav.setAttribute('aria-label',tr('Other project','另一个研究项目'));
    switcher.setAttribute('aria-label',tr('Language','语言'));
    for (const {link,en,zh} of links) link.textContent = tr(en,zh);
    for (const {value,button} of options) button.setAttribute('aria-pressed',String(lang() === value));
    updateSelected(person);
  }
  onLanguageChange(translateHeader);
  translateHeader();
  return updateSelected;
}

function makePerson(person) {
  const button = html('button','net-person');
  button.type = 'button';
  button.dataset.person = person.id;
  button.style.left = `${person.x * 100}%`;
  button.style.top = `${person.y * 100}%`;
  const mark = html('span','net-person-mark');
  mark.setAttribute('aria-hidden','true');
  const name = html('span','net-person-name',person.name);
  button.append(mark,name);
  return button;
}

// Keyboard navigation follows screen position, including between disconnected branches.
function nextPerson(current, key, width, height) {
  const vectors = {ArrowLeft:[-1,0], ArrowRight:[1,0], ArrowUp:[0,-1], ArrowDown:[0,1]};
  const [vx, vy] = vectors[key];
  let closest, best = Infinity;
  for (const person of people) {
    const dx = (person.x - current.x) * width, dy = (person.y - current.y) * height;
    const forward = vx * dx + vy * dy;
    if (forward <= 0) continue;
    const across = Math.abs(vy * dx - vx * dy);
    const score = Math.hypot(dx, dy) * (1 + 2 * across / forward);
    if (score < best) { closest = person; best = score; }
  }
  return closest;
}

function edgeShape(edge, width, height) {
  const start = byId.get(edge.from), end = byId.get(edge.to);
  const x = start.x * width, y = start.y * height, u = end.x * width, v = end.y * height;
  const outsideArc = [edge.from,edge.to].includes('p3') && [edge.from,edge.to].includes('p7');
  const bend = outsideArc ? -.18 * width : 0;
  const cx = (x+u)/2 + bend, cy = (y+v)/2;
  const path = `M ${x} ${y} Q ${cx} ${cy} ${u} ${v}`;
  // A directional chevron on the visible wire stays clear of the destination's button.
  const t = .56, s = 1-t;
  const mx = s*s*x+2*s*t*cx+t*t*u, my = s*s*y+2*s*t*cy+t*t*v;
  const dx = 2*s*(cx-x)+2*t*(u-cx), dy = 2*s*(cy-y)+2*t*(v-cy);
  return {path, transform:`translate(${mx} ${my}) rotate(${Math.atan2(dy,dx)*180/Math.PI})`};
}

export function mountNetwork(container, {onSelect, onEdge} = {}) {
  const stage = html('div','net-stage');
  stage.setAttribute('role','group');
  const wires = svg('svg',{class:'net-wires',role:'group'});
  const buttons = new Map(people.map(person => [person.id,makePerson(person)]));
  const legend = html('div','net-legend');
  const fixedEdges = edges.map(contact => {
    const group = svg('g',{class:'net-edge','data-from':contact.from,'data-to':contact.to});
    const line = svg('path',{class:'net-edge-line'});
    const hit = svg('path',{class:'net-edge-hit'});
    const arrow = svg('path',{class:'net-edge-arrow',d:'M -3.6 -2.8 L 0 0 L -3.6 2.8'});
    const title = svg('title',{});
    group.append(title,line,arrow,hit);
    wires.append(group);
    return {contact,group,line,arrow,hit,title,detail:null};
  });
  stage.append(...buttons.values(), wires);
  container.classList.add('net');
  container.replaceChildren(stage,legend);

  function resize() {
    const {width,height} = stage.getBoundingClientRect();
    if (!width || !height) return;
    wires.setAttribute('viewBox',`0 0 ${width} ${height}`);
    for (const {contact,detail,line,hit,arrow} of fixedEdges) {
      const shape = edgeShape(detail || contact,width,height);
      line.setAttribute('d',shape.path);
      hit.setAttribute('d',shape.path);
      arrow.setAttribute('transform',shape.transform);
    }
  }
  const observer = new ResizeObserver(resize);
  observer.observe(stage);

  function activate(target) {
    const person = target.closest('.net-person');
    if (person) { onSelect?.(person.dataset.person); return; }
    const entry = fixedEdges.find(item => item.group.contains(target));
    if (entry?.detail) onEdge?.(entry.detail);
  }
  function click(event) { activate(event.target); }
  function keydown(event) {
    const person = byId.get(event.target.closest('.net-person')?.dataset.person);
    if (person && ['ArrowUp','ArrowLeft','ArrowDown','ArrowRight'].includes(event.key)) {
      event.preventDefault();
      const next = nextPerson(person,event.key,stage.clientWidth,stage.clientHeight);
      if (next) { onSelect?.(next.id); buttons.get(next.id).focus({preventScroll:true}); }
    } else if (!person && ['Enter',' '].includes(event.key) && event.target.closest('.net-edge')) {
      event.preventDefault();
      activate(event.target);
    }
  }
  stage.addEventListener('click',click);
  stage.addEventListener('keydown',keydown);

  let current = {selected:people[0].id};
  function update(state = current) {
    current = state;
    const {selected, nodes = {}, edges: deliveries = []} = state;
    stage.setAttribute('aria-label',tr('Relationship map. Select a resident. Use the arrow keys to move between residents.','人物关系图。可选择任一位居民，也可用方向键切换。'));
    wires.setAttribute('aria-label',tr('Message routes','消息传递路径'));
    const categories = new Set();
    for (const person of people) {
      const button = buttons.get(person.id), state = nodes[person.id] || {};
      const kind = Object.hasOwn(outcomes,state.kind) ? state.kind : 'unchanged';
      button.dataset.kind = kind;
      button.tabIndex = person.id === (selected || people[0].id) ? 0 : -1;
      button.setAttribute('aria-pressed',String(person.id === selected));
      const description = state.label || tr(...outcomes[kind]);
      button.setAttribute('aria-label',[person.name,description].join(tr(', ','，')));
      button.title = [person.name,description].join(' · ');
      if (state.kind && kind !== 'unchanged') categories.add(kind);
    }
    for (const entry of fixedEdges) {
      const {contact, group, title} = entry;
      const detail = deliveries.find(d =>
        (d.from === contact.from && d.to === contact.to) || (d.from === contact.to && d.to === contact.from)
      );
      entry.detail = detail;
      const fromName = byId.get(contact.from).name, toName = byId.get(contact.to).name;
      const description = detail?.label || tr(`${fromName} to ${toName}`,`${fromName} 传给 ${toName}`);
      title.textContent = description;
      group.dataset.kind = detail?.kind || 'unchanged';
      if (detail && onEdge) {
        group.setAttribute('role','button');group.setAttribute('tabindex','0');group.setAttribute('aria-label',description);
      } else {
        group.removeAttribute('role');group.removeAttribute('tabindex');group.removeAttribute('aria-label');
      }
    }
    legend.replaceChildren(...[...categories].map(kind => {
      const item = html('span','net-key',tr(...outcomes[kind]));item.dataset.kind = kind;return item;
    }));
    legend.hidden = !categories.size;
    resize();
  }
  const unsubscribe = onLanguageChange(() => update());
  update();
  resize();
  return {update,destroy() {
    observer.disconnect();
    unsubscribe?.();
    stage.removeEventListener('click',click); stage.removeEventListener('keydown',keydown);
    container.replaceChildren();
  }};
}
