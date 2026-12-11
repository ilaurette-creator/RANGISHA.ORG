import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { SiteHeader } from './SiteHeader';
import { SiteFooter } from './SiteFooter';
import { useI18n } from '@/i18n/I18nProvider';

export function SiteLayout() {
  const { pathname, hash } = useLocation();
  const { t } = useI18n();
  useEffect(() => {
    document.querySelector('meta[name="description"]')?.setAttribute('content', t.meta.description);
  }, [t]);
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
    else window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname, hash]);
  return (
    <>
      <a href="#main" className="skip-link">{t.common.skip}</a>
      <div className="flag-rule" aria-hidden="true" />
      <SiteHeader />
      <main id="main" tabIndex={-1}><Outlet /></main>
      <SiteFooter />
    </>
  );
}
