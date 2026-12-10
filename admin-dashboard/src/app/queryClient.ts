import { QueryClient } from '@tanstack/react-query';
import { ApiError } from '@/api/client';

/**
 * Server state lives in React Query, never in localStorage. Client errors (4xx)
 * are not retried: retrying a 403 or 409 only repeats the refusal.
 */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: true,
        retry: (count, error) => !(error instanceof ApiError && error.status >= 400 && error.status < 500) && count < 2,
      },
      mutations: { retry: false },
    },
  });
}
