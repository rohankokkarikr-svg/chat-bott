import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { env } from '../../config/env.js';
import { AiServiceError } from '../ai/aiErrors.js';

const require = createRequire(import.meta.url);
const workerFileUrl = pathToFileURL(
  require.resolve('pdfjs-dist/legacy/build/pdf.worker.mjs')
).href;
GlobalWorkerOptions.workerSrc = workerFileUrl;

const ALLOWED_MIME_TYPES = new Set(['application/pdf', 'application/x-pdf']);

export function validatePdfUpload(file, maxBytes = env.maxPdfSizeBytes) {
  if (!file || !Buffer.isBuffer(file.buffer)) {
    throw new AiServiceError('Please select a PDF file to upload.', {
      statusCode: 400,
      code: 'PDF_FILE_REQUIRED',
    });
  }

  if (file.size <= 0 || file.buffer.length === 0) {
    throw new AiServiceError('Uploaded PDF file is empty.', {
      statusCode: 400,
      code: 'PDF_EMPTY_FILE',
    });
  }

  if (file.buffer.length > maxBytes) {
    const maxMb = Math.round(maxBytes / (1024 * 1024));
    throw new AiServiceError(`PDF exceeds maximum allowed size of ${maxMb} MB.`, {
      statusCode: 413,
      code: 'PDF_TOO_LARGE',
    });
  }

  const fileName = String(file.originalname || '').toLowerCase();
  const mimeType = String(file.mimetype || '').toLowerCase();
  if (!fileName.endsWith('.pdf') || (mimeType && !ALLOWED_MIME_TYPES.has(mimeType))) {
    throw new AiServiceError('Only valid PDF (.pdf) files are allowed.', {
      statusCode: 400,
      code: 'PDF_INVALID_TYPE',
    });
  }

  // Verify actual PDF magic header (%PDF-) to reject spoofed non-PDF files
  const headerSnippet = file.buffer.subarray(0, 1024).toString('ascii');
  if (!headerSnippet.includes('%PDF-')) {
    throw new AiServiceError('File content is not a valid PDF document.', {
      statusCode: 400,
      code: 'PDF_INVALID_HEADER',
    });
  }
}

function joinPageTextItems(items = []) {
  const parts = [];
  for (const item of items) {
    if (!item || typeof item.str !== 'string') continue;
    parts.push(item.str);
    parts.push(item.hasEOL ? '\n' : ' ');
  }
  return parts
    .join('')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

/**
 * Extracts text per page and document metadata from a PDF Buffer using pdfjs-dist.
 */
export async function extractPdfTextByPage(buffer) {
  let pdfDoc = null;
  try {
    const loadingTask = getDocument({
      data: new Uint8Array(buffer),
      verbosity: 0,
      isEvalSupported: false,
      useSystemFonts: true,
    });

    pdfDoc = await loadingTask.promise;
    const pageCount = pdfDoc.numPages;
    const pages = [];

    for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
      const page = await pdfDoc.getPage(pageNumber);
      const textContent = await page.getTextContent();
      const text = joinPageTextItems(textContent?.items);
      if (text) {
        pages.push({ pageNumber, text });
      }
      page.cleanup();
    }

    let metadata = { title: '', author: '' };
    try {
      const meta = await pdfDoc.getMetadata();
      metadata = {
        title: String(meta?.info?.Title || '').trim(),
        author: String(meta?.info?.Author || '').trim(),
      };
    } catch {
      // Metadata extraction is optional
    }

    if (pages.length === 0) {
      throw new AiServiceError(
        'No extractable text was found in this PDF. Scanned or image-only PDFs are not supported yet.',
        { statusCode: 422, code: 'PDF_NO_EXTRACTABLE_TEXT' }
      );
    }

    return {
      pageCount,
      pages,
      metadata,
    };
  } catch (error) {
    if (error instanceof AiServiceError) throw error;
    throw new AiServiceError('Could not read or parse the uploaded PDF file.', {
      statusCode: 400,
      code: 'PDF_PARSE_FAILED',
    });
  } finally {
    if (pdfDoc) {
      try {
        await pdfDoc.destroy();
      } catch {
        // Ignore cleanup errors
      }
    }
  }
}
