import assert from 'node:assert/strict';
import test from 'node:test';
import { createApp } from '../src/app.js';
import { createRequireAuth } from '../src/middleware/requireAuth.js';
import { AiServiceError } from '../src/services/ai/aiErrors.js';
import { buildConversationTitle, createConversationService } from '../src/services/conversationService.js';

function createStatefulMockConversations() {
  const conversations = new Map();
  const messages = new Map();
  let seq = 1;
  const nextUuid = (prefix) =>
    `${prefix}-0000-4000-8000-${String(seq++).padStart(12, '0')}`;

  return {
    async listConversations({ userId, search = '' }) {
      const term = search.trim().toLowerCase();
      return Array.from(conversations.values())
        .filter((c) => c.user_id === userId && (!term || c.title.toLowerCase().includes(term)))
        .sort((a, b) => b.last_message_at.localeCompare(a.last_message_at));
    },

    async createConversation({ userId, title = 'New Conversation', personality = 'General Assistant' }) {
      const now = new Date().toISOString();
      const conv = {
        id: nextUuid('11111111'),
        user_id: userId,
        title: title?.trim() || 'New Conversation',
        is_favorite: false,
        is_archived: false,
        personality,
        last_message_at: now,
        created_at: now,
        updated_at: now,
      };
      conversations.set(conv.id, conv);
      messages.set(conv.id, []);
      return conv;
    },

    async getConversationWithMessages({ userId, conversationId }) {
      const conv = conversations.get(conversationId);
      if (!conv || conv.user_id !== userId) {
        throw new AiServiceError('Conversation not found.', {
          statusCode: 404,
          code: 'CONVERSATION_NOT_FOUND',
        });
      }
      return { conversation: conv, messages: [...(messages.get(conversationId) || [])] };
    },

    async updateConversation({ userId, conversationId, title, isFavorite }) {
      const conv = conversations.get(conversationId);
      if (!conv || conv.user_id !== userId) {
        throw new AiServiceError('Conversation not found.', {
          statusCode: 404,
          code: 'CONVERSATION_NOT_FOUND',
        });
      }
      if (title !== undefined) {
        if (typeof title !== 'string' || !title.trim()) {
          throw new AiServiceError('Conversation title cannot be empty.', {
            statusCode: 400,
            code: 'INVALID_TITLE',
          });
        }
        conv.title = title.trim();
      }
      if (isFavorite !== undefined) conv.is_favorite = isFavorite;
      conv.updated_at = new Date().toISOString();
      return conv;
    },

    async deleteConversation({ userId, conversationId }) {
      const conv = conversations.get(conversationId);
      if (!conv || conv.user_id !== userId) {
        throw new AiServiceError('Conversation not found.', {
          statusCode: 404,
          code: 'CONVERSATION_NOT_FOUND',
        });
      }
      conversations.delete(conversationId);
      messages.delete(conversationId);
      return { deletedId: conversationId };
    },

    async saveMessage({ userId, conversationId, role, content, modelUsed = null }) {
      const conv = conversations.get(conversationId);
      if (!conv || conv.user_id !== userId) {
        throw new AiServiceError('Conversation not found.', {
          statusCode: 404,
          code: 'CONVERSATION_NOT_FOUND',
        });
      }
      const now = new Date(Date.now() + seq).toISOString();
      const msg = {
        id: nextUuid('22222222'),
        conversation_id: conversationId,
        user_id: userId,
        role,
        content,
        model_used: modelUsed,
        created_at: now,
        updated_at: now,
      };
      messages.get(conversationId).push(msg);
      conv.last_message_at = now;
      return msg;
    },

    async updateMessageContent({ userId, messageId, content, modelUsed = null }) {
      for (const msgList of messages.values()) {
        const msg = msgList.find((m) => m.id === messageId && m.user_id === userId);
        if (msg) {
          msg.content = content;
          msg.model_used = modelUsed;
          msg.updated_at = new Date().toISOString();
          return msg;
        }
      }
      throw new AiServiceError('Message not found.', {
        statusCode: 404,
        code: 'MESSAGE_NOT_FOUND',
      });
    },

    async getRegenerationContext({ userId, conversationId, targetMessageId }) {
      const { conversation, messages: list } = await this.getConversationWithMessages({
        userId,
        conversationId,
      });
      const idx = targetMessageId
        ? list.findIndex((m) => m.id === targetMessageId && m.role === 'assistant')
        : list.findLastIndex((m) => m.role === 'assistant');
      if (idx === -1) {
        throw new AiServiceError('No assistant message found.', {
          statusCode: 404,
          code: 'MESSAGE_NOT_FOUND',
        });
      }
      let promptIdx = -1;
      for (let i = idx - 1; i >= 0; i -= 1) {
        if (list[i].role === 'user') {
          promptIdx = i;
          break;
        }
      }
      if (promptIdx === -1) {
        throw new AiServiceError('No preceding user prompt found.', {
          statusCode: 400,
          code: 'NO_USER_PROMPT_TO_REGENERATE',
        });
      }
      return {
        conversation,
        targetAssistantMessage: list[idx],
        userPromptMessage: list[promptIdx],
        historyBeforePrompt: list.slice(0, promptIdx),
      };
    },

    async submitFeedback({ userId, conversationId, messageId, rating, category = null, comment = null }) {
      const conv = conversations.get(conversationId);
      if (!conv || conv.user_id !== userId) {
        throw new AiServiceError('Message not found in this conversation.', {
          statusCode: 404,
          code: 'MESSAGE_NOT_FOUND',
        });
      }
      if (rating !== 1 && rating !== -1) {
        throw new AiServiceError('Feedback rating must be 1 or -1.', {
          statusCode: 400,
          code: 'INVALID_FEEDBACK_RATING',
        });
      }
      const list = messages.get(conversationId) || [];
      if (!list.some((m) => m.id === messageId && m.user_id === userId)) {
        throw new AiServiceError('Message not found in this conversation.', {
          statusCode: 404,
          code: 'MESSAGE_NOT_FOUND',
        });
      }
      return {
        id: nextUuid('33333333'),
        conversation_id: conversationId,
        message_id: messageId,
        rating,
        category: category || null,
        comment: comment || null,
        created_at: new Date().toISOString(),
      };
    },
  };
}

