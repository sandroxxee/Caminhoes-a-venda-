import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculatePriceDrop,
  togglePriceWatchList,
  reconcilePriceWatchesWithCatalog,
  markPriceAlertRead,
  markAllPriceAlertsRead,
  dismissPriceAlert,
  getUnreadPriceAlertsCount,
  getTruckPriceMonitorSummary,
} from './priceAlerts.ts';

test('calculatePriceDrop calculates amounts and percentages safely', () => {
  assert.deepEqual(calculatePriceDrop(500000, 450000), {
    dropAmount: 50000,
    dropPercent: 10,
  });
  assert.deepEqual(calculatePriceDrop(500000, 520000), {
    dropAmount: 0,
    dropPercent: 0,
  });
  assert.deepEqual(calculatePriceDrop(0, 100000), {
    dropAmount: 0,
    dropPercent: 0,
  });
});

test('togglePriceWatchList captures baseline price, removes existing, and enforces maxWatches cap', () => {
  const first = togglePriceWatchList(
    [],
    { id: 't1', titulo: 'Scania R450', preco: 680000 },
    '2026-11-26T10:00:00.000Z',
    2
  );
  assert.equal(first.action, 'added');
  assert.equal(first.watches.length, 1);
  assert.equal(first.watches[0].truck_id, 't1');
  assert.equal(first.watches[0].baseline_preco, 680000);
  assert.equal(first.watches[0].last_seen_preco, 680000);

  const second = togglePriceWatchList(
    first.watches,
    { id: 't2', titulo: 'Volvo FH 540', preco: 750000 },
    '2026-11-26T10:01:00.000Z',
    2
  );
  const third = togglePriceWatchList(
    second.watches,
    { id: 't3', titulo: 'Actros 2651', preco: 720000 },
    '2026-11-26T10:02:00.000Z',
    2
  );
  assert.deepEqual(
    third.watches.map((w) => w.truck_id),
    ['t3', 't2']
  );

  const removed = togglePriceWatchList(
    third.watches,
    { id: 't2', titulo: 'Volvo FH 540', preco: 750000 },
    '2026-11-26T10:03:00.000Z',
    2
  );
  assert.equal(removed.action, 'removed');
  assert.deepEqual(
    removed.watches.map((w) => w.truck_id),
    ['t3']
  );
});

test('reconcilePriceWatchesWithCatalog detects drops, avoids duplicates, and tracks subsequent increases/drops', () => {
  const { watches: initialWatches } = togglePriceWatchList(
    [],
    { id: 't1', titulo: 'Scania R450', preco: 600000 },
    '2026-11-26T10:00:00.000Z'
  );

  const unchanged = reconcilePriceWatchesWithCatalog({
    watches: initialWatches,
    existingAlerts: [],
    trucks: [{ id: 't1', titulo: 'Scania R450', preco: 600000 }],
    nowIso: '2026-11-26T10:05:00.000Z',
  });
  assert.equal(unchanged.changed, false);
  assert.equal(unchanged.newlyTriggered.length, 0);

  const dropped = reconcilePriceWatchesWithCatalog({
    watches: initialWatches,
    existingAlerts: [],
    trucks: [{ id: 't1', titulo: 'Scania R450', preco: 570000 }],
    nowIso: '2026-11-26T10:10:00.000Z',
  });
  assert.equal(dropped.changed, true);
  assert.equal(dropped.newlyTriggered.length, 1);
  assert.equal(dropped.newlyTriggered[0].truck_id, 't1');
  assert.equal(dropped.newlyTriggered[0].previous_preco, 600000);
  assert.equal(dropped.newlyTriggered[0].new_preco, 570000);
  assert.equal(dropped.newlyTriggered[0].baseline_preco, 600000);
  assert.equal(dropped.newlyTriggered[0].drop_amount, 30000);
  assert.equal(dropped.newlyTriggered[0].drop_percent, 5);
  assert.equal(dropped.newlyTriggered[0].read, false);
  assert.equal(dropped.watches[0].last_seen_preco, 570000);

  const sameAfterDrop = reconcilePriceWatchesWithCatalog({
    watches: dropped.watches,
    existingAlerts: dropped.alerts,
    trucks: [{ id: 't1', titulo: 'Scania R450', preco: 570000 }],
    nowIso: '2026-11-26T10:11:00.000Z',
  });
  assert.equal(sameAfterDrop.changed, false);
  assert.equal(sameAfterDrop.newlyTriggered.length, 0);

  const increased = reconcilePriceWatchesWithCatalog({
    watches: dropped.watches,
    existingAlerts: dropped.alerts,
    trucks: [{ id: 't1', titulo: 'Scania R450', preco: 585000 }],
    nowIso: '2026-11-26T10:12:00.000Z',
  });
  assert.equal(increased.changed, true);
  assert.equal(increased.newlyTriggered.length, 0);
  assert.equal(increased.watches[0].last_seen_preco, 585000);

  const secondDrop = reconcilePriceWatchesWithCatalog({
    watches: increased.watches,
    existingAlerts: increased.alerts,
    trucks: [{ id: 't1', titulo: 'Scania R450', preco: 540000 }],
    nowIso: '2026-11-26T10:15:00.000Z',
  });
  assert.equal(secondDrop.newlyTriggered.length, 1);
  assert.equal(secondDrop.newlyTriggered[0].previous_preco, 585000);
  assert.equal(secondDrop.newlyTriggered[0].new_preco, 540000);
  assert.equal(secondDrop.newlyTriggered[0].baseline_preco, 600000);
  assert.equal(secondDrop.newlyTriggered[0].drop_amount, 45000);
  assert.equal(secondDrop.alerts.length, 2);
});

test('marks alerts read, dismisses alerts, and builds truck monitor summary', () => {
  const { watches } = togglePriceWatchList(
    [],
    { id: 't1', titulo: 'Volvo FH', preco: 700000 },
    '2026-11-26T10:00:00.000Z'
  );
  const afterDrop = reconcilePriceWatchesWithCatalog({
    watches,
    existingAlerts: [],
    trucks: [{ id: 't1', titulo: 'Volvo FH', preco: 630000 }],
    nowIso: '2026-11-26T10:05:00.000Z',
  });

  assert.equal(getUnreadPriceAlertsCount(afterDrop.alerts), 1);

  const summary = getTruckPriceMonitorSummary(
    't1',
    630000,
    afterDrop.watches,
    afterDrop.alerts
  );
  assert.equal(summary.isWatched, true);
  assert.equal(summary.unreadAlertCount, 1);
  assert.equal(summary.totalSavingsFromBaseline, 70000);
  assert.equal(summary.totalSavingsPercentFromBaseline, 10);

  const readOne = markPriceAlertRead(afterDrop.alerts, afterDrop.alerts[0].id);
  assert.equal(getUnreadPriceAlertsCount(readOne), 0);

  const readAll = markAllPriceAlertsRead(afterDrop.alerts);
  assert.equal(getUnreadPriceAlertsCount(readAll), 0);

  const dismissed = dismissPriceAlert(readAll, afterDrop.alerts[0].id);
  assert.equal(dismissed.length, 0);
});
