/**
 * Landing hero: a live miniature of one job's pipeline inside a browser frame.
 *
 * Candidates move through Applied, Assessed, Interviewed and Shortlisted on
 * their own, and the scorecard beside the board follows whoever moved last
 * until a visitor picks someone. The frame starts tilted back and settles flat
 * on scroll; three cards float around it and drift with the pointer.
 * With reduced motion the board is static and nothing drifts.
 * All names and numbers are sample data.
 */
import { useEffect, useRef, useState } from 'react';
import {
    motion,
    AnimatePresence,
    LayoutGroup,
    useInView,
    useMotionValue,
    useReducedMotion,
    useScroll,
    useSpring,
    useTransform,
} from 'framer-motion';
import { cn } from '@/lib/utils';
import { EASE } from './constants';
import { SAMPLE_JOB, STAGES, initials, overallScore } from './sampleData';
import BrowserFrame from './BrowserFrame';
import ScoreRing from './ScoreRing';
import SubScore from './SubScore';

/** `evidence` holds one line per part: resume, assessment, interview. */
const CANDIDATES = [
    {
        id: 'priya',
        name: 'Priya Raman',
        scores: { resume: 91, assessment: 80, interview: 84 },
        evidence: [
            'Requirement "PostgreSQL at scale" matched to: "GraphQL APIs on PostgreSQL for the checkout service".',
            '8 of 10 points. Lost marks on the cache invalidation question.',
            'Incident answer rated 9 of 10: clear method and a measurable outcome.',
        ],
    },
    {
        id: 'marcus',
        name: 'Marcus Oyelaran',
        scores: { resume: 84, assessment: 90, interview: 78 },
        evidence: [
            'Requirement "Cloud infrastructure" matched to: "Migrated services to ECS and RDS".',
            '9 of 10 points. Strongest on system design.',
            'Deep on infrastructure. Frontend answers were short on detail.',
        ],
    },
    {
        id: 'elena',
        name: 'Elena Kowalczyk',
        scores: { resume: 73, assessment: 70, interview: 81 },
        evidence: [
            'Requirement "React and TypeScript" matched to: "Design system used by six product teams".',
            '7 of 10 points. Missed both database questions.',
            'Explains trade-offs clearly. Backend examples were small services.',
        ],
    },
    {
        id: 'daniel',
        name: 'Daniel Achterberg',
        scores: { resume: 66, assessment: 72, interview: null },
        evidence: [
            'Requirement "REST APIs" matched to: "Ten years of service work in Java".',
            '7 of 10 points. React questions answered from first principles.',
            null,
        ],
    },
    {
        id: 'aisha',
        name: 'Aisha Bello',
        scores: { resume: 48, assessment: null, interview: null },
        evidence: ['No passage supports "5+ years of experience".', null, null],
    },
];

const EVIDENCE_LABELS = ['From the resume', 'From the assessment', 'From the interview'];

/** Each frame is the stage index of every candidate, and who just moved. */
const FRAMES = [
    { stages: { priya: 2, marcus: 1, elena: 1, daniel: 0, aisha: 0 }, focus: 'priya', hold: 2800 },
    { stages: { priya: 2, marcus: 1, elena: 1, daniel: 1, aisha: 0 }, focus: 'daniel', hold: 2800 },
    { stages: { priya: 2, marcus: 2, elena: 1, daniel: 1, aisha: 0 }, focus: 'marcus', hold: 2800 },
    { stages: { priya: 3, marcus: 2, elena: 1, daniel: 1, aisha: 0 }, focus: 'priya', hold: 3200 },
    { stages: { priya: 3, marcus: 2, elena: 2, daniel: 1, aisha: 0 }, focus: 'elena', hold: 4400 },
];

/** Frame shown when nothing animates: one person in every column. */
const STATIC_FRAME = 3;

/** A score only exists once the candidate has finished that step. */
function scoresAtStage(candidate, stage) {
    return {
        resume: candidate.scores.resume,
        assessment: stage >= 1 ? candidate.scores.assessment : null,
        interview: stage >= 2 ? candidate.scores.interview : null,
    };
}

function FloatingCard({ className, delay = 0, depth = 1, pointer, children }) {
    const reduceMotion = useReducedMotion();
    const x = useTransform(pointer.x, (value) => value * 14 * depth);
    const y = useTransform(pointer.y, (value) => value * 10 * depth);
    return (
        <motion.div style={{ x, y }} className={cn('absolute z-20 hidden xl:block', className)} aria-hidden="true">
            <motion.div
                initial={reduceMotion ? false : { opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.9 + delay, ease: EASE }}
            >
                <motion.div
                    animate={reduceMotion ? undefined : { y: [0, -6, 0] }}
                    transition={{ duration: 6 + delay * 2, repeat: Infinity, ease: 'easeInOut' }}
                    className="rounded-2xl border border-gray-200 bg-white/95 p-4 text-left shadow-[0_20px_50px_-24px_rgba(6,78,59,0.35)] backdrop-blur"
                >
                    {children}
                </motion.div>
            </motion.div>
        </motion.div>
    );
}

