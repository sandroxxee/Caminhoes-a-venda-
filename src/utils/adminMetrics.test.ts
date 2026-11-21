import test from 'node:test';
import assert from 'node:assert/strict';
import { computePlatformMetrics, getTopPerformingTrucks, createAuditEntry } from './adminMetrics';
import { INITIAL_TRUCKS, INITIAL_PARTNERS } from '../data/mockData';

test('computePlatformMetrics aggregates truck counts, views, clicks and inventory value', () => {
  const metrics = computePlatformMetrics(INITIAL_TRUCKS, INITIAL_PARTNERS);

  assert.equal(metrics.totalListings, INITIAL_TRUCKS.length);
  assert.equal(metrics.publishedCount, INITIAL_TRUCKS.filter(t => t.status_publicacao === 'aprovado' && !t.vendido).length);
  assert.equal(metrics.activePartnersCount, INITIAL_PARTNERS.filter(p => p.ativo).length);
  assert.ok(metrics.totalViews > 0);
  assert.ok(metrics.totalWhatsappClicks > 0);
  assert.ok(metrics.whatsappConversionRate > 0);
  assert.ok(metrics.inventoryValue > 0);
});

test('computePlatformMetrics handles empty arrays without NaN or division by zero', () => {
  const metrics = computePlatformMetrics([], []);

  assert.equal(metrics.totalListings, 0);
  assert.equal(metrics.whatsappConversionRate, 0);
  assert.equal(metrics.inventoryValue, 0);
});

test('getTopPerformingTrucks sorts by engagement and respects limit', () => {
  const top3 = getTopPerformingTrucks(INITIAL_TRUCKS, 3);
  assert.equal(top3.length, 3);
  const score0 = top3[0].views + top3[0].cliques_whatsapp * 10;
  const score1 = top3[1].views + top3[1].cliques_whatsapp * 10;
  assert.ok(score0 >= score1);
});

test('createAuditEntry produces structured AuditLog record', () => {
  const entry = createAuditEntry('user-admin-1', 'APROVAR_ANUNCIO', 'Aprovado Scania 114');
  assert.equal(entry.user_id, 'user-admin-1');
  assert.equal(entry.acao, 'APROVAR_ANUNCIO');
  assert.ok(entry.id.startsWith('log-'));
  assert.ok(!Number.isNaN(Date.parse(entry.created_at)));
});
