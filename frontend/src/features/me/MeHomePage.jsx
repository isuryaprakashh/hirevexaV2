import { Link } from 'react-router-dom';
import { api } from '@/lib/api/endpoints';
import { usePaths } from '@/lib/paths';
import { useResource } from '@/hooks/useResource';
import { useAuth } from '@/app/auth-context';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { FadeIn, PageHeader, SectionLabel } from '@/components/shared/PageHeader';
import { QualitySummary } from '@/components/shared/ResumeQuality';
import { EmptyState, ErrorState } from '@/components/shared/states';
import { ApplicationList, ApplicationListSkeleton } from './MyApplications';
import { SavedJobList, SavedJobListSkeleton } from './SavedJobList';

const sectionLink = 'rounded text-sm font-medium text-emerald-700 outline-none hover:text-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600';

function Section({ title, link, children }) {
  return (
    <section aria-label={title}>
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <SectionLabel>{title}</SectionLabel>
        {link && <Link to={link.to} className={sectionLink}>{link.label}</Link>}
      </div>
      {children}
    </section>
  );
}

function ResumeSection() {
  const paths = usePaths();
  const { data, error, loading, reload } = useResource('me-profile', api.me.profile);
  const quality = data?.profile.resume?.quality;

  if (loading) {
    return (
      <div role="status" aria-label="Loading your resume score" className="flex items-center gap-5">
        <Skeleton className="size-24 rounded-full" />
        <div className="flex-1 space-y-2"><Skeleton className="h-5 w-32" /><Skeleton className="h-4 w-full max-w-md" /></div>
      </div>
    );
  }
  if (error) return <ErrorState title="Your resume score could not be loaded" error={error} onRetry={reload} />;
  if (!quality) {
    return (
      <EmptyState
        title="Add your resume to get a score"
        body="Seven checks, from measurable results to structure, with the exact lines worth rewriting. Your saved resume also makes applying and fit checks one click."
        action={<Button asChild><Link to={paths.meResume}>Upload your resume</Link></Button>}
      />
    );
  }
  return (
    <FadeIn className="rounded-[1.5rem] border border-gray-200/70 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03),0_12px_32px_-20px_rgba(0,0,0,0.12)] sm:p-7">
      <QualitySummary
        quality={quality}
        action={<Link to={paths.meResume} className={sectionLink}>See the full report</Link>}
      />
    </FadeIn>
  );
}

function ApplicationsSection() {
  const paths = usePaths();
  const { data, error, loading, reload } = useResource('me-applications', api.me.applications);
  const link = data?.applications.length > 3 ? { to: paths.meApplications, label: 'All applications' } : null;
  return (
    <Section title="Applications" link={link}>
      {loading && <ApplicationListSkeleton rows={2} />}
      {error && <ErrorState title="Your applications could not be loaded" error={error} onRetry={reload} />}
      {data && (data.applications.length ? (
        <FadeIn><ApplicationList applications={data.applications.slice(0, 3)} /></FadeIn>
      ) : (
        <EmptyState
          title="No applications yet"
          body="Apply to any job posted on Hirevexa and it appears here, with what is left to do."
          action={<Button asChild variant="outline"><Link to={paths.board}>Browse jobs</Link></Button>}
        />
      ))}
    </Section>
  );
}

function SavedSection() {
  const paths = usePaths();
  const { data, error, loading, reload } = useResource('me-saved', api.me.savedJobs);
  const link = data?.saved.length ? { to: paths.meSaved, label: 'All saved jobs' } : null;
  return (
    <Section title="Saved jobs" link={link}>
      {loading && <SavedJobListSkeleton rows={2} />}
      {error && <ErrorState title="Your saved jobs could not be loaded" error={error} onRetry={reload} />}
      {data && (data.saved.length ? (
        <FadeIn><SavedJobList saved={data.saved.slice(0, 3)} /></FadeIn>
      ) : (
        <p className="rounded-2xl border border-gray-200/70 bg-white px-5 py-5 text-sm text-gray-600">
          Save jobs from the <Link to={paths.board} className={sectionLink}>job board</Link> to come back to them.
        </p>
      ))}
    </Section>
  );
}

/** Candidate home: resume quality, where each application stands, and saved jobs. */
export function MeHomePage() {
  const { user } = useAuth();
  const firstName = user?.name?.split(' ')[0];
  return (
    <>
      <PageHeader
        title={firstName ? <>Hello, <em className="accent-serif text-emerald-700">{firstName}</em></> : 'Your account'}
        documentTitle="Your account"
        description="Your resume, your applications and the jobs you saved, in one place."
      />
      <div className="space-y-14">
        <Section title="Resume quality"><ResumeSection /></Section>
        <ApplicationsSection />
        <SavedSection />
      </div>
    </>
  );
}
