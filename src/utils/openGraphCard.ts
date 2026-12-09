import type { TruckItem } from '../types';
import { formatBRL } from './massBroadcast';

export const OG_CARD_WIDTH = 1200;
export const OG_CARD_HEIGHT = 630;

export type OpenGraphTemplateId =
  | 'estilo-premium'
  | 'oferta-do-dia'
  | 'estilo-minimalista'
  | 'fullbleed-cinema';

export interface OpenGraphTemplateOption {
  id: OpenGraphTemplateId;
  label: string;
  description: string;
  swatchBg: string;
  swatchAccent: string;
}

export const OG_CARD_TEMPLATES: OpenGraphTemplateOption[] = [
  {
    id: 'estilo-premium',
    label: 'Estilo Premium',
    description: 'Obsidiana & ouro metálico com fusão cinematográfica',
    swatchBg: '#060d1f',
    swatchAccent: '#facc15',
  },
  {
    id: 'oferta-do-dia',
    label: 'Estilo Oferta do Dia',
    description: 'Alto impacto comercial com faixa destaque e preço gigante',
    swatchBg: '#0f1d3d',
    swatchAccent: '#22c55e',
  },
  {
    id: 'estilo-minimalista',
    label: 'Estilo Minimalista',
    description: 'Claro arquitetônico com foto limpa e ficha organizada',
    swatchBg: '#f8fafc',
    swatchAccent: '#1877f2',
  },
  {
    id: 'fullbleed-cinema',
    label: 'Foto Cheia',
    description: 'Imagem ponta a ponta com gradiente calibrado',
    swatchBg: '#091124',
    swatchAccent: '#38bdf8',
  },
];

export interface OpenGraphCardRenderOptions {
  template: OpenGraphTemplateId;
  sitePhone?: string;
  siteName?: string;
  baseUrl?: string;
  includeQrCode?: boolean;
  customTagline?: string;
  photoOverrideUrl?: string;
}

