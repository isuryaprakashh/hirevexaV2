import { useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { api } from '@/lib/api/endpoints';
import { absoluteUrl, usePaths } from '@/lib/paths';
import { errorMessage } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { FadeIn, Page, PageHeader, SectionLabel } from '@/components/shared/PageHeader';
import { ShareLink } from '@/components/shared/CopyLinkButton';
import { InlineError } from '@/components/shared/states';
import { AssessmentEditor, JobDetailsFields, RequirementsEditor } from './JobEditors';
import { LivePostingPicker } from './LivePostingPicker';
import { assessmentError, detailErrors } from './validation';

const STEPS = ['Details', 'Review the draft', 'Share'];

function StepIndicator({ current }) {
  return (
    <ol className="mt-6 flex flex-wrap gap-x-6 gap-y-2 border-b border-gray-200/70 pb-4 text-sm">
      {STEPS.map((label, index) => (
        <li
          key={label}
          aria-current={index === current ? 'step' : undefined}
          className={cn('flex items-center gap-2', index === current ? 'font-medium text-gray-900' : 'text-gray-600')}
        >
          <span
            className={cn(
              'flex size-6 items-center justify-center rounded-full text-xs font-medium tabular-nums',
              index < current && 'bg-emerald-50 text-emerald-800',
              index === current && 'bg-emerald-700 text-white',
              index > current && 'bg-gray-200/70 text-gray-600'
            )}
          >
            {index + 1}
          </span>
          {label}
          {index < current && <span className="sr-only">(done)</span>}
        </li>
      ))}
    </ol>
  );
}

function DraftingSkeleton() {
  return (
    <div role="status" className="max-w-2xl space-y-4">
      <p className="text-sm text-gray-600">Reading the description and drafting requirements and an assessment…</p>
      {[0, 1, 2, 3, 4].map((row) => <Skeleton key={row} className="h-10" />)}
      <Skeleton className="h-40" />
    </div>
  );
}

function ShareStep({ job }) {
  const paths = usePaths();
  return (
    <FadeIn className="max-w-xl">
      <h2 className="font-display text-2xl font-light tracking-[-0.025em] text-gray-900">{job.title} is live</h2>
      <p className="mt-2 text-[15px] leading-relaxed text-gray-600">
        Share this one link. Candidates apply with a resume, take the assessment and do the interview from it, and each of them shows up in your pipeline as they go.
      </p>
      <ShareLink url={absoluteUrl(paths.publicJob(job.slug))} label="Job link" className="mt-6" />
      <div className="mt-8 flex flex-wrap gap-2">
        <Button asChild><Link to={paths.job(job.id)}>Open the pipeline</Link></Button>
        <Button asChild variant="outline"><Link to={paths.jobs}>All jobs</Link></Button>
      </div>
    </FadeIn>
  );
}

/** Guided flow: describe the job, review the AI draft, publish and share. */
export function NewJobPage() {
  const paths = usePaths();
  const [step, setStep] = useState(0);
  const [details, setDetails] = useState({ title: '', location: '', employment_type: '', description: '' });
  const [errors, setErrors] = useState({});
  const [draft, setDraft] = useState(null);
  const [interviewCount, setInterviewCount] = useState(5);
  const [busy, setBusy] = useState(null); // 'draft' | 'open' | 'draft-save'
  const [formError, setFormError] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [job, setJob] = useState(null);

  const draftWithAi = async (event) => {
    event.preventDefault();
    const found = detailErrors(details);
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy('draft');
    setFormError('');
    try {
      setDraft(await api.jobs.draft({ title: details.title.trim(), description: details.description.trim() }));
      setStep(1);
      window.scrollTo({ top: 0 });
    } catch (error) {
      setFormError(errorMessage(error));
    } finally {
      setBusy(null);
    }
  };

  const save = async (status) => {
    const problem = assessmentError(draft.assessment);
    setFormError(problem);
    if (problem) return;
    setBusy(status === 'open' ? 'open' : 'draft-save');
    try {
      const { job: created } = await api.jobs.create({
        ...details,
        requirements: draft.requirements.map((item) => item.trim()).filter(Boolean),
        assessment: draft.assessment,
        interview: { question_count: interviewCount },
        status,
      });
      setJob(created);
      if (status === 'open') {
        setStep(2);
        window.scrollTo({ top: 0 });
      } else {
        toast.success('Saved as a draft');
      }
    } catch (error) {
      setFormError(errorMessage(error));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Page className="max-w-4xl">
      <PageHeader title="Post a job" back={{ to: paths.jobs, label: 'Jobs' }}>
        <StepIndicator current={step} />
      </PageHeader>

      {step === 0 && (busy === 'draft' ? <DraftingSkeleton /> : (
        <form onSubmit={draftWithAi} noValidate className="max-w-2xl">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-200/70 bg-white px-4 py-3">
            <p className="text-sm text-gray-600">Hiring for a common role? Start from a similar public posting.</p>
            <Button variant="outline" size="sm" onClick={() => setPickerOpen(true)}>
              Start from a live posting
            </Button>
          </div>
          <JobDetailsFields value={details} onChange={setDetails} errors={errors} />
          <InlineError className="mt-5">{formError}</InlineError>
          <div className="mt-8 flex items-center gap-4">
            <Button type="submit" size="lg">Draft with AI</Button>
            <p className="text-[13px] text-gray-600">Nothing is published yet. You review everything next.</p>
          </div>
        </form>
      ))}
      {/* Outside the form: React bubbles a portal's submit events to its React parent. */}
      <LivePostingPicker
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        onPick={(picked) => { setDetails(picked); setErrors({}); toast.success('Copied into your draft. Edit it to fit your role.'); }}
      />

      {step === 1 && draft && (
        job ? (
          <FadeIn className="max-w-xl">
            <h2 className="font-display text-2xl font-light tracking-[-0.025em] text-gray-900">Saved as a draft</h2>
            <p className="mt-2 text-[15px] text-gray-600">Candidates cannot see it yet. Publish it from the job page when you are ready.</p>
            <Button asChild className="mt-6"><Link to={paths.job(job.id)}>Open the job</Link></Button>
          </FadeIn>
        ) : (
          <FadeIn className="space-y-12">
            <section aria-labelledby="requirements-heading" className="max-w-2xl">
              <SectionLabel>
                <span id="requirements-heading">Requirements</span>
              </SectionLabel>
              <p className="mt-1.5 mb-4 text-sm text-gray-600">Each resume is scored against these, with the evidence shown next to every one.</p>
              <RequirementsEditor value={draft.requirements} onChange={(requirements) => setDraft({ ...draft, requirements })} />
            </section>

            <section aria-labelledby="assessment-heading" className="max-w-2xl">
              <SectionLabel>
                <span id="assessment-heading">Assessment and interview</span>
              </SectionLabel>
              <p className="mt-1.5 mb-5 text-sm text-gray-600">Drafted from the description. Edit anything, or remove every question to skip the assessment.</p>
              <AssessmentEditor
                value={draft.assessment}
                onChange={(assessment) => setDraft({ ...draft, assessment })}
                interviewCount={interviewCount}
                onInterviewCountChange={setInterviewCount}
              />
            </section>

            <div className="sticky bottom-0 -mx-4 border-t border-gray-200/70 bg-background/95 px-4 py-4 backdrop-blur sm:-mx-8 sm:px-8">
              <InlineError className="mb-3 max-w-2xl">{formError}</InlineError>
              <div className="flex flex-wrap items-center gap-2">
                <Button size="lg" loading={busy === 'open'} disabled={Boolean(busy)} onClick={() => save('open')}>Publish job</Button>
                <Button size="lg" variant="outline" loading={busy === 'draft-save'} disabled={Boolean(busy)} onClick={() => save('draft')}>Save as draft</Button>
                <Button size="lg" variant="ghost" disabled={Boolean(busy)} onClick={() => { setStep(0); setFormError(''); }}>Back</Button>
              </div>
            </div>
          </FadeIn>
        )
      )}

      {step === 2 && job && <ShareStep job={job} />}
    </Page>
  );
}
