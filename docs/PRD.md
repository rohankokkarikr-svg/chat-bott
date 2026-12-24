# Nexa AI – Product Requirements Document (PRD)

## 1. Product Vision
**Nexa AI** is a responsive, security-first AI workspace uniting conversational streaming, grounded live web research, PDF retrieval-augmented generation (RAG), multimodal image analysis, browser voice interaction, transparent user-approved long-term memory, personalized productivity tools, and administrative telemetry.

---

## 2. Target Users
- **Everyday Learners & Knowledge Workers:** Need organized chats, document Q&A, study quizzes, study planners, summaries, and translations.
- **Software Developers & Engineers:** Need syntax-highlighted code explanations, math reasoning, architecture notes, and technical document analysis.
- **Workspace Administrators:** Need non-intrusive system health, API usage, rate-limit visibility, storage totals, and redacted error tracking.

---

## 3. Core Functional Scope

| Domain | Implemented Capabilities |
| --- | --- |
| **Authentication** | Signup, login, logout, email verification resend, password reset, JWT protection, per-user state cleanup on sign-out |
| **Core Chat** | Real-time SSE token streaming, abort/stop generation, Markdown + GFM + fenced code copy, regenerate assistant replies |
| **History & Organization** | Persistent Supabase conversations & messages, title search, rename, favorite bookmarks, custom colored folders, folder filtering |
| **Web Research** | Opt-in search toggle calling server-side Tavily Search API with clickable citations and untrusted snippet isolation |
| **PDF Analyzer & Chat RAG** | Private PDF upload (`.pdf`, max 20 MB), page-numbered chunking, `768`-dim Gemini embeddings in Pinecone, document summary + key topics, RAG Q&A with page citations, and attachable PDF context in Chat |
| **Image Vision** | Up to 4 images per prompt (PNG/JPEG/WebP/GIF, max 8 MB), magic-byte inspection, model capability verification, vision streaming |
| **Voice Mode** | Client-side Web Speech API speech-to-text microphone dictation (interim + final transcript) and language-aware read-aloud TTS controls |
| **User-Approved Memory** | Candidate detection + pre-save prompt banner (**Edit** / **Don't Save** / **Approve & Save**), strict password/token/PII rejection, `/memory` center (view, add, edit, pause/resume, delete, global enable/disable) |
| **Personalization** | Dark/light theme sync, 6 AI personalities (`General Assistant`, `Coding Expert`, `Study Tutor`, `Professional Writer`, `Research Assistant`, `Creative Assistant`), response length (`Concise`, `Balanced`, `Detailed`), 7 languages, custom instructions (`<= 1500` chars), dynamic welcome greetings |
| **8 Productivity Tools** | Backend-executed Markdown tools: Email Writer, Text Summarizer, Translator, Quiz Generator, Study Planner, Code Explainer, Mathematical Problem Solver, PDF Report Generator (with multi-page `.pdf` binary export) |
| **Admin Dashboard** | Server-verified `profiles.role === 'admin'` gate displaying total users, conversations, 24h DAU, API usage by feature, redacted error logs, AI provider status + connectivity probe, PDF storage usage, and rate-limit events |

---

## 4. Non-Functional & Security Requirements
- Zero secret keys (`GEMINI_API_KEY`, `TAVILY_API_KEY`, `PINECONE_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) in browser code or bundles.
- Strict Row Level Security (`auth.uid()`) across all 10 tables and private Storage (`user-documents`).
- No silent long-term memory persistence without explicit user approval (`approvedByUser: true`).
- Per-user/token HTTP rate limiting (`429 TOO_MANY_REQUESTS`), baseline security response headers, Markdown XSS sanitization, and prompt-injection delimiter isolation.
- Mobile and desktop responsive layout from `375px` viewports to desktop displays.

---

## 5. Out-of-Scope / Deferred Capabilities
- Horizontal multi-instance Redis rate-limit store (current HTTP limiter uses per-process memory).
- Self-serve single-click account deletion endpoint clearing both `storage.objects` and `auth.users`.
- Native mobile apps (delivered as responsive web app).
