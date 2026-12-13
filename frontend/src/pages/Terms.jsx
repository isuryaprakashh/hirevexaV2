/**
 * Terms of Service Page
 * Terms and conditions for using the Hirevexa platform.
 */
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, FileText, CheckCircle, AlertTriangle, Scale, Ban, RefreshCw, Gavel } from 'lucide-react';
import { Button } from '@/components/ui/button';
import HirevexaLogo from '@/assets/HireVexa-logo.png';

const fadeInUp = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.5 } }
};

export default function Terms() {
    return (
        <div className="min-h-dvh bg-background font-sans text-gray-900 antialiased">
            {/* Navigation */}
            <nav className="fixed top-0 left-0 right-0 z-50 border-b border-gray-200/70 bg-white/80 backdrop-blur-md">
                <div className="max-w-7xl mx-auto px-6 py-4">
                    <div className="flex items-center justify-between">
                        <Link to="/" className="flex items-center gap-2">
                            <img src={HirevexaLogo} alt="Hirevexa" className="h-8 w-8" />
                            <span className="font-display text-lg font-medium tracking-[-0.03em] text-gray-900">Hirevexa</span>
                        </Link>
                        <Button asChild variant="ghost" size="sm" className="gap-2"><Link to="/">
                                <ArrowLeft className="h-4 w-4" />
                                Back to Home
                            </Link></Button>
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
                            <div className="mb-6 inline-flex h-14 w-14 items-center justify-center rounded-2xl border border-gray-200/70 bg-white">
                                <FileText className="h-6 w-6 text-emerald-700" />
                            </div>
                            <h1 className="mb-4 font-display text-4xl font-light tracking-[-0.04em] text-gray-900 sm:text-5xl">Terms of Service</h1>
                            <p className="text-gray-600">Last updated: January 14, 2026</p>
                        </div>

                        {/* Content Sections */}
                        <div className="prose prose-lg max-w-none">
                            <section className="mb-6 rounded-2xl border border-gray-200/70 bg-white p-6 sm:p-8">
                                <div className="flex items-center gap-3 mb-4">
                                    <CheckCircle className="h-5 w-5 text-emerald-700" />
                                    <h2 className="m-0 font-display text-2xl font-normal tracking-[-0.025em] text-gray-900">Acceptance of Terms</h2>
                                </div>
                                <p className="text-gray-600 m-0">
                                    By accessing or using Hirevexa&apos;s AI-powered HR platform, you agree to be bound by these Terms of Service and all applicable laws and regulations. If you do not agree with any of these terms, you are prohibited from using or accessing this service.
                                </p>
                            </section>

                            <section className="mb-6 rounded-2xl border border-gray-200/70 bg-white p-6 sm:p-8">
                                <div className="flex items-center gap-3 mb-4">
                                    <Scale className="h-5 w-5 text-emerald-700" />
                                    <h2 className="m-0 font-display text-2xl font-normal tracking-[-0.025em] text-gray-900">Use License</h2>
                                </div>
                                <div className="space-y-4 text-gray-600">
                                    <p>Permission is granted to temporarily access and use Hirevexa for personal or commercial HR purposes, subject to the following conditions:</p>
                                    <ul className="list-disc pl-6 space-y-2">
                                        <li>You may not modify or copy our proprietary software or algorithms</li>
                                        <li>You may not use the service for any unlawful purpose</li>
                                        <li>You may not attempt to decompile or reverse engineer any software</li>
                                        <li>You may not remove any copyright or proprietary notations</li>
                                        <li>You may not transfer the license to another person or company without consent</li>
                                    </ul>
                                </div>
                            </section>

                            <section className="mb-6 rounded-2xl border border-gray-200/70 bg-white p-6 sm:p-8">
                                <div className="flex items-center gap-3 mb-4">
                                    <FileText className="h-5 w-5 text-emerald-700" />
                                    <h2 className="m-0 font-display text-2xl font-normal tracking-[-0.025em] text-gray-900">User Responsibilities</h2>
                                </div>
                                <div className="space-y-4 text-gray-600">
                                    <p>As a user of Hirevexa, you are responsible for:</p>
                                    <ul className="list-disc pl-6 space-y-2">
                                        <li>Maintaining the confidentiality of your account credentials</li>
                                        <li>Ensuring all candidate data is collected with proper consent</li>
                                        <li>Using the platform in compliance with all applicable employment laws</li>
                                        <li>Providing accurate information about your organization</li>
                                        <li>Notifying us immediately of any unauthorized account access</li>
                                    </ul>
                                </div>
                            </section>

                            <section className="mb-6 rounded-2xl border border-gray-200/70 bg-white p-6 sm:p-8">
                                <div className="flex items-center gap-3 mb-4">
                                    <Ban className="h-5 w-5 text-emerald-700" />
                                    <h2 className="m-0 font-display text-2xl font-normal tracking-[-0.025em] text-gray-900">Prohibited Activities</h2>
                                </div>
                                <p className="text-gray-600 mb-4">You agree not to engage in any of the following prohibited activities:</p>
                                <ul className="list-disc pl-6 text-gray-600 space-y-2">
                                    <li>Using the service for discriminatory hiring practices</li>
                                    <li>Uploading malicious content or viruses</li>
                                    <li>Attempting to bypass security measures</li>
                                    <li>Scraping or harvesting data from the platform</li>
                                    <li>Impersonating other users or organizations</li>
                                    <li>Using automated systems to access the service without permission</li>
                                </ul>
                            </section>

                            <section className="mb-6 rounded-2xl border border-gray-200/70 bg-white p-6 sm:p-8">
                                <div className="flex items-center gap-3 mb-4">
                                    <AlertTriangle className="h-5 w-5 text-emerald-700" />
                                    <h2 className="m-0 font-display text-2xl font-normal tracking-[-0.025em] text-gray-900">Disclaimer</h2>
                                </div>
                                <p className="text-gray-600">
                                    Hirevexa provides AI-powered resume analysis and candidate insights as decision-support tools. The service is provided &quot;as is&quot; without warranties of any kind. While our AI strives for accuracy, final hiring decisions should always involve human judgment and compliance with applicable employment laws. We do not guarantee specific hiring outcomes or candidate quality.
                                </p>
                            </section>

                            <section className="mb-6 rounded-2xl border border-gray-200/70 bg-white p-6 sm:p-8">
                                <div className="flex items-center gap-3 mb-4">
                                    <RefreshCw className="h-5 w-5 text-emerald-700" />
                                    <h2 className="m-0 font-display text-2xl font-normal tracking-[-0.025em] text-gray-900">Subscription & Billing</h2>
                                </div>
                                <div className="space-y-4 text-gray-600">
                                    <ul className="list-disc pl-6 space-y-2">
                                        <li>Subscriptions are billed on a monthly or annual basis</li>
                                        <li>Prices are subject to change with 30 days&apos; notice</li>
                                        <li>Refunds are available within 14 days of initial purchase</li>
                                        <li>Failure to pay may result in service suspension</li>
                                        <li>You may cancel your subscription at any time</li>
                                    </ul>
                                </div>
                            </section>

                            <section className="mb-6 rounded-2xl border border-gray-200/70 bg-white p-6 sm:p-8">
                                <div className="flex items-center gap-3 mb-4">
                                    <Gavel className="h-5 w-5 text-emerald-700" />
                                    <h2 className="m-0 font-display text-2xl font-normal tracking-[-0.025em] text-gray-900">Governing Law</h2>
                                </div>
                                <p className="text-gray-600">
                                    These terms and conditions are governed by and construed in accordance with the laws of the State of California, and you irrevocably submit to the exclusive jurisdiction of the courts in that State or location.
                                </p>
                            </section>

                            <section className="rounded-2xl border border-emerald-100 bg-emerald-50/60 p-6">
                                <div className="flex items-center gap-3 mb-4">
                                    <FileText className="h-5 w-5 text-emerald-700" />
                                    <h2 className="m-0 font-display text-2xl font-normal tracking-[-0.025em] text-gray-900">Contact</h2>
                                </div>
                                <p className="text-gray-600 mb-4">For questions about these Terms of Service, contact us at:</p>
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
            <footer className="border-t border-gray-200/70 px-6 py-8">
                <div className="max-w-7xl mx-auto text-center">
                    <p className="text-sm text-gray-600">© 2026 Hirevexa. All rights reserved.</p>
                </div>
            </footer>
        </div>
    );
}
