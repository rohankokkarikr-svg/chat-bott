# Nexa AI – Testing Report & Project Limitations

## 1. Automated Verification Summary

### Backend (`nexa-ai/backend`)
- **Syntax Validation:** `node --check` across all `.js` files in `src/` and `tests/` passed cleanly.
- **Automated Test Suite (`npm test` -> `node --test`):**
  - Executed using deterministic in-memory mocks for Supabase DB/Storage, Pinecone Vector DB, Gemini API, and Tavily Search (with real Express routing, Multer uploads, `pdfjs-dist` PDF parsing, validation, SSR/SSE serialization, security middleware, and rate limiting).
  - **Result:** All unit & integration test files verified cleanly after Pinecone vector database integration:
    - [chat.test.js](../backend/tests/chat.test.js) (`6` tests): Authentication `401`, validation `400`, SSE streaming, abort handling, error events.
    - [conversations.test.js](../backend/tests/conversations.test.js) (`3` tests): Persistence lifecycle, search, rename, favorite, regenerate, delete, cross-user isolation.
    - [documents.test.js](../backend/tests/documents.test.js) (`4` tests): Real PDF extraction, signature validation, chunking, Pinecone vector RAG Q&A, cross-user isolation, delete.
    - [pinecone.test.js](../backend/tests/pinecone.test.js) (`5` tests): Missing config `503`, host resolution & caching, batched upserts, dimension mismatch detection, filter/prefix delete fallback, DB rollback & summary fetch fallback.
    - [memory.test.js](../backend/tests/memory.test.js) (`5` tests): Secret filtering, `400 MEMORY_APPROVAL_REQUIRED`, CRUD isolation, chat proposal/injection, disabled setting, PDF chat attachment, semantic Pinecone memory retrieval/sync/pause/delete, and Knowledge Snippets Pinecone RAG + automatic Chat citations.
    - [personalizationAndTools.test.js](../backend/tests/personalizationAndTools.test.js) (`3` tests): Settings sync, folders CRUD & conflicts, all 8 tools execution & usage logs.
    - [search.test.js](../backend/tests/search.test.js) (`5` tests): URL/tag sanitization, Tavily 429/timeout handling, grounded SSE + citations.
    - [vision.test.js](../backend/tests/vision.test.js) (`3` tests): Image magic bytes, SVG XSS rejection, vision check, multipart upload streaming.
    - [admin.test.js](../backend/tests/admin.test.js) (`3` tests): `401`/`403` RBAC ignoring spoofed claims, 8 metrics & redaction, connectivity probe.
    - [security.test.js](../backend/tests/security.test.js) (`5` tests): Security headers, HTTP `429` rate limit + token isolation + `/api/health` bypass, CORS allowed/disallowed origin checks, Multer size error, prompt-injection tag stripping (including `<untrusted_knowledge_snippets>`).

### Frontend (`nexa-ai/frontend`)
- **Automated Unit Tests (`npm test` -> `node --test`):** **5 passed, 0 failed** (`voiceUtils.test.js` + `pdfReportExport.test.js`).
- **Linter (`npm run lint` -> `oxlint`):** **0 warnings, 0 errors** across 53 files.
- **Production Bundle (`npm run build` -> `vite build`):** Route-split via `React.lazy` and manual vendor chunking (`vendor-react`, `vendor-supabase`, `vendor-markdown`); builds cleanly with zero chunk-size warnings.
- **Static Security Scan:** Confirmed zero references to `SERVICE_ROLE`, `GEMINI_API_KEY`, `TAVILY_API_KEY`, `PINECONE_API_KEY`, `dangerouslySetInnerHTML`, `eval(`, or `new Function` in both `src/` and compiled `dist/`.

---

## 2. Project Limitations & Pending External Verification

1. **External Services Tested with Mocks Locally:** Local `.env` files are unpopulated (`backend/.env` and `frontend/.env` remain user-configured), so end-to-end live integration against real Supabase PostgreSQL/Storage/RLS, Google Gemini API, Tavily API, and interactive browser responsive views must be run after credentials and SQL setup scripts are applied.
2. **In-Memory HTTP Rate Limiter:** Backend [rateLimiter.js](../backend/src/middleware/rateLimiter.js) stores rate counters per Node process memory; multi-instance horizontal scaling should swap in a shared Redis store.
3. **Cold Starts & Free-Tier Limits:** Deploying on free hosting (Vercel Hobby, Render Free Web Service, Supabase Free, Gemini Free, Tavily Researcher) is subject to hard monthly/minute quotas, Render 15-minute idle spin-down (~1 minute cold wake), and Supabase 7-day inactivity pausing.
4. **No Single-Click Bulk Account Wipe:** Users can delete individual chats, folders, documents (removing private Storage files), and memories, and SQL cascades clear DB rows on user deletion, **but** purging orphaned Storage files on account deletion requires an administrative Storage cleanup workflow or dedicated account-deletion endpoint.
5. **Browser Web Speech API Dependency:** Voice input and TTS read-aloud rely on browser support (`SpeechRecognition` / `speechSynthesis`), which varies across Safari/Firefox/Chrome/mobile browsers.
6. **Client-Side PDF Report Text Encoding:** The built-in zero-dependency [pdfReportExport.js](../frontend/src/utils/pdfReportExport.js) uses standard PDF `Helvetica` Type1 Latin-1 encoding (substituting non-Latin-1 glyphs cleanly with `?`; browser Print → Save as PDF supports full Unicode scripts).
