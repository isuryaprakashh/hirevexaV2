import { useState } from 'react';
import { errorMessage, resumeFileError } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { ResumeInput } from './ResumeInput';
import { InlineError } from './states';

/**
 * Pick a resume file and send it with `onSubmit(file)`. Validates the file
 * first and shows a failed request inline; a 429 gets a plain "wait" message.
 */
export function ResumeUploadForm({ onSubmit, submitLabel, busyLabel, label, note, onCancel }) {
  const [file, setFile] = useState(null);
  const [fileError, setFileError] = useState('');
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    const problem = resumeFileError(file);
    setFileError(problem);
    if (problem) return;
    setBusy(true);
    setFormError('');
    try {
      await onSubmit(file);
    } catch (error) {
      setFormError(error.status === 429 ? 'Too many uploads in a short time. Wait a minute and try again.' : errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <ResumeInput file={file} onChange={(next) => { setFile(next); setFileError(resumeFileError(next)); }} error={fileError} label={label} disabled={busy} />
      {note && <p className="text-[13px] leading-relaxed text-gray-600">{note}</p>}
      <InlineError>{formError}</InlineError>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={busy}>{busy ? busyLabel : submitLabel}</Button>
        {onCancel && <Button variant="ghost" onClick={onCancel} disabled={busy}>Cancel</Button>}
      </div>
    </form>
  );
}
