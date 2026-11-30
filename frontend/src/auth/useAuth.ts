import { createContext, useContext } from 'react';
import type { User } from '../type';

export interface AuthState {
  user: User | null;
  /** True while a stored token is being checked against GET /api/me on start-up. */
  loading: boolean;
  /** True after an explicit Sign out, so guards send the user to a plain /login (no ?next=). */
  signedOut: boolean;
  signIn: (email: string) => Promise<User>;
  signOut: () => void;
}

export const AuthContext = createContext<AuthState | null>(null);

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
