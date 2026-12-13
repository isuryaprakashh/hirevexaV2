import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '@/lib/api/endpoints';
import { usePaths } from '@/lib/paths';
import { timeAgo } from '@/lib/format';
import { useResource } from '@/hooks/useResource';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { FadeIn, SectionLabel } from '@/components/shared/PageHeader';
import { Pagination } from '@/components/shared/Pagination';
import { SaveJobButton } from '@/components/shared/SavedJobs';
import { EmptyState, ErrorState } from '@/components/shared/states';

const PER_PAGE = 10;
const titleLink = 'font-display text-base font-medium tracking-[-0.015em] text-gray-900 outline-none after:absolute after:inset-0 hover:text-emerald-700 focus-visible:after:rounded-2xl focus-visible:after:outline-2 focus-visible:after:outline-offset-[-2px] focus-visible:after:outline-emerald-600';
const sourceLink = 'relative z-10 rounded font-medium text-gray-700 underline underline-offset-2 outline-none hover:text-emerald-700 focus-visible:outline-2 focus-visible:outline-emerald-600';

function RowsSkeleton({ rows, label }) {
  return (
    <div role="status" aria-label={label} className="divide-y divide-gray-200/70 rounded-2xl border border-gray-200/70 bg-white px-4 sm:px-5">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="space-y-2.5 py-5">
          <Skeleton className="h-5 w-64 max-w-full" />
          <Skeleton className="h-3.5 w-80 max-w-full" />
          <Skeleton className="h-3.5 w-full max-w-xl" />
        </div>
      ))}
    </div>
  );
}

/** Jobs posted on Hirevexa: candidates apply right here. */
function HirevexaJobs({ query }) {
  const paths = usePaths();
  const { data, error, loading, reload } = useResource(`board-jobs:${query}`, () => api.public.jobs(query));

  if (loading) return <RowsSkeleton rows={2} label="Loading Hirevexa jobs" />;
  if (error) return <ErrorState title="These jobs could not be loaded" error={error} onRetry={reload} />;
  if (!data.jobs.length) {
    return <p className="rounded-2xl border border-gray-200/70 bg-white px-5 py-6 text-sm text-gray-600">{query ? 'No Hirevexa jobs match your search.' : 'No jobs are open on Hirevexa right now.'}</p>;
  }
  return (
    <FadeIn>
      <ul className="divide-y divide-gray-200/70 rounded-2xl border border-gray-200/70 bg-white">
        {data.jobs.map((job) => (
          <li key={job.slug} className="relative px-4 py-5 transition-colors first:rounded-t-2xl last:rounded-b-2xl hover:bg-gray-50/70 sm:px-5">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <Link to={paths.publicJob(job.slug)} className={titleLink}>{job.title}</Link>
                <p className="mt-1 text-sm text-gray-600">{[job.company, job.location, job.employment_type].filter(Boolean).join(' · ')}</p>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium whitespace-nowrap text-emerald-800">Apply here</span>
                <SaveJobButton
                  job={{ kind: 'hirevexa', ref: job.slug, title: job.title, company: job.company, location: job.location }}
                  className="relative z-10"
                />
              </div>
            </div>
            <p className="mt-2 line-clamp-2 max-w-3xl text-sm leading-relaxed text-gray-600">{job.excerpt}</p>
          </li>
        ))}
      </ul>
    </FadeIn>
  );
}

