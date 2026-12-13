import { Link } from 'react-router-dom';
import { usePaths } from '@/lib/paths';
import { formatDate } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

const titleLink = 'font-display text-base font-medium tracking-[-0.015em] text-gray-900 outline-none hover:text-emerald-700 focus-visible:rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600';

/**
 * Saved jobs as hairline rows. Hirevexa jobs open their page here; live
 * listings open their detail page, which links to the original posting.
 * `onRemove` adds a Remove button per row.
 */
export function SavedJobList({ saved, onRemove, removing }) {
  const paths = usePaths();
  return (
    <ul className="divide-y divide-gray-200/70 rounded-2xl border border-gray-200/70 bg-white px-4 sm:px-5">
      {saved.map((job) => (
        <li key={job.id} className="flex items-start justify-between gap-4 py-4">
          <div className="min-w-0">
            <Link to={job.kind === 'live' ? paths.liveJob(job.ref) : paths.publicJob(job.ref)} className={titleLink}>{job.title}</Link>
            <p className="mt-1 text-sm text-gray-600">{[job.company, job.location].filter(Boolean).join(' · ')}</p>
            <p className="mt-1 text-[13px] text-gray-600">
              {job.kind === 'live' ? 'Live listing, apply on the original posting' : 'On Hirevexa, apply here'} · saved {formatDate(job.saved_at)}
            </p>
          </div>
          {onRemove && (
            <Button variant="ghost" size="sm" loading={removing === job.id} onClick={() => onRemove(job)} aria-label={`Remove ${job.title} from saved jobs`}>
              Remove
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}

export function SavedJobListSkeleton({ rows = 3 }) {
  return (
    <div role="status" aria-label="Loading saved jobs" className="divide-y divide-gray-200/70 rounded-2xl border border-gray-200/70 bg-white px-4 sm:px-5">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="space-y-2 py-4">
          <Skeleton className="h-5 w-56 max-w-full" />
          <Skeleton className="h-3.5 w-40" />
        </div>
      ))}
    </div>
  );
}
