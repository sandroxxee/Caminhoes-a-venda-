import type { ListingReportItem, TruckItem, UserProfile } from '../types';
import {
  detectDuplicateListing,
  evaluateListingAutoQuality,
  getEffectiveCatalogSortTimestamp,
  getPrimaryImageFingerprint,
  isEligibleForSevenDayRepublish,
  isUnrealisticPriceBelowFipe,
  type DuplicateDetectionResult,
} from './listingQualityAndDuplicate';
import { cleanSpecString } from './truckEdit';

export type QualityBand = 'excelente' | 'boa' | 'melhorias' | 'insuficiente';

export interface QualityScoreReport {
  score: number; // 0..100
  band: QualityBand;
  bandLabel: string;
  suggestions: string[];
  criticalIssues: string[];
  duplicatePhotosInGallery: number;
  photoVarietyCount: number;
}

export type SellerTrustTier =
  | 'confiavel'
  | 'observacao'
  | 'necessita_validacao'
  | 'com_restricoes';

export interface SellerTrustProfile {
  userId: string;
  nome: string;
  email: string;
  role: string;
  trustScore: number; // 0..100 (internal admin only)
  tier: SellerTrustTier;
  tierLabel: string;
  cadastroConferido: boolean;
  cadastroPerfil?: string;
  totalListings: number;
  approvedListings: number;
  rejectedListings: number;
  confirmedReportsCount: number;
  duplicateFlagsCount: number;
  unrealisticPriceCount: number;
  spamEventsCount: number;
  reasons: string[];
}

export type PriceClassification =
  | 'possivel_oportunidade'
  | 'preco_competitivo'
  | 'acima_referencias'
  | 'preco_suspeito'
  | 'sem_referencia_suficiente';

export interface PriceIntelligenceReport {
  classification: PriceClassification;
  classificationLabel: string;
  originLabel: string;
  listingPrice: number;
  fipePrice?: number;
  fipeDeltaPercent?: number;
  platformSampleCount: number;
  platformAvgPrice?: number;
  platformMinPrice?: number;
  platformMaxPrice?: number;
  platformDeltaPercent?: number;
}

export interface MonitoringFinding {
  listingId: string;
  listingTitulo: string;
  ownerUserId: string;
  daysSinceUpdate: number;
  daysSinceConfirmation?: number;
  reasons: string[];
  suggestedAction: 'solicitar_confirmacao' | 'reduzir_prioridade' | 'suspender_temporariamente';
  alreadyNotified: boolean;
  downgraded: boolean;
  suspended: boolean;
}

export interface RenewalHistoryEntry {
  id: string;
  listing_id: string;
  listing_titulo: string;
  user_id: string;
  republish_count: number;
  renewed_at: string;
  source: 'scheduled' | 'manual_admin' | 'boot_sweep';
}

export interface SpamEventEntry {
  id: string;
  actor_key: string;
  user_id?: string;
  reason: string;
  listing_titulo?: string;
  created_at: string;
}

export interface IntelligenceConfig {
  autoRejectEnabled: boolean;
  autoRejectMinScore: number;
  autoRejectRequireCriticalIssues: boolean;
  autoPauseReportsEnabled: boolean;
  monitoringStaleDays: number;
  monitoringDowngradeGraceDays: number;
  autoDowngradeUnconfirmed: boolean;
  autoSuspendUnconfirmed: boolean;
  updated_at: string;
}

export const DEFAULT_INTELLIGENCE_CONFIG: IntelligenceConfig = {
  autoRejectEnabled: true,
  autoRejectMinScore: 45,
  autoRejectRequireCriticalIssues: true,
  // Requirement 6: Do NOT automatically remove/delete listings purely by report count; admin reviews
  autoPauseReportsEnabled: false,
  monitoringStaleDays: 21,
  monitoringDowngradeGraceDays: 7,
  autoDowngradeUnconfirmed: true,
  autoSuspendUnconfirmed: false,
  updated_at: '',
};

