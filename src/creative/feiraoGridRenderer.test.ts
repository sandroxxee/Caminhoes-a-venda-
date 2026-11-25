import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FEIRAO_FORMATS,
  FEIRAO_TITLE_PRESETS,
  getFeiraoFormatSpec,
  extractFeiraoCardData,
  buildFeiraoFilename,
  buildFeiraoCatalogCaption,
} from './feiraoGridRenderer';
import {
  selectTrucksBySmartPreset,
  computeSmartTruckCallout,
  computeFeiraoVideoTotalDuration,
  computeFeiraoVideoFrameState,
} from './feiraoIntelligence';
import {
  easeInOutQuint,
  easeOutQuart,
  transitionLightLeakPulse,
} from './showroomVisualFx';
import type { TruckItem } from '../types';

const MOCK_TRUCKS: TruckItem[] = [
  {
    id: 'trk-1',
    user_id: 'u1',
    titulo: 'Volkswagen 17250 4x2 – Ano 2012',
    marca: 'Volkswagen',
    modelo: '17250',
    ano_fabricacao: 2012,
    ano_modelo: 2012,
    preco: 270000,
    quilometragem: 320000,
    cidade: 'Ijuí',
    estado: 'RS',
    perfil: 'caminhoes',
    tracao: '4x2',
    carroceria: 'Tanque',
    descricao: 'Pronto para rodar.',
    whatsapp: '49999362681',
    status: 'aprovado',
    status_publicacao: 'aprovado',
    status_negociacao: 'disponivel',
    vendido: false,
    reservado: false,
    destaque: true,
    verificado: true,
    abaixo_fipe: true,
    views: 50,
    visualizacoes: 50,
    cliques_whatsapp: 4,
    created_at: '2026-06-01T00:00:00Z',
    updated_at: '2026-06-01T00:00:00Z',
    imagens: [{ id: 'i1', image_url: 'https://example.com/1.jpg', principal: true, ordem: 1 }],
  },
  {
    id: 'trk-2',
    user_id: 'u1',
    titulo: 'Mercedes-Benz ATRON 1319 4x2',
    marca: 'Mercedes-Benz',
    modelo: 'ATRON 1319',
    ano_fabricacao: 2013,
    ano_modelo: 2013,
    preco: 210000,
    quilometragem: 280000,
    cidade: 'São Joaquim',
    estado: 'SC',
    perfil: 'caminhoes',
    tracao: '4x2',
    carroceria: 'Graneleira',
    descricao: 'Revisado.',
    whatsapp: '49999362681',
    status: 'aprovado',
    status_publicacao: 'aprovado',
    status_negociacao: 'disponivel',
    vendido: false,
    reservado: false,
    destaque: false,
    verificado: true,
    abaixo_fipe: false,
    views: 30,
    visualizacoes: 30,
    cliques_whatsapp: 2,
    created_at: '2026-06-01T00:00:00Z',
    updated_at: '2026-06-01T00:00:00Z',
    imagens: [{ id: 'i2', image_url: 'https://example.com/2.jpg', principal: true, ordem: 1 }],
  },
];

test('FEIRAO_FORMATS exposes Status 9:16, Feed 4:5, and Grupos 1:1 with Full HD widths and clean filenames', () => {
  assert.equal(FEIRAO_FORMATS.length, 3);
  assert.equal(FEIRAO_TITLE_PRESETS.length, 4);
  assert.equal(getFeiraoFormatSpec('status-9-16').height, 1920);
  assert.equal(getFeiraoFormatSpec('feed-4-5').height, 1350);
  assert.equal(getFeiraoFormatSpec('grupo-1-1').height, 1080);

  assert.equal(buildFeiraoFilename('status-9-16', 4), 'feirao-4-ofertas-status-9-16.png');
  assert.equal(buildFeiraoFilename('grupo-1-1', 6), 'feirao-4-ofertas-grupo-1-1.png');
});

