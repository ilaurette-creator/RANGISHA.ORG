import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ApiError } from '@/api/client';
import { queryClient } from '@/app/queryClient';
import { formatDate as fmtDate, formatRange as fmtRange } from '@/lib/format';
import { en, type Messages } from './en';
import { rw } from './rw';
import { langStore, type Lang } from './lang';

const MESSAGES: Record<Lang, Messages> = { en, rw };

interface I18n {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: Messages;
  /** Turns a validation code such as "TEXT_TOO_LONG:300" into a sentence. Plain sentences pass through. */
  problem: (code: string | null | undefined) => string | undefined;
  /** A sentence for any thrown error: known API codes are translated here, others use the server's message. */
  errorText: (err: unknown) => string;
  formatDate: (iso: string | null | undefined) => string;
  formatRange: (from: string, to: string) => string;
}

const I18nContext = createContext<I18n | null>(null);

export function translateProblem(t: Messages, code: string | null | undefined): string | undefined {
  if (!code) return undefined;
  const i = code.indexOf(':');
  const key = (i === -1 ? code : code.slice(0, i)) as keyof Messages['problems'];
  const arg = i === -1 ? '' : code.slice(i + 1);
  const fn = t.problems[key] as ((a: string) => string) | undefined;
  return fn ? fn(arg) : code;
}

export function translateError(t: Messages, err: unknown): string {
  if (err instanceof ApiError) return t.apiErrors[err.code] ?? (err.message || t.apiErrors.ERROR!);
  return t.apiErrors.ERROR!;
}

export function I18nProvider({ children, initial }: { children: ReactNode; initial?: Lang }) {
  const [lang, setLangState] = useState<Lang>(initial ?? langStore.get());
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  const setLang = useCallback((l: Lang) => {
    langStore.set(l);
    setLangState(l);
    // Some text comes from the server (collection point names, opening hours): fetch it again in the new language.
    void queryClient.invalidateQueries();
  }, []);

  const value = useMemo<I18n>(() => {
    const t = MESSAGES[lang];
    return {
      lang, setLang, t,
      problem: (code) => translateProblem(t, code),
      errorText: (err) => translateError(t, err),
      formatDate: (iso) => fmtDate(iso, lang),
      formatRange: (from, to) => fmtRange(from, to, lang),
    };
  }, [lang, setLang]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18n {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside I18nProvider');
  return ctx;
}