const DAY_MS = 24 * 60 * 60 * 1000;

function normalizePhotoUrlKey(url: string): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:image/')) {
    const mid = Math.floor(trimmed.length / 2);
    return `data:${trimmed.length}:${trimmed.slice(0, 64)}:${trimmed.slice(mid, mid + 48)}:${trimmed.slice(-48)}`;
  }
  try {
    const parsed = new URL(trimmed);
    return `${parsed.origin}${parsed.pathname}`.toLowerCase();
  } catch {
    return trimmed.toLowerCase();
  }
}

/**
 * 1. Inteligência de Qualidade (0–100 + classificação objetiva + assistente de correção)
 */
export function evaluateQualityScore(truck: Partial<TruckItem>): QualityScoreReport {
  const autoEval = evaluateListingAutoQuality(truck);
  const suggestions: string[] = [];
  let score = 0;

  // A. Photographs & gallery quality (up to 35 pts)
  const imgs = Array.isArray(truck.imagens)
    ? truck.imagens.filter((i) => typeof i?.image_url === 'string' && i.image_url.trim().length > 5)
    : [];
  const uniqueKeys = new Set<string>();
  let duplicatePhotosInGallery = 0;
  for (const img of imgs) {
    const k = normalizePhotoUrlKey(img.image_url);
    if (!k) continue;
    if (uniqueKeys.has(k)) {
      duplicatePhotosInGallery += 1;
    } else {
      uniqueKeys.add(k);
    }
  }
  const photoVarietyCount = uniqueKeys.size;

  if (photoVarietyCount >= 6) score += 20;
  else if (photoVarietyCount >= 4) score += 16;
  else if (photoVarietyCount >= 3) score += 12;
  else if (photoVarietyCount >= 1) score += 5;

  if (photoVarietyCount < 3) {
    suggestions.push('Adicione pelo menos 3 fotografias variadas (frente/lateral, cabine, painel e chassi/rodagem).');
  } else if (photoVarietyCount < 5) {
    suggestions.push('Adicione mais fotos da cabine, motor e painel para aumentar as chances de contato.');
  }

  if (duplicatePhotosInGallery > 0) {
    score = Math.max(0, score - duplicatePhotosInGallery * 4);
    suggestions.push(`Remova ${duplicatePhotosInGallery} foto(s) repetida(s) na galeria e envie ângulos diferentes.`);
  }

  // Sharpness & resolution via cover quality engine (up to 15 pts)
  if (typeof truck.cover_quality_score === 'number' && Number.isFinite(truck.cover_quality_score)) {
    score += Math.round(Math.max(0, Math.min(100, truck.cover_quality_score)) * 0.15);
    if (truck.cover_quality_level === 'critica' || truck.cover_quality_score < 40) {
      suggestions.push('Substitua a foto principal por uma imagem horizontal mais nítida e bem iluminada.');
    }
  } else if (truck.cover_quality_level === 'excelente') {
    score += 15;
  } else if (truck.cover_quality_level === 'boa') {
    score += 12;
  } else if (truck.cover_quality_level === 'atencao') {
    score += 7;
  } else if (photoVarietyCount > 0) {
    score += 10; // Baseline neutral when user uploaded valid photos without browser canvas hint
  }

  // B. Brand, model & year (up to 20 pts)
  if (cleanSpecString(truck.marca) && cleanSpecString(truck.modelo)) score += 12;
  else suggestions.push('Informe corretamente a marca e o modelo completo do veículo.');

  const currentYear = new Date().getFullYear() + 1;
  if (
    Number.isFinite(Number(truck.ano_fabricacao)) &&
    Number(truck.ano_fabricacao) >= 1960 &&
    Number(truck.ano_fabricacao) <= currentYear
  ) {
    score += 8;
  } else {
    suggestions.push('Corrija o ano de fabricação/modelo do veículo.');
  }

  // C. Technical specs (up to 18 pts)
  const techFields = [
    { val: cleanSpecString(truck.cambio), label: 'transmissão/câmbio', pts: 4 },
    { val: cleanSpecString(truck.tracao), label: 'tração', pts: 4 },
    { val: cleanSpecString(truck.motor), label: 'motorização/potência', pts: 4 },
    { val: cleanSpecString(truck.carroceria), label: 'carroceria/implemento', pts: 3 },
    { val: cleanSpecString(truck.cor), label: 'cor', pts: 3 },
  ];
  const missingTech: string[] = [];
  for (const tf of techFields) {
    if (tf.val) score += tf.pts;
    else missingTech.push(tf.label);
  }
  if (Number(truck.quilometragem || 0) > 0) score += 2;
  else missingTech.push('quilometragem/horas');

  if (missingTech.length > 0 && truck.perfil !== 'pecas') {
    suggestions.push(`Complete as informações técnicas: ${missingTech.join(', ')}.`);
  }

  // D. Title & Description (up to 15 pts)
  const titleLen = (truck.titulo || '').trim().length;
  const descLen = (truck.descricao || '').trim().length;
  if (titleLen >= 12) score += 5;
  else if (titleLen >= 8) score += 3;
  else suggestions.push('Use um título claro com marca, modelo, tração e ano.');

  if (descLen >= 120) score += 10;
  else if (descLen >= 40) score += 7;
  else if (descLen >= 15) score += 3;
  if (descLen < 60) {
    suggestions.push('Detalhe histórico de revisões, pneus, documentação e estado de conservação na descrição.');
  }

  // E. Price, location & contact (up to 10 pts)
  if (Number(truck.preco || 0) >= 5000 || (truck.perfil === 'pecas' && Number(truck.preco || 0) >= 50)) {
    score += 4;
  } else {
    suggestions.push('Informe um preço válido para o veículo.');
  }
  if (cleanSpecString(truck.cidade) && (truck.estado || '').trim().length === 2) {
    score += 3;
  } else {
    suggestions.push('Informe cidade e estado (UF) corretos.');
  }
  const waDigits = (truck.whatsapp || '').replace(/\D/g, '');
  if (waDigits.length >= 10) score += 3;
  else suggestions.push('Informe um número de WhatsApp válido com DDD.');

  const finalScore = Math.max(0, Math.min(100, Math.round(score)));
  const band: QualityBand =
    finalScore >= 90
      ? 'excelente'
      : finalScore >= 75
        ? 'boa'
        : finalScore >= 50
          ? 'melhorias'
          : 'insuficiente';
  const bandLabel =
    band === 'excelente'
      ? 'Excelente'
      : band === 'boa'
        ? 'Boa qualidade'
        : band === 'melhorias'
          ? 'Necessita melhorias'
          : 'Qualidade insuficiente';

  return {
    score: finalScore,
    band,
    bandLabel,
    suggestions: Array.from(new Set([...autoEval.reasons, ...suggestions])),
    criticalIssues: autoEval.reasons,
    duplicatePhotosInGallery,
    photoVarietyCount,
  };
}

