import { TruckItem } from '../types';
import { formatCurrencyBRL, formatDateBR, numeroParaExtensoBRL } from './bankValuation';
import { formatBrazilianDocument } from './salesReceipt';
import {
  formatIntegerInWordsPtBr,
  formatPercentWithWordsPtBr,
  pluralizePtBr,
} from './pdfLayoutEngine';

export type ContractPaymentMode =
  | 'À Vista (PIX / Transferência Bancária)'
  | 'Entrada + Parcelas Diretas'
  | 'Entrada + Financiamento Bancário / FINAME'
  | 'Carta de Crédito / Consórcio'
  | 'Permuta (Veículo na Troca) + Saldo';

export type ContractLienStatus =
  | 'Livre e desembaraçado de ônus, alienação fiduciária, penhoras ou restrições judiciais'
  | 'Com alienação fiduciária a ser quitada pelo vendedor no ato do pagamento'
  | 'Transferência de financiamento / consórcio condicionada à aprovação financeira';

export type ContractWarrantyRegime =
  | 'No estado de conservação em que se encontra ("ad corpus"), vistoriado e aprovado pelo comprador'
  | 'Garantia legal de 90 (noventa) dias limitada a motor e câmbio (venda comercial/revenda)'
  | 'Garantia contratual específica descrita nas cláusulas complementares';

export interface SalesContractData {
  id: string;
  numeroContrato: string;
  dataContrato: string; // YYYY-MM-DD
  localContrato: string;
  foroComarca: string;
  // Vendedor (Outorgante)
  vendedorNome: string;
  vendedorDocumento: string;
  vendedorRgIe: string;
  vendedorTelefone: string;
  vendedorEndereco: string;
  // Comprador (Outorgado)
  compradorNome: string;
  compradorDocumento: string;
  compradorRgIe: string;
  compradorTelefone: string;
  compradorEndereco: string;
  // Veículo Pesado (Objeto)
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
  motorPotencia: string;
  placa: string;
  renavam: string;
  chassi: string;
  acessoriosInclusos: string;
  // Preço & Pagamento
  valorTotal: number;
  modalidadePagamento: ContractPaymentMode;
  valorEntrada: number;
  numeroParcelas: number;
  diaVencimento: number;
  dadosBancariosVendedor: string;
  descricaoPermuta: string;
  // Entrega, Documentação, Garantia & Penalidades
  dataEntrega: string; // YYYY-MM-DD
  localEntrega: string;
  prazoTransferenciaDias: number;
  situacaoGravames: ContractLienStatus;
  regimeGarantia: ContractWarrantyRegime;
  multaRescisoriaPercent: number;
  jurosMensaisPercent: number;
  clausulasAdicionais: string;
  savedAt?: string;
}

export interface ContractPaymentBreakdown {
  valorTotal: number;
  valorEntrada: number;
  saldoRestante: number;
  numeroParcelas: number;
  valorParcela: number;
  valorTotalExtenso: string;
  valorEntradaExtenso: string;
  saldoRestanteExtenso: string;
}

export interface FormalContractClause {
  number: string;
  title: string;
  paragraphs: string[];
}

export const CONTRACT_PAYMENT_MODES: readonly ContractPaymentMode[] = [
  'À Vista (PIX / Transferência Bancária)',
  'Entrada + Parcelas Diretas',
  'Entrada + Financiamento Bancário / FINAME',
  'Carta de Crédito / Consórcio',
  'Permuta (Veículo na Troca) + Saldo',
] as const;

export const CONTRACT_LIEN_STATUS_OPTIONS: readonly ContractLienStatus[] = [
  'Livre e desembaraçado de ônus, alienação fiduciária, penhoras ou restrições judiciais',
  'Com alienação fiduciária a ser quitada pelo vendedor no ato do pagamento',
  'Transferência de financiamento / consórcio condicionada à aprovação financeira',
] as const;

export const CONTRACT_WARRANTY_OPTIONS: readonly ContractWarrantyRegime[] = [
  'No estado de conservação em que se encontra ("ad corpus"), vistoriado e aprovado pelo comprador',
  'Garantia legal de 90 (noventa) dias limitada a motor e câmbio (venda comercial/revenda)',
  'Garantia contratual específica descrita nas cláusulas complementares',
] as const;

