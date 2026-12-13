import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api/endpoints';
import { cn } from '@/lib/utils';
import { STAGES, stageLabel } from '@/lib/format';
import { useResource } from '@/hooks/useResource';
import { Button } from '@/components/ui/button';
import { FadeIn } from '@/components/shared/PageHeader';
import { EmptyState, ErrorState } from '@/components/shared/states';
import { CandidateList, CandidateListSkeleton } from '@/features/candidates/CandidateList';
import { useMoveStage } from '@/features/candidates/useMoveStage';

/** Refresh quickly while a resume is being analysed, slowly otherwise (candidates act in their own tab). */
const pollInterval = (data) => (data?.applications.some((item) => item.analysis_status === 'pending') ? 1500 : 6000);

function StageFilter({ value, onChange, applications }) {
  const count = (stage) => applications.filter((item) => item.stage === stage).length;
  const options = [
    { id: 'all', label: 'All', count: applications.length },
    ...STAGES.map((stage) => ({ ...stage, count: count(stage.id) })),
  ];
  return (
    <div role="group" aria-label="Filter by stage" className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-pressed={value === option.id}
          onClick={() => onChange(option.id)}
          className={cn(
            'flex h-9 shrink-0 items-center gap-2 rounded-full border px-3.5 text-sm font-medium outline-none transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600',
            value === option.id
              ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
              : 'border-gray-200 bg-white text-gray-600 shadow-[0_1px_2px_rgba(0,0,0,0.04)] hover:border-gray-300 hover:text-gray-900'
          )}
        >
          {option.label}
          <span className={cn('text-xs tabular-nums', value === option.id ? 'text-emerald-700' : 'text-gray-600')}>{option.count}</span>
        </button>
      ))}
    </div>
  );
}

/**
 * A job's candidates behind a stage filter. A filter over rows was chosen
 * instead of a six-column board: it stays readable at 375px and keeps every
 * score visible without horizontal scrolling.
 *
 * @param {object} props
 * @param {string} props.jobId
 * @param {number} props.refreshKey Bump to refetch (after a candidate is added).
 * @param {() => void} props.onAddCandidate
 * @param {() => void} props.onChanged Called after a stage move so the job's counts can refresh.
 */
export function Pipeline({ jobId, refreshKey, onAddCandidate, onChanged }) {
  const [stage, setStage] = useState('all');
  const { data, error, loading, reload, setData } = useResource(
    `pipeline:${jobId}`,
    () => api.jobs.applications(jobId),
    { pollMs: pollInterval }
  );

  // Refetch (without a skeleton) when the parent says the list changed.
  const seenRefreshKey = useRef(refreshKey);
  useEffect(() => {
    if (seenRefreshKey.current === refreshKey) return;
    seenRefreshKey.current = refreshKey;
    reload();
  }, [refreshKey, reload]);

  const mutateList = useCallback(
    (update) => setData((current) => current && { ...current, applications: update(current.applications) }),
    [setData]
  );
  const refresh = useCallback(() => { reload(); onChanged(); }, [reload, onChanged]);
  const moveStage = useMoveStage(mutateList, refresh);

  if (loading) return <CandidateListSkeleton />;
  if (error) return <ErrorState title="The pipeline could not be loaded" error={error} onRetry={reload} />;

  const applications = data.applications;
  const visible = stage === 'all' ? applications : applications.filter((item) => item.stage === stage);

  if (!applications.length) {
    return (
      <EmptyState
        title="No candidates yet"
        body="Share the job link, or add a resume you already have."
        action={<Button onClick={onAddCandidate}>Add candidate</Button>}
      />
    );
  }

  return (
    <FadeIn className="space-y-5">
      <StageFilter value={stage} onChange={setStage} applications={applications} />
      {visible.length ? (
        <CandidateList applications={visible} onMoveStage={moveStage} />
      ) : (
        <EmptyState
          title={`Nobody is in ${stageLabel(stage)}`}
          action={<Button variant="outline" onClick={() => setStage('all')}>Show all candidates</Button>}
        />
      )}
    </FadeIn>
  );
}
