import { TruckItem } from '../types';
import { formatCurrencyBRL, formatDateBR, numeroParaExtensoBRL } from './bankValuation';
import { formatIntegerInWordsPtBr, pluralizePtBr } from './pdfLayoutEngine';

export type PaymentMethodOption =
  | 'PIX'
  | 'Transferência Bancária (TED/DOC)'
  | 'Financiamento Bancário / Consórcio'
  | 'Entrada + Parcelas'
  | 'Dinheiro / Cheque Administrativo';

export type SettlementTypeOption =
  | 'Quitação Integral'
  | 'Sinal / Reserva de Compra'
  | 'Pagamento Parcelado';

export interface SalesReceiptData {
  numeroRecibo: string;
  dataNegociacao: string; // YYYY-MM-DD
  localNegociacao: string;
  // Vendedor (Outorgante)
  vendedorNome: string;
  vendedorDocumento: string;
  vendedorTelefone: string;
  vendedorEndereco: string;
  // Comprador (Outorgado)
  compradorNome: string;
  compradorDocumento: string;
  compradorTelefone: string;
  compradorEndereco: string;
  // Veículo (auto-preenchido do anúncio)
  truckId: string;
  tituloAnuncio: string;
  marca: string;
  modelo: string;
  anoFabricacao: number;
  anoModelo: number;
  quilometragem: number;
  cor: string;
  combustivel: string;
  tracao: string;
  cambio: string;
  carroceria: string;
  placa: string;
  renavam: string;
  chassi: string;
  // Pagamento & Condições
  valorNegociado: number;
  formaPagamento: PaymentMethodOption;
  tipoQuitacao: SettlementTypeOption;
  prazoTransferenciaDias: number;
  observacoes: string;
}

export const PAYMENT_METHOD_OPTIONS: readonly PaymentMethodOption[] = [
  'PIX',
  'Transferência Bancária (TED/DOC)',
  'Financiamento Bancário / Consórcio',
  'Entrada + Parcelas',
  'Dinheiro / Cheque Administrativo',
] as const;

export const SETTLEMENT_TYPE_OPTIONS: readonly SettlementTypeOption[] = [
  'Quitação Integral',
  'Sinal / Reserva de Compra',
  'Pagamento Parcelado',
] as const;

export function generateReceiptNumber(date = new Date(), sequence = 1): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const seq = String(Math.max(1, Math.floor(sequence))).padStart(4, '0');
  return `RCV-${y}${m}${d}-${seq}`;
}

/**
 * Formats Brazilian CPF (11 digits) or CNPJ (14 digits) cleanly when complete,
 * or returns the trimmed original string for partial/custom inputs.
 */
