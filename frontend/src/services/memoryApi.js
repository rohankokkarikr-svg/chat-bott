import { apiRequestJson } from './sseClient.js';

export async function fetchMemoriesApi({ accessToken }) {
  return apiRequestJson('/api/memories', {
    method: 'GET',
    accessToken,
  });
}

export async function approveMemoryApi({
  accessToken,
  category,
  content,
  sourceConversationId = null,
}) {
  return apiRequestJson('/api/memories', {
    method: 'POST',
    accessToken,
    body: {
      category,
      content,
      sourceConversationId,
      approvedByUser: true,
    },
  });
}

export async function updateMemoryApi({
  accessToken,
  memoryId,
  content,
  category,
  isActive,
}) {
  const payload = {};
  if (content !== undefined) payload.content = content;
  if (category !== undefined) payload.category = category;
  if (isActive !== undefined) payload.isActive = isActive;

  return apiRequestJson(`/api/memories/${encodeURIComponent(memoryId)}`, {
    method: 'PATCH',
    accessToken,
    body: payload,
  });
}

export async function deleteMemoryApi({ accessToken, memoryId }) {
  return apiRequestJson(`/api/memories/${encodeURIComponent(memoryId)}`, {
    method: 'DELETE',
    accessToken,
  });
}

export async function updateMemorySettingsApi({ accessToken, memoryEnabled }) {
  return apiRequestJson('/api/memories/settings', {
    method: 'PATCH',
    accessToken,
    body: { memoryEnabled: Boolean(memoryEnabled) },
  });
}

export async function syncMemoriesToPineconeApi({ accessToken }) {
  return apiRequestJson('/api/memories/sync', {
    method: 'POST',
    accessToken,
    body: {},
  });
}

export async function fetchKnowledgeSnippetsApi({ accessToken }) {
  return apiRequestJson('/api/memories/knowledge', {
    method: 'GET',
    accessToken,
  });
}

export async function createKnowledgeSnippetApi({
  accessToken,
  title,
  content,
  tags = [],
}) {
  return apiRequestJson('/api/memories/knowledge', {
    method: 'POST',
    accessToken,
    body: {
      title,
      content,
      tags,
    },
  });
}

export async function deleteKnowledgeSnippetApi({ accessToken, snippetId }) {
  return apiRequestJson(`/api/memories/knowledge/${encodeURIComponent(snippetId)}`, {
    method: 'DELETE',
    accessToken,
  });
}

export async function searchKnowledgeSemanticApi({
  accessToken,
  query,
  topK = 6,
}) {
  return apiRequestJson('/api/memories/knowledge/search', {
    method: 'POST',
    accessToken,
    body: {
      query,
      topK,
    },
  });
}
