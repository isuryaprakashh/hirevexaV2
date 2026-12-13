/**
 * Demo mode: seed data.
 *
 * Everything here is fictional: people, companies, jobs and live listings.
 * `seed.js` turns it into the starting state of the mock API.
 */

const resume = (lines) => lines.join('\n');

/** Requirements of the full-stack job; the fixed similarities below line up with these. */
export const FULLSTACK_REQUIREMENTS = [
    { requirement: '5+ years building production web applications', section: 'experience' },
    { requirement: 'React and TypeScript on the frontend', section: 'skills' },
    { requirement: 'Node.js services backed by PostgreSQL', section: 'experience' },
    { requirement: 'Deploying and operating on AWS', section: 'experience' },
    { requirement: 'Leading projects and mentoring engineers', section: 'summary' },
];

/** One similarity (0-1) per requirement, in order. */
const breakdown = (...similarities) =>
    FULLSTACK_REQUIREMENTS.map((item, i) => ({ ...item, similarity: similarities[i] }));

/**
 * The five original fictional candidates, all applying to the full-stack job.
 * `score`, `semanticScore`, `llmScore` and `scoreBreakdown` are fixed here so the
 * demo always tells the same story; `insights` feeds the simulated Ask AI.
 */
export const CORE_PEOPLE = [
    {
        id: 'demo_priya',
        name: 'Priya Raman',
        email: 'priya.raman@example.com',
        phone: '+1 555 0134',
        score: 91,
        yearsExperience: 7,
        semanticScore: 89,
        llmScore: 93,
        scoreBreakdown: breakdown(0.93, 0.95, 0.9, 0.84, 0.88),
        links: ['https://example.com/priya-raman'],
        notes: 'Strong match. 7 years of full-stack experience that maps directly to the role: React and TypeScript on the frontend, Node.js and PostgreSQL on the backend, and hands-on AWS. Has led a team of 5 and owned a migration end-to-end. Only gap is limited Kubernetes exposure.',
        insights: {
            years: 7,
            strengths: [
                'Deep React + TypeScript experience, including a design system used by 6 teams',
                'Led a 5-person team through a monolith-to-services migration',
                'Quantifies impact: cut page load time by 42% and infra cost by 18%',
            ],
            gaps: [
                'Kubernetes is listed only as "familiar": probe for hands-on depth',
                'No mention of on-call or incident ownership',
            ],
            experience: [
                'Senior Software Engineer at Northwind Labs (2021 - present)',
                'Software Engineer at Brightpath (2018 - 2021)',
                'B.Tech in Computer Science, 2018',
            ],
        },
        resumeText: resume([
            'Priya Raman',
            'priya.raman@example.com | +1 555 0134 | linkedin.com/in/priya-raman-demo',
            '',
            'SUMMARY',
            'Senior full-stack engineer with 7 years of experience building SaaS products.',
            'Comfortable across React, TypeScript, Node.js, PostgreSQL and AWS.',
            '',
            'EXPERIENCE',
            'Senior Software Engineer - Northwind Labs (2021 - Present)',
            '- Led a team of 5 migrating a monolith to Node.js services on AWS (ECS, RDS, SQS)',
            '- Built a React + TypeScript design system adopted by 6 product teams',
            '- Cut median page load time by 42% and infrastructure cost by 18%',
            '',
            'Software Engineer - Brightpath (2018 - 2021)',
            '- Shipped GraphQL APIs backed by PostgreSQL serving 2M requests per day',
            '- Introduced Docker-based CI pipelines, reducing build time from 14 to 5 minutes',
            '',
            'EDUCATION',
            'B.Tech, Computer Science (2018)',
            '',
            'SKILLS',
            'React, TypeScript, Node.js, GraphQL, PostgreSQL, AWS, Docker, Jest, Kubernetes (familiar)',
        ]),
    },
    {
        id: 'demo_marcus',
        name: 'Marcus Oyelaran',
        email: 'marcus.oyelaran@example.com',
        phone: '+1 555 0177',
        score: 84,
        yearsExperience: 6,
        semanticScore: 81,
        llmScore: 87,
        scoreBreakdown: breakdown(0.9, 0.52, 0.71, 0.94, 0.86),
        links: ['https://example.com/marcus-oyelaran'],
        notes: 'Good match with a backend lean. Excellent infrastructure depth (Kubernetes, Terraform, AWS) and solid Python/Django. Frontend experience is real but lighter: React used on internal tools rather than customer-facing products. Worth a technical screen focused on frontend architecture.',
        insights: {
            years: 6,
            strengths: [
                'Runs production Kubernetes clusters and owns the on-call rotation',
                'Designed a payments service handling 300 requests per second',
                'Mentors junior engineers and runs architecture reviews',
            ],
            gaps: [
                'React experience is mostly internal tooling',
                'No TypeScript listed, and the role uses it heavily',
            ],
            experience: [
                'Staff Engineer at Kestrel Pay (2022 - present)',
                'Backend Engineer at Lumen Freight (2019 - 2022)',
                'B.Sc. in Software Engineering, 2019',
            ],
        },
        resumeText: resume([
            'Marcus Oyelaran',
            'marcus.oyelaran@example.com | +1 555 0177',
            '',
            'SUMMARY',
            'Backend-leaning full-stack engineer with 6 years of experience in fintech and logistics.',
            '',
            'EXPERIENCE',
            'Staff Engineer - Kestrel Pay (2022 - Present)',
            '- Designed a payments service in Python handling 300 requests per second',
            '- Operates Kubernetes clusters on AWS with Terraform; owns the on-call rotation',
            '- Runs weekly architecture reviews and mentors 3 junior engineers',
            '',
            'Backend Engineer - Lumen Freight (2019 - 2022)',
            '- Built Django REST APIs and PostgreSQL schemas for shipment tracking',
            '- Created internal dashboards in React for the operations team',
            '',
            'EDUCATION',
            'B.Sc., Software Engineering (2019)',
            '',
            'SKILLS',
            'Python, Django, PostgreSQL, Docker, Kubernetes, Terraform, AWS, React, REST',
        ]),
    },
    {
        id: 'demo_elena',
        name: 'Elena Kowalczyk',
        email: 'elena.kowalczyk@example.com',
        phone: '+1 555 0162',
        score: 73,
        yearsExperience: 5,
        semanticScore: 70,
        llmScore: 76,
        scoreBreakdown: breakdown(0.82, 0.96, 0.48, 0.22, 0.61),
        links: [],
        notes: 'Partial match. Outstanding frontend craft (React, accessibility, design systems) but backend experience is limited to small Node.js services. Could succeed in the role with support, or be a stronger fit for a frontend-focused opening.',
        insights: {
            years: 5,
            strengths: [
                'Accessibility expertise: took a product to WCAG 2.1 AA',
                'Built a component library with 80+ components and visual regression tests',
                'Strong collaboration with design; ran usability sessions herself',
            ],
            gaps: [
                'Backend work limited to small Node.js services, no database design',
                'No cloud or deployment ownership mentioned',
            ],
            experience: [
                'Senior Frontend Engineer at Orbit Health (2021 - present)',
                'Frontend Developer at Pixel Foundry (2019 - 2021)',
                'B.A. in Interaction Design, 2019',
            ],
        },
        resumeText: resume([
            'Elena Kowalczyk',
            'elena.kowalczyk@example.com | +1 555 0162',
            '',
            'SUMMARY',
            'Frontend specialist with 5 years of experience in React and design systems.',
            '',
            'EXPERIENCE',
            'Senior Frontend Engineer - Orbit Health (2021 - Present)',
            '- Built a React + TypeScript component library with 80+ components',
            '- Brought the patient portal to WCAG 2.1 AA compliance',
            '- Wrote small Node.js services to back GraphQL queries',
            '',
            'Frontend Developer - Pixel Foundry (2019 - 2021)',
            '- Delivered marketing sites and dashboards in JavaScript and React',
            '',
            'EDUCATION',
            'B.A., Interaction Design (2019)',
            '',
            'SKILLS',
            'React, TypeScript, JavaScript, GraphQL, Node.js, Design, Accessibility, Storybook',
        ]),
    },
    {
        id: 'demo_daniel',
        name: 'Daniel Achterberg',
        email: 'daniel.achterberg@example.com',
        phone: '+1 555 0119',
        score: 66,
        yearsExperience: 9,
        semanticScore: 62,
        llmScore: 70,
        scoreBreakdown: breakdown(0.88, 0.18, 0.44, 0.67, 0.83),
        links: [],
        notes: 'Moderate match. Very experienced engineer, but in a different stack (Java, Spring, Oracle). Fundamentals in API design and SQL transfer well; React and Node.js would need to be learned on the job. Seniority expectations and ramp-up time should be discussed early.',
        insights: {
            years: 9,
            strengths: [
                '9 years of experience and deep SQL / data-modelling knowledge',
                'Has owned systems with strict uptime requirements',
                'Recently completed AWS Solutions Architect certification',
            ],
            gaps: [
                'No React, TypeScript or Node.js in professional work',
                'Mostly large-enterprise release cycles (quarterly), not continuous delivery',
            ],
            experience: [
                'Lead Developer at Harbor Insurance Group (2017 - present)',
                'Java Developer at Castellan Systems (2015 - 2017)',
                'M.Sc. in Computer Science, 2015',
            ],
        },
        resumeText: resume([
            'Daniel Achterberg',
            'daniel.achterberg@example.com | +1 555 0119',
            '',
            'SUMMARY',
            'Enterprise Java developer with 9 years of experience in insurance systems.',
            '',
            'EXPERIENCE',
            'Lead Developer - Harbor Insurance Group (2017 - Present)',
            '- Leads a team of 8 maintaining a claims platform in Java and Spring',
            '- Designed REST APIs and SQL schemas for policy administration',
            '- Moved batch workloads to AWS using Docker containers',
            '',
            'Java Developer - Castellan Systems (2015 - 2017)',
            '- Built reporting modules against Oracle databases',
            '',
            'EDUCATION',
            'M.Sc., Computer Science (2015)',
            '',
            'CERTIFICATIONS',
            'AWS Certified Solutions Architect - Associate',
            '',
            'SKILLS',
            'Java, Spring, SQL, Oracle, REST, AWS, Docker',
        ]),
    },
    {
        id: 'demo_aisha',
        name: 'Aisha Bello',
        email: 'aisha.bello@example.com',
        phone: '+1 555 0148',
        score: 48,
        yearsExperience: 1,
        semanticScore: 45,
        llmScore: 51,
        scoreBreakdown: breakdown(0.21, 0.34, 0.26, 0.12, 0.15),
        links: [],
        notes: 'Weak match for a senior role. Promising recent graduate with one internship and good project work, but well short of the 5+ years required. Consider for a junior or graduate opening instead.',
        insights: {
            years: 1,
            strengths: [
                'Clear, well-documented personal projects on GitHub',
                'Internship delivered a dashboard used by the sales team',
                'Fast learner: picked up SQL and Python within the internship',
            ],
            gaps: [
                'Under 1 year of professional experience against a 5+ year requirement',
                'No production ownership, cloud or team-lead experience',
            ],
            experience: [
                'Data Analyst Intern at Meridian Retail (2025, 6 months)',
                'B.Sc. in Information Systems, 2025',
            ],
        },
        resumeText: resume([
            'Aisha Bello',
            'aisha.bello@example.com | +1 555 0148',
            '',
            'SUMMARY',
            'Recent Information Systems graduate looking for a first full-time engineering role.',
            '',
            'EXPERIENCE',
            'Data Analyst Intern - Meridian Retail (2025, 6 months)',
            '- Built a sales dashboard with Python and SQL used weekly by the sales team',
            '',
            'PROJECTS',
            '- Budget tracker web app in JavaScript',
            '- Course-scheduling tool in Python',
            '',
            'EDUCATION',
            'B.Sc., Information Systems (2025)',
            '',
            'SKILLS',
            'Python, SQL, JavaScript, Excel',
        ]),
    },
];

