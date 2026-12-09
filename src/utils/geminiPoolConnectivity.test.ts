import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  GEMINI_POOL_ENDPOINTS,
  classifyGeminiProbeFailure,
  extractDeclaredGeminiEndpointsFromServerSource,
  validateGeminiPoolConnectivity,
} from './geminiPoolConnectivity';
import { loadGeminiAccountsFromEnv, VideoAccountPool } from './videoAccountPool';

test('GEMINI_POOL_ENDPOINTS covers every /api/gemini/* endpoint configured in server.ts and vice versa', () => {
  const serverSource = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
  const declaredRoutes = extractDeclaredGeminiEndpointsFromServerSource(serverSource);

  assert.ok(declaredRoutes.length >= 18, 'Expected server.ts to declare at least 18 Gemini endpoints');

  for (const route of declaredRoutes) {
    const registered = GEMINI_POOL_ENDPOINTS.find(
      (ep) => ep.method === route.method && ep.path === route.path
    );
    assert.ok(
      registered,
      `Missing endpoint in GEMINI_POOL_ENDPOINTS: ${route.method} ${route.path}`
    );
  }

  for (const ep of GEMINI_POOL_ENDPOINTS) {
    const declared = declaredRoutes.find(
      (route) => route.method === ep.method && route.path === ep.path
    );
    assert.ok(
      declared,
      `Missing endpoint in server.ts for GEMINI_POOL_ENDPOINTS entry: ${ep.method} ${ep.path}`
    );
  }
});

test('validates connectivity across all configured Gemini endpoints when all pool keys are healthy', async () => {
  const accounts = loadGeminiAccountsFromEnv({
    GEMINI_API_KEY: 'AIzaSyTestHealthyPrimaryKey0001',
    GEMINI_API_KEY_2: 'AIzaSyTestHealthyBackupKey0002',
    GEMINI_API_KEYS: 'AIzaSyTestHealthyBackupKey0003, AIzaSyTestHealthyBackupKey0004',
  });
  const pool = new VideoAccountPool(accounts, 'round-robin');

  const probedPairs: string[] = [];
  const probedMetadataIds: string[] = [];

  const report = await validateGeminiPoolConnectivity({
    accounts: pool.getAccountsForProbe(),
    pool,
    scope: 'all',
    probeModelWithKey: async ({ account, model }) => {
      probedPairs.push(`${account.id}:${model}`);
      return { ok: true, statusCode: 200, message: 'OK', latencyMs: 42 };
    },
    probeMetadataEndpoint: async (ep) => {
      probedMetadataIds.push(ep.id);
      return { ok: true, statusCode: 200, message: 'OK', latencyMs: 3 };
    },
  });

  assert.equal(report.totalKeys, 4);
  assert.equal(report.availableKeysCount, 4);
  assert.equal(report.healthyKeys.length, 4);
  assert.equal(report.expiredKeys.length, 0);
  assert.equal(report.limitedKeys.length, 0);
  assert.equal(report.canStartRender, true);
  assert.equal(report.blockingReason, null);
  assert.equal(report.endpointResults.length, GEMINI_POOL_ENDPOINTS.length);
  assert.equal(report.summaryByEndpoint.online, GEMINI_POOL_ENDPOINTS.length);
  assert.equal(report.summaryByEndpoint.indisponivel, 0);

  // Primary key checks all 3 unique models; backup keys check multi-key-pool models (2)
  assert.equal(probedPairs.includes('conta-1:gemini-4-hydrogen'), true);
  assert.equal(probedPairs.includes('conta-1:gemini-omni-1.2-flash'), true);
  assert.equal(probedPairs.includes('conta-1:gemini-3.1-flash-lite-image'), true);
  assert.equal(probedPairs.includes('conta-2:gemini-omni-1.2-flash'), true);
  assert.equal(probedMetadataIds.length >= 6, true);

  // Strict secret protection check
  const serialized = JSON.stringify(report);
  assert.equal(serialized.includes('AIzaSyTestHealthy'), false);
});

