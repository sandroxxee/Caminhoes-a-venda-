import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ADSENSE_SETTINGS,
  buildAdSenseScriptUrl,
  buildListingsFeedWithAds,
  canRenderSlot,
  classifyDestinationUrl,
  generateAdsTxtSnippet,
  getActiveSlotsByPlacement,
  isTruckVipAdFree,
  isValidAdSlotId,
  isValidPublisherId,
  isWhatsAppGroupUrl,
  isWhatsAppUrl,
  normalizePublisherId,
  selectDirectSponsorForSlot,
  validateAdSenseSettings,
  validateDirectSponsorBanner,
} from './adSenseSlots';

describe('adSenseSlots utilities', () => {
  it('normalizes and validates official Google AdSense Publisher IDs', () => {
    assert.equal(normalizePublisherId('1234567890123456'), 'ca-pub-1234567890123456');
    assert.equal(normalizePublisherId('pub-1234567890123456'), 'ca-pub-1234567890123456');
    assert.equal(normalizePublisherId('CA-PUB-1234567890123456'), 'ca-pub-1234567890123456');

    assert.equal(isValidPublisherId('ca-pub-1234567890123456'), true);
    assert.equal(isValidPublisherId('ca-pub-123'), false);
    assert.equal(isValidPublisherId('javascript:alert(1)'), false);
  });

  it('validates numeric AdSense slot IDs and builds safe script/ads.txt outputs', () => {
    assert.equal(isValidAdSlotId('1234567890'), true);
    assert.equal(isValidAdSlotId('12345'), false);
    assert.equal(isValidAdSlotId('abc1234567'), false);

    assert.equal(
      buildAdSenseScriptUrl('ca-pub-1234567890123456'),
      'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1234567890123456'
    );
    assert.equal(buildAdSenseScriptUrl('invalid'), null);
    assert.equal(
      generateAdsTxtSnippet('ca-pub-1234567890123456'),
      'google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0'
    );
  });

  it('rejects live activation without a valid Publisher ID or active direct sponsor when preview mode is off', () => {
    const res = validateAdSenseSettings({
      ...DEFAULT_ADSENSE_SETTINGS,
      habilitado: true,
      modoPreviewAdmin: false,
      publisherId: '',
      directSponsors: [],
    });
    assert.equal(res.ok, false);
  });

  it('interleaves in-feed ad slots every N cards respecting maxPorPagina', () => {
    const mockItems = Array.from({ length: 10 }, (_, idx) => ({ id: `truck-${idx + 1}` }));
    const settings = {
      ...DEFAULT_ADSENSE_SETTINGS,
      habilitado: true,
      modoPreviewAdmin: true,
      publisherId: 'ca-pub-1234567890123456',
      slots: [
        {
          id: 'slot-1',
          nome: 'In-Feed Principal',
          slotId: '9876543210',
          placement: 'listings_in_feed' as const,
          formato: 'auto' as const,
          fullWidthResponsive: true,
          ativo: true,
          ordem: 1,
          intervaloCards: 3,
          maxPorPagina: 2,
          rotuloPatrocinado: 'Publicidade',
        },
      ],
    };

    const feed = buildListingsFeedWithAds(mockItems, settings);
    const adPositions = feed
      .map((entry, idx) => (entry.type === 'ad' ? idx : -1))
      .filter((idx) => idx >= 0);

    // After 3rd item (index 3) and after 6th item (index 7); 3rd slot capped by maxPorPagina=2
    assert.deepEqual(adPositions, [3, 7]);
    assert.equal(feed.filter((e) => e.type === 'item').length, 10);
  });

  it('returns plain items when AdSense is disabled', () => {
    const mockItems = [{ id: 't1' }, { id: 't2' }, { id: 't3' }, { id: 't4' }];
    const feed = buildListingsFeedWithAds(mockItems, {
      ...DEFAULT_ADSENSE_SETTINGS,
      habilitado: false,
    });
    assert.equal(feed.length, 4);
    assert.equal(feed.every((entry) => entry.type === 'item'), true);
  });

  it('validates direct sponsor banners and blocks dangerous or private URLs', () => {
    const valid = validateDirectSponsorBanner({
      id: 'sp-seguro',
      nomeAnunciante: 'Seguro Pesados Brasil',
      categoria: 'seguradora',
      titulo: 'Seguro completo para cavalos mecânicos em todo Brasil',
      ctaTexto: 'Cotar Agora',
      destinoUrl: 'seguropesados.com.br/cotacao',
      placement: 'listings_in_feed',
      modoExibicao: 'fallback_only',
      prioridade: 1,
      temaCor: 'verde',
      ativo: true,
      dataInicio: '2026-01-01',
      dataFim: '2026-12-31',
    });
    assert.equal(valid.ok, true);
    if (valid.ok) {
      assert.equal(valid.value.destinoUrl, 'https://seguropesados.com.br/cotacao');
    }

    const xssAttempt = validateDirectSponsorBanner({
      nomeAnunciante: 'Malicioso',
      titulo: 'Banner com protocolo bloqueado',
      destinoUrl: 'javascript:alert(1)',
      ativo: true,
    });
    assert.equal(xssAttempt.ok, false);

    const localhostAttempt = validateDirectSponsorBanner({
      nomeAnunciante: 'Local',
      titulo: 'Banner apontando para rede interna',
      destinoUrl: 'http://127.0.0.1:8080/admin',
      ativo: true,
    });
    assert.equal(localhostAttempt.ok, false);

    const badDateRange = validateDirectSponsorBanner({
      nomeAnunciante: 'Consórcio Norte',
      titulo: 'Consórcio com carta de R$ 500 mil',
      destinoUrl: '/financiamento',
      dataInicio: '2026-10-15',
      dataFim: '2026-10-01',
      ativo: true,
    });
    assert.equal(badDateRange.ok, false);
  });

  it('rotates scheduled direct sponsors by priority and enables slot rendering without AdSense IDs', () => {
    const settings = {
      ...DEFAULT_ADSENSE_SETTINGS,
      habilitado: true,
      modoPreviewAdmin: false,
      publisherId: '',
      directSponsors: [
        {
          id: 'sp-2',
          nomeAnunciante: 'Consórcio Rodoviário',
          categoria: 'consorcio' as const,
          titulo: 'Cartas de crédito sem juros para frotistas',
          ctaTexto: 'Simular',
          destinoUrl: 'https://consorciorodoviario.com.br',
          placement: 'all' as const,
          modoExibicao: 'fallback_only' as const,
          prioridade: 2,
          temaCor: 'dourado' as const,
          ativo: true,
          impressoes: 0,
          cliques: 0,
        },
        {
          id: 'sp-1',
          nomeAnunciante: 'Banco Pesados',
          categoria: 'financiadora' as const,
          titulo: 'Financiamento com aprovação em 24h',
          ctaTexto: 'Aprovar',
          destinoUrl: '/financiamento',
          placement: 'listings_in_feed' as const,
          modoExibicao: 'fallback_only' as const,
          prioridade: 1,
          temaCor: 'azul' as const,
          ativo: true,
          dataInicio: '2026-01-01',
          dataFim: '2026-12-31',
          impressoes: 0,
          cliques: 0,
        },
        {
          id: 'sp-expired',
          nomeAnunciante: 'Campanha Encerrada',
          categoria: 'revenda' as const,
          titulo: 'Oferta antiga já encerrada',
          ctaTexto: 'Ver',
          destinoUrl: '/caminhoes',
          placement: 'all' as const,
          modoExibicao: 'fallback_only' as const,
          prioridade: 1,
          temaCor: 'escuro' as const,
          ativo: true,
          dataInicio: '2020-01-01',
          dataFim: '2020-02-01',
          impressoes: 0,
          cliques: 0,
        },
      ],
    };

    // Validation accepts live activation without Publisher ID because active sponsors exist
    const validated = validateAdSenseSettings(settings);
    assert.equal(validated.ok, true);

    // Slot renders even without publisherId/slotId when an active direct sponsor matches
    assert.equal(canRenderSlot(settings.slots[0], settings), true);

    const refDate = new Date('2026-06-15T12:00:00Z');
    const first = selectDirectSponsorForSlot(settings, 'listings_in_feed', 1, 'fallback_only', refDate);
    const second = selectDirectSponsorForSlot(settings, 'listings_in_feed', 2, 'fallback_only', refDate);
    const third = selectDirectSponsorForSlot(settings, 'listings_in_feed', 3, 'fallback_only', refDate);

    assert.equal(first?.id, 'sp-1');
    assert.equal(second?.id, 'sp-2');
    assert.equal(third?.id, 'sp-1');
  });

  it('matches category and price-range segmented banners with specificity priority', () => {
    const invalidRange = validateDirectSponsorBanner({
      nomeAnunciante: 'Banco Teste',
      titulo: 'Oferta com faixa invertida',
      destinoUrl: '/financiamento',
      precoMin: 500000,
      precoMax: 200000,
      ativo: true,
    });
    assert.equal(invalidRange.ok, false);

    const settings = {
      ...DEFAULT_ADSENSE_SETTINGS,
      habilitado: true,
      modoPreviewAdmin: false,
      publisherId: '',
      directSponsors: [
        {
          id: 'sp-generic',
          nomeAnunciante: 'Parceiro Geral',
          categoria: 'financiadora' as const,
          titulo: 'Financiamento para todos os veículos',
          ctaTexto: 'Simular',
          destinoUrl: '/financiamento',
          placement: 'all' as const,
          modoExibicao: 'fallback_only' as const,
          prioridade: 1,
          temaCor: 'azul' as const,
          ativo: true,
          categoriasAlvo: [],
          impressoes: 0,
          cliques: 0,
        },
        {
          id: 'sp-carretas',
          nomeAnunciante: 'Seguradora Carretas',
          categoria: 'seguradora' as const,
          titulo: 'Seguro exclusivo para Bitrem e Rodotrem',
          ctaTexto: 'Cotar',
          destinoUrl: 'https://segurocarretas.com.br',
          placement: 'all' as const,
          modoExibicao: 'fallback_only' as const,
          prioridade: 5,
          temaCor: 'verde' as const,
          ativo: true,
          categoriasAlvo: ['carretas' as const],
          impressoes: 0,
          cliques: 0,
        },
        {
          id: 'sp-maquinas-premium',
          nomeAnunciante: 'Consórcio Linha Amarela',
          categoria: 'consorcio' as const,
          titulo: 'Crédito para Escavadeiras e Máquinas acima de R$ 400 mil',
          ctaTexto: 'Simular',
          destinoUrl: 'https://consorciomaquinas.com.br',
          placement: 'all' as const,
          modoExibicao: 'fallback_only' as const,
          prioridade: 5,
          temaCor: 'dourado' as const,
          ativo: true,
          categoriasAlvo: ['maquinas' as const],
          precoMin: 400000,
          impressoes: 0,
          cliques: 0,
        },
      ],
    };

    const refDate = new Date('2026-06-15T12:00:00Z');

    // Filtering Carretas prioritizes Carreta-specific banner over generic (even with lower priority number)
    const carretaPick = selectDirectSponsorForSlot(
      settings,
      'listings_in_feed',
      1,
      'fallback_only',
      refDate,
      { categoria: 'carretas' }
    );
    assert.equal(carretaPick?.id, 'sp-carretas');

    // Filtering Máquinas with high ticket (>= 400k) prioritizes Máquinas Premium banner
    const maquinasHighPick = selectDirectSponsorForSlot(
      settings,
      'listings_in_feed',
      1,
      'fallback_only',
      refDate,
      { categoria: 'maquinas', precoMinFiltro: 450000 }
    );
    assert.equal(maquinasHighPick?.id, 'sp-maquinas-premium');

    // Filtering Máquinas with low ticket (<= 250k) falls back to generic (excludes 400k+ banner)
    const maquinasLowPick = selectDirectSponsorForSlot(
      settings,
      'listings_in_feed',
      1,
      'fallback_only',
      refDate,
      { categoria: 'maquinas', precoMaxFiltro: 250000 }
    );
    assert.equal(maquinasLowPick?.id, 'sp-generic');
  });

  it('automatically blocks all slots and sponsors on Destaque VIP listings when protection is enabled', () => {
    const vipTruck = { destaque: true, user_id: 'user-1' };
    const standardTruck = { destaque: false, user_id: 'user-2' };
    const vipPlanOwnerTruck = { destaque: false, user_id: 'user-vip-3' };

    assert.equal(isTruckVipAdFree(vipTruck, []), true);
    assert.equal(isTruckVipAdFree(standardTruck, []), false);
    assert.equal(isTruckVipAdFree(vipPlanOwnerTruck, ['user-vip-3']), true);

    const settings = {
      ...DEFAULT_ADSENSE_SETTINGS,
      habilitado: true,
      modoPreviewAdmin: true,
      bloquearAnunciosEmDestaqueVip: true,
    };

    // Standard listing receives detail slot
    const standardSlots = getActiveSlotsByPlacement(settings, 'listing_detail', {
      categoria: 'caminhoes',
      precoReferencia: 320000,
      isVipAdFree: false,
    });
    assert.equal(standardSlots.length > 0, true);

    // Destaque VIP listing gets ZERO slots and ZERO feed ads
    const vipSlots = getActiveSlotsByPlacement(settings, 'listing_detail', {
      categoria: 'caminhoes',
      precoReferencia: 320000,
      isVipAdFree: true,
    });
    assert.equal(vipSlots.length, 0);

    const mockItems = Array.from({ length: 8 }, (_, idx) => ({ id: `t-${idx + 1}` }));
    const vipFeed = buildListingsFeedWithAds(mockItems, settings, { isVipAdFree: true });
    assert.equal(vipFeed.every((entry) => entry.type === 'item'), true);
  });

  it('validates pure image banners ("apenas_imagem") and WhatsApp group / external site links', () => {
    // 1. Pure image banner with NO link (display only)
    const pureImageNoLink = validateDirectSponsorBanner({
      nomeAnunciante: 'Banner Institucional',
      imagemUrl: '/assets/banners/anuncie_aqui_frotas.jpg',
      tipoConteudo: 'apenas_imagem',
      destinoUrl: '',
      ativo: true,
    });
    assert.equal(pureImageNoLink.ok, true);
    if (pureImageNoLink.ok) {
      assert.equal(pureImageNoLink.value.tipoConteudo, 'apenas_imagem');
      assert.equal(pureImageNoLink.value.destinoUrl, '');
      assert.equal(pureImageNoLink.value.titulo, 'Banner Institucional');
    }

    // 2. Pure image banner requiring an image
    const pureImageMissingUrl = validateDirectSponsorBanner({
      nomeAnunciante: 'Sem Imagem',
      tipoConteudo: 'apenas_imagem',
      ativo: true,
    });
    assert.equal(pureImageMissingUrl.ok, false);

    // 3. WhatsApp group link
    const waGroupBanner = validateDirectSponsorBanner({
      nomeAnunciante: 'Grupo de Ofertas VIP',
      titulo: 'Receba caminhões com preço de repasse',
      destinoUrl: 'chat.whatsapp.com/GHY789ExemploGrupo',
      tipoConteudo: 'card_texto',
      ativo: true,
    });
    assert.equal(waGroupBanner.ok, true);
    if (waGroupBanner.ok) {
      assert.equal(
        waGroupBanner.value.destinoUrl,
        'https://chat.whatsapp.com/GHY789ExemploGrupo'
      );
      assert.equal(isWhatsAppUrl(waGroupBanner.value.destinoUrl), true);
      assert.equal(isWhatsAppGroupUrl(waGroupBanner.value.destinoUrl), true);
      assert.equal(classifyDestinationUrl(waGroupBanner.value.destinoUrl), 'whatsapp_group');
    }

    // 4. WhatsApp direct link (wa.me)
    const waDirectUrl = 'https://wa.me/5511999999999?text=Ola';
    assert.equal(isWhatsAppUrl(waDirectUrl), true);
    assert.equal(isWhatsAppGroupUrl(waDirectUrl), false);
    assert.equal(classifyDestinationUrl(waDirectUrl), 'whatsapp_direct');

    // 5. External site link
    const externalUrl = 'https://lojadocaminhoneiro.com.br/pecas';
    assert.equal(isWhatsAppUrl(externalUrl), false);
    assert.equal(classifyDestinationUrl(externalUrl), 'external');

    // 6. Internal portal route
    const internalUrl = '/caminhoes?categoria=carretas';
    assert.equal(classifyDestinationUrl(internalUrl), 'internal');

    // 7. Empty destination
    assert.equal(classifyDestinationUrl(''), 'none');
  });
});