/** People added for the wider pipeline. Their analysis is computed by the simulator. */
export const EXTRA_PEOPLE = [
    {
        // The demo candidate account (see DEMO_CANDIDATE): their saved resume and applications.
        id: 'demo_sam',
        name: 'Sam Okafor',
        email: 'sam.okafor@example.com',
        phone: '+1 555 0162',
        resumeText: resume([
            'Sam Okafor',
            'sam.okafor@example.com | +1 555 0162 | github.com/sam-okafor-demo',
            '',
            'SUMMARY',
            'Frontend engineer with 5 years of experience building product interfaces in React and TypeScript, with a strong eye for design systems.',
            '',
            'EXPERIENCE',
            'Frontend Engineer - Lumen Health (2022 - Present)',
            '- Led the rebuild of the patient booking flow in React and TypeScript, raising completed bookings by 14%',
            '- Built a shared component library in Figma and React adopted by 4 product teams',
            '- Responsible for accessibility reviews across the web app',
            '- Worked on the Node.js API layer that serves appointment data to the web and mobile apps, and helped the team move it from REST endpoints to GraphQL over two quarters',
            '',
            'Junior Developer - Kestrel Studio (2020 - 2022)',
            '- Shipped 20+ marketing sites for clients in JavaScript and PostgreSQL-backed CMSs',
            '- Helped with user research sessions and prototyping for new client products',
            '',
            'EDUCATION',
            'B.A., Interaction Design (2020)',
            '',
            'SKILLS',
            'React, TypeScript, JavaScript, Node.js, GraphQL, Figma, Design systems, Accessibility, Prototyping',
        ]),
    },
    {
        id: 'demo_wei',
        name: 'Wei Zhang',
        email: 'wei.zhang@example.com',
        phone: '+1 555 0181',
        resumeText: resume([
            'Wei Zhang',
            'wei.zhang@example.com | +1 555 0181 | github.com/wei-zhang-demo',
            '',
            'SUMMARY',
            'Full-stack engineer with 8 years of experience building production web applications for marketplaces.',
            '',
            'EXPERIENCE',
            'Principal Engineer - Tallgrass Market (2020 - Present)',
            '- Led the checkout rewrite in React and TypeScript, lifting conversion by 6%',
            '- Built Node.js services backed by PostgreSQL handling 900 orders per minute',
            '- Deploying and operating 30 services on AWS with Kubernetes; mentoring 4 engineers',
            '',
            'Software Engineer - Fernhill Travel (2017 - 2020)',
            '- Shipped search APIs in Node.js and a booking flow in React',
            '',
            'EDUCATION',
            'M.Sc., Computer Science (2017)',
            '',
            'SKILLS',
            'React, TypeScript, Node.js, PostgreSQL, AWS, Docker, Kubernetes, GraphQL',
        ]),
    },
    {
        id: 'demo_tomas',
        name: 'Tomas Lindqvist',
        email: 'tomas.lindqvist@example.com',
        phone: '+1 555 0125',
        resumeText: resume([
            'Tomas Lindqvist',
            'tomas.lindqvist@example.com | +1 555 0125',
            '',
            'SUMMARY',
            'Full-stack developer with 4 years of experience at early-stage startups.',
            '',
            'EXPERIENCE',
            'Software Developer - Pebble Events (2022 - Present)',
            '- Built the ticketing web application in React and Node.js with MongoDB',
            '- Set up Docker-based deployments and basic monitoring',
            '',
            'Junior Developer - Studio Arkiv (2021 - 2022)',
            '- Built client websites in JavaScript and maintained REST APIs',
            '',
            'EDUCATION',
            'B.Sc., Computer Engineering (2021)',
            '',
            'SKILLS',
            'React, JavaScript, Node.js, MongoDB, Docker, REST',
        ]),
    },
    {
        id: 'demo_sofia',
        name: 'Sofia Marchetti',
        email: 'sofia.marchetti@example.com',
        phone: '+1 555 0156',
        resumeText: resume([
            'Sofia Marchetti',
            'sofia.marchetti@example.com | +1 555 0156 | example.com/sofia-marchetti',
            '',
            'SUMMARY',
            'Product designer with 6 years of experience designing B2B web products end to end.',
            '',
            'EXPERIENCE',
            'Senior Product Designer - Lantern Analytics (2021 - Present)',
            '- Led the redesign of the reporting product in Figma, raising task success from 61% to 88%',
            '- Planned and ran user research with 40 customers and turned findings into the roadmap',
            '- Built and maintained the design system with engineering; audited accessibility to WCAG 2.1 AA',
            '',
            'Product Designer - Quill Commerce (2019 - 2021)',
            '- Prototyping and usability testing for the merchant onboarding flow',
            '',
            'EDUCATION',
            'B.A., Communication Design (2019)',
            '',
            'SKILLS',
            'Figma, Design systems, User research, Prototyping, Accessibility',
        ]),
    },
    {
        id: 'demo_kwame',
        name: 'Kwame Mensah',
        email: 'kwame.mensah@example.com',
        phone: '+1 555 0193',
        resumeText: resume([
            'Kwame Mensah',
            'kwame.mensah@example.com | +1 555 0193',
            '',
            'SUMMARY',
            'Product designer with 4 years of experience in consumer mobile and web apps.',
            '',
            'EXPERIENCE',
            'Product Designer - Sunbird Mobility (2022 - Present)',
            '- Designed the rider booking flow in Figma and shipped it with two engineering squads',
            '- Prototyping of new concepts for quarterly discovery sprints',
            '',
            'UI Designer - Copperleaf Agency (2021 - 2022)',
            '- Delivered visual design for 12 client web products',
            '',
            'EDUCATION',
            'B.Des., Interaction Design (2021)',
            '',
            'SKILLS',
            'Figma, Prototyping, Visual design, Design systems',
        ]),
    },
    {
        id: 'demo_lucia',
        name: 'Lucia Fernandez',
        email: 'lucia.fernandez@example.com',
        phone: '+1 555 0102',
        resumeText: resume([
            'Lucia Fernandez',
            'lucia.fernandez@example.com | +1 555 0102',
            '',
            'SUMMARY',
            'Junior designer with 2 years of experience, moving from marketing design into product.',
            '',
            'EXPERIENCE',
            'Designer - Brio Foods (2024 - Present)',
            '- Designed landing pages and email campaigns; built a small component kit in Figma',
            '- Ran 5 usability sessions for the loyalty web app',
            '',
            'EDUCATION',
            'B.A., Graphic Design (2024)',
            '',
            'SKILLS',
            'Figma, Illustration, Prototyping',
        ]),
    },
    {
        id: 'demo_noor',
        name: 'Noor Haddad',
        email: 'noor.haddad@example.com',
        phone: '+1 555 0170',
        resumeText: resume([
            'Noor Haddad',
            'noor.haddad@example.com | +1 555 0170 | linkedin.com/in/noor-haddad-demo',
            '',
            'SUMMARY',
            'Data analyst with 5 years of experience turning product and revenue data into decisions.',
            '',
            'EXPERIENCE',
            'Senior Data Analyst - Marlow Subscriptions (2022 - Present)',
            '- Built the revenue reporting model in SQL and dbt, replacing 14 manual Excel reports',
            '- Designed Tableau dashboards used weekly by 60 people across sales and finance',
            '- Ran pricing experiments and presented findings with clear statistics to non-technical stakeholders',
            '',
            'Data Analyst - Greyfriars Logistics (2020 - 2022)',
            '- Automated delivery reporting in Python and SQL',
            '',
            'EDUCATION',
            'B.Sc., Statistics (2020)',
            '',
            'SKILLS',
            'SQL, Python, Tableau, dbt, Statistics, Excel',
        ]),
    },
    {
        id: 'demo_ben',
        name: 'Ben Carter',
        email: 'ben.carter@example.com',
        phone: '+1 555 0144',
        resumeText: resume([
            'Ben Carter',
            'ben.carter@example.com | +1 555 0144',
            '',
            'SUMMARY',
            'Analyst with 3 years of experience in retail operations reporting.',
            '',
            'EXPERIENCE',
            'Operations Analyst - Hollis & Reed (2023 - Present)',
            '- Maintains weekly stock and sales reporting in Excel and SQL',
            '- Built a store performance dashboard for 25 store managers',
            '',
            'EDUCATION',
            'B.A., Economics (2023)',
            '',
            'SKILLS',
            'Excel, SQL, Reporting',
        ]),
    },
];

