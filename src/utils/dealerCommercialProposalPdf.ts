import type { jsPDF as JsPDFType } from 'jspdf';
import type { PartnerStore, PlanItem, TruckItem } from '../types';
import { formatCurrencyBRL, formatDateBR } from './bankValuation';
import { calculatePlanPricing, type BillingCycle } from './pixCheckout';
import { releaseCanvasMemory } from './memoryOptimization';
import {
  type DatasheetIconName,
  generateTruckQrCodeDataUrl,
  sanitizePdfText,
} from './truckDatasheet';
import {
  type RgbColor,
  drawPdfIcon,
  drawPdfIconBadge,
  drawSiteBrandLogo,
  drawSiteHorizonRule,
  registerDatasheetFonts,
} from './pdfDatasheetTheme';

export interface DealerCapabilityModule {
  id: string;
  badge: string;
  title: string;
  icon: DatasheetIconName;
  technicalSummary: string;
  commercialPitch: string;
  highlights: string[];
}

export interface DealerPlanComparisonRow {
  feature: string;
  freeValue: string;
  vipValue: string;
  proValue: string;
}

export interface DealerCommercialProposalOptions {
  targetDealerName?: string;
  targetDealerCityUf?: string;
  consultantName?: string;
  consultantWhatsapp?: string;
  consultantEmail?: string;
  billingCycle?: BillingCycle;
  extraDiscountPct?: number;
  trialDays?: number;
  customNotes?: string;
  showcaseImageUrls?: string[];
}

export interface DealerCommercialProposalModel {
  protocolCode: string;
  issuedAtIso: string;
  issuedAtFormatted: string;
  targetDealerName: string;
  targetDealerCityUf: string;
  consultantName: string;
  consultantWhatsapp: string;
  consultantEmail: string;
  billingCycle: BillingCycle;
  extraDiscountPct: number;
  trialDays: number;
  proPlanLimit: number;
  customNotes: string;
  activeListingsCount: number;
  activeDealersCount: number;
  averageTruckPrice: number;
  proPlanMonthlyCost: number;
  proPlanAnnualEffectiveMonthly: number;
  proPlanAnnualSavings: number;
  proCostShareOfSingleTruckPercent: number;
  modules: DealerCapabilityModule[];
  comparisonRows: DealerPlanComparisonRow[];
  plans: Array<{
    id: string;
    nome: string;
    recommended: boolean;
    badge: string;
    monthlyBasePrice: number;
    effectiveMonthlyPrice: number;
    totalPayable: number;
    annualSavings: number;
    limiteAnuncios: number;
    destaqueAutomatico: boolean;
    recursos: string[];
  }>;
}

export const DEALER_PLATFORM_CAPABILITY_MODULES: DealerCapabilityModule[] = [
  {
    id: 'estoque-xml-crud',
    badge: 'MÓDULO 01 • ESTOQUE & AUTOMAÇÃO XML',
    title: 'Gestão de Estoque Supabase + Sincronizador XML com Baixa Automática',
    icon: 'truck',
    technicalSummary:
      'CRUD completo no banco principal (Supabase + cache local resiliente), extrator inteligente de texto, consulta Tabela FIPE automática e importador de Feeds XML (DMS, OLX, Webmotors, Meta) com agendador server-side.',
    commercialPitch:
      'Elimina 100% do retrabalho da equipe da loja: quando a revenda vende um caminhão e o retira do DMS/XML, o portal marca como VENDIDO automaticamente na próxima sincronização.',
    highlights: [
      'Status em 1 clique: Disponível, Reservado, Negociação e Vendido',
      'Selo automático "Abaixo da FIPE" sobre a referência atual',
      'Baixa automática de vendidos ausentes no feed XML da loja',
    ],
  },
  {
    id: 'laudo-carta-bancaria',
    badge: 'MÓDULO 02 • CRÉDITO & CONSÓRCIO',
    title: 'Emissor de Carta de Avaliação Bancária / Laudo Veicular A4',
    icon: 'shieldCheck',
    technicalSummary:
      'Gerador A4 institucional com número de protocolo, qualificação da avaliadora e proponente, vistoria técnica de 7 sistemas, comparativo FIPE, valor por extenso e cálculo automático de Liquidação Forçada / Garantia (70% a 90%).',
    commercialPitch:
      'Acelera a análise documental em financiamentos (CDC, BNDES Finame, Bancos de Montadoras) e cartas de consórcio diretamente no balcão da revenda em poucos minutos.',
    highlights: [
      'Presets para BB, Bradesco, Itaú, Santander, Sicredi, Sicoob, BNDES e Rodobens',
      'Preenchimento automático em 1 clique direto do estoque',
      'Histórico de laudos com reimpressão e exportação PDF',
    ],
  },
  {
    id: 'ficha-catalogo-pdf',
    badge: 'MÓDULO 03 • CENTRAL DE 11 PDFS & DOSSIÊ IA',
    title: 'Ficha Técnica A4, Dossiê Visual IA & Catálogo Executivo em Lote',
    icon: 'check',
    technicalSummary:
      'Central com 11 geradores de peças e documentos: Ficha Técnica A4/Mobile (zero links externos), Dossiê Visual / Laudo Comercial assistido por IA, Arte Oportunidade 3D, Anúncio Visual Universal e Catálogo Executivo multipágina com QR do WhatsApp.',
    commercialPitch:
      'O vendedor envia ficha técnica, dossiê fotográfico e catálogo com padrão de concessionária direto no WhatsApp do comprador, sem vazamento de lead para concorrentes.',
    highlights: [
      'Zero vazamento de lead: Ficha Técnica PDF sem links externos',
      'Dossiê Visual IA com protocolo e Catálogo Executivo de frota',
      'Arte Oportunidade 3D e Anúncio Visual prontos em 1 clique',
    ],
  },
  {
    id: 'fechamento-juridico',
    badge: 'MÓDULO 04 • FECHAMENTO JURÍDICO & LINK WHATSAPP',
    title: 'Recibo, Contrato, Autorização & Preenchimento Remoto via WhatsApp',
    icon: 'fileText',
    technicalSummary:
      'Emissão instantânea de Recibo (Sinal/Quitação), Contrato Particular de Compra e Venda (7 cláusulas formais: Código Civil, ATPV-e, ANTT/RNTRC), Autorização de Intermediação e link seguro para o cliente preencher os dados no celular via WhatsApp.',
    commercialPitch:
      'Agiliza a captação e o fechamento no pátio ou à distância: o cliente preenche os próprios dados pelo link do WhatsApp e a revenda emite o PDF conferido na hora.',
    highlights: [
      'Preenchimento remoto pelo cliente via link seguro no WhatsApp',
      'Autorização de Intermediação, Recibo e Contrato com valor por extenso',
      'Auto-preenchimento de Marca, Modelo, Ano, Placa, RENAVAM, Chassi e KM',
    ],
  },
  {
    id: 'estudio-ia-video',
    badge: 'MÓDULO 05 • LABORATÓRIO IA, ARTES & VÍDEO FLOW/FFMPEG',
    title: 'Laboratório IA (3 Modos), Prévia de Capa & Estúdio de Vídeo Comercial',
    icon: 'camera',
    technicalSummary:
      'Laboratório IA unificado em 3 modos (Realce Profissional, Foto Limpa de Estúdio e Arte Editorial 1:1 / 4:5 / 9:16 + Feirão 2×2), Prévia de Qualidade da Foto de Capa e Estúdio de Vídeo Comercial com produção Google Flow + Montador FFmpeg MP4 H.264.',
    commercialPitch:
      'Transforma fotos reais de pátio em anúncios de capa nítidos, criativos para Feed/Stories e vídeos comerciais narrados prontos para WhatsApp, Instagram e YouTube.',
    highlights: [
      '3 modos no Laboratório IA: Realce, Foto Limpa e Arte Editorial/Feirão',
      'Prévia de Qualidade de Capa, desfoque de placa e compressor em lote',
      'Estúdio Comercial com prompts Google Flow, narração e montagem MP4 FFmpeg',
    ],
  },
  {
    id: 'multicanal-utm-leads',
    badge: 'MÓDULO 06 • 23 CANAIS, TRÁFEGO PAGO, FRETE & LEADS LGPD',
    title: 'Central 23 Destinos, Tráfego Pago, Calculadora de Frete & Fila LGPD',
    icon: 'mapPin',
    technicalSummary:
      'Distribuição para 23 posicionamentos (Meta, Instagram, YouTube, Google Ads, Mercado Livre MLB1743, OLX, Webmotors, WhatsApp, Telegram), Painel de Tráfego Pago com Feeds Meta AIA XML/CSV, Calculadora de Frete com Google Maps e pedágio real por eixos, Leads LGPD e atribuição UTM.',
    commercialPitch:
      'Conecta distribuição diária, campanhas de tráfego pago, simulação real de frete/pedágio e fila isolada de leads LGPD (crédito, seguro e laudo) em um único painel.',
    highlights: [
      'Painel de Tráfego Pago (Meta/Google/YouTube/TikTok) + Feeds Meta AIA',
      'Calculadora de Frete com rota Google Maps, pedágio real por eixos e diesel',
      'Fila LGPD isolada por loja (/painel/mensagens) + Blindagem VIP sem concorrentes',
    ],
  },
];

