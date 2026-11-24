import type { StatusNegociacao, TruckItem, UserProfile, UserRole } from '../types';
import { BRAZILIAN_UFS, normalizeWhatsappNumber } from './accessControl';

export const ALLOWED_NEGOTIATION_STATUSES: readonly StatusNegociacao[] = [
  'disponivel',
  'reservado',
  'em_negociacao',
  'vendido',
] as const;

export interface TruckEditFormInput {
  titulo: string;
  preco: number | string;
  preco_fipe?: number | string | null;
  quilometragem: number | string;
  cidade: string;
  estado: string;
  descricao: string;
  whatsapp: string;
  status_negociacao: StatusNegociacao;
  abaixo_fipe: boolean;
  destaque?: boolean;
  verificado?: boolean;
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

  const quilometragem = parseNumericInput(input.quilometragem);
  if (quilometragem === null || quilometragem < 0 || quilometragem > 10_000_000) {
    return {
      ok: false,
      error: 'Informe uma quilometragem válida (0 ou maior).',
    };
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
    quilometragem: Math.round(quilometragem),
    cidade,
    estado,
    descricao,
    whatsapp,
    abaixo_fipe: Boolean(input.abaixo_fipe),
    ...negotiationState,
  };

  if (options?.allowAdminFlags) {
    updates.destaque =
      typeof input.destaque === 'boolean' ? input.destaque : originalTruck.destaque;
    updates.verificado =
      typeof input.verificado === 'boolean' ? input.verificado : originalTruck.verificado;
  }

  return { ok: true, updates };
}
