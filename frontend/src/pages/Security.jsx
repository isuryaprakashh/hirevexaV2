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
                <div className="max-w-6xl mx-auto">
                    <motion.div
                        initial="hidden"
                        animate="visible"
                        variants={fadeInUp}
                    >
                        {/* Header */}
                        <div className="text-center mb-16">
                            <div className="inline-flex items-center justify-center w-16 h-16 bg-emerald-100 rounded-2xl mb-6">
                                <Shield className="h-8 w-8 text-emerald-600" />
                            </div>
                            <h1 className="text-4xl font-bold text-gray-900 mb-4">Security at Hirevexa</h1>
                            <p className="text-xl text-gray-600 max-w-2xl mx-auto">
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
                                    className="p-6 bg-gray-50 rounded-2xl border border-gray-100 hover:border-emerald-200 transition-all"
                                >
                                    <div className="w-12 h-12 bg-emerald-100 rounded-xl flex items-center justify-center text-emerald-600 mb-4">
                                        {feature.icon}
                                    </div>
                                    <h3 className="text-lg font-semibold text-gray-900 mb-2">{feature.title}</h3>
                                    <p className="text-gray-600">{feature.description}</p>
                                </motion.div>
                            ))}
                        </motion.div>

                        {/* Certifications */}
                        <div className="mb-16">
                            <h2 className="text-2xl font-bold text-gray-900 text-center mb-8">Certifications & Compliance</h2>
                            <div className="flex flex-wrap justify-center gap-4">
                                {certifications.map((cert, i) => (
                                    <motion.div
                                        key={i}
                                        variants={fadeInUp}
                                        className="flex items-center gap-2 px-4 py-3 bg-emerald-50 rounded-xl border border-emerald-100"
                                    >
                                        <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                                        <span className="font-medium text-gray-900">{cert.name}</span>
                                        <span className="text-sm text-emerald-600">{cert.status}</span>
                                    </motion.div>
                                ))}
                            </div>
                        </div>

                        {/* Security Practices */}
                        <div className="grid md:grid-cols-2 gap-8 mb-16">
                            <div className="p-6 bg-gray-50 rounded-2xl">
                                <h3 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
                                    <Globe className="h-5 w-5 text-emerald-600" />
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
                                            <CheckCircle2 className="h-5 w-5 text-emerald-600 flex-shrink-0 mt-0.5" />
                                            {item}
                                        </li>
                                    ))}
                                </ul>
                            </div>

                            <div className="p-6 bg-gray-50 rounded-2xl">
                                <h3 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
                                    <Key className="h-5 w-5 text-emerald-600" />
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
                                            <CheckCircle2 className="h-5 w-5 text-emerald-600 flex-shrink-0 mt-0.5" />
                                            {item}
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        </div>

                        {/* Vulnerability Reporting */}
                        <div className="p-8 bg-emerald-50 rounded-2xl text-center">
                            <AlertTriangle className="h-10 w-10 text-emerald-600 mx-auto mb-4" />
                            <h3 className="text-xl font-bold text-gray-900 mb-2">Responsible Disclosure</h3>
                            <p className="text-gray-600 mb-4 max-w-2xl mx-auto">
                                If you discover a security vulnerability, please report it to our security team. We appreciate responsible disclosure and will work with you to address the issue promptly.
                            </p>
                            <Button className="bg-emerald-600 hover:bg-emerald-700">
                                Report a Vulnerability
                            </Button>
                            <p className="text-sm text-gray-500 mt-4">-@gmail.com</p>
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
