import {linkedResident} from './suite-links.mjs';
import {onLanguageChange, tr, withLanguage} from '../lab-ui/language.mjs';
import {people} from '../lab-ui/network.mjs';

const navigation = document.querySelector('[data-case-nav]');
const indicator = document.querySelector('[data-suite-resident]');
const labels = [...document.querySelectorAll('[data-suite-zh]')].map(element => ({
  element, english: element.textContent, chinese: element.dataset.suiteZh
}));
const links = [...document.querySelectorAll('[data-suite-link]')].map(element => ({
  element, address: new URL(element.getAttribute('href'), location.href)
}));

function syncLinks() {
  const id = linkedResident();
  const resident = people.find(person => person.id === id);
  for (const {element, address} of links) {
    const url = withLanguage(address);
    if (resident) url.searchParams.set('person', resident.id);
    element.href = url.pathname + url.search + url.hash;
  }
  if (indicator) {
    indicator.hidden = !resident;
    indicator.textContent = resident ? tr('Linked market resident · ', '关联的集市居民 · ') + resident.name : '';
  }
}

function translate() {
  navigation?.setAttribute('aria-label', tr('Proposal and advice studies', '提案与顾问研究'));
  for (const {element, english, chinese} of labels) element.textContent = tr(english, chinese);
  syncLinks();
}
translate();
onLanguageChange(translate);
window.addEventListener('market-selection-change', syncLinks);
window.addEventListener('pageshow', syncLinks);

const continuation = document.querySelector('.suite-next');
const page = continuation?.parentElement;
export function placeContinuation(after) {
  if (!continuation) return;
  if (after) after.after(continuation);
  else page.append(continuation);
}
