import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { LogoMark } from '@/illustrations/Logo';
import { Icon } from '@/components/ui/Icon';
import { ButtonLink } from '@/components/ui/Button';
import { useAuth } from '@/auth/AuthProvider';
import { useI18n } from '@/i18n/I18nProvider';
import { useScrollFrame } from '@/motion/hooks';
import { LanguageSwitcher } from './LanguageSwitcher';

export function SiteHeader() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [solid, setSolid] = useState(pathname !== '/');
  useScrollFrame((y) => setSolid(pathname !== '/' || y > 12));
  useEffect(() => { setOpen(false); setSolid(pathname !== '/' || window.scrollY > 12); }, [pathname]);

  return (
    <header className={`site-header${solid || open ? ' site-header--solid' : ''}`}>
      <div className="container site-header__inner">
        <Link to="/" viewTransition className="brand" aria-label={t.nav.home}>
          <LogoMark /> Rangisha
        </Link>
        <div className="site-header__end">
          {/* Always visible on phones too, so nobody has to open the menu to find their language. */}
          <LanguageSwitcher className="lang-switch--header" />
          <button className="nav-toggle" aria-expanded={open} aria-controls="site-nav" onClick={() => setOpen((o) => !o)}>
            <Icon name={open ? 'close' : 'menu'} size={22} />
            <span className="sr-only">{open ? t.nav.closeMenu : t.nav.openMenu}</span>
          </button>
        </div>
        <nav id="site-nav" className={`nav${open ? ' nav--open' : ''}`} aria-label={t.nav.main}>
          <NavLink to="/report-lost" viewTransition>{t.nav.lost}</NavLink>
          <NavLink to="/report-found" viewTransition>{t.nav.found}</NavLink>
          <NavLink to="/collection-points" viewTransition>{t.nav.points}</NavLink>
          <NavLink to="/privacy" viewTransition>{t.nav.privacy}</NavLink>
          {user
            ? <ButtonLink to="/my" size="sm"><Icon name="user" size={18} /> {t.nav.my}</ButtonLink>
            : <ButtonLink to="/sign-in" size="sm" variant="outline">{t.nav.signIn}</ButtonLink>}
        </nav>
      </div>
    </header>
  );
}
