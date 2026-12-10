import { useEffect, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '@/api/client';
import { referenceApi, staffApi } from '@/api/endpoints';
import { qk } from '@/api/queryKeys';
import type { InviteStaffInput, RoleCode, StaffAction, StaffUser } from '@/api/types';
import { useAuth } from '@/auth/useAuth';
import { ROLE_DESCRIPTIONS, ROLE_LABELS, ROLE_PERMISSIONS, ROLE_REQUIRES_COLLECTION_POINT } from '@/config/permissions';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/Alert';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { FilterBar, FilterSelect, SearchBox } from '@/components/ui/FilterBar';
import { Field, Select, TextInput, optionsFrom } from '@/components/ui/Form';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useListParams } from '@/hooks/useListParams';
import { formatAge } from '@/lib/format';
import { STAFF_STATUS } from '@/lib/labels';

const ROLES = Object.keys(ROLE_LABELS) as RoleCode[];
type Dialog = { kind: 'invite' } | { kind: 'manage'; user: StaffUser } | null;

export function UsersPage() {
  const { user: me } = useAuth();
  const { values, page, set, reset, active } = useListParams(['role', 'status', 'q'] as const);
  const [search, setSearch] = useState(values.q);
  const debounced = useDebouncedValue(search);
  useEffect(() => { if (debounced !== values.q) set('q', debounced); }, [debounced]); // sync search box → URL
  const [dialog, setDialog] = useState<Dialog>(null);
  const points = useQuery({ queryKey: qk.collectionPoints, queryFn: referenceApi.collectionPoints, staleTime: Infinity });
  const pointName = (id: string | null) => points.data?.find((p) => p.id === id)?.name ?? '—';

  const query = { ...values, page };
  const list = useQuery({ queryKey: qk.staff.list(query), queryFn: () => staffApi.list(query), placeholderData: keepPreviousData });

  const columns: Column<StaffUser>[] = [
    { key: 'name', header: 'Name', render: (u) => <><strong>{u.fullName}</strong>{u.id === me?.id && <span className="muted"> (you)</span>}<div className="muted small">{u.email}</div></> },
    { key: 'num', header: 'Staff no.', render: (u) => <span className="mono">{u.staffNumber}</span> },
    { key: 'role', header: 'Role', render: (u) => ROLE_LABELS[u.role] },
    { key: 'point', header: 'Collection point', render: (u) => (u.collectionPointId ? pointName(u.collectionPointId) : '—'), secondary: true },
    { key: 'mfa', header: '2-step', render: (u) => (u.mfaEnrolled ? <Badge tone="good" label="On" /> : <Badge tone="warning" label="Not set up" />), secondary: true },
    { key: 'status', header: 'Status', render: (u) => <StatusBadge status={u.status} map={STAFF_STATUS} /> },
    { key: 'last', header: 'Last sign-in', align: 'right', render: (u) => (u.lastLoginAt ? `${formatAge(u.lastLoginAt)} ago` : 'Never') },
  ];

  return (
    <>
      <PageHeader
        title="User management"
        description="Staff accounts, roles and access. Every change is written to the audit log and signs the person out."
        actions={<Button icon="plus" onClick={() => setDialog({ kind: 'invite' })}>Invite staff</Button>}
      />
      <RoleMatrix />
      <Card padded={false}>
        <FilterBar active={active} onReset={() => { setSearch(''); reset(); }}>
          <SearchBox label="Search staff" placeholder="Name, email or staff number" value={search} onChange={setSearch} />
          <FilterSelect label="Role" value={values.role} onChange={(v) => set('role', v)} options={optionsFrom(ROLE_LABELS)} />
          <FilterSelect label="Status" value={values.status} onChange={(v) => set('status', v)} options={optionsFrom(STAFF_STATUS)} />
        </FilterBar>
        <DataTable
          caption="Staff accounts"
          columns={columns}
          page={list.data}
          isLoading={list.isLoading}
          isFetching={list.isFetching}
          error={list.error}
          onRetry={() => void list.refetch()}
          getRowKey={(u) => u.id}
          onRowOpen={(u) => setDialog({ kind: 'manage', user: u })}
          rowLabel={(u) => `Manage ${u.fullName}`}
          emptyTitle="No staff match these filters"
          onPageChange={(p) => set('page', p)}
        />
      </Card>
      {dialog?.kind === 'invite' && <InviteDialog onClose={() => setDialog(null)} />}
      {dialog?.kind === 'manage' && <ManageDialog user={dialog.user} isSelf={dialog.user.id === me?.id} onClose={() => setDialog(null)} />}
    </>
  );
}

function RoleMatrix() {
  return (
    <details className="card role-matrix">
      <summary>What each role can do</summary>
      <div className="role-matrix__grid">
        {ROLES.map((r) => (
          <div key={r}>
            <h3>{ROLE_LABELS[r]}</h3>
            <p className="muted small">{ROLE_DESCRIPTIONS[r]}</p>
            <ul className="tag-list">{ROLE_PERMISSIONS[r].map((p) => <li key={p} className="mono">{p}</li>)}</ul>
          </div>
        ))}
      </div>
    </details>
  );
}

function RoleFields({ role, pointId, onRole, onPoint }: { role: RoleCode; pointId: string; onRole: (r: RoleCode) => void; onPoint: (p: string) => void }) {
  const points = useQuery({ queryKey: qk.collectionPoints, queryFn: referenceApi.collectionPoints, staleTime: Infinity });
  return (
    <>
      <Field label="Role" required hint={ROLE_DESCRIPTIONS[role]}>
        {(p) => <Select {...p} value={role} onChange={(e) => onRole(e.target.value as RoleCode)} options={optionsFrom(ROLE_LABELS)} />}
      </Field>
      {ROLE_REQUIRES_COLLECTION_POINT[role] && (
        <Field label="Collection point" required hint="Uploaders only see documents held at this point.">
          {(p) => <Select {...p} value={pointId} placeholder="Choose…" onChange={(e) => onPoint(e.target.value)}
            options={(points.data ?? []).map((x) => ({ value: x.id, label: x.name }))} />}
        </Field>
      )}
    </>
  );
}

