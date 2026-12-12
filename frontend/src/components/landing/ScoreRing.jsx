/** Circular gauge for a 0-100 score. Pass `null` while the score is pending. */
import { motion, useReducedMotion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { EASE } from './constants';

export default function ScoreRing({ score, label = 'overall', size = 96, stroke = 7, className }) {
    const reduceMotion = useReducedMotion();
    const radius = (size - stroke) / 2;
    const circumference = 2 * Math.PI * radius;
    const offset = circumference * (1 - (score ?? 0) / 100);

    return (
        <div
            className={cn('relative shrink-0', className)}
            style={{ width: size, height: size }}
            role="img"
            aria-label={score == null ? `${label} score pending` : `${label} score ${score} out of 100`}
        >
            <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
                <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#e5e7eb" strokeWidth={stroke} />
                <motion.circle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="none"
                    stroke="#059669"
                    strokeWidth={stroke}
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    initial={reduceMotion ? false : { strokeDashoffset: circumference }}
                    animate={{ strokeDashoffset: offset }}
                    transition={{ duration: reduceMotion ? 0 : 0.9, ease: EASE }}
                />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center" aria-hidden="true">
                <span className="font-display text-2xl font-bold leading-none text-gray-900">{score ?? '--'}</span>
                <span className="mt-1 text-[10px] font-medium uppercase tracking-wider text-gray-500">{label}</span>
            </div>
        </div>
    );
}
