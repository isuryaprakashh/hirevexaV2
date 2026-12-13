/**
 * "For companies / For candidates": two columns split by a single hairline,
 * each a short list of what that audience gets and where to start.
 */
import SectionHeading from './SectionHeading';
import Reveal from './Reveal';
import { ArrowLink, PrimaryLink, SecondaryLink } from './Buttons';

const COMPANIES = [
    ['Post in minutes', 'Paste a job description. Requirements and an assessment are drafted for you to edit.'],
    ['One link to share', 'Candidates apply, take the assessment and do the interview from the same place.'],
    ['A pipeline per job', 'Applied, assessed, interviewed, shortlisted. Move people forward as you decide.'],
    ['One scorecard per candidate', 'Resume, assessment and interview scores, each with the evidence behind it.'],
];

const CANDIDATES = [
    ['One board', 'Jobs posted on Hirevexa next to live listings from open job boards, each credited to its source.'],
    ['Check your fit, free', 'Upload a resume against any job to see matched skills, gaps and the evidence. No account needed.'],
    ['Your resume stays yours', 'A fit check is processed in memory and not stored.'],
    ['Apply once, finish in one place', 'Application, assessment and interview all live behind the link you were sent.'],
];

function Column({ eyebrow, title, items, children }) {
    return (
        <Reveal className="py-12 lg:px-12 lg:py-14 lg:first:pl-0 lg:last:pr-0">
            <p className="text-sm font-semibold uppercase tracking-[0.14em] text-emerald-700">{eyebrow}</p>
            <h3 className="mt-3 font-display text-2xl font-light tracking-[-0.035em] text-gray-900 sm:text-3xl">{title}</h3>
            <dl className="mt-8 divide-y divide-gray-200 border-y border-gray-200">
                {items.map(([term, detail]) => (
                    <div key={term} className="grid gap-x-6 gap-y-1 py-4 sm:grid-cols-[11rem_1fr]">
                        <dt className="text-[15px] font-semibold text-gray-900">{term}</dt>
                        <dd className="text-[15px] leading-relaxed text-gray-600">{detail}</dd>
                    </div>
                ))}
            </dl>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">{children}</div>
        </Reveal>
    );
}

export default function Audiences() {
    return (
        <section id="audiences" className="scroll-mt-24 px-6 py-24 sm:py-28" aria-labelledby="audiences-title">
            <div className="mx-auto max-w-6xl">
                <SectionHeading
                    eyebrow="Who it is for"
                    title={<span id="audiences-title">Two <em className="accent-serif text-emerald-700">sides</em> of the same link</span>}
                    body="Hirevexa is built for the people hiring and the people applying."
                />

                <div className="mt-14 grid grid-cols-1 divide-y divide-gray-200 border-y border-gray-200 lg:grid-cols-2 lg:divide-x lg:divide-y-0">
                    <Column eyebrow="For companies" title="Run the whole loop from one place" items={COMPANIES}>
                        <PrimaryLink to="/signup">Get started</PrimaryLink>
                        <ArrowLink to="/demo">Live demo</ArrowLink>
                    </Column>
                    <Column eyebrow="For candidates" title="Find a role and know where you stand" items={CANDIDATES}>
                        <SecondaryLink to="/jobs">Browse jobs</SecondaryLink>
                        <ArrowLink to="/resume-score">Score my resume</ArrowLink>
                    </Column>
                </div>
            </div>
        </section>
    );
}
