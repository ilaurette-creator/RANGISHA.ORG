import type { RoleCode } from '@/api/types';
import { ROLE_LABELS } from '@/config/permissions';
import { Button } from '@/components/ui/Button';

// Demo credentials exist ONLY in the mock API and are never valid against the
// real backend. This module is only referenced behind a build-time check of
// VITE_USE_MOCK_API, so a production build (VITE_USE_MOCK_API=false) drops it.
const DEMO_ACCOUNTS: { role: RoleCode; email: string }[] = [
  { role: 'SUPER_ADMIN', email: 'super.admin@rangisha.test' },
  { role: 'DOCUMENT_REVIEWER', email: 'reviewer@rangisha.test' },
  { role: 'DOCUMENT_UPLOADER', email: 'uploader@rangisha.test' },
];
const DEMO_PASSWORD = 'Rangisha#Demo2026';
const DEMO_CODE = '246810';

export function DemoAccounts({ disabled, onPick }: { disabled: boolean; onPick: (email: string, password: string) => void }) {
  return (
    <aside className="login__demo" aria-label="Demo accounts">
      <h2>Demo accounts</h2>
      <p className="muted">
        Mock API only: fictional data, not valid on the real system. Password <code>{DEMO_PASSWORD}</code>, verification
        code <code>{DEMO_CODE}</code>.
      </p>
      <ul>
        {DEMO_ACCOUNTS.map((a) => (
          <li key={a.email}>
            <div>
              <strong>{ROLE_LABELS[a.role]}</strong>
              <span className="muted">{a.email}</span>
            </div>
            <Button size="sm" variant="secondary" disabled={disabled} onClick={() => onPick(a.email, DEMO_PASSWORD)}>Use</Button>
          </li>
        ))}
      </ul>
    </aside>
  );
}