export interface TruckOpenGraphMetadata {
  title: string;
  description: string;
  url: string;
  imageUrl: string;
  imageWidth: number;
  imageHeight: number;
  siteName: string;
  twitterCard: 'summary_large_image';
  jsonLd: Record<string, unknown>;
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function sanitizeBaseUrl(baseUrl?: string): string {
  const cleaned = (baseUrl || 'https://caminhoesavenda.com').trim().replace(/\/+$/, '');
  return cleaned || 'https://caminhoesavenda.com';
}

export function formatOgKm(km: number): string {
  if (!Number.isFinite(km) || km <= 0) return '0 km';
  return `${Math.round(km).toLocaleString('pt-BR')} km`;
}

export function buildOpenGraphCardFilename(
  truck: Pick<TruckItem, 'id' | 'titulo' | 'ano_modelo'>,
  template: OpenGraphTemplateId,
  ext: 'png' | 'jpg' = 'png'
): string {
  const slug = (truck.titulo || truck.id || 'caminhao')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `og-${slug || 'veiculo'}-${truck.ano_modelo || 'oferta'}-${template}.${ext}`;
}

export function buildTruckOpenGraphMeta(
  truck: TruckItem,
  options: { baseUrl?: string; siteName?: string; ogImageUrl?: string } = {}
): TruckOpenGraphMetadata {
  const root = sanitizeBaseUrl(options.baseUrl);
  const siteName = options.siteName?.trim() || 'Caminhões à Venda';
  const url = `${root}/caminhoes/${encodeURIComponent(truck.id)}`;
  const rawImg = options.ogImageUrl || truck.imagens?.[0]?.image_url || '';
  const imageUrl =
    rawImg.startsWith('http') || rawImg.startsWith('data:')
      ? rawImg
      : rawImg
        ? `${root}${rawImg.startsWith('/') ? '' : '/'}${rawImg}`
        : `${root}/og-default.png`;

  const priceStr = formatBRL(truck.preco);
  const yearStr = `${truck.ano_fabricacao}/${truck.ano_modelo}`;
  const kmStr = formatOgKm(truck.quilometragem);
  const title = `${truck.titulo} ${yearStr} por ${priceStr} | ${siteName}`;
  const flags = [
    truck.verificado ? 'Cadastro conferido' : null,
    truck.abaixo_fipe ? 'Abaixo da tabela FIPE' : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const description = [
    `${truck.titulo} (${yearStr}) com ${kmStr} em ${truck.cidade}/${truck.estado} por ${priceStr}.`,
    flags || 'Anúncio publicado por terceiro. Consulte disponibilidade e negocie diretamente com o anunciante.',
  ]
    .join(' ')
    .slice(0, 160);

  const jsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Vehicle',
    name: `${truck.titulo} ${yearStr}`,
    brand: { '@type': 'Brand', name: truck.marca },
    model: truck.modelo,
    vehicleModelDate: String(truck.ano_modelo),
    mileageFromOdometer: {
      '@type': 'QuantitativeValue',
      value: truck.quilometragem,
      unitCode: 'KMT',
    },
    image: imageUrl,
    url,
    description,
    offers: {
      '@type': 'Offer',
      price: truck.preco,
      priceCurrency: 'BRL',
      availability: truck.vendido
        ? 'https://schema.org/SoldOut'
        : 'https://schema.org/InStock',
      url,
    },
  };

  return {
    title,
    description,
    url,
    imageUrl,
    imageWidth: OG_CARD_WIDTH,
    imageHeight: OG_CARD_HEIGHT,
    siteName,
    twitterCard: 'summary_large_image',
    jsonLd,
  };
}

export function formatOpenGraphMetaHtml(meta: TruckOpenGraphMetadata): string {
  const jsonLdStr = JSON.stringify(meta.jsonLd, null, 2);
  return [
    `<title>${escapeHtmlAttr(meta.title)}</title>`,
    `<meta name="description" content="${escapeHtmlAttr(meta.description)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${escapeHtmlAttr(meta.siteName)}" />`,
    `<meta property="og:title" content="${escapeHtmlAttr(meta.title)}" />`,
    `<meta property="og:description" content="${escapeHtmlAttr(meta.description)}" />`,
    `<meta property="og:url" content="${escapeHtmlAttr(meta.url)}" />`,
    `<meta property="og:image" content="${escapeHtmlAttr(meta.imageUrl)}" />`,
    `<meta property="og:image:width" content="${meta.imageWidth}" />`,
    `<meta property="og:image:height" content="${meta.imageHeight}" />`,
    `<meta name="twitter:card" content="${meta.twitterCard}" />`,
    `<meta name="twitter:title" content="${escapeHtmlAttr(meta.title)}" />`,
    `<meta name="twitter:description" content="${escapeHtmlAttr(meta.description)}" />`,
    `<meta name="twitter:image" content="${escapeHtmlAttr(meta.imageUrl)}" />`,
    `<script type="application/ld+json">\n${jsonLdStr}\n</script>`,
  ].join('\n');
}

export function syncDocumentOpenGraphMeta(meta: TruckOpenGraphMetadata): void {
  if (typeof document === 'undefined') return;

  document.title = meta.title;

  const upsertMeta = (attr: 'name' | 'property', key: string, content: string) => {
    let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
    if (!el) {
      el = document.createElement('meta');
      el.setAttribute(attr, key);
      document.head.appendChild(el);
    }
    el.setAttribute('content', content);
  };

  upsertMeta('name', 'description', meta.description);
  upsertMeta('name', 'robots', 'index, follow');
  upsertMeta('property', 'og:type', 'product');
  upsertMeta('property', 'og:locale', 'pt_BR');
  upsertMeta('property', 'og:site_name', meta.siteName);
  upsertMeta('property', 'og:title', meta.title);
  upsertMeta('property', 'og:description', meta.description);
  upsertMeta('property', 'og:url', meta.url);
  upsertMeta('property', 'og:image', meta.imageUrl);
  upsertMeta('property', 'og:image:width', String(meta.imageWidth));
  upsertMeta('property', 'og:image:height', String(meta.imageHeight));
  upsertMeta('name', 'twitter:card', meta.twitterCard);
  upsertMeta('name', 'twitter:title', meta.title);
  upsertMeta('name', 'twitter:description', meta.description);
  upsertMeta('name', 'twitter:image', meta.imageUrl);

  let canonicalEl = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!canonicalEl) {
    canonicalEl = document.createElement('link');
    canonicalEl.setAttribute('rel', 'canonical');
    document.head.appendChild(canonicalEl);
  }
  canonicalEl.setAttribute('href', meta.url);

  const legacyScript = document.getElementById('truck-og-jsonld');
  if (legacyScript && legacyScript.parentNode) {
    legacyScript.parentNode.removeChild(legacyScript);
  }

