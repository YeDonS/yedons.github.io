import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { gsap } from 'gsap';
import AnimatedContent from '../showcase/AnimatedContent.jsx';

export { gsap };

const evidenceRoots = new WeakMap();

// Each study supplies its own evidence. Animate only the newly inspected text.
export function mountEvidence(host, text, {animate = true} = {}) {
  if (!host) return;
  const root = evidenceRoots.get(host) || createRoot(host);
  evidenceRoots.set(host, root);
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const reading = animate && !reduced
    ? createElement(AnimatedContent, {
        key: text, trigger: 'mount', duration: .32, distance: 5,
        initialOpacity: .72, ease: 'power2.out', style: {visibility: 'visible'},
      }, text)
    : text;
  flushSync(() => root.render(reading));
}

export function unmountEvidence(host) {
  const root = evidenceRoots.get(host);
  if (!root) return;
  root.unmount();
  evidenceRoots.delete(host);
}
