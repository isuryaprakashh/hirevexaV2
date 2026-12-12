/**
 * Fades its children up once, the first time they scroll into view.
 * With reduced motion it renders them in place, with no animation at all.
 */
import { motion, useReducedMotion } from 'framer-motion';
import { EASE, IN_VIEW } from './constants';

export default function Reveal({ as = 'div', delay = 0, className, children }) {
    const reduceMotion = useReducedMotion();
    const Tag = motion[as];
    return (
        <Tag
            initial={reduceMotion ? false : { opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={IN_VIEW}
            transition={{ duration: 0.6, delay, ease: EASE }}
            className={className}
        >
            {children}
        </Tag>
    );
}
