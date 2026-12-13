import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { copyText } from '@/lib/clipboard';
import { Button } from '@/components/ui/button';

/** Button that copies `url` and confirms in its own label. */
export function CopyLinkButton({ url, label = 'Copy link', variant = 'outline', size, className }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    try {
      await copyText(url);
      setCopied(true);
    } catch {
      toast.error('Could not copy. Select the link and copy it by hand.');
    }
  };

  return (
    <Button variant={variant} size={size} className={className} onClick={copy}>
      <span aria-live="polite">{copied ? 'Copied' : label}</span>
    </Button>
  );
}

/** A read-only link with a copy button beside it. */
export function ShareLink({ url, label, className }) {
  return (
    <div className={cn('flex items-center gap-2 rounded-full border border-gray-200 bg-white py-1.5 pr-1.5 pl-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]', className)}>
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={label ? `${label}: ${url}` : url}
        className="min-w-0 flex-1 truncate rounded font-mono text-[13px] text-gray-700 outline-none hover:text-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
      >
        {url.replace(/^https?:\/\//, '')}
      </a>
      <CopyLinkButton url={url} label="Copy" size="sm" />
    </div>
  );
}
