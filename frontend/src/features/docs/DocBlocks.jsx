/** Building blocks for the documentation page: anchored headings, code with a copy button, hairline tables. */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Link as LinkIcon } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { copyText } from '@/lib/clipboard';

const focus = 'outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600';

/** "Copied" for two seconds after a successful copy. */
function useCopy() {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);
  const copy = async (text) => {
    try {
      await copyText(text);
      setCopied(true);
    } catch {
      toast.error('Could not copy. Select the text and copy it by hand.');
    }
  };
  return [copied, copy];
}

/** A section heading with a link to itself; the copy-link button appears on hover and focus. */
export function Heading({ id, level = 2, children }) {
  const Tag = `h${level}`;
  const [copied, copy] = useCopy();
  return (
    <Tag
      id={id}
      className={cn(
        'group flex scroll-mt-36 items-center lg:scroll-mt-24 gap-2 font-display text-gray-900',
        level === 2 ? 'text-[1.75rem] leading-tight font-light tracking-[-0.04em]' : 'mt-10 text-lg font-medium tracking-[-0.025em]'
      )}
    >
      <a href={`#${id}`} className={cn('rounded', focus)}>{children}</a>
      <button
        type="button"
        onClick={() => copy(`${window.location.origin}${window.location.pathname}#${id}`)}
        className={cn('rounded-full p-1 text-gray-600 opacity-0 transition-opacity group-hover:opacity-100 hover:text-gray-700 focus-visible:opacity-100', focus)}
        aria-label={`Copy link to "${typeof children === 'string' ? children : id}"`}
      >
        <LinkIcon aria-hidden="true" className="size-4" />
      </button>
      <span aria-live="polite" className={cn('text-xs font-normal text-emerald-700', !copied && 'sr-only')}>{copied ? 'Link copied' : ''}</span>
    </Tag>
  );
}

export function P({ children, className }) {
  return <p className={cn('mt-4 text-[15px] leading-7 text-gray-700', className)}>{children}</p>;
}

export function List({ items, ordered = false }) {
  const Tag = ordered ? 'ol' : 'ul';
  return (
    <Tag className={cn('mt-4 space-y-2 pl-5 text-[15px] leading-7 text-gray-700', ordered ? 'list-decimal marker:text-gray-500' : 'list-disc marker:text-gray-300')}>
      {items.map((item, index) => <li key={index} className="pl-1">{item}</li>)}
    </Tag>
  );
}

/** Inline code. */
export function C({ children }) {
  return <code className="rounded-md bg-gray-100 px-1.5 py-0.5 font-mono text-[0.85em] text-gray-900">{children}</code>;
}

/** A code block with a label and a copy button. */
export function CodeBlock({ code, label }) {
  const [copied, copy] = useCopy();
  return (
    <div className="mt-5 overflow-hidden rounded-2xl border border-gray-200/70 bg-white">
      <div className="flex items-center justify-between border-b border-gray-200/70 bg-gray-50/60 py-1.5 pr-1.5 pl-4">
        <span className="text-xs text-gray-600">{label}</span>
        <button
          type="button"
          onClick={() => copy(code)}
          className={cn('rounded-full px-2.5 py-1 text-xs font-medium text-gray-600 hover:bg-white hover:text-gray-900', focus)}
        >
          <span aria-live="polite">{copied ? 'Copied' : 'Copy'}</span>
          <span className="sr-only"> {label}</span>
        </button>
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-[13px] leading-6 text-gray-800"><code>{code}</code></pre>
    </div>
  );
}

/** Hairline table that scrolls sideways on narrow screens. `rows` cells may be JSX. */
export function Table({ head, rows, caption }) {
  return (
    <div className="mt-5 overflow-x-auto">
      <table className={cn('w-full border-y border-gray-200/70 text-left text-sm', head.length > 2 && 'min-w-[34rem]')}>
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr className="border-b border-gray-200/70">
            {head.map((cell) => <th key={cell} scope="col" className="py-2.5 pr-6 text-[13px] font-medium text-gray-600 last:pr-0">{cell}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-200/70">
          {rows.map((row, index) => (
            <tr key={index} className="align-top">
              {row.map((cell, cellIndex) => (
                <td key={cellIndex} className={cn('py-3 pr-6 leading-6 text-gray-700 last:pr-0', cellIndex === 0 && 'font-medium text-gray-900')}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** A short aside set apart by a hairline, for the one thing a reader should not miss. */
export function Note({ children }) {
  return <p className="mt-5 border-l-2 border-emerald-600 pl-4 text-[15px] leading-7 text-gray-700">{children}</p>;
}

const docLink = 'rounded font-medium text-emerald-700 underline underline-offset-2 outline-none hover:text-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600';

/** A link to another page of the app. */
export function A({ to, children }) {
  return <Link to={to} className={docLink}>{children}</Link>;
}

/** A link to another site, in a new tab. */
export function Ext({ href, children }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={docLink}>
      {children}<span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}