function createMultiUserAuth() {
  return createRequireAuth(async (token) => {
    if (token === 'token-user-a') return { id: 'user-a', email: 'a@nexa.local' };
    if (token === 'token-user-b') return { id: 'user-b', email: 'b@nexa.local' };
    throw new AiServiceError('Unauthorized', { statusCode: 401, code: 'UNAUTHORIZED' });
  });
}

function createEchoAi() {
  let callCount = 0;
  return {
    getStatus() {
      return { provider: 'mock-provider', configuredModel: 'mock-gemini' };
    },
    async generateText({ prompt }) {
      return { provider: 'mock-provider', model: 'mock-gemini', text: `Reply:${prompt}`, usage: null };
    },
    async *generateStream({ prompt, history = [] }) {
      callCount += 1;
      yield {
        provider: 'mock-provider',
        model: 'mock-gemini',
        text: `v${callCount}(hist=${history.length}): ${prompt}`,
      };
      yield { provider: 'mock-provider', model: 'mock-gemini', text: '', done: true, usage: null };
    },
  };
}

function startServer({ conversations = createStatefulMockConversations() } = {}) {
  const app = createApp({
    ai: createEchoAi(),
    authMiddleware: createMultiUserAuth(),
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

test('buildConversationTitle cleans markdown and truncates long prompts cleanly', () => {
  assert.equal(buildConversationTitle('  # Hello **Nexa**  '), 'Hello Nexa');
  assert.equal(buildConversationTitle('   '), 'New Conversation');
  const longTitle = buildConversationTitle(
    'Explain how PostgreSQL Row Level Security policies enforce auth.uid() across multiple joined tables'
  );
  assert.ok(longTitle.length <= 59);
  assert.ok(longTitle.endsWith('...'));
});

test('supports full conversation lifecycle: create, save turns, search, rename, favorite, regenerate, delete', async () => {
  const srv = await startServer();
  const headersA = {
    'Content-Type': 'application/json',
    Authorization: 'Bearer token-user-a',
  };

  try {
    // 1. First chat creates conversation automatically with auto-title
    const res1 = await fetch(`${srv.baseUrl}/api/chat/stream`, {
      method: 'POST',
      headers: headersA,
      body: JSON.stringify({ message: 'Explain Postgres indexes' }),
    });
    assert.equal(res1.status, 200);
    const frames1 = parseSseFrames(await res1.text());
    const convId = frames1[0].data.conversation.id;
    assert.equal(frames1[0].data.conversation.title, 'Explain Postgres indexes');
    const firstAssistantId = frames1.at(-1).data.assistantMessage.id;

    // 2. Follow-up turn uses saved history context (hist=2)
    const res2 = await fetch(`${srv.baseUrl}/api/chat/stream`, {
      method: 'POST',
      headers: headersA,
      body: JSON.stringify({ conversationId: convId, message: 'Give an example' }),
    });
    assert.equal(res2.status, 200);
    const frames2 = parseSseFrames(await res2.text());
    assert.match(
      frames2.find((f) => f.event === 'token').data.text,
      /hist=2.*Give an example/
    );

    // 3. List and search conversations
    const listRes = await fetch(`${srv.baseUrl}/api/conversations?search=Postgres`, {
      headers: headersA,
    });
    assert.equal(listRes.status, 200);
    const listJson = await listRes.json();
    assert.equal(listJson.conversations.length, 1);

    const emptySearchRes = await fetch(`${srv.baseUrl}/api/conversations?search=Unmatched`, {
      headers: headersA,
    });
    assert.equal((await emptySearchRes.json()).conversations.length, 0);

    // 4. Rename & favorite conversation
    const patchRes = await fetch(`${srv.baseUrl}/api/conversations/${convId}`, {
      method: 'PATCH',
      headers: headersA,
      body: JSON.stringify({ title: 'PostgreSQL Indexing Guide', isFavorite: true }),
    });
    assert.equal(patchRes.status, 200);
    const patchJson = await patchRes.json();
    assert.equal(patchJson.conversation.title, 'PostgreSQL Indexing Guide');
    assert.equal(patchJson.conversation.is_favorite, true);

    // 5. Open previous conversation and verify 4 saved messages
    const getRes = await fetch(`${srv.baseUrl}/api/conversations/${convId}`, {
      headers: headersA,
    });
    assert.equal(getRes.status, 200);
    const getJson = await getRes.json();
    assert.equal(getJson.messages.length, 4);

    // 6. Regenerate first assistant message (hist=0 for turn 1)
    const regenRes = await fetch(`${srv.baseUrl}/api/conversations/${convId}/regenerate`, {
      method: 'POST',
      headers: headersA,
      body: JSON.stringify({ messageId: firstAssistantId }),
    });
    assert.equal(regenRes.status, 200);
    const regenFrames = parseSseFrames(await regenRes.text());
    const regeneratedText = regenFrames
      .filter((f) => f.event === 'token')
      .map((f) => f.data.text)
      .join('');
    assert.match(regeneratedText, /hist=0.*Explain Postgres indexes/);
    assert.equal(regenFrames.at(-1).data.assistantMessage.content, regeneratedText);

    // 7. Delete conversation
    const delRes = await fetch(`${srv.baseUrl}/api/conversations/${convId}`, {
      method: 'DELETE',
      headers: headersA,
    });
    assert.equal(delRes.status, 200);

    const afterDelGet = await fetch(`${srv.baseUrl}/api/conversations/${convId}`, {
      headers: headersA,
    });
    assert.equal(afterDelGet.status, 404);
  } finally {
    await srv.close();
  }
});

test('prevents cross-user access to conversations across read, rename, chat, regenerate, and delete', async () => {
  const srv = await startServer();
  const headersA = {
    'Content-Type': 'application/json',
    Authorization: 'Bearer token-user-a',
  };
  const headersB = {
    'Content-Type': 'application/json',
    Authorization: 'Bearer token-user-b',
  };

  try {
    // User A creates a conversation
    const createRes = await fetch(`${srv.baseUrl}/api/conversations`, {
      method: 'POST',
      headers: headersA,
      body: JSON.stringify({ title: 'User A Secret Plan' }),
    });
    assert.equal(createRes.status, 201);
    const convIdA = (await createRes.json()).conversation.id;

    // User B lists conversations -> sees 0
    const listB = await fetch(`${srv.baseUrl}/api/conversations`, { headers: headersB });
    assert.equal((await listB.json()).conversations.length, 0);

    // User B attempts GET, PATCH, POST /chat/stream, POST /regenerate, DELETE on User A's conversation
    assert.equal(
      (await fetch(`${srv.baseUrl}/api/conversations/${convIdA}`, { headers: headersB })).status,
      404
    );
    assert.equal(
      (
        await fetch(`${srv.baseUrl}/api/conversations/${convIdA}`, {
          method: 'PATCH',
          headers: headersB,
          body: JSON.stringify({ title: 'Hijacked' }),
        })
      ).status,
      404
    );
    assert.equal(
      (
        await fetch(`${srv.baseUrl}/api/chat/stream`, {
          method: 'POST',
          headers: headersB,
          body: JSON.stringify({ conversationId: convIdA, message: 'Inject' }),
        })
      ).status,
      404
    );
    assert.equal(
      (
        await fetch(`${srv.baseUrl}/api/conversations/${convIdA}/regenerate`, {
          method: 'POST',
          headers: headersB,
          body: JSON.stringify({}),
        })
      ).status,
      404
    );
    assert.equal(
      (
        await fetch(`${srv.baseUrl}/api/conversations/${convIdA}`, {
          method: 'DELETE',
          headers: headersB,
        })
      ).status,
      404
    );
  } finally {
    await srv.close();
  }
});

test('POST /api/conversations/:id/feedback validates ratings, enforces user isolation, and createConversationService inserts feedback cleanly', async () => {
  const convService = createStatefulMockConversations();
  const srv = await startServer({
    conversations: convService,
  });

  const headersA = {
    'Content-Type': 'application/json',
    Authorization: 'Bearer token-user-a',
  };
  const headersB = {
    'Content-Type': 'application/json',
    Authorization: 'Bearer token-user-b',
  };

  try {
    const convA = await convService.createConversation({ userId: 'user-a', title: 'Feedback chat' });
    const msgA = await convService.saveMessage({
      userId: 'user-a',
      conversationId: convA.id,
      role: 'assistant',
      content: 'Helpful answer',
    });

    const okRes = await fetch(`${srv.baseUrl}/api/conversations/${convA.id}/feedback`, {
      method: 'POST',
      headers: headersA,
      body: JSON.stringify({ messageId: msgA.id, rating: 1 }),
    });
    assert.equal(okRes.status, 201);
    const okPayload = await okRes.json();
    assert.equal(okPayload.feedback.rating, 1);

    const badRes = await fetch(`${srv.baseUrl}/api/conversations/${convA.id}/feedback`, {
      method: 'POST',
      headers: headersA,
      body: JSON.stringify({ messageId: msgA.id, rating: 5 }),
    });
    assert.equal(badRes.status, 400);

    const crossUserRes = await fetch(`${srv.baseUrl}/api/conversations/${convA.id}/feedback`, {
      method: 'POST',
      headers: headersB,
      body: JSON.stringify({ messageId: msgA.id, rating: -1 }),
    });
    assert.equal(crossUserRes.status, 404);

    // Also exercise real createConversationService.submitFeedback with mocked Supabase table builder
    const insertedFeedback = [];
    const realSvc = createConversationService(() => ({
      from(table) {
        if (table === 'messages') {
          const filters = {};
          return {
            select() { return this; },
            eq(col, val) { filters[col] = val; return this; },
            async maybeSingle() {
              if (filters.id === msgA.id && filters.conversation_id === convA.id && filters.user_id === 'user-a') {
                return { data: { id: msgA.id }, error: null };
              }
              return { data: null, error: null };
            },
          };
        }
        if (table === 'feedback') {
          return {
            insert(row) {
              insertedFeedback.push(row);
              return {
                select() {
                  return {
                    async single() {
                      return { data: { id: 'fb-1', ...row, created_at: new Date().toISOString() }, error: null };
                    },
                  };
                },
              };
            },
          };
        }
        throw new Error(`Unexpected table ${table}`);
      },
    }));

    const svcResult = await realSvc.submitFeedback({
      userId: 'user-a',
      accessToken: 'tok',
      conversationId: convA.id,
      messageId: msgA.id,
      rating: -1,
      comment: 'Needs citation',
    });
    assert.equal(svcResult.rating, -1);
    assert.equal(insertedFeedback.length, 1);
  } finally {
    await srv.close();
  }
});
