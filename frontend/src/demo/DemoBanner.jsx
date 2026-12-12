import { Link } from 'react-router-dom';
import { buildPaths } from '@/lib/paths';
import { resetDemo } from './mockApi';

const action = 'rounded px-1.5 py-0.5 font-medium text-white underline underline-offset-2 outline-none hover:text-emerald-300 focus-visible:outline-2 focus-visible:outline-white';

/** Slim strip above every demo page. Sticky on large screens, where it has a fixed height the app shell accounts for. */
export function DemoBanner() {
  const reset = () => {
    resetDemo();
    window.location.assign(buildPaths(true).home);
  };

  return (
    <div
      role="region"
      aria-label="Demo mode"
      className="z-40 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 bg-gray-900 px-4 py-2 text-center text-[13px] text-gray-200 lg:sticky lg:top-0 lg:h-9 lg:flex-nowrap lg:py-0"
    >
      <p>Demo: sample data, simulated AI, nothing leaves your browser</p>
      <div className="flex items-center gap-2">
        <button type="button" onClick={reset} className={action}>Reset</button>
        <Link to="/" className={action}>Exit</Link>
      </div>
    </div>
  );
}
