import type { FoundStatus, LostStatus, RecoveryStatus } from '@/api/types';

type Tone = 'good' | 'info' | 'warn' | 'bad' | 'neutral';
export const LOST_STATUS: Record<LostStatus, { label: string; tone: Tone }> = {
  OPEN: { label: 'Searching', tone: 'info' },
  POSSIBLE_MATCH: { label: 'Possible match found', tone: 'good' },
  RECOVERY_REQUESTED: { label: 'Recovery requested', tone: 'warn' },
  RECOVERED: { label: 'Returned to you', tone: 'good' },
  CLOSED: { label: 'Closed', tone: 'neutral' },
  EXPIRED: { label: 'Expired', tone: 'neutral' },
};
export const FOUND_STATUS: Record<FoundStatus, { label: string; tone: Tone }> = {
  SUBMITTED: { label: 'Waiting for photos', tone: 'warn' },
  UNDER_REVIEW: { label: 'Being checked', tone: 'info' },
  AVAILABLE: { label: 'Published for matching', tone: 'info' },
  MATCHED: { label: 'Owner may be found', tone: 'good' },
  RECOVERY_REQUESTED: { label: 'Owner is claiming it', tone: 'good' },
  RETURNED: { label: 'Returned to owner', tone: 'good' },
  REJECTED: { label: 'Not accepted', tone: 'bad' },
  TRANSFERRED: { label: 'Sent to issuing office', tone: 'neutral' },
};
export const RECOVERY_STATUS: Record<RecoveryStatus, { label: string; tone: Tone }> = {
  SUBMITTED: { label: 'Submitted', tone: 'info' },
  UNDER_REVIEW: { label: 'Being verified', tone: 'info' },
  INFO_REQUESTED: { label: 'More information needed', tone: 'warn' },
  APPROVED: { label: 'Approved: ready to collect', tone: 'good' },
  REJECTED: { label: 'Not approved', tone: 'bad' },
  COMPLETED: { label: 'Collected', tone: 'good' },
};

