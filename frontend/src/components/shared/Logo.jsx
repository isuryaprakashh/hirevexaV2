import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import logo from '@/assets/HireVexa-logo.png';

/** The Hirevexa mark and wordmark, linking to `to`. */
export function Logo({ to = '/', className }) {
  return (
    <Link
      to={to}
      aria-label="Hirevexa home"
      className={cn(
        'inline-flex items-center gap-2 rounded-lg outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-600',
        className
      )}
    >
      <img src={logo} alt="" className="size-7 object-contain" />
      <span className="font-display text-lg font-medium tracking-[-0.03em] text-gray-900">Hirevexa</span>
    </Link>
  );
}
