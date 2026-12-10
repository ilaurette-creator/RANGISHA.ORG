import { useNavigate } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { foundApi } from '@/api/endpoints';
import { qk } from '@/api/queryKeys';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { foundColumns as c } from '@/features/found-documents/columns';
import { useListParams } from '@/hooks/useListParams';

export function VerificationQueuePage() {
  const navigate = useNavigate();
  const { page, set } = useListParams([] as const);
  const query = { status: 'UNDER_REVIEW', page };
  const list = useQuery({
    queryKey: qk.found.submissions(query),
    queryFn: () => foundApi.submissions(query), // oldest first: first in, first verified
    placeholderData: keepPreviousData,
    refetchInterval: 15_000,
  });
  const next = list.data?.items[0];

  return (
    <>
      <PageHeader
        title="Verification"
        description="Check that each submission is a genuine document and that its details match the image, then publish it for matching or reject it."
        actions={next && <Button icon="shield" onClick={() => navigate(`/verification/${next.id}`)}>Review oldest</Button>}
      />
      <Card padded={false}>
        <DataTable
          caption="Submissions ready for verification"
          columns={[c.ref, c.type, c.number, c.source, c.district, c.waiting]}
          page={list.data}
          isLoading={list.isLoading}
          isFetching={list.isFetching}
          error={list.error}
          onRetry={() => void list.refetch()}
          getRowKey={(r) => r.id}
          onRowOpen={(r) => navigate(`/verification/${r.id}`)}
          rowLabel={(r) => `Review ${r.referenceCode}`}
          emptyTitle="Queue is empty"
          emptyMessage="No submissions are waiting for verification."
          onPageChange={(p) => set('page', p)}
        />
      </Card>
    </>
  );
}
