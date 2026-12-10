import { NavLink } from 'react-router-dom';
import { NAV_ITEMS } from '@/config/navigation';
import { useAuth } from '@/auth/useAuth';
import { Icon } from '@/components/ui/Icon';
import { Logo } from './Logo';

export function Sidebar({ open, onNavigate }: { open: boolean; onNavigate: () => void }) {
  const { can } = useAuth();
  return (
    <aside className={`sidebar ${open ? 'is-open' : ''}`} aria-label="Main navigation">
      <div className="sidebar__brand">
        <Logo />
        <span>
          Rangisha <small>Admin</small>
        </span>
      </div>
      <nav>
        <ul className="sidebar__nav">
          {NAV_ITEMS.filter((item) => can(item.permission)).map((item) => (
            <li key={item.to}>
              <NavLink to={item.to} end={item.to === '/'} className="sidebar__link" onClick={onNavigate}>
                <Icon name={item.icon} />
                {item.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <p className="sidebar__footer">
        <Icon name="lock" size={14} /> Confidential. All access is logged.
      </p>
    </aside>
  );
}
