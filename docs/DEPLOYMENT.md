# Nexa AI – Production Deployment Guide

> **Important Free-Tier Notice:** None of the cloud providers or AI APIs used by Nexa AI provide unlimited free operation. All free plans impose strict hard caps, sleep/spin-down behavior, inactivity pauses, or monthly quotas. Always monitor usage in each provider's dashboard before production traffic grows.

---

## 1. Recommended Hosting Architecture & Current Free-Tier Limits (Verified 2026)

| Component | Recommended Option | Current Free-Tier Limits & Operational Caveats |
| --- | --- | --- |
| **Frontend (React + Vite)** | **Vercel (Hobby Plan)** | Free **non-commercial / personal** plan with hard limits (no auto-overage billing—features pause when exceeded): **100 GB** fast CDN data transfer/mo, **10 GB** fast origin transfer/mo, **1M** CDN requests/mo. Pre-configured via [vercel.json](../frontend/vercel.json). |
| **Backend (Node.js + Express)** | **Render (Free Web Service)** *(Alternative: **Railway**)* | **Render Free:** **750 free instance hours/month** across workspace; automatically spins down after **15 minutes of inactivity** (~1 minute cold-start wake time on next request) and uses an **ephemeral filesystem** (safe for Nexa AI because uploads go to Supabase Storage, not local disk). Wait/timeout caps also apply to long streams if clients disconnect.<br>**Railway Alternative:** Initial no-card trial grants **$5 credit / 30 days** (`up to 2 vCPU / 1 GB RAM`), after which free/hobby workspaces pause once monthly credits run out unless upgraded. |
| **Database, Auth & Storage** | **Supabase (Free Plan)** | **500 MB** PostgreSQL database, **1 GB** file storage (`<= 50 MB` per file), **5 GB** database egress + **5 GB** cached egress/mo, **50,000 MAUs**, max **2 active projects**, **no automated daily backups**. **Inactivity Pause:** Free projects pause automatically after **7 days of inactivity** until manually restored in the dashboard. |
| **AI Generation & Embeddings** | **Google AI Studio (Gemini API Free Tier)** | Per-project **RPM / TPM / RPD** quotas vary by Flash/Flash-Lite model; **no credit card required** for eligible tiers, but **Google may use free-tier inputs/outputs for product improvement** unless linked to paid Cloud billing. |
| **Vector Database** | **Pinecone (Starter Free Plan)** | Up to **2 GB** storage, **2M Write Units/mo**, **1M Read Units/mo**, up to **5 serverless indexes**, and up to **100 namespaces per index**. Configure a `768`-dimension `cosine` index matching `AI_EMBEDDING_DIMENSIONS=768`. *(If serving >100 users on Starter, set `PINECONE_NAMESPACE=nexa-chunks` so per-user isolation uses metadata `user_id` filters.)* |
| **Web Research** | **Tavily Search (Researcher Plan)** | **1,000 free API credits/month** (`1` credit per Basic search, `2` per Advanced search; `100` RPM cap; resets monthly). Requests stop if credits run out mid-month. |

---

## 2. Deployment Checklist (Execute Only When Ready to Publish)

### Step A – Verify Supabase Database & Storage Security
1. Ensure all scripts `001` through `007` in `nexa-ai/database/` have been applied to the production Supabase project.
2. Run `007_verify_schema.sql` and confirm:
   - `rowsecurity = true` on all 10 tables.
   - `user-documents` storage bucket has `public = false`.
3. Optionally grant your admin account:
   ```sql
   UPDATE public.profiles SET role = 'admin' WHERE email = 'your-admin@example.com';
   ```

### Step B – Deploy Backend (Render Free Web Service / Alternative Node Host)
1. Point Render to this repository using [backend/render.yaml](../backend/render.yaml) (or manually set Root Directory: `nexa-ai/backend`, Build Command: `npm ci --omit=dev`, Start Command: `npm start`).
2. Configure **secret environment variables** in Render Dashboard:
   - `NODE_ENV=production`
   - `FRONTEND_URL=https://your-vercel-domain.vercel.app` *(comma-separated if using multiple allowed origins)*
   - `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
   - `AI_PROVIDER=google-ai-studio`, `GEMINI_API_KEY`, `AI_MODEL`, `AI_VISION_MODEL`, `AI_EMBEDDING_MODEL=gemini-embedding-001`, `AI_EMBEDDING_DIMENSIONS=768`
   - `PINECONE_API_KEY`, `PINECONE_INDEX` *(plus optional `PINECONE_INDEX_HOST`)*
   - `TAVILY_API_KEY`
3. Wait for deploy and test live liveness:
   ```bash
   curl https://your-backend-domain.onrender.com/api/health
   curl https://your-backend-domain.onrender.com/api/ai/status
   ```
   *(If the Render free container is asleep, wait ~60s for cold-start wake-up.)*

### Step C – Deploy Frontend (Vercel Hobby)
1. Import repository in Vercel with Root Directory set to `nexa-ai/frontend`.
2. Vercel auto-detects Vite + [frontend/vercel.json](../frontend/vercel.json) (`npm run build`, output `dist`, SPA rewrites, security headers).
3. Add **only public frontend env vars** in Vercel Project Settings:
   - `VITE_API_BASE_URL=https://your-backend-domain.onrender.com`
   - `VITE_SUPABASE_URL=https://your-project.supabase.co`
   - `VITE_SUPABASE_ANON_KEY=<your-public-anon-key>`
4. Deploy and note the assigned `https://<project>.vercel.app` URL.

### Step D – Configure CORS & Supabase Auth Production URLs
1. Update `FRONTEND_URL` on the backend host to exact `https://<project>.vercel.app` (without trailing slash) and redeploy/restart backend.
2. In **Supabase Dashboard → Authentication → URL Configuration**:
   - **Site URL:** `https://<project>.vercel.app`
   - **Redirect URLs:** add:
     - `https://<project>.vercel.app/**`
     - `https://<project>.vercel.app/reset-password`

---

## 3. Post-Deploy Production Verification Plan
1. **CORS & Auth Check:** Open browser DevTools on Vercel production URL -> verify zero CORS errors and confirm unauthenticated `GET /api/conversations` returns `401`.
2. **Registration & Password Reset:** Sign up with a real email, verify Supabase confirmation link redirects to production URL, and test Forgot/Reset Password flow.
3. **End-to-End Workspace Flows:**
   - Stream normal chat (`SSE`), stop generation, regenerate response.
   - Toggle Web Search and verify clickable citations render cleanly.
   - Upload a PDF (`<= 20 MB`), summarize, ask page-cited RAG questions, and verify cross-user isolation with a second account (`User B` receives `0` rows/`404`).
   - Upload an image and verify Vision streaming.
   - Test Memory proposal approval, editing, deletion, and Memory Disabled toggle.
   - Test Personalization sync (`/settings`), Folders (`/saved` & Sidebar), all 8 Tools (`/tools`), and PDF Report Download.
   - Test `/admin` as normal user (`403 Administrator Access Required`) vs DB admin (`200` overview + `Test Connectivity`).
4. **Desktop & Mobile Responsiveness:** Test on `375px` mobile viewport (drawer sidebar, composer controls, tables scrolling horizontally) and `1280px+` desktop viewport.
