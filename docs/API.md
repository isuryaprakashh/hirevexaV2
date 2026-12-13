# Hirevexa API

Hirevexa is one place for the whole hiring loop: post a job, share one link,
and each candidate applies, takes an assessment and does an AI interview. The
recruiter sees a single scorecard per candidate and moves them through a
pipeline.

All routes are JSON under `/api`. Errors are always
`{"error": {"code": "snake_case", "message": "Human readable"}}` with a 4xx/5xx
status. Timestamps are ISO 8601 UTC strings. IDs are opaque strings.

There are two audiences:

- **Recruiter** routes need `Authorization: Bearer <token>`.
- **Public** routes (`/api/public/...`) need no login. A candidate is identified
  by the private `token` in their link. Public responses never include scores,
  ratings, correct answers or AI notes.

## Shared shapes

```jsonc
// User
{ "id": "u_1", "name": "Ada Recruiter", "email": "ada@example.com", "company": "Northwind" }

// Job (recruiter view)
{
  "id": "j_1",
  "slug": "senior-full-stack-engineer-x7k2",   // public link: /jobs/<slug>
  "title": "Senior Full-Stack Engineer",
  "location": "Remote",
  "employment_type": "Full-time",              // free text
  "description": "Plain text job description",
  "requirements": ["5+ years of experience", "React and TypeScript"],
  "status": "open",                             // draft | open | closed
  "assessment": Assessment,
  "interview": { "question_count": 5 },
  "stats": { "total": 12, "applied": 4, "assessed": 3, "interviewed": 3, "shortlisted": 1, "rejected": 1, "hired": 0 },
  "created_at": "2026-12-12T10:00:00Z"
}

// Assessment
{
  "time_limit_minutes": 20,
  "questions": [
    { "id": "q1", "type": "mcq",   "prompt": "…", "options": ["A", "B", "C", "D"], "answer_index": 2, "skill": "React", "points": 1 },
    { "id": "q2", "type": "short", "prompt": "…", "guidance": "What a good answer covers", "skill": "System design", "points": 3 }
  ]
}

// Application summary (rows in lists)
{
  "id": "a_1", "job_id": "j_1", "job_title": "Senior Full-Stack Engineer",
  "name": "Priya Raman", "email": "priya@example.com",
  "stage": "interviewed",         // applied | assessed | interviewed | shortlisted | rejected | hired
  "analysis_status": "done",      // pending | done | failed  (resume analysis runs in the background)
  "scores": { "resume": 91, "assessment": 80, "interview": 84, "overall": 86 },   // any may be null
  "created_at": "…", "updated_at": "…"
}

// Application detail = summary plus:
{
  "phone": "+1 555 0134",
  "token": "c_9f…",                              // candidate link: /apply/<token>
  "notes": "Recruiter's private notes",
  "resume": {
    "text": "Full resume text",
    "summary": "AI notes on fit",
    "years_experience": 7,
    "links": ["https://…"],
    "matched_skills": ["React"], "missing_skills": ["Kubernetes"],
    "semantic_score": 93, "llm_score": 88, "semantic_method": "embeddings",   // embeddings | tfidf | null
    "evidence": [ { "requirement": "PostgreSQL at scale", "excerpt": "GraphQL APIs on PostgreSQL…", "section": "experience", "similarity": 0.88 } ]
  },
  "assessment": {                                  // null until submitted
    "submitted_at": "…", "score": 80, "earned_points": 8, "total_points": 10,
    "answers": [ { "question_id": "q1", "prompt": "…", "type": "mcq", "response": "B", "correct": true, "earned": 1, "points": 1, "feedback": null } ]
  },
  "interview": {                                   // null until started
    "status": "completed",                         // active | completed
    "question_count": 5,
    "score": 84,                                   // mean rating scaled to 0-100, null until an answer is rated
    "turns": [ { "question": "…", "answer": "…", "rating": 9, "feedback": "…" } ],
    "current_question": null
  }
}
```

`scores.overall` is the weighted mean of the parts that exist (resume 40,
assessment 30, interview 30), rounded; null if none exist.

## Auth

| Method | Path | Body | Returns |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | `{name, email, password, company?}` | `{token, user}` |
| POST | `/api/auth/login` | `{email, password}` | `{token, user}` |
| GET | `/api/auth/me` | | `{user}` |
| POST | `/api/auth/logout` | | `{ok: true}` |

Passwords are at least 8 characters. Tokens expire after 7 days.

## Recruiter

