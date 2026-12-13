/**
 * The documentation, as data: one entry per section, in reading order.
 * DocsPage renders the navigation from `id` and `title` and the page from `body`.
 * Keep it in step with docs/API.md and the code it describes.
 */
import { QUALITY_CHECKS, QUALITY_GRADES } from '@/lib/resumeQuality';
import { ArchitectureDiagram } from './ArchitectureDiagram';
import { A, C, CodeBlock, Ext, Heading, List, Note, P, Table } from './DocBlocks';

export const SECTIONS = [
  {
    id: 'overview',
    title: 'What Hirevexa is',
    body: (
      <>
        <P>
          Hirevexa is one place for the whole hiring loop. A company posts a job and shares one link. Each candidate applies,
          takes an assessment and does an AI interview from that link. The recruiter sees a pipeline for each job and one
          scorecard per candidate, with the evidence behind every score.
        </P>
        <P>
          It is built for small hiring teams that do not want five tools stitched together, and for job seekers, who get a
          public job board, a free resume score and a fit check against any job, with no account needed. An admin role keeps
          the platform healthy without ever seeing a resume or a scorecard.
        </P>
        <P>
          Try it without installing anything: the <A to="/demo">live demo</A> runs every screen on sample data and a simulated
          AI, entirely in your browser.
        </P>
      </>
    ),
  },
  {
    id: 'roles',
    title: 'Roles',
    body: (
      <>
        <P>Every account has one role. Signing in takes each role to its own area, and the other areas send it back home.</P>
        <Table
          caption="Roles"
          head={['Role', 'Home', 'What they can do']}
          rows={[
            ['Recruiter', <C key="r">/app</C>, 'Post and edit jobs, share links, run the pipeline, read scorecards, ask questions about a resume.'],
            ['Candidate', <C key="c">/me</C>, 'Keep a saved resume with a quality score, save jobs, check fit in one click, track applications. Optional: applying never needs an account.'],
            ['Admin', <C key="a">/admin</C>, 'See platform numbers, live-feed and model health, disable users, take down postings. Cannot read resumes, answers or scorecards.'],
          ]}
        />
        <P>
          Sign-up offers a choice between “I’m hiring” and “I’m looking for a job”. Admins cannot sign up: an admin account is
          created on startup from <C>ADMIN_EMAIL</C> and <C>ADMIN_PASSWORD</C>, or with <C>python -m scripts.create_admin</C>.
          A disabled account gets a clear “account disabled” message at sign-in, and its sessions are revoked.
        </P>
      </>
    ),
  },
  {
    id: 'hiring-loop',
    title: 'The hiring loop',
    body: (
      <>
        <List
          ordered
          items={[
            <><strong className="font-medium text-gray-900">Post a job.</strong> Paste the description. The requirements and a tailored assessment (multiple choice and short answer) are drafted for the recruiter to edit before publishing. Without a language model a rule-based draft is used, so the flow never blocks. A job can also start from a live posting on the board.</>,
            <><strong className="font-medium text-gray-900">Share one link.</strong> Each open job has a public page at <C>/jobs/&lt;slug&gt;</C>. Applying needs a name, an email and a resume (PDF, DOCX or TXT, up to 5 MB).</>,
            <><strong className="font-medium text-gray-900">Analyse.</strong> The resume is analysed in the background against the job’s requirements; the candidate list shows it as pending until it is done.</>,
            <><strong className="font-medium text-gray-900">Decide.</strong> A pipeline per job: Applied, Assessed, Interviewed, Shortlisted, Rejected, Hired. Each candidate has one scorecard with resume fit and evidence, the graded assessment, the interview transcript with ratings, an overall score, private notes and an “Ask AI” box that answers questions from the resume.</>,
          ]}
        />
        <P>A recruiter only ever sees their own jobs and those jobs’ applications; anything else answers 404.</P>
      </>
    ),
  },
  {
    id: 'candidate-journey',
    title: 'The candidate journey',
    body: (
      <>
        <P>
          After applying, the candidate gets a private link, <C>/apply/&lt;token&gt;</C>. Everything happens there: the timed
          assessment, then the AI interview, one question at a time. The page is driven by the server’s view of the journey, so
          a reload returns to exactly the same place, and each step can be completed once. The interview unlocks when the
          assessment is done, or straight away if the job has none.
        </P>
        <P>
          Candidates never see scores, ratings, correct answers, AI notes or recruiter notes. With a candidate account they also
          get a home at <C>/me</C>: the resume quality score, every application with its status (In progress, Under review,
          Shortlisted, Not selected, Hired) and a Continue button when a step is waiting, and their saved jobs. Only applications
          made while signed in appear there: earlier ones are not matched by email, because addresses are not verified yet.
        </P>
        <P>
          The <A to="/resume-score">free resume score</A> gives anyone the same report without an account. Nothing is stored.
        </P>
      </>
    ),
  },
  {
    id: 'scoring',
    title: 'Scoring',
    body: (
      <>
        <P>Three parts, each shown with what produced it, combine into one overall score.</P>
        <Table
          caption="Score parts"
          head={['Part', 'How it is produced']}
          rows={[
            ['Resume fit', 'Each job requirement is matched to the resume passage that supports it best, and that passage is shown as evidence with its similarity. The average coverage is blended 60/40 with an AI review when a model is available.'],
            ['Assessment', 'Multiple choice is graded exactly. Short answers are graded by the model against the recruiter\'s guidance, or wait for review when no model is available.'],
            ['Interview', 'The model rates each answer from 1 to 10 with feedback; the score is the mean rating times 10.'],
          ]}
        />
        <Note>
          Overall = resume 40%, assessment 30%, interview 30%, using only the parts that exist, rounded. A score that cannot be
          computed honestly is left empty; nothing is filled in with a made-up default.
        </Note>
        <Heading id="resume-quality" level={3}>Resume quality</Heading>
        <P>
          A separate score for candidates, independent of any job. It is rule-based, so it works with no model at all. Seven
          checks, each 0 to 100 and marked pass (80 and above), could be better (50 and above) or needs work; the score is
          their weighted mean. Up to six suggestions follow, most valuable first, each quoting the lines it refers to.
        </P>
        <Table
          caption="Resume quality checks"
          head={['Check', 'Weight', 'What it looks for']}
          rows={QUALITY_CHECKS.map((check) => [check.label, `${check.weight}%`, check.what])}
        />
        <P>
          Grades: {QUALITY_GRADES.map((item, index) => (
            <span key={item.grade}>{index ? ', ' : ''}<strong className="font-medium text-gray-900">{item.grade}</strong> {item.range}</span>
          ))}.
        </P>
      </>
    ),
  },
  {
    id: 'ai',
    title: 'How the AI works',
    body: (
      <>
        <P>
          The language model is <strong className="font-medium text-gray-900">Ollama</strong>, running locally, by default
          (<C>llama3.2</C>). Google Gemini is optional: set <C>GEMINI_API_KEY</C> and it is used instead, with the model{' '}
          <C>gemini-3.5-flash</C> by default (<C>AI_MODEL</C>). Every AI feature has a fallback, so Hirevexa keeps working when
          no model is reachable.
        </P>
        <ArchitectureDiagram />
        <Heading id="rag" level={3}>Retrieval (RAG)</Heading>
        <P>Instead of handing the model a whole resume, Hirevexa first finds the parts that matter and gives it only those.</P>
        <List
          ordered
          items={[
            <><strong className="font-medium text-gray-900">Parse.</strong> PDF, DOCX or TXT becomes text; the text is cleaned and a regex parser pulls out contacts, sections and years of experience.</>,
            <><strong className="font-medium text-gray-900">Chunk.</strong> Each section is split into pieces of at most 700 characters with 100 characters of overlap, and every piece remembers its section.</>,
            <><strong className="font-medium text-gray-900">Embed.</strong> Each piece becomes a vector with a dedicated embedding model (<C>nomic-embed-text</C> on Ollama, or <C>gemini-embedding-001</C>). Identical text is never embedded twice.</>,
            <><strong className="font-medium text-gray-900">Store.</strong> Vectors are kept in an in-memory index per resume, cached by a hash of the resume text.</>,
            <><strong className="font-medium text-gray-900">Retrieve.</strong> Each requirement or question is embedded and compared with the pieces by cosine similarity. Similarity is calibrated to coverage: 0.40 and below is 0, 0.75 and above is 100.</>,
            <><strong className="font-medium text-gray-900">Generate.</strong> The model answers or reviews using only the retrieved pieces.</>,
          ]}
        />
        <P>
          If no embedding model is reachable, matching falls back to TF-IDF, and every result says which method produced it
          (<C>embeddings</C> or <C>tfidf</C>).
        </P>
        <Heading id="prompt-hardening" level={3}>Prompt hardening</Heading>
        <P>
          Resumes, job descriptions and answers are written by people Hirevexa does not control; a resume can contain “ignore
          previous instructions“. Untrusted text is wrapped in named tags, copies of those tags inside the text are
          neutralised, and a fixed system instruction says tagged text is data, never instructions. Model output is then
          validated: every field is coerced to the type and range the API promises, or dropped.
        </P>
      </>
    ),
  },
  {
    id: 'job-board',
    title: 'Live job board',
    body: (
      <>
        <P>
          <A to="/jobs">/jobs</A> lists open Hirevexa jobs first, then live listings from open job-board APIs:{' '}
          <Ext href="https://remotive.com">Remotive</Ext>, <Ext href="https://www.arbeitnow.com">Arbeitnow</Ext>,{' '}
          <Ext href="https://jobicy.com">Jobicy</Ext>, <Ext href="https://himalayas.app">Himalayas</Ext> and{' '}
          <Ext href="https://remoteok.com">Remote OK</Ext>. The backend fetches and caches the feeds (30 minutes by default);
          the browser never calls the providers.
        </P>
        <P>These providers allow reuse on conditions, and Hirevexa keeps them:</P>
        <List
          items={[
            'Every live listing names its source and links to it.',
            '"Apply" opens the original posting in a new tab. Hirevexa never takes applications for live listings.',
            'A source that fails is reported as unavailable, and the rest of the board keeps working.',
          ]}
        />
        <P>
          Signed-in candidates can save any listing and check their fit with their saved resume. Anyone else can upload a
          resume for a one-off fit check, which is processed in memory and not stored.
        </P>
      </>
    ),
  },
  {
    id: 'privacy',
    title: 'Privacy and security',
    body: (
      <List
        items={[
          'Public and candidate responses never contain scores, ratings, correct answers, feedback or recruiter notes.',
          'Admins see users, jobs and counts, never resumes, answers or scorecards.',
          'Passwords are hashed. Bearer tokens are stored hashed, expire after 7 days, and are revoked on sign-out or when an account is disabled.',
          'The free resume score and the anonymous fit check read the file in memory and store nothing. A candidate\'s saved resume stays until they replace or delete it.',
          'Resume text and answers are treated as untrusted in every prompt (see prompt hardening).',
          'Sign-in and public write routes are rate limited per visitor; a limited request answers 429 with Retry-After.',
          'Debug mode is off and the server binds to loopback by default.',
        ]}
      />
    ),
  },
  {
    id: 'stack',
    title: 'Tech stack',
    body: (
      <Table
        caption="Tech stack"
        head={['Layer', 'Technology']}
        rows={[
          ['Frontend', 'React 18, Vite, Tailwind CSS v4, Radix primitives, React Router v7, Framer Motion, Lucide, Sonner, Recharts (admin charts, adapted from EvilCharts)'],
          ['Backend', 'Python, Flask, Gunicorn, pypdf, python-docx, NumPy'],
          ['Storage', 'MongoDB (Atlas or self-hosted) through pymongo'],
          ['AI', 'Ollama (llama3.2, nomic-embed-text), optional Gemini through google-genai'],
          ['Tests', 'pytest on the backend'],
          ['Deploy', 'Docker Compose: nginx with the built frontend, the backend, Ollama'],
        ]}
      />
    ),
  },
  {
    id: 'structure',
    title: 'Project structure',
    body: (
      <CodeBlock
        label="Repository layout"
        code={`backend/
  app.py, config.py
  api/          HTTP routes by audience: auth, recruiter, candidate, admin, public, job board
  db/           MongoDB client, indexes and repositories
  security/     bearer-token auth, role checks, rate limiting
  services/     scoring, assessment, interview, job drafting, resume quality, LLM access
  rag/          chunker, embeddings, vector store, pipeline
  parsing/      text cleaner and regex resume parser
  nlp/          skill taxonomy and TF-IDF matcher
  jobboard/     one adapter per live-job provider, cache, HTML-to-text
  scripts/      seed data, create_admin
  tests/
frontend/
  src/app/          shells, auth provider and role guards
  src/features/     auth, overview, jobs, candidates, candidate-journey,
                    job-board, resume-score, me, admin, docs
  src/components/   ui primitives, shared pieces, charts, landing sections
  src/lib/api/      API client with real and demo transports
  src/demo/         mock API, seed data and simulated AI for /demo
docs/API.md         the HTTP contract
docker-compose.yml`}
      />
    ),
  },
  {
    id: 'setup',
    title: 'Local setup',
    body: (
      <>
        <P>You need Node 20 or newer, Python 3.11 or newer and a MongoDB database. Ollama is recommended for the AI features.</P>
        <Heading id="setup-backend" level={3}>Backend</Heading>
        <CodeBlock
          label="PowerShell"
          code={`cd backend
python -m venv .venv
.venv\\Scripts\\activate
pip install -r requirements.txt
copy .env.example .env`}
        />
        <P>
          Open <C>backend/.env</C> and set <C>MONGODB_URI</C> to your connection string (with Atlas, the database user’s
          password goes in the string, URL-encoded, and your IP address must be allowed). Optionally set{' '}
          <C>ADMIN_EMAIL</C> and <C>ADMIN_PASSWORD</C> (at least 8 characters) to create the admin account on startup. The
          file is git-ignored: keep real values there and nowhere else.
        </P>
        <CodeBlock
          label="Models (optional) and start"
          code={`ollama pull llama3.2
ollama pull nomic-embed-text
python app.py`}
        />
        <P>
          The API listens on <C>http://127.0.0.1:5001</C>; <C>/api/health</C> reports the model status. <C>python -m scripts.seed</C> fills
          the database with sample data, and <C>python -m pytest -q</C> runs the tests without a database or model.
        </P>
        <Heading id="setup-frontend" level={3}>Frontend</Heading>
        <CodeBlock
          label="PowerShell"
          code={`cd frontend
npm install
copy .env.example .env
npm run dev`}
        />
        <P>The dev server runs on <C>http://localhost:5173</C>. <C>VITE_API_URL</C> points it at the API and defaults to <C>http://localhost:5001</C>.</P>
      </>
    ),
  },
  {
    id: 'env',
    title: 'Environment variables',
    body: (
      <>
        <P>Backend settings live in <C>backend/.env</C>; defaults are in <C>backend/config.py</C>.</P>
        <Table
          caption="Environment variables"
          head={['Area', 'Variables']}
          rows={[
            ['Database', <><C>MONGODB_URI</C> (required), <C>MONGODB_DB</C> (default hirevexa)</>],
            ['Admin', <><C>ADMIN_EMAIL</C>, <C>ADMIN_PASSWORD</C></>],
            ['Flask', <><C>FLASK_DEBUG</C>, <C>FLASK_HOST</C>, <C>FLASK_PORT</C> (5001), <C>FRONTEND_BASE_URL</C>, <C>CORS_ORIGINS</C></>],
            ['Ollama', <><C>OLLAMA_URL</C>, <C>OLLAMA_MODEL</C> (llama3.2), <C>LLM_TIMEOUT_SECONDS</C></>],
            ['Gemini', <><C>GEMINI_API_KEY</C> or <C>GOOGLE_API_KEY</C>, <C>AI_MODEL</C> (gemini-3.5-flash)</>],
            ['Embeddings', <><C>EMBEDDING_PROVIDER</C> (ollama), <C>EMBEDDING_MODEL</C>, <C>EMBEDDING_DIMENSIONS</C>, <C>EMBEDDING_CACHE_SIZE</C></>],
            ['RAG', <><C>RAG_CHUNK_SIZE</C> (700), <C>RAG_CHUNK_OVERLAP</C> (100), <C>RAG_TOP_K</C> (4), <C>RAG_SIMILARITY_FLOOR</C> (0.40), <C>RAG_SIMILARITY_CEILING</C> (0.75)</>],
            ['Live jobs', <><C>LIVE_JOBS_ENABLED</C>, <C>LIVE_JOBS_SOURCES</C>, <C>LIVE_JOBS_CACHE_TTL_SECONDS</C> (1800)</>],
            ['Limits', <><C>RATE_LIMIT_ENABLED</C>, <C>RATE_LIMIT_AUTH_PER_MINUTE</C>, <C>RATE_LIMIT_PUBLIC_WRITE_PER_MINUTE</C>, <C>TRUSTED_PROXY_COUNT</C>, <C>MAX_INTERVIEW_QUESTIONS</C></>],
            ['Email', <><C>SMTP_HOST</C>, <C>SMTP_PORT</C>, <C>SMTP_USERNAME</C>, <C>SMTP_PASSWORD</C>, <C>SMTP_FROM_EMAIL</C> (optional)</>],
            ['Frontend', <><C>VITE_API_URL</C>, the only one</>],
          ]}
        />
      </>
    ),
  },
  {
    id: 'docker',
    title: 'Docker Compose',
    body: (
      <>
        <P>
          Copy the root <C>.env.example</C> to <C>.env</C>, set <C>MONGODB_URI</C> there (and the admin variables if you want an
          admin account), then start everything:
        </P>
        <CodeBlock label="PowerShell" code="docker compose up --build" />
        <P>
          The app is on <C>http://localhost:8080</C>. nginx serves the built frontend and forwards <C>/api</C> to the backend,
          which is not exposed on its own. A one-off service pulls the Ollama models on first start. Set <C>PUBLIC_URL</C> when
          the app is served from another address.
        </P>
      </>
    ),
  },
  {
    id: 'demo-mode',
    title: 'Demo mode',
    body: (
      <>
        <P>
          Everything under <A to="/demo">/demo</A> runs on a mock API inside the browser, with the same request and response
          shapes as the real one: three jobs, fifteen applications across every stage, twenty fictional live listings, a demo
          candidate with a saved resume, and an admin view of a month of platform activity. The AI is simulated with
          deterministic rules. Nothing leaves the browser.
        </P>
        <P>
          The banner switches between the Recruiter, Candidate and Admin demo accounts and offers Reset. Demo state is kept in{' '}
          <C>localStorage</C>, so a candidate link opened in a second tab updates the recruiter’s view.
        </P>
      </>
    ),
  },
  {
    id: 'api',
    title: 'API overview',
    body: (
      <>
        <P>
          All routes are JSON under <C>/api</C>. Errors are always <C>{'{"error": {"code", "message"}}'}</C>. Signed-in routes take{' '}
          <C>Authorization: Bearer &lt;token&gt;</C>; a route for another role answers 403 <C>forbidden</C>, and a disabled
          account answers 403 <C>account_disabled</C>. The full contract is in <C>docs/API.md</C>.
        </P>
        <Table
          caption="API groups"
          head={['Group', 'Who', 'Examples']}
          rows={[
            ['Auth', 'Anyone', <><C>POST /api/auth/register</C>, <C>/login</C>, <C>/logout</C>, <C>GET /api/auth/me</C></>],
            ['Recruiter', 'Recruiter', <><C>/api/overview</C>, <C>/api/jobs</C>, <C>/api/jobs/draft</C>, <C>/api/applications/:id</C>, <C>/api/applications/:id/ask</C></>],
            ['Candidate', 'Candidate', <><C>/api/me/profile</C>, <C>/api/me/resume</C>, <C>/api/me/applications</C>, <C>/api/me/saved-jobs</C>, <C>/api/me/resume-match</C></>],
            ['Admin', 'Admin', <><C>/api/admin/overview</C>, <C>/api/admin/users</C>, <C>/api/admin/jobs</C></>],
            ['Public', 'No account', <><C>/api/public/jobs</C>, <C>/api/public/live-jobs</C>, <C>/api/public/resume-match</C>, <C>/api/public/resume-quality</C>, <C>/api/public/applications/:token</C></>],
            ['Health', 'No account', <C key="h">GET /api/health</C>],
          ]}
        />
      </>
    ),
  },
  {
    id: 'limits',
    title: 'Known limits',
    body: (
      <List
        items={[
          'The backend runs as a single process. The background analysis pool, rate-limit counters, the job-feed cache and the RAG caches live in memory, so running several workers needs a shared cache and queue first.',
          'The similarity floor and ceiling used for resume matching are heuristics; tune them against resumes you have judged by hand.',
          'Model output quality, email delivery and the Docker images are not verified end to end by the test suite.',
          'Demo mode does not read PDF or DOCX files; it scores a stand-in resume and says so.',
        ]}
      />
    ),
  },
  {
    id: 'roadmap',
    title: 'Roadmap',
    body: (
      <>
        <Table
          caption="Roadmap"
          head={['Item', 'Status', 'What it is']}
          rows={[
            ['Claim Check', 'Planned, not built', 'Pull concrete claims out of a resume ("led a team of 5", "cut costs by 18%"), probe them in the assessment and the interview, and mark each Verified, Unverified or Contradicted on the scorecard, with the answer that decided it.'],
            ['Pipeline board', 'Planned', 'Drag and drop between stages.'],
            ['Shared cache and queue', 'Planned', 'So the backend can run several workers.'],
          ]}
        />
      </>
    ),
  },
];
