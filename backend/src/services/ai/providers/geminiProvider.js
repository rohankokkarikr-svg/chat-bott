import { GoogleGenAI } from '@google/genai';
import { env } from '../../../config/env.js';
import { AiServiceError, normalizeProviderError } from '../aiErrors.js';

const PROVIDER_ID = 'google-ai-studio';
const DOCUMENTED_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/';
const OPENAI_COMPAT_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/openai/';

function createGeminiClient(timeoutMs = env.aiTimeoutMs) {
  if (!env.geminiApiKey) {
    throw new AiServiceError(
      'GEMINI_API_KEY is not set in backend/.env. Add your Google AI Studio key locally on the server.',
      { statusCode: 503, code: 'AI_KEY_MISSING', provider: PROVIDER_ID }
    );
  }

  return new GoogleGenAI({
    apiKey: env.geminiApiKey,
    httpOptions: {
      timeout: timeoutMs,
    },
  });
}

function normalizeModelName(rawName = '') {
  return rawName.replace(/^models\//, '');
}

const KNOWN_NON_VISION_MODEL_PATTERNS = [
  /embedding/i,
  /^imagen/i,
  /^veo/i,
  /^aqa/i,
  /^gemma-1\b/i,
  /^gemma-2\b/i,
];

const visionCapabilityCache = new Map();

function buildContents(prompt, history = [], images = []) {
  const hasHistory = Array.isArray(history) && history.length > 0;
  const hasImages = Array.isArray(images) && images.length > 0;

  if (!hasHistory && !hasImages) {
    return prompt;
  }

  const contents = [];
  if (hasHistory) {
    for (const turn of history) {
      if (!turn?.content || typeof turn.content !== 'string') continue;
      const text = turn.content.trim();
      if (!text) continue;
      contents.push({
        role: turn.role === 'assistant' || turn.role === 'model' ? 'model' : 'user',
        parts: [{ text }],
      });
    }
  }

  const currentParts = [{ text: prompt }];
  if (hasImages) {
    for (const img of images) {
      currentParts.push({
        inlineData: {
          data: img.base64Data,
          mimeType: img.mimeType,
        },
      });
    }
  }

  contents.push({
    role: 'user',
    parts: currentParts,
  });

  return contents;
}

function formatUsageMetadata(usageMetadata) {
  if (!usageMetadata) return null;
  return {
    promptTokens: usageMetadata.promptTokenCount ?? null,
    completionTokens: usageMetadata.candidatesTokenCount ?? null,
    totalTokens: usageMetadata.totalTokenCount ?? null,
  };
}

function normalizeL2(values) {
  if (!Array.isArray(values) || values.length === 0) return [];
  let sumSq = 0;
  for (const val of values) {
    sumSq += val * val;
  }
  const norm = Math.sqrt(sumSq);
  if (!norm || !Number.isFinite(norm)) return values;
  return values.map((val) => val / norm);
}

function prepareGenerationRequest({
  model,
  systemInstruction,
  maxOutputTokens,
  temperature,
  timeoutMs = env.aiTimeoutMs,
  abortSignal,
}) {
  const selectedModel = (model || env.aiModel || '').trim();
  if (!selectedModel) {
    throw new AiServiceError(
      'AI_MODEL is not configured in backend/.env. Run the models list / connectivity check first and set a verified model ID.',
      { statusCode: 400, code: 'AI_MODEL_MISSING', provider: PROVIDER_ID }
    );
  }

  const client = createGeminiClient(timeoutMs);
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  const combinedSignal = abortSignal
    ? AbortSignal.any([abortSignal, timeoutSignal])
    : timeoutSignal;

  const config = {
    abortSignal: combinedSignal,
    httpOptions: { timeout: timeoutMs },
  };

  if (systemInstruction) config.systemInstruction = systemInstruction;
  if (typeof maxOutputTokens === 'number') config.maxOutputTokens = maxOutputTokens;
  if (typeof temperature === 'number') config.temperature = temperature;

  return { client, selectedModel, config, timeoutSignal };
}

/**
 * Isolated Google AI Studio (Gemini API) provider adapter using @google/genai.
 */
export const geminiProvider = {
  id: PROVIDER_ID,

  getStatus() {
    return {
      provider: PROVIDER_ID,
      platform: 'Google AI Studio',
      sdk: '@google/genai',
      baseUrl: DOCUMENTED_BASE_URL,
      openAiCompatibleBaseUrl: OPENAI_COMPAT_BASE_URL,
      authConfigured: Boolean(env.geminiApiKey),
      modelConfigured: Boolean(env.aiModel),
      configuredModel: env.aiModel || null,
      timeoutMs: env.aiTimeoutMs,
    };
  },

  async listModels({ timeoutMs = env.aiTimeoutMs } = {}) {
    try {
      const client = createGeminiClient(timeoutMs);
      const pager = await client.models.list({
        config: {
          pageSize: 50,
          abortSignal: AbortSignal.timeout(timeoutMs),
          httpOptions: { timeout: timeoutMs },
        },
      });

      const models = [];
      for await (const model of pager) {
        const id = normalizeModelName(model.name || '');
        if (!id) continue;
        models.push({
          id,
          resourceName: model.name,
          displayName: model.displayName || id,
          description: model.description || '',
          inputTokenLimit: model.inputTokenLimit ?? null,
          outputTokenLimit: model.outputTokenLimit ?? null,
          supportedActions: Array.isArray(model.supportedActions) ? model.supportedActions : [],
        });
      }

      return models;
    } catch (error) {
      throw normalizeProviderError(error, PROVIDER_ID);
    }
  },

  async generateText({
    prompt,
    history,
    images,
    model,
    systemInstruction,
    maxOutputTokens,
    temperature,
    timeoutMs = env.aiTimeoutMs,
  }) {
    const { client, selectedModel, config } = prepareGenerationRequest({
      model,
      systemInstruction,
      maxOutputTokens,
      temperature,
      timeoutMs,
    });

    try {
      const response = await client.models.generateContent({
        model: selectedModel,
        contents: buildContents(prompt, history, images),
        config,
      });

      return {
        provider: PROVIDER_ID,
        model: selectedModel,
        text: response?.text || '',
        usage: formatUsageMetadata(response?.usageMetadata),
      };
    } catch (error) {
      throw normalizeProviderError(error, PROVIDER_ID);
    }
  },

  async *generateTextStream({
    prompt,
    history,
    images,
    model,
    systemInstruction,
    maxOutputTokens,
    temperature,
    timeoutMs = env.aiTimeoutMs,
    abortSignal,
  }) {
    const { client, selectedModel, config, timeoutSignal } = prepareGenerationRequest({
      model,
      systemInstruction,
      maxOutputTokens,
      temperature,
      timeoutMs,
      abortSignal,
    });

    try {
      const stream = await client.models.generateContentStream({
        model: selectedModel,
        contents: buildContents(prompt, history, images),
        config,
      });

      let latestUsage = null;
      for await (const chunk of stream) {
        if (abortSignal?.aborted) return;
        const delta = chunk?.text || '';
        if (chunk?.usageMetadata) {
          latestUsage = formatUsageMetadata(chunk.usageMetadata);
        }
        if (delta) {
          yield {
            provider: PROVIDER_ID,
            model: selectedModel,
            text: delta,
            usage: null,
          };
        }
      }

      yield {
        provider: PROVIDER_ID,
        model: selectedModel,
        text: '',
        done: true,
        usage: latestUsage,
      };
    } catch (error) {
      if (abortSignal?.aborted) return;
      if (timeoutSignal.aborted) {
        throw normalizeProviderError(new DOMException('Request timed out', 'TimeoutError'), PROVIDER_ID);
      }
      throw normalizeProviderError(error, PROVIDER_ID);
    }
  },

  async embedTexts({
    texts,
    model = env.aiEmbeddingModel,
    taskType = 'RETRIEVAL_DOCUMENT',
    title,
    outputDimensionality = env.aiEmbeddingDimensions,
    timeoutMs = env.aiTimeoutMs,
  }) {
    if (!Array.isArray(texts) || texts.length === 0) {
      return [];
    }

    const selectedModel = (model || env.aiEmbeddingModel || '').trim();
    if (!selectedModel) {
      throw new AiServiceError('AI_EMBEDDING_MODEL is not configured in backend/.env.', {
        statusCode: 400,
        code: 'EMBEDDING_MODEL_MISSING',
        provider: PROVIDER_ID,
      });
    }

    const client = createGeminiClient(timeoutMs);
    const BATCH_SIZE = 20;
    const allEmbeddings = [];

    try {
      for (let i = 0; i < texts.length; i += BATCH_SIZE) {
        const batch = texts.slice(i, i + BATCH_SIZE);
        const config = {
          outputDimensionality,
          taskType,
          abortSignal: AbortSignal.timeout(timeoutMs),
          httpOptions: { timeout: timeoutMs },
        };
        if (title && taskType === 'RETRIEVAL_DOCUMENT') {
          config.title = title.slice(0, 256);
        }

        const response = await client.models.embedContent({
          model: selectedModel,
          contents: batch,
          config,
        });

        const vectors = response?.embeddings || [];
        if (vectors.length !== batch.length) {
          throw new AiServiceError(
            'Embedding provider returned an unexpected number of vectors.',
            { statusCode: 502, code: 'EMBEDDING_COUNT_MISMATCH', provider: PROVIDER_ID }
          );
        }

        for (const item of vectors) {
          const values = Array.isArray(item?.values) ? item.values : [];
          if (values.length !== outputDimensionality) {
            throw new AiServiceError(
              `Embedding vector dimension mismatch: expected ${outputDimensionality}, got ${values.length}.`,
              { statusCode: 500, code: 'EMBEDDING_DIM_MISMATCH', provider: PROVIDER_ID }
            );
          }
          allEmbeddings.push(normalizeL2(values));
        }
      }

      return allEmbeddings;
    } catch (error) {
      throw normalizeProviderError(error, PROVIDER_ID);
    }
  },

  async verifyVisionCapability(modelId, { timeoutMs = env.aiTimeoutMs } = {}) {
    const cleanId = normalizeModelName((modelId || '').trim());
    if (!cleanId) {
      throw new AiServiceError('Vision model identifier is missing.', {
        statusCode: 400,
        code: 'VISION_MODEL_MISSING',
        provider: PROVIDER_ID,
      });
    }

    if (KNOWN_NON_VISION_MODEL_PATTERNS.some((pattern) => pattern.test(cleanId))) {
      throw new AiServiceError(
        `Model "${cleanId}" is not an image-understanding model. Configure a multimodal Gemini model in AI_VISION_MODEL.`,
        { statusCode: 400, code: 'VISION_NOT_SUPPORTED', provider: PROVIDER_ID }
      );
    }

    if (visionCapabilityCache.has(cleanId)) {
      return visionCapabilityCache.get(cleanId);
    }

    const client = createGeminiClient(timeoutMs);
    try {
      const modelInfo = await client.models.get({
        model: cleanId,
      });
      const actions = Array.isArray(modelInfo?.supportedActions)
        ? modelInfo.supportedActions
        : [];
      if (actions.length > 0 && !actions.includes('generateContent')) {
        throw new AiServiceError(
          `Model "${cleanId}" does not support generateContent for multimodal chat.`,
          { statusCode: 400, code: 'VISION_NOT_SUPPORTED', provider: PROVIDER_ID }
        );
      }
      visionCapabilityCache.set(cleanId, true);
      return true;
    } catch (error) {
      throw normalizeProviderError(error, PROVIDER_ID);
    }
  },

  async testConnectivity({ prompt, modelOverride, timeoutMs = env.aiTimeoutMs } = {}) {
    const models = await this.listModels({ timeoutMs });
    const generateCapableModels = models
      .filter((m) => m.supportedActions.includes('generateContent'))
      .map((m) => m.id);

    const targetModel = (modelOverride || env.aiModel || '').trim();

    if (!targetModel) {
      return {
        connected: true,
        provider: PROVIDER_ID,
        generationTested: false,
        message:
          'API key authenticated and available models were fetched. Set AI_MODEL in backend/.env to one of the discovered generateContent model IDs to test generation.',
        availableGenerateModels: generateCapableModels,
      };
    }

    const pingPrompt = prompt || 'Reply with the single word: OK';
    const result = await this.generateText({
      prompt: pingPrompt,
      model: targetModel,
      maxOutputTokens: 32,
      temperature: 0,
      timeoutMs,
    });

    return {
      connected: true,
      provider: PROVIDER_ID,
      generationTested: true,
      modelUsed: result.model,
      replyPreview: result.text.trim(),
      usage: result.usage,
      availableGenerateModelsCount: generateCapableModels.length,
    };
  },
};