/** The recruiter the demo is signed in as. */
export const DEMO_USER = { id: 'u_demo', name: 'Dana Whitfield', email: 'dana@alder.example', company: 'Alder Systems', role: 'recruiter' };

/** The candidate account the demo switches to. Their applications are matched by email, as in the real API. */
export const DEMO_CANDIDATE = { id: 'u_cand', name: 'Sam Okafor', email: 'sam.okafor@example.com', role: 'candidate', person: 'demo_sam' };

/** The platform admin the demo switches to. */
export const DEMO_ADMIN = { id: 'u_admin', name: 'Riley Admin', email: 'admin@hirevexa.example', role: 'admin' };

/** The demo candidate's profile fields beyond name and email. */
export const DEMO_CANDIDATE_PROFILE = { phone: '+1 555 0162', headline: 'Frontend engineer, design systems', location: 'Toronto, Canada' };

/** Jobs the demo candidate saved: [kind, ref, days ago]. Titles are looked up when the state is built. */
export const DEMO_SAVED = [
    ['live', 'remotive:48201', 1],
    ['hirevexa', 'product-designer-m4q9', 3],
    ['live', 'remoteok:1093980', 4],
];

/**
 * Other people on the platform, for the admin area: first names and last
 * names are combined into users who signed up over the last 30 days.
 */