export function formatBrazilianDocument(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length === 11) {
    return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
  }
  if (digits.length === 14) {
    return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12)}`;
  }
  return trimmed;
}

function formatReceiptPhone(raw?: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (!digits) return '';
  const local = digits.startsWith('55') && digits.length >= 12 ? digits.slice(2) : digits;
  if (local.length === 11) {
    return `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}`;
  }
  if (local.length === 10) {
    return `(${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}`;
  }
  return raw || '';
}

export function createDefaultSalesReceiptFromTruck(
  truck: TruckItem,
  options?: {
    sellerName?: string;
    date?: Date;
    sequence?: number;
  }
): SalesReceiptData {
  const now = options?.date ?? new Date();
  const todayIso = now.toISOString().split('T')[0];
  const cidadeUf = [truck.cidade, truck.estado].filter(Boolean).join('/');

  return {
    numeroRecibo: generateReceiptNumber(now, options?.sequence ?? 1),
    dataNegociacao: todayIso,
    localNegociacao: cidadeUf || 'São Paulo/SP',
    vendedorNome: options?.sellerName || '',
    vendedorDocumento: '',
    vendedorTelefone: formatReceiptPhone(truck.telefone || truck.whatsapp),
    vendedorEndereco: cidadeUf,
    compradorNome: '',
    compradorDocumento: '',
    compradorTelefone: '',
    compradorEndereco: '',
    truckId: truck.id,
    tituloAnuncio: truck.titulo,
    marca: truck.marca || '',
    modelo: truck.modelo || '',
    anoFabricacao: truck.ano_fabricacao || new Date().getFullYear(),
    anoModelo: truck.ano_modelo || truck.ano_fabricacao || new Date().getFullYear(),
    quilometragem: truck.quilometragem || 0,
    cor: truck.cor || 'Não informada',
    combustivel: truck.combustivel || 'Diesel',
    tracao: truck.tracao || 'Não informada',
    cambio: truck.cambio || 'Não informado',
    carroceria: truck.carroceria || 'Não informada',
    placa: '',
    renavam: '',
    chassi: '',
    valorNegociado: Number(truck.preco) || 0,
    formaPagamento: 'PIX',
    tipoQuitacao: 'Quitação Integral',
    prazoTransferenciaDias: 30,
    observacoes:
      'Veículo entregue no estado de conservação em que se encontra, vistoriado e aprovado pelo comprador. Débitos, multas e infrações anteriores à data e hora da entrega são de responsabilidade do vendedor, e os posteriores, do comprador.',
  };
}

export function validateSalesReceipt(
  receipt: SalesReceiptData
): { ok: true } | { ok: false; error: string } {
  if (!receipt.marca.trim() && !receipt.modelo.trim() && !receipt.tituloAnuncio.trim()) {
    return { ok: false, error: 'Informe a identificação do veículo antes de gerar o recibo.' };
  }
  if (!Number.isFinite(receipt.valorNegociado) || receipt.valorNegociado <= 0) {
    return { ok: false, error: 'Informe um valor negociado maior que zero.' };
  }
  if (!receipt.dataNegociacao.trim()) {
    return { ok: false, error: 'Informe a data da negociação.' };
  }
  return { ok: true };
}

export function buildReceiptDeclarationParagraph(receipt: SalesReceiptData): string {
  const vendedor = receipt.vendedorNome.trim() || '______________________________________________';
  const vendedorDoc = formatBrazilianDocument(receipt.vendedorDocumento) || '_______________________';
  const comprador = receipt.compradorNome.trim() || '______________________________________________';
  const compradorDoc = formatBrazilianDocument(receipt.compradorDocumento) || '_______________________';
  const valorFmt = formatCurrencyBRL(receipt.valorNegociado);
  const valorExtenso = numeroParaExtensoBRL(receipt.valorNegociado);
  const veiculoDesc = `${receipt.marca} ${receipt.modelo}`.trim() || receipt.tituloAnuncio;
  const anoDesc = `${receipt.anoFabricacao}/${receipt.anoModelo}`;
  const placaDesc = receipt.placa.trim() ? `placa ${receipt.placa.trim().toUpperCase()}` : 'placa ________________';
  const dataFmt = formatDateBR(receipt.dataNegociacao);

  const quitacaoPhrase =
    receipt.tipoQuitacao === 'Quitação Integral'
      ? 'dando plena, geral e irrevogável quitação pelo recebimento integral do valor acordado'
      : receipt.tipoQuitacao === 'Sinal / Reserva de Compra'
        ? 'a título de sinal e reserva de compra, ficando o saldo remanescente condicionado à formalização definitiva'
        : 'conforme plano de pagamento parcelado acordado entre as partes';

  const prazoDias = Math.max(1, Math.round(receipt.prazoTransferenciaDias || 30));

  return (
    `Eu, ${vendedor}, inscrito(a) no CPF/CNPJ sob o nº ${vendedorDoc}, na qualidade de VENDEDOR(A), ` +
    `declaro para os devidos fins que recebi de ${comprador}, inscrito(a) no CPF/CNPJ sob o nº ${compradorDoc}, ` +
    `na qualidade de COMPRADOR(A), a importância de ${valorFmt} (${valorExtenso}), ` +
    `paga por meio de ${receipt.formaPagamento}, referente à venda do veículo ${veiculoDesc}, ` +
    `ano/modelo ${anoDesc}, ${placaDesc}, em ${dataFmt}, ${quitacaoPhrase}. ` +
    `O(A) comprador(a) compromete-se a providenciar a transferência de propriedade junto ao DETRAN ` +
    `(ATPV-e / CRV) no prazo legal de ${prazoDias} (${formatIntegerInWordsPtBr(prazoDias)}) ${pluralizePtBr(prazoDias, 'dia', 'dias')}.`
  );
}

export function buildSalesReceiptFilename(receipt: SalesReceiptData): string {
  const base = `${receipt.marca}-${receipt.modelo || receipt.tituloAnuncio}-${receipt.numeroRecibo}`;
  const slug = base
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
    .slice(0, 64);
  return `recibo-compra-venda-${slug || 'veiculo'}.pdf`;
}
