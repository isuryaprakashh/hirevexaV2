/**
 * 404 Not Found Page
 * Beautiful custom page for handling non-existent routes.
 */
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Home, ArrowLeft, Search, HelpCircle, Compass } from 'lucide-react';
import { Button } from '@/components/ui/button';
import HirevexaLogo from '@/assets/HireVexa-logo.png';

const fadeInUp = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.5 } }
};

const staggerContainer = {
    hidden: { opacity: 0 },
    visible: { opacity: 1, transition: { staggerChildren: 0.1 } }
};

export default function NotFound() {
    const suggestions = [
        { icon: <Home className="h-5 w-5" />, label: 'Go to Homepage', to: '/' },
        { icon: <Compass className="h-5 w-5" />, label: 'Explore Dashboard', to: '/dashboard' },
        { icon: <HelpCircle className="h-5 w-5" />, label: 'About Us', to: '/about' }
    ];

    return (
        <div className="min-h-screen bg-gradient-to-b from-emerald-50 to-white flex flex-col">
            {/* Navigation */}
            <nav className="px-6 py-4">
                <Link to="/" className="inline-flex items-center gap-2">
                    <img src={HirevexaLogo} alt="Hirevexa" className="h-8 w-8" />
                    <span className="text-xl font-bold text-gray-900">Hirevexa</span>
                </Link>
            </nav>

            {/* Main Content */}
            <div className="flex-1 flex items-center justify-center px-6 pb-20">
                <motion.div
                    className="text-center max-w-lg"
                    initial="hidden"
                    animate="visible"
                    variants={staggerContainer}
                >
                    {/* Animated 404 */}
                    <motion.div variants={fadeInUp} className="mb-8">
                        <div className="relative inline-block">
                            <span className="text-[150px] md:text-[200px] font-bold text-emerald-100 leading-none select-none">
                                404
                            </span>
                            <motion.div
                                className="absolute inset-0 flex items-center justify-center"
                                animate={{
                                    y: [0, -10, 0],
                                }}
                                transition={{
                                    duration: 2,
                                    repeat: Infinity,
                                    ease: "easeInOut"
                                }}
                            >
                                <div className="w-24 h-24 md:w-32 md:h-32 bg-emerald-600 rounded-3xl flex items-center justify-center shadow-xl">
                                    <Search className="h-12 w-12 md:h-16 md:w-16 text-white" />
                                </div>
                            </motion.div>
                        </div>
                    </motion.div>

                    {/* Message */}
                    <motion.div variants={fadeInUp}>
                        <h1 className="text-3xl md:text-4xl font-bold text-gray-900 mb-4">
                            Page Not Found
                        </h1>
                        <p className="text-lg text-gray-600 mb-8">
                            Oops! The page you&apos;re looking for seems to have wandered off.
                            It might have been moved, deleted, or perhaps never existed.
                        </p>
                    </motion.div>

                    {/* Primary Action */}
                    <motion.div variants={fadeInUp} className="mb-10">
                        <Link to="/">
                            <Button size="lg" className="bg-emerald-600 hover:bg-emerald-700 gap-2">
                                <ArrowLeft className="h-5 w-5" />
                                Back to Homepage
                            </Button>
                        </Link>
                    </motion.div>

                    {/* Quick Links */}
                    <motion.div variants={fadeInUp}>
                        <p className="text-sm text-gray-500 mb-4">Or try one of these:</p>
                        <div className="flex flex-wrap justify-center gap-3">
                            {suggestions.map((item, i) => (
                                <Link key={i} to={item.to}>
                                    <Button variant="outline" size="sm" className="gap-2">
                                        {item.icon}
                                        {item.label}
                                    </Button>
                                </Link>
                            ))}
                        </div>
                    </motion.div>
                </motion.div>
            </div>

            {/* Footer */}
            <footer className="py-6 text-center text-gray-400 text-sm">
                © 2026 Hirevexa. All rights reserved.
            </footer>
        </div>
    );
}
