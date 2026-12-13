/**
 * 404 Not Found Page
 * Shown for routes that do not exist.
 */
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/shared/Logo';
import { FadeIn } from '@/components/shared/PageHeader';

const suggestions = [
    { label: 'Explore Dashboard', to: '/dashboard' },
    { label: 'Job board', to: '/jobs' },
    { label: 'About Us', to: '/about' },
];

export default function NotFound() {
    return (
        <div className="flex min-h-dvh flex-col bg-background font-sans text-gray-900 antialiased">
            <nav className="px-6 py-5 sm:px-8">
                <Logo />
            </nav>

            <main className="flex flex-1 items-center justify-center px-6 pb-20">
                <FadeIn className="max-w-lg text-center">
                    <p className="font-display text-[7rem] leading-none font-light tracking-[-0.06em] text-gray-300 tabular-nums select-none sm:text-[10rem]" aria-hidden="true">
                        404
                    </p>
                    <h1 className="mt-6 font-display text-3xl font-light tracking-[-0.04em] sm:text-4xl">
                        This page has <em className="accent-serif text-emerald-700">wandered</em> off
                    </h1>
                    <p className="mt-4 text-[17px] leading-relaxed font-light text-gray-600">
                        It might have been moved, deleted, or perhaps never existed.
                    </p>

                    <div className="mt-9 flex justify-center">
                        <Button asChild size="lg">
                            <Link to="/">
                                <ArrowLeft aria-hidden="true" />
                                Back to Homepage
                            </Link>
                        </Button>
                    </div>

                    <p className="mt-10 text-sm text-gray-600">Or try one of these:</p>
                    <ul className="mt-3 flex flex-wrap justify-center gap-2">
                        {suggestions.map((item) => (
                            <li key={item.to}>
                                <Button asChild variant="outline" size="sm">
                                    <Link to={item.to}>{item.label}</Link>
                                </Button>
                            </li>
                        ))}
                    </ul>
                </FadeIn>
            </main>

            <footer className="py-6 text-center text-sm text-gray-600">
                © 2026 Hirevexa. All rights reserved.
            </footer>
        </div>
    );
}
