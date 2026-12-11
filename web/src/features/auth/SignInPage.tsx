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
import { useI18n } from '@/i18n/I18nProvider';

export function SignInPage() {
  const { user, signIn } = useAuth();
  const { t, lang, problem, errorText } = useI18n();
  const s = t.signIn;
  // Demo hints are written inline below (not in src/i18n) so the production build drops them with the demo branch.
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

  useEffect(() => { document.title = `${t.nav.signIn} · Rangisha`; }, [t]);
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
    if (!normalised) errs.phone = 'PHONE_INVALID';
    if (!consent) errs.privacyConsent = 'CONSENT_REQUIRED';
    if (Object.keys(errs).length) { setFieldErr(errs); return; }
    setBusy(true);
    try {
      const ch = await api.requestOtp({ phone: normalised!, privacyConsent: consent, privacyNoticeVersion: env.privacyNoticeVersion, language: lang });
      setChallenge(ch); setCode(''); setResendIn(ch.resendAfterSeconds);
    } catch (err) {
      if (err instanceof ApiError && err.fields) setFieldErr(err.fields);
      setError(errorText(err));
    } finally { setBusy(false); }
  }

  async function verify(e: FormEvent) {
    e.preventDefault();
    if (!challenge) return;
    if (!/^\d{6}$/.test(code)) { setError(problem('CODE_FORMAT')!); return; }
    setBusy(true); setError(null);
    try {
      signIn(await api.verifyOtp({ challengeId: challenge.challengeId, code }));
      navigate(from, { replace: true, viewTransition: true });
    } catch (err) {
      setError(errorText(err));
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
          <span className="eyebrow">{t.common.stepOf(challenge ? 2 : 1, 2)}</span>
          <h1 className="signin__title">{challenge ? s.codeTitle : s.title}</h1>
          <p className="muted">{challenge ? s.sentTo(challenge.phoneMasked) : (s.reasons[from] ?? s.defaultReason)}</p>

          {error && <Alert tone="bad">{error}</Alert>}

          {!challenge ? (
            <form className="form-panel" onSubmit={requestCode} noValidate>
              <Field label={s.phone} error={fieldErr.phone}
                     hint={operator ? <span className="operator"><Icon name="check" size={14} /> {operator === 'MTN' ? 'MTN Rwanda' : 'Airtel Rwanda'}</span> : s.phoneHint}>
                <input className="input" type="tel" inputMode="tel" autoComplete="tel-national" placeholder="078 123 4567"
                       value={phone} onChange={(e) => setPhone(e.target.value)} />
              </Field>
              <label className="check">
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} aria-invalid={!!fieldErr.privacyConsent} />
                <span>{s.consent((text) => <Link to="/privacy" target="_blank">{text}</Link>)}</span>
              </label>
              {fieldErr.privacyConsent && <span className="field__error" role="alert">{problem(fieldErr.privacyConsent)}</span>}
              {import.meta.env.VITE_USE_MOCK_API !== 'false' && <p className="demo-note"><Icon name="info" size={16} /> {lang === 'rw'
                ? 'Igerageza: koresha 0788 123 456 urebe raporo z’icyitegererezo, cyangwa indi nimero ya MTN/Airtel utangire bushya'
                : 'Demo: use 0788 123 456 to see sample reports, or any MTN/Airtel number to start fresh'}</p>}
              <p className="small muted"><Icon name="phone" size={15} /> {s.smsLanguage}</p>
              <Button type="submit" block loading={busy} arrow>{s.sendCode}</Button>
            </form>
          ) : (
            <form className="form-panel" onSubmit={verify} noValidate>
              <Field label={s.code}>
                <input ref={codeRef} className="input input--code" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
                       value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
              </Field>
              {import.meta.env.VITE_USE_MOCK_API !== 'false' && <p className="demo-note"><Icon name="info" size={16} /> {lang === 'rw' ? 'Igerageza: kode ni 246810' : 'Demo: the code is 246810'}</p>}
              <Button type="submit" block loading={busy}>{s.submit}</Button>
              <div className="signin__links">
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => { setChallenge(null); setError(null); }}>
                  <Icon name="arrowLeft" size={16} /> {s.changeNumber}
                </button>
                <button type="button" className="btn btn--ghost btn--sm" disabled={resendIn > 0 || busy} onClick={() => requestCode()}>
                  {resendIn > 0 ? s.resendIn(resendIn) : s.resend}
                </button>
              </div>
            </form>
          )}
          <p className="small muted signin__safety"><Icon name="shield" size={16} /> {s.safety}</p>
        </Reveal>
      </div>
    </div>
  );
}
