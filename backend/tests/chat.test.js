import assert from 'node:assert/strict';
import test from 'node:test';
import { createApp } from '../src/app.js';
import { createRequireAuth } from '../src/middleware/requireAuth.js';
import { AiServiceError } from '../src/services/ai/aiErrors.js';
import { buildConversationTitle } from '../src/services/conversationService.js';

function createInMemoryConversations() {
  const convMap = new Map();
  const msgMap = new Map();
  let seq = 1;

  return {
    async createConversation({ userId, title }) {
      const id = `00000000-0000-4000-8000-${String(seq++).padStart(12, '0')}`;
      const conv = {
        id,
        user_id: userId,
        title: title || 'New Conversation',
        is_favorite: false,
        last_message_at: new Date().toISOString(),
      };
      convMap.set(id, conv);
      msgMap.set(id, []);
      return conv;
    },
    async getConversationWithMessages({ userId, conversationId }) {
      const conv = convMap.get(conversationId);
      if (!conv || conv.user_id !== userId) {
        throw new AiServiceError('Conversation not found.', {
          statusCode: 404,
          code: 'CONVERSATION_NOT_FOUND',
        });
      }
      return { conversation: conv, messages: msgMap.get(conversationId) || [] };
    },
    async saveMessage({ userId, conversationId, role, content, modelUsed }) {
      const conv = convMap.get(conversationId);
      if (!conv || conv.user_id !== userId) {
        throw new AiServiceError('Conversation not found.', {
          statusCode: 404,
          code: 'CONVERSATION_NOT_FOUND',
        });
      }
      const msg = {
        id: `00000000-0000-4000-9000-${String(seq++).padStart(12, '0')}`,
        conversation_id: conversationId,
        user_id: userId,
        role,
        content,
        model_used: modelUsed || null,
        created_at: new Date().toISOString(),
      };
      msgMap.get(conversationId).push(msg);
      return msg;
    },
  };
}

function startTestServer({
  ai,
  authMiddleware,
  conversations = createInMemoryConversations(),
} = {}) {
  const app = createApp({
    ai,
    authMiddleware,
    conversations,
    memories: {
      async getActiveMemoriesForPrompt() {
        return { memoryEnabled: false, memories: [] };
      },
    },
    knowledge: {
      async searchKnowledgeForChat() {
        return [];
      },
    },
    settings: {
      async getSettings() {
        return null;
      },
    },
  });
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({
        baseUrl: `http://127.0.0.1:${port}`,
        close: () => new Promise((done) => server.close(done)),
      });
    });
  });
}

function createFakeAuthMiddleware() {
  return createRequireAuth(async (token) => {
    if (token !== 'valid-test-token') {
      throw new AiServiceError('Invalid test token', {
        statusCode: 401,
        code: 'UNAUTHORIZED',
      });
    }
    return { id: 'user-a', email: 'test@nexa.local' };
  });
}

function createMockAiService({
  chunks = ['Hello ', 'from ', 'Nexa AI!'],
  failPreStream = false,
  failMidStream = false,
  chunkDelayMs = 0,
} = {}) {
  return {
    getStatus() {
      return { provider: 'mock-test-provider', configuredModel: 'test-model' };
    },
    async generateText({ prompt }) {
      if (failPreStream) {
        throw new AiServiceError('Mock provider failure', {
          statusCode: 502,
          code: 'AI_UPSTREAM_ERROR',
          provider: 'mock-test-provider',
        });
      }
      return {
        provider: 'mock-test-provider',
        model: 'test-model',
        text: `Echo: ${prompt}`,
        usage: { promptTokens: 5, completionTokens: 5, totalTokens: 10 },
      };
    },
    async *generateStream({ abortSignal }) {
      if (failPreStream) {
        throw new AiServiceError('Mock pre-stream rate limit', {
          statusCode: 429,
          code: 'AI_RATE_LIMITED',
          provider: 'mock-test-provider',
          retryable: true,
        });
      }

      for (let i = 0; i < chunks.length; i += 1) {
        if (abortSignal?.aborted) return;
        if (chunkDelayMs > 0) {
          await new Promise((r) => setTimeout(r, chunkDelayMs));
        }
        if (abortSignal?.aborted) return;
        if (failMidStream && i === 1) {
          throw new AiServiceError('Simulated mid-stream failure', {
            statusCode: 502,
            code: 'AI_UPSTREAM_ERROR',
            provider: 'mock-test-provider',
            retryable: true,
          });
        }
        yield {
          provider: 'mock-test-provider',
          model: 'test-model',
          text: chunks[i],
        };
      }

      yield {
        provider: 'mock-test-provider',
        model: 'test-model',
        text: '',
        done: true,
        usage: { promptTokens: 10, completionTokens: 20, totalTokens: 30 },
      };
    },
  };
}