export const PLATFORM_FIRST = ['Avery', 'Jordan', 'Mina', 'Theo', 'Ines', 'Kofi', 'Lena', 'Ravi', 'Hana', 'Owen', 'Zara', 'Mateo', 'Yuki', 'Nadia', 'Felix', 'Amara'];
export const PLATFORM_LAST = ['Brooks', 'Castillo', 'Dahl', 'Eze', 'Fischer', 'Grant', 'Haddad', 'Ito', 'Jensen', 'Khan', 'Lopez', 'Moreau'];
export const PLATFORM_COMPANIES = ['Brightline Labs', 'Cedar & Co', 'Northgate Freight', 'Orchid Health', 'Quill Media', 'Ridgeway Bank'];
export const PLATFORM_JOB_TITLES = [
    'Backend Engineer', 'Customer Support Lead', 'Marketing Manager', 'Mobile Developer', 'Data Scientist',
    'Account Executive', 'QA Engineer', 'Office Manager', 'Security Engineer', 'Content Designer', 'Finance Analyst', 'Recruiter',
];

/** Jobs the demo starts with. Assessments are drafted by the simulator at seed time. */
export const JOB_SPECS = [
    {
        key: 'fullstack',
        id: 'j_1',
        slug: 'senior-full-stack-engineer-x7k2',
        title: 'Senior Full-Stack Engineer',
        location: 'Remote',
        employment_type: 'Full-time',
        daysAgo: 9,
        requirements: FULLSTACK_REQUIREMENTS.map((item) => item.requirement),
        description: resume([
            'Alder Systems builds scheduling software for field service teams. We are hiring a senior engineer to own features across the stack, from the React app our customers use every day to the Node.js services behind it.',
            '',
            'What you will do',
            'Design, build and operate customer-facing features in React and TypeScript. Write Node.js services backed by PostgreSQL, deploy them on AWS with Docker, and keep them healthy in production. Lead projects from idea to launch and mentor other engineers.',
            '',
            'What we are looking for',
            '5+ years building production web applications, strong React and TypeScript, experience with Node.js and PostgreSQL, and comfort operating services on AWS. GraphQL experience is a plus.',
        ]),
    },
    {
        key: 'designer',
        id: 'j_2',
        slug: 'product-designer-m4q9',
        title: 'Product Designer',
        location: 'Berlin or remote (EU)',
        employment_type: 'Full-time',
        daysAgo: 6,
        description: resume([
            'We are looking for a product designer to own the dispatcher experience at Alder Systems, working with one product manager and six engineers.',
            '',
            'Requirements',
            '- 3+ years designing web or mobile products end to end',
            '- Fluent in Figma, from early prototyping to detailed specs',
            '- Plans and runs user research and turns findings into decisions',
            '- Has contributed to design systems alongside engineers',
            '- Designs for accessibility from the start',
        ]),
    },
    {
        key: 'analyst',
        id: 'j_3',
        slug: 'data-analyst-b8t3',
        title: 'Data Analyst',
        location: 'London (hybrid)',
        employment_type: 'Contract',
        daysAgo: 3,
        description: resume([
            'A six-month contract helping our revenue team understand retention. You will own reporting and answer open questions with data.',
            '',
            'Requirements',
            '- 2+ years as an analyst working with product or revenue data',
            '- Strong SQL, including window functions and query tuning',
            '- Builds dashboards in Tableau that people actually use',
            '- Solid statistics: experiments, confidence intervals, significance',
            '- Python for analysis and automation',
        ]),
    },
];

