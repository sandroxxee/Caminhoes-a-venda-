import type { CategoriaVeiculo, StatusNegociacao, TruckImage, TruckItem, UserProfile, UserRole } from '../types';
import { BRAZILIAN_UFS, normalizeWhatsappNumber } from './accessControl';
import { VALID_VEHICLE_CATEGORIES } from '../data/vehicleCatalog';

export const ALLOWED_NEGOTIATION_STATUSES: readonly StatusNegociacao[] = [
  'disponivel',
  'reservado',
  'em_negociacao',
  'vendido',
] as const;

export interface TruckEditFormInput {
  titulo: string;
  marca?: string;
  modelo?: string;
  perfil?: CategoriaVeiculo;
  ano_fabricacao?: number | string;
  ano_modelo?: number | string;
  tracao?: string;
  cambio?: string;
  motor?: string;
  carroceria?: string;
  combustivel?: string;
  cor?: string;
  preco: number | string;
  preco_fipe?: number | string | null;
  quilometragem?: number | string | null;
  mostrar_quilometragem?: boolean;
  cidade: string;
  estado: string;
  descricao: string;
  whatsapp: string;
  status_negociacao: StatusNegociacao;
  abaixo_fipe: boolean;
  destaque?: boolean;
  verificado?: boolean;
  imagens?: Array<TruckImage | string>;
}

export interface MissingTruckSpecItem {
  key:
    | 'fotos'
    | 'marca'
    | 'modelo'
    | 'perfil'
    | 'carroceria'
    | 'tracao'
    | 'cambio'
    | 'motor'
    | 'cor'
    | 'quilometragem';
  label: string;
}

/**
 * Checks whether a specification value is empty or uses a generic placeholder
 * like "Não informado", "Não informada", "Novo / Zero", or "-".
 */
export function isBlankOrPlaceholderSpec(value?: string | null): boolean {
  if (typeof value !== 'string') return true;
  const trimmed = value.trim();
  if (!trimmed) return true;
  return /^(n[aã]o\s+informad[oa]|sem\s+informa[cç][aã]o|novo\s*\/\s*zero|-|n\/a)$/i.test(trimmed);
}

/**
 * Cleans a specification string so placeholders like "Não informado" are normalized to empty string.
 */
export function cleanSpecString(value?: string | null): string {
  if (isBlankOrPlaceholderSpec(value)) return '';
  return (value || '').trim();
}

/**
 * Returns the list of blank or unconfigured technical fields on a truck listing
 * so the platform can notify the advertiser to complete them via the Edit modal.
 */
export function getMissingTruckSpecs(
  truck: Partial<TruckItem> | null | undefined
): MissingTruckSpecItem[] {
  if (!truck) return [];
  const missing: MissingTruckSpecItem[] = [];

  if (!Array.isArray(truck.imagens) || truck.imagens.length === 0) {
    missing.push({ key: 'fotos', label: 'Fotos do anúncio' });
  }
  if (isBlankOrPlaceholderSpec(truck.marca)) {
    missing.push({ key: 'marca', label: 'Marca' });
  }
  if (isBlankOrPlaceholderSpec(truck.modelo)) {
    missing.push({ key: 'modelo', label: 'Modelo' });
  }
  if (isBlankOrPlaceholderSpec(truck.perfil)) {
    missing.push({ key: 'perfil', label: 'Categoria' });
  }
  if (isBlankOrPlaceholderSpec(truck.carroceria)) {
    missing.push({ key: 'carroceria', label: 'Carroceria' });
  }
  if (isBlankOrPlaceholderSpec(truck.tracao)) {
    missing.push({ key: 'tracao', label: 'Tração' });
  }
  if (isBlankOrPlaceholderSpec(truck.cambio)) {
    missing.push({ key: 'cambio', label: 'Transmissão / Câmbio' });
  }
  if (isBlankOrPlaceholderSpec(truck.motor)) {
    missing.push({ key: 'motor', label: 'Potência' });
  }
  if (isBlankOrPlaceholderSpec(truck.cor)) {
    missing.push({ key: 'cor', label: 'Cor' });
  }
  if (!Number.isFinite(truck.quilometragem) || (truck.quilometragem ?? 0) <= 0) {
    missing.push({ key: 'quilometragem', label: 'Quilometragem' });
  }

  return missing;
}

