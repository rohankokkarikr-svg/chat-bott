import { apiRequestJson } from './sseClient.js';

export async function fetchSettingsApi({ accessToken }) {
  return apiRequestJson('/api/settings', {
    method: 'GET',
    accessToken,
  });
}

export async function updateSettingsApi({ accessToken, settings }) {
  return apiRequestJson('/api/settings', {
    method: 'PATCH',
    accessToken,
    body: settings,
  });
}
