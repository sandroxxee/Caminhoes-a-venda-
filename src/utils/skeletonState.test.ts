import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getSkeletonCardCount,
  hasPendingDeferredFilters,
  resolveDetailLoadingState,
  resolveRouteSkeletonVariant,
} from './skeletonState';

test('resolveRouteSkeletonVariant maps listing, detail, and default routes accurately', () => {
  assert.equal(resolveRouteSkeletonVariant('/caminhoes'), 'listings');
  assert.equal(resolveRouteSkeletonVariant('/caminhoes?categoria=carretas'), 'listings');
  assert.equal(resolveRouteSkeletonVariant('/carretas'), 'listings');
  assert.equal(resolveRouteSkeletonVariant('/implementos'), 'listings');
  assert.equal(resolveRouteSkeletonVariant('/maquinas'), 'listings');
  assert.equal(resolveRouteSkeletonVariant('/pecas'), 'listings');
  assert.equal(resolveRouteSkeletonVariant('/painel/favoritos'), 'listings');
  assert.equal(resolveRouteSkeletonVariant('/painel/anuncios'), 'listings');

  assert.equal(resolveRouteSkeletonVariant('/caminhoes/truck-1'), 'detail');
  assert.equal(resolveRouteSkeletonVariant('/caminhoes/abc-123?utm_source=share'), 'detail');

  assert.equal(resolveRouteSkeletonVariant('/'), 'default');
  assert.equal(resolveRouteSkeletonVariant('/admin'), 'default');
  assert.equal(resolveRouteSkeletonVariant('/planos'), 'default');
});

test('hasPendingDeferredFilters detects when live and deferred filter values diverge', () => {
  assert.equal(
    hasPendingDeferredFilters([
      { live: 'scania', deferred: 'scania' },
      { live: '100000', deferred: '100000' },
    ]),
    false
  );

  assert.equal(
    hasPendingDeferredFilters([
      { live: 'scania r450', deferred: 'scania' },
      { live: '', deferred: '' },
    ]),
    true
  );
});

test('getSkeletonCardCount clamps skeleton card count within safe mobile/desktop bounds', () => {
  assert.equal(getSkeletonCardCount(), 6);
  assert.equal(getSkeletonCardCount(1), 3);
  assert.equal(getSkeletonCardCount(24), 9);
  assert.equal(getSkeletonCardCount(Number.NaN), 6);
  assert.equal(getSkeletonCardCount(4.6), 5);
});

test('resolveDetailLoadingState prioritizes loading skeleton before not-found or ready', () => {
  assert.equal(resolveDetailLoadingState({ isLoading: true, truckPresent: false }), 'skeleton');
  assert.equal(resolveDetailLoadingState({ isLoading: true, truckPresent: true }), 'skeleton');
  assert.equal(resolveDetailLoadingState({ isLoading: false, truckPresent: false }), 'not-found');
  assert.equal(resolveDetailLoadingState({ isLoading: false, truckPresent: true }), 'ready');
});
