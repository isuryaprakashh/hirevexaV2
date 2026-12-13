import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { api } from '@/lib/api/endpoints';
import { usePaths } from '@/lib/paths';
import { errorMessage } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/alert-dialog';
import { SectionLabel } from '@/components/shared/PageHeader';
import { InlineError } from '@/components/shared/states';
import { AssessmentEditor, JobDetailsFields, RequirementsEditor } from './JobEditors';
import { assessmentError, detailErrors } from './validation';

const formOf = (job) => ({
  details: {
    title: job.title,
    location: job.location || '',
    employment_type: job.employment_type || '',
    description: job.description,
  },
  requirements: job.requirements,
  assessment: job.assessment || { time_limit_minutes: 20, questions: [] },
  interviewCount: job.interview?.question_count ?? 5,
});

/**
 * Edit a job's description, requirements and assessment, or delete the job.
 * The form keeps its own copy, so background refreshes never overwrite typing.
 */
export function JobSetup({ job, onSaved }) {
  const paths = usePaths();
  const navigate = useNavigate();
  const [form, setForm] = useState(() => formOf(job));
  const [dirty, setDirty] = useState(false);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const change = (patch) => {
    setForm((current) => ({ ...current, ...patch }));
    setDirty(true);
  };

  const save = async (event) => {
    event.preventDefault();
    const found = detailErrors(form.details);
    const problem = assessmentError(form.assessment);
    setErrors(found);
    setFormError(Object.keys(found).length ? 'Fix the highlighted fields above.' : problem);
    if (Object.keys(found).length || problem) return;

    setSaving(true);
    try {
      const { job: saved } = await api.jobs.update(job.id, {
        ...form.details,
        requirements: form.requirements.map((item) => item.trim()).filter(Boolean),
        assessment: form.assessment,
        interview: { question_count: form.interviewCount },
      });
      setForm(formOf(saved));
      setDirty(false);
      onSaved(saved);
      toast.success('Job saved');
    } catch (error) {
      setFormError(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const deleteJob = async () => {
    setDeleting(true);
    try {
      await api.jobs.remove(job.id);
      toast.success(`${job.title} deleted`);
      navigate(paths.jobs, { replace: true });
    } catch (error) {
      toast.error(errorMessage(error));
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  return (
    <form onSubmit={save} noValidate className="max-w-2xl space-y-12">
      <section aria-label="Job details">
        <SectionLabel className="mb-4">Details</SectionLabel>
        <JobDetailsFields value={form.details} onChange={(details) => change({ details })} errors={errors} />
      </section>

      <section aria-label="Requirements">
        <SectionLabel>Requirements</SectionLabel>
        <p className="mt-1.5 mb-4 text-sm text-gray-600">Resumes are scored against these. Changes apply to new applicants.</p>
        <RequirementsEditor value={form.requirements} onChange={(requirements) => change({ requirements })} />
      </section>

      <section aria-label="Assessment and interview">
        <SectionLabel className="mb-5">Assessment and interview</SectionLabel>
        <AssessmentEditor
          value={form.assessment}
          onChange={(assessment) => change({ assessment })}
          interviewCount={form.interviewCount}
          onInterviewCountChange={(interviewCount) => change({ interviewCount })}
        />
      </section>

      <div className="sticky bottom-0 -mx-4 border-t border-gray-200/70 bg-background/95 px-4 py-4 backdrop-blur sm:mx-0 sm:px-0">
        <InlineError className="mb-3">{formError}</InlineError>
        <div className="flex items-center gap-4">
          <Button type="submit" size="lg" loading={saving} disabled={!dirty}>Save changes</Button>
          {!dirty && <p className="text-[13px] text-gray-600">No unsaved changes</p>}
        </div>
      </div>

      <section aria-label="Delete job" className="border-t border-gray-200/70 pt-8">
        <SectionLabel>Delete this job</SectionLabel>
        <p className="mt-1.5 mb-4 text-sm text-gray-600">
          Removes the job and its {job.stats.total} candidate{job.stats.total === 1 ? '' : 's'} for good. To stop new applications without losing anyone, close the job instead.
        </p>
        <Button variant="outline" className="border-rose-200 text-rose-700 hover:bg-rose-50" onClick={() => setConfirmDelete(true)}>
          Delete job
        </Button>
      </section>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete ${job.title}?`}
        description={`This permanently deletes the job and ${job.stats.total} candidate${job.stats.total === 1 ? '' : 's'} with their scores, answers and notes. It cannot be undone.`}
        confirmLabel="Delete job"
        destructive
        busy={deleting}
        onConfirm={deleteJob}
      />
    </form>
  );
}
