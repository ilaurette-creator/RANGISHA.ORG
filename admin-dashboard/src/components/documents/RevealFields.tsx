import { useEffect, useState } from 'react';
import type { RevealedFields, RevealReason } from '@/api/types';
import { ApiError } from '@/api/client';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { DescriptionList } from '@/components/ui/DescriptionList';
import { ReasonDialog } from './ReasonDialog';

const VISIBLE_FOR_MS = 60_000;

/**
 * Masked personal fields with an audited "reveal" for staff holding
 * pii:view_decrypted. Revealed values are kept in memory for 60 seconds only.
 */
export function RevealFields({ masked, canReveal, reveal, defaultReason }: {
  masked: { docNumber: string | null; holderName: string | null; dateOfBirth: string | null };
  canReveal: boolean;
  reveal: (reason: RevealReason) => Promise<RevealedFields>;
  defaultReason: RevealReason;
}) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [values, setValues] = useState<RevealedFields | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!values) return;
    const t = setTimeout(() => setValues(null), VISIBLE_FOR_MS);
    return () => clearTimeout(t);
  }, [values]);

  const shown = values ?? masked;
  return (
    <div className="reveal">
      <DescriptionList
        columns={3}
        items={[
          { label: 'Document number', value: <span className="mono">{shown.docNumber ?? '—'}</span> },
          { label: 'Name on document', value: shown.holderName ?? '—' },
          { label: 'Date of birth', value: <span className="mono">{shown.dateOfBirth ?? '—'}</span> },
        ]}
      />
      {canReveal && (
        <div className="reveal__actions">
          {values ? (
            <>
              <span className="muted">Full details shown for 60 seconds. This access was recorded.</span>
              <Button size="sm" variant="ghost" icon="eyeOff" onClick={() => setValues(null)}>Hide</Button>
            </>
          ) : (
            <Button size="sm" variant="secondary" icon="eye" onClick={() => setAsking(true)}>Reveal full details</Button>
          )}
        </div>
      )}
      {error && <Alert tone="critical">{error}</Alert>}
      <ReasonDialog
        open={asking}
        title="Reveal personal details"
        defaultReason={defaultReason}
        busy={busy}
        onCancel={() => setAsking(false)}
        onConfirm={async (reason) => {
          setBusy(true);
          setError(null);
          try {
            setValues(await reveal(reason));
          } catch (e) {
            setError(e instanceof ApiError ? e.message : 'Could not reveal details.');
          } finally {
            setBusy(false);
            setAsking(false);
          }
        }}
      />
    </div>
  );
}
