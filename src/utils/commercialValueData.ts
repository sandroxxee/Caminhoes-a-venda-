export interface PublicMarketIndicator {
  id: string;
  value: string;
  label: string;
  detail: string;
  source: string;
}

export interface PlatformCapabilityPillar {
  index: string;
  id: string;
  title: string;
  summary: string;
  deliverables: readonly string[];
  actionLabel: string;
  route: string;
  featured?: boolean;
}

export interface CommercialRoiCalculation {
  averageTruckPrice: number;
  estimatedMarginPerTruck: number;
  monthlyPlanCost: number;
  annualPlanCost: number;
  yearsPaidBySingleSale: number;
  planShareOfTicketPercent: number;
}

/**
 * Indicadores públicos consolidados do setor rodoviário e de caminhões usados no Brasil.
 * Fontes públicas: FENABRAVE, FENAUTO, CNT e ANTT (RNTRC).
 */
export const BRAZIL_HEAVY_MARKET_INDICATORS: readonly PublicMarketIndicator[] = [
  {
    id: 'used-trucks-2025',
    value: '404 mil+',
    label: 'Caminhões usados negociados em 2025',
    detail: 'Crescimento anual acima de 22% sobre 2024 (~350,8 mil unidades)',
    source: 'FENABRAVE / FENAUTO',
  },
  {
    id: 'circulating-fleet',
    value: '2,2 milhões+',
    label: 'Caminhões em circulação no Brasil',
    detail: 'Base ativa entre frotistas, transportadoras e autônomos',
    source: 'CNT / ANTT',
  },
  {
    id: 'rntrc-operators',
    value: '1,13 milhão+',
    label: 'Transportadores registrados no RNTRC',
    detail: '~319 mil transportadoras (ETCs) e ~816 mil autônomos (TACs)',
    source: 'ANTT / RNTRC',
  },
  {
    id: 'road-freight-share',
    value: '60% a 65%',
    label: 'Das cargas do país no modal rodoviário',
    detail: 'Setor de transportes responde por cerca de 3,1% do PIB nacional',
    source: 'CNT',
  },
] as const;

/**
 * Os 6 pilares reais construídos na plataforma ("Fez uma vez, está feito — do pátio ao fechamento").
 */
