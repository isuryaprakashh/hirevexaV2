import { createContext, useContext, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api/endpoints';
import { errorMessage } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useResource } from '@/hooks/useResource';
import { useCandidate } from '@/app/auth-context';
import { Button } from '@/components/ui/button';

const SavedJobsContext = createContext(null);

/**
 * Loads the signed-in candidate's saved jobs once for every Save button on
 * the page. For anyone who is not a candidate it provides nothing, and the
 * buttons do not render.
 */
export function SavedJobsProvider({ children }) {
  const candidate = useCandidate();
  const { data, setData } = useResource(candidate ? `saved-jobs:${candidate.id}` : null, api.me.savedJobs);
  const value = useMemo(
    () => (candidate ? { saved: data?.saved ?? null, setSaved: (update) => setData((current) => ({ saved: update(current?.saved ?? []) })) } : null),
    [candidate, data, setData]
  );
  return <SavedJobsContext.Provider value={value}>{children}</SavedJobsContext.Provider>;
}

/**
 * Save or unsave one job. Renders nothing unless a candidate is signed in.
 * @param {{job: {kind: 'hirevexa'|'live', ref: string, title: string, company: string, location?: string, url?: string}}} props
 */
export function SaveJobButton({ job, size = 'sm', variant = 'outline', className }) {
  const context = useContext(SavedJobsContext);
  const [busy, setBusy] = useState(false);
  if (!context) return null;

  const entry = context.saved?.find((item) => item.kind === job.kind && item.ref === job.ref);
  const toggle = async () => {
    setBusy(true);
    try {
      if (entry) {
        await api.me.unsaveJob(entry.id);
        context.setSaved((saved) => saved.filter((item) => item.id !== entry.id));
      } else {
        const { saved } = await api.me.saveJob(job);
        context.setSaved((current) => [saved, ...current.filter((item) => item.id !== saved.id)]);
      }
    } catch (error) {
      toast.error(entry ? 'Could not remove this job' : 'Could not save this job', { description: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button
      variant={variant}
      size={size}
      aria-label={`${entry ? 'Saved' : 'Save'}: ${job.title}`}
      disabled={busy || context.saved === null}
      onClick={toggle}
      className={cn(entry && 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100', className)}
    >
      {entry ? 'Saved' : 'Save'}
    </Button>
  );
}
