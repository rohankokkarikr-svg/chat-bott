import { checkUserAdminStatus } from '../middleware/requireAdmin.js';
import { adminService } from '../services/adminService.js';

export function createAdminController(admin = adminService, roleCheckerOptions = {}) {
  return {
    async checkAccess(req, res, next) {
      try {
        const result = await checkUserAdminStatus({
          userId: req.user.id,
          accessToken: req.accessToken,
          ...roleCheckerOptions,
        });

        res.status(200).json({
          ok: true,
          isAdmin: result.isAdmin,
          role: result.role,
        });
      } catch (error) {
        next(error);
      }
    },

    async getOverview(_req, res, next) {
      try {
        const overview = await admin.getOverview();
        res.status(200).json({
          ok: true,
          ...overview,
        });
      } catch (error) {
        next(error);
      }
    },

    async checkProviderHealth(_req, res, next) {
      try {
        const probe = await admin.verifyProviderConnectivity();
        res.status(200).json({
          ok: true,
          probe,
        });
      } catch (error) {
        next(error);
      }
    },
  };
}
