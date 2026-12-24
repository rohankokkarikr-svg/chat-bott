import { env } from '../../config/env.js';
import { AiServiceError } from './aiErrors.js';
import { geminiProvider } from './providers/geminiProvider.js';

const PROVIDER_REGISTRY = {
  'google-ai-studio': geminiProvider,
};

function getActiveProvider() {
  const provider = PROVIDER_REGISTRY[env.aiProvider];
  if (!provider) {
    throw new AiServiceError(
      `Unsupported AI_PROVIDER "${env.aiProvider}". Supported providers: ${Object.keys(PROVIDER_REGISTRY).join(', ')}.`,
      { statusCode: 500, code: 'UNSUPPORTED_AI_PROVIDER', provider: env.aiProvider }
    );
  }
  return provider;
}

export function validatePromptInput(prompt, { maxLength = 32000 } = {}) {
  if (typeof prompt !== 'string') {
    throw new AiServiceError('Prompt must be a non-empty string.', {
      statusCode: 400,
      code: 'INVALID_INPUT',
      provider: env.aiProvider,
    });
  }

  const trimmed = prompt.trim();
  if (!trimmed) {
    throw new AiServiceError('Prompt cannot be empty.', {
      statusCode: 400,
      code: 'EMPTY_PROMPT',
      provider: env.aiProvider,
    });
  }

  if (trimmed.length > maxLength) {
    throw new AiServiceError(`Prompt exceeds maximum length of ${maxLength} characters.`, {
      statusCode: 400,
      code: 'PROMPT_TOO_LONG',
      provider: env.aiProvider,
    });
  }

  return trimmed;
}

export function validateModelIdentifier(model) {
  if (model === undefined || model === null || model === '') return undefined;
  if (typeof model !== 'string') {
    throw new AiServiceError('Model identifier must be a string.', {
      statusCode: 400,
      code: 'INVALID_MODEL',
      provider: env.aiProvider,
    });
  }

  const trimmed = model.trim();
  if (!/^[a-zA-Z0-9._:/-]{2,128}$/.test(trimmed)) {
    throw new AiServiceError('Model identifier contains invalid characters.', {
      statusCode: 400,
      code: 'INVALID_MODEL',
      provider: env.aiProvider,
    });
  }

  return trimmed;
}

/**
 * Provider-agnostic AI service facade.
 * Route handlers interact only with this module so providers can be swapped or expanded cleanly.
 */
export const aiService = {
  getStatus() {
    return getActiveProvider().getStatus();
  },

  async listModels(options = {}) {
    return getActiveProvider().listModels(options);
  },

  async generateText({
    prompt,
    history,
    images,
    model,
    systemInstruction,
    maxOutputTokens,
    temperature,
    timeoutMs,
  }) {
    const cleanPrompt = validatePromptInput(prompt);
    const cleanModel = validateModelIdentifier(model);
    return getActiveProvider().generateText({
      prompt: cleanPrompt,
      history,
      images,
      model: cleanModel,
      systemInstruction,
      maxOutputTokens,
      temperature,
      timeoutMs,
    });
  },

  generateStream({
    prompt,
    history,
    images,
    model,
    systemInstruction,
    maxOutputTokens,
    temperature,
    timeoutMs,
    abortSignal,
  }) {
    const cleanPrompt = validatePromptInput(prompt);
    const cleanModel = validateModelIdentifier(model);
    return getActiveProvider().generateTextStream({
      prompt: cleanPrompt,
      history,
      images,
      model: cleanModel,
      systemInstruction,
      maxOutputTokens,
      temperature,
      timeoutMs,
      abortSignal,
    });
  },

  async verifyVisionCapability(model) {
    const cleanModel = validateModelIdentifier(model);
    const provider = getActiveProvider();
    if (typeof provider.verifyVisionCapability === 'function') {
      return provider.verifyVisionCapability(cleanModel);
    }
    return true;
  },

  async embedTexts(options) {
    return getActiveProvider().embedTexts(options);
  },

  async testConnectivity({ prompt, model } = {}) {
    const cleanPrompt =
      prompt !== undefined ? validatePromptInput(prompt, { maxLength: 200 }) : undefined;
    const cleanModel = validateModelIdentifier(model);
    return getActiveProvider().testConnectivity({
      prompt: cleanPrompt,
      modelOverride: cleanModel,
    });
  },
};