export const DEALER_PLAN_COMPARISON_ROWS: DealerPlanComparisonRow[] = [
  {
    feature: 'Limite de Veículos Ativos no Estoque',
    freeValue: '1 anúncio (30 dias)',
    vipValue: 'Até 5 anúncios VIP',
    proValue: 'Até 50 anúncios simultâneos',
  },
  {
    feature: 'Blindagem VIP (Zero Banners de Concorrentes)',
    freeValue: 'Não incluso',
    vipValue: '100% Blindado na página',
    proValue: '100% Blindado (Vitrine + Anúncios)',
  },
  {
    feature: 'Posição no Topo das Buscas & Home',
    freeValue: 'Ordem padrão',
    vipValue: 'Destaque VIP Ouro automático',
    proValue: 'Prioridade Máxima Revenda Pro',
  },
  {
    feature: 'Selo "Cadastro Conferido / Loja Verificada"',
    freeValue: 'Sob análise',
    vipValue: 'Conferência Prioritária',
    proValue: 'Selo Oficial + Vitrine Exclusiva',
  },
  {
    feature: 'Ficha Técnica PDF (Sem Links Externos) + QR WhatsApp',
    freeValue: 'Incluso',
    vipValue: 'Incluso + Destaque Visual',
    proValue: 'Incluso + Catálogo Executivo em Lote',
  },
  {
    feature: 'Carta de Avaliação Bancária (Laudo PDF) + Recibo & Contrato',
    freeValue: 'Consulta básica',
    vipValue: 'Emissão Completa no Painel',
    proValue: 'Emissão Ilimitada + Histórico da Loja',
  },
  {
    feature: 'Sincronizador XML Automático + Baixa de Vendidos',
    freeValue: 'Manual',
    vipValue: 'Manual / Assistido',
    proValue: 'Automático Server-Side (1h / 6h / 24h)',
  },
  {
    feature: 'Estúdio de Artes (Feed/Stories) & Central Multicanal (23 Posicionamentos)',
    freeValue: 'Básico',
    vipValue: 'Acesso Completo + Exportação Social',
    proValue: '23 Posicionamentos + Feed Meta AIA + Fila LGPD',
  },
];

/**
 * Pure function that builds the commercial proposal data model for unit testing and PDF rendering.
 */
