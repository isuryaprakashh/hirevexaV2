/** "Under the hood": what runs where, as a hairline table. */
import { GITHUB_URL } from './constants';
import Reveal from './Reveal';
import { ArrowLink } from './Buttons';

const FACTS = [
    ['Resume matching', 'Embeddings through Ollama, with a TF-IDF fallback'],
    ['Language model', 'llama3.2 on your machine. Gemini is optional'],
    ['Overall score', 'Resume 40, assessment 30, interview 30. Missing parts are left out'],
    ['Candidate pages', 'Never include scores, ratings, correct answers or AI notes'],
    ['Job feeds', 'Fetched and cached by the backend. Every listing links its source'],
    ['Stack', 'Flask and pytest. React, Vite and Tailwind'],
];

export default function UnderTheHood() {
    return (
        <section id="stack" className="scroll-mt-24 border-t border-gray-200 px-6 py-24 sm:py-28" aria-labelledby="stack-title">
            <div className="mx-auto grid max-w-6xl grid-cols-1 gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
                <Reveal>
                    <p className="text-sm font-semibold uppercase tracking-[0.14em] text-emerald-700">Under the hood</p>
                    <h2 id="stack-title" className="mt-4 font-display font-light tracking-[-0.045em] text-[2rem] leading-[1.08] text-gray-900 sm:text-4xl">
                        Small, readable and <em className="accent-serif text-emerald-700">yours to run</em>
                    </h2>
                    <p className="mt-4 text-lg leading-relaxed text-gray-600">
                        No black box. Hirevexa is open source and runs on your own machine with Ollama.
                        A score is a second opinion with its reasons attached; the decision stays with a person.
                    </p>
                    <ArrowLink href={GITHUB_URL} className="mt-6">Read the source on GitHub</ArrowLink>
                </Reveal>

                <Reveal delay={0.08}>
                    <dl className="divide-y divide-gray-200 border-y border-gray-200">
                        {FACTS.map(([term, detail]) => (
                            <div key={term} className="grid gap-x-6 gap-y-1 py-4 sm:grid-cols-[10rem_1fr]">
                                <dt className="font-mono text-xs uppercase tracking-wider text-gray-600 sm:pt-0.5">{term}</dt>
                                <dd className="text-[15px] font-medium text-gray-900">{detail}</dd>
                            </div>
                        ))}
                    </dl>
                </Reveal>
            </div>
        </section>
    );
}
