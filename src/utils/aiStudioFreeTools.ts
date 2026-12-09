import type { jsPDF as JsPDFType } from 'jspdf';
import type { DatasheetIconName } from './truckDatasheet';
import {
  drawPdfIcon,
  drawPdfIconBadge,
  drawSiteBrandLogo,
  drawSiteHorizonRule,
  registerDatasheetFonts,
} from './pdfDatasheetTheme';

export type AssistantSpecialistMode =
  | 'monetizacao'
  | 'textos'
  | 'pdf'
  | 'icones'
  | 'analise'
  | 'geral';

export type AssistantThinkingDepth = 'LOW' | 'MEDIUM' | 'HIGH' | 'XHIGH';

export type AssistantAttachmentMime =
  | 'application/pdf'
  | 'image/png'
  | 'image/jpeg'
  | 'image/webp';

export interface AssistantAttachment {
  name: string;
  mimeType: AssistantAttachmentMime;
  dataBase64: string;
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface AiPdfKpi {
  label: string;
  value: string;
  note?: string;
}

export interface AiPdfSection {
  heading: string;
  summary: string;
  bullets: string[];
}

export interface AiPdfTable {
  title: string;
  headers: string[];
  rows: string[][];
}

export interface AiPdfBlueprint {
  title: string;
  subtitle: string;
  badge: string;
  accentColor: string;
  executiveSummary: string;
  kpis: AiPdfKpi[];
  sections: AiPdfSection[];
  table?: AiPdfTable;
  ctaTitle?: string;
  ctaText?: string;
  footerNote?: string;
}

export type AiPdfLayoutFormat = 'a4' | 'mobile';

export type SvgIconStyle = 'material-minimal' | 'duotone' | 'gradiente-3d' | 'selo-badge';

export interface GeneratedSvgIconItem {
  id: string;
  name: string;
  description: string;
  style: SvgIconStyle;
  palette: string[];
  svg: string;
}

export interface PdfTemplatePreset {
  id: string;
  label: string;
  badge: string;
  topic: string;
  audience: string;
  defaultLayout: AiPdfLayoutFormat;
  accentColor: string;
}

export const PDF_TEMPLATE_PRESETS: readonly PdfTemplatePreset[] = [
  {
    id: 'monetizacao-90d',
    label: 'Plano de Monetização (90 dias)',
    badge: 'MONETIZAÇÃO',
    topic:
      'Plano prático de monetização em 90 dias para o portal Caminhões à Venda: planos mensais/anuais para revendas, pacotes de destaque de anúncios, patrocínio direto de bancos/seguradoras/rastreadores, otimização de AdSense e metas mensais de faturamento.',
    audience: 'Fundador e equipe comercial do portal',
    defaultLayout: 'a4',
    accentColor: '#1d4ed8',
  },
  {
    id: 'midia-kit',
    label: 'Mídia Kit para Patrocinadores',
    badge: 'MÍDIA KIT',
    topic:
      'Mídia Kit comercial do portal Caminhões à Venda para apresentar a bancos de financiamento pesado, seguradoras de carga, fabricantes de pneus, rastreadores e implementadoras: perfil do público, formatos de banner/patrocínio direto, cotas mensais e diferenciais.',
    audience: 'Marcas, bancos e patrocinadores do setor rodoviário',
    defaultLayout: 'a4',
    accentColor: '#0f766e',
  },
  {
    id: 'guia-revenda-mobile',
    label: 'Apresentação Mobile p/ Revendas',
    badge: 'REVENDAS',
    topic:
      'Apresentação direta em formato celular para enviar no WhatsApp de donos de revendas de caminhões mostrando como anunciar estoque, gerar leads diretos sem comissão por venda e aproveitar os planos do portal.',
    audience: 'Donos e gerentes de revendas de veículos pesados',
    defaultLayout: 'mobile',
    accentColor: '#1d4ed8',
  },
  {
    id: 'playbook-whatsapp',
    label: 'Playbook de Textos & WhatsApp',
    badge: 'VENDAS',
    topic:
      'Playbook de mensagens prontas para WhatsApp, abordagem de novas revendas, follow-up de leads interessados em caminhões, quebra de objeções e fechamento de planos de assinatura.',
    audience: 'Equipe comercial e vendedores',
    defaultLayout: 'mobile',
    accentColor: '#7c3aed',
  },
  {
    id: 'checklist-anuncio',
    label: 'Guia do Anúncio que Vende Mais',
    badge: 'GUIA PRÁTICO',
    topic:
      'Checklist prático para anunciantes e motoristas fotografarem caminhões e carretas corretamente, preencherem ficha técnica, usarem referência FIPE e receberem mais contatos qualificados.',
    audience: 'Anunciantes particulares e revendas',
    defaultLayout: 'mobile',
    accentColor: '#b45309',
  },
  {
    id: 'relatorio-executivo',
    label: 'Relatório Executivo de Evolução',
    badge: 'ESTRATÉGIA',
    topic:
      'Relatório executivo de roadmap trimestral com prioridades de produto, SEO local por estado, aquisição orgânica de revendas, retenção e estrutura financeira enxuta.',
    audience: 'Gestão executiva do portal',
    defaultLayout: 'a4',
    accentColor: '#0f172a',
  },
];

export const DEFAULT_MANUAL_PDF_BLUEPRINT: AiPdfBlueprint = {
  title: 'Plano de Monetização — Caminhões à Venda',
  subtitle: 'Estrutura enxuta de receitas recorrentes, destaques e patrocínios diretos',
  badge: 'ESTRATÉGIA COMERCIAL',
  accentColor: '#1d4ed8',
  executiveSummary:
    'Roteiro prático para transformar o tráfego qualificado de compradores e vendedores de veículos pesados em receita previsível sem depender de intermediários caros.',
  kpis: [
    { label: 'Frente 1', value: 'Planos Revenda', note: 'Recorrência mensal/anual' },
    { label: 'Frente 2', value: 'Destaques', note: 'Impulsionamento por anúncio' },
    { label: 'Frente 3', value: 'Patrocínio', note: 'Bancos, seguros e peças' },
  ],
  sections: [
    {
      heading: '1. Assinaturas para Revendas de Pesados',
      summary: 'Receita recorrente com vitrine dedicada, múltiplos anúncios e selo de parceiro.',
      bullets: [
        'Plano Entrada: até 10 anúncios ativos + página pública da revenda.',
        'Plano Profissional: até 40 anúncios + destaques rotativos + ficha técnica em PDF.',
        'Desconto de 20% no ciclo anual para acelerar caixa e reduzir churn.',
      ],
    },
    {
      heading: '2. Patrocínio Direto & Publicidade Segmentada',
      summary: 'Monetize os espaços de alta intenção sem poluir a experiência dos planos VIP.',
      bullets: [
        'Banners diretos para financeiras, seguradoras de frotas, rastreadores e consórcios.',
        'Google AdSense nos espaços abertos de catálogo e artigos informativos.',
        'Cota de patrocinador oficial na ficha técnica PDF e no simulador de financiamento.',
      ],
    },
    {
      heading: '3. Parcerias por Lead Qualificado (CPA/CPL)',
      summary: 'Gere receita extra quando o comprador solicitar serviços complementares.',
      bullets: [
        'Encaminhamento opcional para cotação de seguro e financiamento de caminhões.',
        'Parceria com empresas de vistoria cautelar e consulta de histórico veicular.',
      ],
    },
  ],
  table: {
    title: 'Simulação de Frentes de Receita Mensal',
    headers: ['Fonte de Receita', 'Ticket Sugerido', 'Meta Inicial', 'Potencial/Mês'],
    rows: [
      ['Planos Revenda', 'R$ 199 – R$ 499', '20 revendas', 'R$ 5.500+'],
      ['Destaques Avulsos', 'R$ 39 – R$ 89', '40 anúncios', 'R$ 2.200+'],
      ['Patrocínio Direto', 'R$ 1.200 / cota', '2 parceiros', 'R$ 2.400+'],
    ],
  },
  ctaTitle: 'Próximo passo imediato',
  ctaText:
    'Aborde 15 revendas regionais com a apresentação mobile em PDF, ofereça 14 dias de teste guiado e valide o pacote mais procurado.',
  footerNote: 'Caminhões à Venda · Documento gerado localmente no Estúdio IA',
};

const ALLOWED_ATTACHMENT_MIMES = new Set<string>([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

export const MAX_ATTACHMENT_BASE64_CHARS = 11_000_000; // ~8 MB binary

export function validateAttachmentPayload(input: unknown): {
  ok: true;
  attachment?: AssistantAttachment;
} | {
  ok: false;
  error: string;
} {
  if (input === undefined || input === null) {
    return { ok: true };
  }
  if (typeof input !== 'object') {
    return { ok: false, error: 'Anexo inválido.' };
  }
  const raw = input as Record<string, unknown>;
  const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 140) : 'arquivo';
  const rawMime = typeof raw.mimeType === 'string' ? raw.mimeType.trim().toLowerCase() : '';
  const mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
  if (!ALLOWED_ATTACHMENT_MIMES.has(mimeType)) {
    return {
      ok: false,
      error: 'Tipo de anexo não suportado. Envie PDF, PNG, JPG ou WebP.',
    };
  }
  const rawData = typeof raw.dataBase64 === 'string' ? raw.dataBase64.trim() : '';
  const stripped = rawData.includes(';base64,')
    ? rawData.slice(rawData.indexOf(';base64,') + ';base64,'.length)
    : rawData;
  const cleaned = stripped.replace(/\s+/g, '');
  if (!cleaned || cleaned.length < 16) {
    return { ok: false, error: 'Arquivo anexado está vazio ou corrompido.' };
  }
  if (cleaned.length > MAX_ATTACHMENT_BASE64_CHARS) {
    return { ok: false, error: 'O anexo ultrapassa o limite máximo de 8 MB.' };
  }
  if (!/^[A-Za-z0-9+/=]+$/.test(cleaned)) {
    return { ok: false, error: 'Conteúdo base64 do anexo é inválido.' };
  }
  return {
    ok: true,
    attachment: {
      name: name || 'documento',
      mimeType: mimeType as AssistantAttachmentMime,
      dataBase64: cleaned,
    },
  };
}

const ALLOWED_SVG_TAGS = new Set([
  'svg',
  'g',
  'path',
  'circle',
  'ellipse',
  'rect',
  'line',
  'polyline',
  'polygon',
  'defs',
  'lineargradient',
  'radialgradient',
  'stop',
  'clippath',
  'title',
]);

const ALLOWED_SVG_ATTRS = new Set([
  'xmlns',
  'viewbox',
  'width',
  'height',
  'fill',
  'fill-opacity',
  'fill-rule',
  'clip-rule',
  'stroke',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-opacity',
  'stroke-dasharray',
  'opacity',
  'd',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'x',
  'y',
  'x1',
  'y1',
  'x2',
  'y2',
  'points',
  'transform',
  'id',
  'offset',
  'stop-color',
  'stop-opacity',
  'gradientunits',
  'gradienttransform',
  'clip-path',
]);

/**
 * Strictly sanitizes AI-generated SVG markup so only pure geometric vector
 * primitives and local gradient/clip references survive. Blocks scripts,
 * event handlers, foreignObject, external URLs, and javascript: schemes.
 */
export function sanitizeSvgMarkup(rawSvg: string): string | null {
  if (typeof rawSvg !== 'string') return null;
  let cleaned = rawSvg.trim();

  // Strip markdown fences if model included them
  const fenceMatch = cleaned.match(/```(?:svg|xml)?\s*([\s\S]*?)```/i);
  if (fenceMatch) {
    cleaned = fenceMatch[1].trim();
  }

  const startIdx = cleaned.search(/<svg\b/i);
  const endIdx = cleaned.toLowerCase().lastIndexOf('</svg>');
  if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) {
    return null;
  }
  cleaned = cleaned.slice(startIdx, endIdx + '</svg>'.length);

  // Remove XML comments, CDATA, processing instructions, dangerous elements with body
  cleaned = cleaned
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<!\[CDATA\[[\s\S]*?\]\]>/gi, '')
    .replace(/<\?[\s\S]*?\?>/g, '')
    .replace(/<\s*(script|foreignobject|iframe|object|embed|style|image|a|use|animate|set)\b[\s\S]*?<\/\s*\1\s*>/gi, '')
    .replace(/<\s*(script|foreignobject|iframe|object|embed|style|image|a|use|animate|set)\b[^>]*\/?>/gi, '');

