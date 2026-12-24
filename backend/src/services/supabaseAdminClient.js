import { createClient } from '@supabase/supabase-js';
import { env } from '../config/env.js';
import { AiServiceError } from './ai/aiErrors.js';

/**
 * Creates a server-only Supabase admin client using SUPABASE_SERVICE_ROLE_KEY.
 * Strictly for protected administrative telemetry queries — never expose to the frontend.
 */
export function createAdminSupabaseClient({
  supabaseUrl = env.supabaseUrl,
  serviceRoleKey = env.supabaseServiceRoleKey,
} = {}) {
  if (!supabaseUrl || !serviceRoleKey) {
    throw new AiServiceError(
      'Admin database client is not configured on the backend server.',
      { statusCode: 503, code: 'ADMIN_DB_NOT_CONFIGURED' }
    );
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
