import { useEffect, useRef } from 'react';

/**
 * Calls `fn` every `ms` while `active` is true. Waits for each call to finish before
 * scheduling the next one, so a slow network never stacks requests.
 */
export function usePolling(fn: () => Promise<unknown>, active: boolean, ms: number) {
  const fnRef = useRef(fn);
  fnRef.current = fn;
  useEffect(() => {
    if (!active) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try { await fnRef.current(); } catch { /* next tick retries */ }
      if (!stopped) timer = setTimeout(tick, ms);
    };
    timer = setTimeout(tick, ms);
    return () => { stopped = true; clearTimeout(timer); };
  }, [active, ms]);
}
