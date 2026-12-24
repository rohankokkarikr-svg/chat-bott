const DEFAULT_CHUNK_SIZE = 1000;
const DEFAULT_CHUNK_OVERLAP = 150;
const MAX_CHUNKS_PER_DOCUMENT = 250;

/**
 * Removes injection-delimiter tags and normalizes whitespace in extracted PDF text.
 */
export function sanitizeDocumentText(text) {
  if (typeof text !== 'string') return '';
  return text
    .replace(/<\/?untrusted_document_chunks>/gi, '')
    .replace(/\u0000/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function splitSinglePageText(text, chunkSize, overlap) {
  if (!text) return [];
  if (text.length <= chunkSize) return [text];

  const chunks = [];
  let start = 0;

  while (start < text.length) {
    let end = Math.min(text.length, start + chunkSize);

    if (end < text.length) {
      const slice = text.slice(start, end);
      const breakIdx = Math.max(
        slice.lastIndexOf('\n\n'),
        slice.lastIndexOf('. '),
        slice.lastIndexOf(' ')
      );
      if (breakIdx > Math.floor(chunkSize * 0.45)) {
        end = start + breakIdx + 1;
      }
    }

    const piece = text.slice(start, end).trim();
    if (piece) {
      chunks.push(piece);
    }

    if (end >= text.length) break;
    start = Math.max(end - overlap, start + 1);
  }

  return chunks;
}

/**
 * Splits extracted PDF pages into manageable overlapping chunks while preserving
 * page numbers and document metadata for RAG citations.
 */
export function chunkExtractedPages(
  pages,
  {
    fileName = 'document.pdf',
    title = '',
    chunkSize = DEFAULT_CHUNK_SIZE,
    overlap = DEFAULT_CHUNK_OVERLAP,
    maxChunks = MAX_CHUNKS_PER_DOCUMENT,
  } = {}
) {
  const safeSize = Math.max(200, chunkSize);
  const safeOverlap = Math.min(Math.floor(safeSize / 2), Math.max(0, overlap));
  const result = [];

  for (const page of pages || []) {
    const cleanText = sanitizeDocumentText(page?.text || '');
    if (!cleanText) continue;

    const pagePieces = splitSinglePageText(cleanText, safeSize, safeOverlap);
    for (const content of pagePieces) {
      if (result.length >= maxChunks) {
        return result;
      }

      result.push({
        chunkIndex: result.length,
        pageNumber: page.pageNumber,
        content,
        metadata: {
          fileName,
          ...(title ? { title } : {}),
          pageNumber: page.pageNumber,
        },
      });
    }
  }

  return result;
}
