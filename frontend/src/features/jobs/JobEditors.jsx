import { useId } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input, Select, Textarea } from '@/components/ui/input';
import { Field } from '@/components/ui/field';
import { blankQuestion, EMPLOYMENT_TYPES } from './validation';

const iconButton = 'flex size-9 shrink-0 items-center justify-center rounded-full text-gray-600 outline-none hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-2 focus-visible:outline-emerald-600';
const textButton = 'rounded px-1 text-[13px] font-medium text-gray-600 outline-none hover:text-gray-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:text-gray-300';

/** Title, location, type and description. `errors` is keyed by field name. */
export function JobDetailsFields({ value, onChange, errors = {} }) {
  const listId = useId();
  const set = (field) => (event) => onChange({ ...value, [field]: event.target.value });
  return (
    <div className="space-y-5">
      <Field label="Job title" error={errors.title}>
        <Input value={value.title} onChange={set('title')} placeholder="Senior Full-Stack Engineer" autoComplete="off" />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Location" optional>
          <Input value={value.location} onChange={set('location')} placeholder="Remote, Berlin, hybrid…" autoComplete="off" />
        </Field>
        <Field label="Employment type" optional>
          <Input value={value.employment_type} onChange={set('employment_type')} list={listId} placeholder="Full-time" autoComplete="off" />
        </Field>
        <datalist id={listId}>
          {EMPLOYMENT_TYPES.map((type) => <option key={type} value={type} />)}
        </datalist>
      </div>
      <Field
        label="Job description"
        hint="Paste it as it is. Responsibilities and requirements are picked up from the text."
        error={errors.description}
      >
        <Textarea value={value.description} onChange={set('description')} rows={12} className="min-h-56" />
      </Field>
    </div>
  );
}

/** Editable list of one-line requirements. */
export function RequirementsEditor({ value, onChange }) {
  const update = (index, text) => onChange(value.map((item, i) => (i === index ? text : item)));
  return (
    <div>
      <ul className="space-y-2">
        {value.map((requirement, index) => (
          <li key={index} className="flex items-center gap-1">
            <Input
              aria-label={`Requirement ${index + 1}`}
              value={requirement}
              onChange={(event) => update(index, event.target.value)}
            />
            <button
              type="button"
              aria-label={`Remove requirement ${index + 1}`}
              onClick={() => onChange(value.filter((_, i) => i !== index))}
              className={iconButton}
            >
              <X className="size-4" />
            </button>
          </li>
        ))}
      </ul>
      <Button variant="outline" size="sm" className="mt-3" onClick={() => onChange([...value, ''])}>
        Add requirement
      </Button>
    </div>
  );
}

function OptionsEditor({ question, number, onChange }) {
  const setOption = (index, text) =>
    onChange({ ...question, options: question.options.map((option, i) => (i === index ? text : option)) });
  const removeOption = (index) => {
    const options = question.options.filter((_, i) => i !== index);
    const answer = question.answer_index === index ? 0 : question.answer_index - (question.answer_index > index ? 1 : 0);
    onChange({ ...question, options, answer_index: answer });
  };
  return (
    <fieldset>
      <legend className="text-sm font-medium text-gray-900">
        Options <span className="font-normal text-gray-600">Select the correct one</span>
      </legend>
      <ul className="mt-2 space-y-2">
        {question.options.map((option, index) => (
          <li key={index} className="flex items-center gap-2">
            <input
              type="radio"
              name={`correct-${question.id}`}
              checked={question.answer_index === index}
              onChange={() => onChange({ ...question, answer_index: index })}
              aria-label={`Option ${index + 1} is the correct answer to question ${number}`}
              className="size-4 shrink-0 accent-emerald-600"
            />
            <Input
              aria-label={`Question ${number}, option ${index + 1}`}
              value={option}
              onChange={(event) => setOption(index, event.target.value)}
              className={cn(question.answer_index === index && 'border-emerald-600')}
            />
            <button
              type="button"
              aria-label={`Remove option ${index + 1} from question ${number}`}
              disabled={question.options.length <= 2}
              onClick={() => removeOption(index)}
              className={cn(iconButton, 'disabled:pointer-events-none disabled:opacity-30')}
            >
              <X className="size-4" />
            </button>
          </li>
        ))}
      </ul>
      {question.options.length < 6 && (
        <button type="button" onClick={() => onChange({ ...question, options: [...question.options, ''] })} className={cn(textButton, 'mt-2 ml-6')}>
          Add option
        </button>
      )}
    </fieldset>
  );
}

