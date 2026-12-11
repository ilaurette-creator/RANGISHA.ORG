import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

const ICONS: Record<string, IconName> = { info: 'info', good: 'checkCircle', warn: 'alert', bad: 'alert' };

export function Alert({ tone = 'info', title, children, role }: {
  tone?: 'info' | 'good' | 'warn' | 'bad'; title?: ReactNode; children?: ReactNode; role?: 'alert' | 'status';
}) {
  return (
    <div className={`alert alert--${tone}`} role={role ?? (tone === 'bad' ? 'alert' : undefined)}>
      <Icon name={ICONS[tone]!} />
      <div>
        {title && <div className="alert__title">{title}</div>}
        {children && <div className="alert__body">{children}</div>}
      </div>
    </div>
  );
}
