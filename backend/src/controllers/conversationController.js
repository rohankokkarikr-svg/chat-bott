import { AiServiceError } from '../services/ai/aiErrors.js';
import { aiService } from '../services/ai/aiService.js';
import { buildConversationContextInstruction } from '../services/context/conversationContextService.js';
import { conversationService } from '../services/conversationService.js';
import { streamAiToSse } from '../utils/sseStream.js';
import { parseSystemInstruction } from './chatController.js';

export function createConversationController(
  conversations = conversationService,
  ai = aiService
) {
  return {
    async listConversations(req, res, next) {
      try {
        const search = typeof req.query?.search === 'string' ? req.query.search : '';
        const list = await conversations.listConversations({
          userId: req.user.id,
          accessToken: req.accessToken,
          search,
          folderId: req.query?.folderId,
          favoritesOnly: req.query?.favorite === 'true' || req.query?.favoritesOnly === 'true',
          limit: req.query?.limit,
        });

        res.status(200).json({
          ok: true,
          conversations: list,
        });
      } catch (error) {
        next(error);
      }
    },

    async createConversation(req, res, next) {
      try {
        const body = req.body ?? {};
        if (typeof body !== 'object' || Array.isArray(body)) {
          throw new AiServiceError('Request body must be a JSON object.', {
            statusCode: 400,
            code: 'INVALID_BODY',
          });
        }

        const created = await conversations.createConversation({
          userId: req.user.id,
          accessToken: req.accessToken,
          title: body.title,
          personality: body.personality,
          folderId: body.folderId,
        });

        res.status(201).json({
          ok: true,
          conversation: created,
        });
      } catch (error) {
        next(error);
      }
    },

    async getConversation(req, res, next) {
      try {
        const data = await conversations.getConversationWithMessages({
          userId: req.user.id,
          accessToken: req.accessToken,
          conversationId: req.params.id,
        });

        res.status(200).json({
          ok: true,
          ...data,
        });
      } catch (error) {
        next(error);
      }
    },

    async updateConversation(req, res, next) {
      try {
        const body = req.body ?? {};
        if (typeof body !== 'object' || Array.isArray(body)) {
          throw new AiServiceError('Request body must be a JSON object.', {
            statusCode: 400,
            code: 'INVALID_BODY',
          });
        }

        const updated = await conversations.updateConversation({
          userId: req.user.id,
          accessToken: req.accessToken,
          conversationId: req.params.id,
          title: body.title,
          isFavorite: body.isFavorite,
          folderId: body.folderId,
          personality: body.personality,
        });

        res.status(200).json({
          ok: true,
          conversation: updated,
        });
      } catch (error) {
        next(error);
      }
    },

    async deleteConversation(req, res, next) {
      try {
        const result = await conversations.deleteConversation({
          userId: req.user.id,
          accessToken: req.accessToken,
          conversationId: req.params.id,
        });

        res.status(200).json({
          ok: true,
          ...result,
        });
      } catch (error) {
        next(error);
      }
    },

    async regenerateResponse(req, res, next) {
      try {
        const body = req.body ?? {};
        if (typeof body !== 'object' || Array.isArray(body)) {
          throw new AiServiceError('Request body must be a JSON object.', {
            statusCode: 400,
            code: 'INVALID_BODY',
          });
        }

        const systemInstruction = parseSystemInstruction(body.systemInstruction);
        const userId = req.user.id;
        const accessToken = req.accessToken;

        const {
          conversation,
          targetAssistantMessage,
          userPromptMessage,
          historyBeforePrompt,
          contextState,
        } = await conversations.getRegenerationContext({
          userId,
          accessToken,
          conversationId: req.params.id,
          targetMessageId: body.messageId,
        });

        const instructionWithContext = contextState?.summary
          ? buildConversationContextInstruction(systemInstruction, {
              summary: contextState.summary,
              topicAnalysis: contextState,
            })
          : systemInstruction;

        const status = ai.getStatus();

        await streamAiToSse({
          res,
          next,
          createStream: (abortSignal) =>
            ai.generateStream({
              prompt: userPromptMessage.content,
              history: historyBeforePrompt,
              systemInstruction: instructionWithContext,
              abortSignal,
            }),
          buildMeta: (firstChunk) => ({
            provider: firstChunk?.provider || status.provider,
            model: firstChunk?.model || status.configuredModel,
            conversation,
            regeneratingMessageId: targetAssistantMessage.id,
          }),
          onFinished: async ({ text, modelUsed, usage }) => {
            const updatedMessage = await conversations.updateMessageContent({
              userId,
              accessToken,
              messageId: targetAssistantMessage.id,
              content: text,
              modelUsed,
              tokenCount: usage?.totalTokens ?? null,
            });
            return { assistantMessage: updatedMessage };
          },
        });
      } catch (error) {
        next(error);
      }
    },

    async submitFeedback(req, res, next) {
      try {
        const body = req.body ?? {};
        if (typeof body !== 'object' || Array.isArray(body)) {
          throw new AiServiceError('Request body must be a JSON object.', {
            statusCode: 400,
            code: 'INVALID_BODY',
          });
        }

        const feedback = await conversations.submitFeedback({
          userId: req.user.id,
          accessToken: req.accessToken,
          conversationId: req.params.id,
          messageId: body.messageId,
          rating: Number(body.rating),
          category: body.category,
          comment: body.comment,
        });

        res.status(201).json({
          ok: true,
          feedback,
        });
      } catch (error) {
        next(error);
      }
    },
  };
}
