import assert from 'node:assert/strict';
import test from 'node:test';
import { createKnowledgeService } from '../src/services/memory/knowledgeService.js';
import { createDocumentService } from '../src/services/pdf/documentService.js';
import { createPineconeService } from '../src/services/vector/pineconeService.js';

function createJsonResponse(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async json() {
      return body;
    },
  };
}

test('createPineconeService fails cleanly with 503 VECTOR_DB_NOT_CONFIGURED when env vars are missing', async () => {
  const pinecone = createPineconeService({
    getConfig: () => ({
      apiKey: '',
      indexName: '',
      indexHost: '',
      expectedDimensions: 768,
    }),
  });

  assert.equal(pinecone.isConfigured(), false);
  await assert.rejects(
    () =>
      pinecone.queryVectors({
        namespace: 'user_u1',
        vector: [0.1, 0.2],
      }),
    (err) => err.code === 'VECTOR_DB_NOT_CONFIGURED' && err.statusCode === 503
  );

  const connectivity = await pinecone.checkConnectivity();
  assert.equal(connectivity.reachable, false);
  assert.equal(connectivity.errorCode, 'VECTOR_DB_NOT_CONFIGURED');
});

test('createPineconeService resolves & caches index host from control plane, batches upserts, and queries vectors', async () => {
  const calls = [];
  const pinecone = createPineconeService({
    getConfig: () => ({
      apiKey: 'pcsk_secret_test_key',
      indexName: 'nexa-docs',
      indexHost: '',
      namespacePrefix: 'user',
      apiVersion: '2025-04',
      timeoutMs: 10000,
      expectedDimensions: 768,
    }),
    fetchImpl: async (url, init) => {
      calls.push({ url, method: init.method, headers: init.headers, body: init.body });

      if (url === 'https://api.pinecone.io/indexes/nexa-docs') {
        return createJsonResponse(200, {
          name: 'nexa-docs',
          dimension: 768,
          metric: 'cosine',
          host: 'nexa-docs-abc123.svc.aped-4627-b74a.pinecone.io',
        });
      }

      if (url === 'https://nexa-docs-abc123.svc.aped-4627-b74a.pinecone.io/vectors/upsert') {
        const parsed = JSON.parse(init.body);
        return createJsonResponse(200, { upsertedCount: parsed.vectors.length });
      }

      if (url === 'https://nexa-docs-abc123.svc.aped-4627-b74a.pinecone.io/query') {
        return createJsonResponse(200, {
          matches: [
            {
              id: 'doc-1#0000',
              score: 0.91,
              metadata: {
                user_id: 'u1',
                document_id: 'doc-1',
                page_number: 1,
                chunk_index: 0,
                content: 'Pinecone hybrid RAG stores vectors efficiently.',
              },
            },
          ],
        });
      }

      throw new Error(`Unexpected URL ${url}`);
    },
  });

  assert.equal(pinecone.getNamespaceForUser('u1'), 'user_u1');

  // 125 vectors -> batched into 100 + 25 upserts; host describe called only once!
  const vectors = Array.from({ length: 125 }, (_, i) => ({
    id: `doc-1#${String(i).padStart(4, '0')}`,
    values: [0.01 * i, 0.02],
    metadata: { document_id: 'doc-1', user_id: 'u1', chunk_index: i },
  }));

  const upsertRes = await pinecone.upsertVectors({ namespace: 'user_u1', vectors });
  assert.equal(upsertRes.upsertedCount, 125);

  const matches = await pinecone.queryVectors({
    namespace: 'user_u1',
    vector: [0.2, 0.3],
    topK: 4,
    filter: { user_id: { $eq: 'u1' }, document_id: { $eq: 'doc-1' } },
  });

  assert.equal(matches.length, 1);
  assert.equal(matches[0].metadata.page_number, 1);

  const describeCalls = calls.filter((c) => c.url.includes('/indexes/nexa-docs'));
  assert.equal(describeCalls.length, 1);
  assert.equal(describeCalls[0].headers['Api-Key'], 'pcsk_secret_test_key');
  assert.equal(describeCalls[0].headers['X-Pinecone-Api-Version'], '2025-04');

  const upsertCalls = calls.filter((c) => c.url.endsWith('/vectors/upsert'));
  assert.equal(upsertCalls.length, 2);
  assert.equal(JSON.parse(upsertCalls[0].body).vectors.length, 100);
  assert.equal(JSON.parse(upsertCalls[1].body).vectors.length, 25);

  const queryCall = calls.find((c) => c.url.endsWith('/query'));
  const queryBody = JSON.parse(queryCall.body);
  assert.equal(queryBody.topK, 4);
  assert.equal(queryBody.includeMetadata, true);
  assert.equal(queryBody.includeValues, false);
});

