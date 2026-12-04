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
} from './multichannelQueueHelpers';
import type { TruckItem } from '../types';
import type { DistributionTaskItem } from './multichannelEngine';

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
});
