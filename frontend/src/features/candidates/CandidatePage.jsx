import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { api } from '@/lib/api/endpoints';
import { usePaths } from '@/lib/paths';
import { errorMessage, STAGES, stageLabel, timeAgo } from '@/lib/format';
import { useResource } from '@/hooks/useResource';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/alert-dialog';
import { Select } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { FadeIn, Page, PageHeader } from '@/components/shared/PageHeader';
import { ScoreBar, ScoreRing } from '@/components/shared/scores';
import { StageBadge } from '@/components/shared/StageBadge';
import { ErrorState } from '@/components/shared/states';
import { AskPanel } from './AskPanel';
import { AssessmentTab, InterviewTab, OverviewTab, ResumeFitTab } from './ScorecardTabs';

/** Refresh quickly while something is in flight (analysis, a live interview), slowly otherwise. */
function pollInterval(data) {
  const application = data?.application;
  if (!application) return 10_000;
  const live = application.analysis_status === 'pending' || application.interview?.status === 'active';
  return live ? 2500 : 10_000;
}

function ScoreSummary({ application }) {
  const { scores } = application;
  const pending = application.analysis_status === 'pending';
  return (
    <section aria-label="Scores" className="grid gap-6 rounded-[1.5rem] border border-gray-200/70 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03),0_12px_32px_-20px_rgba(0,0,0,0.12)] sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center sm:gap-10 sm:p-6">
      <div className="flex items-center gap-4">
        <ScoreRing score={scores.overall} size={88} label="Overall score" />
        <div>
          <p className="text-sm font-medium text-gray-900">Overall</p>
          <p className="max-w-44 text-[13px] leading-snug text-gray-600">Weighted across the steps completed so far</p>
        </div>
      </div>
      <div className="grid gap-5 sm:grid-cols-3 sm:gap-8">
        <ScoreBar label="Resume fit" value={scores.resume} pendingText={pending ? 'Analysing' : application.analysis_status === 'failed' ? 'Failed' : 'Not yet'} />
        <ScoreBar label="Assessment" value={scores.assessment} pendingText="Not taken" />
        <ScoreBar label="Interview" value={scores.interview} pendingText={application.interview ? 'In progress' : 'Not started'} />
      </div>
    </section>
  );
}

/**
 * Stage controls: one clear next step (Shortlist, or Hire once shortlisted),
 * Reject beside it, and a select for any other move.
 */
function StageActions({ application, onMove, busy }) {
  const { stage } = application;
  return (
    <>
      <Select
        aria-label="Stage"
        value={stage}
        disabled={busy}
        onChange={(event) => onMove(event.target.value)}
        className="w-36 [&>select]:h-9"
      >
        {STAGES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
      </Select>
      {stage !== 'rejected' && stage !== 'hired' && (
        <Button variant="outline" disabled={busy} onClick={() => onMove('rejected')}>Reject</Button>
      )}
      {stage === 'shortlisted' && <Button disabled={busy} onClick={() => onMove('hired')}>Mark as hired</Button>}
      {stage !== 'shortlisted' && stage !== 'hired' && <Button disabled={busy} onClick={() => onMove('shortlisted')}>Shortlist</Button>}
    </>
  );
}

function ScorecardSkeleton() {
  return (
    <div role="status" aria-label="Loading candidate">
      <Skeleton className="mb-3 h-4 w-32" />
      <Skeleton className="h-9 w-64 max-w-full" />
      <Skeleton className="mt-3 h-4 w-72 max-w-full" />
      <Skeleton className="mt-8 h-32 rounded-2xl" />
      <Skeleton className="mt-10 h-4 w-full" />
      <Skeleton className="mt-3 h-4 w-2/3" />
    </div>
  );
}

/** One candidate, one scorecard: scores up top, then the evidence behind each of them. */
export function CandidatePage() {
  const { id } = useParams();
  const paths = usePaths();
  const navigate = useNavigate();
  const { data, error, loading, reload, setData } = useResource(
    `application:${id}`,
    () => api.applications.get(id),
    { pollMs: pollInterval }
  );
  const [moving, setMoving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const application = data?.application;

  const setApplication = (next) => setData({ application: next });

  const move = async (stage) => {
    if (stage === application.stage) return;
    setMoving(true);
    try {
      const { application: saved } = await api.applications.update(id, { stage });
      setApplication(saved);
      toast.success(`${saved.name} moved to ${stageLabel(stage)}`);
    } catch (failure) {
      toast.error(errorMessage(failure));
    } finally {
      setMoving(false);
    }
  };

  const remove = async () => {
    setDeleting(true);
    try {
      await api.applications.remove(id);
      toast.success(`${application.name} removed`);
      navigate(paths.job(application.job_id), { replace: true });
    } catch (failure) {
      toast.error(errorMessage(failure));
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  if (loading) return <Page><ScorecardSkeleton /></Page>;
  if (error) {
    const missing = error.status === 404;
    return (
      <Page>
        <PageHeader title="Candidate" back={{ to: paths.candidates, label: 'Candidates' }} />
        <ErrorState
          title={missing ? 'This candidate does not exist' : 'The candidate could not be loaded'}
          error={missing ? { message: 'They may have been removed.' } : error}
          onRetry={missing ? undefined : reload}
        />
      </Page>
    );
  }

  return (
    <Page>
      <PageHeader
        title={application.name}
        back={{ to: paths.job(application.job_id), label: application.job_title }}
        description={[application.email, application.phone, `Applied ${timeAgo(application.created_at)}`].filter(Boolean).join(' · ')}
        actions={<StageActions application={application} onMove={move} busy={moving} />}
      >
        <div className="mt-4"><StageBadge stage={application.stage} /></div>
      </PageHeader>

      <FadeIn><ScoreSummary application={application} /></FadeIn>

      <Tabs defaultValue="overview" className="mt-10">
        <TabsList aria-label="Scorecard sections">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="resume">Resume fit</TabsTrigger>
          <TabsTrigger value="assessment">Assessment</TabsTrigger>
          <TabsTrigger value="interview">Interview</TabsTrigger>
          <TabsTrigger value="ask">Ask AI</TabsTrigger>
        </TabsList>
        <TabsContent value="overview"><OverviewTab application={application} onSaved={setApplication} /></TabsContent>
        <TabsContent value="resume"><ResumeFitTab application={application} /></TabsContent>
        <TabsContent value="assessment"><AssessmentTab application={application} /></TabsContent>
        <TabsContent value="interview"><InterviewTab application={application} /></TabsContent>
        {/* Kept mounted so the conversation survives switching tabs. */}
        <TabsContent value="ask" forceMount className="data-[state=inactive]:hidden"><AskPanel application={application} /></TabsContent>
      </Tabs>

      <div className="mt-16 border-t border-gray-200/70 pt-6">
        <button
          type="button"
          onClick={() => setConfirmDelete(true)}
          className="rounded text-sm text-gray-600 underline-offset-2 outline-none hover:text-rose-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
        >
          Remove this candidate
        </button>
      </div>
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Remove ${application.name}?`}
        description="This permanently deletes their application, scores, answers and your notes. It cannot be undone."
        confirmLabel="Remove candidate"
        destructive
        busy={deleting}
        onConfirm={remove}
      />
    </Page>
  );
}