test('createPineconeService detects dimension mismatch and normalizes direct host URLs', async () => {
  const wrongDim = createPineconeService({
    getConfig: () => ({
      apiKey: 'pcsk_test',
      indexName: 'wrong-dim',
      expectedDimensions: 768,
    }),
    fetchImpl: async () =>
      createJsonResponse(200, {
        name: 'wrong-dim',
        dimension: 1536,
        host: 'wrong-dim.svc.pinecone.io',
      }),
  });

  await assert.rejects(
    () => wrongDim.queryVectors({ namespace: 'user_1', vector: [0.1] }),
    (err) => err.code === 'PINECONE_DIMENSION_MISMATCH'
  );

  let calledUrl = '';
  const directHost = createPineconeService({
    getConfig: () => ({
      apiKey: 'pcsk_test',
      indexHost: 'https://direct-host.svc.pinecone.io/',
      expectedDimensions: 768,
    }),
    fetchImpl: async (url) => {
      calledUrl = url;
      return createJsonResponse(200, { dimension: 768, totalVectorCount: 42 });
    },
  });

  const probe = await directHost.checkConnectivity();
  assert.equal(probe.reachable, true);
  assert.equal(probe.totalVectorCount, 42);
  assert.equal(calledUrl, 'https://direct-host.svc.pinecone.io/describe_index_stats');
});

test('createPineconeService falls back to paginated prefix list + ID delete when filter delete is unsupported', async () => {
  const calls = [];
  const pinecone = createPineconeService({
    getConfig: () => ({
      apiKey: 'pcsk_test',
      indexHost: 'starter-host.svc.pinecone.io',
      expectedDimensions: 768,
    }),
    fetchImpl: async (url, init) => {
      calls.push({ url, method: init.method, body: init.body ? JSON.parse(init.body) : null });

      if (url.endsWith('/vectors/delete') && calls.length === 1) {
        return createJsonResponse(400, {
          message: 'Metadata filter delete is not supported for this index type.',
        });
      }

      if (url.includes('/vectors/list') && !url.includes('paginationToken=page2')) {
        return createJsonResponse(200, {
          vectors: [{ id: 'doc-9#0000' }, { id: 'doc-9#0001' }],
          pagination: { next: 'page2' },
        });
      }

      if (url.includes('/vectors/list') && url.includes('paginationToken=page2')) {
        return createJsonResponse(200, {
          vectors: [{ id: 'doc-9#0002' }],
        });
      }

      if (url.endsWith('/vectors/delete')) {
        return createJsonResponse(200, {});
      }

      throw new Error(`Unexpected call ${url}`);
    },
  });

  const res = await pinecone.deleteDocumentVectors({
    namespace: 'user_u1',
    userId: 'u1',
    documentId: 'doc-9',
  });

  assert.equal(res.deletedBy, 'prefix_ids');
  assert.equal(res.count, 3);
  const idDeleteCall = calls[calls.length - 1];
  assert.deepEqual(idDeleteCall.body.ids, ['doc-9#0000', 'doc-9#0001', 'doc-9#0002']);
});

