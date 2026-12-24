const API_BASE_URL = (import.meta.env?.VITE_API_BASE_URL || 'http://localhost:5000').replace(
  /\/+$/,
  ''
);

let activeRefreshPromise = null;

async function refreshExpiredSession() {
  if (typeof window === 'undefined' || !import.meta.env?.VITE_SUPABASE_URL) {
    return null;
  }

  if (!activeRefreshPromise) {
    activeRefreshPromise = (async () => {
      try {
        const { supabase } = await import('../lib/supabaseClient.js');
        if (!supabase) return null;
        const { data, error } = await supabase.auth.refreshSession();
        if (error || !data?.session?.access_token) {
          await supabase.auth.signOut().catch(() => {});
          return null;
        }
        return data.session.access_token;
      } catch {
        return null;
      } finally {
        activeRefreshPromise = null;
      }
    })();
  }

  return activeRefreshPromise;
}

export async function authorizedFetch(
  path,
  { method = 'GET', accessToken, headers = {}, body, signal } = {}
) {
  if (!accessToken) {
    throw new Error('Authentication session missing. Please sign in again.');
  }

  const doFetch = (token) =>
    fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: {
        ...headers,
        Authorization: `Bearer ${token}`,
      },
      ...(body !== undefined ? { body } : {}),
      signal,
    });

  let response = await doFetch(accessToken);

  if (response.status === 401) {
    const freshToken = await refreshExpiredSession();
    if (freshToken) {
      response = await doFetch(freshToken);
    }
  }

  return response;
}

export function getApiBaseUrl() {
  return API_BASE_URL;
}

export async function apiRequestJson(path, { method = 'GET', accessToken, body, signal } = {}) {
  const response = await authorizedFetch(path, {
    method,
    accessToken,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal,
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const fallback =
      response.status === 401
        ? 'Your session has expired. Please sign in again.'
        : `Request failed (${response.status}).`;
    const err = new Error(payload?.error || fallback);
    err.status = response.status;
    err.code = payload?.code || null;
    throw err;
  }

  return payload;
}

function parseSseFrame(rawFrame) {
  const lines = rawFrame.split('\n');
  let eventName = 'message';
  const dataLines = [];

  for (const line of lines) {
    if (!line || line.startsWith(':')) continue;
    if (line.startsWith('event:')) {
      eventName = line.slice('event:'.length).trim();
    } else if (line.startsWith('data:')) {
      dataLines.push(line.slice('data:'.length).trimStart());
    }
  }

  if (dataLines.length === 0) return null;

  const rawData = dataLines.join('\n');
  try {
    return { event: eventName, data: JSON.parse(rawData) };
  } catch {
    return { event: eventName, data: { text: rawData } };
  }
}

/**
 * Shared Server-Sent Events POST streaming helper for chat & regenerate requests.
 */
export async function streamPostSse({
  path,
  body,
  accessToken,
  signal,
  onMeta,
  onToken,
  onDone,
}) {
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  const response = await authorizedFetch(path, {
    method: 'POST',
    accessToken,
    headers: {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      Accept: 'text/event-stream',
    },
    body: isFormData ? body : JSON.stringify(body),
    signal,
  });

  if (!response.ok) {
    let errorMessage =
      response.status === 401
        ? 'Your session has expired. Please sign in again.'
        : `Request failed (${response.status}).`;
    try {
      const errorBody = await response.json();
      if (errorBody?.error) errorMessage = errorBody.error;
    } catch {
      // Keep status-based fallback message
    }
    throw new Error(errorMessage);
  }

  if (!response.body) {
    throw new Error('Streaming response body is unavailable in this browser.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  const dispatchFrame = (frameText) => {
    const parsed = parseSseFrame(frameText);
    if (!parsed) return;

    if (parsed.event === 'meta') {
      onMeta?.(parsed.data);
    } else if (parsed.event === 'token') {
      onToken?.(parsed.data?.text || '');
    } else if (parsed.event === 'error') {
      throw new Error(parsed.data?.error || 'AI streaming failed.');
    } else if (parsed.event === 'done') {
      onDone?.(parsed.data);
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');

    let delimiterIndex;
    while ((delimiterIndex = buffer.indexOf('\n\n')) !== -1) {
      const frame = buffer.slice(0, delimiterIndex);
      buffer = buffer.slice(delimiterIndex + 2);
      if (frame.trim()) {
        dispatchFrame(frame);
      }
    }
  }

  const remaining = buffer.trim();
  if (remaining) {
    dispatchFrame(remaining);
  }
}
