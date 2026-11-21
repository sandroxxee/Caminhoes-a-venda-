import { BankValuationLetter, TruckItem } from '../types';

const UNIDADES = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove'];
const DEZ_A_DEZENOVE = [
  'dez',
  'onze',
  'doze',
  'treze',
  'quatorze',
  'quinze',
  'dezesseis',
  'dezessete',
  'dezoito',
  'dezenove',
];
const DEZENAS = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
const CENTENAS = [
  '',
  'cento',
  'duzentos',
  'trezentos',
  'quatrocentos',
  'quinhentos',
  'seiscentos',
  'setecentos',
  'oitocentos',
  'novecentos',
];

function trioPorExtenso(n: number): string {
  const num = Math.floor(n) % 1000;
  if (num === 0) return '';
  if (num === 100) return 'cem';

  const c = Math.floor(num / 100);
  const d = Math.floor((num % 100) / 10);
  const u = num % 10;

  const parts: string[] = [];
  if (c > 0) parts.push(CENTENAS[c]);

  if (d === 1) {
    parts.push(DEZ_A_DEZENOVE[u]);
  } else {
    if (d > 1) parts.push(DEZENAS[d]);
    if (u > 0) parts.push(UNIDADES[u]);
  }

  return parts.join(' e ');
}

function inteiroPorExtenso(n: number): string {
  if (n === 0) return 'zero';

  const milhoes = Math.floor(n / 1_000_000);
  const milhares = Math.floor((n % 1_000_000) / 1_000);
  const resto = n % 1_000;

  const chunks: string[] = [];

  if (milhoes > 0) {
    chunks.push(`${trioPorExtenso(milhoes)} ${milhoes === 1 ? 'milhão' : 'milhões'}`);
  }

  if (milhares > 0) {
    if (milhares === 1) {
      chunks.push('mil');
    } else {
      chunks.push(`${trioPorExtenso(milhares)} mil`);
    }
  }

  if (resto > 0) {
    chunks.push(trioPorExtenso(resto));
  }

  if (chunks.length === 1) return chunks[0];

  const last = chunks[chunks.length - 1];
  const init = chunks.slice(0, -1);
  const shouldJoinWithE =
    resto > 0 && (resto < 100 || resto % 100 === 0)
      ? true
      : resto === 0 && chunks.length === 2;

  if (shouldJoinWithE) {
    return `${init.join(', ')} e ${last}`;
  }
  return chunks.join(', ');
}

/**
 * Converts a BRL numeric amount to formal Brazilian Portuguese words
 * (required on bank valuation letters / laudos de avaliação).
 */
export function numeroParaExtensoBRL(valor: number): string {
  const safe = Number.isFinite(valor) && valor >= 0 ? valor : 0;
  const inteiro = Math.floor(safe);
  const centavos = Math.round((safe - inteiro) * 100);

  const parts: string[] = [];

  if (inteiro > 0) {
    const isExactMillions = inteiro >= 1_000_000 && inteiro % 1_000_000 === 0;
    const moeda = inteiro === 1 ? 'real' : isExactMillions ? 'de reais' : 'reais';
    parts.push(`${inteiroPorExtenso(inteiro)} ${moeda}`);
  }

  if (centavos > 0) {
    parts.push(`${inteiroPorExtenso(centavos)} ${centavos === 1 ? 'centavo' : 'centavos'}`);
  }

  if (parts.length === 0) {
    return 'zero reais';
  }

  return parts.join(' e ');
}

export function formatCurrencyBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0);
}

export function formatDateBR(isoDate: string): string {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('T')[0].split('-');
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

export function addDaysIso(isoDate: string, days: number): string {
  const base = new Date(`${isoDate.split('T')[0]}T12:00:00Z`);
  if (Number.isNaN(base.getTime())) return isoDate;
  base.setUTCDate(base.getUTCDate() + Math.max(1, Math.round(days)));
  return base.toISOString().split('T')[0];
}

export function generateValuationProtocol(date = new Date(), sequence = 1): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const seq = String(Math.max(1, sequence)).padStart(4, '0');
  return `LAV-${y}${m}${d}-${seq}`;
}

export interface ValuationMetrics {
  valorMercado: number;
  valorPorExtenso: string;
  valorLiquidacao: number;
  valorLiquidacaoPorExtenso: string;
  variacaoFipePercent: number | null;
  classificacaoFipe: string;
}

export function computeValuationMetrics(
  valorMercado: number,
  valorFipe = 0,
  percentualLiquidacao = 85
): ValuationMetrics {
  const safeMercado = Math.max(0, Number(valorMercado) || 0);
  const safeFipe = Math.max(0, Number(valorFipe) || 0);
  const safeLiqPct = Math.max(50, Math.min(100, Number(percentualLiquidacao) || 85));
  const valorLiquidacao = Math.round((safeMercado * safeLiqPct) / 100);

  let variacaoFipePercent: number | null = null;
  let classificacaoFipe = 'Sem referência FIPE informada';

  if (safeFipe > 0) {
    variacaoFipePercent = Number((((safeMercado - safeFipe) / safeFipe) * 100).toFixed(1));
    if (variacaoFipePercent <= -2) {
      classificacaoFipe = `${Math.abs(variacaoFipePercent)}% abaixo da Tabela FIPE`;
    } else if (variacaoFipePercent >= 2) {
      classificacaoFipe = `${variacaoFipePercent}% acima da Tabela FIPE`;
    } else {
      classificacaoFipe = 'Alinhado à Tabela FIPE';
    }
  }

  return {
    valorMercado: safeMercado,
    valorPorExtenso: numeroParaExtensoBRL(safeMercado),
    valorLiquidacao,
    valorLiquidacaoPorExtenso: numeroParaExtensoBRL(valorLiquidacao),
    variacaoFipePercent,
    classificacaoFipe,
  };
}

