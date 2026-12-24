import { Router } from 'express';
import { createFolderController } from '../controllers/folderController.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { folderService } from '../services/folderService.js';

export function createFolderRouter({
  folders = folderService,
  authMiddleware = requireAuth,
} = {}) {
  const router = Router();
  const controller = createFolderController(folders);

  router.use(authMiddleware);
  router.get('/', controller.listFolders);
  router.post('/', controller.createFolder);
  router.patch('/:id', controller.updateFolder);
  router.delete('/:id', controller.deleteFolder);

  return router;
}

export default createFolderRouter();
