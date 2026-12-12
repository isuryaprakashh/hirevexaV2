import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api/endpoints';
import { errorMessage } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { RichText } from '@/components/shared/RichText';
import { EmptyState } from '@/components/shared/states';

const SUGGESTIONS = [
  'What are the strongest points?',
  'What are the gaps or risks?',
  'Summarise the experience',
  'What should I probe in the next round?',
];

/** Ask questions about one candidate's resume. Answers come with the resume lines they are based on. */
export function AskPanel({ application }) {
  const [messages, setMessages] = useState([]); // {role: 'you'|'ai'|'error', text, sources?}
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const endRef = useRef(null);

  useEffect(() => {
    if (messages.length) endRef.current?.scrollIntoView({ block: 'nearest' });
  }, [messages, busy]);

  if (!application.resume) {
    return <EmptyState title="Available once the resume is analysed" body="Questions are answered from the resume text, which is still being processed." className="max-w-xl" />;
  }

  const ask = async (text) => {
    const question = text.trim();
    if (!question || busy) return;
    setInput('');
    setBusy(true);
    setMessages((current) => [...current, { role: 'you', text: question }]);
    try {
      const { reply, sources } = await api.applications.ask(application.id, question);
      setMessages((current) => [...current, { role: 'ai', text: reply, sources }]);
    } catch (error) {
      setMessages((current) => [...current, { role: 'error', text: errorMessage(error), retry: question }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-2xl">
      {!messages.length && (
        <div className="mb-6">
          <p className="text-sm text-gray-600">Ask anything about {application.name.split(' ')[0]}&apos;s resume. Answers are drawn from the resume only, with the lines they rely on.</p>
          <ul className="mt-4 flex flex-wrap gap-2">
            {SUGGESTIONS.map((suggestion) => (
              <li key={suggestion}>
                <Button variant="outline" size="sm" className="rounded-full" onClick={() => ask(suggestion)}>{suggestion}</Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <ol aria-live="polite" className="space-y-6">
        {messages.map((message, index) => (
          <li key={index}>
            {message.role === 'you' && (
              <p className="text-sm font-medium text-gray-900"><span className="sr-only">You asked: </span>{message.text}</p>
            )}
            {message.role === 'ai' && (
              <div className="border-l-2 border-emerald-600 pl-4">
                <RichText text={message.text} />
                {message.sources?.length > 0 && (
                  <div className="mt-3">
                    <p className="text-xs font-medium text-gray-500">From the resume</p>
                    <ul className="mt-1 space-y-1">
                      {message.sources.map((source, sourceIndex) => (
                        <li key={sourceIndex} className="text-[13px] leading-relaxed text-gray-500">“{source}”</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
            {message.role === 'error' && (
              <p role="alert" className="flex flex-wrap items-center gap-3 border-l-2 border-rose-500 pl-4 text-sm text-rose-800">
                {message.text}
                <Button variant="outline" size="sm" onClick={() => ask(message.retry)}>Try again</Button>
              </p>
            )}
          </li>
        ))}
        {busy && (
          <li role="status" className="space-y-2 border-l-2 border-gray-200 pl-4">
            <span className="sr-only">Reading the resume</span>
            <Skeleton className="h-3.5 w-3/4" />
            <Skeleton className="h-3.5 w-1/2" />
          </li>
        )}
      </ol>
      <div ref={endRef} />

      <form
        className="mt-6 flex gap-2"
        onSubmit={(event) => { event.preventDefault(); ask(input); }}
      >
        <Input
          aria-label="Your question about the resume"
          placeholder="Ask about this resume"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          autoComplete="off"
        />
        <Button type="submit" className="h-10" disabled={!input.trim() || busy}>Ask</Button>
      </form>
    </div>
  );
}
