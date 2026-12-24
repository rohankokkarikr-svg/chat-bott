import crypto from 'node:crypto';
import { env } from '../../config/env.js';
import { AiServiceError } from '../ai/aiErrors.js';
import { aiService } from '../ai/aiService.js';
import { assertValidUuid } from '../conversationService.js';
import { createUserSupabaseClient } from '../supabaseUserClient.js';
import { pineconeService } from '../vector/pineconeService.js';
import {
  buildDocumentRagPrompt,
  buildDocumentSummaryPrompt,
} from './documentPromptBuilder.js';
import { extractPdfTextByPage, validatePdfUpload } from './pdfExtractor.js';
import { chunkExtractedPages } from './textChunker.js';

const STORAGE_BUCKET = 'user-documents';

function sanitizeFileName(rawName = 'document.pdf') {
  const base = rawName.split(/[\\/]/).pop() || 'document.pdf';
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/_{2,}/g, '_');
  return cleaned.slice(0, 120) || 'document.pdf';
}

function parseSummaryJson(rawText = '') {
  const stripped = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  try {
    const parsed = JSON.parse(stripped);
    if (parsed && typeof parsed.summary === 'string') {
      const topics = Array.isArray(parsed.topics)
        ? parsed.topics.filter((t) => typeof t === 'string' && t.trim()).slice(0, 10)
        : [];
      return {
        summary: parsed.summary.trim(),
        topics,
      };
    }
  } catch {
    // Fallback to raw markdown text if model returned plain markdown
  }

  return {
    summary: rawText.trim(),
    topics: [],
  };
}

/**
 * Modular PDF Analyzer & RAG service scoped strictly to the authenticated user.
 * Accepts dependency injection for deterministic testing.
 */
