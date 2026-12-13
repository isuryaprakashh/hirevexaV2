import { useState } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api/endpoints';
import { errorMessage, formatDate } from '@/lib/format';
import { useResource } from '@/hooks/useResource';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/alert-dialog';
import { FadeIn, Page, PageHeader } from '@/components/shared/PageHeader';
import { Pagination } from '@/components/shared/Pagination';
import { JobStatusBadge } from '@/components/shared/StageBadge';
import { EmptyState, ErrorState } from '@/components/shared/states';
import { ListControls, ListSkeleton } from './ListControls';
import { useListParams } from './useListParams';

const PER_PAGE = 25;
const STATUS_OPTIONS = [['', 'All statuses'], ['open', 'Open'], ['closed', 'Closed'], ['draft', 'Draft']];

function JobRow({ job, onToggle }) {
  const live = job.status === 'open';
  return (
    <li className="grid gap-x-6 gap-y-2 py-4 sm:grid-cols-[minmax(0,1fr)_10rem_auto] sm:items-center">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="truncate text-sm font-medium text-gray-900">{job.title}</span>
          <JobStatusBadge status={job.status} />
        </p>
        <p className="truncate text-[13px] text-gray-600">{job.company} · posted by {job.owner.name} ({job.owner.email})</p>
      </div>
      <p className="text-[13px] text-gray-600">
        <span className="text-sm text-gray-700 tabular-nums">{job.applications_count} application{job.applications_count === 1 ? '' : 's'}</span>
        <span className="block">Posted {formatDate(job.created_at)}</span>
      </p>
      <div className="sm:justify-self-end">
        {job.status === 'draft' ? (
          <span className="text-[13px] text-gray-600">Not published</span>
        ) : (
          <Button
            variant={live ? 'ghost' : 'outline'}
            size="sm"
            onClick={() => onToggle(job)}
            className={live ? 'text-rose-700 hover:bg-rose-50 hover:text-rose-800' : undefined}
            aria-label={`${live ? 'Take down' : 'Restore'} ${job.title}`}
          >
            {live ? 'Take down' : 'Restore'}
          </Button>
        )}
      </div>
    </li>
  );
}

/** /admin/jobs: every posting on the platform, with take down and restore. */
export function AdminJobsPage() {
  const { q, filter: status, page, update } = useListParams('status');
  const params = { q, status, page, per_page: PER_PAGE };
  const { data, error, loading, reload, setData } = useResource(`admin-jobs:${JSON.stringify(params)}`, () => api.admin.jobs(params));
  const [pending, setPending] = useState(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const takingDown = pending?.status === 'open';

  const confirm = async () => {
    setBusy(true);
    try {
      const { job } = await api.admin.updateJob(pending.id, { status: takingDown ? 'closed' : 'open' });
      setData((current) => ({ ...current, jobs: current.jobs.map((item) => (item.id === job.id ? { ...item, ...job } : item)) }));
      toast.success(job.status === 'open' ? `${job.title} is open again` : `${job.title} was taken down`);
      setOpen(false);
    } catch (failure) {
      toast.error('The posting could not be changed', { description: errorMessage(failure) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page>
      <PageHeader title="Jobs" description="Every posting on Hirevexa. Taking one down closes it: it leaves the job board and stops taking applications." />
      <ListControls
        q={q}
        filter={status}
        onChange={({ filter, ...rest }) => update(filter !== undefined ? { status: filter } : rest)}
        searchLabel="Title, company or owner"
        filterLabel="Status"
        options={STATUS_OPTIONS}
      />
      {loading && <ListSkeleton label="Loading jobs" />}
      {error && <ErrorState title="Jobs could not be loaded" error={error} onRetry={reload} />}
      {data && (data.jobs.length ? (
        <FadeIn>
          <p className="mb-2 text-[13px] text-gray-600" aria-live="polite">{data.total.toLocaleString()} job{data.total === 1 ? '' : 's'}</p>
          <ul className="divide-y divide-gray-200/70 rounded-2xl border border-gray-200/70 bg-white px-4 sm:px-5">
            {data.jobs.map((job) => <JobRow key={job.id} job={job} onToggle={(item) => { setPending(item); setOpen(true); }} />)}
          </ul>
          <Pagination page={data.page} total={data.total} perPage={data.per_page} onPage={(next) => update({ page: next > 1 ? String(next) : '' })} />
        </FadeIn>
      ) : (
        <EmptyState title="No jobs match" body={q || status ? 'Try another search or status.' : 'No jobs have been posted yet.'} />
      ))}

      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={takingDown ? `Take down ${pending?.title}?` : `Restore ${pending?.title}?`}
        description={takingDown
          ? 'The posting closes: it disappears from the job board and its link stops taking applications. Existing applications are kept, and you can restore it later.'
          : 'The posting opens again on the job board and its link takes applications.'}
        confirmLabel={takingDown ? 'Take down' : 'Restore'}
        destructive={takingDown}
        busy={busy}
        onConfirm={confirm}
      />
    </Page>
  );
}
