import { Suspense, lazy } from 'react';
import { api } from '@/lib/api/endpoints';
import { cn } from '@/lib/utils';
import { plural, timeAgo } from '@/lib/format';
import { useResource } from '@/hooks/useResource';
import { Skeleton } from '@/components/ui/skeleton';
import { FadeIn, Page, PageHeader, SectionLabel } from '@/components/shared/PageHeader';
import { ErrorState } from '@/components/shared/states';

// Recharts is only downloaded when the admin overview is opened.
const AdminCharts = lazy(() => import('./AdminCharts'));

function StatTiles({ stats }) {
  const tiles = [
    { label: 'Users', value: stats?.users, note: stats && `${plural(stats.recruiters, 'recruiter')}, ${plural(stats.candidates, 'candidate')}` },
    { label: 'Open jobs', value: stats?.open_jobs, note: stats && `of ${stats.jobs} posted` },
    { label: 'Applications', value: stats?.applications, note: 'all time' },
    { label: 'Last 7 days', value: stats?.applications_last_7_days, note: 'applications' },
  ];
  return (
    <dl className="grid grid-cols-2 overflow-hidden rounded-[1.5rem] border border-gray-200/70 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03),0_12px_32px_-20px_rgba(0,0,0,0.12)] lg:grid-cols-4">
      {tiles.map((tile, index) => (
        <div
          key={tile.label}
          className={cn(
            'flex flex-col gap-1.5 border-gray-200/70 p-5 sm:p-6',
            index % 2 && 'border-l', index > 1 && 'max-lg:border-t', index === 2 && 'lg:border-l'
          )}
        >
          <dt className="text-sm text-gray-600">{tile.label}</dt>
          <dd className="order-first font-display text-4xl font-light tracking-[-0.04em] text-gray-900 tabular-nums sm:text-5xl">
            {tile.value != null ? tile.value.toLocaleString() : <Skeleton className="h-10 w-14 sm:h-12" />}
          </dd>
          <dd className="text-[13px] text-gray-600">{tile.note || <Skeleton className="h-3.5 w-24" />}</dd>
        </div>
      ))}
    </dl>
  );
}

function ChartsSkeleton() {
  return (
    <div role="status" aria-label="Loading charts" className="grid gap-x-12 rounded-[1.5rem] border border-gray-200/70 bg-white px-5 sm:px-6 lg:grid-cols-2">
      {[0, 1, 2, 3].map((index) => (
        <div key={index} className="space-y-3 py-6">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-3.5 w-64 max-w-full" />
          <Skeleton className="h-56 w-full" />
        </div>
      ))}
    </div>
  );
}

/** Status in words with a small dot; the word carries the meaning. */
function Health({ ok, okText = 'Working', failText = 'Failing' }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-sm', ok ? 'text-emerald-700' : 'text-rose-700')}>
      <span aria-hidden="true" className={cn('size-1.5 rounded-full', ok ? 'bg-emerald-600' : 'bg-rose-600')} />
      {ok ? okText : failText}
    </span>
  );
}

function FeedHealth({ liveJobs }) {
  const failing = liveJobs.sources.filter((source) => !source.ok).length;
  return (
    <section aria-labelledby="feeds-heading">
      <SectionLabel><span id="feeds-heading">Live job feeds</span></SectionLabel>
      <p className="mt-1.5 text-[13px] text-gray-600">
        {liveJobs.total.toLocaleString()} listings cached{liveJobs.updated_at && `, refreshed ${timeAgo(liveJobs.updated_at)}`}
        {failing ? `. ${failing} source${failing === 1 ? ' is' : 's are'} failing.` : '. All sources are answering.'}
      </p>
      <div className="mt-3 rounded-2xl border border-gray-200/70 bg-white px-4 sm:px-5">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-gray-200/70 text-left text-[13px] text-gray-600">
            <th scope="col" className="py-2.5 font-normal">Source</th>
            <th scope="col" className="py-2.5 font-normal">Status</th>
            <th scope="col" className="py-2.5 text-right font-normal">Listings</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-200/70">
          {liveJobs.sources.map((source) => (
            <tr key={source.id}>
              <th scope="row" className="py-3 text-left font-medium text-gray-900">{source.name}</th>
              <td className="py-3"><Health ok={source.ok} okText="OK" failText="Failed" /></td>
              <td className="py-3 text-right text-gray-900 tabular-nums">{source.count.toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </section>
  );
}

function ModelHealth({ llm, embeddings }) {
  return (
    <section aria-labelledby="models-heading">
      <SectionLabel><span id="models-heading">AI models</span></SectionLabel>
      <dl className="mt-3 divide-y divide-gray-200/70 rounded-2xl border border-gray-200/70 bg-white px-4 text-sm sm:px-5">
        <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-4 py-3">
          <dt className="text-gray-600">Language model</dt>
          <dd className="min-w-0">
            <p className="truncate font-medium text-gray-900">{llm.provider} · {llm.model}</p>
            <div className="mt-0.5"><Health ok={llm.reachable} okText="Reachable" failText="Not reachable, rule-based fallbacks in use" /></div>
          </dd>
        </div>
        <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-4 py-3">
          <dt className="text-gray-600">Embeddings</dt>
          <dd className="min-w-0 truncate font-medium text-gray-900">
            {embeddings.provider ? `${embeddings.provider} · ${embeddings.model}` : 'None, TF-IDF matching in use'}
          </dd>
        </div>
      </dl>
    </section>
  );
}

/** /admin: platform numbers, 30-day activity, and the health of feeds and models. */
export function AdminOverviewPage() {
  const { data, error, reload } = useResource('admin-overview', api.admin.overview);
  return (
    <Page>
      <PageHeader title="Overview" documentTitle="Admin" description="How the platform is being used, and whether its feeds and models are healthy." />
      {error ? (
        <ErrorState title="The overview could not be loaded" error={error} onRetry={reload} />
      ) : (
        <div className="space-y-12">
          <StatTiles stats={data?.stats} />
          <section aria-labelledby="activity-heading">
            <SectionLabel className="mb-1"><span id="activity-heading">Last 30 days</span></SectionLabel>
            {data ? (
              <Suspense fallback={<ChartsSkeleton />}><AdminCharts series={data.series} /></Suspense>
            ) : <ChartsSkeleton />}
          </section>
          {data && (
            <FadeIn className="grid gap-12 lg:grid-cols-2">
              <FeedHealth liveJobs={data.live_jobs} />
              <ModelHealth llm={data.llm} embeddings={data.embeddings} />
            </FadeIn>
          )}
        </div>
      )}
    </Page>
  );
}
