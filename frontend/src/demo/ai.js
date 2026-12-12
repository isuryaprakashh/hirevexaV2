/**
 * Demo mode: simulated AI.
 *
 * Everything the real backend does with a language model or embeddings is
 * approximated here with deterministic rules, so the demo behaves plausibly
 * and identically on every run. Nothing in this file talks to a network.
 */
import { MCQ_BANK, INTERVIEW_QUESTIONS } from './seedData.js';

/** Skills the simulator can recognise in job descriptions and resumes. */
export const SKILL_SCAN = [
  'React', 'TypeScript', 'JavaScript', 'Node.js', 'Python', 'Django', 'Java', 'Go',
  'SQL', 'PostgreSQL', 'MongoDB', 'GraphQL', 'REST', 'AWS', 'Docker', 'Kubernetes', 'Terraform',
  'Figma', 'Design systems', 'User research', 'Prototyping', 'Accessibility',
  'Tableau', 'Statistics', 'Excel', 'dbt', 'Salesforce', 'SEO',
];

const STOP_WORDS = new Set([
  'and', 'the', 'of', 'on', 'in', 'an', 'to', 'with', 'for', 'or', 'at', 'by', 'from', 'as', 'is', 'are',
  'be', 'our', 'you', 'your', 'will', 'that', 'this', 'years', 'year', 'experience', 'strong', 'plus',
  'using', 'have', 'has', 'we', 'it', 'their', 'work', 'working', 'ability', 'hands',
]);

const SECTION_HEADINGS = ['summary', 'experience', 'education', 'skills', 'projects', 'certifications'];

export function hashString(text) {
  let hash = 0;
  for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  return hash;
}

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const hasSkill = (text, skill) =>
  new RegExp(`(^|[^a-z0-9])${escapeRegExp(skill.toLowerCase())}([^a-z0-9]|$)`).test(text.toLowerCase());

/** Skills from SKILL_SCAN that appear in the text, in SKILL_SCAN order. */
export function detectSkills(text = '') {
  return SKILL_SCAN.filter((skill) => hasSkill(text, skill));
}

