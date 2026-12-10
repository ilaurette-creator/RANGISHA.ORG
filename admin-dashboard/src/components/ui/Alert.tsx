import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

type AlertTone = 'info' | 'good' | 'warning' | 'critical';
const ICONS: Record<AlertTone, IconName> = { info: 'info', good: 'check', warning: 'alert', critical: 'alert' };

export function Alert({ tone = 'info', title, children }: { tone?: AlertTone; title?: string; children?: ReactNode }) {
  return (
    <div className={`alert alert--${tone}`} role={tone === 'critical' ? 'alert' : 'status'}>
      <Icon name={ICONS[tone]} size={18} className="alert__icon" />
      <div>
        {title && <p className="alert__title">{title}</p>}
        {children && <div className="alert__body">{children}</div>}
      </div>
    </div>
  );
}