/**
 * Where each person starts. `mcq` is how many multiple-choice questions they
 * get right, `tier` picks answers from the banks below, `answered` is how many
 * interview questions they have answered so far (null: not started).
 */
export const SEED_PLAN = [
    { person: 'demo_priya', job: 'fullstack', stage: 'assessed', minutesAgo: 95, mcq: 6, tier: 'strong', answered: 2 },
    { person: 'demo_marcus', job: 'fullstack', stage: 'shortlisted', minutesAgo: 2890, mcq: 5, tier: 'strong', answered: 5, notes: 'Great systems depth. Check frontend ownership in the panel round.' },
    { person: 'demo_wei', job: 'fullstack', stage: 'interviewed', minutesAgo: 1320, mcq: 6, tier: 'strong', answered: 5 },
    { person: 'demo_elena', job: 'fullstack', stage: 'interviewed', minutesAgo: 4400, mcq: 4, tier: 'mid', answered: 5 },
    { person: 'demo_daniel', job: 'fullstack', stage: 'assessed', minutesAgo: 310, mcq: 3, tier: 'mid', answered: null },
    { person: 'demo_tomas', job: 'fullstack', stage: 'applied', minutesAgo: 22, mcq: null, tier: null, answered: null },
    { person: 'demo_aisha', job: 'fullstack', stage: 'rejected', minutesAgo: 7300, mcq: 2, tier: 'weak', answered: null, notes: 'Too junior for this role. Keep in mind for the graduate programme.' },
    { person: 'demo_sofia', job: 'designer', stage: 'hired', minutesAgo: 7900, mcq: 6, tier: 'strong', answered: 5, notes: 'Offer accepted. Starts on the 6th.' },
    { person: 'demo_kwame', job: 'designer', stage: 'interviewed', minutesAgo: 2100, mcq: 4, tier: 'mid', answered: 5 },
    { person: 'demo_lucia', job: 'designer', stage: 'applied', minutesAgo: 170, mcq: null, tier: null, answered: null },
    { person: 'demo_noor', job: 'analyst', stage: 'shortlisted', minutesAgo: 1600, mcq: 6, tier: 'strong', answered: 5 },
    { person: 'demo_ben', job: 'analyst', stage: 'assessed', minutesAgo: 480, mcq: 3, tier: 'weak', answered: null },
    // The demo candidate: one with the interview still to do, one under review, one not selected.
    { person: 'demo_sam', job: 'fullstack', stage: 'assessed', minutesAgo: 260, mcq: 4, tier: 'mid', answered: null },
    { person: 'demo_sam', job: 'designer', stage: 'interviewed', minutesAgo: 3100, mcq: 5, tier: 'strong', answered: 5 },
    { person: 'demo_sam', job: 'analyst', stage: 'rejected', minutesAgo: 5200, mcq: 2, tier: 'weak', answered: null, notes: 'Strong frontend profile, not an analyst.' },
];

