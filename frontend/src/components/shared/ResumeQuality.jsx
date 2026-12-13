import { cn } from '@/lib/utils';
import { QUALITY_CHECKS } from '@/lib/resumeQuality';
import { FadeIn, SectionLabel } from './PageHeader';
import { Meter, ScoreRing } from './scores';

/** Each check's status in words; the colour only repeats what the words say. */
const STATUS = {
  pass: { label: 'Pass', text: 'text-emerald-700', tone: 'good' },
  warn: { label: 'Could be better', text: 'text-amber-700', tone: 'fair' },
  fail: { label: 'Needs work', text: 'text-rose-700', tone: 'low' },
};

const CHECK_LABELS = {
  contact: 'Contact details', sections: 'Structure', impact: 'Measurable results', verbs: 'Action verbs',
  length: 'Length', skills: 'Skills', clarity: 'Clarity',
};

/** One line under the grade: how many checks still need attention. */
function verdict(checks) {
  const open = checks.filter((check) => check.status !== 'pass').length;
  if (!open) return 'Every check passes. Tailor it to each job and you are ready to apply.';
  return `${open} of ${checks.length} checks need attention. The suggestions below are ordered by how much they would raise your score.`;
}

function CheckRow({ check }) {
  const status = STATUS[check.status] ?? STATUS.warn;
  return (
    <li className="grid gap-x-8 gap-y-2 py-4 sm:grid-cols-[minmax(0,1fr)_9rem]">
      <div className="min-w-0">
        <p className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <span className="text-[15px] font-medium text-gray-900">{check.label}</span>
          <span className="text-[13px] text-gray-600">Weight {check.weight}%</span>
        </p>
        <p className="mt-1 text-sm leading-relaxed text-gray-600">{check.detail}</p>
      </div>
      <div className="sm:pt-0.5">
        <p className="flex items-baseline justify-between gap-3">
          <span className={cn('text-[13px] font-medium', status.text)}>{status.label}</span>
          <span className="font-display text-lg font-light text-gray-900 tabular-nums">
            {check.score}<span className="sr-only"> out of 100</span>
          </span>
        </p>
        <Meter value={check.score} tone={status.tone} className="mt-2" />
      </div>
    </li>
  );
}

function Suggestion({ suggestion, index }) {
  return (
    <li className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-3 py-5">
      <span aria-hidden="true" className="pt-px font-display text-sm font-medium text-emerald-700 tabular-nums">
        {String(index + 1).padStart(2, '0')}
      </span>
      <div className="min-w-0">
        <p className="text-[15px] font-medium text-gray-900">{suggestion.title}</p>
        <p className="mt-1 text-sm leading-relaxed text-gray-600">{suggestion.detail}</p>
        {suggestion.examples?.length > 0 && (
          <figure className="mt-3">
            <figcaption className="text-xs text-gray-600">From your resume</figcaption>
            <ul className="mt-1.5 space-y-1.5">
              {suggestion.examples.map((example) => (
                <li key={example}>
                  <q className="block border-l-2 border-gray-200 pl-3 text-sm leading-relaxed text-gray-700 before:content-none after:content-none">
                    {example}
                  </q>
                </li>
              ))}
            </ul>
          </figure>
        )}
        {CHECK_LABELS[suggestion.check] && (
          <p className="mt-2.5 text-xs text-gray-600">Improves: {CHECK_LABELS[suggestion.check]}</p>
        )}
      </div>
    </li>
  );
}

/**
 * The full ResumeQuality report: score and grade, the seven checks, then the
 * suggestions with the lines they refer to. Used by /resume-score and /me/resume.
 * @param {{quality: object, headingLevel?: 'h2'|'h3', className?: string}} props
 */
export function ResumeQualityReport({ quality, headingLevel = 'h2', className }) {
  const Heading = headingLevel;
  return (
    <div className={cn('space-y-12', className)}>
      <FadeIn className="flex flex-col gap-6 sm:flex-row sm:items-center sm:gap-8">
        <ScoreRing score={quality.score} size={120} label="Resume quality" />
        <div className="min-w-0">
          <p className="text-sm text-gray-600">Resume quality</p>
          <Heading className="mt-0.5 font-display text-4xl font-light tracking-[-0.04em] text-gray-900">{quality.grade}</Heading>
          <p className="mt-2 max-w-lg text-[15px] leading-relaxed text-gray-600">{verdict(quality.checks)}</p>
          <p className="mt-2 text-[13px] text-gray-600 tabular-nums">{quality.word_count} words · score out of 100</p>
        </div>
      </FadeIn>

      <FadeIn delay={0.05}>
        <SectionLabel as={headingLevel}>Checks</SectionLabel>
        <ul className="mt-3 divide-y divide-gray-200/70 border-y border-gray-200/70">
          {quality.checks.map((check) => <CheckRow key={check.id} check={check} />)}
        </ul>
      </FadeIn>

      <FadeIn delay={0.1}>
        <SectionLabel as={headingLevel}>What to improve</SectionLabel>
        {quality.suggestions.length ? (
          <ol className="mt-3 divide-y divide-gray-200/70 border-y border-gray-200/70">
            {quality.suggestions.map((suggestion, index) => (
              <Suggestion key={`${suggestion.check}-${suggestion.title}`} suggestion={suggestion} index={index} />
            ))}
          </ol>
        ) : (
          <p className="mt-3 border-y border-gray-200/70 py-5 text-sm text-gray-600">Nothing to fix. Keep each version focused on the job you are applying for.</p>
        )}
      </FadeIn>
    </div>
  );
}

/** Compact version for the candidate home: ring, grade and the top three suggestions. */
export function QualitySummary({ quality, action }) {
  const top = quality.suggestions.slice(0, 3);
  return (
    <div className="grid gap-8 sm:grid-cols-[auto_minmax(0,1fr)]">
      <div className="flex items-center gap-5 sm:block">
        <ScoreRing score={quality.score} size={96} label="Resume quality" />
        <div className="sm:mt-4">
          <p className="font-display text-2xl font-light tracking-[-0.025em] text-gray-900">{quality.grade}</p>
          <p className="text-[13px] text-gray-600">out of 100</p>
        </div>
      </div>
      <div className="min-w-0">
        {top.length ? (
          <ol className="divide-y divide-gray-200/70 border-y border-gray-200/70">
            {top.map((suggestion, index) => (
              <li key={`${suggestion.check}-${suggestion.title}`} className="flex gap-3 py-3.5">
                <span aria-hidden="true" className="font-display text-sm font-medium text-emerald-700 tabular-nums">{index + 1}</span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-900">{suggestion.title}</p>
                  <p className="mt-0.5 line-clamp-2 text-[13px] leading-relaxed text-gray-600">{suggestion.detail}</p>
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <p className="border-y border-gray-200/70 py-3.5 text-sm text-gray-600">Every check passes.</p>
        )}
        {action && <div className="mt-4">{action}</div>}
      </div>
    </div>
  );
}

/** What gets checked, before there is a score: the seven checks and their weights. */
export function QualityChecksPreview({ className }) {
  return (
    <dl className={cn('divide-y divide-gray-200/70 border-y border-gray-200/70', className)}>
      {QUALITY_CHECKS.map((check) => (
        <div key={check.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 py-3">
          <dt className="text-sm font-medium text-gray-900">{check.label}</dt>
          <dd className="text-[13px] text-gray-600 tabular-nums"><span className="sr-only">Weight </span>{check.weight}%</dd>
          <dd className="col-span-2 mt-0.5 text-[13px] leading-relaxed text-gray-600">{check.what}</dd>
        </div>
      ))}
    </dl>
  );
}
