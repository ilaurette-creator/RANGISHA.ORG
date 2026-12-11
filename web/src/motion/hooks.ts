import { useEffect, useRef, useState, type RefObject } from 'react';

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/** True once the element has scrolled into view (and stays true). */
export function useInView<T extends Element>(options: IntersectionObserverInit = { rootMargin: '0px 0px -12% 0px', threshold: 0.12 }):
  [RefObject<T | null>, boolean] {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || inView) return;
    if (typeof IntersectionObserver === 'undefined' || prefersReducedMotion()) { setInView(true); return; }
    const io = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) { setInView(true); io.disconnect(); }
    }, options);
    io.observe(el);
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inView]);
  return [ref, inView];
}

/**
 * Calls `onFrame` with the scroll position on each animation frame while the user
 * scrolls (rAF-throttled, passive listener). Skipped entirely for reduced motion.
 */
export function useScrollFrame(onFrame: (scrollY: number) => void) {
  const cb = useRef(onFrame);
  cb.current = onFrame;
  useEffect(() => {
    if (prefersReducedMotion()) return;
    let ticking = false;
    const run = () => { ticking = false; cb.current(window.scrollY); };
    const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(run); } };
    run();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => { window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); };
  }, []);
}

/** 0 → 1 as the element travels through the middle of the viewport. Written to a CSS variable. */
export function useScrollProgress<T extends HTMLElement>(cssVar = '--progress'): RefObject<T | null> {
  const ref = useRef<T>(null);
  useScrollFrame(() => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const vh = window.innerHeight;
    const start = vh * 0.75;                    // progress starts when the top passes 75% of the screen
    const total = rect.height;
    const p = Math.min(1, Math.max(0, (start - rect.top) / total));
    el.style.setProperty(cssVar, p.toFixed(3));
  });
  useEffect(() => {
    if (prefersReducedMotion()) ref.current?.style.setProperty(cssVar, '1');
  }, [cssVar]);
  return ref;
}