| Method | Path | Body / query | Returns |
| --- | --- | --- | --- |
| GET | `/api/overview` | | `{stats: {open_jobs, candidates, awaiting_review, shortlisted}, recent_applications: [ApplicationSummary], jobs: [Job]}` |
| GET | `/api/jobs` | | `{jobs: [Job]}` |
| POST | `/api/jobs/draft` | `{title, description}` | `{requirements: [string], assessment: Assessment}` AI draft, nothing saved |
| POST | `/api/jobs` | `{title, description, location?, employment_type?, requirements?, assessment?, interview?, status?}` | `{job}` (missing requirements/assessment are drafted) |
| GET | `/api/jobs/:id` | | `{job}` |
| PATCH | `/api/jobs/:id` | any Job field above | `{job}` |
| DELETE | `/api/jobs/:id` | | `{ok: true}` (also deletes its applications) |
| GET | `/api/jobs/:id/applications` | `?stage=` | `{applications: [ApplicationSummary]}` |
| POST | `/api/jobs/:id/applications` | multipart: `resume` file, `name?`, `email?` | `{application: ApplicationSummary}` recruiter adds a candidate by hand |
| GET | `/api/applications/:id` | | `{application: ApplicationDetail}` |
| PATCH | `/api/applications/:id` | `{stage?, notes?}` | `{application: ApplicationDetail}` |
| DELETE | `/api/applications/:id` | | `{ok: true}` |
| POST | `/api/applications/:id/ask` | `{message}` | `{reply, sources: [string]}` question answered from the resume |
| GET | `/api/health` | (no auth) | `{status, llm: {provider, model}, embeddings: {provider, model}, database: {ok}}` |

A recruiter only sees their own jobs and those jobs' applications; anything
else is 404.

## Public (candidate)

| Method | Path | Body | Returns |
| --- | --- | --- | --- |
| GET | `/api/public/jobs/:slug` | | `{job: {title, location, employment_type, description, requirements, company, has_assessment, interview_question_count}}` 404 unless open |
| POST | `/api/public/jobs/:slug/apply` | multipart: `name`, `email`, `phone?`, `resume` file | `{token}` |
| GET | `/api/public/applications/:token` | | `Journey` |
| GET | `/api/public/applications/:token/assessment` | | `{time_limit_minutes, questions: [{id, type, prompt, options?, points}]}` no answers or guidance |
| POST | `/api/public/applications/:token/assessment` | `{answers: [{question_id, response}]}` (`response` is the option index for mcq, text for short) | `Journey` |
| POST | `/api/public/applications/:token/interview/start` | | `Journey` |
| POST | `/api/public/applications/:token/interview/answer` | `{answer}` | `Journey` |

```jsonc
// Journey: everything the candidate page needs, and nothing it should not see
{
  "candidate_name": "Priya Raman",
  "job": { "title": "…", "company": "…" },
  "steps": {
    "application": "done",
    "assessment": "todo",        // todo | done | skipped (job has no assessment)
    "interview": "locked"        // locked | todo | active | done
  },
  "interview": {                  // present once started
    "question_number": 2, "question_count": 5,
    "current_question": "…",      // null when done
    "turns": [ { "question": "…", "answer": "…" } ]   // no ratings
  }
}
```

The interview unlocks after the assessment is done or skipped. Each step can be
completed once.

## Job board (public)

The public board at `/jobs` lists jobs posted on Hirevexa first, then live
listings from open job-board APIs (Remotive, Arbeitnow, Jobicy, Himalayas,
Remote OK). Those providers allow reuse on condition that the source is named,
linked, and that "apply" goes to the original posting, so every live job
carries its `source` and original `url`, and Hirevexa never takes applications
for them. The backend fetches and caches the feeds; the browser never calls the
providers directly.

| Method | Path | Query / body | Returns |
| --- | --- | --- | --- |
| GET | `/api/public/jobs` | `?q=` | `{jobs: [{slug, title, company, location, employment_type, excerpt, created_at}]}` open Hirevexa jobs |
| GET | `/api/public/live-jobs` | `?q=&location=&remote=true&source=&page=1&per_page=20` | `{jobs: [LiveJob], total, page, per_page, sources: [{id, name, url, ok}], updated_at}` |
| GET | `/api/public/live-jobs/:id` | | `{job: LiveJob}` with the full `description` |
| POST | `/api/public/resume-match` | multipart: `resume` file, and `live_job_id` or `job_slug` or `description` | `ResumeMatch` |

