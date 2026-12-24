import { AiServiceError } from './ai/aiErrors.js';
import {
  extractContextState,
  isContextCheckpointMessage,
} from './context/conversationContextService.js';
import { ALLOWED_PERSONALITIES } from './settingsService.js';
import { createUserSupabaseClient } from './supabaseUserClient.js';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function assertValidUuid(value, fieldName = 'id') {
  if (typeof value !== 'string' || !UUID_REGEX.test(value.trim())) {
    throw new AiServiceError(`Invalid ${fieldName} format.`, {
      statusCode: 400,
      code: 'INVALID_UUID',
    });
  }
  return value.trim();
}

export function buildConversationTitle(message) {
  if (typeof message !== 'string') return 'New Conversation';
  const cleaned = message
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#>*_`~[\]()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return 'New Conversation';
  if (cleaned.length <= 56) return cleaned;

  const sliced = cleaned.slice(0, 56);
  const lastSpace = sliced.lastIndexOf(' ');
  const base = lastSpace > 24 ? sliced.slice(0, lastSpace) : sliced;
  return `${base.trim()}...`;
}

function escapeIlikePattern(value) {
  return value.replace(/[\\%_]/g, '\\$&');
}

function handleDbError(error, fallbackMessage) {
  if (error instanceof AiServiceError) return error;
  return new AiServiceError(fallbackMessage || 'Database operation failed.', {
    statusCode: 500,
    code: error?.code || 'DB_ERROR',
  });
}

/**
 * Modular conversation & message persistence service scoped to the authenticated user.
 * Accepts getDb dependency injection for unit testing.
 */