/**
 * 2 & 3. Detector de duplicidade inteligente + decisão de moderação automática configurável
 */
export function evaluateListingSubmissionIntelligence(
  candidate: TruckItem,
  existingCatalog: readonly TruckItem[],
  config: IntelligenceConfig = DEFAULT_INTELLIGENCE_CONFIG,
  excludeListingId?: string
): {
  quality: QualityScoreReport;
  duplicate: DuplicateDetectionResult;
  shouldAutoReject: boolean;
  alertaPrecoIrreal: boolean;
} {
  const quality = evaluateQualityScore(candidate);
  const duplicate = detectDuplicateListing(candidate, existingCatalog, excludeListingId);
  const alertaPrecoIrreal = isUnrealisticPriceBelowFipe(candidate.preco, candidate.preco_fipe);

  // Never reject merely on subjective nuance; only objective critical defects or score below configured floor
  const belowMinScore = quality.score < config.autoRejectMinScore;
  const hasObjectiveCritical = quality.criticalIssues.length > 0;
  const shouldAutoReject =
    config.autoRejectEnabled &&
    (config.autoRejectRequireCriticalIssues ? hasObjectiveCritical : belowMinScore || hasObjectiveCritical);

  return {
    quality,
    duplicate,
    shouldAutoReject,
    alertaPrecoIrreal,
  };
}

