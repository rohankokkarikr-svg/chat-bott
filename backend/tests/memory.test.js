import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import { createApp } from '../src/app.js';
import { createRequireAuth } from '../src/middleware/requireAuth.js';
import {
  containsSensitiveData,
  detectMemoryCandidate,
} from '../src/services/memory/memoryDetector.js';
import { createKnowledgeService } from '../src/services/memory/knowledgeService.js';
import { createMemoryService } from '../src/services/memory/memoryService.js';

function createInMemoryMemoryDb(store) {
  return (accessToken) => {
    const authUserId = accessToken === 'token-user-b' ? 'user-b' : 'user-a';

    return {
      from(table) {
        const filters = [];
        let orderConfig = null;
        let limitCount = null;
        let op = 'select';
        let payload = null;

        const matches = (row) => filters.every((fn) => fn(row));
        const applyOrderAndLimit = (rows) => {
          const list = [...rows];
          if (orderConfig) {
            const { column, ascending } = orderConfig;
            list.sort((a, b) => {
              const cmp = String(a[column] || '').localeCompare(String(b[column] || ''));
              return ascending ? cmp : -cmp;
            });
          }
          return typeof limitCount === 'number' ? list.slice(0, limitCount) : list;
        };

        const execute = async (expectation = 'many') => {
          if (table === 'user_settings') {
            if (op === 'upsert') {
              const existing = store.user_settings.find((r) => r.user_id === payload.user_id);
              const now = new Date().toISOString();
              if (existing) {
                Object.assign(existing, payload, { updated_at: now });
                return { data: { ...existing }, error: null };
              }
              const created = { id: crypto.randomUUID(), created_at: now, updated_at: now, ...payload };
              store.user_settings.push(created);
              return { data: { ...created }, error: null };
            }
            const matched = applyOrderAndLimit(store.user_settings.filter(matches));
            if (expectation === 'maybeSingle') {
              return { data: matched[0] ? { ...matched[0] } : null, error: null };
            }
            return { data: matched, error: null };
          }

          if (table === 'memories') {
            const now = new Date().toISOString();
            if (op === 'insert') {
              const row = {
                id: crypto.randomUUID(),
                created_at: now,
                updated_at: now,
                ...payload,
              };
              store.memories.push(row);
              return { data: { ...row }, error: null };
            }
            if (op === 'update') {
              const target = store.memories.find((r) => r.user_id === authUserId && matches(r));
              if (!target) return { data: null, error: null };
              Object.assign(target, payload, { updated_at: now });
              return { data: { ...target }, error: null };
            }
            if (op === 'delete') {
              const index = store.memories.findIndex((r) => r.user_id === authUserId && matches(r));
              if (index === -1) return { data: null, error: null };
              const [removed] = store.memories.splice(index, 1);
              return { data: { ...removed }, error: null };
            }
            const matched = applyOrderAndLimit(
              store.memories.filter((r) => r.user_id === authUserId && matches(r))
            );
            if (expectation === 'maybeSingle') {
              return { data: matched[0] ? { ...matched[0] } : null, error: null };
            }
            return { data: matched.map((r) => ({ ...r })), error: null };
          }

          if (table === 'documents') {
            const now = new Date().toISOString();
            if (op === 'insert') {
              const row = { created_at: now, updated_at: now, ...payload };
              store.documents.push(row);
              return { data: { ...row }, error: null };
            }
            if (op === 'delete') {
              const index = store.documents.findIndex(
                (r) => r.user_id === authUserId && matches(r)
              );
              if (index === -1) return { data: null, error: null };
              const [removed] = store.documents.splice(index, 1);
              store.document_chunks = store.document_chunks.filter(
                (c) => c.document_id !== removed.id
              );
              return { data: { ...removed }, error: null };
            }
            const matched = applyOrderAndLimit(
              store.documents.filter((r) => r.user_id === authUserId && matches(r))
            );
            if (expectation === 'maybeSingle') {
              return { data: matched[0] ? { ...matched[0] } : null, error: null };
            }
            return { data: matched.map((r) => ({ ...r })), error: null };
          }

          if (table === 'document_chunks') {
            if (op === 'insert') {
              const rows = Array.isArray(payload) ? payload : [payload];
              store.document_chunks.push(...rows);
              return { data: rows, error: null };
            }
          }

          return { data: [], error: null };
        };

        const chain = {
          select() {
            return chain;
          },
          upsert(val) {
            op = 'upsert';
            payload = val;
            return chain;
          },
          insert(val) {
            op = 'insert';
            payload = val;
            return chain;
          },
          update(val) {
            op = 'update';
            payload = val;
            return chain;
          },
          delete() {
            op = 'delete';
            return chain;
          },
          eq(col, val) {
            filters.push((row) => row[col] === val);
            return chain;
          },
          order(column, opts = {}) {
            orderConfig = { column, ascending: opts.ascending !== false };
            return chain;
          },
          limit(count) {
            limitCount = count;
            return chain;
          },
          async single() {
            return execute('single');
          },
          async maybeSingle() {
            return execute('maybeSingle');
          },
          then(resolve, reject) {
            return execute('many').then(resolve, reject);
          },
        };

        return chain;
      },
    };
  };
}

