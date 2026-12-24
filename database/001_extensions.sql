-- ============================================================================
-- Nexa AI – Step 4: 001_extensions.sql
-- Purpose: Enable required PostgreSQL extensions for UUIDs and vector search.
-- Run this FIRST in the Supabase SQL Editor.
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS extensions;

-- UUID generation support (gen_random_uuid)
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- pgvector support for document chunk embeddings (RAG in Step 9)
CREATE EXTENSION IF NOT EXISTS vector;

SET search_path TO public, extensions;
