/** The site's languages. The database also allows 'fr' (see users.preferred_language) for later. */
export type Lang = 'rw' | 'en';
export const LANGS: Lang[] = ['rw', 'en'];

const STORAGE_KEY = 'rangisha.lang';    // a preference only: no personal data

function isLang(v: unknown): v is Lang { return v === 'rw' || v === 'en'; }

/**
 * Order of preference:
 *   1. ?lang=rw or ?lang=en in the link (so SMS links can open in the right language),
 *   2. the choice saved on this device,
 *   3. the browser's language list, if it includes Kinyarwanda,
 *   4. English.
 */
export function detectLang(): Lang {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get('lang');
    if (isLang(fromUrl)) return fromUrl;
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (isLang(saved)) return saved;
  } catch { /* storage may be blocked: fall through */ }
  const prefs = typeof navigator === 'undefined' ? [] : (navigator.languages?.length ? navigator.languages : [navigator.language]);
  return prefs.some((l) => /^rw(-|$)/i.test(l)) ? 'rw' : 'en';
}

let current: Lang = typeof window === 'undefined' ? 'en' : detectLang();

/** Read by the API client (Accept-Language) outside React. */
export const langStore = {
  get: (): Lang => current,
  set(lang: Lang) {
    current = lang;
    try { window.localStorage.setItem(STORAGE_KEY, lang); } catch { /* ignore */ }
    document.documentElement.lang = lang;
  },
};
