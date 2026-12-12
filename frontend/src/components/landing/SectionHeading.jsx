/** Eyebrow, title and optional lead paragraph that open a landing section. */
import { cn } from '@/lib/utils';
import Reveal from './Reveal';

export default function SectionHeading({ eyebrow, title, body, align = 'center' }) {
    return (
        <Reveal className={cn('max-w-2xl', align === 'center' && 'mx-auto text-center')}>
            <p className="text-sm font-semibold uppercase tracking-[0.14em] text-emerald-700">{eyebrow}</p>
            <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-gray-900 sm:text-5xl sm:leading-[1.08]">
                {title}
            </h2>
            {body && <p className="mt-4 text-lg leading-relaxed text-gray-600">{body}</p>}
        </Reveal>
    );
}
