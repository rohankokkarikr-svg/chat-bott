import assert from 'node:assert/strict';
import test from 'node:test';
import { useChatStore } from '../src/store/useChatStore.js';
import { useMemoryStore } from '../src/store/useMemoryStore.js';
import { useUiStore } from '../src/store/useUiStore.js';

test('useChatStore isolates conversation context, prevents stale switch overwrites, and starts fresh chats cleanly', async () => {
  const originalFetch = globalThis.fetch;

  useChatStore.getState().resetAllOnSignOut();

  try {
    // 1. Draft conversation attaches doc-a and accumulates pending proposal/draft
    useUiStore.getState().setComposerDraft('Question about React');
    useMemoryStore.getState().setPendingProposal({
      category: 'preference',
      content: 'Prefer concise examples',
    });
    useChatStore.getState().setConversationDocumentId('doc-a');
    assert.equal(useChatStore.getState().documentByConversation.__draft__, 'doc-a');

    // 2. Starting a fresh conversation must clear draft PDF, composer draft, proposal, and context state
    useChatStore.getState().startNewChat();
    assert.equal(useChatStore.getState().activeConversationId, null);
    assert.equal(useChatStore.getState().messages.length, 0);
    assert.equal(useChatStore.getState().activeContextState, null);
    assert.equal(useChatStore.getState().documentByConversation.__draft__, undefined);
    assert.equal(useUiStore.getState().composerDraft, '');
    assert.equal(useMemoryStore.getState().pendingProposal, null);

    // 3. Rapid conversation switching: slow fetch for conv-1 resolves AFTER conv-2 and must NOT overwrite conv-2!
    let resolveConv1;
    let resolveConv2;

    globalThis.fetch = (url) => {
      if (url.includes('/api/conversations/conv-1')) {
        return new Promise((resolve) => {
          resolveConv1 = () =>
            resolve({
              ok: true,
              status: 200,
              json: async () => ({
                ok: true,
                conversation: { id: 'conv-1', title: 'Conv 1', personality: 'Coding Expert' },
                messages: [{ id: 'm1', role: 'user', content: 'Old conv 1', created_at: new Date().toISOString() }],
                contextState: { hasSummary: true, summarizedCount: 4, topics: ['React'], lastDocumentId: 'doc-1' },
              }),
            });
        });
      }
      if (url.includes('/api/conversations/conv-2')) {
        return new Promise((resolve) => {
          resolveConv2 = () =>
            resolve({
              ok: true,
              status: 200,
              json: async () => ({
                ok: true,
                conversation: { id: 'conv-2', title: 'Conv 2', personality: 'Study Tutor' },
                messages: [{ id: 'm2', role: 'user', content: 'Active conv 2', created_at: new Date().toISOString() }],
                contextState: { hasSummary: false, summarizedCount: 0, topics: ['SQL'], lastDocumentId: 'doc-2' },
              }),
            });
        });
      }
      throw new Error(`Unexpected fetch ${url}`);
    };

    const p1 = useChatStore.getState().openConversation({ accessToken: 'tok', conversationId: 'conv-1' });
    const p2 = useChatStore.getState().openConversation({ accessToken: 'tok', conversationId: 'conv-2' });

    resolveConv2();
    await p2;
    assert.equal(useChatStore.getState().activeConversationId, 'conv-2');
    assert.equal(useChatStore.getState().messages[0].content, 'Active conv 2');
    assert.equal(useChatStore.getState().documentByConversation['conv-2'], 'doc-2');

    // Late conv-1 response arrives and must be ignored cleanly
    resolveConv1();
    await p1;
    assert.equal(useChatStore.getState().activeConversationId, 'conv-2');
    assert.equal(useChatStore.getState().messages[0].content, 'Active conv 2');

    // 4. Explicit switch back to conv-1 restores conv-1 history, summary context, and attached PDF
    const p1Again = useChatStore.getState().openConversation({ accessToken: 'tok', conversationId: 'conv-1' });
    resolveConv1();
    await p1Again;
    assert.equal(useChatStore.getState().activeConversationId, 'conv-1');
    assert.equal(useChatStore.getState().messages[0].content, 'Old conv 1');
    assert.equal(useChatStore.getState().activeContextState.hasSummary, true);
    assert.equal(useChatStore.getState().documentByConversation['conv-1'], 'doc-1');

    // 5. Sign out clears all state cleanly
    useChatStore.getState().resetAllOnSignOut();
    assert.equal(useChatStore.getState().activeConversationId, null);
    assert.deepEqual(useChatStore.getState().documentByConversation, {});
  } finally {
    globalThis.fetch = originalFetch;
    useChatStore.getState().resetAllOnSignOut();
  }
});
