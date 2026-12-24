import { env } from '../../config/env.js';
import { AiServiceError } from '../ai/aiErrors.js';
import { aiService } from '../ai/aiService.js';

export const DEFAULT_IMAGE_PROMPT =
  'Describe what you see in this image, extract any legible text, and explain any diagrams or screenshots clearly.';

export function buildVisionSystemInstruction(baseSystemInstruction) {
  return `${baseSystemInstruction}

MULTIMODAL IMAGE ANALYSIS RULES:
1. Describe visible objects, scenes, UI elements, diagrams, and relationships accurately.
2. Extract visible text accurately when legible; if any text is blurry, cut off, or unreadable, state that clearly instead of guessing.
3. For diagrams, charts, or screenshots, explain structure, flow, and key takeaways clearly using Markdown.`;
}

/**
 * Provider-agnostic vision service verifying model capability and delegating
 * multimodal chat generation cleanly so additional vision providers can be added later.
 */
export function createVisionService(
  ai = aiService,
  { getDefaultModel = () => env.aiVisionModel || env.aiModel } = {}
) {
  return {
    async resolveVerifiedVisionModel(requestedModel) {
      const statusModel =
        typeof ai.getStatus === 'function' ? ai.getStatus()?.configuredModel : '';
      const targetModel = (
        requestedModel ||
        getDefaultModel() ||
        statusModel ||
        ''
      ).trim();

      if (!targetModel) {
        throw new AiServiceError(
          'No vision-capable model is configured. Set AI_VISION_MODEL (or AI_MODEL) in backend/.env.',
          { statusCode: 400, code: 'VISION_MODEL_MISSING' }
        );
      }

      if (typeof ai.verifyVisionCapability === 'function') {
        await ai.verifyVisionCapability(targetModel);
      }

      return targetModel;
    },

    async streamVisionChat({
      prompt,
      images,
      history,
      model,
      systemInstruction,
      abortSignal,
    }) {
      const verifiedModel = await this.resolveVerifiedVisionModel(model);
      const effectivePrompt = prompt?.trim() ? prompt.trim() : DEFAULT_IMAGE_PROMPT;

      return ai.generateStream({
        prompt: effectivePrompt,
        images,
        history,
        model: verifiedModel,
        systemInstruction: buildVisionSystemInstruction(systemInstruction),
        abortSignal,
      });
    },

    async generateVisionChat({
      prompt,
      images,
      history,
      model,
      systemInstruction,
    }) {
      const verifiedModel = await this.resolveVerifiedVisionModel(model);
      const effectivePrompt = prompt?.trim() ? prompt.trim() : DEFAULT_IMAGE_PROMPT;

      return ai.generateText({
        prompt: effectivePrompt,
        images,
        history,
        model: verifiedModel,
        systemInstruction: buildVisionSystemInstruction(systemInstruction),
      });
    },
  };
}

export const visionService = createVisionService();
