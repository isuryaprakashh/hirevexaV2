import { Link, Outlet } from 'react-router-dom';
import { DOCS_PATH, usePaths } from '@/lib/paths';
import { cn } from '@/lib/utils';
import { useAuth } from '@/app/auth-context';
import { Logo } from '@/components/shared/Logo';
import { SavedJobsProvider } from '@/components/shared/SavedJobs';

export const publicLink = 'rounded font-medium text-emerald-700 underline-offset-2 outline-none hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600';
const quietLink = 'rounded text-sm text-gray-600 outline-none hover:text-gray-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600';

/** Where the signed-in person's own area is, by role; "Sign in" for everyone else. */
function AccountLink() {
  const paths = usePaths();
  const { status, user } = useAuth();
  if (status === 'loading') return <span className="w-16" aria-hidden="true" />;
  if (status !== 'authed') return <Link to="/login" className={cn(publicLink, 'text-sm')}>Sign in</Link>;
  const label = { candidate: 'My account', admin: 'Admin' }[user.role] ?? 'Workspace';
  return <Link to={paths.homeFor(user.role)} className={cn(publicLink, 'text-sm')}>{label}</Link>;
}

/** Frame for candidate-facing pages: a quiet header, the page, a one-line footer. */
export function PublicLayout({ children }) {
  const paths = usePaths();
  return (
    <div className="flex min-h-dvh flex-col bg-background font-sans text-gray-900 antialiased">
      <header className="border-b border-gray-200/70 bg-white/80 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between gap-4 px-4 sm:px-8">
          <Logo to={paths.board} />
          <nav aria-label="Site" className="flex items-center gap-4 sm:gap-6">
            <Link to={paths.board} className={quietLink}>Jobs</Link>
            <Link to={paths.resumeScore} className={cn(quietLink, 'max-sm:hidden')}>Resume score</Link>
            <Link to={DOCS_PATH} className={quietLink}>Docs</Link>
            <AccountLink />
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-8 sm:py-12">
        <SavedJobsProvider>{children ?? <Outlet />}</SavedJobsProvider>
      </main>
      <footer className="border-t border-gray-200/70">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-2 px-4 py-5 text-[13px] text-gray-600 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <p>Hiring runs on Hirevexa. Your details are shared only with the company you apply to.</p>
          <p className="flex gap-4">
            <Link to={paths.resumeScore} className={cn(quietLink, 'text-[13px]')}>Score my resume</Link>
            <Link to={DOCS_PATH} className={cn(quietLink, 'text-[13px]')}>Docs</Link>
          </p>
        </div>
      </footer>
    </div>
  );
}
