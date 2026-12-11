import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { LogoMark } from '@/illustrations/Logo';
import { Icon } from '@/components/ui/Icon';
import { ButtonLink } from '@/components/ui/Button';
import { useAuth } from '@/auth/AuthProvider';
import { useScrollFrame } from '@/motion/hooks';

export function SiteHeader() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [solid, setSolid] = useState(pathname !== '/');
  useScrollFrame((y) => setSolid(pathname !== '/' || y > 12));
  useEffect(() => { setOpen(false); setSolid(pathname !== '/' || window.scrollY > 12); }, [pathname]);

  return (
    <header className={`site-header${solid || open ? ' site-header--solid' : ''}`}>
      <div className="container site-header__inner">
        <Link to="/" viewTransition className="brand" aria-label="Rangisha home">
          <LogoMark /> Rangisha
        </Link>
        <button className="nav-toggle" aria-expanded={open} aria-controls="site-nav" onClick={() => setOpen((o) => !o)}>
          <Icon name={open ? 'close' : 'menu'} size={22} />
          <span className="sr-only">{open ? 'Close menu' : 'Open menu'}</span>
        </button>
        <nav id="site-nav" className={`nav${open ? ' nav--open' : ''}`} aria-label="Main">
          <NavLink to="/report-lost" viewTransition>I lost a document</NavLink>
          <NavLink to="/report-found" viewTransition>I found a document</NavLink>
          <NavLink to="/collection-points" viewTransition>Collection points</NavLink>
          <NavLink to="/privacy" viewTransition>Privacy</NavLink>
          {user
            ? <ButtonLink to="/my" size="sm"><Icon name="user" size={18} /> My Rangisha</ButtonLink>
            : <ButtonLink to="/sign-in" size="sm" variant="outline">Sign in</ButtonLink>}
        </nav>
      </div>
    </header>
  );
}
