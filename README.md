# Nexa AI

**Nexa AI** is a full-stack AI chatbot web application built with **React, Vite, Tailwind CSS, Node.js, Express, Supabase (PostgreSQL, Auth, Storage), Pinecone (Vector Database), Google Gemini (`@google/genai`), and Tavily Search**.

---

## Key Features

- **Authentication & Route Security:** Email/password signup, login, email verification, forgot/reset password via Supabase Auth (`ProtectedRoute`, `GuestOnlyRoute`, backend Bearer JWT verification).
- **Streaming Chat & Workspace History:** Token-by-token SSE AI streaming, stop generation, copy Markdown/code, regenerate responses, auto-generated conversation titles, search, folders, favorites, rename, and delete.
- **Web Research Mode:** Server-side Tavily web search grounding with sanitized source citations, strict `<untrusted_web_results>` prompt-injection isolation, and clear distinction between web-verified claims and general AI knowledge.
- **PDF Analyzer & Short-Term Document RAG:** PDF upload validation (extension, MIME, size, `%PDF-` signature), private Supabase Storage (`user-documents`), per-page text extraction (`pdfjs-dist`), `gemini-embedding-001` (`768` dimensions) + **Pinecone** serverless vector similarity search (`cosine`, isolated per-user namespaces & metadata filters), executive summaries, Q&A with page citations, plus attachable PDF context in normal chat.
- **Image Understanding (Vision):** Multi-image upload (up to 4 images, max 8 MB each), magic-byte validation (PNG, JPEG, WebP, GIF; SVG blocked), vision capability verification, and streaming visual analysis.
- **Voice Mode:** Browser Web Speech API speech-to-text microphone input with interim transcripts and read-aloud (`speechSynthesis`) controls matched to preferred language.
- **User-Approved AI Memory:** Detects non-sensitive preference/goal/style/learning candidates and saves to `memories` **only after explicit user approval** (`approvedByUser: true`). Blocks passwords, API tokens, payment details, and PII; includes a Memory Center (`/memory`) to view, add, edit, pause/resume, delete, or disable memory globally.
- **Personalization & 8 Productivity Tools:** Persisted dark/light theme, 6 AI personalities, response length, preferred language, custom instructions, dynamic welcome screen, conversation folders, and 8 AI productivity tools (Email Writer, Text Summarizer, Translator, Quiz Generator, Study Planner, Code Explainer, Mathematical Problem Solver, and PDF Report Generator with client-side multi-page PDF 1.4 export).
- **Protected Admin Dashboard (`/admin`):** Server-verified `profiles.role === 'admin'` middleware (`requireAdmin`), 8 aggregated telemetry sections (users, conversations, 24h DAU, API usage, redacted error logs, AI provider status, PDF storage usage, rate-limit events) exposing zero secrets or private user content.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| **Frontend** | React 19, Vite 8, Tailwind CSS v4, React Router 7, Zustand, Lucide React, `react-markdown`, `remark-gfm` |
| **Backend** | Node.js, Express 5, Multer 2, `@google/genai`, `@supabase/supabase-js`, `pdfjs-dist`, `cors`, `dotenv` |
| **Database & Storage** | Supabase PostgreSQL, Row Level Security (`auth.uid()`), private Supabase Storage (`user-documents`) |
| **Vector Database** | Pinecone (`768`-dim cosine index, per-user namespace + `user_id`/`document_id` metadata filters) |
| **AI & Search Providers** | Google AI Studio (`GEMINI_API_KEY`) & Tavily Search API (`TAVILY_API_KEY`) |

---

## Repository Structure

```text
nexa-ai/
├── backend/              # Express API, middleware, AI/PDF/Search/Memory/Tools/Admin services & Node tests
├── frontend/             # React + Vite SPA, Zustand stores, pages, Vercel config & Node unit tests
├── database/             # Supabase SQL scripts (001 through 007 + README)
└── docs/                 # Full project, architecture, API, setup, deployment, and QA documentation
```

---

## Quick Start (Local Installation)

1. **Install dependencies:**
   ```bash
   cd nexa-ai/backend && npm install
   cd ../frontend && npm install
   ```
2. **Configure environment files** (see [docs/SETUP_GUIDE.md](docs/SETUP_GUIDE.md)):
   ```bash
   cp nexa-ai/backend/.env.example nexa-ai/backend/.env
   cp nexa-ai/frontend/.env.example nexa-ai/frontend/.env
   ```
3. **Apply Supabase SQL setup** (`nexa-ai/database/001_extensions.sql` through `007_verify_schema.sql`).
4. **Run servers locally:**
   - Backend (`http://localhost:5000`): `cd nexa-ai/backend && npm run dev`
   - Frontend (`http://localhost:5173`): `cd nexa-ai/frontend && npm run dev`
5. **Run verification checks:**
   - Backend tests: `cd nexa-ai/backend && npm test`
   - Frontend tests, lint, and build: `cd nexa-ai/frontend && npm test && npm run lint && npm run build`

---

## Documentation Index

| Document | Coverage |
| --- | --- |
| [README](README.md) | Project overview, quick start, and navigation index |
| [docs/PRD.md](docs/PRD.md) | Product requirements, user personas, functional scope, and non-goals |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | System topology, security trust boundaries, data flows, and module design |
| [docs/API.md](docs/API.md) | Complete REST + SSE API specification, auth headers, rate limits, and error codes |
| [docs/DATABASE.md](docs/DATABASE.md) | PostgreSQL schema, Pinecone vector setup, RLS policies, Storage rules, and admin assignment |
| [docs/AI_PROVIDER.md](docs/AI_PROVIDER.md) | Google AI Studio / `@google/genai` integration & model verification guide |
| [docs/SETUP_GUIDE.md](docs/SETUP_GUIDE.md) | Environment variables, local installation instructions, and initial setup checklist |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Vercel + Render/Railway + Supabase deployment plan, current free-tier limits, and launch checks |
| [docs/TESTING_REPORT.md](docs/TESTING_REPORT.md) | Automated QA test results, security audit findings, fixed issues, and project limitations |