test('detects and blocks pre-render when all keys in the pool are expired', async () => {
  const accounts = loadGeminiAccountsFromEnv({
    GEMINI_API_KEY: 'AIzaSyExpiredKeyPrimary0001',
    GEMINI_API_KEY_2: 'AIzaSyExpiredKeyBackup0002',
  });
  const pool = new VideoAccountPool(accounts, 'failover');

  const report = await validateGeminiPoolConnectivity({
    accounts: pool.getAccountsForProbe(),
    pool,
    scope: 'render',
    targetModel: 'gemini-4-hydrogen',
    probeModelWithKey: async () => ({
      ok: false,
      statusCode: 400,
      message: 'API key expired. Please renew the API key.',
      latencyMs: 65,
    }),
  });

  assert.equal(report.canStartRender, false);
  assert.equal(report.expiredKeys.length, 2);
  assert.equal(report.healthyKeys.length, 0);
  assert.ok(report.blockingReason?.toLowerCase().includes('expiradas'));
  assert.ok(report.reportText.includes('Chaves expiradas (2)'));

  const direct4kEndpoint = report.endpointResults.find((e) => e.id === 'direct-video-4k');
  assert.ok(direct4kEndpoint);
  assert.equal(direct4kEndpoint.status, 'indisponivel');
  assert.deepEqual(direct4kEndpoint.expiredAccountIds, ['conta-1', 'conta-2']);

  // Pool state must also reflect authentication failure on both accounts
  const snapshot = pool.getPublicSnapshot();
  assert.equal(snapshot.availableAccounts, 0);
  assert.equal(snapshot.accounts[0].status, 'erro_autenticacao');
  assert.equal(snapshot.accounts[1].status, 'erro_autenticacao');
});

test('detects rate-limited (429) and cooldown keys before render and blocks when none remain', async () => {
  let fakeNow = 10_000_000;
  const accounts = loadGeminiAccountsFromEnv({
    GEMINI_API_KEY: 'AIzaSyRateLimitedKey0001',
    GEMINI_API_KEY_2: 'AIzaSyCooldownKey0002',
  });
  const pool = new VideoAccountPool(accounts, 'round-robin', () => fakeNow);

  // Put conta-2 in active cooldown prior to check
  pool.recordFailure('conta-2', 429, 'RESOURCE_EXHAUSTED');

  const report = await validateGeminiPoolConnectivity({
    accounts: pool.getAccountsForProbe(),
    pool,
    scope: 'render',
    targetModel: 'gemini-omni-1.2-flash',
    nowFn: () => fakeNow,
    probeModelWithKey: async ({ account }) => {
      if (account.id === 'conta-1') {
        return {
          ok: false,
          statusCode: 429,
          message: 'Quota exceeded for quota metric and limit (RESOURCE_EXHAUSTED)',
          latencyMs: 51,
        };
      }
      return { ok: true, statusCode: 200, latencyMs: 10 };
    },
  });

  assert.equal(report.canStartRender, false);
  assert.equal(report.limitedKeys.length, 2);
  assert.equal(report.limitedKeys[0].accountId, 'conta-1');
  assert.equal(report.limitedKeys[1].accountId, 'conta-2');
  assert.ok(report.limitedKeys[1].cooldownRemainingSec > 0);
  assert.ok(report.blockingReason?.includes('429'));
  assert.ok(report.reportText.includes('Chaves limitadas por cota/429 (2)'));

  const animateEp = report.endpointResults.find((e) => e.id === 'animate-video');
  assert.ok(animateEp);
  assert.equal(animateEp.status, 'indisponivel');
  assert.deepEqual(animateEp.limitedAccountIds, ['conta-1', 'conta-2']);
});

