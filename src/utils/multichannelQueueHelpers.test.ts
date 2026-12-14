import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMetaAiaCsvFeed,
  buildMetaAiaXmlFeed,
  classifyDistributionOrigin,
  filterActiveFeedTrucks,
  getManualQueueCandidates,
  isSafeHttpUrl,
  resolveManualComposerTarget,
  scopeMultichannelCollectionsForActor,
  validateTruckDistributionEligibility,
} from './multichannelQueueHelpers';
import type { TruckItem } from '../types';
import type { DistributionTaskItem, PaidCampaignConfig } from './multichannelEngine';
import type { DealerXmlFeedConfig } from './dealerXmlFeedParser';

const sampleTrucks: TruckItem[] = [
  {
    id: 'trk-1',
    user_id: 'u-1',
    titulo: 'Scania R450 6x2 Highline & Retarder',
    marca: 'Scania',
    modelo: 'R450 6x2',
    perfil: 'caminhoes',
    ano_fabricacao: 2021,
    ano_modelo: 2022,
    quilometragem: 280000,
    preco: 580000,
    cidade: 'Curitiba',
    estado: 'PR',
    combustivel: 'Diesel',
    cambio: 'Automatizado',
    tracao: '6x2',
    descricao: 'Único dono, revisado na concessionária <completo>.',
    whatsapp: '41999990000',
    status: 'ativo',
    status_publicacao: 'aprovado',
    status_negociacao: 'disponivel',
    vendido: false,
    reservado: false,
    destaque: false,
    verificado: true,
    abaixo_fipe: false,
    views: 10,
    visualizacoes: 10,
    cliques_whatsapp: 2,
    created_at: '2026-12-01T10:00:00.000Z',
    updated_at: '2026-12-01T10:00:00.000Z',
    imagens: [
      { id: 'img-2', image_url: 'https://cdn.example.com/scania-2.jpg', principal: false, ordem: 2 },
      { id: 'img-1', image_url: 'https://cdn.example.com/scania-1.jpg', principal: true, ordem: 1 },
    ],
  },
  {
    id: 'trk-sold',
    user_id: 'u-1',
    titulo: 'Volvo FH 540 Vendido',
    marca: 'Volvo',
    modelo: 'FH 540',
    perfil: 'caminhoes',
    ano_fabricacao: 2020,
    ano_modelo: 2020,
    quilometragem: 310000,
    preco: 620000,
    cidade: 'São Paulo',
    estado: 'SP',
    descricao: 'Já vendido',
    whatsapp: '11999990000',
    status: 'ativo',
    status_publicacao: 'aprovado',
    status_negociacao: 'vendido',
    vendido: true,
    reservado: false,
    destaque: false,
    verificado: true,
    abaixo_fipe: false,
    views: 5,
    visualizacoes: 5,
    cliques_whatsapp: 1,
    created_at: '2026-12-01T10:00:00.000Z',
    updated_at: '2026-12-01T10:00:00.000Z',
    imagens: [{ id: 'img-v', image_url: 'https://cdn.example.com/volvo.jpg', principal: true, ordem: 1 }],
  },
];

function makeTask(overrides: Partial<DistributionTaskItem>): DistributionTaskItem {
  return {
    id: 'task-1',
    idempotencyKey: 'k1',
    truckId: 'trk-1',
    truckTitle: 'Scania R450 6x2',
    truckPrice: 580000,
    truckImageUrl: 'https://cdn.example.com/scania-1.jpg',
    platformId: 'facebook_organic',
    placementId: 'facebook_marketplace',
    status: 'pronto_para_publicar',
    executionMode: 'manual_assistido',
    headline: 'Scania R450 2022',
    description: 'Oferta imperdível Scania R450',
    hashtags: ['#scania'],
    commercialCta: 'Chamar no WhatsApp',
    trackableLink: 'https://caminhoesavenda.com/caminhao/trk-1',
    attempts: 0,
    maxAttempts: 3,
    createdBy: 'admin',
    createdAt: '2026-12-03T10:00:00.000Z',
    updatedAt: '2026-12-03T10:00:00.000Z',
    ...overrides,
  };
}

