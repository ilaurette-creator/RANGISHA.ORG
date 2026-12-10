import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { foundApi } from '@/api/endpoints';
import { qk } from '@/api/queryKeys';
import type { FoundDocumentSummary } from '@/api/types';
import { useAuth } from '@/auth/useAuth';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/Alert';
import { Card } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { FoundDocumentDrawer } from '@/features/found-documents/FoundDocumentDrawer';
import { foundColumns as c } from '@/features/found-documents/columns';
import { useListParams } from '@/hooks/useListParams';
import { ageInHours, formatAge } from '@/lib/format';

const SLA_HOURS = 48;

const waiting: Column<FoundDocumentSummary> = {
  key: 'waiting',
  header: 'Waiting',
  align: 'right',
  render: (r) => (
    <span className={ageInHours(r.createdAt) > SLA_HOURS ? 'text-warn' : undefined}>
      {ageInHours(r.createdAt) > SLA_HOURS && '⚠ '}{formatAge(r.createdAt)}
    </span>
  ),
};

export function SubmissionsPage() {
  const { can, user } = useAuth();
  const navigate = useNavigate();
  const { page, set } = useListParams([] as const);
  const [openId, setOpenId] = useState<string | null>(null);
  const query = { page };
  const list = useQuery({
    queryKey: qk.found.submissions(query),
    queryFn: () => foundApi.submissions(query),
    placeholderData: keepPreviousData,
    refetchInterval: 15_000,
  });
  const overdue = list.data?.items.filter((r) => r.status === 'UNDER_REVIEW' && ageInHours(r.createdAt) > SLA_HOURS).length ?? 0;
  const reviewer = can('found:review');

  return (
    <>
      <PageHeader
        title="Pending submissions"
        description={user?.role === 'DOCUMENT_UPLOADER'
          ? 'Documents logged at your collection point that are still being scanned or waiting for a reviewer.'
          : 'New found documents being scanned or waiting for verification, oldest first.'}
      />
      {overdue > 0 && (
        <Alert tone="warning" title={`${overdue} submission${overdue === 1 ? '' : 's'} waiting longer than ${SLA_HOURS} hours`}>
          The target is to verify every submission within {SLA_HOURS} hours so owners are notified quickly.
        </Alert>
      )}
      <Card padded={false}>
        <DataTable
          caption="Pending submissions"
          columns={[c.ref, c.type, c.number, c.source, c.point, c.status, waiting]}
          page={list.data}
          isLoading={list.isLoading}
          isFetching={list.isFetching}
          error={list.error}
          onRetry={() => void list.refetch()}
          getRowKey={(r) => r.id}
          onRowOpen={(r) => (reviewer && r.status === 'UNDER_REVIEW' ? navigate(`/verification/${r.id}`) : setOpenId(r.id))}
          rowLabel={(r) => (reviewer && r.status === 'UNDER_REVIEW' ? `Review ${r.referenceCode}` : `Open ${r.referenceCode}`)}
          emptyTitle="No pending submissions"
          emptyMessage="Everything has been reviewed."
          onPageChange={(p) => set('page', p)}
        />
      </Card>
      <FoundDocumentDrawer id={openId} onClose={() => setOpenId(null)} />
    </>
  );
}
