import { apiRequestJson } from './sseClient';

export async function fetchAdminAccessApi({ accessToken }) {
  return apiRequestJson('/api/admin/access', {
    method: 'GET',
    accessToken,
  });
}

export async function fetchAdminOverviewApi({ accessToken }) {
  return apiRequestJson('/api/admin/overview', {
    method: 'GET',
    accessToken,
  });
}

export async function checkAdminProviderHealthApi({ accessToken }) {
  return apiRequestJson('/api/admin/provider-check', {
    method: 'POST',
    accessToken,
  });
}
