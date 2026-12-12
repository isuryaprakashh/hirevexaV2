/**
 * Sample data shared by the landing page miniatures. None of it is real:
 * the job, the people and the scores exist only to show the product's shape.
 */
export const SAMPLE_JOB = {
    title: 'Senior Full-Stack Engineer',
    company: 'Northwind',
    link: '/jobs/senior-full-stack-engineer-x7k2',
};

export const STAGES = [
    { id: 'applied', label: 'Applied' },
    { id: 'assessed', label: 'Assessed' },
    { id: 'interviewed', label: 'Interviewed' },
    { id: 'shortlisted', label: 'Shortlisted' },
];

const WEIGHTS = { resume: 40, assessment: 30, interview: 30 };

/** Weighted mean of the parts that exist, the same rule the product uses. */
export function overallScore(scores) {
    let total = 0;
    let weight = 0;
    Object.entries(WEIGHTS).forEach(([part, partWeight]) => {
        if (scores[part] != null) {
            total += scores[part] * partWeight;
            weight += partWeight;
        }
    });
    return weight ? Math.round(total / weight) : null;
}

export const initials = (name) => name.split(' ').map((part) => part[0]).join('');
