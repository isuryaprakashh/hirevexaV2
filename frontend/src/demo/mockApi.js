/**
 * Demo mode: the mock API.
 *
 * Implements every endpoint in docs/API.md with the same request and response
 * shapes, entirely in the browser. The API client hands requests here instead
 * of the network whenever the page is under /demo.
 *
 * State lives in localStorage under its own key, so a recruiter tab and a
 * candidate tab see the same data and nothing touches a real account. Each
 * request reads the state, changes it and writes it back synchronously (the
 * simulated latency happens first), which keeps two tabs from overwriting
 * each other.
 */
import { ApiError } from '../lib/api/errors.js';
import { DEMO_USER, LIVE_SOURCES } from './seedData.js';
import { buildSeedState, buildLiveJobs, startInterview, recordAnswer } from './seed.js';
import { analyzeResume, askResume, draftJob, gradeAssessment, detectSkills, matchResume } from './ai.js';

const STORAGE_KEY = 'hirevexa_demo_state_v2';
const STAGES = ['applied', 'assessed', 'interviewed', 'shortlisted', 'rejected', 'hired'];
const JOB_STATUSES = ['draft', 'open', 'closed'];
const RESUME_TYPES = /\.(pdf|docx|txt)$/i;
const MAX_RESUME_BYTES = 5 * 1024 * 1024;

/** Timing knobs. Tests turn `latency` off and shorten `analysisMs`. */
export const mockConfig = { latency: true, analysisMs: 3500 };

/** Restore the demo to its starting state. */
export function resetDemo() {
  localStorage.removeItem(STORAGE_KEY);
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

function loadState() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (stored && Array.isArray(stored.jobs) && Array.isArray(stored.applications)) return stored;
  } catch {
    // Corrupt or missing state falls through to a fresh seed.
  }
  return buildSeedState();
}

const saveState = (state) => localStorage.setItem(STORAGE_KEY, JSON.stringify(state));

/** Reveal analyses whose simulated processing time has passed. */
function settlePending(state) {
  const now = Date.now();
  for (const application of state.applications) {
    if (application.analysis_status === 'pending' && application.pending.ready_at <= now) {
      application.resume = application.pending.resume;
      application.resume_score = application.pending.score;
      application.analysis_status = 'done';
      application.updated_at = new Date(now).toISOString();
      delete application.pending;
    }
  }
}

const fail = (status, code, message) => {
  throw new ApiError(status, code, message);
};

const nowIso = () => new Date().toISOString();
const randomId = (length) => Math.random().toString(36).slice(2, 2 + length).padEnd(length, '0');

const slugify = (title) =>
  `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'job'}-${randomId(4)}`;

// ---------------------------------------------------------------------------
// Serialisers: stored records to API shapes
// ---------------------------------------------------------------------------

/** Weighted mean of the parts that exist (resume 40, assessment 30, interview 30). */
function scoresOf(application) {
  const parts = {
    resume: application.analysis_status === 'done' ? application.resume_score : null,
    assessment: application.assessment ? application.assessment.score : null,
    interview: application.interview ? application.interview.score : null,
  };
  const weights = { resume: 40, assessment: 30, interview: 30 };
  let total = 0;
  let weight = 0;
  for (const key of Object.keys(weights)) {
    if (parts[key] != null) {
      total += parts[key] * weights[key];
      weight += weights[key];
    }
  }
  return { ...parts, overall: weight ? Math.round(total / weight) : null };
}

function toSummary(state, application) {
  const job = state.jobs.find((item) => item.id === application.job_id);
  return {
    id: application.id,
    job_id: application.job_id,
    job_title: job ? job.title : '',
    name: application.name,
    email: application.email,
    stage: application.stage,
    analysis_status: application.analysis_status,
    scores: scoresOf(application),
    created_at: application.created_at,
    updated_at: application.updated_at,
  };
}

