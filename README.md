# Hirevexa

One place for the whole hiring loop. A company posts a job and shares one link. Candidates apply, take the online assessment and do an AI interview from that link. The recruiter sees a pipeline for each job and one scorecard for each candidate, with the evidence behind every score.

Hirevexa also has a public job board (Hirevexa jobs next to live listings from open job APIs) and a free resume score for job seekers.

Try it without installing anything backend-side: run the frontend and open `/demo`. It runs on sample data and a simulated AI, and nothing leaves the browser.

Full documentation is also available inside the app at `/readme`.

## Contents

- [What it does](#what-it-does)
- [Roles](#roles)
- [How scoring works](#how-scoring-works)
- [How the AI works](#how-the-ai-works)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [Getting started](#getting-started)
- [Environment variables](#environment-variables)
- [Docker](#docker)
- [Demo mode](#demo-mode)
- [API](#api)
- [Privacy and security](#privacy-and-security)
- [Known limits](#known-limits)
- [Roadmap](#roadmap)

## What it does

1. **Post a job.** Paste a job description. The AI drafts the requirements and a tailored assessment (multiple choice and short answer). The recruiter edits anything before publishing. Without a language model, a rule-based draft is used instead, so the flow never blocks.
2. **Share one link.** Each job gets a public page at `/jobs/<slug>`. Applying needs only a name, an email and a resume (PDF, DOCX or TXT).
3. **Candidate journey.** From a private link (`/apply/<token>`) the candidate takes a timed assessment, then an AI interview, one question at a time. The page is driven by the server, so it survives a reload.
4. **Decide.** The recruiter works a pipeline per job (Applied, Assessed, Interviewed, Shortlisted, Rejected, Hired) and opens one scorecard per candidate: resume fit with evidence, assessment result, interview transcript with ratings, an overall score, private notes, and an "Ask AI" box that answers questions about the resume.
5. **Job board.** `/jobs` lists open Hirevexa jobs first, then live listings. Candidates can check how their resume fits any job before applying.

## Roles

| Role | Who | What they can do |
| --- | --- | --- |
| Recruiter | HR or a hiring manager | Post and edit jobs, share links, run the pipeline, read scorecards, ask questions about a resume |
| Candidate | Job seeker | Browse and save jobs, keep a saved resume with a quality score, check fit, apply with the saved resume, track applications. An account is optional; applying never requires one. Only applications made while signed in appear in the account: earlier ones are not matched by email, because addresses are not verified |
| Admin | Platform owner | 30-day charts (sign-ups, applications, jobs posted, applications by stage), live-feed and AI health, disable users, take down postings. Admins cannot read resumes, answers or scorecards |

An admin account is created on startup from `ADMIN_EMAIL` and `ADMIN_PASSWORD`, or with `python -m scripts.create_admin`.

## How scoring works

Three parts, each shown with its evidence, combined into one overall score.

| Part | How it is produced |
| --- | --- |
| Resume fit | Every job requirement is matched to the passage in the resume that best supports it. The score is the average coverage, blended 60/40 with an AI review when a model is available |
| Assessment | Multiple choice is graded exactly. Short answers are graded by the AI against the recruiter's guidance, or marked "Awaiting review" when no model is available |
| Interview | The AI rates each answer from 1 to 10 with feedback; the score is the mean rating times 10 |

Overall = resume 40 %, assessment 30 %, interview 30 %, using only the parts that exist. A score is `null` when it cannot be computed honestly; nothing is replaced by a made-up default.

Candidates never see scores, ratings, feedback or recruiter notes.

**Resume quality** is a separate, job-independent score for candidates, shown at `/me/resume` and free at `/resume-score`. It is rule-based, so it works without any model:

| Check | Weight | What it looks at |
| --- | --- | --- |
| Contact details | 10 | Email, phone and a LinkedIn, GitHub or portfolio link |
| Structure | 15 | Summary, experience (or projects), education and skills sections |
| Measurable results | 25 | Share of bullets with a number that is not a year |
| Action verbs | 15 | Share of bullets that open with a strong verb; weak openers are flagged |
| Length | 10 | 300 to 900 words scores fully |
| Skills | 15 | Recognised skills from the taxonomy |
| Clarity | 10 | Overlong bullets, first-person phrasing and buzzwords |

Grades: Needs work (under 50), Fair (under 70), Good (under 85), Strong. Up to six suggestions are listed, most valuable first, each quoting the resume lines to improve. Recruiters never see this score.

## How the AI works

- **Language model.** Ollama running locally is the default (`llama3.2`). Google Gemini is optional and defaults to `gemini-3.5-flash` (Google currently routes this name to a newer Flash model). Set `GEMINI_API_KEY` to enable it.
- **Retrieval (RAG).** Resumes are parsed with regexes, split into section-aware chunks, embedded (`nomic-embed-text` on Ollama, or `gemini-embedding-001`), and kept in an in-memory vector index cached by resume hash. Requirements and questions retrieve the closest chunks by cosine similarity, and the model only sees those chunks, marked as untrusted data.
- **Fallback.** If no embedding model is reachable, matching falls back to TF-IDF, and scores are labelled with the method used.

A plain-language walkthrough is in [backend/rag/README.md](backend/rag/README.md).

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | React 18, Vite, Tailwind CSS v4, shadcn/ui (Radix), React Router v7, Framer Motion, Lucide, Sonner, Recharts (admin charts adapted from EvilCharts, MIT) |
| Design | Geist and Instrument Serif, warm off-white surfaces, emerald accent, light theme only |
| Backend | Python, Flask, Gunicorn, pypdf, python-docx, NumPy |
| Data | MongoDB (Atlas or self-hosted) through pymongo |
| AI | Ollama (`llama3.2`, `nomic-embed-text`), optional Gemini via `google-genai` |
| Tests | pytest on the backend (mongomock by default, or a real MongoDB through `TEST_MONGODB_URI`) |
| Deploy | Docker Compose: nginx, backend, Ollama |

## Project structure

```
backend/
  app.py, config.py
  api/          HTTP routes by audience: auth, jobs, applications, candidate, admin, public, job board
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
  src/app/        shell, router, auth context
  src/features/   auth, overview, jobs, candidates, candidate-journey, job-board, me, admin, docs
  src/components/ ui primitives, shared pieces, landing page sections
  src/lib/api/    API client with real and demo transports
  src/demo/       mock API, seed data and simulated AI for /demo
docs/API.md       the HTTP contract
docker-compose.yml
```

## Getting started

Requirements: Node 20 or newer, Python 3.11 or newer, a MongoDB database. Ollama is recommended for AI features.

### 1. Backend

```powershell
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
```

Open `backend/.env` and set at least:

- `MONGODB_URI`: your connection string. With Atlas, replace `<db_password>` with the database user's password (URL-encode special characters) and allow your IP address under Network Access.
- `ADMIN_EMAIL` and `ADMIN_PASSWORD` (optional): creates the admin account on startup.

The `.env` file is git-ignored. Never commit it.

Pull the local models (optional, but needed for real AI output):

```powershell
ollama pull llama3.2
ollama pull nomic-embed-text
```

Start the server:

```powershell
python app.py
```

It listens on `http://127.0.0.1:5001`. Check `http://127.0.0.1:5001/api/health`. To fill the database with sample data, run `python -m scripts.seed`; it prints the demo login.

Run the tests (no database or model needed; they use an in-memory MongoDB stand-in):

```powershell
pip install -r requirements-dev.txt
python -m pytest -q
```

To enable Gemini, run `pip install google-genai` and set `GEMINI_API_KEY`.

### 2. Frontend

```powershell
cd frontend
npm install
copy .env.example .env
npm run dev
```

Open `http://localhost:5173`. `VITE_API_URL` defaults to `http://localhost:5001`.

Useful pages: `/` landing, `/demo` the full demo, `/jobs` job board, `/resume-score` free resume score, `/readme` documentation, `/login` and `/signup`.

## Environment variables

Backend, set in `backend/.env`. Defaults are in `backend/config.py` and documented in `backend/.env.example`.

| Area | Variables |
| --- | --- |
| Database | `MONGODB_URI` (required), `MONGODB_DB` (default `hirevexa`) |
| Admin | `ADMIN_EMAIL`, `ADMIN_PASSWORD` |
| Flask | `FLASK_DEBUG` (False), `FLASK_HOST` (127.0.0.1), `FLASK_PORT` (5001), `FRONTEND_BASE_URL`, `CORS_ORIGINS` |
| Ollama | `OLLAMA_URL`, `OLLAMA_MODEL` (llama3.2), `LLM_TIMEOUT_SECONDS` (60) |
| Gemini | `GEMINI_API_KEY` or `GOOGLE_API_KEY`, `AI_MODEL` (gemini-3.5-flash) |
| Embeddings | `EMBEDDING_PROVIDER` (ollama), `EMBEDDING_MODEL`, `EMBEDDING_DIMENSIONS`, `EMBEDDING_CACHE_SIZE` |
| RAG | `RAG_CHUNK_SIZE`, `RAG_CHUNK_OVERLAP`, `RAG_TOP_K`, `RAG_SIMILARITY_FLOOR`, `RAG_SIMILARITY_CEILING` |
| Live jobs | `LIVE_JOBS_ENABLED`, `LIVE_JOBS_SOURCES`, `LIVE_JOBS_CACHE_TTL_SECONDS` |
| Limits | `RATE_LIMIT_ENABLED`, `RATE_LIMIT_AUTH_PER_MINUTE`, `RATE_LIMIT_PUBLIC_WRITE_PER_MINUTE`, `TRUSTED_PROXY_COUNT`, `ASSESSMENT_GRACE_SECONDS`, `MAX_INTERVIEW_QUESTIONS` |
| Email | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM_EMAIL` (optional; used for the "application received" email) |

Frontend: `VITE_API_URL` only.

## Docker

```powershell
copy .env.example .env
```

Set `MONGODB_URI` in that `.env`, then:

```powershell
docker compose up --build
```

The app is at `http://localhost:8080` and the demo at `http://localhost:8080/demo`. nginx serves the frontend and forwards `/api` to the backend. A one-off job pulls the Ollama models on first start. Set `PUBLIC_URL` if the app is served from another address.

## Demo mode

Everything under `/demo` runs on a mock API in the browser: sample jobs and candidates across all stages, a demo candidate account and admin data with 30 days of history, fictional live listings, and a rule-based simulated AI. A banner makes this explicit and offers Reset. Open a candidate link such as `/demo/apply/c_demo_priya` in a second tab to see the recruiter view update. The demo has a Recruiter, Candidate and Admin switcher. Demo state lives in `localStorage` under its own keys.

## API

All routes are JSON under `/api`. Errors are always `{"error": {"code", "message"}}`. The full contract, with request and response shapes, is in [docs/API.md](docs/API.md). Groups:

| Group | Examples |
| --- | --- |
| Auth | `POST /api/auth/register`, `/login`, `/logout`, `GET /me` |
| Recruiter | `/api/overview`, `/api/jobs`, `/api/jobs/draft`, `/api/applications/:id`, `/api/applications/:id/ask` |
| Candidate | `/api/me/profile`, `/api/me/resume`, `/api/me/applications`, `/api/me/saved-jobs` |
| Admin | `/api/admin/overview`, `/api/admin/users`, `/api/admin/jobs` |
| Public | `/api/public/jobs`, `/api/public/live-jobs`, `/api/public/resume-match`, `/api/public/resume-quality`, `/api/public/applications/:token/...` |

## Privacy and security

- Public and candidate responses never contain scores, ratings, correct answers, feedback or recruiter notes. Tests scan responses for this.
- Passwords are hashed. Bearer tokens are stored hashed, expire after 7 days and are revoked on logout or when a user is disabled.
- A recruiter only sees their own jobs and applications; anything else returns 404.
- Resume text and candidate answers are treated as untrusted in every prompt.
- The free resume score and fit check process the file in memory and store nothing.
- Rate limits apply to sign-in and public write routes. Debug mode is off and the server binds to loopback by default.
- Live job listings name their source, link to the original posting, and send "Apply" there. Hirevexa never takes applications for them.

## Known limits

- The backend runs as a single process: the background analysis pool, rate-limit counters, job feed cache and RAG caches live in memory. Scaling out needs a shared cache and queue first.
- Calibration constants for resume matching (similarity floor and ceiling) are heuristics and should be tuned against resumes you have judged by hand.
- Gemini and Ollama output quality, SMTP delivery and the Docker images have not been verified end to end in this repository's test suite.
- There is no email verification yet, so earlier applications are not attached to a new account by email. Verification is needed before that can be turned on.
- There is no license file yet.

## Roadmap

- **Claim Check (planned, not built).** Extract concrete claims from a resume, probe them in the assessment and interview, and mark each Verified, Unverified or Contradicted on the scorecard, with the answer that decided it.
- Pipeline board with drag and drop.
- Shared cache and queue so the backend can run several workers.
