import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  // Clipboard API is unavailable on plain-http origins.
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  const copied = document.execCommand('copy');
  area.remove();
  if (!copied) throw new Error('copy failed');
}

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
    <div className={cn('flex items-center gap-2 rounded-xl border border-gray-200 bg-gray-50 py-1.5 pr-1.5 pl-3.5', className)}>
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={label ? `${label}: ${url}` : url}
        className="min-w-0 flex-1 truncate rounded font-mono text-[13px] text-gray-700 outline-none hover:text-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
      >
        {url.replace(/^https?:\/\//, '')}
      </a>
      <CopyLinkButton url={url} label="Copy" size="sm" className="bg-white" />
    </div>
  );
}