export function createConversationService(getDb = createUserSupabaseClient) {
  return {
    async listConversations({
      userId,
      accessToken,
      search = '',
      folderId,
      favoritesOnly = false,
      limit = 50,
    }) {
      const db = getDb(accessToken);
      const safeLimit = Math.min(100, Math.max(1, Number(limit) || 50));

      let query = db
        .from('conversations')
        .select(
          'id, user_id, folder_id, title, is_favorite, is_archived, personality, last_message_at, created_at, updated_at'
        )
        .eq('user_id', userId)
        .eq('is_archived', false);

      if (favoritesOnly === true) {
        query = query.eq('is_favorite', true);
      }

      if (folderId === 'none') {
        query = query.is('folder_id', null);
      } else if (typeof folderId === 'string' && folderId.trim()) {
        query = query.eq('folder_id', assertValidUuid(folderId, 'folderId'));
      }

      query = query.order('last_message_at', { ascending: false }).limit(safeLimit);

      const trimmedSearch = typeof search === 'string' ? search.trim() : '';
      if (trimmedSearch) {
        query = query.ilike('title', `%${escapeIlikePattern(trimmedSearch)}%`);
      }

      const { data, error } = await query;
      if (error) throw handleDbError(error, 'Failed to load conversations.');
      return data || [];
    },

    async createConversation({
      userId,
      accessToken,
      title = 'New Conversation',
      personality = 'General Assistant',
      folderId = null,
    }) {
      const cleanTitle =
        typeof title === 'string' && title.trim()
          ? title.trim().slice(0, 120)
          : 'New Conversation';
      const cleanPersonality = ALLOWED_PERSONALITIES.includes(personality)
        ? personality
        : 'General Assistant';
      const cleanFolderId =
        folderId !== undefined && folderId !== null && folderId !== ''
          ? assertValidUuid(folderId, 'folderId')
          : null;

      const db = getDb(accessToken);
      const { data, error } = await db
        .from('conversations')
        .insert({
          user_id: userId,
          title: cleanTitle,
          personality: cleanPersonality,
          folder_id: cleanFolderId,
          last_message_at: new Date().toISOString(),
        })
        .select(
          'id, user_id, folder_id, title, is_favorite, is_archived, personality, last_message_at, created_at, updated_at'
        )
        .single();

      if (error) {
        if (error.code === '23503') {
          throw new AiServiceError('Selected folder was not found.', {
            statusCode: 404,
            code: 'FOLDER_NOT_FOUND',
          });
        }
        throw handleDbError(error, 'Failed to create conversation.');
      }
      return data;
    },

    async getConversationWithMessages({ userId, accessToken, conversationId }) {
      const cleanId = assertValidUuid(conversationId, 'conversationId');
      const db = getDb(accessToken);

      const { data: conversation, error: convError } = await db
        .from('conversations')
        .select(
          'id, user_id, folder_id, title, is_favorite, is_archived, personality, last_message_at, created_at, updated_at'
        )
        .eq('id', cleanId)
        .eq('user_id', userId)
        .maybeSingle();

      if (convError) throw handleDbError(convError, 'Failed to fetch conversation.');
      if (!conversation) {
        throw new AiServiceError('Conversation not found.', {
          statusCode: 404,
          code: 'CONVERSATION_NOT_FOUND',
        });
      }

      const { data: messages, error: msgError } = await db
        .from('messages')
        .select(
          'id, conversation_id, user_id, role, content, mode, citations, attachments, model_used, token_count, created_at, updated_at'
        )
        .eq('conversation_id', cleanId)
        .eq('user_id', userId)
        .order('created_at', { ascending: true });

      if (msgError) throw handleDbError(msgError, 'Failed to load conversation messages.');

      const rawMessages = messages || [];
      const visibleMessages = rawMessages.filter((msg) => !isContextCheckpointMessage(msg));
      const contextState = extractContextState(rawMessages);

      return {
        conversation,
        messages: visibleMessages,
        contextState,
      };
    },

    async updateConversation({
      userId,
      accessToken,
      conversationId,
      title,
      isFavorite,
      folderId,
      personality,
    }) {
      const cleanId = assertValidUuid(conversationId, 'conversationId');
      const updates = {};

      if (title !== undefined) {
        if (typeof title !== 'string' || !title.trim()) {
          throw new AiServiceError('Conversation title cannot be empty.', {
            statusCode: 400,
            code: 'INVALID_TITLE',
          });
        }
        const trimmed = title.trim();
        if (trimmed.length > 120) {
          throw new AiServiceError('Conversation title cannot exceed 120 characters.', {
            statusCode: 400,
            code: 'TITLE_TOO_LONG',
          });
        }
        updates.title = trimmed;
      }

      if (isFavorite !== undefined) {
        if (typeof isFavorite !== 'boolean') {
          throw new AiServiceError('isFavorite must be a boolean.', {
            statusCode: 400,
            code: 'INVALID_FAVORITE_FLAG',
          });
        }
        updates.is_favorite = isFavorite;
      }

      if (folderId !== undefined) {
        if (folderId === null || folderId === '') {
          updates.folder_id = null;
        } else {
          updates.folder_id = assertValidUuid(folderId, 'folderId');
        }
      }

      if (personality !== undefined) {
        if (!ALLOWED_PERSONALITIES.includes(personality)) {
          throw new AiServiceError(
            `personality must be one of: ${ALLOWED_PERSONALITIES.join(', ')}.`,
            { statusCode: 400, code: 'INVALID_PERSONALITY' }
          );
        }
        updates.personality = personality;
      }

      if (Object.keys(updates).length === 0) {
        throw new AiServiceError(
          'Provide title, isFavorite, folderId, or personality to update.',
          {
            statusCode: 400,
            code: 'NO_UPDATE_FIELDS',
          }
        );
      }

      const db = getDb(accessToken);
      const { data, error } = await db
        .from('conversations')
        .update(updates)
        .eq('id', cleanId)
        .eq('user_id', userId)
        .select(
          'id, user_id, folder_id, title, is_favorite, is_archived, personality, last_message_at, created_at, updated_at'
        )
        .maybeSingle();

      if (error) {
        if (error.code === '23503') {
          throw new AiServiceError('Target folder was not found.', {
            statusCode: 404,
            code: 'FOLDER_NOT_FOUND',
          });
        }
        throw handleDbError(error, 'Failed to update conversation.');
      }
      if (!data) {
        throw new AiServiceError('Conversation not found.', {
          statusCode: 404,
          code: 'CONVERSATION_NOT_FOUND',
        });
      }

      return data;
    },

    async deleteConversation({ userId, accessToken, conversationId }) {
      const cleanId = assertValidUuid(conversationId, 'conversationId');
      const db = getDb(accessToken);

      const { data, error } = await db
        .from('conversations')
        .delete()
        .eq('id', cleanId)
        .eq('user_id', userId)
        .select('id')
        .maybeSingle();

      if (error) throw handleDbError(error, 'Failed to delete conversation.');
      if (!data) {
        throw new AiServiceError('Conversation not found.', {
          statusCode: 404,
          code: 'CONVERSATION_NOT_FOUND',
        });
      }

      return { deletedId: data.id };
    },

    async saveMessage({
      userId,
      accessToken,
      conversationId,
      role,
      content,
      mode = 'chat',
      citations = [],
      attachments = [],
      modelUsed = null,
      tokenCount = null,
    }) {
      const cleanConvId = assertValidUuid(conversationId, 'conversationId');
      const db = getDb(accessToken);
      const nowIso = new Date().toISOString();

      const { data: savedMessage, error: insertError } = await db
        .from('messages')
        .insert({
          conversation_id: cleanConvId,
          user_id: userId,
          role,
          content,
          mode,
          citations: Array.isArray(citations) ? citations : [],
          attachments: Array.isArray(attachments) ? attachments : [],
          model_used: modelUsed,
          token_count: tokenCount,
        })
        .select(
          'id, conversation_id, user_id, role, content, mode, citations, attachments, model_used, token_count, created_at, updated_at'
        )
        .single();

      if (insertError) throw handleDbError(insertError, 'Failed to save message.');

      await db
        .from('conversations')
        .update({ last_message_at: nowIso })
        .eq('id', cleanConvId)
        .eq('user_id', userId);

      return savedMessage;
    },

    async updateMessageContent({
      userId,
      accessToken,
      messageId,
      content,
      modelUsed = null,
      tokenCount = null,
    }) {
      const cleanMsgId = assertValidUuid(messageId, 'messageId');
      const db = getDb(accessToken);

      const { data, error } = await db
        .from('messages')
        .update({
          content,
          model_used: modelUsed,
          token_count: tokenCount,
        })
        .eq('id', cleanMsgId)
        .eq('user_id', userId)
        .select(
          'id, conversation_id, user_id, role, content, mode, citations, attachments, model_used, token_count, created_at, updated_at'
        )
        .maybeSingle();

      if (error) throw handleDbError(error, 'Failed to update message.');
      if (!data) {
        throw new AiServiceError('Message not found.', {
          statusCode: 404,
          code: 'MESSAGE_NOT_FOUND',
        });
      }
      return data;
    },

    async saveContextCheckpoint({
      userId,
      accessToken,
      conversationId,
      contextState,
    }) {
      const cleanConvId = assertValidUuid(conversationId, 'conversationId');
      const db = getDb(accessToken);
      const checkpointAttachment = {
        kind: 'context_checkpoint',
        version: 1,
        summarizedCount: Number(contextState?.summarizedCount) || 0,
        currentTopic: contextState?.currentTopic || null,
        previousTopic: contextState?.previousTopic || null,
        topics: Array.isArray(contextState?.topics) ? contextState.topics : [],
        topicHistory: Array.isArray(contextState?.topicHistory)
          ? contextState.topicHistory
          : [],
        topicShiftCount: Number(contextState?.topicShiftCount) || 0,
        lastDocumentId: contextState?.lastDocumentId || null,
        lastDocumentName: contextState?.lastDocumentName || null,
        updatedAt: contextState?.updatedAt || new Date().toISOString(),
      };

      const checkpointContent = String(
        contextState?.summary ||
          (contextState?.currentTopic ? `Topic: ${contextState.currentTopic}` : 'Context checkpoint')
      ).slice(0, 4000);

      if (contextState?.checkpointId) {
        const cleanCheckpointId = assertValidUuid(contextState.checkpointId, 'checkpointId');
        const { data, error } = await db
          .from('messages')
          .update({
            content: checkpointContent,
            attachments: [checkpointAttachment],
          })
          .eq('id', cleanCheckpointId)
          .eq('conversation_id', cleanConvId)
          .eq('user_id', userId)
          .select(
            'id, conversation_id, user_id, role, content, mode, citations, attachments, created_at, updated_at'
          )
          .maybeSingle();

        if (!error && data) return data;
      }

      const { data, error } = await db
        .from('messages')
        .insert({
          conversation_id: cleanConvId,
          user_id: userId,
          role: 'system',
          content: checkpointContent,
          mode: 'chat',
          citations: [],
          attachments: [checkpointAttachment],
        })
        .select(
          'id, conversation_id, user_id, role, content, mode, citations, attachments, created_at, updated_at'
        )
        .single();

      if (error) throw handleDbError(error, 'Failed to save conversation context checkpoint.');
      return data;
    },

    async getRegenerationContext({
      userId,
      accessToken,
      conversationId,
      targetMessageId,
    }) {
      const { conversation, messages, contextState } = await this.getConversationWithMessages({
        userId,
        accessToken,
        conversationId,
      });

      let targetIndex = -1;
      if (targetMessageId) {
        const cleanMsgId = assertValidUuid(targetMessageId, 'messageId');
        targetIndex = messages.findIndex(
          (m) => m.id === cleanMsgId && m.role === 'assistant'
        );
      } else {
        for (let i = messages.length - 1; i >= 0; i -= 1) {
          if (messages[i].role === 'assistant') {
            targetIndex = i;
            break;
          }
        }
      }

      if (targetIndex === -1) {
        throw new AiServiceError('No assistant message found to regenerate.', {
          statusCode: 404,
          code: 'MESSAGE_NOT_FOUND',
        });
      }

      let promptIndex = -1;
      for (let i = targetIndex - 1; i >= 0; i -= 1) {
        if (messages[i].role === 'user') {
          promptIndex = i;
          break;
        }
      }

      if (promptIndex === -1) {
        throw new AiServiceError('No preceding user message found to regenerate from.', {
          statusCode: 400,
          code: 'NO_USER_PROMPT_TO_REGENERATE',
        });
      }

      return {
        conversation,
        targetAssistantMessage: messages[targetIndex],
        userPromptMessage: messages[promptIndex],
        historyBeforePrompt: messages.slice(Math.max(0, promptIndex - 12), promptIndex),
        contextState,
      };
    },

    async submitFeedback({
      userId,
      accessToken,
      conversationId,
      messageId,
      rating,
      category = null,
      comment = null,
    }) {
      const cleanConvId = assertValidUuid(conversationId, 'conversationId');
      const cleanMsgId = assertValidUuid(messageId, 'messageId');

      if (rating !== 1 && rating !== -1) {
        throw new AiServiceError('Feedback rating must be 1 or -1.', {
          statusCode: 400,
          code: 'INVALID_FEEDBACK_RATING',
        });
      }

      const db = getDb(accessToken);

      const { data: messageRow, error: msgLookupError } = await db
        .from('messages')
        .select('id, conversation_id, user_id')
        .eq('id', cleanMsgId)
        .eq('conversation_id', cleanConvId)
        .eq('user_id', userId)
        .maybeSingle();

      if (msgLookupError) throw handleDbError(msgLookupError, 'Failed to verify target message.');
      if (!messageRow) {
        throw new AiServiceError('Message not found in this conversation.', {
          statusCode: 404,
          code: 'MESSAGE_NOT_FOUND',
        });
      }

      const cleanCategory =
        typeof category === 'string' && category.trim() ? category.trim().slice(0, 60) : null;
      const cleanComment =
        typeof comment === 'string' && comment.trim() ? comment.trim().slice(0, 1000) : null;

      const { data, error } = await db
        .from('feedback')
        .insert({
          user_id: userId,
          conversation_id: cleanConvId,
          message_id: cleanMsgId,
          rating,
          category: cleanCategory,
          comment: cleanComment,
        })
        .select('id, conversation_id, message_id, rating, category, comment, created_at')
        .single();

      if (error) throw handleDbError(error, 'Failed to save feedback.');
      return data;
    },
  };
}

export const conversationService = createConversationService();
