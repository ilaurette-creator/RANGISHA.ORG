import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ApiError } from '@/api/client';
import { api } from '@/api/endpoints';
import type { OtpChallenge } from '@/api/types';
import { useAuth } from '@/auth/AuthProvider';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Icon } from '@/components/ui/Icon';
import { env } from '@/config/env';
import { PhoneArt } from '@/illustrations/Phone';
import { normaliseRwandaPhone, operatorOf } from '@/lib/phone';
import { Reveal } from '@/motion/Reveal';

const REASONS: Record<string, string> = {
  '/report-lost': 'Sign in to report a lost document. We will text you when there is news.',
  '/report-found': 'Sign in to hand in a found document. It takes about two minutes.',
  '/my': 'Sign in to see your reports and messages.',
};

export function SignInPage() {
  const { user, signIn } = useAuth();
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/my';
  const [phone, setPhone] = useState('');
  const [consent, setConsent] = useState(false);
  const [challenge, setChallenge] = useState<OtpChallenge | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [fieldErr, setFieldErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => { document.title = 'Sign in · Rangisha'; }, []);
  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);
  useEffect(() => { if (challenge) codeRef.current?.focus(); }, [challenge]);

  if (user) return <Navigate to={from} replace />;

  const normalised = normaliseRwandaPhone(phone);
  const operator = normalised ? operatorOf(normalised) : null;

  async function requestCode(e?: FormEvent) {
    e?.preventDefault();
    setError(null); setFieldErr({});
    const errs: Record<string, string> = {};
    if (!normalised) errs.phone = 'Enter a Rwandan MTN or Airtel number, like 078 123 4567.';
    if (!consent) errs.privacyConsent = 'Please accept the privacy notice to continue.';
    if (Object.keys(errs).length) { setFieldErr(errs); return; }
    setBusy(true);
    try {
      const ch = await api.requestOtp({ phone: normalised!, privacyConsent: consent, privacyNoticeVersion: env.privacyNoticeVersion });
      setChallenge(ch); setCode(''); setResendIn(ch.resendAfterSeconds);
    } catch (err) {
      if (err instanceof ApiError && err.fields) setFieldErr(err.fields);
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally { setBusy(false); }
  }

  async function verify(e: FormEvent) {
    e.preventDefault();
    if (!challenge) return;
    if (!/^\d{6}$/.test(code)) { setError('Type the 6-digit code from the SMS.'); return; }
    setBusy(true); setError(null);
    try {
      signIn(await api.verifyOtp({ challengeId: challenge.challengeId, code }));
      navigate(from, { replace: true, viewTransition: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
      if (err instanceof ApiError && (err.code === 'CODE_EXPIRED' || err.code === 'TOO_MANY_ATTEMPTS')) setChallenge(null);
    } finally { setBusy(false); }
  }

  return (
    <div className="signin">
      <div className="container signin__grid">
        <div className="signin__art" aria-hidden="true">
          <Reveal direction="zoom"><PhoneArt className="signin__phone" /></Reveal>
        </div>
        <Reveal className="card card--pad signin__card">
          <span className="eyebrow">{challenge ? 'Step 2 of 2' : 'Step 1 of 2'}</span>
          <h1 className="signin__title">{challenge ? 'Enter your code' : 'Sign in with your phone'}</h1>
          <p className="muted">{challenge ? <>We sent a 6-digit code by SMS to <strong>{challenge.phoneMasked}</strong>.</> : (REASONS[from] ?? 'No password needed: we send you a code by SMS.')}</p>

          {error && <Alert tone="bad">{error}</Alert>}

          {!challenge ? (
            <form className="form-panel" onSubmit={requestCode} noValidate>
              <Field label="Mobile number" error={fieldErr.phone}
                     hint={operator ? <span className="operator"><Icon name="check" size={14} /> {operator === 'MTN' ? 'MTN Rwanda' : 'Airtel Rwanda'}</span> : 'MTN (078, 079) or Airtel (072, 073)'}>
                <input className="input" type="tel" inputMode="tel" autoComplete="tel-national" placeholder="078 123 4567"
                       value={phone} onChange={(e) => setPhone(e.target.value)} />
              </Field>
              <label className="check">
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} aria-invalid={!!fieldErr.privacyConsent} />
                <span>I have read the <Link to="/privacy" target="_blank">privacy notice</Link>. Rangisha may use my number to send me updates about my reports.</span>
              </label>
              {fieldErr.privacyConsent && <span className="field__error" role="alert">{fieldErr.privacyConsent}</span>}
              {import.meta.env.VITE_USE_MOCK_API !== 'false' && <p className="demo-note"><Icon name="info" size={16} /> Demo: use 0788 123 456 to see sample reports, or any MTN/Airtel number to start fresh</p>}
              <Button type="submit" block loading={busy} arrow>Send me a code</Button>
            </form>
          ) : (
            <form className="form-panel" onSubmit={verify} noValidate>
              <Field label="6-digit code">
                <input ref={codeRef} className="input input--code" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
                       value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
              </Field>
              {import.meta.env.VITE_USE_MOCK_API !== 'false' && <p className="demo-note"><Icon name="info" size={16} /> Demo: the code is 246810</p>}
              <Button type="submit" block loading={busy}>Sign in</Button>
              <div className="signin__links">
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => { setChallenge(null); setError(null); }}>
                  <Icon name="arrowLeft" size={16} /> Change number
                </button>
                <button type="button" className="btn btn--ghost btn--sm" disabled={resendIn > 0 || busy} onClick={() => requestCode()}>
                  {resendIn > 0 ? `Resend code in ${resendIn}s` : 'Resend code'}
                </button>
              </div>
            </form>
          )}
          <p className="small muted signin__safety"><Icon name="shield" size={16} /> Rangisha will never call you to ask for this code. Don&apos;t share it with anyone.</p>
        </Reveal>
      </div>
    </div>
  );
}
