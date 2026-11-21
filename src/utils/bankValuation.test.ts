import test from 'node:test';
import assert from 'node:assert/strict';
import {
  numeroParaExtensoBRL,
  computeValuationMetrics,
  generateValuationProtocol,
  formatDateBR,
  addDaysIso,
  createDefaultValuationFromTruck,
} from './bankValuation';
import { INITIAL_TRUCKS } from '../data/mockData';

test('numeroParaExtensoBRL converts Brazilian currency amounts accurately to words', () => {
  assert.equal(numeroParaExtensoBRL(0), 'zero reais');
  assert.equal(numeroParaExtensoBRL(1), 'um real');
  assert.equal(numeroParaExtensoBRL(330000), 'trezentos e trinta mil reais');
  assert.equal(numeroParaExtensoBRL(1000000), 'um milhão de reais');
  assert.equal(numeroParaExtensoBRL(485750.5), 'quatrocentos e oitenta e cinco mil, setecentos e cinquenta reais e cinquenta centavos');
  assert.equal(numeroParaExtensoBRL(200100), 'duzentos mil e cem reais');
});

test('computeValuationMetrics computes FIPE variance, liquidation value, and Portuguese words', () => {
  const m = computeValuationMetrics(330000, 350000, 85);
  assert.equal(m.valorMercado, 330000);
  assert.equal(m.valorLiquidacao, 280500);
  assert.equal(m.variacaoFipePercent, -5.7);
  assert.equal(m.classificacaoFipe, '5.7% abaixo da Tabela FIPE');
  assert.equal(m.valorPorExtenso, 'trezentos e trinta mil reais');

  const noFipe = computeValuationMetrics(500000, 0, 80);
  assert.equal(noFipe.variacaoFipePercent, null);
  assert.equal(noFipe.valorLiquidacao, 400000);
});

test('generateValuationProtocol and date helpers produce formal Brazilian formatting', () => {
  const proto = generateValuationProtocol(new Date(2026, 10, 18), 7);
  assert.equal(proto, 'LAV-20261118-0007');
  assert.equal(formatDateBR('2026-11-18'), '18/11/2026');
  assert.equal(addDaysIso('2026-11-18', 30), '2026-12-18');
});

test('createDefaultValuationFromTruck populates fields from a catalog truck', () => {
  const truck = INITIAL_TRUCKS[0];
  const draft = createDefaultValuationFromTruck(
    truck,
    { phone: '(11) 4002-8922', email: 'contato@caminhoesavenda.com' },
    3
  );
  assert.equal(draft.truckId, truck.id);
  assert.equal(draft.marca, truck.marca);
  assert.equal(draft.modelo, truck.modelo);
  assert.equal(draft.valorMercado, truck.preco);
  assert.ok(draft.protocolo.endsWith('-0003'));
});
