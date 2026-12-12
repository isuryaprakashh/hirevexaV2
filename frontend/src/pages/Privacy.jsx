/**
 * Privacy Policy Page
 * Comprehensive privacy policy for Hirevexa platform.
 */
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Shield, Lock, Eye, Database, Bell, Users, Globe, Mail } from 'lucide-react';
import { Button } from '@/components/ui/button';
import HirevexaLogo from '@/assets/HireVexa-logo.png';

const fadeInUp = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.5 } }
};

export default function Privacy() {
    return (
        <div className="min-h-screen bg-white">
            {/* Navigation */}
            <nav className="fixed top-0 left-0 right-0 z-50 bg-white/90 backdrop-blur-md border-b border-gray-100">
                <div className="max-w-7xl mx-auto px-6 py-4">
                    <div className="flex items-center justify-between">
                        <Link to="/" className="flex items-center gap-2">
                            <img src={HirevexaLogo} alt="Hirevexa" className="h-8 w-8" />
                            <span className="text-xl font-bold text-gray-900">Hirevexa</span>
                        </Link>
                        <Link to="/">
                            <Button variant="ghost" size="sm" className="gap-2">
                                <ArrowLeft className="h-4 w-4" />
                                Back to Home
                            </Button>
                        </Link>
                    </div>
                </div>
            </nav>

            {/* Content */}
            <div className="pt-24 pb-16 px-6">
                <div className="max-w-4xl mx-auto">
                    <motion.div
                        initial="hidden"
                        animate="visible"
                        variants={fadeInUp}
                    >
                        {/* Header */}
                        <div className="text-center mb-12">
                            <div className="inline-flex items-center justify-center w-16 h-16 bg-emerald-100 rounded-2xl mb-6">
                                <Shield className="h-8 w-8 text-emerald-600" />
                            </div>
                            <h1 className="text-4xl font-bold text-gray-900 mb-4">Privacy Policy</h1>
                            <p className="text-gray-600">Last updated: January 14, 2026</p>
                        </div>

                        {/* Content Sections */}
                        <div className="prose prose-lg max-w-none">
                            <section className="mb-10 p-6 bg-gray-50 rounded-2xl">
                                <div className="flex items-center gap-3 mb-4">
                                    <Eye className="h-6 w-6 text-emerald-600" />
                                    <h2 className="text-2xl font-bold text-gray-900 m-0">Overview</h2>
                                </div>
                                <p className="text-gray-600 m-0">
                                    At Hirevexa, we take your privacy seriously. This Privacy Policy explains how we collect, use, disclose, and safeguard your information when you use our AI-powered HR platform. By using Hirevexa, you agree to the collection and use of information in accordance with this policy.
                                </p>
                            </section>

                            <section className="mb-10 p-6 bg-gray-50 rounded-2xl">
                                <div className="flex items-center gap-3 mb-4">
                                    <Database className="h-6 w-6 text-emerald-600" />
                                    <h2 className="text-2xl font-bold text-gray-900 m-0">Information We Collect</h2>
                                </div>
                                <div className="space-y-4 text-gray-600">
                                    <div>
                                        <h3 className="font-semibold text-gray-900">Personal Information</h3>
                                        <p>We collect information you provide directly, including name, email address, company information, and payment details when you register for an account.</p>
                                    </div>
                                    <div>
                                        <h3 className="font-semibold text-gray-900">Candidate Data</h3>
                                        <p>Resume files, contact information, employment history, skills, and other data uploaded for recruitment purposes.</p>
                                    </div>
                                    <div>
                                        <h3 className="font-semibold text-gray-900">Usage Data</h3>
                                        <p>Information about how you interact with our platform, including log data, device information, and analytics.</p>
                                    </div>
                                </div>
                            </section>

                            <section className="mb-10 p-6 bg-gray-50 rounded-2xl">
                                <div className="flex items-center gap-3 mb-4">
                                    <Lock className="h-6 w-6 text-emerald-600" />
                                    <h2 className="text-2xl font-bold text-gray-900 m-0">How We Use Your Information</h2>
                                </div>
                                <ul className="list-disc pl-6 text-gray-600 space-y-2">
                                    <li>To provide and maintain our AI-powered recruitment services</li>
                                    <li>To process and analyze resumes using our machine learning algorithms</li>
                                    <li>To improve and personalize your user experience</li>
                                    <li>To communicate with you about updates, features, and support</li>
                                    <li>To detect, prevent, and address security issues</li>
                                    <li>To comply with legal obligations and protect our rights</li>
                                </ul>
                            </section>

                            <section className="mb-10 p-6 bg-gray-50 rounded-2xl">
                                <div className="flex items-center gap-3 mb-4">
                                    <Users className="h-6 w-6 text-emerald-600" />
                                    <h2 className="text-2xl font-bold text-gray-900 m-0">Information Sharing</h2>
                                </div>
                                <p className="text-gray-600 mb-4">We do not sell your personal information. We may share information with:</p>
                                <ul className="list-disc pl-6 text-gray-600 space-y-2">
                                    <li><strong>Service Providers:</strong> Third-party vendors who assist in operating our platform</li>
                                    <li><strong>Business Partners:</strong> With your consent, for integration purposes</li>
                                    <li><strong>Legal Requirements:</strong> When required by law or to protect our rights</li>
                                    <li><strong>Business Transfers:</strong> In connection with mergers or acquisitions</li>
                                </ul>
                            </section>

                            <section className="mb-10 p-6 bg-gray-50 rounded-2xl">
                                <div className="flex items-center gap-3 mb-4">
                                    <Globe className="h-6 w-6 text-emerald-600" />
                                    <h2 className="text-2xl font-bold text-gray-900 m-0">Data Retention & Your Rights</h2>
                                </div>
                                <p className="text-gray-600 mb-4">We retain your data only as long as necessary for the purposes outlined in this policy. You have the right to:</p>
                                <ul className="list-disc pl-6 text-gray-600 space-y-2">
                                    <li>Access, update, or delete your personal information</li>
                                    <li>Object to processing of your personal data</li>
                                    <li>Request data portability</li>
                                    <li>Withdraw consent at any time</li>
                                    <li>Lodge a complaint with a supervisory authority</li>
                                </ul>
                            </section>

                            <section className="mb-10 p-6 bg-gray-50 rounded-2xl">
                                <div className="flex items-center gap-3 mb-4">
                                    <Bell className="h-6 w-6 text-emerald-600" />
                                    <h2 className="text-2xl font-bold text-gray-900 m-0">Cookies & Tracking</h2>
                                </div>
                                <p className="text-gray-600">
                                    We use cookies and similar tracking technologies to enhance your experience. You can control cookie preferences through your browser settings. Essential cookies are required for the platform to function properly.
                                </p>
                            </section>

                            <section className="p-6 bg-emerald-50 rounded-2xl">
                                <div className="flex items-center gap-3 mb-4">
                                    <Mail className="h-6 w-6 text-emerald-600" />
                                    <h2 className="text-2xl font-bold text-gray-900 m-0">Contact Us</h2>
                                </div>
                                <p className="text-gray-600 mb-4">If you have questions about this Privacy Policy, please contact us at:</p>
                                <div className="text-gray-900">
                                    <p className="font-medium">Hirevexa Inc.</p>
                                    <p>Email: -@gmail.com</p>
                                    <p>Address: IN</p>
                                </div>
                            </section>
                        </div>
                    </motion.div>
                </div>
            </div>

            {/* Simple Footer */}
            <footer className="py-8 px-6 bg-gray-900 text-white">
                <div className="max-w-7xl mx-auto text-center">
                    <p className="text-gray-400 text-sm">© 2026 Hirevexa. All rights reserved.</p>
                </div>
            </footer>
        </div>
    );
}
