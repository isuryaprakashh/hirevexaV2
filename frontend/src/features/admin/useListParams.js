import { useSearchParams } from 'react-router-dom';

/**
 * Search text, one filter and the page for an admin list, kept in the URL so
 * a view can be reloaded or shared. Any change other than paging returns to page 1.
 * @param {string} filterKey Query parameter of the filter, e.g. `role` or `status`.
 */
export function useListParams(filterKey) {
  const [searchParams, setSearchParams] = useSearchParams();
  const q = searchParams.get('q') || '';
  const filter = searchParams.get(filterKey) || '';
  const page = Math.max(1, Number(searchParams.get('page')) || 1);

  const update = (changes) => {
    const next = { q, [filterKey]: filter, page: '', ...changes };
    setSearchParams(Object.fromEntries(Object.entries(next).filter(([, value]) => value)), { replace: true });
  };
  return { q, filter, page, update };
}
