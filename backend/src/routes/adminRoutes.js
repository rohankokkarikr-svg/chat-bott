import { Router } from 'express';
import { createAdminController } from '../controllers/adminController.js';
import { createRequireAdmin, requireAdmin } from '../middleware/requireAdmin.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { adminService } from '../services/adminService.js';

export function createAdminRouter({
  admin = adminService,
  authMiddleware = requireAuth,
  adminMiddleware,
  getRoleForUser,
} = {}) {
  const router = Router();
  const effectiveAdminMiddleware =
    adminMiddleware ||
    (getRoleForUser ? createRequireAdmin({ getRoleForUser }) : requireAdmin);
  const controller = createAdminController(
    admin,
    getRoleForUser ? { getRoleForUser } : {}
  );

  router.use(authMiddleware);

  // Server-authoritative check allowing frontend navigation to reflect backend `profiles.role`
  router.get('/access', controller.checkAccess);

  // Protected admin-only endpoints (403 FORBIDDEN for standard users)
  router.get('/overview', effectiveAdminMiddleware, controller.getOverview);
  router.post('/provider-check', effectiveAdminMiddleware, controller.checkProviderHealth);

  return router;
}

export default createAdminRouter();
