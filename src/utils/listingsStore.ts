import type { CategoriaVeiculo, TruckImage, TruckItem } from '../types';
import { isSafeHttpUrl } from './multichannelQueueHelpers';
import { isUnrealisticPriceBelowFipe } from './listingQualityAndDuplicate';

export interface LocalListingsStoreData {
  upserted: Record<string, TruckItem>;
  deletedIds: string[];
  updatedAt: string;
}

export const ALLOWED_CATEGORIES: readonly CategoriaVeiculo[] = [
  'caminhoes',
  'carretas',
  'implementos',
  'onibus',
  'utilitarios',
  'maquinas',
  'agricola',
  'pecas',
] as const;

export const ALLOWED_UF_CODES = new Set([
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO',
  'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI',
  'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
]);

const MAX_LISTING_IMAGES = 20;
const MAX_DATA_IMAGE_BYTES = 1_500_000; // ~1.5MB cap for local uploaded images

export function createEmptyLocalListingsStore(): LocalListingsStoreData {
  return {
    upserted: {},
    deletedIds: [],
    updatedAt: '',
  };
}

export function isValidListingId(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  return trimmed.length >= 2 && trimmed.length <= 100 && /^[a-zA-Z0-9_.:-]+$/.test(trimmed);
}

export function sanitizeListingText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[<>]/g, '')
    .replace(/\u0000/g, '')
    .trim()
    .slice(0, maxLen);
}

export function isSafeListingImageUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) {
    return trimmed.length <= 500 && !trimmed.startsWith('//') && !/[<>"']/.test(trimmed);
  }
  if (isSafeHttpUrl(trimmed)) return true;
  if (
    /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i.test(trimmed) &&
    trimmed.length <= MAX_DATA_IMAGE_BYTES
  ) {
    return true;
  }
  return false;
}

export function sanitizeListingImages(raw: unknown, listingId: string): TruckImage[] {
  if (!Array.isArray(raw)) return [];
  const clean: TruckImage[] = [];
  for (let i = 0; i < raw.length && clean.length < MAX_LISTING_IMAGES; i++) {
    const item = raw[i];
    if (typeof item === 'string') {
      if (isSafeListingImageUrl(item)) {
        clean.push({
          id: `${listingId}-img-${clean.length + 1}`,
          image_url: item.trim(),
          ordem: clean.length + 1,
          principal: clean.length === 0,
        });
      }
      continue;
    }
    if (item && typeof item === 'object') {
      const url = (item as Record<string, unknown>).image_url;
      if (isSafeListingImageUrl(url)) {
        clean.push({
          id: sanitizeListingText((item as Record<string, unknown>).id, 80) || `${listingId}-img-${clean.length + 1}`,
          image_url: url.trim(),
          ordem: Number.isFinite(Number((item as Record<string, unknown>).ordem))
            ? Number((item as Record<string, unknown>).ordem)
            : clean.length + 1,
          principal: Boolean((item as Record<string, unknown>).principal) || clean.length === 0,
        });
      }
    }
  }
  return clean;
}

function normalizeCategory(raw: unknown): CategoriaVeiculo {
  const val = typeof raw === 'string' ? raw.trim().toLowerCase() : 'caminhoes';
  if ((ALLOWED_CATEGORIES as readonly string[]).includes(val)) {
    return val as CategoriaVeiculo;
  }
  return 'caminhoes';
}

function normalizeUf(raw: unknown): string {
  const val = typeof raw === 'string' ? raw.trim().toUpperCase().slice(0, 2) : 'SP';
  return ALLOWED_UF_CODES.has(val) ? val : 'SP';
}

