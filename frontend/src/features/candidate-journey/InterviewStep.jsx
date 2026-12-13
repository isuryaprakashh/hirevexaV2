import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { api } from '@/lib/api/endpoints';
import { errorMessage } from '@/lib/format';
import { useSpeechToText } from '@/hooks/useSpeechToText';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/input';
import { FadeIn } from '@/components/shared/PageHeader';
import { Meter } from '@/components/shared/scores';
import { InlineError } from '@/components/shared/states';

/** Invitation to begin. Starting is explicit, so nobody is dropped into a question unprepared. */
export function InterviewIntro({ token, questionCount, onJourney }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const start = async () => {
    setBusy(true);
    setError('');
    try {
      onJourney(await api.public.startInterview(token));
    } catch (failure) {
      setError(errorMessage(failure));
      setBusy(false);
    }
  };

  return (
    <FadeIn>
      <h2 className="font-display text-3xl font-light tracking-[-0.04em]">Interview</h2>
      <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-gray-600">
        {questionCount ? `${questionCount} questions` : 'A few questions'} from an AI interviewer, one at a time. You type your answers (or dictate them), and there is no clock: take the time you need.
      </p>
      <ul className="mt-5 max-w-xl list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-gray-600 marker:text-gray-300">
        <li>Use real examples from your own work where you can.</li>
        <li>Each answer is final once you send it.</li>
        <li>You can close the page and continue later from the same link.</li>
      </ul>
      <InlineError className="mt-6 max-w-xl">{error}</InlineError>
      <Button size="lg" className="mt-8" loading={busy} onClick={start}>Start the interview</Button>
    </FadeIn>
  );
}

/**
 * One interview question at a time. Ratings and feedback are never shown here:
 * the Journey the server sends does not contain them.
 */
export function InterviewStep({ token, interview, onJourney }) {
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { isListening, transcript, startListening, stopListening, resetTranscript, supported } = useSpeechToText();

  // Move each finished dictation phrase into the answer box.
  useEffect(() => {
    if (!transcript) return;
    setAnswer((current) => (current.trim() ? `${current.trimEnd()} ${transcript}` : transcript));
    resetTranscript();
  }, [transcript, resetTranscript]);

  const send = async (event) => {
    event.preventDefault();
    if (!answer.trim()) {
      setError('Write an answer before continuing.');
      return;
    }
    if (isListening) stopListening();
    setBusy(true);
    setError('');
    try {
      const journey = await api.public.answerInterview(token, answer.trim());
      setAnswer('');
      setBusy(false);
      onJourney(journey);
    } catch (failure) {
      setError(errorMessage(failure));
      setBusy(false);
    }
  };

  const { question_number: number, question_count: count } = interview;
  const last = number >= count;

  return (
    <form onSubmit={send} noValidate className="max-w-2xl">
      <div className="flex items-baseline justify-between gap-4">
        <p className="text-sm font-medium text-gray-900" aria-live="polite">Question {number} of {count}</p>
        <p className="text-[13px] text-gray-600">No time limit</p>
      </div>
      <Meter value={((number - 1) / count) * 100} tone="good" className="mt-2" />

      <AnimatePresence mode="wait" initial={false}>
        <motion.h2
          key={number}
          id="interview-question"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          className="mt-8 font-display text-2xl leading-snug font-light tracking-[-0.025em] sm:text-[1.75rem]"
        >
          {interview.current_question}
        </motion.h2>
      </AnimatePresence>

      <Textarea
        aria-labelledby="interview-question"
        aria-invalid={error && !answer.trim() ? true : undefined}
        value={answer}
        disabled={busy}
        onChange={(event) => { setAnswer(event.target.value); if (error) setError(''); }}
        rows={8}
        placeholder="Type your answer"
        className="mt-6 min-h-48 text-base sm:text-[15px]"
      />
      <InlineError className="mt-3">{error}</InlineError>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <Button type="submit" size="lg" loading={busy}>{last ? 'Send and finish' : 'Send answer'}</Button>
        {supported && (
          <Button variant="outline" size="lg" disabled={busy} aria-pressed={isListening} onClick={isListening ? stopListening : startListening}>
            {isListening && <span aria-hidden="true" className="size-2 animate-pulse rounded-full bg-rose-500" />}
            {isListening ? 'Stop dictation' : 'Dictate instead'}
          </Button>
        )}
      </div>
      {busy && <p role="status" className="mt-4 text-sm text-gray-600">Sending your answer…</p>}
    </form>
  );
}
