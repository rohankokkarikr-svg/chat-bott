import { env } from '../config/env.js';
import { aiService } from './ai/aiService.js';
import { AiServiceError } from './ai/aiErrors.js';
import { createAdminSupabaseClient } from './supabaseAdminClient.js';
import { pineconeService } from './vector/pineconeService.js';

function isoHoursAgo(hours) {
  return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
}

function summarizeProviderStatus(ai, vectorDb) {
  const status = ai?.getStatus ? ai.getStatus() : {};
  const vectorStatus = vectorDb?.getStatus ? vectorDb.getStatus() : {};
  return {
    provider: status.provider || env.aiProvider,
    platform: status.platform || 'Google AI Studio',
    sdk: status.sdk || '@google/genai',
    authConfigured: Boolean(status.authConfigured),
    modelConfigured: Boolean(status.modelConfigured),
    configuredModel: status.configuredModel || null,
    visionModelConfigured: Boolean(env.aiVisionModel || status.configuredModel),
    configuredVisionModel: env.aiVisionModel || status.configuredModel || null,
    embeddingModel: env.aiEmbeddingModel || 'gemini-embedding-001',
    embeddingDimensions: env.aiEmbeddingDimensions || 768,
    timeoutMs: status.timeoutMs || env.aiTimeoutMs,
    tavilySearchConfigured: Boolean(env.tavilyApiKey),
    vectorDbProvider: vectorStatus.provider || 'pinecone',
    vectorDbConfigured: Boolean(vectorStatus.configured),
    pineconeIndex: vectorStatus.indexName || null,
  };
}

/**
 * Aggregates cross-platform usage, user counts, storage, errors, and provider status
 * without returning any API secrets, user emails, or private conversation/document content.
 */
