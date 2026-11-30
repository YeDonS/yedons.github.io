import './showcase/index.jsx';

const menu = document.querySelector('.sections-menu');
const toggle = menu.querySelector('button');
const nav = menu.querySelector('nav');
const compact = matchMedia('(max-width: 47rem)');
function setOpen(open) {
  toggle.setAttribute('aria-expanded', String(open));
  nav.hidden = compact.matches && !open;
}
function fitMenu() {
  toggle.hidden = !compact.matches;
  setOpen(false);
}
fitMenu();
compact.addEventListener('change', fitMenu);
toggle.addEventListener('click', () => setOpen(nav.hidden));
menu.addEventListener('click', event => {
  if (event.target.closest('a')) setOpen(false);
});
document.addEventListener('click', event => {
  if (!menu.contains(event.target)) setOpen(false);
});
menu.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || nav.hidden || !compact.matches) return;
  setOpen(false);
  toggle.focus();
});
