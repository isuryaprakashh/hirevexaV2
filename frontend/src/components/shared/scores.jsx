import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { scoreTone, TONE_FILL, TONE_STROKE, TONE_TEXT } from '@/lib/format';

const EASE = [0.22, 1, 0.36, 1];

/**
 * Circular 0-100 score. The arc draws once on mount; the number is always
 * shown, so the colour is a second signal, not the only one.
 */
export function ScoreRing({ score, size = 72, label = 'Score', className }) {
  const stroke = size >= 64 ? 5 : 4;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const tone = scoreTone(score);
  const known = score != null;
  return (
    <div
      role="img"
      aria-label={known ? `${label}: ${score} out of 100` : `${label}: not available yet`}
      className={cn('relative shrink-0', className)}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} className="stroke-gray-100" />
        {known && (
          <motion.circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            className={TONE_STROKE[tone]}
            initial={{ strokeDashoffset: circumference }}
            animate={{ strokeDashoffset: circumference * (1 - score / 100) }}
            transition={{ duration: 0.9, ease: EASE }}
          />
        )}
      </svg>
      <span
        aria-hidden="true"
        className={cn(
          'absolute inset-0 flex items-center justify-center font-display font-light tracking-[-0.04em] tabular-nums',
          known ? 'text-gray-900' : 'text-gray-400'
        )}
        style={{ fontSize: Math.round(size * 0.32) }}
      >
        {known ? score : '–'}
      </span>
    </div>
  );
}

/** Thin horizontal bar for a 0-100 value. Decorative: pair it with the number. */
export function Meter({ value, tone = scoreTone(value), className }) {
  return (
    <div aria-hidden="true" className={cn('h-1 overflow-hidden rounded-full bg-gray-100', className)}>
      {value != null && (
        <motion.div
          className={cn('h-full origin-left rounded-full', TONE_FILL[tone])}
          style={{ width: `${Math.max(2, Math.min(100, value))}%` }}
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 0.7, ease: EASE }}
        />
      )}
    </div>
  );
}

/** Labelled score with a bar, e.g. "Resume 91". `pendingText` replaces the number when there is none. */
export function ScoreBar({ label, value, pendingText = 'Not yet', className }) {
  const tone = scoreTone(value);
  return (
    <div className={cn('min-w-0', className)}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm text-gray-600">{label}</span>
        {value != null ? (
          <span className={cn('font-display text-lg font-light tracking-[-0.025em] tabular-nums', TONE_TEXT[tone])}>{value}</span>
        ) : (
          <span className="text-[13px] text-gray-600">{pendingText}</span>
        )}
      </div>
      <Meter value={value} tone={tone} className="mt-2" />
    </div>
  );
}

const PARTS = [
  { key: 'resume', label: 'Resume' },
  { key: 'assessment', label: 'Assessment' },
  { key: 'interview', label: 'Interview' },
];

/**
 * The three sub-scores as compact number-over-bar cells, for candidate rows.
 * The text labels hide once the row's container is wide enough to show column headings.
 */
export function SubScores({ scores, className }) {
  return (
    <div className={cn('grid grid-cols-3 gap-3', className)}>
      {PARTS.map(({ key, label }) => {
        const value = scores?.[key];
        return (
          <div key={key} className="min-w-0">
            <div className="flex items-baseline gap-1.5">
              <span className={cn('text-[13px] font-medium tabular-nums', value != null ? 'text-gray-900' : 'text-gray-400')}>
                {value != null ? value : '–'}
              </span>
              <span className="truncate text-[11px] text-gray-600 @4xl:sr-only">{label}</span>
              {value == null && <span className="sr-only">not available yet</span>}
            </div>
            <Meter value={value} className="mt-1.5" />
          </div>
        );
      })}
    </div>
  );
}
