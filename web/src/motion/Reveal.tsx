import { createElement, type CSSProperties, type ReactNode } from 'react';
import { useInView } from './hooks';

/** Fades and lifts its content in when it scrolls into view. */
export function Reveal({ as = 'div', children, delay = 0, direction = 'up', className, ...rest }: {
  as?: 'div' | 'li' | 'section' | 'article' | 'p' | 'span';
  children: ReactNode; delay?: number; direction?: 'up' | 'left' | 'right' | 'zoom'; className?: string;
} & Record<string, unknown>) {
  const [ref, visible] = useInView<HTMLElement>();
  const cls = ['reveal', direction !== 'up' && `reveal--${direction}`, visible && 'is-visible', className].filter(Boolean).join(' ');
  return createElement(as, { ref, className: cls, style: { '--reveal-delay': `${delay}ms` } as CSSProperties, ...rest }, children);
}
