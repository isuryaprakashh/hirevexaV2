import { Link } from 'react-router-dom';
import { api } from '@/lib/api/endpoints';
import { usePaths } from '@/lib/paths';
import { useResource } from '@/hooks/useResource';
import { useAuth } from '@/app/auth-context';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { FadeIn, Page, PageHeader, SectionLabel } from '@/components/shared/PageHeader';
import { EmptyState, ErrorState } from '@/components/shared/states';
import { JobList, JobListSkeleton } from '@/features/jobs/JobList';
import { CandidateList, CandidateListSkeleton } from '@/features/candidates/CandidateList';

const TILES = [
  { key: 'open_jobs', label: 'Open jobs' },
  { key: 'candidates', label: 'Candidates' },
  { key: 'awaiting_review', label: 'Awaiting review' },
  { key: 'shortlisted', label: 'Shortlisted' },
];

function StatTiles({ stats }) {
  return (
    <dl className="grid grid-cols-2 overflow-hidden rounded-[1.5rem] border border-gray-200/70 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03),0_12px_32px_-20px_rgba(0,0,0,0.12)] lg:grid-cols-4">
      {TILES.map((tile, index) => (
        <div
          key={tile.key}
          className={
            'flex flex-col-reverse gap-1.5 border-gray-200/70 p-5 sm:p-6 '
            + (index % 2 ? 'border-l ' : '') + (index > 1 ? 'max-lg:border-t ' : '') + (index === 2 ? 'lg:border-l' : '')
          }
        >
          <dt className="text-sm text-gray-600">{tile.label}</dt>
          <dd className="font-display text-4xl font-light tracking-[-0.04em] text-gray-900 tabular-nums sm:text-5xl">
            {stats ? stats[tile.key] : <Skeleton className="h-10 w-12 sm:h-12" />}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function SectionHeading({ title, to, linkLabel }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-4">
      <SectionLabel>{title}</SectionLabel>
      <Link to={to} className="rounded text-sm font-medium text-emerald-700 outline-none hover:text-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600">
        {linkLabel}
      </Link>
    </div>
  );
}

export function OverviewPage() {
  const paths = usePaths();
  const { user } = useAuth();
  const { data, error, loading, reload } = useResource('overview', api.overview, { pollMs: 8000 });
  const postJob = <Button asChild><Link to={paths.newJob}>Post a job</Link></Button>;
  const openJobs = data?.jobs.filter((job) => job.status === 'open') ?? [];
  const firstName = user?.name?.split(' ')[0];

  return (
    <Page>
      <PageHeader
        title="Overview"
        description={firstName ? `Welcome back, ${firstName}. Here is where hiring stands.` : 'Here is where hiring stands.'}
        actions={postJob}
      />

      {error ? (
        <ErrorState title="The overview could not be loaded" error={error} onRetry={reload} />
      ) : (
        <div className="space-y-12">
          <StatTiles stats={data?.stats} />

          <section aria-label="Open jobs">
            <SectionHeading title="Open jobs" to={paths.jobs} linkLabel="All jobs" />
            {loading && <JobListSkeleton rows={2} />}
            {data && (openJobs.length ? (
              <FadeIn><JobList jobs={openJobs} /></FadeIn>
            ) : (
              <EmptyState title="No open jobs" body="Post a job to get one link you can share with candidates." action={postJob} />
            ))}
          </section>

          <section aria-label="Recent applications">
            <SectionHeading title="Recent applications" to={paths.candidates} linkLabel="All candidates" />
            {loading && <CandidateListSkeleton rows={4} />}
            {data && (data.recent_applications.length ? (
              <FadeIn delay={0.05}><CandidateList applications={data.recent_applications} showJob /></FadeIn>
            ) : (
              <EmptyState title="No applications yet" body="Candidates appear here as soon as they apply through your job link." />
            ))}
          </section>
        </div>
      )}
    </Page>
  );
}
