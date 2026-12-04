import type { UserRole } from '../types';

export type PartnerLeadServiceType =
  | 'financiamento'
  | 'seguro_rastreamento'
  | 'laudo_vistoria';

export type PartnerLeadStatus =
  | 'novo'
  | 'em_contato'
  | 'encaminhado_parceiro'
  | 'fechado'
  | 'descartado';

export type PartnerLeadOperationType =
  | 'rodoviario_longo'
  | 'regional'
  | 'urbano'
  | 'agricola';

export type PartnerLeadInspectionKind =
  | 'consulta_historico'
  | 'vistoria_cautelar_presencial'
  | 'ambos';

export type PartnerLeadUrgency = 'imediata' | 'esta_semana' | 'pesquisando';

export interface PartnerLeadDetails {
  // Financiamento
  entradaInformada?: number;
  prazoMeses?: number;
  parcelaEstimada?: number;
  taxaMensalReferencia?: number;
  possuiCaminhaoOuAntt?: boolean;
  tipoPessoa?: 'pf' | 'pj';
  // Seguro & rastreamento
  cepPernoite?: string;
  tipoOperacao?: PartnerLeadOperationType;
  coberturas?: string[];
  // Laudo & procedência
  tipoServicoLaudo?: PartnerLeadInspectionKind;
  urgencia?: PartnerLeadUrgency;
}

export interface PartnerLeadRecord {
  id: string;
  protocolo: string;
  serviceType: PartnerLeadServiceType;
  status: PartnerLeadStatus;
  truckId: string;
  truckTitle: string;
  truckPrice: number;
  truckCityUf: string;
  truckOwnerId: string | null;
  revendaId: string | null;
  buyerName: string;
  buyerPhone: string;
  buyerCityUf: string;
  buyerNotes: string;
  details: PartnerLeadDetails;
  lgpdConsent: true;
  lgpdConsentAt: string;
  lgpdConsentText: string;
  operatorNotes: string;
  createdAt: string;
  updatedAt: string;
  updatedByUserId: string | null;
}

export interface PartnerLeadCreateInput {
  serviceType: PartnerLeadServiceType;
  truckId: string;
  buyerName: string;
  buyerPhone: string;
  buyerCityUf?: string;
  buyerNotes?: string;
  lgpdConsent: boolean;
  details?: PartnerLeadDetails;
}

export interface PartnerLeadUpdateInput {
  status?: PartnerLeadStatus;
  operatorNotes?: string;
}

export interface PartnerLeadActor {
  id: string;
  role: UserRole;
}

export interface PartnerLeadSummary {
  total: number;
  novos: number;
  byService: Record<PartnerLeadServiceType, number>;
  byStatus: Record<PartnerLeadStatus, number>;
}

export const PARTNER_LGPD_CONSENT_TEXT =
  'Autorizo o compartilhamento dos meus dados de contato e do veículo de interesse com o anunciante e parceiros credenciados (correspondentes bancários, corretoras de seguro/rastreamento ou empresas de vistoria cautelar) exclusivamente para retorno desta cotação, conforme a LGPD (Lei nº 13.709/2018). Entendo que o portal Caminhões à Venda não é banco, seguradora ou vistoriadora.';

export const VALID_PARTNER_SERVICE_TYPES: readonly PartnerLeadServiceType[] = [
  'financiamento',
  'seguro_rastreamento',
  'laudo_vistoria',
] as const;

export const VALID_PARTNER_LEAD_STATUSES: readonly PartnerLeadStatus[] = [
  'novo',
  'em_contato',
  'encaminhado_parceiro',
  'fechado',
  'descartado',
] as const;

export const VALID_COVERAGE_OPTIONS: readonly string[] = [
  'casco',
  'carga_rctrc',
  'protecao_veicular',
  'rastreador',
] as const;

export const VALID_OPERATION_TYPES: readonly PartnerLeadOperationType[] = [
  'rodoviario_longo',
  'regional',
  'urbano',
  'agricola',
] as const;

export const VALID_INSPECTION_KINDS: readonly PartnerLeadInspectionKind[] = [
  'consulta_historico',
  'vistoria_cautelar_presencial',
  'ambos',
] as const;

export const VALID_URGENCY_OPTIONS: readonly PartnerLeadUrgency[] = [
  'imediata',
  'esta_semana',
  'pesquisando',
] as const;

export const PARTNER_LEAD_SERVICE_LABELS: Record<PartnerLeadServiceType, string> = {
  financiamento: 'Pré-Análise de Financiamento',
  seguro_rastreamento: 'Seguro, Proteção & Rastreador',
  laudo_vistoria: 'Laudo Cautelar & Procedência',
};

export const PARTNER_LEAD_STATUS_LABELS: Record<PartnerLeadStatus, string> = {
  novo: 'Novo',
  em_contato: 'Em contato',
  encaminhado_parceiro: 'Encaminhado ao parceiro',
  fechado: 'Fechado',
  descartado: 'Descartado',
};

