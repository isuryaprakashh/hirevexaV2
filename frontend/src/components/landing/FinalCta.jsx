/** Closing call to action: the one solid emerald block on the page. */
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import Reveal from './Reveal';

export default function FinalCta() {
    return (
        <section className="px-6 pb-24" aria-labelledby="cta-title">
            <Reveal className="landing-on-accent relative mx-auto max-w-6xl overflow-hidden rounded-[2rem] bg-emerald-800 px-6 py-16 text-center text-white sm:px-8 sm:py-20">
                <div
                    className="pointer-events-none absolute inset-0 opacity-25"
                    style={{
                        backgroundImage:
                            'linear-gradient(rgba(255,255,255,0.18) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.18) 1px, transparent 1px)',
                        backgroundSize: '44px 44px',
                        maskImage: 'radial-gradient(ellipse at center, black 30%, transparent 75%)',
                        WebkitMaskImage: 'radial-gradient(ellipse at center, black 30%, transparent 75%)',
                    }}
                    aria-hidden="true"
                />
                <div className="relative">
                    <h2 id="cta-title" className="mx-auto max-w-2xl font-display font-light tracking-[-0.045em] text-[2rem] leading-[1.08] sm:text-5xl">
                        Post your first job <em className="accent-serif">today</em>
                    </h2>
                    <p className="mx-auto mt-4 max-w-xl text-lg leading-relaxed text-emerald-50">
                        Or open the live demo first and explore it with sample candidates.
                    </p>
                    <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
                        <Link
                            to="/signup"
                            className="group inline-flex w-full items-center justify-center gap-2 rounded-full bg-white px-7 py-3.5 text-[15px] font-semibold text-emerald-800 transition-colors hover:bg-emerald-50 sm:w-auto"
                        >
                            Get started
                            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
                        </Link>
                        <Link
                            to="/demo"
                            className="inline-flex w-full items-center justify-center rounded-full border border-white/50 px-7 py-3.5 text-[15px] font-semibold text-white transition-colors hover:bg-white/10 sm:w-auto"
                        >
                            Live demo
                        </Link>
                    </div>
                    <p className="mt-6 text-[15px] text-emerald-50">
                        Looking for a job?{' '}
                        <Link to="/jobs" className="rounded font-semibold text-white underline decoration-white/50 underline-offset-4 hover:decoration-white">
                            Browse jobs
                        </Link>
                    </p>
                </div>
            </Reveal>
        </section>
    );
}
