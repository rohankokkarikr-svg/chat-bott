function readSearchAndHash(searchOverride, hashOverride) {
  const search =
    searchOverride !== undefined
      ? searchOverride
      : typeof window !== 'undefined'
        ? window.location.search
        : '';
  const hash =
    hashOverride !== undefined
      ? hashOverride
      : typeof window !== 'undefined'
        ? window.location.hash
        : '';

  const searchParams = new URLSearchParams(search.startsWith('?') ? search : `?${search}`);
  const hashBody = hash.startsWith('#') ? hash.slice(1) : hash;
  const hashParams = new URLSearchParams(hashBody);
  return { searchParams, hashParams };
}

/**
 * Extracts Supabase auth redirect error messages from URL query or hash fragments.
 */
export function extractAuthUrlError(searchOverride, hashOverride) {
  if (typeof window === 'undefined' && searchOverride === undefined && hashOverride === undefined) {
    return '';
  }

  const { searchParams, hashParams } = readSearchAndHash(searchOverride, hashOverride);

  return (
    searchParams.get('error_description') ||
    hashParams.get('error_description') ||
    searchParams.get('error') ||
    hashParams.get('error') ||
    ''
  );
}

/**
 * Detects whether the current URL carries Supabase password recovery credentials or flags.
 */
export function isRecoveryRedirectUrl(searchOverride, hashOverride) {
  if (typeof window === 'undefined' && searchOverride === undefined && hashOverride === undefined) {
    return false;
  }

  const { searchParams, hashParams } = readSearchAndHash(searchOverride, hashOverride);
  const type = searchParams.get('type') || hashParams.get('type');
  return type === 'recovery';
}

/**
 * Extracts all Supabase recovery token formats (hash implicit, PKCE code, or OTP token_hash).
 */
export function extractRecoveryCredentials(searchOverride, hashOverride) {
  if (typeof window === 'undefined' && searchOverride === undefined && hashOverride === undefined) {
    return {
      type: '',
      tokenHash: '',
      code: '',
      accessToken: '',
      refreshToken: '',
      errorDescription: '',
    };
  }

  const { searchParams, hashParams } = readSearchAndHash(searchOverride, hashOverride);

  return {
    type: searchParams.get('type') || hashParams.get('type') || '',
    tokenHash: searchParams.get('token_hash') || hashParams.get('token_hash') || '',
    code: searchParams.get('code') || hashParams.get('code') || '',
    accessToken: hashParams.get('access_token') || searchParams.get('access_token') || '',
    refreshToken: hashParams.get('refresh_token') || searchParams.get('refresh_token') || '',
    errorDescription: extractAuthUrlError(searchOverride, hashOverride),
  };
}
