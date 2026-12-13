/**
 * Hirevexa landing page.
 *
 * White and emerald, centred hero, bold sans headline. The page tells one
 * story for two audiences: post a job, share one link, and hire on evidence.
 * Each section lives in its own file under components/landing.
 * Every name and number on the page is sample data; there are no customer
 * counts, logos or testimonials.
 */
import { MotionConfig } from 'framer-motion';
import LandingNav from '@/components/landing/LandingNav';
import Hero from '@/components/landing/Hero';
import Statement from '@/components/landing/Statement';
import HowItWorks from '@/components/landing/HowItWorks';
import SectionHeading from '@/components/landing/SectionHeading';
import FeatureBento from '@/components/landing/FeatureBento';
import Audiences from '@/components/landing/Audiences';
import JobsTeaser from '@/components/landing/JobsTeaser';
import UnderTheHood from '@/components/landing/UnderTheHood';
import FinalCta from '@/components/landing/FinalCta';
import LandingFooter from '@/components/landing/LandingFooter';

export default function LandingPage() {
    return (
        // reducedMotion="user": transform and layout animations are skipped for
        // visitors who ask for less motion. Sections also opt out individually.
        <MotionConfig reducedMotion="user">
            <div className="landing min-h-screen overflow-x-clip bg-background font-sans text-gray-900 antialiased selection:bg-emerald-200">
                <a
                    href="#main"
                    className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:shadow-lg"
                >
                    Skip to content
                </a>
                <LandingNav />

                <main id="main">
                    <Hero />
                    <Statement />
                    <HowItWorks />

                    <section id="features" className="scroll-mt-24 border-y border-gray-200 bg-gray-50/70 px-6 py-24 sm:py-28" aria-labelledby="features-title">
                        <div className="mx-auto max-w-6xl">
                            <SectionHeading
                                eyebrow="Features"
                                title={<span id="features-title">Everything between a job post and a <em className="accent-serif text-emerald-700">decision</em></span>}
                                body="Each card is a miniature of the real thing. Two of them you can play with."
                            />
                            <div className="mt-14">
                                <FeatureBento />
                            </div>
                        </div>
                    </section>

                    <Audiences />
                    <JobsTeaser />
                    <UnderTheHood />
                    <FinalCta />
                </main>

                <LandingFooter />
            </div>
        </MotionConfig>
    );
}
