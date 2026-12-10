import type { Tone } from '@/lib/labels';
import { Icon, type IconName } from './Icon';

// Status is never conveyed by colour alone: every badge has an icon and a text label.
const TONE_ICON: Record<Tone, IconName> = {
  neutral: 'circle',
  info: 'info',
  good: 'check',
  warning: 'clock',
  serious: 'alert',
  critical: 'x',
};

export function Badge({ tone = 'neutral', label, icon }: { tone?: Tone; label: string; icon?: IconName }) {
  return (
    <span className={`badge badge--${tone}`}>
      <Icon name={icon ?? TONE_ICON[tone]} size={13} />
      {label}
    </span>
  );
}

/** Badge for any status enum, given its label map (see lib/labels.ts). */
export function StatusBadge<S extends string>({ status, map }: { status: S; map: Record<S, { label: string; tone: Tone }> }) {
  const meta = map[status];
  return <Badge tone={meta.tone} label={meta.label} />;
}