/**
 * 5. Inteligência de Preços (somente dados reais do catálogo ou FIPE real informada)
 */
export function analyzePriceIntelligence(
  truck: TruckItem,
  catalog: readonly TruckItem[]
): PriceIntelligenceReport {
  const fipePrice = Number(truck.preco_fipe || 0) > 0 ? Number(truck.preco_fipe) : undefined;
  const fipeDeltaPercent = fipePrice
    ? Math.round(((truck.preco - fipePrice) / fipePrice) * 100)
    : undefined;

  const normMarca = (truck.marca || '').trim().toLowerCase();
  const candidates = catalog.filter(
    (item) =>
      item.id !== truck.id &&
      item.status_publicacao === 'aprovado' &&
      !item.vendido &&
      !item.suspenso &&
      item.preco > 0 &&
      item.perfil === truck.perfil &&
      (normMarca ? (item.marca || '').trim().toLowerCase() === normMarca : true)
  );

  const exactYearPool = candidates.filter(
    (item) => Math.abs((item.ano_fabricacao || 0) - (truck.ano_fabricacao || 0)) <= 3
  );
  const pool = exactYearPool.length >= 2 ? exactYearPool : candidates;
  const platformSampleCount = pool.length;

  let platformAvgPrice: number | undefined;
  let platformMinPrice: number | undefined;
  let platformMaxPrice: number | undefined;
  let platformDeltaPercent: number | undefined;

  if (platformSampleCount > 0) {
    const prices = pool.map((p) => p.preco);
    platformAvgPrice = Math.round(prices.reduce((a, b) => a + b, 0) / prices.length);
    platformMinPrice = Math.min(...prices);
    platformMaxPrice = Math.max(...prices);
    platformDeltaPercent = Math.round(((truck.preco - platformAvgPrice) / platformAvgPrice) * 100);
  }

  const origins: string[] = [];
  if (platformSampleCount > 0) {
    origins.push(`${platformSampleCount} anúncio(s) equivalente(s) ativo(s) no portal`);
  }
  if (fipePrice) {
    origins.push('Tabela FIPE informada');
  }
  const originLabel =
    origins.length > 0
      ? origins.join(' + ')
      : 'Sem base comparativa suficiente no portal ou FIPE informada';

  const referenceDelta =
    fipeDeltaPercent !== undefined
      ? fipeDeltaPercent
      : platformSampleCount >= 2
        ? platformDeltaPercent
        : undefined;

  let classification: PriceClassification = 'sem_referencia_suficiente';
  let classificationLabel = 'Sem referência suficiente';

  if (referenceDelta !== undefined) {
    if (referenceDelta < -40) {
      classification = 'preco_suspeito';
      classificationLabel = 'Preço suspeito (>40% abaixo da referência)';
    } else if (referenceDelta <= -10) {
      classification = 'possivel_oportunidade';
      classificationLabel = 'Possível oportunidade';
    } else if (referenceDelta <= 10) {
      classification = 'preco_competitivo';
      classificationLabel = 'Preço competitivo';
    } else {
      classification = 'acima_referencias';
      classificationLabel = 'Preço acima das referências';
    }
  }

  return {
    classification,
    classificationLabel,
    originLabel,
    listingPrice: truck.preco,
    fipePrice,
    fipeDeltaPercent,
    platformSampleCount,
    platformAvgPrice,
    platformMinPrice,
    platformMaxPrice,
    platformDeltaPercent,
  };
}

/**
 * 4. Sistema de Confiança dos Anunciantes (uso interno administrativo)
 */
