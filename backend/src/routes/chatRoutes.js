import { Router } from 'express';
import multer from 'multer';
import { env } from '../config/env.js';
import { createChatController } from '../controllers/chatController.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { aiService } from '../services/ai/aiService.js';
import { conversationContextService } from '../services/context/conversationContextService.js';
import { conversationService } from '../services/conversationService.js';
import { knowledgeService } from '../services/memory/knowledgeService.js';
import { memoryService } from '../services/memory/memoryService.js';
import { documentService } from '../services/pdf/documentService.js';
import { tavilyService } from '../services/search/tavilyService.js';
import { settingsService } from '../services/settingsService.js';
import { usageLogService } from '../services/usageLogService.js';
import { MAX_IMAGES_PER_MESSAGE } from '../services/vision/imageValidator.js';
import { visionService } from '../services/vision/visionService.js';

export function createChatRouter({
  ai = aiService,
  conversations = conversationService,
  search = tavilyService,
  documents = documentService,
  memories = memoryService,
  knowledge = knowledgeService,
  settings = settingsService,
  usageLogs = usageLogService,
  vision = visionService,
  contextManager = conversationContextService,
  authMiddleware = requireAuth,
  maxImageSizeBytes = env.maxImageSizeBytes,
} = {}) {
  const router = Router();
  const controller = createChatController(
    ai,
    conversations,
    search,
    usageLogs,
    vision,
    memories,
    documents,
    settings,
    knowledge,
    contextManager
  );

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: maxImageSizeBytes,
      files: MAX_IMAGES_PER_MESSAGE,
    },
  });

  const maybeUploadImages = (req, res, next) => {
    if (req.is('multipart/form-data')) {
      return upload.array('images', MAX_IMAGES_PER_MESSAGE)(req, res, next);
    }
    return next();
  };

  router.use(authMiddleware);
  router.post('/', maybeUploadImages, controller.sendMessage);
  router.post('/stream', maybeUploadImages, controller.streamMessage);

  return router;
}

export default createChatRouter();
