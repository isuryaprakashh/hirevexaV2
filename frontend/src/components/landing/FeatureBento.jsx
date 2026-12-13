/**
 * Landing "bento" grid: six feature cards, each with a small working visual
 * instead of an icon. Two are interactive: the scorecard (pick a score to see
 * its evidence) and the engine switch (local or cloud).
 * All content is sample data.
 */
import { useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { EASE, IN_VIEW } from './constants';
import { SAMPLE_JOB, STAGES, overallScore } from './sampleData';
import Reveal from './Reveal';
import ScoreRing from './ScoreRing';

function BentoCard({ className, title, body, children, dark = false }) {
    return (
        <Reveal
            as="article"
            className={cn(
                'flex flex-col overflow-hidden rounded-[1.75rem] border p-6 sm:p-8',
                dark ? 'border-emerald-900 bg-emerald-950 text-white' : 'border-gray-200/70 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03),0_12px_32px_-20px_rgba(0,0,0,0.12)]',
                className
            )}
        >
            <h3 className={cn('font-display text-xl font-normal tracking-[-0.025em]', dark ? 'text-white' : 'text-gray-900')}>{title}</h3>
            <p className={cn('mt-2 max-w-md text-[15px] leading-relaxed', dark ? 'text-emerald-100/80' : 'text-gray-600')}>{body}</p>
            <div className="mt-6 flex flex-1 flex-col justify-end">{children}</div>
        </Reveal>
    );
}

// --- 1. AI-drafted assessment ---------------------------------------------

const QUESTIONS = [
    { type: 'Multiple choice', skill: 'React', prompt: 'Which hook keeps a computed value between renders?', points: '1 pt' },
    { type: 'Multiple choice', skill: 'PostgreSQL', prompt: 'Which index suits a range query on a timestamp?', points: '1 pt' },
    { type: 'Short answer', skill: 'System design', prompt: 'How would you keep a product cache fresh?', points: '3 pts' },
];

function AssessmentVisual() {
    return (
        <div>
            <ul className="divide-y divide-gray-200 border-y border-gray-200">
                {QUESTIONS.map((question) => (
                    <li key={question.prompt} className="flex items-start justify-between gap-4 py-3">
                        <span className="min-w-0">
                            <span className="block text-xs text-gray-600">
                                {question.type} <span className="text-gray-300" aria-hidden="true">/</span> {question.skill}
                            </span>
                            <span className="mt-0.5 block text-sm font-medium text-gray-900">{question.prompt}</span>
                        </span>
                        <span className="shrink-0 font-mono text-xs tabular-nums text-gray-600">{question.points}</span>
                    </li>
                ))}
            </ul>
            <p className="mt-3 text-xs text-gray-600">3 of 6 questions shown. 20 minute limit. Every question is yours to edit.</p>
        </div>
    );
}

// --- 2. One-link journey ----------------------------------------------------

const JOURNEY = ['Apply', 'Assessment', 'Interview'];

function JourneyVisual() {
    return (
        <div>
            <p className="truncate rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 font-mono text-xs text-gray-800">{SAMPLE_JOB.link}</p>
            <ol className="mt-5 grid grid-cols-3">
                {JOURNEY.map((step, index) => (
                    <li key={step} className="relative text-center">
                        {index > 0 && (
                            <span
                                className={cn('absolute right-1/2 top-3.5 h-px w-full', index === 1 ? 'bg-emerald-500' : 'bg-gray-200')}
                                aria-hidden="true"
                            />
                        )}
                        <span
                            className={cn(
                                'relative mx-auto flex h-7 w-7 items-center justify-center rounded-full font-mono text-xs font-semibold',
                                index === 0 && 'bg-emerald-700 text-white',
                                index === 1 && 'bg-white text-emerald-800 ring-2 ring-emerald-600',
                                index === 2 && 'bg-white text-gray-600 ring-1 ring-gray-300'
                            )}
                        >
                            {index + 1}
                        </span>
                        <span className="mt-2 block text-sm font-medium text-gray-900">{step}</span>
                        <span className="block text-xs text-gray-600">{['Done', 'Up next', 'Locked'][index]}</span>
                    </li>
                ))}
            </ol>
        </div>
    );
}

// --- 3. Scorecard with evidence (interactive) -----------------------------

const SCORES = { resume: 91, assessment: 80, interview: 84 };

const PARTS = [
    {
        id: 'resume',
        label: 'Resume',
        evidence: [
            { claim: 'PostgreSQL at scale', proof: '"GraphQL APIs on PostgreSQL for the checkout service"', value: 88 },
            { claim: 'React and TypeScript', proof: '"Design system used by six product teams"', value: 92 },
            { claim: 'Kubernetes', proof: 'Listed as "familiar" only', value: 41 },
        ],
        unit: 'similarity',
    },
    {
        id: 'assessment',
        label: 'Assessment',
        evidence: [
            { claim: 'React, multiple choice', proof: 'Correct', value: 100 },
            { claim: 'PostgreSQL, multiple choice', proof: 'Correct', value: 100 },
            { claim: 'System design, short answer', proof: 'Covers expiry. Misses invalidation on write.', value: 33 },
        ],
        unit: 'points earned',
    },
    {
        id: 'interview',
        label: 'Interview',
        evidence: [
            { claim: 'Production incident', proof: 'Clear method and a measurable outcome.', value: 90 },
            { claim: 'Leading a migration', proof: 'Good on sequencing. Light on rollback plans.', value: 80 },
            { claim: 'Disagreeing with a decision', proof: 'Specific example, calm reasoning.', value: 80 },
        ],
        unit: 'answer rating',
    },
];

function ScorecardVisual() {
    const reduceMotion = useReducedMotion();
    const [activeId, setActiveId] = useState(PARTS[0].id);
    const active = PARTS.find((part) => part.id === activeId);

    return (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-start">
            <div className="flex items-center gap-4 sm:flex-col sm:items-start">
                <ScoreRing score={overallScore(SCORES)} size={96} />
                <p className="max-w-[11rem] text-xs leading-relaxed text-gray-600">
                    Resume 40, assessment 30, interview 30. A missing part is left out, not guessed.
                </p>
            </div>

            <div className="min-w-0">
                <div className="flex flex-wrap gap-2" role="group" aria-label="Show the evidence behind a score">
                    {PARTS.map((part) => {
                        const selected = part.id === activeId;
                        return (
                            <button
                                key={part.id}
                                type="button"
                                onClick={() => setActiveId(part.id)}
                                aria-pressed={selected}
                                className={cn(
                                    'rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors',
                                    selected ? 'bg-emerald-700 text-white' : 'bg-gray-100 text-gray-700 hover:bg-emerald-50 hover:text-emerald-800'
                                )}
                            >
                                {part.label}
                                <span className={cn('ml-2 font-mono text-xs tabular-nums', selected ? 'text-emerald-100' : 'text-gray-600')}>
                                    {SCORES[part.id]}
                                </span>
                            </button>
                        );
                    })}
                </div>

                <div className="mt-4 min-h-[12.5rem]" aria-live="polite">
                    <AnimatePresence mode="wait" initial={false}>
                        <motion.div
                            key={active.id}
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: reduceMotion ? 0 : 0.18 }}
                        >
                            <ul className="divide-y divide-gray-200 border-y border-gray-200">
                                {active.evidence.map((row) => (
                                    <li key={row.claim} className="grid grid-cols-[1fr_auto] items-center gap-x-4 py-2.5">
                                        <span className="min-w-0">
                                            <span className="block text-sm font-medium text-gray-900">{row.claim}</span>
                                            <span className="block text-[13px] text-gray-600">{row.proof}</span>
                                        </span>
                                        <span className="h-1 w-14 overflow-hidden rounded-full bg-gray-100" aria-hidden="true">
                                            <motion.span
                                                className={cn('block h-full origin-left rounded-full', row.value >= 60 ? 'bg-emerald-500' : 'bg-gray-400')}
                                                initial={{ scaleX: 0 }}
                                                animate={{ scaleX: row.value / 100 }}
                                                transition={{ duration: 0.6, ease: EASE }}
                                            />
                                        </span>
                                    </li>
                                ))}
                            </ul>
                            <p className="mt-2 text-xs text-gray-600">Bars show {active.unit}.</p>
                        </motion.div>
                    </AnimatePresence>
                </div>
            </div>
        </div>
    );
}

