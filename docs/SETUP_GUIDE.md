# Nexa AI – Environment Setup & Local Installation Guide

## 1. Prerequisites
- **Node.js** `20.x` or `22.x` (includes `node --test` and `npm`)
- A **Supabase** project (Database, Auth, Private Storage)
- A **Pinecone** project & serverless index (`768` dimensions, `cosine` metric)
- A **Google AI Studio** API key (`GEMINI_API_KEY`)
- A **Tavily Search** API key (`TAVILY_API_KEY`)

---

## 2. Installation Instructions

Clone or open the repository root and install both packages:

```bash
cd nexa-ai/backend
npm install

cd ../frontend
npm install
```

---

## 3. Environment Setup Guide

Copy the example templates without committing `.env` files to Git (`.env` is gitignored):

```bash
cp nexa-ai/backend/.env.example nexa-ai/backend/.env
cp nexa-ai/frontend/.env.example nexa-ai/frontend/.env
```

### Backend Environment Variables (`nexa-ai/backend/.env`)

| Variable | Required | Purpose & Rules |
| --- | --- | --- |
| `PORT` | Optional (default `5000`) | HTTP port for the Express server |
| `NODE_ENV` | Optional (`development`/`production`) | Runtime mode |
| `FRONTEND_URL` | Required for CORS | Allowed frontend origin(s), comma-separated (e.g. `http://localhost:5173`) |
| `SUPABASE_URL` | **Required** | Your Supabase Project URL (`https://<ref>.supabase.co`) |
| `SUPABASE_ANON_KEY` | **Required** | Supabase public anon/publishable key for JWT verification & RLS queries |
| `SUPABASE_SERVICE_ROLE_KEY` | Required for `/admin` | Server-only service role key (**never place in frontend**) |
| `AI_PROVIDER` | Required (`google-ai-studio`) | Active AI adapter ID |
| `GEMINI_API_KEY` | **Required** | Server-side Google AI Studio key (**never place in frontend**) |
| `AI_MODEL` | **Required** | Verified text generation model ID from `npm run test:ai` |
| `AI_VISION_MODEL` | Optional | Vision-capable Gemini model override if `AI_MODEL` is text-only |
| `AI_TIMEOUT_MS` | Optional (default `30000`) | Request timeout (`5000`–`120000` ms) |
| `AI_EMBEDDING_MODEL` | Optional (`gemini-embedding-001`) | Model used for PDF chunk & query embeddings |
| `AI_EMBEDDING_DIMENSIONS` | Optional (`768`) | Vector dimensions matching your Pinecone index |
| `PINECONE_API_KEY` | **Required for PDF RAG** | Server-side Pinecone API key (**never place in frontend**) |
| `PINECONE_INDEX` | **Required for PDF RAG** | Target Pinecone index name (`768`-dim, `cosine` metric) |
| `PINECONE_INDEX_HOST` | Optional | Direct Pinecone index host URL (skips control-plane host lookup) |
| `PINECONE_NAMESPACE` | Optional | Fixed shared namespace; omit to use isolated `user_<userId>` namespaces |
| `PINECONE_NAMESPACE_PREFIX` | Optional (default `user`) | Prefix for per-user namespaces when `PINECONE_NAMESPACE` is blank |
| `PINECONE_API_VERSION` | Optional (`2025-04`) | Pinecone REST API version header |
| `PINECONE_TIMEOUT_MS` | Optional (default `15000`) | Timeout (`3000`–`60000` ms) for Pinecone API requests |
| `MAX_PDF_SIZE_MB` | Optional (default `20`) | Max PDF size (`1`–`50` MB) |
| `MAX_IMAGE_SIZE_MB` | Optional (default `8`) | Max image size per image (`1`–`20` MB) |
| `TAVILY_API_KEY` | Optional (for Search mode) | Server-side Tavily key (**never place in frontend**) |
| `TAVILY_TIMEOUT_MS` | Optional (default `15000`) | Search timeout (`3000`–`60000` ms) |

### Frontend Environment Variables (`nexa-ai/frontend/.env`)

| Variable | Required | Purpose |
| --- | --- | --- |
| `VITE_API_BASE_URL` | **Required** | Backend API URL (`http://localhost:5000` locally; deployed backend URL in production) |
| `VITE_SUPABASE_URL` | **Required** | Supabase Project URL |
| `VITE_SUPABASE_ANON_KEY` | **Required** | Supabase public anon/publishable key (never put secret keys in `frontend/.env`) |

---

## 4. Database & AI Verification Steps

1. Run SQL scripts `001` through `007` inside `nexa-ai/database/` in order in the Supabase SQL Editor (see [DATABASE.md](DATABASE.md)).
2. Verify your Gemini API key & pick your active model ID:
   ```bash
   cd nexa-ai/backend
   npm run test:ai
   ```
3. Set `AI_MODEL` (and optional `AI_VISION_MODEL`) in `nexa-ai/backend/.env` based on the listed `generateContent`-capable models.
4. Start both servers in separate terminals:
   - Backend: `cd nexa-ai/backend && npm run dev` (`GET http://localhost:5000/api/health`)
   - Frontend: `cd nexa-ai/frontend && npm run dev` (`http://localhost:5173`)
