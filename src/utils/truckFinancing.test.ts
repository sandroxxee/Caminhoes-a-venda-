import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FINANCING_MODALITIES,
  clampDownPayment,
  calculateTruckFinancing,
  buildFinancingWhatsAppSummary,
} from './truckFinancing';

test('clampDownPayment keeps down payment within [0, vehiclePrice]', () => {
  assert.equal(clampDownPayment(300000, -5000), 0);
  assert.equal(clampDownPayment(300000, 60000), 60000);
  assert.equal(clampDownPayment(300000, 450000), 300000);
});

test('calculateTruckFinancing computes exact PRICE fixed installments for CDC trucks', () => {
  const res = calculateTruckFinancing({
    vehiclePrice: 300000,
    downPayment: 60000,
    termMonths: 48,
    monthlyRatePct: 1.5,
    modality: 'cdc',
    system: 'price',
    includeIofTac: false,
  });

  assert.equal(res.financedAmount, 240000);
  assert.equal(res.downPaymentPct, 20);
  assert.equal(res.firstInstallment, res.lastInstallment);
  // Standard PMT(1.5%, 48, 240000) ~= 7050.00
  assert.ok(res.firstInstallment > 7000 && res.firstInstallment < 7100, `got ${res.firstInstallment}`);
  assert.ok(res.totalInterest > 90000);
  assert.ok(res.sampleRows.length >= 3);
  assert.equal(res.sampleRows[res.sampleRows.length - 1].remainingBalance, 0);
});

test('calculateTruckFinancing computes SAC declining installments with lower total interest than PRICE', () => {
  const price = calculateTruckFinancing({
    vehiclePrice: 400000,
    downPayment: 80000,
    termMonths: 60,
    monthlyRatePct: 1.2,
    modality: 'finame',
    system: 'price',
  });
  const sac = calculateTruckFinancing({
    vehiclePrice: 400000,
    downPayment: 80000,
    termMonths: 60,
    monthlyRatePct: 1.2,
    modality: 'finame',
    system: 'sac',
  });

  assert.ok(sac.firstInstallment > sac.lastInstallment, 'SAC installments must decline');
  assert.ok(sac.totalInterest < price.totalInterest, 'SAC total interest must be lower than PRICE');
});

test('calculateTruckFinancing handles Consórcio and 100% down payment without NaN', () => {
  const consorcio = calculateTruckFinancing({
    vehiclePrice: 250000,
    downPayment: 25000,
    termMonths: 72,
    monthlyRatePct: 0.38,
    modality: 'consorcio',
    system: 'price',
    includeIofTac: true, // should not apply IOF/TAC to consórcio
  });
  assert.equal(consorcio.iofAndFees, 0);
  assert.equal(consorcio.financedAmount, 225000);
  assert.ok(consorcio.firstInstallment > 3500);

  const cash = calculateTruckFinancing({
    vehiclePrice: 250000,
    downPayment: 250000,
    termMonths: 48,
    monthlyRatePct: 1.5,
    modality: 'cdc',
    system: 'price',
  });
  assert.equal(cash.financedAmount, 0);
  assert.equal(cash.firstInstallment, 0);
  assert.equal(cash.grandTotalCost, 250000);
});

test('buildFinancingWhatsAppSummary formats clean proposal with truck info and BRL values', () => {
  const result = calculateTruckFinancing({
    vehiclePrice: 330000,
    downPayment: 66000,
    termMonths: 48,
    monthlyRatePct: FINANCING_MODALITIES.cdc.defaultMonthlyRatePct,
    modality: 'cdc',
    system: 'price',
  });
  const text = buildFinancingWhatsAppSummary(
    result,
    {
      titulo: 'Mercedes-Benz Actros 2651',
      ano_fabricacao: 2020,
      ano_modelo: 2020,
      cidade: 'Curitiba',
      estado: 'PR',
    },
    '(11) 4002-8922'
  );

  assert.ok(text.includes('Mercedes-Benz Actros 2651'));
  assert.ok(text.includes('CDC Veículos Pesados'));
  assert.ok(text.includes('48x de'));
  assert.ok(text.includes('(11) 4002-8922'));
});
