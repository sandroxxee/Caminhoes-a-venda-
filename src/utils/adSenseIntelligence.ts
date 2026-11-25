import type { AdSenseSettings, AdSenseSlotConfig } from '../types';
import {
  buildListingsFeedWithAds,
  isValidAdSlotId,
  isValidPublisherId,
  normalizePublisherId,
} from './adSenseSlots';

export interface AdSenseDiagnosticItem {
  id: string;
  level: 'ok' | 'warning' | 'action';
  title: string;
  detail: string;
}

export interface AdSenseOptimizationReport {
  score: number;
  statusLabel: 'Otimizado' | 'Ajuste Recomendado' | 'Configuração Pendente';
  recommendedInterval: number;
  recommendedMaxPerPage: number;
  adDensityPercent: number;
  estimatedMonthlyRevenueBrl: {
    conservative: number;
    target: number;
  };
  diagnostics: AdSenseDiagnosticItem[];
}

/**
 * Computes the ideal in-feed ad cadence based on real inventory size
 * to stay compliant with Google Better Ads Standards (~15%–20% ad ratio).
 */
export function computeRecommendedCadence(catalogSize: number): {
  intervaloCards: number;
  maxPorPagina: number;
  rationale: string;
} {
  const safeCount = Math.max(0, Math.floor(catalogSize));
  if (safeCount <= 8) {
    return {
      intervaloCards: 4,
      maxPorPagina: 1,
      rationale: 'Estoque compacto: 1 banner a cada 4 veículos preserva a conversão sem poluir a tela.',
    };
  }
  if (safeCount <= 20) {
    return {
      intervaloCards: 4,
      maxPorPagina: 2,
      rationale: 'Estoque médio: 1 banner a cada 4 veículos (máx. 2 por página) equilibra RPM e leitura.',
    };
  }
  return {
    intervaloCards: 6,
    maxPorPagina: 3,
    rationale: 'Estoque amplo: 1 banner a cada 6 veículos (máx. 3 por página) maximiza viewability com rolagem limpa.',
  };
}

/**
 * Produces a 1-click optimized AdSense configuration preserving the admin's
 * Publisher ID and existing numeric Slot IDs while applying optimal cadence & UX defaults.
 */
export function computeRecommendedAdSenseSettings(
  current: AdSenseSettings,
  catalogSize: number
): AdSenseSettings {
  const normalizedPub = normalizePublisherId(current.publisherId);
  const { intervaloCards, maxPorPagina } = computeRecommendedCadence(catalogSize);

  const hasInFeed = current.slots.some((s) => s.placement === 'listings_in_feed');
  const updatedSlots: AdSenseSlotConfig[] = current.slots.map((slot) => {
    if (slot.placement === 'listings_in_feed') {
      return {
        ...slot,
        ativo: true,
        fullWidthResponsive: true,
        intervaloCards,
        maxPorPagina,
        rotuloPatrocinado: slot.rotuloPatrocinado || 'Publicidade',
        updated_at: new Date().toISOString(),
      };
    }
    return {
      ...slot,
      fullWidthResponsive: true,
      maxPorPagina: Math.min(slot.maxPorPagina || 1, 1),
      updated_at: new Date().toISOString(),
    };
  });

  if (!hasInFeed) {
    updatedSlots.unshift({
      id: 'slot-infeed-principal',
      nome: 'Banner In-Feed Catálogo',
      slotId: '',
      placement: 'listings_in_feed',
      formato: 'auto',
      layoutKey: '',
      fullWidthResponsive: true,
      ativo: true,
      ordem: 1,
      intervaloCards,
      maxPorPagina,
      rotuloPatrocinado: 'Publicidade',
      updated_at: new Date().toISOString(),
    });
  }

  return {
    ...current,
    publisherId: normalizedPub,
    habilitado: true,
    // Keep preview mode active automatically if live IDs are not filled yet
    modoPreviewAdmin:
      isValidPublisherId(normalizedPub) &&
      updatedSlots.some((s) => s.ativo && isValidAdSlotId(s.slotId))
        ? current.modoPreviewAdmin
        : true,
    respeitarCookies: current.respeitarCookies,
    slots: updatedSlots,
    updated_at: new Date().toISOString(),
  };
}