function CandidateChip({ candidate, overall, active, onSelect }) {
    return (
        <motion.li
            layout
            layoutId={`chip-${candidate.id}`}
            transition={{ type: 'spring', stiffness: 260, damping: 32 }}
        >
            <button
                type="button"
                onClick={onSelect}
                aria-pressed={active}
                aria-label={`${candidate.name}, overall score ${overall}`}
                className={cn(
                    'flex w-full items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition-colors',
                    active ? 'border-emerald-300 bg-emerald-50' : 'border-gray-200 bg-white hover:border-gray-300'
                )}
            >
                <span
                    className={cn(
                        'flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold',
                        active ? 'bg-emerald-700 text-white' : 'bg-gray-100 text-gray-600'
                    )}
                >
                    {initials(candidate.name)}
                </span>
                <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-gray-900">
                    {candidate.name.split(' ')[0]}
                </span>
                <span className="font-mono text-xs font-semibold tabular-nums text-gray-700">{overall}</span>
            </button>
        </motion.li>
    );
}

export default function HeroPreview() {
    const reduceMotion = useReducedMotion();
    const containerRef = useRef(null);
    const onScreen = useInView(containerRef, { margin: '0px 0px -20% 0px' });
    const [frameIndex, setFrameIndex] = useState(reduceMotion ? STATIC_FRAME : 0);
    const [pickedId, setPickedId] = useState(null);

    // Tilt back at the top of the page, flat once scrolled into view.
    const { scrollYProgress } = useScroll({ target: containerRef, offset: ['start end', 'start 0.25'] });
    const rotateX = useTransform(scrollYProgress, [0, 1], reduceMotion ? [0, 0] : [14, 0]);
    const scale = useTransform(scrollYProgress, [0, 1], reduceMotion ? [1, 1] : [0.95, 1]);

    // Pointer position, -0.5..0.5, smoothed.
    const rawX = useMotionValue(0);
    const rawY = useMotionValue(0);
    const pointer = {
        x: useSpring(rawX, { stiffness: 60, damping: 18 }),
        y: useSpring(rawY, { stiffness: 60, damping: 18 }),
    };

    const handlePointerMove = (event) => {
        if (reduceMotion) return;
        const rect = event.currentTarget.getBoundingClientRect();
        rawX.set((event.clientX - rect.left) / rect.width - 0.5);
        rawY.set((event.clientY - rect.top) / rect.height - 0.5);
    };

    const handlePointerLeave = () => {
        rawX.set(0);
        rawY.set(0);
    };

    // Advance the pipeline while the preview is on screen.
    useEffect(() => {
        if (reduceMotion || !onScreen) return undefined;
        const timer = setTimeout(
            () => setFrameIndex((current) => (current + 1) % FRAMES.length),
            FRAMES[frameIndex].hold
        );
        return () => clearTimeout(timer);
    }, [frameIndex, onScreen, reduceMotion]);

    const frame = FRAMES[frameIndex];
    const selectedId = pickedId ?? frame.focus;
    const selected = CANDIDATES.find((candidate) => candidate.id === selectedId);
    const selectedStage = frame.stages[selected.id];
    const selectedScores = scoresAtStage(selected, selectedStage);
    const evidenceIndex = Math.min(selectedStage, 2);

    return (
        <div
            ref={containerRef}
            onPointerMove={handlePointerMove}
            onPointerLeave={handlePointerLeave}
            className="relative mx-auto mt-16 max-w-5xl sm:mt-20"
            style={{ perspective: 1400 }}
            role="group"
            aria-label="Product preview with sample data"
        >
            {/* Glow under the frame */}
            <div
                className="pointer-events-none absolute inset-x-10 -bottom-10 top-10 rounded-[3rem] bg-emerald-200/50 blur-3xl"
                aria-hidden="true"
            />

            <FloatingCard className="-left-24 bottom-16 w-56" delay={0} depth={1.2} pointer={pointer}>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">One link</p>
                <p className="mt-2 truncate rounded-md bg-gray-50 px-2 py-1.5 font-mono text-[11px] text-gray-700 ring-1 ring-gray-200">
                    {SAMPLE_JOB.link}
                </p>
                <p className="mt-2 text-xs text-gray-600">Apply, assessment and interview.</p>
            </FloatingCard>

            <FloatingCard className="-right-24 -top-12 w-56" delay={0.15} depth={1.6} pointer={pointer}>
                <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-emerald-500" />
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-600">AI interview</p>
                </div>
                <p className="mt-2 text-sm font-medium text-gray-900">Question 3 of 5 answered</p>
                <div className="mt-3 flex items-end justify-between">
                    <span className="text-xs text-gray-600">Last answer</span>
                    <span className="font-display text-2xl font-bold leading-none text-emerald-700">
                        9<span className="text-sm font-medium text-gray-500">/10</span>
                    </span>
                </div>
            </FloatingCard>

            <FloatingCard className="-bottom-14 left-[32%] w-64" delay={0.3} depth={0.9} pointer={pointer}>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">Evidence</p>
                <p className="mt-1.5 text-xs text-gray-600">Requirement: PostgreSQL at scale</p>
                <p className="mt-1 text-sm font-medium leading-snug text-gray-900">
                    &ldquo;GraphQL APIs on PostgreSQL for the checkout service&rdquo;
                </p>
            </FloatingCard>

            <motion.div
                style={{ rotateX, scale, transformOrigin: 'center top' }}
                initial={reduceMotion ? false : { opacity: 0, y: 40 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.8, delay: 0.5, ease: EASE }}
                className="relative z-10 rounded-2xl shadow-[0_40px_100px_-30px_rgba(6,78,59,0.45)]"
            >
                <BrowserFrame address="hirevexa / jobs / senior-full-stack-engineer">
                    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_18.5rem]">
                        {/* Pipeline */}
                        <div className="flex min-w-0 flex-col border-b border-gray-200 lg:border-b-0 lg:border-r">
                            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3.5 sm:px-5">
                                <p className="font-display text-base font-bold text-gray-900">{SAMPLE_JOB.title}</p>
                                <p className="text-xs text-gray-600">
                                    <span className="font-semibold text-emerald-700">Open</span>
                                    <span className="mx-1.5 text-gray-300" aria-hidden="true">/</span>
                                    {CANDIDATES.length} candidates
                                </p>
                            </div>

                            <LayoutGroup id="hero-pipeline">
                                <div className="grid flex-1 grid-cols-2 gap-px border-t border-gray-200 bg-gray-200 sm:grid-cols-4">
                                    {STAGES.map((stage, stageIndex) => {
                                        const people = CANDIDATES.filter((candidate) => frame.stages[candidate.id] === stageIndex);
                                        return (
                                            <div key={stage.id} className="min-h-[9.25rem] bg-white p-3">
                                                <p className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-gray-600">
                                                    {stage.label}
                                                    <span className="font-mono font-medium tabular-nums text-gray-500">{people.length}</span>
                                                </p>
                                                <ul className="mt-2.5 space-y-1.5">
                                                    {people.map((candidate) => (
                                                        <CandidateChip
                                                            key={candidate.id}
                                                            candidate={candidate}
                                                            overall={overallScore(scoresAtStage(candidate, stageIndex))}
                                                            active={candidate.id === selectedId}
                                                            onSelect={() => setPickedId(candidate.id)}
                                                        />
                                                    ))}
                                                </ul>
                                            </div>
                                        );
                                    })}
                                </div>
                            </LayoutGroup>
                        </div>

                        {/* Scorecard */}
                        <div className="p-5 lg:min-h-[19.5rem]">
                            <AnimatePresence mode="wait" initial={false}>
                                <motion.div
                                    key={selected.id}
                                    initial={{ opacity: 0 }}
                                    animate={{ opacity: 1 }}
                                    exit={{ opacity: 0 }}
                                    transition={{ duration: reduceMotion ? 0 : 0.18 }}
                                >
                                    <div className="flex items-center justify-between gap-4">
                                        <div className="min-w-0">
                                            <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                                                {STAGES[selectedStage].label}
                                            </p>
                                            <p className="mt-1 truncate font-display text-lg font-bold text-gray-900">{selected.name}</p>
                                        </div>
                                        <ScoreRing score={overallScore(selectedScores)} size={76} stroke={6} />
                                    </div>

                                    <div className="mt-5 space-y-3">
                                        <SubScore label="Resume" value={selectedScores.resume} />
                                        <SubScore label="Assessment" value={selectedScores.assessment} />
                                        <SubScore label="Interview" value={selectedScores.interview} />
                                    </div>

                                    <div className="mt-5 border-t border-gray-200 pt-4">
                                        <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-600">
                                            {EVIDENCE_LABELS[evidenceIndex]}
                                        </p>
                                        <p className="mt-1.5 text-[13px] leading-relaxed text-gray-700">
                                            {selected.evidence[evidenceIndex]}
                                        </p>
                                    </div>
                                </motion.div>
                            </AnimatePresence>
                        </div>
                    </div>
                </BrowserFrame>
            </motion.div>
        </div>
    );
}
