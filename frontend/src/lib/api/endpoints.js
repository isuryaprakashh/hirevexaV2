/** One function per endpoint in docs/API.md. */
import { request } from './client';

const post = (path, body, options) => request(path, { method: 'POST', body, ...options });
const patch = (path, body) => request(path, { method: 'PATCH', body });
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
    apply: (slug, { name, email, phone, resume }) =>
      request(`/public/jobs/${slug}/apply`, { method: 'POST', form: formOf({ name, email, phone, resume }), ...open }),
    journey: (token) => request(`/public/applications/${token}`, open),
    assessment: (token) => request(`/public/applications/${token}/assessment`, open),
    submitAssessment: (token, answers) => post(`/public/applications/${token}/assessment`, { answers }, open),
    startInterview: (token) => post(`/public/applications/${token}/interview/start`, undefined, open),
    answerInterview: (token, answer) => post(`/public/applications/${token}/interview/answer`, { answer }, open),
    liveJobs: (params) => request(`/public/live-jobs${queryOf(params)}`, open),
    liveJob: (id) => request(`/public/live-jobs/${encodeURIComponent(id)}`, open),
    /** `target` is one of `{live_job_id}`, `{job_slug}` or `{description}`. */
    resumeMatch: (resume, target) =>
      request('/public/resume-match', { method: 'POST', form: formOf({ resume, ...target }), ...open }),
  },
};
