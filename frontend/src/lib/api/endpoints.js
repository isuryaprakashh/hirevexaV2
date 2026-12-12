/** One function per endpoint in docs/API.md. */
import { request } from './client';

const post = (path, body, options) => request(path, { method: 'POST', body, ...options });
const patch = (path, body) => request(path, { method: 'PATCH', body });
const upload = (path, fields, options) => request(path, { method: 'POST', form: formOf(fields), ...options });
const remove = (path) => request(path, { method: 'DELETE' });
const open = { auth: false };

/** Multipart body from a plain object; empty values are left out. */
function formOf(fields) {
  const form = new FormData();
  Object.entries(fields).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') form.append(key, value);
  });
  return form;
}

/** Query string from a plain object; empty values are left out. */
function queryOf(params) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '' && value !== false) search.set(key, value);
  });
  const text = search.toString();
  return text ? `?${text}` : '';
}

export const api = {
  auth: {
    register: (fields) => post('/auth/register', fields, open),
    login: (fields) => post('/auth/login', fields, open),
    me: () => request('/auth/me'),
    logout: () => post('/auth/logout'),
  },

  overview: () => request('/overview'),

  jobs: {
    list: () => request('/jobs'),
    draft: (fields) => post('/jobs/draft', fields),
    create: (fields) => post('/jobs', fields),
    get: (id) => request(`/jobs/${id}`),
    update: (id, fields) => patch(`/jobs/${id}`, fields),
    remove: (id) => remove(`/jobs/${id}`),
    applications: (id, stage) => request(`/jobs/${id}/applications${queryOf({ stage })}`),
    addCandidate: (id, { resume, name, email }) =>
      request(`/jobs/${id}/applications`, { method: 'POST', form: formOf({ resume, name, email }) }),
  },

  applications: {
    get: (id) => request(`/applications/${id}`),
    update: (id, fields) => patch(`/applications/${id}`, fields),
    remove: (id) => remove(`/applications/${id}`),
    ask: (id, message) => post(`/applications/${id}/ask`, { message }),
  },

  public: {
    jobs: (q) => request(`/public/jobs${queryOf({ q })}`, open),
    job: (slug) => request(`/public/jobs/${slug}`, open),
    /**
     * `asCandidate` sends the signed-in candidate's token: the application is
     * linked to their account and `resume` may be left out to use the saved one.
     */
    apply: (slug, { name, email, phone, resume }, { asCandidate = false } = {}) =>
      upload(`/public/jobs/${slug}/apply`, { name, email, phone, resume }, { auth: asCandidate ? 'optional' : false }),
    journey: (token) => request(`/public/applications/${token}`, open),
    assessment: (token) => request(`/public/applications/${token}/assessment`, open),
    submitAssessment: (token, answers) => post(`/public/applications/${token}/assessment`, { answers }, open),
    startInterview: (token) => post(`/public/applications/${token}/interview/start`, undefined, open),
    answerInterview: (token, answer) => post(`/public/applications/${token}/interview/answer`, { answer }, open),
    liveJobs: (params) => request(`/public/live-jobs${queryOf(params)}`, open),
    liveJob: (id) => request(`/public/live-jobs/${encodeURIComponent(id)}`, open),
    /** `target` is one of `{live_job_id}`, `{job_slug}` or `{description}`. */
    resumeMatch: (resume, target) => upload('/public/resume-match', { resume, ...target }, open),
    resumeQuality: (resume) => upload('/public/resume-quality', { resume }, open),
  },

  /** The signed-in candidate's own account. */
  me: {
    profile: () => request('/me/profile'),
    updateProfile: (fields) => patch('/me/profile', fields),
    putResume: (resume) => request('/me/resume', { method: 'PUT', form: formOf({ resume }) }),
    removeResume: () => remove('/me/resume'),
    applications: () => request('/me/applications'),
    savedJobs: () => request('/me/saved-jobs'),
    saveJob: (job) => post('/me/saved-jobs', job),
    unsaveJob: (id) => remove(`/me/saved-jobs/${id}`),
    /** Fit check with the saved resume; `target` as in `public.resumeMatch`. 409 `no_resume` without one. */
    resumeMatch: (target) => post('/me/resume-match', target),
  },

  admin: {
    overview: () => request('/admin/overview'),
    users: (params) => request(`/admin/users${queryOf(params)}`),
    updateUser: (id, fields) => patch(`/admin/users/${id}`, fields),
    jobs: (params) => request(`/admin/jobs${queryOf(params)}`),
    updateJob: (id, fields) => patch(`/admin/jobs/${id}`, fields),
  },
};
