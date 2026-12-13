import { useCallback, useState } from 'react';
import { useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { api } from '@/lib/api/endpoints';
import { absoluteUrl, usePaths } from '@/lib/paths';
import { errorMessage, formatDate } from '@/lib/format';
import { useResource } from '@/hooks/useResource';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/field';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Page, PageHeader } from '@/components/shared/PageHeader';
import { ShareLink } from '@/components/shared/CopyLinkButton';
import { JobStatusBadge } from '@/components/shared/StageBadge';
import { ErrorState } from '@/components/shared/states';
import { CandidateListSkeleton } from '@/features/candidates/CandidateList';
import { AddCandidateDialog } from './AddCandidateDialog';
import { JobSetup } from './JobSetup';
import { Pipeline } from './Pipeline';

function StatusControl({ job, onChange, busy }) {
  if (job.status === 'draft') {
    return <Button variant="outline" loading={busy} onClick={() => onChange('open')}>Publish</Button>;
  }
  return (
    <Switch
      checked={job.status === 'open'}
      onCheckedChange={(open) => onChange(open ? 'open' : 'closed')}
      label="Accepting applications"
      disabled={busy}
      className="mr-2"
    />
  );
}

/** One job: status, share link, the candidate pipeline and the job's setup. */
export function JobDetailPage() {
  const { id } = useParams();
  const paths = usePaths();
  const { data, error, loading, reload, setData } = useResource(`job:${id}`, () => api.jobs.get(id), { pollMs: 8000 });
  const [statusBusy, setStatusBusy] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [pipelineVersion, setPipelineVersion] = useState(0);
  const job = data?.job;
  const back = { to: paths.jobs, label: 'Jobs' };

  const setJob = useCallback((next) => setData({ job: next }), [setData]);

  const changeStatus = async (status) => {
    setStatusBusy(true);
    try {
      const { job: saved } = await api.jobs.update(id, { status });
      setJob(saved);
      toast.success(status === 'open' ? 'The job is open for applications' : 'The job is closed to new applications');
    } catch (failure) {
      toast.error(errorMessage(failure));
    } finally {
      setStatusBusy(false);
    }
  };

  if (loading) {
    return (
      <Page>
        <div role="status" aria-label="Loading job">
          <Skeleton className="mb-3 h-4 w-16" />
          <Skeleton className="h-9 w-72 max-w-full" />
          <Skeleton className="mt-3 mb-10 h-4 w-56" />
        </div>
        <CandidateListSkeleton />
      </Page>
    );
  }
  if (error) {
    return (
      <Page>
        <PageHeader title="Job" back={back} />
        <ErrorState
          title={error.status === 404 ? 'This job does not exist' : 'The job could not be loaded'}
          error={error.status === 404 ? { message: 'It may have been deleted.' } : error}
          onRetry={error.status === 404 ? undefined : reload}
        />
      </Page>
    );
  }

  return (
    <Page>
      <PageHeader
        title={job.title}
        back={back}
        description={[job.location, job.employment_type, `Posted ${formatDate(job.created_at)}`].filter(Boolean).join(' · ')}
        actions={(
          <>
            <StatusControl job={job} onChange={changeStatus} busy={statusBusy} />
            <Button onClick={() => setAddOpen(true)}>Add candidate</Button>
          </>
        )}
      >
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <JobStatusBadge status={job.status} />
          {job.status === 'open' ? (
            <ShareLink url={absoluteUrl(paths.publicJob(job.slug))} label="Job link" className="w-full max-w-md" />
          ) : (
            <p className="text-sm text-gray-600">
              {job.status === 'draft' ? 'Not published yet: candidates cannot see this job.' : 'Closed: the job link no longer accepts applications.'}
            </p>
          )}
        </div>
      </PageHeader>

      <Tabs defaultValue="pipeline">
        <TabsList aria-label="Job sections">
          <TabsTrigger value="pipeline">Pipeline <span className="ml-1 text-gray-600 tabular-nums">{job.stats.total}</span></TabsTrigger>
          <TabsTrigger value="setup">Job setup</TabsTrigger>
        </TabsList>
        <TabsContent value="pipeline">
          <Pipeline jobId={id} refreshKey={pipelineVersion} onAddCandidate={() => setAddOpen(true)} onChanged={reload} />
        </TabsContent>
        {/* Kept mounted so unsaved edits survive a look at the pipeline. */}
        <TabsContent value="setup" forceMount className="data-[state=inactive]:hidden">
          <JobSetup job={job} onSaved={setJob} />
        </TabsContent>
      </Tabs>

      <AddCandidateDialog
        jobId={id}
        open={addOpen}
        onOpenChange={setAddOpen}
        onAdded={() => { setPipelineVersion((version) => version + 1); reload(); }}
      />
    </Page>
  );
}
