# Nexa AI – API Reference

**Base URL (Local):** `http://localhost:5000`
**Authentication Header:** `Authorization: Bearer <supabase_access_token>` (required on all endpoints except `/api/health` and `/api/ai/*` status routes as noted below).

---

## 1. Global Middleware & Rate Limits
- **Security Headers:** `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), geolocation=(), microphone=(self)` (`X-Powered-By` disabled).
- **HTTP Rate Limits:**
  - General API (`/api/*` excluding `/api/health`): `180 requests / 60s` per user/token/IP.
  - AI/Search/Upload/Tools (`/api/chat/*`, `/api/search/*`, `/api/documents/*`, `/api/tools/*`): `40 requests / 60s`.
  - Headers returned: `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`, and `Retry-After` on HTTP `429` (`code: "TOO_MANY_REQUESTS"`).

---

## 2. Endpoints Catalog

### Health & AI Provider Diagnostics
| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Server liveness check (`status`, `service`, `environment`, `timestamp`) |
| `GET` | `/api/ai/status` | Public | Non-secret AI configuration readiness |
| `GET` | `/api/ai/models` | Public | Queries live supported Gemini model list |
| `POST` | `/api/ai/test` | Public | Runs diagnostic text generation (`prompt`, optional `model`) |

### Chat & Grounding (`chatRoutes.js`)
| Method | Path | Auth | Body / Content-Type | Response |
| --- | --- | --- | --- | --- |
| `POST` | `/api/chat` | JWT | `application/json` or `multipart/form-data` (`images[]` up to 4) | Non-streaming JSON (`reply`, `citations`, `conversation`, `userMessage`, `assistantMessage`, `memoryProposal`) |
| `POST` | `/api/chat/stream` | JWT | `message`, optional `conversationId`, `searchMode`, `documentId`, `folderId`, `personality`, `systemInstruction`, or `images[]` | `text/event-stream` SSE events: `meta`, `token`, `done` (includes `memoryProposal`), `error` |

### Conversations & Folders (`conversationRoutes.js`, `folderRoutes.js`)
| Method | Path | Auth | Query / Body | Response |
| --- | --- | --- | --- | --- |
| `GET` | `/api/conversations` | JWT | `?search=&folderId=&favorite=true&limit=` | `{ ok, conversations }` |
| `POST` | `/api/conversations` | JWT | `{ title, personality, folderId }` | `201 { ok, conversation }` |
| `GET` | `/api/conversations/:id` | JWT | — | `{ ok, conversation, messages }` |
| `PATCH` | `/api/conversations/:id` | JWT | `{ title, isFavorite, folderId, personality }` | `{ ok, conversation }` |
| `DELETE` | `/api/conversations/:id` | JWT | — | `{ ok, deletedId }` |
| `POST` | `/api/conversations/:id/regenerate` | JWT | `{ messageId, systemInstruction }` | `text/event-stream` regenerated assistant message |
| `GET` | `/api/folders` | JWT | — | `{ ok, folders, colors }` |
| `POST` | `/api/folders` | JWT | `{ name, color }` | `201 { ok, folder }` (`409` on duplicate name) |
| `PATCH` | `/api/folders/:id` | JWT | `{ name, color, sortOrder }` | `{ ok, folder }` |
| `DELETE` | `/api/folders/:id` | JWT | — | `{ ok, deletedId }` (sets linked conversations `folder_id = null`) |

### Web Search (`searchRoutes.js`)
| Method | Path | Auth | Body | Response |
| --- | --- | --- | --- | --- |
| `POST` | `/api/search` | JWT | `{ query, maxResults, searchDepth, topic }` | Sanitized Tavily search citations (`429` if quota exceeded) |

