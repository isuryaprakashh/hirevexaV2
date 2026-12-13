import { Link, Outlet, useLocation } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { DOCS_PATH, usePaths } from '@/lib/paths';
import { useAuth } from '@/app/auth-context';
import { Logo } from '@/components/shared/Logo';

const focus = 'outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600';

function useNavItems() {
  const paths = usePaths();
  const { pathname } = useLocation();
  return [
    // The resume report is opened from Home, so Home stays current there.
    { label: 'Home', to: paths.me, active: pathname === paths.me || pathname === paths.meResume },
    { label: 'Jobs', to: paths.board, active: false },
    { label: 'Applications', to: paths.meApplications, active: pathname === paths.meApplications },
    { label: 'Saved', to: paths.meSaved, active: pathname === paths.meSaved },
    { label: 'Profile', to: paths.meProfile, active: pathname === paths.meProfile },
  ];
}

function NavLinks({ className }) {
  return (
    <ul className={cn('flex items-center gap-1', className)}>
      {useNavItems().map((item) => (
        <li key={item.label} className="shrink-0">
          <Link
            to={item.to}
            aria-current={item.active ? 'page' : undefined}
            className={cn(
              'flex h-9 items-center rounded-full px-3.5 text-sm font-medium transition-colors',
              focus,
              item.active ? 'bg-emerald-50 text-emerald-800' : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
            )}
          >
            {item.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/**
 * Candidate account frame: a light top bar (the links scroll sideways on
 * small screens) and the page below it.
 */
export function MeShell() {
  const paths = usePaths();
  const { user, signOut } = useAuth();
  const quiet = cn('rounded text-sm text-gray-600 hover:text-gray-900', focus);

  return (
    <div className="min-h-dvh bg-background font-sans text-gray-900 antialiased">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:shadow-lg"
      >
        Skip to content
      </a>
      <header className={cn('sticky z-30 border-b border-gray-200/70 bg-white/90 backdrop-blur', paths.demo ? 'top-0 lg:top-9' : 'top-0')}>
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between gap-6 px-4 sm:px-8">
          <div className="flex min-w-0 items-center gap-6">
            <Logo to={paths.me} />
            <nav aria-label="Account" className="max-md:hidden"><NavLinks /></nav>
          </div>
          <div className="flex shrink-0 items-center gap-4">
            <Link to={DOCS_PATH} className={cn(quiet, 'max-sm:hidden')}>Docs</Link>
            <span className="max-w-40 truncate text-sm text-gray-600 max-lg:hidden">{user?.name}</span>
            {paths.demo
              ? <Link to="/" className={quiet}>Exit demo</Link>
              : <button type="button" onClick={signOut} className={quiet}>Sign out</button>}
          </div>
        </div>
        <nav aria-label="Account" className="-mt-1 overflow-x-auto px-2 pb-2 md:hidden">
          <NavLinks />
        </nav>
      </header>
      <main id="main" className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-8 sm:py-12">
        <Outlet />
      </main>
    </div>
  );
}
