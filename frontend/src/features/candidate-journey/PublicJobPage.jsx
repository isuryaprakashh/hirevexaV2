import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '@/lib/api/endpoints';
import { usePaths } from '@/lib/paths';
import { errorMessage, formatDate, isEmail, resumeFileError } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useCandidate } from '@/app/auth-context';
import { useResource } from '@/hooks/useResource';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { FadeIn, SectionLabel } from '@/components/shared/PageHeader';
import { PlainText } from '@/components/shared/RichText';
import { ResumeInput } from '@/components/shared/ResumeInput';
import { SaveJobButton } from '@/components/shared/SavedJobs';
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
            <span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-xs font-medium text-emerald-800 tabular-nums">{index + 1}</span>
            <div>
              <p className="text-sm font-medium text-gray-900">{title}</p>
              <p className="mt-0.5 text-sm leading-relaxed text-gray-600">{body}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-4 text-[13px] leading-relaxed text-gray-600">Everything happens from one private link, and you can come back to it later.</p>
    </section>
  );
}

/** Two-way choice for a signed-in candidate with a saved resume. */
function ResumeSource({ saved, useSaved, onChange, disabled }) {
  const options = [
    { value: true, label: 'Use my saved resume', hint: `${saved.filename} · updated ${formatDate(saved.updated_at)}` },
    { value: false, label: 'Upload a different file', hint: 'For this application only' },
  ];
  return (
    <fieldset disabled={disabled} className="space-y-2">
      <legend className="mb-1.5 text-sm font-medium text-gray-900">Resume</legend>
      {options.map((option) => (
        <label
          key={String(option.value)}
          className={cn(
            'flex cursor-pointer items-start gap-3 rounded-2xl border px-4 py-3.5 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-emerald-600',
            useSaved === option.value ? 'border-emerald-600 bg-emerald-50/60' : 'border-gray-200 bg-white hover:border-gray-300'
          )}
        >
          <input type="radio" name="resume-source" checked={useSaved === option.value} onChange={() => onChange(option.value)} className="mt-0.5 size-4 accent-emerald-600" />
          <span className="min-w-0">
            <span className="block text-sm font-medium text-gray-900">{option.label}</span>
            <span className="block truncate text-[13px] text-gray-600">{option.hint}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

function ApplyForm({ slug }) {
  const paths = usePaths();
  const navigate = useNavigate();
  const candidate = useCandidate();
  const { data: profileData } = useResource(candidate ? `me-profile:${candidate.id}` : null, api.me.profile);
  const saved = profileData?.profile.resume ?? null;
  const [useSaved, setUseSaved] = useState(true);
  const [fields, setFields] = useState({ name: '', email: '', phone: '' });
  const [resume, setResume] = useState(null);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (name) => (event) => setFields({ ...fields, [name]: event.target.value });
  const savedResume = Boolean(saved && useSaved);

  // A signed-in candidate starts from their profile; anything already typed is kept.
  const profile = profileData?.profile;
  useEffect(() => {
    if (!profile) return;
    setFields((current) => ({
      name: current.name || profile.name || '',
      email: current.email || profile.email || '',
      phone: current.phone || profile.phone || '',
    }));
  }, [profile]);

  const submit = async (event) => {
    event.preventDefault();
    const found = {};
    if (!fields.name.trim()) found.name = 'Enter your name';
    if (!isEmail(fields.email)) found.email = 'Enter a valid email address';
    const fileError = savedResume ? '' : resumeFileError(resume);
    if (fileError) found.resume = fileError;
    setErrors(found);
    if (Object.keys(found).length) return;

    setBusy(true);
    setFormError('');
    try {
      const { token } = await api.public.apply(
        slug,
        { name: fields.name.trim(), email: fields.email.trim(), phone: fields.phone.trim(), resume: savedResume ? undefined : resume },
        { asCandidate: Boolean(candidate) }
      );
      navigate(paths.apply(token));
    } catch (error) {
      setFormError(errorMessage(error));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-5" aria-labelledby="apply-heading">
      <h2 id="apply-heading" className="font-display text-2xl font-light tracking-[-0.025em]">Apply for this job</h2>
      <Field label="Full name" error={errors.name}>
        <Input autoComplete="name" value={fields.name} onChange={set('name')} disabled={busy} />
      </Field>
      <Field label="Email" error={errors.email}>
        <Input type="email" autoComplete="email" value={fields.email} onChange={set('email')} disabled={busy} />
      </Field>
      <Field label="Phone" optional>
        <Input type="tel" autoComplete="tel" value={fields.phone} onChange={set('phone')} disabled={busy} />
      </Field>
      {saved && <ResumeSource saved={saved} useSaved={useSaved} onChange={setUseSaved} disabled={busy} />}
      {!savedResume && (
        <ResumeInput
          file={resume}
          onChange={(file) => { setResume(file); setErrors({ ...errors, resume: resumeFileError(file) }); }}
          error={errors.resume}
          label={saved ? 'Resume for this application' : 'Resume'}
          disabled={busy}
        />
      )}
      {candidate && <p className="text-[13px] text-gray-600">This application will appear in your account.</p>}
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
        <h1 className="mt-2 font-display text-4xl font-light tracking-[-0.04em] sm:text-5xl sm:leading-[1.05]">{job.title}</h1>
        <p className="mt-2 text-[15px] text-gray-600">{[job.location, job.employment_type].filter(Boolean).join(' · ')}</p>
        <SaveJobButton
          className="mt-4"
          job={{ kind: 'hirevexa', ref: slug, title: job.title, company: job.company, location: job.location }}
        />
        <a href="#apply" className={`${publicLink} mt-4 inline-block text-sm lg:hidden`}>Go to the application form</a>

        <PlainText text={job.description} className="mt-8 border-t border-gray-200/70 pt-8" />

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
        <div className="rounded-[1.5rem] border border-gray-200/70 bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03),0_12px_32px_-20px_rgba(0,0,0,0.12)] sm:p-7">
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
