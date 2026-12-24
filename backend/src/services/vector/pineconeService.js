import { env } from '../../config/env.js';
import { AiServiceError } from '../ai/aiErrors.js';

const PINECONE_CONTROL_PLANE_URL = 'https://api.pinecone.io';
const DOCUMENTS_MIN_API_VERSION = '2026-07';
const DEFAULT_DOCUMENT_EMBED_FIELD = 'chunk_text';
const DEFAULT_VECTOR_UPSERT_BATCH_SIZE = 100;
const DEFAULT_DOCUMENT_UPSERT_BATCH_SIZE = 50;
const DEFAULT_DELETE_BATCH_SIZE = 500;
const DEFAULT_FETCH_BATCH_SIZE = 100;

function stripHostProtocol(rawHost = '') {
  return String(rawHost || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '');
}

function getDocumentApiVersion(configuredVersion = '') {
  const clean = String(configuredVersion || '').trim();
  return clean && clean >= DOCUMENTS_MIN_API_VERSION
    ? clean
    : DOCUMENTS_MIN_API_VERSION;
}

function isDocumentSchemaError(error) {
  return (
    error instanceof AiServiceError &&
    error.code === 'PINECONE_INVALID_REQUEST' &&
    /document schema|documents API|2026-07/i.test(error.message || '')
  );
}

function extractSchemaInfo(indexMeta) {
  const fields = indexMeta?.schema?.fields;
  if (!fields || typeof fields !== 'object') return null;

  let embedField = '';
  let embedModel = null;
  let dimension = null;

  for (const [name, def] of Object.entries(fields)) {
    if (def && typeof def === 'object' && def.embed) {
      embedField = name;
      embedModel = def.embed.model || null;
      dimension = typeof def.embed.dimension === 'number' ? def.embed.dimension : null;
      break;
    }
  }

  return {
    mode: 'document_schema',
    embedField: embedField || DEFAULT_DOCUMENT_EMBED_FIELD,
    embedModel,
    dimension,
    hasTitle: Boolean(fields.title),
  };
}

function normalizePineconeError(status, payload = {}, operation = 'request') {
  const detail =
    typeof payload?.error?.message === 'string'
      ? payload.error.message
      : typeof payload?.message === 'string'
        ? payload.message
        : '';

  if (status === 401 || status === 403) {
    return new AiServiceError(
      'Pinecone authentication failed. Check PINECONE_API_KEY in backend/.env.',
      { statusCode: 502, code: 'PINECONE_AUTH_FAILED', provider: 'pinecone' }
    );
  }

  if (status === 404) {
    return new AiServiceError(
      detail || 'Configured Pinecone index or host was not found. Check PINECONE_INDEX / PINECONE_INDEX_HOST.',
      { statusCode: 502, code: 'PINECONE_INDEX_NOT_FOUND', provider: 'pinecone' }
    );
  }

  if (status === 429) {
    return new AiServiceError(
      'Pinecone rate limit or quota exceeded. Please wait briefly and try again.',
      { statusCode: 429, code: 'PINECONE_RATE_LIMITED', provider: 'pinecone', retryable: true }
    );
  }

  if (status === 400) {
    if (/dimension/i.test(detail)) {
      return new AiServiceError(
        `Pinecone vector dimension mismatch: ${detail}. Ensure AI_EMBEDDING_DIMENSIONS matches your Pinecone index.`,
        { statusCode: 502, code: 'PINECONE_DIMENSION_MISMATCH', provider: 'pinecone' }
      );
    }
    return new AiServiceError(
      detail || `Invalid Pinecone ${operation} payload.`,
      { statusCode: 400, code: 'PINECONE_INVALID_REQUEST', provider: 'pinecone' }
    );
  }

  return new AiServiceError(
    detail ? `Pinecone ${operation} failed: ${detail}` : 'Pinecone vector database is temporarily unavailable.',
    { statusCode: 502, code: 'PINECONE_UPSTREAM_ERROR', provider: 'pinecone', retryable: true }
  );
}

/**
 * Modular Pinecone Vector Database client supporting both:
 * 1) Classic dense vector indexes (`/vectors/upsert`, `/query`, `/vectors/delete`, ...)
 * 2) 2026-07+ Document Schema indexes (`/namespaces/:ns/documents/upsert`, `/search`, `/delete`, ...)
 */