// --- 4. Pipeline --------------------------------------------------------------

const STAGE_COUNTS = [4, 3, 3, 1];
const MAX_COUNT = Math.max(...STAGE_COUNTS);

function PipelineVisual() {
    return (
        <dl className="divide-y divide-gray-200 border-y border-gray-200">
            {STAGES.map((stage, index) => (
                <div key={stage.id} className="grid grid-cols-[6.5rem_1fr_auto] items-center gap-3 py-3">
                    <dt className="text-sm text-gray-700">{stage.label}</dt>
                    <span className="h-1 overflow-hidden rounded-full bg-gray-100" aria-hidden="true">
                        <motion.span
                            className="block h-full origin-left rounded-full bg-emerald-500"
                            initial={{ scaleX: 0 }}
                            whileInView={{ scaleX: STAGE_COUNTS[index] / MAX_COUNT }}
                            viewport={IN_VIEW}
                            transition={{ duration: 0.7, delay: index * 0.08, ease: EASE }}
                        />
                    </span>
                    <dd className="w-4 text-right font-mono text-sm font-semibold tabular-nums text-gray-900">{STAGE_COUNTS[index]}</dd>
                </div>
            ))}
        </dl>
    );
}

// --- 5. AI interview --------------------------------------------------------

function InterviewVisual() {
    return (
        <div className="space-y-3 text-sm">
            <p className="max-w-[92%] rounded-2xl rounded-tl-sm bg-white/10 px-4 py-3 text-emerald-50">
                Tell me about a production incident. How did you find the root cause?
            </p>
            <p className="ml-auto max-w-[92%] rounded-2xl rounded-tr-sm bg-emerald-400 px-4 py-3 text-emerald-950">
                Checkout latency tripled after a deploy. I compared traces, found an N+1 query and shipped a fix within the hour.
            </p>
            <div className="flex items-center gap-4 rounded-2xl border border-white/15 bg-white/5 px-4 py-3">
                <span className="font-display text-3xl font-bold leading-none text-emerald-300">
                    9<span className="text-base font-medium text-white/70">/10</span>
                </span>
                <span className="text-[13px] leading-snug text-emerald-100/90">
                    Clear method and a measurable outcome. Could add what was done to prevent a repeat.
                </span>
            </div>
        </div>
    );
}