test('extractFeiraoCardData maps implement icons, strips duplicate trailing year, and builds structured multi-truck caption', () => {
  const c1 = extractFeiraoCardData(MOCK_TRUCKS[0], 0);
  assert.equal(c1.indexLabel, '01');
  assert.equal(c1.title, 'Volkswagen 17250 4x2');
  assert.equal(c1.yearLabel, 'Ano 2012');
  assert.equal(c1.implementIcon, 'tank');
  assert.equal(c1.cityState, 'Ijuí/RS');
  assert.equal(c1.isBelowFipe, true);

  const c2 = extractFeiraoCardData(MOCK_TRUCKS[1], 1);
  assert.equal(c2.indexLabel, '02');
  assert.equal(c2.implementIcon, 'flatbed');

  const caption = buildFeiraoCatalogCaption(MOCK_TRUCKS, {
    campaignTitle: 'FEIRÃO DO DIA',
    brandName: 'Caminhões à Venda',
    whatsapp: '49999362681',
    catalogUrl: 'https://caminhoesavenda.com/caminhoes',
  });
  assert.match(caption, /FEIRÃO DO DIA/);
  assert.match(caption, /01\. Volkswagen 17250 4x2/);
  assert.match(caption, /02\. Mercedes-Benz ATRON 1319 4x2/);
  assert.match(caption, /270\.000/);
  assert.match(caption, /210\.000/);
  assert.match(caption, /Abaixo da FIPE/i);
  assert.match(caption, /\(49\) 99936-2681/);
});

test('feiraoIntelligence selects smart stock presets, computes callouts, and drives N-truck video timelines cleanly', () => {
  const cheapest = selectTrucksBySmartPreset(MOCK_TRUCKS, 'mais-baratos', 2);
  assert.equal(cheapest[0].id, 'trk-2');

  const newest = selectTrucksBySmartPreset(MOCK_TRUCKS, 'mais-novos', 2);
  assert.equal(newest[0].id, 'trk-2');

  const fipe = selectTrucksBySmartPreset(MOCK_TRUCKS, 'abaixo-fipe', 2);
  assert.equal(fipe[0].id, 'trk-1');

  const mixed = selectTrucksBySmartPreset(MOCK_TRUCKS, 'mix-categorias', 2);
  assert.equal(mixed.length, 2);

  const callout1 = computeSmartTruckCallout(MOCK_TRUCKS[0]);
  assert.equal(callout1.tone, 'green');
  assert.match(callout1.label, /ABAIXO DA FIPE/i);

  // 5 marked trucks with intro (1.75s) + outro (1.95s) at 3.5s/truck => 1.75 + 17.5 + 1.95 = 21.2s
  const opts = {
    secondsPerTruck: 3.5,
    includeIntroCover: true,
    includeOutroCta: true,
    transitionType: 'slide-left' as const,
  };
  const totalSec = computeFeiraoVideoTotalDuration(5, opts);
  assert.equal(totalSec, 21.2);

  const intro = computeFeiraoVideoFrameState(0.02, 5, opts);
  assert.equal(intro.phase, 'intro');
  assert.equal(intro.segmentCount, 7);
  assert.equal(intro.counterLabel, '5 OFERTAS');

  const midTruck = computeFeiraoVideoFrameState(0.5, 5, opts);
  assert.equal(midTruck.phase, 'truck');
  assert.equal(midTruck.truckIndex, 2);
  assert.equal(midTruck.counterLabel, 'OFERTA 03/05');

  const outro = computeFeiraoVideoFrameState(0.98, 5, opts);
  assert.equal(outro.phase, 'outro');
  assert.equal(outro.counterLabel, 'CHAME AGORA');
});

test('showroomVisualFx curves and silky 0.76..1.0 wipe transition window behave monotonically', () => {
  assert.equal(easeInOutQuint(0), 0);
  assert.equal(easeInOutQuint(0.5), 0.5);
  assert.equal(easeInOutQuint(1), 1);
  assert.ok(easeInOutQuint(0.25) < 0.1, 'quintic ease starts ultra-smooth');
  assert.ok(easeOutQuart(0.5) > 0.9, 'quartic ease-out settles rapidly');

  assert.equal(transitionLightLeakPulse(0), 0);
  assert.ok(Math.abs(transitionLightLeakPulse(0.5) - 1) < 1e-6);
  assert.ok(transitionLightLeakPulse(1) < 1e-6);

  const wipeOpts = {
    secondsPerTruck: 4,
    includeIntroCover: false,
    includeOutroCta: false,
    transitionType: 'wipe' as const,
    showReflections: true,
  };
  // 2 trucks => 8s total. At global progress 0.44 (truck 0 local 0.88), we are inside the smooth 0.76..1.0 transition window
  const midTransition = computeFeiraoVideoFrameState(0.44, 2, wipeOpts);
  assert.equal(midTransition.phase, 'truck');
  assert.equal(midTransition.truckIndex, 0);
  assert.equal(midTransition.nextTruckIndex, 1);
  assert.equal(midTransition.transitionType, 'wipe');
  assert.ok(midTransition.transitionProgress > 0.3 && midTransition.transitionProgress < 0.7);
});

