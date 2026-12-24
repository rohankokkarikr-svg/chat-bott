import { AiServiceError } from '../services/ai/aiErrors.js';
import { aiService } from '../services/ai/aiService.js';

export function getAiStatus(_req, res) {
  const status = aiService.getStatus();
  res.status(200).json({
    ok: true,
    ...status,
  });
}

export async function getAiModels(_req, res, next) {
  try {
    const models = await aiService.listModels();
    res.status(200).json({
      ok: true,
      count: models.length,
      models,
    });
  } catch (error) {
    next(error);
  }
}

export async function postAiTest(req, res, next) {
  try {
    const body = req.body ?? {};
    if (typeof body !== 'object' || Array.isArray(body)) {
      throw new AiServiceError('Request body must be a JSON object.', {
        statusCode: 400,
        code: 'INVALID_BODY',
      });
    }

    const { prompt, model } = body;
    const result = await aiService.testConnectivity({ prompt, model });

    res.status(200).json({
      ok: true,
      ...result,
    });
  } catch (error) {
    next(error);
  }
}
