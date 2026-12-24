import express from 'express';
import cors from 'cors';
import { env } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import { createRateLimiter } from './middleware/rateLimiter.js';
import aiRoutes from './routes/aiRoutes.js';
import { createChatRouter } from './routes/chatRoutes.js';
import { createConversationRouter } from './routes/conversationRoutes.js';
import { createAdminRouter } from './routes/adminRoutes.js';
import { createDocumentRouter } from './routes/documentRoutes.js';
import { createFolderRouter } from './routes/folderRoutes.js';
import { createMemoryRouter } from './routes/memoryRoutes.js';
import { createSearchRouter } from './routes/searchRoutes.js';
import { createSettingsRouter } from './routes/settingsRoutes.js';
import { createToolRouter } from './routes/toolRoutes.js';
import { createAdminService } from './services/adminService.js';
import { createConversationContextService } from './services/context/conversationContextService.js';
import { createToolService } from './services/tools/toolService.js';

export function createApp({
  ai,
  authMiddleware,
  adminMiddleware,
  getRoleForUser,
  admin,
  conversations,
  contextManager,
  search,
  documents,
  memories,
  knowledge,
  settings,
  folders,
  tools,
  usageLogs,
  vision,
  rateLimitConfig,
  allowedOrigins = env.frontendOrigins,
} = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Baseline security headers for API responses
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), geolocation=(), microphone=(self)');
    next();
  });

  const normalizedOrigins = new Set(
    (Array.isArray(allowedOrigins) ? allowedOrigins : [env.frontendUrl]).map((o) =>
      String(o || '').trim().replace(/\/+$/, '')
    )
  );

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        const cleanOrigin = origin.trim().replace(/\/+$/, '');
        if (normalizedOrigins.has(cleanOrigin)) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));

  const generalApiLimiter = createRateLimiter({
    keyPrefix: 'api-general',
    windowMs: rateLimitConfig?.windowMs ?? 60_000,
    maxRequests: rateLimitConfig?.generalMaxRequests ?? 180,
    skip: (req) => req.path === '/health',
  });

  const aiOperationLimiter = createRateLimiter({
    keyPrefix: 'api-ai',
    windowMs: rateLimitConfig?.windowMs ?? 60_000,
    maxRequests: rateLimitConfig?.aiMaxRequests ?? 40,
    message: 'AI request rate limit exceeded. Please wait briefly before sending another request.',
  });

  app.use('/api', generalApiLimiter);

  app.get('/api/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'nexa-ai-backend',
      environment: env.nodeEnv,
      timestamp: new Date().toISOString(),
    });
  });

  const resolvedTools = tools || createToolService({ ai, settings, memories, usageLogs });
  const resolvedAdmin = admin || createAdminService({ ai });
  const resolvedContextManager =
    contextManager || createConversationContextService({ ai });

  app.use('/api/ai', aiRoutes);
  app.use(
    '/api/chat',
    aiOperationLimiter,
    createChatRouter({
      ai,
      conversations,
      search,
      documents,
      memories,
      knowledge,
      settings,
      usageLogs,
      vision,
      contextManager: resolvedContextManager,
      authMiddleware,
    })
  );
  app.use(
    '/api/conversations',
    createConversationRouter({ conversations, ai, authMiddleware })
  );
  app.use(
    '/api/search',
    aiOperationLimiter,
    createSearchRouter({ search, usageLogs, authMiddleware })
  );
  app.use(
    '/api/documents',
    aiOperationLimiter,
    createDocumentRouter({ documents, ai, usageLogs, authMiddleware })
  );
  app.use('/api/memories', createMemoryRouter({ memories, knowledge, authMiddleware }));
  app.use('/api/settings', createSettingsRouter({ settings, authMiddleware }));
  app.use('/api/folders', createFolderRouter({ folders, authMiddleware }));
  app.use(
    '/api/tools',
    aiOperationLimiter,
    createToolRouter({ tools: resolvedTools, authMiddleware })
  );
  app.use(
    '/api/admin',
    createAdminRouter({
      admin: resolvedAdmin,
      authMiddleware,
      adminMiddleware,
      getRoleForUser,
    })
  );

  app.use((_req, res) => {
    res.status(404).json({ ok: false, error: 'Route not found' });
  });

  app.use(errorHandler);

  return app;
}