test('reports expired and limited keys in a mixed pool while allowing render via healthy backup key', async () => {
  const accounts = loadGeminiAccountsFromEnv({
    GEMINI_API_KEY: 'AIzaSyMixedExpiredKey0001',
    GEMINI_API_KEY_2: 'AIzaSyMixedLimitedKey0002',
    GEMINI_API_KEY_3: 'AIzaSyMixedHealthyKey0003',
  });
  const pool = new VideoAccountPool(accounts, 'failover');

  const report = await validateGeminiPoolConnectivity({
    accounts: pool.getAccountsForProbe(),
    pool,
    scope: 'render',
    targetModel: 'gemini-omni-1.2-flash',
    probeModelWithKey: async ({ account }) => {
      if (account.id === 'conta-1') {
        return {
          ok: false,
          statusCode: 400,
          message: 'API key expired. Please renew the API key.',
          latencyMs: 40,
        };
      }
      if (account.id === 'conta-2') {
        return {
          ok: false,
          statusCode: 429,
          message: 'RESOURCE_EXHAUSTED: rate limit reached',
          latencyMs: 45,
        };
      }
      return {
        ok: true,
        statusCode: 200,
        message: 'Healthy',
        latencyMs: 38,
      };
    },
  });

  assert.equal(report.canStartRender, true);
  assert.equal(report.availableKeysCount, 1);
  assert.equal(report.recommendedAccountId, 'conta-3');
  assert.equal(report.expiredKeys.length, 1);
  assert.equal(report.expiredKeys[0].accountId, 'conta-1');
  assert.equal(report.limitedKeys.length, 1);
  assert.equal(report.limitedKeys[0].accountId, 'conta-2');
  assert.equal(report.warnings.length, 2);

  const animateEp = report.endpointResults.find((e) => e.id === 'animate-video');
  assert.ok(animateEp);
  assert.equal(animateEp.status, 'degradado');
  assert.equal(animateEp.healthyKeysCount, 1);
  assert.deepEqual(animateEp.expiredAccountIds, ['conta-1']);
  assert.deepEqual(animateEp.limitedAccountIds, ['conta-2']);
});

test('handles 404 model unavailability and 503 network outages accurately without leaking keys', async () => {
  const accounts = loadGeminiAccountsFromEnv({
    GEMINI_API_KEY: 'AIzaSyModelCheckSecret9999',
  });
  const pool = new VideoAccountPool(accounts, 'round-robin');

  const report = await validateGeminiPoolConnectivity({
    accounts: pool.getAccountsForProbe(),
    pool,
    scope: 'all',
    probeModelWithKey: async ({ model }) => {
      if (model === 'gemini-omni-1.2-flash') {
        return {
          ok: false,
          statusCode: 404,
          message: 'models/gemini-omni-1.2-flash is not found for API key',
          latencyMs: 33,
        };
      }
      if (model === 'gemini-3.1-flash-lite-image') {
        return {
          ok: false,
          statusCode: 503,
          message: 'Service temporarily unavailable',
          latencyMs: 120,
        };
      }
      return { ok: true, statusCode: 200, latencyMs: 28 };
    },
  });

  const omniEp = report.endpointResults.find((e) => e.id === 'animate-video');
  const imgEp = report.endpointResults.find((e) => e.id === 'generate-image');
  const dirEp = report.endpointResults.find((e) => e.id === 'direct-video-4k');

  assert.equal(omniEp?.status, 'indisponivel');
  assert.equal(omniEp?.httpStatus, 404);
  assert.equal(imgEp?.status, 'indisponivel');
  assert.equal(imgEp?.httpStatus, 503);
  assert.equal(dirEp?.status, 'online');

  const serialized = JSON.stringify(report);
  assert.equal(serialized.includes('AIzaSyModelCheckSecret9999'), false);
});

test('reports missing keys cleanly when environment has no Gemini keys configured', async () => {
  const report = await validateGeminiPoolConnectivity({
    env: {},
    scope: 'all',
    probeModelWithKey: async () => ({ ok: true, statusCode: 200 }),
  });

  assert.equal(report.totalKeys, 0);
  assert.equal(report.availableKeysCount, 0);
  assert.equal(report.canStartRender, false);
  assert.ok(report.blockingReason?.includes('Nenhuma chave'));
  assert.ok(report.summaryByEndpoint.naoConfigurado > 0);
});

test('classifyGeminiProbeFailure distinguishes expired, invalid, permission, 429, 404, and 503 errors', () => {
  assert.equal(
    classifyGeminiProbeFailure(400, 'API key expired. Please renew the API key.').state,
    'expirada'
  );
  assert.equal(
    classifyGeminiProbeFailure(400, 'API_KEY_INVALID: API key not valid.').state,
    'invalida'
  );
  assert.equal(
    classifyGeminiProbeFailure(403, 'PERMISSION_DENIED: billing inactive').state,
    'sem_permissao'
  );
  assert.equal(classifyGeminiProbeFailure(429, 'RESOURCE_EXHAUSTED').state, 'limitada_429');
  assert.equal(classifyGeminiProbeFailure(404, 'not_found').state, 'modelo_indisponivel');
  assert.equal(classifyGeminiProbeFailure(503, 'ECONNREFUSED').state, 'indisponivel');
});
