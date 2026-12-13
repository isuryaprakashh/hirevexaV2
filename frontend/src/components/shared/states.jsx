import { cn } from '@/lib/utils';
import { errorMessage } from '@/lib/format';
import { Button } from '@/components/ui/button';

/** Nothing here yet: one sentence and, at most, one action. */
export function EmptyState({ title, body, action, className }) {
  return (
    <div className={cn('rounded-2xl border border-dashed border-gray-300/80 bg-white/60 px-6 py-14 text-center', className)}>
      <p className="font-display text-xl font-light tracking-[-0.025em] text-gray-900">{title}</p>
      {body && <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-gray-600">{body}</p>}
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

/** Something failed: what happened, and a way to try again. */
export function ErrorState({ title = 'This could not be loaded', error, onRetry, className }) {
  return (
    <div role="alert" className={cn('rounded-2xl border border-gray-200/70 bg-white px-6 py-14 text-center', className)}>
      <p className="font-display text-xl font-light tracking-[-0.025em] text-gray-900">{title}</p>
      <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-gray-600">{errorMessage(error)}</p>
      {onRetry && (
        <div className="mt-5 flex justify-center">
          <Button variant="outline" onClick={onRetry}>Try again</Button>
        </div>
      )}
    </div>
  );
}

/** Inline error for forms and panels. */
export function InlineError({ children, className }) {
  if (!children) return null;
  return (
    <p role="alert" className={cn('rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800', className)}>
      {children}
    </p>
  );
}
