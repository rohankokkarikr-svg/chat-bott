import { Router } from 'express';
import { createConversationController } from '../controllers/conversationController.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { aiService } from '../services/ai/aiService.js';
import { conversationService } from '../services/conversationService.js';

export function createConversationRouter({
  conversations = conversationService,
  ai = aiService,
  authMiddleware = requireAuth,
} = {}) {
  const router = Router();
  const controller = createConversationController(conversations, ai);

  router.use(authMiddleware);
  router.get('/', controller.listConversations);
  router.post('/', controller.createConversation);
  router.get('/:id', controller.getConversation);
  router.patch('/:id', controller.updateConversation);
  router.delete('/:id', controller.deleteConversation);
  router.post('/:id/regenerate', controller.regenerateResponse);
  router.post('/:id/feedback', controller.submitFeedback);

  return router;
}

export default createConversationRouter();
