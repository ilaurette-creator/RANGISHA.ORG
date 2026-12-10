import type { Permission } from '@/api/types';
import type { IconName } from '@/components/ui/Icon';

export interface NavItem {
  to: string;
  label: string;
  icon: IconName;
  permission: Permission;
}

/** Sidebar entries. An entry is shown only if the signed-in role has its permission. */
export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: 'dashboard', permission: 'dashboard:view' },
  { to: '/lost-documents', label: 'Lost documents', icon: 'search', permission: 'lost:view' },
  { to: '/found-documents', label: 'Found documents', icon: 'document', permission: 'found:view' },
  { to: '/submissions', label: 'Pending submissions', icon: 'inbox', permission: 'submissions:view' },
  { to: '/verification', label: 'Verification', icon: 'shield', permission: 'found:review' },
  { to: '/recovery', label: 'Recovery tracking', icon: 'handover', permission: 'recovery:view' },
  { to: '/users', label: 'User management', icon: 'users', permission: 'users:manage' },
  { to: '/audit', label: 'Audit log', icon: 'log', permission: 'audit:read' },
];
