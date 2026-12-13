/**
 * The seven resume quality checks, in the fixed order the API returns them
 * (docs/API.md, ResumeQuality). Used for copy that explains the score before
 * there is one: the upload prompt and the documentation.
 */
export const QUALITY_CHECKS = [
  { id: 'contact', label: 'Contact details', weight: 10, what: 'An email, a phone number and a profile or portfolio link.' },
  { id: 'sections', label: 'Structure', weight: 15, what: 'Clear summary, experience, education and skills sections.' },
  { id: 'impact', label: 'Measurable results', weight: 25, what: 'Bullets that state an outcome with a number.' },
  { id: 'verbs', label: 'Action verbs', weight: 15, what: 'Bullets that open with what you did, not "responsible for".' },
  { id: 'length', label: 'Length', weight: 10, what: 'Enough detail to judge, short enough to read in a minute.' },
  { id: 'skills', label: 'Skills', weight: 15, what: 'Named tools and skills a recruiter can match to a job.' },
  { id: 'clarity', label: 'Clarity', weight: 10, what: 'Short sentences, no walls of text, no first-person filler.' },
];

/** Grade bands: Needs work (<50), Fair (<70), Good (<85), Strong. */
export const QUALITY_GRADES = [
  { grade: 'Needs work', range: 'below 50' },
  { grade: 'Fair', range: '50 to 69' },
  { grade: 'Good', range: '70 to 84' },
  { grade: 'Strong', range: '85 and above' },
];
