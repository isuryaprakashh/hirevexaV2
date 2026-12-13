/**
 * Demo mode: builds the mock API's starting state from seedData.js.
 * The stored shapes are the API shapes plus a few internal fields that
 * mockApi.js strips before answering (`resume_score`, `insights`, `pending`,
 * and `interview.questions`).
 */
import {
  CORE_PEOPLE, EXTRA_PEOPLE, JOB_SPECS, SEED_PLAN, PRIYA_ANSWERS,
  INTERVIEW_ANSWERS, SHORT_ANSWERS, LIVE_JOB_ROWS, LIVE_SOURCES,
  DEMO_USER, DEMO_CANDIDATE, DEMO_ADMIN, DEMO_CANDIDATE_PROFILE, DEMO_SAVED,
  PLATFORM_FIRST, PLATFORM_LAST, PLATFORM_COMPANIES, PLATFORM_JOB_TITLES,
} from './seedData.js';
import { analyzeResume, draftJob, gradeAssessment, interviewQuestions, evaluateAnswer, detectSkills, hashString } from './ai.js';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const iso = (ms) => new Date(ms).toISOString();

/** Mean interview rating scaled to 0-100; null until an answer is rated. */
export function interviewScore(turns) {
  if (!turns.length) return null;
  return Math.round((turns.reduce((sum, turn) => sum + turn.rating, 0) / turns.length) * 10);
}

/** Append a rated turn and advance (or finish) the interview. Mutates `interview`. */
export function recordAnswer(interview, answer, skills) {
  const { rating, feedback } = evaluateAnswer(answer, skills);
  interview.turns.push({ question: interview.current_question, answer, rating, feedback });
  const done = interview.turns.length >= interview.question_count;
  interview.status = done ? 'completed' : 'active';
  interview.current_question = done ? null : interview.questions[interview.turns.length];
  interview.score = interviewScore(interview.turns);
}

/** A fresh interview for a candidate, opened on its first question. */
export function startInterview(questionCount, resumeText) {
  const questions = interviewQuestions(questionCount, detectSkills(resumeText));
  return { status: 'active', question_count: questionCount, score: null, turns: [], current_question: questions[0], questions };
}

function seedJob(spec, now) {
  const draft = draftJob(spec);
  return {
    id: spec.id,
    slug: spec.slug,
    title: spec.title,
    location: spec.location,
    employment_type: spec.employment_type,
    description: spec.description,
    requirements: spec.requirements || draft.requirements,
    status: 'open',
    assessment: draft.assessment,
    interview: { question_count: 5 },
    created_at: iso(now - spec.daysAgo * DAY),
  };
}

function seedResume(person, job) {
  const { score, resume } = analyzeResume({ text: person.resumeText, fileName: 'resume.pdf', name: person.name }, job);
  resume.semantic_method = 'embeddings';
  if (person.score == null) return { score, resume };
  // The five original people carry fixed, hand-written results.
  return {
    score: person.score,
    resume: {
      ...resume,
      summary: person.notes,
      years_experience: person.yearsExperience,
      links: person.links,
      semantic_score: person.semanticScore,
      llm_score: person.llmScore,
      evidence: resume.evidence.map((item, i) => ({ ...item, similarity: person.scoreBreakdown[i].similarity })),
    },
  };
}

function seedAssessment(job, plan, submittedAt) {
  let shortIndex = 0;
  const answers = job.assessment.questions.map((question, i) => {
    if (question.type === 'mcq') {
      const wrong = (question.answer_index + 1) % question.options.length;
      return { question_id: question.id, response: i < plan.mcq ? question.answer_index : wrong };
    }
    return { question_id: question.id, response: SHORT_ANSWERS[plan.tier][shortIndex++] ?? '' };
  });
  return { submitted_at: iso(submittedAt), ...gradeAssessment(job.assessment, answers) };
}

function seedInterview(job, plan, person) {
  const interview = startInterview(job.interview.question_count, person.resumeText);
  const skills = detectSkills(person.resumeText);
  const script = plan.person === 'demo_priya' ? PRIYA_ANSWERS : INTERVIEW_ANSWERS[plan.tier];
  script.slice(0, plan.answered).forEach((answer) => {
    recordAnswer(interview, answer.replace('{skill}', skills[0] || 'the main tool'), skills);
  });
  return interview;
}

