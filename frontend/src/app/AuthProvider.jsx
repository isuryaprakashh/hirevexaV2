import { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { api } from '@/lib/api/endpoints';
import { tokenStore, UNAUTHORIZED_EVENT } from '@/lib/api/client';
import { ErrorState } from '@/components/shared/states';
import { Spinner } from '@/components/ui/button';
import { AuthContext, useAuth } from './auth-context';

/**
 * Holds the signed-in recruiter. Used as a layout route.
 * With `demo`, the mock API answers /auth/me with the demo recruiter, so the
 * tree below is signed in without a token.
 */
export function AuthProvider({ demo = false }) {
  const [session, setSession] = useState(() => ({ status: demo || tokenStore.get() ? 'loading' : 'anon', user: null }));
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!demo && !tokenStore.get()) {
      setSession({ status: 'anon', user: null });
      return undefined;
    }
    let cancelled = false;
    setSession({ status: 'loading', user: null });
    api.auth.me().then(
      ({ user }) => { if (!cancelled) setSession({ status: 'authed', user }); },
      (error) => { if (!cancelled) setSession({ status: error.status === 0 ? 'error' : 'anon', user: null }); }
    );
    return () => { cancelled = true; };
  }, [demo, attempt]);

  // The API client clears the token on a 401; this drops the user so RequireAuth sends them to /login.
  useEffect(() => {
    const onUnauthorized = () => setSession({ status: 'anon', user: null });
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, []);

  const accept = useCallback(({ token, user }) => {
    tokenStore.set(token);
    setSession({ status: 'authed', user });
  }, []);

  const value = useMemo(() => ({
    ...session,
    signIn: async (fields) => accept(await api.auth.login(fields)),
    signUp: async (fields) => accept(await api.auth.register(fields)),
    signOut: async () => {
      await api.auth.logout().catch(() => {});
      tokenStore.clear();
      setSession({ status: 'anon', user: null });
    },
    retry: () => setAttempt((count) => count + 1),
  }), [session, accept]);

  return (
    <AuthContext.Provider value={value}>
      <Outlet />
    </AuthContext.Provider>
  );
}

/** Renders its children for a signed-in recruiter; otherwise sends them to /login and remembers where they were going. */
export function RequireAuth({ children }) {
  const { status, retry } = useAuth();
  const location = useLocation();

  if (status === 'authed') return children;
  if (status === 'anon') return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return (
    <div className="flex min-h-dvh items-center justify-center bg-white p-6">
      {status === 'error' ? (
        <ErrorState
          title="Could not reach Hirevexa"
          error={{ message: 'Your session could not be checked. Make sure you are online, then try again.' }}
          onRetry={retry}
          className="w-full max-w-md"
        />
      ) : (
        <div role="status" className="text-emerald-600">
          <Spinner className="size-6" />
          <span className="sr-only">Loading your workspace</span>
        </div>
      )}
    </div>
  );
}
