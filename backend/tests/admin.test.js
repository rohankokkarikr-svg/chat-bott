import assert from 'node:assert/strict';
import test from 'node:test';
import { createApp } from '../src/app.js';
import { createRequireAuth } from '../src/middleware/requireAuth.js';
import { createAdminService } from '../src/services/adminService.js';
import { createAdminSupabaseClient } from '../src/services/supabaseAdminClient.js';

function createAdminMockDb(fixtures) {
  return () => ({
    from(table) {
      let headMode = false;
      const gteFilters = [];
      const inFilters = [];
      let limitNum = null;

      const execute = async () => {
        const raw = fixtures[table] || [];
        let rows = raw.filter((row) => {
          const okGte = gteFilters.every(([col, val]) => String(row[col] || '') >= val);
          const okIn = inFilters.every(([col, arr]) => arr.includes(row[col]));
          return okGte && okIn;
        });
        if (typeof limitNum === 'number') {
          rows = rows.slice(0, limitNum);
        }
        if (headMode) {
          return { data: null, count: rows.length, error: null };
        }
        return { data: rows.map((r) => ({ ...r })), count: rows.length, error: null };
      };

      const chain = {
        select(_cols, opts = {}) {
          headMode = Boolean(opts?.head);
          return chain;
        },
        gte(col, val) {
          gteFilters.push([col, val]);
          return chain;
        },
        in(col, values) {
          inFilters.push([col, values]);
          return chain;
        },
        order() {
          return chain;
        },
        limit(n) {
          limitNum = n;
          return chain;
        },
        then(resolve, reject) {
          return execute().then(resolve, reject);
        },
      };

      return chain;
    },
  });
}

function createStep14Context() {
  const now = Date.now();
  const isoAgo = (hours) => new Date(now - hours * 60 * 60 * 1000).toISOString();

  const fixtures = {
    profiles: [
      { id: 'admin-1', email: 'admin@nexa.local', role: 'admin' },
      { id: 'user-1', email: 'private-user@example.com', role: 'user' },
      { id: 'user-2', email: 'another-private@example.com', role: 'user' },
    ],
    conversations: [
      {
        id: 'conv-1',
        user_id: 'user-1',
        title: 'SUPER_SECRET_USER_CONVERSATION_TITLE',
        last_message_at: isoAgo(2),
      },
      {
        id: 'conv-2',
        user_id: 'user-2',
        title: 'ANOTHER_PRIVATE_CHAT',
        last_message_at: isoAgo(48),
      },
    ],
    messages: [
      { id: 'msg-1', conversation_id: 'conv-1', content: 'PRIVATE_PROMPT_CONTENT' },
      { id: 'msg-2', conversation_id: 'conv-1', content: 'PRIVATE_AI_REPLY' },
      { id: 'msg-3', conversation_id: 'conv-2', content: 'OLD_PRIVATE_MESSAGE' },
    ],
    usage_logs: [
      {
        id: 'log-1',
        user_id: 'user-1',
        feature: 'chat',
        provider: 'google-ai-studio',
        model_name: 'gemini-2.5-flash',
        prompt_tokens: 100,
        completion_tokens: 200,
        latency_ms: 400,
        status: 'success',
        error_code: null,
        created_at: isoAgo(1),
      },
      {
        id: 'log-2',
        user_id: 'admin-1',
        feature: 'search',
        provider: 'tavily',
        model_name: null,
        prompt_tokens: 0,
        completion_tokens: 0,
        latency_ms: 600,
        status: 'rate_limited',
        error_code: 'SEARCH_RATE_LIMITED',
        created_at: isoAgo(3),
      },
      {
        id: 'log-3',
        user_id: 'user-2',
        feature: 'tool',
        provider: 'google-ai-studio',
        model_name: 'gemini-2.5-flash',
        prompt_tokens: 50,
        completion_tokens: 0,
        latency_ms: 200,
        status: 'error',
        error_code: 'AI_TIMEOUT',
        created_at: isoAgo(30),
      },
    ],
    documents: [
      { file_size_bytes: 1048576, status: 'ready' },
      { file_size_bytes: 524288, status: 'ready' },
      { file_size_bytes: 1024, status: 'failed' },
    ],
  };

  const mockAi = {
    getStatus: () => ({
      provider: 'google-ai-studio',
      platform: 'Google AI Studio',
      sdk: '@google/genai',
      authConfigured: true,
      modelConfigured: true,
      configuredModel: 'gemini-2.5-flash',
      timeoutMs: 30000,
    }),
    async listModels() {
      return [{ id: 'gemini-2.5-flash' }, { id: 'gemini-embedding-001' }];
    },
  };

  const authMiddleware = createRequireAuth(async (token) => {
    if (token === 'token-admin') {
      return { id: 'admin-1', email: 'admin@nexa.local', user_metadata: { role: 'user' } };
    }
    if (token === 'token-user-spoofed') {
      // Simulate user who tampered with frontend user_metadata claim; backend must ignore this!
      return { id: 'user-1', email: 'private-user@example.com', user_metadata: { role: 'admin' } };
    }
    return null;
  });

  const getRoleForUser = async ({ userId }) => {
    const profile = fixtures.profiles.find((p) => p.id === userId);
    return profile?.role || 'user';
  };

  const mockVectorDb = {
    getStatus: () => ({
      provider: 'pinecone',
      configured: true,
      indexName: 'nexa-ai-index',
      hostConfigured: true,
      namespaceMode: 'per-user',
    }),
    async checkConnectivity() {
      return {
        reachable: true,
        latencyMs: 12,
        dimension: 768,
        totalVectorCount: 10,
      };
    },
  };

  const adminService = createAdminService({
    getAdminDb: createAdminMockDb(fixtures),
    ai: mockAi,
    vectorDb: mockVectorDb,
  });

  const app = createApp({
    ai: mockAi,
    authMiddleware,
    getRoleForUser,
    admin: adminService,
  });

  return { app };
}