function useStaffMutation<V>(fn: (v: V) => Promise<StaffUser>, success: string, onDone: () => void) {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: qk.staff.all }); toast.show(success); onDone(); },
  });
}

const errorText = (e: unknown) => (e instanceof ApiError ? e.message : e ? 'Something went wrong. Please try again.' : null);

function InviteDialog({ onClose }: { onClose: () => void }) {
  const [form, setForm] = useState<InviteStaffInput>({ fullName: '', email: '', role: 'DOCUMENT_REVIEWER', collectionPointId: null });
  const invite = useStaffMutation(staffApi.invite, 'Invitation sent. The link expires in 72 hours.', onClose);
  const needsPoint = ROLE_REQUIRES_COLLECTION_POINT[form.role];
  const valid = form.fullName.trim().length >= 3 && /^\S+@\S+\.\S+$/.test(form.email) && (!needsPoint || form.collectionPointId);
  const error = errorText(invite.error);

  return (
    <Modal open title="Invite staff" onClose={onClose}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button disabled={!valid} loading={invite.isPending} onClick={() => invite.mutate({ ...form, collectionPointId: needsPoint ? form.collectionPointId : null })}>Send invitation</Button></>}>
      <div className="stack">
        {error && <Alert tone="critical">{error}</Alert>}
        <Field label="Full name" required>{(p) => <TextInput {...p} autoComplete="off" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />}</Field>
        <Field label="Work email" required hint="They must set a password and two-step verification before first sign-in.">
          {(p) => <TextInput {...p} type="email" autoComplete="off" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />}
        </Field>
        <RoleFields role={form.role} pointId={form.collectionPointId ?? ''}
          onRole={(role) => setForm({ ...form, role })} onPoint={(id) => setForm({ ...form, collectionPointId: id || null })} />
      </div>
    </Modal>
  );
}

function ManageDialog({ user, isSelf, onClose }: { user: StaffUser; isSelf: boolean; onClose: () => void }) {
  const [role, setRole] = useState(user.role);
  const [pointId, setPointId] = useState(user.collectionPointId ?? '');
  const [confirm, setConfirm] = useState<StaffAction | null>(null);
  const act = useStaffMutation((a: StaffAction) => staffApi.act(user.id, a), 'Account updated. Their sessions were signed out.', onClose);
  const error = errorText(act.error);
  const roleChanged = role !== user.role || (pointId || null) !== user.collectionPointId;
  const closed = user.status === 'REVOKED';

  const labels: Record<StaffAction['action'], string> = {
    CHANGE_ROLE: 'Change role', SUSPEND: 'Suspend account', REACTIVATE: 'Reactivate account', RESET_MFA: 'Reset two-step verification', REVOKE: 'Revoke account permanently',
  };

  return (
    <Modal open variant="drawer" title={user.fullName} onClose={onClose}>
      <div className="stack">
        <p className="muted"><span className="mono">{user.staffNumber}</span> · {user.email}</p>
        <StatusBadge status={user.status} map={STAFF_STATUS} />
        {isSelf && <Alert tone="info">You cannot change your own account. Ask another Super Admin.</Alert>}
        {error && <Alert tone="critical" title="Not changed">{error}</Alert>}
        {!isSelf && !closed && (
          <>
            <Card title="Role">
              <div className="stack">
                <RoleFields role={role} pointId={pointId} onRole={setRole} onPoint={setPointId} />
                <Button variant="secondary" disabled={!roleChanged || (ROLE_REQUIRES_COLLECTION_POINT[role] && !pointId)}
                  onClick={() => setConfirm({ action: 'CHANGE_ROLE', role, collectionPointId: ROLE_REQUIRES_COLLECTION_POINT[role] ? pointId : null })}>Save role</Button>
              </div>
            </Card>
            <Card title="Access">
              <div className="stack stack--tight">
                {user.status === 'SUSPENDED'
                  ? <Button variant="secondary" icon="check" onClick={() => setConfirm({ action: 'REACTIVATE' })}>Reactivate</Button>
                  : <Button variant="secondary" icon="lock" onClick={() => setConfirm({ action: 'SUSPEND' })}>Suspend</Button>}
                <Button variant="secondary" icon="shield" onClick={() => setConfirm({ action: 'RESET_MFA' })}>Reset two-step verification</Button>
                <Button variant="danger" icon="x" onClick={() => setConfirm({ action: 'REVOKE' })}>Revoke permanently</Button>
              </div>
            </Card>
          </>
        )}
      </div>
      <Modal open={confirm !== null} title={confirm ? labels[confirm.action] : ''} onClose={() => setConfirm(null)}
        footer={<><Button variant="ghost" onClick={() => setConfirm(null)}>Cancel</Button>
          <Button variant={confirm?.action === 'REVOKE' ? 'danger' : 'primary'} loading={act.isPending}
            onClick={() => { if (confirm) act.mutate(confirm); setConfirm(null); }}>Confirm</Button></>}>
        <p>{confirm?.action === 'REVOKE'
          ? `${user.fullName} will lose access for good. Their past actions stay in the audit log.`
          : `This applies to ${user.fullName} immediately and signs them out of every device.`}</p>
      </Modal>
    </Modal>
  );
}
