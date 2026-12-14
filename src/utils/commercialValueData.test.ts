import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BRAZIL_HEAVY_MARKET_INDICATORS,
  PLATFORM_COMMERCIAL_PILLARS,
  calculateCommercialRoi,
} from './commercialValueData';

test('BRAZIL_HEAVY_MARKET_INDICATORS provides 4 verified public sector metrics with sources', () => {
  assert.equal(BRAZIL_HEAVY_MARKET_INDICATORS.length, 4);
  for (const metric of BRAZIL_HEAVY_MARKET_INDICATORS) {
    assert.ok(metric.value.length > 0);
    assert.ok(metric.label.length > 0);
    assert.ok(metric.source.length > 0);
  }
});

test('PLATFORM_COMMERCIAL_PILLARS covers all 6 real workflow pillars with valid internal routes', () => {
  assert.equal(PLATFORM_COMMERCIAL_PILLARS.length, 6);
  for (const pillar of PLATFORM_COMMERCIAL_PILLARS) {
    assert.ok(pillar.route.startsWith('/'), `Route ${pillar.route} must be internal`);
    assert.ok(pillar.deliverables.length >= 3);
  }
});

test('calculateCommercialRoi computes transparent single-sale payback and ticket ratio', () => {
  const roi = calculateCommercialRoi({
    averageTruckPrice: 380_000,
    marginPercent: 5,
    monthlyPlanCost: 399,
  });

  assert.equal(roi.averageTruckPrice, 380_000);
  assert.equal(roi.estimatedMarginPerTruck, 19_000);
  assert.equal(roi.annualPlanCost, 4_788);
  assert.ok(roi.yearsPaidBySingleSale >= 3.9 && roi.yearsPaidBySingleSale <= 4.1);
  assert.ok(roi.planShareOfTicketPercent > 0 && roi.planShareOfTicketPercent < 0.2);
});
