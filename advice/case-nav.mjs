import {onLanguageChange,tr,withLanguage} from '../lab-ui/language.mjs';

const nav = document.querySelector('[data-case-nav]');
const cases = [
  {path:'/advice/acknowledgment.html', title:() => tr('The advisor’s nod','顾问的一次点头')},
  {path:'/advice/sources.html', title:() => tr('Trace the sources','追溯意见来源')},
  {path:'/advice/after-the-talk.html', title:() => tr('After the talk','展示之后')},
  {path:'/advice/', title:() => tr('Neighborhood market','社区集市')},
];
function destination(path) {
  const url = withLanguage(new URL(path,location.origin));
  if (path === '/advice/') url.searchParams.set('case','market');
  if (path === '/advice/after-the-talk.html') {
    url.searchParams.set('mode','live');
    url.searchParams.set('example','1');
  }
  const person = new URL(location.href).searchParams.get('person');
  if (/^p[1-8]$/.test(person)) url.searchParams.set('person',person);
  return url.pathname+url.search;
}
function draw() {
  if (!nav) return;
  const current = location.pathname.replace(/index\.html$/, '');
  const items = cases.map(({path,title}) => {
    const item = document.createElement(current === path ? 'span' : 'a');
    item.textContent = title();
    if (current === path) item.setAttribute('aria-current','page');
    else {
      item.href = destination(path);
      item.addEventListener('click',() => { item.href=destination(path); });
    }
    return item;
  });
  nav.setAttribute('aria-label',tr('Advisor cases','顾问情境'));
  nav.replaceChildren(...items);
}
draw();
onLanguageChange(draw);