function LiveJobRow({ job }) {
  const paths = usePaths();
  const meta = [job.company, job.location || (job.remote ? 'Remote' : ''), job.employment_type, job.salary].filter(Boolean);
  return (
    <li className="relative px-4 py-5 transition-colors first:rounded-t-2xl last:rounded-b-2xl hover:bg-gray-50/70 sm:px-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <Link to={paths.liveJob(job.id)} className={titleLink}>{job.title}</Link>
          <p className="mt-1 text-sm text-gray-600">{meta.join(' · ')}</p>
        </div>
        <SaveJobButton
          job={{ kind: 'live', ref: job.id, title: job.title, company: job.company, location: job.location, url: job.url }}
          className="relative z-10 shrink-0"
        />
      </div>
      {job.tags?.length > 0 && (
        <ul aria-label="Tags" className="mt-2.5 flex flex-wrap gap-1.5">
          {job.remote && <li className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-700">Remote</li>}
          {job.tags.slice(0, 5).map((tag) => (
            <li key={tag} className="rounded-full border border-gray-200 bg-white px-2.5 py-0.5 text-xs font-medium text-gray-600">{tag}</li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-[13px] text-gray-600">
        via <a href={job.source.url} target="_blank" rel="noopener noreferrer" className={sourceLink}>{job.source.name}</a>
        <span> · {timeAgo(job.published_at)}</span>
      </p>
    </li>
  );
}

/** Live listings from open job boards, with source credit on every row and pagination. */
function LiveJobs({ params, onPage }) {
  const key = `live-jobs:${JSON.stringify(params)}`;
  const { data, error, loading, reload } = useResource(key, () => api.public.liveJobs({ ...params, per_page: PER_PAGE }));

  if (loading) return <RowsSkeleton rows={5} label="Loading live listings" />;
  if (error) return <ErrorState title="Live listings could not be loaded" error={error} onRetry={reload} />;

  const down = data.sources.filter((source) => !source.ok);
  return (
    <FadeIn>
      <p className="mb-3 text-[13px] text-gray-600" aria-live="polite">
        {data.total} listing{data.total === 1 ? '' : 's'}
        {data.updated_at && ` · refreshed ${timeAgo(data.updated_at)}`}
        {down.length > 0 && ` · ${down.map((source) => source.name).join(', ')} unavailable right now`}
      </p>
      {data.jobs.length ? (
        <ul className="divide-y divide-gray-200/70 rounded-2xl border border-gray-200/70 bg-white">
          {data.jobs.map((job) => <LiveJobRow key={job.id} job={job} />)}
        </ul>
      ) : (
        <EmptyState title="No listings match these filters" body="Try a broader search, or clear the location and source." />
      )}
      <Pagination page={data.page} total={data.total} perPage={data.per_page} onPage={onPage} />
    </FadeIn>
  );
}

/** Source options come from the API so the list always matches what the backend reads. */
function useSources() {
  const { data } = useResource('live-sources', () => api.public.liveJobs({ per_page: 1 }));
  return data?.sources ?? [];
}

/**
 * Public job board: Hirevexa jobs first, then live listings.
 * Filters live in the URL, so a search can be shared or reloaded.
 */
export function BoardPage() {
  useDocumentTitle('Jobs');
  const [searchParams, setSearchParams] = useSearchParams();
  const sources = useSources();
  const q = searchParams.get('q') || '';
  const location = searchParams.get('location') || '';
  const remote = searchParams.get('remote') === 'true';
  const source = searchParams.get('source') || '';
  const page = Math.max(1, Number(searchParams.get('page')) || 1);
  const [form, setForm] = useState({ q, location });

  // Keep the inputs in step with back/forward navigation.
  useEffect(() => { setForm({ q, location }); }, [q, location]);

  /** Update URL filters; any change other than paging returns to page 1. */
  const update = (changes) => {
    const next = { q, location, remote: remote ? 'true' : '', source, page: '', ...changes };
    setSearchParams(Object.fromEntries(Object.entries(next).filter(([, value]) => value)));
  };
  const filtered = Boolean(q || location || remote || source);

  return (
    <>
      <FadeIn>
        <h1 className="font-display text-4xl font-light tracking-[-0.04em] sm:text-5xl sm:leading-[1.05]">Find your next <em className="accent-serif text-emerald-700">role</em></h1>
        <p className="mt-3 max-w-2xl text-[17px] font-light leading-relaxed text-gray-600">
          Jobs posted on Hirevexa, plus live listings from open job boards. Check how your resume fits any of them before you apply.
        </p>

        <form
          role="search"
          className="mt-8 grid gap-3 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto]"
          onSubmit={(event) => { event.preventDefault(); update({ q: form.q.trim(), location: form.location.trim() }); }}
        >
          <Input type="search" aria-label="Role, company or skill" placeholder="Role, company or skill" value={form.q} onChange={(event) => setForm({ ...form, q: event.target.value })} />
          <Input type="search" aria-label="Location" placeholder="Location" value={form.location} onChange={(event) => setForm({ ...form, location: event.target.value })} />
          <Button type="submit" className="h-10 px-5">Search</Button>
        </form>
      </FadeIn>

      <section aria-labelledby="hirevexa-jobs" className="mt-12">
        <SectionLabel className="mb-3"><span id="hirevexa-jobs">On Hirevexa</span></SectionLabel>
        <HirevexaJobs query={q} />
      </section>

      <section aria-labelledby="live-jobs" className="mt-14">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
          <div>
            <SectionLabel><span id="live-jobs">From around the web</span></SectionLabel>
            <p className="mt-1.5 max-w-xl text-sm text-gray-600">Each listing names its source. Applying takes you to the original posting.</p>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-700">
              <input type="checkbox" checked={remote} onChange={(event) => update({ remote: event.target.checked ? 'true' : '' })} className="size-4 accent-emerald-600" />
              Remote only
            </label>
            <Select aria-label="Source" value={source} onChange={(event) => update({ source: event.target.value })} className="w-40 [&>select]:h-9">
              <option value="">All sources</option>
              {sources.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </Select>
            {filtered && (
              <Button variant="ghost" size="sm" onClick={() => { setForm({ q: '', location: '' }); setSearchParams({}); }}>Clear filters</Button>
            )}
          </div>
        </div>
        <LiveJobs
          params={{ q, location, remote, source, page }}
          onPage={(next) => { update({ page: next > 1 ? String(next) : '' }); window.scrollTo({ top: document.getElementById('live-jobs').getBoundingClientRect().top + window.scrollY - 24 }); }}
        />
      </section>
    </>
  );
}
