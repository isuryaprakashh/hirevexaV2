import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { usePaths } from '@/lib/paths';
import { formatDate } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

const STATUS = {
  in_progress: { label: 'In progress', className: 'bg-gray-100 text-gray-700' },
  under_review: { label: 'Under review', className: 'bg-gray-900 text-white' },
  shortlisted: { label: 'Shortlisted', className: 'bg-emerald-50 text-emerald-800' },
  hired: { label: 'Hired', className: 'bg-emerald-600 text-white' },
  not_selected: { label: 'Not selected', className: 'bg-gray-100 text-gray-600' },
};

const STEP_TEXT = { done: 'Done', skipped: 'Not needed', todo: 'To do', active: 'In progress', locked: 'Not yet' };
const STEPS = [
  { key: 'application', label: 'Application' },
  { key: 'assessment', label: 'Assessment' },
  { key: 'interview', label: 'Interview' },
];

const finished = (state) => state === 'done' || state === 'skipped';

/** True when the candidate has something to do on their application link. */
const hasNextStep = (application) =>
  application.status === 'in_progress' && Object.values(application.steps).some((state) => state === 'todo' || state === 'active');

function StatusPill({ status }) {
  const style = STATUS[status] ?? STATUS.in_progress;
  return (
    <span className={cn('inline-flex h-6 items-center rounded-full px-2.5 text-xs font-medium whitespace-nowrap', style.className)}>
      {style.label}
    </span>
  );
}

/** Three segments, one per step, each labelled in words. */
function StepProgress({ steps }) {
  return (
    <ol aria-label="Steps" className="grid grid-cols-3 gap-2">
      {STEPS.map((step) => {
        const state = steps[step.key];
        return (
          <li key={step.key} className="min-w-0">
            <div
              aria-hidden="true"
              className={cn('h-1 rounded-full', finished(state) ? 'bg-emerald-600' : state === 'active' || state === 'todo' ? 'bg-emerald-600/35' : 'bg-gray-200')}
            />
            <p className="mt-1.5 truncate text-xs text-gray-700">{step.label}</p>
            <p className="truncate text-xs text-gray-600">{STEP_TEXT[state] ?? state}</p>
          </li>
        );
      })}
    </ol>
  );
}

function ApplicationRow({ application }) {
  const paths = usePaths();
  const next = hasNextStep(application);
  return (
    <li className="grid gap-x-8 gap-y-4 py-5 md:grid-cols-[minmax(0,1fr)_15rem_auto] md:items-center">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <p className="font-display text-base font-medium tracking-[-0.015em] text-gray-900">{application.job.title}</p>
          <StatusPill status={application.status} />
        </div>
        <p className="mt-1 text-sm text-gray-600">
          {application.job.company}<span className="text-gray-600"> · </span>Applied {formatDate(application.applied_at)}
        </p>
      </div>
      <StepProgress steps={application.steps} />
      <div className="md:justify-self-end">
        {next ? (
          <Button asChild size="sm">
            <Link to={paths.apply(application.token)} aria-label={`Continue your application for ${application.job.title}`}>Continue</Link>
          </Button>
        ) : (
          <Link
            to={paths.apply(application.token)}
            className="rounded text-sm font-medium text-gray-600 outline-none hover:text-gray-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
            aria-label={`View your application for ${application.job.title}`}
          >
            View
          </Link>
        )}
      </div>
    </li>
  );
}

/** The candidate's applications as hairline rows: status in words, step progress, and the next action. */
export function ApplicationList({ applications }) {
  return (
    <ul className="divide-y divide-gray-200/70 rounded-2xl border border-gray-200/70 bg-white px-4 sm:px-5">
      {applications.map((application) => <ApplicationRow key={application.token} application={application} />)}
    </ul>
  );
}

export function ApplicationListSkeleton({ rows = 3 }) {
  return (
    <div role="status" aria-label="Loading applications" className="divide-y divide-gray-200/70 rounded-2xl border border-gray-200/70 bg-white px-4 sm:px-5">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="grid gap-4 py-5 md:grid-cols-[minmax(0,1fr)_15rem_auto] md:items-center">
          <div className="space-y-2">
            <Skeleton className="h-5 w-56 max-w-full" />
            <Skeleton className="h-3.5 w-40" />
          </div>
          <Skeleton className="h-1 w-full" />
          <Skeleton className="h-8 w-20" />
        </div>
      ))}
    </div>
  );
}