function toDetail(state, application) {
  const interview = application.interview;
  return {
    ...toSummary(state, application),
    phone: application.phone,
    token: application.token,
    notes: application.notes,
    resume: application.resume,
    assessment: application.assessment,
    interview: interview && {
      status: interview.status,
      question_count: interview.question_count,
      score: interview.score,
      turns: interview.turns,
      current_question: interview.current_question,
    },
  };
}

function toJob(state, job) {
  const stats = { total: 0 };
  STAGES.forEach((stage) => { stats[stage] = 0; });
  for (const application of state.applications) {
    if (application.job_id === job.id) {
      stats.total += 1;
      stats[application.stage] += 1;
    }
  }
  return { ...job, stats };
}

const hasAssessment = (job) => Boolean(job.assessment && job.assessment.questions.length);

function toJourney(state, application) {
  const job = state.jobs.find((item) => item.id === application.job_id);
  const assessment = !hasAssessment(job) ? 'skipped' : application.assessment ? 'done' : 'todo';
  const interview = application.interview;
  const interviewStep = interview
    ? (interview.status === 'completed' ? 'done' : 'active')
    : (assessment === 'todo' ? 'locked' : 'todo');
  const journey = {
    candidate_name: application.name,
    job: { title: job.title, company: DEMO_USER.company },
    steps: { application: 'done', assessment, interview: interviewStep },
  };
  if (interview) {
    journey.interview = {
      question_number: Math.min(interview.turns.length + 1, interview.question_count),
      question_count: interview.question_count,
      current_question: interview.current_question,
      turns: interview.turns.map(({ question, answer }) => ({ question, answer })),
    };
  }
  return journey;
}

// ---------------------------------------------------------------------------
// Lookups and validation
// ---------------------------------------------------------------------------

const findJob = (state, id) =>
  state.jobs.find((job) => job.id === id) || fail(404, 'not_found', 'Job not found');

const findApplication = (state, id) =>
  state.applications.find((item) => item.id === id) || fail(404, 'not_found', 'Candidate not found');

const findByToken = (state, token) =>
  state.applications.find((item) => item.token === token) || fail(404, 'not_found', 'This link is not valid');

const findOpenJob = (state, slug) =>
  state.jobs.find((job) => job.slug === slug && job.status === 'open')
  || fail(404, 'not_found', 'This job is not open for applications');

function normaliseAssessment(assessment) {
  if (!assessment) return { time_limit_minutes: 20, questions: [] };
  return {
    time_limit_minutes: Math.max(1, Number(assessment.time_limit_minutes) || 20),
    questions: (assessment.questions || []).map((question, index) => {
      const base = {
        id: question.id || `q${index + 1}_${randomId(3)}`,
        type: question.type === 'short' ? 'short' : 'mcq',
        prompt: String(question.prompt || '').trim(),
        skill: question.skill || 'General',
        points: Math.max(1, Number(question.points) || 1),
      };
      if (!base.prompt) fail(400, 'validation_error', `Question ${index + 1} needs a prompt`);
      if (base.type === 'short') return { ...base, guidance: question.guidance || '' };
      const options = (question.options || []).map((option) => String(option).trim());
      if (options.length < 2 || options.some((option) => !option)) {
        fail(400, 'validation_error', `Question ${index + 1} needs at least two filled-in options`);
      }
      const answerIndex = Number(question.answer_index);
      if (!Number.isInteger(answerIndex) || answerIndex < 0 || answerIndex >= options.length) {
        fail(400, 'validation_error', `Question ${index + 1} needs a correct answer`);
      }
      return { ...base, options, answer_index: answerIndex };
    }),
  };
}

/** Apply the editable Job fields in `body` onto `job`, validating each. */
function applyJobFields(job, body) {
  for (const field of ['title', 'description', 'location', 'employment_type']) {
    if (body[field] !== undefined) job[field] = String(body[field]).trim();
  }
  if (!job.title) fail(400, 'validation_error', 'Title is required');
  if (!job.description) fail(400, 'validation_error', 'Description is required');
  if (body.requirements !== undefined) {
    job.requirements = body.requirements.map((item) => String(item).trim()).filter(Boolean);
  }
  if (body.assessment !== undefined) job.assessment = normaliseAssessment(body.assessment);
  if (body.interview !== undefined) {
    job.interview = { question_count: Math.max(1, Math.min(8, Number(body.interview.question_count) || 5)) };
  }
  if (body.status !== undefined) {
    if (!JOB_STATUSES.includes(body.status)) fail(400, 'validation_error', 'Unknown status');
    job.status = body.status;
  }
}