  const scriptId = 'dynamic-seo-jsonld';
  let script = document.getElementById(scriptId) as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement('script');
    script.id = scriptId;
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(meta.jsonLd);
}

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  alignX = 0.5,
  alignY = 0.52
) {
  const iw = img.naturalWidth || img.width || dw;
  const ih = img.naturalHeight || img.height || dh;
  const scale = Math.max(dw / iw, dh / ih);
  const sw = dw / scale;
  const sh = dh / scale;
  const sx = Math.max(0, (iw - sw) * alignX);
  const sy = Math.max(0, (ih - sh) * alignY);
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

function wrapCanvasLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        const remaining = [current, ...words.slice(i + 1)].join(' ');
        let trimmed = remaining;
        while (trimmed.length > 3 && ctx.measureText(`${trimmed}...`).width > maxWidth) {
          trimmed = trimmed.slice(0, -1).trimEnd();
        }
        lines.push(trimmed === remaining ? trimmed : `${trimmed}...`);
        return lines;
      }
    }
  }
  lines.push(current);
  return lines.slice(0, maxLines);
}

async function generateQrImage(url: string): Promise<HTMLImageElement | null> {
  try {
    const { default: QRCode } = await import('qrcode');
    const dataUrl = await QRCode.toDataURL(url, {
      margin: 1,
      width: 180,
      color: { dark: '#060d1f', light: '#ffffff' },
    });
    return await loadImageSafe(dataUrl);
  } catch {
    return null;
  }
}

