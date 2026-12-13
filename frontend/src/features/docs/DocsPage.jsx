import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { buildPaths } from '@/lib/paths';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useAuth } from '@/app/auth-context';
import { Logo } from '@/components/shared/Logo';
import { Select } from '@/components/ui/input';
import { Heading } from './DocBlocks';
import { SECTIONS } from './content';

const paths = buildPaths(false);
const focus = 'outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600';
const quietLink = cn('rounded text-sm text-gray-600 hover:text-gray-900', focus);

/** The section whose heading was passed most recently while scrolling down. */
function useActiveSection(ids) {
  const [active, setActive] = useState(ids[0]);
  useEffect(() => {
    const headings = ids.map((id) => document.getElementById(id)).filter(Boolean);
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id);
      },
      // A heading becomes current once it reaches the top fifth of the screen.
      { rootMargin: '-72px 0px -78% 0px' }
    );
    headings.forEach((heading) => observer.observe(heading));
    return () => observer.disconnect();
  }, [ids]);
  return [active, setActive];
}

function AccountLink() {
  const { status, user } = useAuth();
  if (status !== 'authed') return <Link to="/login" className={quietLink}>Sign in</Link>;
  return <Link to={paths.homeFor(user.role)} className={quietLink}>{{ candidate: 'My account', admin: 'Admin' }[user.role] ?? 'Workspace'}</Link>;
}

const IDS = SECTIONS.map((section) => section.id);

/**
 * /readme: the project documentation. A sticky section list with scroll-spy on
 * large screens, a section picker on small ones, and a readable column.
 */
export default function DocsPage() {
  useDocumentTitle('Documentation');
  const [active, setActive] = useActiveSection(IDS);

  // Opening /readme#section lands on that section once the page has rendered.
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (id) document.getElementById(id)?.scrollIntoView();
  }, []);

  const go = (id) => {
    setActive(id);
    document.getElementById(id)?.scrollIntoView();
    window.history.replaceState(null, '', `#${id}`);
  };

  return (
    <div className="min-h-dvh bg-background font-sans text-gray-900 antialiased">
      <a
        href="#docs-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:shadow-lg"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-30 border-b border-gray-200/70 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-8">
          <div className="flex items-center gap-3">
            <Logo />
            <span aria-hidden="true" className="h-5 w-px bg-gray-200" />
            <span className="text-sm font-medium text-gray-600">Docs</span>
          </div>
          <nav aria-label="Site" className="flex items-center gap-4 sm:gap-6">
            <Link to={paths.board} className={cn(quietLink, 'max-sm:hidden')}>Jobs</Link>
            <Link to="/demo" className={quietLink}>Live demo</Link>
            <AccountLink />
          </nav>
        </div>
        <div className="border-t border-gray-200/70 px-4 py-2 lg:hidden">
          <Select aria-label="Go to section" value={active} onChange={(event) => go(event.target.value)}>
            {SECTIONS.map((section) => <option key={section.id} value={section.id}>{section.title}</option>)}
          </Select>
        </div>
      </header>

      <div className="mx-auto grid max-w-6xl gap-12 px-4 sm:px-8 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-16">
        <nav aria-label="On this page" className="max-lg:hidden">
          <div className="sticky top-16 max-h-[calc(100dvh-4rem)] overflow-y-auto py-10">
            <p className="mb-3 text-xs font-medium tracking-[0.18em] text-gray-600 uppercase">On this page</p>
            <ol className="space-y-0.5 border-l border-gray-200/70">
              {SECTIONS.map((section) => (
                <li key={section.id}>
                  <a
                    href={`#${section.id}`}
                    aria-current={active === section.id ? 'location' : undefined}
                    onClick={() => setActive(section.id)}
                    className={cn(
                      '-ml-px block border-l py-1.5 pl-4 text-sm transition-colors',
                      focus,
                      active === section.id ? 'border-emerald-600 font-medium text-emerald-800' : 'border-transparent text-gray-600 hover:border-gray-400 hover:text-gray-900'
                    )}
                  >
                    {section.title}
                  </a>
                </li>
              ))}
            </ol>
          </div>
        </nav>

        <main id="docs-content" className="min-w-0 max-w-[68ch] py-10 sm:py-14">
          <p className="text-xs font-medium tracking-[0.18em] text-emerald-700 uppercase">Documentation</p>
          <h1 className="mt-4 font-display text-4xl font-light tracking-[-0.04em] text-gray-900 sm:text-5xl sm:leading-[1.05]">Hirevexa, <em className="accent-serif text-emerald-700">explained</em></h1>
          <p className="mt-5 text-lg leading-8 font-light text-gray-600">
            How the product works, how it scores, how the AI is wired, and how to run it yourself.
          </p>
          {SECTIONS.map((section) => (
            <section key={section.id} aria-labelledby={section.id} className="mt-14 border-t border-gray-200/70 pt-10 first-of-type:mt-12">
              <Heading id={section.id}>{section.title}</Heading>
              {section.body}
            </section>
          ))}
          <footer className="mt-16 border-t border-gray-200/70 pt-6 text-[13px] text-gray-600">
            The HTTP contract lives in <code className="font-mono">docs/API.md</code> in the repository.{' '}
            <Link to="/" className={cn('font-medium text-gray-700 underline underline-offset-2 hover:text-gray-900', focus)}>Back to the home page</Link>
          </footer>
        </main>
      </div>
    </div>
  );
}
