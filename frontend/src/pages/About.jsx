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

            {/* Hero Section */}
            <section className="pt-32 pb-16 px-6">
                <div className="max-w-4xl mx-auto text-center">
                    <motion.div
                        initial="hidden"
                        animate="visible"
                        variants={fadeInUp}
                    >
                        <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-gray-200 bg-white px-4 py-1.5 text-xs font-medium tracking-[0.18em] text-emerald-700 uppercase">
                            <Sparkles className="h-4 w-4" />
                            Our Story
                        </div>
                        <h1 className="mb-6 font-display text-4xl font-light tracking-[-0.045em] text-gray-900 md:text-6xl md:leading-[1.05]">
                            Reimagining the Future<br />of Hiring
                        </h1>
                        <p className="mx-auto max-w-2xl text-lg font-light leading-relaxed text-gray-600 sm:text-xl">
                            We&apos;re building the AI-powered platform that helps companies find incredible talent while giving every candidate a fair chance to shine.
                        </p>
                    </motion.div>
                </div>
            </section>

            {/* Stats */}
            <section className="py-12 px-6">
                <motion.div
                    className="max-w-4xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-8"
                    initial="hidden"
                    whileInView="visible"
                    viewport={{ once: true }}
                    variants={staggerContainer}
                >
                    {stats.map((stat, i) => (
                        <motion.div key={i} variants={fadeInUp} className="text-center">
                            <div className="font-display text-4xl font-light tracking-[-0.04em] text-emerald-700 tabular-nums">{stat.value}</div>
                            <div className="text-sm text-gray-600 mt-1">{stat.label}</div>
                        </motion.div>
                    ))}
                </motion.div>
            </section>

            {/* Mission Section */}
            <section className="py-16 px-6">
                <div className="max-w-4xl mx-auto">
                    <motion.div
                        initial="hidden"
                        whileInView="visible"
                        viewport={{ once: true }}
                        variants={fadeInUp}
                        className="text-center"
                    >
                        <h2 className="mb-6 font-display text-3xl font-light tracking-[-0.04em] text-gray-900 sm:text-4xl">Our Mission</h2>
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
            <section className="py-16 px-6">
                <div className="max-w-6xl mx-auto">
                    <motion.div
                        className="text-center mb-12"
                        initial="hidden"
                        whileInView="visible"
                        viewport={{ once: true }}
                        variants={fadeInUp}
                    >
                        <h2 className="mb-4 font-display text-3xl font-light tracking-[-0.04em] text-gray-900 sm:text-4xl">Our Values</h2>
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
                                className="rounded-2xl border border-gray-200/70 bg-white p-6 text-center"
                            >
                                <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
                                    {value.icon}
                                </div>
                                <h3 className="mb-2 font-medium text-gray-900">{value.title}</h3>
                                <p className="text-sm text-gray-600">{value.description}</p>
                            </motion.div>
                        ))}
                    </motion.div>
                </div>
            </section>

            {/*  Leadership Team  */}
            <section className="py-16 px-6">
                <div className="max-w-4xl mx-auto">
                    <motion.div
                        className="text-center mb-12"
                        initial="hidden"
                        whileInView="visible"
                        viewport={{ once: true }}
                        variants={fadeInUp}
                    >
                        <h2 className="mb-4 font-display text-3xl font-light tracking-[-0.04em] text-gray-900 sm:text-4xl">Leadership Team</h2>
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
                                    <Users className="h-8 w-8 text-gray-600" />
                                </div>
                                <h3 className="font-medium text-gray-900">{member.name}</h3>
                                <p className="text-sm text-gray-600">{member.role}</p>
                            </motion.div>
                        ))}
                    </motion.div>
                </div>
            </section>

            {/* Global Presence */}
            <section className="mx-4 my-8 rounded-[1.5rem] bg-emerald-700 px-6 py-16 text-white sm:mx-6">
                <div className="max-w-4xl mx-auto text-center">
                    <motion.div
                        initial="hidden"
                        whileInView="visible"
                        viewport={{ once: true }}
                        variants={fadeInUp}
                    >
                        <Globe className="mx-auto mb-6 h-8 w-8 text-emerald-200" />
                        <h2 className="mb-4 font-display text-3xl font-light tracking-[-0.04em] sm:text-4xl">Trusted Globally</h2>
                        <p className="text-lg text-emerald-100 mb-6">
                            From startups in San Francisco to enterprises in Singapore, Hirevexa powers hiring for companies across 40+ countries.
                        </p>
                        <div className="flex items-center justify-center gap-4">
                            <Award className="h-6 w-6 text-emerald-200" />
                            <span className="text-emerald-100">Winner, HR Tech Innovation Award 2025</span>
                        </div>
                    </motion.div>
                </div>
            </section>

            {/* CTA */}
            <section className="py-16 px-6">
                <div className="max-w-4xl mx-auto text-center">
                    <motion.div
                        initial="hidden"
                        whileInView="visible"
                        viewport={{ once: true }}
                        variants={fadeInUp}
                    >
                        <h2 className="mb-4 font-display text-3xl font-light tracking-[-0.04em] text-gray-900 sm:text-4xl">Join the Team</h2>
                        <p className="text-gray-600 mb-8">
                            We&apos;re always looking for talented people who share our passion for transforming hiring.
                        </p>
                        <div className="flex flex-wrap justify-center gap-4">
                            <Button>
                                View Open Positions
                                <ArrowRight className="ml-2 h-4 w-4" />
                            </Button>
                            <Button asChild variant="outline"><Link to="/dashboard">
                                    Try Hirevexa Free
                                </Link></Button>
                        </div>
                    </motion.div>
                </div>
            </section>

            {/* Simple Footer */}
            <footer className="border-t border-gray-200/70 px-6 py-8">
                <div className="max-w-7xl mx-auto text-center">
                    <p className="text-sm text-gray-600">© 2026 Hirevexa. All rights reserved.</p>
                </div>
            </footer>
        </div>
    );
}
