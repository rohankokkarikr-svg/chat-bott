import { apiRequestJson } from './sseClient.js';

export async function fetchFoldersApi({ accessToken }) {
  return apiRequestJson('/api/folders', {
    method: 'GET',
    accessToken,
  });
}

export async function createFolderApi({ accessToken, name, color }) {
  return apiRequestJson('/api/folders', {
    method: 'POST',
    accessToken,
    body: {
      name,
      ...(color ? { color } : {}),
    },
  });
}

export async function updateFolderApi({ accessToken, folderId, name, color }) {
  const payload = {};
  if (name !== undefined) payload.name = name;
  if (color !== undefined) payload.color = color;

  return apiRequestJson(`/api/folders/${encodeURIComponent(folderId)}`, {
    method: 'PATCH',
    accessToken,
    body: payload,
  });
}

export async function deleteFolderApi({ accessToken, folderId }) {
  return apiRequestJson(`/api/folders/${encodeURIComponent(folderId)}`, {
    method: 'DELETE',
    accessToken,
  });
}
