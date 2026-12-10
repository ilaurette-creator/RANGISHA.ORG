import { ButtonLink } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/States';

export function NotFoundPage() {
  return (
    <EmptyState icon="search" title="Page not found" message="The address may be wrong, or the record is outside your access."
      action={<ButtonLink to="/">Back to dashboard</ButtonLink>} />
  );
}
