import { formatNumber } from '@/lib/format';
import { Icon } from './Icon';

export function Pagination({ page, pageSize, total, onChange }: { page: number; pageSize: number; total: number; onChange: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <nav className="pagination" aria-label="Pagination">
      <span className="pagination__info">{formatNumber(from)}–{formatNumber(to)} of {formatNumber(total)}</span>
      <div className="pagination__buttons">
        <button type="button" className="icon-btn" disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label="Previous page">
          <Icon name="chevronLeft" />
        </button>
        <span className="pagination__page">Page {page} of {pages}</span>
        <button type="button" className="icon-btn" disabled={page >= pages} onClick={() => onChange(page + 1)} aria-label="Next page">
          <Icon name="chevronRight" />
        </button>
      </div>
    </nav>
  );
}
