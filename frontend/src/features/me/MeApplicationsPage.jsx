import { Link } from 'react-router-dom';
import { api } from '@/lib/api/endpoints';
import { usePaths } from '@/lib/paths';
import { useResource } from '@/hooks/useResource';
import { Button } from '@/components/ui/button';
import { FadeIn, PageHeader } from '@/components/shared/PageHeader';
import { EmptyState, ErrorState } from '@/components/shared/states';
import { ApplicationList, ApplicationListSkeleton } from './MyApplications';

/** Every application linked to the account, newest first, with what is left to do. */
export function MeApplicationsPage() {
  const paths = usePaths();
  const { data, error, loading, reload } = useResource('me-applications', api.me.applications);
  return (
    <>
      <PageHeader
        title="Applications"
        description="Applications you made with this account's email appear here, including ones sent before you signed up."
      />
      {loading && <ApplicationListSkeleton rows={4} />}
      {error && <ErrorState title="Your applications could not be loaded" error={error} onRetry={reload} />}
      {data && (data.applications.length ? (
        <FadeIn>
          <ApplicationList applications={data.applications} />
          <p className="mt-4 text-[13px] text-gray-600">The hiring team contacts you by email about next steps. Scores and notes stay with the team.</p>
        </FadeIn>
      ) : (
        <EmptyState
          title="No applications yet"
          body="Apply to any job posted on Hirevexa. Each application keeps its own private link, and it appears here too."
          action={<Button asChild variant="outline"><Link to={paths.board}>Browse jobs</Link></Button>}
        />
      ))}
    </>
  );
}