function parseSseFrames(rawText) {
  return rawText
    .replace(/\r\n/g, '\n')
    .split('\n\n')
    .filter((block) => block.trim().length > 0)
    .map((block) => {
      let event = 'message';
      let data = '';
      for (const line of block.split('\n')) {
        if (line.startsWith('event:')) event = line.slice(6).trim();
        if (line.startsWith('data:')) data = line.slice(5).trim();
      }
      return { event, data: JSON.parse(data) };
    });
}

test('rejects unauthenticated requests to chat endpoints with 401', async () => {
  const srv = await startTestServer({
    ai: createMockAiService(),
    authMiddleware: createFakeAuthMiddleware(),
  });
  try {
    const res1 = await fetch(`${srv.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Hi' }),
    });
    assert.equal(res1.status, 401);

    const res2 = await fetch(`${srv.baseUrl}/api/chat/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer bad-token' },
      body: JSON.stringify({ message: 'Hi' }),
    });
    assert.equal(res2.status, 401);
  } finally {
    await srv.close();
  }
});

test('rejects empty messages and invalid requests with 400', async () => {
  const srv = await startTestServer({
    ai: createMockAiService(),
    authMiddleware: createFakeAuthMiddleware(),
  });
  const headers = {
    'Content-Type': 'application/json',
    Authorization: 'Bearer valid-test-token',
  };

  try {
    const emptyRes = await fetch(`${srv.baseUrl}/api/chat/stream`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ message: '   ' }),
    });
    assert.equal(emptyRes.status, 400);
    assert.equal((await emptyRes.json()).code, 'EMPTY_PROMPT');

    const nonStringRes = await fetch(`${srv.baseUrl}/api/chat/stream`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ message: 12345 }),
    });
    assert.equal(nonStringRes.status, 400);
    assert.equal((await nonStringRes.json()).code, 'INVALID_INPUT');

    const invalidSysRes = await fetch(`${srv.baseUrl}/api/chat`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ message: 'Hello', systemInstruction: { bad: true } }),
    });
    assert.equal(invalidSysRes.status, 400);

    const badJsonRes = await fetch(`${srv.baseUrl}/api/chat/stream`, {
      method: 'POST',
      headers,
      body: '{invalid-json',
    });
    assert.equal(badJsonRes.status, 400);
    assert.equal((await badJsonRes.json()).code, 'INVALID_JSON');
  } finally {
    await srv.close();
  }
});

test('handles normal question, auto-creates conversation, and streams SSE tokens', async () => {
  const srv = await startTestServer({
    ai: createMockAiService({ chunks: ['# Title\n\n', 'Hello **world**!'] }),
    authMiddleware: createFakeAuthMiddleware(),
  });
  const headers = {
    'Content-Type': 'application/json',
    Authorization: 'Bearer valid-test-token',
  };

  try {
    const normalRes = await fetch(`${srv.baseUrl}/api/chat`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ message: 'What is Nexa AI?' }),
    });
    assert.equal(normalRes.status, 200);
    const normalJson = await normalRes.json();
    assert.equal(normalJson.ok, true);
    assert.equal(normalJson.reply, 'Echo: What is Nexa AI?');
    assert.equal(normalJson.conversation.title, buildConversationTitle('What is Nexa AI?'));

    const streamRes = await fetch(`${srv.baseUrl}/api/chat/stream`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ message: 'Give me markdown.' }),
    });
    assert.equal(streamRes.status, 200);
    assert.match(streamRes.headers.get('content-type'), /text\/event-stream/);

    const frames = parseSseFrames(await streamRes.text());
    assert.equal(frames[0].event, 'meta');
    assert.ok(frames[0].data.conversation?.id);
    const tokens = frames
      .filter((f) => f.event === 'token')
      .map((f) => f.data.text)
      .join('');
    assert.equal(tokens, '# Title\n\nHello **world**!');
    assert.equal(frames.at(-1).event, 'done');
    assert.ok(frames.at(-1).data.assistantMessage?.id);
  } finally {
    await srv.close();
  }
});

