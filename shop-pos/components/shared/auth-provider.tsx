'use client';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { onIdTokenChanged } from 'firebase/auth';
import { localMode, type ShopUser } from '@/lib/local/protocol';
import { refreshLocalSession } from '@/lib/local/client';
import { configured, getClient } from '@/lib/firebase/client';
const AuthContext = createContext<{
  user: ShopUser | null;
  admin: boolean;
  loading: boolean;
  error: string;
}>({ user: null, admin: false, loading: true, error: '' });
export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState({
    user: null as ShopUser | null,
    admin: false,
    loading: true,
    error: '',
  });
  useEffect(() => {
    if (localMode) {
      let active = true;
      const refresh = async () => {
        try {
          const { user } = await refreshLocalSession();
          if (active) setState({ user, admin: Boolean(user), loading: false, error: '' });
        } catch (error) {
          if (active)
            setState({
              user: null,
              admin: false,
              loading: false,
              error: error instanceof Error ? error.message : 'Cannot connect to the local shop.',
            });
        }
      };
      void refresh();
      window.addEventListener('shop-local-auth', refresh);
      return () => {
        active = false;
        window.removeEventListener('shop-local-auth', refresh);
      };
    }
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