function resumeFile(form) {
  const file = form && form.get('resume');
  if (!file || typeof file === 'string') fail(400, 'validation_error', 'A resume file is required');
  if (!RESUME_TYPES.test(file.name)) fail(400, 'unsupported_file', 'Upload a PDF, DOCX or TXT file');
  if (file.size > MAX_RESUME_BYTES) fail(400, 'file_too_large', 'The resume must be smaller than 5 MB');
  return file;
}

function nameFromFile(fileName) {
  const clean = fileName.replace(/\.[^.]+$/, '').replace(/resume|cv/gi, '').replace(/[-_.]+/g, ' ').trim();
  return clean ? clean.replace(/\b\w/g, (letter) => letter.toUpperCase()) : 'New Candidate';
}

function createApplication(state, job, { name, email, phone, file, text }) {
  const candidateName = (name || '').trim() || nameFromFile(file.name);
  const foundEmail = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const timestamp = nowIso();
  const application = {
    id: `a_${state.nextId++}`,
    job_id: job.id,
    name: candidateName,
    email: (email || '').trim() || (foundEmail ? foundEmail[0] : ''),
    phone: (phone || '').trim(),
    token: `c_${randomId(10)}`,
    stage: 'applied',
    analysis_status: 'pending',
    notes: '',
    resume: null,
    resume_score: null,
    insights: null,
    assessment: null,
    interview: null,
    created_at: timestamp,
    updated_at: timestamp,
    pending: {
      ready_at: Date.now() + mockConfig.analysisMs,
      ...analyzeResume({ text, fileName: file.name, name: candidateName }, job),
    },
  };
  state.applications.push(application);
  return application;
}

/** Move the stage forward for candidate progress, never over a recruiter's decision. */
function advanceStage(application, stage) {
  const order = ['applied', 'assessed', 'interviewed'];
  const current = order.indexOf(application.stage);
  if (current !== -1 && order.indexOf(stage) > current) application.stage = stage;
  application.updated_at = nowIso();
}

function filterLiveJobs(query) {
  const q = (query.get('q') || '').trim().toLowerCase();
  const location = (query.get('location') || '').trim().toLowerCase();
  const source = query.get('source') || '';
  const remoteOnly = query.get('remote') === 'true';
  return buildLiveJobs().filter((job) => {
    if (q && !`${job.title} ${job.company} ${job.tags.join(' ')}`.toLowerCase().includes(q)) return false;
    if (location && !job.location.toLowerCase().includes(location)) return false;
    if (source && job.source.id !== source) return false;
    return !remoteOnly || job.remote;
  });
}

// ---------------------------------------------------------------------------
// Routes: [method, pattern, handler({ state, params, body, form, query, text })]
// ---------------------------------------------------------------------------

