import { Button } from '@/components/ui/button';

/** Previous / "Page 2 of 5" / Next. Renders nothing when everything fits on one page. */
export function Pagination({ page, total, perPage, onPage, className }) {
  const pages = Math.max(1, Math.ceil(total / perPage));
  if (pages <= 1) return null;
  return (
    <nav aria-label="Pagination" className={className ?? 'mt-6 flex items-center justify-between gap-4'}>
      <Button variant="outline" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</Button>
      <p className="text-sm text-gray-600 tabular-nums">Page {page} of {pages}</p>
      <Button variant="outline" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</Button>
    </nav>
  );
}
