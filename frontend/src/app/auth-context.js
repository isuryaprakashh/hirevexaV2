import { createContext, useContext } from 'react';

/**
 * @typedef {object} AuthUser
 * @property {string} id
 * @property {string} name
 * @property {string} email
 * @property {'recruiter'|'candidate'|'admin'} role
 * @property {string} [company] Recruiters only.
 *
 * @typedef {object} AuthValue
 * @property {'loading'|'authed'|'anon'|'error'} status `error`: the session could not be checked (server unreachable).
 * @property {AuthUser|null} user
 * @property {string} [reason] Why the session ended, when the server ended it (e.g. `account_disabled`).
 * @property {(fields: {email: string, password: string}) => Promise<AuthUser>} signIn
 * @property {(fields: {name: string, email: string, password: string, role: string, company?: string}) => Promise<AuthUser>} signUp
 * @property {() => Promise<void>} signOut
 * @property {(changes: Partial<AuthUser>) => void} updateUser Keep the cached user in step after a profile edit.
 * @property {() => void} retry Check the session again after an `error`.
 * @property {((role: string) => void)|null} switchDemoRole Demo only: sign in as another demo account.
 */

/** @type {import('react').Context<AuthValue|null>} */
export const AuthContext = createContext(null);

/** @returns {AuthValue} */
export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}

/** The signed-in candidate, or null for anyone else (signed out, recruiter, admin, still loading). */
export function useCandidate() {
  const { status, user } = useAuth();
  return status === 'authed' && user.role === 'candidate' ? user : null;
}
