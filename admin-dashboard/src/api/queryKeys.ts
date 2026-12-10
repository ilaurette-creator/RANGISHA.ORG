import type { ListQuery } from './endpoints';

/** Central React Query keys, so mutations can invalidate exactly what they change. */
export const qk = {
  dashboard: ['dashboard'] as const,
  collectionPoints: ['collection-points'] as const,
  lost: {
    all: ['lost'] as const,
    list: (q: ListQuery) => ['lost', 'list', q] as const,
    detail: (id: string) => ['lost', 'detail', id] as const,
  },
  found: {
    all: ['found'] as const,
    list: (q: ListQuery) => ['found', 'list', q] as const,
    detail: (id: string) => ['found', 'detail', id] as const,
    submissions: (q: ListQuery) => ['found', 'submissions', q] as const,
  },
  recovery: {
    all: ['recovery'] as const,
    list: (q: ListQuery) => ['recovery', 'list', q] as const,
    summary: ['recovery', 'summary'] as const,
    detail: (id: string) => ['recovery', 'detail', id] as const,
  },
  staff: {
    all: ['staff'] as const,
    list: (q: ListQuery) => ['staff', 'list', q] as const,
  },
  audit: (q: ListQuery) => ['audit', q] as const,
};