test('documentService rolls back Pinecone vectors on DB chunk insert failure and falls back to Pinecone for summaries', async () => {
  const deletedRollbacks = [];
  let storageRemoved = [];
  let documentsDeleted = 0;

  const docService = createDocumentService({
    extractPdf: async () => ({
      pageCount: 1,
      metadata: { title: 'Test' },
      pages: [{ pageNumber: 1, text: 'Pinecone vector persistence test text content.' }],
    }),
    ai: {
      async embedTexts({ texts }) {
        return texts.map(() => new Array(768).fill(0.05));
      },
      async generateText() {
        return {
          provider: 'mock',
          model: 'mock-model',
          text: JSON.stringify({ summary: 'Fetched from Pinecone metadata.', topics: ['Pinecone'] }),
          usage: { promptTokens: 5, completionTokens: 5, totalTokens: 10 },
        };
      },
    },
    vectorDb: {
      isConfigured: () => true,
      getNamespaceForUser: (uid) => `user_${uid}`,
      async upsertVectors() {
        return { upsertedCount: 1 };
      },
      async deleteDocumentVectors(args) {
        deletedRollbacks.push(args);
      },
      async fetchDocumentChunks({ documentId }) {
        return [
          {
            chunk_index: 0,
            page_number: 1,
            content: `Chunk for ${documentId} loaded from Pinecone fetch.`,
          },
        ];
      },
    },
    getDb: () => ({
      storage: {
        from: () => ({
          async upload(path) {
            return { data: { path }, error: null };
          },
          async remove(paths) {
            storageRemoved = paths;
            return { data: paths, error: null };
          },
        }),
      },
      from(table) {
        if (table === 'documents') {
          return {
            insert: () => ({
              select: () => ({
                single: async () => ({
                  data: { id: 'doc-123', file_name: 'test.pdf', summary: null },
                  error: null,
                }),
              }),
            }),
            delete: () => ({
              eq: () => ({
                eq: async () => {
                  documentsDeleted += 1;
                  return { error: null };
                },
              }),
            }),
            select: () => {
              const chain = {
                eq: () => chain,
                maybeSingle: async () => ({
                  data: {
                    id: '11111111-1111-4111-8111-111111111111',
                    user_id: 'u1',
                    file_name: 'test.pdf',
                    summary: null,
                    key_topics: [],
                  },
                  error: null,
                }),
              };
              return chain;
            },
            update: () => {
              const chain = {
                eq: () => chain,
                select: () => ({
                  single: async () => ({
                    data: {
                      id: '11111111-1111-4111-8111-111111111111',
                      summary: 'Fetched from Pinecone metadata.',
                      key_topics: ['Pinecone'],
                    },
                    error: null,
                  }),
                }),
              };
              return chain;
            },
          };
        }

        if (table === 'document_chunks') {
          return {
            insert: async () => ({ error: { message: 'Simulated DB chunk insert error' } }),
            select: () => {
              const chain = {
                eq: () => chain,
                order: () => ({
                  limit: async () => ({ data: [], error: null }),
                }),
              };
              return chain;
            },
          };
        }

        throw new Error(`Unexpected table ${table}`);
      },
    }),
  });

  await assert.rejects(
    () =>
      docService.uploadDocument({
        userId: 'u1',
        accessToken: 'tok',
        file: {
          buffer: Buffer.from('%PDF-1.4\n...', 'ascii'),
          size: 16,
          originalname: 'test.pdf',
          mimetype: 'application/pdf',
        },
      }),
    (err) => err.code === 'CHUNK_INSERT_FAILED'
  );

  assert.equal(deletedRollbacks.length, 1);
  assert.equal(deletedRollbacks[0].vectorIds.length, 1);
  assert.equal(documentsDeleted, 1);
  assert.equal(storageRemoved.length, 1);

  const summary = await docService.summarizeDocument({
    userId: 'u1',
    accessToken: 'tok',
    documentId: '11111111-1111-4111-8111-111111111111',
  });
  assert.equal(summary.summary, 'Fetched from Pinecone metadata.');
});

