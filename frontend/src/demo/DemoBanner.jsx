import { Link, useNavigate } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { buildPaths } from '@/lib/paths';
import { useAuth } from '@/app/auth-context';
import { resetDemo } from './mockApi';
import { clearDemoRole, DEMO_ROLES, getDemoRole } from './role';

const action = 'rounded-full px-1.5 py-0.5 font-medium text-white underline underline-offset-2 outline-none hover:text-emerald-300 focus-visible:outline-2 focus-visible:outline-white';
const ROLE_LABELS = { recruiter: 'Recruiter', candidate: 'Candidate', admin: 'Admin' };
const demoPaths = buildPaths(true);

/** Sign in as another demo account and open its home. */
function RoleSwitcher() {
  const { user, switchDemoRole } = useAuth();
  const navigate = useNavigate();
  const current = user?.role ?? getDemoRole();

  const choose = (role) => {
    if (role !== current) switchDemoRole?.(role);
    navigate(demoPaths.homeFor(role));
  };

  return (
    <div role="group" aria-label="View the demo as" className="flex items-center gap-1.5">
      <span className="text-gray-300 max-sm:sr-only">View as</span>
      <div className="flex rounded-full bg-white/10 p-0.5">
        {DEMO_ROLES.map((role) => (
          <button
            key={role}
            type="button"
            aria-pressed={role === current}
            onClick={() => choose(role)}
            className={cn(
              'h-6 rounded-full px-2.5 text-[12px] font-medium outline-none transition-colors focus-visible:outline-2 focus-visible:outline-white',
              role === current ? 'bg-white text-gray-900' : 'text-gray-200 hover:text-white'
            )}
          >
            {ROLE_LABELS[role]}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Slim strip above every demo page. Sticky on large screens, where it has a fixed height the shells account for. */
export function DemoBanner() {
  const reset = () => {
    resetDemo();
    clearDemoRole();
    window.location.assign(demoPaths.home);
  };

  return (
    <div
      role="region"
      aria-label="Demo mode"
      className="z-40 flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 bg-gray-900 px-4 py-2 text-center text-[13px] font-light text-gray-200 lg:sticky lg:top-0 lg:h-9 lg:flex-nowrap lg:py-0"
    >
      <p>Demo: sample data, simulated AI, nothing leaves your browser</p>
      <RoleSwitcher />
      <div className="flex items-center gap-2">
        <button type="button" onClick={reset} className={action}>Reset</button>
        <Link to="/" className={action}>Exit</Link>
      </div>
    </div>
  );
}