function clampInt(raw: unknown, min: number, max: number, fallback: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function validateCreateListingPayload(
  rawBody: unknown,
  actor: { uid: string; role: string }
): { ok: true; truck: TruckItem } | { ok: false; error: string } {
  if (!rawBody || typeof rawBody !== 'object') {
    return { ok: false, error: 'Payload do anúncio inválido.' };
  }
  const body = rawBody as Record<string, unknown>;
  const titulo = sanitizeListingText(body.titulo, 140);
  if (titulo.length < 4) {
    return { ok: false, error: 'Informe um título válido com pelo menos 4 caracteres.' };
  }

  const preco = clampInt(body.preco, 0, 50_000_000, -1);
  if (preco <= 0) {
    return { ok: false, error: 'Informe um preço maior que zero.' };
  }

  const marca = sanitizeListingText(body.marca, 60) || titulo.split(' ')[0] || 'Pesados';
  const modelo = sanitizeListingText(body.modelo, 80) || titulo;
  const currentYear = new Date().getFullYear() + 1;
  const anoFab = clampInt(body.ano_fabricacao, 1950, currentYear, currentYear - 1);
  const anoMod = clampInt(body.ano_modelo, 1950, currentYear + 1, anoFab);
  const km = clampInt(body.quilometragem, 0, 9_999_999, 0);
  const precoFipe =
    body.preco_fipe !== undefined && body.preco_fipe !== null && Number(body.preco_fipe) > 0
      ? clampInt(body.preco_fipe, 1, 50_000_000, 0)
      : undefined;

  const isAdmin = actor.role === 'admin';
  const requestedId = typeof body.id === 'string' && isValidListingId(body.id) ? body.id.trim() : '';
  const id = requestedId || `truck-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const nowIso = new Date().toISOString();

  // Only admins can assign an alternate owner; sellers/revendas always own their own created listing
  const ownerId =
    isAdmin && typeof body.user_id === 'string' && isValidListingId(body.user_id)
      ? body.user_id.trim()
      : actor.uid;

  const perfil = normalizeCategory(body.perfil);
  const expectedActorRevendaId =
    actor.role === 'revenda'
      ? actor.uid === 'user-revenda-1'
        ? 'rev-1'
        : `rev-${actor.uid}`
      : undefined;
  const requestedRevendaId =
    typeof body.revenda_id === 'string' && isValidListingId(body.revenda_id)
      ? body.revenda_id.trim()
      : undefined;

  // Revenda isolation: vendedores cannot attach listings to a revenda storefront;
  // revendas always bind to their own store; admins can assign any valid revenda_id.
  const revendaId = isAdmin
    ? requestedRevendaId
    : actor.role === 'revenda'
      ? requestedRevendaId && (requestedRevendaId === expectedActorRevendaId || requestedRevendaId === actor.uid)
        ? requestedRevendaId
        : expectedActorRevendaId
      : undefined;

  const imagens = sanitizeListingImages(body.imagens, id);

  const defaultCombustivel =
    perfil === 'carretas' || perfil === 'implementos' || perfil === 'pecas' ? undefined : 'Diesel S10';
  const defaultCambio =
    perfil === 'caminhoes' || perfil === 'onibus'
      ? 'Automático'
      : perfil === 'utilitarios' || perfil === 'agricola'
        ? 'Manual'
        : undefined;
  const defaultTracao =
    perfil === 'caminhoes'
      ? '6x2'
      : perfil === 'onibus' || perfil === 'utilitarios'
        ? '4x2'
        : perfil === 'agricola'
          ? '4x4'
          : undefined;

  const truck: TruckItem = {
    id,
    user_id: ownerId,
    revenda_id: revendaId,
    titulo,
    perfil,
    marca,
    modelo,
    ano_fabricacao: anoFab,
    ano_modelo: anoMod,
    preco,
    preco_fipe: precoFipe,
    quilometragem: km,
    combustivel: sanitizeListingText(body.combustivel, 40) || defaultCombustivel,
    cambio: sanitizeListingText(body.cambio, 40) || defaultCambio,
    tracao: sanitizeListingText(body.tracao, 30) || defaultTracao,
    motor: sanitizeListingText(body.motor, 50) || undefined,
    carroceria: sanitizeListingText(body.carroceria, 60) || undefined,
    cor: sanitizeListingText(body.cor, 30) || undefined,
    cidade: sanitizeListingText(body.cidade, 60) || 'Curitiba',
    estado: normalizeUf(body.estado),
    descricao: sanitizeListingText(body.descricao, 4000) || titulo,
    whatsapp: sanitizeListingText(body.whatsapp, 25).replace(/[^\d+()\s-]/g, ''),
    telefone: sanitizeListingText(body.telefone, 25).replace(/[^\d+()\s-]/g, '') || undefined,
    video_url:
      typeof body.video_url === 'string' && isSafeHttpUrl(body.video_url)
        ? body.video_url.trim()
        : undefined,
    status_publicacao: isAdmin ? 'aprovado' : 'pendente',
    status: isAdmin ? 'Publicado' : 'Pendente',
    status_negociacao: 'disponivel',
    vendido: false,
    reservado: false,
    destaque: isAdmin ? Boolean(body.destaque) : false,
    verificado: isAdmin ? Boolean(body.verificado) : false,
    abaixo_fipe: Boolean(precoFipe && preco < precoFipe),
    repasse: Boolean(body.repasse),
    alerta_preco_irreal: isUnrealisticPriceBelowFipe(preco, precoFipe),
    ...(body.cover_quality_level === 'excelente' ||
    body.cover_quality_level === 'boa' ||
    body.cover_quality_level === 'atencao' ||
    body.cover_quality_level === 'critica'
      ? { cover_quality_level: body.cover_quality_level }
      : {}),
    ...(typeof body.cover_quality_score === 'number' && Number.isFinite(body.cover_quality_score)
      ? { cover_quality_score: clampInt(body.cover_quality_score, 0, 100, 0) }
      : {}),
    views: 0,
    visualizacoes: 0,
    cliques_whatsapp: 0,
    created_at: nowIso,
    updated_at: nowIso,
    published_at: isAdmin ? nowIso : undefined,
    republished_at: isAdmin ? nowIso : undefined,
    republish_count: 0,
    imagens,
  };

  return { ok: true, truck };
}

export function validateUpdateListingPayload(
  rawBody: unknown,
  existing: TruckItem,
  actor: { uid: string; role: string }
): { ok: true; updated: TruckItem } | { ok: false; error: string } {
  if (!rawBody || typeof rawBody !== 'object') {
    return { ok: false, error: 'Payload de atualização inválido.' };
  }
  const body = rawBody as Record<string, unknown>;
  const isAdmin = actor.role === 'admin';
  const currentYear = new Date().getFullYear() + 1;

  const next: TruckItem = {
    ...existing,
    updated_at: new Date().toISOString(),
  };

  if (body.titulo !== undefined) {
    const titulo = sanitizeListingText(body.titulo, 140);
    if (titulo.length < 4) {
      return { ok: false, error: 'O título deve ter pelo menos 4 caracteres.' };
    }
    next.titulo = titulo;
  }
  if (body.perfil !== undefined) next.perfil = normalizeCategory(body.perfil);
  if (body.marca !== undefined) next.marca = sanitizeListingText(body.marca, 60) || existing.marca;
  if (body.modelo !== undefined) next.modelo = sanitizeListingText(body.modelo, 80) || existing.modelo;
  if (body.ano_fabricacao !== undefined) {
    next.ano_fabricacao = clampInt(body.ano_fabricacao, 1950, currentYear, existing.ano_fabricacao);
  }
  if (body.ano_modelo !== undefined) {
    next.ano_modelo = clampInt(body.ano_modelo, 1950, currentYear + 1, existing.ano_modelo);
  }
  if (body.preco !== undefined) {
    const preco = clampInt(body.preco, 0, 50_000_000, -1);
    if (preco <= 0) {
      return { ok: false, error: 'O preço deve ser maior que zero.' };
    }
    next.preco = preco;
  }
  if (body.preco_fipe !== undefined) {
    next.preco_fipe =
      body.preco_fipe === null || body.preco_fipe === ''
        ? undefined
        : clampInt(body.preco_fipe, 1, 50_000_000, existing.preco_fipe || 0) || undefined;
  }
  if (body.quilometragem !== undefined) {
    next.quilometragem = clampInt(body.quilometragem, 0, 9_999_999, existing.quilometragem);
  }
  if (body.combustivel !== undefined) next.combustivel = sanitizeListingText(body.combustivel, 40) || existing.combustivel;
  if (body.cambio !== undefined) next.cambio = sanitizeListingText(body.cambio, 40) || existing.cambio;
  if (body.tracao !== undefined) next.tracao = sanitizeListingText(body.tracao, 30) || existing.tracao;
  if (body.motor !== undefined) next.motor = sanitizeListingText(body.motor, 50) || undefined;
  if (body.carroceria !== undefined) next.carroceria = sanitizeListingText(body.carroceria, 60) || undefined;
  if (body.cor !== undefined) next.cor = sanitizeListingText(body.cor, 30) || undefined;
  if (body.cidade !== undefined) next.cidade = sanitizeListingText(body.cidade, 60) || existing.cidade;
  if (body.estado !== undefined) next.estado = normalizeUf(body.estado);
  if (body.descricao !== undefined) next.descricao = sanitizeListingText(body.descricao, 4000);
  if (body.whatsapp !== undefined) {
    next.whatsapp = sanitizeListingText(body.whatsapp, 25).replace(/[^\d+()\s-]/g, '');
  }
  if (body.telefone !== undefined) {
    next.telefone = sanitizeListingText(body.telefone, 25).replace(/[^\d+()\s-]/g, '') || undefined;
  }
  if (body.video_url !== undefined) {
    next.video_url =
      typeof body.video_url === 'string' && isSafeHttpUrl(body.video_url)
        ? body.video_url.trim()
        : undefined;
  }
  if (body.imagens !== undefined) {
    next.imagens = sanitizeListingImages(body.imagens, existing.id);
  }

  // Negotiation status (allowed for owner and admin)
  if (body.status_negociacao !== undefined) {
    const neg = String(body.status_negociacao).trim().toLowerCase();
    if (neg === 'vendido') {
      next.status_negociacao = 'vendido';
      next.vendido = true;
      next.reservado = false;
      next.status = 'Vendido';
    } else if (neg === 'reservado') {
      next.status_negociacao = 'reservado';
      next.vendido = false;
      next.reservado = true;
      next.status = 'Reservado';
    } else if (neg === 'em_negociacao') {
      next.status_negociacao = 'em_negociacao';
      next.vendido = false;
      next.reservado = false;
      next.status = 'Em Negociação';
    } else if (neg === 'disponivel') {
      next.status_negociacao = 'disponivel';
      next.vendido = false;
      next.reservado = false;
      next.status = next.status_publicacao === 'aprovado' ? 'Publicado' : 'Pendente';
    }
  } else {
    if (typeof body.vendido === 'boolean') {
      next.vendido = body.vendido;
      if (body.vendido) {
        next.reservado = false;
        next.status_negociacao = 'vendido';
        next.status = 'Vendido';
      } else if (!next.reservado) {
        next.status_negociacao = 'disponivel';
        next.status = next.status_publicacao === 'aprovado' ? 'Publicado' : 'Pendente';
      }
    }
    if (typeof body.reservado === 'boolean') {
      next.reservado = body.reservado;
      if (body.reservado) {
        next.vendido = false;
        next.status_negociacao = 'reservado';
        next.status = 'Reservado';
      } else if (!next.vendido) {
        next.status_negociacao = 'disponivel';
        next.status = next.status_publicacao === 'aprovado' ? 'Publicado' : 'Pendente';
      }
    }
  }

  if (
    body.cover_quality_level === 'excelente' ||
    body.cover_quality_level === 'boa' ||
    body.cover_quality_level === 'atencao' ||
    body.cover_quality_level === 'critica'
  ) {
    next.cover_quality_level = body.cover_quality_level;
  }
  if (typeof body.cover_quality_score === 'number' && Number.isFinite(body.cover_quality_score)) {
    next.cover_quality_score = clampInt(body.cover_quality_score, 0, 100, 0);
  }
  if (typeof body.repasse === 'boolean') {
    next.repasse = body.repasse;
  }

  // Owner can resubmit a rejected listing back to pending review after fixing issues
  if (!isAdmin && body.resubmit_for_review === true && existing.status_publicacao === 'reprovado') {
    next.status_publicacao = 'pendente';
    next.status = 'Pendente';
    next.motivo_reprovacao = undefined;
    next.motivos_reprovacao = undefined;
  }

  // Privileged moderation/promotion fields: strictly admin-only
  if (isAdmin) {
    if (typeof body.destaque === 'boolean') next.destaque = body.destaque;
    if (typeof body.verificado === 'boolean') next.verificado = body.verificado;
    if (typeof body.pausado_denuncias === 'boolean') next.pausado_denuncias = body.pausado_denuncias;
    const sanitizedReason =
      body.motivo_reprovacao !== undefined
        ? sanitizeListingText(body.motivo_reprovacao, 240)
        : '';

    if (body.status_publicacao !== undefined) {
      const pub = String(body.status_publicacao).trim().toLowerCase();
      if (pub === 'aprovado' || pub === 'pendente' || pub === 'reprovado' || pub === 'arquivado' || pub === 'rascunho') {
        if (pub === 'reprovado') {
          const effectiveReason = sanitizedReason || sanitizeListingText(existing.motivo_reprovacao, 240);
          if (effectiveReason.length < 5) {
            return {
              ok: false,
              error: 'Informe um motivo de reprovação claro (mínimo de 5 caracteres) para orientar o anunciante.',
            };
          }
          next.status_publicacao = 'reprovado';
          next.status = 'Reprovado';
          next.motivo_reprovacao = effectiveReason;
          next.moderated_by = actor.uid;
          next.moderated_at = new Date().toISOString();
        } else if (pub === 'aprovado') {
          const approvedAt = new Date().toISOString();
          next.status_publicacao = 'aprovado';
          next.status = next.vendido ? 'Vendido' : next.reservado ? 'Reservado' : 'Publicado';
          next.published_at = next.published_at || approvedAt;
          next.republished_at = next.republished_at || next.published_at || approvedAt;
          next.motivo_reprovacao = undefined;
          next.motivos_reprovacao = undefined;
          next.pausado_denuncias = false;
          next.moderated_by = actor.uid;
          next.moderated_at = approvedAt;
        } else if (pub === 'pendente') {
          next.status_publicacao = 'pendente';
          next.status = 'Pendente';
        } else {
          next.status_publicacao = pub;
        }
      }
    } else if (body.motivo_reprovacao !== undefined) {
      next.motivo_reprovacao = sanitizedReason || undefined;
    }
  }

  next.abaixo_fipe = Boolean(next.preco_fipe && next.preco < next.preco_fipe);
  next.alerta_preco_irreal = isUnrealisticPriceBelowFipe(next.preco, next.preco_fipe);

  return { ok: true, updated: next };
}

export function mergeCatalogWithLocalListings(
  baseList: readonly TruckItem[],
  localStore: LocalListingsStoreData
): TruckItem[] {
  const deletedSet = new Set(localStore.deletedIds || []);
  const upsertedMap = localStore.upserted || {};
  const seen = new Set<string>();
  const result: TruckItem[] = [];

  // Put newly created local listings first (newest created_at first)
  const baseIds = new Set(baseList.map((t) => t.id));
  const brandNew = Object.values(upsertedMap)
    .filter((t) => t && t.id && !baseIds.has(t.id) && !deletedSet.has(t.id))
    .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));

  for (const item of brandNew) {
    seen.add(item.id);
    result.push(item);
  }

  for (const item of baseList) {
    if (!item || !item.id || deletedSet.has(item.id) || seen.has(item.id)) continue;
    seen.add(item.id);
    result.push(upsertedMap[item.id] || item);
  }

  return result;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuidString(value: unknown): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

export function stripSupabaseIdPrefix(id: string): string {
  const trimmed = String(id || '').trim();
  return trimmed.startsWith('sb-') ? trimmed.slice(3) : trimmed;
}

export function buildSupabaseListingRow(
  truck: TruckItem,
  options?: {
    tableName?: string;
    knownColumns?: readonly string[] | Set<string>;
    fallbackOwnerUuid?: string | null;
  }
): Record<string, unknown> {
  const rawDbId = stripSupabaseIdPrefix(truck.id);
  const rawUserId = stripSupabaseIdPrefix(truck.user_id || '');
  const resolvedUserId = isUuidString(rawUserId)
    ? rawUserId
    : options?.fallbackOwnerUuid && isUuidString(options.fallbackOwnerUuid)
      ? options.fallbackOwnerUuid
      : null;

  const knownSet = options?.knownColumns
    ? options.knownColumns instanceof Set
      ? options.knownColumns
      : new Set(options.knownColumns)
    : null;

  const tableLower = (options?.tableName || '').trim().toLowerCase();
  const isLegacyTrucksSchema =
    tableLower === 'trucks' ||
    Boolean(knownSet && knownSet.has('whatsapp_clicks') && !knownSet.has('status_publicacao'));
  const isLegacyAnunciosSchema =
    Boolean(knownSet && knownSet.has('ano') && knownSet.has('km') && knownSet.has('fotos'));

  const nowIso = new Date().toISOString();
  const statusCombined = truck.vendido
    ? 'vendido'
    : truck.reservado
      ? 'reservado'
      : truck.status_publicacao || 'pendente';

  let candidate: Record<string, unknown>;

  if (isLegacyTrucksSchema) {
    candidate = {
      ...(isUuidString(rawDbId) ? { id: rawDbId } : {}),
      ...(resolvedUserId ? { user_id: resolvedUserId } : {}),
      titulo: truck.titulo,
      marca: truck.marca || '',
      modelo: truck.modelo || '',
      ano_fabricacao: truck.ano_fabricacao || 2023,
      ano_modelo: truck.ano_modelo || truck.ano_fabricacao || 2023,
      preco: truck.preco || 0,
      cidade: truck.cidade || '',
      estado: truck.estado || 'SP',
      carroceria: truck.carroceria || '',
      tracao: truck.tracao || '6x2',
      quilometragem: String(truck.quilometragem ?? 0),
      motor: truck.motor || '',
      cambio: truck.cambio || 'Automático',
      combustivel: truck.combustivel || 'Diesel',
      cor: truck.cor || '',
      descricao: truck.descricao || '',
      whatsapp: truck.whatsapp || '',
      status: statusCombined,
      destaque: Boolean(truck.destaque),
      vendido: Boolean(truck.vendido),
      views: truck.views || 0,
      visualizacoes: truck.visualizacoes || truck.views || 0,
      whatsapp_clicks: truck.cliques_whatsapp || 0,
      motivo_reprovacao: truck.motivo_reprovacao || null,
      perfil: truck.perfil || 'caminhoes',
      abaixo_fipe: Boolean(truck.abaixo_fipe),
      video_url: truck.video_url || null,
      created_at: truck.created_at || nowIso,
      updated_at: truck.updated_at || nowIso,
    };
  } else if (isLegacyAnunciosSchema) {
    candidate = {
      ...(isUuidString(rawDbId) ? { id: rawDbId } : {}),
      user_id: resolvedUserId,
      revenda_id: isUuidString(truck.revenda_id) ? truck.revenda_id : null,
      titulo: truck.titulo,
      descricao: truck.descricao || '',
      preco: truck.preco || 0,
      marca: truck.marca || '',
      modelo: truck.modelo || '',
      ano: truck.ano_modelo || truck.ano_fabricacao || 2023,
      km: truck.quilometragem || 0,
      cor: truck.cor || '',
      motor: truck.motor || '',
      cambio: truck.cambio || 'Automático',
      categoria: truck.perfil || 'caminhoes',
      estado: truck.estado || 'SP',
      cidade: truck.cidade || '',
      status: truck.status_publicacao === 'aprovado' ? 'approved' : truck.status_publicacao || 'pending',
      fotos: (truck.imagens || []).map((img) => img.image_url),
      telefone_whatsapp: truck.whatsapp || '',
      verificado: Boolean(truck.verificado),
      destaque: Boolean(truck.destaque),
      visualizacoes: truck.visualizacoes || truck.views || 0,
      cliques_whatsapp: truck.cliques_whatsapp || 0,
      created_at: truck.created_at || nowIso,
      updated_at: truck.updated_at || nowIso,
    };
  } else {
    candidate = {
      id: rawDbId || truck.id,
      user_id: truck.user_id,
      revenda_id: truck.revenda_id || null,
      titulo: truck.titulo,
      perfil: truck.perfil || 'caminhoes',
      categoria: truck.perfil || 'caminhoes',
      marca: truck.marca || '',
      modelo: truck.modelo || '',
      ano_fabricacao: truck.ano_fabricacao || 2023,
      ano_modelo: truck.ano_modelo || truck.ano_fabricacao || 2023,
      preco: truck.preco || 0,
      preco_fipe: truck.preco_fipe || null,
      quilometragem: truck.quilometragem || 0,
      combustivel: truck.combustivel || null,
      cambio: truck.cambio || null,
      tracao: truck.tracao || null,
      motor: truck.motor || null,
      carroceria: truck.carroceria || null,
      cor: truck.cor || null,
      cidade: truck.cidade || '',
      estado: truck.estado || 'SP',
      descricao: truck.descricao || '',
      whatsapp: truck.whatsapp || '',
      status: statusCombined,
      status_publicacao: truck.status_publicacao || 'pendente',
      status_negociacao: truck.status_negociacao || 'disponivel',
      motivo_reprovacao: truck.motivo_reprovacao || null,
      vendido: Boolean(truck.vendido),
      reservado: Boolean(truck.reservado),
      destaque: Boolean(truck.destaque),
      verificado: Boolean(truck.verificado),
      abaixo_fipe: Boolean(truck.abaixo_fipe),
      imagem_principal: truck.imagens?.[0]?.image_url || null,
      galeria_imagens: (truck.imagens || []).map((img) => img.image_url),
      created_at: truck.created_at || nowIso,
      updated_at: truck.updated_at || nowIso,
      published_at: truck.published_at || null,
    };
  }

  if (knownSet && knownSet.size > 0) {
    const filtered: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(candidate)) {
      if (knownSet.has(k)) {
        filtered[k] = v;
      }
    }
    return filtered;
  }

  return candidate;
}

