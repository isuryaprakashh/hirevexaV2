import { useState } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api/endpoints';
import { errorMessage } from '@/lib/format';
import { useResource } from '@/hooks/useResource';
import { Button, Spinner } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/shared/states';

function Results({ query, onPick, pickingId }) {
  const { data, error, loading, reload } = useResource(
    `live-picker:${query}`,
    () => api.public.liveJobs({ q: query, per_page: 8 })
  );

  if (loading) {
    return (
      <div role="status" aria-label="Loading postings" className="space-y-4 py-2">
        {[0, 1, 2, 3].map((row) => <Skeleton key={row} className="h-10" />)}
      </div>
    );
  }
  if (error) return <ErrorState title="Live postings could not be loaded" error={error} onRetry={reload} className="py-8" />;
  if (!data.jobs.length) return <p className="py-8 text-center text-sm text-gray-600">No postings match that search.</p>;

  return (
    <ul className="divide-y divide-gray-200/70 border-y border-gray-200/70">
      {data.jobs.map((job) => (
        <li key={job.id}>
          <button
            type="button"
            disabled={Boolean(pickingId)}
            onClick={() => onPick(job)}
            className="flex w-full items-center justify-between gap-3 rounded-xl px-2 py-3 text-left outline-none hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-emerald-600 disabled:opacity-60"
          >
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium text-gray-900">{job.title}</span>
              <span className="block truncate text-[13px] text-gray-600">
                {[job.company, job.location, `via ${job.source.name}`].filter(Boolean).join(' · ')}
              </span>
            </span>
            {pickingId === job.id ? <Spinner className="text-emerald-600" /> : <span className="shrink-0 text-[13px] font-medium text-emerald-700">Use</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}

/**
 * Dialog for starting a job from a live posting. Calls `onPick` with
 * `{title, description, location, employment_type}` taken from the listing.
 */
export function LivePostingPicker({ open, onOpenChange, onPick }) {
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  const [pickingId, setPickingId] = useState(null);

  const pick = async (listing) => {
    setPickingId(listing.id);
    try {
      const { job } = await api.public.liveJob(listing.id);
      onPick({
        title: job.title,
        description: job.description || job.excerpt || '',
        location: job.location || (job.remote ? 'Remote' : ''),
        employment_type: job.employment_type || '',
      });
      onOpenChange(false);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setPickingId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Start from a live posting</DialogTitle>
          <DialogDescription>
            Pick a similar role from the public job boards. Its title and description are copied into your draft for you to edit.
          </DialogDescription>
        </DialogHeader>
        <form
          role="search"
          className="mb-4 flex gap-2"
          onSubmit={(event) => { event.preventDefault(); setQuery(input.trim()); }}
        >
          <Input
            type="search"
            aria-label="Search live postings"
            placeholder="Role, company or skill"
            value={input}
            onChange={(event) => setInput(event.target.value)}
          />
          <Button type="submit" variant="outline" className="h-10">Search</Button>
        </form>
        {open && <Results query={query} onPick={pick} pickingId={pickingId} />}
      </DialogContent>
    </Dialog>
  );
}
