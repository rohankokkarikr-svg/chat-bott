import { AiServiceError } from '../services/ai/aiErrors.js';
import { aiService, validatePromptInput } from '../services/ai/aiService.js';
import { conversationContextService } from '../services/context/conversationContextService.js';
import {
  assertValidUuid,
  buildConversationTitle,
  conversationService,
} from '../services/conversationService.js';
import { detectMemoryCandidate } from '../services/memory/memoryDetector.js';
import {
  buildKnowledgeRagInstruction,
  knowledgeService,
} from '../services/memory/knowledgeService.js';
import { memoryService } from '../services/memory/memoryService.js';
import { documentService } from '../services/pdf/documentService.js';
import { buildResearchModePrompt } from '../services/search/researchPromptBuilder.js';
import { tavilyService } from '../services/search/tavilyService.js';
import {
  ALLOWED_PERSONALITIES,
  buildPersonalizedInstruction,
  settingsService,
} from '../services/settingsService.js';
import { usageLogService } from '../services/usageLogService.js';
import { validateAndPrepareImages } from '../services/vision/imageValidator.js';
import {
  DEFAULT_IMAGE_PROMPT,
  visionService,
} from '../services/vision/visionService.js';
import { streamAiToSse } from '../utils/sseStream.js';

export const DEFAULT_SYSTEM_INSTRUCTION =
  'You are Nexa AI, a helpful, clear, and accurate AI assistant. Format structured answers cleanly in Markdown.';

export function parseSystemInstruction(rawInstruction) {
  if (rawInstruction === undefined) return DEFAULT_SYSTEM_INSTRUCTION;
  if (typeof rawInstruction !== 'string') {
    throw new AiServiceError('systemInstruction must be a string.', {
      statusCode: 400,
      code: 'INVALID_SYSTEM_INSTRUCTION',
    });
  }
  const trimmed = rawInstruction.trim();
  if (trimmed.length > 4000) {
    throw new AiServiceError('systemInstruction exceeds 4000 characters.', {
      statusCode: 400,
      code: 'SYSTEM_INSTRUCTION_TOO_LONG',
    });
  }
  return trimmed || DEFAULT_SYSTEM_INSTRUCTION;
}

export function buildMemorySystemInstruction(baseInstruction, activeMemories = []) {
  if (!Array.isArray(activeMemories) || activeMemories.length === 0) {
    return baseInstruction;
  }

  const formatted = activeMemories
    .slice(0, 15)
    .map((item) => {
      const category = String(item.category || 'preference').trim();
      const content = String(item.content || '')
        .replace(/<\/?user_long_term_memory>/gi, '')
        .replace(/[\r\n]+/g, ' ')
        .trim()
        .slice(0, 300);
      return `- [${category}] ${content}`;
    })
    .filter((line) => line.length > 6);

  if (formatted.length === 0) return baseInstruction;

  return `${baseInstruction}\n\n<user_long_term_memory>\nUse the following user-approved long-term memories only as helpful personalization context. Prioritize current-turn instructions and retrieved search/document evidence if anything conflicts:\n${formatted.join('\n')}\n</user_long_term_memory>`;
}

function validateChatPayload(body, hasImages = false) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AiServiceError('Request body must be a JSON object.', {
      statusCode: 400,
      code: 'INVALID_BODY',
    });
  }

  let cleanMessage = '';
  if (hasImages && (body.message === undefined || String(body.message).trim() === '')) {
    cleanMessage = '';
  } else {
    cleanMessage = validatePromptInput(body.message);
  }

  const systemInstruction = parseSystemInstruction(body.systemInstruction);
  const conversationId =
    body.conversationId !== undefined && body.conversationId !== null && body.conversationId !== ''
      ? assertValidUuid(body.conversationId, 'conversationId')
      : null;

  let searchMode = false;
  if (body.searchMode !== undefined && body.searchMode !== '') {
    if (typeof body.searchMode === 'boolean') {
      searchMode = body.searchMode;
    } else if (hasImages && (body.searchMode === 'true' || body.searchMode === 'false')) {
      searchMode = body.searchMode === 'true';
    } else {
      throw new AiServiceError('searchMode must be a boolean.', {
        statusCode: 400,
        code: 'INVALID_SEARCH_MODE',
      });
    }
  }

  const documentId =
    body.documentId !== undefined && body.documentId !== null && body.documentId !== ''
      ? assertValidUuid(body.documentId, 'documentId')
      : null;

  const folderId =
    body.folderId !== undefined && body.folderId !== null && body.folderId !== ''
      ? assertValidUuid(body.folderId, 'folderId')
      : null;

  let personality;
  if (body.personality !== undefined && body.personality !== null && body.personality !== '') {
    if (typeof body.personality !== 'string' || !ALLOWED_PERSONALITIES.includes(body.personality)) {
      throw new AiServiceError(
        `personality must be one of: ${ALLOWED_PERSONALITIES.join(', ')}.`,
        { statusCode: 400, code: 'INVALID_PERSONALITY' }
      );
    }
    personality = body.personality;
  }

  let knowledgeMode = true;
  if (body.knowledgeMode !== undefined && body.knowledgeMode !== '') {
    if (typeof body.knowledgeMode === 'boolean') {
      knowledgeMode = body.knowledgeMode;
    } else if (hasImages && (body.knowledgeMode === 'true' || body.knowledgeMode === 'false')) {
      knowledgeMode = body.knowledgeMode === 'true';
    } else {
      throw new AiServiceError('knowledgeMode must be a boolean.', {
        statusCode: 400,
        code: 'INVALID_KNOWLEDGE_MODE',
      });
    }
  }

  return {
    message: cleanMessage,
    systemInstruction,
    conversationId,
    searchMode,
    knowledgeMode,
    documentId,
    folderId,
    personality,
  };
}

