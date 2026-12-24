import { Router } from 'express';
import { createToolController } from '../controllers/toolController.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { toolService } from '../services/tools/toolService.js';

export function createToolRouter({
  tools = toolService,
  authMiddleware = requireAuth,
} = {}) {
  const router = Router();
  const controller = createToolController(tools);

  router.use(authMiddleware);
  router.get('/', controller.listTools);
  router.post('/run', controller.runTool);

  return router;
}

export default createToolRouter();
