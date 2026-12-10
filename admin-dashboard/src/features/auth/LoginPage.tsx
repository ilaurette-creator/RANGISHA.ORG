import { useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ApiError } from '@/api/client';
import { useAuth } from '@/auth/useAuth';
import { env } from '@/config/env';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Field, TextInput } from '@/components/ui/Form';
import { Icon } from '@/components/ui/Icon';
import { Logo } from '@/components/layout/Logo';
import { DemoAccounts } from './DemoAccounts';

export function LoginPage() {
  const { status, startLogin, completeLogin, signOutReason } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? '/';

  const [step, setStep] = useState<'credentials' | 'mfa'>('credentials');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [mfaToken, setMfaToken] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (status === 'signed-in') return <Navigate to={from} replace />;

  const fail = (e: unknown) => setError(e instanceof ApiError ? e.message : 'Sign-in failed. Please try again.');

  const submitCredentials = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Enter your work email and password.');
      return;
    }
    setBusy(true);
    try {
      setMfaToken(await startLogin(email.trim(), password));
      setPassword(''); // do not keep the password in memory longer than needed
      setStep('mfa');
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const submitCode = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!/^\d{6}$/.test(code)) {
      setError('Enter the 6-digit code from your authenticator app.');
      return;
    }
    setBusy(true);
    try {
      await completeLogin(mfaToken!, code);
      navigate(from, { replace: true });
    } catch (err) {
      fail(err);
      setCode('');
      if (err instanceof ApiError && (err.code === 'MFA_EXPIRED' || err.code === 'ACCOUNT_LOCKED')) setStep('credentials');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login">
      <div className="login__panel">
        <div className="login__brand">
          <Logo size={40} />
          <div>
            <h1>Rangisha Admin</h1>
            <p className="muted">Document recovery · staff access</p>
          </div>
        </div>

        {signOutReason === 'idle' && (
          <Alert tone="info" title="Signed out for inactivity">You were signed out after {env.idleTimeoutMinutes} minutes without activity.</Alert>
        )}
        {signOutReason === 'expired' && <Alert tone="warning" title="Session expired">Please sign in again.</Alert>}
        {error && <Alert tone="critical">{error}</Alert>}

        {step === 'credentials' ? (
          <form onSubmit={submitCredentials} noValidate className="stack">
            <Field label="Work email" required>
              {(p) => (
                <TextInput {...p} type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)}
                  maxLength={254} autoFocus />
              )}
            </Field>
            <Field label="Password" required>
              {(p) => (
                <div className="input-with-action">
                  <TextInput {...p} type={showPassword ? 'text' : 'password'} autoComplete="current-password" value={password}
                    onChange={(e) => setPassword(e.target.value)} maxLength={256} />
                  <button type="button" className="icon-btn" onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword}>
                    <Icon name={showPassword ? 'eyeOff' : 'eye'} />
                  </button>
                </div>
              )}
            </Field>
            <Button type="submit" loading={busy} className="btn--block">Continue</Button>
          </form>
        ) : (
          <form onSubmit={submitCode} noValidate className="stack">
            <p>
              <Icon name="key" size={16} /> Enter the 6-digit code from your authenticator app for <strong>{email}</strong>.
            </p>
            <Field label="Verification code" required>
              {(p) => (
                <TextInput {...p} inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6}
                  value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} className="input input--code" autoFocus />
              )}
            </Field>
            <Button type="submit" loading={busy} className="btn--block">Verify and sign in</Button>
            <Button variant="ghost" onClick={() => { setStep('credentials'); setCode(''); setMfaToken(null); setError(null); }}>
              Use a different account
            </Button>
          </form>
        )}

        <p className="login__notice">
          <Icon name="lock" size={14} /> For authorised Rangisha staff only. All activity is recorded. Never share your password or codes.
        </p>
      </div>

      {import.meta.env.VITE_USE_MOCK_API !== 'false' && (
        <DemoAccounts disabled={step !== 'credentials'} onPick={(e, pw) => { setEmail(e); setPassword(pw); setError(null); }} />
      )}
    </div>
  );
}
