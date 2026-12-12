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
                                <FileText className="h-8 w-8 text-emerald-600" />
                            </div>
                            <h1 className="text-4xl font-bold text-gray-900 mb-4">Terms of Service</h1>
                            <p className="text-gray-600">Last updated: January 14, 2026</p>
                        </div>

                        {/* Content Sections */}
                        <div className="prose prose-lg max-w-none">
                            <section className="mb-10 p-6 bg-gray-50 rounded-2xl">
                                <div className="flex items-center gap-3 mb-4">
                                    <CheckCircle className="h-6 w-6 text-emerald-600" />
                                    <h2 className="text-2xl font-bold text-gray-900 m-0">Acceptance of Terms</h2>
                                </div>
                                <p className="text-gray-600 m-0">
                                    By accessing or using Hirevexa&apos;s AI-powered HR platform, you agree to be bound by these Terms of Service and all applicable laws and regulations. If you do not agree with any of these terms, you are prohibited from using or accessing this service.
                                </p>
                            </section>

                            <section className="mb-10 p-6 bg-gray-50 rounded-2xl">
                                <div className="flex items-center gap-3 mb-4">
                                    <Scale className="h-6 w-6 text-emerald-600" />
                                    <h2 className="text-2xl font-bold text-gray-900 m-0">Use License</h2>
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

                            <section className="mb-10 p-6 bg-gray-50 rounded-2xl">
                                <div className="flex items-center gap-3 mb-4">
                                    <FileText className="h-6 w-6 text-emerald-600" />
                                    <h2 className="text-2xl font-bold text-gray-900 m-0">User Responsibilities</h2>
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

                            <section className="mb-10 p-6 bg-gray-50 rounded-2xl">
                                <div className="flex items-center gap-3 mb-4">
                                    <Ban className="h-6 w-6 text-emerald-600" />
                                    <h2 className="text-2xl font-bold text-gray-900 m-0">Prohibited Activities</h2>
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

                            <section className="mb-10 p-6 bg-gray-50 rounded-2xl">
                                <div className="flex items-center gap-3 mb-4">
                                    <AlertTriangle className="h-6 w-6 text-emerald-600" />
                                    <h2 className="text-2xl font-bold text-gray-900 m-0">Disclaimer</h2>
                                </div>
                                <p className="text-gray-600">
                                    Hirevexa provides AI-powered resume analysis and candidate insights as decision-support tools. The service is provided &quot;as is&quot; without warranties of any kind. While our AI strives for accuracy, final hiring decisions should always involve human judgment and compliance with applicable employment laws. We do not guarantee specific hiring outcomes or candidate quality.
                                </p>
                            </section>

                            <section className="mb-10 p-6 bg-gray-50 rounded-2xl">
                                <div className="flex items-center gap-3 mb-4">
                                    <RefreshCw className="h-6 w-6 text-emerald-600" />
                                    <h2 className="text-2xl font-bold text-gray-900 m-0">Subscription & Billing</h2>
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

                            <section className="mb-10 p-6 bg-gray-50 rounded-2xl">
                                <div className="flex items-center gap-3 mb-4">
                                    <Gavel className="h-6 w-6 text-emerald-600" />
                                    <h2 className="text-2xl font-bold text-gray-900 m-0">Governing Law</h2>
                                </div>
                                <p className="text-gray-600">
                                    These terms and conditions are governed by and construed in accordance with the laws of the State of California, and you irrevocably submit to the exclusive jurisdiction of the courts in that State or location.
                                </p>
                            </section>

                            <section className="p-6 bg-emerald-50 rounded-2xl">
                                <div className="flex items-center gap-3 mb-4">
                                    <FileText className="h-6 w-6 text-emerald-600" />
                                    <h2 className="text-2xl font-bold text-gray-900 m-0">Contact</h2>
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
            <footer className="py-8 px-6 bg-gray-900 text-white">
                <div className="max-w-7xl mx-auto text-center">
                    <p className="text-gray-400 text-sm">© 2026 Hirevexa. All rights reserved.</p>
                </div>
            </footer>
        </div>
    );
}
