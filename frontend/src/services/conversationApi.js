import { apiRequestJson, streamPostSse } from './sseClient.js';

export async function fetchConversationsApi({
  accessToken,
  search = '',
  folderId,
  favoritesOnly = false,
}) {
  const params = new URLSearchParams();
  if (search.trim()) params.set('search', search.trim());
  if (folderId) params.set('folderId', folderId);
  if (favoritesOnly) params.set('favorite', 'true');
  const qs = params.toString();
  return apiRequestJson(`/api/conversations${qs ? `?${qs}` : ''}`, {
    accessToken,
  });
}

export async function createConversationApi({ accessToken, title, personality, folderId }) {
  return apiRequestJson('/api/conversations', {
    method: 'POST',
    accessToken,
    body: {
      ...(title ? { title } : {}),
      ...(personality ? { personality } : {}),
      ...(folderId ? { folderId } : {}),
    },
  });
}

export async function fetchConversationByIdApi({ accessToken, conversationId }) {
  return apiRequestJson(`/api/conversations/${encodeURIComponent(conversationId)}`, {
    accessToken,
  });
}

export async function updateConversationApi({
  accessToken,
  conversationId,
  title,
  isFavorite,
  folderId,
  personality,
}) {
  return apiRequestJson(`/api/conversations/${encodeURIComponent(conversationId)}`, {
    method: 'PATCH',
    accessToken,
    body: {
      ...(title !== undefined ? { title } : {}),
      ...(isFavorite !== undefined ? { isFavorite } : {}),
      ...(folderId !== undefined ? { folderId } : {}),
      ...(personality !== undefined ? { personality } : {}),
    },
  });
}

export async function deleteConversationApi({ accessToken, conversationId }) {
  return apiRequestJson(`/api/conversations/${encodeURIComponent(conversationId)}`, {
    method: 'DELETE',
    accessToken,
  });
}

export async function streamRegenerateMessageApi({
  accessToken,
  conversationId,
  messageId,
  systemInstruction,
  signal,
  onMeta,
  onToken,
  onDone,
}) {
  return streamPostSse({
    path: `/api/conversations/${encodeURIComponent(conversationId)}/regenerate`,
    body: {
      ...(messageId ? { messageId } : {}),
      ...(systemInstruction ? { systemInstruction } : {}),
    },
    accessToken,
    signal,
    onMeta,
    onToken,
    onDone,
  });
}

export async function submitMessageFeedbackApi({
  accessToken,
  conversationId,
  messageId,
  rating,
  category,
  comment,
}) {
  return apiRequestJson(`/api/conversations/${encodeURIComponent(conversationId)}/feedback`, {
    method: 'POST',
    accessToken,
    body: {
      messageId,
      rating,
      ...(category ? { category } : {}),
      ...(comment ? { comment } : {}),
    },
  });
}
