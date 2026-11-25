import QRCode from 'qrcode';
import type { TruckItem } from '../types';
import { formatBRL } from '../utils/massBroadcast';
import { drawSmartCenteredPhoto } from '../utils/smartPhotoFraming';
import {
  classifyImplementIcon,
  drawTruckSpecVectorIcon,
  inferImplementFromTruckText,
  type TruckSpecIconKind,
} from '../utils/truckSpecIcons';
import {
  computeTruckPhotoFilterCss,
  type PhotoEnhancementPreset,
} from './truckVisibilityEnhance';
import {
  DEFAULT_BRAND_STICKER_LOGO_URL,
  formatPhoneDisplay,
  loadCreativeImage,
  splitBrandWordmark,
} from '../utils/socialCreativeStudio';
import {
  drawGlossySpecularSweep,
  drawShowroomBackdropDepth,
  drawShowroomTrustIcon,
  drawTruckPhotoDepthAndReflections,
} from './showroomVisualFx';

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

const FONT_DISPLAY = '"Plus Jakarta Sans", "Outfit", "Manrope", system-ui, -apple-system, sans-serif';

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
    `Seleção especial com ${list.length} veículo${list.length === 1 ? '' : 's'} pronto${list.length === 1 ? '' : 's'} para rodar:`,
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
    lines.push(`🌐 Estoque completo: ${config.catalogUrl}`);
  }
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
 * matching the flagship Concessionária Premium visual identity across 9:16, 4:5, and 1:1.
 */
