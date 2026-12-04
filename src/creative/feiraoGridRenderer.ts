import QRCode from 'qrcode';
import type { TruckItem } from '../types';
import { formatBRL } from '../utils/massBroadcast';
import { drawSmartCenteredPhoto } from '../utils/smartPhotoFraming';
import {
  classifyImplementIcon,
  inferImplementFromTruckText,
  type TruckSpecIconKind,
} from '../utils/truckSpecIcons';
import {
  computeTruckPhotoFilterCss,
  sanitizePhotoAdjustment,
  type PhotoEnhancementPreset,
  type PhotoFrameAdjustment,
} from './truckVisibilityEnhance';
import {
  DEFAULT_BRAND_STICKER_LOGO_URL,
  formatPhoneDisplay,
  loadCreativeImage,
  type CreativeThemeId,
} from '../utils/socialCreativeStudio';
import {
  buildFeiraoGridCacheKey,
  createOffscreenRenderSurface,
  feiraoGridBlobCache,
  surfaceToPngBlob,
} from '../utils/creativeRenderCache';

export type FeiraoFormatId = 'status-9-16' | 'feed-4-5' | 'grupo-1-1';

export interface FeiraoFormatSpec {
  id: FeiraoFormatId;
  label: string;
  shortLabel: string;
  ratioLabel: string;
  width: number;
  height: number;
}

export const FEIRAO_FORMATS: readonly FeiraoFormatSpec[] = [
  {
    id: 'status-9-16',
    label: 'Status / Stories 9:16',
    shortLabel: 'Status 9:16',
    ratioLabel: '9:16',
    width: 1080,
    height: 1920,
  },
  {
    id: 'feed-4-5',
    label: 'Feed Instagram 4:5',
    shortLabel: 'Feed 4:5',
    ratioLabel: '4:5',
    width: 1080,
    height: 1350,
  },
  {
    id: 'grupo-1-1',
    label: 'Grupos WhatsApp 1:1',
    shortLabel: 'Grupos 1:1',
    ratioLabel: '1:1',
    width: 1080,
    height: 1080,
  },
] as const;

export const FEIRAO_TITLE_PRESETS: readonly string[] = [
  'FEIRÃO DO DIA',
  'OFERTAS DA SEMANA',
  'ESTOCÃO DE PESADOS',
  'OPORTUNIDADES DE HOJE',
] as const;

export interface FeiraoGridConfig {
  format: FeiraoFormatId;
  theme?: CreativeThemeId;
  campaignTitle: string;
  campaignSubtitle: string;
  brandName: string;
  whatsapp: string;
  catalogUrl: string;
  accentColor: string;
  photoEnhancement: PhotoEnhancementPreset;
  showPrice: boolean;
  showQrCode: boolean;
  brandLogoDataUrl?: string;
  adjustmentsByTruckId?: Record<string, PhotoFrameAdjustment>;
}

export interface FeiraoCardDisplayData {
  id: string;
  indexLabel: string;
  title: string;
  yearLabel: string;
  tractionLabel: string;
  implementLabel: string;
  implementIcon: TruckSpecIconKind;
  cityState: string;
  priceText: string;
  isBelowFipe: boolean;
  photoUrl: string;
}

export interface FeiraoGridRenderAssets {
  photosByTruckId: Record<string, HTMLImageElement | null>;
  brandLogoImg: HTMLImageElement | null;
  customLogoImg: HTMLImageElement | null;
  qrImage: HTMLImageElement | null;
}

const FONT_DISPLAY = '"Outfit", "Plus Jakarta Sans", "Manrope", system-ui, -apple-system, sans-serif';

export function getFeiraoFormatSpec(id: FeiraoFormatId): FeiraoFormatSpec {
  return FEIRAO_FORMATS.find((f) => f.id === id) || FEIRAO_FORMATS[0];
}