export const PARTNER_COVERAGE_LABELS: Record<string, string> = {
  casco: 'Seguro Casco / Terceiros',
  carga_rctrc: 'Seguro de Carga (RCTR-C / RC-DC)',
  protecao_veicular: 'Proteção Veicular',
  rastreador: 'Rastreador Satelital / GSM',
};

export const PARTNER_OPERATION_LABELS: Record<PartnerLeadOperationType, string> = {
  rodoviario_longo: 'Rodoviário longa distância',
  regional: 'Regional / Interestadual curto',
  urbano: 'Urbano / Distribuição',
  agricola: 'Agrícola / Safra / Florestal',
};

export const PARTNER_INSPECTION_LABELS: Record<PartnerLeadInspectionKind, string> = {
  consulta_historico: 'Consulta de histórico (leilão, sinistro, gravame)',
  vistoria_cautelar_presencial: 'Vistoria cautelar presencial',
  ambos: 'Consulta de histórico + vistoria cautelar',
};

export function sanitizeLeadText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

export function normalizeBrazilianPhoneDigits(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\D/g, '').slice(0, 15);
}

export function normalizeCepDigits(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\D/g, '').slice(0, 8);
}

export function formatBrazilianPhone(digits: string): string {
  const clean = digits.replace(/\D/g, '');
  const local = clean.startsWith('55') && clean.length >= 12 ? clean.slice(2) : clean;
  if (local.length === 11) {
    return `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}`;
  }
  if (local.length === 10) {
    return `(${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}`;
  }
  return clean;
}

export function buildPartnerLeadProtocol(
  serviceType: PartnerLeadServiceType,
  id: string
): string {
  const prefix =
    serviceType === 'financiamento'
      ? 'FIN'
      : serviceType === 'seguro_rastreamento'
        ? 'SEG'
        : 'LAU';
  const suffix = id.replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase() || '000000';
  return `${prefix}-${suffix}`;
}

function clampSafeMoney(value: unknown, max = 50_000_000): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  if (value < 0) return undefined;
  return Math.min(Math.round(value * 100) / 100, max);
}

export function validatePartnerLeadCreateInput(
  raw: unknown
):
  | {
      ok: true;
      data: {
        serviceType: PartnerLeadServiceType;
        truckId: string;
        buyerName: string;
        buyerPhone: string;
        buyerCityUf: string;
        buyerNotes: string;
        lgpdConsent: true;
        details: PartnerLeadDetails;
      };
    }
  | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Dados da solicitação inválidos.' };
  }

  const body = raw as Record<string, unknown>;
  const serviceType = body.serviceType as PartnerLeadServiceType;
  if (!VALID_PARTNER_SERVICE_TYPES.includes(serviceType)) {
    return { ok: false, error: 'Tipo de serviço de parceiro inválido.' };
  }

  if (body.lgpdConsent !== true) {
    return {
      ok: false,
      error:
        'É obrigatório confirmar o consentimento LGPD antes de enviar seus dados para cotação.',
    };
  }

  const truckId = sanitizeLeadText(body.truckId, 120);
  if (!truckId) {
    return { ok: false, error: 'Selecione um anúncio válido para solicitar a cotação.' };
  }

  const buyerName = sanitizeLeadText(body.buyerName, 100);
  if (buyerName.length < 2) {
    return { ok: false, error: 'Informe seu nome completo (mínimo 2 caracteres).' };
  }

  const buyerPhone = normalizeBrazilianPhoneDigits(body.buyerPhone);
  if (buyerPhone.length < 10 || buyerPhone.length > 13) {
    return {
      ok: false,
      error: 'Informe um WhatsApp ou telefone válido com DDD (10 a 13 dígitos).',
    };
  }

  const buyerCityUf = sanitizeLeadText(body.buyerCityUf, 80);
  const buyerNotes = sanitizeLeadText(body.buyerNotes, 500);

  const rawDetails =
    body.details && typeof body.details === 'object'
      ? (body.details as Record<string, unknown>)
      : {};
  const details: PartnerLeadDetails = {};

  if (serviceType === 'financiamento') {
    const entrada = clampSafeMoney(rawDetails.entradaInformada);
    if (entrada !== undefined) details.entradaInformada = entrada;

    if (typeof rawDetails.prazoMeses === 'number' && Number.isFinite(rawDetails.prazoMeses)) {
      const prazo = Math.round(rawDetails.prazoMeses);
      if (prazo >= 6 && prazo <= 120) details.prazoMeses = prazo;
    }

    const parcela = clampSafeMoney(rawDetails.parcelaEstimada, 5_000_000);
    if (parcela !== undefined) details.parcelaEstimada = parcela;

    if (
      typeof rawDetails.taxaMensalReferencia === 'number' &&
      Number.isFinite(rawDetails.taxaMensalReferencia) &&
      rawDetails.taxaMensalReferencia >= 0 &&
      rawDetails.taxaMensalReferencia <= 15
    ) {
      details.taxaMensalReferencia = Math.round(rawDetails.taxaMensalReferencia * 100) / 100;
    }

    if (typeof rawDetails.possuiCaminhaoOuAntt === 'boolean') {
      details.possuiCaminhaoOuAntt = rawDetails.possuiCaminhaoOuAntt;
    }

    if (rawDetails.tipoPessoa === 'pf' || rawDetails.tipoPessoa === 'pj') {
      details.tipoPessoa = rawDetails.tipoPessoa;
    }
  } else if (serviceType === 'seguro_rastreamento') {
    const cep = normalizeCepDigits(rawDetails.cepPernoite);
    if (cep && cep.length !== 8) {
      return { ok: false, error: 'CEP de pernoite inválido. Informe 8 dígitos ou deixe em branco.' };
    }
    if (cep) details.cepPernoite = cep;

    if (
      typeof rawDetails.tipoOperacao === 'string' &&
      VALID_OPERATION_TYPES.includes(rawDetails.tipoOperacao as PartnerLeadOperationType)
    ) {
      details.tipoOperacao = rawDetails.tipoOperacao as PartnerLeadOperationType;
    }

    if (Array.isArray(rawDetails.coberturas)) {
      const cleaned = Array.from(
        new Set(
          rawDetails.coberturas.filter(
            (item): item is string =>
              typeof item === 'string' && VALID_COVERAGE_OPTIONS.includes(item)
          )
        )
      );
      if (cleaned.length === 0) {
        return {
          ok: false,
          error: 'Selecione ao menos uma cobertura (Seguro, Proteção Veicular ou Rastreador).',
        };
      }
      details.coberturas = cleaned;
    } else {
      details.coberturas = ['casco'];
    }
  } else if (serviceType === 'laudo_vistoria') {
    if (
      typeof rawDetails.tipoServicoLaudo === 'string' &&
      VALID_INSPECTION_KINDS.includes(rawDetails.tipoServicoLaudo as PartnerLeadInspectionKind)
    ) {
      details.tipoServicoLaudo = rawDetails.tipoServicoLaudo as PartnerLeadInspectionKind;
    } else {
      details.tipoServicoLaudo = 'ambos';
    }

    if (
      typeof rawDetails.urgencia === 'string' &&
      VALID_URGENCY_OPTIONS.includes(rawDetails.urgencia as PartnerLeadUrgency)
    ) {
      details.urgencia = rawDetails.urgencia as PartnerLeadUrgency;
    }
  }

  return {
    ok: true,
    data: {
      serviceType,
      truckId,
      buyerName,
      buyerPhone,
      buyerCityUf,
      buyerNotes,
      lgpdConsent: true,
      details,
    },
  };
}

