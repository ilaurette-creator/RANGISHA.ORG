import { ButtonLink } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/States';

export function ForbiddenPage() {
  return (
    <EmptyState
      icon="lock"
      title="You don't have access to this page"
      message="Your role does not include this permission. If you need it for your work, ask a Super Admin."
      action={<ButtonLink to="/">Back to dashboard</ButtonLink>}
    />
  );
}
