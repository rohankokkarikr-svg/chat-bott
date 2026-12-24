import { AiServiceError } from '../services/ai/aiErrors.js';
import { knowledgeService } from '../services/memory/knowledgeService.js';
import { memoryService } from '../services/memory/memoryService.js';
import { pineconeService } from '../services/vector/pineconeService.js';

export function createMemoryController(
  memories = memoryService,
  knowledge = knowledgeService,
  vectorDb = pineconeService
) {
  return {
    async listMemories(req, res, next) {
      try {
        const [items, settings] = await Promise.all([
          memories.listMemories({
            userId: req.user.id,
            accessToken: req.accessToken,
          }),
          memories.getMemorySettings({
            userId: req.user.id,
            accessToken: req.accessToken,
          }),
        ]);

        res.status(200).json({
          ok: true,
          memoryEnabled: settings.memoryEnabled,
          memories: items,
          vectorDb: vectorDb?.getStatus ? vectorDb.getStatus() : { configured: false },
        });
      } catch (error) {
        next(error);
      }
    },

    async createMemory(req, res, next) {
      try {
        const body = req.body ?? {};
        if (typeof body !== 'object' || Array.isArray(body)) {
          throw new AiServiceError('Request body must be a JSON object.', {
            statusCode: 400,
            code: 'INVALID_BODY',
          });
        }

        const saved = await memories.createApprovedMemory({
          userId: req.user.id,
          accessToken: req.accessToken,
          category: body.category,
          content: body.content,
          sourceConversationId: body.sourceConversationId || null,
          approvedByUser: body.approvedByUser,
        });

        res.status(201).json({
          ok: true,
          memory: saved,
        });
      } catch (error) {
        next(error);
      }
    },

    async updateMemory(req, res, next) {
      try {
        const body = req.body ?? {};
        if (typeof body !== 'object' || Array.isArray(body)) {
          throw new AiServiceError('Request body must be a JSON object.', {
            statusCode: 400,
            code: 'INVALID_BODY',
          });
        }

        const updated = await memories.updateMemory({
          userId: req.user.id,
          accessToken: req.accessToken,
          memoryId: req.params.id,
          content: body.content,
          category: body.category,
          isActive: body.isActive,
        });

        res.status(200).json({
          ok: true,
          memory: updated,
        });
      } catch (error) {
        next(error);
      }
    },

    async deleteMemory(req, res, next) {
      try {
        const result = await memories.deleteMemory({
          userId: req.user.id,
          accessToken: req.accessToken,
          memoryId: req.params.id,
        });

        res.status(200).json({
          ok: true,
          ...result,
        });
      } catch (error) {
        next(error);
      }
    },

    async updateMemorySettings(req, res, next) {
      try {
        const body = req.body ?? {};
        if (typeof body !== 'object' || Array.isArray(body)) {
          throw new AiServiceError('Request body must be a JSON object.', {
            statusCode: 400,
            code: 'INVALID_BODY',
          });
        }

        const result = await memories.setMemoryEnabled({
          userId: req.user.id,
          accessToken: req.accessToken,
          memoryEnabled: body.memoryEnabled,
        });

        res.status(200).json({
          ok: true,
          ...result,
        });
      } catch (error) {
        next(error);
      }
    },

    async syncMemories(req, res, next) {
      try {
        const result = await memories.syncAllMemoriesToPinecone({
          userId: req.user.id,
          accessToken: req.accessToken,
        });
        res.status(200).json({
          ok: true,
          ...result,
        });
      } catch (error) {
        next(error);
      }
    },

    async listKnowledge(req, res, next) {
      try {
        const snippets = await knowledge.listSnippets({
          userId: req.user.id,
          accessToken: req.accessToken,
        });
        res.status(200).json({
          ok: true,
          snippets,
          vectorDb: vectorDb?.getStatus ? vectorDb.getStatus() : { configured: false },
        });
      } catch (error) {
        next(error);
      }
    },

    async createKnowledge(req, res, next) {
      try {
        const body = req.body ?? {};
        if (typeof body !== 'object' || Array.isArray(body)) {
          throw new AiServiceError('Request body must be a JSON object.', {
            statusCode: 400,
            code: 'INVALID_BODY',
          });
        }

        const result = await knowledge.createSnippet({
          userId: req.user.id,
          accessToken: req.accessToken,
          title: body.title,
          content: body.content,
          tags: body.tags,
        });

        res.status(201).json({
          ok: true,
          ...result,
        });
      } catch (error) {
        next(error);
      }
    },

    async deleteKnowledge(req, res, next) {
      try {
        const result = await knowledge.deleteSnippet({
          userId: req.user.id,
          accessToken: req.accessToken,
          snippetId: req.params.id,
        });
        res.status(200).json({
          ok: true,
          ...result,
        });
      } catch (error) {
        next(error);
      }
    },

    async searchKnowledge(req, res, next) {
      try {
        const body = req.body ?? {};
        if (typeof body !== 'object' || Array.isArray(body)) {
          throw new AiServiceError('Request body must be a JSON object.', {
            statusCode: 400,
            code: 'INVALID_BODY',
          });
        }

        const [snippetMatches, memoryContext] = await Promise.all([
          knowledge.searchSnippets({
            userId: req.user.id,
            accessToken: req.accessToken,
            query: body.query,
            topK: body.topK || 6,
          }),
          memories.getActiveMemoriesForPrompt({
            userId: req.user.id,
            accessToken: req.accessToken,
            queryText: String(body.query || ''),
            limit: 5,
          }),
        ]);

        res.status(200).json({
          ok: true,
          matches: snippetMatches,
          memories: memoryContext?.memories || [],
          retrievalMode: memoryContext?.retrievalMode || null,
        });
      } catch (error) {
        next(error);
      }
    },
  };
}
