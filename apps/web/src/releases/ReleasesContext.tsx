import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { ReleaseFeedDto, ReleaseReadDto } from '@avantcrm/contracts';
import { apiRequest, errorMessage } from '../lib/api';
import { ReleasesContext } from './releases-context';
import type { ReleasesContextValue } from './releases-context';

export function ReleasesProvider({ children }: { children: ReactNode }) {
  const [feed, setFeed] = useState<ReleaseFeedDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const requestSequence = useRef(0);
  const readRequests = useRef(new Map<string, Promise<void>>());
  const confirmedReads = useRef(new Set<string>());

  useEffect(() => {
    const requestId = ++requestSequence.current;
    const controller = new AbortController();
    apiRequest<ReleaseFeedDto>('/api/releases', { signal: controller.signal })
      .then((data) => {
        if (requestSequence.current !== requestId) return;
        setFeed(data);
        setError(null);
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === 'AbortError') return;
        if (requestSequence.current === requestId) setError(errorMessage(reason));
      })
      .finally(() => {
        if (requestSequence.current === requestId) setLoading(false);
      });
    return () => controller.abort();
  }, [attempt]);

  const refresh = useCallback(() => {
    setLoading(true);
    setError(null);
    setAttempt((current) => current + 1);
  }, []);

  const markRead = useCallback((version: string): Promise<void> => {
    const release = feed?.releases.find((item) => item.version === version);
    if (release?.readAt || confirmedReads.current.has(version)) return Promise.resolve();
    const pending = readRequests.current.get(version);
    if (pending) return pending;

    const request = apiRequest<ReleaseReadDto>(`/api/releases/${encodeURIComponent(version)}/read`, { method: 'POST' })
      .then((result) => {
        confirmedReads.current.add(result.version);
        setFeed((current) => {
          if (!current) return current;
          const target = current.releases.find((item) => item.version === result.version);
          if (!target || target.readAt !== null) return current;
          return {
            ...current,
            unreadCount: Math.max(0, current.unreadCount - 1),
            releases: current.releases.map((item) => item.version === result.version ? { ...item, readAt: result.readAt } : item),
          };
        });
      })
      .finally(() => { readRequests.current.delete(version); });
    readRequests.current.set(version, request);
    return request;
  }, [feed]);

  const markAllRead = useCallback((): Promise<void> => {
    const unread = feed?.releases.filter((release) => release.readAt === null).map((release) => release.version) ?? [];
    return Promise.all(unread.map((version) => markRead(version))).then(() => undefined);
  }, [feed, markRead]);

  const value = useMemo<ReleasesContextValue>(() => ({
    feed, loading, error, refresh, markRead, markAllRead,
  }), [feed, loading, error, refresh, markRead, markAllRead]);

  return <ReleasesContext.Provider value={value}>{children}</ReleasesContext.Provider>;
}