export function buildDealerCommercialProposalModel(
  trucks: TruckItem[],
  partners: PartnerStore[],
  plans: PlanItem[],
  siteSettings: { phone: string; email: string },
  options: DealerCommercialProposalOptions = {}
): DealerCommercialProposalModel {
  const billingCycle: BillingCycle = options.billingCycle || 'anual';
  const now = new Date();
  const ymd = now.toISOString().slice(0, 10).replace(/-/g, '');
  const protocolCode = `PROP-B2B-${ymd}-${String(Math.max(1, partners.length)).padStart(2, '0')}`;

  const approvedTrucks = trucks.filter((t) => t.status_publicacao === 'aprovado' && !t.vendido);
  const activeListingsCount = approvedTrucks.length > 0 ? approvedTrucks.length : trucks.length;
  const activeDealersCount = partners.length;

  const validPrices = trucks.map((t) => Number(t.preco) || 0).filter((p) => p > 50_000);
  const averageTruckPrice =
    validPrices.length > 0
      ? Math.round(validPrices.reduce((acc, p) => acc + p, 0) / validPrices.length)
      : 345_000;

  const extraDiscountPct = Math.max(
    0,
    Math.min(50, Math.round(Number(options.extraDiscountPct) || 0))
  );
  const discountFactor = (100 - extraDiscountPct) / 100;
  const trialDays = Math.max(0, Math.min(60, Math.round(Number(options.trialDays) || 0)));

  const normalizedPlans = (plans.length > 0 ? plans : []).map((p, idx) => {
    const pricing = calculatePlanPricing(p.preco, billingCycle);
    const isPro = p.id.includes('revenda') || p.limite_anuncios >= 20 || idx === 2;
    const isVip = !isPro && (p.id.includes('destaque') || idx === 1);
    const applyExtra = p.preco > 0 && extraDiscountPct > 0;
    const effectiveMonthlyPrice = applyExtra
      ? Math.round(pricing.effectiveMonthlyPrice * discountFactor * 100) / 100
      : pricing.effectiveMonthlyPrice;
    const months = billingCycle === 'anual' ? 12 : 1;
    const totalPayable = applyExtra
      ? Math.round(effectiveMonthlyPrice * months * 100) / 100
      : pricing.totalPayable;
    const annualSavings =
      p.preco > 0
        ? Math.max(
            0,
            Math.round(
              (p.preco * 12 -
                (Math.round(calculatePlanPricing(p.preco, 'anual').effectiveMonthlyPrice * discountFactor * 100) / 100) *
                  12) *
                100
            ) / 100
          )
        : 0;
    const limitLabel = p.limite_anuncios === 1 ? '1 CAMINHÃO' : `ATÉ ${p.limite_anuncios} CAMINHÕES`;
    return {
      id: p.id,
      nome: sanitizePdfText(p.nome) || p.nome,
      recommended: isPro || isVip,
      badge: isPro
        ? trialDays > 0
          ? `RECOMENDADO • ${trialDays} DIAS IMPLANTAÇÃO`
          : 'RECOMENDADO PARA LOJAS & FROTAS'
        : isVip
          ? `MAIS POPULAR (${limitLabel})`
          : 'ENTRADA / TESTE',
      monthlyBasePrice: pricing.monthlyBasePrice,
      effectiveMonthlyPrice,
      totalPayable,
      annualSavings,
      limiteAnuncios: Math.max(1, Number(p.limite_anuncios) || 1),
      destaqueAutomatico: p.destaque_automatico,
      recursos: p.recursos.map((r) => sanitizePdfText(r)).filter(Boolean),
    };
  });

  const freePlan = normalizedPlans.find((p) => p.monthlyBasePrice === 0) || normalizedPlans[0];
  const vipPlan =
    normalizedPlans.find((p) => p.id.includes('destaque')) || normalizedPlans[1];
  const proPlan =
    normalizedPlans.find((p) => p.id.includes('revenda') || p.limiteAnuncios >= 20) ||
    normalizedPlans[normalizedPlans.length - 1];

  const freeLimit = freePlan ? freePlan.limiteAnuncios : 1;
  const vipLimit = vipPlan ? vipPlan.limiteAnuncios : 5;
  const proPlanLimit = proPlan ? proPlan.limiteAnuncios : 50;

  const dynamicComparisonRows: DealerPlanComparisonRow[] = DEALER_PLAN_COMPARISON_ROWS.map(
    (row, idx) =>
      idx === 0
        ? {
            ...row,
            freeValue: `${freeLimit} ${freeLimit === 1 ? 'anúncio' : 'anúncios'} (30 dias)`,
            vipValue: `Até ${vipLimit} ${vipLimit === 1 ? 'anúncio' : 'anúncios'} VIP`,
            proValue: `Até ${proPlanLimit} anúncios simultâneos`,
          }
        : row
  );

  const proMonthlyBase = proPlan ? proPlan.monthlyBasePrice : 599.9;
  const proAnnualPricing = calculatePlanPricing(proMonthlyBase, 'anual');
  const proAnnualEffectiveWithExtra =
    Math.round(proAnnualPricing.effectiveMonthlyPrice * discountFactor * 100) / 100;
  const proAnnualSavingsWithExtra = Math.max(
    0,
    Math.round((proMonthlyBase * 12 - proAnnualEffectiveWithExtra * 12) * 100) / 100
  );

  const proCostShareOfSingleTruckPercent = Number(
    ((proAnnualEffectiveWithExtra / Math.max(1, averageTruckPrice)) * 100).toFixed(2)
  );

  return {
    protocolCode,
    issuedAtIso: now.toISOString(),
    issuedAtFormatted: formatDateBR(now.toISOString()),
    targetDealerName:
      sanitizePdfText(options.targetDealerName || '') ||
      'Revenda / Concessionária Parceira de Pesados',
    targetDealerCityUf:
      sanitizePdfText(options.targetDealerCityUf || '') || 'Brasil — Cobertura Nacional',
    consultantName:
      sanitizePdfText(options.consultantName || '') || 'Diretoria Comercial — Caminhões à Venda',
    consultantWhatsapp: sanitizePdfText(
      options.consultantWhatsapp || siteSettings?.phone || 'Canal Comercial Oficial'
    ),
    consultantEmail: sanitizePdfText(
      options.consultantEmail || siteSettings?.email || 'comercial@caminhoesavenda.com.br'
    ),
    billingCycle,
    extraDiscountPct,
    trialDays,
    proPlanLimit,
    customNotes:
      sanitizePdfText(options.customNotes || '') ||
      'Proposta comercial contempla ativação assistida da Vitrine Exclusiva da Revenda, importação de estoque via XML, liberação do Emissor de Cartas de Avaliação Bancária e organização na Central Multicanal.',
    activeListingsCount,
    activeDealersCount,
    averageTruckPrice,
    proPlanMonthlyCost: proMonthlyBase,
    proPlanAnnualEffectiveMonthly: proAnnualEffectiveWithExtra,
    proPlanAnnualSavings: proAnnualSavingsWithExtra,
    proCostShareOfSingleTruckPercent,
    modules: DEALER_PLATFORM_CAPABILITY_MODULES,
    comparisonRows: dynamicComparisonRows,
    plans: normalizedPlans,
  };
}

async function createA4Pdf(): Promise<JsPDFType> {
  const { jsPDF } = await import('jspdf');
  return new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
}

async function loadShowcasePhotoDataUrl(
  url: string | undefined,
  targetAspectRatio = 1.65,
  maxWidth = 820
): Promise<string | null> {
  if (!url) return null;
  if (typeof Image === 'undefined' || typeof document === 'undefined') {
    if (url.startsWith('data:image/jpeg') || url.startsWith('data:image/jpg')) {
      return url;
    }
    if (typeof process !== 'undefined' && process.versions?.node && url.startsWith('/')) {
      try {
        const fs = await import('node:fs/promises');
        const path = await import('node:path');
        const cleanRel = url.replace(/^\/+/, '');
        const candidatePath = path.join(process.cwd(), cleanRel);
        const buf = await fs.readFile(candidatePath);
        if (buf.byteLength > 500) {
          return `data:image/jpeg;base64,${buf.toString('base64')}`;
        }
      } catch {
        return null;
      }
    }
    return null;
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = (val: string | null) => {
      if (settled) return;
      settled = true;
      if (timer) window.clearTimeout(timer);
      resolve(val);
    };
    const timer =
      typeof window !== 'undefined' ? window.setTimeout(() => finish(null), 4500) : null;

    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const srcW = Math.max(1, img.naturalWidth);
          const srcH = Math.max(1, img.naturalHeight);
          const outW = Math.min(maxWidth, Math.max(480, srcW));
          const outH = Math.max(1, Math.round(outW / targetAspectRatio));

          const canvas = document.createElement('canvas');
          canvas.width = outW;
          canvas.height = outH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            releaseCanvasMemory(canvas);
            finish(null);
            return;
          }

          ctx.fillStyle = '#09132b';
          ctx.fillRect(0, 0, outW, outH);

          const scale = Math.max(outW / srcW, outH / srcH);
          const drawW = srcW * scale;
          const drawH = srcH * scale;
          const dx = (outW - drawW) * 0.5;
          const dy = (outH - drawH) * 0.48;
          ctx.drawImage(img, dx, dy, drawW, drawH);

          const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
          releaseCanvasMemory(canvas);
          finish(dataUrl);
        } catch {
          finish(null);
        }
      };
      img.onerror = () => finish(null);
      img.src = url;
    } catch {
      finish(null);
    }
  });
}

