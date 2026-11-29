import { createContext, useContext } from 'react';
import type { LoginInput, SetupInput, UserDto } from '@avantcrm/contracts';

export interface AuthContextValue {
  user: UserDto | null;
  loading: boolean;
  error: string | null;
  needsSetup: boolean | null;

  login: (input: LoginInput) => Promise<void>;
  logout: () => Promise<void>;
  setup: (input: SetupInput) => Promise<void>;
  retry: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth deve ser usado dentro de AuthProvider.');
  return context;
}