export function computeSellerTrustProfiles(input: {
  users: readonly UserProfile[];
  trucks: readonly TruckItem[];
  reports: readonly ListingReportItem[];
  spamEvents: readonly SpamEventEntry[];
}): SellerTrustProfile[] {
  const { users, trucks, reports, spamEvents } = input;
  const profiles: SellerTrustProfile[] = [];

  for (const user of users) {
    if (!user || user.role === 'admin') continue;
    const owned = trucks.filter((t) => t.user_id === user.id);
    const approvedListings = owned.filter((t) => t.status_publicacao === 'aprovado').length;
    const rejectedListings = owned.filter((t) => t.status_publicacao === 'reprovado').length;
    const duplicateFlagsCount = owned.filter((t) => t.possivel_duplicado).length;
    const unrealisticPriceCount = owned.filter((t) => t.alerta_preco_irreal).length;

    const confirmedReportsCount = reports.filter(
      (r) =>
        (r.listing_owner_id === user.id || owned.some((t) => t.id === r.listing_id)) &&
        r.status === 'resolvida'
    ).length;
    const userSpamCount = spamEvents.filter((s) => s.user_id === user.id).length;

    let trustScore = 55;
    const reasons: string[] = [];

    if (user.cadastro_conferido) {
      trustScore += 25;
      reasons.push('Cadastro validado via questionário');
    } else {
      trustScore -= 10;
      reasons.push('Cadastro ainda não conferido');
    }

    if (approvedListings > 0) {
      trustScore += Math.min(20, approvedListings * 5);
    }

    if (rejectedListings > 0) {
      trustScore -= Math.min(20, rejectedListings * 6);
      reasons.push(`${rejectedListings} anúncio(s) com reprovação`);
    }

    if (confirmedReportsCount > 0) {
      trustScore -= Math.min(35, confirmedReportsCount * 15);
      reasons.push(`${confirmedReportsCount} denúncia(s) confirmada(s)`);
    }

    if (duplicateFlagsCount > 0) {
      trustScore -= Math.min(20, duplicateFlagsCount * 10);
      reasons.push(`${duplicateFlagsCount} alerta(s) de duplicidade`);
    }

    if (unrealisticPriceCount > 0) {
      trustScore -= Math.min(20, unrealisticPriceCount * 10);
      reasons.push(`${unrealisticPriceCount} anúncio(s) com preço suspeito`);
    }

    if (userSpamCount > 0) {
      trustScore -= Math.min(25, userSpamCount * 10);
      reasons.push(`${userSpamCount} evento(s) de spam bloqueado(s)`);
    }

    if (user.ativo === false) {
      trustScore = 0;
      reasons.push('Conta desativada/restrita');
    }

    const bounded = Math.max(0, Math.min(100, Math.round(trustScore)));
    let tier: SellerTrustTier;
    if (user.ativo === false || confirmedReportsCount >= 2 || userSpamCount >= 3 || bounded < 35) {
      tier = 'com_restricoes';
    } else if (!user.cadastro_conferido && approvedListings === 0) {
      tier = 'necessita_validacao';
    } else if (bounded >= 75) {
      tier = 'confiavel';
    } else if (bounded >= 50) {
      tier = 'observacao';
    } else {
      tier = 'necessita_validacao';
    }

    const tierLabel =
      tier === 'confiavel'
        ? 'Confiável'
        : tier === 'observacao'
          ? 'Em observação'
          : tier === 'necessita_validacao'
            ? 'Necessita validação'
            : 'Com restrições';

    profiles.push({
      userId: user.id,
      nome: user.empresa_nome || user.nome || user.email,
      email: user.email,
      role: user.role,
      trustScore: bounded,
      tier,
      tierLabel,
      cadastroConferido: Boolean(user.cadastro_conferido),
      cadastroPerfil: user.cadastro_perfil,
      totalListings: owned.length,
      approvedListings,
      rejectedListings,
      confirmedReportsCount,
      duplicateFlagsCount,
      unrealisticPriceCount,
      spamEventsCount: userSpamCount,
      reasons,
    });
  }

  return profiles.sort((a, b) => a.trustScore - b.trustScore);
}