test('streams a long multi-chunk response completely without loss', async () => {
  const longChunks = Array.from({ length: 50 }, (_, idx) => `Chunk-${idx}:${'x'.repeat(80)}\n`);
  const srv = await startTestServer({
    ai: createMockAiService({ chunks: longChunks }),
    authMiddleware: createFakeAuthMiddleware(),
  });

  try {
    const res = await fetch(`${srv.baseUrl}/api/chat/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer valid-test-token',
      },
      body: JSON.stringify({ message: 'Write a very long response.' }),
    });
    assert.equal(res.status, 200);
    const frames = parseSseFrames(await res.text());
    const assembled = frames
      .filter((f) => f.event === 'token')
      .map((f) => f.data.text)
      .join('');
    assert.equal(assembled, longChunks.join(''));
    assert.ok(assembled.length > 4000);
  } finally {
    await srv.close();
  }
});

test('reports pre-stream and mid-stream provider failures cleanly', async () => {
  const srv1 = await startTestServer({
    ai: createMockAiService({ failPreStream: true }),
    authMiddleware: createFakeAuthMiddleware(),
  });
  try {
    const res = await fetch(`${srv1.baseUrl}/api/chat/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer valid-test-token',
      },
      body: JSON.stringify({ message: 'Trigger pre-stream error' }),
    });
    assert.equal(res.status, 429);
    assert.equal((await res.json()).code, 'AI_RATE_LIMITED');
  } finally {
    await srv1.close();
  }

  const srv2 = await startTestServer({
    ai: createMockAiService({ chunks: ['First part... ', 'Second part'], failMidStream: true }),
    authMiddleware: createFakeAuthMiddleware(),
  });
  try {
    const res = await fetch(`${srv2.baseUrl}/api/chat/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer valid-test-token',
      },
      body: JSON.stringify({ message: 'Trigger mid-stream error' }),
    });
    assert.equal(res.status, 200);
    const frames = parseSseFrames(await res.text());
    assert.equal(frames.find((f) => f.event === 'token')?.data?.text, 'First part... ');
    const errFrame = frames.find((f) => f.event === 'error');
    assert.ok(errFrame);
    assert.equal(errFrame.data.code, 'AI_UPSTREAM_ERROR');
  } finally {
    await srv2.close();
  }
});

test('handles client abort (stop generation) cleanly during streaming', async () => {
  const srv = await startTestServer({
    ai: createMockAiService({
      chunks: ['chunk1 ', 'chunk2 ', 'chunk3 ', 'chunk4 '],
      chunkDelayMs: 40,
    }),
    authMiddleware: createFakeAuthMiddleware(),
  });

  try {
    const controller = new AbortController();
    const res = await fetch(`${srv.baseUrl}/api/chat/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer valid-test-token',
      },
      body: JSON.stringify({ message: 'Stream slowly so I can stop' }),
      signal: controller.signal,
    });
    assert.equal(res.status, 200);

    const reader = res.body.getReader();
    const firstRead = await reader.read();
    assert.equal(firstRead.done, false);
    controller.abort();
    await assert.rejects(async () => {
      while (!(await reader.read()).done) {
        // Drain until abort rejects
      }
    });
  } finally {
    await srv.close();
  }
});