test('createPineconeService supports 2026-07 Document Schema API upsert, search, fetch, and delete plus auto-fallback', async () => {
  const calls = [];
  const pinecone = createPineconeService({
    getConfig: () => ({
      apiKey: 'pcsk_doc_schema_key',
      indexName: 'chat',
      indexHost: 'chat-host.svc.pinecone.io',
      namespacePrefix: 'user',
      apiVersion: '2026-07',
      timeoutMs: 10000,
      expectedDimensions: 1024,
    }),
    fetchImpl: async (url, init) => {
      const body = init.body ? JSON.parse(init.body) : null;
      calls.push({ url, method: init.method, headers: init.headers, body });

      if (url === 'https://api.pinecone.io/indexes/chat') {
        return createJsonResponse(200, {
          name: 'chat',
          host: 'chat-host.svc.pinecone.io',
          schema: {
            fields: {
              chunk_text: {
                type: 'string',
                embed: { model: 'llama-text-embed-v2', dimension: 1024, metric: 'cosine' },
              },
              title: { type: 'string' },
            },
          },
        });
      }

      if (url === 'https://chat-host.svc.pinecone.io/namespaces/user_u1/documents/upsert') {
        return createJsonResponse(202, { upserted_count: body.documents.length });
      }

      if (url === 'https://chat-host.svc.pinecone.io/namespaces/user_u1/documents/search') {
        return createJsonResponse(200, {
          matches: [
            {
              _id: 'doc-7#0000',
              _score: 0.88,
              chunk_text: 'Document schema stores integrated embeddings in Pinecone.',
              document_id: 'doc-7',
              user_id: 'u1',
              chunk_index: 0,
              page_number: 2,
              file_name: 'notes.pdf',
              title: 'Notes',
            },
          ],
        });
      }

      if (url === 'https://chat-host.svc.pinecone.io/namespaces/user_u1/documents/list') {
        return createJsonResponse(200, { documents: [{ _id: 'doc-7#0000' }] });
      }

      if (url === 'https://chat-host.svc.pinecone.io/namespaces/user_u1/documents/fetch') {
        return createJsonResponse(200, {
          documents: {
            'doc-7#0000': {
              _id: 'doc-7#0000',
              chunk_index: 0,
              page_number: 2,
              chunk_text: 'Document schema stores integrated embeddings in Pinecone.',
            },
          },
        });
      }

      if (url === 'https://chat-host.svc.pinecone.io/namespaces/user_u1/documents/delete') {
        return createJsonResponse(202, { matched_records: 1 });
      }

      throw new Error(`Unexpected URL ${url}`);
    },
  });

  assert.equal(await pinecone.usesIntegratedEmbeddings(), true);

  const upsertRes = await pinecone.upsertVectors({
    namespace: 'user_u1',
    vectors: [
      {
        id: 'doc-7#0000',
        values: [],
        metadata: {
          user_id: 'u1',
          document_id: 'doc-7',
          chunk_index: 0,
          page_number: 2,
          file_name: 'notes.pdf',
          title: 'Notes',
          content: 'Document schema stores integrated embeddings in Pinecone.',
        },
      },
    ],
  });
  assert.equal(upsertRes.upsertedCount, 1);

  const matches = await pinecone.queryVectors({
    namespace: 'user_u1',
    queryText: 'Where are integrated embeddings stored?',
    topK: 3,
    filter: { user_id: { $eq: 'u1' }, document_id: { $eq: 'doc-7' } },
  });
  assert.equal(matches.length, 1);
  assert.equal(matches[0].id, 'doc-7#0000');
  assert.equal(matches[0].metadata.page_number, 2);
  assert.match(matches[0].metadata.content, /Document schema/);

  const fetched = await pinecone.fetchDocumentChunks({
    namespace: 'user_u1',
    documentId: 'doc-7',
  });
  assert.equal(fetched.length, 1);
  assert.equal(fetched[0].page_number, 2);

  const del = await pinecone.deleteDocumentVectors({
    namespace: 'user_u1',
    userId: 'u1',
    documentId: 'doc-7',
  });
  assert.equal(del.deletedBy, 'filter');

  const searchCall = calls.find((c) => c.url.endsWith('/documents/search'));
  assert.equal(searchCall.headers['X-Pinecone-Api-Version'], '2026-07');
  assert.equal(searchCall.body.score_by[0].type, 'embed');
  assert.deepEqual(searchCall.body.score_by[0].fields, ['chunk_text']);
});

