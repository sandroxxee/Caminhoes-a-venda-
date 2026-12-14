import test from 'node:test';
import assert from 'node:assert/strict';
import { ActiveSessionRegistry } from './authSessions';

test('accepts a registered unexpired session only for its owner', () => {
  const sessions = new ActiveSessionRegistry();
  assert.equal(sessions.register('session-1', 'user-1', 5_000, 1_000), true);

  assert.equal(sessions.isActive('session-1', 'user-1', 2_000), true);
  assert.equal(sessions.isActive('session-1', 'user-2', 2_000), false);
});

test('rejects and removes an expired session', () => {
  const sessions = new ActiveSessionRegistry();
  sessions.register('session-1', 'user-1', 2_000, 1_000);

  assert.equal(sessions.isActive('session-1', 'user-1', 2_000), false);
  assert.equal(sessions.isActive('session-1', 'user-1', 1_500), false);
});

test('revokes a single session immediately and is idempotent', () => {
  const sessions = new ActiveSessionRegistry();
  sessions.register('session-1', 'user-1', 5_000, 1_000);

  assert.equal(sessions.revoke('session-1'), true);
  assert.equal(sessions.isActive('session-1', 'user-1', 1_500), false);
  assert.equal(sessions.revoke('session-1'), false);
});

test('bounds session storage without evicting valid sessions when full', () => {
  const sessions = new ActiveSessionRegistry(2);
  sessions.register('session-1', 'user-1', 5_000, 1_000);
  sessions.register('session-2', 'user-2', 5_000, 1_000);

  assert.equal(sessions.register('session-3', 'user-3', 5_000, 1_000), false);
  assert.equal(sessions.isActive('session-1', 'user-1', 1_500), true);
  assert.equal(sessions.isActive('session-2', 'user-2', 1_500), true);
  assert.equal(sessions.isActive('session-3', 'user-3', 1_500), false);
});

test('reclaims expired entries when capacity is reached', () => {
  const sessions = new ActiveSessionRegistry(1);
  sessions.register('session-old', 'user-1', 2_000, 1_000);

  assert.equal(sessions.register('session-new', 'user-2', 3_000, 2_000), true);
  assert.equal(sessions.isActive('session-new', 'user-2', 2_000), true);
});

test('rejects malformed session registration', () => {
  const sessions = new ActiveSessionRegistry();
  assert.throws(() => sessions.register('', 'user-1', 5_000, 1_000));
  assert.throws(() => sessions.register('session-1', 'user-1', 1_000, 1_000));
});

test('revokes all active sessions for a specific user without affecting other users', () => {
  const sessions = new ActiveSessionRegistry();
  sessions.register('s1', 'user-1', 10_000, 1_000);
  sessions.register('s2', 'user-1', 10_000, 1_000);
  sessions.register('s3', 'user-2', 10_000, 1_000);

  const revokedCount = sessions.revokeUserSessions('user-1');
  assert.equal(revokedCount, 2);
  assert.equal(sessions.isActive('s1', 'user-1', 2_000), false);
  assert.equal(sessions.isActive('s2', 'user-1', 2_000), false);
  assert.equal(sessions.isActive('s3', 'user-2', 2_000), true);
  assert.equal(sessions.revokeUserSessions('user-1'), 0);
});

test('reserveSlot enforces atomic capacity across pending registrations and commits cleanly', () => {
  const sessions = new ActiveSessionRegistry(2);
  sessions.register('existing', 'user-1', 10_000, 1_000);

  const slot = sessions.reserveSlot(1_000);
  assert.ok(slot);

  // Capacity is now 1 active + 1 pending = 2 (full)
  assert.equal(sessions.reserveSlot(1_000), null);
  assert.equal(sessions.register('overflow', 'user-3', 10_000, 1_000), false);

  assert.equal(slot.commit('reserved-sid', 'user-2', 10_000, 1_000), true);
  assert.equal(sessions.isActive('reserved-sid', 'user-2', 2_000), true);
  // Idempotent release after commit does not free capacity
  slot.release();
  assert.equal(sessions.reserveSlot(2_000), null);
});

test('reserveSlot release frees capacity idempotently and blocks subsequent commit', () => {
  const sessions = new ActiveSessionRegistry(1);
  const slot = sessions.reserveSlot(1_000);
  assert.ok(slot);
  assert.equal(sessions.reserveSlot(1_000), null);

  slot.release();
  slot.release();

  assert.equal(slot.commit('late-sid', 'user-1', 10_000, 1_000), false);
  assert.equal(sessions.isActive('late-sid', 'user-1', 2_000), false);

  const nextSlot = sessions.reserveSlot(2_000);
  assert.ok(nextSlot);
  assert.equal(nextSlot.commit('fresh-sid', 'user-2', 10_000, 2_000), true);
  assert.equal(sessions.isActive('fresh-sid', 'user-2', 3_000), true);
});