/**
 * 6. Motor de Distribuição Inteligente para Vitrine Pública / Home
 * - Nunca exibe reprovados, suspensos, pausados ou vendidos
 * - Respeita destaques de plano/admin sem garantir posição fixa a contas gratuitas
 * - Equilibra qualidade, atualização recente (incluindo reanúncio 7d) e variedade de anunciantes
 */
export function rankCatalogWithSmartDistribution<T extends TruckItem>(
  trucks: readonly T[],
  options?: { nowMs?: number }
): T[] {
  const nowMs = options?.nowMs ?? Date.now();
  const eligible = trucks.filter(
    (t) =>
      t.status_publicacao === 'aprovado' &&
      !t.vendido &&
      !t.suspenso &&
      !t.pausado_denuncias
  );

  // Count how many active listings each owner has so one free seller doesn't flood the top row
  const ownerSlotCounts = new Map<string, number>();

  const scored = eligible.map((t) => {
    const qualityScore = typeof t.quality_score === 'number' ? t.quality_score : evaluateQualityScore(t).score;
    const lastTs = getEffectiveCatalogSortTimestamp(t) || nowMs;
    const ageDays = Math.max(0, (nowMs - lastTs) / DAY_MS);
    const freshnessScore = Math.max(0, 45 - ageDays * 2.2);
    const destaqueBoost = t.destaque ? 100 : 0;
    const verifiedBoost = t.verificado ? 10 : 0;
    const priorityPenalty = t.prioridade_reduzida ? -35 : 0;
    const baseScore = destaqueBoost + freshnessScore + qualityScore * 0.35 + verifiedBoost + priorityPenalty;
    return { item: t, baseScore };
  });

  // Sort by base score descending first, then apply gentle exposure balancing per advertiser for non-featured
  scored.sort((a, b) => b.baseScore - a.baseScore);

  const balanced = scored.map((entry) => {
    const ownerKey = entry.item.user_id || 'anon';
    const seen = ownerSlotCounts.get(ownerKey) || 0;
    ownerSlotCounts.set(ownerKey, seen + 1);
    const exposurePenalty = entry.item.destaque ? seen * 8 : seen * 18;
    return {
      item: entry.item,
      effectiveScore: entry.baseScore - exposurePenalty,
      lastTs: getEffectiveCatalogSortTimestamp(entry.item),
    };
  });

  return balanced
    .sort((a, b) => {
      if (Math.abs(b.effectiveScore - a.effectiveScore) > 0.01) {
        return b.effectiveScore - a.effectiveScore;
      }
      return b.lastTs - a.lastTs;
    })
    .map((entry) => entry.item);
}

/**
 * 8. Proteção Anti-Spam em submissões
 */
