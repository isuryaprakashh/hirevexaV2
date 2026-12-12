import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Fetch a resource, with optional polling.
 *
 * @param {string|null} key Identifies the resource; changing it refetches from scratch. `null` skips fetching.
 * @param {() => Promise<any>} fetcher
 * @param {{pollMs?: number | ((data: any) => number|null)}} [options]
 *   Interval between background refreshes, or a function of the latest data
 *   returning one (a falsy value stops polling). Refreshes pause while the tab is hidden
 *   and never replace good data with an error.
 * @returns {{data: any, error: Error|null, loading: boolean, reload: () => void, setData: (next: any) => void}}
 */
export function useResource(key, fetcher, { pollMs } = {}) {
  const [state, setState] = useState({ key, data: null, error: null, loading: key != null });
  const [attempt, setAttempt] = useState(0);
  const latest = useRef({ fetcher, pollMs });
  latest.current = { fetcher, pollMs, data: state.key === key ? state.data : null };

  useEffect(() => {
    if (key == null) return undefined;
    let cancelled = false;
    let timer;

    const schedule = () => {
      const option = latest.current.pollMs;
      const delay = typeof option === 'function' ? option(latest.current.data) : option;
      if (delay) timer = setTimeout(() => run(true), delay);
    };

    const run = async (background) => {
      if (background && document.hidden) {
        schedule();
        return;
      }
      try {
        const data = await latest.current.fetcher();
        if (cancelled) return;
        latest.current.data = data;
        setState({ key, data, error: null, loading: false });
      } catch (error) {
        if (cancelled) return;
        // A failed refresh keeps the data already on screen.
        if (latest.current.data === null) {
          setState({ key, data: null, error, loading: false });
          return;
        }
      }
      schedule();
    };

    setState((previous) => (previous.key === key && previous.data !== null
      ? previous
      : { key, data: null, error: null, loading: true }));
    run(false);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [key, attempt]);

  const reload = useCallback(() => setAttempt((count) => count + 1), []);
  const setData = useCallback((next) => {
    setState((previous) => ({
      ...previous,
      data: typeof next === 'function' ? next(previous.data) : next,
    }));
  }, []);

  // While the key is changing, the previous resource's data must not leak through.
  const current = state.key === key ? state : { data: null, error: null, loading: key != null };
  return { data: current.data, error: current.error, loading: current.loading, reload, setData };
}
