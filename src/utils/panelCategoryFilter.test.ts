import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCategoryInventoryCounts,
  filterTrucksByCategory,
  getCategoryDisplayLabel,
} from './panelCategoryFilter';
import type { TruckItem } from '../types';

function mockTruck(id: string, perfil: TruckItem['perfil']): TruckItem {
  return {
    id,
    user_id: 'user_1',
    titulo: `Veiculo ${id}`,
    preco: 250000,
    marca: 'Volvo',
    modelo: 'FH 540',
    ano_fabricacao: 2022,
    ano_modelo: 2023,
    cidade: 'Curitiba',
    estado: 'PR',
    perfil,
    status_publicacao: 'aprovado',
    created_at: new Date().toISOString(),
    views: 10,
    cliques_whatsapp: 2,
  } as unknown as TruckItem;
}

test('computeCategoryInventoryCounts aggregates counts correctly across categories', () => {
  const stock: TruckItem[] = [
    mockTruck('1', 'caminhoes'),
    mockTruck('2', 'caminhoes'),
    mockTruck('3', 'implementos'),
    mockTruck('4', 'carretas'),
    mockTruck('5', 'maquinas'),
  ];

  const counts = computeCategoryInventoryCounts(stock);
  assert.equal(counts.todos, 5);
  assert.equal(counts.caminhoes, 2);
  assert.equal(counts.implementos, 1);
  assert.equal(counts.carretas, 1);
  assert.equal(counts.maquinas, 1);
  assert.equal(counts.onibus, 0);
  assert.equal(counts.utilitarios, 0);
  assert.equal(counts.agricola, 0);
  assert.equal(counts.pecas, 0);
});

test('filterTrucksByCategory filters cleanly by category', () => {
  const stock: TruckItem[] = [
    mockTruck('1', 'caminhoes'),
    mockTruck('2', 'caminhoes'),
    mockTruck('3', 'implementos'),
    mockTruck('4', 'carretas'),
  ];

  const all = filterTrucksByCategory(stock, 'todos');
  assert.equal(all.length, 4);

  const trucksOnly = filterTrucksByCategory(stock, 'caminhoes');
  assert.equal(trucksOnly.length, 2);
  assert.equal(trucksOnly[0].id, '1');
  assert.equal(trucksOnly[1].id, '2');

  const implementsOnly = filterTrucksByCategory(stock, 'implementos');
  assert.equal(implementsOnly.length, 1);
  assert.equal(implementsOnly[0].id, '3');
});

test('getCategoryDisplayLabel returns formatted category labels', () => {
  assert.equal(getCategoryDisplayLabel('caminhoes'), 'Caminhões');
  assert.equal(getCategoryDisplayLabel('implementos'), 'Implementos');
  assert.equal(getCategoryDisplayLabel('carretas'), 'Carretas');
  assert.equal(getCategoryDisplayLabel('maquinas'), 'Máquinas Pesadas');
  assert.equal(getCategoryDisplayLabel(null), 'Veículo');
  assert.equal(getCategoryDisplayLabel('desconhecido'), 'Veículo');
});
