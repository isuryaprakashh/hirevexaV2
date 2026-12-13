import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '@/lib/api/endpoints';
import { usePaths } from '@/lib/paths';
import { formatDate } from '@/lib/format';
import { useResource } from '@/hooks/useResource';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { FadeIn } from '@/components/shared/PageHeader';
import { PlainText } from '@/components/shared/RichText';
import { SaveJobButton } from '@/components/shared/SavedJobs';
import { ErrorState } from '@/components/shared/states';
import { publicLink } from '@/features/candidate-journey/PublicLayout';
import { FitCheckDialog } from './FitCheck';

export function JobPageSkeleton() {
  return (
    <div role="status" aria-label="Loading job" className="max-w-3xl">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="mt-5 h-10 w-96 max-w-full" />
      <Skeleton className="mt-4 h-4 w-72 max-w-full" />
      <div className="mt-10 space-y-3">
        {[0, 1, 2, 3, 4, 5].map((row) => <Skeleton key={row} className="h-4" style={{ width: `${95 - row * 7}%` }} />)}
      </div>
    </div>
  );
}

/**
 * A live listing from an external job board. Hirevexa never takes applications
 * for these: "Apply" opens the original posting, and the source is credited.
 */
export function LiveJobPage() {
  const { id } = useParams();
  const paths = usePaths();
  const { data, error, loading, reload } = useResource(`live-job:${id}`, () => api.public.liveJob(id));
  const [fitOpen, setFitOpen] = useState(false);
  const job = data?.job;
  useDocumentTitle(job ? `${job.title} at ${job.company}` : 'Job');

  const back = <Link to={paths.board} className={`${publicLink} text-sm`}><span aria-hidden="true">← </span>All jobs</Link>;

  if (loading) return <JobPageSkeleton />;
  if (error) {
    return (
      <div className="max-w-xl space-y-6">
        {back}
        <ErrorState
          title={error.status === 404 ? 'This listing is no longer available' : 'The listing could not be loaded'}
          error={error.status === 404 ? { message: 'It may have been filled or taken down by the original job board.' } : error}
          onRetry={error.status === 404 ? undefined : reload}
        />
      </div>
    );
  }

  const meta = [job.location || (job.remote ? 'Remote' : ''), job.employment_type, job.salary].filter(Boolean);
  return (
    <FadeIn className="max-w-3xl">
      {back}
      <h1 className="mt-5 font-display text-4xl font-light tracking-[-0.04em] sm:text-5xl sm:leading-[1.05]">{job.title}</h1>
      <p className="mt-2 text-[15px] text-gray-600">{[job.company, ...meta].filter(Boolean).join(' · ')}</p>
      <p className="mt-2 text-sm text-gray-600">
        Listed on <a href={job.source.url} target="_blank" rel="noopener noreferrer" className={publicLink}>{job.source.name}</a>
        {job.published_at && ` · published ${formatDate(job.published_at)}`}
      </p>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <Button asChild size="lg">
          <a href={job.url} target="_blank" rel="noopener noreferrer">
            Apply on {job.source.name}<span aria-hidden="true">↗</span><span className="sr-only">(opens in a new tab)</span>
          </a>
        </Button>
        <Button size="lg" variant="outline" onClick={() => setFitOpen(true)}>Check my fit</Button>
        <SaveJobButton
          size="lg"
          job={{ kind: 'live', ref: job.id, title: job.title, company: job.company, location: job.location, url: job.url }}
        />
      </div>
      <p className="mt-3 text-[13px] text-gray-600">Applications for this role are handled by the original posting, not by Hirevexa.</p>

      {job.tags?.length > 0 && (
        <ul aria-label="Tags" className="mt-8 flex flex-wrap gap-1.5">
          {job.tags.map((tag) => <li key={tag} className="rounded-full border border-gray-200 bg-white px-2.5 py-1 text-[13px] font-medium text-gray-600">{tag}</li>)}
        </ul>
      )}
      <PlainText text={job.description || job.excerpt} className="mt-8 border-t border-gray-200/70 pt-8" />

      <FitCheckDialog open={fitOpen} onOpenChange={setFitOpen} target={{ live_job_id: job.id }} jobTitle={job.title} />
    </FadeIn>
  );
}
