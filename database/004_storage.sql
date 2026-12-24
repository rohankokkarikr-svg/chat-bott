-- ============================================================================
-- Nexa AI – Step 4: 004_storage.sql
-- Purpose: Create a PRIVATE Supabase Storage bucket for uploaded documents
--          and isolate file access per authenticated user (<user_id>/...).
-- Run this FOURTH in the Supabase SQL Editor (after 003_rls_policies.sql).
-- ============================================================================

-- Create private bucket for user PDFs/documents (public = false)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'user-documents',
  'user-documents',
  false,
  20971520, -- 20 MB limit per file
  ARRAY['application/pdf']
)
ON CONFLICT (id) DO UPDATE
SET
  public = false,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Storage RLS policies: users may only access files inside their own <auth.uid()>/ folder

DROP POLICY IF EXISTS "user_documents_select_own" ON storage.objects;
CREATE POLICY "user_documents_select_own"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'user-documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "user_documents_insert_own" ON storage.objects;
CREATE POLICY "user_documents_insert_own"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'user-documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "user_documents_update_own" ON storage.objects;
CREATE POLICY "user_documents_update_own"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'user-documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'user-documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "user_documents_delete_own" ON storage.objects;
CREATE POLICY "user_documents_delete_own"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'user-documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
