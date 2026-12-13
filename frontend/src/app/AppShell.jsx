import { useEffect, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { Menu } from 'lucide-react';
import { cn } from '@/lib/utils';
import { DOCS_PATH, usePaths } from '@/lib/paths';
import { initials } from '@/lib/format';
import { Logo } from '@/components/shared/Logo';
import { Dialog, DialogDescription, DialogTitle, DialogTrigger, DrawerContent } from '@/components/ui/dialog';
import { useAuth } from './auth-context';

const linkFocus = 'outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600';

const subtleLink = cn('flex h-9 items-center rounded-full px-3.5 text-sm text-gray-600 hover:bg-gray-100 hover:text-gray-900', linkFocus);

/** `pathname` is `base` or below it. */
const isUnder = (pathname, base) => pathname === base || pathname.startsWith(`${base}/`);

function useRecruiterNav() {
  const paths = usePaths();
  const { pathname } = useLocation();
  return [
    { label: 'Overview', to: paths.home, active: pathname === paths.home },
    { label: 'Jobs', to: paths.jobs, active: isUnder(pathname, paths.jobs) || isUnder(pathname, `${paths.home}/jobs`) },
    { label: 'Candidates', to: paths.candidates, active: isUnder(pathname, paths.candidates) },
  ];
}

function useAdminNav() {
  const paths = usePaths();
  const { pathname } = useLocation();
  return [
    { label: 'Overview', to: paths.admin, active: pathname === paths.admin },
    { label: 'Users', to: paths.adminUsers, active: isUnder(pathname, paths.adminUsers) },
    { label: 'Jobs', to: paths.adminJobs, active: isUnder(pathname, paths.adminJobs) },
  ];
}

function SidebarContent({ items, home, showBoard }) {
  const paths = usePaths();
  const { user, signOut } = useAuth();

  return (
    <>
      <div className="flex h-16 shrink-0 items-center px-5">
        <Logo to={home} />
      </div>

      <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 py-2">
        <ul className="space-y-0.5">
          {items.map((item) => (
            <li key={item.label}>
              <Link
                to={item.to}
                aria-current={item.active ? 'page' : undefined}
                className={cn(
                  'flex h-9 items-center rounded-full px-3.5 text-sm font-medium transition-colors',
                  linkFocus,
                  item.active ? 'bg-emerald-50 text-emerald-800' : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                )}
              >
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
        <div className="mt-6 space-y-0.5 border-t border-gray-200/70 pt-4">
          {showBoard && (
            <a href={paths.board} target="_blank" rel="noopener noreferrer" className={subtleLink}>
              Public job board<span aria-hidden="true" className="ml-1.5 text-gray-400">↗</span>
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          )}
          <Link to={DOCS_PATH} className={subtleLink}>Docs</Link>
        </div>
      </nav>

      <div className="shrink-0 border-t border-gray-200/70 p-4">
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-gray-100 text-xs font-medium text-gray-700">
            {initials(user?.name)}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-gray-900">{user?.name}</p>
            <p className="truncate text-xs text-gray-600">{user?.company || user?.email}</p>
          </div>
        </div>
        {paths.demo ? (
          <Link to="/" className={cn('mt-3 block rounded text-sm text-gray-600 hover:text-gray-900', linkFocus)}>Exit demo</Link>
        ) : (
          <button type="button" onClick={signOut} className={cn('mt-3 block rounded text-sm text-gray-600 hover:text-gray-900', linkFocus)}>
            Sign out
          </button>
        )}
      </div>
    </>
  );
}

/**
 * Workspace frame: a slim sidebar on large screens, a top bar with a drawer
 * below that. Pages render in <main> through the router outlet (or
 * `children`, where a route has to pick the shell itself).
 */
function WorkspaceShell({ items, home, label, showBoard = false, children }) {
  const paths = usePaths();
  const { pathname } = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  return (
    <div className="min-h-dvh bg-background font-sans text-gray-900 antialiased lg:flex">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:shadow-lg"
      >
        Skip to content
      </a>

      <aside
        className={cn(
          'hidden w-60 shrink-0 flex-col border-r border-gray-200/70 bg-white lg:sticky lg:flex',
          paths.demo ? 'lg:top-9 lg:h-[calc(100dvh-2.25rem)]' : 'lg:top-0 lg:h-dvh'
        )}
      >
        <SidebarContent items={items} home={home} showBoard={showBoard} />
      </aside>

      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-gray-200/70 bg-white/90 px-4 backdrop-blur lg:hidden">
        <Logo to={home} />
        <Dialog open={drawerOpen} onOpenChange={setDrawerOpen}>
          <DialogTrigger
            aria-label="Open menu"
            className={cn('-mr-2 rounded-full p-2 text-gray-700 hover:bg-gray-100', linkFocus)}
          >
            <Menu className="size-5" />
          </DialogTrigger>
          <DrawerContent>
            <DialogTitle className="sr-only">Menu</DialogTitle>
            <DialogDescription className="sr-only">Navigate the {label}</DialogDescription>
            <SidebarContent items={items} home={home} showBoard={showBoard} />
          </DrawerContent>
        </Dialog>
      </header>

      <main id="main" className="min-w-0 flex-1">
        {children ?? <Outlet />}
      </main>
    </div>
  );
}

/** The recruiter workspace. */
export function AppShell({ children }) {
  const paths = usePaths();
  return <WorkspaceShell items={useRecruiterNav()} home={paths.home} label="recruiter workspace" showBoard>{children}</WorkspaceShell>;
}

/** The admin area: same frame, its own navigation. */
export function AdminShell() {
  const paths = usePaths();
  return <WorkspaceShell items={useAdminNav()} home={paths.admin} label="admin area" />;
}