/** Priya's two answers so far: the interview the demo opens mid-way through. */
export const PRIYA_ANSWERS = [
    'At Northwind Labs I led the migration of our billing module from a monolith to Node.js services on AWS. ' +
    'I designed the service boundaries, built the React + TypeScript admin UI and owned the rollout. ' +
    'We moved 40k customers with zero downtime and cut page load time by 42%.',
    'The main trade-off was whether to split the database up front. We kept a shared PostgreSQL instance first ' +
    'to ship faster, and added an outbox pattern so we could separate it later.',
];

/** Interview script. `{skill}` and `{skill2}` are filled from the candidate's resume. */
export const INTERVIEW_QUESTIONS = [
    'To start, walk me through a recent project where you used {skill} end to end. What was your role?',
    'What was the hardest trade-off on that project, and how did you decide?',
    'Tell me about a time something went wrong after launch. How did you find the root cause?',
    'How would you approach a piece of work involving {skill2} that has to hold up as demand grows tenfold?',
    'Describe a time you disagreed with a teammate about the right approach. What happened?',
    'What is something you changed your mind about in the last year, and why?',
    'How do you decide what not to do when everything looks urgent?',
    'What would you want to learn in your first three months here?',
];

/** Scripted interview answers by quality tier, one per question above. */
export const INTERVIEW_ANSWERS = {
    strong: [
        'On my last project I led the work from the first brief to launch using {skill}. I built the first version in 3 weeks, ran it with 5 pilot customers and owned the rollout to all 400 accounts. The result was a 30% drop in support tickets, because we fixed the two steps people got stuck on.',
        'The hardest trade-off was speed against completeness. We decided to ship a narrower first version because the team needed feedback more than features, and I wrote down what we were deferring so nothing was lost. It meant 2 weeks of rework later, which was still cheaper than guessing.',
        'A release doubled error rates within an hour. I led the investigation, rolled back first, then compared the two versions and found a timeout that only appeared under real load. We added a check to the release process so that the same class of problem is caught before launch.',
        'I would start by measuring where the limit is today instead of guessing, because the bottleneck is rarely where people expect. Then I would remove the biggest constraint first, set a budget for the rest, and test at 10x with realistic data before committing to a redesign.',
        'A colleague wanted to rebuild a module and I wanted to patch it. We wrote the two options down with costs, and I ran a 2-day spike to test the riskiest assumption. The result showed the rebuild was justified, so I changed my position and helped plan it.',
    ],
    mid: [
        'I worked on a project using {skill} last year. I built most of the main features and worked with the team to get it released. It went well and the customers were happy with it.',
        'We had to choose between doing it quickly and doing it properly. We decided to go for the quick option because of the deadline, and cleaned some of it up afterwards.',
        'There was a problem after one release where a page stopped loading. I looked at the logs with a colleague and we found the cause in a recent change, then fixed it the same day.',
        'I would look at what is slow first and improve that. Caching usually helps, and I would also talk to the team about whether the design needs to change.',
        'I disagreed with a teammate about which tool to use. We talked it through in a meeting and in the end went with their suggestion, which worked fine.',
    ],
    weak: [
        'I have used it on a few projects.',
        'There were some trade-offs but it worked out.',
        'Not really, things usually went fine.',
        'I would make it faster.',
        'We usually agree on most things.',
    ],
};

/** Scripted short answers for the two written assessment questions, by tier. */
export const SHORT_ANSWERS = {
    strong: [
        'I led a 4-month project to replace a manual weekly process. I owned the design and the first release, worked with 3 teammates, and we cut the turnaround from 2 days to 20 minutes. I chose the simplest approach first because the team had to maintain it afterwards.',
        'First I would list everything that is open and ask each stakeholder what breaks if it slips, because priorities are rarely what the ticket says. Then I would agree a cut-down plan for the next 2 weeks, ship one visible thing early, and send a short written update twice a week.',
    ],
    mid: [
        'I worked on a project to improve an internal tool. I did most of the implementation and it was released on time. People found it easier to use than the old one.',
        'I would talk to the team to understand the status, then make a plan and start with the most important tasks first.',
    ],
    weak: ['I used it in my last job.', 'Work harder to catch up.'],
};

const mcq = (skill, prompt, options, answer_index) => ({ skill, prompt, options, answer_index });

