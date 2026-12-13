import { useState } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api/endpoints';
import { absoluteUrl, usePaths } from '@/lib/paths';
import { cn } from '@/lib/utils';
import { errorMessage, formatDate, scoreTone, timeAgo, TONE_TEXT } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { ShareLink } from '@/components/shared/CopyLinkButton';
import { SectionLabel } from '@/components/shared/PageHeader';
import { EvidenceList, SkillGroups } from '@/components/shared/ResumeFit';
import { PlainText, RichText } from '@/components/shared/RichText';
import { EmptyState } from '@/components/shared/states';

const candidateUrl = (paths, application) => absoluteUrl(paths.apply(application.token));

/** Shown in resume-based tabs until the background analysis finishes. */
function AnalysisPending({ status }) {
  if (status === 'failed') {
    return <EmptyState title="The resume could not be analysed" body="The file may be empty or unreadable. Ask the candidate for another copy and add it again." />;
  }
  return (
    <div role="status" className="max-w-2xl space-y-3">
      <p className="text-sm text-gray-600">Analysing the resume. This page updates by itself.</p>
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-5/6" />
      <Skeleton className="h-4 w-2/3" />
    </div>
  );
}

function NotesEditor({ application, onSaved }) {
  const [notes, setNotes] = useState(application.notes || '');
  const [saving, setSaving] = useState(false);
  const dirty = notes !== (application.notes || '');

  const save = async () => {
    setSaving(true);
    try {
      const { application: saved } = await api.applications.update(application.id, { notes });
      onSaved(saved);
      toast.success('Notes saved');
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section aria-labelledby="notes-heading">
      <SectionLabel><span id="notes-heading">Your notes</span></SectionLabel>
      <Textarea
        aria-labelledby="notes-heading"
        value={notes}
        onChange={(event) => setNotes(event.target.value)}
        rows={5}
        placeholder="Private to you. The candidate never sees these."
        className="mt-3"
      />
      <div className="mt-3 flex items-center gap-3">
        <Button variant="outline" size="sm" loading={saving} disabled={!dirty} onClick={save}>Save notes</Button>
        {!dirty && application.notes && <span className="text-[13px] text-gray-600">Saved</span>}
      </div>
    </section>
  );
}

export function OverviewTab({ application, onSaved }) {
  const paths = usePaths();
  const { resume } = application;
  return (
    <div className="grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0 space-y-10">
        {resume ? (
          <>
            <section aria-label="AI summary">
              <SectionLabel>AI summary</SectionLabel>
              <RichText text={resume.summary || 'No summary was generated for this resume.'} className="mt-3 max-w-2xl text-[15px]" />
            </section>
            <section aria-label="Skills">
              <SkillGroups matched={resume.matched_skills} missing={resume.missing_skills} />
            </section>
            <section aria-label="Background">
              <dl className="grid gap-6 sm:grid-cols-2">
                <div>
                  <dt className="text-sm font-medium text-gray-900">Experience</dt>
                  <dd className="mt-1 text-sm text-gray-600">
                    {resume.years_experience != null
                      ? `About ${resume.years_experience} year${resume.years_experience === 1 ? '' : 's'}`
                      : 'Not stated in the resume'}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm font-medium text-gray-900">Links</dt>
                  <dd className="mt-1 space-y-1 text-sm">
                    {resume.links?.length ? resume.links.map((link) => (
                      <a key={link} href={link} target="_blank" rel="noopener noreferrer" className="block truncate rounded text-emerald-700 underline-offset-2 outline-none hover:underline focus-visible:outline-2 focus-visible:outline-emerald-600">
                        {link.replace(/^https?:\/\//, '')}
                      </a>
                    )) : <span className="text-gray-600">None found</span>}
                  </dd>
                </div>
              </dl>
            </section>
          </>
        ) : (
          <AnalysisPending status={application.analysis_status} />
        )}
      </div>

      <aside className="space-y-10">
        <NotesEditor key={application.id} application={application} onSaved={onSaved} />
        <section aria-label="Candidate link">
          <SectionLabel>Candidate link</SectionLabel>
          <p className="mt-1.5 mb-3 text-sm text-gray-600">Their private page for the assessment and interview.</p>
          <ShareLink url={candidateUrl(paths, application)} label="Candidate link" />
        </section>
      </aside>
    </div>
  );
}

export function ResumeFitTab({ application }) {
  const { resume } = application;
  if (!resume) return <AnalysisPending status={application.analysis_status} />;
  const method = { embeddings: 'embeddings', tfidf: 'keyword similarity (TF-IDF)' }[resume.semantic_method];
  const parts = [
    { label: 'Semantic match', value: resume.semantic_score, help: method ? `Requirement-by-requirement similarity, using ${method}.` : 'Requirement-by-requirement similarity.' },
    { label: 'AI review', value: resume.llm_score, help: 'A language model reading the resume against the job.' },
  ];
  return (
    <div className="space-y-10">
      <dl className="grid max-w-2xl gap-6 sm:grid-cols-2">
        {parts.map((part) => (
          <div key={part.label}>
            <dt className="text-sm text-gray-600">{part.label}</dt>
            <dd className={cn('font-display text-3xl font-light tracking-[-0.04em] tabular-nums', TONE_TEXT[scoreTone(part.value)])}>
              {part.value ?? '–'}
            </dd>
            <dd className="mt-1 text-[13px] text-gray-600">{part.help}</dd>
          </div>
        ))}
      </dl>
      <section aria-label="Evidence by requirement" className="max-w-3xl">
        <SectionLabel className="mb-3">Evidence by requirement</SectionLabel>
        <EvidenceList evidence={resume.evidence} />
      </section>
      <section aria-label="Resume text" className="max-w-3xl">
        <SectionLabel className="mb-3">Resume text</SectionLabel>
        <div tabIndex={0} className="max-h-[32rem] overflow-y-auto rounded-2xl border border-gray-200/70 bg-white p-5 outline-none focus-visible:outline-2 focus-visible:outline-emerald-600">
          <PlainText text={resume.text} className="font-mono text-[13px]" />
        </div>
      </section>
    </div>
  );
}

function NotDoneYet({ title, body, application }) {
  const paths = usePaths();
  return (
    <div className="max-w-xl rounded-2xl border border-dashed border-gray-300/80 bg-white/60 p-6">
      <p className="font-display text-xl font-light tracking-[-0.025em] text-gray-900">{title}</p>
      <p className="mt-1.5 mb-4 text-sm leading-relaxed text-gray-600">{body}</p>
      <ShareLink url={candidateUrl(paths, application)} label="Candidate link" />
    </div>
  );
}

export function AssessmentTab({ application }) {
  const { assessment } = application;
  if (!assessment) {
    return (
      <NotDoneYet
        application={application}
        title="Not taken yet"
        body="The candidate takes the assessment from their private link. Copy it if you need to send it again."
      />
    );
  }
  return (
    <div className="max-w-3xl">
      <p className="text-sm text-gray-600">
        <span className={cn('font-display text-3xl font-light tracking-[-0.04em] tabular-nums', TONE_TEXT[scoreTone(assessment.score)])}>{assessment.score}</span>
        <span className="ml-2">{assessment.earned_points} of {assessment.total_points} points · submitted {formatDate(assessment.submitted_at)}</span>
      </p>
      <ol className="mt-6 divide-y divide-gray-200/70 rounded-2xl border border-gray-200/70 bg-white px-4 sm:px-6">
        {assessment.answers.map((answer, index) => (
          <li key={answer.question_id} className="py-5">
            <div className="flex items-start justify-between gap-4">
              <p className="text-sm font-medium text-gray-900"><span className="text-gray-600 tabular-nums">{index + 1}. </span>{answer.prompt}</p>
              <p className="shrink-0 text-right text-[13px]">
                <span className={cn('font-medium', answer.correct ? 'text-emerald-700' : 'text-rose-700')}>
                  {answer.type === 'mcq' ? (answer.correct ? 'Correct' : 'Incorrect') : (answer.correct ? 'Good answer' : 'Weak answer')}
                </span>
                <span className="block text-gray-600 tabular-nums">{answer.earned} / {answer.points}</span>
              </p>
            </div>
            {answer.response
              ? <p className="mt-2 border-l-2 border-gray-200 pl-3 text-sm leading-relaxed whitespace-pre-line text-gray-700">{answer.response}</p>
              : <p className="mt-2 text-sm text-gray-600">No answer given.</p>}
            {answer.feedback && <p className="mt-2 text-[13px] text-gray-600">{answer.feedback}</p>}
          </li>
        ))}
      </ol>
    </div>
  );
}

export function InterviewTab({ application }) {
  const { interview } = application;
  if (!interview) {
    return (
      <NotDoneYet
        application={application}
        title="Not started yet"
        body={application.assessment
          ? 'The interview is unlocked. The candidate starts it from their private link.'
          : 'The interview unlocks once the candidate has finished the assessment.'}
      />
    );
  }
  const active = interview.status === 'active';
  return (
    <div className="max-w-3xl">
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-gray-600">
        {interview.score != null && (
          <span className={cn('font-display text-3xl font-light tracking-[-0.04em] tabular-nums', TONE_TEXT[scoreTone(interview.score)])}>{interview.score}</span>
        )}
        <span>{interview.turns.length} of {interview.question_count} questions answered</span>
        {active ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800">
            <span aria-hidden="true" className="size-1.5 animate-pulse rounded-full bg-emerald-600" />
            In progress, updating live
          </span>
        ) : (
          <span>· completed {timeAgo(application.updated_at)}</span>
        )}
      </p>

      <ol className="mt-6 divide-y divide-gray-200/70 rounded-2xl border border-gray-200/70 bg-white px-4 sm:px-6">
        {interview.turns.map((turn, index) => (
          <li key={index} className="py-6">
            <div className="flex items-start justify-between gap-4">
              <p className="text-sm font-medium text-gray-900"><span className="text-gray-600 tabular-nums">{index + 1}. </span>{turn.question}</p>
              {turn.rating != null && (
                <p className="shrink-0 text-[13px] text-gray-600">
                  <span className="sr-only">Rating: </span>
                  <span className={cn('font-display text-xl font-light tabular-nums', TONE_TEXT[scoreTone(turn.rating * 10)])}>{turn.rating}</span> / 10
                </p>
              )}
            </div>
            <p className="mt-2 border-l-2 border-gray-200 pl-3 text-sm leading-relaxed whitespace-pre-line text-gray-700">{turn.answer}</p>
            {turn.feedback && <RichText text={turn.feedback} className="mt-3 text-[13px] text-gray-600" />}
          </li>
        ))}
        {active && interview.current_question && (
          <li className="py-6">
            <p className="text-sm font-medium text-gray-900"><span className="text-gray-600 tabular-nums">{interview.turns.length + 1}. </span>{interview.current_question}</p>
            <p className="mt-2 text-sm text-gray-600">Waiting for the candidate&apos;s answer…</p>
          </li>
        )}
      </ol>
    </div>
  );
}