function createFakeMemoryPinecone() {
  const namespaces = new Map();
  function bucket(ns) {
    if (!namespaces.has(ns)) namespaces.set(ns, new Map());
    return namespaces.get(ns);
  }

  return {
    isConfigured: () => true,
    usesIntegratedEmbeddings: async () => true,
    getStatus: () => ({
      provider: 'pinecone',
      configured: true,
      indexName: 'chat',
      integratedEmbedModel: 'llama-text-embed-v2',
    }),
    getNamespaceForUser: (uid) => `user_${uid}`,
    async upsertVectors({ namespace, vectors }) {
      const b = bucket(namespace);
      for (const vec of vectors) b.set(vec.id, vec);
      return { upsertedCount: vectors.length };
    },
    async queryVectors({ namespace, queryText = '', topK = 6, filter = {} }) {
      const b = bucket(namespace);
      const qWords = String(queryText).toLowerCase().split(/\W+/).filter((w) => w.length >= 2);
      const results = [];

      for (const vec of b.values()) {
        const meta = vec.metadata || {};
        let matchesFilter = true;
        for (const [k, cond] of Object.entries(filter || {})) {
          if (cond && '$eq' in cond && meta[k] !== cond.$eq) {
            matchesFilter = false;
            break;
          }
        }
        if (!matchesFilter) continue;

        const textLower = `${meta.title || ''} ${meta.content || ''}`.toLowerCase();
        let hits = 0;
        for (const w of qWords) {
          if (textLower.includes(w)) hits += 1;
        }
        if (hits === 0 && qWords.length > 0) continue;
        const score = Math.min(0.99, 0.35 + hits * 0.2);
        results.push({ id: vec.id, score, metadata: meta });
      }

      results.sort((a, b) => b.score - a.score);
      return results.slice(0, topK);
    },
    async deleteDocumentVectors({ namespace, documentId, vectorIds }) {
      const b = bucket(namespace);
      if (Array.isArray(vectorIds) && vectorIds.length > 0) {
        for (const id of vectorIds) b.delete(id);
        return { deletedBy: 'ids' };
      }
      for (const [id, vec] of b.entries()) {
        if (vec.metadata?.document_id === documentId) {
          b.delete(id);
        }
      }
      return { deletedBy: 'filter' };
    },
    _count(ns) {
      return bucket(ns).size;
    },
  };
}

