import dotenv from 'dotenv';

dotenv.config();

function parseBoundedInt(rawValue, fallback, min, max) {
  const parsed = Number(rawValue);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.min(max, Math.max(min, Math.round(parsed)));
}

function parseBoundedFloat(rawValue, fallback, min, max) {
  if (rawValue === undefined || rawValue === null || rawValue === '') return fallback;
  const parsed = Number(rawValue);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

function isValidHttpUrl(value) {
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function parseFrontendOrigins(raw = 'http://localhost:5173') {
  const list = String(raw || '')
    .split(',')
    .map((item) => item.trim().replace(/\/+$/, ''))
    .filter((item) => isValidHttpUrl(item));
  return list.length > 0 ? list : ['http://localhost:5173'];
}

function normalizePineconeHost(rawHost = '') {
  const trimmed = String(rawHost || '').trim();
  if (!trimmed) return '';
  return trimmed
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '');
}

const rawSupabaseUrl = (process.env.SUPABASE_URL || '').trim();
const frontendOrigins = parseFrontendOrigins(process.env.FRONTEND_URL || 'http://localhost:5173');
const supabaseAnonKey = (
  process.env.SUPABASE_ANON_KEY ||
  process.env.SUPABASE_PUBLISHABLE_KEY ||
  ''
).trim();
const supabaseServiceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

/**
 * Runtime environment configuration for the Nexa AI backend.
 * Keep all secret credentials in backend/.env and never expose them to the frontend.
 */
export const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  frontendUrl: frontendOrigins[0],
  frontendOrigins,
  supabaseUrl: isValidHttpUrl(rawSupabaseUrl) ? rawSupabaseUrl : '',
  supabaseAnonKey,
  supabaseServiceRoleKey,
  supabaseAuthKey: supabaseAnonKey || supabaseServiceRoleKey,
  aiProvider: (process.env.AI_PROVIDER || 'google-ai-studio').trim().toLowerCase(),
  geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
  aiModel: (process.env.AI_MODEL || '').trim(),
  aiVisionModel: (process.env.AI_VISION_MODEL || '').trim(),
  aiTimeoutMs: parseBoundedInt(process.env.AI_TIMEOUT_MS, 30000, 5000, 120000),
  aiEmbeddingModel: (process.env.AI_EMBEDDING_MODEL || 'gemini-embedding-001').trim(),
  aiEmbeddingDimensions: parseBoundedInt(process.env.AI_EMBEDDING_DIMENSIONS, 768, 64, 3072),
  pineconeApiKey: (process.env.PINECONE_API_KEY || '').trim(),
  pineconeIndex: (process.env.PINECONE_INDEX || '').trim(),
  pineconeIndexHost: normalizePineconeHost(process.env.PINECONE_INDEX_HOST),
  pineconeNamespace: (process.env.PINECONE_NAMESPACE || '').trim(),
  pineconeNamespacePrefix:
    process.env.PINECONE_NAMESPACE_PREFIX !== undefined
      ? process.env.PINECONE_NAMESPACE_PREFIX.trim()
      : 'user',
  pineconeApiVersion: (process.env.PINECONE_API_VERSION || '2025-04').trim(),
  pineconeTimeoutMs: parseBoundedInt(process.env.PINECONE_TIMEOUT_MS, 15000, 3000, 60000),
  pineconeRagTopK: parseBoundedInt(process.env.PINECONE_RAG_TOP_K, 5, 1, 20),
  pineconeMinScore: parseBoundedFloat(process.env.PINECONE_MIN_SCORE, 0.2, 0, 0.99),
  maxPdfSizeBytes: parseBoundedInt(process.env.MAX_PDF_SIZE_MB, 20, 1, 50) * 1024 * 1024,
  maxImageSizeBytes: parseBoundedInt(process.env.MAX_IMAGE_SIZE_MB, 8, 1, 20) * 1024 * 1024,
  tavilyApiKey: (process.env.TAVILY_API_KEY || '').trim(),
  tavilyTimeoutMs: parseBoundedInt(process.env.TAVILY_TIMEOUT_MS, 15000, 3000, 60000),
};