const routes = [
  ['POST', /^\/auth\/register$/, ({ body }) => {
    if (!body.name || !body.email) fail(400, 'validation_error', 'Name and email are required');
    if (String(body.password || '').length < 8) fail(400, 'validation_error', 'Password must be at least 8 characters');
    return { token: 'demo-token', user: DEMO_USER };
  }],
  ['POST', /^\/auth\/login$/, ({ body }) => {
    if (!body.email || !body.password) fail(400, 'validation_error', 'Email and password are required');
    return { token: 'demo-token', user: DEMO_USER };
  }],
  ['GET', /^\/auth\/me$/, () => ({ user: DEMO_USER })],
  ['POST', /^\/auth\/logout$/, () => ({ ok: true })],

  ['GET', /^\/overview$/, ({ state }) => {
    const count = (stage) => state.applications.filter((item) => item.stage === stage).length;
    const recent = [...state.applications].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 6);
    return {
      stats: {
        open_jobs: state.jobs.filter((job) => job.status === 'open').length,
        candidates: state.applications.length,
        awaiting_review: count('interviewed'),
        shortlisted: count('shortlisted'),
      },
      recent_applications: recent.map((item) => toSummary(state, item)),
      jobs: state.jobs.map((job) => toJob(state, job)),
    };
  }],

  ['GET', /^\/jobs$/, ({ state }) => ({
    jobs: [...state.jobs].sort((a, b) => b.created_at.localeCompare(a.created_at)).map((job) => toJob(state, job)),
  })],
  ['POST', /^\/jobs\/draft$/, ({ body }) => {
    if (!body.title || !body.description) fail(400, 'validation_error', 'Title and description are required');
    return draftJob(body);
  }],
  ['POST', /^\/jobs$/, ({ state, body }) => {
    const draft = draftJob({ title: body.title || '', description: body.description || '' });
    const job = {
      id: `j_${state.nextId++}`,
      slug: slugify(body.title || ''),
      title: '',
      location: '',
      employment_type: '',
      description: '',
      requirements: draft.requirements,
      status: 'draft',
      assessment: draft.assessment,
      interview: { question_count: 5 },
      created_at: nowIso(),
    };
    applyJobFields(job, body);
    state.jobs.push(job);
    return { job: toJob(state, job) };
  }],
  ['GET', /^\/jobs\/([^/]+)$/, ({ state, params }) => ({ job: toJob(state, findJob(state, params[0])) })],
  ['PATCH', /^\/jobs\/([^/]+)$/, ({ state, params, body }) => {
    const job = findJob(state, params[0]);
    applyJobFields(job, body);
    return { job: toJob(state, job) };
  }],
  ['DELETE', /^\/jobs\/([^/]+)$/, ({ state, params }) => {
    const job = findJob(state, params[0]);
    state.jobs = state.jobs.filter((item) => item !== job);
    state.applications = state.applications.filter((item) => item.job_id !== job.id);
    return { ok: true };
  }],
  ['GET', /^\/jobs\/([^/]+)\/applications$/, ({ state, params, query }) => {
    const job = findJob(state, params[0]);
    const stage = query.get('stage');
    if (stage && !STAGES.includes(stage)) fail(400, 'validation_error', 'Unknown stage');
    return {
      applications: state.applications
        .filter((item) => item.job_id === job.id && (!stage || item.stage === stage))
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .map((item) => toSummary(state, item)),
    };
  }],
  ['POST', /^\/jobs\/([^/]+)\/applications$/, ({ state, params, form, text }) => {
    const job = findJob(state, params[0]);
    const application = createApplication(state, job, {
      name: form.get('name'), email: form.get('email'), file: resumeFile(form), text,
    });
    return { application: toSummary(state, application) };
  }],

  ['GET', /^\/applications\/([^/]+)$/, ({ state, params }) => ({
    application: toDetail(state, findApplication(state, params[0])),
  })],
  ['PATCH', /^\/applications\/([^/]+)$/, ({ state, params, body }) => {
    const application = findApplication(state, params[0]);
    if (body.stage !== undefined) {
      if (!STAGES.includes(body.stage)) fail(400, 'validation_error', 'Unknown stage');
      application.stage = body.stage;
    }
    if (body.notes !== undefined) application.notes = String(body.notes);
    application.updated_at = nowIso();
    return { application: toDetail(state, application) };
  }],
  ['DELETE', /^\/applications\/([^/]+)$/, ({ state, params }) => {
    const application = findApplication(state, params[0]);
    state.applications = state.applications.filter((item) => item !== application);
    return { ok: true };
  }],
  ['POST', /^\/applications\/([^/]+)\/ask$/, ({ state, params, body }) => {
    const application = findApplication(state, params[0]);
    const message = String(body.message || '').trim();
    if (!message) fail(400, 'validation_error', 'Ask a question first');
    if (!application.resume) fail(409, 'analysis_pending', 'The resume is still being analysed');
    const summary = toSummary(state, application);
    return askResume(message, { ...application, scores: summary.scores }, summary.job_title);
  }],

  ['GET', /^\/health$/, () => ({
    status: 'ok',
    llm: { provider: 'demo', model: 'rule-based simulator' },
    embeddings: { provider: 'demo', model: 'token overlap' },
  })],

  // Public: candidate journey
  ['GET', /^\/public\/jobs$/, ({ state, query }) => {
    const q = (query.get('q') || '').trim().toLowerCase();
    return {
      jobs: state.jobs
        .filter((job) => job.status === 'open')
        .filter((job) => !q || `${job.title} ${job.location} ${job.description}`.toLowerCase().includes(q))
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .map((job) => ({
          slug: job.slug,
          title: job.title,
          company: DEMO_USER.company,
          location: job.location,
          employment_type: job.employment_type,
          excerpt: job.description.replace(/\s+/g, ' ').slice(0, 300),
          created_at: job.created_at,
        })),
    };
  }],
  ['GET', /^\/public\/jobs\/([^/]+)$/, ({ state, params }) => {
    const job = findOpenJob(state, params[0]);
    return {
      job: {
        title: job.title,
        location: job.location,
        employment_type: job.employment_type,
        description: job.description,
        requirements: job.requirements,
        company: DEMO_USER.company,
        has_assessment: hasAssessment(job),
        interview_question_count: job.interview.question_count,
      },
    };
  }],
  ['POST', /^\/public\/jobs\/([^/]+)\/apply$/, ({ state, params, form, text }) => {
    const job = findOpenJob(state, params[0]);
    const name = String(form.get('name') || '').trim();
    const email = String(form.get('email') || '').trim();
    if (!name) fail(400, 'validation_error', 'Your name is required');
    if (!/^\S+@\S+\.\S+$/.test(email)) fail(400, 'validation_error', 'Enter a valid email address');
    const application = createApplication(state, job, { name, email, phone: form.get('phone'), file: resumeFile(form), text });
    return { token: application.token };
  }],
  ['GET', /^\/public\/applications\/([^/]+)$/, ({ state, params }) => toJourney(state, findByToken(state, params[0]))],
  ['GET', /^\/public\/applications\/([^/]+)\/assessment$/, ({ state, params }) => {
    const application = findByToken(state, params[0]);
    const job = findJob(state, application.job_id);
    if (!hasAssessment(job)) fail(404, 'not_found', 'This job has no assessment');
    if (application.assessment) fail(409, 'already_submitted', 'You have already submitted the assessment');
    return {
      time_limit_minutes: job.assessment.time_limit_minutes,
      questions: job.assessment.questions.map(({ id, type, prompt, options, points }) => (
        type === 'mcq' ? { id, type, prompt, options, points } : { id, type, prompt, points }
      )),
    };
  }],
  ['POST', /^\/public\/applications\/([^/]+)\/assessment$/, ({ state, params, body }) => {
    const application = findByToken(state, params[0]);
    const job = findJob(state, application.job_id);
    if (!hasAssessment(job)) fail(404, 'not_found', 'This job has no assessment');
    if (application.assessment) fail(409, 'already_submitted', 'You have already submitted the assessment');
    application.assessment = { submitted_at: nowIso(), ...gradeAssessment(job.assessment, body.answers) };
    advanceStage(application, 'assessed');
    return toJourney(state, application);
  }],
  ['POST', /^\/public\/applications\/([^/]+)\/interview\/start$/, ({ state, params }) => {
    const application = findByToken(state, params[0]);
    const step = toJourney(state, application).steps.interview;
    if (step === 'locked') fail(409, 'interview_locked', 'Finish the assessment before starting the interview');
    if (step === 'done') fail(409, 'already_completed', 'You have already completed the interview');
    if (step === 'todo') {
      const job = findJob(state, application.job_id);
      const resumeText = application.resume ? application.resume.text : application.pending.resume.text;
      application.interview = startInterview(job.interview.question_count, resumeText);
      application.updated_at = nowIso();
    }
    return toJourney(state, application);
  }],
  ['POST', /^\/public\/applications\/([^/]+)\/interview\/answer$/, ({ state, params, body }) => {
    const application = findByToken(state, params[0]);
    const interview = application.interview;
    if (!interview || interview.status !== 'active') fail(409, 'interview_not_active', 'There is no interview in progress');
    const answer = String(body.answer || '').trim();
    if (!answer) fail(400, 'validation_error', 'Write an answer before continuing');
    recordAnswer(interview, answer, detectSkills(interview.questions.join(' ')));
    if (interview.status === 'completed') advanceStage(application, 'interviewed');
    else application.updated_at = nowIso();
    return toJourney(state, application);
  }],

  // Public: job board
  ['GET', /^\/public\/live-jobs$/, ({ query }) => {
    const page = Math.max(1, Number(query.get('page')) || 1);
    const perPage = Math.max(1, Math.min(50, Number(query.get('per_page')) || 20));
    const matches = filterLiveJobs(query);
    return {
      jobs: matches.slice((page - 1) * perPage, page * perPage).map(({ description: _description, ...job }) => job),
      total: matches.length,
      page,
      per_page: perPage,
      sources: LIVE_SOURCES.map((source) => ({ ...source, ok: true })),
      updated_at: new Date(Date.now() - 12 * 60_000).toISOString(),
    };
  }],
  ['GET', /^\/public\/live-jobs\/([^/]+)$/, ({ params }) => {
    const job = buildLiveJobs().find((item) => item.id === decodeURIComponent(params[0]));
    return { job: job || fail(404, 'not_found', 'This listing is no longer available') };
  }],
  ['POST', /^\/public\/resume-match$/, ({ state, form, text }) => {
    const file = resumeFile(form);
    let job;
    if (form.get('live_job_id')) {
      job = buildLiveJobs().find((item) => item.id === form.get('live_job_id'));
    } else if (form.get('job_slug')) {
      job = state.jobs.find((item) => item.slug === form.get('job_slug') && item.status === 'open');
    } else if (form.get('description')) {
      job = { title: '', description: String(form.get('description')) };
    } else {
      fail(400, 'validation_error', 'Say which job to compare the resume with');
    }
    if (!job) fail(404, 'not_found', 'Job not found');
    return matchResume({ text, fileName: file.name }, job);
  }],
];