export function createDocumentService({
  getDb = createUserSupabaseClient,
  ai = aiService,
  vectorDb = pineconeService,
  extractPdf = extractPdfTextByPage,
  maxPdfSizeBytes = env.maxPdfSizeBytes,
  embeddingModel = env.aiEmbeddingModel,
  embeddingDimensions = env.aiEmbeddingDimensions,
} = {}) {
  return {
    async listDocuments({ userId, accessToken }) {
      const db = getDb(accessToken);
      const { data, error } = await db
        .from('documents')
        .select(
          'id, user_id, file_name, storage_path, mime_type, file_size_bytes, page_count, summary, key_topics, embedding_model, embedding_dimensions, status, error_message, created_at, updated_at'
        )
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

      if (error) {
        throw new AiServiceError('Failed to fetch your documents.', {
          statusCode: 500,
          code: 'DOCUMENT_LIST_FAILED',
        });
      }

      return (data || []).filter((doc) => !doc.mime_type || doc.mime_type === 'application/pdf');
    },

    async getDocument({ userId, accessToken, documentId }) {
      const cleanId = assertValidUuid(documentId, 'documentId');
      const db = getDb(accessToken);

      const { data, error } = await db
        .from('documents')
        .select(
          'id, user_id, file_name, storage_path, mime_type, file_size_bytes, page_count, summary, key_topics, embedding_model, embedding_dimensions, status, error_message, created_at, updated_at'
        )
        .eq('id', cleanId)
        .eq('user_id', userId)
        .maybeSingle();

      if (error) {
        throw new AiServiceError('Failed to fetch document details.', {
          statusCode: 500,
          code: 'DOCUMENT_FETCH_FAILED',
        });
      }

      if (!data) {
        throw new AiServiceError('Document not found.', {
          statusCode: 404,
          code: 'DOCUMENT_NOT_FOUND',
        });
      }

      return data;
    },

    async uploadDocument({ userId, accessToken, file }) {
      validatePdfUpload(file, maxPdfSizeBytes);

      const extracted = await extractPdf(file.buffer);
      const safeFileName = sanitizeFileName(file.originalname);
      const chunks = chunkExtractedPages(extracted.pages, {
        fileName: safeFileName,
        title: extracted.metadata?.title || '',
      });

      if (chunks.length === 0) {
        throw new AiServiceError('No text chunks could be extracted from this PDF.', {
          statusCode: 422,
          code: 'PDF_EMPTY_CHUNKS',
        });
      }

      // Fail fast before generating embeddings or uploading to Supabase Storage
      if (vectorDb.isConfigured && !vectorDb.isConfigured()) {
        throw new AiServiceError(
          'Pinecone vector database is not configured. Set PINECONE_API_KEY and PINECONE_INDEX in backend/.env.',
          { statusCode: 503, code: 'VECTOR_DB_NOT_CONFIGURED', provider: 'pinecone' }
        );
      }

      // Use Pinecone integrated embeddings directly when the configured index has an embed schema
      const useIntegratedEmbed = Boolean(
        vectorDb.usesIntegratedEmbeddings && (await vectorDb.usesIntegratedEmbeddings())
      );
      const vectorStatus = vectorDb.getStatus ? vectorDb.getStatus() : {};
      const activeEmbeddingModel = useIntegratedEmbed
        ? vectorStatus.integratedEmbedModel || 'pinecone-integrated'
        : embeddingModel;

      // Generate embeddings before persisting storage/DB so quotas fail cleanly
      const vectors = useIntegratedEmbed
        ? chunks.map(() => [])
        : await ai.embedTexts({
            texts: chunks.map((c) => c.content),
            model: embeddingModel,
            taskType: 'RETRIEVAL_DOCUMENT',
            title: extracted.metadata?.title || safeFileName,
            outputDimensionality: embeddingDimensions,
          });

      const db = getDb(accessToken);
      const documentId = crypto.randomUUID();
      const storagePath = `${userId}/${documentId}/${safeFileName}`;

      const { error: storageError } = await db.storage
        .from(STORAGE_BUCKET)
        .upload(storagePath, file.buffer, {
          contentType: 'application/pdf',
          upsert: false,
        });

      if (storageError) {
        throw new AiServiceError(
          'Failed to upload PDF to private Supabase Storage. Verify bucket `user-documents` and policies exist.',
          { statusCode: 502, code: 'STORAGE_UPLOAD_FAILED' }
        );
      }

      const { data: docRecord, error: docInsertError } = await db
        .from('documents')
        .insert({
          id: documentId,
          user_id: userId,
          file_name: safeFileName,
          storage_path: storagePath,
          mime_type: 'application/pdf',
          file_size_bytes: file.size || file.buffer.length,
          page_count: extracted.pageCount,
          embedding_model: activeEmbeddingModel,
          embedding_dimensions: embeddingDimensions,
          status: 'ready',
        })
        .select(
          'id, user_id, file_name, storage_path, mime_type, file_size_bytes, page_count, summary, key_topics, embedding_model, embedding_dimensions, status, created_at, updated_at'
        )
        .single();

      if (docInsertError) {
        await db.storage.from(STORAGE_BUCKET).remove([storagePath]);
        throw new AiServiceError('Failed to save document metadata.', {
          statusCode: 500,
          code: 'DOCUMENT_SAVE_FAILED',
        });
      }

      const namespace = vectorDb.getNamespaceForUser(userId);
      const vectorRecords = chunks.map((chunk, index) => ({
        id: `${documentId}#${String(chunk.chunkIndex).padStart(4, '0')}`,
        values: vectors[index],
        metadata: {
          user_id: userId,
          record_type: 'document',
          document_id: documentId,
          chunk_index: chunk.chunkIndex,
          page_number: chunk.pageNumber,
          file_name: safeFileName,
          ...(chunk.metadata?.title
            ? { title: String(chunk.metadata.title).slice(0, 200) }
            : {}),
          content: chunk.content,
        },
      }));

      try {
        await vectorDb.upsertVectors({
          namespace,
          vectors: vectorRecords,
        });
      } catch (pineconeError) {
        await db.from('documents').delete().eq('id', documentId).eq('user_id', userId);
        await db.storage.from(STORAGE_BUCKET).remove([storagePath]);
        throw pineconeError;
      }

      const chunkRows = chunks.map((chunk) => ({
        document_id: documentId,
        user_id: userId,
        chunk_index: chunk.chunkIndex,
        page_number: chunk.pageNumber,
        content: chunk.content,
        metadata: chunk.metadata,
      }));

      const { error: chunkInsertError } = await db
        .from('document_chunks')
        .insert(chunkRows);

      if (chunkInsertError) {
        await vectorDb
          .deleteDocumentVectors({
            namespace,
            userId,
            documentId,
            vectorIds: vectorRecords.map((item) => item.id),
          })
          .catch(() => {});
        await db.from('documents').delete().eq('id', documentId).eq('user_id', userId);
        await db.storage.from(STORAGE_BUCKET).remove([storagePath]);
        throw new AiServiceError(
          'Failed to save document chunk metadata in Supabase.',
          { statusCode: 500, code: 'CHUNK_INSERT_FAILED' }
        );
      }

      return {
        document: docRecord,
        chunksIndexed: vectorRecords.length,
        vectorProvider: 'pinecone',
      };
    },

    async deleteDocument({ userId, accessToken, documentId }) {
      const doc = await this.getDocument({ userId, accessToken, documentId });
      const db = getDb(accessToken);

      if (!vectorDb.isConfigured || vectorDb.isConfigured()) {
        const namespace = vectorDb.getNamespaceForUser(userId);
        await vectorDb.deleteDocumentVectors({
          namespace,
          userId,
          documentId: doc.id,
        });
      }

      await db.storage.from(STORAGE_BUCKET).remove([doc.storage_path]);

      const { error } = await db
        .from('documents')
        .delete()
        .eq('id', doc.id)
        .eq('user_id', userId);

      if (error) {
        throw new AiServiceError('Failed to delete document record.', {
          statusCode: 500,
          code: 'DOCUMENT_DELETE_FAILED',
        });
      }

      return { deletedId: doc.id };
    },

    async prepareDocumentQuestion({
      userId,
      accessToken,
      documentId,
      question,
      baseSystemInstruction,
      matchCount = 6,
    }) {
      const doc = await this.getDocument({ userId, accessToken, documentId });

      const useIntegratedEmbed = Boolean(
        vectorDb.usesIntegratedEmbeddings && (await vectorDb.usesIntegratedEmbeddings())
      );
      const [queryVector] = useIntegratedEmbed
        ? [[]]
        : await ai.embedTexts({
            texts: [question],
            model: embeddingModel,
            taskType: 'RETRIEVAL_QUERY',
            outputDimensionality: embeddingDimensions,
          });

      const namespace = vectorDb.getNamespaceForUser(userId);
      const matchedVectors = await vectorDb.queryVectors({
        namespace,
        vector: queryVector,
        queryText: question,
        topK: matchCount,
        filter: {
          user_id: { $eq: userId },
          document_id: { $eq: doc.id },
        },
      });

      const chunks = (Array.isArray(matchedVectors) ? matchedVectors : [])
        .map((match) => ({
          id: match.id,
          document_id: match.metadata?.document_id || doc.id,
          page_number:
            typeof match.metadata?.page_number === 'number'
              ? match.metadata.page_number
              : Number(match.metadata?.page_number) || 1,
          chunk_index:
            typeof match.metadata?.chunk_index === 'number'
              ? match.metadata.chunk_index
              : Number(match.metadata?.chunk_index) || 0,
          content: String(match.metadata?.content || ''),
          metadata: match.metadata || {},
          similarity: typeof match.score === 'number' ? match.score : null,
        }))
        .filter((chunk) => chunk.content);
      const { prompt, systemInstruction } = buildDocumentRagPrompt({
        question,
        document: doc,
        chunks,
        baseSystemInstruction,
      });

      const pageReferences = [];
      const seenPages = new Set();
      for (const ch of chunks) {
        const page = ch.page_number;
        if (page && !seenPages.has(page)) {
          seenPages.add(page);
          pageReferences.push({
            pageNumber: page,
            snippet: String(ch.content || '').slice(0, 180),
            similarity:
              typeof ch.similarity === 'number' ? Number(ch.similarity.toFixed(3)) : null,
          });
        }
      }

      return {
        document: doc,
        chunks,
        pageReferences,
        ragPrompt: prompt,
        ragSystemInstruction: systemInstruction,
      };
    },

    async summarizeDocument({ userId, accessToken, documentId, forceRefresh = false }) {
      const doc = await this.getDocument({ userId, accessToken, documentId });

      if (doc.summary && !forceRefresh) {
        return {
          document: doc,
          summary: doc.summary,
          topics: Array.isArray(doc.key_topics) ? doc.key_topics : [],
          cached: true,
        };
      }

      const db = getDb(accessToken);
      const { data: chunks, error } = await db
        .from('document_chunks')
        .select('chunk_index, page_number, content')
        .eq('document_id', doc.id)
        .eq('user_id', userId)
        .order('chunk_index', { ascending: true })
        .limit(40);

      if (error) {
        throw new AiServiceError('Failed to load document chunks for summarization.', {
          statusCode: 500,
          code: 'CHUNK_FETCH_FAILED',
        });
      }

      let allChunks = chunks || [];
      if (allChunks.length === 0 && vectorDb.fetchDocumentChunks) {
        const namespace = vectorDb.getNamespaceForUser(userId);
        allChunks = await vectorDb.fetchDocumentChunks({
          namespace,
          documentId: doc.id,
          limit: 40,
        });
      }
      // Sample evenly across large docs while keeping early + late sections represented
      const MAX_SAMPLE = 14;
      let sampleChunks = allChunks;
      if (allChunks.length > MAX_SAMPLE) {
        sampleChunks = [];
        const step = (allChunks.length - 1) / (MAX_SAMPLE - 1);
        for (let i = 0; i < MAX_SAMPLE; i += 1) {
          sampleChunks.push(allChunks[Math.round(i * step)]);
        }
      }

      const { prompt, systemInstruction } = buildDocumentSummaryPrompt({
        document: doc,
        sampleChunks,
      });

      const aiResult = await ai.generateText({
        prompt,
        systemInstruction,
        maxOutputTokens: 1200,
        temperature: 0.2,
      });

      const { summary, topics } = parseSummaryJson(aiResult.text);

      const { data: updatedDoc, error: updateError } = await db
        .from('documents')
        .update({
          summary,
          key_topics: topics,
        })
        .eq('id', doc.id)
        .eq('user_id', userId)
        .select(
          'id, user_id, file_name, storage_path, mime_type, file_size_bytes, page_count, summary, key_topics, embedding_model, embedding_dimensions, status, created_at, updated_at'
        )
        .single();

      if (updateError) {
        throw new AiServiceError('Failed to save generated document summary.', {
          statusCode: 500,
          code: 'SUMMARY_SAVE_FAILED',
        });
      }

      return {
        document: updatedDoc,
        summary,
        topics,
        cached: false,
        usage: aiResult.usage,
        model: aiResult.model,
      };
    },
  };
}

export const documentService = createDocumentService();