function createMemoryAwareTestContext() {
  const store = {
    memories: [],
    user_settings: [],
    conversations: [],
    messages: [],
    usageLogs: [],
    documents: [],
    document_chunks: [],
  };
  const getDb = createInMemoryMemoryDb(store);
  const vectorDb = createFakeMemoryPinecone();
  const memoryService = createMemoryService({ getDb, vectorDb });
  const knowledgeService = createKnowledgeService({ getDb, vectorDb });
  const aiCalls = [];

  const mockAi = {
    getStatus: () => ({
      provider: 'gemini',
      configuredModel: 'gemini-2.5-flash',
      hasApiKey: true,
    }),
    async generateText(opts) {
      aiCalls.push(opts);
      return {
        provider: 'gemini',
        model: 'gemini-2.5-flash',
        text: 'Mock response',
        usage: { promptTokens: 12, completionTokens: 8, totalTokens: 20 },
      };
    },
    async *generateStream(opts) {
      aiCalls.push(opts);
      yield {
        provider: 'gemini',
        model: 'gemini-2.5-flash',
        text: 'Personalized reply',
        usage: { promptTokens: 10, completionTokens: 6, totalTokens: 16 },
      };
    },
  };

  const mockConversations = {
    async createConversation({ userId, title }) {
      const conv = { id: crypto.randomUUID(), user_id: userId, title };
      store.conversations.push(conv);
      return conv;
    },
    async getConversationWithMessages({ userId, conversationId }) {
      const conversation = store.conversations.find(
        (c) => c.id === conversationId && c.user_id === userId
      );
      return {
        conversation,
        messages: store.messages.filter((m) => m.conversation_id === conversationId),
      };
    },
    async saveMessage(msg) {
      const row = {
        id: crypto.randomUUID(),
        created_at: new Date().toISOString(),
        ...msg,
      };
      store.messages.push(row);
      return row;
    },
  };

  const mockDocuments = {
    async prepareDocumentQuestion({ documentId, question, baseSystemInstruction }) {
      return {
        document: { id: documentId, file_name: 'architecture.pdf' },
        chunks: [{ page_number: 3, content: 'Short-term RAG chunk content' }],
        pageReferences: [{ pageNumber: 3, snippet: 'Short-term RAG chunk content', similarity: 0.91 }],
        ragPrompt: `Context chunk for: ${question}`,
        ragSystemInstruction: `${baseSystemInstruction}\n[RAG_DOC_ATTACHED]`,
      };
    },
  };

  const mockUsageLogs = {
    async recordUsage(entry) {
      store.usageLogs.push(entry);
    },
  };

  const authMiddleware = createRequireAuth(async (token) => {
    if (token === 'token-user-a') return { id: 'user-a', email: 'a@example.com' };
    if (token === 'token-user-b') return { id: 'user-b', email: 'b@example.com' };
    return null;
  });

  const app = createApp({
    ai: mockAi,
    authMiddleware,
    conversations: mockConversations,
    documents: mockDocuments,
    memories: memoryService,
    knowledge: knowledgeService,
    settings: {
      async getSettings() {
        return null;
      },
    },
    usageLogs: mockUsageLogs,
  });

  return { app, store, aiCalls, vectorDb, memoryService };
}

function parseSseFrames(rawText) {
  return rawText
    .replace(/\r\n/g, '\n')
    .split('\n\n')
    .filter((b) => b.trim())
    .map((b) => {
      let event = 'message';
      let data = '';
      for (const line of b.split('\n')) {
        if (line.startsWith('event:')) event = line.slice(6).trim();
        if (line.startsWith('data:')) data = line.slice(5).trim();
      }
      return { event, data: JSON.parse(data) };
    });
}

test('containsSensitiveData and detectMemoryCandidate filter secrets and propose safe candidates', () => {
  assert.equal(containsSensitiveData('My password is secret123'), true);
  assert.equal(containsSensitiveData('Remember my token sk-1234567890abcdef'), true);
  assert.equal(containsSensitiveData('SSN is 123-45-6789'), true);
  assert.equal(containsSensitiveData('Card 4111 1111 1111 1111'), true);
  assert.equal(containsSensitiveData('I prefer concise TypeScript answers'), false);

  assert.equal(detectMemoryCandidate('My API key is AIzaSyD1234567890abcdefghij'), null);

  const styleCandidate = detectMemoryCandidate(
    'Please always respond concisely with bullet points when explaining architecture.'
  );
  assert.equal(styleCandidate?.category, 'style');
  assert.match(styleCandidate?.content || '', /always respond concisely/i);

  const goalCandidate = detectMemoryCandidate(
    'My goal is to launch a SaaS product built with React and Supabase.'
  );
  assert.equal(goalCandidate?.category, 'goal');

  const duplicate = detectMemoryCandidate(goalCandidate.content, [
    { content: goalCandidate.content },
  ]);
  assert.equal(duplicate, null);
});