/** Multiple-choice questions the simulated drafter picks from, by skill. */
export const MCQ_BANK = [
    mcq('React', 'In React, what is the main risk of using an array index as the `key` for a list that can be reordered?', ['Slower first render', 'State and DOM being matched to the wrong item', 'A build-time error', 'Keys being exposed to the user'], 1),
    mcq('React', 'When does an effect declared with `useEffect(fn, [])` run?', ['On every render', 'Only when state changes', 'Once after the first render', 'Before the first render'], 2),
    mcq('TypeScript', 'What does the TypeScript type `unknown` require before you use a value?', ['Nothing, it behaves like `any`', 'A narrowing check or assertion', 'A generic parameter', 'A default export'], 1),
    mcq('TypeScript', 'Which utility type makes every property of `T` optional?', ['Required<T>', 'Readonly<T>', 'Pick<T>', 'Partial<T>'], 3),
    mcq('JavaScript', 'What does `Promise.all` do if one of its promises rejects?', ['Waits for the rest, then resolves', 'Rejects immediately with that reason', 'Retries the failed promise', 'Resolves with undefined for that item'], 1),
    mcq('Node.js', 'Why should CPU-heavy work be kept off the Node.js event loop?', ['It uses more memory', 'It blocks all other requests while it runs', 'It disables garbage collection', 'It prevents logging'], 1),
    mcq('Node.js', 'Which is the safest way to handle a rejected promise in an Express-style request handler?', ['Ignore it', 'Catch it and pass the error to the error handler', 'Restart the process', 'Return 200 with an empty body'], 1),
    mcq('PostgreSQL', 'A query filters on `customer_id` and sorts by `created_at`. Which index helps most?', ['An index on created_at only', 'A composite index on (customer_id, created_at)', 'A full-text index', 'No index, a sequential scan is fastest'], 1),
    mcq('SQL', 'Which clause filters rows after aggregation?', ['WHERE', 'GROUP BY', 'HAVING', 'ORDER BY'], 2),
    mcq('SQL', 'What does a LEFT JOIN return when there is no match in the right table?', ['No row', 'The left row with NULLs for the right columns', 'An error', 'The right row with NULLs'], 1),
    mcq('AWS', 'Which AWS service is the usual choice for decoupling two services with a queue?', ['S3', 'SQS', 'Route 53', 'CloudFront'], 1),
    mcq('Docker', 'What is the main benefit of a multi-stage Docker build?', ['Faster container start-up', 'Smaller final images without build tools', 'Automatic scaling', 'Built-in secrets management'], 1),
    mcq('Python', 'What is the difference between a list and a tuple in Python?', ['Tuples are mutable', 'Lists are immutable', 'Tuples are immutable', 'There is none'], 2),
    mcq('GraphQL', 'What problem does the N+1 pattern describe in a GraphQL API?', ['Too many schema types', 'One query triggering a database call per item', 'Clients requesting too few fields', 'Version drift between clients'], 1),
    mcq('Kubernetes', 'What does a Kubernetes readiness probe control?', ['Whether the pod is restarted', 'Whether the pod receives traffic', 'The pod memory limit', 'Image pull policy'], 1),
    mcq('Figma', 'In Figma, what is the main reason to build a button as a component with variants?', ['Smaller file size', 'One source of truth for every state and size', 'Faster export to PNG', 'It is required for prototyping'], 1),
    mcq('Design systems', 'What is a design token?', ['A user login credential', 'A named design decision such as a colour or spacing value', 'A plugin licence', 'A type of wireframe'], 1),
    mcq('User research', 'Five usability sessions show the same problem four times. What is the most reasonable conclusion?', ['It is statistically proven', 'It is a likely real issue worth fixing', 'It should be ignored until 100 sessions', 'The participants were wrong'], 1),
    mcq('Accessibility', 'What is the minimum contrast ratio WCAG 2.1 AA requires for normal body text?', ['2:1', '3:1', '4.5:1', '7:1'], 2),
    mcq('Prototyping', 'When is a low-fidelity prototype the better choice?', ['When testing visual polish', 'When testing whether the flow makes sense at all', 'When handing off to engineering', 'Never'], 1),
    mcq('Tableau', 'In Tableau, what is the difference between a dimension and a measure?', ['Dimensions are aggregated, measures are not', 'Dimensions categorise, measures are aggregated', 'There is none', 'Measures are always dates'], 1),
    mcq('Statistics', 'An A/B test gives p = 0.04. What does that mean?', ['A 96% chance the variant is better', 'A 4% chance of a result this extreme if there were no real difference', 'The effect is large', 'The test ran for 4 days'], 1),
    mcq('Excel', 'Which Excel function looks up a value and can return a column to the left of it?', ['VLOOKUP', 'XLOOKUP', 'SUMIF', 'TEXT'], 1),
    mcq('General', 'A stakeholder asks for a feature by Friday that you estimate at three weeks. What is the best first response?', ['Agree and work weekends', 'Refuse', 'Ask what outcome they need by Friday and offer a smaller option', 'Escalate to their manager'], 2),
    mcq('General', 'Which status update is most useful to a busy stakeholder?', ['A list of everything done this week', 'What changed, what is at risk, and what you need from them', 'A link to the task board', 'No update until the work is done'], 1),
    mcq('General', 'You find a mistake in work you shipped last month. Nobody has noticed. What do you do?', ['Leave it', 'Fix it quietly', 'Tell the people affected, fix it, and note what would catch it next time', 'Wait for someone to report it'], 2),
    mcq('General', 'Two tasks are both marked urgent. How do you choose?', ['Pick the easier one', 'Ask which has the larger cost of delay', 'Do half of each', 'Pick the one from the more senior person'], 1),
    mcq('General', 'What is the main purpose of writing down a decision and its alternatives?', ['To assign blame later', 'So others can understand and revisit the reasoning', 'To slow the project down', 'Compliance only'], 1),
    mcq('General', 'A teammate\'s work is blocking yours. What is the most effective step?', ['Wait', 'Complain to your manager', 'Ask what they need and whether you can unblock it together', 'Redo their work yourself'], 2),
];

