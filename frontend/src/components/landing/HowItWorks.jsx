/**
 * "How it works" as a pinned story.
 *
 * From the `lg` breakpoint up, a product panel sticks beside the text and
 * changes state as each of the four steps crosses the middle of the screen.
 * The page scrolls normally throughout; only CSS `position: sticky` is used.
 * On smaller screens each step is followed by its own panel, with no pinning.
 */
import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence, useInView, useReducedMotion } from 'framer-motion';
import { cn } from '@/lib/utils';
import BrowserFrame from './BrowserFrame';
import SectionHeading from './SectionHeading';
import { AssessPanel, DecidePanel, PostPanel, SharePanel } from './StoryPanels';

const STEPS = [
    {
        id: 'post',
        title: 'Post a job',
        body: 'Paste the job description. Hirevexa drafts the requirements and an assessment from it, and you edit anything before it goes live.',
        address: 'hirevexa / jobs / new',
        Panel: PostPanel,
    },
    {
        id: 'share',
        title: 'Share one link',
        body: 'Every job gets one public link. Put it on your careers page, in a message or on a job board. There is nothing else to set up.',
        address: 'hirevexa / jobs / senior-full-stack-engineer',
        Panel: SharePanel,
    },
    {
        id: 'assess',
        title: 'Assess and interview',
        body: 'From that link the candidate applies with a resume, takes the timed assessment and answers the AI interview. No calls to schedule.',
        address: 'hirevexa / apply',
        Panel: AssessPanel,
    },
    {
        id: 'decide',
        title: 'Decide',
        body: 'Each candidate becomes one scorecard: resume, assessment and interview, with the evidence behind every number. The decision stays with you.',
        address: 'hirevexa / candidates / priya-raman',
        Panel: DecidePanel,
    },
];

function Step({ step, index, active, onActive }) {
    const ref = useRef(null);
    // True while the step straddles the horizontal middle of the viewport.
    const centred = useInView(ref, { margin: '-50% 0px -50% 0px' });

    useEffect(() => {
        if (centred) onActive(index);
    }, [centred, index, onActive]);

    const { Panel } = step;

    return (
        <li
            ref={ref}
            aria-current={active ? 'step' : undefined}
            className={cn(
                'flex flex-col justify-center py-10 transition-opacity duration-300 motion-reduce:transition-none lg:min-h-[68vh] lg:py-0',
                !active && 'lg:opacity-40'
            )}
        >
            <p className="font-mono text-sm font-medium text-emerald-700">0{index + 1}</p>
            <h3 className="mt-3 font-display text-2xl font-light tracking-[-0.04em] text-gray-900 sm:text-4xl">{step.title}</h3>
            <p className="mt-4 max-w-md text-lg leading-relaxed text-gray-600">{step.body}</p>

            <BrowserFrame address={step.address} className="mt-7 lg:hidden">
                <Panel />
            </BrowserFrame>
        </li>
    );
}

export default function HowItWorks() {
    const reduceMotion = useReducedMotion();
    const [activeIndex, setActiveIndex] = useState(0);
    const activeStep = STEPS[activeIndex];
    const ActivePanel = activeStep.Panel;

    return (
        <section id="how" className="scroll-mt-24 border-t border-gray-200 px-6 py-24 sm:py-28" aria-labelledby="how-title">
            <div className="mx-auto max-w-6xl">
                <div className="grid grid-cols-1 gap-x-16 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
                    <div className="min-w-0">
                        <SectionHeading
                            align="left"
                            eyebrow="How it works"
                            title={<span id="how-title">Four steps, one <em className="accent-serif text-emerald-700">link</em></span>}
                            body="The same link carries a candidate from application to interview, and brings back a scorecard."
                        />
                        <ol className="mt-6 lg:mt-0">
                            {STEPS.map((step, index) => (
                                <Step key={step.id} step={step} index={index} active={index === activeIndex} onActive={setActiveIndex} />
                            ))}
                        </ol>
                    </div>

                    {/* Pinned panel, large screens only. Hidden from assistive tech: the steps carry the content. */}
                    <div className="hidden lg:block" aria-hidden="true">
                        <div className="sticky top-[max(7rem,calc(50vh-15rem))]">
                            <div className="mb-4 flex items-center gap-1.5">
                                {STEPS.map((step, index) => (
                                    <span
                                        key={step.id}
                                        className={cn(
                                            'h-0.5 flex-1 rounded-full transition-colors duration-300 motion-reduce:transition-none',
                                            index <= activeIndex ? 'bg-emerald-600' : 'bg-gray-200'
                                        )}
                                    />
                                ))}
                            </div>
                            <BrowserFrame
                                address={activeStep.address}
                                className="shadow-[0_30px_80px_-40px_rgba(6,78,59,0.4)]"
                            >
                                <div className="min-h-[25.5rem]">
                                    <AnimatePresence mode="wait" initial={false}>
                                        <motion.div
                                            key={activeStep.id}
                                            initial={{ opacity: 0, y: 10 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            exit={{ opacity: 0, y: -10 }}
                                            transition={{ duration: reduceMotion ? 0 : 0.22 }}
                                        >
                                            <ActivePanel />
                                        </motion.div>
                                    </AnimatePresence>
                                </div>
                            </BrowserFrame>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}
