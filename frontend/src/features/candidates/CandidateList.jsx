import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { usePaths } from '@/lib/paths';
import { STAGES, scoreTone, timeAgo, TONE_TEXT } from '@/lib/format';
import { SubScores } from '@/components/shared/scores';
import { StageBadge } from '@/components/shared/StageBadge';
import { Select } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';

/**
 * Column template for the table layout. It applies from a container width of
 * 56rem (`@4xl`), not a viewport width, so the list also stacks correctly
 * when the sidebar leaves it little room.
 */
const columns = (withMove) =>
  cn(
    '@4xl:items-center @4xl:gap-x-5',
    withMove
      ? '@4xl:grid-cols-[minmax(0,1fr)_6.5rem_3.5rem_14rem_5rem_8.5rem]'
      : '@4xl:grid-cols-[minmax(0,1fr)_6.5rem_3.5rem_14rem_5rem]'
  );

function Scores({ application }) {
  if (application.analysis_status === 'pending') {
    return (
      <div role="status" className="col-span-2 mt-3 flex items-center gap-3 @4xl:mt-0">
        <span className="text-[13px] text-gray-600">Analysing resume</span>
        <Skeleton className="h-1 w-24 rounded-full" />
      </div>
    );
  }
  const { scores } = application;
  return (
    <>
      <p className="absolute top-4 right-4 sm:right-5 @4xl:static @4xl:text-right">
        <span className="sr-only">Overall score: </span>
        <span className={cn('font-display text-2xl font-light tracking-[-0.04em] tabular-nums', TONE_TEXT[scoreTone(scores.overall)])}>
          {scores.overall ?? '–'}
        </span>
      </p>
      <div className="mt-3 @4xl:mt-0">
        {application.analysis_status === 'failed' && (
          <p className="mb-1 text-[13px] text-rose-700">Resume analysis failed</p>
        )}
        <SubScores scores={scores} />
      </div>
    </>
  );
}

function Row({ application, showJob, onMoveStage }) {
  const paths = usePaths();
  return (
    <motion.li
      layout
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
      className={cn('relative px-4 py-4 transition-colors first:rounded-t-2xl last:rounded-b-2xl hover:bg-gray-50/70 sm:px-5 @4xl:grid', columns(Boolean(onMoveStage)))}
    >
      <div className="min-w-0 pr-14 @4xl:pr-0">
        <Link
          to={paths.candidate(application.id)}
          className="font-medium text-gray-900 outline-none after:absolute after:inset-0 focus-visible:after:rounded-2xl focus-visible:after:outline-2 focus-visible:after:outline-offset-[-2px] focus-visible:after:outline-emerald-600"
        >
          {application.name}
        </Link>
        <p className="truncate text-[13px] text-gray-600">{showJob ? application.job_title : application.email}</p>
      </div>
      <div className="mt-2 @4xl:mt-0">
        <StageBadge stage={application.stage} />
      </div>
      <Scores application={application} />
      <p className="mt-3 text-[13px] text-gray-600 @4xl:mt-0 @4xl:text-right">
        <span className="sr-only">Applied </span>{timeAgo(application.created_at)}
      </p>
      {onMoveStage && (
        <Select
          aria-label={`Move ${application.name} to stage`}
          value={application.stage}
          onChange={(event) => onMoveStage(application, event.target.value)}
          className="relative z-10 mt-3 max-w-48 @4xl:mt-0 @4xl:max-w-none [&>select]:h-9"
        >
          {STAGES.map((stage) => <option key={stage.id} value={stage.id}>{stage.label}</option>)}
        </Select>
      )}
    </motion.li>
  );
}

/**
 * Candidates as rows: name, stage, overall score, the three sub-scores and
 * time since applying. A table-like grid from `md` up, stacked below it.
 * Rows animate into place when a candidate changes stage or the list is re-sorted.
 *
 * @param {object} props
 * @param {object[]} props.applications ApplicationSummary items.
 * @param {boolean} [props.showJob] Show the job title under the name instead of the email.
 * @param {(application: object, stage: string) => void} [props.onMoveStage] Adds a stage control to each row.
 */
export function CandidateList({ applications, showJob = false, onMoveStage }) {
  return (
    <div className="@container">
      <div
        aria-hidden="true"
        className={cn('hidden px-5 pb-2.5 text-xs font-medium text-gray-600 @4xl:grid', columns(Boolean(onMoveStage)))}
      >
        <span>Candidate</span>
        <span>Stage</span>
        <span className="text-right">Overall</span>
        <span className="grid grid-cols-3 gap-3"><span>Resume</span><span>Assessment</span><span>Interview</span></span>
        <span className="text-right">Applied</span>
        {onMoveStage && <span>Move to</span>}
      </div>
      <ul className="divide-y divide-gray-200/70 rounded-2xl border border-gray-200/70 bg-white">
        <AnimatePresence initial={false}>
          {applications.map((application) => (
            <Row key={application.id} application={application} showJob={showJob} onMoveStage={onMoveStage} />
          ))}
        </AnimatePresence>
      </ul>
    </div>
  );
}

export function CandidateListSkeleton({ rows = 5 }) {
  return (
    <div role="status" aria-label="Loading candidates" className="divide-y divide-gray-200/70 rounded-2xl border border-gray-200/70 bg-white">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-center justify-between gap-6 px-4 py-4 sm:px-5">
          <div className="space-y-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-56 max-w-full" />
          </div>
          <Skeleton className="hidden h-4 w-64 md:block" />
          <Skeleton className="h-6 w-10" />
        </div>
      ))}
    </div>
  );
}
