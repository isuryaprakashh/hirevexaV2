import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '@/lib/api/endpoints';
import { usePaths } from '@/lib/paths';
import { errorMessage, isEmail, resumeFileError } from '@/lib/format';
import { useResource } from '@/hooks/useResource';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { FadeIn, SectionLabel } from '@/components/shared/PageHeader';
import { PlainText } from '@/components/shared/RichText';
import { ResumeInput } from '@/components/shared/ResumeInput';
import { ErrorState, InlineError } from '@/components/shared/states';
import { FitCheckDialog } from '@/features/job-board/FitCheck';
import { JobPageSkeleton } from '@/features/job-board/LiveJobPage';
import { publicLink } from './PublicLayout';

function WhatToExpect({ job }) {
  const steps = [
    ['Application', 'Your details and resume. About two minutes.'],
    job.has_assessment && ['Assessment', 'A short timed set of questions about the role. You can start it when you are ready.'],
    ['Interview', `${job.interview_question_count} written questions from an AI interviewer. Answer in your own words, at your own pace.`],
  ].filter(Boolean);
  return (
    <section aria-label="What to expect">
      <SectionLabel>What to expect</SectionLabel>
      <ol className="mt-4 space-y-4">
        {steps.map(([title, body], index) => (
          <li key={title} className="flex gap-3.5">
            <span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-xs font-semibold text-emerald-800 tabular-nums">{index + 1}</span>
            <div>
              <p className="text-sm font-medium text-gray-900">{title}</p>
              <p className="mt-0.5 text-sm leading-relaxed text-gray-600">{body}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-4 text-[13px] leading-relaxed text-gray-500">Everything happens from one private link, and you can come back to it later.</p>
    </section>
  );
}

function ApplyForm({ slug }) {
  const paths = usePaths();
  const navigate = useNavigate();
  const [fields, setFields] = useState({ name: '', email: '', phone: '' });
  const [resume, setResume] = useState(null);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (name) => (event) => setFields({ ...fields, [name]: event.target.value });

  const submit = async (event) => {
    event.preventDefault();
    const found = {};
    if (!fields.name.trim()) found.name = 'Enter your name';
    if (!isEmail(fields.email)) found.email = 'Enter a valid email address';
    const fileError = resumeFileError(resume);
    if (fileError) found.resume = fileError;
    setErrors(found);
    if (Object.keys(found).length) return;

    setBusy(true);
    setFormError('');
    try {
      const { token } = await api.public.apply(slug, {
        name: fields.name.trim(), email: fields.email.trim(), phone: fields.phone.trim(), resume,
      });
      navigate(paths.apply(token));
    } catch (error) {
      setFormError(errorMessage(error));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-5" aria-labelledby="apply-heading">
      <h2 id="apply-heading" className="font-display text-xl font-bold tracking-tight">Apply for this job</h2>
      <Field label="Full name" error={errors.name}>
        <Input autoComplete="name" value={fields.name} onChange={set('name')} disabled={busy} />
      </Field>
      <Field label="Email" error={errors.email}>
        <Input type="email" autoComplete="email" value={fields.email} onChange={set('email')} disabled={busy} />
      </Field>
      <Field label="Phone" optional>
        <Input type="tel" autoComplete="tel" value={fields.phone} onChange={set('phone')} disabled={busy} />
      </Field>
      <ResumeInput file={resume} onChange={(file) => { setResume(file); setErrors({ ...errors, resume: resumeFileError(file) }); }} error={errors.resume} disabled={busy} />
      <InlineError>{formError}</InlineError>
      <Button type="submit" size="lg" className="w-full" loading={busy}>Submit application</Button>
    </form>
  );
}

/** Public page for a job posted on Hirevexa: the description on the left, the apply form on the right. */
export function PublicJobPage() {
  const params = useParams();
  const slug = params.slug ?? params.id; // the demo tree shares one route for job ids and slugs
  const paths = usePaths();
  const { data, error, loading, reload } = useResource(`public-job:${slug}`, () => api.public.job(slug));
  const [fitOpen, setFitOpen] = useState(false);
  const job = data?.job;
  useDocumentTitle(job ? `${job.title} at ${job.company}` : 'Job');

  if (loading) return <JobPageSkeleton />;
  if (error) {
    const closed = error.status === 404;
    return (
      <ErrorState
        className="mx-auto max-w-xl"
        title={closed ? 'This job is not open' : 'The job could not be loaded'}
        error={closed ? { message: 'It may have been filled or closed. Other open roles are on the job board.' } : error}
        onRetry={closed ? undefined : reload}
      />
    );
  }

  return (
    <FadeIn className="grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,1fr)_23rem] lg:gap-16">
      <div className="min-w-0">
        <Link to={paths.board} className={`${publicLink} text-sm`}><span aria-hidden="true">← </span>All jobs</Link>
        <p className="mt-5 text-sm font-medium text-emerald-700">{job.company}</p>
        <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">{job.title}</h1>
        <p className="mt-2 text-[15px] text-gray-600">{[job.location, job.employment_type].filter(Boolean).join(' · ')}</p>
        <a href="#apply" className={`${publicLink} mt-4 inline-block text-sm lg:hidden`}>Go to the application form</a>

        <PlainText text={job.description} className="mt-8 border-t border-gray-200 pt-8" />

        {job.requirements?.length > 0 && (
          <section aria-label="Requirements" className="mt-10">
            <SectionLabel>Requirements</SectionLabel>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-[15px] leading-relaxed text-gray-700 marker:text-gray-300">
              {job.requirements.map((requirement) => <li key={requirement}>{requirement}</li>)}
            </ul>
          </section>
        )}
      </div>

      <aside id="apply" className="scroll-mt-6 space-y-8 lg:sticky lg:top-8 lg:self-start">
        <div className="rounded-2xl border border-gray-200 p-6">
          <ApplyForm slug={slug} />
          <p className="mt-4 text-center text-sm text-gray-600">
            Not sure yet?{' '}
            <button type="button" onClick={() => setFitOpen(true)} className={publicLink}>Check my fit first</button>
          </p>
        </div>
        <WhatToExpect job={job} />
      </aside>

      <FitCheckDialog open={fitOpen} onOpenChange={setFitOpen} target={{ job_slug: slug }} jobTitle={job.title} />
    </FadeIn>
  );
}
