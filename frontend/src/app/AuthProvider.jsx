import { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { api } from '@/lib/api/endpoints';
import { tokenStore, UNAUTHORIZED_EVENT } from '@/lib/api/client';
import { usePaths } from '@/lib/paths';
import { setDemoRole } from '@/demo/role';
import { ErrorState } from '@/components/shared/states';
import { Spinner } from '@/components/ui/button';
import { AuthContext, useAuth } from './auth-context';

const ANON = { status: 'anon', user: null };
const LOADING = { status: 'loading', user: null };

/**
 * Holds the signed-in user (recruiter, candidate or admin). Used as a layout
 * route; `children` render above the outlet, inside the context.
 * With `demo`, the mock API answers /auth/me with the current demo account, so
 * the tree below is signed in without a token.
 */
export function AuthProvider({ demo = false, children }) {
  const [session, setSession] = useState(() => (demo || tokenStore.get() ? LOADING : ANON));
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!demo && !tokenStore.get()) {
      setSession(ANON);
      return undefined;
    }
    let cancelled = false;
    setSession(LOADING);
    api.auth.me().then(
      ({ user }) => { if (!cancelled) setSession({ status: 'authed', user }); },
      (error) => { if (!cancelled) setSession(error.status === 0 ? { status: 'error', user: null } : ANON); }
    );
    return () => { cancelled = true; };
  }, [demo, attempt]);

  // The API client clears the token when the server ends the session; this drops the user so the guard sends them to /login.
  useEffect(() => {
    const onUnauthorized = (event) => setSession({ ...ANON, reason: event.detail?.code });
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, []);

  const accept = useCallback(({ token, user }) => {
    tokenStore.set(token);
    setSession({ status: 'authed', user });
    return user;
  }, []);

  const value = useMemo(() => ({
    ...session,
    signIn: async (fields) => accept(await api.auth.login(fields)),
    signUp: async (fields) => accept(await api.auth.register(fields)),
    signOut: async () => {
      await api.auth.logout().catch(() => {});
      tokenStore.clear();
      setSession(ANON);
    },
    updateUser: (changes) => setSession((current) => (current.user ? { ...current, user: { ...current.user, ...changes } } : current)),
    retry: () => setAttempt((count) => count + 1),
    switchDemoRole: demo
      ? (role) => {
        setDemoRole(role);
        setSession(LOADING);
        setAttempt((count) => count + 1);
      }
      : null,
  }), [session, accept, demo]);

  return (
    <AuthContext.Provider value={value}>
      {children}
      <Outlet />
    </AuthContext.Provider>
  );
}

/**
 * Renders its children for a signed-in user with `role`.
 * Signed out: to /login, remembering where they were going. Another role: to
 * that role's own home. In the demo there is nothing to protect, so opening
 * another area simply signs in as that area's demo account.
 */
export function RequireRole({ role, children }) {
  const { status, user, reason, retry, switchDemoRole } = useAuth();
  const location = useLocation();
  const paths = usePaths();
  const wrongRole = status === 'authed' && user.role !== role;
  const swapping = wrongRole && Boolean(switchDemoRole);

  useEffect(() => {
    if (swapping) switchDemoRole(role);
  }, [swapping, switchDemoRole, role]);

  if (status === 'authed' && !wrongRole) return children ?? <Outlet />;
  if (wrongRole && !swapping) return <Navigate to={paths.homeFor(user.role)} replace />;
  if (status === 'anon') return <Navigate to="/login" replace state={{ from: location.pathname + location.search, reason }} />;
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
