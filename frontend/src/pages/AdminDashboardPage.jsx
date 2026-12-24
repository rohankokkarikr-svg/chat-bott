import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Cpu,
  Database,
  Gauge,
  HardDrive,
  Loader2,
  MessageSquare,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAdminStore } from '../store/useAdminStore';
import { useAuthStore } from '../store/useAuthStore';

function formatNumber(val) {
  if (typeof val !== 'number' || !Number.isFinite(val)) return '0';
  return val.toLocaleString();
}

function formatDateTime(isoString) {
  if (!isoString) return '—';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AdminDashboardPage() {
  const accessToken = useAuthStore((s) => s.session?.access_token);

  const overview = useAdminStore((s) => s.overview);
  const loading = useAdminStore((s) => s.loading);
  const probingProvider = useAdminStore((s) => s.probingProvider);
  const providerProbe = useAdminStore((s) => s.providerProbe);
  const error = useAdminStore((s) => s.error);
  const errorCode = useAdminStore((s) => s.errorCode);
  const forbidden = useAdminStore((s) => s.forbidden);
  const loadOverview = useAdminStore((s) => s.loadOverview);
  const runProviderHealthCheck = useAdminStore((s) => s.runProviderHealthCheck);

  useEffect(() => {
    if (accessToken) {
      loadOverview({ accessToken });
    }
  }, [accessToken, loadOverview]);

  if (forbidden) {
    return (
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-10 flex items-center justify-center">
        <div className="max-w-md w-full rounded-2xl border border-red-500/30 bg-white dark:bg-[#14161e] p-6 text-center space-y-4">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-red-500/12 flex items-center justify-center text-red-500">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-semibold text-neutral-900 dark:text-white">
              Administrator Access Required
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
              Your account does not hold the backend <code className="font-mono">admin</code> role in PostgreSQL <code className="font-mono">profiles</code>. Administrative metrics are protected on the server.
            </p>
          </div>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-medium text-white hover:bg-violet-500"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Workspace Chat</span>
          </Link>
        </div>
      </div>
    );
  }

  const summary = overview?.summary;
  const apiUsage = overview?.apiUsage;
  const rateLimits = overview?.rateLimits;
  const storageUsage = overview?.storageUsage;
  const providerStatus = overview?.providerStatus;
  const errorLogs = overview?.errorLogs || [];
  const notes = overview?.availabilityNotes || {};

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
      <div className="mx-auto max-w-6xl space-y-6 animate-nexa-fade-up">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-violet-500" />
              <h2 className="text-xl font-semibold text-neutral-900 dark:text-white">
                Nexa AI Admin Dashboard
              </h2>
              <span className="rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                Server Role Verified
              </span>
            </div>
            <p className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400">
              Platform health, usage telemetry, storage, and redacted error monitoring (zero user content or secrets exposed).
            </p>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => loadOverview({ accessToken })}
            className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#14161e] px-3.5 py-2 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:border-violet-500/50 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Metrics</span>
          </button>
        </div>

        {error && !forbidden && (
          <div
            role="alert"
            className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-amber-800 dark:text-amber-200 space-y-1"
          >
            <p className="font-semibold">
              {errorCode === 'ADMIN_DB_NOT_CONFIGURED'
                ? 'Backend Admin Database Not Configured'
                : 'Unable to Load Some Admin Metrics'}
            </p>
            <p>{error}</p>
          </div>
        )}

        {loading && !overview ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3 text-xs text-neutral-500">
            <Loader2 className="h-5 w-5 animate-spin text-violet-500" />
            <span>Aggregating platform telemetry...</span>
          </div>
        ) : overview ? (
          <>
            {/* Top 4 KPI Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-2xl border border-neutral-200/90 dark:border-neutral-800/90 bg-white dark:bg-[#14161e] p-4 space-y-1.5">
                <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
                  <span>Registered Users</span>
                  <Users className="h-4 w-4 text-violet-500" />
                </div>
                <p className="text-2xl font-semibold text-neutral-900 dark:text-white">
                  {formatNumber(summary?.totalRegisteredUsers)}
                </p>
                <p className="text-[11px] text-neutral-500">Rows in public.profiles</p>
              </div>

              <div className="rounded-2xl border border-neutral-200/90 dark:border-neutral-800/90 bg-white dark:bg-[#14161e] p-4 space-y-1.5">
                <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
                  <span>Daily Active Users (24h)</span>
                  <Activity className="h-4 w-4 text-emerald-500" />
                </div>
                <p className="text-2xl font-semibold text-neutral-900 dark:text-white">
                  {formatNumber(summary?.dailyActiveUsers)}
                </p>
                <p className="text-[11px] text-neutral-500">Active via chats or usage logs</p>
              </div>

              <div className="rounded-2xl border border-neutral-200/90 dark:border-neutral-800/90 bg-white dark:bg-[#14161e] p-4 space-y-1.5">
                <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
                  <span>Total Conversations</span>
                  <MessageSquare className="h-4 w-4 text-blue-500" />
                </div>
                <p className="text-2xl font-semibold text-neutral-900 dark:text-white">
                  {formatNumber(summary?.totalConversations)}
                </p>
                <p className="text-[11px] text-neutral-500">
                  {formatNumber(summary?.totalMessages)} stored messages
                </p>
              </div>

              <div className="rounded-2xl border border-neutral-200/90 dark:border-neutral-800/90 bg-white dark:bg-[#14161e] p-4 space-y-1.5">
                <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
                  <span>PDF Storage Usage</span>
                  <HardDrive className="h-4 w-4 text-amber-500" />
                </div>
                <p className="text-2xl font-semibold text-neutral-900 dark:text-white">
                  {storageUsage?.totalMegabytes ?? 0} MB
                </p>
                <p className="text-[11px] text-neutral-500">
                  {formatNumber(storageUsage?.totalFiles)} tracked PDFs ({formatNumber(storageUsage?.readyFiles)} ready)
                </p>
              </div>
            </div>

            {/* API Usage + Rate Limits + AI Provider Health */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* API Usage Breakdown */}
              <section className="lg:col-span-7 rounded-2xl border border-neutral-200/90 dark:border-neutral-800/90 bg-white dark:bg-[#14161e] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                    <Database className="h-4 w-4 text-blue-500" />
                    <span>API Usage Statistics (7-Day Window)</span>
                  </div>
                  {apiUsage?.avgLatencyMs !== null && apiUsage?.avgLatencyMs !== undefined && (
                    <span className="rounded-full bg-blue-500/10 px-2.5 py-0.5 text-[11px] font-medium text-blue-600 dark:text-blue-400">
                      Avg Latency: {apiUsage.avgLatencyMs} ms
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-3 text-xs">
                  <div className="rounded-xl bg-neutral-50 dark:bg-[#101219] border border-neutral-200/70 dark:border-neutral-800 p-3">
                    <p className="text-neutral-500">Requests (24h)</p>
                    <p className="mt-1 text-lg font-semibold text-neutral-900 dark:text-white">
                      {formatNumber(apiUsage?.requestsLast24h)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-neutral-50 dark:bg-[#101219] border border-neutral-200/70 dark:border-neutral-800 p-3">
                    <p className="text-neutral-500">Requests (7d)</p>
                    <p className="mt-1 text-lg font-semibold text-neutral-900 dark:text-white">
                      {formatNumber(apiUsage?.requestsLast7d)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-neutral-50 dark:bg-[#101219] border border-neutral-200/70 dark:border-neutral-800 p-3">
                    <p className="text-neutral-500">Tokens (7d)</p>
                    <p className="mt-1 text-lg font-semibold text-neutral-900 dark:text-white">
                      {formatNumber(apiUsage?.totalTokens7d)}
                    </p>
                  </div>
                </div>

                {apiUsage?.byFeature?.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-500">
                          <th className="py-2 font-medium">Feature</th>
                          <th className="py-2 font-medium">Requests</th>
                          <th className="py-2 font-medium">Tokens</th>
                          <th className="py-2 font-medium">Errors</th>
                          <th className="py-2 font-medium">429s</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/80">
                        {apiUsage.byFeature.map((row) => (
                          <tr key={row.feature}>
                            <td className="py-2 font-mono text-neutral-800 dark:text-neutral-200">
                              {row.feature}
                            </td>
                            <td className="py-2">{formatNumber(row.requests)}</td>
                            <td className="py-2">{formatNumber(row.tokens)}</td>
                            <td className="py-2 text-red-500">{formatNumber(row.errors)}</td>
                            <td className="py-2 text-amber-500">{formatNumber(row.rateLimited)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="text-xs text-neutral-500 py-4 text-center">
                    No API telemetry events logged in the past 7 days yet.
                  </p>
                )}
              </section>

              {/* AI Provider Status & Rate-Limit Monitor */}
              <div className="lg:col-span-5 space-y-5">
                <section className="rounded-2xl border border-neutral-200/90 dark:border-neutral-800/90 bg-white dark:bg-[#14161e] p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                      <Cpu className="h-4 w-4 text-violet-500" />
                      <span>AI Provider Status</span>
                    </div>
                    <button
                      type="button"
                      disabled={probingProvider}
                      onClick={() => runProviderHealthCheck({ accessToken })}
                      className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 dark:border-neutral-800 px-2.5 py-1 text-[11px] font-medium text-neutral-700 dark:text-neutral-200 hover:border-violet-500/50 cursor-pointer disabled:opacity-50"
                    >
                      {probingProvider ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <RefreshCw className="h-3 w-3" />
                      )}
                      <span>Test Connectivity</span>
                    </button>
                  </div>

                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-neutral-500">Provider SDK</span>
                      <span className="font-mono text-neutral-800 dark:text-neutral-200">
                        {providerStatus?.provider} ({providerStatus?.sdk})
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-neutral-500">Gemini API Key</span>
                      <span className="inline-flex items-center gap-1 font-medium">
                        {providerStatus?.authConfigured ? (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                            <span className="text-emerald-600 dark:text-emerald-400">Configured (Redacted)</span>
                          </>
                        ) : (
                          <>
                            <XCircle className="h-3.5 w-3.5 text-red-500" />
                            <span className="text-red-500">Not Set</span>
                          </>
                        )}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-neutral-500">Primary Model</span>
                      <span className="font-mono text-neutral-800 dark:text-neutral-200">
                        {providerStatus?.configuredModel || 'Unset'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-neutral-500">Embedding Model</span>
                      <span className="font-mono text-neutral-800 dark:text-neutral-200">
                        {providerStatus?.embeddingModel} ({providerStatus?.embeddingDimensions}d)
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-neutral-500">Tavily Search Key</span>
                      <span className="font-medium text-neutral-800 dark:text-neutral-200">
                        {providerStatus?.tavilySearchConfigured ? 'Configured (Redacted)' : 'Not Set'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-neutral-500">Vector Database (Pinecone)</span>
                      <span className="font-medium text-neutral-800 dark:text-neutral-200">
                        {providerStatus?.vectorDbConfigured
                          ? `Configured${providerStatus?.pineconeIndex ? ` (${providerStatus.pineconeIndex})` : ''}`
                          : 'Not Set'}
                      </span>
                    </div>
                  </div>

                  {providerProbe && (
                    <div
                      className={`rounded-xl border px-3 py-2 text-xs space-y-1 ${
                        providerProbe.reachable
                          ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                          : 'border-red-500/35 bg-red-500/10 text-red-700 dark:text-red-300'
                      }`}
                    >
                      <div>
                        {providerProbe.reachable
                          ? `Live Gemini reachable (${providerProbe.availableModelCount} models listed in ${providerProbe.latencyMs}ms).`
                          : `Provider probe failed (${providerProbe.errorCode}) after ${providerProbe.latencyMs}ms.`}
                      </div>
                      {providerProbe.vectorConnectivity && (
                        <div className="text-[11px] opacity-90">
                          {providerProbe.vectorConnectivity.reachable
                            ? `Pinecone index reachable (${providerProbe.vectorConnectivity.dimension}d, ${providerProbe.vectorConnectivity.totalVectorCount} vectors).`
                            : `Pinecone status: ${providerProbe.vectorConnectivity.errorCode || 'NOT_CONFIGURED'}.`}
                        </div>
                      )}
                    </div>
                  )}
                </section>

                <section className="rounded-2xl border border-neutral-200/90 dark:border-neutral-800/90 bg-white dark:bg-[#14161e] p-5 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                    <Gauge className="h-4 w-4 text-amber-500" />
                    <span>Rate-Limit Monitoring</span>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="rounded-xl bg-neutral-50 dark:bg-[#101219] border border-neutral-200/70 dark:border-neutral-800 p-3">
                      <p className="text-neutral-500">429 Events (24h)</p>
                      <p className="mt-1 text-lg font-semibold text-neutral-900 dark:text-white">
                        {formatNumber(rateLimits?.rateLimitedLast24h)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-neutral-50 dark:bg-[#101219] border border-neutral-200/70 dark:border-neutral-800 p-3">
                      <p className="text-neutral-500">429 Events (7d)</p>
                      <p className="mt-1 text-lg font-semibold text-neutral-900 dark:text-white">
                        {formatNumber(rateLimits?.rateLimitedLast7d)}
                      </p>
                    </div>
                  </div>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400 leading-relaxed">
                    {notes.rateLimits}
                  </p>
                </section>
              </div>
            </div>

            {/* Redacted Error Logs */}
            <section className="rounded-2xl border border-neutral-200/90 dark:border-neutral-800/90 bg-white dark:bg-[#14161e] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                  <AlertTriangle className="h-4 w-4 text-red-500" />
                  <span>Recent Error &amp; Rate-Limit Logs (Redacted)</span>
                </div>
                <span className="text-[11px] text-neutral-500">
                  24h errors: {formatNumber(apiUsage?.errorsLast24h)} • 7d errors: {formatNumber(apiUsage?.errorsLast7d)}
                </span>
              </div>

              {errorLogs.length === 0 ? (
                <p className="text-xs text-neutral-500 py-4 text-center">
                  No provider error or rate-limit events recorded.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-500">
                        <th className="py-2 font-medium">Timestamp</th>
                        <th className="py-2 font-medium">Feature</th>
                        <th className="py-2 font-medium">Provider</th>
                        <th className="py-2 font-medium">Status</th>
                        <th className="py-2 font-medium">Error Code</th>
                        <th className="py-2 font-medium">Latency</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/80">
                      {errorLogs.map((log) => (
                        <tr key={log.id}>
                          <td className="py-2 text-neutral-600 dark:text-neutral-300">
                            {formatDateTime(log.createdAt)}
                          </td>
                          <td className="py-2 font-mono">{log.feature}</td>
                          <td className="py-2 font-mono">{log.provider || '—'}</td>
                          <td className="py-2">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                                log.status === 'rate_limited'
                                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                  : 'bg-red-500/15 text-red-700 dark:text-red-300'
                              }`}
                            >
                              {log.status}
                            </span>
                          </td>
                          <td className="py-2 font-mono text-neutral-800 dark:text-neutral-200">
                            {log.errorCode}
                          </td>
                          <td className="py-2 text-neutral-500">
                            {typeof log.latencyMs === 'number' ? `${log.latencyMs} ms` : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800/80 text-[11px] text-neutral-500 dark:text-neutral-400 space-y-1">
                <p>• DAU note: {notes.dailyActiveUsers}</p>
                <p>• Storage note: {notes.storageUsage}</p>
              </div>
            </section>
          </>
        ) : null}
      </div>
    </div>
  );
}

