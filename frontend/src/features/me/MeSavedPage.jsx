import { useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { api } from '@/lib/api/endpoints';
import { usePaths } from '@/lib/paths';
import { errorMessage } from '@/lib/format';
import { useResource } from '@/hooks/useResource';
import { Button } from '@/components/ui/button';
import { FadeIn, PageHeader } from '@/components/shared/PageHeader';
import { EmptyState, ErrorState } from '@/components/shared/states';
import { SavedJobList, SavedJobListSkeleton } from './SavedJobList';

/** Jobs the candidate saved from the board, Hirevexa and live listings alike. */
export function MeSavedPage() {
  const paths = usePaths();
  const { data, error, loading, reload, setData } = useResource('me-saved', api.me.savedJobs);
  const [removing, setRemoving] = useState(null);

  const remove = async (job) => {
    setRemoving(job.id);
    try {
      await api.me.unsaveJob(job.id);
      setData((current) => ({ saved: current.saved.filter((item) => item.id !== job.id) }));
      toast.success('Removed from saved jobs');
    } catch (failure) {
      toast.error('Could not remove this job', { description: errorMessage(failure) });
    } finally {
      setRemoving(null);
    }
  };

  return (
    <>
      <PageHeader title="Saved jobs" description="Come back to these when you are ready to apply." />
      {loading && <SavedJobListSkeleton rows={4} />}
      {error && <ErrorState title="Your saved jobs could not be loaded" error={error} onRetry={reload} />}
      {data && (data.saved.length ? (
        <FadeIn><SavedJobList saved={data.saved} onRemove={remove} removing={removing} /></FadeIn>
      ) : (
        <EmptyState
          title="Nothing saved yet"
          body="Use Save on any job on the board, from Hirevexa or from around the web."
          action={<Button asChild variant="outline"><Link to={paths.board}>Browse jobs</Link></Button>}
        />
      ))}
    </>
  );
}
