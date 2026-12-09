import test from 'node:test';
import assert from 'node:assert/strict';
import type { TruckItem } from '../types';
import {
  buildMobileQuickHighlights,
  buildMobileStatusMeta,
  buildTruckSpecCells,
  cleanSpecDisplayValue,
  getMobileDescriptionPreview,
} from './mobileDetailSummary';

function createSampleTruck(overrides: Partial<TruckItem> = {}): TruckItem {
  return {
    id: 'truck-1119',
    titulo: 'Ford CARGO 1119 4x2 - Ano 2014',
    marca: 'Ford',
    modelo: 'CARGO 1119',
    perfil: 'caminhoes',
    ano_fabricacao: 2014,
    ano_modelo: 2014,
    preco: 210000,
    quilometragem: 197000,
    carroceria: 'Outra',
    tracao: '4x2',
    combustivel: 'Diesel',
    cambio: 'Não informado',
    motor: '-',
    cor: '',
    cidade: 'São Paulo',
    estado: 'SC',
    descricao: 'Ford CARGO 1119 ano 2014 à venda.\n197.000km originais\nPneus semi novos\nInterna ok',
    whatsapp: '5547999999999',
    user_id: 'seller-1',
    status: 'aprovado',
    status_publicacao: 'aprovado',
    status_negociacao: 'reservado',
    vendido: false,
    destaque: false,
    verificado: true,
    abaixo_fipe: false,
    reservado: true,
    views: 12,
    visualizacoes: 12,
    cliques_whatsapp: 2,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    imagens: [],
    ...overrides,
  };
}

test('cleanSpecDisplayValue filters placeholder strings and preserves real values', () => {
  assert.equal(cleanSpecDisplayValue('Não informado'), '');
  assert.equal(cleanSpecDisplayValue('Sem informação'), '');
  assert.equal(cleanSpecDisplayValue('N/A'), '');
  assert.equal(cleanSpecDisplayValue('-'), '');
  assert.equal(cleanSpecDisplayValue('  4x2  '), '4x2');
});

test('buildTruckSpecCells omits blank/placeholder fields and formats mileage vs hour meter', () => {
  const truck = createSampleTruck();
  const { specCells, hasUsageMetric, isHourMeterCategory } = buildTruckSpecCells(truck);

  assert.equal(hasUsageMetric, true);
  assert.equal(isHourMeterCategory, false);
  assert.equal(specCells.some((c) => c.key === 'transmission'), false);
  assert.equal(specCells.some((c) => c.key === 'engine'), false);
  assert.equal(specCells.find((c) => c.key === 'usage')?.value, '197.000 km');

  const excavator = createSampleTruck({ perfil: 'maquinas', quilometragem: 4200 });
  const machineSpecs = buildTruckSpecCells(excavator);
  assert.equal(machineSpecs.isHourMeterCategory, true);
  assert.equal(machineSpecs.specCells.find((c) => c.key === 'usage')?.label, 'Horímetro');
  assert.equal(machineSpecs.specCells.find((c) => c.key === 'usage')?.value, '4.200 h');
});

test('buildMobileQuickHighlights picks the 4 priority above-the-fold buyer facts', () => {
  const truck = createSampleTruck();
  const highlights = buildMobileQuickHighlights(truck);

  assert.equal(highlights.length, 4);
  assert.deepEqual(
    highlights.map((h) => [h.label, h.value]),
    [
      ['Ano', '2014/2014'],
      ['KM', '197.000 km'],
      ['Tração', '4x2'],
      ['Local', 'São Paulo/SC'],
    ]
  );
});

test('buildMobileQuickHighlights falls back gracefully when km or traction is missing', () => {
  const truck = createSampleTruck({ quilometragem: 0, tracao: '' });
  const highlights = buildMobileQuickHighlights(truck);

  assert.equal(highlights.length, 4);
  assert.equal(highlights[1].value, 'Sob consulta');
  assert.equal(highlights[2].label, 'Carroceria');
  assert.equal(highlights[3].label, 'Local');
});

test('buildMobileStatusMeta prioritizes negotiation status and trust signals cleanly', () => {
  const truck = createSampleTruck({ reservado: true, verificado: true, abaixo_fipe: true });
  const status = buildMobileStatusMeta(truck);

  assert.deepEqual(
    status.map((s) => s.label),
    ['Reservado', 'Cadastro conferido', 'Abaixo da FIPE']
  );
});

test('getMobileDescriptionPreview keeps short descriptions intact and truncates long ones at word boundaries', () => {
  const shortRes = getMobileDescriptionPreview('Caminhão único dono.\nPneus novos.');
  assert.equal(shortRes.isTruncated, false);
  assert.equal(shortRes.text, 'Caminhão único dono.\nPneus novos.');

  const longText =
    'Veículo revisado em concessionária autorizada com histórico completo de manutenção preventiva, pneus dianteiros novos, tração revisada, tacógrafo aferido e documentação 2026 totalmente quitada pronta para transferência imediata em cartório.';
  const longRes = getMobileDescriptionPreview(longText, 120);
  assert.equal(longRes.isTruncated, true);
  assert.ok(longRes.text.endsWith('…'));
  assert.ok(longRes.text.length <= 122);
});
