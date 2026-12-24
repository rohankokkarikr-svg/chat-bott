import { env } from '../../config/env.js';
import { AiServiceError } from '../ai/aiErrors.js';
import { aiService } from '../ai/aiService.js';
import { assertValidUuid } from '../conversationService.js';
import { createUserSupabaseClient } from '../supabaseUserClient.js';
import { pineconeService } from '../vector/pineconeService.js';
import { containsSensitiveData } from './memoryDetector.js';

export const ALLOWED_MEMORY_CATEGORIES = new Set([
  'preference',
  'learning_interest',
  'goal',
  'style',
  'fact',
]);

function validateMemoryContent(content) {
  if (typeof content !== 'string' || !content.trim()) {
    throw new AiServiceError('Memory content cannot be empty.', {
      statusCode: 400,
      code: 'INVALID_MEMORY_CONTENT',
    });
  }
  const trimmed = content.replace(/\s+/g, ' ').trim();
  if (trimmed.length < 3 || trimmed.length > 500) {
    throw new AiServiceError('Memory content must be between 3 and 500 characters.', {
      statusCode: 400,
      code: 'INVALID_MEMORY_LENGTH',
    });
  }
  if (containsSensitiveData(trimmed)) {
    throw new AiServiceError(
      'Passwords, API tokens, payment details, and sensitive personal identifiers cannot be saved to AI memory.',
      { statusCode: 400, code: 'SENSITIVE_MEMORY_BLOCKED' }
    );
  }
  return trimmed;
}

function validateMemoryCategory(category = 'preference') {
  if (typeof category !== 'string' || !ALLOWED_MEMORY_CATEGORIES.has(category)) {
    throw new AiServiceError(
      `Invalid memory category. Allowed: ${Array.from(ALLOWED_MEMORY_CATEGORIES).join(', ')}.`,
      { statusCode: 400, code: 'INVALID_MEMORY_CATEGORY' }
    );
  }
  return category;
}

