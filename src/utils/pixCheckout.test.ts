import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculatePlanPricing,
  buildPixCopiaEColaPayload,
  computeCrc16Ccitt,
} from './pixCheckout';

test('calculatePlanPricing computes monthly and discounted annual totals accurately', () => {
  const free = calculatePlanPricing(0, 'anual');
  assert.equal(free.totalPayable, 0);
  assert.equal(free.discountPercent, 0);

  const monthly = calculatePlanPricing(150, 'mensal');
  assert.equal(monthly.totalPayable, 150);
  assert.equal(monthly.annualSavings, 0);

  const annual = calculatePlanPricing(150, 'anual');
  assert.equal(annual.discountPercent, 20);
  assert.equal(annual.effectiveMonthlyPrice, 120);
  assert.equal(annual.totalPayable, 1440);
  assert.equal(annual.annualSavings, 360);
});

test('buildPixCopiaEColaPayload builds valid BR Code with matching CRC16-CCITT checksum', () => {
  const payload = buildPixCopiaEColaPayload({
    txId: 'CAV-TEST-123',
    amount: 149.9,
    description: 'Plano Destaque Ouro',
  });

  assert.ok(payload.startsWith('000201'));
  assert.ok(payload.includes('br.gov.bcb.pix'));
  assert.ok(payload.includes('5303986'));
  assert.ok(payload.includes('5406149.90'));
  assert.ok(payload.includes('5802BR'));

  const bodyWithoutCrc = payload.slice(0, -4);
  const trailingCrc = payload.slice(-4);
  assert.equal(trailingCrc, computeCrc16Ccitt(bodyWithoutCrc));
});
