const address = new URL(location.href);
const market = address.searchParams.get('case') === 'market' || address.hash ||
  ['run','view','without','person'].some(key => address.searchParams.has(key));
if (market) {
  document.documentElement.classList.remove('selecting-case');
  await Promise.all([import('./app.mjs'), import('./case-nav.mjs')]);
} else {
  const next = new URL('./acknowledgment.html', address);
  next.search = address.search;
  location.replace(next.href);
}