function QuestionEditor({ question, number, total, onChange, onMove, onRemove }) {
  const set = (field) => (event) => onChange({ ...question, [field]: event.target.value });
  return (
    <li className="py-6 first:pt-0">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-medium text-gray-900">
          Question {number}
          <span className="ml-2 font-normal text-gray-600">{question.type === 'mcq' ? 'Multiple choice' : 'Written answer'}</span>
        </h4>
        <div className="flex items-center gap-3">
          <button type="button" className={textButton} disabled={number === 1} onClick={() => onMove(-1)} aria-label={`Move question ${number} up`}>Move up</button>
          <button type="button" className={textButton} disabled={number === total} onClick={() => onMove(1)} aria-label={`Move question ${number} down`}>Move down</button>
          <button type="button" className={cn(textButton, 'text-rose-700 hover:text-rose-800')} onClick={onRemove} aria-label={`Remove question ${number}`}>Remove</button>
        </div>
      </div>
      <div className="space-y-4">
        <Field label="Prompt">
          <Textarea value={question.prompt} onChange={set('prompt')} rows={2} className="min-h-16" />
        </Field>
        {question.type === 'mcq' ? (
          <OptionsEditor question={question} number={number} onChange={onChange} />
        ) : (
          <Field label="What a good answer covers" hint="Used to grade the answer. Candidates never see this.">
            <Textarea value={question.guidance || ''} onChange={set('guidance')} rows={2} className="min-h-16" />
          </Field>
        )}
        <div className="grid max-w-md grid-cols-[minmax(0,1fr)_6rem] gap-4">
          <Field label="Skill tested" optional>
            <Input value={question.skill || ''} onChange={set('skill')} />
          </Field>
          <Field label="Points">
            <Input
              type="number"
              min={1}
              max={20}
              value={question.points}
              onChange={(event) => onChange({ ...question, points: Math.max(1, Number(event.target.value) || 1) })}
            />
          </Field>
        </div>
      </div>
    </li>
  );
}

/**
 * Editor for a job's assessment and interview length.
 * @param {object} props
 * @param {{time_limit_minutes: number, questions: object[]}} props.value
 * @param {(assessment: object) => void} props.onChange
 * @param {number} props.interviewCount
 * @param {(count: number) => void} props.onInterviewCountChange
 */
export function AssessmentEditor({ value, onChange, interviewCount, onInterviewCountChange }) {
  const { questions } = value;
  const setQuestions = (next) => onChange({ ...value, questions: next });
  const move = (index, step) => {
    const next = [...questions];
    [next[index], next[index + step]] = [next[index + step], next[index]];
    setQuestions(next);
  };
  const totalPoints = questions.reduce((sum, question) => sum + Number(question.points || 0), 0);

  return (
    <div>
      <div className="grid max-w-md grid-cols-2 gap-4">
        <Field label="Time limit (minutes)">
          <Input
            type="number"
            min={1}
            max={180}
            value={value.time_limit_minutes}
            onChange={(event) => onChange({ ...value, time_limit_minutes: Math.max(1, Number(event.target.value) || 1) })}
          />
        </Field>
        <Field label="Interview questions">
          <Select value={interviewCount} onChange={(event) => onInterviewCountChange(Number(event.target.value))}>
            {[3, 4, 5, 6, 7, 8].map((count) => <option key={count} value={count}>{count}</option>)}
          </Select>
        </Field>
      </div>

      <p className="mt-6 border-b border-gray-200/70 pb-3 text-sm text-gray-600">
        {questions.length
          ? `${questions.length} question${questions.length === 1 ? '' : 's'}, ${totalPoints} points in total`
          : 'No questions: candidates go straight from applying to the interview.'}
      </p>
      <ol className="divide-y divide-gray-200/70 pt-6">
        {questions.map((question, index) => (
          <QuestionEditor
            key={question.id}
            question={question}
            number={index + 1}
            total={questions.length}
            onChange={(next) => setQuestions(questions.map((item, i) => (i === index ? next : item)))}
            onMove={(step) => move(index, step)}
            onRemove={() => setQuestions(questions.filter((_, i) => i !== index))}
          />
        ))}
      </ol>
      <div className="flex flex-wrap gap-2 border-t border-gray-200/70 pt-5">
        <Button variant="outline" size="sm" onClick={() => setQuestions([...questions, blankQuestion('mcq')])}>
          Add multiple choice
        </Button>
        <Button variant="outline" size="sm" onClick={() => setQuestions([...questions, blankQuestion('short')])}>
          Add written question
        </Button>
      </div>
    </div>
  );
}
