import { AiServiceError } from '../services/ai/aiErrors.js';
import { toolService } from '../services/tools/toolService.js';

export function createToolController(tools = toolService) {
  return {
    listTools(_req, res, next) {
      try {
        res.status(200).json({
          ok: true,
          tools: tools.listTools(),
        });
      } catch (error) {
        next(error);
      }
    },

    async runTool(req, res, next) {
      try {
        const body = req.body ?? {};
        if (typeof body !== 'object' || Array.isArray(body)) {
          throw new AiServiceError('Request body must be a JSON object.', {
            statusCode: 400,
            code: 'INVALID_BODY',
          });
        }

        if (typeof body.toolId !== 'string' || !body.toolId.trim()) {
          throw new AiServiceError('toolId is required.', {
            statusCode: 400,
            code: 'MISSING_TOOL_ID',
          });
        }

        const result = await tools.runTool({
          userId: req.user.id,
          accessToken: req.accessToken,
          toolId: body.toolId.trim(),
          inputs: body.inputs ?? {},
        });

        res.status(200).json({
          ok: true,
          ...result,
        });
      } catch (error) {
        next(error);
      }
    },
  };
}
