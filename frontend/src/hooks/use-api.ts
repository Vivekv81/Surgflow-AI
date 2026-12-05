"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { api } from "@/services/api";
import type {
  AnalysisResults,
  AnalysisStatusResponse,
  ModelStatus,
  Video,
} from "@/types/api";

interface ResourceState<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
  reload: () => void;
}

/**
 * Shared client cache (stale-while-revalidate). Entries survive page navigation, so a
 * page that was already visited renders instantly from cache and refreshes quietly.
 * `ttlMs` is how long an entry counts as fresh: fresh entries are not refetched at all.
 */
interface CacheEntry {
  data: unknown;
  at: number;
}
const store = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<unknown>>();

export interface CacheOptions {
  key: string;
  ttlMs?: number;
}

export function useResource<T>(
  loader: () => Promise<T>,
  deps: unknown[],
  pollMs?: number,
  enabled = true,
  cache?: CacheOptions,
): ResourceState<T> {
  const key = cache?.key;
  const [state, setState] = useState<{ key?: string; data: T | null; error: string | null; done: boolean }>({
    key,
    data: null,
    error: null,
    done: false,
  });
  const [nonce, setNonce] = useState(0);
  const loaderRef = useRef(loader);
  useEffect(() => {
    loaderRef.current = loader;
  });

  const reload = useCallback(() => {
    if (key) store.delete(key);
    setNonce((value) => value + 1);
  }, [key]);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const ttl = cache?.ttlMs ?? 0;

    const run = async (force = false) => {
      const hit = key ? store.get(key) : undefined;
      if (hit && !force && Date.now() - hit.at < ttl) {
        if (!cancelled) setState({ key, data: hit.data as T, error: null, done: true });
        return;
      }
      try {
        let request = key ? (inflight.get(key) as Promise<T> | undefined) : undefined;
        if (!request) {
          request = loaderRef.current();
          if (key) {
            inflight.set(key, request);
            const clear = () => inflight.delete(key);
            request.then(clear, clear);
          }
        }
        const result = await request;
        if (key) store.set(key, { data: result, at: Date.now() });
        if (!cancelled) setState({ key, data: result, error: null, done: true });
      } catch (caught) {
        if (!cancelled) {
          const message = caught instanceof Error ? caught.message : "Request failed";
          setState((previous) => ({ key, data: previous.key === key ? previous.data : null, error: message, done: true }));
        }
      }
    };

    void run();
    if (!pollMs) {
      return () => {
        cancelled = true;
      };
    }
    const timer = setInterval(() => void run(true), pollMs);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, nonce, pollMs, enabled, key]);

  // Serve from the shared cache on the very first render of a revisited page.
  const cached = key ? (store.get(key)?.data as T | undefined) : undefined;
  const own = state.key === key ? state : null;
  const data = own?.data ?? cached ?? null;
  const loading = enabled && data === null && !own?.done;
  return { data, error: own?.error ?? null, loading, reload };
}

export function useModelStatus() {
  return useResource<ModelStatus>(() => api.modelStatus(), [], 30_000, true, { key: "model", ttlMs: 30_000 });
}

export function useAnalyses(limit = 12, pollMs?: number) {
  return useResource<{ items: AnalysisStatusResponse[]; total: number }>(
    () => api.listAnalyses(limit),
    [limit],
    pollMs,
    true,
    { key: `analyses:${limit}`, ttlMs: 2000 },
  );
}

export function useVideos(limit = 12) {
  return useResource<{ items: Video[]; total: number }>(() => api.listVideos(limit), [limit], undefined, true, {
    key: `videos:${limit}`,
    ttlMs: 5000,
  });
}

export function useVideo(videoId?: string) {
  return useResource<Video>(() => api.video(videoId ?? ""), [videoId], undefined, !!videoId, {
    key: `video:${videoId}`,
    ttlMs: 60_000,
  });
}

export function useAnalysisStatus(analysisId?: string, pollMs = 2500) {
  return useResource<AnalysisStatusResponse>(
    () => api.analysis(analysisId ?? ""),
    [analysisId],
    pollMs,
    !!analysisId,
    { key: `analysis:${analysisId}`, ttlMs: 1000 },
  );
}

export function useAnalysisResults(
  analysisId?: string,
  status?: string,
  pollMs = 2500,
) {
  return useResource<AnalysisResults>(
    () => api.results(analysisId ?? ""),
    [analysisId, status],
    status && status !== "completed" && status !== "failed" ? pollMs : undefined,
    !!analysisId && !!status && status !== "failed",
    // A completed analysis never changes, so its results are cached for good.
    { key: `results:${analysisId}`, ttlMs: status === "completed" ? Infinity : 0 },
  );
}
