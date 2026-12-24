import multer from 'multer';
import { AiServiceError } from '../services/ai/aiErrors.js';

/**
 * Global Express error-handling middleware.
 * Returns clean JSON responses without leaking API keys or internal stack traces.
 */
export function errorHandler(err, _req, res, _next) {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      ok: false,
      code: 'INVALID_JSON',
      error: 'Malformed JSON request body.',
    });
  }

  if (err instanceof multer.MulterError) {
    const statusCode = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Uploaded file exceeds the maximum allowed file size.'
        : err.message || 'Invalid file upload request.';
    return res.status(statusCode).json({
      ok: false,
      code: err.code || 'UPLOAD_ERROR',
      error: message,
    });
  }

  if (err instanceof AiServiceError) {
    return res.status(err.statusCode).json({
      ok: false,
      code: err.code,
      provider: err.provider,
      retryable: err.retryable,
      error: err.message,
    });
  }

  console.error('Unhandled backend error:', err?.message || 'Unknown error');

  return res.status(500).json({
    ok: false,
    code: 'INTERNAL_SERVER_ERROR',
    error: 'An unexpected server error occurred.',
  });
}
