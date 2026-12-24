import { Router } from 'express';
import { createSearchController } from '../controllers/searchController.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { tavilyService } from '../services/search/tavilyService.js';
import { usageLogService } from '../services/usageLogService.js';

export function createSearchRouter({
  search = tavilyService,
  usageLogs = usageLogService,
  authMiddleware = requireAuth,
} = {}) {
  const router = Router();
  const controller = createSearchController(search, usageLogs);

  router.get('/status', controller.getSearchStatus);
  router.post('/', authMiddleware, controller.executeSearch);

  return router;
}

export default createSearchRouter();
