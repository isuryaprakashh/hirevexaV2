/**
 * Demo mode: builds the mock API's starting state from seedData.js.
 * The stored shapes are the API shapes plus a few internal fields that
 * mockApi.js strips before answering (`resume_score`, `insights`, `pending`,
 * and `interview.questions`).
 */
import {
  CORE_PEOPLE, EXTRA_PEOPLE, JOB_SPECS, SEED_PLAN, PRIYA_ANSWERS,
  INTERVIEW_ANSWERS, SHORT_ANSWERS, LIVE_JOB_ROWS, LIVE_SOURCES,
} from './seedData.js';
import { analyzeResume, draftJob, gradeAssessment, interviewQuestions, evaluateAnswer, detectSkills } from './ai.js';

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

function seedApplication(plan, index, jobs, now) {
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
    token: `c_${person.id}`,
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

/** The complete starting state: three jobs and twelve candidates. */
export function buildSeedState(now = Date.now()) {
  const jobs = JOB_SPECS.map((spec) => seedJob(spec, now));
  const applications = SEED_PLAN.map((plan, index) => seedApplication(plan, index, jobs, now));
  return { jobs, applications, nextId: applications.length + jobs.length + 1 };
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
