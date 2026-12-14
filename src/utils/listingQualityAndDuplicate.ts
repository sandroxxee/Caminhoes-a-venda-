import type { TruckItem } from '../types';

export const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
export const MIN_QUALITY_PHOTOS = 3;
export const MIN_QUALITY_DESCRIPTION_CHARS = 40;
export const UNREALISTIC_FIPE_DISCOUNT_RATIO = 0.4; // >40% abaixo da FIPE gera alerta anti-golpe

const GENERIC_TITLE_TOKENS = new Set([
  'teste',
  'test',
  'aaa',
  'aaaa',
  'asdf',
  'caminhao',
  'veiculo',
  'vendo',
  'oferta',
  'oportunidade',
  'carreta',
]);

function normalizeComparableText(raw?: string): string {
  return (raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeComparable(raw?: string): Set<string> {
  const norm = normalizeComparableText(raw);
  if (!norm) return new Set();
  return new Set(norm.split(' ').filter((w) => w.length >= 2));
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union > 0 ? intersection / union : 0;
}

export function getPrimaryImageFingerprint(truck: Pick<TruckItem, 'imagens'>): string {
  const imgs = Array.isArray(truck.imagens) ? truck.imagens : [];
  if (imgs.length === 0) return '';
  const cover = imgs.find((img) => img.principal) || imgs[0];
  const url = (cover?.image_url || '').trim();
  if (!url) return '';
  // Ignore generic placeholder/demo local assets when checking cross-listing image duplication
  if (url.startsWith('/src/assets/') || url.startsWith('/assets/')) {
    return '';
  }
  if (url.startsWith('data:image/')) {
    // Stable lightweight fingerprint for base64 payloads: prefix + length + middle + tail slice
    const mid = Math.floor(url.length / 2);
    return `data:${url.length}:${url.slice(0, 64)}:${url.slice(mid, mid + 48)}:${url.slice(-48)}`;
  }
  // Strip query strings/fragments for remote URL comparison
  try {
    const parsed = new URL(url);
    return `${parsed.origin}${parsed.pathname}`.toLowerCase();
  } catch {
    return url.toLowerCase();
  }
}

export function isUnrealisticPriceBelowFipe(preco: number, precoFipe?: number): boolean {
  if (!Number.isFinite(preco) || preco <= 0) return false;
  if (!Number.isFinite(precoFipe) || !precoFipe || precoFipe <= 0) return false;
  const discountRatio = (precoFipe - preco) / precoFipe;
  return discountRatio > UNREALISTIC_FIPE_DISCOUNT_RATIO;
}

export interface ListingQualityEvaluation {
  approvedForReview: boolean;
  reasons: string[];
  summary: string;
  alertaPrecoIrreal: boolean;
}

export interface ListingQualityCandidate {
  titulo?: string;
  marca?: string;
  modelo?: string;
  perfil?: string;
  ano_fabricacao?: number;
  ano_modelo?: number;
  preco?: number;
  preco_fipe?: number;
  quilometragem?: number;
  cidade?: string;
  estado?: string;
  descricao?: string;
  whatsapp?: string;
  imagens?: Array<{ image_url?: string; principal?: boolean }>;
  cover_quality_level?: 'excelente' | 'boa' | 'atencao' | 'critica';
  cover_quality_score?: number;
}

export function evaluateListingAutoQuality(
  input: ListingQualityCandidate
): ListingQualityEvaluation {
  const reasons: string[] = [];

  // 1. Photos count & cover quality
  const validPhotos = (Array.isArray(input.imagens) ? input.imagens : []).filter(
    (img) => typeof img?.image_url === 'string' && img.image_url.trim().length > 5
  );
  if (validPhotos.length < MIN_QUALITY_PHOTOS) {
    reasons.push(
      `Envie pelo menos ${MIN_QUALITY_PHOTOS} fotos reais e nítidas do veículo (atual: ${validPhotos.length}).`
    );
  }
  if (
    input.cover_quality_level === 'critica' ||
    (typeof input.cover_quality_score === 'number' &&
      Number.isFinite(input.cover_quality_score) &&
      input.cover_quality_score < 40)
  ) {
    reasons.push(
      'A foto principal está com baixa resolução, borrada ou muito escura. Substitua por uma foto horizontal bem iluminada.'
    );
  }

  // 2. Title quality
  const rawTitle = (input.titulo || '').trim();
  const normTitle = normalizeComparableText(rawTitle);
  const titleWords = normTitle.split(' ').filter(Boolean);
  if (rawTitle.length < 8 || titleWords.length < 2) {
    reasons.push('Informe um título completo com marca, modelo e ano do veículo (mínimo de 8 caracteres).');
  } else if (titleWords.every((w) => GENERIC_TITLE_TOKENS.has(w))) {
    reasons.push('O título está genérico demais. Descreva marca, modelo e versão do veículo.');
  }

  // 3. Description usefulness
  const rawDesc = (input.descricao || '').trim();
  const normDesc = normalizeComparableText(rawDesc);
  if (rawDesc.length < MIN_QUALITY_DESCRIPTION_CHARS) {
    reasons.push(
      `A descrição está muito curta (${rawDesc.length} caracteres). Detalhe estado mecânico, pneus, documentação e histórico (mínimo ${MIN_QUALITY_DESCRIPTION_CHARS} caracteres).`
    );
  } else if (normDesc === normTitle || normDesc.replace(normTitle, '').trim().length < 20) {
    reasons.push(
      'A descrição apenas repete o título. Acrescente detalhes reais sobre conservação, revisão e procedência.'
    );
  }

  // 4. Price / year / mileage consistency
  const preco = Number(input.preco);
  const minExpectedPrice = input.perfil === 'pecas' ? 50 : 5000;
  if (!Number.isFinite(preco) || preco < minExpectedPrice) {
    reasons.push(
      input.perfil === 'pecas'
        ? 'Informe um valor realista para a peça ou componente.'
        : `Informe um preço realista de mercado (mínimo R$ ${minExpectedPrice.toLocaleString('pt-BR')}).`
    );
  }

  const currentYear = new Date().getFullYear();
  const anoFab = Number(input.ano_fabricacao);
  const anoMod = Number(input.ano_modelo || anoFab);
  if (!Number.isFinite(anoFab) || anoFab < 1960 || anoFab > currentYear + 1) {
    reasons.push('Ano de fabricação fora da faixa válida.');
  } else if (Number.isFinite(anoMod) && (anoMod < anoFab - 1 || anoMod > anoFab + 2)) {
    reasons.push('Ano modelo inconsistente com o ano de fabricação informado.');
  }

  const km = Number(input.quilometragem ?? 0);
  if (!Number.isFinite(km) || km < 0 || km > 5_000_000) {
    reasons.push('Quilometragem/horas informada é inválida.');
  }

  // 5. Location & WhatsApp
  const cidade = (input.cidade || '').trim();
  const estado = (input.estado || '').trim().toUpperCase();
  if (cidade.length < 2 || estado.length !== 2) {
    reasons.push('Informe corretamente a cidade e o estado (UF) onde o veículo está localizado.');
  }

  const whatsappDigits = (input.whatsapp || '').replace(/\D/g, '');
  if (whatsappDigits.length < 10 || whatsappDigits.length > 13) {
    reasons.push('Informe um número de WhatsApp válido com DDD para contato direto.');
  }

  const alertaPrecoIrreal = isUnrealisticPriceBelowFipe(preco, input.preco_fipe);

  return {
    approvedForReview: reasons.length === 0,
    reasons,
    summary: reasons.join(' '),
    alertaPrecoIrreal,
  };
}

export interface DuplicateDetectionResult {
  isDuplicate: boolean;
  sameOwner: boolean;
  shouldBlock: boolean;
  matchedListingId?: string;
  matchedListingTitle?: string;
  reason?: string;
}

export function detectDuplicateListing(
  candidate: Pick<
    TruckItem,
    'user_id' | 'titulo' | 'marca' | 'modelo' | 'ano_fabricacao' | 'preco' | 'cidade' | 'estado' | 'descricao' | 'imagens'
  >,
  existingCatalog: readonly TruckItem[],
  excludeListingId?: string
): DuplicateDetectionResult {
  const candCover = getPrimaryImageFingerprint(candidate);
  const candMarca = normalizeComparableText(candidate.marca);
  const candModelo = normalizeComparableText(candidate.modelo);
  const candCidade = normalizeComparableText(candidate.cidade);
  const candEstado = (candidate.estado || '').trim().toUpperCase();
  const candTitleTokens = tokenizeComparable(candidate.titulo);
  const candDescTokens = tokenizeComparable(candidate.descricao);

  let crossOwnerMatch: DuplicateDetectionResult | null = null;

  for (const existing of existingCatalog) {
    if (!existing || existing.id === excludeListingId) continue;
    if (existing.vendido || existing.status_publicacao === 'arquivado') continue;

    const isSameOwner = Boolean(candidate.user_id && existing.user_id === candidate.user_id);
    const existCover = getPrimaryImageFingerprint(existing);
    const sameCover = Boolean(candCover && existCover && candCover === existCover);

    const sameVehicleCore =
      candMarca.length > 0 &&
      candMarca === normalizeComparableText(existing.marca) &&
      candModelo.length > 0 &&
      candModelo === normalizeComparableText(existing.modelo) &&
      Number(candidate.ano_fabricacao) === Number(existing.ano_fabricacao) &&
      candCidade.length > 0 &&
      candCidade === normalizeComparableText(existing.cidade) &&
      candEstado === (existing.estado || '').trim().toUpperCase();

    const priceDiffRatio =
      existing.preco > 0 && candidate.preco > 0
        ? Math.abs(candidate.preco - existing.preco) / Math.max(existing.preco, candidate.preco)
        : 1;
    const similarPrice = priceDiffRatio <= 0.05;

    const titleSim = jaccardSimilarity(candTitleTokens, tokenizeComparable(existing.titulo));
    const descSim =
      candDescTokens.size >= 6
        ? jaccardSimilarity(candDescTokens, tokenizeComparable(existing.descricao))
        : 0;

    if (isSameOwner) {
      if (sameCover) {
        return {
          isDuplicate: true,
          sameOwner: true,
          shouldBlock: true,
          matchedListingId: existing.id,
          matchedListingTitle: existing.titulo,
          reason: `Você já possui um anúncio ativo com esta mesma foto principal ("${existing.titulo}"). Edite o anúncio existente ou aguarde o reanúncio automático de 7 dias.`,
        };
      }
      if (sameVehicleCore && similarPrice) {
        return {
          isDuplicate: true,
          sameOwner: true,
          shouldBlock: true,
          matchedListingId: existing.id,
          matchedListingTitle: existing.titulo,
          reason: `Anúncio repetido detectado: você já anunciou "${existing.titulo}" com a mesma marca, modelo, ano, cidade e preço semelhante. Edite o anúncio existente ou aguarde o reanúncio automático a cada 7 dias.`,
        };
      }
      if (titleSim >= 0.85 && (descSim >= 0.78 || similarPrice)) {
        return {
          isDuplicate: true,
          sameOwner: true,
          shouldBlock: true,
          matchedListingId: existing.id,
          matchedListingTitle: existing.titulo,
          reason: `Este anúncio é muito semelhante ao seu anúncio já cadastrado "${existing.titulo}". Edite o anúncio existente em vez de publicar em duplicidade.`,
        };
      }
    } else if (!crossOwnerMatch) {
      if (sameCover) {
        crossOwnerMatch = {
          isDuplicate: true,
          sameOwner: false,
          shouldBlock: false,
          matchedListingId: existing.id,
          matchedListingTitle: existing.titulo,
          reason: `Foto principal idêntica à de outro anúncio cadastrado ("${existing.titulo}").`,
        };
      } else if (sameVehicleCore && similarPrice && (titleSim >= 0.75 || descSim >= 0.75)) {
        crossOwnerMatch = {
          isDuplicate: true,
          sameOwner: false,
          shouldBlock: false,
          matchedListingId: existing.id,
          matchedListingTitle: existing.titulo,
          reason: `Veículo e descrição muito semelhantes a outro anúncio ativo ("${existing.titulo}").`,
        };
      } else if (descSim >= 0.88 && candDescTokens.size >= 10) {
        crossOwnerMatch = {
          isDuplicate: true,
          sameOwner: false,
          shouldBlock: false,
          matchedListingId: existing.id,
          matchedListingTitle: existing.titulo,
          reason: `Descrição praticamente idêntica à do anúncio "${existing.titulo}".`,
        };
      }
    }
  }

  if (crossOwnerMatch) {
    return crossOwnerMatch;
  }

  return {
    isDuplicate: false,
    sameOwner: false,
    shouldBlock: false,
  };
}

export function getEffectiveCatalogSortTimestamp(truck: Pick<TruckItem, 'republished_at' | 'published_at' | 'created_at'>): number {
  const candidates = [truck.republished_at, truck.published_at, truck.created_at];
  let best = 0;
  for (const iso of candidates) {
    if (!iso) continue;
    const ms = Date.parse(iso);
    if (Number.isFinite(ms) && ms > best) {
      best = ms;
    }
  }
  return best;
}

export function sortPublicCatalogTrucks<T extends TruckItem>(trucks: readonly T[]): T[] {
  return [...trucks].sort((a, b) => {
    const featA = a.destaque ? 1 : 0;
    const featB = b.destaque ? 1 : 0;
    if (featA !== featB) return featB - featA;
    const timeDiff = getEffectiveCatalogSortTimestamp(b) - getEffectiveCatalogSortTimestamp(a);
    if (timeDiff !== 0) return timeDiff;
    return (b.views || 0) - (a.views || 0);
  });
}

export function isEligibleForSevenDayRepublish(truck: TruckItem): boolean {
  return (
    truck.status_publicacao === 'aprovado' &&
    !truck.vendido &&
    !truck.pausado_denuncias
  );
}

export function applySevenDayAutoRepublish(
  trucks: readonly TruckItem[],
  nowMs: number = Date.now()
): { updatedTrucks: TruckItem[]; republishedIds: string[] } {
  const nowIso = new Date(nowMs).toISOString();
  const republishedIds: string[] = [];

  const updatedTrucks = trucks.map((truck) => {
    if (!isEligibleForSevenDayRepublish(truck)) return truck;
    const lastRefMs = getEffectiveCatalogSortTimestamp(truck);
    if (lastRefMs <= 0) return truck;
    if (nowMs - lastRefMs >= SEVEN_DAYS_MS) {
      republishedIds.push(truck.id);
      return {
        ...truck,
        republished_at: nowIso,
        republish_count: (Number(truck.republish_count) || 0) + 1,
        updated_at: nowIso,
      };
    }
    return truck;
  });

  return { updatedTrucks, republishedIds };
}

export function getNextRepublishInfo(
  truck: TruckItem,
  nowMs: number = Date.now()
): {
  eligible: boolean;
  lastBumpIso: string;
  daysSinceLastBump: number;
  daysUntilNextBump: number;
  republishCount: number;
} {
  const eligible = isEligibleForSevenDayRepublish(truck);
  const lastRefMs = getEffectiveCatalogSortTimestamp(truck) || nowMs;
  const elapsedMs = Math.max(0, nowMs - lastRefMs);
  const daysSinceLastBump = Math.floor(elapsedMs / (24 * 60 * 60 * 1000));
  const remainingMs = Math.max(0, SEVEN_DAYS_MS - elapsedMs);
  const daysUntilNextBump = Math.max(0, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));
  return {
    eligible,
    lastBumpIso: new Date(lastRefMs).toISOString(),
    daysSinceLastBump,
    daysUntilNextBump,
    republishCount: Number(truck.republish_count) || 0,
  };
}
