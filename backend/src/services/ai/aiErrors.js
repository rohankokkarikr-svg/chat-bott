/**
 * Standardized error class for AI provider operations.
 * Ensures clean HTTP status codes and avoids leaking sensitive API secrets.
 */
export class AiServiceError extends Error {
  constructor(message, { statusCode = 500, code = 'AI_PROVIDER_ERROR', provider = null, retryable = false } = {}) {
    super(message);
    this.name = 'AiServiceError';
    this.statusCode = statusCode;
    this.code = code;
    this.provider = provider;
    this.retryable = retryable;
  }
}

/**
 * Normalizes SDK / HTTP / timeout errors into safe, user-readable AiServiceError instances.
 */
export function normalizeProviderError(error, providerName) {
  if (error instanceof AiServiceError) return error;

  const rawMessage = String(error?.message || '');
  const lower = rawMessage.toLowerCase();
  const status = Number(error?.status || error?.statusCode || 0);

  if (
    error?.name === 'AbortError' ||
    error?.name === 'TimeoutError' ||
    lower.includes('timeout') ||
    lower.includes('aborted')
  ) {
    return new AiServiceError(
      'The AI provider request timed out. Please try again or increase AI_TIMEOUT_MS.',
      { statusCode: 504, code: 'AI_TIMEOUT', provider: providerName, retryable: true }
    );
  }

  if (status === 401 || status === 403 || lower.includes('api key') || lower.includes('permission denied')) {
    return new AiServiceError(
      'AI provider authentication failed. Check that your server-side API key in backend/.env is valid.',
      { statusCode: 502, code: 'AI_AUTH_FAILED', provider: providerName, retryable: false }
    );
  }

  if (
    status === 400 &&
    (lower.includes('image') ||
      lower.includes('multimodal') ||
      lower.includes('mime') ||
      lower.includes('inline'))
  ) {
    return new AiServiceError(
      'The configured model rejected image input. Verify AI_VISION_MODEL in backend/.env points to a vision-capable Gemini model.',
      { statusCode: 400, code: 'VISION_NOT_SUPPORTED', provider: providerName, retryable: false }
    );
  }

  if (status === 404 || lower.includes('not found') || lower.includes('is not supported')) {
    return new AiServiceError(
      'The configured AI model was not found or is not supported for this action. Verify AI_MODEL against your available models list.',
      { statusCode: 400, code: 'AI_MODEL_INVALID', provider: providerName, retryable: false }
    );
  }

  if (status === 429 || lower.includes('rate limit') || lower.includes('quota') || lower.includes('resource_exhausted')) {
    return new AiServiceError(
      'AI provider rate limit or quota exceeded (HTTP 429). Please wait and try again.',
      { statusCode: 429, code: 'AI_RATE_LIMITED', provider: providerName, retryable: true }
    );
  }

  return new AiServiceError(
    'Failed to communicate with the configured AI provider.',
    { statusCode: 502, code: 'AI_UPSTREAM_ERROR', provider: providerName, retryable: true }
  );
}
