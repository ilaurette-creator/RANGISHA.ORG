import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/auth/useAuth';
import { referenceApi } from '@/api/endpoints';
import { qk } from '@/api/queryKeys';
import { ROLE_LABELS } from '@/config/permissions';
import { Icon } from '@/components/ui/Icon';

export function Topbar({ onMenu }: { onMenu: () => void }) {
  const { user, logout } = useAuth();
  const points = useQuery({ queryKey: qk.collectionPoints, queryFn: referenceApi.collectionPoints, staleTime: Infinity });
  if (!user) return null;
  const point = points.data?.find((p) => p.id === user.collectionPointId);
  return (
    <header className="topbar">
      <button type="button" className="icon-btn topbar__menu" onClick={onMenu} aria-label="Open menu">
        <Icon name="menu" />
      </button>
      <div className="topbar__spacer" />
      <div className="topbar__user">
        <div className="topbar__avatar" aria-hidden="true">{user.fullName.split(' ').map((w) => w[0]).slice(0, 2).join('')}</div>
        <div className="topbar__who">
          <span className="topbar__name">{user.fullName}</span>
          <span className="topbar__role">
            {ROLE_LABELS[user.role]} · {user.staffNumber}
            {point && <> · {point.name}</>}
          </span>
        </div>
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => void logout('manual')}>
          <Icon name="logout" size={16} /> Sign out
        </button>
      </div>
    </header>
  );
}
