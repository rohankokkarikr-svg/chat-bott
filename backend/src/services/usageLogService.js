import { createUserSupabaseClient } from '../services/supabaseUserClient.js';

/**
 * Best-effort telemetry logger writing non-sensitive usage metrics to `usage_logs`.
 * Failures never interrupt user-facing chat responses.
 */
export function createUsageLogService(getDb = createUserSupabaseClient) {
  return {
    async recordUsage({
      userId,
      accessToken,
      conversationId = null,
      feature = 'chat',
      provider = null,
      modelName = null,
      promptTokens = 0,
      completionTokens = 0,
      latencyMs = null,
      status = 'success',
      errorCode = null,
    }) {
      if (!userId || !accessToken) return;
      try {
        const db = getDb(accessToken);
        await db.from('usage_logs').insert({
          user_id: userId,
          conversation_id: conversationId,
          feature,
          provider,
          model_name: modelName,
          prompt_tokens: Math.max(0, Number(promptTokens) || 0),
          completion_tokens: Math.max(0, Number(completionTokens) || 0),
          latency_ms:
            typeof latencyMs === 'number' && Number.isFinite(latencyMs)
              ? Math.max(0, Math.round(latencyMs))
              : null,
          status,
          error_code: errorCode,
        });
      } catch {
        // Usage telemetry is best-effort and must not block core chat execution
      }
    },
  };
}

export const usageLogService = createUsageLogService();
