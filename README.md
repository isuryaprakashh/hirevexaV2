<div align="center">

<img src="https://res.cloudinary.com/dgmk3fhuz/image/upload/v1771711196/HireVexa-logo-wPtF27tj_rghnbe.png" alt="Hirevexa Banner" width="200"/>

# Hirevexa — Intelligent Hiring, Simplified

AI-powered recruiting assistant with a **hybrid AI engine** (Ollama-first, with optional Google Gemini) that scans resumes, conducts live AI interviews, and provides real-time candidate scoring all from a single dashboard.

</div>


## Table of Contents

- [Features](#-features)
- [Architecture Overview](#-architecture-overview)
- [Tech Stack](#-tech-stack)
- [Project Structure](#-project-structure)
- [Getting Started](#-getting-started)
- [Environment Variables](#-environment-variables)
- [Frontend Architecture](#-frontend-architecture)
- [Backend Architecture](#-backend-architecture)
- [API Reference](#-api-reference)
- [Data Models](#-data-models)
- [Troubleshooting](#-troubleshooting)
- [License](#-license)

---

## ✨ Features

- **🎥 Live Interview Screening** — Real-time AI-powered interview with candidates via shareable link
- **💬 Live Chat** — Real-time messaging between recruiter and candidate during interviews
- **🔴 Live Status Indicator** — Pulsing badge shows when candidate has an active interview
- **🤖 AI / Local LLM Toggle** — Switch between Gemini AI and local Ollama for privacy
- **📊 Detailed AI Feedback** — Color-coded scores with actionable feedback for each answer
- **⚡ Command Palette** — Enhanced with new commands (`Ctrl + K`)
- **🚀 Real-time Upload Progress** — Detailed progress/percentage for uploaded files
- **👁️ PDF Preview** — View original resume PDFs directly in the dashboard
- **📦 Bulk Upload** — Drag & drop multiple files at once
- **🌙 Dark Mode** — Full dark mode support with emerald theme

---

## 🏛️ Architecture Overview

HireVexa follows a **client–server** architecture with three main layers:

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              Browser (User)                                 │
│  ┌────────────────────────────────────────────────────────────────────────┐ │
│  │              React Frontend  (Vite dev server :5173)                   │ │
│  │                                                                        │ │
│  │   Landing ─► Dashboard ─► Upload / Chat / Interview / PDF Preview      │ │
│  │   Pages        Page        Features                                    │ │
│  │     │           │             │                                        │ │
│  │     └───────────┴─────────────┘                                        │ │
│  │            │  services/api.js  (fetch + retry)                         │ │
│  └────────────┼───────────────────────────────────────────────────────────┘ │
│               │ HTTP / JSON                                                 │
└───────────────┼─────────────────────────────────────────────────────────────┘
                │
┌───────────────▼─────────────────────────────────────────────────────────────┐
│                     Flask Backend  (port 5001)                              │
│                                                                             │
│   routes/                          services/                                │
│   ├─ resume_routes.py              ├─ ai_service.py  (Hybrid AI Engine)     │
│   ├─ chat_routes.py                ├─ file_service.py (PDF/DOCX/TXT)        │
│   └─ interview_routes.py           └─ interview_service.py (Sessions)       │
│                                         │              │                    │
└─────────────────────────────────────────┼──────────────┼────────────────────┘
                                          │              │
                            ┌─────────────▼──┐    ┌──────▼────────────┐
                            │  Ollama (local) │   │  Google Gemini    │
                            │  :11434         │   │  (cloud, optional)│
                            │  Embeddings +   │   │  LLM reasoning    │
                            │  fallback LLM   │   │  (preferred when  │
                            └─────────────────┘   │   configured)     │
                                                  └───────────────────┘
```

### How it works

1. The **React frontend** (Vite, port 5173) provides the recruiter dashboard — resume uploads, candidate list, AI chat, and live interviews.
2. All API calls go through `services/api.js` which uses `fetch` with **exponential-backoff retry** logic to the Flask backend.
3. The **Flask backend** (port 5001) exposes REST endpoints organized into route blueprints (`resume`, `chat`, `interview`).
4. The backend delegates work to **service modules**:
   - `ai_service` — Hybrid AI engine: uses **Ollama** (local) for embeddings and LLM calls, with **Google Gemini** (cloud) as an optional primary LLM that falls back to Ollama if unavailable.
   - `file_service` — Parses uploaded resumes (PDF via PyPDF2, DOCX via docx2txt, plain TXT).
   - `interview_service` — Manages in-memory interview sessions (up to 50 concurrent, with auto-cleanup).
5. **No database** is used. The backend keeps interview sessions in memory (lost on restart). The frontend persists candidate data in **localStorage**.

---

## 🏗️ Tech Stack

| Layer | Technology | Purpose |
| ----- | ---------- | ------- |
| **Frontend** | React 18 | UI framework with hooks |
| | Vite 6 | Dev server and bundler (HMR) |
| | Tailwind CSS 4 | Utility-first styling |
| | Shadcn/UI (Radix) | Accessible pre-built components |
| | Framer Motion | Page transitions and animations |
| | React Router 7 | Client-side routing |
| | Recharts | Data visualization (score charts) |
| | react-dropzone | Drag-and-drop file uploads |
| | cmdk | Command palette (`Ctrl + K`) |
| | Lucide React | Icon library |
| | Zod + React Hook Form | Form validation |
| **Backend** | Flask 3.1 | Python web framework |
| | Flask-CORS | Cross-origin request support |
| | Google Generative AI | Gemini LLM (optional) |
| | Ollama (local) | Primary LLM + embeddings |
| | PyPDF2 | PDF text extraction |
| | docx2txt | DOCX text extraction |
| | python-dotenv | Environment variable loading |

---

## 📂 Project Structure

```
HireVexa/
│
├── a2-frontend/                          # ── React + Vite frontend ──
│   ├── public/                           # Static assets (favicon, images)
│   ├── src/
│   │   ├── main.jsx                      # ReactDOM entry point
│   │   ├── App.jsx                       # Router setup + lazy-loaded pages
│   │   ├── HirevexaApp.jsx              # Main recruiter dashboard (core logic)
│   │   │
│   │   ├── pages/                        # Top-level route pages
│   │   │   ├── LandingPage.jsx           #   /              — Marketing page
│   │   │   ├── LiveInterview.jsx         #   /live/:id      — Candidate interview UI
│   │   │   ├── About.jsx                 #   /about
│   │   │   ├── Privacy.jsx               #   /privacy
│   │   │   ├── Terms.jsx                 #   /terms
│   │   │   ├── Security.jsx              #   /security
│   │   │   └── NotFound.jsx              #   /*             — 404 fallback
│   │   │
│   │   ├── components/
│   │   │   ├── features/                 # Feature-specific components
│   │   │   │   ├── UploadDialog.jsx      #   Resume upload (drag & drop)
│   │   │   │   ├── CandidateTable.jsx    #   Sortable candidate list
│   │   │   │   ├── CandidatePanel.jsx    #   Candidate detail side-panel
│   │   │   │   ├── ProfileDrawer.jsx     #   Full candidate profile drawer
│   │   │   │   ├── ChatPanel.jsx         #   AI chat panel (recruiter ↔ AI)
│   │   │   │   ├── ChatContainer.jsx     #   Chat message container
│   │   │   │   ├── ChatMessage.jsx       #   Individual chat message bubble
│   │   │   │   ├── InterviewSession.jsx  #   Recruiter-side interview controls
│   │   │   │   ├── LiveChat.jsx          #   Interview live chat sidebar
│   │   │   │   ├── CommandPalette.jsx    #   Ctrl+K quick actions
│   │   │   │   ├── JobSelector.jsx       #   Job description input
│   │   │   │   └── ToastContainer.jsx    #   Notification toasts
│   │   │   ├── layout/                   # Structural layout
│   │   │   │   ├── Header.jsx            #   Top navigation bar
│   │   │   │   └── Sidebar.jsx           #   Left sidebar navigation
│   │   │   └── ui/                       # Shadcn/UI primitives (buttons, dialogs, etc.)
│   │   │
│   │   ├── hooks/                        # Custom React hooks
│   │   │   ├── useCandidates.js          #   Candidate CRUD + localStorage sync
│   │   │   ├── useChat.js                #   AI chat state management
│   │   │   ├── useCommandPalette.js      #   Command palette logic
│   │   │   ├── useSpeechToText.js        #   Browser speech recognition
│   │   │   ├── useTheme.js               #   Dark/light theme toggle
│   │   │   ├── useToast.js               #   Toast notification management
│   │   │   └── use-mobile.js             #   Responsive breakpoint detection
│   │   │
│   │   ├── services/                     # Backend communication layer
│   │   │   └── api.js                    #   All API calls + retry logic
│   │   │
│   │   ├── config/                       # App configuration
│   │   │   ├── api.js                    #   API_BASE_URL + endpoint map
│   │   │   └── constants.js              #   Storage keys, skill keywords, animations
│   │   │
│   │   ├── utils/                        # Shared utility functions
│   │   └── lib/                          # Shadcn/UI utility (cn helper)
│   │
│   ├── .env.example                      # Frontend env template
│   ├── package.json                      # Dependencies & scripts
│   ├── vite.config.js                    # Vite + React + Tailwind plugin config
│   ├── eslint.config.js                  # Linting rules
│   └── components.json                   # Shadcn/UI component config
│
├── a2-backend/                           # ── Flask + Python backend ──
│   ├── app.py                            # Flask app factory + health routes
│   ├── config.py                         # Env-based configuration (Config class)
│   │
│   ├── routes/                           # REST API route blueprints
│   │   ├── __init__.py                   #   Exports resume_bp, chat_bp
│   │   ├── resume_routes.py              #   /analyze-resume, /parse-resume
│   │   ├── chat_routes.py                #   /chat
│   │   └── interview_routes.py           #   /start-interview, /session/:id/*
│   │
│   ├── services/                         # Business logic layer
│   │   ├── __init__.py                   #   Exports singleton instances
│   │   ├── ai_service.py                 #   Hybrid AI engine (Ollama + Gemini)
│   │   ├── file_service.py               #   Resume file parsing (PDF, DOCX, TXT)
│   │   └── interview_service.py          #   In-memory interview session manager
│   │
│   ├── requirements.txt                  # Python dependencies
│   └── .env.example                      # Backend env template
│
├── .gitignore
└── README.md                             # ← You are here
```

---

## 🚀 Getting Started

### Prerequisites

| Tool | Minimum Version | Download |
| ---- | --------------- | -------- |
| **Git** | any | https://git-scm.com/downloads |
| **Python** | 3.9+ | https://www.python.org/downloads/ |
| **Node.js** | 18+ | https://nodejs.org/ (LTS recommended) |
| **npm** | 9+ (bundled with Node.js) | — |
| **Ollama** *(recommended)* | any | https://ollama.com |

> **Verify installations:**
> ```bash
> git --version && python --version && node --version && npm --version
> ```

---

### Step 1 — Clone the Repository

```bash
git clone https://github.com/isuryaprakashh/HireVexa.git
cd HireVexa
```

---

### Step 2 — (Recommended) Set up Ollama

Ollama is the **primary AI engine** used for embeddings and LLM calls. Gemini is optional.

```bash
# Install Ollama from https://ollama.com, then:
ollama pull llama3.2          # Download the default model (~2 GB)
ollama serve                   # Starts the Ollama server on http://localhost:11434
```

> **Note:** If you skip Ollama, you can still use the app with a Google Gemini API key, but **semantic matching** (embedding-based scores) will be unavailable — the semantic score will default to 0 and only the LLM score will be used.  
> If neither Ollama nor Gemini is configured, AI features (resume analysis, chat, interviews) will not work.

---

### Step 3 — Backend Setup

```bash
cd a2-backend

# Create and activate a Python virtual environment
python -m venv venv

# Activate:
#   macOS / Linux:      source venv/bin/activate
#   Windows CMD:        venv\Scripts\activate
#   Windows PowerShell: .\venv\Scripts\Activate.ps1
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Create your environment file
cp .env.example .env    # (Windows CMD: copy .env.example .env)
```

Edit `a2-backend/.env` and configure at minimum:

```env
GOOGLE_API_KEY=your_key_here   # Optional — get from https://makersuite.google.com/
FLASK_DEBUG=False              # Set True only for local development
FLASK_HOST=127.0.0.1           # Use 0.0.0.0 only to expose on your network
FLASK_PORT=5001
OLLAMA_MODEL=llama3.2          # Must match a model you pulled with `ollama pull`
```

Start the server:

```bash
python app.py
```

Expected output:

```
Starting Hirevexa Backend on 127.0.0.1:5001
```

Verify: open **http://localhost:5001** — you should see a JSON health check response.

---

### Step 4 — Frontend Setup

Open a **new terminal** (keep the backend running).

```bash
cd a2-frontend

# Install Node.js dependencies
npm install

# (Optional) Create env file if backend is NOT on port 5001
cp .env.example .env
```

Start the dev server:

```bash
npm run dev
```

Expected output:

```
  VITE v6.x.x  ready in XXXms
  ➜  Local:   http://localhost:5173/
```

---

### Step 5 — Open the App 🎉

1. Ensure three processes are running:
   - **Ollama** on port `11434` (or Gemini API key configured)
   - **Backend** on port `5001`
   - **Frontend** on port `5173`
2. Open **http://localhost:5173** in your browser.
3. Click **Get Started** on the landing page to enter the recruiter dashboard.

---

## 🔑 Environment Variables

### Backend (`a2-backend/.env`)

| Variable | Required | Default | Description |
| -------- | -------- | ------- | ----------- |
| `GOOGLE_API_KEY` | No | *(none)* | Google Gemini API key. Get one at https://makersuite.google.com/. If omitted, only Ollama is used. |
| `FLASK_DEBUG` | No | `False` | Enable Flask debug mode. Local development only: it is ignored unless `FLASK_HOST` is a loopback address. |
| `FLASK_HOST` | No | `127.0.0.1` | Host the server binds to. Set `0.0.0.0` to expose it on your network. |
| `FLASK_PORT` | No | `5001` | Port the server listens on. |
| `FRONTEND_BASE_URL` | No | `http://localhost:5173` | Frontend URL, used in interview email links and as the allowed CORS origin. |
| `CORS_ORIGINS` | No | frontend URL | Comma-separated browser origins allowed to call the API. |
| `OLLAMA_MODEL` | No | `llama3.2` | Ollama model name for LLM calls and embeddings. Must be pre-pulled. |
| `AI_MODEL` | No | `gemini-1.5-flash` | Gemini model version to use when Gemini is enabled. |

### Frontend (`a2-frontend/.env`)

| Variable | Required | Default | Description |
| -------- | -------- | ------- | ----------- |
| `VITE_API_URL` | No | `http://localhost:5001` | Backend API base URL. Change only if your backend runs on a different host/port. |

---

## 🖥️ Frontend Architecture

### Routing (React Router)

All routes are **lazy-loaded** for faster initial page load:

| Path | Component | Description |
| ---- | --------- | ----------- |
| `/` | `LandingPage` | Marketing / hero page |
| `/dashboard` | `HirevexaApp` | Main recruiter dashboard (upload, candidates, chat, interview) |
| `/live/:sessionId` | `LiveInterview` | Candidate-facing interview page (shareable link) |
| `/about` | `About` | About page |
| `/privacy` | `Privacy` | Privacy policy |
| `/terms` | `Terms` | Terms of service |
| `/security` | `Security` | Security information |
| `*` | `NotFound` | 404 fallback |

### Key Components

| Component | Location | Purpose |
| --------- | -------- | ------- |
| `HirevexaApp` | `src/HirevexaApp.jsx` | Core dashboard — orchestrates candidates, upload, chat, and interview panels |
| `UploadDialog` | `components/features/` | Drag-and-drop resume upload with real-time progress bar |
| `CandidateTable` | `components/features/` | Sortable table of analyzed candidates with score badges |
| `ChatPanel` | `components/features/` | AI-powered chat sidebar — ask questions about any candidate's resume |
| `InterviewSession` | `components/features/` | Recruiter-side interview controller with question/answer history |
| `LiveChat` | `components/features/` | In-interview messaging between recruiter and candidate |
| `CommandPalette` | `components/features/` | `Ctrl + K` quick-action modal (search candidates, toggle theme, etc.) |
| `ProfileDrawer` | `components/features/` | Full candidate profile with scores, skills, and resume preview |
| `Header` / `Sidebar` | `components/layout/` | App shell — navigation, theme toggle, AI mode switch |

### Custom Hooks

| Hook | Purpose |
| ---- | ------- |
| `useCandidates` | Manages the candidate list — add, remove, update, sort. Syncs to `localStorage`. |
| `useChat` | Manages AI chat state — message history, sending, loading indicators. |
| `useCommandPalette` | Keyboard shortcut registration and command execution. |
| `useSpeechToText` | Browser Web Speech API integration for voice input. |
| `useTheme` | Toggles dark/light mode. Persists preference to `localStorage`. |
| `useToast` | Manages toast notification queue. |
| `use-mobile` | Detects mobile viewport for responsive layout. |

### Service Layer

All backend communication flows through `src/services/api.js`, which provides:

- **`analyzeResume(file)`** — Upload and analyze a single resume.
- **`analyzeResumeWithProgress(file, onProgress, jobDescription)`** — Upload with XHR progress tracking.
- **`chatWithAI(message, resumeText)`** — Send a chat message with candidate context.
- **`checkHealth()`** — Verify backend is reachable.
- **`startInterview(resumeText, candidateName)`** — Create a new interview session.
- **`getSession(sessionId)`** — Fetch current session state.
- **`submitInterviewAnswer(sessionId, answer)`** — Submit an answer, receive evaluation + next question.
- **`sendChatMessage(sessionId, sender, text)`** — Send a live chat message during an interview.

Every function uses **`fetchWithRetry`** — a wrapper with exponential backoff (up to 3 retries) for resilience against transient network failures.

---

## ⚙️ Backend Architecture

### Application Factory

`app.py` uses a `create_app()` factory that:
1. Sets the max upload size to **16 MB**.
2. Enables **CORS** for the origins in `CORS_ORIGINS` (the frontend URL by default).
3. Registers three **Flask Blueprints**: `resume_bp`, `chat_bp`, `interview_bp`.
4. Exposes `/` (health check) and `/health` (detailed AI status).

### Route Blueprints

| Blueprint | File | Endpoints |
| --------- | ---- | --------- |
| `resume_bp` | `routes/resume_routes.py` | `/analyze-resume`, `/parse-resume` |
| `chat_bp` | `routes/chat_routes.py` | `/chat` |
| `interview_bp` | `routes/interview_routes.py` | `/start-interview`, `/session/<id>`, `/session/<id>/answer`, `/session/<id>/chat`, `/session/<id>/end` |

### Service Modules

#### `ai_service.py` — Hybrid AI Engine

This is the core of HireVexa's intelligence. It operates in a **dual-mode architecture**:

```
            ┌───────────────────┐
            │    call_llm()     │   Unified interface for all LLM calls
            └────────┬──────────┘
                     │
          ┌──────────▼──────────┐
          │  Gemini available?  │
          └──────┬─────────┬────┘
              Yes│         │No
          ┌──────▼───┐  ┌──▼──────────┐
          │  Gemini   │ │   Ollama    │
          │  (cloud)  │ │   (local)   │
          └──────┬────┘ └─────────────┘
                 │ fails?
          ┌──────▼────────────┐
          │  Fallback: Ollama │
          └───────────────────┘
```

- **Embeddings** are **always** generated locally via Ollama (`/api/embeddings`). If Ollama is unavailable, semantic scores default to 0.
- **LLM reasoning** (resume analysis, interview questions, answer evaluation, chat) prefers Gemini when configured; if Gemini is unavailable or fails, falls back to Ollama (`/api/generate`).
- **`semantic_match()`** computes cosine similarity between resume and job-description embeddings.
- **`analyze_resume()`** combines a semantic score (60% weight) with an LLM score (40% weight) for a blended final score.
- **`evaluate_answer()`** returns a 1–10 rating with constructive feedback in JSON.

#### `file_service.py` — Resume Parser

Extracts text from uploaded files:

| Format | Library | Method |
| ------ | ------- | ------ |
| `.pdf` | PyPDF2 | Page-by-page text extraction |
| `.docx` / `.doc` | docx2txt | Temp-file extraction |
| `.txt` | Built-in | Multi-encoding decode (UTF-8, Latin-1, CP-1252) |

Also provides `parse_resume_info()` which uses regex to extract structured fields (name, email, phone, summary) from raw text.

#### `interview_service.py` — Session Manager

Manages interview sessions **in memory** (no database):

- **`create_session()`** — Generates a UUID, asks the AI for the first question, stores the session.
- **`submit_answer()`** — Evaluates the answer, appends to history, generates the next question. Auto-completes after **10 questions**.
- **`send_chat_message()`** — Appends a timestamped chat message (recruiter or candidate) to the session.
- **`end_session()`** — Marks the session as completed.
- **Cleanup** — When sessions exceed 50, the oldest 10 are removed automatically.

---

## 🔌 API Reference

### `GET /`

Health check.

**Response:**
```json
{
  "status": "healthy",
  "service": "Hirevexa Backend",
  "version": "2.0.0",
  "architecture": "Hybrid Semantic AI (Ollama-first)"
}
```

### `GET /health`

Detailed system status.

**Response:**
```json
{
  "status": "healthy",
  "ollama_model": "llama3.2",
  "gemini_enabled": true,
  "mode": "Hybrid (Ollama primary, Gemini optional)"
}
```

### `POST /analyze-resume`

Upload and AI-analyze a resume.

**Request:** `multipart/form-data`
| Field | Type | Required | Description |
| ----- | ---- | -------- | ----------- |
| `resume` | file | Yes | Resume file (.pdf, .docx, .txt) |
| `job_description` | text | No | Job description for semantic matching |

**Response:**
```json
{
  "resume_text": "Full extracted text...",
  "parsed": { "name": "Jane Doe", "email": "jane@example.com", "phone": "555-0100", "summary": "..." },
  "score": 78,
  "semantic_score": 75,
  "llm_score": 82,
  "notes": "Strong technical background with relevant experience...",
  "skills": ["Python", "React", "AWS"]
}
```

### `POST /parse-resume`

Extract text without AI analysis (faster, no API cost).

**Request:** `multipart/form-data` — same as `/analyze-resume` (only `resume` field).

**Response:**
```json
{
  "resume_text": "Full extracted text...",
  "parsed": { "name": "...", "email": "...", "phone": "...", "summary": "..." }
}
```

### `POST /chat`

RAG-style chat — ask questions about a candidate using their resume as context.

**Request:** `application/json`
```json
{
  "message": "What are this candidate's main strengths?",
  "resume_text": "Full resume text..."
}
```

**Response:**
```json
{
  "reply": "Based on the resume, the candidate's main strengths include..."
}
```

### `POST /start-interview`

Create a new AI interview session.

**Request:** `application/json`
```json
{
  "resume_text": "Full resume text...",
  "candidate_name": "Jane Doe"
}
```

**Response:**
```json
{
  "session_id": "a1b2c3d4-e5f6-...",
  "question": "Tell me about your experience with distributed systems..."
}
```

### `GET /session/:id`

Get the current state of an interview session.

**Response:**
```json
{
  "session_id": "a1b2c3d4-...",
  "candidate_name": "Jane Doe",
  "history": [
    {
      "question": "Tell me about...",
      "answer": "I have worked on...",
      "evaluation": { "rating": 8, "feedback": "Great depth of knowledge..." }
    }
  ],
  "chat_messages": [
    { "sender": "recruiter", "text": "Good luck!", "timestamp": 1700000000.0 }
  ],
  "current_question": "What is your approach to...",
  "status": "active"
}
```

### `POST /session/:id/answer`

Submit a candidate's answer. Returns the AI evaluation and the next question.

**Request:** `application/json`
```json
{
  "answer": "I would approach this problem by..."
}
```

**Response:**
```json
{
  "question": "Next interview question...",
  "evaluation": { "rating": 7, "feedback": "Good problem-solving approach..." },
  "history": [ ... ]
}
```

### `POST /session/:id/chat`

Send a live chat message during an interview.

**Request:** `application/json`
```json
{
  "sender": "recruiter",
  "text": "Take your time with this question."
}
```

**Response:**
```json
{ "status": "sent" }
```

### `POST /session/:id/end`

End an interview session.

**Response:**
```json
{ "status": "completed" }
```

---

## 💾 Data Models

### Interview Session (Backend — in-memory)

Stored in `InterviewManager.sessions` dict, keyed by UUID. **Lost on server restart.**

```python
{
    "id": "uuid-string",
    "candidate_name": "Jane Doe",
    "resume_text": "Full resume text...",
    "history": [
        {
            "question": "string",
            "answer": "string",
            "evaluation": {
                "rating": 1-10,       # AI-assigned score
                "feedback": "string"   # Constructive feedback
            }
        }
    ],
    "chat_messages": [
        {
            "sender": "recruiter | candidate",
            "text": "string",
            "timestamp": 1700000000.0  # Unix timestamp
        }
    ],
    "current_question": "string",
    "status": "active | completed"
}
```

### Candidate (Frontend — localStorage)

Stored under the key `hirevexa_candidates_v1`. Persists across browser sessions.

```javascript
{
    "id": "uuid-string",
    "name": "Jane Doe",
    "email": "jane@example.com",
    "summary": "Extracted summary text...",
    "score": 78,               // Blended final score (0–100)
    "semantic_score": 75,      // Cosine similarity score
    "llm_score": 82,           // LLM evaluation score
    "skills": ["Python", "React", "AWS"],
    "notes": "AI-generated analysis notes...",
    "resume_text": "Full resume text...",
    "createdAt": "2025-01-15T10:30:00.000Z",
    "interviewStatus": "pending | in-progress | completed"
}
```

> **Important:** There is no user authentication or database. Interview sessions exist only in server memory, and candidate records exist only in the browser's localStorage. This makes the app simple to run but means data is not shared across devices or server restarts.

---

## ❓ Troubleshooting

| Problem | Solution |
| ------- | -------- |
| `python` command not found | Try `python3` instead, or ensure Python is in your system PATH |
| `npm install` fails | Delete `node_modules` and `package-lock.json`, then run `npm install` again |
| Backend starts but AI features don't work | Ensure Ollama is running (`ollama serve`) **or** `GOOGLE_API_KEY` is set in `a2-backend/.env` |
| "Embedding request failed" in backend logs | Ollama is not running or the model is not pulled. Run `ollama pull llama3.2 && ollama serve` |
| Frontend shows network errors | Make sure the backend is running on port 5001 before opening the frontend |
| CORS errors in browser console | Backend must be running; the frontend's origin must be listed in `CORS_ORIGINS` (defaults to `FRONTEND_BASE_URL`) |
| Port 5001 already in use | Change `FLASK_PORT` in `a2-backend/.env` **and** update `VITE_API_URL` in `a2-frontend/.env` to match |
| Interview session lost after restart | Sessions are stored in memory only. Restarting the backend clears all sessions. |
| Candidate data gone after clearing browser | Candidate records are stored in browser `localStorage`. Clearing site data removes them. |

---