/** Lowercased content words with a crude suffix stem, for overlap scoring. */
function tokens(text) {
  return (text.toLowerCase().match(/[a-z][a-z0-9+#.]*/g) || [])
    .map((word) => word.replace(/\.+$/, ''))
    .filter((word) => word.length > 1 && !STOP_WORDS.has(word))
    .map((word) => (word === 'led' ? 'lead' : word.replace(/(ing|ed|es|s)$/, '')));
}

const bullets = (items) => items.map((item) => `- ${item}`).join('\n');

/** Resume body lines tagged with the section they sit under. */
function resumeLines(text) {
  const lines = [];
  let section = 'summary';
  text.split('\n').forEach((raw, index) => {
    const line = raw.trim();
    if (!line) return;
    if (SECTION_HEADINGS.includes(line.toLowerCase())) {
      section = line.toLowerCase();
      return;
    }
    if (index < 2) return; // name and contact line
    lines.push({ text: line.replace(/^[-•*]\s*/, ''), section });
  });
  return lines;
}

function yearsOfExperience(text) {
  const stated = text.match(/(\d{1,2})\+?\s+years?/i);
  if (stated) return Number(stated[1]);
  const years = (text.match(/\b(19|20)\d{2}\b/g) || []).map(Number);
  if (years.length < 2) return null;
  return Math.max(0, Math.min(40, new Date().getFullYear() - Math.min(...years)));
}

function extractLinks(text) {
  const found = text.match(/\b(?:https?:\/\/)?(?:[a-z0-9-]+\.)+(?:com|dev|io|org|net)\/[^\s|,)]+/gi) || [];
  return [...new Set(found.map((link) => (link.startsWith('http') ? link : `https://${link}`)))];
}

/**
 * Best supporting line in the resume for each requirement.
 * @returns {{requirement: string, excerpt: string, section: string, similarity: number}[]}
 */
export function findEvidence(requirements, resumeText) {
  const lines = resumeLines(resumeText).map((line) => ({ ...line, tokens: new Set(tokens(line.text)) }));
  const years = yearsOfExperience(resumeText);

  return requirements.map((requirement) => {
    const wanted = [...new Set(tokens(requirement))];
    let best = null;
    let bestOverlap = 0;
    for (const line of lines) {
      const overlap = wanted.filter((word) => line.tokens.has(word)).length;
      // On a tie, concrete experience beats a summary or a skills list.
      const better = overlap > bestOverlap
        || (overlap === bestOverlap && overlap > 0 && line.section === 'experience' && best.section !== 'experience');
      if (better) {
        best = line;
        bestOverlap = overlap;
      }
    }
    const jitter = (hashString(requirement + resumeText.length) % 8) / 100;
    let similarity = best ? Math.min(0.95, 0.42 + 0.5 * (bestOverlap / wanted.length) + jitter) : 0.1 + jitter;

    const minimumYears = requirement.match(/(\d{1,2})\+?\s*years?/i);
    if (minimumYears && years != null) {
      const needed = Number(minimumYears[1]);
      similarity = years >= needed ? 0.9 + jitter / 2 : Math.max(0.15, (years / needed) * 0.7);
      best = lines.find((line) => /\byears?\b/i.test(line.text)) || best;
    }
    return {
      requirement,
      excerpt: best ? best.text : '',
      section: best ? best.section : 'none',
      similarity: Math.round(similarity * 100) / 100,
    };
  });
}

function fitVerdict(score) {
  if (score >= 85) return 'Strong fit: recommend moving to the next step.';
  if (score >= 70) return 'Good fit with some gaps: worth a focused conversation.';
  if (score >= 55) return 'Partial fit: proceed only if the pipeline is thin.';
  return 'Weak fit for this role as written.';
}

/** A stand-in resume for files the browser cannot read (PDF, DOCX). */
function placeholderResume(name, fileName, jobSkills) {
  const seed = hashString(fileName);
  const known = jobSkills.filter((_, i) => (seed >> i) % 3 !== 0);
  const years = 2 + (seed % 7);
  return [
    name,
    `Sample text: ${fileName} is not read in the demo, so this stand-in resume is analysed instead.`,
    '',
    'SUMMARY',
    `Professional with ${years} years of experience.`,
    '',
    'EXPERIENCE',
    `- Delivered projects using ${known.slice(0, 3).join(', ') || 'a range of tools'}`,
    '- Worked with a cross-functional team and reported results to stakeholders',
    '',
    'SKILLS',
    known.join(', ') || 'Communication, Planning',
  ].join('\n');
}

/**
 * Simulated resume analysis against a job.
 * @param {{text: string, fileName: string, name: string}} input `text` is '' for binary files.
 * @param {{title: string, description: string, requirements: string[]}} job
 * @returns {{score: number, resume: object}} `resume` matches ApplicationDetail.resume.
 */
export function analyzeResume({ text, fileName, name }, job) {
  const jobSkills = detectSkills(`${job.title}\n${job.description}\n${(job.requirements || []).join('\n')}`);
  const resumeText = text || placeholderResume(name, fileName, jobSkills);
  const resumeSkills = detectSkills(resumeText);
  const matched = jobSkills.filter((skill) => resumeSkills.includes(skill));
  const missing = jobSkills.filter((skill) => !resumeSkills.includes(skill));
  const evidence = findEvidence(job.requirements || [], resumeText);

  const meanSimilarity = evidence.length
    ? evidence.reduce((sum, item) => sum + item.similarity, 0) / evidence.length
    : 0.5;
  const semantic = Math.round(Math.min(96, 22 + meanSimilarity * 78));
  const coverage = jobSkills.length ? matched.length / jobSkills.length : 0.5;
  const llm = Math.round(Math.min(96, 34 + coverage * 56 + (hashString(resumeText) % 7)));
  const score = Math.round((semantic + llm) / 2);
  const years = yearsOfExperience(resumeText);

  const summary = [
    fitVerdict(score),
    years != null ? `About ${years} year${years === 1 ? '' : 's'} of experience.` : 'Length of experience is not stated.',
    matched.length ? `Covers ${matched.slice(0, 5).join(', ')}.` : 'None of the key skills are named in the resume.',
    missing.length ? `No mention of ${missing.slice(0, 4).join(', ')}.` : 'No obvious skill gaps.',
  ].join(' ');

  return {
    score,
    resume: {
      text: resumeText,
      summary,
      years_experience: years,
      links: extractLinks(resumeText),
      matched_skills: matched,
      missing_skills: missing,
      semantic_score: semantic,
      llm_score: llm,
      semantic_method: 'tfidf',
      evidence,
    },
  };
}

/** Requirements pulled from bullet lines; synthesised when the text has none. */
function draftRequirements(title, description, skills) {
  const fromBullets = description
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => /^([-•*]|\d+[.)])\s+/.test(line))
    .map((line) => line.replace(/^([-•*]|\d+[.)])\s+/, '').replace(/[.;]$/, ''))
    .filter((line) => line.split(/\s+/).length >= 3 && line.length <= 140);
  if (fromBullets.length >= 3) return fromBullets.slice(0, 6);

  const years = description.match(/(\d{1,2})\+?\s+years?/i);
  const drafted = [];
  if (years) drafted.push(`${years[1]}+ years of relevant experience`);
  skills.slice(0, 4).forEach((skill) => drafted.push(`Hands-on experience with ${skill}`));
  drafted.push(`A track record of delivering results as a ${title}`);
  drafted.push('Clear written and verbal communication');
  return [...new Set([...fromBullets, ...drafted])].slice(0, 6);
}

