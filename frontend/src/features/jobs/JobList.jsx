import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { usePaths } from '@/lib/paths';
import { STAGES, timeAgo } from '@/lib/format';
import { JobStatusBadge } from '@/components/shared/StageBadge';
import { Skeleton } from '@/components/ui/skeleton';

/** Per-stage candidate counts as a row of number-over-label cells. */
export function StageCounts({ stats, className }) {
  return (
    <dl className={cn('grid grid-cols-6 gap-0.5 text-center sm:gap-2', className)}>
      {STAGES.map((stage) => (
        <div key={stage.id} className="flex min-w-0 flex-col-reverse">
          <dt className="truncate text-[10px] text-gray-600 sm:text-[11px]">{stage.label}</dt>
          <dd className={cn('font-display text-lg font-light tabular-nums', stats[stage.id] ? 'text-gray-900' : 'text-gray-500')}>
            {stats[stage.id]}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Jobs as rows: title, status, where and when, and the pipeline counts. */
export function JobList({ jobs }) {
  const paths = usePaths();
  return (
    <ul className="divide-y divide-gray-200/70 rounded-2xl border border-gray-200/70 bg-white">
      {jobs.map((job) => (
        <li key={job.id} className="relative grid gap-4 px-4 py-5 transition-colors first:rounded-t-2xl last:rounded-b-2xl hover:bg-gray-50/70 sm:px-5 md:grid-cols-[minmax(0,1fr)_27rem] md:items-center md:gap-8">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <Link
                to={paths.job(job.id)}
                className="font-display text-base font-medium tracking-[-0.015em] text-gray-900 outline-none after:absolute after:inset-0 focus-visible:after:rounded-2xl focus-visible:after:outline-2 focus-visible:after:outline-offset-[-2px] focus-visible:after:outline-emerald-600"
              >
                {job.title}
              </Link>
              <JobStatusBadge status={job.status} />
            </div>
            <p className="mt-1 truncate text-[13px] text-gray-600">
              {[job.location, job.employment_type, `Posted ${timeAgo(job.created_at)}`].filter(Boolean).join(' · ')}
            </p>
          </div>
          <StageCounts stats={job.stats} />
        </li>
      ))}
    </ul>
  );
}

export function JobListSkeleton({ rows = 3 }) {
  return (
    <div role="status" aria-label="Loading jobs" className="divide-y divide-gray-200/70 rounded-2xl border border-gray-200/70 bg-white">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-center justify-between gap-6 px-4 py-5 sm:px-5">
          <div className="space-y-2">
            <Skeleton className="h-5 w-52" />
            <Skeleton className="h-3 w-64 max-w-full" />
          </div>
          <Skeleton className="hidden h-8 w-80 md:block" />
        </div>
      ))}
    </div>
  );
}
