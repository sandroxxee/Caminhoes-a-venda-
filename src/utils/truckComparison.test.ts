import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_COMPARE_TRUCKS,
  toggleCompareIds,
  estimateTruckConsumption,
  buildTruckComparisonColumns,
} from './truckComparison';
import type { TruckItem } from '../types';

function makeTruck(overrides: Partial<TruckItem>): TruckItem {
  return {
    id: 't-1',
    user_id: 'u-1',
    titulo: 'Scania R450',
    marca: 'Scania',
    modelo: 'R450',
    ano_fabricacao: 2021,
    ano_modelo: 2021,
    preco: 520000,
    preco_fipe: 550000,
    quilometragem: 250000,
    cidade: 'Curitiba',
    estado: 'PR',
    perfil: 'caminhoes',
    tracao: '6x2',
    motor: '450 cv',
    cambio: 'Automático',
    descricao: 'Caminhão revisado',
    whatsapp: '5541999999999',
    status: 'Publicado',
    status_publicacao: 'aprovado',
    status_negociacao: 'disponivel',
    vendido: false,
    reservado: false,
    destaque: false,
    verificado: true,
    abaixo_fipe: true,
    views: 10,
    visualizacoes: 10,
    cliques_whatsapp: 2,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    imagens: [],
    ...overrides,
  };
}

test('toggleCompareIds adds, removes, and enforces max 3 limit', () => {
  let state = toggleCompareIds([], 't-1');
  assert.deepEqual(state.ids, ['t-1']);
  assert.equal(state.action, 'added');

  state = toggleCompareIds(state.ids, 't-2');
  state = toggleCompareIds(state.ids, 't-3');
  assert.equal(state.ids.length, MAX_COMPARE_TRUCKS);

  const blocked = toggleCompareIds(state.ids, 't-4');
  assert.equal(blocked.action, 'limit_reached');
  assert.deepEqual(blocked.ids, ['t-1', 't-2', 't-3']);

  const removed = toggleCompareIds(blocked.ids, 't-2');
  assert.equal(removed.action, 'removed');
  assert.deepEqual(removed.ids, ['t-1', 't-3']);
});

test('estimateTruckConsumption estimates km/L for trucks and non-applicable for trailers', () => {
  const toco = makeTruck({ tracao: '4x2', motor: '280 cv' });
  const pesado = makeTruck({ tracao: '6x4', motor: '540 cv' });
  const carreta = makeTruck({ perfil: 'carretas', tracao: undefined, motor: undefined });

  const tocoEst = estimateTruckConsumption(toco);
  const pesadoEst = estimateTruckConsumption(pesado);
  const carretaEst = estimateTruckConsumption(carreta);

  assert.ok((tocoEst.numericKmPerL || 0) > (pesadoEst.numericKmPerL || 0));
  assert.equal(carretaEst.numericKmPerL, null);
  assert.match(carretaEst.label, /Não se aplica/i);
});

test('buildTruckComparisonColumns highlights lowest price, lowest km, newest year, and FIPE savings', () => {
  const t1 = makeTruck({
    id: 't-1',
    preco: 480000,
    preco_fipe: 540000,
    quilometragem: 300000,
    ano_modelo: 2020,
    tracao: '6x4',
    motor: '510 cv',
  });
  const t2 = makeTruck({
    id: 't-2',
    preco: 520000,
    preco_fipe: 530000,
    quilometragem: 140000,
    ano_modelo: 2023,
    tracao: '4x2',
    motor: '280 cv',
  });

  const cols = buildTruckComparisonColumns([t1, t2]);
  assert.equal(cols.length, 2);
  assert.equal(cols[0].isLowestPrice, true);
  assert.equal(cols[0].isBestFipeDiscount, true);
  assert.equal(cols[0].fipeDiffValue, 60000);
  assert.equal(cols[1].isLowestKm, true);
  assert.equal(cols[1].isNewestYear, true);
  assert.equal(cols[1].isBestConsumption, true);
});
