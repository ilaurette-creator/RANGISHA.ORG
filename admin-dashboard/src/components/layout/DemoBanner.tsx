import { env } from '@/config/env';
import { Icon } from '@/components/ui/Icon';

/** Always visible when the mock API is active, so demo data is never mistaken for real records. */
export function DemoBanner() {
  if (!env.useMockApi) return null;
  return (
    <div className="demo-banner" role="note">
      <Icon name="info" size={16} />
      Demo mode: all people, documents and images are fictional. Changes reset when you reload.
    </div>
  );
}
