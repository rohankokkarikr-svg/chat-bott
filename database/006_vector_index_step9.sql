-- ============================================================================
-- Nexa AI – Step 9: 006_vector_index_step9.sql
-- Purpose: Configure verified 768-dimensional pgvector column, cosine HNSW
--          index, and RLS-enforced similarity search function for
--          Google AI Studio's `gemini-embedding-001` (outputDimensionality = 768).
-- Run this in the Supabase SQL Editor AFTER scripts 001–005.
-- ============================================================================

-- Ensure vector extension & extensions schema are resolvable in this session
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS vector;
SET search_path TO public, extensions;

-- 1. Lock the embedding dimension to 768 (matching AI_EMBEDDING_DIMENSIONS=768)
ALTER TABLE public.document_chunks
  ALTER COLUMN embedding TYPE vector(768);

-- 2. Create cosine similarity HNSW index for fast retrieval
CREATE INDEX IF NOT EXISTS idx_document_chunks_embedding_hnsw
  ON public.document_chunks
  USING hnsw (embedding vector_cosine_ops);

-- 3. Create user-isolated semantic search RPC (SECURITY INVOKER enforces RLS)
CREATE OR REPLACE FUNCTION public.match_document_chunks(
  query_embedding vector(768),
  match_count integer DEFAULT 6,
  target_document_id uuid DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  document_id uuid,
  page_number integer,
  chunk_index integer,
  content text,
  metadata jsonb,
  similarity double precision
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, extensions
AS $$
  SELECT
    dc.id,
    dc.document_id,
    dc.page_number,
    dc.chunk_index,
    dc.content,
    dc.metadata,
    1 - (dc.embedding <=> query_embedding) AS similarity
  FROM public.document_chunks dc
  WHERE dc.user_id = auth.uid()
    AND dc.embedding IS NOT NULL
    AND (target_document_id IS NULL OR dc.document_id = target_document_id)
  ORDER BY dc.embedding <=> query_embedding
  LIMIT GREATEST(1, LEAST(match_count, 20));
$$;
