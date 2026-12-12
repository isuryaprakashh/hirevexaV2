import { Link } from 'react-router-dom';
import { api } from '@/lib/api/endpoints';
import { usePaths } from '@/lib/paths';
import { useResource } from '@/hooks/useResource';
import { Button } from '@/components/ui/button';
import { FadeIn, Page, PageHeader } from '@/components/shared/PageHeader';
import { EmptyState, ErrorState } from '@/components/shared/states';
import { JobList, JobListSkeleton } from './JobList';

export function JobsPage() {
  const paths = usePaths();
  const { data, error, loading, reload } = useResource('jobs', api.jobs.list, { pollMs: 10_000 });
  const postJob = <Button asChild><Link to={paths.newJob}>Post a job</Link></Button>;

  return (
    <Page>
      <PageHeader title="Jobs" description="Every role you are hiring for, with its pipeline at a glance." actions={postJob} />
      {loading && <JobListSkeleton />}
      {error && <ErrorState title="Jobs could not be loaded" error={error} onRetry={reload} />}
      {data && (data.jobs.length ? (
        <FadeIn><JobList jobs={data.jobs} /></FadeIn>
      ) : (
        <EmptyState title="No jobs yet" body="Paste a job description and Hirevexa drafts the requirements and assessment for you." action={postJob} />
      ))}
    </Page>
  );
}