export interface NegotiationBadgeInfo {
  status: StatusNegociacao;
  label: string;
  shortLabel: string;
  tone: 'emerald' | 'amber' | 'sky' | 'red';
}

/**
 * Checks whether the active authenticated user can edit or toggle reservation
 * on a given truck listing (owner of the listing or active admin).
 */
export function canUserEditTruck(
  truck: Pick<TruckItem, 'user_id'> | null | undefined,
  currentUser: Pick<UserProfile, 'id' | 'ativo' | 'role'> | null | undefined,
  userRole: UserRole | 'visitante'
): boolean {
  if (!truck || !currentUser || !currentUser.ativo) return false;
  if (userRole === 'admin' && currentUser.role === 'admin') return true;
  return Boolean(truck.user_id && currentUser.id === truck.user_id);
}

/**
 * Checks whether the active user is allowed to see and launch creative/marketing tools
 * ("Criar Arte", "Criar Vídeo", "Artes & Reels IA", "Cartão OG", "Kit Redes Sociais")
 * for a specific truck listing.
 * Strictly requires the user to be the creator/owner of the listing (or an active admin).
 */
export function canUserManageTruckMedia(
  truck: Pick<TruckItem, 'user_id'> | null | undefined,
  currentUser: Pick<UserProfile, 'id' | 'ativo' | 'role'> | null | undefined,
  userRole: UserRole | 'visitante'
): boolean {
  if (!canUserEditTruck(truck, currentUser, userRole)) return false;
  if (userRole === 'admin' && currentUser?.role === 'admin') return true;
  return userRole === 'vendedor' || userRole === 'revenda';
}

/**
 * Filters a list of truck listings so that creative studios (Estúdio de Artes,
 * Estúdio de Vídeo, Laboratório Visual IA) ONLY expose listings created by the
 * authenticated account (or all listings when logged in as an active admin).
 * Never falls back to other accounts' listings.
 */
export function filterOwnedOrAdminTrucks<T extends Pick<TruckItem, 'user_id'>>(
  trucks: readonly T[],
  currentUser: Pick<UserProfile, 'id' | 'ativo' | 'role'> | null | undefined,
  userRole: UserRole | 'visitante'
): T[] {
  if (!currentUser || !currentUser.ativo) return [];
  if (userRole === 'admin' && currentUser.role === 'admin') {
    return [...trucks];
  }
  if (userRole !== 'vendedor' && userRole !== 'revenda') {
    return [];
  }
  return trucks.filter((t) => Boolean(t.user_id && t.user_id === currentUser.id));
}

/**
 * Resolves consistent negotiation status + boolean flags (`reservado`, `vendido`)
 * so states never contradict each other.
 */
export function resolveNegotiationStateUpdate(
  status: StatusNegociacao
): Pick<TruckItem, 'status_negociacao' | 'reservado' | 'vendido'> {
  if (status === 'reservado') {
    return {
      status_negociacao: 'reservado',
      reservado: true,
      vendido: false,
    };
  }
  if (status === 'vendido') {
    return {
      status_negociacao: 'vendido',
      reservado: false,
      vendido: true,
    };
  }
  if (status === 'em_negociacao') {
    return {
      status_negociacao: 'em_negociacao',
      reservado: false,
      vendido: false,
    };
  }
  return {
    status_negociacao: 'disponivel',
    reservado: false,
    vendido: false,
  };
}

/**
 * Derives the effective negotiation status from a truck record, accounting for
 * legacy boolean flags (`vendido`, `reservado`) and `status_negociacao`.
 */
export function getEffectiveNegotiationStatus(
  truck: Pick<TruckItem, 'status_negociacao' | 'reservado' | 'vendido'>
): StatusNegociacao {
  if (truck.vendido || truck.status_negociacao === 'vendido') return 'vendido';
  if (truck.reservado || truck.status_negociacao === 'reservado') return 'reservado';
  if (truck.status_negociacao === 'em_negociacao') return 'em_negociacao';
  return 'disponivel';
}

