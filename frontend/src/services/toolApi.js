import { apiRequestJson } from './sseClient';

export async function fetchToolsApi({ accessToken }) {
  return apiRequestJson('/api/tools', {
    method: 'GET',
    accessToken,
  });
}

export async function runToolApi({ accessToken, toolId, inputs, signal }) {
  return apiRequestJson('/api/tools/run', {
    method: 'POST',
    accessToken,
    body: { toolId, inputs },
    signal,
  });
}
