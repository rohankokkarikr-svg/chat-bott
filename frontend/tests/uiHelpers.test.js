import assert from 'node:assert/strict';
import test from 'node:test';
import { useChatStore } from '../src/store/useChatStore.js';
import { useUiStore } from '../src/store/useUiStore.js';
import { getConversationDateBucket, groupConversationsByDate } from '../src/utils/conversationGroups.js';
import { tokenizeCode } from '../src/utils/syntaxHighlight.js';

test('groupConversationsByDate organizes chats chronologically into standard sections', () => {
  const now = new Date(2026, 11, 24, 15, 0, 0);
  const items = [
    { id: 'c1', title: 'Today chat', last_message_at: new Date(2026, 11, 24, 9, 0, 0).toISOString() },
    { id: 'c2', title: 'Yesterday chat', last_message_at: new Date(2026, 11, 23, 20, 0, 0).toISOString() },
    { id: 'c3', title: 'Week chat', last_message_at: new Date(2026, 11, 19, 10, 0, 0).toISOString() },
    { id: 'c4', title: 'Month chat', last_message_at: new Date(2026, 11, 2, 10, 0, 0).toISOString() },
    { id: 'c5', title: 'Old chat', last_message_at: new Date(2026, 9, 10, 10, 0, 0).toISOString() },
  ];

  assert.equal(getConversationDateBucket(items[0].last_message_at, now), 'Today');
  const groups = groupConversationsByDate(items, now);
  assert.deepEqual(
    groups.map((g) => g.label),
    ['Today', 'Yesterday', 'Previous 7 Days', 'Previous 30 Days', 'Older']
  );
  assert.equal(groups[0].items[0].id, 'c1');
  assert.equal(groups[4].items[0].id, 'c5');
});

test('tokenizeCode safely splits code keywords, strings, comments, and numbers as plain text spans', () => {
  const sample = 'const x = 42; // "<script>alert(1)</script>"\nreturn "hello";';
  const tokens = tokenizeCode(sample);

  assert.equal(tokens.map((t) => t.text).join(''), sample);
  assert.equal(tokens.some((t) => t.type === 'keyword' && t.text === 'const'), true);
  assert.equal(tokens.some((t) => t.type === 'number' && t.text === '42'), true);
  assert.equal(
    tokens.some((t) => t.type === 'comment' && t.text.includes('<script>')),
    true
  );
  assert.equal(tokens.some((t) => t.type === 'string' && t.text === '"hello"'), true);
});

test('useChatStore records lastFailedSend on network error and retries cleanly without duplicating turns', async () => {
  const originalFetch = globalThis.fetch;
  useChatStore.getState().resetAllOnSignOut();

  let callCount = 0;
  globalThis.fetch = async (url) => {
    if (!url.includes('/api/chat/stream')) {
      throw new Error(`Unexpected URL ${url}`);
    }
    callCount += 1;
    if (callCount === 1) {
      return {
        ok: false,
        status: 503,
        json: async () => ({ error: 'Temporary outage' }),
      };
    }

    const sseBody =
      'event: meta\ndata: {"conversation":{"id":"conv-retry","title":"Retry Chat"}}\n\n' +
      'event: token\ndata: {"text":"Recovered reply"}\n\n' +
      'event: done\ndata: {"assistantMessage":{"id":"msg-ok","role":"assistant","content":"Recovered reply","created_at":"2026-12-24T10:00:00.000Z"}}\n\n';

    const encoded = new TextEncoder().encode(sseBody);
    return {
      ok: true,
      status: 200,
      body: new ReadableStream({
        start(controller) {
          controller.enqueue(encoded);
          controller.close();
        },
      }),
    };
  };

  try {
    const failed = await useChatStore.getState().sendMessage({
      rawMessage: 'Hello retry test',
      accessToken: 'tok-test',
    });

    assert.equal(failed.ok, false);
    assert.equal(useChatStore.getState().error, 'Temporary outage');
    assert.ok(useChatStore.getState().lastFailedSend);

    const retried = await useChatStore.getState().retryLastMessage({
      accessToken: 'tok-test',
    });

    assert.equal(retried.ok, true);
    assert.equal(useChatStore.getState().error, null);
    assert.equal(useChatStore.getState().lastFailedSend, null);
    const userMessages = useChatStore.getState().messages.filter((m) => m.role === 'user');
    assert.equal(userMessages.length, 1);
    assert.equal(useChatStore.getState().messages.at(-1).content, 'Recovered reply');
  } finally {
    globalThis.fetch = originalFetch;
    useChatStore.getState().resetAllOnSignOut();
  }
});

test('useUiStore manages toast queue additions and dismissals', () => {
  const id1 = useUiStore.getState().pushToast({ type: 'success', message: 'Saved' });
  const id2 = useUiStore.getState().pushToast({ type: 'error', message: 'Failed' });
  assert.ok(useUiStore.getState().toasts.some((t) => t.id === id1));
  assert.ok(useUiStore.getState().toasts.some((t) => t.id === id2));
  useUiStore.getState().dismissToast(id1);
  assert.equal(useUiStore.getState().toasts.some((t) => t.id === id1), false);
  useUiStore.getState().dismissToast(id2);
});