export function getNegotiationStatusBadge(
  truck: Pick<TruckItem, 'status_negociacao' | 'reservado' | 'vendido'>
): NegotiationBadgeInfo {
  const status = getEffectiveNegotiationStatus(truck);
  switch (status) {
    case 'vendido':
      return {
        status: 'vendido',
        label: 'Vendido',
        shortLabel: 'Vendido',
        tone: 'red',
      };
    case 'reservado':
      return {
        status: 'reservado',
        label: 'Reservado',
        shortLabel: 'Reservado',
        tone: 'amber',
      };
    case 'em_negociacao':
      return {
        status: 'em_negociacao',
        label: 'Em Negociação',
        shortLabel: 'Negociando',
        tone: 'sky',
      };
    default:
      return {
        status: 'disponivel',
        label: 'Disponível',
        shortLabel: 'Disponível',
        tone: 'emerald',
      };
  }
}

function parseNumericInput(raw: unknown): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const cleaned = trimmed
    .replace(/[R$\s]/g, '')
    .replace(/\.(?=\d{3}(?:[.,]|$))/g, '')
    .replace(',', '.');
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

/**
 * Validates and normalizes edits made in EditTruckModal before dispatching `updateTruck`.
 */
export function validateAndNormalizeTruckEdit(
  input: TruckEditFormInput,
  originalTruck: TruckItem,
  options?: { allowAdminFlags?: boolean }
): { ok: true; updates: Partial<TruckItem> } | { ok: false; error: string } {
  const titulo = typeof input.titulo === 'string' ? input.titulo.trim() : '';
  if (titulo.length < 3 || titulo.length > 140) {
    return {
      ok: false,
      error: 'O título do anúncio deve ter entre 3 e 140 caracteres.',
    };
  }

  const preco = parseNumericInput(input.preco);
  if (preco === null || preco <= 0 || preco > 50_000_000) {
    return {
      ok: false,
      error: 'Informe um preço de venda válido maior que zero.',
    };
  }

  let precoFipe: number | undefined;
  const rawFipe = input.preco_fipe;
  const hasFipe =
    rawFipe !== undefined &&
    rawFipe !== null &&
    !(typeof rawFipe === 'string' && rawFipe.trim() === '') &&
    rawFipe !== 0;

  if (hasFipe) {
    const parsedFipe = parseNumericInput(rawFipe);
    if (parsedFipe === null || parsedFipe < 0 || parsedFipe > 50_000_000) {
      return {
        ok: false,
        error: 'Informe um valor FIPE válido ou deixe em branco.',
      };
    }
    precoFipe = Math.round(parsedFipe);
  }

  // Quilometragem is optional: when mostrar_quilometragem is false or value is left blank, store 0 (hidden on public card)
  let quilometragem = 0;
  const rawKm = input.quilometragem;
  const isKmBlank =
    input.mostrar_quilometragem === false ||
    rawKm === undefined ||
    rawKm === null ||
    (typeof rawKm === 'string' && rawKm.trim() === '');

  if (!isKmBlank) {
    const parsedKm = parseNumericInput(rawKm);
    if (parsedKm === null || parsedKm < 0 || parsedKm > 10_000_000) {
      return {
        ok: false,
        error: 'Informe uma quilometragem válida ou desmarque para ocultar no anúncio.',
      };
    }
    quilometragem = Math.round(parsedKm);
  }

  const cidade = typeof input.cidade === 'string' ? input.cidade.trim() : '';
  if (cidade.length < 2 || cidade.length > 80) {
    return {
      ok: false,
      error: 'Informe uma cidade válida (mínimo 2 caracteres).',
    };
  }

  const estado = typeof input.estado === 'string' ? input.estado.trim().toUpperCase() : '';
  if (!(BRAZILIAN_UFS as readonly string[]).includes(estado)) {
    return {
      ok: false,
      error: 'Selecione uma UF brasileira válida.',
    };
  }

  const descricao = typeof input.descricao === 'string' ? input.descricao.trim() : '';
  if (descricao.length < 5 || descricao.length > 4000) {
    return {
      ok: false,
      error: 'A descrição deve ter entre 5 e 4000 caracteres.',
    };
  }

  const whatsapp = normalizeWhatsappNumber(input.whatsapp);
  if (!whatsapp) {
    return {
      ok: false,
      error: 'Informe um número de WhatsApp válido com DDD (ex.: 11 99999-9999).',
    };
  }

  const requestedStatus = ALLOWED_NEGOTIATION_STATUSES.includes(input.status_negociacao)
    ? input.status_negociacao
    : 'disponivel';
  const negotiationState = resolveNegotiationStateUpdate(requestedStatus);

  const updates: Partial<TruckItem> = {
    titulo,
    preco: Math.round(preco),
    preco_fipe: precoFipe,
    quilometragem,
    cidade,
    estado,
    descricao,
    whatsapp,
    abaixo_fipe: Boolean(input.abaixo_fipe),
    ...negotiationState,
  };

  if (input.marca !== undefined) {
    updates.marca = cleanSpecString(input.marca) || originalTruck.marca;
  }
  if (input.modelo !== undefined) {
    updates.modelo = cleanSpecString(input.modelo) || originalTruck.modelo;
  }
  if (
    input.perfil !== undefined &&
    (VALID_VEHICLE_CATEGORIES as readonly string[]).includes(input.perfil)
  ) {
    updates.perfil = input.perfil;
  }
  if (input.ano_fabricacao !== undefined) {
    const parsedAnoFab = parseNumericInput(input.ano_fabricacao);
    if (parsedAnoFab !== null && parsedAnoFab >= 1950 && parsedAnoFab <= 2035) {
      updates.ano_fabricacao = Math.round(parsedAnoFab);
    }
  }
  if (input.ano_modelo !== undefined) {
    const parsedAnoMod = parseNumericInput(input.ano_modelo);
    if (parsedAnoMod !== null && parsedAnoMod >= 1950 && parsedAnoMod <= 2035) {
      updates.ano_modelo = Math.round(parsedAnoMod);
    }
  }
  if (input.tracao !== undefined) {
    updates.tracao = cleanSpecString(input.tracao);
  }
  if (input.cambio !== undefined) {
    updates.cambio = cleanSpecString(input.cambio);
  }
  if (input.motor !== undefined) {
    updates.motor = cleanSpecString(input.motor);
  }
  if (input.carroceria !== undefined) {
    updates.carroceria = cleanSpecString(input.carroceria);
  }
  if (input.combustivel !== undefined) {
    updates.combustivel = cleanSpecString(input.combustivel);
  }
  if (input.cor !== undefined) {
    updates.cor = cleanSpecString(input.cor);
  }
  if (Array.isArray(input.imagens)) {
    const validImgs = input.imagens
      .map((img, idx) => {
        if (typeof img === 'string') {
          const url = img.trim();
          return url
            ? { id: `img-${idx + 1}`, image_url: url, principal: idx === 0, ordem: idx + 1 }
            : null;
        }
        if (img && typeof img.image_url === 'string' && img.image_url.trim().length > 0) {
          return {
            id: img.id || `img-${idx + 1}`,
            image_url: img.image_url.trim(),
            principal: Boolean(img.principal),
            ordem: idx + 1,
          };
        }
        return null;
      })
      .filter((img): img is NonNullable<typeof img> => img !== null);
    if (validImgs.length > 0 && !validImgs.some((img) => img.principal)) {
      validImgs[0].principal = true;
    }
    updates.imagens = validImgs;
  }

  if (options?.allowAdminFlags) {
    updates.destaque =
      typeof input.destaque === 'boolean' ? input.destaque : originalTruck.destaque;
    updates.verificado =
      typeof input.verificado === 'boolean' ? input.verificado : originalTruck.verificado;
  }

  return { ok: true, updates };
}

