import test from 'node:test';
import assert from 'node:assert/strict';
import { SlidingWindowRateLimiter } from './authRateLimit';

test('blocks after the configured number of failed attempts', () => {
  const limiter = new SlidingWindowRateLimiter(3, 60_000);

  assert.equal(limiter.check('ip:one', 1_000).allowed, true);
  limiter.record('ip:one', 1_000);
  limiter.record('ip:one', 2_000);
  assert.equal(limiter.check('ip:one', 3_000).allowed, true);
  limiter.record('ip:one', 3_000);

  const blocked = limiter.check('ip:one', 4_000);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.retryAfterSeconds, 57);
});

test('allows attempts again after the oldest event leaves the sliding window', () => {
  const limiter = new SlidingWindowRateLimiter(2, 10_000);
  limiter.record('ip:one', 1_000);
  limiter.record('ip:one', 2_000);

  assert.equal(limiter.check('ip:one', 10_999).allowed, false);
  assert.equal(limiter.check('ip:one', 11_000).allowed, true);
});

test('keeps limits isolated between keys', () => {
  const limiter = new SlidingWindowRateLimiter(1, 60_000);
  limiter.record('ip:one', 1_000);

  assert.equal(limiter.check('ip:one', 2_000).allowed, false);
  assert.equal(limiter.check('ip:two', 2_000).allowed, true);
});

test('clears a successful identity scope without resetting the IP scope', () => {
  const limiter = new SlidingWindowRateLimiter(1, 60_000);
  limiter.record('login:ip:one:email-a', 1_000);
  limiter.record('ip:one', 1_000);
  limiter.clear('login:ip:one:email-a');

  assert.equal(limiter.check('login:ip:one:email-a', 2_000).allowed, true);
  assert.equal(limiter.check('ip:one', 2_000).allowed, false);
});
