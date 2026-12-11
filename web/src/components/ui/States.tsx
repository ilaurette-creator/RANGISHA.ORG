import type { ReactNode } from 'react';
import { EmptyArt } from '@/illustrations/SmallArt';
import { useI18n } from '@/i18n/I18nProvider';

export function Loading({ label }: { label?: string }) {
  const { t } = useI18n();
  return <div className="loading" role="status"><span className="spinner" aria-hidden="true" />{label ?? t.common.loading}</div>;
}

export function Empty({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return (
    <div className="empty">
      <EmptyArt />
      <h3>{title}</h3>
      {children}
    </div>
  );
}
