import type { BankValuationLetter, TruckItem, UserRole } from '../types';
import type { SalesContractData, ContractPaymentMode } from './salesContract';
import { CONTRACT_PAYMENT_MODES } from './salesContract';
import type { SalesReceiptData, PaymentMethodOption } from './salesReceipt';
import { PAYMENT_METHOD_OPTIONS, formatBrazilianDocument } from './salesReceipt';
import type { IntermediationAuthData } from './intermediationAuth';
import { normalizeWhatsappNumber } from './accessControl';
import { formatCurrencyBRL } from './bankValuation';

export type DocumentFillType = 'contrato' | 'recibo' | 'autorizacao' | 'carta_bancaria';

export type DocumentFillStatus = 'aguardando' | 'preenchido' | 'finalizado' | 'expirado';

export interface DocumentFillVehicleSnapshot {
  anuncioId: string;
  titulo: string;
  marca: string;
  modelo: string;
  anoFabricacao: number;
  anoModelo: number;
  preco: number;
  cidade: string;
  estado: string;
  tracao?: string;
  carroceria?: string;
  quilometragem?: number;
  thumbnailUrl?: string;
}

export interface DocumentFillSellerDisplay {
  nome: string;
  empresa?: string;
  whatsapp?: string;
  cidadeEstado?: string;
}

export interface DocumentFillSubmittedData {
  nomeCompleto: string;
  cpfCnpj: string;
  rgIeCnh: string;
  telefone: string;
  email: string;
  endereco: string;
  cidadeUf: string;
  // Optional vehicle document fields the client/owner may complete
  placa: string;
  renavam: string;
  chassi: string;
  cor: string;
  // Document-specific optional fields
  formaPagamentoPreferida: string;
  valorMinimoAutorizado: number | null;
  bancoInstituicao: string;
  agenciaGerente: string;
  pendenciasObservacoes: string;
  consentimentoConfirmado: boolean;
}

export interface DocumentFillRequest {
  id: string;
  token: string;
  documentType: DocumentFillType;
  anuncioId: string;
  ownerUserId: string;
  ownerRevendaId: string | null;
  status: DocumentFillStatus;
  vehicleSnapshot: DocumentFillVehicleSnapshot;
  sellerDisplay: DocumentFillSellerDisplay;
  recipientName: string;
  recipientWhatsapp: string;
  requestNote: string;
  askVehicleDocs: boolean;
  submittedData: DocumentFillSubmittedData | null;
  createdAtIso: string;
  expiresAtIso: string;
  submittedAtIso?: string;
  finalizedAtIso?: string;
}

export interface PublicDocumentFillView {
  token: string;
  documentType: DocumentFillType;
  documentLabel: string;
  status: DocumentFillStatus;
  vehicleSnapshot: DocumentFillVehicleSnapshot;
  sellerDisplay: DocumentFillSellerDisplay;
  recipientName: string;
  requestNote: string;
  askVehicleDocs: boolean;
  expiresAtIso: string;
  submittedAtIso?: string;
}

export const DOCUMENT_FILL_TYPE_LABELS: Record<DocumentFillType, string> = {
  contrato: 'Contrato de Compra e Venda',
  recibo: 'Recibo de Compra e Venda',
  autorizacao: 'Autorização de Divulgação e Intermediação',
  carta_bancaria: 'Carta de Avaliação Bancária',
};

export const DOCUMENT_FILL_CLIENT_ROLE_LABELS: Record<DocumentFillType, string> = {
  contrato: 'Comprador (Outorgado)',
  recibo: 'Comprador',
  autorizacao: 'Proprietário do Veículo',
  carta_bancaria: 'Cliente / Proponente do Financiamento',
};

export function sanitizeFillText(value: unknown, maxLen = 240): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function isValidDocumentFillType(value: unknown): value is DocumentFillType {
  return (
    value === 'contrato' ||
    value === 'recibo' ||
    value === 'autorizacao' ||
    value === 'carta_bancaria'
  );
}

export function isValidFillToken(token: unknown): token is string {
  return typeof token === 'string' && /^[A-Za-z0-9_-]{24,80}$/.test(token.trim());
}

export function isDocumentFillExpired(request: Pick<DocumentFillRequest, 'expiresAtIso' | 'status'>, now = Date.now()): boolean {
  if (request.status === 'expirado') return true;
  if (request.status === 'preenchido' || request.status === 'finalizado') return false;
  const exp = Date.parse(request.expiresAtIso);
  return Number.isFinite(exp) && exp < now;
}

