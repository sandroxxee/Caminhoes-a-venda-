import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import {
  buildNoopViteClientStub,
  DEFAULT_DEV_WATCH_IGNORED,
  isHostedAiStudioRuntime,
  resolveViteDevServerSettings,
} from './viteDevServerConfig';

test('disables HMR, WebSocket, and file watching completely when DISABLE_HMR=true (AI Studio safety)', () => {
  const fakeServer = http.createServer();
  const settings = resolveViteDevServerSettings(
    {
      DISABLE_HMR: 'true',
      VITE_ENABLE_HMR: 'true',
      VITE_HMR_PROTOCOL: 'wss',
      VITE_HMR_CLIENT_PORT: '443',
    },
    { httpServer: fakeServer }
  );

  assert.equal(settings.hmrDisabled, true);
  assert.equal(settings.hmr, false);
  assert.equal(settings.ws, false);
  assert.equal(settings.watch, null);
});

test('auto-disables HMR in hosted AI Studio / Cloud Run runtimes unless explicitly opted in', () => {
  assert.equal(isHostedAiStudioRuntime({ K_SERVICE: 'aistudio-svc' }), true);
  assert.equal(
    isHostedAiStudioRuntime({ APP_URL: 'https://ais-dev-demo-123.us-east5.run.app' }),
    true
  );
  assert.equal(isHostedAiStudioRuntime({}), false);

  const hostedDefault = resolveViteDevServerSettings({ K_SERVICE: 'aistudio-svc' });
  assert.equal(hostedDefault.hmrDisabled, true);
  assert.equal(hostedDefault.hmr, false);
  assert.equal(hostedDefault.ws, false);
  assert.equal(hostedDefault.watch, null);

  const hostedOptIn = resolveViteDevServerSettings({
    K_SERVICE: 'aistudio-svc',
    VITE_ENABLE_HMR: 'true',
  });
  assert.equal(hostedOptIn.hmrDisabled, false);
});

test('enables safe HMR with overlay disabled and attached HTTP server when DISABLE_HMR is unset locally', () => {
  const fakeServer = http.createServer();
  const settings = resolveViteDevServerSettings({}, { httpServer: fakeServer });

  assert.equal(settings.hmrDisabled, false);
  assert.deepEqual(settings.hmr, { overlay: false });
  assert.equal(typeof settings.ws, 'object');
  assert.ok(settings.ws && settings.ws.server === fakeServer);
  assert.equal(settings.ws && settings.ws.timeout, 30_000);
  assert.ok(settings.watch && Array.isArray(settings.watch.ignored));
  assert.ok((settings.watch.ignored as string[]).includes('**/*.pdf'));
  assert.ok((settings.watch.ignored as string[]).includes('**/src/assets/images/**/*.webp'));
  assert.ok((settings.watch.ignored as string[]).includes('**/server.ts'));
});

test('applies valid WS overrides and ignores invalid protocol or port values', () => {
  const valid = resolveViteDevServerSettings({
    VITE_HMR_PROTOCOL: 'WSS',
    VITE_HMR_CLIENT_PORT: '443',
    VITE_HMR_HOST: 'example.run.app',
    VITE_HMR_TIMEOUT_MS: '45000',
    VITE_HMR_OVERLAY: 'true',
  });

  assert.deepEqual(valid.hmr, { overlay: true });
  assert.deepEqual(valid.ws, {
    timeout: 45_000,
    clientPort: 443,
    protocol: 'wss',
    host: 'example.run.app',
  });

  const invalid = resolveViteDevServerSettings({
    VITE_HMR_PROTOCOL: 'http',
    VITE_HMR_CLIENT_PORT: '-10',
    VITE_HMR_TIMEOUT_MS: 'abc',
  });

  assert.deepEqual(invalid.ws, { timeout: 30_000 });
});

test('DEFAULT_DEV_WATCH_IGNORED excludes heavy generated/non-client paths', () => {
  for (const required of [
    '**/dist/**',
    '**/node_modules/**',
    '**/src/assets/images/**/*.webp',
    '**/.aistudio/**',
    '**/*.md',
    '**/*.pdf',
  ]) {
    assert.ok(
      DEFAULT_DEV_WATCH_IGNORED.includes(required),
      `Expected ${required} in DEFAULT_DEV_WATCH_IGNORED`
    );
  }
});

test('buildNoopViteClientStub provides Vite ESM exports without opening any WebSocket', () => {
  const stub = buildNoopViteClientStub();
  assert.equal(stub.includes('WebSocket'), false);
  for (const symbol of [
    'export function updateStyle',
    'export function removeStyle',
    'export function createHotContext',
    'export function injectQuery',
    'export class ErrorOverlay',
  ]) {
    assert.ok(stub.includes(symbol), `Expected ${symbol} in noop Vite client stub`);
  }
});