describe('multichannelQueueHelpers', () => {
  it('validates only safe http/https URLs and rejects javascript/data schemes', () => {
    assert.equal(isSafeHttpUrl('https://www.facebook.com/marketplace/item/123'), true);
    assert.equal(isSafeHttpUrl('http://olx.com.br/anuncio/123'), true);
    assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
    assert.equal(isSafeHttpUrl('data:text/html,<h1>x</h1>'), false);
    assert.equal(isSafeHttpUrl(''), false);
  });

  it('resolves official composer URLs for Facebook Marketplace, OLX, TikTok, ML, WhatsApp and Telegram', () => {
    const fbMkt = resolveManualComposerTarget({
      platformId: 'facebook_organic',
      placementId: 'facebook_marketplace',
    });
    assert.equal(fbMkt.url, 'https://www.facebook.com/marketplace/create/vehicle');

    const olx = resolveManualComposerTarget({
      platformId: 'classificados',
      placementId: 'olx_classificados',
    });
    assert.equal(olx.url, 'https://conta.olx.com.br/anunciar');

    const tiktok = resolveManualComposerTarget({
      platformId: 'video_curto',
      placementId: 'tiktok_video',
    });
    assert.equal(tiktok.url, 'https://www.tiktok.com/tiktokstudio/upload');

    const ml = resolveManualComposerTarget({
      platformId: 'mercado_livre',
      placementId: 'mercado_livre_veiculos',
    });
    assert.equal(ml.url, 'https://www.mercadolivre.com.br/syi/core/list/motors');

    const wa = resolveManualComposerTarget({
      platformId: 'whatsapp',
      placementId: 'whatsapp_comercial',
      description: 'Caminhão pronto',
    });
    assert.ok(wa.url.startsWith('https://api.whatsapp.com/send?text='));

    const tg = resolveManualComposerTarget({
      platformId: 'social_extra',
      placementId: 'telegram_broadcast',
      trackableLink: 'https://caminhoesavenda.com/caminhao/trk-1',
      description: 'Oferta',
    });
    assert.ok(tg.url.startsWith('https://t.me/share/url?'));
  });

  it('prioritizes pending manual tasks and excludes published or paused items', () => {
    const tasks = [
      makeTask({ id: 'pub', status: 'publicado' }),
      makeTask({ id: 'err', status: 'erro_integracao', executionMode: 'api_oficial' }),
      makeTask({ id: 'paused', status: 'pausado' }),
      makeTask({ id: 'ready-manual', status: 'pronto_para_publicar', executionMode: 'manual_assistido' }),
      makeTask({ id: 'ready-api', status: 'pronto_para_publicar', executionMode: 'api_oficial' }),
    ];
    const queue = getManualQueueCandidates(tasks);
    assert.deepEqual(
      queue.map((t) => t.id),
      ['ready-manual', 'ready-api', 'err']
    );
  });

  it('distinguishes API Official publication from Manual Confirmed publication', () => {
    const apiBadge = classifyDistributionOrigin(
      makeTask({ status: 'publicado', executionMode: 'api_oficial' })
    );
    const manualBadge = classifyDistributionOrigin(
      makeTask({ status: 'publicado', executionMode: 'manual_assistido' })
    );
    assert.equal(apiBadge.label, 'Publicado · API Oficial');
    assert.equal(manualBadge.label, 'Publicado · Manual Confirmado');
  });

  it('auto-delists sold trucks and properly escapes XML in Meta AIA feed', () => {
    const active = filterActiveFeedTrucks(sampleTrucks);
    assert.equal(active.length, 1);
    assert.equal(active[0].id, 'trk-1');

    const xml = buildMetaAiaXmlFeed(sampleTrucks, 'https://caminhoesavenda.com');
    assert.ok(xml.includes('<vehicle_id>trk-1</vehicle_id>'));
    assert.ok(!xml.includes('trk-sold'), 'Sold trucks must never appear in Meta AIA feed');
    assert.ok(xml.includes('Scania R450 6x2 Highline &amp; Retarder'));
    assert.ok(xml.includes('&lt;completo&gt;'));
    assert.ok(xml.includes('<price>580000 BRL</price>'));

    const csv = buildMetaAiaCsvFeed(sampleTrucks, 'https://caminhoesavenda.com');
    const lines = csv.trim().split('\n');
    assert.equal(lines.length, 2);
    assert.ok(lines[1].includes('580000 BRL'));
  });

  it('enforces truck ownership and stock eligibility before multichannel distribution', () => {
    const approvedOwn = sampleTrucks[0];
    const soldOwn = sampleTrucks[1];
    const pendingOwn: TruckItem = { ...approvedOwn, id: 'trk-pending', status_publicacao: 'pendente' };
    const reservedOwn: TruckItem = { ...approvedOwn, id: 'trk-reserved', reservado: true };

    assert.deepEqual(
      validateTruckDistributionEligibility(approvedOwn, { uid: 'u-1', role: 'revenda' }),
      { ok: true }
    );
    assert.deepEqual(
      validateTruckDistributionEligibility(approvedOwn, { uid: 'admin-1', role: 'admin' }),
      { ok: true }
    );

    const missingRes = validateTruckDistributionEligibility(undefined, { uid: 'u-1', role: 'revenda' });
    assert.equal(missingRes.ok, false);
    if (!missingRes.ok) assert.equal(missingRes.statusCode, 404);

    const foreignRes = validateTruckDistributionEligibility(approvedOwn, { uid: 'u-2', role: 'revenda' });
    assert.equal(foreignRes.ok, false);
    if (!foreignRes.ok) assert.equal(foreignRes.statusCode, 403);

    const soldRes = validateTruckDistributionEligibility(soldOwn, { uid: 'u-1', role: 'revenda' });
    assert.equal(soldRes.ok, false);
    if (!soldRes.ok) assert.equal(soldRes.statusCode, 422);

    const pendingRes = validateTruckDistributionEligibility(pendingOwn, { uid: 'admin-1', role: 'admin' });
    assert.equal(pendingRes.ok, false);
    if (!pendingRes.ok) assert.equal(pendingRes.statusCode, 422);

    const reservedRes = validateTruckDistributionEligibility(reservedOwn, { uid: 'u-1', role: 'revenda' });
    assert.equal(reservedRes.ok, false);
    if (!reservedRes.ok) assert.equal(reservedRes.statusCode, 422);
  });

  it('isolates multichannel state, logs, paid campaigns, XML feeds, and attribution per non-admin account', () => {
    const storeInput = {
      distributions: [
        makeTask({ id: 'd-u1', createdBy: 'u-1', truckId: 'trk-1' }),
        makeTask({ id: 'd-u2', createdBy: 'u-2', truckId: 'trk-2' }),
      ],
      logs: [
        {
          id: 'l1',
          timestamp: '2026-12-13T10:00:00.000Z',
          actorId: 'u-1',
          actorRole: 'revenda',
          platformId: 'whatsapp' as const,
          action: 'enqueue_distribution' as const,
          targetId: 'd-u1',
          status: 'ok' as const,
          message: 'u1 log',
        },
        {
          id: 'l2',
          timestamp: '2026-12-13T10:01:00.000Z',
          actorId: 'u-2',
          actorRole: 'revenda',
          platformId: 'whatsapp' as const,
          action: 'enqueue_distribution' as const,
          targetId: 'd-u2',
          status: 'ok' as const,
          message: 'u2 log',
        },
      ],
      paidCampaigns: [
        {
          id: 'pc-1',
          idempotencyKey: 'pk-1',
          truckId: 'trk-1',
          truckTitle: 'Scania R450',
          platformId: 'meta_ads',
          campaignName: 'Meta Campanha',
          status: 'pronto_para_publicar',
          executionMode: 'manual_assistido',
        } as unknown as PaidCampaignConfig,
      ],
      xmlFeeds: [
        {
          id: 'xf-1',
          name: 'Feed Revenda X',
          url: 'https://example.com/feed.xml',
          dealerName: 'Revenda X',
          defaultWhatsapp: '41999990000',
          active: true,
        } as unknown as DealerXmlFeedConfig,
      ],
      xmlSyncedCount: 12,
      xmlScheduler: {
        enabled: true,
        intervalMinutes: 60 as const,
        updatedAt: '2026-12-13T10:00:00.000Z',
      },
      channelEvents: [
        {
          id: 'ev-1',
          timestamp: '2026-12-13T10:00:00.000Z',
          eventType: 'whatsapp_click' as const,
          utmSource: 'facebook',
          utmMedium: 'social',
          utmCampaign: 'oferta',
          truckId: 'trk-1',
          path: '/caminhao/trk-1',
        },
        {
          id: 'ev-2',
          timestamp: '2026-12-13T10:01:00.000Z',
          eventType: 'whatsapp_click' as const,
          utmSource: 'instagram',
          utmMedium: 'social',
          utmCampaign: 'oferta',
          truckId: 'trk-2',
          path: '/caminhao/trk-2',
        },
      ],
    };

    const dealerScoped = scopeMultichannelCollectionsForActor(
      storeInput,
      { uid: 'u-1', role: 'revenda' },
      new Set(['trk-1'])
    );
    assert.deepEqual(
      dealerScoped.distributions.map((d) => d.id),
      ['d-u1']
    );
    assert.deepEqual(
      dealerScoped.logs.map((l) => l.id),
      ['l1']
    );
    assert.equal(dealerScoped.paidCampaigns.length, 0);
    assert.equal(dealerScoped.xmlFeeds.length, 0);
    assert.equal(dealerScoped.xmlSyncedCount, 0);
    assert.equal(dealerScoped.xmlScheduler.enabled, false);
    assert.deepEqual(
      dealerScoped.channelEvents.map((e) => e.id),
      ['ev-1']
    );

    const adminScoped = scopeMultichannelCollectionsForActor(storeInput, {
      uid: 'admin-1',
      role: 'admin',
    });
    assert.equal(adminScoped.distributions.length, 2);
    assert.equal(adminScoped.logs.length, 2);
    assert.equal(adminScoped.paidCampaigns.length, 1);
    assert.equal(adminScoped.xmlFeeds.length, 1);
    assert.equal(adminScoped.xmlSyncedCount, 12);
    assert.equal(adminScoped.channelEvents.length, 2);
  });
});