### PDF Documents & RAG (`documentRoutes.js`)
| Method | Path | Auth | Body | Response |
| --- | --- | --- | --- | --- |
| `GET` | `/api/documents` | JWT | — | `{ ok, documents }` |
| `POST` | `/api/documents/upload` | JWT | `multipart/form-data` (`file` `.pdf`, max 20 MB) | `201 { ok, document, chunksIndexed }` |
| `GET` | `/api/documents/:id` | JWT | — | `{ ok, document }` |
| `DELETE` | `/api/documents/:id` | JWT | — | `{ ok, deletedId }` (deletes Storage object + DB row + cascaded chunks) |
| `POST` | `/api/documents/:id/summarize` | JWT | `{ forceRefresh }` | `{ ok, document, summary, topics, cached }` |
| `POST` | `/api/documents/:id/ask` | JWT | `{ question, systemInstruction }` | `text/event-stream` SSE with `pageReferences` in `meta` |

### User-Approved Memory & Knowledge Snippets RAG (`memoryRoutes.js`)
| Method | Path | Auth | Body | Response |
| --- | --- | --- | --- | --- |
| `GET` | `/api/memories` | JWT | — | `{ ok, memoryEnabled, memories, vectorDb }` |
| `POST` | `/api/memories` | JWT | `{ category, content, sourceConversationId, approvedByUser: true }` | `201 { ok, memory }` (syncs to Pinecone; `400 MEMORY_APPROVAL_REQUIRED` / `400 SENSITIVE_MEMORY_BLOCKED`) |
| `POST` | `/api/memories/sync` | JWT | — | `{ ok, syncedCount, totalMemories }` (backfills saved memories into Pinecone) |
| `GET` | `/api/memories/knowledge` | JWT | — | `{ ok, snippets, vectorDb }` |
| `POST` | `/api/memories/knowledge` | JWT | `{ title, content, tags }` | `201 { ok, snippet, chunksIndexed }` (chunks & indexes into Pinecone; rejects secrets/PII) |
| `POST` | `/api/memories/knowledge/search` | JWT | `{ query, topK }` | `{ ok, matches, memories, retrievalMode }` live Pinecone semantic retrieval |
| `DELETE` | `/api/memories/knowledge/:id` | JWT | — | `{ ok, deletedId }` (deletes from Pinecone + Supabase) |
| `PATCH` | `/api/memories/settings` | JWT | `{ memoryEnabled }` | `{ ok, memoryEnabled }` |
| `PATCH` | `/api/memories/:id` | JWT | `{ content, category, isActive }` | `{ ok, memory }` (re-syncs active status & content in Pinecone) |
| `DELETE` | `/api/memories/:id` | JWT | — | `{ ok, deletedId }` (deletes from Supabase & Pinecone) |

### Personalization Settings & Productivity Tools (`settingsRoutes.js`, `toolRoutes.js`)
| Method | Path | Auth | Body | Response |
| --- | --- | --- | --- | --- |
| `GET` | `/api/settings` | JWT | — | `{ ok, settings, options }` |
| `PATCH` | `/api/settings` | JWT | `{ theme, aiPersonality, responseLength, preferredLanguage, customInstructions, memoryEnabled, voiceEnabled }` | `{ ok, settings }` |
| `GET` | `/api/tools` | JWT | — | `{ ok, tools }` (metadata & field schemas for all 8 tools) |
| `POST` | `/api/tools/run` | JWT | `{ toolId, inputs }` | `{ ok, tool, inputs, output, reportMeta, provider, model, usage }` |

### Admin Dashboard (`adminRoutes.js`)
| Method | Path | Auth | Response |
| --- | --- | --- | --- |
| `GET` | `/api/admin/access` | JWT | `{ ok, isAdmin, role }` (computed from PostgreSQL `profiles.role`) |
| `GET` | `/api/admin/overview` | JWT + Admin | Redacted 8-metric overview (`403 FORBIDDEN` for non-admin users; `503 ADMIN_DB_NOT_CONFIGURED` if admin credentials unset) |
| `POST` | `/api/admin/provider-check` | JWT + Admin | `{ ok, probe }` live Gemini `listModels` connectivity & latency check |

---

## 3. Common Error Payload Shape
```json
{
  "ok": false,
  "code": "ERROR_CODE",
  "error": "Human-readable message without internal stack traces or secrets"
}
```
