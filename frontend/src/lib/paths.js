/**
 * Route builders that work in both the real tree and the /demo tree.
 *
 * Real:  recruiter app under /app, candidate account under /me, admin under
 *        /admin, public pages at /jobs, /apply and /resume-score.
 * Demo:  everything under /demo (/demo/me, /demo/admin, ...). Because the recruiter's job list and the
 *        public job board would both be /demo/jobs, the recruiter's list
 *        lives at /demo/postings there; /demo/jobs/<key> is the recruiter's
 *        job when the key is a job id and the public page when it is a slug.
 */
import { useMemo } from 'react';
import { useLocation } from 'react-router-dom';

/** True on /demo and anything under it. */
export function isDemoPath(pathname = window.location.pathname) {
  return /^\/demo(\/|$)/.test(pathname);
}

/** Job ids are `j_…`; slugs never contain an underscore. Used to tell them apart in the demo tree. */
export const isJobId = (key) => /^j_/.test(key);

export function buildPaths(demo) {
  const app = demo ? '/demo' : '/app';
  const site = demo ? '/demo' : '';
  return {
    demo,
    home: app,
    jobs: demo ? '/demo/postings' : '/app/jobs',
    newJob: `${app}/jobs/new`,
    job: (id) => `${app}/jobs/${id}`,
    candidates: `${app}/candidates`,
    candidate: (id) => `${app}/candidates/${id}`,
    board: `${site}/jobs`,
    liveJob: (id) => `${site}/jobs/live/${encodeURIComponent(id)}`,
    publicJob: (slug) => `${site}/jobs/${slug}`,
    apply: (token) => `${site}/apply/${token}`,
    resumeScore: `${site}/resume-score`,
    me: `${site}/me`,
    meResume: `${site}/me/resume`,
    meApplications: `${site}/me/applications`,
    meSaved: `${site}/me/saved`,
    meProfile: `${site}/me/profile`,
    admin: `${site}/admin`,
    adminUsers: `${site}/admin/users`,
    adminJobs: `${site}/admin/jobs`,
    /** Where a signed-in user of this role lands. */
    homeFor: (role) => ({ candidate: `${site}/me`, admin: `${site}/admin` })[role] ?? app,
  };
}

/** Paths for the tree (real or demo) the current page belongs to. */
export function usePaths() {
  const demo = isDemoPath(useLocation().pathname);
  return useMemo(() => buildPaths(demo), [demo]);
}

/** The documentation page. It is the same in both trees. */
export const DOCS_PATH = '/readme';

/** Full URL for a path, for links that are copied and shared. */
export const absoluteUrl = (path) => `${window.location.origin}${path}`;
