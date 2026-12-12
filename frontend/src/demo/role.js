/**
 * Demo mode: which of the three demo accounts is signed in.
 * Kept apart from the mock API so the app can switch roles without loading it.
 */
const ROLE_KEY = 'hirevexa_demo_role';

export const DEMO_ROLES = ['recruiter', 'candidate', 'admin'];

export function getDemoRole() {
  const stored = localStorage.getItem(ROLE_KEY);
  return DEMO_ROLES.includes(stored) ? stored : 'recruiter';
}

export const setDemoRole = (role) => localStorage.setItem(ROLE_KEY, role);

export const clearDemoRole = () => localStorage.removeItem(ROLE_KEY);