export function extractFeiraoCardData(truck: TruckItem, idx: number): FeiraoCardDisplayData {
  const yearVal = truck.ano_modelo || truck.ano_fabricacao;
  const yearLabel = yearVal ? `Ano ${yearVal}` : '';
  const tractionLabel = (truck.tracao || '').trim().toUpperCase();
  const inferredLabel = inferImplementFromTruckText(
    `${truck.carroceria || ''} ${truck.titulo || ''} ${truck.modelo || ''}`
  );
  const implementLabel = (truck.carroceria || '').trim() || inferredLabel || 'Diesel';
  const implementIcon: TruckSpecIconKind = classifyImplementIcon(implementLabel) || 'fuel';
  const city = (truck.cidade || '').trim();
  const state = (truck.estado || '').trim().toUpperCase();
  const cityState = city && state ? `${city}/${state}` : city || state || 'Brasil';
  const priceText = truck.preco > 0 ? formatBRL(truck.preco) : 'Sob consulta';
  const mainPhoto =
    truck.imagens?.find((i) => i.principal)?.image_url ||
    truck.imagens?.[0]?.image_url ||
    '';

  const rawTitle = (truck.titulo || `${truck.marca || ''} ${truck.modelo || ''}`).trim();
  // Keep title punchy by removing trailing repeated year if already shown in subtitle
  const cleanTitle = rawTitle.replace(/\s*[–—-]?\s*ano\s*\d{4}(\/\d{4})?\s*$/i, '').trim() || rawTitle;

  return {
    id: truck.id,
    indexLabel: String(idx + 1).padStart(2, '0'),
    title: cleanTitle,
    yearLabel,
    tractionLabel,
    implementLabel,
    implementIcon,
    cityState,
    priceText,
    isBelowFipe: Boolean(truck.abaixo_fipe),
    photoUrl: mainPhoto,
  };
}

export function buildFeiraoFilename(formatId: FeiraoFormatId, truckCount: number): string {
  const count = Math.max(1, Math.min(4, truckCount));
  return `feirao-${count}-ofertas-${formatId}.png`;
}

export function buildFeiraoCatalogCaption(
  trucks: readonly TruckItem[],
  config: Pick<FeiraoGridConfig, 'campaignTitle' | 'brandName' | 'whatsapp' | 'catalogUrl'>
): string {
  const title = (config.campaignTitle || 'FEIRÃO DO DIA').trim().toUpperCase();
  const brand = (config.brandName || 'Caminhões à Venda').trim();
  const phone = formatPhoneDisplay(config.whatsapp || '');
  const list = trucks.slice(0, 12);

  const lines: string[] = [
    `🚛 *${title} — ${brand}*`,
    `Seleção com ${list.length} veículo${list.length === 1 ? '' : 's'} anunciado${list.length === 1 ? '' : 's'} na plataforma:`,
    '',
  ];

  list.forEach((truck, idx) => {
    const card = extractFeiraoCardData(truck, idx);
    const meta = [card.yearLabel, card.tractionLabel, card.implementLabel, card.cityState]
      .filter(Boolean)
      .join(' · ');
    const fipeTag = card.isBelowFipe ? ' (Abaixo da FIPE!)' : '';
    lines.push(`*${card.indexLabel}. ${card.title}*`);
    lines.push(`   ${meta}`);
    lines.push(`   💰 *${card.priceText}*${fipeTag}`);
    lines.push('');
  });

  if (phone) {
    lines.push(`📲 *Chame no WhatsApp:* ${phone}`);
  }
  if (config.catalogUrl) {
    lines.push(`🌐 Veja os anúncios: ${config.catalogUrl}`);
  }
  lines.push('ℹ️ Informações e disponibilidade sujeitas à confirmação diretamente com o anunciante.');
  lines.push('');
  lines.push('#caminhoesavenda #feirao #caminhoes #transportes #diesel #seminovos');

  return lines.join('\n').trim();
}

