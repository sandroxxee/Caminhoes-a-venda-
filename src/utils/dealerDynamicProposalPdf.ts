import type { jsPDF as JsPDFType } from 'jspdf';
import type { PlanItem } from '../types';
import type { BillingCycle } from './pixCheckout';
import {
  calculateCommercialProposalPricing,
  clampCommercialDiscountPct,
  clampProposalValidityDays,
  clampTrialDays,
  type CommercialPricingResult,
} from './dealerProposalPricing';
import { formatCurrencyBRL, formatDateBR } from './bankValuation';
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

export interface DynamicProposalModuleFlags {
  destaqueVitrineBlindada: boolean;
  destaqueEstoqueFipeIa: boolean;
  destaqueEstudioIa: boolean;
  destaqueFeiraoVip: boolean;
  destaqueCentralMulticanal: boolean;
  destaqueLaudoXml: boolean;
  destaqueChatOpenGraph: boolean;
  destaqueAnalytics: boolean;
}

export interface DynamicDealerProposalInput {
  protocolo: string;
  dataEmissao: string;
  validadeDias: number;
  revendaNome: string;
  revendaCnpj?: string;
  responsavelNome?: string;
  cidadeUf?: string;
  revendaWhatsapp?: string;
  revendaLogoUrl?: string;
  estoqueEstimado: number;
  planoRecomendadoId: string;
  billingCycle: BillingCycle;
  extraDiscountPct: number;
  trialDays: number;
  condicaoEspecial: string;
  observacaoCotas: string;
  consultorNome?: string;
  consultorWhatsapp?: string;
  consultorEmail?: string;
  modules?: Partial<DynamicProposalModuleFlags>;
  siteContact?: { phone?: string; email?: string };
}

export interface DynamicProposalPillarItem {
  key: keyof DynamicProposalModuleFlags;
  numberLabel: string;
  title: string;
  description: string;
  icon: DatasheetIconName;
}

export interface DynamicProposalPlanTier {
  id: string;
  nome: string;
  isSelected: boolean;
  limiteAnuncios: number;
  destaqueAutomatico: boolean;
  badge: string;
  pricing: CommercialPricingResult;
  recursos: string[];
}

export interface DynamicDealerProposalData {
  protocolo: string;
  dataEmissaoIso: string;
  dataEmissaoFormatada: string;
  validadeDias: number;
  revendaNome: string;
  revendaNomeUpper: string;
  revendaIniciais: string;
  revendaCnpj: string;
  responsavelNome: string;
  cidadeUf: string;
  revendaWhatsapp: string;
  revendaLogoUrl: string;
  estoqueEstimado: number;
  billingCycle: BillingCycle;
  extraDiscountPct: number;
  trialDays: number;
  selectedPlan: DynamicProposalPlanTier;
  planTiers: DynamicProposalPlanTier[];
  pillars: DynamicProposalPillarItem[];
  condicaoEspecial: string;
  observacaoCotas: string;
  consultorNome: string;
  consultorWhatsapp: string;
  consultorEmail: string;
  whatsappActivationUrl: string;
  filename: string;
}

export const DYNAMIC_PROPOSAL_PILLARS: readonly DynamicProposalPillarItem[] = [
  {
    key: 'destaqueVitrineBlindada',
    numberLabel: '01',
    title: 'Vitrine Exclusiva & Sem Concorrentes',
    description:
      'Página dedicada para sua revenda com estoque próprio, localização por estado e zero anúncios de outras lojas nos seus veículos.',
    icon: 'shieldCheck',
  },
  {
    key: 'destaqueEstoqueFipeIa',
    numberLabel: '02',
    title: 'Cadastro Rápido, FIPE & Proteção de Placa',
    description:
      'Publicação ágil de caminhões e carretas com comparativo automático da Tabela FIPE, selo de oportunidade e ocultação de placa.',
    icon: 'truck',
  },
  {
    key: 'destaqueEstudioIa',
    numberLabel: '03',
    title: 'Estúdio de Artes 2x Retina & Reels',
    description:
      'Gera artes prontas para Feed e Stories com preço, telefone e logo da loja para divulgar veículos no Instagram e WhatsApp.',
    icon: 'camera',
  },
  {
    key: 'destaqueFeiraoVip',
    numberLabel: '04',
    title: 'Feirão Grade 2x2 & Vídeo MP4 30fps',
    description:
      'Monta comparativos em grade e vídeos animados com os principais destaques do pátio para acelerar campanhas semanais.',
    icon: 'star',
  },
  {
    key: 'destaqueCentralMulticanal',
    numberLabel: '05',
    title: 'Central Multicanal (23 Posicionamentos)',
    description:
      'Prepara anúncios e textos adaptados para Instagram, Facebook, WhatsApp, YouTube Shorts, OLX, Mercado Livre e portais parceiros.',
    icon: 'mapPin',
  },
  {
    key: 'destaqueLaudoXml',
    numberLabel: '06',
    title: 'Carta Bancária, Recibo & Contrato PDF',
    description:
      'Emite Carta de Avaliação para bancos, Recibo de Sinal/Quitação e Contrato de Compra e Venda com preenchimento automático.',
    icon: 'fileText',
  },
  {
    key: 'destaqueChatOpenGraph',
    numberLabel: '07',
    title: 'Chat Interno & Leads LGPD Qualificados',
    description:
      'Recebe interessados em financiamento, seguro, rastreador e laudo diretamente no painel exclusivo da sua revenda.',
    icon: 'handshake',
  },
  {
    key: 'destaqueAnalytics',
    numberLabel: '08',
    title: 'Relatórios de Origem, Equipe & XML',
    description:
      'Acompanha contatos por anúncio, facilita atualização automática via XML e funciona direto do celular da equipe.',
    icon: 'trendingDown',
  },
] as const;

