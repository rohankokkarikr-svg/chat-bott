import { AiServiceError } from '../services/ai/aiErrors.js';
import { aiService, validatePromptInput } from '../services/ai/aiService.js';
import { createDocumentService, documentService } from '../services/pdf/documentService.js';
import { usageLogService } from '../services/usageLogService.js';
import { streamAiToSse } from '../utils/sseStream.js';
import { parseSystemInstruction } from './chatController.js';

export function createDocumentController(
  docs = documentService,
  ai = aiService,
  usageLogs = usageLogService
) {
  return {
    async listDocuments(req, res, next) {
      try {
        const documents = await docs.listDocuments({
          userId: req.user.id,
          accessToken: req.accessToken,
        });
        res.status(200).json({ ok: true, documents });
      } catch (error) {
        next(error);
      }
    },

    async getDocument(req, res, next) {
      try {
        const document = await docs.getDocument({
          userId: req.user.id,
          accessToken: req.accessToken,
          documentId: req.params.id,
        });
        res.status(200).json({ ok: true, document });
      } catch (error) {
        next(error);
      }
    },

    async uploadDocument(req, res, next) {
      const startedAt = Date.now();
      try {
        const result = await docs.uploadDocument({
          userId: req.user.id,
          accessToken: req.accessToken,
          file: req.file,
        });

        await usageLogs.recordUsage({
          userId: req.user.id,
          accessToken: req.accessToken,
          feature: 'pdf_rag',
          provider: ai.getStatus().provider,
          modelName: result.document?.embedding_model || null,
          latencyMs: Date.now() - startedAt,
          status: 'success',
        });

        res.status(201).json({
          ok: true,
          ...result,
        });
      } catch (error) {
        await usageLogs.recordUsage({
          userId: req.user?.id,
          accessToken: req.accessToken,
          feature: 'pdf_rag',
          latencyMs: Date.now() - startedAt,
          status: error?.statusCode === 429 ? 'rate_limited' : 'error',
          errorCode: error?.code || 'PDF_UPLOAD_ERROR',
        });
        next(error);
      }
    },

    async deleteDocument(req, res, next) {
      try {
        const result = await docs.deleteDocument({
          userId: req.user.id,
          accessToken: req.accessToken,
          documentId: req.params.id,
        });
        res.status(200).json({ ok: true, ...result });
      } catch (error) {
        next(error);
      }
    },

    async summarizeDocument(req, res, next) {
      const startedAt = Date.now();
      try {
        const forceRefresh = Boolean(req.body?.forceRefresh);
        const result = await docs.summarizeDocument({
          userId: req.user.id,
          accessToken: req.accessToken,
          documentId: req.params.id,
          forceRefresh,
        });

        if (!result.cached) {
          await usageLogs.recordUsage({
            userId: req.user.id,
            accessToken: req.accessToken,
            feature: 'pdf_rag',
            provider: ai.getStatus().provider,
            modelName: result.model || null,
            promptTokens: result.usage?.promptTokens ?? 0,
            completionTokens: result.usage?.completionTokens ?? 0,
            latencyMs: Date.now() - startedAt,
            status: 'success',
          });
        }

        res.status(200).json({ ok: true, ...result });
      } catch (error) {
        next(error);
      }
    },

    async askDocumentStream(req, res, next) {
      const startedAt = Date.now();
      try {
        const body = req.body ?? {};
        if (typeof body !== 'object' || Array.isArray(body)) {
          throw new AiServiceError('Request body must be a JSON object.', {
            statusCode: 400,
            code: 'INVALID_BODY',
          });
        }

        const question = validatePromptInput(body.question);
        const systemInstruction = parseSystemInstruction(body.systemInstruction);

        const prepared = await docs.prepareDocumentQuestion({
          userId: req.user.id,
          accessToken: req.accessToken,
          documentId: req.params.id,
          question,
          baseSystemInstruction: systemInstruction,
        });

        const status = ai.getStatus();

        await streamAiToSse({
          res,
          next,
          createStream: (abortSignal) =>
            ai.generateStream({
              prompt: prepared.ragPrompt,
              systemInstruction: prepared.ragSystemInstruction,
              abortSignal,
            }),
          buildMeta: (firstChunk) => ({
            mode: 'pdf',
            provider: firstChunk?.provider || status.provider,
            model: firstChunk?.model || status.configuredModel,
            document: {
              id: prepared.document.id,
              file_name: prepared.document.file_name,
              page_count: prepared.document.page_count,
            },
            pageReferences: prepared.pageReferences,
          }),
          onFinished: async ({ modelUsed, usage }) => {
            await usageLogs.recordUsage({
              userId: req.user.id,
              accessToken: req.accessToken,
              feature: 'pdf_rag',
              provider: status.provider,
              modelName: modelUsed,
              promptTokens: usage?.promptTokens ?? 0,
              completionTokens: usage?.completionTokens ?? 0,
              latencyMs: Date.now() - startedAt,
              status: 'success',
            });
            return {};
          },
        });
      } catch (error) {
        next(error);
      }
    },
  };
}

export { createDocumentService };