```jsonc
// LiveJob
{
  "id": "remotive:2086540",                     // "<source id>:<provider id>", URL-safe
  "source": { "id": "remotive", "name": "Remotive", "url": "https://remotive.com" },
  "title": "Inside Sales Contractor",
  "company": "Credit Wellness, LLC",
  "company_logo": "https://…",                  // may be null
  "location": "Worldwide",                      // may be ""
  "remote": true,
  "employment_type": "Full-time",               // may be null
  "tags": ["sales"],
  "salary": "OTE $25k - $35k",                  // display string, may be null
  "published_at": "2026-12-08T21:48:02Z",
  "url": "https://remotive.com/remote-jobs/…",  // original posting; "Apply" opens this in a new tab
  "excerpt": "Plain text, up to 300 characters",
  "description": "Plain text. Present on the detail route; list items may omit it."
}

// ResumeMatch: a free fit check for candidates, no account needed
{
  "score": 78,                                   // may be null if nothing could be computed
  "summary": "Two or three sentences on fit",    // may be null when no language model is available
  "matched_skills": ["React"], "missing_skills": ["Kubernetes"],
  "evidence": [ { "requirement": "…", "excerpt": "…", "section": "experience", "similarity": 0.81 } ],
  "semantic_method": "embeddings"                // embeddings | tfidf | null
}
```

The resume sent to `/resume-match` is processed in memory and not stored. The
route is rate limited per IP (429 with `Retry-After`).

In the recruiter's "new job" flow, "Start from a live posting" lets them pick a
`LiveJob` and prefill the title and description before drafting with AI.

## Roles, candidate accounts, resume quality and admin

Every user has a `role`: `recruiter`, `candidate` or `admin`. `User` gains
`role` and `created_at`. `POST /api/auth/register` accepts `role`
(`recruiter` default, or `candidate`; never `admin`). An admin is created or
promoted on startup from `ADMIN_EMAIL` + `ADMIN_PASSWORD` when both are set, or by
`python -m scripts.create_admin`. Recruiter routes return 403 `forbidden`
for other roles, candidate routes (`/api/me/...`) need role `candidate`, admin
routes (`/api/admin/...`) need role `admin`. A disabled user gets 403
`account_disabled` on login and on every authenticated call.

Applying never requires an account. A signed-in candidate who applies has the
application linked to them. Applications made without signing in are never
attached later by matching the email: addresses are not verified, so that would
let anyone who registers an address see another person's applications.

### Resume quality (public and candidate)

| Method | Path | Body | Returns |
| --- | --- | --- | --- |
| POST | `/api/public/resume-quality` | multipart: `resume` file | `ResumeQuality` (nothing stored, rate limited) |

```jsonc
// ResumeQuality: how good the resume is on its own, independent of any job.
// Rule-based, so it works with no language model.
{
  "score": 72,                                   // 0-100
  "grade": "Good",                               // Needs work (<50) | Fair (<70) | Good (<85) | Strong
  "word_count": 412,
  "checks": [                                    // fixed set, fixed order
    { "id": "contact",   "label": "Contact details",     "score": 100, "weight": 10, "status": "pass", "detail": "Email, phone and a profile link found." },
    { "id": "sections",  "label": "Structure",           "score": 75,  "weight": 15, "status": "warn", "detail": "No summary section." },
    { "id": "impact",    "label": "Measurable results",  "score": 40,  "weight": 25, "status": "fail", "detail": "3 of 9 bullets include a number." },
    { "id": "verbs",     "label": "Action verbs",        "score": 80,  "weight": 15, "status": "pass", "detail": "…" },
    { "id": "length",    "label": "Length",              "score": 100, "weight": 10, "status": "pass", "detail": "…" },
    { "id": "skills",    "label": "Skills",              "score": 90,  "weight": 15, "status": "pass", "detail": "…" },
    { "id": "clarity",   "label": "Clarity",             "score": 70,  "weight": 10, "status": "warn", "detail": "…" }
  ],                                             // status: pass (>=80) | warn (>=50) | fail
  "suggestions": [                               // most valuable first, at most 6
    { "check": "impact", "title": "Add numbers to your results", "detail": "Six bullets describe work without an outcome.", "examples": ["Maintained billing services in Python and SQL"] }
  ],
  "ai_rewrite": null                             // reserved; always null for now
}
```

### Candidate account (role candidate)