export function createAdminService({
  getAdminDb = createAdminSupabaseClient,
  ai = aiService,
  vectorDb = pineconeService,
} = {}) {
  return {
    async getOverview() {
      const db = getAdminDb();
      const since24h = isoHoursAgo(24);
      const since7d = isoHoursAgo(24 * 7);

      const [
        profilesCountRes,
        conversationsCountRes,
        messagesCountRes,
        recentActiveConvsRes,
        usage7dRes,
        recentErrorsRes,
        documentsRes,
      ] = await Promise.all([
        db.from('profiles').select('id', { count: 'exact', head: true }),
        db.from('conversations').select('id', { count: 'exact', head: true }),
        db.from('messages').select('id', { count: 'exact', head: true }),
        db
          .from('conversations')
          .select('user_id')
          .gte('last_message_at', since24h),
        db
          .from('usage_logs')
          .select('user_id, feature, provider, model_name, prompt_tokens, completion_tokens, latency_ms, status, created_at')
          .gte('created_at', since7d)
          .order('created_at', { ascending: false })
          .limit(2000),
        db
          .from('usage_logs')
          .select('id, feature, provider, model_name, status, error_code, latency_ms, created_at')
          .in('status', ['error', 'rate_limited'])
          .order('created_at', { ascending: false })
          .limit(25),
        db
          .from('documents')
          .select('file_size_bytes, status'),
      ]);

      const queryError =
        profilesCountRes.error ||
        conversationsCountRes.error ||
        messagesCountRes.error ||
        recentActiveConvsRes.error ||
        usage7dRes.error ||
        recentErrorsRes.error ||
        documentsRes.error;

      if (queryError) {
        throw new AiServiceError('Failed to aggregate admin telemetry metrics.', {
          statusCode: 500,
          code: 'ADMIN_METRICS_QUERY_FAILED',
        });
      }

      const usageRows = Array.isArray(usage7dRes.data) ? usage7dRes.data : [];
      const activeConvs = Array.isArray(recentActiveConvsRes.data)
        ? recentActiveConvsRes.data
        : [];
      const docRows = Array.isArray(documentsRes.data) ? documentsRes.data : [];
      const errorRows = Array.isArray(recentErrorsRes.data) ? recentErrorsRes.data : [];

      // Distinct active users across last 24h (never return raw user IDs)
      const activeUserIds24h = new Set();
      for (const row of activeConvs) {
        if (row?.user_id) activeUserIds24h.add(row.user_id);
      }
      for (const row of usageRows) {
        if (row?.created_at >= since24h && row?.user_id) {
          activeUserIds24h.add(row.user_id);
        }
      }

      // API usage + rate limit breakdowns across 24h and 7d window
      let requestsLast24h = 0;
      let rateLimited24h = 0;
      let rateLimited7d = 0;
      let errors24h = 0;
      let errors7d = 0;
      let totalPromptTokens7d = 0;
      let totalCompletionTokens7d = 0;
      let latencySum = 0;
      let latencyCount = 0;

      const byFeatureMap = new Map();
      const rateLimitByProviderMap = new Map();

      for (const row of usageRows) {
        const is24h = row.created_at >= since24h;
        if (is24h) requestsLast24h += 1;

        if (row.status === 'rate_limited') {
          rateLimited7d += 1;
          if (is24h) rateLimited24h += 1;
          const pKey = row.provider || 'unknown';
          rateLimitByProviderMap.set(pKey, (rateLimitByProviderMap.get(pKey) || 0) + 1);
        } else if (row.status === 'error') {
          errors7d += 1;
          if (is24h) errors24h += 1;
        }

        totalPromptTokens7d += Number(row.prompt_tokens) || 0;
        totalCompletionTokens7d += Number(row.completion_tokens) || 0;
        if (typeof row.latency_ms === 'number' && Number.isFinite(row.latency_ms)) {
          latencySum += row.latency_ms;
          latencyCount += 1;
        }

        const feat = row.feature || 'chat';
        const existingFeat = byFeatureMap.get(feat) || {
          feature: feat,
          requests: 0,
          errors: 0,
          rateLimited: 0,
          tokens: 0,
        };
        existingFeat.requests += 1;
        if (row.status === 'error') existingFeat.errors += 1;
        if (row.status === 'rate_limited') existingFeat.rateLimited += 1;
        existingFeat.tokens +=
          (Number(row.prompt_tokens) || 0) + (Number(row.completion_tokens) || 0);
        byFeatureMap.set(feat, existingFeat);
      }

      // File storage metrics from `documents`
      let totalStorageBytes = 0;
      let readyFiles = 0;
      let failedFiles = 0;
      for (const doc of docRows) {
        totalStorageBytes += Number(doc.file_size_bytes) || 0;
        if (doc.status === 'ready') readyFiles += 1;
        if (doc.status === 'failed') failedFiles += 1;
      }

      const providerStatus = summarizeProviderStatus(ai, vectorDb);

      return {
        generatedAt: new Date().toISOString(),
        summary: {
          totalRegisteredUsers: profilesCountRes.count ?? 0,
          totalConversations: conversationsCountRes.count ?? 0,
          totalMessages: messagesCountRes.count ?? 0,
          dailyActiveUsers: activeUserIds24h.size,
        },
        apiUsage: {
          windowDays: 7,
          requestsLast24h,
          requestsLast7d: usageRows.length,
          errorsLast24h: errors24h,
          errorsLast7d: errors7d,
          totalPromptTokens7d,
          totalCompletionTokens7d,
          totalTokens7d: totalPromptTokens7d + totalCompletionTokens7d,
          avgLatencyMs: latencyCount > 0 ? Math.round(latencySum / latencyCount) : null,
          byFeature: Array.from(byFeatureMap.values()).sort((a, b) => b.requests - a.requests),
          truncatedAtSampleLimit: usageRows.length >= 2000,
        },
        rateLimits: {
          rateLimitedLast24h: rateLimited24h,
          rateLimitedLast7d: rateLimited7d,
          byProvider: Array.from(rateLimitByProviderMap.entries()).map(([provider, count]) => ({
            provider,
            count,
          })),
          recentEvents: errorRows
            .filter((r) => r.status === 'rate_limited')
            .slice(0, 10)
            .map((r) => ({
              id: r.id,
              feature: r.feature,
              provider: r.provider,
              modelName: r.model_name,
              errorCode: r.error_code || 'RATE_LIMITED',
              createdAt: r.created_at,
            })),
        },
        errorLogs: errorRows.map((r) => ({
          id: r.id,
          feature: r.feature,
          provider: r.provider,
          modelName: r.model_name,
          status: r.status,
          errorCode: r.error_code || 'UNKNOWN_ERROR',
          latencyMs: r.latency_ms,
          createdAt: r.created_at,
        })),
        storageUsage: {
          totalFiles: docRows.length,
          readyFiles,
          failedFiles,
          totalBytes: totalStorageBytes,
          totalMegabytes: Number((totalStorageBytes / (1024 * 1024)).toFixed(2)),
        },
        providerStatus,
        availabilityNotes: {
          dailyActiveUsers:
            'Computed from distinct authenticated users active in conversations or usage_logs over the trailing 24 hours (Supabase Auth last_sign_in_at is not queried directly).',
          storageUsage:
            'Aggregated from tracked PDF records in public.documents; transient in-memory vision uploads and orphaned bucket blobs (if any) are not included.',
          rateLimits:
            'Tracks upstream Gemini & Tavily rate-limit events recorded in usage_logs; Express HTTP request-rate throttling telemetry is queued for Step 15.',
        },
      };
    },

    async verifyProviderConnectivity() {
      const startedAt = Date.now();
      const providerStatus = summarizeProviderStatus(ai, vectorDb);
      const vectorConnectivity = vectorDb?.checkConnectivity
        ? await vectorDb.checkConnectivity()
        : { reachable: false, errorCode: 'VECTOR_DB_NOT_CONFIGURED' };

      if (!providerStatus.authConfigured) {
        return {
          reachable: false,
          latencyMs: Date.now() - startedAt,
          errorCode: 'AI_KEY_MISSING',
          providerStatus,
          vectorConnectivity,
        };
      }

      try {
        const models = await ai.listModels({ timeoutMs: 8000 });
        return {
          reachable: true,
          latencyMs: Date.now() - startedAt,
          availableModelCount: Array.isArray(models) ? models.length : 0,
          providerStatus,
          vectorConnectivity,
        };
      } catch (error) {
        return {
          reachable: false,
          latencyMs: Date.now() - startedAt,
          errorCode: error?.code || 'PROVIDER_UNREACHABLE',
          providerStatus,
          vectorConnectivity,
        };
      }
    },
  };
}

export const adminService = createAdminService();
