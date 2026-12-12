import { useState } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api/endpoints';
import { errorMessage, isEmail, resumeFileError } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { ResumeInput } from '@/components/shared/ResumeInput';
import { InlineError } from '@/components/shared/states';

function AddCandidateForm({ jobId, onAdded, onCancel }) {
  const [resume, setResume] = useState(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    const found = {};
    const fileError = resumeFileError(resume);
    if (fileError) found.resume = fileError;
    if (email.trim() && !isEmail(email)) found.email = 'Enter a valid email address';
    setErrors(found);
    if (Object.keys(found).length) return;

    setBusy(true);
    setFormError('');
    try {
      const { application } = await api.jobs.addCandidate(jobId, { resume, name: name.trim(), email: email.trim() });
      toast.success(`${application.name} added. The resume is being analysed.`);
      onAdded(application);
    } catch (error) {
      setFormError(errorMessage(error));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <ResumeInput file={resume} onChange={(file) => { setResume(file); setErrors({ ...errors, resume: resumeFileError(file) }); }} error={errors.resume} disabled={busy} />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Name" optional hint="Read from the resume if left empty">
          <Input value={name} onChange={(event) => setName(event.target.value)} autoComplete="off" disabled={busy} />
        </Field>
        <Field label="Email" optional error={errors.email}>
          <Input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="off" disabled={busy} />
        </Field>
      </div>
      <InlineError>{formError}</InlineError>
      <DialogFooter>
        <Button variant="outline" onClick={onCancel} disabled={busy}>Cancel</Button>
        <Button type="submit" loading={busy}>Add candidate</Button>
      </DialogFooter>
    </form>
  );
}

/** Recruiter uploads a resume by hand; the candidate joins the pipeline at "Applied". */
export function AddCandidateDialog({ jobId, open, onOpenChange, onAdded }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add a candidate</DialogTitle>
          <DialogDescription>
            Upload a resume you received elsewhere. It is scored against this job, and you can send the candidate their link for the assessment and interview.
          </DialogDescription>
        </DialogHeader>
        {/* Mounted only while open, so the form starts clean every time. */}
        {open && (
          <AddCandidateForm
            jobId={jobId}
            onCancel={() => onOpenChange(false)}
            onAdded={(application) => { onAdded(application); onOpenChange(false); }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
