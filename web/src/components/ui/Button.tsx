import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import { Icon } from './Icon';

type Variant = 'primary' | 'green' | 'yellow' | 'outline' | 'ghost';
interface Common { variant?: Variant; size?: 'md' | 'sm'; block?: boolean; arrow?: boolean; loading?: boolean; children: ReactNode }

function classes({ variant = 'primary', size = 'md', block }: Common, extra?: string) {
  return ['btn', `btn--${variant}`, size === 'sm' && 'btn--sm', block && 'btn--block', extra].filter(Boolean).join(' ');
}

export function Button({ variant, size, block, arrow, loading, children, className, disabled, type = 'button', ...rest }:
  Common & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type={type} className={classes({ variant, size, block, children }, className)} disabled={disabled || loading}
            aria-busy={loading || undefined} {...rest}>
      {loading && <span className="spinner" aria-hidden="true" />}
      {children}
      {arrow && !loading && <Icon name="arrowRight" size={18} className="btn__arrow" />}
    </button>
  );
}

/** A link that looks like a button. Uses the View Transitions API for a smooth page change. */
export function ButtonLink({ variant, size, block, arrow, children, className, ...rest }: Common & LinkProps) {
  return (
    <Link viewTransition className={classes({ variant, size, block, children }, className)} {...rest}>
      {children}
      {arrow && <Icon name="arrowRight" size={18} className="btn__arrow" />}
    </Link>
  );
}
