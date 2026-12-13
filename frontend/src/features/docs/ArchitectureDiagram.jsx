import { cn } from '@/lib/utils';

function Node({ title, detail, accent = false }) {
  return (
    <div className={cn('rounded-2xl border bg-white px-4 py-3', accent ? 'border-emerald-600' : 'border-gray-200')}>
      <p className="text-sm font-medium text-gray-900">{title}</p>
      <p className="mt-0.5 text-[13px] leading-snug text-gray-600">{detail}</p>
    </div>
  );
}

function Column({ label, children }) {
  return (
    <div className="min-w-0">
      <p className="mb-2 text-xs font-medium tracking-[0.18em] text-gray-600 uppercase">{label}</p>
      <div className="space-y-2">{children}</div>
    </div>
  );
}

/** A connector between columns: a hairline with an arrowhead, sideways on wide screens and downwards below. */
function Arrow({ label }) {
  return (
    <div aria-hidden="true" className="flex items-center justify-center gap-2 text-[11px] text-gray-600 md:flex-col">
      <svg viewBox="0 0 24 24" className="size-5 rotate-90 text-gray-400 md:rotate-0" fill="none" stroke="currentColor" strokeWidth="1.25">
        <path d="M3 12h17M14 6l6 6-6 6" />
      </svg>
      <span>{label}</span>
    </div>
  );
}

/**
 * How a request flows: the browser, the Flask API, and what the API talks to.
 * Plain HTML so it reflows on small screens and reads in order for screen readers.
 */
export function ArchitectureDiagram() {
  return (
    <figure className="mt-6 rounded-[1.5rem] border border-gray-200/70 bg-gray-50/70 p-4 sm:p-6">
      <div className="grid items-center gap-3 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto_minmax(0,1.1fr)]">
        <Column label="Browser">
          <Node title="React app" detail="Recruiter, candidate and admin areas, job board, docs" />
          <Node title="Demo mode" detail="Same pages on a mock API in the browser" />
        </Column>
        <Arrow label="/api, JSON" />
        <Column label="Server">
          <Node title="nginx" detail="Serves the app, forwards /api" />
          <Node title="Flask API" detail="Auth and roles, scoring, assessment, interview, RAG" accent />
        </Column>
        <Arrow label="calls" />
        <Column label="Services">
          <Node title="MongoDB" detail="Users, jobs, applications, saved jobs, tokens" />
          <Node title="Ollama or Gemini" detail="Language model and embeddings; rules and TF-IDF when absent" />
          <Node title="Job-board APIs" detail="Remotive, Arbeitnow, Jobicy, Himalayas, Remote OK, cached" />
        </Column>
      </div>
      <figcaption className="mt-4 text-[13px] text-gray-600">
        The browser only ever talks to the Hirevexa API. Models, the database and the job-board providers are reached by the backend.
      </figcaption>
    </figure>
  );
}
