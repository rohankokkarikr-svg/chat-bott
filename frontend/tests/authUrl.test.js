import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractAuthUrlError,
  extractRecoveryCredentials,
  isRecoveryRedirectUrl,
} from '../src/utils/authUrl.js';

test('authUrl parses implicit recovery hash, PKCE code, OTP token_hash, and errors cleanly', () => {
  const hashRedirect = '#access_token=tok123&refresh_token=ref456&type=recovery';
  assert.equal(isRecoveryRedirectUrl('', hashRedirect), true);
  assert.deepEqual(extractRecoveryCredentials('', hashRedirect), {
    type: 'recovery',
    tokenHash: '',
    code: '',
    accessToken: 'tok123',
    refreshToken: 'ref456',
    errorDescription: '',
  });

  const otpQuery = '?token_hash=hash789&type=recovery';
  assert.equal(isRecoveryRedirectUrl(otpQuery, ''), true);
  assert.equal(extractRecoveryCredentials(otpQuery, '').tokenHash, 'hash789');

  const pkceQuery = '?code=pkce_code_abc';
  assert.equal(isRecoveryRedirectUrl(pkceQuery, ''), false);
  assert.equal(extractRecoveryCredentials(pkceQuery, '').code, 'pkce_code_abc');

  const errHash = '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired';
  assert.equal(
    extractAuthUrlError('', errHash),
    'Email link is invalid or has expired'
  );
});
