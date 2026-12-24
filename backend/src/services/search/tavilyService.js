import { env } from '../../config/env.js';
import { AiServiceError } from '../ai/aiErrors.js';

const TAVILY_SEARCH_URL = 'https://api.tavily.com/search';
const MAX_QUERY_LENGTH = 400;
const MAX_SNIPPET_LENGTH = 1500;

export function sanitizeWebUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function sanitizeSnippetText(text) {
  if (typeof text !== 'string') return '';
  return text
    .replace(/<\/?untrusted_web_results>/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_SNIPPET_LENGTH);
}

function normalizeSearchQuery(rawQuery) {
  if (typeof rawQuery !== 'string' || !rawQuery.trim()) {
    throw new AiServiceError('Search query cannot be empty.', {
      statusCode: 400,
      code: 'EMPTY_SEARCH_QUERY',
      provider: 'tavily',
    });
  }
  return rawQuery.replace(/\s+/g, ' ').trim().slice(0, MAX_QUERY_LENGTH);
}

function normalizeTavilyHttpError(status, detailMessage = '') {
  if (status === 400) {
    return new AiServiceError(
      detailMessage || 'Invalid web search parameters sent to Tavily.',
      { statusCode: 400, code: 'SEARCH_INVALID_QUERY', provider: 'tavily' }
    );
  }
  if (status === 401 || status === 403) {
    return new AiServiceError(
      'Tavily authentication failed. Check TAVILY_API_KEY in backend/.env.',
      { statusCode: 502, code: 'SEARCH_AUTH_FAILED', provider: 'tavily' }
    );
  }
  if (status === 429 || status === 432 || status === 433) {
    return new AiServiceError(
      'Web search rate limit or plan quota exceeded on Tavily. Please wait or switch off Search mode.',
      { statusCode: 429, code: 'SEARCH_RATE_LIMITED', provider: 'tavily', retryable: true }
    );
  }
  return new AiServiceError(
    'Web search service is temporarily unavailable.',
    { statusCode: 502, code: 'SEARCH_UPSTREAM_ERROR', provider: 'tavily', retryable: true }
  );
}

/**
 * Creates a modular Tavily Search service.
 * Accepts fetchImpl & apiKey injection for deterministic testing.
 */
export function createTavilyService({
  fetchImpl = globalThis.fetch,
  getApiKey = () => env.tavilyApiKey,
  getTimeoutMs = () => env.tavilyTimeoutMs,
} = {}) {
  return {
    isConfigured() {
      return Boolean(getApiKey());
    },

    async search(
      rawQuery,
      { maxResults = 5, searchDepth = 'basic', topic = 'general' } = {}
    ) {
      const apiKey = getApiKey();
      if (!apiKey) {
        throw new AiServiceError(
          'TAVILY_API_KEY is not configured in backend/.env. Add your server-side Tavily key to use Search mode.',
          { statusCode: 503, code: 'SEARCH_KEY_MISSING', provider: 'tavily' }
        );
      }

      const query = normalizeSearchQuery(rawQuery);
      const safeMaxResults = Math.min(8, Math.max(1, Number(maxResults) || 5));
      const safeDepth = searchDepth === 'advanced' ? 'advanced' : 'basic';
      const safeTopic = topic === 'news' ? 'news' : 'general';
      const timeoutMs = getTimeoutMs();

      try {
        const response = await fetchImpl(TAVILY_SEARCH_URL, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            query,
            search_depth: safeDepth,
            topic: safeTopic,
            max_results: safeMaxResults,
            include_answer: false,
            include_raw_content: false,
          }),
          signal: AbortSignal.timeout(timeoutMs),
        });

        const payload = await response.json().catch(() => ({}));

        if (!response.ok) {
          const detail = payload?.detail?.error || payload?.error || '';
          throw normalizeTavilyHttpError(response.status, detail);
        }

        const rawResults = Array.isArray(payload?.results) ? payload.results : [];
        const normalizedResults = [];

        for (const item of rawResults) {
          const safeUrl = sanitizeWebUrl(item?.url);
          if (!safeUrl) continue;

          const domain = new URL(safeUrl).hostname.replace(/^www\./, '');
          normalizedResults.push({
            index: normalizedResults.length + 1,
            title: sanitizeSnippetText(item?.title) || domain,
            url: safeUrl,
            domain,
            snippet: sanitizeSnippetText(item?.content),
            score: typeof item?.score === 'number' ? Number(item.score.toFixed(3)) : null,
          });
        }

        return {
          provider: 'tavily',
          query: payload?.query || query,
          results: normalizedResults,
          responseTime: payload?.response_time ?? null,
        };
      } catch (error) {
        if (error instanceof AiServiceError) throw error;
        if (error?.name === 'AbortError' || error?.name === 'TimeoutError') {
          throw new AiServiceError('Tavily web search timed out. Please try again.', {
            statusCode: 504,
            code: 'SEARCH_TIMEOUT',
            provider: 'tavily',
            retryable: true,
          });
        }
        throw new AiServiceError('Failed to connect to Tavily web search.', {
          statusCode: 502,
          code: 'SEARCH_NETWORK_ERROR',
          provider: 'tavily',
          retryable: true,
        });
      }
    },
  };
}

export const tavilyService = createTavilyService();
