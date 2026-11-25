import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_ADSENSE_SETTINGS } from './adSenseSlots';
import {
  analyzeAdSenseOptimization,
  computeRecommendedAdSenseSettings,
  computeRecommendedCadence,
} from './adSenseIntelligence';

describe('adSenseIntelligence', () => {
  it('adapts recommended cadence to real catalog size', () => {
    const small = computeRecommendedCadence(6);
    assert.equal(small.intervaloCards, 4);
    assert.equal(small.maxPorPagina, 1);

    const medium = computeRecommendedCadence(16);
    assert.equal(medium.intervaloCards, 4);
    assert.equal(medium.maxPorPagina, 2);

    const large = computeRecommendedCadence(42);
    assert.equal(large.intervaloCards, 6);
    assert.equal(large.maxPorPagina, 3);
  });

  it('auto-optimizes settings while preserving existing publisherId and numeric slotId', () => {
    const current = {
      ...DEFAULT_ADSENSE_SETTINGS,
      publisherId: '1234567890123456',
      habilitado: false,
      slots: [
        {
          ...DEFAULT_ADSENSE_SETTINGS.slots[0],
          slotId: '8877665544',
          intervaloCards: 2,
          maxPorPagina: 6,
        },
      ],
    };

    const next = computeRecommendedAdSenseSettings(current, 30);
    assert.equal(next.habilitado, true);
    assert.equal(next.publisherId, 'ca-pub-1234567890123456');
    assert.equal(next.slots[0].slotId, '8877665544');
    assert.equal(next.slots[0].intervaloCards, 6);
    assert.equal(next.slots[0].maxPorPagina, 3);
  });

  it('flags aggressive density and scores production-ready setup highly', () => {
    const ready = {
      ...DEFAULT_ADSENSE_SETTINGS,
      habilitado: true,
      modoPreviewAdmin: false,
      publisherId: 'ca-pub-1234567890123456',
      slots: [
        {
          ...DEFAULT_ADSENSE_SETTINGS.slots[0],
          ativo: true,
          slotId: '9988776655',
          intervaloCards: 4,
          maxPorPagina: 2,
        },
      ],
    };
    const report = analyzeAdSenseOptimization(ready, 16, 2000);
    assert.equal(report.score, 100);
    assert.equal(report.statusLabel, 'Otimizado');
    assert.ok(report.estimatedMonthlyRevenueBrl.target > report.estimatedMonthlyRevenueBrl.conservative);

    const aggressive = {
      ...ready,
      slots: [{ ...ready.slots[0], intervaloCards: 2 }],
    };
    const aggReport = analyzeAdSenseOptimization(aggressive, 16);
    assert.ok(aggReport.diagnostics.some((d) => d.id === 'density-high'));
  });

  it('reports anti-AdBlock fallback status based on active direct sponsors', () => {
    const withoutFallback = analyzeAdSenseOptimization(
      { ...DEFAULT_ADSENSE_SETTINGS, directSponsors: [] },
      16
    );
    assert.ok(withoutFallback.diagnostics.some((d) => d.id === 'direct-fallback-missing'));

    const withFallback = analyzeAdSenseOptimization(
      {
        ...DEFAULT_ADSENSE_SETTINGS,
        directSponsors: [
          {
            id: 'sp-1',
            nomeAnunciante: 'Seguradora Pesados',
            categoria: 'seguradora',
            titulo: 'Proteção completa para sua frota',
            ctaTexto: 'Cotar',
            destinoUrl: 'https://seguradorapesados.com.br',
            placement: 'all',
            modoExibicao: 'fallback_only',
            prioridade: 1,
            temaCor: 'verde',
            ativo: true,
            impressoes: 0,
            cliques: 0,
          },
        ],
      },
      16
    );
    assert.ok(withFallback.diagnostics.some((d) => d.id === 'direct-fallback-ready'));
  });

  it('tracks Destaque VIP ad-free blindagem in optimization diagnostics', () => {
    const protectedReport = analyzeAdSenseOptimization(
      { ...DEFAULT_ADSENSE_SETTINGS, bloquearAnunciosEmDestaqueVip: true },
      16
    );
    assert.ok(protectedReport.diagnostics.some((d) => d.id === 'vip-protection-active'));

    const unprotectedReport = analyzeAdSenseOptimization(
      { ...DEFAULT_ADSENSE_SETTINGS, bloquearAnunciosEmDestaqueVip: false },
      16
    );
    assert.ok(unprotectedReport.diagnostics.some((d) => d.id === 'vip-protection-disabled'));
  });
});
