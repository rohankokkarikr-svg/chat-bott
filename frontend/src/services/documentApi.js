import { apiRequestJson, authorizedFetch, streamPostSse } from './sseClient';

export async function fetchDocumentsApi({ accessToken }) {
  return apiRequestJson('/api/documents', { accessToken });
}

export async function uploadPdfApi({ accessToken, file }) {
  const formData = new FormData();
  formData.append('file', file);

  const response = await authorizedFetch('/api/documents/upload', {
    method: 'POST',
    accessToken,
    body: formData,
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const fallback =
      response.status === 401
        ? 'Your session has expired. Please sign in again.'
        : `Upload failed (${response.status}).`;
    throw new Error(payload?.error || fallback);
  }

  return payload;
}

export async function deleteDocumentApi({ accessToken, documentId }) {
  return apiRequestJson(`/api/documents/${encodeURIComponent(documentId)}`, {
    method: 'DELETE',
    accessToken,
  });
}

export async function summarizeDocumentApi({
  accessToken,
  documentId,
  forceRefresh = false,
}) {
  return apiRequestJson(
    `/api/documents/${encodeURIComponent(documentId)}/summarize`,
    {
      method: 'POST',
      accessToken,
      body: { forceRefresh },
    }
  );
}

export async function streamAskDocumentApi({
  accessToken,
  documentId,
  question,
  systemInstruction,
  signal,
  onMeta,
  onToken,
  onDone,
}) {
  return streamPostSse({
    path: `/api/documents/${encodeURIComponent(documentId)}/ask`,
    body: {
      question,
      ...(systemInstruction ? { systemInstruction } : {}),
    },
    accessToken,
    signal,
    onMeta,
    onToken,
    onDone,
  });
}
