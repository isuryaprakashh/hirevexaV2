import { cn } from '@/lib/utils';
import { scoreTone, TONE_TEXT } from '@/lib/format';
import { Meter } from './scores';

function SkillChips({ skills, className }) {
  return (
    <ul className="mt-2 flex flex-wrap gap-1.5">
      {skills.map((skill) => (
        <li key={skill} className={cn('rounded-full px-2.5 py-1 text-[13px] font-medium', className)}>{skill}</li>
      ))}
    </ul>
  );
}

/** Matched and missing skills as two labelled groups (the heading carries the meaning, not the colour). */
export function SkillGroups({ matched = [], missing = [], className }) {
  return (
    <div className={cn('grid gap-6 sm:grid-cols-2', className)}>
      <div>
        <h3 className="text-sm font-medium text-gray-900">Matched skills <span className="font-normal text-gray-600">{matched.length}</span></h3>
        {matched.length
          ? <SkillChips skills={matched} className="bg-emerald-50 text-emerald-800" />
          : <p className="mt-2 text-sm text-gray-600">None of the key skills were found.</p>}
      </div>
      <div>
        <h3 className="text-sm font-medium text-gray-900">Missing skills <span className="font-normal text-gray-600">{missing.length}</span></h3>
        {missing.length
          ? <SkillChips skills={missing} className="border border-gray-200 text-gray-600" />
          : <p className="mt-2 text-sm text-gray-600">Nothing notable is missing.</p>}
      </div>
    </div>
  );
}

/** Each requirement with the resume line that best supports it and how close the match is. */
export function EvidenceList({ evidence, className }) {
  if (!evidence?.length) return <p className="text-sm text-gray-600">No requirement-level evidence is available.</p>;
  return (
    <ul className={cn('divide-y divide-gray-200/70 border-y border-gray-200/70', className)}>
      {evidence.map((item, index) => {
        const percent = Math.round(item.similarity * 100);
        return (
          <li key={index} className="grid gap-x-8 gap-y-3 py-4 sm:grid-cols-[minmax(0,1fr)_7rem]">
            <div className="min-w-0">
              <p className="text-sm font-medium text-gray-900">{item.requirement}</p>
              {item.excerpt ? (
                <p className="mt-1.5 border-l-2 border-gray-200 pl-3 text-sm leading-relaxed text-gray-600">
                  {item.excerpt}
                  {item.section && item.section !== 'none' && (
                    <span className="ml-2 text-xs tracking-[0.12em] text-gray-600 uppercase">{item.section}</span>
                  )}
                </p>
              ) : (
                <p className="mt-1.5 text-sm text-gray-600">No supporting line found in the resume.</p>
              )}
            </div>
            <div>
              <p className="flex items-baseline justify-between gap-2 sm:justify-end">
                <span className="text-xs text-gray-600 sm:sr-only">Match</span>
                <span className={cn('text-sm font-medium tabular-nums', TONE_TEXT[scoreTone(percent)])}>{percent}%</span>
              </p>
              <Meter value={percent} className="mt-1.5" />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
