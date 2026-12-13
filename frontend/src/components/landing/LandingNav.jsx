/**
 * Floating navigation for the landing page.
 * Below the `lg` breakpoint the links collapse into a disclosure menu that
 * closes on Escape (returning focus to its button) and after any choice.
 */
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { Menu, X } from 'lucide-react';
import HirevexaLogo from '@/assets/HireVexa-logo.png';

const SECTION_LINKS = [
    { href: '#how', label: 'How it works' },
    { href: '#features', label: 'Features' },
    { href: '#audiences', label: 'Who it is for' },
    { href: '#stack', label: 'Under the hood' },
];

const quietLink =
    'rounded-full px-3.5 py-1.5 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900';
const menuLink = 'rounded-lg px-3 py-2.5 text-[15px] font-medium text-gray-700 hover:bg-gray-50';

export default function LandingNav() {
    const [menuOpen, setMenuOpen] = useState(false);
    const reduceMotion = useReducedMotion();
    const menuButtonRef = useRef(null);

    useEffect(() => {
        if (!menuOpen) return undefined;
        const handleKeyDown = (event) => {
            if (event.key === 'Escape') {
                setMenuOpen(false);
                menuButtonRef.current?.focus();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [menuOpen]);

    const closeMenu = () => setMenuOpen(false);

    return (
        <header className="fixed inset-x-0 top-4 z-50 px-4">
            <div className="mx-auto max-w-5xl rounded-full border border-gray-200/70 bg-white/80 shadow-[0_8px_30px_-16px_rgba(0,0,0,0.18)] backdrop-blur-xl">
                <div className="flex h-14 items-center justify-between pl-4 pr-2.5">
                    <Link to="/" className="flex items-center gap-2 rounded-lg" aria-label="Hirevexa home">
                        <img src={HirevexaLogo} alt="" className="h-7 w-7 object-contain" />
                        <span className="font-display text-lg font-medium tracking-[-0.03em]">Hirevexa</span>
                    </Link>

                    <nav className="hidden items-center gap-0.5 lg:flex" aria-label="Sections">
                        {SECTION_LINKS.map((link) => (
                            <a key={link.href} href={link.href} className={quietLink}>
                                {link.label}
                            </a>
                        ))}
                    </nav>

                    <div className="hidden items-center gap-0.5 lg:flex">
                        <Link to="/readme" className={quietLink}>Docs</Link>
                        <Link to="/demo" className={quietLink}>Live demo</Link>
                        <Link to="/login" className={quietLink}>Sign in</Link>
                        <Link
                            to="/signup"
                            className="ml-1.5 rounded-xl bg-gray-900 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-800"
                        >
                            Get started
                        </Link>
                    </div>

                    <button
                        ref={menuButtonRef}
                        type="button"
                        className="rounded-lg p-2.5 text-gray-900 lg:hidden"
                        onClick={() => setMenuOpen((open) => !open)}
                        aria-label={menuOpen ? 'Close menu' : 'Open menu'}
                        aria-expanded={menuOpen}
                        aria-controls="landing-menu"
                    >
                        {menuOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
                    </button>
                </div>

                <AnimatePresence>
                    {menuOpen && (
                        <motion.nav
                            id="landing-menu"
                            initial={reduceMotion ? false : { opacity: 0, y: -6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, transition: { duration: reduceMotion ? 0 : 0.12 } }}
                            transition={{ duration: 0.18 }}
                            className="border-t border-gray-200 lg:hidden"
                            aria-label="Menu"
                        >
                            <div className="flex flex-col p-3">
                                {SECTION_LINKS.map((link) => (
                                    <a key={link.href} href={link.href} onClick={closeMenu} className={menuLink}>
                                        {link.label}
                                    </a>
                                ))}
                                <div className="my-2 h-px bg-gray-200" aria-hidden="true" />
                                <Link to="/jobs" onClick={closeMenu} className={menuLink}>Browse jobs</Link>
                                <Link to="/readme" onClick={closeMenu} className={menuLink}>Docs</Link>
                                <Link to="/demo" onClick={closeMenu} className={menuLink}>Live demo</Link>
                                <Link to="/login" onClick={closeMenu} className={menuLink}>Sign in</Link>
                                <Link
                                    to="/signup"
                                    onClick={closeMenu}
                                    className="mt-2 rounded-xl bg-gray-900 px-4 py-3 text-center text-[15px] font-semibold text-white"
                                >
                                    Get started
                                </Link>
                            </div>
                        </motion.nav>
                    )}
                </AnimatePresence>
            </div>
        </header>
    );
}