/**
 * Simulated POST /jobs/draft: requirements plus a tailored assessment.
 * @returns {{requirements: string[], assessment: {time_limit_minutes: number, questions: object[]}}}
 */
export function draftJob({ title, description }) {
  const skills = detectSkills(`${title}\n${description}`);
  // One question per detected skill first, then a second round, then general ones.
  const picked = [];
  for (const round of [0, 1]) {
    for (const skill of skills) {
      const item = MCQ_BANK.filter((entry) => entry.skill === skill)[round];
      if (item) picked.push(item);
    }
  }
  picked.splice(6);
  for (const item of MCQ_BANK.filter((entry) => entry.skill === 'General')) {
    if (picked.length >= 6) break;
    picked.push(item);
  }

  const mcqs = picked.slice(0, 6).map((item, index) => ({
    id: `q${index + 1}`,
    type: 'mcq',
    prompt: item.prompt,
    options: [...item.options],
    answer_index: item.answer_index,
    skill: item.skill,
    points: 1,
  }));
  const focus = skills[0] || 'your core skill';
  const shorts = [
    {
      prompt: `Describe a project where you used ${focus} to solve a real problem. What was your role and what was the outcome?`,
      guidance: 'A specific project, the candidate\'s own contribution, and a measurable outcome.',
      skill: skills[0] || 'Experience',
    },
    {
      prompt: `You join as ${/^[aeiou]/i.test(title) ? 'an' : 'a'} ${title} and inherit work that is behind schedule. What do you do in your first two weeks?`,
      guidance: 'Prioritisation, communication with stakeholders, and a realistic plan rather than heroics.',
      skill: 'Judgement',
    },
  ].map((item, index) => ({ id: `q${mcqs.length + index + 1}`, type: 'short', points: 3, ...item }));

  return {
    requirements: draftRequirements(title, description, skills),
    assessment: { time_limit_minutes: 20, questions: [...mcqs, ...shorts] },
  };
}

function gradeShort(response, question) {
  const text = String(response || '').trim();
  const words = text.split(/\s+/).filter(Boolean).length;
  if (!words) return { earned: 0, feedback: 'No answer given.' };
  const specific = /\d/.test(text);
  const reasoned = /\b(because|so that|trade-?off|decided|instead|first|then|result|priorit)/i.test(text);
  let fraction = words < 8 ? 0.2 : 0.4;
  if (words >= 30) fraction += 0.2;
  if (specific) fraction += 0.2;
  if (reasoned) fraction += 0.2;
  const notes = [
    words < 30 ? 'Short on detail' : 'Good level of detail',
    specific ? 'includes concrete specifics' : 'no concrete numbers or outcomes',
    reasoned ? 'explains the reasoning' : 'does not explain why',
  ];
  return { earned: Math.round(question.points * fraction), feedback: `${notes.join(', ')}.` };
}

/**
 * Grade a submitted assessment.
 * @param {{questions: object[]}} assessment The job's assessment, with answers.
 * @param {{question_id: string, response: number|string}[]} answers
 */
