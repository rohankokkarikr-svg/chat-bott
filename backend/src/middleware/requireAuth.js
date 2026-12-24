import { verifyAccessToken } from '../services/supabaseAuth.js';

/**
 * Middleware factory verifying Bearer JWT tokens via Supabase Auth.
 * Accepts an optional tokenVerifier for automated testing.
 */
export function createRequireAuth(tokenVerifier = verifyAccessToken) {
  return async function requireAuth(req, res, next) {
    try {
      const authHeader = req.headers?.authorization || '';
      if (!authHeader.startsWith('Bearer ')) {
        return res.status(401).json({
          ok: false,
          code: 'UNAUTHORIZED',
          error: 'Authentication required. Missing Bearer access token.',
        });
      }

      const token = authHeader.slice('Bearer '.length).trim();
      if (!token) {
        return res.status(401).json({
          ok: false,
          code: 'UNAUTHORIZED',
          error: 'Authentication required. Empty access token.',
        });
      }

      const user = await tokenVerifier(token);
      req.user = user;
      req.accessToken = token;
      return next();
    } catch (error) {
      return next(error);
    }
  };
}

export const requireAuth = createRequireAuth();
