/** One labelled sub-score with a bar. `value` is 0-100, or null while pending. */
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { EASE } from './constants';

export default function SubScore({ label, value, className }) {
    return (
        <div className={className}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="text-gray-600">{label}</span>
                <span className={cn('font-mono text-xs tabular-nums', value == null ? 'text-gray-500' : 'font-semibold text-gray-900')}>
                    {value ?? 'Pending'}
                </span>
            </div>
            <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-gray-100" aria-hidden="true">
                <motion.div
                    className="h-full origin-left rounded-full bg-emerald-500"
                    initial={false}
                    animate={{ scaleX: (value ?? 0) / 100 }}
                    transition={{ duration: 0.7, ease: EASE }}
                />
            </div>
        </div>
    );
}
