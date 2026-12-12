import { Link, Outlet } from 'react-router-dom';
import { usePaths } from '@/lib/paths';
import { cn } from '@/lib/utils';
import { Logo } from '@/components/shared/Logo';

export const publicLink = 'rounded font-medium text-emerald-700 underline-offset-2 outline-none hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600';

/** Frame for candidate-facing pages: a quiet header, the page, a one-line footer. */
export function PublicLayout({ children }) {
  const paths = usePaths();
  return (
    <div className="flex min-h-dvh flex-col bg-white font-sans text-gray-900 antialiased">
      <header className="border-b border-gray-200">
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between px-4 sm:px-8">
          <Logo to={paths.board} />
          <Link to={paths.board} className={cn(publicLink, 'text-sm')}>Browse jobs</Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-8 sm:py-12">
        {children ?? <Outlet />}
      </main>
      <footer className="border-t border-gray-200">
        <p className="mx-auto w-full max-w-5xl px-4 py-5 text-[13px] text-gray-500 sm:px-8">
          Hiring runs on Hirevexa. Your details are shared only with the company you apply to.
        </p>
      </footer>
    </div>
  );
}
