document.documentElement.classList.remove('selecting-case');
await Promise.all([import('./app.mjs'), import('./case-nav.mjs')]);
