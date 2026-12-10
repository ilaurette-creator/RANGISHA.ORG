import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * Keeps list filters and the page number in the URL (?status=…&page=2) so views
 * are linkable and survive Back/Forward. Only non-personal values (statuses,
 * types, districts, reference codes) are ever put in the URL.
 */
export function useListParams<K extends string>(keys: readonly K[]) {
  const [params, setParams] = useSearchParams();

  const values = useMemo(() => {
    const out = {} as Record<K, string>;
    for (const k of keys) out[k] = params.get(k) ?? '';
    return out;
  }, [params, keys]);

  const page = Math.max(1, Number(params.get('page')) || 1);

  const set = useCallback((key: K | 'page', value: string | number) => {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      if (value === '' || value === 1 && key === 'page') next.delete(key);
      else next.set(key, String(value));
      if (key !== 'page') next.delete('page'); // filters change → back to page 1
      return next;
    }, { replace: true });
  }, [setParams]);

  const reset = useCallback(() => setParams(new URLSearchParams(), { replace: true }), [setParams]);
  const active = keys.some((k) => values[k] !== '');

  return { values, page, set, reset, active };
}
