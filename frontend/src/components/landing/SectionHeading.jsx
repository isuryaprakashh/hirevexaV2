/** Eyebrow, title and optional lead paragraph that open a landing section. */
import { cn } from '@/lib/utils';
import Reveal from './Reveal';

export default function SectionHeading({ eyebrow, title, body, align = 'center' }) {
    return (
        <Reveal className={cn('max-w-2xl', align === 'center' && 'mx-auto text-center')}>
            <p className="text-xs font-medium uppercase tracking-[0.18em] text-emerald-700">{eyebrow}</p>
            <h2 className="mt-4 font-display font-light tracking-[-0.045em] text-[2rem] leading-[1.08] text-gray-900 sm:text-5xl sm:leading-[1.05]">
                {title}
            </h2>
            {body && <p className="mt-5 text-lg font-light leading-relaxed text-gray-600">{body}</p>}
        </Reveal>
    );
}
