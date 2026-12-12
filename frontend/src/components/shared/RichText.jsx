import { cn } from '@/lib/utils';

/** Splits `**bold**` spans out of one line. Everything else is rendered as plain text. */
function inline(text) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, index) =>
    part.startsWith('**') && part.endsWith('**')
      ? <strong key={index} className="font-semibold text-gray-900">{part.slice(2, -2)}</strong>
      : part
  );
}

/**
 * Renders model output safely without a markdown library: paragraphs,
 * `- ` / `* ` / `1. ` list items and `**bold**`. No HTML is ever injected.
 */
export function RichText({ text, className }) {
  const blocks = [];
  for (const raw of String(text || '').split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const item = line.match(/^(?:[-*•]|\d+[.)])\s+(.*)$/);
    const last = blocks[blocks.length - 1];
    if (item) {
      if (last?.type === 'list') last.items.push(item[1]);
      else blocks.push({ type: 'list', items: [item[1]] });
    } else {
      blocks.push({ type: 'paragraph', text: line.replace(/^#+\s*/, '') });
    }
  }
  return (
    <div className={cn('space-y-2 text-sm leading-relaxed text-gray-700', className)}>
      {blocks.map((block, index) =>
        block.type === 'list' ? (
          <ul key={index} className="list-disc space-y-1 pl-5 marker:text-gray-300">
            {block.items.map((item, itemIndex) => <li key={itemIndex}>{inline(item)}</li>)}
          </ul>
        ) : (
          <p key={index}>{inline(block.text)}</p>
        )
      )}
    </div>
  );
}

/** Plain multi-line text (job descriptions, resumes) with its line breaks kept. */
export function PlainText({ text, className }) {
  return <div className={cn('text-[15px] leading-relaxed whitespace-pre-line text-gray-700', className)}>{text}</div>;
}
