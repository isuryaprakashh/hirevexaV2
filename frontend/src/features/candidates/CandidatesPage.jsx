import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '@/lib/api/endpoints';
import { usePaths } from '@/lib/paths';
import { STAGES } from '@/lib/format';
import { useResource } from '@/hooks/useResource';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { FadeIn, Page, PageHeader } from '@/components/shared/PageHeader';
import { EmptyState, ErrorState } from '@/components/shared/states';
import { CandidateList, CandidateListSkeleton } from './CandidateList';
import { useMoveStage } from './useMoveStage';

/** The API lists applications per job, so "all candidates" is every job's list combined. */
async function fetchAllCandidates() {
  const { jobs } = await api.jobs.list();
  const lists = await Promise.all(jobs.map((job) => api.jobs.applications(job.id)));
  return { jobs, applications: lists.flatMap((list) => list.applications) };
}

const SORTS = {
  newest: { label: 'Newest first', compare: (a, b) => b.created_at.localeCompare(a.created_at) },
  score: { label: 'Highest score', compare: (a, b) => (b.scores.overall ?? -1) - (a.scores.overall ?? -1) },
};

/** Every candidate across jobs, with search, job and stage filters, and sorting. */
export function CandidatesPage() {
  const paths = usePaths();
  const { data, error, loading, reload, setData } = useResource('candidates', fetchAllCandidates, { pollMs: 8000 });
  const [search, setSearch] = useState('');
  const [jobId, setJobId] = useState('');
  const [stage, setStage] = useState('');
  const [sort, setSort] = useState('newest');

  const mutateList = useCallback(
    (update) => setData((current) => current && { ...current, applications: update(current.applications) }),
    [setData]
  );
  const moveStage = useMoveStage(mutateList, reload);

  const visible = useMemo(() => {
    if (!data) return [];
    const term = search.trim().toLowerCase();
    return data.applications
      .filter((item) => !term || `${item.name} ${item.email}`.toLowerCase().includes(term))
      .filter((item) => !jobId || item.job_id === jobId)
      .filter((item) => !stage || item.stage === stage)
      .sort(SORTS[sort].compare);
  }, [data, search, jobId, stage, sort]);

  const filtered = Boolean(search.trim() || jobId || stage);
  const clear = () => { setSearch(''); setJobId(''); setStage(''); };

  return (
    <Page>
      <PageHeader title="Candidates" description="Everyone who has applied, across all your jobs." />

      {loading && <CandidateListSkeleton rows={6} />}
      {error && <ErrorState title="Candidates could not be loaded" error={error} onRetry={reload} />}
      {data && !data.applications.length && (
        <EmptyState
          title="No candidates yet"
          body="They appear here once someone applies through a job link."
          action={<Button asChild><Link to={data.jobs.length ? paths.jobs : paths.newJob}>{data.jobs.length ? 'Go to jobs' : 'Post a job'}</Link></Button>}
        />
      )}
      {data && data.applications.length > 0 && (
        <FadeIn>
          <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_14rem_10rem_10rem]">
            <Input
              type="search"
              aria-label="Search by name or email"
              placeholder="Search by name or email"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <Select aria-label="Filter by job" value={jobId} onChange={(event) => setJobId(event.target.value)}>
              <option value="">All jobs</option>
              {data.jobs.map((job) => <option key={job.id} value={job.id}>{job.title}</option>)}
            </Select>
            <Select aria-label="Filter by stage" value={stage} onChange={(event) => setStage(event.target.value)}>
              <option value="">All stages</option>
              {STAGES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            </Select>
            <Select aria-label="Sort" value={sort} onChange={(event) => setSort(event.target.value)}>
              {Object.entries(SORTS).map(([id, option]) => <option key={id} value={id}>{option.label}</option>)}
            </Select>
          </div>
          <p className="mb-3 text-[13px] text-gray-600" aria-live="polite">
            {visible.length} of {data.applications.length} candidate{data.applications.length === 1 ? '' : 's'}
          </p>
          {visible.length ? (
            <CandidateList applications={visible} showJob onMoveStage={moveStage} />
          ) : (
            <EmptyState
              title="No candidates match these filters"
              action={filtered && <Button variant="outline" onClick={clear}>Clear filters</Button>}
            />
          )}
        </FadeIn>
      )}
    </Page>
  );
}
