import { createClient } from '@supabase/supabase-js';
import { env } from '../config/env.js';
import { AiServiceError } from './ai/aiErrors.js';

const isSupabaseAuthConfigured = Boolean(env.supabaseUrl && env.supabaseAuthKey);

const supabaseServerClient = isSupabaseAuthConfigured
  ? createClient(env.supabaseUrl, env.supabaseAuthKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    })
  : null;

/**
 * Verifies a Supabase user access token (JWT) on the backend.
 * Throws a structured error when unconfigured or invalid.
 */
export async function verifyAccessToken(token) {
  if (!supabaseServerClient) {
    throw new AiServiceError(
      'Backend authentication is not configured. Add SUPABASE_URL and SUPABASE_ANON_KEY (or SUPABASE_SERVICE_ROLE_KEY) to backend/.env.',
      { statusCode: 503, code: 'AUTH_NOT_CONFIGURED' }
    );
  }

  const { data, error } = await supabaseServerClient.auth.getUser(token);
  if (error || !data?.user) {
    throw new AiServiceError('Invalid or expired session token. Please sign in again.', {
      statusCode: 401,
      code: 'UNAUTHORIZED',
    });
  }

  return data.user;
}