export function createPineconeService({
  fetchImpl = globalThis.fetch,
  getConfig = () => ({
    apiKey: env.pineconeApiKey,
    indexName: env.pineconeIndex,
    indexHost: env.pineconeIndexHost,
    sharedNamespace: env.pineconeNamespace,
    namespacePrefix: env.pineconeNamespacePrefix,
    apiVersion: env.pineconeApiVersion || '2025-04',
    timeoutMs: env.pineconeTimeoutMs || 15000,
    expectedDimensions: env.aiEmbeddingDimensions || 768,
    ragTopK: env.pineconeRagTopK || 5,
    minScore: env.pineconeMinScore ?? 0.2,
  }),
} = {}) {
  let cachedKey = '';
  let cachedHost = '';
  let cachedMode = ''; // '' | 'vector' | 'document_schema'
  let cachedSchema = null;
  const retrievalStats = {
    queriesTotal: 0,
    queriesSucceeded: 0,
    queriesFailed: 0,
    totalLatencyMs: 0,
    lastLatencyMs: null,
    lastErrorCode: null,
    lastErrorAt: null,
  };

  function recordQueryTelemetry({ latencyMs, ok, errorCode = null }) {
    retrievalStats.queriesTotal += 1;
    retrievalStats.lastLatencyMs = latencyMs;
    retrievalStats.totalLatencyMs += latencyMs;
    if (ok) {
      retrievalStats.queriesSucceeded += 1;
    } else {
      retrievalStats.queriesFailed += 1;
      retrievalStats.lastErrorCode = errorCode || 'PINECONE_QUERY_FAILED';
      retrievalStats.lastErrorAt = new Date().toISOString();
    }
  }

  function requireConfigured() {
    const cfg = getConfig();
    const apiKey = String(cfg.apiKey || '').trim();
    const indexName = String(cfg.indexName || '').trim();
    const indexHost = stripHostProtocol(cfg.indexHost || '');

    if (!apiKey || (!indexHost && !indexName)) {
      throw new AiServiceError(
        'Pinecone vector database is not configured. Set PINECONE_API_KEY and PINECONE_INDEX (or PINECONE_INDEX_HOST) in backend/.env.',
        { statusCode: 503, code: 'VECTOR_DB_NOT_CONFIGURED', provider: 'pinecone' }
      );
    }

    return {
      ...cfg,
      apiKey,
      indexName,
      indexHost,
      apiVersion: String(cfg.apiVersion || '2025-04').trim(),
      timeoutMs: Number(cfg.timeoutMs) || 15000,
      expectedDimensions: Number(cfg.expectedDimensions) || 768,
    };
  }

  function resetCacheIfConfigChanged(cfg) {
    const key = `${cfg.apiKey.slice(0, 8)}:${cfg.indexName}:${cfg.indexHost}:${cfg.apiVersion}`;
    if (cachedKey && cachedKey !== key) {
      cachedHost = '';
      cachedMode = '';
      cachedSchema = null;
    }
    cachedKey = key;
  }

  async function requestJson(url, { method = 'GET', body, apiKey, apiVersion, timeoutMs, operation }) {
    const headers = {
      'Api-Key': apiKey,
      'X-Pinecone-Api-Version': apiVersion,
    };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    try {
      const response = await fetchImpl(url, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(timeoutMs),
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw normalizePineconeError(response.status, payload, operation);
      }
      return payload;
    } catch (error) {
      if (error instanceof AiServiceError) throw error;
      if (error?.name === 'AbortError' || error?.name === 'TimeoutError') {
        throw new AiServiceError(`Pinecone ${operation} timed out.`, {
          statusCode: 504,
          code: 'PINECONE_TIMEOUT',
          provider: 'pinecone',
          retryable: true,
        });
      }
      throw new AiServiceError(`Failed to connect to Pinecone vector database during ${operation}.`, {
        statusCode: 502,
        code: 'PINECONE_NETWORK_ERROR',
        provider: 'pinecone',
        retryable: true,
      });
    }
  }

  async function describeIndexControlPlane(cfg, overrideApiVersion) {
    const indexMeta = await requestJson(
      `${PINECONE_CONTROL_PLANE_URL}/indexes/${encodeURIComponent(cfg.indexName)}`,
      {
        method: 'GET',
        apiKey: cfg.apiKey,
        apiVersion: overrideApiVersion || cfg.apiVersion,
        timeoutMs: cfg.timeoutMs,
        operation: 'describe index',
      }
    );

    const schemaInfo = extractSchemaInfo(indexMeta);
    if (schemaInfo) {
      cachedMode = 'document_schema';
      cachedSchema = schemaInfo;
    } else if (typeof indexMeta?.dimension === 'number') {
      cachedMode = 'vector';
      cachedSchema = {
        mode: 'vector',
        embedField: null,
        embedModel: null,
        dimension: indexMeta.dimension,
        hasTitle: false,
      };
    }

    return indexMeta;
  }

  async function resolveIndexHost({ requireSchemaCheck = false } = {}) {
    const cfg = requireConfigured();
    resetCacheIfConfigChanged(cfg);

    if (cfg.indexHost && (!requireSchemaCheck || cachedMode)) {
      return { host: cfg.indexHost, cfg, mode: cachedMode || 'vector', schema: cachedSchema };
    }

    if (cachedHost && (!requireSchemaCheck || cachedMode)) {
      return { host: cachedHost, cfg, mode: cachedMode || 'vector', schema: cachedSchema };
    }

    if (cfg.indexName) {
      const apiVer = requireSchemaCheck ? getDocumentApiVersion(cfg.apiVersion) : cfg.apiVersion;
      const indexMeta = await describeIndexControlPlane(cfg, apiVer);
      const resolvedHost = stripHostProtocol(indexMeta?.host || cfg.indexHost || '');

      if (!resolvedHost) {
        throw new AiServiceError(
          `Pinecone index "${cfg.indexName}" did not return an index host URL.`,
          { statusCode: 502, code: 'PINECONE_HOST_MISSING', provider: 'pinecone' }
        );
      }

      if (
        cachedMode === 'vector' &&
        typeof indexMeta?.dimension === 'number' &&
        indexMeta.dimension !== cfg.expectedDimensions
      ) {
        throw new AiServiceError(
          `Pinecone index "${cfg.indexName}" has ${indexMeta.dimension} dimensions, expected ${cfg.expectedDimensions} to match ${env.aiEmbeddingModel}.`,
          { statusCode: 502, code: 'PINECONE_DIMENSION_MISMATCH', provider: 'pinecone' }
        );
      }

      cachedHost = resolvedHost;
      return {
        host: resolvedHost,
        cfg,
        mode: cachedMode || 'vector',
        schema: cachedSchema,
        indexMeta,
      };
    }

    return {
      host: cfg.indexHost,
      cfg,
      mode: cachedMode || 'vector',
      schema: cachedSchema,
    };
  }

  async function activateDocumentSchemaMode(cfg, host) {
    cachedMode = 'document_schema';
    if (cfg.indexName) {
      try {
        await describeIndexControlPlane(cfg, getDocumentApiVersion(cfg.apiVersion));
      } catch {
        // Fallback to default chunk_text schema if control-plane lookup is skipped
      }
    } else {
      try {
        const listRes = await requestJson(`${PINECONE_CONTROL_PLANE_URL}/indexes`, {
          method: 'GET',
          apiKey: cfg.apiKey,
          apiVersion: getDocumentApiVersion(cfg.apiVersion),
          timeoutMs: cfg.timeoutMs,
          operation: 'list indexes for schema discovery',
        });
        const matched = (listRes?.indexes || []).find(
          (item) => stripHostProtocol(item?.host) === host
        );
        const schemaInfo = extractSchemaInfo(matched);
        if (schemaInfo) cachedSchema = schemaInfo;
      } catch {
        // Fallback below if list call fails
      }
    }

    if (!cachedSchema || cachedSchema.mode !== 'document_schema') {
      cachedSchema = {
        mode: 'document_schema',
        embedField: DEFAULT_DOCUMENT_EMBED_FIELD,
        embedModel: null,
        dimension: null,
        hasTitle: true,
      };
    }
    return cachedSchema;
  }

  // --- Classic Vector API Helpers ---

  async function listVectorIdsByPrefix({ host, cfg, namespace, prefix }) {
    const ids = [];
    let paginationToken = null;

    do {
      const params = new URLSearchParams();
      if (namespace) params.set('namespace', namespace);
      if (prefix) params.set('prefix', prefix);
      params.set('limit', '100');
      if (paginationToken) params.set('paginationToken', paginationToken);

      const res = await requestJson(`https://${host}/vectors/list?${params.toString()}`, {
        method: 'GET',
        apiKey: cfg.apiKey,
        apiVersion: cfg.apiVersion,
        timeoutMs: cfg.timeoutMs,
        operation: 'list vector ids',
      });

      const batch = Array.isArray(res?.vectors) ? res.vectors : [];
      for (const item of batch) {
        if (item?.id) ids.push(item.id);
      }
      paginationToken = res?.pagination?.next || null;
    } while (paginationToken);

    return ids;
  }

  async function deleteVectorIds({ host, cfg, namespace, ids }) {
    for (let i = 0; i < ids.length; i += DEFAULT_DELETE_BATCH_SIZE) {
      const batch = ids.slice(i, i + DEFAULT_DELETE_BATCH_SIZE);
      if (batch.length === 0) continue;
      await requestJson(`https://${host}/vectors/delete`, {
        method: 'POST',
        body: { ids: batch, ...(namespace ? { namespace } : {}) },
        apiKey: cfg.apiKey,
        apiVersion: cfg.apiVersion,
        timeoutMs: cfg.timeoutMs,
        operation: 'delete vectors by id',
      });
    }
  }

  // --- Document Schema API Helpers (2026-07+) ---

  function getDocNsUrl(host, namespace, action) {
    const ns = encodeURIComponent(namespace || '__default__');
    return `https://${host}/namespaces/${ns}/documents/${action}`;
  }

  async function upsertDocumentsSchema({ host, cfg, schema, namespace, vectors }) {
    const apiVersion = getDocumentApiVersion(cfg.apiVersion);
    const embedField = schema?.embedField || DEFAULT_DOCUMENT_EMBED_FIELD;
    const includeTitle = schema?.hasTitle !== false;
    let upsertedCount = 0;

    for (let i = 0; i < vectors.length; i += DEFAULT_DOCUMENT_UPSERT_BATCH_SIZE) {
      const batch = vectors.slice(i, i + DEFAULT_DOCUMENT_UPSERT_BATCH_SIZE);
      const documents = batch.map((vec) => {
        const meta = vec.metadata || {};
        const doc = {
          _id: vec.id,
          [embedField]: String(meta.content || ''),
          ...(includeTitle
            ? { title: String(meta.title || meta.file_name || '') }
            : {}),
          user_id: String(meta.user_id || ''),
          record_type: String(meta.record_type || 'document'),
        };
        if (meta.document_id !== undefined) doc.document_id = String(meta.document_id);
        if (meta.memory_id !== undefined) doc.memory_id = String(meta.memory_id);
        if (meta.category !== undefined) doc.category = String(meta.category);
        if (typeof meta.is_active === 'boolean') doc.is_active = meta.is_active;
        if (meta.chunk_index !== undefined) doc.chunk_index = Number(meta.chunk_index);
        if (meta.page_number !== undefined) doc.page_number = Number(meta.page_number);
        if (meta.file_name !== undefined) doc.file_name = String(meta.file_name);
        if (Array.isArray(meta.tags) && meta.tags.length > 0) doc.tags = meta.tags;
        return doc;
      });

      const res = await requestJson(getDocNsUrl(host, namespace, 'upsert'), {
        method: 'POST',
        body: { documents },
        apiKey: cfg.apiKey,
        apiVersion,
        timeoutMs: cfg.timeoutMs,
        operation: 'upsert documents',
      });
      upsertedCount += Number(res?.upserted_count ?? res?.upsertedCount ?? batch.length);
    }

    return { upsertedCount };
  }

  async function searchDocumentsSchema({ host, cfg, schema, namespace, queryText, topK, filter }) {
    const apiVersion = getDocumentApiVersion(cfg.apiVersion);
    const embedField = schema?.embedField || DEFAULT_DOCUMENT_EMBED_FIELD;
    const cleanQuery = String(queryText || '').trim();
    if (!cleanQuery) {
      throw new AiServiceError('Query text is required for Pinecone document schema search.', {
        statusCode: 400,
        code: 'PINECONE_QUERY_TEXT_REQUIRED',
        provider: 'pinecone',
      });
    }

    const safeTopK = Math.min(20, Math.max(1, Number(topK) || 6));
    const includeFields = [
      embedField,
      ...(schema?.hasTitle !== false ? ['title'] : []),
      'user_id',
      'record_type',
      'document_id',
      'memory_id',
      'category',
      'is_active',
      'chunk_index',
      'page_number',
      'file_name',
      'tags',
    ];

    const res = await requestJson(getDocNsUrl(host, namespace, 'search'), {
      method: 'POST',
      body: {
        top_k: safeTopK,
        score_by: [
          {
            type: 'embed',
            fields: [embedField],
            query: cleanQuery,
          },
        ],
        include_fields: includeFields,
        ...(filter && Object.keys(filter).length > 0 ? { filter } : {}),
      },
      apiKey: cfg.apiKey,
      apiVersion,
      timeoutMs: cfg.timeoutMs,
      operation: 'search documents',
    });

    const matches = Array.isArray(res?.matches) ? res.matches : [];
    return matches.map((match) => ({
      id: match._id || match.id,
      score: typeof match._score === 'number' ? match._score : match.score ?? null,
      metadata: {
        user_id: match.user_id,
        record_type: match.record_type,
        document_id: match.document_id,
        memory_id: match.memory_id,
        category: match.category,
        is_active: match.is_active,
        chunk_index: match.chunk_index,
        page_number: match.page_number,
        file_name: match.file_name,
        tags: match.tags,
        ...(match.title ? { title: match.title } : {}),
        content: String(match[embedField] ?? match.content ?? ''),
      },
    }));
  }

  async function listDocumentIdsSchema({ host, cfg, namespace, prefix }) {
    const apiVersion = getDocumentApiVersion(cfg.apiVersion);
    const ids = [];
    let paginationToken = null;

    do {
      const res = await requestJson(getDocNsUrl(host, namespace, 'list'), {
        method: 'POST',
        body: {
          limit: 100,
          ...(prefix ? { prefix } : {}),
          ...(paginationToken ? { pagination_token: paginationToken } : {}),
        },
        apiKey: cfg.apiKey,
        apiVersion,
        timeoutMs: cfg.timeoutMs,
        operation: 'list document ids',
      });

      const batch = Array.isArray(res?.documents) ? res.documents : [];
      for (const item of batch) {
        if (item?._id || item?.id) ids.push(item._id || item.id);
      }
      paginationToken = res?.pagination?.next || null;
    } while (paginationToken);

    return ids;
  }

  async function fetchDocumentChunksSchema({ host, cfg, schema, namespace, documentId, idPrefix, limit }) {
    const apiVersion = getDocumentApiVersion(cfg.apiVersion);
    const embedField = schema?.embedField || DEFAULT_DOCUMENT_EMBED_FIELD;
    const ids = await listDocumentIdsSchema({
      host,
      cfg,
      namespace,
      prefix: idPrefix || `${documentId}#`,
    });
    const targetIds = ids.slice(0, Math.max(1, Math.min(100, Number(limit) || 40)));
    if (targetIds.length === 0) return [];

    const chunks = [];
    for (let i = 0; i < targetIds.length; i += DEFAULT_FETCH_BATCH_SIZE) {
      const batch = targetIds.slice(i, i + DEFAULT_FETCH_BATCH_SIZE);
      const res = await requestJson(getDocNsUrl(host, namespace, 'fetch'), {
        method: 'POST',
        body: {
          ids: batch,
          include_fields: [embedField, 'page_number', 'chunk_index'],
        },
        apiKey: cfg.apiKey,
        apiVersion,
        timeoutMs: cfg.timeoutMs,
        operation: 'fetch documents',
      });

      const docsMap = res?.documents && typeof res.documents === 'object' ? res.documents : {};
      for (const id of batch) {
        const record = docsMap[id];
        if (!record) continue;
        chunks.push({
          chunk_index: Number(record.chunk_index ?? 0),
          page_number: Number(record.page_number ?? 1),
          content: String(record[embedField] || ''),
        });
      }
    }

    return chunks.sort((a, b) => a.chunk_index - b.chunk_index);
  }

  async function deleteDocumentsSchema({ host, cfg, namespace, userId, documentId, vectorIds }) {
    const apiVersion = getDocumentApiVersion(cfg.apiVersion);
    if (Array.isArray(vectorIds) && vectorIds.length > 0) {
      for (let i = 0; i < vectorIds.length; i += DEFAULT_DELETE_BATCH_SIZE) {
        const batch = vectorIds.slice(i, i + DEFAULT_DELETE_BATCH_SIZE);
        await requestJson(getDocNsUrl(host, namespace, 'delete'), {
          method: 'POST',
          body: { ids: batch },
          apiKey: cfg.apiKey,
          apiVersion,
          timeoutMs: cfg.timeoutMs,
          operation: 'delete documents by id',
        });
      }
      return { deletedBy: 'ids', count: vectorIds.length };
    }

    const filter = userId
      ? { user_id: { $eq: userId }, document_id: { $eq: documentId } }
      : { document_id: { $eq: documentId } };

    await requestJson(getDocNsUrl(host, namespace, 'delete'), {
      method: 'POST',
      body: { filter },
      apiKey: cfg.apiKey,
      apiVersion,
      timeoutMs: cfg.timeoutMs,
      operation: 'delete documents by filter',
    });
    return { deletedBy: 'filter' };
  }

  return {
    isConfigured() {
      const cfg = getConfig();
      const apiKey = String(cfg.apiKey || '').trim();
      const indexName = String(cfg.indexName || '').trim();
      const indexHost = stripHostProtocol(cfg.indexHost || '');
      return Boolean(apiKey && (indexHost || indexName));
    },

    getStatus() {
      const cfg = getConfig();
      const apiKey = String(cfg.apiKey || '').trim();
      const indexName = String(cfg.indexName || '').trim();
      const indexHost = stripHostProtocol(cfg.indexHost || '');
      return {
        provider: 'pinecone',
        configured: Boolean(apiKey && (indexHost || indexName)),
        indexName: indexName || null,
        hostConfigured: Boolean(indexHost),
        namespaceMode: cfg.sharedNamespace ? 'shared' : 'per-user',
        indexMode: cachedMode || null,
        integratedEmbedModel: cachedSchema?.embedModel || null,
        retrievalMetrics: {
          queriesTotal: retrievalStats.queriesTotal,
          queriesSucceeded: retrievalStats.queriesSucceeded,
          queriesFailed: retrievalStats.queriesFailed,
          lastLatencyMs: retrievalStats.lastLatencyMs,
          avgLatencyMs:
            retrievalStats.queriesTotal > 0
              ? Math.round(retrievalStats.totalLatencyMs / retrievalStats.queriesTotal)
              : null,
          lastErrorCode: retrievalStats.lastErrorCode,
          lastErrorAt: retrievalStats.lastErrorAt,
        },
      };
    },

    getNamespaceForUser(userId) {
      const cfg = getConfig();
      if (cfg.sharedNamespace) {
        return String(cfg.sharedNamespace).trim();
      }
      const prefix = String(cfg.namespacePrefix || '').trim();
      return prefix ? `${prefix}_${userId}` : String(userId);
    },

    clearHostCache() {
      cachedKey = '';
      cachedHost = '';
      cachedMode = '';
      cachedSchema = null;
    },

    async usesIntegratedEmbeddings() {
      const cfg = requireConfigured();
      resetCacheIfConfigChanged(cfg);
      if (cachedMode === 'document_schema') {
        return Boolean(cachedSchema?.embedField);
      }
      if (!cfg.indexName && cfg.apiVersion < DOCUMENTS_MIN_API_VERSION) {
        return false;
      }
      try {
        const resolved = await resolveIndexHost({
          requireSchemaCheck: cfg.apiVersion >= DOCUMENTS_MIN_API_VERSION,
        });
        return resolved.mode === 'document_schema' && Boolean(resolved.schema?.embedField);
      } catch {
        return false;
      }
    },

    async upsertVectors({ namespace, vectors = [] }) {
      if (!Array.isArray(vectors) || vectors.length === 0) {
        return { upsertedCount: 0 };
      }

      const { host, cfg, mode, schema } = await resolveIndexHost({
        requireSchemaCheck: Boolean(cfgCheckNeedsSchema(getConfig())),
      });

      if (mode === 'document_schema') {
        return upsertDocumentsSchema({ host, cfg, schema, namespace, vectors });
      }

      let upsertedCount = 0;
      for (let i = 0; i < vectors.length; i += DEFAULT_VECTOR_UPSERT_BATCH_SIZE) {
        const batch = vectors.slice(i, i + DEFAULT_VECTOR_UPSERT_BATCH_SIZE);
        try {
          const result = await requestJson(`https://${host}/vectors/upsert`, {
            method: 'POST',
            body: {
              vectors: batch,
              ...(namespace ? { namespace } : {}),
            },
            apiKey: cfg.apiKey,
            apiVersion: cfg.apiVersion,
            timeoutMs: cfg.timeoutMs,
            operation: 'upsert vectors',
          });
          upsertedCount += Number(result?.upsertedCount ?? batch.length);
        } catch (error) {
          if (i === 0 && isDocumentSchemaError(error)) {
            const docSchema = await activateDocumentSchemaMode(cfg, host);
            return upsertDocumentsSchema({ host, cfg, schema: docSchema, namespace, vectors });
          }
          throw error;
        }
      }

      return { upsertedCount };
    },

    async queryVectors({ namespace, vector, queryText = '', topK, filter = null }) {
      const startedAt = Date.now();
      const { host, cfg, mode, schema } = await resolveIndexHost({
        requireSchemaCheck: Boolean(cfgCheckNeedsSchema(getConfig())),
      });
      const requestedTopK = topK ?? cfg.ragTopK ?? 6;

      try {
        let resultMatches;
        if (mode === 'document_schema') {
          resultMatches = await searchDocumentsSchema({
            host,
            cfg,
            schema,
            namespace,
            queryText,
            topK: requestedTopK,
            filter,
          });
        } else {
          const safeTopK = Math.min(20, Math.max(1, Number(requestedTopK) || 6));
          try {
            const result = await requestJson(`https://${host}/query`, {
              method: 'POST',
              body: {
                ...(namespace ? { namespace } : {}),
                vector,
                topK: safeTopK,
                includeMetadata: true,
                includeValues: false,
                ...(filter && Object.keys(filter).length > 0 ? { filter } : {}),
              },
              apiKey: cfg.apiKey,
              apiVersion: cfg.apiVersion,
              timeoutMs: cfg.timeoutMs,
              operation: 'query vectors',
            });

            const matches = Array.isArray(result?.matches) ? result.matches : [];
            resultMatches = matches.map((match) => ({
              id: match.id,
              score: typeof match.score === 'number' ? match.score : null,
              metadata: match.metadata || {},
            }));
          } catch (error) {
            if (isDocumentSchemaError(error)) {
              const docSchema = await activateDocumentSchemaMode(cfg, host);
              resultMatches = await searchDocumentsSchema({
                host,
                cfg,
                schema: docSchema,
                namespace,
                queryText,
                topK: requestedTopK,
                filter,
              });
            } else {
              throw error;
            }
          }
        }

        const latencyMs = Date.now() - startedAt;
        recordQueryTelemetry({ latencyMs, ok: true });
        if (latencyMs > 2500) {
          console.warn(`[Pinecone] Slow retrieval (${latencyMs}ms) for namespace=${namespace || 'default'}`);
        }
        return resultMatches;
      } catch (error) {
        const latencyMs = Date.now() - startedAt;
        recordQueryTelemetry({ latencyMs, ok: false, errorCode: error?.code });
        console.warn(
          `[Pinecone] Retrieval failed (${latencyMs}ms): ${error?.code || error?.message || 'Unknown error'}`
        );
        throw error;
      }
    },

    async fetchDocumentChunks({ namespace, documentId, idPrefix = null, limit = 40 }) {
      const { host, cfg, mode, schema } = await resolveIndexHost({
        requireSchemaCheck: Boolean(cfgCheckNeedsSchema(getConfig())),
      });

      if (mode === 'document_schema') {
        return fetchDocumentChunksSchema({ host, cfg, schema, namespace, documentId, idPrefix, limit });
      }

      try {
        const listedIds = await listVectorIdsByPrefix({
          host,
          cfg,
          namespace,
          prefix: idPrefix || `${documentId}#`,
        });
        const targetIds = listedIds.slice(0, Math.max(1, Math.min(100, Number(limit) || 40)));
        if (targetIds.length === 0) return [];

        const fetchedChunks = [];
        for (let i = 0; i < targetIds.length; i += DEFAULT_FETCH_BATCH_SIZE) {
          const batch = targetIds.slice(i, i + DEFAULT_FETCH_BATCH_SIZE);
          const params = new URLSearchParams();
          if (namespace) params.set('namespace', namespace);
          for (const id of batch) params.append('ids', id);

          const res = await requestJson(`https://${host}/vectors/fetch?${params.toString()}`, {
            method: 'GET',
            apiKey: cfg.apiKey,
            apiVersion: cfg.apiVersion,
            timeoutMs: cfg.timeoutMs,
            operation: 'fetch document chunks',
          });

          const vectorsMap = res?.vectors && typeof res.vectors === 'object' ? res.vectors : {};
          for (const id of batch) {
            const record = vectorsMap[id];
            if (!record?.metadata) continue;
            fetchedChunks.push({
              chunk_index: Number(record.metadata.chunk_index ?? 0),
              page_number: Number(record.metadata.page_number ?? 1),
              content: String(record.metadata.content || ''),
            });
          }
        }

        return fetchedChunks.sort((a, b) => a.chunk_index - b.chunk_index);
      } catch (error) {
        if (isDocumentSchemaError(error)) {
          const docSchema = await activateDocumentSchemaMode(cfg, host);
          return fetchDocumentChunksSchema({
            host,
            cfg,
            schema: docSchema,
            namespace,
            documentId,
            idPrefix,
            limit,
          });
        }
        throw error;
      }
    },

    async deleteDocumentVectors({ namespace, userId, documentId, vectorIds = null }) {
      const { host, cfg, mode } = await resolveIndexHost({
        requireSchemaCheck: Boolean(cfgCheckNeedsSchema(getConfig())),
      });

      if (mode === 'document_schema') {
        return deleteDocumentsSchema({ host, cfg, namespace, userId, documentId, vectorIds });
      }

      if (Array.isArray(vectorIds) && vectorIds.length > 0) {
        try {
          await deleteVectorIds({ host, cfg, namespace, ids: vectorIds });
          return { deletedBy: 'ids', count: vectorIds.length };
        } catch (error) {
          if (isDocumentSchemaError(error)) {
            await activateDocumentSchemaMode(cfg, host);
            return deleteDocumentsSchema({ host, cfg, namespace, userId, documentId, vectorIds });
          }
          throw error;
        }
      }

      const filter = userId
        ? {
            $and: [
              { user_id: { $eq: userId } },
              { document_id: { $eq: documentId } },
            ],
          }
        : { document_id: { $eq: documentId } };

      try {
        await requestJson(`https://${host}/vectors/delete`, {
          method: 'POST',
          body: {
            ...(namespace ? { namespace } : {}),
            filter,
          },
          apiKey: cfg.apiKey,
          apiVersion: cfg.apiVersion,
          timeoutMs: cfg.timeoutMs,
          operation: 'delete vectors by filter',
        });
        return { deletedBy: 'filter' };
      } catch (error) {
        if (isDocumentSchemaError(error)) {
          await activateDocumentSchemaMode(cfg, host);
          return deleteDocumentsSchema({ host, cfg, namespace, userId, documentId, vectorIds });
        }
        if (error instanceof AiServiceError && error.code === 'PINECONE_INVALID_REQUEST') {
          const ids = await listVectorIdsByPrefix({
            host,
            cfg,
            namespace,
            prefix: `${documentId}#`,
          });
          if (ids.length > 0) {
            await deleteVectorIds({ host, cfg, namespace, ids });
          }
          return { deletedBy: 'prefix_ids', count: ids.length };
        }
        throw error;
      }
    },

    async checkConnectivity() {
      const startedAt = Date.now();
      const status = this.getStatus();
      if (!status.configured) {
        return {
          reachable: false,
          latencyMs: Date.now() - startedAt,
          errorCode: 'VECTOR_DB_NOT_CONFIGURED',
          ...status,
        };
      }

      try {
        const currentCfg = requireConfigured();
        const { host, cfg, mode, schema } = await resolveIndexHost({
          requireSchemaCheck: currentCfg.apiVersion >= DOCUMENTS_MIN_API_VERSION,
        });
        const stats = await requestJson(`https://${host}/describe_index_stats`, {
          method: 'POST',
          body: {},
          apiKey: cfg.apiKey,
          apiVersion: cfg.apiVersion,
          timeoutMs: cfg.timeoutMs,
          operation: 'describe index stats',
        });

        const reportedDimension = stats?.dimension ?? schema?.dimension ?? cfg.expectedDimensions;
        if (
          mode !== 'document_schema' &&
          typeof stats?.dimension === 'number' &&
          stats.dimension !== cfg.expectedDimensions
        ) {
          return {
            reachable: false,
            latencyMs: Date.now() - startedAt,
            errorCode: 'PINECONE_DIMENSION_MISMATCH',
            dimension: stats.dimension,
            expectedDimensions: cfg.expectedDimensions,
            ...this.getStatus(),
          };
        }

        return {
          reachable: true,
          latencyMs: Date.now() - startedAt,
          dimension: reportedDimension,
          totalVectorCount: stats?.totalVectorCount ?? 0,
          ...this.getStatus(),
        };
      } catch (error) {
        return {
          reachable: false,
          latencyMs: Date.now() - startedAt,
          errorCode: error?.code || 'PINECONE_UNREACHABLE',
          ...this.getStatus(),
        };
      }
    },
  };
}

function cfgCheckNeedsSchema(cfg) {
  return String(cfg?.apiVersion || '').trim() >= DOCUMENTS_MIN_API_VERSION;
}

export const pineconeService = createPineconeService();