export const PLATFORM_COMMERCIAL_PILLARS: readonly PlatformCapabilityPillar[] = [
  {
    index: '01.',
    id: 'capture-and-ai-photos',
    title: 'Cadastro único, preparo de fotos e Laboratório IA',
    summary:
      'Cadastre o caminhão uma vez — ou importe o texto de um post do Facebook ou XML da loja. O sistema protege a placa no navegador, comprime em lote, avalia a foto de capa e trata imagens em 3 modos no Laboratório IA.',
    deliverables: [
      'Realce de pátio, Foto Limpa de estúdio e Arte Editorial (1:1, 4:5, 9:16 + Feirão 2×2)',
      'Desfoque de placa, compressor em lote e Prévia de Qualidade da Foto de Capa',
      'Consulta FIPE automática e extrator de anúncios em 1 clique',
    ],
    actionLabel: 'Abrir Laboratório IA',
    route: '/painel/estudio-ia',
    featured: true,
  },
  {
    index: '02.',
    id: 'multichannel-and-paid-traffic',
    title: 'Alcance em 23 destinos, Tráfego Pago e XML DMS',
    summary:
      'Multiplique o mesmo anúncio com foto, texto, hashtags e link UTM rastreável para redes sociais, classificados e mensagens, sem refazer trabalho manual toda semana.',
    deliverables: [
      '23 posicionamentos: Meta, Instagram, YouTube/Shorts, Google Ads, Mercado Livre (MLB1743), OLX, Webmotors, WhatsApp, Telegram e E-mail',
      'Feeds Meta AIA (XML/CSV) e sincronizador XML do DMS com baixa automática de vendidos',
      'Fila auditável: disparo oficial via OAuth ou fluxo assistido 1-a-1 sem simulações falsas',
    ],
    actionLabel: 'Ver Central de Divulgação',
    route: '/painel/divulgacao',
    featured: true,
  },
  {
    index: '03.',
    id: 'dedicated-dealer-storefront',
    title: 'Vitrine exclusiva da revenda e ativação sob medida',
    summary:
      'Sua loja ganha página própria com logo, estoque filtrado e selo de cadastro conferido — liberando ferramentas avançadas conforme o plano ativo.',
    deliverables: [
      'Vitrine dedicada da revenda no diretório público sem banners de concorrentes',
      'Cadastro gratuito para começar e evolução imediata para Destaque VIP ou Revenda Pro',
      'Painel limpo para acompanhar visualizações, cliques no WhatsApp e leads LGPD',
    ],
    actionLabel: 'Ver Planos Disponíveis',
    route: '/planos',
  },
  {
    index: '04.',
    id: 'buyer-protection-pdf',
    title: 'Atendimento direto sem vazar cliente para concorrente',
    summary:
      'Envie a Ficha Técnica A4/Mobile no WhatsApp sem links externos e mantenha seu anúncio VIP blindado contra banners de outras revendas.',
    deliverables: [
      'Ficha Técnica PDF profissional apenas com o QR Code do WhatsApp da loja',
      'Blindagem VIP nos planos pagos, selo Abaixo da FIPE e comparador lado a lado',
      'Simulador de financiamento e captação de leads LGPD (crédito, seguro e laudo)',
    ],
    actionLabel: 'Explorar Catálogo',
    route: '/caminhoes',
  },
  {
    index: '05.',
    id: 'freight-real-tolls',
    title: 'Calculadora de Frete com Google Maps e pedágio real',
    summary:
      'Ajude o motorista e o frotista a fechar a conta da operação na hora — uma ferramenta útil no dia a dia que traz compradores reais recorrentes para o portal.',
    deliverables: [
      'Rota interativa Google Maps + pedágio em tempo real calculado por número de eixos',
      'Estimativa de consumo de diesel, tempo de viagem, custos extras e lucro líquido',
      'Acesso público direto em /frete para motoristas autônomos e transportadoras',
    ],
    actionLabel: 'Testar Calculadora de Frete',
    route: '/frete',
  },
  {
    index: '06.',
    id: 'closing-documents-suite',
    title: 'Do balcão ao banco: 11 geradores de PDF + link WhatsApp',
    summary:
      'Elimine planilhas e contratos improvisados. Emita toda a papelada comercial e jurídica a partir dos dados já cadastrados do caminhão.',
    deliverables: [
      'Carta de Avaliação Bancária com presets de 8 bancos (BB, Bradesco, Itaú, Santander, Sicredi, Sicoob, BNDES e Rodobens)',
      'Dossiê Visual IA, Autorização de Intermediação, Recibo, Contrato (7 cláusulas), Catálogo de Frota e Proposta B2B',
      'Link seguro no WhatsApp para o cliente preencher os próprios dados no celular',
    ],
    actionLabel: 'Acessar Ferramentas no Painel',
    route: '/painel',
  },
] as const;

export function calculateCommercialRoi(params: {
  averageTruckPrice: number;
  marginPercent?: number;
  monthlyPlanCost: number;
}): CommercialRoiCalculation {
  const averageTruckPrice = Math.max(50_000, Math.round(Number(params.averageTruckPrice) || 350_000));
  const marginPercent = Math.min(20, Math.max(1, Number(params.marginPercent ?? 5) || 5));
  const monthlyPlanCost = Math.max(1, Number(params.monthlyPlanCost) || 299);
  const annualPlanCost = Math.round(monthlyPlanCost * 12 * 100) / 100;
  const estimatedMarginPerTruck = Math.round(averageTruckPrice * (marginPercent / 100));
  const yearsPaidBySingleSale = Number((estimatedMarginPerTruck / Math.max(1, annualPlanCost)).toFixed(1));
  const planShareOfTicketPercent = Number(((monthlyPlanCost / averageTruckPrice) * 100).toFixed(3));

  return {
    averageTruckPrice,
    estimatedMarginPerTruck,
    monthlyPlanCost,
    annualPlanCost,
    yearsPaidBySingleSale,
    planShareOfTicketPercent,
  };
}
