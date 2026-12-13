/**
 * One statement paragraph whose words go from light gray to near-black as the
 * reader scrolls through it. Each word's opacity is tied to scroll progress,
 * so nothing is timed and nothing moves. With reduced motion the paragraph is
 * simply fully lit.
 */
import { useRef } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import { cn } from '@/lib/utils';

/** `accent` words are tinted emerald once lit. */
const SEGMENTS = [
    { text: 'Hiring usually lives in five places: a job post, an application form, a test platform, a round of screening calls and a spreadsheet to hold it together.' },
    { text: 'Hirevexa puts the whole loop behind' },
    { text: 'one link,', accent: true },
    { text: 'and keeps the evidence for every score next to the number.' },
];

const WORDS = SEGMENTS.flatMap((segment) =>
    segment.text.split(' ').map((word) => ({ word, accent: Boolean(segment.accent) }))
);

function LitWord({ progress, index, accent, children }) {
    const start = index / WORDS.length;
    const end = Math.min(1, start + 4 / WORDS.length);
    const opacity = useTransform(progress, [start, end], [0.2, 1]);
    return (
        <motion.span style={{ opacity }} className={cn(accent && 'text-emerald-700')}>
            {children}
        </motion.span>
    );
}

export default function Statement() {
    const reduceMotion = useReducedMotion();
    const paragraphRef = useRef(null);
    const { scrollYProgress } = useScroll({ target: paragraphRef, offset: ['start 0.85', 'end 0.5'] });

    return (
        <section className="px-6 py-24 sm:py-36" aria-label="Why Hirevexa">
            <p
                ref={paragraphRef}
                className="mx-auto max-w-4xl font-display text-[1.75rem] font-light leading-[1.3] tracking-[-0.035em] text-gray-900 sm:text-4xl sm:leading-[1.28] lg:text-[2.75rem]"
            >
                {WORDS.map(({ word, accent }, index) => (
                    <span key={`${word}-${index}`}>
                        {reduceMotion ? (
                            <span className={cn(accent && 'text-emerald-700')}>{word}</span>
                        ) : (
                            <LitWord progress={scrollYProgress} index={index} accent={accent}>
                                {word}
                            </LitWord>
                        )}
                        {index < WORDS.length - 1 && ' '}
                    </span>
                ))}
            </p>
        </section>
    );
}
