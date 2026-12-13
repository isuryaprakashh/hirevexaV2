/** The three link styles used across the landing page. */
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';

export function PrimaryLink({ to, children, className }) {
    return (
        <Link
            to={to}
            className={cn(
                'group inline-flex items-center justify-center gap-2 rounded-full bg-emerald-700 px-6 py-3 text-[15px] font-medium text-white shadow-[0_8px_24px_-12px_rgba(4,120,87,0.6)] transition-colors hover:bg-emerald-800',
                className
            )}
        >
            {children}
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
        </Link>
    );
}

export function SecondaryLink({ to, children, className }) {
    return (
        <Link
            to={to}
            className={cn(
                'inline-flex items-center justify-center rounded-full border border-gray-200 bg-white px-6 py-3 text-[15px] font-medium text-gray-900 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors hover:border-gray-900',
                className
            )}
        >
            {children}
        </Link>
    );
}

/** Inline text link with an arrow. Pass `href` for an external page. */
export function ArrowLink({ to, href, children, className }) {
    const classes = cn(
        'group inline-flex items-center gap-1.5 text-[15px] font-semibold text-emerald-700 transition-colors hover:text-emerald-900',
        className
    );
    const content = (
        <>
            {children}
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
        </>
    );
    if (href) {
        return (
            <a href={href} target="_blank" rel="noopener noreferrer" className={classes}>
                {content}
            </a>
        );
    }
    return (
        <Link to={to} className={classes}>
            {content}
        </Link>
    );
}
