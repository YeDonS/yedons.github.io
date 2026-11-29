import React, {useLayoutEffect, useRef} from 'react';
import {hydrateRoot} from 'react-dom/client';
import {gsap} from 'gsap';
import AnimatedContent from './AnimatedContent.jsx';
import {Preview} from './view.mjs';

function EvidenceTransition({children, active, delay = 0}) {
  if (!active) return <div>{children}</div>;
  return <AnimatedContent trigger="mount" duration={.25} distance={4} delay={delay}
    initialOpacity={.6} ease="power2.out" style={{visibility: 'visible'}}>
    {children}
  </AnimatedContent>;
}

function Frame({children, type, selected}) {
  const ref = useRef(null);
  const previous = useRef(selected);
  useLayoutEffect(() => {
    const old = previous.current;
    previous.current = selected;
    if (type === 'advice' && old !== selected && selected !== 'none') {
      const video = ref.current.querySelector('video');
      const media = window.matchMedia('(prefers-reduced-motion: reduce)');
      if (media.matches) return;
      let cancelled = false;
      const stop = () => {
        cancelled = true;
        video.pause();
        delete video.dataset.playing;
      };
      const start = () => { if (!cancelled) video.dataset.playing = ''; };
      video.onplaying = start;
      video.onended = stop;
      video.onerror = stop;
      media.addEventListener('change', stop);
      if (!video.getAttribute('src')) video.src = '/advice/media/nod.mp4';
      video.currentTime = 0;
      video.play().catch(stop);
      return () => {
        stop();
        media.removeEventListener('change', stop);
        video.onplaying = video.onended = video.onerror = null;
      };
    }
    if (type !== 'drama' || old === selected || (selected !== 'swap' && old !== 'swap')) return;
    const stage = ref.current;
    const photo = stage.querySelector('.pv-face-alternate');
    photo.style.backgroundImage = 'url("/drama/continuity-media/ending-swap.webp")';
    const media = gsap.matchMedia();
    media.add('(prefers-reduced-motion: no-preference)', () => {
      const open = 'inset(0% 0% 0% 0%)', closed = 'inset(0% 100% 0% 0%)';
      gsap.fromTo(photo, {clipPath: selected === 'swap' ? closed : open},
        {clipPath: selected === 'swap' ? open : closed, duration: .38, ease: 'power2.inOut', clearProps: 'clipPath'});
    }, stage);
    return () => media.revert();
  }, [selected, type]);
  return <div ref={ref} className="pv-stage">{children}</div>;
}

for (const host of document.querySelectorAll('[data-project-preview]')) {
  const data = JSON.parse(host.querySelector('script[type="application/json"]').textContent);
  hydrateRoot(host.querySelector('[data-preview-mount]'), <Preview data={data} Motion={Frame} Evidence={EvidenceTransition} />);
}
