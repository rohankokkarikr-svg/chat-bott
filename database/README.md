# Nexa AI – Supabase Database Setup Guide (Step 4)

> **Important:** These SQL scripts have **not** been executed automatically. Run them manually inside your Supabase project's **SQL Editor** in the exact order below, then verify with `007_verify_schema.sql`.

---

## Execution Order in Supabase SQL Editor

Open your **Supabase Dashboard → SQL Editor → New query**, then copy and run each file one by one:

1. `001_extensions.sql` — Enables `pgcrypto` (for UUID generation) and `vector` (`pgvector` for PDF embeddings).
2. `002_tables.sql` — Creates all 10 tables, UUID primary keys, foreign keys, timestamps (`created_at`, `updated_at`), update triggers, and performance indexes.
3. `003_rls_policies.sql` — Enables Row Level Security (RLS) on all 10 tables and restricts access using `auth.uid()`.
4. `004_storage.sql` — Creates the private `user-documents` storage bucket (`public = false`) and isolates files per `<user_id>/...` folder.
5. `005_auth_triggers.sql` — Creates the `on_auth_user_created` trigger so new users automatically get starter `profiles` and `user_settings` rows (and backfills any existing users from Step 3).
6. `006_vector_index_step9.sql` — **(Step 9)** Sets `document_chunks.embedding` to `vector(768)` (matching `gemini-embedding-001` with `outputDimensionality=768`), creates the cosine HNSW index, and creates the RLS-enforced `match_document_chunks` RPC function.

> *(Keep `006_vector_index_step9_template.sql` only as a reference template; execute `006_vector_index_step9.sql`.)*

---

## Verify That Everything Applied Cleanly

Run `007_verify_schema.sql` in the Supabase SQL Editor and confirm:
1. Extensions query returns both `pgcrypto` and `vector`.
2. Tables query lists all **10 tables** and every row has `rowsecurity = true`.
3. Policies query shows `SELECT` / `INSERT` / `UPDATE` / `DELETE` policies for the tables (`SELECT` + `INSERT` on `usage_logs`, and `SELECT` + `INSERT` + `UPDATE` on `profiles`).
4. Storage query returns `user-documents` with `public = false`.
5. Storage policies query lists `user_documents_select_own`, `user_documents_insert_own`, `user_documents_update_own`, and `user_documents_delete_own`.

---

## How to Test Cross-User Isolation (RLS Check)

1. Sign up two different test accounts in your app (`User A` and `User B`).
2. In Supabase Table Editor or via client queries while logged in as `User A`, create a folder or conversation owned by `User A`.
3. Log in as `User B` in an incognito window and query `conversations` or try inserting a message referencing `User A`'s `conversation_id` via the browser Supabase client.
4. Confirm `User B` receives `0` rows from `User A` and gets an RLS violation if attempting to write into `User A`'s `conversation_id` or `folder_id`.

---

## Assigning an Admin Account (Step 14)

Normal users cannot self-promote to `admin` because RLS checks `profiles_insert_own` and `profiles_update_own` lock `role`. To promote a verified user account, run the following command as database owner in the **Supabase SQL Editor**:

```sql
UPDATE public.profiles
SET role = 'admin'
WHERE email = 'your-admin@example.com';
```

Also ensure `SUPABASE_SERVICE_ROLE_KEY` is configured in `backend/.env` (never in `frontend/.env`).

For full table & relationship details, see [DATABASE.md](../docs/DATABASE.md).
