import { useAuth } from '@/auth/AuthProvider';
import { api } from '@/api/endpoints';
import { useI18n } from '@/i18n/I18nProvider';
import { LANGS, type Lang } from '@/i18n/lang';

/**
 * Two-button switch: Kinyarwanda | English. Each label is written in its own language
 * (and marked with lang=...), so people can find theirs whatever the page is in.
 * When signed in, the choice is also saved on the account so SMS messages follow it.
 */
export function LanguageSwitcher({ className = '' }: { className?: string }) {
  const { lang, setLang, t } = useI18n();
  const { user } = useAuth();

  function choose(next: Lang) {
    if (next === lang) return;
    setLang(next);
    if (user) api.updatePreferences({ language: next }).catch(() => { /* the page still switches; SMS keep the old language */ });
  }

  return (
    <div className={`lang-switch ${className}`} role="group" aria-label={t.language.label}>
      {LANGS.map((l) => (
        <button key={l} type="button" lang={l} aria-pressed={lang === l} onClick={() => choose(l)} title={t.language.name[l]}>
          <span aria-hidden="true">{t.language.short[l]}</span>
          <span className="sr-only">{t.language.name[l]}</span>
        </button>
      ))}
    </div>
  );
}
