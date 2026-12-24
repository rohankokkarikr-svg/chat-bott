import { AiServiceError } from '../services/ai/aiErrors.js';
import {
  ALLOWED_LANGUAGES,
  ALLOWED_PERSONALITIES,
  ALLOWED_RESPONSE_LENGTHS,
  ALLOWED_THEMES,
  settingsService,
} from '../services/settingsService.js';

export function createSettingsController(settings = settingsService) {
  return {
    async getSettings(req, res, next) {
      try {
        const result = await settings.getSettings({
          userId: req.user.id,
          accessToken: req.accessToken,
        });

        res.status(200).json({
          ok: true,
          settings: result,
          options: {
            themes: ALLOWED_THEMES,
            personalities: ALLOWED_PERSONALITIES,
            responseLengths: ALLOWED_RESPONSE_LENGTHS,
            languages: ALLOWED_LANGUAGES,
          },
        });
      } catch (error) {
        next(error);
      }
    },

    async updateSettings(req, res, next) {
      try {
        const body = req.body ?? {};
        if (typeof body !== 'object' || Array.isArray(body)) {
          throw new AiServiceError('Request body must be a JSON object.', {
            statusCode: 400,
            code: 'INVALID_BODY',
          });
        }

        const updated = await settings.updateSettings({
          userId: req.user.id,
          accessToken: req.accessToken,
          theme: body.theme,
          aiPersonality: body.aiPersonality,
          responseLength: body.responseLength,
          preferredLanguage: body.preferredLanguage,
          customInstructions: body.customInstructions,
          memoryEnabled: body.memoryEnabled,
          voiceEnabled: body.voiceEnabled,
        });

        res.status(200).json({
          ok: true,
          settings: updated,
        });
      } catch (error) {
        next(error);
      }
    },
  };
}