// --- 6. Local or cloud (interactive) ----------------------------------------

const ENGINES = [
    { id: 'local', label: 'Local (Ollama)', target: 'Your machine', note: 'Default. Scoring, assessments and interviews run on your own hardware. No API key needed.' },
    { id: 'cloud', label: 'Cloud (Gemini)', target: 'Google API', note: 'Optional. Add a Gemini key for a larger language model. Embeddings can still stay local.' },
];

function EngineVisual() {
    const reduceMotion = useReducedMotion();
    const [engineId, setEngineId] = useState('local');
    const engine = ENGINES.find((option) => option.id === engineId);
    const local = engineId === 'local';

    return (
        <div>
            <div className="inline-flex rounded-full bg-gray-100 p-1" role="group" aria-label="AI engine">
                {ENGINES.map((option) => {
                    const selected = option.id === engineId;
                    return (
                        <button
                            key={option.id}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => setEngineId(option.id)}
                            className="relative rounded-full px-4 py-1.5 text-sm font-medium"
                        >
                            {selected && (
                                <motion.span
                                    layoutId="engine-pill"
                                    className="absolute inset-0 rounded-full bg-white shadow-sm ring-1 ring-gray-200"
                                    transition={{ type: 'spring', stiffness: 400, damping: 36 }}
                                />
                            )}
                            <span className={cn('relative', selected ? 'text-gray-900' : 'text-gray-600')}>{option.label}</span>
                        </button>
                    );
                })}
            </div>

            <div className="mt-5 flex items-center gap-3 text-sm">
                <span className="rounded-xl bg-gray-50 px-3 py-2 font-medium text-gray-900 ring-1 ring-gray-200">Resume</span>
                <span className="relative h-px flex-1 bg-gray-200" aria-hidden="true">
                    {!reduceMotion && (
                        <motion.span
                            key={engineId}
                            className="absolute inset-x-0 -top-[3px] block"
                            initial={{ x: '0%', opacity: 0 }}
                            animate={{ x: '100%', opacity: [0, 1, 1, 0] }}
                            transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
                        >
                            <span className={cn('block h-[7px] w-[7px] rounded-full', local ? 'bg-emerald-500' : 'bg-gray-500')} />
                        </motion.span>
                    )}
                </span>
                <span
                    className={cn(
                        'rounded-xl px-3 py-2 font-medium ring-1',
                        local ? 'bg-emerald-50 text-emerald-800 ring-emerald-200' : 'bg-gray-50 text-gray-800 ring-gray-300'
                    )}
                >
                    {engine.target}
                </span>
            </div>

            <p className="mt-4 min-h-[2.75rem] text-sm leading-relaxed text-gray-600" aria-live="polite">{engine.note}</p>
        </div>
    );
}

// --- Grid -------------------------------------------------------------------

export default function FeatureBento() {
    return (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-6">
            <BentoCard
                className="md:col-span-3"
                title="An assessment, drafted for you"
                body="Hirevexa reads the job description and drafts requirements and a timed assessment: multiple choice and short answers, each tied to a skill."
            >
                <AssessmentVisual />
            </BentoCard>

            <BentoCard
                className="md:col-span-3"
                title="One link for the candidate"
                body="Apply, assessment and interview live behind the same link. Candidates see their progress, never their scores."
            >
                <JourneyVisual />
            </BentoCard>

            <BentoCard
                className="md:col-span-4"
                title="A scorecard that shows its work"
                body="One overall score per candidate, built from three parts. Pick a part to see what it is based on:"
            >
                <ScorecardVisual />
            </BentoCard>

            <BentoCard
                className="md:col-span-2"
                title="A pipeline for every job"
                body="See where each candidate stands and move them forward, or add a resume by hand."
            >
                <PipelineVisual />
            </BentoCard>

            <BentoCard
                dark
                className="md:col-span-3"
                title="The first interview, already done"
                body="The AI asks role-specific questions, the candidate answers in their own time, and every answer comes back rated with written feedback."
            >
                <InterviewVisual />
            </BentoCard>

            <BentoCard
                className="md:col-span-3"
                title="Local by default"
                body="A resume is personal data. You decide whether it ever leaves your network."
            >
                <EngineVisual />
            </BentoCard>
        </div>
    );
}