export async function preloadFeiraoGridAssets(
  trucks: readonly TruckItem[],
  config: Pick<FeiraoGridConfig, 'catalogUrl' | 'showQrCode' | 'brandLogoDataUrl'>
): Promise<FeiraoGridRenderAssets> {
  const targetTrucks = trucks.slice(0, 12);
  const photoEntries = await Promise.all(
    targetTrucks.map(async (truck) => {
      const url =
        truck.imagens?.find((i) => i.principal)?.image_url ||
        truck.imagens?.[0]?.image_url ||
        '';
      const img = url ? await loadCreativeImage(url) : null;
      return [truck.id, img] as const;
    })
  );

  const photosByTruckId: Record<string, HTMLImageElement | null> = {};
  photoEntries.forEach(([id, img]) => {
    photosByTruckId[id] = img;
  });

  const [brandLogoImg, customLogoImg] = await Promise.all([
    loadCreativeImage(DEFAULT_BRAND_STICKER_LOGO_URL),
    config.brandLogoDataUrl ? loadCreativeImage(config.brandLogoDataUrl) : Promise.resolve(null),
  ]);

  let qrImage: HTMLImageElement | null = null;
  if (config.showQrCode && config.catalogUrl) {
    try {
      const dataUrl = await QRCode.toDataURL(config.catalogUrl, {
        width: 240,
        margin: 1,
        color: { dark: '#04122d', light: '#ffffff' },
      });
      qrImage = await loadCreativeImage(dataUrl);
    } catch {
      qrImage = null;
    }
  }

  return {
    photosByTruckId,
    brandLogoImg,
    customLogoImg,
    qrImage,
  };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawWhatsappIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(2.5, r * 0.14);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.82, -Math.PI * 0.72, Math.PI * 0.65, false);
  ctx.lineTo(-r * 0.84, r * 0.84);
  ctx.closePath();
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(-r * 0.34, -r * 0.36);
  ctx.quadraticCurveTo(-r * 0.16, -r * 0.42, -r * 0.08, -r * 0.18);
  ctx.lineTo(-r * 0.18, -r * 0.06);
  ctx.quadraticCurveTo(-r * 0.06, r * 0.16, r * 0.14, r * 0.22);
  ctx.lineTo(r * 0.24, r * 0.1);
  ctx.quadraticCurveTo(r * 0.44, r * 0.18, r * 0.4, r * 0.36);
  ctx.quadraticCurveTo(r * 0.26, r * 0.5, -r * 0.04, r * 0.36);
  ctx.quadraticCurveTo(-r * 0.42, r * 0.14, -r * 0.44, -r * 0.2);
  ctx.quadraticCurveTo(-r * 0.44, -r * 0.32, -r * 0.34, -r * 0.36);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Renders the multi-truck "Feirão do Dia" (up to 4 trucks in 2x2 golden-bordered grid)
 * with a sleek architectural header, 100% unobstructed truck photos, and crisp Outfit typography.
 */