export function checkListingSpamPayload(input: {
  titulo?: string;
  descricao?: string;
}): { isSpam: boolean; reason?: string } {
  const text = `${input.titulo || ''} ${input.descricao || ''}`;
  const urlMatches = text.match(/https?:\/\//gi) || [];
  if (urlMatches.length > 2) {
    return {
      isSpam: true,
      reason: 'Excesso de links externos detectado na descrição do anúncio.',
    };
  }
  if (/([A-Za-zÀ-ÿ])\1{8,}/.test(text)) {
    return {
      isSpam: true,
      reason: 'Texto repetitivo com padrão de spam detectado.',
    };
  }
  return { isSpam: false };
}

/**
 * 10. Monitoramento Periódico de Disponibilidade
 */
export function scanAvailabilityMonitoring(
  trucks: readonly TruckItem[],
  reports: readonly ListingReportItem[],
  config: IntelligenceConfig = DEFAULT_INTELLIGENCE_CONFIG,
  nowMs: number = Date.now()
): MonitoringFinding[] {
  const findings: MonitoringFinding[] = [];
  const staleThresholdMs = Math.max(7, config.monitoringStaleDays) * DAY_MS;

  for (const t of trucks) {
    if (t.status_publicacao !== 'aprovado' || t.vendido) continue;

    const updatedMs = Date.parse(t.updated_at || t.published_at || t.created_at || '') || nowMs;
    const confirmedMs = t.confirmado_em ? Date.parse(t.confirmado_em) : updatedMs;
    const referenceMs = Math.max(updatedMs, Number.isFinite(confirmedMs) ? confirmedMs : 0);
    const elapsedMs = Math.max(0, nowMs - referenceMs);
    const daysSinceUpdate = Math.floor(elapsedMs / DAY_MS);

    const reasons: string[] = [];
    if (elapsedMs >= staleThresholdMs) {
      reasons.push(`Sem atualização ou confirmação há ${daysSinceUpdate} dia(s).`);
    }

    const hasSoldSignalInText = /\b(vendido|ja foi vendido|negociado)\b/i.test(
      `${t.titulo || ''} ${t.descricao || ''}`
    );
    const hasSoldReport = reports.some(
      (r) =>
        r.listing_id === t.id &&
        r.motivo === 'veiculo_vendido' &&
        (r.status === 'aberta' || r.status === 'em_analise')
    );
    if (hasSoldSignalInText || hasSoldReport) {
      reasons.push('Sinal ou relato de veículo possivelmente já vendido.');
    }

    const photoCount = Array.isArray(t.imagens) ? t.imagens.length : 0;
    if (photoCount < 3) {
      reasons.push(`Apenas ${photoCount} foto(s) cadastrada(s) — recomenda-se atualizar galeria.`);
    }

    const missingImportantSpec =
      !cleanSpecString(t.cambio) || !cleanSpecString(t.tracao) || Number(t.quilometragem || 0) <= 0;
    if (daysSinceUpdate >= 14 && missingImportantSpec) {
      reasons.push('Dados técnicos principais (câmbio/tração/km) ainda incompletos.');
    }

    if (reasons.length === 0) continue;

    const alreadyNotified = Boolean(t.aviso_confirmacao_enviado_em);
    const noticeMs = t.aviso_confirmacao_enviado_em ? Date.parse(t.aviso_confirmacao_enviado_em) : NaN;
    const daysAfterNotice = Number.isFinite(noticeMs) ? (nowMs - noticeMs) / DAY_MS : 0;

    let suggestedAction: MonitoringFinding['suggestedAction'] = 'solicitar_confirmacao';
    if (alreadyNotified && daysAfterNotice >= config.monitoringDowngradeGraceDays) {
      suggestedAction = config.autoSuspendUnconfirmed
        ? 'suspender_temporariamente'
        : 'reduzir_prioridade';
    }

    findings.push({
      listingId: t.id,
      listingTitulo: t.titulo,
      ownerUserId: t.user_id,
      daysSinceUpdate,
      daysSinceConfirmation: t.confirmado_em
        ? Math.floor((nowMs - Date.parse(t.confirmado_em)) / DAY_MS)
        : undefined,
      reasons,
      suggestedAction,
      alreadyNotified,
      downgraded: Boolean(t.prioridade_reduzida),
      suspended: Boolean(t.suspenso),
    });
  }

  return findings.sort((a, b) => b.daysSinceUpdate - a.daysSinceUpdate);
}

/**
 * Helper used by renewal runner to verify plan still supports listing & renewal
 */
export function getEligibleListingsForScheduledRenewal(
  trucks: readonly TruckItem[],
  nowMs: number = Date.now()
): TruckItem[] {
  return trucks.filter((t) => {
    if (!isEligibleForSevenDayRepublish(t)) return false;
    if (t.suspenso) return false;
    const lastRef = getEffectiveCatalogSortTimestamp(t);
    if (lastRef <= 0) return false;
    return nowMs - lastRef >= 7 * DAY_MS;
  });
}

/**
 * Build primary image fingerprint export for external reuse
 */
export { getPrimaryImageFingerprint };
