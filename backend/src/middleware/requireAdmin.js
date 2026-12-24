import { env } from '../config/env.js';
import { AiServiceError } from '../services/ai/aiErrors.js';
import { createAdminSupabaseClient } from '../services/supabaseAdminClient.js';
import { createUserSupabaseClient } from '../services/supabaseUserClient.js';

async function defaultGetUserRole({ userId, accessToken }) {
  const db =
    env.supabaseUrl && env.supabaseServiceRoleKey
      ? createAdminSupabaseClient()
      : createUserSupabaseClient(accessToken);

  const { data, error } = await db
    .from('profiles')
    .select('id, role')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    throw new AiServiceError('Failed to verify administrator privileges.', {
      statusCode: 500,
      code: 'ADMIN_ROLE_CHECK_FAILED',
    });
  }

  return data?.role || 'user';
}

/**
 * Middleware factory enforcing server-side `profiles.role === 'admin'`.
 * Must run after `requireAuth`. Never trusts any frontend-supplied role claim.
 */
export function createRequireAdmin({ getRoleForUser = defaultGetUserRole } = {}) {
  return async function requireAdmin(req, res, next) {
    try {
      if (!req.user?.id || !req.accessToken) {
        return res.status(401).json({
          ok: false,
          code: 'UNAUTHORIZED',
          error: 'Authentication required.',
        });
      }

      const role = await getRoleForUser({
        userId: req.user.id,
        accessToken: req.accessToken,
      });

      if (role !== 'admin') {
        return res.status(403).json({
          ok: false,
          code: 'FORBIDDEN',
          error: 'Administrator privileges are required to access this resource.',
        });
      }

      req.userRole = role;
      return next();
    } catch (error) {
      return next(error);
    }
  };
}

export async function checkUserAdminStatus({
  userId,
  accessToken,
  getRoleForUser = defaultGetUserRole,
}) {
  const role = await getRoleForUser({ userId, accessToken });
  return {
    role,
    isAdmin: role === 'admin',
  };
}

export const requireAdmin = createRequireAdmin();