const NAVY_DEEP: RgbColor = [6, 15, 36];
const NAVY_CARD: RgbColor = [11, 24, 54];
const BLUE_PRIMARY: RgbColor = [24, 119, 242];
const SKY_ACCENT: RgbColor = [56, 189, 248];
const GOLD_ACCENT: RgbColor = [234, 179, 8];
const EMERALD_DARK: RgbColor = [21, 128, 61];
const EMERALD_BRIGHT: RgbColor = [37, 211, 102];
const SLATE_900: RgbColor = [15, 23, 42];
const SLATE_600: RgbColor = [71, 85, 105];
const SLATE_200: RgbColor = [226, 232, 240];
const SURFACE_SOFT: RgbColor = [248, 250, 252];
const WHITE: RgbColor = [255, 255, 255];

function drawPageHeader(
  doc: JsPDFType,
  displayFont: string,
  bodyFont: string,
  pageNumber: number,
  totalPages: number,
  subtitle: string,
  protocolCode: string
): void {
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 12;

  doc.setFillColor(...NAVY_DEEP);
  doc.rect(0, 0, pageW, 28, 'F');
  drawSiteHorizonRule(doc, 0, 27.6, pageW, 1.3);

  drawSiteBrandLogo(doc, margin, 4.5, 16);

  doc.setFont(displayFont, 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(...WHITE);
  doc.text('CAMINHÕES À VENDA', margin + 19, 11);

  doc.setFont(displayFont, 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(...GOLD_ACCENT);
  doc.text('DOSSIÊ TÉCNICO & PROPOSTA COMERCIAL B2B PARA REVENDAS', margin + 19, 16.2);

  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(203, 213, 225);
  const safeSub = doc.splitTextToSize(sanitizePdfText(subtitle), pageW - margin * 2 - 78)[0] || subtitle;
  doc.text(safeSub, margin + 19, 21.5);

  // Protocol + Page Pill on right
  const badgeW = 54;
  const badgeX = pageW - margin - badgeW;
  doc.setFillColor(...NAVY_CARD);
  doc.setDrawColor(...GOLD_ACCENT);
  doc.setLineWidth(0.35);
  doc.roundedRect(badgeX, 5, badgeW, 17.5, 2, 2, 'FD');

  doc.setFont(displayFont, 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(...GOLD_ACCENT);
  doc.text('PROPOSTA COMERCIAL B2B', badgeX + badgeW / 2, 9.5, { align: 'center' });

  doc.setFont(displayFont, 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...WHITE);
  doc.text(protocolCode, badgeX + badgeW / 2, 14.5, { align: 'center' });

  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(...SKY_ACCENT);
  doc.text(`Página ${pageNumber} de ${totalPages}`, badgeX + badgeW / 2, 19.5, { align: 'center' });
}

function drawPageFooter(
  doc: JsPDFType,
  fontFamily: string,
  model: DealerCommercialProposalModel,
  pageNumber: number,
  totalPages: number
): void {
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 12;

  doc.setDrawColor(...SLATE_200);
  doc.setLineWidth(0.3);
  doc.line(margin, pageH - 12, pageW - margin, pageH - 12);

  doc.setFont(fontFamily, 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...NAVY_DEEP);
  doc.text(
    `Caminhões à Venda — Plataforma B2B de Veículos Pesados  •  Atendimento Revendas: ${model.consultantWhatsapp}`,
    margin,
    pageH - 7.5
  );

  doc.setFont(fontFamily, 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(...SLATE_600);
  doc.text(
    `Emitido em ${model.issuedAtFormatted}  •  Pág. ${pageNumber}/${totalPages}`,
    pageW - margin,
    pageH - 7.5,
    { align: 'right' }
  );
}

/**
 * Builds the 3-page A4 Commercial B2B Dealer Presentation & Plan Proposal PDF.
 */
export async function buildDealerCommercialProposalPdfDoc(
  trucks: TruckItem[],
  partners: PartnerStore[],
  plans: PlanItem[],
  siteSettings: { phone: string; email: string },
  options: DealerCommercialProposalOptions = {}
): Promise<{ doc: JsPDFType; filename: string; model: DealerCommercialProposalModel }> {
  const model = buildDealerCommercialProposalModel(trucks, partners, plans, siteSettings, options);
  const doc = await createA4Pdf();
  const { displayFont, bodyFont: fontFamily } = await registerDatasheetFonts(doc, 'site');
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 12;
  const contentW = pageW - margin * 2;
  const totalPages = 3;

  // Pick 3 showcase truck photos from live inventory
  const candidateUrls =
    options.showcaseImageUrls && options.showcaseImageUrls.length > 0
      ? options.showcaseImageUrls
      : trucks
          .flatMap((t) => t.imagens?.map((img) => img.image_url) || [])
          .filter((u): u is string => Boolean(u && u.trim()))
          .slice(0, 3);

  const [photo1, photo2, photo3] = await Promise.all([
    loadShowcasePhotoDataUrl(candidateUrls[0], 1.55),
    loadShowcasePhotoDataUrl(candidateUrls[1], 1.55),
    loadShowcasePhotoDataUrl(candidateUrls[2], 1.55),
  ]);

  // =========================================================================
  // PAGE 1: CAPA EXECUTIVA, VITRINE COM IMAGENS & 4 PILARES DE VALOR B2B
  // =========================================================================
  drawPageHeader(
    doc,
    displayFont,
    fontFamily,
    1,
    totalPages,
    `Destinatário: ${model.targetDealerName} (${model.targetDealerCityUf})`,
    model.protocolCode
  );

  let y = 33;

  // Hero Commercial Banner Card (clean hairline gold-framed navy surface, zero chunky left stripe)
  const heroH = 44;
  doc.setFillColor(...NAVY_DEEP);
  doc.setDrawColor(...BLUE_PRIMARY);
  doc.setLineWidth(0.45);
  doc.roundedRect(margin, y, contentW, heroH, 3, 3, 'FD');

  doc.setFont(displayFont, 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(...EMERALD_BRIGHT);
  doc.text(
    'ECOSSISTEMA COMPLETO DE VENDAS, LAUDOS BANCÁRIOS E AUTOMAÇÃO PARA REVENDAS',
    margin + 6,
    y + 7.5
  );

  doc.setFont(displayFont, 'bold');
  doc.setFontSize(14.2);
  doc.setTextColor(...WHITE);
  doc.text(
    'Transforme seu Pátio de Caminhões em uma Máquina',
    margin + 6,
    y + 15.5
  );
  doc.text(
    'de Fechamento Comercial, Financiamento e Giro Rápido',
    margin + 6,
    y + 22
  );

  doc.setFont(fontFamily, 'normal');
  doc.setFontSize(8.1);
  doc.setTextColor(203, 213, 225);
  const heroDesc = doc.splitTextToSize(
    'Mais que um classificado: o Caminhões à Venda entrega à sua loja Vitrine 100% Blindada sem banners de concorrentes, Sincronizador XML com Baixa Automática de Vendidos, Emissor de Carta de Avaliação Bancária (Laudo PDF), Recibos, Contratos, Estúdio Criativo IA e Distribuição Multicanal.',
    contentW - 12
  );
  doc.text(heroDesc.slice(0, 3), margin + 6, y + 28.5);

  // Target Dealer Tag at bottom of hero
  doc.setFillColor(...NAVY_CARD);
  doc.setDrawColor(30, 58, 138);
  doc.setLineWidth(0.25);
  doc.roundedRect(margin + 6, y + 36.2, contentW - 12, 5.8, 1.2, 1.2, 'FD');
  doc.setFont(displayFont, 'bold');
  doc.setFontSize(7.1);
  doc.setTextColor(...GOLD_ACCENT);
  const targetBannerText =
    doc.splitTextToSize(
      `PROPOSTA PREPARADA PARA: ${model.targetDealerName.toUpperCase()}  •  ${model.targetDealerCityUf.toUpperCase()}`,
      contentW - 18
    )[0] || model.targetDealerName.toUpperCase();
  doc.text(targetBannerText, margin + 9, y + 40.2);

  y += heroH + 5;

  // Section: Showcase Visual da Plataforma (3 Image Cards)
  doc.setFont(displayFont, 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...NAVY_DEEP);
  doc.text('1. VITRINE VISUAL & TECNOLOGIA DE PONTA PARA VEÍCULOS PESADOS', margin, y + 3.5);
  doc.setFont(fontFamily, 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(...SLATE_600);
  doc.text(
    'Apresentação de alto padrão para compradores, frotistas, transportadoras e gerentes de banco.',
    margin,
    y + 8.2
  );

  y += 11;

  const cardGap = 4;
  const showcaseW = (contentW - cardGap * 2) / 3;
  const showcaseH = 54;
  const showcaseItems = [
    {
      photo: photo1,
      tag: 'VITRINE VIP SEM CONCORRENTES',
      title: '100% Foco no Caminhão da Sua Loja',
      subtitle:
        'Nos planos VIP e Revenda Pro, a página do seu caminhão bloqueia banners externos e destaca apenas o WhatsApp da sua equipe.',
    },
    {
      photo: photo2,
      tag: 'LAUDO BANCÁRIO & FICHA PDF',
      title: 'Dossiê A4 Pronto em 1 Clique',
      subtitle:
        'Gere Carta de Avaliação para Bancos/Consórcios e Ficha Técnica PDF sem links externos para enviar no WhatsApp do comprador.',
    },
    {
      photo: photo3,
      tag: 'AUTOMAÇÃO XML & MULTICANAL',
      title: 'Estoque Sincronizado + 23 Canais',
      subtitle:
        'Importe seu XML com baixa automática de vendidos e organize a divulgação em 23 posicionamentos, Meta AIA e Telegram.',
    },
  ];

  showcaseItems.forEach((item, idx) => {
    const cx = margin + idx * (showcaseW + cardGap);
    doc.setFillColor(...WHITE);
    doc.setDrawColor(...SLATE_200);
    doc.setLineWidth(0.35);
    doc.roundedRect(cx, y, showcaseW, showcaseH, 2.2, 2.2, 'FD');

    const imgH = 29;
    if (item.photo) {
      doc.addImage(item.photo, 'JPEG', cx + 1.2, y + 1.2, showcaseW - 2.4, imgH);
    } else {
      doc.setFillColor(...NAVY_CARD);
      doc.roundedRect(cx + 1.2, y + 1.2, showcaseW - 2.4, imgH, 1.5, 1.5, 'F');
      drawPdfIcon(doc, 'truck', cx + showcaseW / 2 - 4, y + 10, 8, SKY_ACCENT);
    }

    // Tag ribbon over image bottom
    doc.setFillColor(...NAVY_DEEP);
    doc.rect(cx + 1.2, y + imgH - 4.8, showcaseW - 2.4, 5, 'F');
    doc.setFont(fontFamily, 'bold');
    doc.setFontSize(6.2);
    doc.setTextColor(...GOLD_ACCENT);
    doc.text(item.tag, cx + 3, y + imgH - 1.3);

    doc.setFont(fontFamily, 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(...NAVY_DEEP);
    const titleLine = doc.splitTextToSize(item.title, showcaseW - 5)[0] || item.title;
    doc.text(titleLine, cx + 2.5, y + imgH + 6);

    doc.setFont(fontFamily, 'normal');
    doc.setFontSize(6.9);
    doc.setTextColor(...SLATE_600);
    const subLines = doc.splitTextToSize(item.subtitle, showcaseW - 5).slice(0, 4);
    doc.text(subLines, cx + 2.5, y + imgH + 10.8);
  });

  y += showcaseH + 6;

  // Section 2: 4 KPI Impact Strip
  const kpiGap = 3.5;
  const kpiW = (contentW - kpiGap * 3) / 4;
  const kpiH = 22;
  const kpis = [
    {
      label: 'CUSTO DO PLANO PRO / CAMINHÃO',
      value: `< ${model.proCostShareOfSingleTruckPercent}%`,
      note: `Sobre ticket médio de ${formatCurrencyBRL(model.averageTruckPrice)}`,
      color: EMERALD_DARK,
    },
    {
      label: 'CAPACIDADE REVENDA PRO',
      value: `Até ${model.proPlanLimit}`,
      note: 'Veículos pesados ativos simultâneos',
      color: BLUE_PRIMARY,
    },
    {
      label: 'DOCUMENTOS & LAUDOS A4',
      value: '5 Motores',
      note: 'Laudo Banco, Ficha, Catálogo, Recibo e Contrato',
      color: NAVY_DEEP,
    },
    {
      label: 'ECONOMIA NO CICLO ANUAL',
      value: model.extraDiscountPct > 0 ? `20% + ${model.extraDiscountPct}%` : '20% OFF',
      note: `Economia de ${formatCurrencyBRL(model.proPlanAnnualSavings)}/ano no ciclo anual`,
      color: EMERALD_DARK,
    },
  ];

  kpis.forEach((k, idx) => {
    const kx = margin + idx * (kpiW + kpiGap);
    doc.setFillColor(...SURFACE_SOFT);
    doc.setDrawColor(...SLATE_200);
    doc.setLineWidth(0.3);
    doc.roundedRect(kx, y, kpiW, kpiH, 2, 2, 'FD');

    doc.setFont(fontFamily, 'bold');
    doc.setFontSize(6.1);
    doc.setTextColor(...SLATE_600);
    doc.text(k.label, kx + 3, y + 5.5);

    doc.setFont(fontFamily, 'bold');
    doc.setFontSize(12.5);
    doc.setTextColor(...k.color);
    doc.text(k.value, kx + 3, y + 13.5);

    doc.setFont(fontFamily, 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(...SLATE_600);
    const noteLine = doc.splitTextToSize(k.note, kpiW - 5)[0] || k.note;
    doc.text(noteLine, kx + 3, y + 18.8);
  });

  y += kpiH + 6;

  // Section 3: 4 Pilares de Inteligência Comercial para a Revenda
  doc.setFont(displayFont, 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...NAVY_DEEP);
  doc.text('2. POR QUE AS REVENDAS DE PESADOS MIGRAM PARA O ECOSSISTEMA CAMINHÕES À VENDA', margin, y + 3.5);

  y += 6.5;

  const pillarGap = 3.5;
  const pillarW = (contentW - pillarGap) / 2;
  const pillarH = 34;
  const pillars: Array<{
    icon: DatasheetIconName;
    title: string;
    desc: string;
    bullet: string;
  }> = [
    {
      icon: 'shieldCheck',
      title: '1. Blindagem de Lead & Ficha PDF Sem Links Externos',
      desc: 'Em portais comuns, o cliente entra pelo seu caminhão e clica no banner do concorrente. Aqui sua página é blindada e a Ficha PDF leva apenas o seu WhatsApp e QR Code.',
      bullet: 'Resultado: 100% da atenção do comprador fica retida na sua equipe comercial.',
    },
    {
      icon: 'fileText',
      title: '2. Destrave Financiamentos com Laudo Bancário na Hora',
      desc: 'Gere Cartas de Avaliação Veicular A4 com protocolo, vistoria técnica, comparativo FIPE e cálculo de Liquidação Forçada para bancos e administradoras de consórcio.',
      bullet: 'Resultado: Menos burocracia bancária e fechamento mais rápido no balcão.',
    },
    {
      icon: 'truck',
      title: '3. Sincronização XML com Baixa Automática de Vendidos',
      desc: 'Conecte o link XML do seu sistema de loja (DMS/OLX/Meta). O agendador do servidor importa novos caminhões, atualiza preços e baixa automaticamente os vendidos.',
      bullet: 'Resultado: Zero anúncios desatualizados e zero tempo perdido cadastrando duas vezes.',
    },
    {
      icon: 'mapPin',
      title: '4. Distribuição Multicanal Mesmo sem API da Meta',
      desc: 'Conta do Facebook com restrição de Business Manager? Use nossa Fila Manual 1-a-1 com copy e link UTM prontos, Feed XML Meta AIA, Bot do Telegram e Estúdio de Artes.',
      bullet: 'Resultado: Rotina diária organizada com atribuição UTM real (Visita vs Clique vs Lead).',
    },
  ];

  pillars.forEach((p, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const px = margin + col * (pillarW + pillarGap);
    const py = y + row * (pillarH + pillarGap);

    doc.setFillColor(...WHITE);
    doc.setDrawColor(...SLATE_200);
    doc.setLineWidth(0.35);
    doc.roundedRect(px, py, pillarW, pillarH, 2.2, 2.2, 'FD');

    doc.setFillColor(...NAVY_DEEP);
    doc.roundedRect(px + 3, py + 3.5, 8, 8, 1.8, 1.8, 'F');
    drawPdfIcon(doc, p.icon, px + 4.8, py + 5.3, 4.4, GOLD_ACCENT);

    doc.setFont(fontFamily, 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(...NAVY_DEEP);
    doc.text(p.title, px + 13, py + 8.5);

    doc.setFont(fontFamily, 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...SLATE_600);
    const descLines = doc.splitTextToSize(p.desc, pillarW - 7).slice(0, 3);
    doc.text(descLines, px + 3.5, py + 15);

    doc.setFillColor(240, 253, 244);
    doc.roundedRect(px + 3, py + pillarH - 7.5, pillarW - 6, 5.2, 1.2, 1.2, 'F');
    doc.setFont(fontFamily, 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(...EMERALD_DARK);
    doc.text(p.bullet, px + 5, py + pillarH - 4);
  });

  drawPageFooter(doc, fontFamily, model, 1, totalPages);

  // =========================================================================
  // PAGE 2: RAIO-X TÉCNICO E COMERCIAL (6 MÓDULOS COMPLETOS DA PLATAFORMA)
  // =========================================================================
  doc.addPage();
  drawPageHeader(
    doc,
    displayFont,
    fontFamily,
    2,
    totalPages,
    'Mapeamento Completo: Tudo que a Plataforma Cria, Edita, Audita, Emite e Compartilha',
    model.protocolCode
  );

  y = 33;

  doc.setFont(displayFont, 'bold');
  doc.setFontSize(10.2);
  doc.setTextColor(...NAVY_DEEP);
  doc.text(
    '3. ARSENAL OPERACIONAL DA REVENDA — 6 MÓDULOS INTEGRADOS EM UM SÓ PAINEL',
    margin,
    y + 3.2
  );
  doc.setFont(fontFamily, 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(...SLATE_600);
  doc.text(
    'Cada ferramenta foi projetada especificamente para a operação real de compra, avaliação, divulgação e venda de caminhões e carretas.',
    margin,
    y + 7.6
  );

  y += 9.8;

  const modBoxH = 37.8;
  const modGap = 2.4;

  model.modules.forEach((mod) => {
    doc.setFillColor(...WHITE);
    doc.setDrawColor(...SLATE_200);
    doc.setLineWidth(0.35);
    doc.roundedRect(margin, y, contentW, modBoxH, 2.2, 2.2, 'FD');

    // Crisp framed vector icon badge
    drawPdfIconBadge(doc, mod.icon, margin + 4, y + 3.2, 8.8, NAVY_CARD, GOLD_ACCENT, 2, [30, 58, 138]);

    // Module Badge + Title
    doc.setFont(displayFont, 'bold');
    doc.setFontSize(6.3);
    doc.setTextColor(...BLUE_PRIMARY);
    doc.text(mod.badge, margin + 15.2, y + 5.6);

    doc.setFont(displayFont, 'bold');
    doc.setFontSize(8.9);
    doc.setTextColor(...NAVY_DEEP);
    const modTitle = doc.splitTextToSize(mod.title, contentW - 20)[0] || mod.title;
    doc.text(modTitle, margin + 15.2, y + 10.4);

    // Two columns inside module card: Technical Capability vs Commercial Gain
    const innerColW = (contentW - 18) / 2;
    const leftX = margin + 4.5;
    const rightX = leftX + innerColW + 5;

    doc.setFont(fontFamily, 'bold');
    doc.setFontSize(6.4);
    doc.setTextColor(...SLATE_900);
    doc.text('O QUE O SISTEMA FAZ (TÉCNICO):', leftX, y + 15.1);

    doc.setFont(fontFamily, 'normal');
    doc.setFontSize(6.6);
    doc.setTextColor(...SLATE_600);
    const techLines = doc.splitTextToSize(mod.technicalSummary, innerColW).slice(0, 3);
    doc.text(techLines, leftX, y + 18.4, { lineHeightFactor: 1.24 });

    doc.setFont(fontFamily, 'bold');
    doc.setFontSize(6.4);
    doc.setTextColor(...EMERALD_DARK);
    doc.text('GANHO COMERCIAL PARA A LOJA:', rightX, y + 15.1);

    doc.setFont(fontFamily, 'normal');
    doc.setFontSize(6.6);
    doc.setTextColor(...SLATE_900);
    const pitchLines = doc.splitTextToSize(mod.commercialPitch, innerColW).slice(0, 3);
    doc.text(pitchLines, rightX, y + 18.4, { lineHeightFactor: 1.24 });

    // Bottom highlight strip with 2 wrapped lines so all 3 highlights remain readable without clipping
    const stripH = 8.2;
    const stripY = y + modBoxH - stripH - 1.2;
    doc.setFillColor(...SURFACE_SOFT);
    doc.roundedRect(margin + 4.5, stripY, contentW - 9, stripH, 1.2, 1.2, 'F');
    doc.setFont(fontFamily, 'bold');
    doc.setFontSize(6.1);
    doc.setTextColor(...NAVY_DEEP);
    const bulletJoined = mod.highlights.map((h) => `• ${h}`).join('   ');
    const wrappedBullets = doc.splitTextToSize(bulletJoined, contentW - 13).slice(0, 2);
    doc.text(
      wrappedBullets,
      margin + 6.5,
      wrappedBullets.length > 1 ? stripY + 3.4 : stripY + 5.1,
      { lineHeightFactor: 1.28 }
    );

    y += modBoxH + modGap;
  });

  drawPageFooter(doc, fontFamily, model, 2, totalPages);

  // =========================================================================
  // PAGE 3: TABELA COMERCIAL DE PLANOS, COMPARATIVO, ROI & ATIVAÇÃO COMERCIAL
  // =========================================================================
  doc.addPage();
  drawPageHeader(
    doc,
    displayFont,
    fontFamily,
    3,
    totalPages,
    'Tabela Oficial de Planos, Matriz Comparativa de Recursos e Simulação de Retorno (ROI)',
    model.protocolCode
  );

  y = 33;

  doc.setFont(displayFont, 'bold');
  doc.setFontSize(10.2);
  doc.setTextColor(...NAVY_DEEP);
  doc.text('4. PLANOS COMERCIAIS PARA ANUNCIANTES E REVENDAS DE PESADOS', margin, y + 3.5);
  doc.setFont(fontFamily, 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...SLATE_600);
  const cycleSubtitle =
    model.billingCycle === 'anual'
      ? `Condições válidas para ciclo anual (20% OFF${model.extraDiscountPct > 0 ? ` + ${model.extraDiscountPct}% negociado` : ''}) com ativação assistida e blindagem contra concorrentes.`
      : `Condições válidas para ciclo mensal${model.extraDiscountPct > 0 ? ` (${model.extraDiscountPct}% OFF negociado)` : ''} com ativação assistida e opção de 20% OFF no ciclo anual.`;
  doc.text(cycleSubtitle, margin, y + 8.2);

  y += 11;

  // 3 Plan Cards Side-by-Side
  const planGap = 4;
  const planW = (contentW - planGap * 2) / 3;
  const planH = 68;

  model.plans.slice(0, 3).forEach((plano, idx) => {
    const px = margin + idx * (planW + planGap);
    const isPro = idx === 2;
    const isVip = idx === 1;

    doc.setFillColor(...(isPro ? NAVY_DEEP : WHITE));
    doc.setDrawColor(...(isPro ? GOLD_ACCENT : isVip ? BLUE_PRIMARY : SLATE_200));
    doc.setLineWidth(isPro || isVip ? 0.6 : 0.35);
    doc.roundedRect(px, y, planW, planH, 2.5, 2.5, 'FD');

    // Top ribbon
    doc.setFillColor(...(isPro ? GOLD_ACCENT : isVip ? BLUE_PRIMARY : SURFACE_SOFT));
    doc.roundedRect(px + 3, y + 3, planW - 6, 5.2, 1.2, 1.2, 'F');
    doc.setFont(displayFont, 'bold');
    doc.setFontSize(5.8);
    doc.setTextColor(...(isPro ? NAVY_DEEP : isVip ? WHITE : SLATE_600));
    doc.text(plano.badge, px + planW / 2, y + 6.5, { align: 'center' });

    // Plan Name
    doc.setFont(displayFont, 'bold');
    doc.setFontSize(10.2);
    doc.setTextColor(...(isPro ? WHITE : NAVY_DEEP));
    doc.text(plano.nome, px + 4, y + 14.2);

    // Pricing block — faithfully honors model.billingCycle AND extraDiscountPct
    if (plano.monthlyBasePrice === 0) {
      doc.setFont(displayFont, 'bold');
      doc.setFontSize(13.5);
      doc.setTextColor(...EMERALD_DARK);
      doc.text('Gratuito', px + 4, y + 22);
      doc.setFont(fontFamily, 'normal');
      doc.setFontSize(6.6);
      doc.setTextColor(...SLATE_600);
      doc.text(
        `Para testar com ${plano.limiteAnuncios} ${plano.limiteAnuncios === 1 ? 'anúncio ativo' : 'anúncios ativos'}`,
        px + 4,
        y + 26.8
      );
    } else {
      doc.setFont(displayFont, 'bold');
      doc.setFontSize(12.8);
      doc.setTextColor(...(isPro ? GOLD_ACCENT : NAVY_DEEP));
      doc.text(`${formatCurrencyBRL(plano.effectiveMonthlyPrice)}/mês`, px + 4, y + 21.6);

      doc.setFont(fontFamily, 'normal');
      doc.setFontSize(6.4);
      doc.setTextColor(...(isPro ? SKY_ACCENT : EMERALD_DARK));
      const priceNote =
        model.billingCycle === 'anual'
          ? model.extraDiscountPct > 0
            ? `Ciclo anual (20% + ${model.extraDiscountPct}% OFF) • Total ${formatCurrencyBRL(plano.totalPayable)}/ano`
            : `Ciclo anual (20% OFF) • Total ${formatCurrencyBRL(plano.totalPayable)}/ano (mensal ${formatCurrencyBRL(plano.monthlyBasePrice)})`
          : model.extraDiscountPct > 0
            ? `Ciclo mensal (${model.extraDiscountPct}% OFF negociado • tabela ${formatCurrencyBRL(plano.monthlyBasePrice)}/mês)`
            : `Ciclo mensal sem fidelidade (20% OFF disponível no plano anual)`;
      const priceNoteLines = doc.splitTextToSize(priceNote, planW - 8).slice(0, 2);
      doc.text(priceNoteLines, px + 4, y + 25.8, { lineHeightFactor: 1.22 });
    }

    // Divider line
    const dividerColor: RgbColor = isPro ? [30, 58, 138] : SLATE_200;
    doc.setDrawColor(...dividerColor);
    doc.setLineWidth(0.25);
    doc.line(px + 4, y + 32, px + planW - 4, y + 32);

    // Features list with crisp vector check icons (zero broken unicode glyphs)
    let fy = y + 36.8;
    plano.recursos.slice(0, 5).forEach((rec) => {
      drawPdfIcon(doc, 'check', px + 3.6, fy - 2.6, 3.1, isPro ? EMERALD_BRIGHT : EMERALD_DARK);

      doc.setFont(fontFamily, 'normal');
      doc.setFontSize(6.7);
      doc.setTextColor(...(isPro ? WHITE : SLATE_900));
      const line = doc.splitTextToSize(rec, planW - 11)[0] || rec;
      doc.text(line, px + 8, fy);
      fy += 5.7;
    });
  });

  y += planH + 5.5;

  // Section 5: Comparative Matrix Table
  doc.setFont(displayFont, 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...NAVY_DEEP);
  doc.text('5. MATRIZ COMPARATIVA DE FERRAMENTAS E BENEFÍCIOS POR PLANO', margin, y + 3.5);

  y += 6;

  const col1W = contentW * 0.43;
  const colOtherW = (contentW - col1W) / 3;
  const headerH = 7;
  const rowH = 6.2;

  // Table header
  doc.setFillColor(...NAVY_DEEP);
  doc.rect(margin, y, contentW, headerH, 'F');
  doc.setFont(displayFont, 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(...WHITE);
  doc.text('RECURSO / FERRAMENTA OPERACIONAL', margin + 3, y + 4.7);
  doc.text('BÁSICO GRATUITO', margin + col1W + colOtherW * 0.5, y + 4.7, { align: 'center' });
  doc.setTextColor(...SKY_ACCENT);
  doc.text('DESTAQUE VIP OURO', margin + col1W + colOtherW * 1.5, y + 4.7, { align: 'center' });
  doc.setTextColor(...GOLD_ACCENT);
  doc.text('PLANO REVENDA PRO', margin + col1W + colOtherW * 2.5, y + 4.7, { align: 'center' });

  y += headerH;

  model.comparisonRows.forEach((row, idx) => {
    doc.setFillColor(...(idx % 2 === 0 ? SURFACE_SOFT : WHITE));
    doc.setDrawColor(...SLATE_200);
    doc.setLineWidth(0.2);
    doc.rect(margin, y, contentW, rowH, 'FD');

    doc.setFont(fontFamily, 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(...SLATE_900);
    doc.text(
      doc.splitTextToSize(row.feature, col1W - 5)[0] || row.feature,
      margin + 3,
      y + 4.3
    );

    doc.setFont(fontFamily, 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(...SLATE_600);
    doc.text(row.freeValue, margin + col1W + colOtherW * 0.5, y + 4.3, { align: 'center' });

    doc.setFont(fontFamily, 'bold');
    doc.setTextColor(...BLUE_PRIMARY);
    doc.text(row.vipValue, margin + col1W + colOtherW * 1.5, y + 4.3, { align: 'center' });

    doc.setFont(fontFamily, 'bold');
    doc.setTextColor(...EMERALD_DARK);
    doc.text(row.proValue, margin + col1W + colOtherW * 2.5, y + 4.3, { align: 'center' });

    y += rowH;
  });

  y += 5.5;

  // Section 6: ROI & Commercial Activation Box with QR Code
  const ctaH = 46;
  doc.setFillColor(240, 253, 244);
  doc.setDrawColor(134, 239, 172);
  doc.setLineWidth(0.45);
  doc.roundedRect(margin, y, contentW, ctaH, 2.5, 2.5, 'FD');

  const qrUrl = await generateTruckQrCodeDataUrl(
    `https://wa.me/${model.consultantWhatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(
      `Olá! Recebi o Dossiê Comercial B2B (${model.protocolCode}) e quero ativar um plano para a revenda ${model.targetDealerName}.`
    )}`
  );

  const textAreaW = qrUrl ? contentW - 44 : contentW - 10;

  doc.setFont(displayFont, 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(...EMERALD_DARK);
  doc.text(
    '6. INTELIGÊNCIA DE RETORNO (ROI) & ATIVAÇÃO COMERCIAL PARA SUA LOJA',
    margin + 4.5,
    y + 7
  );

  doc.setFont(fontFamily, 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(...SLATE_900);
  const perVehicleCost = model.proPlanAnnualEffectiveMonthly / Math.max(1, model.proPlanLimit);
  const roiParagraph = doc.splitTextToSize(
    `No Plano Revenda Pro Anual (${formatCurrencyBRL(model.proPlanAnnualEffectiveMonthly)}/mês para até ${model.proPlanLimit} caminhões), o custo médio por veículo anunciado é de ${formatCurrencyBRL(perVehicleCost)}/mês — menos de ${model.proCostShareOfSingleTruckPercent}% do valor médio de um único caminhão (${formatCurrencyBRL(model.averageTruckPrice)}). Uma única venda fechada pela vitrine cobre com folga o investimento anual.`,
    textAreaW
  );
  doc.text(roiParagraph.slice(0, 3), margin + 4.5, y + 12.2, { lineHeightFactor: 1.28 });

  doc.setFont(fontFamily, 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...NAVY_DEEP);
  const notesLine = doc.splitTextToSize(`Condição Especial: ${model.customNotes}`, textAreaW).slice(0, 2);
  doc.text(notesLine, margin + 4.5, y + 26.2, { lineHeightFactor: 1.25 });

  // Contact strip inside box
  doc.setFillColor(...NAVY_DEEP);
  doc.roundedRect(margin + 4.5, y + ctaH - 10, textAreaW, 7.2, 1.5, 1.5, 'F');
  doc.setFont(fontFamily, 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(...GOLD_ACCENT);
  doc.text(
    `ATENDIMENTO COMERCIAL REVENDAS: WhatsApp ${model.consultantWhatsapp}  •  ${model.consultantEmail}`,
    margin + 7.5,
    y + ctaH - 5.3
  );

  if (qrUrl) {
    const qrBoxX = margin + contentW - 36;
    doc.setFillColor(...WHITE);
    doc.setDrawColor(...SLATE_200);
    doc.roundedRect(qrBoxX, y + 4, 32, 36, 2, 2, 'FD');
    doc.addImage(qrUrl, 'PNG', qrBoxX + 3, y + 5.5, 26, 26);
    doc.setFont(fontFamily, 'bold');
    doc.setFontSize(5.8);
    doc.setTextColor(...NAVY_DEEP);
    doc.text('ATIVAR PLANO NO WHATSAPP', qrBoxX + 16, y + 35.5, { align: 'center' });
  }

  drawPageFooter(doc, fontFamily, model, 3, totalPages);

  const safeDealerSlug = model.targetDealerName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);

  const filename = `proposta-comercial-revendas-${safeDealerSlug || 'b2b'}.pdf`;
  return { doc, filename, model };
}

/**
 * Generates and downloads the 3-page A4 Commercial B2B Dealer Presentation & Plan Proposal PDF.
 */
export async function generateDealerCommercialProposalPdf(
  trucks: TruckItem[],
  partners: PartnerStore[],
  plans: PlanItem[],
  siteSettings: { phone: string; email: string },
  options: DealerCommercialProposalOptions = {}
): Promise<string> {
  const { doc, filename } = await buildDealerCommercialProposalPdfDoc(
    trucks,
    partners,
    plans,
    siteSettings,
    options
  );
  doc.save(filename);
  return filename;
}
