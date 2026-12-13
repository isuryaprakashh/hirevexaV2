import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

/** Fade-up used for pages and sections. Transforms are dropped under reduced motion (see MotionConfig in App). */
export function FadeIn({ delay = 0, className, children, ...props }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay, ease: [0.22, 1, 0.36, 1] }}
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  );
}

/** Standard page column inside the app shell. */
export function Page({ className, children }) {
  return <div className={cn('mx-auto w-full max-w-6xl px-4 py-8 sm:px-8 sm:py-10', className)}>{children}</div>;
}

/**
 * Page title row: optional back link, the h1, a description, and actions.
 * `title` also becomes the document title unless `documentTitle` is given.
 */
export function PageHeader({ title, documentTitle, description, back, actions, children, className }) {
  useDocumentTitle(documentTitle ?? (typeof title === 'string' ? title : undefined));
  return (
    <header className={cn('mb-8', className)}>
      {back && (
        <Link
          to={back.to}
          className="mb-3 inline-block rounded text-sm text-gray-600 outline-none hover:text-gray-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
        >
          <span aria-hidden="true">← </span>{back.label}
        </Link>
      )}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-[1.75rem] leading-9 font-light tracking-[-0.04em] text-gray-900 sm:text-[2.125rem] sm:leading-[2.5rem]">
            {title}
          </h1>
          {description && <p className="mt-2 text-[15px] font-light leading-relaxed text-gray-600">{description}</p>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children}
    </header>
  );
}

/** Small uppercase label above a section. Use sparingly. */
export function SectionLabel({ className, children, as: Tag = 'h2' }) {
  return (
    <Tag className={cn('text-xs font-medium tracking-[0.18em] text-gray-600 uppercase', className)}>{children}</Tag>
  );
}
