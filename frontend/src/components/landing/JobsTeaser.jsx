/**
 * A short strip that shows what the public job board looks like.
 * The rows are static samples and are labelled as such; nothing is fetched
 * here. The real board lives at /jobs.
 */
import { cn } from '@/lib/utils';
import Reveal from './Reveal';
import { ArrowLink } from './Buttons';

const ROWS = [
    { title: 'Senior Full-Stack Engineer', company: 'Northwind', place: 'Remote', type: 'Full-time', source: null },
    { title: 'Product Designer', company: 'Fabrikam', place: 'Remote, Europe', type: 'Full-time', source: 'Remotive' },
    { title: 'Backend Engineer, Python', company: 'Contoso', place: 'Berlin', type: 'Full-time', source: 'Arbeitnow' },
    { title: 'Customer Support Specialist', company: 'Tailspin', place: 'Worldwide', type: 'Contract', source: 'Himalayas' },
];

const SOURCES = 'Remotive, Arbeitnow, Jobicy, Himalayas and Remote OK';

export default function JobsTeaser() {
    return (
        <section id="jobs" className="scroll-mt-24 px-6 pb-24 sm:pb-28" aria-labelledby="jobs-title">
            <Reveal className="mx-auto max-w-6xl">
                <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
                    <div className="max-w-xl">
                        <p className="text-xs font-medium uppercase tracking-[0.18em] text-emerald-700">Job board</p>
                        <h2 id="jobs-title" className="mt-4 font-display font-light tracking-[-0.045em] text-[2rem] leading-[1.08] text-gray-900 sm:text-4xl">
                            Hirevexa jobs, next to <em className="accent-serif text-emerald-700">live listings</em>
                        </h2>
                    </div>
                    <ArrowLink to="/jobs" className="shrink-0">Browse jobs</ArrowLink>
                </div>

                <ul className="mt-10 divide-y divide-gray-200 border-y border-gray-200" aria-label="Sample job listings">
                    {ROWS.map((row) => (
                        <li key={row.title} className="grid gap-x-6 gap-y-1 py-4 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_auto] sm:items-center">
                            <p className="min-w-0">
                                <span className="block truncate text-[15px] font-semibold text-gray-900">{row.title}</span>
                                <span className="block text-sm text-gray-600">{row.company}</span>
                            </p>
                            <p className="text-sm text-gray-600">
                                {row.place} <span className="text-gray-300" aria-hidden="true">/</span> {row.type}
                            </p>
                            <p
                                className={cn(
                                    'text-sm sm:w-36 sm:text-right',
                                    row.source ? 'text-gray-600' : 'font-semibold text-emerald-700'
                                )}
                            >
                                {row.source ? `via ${row.source}` : 'On Hirevexa'}
                            </p>
                        </li>
                    ))}
                </ul>

                <p className="mt-4 max-w-3xl text-sm leading-relaxed text-gray-600">
                    Sample rows. On the board, live listings come from {SOURCES}. Each one names and links its source,
                    and applying takes you to the original posting.
                </p>
            </Reveal>
        </section>
    );
}