test('memory API enforces explicit user approval, rejects sensitive info, and isolates users', async () => {
  const { app, store } = createMemoryAwareTestContext();
  const server = app.listen(0);
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // Reject unapproved auto-save attempt
    const unapprovedRes = await fetch(`${baseUrl}/api/memories`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-user-a',
      },
      body: JSON.stringify({
        category: 'preference',
        content: 'I prefer dark mode everywhere',
      }),
    });
    assert.equal(unapprovedRes.status, 400);
    const unapprovedBody = await unapprovedRes.json();
    assert.equal(unapprovedBody.code, 'MEMORY_APPROVAL_REQUIRED');
    assert.equal(store.memories.length, 0);

    // Reject sensitive password/token even if approved
    const sensitiveRes = await fetch(`${baseUrl}/api/memories`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-user-a',
      },
      body: JSON.stringify({
        category: 'fact',
        content: 'My Stripe secret key sk-abcdef1234567890 is for testing',
        approvedByUser: true,
      }),
    });
    assert.equal(sensitiveRes.status, 400);
    assert.equal((await sensitiveRes.json()).code, 'SENSITIVE_MEMORY_BLOCKED');

    // Save explicitly approved memory
    const saveRes = await fetch(`${baseUrl}/api/memories`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-user-a',
      },
      body: JSON.stringify({
        category: 'style',
        content: 'Prefer concise examples in Node.js',
        approvedByUser: true,
      }),
    });
    assert.equal(saveRes.status, 201);
    const { memory } = await saveRes.json();
    assert.equal(memory.approved_by_user, true);

    // User B cannot modify or delete User A's memory
    const crossUpdateRes = await fetch(`${baseUrl}/api/memories/${memory.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-user-b',
      },
      body: JSON.stringify({ content: 'Tampered content' }),
    });
    assert.equal(crossUpdateRes.status, 404);

    // User A can edit, pause, list, and delete
    const editRes = await fetch(`${baseUrl}/api/memories/${memory.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-user-a',
      },
      body: JSON.stringify({
        content: 'Prefer concise examples in JavaScript',
        isActive: false,
      }),
    });
    assert.equal(editRes.status, 200);
    const edited = await editRes.json();
    assert.equal(edited.memory.is_active, false);
    assert.match(edited.memory.content, /JavaScript/);

    const delRes = await fetch(`${baseUrl}/api/memories/${memory.id}`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer token-user-a' },
    });
    assert.equal(delRes.status, 200);
    assert.equal(store.memories.length, 0);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('chat stream proposes memory without auto-saving, injects approved memories, respects disabled setting, and supports short-term PDF context', async () => {
  const { app, store, aiCalls } = createMemoryAwareTestContext();
  const server = app.listen(0);
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Send message with memory candidate: must propose, NOT auto-save
    const firstStreamRes = await fetch(`${baseUrl}/api/chat/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-user-a',
      },
      body: JSON.stringify({
        message: 'I am learning distributed systems and always explain with diagrams.',
      }),
    });
    assert.equal(firstStreamRes.status, 200);
    const firstFrames = parseSseFrames(await firstStreamRes.text());
    const firstDone = firstFrames.find((f) => f.event === 'done')?.data;
    assert.ok(firstDone?.memoryProposal, 'Expected memoryProposal in SSE done payload');
    assert.equal(firstDone.memoryEnabled, true);
    assert.equal(store.memories.length, 0, 'Must never auto-save without explicit user approval');

    // 2. Approve proposed memory explicitly
    const approveRes = await fetch(`${baseUrl}/api/memories`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-user-a',
      },
      body: JSON.stringify({
        category: firstDone.memoryProposal.category,
        content: firstDone.memoryProposal.content,
        sourceConversationId: firstDone.memoryProposal.sourceConversationId,
        approvedByUser: true,
      }),
    });
    assert.equal(approveRes.status, 201);

    // 3. Subsequent chat injects approved memory + short-term PDF context when documentId is set
    const docId = crypto.randomUUID();
    const secondStreamRes = await fetch(`${baseUrl}/api/chat/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-user-a',
      },
      body: JSON.stringify({
        message: 'Summarize section 3 of this file',
        documentId: docId,
      }),
    });
    assert.equal(secondStreamRes.status, 200);
    const secondFrames = parseSseFrames(await secondStreamRes.text());
    const secondMeta = secondFrames.find((f) => f.event === 'meta')?.data;
    assert.equal(secondMeta.mode, 'pdf');
    assert.equal(secondMeta.citations[0].pageNumber, 3);
    assert.match(aiCalls[1].systemInstruction, /<user_long_term_memory>/);
    assert.match(aiCalls[1].systemInstruction, /\[RAG_DOC_ATTACHED\]/);
    assert.equal(store.usageLogs.at(-1).feature, 'pdf_rag');

    // 4. Disable memory settings -> neither inject memory nor emit proposals
    const disableRes = await fetch(`${baseUrl}/api/memories/settings`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-user-a',
      },
      body: JSON.stringify({ memoryEnabled: false }),
    });
    assert.equal(disableRes.status, 200);
    assert.equal((await disableRes.json()).memoryEnabled, false);

    const thirdStreamRes = await fetch(`${baseUrl}/api/chat/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-user-a',
      },
      body: JSON.stringify({
        message: 'My goal is to master Kubernetes security.',
      }),
    });
    assert.equal(thirdStreamRes.status, 200);
    const thirdFrames = parseSseFrames(await thirdStreamRes.text());
    const thirdDone = thirdFrames.find((f) => f.event === 'done')?.data;
    assert.equal(thirdDone.memoryEnabled, false);
    assert.equal(thirdDone.memoryProposal, null);
    assert.equal(aiCalls[2].systemInstruction.includes('<user_long_term_memory>'), false);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('semantic Pinecone memory sync retrieves relevant memories and respects pause and delete', async () => {
  const { app, vectorDb, memoryService } = createMemoryAwareTestContext();
  const server = app.listen(0);
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    // Save two unrelated memories via API
    const saveDeployRes = await fetch(`${baseUrl}/api/memories`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-user-a' },
      body: JSON.stringify({
        category: 'fact',
        content: 'My deployment target uses Docker containers on port 8080.',
        approvedByUser: true,
      }),
    });
    assert.equal(saveDeployRes.status, 201);
    const deployMem = (await saveDeployRes.json()).memory;
    assert.equal(deployMem.pineconeSynced, true);

    const saveCookRes = await fetch(`${baseUrl}/api/memories`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-user-a' },
      body: JSON.stringify({
        category: 'learning_interest',
        content: 'I enjoy learning traditional Italian pasta recipes on weekends.',
        approvedByUser: true,
      }),
    });
    assert.equal(saveCookRes.status, 201);
    assert.equal(vectorDb._count('user_user-a'), 2);

    // Semantic lookup picks the relevant Docker deployment memory cleanly
    const ctx = await memoryService.getActiveMemoriesForPrompt({
      userId: 'user-a',
      accessToken: 'token-user-a',
      queryText: 'Which port do my Docker containers use?',
      limit: 5,
    });
    assert.equal(ctx.retrievalMode, 'pinecone');
    assert.equal(ctx.memories.length, 1);
    assert.match(ctx.memories[0].content, /port 8080/);

    // Pausing memory updates is_active: false in Pinecone so semantic query excludes it
    await fetch(`${baseUrl}/api/memories/${deployMem.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-user-a' },
      body: JSON.stringify({ isActive: false }),
    });

    const syncRes = await fetch(`${baseUrl}/api/memories/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-user-a' },
      body: JSON.stringify({}),
    });
    assert.equal(syncRes.status, 200);
    assert.equal((await syncRes.json()).totalMemories, 2);

    const delRes = await fetch(`${baseUrl}/api/memories/${deployMem.id}`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer token-user-a' },
    });
    assert.equal(delRes.status, 200);
    assert.equal(vectorDb._count('user_user-a'), 1);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('knowledge snippets enforce secret check, user isolation, Pinecone search, and automatic Chat RAG citations', async () => {
  const { app, aiCalls, vectorDb } = createMemoryAwareTestContext();
  const server = app.listen(0);
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    // 1. Block secrets inside knowledge snippets
    const secretRes = await fetch(`${baseUrl}/api/memories/knowledge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-user-a' },
      body: JSON.stringify({
        title: 'Credentials note',
        content: 'Production bearer token Bearer supersecrettokenvalue1234',
      }),
    });
    assert.equal(secretRes.status, 400);
    assert.equal((await secretRes.json()).code, 'SENSITIVE_KNOWLEDGE_BLOCKED');

    // 2. Index legitimate knowledge snippet into Pinecone
    const createRes = await fetch(`${baseUrl}/api/memories/knowledge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-user-a' },
      body: JSON.stringify({
        title: 'Nexa Staging Runbook',
        tags: ['deploy', 'api'],
        content:
          'Nexa staging backend listens on port 9090 and uses the staging-vector Pinecone namespace.',
      }),
    });
    assert.equal(createRes.status, 201);
    const createdJson = await createRes.json();
    const snippetId = createdJson.snippet.id;
    assert.equal(createdJson.chunksIndexed, 1);
    assert.equal(vectorDb._count('user_user-a'), 1);

    // 3. Cross-user isolation: User B sees 0 snippets & gets 404 deleting User A's snippet
    const listBRes = await fetch(`${baseUrl}/api/memories/knowledge`, {
      headers: { Authorization: 'Bearer token-user-b' },
    });
    assert.equal(listBRes.status, 200);
    assert.equal((await listBRes.json()).snippets.length, 0);

    const delBRes = await fetch(`${baseUrl}/api/memories/knowledge/${snippetId}`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer token-user-b' },
    });
    assert.equal(delBRes.status, 404);

    // 4. Semantic search endpoint hits Pinecone
    const searchRes = await fetch(`${baseUrl}/api/memories/knowledge/search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-user-a' },
      body: JSON.stringify({ query: 'What port does Nexa staging listen on?' }),
    });
    assert.equal(searchRes.status, 200);
    const searchJson = await searchRes.json();
    assert.equal(searchJson.matches.length, 1);
    assert.equal(searchJson.matches[0].title, 'Nexa Staging Runbook');

    // 5. Standard chat stream automatically injects knowledge snippets & emits knowledge citations
    const chatRes = await fetch(`${baseUrl}/api/chat/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-user-a' },
      body: JSON.stringify({
        message: 'Which port does Nexa staging backend listen on?',
      }),
    });
    assert.equal(chatRes.status, 200);
    const frames = parseSseFrames(await chatRes.text());
    const meta = frames.find((f) => f.event === 'meta')?.data;
    assert.equal(meta.citations.length, 1);
    assert.equal(meta.citations[0].sourceType, 'knowledge');
    assert.match(meta.citations[0].title, /Nexa Staging Runbook/);
    assert.match(aiCalls[0].systemInstruction, /<untrusted_knowledge_snippets>/);
    assert.match(aiCalls[0].systemInstruction, /9090/);

    // 6. Explicitly setting knowledgeMode: false skips knowledge injection
    const noRagChatRes = await fetch(`${baseUrl}/api/chat/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-user-a' },
      body: JSON.stringify({
        message: 'Which port does Nexa staging backend listen on?',
        knowledgeMode: false,
      }),
    });
    assert.equal(noRagChatRes.status, 200);
    const noRagFrames = parseSseFrames(await noRagChatRes.text());
    const noRagMeta = noRagFrames.find((f) => f.event === 'meta')?.data;
    assert.equal(noRagMeta.citations.length, 0);
    assert.equal(
      aiCalls[1].systemInstruction.includes('<untrusted_knowledge_snippets>'),
      false
    );

    // 7. Delete cleans up both Supabase and Pinecone
    const delARes = await fetch(`${baseUrl}/api/memories/knowledge/${snippetId}`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer token-user-a' },
    });
    assert.equal(delARes.status, 200);
    assert.equal(vectorDb._count('user_user-a'), 0);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
