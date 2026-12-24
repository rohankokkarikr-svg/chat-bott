import { Router } from 'express';
import { createSettingsController } from '../controllers/settingsController.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { settingsService } from '../services/settingsService.js';

export function createSettingsRouter({
  settings = settingsService,
  authMiddleware = requireAuth,
} = {}) {
  const router = Router();
  const controller = createSettingsController(settings);

  router.use(authMiddleware);
  router.get('/', controller.getSettings);
  router.patch('/', controller.updateSettings);

  return router;
}

export default createSettingsRouter();
