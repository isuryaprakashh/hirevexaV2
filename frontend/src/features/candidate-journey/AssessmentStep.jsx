import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api/endpoints';
import { cn } from '@/lib/utils';
import { errorMessage } from '@/lib/format';
import { useResource } from '@/hooks/useResource';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/alert-dialog';
import { Textarea } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { FadeIn } from '@/components/shared/PageHeader';
import { ErrorState, InlineError } from '@/components/shared/states';

/**
 * Progress is kept in localStorage per candidate link, so a reload (or a
 * closed tab) neither restarts the clock nor loses answers.
 */
const storageKey = (token) => `hirevexa_assessment_${token}`;

function readProgress(token) {
  try {
    return JSON.parse(localStorage.getItem(storageKey(token))) || null;
  } catch {
    return null;
  }
}

const formatClock = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

function Timer({ secondsLeft }) {
  const low = secondsLeft <= 60;
  return (
    <p className={cn('font-display text-xl font-light tabular-nums', low ? 'text-rose-700' : 'text-gray-900')}>
      <span className="sr-only">Time left: </span>
      <span role="timer">{formatClock(secondsLeft)}</span>
      {low && <span className="ml-2 font-sans text-[13px] font-medium">Less than a minute left</span>}
    </p>
  );
}

function Question({ question, number, value, onChange, disabled }) {
  const labelId = `question-${question.id}`;
  return (
    <li className="py-7">
      <p id={labelId} className="text-[15px] leading-relaxed font-medium text-gray-900">
        <span className="text-gray-600 tabular-nums">{number}. </span>{question.prompt}
        <span className="ml-2 text-[13px] font-normal whitespace-nowrap text-gray-600">{question.points} point{question.points === 1 ? '' : 's'}</span>
      </p>
      {question.type === 'mcq' ? (
        <div role="radiogroup" aria-labelledby={labelId} className="mt-4 space-y-2">
          {question.options.map((option, index) => (
            <label
              key={index}
              className={cn(
                'flex cursor-pointer items-start gap-3 rounded-2xl border px-4 py-3.5 text-[15px] transition-colors has-focus-visible:ring-2 has-focus-visible:ring-emerald-600/30',
                value === index ? 'border-emerald-600 bg-emerald-50' : 'border-gray-200 bg-white hover:border-gray-300'
              )}
            >
              <input
                type="radio"
                name={labelId}
                checked={value === index}
                disabled={disabled}
                onChange={() => onChange(index)}
                className="mt-1 size-4 shrink-0 accent-emerald-600"
              />
              <span className="text-gray-800">{option}</span>
            </label>
          ))}
        </div>
      ) : (
        <Textarea
          aria-labelledby={labelId}
          value={value ?? ''}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          rows={5}
          placeholder="Write your answer here"
          className="mt-4"
        />
      )}
    </li>
  );
}

/**
 * The timed assessment: an intro, then every question on one page with a
 * sticky clock. Submits itself when the clock reaches zero.
 * @param {object} props
 * @param {string} props.token
 * @param {(journey: object) => void} props.onJourney Called with the Journey returned after submitting.
 */
export function AssessmentStep({ token, onJourney }) {
  const { data: paper, error, loading, reload } = useResource(`assessment:${token}`, () => api.public.assessment(token));
  const [progress, setProgress] = useState(() => readProgress(token));
  const [now, setNow] = useState(() => Date.now());
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const submitted = useRef(false);

  const started = Boolean(progress);
  const answers = progress?.answers ?? {};
  const secondsLeft = paper && started
    ? Math.max(0, Math.round((progress.startedAt + paper.time_limit_minutes * 60_000 - now) / 1000))
    : null;

  const save = (next) => {
    setProgress(next);
    localStorage.setItem(storageKey(token), JSON.stringify(next));
  };

  const submit = useCallback(async () => {
    if (submitted.current) return;
    submitted.current = true;
    setSubmitting(true);
    setSubmitError('');
    try {
      const stored = readProgress(token)?.answers ?? {};
      const journey = await api.public.submitAssessment(
        token,
        paper.questions.map((question) => ({ question_id: question.id, response: stored[question.id] ?? '' }))
      );
      localStorage.removeItem(storageKey(token));
      onJourney(journey);
    } catch (failure) {
      submitted.current = false;
      setSubmitting(false);
      setConfirming(false);
      setSubmitError(errorMessage(failure));
    }
  }, [token, paper, onJourney]);

  useEffect(() => {
    if (!started) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [started]);

  // Time is up: hand in whatever has been answered.
  useEffect(() => {
    if (secondsLeft === 0 && !submitError) submit();
  }, [secondsLeft, submitError, submit]);

  if (loading) {
    return (
      <div role="status" aria-label="Loading assessment" className="space-y-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-full max-w-lg" />
        <Skeleton className="h-11 w-40" />
      </div>
    );
  }
  if (error) return <ErrorState title="The assessment could not be loaded" error={error} onRetry={reload} />;

  if (!started) {
    return (
      <FadeIn>
        <h2 className="font-display text-3xl font-light tracking-[-0.04em]">Assessment</h2>
        <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-gray-600">
          {paper.questions.length} question{paper.questions.length === 1 ? '' : 's'} about the role, with a limit of {paper.time_limit_minutes} minutes. The clock starts when you press the button and keeps running if you close the page, so pick a quiet moment.
        </p>
        <ul className="mt-5 max-w-xl list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-gray-600 marker:text-gray-300">
          <li>Your answers are saved as you go.</li>
          <li>You can submit once. Unanswered questions score zero.</li>
          <li>When the time runs out, what you have is submitted automatically.</li>
        </ul>
        <Button size="lg" className="mt-8" onClick={() => { setNow(Date.now()); save({ startedAt: Date.now(), answers: {} }); }}>
          Start the assessment
        </Button>
      </FadeIn>
    );
  }

  const answeredCount = paper.questions.filter((question) => {
    const value = answers[question.id];
    return value !== undefined && value !== '';
  }).length;
  const unanswered = paper.questions.length - answeredCount;

  return (
    <div>
      <div className="sticky top-0 z-10 -mx-4 flex items-center justify-between gap-4 border-b border-gray-200/70 bg-background/95 px-4 py-3 backdrop-blur sm:mx-0 sm:px-0">
        <Timer secondsLeft={secondsLeft} />
        <p className="text-sm text-gray-600 tabular-nums">{answeredCount} of {paper.questions.length} answered</p>
      </div>

      <ol className="divide-y divide-gray-200/70">
        {paper.questions.map((question, index) => (
          <Question
            key={question.id}
            question={question}
            number={index + 1}
            value={answers[question.id]}
            disabled={submitting}
            onChange={(value) => save({ ...progress, answers: { ...answers, [question.id]: value } })}
          />
        ))}
      </ol>

      <div className="border-t border-gray-200/70 pt-6">
        <InlineError className="mb-4">{submitError}</InlineError>
        <Button size="lg" loading={submitting} onClick={() => (secondsLeft === 0 ? submit() : setConfirming(true))}>
          Submit assessment
        </Button>
      </div>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Submit your assessment?"
        description={unanswered
          ? `You have ${unanswered} unanswered question${unanswered === 1 ? '' : 's'}. You cannot change your answers after submitting.`
          : 'You have answered every question. You cannot change your answers after submitting.'}
        confirmLabel="Submit"
        cancelLabel="Keep working"
        busy={submitting}
        onConfirm={submit}
      />
    </div>
  );
}
