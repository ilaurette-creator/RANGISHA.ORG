import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { DemoBanner } from './DemoBanner';

export function AppShell() {
  const [navOpen, setNavOpen] = useState(false);
  return (
    <div className="shell">
      <a href="#main" className="skip-link">Skip to content</a>
      <Sidebar open={navOpen} onNavigate={() => setNavOpen(false)} />
      <div className="shell__main">
        <DemoBanner />
        <Topbar onMenu={() => setNavOpen((o) => !o)} />
        <main id="main" className="page" tabIndex={-1}>
          <Outlet />
        </main>
      </div>
      {navOpen && <button type="button" className="shell__scrim" aria-label="Close menu" onClick={() => setNavOpen(false)} />}
    </div>
  );
}
