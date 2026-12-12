/** Minimal browser chrome around a product miniature. */
import { cn } from '@/lib/utils';

export default function BrowserFrame({ address, className, children }) {
    return (
        <div className={cn('overflow-hidden rounded-2xl border border-gray-200 bg-white text-left', className)}>
            <div className="flex items-center gap-3 border-b border-gray-200 bg-gray-50 px-4 py-3">
                <div className="flex gap-1.5" aria-hidden="true">
                    <span className="h-2.5 w-2.5 rounded-full bg-gray-300" />
                    <span className="h-2.5 w-2.5 rounded-full bg-gray-300" />
                    <span className="h-2.5 w-2.5 rounded-full bg-gray-300" />
                </div>
                <div className="mx-auto w-full max-w-xs truncate rounded-md bg-white px-3 py-1 text-center font-mono text-[11px] text-gray-500 ring-1 ring-gray-200">
                    {address}
                </div>
                <span className="hidden font-mono text-[10px] uppercase tracking-wider text-gray-500 sm:block">Sample data</span>
            </div>
            {children}
        </div>
    );
}
