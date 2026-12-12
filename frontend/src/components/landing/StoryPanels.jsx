/**
 * The four product states shown beside the "How it works" steps:
 * posting a job, the shareable link, the candidate's steps, and the scorecard.
 * Static miniatures; all content is sample data.
 */
import { cn } from '@/lib/utils';
import { SAMPLE_JOB, overallScore } from './sampleData';
import ScoreRing from './ScoreRing';
import SubScore from './SubScore';

const label = 'text-[11px] font-semibold uppercase tracking-wider text-gray-600';
const draftedTag = 'rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800 ring-1 ring-emerald-200';

const REQUIREMENTS = [
    '5+ years building web products',
    'React and TypeScript in production',
    'PostgreSQL at scale',
    'Cloud infrastructure on AWS',
];

export function PostPanel() {
    return (
        <div className="space-y-5 p-5 sm:p-6">
            <div>
                <p className={label}>Job title</p>
                <p className="mt-1.5 rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-900">{SAMPLE_JOB.title}</p>
            </div>

            <div>
                <div className="flex items-center justify-between gap-3">
                    <p className={label}>Requirements</p>
                    <span className={draftedTag}>Drafted by AI</span>
                </div>
                <ul className="mt-2 divide-y divide-gray-200 border-y border-gray-200 text-sm text-gray-800">
                    {REQUIREMENTS.map((requirement) => (
                        <li key={requirement} className="flex items-center gap-2.5 py-2">
                            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" aria-hidden="true" />
                            {requirement}
                        </li>
                    ))}
                </ul>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <p className={label}>Assessment</p>
                    <p className="mt-1 text-sm text-gray-800">6 questions, 10 points, 20 minutes</p>
                </div>
                <span className={draftedTag}>Drafted by AI</span>
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-gray-200 pt-4">
                <span className="text-xs text-gray-600">Edit anything before it goes live.</span>
                <span className="rounded-lg bg-gray-900 px-3.5 py-2 text-xs font-semibold text-white">Publish job</span>
            </div>
        </div>
    );
}

const JOURNEY = [
    { title: 'Apply with a resume', detail: 'Name, email and a PDF or DOCX', state: 'Done' },
    { title: 'Online assessment', detail: '6 questions, 20 minutes', state: 'Up next' },
    { title: 'AI interview', detail: '5 questions, opens after the assessment', state: 'Locked' },
];

export function SharePanel() {
    return (
        <div className="space-y-5 p-5 sm:p-6">
            <div>
                <p className={label}>Public link</p>
                <div className="mt-1.5 flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50/60 p-1.5 pl-3">
                    <span className="min-w-0 flex-1 truncate font-mono text-xs text-gray-900">{SAMPLE_JOB.link}</span>
                    <span className="shrink-0 rounded-md bg-emerald-700 px-2.5 py-1.5 text-xs font-semibold text-white">Copy link</span>
                </div>
            </div>

            <div>
                <p className={label}>What the candidate sees</p>
                <ol className="mt-2 divide-y divide-gray-200 border-y border-gray-200">
                    {JOURNEY.map((step, index) => (
                        <li key={step.title} className="flex items-center gap-3 py-3">
                            <span
                                className={cn(
                                    'flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-mono text-xs font-semibold',
                                    index === 0 ? 'bg-emerald-700 text-white' : 'bg-gray-100 text-gray-600'
                                )}
                            >
                                {index + 1}
                            </span>
                            <span className="min-w-0 flex-1">
                                <span className="block text-sm font-medium text-gray-900">{step.title}</span>
                                <span className="block text-xs text-gray-600">{step.detail}</span>
                            </span>
                            <span className={cn('text-xs font-medium', index === 1 ? 'text-emerald-700' : 'text-gray-600')}>{step.state}</span>
                        </li>
                    ))}
                </ol>
            </div>

            <p className="text-xs text-gray-600">Candidates see their progress. Scores and AI notes stay with you.</p>
        </div>
    );
}

const OPTIONS = ['useEffect', 'useMemo', 'useRef', 'useState'];

export function AssessPanel() {
    return (
        <div className="divide-y divide-gray-200">
            <div className="p-5 sm:p-6">
                <div className="flex items-center justify-between gap-3">
                    <p className={label}>Assessment, question 3 of 6</p>
                    <span className="font-mono text-xs tabular-nums text-gray-600">14:32 left</span>
                </div>
                <p className="mt-2 text-sm font-medium text-gray-900">Which hook keeps a computed value between renders?</p>
                <ul className="mt-3 grid grid-cols-2 gap-2 text-sm">
                    {OPTIONS.map((option) => {
                        const chosen = option === 'useMemo';
                        return (
                            <li
                                key={option}
                                className={cn(
                                    'rounded-lg border px-3 py-2 font-mono text-xs',
                                    chosen ? 'border-emerald-400 bg-emerald-50 font-semibold text-emerald-900' : 'border-gray-200 text-gray-700'
                                )}
                            >
                                {option}
                            </li>
                        );
                    })}
                </ul>
            </div>

            <div className="p-5 sm:p-6">
                <p className={label}>AI interview, question 2 of 5</p>
                <div className="mt-3 space-y-2.5 text-sm">
                    <p className="max-w-[92%] rounded-2xl rounded-tl-sm bg-gray-100 px-3.5 py-2.5 text-gray-800">
                        Tell me about a production incident. How did you find the root cause?
                    </p>
                    <p className="ml-auto max-w-[92%] rounded-2xl rounded-tr-sm bg-emerald-700 px-3.5 py-2.5 text-white">
                        Checkout latency tripled after a deploy. I compared traces, found an N+1 query and shipped a fix.
                    </p>
                </div>
            </div>
        </div>
    );
}

const PRIYA = { resume: 91, assessment: 80, interview: 84 };

export function DecidePanel() {
    return (
        <div className="p-5 sm:p-6">
            <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">Interviewed</p>
                    <p className="mt-1 truncate font-display text-xl font-bold text-gray-900">Priya Raman</p>
                    <p className="text-sm text-gray-600">{SAMPLE_JOB.title}</p>
                </div>
                <ScoreRing score={overallScore(PRIYA)} size={84} />
            </div>

            <div className="mt-5 space-y-3">
                <SubScore label="Resume" value={PRIYA.resume} />
                <SubScore label="Assessment" value={PRIYA.assessment} />
                <SubScore label="Interview" value={PRIYA.interview} />
            </div>

            <div className="mt-5 border-t border-gray-200 pt-4">
                <p className={label}>Evidence</p>
                <p className="mt-1.5 text-[13px] leading-relaxed text-gray-700">
                    Requirement &ldquo;PostgreSQL at scale&rdquo; matched to: &ldquo;GraphQL APIs on PostgreSQL for the checkout service&rdquo;.
                </p>
            </div>

            <div className="mt-5 flex gap-2">
                <span className="rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white">Shortlist</span>
                <span className="rounded-lg border border-gray-300 px-3.5 py-2 text-xs font-semibold text-gray-700">Reject</span>
            </div>
        </div>
    );
}
