import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '@/lib/api/endpoints';
import { usePaths } from '@/lib/paths';
import { useCandidate } from '@/app/auth-context';
import { errorMessage, resumeFileError } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { FadeIn, SectionLabel } from '@/components/shared/PageHeader';
import { EvidenceList, SkillGroups } from '@/components/shared/ResumeFit';
import { ResumeInput } from '@/components/shared/ResumeInput';
import { ScoreRing } from '@/components/shared/scores';
import { InlineError } from '@/components/shared/states';

const verdict = (score) => {
  if (score == null) return 'A score could not be worked out for this resume.';
  if (score >= 75) return 'Strong match';
  if (score >= 50) return 'Partial match';
  return 'Weak match';
};

function MatchResult({ match, onReset }) {
  return (
    <FadeIn className="space-y-8">
      <div className="flex items-center gap-5">
        <ScoreRing score={match.score} size={88} label="Fit score" />
        <div className="min-w-0">
          <p className="font-display text-xl font-normal tracking-[-0.025em] text-gray-900">{verdict(match.score)}</p>
          {match.summary && <p className="mt-1 text-sm leading-relaxed text-gray-600">{match.summary}</p>}
        </div>
      </div>
      <SkillGroups matched={match.matched_skills} missing={match.missing_skills} />
      <section aria-label="Evidence by requirement">
        <SectionLabel as="h3" className="mb-3">What your resume shows</SectionLabel>
        <EvidenceList evidence={match.evidence} />
      </section>
      <DialogFooter className="sm:justify-between">
        <p className="text-[13px] text-gray-600">An estimate to help you decide, not a hiring decision.</p>
        <Button variant="outline" onClick={onReset}>Check another resume</Button>
      </DialogFooter>
    </FadeIn>
  );
}

const tooManyChecks = 'Too many checks in a short time. Wait a minute and try again.';

/** A signed-in candidate can compare their saved resume in one click; 409 `no_resume` falls back to the upload form. */
function SavedResumeOption({ target, onMatch, onMissing }) {
  const paths = usePaths();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = async () => {
    setBusy(true);
    setError('');
    try {
      onMatch(await api.me.resumeMatch(target));
    } catch (failure) {
      if (failure.code === 'no_resume') onMissing();
      else setError(failure.status === 429 ? tooManyChecks : errorMessage(failure));
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3 border-b border-gray-200/70 pb-6">
      <Button onClick={run} loading={busy} className="w-full sm:w-auto">{busy ? 'Comparing' : 'Use my saved resume'}</Button>
      <p className="text-[13px] text-gray-600">
        The one on <Link to={paths.meResume} className="rounded underline underline-offset-2 outline-none hover:text-gray-900 focus-visible:outline-2 focus-visible:outline-emerald-600">your resume page</Link>. Or upload a different file below.
      </p>
      <InlineError>{error}</InlineError>
    </div>
  );
}

function FitCheckForm({ target, onMatch }) {
  const candidate = useCandidate();
  const [savedOption, setSavedOption] = useState(Boolean(candidate));
  const [noResume, setNoResume] = useState(false);
  const [resume, setResume] = useState(null);
  const [fileError, setFileError] = useState('');
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    const problem = resumeFileError(resume);
    setFileError(problem);
    if (problem) return;
    setBusy(true);
    setFormError('');
    try {
      onMatch(await api.public.resumeMatch(resume, target));
    } catch (error) {
      setFormError(error.status === 429 ? tooManyChecks : errorMessage(error));
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {savedOption && (
        <SavedResumeOption target={target} onMatch={onMatch} onMissing={() => { setSavedOption(false); setNoResume(true); }} />
      )}
      {noResume && (
        <p role="status" className="text-sm text-gray-600">You have no saved resume yet. Upload one to check this job; it is not stored.</p>
      )}
      <form onSubmit={submit} noValidate className="space-y-5">
        <ResumeInput file={resume} onChange={(file) => { setResume(file); setFileError(resumeFileError(file)); }} error={fileError} label={savedOption ? 'Another resume' : 'Your resume'} disabled={busy} />
        <p className="rounded-xl bg-gray-50 px-3.5 py-2.5 text-[13px] leading-relaxed text-gray-600">
          An uploaded resume is not stored. It is read once to compare it with this job, then discarded. Checking your fit does not send an application.
        </p>
        <InlineError>{formError}</InlineError>
        <DialogFooter>
          <Button type="submit" variant={savedOption ? 'outline' : 'default'} loading={busy}>{busy ? 'Comparing' : 'Check my fit'}</Button>
        </DialogFooter>
      </form>
    </div>
  );
}

/**
 * "Check my fit": compare a resume with a job without applying or creating an account.
 * @param {object} props
 * @param {{live_job_id: string}|{job_slug: string}|{description: string}} props.target Which job to compare with.
 * @param {string} props.jobTitle
 */
export function FitCheckDialog({ open, onOpenChange, target, jobTitle }) {
  const [match, setMatch] = useState(null);
  return (
    <Dialog open={open} onOpenChange={(next) => { onOpenChange(next); if (!next) setMatch(null); }}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Check my fit</DialogTitle>
          <DialogDescription>See how your resume lines up with {jobTitle} before you apply.</DialogDescription>
        </DialogHeader>
        {open && (match
          ? <MatchResult match={match} onReset={() => setMatch(null)} />
          : <FitCheckForm target={target} onMatch={setMatch} />)}
      </DialogContent>
    </Dialog>
  );
}