export function validatePartnerLeadUpdateInput(
  raw: unknown
):
  | { ok: true; data: PartnerLeadUpdateInput }
  | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Payload de atualização inválido.' };
  }

  const body = raw as Record<string, unknown>;
  const data: PartnerLeadUpdateInput = {};

  if (body.status !== undefined) {
    if (
      typeof body.status !== 'string' ||
      !VALID_PARTNER_LEAD_STATUSES.includes(body.status as PartnerLeadStatus)
    ) {
      return { ok: false, error: 'Status do lead inválido.' };
    }
    data.status = body.status as PartnerLeadStatus;
  }

  if (body.operatorNotes !== undefined) {
    if (typeof body.operatorNotes !== 'string') {
      return { ok: false, error: 'Observação interna inválida.' };
    }
    data.operatorNotes = sanitizeLeadText(body.operatorNotes, 600);
  }

  if (data.status === undefined && data.operatorNotes === undefined) {
    return { ok: false, error: 'Informe o status ou uma observação para atualizar o lead.' };
  }

  return { ok: true, data };
}

export function canActorManagePartnerLead(
  lead: Pick<PartnerLeadRecord, 'truckOwnerId' | 'revendaId'>,
  actor: PartnerLeadActor | null | undefined
): boolean {
  if (!actor || !actor.id) return false;
  if (actor.role === 'admin') return true;
  if (actor.role === 'vendedor' || actor.role === 'revenda') {
    return lead.truckOwnerId === actor.id || lead.revendaId === actor.id;
  }
  return false;
}

export function filterPartnerLeadsForActor(
  leads: readonly PartnerLeadRecord[],
  actor: PartnerLeadActor | null | undefined
): PartnerLeadRecord[] {
  if (!actor || !actor.id) return [];
  if (actor.role === 'admin') return [...leads];
  if (actor.role === 'vendedor' || actor.role === 'revenda') {
    return leads.filter((lead) => canActorManagePartnerLead(lead, actor));
  }
  return [];
}

export function summarizePartnerLeads(
  leads: readonly PartnerLeadRecord[]
): PartnerLeadSummary {
  const byService: Record<PartnerLeadServiceType, number> = {
    financiamento: 0,
    seguro_rastreamento: 0,
    laudo_vistoria: 0,
  };
  const byStatus: Record<PartnerLeadStatus, number> = {
    novo: 0,
    em_contato: 0,
    encaminhado_parceiro: 0,
    fechado: 0,
    descartado: 0,
  };

  for (const lead of leads) {
    if (lead.serviceType in byService) byService[lead.serviceType] += 1;
    if (lead.status in byStatus) byStatus[lead.status] += 1;
  }

  return {
    total: leads.length,
    novos: byStatus.novo,
    byService,
    byStatus,
  };
}
