import { AiServiceError } from '../services/ai/aiErrors.js';
import { tavilyService } from '../services/search/tavilyService.js';
import { usageLogService } from '../services/usageLogService.js';

export function createSearchController(
  search = tavilyService,
  usageLogs = usageLogService
) {
  return {
    getSearchStatus(_req, res) {
      res.status(200).json({
        ok: true,
        provider: 'tavily',
        configured: search.isConfigured(),
      });
    },

    async executeSearch(req, res, next) {
      const startedAt = Date.now();
      try {
        const body = req.body ?? {};
        if (typeof body !== 'object' || Array.isArray(body)) {
          throw new AiServiceError('Request body must be a JSON object.', {
            statusCode: 400,
            code: 'INVALID_BODY',
          });
        }

        const result = await search.search(body.query, {
          maxResults: body.maxResults,
          searchDepth: body.searchDepth,
          topic: body.topic,
        });

        await usageLogs.recordUsage({
          userId: req.user.id,
          accessToken: req.accessToken,
          feature: 'search',
          provider: 'tavily',
          latencyMs: Date.now() - startedAt,
          status: 'success',
        });

        res.status(200).json({
          ok: true,
          ...result,
        });
      } catch (error) {
        await usageLogs.recordUsage({
          userId: req.user?.id,
          accessToken: req.accessToken,
          feature: 'search',
          provider: 'tavily',
          latencyMs: Date.now() - startedAt,
          status: error?.statusCode === 429 ? 'rate_limited' : 'error',
          errorCode: error?.code || 'SEARCH_ERROR',
        });
        next(error);
      }
    },
  };
}