const NAVY_DEEP: RgbColor = [4, 10, 24];
const NAVY_CARD: RgbColor = [9, 21, 48];
const BLUE_PRIMARY: RgbColor = [24, 119, 242];
const BLUE_DEEP: RgbColor = [29, 78, 216];
const SKY_ACCENT: RgbColor = [56, 189, 248];
const GOLD_ACCENT: RgbColor = [250, 204, 21];
const AMBER_DARK: RgbColor = [146, 64, 14];
const AMBER_BG: RgbColor = [254, 252, 232];
const AMBER_BORDER: RgbColor = [245, 158, 11];
const EMERALD_DARK: RgbColor = [21, 128, 61];
const EMERALD_BRIGHT: RgbColor = [74, 222, 128];
const EMERALD_BG: RgbColor = [236, 253, 245];
const SLATE_900: RgbColor = [15, 23, 42];
const SLATE_700: RgbColor = [51, 65, 85];
const SLATE_600: RgbColor = [71, 85, 105];
const SLATE_400: RgbColor = [148, 163, 184];
const SLATE_200: RgbColor = [226, 232, 240];
const SURFACE_SOFT: RgbColor = [248, 250, 252];
const WHITE: RgbColor = [255, 255, 255];

function slugifySegment(value: string, fallback: string): string {
  const cleaned = (value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return cleaned || fallback;
}

function buildInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'RV';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export function buildDynamicDealerProposalData(
  input: DynamicDealerProposalInput,
  plans: PlanItem[]
): DynamicDealerProposalData {
  const revendaNome = sanitizePdfText(input.revendaNome) || 'Revenda Parceira';
  const revendaNomeUpper = revendaNome.toLocaleUpperCase('pt-BR');
  const revendaCnpj = sanitizePdfText(input.revendaCnpj) || 'A informar na ativação';
  const responsavelNome = sanitizePdfText(input.responsavelNome) || 'Diretoria Comercial';
  const cidadeUf = sanitizePdfText(input.cidadeUf) || 'Cobertura Nacional (27 UFs)';
  const revendaWhatsapp = sanitizePdfText(input.revendaWhatsapp) || '';
  const revendaLogoUrl = (input.revendaLogoUrl || '').trim();

  const protocolo = sanitizePdfText(input.protocolo) || `PROP-DIN-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`;
  const dataEmissaoIso = (input.dataEmissao || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const dataEmissaoFormatada = formatDateBR(dataEmissaoIso);
  const validadeDias = clampProposalValidityDays(input.validadeDias ?? 15);
  const billingCycle: BillingCycle = input.billingCycle === 'mensal' ? 'mensal' : 'anual';
  const extraDiscountPct = clampCommercialDiscountPct(input.extraDiscountPct ?? 0);
  const trialDays = clampTrialDays(input.trialDays ?? 0);
  const estoqueEstimado = Math.max(1, Math.min(500, Math.round(Number(input.estoqueEstimado) || 25)));

  const safePlans = plans.length > 0 ? plans : [
    {
      id: 'plano-revenda',
      nome: 'Plano Revenda Pro',
      preco: 599.9,
      limite_anuncios: 50,
      destaque_automatico: true,
      recursos: [
        'Até 50 anúncios ativos simultâneos',
        'Vitrine exclusiva sem concorrentes',
        'Estúdio IA + Vídeo MP4 + 23 canais',
        'Carta Bancária, Recibo e Contrato PDF',
      ],
    },
  ];

  const matchedPlan =
    safePlans.find((p) => p.id === input.planoRecomendadoId) ||
    safePlans[safePlans.length - 1];

  const planTiers: DynamicProposalPlanTier[] = safePlans.map((plano) => {
    const isSelected = plano.id === matchedPlan.id;
    const pricing = calculateCommercialProposalPricing({
      baseMonthlyPrice: plano.preco,
      billingCycle,
      extraDiscountPct: isSelected ? extraDiscountPct : 0,
      stockCount: estoqueEstimado,
      slotLimit: plano.limite_anuncios,
    });

    let badge = 'OPÇÃO DE PLANO';
    if (isSelected) {
      badge = trialDays > 0 ? `SELECIONADO • ${trialDays}D PILOTO` : 'PLANO SELECIONADO';
    } else if (plano.preco <= 0) {
      badge = 'ENTRADA GRATUITA';
    } else if (plano.destaque_automatico) {
      badge = 'DESTAQUE AUTOMÁTICO';
    }

    return {
      id: plano.id,
      nome: sanitizePdfText(plano.nome),
      isSelected,
      limiteAnuncios: Math.max(1, Number(plano.limite_anuncios) || 1),
      destaqueAutomatico: Boolean(plano.destaque_automatico),
      badge,
      pricing,
      recursos: (plano.recursos || []).map((r) => sanitizePdfText(r)).filter(Boolean),
    };
  });

  const selectedPlan = planTiers.find((p) => p.isSelected) || planTiers[planTiers.length - 1];

  const moduleFlags = input.modules || {};
  const enabledPillars = DYNAMIC_PROPOSAL_PILLARS.filter(
    (pillar) => moduleFlags[pillar.key] !== false
  );
  const pillars = enabledPillars.length > 0 ? enabledPillars : [...DYNAMIC_PROPOSAL_PILLARS];

  const condicaoEspecial =
    sanitizePdfText(input.condicaoEspecial) ||
    `Ativação do ${selectedPlan.nome} para ${revendaNome} com vitrine exclusiva, estúdio de artes, central multicanal e geração ilimitada de fichas e contratos em PDF.`;

  const observacaoCotas =
    sanitizePdfText(input.observacaoCotas) ||
    '0% de comissão sobre vendas realizadas. Consultas veiculares pagas, vistorias presenciais e mídia patrocinada externa são opcionais e contratadas à parte.';

  const consultorNome =
    sanitizePdfText(input.consultorNome) || 'Equipe Comercial Caminhões à Venda';
  const consultorWhatsapp =
    sanitizePdfText(input.consultorWhatsapp) ||
    sanitizePdfText(input.siteContact?.phone) ||
    '(41) 99988-7766';
  const consultorEmail =
    sanitizePdfText(input.consultorEmail) ||
    sanitizePdfText(input.siteContact?.email) ||
    'comercial@caminhoesavenda.com.br';

  const cleanWaDigits = consultorWhatsapp.replace(/\D/g, '');
  const fullWaDigits = cleanWaDigits.startsWith('55') ? cleanWaDigits : `55${cleanWaDigits}`;
  const whatsappMessage = `Olá! Recebi a proposta ${protocolo} para ${revendaNome} (${selectedPlan.nome}) e gostaria de ativar a loja no portal Caminhões à Venda.`;
  const whatsappActivationUrl =
    cleanWaDigits.length >= 10
      ? `https://wa.me/${fullWaDigits}?text=${encodeURIComponent(whatsappMessage)}`
      : 'https://caminhoesavenda.com.br/planos';

  const dealerSlug = slugifySegment(revendaNome, 'revenda');
  const planSlug = slugifySegment(selectedPlan.nome, 'plano');
  const filename = `proposta-dinamica-${dealerSlug}-${planSlug}.pdf`;

  return {
    protocolo,
    dataEmissaoIso,
    dataEmissaoFormatada,
    validadeDias,
    revendaNome,
    revendaNomeUpper,
    revendaIniciais: buildInitials(revendaNome),
    revendaCnpj,
    responsavelNome,
    cidadeUf,
    revendaWhatsapp,
    revendaLogoUrl,
    estoqueEstimado,
    billingCycle,
    extraDiscountPct,
    trialDays,
    selectedPlan,
    planTiers,
    pillars,
    condicaoEspecial,
    observacaoCotas,
    consultorNome,
    consultorWhatsapp,
    consultorEmail,
    whatsappActivationUrl,
    filename,
  };
}

async function resolveDealerLogoDataUrl(url: string): Promise<{ dataUrl: string; format: 'PNG' | 'JPEG' } | null> {
  if (!url) return null;
  const trimmed = url.trim();
  if (trimmed.startsWith('data:image/png')) {
    return { dataUrl: trimmed, format: 'PNG' };
  }
  if (trimmed.startsWith('data:image/jpeg') || trimmed.startsWith('data:image/jpg')) {
    return { dataUrl: trimmed, format: 'JPEG' };
  }
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return null;
  }

  try {
    return await new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      const timer = window.setTimeout(() => resolve(null), 3500);
      img.onload = () => {
        window.clearTimeout(timer);
        try {
          const canvas = document.createElement('canvas');
          const maxDim = 256;
          const scale = Math.min(1, maxDim / Math.max(img.width || maxDim, img.height || maxDim));
          canvas.width = Math.max(1, Math.round((img.width || 128) * scale));
          canvas.height = Math.max(1, Math.round((img.height || 128) * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(null);
            return;
          }
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve({ dataUrl: canvas.toDataURL('image/png'), format: 'PNG' });
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => {
        window.clearTimeout(timer);
        resolve(null);
      };
      img.src = trimmed;
    });
  } catch {
    return null;
  }
}

function drawFooter(
  doc: JsPDFType,
  bodyFont: string,
  data: DynamicDealerProposalData,
  pageNum: number,
  totalPages: number
): void {
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 13;

  doc.setDrawColor(...SLATE_200);
  doc.setLineWidth(0.3);
  doc.line(margin, pageH - 14.5, pageW - margin, pageH - 14.5);

  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(7.1);
  doc.setTextColor(...SLATE_600);
  doc.text(
    `${data.protocolo}  •  Proposta para ${data.revendaNome}  •  ${data.selectedPlan.nome}`,
    margin,
    pageH - 9.5
  );

  doc.setFont(bodyFont, 'bold');
  doc.setTextColor(...NAVY_DEEP);
  doc.text(`Página ${pageNum} de ${totalPages}`, pageW - margin, pageH - 9.5, {
    align: 'right',
  });
}

export async function buildDynamicDealerProposalPdfDoc(
  input: DynamicDealerProposalInput,
  plans: PlanItem[]
): Promise<{ doc: JsPDFType; filename: string; data: DynamicDealerProposalData }> {
  const { jsPDF } = await import('jspdf');
  const data = buildDynamicDealerProposalData(input, plans);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const fonts = await registerDatasheetFonts(doc, 'site');
  const displayFont = fonts.displayFont;
  const bodyFont = fonts.bodyFont;

  const pageW = doc.internal.pageSize.getWidth(); // 210mm
  const margin = 13;
  const contentW = pageW - margin * 2; // 184mm
  const totalPages = 2;

  const [dealerLogoAsset, qrCodeUrl] = await Promise.all([
    resolveDealerLogoDataUrl(data.revendaLogoUrl),
    generateTruckQrCodeDataUrl(data.whatsappActivationUrl, 220),
  ]);

  // =========================================================================
  // PÁGINA 1: CAPA PERSONALIZADA (REVENDA + PLANO RECOMENDADO + BENEFÍCIOS)
  // =========================================================================
  doc.setFillColor(...WHITE);
  doc.rect(0, 0, pageW, 297, 'F');

  // Co-branded Masthead
  const mastheadH = 46;
  doc.setFillColor(...NAVY_DEEP);
  doc.rect(0, 0, pageW, mastheadH, 'F');
  drawSiteHorizonRule(doc, 0, mastheadH, pageW, 1.3);

  // Left: Site Brand Logo + Wordmark
  drawSiteBrandLogo(doc, margin, 8, 12.5);

  doc.setFont(bodyFont, 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(...SKY_ACCENT);
  doc.text('PROPOSTA COMERCIAL PERSONALIZADA B2B', margin + 15.5, 10.5);

  doc.setFont(displayFont, 'bold');
  doc.setFontSize(15.5);
  doc.setTextColor(...WHITE);
  doc.text('CAMINHÕES À VENDA', margin + 15.5, 17);

  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(...SLATE_400);
  doc.text(
    'Marketplace de Pesados, Estúdio & Mesa Documental',
    margin + 15.5,
    22
  );

  // Right: Dealership Identification Card
  const dealerBoxX = 117;
  const dealerBoxY = 6.5;
  const dealerBoxW = pageW - margin - dealerBoxX; // 80mm
  const dealerBoxH = 23.5;

  doc.setFillColor(...NAVY_CARD);
  doc.setDrawColor(...GOLD_ACCENT);
  doc.setLineWidth(0.45);
  doc.roundedRect(dealerBoxX, dealerBoxY, dealerBoxW, dealerBoxH, 2.5, 2.5, 'FD');

  const logoSize = 14.5;
  const logoX = dealerBoxX + 3.2;
  const logoY = dealerBoxY + 4.5;

  if (dealerLogoAsset) {
    doc.setFillColor(...WHITE);
    doc.roundedRect(logoX, logoY, logoSize, logoSize, 2, 2, 'F');
    doc.addImage(
      dealerLogoAsset.dataUrl,
      dealerLogoAsset.format,
      logoX + 0.8,
      logoY + 0.8,
      logoSize - 1.6,
      logoSize - 1.6
    );
  } else {
    doc.setFillColor(...NAVY_DEEP);
    doc.setDrawColor(...GOLD_ACCENT);
    doc.setLineWidth(0.35);
    doc.roundedRect(logoX, logoY, logoSize, logoSize, 2, 2, 'FD');
    doc.setFont(displayFont, 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...GOLD_ACCENT);
    doc.text(data.revendaIniciais, logoX + logoSize / 2, logoY + 9.2, { align: 'center' });
  }

  const dTextX = logoX + logoSize + 3.2;
  const dTextMaxW = dealerBoxX + dealerBoxW - dTextX - 3;

  doc.setFont(bodyFont, 'bold');
  doc.setFontSize(6);
  doc.setTextColor(...GOLD_ACCENT);
  doc.text('REVENDA PARCEIRA', dTextX, dealerBoxY + 5.8);

  doc.setFont(displayFont, 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...WHITE);
  const dealerNameLines = doc.splitTextToSize(data.revendaNome, dTextMaxW).slice(0, 2);
  doc.text(dealerNameLines, dTextX, dealerBoxY + 10.5);

  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(...SKY_ACCENT);
  const cityLine = doc.splitTextToSize(data.cidadeUf, dTextMaxW)[0] || data.cidadeUf;
  doc.text(cityLine, dTextX, dealerBoxY + (dealerNameLines.length > 1 ? 20.5 : 17.5));

  // Metadata Strip inside Masthead
  doc.setDrawColor(30, 58, 138);
  doc.setLineWidth(0.25);
  doc.line(margin, 33.5, pageW - margin, 33.5);

  const metaCols = [
    { label: 'PROTOCOLO', value: data.protocolo, color: GOLD_ACCENT },
    { label: 'A/C RESPONSÁVEL', value: data.responsavelNome, color: WHITE },
    { label: 'CNPJ DA REVENDA', value: data.revendaCnpj, color: SLATE_200 },
    {
      label: 'EMISSÃO / VALIDADE',
      value: `${data.dataEmissaoFormatada} (${data.validadeDias}d)`,
      color: SLATE_200,
    },
  ];
  const metaW = contentW / 4;
  metaCols.forEach((col, i) => {
    const mx = margin + i * metaW;
    doc.setFont(bodyFont, 'bold');
    doc.setFontSize(5.7);
    doc.setTextColor(...SLATE_400);
    doc.text(col.label, mx, 38);

    doc.setFont(bodyFont, 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(...col.color);
    const valClipped = doc.splitTextToSize(col.value, metaW - 3)[0] || col.value;
    doc.text(valClipped, mx, 42.6);
  });

  // -------------------------------------------------------------------------
  // SECTION 1: HERO CARD FOR SELECTED PLAN + DEALER ROI
  // -------------------------------------------------------------------------
  let y = 52.5;
  const sel = data.selectedPlan;
  const heroH = 56;

  doc.setFillColor(...NAVY_CARD);
  doc.setDrawColor(...BLUE_PRIMARY);
  doc.setLineWidth(0.5);
  doc.roundedRect(margin, y, contentW, heroH, 3, 3, 'FD');

  // Top Pill Badge
  doc.setFillColor(...BLUE_DEEP);
  const pillLabel = `PROPOSTA EXCLUSIVA PARA ${data.revendaNomeUpper}`;
  const pillWidth = Math.min(116, Math.max(66, doc.getTextWidth(pillLabel) * 0.9 + 18));
  doc.roundedRect(margin + 5, y + 4.5, pillWidth, 5.5, 1.5, 1.5, 'F');
  doc.setFont(bodyFont, 'bold');
  doc.setFontSize(6.2);
  doc.setTextColor(...SKY_ACCENT);
  const clippedPill = doc.splitTextToSize(pillLabel, pillWidth - 4)[0] || pillLabel;
  doc.text(clippedPill, margin + 7.5, y + 8.2);

  // Plan Title
  doc.setFont(displayFont, 'bold');
  doc.setFontSize(14.5);
  doc.setTextColor(...WHITE);
  doc.text(sel.nome, margin + 5, y + 17.5);

  const cycleLabel =
    data.billingCycle === 'anual'
      ? 'Ciclo Anual (20% OFF padrão)'
      : 'Ciclo Mensal Flexível';
  const extraLabel =
    data.extraDiscountPct > 0
      ? ` + ${data.extraDiscountPct}% desc. comercial negociado`
      : '';
  const trialLabel =
    data.trialDays > 0 ? `  •  ${data.trialDays} dias de implantação assistida` : '';

  doc.setFont(bodyFont, 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(...GOLD_ACCENT);
  doc.text(
    `Até ${sel.limiteAnuncios} veículo(s) simultâneo(s)  •  ${cycleLabel}${extraLabel}${trialLabel}`,
    margin + 5,
    y + 23.2
  );

  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(...SLATE_200);
  const summaryCopy = `Estrutura preparada para ${data.revendaNome} anunciar até ${sel.pricing.effectiveSlotCount} caminhões ativos (de um pátio estimado de ${data.estoqueEstimado} un.) com vitrine livre de concorrentes, artes prontas e documentos A4 em PDF.`;
  const summaryLines = doc.splitTextToSize(summaryCopy, 112).slice(0, 3);
  doc.text(summaryLines, margin + 5, y + 29);

  // Right Pricing Box inside Hero
  const pBoxW = 56;
  const pBoxX = margin + contentW - pBoxW - 4.5;
  const pBoxY = y + 4.5;
  const pBoxH = 34;

  doc.setFillColor(...NAVY_DEEP);
  doc.setDrawColor(...GOLD_ACCENT);
  doc.setLineWidth(0.45);
  doc.roundedRect(pBoxX, pBoxY, pBoxW, pBoxH, 2.2, 2.2, 'FD');

  doc.setFont(bodyFont, 'bold');
  doc.setFontSize(6);
  doc.setTextColor(...GOLD_ACCENT);
  doc.text('INVESTIMENTO NEGOCIADO', pBoxX + pBoxW / 2, pBoxY + 5.5, { align: 'center' });

  const mainPriceText =
    sel.pricing.finalMonthlyPrice <= 0
      ? 'Gratuito'
      : `${formatCurrencyBRL(sel.pricing.finalMonthlyPrice)}/mês`;
  doc.setFont(displayFont, 'bold');
  doc.setFontSize(14);
  doc.setTextColor(...EMERALD_BRIGHT);
  doc.text(mainPriceText, pBoxX + pBoxW / 2, pBoxY + 13.5, { align: 'center' });

  const subPriceText =
    sel.pricing.finalMonthlyPrice <= 0
      ? 'Plano de entrada (1 anúncio)'
      : data.billingCycle === 'anual'
        ? `Total anual: ${formatCurrencyBRL(sel.pricing.finalTotalPayable)}`
        : 'Cobrança mensal sem fidelidade';
  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(6.6);
  doc.setTextColor(...SLATE_200);
  doc.text(subPriceText, pBoxX + pBoxW / 2, pBoxY + 19.2, { align: 'center' });

  doc.setDrawColor(30, 58, 138);
  doc.setLineWidth(0.25);
  doc.line(pBoxX + 4, pBoxY + 22, pBoxX + pBoxW - 4, pBoxY + 22);

  doc.setFont(bodyFont, 'bold');
  doc.setFontSize(6.4);
  doc.setTextColor(...SKY_ACCENT);
  const costSlotLabel =
    sel.pricing.costPerTruckSlot > 0
      ? `${formatCurrencyBRL(sel.pricing.costPerTruckSlot)} / caminhão ativo`
      : 'R$ 0,00 / caminhão';
  doc.text(costSlotLabel, pBoxX + pBoxW / 2, pBoxY + 27, { align: 'center' });

  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(5.9);
  doc.setTextColor(...SLATE_400);
  doc.text(
    sel.pricing.totalSavingsVsMonthly > 0
      ? `Economia de ${formatCurrencyBRL(sel.pricing.totalSavingsVsMonthly)}`
      : '0% de comissão sobre vendas',
    pBoxX + pBoxW / 2,
    pBoxY + 31.2,
    { align: 'center' }
  );

  // Bottom 3 KPI strips inside Hero Card
  const kpiY = y + 41.5;
  const kpiGap = 3;
  const kpiW = (contentW - 10 - kpiGap * 2) / 3;
  const kpiItems = [
    {
      label: 'COMISSÃO POR VENDA',
      value: '0% Comissão',
      sub: 'Negociação direta da loja',
      color: EMERALD_BRIGHT,
    },
    {
      label: 'VITRINE DA REVENDA',
      value: sel.pricing.finalMonthlyPrice > 0 ? '100% Blindada' : 'Padrão',
      sub:
        sel.pricing.finalMonthlyPrice > 0
          ? 'Zero concorrentes nos seus anúncios'
          : 'Exibição padrão no catálogo',
      color: SKY_ACCENT,
    },
    {
      label: 'IMPACTO NO PÁTIO',
      value:
        sel.pricing.costShareOfReferenceTruckPct > 0
          ? `${sel.pricing.costShareOfReferenceTruckPct}% de 1 caminhão`
          : 'Sem custo mensal',
      sub: `Base de referência: ${formatCurrencyBRL(350_000)}`,
      color: GOLD_ACCENT,
    },
  ];

  kpiItems.forEach((kpi, idx) => {
    const kx = margin + 5 + idx * (kpiW + kpiGap);
    doc.setFillColor(...NAVY_DEEP);
    doc.setDrawColor(30, 58, 138);
    doc.setLineWidth(0.25);
    doc.roundedRect(kx, kpiY, kpiW, 11.5, 1.5, 1.5, 'FD');

    doc.setFont(bodyFont, 'bold');
    doc.setFontSize(5.5);
    doc.setTextColor(...SLATE_400);
    doc.text(kpi.label, kx + 3, kpiY + 3.6);

    doc.setFont(displayFont, 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(...kpi.color);
    doc.text(kpi.value, kx + 3, kpiY + 7.6);

    doc.setFont(bodyFont, 'normal');
    doc.setFontSize(5.7);
    doc.setTextColor(...SLATE_400);
    doc.text(kpi.sub, kx + 3, kpiY + 10.4);
  });

  // -------------------------------------------------------------------------
  // SECTION 2: SELECTED COMMERCIAL DELIVERABLES (UP TO 8 PILLARS IN 2 COLS)
  // -------------------------------------------------------------------------
  y = 115;

  doc.setFont(displayFont, 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...NAVY_DEEP);
  doc.text(`1. O QUE A ${data.revendaNomeUpper} RECEBE NA PARCERIA`, margin, y + 3.5);

  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(...SLATE_600);
  doc.text(
    'Recursos comerciais incluídos para acelerar vendas, padronizar documentação e proteger os leads do pátio.',
    margin,
    y + 8
  );

  y += 11.5;

  const colGap = 4;
  const cardW = (contentW - colGap) / 2;
  const cardH = 34.5;
  const rowGap = 3.2;

  data.pillars.slice(0, 8).forEach((pillar, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const px = margin + col * (cardW + colGap);
    const py = y + row * (cardH + rowGap);

    doc.setFillColor(...SURFACE_SOFT);
    doc.setDrawColor(...SLATE_200);
    doc.setLineWidth(0.32);
    doc.roundedRect(px, py, cardW, cardH, 2.2, 2.2, 'FD');

    drawPdfIconBadge(
      doc,
      pillar.icon,
      px + 3.5,
      py + 4,
      8.6,
      NAVY_CARD,
      GOLD_ACCENT,
      1.8,
      BLUE_DEEP
    );

    doc.setFont(bodyFont, 'bold');
    doc.setFontSize(6.2);
    doc.setTextColor(...BLUE_PRIMARY);
    doc.text(`PILAR ${pillar.numberLabel}`, px + 14.2, py + 6.4);

    doc.setFont(displayFont, 'bold');
    doc.setFontSize(8.6);
    doc.setTextColor(...NAVY_DEEP);
    const titleClipped = doc.splitTextToSize(pillar.title, cardW - 17)[0] || pillar.title;
    doc.text(titleClipped, px + 14.2, py + 11.2);

    doc.setFont(bodyFont, 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(...SLATE_700);
    const descLines = doc.splitTextToSize(pillar.description, cardW - 8).slice(0, 3);
    doc.text(descLines, px + 4, py + 17.5);
  });

  drawFooter(doc, bodyFont, data, 1, totalPages);

  // =========================================================================
  // PÁGINA 2: COMPARATIVO DE PLANOS, CONDIÇÃO COMERCIAL & ATIVAÇÃO QR CODE
  // =========================================================================
  doc.addPage();
  doc.setFillColor(...WHITE);
  doc.rect(0, 0, pageW, 297, 'F');

  // Compact Page 2 Header
  doc.setFillColor(...NAVY_DEEP);
  doc.rect(0, 0, pageW, 22, 'F');
  drawSiteHorizonRule(doc, 0, 22, pageW, 1.1);

  drawSiteBrandLogo(doc, margin, 4.5, 10.5);

  doc.setFont(displayFont, 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...WHITE);
  doc.text('PLANOS, CONDIÇÕES & ATIVAÇÃO', margin + 13.5, 10);

  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(...SKY_ACCENT);
  const subHeaderRight = doc.splitTextToSize(
    `Proposta ${data.protocolo}  •  ${data.revendaNome}`,
    120
  )[0];
  doc.text(subHeaderRight, margin + 13.5, 15.2);

  doc.setFont(bodyFont, 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...GOLD_ACCENT);
  doc.text(`Selecionado: ${sel.nome}`, pageW - margin, 12.5, { align: 'right' });

  // -------------------------------------------------------------------------
  // SECTION 3: 3-TIER PLAN COMPARISON HIGHLIGHTING SELECTED PLAN
  // -------------------------------------------------------------------------
  y = 29;

  doc.setFont(displayFont, 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...NAVY_DEEP);
  doc.text(
    `2. COMPARATIVO DE PLANOS (${data.billingCycle === 'anual' ? 'CICLO ANUAL' : 'CICLO MENSAL'})`,
    margin,
    y + 3.5
  );

  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...SLATE_600);
  doc.text(
    `O plano "${sel.nome}" está destacado abaixo conforme a seleção configurada para ${data.revendaNome}.`,
    margin,
    y + 8
  );

  y += 11.5;

  const tiers = data.planTiers.slice(0, 3);
  const tierGap = 4;
  const tierW = (contentW - tierGap * Math.max(0, tiers.length - 1)) / Math.max(1, tiers.length);
  const tierH = 82;

  tiers.forEach((tier, idx) => {
    const tx = margin + idx * (tierW + tierGap);
    const active = tier.isSelected;

    doc.setFillColor(...(active ? NAVY_DEEP : WHITE));
    doc.setDrawColor(...(active ? GOLD_ACCENT : SLATE_200));
    doc.setLineWidth(active ? 0.7 : 0.35);
    doc.roundedRect(tx, y, tierW, tierH, 2.5, 2.5, 'FD');

    // Top Ribbon
    doc.setFillColor(...(active ? GOLD_ACCENT : SURFACE_SOFT));
    doc.roundedRect(tx + 3, y + 3, tierW - 6, 5.4, 1.3, 1.3, 'F');
    doc.setFont(bodyFont, 'bold');
    doc.setFontSize(5.7);
    doc.setTextColor(...(active ? NAVY_DEEP : SLATE_600));
    const badgeClipped = doc.splitTextToSize(tier.badge, tierW - 8)[0] || tier.badge;
    doc.text(badgeClipped, tx + tierW / 2, y + 6.7, { align: 'center' });

    // Plan Name
    doc.setFont(displayFont, 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...(active ? WHITE : NAVY_DEEP));
    const tierNameClipped = doc.splitTextToSize(tier.nome, tierW - 8)[0] || tier.nome;
    doc.text(tierNameClipped, tx + 4, y + 14.5);

    // Price
    if (tier.pricing.finalMonthlyPrice <= 0) {
      doc.setFont(displayFont, 'bold');
      doc.setFontSize(13.5);
      doc.setTextColor(...(active ? EMERALD_BRIGHT : EMERALD_DARK));
      doc.text('Gratuito', tx + 4, y + 22.5);

      doc.setFont(bodyFont, 'normal');
      doc.setFontSize(6.6);
      doc.setTextColor(...(active ? SLATE_200 : SLATE_600));
      doc.text(`Até ${tier.limiteAnuncios} anúncio ativo`, tx + 4, y + 27.2);
    } else {
      doc.setFont(displayFont, 'bold');
      doc.setFontSize(13);
      doc.setTextColor(...(active ? GOLD_ACCENT : NAVY_DEEP));
      doc.text(`${formatCurrencyBRL(tier.pricing.finalMonthlyPrice)}/mês`, tx + 4, y + 22);

      doc.setFont(bodyFont, 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(...(active ? SKY_ACCENT : EMERALD_DARK));
      const billingSub =
        data.billingCycle === 'anual'
          ? `Anual: ${formatCurrencyBRL(tier.pricing.finalTotalPayable)}`
          : `Base tabela: ${formatCurrencyBRL(tier.pricing.monthlyBasePrice)}/mês`;
      doc.text(billingSub, tx + 4, y + 26.8);
    }

    doc.setFont(bodyFont, 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(...(active ? EMERALD_BRIGHT : BLUE_PRIMARY));
    const unitWord = tier.limiteAnuncios === 1 ? 'veículo' : 'veículos';
    doc.text(
      `Capacidade: até ${tier.limiteAnuncios} ${unitWord}`,
      tx + 4,
      y + 31.8
    );

    const divColor: RgbColor = active ? [30, 58, 138] : SLATE_200;
    doc.setDrawColor(...divColor);
    doc.setLineWidth(0.25);
    doc.line(tx + 4, y + 34.5, tx + tierW - 4, y + 34.5);

    // Feature list
    let fy = y + 39.5;
    tier.recursos.slice(0, 5).forEach((rec) => {
      if (fy > y + tierH - 5) return;
      drawPdfIcon(doc, 'check', tx + 3.8, fy - 2.5, 2.9, active ? EMERALD_BRIGHT : EMERALD_DARK);
      doc.setFont(bodyFont, 'normal');
      doc.setFontSize(6.6);
      doc.setTextColor(...(active ? WHITE : SLATE_700));
      const lines = doc.splitTextToSize(rec, tierW - 11.5).slice(0, 2);
      doc.text(lines, tx + 8, fy);
      fy += lines.length > 1 ? 7.6 : 5.4;
    });
  });

  // -------------------------------------------------------------------------
  // SECTION 4: CONDIÇÃO ESPECIAL & TRANSPARÊNCIA
  // -------------------------------------------------------------------------
  y = 129;

  doc.setFont(displayFont, 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...NAVY_DEEP);
  doc.text('3. CONDIÇÕES COMERCIAIS DA PROPOSTA', margin, y + 3.5);

  y += 7;

  // Special Condition Box
  const condBoxH = 38;
  doc.setFillColor(...EMERALD_BG);
  doc.setDrawColor(...EMERALD_DARK);
  doc.setLineWidth(0.35);
  doc.roundedRect(margin, y, contentW, condBoxH, 2.2, 2.2, 'FD');

  doc.setFont(bodyFont, 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(...EMERALD_DARK);
  const condHeader =
    data.trialDays > 0
      ? `CONDIÇÃO ESPECIAL & PILOTO (${data.trialDays} DIAS DE IMPLANTAÇÃO ASSISTIDA)`
      : 'CONDIÇÃO ESPECIAL & ESCOPO DA PARCERIA';
  doc.text(condHeader, margin + 4.5, y + 6);

  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(...SLATE_900);
  const condLines = doc.splitTextToSize(data.condicaoEspecial, contentW - 9).slice(0, 5);
  doc.text(condLines, margin + 4.5, y + 11.5);

  y += condBoxH + 4;

  // Transparency Note Box
  const obsBoxH = 23;
  doc.setFillColor(...AMBER_BG);
  doc.setDrawColor(...AMBER_BORDER);
  doc.setLineWidth(0.35);
  doc.roundedRect(margin, y, contentW, obsBoxH, 2.2, 2.2, 'FD');

  doc.setFont(bodyFont, 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(...AMBER_DARK);
  doc.text('TRANSPARÊNCIA OPERACIONAL & SERVIÇOS OPCIONAIS', margin + 4.5, y + 5.6);

  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(7.3);
  doc.setTextColor(...SLATE_900);
  const obsLines = doc.splitTextToSize(data.observacaoCotas, contentW - 9).slice(0, 3);
  doc.text(obsLines, margin + 4.5, y + 10.6);

  // -------------------------------------------------------------------------
  // SECTION 5: NEXT STEPS + CONSULTANT + WHATSAPP QR CODE
  // -------------------------------------------------------------------------
  y += obsBoxH + 7;

  doc.setFont(displayFont, 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...NAVY_DEEP);
  doc.text(`4. ATIVAÇÃO PARA ${data.revendaNomeUpper}`, margin, y + 3.5);

  y += 6.5;

  const actH = 62;
  const leftActW = contentW - 56;
  const qrBoxX = margin + leftActW + 4;
  const qrBoxW = 52;

  // Left card: Onboarding steps + consultant
  doc.setFillColor(...SURFACE_SOFT);
  doc.setDrawColor(...SLATE_200);
  doc.setLineWidth(0.35);
  doc.roundedRect(margin, y, leftActW, actH, 2.5, 2.5, 'FD');

  const steps = [
    {
      num: '1',
      title: 'Aprovação da Proposta',
      desc: `Confirme o plano "${sel.nome}" e o protocolo ${data.protocolo} pelo WhatsApp.`,
    },
    {
      num: '2',
      title: 'Configuração da Vitrine',
      desc: `Publicamos a logo de ${data.revendaNome}, dados de contato e primeiros veículos.`,
    },
    {
      num: '3',
      title: 'Artes, Leads e Documentos',
      desc: 'Equipe liberada para criar artes, receber leads e emitir fichas e contratos.',
    },
  ];

  let sy = y + 5.5;
  steps.forEach((step) => {
    doc.setFillColor(...BLUE_PRIMARY);
    doc.circle(margin + 7, sy + 1.2, 2.7, 'F');
    doc.setFont(bodyFont, 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...WHITE);
    doc.text(step.num, margin + 7, sy + 2.1, { align: 'center' });

    doc.setFont(displayFont, 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...NAVY_DEEP);
    doc.text(step.title, margin + 12, sy + 1.5);

    doc.setFont(bodyFont, 'normal');
    doc.setFontSize(6.9);
    doc.setTextColor(...SLATE_600);
    const sLines = doc.splitTextToSize(step.desc, leftActW - 16).slice(0, 2);
    doc.text(sLines, margin + 12, sy + 5.3);

    sy += sLines.length > 1 ? 13 : 11;
  });

  // Consultant strip inside Left card
  doc.setDrawColor(...SLATE_200);
  doc.setLineWidth(0.25);
  doc.line(margin + 4, y + actH - 16.5, margin + leftActW - 4, y + actH - 16.5);

  doc.setFont(bodyFont, 'bold');
  doc.setFontSize(6.4);
  doc.setTextColor(...BLUE_PRIMARY);
  doc.text('ATENDIMENTO COMERCIAL', margin + 4.5, y + actH - 12);

  doc.setFont(displayFont, 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...NAVY_DEEP);
  doc.text(data.consultorNome, margin + 4.5, y + actH - 7.5);

  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(7.1);
  doc.setTextColor(...SLATE_700);
  doc.text(
    `WhatsApp: ${data.consultorWhatsapp}   •   E-mail: ${data.consultorEmail}`,
    margin + 4.5,
    y + actH - 3.3
  );

  // Right card: QR Code Box
  doc.setFillColor(...NAVY_DEEP);
  doc.setDrawColor(...GOLD_ACCENT);
  doc.setLineWidth(0.45);
  doc.roundedRect(qrBoxX, y, qrBoxW, actH, 2.5, 2.5, 'FD');

  doc.setFont(bodyFont, 'bold');
  doc.setFontSize(6.3);
  doc.setTextColor(...GOLD_ACCENT);
  doc.text('ATIVAÇÃO RÁPIDA', qrBoxX + qrBoxW / 2, y + 6, { align: 'center' });

  const qrSize = 33;
  const qrX = qrBoxX + (qrBoxW - qrSize) / 2;
  const qrY = y + 9;
  doc.setFillColor(...WHITE);
  doc.roundedRect(qrX - 1.5, qrY - 1.5, qrSize + 3, qrSize + 3, 1.8, 1.8, 'F');
  if (qrCodeUrl) {
    doc.addImage(qrCodeUrl, 'PNG', qrX, qrY, qrSize, qrSize);
  }

  doc.setFont(bodyFont, 'bold');
  doc.setFontSize(6.6);
  doc.setTextColor(...WHITE);
  doc.text('Aponte a câmera para', qrBoxX + qrBoxW / 2, y + 48.5, { align: 'center' });
  doc.setTextColor(...SKY_ACCENT);
  doc.text('falar no WhatsApp', qrBoxX + qrBoxW / 2, y + 52.5, { align: 'center' });

  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(5.8);
  doc.setTextColor(...SLATE_400);
  doc.text(`Válida por ${data.validadeDias} dias`, qrBoxX + qrBoxW / 2, y + 57.5, {
    align: 'center',
  });

  drawFooter(doc, bodyFont, data, 2, totalPages);

  return { doc, filename: data.filename, data };
}

export async function generateDynamicDealerProposalPdf(
  input: DynamicDealerProposalInput,
  plans: PlanItem[]
): Promise<{ filename: string; data: DynamicDealerProposalData }> {
  const { doc, filename, data } = await buildDynamicDealerProposalPdfDoc(input, plans);
  doc.save(filename);
  return { filename, data };
}
