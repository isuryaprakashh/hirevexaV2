/** Display helpers shared across features. */

export const STAGES = [
  { id: 'applied', label: 'Applied' },
  { id: 'assessed', label: 'Assessed' },
  { id: 'interviewed', label: 'Interviewed' },
  { id: 'shortlisted', label: 'Shortlisted' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'hired', label: 'Hired' },
];

export const stageLabel = (id) => STAGES.find((stage) => stage.id === id)?.label ?? id;

/** "just now", "12 min ago", "3 h ago", "5 d ago", then a short date. */
export function timeAgo(iso) {
  if (!iso) return '';
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} d ago`;
  return formatDate(iso);
}

export function formatDate(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

/**
 * Colour family for a 0-100 score. Always shown next to the number itself,
 * so colour is never the only signal.
 * @returns {'good'|'fair'|'low'|'none'}
 */
export function scoreTone(score) {
  if (score == null) return 'none';
  if (score >= 75) return 'good';
  if (score >= 50) return 'fair';
  return 'low';
}

export const TONE_TEXT = { good: 'text-emerald-700', fair: 'text-amber-700', low: 'text-rose-700', none: 'text-gray-400' };
export const TONE_FILL = { good: 'bg-emerald-600', fair: 'bg-amber-500', low: 'bg-rose-500', none: 'bg-gray-300' };
export const TONE_STROKE = { good: 'stroke-emerald-600', fair: 'stroke-amber-500', low: 'stroke-rose-500', none: 'stroke-gray-300' };

export function initials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] || '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?';
}

/** Message to show for any thrown value. */
export const errorMessage = (error) => error?.message || 'Something went wrong. Please try again.';

export const isEmail = (value) => /^\S+@\S+\.\S+$/.test(value.trim());

const RESUME_TYPES = /\.(pdf|docx|txt)$/i;
const MAX_RESUME_BYTES = 5 * 1024 * 1024;

/** Validation message for a chosen resume file, or '' when it is acceptable. */
export function resumeFileError(file) {
  if (!file) return 'Choose a resume file';
  if (!RESUME_TYPES.test(file.name)) return 'Use a PDF, DOCX or TXT file';
  if (file.size > MAX_RESUME_BYTES) return 'The file must be smaller than 5 MB';
  return '';
}

/** "1 recruiter", "3 recruiters": a count with its noun, for regular plurals. */
export const plural = (count, word) => `${count.toLocaleString()} ${word}${count === 1 ? '' : 's'}`;
