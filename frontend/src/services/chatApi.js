import { streamPostSse } from './sseClient.js';

/**
 * Streams a chat completion (text, Tavily search, or multimodal image vision) via SSE.
 */
export async function streamChatMessage({
  message,
  images = [],
  conversationId,
  searchMode = false,
  knowledgeMode = true,
  documentId = null,
  folderId = null,
  personality = null,
  accessToken,
  systemInstruction,
  signal,
  onMeta,
  onToken,
  onDone,
}) {
  if (Array.isArray(images) && images.length > 0) {
    const formData = new FormData();
    formData.append('message', message || '');
    if (conversationId) formData.append('conversationId', conversationId);
    if (folderId) formData.append('folderId', folderId);
    if (personality) formData.append('personality', personality);
    if (systemInstruction) formData.append('systemInstruction', systemInstruction);
    for (const file of images) {
      formData.append('images', file);
    }

    return streamPostSse({
      path: '/api/chat/stream',
      body: formData,
      accessToken,
      signal,
      onMeta,
      onToken,
      onDone,
    });
  }

  return streamPostSse({
    path: '/api/chat/stream',
    body: {
      message,
      ...(conversationId ? { conversationId } : {}),
      ...(searchMode ? { searchMode: true } : {}),
      ...(knowledgeMode === false ? { knowledgeMode: false } : {}),
      ...(documentId && !searchMode ? { documentId } : {}),
      ...(folderId ? { folderId } : {}),
      ...(personality ? { personality } : {}),
      ...(systemInstruction ? { systemInstruction } : {}),
    },
    accessToken,
    signal,
    onMeta,
    onToken,
    onDone,
  });
}
