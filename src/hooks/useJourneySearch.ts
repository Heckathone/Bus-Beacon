import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchJourneyOptions } from '../services/transitApi';
import type { JourneyOptionsResponse } from '../types/transit';

type Result = { key: string; data: JourneyOptionsResponse };

/** Separates user-initiated journey searches (visible) from GPS-driven refreshes (silent). */
export function useJourneySearch(pickupId: string | null, destinationId: string | null, gpsFrame: number) {
  const key = pickupId && destinationId ? `${pickupId}|${destinationId}` : null;
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const loadedKey = useRef<string | null>(null);
  const refresh = useRef<AbortController | null>(null);

  // A new search: only a station change or an explicit retry gets here.
  useEffect(() => {
    loadedKey.current = null;
    setError(null);
    if (!pickupId || !destinationId) { setLoading(false); return; }
    const searchKey = `${pickupId}|${destinationId}`;
    const controller = new AbortController();
    let timedOut = false;
    const timeout = window.setTimeout(() => { timedOut = true; controller.abort(); }, 15000);
    setLoading(true);
    fetchJourneyOptions(pickupId, destinationId, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        loadedKey.current = searchKey;
        setResult({ key: searchKey, data });
        setLoading(false);
      })
      .catch((reason) => {
        if (controller.signal.aborted && !timedOut) return;
        setError(timedOut ? 'The journey search timed out.' : reason instanceof Error ? reason.message : 'Unable to calculate this journey.');
        setLoading(false);
      })
      .finally(() => window.clearTimeout(timeout));
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
      refresh.current?.abort();
      refresh.current = null;
    };
  }, [pickupId, destinationId, attempt]);

  // Background refresh: never touches loading/error, and never overlaps itself.
  useEffect(() => {
    if (!pickupId || !destinationId || loadedKey.current !== `${pickupId}|${destinationId}` || refresh.current) return;
    const searchKey = loadedKey.current;
    const controller = new AbortController();
    refresh.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), 10000);
    fetchJourneyOptions(pickupId, destinationId, controller.signal)
      .then((data) => { if (!controller.signal.aborted) setResult({ key: searchKey, data }); })
      .catch(() => { /* Keep the last good results. */ })
      .finally(() => {
        window.clearTimeout(timeout);
        if (refresh.current === controller) refresh.current = null;
      });
  }, [gpsFrame]); // eslint-disable-line react-hooks/exhaustive-deps

  const reset = useCallback(() => { setResult(null); setError(null); }, []);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const current = key && result?.key === key ? result.data : null;
  return { current, shown: result?.data ?? null, loading, error, reset, retry };
}