  // Reconstruct tags keeping only whitelisted tags and safe attributes
  const sanitized = cleaned.replace(/<(\/?)([a-zA-Z][a-zA-Z0-9:-]*)([^>]*)>/g, (_match, slash: string, tagName: string, rawAttrs: string) => {
    const lowerTag = tagName.toLowerCase();
    if (!ALLOWED_SVG_TAGS.has(lowerTag)) {
      return '';
    }
    if (slash === '/') {
      return `</${tagName}>`;
    }

    const selfClosing = /\/\s*$/.test(rawAttrs);
    const attrSource = selfClosing ? rawAttrs.replace(/\/\s*$/, '') : rawAttrs;
    const safeAttrs: string[] = [];
    const attrRegex = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
    let attrMatch: RegExpExecArray | null;
    while ((attrMatch = attrRegex.exec(attrSource)) !== null) {
      const attrName = attrMatch[1];
      const lowerAttr = attrName.toLowerCase();
      const attrValue = (attrMatch[2] ?? attrMatch[3] ?? '').trim();

      if (lowerAttr.startsWith('on') || !ALLOWED_SVG_ATTRS.has(lowerAttr)) {
        continue;
      }

      const lowerVal = attrValue.toLowerCase().replace(/\s+/g, '');
      if (
        lowerVal.includes('javascript:') ||
        lowerVal.includes('vbscript:') ||
        lowerVal.includes('data:') ||
        lowerVal.includes('http://') ||
        lowerVal.includes('https://') ||
        lowerVal.includes('expression(')
      ) {
        continue;
      }
      // Allow url(#localId) only for fill/stroke/clip-path
      if (lowerVal.includes('url(') && !/^url\(#[a-zA-Z0-9_-]+\)$/i.test(attrValue)) {
        continue;
      }

      const escapedVal = attrValue.replace(/"/g, '&quot;');
      safeAttrs.push(`${attrName}="${escapedVal}"`);
    }

    if (lowerTag === 'svg') {
      const hasXmlns = safeAttrs.some((a) => a.toLowerCase().startsWith('xmlns='));
      const hasViewBox = safeAttrs.some((a) => a.toLowerCase().startsWith('viewbox='));
      if (!hasXmlns) safeAttrs.unshift('xmlns="http://www.w3.org/2000/svg"');
      if (!hasViewBox) safeAttrs.push('viewBox="0 0 64 64"');
    }

    const attrStr = safeAttrs.length > 0 ? ` ${safeAttrs.join(' ')}` : '';
    return `<${tagName}${attrStr}${selfClosing ? ' /' : ''}>`;
  });

  if (!/<svg\b/i.test(sanitized) || !/<\/svg>\s*$/i.test(sanitized)) {
    return null;
  }
  // Ensure there is at least one geometric shape
  if (!/<(path|circle|rect|ellipse|line|polyline|polygon)\b/i.test(sanitized)) {
    return null;
  }
  return sanitized;
}

export function svgToSafeDataUri(sanitizedSvg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(sanitizedSvg)}`;
}

export function normalizeHexColor(input: unknown, fallback = '#1d4ed8'): string {
  if (typeof input === 'string' && /^#[0-9a-fA-F]{6}$/.test(input.trim())) {
    return input.trim();
  }
  return fallback;
}

export function normalizePdfBlueprint(raw: unknown): AiPdfBlueprint {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const title =
    typeof obj.title === 'string' && obj.title.trim()
      ? obj.title.trim().slice(0, 120)
      : DEFAULT_MANUAL_PDF_BLUEPRINT.title;
  const subtitle =
    typeof obj.subtitle === 'string' && obj.subtitle.trim()
      ? obj.subtitle.trim().slice(0, 180)
      : DEFAULT_MANUAL_PDF_BLUEPRINT.subtitle;
  const badge =
    typeof obj.badge === 'string' && obj.badge.trim()
      ? obj.badge.trim().toUpperCase().slice(0, 32)
      : 'DOCUMENTO ESTRATÉGICO';
  const accentColor = normalizeHexColor(obj.accentColor, '#1d4ed8');
  const executiveSummary =
    typeof obj.executiveSummary === 'string' && obj.executiveSummary.trim()
      ? obj.executiveSummary.trim().slice(0, 600)
      : '';

  const kpis: AiPdfKpi[] = Array.isArray(obj.kpis)
    ? obj.kpis
        .slice(0, 4)
        .map((k) => {
          const item = k && typeof k === 'object' ? (k as Record<string, unknown>) : {};
          return {
            label: String(item.label || '').trim().slice(0, 40),
            value: String(item.value || '').trim().slice(0, 40),
            note: typeof item.note === 'string' ? item.note.trim().slice(0, 60) : undefined,
          };
        })
        .filter((k) => k.label && k.value)
    : [];

  const sections: AiPdfSection[] = Array.isArray(obj.sections)
    ? obj.sections
        .slice(0, 10)
        .map((s) => {
          const item = s && typeof s === 'object' ? (s as Record<string, unknown>) : {};
          const bullets = Array.isArray(item.bullets)
            ? item.bullets
                .slice(0, 8)
                .map((b) => String(b || '').trim().slice(0, 240))
                .filter(Boolean)
            : [];
          return {
            heading: String(item.heading || '').trim().slice(0, 100),
            summary: String(item.summary || '').trim().slice(0, 400),
            bullets,
          };
        })
        .filter((s) => s.heading)
    : [];

  let table: AiPdfTable | undefined;
  if (obj.table && typeof obj.table === 'object') {
    const t = obj.table as Record<string, unknown>;
    const headers = Array.isArray(t.headers)
      ? t.headers.slice(0, 5).map((h) => String(h || '').trim().slice(0, 40)).filter(Boolean)
      : [];
    const rows = Array.isArray(t.rows)
      ? t.rows
          .slice(0, 10)
          .map((r) =>
            Array.isArray(r)
              ? r.slice(0, headers.length || 5).map((c) => String(c || '').trim().slice(0, 80))
              : []
          )
          .filter((r) => r.length > 0)
      : [];
    if (headers.length >= 2 && rows.length >= 1) {
      table = {
        title: typeof t.title === 'string' && t.title.trim() ? t.title.trim().slice(0, 90) : 'Tabela Resumo',
        headers,
        rows,
      };
    }
  }

  return {
    title,
    subtitle,
    badge,
    accentColor,
    executiveSummary,
    kpis,
    sections: sections.length > 0 ? sections : DEFAULT_MANUAL_PDF_BLUEPRINT.sections,
    table,
    ctaTitle: typeof obj.ctaTitle === 'string' ? obj.ctaTitle.trim().slice(0, 90) : undefined,
    ctaText: typeof obj.ctaText === 'string' ? obj.ctaText.trim().slice(0, 360) : undefined,
    footerNote:
      typeof obj.footerNote === 'string' && obj.footerNote.trim()
        ? obj.footerNote.trim().slice(0, 100)
        : 'Caminhões à Venda · Criador de PDFs IA',
  };
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = normalizeHexColor(hex, '#1d4ed8').slice(1);
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function sanitizePdfText(text: string): string {
  return String(text || '')
    .replace(/\u2192/g, '->')
    .replace(/\u2014/g, '-')
    .replace(/\u2013/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2022/g, '-')
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

export function slugifyFilename(input: string, fallback = 'documento'): string {
  const slug = String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 56);
  return slug || fallback;
}

function resolveAiSectionIcon(heading: string, index: number): DatasheetIconName {
  const lower = heading.toLowerCase();
  if (/(caminh|frota|ve[ií]cul|estoque|p[aá]tio)/.test(lower)) return 'truck';
  if (/(monetiz|receita|pre[çc]o|plano|pix|financ|banco|lucro|roi|ticket)/.test(lower)) return 'creditCard';
  if (/(segur|laudo|garant|jur[ií]dic|compliance|auditor|check)/.test(lower)) return 'shieldCheck';
  if (/(revend|loja|concession|parceir|b2b|empresa)/.test(lower)) return 'building';
  if (/(mapa|regi[ãa]o|canal|divulga|tr[áa]fego|alcance|local)/.test(lower)) return 'mapPin';
  if (/(foto|imagem|v[íi]deo|arte|visual|design|criativ)/.test(lower)) return 'camera';
  if (/(meta|destaque|pr[êe]mio|estrateg|oportun|diferencial)/.test(lower)) return 'award';
  const fallbackIcons: DatasheetIconName[] = ['fileText', 'award', 'check', 'truck', 'building', 'creditCard'];
  return fallbackIcons[index % fallbackIcons.length];
}

/**
 * Builds a polished A4 Executive or Mobile Android Minimalist PDF locally
 * via jsPDF (100% free, zero external API cost).
 */
export async function buildAiStudioPdfDoc(
  rawBlueprint: AiPdfBlueprint,
  format: AiPdfLayoutFormat = 'a4'
): Promise<JsPDFType> {
  const { jsPDF } = await import('jspdf');
  const bp = normalizePdfBlueprint(rawBlueprint);
  const isMobile = format === 'mobile';
  const pageW = isMobile ? 108 : 210;
  const pageH = isMobile ? 216 : 297;
  const margin = isMobile ? 7.5 : 14;
  const contentW = pageW - margin * 2;
  const [ar, ag, ab] = hexToRgb(bp.accentColor);
  const accentRgb: [number, number, number] = [ar, ag, ab];
  const darkSlate: [number, number, number] = [15, 23, 42];
  const softTint: [number, number, number] = [
    Math.min(255, Math.round(ar + (255 - ar) * 0.9)),
    Math.min(255, Math.round(ag + (255 - ag) * 0.9)),
    Math.min(255, Math.round(ab + (255 - ab) * 0.9)),
  ];

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: isMobile ? [pageW, pageH] : 'a4',
    compress: true,
  });

  const { displayFont, bodyFont } = await registerDatasheetFonts(doc, 'site');

  const drawPageChrome = (pageNum: number, isFirst: boolean) => {
    doc.setFillColor(isMobile ? 247 : 255, isMobile ? 249 : 255, isMobile ? 252 : 255);
    doc.rect(0, 0, pageW, pageH, 'F');

    if (isMobile) {
      // Minimal Android Material status bar
      doc.setFont(displayFont, 'bold');
      doc.setFontSize(6.8);
      doc.setTextColor(71, 85, 105);
      doc.text('9:41', margin, 5.5);
      doc.setFont(bodyFont, 'normal');
      doc.text(`Pág. ${pageNum}`, pageW - margin, 5.5, { align: 'right' });

      // Gesture bar at bottom
      doc.setFillColor(203, 213, 225);
      doc.roundedRect((pageW - 26) / 2, pageH - 4.2, 26, 1.2, 0.6, 0.6, 'F');
    }

    if (!isFirst) {
      drawSiteHorizonRule(doc, 0, isMobile ? 8 : 0, pageW, isMobile ? 1.1 : 1.6);
    }

    // Subtle footer rule + clean footer text
    const footerY = isMobile ? pageH - 7.5 : pageH - 8;
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(margin, footerY - 3.2, pageW - margin, footerY - 3.2);

    doc.setFont(bodyFont, 'normal');
    doc.setFontSize(isMobile ? 6.4 : 7.4);
    doc.setTextColor(100, 116, 139);
    doc.text(sanitizePdfText(bp.footerNote || 'Caminhões à Venda'), margin, footerY);
    doc.setFont(displayFont, 'bold');
    doc.text(`Pág. ${pageNum}`, pageW - margin, footerY, { align: 'right' });
  };

  let pageNumber = 1;
  drawPageChrome(pageNumber, true);

  // Header Hero Banner with official brand emblem
  const headerTop = isMobile ? 9 : 0;
  const logoSize = isMobile ? 8.5 : 14;
  const textOffsetX = isMobile ? 4 : logoSize + 5;
  const textMaxW = contentW - (isMobile ? 8 : logoSize + 8);

  const titleLines = doc
    .setFont(displayFont, 'bold')
    .setFontSize(isMobile ? 12.5 : 18)
    .splitTextToSize(sanitizePdfText(bp.title), textMaxW);
  const subLines = doc
    .setFont(bodyFont, 'normal')
    .setFontSize(isMobile ? 7.8 : 9.6)
    .splitTextToSize(sanitizePdfText(bp.subtitle), textMaxW);
  const heroH =
    (isMobile ? 18 : 22) +
    titleLines.length * (isMobile ? 5.1 : 7.2) +
    subLines.length * (isMobile ? 3.8 : 4.7);

  if (isMobile) {
    doc.setFillColor(ar, ag, ab);
    doc.roundedRect(margin, headerTop, contentW, heroH, 3.6, 3.6, 'F');
    drawSiteBrandLogo(doc, margin + 4, headerTop + 3.6, logoSize);
  } else {
    doc.setFillColor(ar, ag, ab);
    doc.rect(0, 0, pageW, heroH + 5, 'F');
    drawSiteHorizonRule(doc, 0, heroH + 4.4, pageW, 1.3);
    drawSiteBrandLogo(doc, margin, 9, logoSize);
  }

  let cursorY = headerTop + (isMobile ? 8.2 : 11);
  // Badge
  doc.setFont(displayFont, 'bold');
  doc.setFontSize(isMobile ? 6.4 : 7.8);
  doc.setTextColor(219, 234, 254);
  doc.text(
    sanitizePdfText(bp.badge).toUpperCase(),
    margin + (isMobile ? logoSize + 6.5 : textOffsetX),
    cursorY
  );
  cursorY += isMobile ? 6.8 : 7.5;

  // Title
  doc.setFont(displayFont, 'bold');
  doc.setFontSize(isMobile ? 12.5 : 18);
  doc.setTextColor(255, 255, 255);
  doc.text(titleLines, margin + textOffsetX, cursorY);
  cursorY += titleLines.length * (isMobile ? 5.1 : 7.2) + 1.5;

  // Subtitle
  doc.setFont(bodyFont, 'normal');
  doc.setFontSize(isMobile ? 7.8 : 9.6);
  doc.setTextColor(226, 232, 240);
  doc.text(subLines, margin + textOffsetX, cursorY);

  let y = headerTop + heroH + (isMobile ? 5 : 11);
  const bottomLimit = isMobile ? pageH - 13 : pageH - 16;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > bottomLimit) {
      doc.addPage(isMobile ? [pageW, pageH] : 'a4', 'portrait');
      pageNumber += 1;
      drawPageChrome(pageNumber, false);
      y = isMobile ? 13 : 14;
    }
  };

  // Executive summary (clean hairline border + crisp vector icon badge, zero chunky left stripe)
  if (bp.executiveSummary) {
    const iconBox = isMobile ? 6.5 : 8;
    const textIndent = iconBox + 6;
    doc.setFont(bodyFont, 'normal');
    doc.setFontSize(isMobile ? 7.8 : 9.2);
    const sumLines = doc.splitTextToSize(
      sanitizePdfText(bp.executiveSummary),
      contentW - textIndent - 4
    );
    const boxH = Math.max(iconBox + 5.5, sumLines.length * (isMobile ? 3.8 : 4.5) + 7);
    ensureSpace(boxH + 4);

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.roundedRect(margin, y, contentW, boxH, 2.8, 2.8, 'FD');

    drawPdfIconBadge(
      doc,
      'fileText',
      margin + 3.2,
      y + 3.2,
      iconBox,
      softTint,
      accentRgb,
      1.6,
      [203, 213, 225]
    );

    doc.setTextColor(30, 41, 59);
    doc.text(sumLines, margin + textIndent, y + 5.5);
    y += boxH + (isMobile ? 4.5 : 5.8);
  }

  // KPI strip
  if (bp.kpis.length > 0) {
    const cols = isMobile ? Math.min(2, bp.kpis.length) : bp.kpis.length;
    const gap = 3;
    const cardW = (contentW - gap * (cols - 1)) / cols;
    const cardH = isMobile ? 17 : 19.5;
    const rowsNeeded = Math.ceil(bp.kpis.length / cols);
    ensureSpace(rowsNeeded * (cardH + gap) + 3);

    bp.kpis.forEach((kpi, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const cx = margin + col * (cardW + gap);
      const cy = y + row * (cardH + gap);

      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.3);
      doc.roundedRect(cx, cy, cardW, cardH, 2.4, 2.4, 'FD');

      doc.setFont(displayFont, 'bold');
      doc.setFontSize(isMobile ? 6.2 : 7.2);
      doc.setTextColor(100, 116, 139);
      doc.text(sanitizePdfText(kpi.label).toUpperCase(), cx + 3.2, cy + 5.2);

      doc.setFont(displayFont, 'bold');
      doc.setFontSize(isMobile ? 9.5 : 11.5);
      doc.setTextColor(ar, ag, ab);
      doc.text(sanitizePdfText(kpi.value).slice(0, isMobile ? 18 : 26), cx + 3.2, cy + 11);

      if (kpi.note) {
        doc.setFont(bodyFont, 'normal');
        doc.setFontSize(isMobile ? 5.9 : 6.9);
        doc.setTextColor(100, 116, 139);
        doc.text(sanitizePdfText(kpi.note).slice(0, isMobile ? 22 : 32), cx + 3.2, cy + 15.6);
      }
    });

    y += rowsNeeded * (cardH + gap) + 3;
  }

  // Sections with crisp framed vector icons
  bp.sections.forEach((section, secIdx) => {
    const iconBox = isMobile ? 6 : 7.2;
    const headingOffset = iconBox + 5.5;
    const sectionIcon = resolveAiSectionIcon(section.heading, secIdx);

    doc.setFont(displayFont, 'bold');
    doc.setFontSize(isMobile ? 9.2 : 11);
    const hLines = doc.splitTextToSize(
      sanitizePdfText(section.heading),
      contentW - headingOffset - 4
    );

    doc.setFont(bodyFont, 'normal');
    doc.setFontSize(isMobile ? 7.6 : 9);
    const sLines = section.summary
      ? doc.splitTextToSize(sanitizePdfText(section.summary), contentW - 8.5)
      : [];

    const bulletBlocks = section.bullets.map((b) =>
      doc.splitTextToSize(sanitizePdfText(b), contentW - 13)
    );

    const bulletHeight = bulletBlocks.reduce(
      (acc, lines) => acc + lines.length * (isMobile ? 3.7 : 4.4) + 1.3,
      0
    );
    const headerBlockH = Math.max(iconBox, hLines.length * (isMobile ? 4.3 : 5.1));
    const cardH =
      8 +
      headerBlockH +
      (sLines.length > 0 ? sLines.length * (isMobile ? 3.7 : 4.4) + 2.2 : 0) +
      bulletHeight;

    ensureSpace(cardH + 3.5);

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.roundedRect(margin, y, contentW, cardH, 2.8, 2.8, 'FD');

    drawPdfIconBadge(
      doc,
      sectionIcon,
      margin + 3.4,
      y + 3.4,
      iconBox,
      softTint,
      accentRgb,
      1.6,
      [226, 232, 240]
    );

    let sy = y + (isMobile ? 7.2 : 8.2);
    doc.setFont(displayFont, 'bold');
    doc.setFontSize(isMobile ? 9.2 : 11);
    doc.setTextColor(...darkSlate);
    doc.text(hLines, margin + headingOffset, sy);
    sy = y + 3.4 + headerBlockH + 3.5;

    if (sLines.length > 0) {
      doc.setFont(bodyFont, 'normal');
      doc.setFontSize(isMobile ? 7.6 : 9);
      doc.setTextColor(71, 85, 105);
      doc.text(sLines, margin + 4, sy);
      sy += sLines.length * (isMobile ? 3.7 : 4.4) + 2.2;
    }

    doc.setFont(bodyFont, 'normal');
    doc.setFontSize(isMobile ? 7.5 : 8.8);
    doc.setTextColor(30, 41, 59);
    for (const lines of bulletBlocks) {
      // Crisp vector bullet dot
      doc.setFillColor(ar, ag, ab);
      doc.circle(margin + 5.2, sy - 1.1, isMobile ? 0.65 : 0.75, 'F');
      doc.text(lines, margin + 8, sy);
      sy += lines.length * (isMobile ? 3.7 : 4.4) + 1.3;
    }

    y += cardH + (isMobile ? 3.8 : 4.8);
  });

  // Optional Table
  if (bp.table && bp.table.headers.length >= 2 && bp.table.rows.length > 0) {
    const colCount = bp.table.headers.length;
    const colW = contentW / colCount;
    const rowH = isMobile ? 6.5 : 7.5;
    const totalTableH = 9 + rowH * (bp.table.rows.length + 1) + 4;
    ensureSpace(totalTableH);

    drawPdfIcon(doc, 'scale', margin, y + 0.4, isMobile ? 3.6 : 4.2, accentRgb);
    doc.setFont(displayFont, 'bold');
    doc.setFontSize(isMobile ? 9 : 10.8);
    doc.setTextColor(...darkSlate);
    doc.text(sanitizePdfText(bp.table.title), margin + (isMobile ? 5.2 : 6), y + 3.9);
    y += 6.8;

    // Header row
    doc.setFillColor(ar, ag, ab);
    doc.roundedRect(margin, y, contentW, rowH, 1.8, 1.8, 'F');
    doc.setFont(displayFont, 'bold');
    doc.setFontSize(isMobile ? 6.4 : 7.8);
    doc.setTextColor(255, 255, 255);
    bp.table.headers.forEach((h, i) => {
      doc.text(
        sanitizePdfText(h).slice(0, isMobile ? 14 : 24),
        margin + i * colW + 2.5,
        y + rowH - 2.1
      );
    });
    y += rowH;

    // Data rows
    bp.table.rows.forEach((row, rIdx) => {
      ensureSpace(rowH + 2);
      if (rIdx % 2 === 0) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, y, contentW, rowH, 'F');
      }
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.2);
      doc.line(margin, y + rowH, margin + contentW, y + rowH);
      doc.setFont(bodyFont, 'normal');
      doc.setFontSize(isMobile ? 6.4 : 7.9);
      doc.setTextColor(30, 41, 59);
      row.slice(0, colCount).forEach((cell, i) => {
        doc.text(
          sanitizePdfText(cell).slice(0, isMobile ? 16 : 26),
          margin + i * colW + 2.5,
          y + rowH - 2.1
        );
      });
      y += rowH;
    });
    y += 5;
  }

  // CTA Block with crisp framed icon
  if (bp.ctaTitle || bp.ctaText) {
    const iconBox = isMobile ? 7 : 8.5;
    const textOffset = iconBox + 7;
    doc.setFont(bodyFont, 'normal');
    doc.setFontSize(isMobile ? 7.6 : 9);
    const ctaLines = bp.ctaText
      ? doc.splitTextToSize(sanitizePdfText(bp.ctaText), contentW - textOffset - 4)
      : [];
    const ctaH = Math.max(iconBox + 7, 11.5 + ctaLines.length * (isMobile ? 3.8 : 4.5));
    ensureSpace(ctaH + 3);

    doc.setFillColor(...darkSlate);
    doc.roundedRect(margin, y, contentW, ctaH, 2.8, 2.8, 'F');

    drawPdfIconBadge(
      doc,
      'award',
      margin + 3.6,
      y + 3.6,
      iconBox,
      [30, 41, 59],
      [250, 204, 21],
      1.8,
      [51, 65, 85]
    );

    doc.setFont(displayFont, 'bold');
    doc.setFontSize(isMobile ? 9 : 10.8);
    doc.setTextColor(255, 255, 255);
    doc.text(sanitizePdfText(bp.ctaTitle || 'Próximo Passo'), margin + textOffset, y + 7);

    if (ctaLines.length > 0) {
      doc.setFont(bodyFont, 'normal');
      doc.setFontSize(isMobile ? 7.6 : 9);
      doc.setTextColor(203, 213, 225);
      doc.text(ctaLines, margin + textOffset, y + 12);
    }
  }

  return doc;
}

export async function downloadAiStudioPdf(
  blueprint: AiPdfBlueprint,
  format: AiPdfLayoutFormat = 'a4'
): Promise<string> {
  const doc = await buildAiStudioPdfDoc(blueprint, format);
  const suffix = format === 'mobile' ? 'mobile' : 'a4';
  const filename = `${slugifyFilename(blueprint.title, 'documento-ia')}-${suffix}.pdf`;
  doc.save(filename);
  return filename;
}

/**
 * Converts a sanitized SVG string to a crisp PNG data URL locally using an offscreen Canvas.
 */
export function renderSvgToPngDataUrl(sanitizedSvg: string, size = 512): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const uri = svgToSafeDataUri(sanitizedSvg);
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Contexto Canvas indisponível no navegador.'));
          return;
        }
        ctx.clearRect(0, 0, size, size);
        ctx.drawImage(img, 0, 0, size, size);
        resolve(canvas.toDataURL('image/png'));
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => reject(new Error('Não foi possível renderizar o ícone SVG em PNG.'));
    img.src = uri;
  });
}

/**
 * Converts a free-form markdown/text answer from the AI chat into a structured
 * AiPdfBlueprint so the user can export any chat strategy directly to PDF.
 */
export function buildBlueprintFromChatText(
  title: string,
  markdownText: string,
  badge = 'CONSULTORIA IA'
): AiPdfBlueprint {
  const lines = markdownText.split(/\r?\n/).map((l) => l.trim());
  const sections: AiPdfSection[] = [];
  let current: AiPdfSection | null = null;
  const introLines: string[] = [];

  for (const line of lines) {
    if (!line) continue;
    const headingMatch = line.match(/^#{1,3}\s+(.+)$/) || line.match(/^\*\*([^*]{4,80})\*\*:?$/);
    if (headingMatch) {
      if (current) sections.push(current);
      current = {
        heading: headingMatch[1].replace(/\*\*/g, '').trim(),
        summary: '',
        bullets: [],
      };
      continue;
    }

    const bulletMatch = line.match(/^[-*•]\s+(.+)$/) || line.match(/^\d+[.)]\s+(.+)$/);
    if (bulletMatch) {
      if (!current) {
        current = { heading: 'Pontos Principais', summary: '', bullets: [] };
      }
      current.bullets.push(bulletMatch[1].replace(/\*\*/g, '').trim());
      continue;
    }

    const plain = line.replace(/\*\*/g, '').trim();
    if (!current) {
      introLines.push(plain);
    } else if (!current.summary) {
      current.summary = plain;
    } else {
      current.bullets.push(plain);
    }
  }

  if (current) sections.push(current);

  return normalizePdfBlueprint({
    title: title.trim() || 'Plano Estratégico — Caminhões à Venda',
    subtitle: 'Gerado na Central de Inteligência do Portal (Modo Gratuito)',
    badge,
    accentColor: '#1d4ed8',
    executiveSummary: introLines.join(' ').slice(0, 500),
    kpis: [],
    sections:
      sections.length > 0
        ? sections
        : [
            {
              heading: 'Resumo da Análise',
              summary: markdownText.replace(/\*\*/g, '').slice(0, 380),
              bullets: [],
            },
          ],
    footerNote: 'Caminhões à Venda · Exportado da Central IA',
  });
}
