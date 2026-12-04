import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canRegisterServiceWorkerScript,
  initSafeServiceWorkerRegistration,
  resolveServiceWorkerScriptUrl,
  shouldRegisterServiceWorker,
  unregisterStaleDevServiceWorkers,
} from './swRegistration';

test('shouldRegisterServiceWorker always enables production and gates dev behind VITE_PWA_DEV', () => {
  assert.equal(shouldRegisterServiceWorker({ isProd: true, pwaDevEnabled: false }), true);
  assert.equal(shouldRegisterServiceWorker({ isProd: false, pwaDevEnabled: false }), false);
  assert.equal(shouldRegisterServiceWorker({ isProd: false, pwaDevEnabled: true }), true);
});

test('resolveServiceWorkerScriptUrl selects /sw.js in production and /dev-sw.js?dev-sw in dev', () => {
  assert.equal(resolveServiceWorkerScriptUrl({ isProd: true, baseUrl: '/' }), '/sw.js');
  assert.equal(resolveServiceWorkerScriptUrl({ isProd: false, baseUrl: '/' }), '/dev-sw.js?dev-sw');
  assert.equal(resolveServiceWorkerScriptUrl({ isProd: true, baseUrl: '/app' }), '/app/sw.js');
});

test('canRegisterServiceWorkerScript blocks redirects and non-JS SPA fallback responses', async () => {
  const redirectRes = await canRegisterServiceWorkerScript('/sw.js', async () => ({
    type: 'opaqueredirect',
    redirected: false,
    status: 0,
    headers: { get: () => null },
  }));
  assert.equal(redirectRes.ok, false);
  assert.equal(redirectRes.reason, 'redirect');

  const htmlFallbackRes = await canRegisterServiceWorkerScript('/sw.js', async () => ({
    type: 'basic',
    redirected: false,
    status: 200,
    headers: { get: (k) => (k.toLowerCase() === 'content-type' ? 'text/html; charset=utf-8' : null) },
  }));
  assert.equal(htmlFallbackRes.ok, false);
  assert.equal(htmlFallbackRes.reason, 'content-type');

  const validJsRes = await canRegisterServiceWorkerScript('/sw.js', async () => ({
    type: 'basic',
    redirected: false,
    status: 200,
    headers: { get: (k) => (k.toLowerCase() === 'content-type' ? 'application/javascript; charset=utf-8' : null) },
  }));
  assert.equal(validJsRes.ok, true);
});

test('unregisterStaleDevServiceWorkers removes only dev-sw.js registrations', async () => {
  const removed: string[] = [];
  const count = await unregisterStaleDevServiceWorkers({
    async getRegistrations() {
      return [
        {
          active: { scriptURL: 'https://example.com/dev-sw.js?dev-sw' },
          async unregister() {
            removed.push('dev-sw');
            return true;
          },
        },
        {
          active: { scriptURL: 'https://example.com/sw.js' },
          async unregister() {
            removed.push('prod-sw');
            return true;
          },
        },
      ];
    },
  });

  assert.equal(count, 1);
  assert.deepEqual(removed, ['dev-sw']);
});

test('initSafeServiceWorkerRegistration registers only when enabled and preflight passes', async () => {
  let registerCalls = 0;

  const devSkipped = await initSafeServiceWorkerRegistration({
    isProd: false,
    pwaDevEnabled: false,
    register: () => {
      registerCalls += 1;
    },
    serviceWorkerContainer: {
      async getRegistrations() {
        return [];
      },
    },
  });
  assert.equal(devSkipped.registered, false);
  assert.equal(devSkipped.reason, 'dev-disabled');
  assert.equal(registerCalls, 0);

  const prodBlockedByRedirect = await initSafeServiceWorkerRegistration({
    isProd: true,
    pwaDevEnabled: false,
    register: () => {
      registerCalls += 1;
    },
    fetchImpl: async () => ({
      type: 'opaqueredirect',
      status: 302,
      headers: { get: () => null },
    }),
  });
  assert.equal(prodBlockedByRedirect.registered, false);
  assert.equal(prodBlockedByRedirect.reason, 'redirect');
  assert.equal(registerCalls, 0);

  const prodRegistered = await initSafeServiceWorkerRegistration({
    isProd: true,
    pwaDevEnabled: false,
    register: () => {
      registerCalls += 1;
    },
    fetchImpl: async () => ({
      type: 'basic',
      redirected: false,
      status: 200,
      headers: { get: () => 'text/javascript; charset=utf-8' },
    }),
  });
  assert.equal(prodRegistered.registered, true);
  assert.equal(registerCalls, 1);
});
