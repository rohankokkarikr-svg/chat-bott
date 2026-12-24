import { createClient } from '@supabase/supabase-js';
import { env } from '../config/env.js';
import { AiServiceError } from './ai/aiErrors.js';

/**
 * Creates a per-request Supabase client authenticated with the user's own JWT.
 * Passing the anon/publishable key + Authorization Bearer token ensures
 * PostgreSQL Row Level Security (auth.uid()) strictly isolates user records.
 */
export function createUserSupabaseClient(accessToken) {
  const clientKey = env.supabaseAnonKey || env.supabaseAuthKey;
  if (!env.supabaseUrl || !clientKey) {
    throw new AiServiceError(
      'Backend database client is not configured. Set SUPABASE_URL and SUPABASE_ANON_KEY in backend/.env.',
      { statusCode: 503, code: 'DB_NOT_CONFIGURED' }
    );
  }

  if (!accessToken) {
    throw new AiServiceError('User access token is required for database operations.', {
      statusCode: 401,
      code: 'UNAUTHORIZED',
    });
  }

  return createClient(env.supabaseUrl, clientKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  });
}
