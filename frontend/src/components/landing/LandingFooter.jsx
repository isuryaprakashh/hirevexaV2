/** Landing page footer: wordmark and the legal and source links. */
import { Link } from 'react-router-dom';
import HirevexaLogo from '@/assets/HireVexa-logo.png';
import { GITHUB_URL } from './constants';

const PAGES = [
    { to: '/about', label: 'About' },
    { to: '/readme', label: 'Docs' },
    { to: '/privacy', label: 'Privacy' },
    { to: '/terms', label: 'Terms' },
    { to: '/security', label: 'Security' },
];

const footerLink = 'rounded transition-colors hover:text-gray-900';

export default function LandingFooter() {
    return (
        <footer className="border-t border-gray-200">
            <div className="mx-auto flex max-w-6xl flex-col gap-6 px-6 py-10 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2">
                    <img src={HirevexaLogo} alt="" className="h-6 w-6 object-contain" />
                    <span className="font-display font-medium tracking-[-0.03em]">Hirevexa</span>
                    <span className="ml-3 text-sm text-gray-600">&copy; {new Date().getFullYear()}</span>
                </div>
                <nav className="flex flex-wrap gap-x-7 gap-y-3 text-sm text-gray-600" aria-label="Footer">
                    {PAGES.map((page) => (
                        <Link key={page.to} to={page.to} className={footerLink}>
                            {page.label}
                        </Link>
                    ))}
                    <a href={GITHUB_URL} target="_blank" rel="noopener noreferrer" className={footerLink}>
                        GitHub
                    </a>
                </nav>
            </div>
        </footer>
    );
}
