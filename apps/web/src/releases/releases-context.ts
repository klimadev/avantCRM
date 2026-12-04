import { createContext, useContext } from 'react';
import type { ReleaseFeedDto } from '@avantcrm/contracts';

export interface ReleasesContextValue {
  feed: ReleaseFeedDto | null;
  loading: boolean;
  error: string | null;
  refresh: () => void;
  markRead: (version: string) => Promise<void>;
  markAllRead: () => Promise<void>;
}

export const ReleasesContext = createContext<ReleasesContextValue | null>(null);

export function useReleases(): ReleasesContextValue {
  const context = useContext(ReleasesContext);
  if (!context) throw new Error('useReleases deve ser usado dentro de ReleasesProvider.');
  return context;
}
