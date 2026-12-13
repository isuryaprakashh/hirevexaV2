/**
 * Security Page
 * Overview of Hirevexa's security practices and certifications.
 */
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Shield, Lock, Server, Key, Eye, CheckCircle2, AlertTriangle, Globe } from 'lucide-react';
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

export default function Security() {
    const securityFeatures = [
        {
            icon: <Lock className="h-6 w-6" />,
            title: 'End-to-End Encryption',
            description: 'All data is encrypted in transit using TLS 1.3 and at rest using AES-256 encryption.'
        },
        {
            icon: <Server className="h-6 w-6" />,
            title: 'Secure Infrastructure',
            description: 'Hosted on SOC 2 Type II certified cloud infrastructure with 99.99% uptime SLA.'
        },
        {
            icon: <Key className="h-6 w-6" />,
            title: 'Access Control',
            description: 'Role-based access control (RBAC) with multi-factor authentication support.'
        },
        {
            icon: <Eye className="h-6 w-6" />,
            title: '24/7 Monitoring',
            description: 'Continuous security monitoring and threat detection with real-time alerts.'
        }
    ];

    const certifications = [
        { name: 'SOC 2 Type II', status: 'Certified' },
        { name: 'GDPR', status: 'Compliant' },
        { name: 'CCPA', status: 'Compliant' },
        { name: 'ISO 27001', status: 'Certified' },
        { name: 'HIPAA', status: 'Compliant' }
    ];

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
                <div className="max-w-6xl mx-auto">
                    <motion.div
                        initial="hidden"
                        animate="visible"
                        variants={fadeInUp}
                    >
                        {/* Header */}
                        <div className="text-center mb-16">
                            <div className="mb-6 inline-flex h-14 w-14 items-center justify-center rounded-2xl border border-gray-200/70 bg-white">
                                <Shield className="h-6 w-6 text-emerald-700" />
                            </div>
                            <h1 className="mb-4 font-display text-4xl font-light tracking-[-0.04em] text-gray-900 sm:text-5xl">Security at Hirevexa</h1>
                            <p className="mx-auto max-w-2xl text-lg font-light leading-relaxed text-gray-600 sm:text-xl">
                                We take security seriously. Your candidate data is protected with enterprise-grade security measures and industry-leading compliance standards.
                            </p>
                        </div>

                        {/* Security Features Grid */}
                        <motion.div
                            className="grid md:grid-cols-2 gap-6 mb-16"
                            variants={staggerContainer}
                            initial="hidden"
                            animate="visible"
                        >
                            {securityFeatures.map((feature, i) => (
                                <motion.div
                                    key={i}
                                    variants={fadeInUp}
                                    className="rounded-2xl border border-gray-200/70 bg-white p-6 transition-colors hover:border-emerald-200"
                                >
                                    <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
                                        {feature.icon}
                                    </div>
                                    <h3 className="mb-2 text-lg font-medium text-gray-900">{feature.title}</h3>
                                    <p className="text-gray-600">{feature.description}</p>
                                </motion.div>
                            ))}
                        </motion.div>

                        {/* Certifications */}
                        <div className="mb-16">
                            <h2 className="mb-8 text-center font-display text-2xl font-light tracking-[-0.025em] text-gray-900 sm:text-3xl">Certifications & Compliance</h2>
                            <div className="flex flex-wrap justify-center gap-4">
                                {certifications.map((cert, i) => (
                                    <motion.div
                                        key={i}
                                        variants={fadeInUp}
                                        className="flex items-center gap-2 rounded-full border border-emerald-100 bg-emerald-50/60 px-4 py-2.5"
                                    >
                                        <CheckCircle2 className="h-5 w-5 text-emerald-700" />
                                        <span className="font-medium text-gray-900">{cert.name}</span>
                                        <span className="text-sm text-emerald-700">{cert.status}</span>
                                    </motion.div>
                                ))}
                            </div>
                        </div>

                        {/* Security Practices */}
                        <div className="grid md:grid-cols-2 gap-8 mb-16">
                            <div className="rounded-2xl border border-gray-200/70 bg-white p-6">
                                <h3 className="mb-4 flex items-center gap-2 font-display text-xl font-normal tracking-[-0.025em] text-gray-900">
                                    <Globe className="h-5 w-5 text-emerald-700" />
                                    Data Protection
                                </h3>
                                <ul className="space-y-3">
                                    {[
                                        'Regular automated backups with geographic redundancy',
                                        'Data isolation between customer accounts',
                                        'Secure data deletion upon account termination',
                                        'Regular third-party security audits',
                                        'Penetration testing conducted quarterly'
                                    ].map((item, i) => (
                                        <li key={i} className="flex items-start gap-2 text-gray-600">
                                            <CheckCircle2 className="mt-0.5 h-5 w-5 flex-shrink-0 text-emerald-700" />
                                            {item}
                                        </li>
                                    ))}
                                </ul>
                            </div>

                            <div className="rounded-2xl border border-gray-200/70 bg-white p-6">
                                <h3 className="mb-4 flex items-center gap-2 font-display text-xl font-normal tracking-[-0.025em] text-gray-900">
                                    <Key className="h-5 w-5 text-emerald-700" />
                                    Access Security
                                </h3>
                                <ul className="space-y-3">
                                    {[
                                        'Multi-factor authentication (MFA) support',
                                        'Single Sign-On (SSO) integration',
                                        'Session management and automatic timeout',
                                        'IP allowlisting for enterprise accounts',
                                        'Detailed audit logs and activity tracking'
                                    ].map((item, i) => (
                                        <li key={i} className="flex items-start gap-2 text-gray-600">
                                            <CheckCircle2 className="mt-0.5 h-5 w-5 flex-shrink-0 text-emerald-700" />
                                            {item}
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        </div>

                        {/* Vulnerability Reporting */}
                        <div className="rounded-[1.5rem] border border-gray-200/70 bg-white p-8 text-center shadow-[0_1px_2px_rgba(0,0,0,0.03),0_12px_32px_-20px_rgba(0,0,0,0.12)]">
                            <AlertTriangle className="mx-auto mb-4 h-8 w-8 text-emerald-700" />
                            <h3 className="mb-2 font-display text-xl font-normal tracking-[-0.025em] text-gray-900">Responsible Disclosure</h3>
                            <p className="text-gray-600 mb-4 max-w-2xl mx-auto">
                                If you discover a security vulnerability, please report it to our security team. We appreciate responsible disclosure and will work with you to address the issue promptly.
                            </p>
                            <Button>
                                Report a Vulnerability
                            </Button>
                            <p className="mt-4 text-sm text-gray-600">-@gmail.com</p>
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
