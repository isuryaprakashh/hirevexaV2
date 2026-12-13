import { useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Check } from 'lucide-react';
import { api } from '@/lib/api/endpoints';
import { usePaths } from '@/lib/paths';
import { cn } from '@/lib/utils';
import { useResource } from '@/hooks/useResource';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { Skeleton } from '@/components/ui/skeleton';
import { FadeIn } from '@/components/shared/PageHeader';
import { ErrorState } from '@/components/shared/states';
import { AssessmentStep } from './AssessmentStep';
import { InterviewIntro, InterviewStep } from './InterviewStep';
import { publicLink } from './PublicLayout';

/**
 * Which screen the candidate is on, derived only from the server's Journey.
 * @returns {'assessment'|'interview-intro'|'interview'|'done'}
 */
function currentScreen(steps) {
  if (steps.assessment === 'todo') return 'assessment';
  if (steps.interview === 'todo' || steps.interview === 'locked') return 'interview-intro';
  if (steps.interview === 'active') return 'interview';
  return 'done';
}

function Stepper({ steps }) {
  const screen = currentScreen(steps);
  const items = [
    { label: 'Application received', short: 'Applied', state: 'done' },
    {
      label: 'Assessment',
      note: steps.assessment === 'skipped' ? 'Not needed for this job' : null,
      state: steps.assessment === 'todo' ? 'current' : 'done',
    },
    { label: 'Interview', state: steps.interview === 'done' ? 'done' : screen === 'assessment' ? 'upcoming' : 'current' },
    { label: 'Done', state: screen === 'done' ? 'done' : 'upcoming' },
  ];
  return (
    <ol aria-label="Your progress" className="grid grid-cols-4 gap-2 sm:gap-4">
      {items.map((item, index) => (
        <li key={item.label} aria-current={item.state === 'current' ? 'step' : undefined} className="min-w-0">
          <div className={cn('h-1 rounded-full', item.state === 'upcoming' ? 'bg-gray-200' : 'bg-emerald-600', item.state === 'current' && 'opacity-50')} />
          <p className={cn('mt-2.5 flex items-center gap-1.5 text-xs leading-tight sm:text-sm', item.state === 'upcoming' ? 'text-gray-600' : 'font-medium text-gray-900')}>
            {item.state === 'done'
              ? <Check aria-hidden="true" className="size-4 shrink-0 text-emerald-600 max-sm:hidden" />
              : <span aria-hidden="true" className="tabular-nums max-sm:hidden">{index + 1}.</span>}
            {/* Narrow screens get the short label; the full one stays available to screen readers. */}
            <span aria-hidden="true" className="sm:hidden">{item.short ?? item.label}</span>
            <span className="max-sm:sr-only">{item.label}</span>
            <span className="sr-only">{item.state === 'done' ? '(completed)' : item.state === 'current' ? '(current step)' : '(not started)'}</span>
          </p>
          {item.note && <p className="mt-0.5 text-xs text-gray-600">{item.note}</p>}
        </li>
      ))}
    </ol>
  );
}

function Done({ journey }) {
  const paths = usePaths();
  return (
    <FadeIn className="max-w-xl">
      <h2 className="font-display text-3xl font-light tracking-[-0.04em]">Thank you, {journey.candidate_name.split(' ')[0]}. You are all done.</h2>
      <p className="mt-3 text-[15px] leading-relaxed text-gray-600">
        Your application, assessment and interview for {journey.job.title} have been sent to the hiring team at {journey.job.company}. They will contact you by email about next steps. There is nothing more you need to do here.
      </p>
      <p className="mt-6"><Link to={paths.board} className={publicLink}>Browse other open jobs</Link></p>
    </FadeIn>
  );
}

/**
 * The candidate's private page (/apply/:token). Everything shown comes from
 * the Journey object, so reloading returns to exactly the same place.
 */
export function JourneyPage() {
  const { token } = useParams();
  const { data: journey, error, loading, reload, setData } = useResource(`journey:${token}`, () => api.public.journey(token));
  useDocumentTitle(journey ? `Your application: ${journey.job.title}` : 'Your application');
  const onJourney = useCallback((next) => {
    setData(next);
    window.scrollTo({ top: 0 });
  }, [setData]);

  if (loading) {
    return (
      <div role="status" aria-label="Loading your application" className="mx-auto max-w-3xl">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="mt-3 h-9 w-80 max-w-full" />
        <Skeleton className="mt-8 h-1 w-full" />
        <Skeleton className="mt-12 h-40 w-full" />
      </div>
    );
  }
  if (error) {
    const invalid = error.status === 404;
    return (
      <ErrorState
        className="mx-auto max-w-xl"
        title={invalid ? 'This link is not valid' : 'Your application could not be loaded'}
        error={invalid ? { message: 'Check that you copied the whole link from your confirmation, or ask the hiring team to send it again.' } : error}
        onRetry={invalid ? undefined : reload}
      />
    );
  }

  const screen = currentScreen(journey.steps);
  return (
    <div className="mx-auto max-w-3xl">
      <p className="text-sm text-gray-600">{journey.job.company}</p>
      <h1 className="mt-1 font-display text-3xl font-light tracking-[-0.04em] sm:text-4xl">{journey.job.title}</h1>
      <p className="mt-2 text-[15px] text-gray-600">
        {screen === 'done'
          ? `Application from ${journey.candidate_name}`
          : `Hello ${journey.candidate_name.split(' ')[0]}, we have your application. Here is what is left.`}
      </p>

      <div className="mt-8"><Stepper steps={journey.steps} /></div>

      <div className="mt-10 border-t border-gray-200/70 pt-10">
        {screen === 'assessment' && <AssessmentStep token={token} onJourney={onJourney} />}
        {screen === 'interview-intro' && (
          <InterviewIntro token={token} questionCount={journey.interview?.question_count} onJourney={onJourney} />
        )}
        {screen === 'interview' && <InterviewStep token={token} interview={journey.interview} onJourney={onJourney} />}
        {screen === 'done' && <Done journey={journey} />}
      </div>
    </div>
  );
}
