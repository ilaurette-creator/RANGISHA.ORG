import type { ReactNode } from 'react';
import { ApiError } from '@/api/client';
import { Icon, type IconName } from './Icon';

export function Spinner({ size = 20 }: { size?: number }) {
  return <span className="spinner" style={{ width: size, height: size }} role="status" aria-label="Loading" />;
}

export function LoadingState({ label = 'Loading…', fullPage = false }: { label?: string; fullPage?: boolean }) {
  return (
    <div className={`state ${fullPage ? 'state--page' : ''}`}>
      <Spinner size={28} />
      <p className="state__text">{label}</p>
    </div>
  );
}

export function EmptyState({ title, message, icon = 'inbox', action }: { title: string; message?: string; icon?: IconName; action?: ReactNode }) {
  return (
    <div className="state">
      <Icon name={icon} size={32} className="state__icon" />
      <p className="state__title">{title}</p>
      {message && <p className="state__text">{message}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = error instanceof ApiError ? error.message : 'Something went wrong while loading this page.';
  return (
    <div className="state state--error" role="alert">
      <Icon name="alert" size={32} className="state__icon" />
      <p className="state__title">Could not load</p>
      <p className="state__text">{message}</p>
      {onRetry && <button type="button" className="btn btn--secondary btn--sm" onClick={onRetry}>Try again</button>}
    </div>
  );
}