export const SAVED_CONTRACTS_STORAGE_KEY = 'cav_saved_sales_contracts_v1';
const MAX_SAVED_CONTRACTS = 25;

export function generateContractNumber(date = new Date(), sequence = 1): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const seq = String(Math.max(1, Math.floor(sequence))).padStart(4, '0');
  return `CCV-${y}${m}${d}-${seq}`;
}

function formatContractPhone(raw?: string): string {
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

export function createDefaultSalesContractFromTruck(
  truck: TruckItem,
  options?: {
    sellerName?: string;
    date?: Date;
    sequence?: number;
  }
): SalesContractData {
  const now = options?.date ?? new Date();
  const todayIso = now.toISOString().split('T')[0];
  const cidadeUf = [truck.cidade, truck.estado].filter(Boolean).join('/') || 'São Paulo/SP';
  const preco = Number(truck.preco) || 0;

  return {
    id: `contract-${truck.id}-${now.getTime()}`,
    numeroContrato: generateContractNumber(now, options?.sequence ?? 1),
    dataContrato: todayIso,
    localContrato: cidadeUf,
    foroComarca: cidadeUf,
    vendedorNome: options?.sellerName || '',
    vendedorDocumento: '',
    vendedorRgIe: '',
    vendedorTelefone: formatContractPhone(truck.telefone || truck.whatsapp),
    vendedorEndereco: cidadeUf,
    compradorNome: '',
    compradorDocumento: '',
    compradorRgIe: '',
    compradorTelefone: '',
    compradorEndereco: '',
    truckId: truck.id,
    tituloAnuncio: truck.titulo,
    marca: truck.marca || '',
    modelo: truck.modelo || '',
    anoFabricacao: truck.ano_fabricacao || now.getFullYear(),
    anoModelo: truck.ano_modelo || truck.ano_fabricacao || now.getFullYear(),
    quilometragem: truck.quilometragem || 0,
    cor: truck.cor || 'Não informada',
    combustivel: truck.combustivel || 'Diesel',
    tracao: truck.tracao || 'Não informada',
    cambio: truck.cambio || 'Não informado',
    carroceria: truck.carroceria || 'Cavalo Mecânico',
    motorPotencia: truck.motor || '',
    placa: '',
    renavam: '',
    chassi: '',
    acessoriosInclusos: 'Tacógrafo, macaco hidráulico, chave de roda, triângulo, estepe e chaves reserva (quando disponíveis).',
    valorTotal: preco,
    modalidadePagamento: 'À Vista (PIX / Transferência Bancária)',
    valorEntrada: preco,
    numeroParcelas: 1,
    diaVencimento: 10,
    dadosBancariosVendedor: '',
    descricaoPermuta: '',
    dataEntrega: todayIso,
    localEntrega: cidadeUf,
    prazoTransferenciaDias: 30,
    situacaoGravames: CONTRACT_LIEN_STATUS_OPTIONS[0],
    regimeGarantia: CONTRACT_WARRANTY_OPTIONS[0],
    multaRescisoriaPercent: 10,
    jurosMensaisPercent: 1,
    clausulasAdicionais: '',
  };
}

export function computeContractPaymentBreakdown(
  valorTotal: number,
  valorEntrada: number,
  numeroParcelas: number
): ContractPaymentBreakdown {
  const safeTotal = Math.max(0, Number(valorTotal) || 0);
  const safeEntrada = Math.max(0, Math.min(safeTotal, Number(valorEntrada) || 0));
  const saldoRestante = Math.max(0, Number((safeTotal - safeEntrada).toFixed(2)));
  const safeParcelas = Math.max(1, Math.min(120, Math.floor(Number(numeroParcelas) || 1)));
  const valorParcela =
    saldoRestante > 0 ? Number((saldoRestante / safeParcelas).toFixed(2)) : 0;

  return {
    valorTotal: safeTotal,
    valorEntrada: safeEntrada,
    saldoRestante,
    numeroParcelas: safeParcelas,
    valorParcela,
    valorTotalExtenso: numeroParaExtensoBRL(safeTotal),
    valorEntradaExtenso: numeroParaExtensoBRL(safeEntrada),
    saldoRestanteExtenso: numeroParaExtensoBRL(saldoRestante),
  };
}

export function validateSalesContract(
  contract: SalesContractData
): { ok: true } | { ok: false; error: string } {
  if (!contract.marca.trim() && !contract.modelo.trim() && !contract.tituloAnuncio.trim()) {
    return { ok: false, error: 'Informe a identificação do veículo pesado antes de gerar o contrato.' };
  }
  if (!Number.isFinite(contract.valorTotal) || contract.valorTotal <= 0) {
    return { ok: false, error: 'Informe um valor total de compra e venda maior que zero.' };
  }
  if (contract.valorEntrada < 0 || contract.valorEntrada > contract.valorTotal) {
    return { ok: false, error: 'O valor de entrada não pode ser negativo nem superior ao valor total.' };
  }
  if (!contract.dataContrato.trim()) {
    return { ok: false, error: 'Informe a data de emissão do contrato.' };
  }
  if (contract.multaRescisoriaPercent < 0 || contract.multaRescisoriaPercent > 50) {
    return { ok: false, error: 'A multa rescisória deve ficar entre 0% e 50%.' };
  }
  return { ok: true };
}

export function buildFormalContractClauses(contract: SalesContractData): FormalContractClause[] {
  const breakdown = computeContractPaymentBreakdown(
    contract.valorTotal,
    contract.valorEntrada,
    contract.numeroParcelas
  );
  const veiculoDesc = `${contract.marca} ${contract.modelo}`.trim() || contract.tituloAnuncio;
  const placaDesc = contract.placa.trim()
    ? `placa ${contract.placa.trim().toUpperCase()}`
    : 'placa ________________';
  const chassiDesc = contract.chassi.trim()
    ? `chassi ${contract.chassi.trim().toUpperCase()}`
    : 'chassi ______________________';
  const renavamDesc = contract.renavam.trim()
    ? `RENAVAM ${contract.renavam.trim()}`
    : 'RENAVAM ________________';
  const prazoTransf = Math.max(1, Math.round(contract.prazoTransferenciaDias || 30));

  const paymentParagraphs: string[] = [
    `2.1. O preço certo, justo e ajustado para a presente compra e venda é de ${formatCurrencyBRL(
      breakdown.valorTotal
    )} (${breakdown.valorTotalExtenso}), sob a modalidade: ${contract.modalidadePagamento}.`,
  ];

  if (contract.modalidadePagamento === 'À Vista (PIX / Transferência Bancária)') {
    paymentParagraphs.push(
      `2.2. O pagamento será realizado integralmente na data de ${formatDateBR(
        contract.dataContrato
      )}, valendo o comprovante bancário/PIX devidamente compensado como prova de quitação.`
    );
  } else if (breakdown.saldoRestante > 0) {
    paymentParagraphs.push(
      `2.2. A título de entrada/sinal será pago o valor de ${formatCurrencyBRL(
        breakdown.valorEntrada
      )} (${breakdown.valorEntradaExtenso}), restando o saldo de ${formatCurrencyBRL(
        breakdown.saldoRestante
      )} (${breakdown.saldoRestanteExtenso}), a ser liquidado em ${
        breakdown.numeroParcelas
      } parcela(s) de ${formatCurrencyBRL(breakdown.valorParcela)} com vencimento todo dia ${
        Math.max(1, Math.min(31, Math.round(contract.diaVencimento || 10)))
      } de cada mês.`
    );
  } else {
    paymentParagraphs.push(
      `2.2. A quitação observará integralmente o valor ajustado na cláusula 2.1, mediante compensação efetiva dos recursos em favor do(a) VENDEDOR(A).`
    );
  }

  if (contract.descricaoPermuta.trim()) {
    paymentParagraphs.push(
      `2.3. Veículo / bem dado em permuta como parte do pagamento: ${contract.descricaoPermuta.trim()}.`
    );
  }
  if (contract.dadosBancariosVendedor.trim()) {
    paymentParagraphs.push(
      `2.4. Dados bancários / Chave PIX indicados pelo(a) VENDEDOR(A) para recebimento: ${contract.dadosBancariosVendedor.trim()}.`
    );
  }

  const clauses: FormalContractClause[] = [
    {
      number: 'CLÁUSULA 1ª',
      title: 'DO OBJETO E CARACTERÍSTICAS DO VEÍCULO PESADO',
      paragraphs: [
        `1.1. O(A) VENDEDOR(A), na qualidade de legítimo(a) proprietário(a) e possuidor(a), vende ao(à) COMPRADOR(A), pelo presente instrumento particular (arts. 481 a 502 do Código Civil), o veículo pesado ${veiculoDesc}, ano/modelo ${contract.anoFabricacao}/${contract.anoModelo}, carroceria/tipo ${contract.carroceria || 'Não informada'}, tração ${contract.tracao || 'N/I'}, câmbio ${contract.cambio || 'N/I'}, cor ${contract.cor || 'Não informada'}, combustível ${contract.combustivel || 'Diesel'}, ${placaDesc}, ${renavamDesc}, ${chassiDesc}, com hodômetro marcando ${contract.quilometragem > 0 ? `${contract.quilometragem.toLocaleString('pt-BR')} km` : 'Zero km / Novo'}.`,
        `1.2. Acompanham o veículo os seguintes implementos, equipamentos e acessórios: ${contract.acessoriosInclusos.trim() || 'Conforme vistoria realizada no ato da entrega.'}`,
      ],
    },
    {
      number: 'CLÁUSULA 2ª',
      title: 'DO PREÇO, FORMA DE PAGAMENTO E QUITAÇÃO',
      paragraphs: paymentParagraphs,
    },
    {
      number: 'CLÁUSULA 3ª',
      title: 'DA ENTREGA, TRADIÇÃO E RESPONSABILIDADE CIVIL E DE TRÂNSITO',
      paragraphs: [
        `3.1. A entrega física (tradição) do veículo pesado, juntamente com suas chaves e documentação de porte obrigatório (CRLV-e), ocorre em ${formatDateBR(contract.dataEntrega || contract.dataContrato)}, no município de ${contract.localEntrega.trim() || contract.localContrato || '______________________'}.`,
        `3.2. A partir da data e hora da efetiva entrega do veículo, passam a ser de exclusiva responsabilidade do(a) COMPRADOR(A) todas as despesas de conservação, manutenção, seguros, pedágios, infrações de trânsito, pontos na CNH, multas ambientais ou da ANTT/DNIT, bem como qualquer responsabilidade civil, penal ou trabalhista decorrente da circulação e operação rodoviária do bem.`,
        `3.3. Todos os débitos de IPVA, licenciamento, seguro obrigatório, multas de trânsito, infrações da ANTT/DNIT e encargos fiscais cujo fato gerador seja anterior à data da entrega são de inteira e exclusiva responsabilidade do(a) VENDEDOR(A).`,
      ],
    },
    {
      number: 'CLÁUSULA 4ª',
      title: 'DA DOCUMENTAÇÃO, GRAVAMES E TRANSFERÊNCIA NO DETRAN (ATPV-e)',
      paragraphs: [
        `4.1. Situação declarada de ônus e gravames: ${contract.situacaoGravames}.`,
        `4.2. Mediante a compensação do pagamento convencionado, o(a) VENDEDOR(A) obriga-se a emitir e assinar a Autorização para Transferência de Propriedade de Veículo em meio digital (ATPV-e / CRV) com reconhecimento de firma ou assinatura digital qualificada, bem como realizar a Comunicação de Venda junto ao DETRAN (art. 134 do Código de Trânsito Brasileiro).`,
        `4.3. O(A) COMPRADOR(A) compromete-se a concluir a transferência de propriedade e regularização cadastral (inclusive RNTRC/ANTT e aferição de cronotacógrafo, quando aplicável) no prazo legal de ${prazoTransf} (${formatIntegerInWordsPtBr(prazoTransf)}) ${pluralizePtBr(prazoTransf, 'dia', 'dias')}, arcando com as taxas de vistoria e transferência (art. 123, §1º do CTB).`,
      ],
    },
    {
      number: 'CLÁUSULA 5ª',
      title: 'DA VISTORIA TÉCNICA E REGIME DE GARANTIA',
      paragraphs: [
        `5.1. O(A) COMPRADOR(A) declara ter inspecionado pessoalmente ou por técnico de sua confiança o veículo pesado — incluindo estrutura de chassi, longarinas, cabine, conjunto motor/câmbio/diferencial, sistema de freios, suspensão, pneus e numeração identificadora — aceitando-o sob o seguinte regime: ${contract.regimeGarantia}.`,
        `5.2. Eventual descaracterização, adaptação de implemento rodoviário ou alteração mecânica realizada pelo(a) COMPRADOR(A) após a entrega desonera o(a) VENDEDOR(A) de qualquer responsabilidade sobre o conjunto alterado.`,
      ],
    },
    {
      number: 'CLÁUSULA 6ª',
      title: 'DO INADIMPLEMENTO, PENALIDADES E DISPOSIÇÕES GERAIS',
      paragraphs: [
        `6.1. Em caso de descumprimento injustificado de qualquer cláusula essencial ou desistência imotivada após a assinatura deste contrato, a parte infratora sujeitar-se-á ao pagamento de multa compensatória equivalente a ${formatPercentWithWordsPtBr(contract.multaRescisoriaPercent)} sobre o valor total do negócio, acrescida de juros moratórios de ${String(contract.jurosMensaisPercent).replace('.', ',')}% ao mês e correção monetária em caso de atraso financeiro.`,
        `6.2. O presente contrato obriga as partes, seus herdeiros e sucessores a qualquer título, sendo firmado em 2 (duas) vias de igual teor e forma, podendo ser assinado fisicamente ou por meio de assinatura eletrônica avançada/qualificada (Lei nº 14.063/2020 e MP 2.200-2/2001).`,
        ...(contract.clausulasAdicionais.trim()
          ? [`6.3. Cláusulas Complementares Acordadas: ${contract.clausulasAdicionais.trim()}`]
          : []),
      ],
    },
    {
      number: 'CLÁUSULA 7ª',
      title: 'DO FORO',
      paragraphs: [
        `7.1. Para dirimir quaisquer dúvidas ou litígios oriundos deste instrumento, as partes elegem o Foro da Comarca de ${contract.foroComarca.trim() || contract.localContrato || '______________________'}, com renúncia expressa a qualquer outro, por mais privilegiado que seja.`,
      ],
    },
  ];

  return clauses;
}

export function buildSalesContractFilename(contract: SalesContractData): string {
  const base = `${contract.marca}-${contract.modelo || contract.tituloAnuncio}-${contract.numeroContrato}`;
  const slug = base
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
    .slice(0, 64);
  return `contrato-compra-venda-${slug || 'veiculo-pesado'}.pdf`;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function resolveStorage(customStorage?: StorageLike): StorageLike | null {
  if (customStorage) return customStorage;
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

export function loadSavedContracts(customStorage?: StorageLike): SalesContractData[] {
  const storage = resolveStorage(customStorage);
  if (!storage) return [];
  try {
    const raw = storage.getItem(SAVED_CONTRACTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SalesContractData =>
        Boolean(item && typeof item === 'object' && typeof item.id === 'string' && typeof item.numeroContrato === 'string')
    );
  } catch {
    return [];
  }
}

export function saveContractLocally(
  contract: SalesContractData,
  customStorage?: StorageLike
): SalesContractData[] {
  const storage = resolveStorage(customStorage);
  const stamped: SalesContractData = {
    ...contract,
    vendedorDocumento: formatBrazilianDocument(contract.vendedorDocumento),
    compradorDocumento: formatBrazilianDocument(contract.compradorDocumento),
    placa: contract.placa.trim().toUpperCase(),
    chassi: contract.chassi.trim().toUpperCase(),
    savedAt: new Date().toISOString(),
  };

  const existing = loadSavedContracts(storage || undefined).filter((c) => c.id !== stamped.id);
  const next = [stamped, ...existing].slice(0, MAX_SAVED_CONTRACTS);

  if (storage) {
    try {
      storage.setItem(SAVED_CONTRACTS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota issues safely
    }
  }
  return next;
}

export function deleteSavedContract(
  contractId: string,
  customStorage?: StorageLike
): SalesContractData[] {
  const storage = resolveStorage(customStorage);
  const next = loadSavedContracts(storage || undefined).filter((c) => c.id !== contractId);
  if (storage) {
    try {
      storage.setItem(SAVED_CONTRACTS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors safely
    }
  }
  return next;
}