/** Open job-board providers the real backend reads from. Names as text only. */
export const LIVE_SOURCES = [
    { id: 'remotive', name: 'Remotive', url: 'https://remotive.com' },
    { id: 'arbeitnow', name: 'Arbeitnow', url: 'https://www.arbeitnow.com' },
    { id: 'jobicy', name: 'Jobicy', url: 'https://jobicy.com' },
    { id: 'himalayas', name: 'Himalayas', url: 'https://himalayas.app' },
    { id: 'remoteok', name: 'Remote OK', url: 'https://remoteok.com' },
];

/**
 * Fictional live listings: [source, provider id, title, company, location,
 * remote, employment type, tags, salary, days since published].
 * The mock API builds a description from the tags.
 */
export const LIVE_JOB_ROWS = [
    ['remotive', '48201', 'Senior Frontend Engineer', 'Pinecrest Health', 'Worldwide', true, 'Full-time', ['React', 'TypeScript', 'Accessibility'], '$120k - $150k', 1],
    ['remotive', '48177', 'Customer Success Manager', 'Loomstead', 'Americas', true, 'Full-time', ['Salesforce', 'Onboarding'], null, 2],
    ['remotive', '48090', 'Data Engineer', 'Harrow Analytics', 'Europe', true, 'Contract', ['Python', 'SQL', 'dbt', 'AWS'], 'EUR 500 - 600 per day', 4],
    ['remotive', '47988', 'Product Designer', 'Tidewater Apps', 'Worldwide', true, 'Full-time', ['Figma', 'Design systems', 'User research'], '$95k - $120k', 6],
    ['arbeitnow', '90314', 'Backend Engineer (Go)', 'Kranich Software GmbH', 'Berlin, Germany', false, 'Full-time', ['Go', 'PostgreSQL', 'Kubernetes'], null, 1],
    ['arbeitnow', '90288', 'Working Student Marketing', 'Blaustern Media', 'Hamburg, Germany', false, 'Part-time', ['SEO', 'Excel'], null, 3],
    ['arbeitnow', '90102', 'DevOps Engineer', 'Nordlicht Energy', 'Munich, Germany', true, 'Full-time', ['AWS', 'Terraform', 'Docker', 'Kubernetes'], 'EUR 70k - 85k', 5],
    ['arbeitnow', '89967', 'Junior Data Analyst', 'Feldweg Retail', 'Cologne, Germany', false, 'Full-time', ['SQL', 'Tableau', 'Excel'], null, 9],
    ['jobicy', '71455', 'Full-Stack Developer', 'Oakline Studio', 'USA', true, 'Full-time', ['React', 'Node.js', 'PostgreSQL'], '$100k - $130k', 2],
    ['jobicy', '71390', 'Technical Writer', 'Quorum Docs', 'UK', true, 'Contract', ['REST', 'GraphQL'], null, 3],
    ['jobicy', '71203', 'SEO Specialist', 'Brightmoor Travel', 'Canada', true, 'Full-time', ['SEO', 'Excel'], 'CA$65k - CA$80k', 7],
    ['jobicy', '71144', 'QA Automation Engineer', 'Sablewood Games', 'Europe', true, 'Full-time', ['JavaScript', 'TypeScript', 'Docker'], null, 11],
    ['himalayas', '33812', 'Staff Software Engineer', 'Corvid Payments', 'Worldwide', true, 'Full-time', ['TypeScript', 'Node.js', 'AWS', 'GraphQL'], '$170k - $210k', 1],
    ['himalayas', '33790', 'UX Researcher', 'Mapleton Learning', 'Americas, Europe', true, 'Full-time', ['User research', 'Prototyping', 'Statistics'], '$90k - $115k', 4],
    ['himalayas', '33655', 'Analytics Engineer', 'Saltmarsh Foods', 'Europe', true, 'Full-time', ['SQL', 'dbt', 'Python', 'Tableau'], 'EUR 65k - 80k', 5],
    ['himalayas', '33521', 'Engineering Manager', 'Windrow Logistics', 'USA, Canada', true, 'Full-time', ['Java', 'AWS', 'Kubernetes'], '$180k - $200k', 8],
    ['remoteok', '1094411', 'Python Developer', 'Ember & Ash', 'Worldwide', true, 'Full-time', ['Python', 'Django', 'PostgreSQL', 'Docker'], '$80k - $110k', 2],
    ['remoteok', '1094367', 'Mobile Engineer (React Native)', 'Lowtide Fitness', 'Worldwide', true, 'Full-time', ['React', 'TypeScript', 'JavaScript'], '$110k - $140k', 3],
    ['remoteok', '1094102', 'Site Reliability Engineer', 'Granite Cloud', 'Worldwide', true, 'Full-time', ['Kubernetes', 'Terraform', 'Go', 'AWS'], '$140k - $175k', 6],
    ['remoteok', '1093980', 'Design Systems Lead', 'Petrel Banking', 'Europe', true, 'Full-time', ['Design systems', 'Figma', 'Accessibility', 'React'], 'EUR 90k - 110k', 10],
];