test('admin routes reject unauthenticated callers (401) and non-admin callers including metadata-spoofed users (403)', async () => {
  const { app } = createStep14Context();
  const server = app.listen(0);
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    const unauthRes = await fetch(`${baseUrl}/api/admin/overview`);
    assert.equal(unauthRes.status, 401);

    // Access check returns server-determined role even if JWT user_metadata claims admin
    const accessUserRes = await fetch(`${baseUrl}/api/admin/access`, {
      headers: { Authorization: 'Bearer token-user-spoofed' },
    });
    assert.equal(accessUserRes.status, 200);
    const accessUserBody = await accessUserRes.json();
    assert.equal(accessUserBody.isAdmin, false);
    assert.equal(accessUserBody.role, 'user');

    // Overview and provider probe strictly return 403 for standard user
    const forbiddenOverviewRes = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: {
        Authorization: 'Bearer token-user-spoofed',
        'x-admin': 'true',
      },
    });
    assert.equal(forbiddenOverviewRes.status, 403);
    assert.equal((await forbiddenOverviewRes.json()).code, 'FORBIDDEN');

    const forbiddenProbeRes = await fetch(`${baseUrl}/api/admin/provider-check`, {
      method: 'POST',
      headers: { Authorization: 'Bearer token-user-spoofed' },
    });
    assert.equal(forbiddenProbeRes.status, 403);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('admin dashboard overview aggregates all 8 metrics accurately and omits secrets and private content', async () => {
  const { app } = createStep14Context();
  const server = app.listen(0);
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    const accessAdminRes = await fetch(`${baseUrl}/api/admin/access`, {
      headers: { Authorization: 'Bearer token-admin' },
    });
    assert.equal(accessAdminRes.status, 200);
    assert.equal((await accessAdminRes.json()).isAdmin, true);

    const res = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: { Authorization: 'Bearer token-admin' },
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    const serialized = JSON.stringify(body);

    // 1. Registered users, conversations, messages
    assert.equal(body.summary.totalRegisteredUsers, 3);
    assert.equal(body.summary.totalConversations, 2);
    assert.equal(body.summary.totalMessages, 3);

    // 2. Daily active users (user-1 + admin-1 within 24h; user-2 was 30h+ ago)
    assert.equal(body.summary.dailyActiveUsers, 2);

    // 3. API usage stats across 24h & 7d
    assert.equal(body.apiUsage.requestsLast24h, 2);
    assert.equal(body.apiUsage.requestsLast7d, 3);
    assert.equal(body.apiUsage.totalTokens7d, 350);
    assert.equal(body.apiUsage.avgLatencyMs, 400);

    // 4. Rate-limit telemetry
    assert.equal(body.rateLimits.rateLimitedLast24h, 1);
    assert.equal(body.rateLimits.rateLimitedLast7d, 1);
    assert.equal(body.rateLimits.recentEvents[0].errorCode, 'SEARCH_RATE_LIMITED');

    // 5. Redacted error logs
    assert.equal(body.errorLogs.length, 2);
    assert.equal(body.errorLogs[0].user_id, undefined);

    // 6. Storage metrics (~1.5 MB across 3 files)
    assert.equal(body.storageUsage.totalFiles, 3);
    assert.equal(body.storageUsage.readyFiles, 2);
    assert.equal(body.storageUsage.failedFiles, 1);
    assert.equal(body.storageUsage.totalMegabytes, 1.5);

    // 7. Provider status booleans without raw secret strings
    assert.equal(body.providerStatus.authConfigured, true);
    assert.equal(body.providerStatus.configuredModel, 'gemini-2.5-flash');
    assert.equal(body.providerStatus.vectorDbProvider, 'pinecone');
    assert.equal(body.providerStatus.vectorDbConfigured, true);

    // Privacy & secret safety guarantees
    assert.equal(serialized.includes('SUPER_SECRET_USER_CONVERSATION_TITLE'), false);
    assert.equal(serialized.includes('PRIVATE_PROMPT_CONTENT'), false);
    assert.equal(serialized.includes('private-user@example.com'), false);
    assert.equal(serialized.includes('serviceRole'), false);

    // 8. Provider connectivity probe
    const probeRes = await fetch(`${baseUrl}/api/admin/provider-check`, {
      method: 'POST',
      headers: { Authorization: 'Bearer token-admin' },
    });
    assert.equal(probeRes.status, 200);
    const probeBody = await probeRes.json();
    assert.equal(probeBody.probe.reachable, true);
    assert.equal(probeBody.probe.availableModelCount, 2);
    assert.equal(probeBody.probe.vectorConnectivity.reachable, true);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('createAdminSupabaseClient throws explicit 503 when server admin credentials are absent', () => {
  assert.throws(
    () => createAdminSupabaseClient({ supabaseUrl: '', serviceRoleKey: '' }),
    (err) => err.code === 'ADMIN_DB_NOT_CONFIGURED' && err.statusCode === 503
  );
});
