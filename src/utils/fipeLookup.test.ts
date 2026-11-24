import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateHeavyVehicleFipe, isBelowFipeDeal } from './fipeLookup';

test('estimateHeavyVehicleFipe estimates realistic heavy truck FIPE prices scaling by year and class', () => {
  const newerHeavy = estimateHeavyVehicleFipe({
    marca: 'Volvo',
    modelo: 'FH 540 6x4',
    ano: 2024,
    perfil: 'caminhoes',
    referenceYear: 2026,
  });

  const olderHeavy = estimateHeavyVehicleFipe({
    marca: 'Volvo',
    modelo: 'FH 540 6x4',
    ano: 2018,
    perfil: 'caminhoes',
    referenceYear: 2026,
  });

  const lightTruck = estimateHeavyVehicleFipe({
    marca: 'Volkswagen',
    modelo: 'Delivery 9.170',
    ano: 2023,
    perfil: 'caminhoes',
    referenceYear: 2026,
  });

  assert.ok(newerHeavy.precoFipe > olderHeavy.precoFipe);
  assert.ok(newerHeavy.precoFipe >= 750000);
  assert.ok(lightTruck.precoFipe < newerHeavy.precoFipe);
  assert.equal(newerHeavy.source, 'estimativa-pesados');
});

test('isBelowFipeDeal identifies genuine below-FIPE pricing with 1% margin', () => {
  assert.equal(isBelowFipeDeal(580000, 620000), true);
  assert.equal(isBelowFipeDeal(619000, 620000), false);
  assert.equal(isBelowFipeDeal(500000, 0), false);
  assert.equal(isBelowFipeDeal(500000, undefined), false);
});
