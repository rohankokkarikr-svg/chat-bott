-- ============================================================================
-- Nexa AI – TEMPLATE FOR STEP 9 ONLY: 006_vector_index_step9_template.sql
-- ============================================================================
-- DO NOT RUN THIS FILE IN STEP 4.
--
-- Why? Vector dimensions depend on the actual embedding model verified in
-- Step 5 / Step 9 (for example, 768 vs. 1536 vs. 3072). Running an index
-- script before verifying the embedding model can lock the wrong dimension.
--
-- In Step 9, replace <VERIFIED_DIMENSIONS> below with the verified integer
-- dimension for your chosen embedding model and run it then.
-- Note: Standard pgvector `hnsw` indexes on `vector` support up to 2000 dims;
-- if the verified model uses >2000 dims (e.g. 3072), use `halfvec` or configure
-- output dimensionality where supported by the model API.
-- ============================================================================

/*
-- 1. Lock the column dimension to the verified embedding model output size:
ALTER TABLE public.document_chunks
  ALTER COLUMN embedding TYPE vector(<VERIFIED_DIMENSIONS>);

-- 2. Create a cosine similarity HNSW index for fast chunk retrieval:
CREATE INDEX IF NOT EXISTS idx_document_chunks_embedding_hnsw
  ON public.document_chunks
  USING hnsw (embedding vector_cosine_ops);

-- 3. Create a user-isolated semantic search function (respects RLS via SECURITY INVOKER):
CREATE OR REPLACE FUNCTION public.match_document_chunks(
  query_embedding vector(<VERIFIED_DIMENSIONS>),
  match_count integer DEFAULT 5,
  target_document_id uuid DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  document_id uuid,
  page_number integer,
  chunk_index integer,
  content text,
  similarity double precision
)
LANGUAGE sql
STABLE
SECURITY INVOKER
AS $$
  SELECT
    dc.id,
    dc.document_id,
    dc.page_number,
    dc.chunk_index,
    dc.content,
    1 - (dc.embedding <=> query_embedding) AS similarity
  FROM public.document_chunks dc
  WHERE dc.user_id = auth.uid()
    AND dc.embedding IS NOT NULL
    AND (target_document_id IS NULL OR dc.document_id = target_document_id)
  ORDER BY dc.embedding <=> query_embedding
  LIMIT GREATEST(1, LEAST(match_count, 20));
$$;
*/
