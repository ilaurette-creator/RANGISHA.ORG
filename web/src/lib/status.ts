import type { FoundStatus, LostStatus, RecoveryStatus } from '@/api/types';

/** Badge colours per status. The labels are in t.status (src/i18n). */
export type Tone = 'good' | 'info' | 'warn' | 'bad' | 'neutral';
export const LOST_STATUS: Record<LostStatus, Tone> = {
  OPEN: 'info',
  POSSIBLE_MATCH: 'good',
  RECOVERY_REQUESTED: 'warn',
  RECOVERED: 'good',
  CLOSED: 'neutral',
  EXPIRED: 'neutral',
};
export const FOUND_STATUS: Record<FoundStatus, Tone> = {
  SUBMITTED: 'warn',
  UNDER_REVIEW: 'info',
  AVAILABLE: 'info',
  MATCHED: 'good',
  RECOVERY_REQUESTED: 'good',
  RETURNED: 'good',
  REJECTED: 'bad',
  TRANSFERRED: 'neutral',
};
export const RECOVERY_STATUS: Record<RecoveryStatus, Tone> = {
  SUBMITTED: 'info',
  UNDER_REVIEW: 'info',
  INFO_REQUESTED: 'warn',
  APPROVED: 'good',
  REJECTED: 'bad',
  COMPLETED: 'good',
};

