/**
 * About Page
 * Company information, mission, team, and values.
 */
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Target, Heart, Zap, Users, Globe, Award, Sparkles, ArrowRight } from 'lucide-react';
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

export default function About() {
    const values = [
        {
            icon: <Target className="h-6 w-6" />,
            title: 'Mission-Driven',
            description: 'We exist to make hiring fairer, faster, and more effective for everyone involved.'
        },
        {
            icon: <Heart className="h-6 w-6" />,
            title: 'Human-Centered',
            description: 'Technology should enhance human decision-making, not replace it.'
        },
        {
            icon: <Zap className="h-6 w-6" />,
            title: 'Innovation First',
            description: 'We push the boundaries of what AI can do for HR, responsibly.'
        },
        {
            icon: <Users className="h-6 w-6" />,
            title: 'Inclusive Hiring',
            description: 'Our AI is designed to reduce bias and promote diverse workplaces.'
        }
    ];

    const stats = [
        { value: '2023', label: 'Founded' },
        { value: '50+', label: 'Team Members' },
        { value: '5,000+', label: 'Companies Served' },
        { value: '6M+', label: 'Resumes Analyzed' }
    ];

    const team = [
        { name: 'Sarah Chen', role: 'CEO & Co-Founder', bg: 'bg-emerald-100' },
        { name: 'Marcus Johnson', role: 'CTO & Co-Founder', bg: 'bg-blue-100' },
        { name: 'Elena Rodriguez', role: 'Head of AI', bg: 'bg-purple-100' },
        { name: 'David Park', role: 'Head of Product', bg: 'bg-orange-100' }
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

            {/* Hero Section */}
            <section className="pt-32 pb-16 px-6 bg-gradient-to-b from-emerald-50/50 to-white">
                <div className="max-w-4xl mx-auto text-center">
                    <motion.div
                        initial="hidden"
                        animate="visible"
                        variants={fadeInUp}
                    >
                        <div className="inline-flex items-center gap-2 bg-emerald-100 text-emerald-700 px-4 py-2 rounded-full text-sm font-medium mb-6">
                            <Sparkles className="h-4 w-4" />
                            Our Story
                        </div>
                        <h1 className="text-4xl md:text-5xl font-bold text-gray-900 mb-6">
                            Reimagining the Future<br />of Hiring
                        </h1>
                        <p className="text-xl text-gray-600 max-w-2xl mx-auto">
                            We&apos;re building the AI-powered platform that helps companies find incredible talent while giving every candidate a fair chance to shine.
                        </p>
                    </motion.div>
                </div>
            </section>

            {/* Stats */}
            <section className="py-12 px-6 bg-white">
                <motion.div
                    className="max-w-4xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-8"
                    initial="hidden"
                    whileInView="visible"
                    viewport={{ once: true }}
                    variants={staggerContainer}
                >
                    {stats.map((stat, i) => (
                        <motion.div key={i} variants={fadeInUp} className="text-center">
                            <div className="text-3xl font-bold text-emerald-600">{stat.value}</div>
                            <div className="text-sm text-gray-600 mt-1">{stat.label}</div>
                        </motion.div>
                    ))}
                </motion.div>
            </section>

            {/* Mission Section */}
            <section className="py-16 px-6 bg-gray-50">
                <div className="max-w-4xl mx-auto">
                    <motion.div
                        initial="hidden"
                        whileInView="visible"
                        viewport={{ once: true }}
                        variants={fadeInUp}
                        className="text-center"
                    >
                        <h2 className="text-3xl font-bold text-gray-900 mb-6">Our Mission</h2>
                        <p className="text-lg text-gray-600 mb-8">
                            Hirevexa was founded with a simple belief: hiring shouldn&apos;t be painful. Too many great candidates get overlooked, and too many recruiters waste time on repetitive tasks. We created an AI that understands resumes at a deeper level, helping teams make better decisions faster while ensuring no qualified candidate slips through the cracks.
                        </p>
                        <p className="text-lg text-gray-600">
                            Our vision is a world where the best talent connects with the right opportunities, regardless of background, network, or luck. We&apos;re using cutting-edge AI to make that vision a reality.
                        </p>
                    </motion.div>
                </div>
            </section>

            {/* Values */}
            <section className="py-16 px-6 bg-white">
                <div className="max-w-6xl mx-auto">
                    <motion.div
                        className="text-center mb-12"
                        initial="hidden"
                        whileInView="visible"
                        viewport={{ once: true }}
                        variants={fadeInUp}
                    >
                        <h2 className="text-3xl font-bold text-gray-900 mb-4">Our Values</h2>
                        <p className="text-gray-600">The principles that guide everything we do</p>
                    </motion.div>

                    <motion.div
                        className="grid md:grid-cols-4 gap-6"
                        initial="hidden"
                        whileInView="visible"
                        viewport={{ once: true }}
                        variants={staggerContainer}
                    >
                        {values.map((value, i) => (
                            <motion.div
                                key={i}
                                variants={fadeInUp}
                                className="p-6 bg-gray-50 rounded-2xl text-center hover:shadow-lg transition-shadow"
                            >
                                <div className="w-12 h-12 bg-emerald-100 rounded-xl flex items-center justify-center text-emerald-600 mx-auto mb-4">
                                    {value.icon}
                                </div>
                                <h3 className="font-semibold text-gray-900 mb-2">{value.title}</h3>
                                <p className="text-sm text-gray-600">{value.description}</p>
                            </motion.div>
                        ))}
                    </motion.div>
                </div>
            </section>

            {/*  Leadership Team  */}
            <section className="py-16 px-6 bg-gray-50">
                <div className="max-w-4xl mx-auto">
                    <motion.div
                        className="text-center mb-12"
                        initial="hidden"
                        whileInView="visible"
                        viewport={{ once: true }}
                        variants={fadeInUp}
                    >
                        <h2 className="text-3xl font-bold text-gray-900 mb-4">Leadership Team</h2>
                        <p className="text-gray-600">The people driving our mission forward</p>
                    </motion.div>

                    <motion.div
                        className="grid md:grid-cols-4 gap-6"
                        initial="hidden"
                        whileInView="visible"
                        viewport={{ once: true }}
                        variants={staggerContainer}
                    >
                        {team.map((member, i) => (
                            <motion.div
                                key={i}
                                variants={fadeInUp}
                                className="text-center"
                            >
                                <div className={`w-24 h-24 ${member.bg} rounded-2xl mx-auto mb-4 flex items-center justify-center`}>
                                    <Users className="h-10 w-10 text-gray-400" />
                                </div>
                                <h3 className="font-semibold text-gray-900">{member.name}</h3>
                                <p className="text-sm text-gray-600">{member.role}</p>
                            </motion.div>
                        ))}
                    </motion.div>
                </div>
            </section>

            {/* Global Presence */}
            <section className="py-16 px-6 bg-emerald-600 text-white">
                <div className="max-w-4xl mx-auto text-center">
                    <motion.div
                        initial="hidden"
                        whileInView="visible"
                        viewport={{ once: true }}
                        variants={fadeInUp}
                    >
                        <Globe className="h-12 w-12 mx-auto mb-6 text-emerald-200" />
                        <h2 className="text-3xl font-bold mb-4">Trusted Globally</h2>
                        <p className="text-lg text-emerald-100 mb-6">
                            From startups in San Francisco to enterprises in Singapore, Hirevexa powers hiring for companies across 40+ countries.
                        </p>
                        <div className="flex items-center justify-center gap-4">
                            <Award className="h-8 w-8 text-emerald-200" />
                            <span className="text-emerald-100">Winner, HR Tech Innovation Award 2025</span>
                        </div>
                    </motion.div>
                </div>
            </section>

            {/* CTA */}
            <section className="py-16 px-6 bg-white">
                <div className="max-w-4xl mx-auto text-center">
                    <motion.div
                        initial="hidden"
                        whileInView="visible"
                        viewport={{ once: true }}
                        variants={fadeInUp}
                    >
                        <h2 className="text-3xl font-bold text-gray-900 mb-4">Join the Team</h2>
                        <p className="text-gray-600 mb-8">
                            We&apos;re always looking for talented people who share our passion for transforming hiring.
                        </p>
                        <div className="flex flex-wrap justify-center gap-4">
                            <Button className="bg-emerald-600 hover:bg-emerald-700">
                                View Open Positions
                                <ArrowRight className="ml-2 h-4 w-4" />
                            </Button>
                            <Link to="/dashboard">
                                <Button variant="outline">
                                    Try Hirevexa Free
                                </Button>
                            </Link>
                        </div>
                    </motion.div>
                </div>
            </section>

            {/* Simple Footer */}
            <footer className="py-8 px-6 bg-gray-900 text-white">
                <div className="max-w-7xl mx-auto text-center">
                    <p className="text-gray-400 text-sm">© 2026 Hirevexa. All rights reserved.</p>
                </div>
            </footer>
        </div>
    );
}
