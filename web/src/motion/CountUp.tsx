import { useEffect, useState } from 'react';
import { prefersReducedMotion, useInView } from './hooks';

/** Counts from 0 to `value` once visible. Screen readers get the final value straight away. */
export function CountUp({ value, duration = 1400, suffix = '' }: { value: number; duration?: number; suffix?: string }) {
  const [ref, visible] = useInView<HTMLSpanElement>();
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (!visible) return;
    if (prefersReducedMotion()) { setShown(value); return; }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      setShown(Math.round(value * (1 - Math.pow(1 - t, 3))));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [visible, value, duration]);
  const text = `${value.toLocaleString('en-GB')}${suffix}`;
  return (
    <span ref={ref}>
      <span aria-hidden="true">{shown.toLocaleString('en-GB')}{suffix}</span>
      <span className="sr-only">{text}</span>
    </span>
  );
}