export function createChatController(
  ai = aiService,
  conversations = conversationService,
  search = tavilyService,
  usageLogs = usageLogService,
  vision = visionService,
  memories = memoryService,
  documents = documentService,
  settings = settingsService,
  knowledge = knowledgeService,
  contextManager = conversationContextService
) {
  async function loadSettingsContext({ userId, accessToken }) {
    if (!settings?.getSettings) return null;
    try {
      return await settings.getSettings({ userId, accessToken });
    } catch (error) {
      if (error?.code === 'DB_NOT_CONFIGURED') {
        return null;
      }
      throw error;
    }
  }
  async function loadMemoryContext({ userId, accessToken, queryText = '' }) {
    if (!memories?.getActiveMemoriesForPrompt) {
      return { memoryEnabled: false, memories: [] };
    }
    try {
      return await memories.getActiveMemoriesForPrompt({
        userId,
        accessToken,
        queryText,
        limit: 15,
      });
    } catch (error) {
      if (error?.code === 'DB_NOT_CONFIGURED') {
        return { memoryEnabled: false, memories: [] };
      }
      throw error;
    }
  }

  async function loadKnowledgeContext({ userId, accessToken, queryText = '', enabled = true }) {
    if (!enabled || !queryText || !knowledge?.searchKnowledgeForChat) {
      return [];
    }
    try {
      return await knowledge.searchKnowledgeForChat({
        userId,
        accessToken,
        queryText,
        limit: 4,
      });
    } catch (error) {
      if (
        error?.code === 'DB_NOT_CONFIGURED' ||
        error?.code === 'VECTOR_DB_NOT_CONFIGURED'
      ) {
        return [];
      }
      throw error;
    }
  }

  function buildKnowledgeCitations(matches = []) {
    const seenIds = new Set();
    const list = [];
    for (const item of matches || []) {
      const key = item.snippetId || item.id || item.title;
      if (seenIds.has(key)) continue;
      seenIds.add(key);
      list.push({
        sourceType: 'knowledge',
        title: `${item.title} (Knowledge)`,
        snippet: String(item.content || '').slice(0, 180),
        similarity: item.similarity ?? null,
      });
    }
    return list;
  }

  async function prepareTurnContext({
    userId,
    accessToken,
    message,
    systemInstruction,
    searchMode,
    knowledgeMode,
    documentId,
    images,
    conversationId,
    personality,
    startedAt,
  }) {
    const [loadedConv, userSettings] = await Promise.all([
      conversationId
        ? conversations.getConversationWithMessages({
            userId,
            accessToken,
            conversationId,
          })
        : Promise.resolve(null),
      loadSettingsContext({ userId, accessToken }),
    ]);

    const conversation = loadedConv?.conversation || null;
    const rawMessages = loadedConv?.messages || [];
    const existingContextState = loadedConv?.contextState || null;

    const effectivePersonality =
      personality || conversation?.personality || userSettings?.aiPersonality;
    const instructionWithSettings =
      userSettings || effectivePersonality
        ? buildPersonalizedInstruction({
            baseInstruction: systemInstruction,
            settings: userSettings,
            personalityOverride: effectivePersonality,
          })
        : systemInstruction;

    const contextPlan = contextManager?.prepareTurnContext
      ? await contextManager.prepareTurnContext({
          conversation,
          allMessages: rawMessages,
          existingContextState,
          currentMessage: message,
          documentId,
          baseSystemInstruction: instructionWithSettings,
        })
      : {
          historyForAi: rawMessages.slice(-20),
          systemInstructionWithContext: instructionWithSettings,
          contextualRagQuery: message,
          topicAnalysis: { topicShiftDetected: false },
          contextState: existingContextState || {},
          shouldPersistCheckpoint: false,
        };

    const ragQuery = contextPlan.contextualRagQuery || message;
    const shouldQueryKnowledge = images.length === 0 && !searchMode && knowledgeMode;
    const [memoryContext, knowledgeMatches] = await Promise.all([
      loadMemoryContext({ userId, accessToken, queryText: ragQuery }),
      loadKnowledgeContext({
        userId,
        accessToken,
        queryText: ragQuery,
        enabled: shouldQueryKnowledge,
      }),
    ]);

    const withMemories = buildMemorySystemInstruction(
      contextPlan.systemInstructionWithContext,
      memoryContext.memories
    );
    const personalizedInstruction = buildKnowledgeRagInstruction(
      withMemories,
      knowledgeMatches
    );

    const grounding = await resolveGrounding({
      searchMode,
      documentId,
      images,
      message,
      systemInstruction: personalizedInstruction,
      userId,
      accessToken,
      conversationId,
      startedAt,
    });

    if (knowledgeMatches.length > 0 && grounding.mode !== 'search' && grounding.mode !== 'vision') {
      grounding.citations = [
        ...(grounding.citations || []),
        ...buildKnowledgeCitations(knowledgeMatches),
      ];
    }

    const updatedContextState = {
      ...(contextPlan.contextState || {}),
      ...(grounding.attachments?.[0]?.kind === 'pdf'
        ? {
            lastDocumentId: grounding.attachments[0].documentId || documentId,
            lastDocumentName: grounding.attachments[0].name || null,
          }
        : {}),
    };

    return {
      conversation,
      history: contextPlan.historyForAi,
      memoryContext,
      effectivePersonality,
      grounding,
      contextState: updatedContextState,
      shouldPersistCheckpoint:
        Boolean(contextPlan.shouldPersistCheckpoint) ||
        Boolean(!conversationId && updatedContextState.currentTopic) ||
        Boolean(grounding.attachments?.[0]?.kind === 'pdf'),
      topicShiftDetected: Boolean(contextPlan.topicAnalysis?.topicShiftDetected),
    };
  }

  async function resolveGrounding({
    searchMode,
    documentId,
    images,
    message,
    systemInstruction,
    userId,
    accessToken,
    conversationId,
    startedAt,
  }) {
    if (images.length > 0) {
      const visionModel = await vision.resolveVerifiedVisionModel();
      return {
        mode: 'vision',
        usageFeature: 'vision',
        visionModel,
        promptForAi: message || DEFAULT_IMAGE_PROMPT,
        displayUserMessage: message || 'Analyze uploaded image(s)',
        systemInstructionForAi: systemInstruction,
        citations: [],
        attachments: images.map((img) => ({
          name: img.fileName,
          kind: 'image',
          mimeType: img.mimeType,
          sizeBytes: img.sizeBytes,
        })),
      };
    }

    if (searchMode) {
      try {
        const searchResponse = await search.search(message);
        const { prompt, systemInstruction: researchSystemInstruction } =
          buildResearchModePrompt({
            userMessage: message,
            baseSystemInstruction: systemInstruction,
            searchResponse,
          });

        return {
          mode: 'search',
          usageFeature: 'search',
          visionModel: null,
          promptForAi: prompt,
          displayUserMessage: message,
          systemInstructionForAi: researchSystemInstruction,
          citations: searchResponse.results || [],
          attachments: [],
        };
      } catch (error) {
        await usageLogs.recordUsage({
          userId,
          accessToken,
          conversationId,
          feature: 'search',
          provider: 'tavily',
          latencyMs: Date.now() - startedAt,
          status: error?.statusCode === 429 ? 'rate_limited' : 'error',
          errorCode: error?.code || 'SEARCH_ERROR',
        });
        throw error;
      }
    }

    if (documentId && documents?.prepareDocumentQuestion) {
      const prepared = await documents.prepareDocumentQuestion({
        userId,
        accessToken,
        documentId,
        question: message,
        baseSystemInstruction: systemInstruction,
      });

      return {
        mode: 'pdf',
        usageFeature: 'pdf_rag',
        visionModel: null,
        promptForAi: prepared.ragPrompt,
        displayUserMessage: message,
        systemInstructionForAi: prepared.ragSystemInstruction,
        citations: (prepared.pageReferences || []).map((ref) => ({
          title: `${prepared.document.file_name} (Page ${ref.pageNumber})`,
          pageNumber: ref.pageNumber,
          snippet: ref.snippet,
          similarity: ref.similarity,
        })),
        attachments: [
          {
            name: prepared.document.file_name,
            kind: 'pdf',
            documentId: prepared.document.id,
          },
        ],
      };
    }

    return {
      mode: 'chat',
      usageFeature: 'chat',
      visionModel: null,
      promptForAi: message,
      displayUserMessage: message,
      systemInstructionForAi: systemInstruction,
      citations: [],
      attachments: [],
    };
  }

  function buildProposal({ memoryContext, message, conversationId }) {
    if (!memoryContext?.memoryEnabled || !message) return null;
    const candidate = detectMemoryCandidate(message, memoryContext.memories);
    if (!candidate) return null;
    return {
      ...candidate,
      sourceConversationId: conversationId || null,
    };
  }

  return {
    async sendMessage(req, res, next) {
      const startedAt = Date.now();
      try {
        const images = validateAndPrepareImages(req.files || []);
        const {
          message,
          systemInstruction,
          conversationId,
          searchMode,
          knowledgeMode,
          documentId,
          folderId,
          personality,
        } = validateChatPayload(req.body, images.length > 0);
        const userId = req.user.id;
        const accessToken = req.accessToken;

        const {
          conversation: initialConversation,
          history,
          memoryContext,
          effectivePersonality,
          grounding,
          contextState,
          shouldPersistCheckpoint,
          topicShiftDetected,
        } = await prepareTurnContext({
          userId,
          accessToken,
          message,
          systemInstruction,
          searchMode,
          knowledgeMode,
          documentId,
          images,
          conversationId,
          personality,
          startedAt,
        });
        let activeConversation = initialConversation;

        const result =
          grounding.mode === 'vision'
            ? await vision.generateVisionChat({
                prompt: grounding.promptForAi,
                images,
                history,
                model: grounding.visionModel,
                systemInstruction: grounding.systemInstructionForAi,
              })
            : await ai.generateText({
                prompt: grounding.promptForAi,
                history,
                systemInstruction: grounding.systemInstructionForAi,
              });

        if (!activeConversation) {
          activeConversation = await conversations.createConversation({
            userId,
            accessToken,
            title: buildConversationTitle(grounding.displayUserMessage),
            ...(effectivePersonality ? { personality: effectivePersonality } : {}),
            ...(folderId ? { folderId } : {}),
          });
        }

        const userMessage = await conversations.saveMessage({
          userId,
          accessToken,
          conversationId: activeConversation.id,
          role: 'user',
          content: grounding.displayUserMessage,
          mode: grounding.mode,
          attachments: grounding.attachments,
        });

        const assistantMessage = await conversations.saveMessage({
          userId,
          accessToken,
          conversationId: activeConversation.id,
          role: 'assistant',
          content: result.text,
          mode: grounding.mode,
          citations: grounding.citations,
          modelUsed: result.model,
          tokenCount: result.usage?.totalTokens ?? null,
        });

        await usageLogs.recordUsage({
          userId,
          accessToken,
          conversationId: activeConversation.id,
          feature: grounding.usageFeature || grounding.mode,
          provider: result.provider,
          modelName: result.model,
          promptTokens: result.usage?.promptTokens ?? 0,
          completionTokens: result.usage?.completionTokens ?? 0,
          latencyMs: Date.now() - startedAt,
          status: 'success',
        });

        const memoryProposal = buildProposal({
          memoryContext,
          message,
          conversationId: activeConversation.id,
        });

        let finalContextState = contextState;
        if (shouldPersistCheckpoint && contextManager?.persistTurnCheckpoint) {
          const savedCp = await contextManager.persistTurnCheckpoint({
            conversations,
            userId,
            accessToken,
            conversationId: activeConversation.id,
            contextState,
          });
          if (savedCp?.id) {
            finalContextState = { ...contextState, checkpointId: savedCp.id };
          }
        }

        res.status(200).json({
          ok: true,
          mode: grounding.mode,
          provider: result.provider,
          model: result.model,
          reply: result.text,
          citations: grounding.citations,
          usage: result.usage,
          conversation: activeConversation,
          userMessage,
          assistantMessage,
          memoryEnabled: memoryContext.memoryEnabled,
          memoryProposal,
          contextState: finalContextState,
          topicShiftDetected,
        });
      } catch (error) {
        next(error);
      }
    },

    async streamMessage(req, res, next) {
      const startedAt = Date.now();
      try {
        const images = validateAndPrepareImages(req.files || []);
        const {
          message,
          systemInstruction,
          conversationId,
          searchMode,
          knowledgeMode,
          documentId,
          folderId,
          personality,
        } = validateChatPayload(req.body, images.length > 0);
        const userId = req.user.id;
        const accessToken = req.accessToken;

        const {
          conversation: existingConversation,
          history,
          memoryContext,
          effectivePersonality,
          grounding,
          contextState,
          shouldPersistCheckpoint,
          topicShiftDetected,
        } = await prepareTurnContext({
          userId,
          accessToken,
          message,
          systemInstruction,
          searchMode,
          knowledgeMode,
          documentId,
          images,
          conversationId,
          personality,
          startedAt,
        });

        const status = ai.getStatus();

        await streamAiToSse({
          res,
          next,
          createStream: async function* (abortSignal) {
            if (grounding.mode === 'vision') {
              const stream = await vision.streamVisionChat({
                prompt: grounding.promptForAi,
                images,
                history,
                model: grounding.visionModel,
                systemInstruction: grounding.systemInstructionForAi,
                abortSignal,
              });
              yield* stream;
              return;
            }

            yield* ai.generateStream({
              prompt: grounding.promptForAi,
              history,
              systemInstruction: grounding.systemInstructionForAi,
              abortSignal,
            });
          },
          onBeforeHeaders: async () => {
            const conv =
              existingConversation ||
              (await conversations.createConversation({
                userId,
                accessToken,
                title: buildConversationTitle(grounding.displayUserMessage),
                ...(effectivePersonality ? { personality: effectivePersonality } : {}),
                ...(folderId ? { folderId } : {}),
              }));

            const savedUserMessage = await conversations.saveMessage({
              userId,
              accessToken,
              conversationId: conv.id,
              role: 'user',
              content: grounding.displayUserMessage,
              mode: grounding.mode,
              attachments: grounding.attachments,
            });

            return {
              conversation: conv,
              userMessage: savedUserMessage,
            };
          },
          buildMeta: (firstChunk, preHeader) => ({
            mode: grounding.mode,
            provider: firstChunk?.provider || status.provider,
            model: firstChunk?.model || grounding.visionModel || status.configuredModel,
            citations: grounding.citations,
            conversation: preHeader?.conversation || null,
            userMessage: preHeader?.userMessage || null,
            topicShiftDetected,
          }),
          onFinished: async ({ text, modelUsed, usage, preHeaderData }) => {
            if (!preHeaderData?.conversation?.id) return {};

            const savedAssistantMessage = await conversations.saveMessage({
              userId,
              accessToken,
              conversationId: preHeaderData.conversation.id,
              role: 'assistant',
              content: text,
              mode: grounding.mode,
              citations: grounding.citations,
              modelUsed,
              tokenCount: usage?.totalTokens ?? null,
            });

            await usageLogs.recordUsage({
              userId,
              accessToken,
              conversationId: preHeaderData.conversation.id,
              feature: grounding.usageFeature || grounding.mode,
              provider: status.provider,
              modelName: modelUsed,
              promptTokens: usage?.promptTokens ?? 0,
              completionTokens: usage?.completionTokens ?? 0,
              latencyMs: Date.now() - startedAt,
              status: 'success',
            });

            let finalContextState = contextState;
            if (shouldPersistCheckpoint && contextManager?.persistTurnCheckpoint) {
              const savedCp = await contextManager.persistTurnCheckpoint({
                conversations,
                userId,
                accessToken,
                conversationId: preHeaderData.conversation.id,
                contextState,
              });
              if (savedCp?.id) {
                finalContextState = { ...contextState, checkpointId: savedCp.id };
              }
            }

            const memoryProposal = buildProposal({
              memoryContext,
              message,
              conversationId: preHeaderData.conversation.id,
            });

            return {
              assistantMessage: savedAssistantMessage,
              memoryEnabled: memoryContext.memoryEnabled,
              memoryProposal,
              contextState: finalContextState,
              topicShiftDetected,
            };
          },
        });
      } catch (error) {
        next(error);
      }
    },
  };
}