| Method | Path | Body | Returns |
| --- | --- | --- | --- |
| GET | `/api/me/profile` | | `{profile}` |
| PATCH | `/api/me/profile` | `{name?, phone?, headline?, location?}` | `{profile}` |
| PUT | `/api/me/resume` | multipart: `resume` file | `{profile}` stores the text and recomputes quality |
| DELETE | `/api/me/resume` | | `{profile}` |
| GET | `/api/me/applications` | | `{applications: [MyApplication]}` |
| GET | `/api/me/saved-jobs` | | `{saved: [SavedJob]}` |
| POST | `/api/me/saved-jobs` | `{kind: "hirevexa" \| "live", ref, title, company, location?, url?}` (`ref` = job slug or live job id) | `{saved: SavedJob}` (idempotent) |
| DELETE | `/api/me/saved-jobs/:id` | | `{ok: true}` |
| POST | `/api/me/resume-match` | `{live_job_id \| job_slug \| description}` | `ResumeMatch` using the saved resume; 409 `no_resume` without one |

```jsonc
// profile
{ "name": "…", "email": "…", "phone": null, "headline": null, "location": null,
  "resume": null | { "filename": "cv.pdf", "updated_at": "…", "skills": ["python"], "years_experience": 6, "quality": ResumeQuality } }

// MyApplication: the candidate's own view. Never scores, ratings or recruiter notes.
{ "token": "c_…", "job": { "title": "…", "company": "…", "slug": "…" }, "applied_at": "…",
  "status": "in_progress",                       // in_progress | under_review | shortlisted | not_selected | hired
  "steps": { "application": "done", "assessment": "todo", "interview": "locked" } }   // as in Journey

// SavedJob
{ "id": "s_1", "kind": "live", "ref": "remotive:2086540", "title": "…", "company": "…", "location": "…", "url": "…", "saved_at": "…" }
```

`status` mapping: stage `shortlisted`/`hired`/`rejected` -> `shortlisted`/`hired`/`not_selected`;
otherwise `under_review` once every step is done or skipped, else `in_progress`.

`POST /api/public/jobs/:slug/apply` accepts an optional bearer token of a
candidate; then `resume` may be omitted to use the saved resume, and
`name`/`email` default to the profile.

### Admin (role admin)

| Method | Path | Query / body | Returns |
| --- | --- | --- | --- |
| GET | `/api/admin/overview` | | `{stats: {users, recruiters, candidates, jobs, open_jobs, applications, applications_last_7_days}, live_jobs: {total, updated_at, sources: [{id, name, ok, count}]}, llm: {provider, model, reachable}, embeddings: {provider, model}, series: AdminSeries}` |
| GET | `/api/admin/users` | `?q=&role=&page=1&per_page=25` | `{users: [User + {disabled, jobs_count, applications_count}], total, page, per_page}` |
| PATCH | `/api/admin/users/:id` | `{disabled}` | `{user}` (an admin cannot disable themself; disabling revokes tokens) |
| GET | `/api/admin/jobs` | `?q=&status=&page=1&per_page=25` | `{jobs: [{id, slug, title, company, owner: {id, name, email}, status, applications_count, created_at}], total, page, per_page}` |
| PATCH | `/api/admin/jobs/:id` | `{status: "closed" \| "open"}` | `{job}` take down or restore a posting |

Admins cannot read resumes, answers or scorecards.

Admin details:
- `PATCH /api/admin/users/:id` returns the admin user row (User plus `disabled`,
  `jobs_count`, `applications_count`). Disabling yourself is 409 `cannot_disable_self`.
  Disabling deletes the user's tokens, so an existing token then gets 401.
- `PATCH /api/admin/jobs/:id` returns the admin job row; `status: "draft"` is 400.
- `applications_count` is applications received (recruiter) or linked (candidate).

```jsonc
// AdminSeries: last 30 days, one entry per UTC day (oldest first, zero-filled), for the overview charts.
{
  "days": 30,
  "signups": [ { "date": "2026-11-14", "recruiters": 1, "candidates": 4 } ],
  "applications": [ { "date": "2026-11-14", "count": 7 } ],
  "jobs_posted": [ { "date": "2026-11-14", "count": 2 } ],
  "applications_by_stage": { "applied": 40, "assessed": 22, "interviewed": 15, "shortlisted": 6, "rejected": 9, "hired": 2 }
}
```

## Storage

Data lives in MongoDB (`MONGODB_URI`, database `MONGODB_DB`, default `hirevexa`).
When the database is unreachable, data routes answer 503 `database_unavailable`
and `/api/health` reports `database.ok: false`.
IDs stay opaque strings with the prefixes shown above (`u_`, `j_`, `a_`, `s_`);
Mongo's `_id` never appears in a response.
