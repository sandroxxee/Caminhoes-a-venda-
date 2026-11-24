import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BRAZIL_REGIONS,
  UF_TO_REGION,
  computeUfInventoryStats,
} from './regionalStats';
import { ALL_BRAZIL_UFS } from './listingDescriptionParser';
import type { TruckItem } from '../types';

function makeTruck(overrides: Partial<TruckItem>): TruckItem {
  return {
    id: 't-1',
    user_id: 'u-1',
    titulo: 'Volvo FH 540',
    marca: 'Volvo',
    modelo: 'FH 540',
    ano_fabricacao: 2022,
    ano_modelo: 2022,
    preco: 600000,
    quilometragem: 120000,
    cidade: 'Curitiba',
    estado: 'PR',
    perfil: 'caminhoes',
    descricao: 'Sem detalhes',
    whatsapp: '5541999999999',
    status: 'Publicado',
    status_publicacao: 'aprovado',
    status_negociacao: 'disponivel',
    vendido: false,
    reservado: false,
    destaque: false,
    verificado: true,
    abaixo_fipe: false,
    views: 20,
    visualizacoes: 20,
    cliques_whatsapp: 1,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    imagens: [],
    ...overrides,
  };
}

test('UF_TO_REGION covers all 27 Brazilian UFs and 5 macro-regions', () => {
  assert.equal(ALL_BRAZIL_UFS.length, 27);
  assert.equal(BRAZIL_REGIONS.length, 5);
  for (const { uf } of ALL_BRAZIL_UFS) {
    assert.ok(UF_TO_REGION[uf], `Missing region mapping for ${uf}`);
  }
});

test('computeUfInventoryStats computes count, minPrice, and avgPrice per UF and region', () => {
  const trucks = [
    makeTruck({ id: 't-1', estado: 'PR', cidade: 'Curitiba', preco: 300000, perfil: 'caminhoes' }),
    makeTruck({ id: 't-2', estado: 'PR', cidade: 'Londrina', preco: 500000, perfil: 'caminhoes' }),
    makeTruck({ id: 't-3', estado: 'SP', cidade: 'São Paulo', preco: 200000, perfil: 'carretas' }),
    makeTruck({ id: 't-4', estado: 'GO', cidade: 'Goiânia', preco: 450000, vendido: true }),
    makeTruck({ id: 't-5', estado: 'MG', status_publicacao: 'pendente', preco: 100000 }),
  ];

  const summary = computeUfInventoryStats(trucks);
  assert.equal(summary.totalVehicles, 3);
  assert.equal(summary.activeUfsCount, 2);

  const pr = summary.ufStats.find((u) => u.uf === 'PR');
  assert.equal(pr?.count, 2);
  assert.equal(pr?.minPrice, 300000);
  assert.equal(pr?.avgPrice, 400000);
  assert.deepEqual(pr?.cities.sort(), ['Curitiba', 'Londrina']);

  const sul = summary.regionStats.find((r) => r.region === 'Sul');
  assert.equal(sul?.count, 2);
  assert.equal(sul?.minPrice, 300000);
  assert.equal(sul?.avgPrice, 400000);

  const filteredByUf = computeUfInventoryStats(trucks, { selectedUf: 'SP', category: 'carretas' });
  assert.equal(filteredByUf.filteredTrucks.length, 1);
  assert.equal(filteredByUf.filteredTrucks[0].id, 't-3');
});