export function canActorManageDocumentFillRequest(
  req: Pick<DocumentFillRequest, 'ownerUserId' | 'ownerRevendaId'>,
  actor: { id: string; role: UserRole } | null
): boolean {
  if (!actor) return false;
  if (actor.role === 'admin') return true;
  if (req.ownerUserId && req.ownerUserId === actor.id) return true;
  if (req.ownerRevendaId && req.ownerRevendaId === actor.id) return true;
  return false;
}

export function buildVehicleSnapshotFromTruck(truck: TruckItem): DocumentFillVehicleSnapshot {
  const ordered = [...(truck.imagens || [])].sort((a, b) => {
    if (a.principal && !b.principal) return -1;
    if (!a.principal && b.principal) return 1;
    return (a.ordem || 0) - (b.ordem || 0);
  });
  return {
    anuncioId: truck.id,
    titulo: truck.titulo || `${truck.marca} ${truck.modelo}`.trim(),
    marca: truck.marca || '',
    modelo: truck.modelo || '',
    anoFabricacao: truck.ano_fabricacao || new Date().getFullYear(),
    anoModelo: truck.ano_modelo || truck.ano_fabricacao || new Date().getFullYear(),
    preco: typeof truck.preco === 'number' && Number.isFinite(truck.preco) ? truck.preco : 0,
    cidade: truck.cidade || '',
    estado: truck.estado || '',
    tracao: truck.tracao || '',
    carroceria: truck.carroceria || '',
    quilometragem: truck.quilometragem || 0,
    thumbnailUrl: ordered[0]?.image_url || undefined,
  };
}

export function buildDocumentFillPublicUrl(token: string, origin?: string): string {
  const cleanOrigin = (
    origin ||
    (typeof window !== 'undefined' ? window.location.origin : 'https://caminhoesavenda.com')
  ).replace(/\/+$/, '');
  return `${cleanOrigin}/preencher-documento/${encodeURIComponent(token)}`;
}

export function buildDocumentFillWhatsappMessage(
  request: Pick<
    DocumentFillRequest,
    'documentType' | 'vehicleSnapshot' | 'sellerDisplay' | 'recipientName' | 'requestNote'
  >,
  publicUrl: string
): string {
  const docLabel = DOCUMENT_FILL_TYPE_LABELS[request.documentType];
  const greeting = request.recipientName.trim() ? `Olá ${request.recipientName.trim()}!` : 'Olá!';
  const vehicleLine = `${request.vehicleSnapshot.marca} ${request.vehicleSnapshot.modelo} (${request.vehicleSnapshot.anoFabricacao}/${request.vehicleSnapshot.anoModelo})`;
  const priceLine =
    request.vehicleSnapshot.preco > 0
      ? `Valor de referência: ${formatCurrencyBRL(request.vehicleSnapshot.preco)}`
      : '';
  const senderName = request.sellerDisplay.empresa || request.sellerDisplay.nome || 'Caminhões à Venda';

  const lines = [
    `${greeting} Para agilizar a emissão do seu *${docLabel}*, preencha rapidamente seus dados neste link seguro:`,
    '',
    `Veículo: *${vehicleLine}*`,
    priceLine,
    request.requestNote.trim() ? `Obs.: ${request.requestNote.trim()}` : '',
    '',
    `Formulário de preenchimento: ${publicUrl}`,
    '',
    `Assim que enviar, recebemos automaticamente aqui em *${senderName}* e já geramos o PDF final para conferência e assinatura.`,
  ].filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''));

  return lines.join('\n').trim();
}

