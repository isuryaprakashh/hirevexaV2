/**
 * Landing hero: headline, calls to action and the live product preview.
 * The headline's words sharpen in from a blur, one after another, on load.
 * With reduced motion everything is rendered in its final state.
 */
import { Link } from 'react-router-dom';
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import { cn } from '@/lib/utils';
import { EASE } from './constants';
import { PrimaryLink, SecondaryLink } from './Buttons';
import HeroPreview from './HeroPreview';

/** Each phrase stays on one line; the last one carries the accent colour. */
const HEADLINE = [
    { words: ['Post', 'a', 'job.'] },
    { words: ['Share', 'one', 'link.'] },
    { words: ['Hire', 'on', 'evidence.'], accent: true, serifLast: true },
];

const PROOF_POINTS = ['Open source', 'Runs locally with Ollama', 'Evidence behind every score'];

const container = { hidden: {}, visible: { transition: { staggerChildren: 0.07, delayChildren: 0.05 } } };

const blurIn = {
    hidden: { opacity: 0, y: 14, filter: 'blur(10px)' },
    visible: { opacity: 1, y: 0, filter: 'blur(0px)', transition: { duration: 0.7, ease: EASE } },
};

const fadeUp = {
    hidden: { opacity: 0, y: 16 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.6, ease: EASE } },
};

export default function Hero() {
    const reduceMotion = useReducedMotion();

    // The glow drifts up slightly as the page scrolls.
    const { scrollY } = useScroll();
    const glowY = useTransform(scrollY, [0, 600], reduceMotion ? [0, 0] : [0, -80]);

    return (
        <section className="relative overflow-hidden px-6 pb-28 pt-36 sm:pt-44" aria-labelledby="hero-title">
            {/* Background: soft emerald glow over a dot grid */}
            <motion.div style={{ y: glowY }} className="pointer-events-none absolute inset-0" aria-hidden="true">
                <div className="absolute left-1/2 top-[-18rem] h-[46rem] w-[70rem] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(16,185,129,0.16),rgba(167,243,208,0.10)_55%,transparent)]" />
            </motion.div>
            <div
                className="pointer-events-none absolute inset-0"
                style={{
                    backgroundImage: 'radial-gradient(rgba(6,95,70,0.16) 1px, transparent 1px)',
                    backgroundSize: '22px 22px',
                    maskImage: 'radial-gradient(ellipse 70% 55% at 50% 22%, black, transparent)',
                    WebkitMaskImage: 'radial-gradient(ellipse 70% 55% at 50% 22%, black, transparent)',
                }}
                aria-hidden="true"
            />

            <motion.div
                initial={reduceMotion ? false : 'hidden'}
                animate="visible"
                variants={container}
                className="relative mx-auto max-w-6xl text-center"
            >
                <h1
                    id="hero-title"
                    className="font-display text-[2.5rem] font-light leading-[1.04] tracking-[-0.05em] text-gray-900 sm:text-6xl lg:text-7xl xl:text-[5.25rem]"
                >
                    {HEADLINE.map((phrase, phraseIndex) => (
                        <span key={phrase.words[0]}>
                            <span className={cn('inline-block whitespace-nowrap', phrase.accent && 'text-gray-900')}>
                                {phrase.words.map((word, wordIndex) => (
                                    <span key={word}>
                                        <motion.span
                                            variants={blurIn}
                                            className={cn(
                                                'inline-block will-change-[transform,opacity,filter]',
                                                phrase.serifLast && wordIndex === phrase.words.length - 1 && 'accent-serif pr-1 text-emerald-700'
                                            )}
                                        >
                                            {word}
                                        </motion.span>
                                        {wordIndex < phrase.words.length - 1 && ' '}
                                    </span>
                                ))}
                            </span>
                            {phraseIndex === 1 ? <br className="hidden md:block" /> : null}
                            {phraseIndex < HEADLINE.length - 1 && ' '}
                        </span>
                    ))}
                </h1>

                <motion.p variants={fadeUp} className="mx-auto mt-7 max-w-2xl text-lg font-light leading-relaxed text-gray-600 sm:text-xl">
                    Candidates apply, take the assessment and do the AI interview from the same link.
                    You get a pipeline for each job and one scorecard for each candidate.
                </motion.p>

                <motion.div variants={fadeUp} className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
                    <PrimaryLink to="/signup" className="w-full sm:w-auto">Get started</PrimaryLink>
                    <SecondaryLink to="/demo" className="w-full sm:w-auto">Live demo</SecondaryLink>
                </motion.div>

                <motion.p variants={fadeUp} className="mt-5 text-[15px] text-gray-600">
                    Looking for a job?{' '}
                    <Link to="/jobs" className="rounded font-semibold text-emerald-700 underline decoration-emerald-300 underline-offset-4 hover:text-emerald-900">
                        Browse jobs
                    </Link>
                </motion.p>

                <motion.ul variants={fadeUp} className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-gray-600">
                    {PROOF_POINTS.map((item) => (
                        <li key={item} className="flex items-center gap-2">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                            {item}
                        </li>
                    ))}
                </motion.ul>
            </motion.div>

            <HeroPreview />
        </section>
    );
}