/**
 * Analyzes the current AdSense setup against real catalog size, UX density,
 * LGPD compliance, and script readiness.
 */
export function analyzeAdSenseOptimization(
  settings: AdSenseSettings,
  catalogSize: number,
  dailyPageviews = 1500
): AdSenseOptimizationReport {
  const normalizedPub = normalizePublisherId(settings.publisherId);
  const pubValid = isValidPublisherId(normalizedPub);
  const activeSlots = settings.slots.filter((s) => s.ativo);
  const activeInFeed = activeSlots.filter((s) => s.placement === 'listings_in_feed');
  const activeWithValidSlotId = activeSlots.filter((s) => isValidAdSlotId(s.slotId));

  const cadence = computeRecommendedCadence(catalogSize);
  const sampleSize = Math.max(4, Math.min(12, catalogSize || 12));
  const simulated = buildListingsFeedWithAds(
    Array.from({ length: sampleSize }, (_, idx) => ({ id: `t-${idx + 1}` })),
    { ...settings, publisherId: normalizedPub }
  );
  const adsInSample = simulated.filter((e) => e.type === 'ad').length;
  const adDensityPercent =
    simulated.length > 0 ? Math.round((adsInSample / simulated.length) * 100) : 0;

  let score = 0;
  const diagnostics: AdSenseDiagnosticItem[] = [];

  if (pubValid) {
    score += 30;
    diagnostics.push({
      id: 'pub-valid',
      level: 'ok',
      title: 'Publisher ID oficial validado',
      detail: `Script assíncrono pronto para ${normalizedPub} e publicação automática em /ads.txt.`,
    });
  } else {
    diagnostics.push({
      id: 'pub-missing',
      level: 'action',
      title: 'Informe seu Publisher ID (ca-pub-...)',
      detail: 'Sem o Publisher ID válido, o Google AdSense não consegue autenticar o domínio nem preencher anúncios reais.',
    });
  }

  if (settings.habilitado && activeInFeed.length > 0) {
    score += 25;
    diagnostics.push({
      id: 'infeed-active',
      level: 'ok',
      title: `${activeInFeed.length} slot(s) In-Feed ativo(s) nas listagens`,
      detail: 'Banners intercalados automaticamente com carregamento lazy via IntersectionObserver para maior viewability.',
    });
  } else {
    diagnostics.push({
      id: 'infeed-inactive',
      level: 'action',
      title: 'Ative ao menos 1 slot In-Feed',
      detail: 'Listagens de caminhões têm o maior tempo de permanência e geram o melhor RPM do portal.',
    });
  }

  if (activeSlots.length > 0 && activeWithValidSlotId.length === activeSlots.length) {
    score += 20;
  } else if (activeSlots.length > 0) {
    score += 8;
    diagnostics.push({
      id: 'slot-ids-pending',
      level: 'warning',
      title: `${activeSlots.length - activeWithValidSlotId.length} slot(s) ativo(s) sem ID numérico`,
      detail: 'Preencha o data-ad-slot (6 a 15 dígitos) gerado no painel do Google AdSense para sair do modo prévia.',
    });
  }

  const primaryInterval = activeInFeed[0]?.intervaloCards ?? cadence.intervaloCards;
  if (primaryInterval < 3 && activeInFeed.length > 0) {
    diagnostics.push({
      id: 'density-high',
      level: 'warning',
      title: 'Frequência de banners muito agressiva',
      detail: `Intervalo atual de ${primaryInterval} cards pode reduzir cliques nos caminhões. Recomendado: a cada ${cadence.intervaloCards} cards.`,
    });
  } else {
    score += 15;
  }

  if (settings.habilitado && settings.modoPreviewAdmin && pubValid && activeWithValidSlotId.length > 0) {
    diagnostics.push({
      id: 'preview-still-on',
      level: 'warning',
      title: 'Modo Prévia (data-adtest) ainda ativo',
      detail: 'Seus IDs reais já estão preenchidos. Desative o Modo Prévia quando quiser iniciar a monetização em produção.',
    });
  } else if (settings.habilitado && !settings.modoPreviewAdmin && pubValid) {
    score += 10;
  }

  const activeDirectSponsors = (settings.directSponsors || []).filter((s) => s.ativo);
  if (activeDirectSponsors.length > 0) {
    diagnostics.push({
      id: 'direct-fallback-ready',
      level: 'ok',
      title: `Proteção anti-AdBlock ativa (${activeDirectSponsors.length} patrocinador${activeDirectSponsors.length > 1 ? 'es' : ''})`,
      detail: 'Quando o AdSense não preencher ou o visitante usar bloqueador, seus banners de parceiros assumem o slot automaticamente.',
    });
  } else {
    diagnostics.push({
      id: 'direct-fallback-missing',
      level: 'action',
      title: 'Cadastre um Patrocinador Direto como fallback',
      detail: 'Adicione banners próprios (financiadoras, consórcios, seguradoras ou revendas) para monetizar 100% dos espaços mesmo com AdBlock.',
    });
  }

  const segmentedCount =
    activeDirectSponsors.filter(
      (s) =>
        (s.categoriasAlvo && s.categoriasAlvo.length > 0) ||
        Boolean(s.precoMin) ||
        Boolean(s.precoMax)
    ).length +
    activeSlots.filter(
      (s) =>
        (s.categoriasAlvo && s.categoriasAlvo.length > 0) ||
        Boolean(s.precoMin) ||
        Boolean(s.precoMax)
    ).length;

  if (settings.bloquearAnunciosEmDestaqueVip !== false) {
    diagnostics.push({
      id: 'vip-protection-active',
      level: 'ok',
      title:
        segmentedCount > 0
          ? `Blindagem Destaque VIP ativa · ${segmentedCount} regra(s) de segmentação`
          : 'Blindagem Destaque VIP ativa (sem concorrência)',
      detail:
        segmentedCount > 0
          ? 'Anúncios Destaque VIP ficam 100% livres de banners e seus filtros por categoria/preço entregam ofertas sob medida.'
          : 'Anúncios Destaque VIP ficam livres de banners concorrentes. Dica: segmente patrocinadores por Carretas, Caminhões ou Máquinas para aumentar o CTR.',
    });
  } else {
    diagnostics.push({
      id: 'vip-protection-disabled',
      level: 'warning',
      title: 'Bloqueio de banners em Destaque VIP desativado',
      detail: 'Ative a blindagem VIP para valorizar os planos pagos garantindo páginas sem anúncios concorrentes.',
    });
  }

  // Transparent heavy-vehicle Brazil RPM estimate (R$ 9 conservative -> R$ 19 target per 1,000 pageviews)
  const monthlyPageviews = Math.max(100, dailyPageviews) * 30;
  const activeSlotFactor = Math.min(1.35, 0.75 + Math.max(1, adsInSample) * 0.2);
  const conservative = Math.round((monthlyPageviews / 1000) * 9 * activeSlotFactor);
  const target = Math.round((monthlyPageviews / 1000) * 19 * activeSlotFactor);

  const clampedScore = Math.min(100, Math.max(0, score));
  const statusLabel =
    clampedScore >= 80
      ? 'Otimizado'
      : clampedScore >= 45
        ? 'Ajuste Recomendado'
        : 'Configuração Pendente';

  return {
    score: clampedScore,
    statusLabel,
    recommendedInterval: cadence.intervaloCards,
    recommendedMaxPerPage: cadence.maxPorPagina,
    adDensityPercent,
    estimatedMonthlyRevenueBrl: { conservative, target },
    diagnostics,
  };
}
