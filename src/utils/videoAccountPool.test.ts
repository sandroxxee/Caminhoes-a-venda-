import test from 'node:test';
import assert from 'node:assert/strict';
import {
  loadGeminiAccountsFromEnv,
  classifyAccountFailure,
  VideoAccountPool,
} from './videoAccountPool';

test('loadGeminiAccountsFromEnv loads primary, numbered, and comma-separated keys while deduplicating', () => {
  const accounts = loadGeminiAccountsFromEnv({
    GEMINI_API_KEY: 'secret-key-alpha',
    GEMINI_API_KEY_2: 'secret-key-beta',
    GEMINI_API_KEY_3: 'secret-key-alpha', // duplicate should be ignored
    GEMINI_API_KEYS: 'secret-key-gamma, secret-key-delta',
    GEMINI_ACCOUNT_LABELS: 'Conta Matriz, Conta Revenda PR, Conta Marketing',
  });

  assert.equal(accounts.length, 4);
  assert.equal(accounts[0].label, 'Conta Matriz');
  assert.equal(accounts[1].label, 'Conta Revenda PR');
  assert.equal(accounts[2].label, 'Conta Marketing');
  assert.equal(accounts[3].label, 'Conta Reserva #4');
});

test('getPublicSnapshot never leaks raw API keys', () => {
  const accounts = loadGeminiAccountsFromEnv({
    GEMINI_API_KEY: 'super-secret-value-111',
    GEMINI_API_KEY_2: 'super-secret-value-222',
  });
  const pool = new VideoAccountPool(accounts, 'round-robin');
  const serialized = JSON.stringify(pool.getPublicSnapshot());

  assert.equal(serialized.includes('super-secret-value-111'), false);
  assert.equal(serialized.includes('super-secret-value-222'), false);
  assert.equal(pool.getPublicSnapshot().totalAccounts, 2);
  assert.equal(pool.getPublicSnapshot().availableAccounts, 2);
});

test('round-robin rotates evenly across healthy accounts', () => {
  const accounts = loadGeminiAccountsFromEnv({
    GEMINI_API_KEY: 'k1',
    GEMINI_API_KEY_2: 'k2',
    GEMINI_API_KEY_3: 'k3',
  });
  const pool = new VideoAccountPool(accounts, 'round-robin');

  const first = pool.getCandidateOrder().map((a) => a.id);
  const second = pool.getCandidateOrder().map((a) => a.id);
  const third = pool.getCandidateOrder().map((a) => a.id);
  const fourth = pool.getCandidateOrder().map((a) => a.id);

  assert.deepEqual(first, ['conta-1', 'conta-2', 'conta-3']);
  assert.deepEqual(second, ['conta-2', 'conta-3', 'conta-1']);
  assert.deepEqual(third, ['conta-3', 'conta-1', 'conta-2']);
  assert.deepEqual(fourth, ['conta-1', 'conta-2', 'conta-3']);
});

test('failover skips quota-exhausted account and recovers after cooldown expires', () => {
  let fakeNow = 1_000_000;
  const accounts = loadGeminiAccountsFromEnv({
    GEMINI_API_KEY: 'k1',
    GEMINI_API_KEY_2: 'k2',
  });
  const pool = new VideoAccountPool(accounts, 'failover', () => fakeNow);

  // Account 1 hits 429 quota limit
  const failInfo = pool.recordFailure('conta-1', 429, 'RESOURCE_EXHAUSTED');
  assert.equal(failInfo.retryNextAccount, true);
  assert.equal(failInfo.status, 'em_cooldown');

  // Next request automatically skips conta-1 and uses conta-2
  const candidates = pool.getCandidateOrder();
  assert.deepEqual(
    candidates.map((a) => a.id),
    ['conta-2']
  );
  assert.equal(pool.getPublicSnapshot().availableAccounts, 1);

  // Advance clock past 10-minute quota cooldown
  fakeNow += 11 * 60 * 1000;
  assert.equal(pool.getPublicSnapshot().availableAccounts, 2);
  assert.deepEqual(
    pool.getCandidateOrder().map((a) => a.id),
    ['conta-1', 'conta-2']
  );
});

test('preferredAccountId is tried first while preserving failover candidates', () => {
  const accounts = loadGeminiAccountsFromEnv({
    GEMINI_API_KEY: 'k1',
    GEMINI_API_KEY_2: 'k2',
    GEMINI_API_KEY_3: 'k3',
  });
  const pool = new VideoAccountPool(accounts, 'failover');

  const ordered = pool.getCandidateOrder({ preferredAccountId: 'conta-3' });
  assert.deepEqual(
    ordered.map((a) => a.id),
    ['conta-3', 'conta-1', 'conta-2']
  );
});

test('classifyAccountFailure identifies retryable quota, auth, expired key, and server errors', () => {
  assert.equal(classifyAccountFailure(429, 'quota exceeded').retryNextAccount, true);
  assert.equal(classifyAccountFailure(403, 'PERMISSION_DENIED').retryNextAccount, true);
  const expired = classifyAccountFailure(400, 'API key expired. Please renew the API key.');
  assert.equal(expired.retryNextAccount, true);
  assert.equal(expired.status, 'erro_autenticacao');
  assert.equal(classifyAccountFailure(503, 'Service unavailable').retryNextAccount, true);
  assert.equal(classifyAccountFailure(400, 'invalid prompt syntax').retryNextAccount, false);
});
