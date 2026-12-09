import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGoogleProfileAuthUrl,
  consumeGoogleOAuthState,
  createGoogleOAuthState,
  getGoogleProfileCallbackUrl,
  renderGoogleOAuthCallbackHtml,
  resetGoogleOAuthStatesForTest,
} from './googleProfileOAuth';

test('createGoogleOAuthState binds SHA-256 nonce and rejects mismatched or replayed states', () => {
  resetGoogleOAuthStatesForTest();
  const created = createGoogleOAuthState({
    mode: 'link',
    userId: 'user-123',
    appOrigin: 'https://example.run.app',
    now: 1_000,
  });

  // Wrong nonce must fail AND consume/invalidate the state (single-use CSRF protection)
  const wrongNonce = consumeGoogleOAuthState(created.state, 'wrong-nonce', 2_000);
  assert.equal(wrongNonce, null);

  // Even the real nonce fails after replay/invalidation
  const afterInvalidation = consumeGoogleOAuthState(created.state, created.nonce, 2_500);
  assert.equal(afterInvalidation, null);

  // Fresh state with valid nonce succeeds once
  const fresh = createGoogleOAuthState({
    mode: 'login',
    appOrigin: 'https://example.run.app',
    now: 10_000,
  });
  const ok = consumeGoogleOAuthState(fresh.state, fresh.nonce, 12_000);
  assert.ok(ok);
  assert.equal(ok.mode, 'login');
  assert.equal(ok.appOrigin, 'https://example.run.app');

  // Replaying consumed state fails
  assert.equal(consumeGoogleOAuthState(fresh.state, fresh.nonce, 12_500), null);
});

test('consumeGoogleOAuthState rejects expired state after 10 minutes', () => {
  resetGoogleOAuthStatesForTest();
  const created = createGoogleOAuthState({
    mode: 'link',
    userId: 'user-exp',
    appOrigin: 'https://example.run.app',
    now: 50_000,
  });

  const expired = consumeGoogleOAuthState(
    created.state,
    created.nonce,
    50_000 + 10 * 60 * 1000 + 1
  );
  assert.equal(expired, null);
});

test('getGoogleProfileCallbackUrl & buildGoogleProfileAuthUrl format exact OAuth parameters', () => {
  const callback = getGoogleProfileCallbackUrl('https://portal.example.com/');
  assert.equal(callback, 'https://portal.example.com/auth/profile-google/callback');

  const url = buildGoogleProfileAuthUrl({
    clientId: 'client-abc',
    callbackUrl: callback,
    state: 'state-xyz',
    loginHint: 'seller@example.com',
  });
  const parsed = new URL(url);
  assert.equal(parsed.origin, 'https://accounts.google.com');
  assert.equal(parsed.searchParams.get('client_id'), 'client-abc');
  assert.equal(parsed.searchParams.get('redirect_uri'), callback);
  assert.equal(parsed.searchParams.get('scope'), 'openid email profile');
  assert.equal(parsed.searchParams.get('state'), 'state-xyz');
  assert.equal(parsed.searchParams.get('login_hint'), 'seller@example.com');
});

test('renderGoogleOAuthCallbackHtml escapes script injection and restricts postMessage origin', () => {
  const html = renderGoogleOAuthCallbackHtml({
    ok: true,
    mode: 'link',
    message: '<script>alert(1)</script> Conectado!',
  });

  assert.equal(html.includes('<script>alert(1)</script>'), false);
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(html.includes('window.opener.postMessage(payload, window.location.origin)'));
});
