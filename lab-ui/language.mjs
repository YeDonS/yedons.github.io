const preferenceKey = 'junlu.studies.language.v1';
const listeners = new Set();
const supported = value => value === 'en' || value === 'zh';

function initialLanguage() {
  if (!globalThis.location) return 'en';
  const shared = new URL(location.href).searchParams.get('lang');
  if (supported(shared)) return shared;
  try {
    const saved = localStorage.getItem(preferenceKey);
    if (supported(saved)) return saved;
  } catch { /* The switch also works without local storage. */ }
  return /^zh(?:-|$)/i.test(navigator.language || '') ? 'zh' : 'en';
}

let current = initialLanguage();
function updateDocument() {
  if (globalThis.document) document.documentElement.lang = current === 'zh' ? 'zh-Hans' : 'en';
}
updateDocument();

export const lang = () => current;
export const tr = (english, chinese) => current === 'zh' ? chinese : english;

export function withLanguage(url) {
  const next = new URL(url, location.href);
  next.searchParams.set('lang', current);
  return next;
}

export function setLanguage(next) {
  if (!supported(next)) return;
  const previous = current;
  current = next;
  try { localStorage.setItem(preferenceKey, next); } catch { /* Private browsing. */ }
  history.replaceState(history.state, '', withLanguage(location.href));
  updateDocument();
  if (previous !== next) for (const notify of listeners) notify(next);
}

export function onLanguageChange(notify) {
  listeners.add(notify);
  return () => listeners.delete(notify);
}
