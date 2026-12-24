import { Router } from 'express';
import multer from 'multer';
import { env } from '../config/env.js';
import { createDocumentController } from '../controllers/documentController.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { aiService } from '../services/ai/aiService.js';
import { documentService } from '../services/pdf/documentService.js';
import { usageLogService } from '../services/usageLogService.js';

export function createDocumentRouter({
  documents = documentService,
  ai = aiService,
  usageLogs = usageLogService,
  authMiddleware = requireAuth,
  maxPdfSizeBytes = env.maxPdfSizeBytes,
} = {}) {
  const router = Router();
  const controller = createDocumentController(documents, ai, usageLogs);

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: maxPdfSizeBytes,
      files: 1,
    },
  });

  router.use(authMiddleware);
  router.get('/', controller.listDocuments);
  router.post('/upload', upload.single('file'), controller.uploadDocument);
  router.get('/:id', controller.getDocument);
  router.delete('/:id', controller.deleteDocument);
  router.post('/:id/summarize', controller.summarizeDocument);
  router.post('/:id/ask', controller.askDocumentStream);

  return router;
}

export default createDocumentRouter();