export const BANK_PRESETS = [
  'Bradesco Financiamentos S.A.',
  'Itaú Unibanco S.A. — Veículos Pesados',
  'Santander Financiamentos (Aymoré Crédito)',
  'Banco do Brasil S.A.',
  'Caixa Econômica Federal',
  'Sicredi — Cooperativa de Crédito',
  'Sicoob — Sistema de Cooperativas',
  'BNDES / FINAME — Agente Financeiro',
  'Consórcio Nacional / Administradora',
];

export const PURPOSE_PRESETS = [
  'Financiamento Bancário / CDC Veículos Pesados',
  'Carta de Crédito / Contemplação de Consórcio',
  'Garantia Real / Refinanciamento de Frota',
  'Avaliação Patrimonial / Contábil / Seguro',
  'Comprovação de Valor de Mercado para Venda',
];

export function createDefaultValuationFromTruck(
  truck: TruckItem | undefined,
  siteSettings: { phone: string; email: string },
  sequence = 1
): Omit<BankValuationLetter, 'id' | 'created_at'> {
  const today = new Date().toISOString().split('T')[0];
  const fipe = truck?.preco_fipe || (truck ? Math.round(truck.preco * 1.05) : 365000);
  const mercado = truck?.preco || 330000;

  return {
    protocolo: generateValuationProtocol(new Date(), sequence),
    dataEmissao: today,
    validadeDias: 30,
    avaliadoraNome: 'CAMINHÕES À VENDA — Central de Avaliação de Veículos Pesados Ltda.',
    avaliadoraCnpj: '42.815.920/0001-64',
    avaliadoraEndereco: 'Av. das Nações Unidas, 14.261 — Brooklin, São Paulo/SP — CEP 04794-000',
    avaliadoraTelefone: siteSettings.phone,
    avaliadoraEmail: siteSettings.email,
    bancoDestinatario: BANK_PRESETS[0],
    agenciaGerente: 'Gerência de Crédito e Financiamento de Veículos Pesados',
    finalidade: PURPOSE_PRESETS[0],
    proponenteNome: 'Transportadora Modelo Rodoviário Ltda.',
    proponenteDocumento: '18.432.901/0001-12',
    proponenteCidadeUf: truck ? `${truck.cidade}/${truck.estado}` : 'Curitiba/PR',
    truckId: truck?.id,
    marca: truck?.marca || 'Mercedes-Benz',
    modelo: truck?.modelo || 'Actros 2651 S 6x4',
    categoria: truck?.carroceria || 'Cavalo Mecânico',
    anoFabricacao: truck?.ano_fabricacao || 2020,
    anoModelo: truck?.ano_modelo || 2020,
    placa: 'RHJ4E82',
    renavam: '01248596321',
    chassi: '9BM963424LB189402',
    cor: truck?.cor || 'Branco',
    combustivel: truck?.combustivel || 'Diesel S10',
    quilometragem: truck?.quilometragem ?? 280000,
    tracao: truck?.tracao || '6x4',
    cambio: truck?.cambio || 'Automático',
    carroceria: truck?.carroceria || 'Cavalo Mecânico',
    estadoGeral: 'Ótimo',
    motorCambio: 'Funcionamento regular, sem vazamentos aparentes, revisões em dia',
    cabinePintura: 'Estrutura original preservada, pintura e estofamento em ótimo estado',
    chassiEstrutura: 'Longarinas íntegras, numeração legível, sem indícios de emenda ou avaria',
    pneusEstado: 'Aproximadamente 75% de vida útil média nos eixos dianteiro e tração',
    documentacaoStatus: 'CRLV-e em dia, livre de bloqueios judiciais ou gravames impeditivos',
    historicoSinistro: 'Sem apontamento de sinistro de grande monta ou passagem por leilão',
    codigoFipe: '509142-3',
    valorFipe: fipe,
    valorMercado: mercado,
    percentualLiquidacao: 85,
    observacoesTecnicas:
      'Veículo inspecionado fisicamente e confrontado com médias praticadas em concessionárias, revendas especializadas e Tabela FIPE vigente na região.',
    responsavelNome: 'Carlos Eduardo Mendes',
    responsavelCargo: 'Perito Avaliador de Veículos Pesados',
    responsavelRegistro: 'CPF 312.448.990-18 • CRC/AV-PR 4082',
    localEmissao: truck ? `${truck.cidade}/${truck.estado}` : 'São Paulo/SP',
    incluirFoto: true,
    fotoUrl: truck?.imagens?.[0]?.image_url,
  };
}