export function buildDocumentFillWhatsappUrl(
  request: Pick<
    DocumentFillRequest,
    'documentType' | 'vehicleSnapshot' | 'sellerDisplay' | 'recipientName' | 'recipientWhatsapp' | 'requestNote'
  >,
  publicUrl: string
): string {
  const message = buildDocumentFillWhatsappMessage(request, publicUrl);
  const digits = normalizeWhatsappNumber(request.recipientWhatsapp);
  if (digits) {
    return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
  }
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

export function buildClientSubmittedWhatsappReplyUrl(
  sellerWhatsapp: string | undefined,
  vehicleTitle: string,
  documentType: DocumentFillType,
  clientName: string
): string | null {
  const digits = normalizeWhatsappNumber(sellerWhatsapp);
  if (!digits) return null;
  const docLabel = DOCUMENT_FILL_TYPE_LABELS[documentType];
  const msg = `Olá! Acabei de preencher e enviar meus dados pelo formulário do *${docLabel}* referente ao veículo *${vehicleTitle}*. (${clientName || 'Cliente'})`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`;
}

export function validateSubmittedDocumentFillData(
  raw: unknown,
  documentType: DocumentFillType
): { ok: true; data: DocumentFillSubmittedData } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Preencha os dados do formulário antes de enviar.' };
  }
  const obj = raw as Record<string, unknown>;
  const nomeCompleto = sanitizeFillText(obj.nomeCompleto, 140);
  if (nomeCompleto.length < 3) {
    return { ok: false, error: 'Informe o nome completo ou razão social (mínimo 3 caracteres).' };
  }

  const cpfCnpjRaw = sanitizeFillText(obj.cpfCnpj, 32);
  const cpfDigits = cpfCnpjRaw.replace(/\D/g, '');
  if (cpfDigits.length !== 11 && cpfDigits.length !== 14) {
    return { ok: false, error: 'Informe um CPF (11 dígitos) ou CNPJ (14 dígitos) válido.' };
  }

  const telefone = sanitizeFillText(obj.telefone, 32);
  if (telefone.replace(/\D/g, '').length < 10) {
    return { ok: false, error: 'Informe um telefone / WhatsApp com DDD (mínimo 10 dígitos).' };
  }

  const endereco = sanitizeFillText(obj.endereco, 200);
  const cidadeUf = sanitizeFillText(obj.cidadeUf, 100);
  if (
    (documentType === 'contrato' || documentType === 'recibo' || documentType === 'autorizacao') &&
    endereco.length < 5
  ) {
    return { ok: false, error: 'Informe o endereço completo para constar no documento.' };
  }

  const consentimentoConfirmado = Boolean(obj.consentimentoConfirmado);
  if (!consentimentoConfirmado) {
    return {
      ok: false,
      error: 'Confirme a veracidade dos dados informados para concluir o envio.',
    };
  }

  const valorMinRaw = obj.valorMinimoAutorizado;
  let valorMinimoAutorizado: number | null = null;
  if (typeof valorMinRaw === 'number' && Number.isFinite(valorMinRaw) && valorMinRaw > 0) {
    valorMinimoAutorizado = valorMinRaw;
  } else if (typeof valorMinRaw === 'string' && valorMinRaw.trim()) {
    const parsed = Number(valorMinRaw.replace(/\./g, '').replace(',', '.').replace(/[^\d.]/g, ''));
    if (Number.isFinite(parsed) && parsed > 0) valorMinimoAutorizado = parsed;
  }

  return {
    ok: true,
    data: {
      nomeCompleto,
      cpfCnpj: formatBrazilianDocument(cpfCnpjRaw),
      rgIeCnh: sanitizeFillText(obj.rgIeCnh, 40).toUpperCase(),
      telefone,
      email: sanitizeFillText(obj.email, 120).toLowerCase(),
      endereco,
      cidadeUf,
      placa: sanitizeFillText(obj.placa, 16).toUpperCase(),
      renavam: sanitizeFillText(obj.renavam, 24),
      chassi: sanitizeFillText(obj.chassi, 32).toUpperCase(),
      cor: sanitizeFillText(obj.cor, 40),
      formaPagamentoPreferida: sanitizeFillText(obj.formaPagamentoPreferida, 120),
      valorMinimoAutorizado,
      bancoInstituicao: sanitizeFillText(obj.bancoInstituicao, 100),
      agenciaGerente: sanitizeFillText(obj.agenciaGerente, 120),
      pendenciasObservacoes: sanitizeFillText(obj.pendenciasObservacoes, 800),
      consentimentoConfirmado: true,
    },
  };
}

function buildFullAddress(endereco: string, cidadeUf: string): string {
  return [endereco.trim(), cidadeUf.trim()].filter(Boolean).join(' - ');
}

/**
 * Merges client-submitted WhatsApp form data into a SalesContractData object.
 */
export function applyFillDataToSalesContract(
  base: SalesContractData,
  fill: DocumentFillSubmittedData
): SalesContractData {
  const fullAddress = buildFullAddress(fill.endereco, fill.cidadeUf);
  const matchedMode = CONTRACT_PAYMENT_MODES.find(
    (m) => m.toLowerCase() === fill.formaPagamentoPreferida.trim().toLowerCase()
  ) as ContractPaymentMode | undefined;

  const extraClause = fill.pendenciasObservacoes
    ? [base.clausulasAdicionais, `Observações informadas pelo comprador: ${fill.pendenciasObservacoes}`]
        .filter(Boolean)
        .join('\n')
    : base.clausulasAdicionais;

  return {
    ...base,
    compradorNome: fill.nomeCompleto || base.compradorNome,
    compradorDocumento: formatBrazilianDocument(fill.cpfCnpj) || base.compradorDocumento,
    compradorRgIe: fill.rgIeCnh || base.compradorRgIe,
    compradorTelefone: fill.telefone || base.compradorTelefone,
    compradorEndereco: fullAddress || base.compradorEndereco,
    placa: fill.placa || base.placa,
    renavam: fill.renavam || base.renavam,
    chassi: fill.chassi || base.chassi,
    cor: fill.cor || base.cor,
    modalidadePagamento: matchedMode || base.modalidadePagamento,
    clausulasAdicionais: extraClause,
  };
}

/**
 * Merges client-submitted WhatsApp form data into a SalesReceiptData object.
 */
export function applyFillDataToSalesReceipt(
  base: SalesReceiptData,
  fill: DocumentFillSubmittedData
): SalesReceiptData {
  const fullAddress = buildFullAddress(fill.endereco, fill.cidadeUf);
  const matchedMethod = PAYMENT_METHOD_OPTIONS.find(
    (m) => m.toLowerCase() === fill.formaPagamentoPreferida.trim().toLowerCase()
  ) as PaymentMethodOption | undefined;

  return {
    ...base,
    compradorNome: fill.nomeCompleto || base.compradorNome,
    compradorDocumento: formatBrazilianDocument(fill.cpfCnpj) || base.compradorDocumento,
    compradorTelefone: fill.telefone || base.compradorTelefone,
    compradorEndereco: fullAddress || base.compradorEndereco,
    placa: fill.placa || base.placa,
    renavam: fill.renavam || base.renavam,
    chassi: fill.chassi || base.chassi,
    cor: fill.cor || base.cor,
    formaPagamento: matchedMethod || base.formaPagamento,
    observacoes: fill.pendenciasObservacoes
      ? [base.observacoes, fill.pendenciasObservacoes].filter(Boolean).join(' | ')
      : base.observacoes,
  };
}

/**
 * Merges third-party vehicle owner WhatsApp form data into an IntermediationAuthData object.
 */
export function applyFillDataToIntermediationAuth(
  base: IntermediationAuthData,
  fill: DocumentFillSubmittedData
): IntermediationAuthData {
  const fullAddress = buildFullAddress(fill.endereco, fill.cidadeUf);
  return {
    ...base,
    proprietarioNome: fill.nomeCompleto || base.proprietarioNome,
    proprietarioCpfCnpj: formatBrazilianDocument(fill.cpfCnpj) || base.proprietarioCpfCnpj,
    proprietarioRgCnh: fill.rgIeCnh || base.proprietarioRgCnh,
    proprietarioTelefone: fill.telefone || base.proprietarioTelefone,
    proprietarioEndereco: fullAddress || base.proprietarioEndereco,
    placa: fill.placa || base.placa,
    renavam: fill.renavam || base.renavam,
    chassi: fill.chassi || base.chassi,
    valorMinimoAutorizado:
      fill.valorMinimoAutorizado !== null ? fill.valorMinimoAutorizado : base.valorMinimoAutorizado,
    pendenciasConhecidas: fill.pendenciasObservacoes || base.pendenciasConhecidas,
  };
}

/**
 * Merges client-submitted WhatsApp form data into a BankValuationLetter form draft.
 */
export function applyFillDataToBankValuation(
  base: Omit<BankValuationLetter, 'id' | 'created_at'>,
  fill: DocumentFillSubmittedData
): Omit<BankValuationLetter, 'id' | 'created_at'> {
  return {
    ...base,
    proponenteNome: fill.nomeCompleto || base.proponenteNome,
    proponenteDocumento: formatBrazilianDocument(fill.cpfCnpj) || base.proponenteDocumento,
    proponenteCidadeUf: fill.cidadeUf || base.proponenteCidadeUf,
    bancoDestinatario: fill.bancoInstituicao || base.bancoDestinatario,
    agenciaGerente: fill.agenciaGerente || base.agenciaGerente,
    placa: fill.placa || base.placa,
    renavam: fill.renavam || base.renavam,
    chassi: fill.chassi || base.chassi,
    cor: fill.cor || base.cor,
    observacoesTecnicas: fill.pendenciasObservacoes
      ? [base.observacoesTecnicas, `Dados informados pelo proponente: ${fill.pendenciasObservacoes}`]
          .filter(Boolean)
          .join('\n')
      : base.observacoesTecnicas,
  };
}
