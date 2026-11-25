import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { LoginInput, UserDto } from '@avantcrm/contracts';
import { ApiError, apiRequest, errorMessage } from '../lib/api';
import { AuthContext } from './auth-context';
import type { AuthContextValue } from './auth-context';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const requestSequence = useRef(0);

  useEffect(() => {
    const requestId = ++requestSequence.current;
    const controller = new AbortController();
    apiRequest<UserDto>('/api/auth/me', { signal: controller.signal })
      .then((currentUser) => { setUser(currentUser); setError(null); })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === 'AbortError') return;
        if (reason instanceof ApiError && reason.status === 401) {
          setUser(null);
          setError(null);
        } else {
          setUser(null);
          setError(errorMessage(reason));
        }
      })
      .finally(() => {
        if (requestSequence.current === requestId) setLoading(false);
      });
    return () => controller.abort();
  }, [attempt]);

  const login = useCallback(async (input: LoginInput) => {
    const currentUser = await apiRequest<UserDto>('/api/auth/login', { method: 'POST', body: input });
    setUser(currentUser);
    setError(null);
  }, []);

  const logout = useCallback(async () => {
    await apiRequest<void>('/api/auth/logout', { method: 'POST' });
    setUser(null);
  }, []);

  const retry = useCallback(() => {
    setLoading(true);
    setAttempt((current) => current + 1);
  }, []);

  const value = useMemo<AuthContextValue>(() => ({
    user,
    loading,
    error,
    login,
    logout,
    retry,
  }), [user, loading, error, login, logout, retry]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