function seedApplication(plan, index, jobs, now, token) {
  const person = [...CORE_PEOPLE, ...EXTRA_PEOPLE].find((item) => item.id === plan.person);
  const job = jobs.find((item) => item.id === JOB_SPECS.find((spec) => spec.key === plan.job).id);
  const createdAt = now - plan.minutesAgo * MINUTE;
  const { score, resume } = seedResume(person, job);
  return {
    id: `a_${index + 1}`,
    job_id: job.id,
    name: person.name,
    email: person.email,
    phone: person.phone,
    // The demo candidate applied while signed in, so these belong to the account.
    candidate_id: person.id === DEMO_CANDIDATE.person ? DEMO_CANDIDATE.id : null,
    token,
    stage: plan.stage,
    analysis_status: 'done',
    notes: plan.notes || '',
    resume,
    resume_score: score,
    insights: person.insights || null,
    assessment: plan.mcq == null ? null : seedAssessment(job, plan, createdAt + 20 * MINUTE),
    interview: plan.answered == null ? null : seedInterview(job, plan, person),
    created_at: iso(createdAt),
    updated_at: iso(Math.min(now - MINUTE, createdAt + 45 * MINUTE)),
  };
}

/** `c_<person>`, plus the job key for a person's second and later applications. */
function seedTokens() {
  const seen = new Set();
  return SEED_PLAN.map((plan) => {
    const token = seen.has(plan.person) ? `c_${plan.person}_${plan.job}` : `c_${plan.person}`;
    seen.add(plan.person);
    return token;
  });
}

/** Deterministic 0..n-1 from a label, so the platform data is identical on every run. */
const pick = (label, n) => hashString(label) % n;

/**
 * Everyone else on the platform, for the admin area: recruiters and
 * candidates who signed up over the last 30 days, plus the three demo accounts.
 */
function seedUsers(now) {
  const users = [
    { ...DEMO_ADMIN, created_at: iso(now - 75 * DAY), disabled: false },
    { ...DEMO_USER, created_at: iso(now - 41 * DAY), disabled: false },
    { id: DEMO_CANDIDATE.id, name: DEMO_CANDIDATE.name, email: DEMO_CANDIDATE.email, role: 'candidate', created_at: iso(now - 19 * DAY + 3 * 3600_000), disabled: false },
  ];
  let serial = 0;
  for (let day = 29; day >= 0; day -= 1) {
    const weekend = new Date(now - day * DAY).getUTCDay() % 6 === 0;
    const recruiters = (pick(`r${day}`, 5) < 2 ? 1 : 0) + (day % 9 === 0 ? 1 : 0);
    const candidates = pick(`c${day}`, weekend ? 3 : 6) + (day < 10 ? 1 : 0);
    for (let i = 0; i < recruiters + candidates; i += 1) {
      serial += 1;
      const first = PLATFORM_FIRST[(serial * 7) % PLATFORM_FIRST.length];
      const last = PLATFORM_LAST[(serial * 5) % PLATFORM_LAST.length];
      const recruiter = i < recruiters;
      users.push({
        id: `u_p${serial}`,
        name: `${first} ${last}`,
        email: `${first}.${last}${serial}@example.com`.toLowerCase(),
        role: recruiter ? 'recruiter' : 'candidate',
        ...(recruiter ? { company: PLATFORM_COMPANIES[serial % PLATFORM_COMPANIES.length] } : {}),
        created_at: iso(now - day * DAY - (pick(`t${serial}`, 10) + 1) * 3600_000),
        disabled: serial % 29 === 0,
      });
    }
  }
  return users;
}

/** Jobs other recruiters posted, shown only in the admin area (with their application counts). */
function seedPlatformJobs(users, now) {
  const recruiters = users.filter((user) => user.role === 'recruiter' && user.id !== DEMO_USER.id);
  return PLATFORM_JOB_TITLES.map((title, index) => {
    const owner = recruiters[index % recruiters.length];
    const daysAgo = Math.max(0, Math.min(29, Math.floor((now - new Date(owner.created_at).getTime()) / DAY) - pick(title, 3)));
    return {
      id: `j_p${index + 1}`,
      slug: `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-p${index + 1}`,
      title,
      company: owner.company,
      owner_id: owner.id,
      status: index % 5 === 4 ? 'closed' : 'open',
      applications_count: 4 + pick(`apps${title}`, 22),
      created_at: iso(now - daysAgo * DAY - 5 * 3600_000),
    };
  });
}

/**
 * Daily application counts for the platform jobs over the last 30 days
 * (oldest first), summing to their application counts, and how those
 * applications are spread across the pipeline.
 */