function latencyFor(method, pathname) {
  if (/\/jobs\/draft$|\/resume-match$/.test(pathname)) return 1400;
  if (/\/ask$|\/interview\/answer$/.test(pathname)) return 900;
  return method === 'GET' ? 180 : 420;
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Answer one API request from the mock.
 * @param {{method?: string, path: string, body?: object, form?: FormData}} request
 *   `path` is relative to /api and may carry a query string.
 * @returns {Promise<object>} The JSON the real API would return.
 * @throws {ApiError} With the status and code the real API would use.
 */
export async function handleMockRequest({ method = 'GET', path, body, form }) {
  const [pathname, search = ''] = path.split('?');
  if (mockConfig.latency) await wait(latencyFor(method, pathname) * (0.8 + Math.random() * 0.5));

  // Read the uploaded file before touching state, so the state update below is synchronous.
  const upload = form && form.get('resume');
  const text = upload && typeof upload !== 'string' && /\.txt$/i.test(upload.name) ? await upload.text() : '';

  const state = loadState();
  settlePending(state);
  for (const [routeMethod, pattern, handler] of routes) {
    const match = routeMethod === method && pathname.match(pattern);
    if (!match) continue;
    const result = handler({ state, params: match.slice(1), body: body || {}, form, query: new URLSearchParams(search), text });
    saveState(state);
    return JSON.parse(JSON.stringify(result));
  }
  throw new ApiError(404, 'not_found', 'Not found');
}
