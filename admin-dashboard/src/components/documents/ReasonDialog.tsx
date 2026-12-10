import { useState } from 'react';
import type { RevealReason } from '@/api/types';
import { REVEAL_REASONS } from '@/lib/labels';
import { Button } from '@/components/ui/Button';
import { Field, Select, optionsFrom } from '@/components/ui/Form';
import { Modal } from '@/components/ui/Modal';

/** Asks why sensitive data is being accessed. The reason is written to the audit log. */
export function ReasonDialog({ open, title, defaultReason, onCancel, onConfirm, busy }: {
  open: boolean;
  title: string;
  defaultReason: RevealReason;
  onCancel: () => void;
  onConfirm: (reason: RevealReason) => void;
  busy?: boolean;
}) {
  const [reason, setReason] = useState<RevealReason>(defaultReason);
  return (
    <Modal
      open={open}
      title={title}
      onClose={onCancel}
      footer={
        <>
          <Button variant="ghost" onClick={onCancel}>Cancel</Button>
          <Button icon="eye" loading={busy} onClick={() => onConfirm(reason)}>Continue</Button>
        </>
      }
    >
      <p className="muted">
        This access is recorded in the audit log with your staff number, the time and the reason. Only access data you
        need for the task in front of you.
      </p>
      <Field label="Reason for access" required>
        {(p) => (
          <Select {...p} value={reason} onChange={(e) => setReason(e.target.value as RevealReason)} options={optionsFrom(REVEAL_REASONS)} />
        )}
      </Field>
    </Modal>
  );
}