function scoreMemoriesByKeywordAndRecency(memories, queryText = '', limit = 8) {
  if (memories.length <= limit) return memories;

  const queryWords = new Set(
    String(queryText || '')
      .toLowerCase()
      .split(/\W+/)
      .filter((w) => w.length >= 3)
  );

  const scored = memories.map((mem, idx) => {
    const words = String(mem.content || '').toLowerCase().split(/\W+/);
    let overlap = 0;
    for (const w of words) {
      if (queryWords.has(w)) overlap += 1;
    }
    const styleBoost = mem.category === 'style' || mem.category === 'preference' ? 1.5 : 0;
    const recencyScore = Math.max(0, 1 - idx * 0.02);
    return { mem, score: overlap * 2 + styleBoost + recencyScore };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.mem);
}

/**
 * User-controlled long-term memory service backed by Supabase `memories` & `user_settings`,
 * paired with Pinecone semantic RAG indexing for relevance-ranked retrieval per prompt.
 */
export function createMemoryService(optionsOrGetDb = createUserSupabaseClient) {
  const options =
    typeof optionsOrGetDb === 'function'
      ? { getDb: optionsOrGetDb }
      : optionsOrGetDb || {};

  const getDb = options.getDb || createUserSupabaseClient;
  const vectorDb = options.vectorDb !== undefined ? options.vectorDb : pineconeService;
  const ai = options.ai !== undefined ? options.ai : aiService;
  const embeddingModel = options.embeddingModel || env.aiEmbeddingModel;
  const embeddingDimensions = options.embeddingDimensions || env.aiEmbeddingDimensions;

  async function isVectorReady() {
    return Boolean(vectorDb && (!vectorDb.isConfigured || vectorDb.isConfigured()));
  }

  async function syncMemoriesToPinecone({ userId, memoryList = [] }) {
    if (!memoryList.length || !(await isVectorReady())) {
      return { syncedCount: 0, skipped: true };
    }

    const integrated = Boolean(
      vectorDb.usesIntegratedEmbeddings && (await vectorDb.usesIntegratedEmbeddings())
    );
    const vectorsValues = integrated
      ? memoryList.map(() => [])
      : await ai.embedTexts({
          texts: memoryList.map((m) => m.content),
          model: embeddingModel,
          taskType: 'RETRIEVAL_DOCUMENT',
          title: 'Nexa AI User Memory',
          outputDimensionality: embeddingDimensions,
        });

    const namespace = vectorDb.getNamespaceForUser(userId);
    const records = memoryList.map((mem, idx) => ({
      id: `mem#${mem.id}`,
      values: vectorsValues[idx],
      metadata: {
        user_id: userId,
        record_type: 'memory',
        memory_id: mem.id,
        category: mem.category || 'preference',
        is_active: mem.is_active !== false,
        title: `Memory (${mem.category || 'preference'})`,
        content: mem.content,
      },
    }));

    const res = await vectorDb.upsertVectors({
      namespace,
      vectors: records,
    });
    return { syncedCount: Number(res?.upsertedCount ?? records.length), skipped: false };
  }

  async function deleteMemoryFromPinecone({ userId, memoryId }) {
    if (!(await isVectorReady())) return;
    const namespace = vectorDb.getNamespaceForUser(userId);
    await vectorDb.deleteDocumentVectors({
      namespace,
      userId,
      documentId: memoryId,
      vectorIds: [`mem#${memoryId}`],
    });
  }

  return {
    async getMemorySettings({ userId, accessToken }) {
      const db = getDb(accessToken);
      const { data, error } = await db
        .from('user_settings')
        .select('memory_enabled')
        .eq('user_id', userId)
        .maybeSingle();

      if (error) {
        throw new AiServiceError('Failed to load memory settings.', {
          statusCode: 500,
          code: 'MEMORY_SETTINGS_FETCH_FAILED',
        });
      }

      return {
        memoryEnabled: data ? Boolean(data.memory_enabled) : true,
      };
    },

    async setMemoryEnabled({ userId, accessToken, memoryEnabled }) {
      if (typeof memoryEnabled !== 'boolean') {
        throw new AiServiceError('memoryEnabled must be a boolean.', {
          statusCode: 400,
          code: 'INVALID_MEMORY_SETTING',
        });
      }

      const db = getDb(accessToken);
      const { data, error } = await db
        .from('user_settings')
        .upsert(
          {
            user_id: userId,
            memory_enabled: memoryEnabled,
          },
          { onConflict: 'user_id' }
        )
        .select('memory_enabled')
        .single();

      if (error) {
        throw new AiServiceError('Failed to update memory preference.', {
          statusCode: 500,
          code: 'MEMORY_SETTINGS_UPDATE_FAILED',
        });
      }

      return {
        memoryEnabled: Boolean(data?.memory_enabled),
      };
    },

    async listMemories({ userId, accessToken }) {
      const db = getDb(accessToken);
      const { data, error } = await db
        .from('memories')
        .select(
          'id, user_id, category, content, source_conversation_id, approved_by_user, is_active, created_at, updated_at'
        )
        .eq('user_id', userId)
        .eq('approved_by_user', true)
        .order('updated_at', { ascending: false });

      if (error) {
        throw new AiServiceError('Failed to load saved memories.', {
          statusCode: 500,
          code: 'MEMORY_LIST_FAILED',
        });
      }

      return data || [];
    },

    async syncAllMemoriesToPinecone({ userId, accessToken }) {
      const list = await this.listMemories({ userId, accessToken });
      if (!list.length) {
        return { syncedCount: 0, totalMemories: 0 };
      }
      const res = await syncMemoriesToPinecone({ userId, memoryList: list });
      return {
        syncedCount: res.syncedCount,
        totalMemories: list.length,
        skipped: Boolean(res.skipped),
      };
    },

    async getActiveMemoriesForPrompt({
      userId,
      accessToken,
      queryText = '',
      limit = 8,
    }) {
      const { memoryEnabled } = await this.getMemorySettings({ userId, accessToken });
      if (!memoryEnabled) {
        return { memoryEnabled: false, memories: [], retrievalMode: 'disabled' };
      }

      const db = getDb(accessToken);
      const { data, error } = await db
        .from('memories')
        .select('id, category, content, is_active, updated_at')
        .eq('user_id', userId)
        .eq('approved_by_user', true)
        .eq('is_active', true)
        .order('updated_at', { ascending: false })
        .limit(60);

      if (error) {
        throw new AiServiceError('Failed to retrieve active memories.', {
          statusCode: 500,
          code: 'MEMORY_RETRIEVE_FAILED',
        });
      }

      const all = data || [];
      if (all.length === 0) {
        return { memoryEnabled: true, memories: [], retrievalMode: 'empty' };
      }

      const cleanQuery = String(queryText || '').trim();
      if (cleanQuery && (await isVectorReady())) {
        try {
          const integrated = Boolean(
            vectorDb.usesIntegratedEmbeddings && (await vectorDb.usesIntegratedEmbeddings())
          );
          const [queryVector] = integrated
            ? [[]]
            : await ai.embedTexts({
                texts: [cleanQuery],
                model: embeddingModel,
                taskType: 'RETRIEVAL_QUERY',
                outputDimensionality: embeddingDimensions,
              });

          const namespace = vectorDb.getNamespaceForUser(userId);
          const matches = await vectorDb.queryVectors({
            namespace,
            vector: queryVector,
            queryText: cleanQuery,
            topK: Math.min(20, Math.max(limit * 2, 10)),
            filter: {
              user_id: { $eq: userId },
              record_type: { $eq: 'memory' },
              is_active: { $eq: true },
            },
          });

          const activeMap = new Map(all.map((mem) => [mem.id, mem]));
          const selected = [];
          const selectedIds = new Set();

          // Prioritize top semantically matched memories verified against live Supabase state
          const minScoreThreshold = env.pineconeMinScore ?? 0;
          for (const match of matches || []) {
            if (typeof match?.score === 'number' && minScoreThreshold > 0 && match.score < minScoreThreshold) {
              continue;
            }
            const memId = match?.metadata?.memory_id || String(match?.id || '').replace(/^mem#/, '');
            const row = activeMap.get(memId);
            if (!row || selectedIds.has(row.id)) continue;
            selectedIds.add(row.id);
            selected.push({
              ...row,
              similarity: typeof match.score === 'number' ? Number(match.score.toFixed(3)) : null,
            });
            if (selected.length >= limit) break;
          }

          // Preserve key response style rules if room remains in budget
          if (selected.length < limit) {
            for (const mem of all) {
              if ((mem.category === 'style' || mem.category === 'preference') && !selectedIds.has(mem.id)) {
                selectedIds.add(mem.id);
                selected.push(mem);
                if (selected.length >= limit) break;
              }
            }
          }

          // Cold-start / unindexed legacy memories: best-effort sync for future turns
          if (matches.length === 0) {
            syncMemoriesToPinecone({ userId, memoryList: all }).catch(() => {});
          }

          return {
            memoryEnabled: true,
            memories: selected,
            retrievalMode: 'pinecone',
          };
        } catch (error) {
          console.warn(
            `[Memory RAG] Pinecone retrieval fallback to keyword ranking: ${error?.code || error?.message}`
          );
          // Graceful fallback to keyword+recency ranking if Pinecone is temporarily unreachable
        }
      }

      return {
        memoryEnabled: true,
        memories: scoreMemoriesByKeywordAndRecency(all, cleanQuery, limit),
        retrievalMode: 'keyword_fallback',
      };
    },

    async createApprovedMemory({
      userId,
      accessToken,
      category = 'preference',
      content,
      sourceConversationId = null,
      approvedByUser,
    }) {
      if (approvedByUser !== true) {
        throw new AiServiceError(
          'Explicit user approval (approvedByUser: true) is required before saving a memory.',
          { statusCode: 400, code: 'MEMORY_APPROVAL_REQUIRED' }
        );
      }

      const cleanCategory = validateMemoryCategory(category);
      const cleanContent = validateMemoryContent(content);
      const cleanConvId = sourceConversationId
        ? assertValidUuid(sourceConversationId, 'sourceConversationId')
        : null;

      const db = getDb(accessToken);
      const { data, error } = await db
        .from('memories')
        .insert({
          user_id: userId,
          category: cleanCategory,
          content: cleanContent,
          source_conversation_id: cleanConvId,
          approved_by_user: true,
          is_active: true,
        })
        .select(
          'id, user_id, category, content, source_conversation_id, approved_by_user, is_active, created_at, updated_at'
        )
        .single();

      if (error) {
        throw new AiServiceError('Failed to save memory.', {
          statusCode: 500,
          code: 'MEMORY_SAVE_FAILED',
        });
      }

      let pineconeSynced = false;
      try {
        const syncRes = await syncMemoriesToPinecone({ userId, memoryList: [data] });
        pineconeSynced = !syncRes.skipped;
      } catch {
        pineconeSynced = false;
      }

      return { ...data, pineconeSynced };
    },

    async updateMemory({
      userId,
      accessToken,
      memoryId,
      content,
      category,
      isActive,
    }) {
      const cleanId = assertValidUuid(memoryId, 'memoryId');
      const updates = {};

      if (content !== undefined) {
        updates.content = validateMemoryContent(content);
      }
      if (category !== undefined) {
        updates.category = validateMemoryCategory(category);
      }
      if (isActive !== undefined) {
        if (typeof isActive !== 'boolean') {
          throw new AiServiceError('isActive must be a boolean.', {
            statusCode: 400,
            code: 'INVALID_MEMORY_ACTIVE_FLAG',
          });
        }
        updates.is_active = isActive;
      }

      if (Object.keys(updates).length === 0) {
        throw new AiServiceError('Provide content, category, or isActive to update.', {
          statusCode: 400,
          code: 'NO_UPDATE_FIELDS',
        });
      }

      const db = getDb(accessToken);
      const { data, error } = await db
        .from('memories')
        .update(updates)
        .eq('id', cleanId)
        .eq('user_id', userId)
        .select(
          'id, user_id, category, content, source_conversation_id, approved_by_user, is_active, created_at, updated_at'
        )
        .maybeSingle();

      if (error) {
        throw new AiServiceError('Failed to update memory.', {
          statusCode: 500,
          code: 'MEMORY_UPDATE_FAILED',
        });
      }
      if (!data) {
        throw new AiServiceError('Memory not found.', {
          statusCode: 404,
          code: 'MEMORY_NOT_FOUND',
        });
      }

      try {
        await syncMemoriesToPinecone({ userId, memoryList: [data] });
      } catch {
        // Best-effort index sync; Supabase stays source of truth
      }

      return data;
    },

    async deleteMemory({ userId, accessToken, memoryId }) {
      const cleanId = assertValidUuid(memoryId, 'memoryId');
      const db = getDb(accessToken);

      const { data, error } = await db
        .from('memories')
        .delete()
        .eq('id', cleanId)
        .eq('user_id', userId)
        .select('id')
        .maybeSingle();

      if (error) {
        throw new AiServiceError('Failed to delete memory.', {
          statusCode: 500,
          code: 'MEMORY_DELETE_FAILED',
        });
      }
      if (!data) {
        throw new AiServiceError('Memory not found.', {
          statusCode: 404,
          code: 'MEMORY_NOT_FOUND',
        });
      }

      try {
        await deleteMemoryFromPinecone({ userId, memoryId: data.id });
      } catch {
        // Best-effort vector cleanup
      }

      return { deletedId: data.id };
    },
  };
}

export const memoryService = createMemoryService();
