import { createContext, useContext } from 'react';

/**
 * @typedef {object} AuthValue
 * @property {'loading'|'authed'|'anon'|'error'} status `error`: the session could not be checked (server unreachable).
 * @property {{id: string, name: string, email: string, company?: string}|null} user
 * @property {(fields: {email: string, password: string}) => Promise<void>} signIn
 * @property {(fields: {name: string, email: string, password: string, company?: string}) => Promise<void>} signUp
 * @property {() => Promise<void>} signOut
 * @property {() => void} retry Check the session again after an `error`.
 */

/** @type {import('react').Context<AuthValue|null>} */
export const AuthContext = createContext(null);

/** @returns {AuthValue} */
export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