export function gradeAssessment(assessment, answers) {
  const byId = new Map((answers || []).map((answer) => [answer.question_id, answer.response]));
  const graded = assessment.questions.map((question) => {
    const response = byId.get(question.id);
    if (question.type === 'mcq') {
      const index = response === '' || response == null ? null : Number(response);
      const correct = index === question.answer_index;
      return {
        question_id: question.id,
        prompt: question.prompt,
        type: 'mcq',
        response: index == null ? null : question.options[index] ?? null,
        correct,
        earned: correct ? question.points : 0,
        points: question.points,
        feedback: null,
      };
    }
    const { earned, feedback } = gradeShort(response, question);
    return {
      question_id: question.id,
      prompt: question.prompt,
      type: 'short',
      response: String(response || ''),
      correct: earned >= question.points * 0.6,
      earned,
      points: question.points,
      feedback,
    };
  });
  const earned = graded.reduce((sum, item) => sum + item.earned, 0);
  const total = graded.reduce((sum, item) => sum + item.points, 0);
  return {
    score: total ? Math.round((earned / total) * 100) : 0,
    earned_points: earned,
    total_points: total,
    answers: graded,
  };
}

/** Interview script for one candidate: templates filled with their skills. */
export function interviewQuestions(count, skills = []) {
  const fill = (template) =>
    template
      .replace('{skill}', skills[0] || 'your main area of expertise')
      .replace('{skill2}', skills[1] || skills[0] || 'your day-to-day tools');
  return Array.from({ length: count }, (_, i) => fill(INTERVIEW_QUESTIONS[i % INTERVIEW_QUESTIONS.length]));
}

/** Rate an interview answer 1-10 on length, ownership, specifics and reasoning. */
export function evaluateAnswer(answer, skills = []) {
  const text = answer.toLowerCase();
  const words = answer.trim().split(/\s+/).filter(Boolean).length;
  const hasMetric = /\d/.test(answer);
  const hasOwnership = /\b(i|we)\s+(led|built|designed|owned|implemented|migrated|created|fixed|shipped|wrote|ran|kept)\b/.test(text);
  const mentionsSkill = skills.some((skill) => text.includes(skill.toLowerCase()));
  const hasReasoning = /\b(because|so that|trade-?off|decided|instead|therefore|result)\b/.test(text);

  let rating = 2;
  if (words >= 12) rating += 2;
  if (words >= 30) rating += 1;
  if (words >= 60) rating += 1;
  if (hasMetric) rating += 1;
  if (hasOwnership) rating += 1;
  if (mentionsSkill) rating += 1;
  if (hasReasoning) rating += 1;
  rating = Math.max(1, Math.min(10, rating));

  const positives = [];
  const improvements = [];
  (hasOwnership ? positives : improvements).push(
    hasOwnership ? 'Clear personal ownership of the work' : 'Does not say what they personally did'
  );
  (hasMetric ? positives : improvements).push(
    hasMetric ? 'Backs the story with concrete numbers' : 'No measurable result given'
  );
  (hasReasoning ? positives : improvements).push(
    hasReasoning ? 'Explains the reasoning behind decisions' : 'Does not explain why that approach was chosen'
  );
  if (words < 12) improvements.unshift('Very short answer without a specific example');

  const headline = rating >= 8 ? '**Strong answer.**' : rating >= 5 ? '**Solid answer with room to grow.**' : '**Needs more depth.**';
  return { rating, feedback: `${headline}\n${bullets([...positives, ...improvements].slice(0, 4))}` };
}

/**
 * Simulated POST /applications/:id/ask: answers from the resume and its analysis.
 * @param {string} message
 * @param {{name: string, resume: object, scores: object, insights?: object}} candidate
 * @param {string} jobTitle
 * @returns {{reply: string, sources: string[]}}
 */
