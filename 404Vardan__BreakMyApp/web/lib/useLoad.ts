"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** Loads data on mount (and when deps change); reload() fetches again. Optional polling. */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[] = [], pollMs?: number) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const loader = useRef(load);
  useEffect(() => {
    loader.current = load;
  });
  const key = JSON.stringify(deps);
  const reload = useCallback(async () => {
    try {
      setData(await loader.current());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);
  useEffect(() => {
    let alive = true;
    const go = () =>
      loader.current().then(
        (value) => { if (alive) { setData(value); setError(null); } },
        (e) => { if (alive) setError(e instanceof Error ? e.message : String(e)); },
      );
    go();
    const timer = pollMs ? setInterval(go, pollMs) : undefined;
    return () => { alive = false; if (timer) clearInterval(timer); };
  }, [key, pollMs]);
  return { data, error, reload, loading: data === null && error === null };
}
