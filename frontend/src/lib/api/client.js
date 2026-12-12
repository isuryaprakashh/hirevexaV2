/**
 * API client with two transports.
 *
 * - Real: fetch against `${VITE_API_URL}/api` with the bearer token.
 * - Demo: when the page is under /demo, the same request is answered in the
 *   browser by src/demo/mockApi.js (loaded on demand, so it stays out of the
 *   real app's bundle).
 */
import { isDemoPath } from '@/lib/paths';
import { ApiError } from './errors';

const API_BASE = `${import.meta.env.VITE_API_URL ?? 'http://localhost:5001'}/api`;
const TOKEN_KEY = 'hirevexa_token';

/**
 * Fired on window when an authenticated request shows the session is over:
 * a 401, or a 403 `account_disabled`. `detail.code` carries the error code.
 */
export const UNAUTHORIZED_EVENT = 'hirevexa:unauthorized';

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

async function httpTransport({ method, path, body, form, auth }) {
  const headers = { Accept: 'application/json' };
  const token = tokenStore.get();
  if (auth && token) headers.Authorization = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: form || (body ? JSON.stringify(body) : undefined),
    });
  } catch {
    throw new ApiError(0, 'network_error', 'Could not reach the server. Check your connection and try again.');
  }

  const payload = await response.json().catch(() => null);
  if (response.ok) return payload;

  const code = payload?.error?.code || 'unknown_error';
  if (auth === true && (response.status === 401 || code === 'account_disabled')) {
    tokenStore.clear();
    window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT, { detail: { code } }));
  }
  throw new ApiError(
    response.status,
    code,
    payload?.error?.message || `The request failed (${response.status}).`
  );
}

async function mockTransport(request) {
  const { handleMockRequest } = await import('@/demo/mockApi');
  return handleMockRequest(request);
}

/**
 * Send one API request.
 * @param {string} path Path under /api, e.g. `/jobs/j_1`.
 * @param {{method?: string, body?: object, form?: FormData, auth?: boolean|'optional'}} [options]
 *   `body` is sent as JSON, `form` as multipart. `auth: false` marks public
 *   routes: no token is sent. `auth: 'optional'` sends the token when there is
 *   one, for public routes that link the request to the signed-in candidate;
 *   a failure there never signs the user out.
 * @returns {Promise<object>} The parsed JSON response.
 * @throws {ApiError}
 */
export function request(path, { method = 'GET', body, form, auth = true } = {}) {
  const transport = isDemoPath() ? mockTransport : httpTransport;
  return transport({ method, path, body, form, auth });
}
