'use client';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { onIdTokenChanged, type User } from 'firebase/auth';
import { configured, getClient } from '@/lib/firebase/client';
const AuthContext = createContext<{
  user: User | null;
  admin: boolean;
  loading: boolean;
  error: string;
}>({ user: null, admin: false, loading: true, error: '' });
export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState({
    user: null as User | null,
    admin: false,
    loading: true,
    error: '',
  });
  useEffect(() => {
    if (!configured) {
      queueMicrotask(() =>
        setState({
          user: null,
          admin: false,
          loading: false,
          error: 'Firebase setup required. See README.md.',
        }),
      );
      return;
    }
    return onIdTokenChanged(getClient().auth, async (user) => {
      try {
        const token = await user?.getIdTokenResult();
        setState({
          user,
          admin: token?.claims.admin === true,
          loading: false,
          error:
            user && token?.claims.admin !== true
              ? 'This account needs the Admin claim. Contact the shop owner.'
              : '',
        });
      } catch {
        setState({
          user: null,
          admin: false,
          loading: false,
          error: 'Unable to verify your session.',
        });
      }
    });
  }, []);
  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}
export const useAuth = () => useContext(AuthContext);