function drawQrBlock(
  ctx: CanvasRenderingContext2D,
  qrImg: HTMLImageElement,
  x: number,
  y: number,
  size: number,
  borderColor?: string
) {
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(x, y, size, size, 10);
  ctx.fill();
  if (borderColor) {
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  const pad = 7;
  ctx.drawImage(qrImg, x + pad, y + pad, size - pad * 2, size - pad * 2);
  ctx.restore();
}

/**
 * Renders a crisp 1200x630 Open Graph promotional card with 4 selectable visual styles:
 * - estilo-premium: Luxury dark obsidian + metallic gold accents + seamless photo blend
 * - oferta-do-dia: High-conversion bold commercial strip, oversized price hero & urgency banner
 * - estilo-minimalista: Crisp architectural light gallery layout with uncropped split photo
 * - fullbleed-cinema: Full-bleed edge-to-edge truck photograph with calibrated dark scrims
 */
export async function renderTruckOpenGraphCard(
  truck: TruckItem,
  options: OpenGraphCardRenderOptions
): Promise<{ dataUrl: string; blob: Blob; width: number; height: number }> {
  const canvas = document.createElement('canvas');
  canvas.width = OG_CARD_WIDTH;
  canvas.height = OG_CARD_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Contexto Canvas 2D indisponível para gerar o cartão Open Graph.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const W = OG_CARD_WIDTH;
  const H = OG_CARD_HEIGHT;
  const root = sanitizeBaseUrl(options.baseUrl);
  const listingUrl = `${root}/caminhoes/${encodeURIComponent(truck.id)}`;
  const siteName = (options.siteName || 'CAMINHÕES À VENDA').toUpperCase();
  const phone = truck.telefone || truck.whatsapp || options.sitePhone || '(11) 4002-8922';
  const photoUrl =
    options.photoOverrideUrl ||
    truck.imagens?.[0]?.image_url ||
    '/src/assets/images/truck_actros_white_1794670547112.jpg';

  const [photoImg, qrImg] = await Promise.all([
    loadImageSafe(photoUrl),
    options.includeQrCode !== false ? generateQrImage(listingUrl) : Promise.resolve(null),
  ]);

  const priceStr = formatBRL(truck.preco);
  const yearStr = `${truck.ano_fabricacao}/${truck.ano_modelo}`;
  const kmStr = formatOgKm(truck.quilometragem);
  const locationStr = `${truck.cidade}/${truck.estado}`;
  const specsLine = [yearStr, kmStr, truck.tracao, truck.cambio, locationStr]
    .filter(Boolean)
    .join('  ·  ');
  const statusTag =
    options.customTagline?.trim() ||
    (truck.abaixo_fipe
      ? 'OPORTUNIDADE ABAIXO DA FIPE'
      : truck.verificado
        ? 'ANÚNCIO NO PORTAL'
        : 'NEGOCIAÇÃO DIRETA');

  if (options.template === 'estilo-minimalista') {
    // ESTILO MINIMALISTA: Architectural gallery-white split card
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, W, H);

    const splitX = Math.round(W * 0.56);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, splitX, H);
    ctx.clip();
    if (photoImg) {
      drawCoverImage(ctx, photoImg, 0, 0, splitX, H, 0.5, 0.52);
    } else {
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(0, 0, splitX, H);
    }
    ctx.restore();

    const panelX = splitX;
    const pad = 44;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(panelX, 0, W - panelX, H);

    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(panelX, 0, 1.5, H);

    // Subtle brand header
    ctx.fillStyle = '#0f172a';
    ctx.font = '800 16px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(siteName, panelX + pad, 54);
    ctx.fillStyle = '#1877f2';
    ctx.fillRect(panelX + pad, 65, 44, 3);

    // Kicker
    ctx.fillStyle = '#1877f2';
    ctx.font = '700 13px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(statusTag.toUpperCase(), panelX + pad, 110, W - panelX - pad * 2);

    // Clean dark ink title
    ctx.fillStyle = '#0f172a';
    ctx.font = '800 36px "Plus Jakarta Sans", system-ui, sans-serif';
    const titleLines = wrapCanvasLines(ctx, truck.titulo, W - panelX - pad * 2, 2);
    titleLines.forEach((line, idx) => {
      ctx.fillText(line, panelX + pad, 158 + idx * 44);
    });

    // Structured minimal spec grid
    const specTop = 158 + titleLines.length * 44 + 26;
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(panelX + pad, specTop - 16, W - panelX - pad * 2, 1);

    const specPairs = [
      { label: 'ANO', value: yearStr },
      { label: 'QUILOMETRAGEM', value: kmStr },
      { label: 'LOCALIZAÇÃO', value: locationStr },
      {
        label: 'CONFIGURAÇÃO',
        value: [truck.tracao, truck.cambio].filter(Boolean).join(' · ') || truck.marca,
      },
    ];
    const colW = (W - panelX - pad * 2) / 2;
    specPairs.forEach((item, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const sx = panelX + pad + col * colW;
      const sy = specTop + 12 + row * 64;
      ctx.fillStyle = '#64748b';
      ctx.font = '700 11.5px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(item.label, sx, sy);
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 18px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(item.value, sx, sy + 24, colW - 12);
    });

    // Price & contact footer
    const priceY = H - 134;
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(panelX + pad, priceY - 46, W - panelX - pad * 2, 1);

    ctx.fillStyle = '#64748b';
    ctx.font = '700 12px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('VALOR DO ANÚNCIO', panelX + pad, priceY - 18);

    ctx.fillStyle = '#15803d';
    ctx.font = '900 46px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(priceStr, panelX + pad, priceY + 32, W - panelX - pad * 2 - (qrImg ? 112 : 0));

    ctx.fillStyle = '#334155';
    ctx.font = '700 17px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(`WhatsApp ${phone}`, panelX + pad, H - 44, W - panelX - pad * 2 - (qrImg ? 112 : 0));

    if (qrImg) {
      drawQrBlock(ctx, qrImg, W - pad - 96, H - 40 - 96, 96, '#cbd5e1');
    }

    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, W - 2, H - 2);
  } else if (options.template === 'oferta-do-dia') {
    // ESTILO OFERTA DO DIA: High-conversion Brazilian commercial dealership promo
    ctx.fillStyle = '#08132b';
    ctx.fillRect(0, 0, W, H);

    // Top high-impact gold commercial ribbon
    const ribbonH = 62;
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 0, W, ribbonH);

    ctx.fillStyle = '#08132b';
    ctx.font = '900 22px "Plus Jakarta Sans", system-ui, sans-serif';
    const bannerLabel = options.customTagline?.trim()
      ? `OFERTA DO DIA  ·  ${options.customTagline.trim().toUpperCase()}`
      : truck.abaixo_fipe
        ? 'OFERTA DO DIA  ·  ABAIXO DA TABELA FIPE'
        : 'OFERTA DO DIA  ·  CONDIÇÃO ESPECIAL DE FEIRÃO';
    ctx.fillText(bannerLabel, 48, 39, W - 340);

    ctx.textAlign = 'right';
    ctx.font = '800 18px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(siteName, W - 48, 38);
    ctx.textAlign = 'left';

    // Right 56% crisp vehicle photo below top ribbon
    const photoX = Math.round(W * 0.44);
    const bodyY = ribbonH;
    const bodyH = H - ribbonH;

    ctx.save();
    ctx.beginPath();
    ctx.rect(photoX, bodyY, W - photoX, bodyH);
    ctx.clip();
    if (photoImg) {
      drawCoverImage(ctx, photoImg, photoX, bodyY, W - photoX, bodyH, 0.52, 0.52);
    }
    ctx.restore();

    // Diagonal clean commercial edge separating left deal panel from photo
    ctx.save();
    ctx.fillStyle = '#0a1836';
    ctx.beginPath();
    ctx.moveTo(0, bodyY);
    ctx.lineTo(photoX + 48, bodyY);
    ctx.lineTo(photoX - 18, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();

    // Crisp electric-blue & emerald accent stripe along diagonal
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(photoX + 48, bodyY);
    ctx.lineTo(photoX - 18, H);
    ctx.stroke();
    ctx.restore();

    const padX = 48;
    const leftW = photoX - 66;

    // Truck title
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 42px "Plus Jakarta Sans", system-ui, sans-serif';
    const titleLines = wrapCanvasLines(ctx, truck.titulo, leftW, 2);
    titleLines.forEach((line, idx) => {
      ctx.fillText(line, padX, bodyY + 74 + idx * 48);
    });

    // Specs
    const specsY = bodyY + 74 + titleLines.length * 48 + 18;
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '700 19px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(`${yearStr}  ·  ${kmStr}`, padX, specsY, leftW);
    ctx.fillStyle = '#93c5fd';
    ctx.font = '700 17px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(
      [locationStr, truck.tracao, truck.cambio].filter(Boolean).join('  ·  '),
      padX,
      specsY + 30,
      leftW
    );

    // High-contrast emerald price block (architectural, no rounded pill spam)
    const priceBoxY = H - 224;
    ctx.fillStyle = '#15803d';
    ctx.fillRect(padX, priceBoxY, leftW, 108);
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(padX, priceBoxY, leftW, 4);

    ctx.fillStyle = '#dcfce7';
    ctx.font = '800 13px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('PREÇO PROMOCIONAL', padX + 20, priceBoxY + 30);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 50px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(priceStr, padX + 20, priceBoxY + 86, leftW - 36);

    // Bottom WhatsApp CTA
    ctx.fillStyle = '#facc15';
    ctx.font = '800 20px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(`Chame no WhatsApp: ${phone}`, padX, H - 56, leftW);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 14px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('Negociação direta com o anunciante · Consulte condições', padX, H - 30, leftW);

    if (qrImg) {
      drawQrBlock(ctx, qrImg, W - 40 - 104, H - 36 - 104, 104);
    }
  } else if (options.template === 'fullbleed-cinema') {
    // FOTO CHEIA: Full-bleed edge-to-edge truck photograph with calibrated cinema scrims
    ctx.fillStyle = '#060d1f';
    ctx.fillRect(0, 0, W, H);
    if (photoImg) {
      drawCoverImage(ctx, photoImg, 0, 0, W, H, 0.52, 0.48);
    }

    const topScrim = ctx.createLinearGradient(0, 0, 0, 150);
    topScrim.addColorStop(0, 'rgba(4, 9, 22, 0.78)');
    topScrim.addColorStop(1, 'rgba(4, 9, 22, 0)');
    ctx.fillStyle = topScrim;
    ctx.fillRect(0, 0, W, 150);

    const bottomScrim = ctx.createLinearGradient(0, H * 0.42, 0, H);
    bottomScrim.addColorStop(0, 'rgba(4, 9, 22, 0)');
    bottomScrim.addColorStop(0.55, 'rgba(4, 9, 22, 0.78)');
    bottomScrim.addColorStop(1, 'rgba(4, 9, 22, 0.96)');
    ctx.fillStyle = bottomScrim;
    ctx.fillRect(0, H * 0.42, W, H * 0.58);

    const padX = 56;
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 20px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(siteName, padX, 56);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(padX, 68, 60, 3);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#4ade80';
    ctx.font = '800 16px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(statusTag.toUpperCase(), W - padX, 56);
    ctx.textAlign = 'left';

    const maxTitleW = W - padX * 2 - (qrImg ? 130 : 0);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 48px "Plus Jakarta Sans", system-ui, sans-serif';
    const titleLines = wrapCanvasLines(ctx, truck.titulo, maxTitleW, 2);
    const titleStartY = titleLines.length > 1 ? H - 196 : H - 156;
    titleLines.forEach((line, idx) => {
      ctx.fillText(line, padX, titleStartY + idx * 54);
    });

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 20px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(specsLine, padX, H - 102, maxTitleW);

    ctx.fillStyle = '#4ade80';
    ctx.font = '900 46px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(priceStr, padX, H - 42);

    const priceWidth = ctx.measureText(priceStr).width;
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(padX + priceWidth + 24, H - 74, 2, 34);

    ctx.fillStyle = '#facc15';
    ctx.font = '800 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(`WhatsApp ${phone}`, padX + priceWidth + 44, H - 50, maxTitleW - priceWidth - 50);

    if (qrImg) {
      drawQrBlock(ctx, qrImg, W - padX - 104, H - 42 - 104, 104);
    }

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, W - 2, H - 2);
  } else {
    // DEFAULT: 'estilo-premium' — Executive Obsidian & Metallic Gold luxury blend
    ctx.fillStyle = '#050b18';
    ctx.fillRect(0, 0, W, H);

    const photoX = Math.round(W * 0.34);
    if (photoImg) {
      drawCoverImage(ctx, photoImg, photoX, 0, W - photoX, H, 0.56, 0.5);
    }

    const blend = ctx.createLinearGradient(photoX - 10, 0, W * 0.72, 0);
    blend.addColorStop(0, 'rgba(5, 11, 24, 1)');
    blend.addColorStop(0.42, 'rgba(5, 11, 24, 0.89)');
    blend.addColorStop(0.76, 'rgba(5, 11, 24, 0.24)');
    blend.addColorStop(1, 'rgba(5, 11, 24, 0.05)');
    ctx.fillStyle = blend;
    ctx.fillRect(0, 0, W, H);

    const bottomFade = ctx.createLinearGradient(0, H - 150, 0, H);
    bottomFade.addColorStop(0, 'rgba(5, 11, 24, 0)');
    bottomFade.addColorStop(1, 'rgba(5, 11, 24, 0.88)');
    ctx.fillStyle = bottomFade;
    ctx.fillRect(0, H - 150, W, 150);

    // Subtle metallic gold inner perimeter frame
    ctx.strokeStyle = 'rgba(234, 179, 8, 0.42)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(18, 18, W - 36, H - 36);

    const padX = 56;
    const textColW = 540;

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 20px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(siteName, padX, 64);

    const goldGrad = ctx.createLinearGradient(padX, 0, padX + 90, 0);
    goldGrad.addColorStop(0, '#fde047');
    goldGrad.addColorStop(1, '#ca8a04');
    ctx.fillStyle = goldGrad;
    ctx.fillRect(padX, 76, 76, 3);

    ctx.fillStyle = '#fde047';
    ctx.font = '800 14.5px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(statusTag.toUpperCase(), padX, 130, textColW);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 48px "Plus Jakarta Sans", system-ui, sans-serif';
    const titleLines = wrapCanvasLines(ctx, truck.titulo, textColW, 2);
    titleLines.forEach((line, idx) => {
      ctx.fillText(line, padX, 188 + idx * 56);
    });

    const afterTitleY = 188 + titleLines.length * 56 + 18;
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 21px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(`${yearStr}  ·  ${kmStr}  ·  ${locationStr}`, padX, afterTitleY, textColW);

    const subSpecs = [truck.tracao, truck.cambio, truck.carroceria].filter(Boolean).join('  ·  ');
    if (subSpecs) {
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 17px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(subSpecs, padX, afterTitleY + 32, textColW);
    }

    ctx.fillStyle = 'rgba(234, 179, 8, 0.35)';
    ctx.fillRect(padX, H - 206, 360, 1.5);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 13.5px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('SELEÇÃO PREMIUM · VALOR DO VEÍCULO', padX, H - 174);

    ctx.fillStyle = '#4ade80';
    ctx.font = '900 58px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(priceStr, padX, H - 112, textColW);

    ctx.fillStyle = '#fde047';
    ctx.font = '800 21px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(`WhatsApp ${phone}`, padX, H - 54);

    if (qrImg) {
      drawQrBlock(ctx, qrImg, W - padX - 108, H - 46 - 108, 108);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 13px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText('APONTE A CÂMERA', W - padX - 122, H - 64);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 12px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText('Ver fotos e ficha completa', W - padX - 122, H - 46);
      ctx.textAlign = 'left';
    }
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('Falha ao exportar imagem PNG do cartão Open Graph.'));
      },
      'image/png',
      0.95
    );
  });

  const dataUrl = canvas.toDataURL('image/png', 0.95);
  canvas.width = 0;
  canvas.height = 0;

  return { dataUrl, blob, width: W, height: H };
}