function seedHistory(platformJobs, now) {
  const total = platformJobs.reduce((sum, job) => sum + job.applications_count, 0);
  const weights = Array.from({ length: 30 }, (_, index) => {
    const weekday = new Date(now - (29 - index) * DAY).getUTCDay();
    return (weekday === 0 || weekday === 6 ? 1 : 3) + pick(`h${index}`, 4) + index / 10;
  });
  const sum = weights.reduce((a, b) => a + b, 0);
  // Largest-remainder rounding, so the days add up to the total without piling the rest onto one day.
  const exact = weights.map((weight) => (weight / sum) * total);
  const applications = exact.map(Math.floor);
  const short = total - applications.reduce((a, b) => a + b, 0);
  exact.map((value, index) => [value - Math.floor(value), index]).sort((a, b) => b[0] - a[0]).slice(0, short)
    .forEach(([, index]) => { applications[index] += 1; });
  const share = { applied: 0.4, assessed: 0.22, interviewed: 0.15, shortlisted: 0.07, rejected: 0.13, hired: 0.03 };
  const stages = Object.fromEntries(Object.entries(share).map(([stage, part]) => [stage, Math.round(total * part)]));
  return { applications, stages };
}

/** The demo candidate's saved jobs, with titles from the jobs they point at. */
function seedSaved(jobs, now) {
  const live = buildLiveJobs(now);
  return DEMO_SAVED.map(([kind, ref, daysAgo], index) => {
    const job = kind === 'live' ? live.find((item) => item.id === ref) : jobs.find((item) => item.slug === ref);
    return {
      id: `s_${index + 1}`,
      kind,
      ref,
      title: job.title,
      company: kind === 'live' ? job.company : DEMO_USER.company,
      location: job.location,
      url: kind === 'live' ? job.url : null,
      saved_at: iso(now - daysAgo * DAY),
    };
  });
}

/**
 * The complete starting state: three jobs and fifteen applications for the
 * recruiter; the candidate's profile, saved resume and saved jobs; and the
 * platform's users, other jobs and recent history for the admin.
 */
export function buildSeedState(now = Date.now()) {
  const jobs = JOB_SPECS.map((spec) => seedJob(spec, now));
  const tokens = seedTokens();
  const applications = SEED_PLAN.map((plan, index) => seedApplication(plan, index, jobs, now, tokens[index]));
  const users = seedUsers(now);
  const platformJobs = seedPlatformJobs(users, now);
  const sam = EXTRA_PEOPLE.find((person) => person.id === DEMO_CANDIDATE.person);
  return {
    jobs,
    applications,
    candidate: {
      ...DEMO_CANDIDATE_PROFILE,
      name: DEMO_CANDIDATE.name,
      email: DEMO_CANDIDATE.email,
      resume: { filename: 'sam-okafor-resume.pdf', text: sam.resumeText, updated_at: iso(now - 6 * DAY) },
    },
    saved: seedSaved(jobs, now),
    users,
    platformJobs,
    history: seedHistory(platformJobs, now),
    nextId: applications.length + jobs.length + 1,
  };
}

function liveDescription(title, company, location, remote, tags) {
  const [first = 'the core tools', ...rest] = tags;
  return [
    `${company} is hiring a ${title}${remote ? ' to join a distributed team' : ` in ${location}`}.`,
    '',
    'What you will do',
    `- Own day-to-day work involving ${first}${rest.length ? ` alongside ${rest.join(', ')}` : ''}`,
    '- Work closely with a small team and ship improvements every week',
    '- Write things down: plans, decisions and what you learned',
    '',
    'Requirements',
    `- 3+ years of relevant experience as a ${title.replace(/\s*\(.*\)/, '')} or similar`,
    ...tags.map((tag) => `- Hands-on experience with ${tag}`),
    '- Clear written communication in English',
    '',
    'This is a sample listing for the Hirevexa demo. The company is fictional.',
  ].join('\n');
}

/** Fictional LiveJob objects, newest first. Not persisted: rebuilt on demand. */
export function buildLiveJobs(now = Date.now()) {
  return LIVE_JOB_ROWS.map(([sourceId, providerId, title, company, location, remote, type, tags, salary, daysAgo]) => {
    const source = LIVE_SOURCES.find((item) => item.id === sourceId);
    const description = liveDescription(title, company, location, remote, tags);
    return {
      id: `${sourceId}:${providerId}`,
      source,
      title,
      company,
      company_logo: null,
      location,
      remote,
      employment_type: type,
      tags,
      salary,
      published_at: iso(now - daysAgo * DAY),
      // The listing is fictional, so "apply" leads to the provider's home page.
      url: source.url,
      excerpt: description.split('\n').filter(Boolean).slice(0, 3).join(' ').slice(0, 300),
      description,
    };
  }).sort((a, b) => b.published_at.localeCompare(a.published_at));
}
