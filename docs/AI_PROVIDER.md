# Nexa AI – Gemini AI Provider Configuration (Step 5)

## 1. Verified Provider Details (Google AI Studio)

| Setting | Verified Value |
| --- | --- |
| **Provider / Platform** | Google AI Studio (`https://aistudio.google.com/`) |
| **Official JavaScript SDK** | `@google/genai` (installed in `nexa-ai/backend`) |
| **Native Gemini API Base URL** | `https://generativelanguage.googleapis.com/v1beta/` |
| **OpenAI-Compatible Base URL** | `https://generativelanguage.googleapis.com/v1beta/openai/` |
| **API Format Used** | Official Google Gemini API format via `@google/genai` |
| **Authentication** | Server-side `GEMINI_API_KEY` (passed as `x-goog-api-key` by the SDK) |

### Available Model Families & Discovery
Documented Google Gemini API model identifiers on `ai.google.dev` include:
* **General / Reasoning:** `gemini-4-carbon`, `gemini-4-neon`, `gemini-helium`, `gemini-3.5-flash-lite` *(plus model releases accessible to your specific project key)*
* **Dynamic Verification:** Because free-tier/project eligibility can vary per account, use `GET /api/ai/models` or `npm run test:ai` to list the exact model IDs active on your API key before setting `AI_MODEL`.

### Usage Limits & Privacy Notes
* Rate limits are enforced per Google AI Studio project across **RPM** (Requests Per Minute), **TPM** (Tokens Per Minute), and **RPD** (Requests Per Day). Exceeding limits returns HTTP `429`.
* The Free Tier does not require a credit card for supported Flash / introductory models, though Google may use free-tier prompts/responses to improve its products unless the project is linked to a paid Google Cloud billing account.

---

## 2. Backend Configuration (`nexa-ai/backend/.env`)

1. Copy `nexa-ai/backend/.env.example` to `nexa-ai/backend/.env`.
2. Add your server-side credentials (never place `GEMINI_API_KEY` in `frontend/`):
   ```env
   AI_PROVIDER=google-ai-studio
   GEMINI_API_KEY=your_google_ai_studio_key_here
   AI_MODEL=
   AI_TIMEOUT_MS=30000
   ```
3. Discover available model IDs for your key:
   ```powershell
   cd nexa-ai/backend
   npm run test:ai
   ```
4. Pick a verified `generateContent` model ID from the output, set `AI_MODEL=<chosen-model-id>` in `backend/.env`, and run `npm run test:ai` again to verify live text generation!

---

## 3. Modular Architecture

* `src/config/env.js` — Loads and validates `AI_PROVIDER`, `GEMINI_API_KEY`, `AI_MODEL`, and bounded `AI_TIMEOUT_MS`.
* `src/services/ai/aiErrors.js` — Normalizes timeouts, auth errors, invalid model errors, and rate limits into safe `AiServiceError` responses.
* `src/services/ai/providers/geminiProvider.js` — Isolated Google AI Studio adapter using `@google/genai`.
* `src/services/ai/aiService.js` — Provider-agnostic facade (`PROVIDER_REGISTRY`) and input validation so additional providers can be added later without changing routes.
* `src/routes/aiRoutes.js` & `src/controllers/aiController.js` — Exposes `GET /api/ai/status`, `GET /api/ai/models`, and `POST /api/ai/test`.
