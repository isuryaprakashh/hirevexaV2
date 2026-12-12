/** Client-side checks for the job forms. Each returns '' when the value is fine. */

export const EMPLOYMENT_TYPES = ['Full-time', 'Part-time', 'Contract', 'Internship'];

export const MIN_DESCRIPTION_LENGTH = 80;

/** Field errors for the job details step, keyed by field name. */
export function detailErrors({ title, description }) {
  const errors = {};
  if (!title.trim()) errors.title = 'Give the job a title';
  if (description.trim().length < MIN_DESCRIPTION_LENGTH) {
    errors.description = `Paste the full description (at least ${MIN_DESCRIPTION_LENGTH} characters) so the draft has something to work from`;
  }
  return errors;
}

/** The first problem in an assessment, or ''. */
export function assessmentError(assessment) {
  for (const [index, question] of assessment.questions.entries()) {
    const name = `Question ${index + 1}`;
    if (!question.prompt.trim()) return `${name} needs a prompt`;
    if (question.type === 'mcq') {
      if (question.options.length < 2) return `${name} needs at least two options`;
      if (question.options.some((option) => !option.trim())) return `${name} has an empty option`;
      if (question.answer_index == null || question.answer_index >= question.options.length) {
        return `${name} needs a correct answer`;
      }
    }
  }
  return '';
}

let localId = 0;
/** A blank question of the given type, with a temporary id the server replaces or keeps. */
export function blankQuestion(type) {
  const id = `new_${Date.now().toString(36)}_${localId++}`;
  return type === 'mcq'
    ? { id, type: 'mcq', prompt: '', options: ['', '', '', ''], answer_index: 0, skill: '', points: 1 }
    : { id, type: 'short', prompt: '', guidance: '', skill: '', points: 3 };
}