export function askResume(message, candidate, jobTitle) {
  const { resume, insights } = candidate;
  const question = message.toLowerCase();
  const has = (...words) => words.some((word) => question.includes(word));
  const firstName = candidate.name.split(' ')[0];
  const lines = resumeLines(resume.text);
  const skills = detectSkills(resume.text);
  const strongest = [...resume.evidence].filter((item) => item.excerpt).sort((a, b) => b.similarity - a.similarity);
  const weakest = [...resume.evidence].sort((a, b) => a.similarity - b.similarity);
  const fromSection = (section) => lines.filter((line) => line.section === section).map((line) => line.text);
  const roles = fromSection('experience').filter((line) => /\(\d{4}|\b(19|20)\d{2}\b/.test(line));

  let reply;
  let sources;
  if (has('skill', 'stack', 'tech', 'tool', 'language')) {
    reply = bullets([
      skills.length ? `Skills named in the resume: ${skills.join(', ')}` : 'The resume does not name specific tools',
      `Matches for ${jobTitle}: ${resume.matched_skills.join(', ') || 'none'}`,
      `Not mentioned: ${resume.missing_skills.join(', ') || 'nothing notable'}`,
    ]);
    sources = fromSection('skills');
  } else if (has('weak', 'gap', 'concern', 'risk', 'missing', 'red flag', 'lack')) {
    reply = bullets(insights?.gaps || [
      resume.missing_skills.length ? `No mention of ${resume.missing_skills.join(', ')}` : 'No missing key skills',
      weakest[0] ? `Thinnest evidence for: "${weakest[0].requirement}"` : 'Evidence is even across requirements',
      'Confirm depth for each listed skill in the interview',
    ]);
    sources = weakest.slice(0, 2).map((item) => item.excerpt).filter(Boolean);
  } else if (has('strength', 'strong', 'good at', 'stand out', 'best')) {
    reply = bullets(insights?.strengths || strongest.slice(0, 3).map((item) => `${item.requirement}: ${item.excerpt}`));
    sources = strongest.slice(0, 3).map((item) => item.excerpt);
  } else if (has('experience', 'year', 'background', 'worked', 'career', 'education', 'degree')) {
    const years = resume.years_experience;
    reply = bullets([
      years != null ? `About ${years} year${years === 1 ? '' : 's'} of professional experience` : 'Length of experience is not stated clearly',
      ...(insights?.experience || [...roles, ...fromSection('education')].slice(0, 4)),
    ]);
    sources = [...roles, ...fromSection('education')].slice(0, 3);
  } else if (has('question', 'ask', 'interview', 'probe')) {
    reply = bullets([
      `Walk me through a project where you used ${skills[0] || 'your main skill'} end to end`,
      weakest[0] ? `Probe this requirement: ${weakest[0].requirement}` : 'Tell me about a time a project went off track',
      resume.missing_skills[0] ? `How would you get up to speed on ${resume.missing_skills[0]}?` : 'What would you change about your last project?',
    ]);
    sources = strongest.slice(0, 2).map((item) => item.excerpt);
  } else if (has('fit', 'hire', 'recommend', 'score', 'match', 'should', 'verdict', 'summar', 'overview')) {
    const score = candidate.scores.resume;
    reply = bullets([
      score != null ? `Resume fit: ${score} out of 100 for ${jobTitle}` : 'The resume has not been scored yet',
      fitVerdict(score ?? 0),
      strongest[0] ? `Best evidence: ${strongest[0].excerpt}` : 'No strong evidence found',
      resume.missing_skills[0] ? `Main gap: ${resume.missing_skills.slice(0, 3).join(', ')}` : 'No major gap identified',
    ]);
    sources = strongest.slice(0, 2).map((item) => item.excerpt);
  } else {
    reply = bullets([
      `${firstName}'s resume names ${skills.slice(0, 4).join(', ') || 'no specific tools'}`,
      'Try asking about strengths, gaps, experience, or what to probe in the interview',
    ]);
    sources = lines.filter((line) => line.section === 'summary').map((line) => line.text).slice(0, 1);
  }
  return { reply, sources: [...new Set(sources)].slice(0, 3) };
}

/**
 * Simulated POST /public/resume-match: a fit check that stores nothing.
 * @param {{text: string, fileName: string}} file
 * @param {{title: string, description: string, requirements?: string[]}} job
 */
export function matchResume(file, job) {
  const requirements = job.requirements?.length
    ? job.requirements
    : draftRequirements(job.title || 'this role', job.description, detectSkills(`${job.title}\n${job.description}`));
  const { score, resume } = analyzeResume({ ...file, name: 'Sample Candidate' }, { ...job, requirements });
  return {
    score,
    summary: resume.summary,
    matched_skills: resume.matched_skills,
    missing_skills: resume.missing_skills,
    evidence: resume.evidence,
    semantic_method: resume.semantic_method,
  };
}
