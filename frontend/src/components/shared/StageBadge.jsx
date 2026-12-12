import { cn } from '@/lib/utils';
import { stageLabel } from '@/lib/format';

const STYLES = {
  applied: 'bg-gray-100 text-gray-700',
  assessed: 'bg-gray-100 text-gray-700',
  interviewed: 'bg-gray-900 text-white',
  shortlisted: 'bg-emerald-50 text-emerald-800',
  hired: 'bg-emerald-600 text-white',
  rejected: 'bg-rose-50 text-rose-800',
};

/** Pipeline stage as a small text pill. */
export function StageBadge({ stage, className }) {
  return (
    <span className={cn('inline-flex h-6 items-center rounded-full px-2.5 text-xs font-medium whitespace-nowrap', STYLES[stage], className)}>
      {stageLabel(stage)}
    </span>
  );
}

const JOB_STATUS = {
  open: { label: 'Open', className: 'bg-emerald-50 text-emerald-800' },
  closed: { label: 'Closed', className: 'bg-gray-100 text-gray-700' },
  draft: { label: 'Draft', className: 'bg-amber-50 text-amber-800' },
};

export function JobStatusBadge({ status, className }) {
  const style = JOB_STATUS[status] || JOB_STATUS.draft;
  return (
    <span className={cn('inline-flex h-6 items-center rounded-full px-2.5 text-xs font-medium whitespace-nowrap', style.className, className)}>
      {style.label}
    </span>
  );
}