test('createPineconeService records retrieval latency/error metrics and createKnowledgeService filters by configurable minScore & topK', async () => {
  let shouldFailNext = false;
  let capturedTopK = null;

  const pinecone = createPineconeService({
    getConfig: () => ({
      apiKey: 'pcsk_test_telemetry',
      indexName: 'nexa-metrics',
      indexHost: 'nexa-metrics-123.svc.aped.pinecone.io',
      namespacePrefix: 'user',
      apiVersion: '2025-04',
      timeoutMs: 5000,
      expectedDimensions: 768,
      ragTopK: 7,
      minScore: 0.45,
    }),
    fetchImpl: async (url, init) => {
      if (url.endsWith('/query')) {
        const parsed = JSON.parse(init.body);
        capturedTopK = parsed.topK;
        if (shouldFailNext) {
          return createJsonResponse(500, { message: 'Temporary Pinecone 500' });
        }
        return createJsonResponse(200, {
          matches: [
            {
              id: 'snip-1#0000',
              score: 0.88,
              metadata: { user_id: 'u1', document_id: '11111111-1111-4111-8111-111111111111', title: 'High Match', content: 'Strong match snippet', chunk_index: 0 },
            },
            {
              id: 'snip-2#0000',
              score: 0.15,
              metadata: { user_id: 'u1', document_id: '22222222-2222-4222-8222-222222222222', title: 'Weak Match', content: 'Below threshold snippet', chunk_index: 0 },
            },
          ],
        });
      }
      throw new Error(`Unexpected URL ${url}`);
    },
  });

  const knowledge = createKnowledgeService({
    getDb: () => ({
      from() {
        return {
          select() { return this; },
          eq() { return this; },
          async order() {
            return {
              data: [
                { id: '11111111-1111-4111-8111-111111111111', file_name: 'High Match', mime_type: 'text/markdown', summary: 'Strong', key_topics: [], created_at: '2026-12-24T00:00:00Z', updated_at: '2026-12-24T00:00:00Z' },
                { id: '22222222-2222-4222-8222-222222222222', file_name: 'Weak Match', mime_type: 'text/markdown', summary: 'Weak', key_topics: [], created_at: '2026-12-24T00:00:00Z', updated_at: '2026-12-24T00:00:00Z' },
              ],
              error: null,
            };
          },
        };
      },
    }),
    ai: {
      async embedTexts() {
        return [[0.1, 0.2, 0.3]];
      },
    },
    vectorDb: pinecone,
    defaultTopK: 7,
    defaultMinScore: 0.45,
  });

  const filtered = await knowledge.searchKnowledgeForChat({
    userId: 'u1',
    accessToken: 'tok',
    queryText: 'High signal knowledge?',
  });

  assert.equal(capturedTopK, 7);
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].title, 'High Match');

  shouldFailNext = true;
  const degraded = await knowledge.searchKnowledgeForChat({
    userId: 'u1',
    accessToken: 'tok',
    queryText: 'Query during outage?',
  });
  assert.deepEqual(degraded, []);

  const stats = pinecone.getStatus().retrievalMetrics;
  assert.equal(stats.queriesTotal, 2);
  assert.equal(stats.queriesSucceeded, 1);
  assert.equal(stats.queriesFailed, 1);
  assert.equal(typeof stats.lastLatencyMs, 'number');
  assert.ok(stats.lastErrorCode);
});

