'use client';

import { useEffect } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';

gsap.registerPlugin(ScrollTrigger, SplitText);

/**
 * GSAP animations for the landing page.
 * - Hero title animates word by word (words, not characters, so Arabic letters stay joined).
 * - Every [data-reveal] element fades up when it scrolls into view; [data-reveal-group] staggers its children.
 */
export default function LandingMotion() {
  useEffect(() => {
    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const title = document.querySelector<HTMLElement>('[data-hero-title]');
      if (title) {
        const split = SplitText.create(title, { type: 'words', mask: 'words' });
        gsap.from(split.words, { yPercent: 110, duration: 0.9, ease: 'power4.out', stagger: 0.06 });
      }
      gsap.utils.toArray<HTMLElement>('[data-count]').forEach((el) => {
        const end = Number(el.dataset.count);
        const o = { v: 0 };
        gsap.to(o, { v: end, duration: 1.4, ease: 'power2.out', delay: 0.4, onUpdate: () => (el.textContent = String(Math.round(o.v))) });
      });
      gsap.utils.toArray<HTMLElement>('[data-reveal]').forEach((el) => {
        const kids = el.hasAttribute('data-reveal-group') ? Array.from(el.children) : [];
        gsap.set(el, { opacity: 1 });
        gsap.from(kids.length ? kids : el, {
          y: 32,
          opacity: 0,
          duration: 0.8,
          ease: 'power3.out',
          stagger: 0.08,
          scrollTrigger: { trigger: el, start: 'top 85%', once: true },
        });
      });
    });
    return () => mm.revert();
  }, []);
  return null;
}
