-- ============================================================================
-- Nexa AI – Step 4: 007_verify_schema.sql
-- Purpose: Read-only verification queries to confirm that scripts 001–005
--          applied cleanly in your Supabase project.
-- Run this AFTER running scripts 001 through 005.
-- ============================================================================

-- 1. Verify extensions (expect pgcrypto and vector)
SELECT extname, extversion
FROM pg_extension
WHERE extname IN ('pgcrypto', 'vector')
ORDER BY extname;

-- 2. Verify all 10 tables exist and Row Level Security is enabled (rowsecurity = true)
SELECT tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN (
    'profiles',
    'folders',
    'conversations',
    'messages',
    'documents',
    'document_chunks',
    'memories',
    'user_settings',
    'usage_logs',
    'feedback'
  )
ORDER BY tablename;

-- 3. Verify RLS policies exist on all 10 tables
SELECT tablename, policyname, cmd
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY tablename, policyname;

-- 4. Verify private storage bucket exists (public MUST be false)
SELECT id, name, public, file_size_limit, allowed_mime_types
FROM storage.buckets
WHERE id = 'user-documents';

-- 5. Verify storage.objects policies exist for user-documents
SELECT policyname, cmd
FROM pg_policies
WHERE schemaname = 'storage'
  AND tablename = 'objects'
  AND policyname LIKE 'user_documents_%'
ORDER BY policyname;
