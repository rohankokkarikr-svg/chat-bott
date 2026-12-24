import { env } from '../../config/env.js';
import { AiServiceError } from '../ai/aiErrors.js';

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

export const MAX_IMAGES_PER_MESSAGE = 4;

/**
 * Inspects binary magic bytes to determine the true image format regardless of filename.
 */
export function detectImageMimeFromBytes(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  // GIF: GIF87a / GIF89a
  const ascii4 = buffer.subarray(0, 4).toString('ascii');
  if (ascii4 === 'GIF8') {
    return 'image/gif';
  }

  // WebP: RIFF....WEBP
  if (
    ascii4 === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }

  return null;
}

function sanitizeImageName(rawName = 'image') {
  const base = rawName.split(/[\\/]/).pop() || 'image';
  return base.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'image';
}

/**
 * Validates uploaded image files (count, size, MIME type, and magic bytes) and returns
 * sanitized base64 payloads ready for vision provider consumption.
 */
export function validateAndPrepareImages(
  files = [],
  { maxBytes = env.maxImageSizeBytes, maxFiles = MAX_IMAGES_PER_MESSAGE } = {}
) {
  if (!Array.isArray(files) || files.length === 0) {
    return [];
  }

  if (files.length > maxFiles) {
    throw new AiServiceError(`You can upload at most ${maxFiles} images per message.`, {
      statusCode: 400,
      code: 'TOO_MANY_IMAGES',
    });
  }

  const maxMb = Math.round(maxBytes / (1024 * 1024));

  return files.map((file) => {
    if (!file || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
      throw new AiServiceError('Uploaded image file is empty or unreadable.', {
        statusCode: 400,
        code: 'IMAGE_EMPTY',
      });
    }

    if (file.buffer.length > maxBytes) {
      throw new AiServiceError(
        `Image "${file.originalname || 'file'}" exceeds maximum allowed size of ${maxMb} MB.`,
        { statusCode: 413, code: 'IMAGE_TOO_LARGE' }
      );
    }

    const declaredMime = String(file.mimetype || '').toLowerCase();
    if (declaredMime && !ALLOWED_IMAGE_MIME_TYPES.has(declaredMime)) {
      throw new AiServiceError(
        'Unsupported image format. Only PNG, JPEG, WebP, and GIF images are allowed.',
        { statusCode: 400, code: 'IMAGE_INVALID_TYPE' }
      );
    }

    const detectedMime = detectImageMimeFromBytes(file.buffer);
    if (!detectedMime || !ALLOWED_IMAGE_MIME_TYPES.has(detectedMime)) {
      throw new AiServiceError(
        'File contents do not match a valid PNG, JPEG, WebP, or GIF image.',
        { statusCode: 400, code: 'IMAGE_INVALID_SIGNATURE' }
      );
    }

    return {
      fileName: sanitizeImageName(file.originalname),
      mimeType: detectedMime,
      sizeBytes: file.buffer.length,
      base64Data: file.buffer.toString('base64'),
    };
  });
}