export function drawFeiraoGridPoster(
  ctx: CanvasRenderingContext2D,
  config: FeiraoGridConfig,
  trucks: readonly TruckItem[],
  assets: FeiraoGridRenderAssets
): void {
  const spec = getFeiraoFormatSpec(config.format);
  const width = spec.width;
  const height = spec.height;
  const isVertical = height >= width * 1.45; // 9:16
  const isPortrait = height >= width * 1.12 && !isVertical; // 4:5
  const scale = width / 1080;
  const s = (n: number) => Math.round(n * scale);

  const goldLight =
    !config.accentColor ||
    config.accentColor.toLowerCase() === '#eab308' ||
    config.accentColor.toLowerCase() === '#facc15'
      ? '#facc15'
      : config.accentColor;
  const goldDeep = goldLight === '#facc15' ? '#f59e0b' : goldLight;
  const photoFilterCss = computeTruckPhotoFilterCss(config.photoEnhancement);
  const pad = s(28);
  const contentW = width - pad * 2;
  const cards = trucks.slice(0, 4).map((t, idx) => extractFeiraoCardData(t, idx));

  const headerH = isVertical ? s(224) : isPortrait ? s(172) : s(142);
  const footerH = isVertical ? s(96) : isPortrait ? s(78) : s(66);
  const ctaH = isVertical ? s(146) : isPortrait ? s(118) : s(98);
  const gapFooter = isVertical ? s(18) : s(12);
  const gapCta = isVertical ? s(24) : s(16);
  const gapHeader = isVertical ? s(20) : s(14);

  const footerTopY = height - footerH;
  const ctaY = footerTopY - gapFooter - ctaH;
  const gridTopY = headerH + gapHeader;
  const gridBottomY = ctaY - gapCta;
  const gridH = Math.max(s(320), gridBottomY - gridTopY);

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // 1. Deep Royal-Navy Metallic Canvas Background with Showroom Depth
  drawShowroomBackdropDepth(ctx, width, height, goldLight, 0.2);

  // 2. Curved Royal-Navy Metallic Header with Cobalt Light Beam
  ctx.save();
  const headerLeftDrop = headerH;
  const headerRightDrop = Math.round(headerH * 0.88);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(width, 0);
  ctx.lineTo(width, headerRightDrop);
  ctx.quadraticCurveTo(width * 0.52, headerLeftDrop + s(16), 0, headerLeftDrop);
  ctx.closePath();

  const headerGrad = ctx.createLinearGradient(0, 0, width, headerLeftDrop);
  headerGrad.addColorStop(0, '#020b24');
  headerGrad.addColorStop(0.55, '#07225c');
  headerGrad.addColorStop(1, '#031233');
  ctx.fillStyle = headerGrad;
  ctx.fill();

  ctx.save();
  ctx.clip();
  const beamGrad = ctx.createLinearGradient(width * 0.52, 0, width * 0.76, headerLeftDrop);
  beamGrad.addColorStop(0, 'rgba(56, 189, 248, 0)');
  beamGrad.addColorStop(0.5, 'rgba(59, 130, 246, 0.52)');
  beamGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = beamGrad;
  ctx.beginPath();
  ctx.moveTo(width * 0.58, 0);
  ctx.lineTo(width * 0.76, 0);
  ctx.lineTo(width * 0.58, headerLeftDrop + s(20));
  ctx.lineTo(width * 0.42, headerLeftDrop + s(20));
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Golden rim line at bottom curve of header
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
  ctx.lineWidth = Math.max(2, s(3));
  ctx.beginPath();
  ctx.moveTo(0, headerLeftDrop);
  ctx.quadraticCurveTo(width * 0.52, headerLeftDrop + s(16), width, headerRightDrop);
  ctx.stroke();
  ctx.restore();

  // 2A. Brand 3D Sticker Logo + Wordmark (Left)
  const logoImg = assets.customLogoImg || assets.brandLogoImg;
  const logoBoxH = Math.round(headerH * 0.72);
  const logoBoxW = Math.round(logoBoxH * 1.15);
  const logoX = s(24);
  const logoY = Math.round((headerH - logoBoxH) * 0.44);

  if (logoImg) {
    ctx.save();
    if (assets.customLogoImg) {
      const lcx = logoX + logoBoxW / 2;
      const lcy = logoY + logoBoxH / 2;
      const halo = ctx.createRadialGradient(lcx, lcy, logoBoxH * 0.08, lcx, lcy, logoBoxW * 0.58);
      halo.addColorStop(0, 'rgba(255, 255, 255, 0.24)');
      halo.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = halo;
      ctx.fillRect(logoX - s(8), logoY - s(8), logoBoxW + s(16), logoBoxH + s(16));
    }
    ctx.shadowColor = 'rgba(0, 0, 0, 0.58)';
    ctx.shadowBlur = s(12);
    const iw = logoImg.naturalWidth || logoImg.width || logoBoxW;
    const ih = logoImg.naturalHeight || logoImg.height || logoBoxH;
    const fit = Math.min(logoBoxW / iw, logoBoxH / ih);
    const rw = iw * fit;
    const rh = ih * fit;
    ctx.drawImage(logoImg, logoX + (logoBoxW - rw) / 2, logoY + (logoBoxH - rh) / 2, rw, rh);
    ctx.restore();
  }

  const wordmark = splitBrandWordmark(config.brandName || 'Caminhões à Venda');
  const wmX = logoImg ? logoX + logoBoxW + s(12) : s(28);
  const wmTopY = Math.round(headerH * 0.16);
  let wmFont1 = isVertical ? s(44) : isPortrait ? s(35) : s(29);
  let wmFont2 = isVertical ? s(48) : isPortrait ? s(38) : s(32);
  const wmMaxW = width * 0.36;

  ctx.save();
  ctx.textBaseline = 'top';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = s(8);
  ctx.font = `italic 900 ${wmFont1}px ${FONT_DISPLAY}`;
  while (wmFont1 > s(18) && ctx.measureText(wordmark.line1).width > wmMaxW) {
    wmFont1 -= 2;
    ctx.font = `italic 900 ${wmFont1}px ${FONT_DISPLAY}`;
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillText(wordmark.line1, wmX, wmTopY);

  if (wordmark.line2) {
    const l2Y = wmTopY + Math.round(wmFont1 * 0.96);
    ctx.font = `italic 900 ${wmFont2}px ${FONT_DISPLAY}`;
    while (wmFont2 > s(18) && ctx.measureText(wordmark.line2).width > wmMaxW) {
      wmFont2 -= 2;
      ctx.font = `italic 900 ${wmFont2}px ${FONT_DISPLAY}`;
    }
    const g = ctx.createLinearGradient(wmX, l2Y, wmX, l2Y + wmFont2);
    g.addColorStop(0, '#fef08a');
    g.addColorStop(0.5, goldLight);
    g.addColorStop(1, goldDeep);
    ctx.fillStyle = g;
    ctx.fillText(wordmark.line2, wmX, l2Y);
  }
  ctx.restore();

  // 2B. Campaign Title Slanted Gold Banner (Right side of Header)
  const campaignLabel = (config.campaignTitle || 'FEIRÃO DO DIA').trim().toUpperCase();
  const subLabel =
    (config.campaignSubtitle || `${cards.length} OFERTAS EM DESTAQUE`).trim().toUpperCase();
  const pillW = Math.round(width * 0.42);
  const pillH = Math.round(headerH * 0.42);
  const pillX = width - pad - pillW;
  const pillY = Math.round(headerH * 0.14);
  const slant = Math.round(pillH * 0.24);

  ctx.save();
  ctx.shadowColor = 'rgba(250, 204, 21, 0.35)';
  ctx.shadowBlur = s(18);
  const pGrad = ctx.createLinearGradient(pillX, pillY, pillX + pillW, pillY + pillH);
  pGrad.addColorStop(0, '#fef08a');
  pGrad.addColorStop(0.45, goldLight);
  pGrad.addColorStop(1, goldDeep);
  ctx.fillStyle = pGrad;
  ctx.beginPath();
  ctx.moveTo(pillX + slant, pillY);
  ctx.lineTo(pillX + pillW, pillY);
  ctx.lineTo(pillX + pillW - slant, pillY + pillH);
  ctx.lineTo(pillX, pillY + pillH);
  ctx.closePath();
  ctx.fill();
  ctx.save();
  ctx.clip();
  drawGlossySpecularSweep(ctx, pillX, pillY, pillW, pillH, 0.22, 0.34);
  ctx.restore();
  ctx.restore();

  ctx.save();
  ctx.fillStyle = '#04122d';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let campFont = Math.round(pillH * 0.52);
  ctx.font = `italic 900 ${campFont}px ${FONT_DISPLAY}`;
  while (campFont > s(16) && ctx.measureText(campaignLabel).width > pillW - slant * 2 - s(16)) {
    campFont -= 1;
    ctx.font = `italic 900 ${campFont}px ${FONT_DISPLAY}`;
  }
  ctx.fillText(campaignLabel, pillX + pillW * 0.5, pillY + pillH * 0.52);

  // Subtitle right below golden ribbon
  ctx.fillStyle = '#e2e8f0';
  let subFont = isVertical ? s(22) : isPortrait ? s(18) : s(15);
  ctx.font = `800 ${subFont}px ${FONT_DISPLAY}`;
  while (subFont > s(11) && ctx.measureText(subLabel).width > pillW) {
    subFont -= 1;
    ctx.font = `800 ${subFont}px ${FONT_DISPLAY}`;
  }
  ctx.fillText(subLabel, pillX + pillW * 0.5, pillY + pillH + Math.round(subFont * 0.95));
  ctx.restore();

  // 3. Multi-Truck Offers Grid (Adaptive: 2x2 for 3-4 trucks, 1x2 or 2x1 for 2 trucks, 1x1 for 1)
  const count = cards.length;
  const cols = count === 1 ? 1 : count === 2 && isVertical ? 1 : 2;
  const rows = Math.max(1, Math.ceil(count / cols));
  const cellGap = isVertical ? s(22) : s(16);
  const cellW = Math.floor((contentW - cellGap * (cols - 1)) / cols);
  const cellH = Math.floor((gridH - cellGap * (rows - 1)) / rows);
  const cardRadius = isVertical ? s(24) : s(18);

  cards.forEach((card, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    // If 3 cards in 2x2, center or widen the 3rd card cleanly across full width
    const isFullWidthLast = count === 3 && idx === 2 && cols === 2;
    const cx = isFullWidthLast ? pad : pad + col * (cellW + cellGap);
    const cw = isFullWidthLast ? contentW : cellW;
    const cy = gridTopY + row * (cellH + cellGap);
    const ch = cellH;

    // Card outer shadow & base
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = s(22);
    ctx.shadowOffsetY = s(6);
    drawRoundedRect(ctx, cx, cy, cw, ch, cardRadius);
    ctx.fillStyle = '#061638';
    ctx.fill();
    ctx.restore();

    // Card interior clipped
    ctx.save();
    drawRoundedRect(ctx, cx, cy, cw, ch, cardRadius);
    ctx.clip();

    const infoH = Math.round(
      ch * (config.showPrice ? (isVertical ? 0.34 : 0.38) : isVertical ? 0.25 : 0.29)
    );
    const photoH = ch - infoH;
    const photoImg = assets.photosByTruckId[card.id];

    if (photoImg) {
      drawSmartCenteredPhoto(ctx, photoImg, cx, cy, cw, photoH, {
        role: isFullWidthLast ? 'hero' : 'thumbnail',
        filterCss: photoFilterCss,
      });
    } else {
      const phGrad = ctx.createLinearGradient(cx, cy, cx, cy + photoH);
      phGrad.addColorStop(0, '#10295c');
      phGrad.addColorStop(1, '#061431');
      ctx.fillStyle = phGrad;
      ctx.fillRect(cx, cy, cw, photoH);
    }

    // 3D Showroom spotlight depth, warm rim lighting & top glass highlight on every truck photo
    drawTruckPhotoDepthAndReflections(ctx, cx, cy, cw, photoH, {
      progress: 0.22 + idx * 0.17,
      showReflections: false,
      vignetteStrength: 0.24,
      accentHex: goldLight,
    });

    // Subtle lower edge gradient over photo into dark info dock
    const edgeGrad = ctx.createLinearGradient(cx, cy + photoH - s(52), cx, cy + photoH);
    edgeGrad.addColorStop(0, 'rgba(4, 17, 45, 0)');
    edgeGrad.addColorStop(1, 'rgba(4, 17, 45, 0.88)');
    ctx.fillStyle = edgeGrad;
    ctx.fillRect(cx, cy + photoH - s(52), cw, s(52));

    // Top-left numbered / Abaixo FIPE tag on photo
    const tagH = isVertical ? s(40) : s(32);
    const tagText = card.isBelowFipe ? `${card.indexLabel} · ABAIXO FIPE` : `OFERTA ${card.indexLabel}`;
    ctx.font = `italic 900 ${Math.round(tagH * 0.48)}px ${FONT_DISPLAY}`;
    const tagW = Math.min(cw - s(24), ctx.measureText(tagText).width + s(26));
    drawRoundedRect(ctx, cx + s(12), cy + s(12), tagW, tagH, s(10));
    ctx.fillStyle = card.isBelowFipe ? '#16a34a' : 'rgba(4, 18, 45, 0.88)';
    ctx.fill();
    ctx.strokeStyle = card.isBelowFipe ? '#fef08a' : goldLight;
    ctx.lineWidth = Math.max(1.5, s(2));
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(tagText, cx + s(24), cy + s(12) + tagH / 2 + s(1));

    // Lower Solid Ultra-Contrast Dark-Navy Card Info Panel (maximum mobile readability)
    const infoY = cy + photoH;
    const infoGrad = ctx.createLinearGradient(cx, infoY, cx, cy + ch);
    infoGrad.addColorStop(0, '#04122e');
    infoGrad.addColorStop(1, '#020817');
    ctx.fillStyle = infoGrad;
    ctx.fillRect(cx, infoY, cw, infoH);

    // Golden hairline separating photo and info dock
    ctx.fillStyle = goldLight;
    ctx.fillRect(cx, infoY, cw, Math.max(2.5, s(3.5)));

    const ix = cx + s(16);
    const iw = cw - s(32);
    let iy = infoY + s(11);

    // Truck Title (Bold White Italic, crisp minimum size floor + clean ellipsis)
    const minTitleFont = isVertical ? s(22) : isPortrait ? s(19) : s(17);
    let titleFont = isVertical ? s(33) : isPortrait ? s(27) : s(23);
    ctx.font = `italic 900 ${titleFont}px ${FONT_DISPLAY}`;
    while (titleFont > minTitleFont && ctx.measureText(card.title).width > iw) {
      titleFont -= 1;
      ctx.font = `italic 900 ${titleFont}px ${FONT_DISPLAY}`;
    }
    let fittedTitle = card.title;
    while (fittedTitle.length > 6 && ctx.measureText(`${fittedTitle}…`).width > iw && ctx.measureText(fittedTitle).width > iw) {
      fittedTitle = fittedTitle.slice(0, -1).trimEnd();
    }
    if (fittedTitle !== card.title) fittedTitle = `${fittedTitle}…`;

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
    ctx.shadowBlur = s(6);
    ctx.shadowOffsetY = s(2);
    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillText(fittedTitle, ix, iy);
    ctx.restore();
    iy += Math.round(titleFont * 1.18);

    // Compact high-contrast spec row with golden vector implement icon + Year · Traction · City/UF
    const metaFont = isVertical ? s(22) : isPortrait ? s(18) : s(15.5);
    const minMetaFont = isVertical ? s(16) : s(13.5);
    const metaIconSize = Math.round(metaFont * 1.24);
    const metaParts = [card.implementLabel, card.yearLabel, card.tractionLabel, card.cityState]
      .filter(Boolean)
      .join(' · ');

    drawTruckSpecVectorIcon(
      ctx,
      card.implementIcon,
      ix + metaIconSize * 0.5,
      iy + metaIconSize * 0.48,
      metaIconSize,
      goldLight,
      '#04122d'
    );

    let mf = metaFont;
    const metaMaxW = iw - metaIconSize - s(8);
    ctx.font = `800 ${mf}px ${FONT_DISPLAY}`;
    while (mf > minMetaFont && ctx.measureText(metaParts).width > metaMaxW) {
      mf -= 1;
      ctx.font = `800 ${mf}px ${FONT_DISPLAY}`;
    }
    let fittedMeta = metaParts;
    while (fittedMeta.length > 8 && ctx.measureText(`${fittedMeta}…`).width > metaMaxW && ctx.measureText(fittedMeta).width > metaMaxW) {
      fittedMeta = fittedMeta.slice(0, -1).trimEnd();
    }
    if (fittedMeta !== metaParts) fittedMeta = `${fittedMeta}…`;

    ctx.fillStyle = '#f1f5f9';
    ctx.textBaseline = 'middle';
    ctx.fillText(fittedMeta, ix + metaIconSize + s(8), iy + metaIconSize * 0.5);

    // Slanted Yellow Price Ribbon inside card bottom
    if (config.showPrice) {
      const priceH = Math.max(s(38), Math.min(s(62), Math.round(infoH * 0.36)));
      const priceY = cy + ch - priceH - s(12);
      const pSlant = Math.round(priceH * 0.22);

      const prGrad = ctx.createLinearGradient(ix, priceY, ix + iw, priceY + priceH);
      prGrad.addColorStop(0, '#fef08a');
      prGrad.addColorStop(0.45, goldLight);
      prGrad.addColorStop(1, goldDeep);
      ctx.fillStyle = prGrad;
      ctx.beginPath();
      ctx.moveTo(ix + pSlant, priceY);
      ctx.lineTo(ix + iw, priceY);
      ctx.lineTo(ix + iw - pSlant, priceY + priceH);
      ctx.lineTo(ix, priceY + priceH);
      ctx.closePath();
      ctx.fill();
      ctx.save();
      ctx.clip();
      drawGlossySpecularSweep(ctx, ix, priceY, iw, priceH, 0.24, 0.32);
      ctx.restore();

      let pf = Math.round(priceH * 0.62);
      ctx.font = `italic 900 ${pf}px ${FONT_DISPLAY}`;
      while (pf > s(14) && ctx.measureText(card.priceText).width > iw - pSlant * 2 - s(16)) {
        pf -= 1;
        ctx.font = `italic 900 ${pf}px ${FONT_DISPLAY}`;
      }
      ctx.fillStyle = '#04122d';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(card.priceText, ix + iw * 0.5, priceY + priceH * 0.53);
    }

    ctx.restore();

    // Signature crisp golden frame border around every card
    ctx.save();
    drawRoundedRect(ctx, cx, cy, cw, ch, cardRadius);
    ctx.strokeStyle = goldLight;
    ctx.lineWidth = Math.max(2.5, s(4));
    ctx.stroke();
    ctx.restore();
  });

  // 4. Bottom WhatsApp Conversion CTA + Optional QR Code
  const hasQr = Boolean(config.showQrCode && assets.qrImage);
  const qrSize = hasQr ? ctaH : 0;
  const ctaW = hasQr ? contentW - qrSize - s(20) : contentW;

  ctx.save();
  ctx.shadowColor = 'rgba(22, 163, 74, 0.42)';
  ctx.shadowBlur = s(20);
  drawRoundedRect(ctx, pad, ctaY, ctaW, ctaH, ctaH * 0.44);
  const waGrad = ctx.createLinearGradient(pad, ctaY, pad, ctaY + ctaH);
  waGrad.addColorStop(0, '#22c55e');
  waGrad.addColorStop(0.5, '#16a34a');
  waGrad.addColorStop(1, '#14532d');
  ctx.fillStyle = waGrad;
  ctx.fill();
  ctx.save();
  ctx.clip();
  const waTopGloss = ctx.createLinearGradient(pad, ctaY, pad, ctaY + ctaH * 0.48);
  waTopGloss.addColorStop(0, 'rgba(255, 255, 255, 0.28)');
  waTopGloss.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = waTopGloss;
  ctx.fillRect(pad, ctaY, ctaW, ctaH * 0.48);
  drawGlossySpecularSweep(ctx, pad, ctaY, ctaW, ctaH, 0.28, 0.28);
  ctx.restore();
  ctx.strokeStyle = '#86efac';
  ctx.lineWidth = Math.max(2, s(3));
  ctx.stroke();
  ctx.restore();

  const waIconR = Math.round(ctaH * 0.34);
  const waIconCx = pad + Math.round(ctaH * 0.58);
  const waIconCy = ctaY + ctaH * 0.5;
  drawWhatsappIcon(ctx, waIconCx, waIconCy, waIconR);

  const phoneFormatted = formatPhoneDisplay(config.whatsapp || '');
  const ctaTextX = waIconCx + waIconR + s(18);
  const ctaTextMaxW = ctaW - (ctaTextX - pad) - s(24);
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  let ctaFont1 = isVertical ? s(38) : isPortrait ? s(31) : s(26);
  const line1 = 'Chame agora no WhatsApp';
  ctx.font = `900 ${ctaFont1}px ${FONT_DISPLAY}`;
  while (ctaFont1 > s(16) && ctx.measureText(line1).width > ctaTextMaxW) {
    ctaFont1 -= 1;
    ctx.font = `900 ${ctaFont1}px ${FONT_DISPLAY}`;
  }
  if (phoneFormatted) {
    ctx.fillText(line1, ctaTextX, ctaY + ctaH * 0.36);
    const ctaFont2 = Math.round(ctaFont1 * 0.78);
    ctx.fillStyle = '#fef08a';
    ctx.font = `800 ${ctaFont2}px ${FONT_DISPLAY}`;
    ctx.fillText(phoneFormatted, ctaTextX, ctaY + ctaH * 0.7);
  } else {
    ctx.fillText(line1, ctaTextX, ctaY + ctaH * 0.52);
  }
  ctx.restore();

  if (hasQr && assets.qrImage) {
    const qrX = pad + ctaW + s(20);
    ctx.save();
    drawRoundedRect(ctx, qrX, ctaY, qrSize, qrSize, s(16));
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = goldLight;
    ctx.lineWidth = Math.max(2, s(3.5));
    ctx.stroke();
    const inset = s(8);
    ctx.drawImage(assets.qrImage, qrX + inset, ctaY + inset, qrSize - inset * 2, qrSize - inset * 2);
    ctx.restore();
  }

  // 5. Trust Footer Strip with Vector Showroom Icons & Golden Corner Accent
  ctx.save();
  const footGrad = ctx.createLinearGradient(0, footerTopY, 0, height);
  footGrad.addColorStop(0, 'rgba(6, 23, 56, 0.96)');
  footGrad.addColorStop(1, '#02091c');
  ctx.fillStyle = footGrad;
  ctx.fillRect(0, footerTopY, width, footerH);

  ctx.fillStyle = 'rgba(250, 204, 21, 0.42)';
  ctx.fillRect(0, footerTopY, width, Math.max(1.5, s(2.5)));

  // Signature bottom-right golden diagonal corner stripe
  ctx.save();
  const cornerW = s(86);
  const cornerGrad = ctx.createLinearGradient(width - cornerW, footerTopY, width, height);
  cornerGrad.addColorStop(0, '#fef08a');
  cornerGrad.addColorStop(0.55, goldLight);
  cornerGrad.addColorStop(1, goldDeep);
  ctx.fillStyle = cornerGrad;
  ctx.beginPath();
  ctx.moveTo(width - cornerW, height);
  ctx.lineTo(width, footerTopY);
  ctx.lineTo(width, footerTopY + s(26));
  ctx.lineTo(width - cornerW + s(28), height);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  const trustItems: Array<{ kind: 'handshake' | 'shield' | 'pin'; label: string }> = [
    { kind: 'handshake', label: 'Negociação Segura' },
    { kind: 'shield', label: 'Veículos Revisados' },
    { kind: 'pin', label: 'Atendimento em Todo o Brasil' },
  ];
  const trustAreaW = contentW - s(24);
  const trustColW = trustAreaW / 3;
  const iconSize = isVertical ? s(30) : isPortrait ? s(24) : s(20);
  let trustFont = isVertical ? s(21) : isPortrait ? s(17.5) : s(14.5);

  trustItems.forEach((item, idx) => {
    const colLeft = pad + trustColW * idx;
    if (idx > 0) {
      ctx.fillStyle = 'rgba(250, 204, 21, 0.45)';
      ctx.fillRect(
        Math.round(colLeft),
        Math.round(footerTopY + footerH * 0.24),
        Math.max(1.5, s(2)),
        Math.round(footerH * 0.52)
      );
    }

    let tf = trustFont;
    const maxTextW = trustColW - iconSize - s(26);
    ctx.font = `800 ${tf}px ${FONT_DISPLAY}`;
    while (tf > s(10.5) && ctx.measureText(item.label).width > maxTextW) {
      tf -= 0.5;
      ctx.font = `800 ${tf}px ${FONT_DISPLAY}`;
    }

    const textW = ctx.measureText(item.label).width;
    const gap = s(8);
    const totalW = iconSize + gap + textW;
    const startX = colLeft + (trustColW - totalW) * 0.5;
    const centerY = footerTopY + footerH * 0.52;

    drawShowroomTrustIcon(ctx, item.kind, startX + iconSize * 0.5, centerY, iconSize, goldLight);

    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(item.label, startX + iconSize + gap, centerY);
  });
  ctx.restore();

  ctx.restore();
}

export async function exportFeiraoGridPngBlob(
  config: FeiraoGridConfig,
  trucks: readonly TruckItem[],
  assets: FeiraoGridRenderAssets
): Promise<{ blob: Blob; width: number; height: number }> {
  const spec = getFeiraoFormatSpec(config.format);
  const canvas = document.createElement('canvas');
  canvas.width = spec.width;
  canvas.height = spec.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Contexto Canvas 2D indisponível neste navegador.');
  }

  drawFeiraoGridPoster(ctx, config, trucks, assets);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('Falha ao gerar imagem PNG do Feirão.'));
      },
      'image/png',
      1.0
    );
  });

  return { blob, width: spec.width, height: spec.height };
}