export function drawFeiraoGridPoster(
  ctx: CanvasRenderingContext2D,
  config: FeiraoGridConfig,
  trucks: readonly TruckItem[],
  assets: FeiraoGridRenderAssets,
  renderScale = 1
): void {
  const spec = getFeiraoFormatSpec(config.format);
  const width = spec.width;
  const height = spec.height;
  const isVertical = height >= width * 1.45; // 9:16
  const isPortrait = height >= width * 1.12 && !isVertical; // 4:5
  const scale = width / 1080;
  const s = (n: number) => Math.round(n * scale);

  const activeTheme = config.theme || 'showroom-obsidian';
  const isLightTheme = activeTheme === 'galeria-branca';
  const accent =
    !config.accentColor || config.accentColor.toLowerCase() === '#eab308'
      ? isLightTheme
        ? '#0f172a'
        : '#d4af37'
      : config.accentColor;

  const photoFilterCss = computeTruckPhotoFilterCss(config.photoEnhancement);
  const pad = isVertical ? s(40) : s(32);
  const contentW = width - pad * 2;
  const cards = trucks.slice(0, 4).map((t, idx) => extractFeiraoCardData(t, idx));

  const headerH = isVertical ? s(142) : isPortrait ? s(112) : s(94);
  const ctaH = isVertical ? s(118) : isPortrait ? s(94) : s(82);
  const gapHeader = isVertical ? s(24) : s(16);
  const gapCta = isVertical ? s(24) : s(16);
  const bottomPad = isVertical ? s(48) : s(28);

  const ctaY = height - bottomPad - ctaH;
  const gridTopY = headerH + gapHeader;
  const gridBottomY = ctaY - gapCta;
  const gridH = Math.max(s(320), gridBottomY - gridTopY);

  const bgMain = isLightTheme
    ? '#F7F7F5'
    : activeTheme === 'assinatura-grafite'
      ? '#0B0E14'
      : '#06080C';
  const cardSurface = isLightTheme ? '#FFFFFF' : '#10141D';
  const cardBorder = isLightTheme ? 'rgba(11, 15, 23, 0.10)' : 'rgba(255, 255, 255, 0.10)';
  const inkPrimary = isLightTheme ? '#0B0F17' : '#FFFFFF';
  const inkSecondary = isLightTheme ? '#525B6B' : '#94A3B8';
  const hairline = isLightTheme ? 'rgba(11, 15, 23, 0.12)' : 'rgba(255, 255, 255, 0.12)';

  ctx.save();
  if (renderScale !== 1) {
    ctx.scale(renderScale, renderScale);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // 1. Clean Matte Canvas Background
  ctx.fillStyle = bgMain;
  ctx.fillRect(0, 0, width, height);

  // 2. Minimalist Architectural Header (Store left, Campaign right, 1px hairline bottom)
  const headerTop = isVertical ? s(34) : s(18);
  const headerMidY = headerTop + (headerH - headerTop) * 0.5;
  const logoImg = assets.customLogoImg || null; // Keep header crisp; only draw uploaded store logo
  const storeLabel = (config.brandName || 'Caminhões à Venda').trim().toUpperCase();

  ctx.save();
  if (logoImg) {
    const lh = isVertical ? s(52) : s(40);
    const lw = Math.min(
      s(220),
      Math.round((logoImg.naturalWidth / Math.max(1, logoImg.naturalHeight)) * lh)
    );
    ctx.drawImage(logoImg, pad, headerMidY - lh / 2, lw, lh);
  } else {
    ctx.fillStyle = inkPrimary;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    let sf = isVertical ? s(32) : isPortrait ? s(26) : s(22);
    ctx.font = `800 ${sf}px ${FONT_DISPLAY}`;
    while (sf > s(16) && ctx.measureText(storeLabel).width > contentW * 0.48) {
      sf -= 1;
      ctx.font = `800 ${sf}px ${FONT_DISPLAY}`;
    }
    ctx.fillText(storeLabel, pad, headerMidY);
  }

  // Right Campaign Title + Count
  const campaignLabel = (config.campaignTitle || 'FEIRÃO DO DIA').trim().toUpperCase();
  const subLabel = (
    config.campaignSubtitle || `${cards.length} OFERTA${cards.length === 1 ? '' : 'S'}`
  )
    .trim()
    .toUpperCase();
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  let cf = isVertical ? s(30) : isPortrait ? s(24) : s(20);
  ctx.font = `800 ${cf}px ${FONT_DISPLAY}`;
  while (cf > s(14) && ctx.measureText(campaignLabel).width > contentW * 0.44) {
    cf -= 1;
    ctx.font = `800 ${cf}px ${FONT_DISPLAY}`;
  }
  ctx.fillStyle = isLightTheme ? inkPrimary : accent;
  ctx.fillText(campaignLabel, width - pad, headerMidY - s(11));

  ctx.fillStyle = inkSecondary;
  ctx.font = `700 ${isVertical ? s(17) : s(14)}px ${FONT_DISPLAY}`;
  ctx.fillText(subLabel, width - pad, headerMidY + s(16));
  ctx.restore();

  // Subtle 1px divider under header
  ctx.fillStyle = hairline;
  ctx.fillRect(pad, headerH, contentW, 1.5);

  // 3. Clean Editorial Offers Grid (2x2 for 3-4 trucks, 1x2 for 2 vertical, 1x1 for 1)
  const count = cards.length;
  const cols = count === 1 ? 1 : count === 2 && isVertical ? 1 : 2;
  const rows = Math.max(1, Math.ceil(count / cols));
  const cellGap = isVertical ? s(22) : s(16);
  const cellW = Math.floor((contentW - cellGap * (cols - 1)) / cols);
  const cellH = Math.floor((gridH - cellGap * (rows - 1)) / rows);
  const cardRadius = isVertical ? s(16) : s(12);

  cards.forEach((card, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const isFullWidthLast = count === 3 && idx === 2 && cols === 2;
    const cx = isFullWidthLast ? pad : pad + col * (cellW + cellGap);
    const cw = isFullWidthLast ? contentW : cellW;
    const cy = gridTopY + row * (cellH + cellGap);
    const ch = cellH;

    // Card surface
    ctx.save();
    drawRoundedRect(ctx, cx, cy, cw, ch, cardRadius);
    ctx.fillStyle = cardSurface;
    ctx.fill();
    ctx.restore();

    ctx.save();
    drawRoundedRect(ctx, cx, cy, cw, ch, cardRadius);
    ctx.clip();

    const infoRatio = config.showPrice
      ? isVertical
        ? 0.34
        : isPortrait
          ? 0.37
          : 0.40
      : 0.26;
    const infoH = Math.round(ch * infoRatio);
    const photoH = ch - infoH;
    const photoImg = assets.photosByTruckId[card.id];
    const adj = sanitizePhotoAdjustment(config.adjustmentsByTruckId?.[card.id]);

    // 100% Pure Unobstructed Truck Photo
    ctx.save();
    ctx.beginPath();
    ctx.rect(cx, cy, cw, photoH);
    ctx.clip();
    if (photoImg) {
      drawSmartCenteredPhoto(ctx, photoImg, cx, cy, cw, photoH, {
        role: isFullWidthLast ? 'hero' : 'thumbnail',
        zoom: adj.zoom,
        nudgeX: adj.offsetX,
        nudgeY: adj.offsetY,
        filterCss: photoFilterCss,
      });
    } else {
      ctx.fillStyle = isLightTheme ? '#E5E7EB' : '#161C2A';
      ctx.fillRect(cx, cy, cw, photoH);
    }
    ctx.restore();

    // Clean Info Dock below photo
    const infoY = cy + photoH;
    ctx.fillStyle = cardSurface;
    ctx.fillRect(cx, infoY, cw, infoH);
    ctx.fillStyle = hairline;
    ctx.fillRect(cx, infoY, cw, 1);

    const ix = cx + s(18);
    const iw = cw - s(36);
    let iy = infoY + (isVertical ? s(16) : s(12));

    // Row 1: Subtle Year + Optional Abaixo FIPE tag (clean text, zero neon pills)
    const eyebrowParts = [
      card.yearLabel ? card.yearLabel.replace(/^ano\s+/i, '') : '',
      card.isBelowFipe ? 'ABAIXO FIPE' : '',
    ].filter(Boolean);
    if (eyebrowParts.length > 0) {
      ctx.save();
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      ctx.font = `700 ${isVertical ? s(17) : s(14)}px ${FONT_DISPLAY}`;
      ctx.fillStyle = card.isBelowFipe ? '#16a34a' : inkSecondary;
      ctx.fillText(eyebrowParts.join('  ·  '), ix, iy);
      ctx.restore();
      iy += isVertical ? s(24) : s(19);
    }

    // Row 2: Crisp Model Title
    const minTitleFont = isVertical ? s(20) : s(16);
    let titleFont = isVertical ? s(29) : isPortrait ? s(24) : s(20);
    ctx.font = `800 ${titleFont}px ${FONT_DISPLAY}`;
    while (titleFont > minTitleFont && ctx.measureText(card.title).width > iw) {
      titleFont -= 1;
      ctx.font = `800 ${titleFont}px ${FONT_DISPLAY}`;
    }
    let fittedTitle = card.title;
    while (
      fittedTitle.length > 6 &&
      ctx.measureText(`${fittedTitle}…`).width > iw &&
      ctx.measureText(fittedTitle).width > iw
    ) {
      fittedTitle = fittedTitle.slice(0, -1).trimEnd();
    }
    if (fittedTitle !== card.title) fittedTitle = `${fittedTitle}…`;

    ctx.fillStyle = inkPrimary;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillText(fittedTitle, ix, iy);
    iy += Math.round(titleFont * 1.18);

    // Row 3: Clean Meta Line (City/UF · Implement)
    const metaText = [card.implementLabel, card.cityState].filter(Boolean).join(' · ');
    if (metaText) {
      const mf = isVertical ? s(18) : s(14.5);
      ctx.font = `600 ${mf}px ${FONT_DISPLAY}`;
      let fittedMeta = metaText;
      while (fittedMeta.length > 6 && ctx.measureText(fittedMeta).width > iw) {
        fittedMeta = fittedMeta.slice(0, -1).trimEnd();
      }
      if (fittedMeta !== metaText) fittedMeta = `${fittedMeta}…`;
      ctx.fillStyle = inkSecondary;
      ctx.fillText(fittedMeta, ix, iy);
    }

    // Row 4: Clean Bold Price anchored to bottom of card (zero slanted yellow ribbon)
    if (config.showPrice) {
      const priceBottomY = cy + ch - (isVertical ? s(16) : s(12));
      let pf = isVertical ? s(36) : isPortrait ? s(28) : s(24);
      ctx.font = `800 ${pf}px ${FONT_DISPLAY}`;
      while (pf > s(16) && ctx.measureText(card.priceText).width > iw) {
        pf -= 1;
        ctx.font = `800 ${pf}px ${FONT_DISPLAY}`;
      }
      ctx.fillStyle = isLightTheme ? inkPrimary : accent;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(card.priceText, ix, priceBottomY);
    }

    ctx.restore();

    // Subtle 1px architectural card border
    ctx.save();
    drawRoundedRect(ctx, cx, cy, cw, ch, cardRadius);
    ctx.strokeStyle = cardBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  });

  // 4. Clean Minimalist Footer Contact Bar (WhatsApp + Optional QR — zero cliché trust bar)
  const hasQr = Boolean(config.showQrCode && assets.qrImage);
  const qrSize = hasQr ? ctaH : 0;
  const ctaW = hasQr ? contentW - qrSize - s(18) : contentW;

  ctx.save();
  drawRoundedRect(ctx, pad, ctaY, ctaW, ctaH, s(14));
  ctx.fillStyle = isLightTheme ? '#0B0F17' : '#10141D';
  ctx.fill();
  ctx.strokeStyle = isLightTheme ? 'rgba(11,15,23,0.12)' : 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const waIconR = Math.round(ctaH * 0.24);
  const waIconCx = pad + s(40);
  const waIconCy = ctaY + ctaH * 0.5;
  drawWhatsappIcon(ctx, waIconCx, waIconCy, waIconR);

  const phoneFormatted = formatPhoneDisplay(config.whatsapp || '');
  const ctaTextX = waIconCx + waIconR + s(18);
  const ctaTextMaxW = ctaW - (ctaTextX - pad) - s(24);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  if (phoneFormatted) {
    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.font = `700 ${isVertical ? s(19) : s(15)}px ${FONT_DISPLAY}`;
    ctx.fillText('ATENDIMENTO WHATSAPP', ctaTextX, ctaY + ctaH * 0.34);

    let pf = isVertical ? s(36) : isPortrait ? s(28) : s(24);
    ctx.font = `800 ${pf}px ${FONT_DISPLAY}`;
    while (pf > s(16) && ctx.measureText(phoneFormatted).width > ctaTextMaxW) {
      pf -= 1;
      ctx.font = `800 ${pf}px ${FONT_DISPLAY}`;
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(phoneFormatted, ctaTextX, ctaY + ctaH * 0.68);
  } else {
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 ${isVertical ? s(30) : s(24)}px ${FONT_DISPLAY}`;
    ctx.fillText('Fale conosco no WhatsApp', ctaTextX, ctaY + ctaH * 0.5);
  }
  ctx.restore();

  if (hasQr && assets.qrImage) {
    const qrX = pad + ctaW + s(18);
    ctx.save();
    drawRoundedRect(ctx, qrX, ctaY, qrSize, qrSize, s(12));
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = cardBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    const inset = s(7);
    ctx.drawImage(assets.qrImage, qrX + inset, ctaY + inset, qrSize - inset * 2, qrSize - inset * 2);
    ctx.restore();
  }

  ctx.restore();
}

export async function exportFeiraoGridPngBlob(
  config: FeiraoGridConfig,
  trucks: readonly TruckItem[],
  assets: FeiraoGridRenderAssets
): Promise<{ blob: Blob; width: number; height: number }> {
  const cacheKey = buildFeiraoGridCacheKey(config, trucks);
  const cached = feiraoGridBlobCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore
    }
  }
  const spec = getFeiraoFormatSpec(config.format);
  const exportScale = 2;
  const exportW = Math.round(spec.width * exportScale);
  const exportH = Math.round(spec.height * exportScale);

  const surface = createOffscreenRenderSurface(exportW, exportH);
  try {
    surface.ctx.imageSmoothingEnabled = true;
    surface.ctx.imageSmoothingQuality = 'high';

    drawFeiraoGridPoster(surface.ctx, config, trucks, assets, exportScale);
    const blob = await surfaceToPngBlob(surface);
    const result = { blob, width: exportW, height: exportH };
    feiraoGridBlobCache.set(cacheKey, result);
    return result;
  } finally {
    surface.release();
  }
}
