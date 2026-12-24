import { Router } from 'express';
import { createMemoryController } from '../controllers/memoryController.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { knowledgeService } from '../services/memory/knowledgeService.js';
import { memoryService } from '../services/memory/memoryService.js';

export function createMemoryRouter({
  memories = memoryService,
  knowledge = knowledgeService,
  authMiddleware = requireAuth,
} = {}) {
  const router = Router();
  const controller = createMemoryController(memories, knowledge);

  router.use(authMiddleware);
  router.get('/', controller.listMemories);
  router.post('/', controller.createMemory);
  router.post('/sync', controller.syncMemories);
  router.get('/knowledge', controller.listKnowledge);
  router.post('/knowledge', controller.createKnowledge);
  router.post('/knowledge/search', controller.searchKnowledge);
  router.delete('/knowledge/:id', controller.deleteKnowledge);
  router.patch('/settings', controller.updateMemorySettings);
  router.patch('/:id', controller.updateMemory);
  router.delete('/:id', controller.deleteMemory);

  return router;
}

export default createMemoryRouter();
