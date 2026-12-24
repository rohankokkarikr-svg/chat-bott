# Nexa AI – System Architecture

## 1. High-Level Topology

```mermaid
flowchart LR
    U["User Browser (React + Vite SPA)"] -->|HTTPS / Bearer JWT| BE["Express 5 API Server (Node.js)"]
    U -->|Supabase Auth JS Client| SA["Supabase Auth"]
    BE -->|Verify JWT & Query RLS Scoped Client| SB["Supabase PostgreSQL + Private Storage"]
    BE -->|Admin Role Only: Service Role Client| SB
    BE -->|Upsert, Query & Delete 768d Vectors| PC["Pinecone Vector Database (Per-User Namespace)"]
    BE -->|Text, Vision & Embeddings (@google/genai)| GEM["Google AI Studio Gemini API"]
    BE -->|Server-Side Search| TAV["Tavily Search API"]
```

---

## 2. Security & Trust Boundaries

1. **Browser Boundary:** Holds only public `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_API_BASE_URL`, and the signed-in user's session JWT. Server secrets never leave the backend.
2. **Authentication & Ownership Boundary:**
   - All workspace routes pass `requireAuth`, which validates the Bearer JWT via `supabaseServerClient.auth.getUser(token)`.
   - Per-user database operations construct a request-scoped Supabase client (`createUserSupabaseClient(accessToken)`) forwarding the user's JWT so PostgreSQL RLS policies (`auth.uid()`) enforce isolation independently of Express logic.
3. **Admin Authorization Boundary:**
   - `requireAdmin` reads `public.profiles.role` server-side (`403 FORBIDDEN` when `role !== 'admin'`).
   - Database RLS (`profiles_insert_own`, `profiles_update_own`) blocks users from altering their own `role`.
   - Admin metrics use `createAdminSupabaseClient()` (`SUPABASE_SERVICE_ROLE_KEY`) on strictly redacted column projections (`errorLogs`, counts, storage bytes—never user emails, message content, or prompts).
4. **External Provider Boundary:**
   - Gemini, Tavily, and Pinecone credentials stay strictly inside `backend/.env` (`env.js`).
   - External search snippets (`<untrusted_web_results>`), PDF chunks (`<untrusted_document_chunks>`), tool inputs (`<untrusted_tool_input>`), memories (`<user_long_term_memory>`), and custom instructions (`<user_custom_instructions>`) strip delimiter-closing tags to resist prompt injection.

---

## 3. Modular Backend Structure (`nexa-ai/backend/src`)

- **`config/env.js`:** Typed environment validation, bounded limits, comma-separated `FRONTEND_URL` origin parsing.
- **`middleware/`:** `requireAuth.js`, `requireAdmin.js`, `rateLimiter.js`, `errorHandler.js`.
- **`services/`:**
  - `ai/` (`aiService.js`, `providers/geminiProvider.js`, `aiErrors.js`): Provider-agnostic AI abstraction.
  - `search/` (`tavilyService.js`, `researchPromptBuilder.js`): Search grounding and URL/snippet sanitization.
  - `pdf/` (`pdfExtractor.js`, `textChunker.js`, `documentPromptBuilder.js`, `documentService.js`): PDF validation, extraction, chunking, embedding, and Pinecone RAG orchestration.
  - `vector/` (`pineconeService.js`): Control/Data Plane Pinecone client with host resolution caching, batched upserts, namespace isolation, and filter/prefix vector deletion.
  - `vision/` (`imageValidator.js`, `visionService.js`): Magic-byte validation and vision model capability verification.
  - `memory/` (`memoryDetector.js`, `memoryService.js`): Non-sensitive candidate detection, secret pattern filter, explicit approval CRUD.
  - `tools/` (`toolDefinitions.js`, `toolService.js`): Validated execution across 8 workspace productivity tools.
  - `conversationService.js`, `folderService.js`, `settingsService.js`, `usageLogService.js`, `adminService.js`.
- **`utils/sseStream.js`:** Pre-stream failure handling (`errorHandler` JSON before SSE headers), SSE event framing (`meta`, `token`, `done`, `error`), and client-disconnect `AbortController` propagation.

---

## 4. Modular Frontend Structure (`nexa-ai/frontend/src`)

- **`lib/supabaseClient.js`:** Browser auth client restricted to public anon/publishable key.
- **`store/`:** Zustand state modules (`useAuthStore`, `useChatStore`, `useDocumentStore`, `useMemoryStore`, `useUiStore`, `useSpeechStore`, `useAdminStore`) reset cleanly when signing out.
- **`services/`:** Thin `fetch`/SSE clients (`sseClient.js`, `chatApi.js`, `conversationApi.js`, `folderApi.js`, `documentApi.js`, `memoryApi.js`, `settingsApi.js`, `toolApi.js`, `adminApi.js`).
- **`pages/` & `components/`:** Route-split workspace pages loaded lazily via `React.lazy` in `App.jsx`.
- **`utils/`:** Client speech capability/cleaning helpers (`voiceUtils.js`) and zero-dependency multi-page PDF 1.4 binary builder (`pdfReportExport.js`).
