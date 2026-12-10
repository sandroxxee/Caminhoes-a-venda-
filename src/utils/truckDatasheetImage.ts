import type { TruckItem } from '../types';
import { releaseCanvasMemory } from './memoryOptimization';
import {
  drawOfficialBrandLogoOnCanvas,
  loadEnhancedOfertaPhotoDataUrl,
  loadOfficialBrandLogoImage,
} from './pdfOfertaTheme';
import {
  DatasheetIconName,
  TruckDatasheetModel,
  TruckDatasheetOptions,
  buildTruckDatasheetModel,
  formatDatasheetPriceSummary,
  generateTruckQrCodeDataUrl,
  sanitizePdfText,
} from './truckDatasheet';
import {
  buildSmartVehicleTitleParts,
  drawTruckBrandEmblemBadge,
} from './truckBrandEmblems';

export type DatasheetImageSizeId = 'stories_9_16' | 'feed_4_5' | 'quadrado_1_1' | 'a4_portrait';
export type DatasheetImageResolutionId = 'leve' | 'hd' | 'ultra';
export type DatasheetExportFormat = 'image_png' | 'image_jpg' | 'pdf_mobile' | 'pdf_a4';

export interface DatasheetImageSizePreset {
  id: DatasheetImageSizeId;
  label: string;
  shortLabel: string;
  ratioLabel: string;
  width: number;
  height: number;
  description: string;
  recommendedFor: string;
  previewAspectClass: string;
}

export const DATASHEET_IMAGE_SIZE_PRESETS: readonly DatasheetImageSizePreset[] = [
  {
    id: 'stories_9_16',
    label: 'Stories / Status Mobile',
    shortLabel: 'Status 9:16',
    ratioLabel: '9:16',
    width: 1080,
    height: 1920,
    description: 'Tela cheia no celular · WhatsApp Status e Instagram Stories',
    recommendedFor: 'WhatsApp Status · Stories',
    previewAspectClass: 'aspect-[9/16]',
  },
  {
    id: 'feed_4_5',
    label: 'Feed Vertical Mobile',
    shortLabel: 'Feed 4:5',
    ratioLabel: '4:5',
    width: 1080,
    height: 1350,
    description: 'Ideal para enviar no WhatsApp, Instagram Feed e Facebook',
    recommendedFor: 'WhatsApp · Instagram Feed',
    previewAspectClass: 'aspect-[4/5]',
  },
  {
    id: 'quadrado_1_1',
    label: 'Quadrado Grupos',
    shortLabel: 'Quadrado 1:1',
    ratioLabel: '1:1',
    width: 1080,
    height: 1080,
    description: 'Visual compacto e direto para grupos de WhatsApp',
    recommendedFor: 'Grupos · Envio rápido',
    previewAspectClass: 'aspect-square',
  },
  {
    id: 'a4_portrait',
    label: 'Folha A4 Vertical',
    shortLabel: 'A4 HD',
    ratioLabel: 'A4',
    width: 1240,
    height: 1754,
    description: 'Ficha completa com 12 especificações técnicas em alta definição',
    recommendedFor: 'Envio completo · Impressão',
    previewAspectClass: 'aspect-[210/297]',
  },
];

export const DATASHEET_IMAGE_RESOLUTIONS: Record<
  DatasheetImageResolutionId,
  { id: DatasheetImageResolutionId; label: string; shortLabel: string; scale: number; hint: string }
> = {
  leve: {
    id: 'leve',
    label: 'Leve (WhatsApp rápido)',
    shortLabel: 'Leve',
    scale: 0.75,
    hint: 'Arquivo menor, envio instantâneo no 4G',
  },
  hd: {
    id: 'hd',
    label: 'HD Padrão (1080p)',
    shortLabel: 'HD',
    scale: 1.0,
    hint: 'Equilíbrio ideal entre nitidez e tamanho',
  },
  ultra: {
    id: 'ultra',
    label: 'Ultra HD (1.5x)',
    shortLabel: 'Ultra',
    scale: 1.5,
    hint: 'Máxima nitidez para zoom e telas grandes',
  },
};

export function getDatasheetImageSizePreset(id: DatasheetImageSizeId): DatasheetImageSizePreset {
  return (
    DATASHEET_IMAGE_SIZE_PRESETS.find((preset) => preset.id === id) ||
    DATASHEET_IMAGE_SIZE_PRESETS[0]
  );
}

export function computeExportPixelDimensions(
  sizeId: DatasheetImageSizeId,
  resolutionId: DatasheetImageResolutionId
): { width: number; height: number } {
  const preset = getDatasheetImageSizePreset(sizeId);
  const scale = DATASHEET_IMAGE_RESOLUTIONS[resolutionId]?.scale ?? 1;
  return {
    width: Math.round(preset.width * scale),
    height: Math.round(preset.height * scale),
  };
}

export function buildDatasheetAssetFilename(
  basePdfFilename: string,
  format: DatasheetExportFormat,
  sizeId: DatasheetImageSizeId
): string {
  const base = basePdfFilename.replace(/\.pdf$/i, '');
  if (format === 'pdf_a4') return `${base}.pdf`;
  if (format === 'pdf_mobile') return `${base}-mobile-${sizeId}.pdf`;
  const ext = format === 'image_jpg' ? 'jpg' : 'png';
  return `${base}-${sizeId}.${ext}`;
}

function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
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

function drawRadialGlow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  innerColor: string,
  outerColor = 'rgba(7, 22, 54, 0)'
): void {
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
  g.addColorStop(0, innerColor);
  g.addColorStop(1, outerColor);
  ctx.fillStyle = g;
  ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const cleaned = (text || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  const words = cleaned.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (lines.length >= maxLines) break;
      current = word;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  if (lines.length === maxLines) {
    const joined = lines.join(' ');
    if (joined.length < cleaned.length) {
      let last = lines[maxLines - 1];
      while (last.length > 3 && ctx.measureText(`${last}...`).width > maxWidth) {
        last = last.slice(0, -1).trimEnd();
      }
      lines[maxLines - 1] = `${last.replace(/[.,;:\s]+$/, '')}...`;
    }
  }

  return lines.map((line) => {
    if (ctx.measureText(line).width <= maxWidth) return line;
    let clipped = line;
    while (clipped.length > 3 && ctx.measureText(`${clipped}...`).width > maxWidth) {
      clipped = clipped.slice(0, -1);
    }
    return `${clipped}...`;
  });
}

function drawCanvasIcon(
  ctx: CanvasRenderingContext2D,
  icon: DatasheetIconName,
  x: number,
  y: number,
  size: number,
  color: string
): void {
  ctx.save();
  ctx.translate(x, y);
  const s = size / 24;
  ctx.scale(s, s);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.0;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (icon) {
    case 'calendar': {
      traceRoundedRect(ctx, 3, 4, 18, 17, 2.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(8, 2);
      ctx.lineTo(8, 6);
      ctx.moveTo(16, 2);
      ctx.lineTo(16, 6);
      ctx.moveTo(3, 10);
      ctx.lineTo(21, 10);
      ctx.stroke();
      break;
    }
    case 'gauge': {
      ctx.beginPath();
      ctx.arc(12, 14, 9, Math.PI, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(12, 14);
      ctx.lineTo(17, 9);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(12, 14, 1.8, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'engine': {
      traceRoundedRect(ctx, 5, 8, 13, 10, 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(9, 4);
      ctx.lineTo(15, 4);
      ctx.moveTo(12, 4);
      ctx.lineTo(12, 8);
      ctx.moveTo(2, 11);
      ctx.lineTo(5, 11);
      ctx.moveTo(2, 15);
      ctx.lineTo(5, 15);
      ctx.moveTo(18, 11);
      ctx.lineTo(22, 10);
      ctx.lineTo(22, 16);
      ctx.lineTo(18, 15);
      ctx.stroke();
      break;
    }
    case 'axle': {
      ctx.beginPath();
      ctx.moveTo(6, 12);
      ctx.lineTo(18, 12);
      ctx.stroke();
      traceRoundedRect(ctx, 2, 6, 4.5, 12, 1.5);
      ctx.stroke();
      traceRoundedRect(ctx, 17.5, 6, 4.5, 12, 1.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(12, 12, 2.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'fuel': {
      traceRoundedRect(ctx, 4, 3, 11, 18, 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(4, 10);
      ctx.lineTo(15, 10);
      ctx.moveTo(15, 7);
      ctx.lineTo(19, 10);
      ctx.lineTo(19, 17);
      ctx.arc(17.5, 17, 1.5, 0, Math.PI);
      ctx.stroke();
      break;
    }
    case 'cog': {
      ctx.beginPath();
      ctx.arc(12, 12, 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(12, 12, 8.2, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(12 + Math.cos(a) * 8.2, 12 + Math.sin(a) * 8.2);
        ctx.lineTo(12 + Math.cos(a) * 10.6, 12 + Math.sin(a) * 10.6);
        ctx.stroke();
      }
      break;
    }
    case 'steeringWheel': {
      ctx.beginPath();
      ctx.arc(12, 12, 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(12, 12, 2.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(4, 11);
      ctx.lineTo(9.5, 11.5);
      ctx.moveTo(20, 11);
      ctx.lineTo(14.5, 11.5);
      ctx.moveTo(12, 14.5);
      ctx.lineTo(12, 21);
      ctx.stroke();
      break;
    }
    case 'suspension': {
      ctx.beginPath();
      ctx.moveTo(12, 2);
      ctx.lineTo(12, 6);
      ctx.moveTo(8, 7);
      ctx.lineTo(16, 9.5);
      ctx.lineTo(8, 12);
      ctx.lineTo(16, 14.5);
      ctx.lineTo(8, 17);
      ctx.moveTo(12, 18);
      ctx.lineTo(12, 22);
      ctx.stroke();
      break;
    }
    case 'clipboardCheck':
    case 'shieldCheck': {
      ctx.beginPath();
      ctx.moveTo(12, 2);
      ctx.lineTo(20, 5.5);
      ctx.lineTo(20, 12);
      ctx.quadraticCurveTo(20, 18, 12, 22);
      ctx.quadraticCurveTo(4, 18, 4, 12);
      ctx.lineTo(4, 5.5);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(8.5, 12.2);
      ctx.lineTo(11, 14.8);
      ctx.lineTo(16, 9.5);
      ctx.stroke();
      break;
    }
    case 'mapPin': {
      ctx.beginPath();
      ctx.moveTo(12, 21);
      ctx.quadraticCurveTo(4.5, 14, 4.5, 9.5);
      ctx.arc(12, 9.5, 7.5, Math.PI, 0);
      ctx.quadraticCurveTo(19.5, 14, 12, 21);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(12, 9.5, 2.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'handshake': {
      ctx.beginPath();
      ctx.moveTo(2, 11);
      ctx.lineTo(7, 7);
      ctx.lineTo(12, 10);
      ctx.lineTo(17, 7);
      ctx.lineTo(22, 11);
      ctx.moveTo(5, 13.5);
      ctx.lineTo(11, 18);
      ctx.lineTo(19, 13.5);
      ctx.stroke();
      break;
    }
    case 'check': {
      ctx.beginPath();
      ctx.moveTo(5, 12.5);
      ctx.lineTo(10, 17.5);
      ctx.lineTo(19.5, 7);
      ctx.stroke();
      break;
    }
    case 'truck':
    case 'truckFront':
    default: {
      traceRoundedRect(ctx, 3, 5, 12, 11, 1.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(15, 9);
      ctx.lineTo(19, 9);
      ctx.lineTo(21, 12);
      ctx.lineTo(21, 16);
      ctx.lineTo(15, 16);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(7.5, 17.5, 2.2, 0, Math.PI * 2);
      ctx.arc(17.5, 17.5, 2.2, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
  }

  ctx.restore();
}

/**
 * Draws the clean white WhatsApp icon inside the signature green CTA pill.
 */
function drawWhatsappGlyph(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number
): void {
  ctx.save();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(3, radius * 0.16);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Outer chat circle with opening for tail
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0.35, Math.PI * 1.85);
  ctx.stroke();

  // Speech tail
  ctx.beginPath();
  ctx.moveTo(cx - radius * 0.72, cy + radius * 0.54);
  ctx.lineTo(cx - radius * 1.02, cy + radius * 1.02);
  ctx.lineTo(cx - radius * 0.32, cy + radius * 0.88);
  ctx.stroke();

  // Inner phone receiver
  ctx.lineWidth = Math.max(3.5, radius * 0.22);
  ctx.beginPath();
  ctx.arc(cx + radius * 0.2, cy - radius * 0.2, radius * 0.5, Math.PI * 0.55, Math.PI * 1.05);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx - radius * 0.27, cy - radius * 0.29, radius * 0.15, 0, Math.PI * 2);
  ctx.arc(cx + radius * 0.27, cy + radius * 0.26, radius * 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function loadHtmlImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    } catch {
      resolve(null);
    }
  });
}

function resolveCanvasFontStack(fontFamily: TruckDatasheetOptions['fontFamily']): string {
  switch (fontFamily) {
    case 'times':
      return 'Georgia, "Times New Roman", serif';
    case 'courier':
      return '"JetBrains Mono", "Courier New", monospace';
    case 'helvetica':
      return '"Helvetica Neue", Arial, sans-serif';
    case 'site':
    default:
      return '"Outfit", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  }
}

function resolveMastheadTitle(customHeaderTitle?: string): {
  line1: string;
  line2: string;
  subtitle: string;
} {
  const raw = (customHeaderTitle || '').trim();
  const isDefault =
    !raw ||
    raw.toLowerCase() === 'ficha técnica do veículo' ||
    raw.toLowerCase() === 'caminhões em oferta' ||
    raw.toLowerCase() === 'caminhões à venda';

  if (isDefault) {
    return {
      line1: 'Caminhões',
      line2: 'à Venda',
      subtitle: 'Compra · Venda · Troca',
    };
  }

  const clean = sanitizePdfText(raw);
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length <= 1) {
    return { line1: clean, line2: 'à Venda', subtitle: 'Ficha Técnica' };
  }
  const mid = Math.ceil(words.length / 2);
  return {
    line1: words.slice(0, mid).join(' '),
    line2: words.slice(mid).join(' '),
    subtitle: 'Compra · Venda · Troca',
  };
}

/**
 * Draws the sleek dark-navy masthead using the REAL official 3D brand logo PNG.
 */
function drawModernMasthead(
  ctx: CanvasRenderingContext2D,
  logoImg: HTMLImageElement | null,
  W: number,
  headerH: number,
  padX: number,
  customHeaderTitle: string | undefined,
  rightBadgeText: string,
  fontStack: string,
  compact = false
): void {
  const brand = resolveMastheadTitle(customHeaderTitle);
  const logoSize = compact ? Math.round(headerH * 0.82) : Math.round(headerH * 0.84);
  const logoY = Math.round((headerH - logoSize) / 2);

  drawOfficialBrandLogoOnCanvas(ctx, logoImg, padX - 4, logoY, logoSize, logoSize);

  const textX = padX + logoSize + (compact ? 14 : 18);
  const titleSize = compact ? 36 : 44;
  const subSize = compact ? 16 : 19;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `800 ${titleSize}px ${fontStack}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(
    wrapCanvasText(ctx, brand.line1, W * 0.48, 1)[0] || brand.line1,
    textX,
    headerH * 0.3
  );

  ctx.fillStyle = '#fbbf24';
  ctx.fillText(
    wrapCanvasText(ctx, brand.line2, W * 0.48, 1)[0] || brand.line2,
    textX,
    headerH * 0.6
  );

  ctx.font = `600 ${subSize}px ${fontStack}`;
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText(brand.subtitle, textX, headerH * 0.84);

  // Clean right-side editorial callout (NO clunky drawn yellow shield!)
  ctx.textAlign = 'right';
  ctx.font = `700 ${compact ? 17 : 20}px ${fontStack}`;
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText('As melhores ofertas', W - padX, headerH * 0.36);
  ctx.font = `800 ${compact ? 19 : 22}px ${fontStack}`;
  ctx.fillStyle = '#fbbf24';
  ctx.fillText(rightBadgeText, W - padX, headerH * 0.62);

  // Subtle sleek gold-to-sky horizon accent curve at bottom of masthead
  const lineY = headerH - 4;
  const g = ctx.createLinearGradient(0, lineY, W, lineY);
  g.addColorStop(0, 'rgba(251, 191, 36, 0.9)');
  g.addColorStop(0.52, 'rgba(253, 224, 71, 0.65)');
  g.addColorStop(0.85, 'rgba(56, 189, 248, 0.4)');
  g.addColorStop(1, 'rgba(37, 99, 235, 0.08)');

  ctx.beginPath();
  ctx.moveTo(0, lineY + 3);
  ctx.quadraticCurveTo(W * 0.5, lineY - 5, W, lineY + 1);
  ctx.lineTo(W, lineY + 5);
  ctx.quadraticCurveTo(W * 0.5, lineY - 1, 0, lineY + 7);
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();
}

/**
 * Draws a sleek hero or gallery photo slot with subtle floating amber status tag on hero.
 */
function drawPhotoFrame(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  isHero: boolean,
  statusBadgeText: string,
  photoCountLabel: string | null,
  fontStack: string
): void {
  if (img) {
    ctx.drawImage(img, x, y, w, h);
  } else {
    traceRoundedRect(ctx, x, y, w, h, radius);
    ctx.fillStyle = '#091838';
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 2;
    ctx.stroke();
    drawCanvasIcon(ctx, 'truck', x + w / 2 - 42, y + h / 2 - 42, 84, '#38bdf8');
  }

  if (isHero) {
    // Sleek floating top-left amber status tag ("PRONTO PARA RODAR" / "DISPONÍVEL")
    const tagH = Math.max(40, Math.round(h * 0.086));
    const tagFont = Math.max(18, Math.round(tagH * 0.44));
    ctx.font = `800 ${tagFont}px ${fontStack}`;
    const label = statusBadgeText.toLocaleUpperCase('pt-BR');
    const tagW = Math.min(w * 0.62, ctx.measureText(label).width + tagH * 1.45);
    const tx = x + 18;
    const ty = y + 18;

    const tg = ctx.createLinearGradient(tx, ty, tx + tagW, ty + tagH);
    tg.addColorStop(0, '#fde047');
    tg.addColorStop(0.55, '#fbbf24');
    tg.addColorStop(1, '#f59e0b');

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
    ctx.shadowBlur = 14;
    traceRoundedRect(ctx, tx, ty, tagW, tagH, 12);
    ctx.fillStyle = tg;
    ctx.fill();
    ctx.restore();

    // Dark check circle inside amber tag
    const cR = tagH * 0.3;
    const cX = tx + tagH * 0.48;
    const cY = ty + tagH / 2;
    ctx.beginPath();
    ctx.arc(cX, cY, cR, 0, Math.PI * 2);
    ctx.fillStyle = '#040b1a';
    ctx.fill();
    drawCanvasIcon(ctx, 'check', cX - cR * 0.62, cY - cR * 0.62, cR * 1.24, '#fbbf24');

    ctx.fillStyle = '#040b1a';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, cX + cR + 10, ty + tagH / 2 + 1);

    // Subtle dark glass photo counter top-right (e.g. "5 fotos")
    if (photoCountLabel) {
      ctx.font = `700 ${Math.max(16, Math.round(tagH * 0.4))}px ${fontStack}`;
      const cw = ctx.measureText(photoCountLabel).width + 28;
      const ch = Math.round(tagH * 0.84);
      const cx = x + w - cw - 18;
      const cy = y + 18 + (tagH - ch) / 2;
      traceRoundedRect(ctx, cx, cy, cw, ch, ch / 2);
      ctx.fillStyle = 'rgba(4, 11, 26, 0.72)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.fillText(photoCountLabel, cx + cw / 2, cy + ch / 2 + 1);
    }
  }
}

/**
 * Draws a sleek dark frosted-glass spec card — ZERO yellow borders, ZERO underlines!
 */
function drawGlassSpecCard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  icon: DatasheetIconName,
  label: string,
  value: string,
  fontStack: string,
  scaleFactor = 1
): void {
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, 'rgba(18, 41, 86, 0.8)');
  grad.addColorStop(1, 'rgba(9, 22, 50, 0.88)');
  traceRoundedRect(ctx, x, y, w, h, Math.round(16 * scaleFactor));
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const pad = Math.round(12 * scaleFactor);
  const iconBox = Math.min(h - pad * 2, Math.round(48 * scaleFactor));
  const ix = x + pad;
  const iy = y + (h - iconBox) / 2;

  traceRoundedRect(ctx, ix, iy, iconBox, iconBox, Math.round(11 * scaleFactor));
  ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
  ctx.fill();

  const iconSize = Math.round(iconBox * 0.58);
  drawCanvasIcon(
    ctx,
    icon,
    ix + (iconBox - iconSize) / 2,
    iy + (iconBox - iconSize) / 2,
    iconSize,
    '#e2e8f0'
  );

  const tx = ix + iconBox + Math.round(13 * scaleFactor);
  const maxW = x + w - tx - pad;

  const labelSize = Math.round(15 * scaleFactor);
  const valueSize = Math.round(21 * scaleFactor);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  ctx.font = `600 ${labelSize}px ${fontStack}`;
  ctx.fillStyle = '#94a3b8';
  const cleanLabel = wrapCanvasText(ctx, sanitizePdfText(label), maxW, 1)[0] || label;
  ctx.fillText(cleanLabel, tx, y + h * 0.34);

  ctx.font = `700 ${valueSize}px ${fontStack}`;
  ctx.fillStyle = '#ffffff';
  const cleanValue = wrapCanvasText(ctx, sanitizePdfText(value), maxW, 1)[0] || value;
  ctx.fillText(cleanValue, tx, y + h * 0.68);
}

/**
 * Draws the signature luminous Sapphire-Blue Price Showcase Card (matching the user's reference!).
 */
function drawSapphirePriceCard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  includePrice: boolean,
  priceText: string,
  subBadgeText: string,
  rightHeadline: string,
  rightAccent: string,
  fontStack: string
): void {
  ctx.save();
  ctx.shadowColor = 'rgba(29, 78, 216, 0.38)';
  ctx.shadowBlur = 28;
  const grad = ctx.createLinearGradient(x, y, x + w, y + h);
  grad.addColorStop(0, '#0b2d70');
  grad.addColorStop(0.5, '#1246a8');
  grad.addColorStop(1, '#071c48');
  traceRoundedRect(ctx, x, y, w, h, 24);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();

  // Subtle luminous top edge highlight
  traceRoundedRect(ctx, x, y, w, h, 24);
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.36)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const splitX = x + Math.round(w * 0.6);

  // Left: Massive Radiant Gold Price + Verified Emerald Note
  const leftPad = 30;
  const formatted = includePrice ? priceText : 'Consulte valor';
  const hasRealPrefix = includePrice && formatted.startsWith('R$');
  const priceNumber = hasRealPrefix ? formatted.replace(/^R\$\s*/, '') : formatted;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  const priceY = y + h * 0.42;
  const maxPriceW = splitX - x - leftPad - 20;

  if (hasRealPrefix) {
    ctx.font = `700 32px ${fontStack}`;
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText('R$', x + leftPad, priceY + 4);
    const rsW = ctx.measureText('R$ ').width;

    let numSize = priceNumber.length > 10 ? 52 : 62;
    ctx.font = `900 ${numSize}px ${fontStack}`;
    while (numSize > 34 && ctx.measureText(priceNumber).width > maxPriceW - rsW) {
      numSize -= 2;
      ctx.font = `900 ${numSize}px ${fontStack}`;
    }

    const goldGrad = ctx.createLinearGradient(x + leftPad, priceY - 30, x + leftPad, priceY + 30);
    goldGrad.addColorStop(0, '#fef08a');
    goldGrad.addColorStop(0.55, '#fbbf24');
    goldGrad.addColorStop(1, '#f59e0b');
    ctx.fillStyle = goldGrad;
    ctx.fillText(priceNumber, x + leftPad + rsW, priceY);
  } else {
    ctx.font = `900 44px ${fontStack}`;
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(wrapCanvasText(ctx, formatted, maxPriceW, 1)[0] || formatted, x + leftPad, priceY);
  }

  // Verified emerald shield + quiet trust note below price
  const badgeY = y + h * 0.77;
  const badgeIconSize = 24;
  drawCanvasIcon(ctx, 'shieldCheck', x + leftPad, badgeY - badgeIconSize / 2, badgeIconSize, '#34d399');
  ctx.font = `600 20px ${fontStack}`;
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText(
    wrapCanvasText(ctx, subBadgeText, maxPriceW - 34, 1)[0] || subBadgeText,
    x + leftPad + 32,
    badgeY + 1
  );

  // Hairline vertical glass divider
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(splitX, y + 22);
  ctx.lineTo(splitX, y + h - 22);
  ctx.stroke();

  // Right: Clean Trust / Dealership Callout
  const rx = splitX + (x + w - splitX) / 2;
  const rMaxW = x + w - splitX - 34;
  ctx.textAlign = 'center';
  ctx.font = `700 22px ${fontStack}`;
  ctx.fillStyle = '#f8fafc';
  const rLines = wrapCanvasText(ctx, rightHeadline, rMaxW, 2);
  if (rLines.length <= 1) {
    ctx.fillText(rLines[0] || rightHeadline, rx, y + h * 0.36);
  } else {
    ctx.fillText(rLines[0], rx, y + h * 0.28);
    ctx.fillText(rLines[1], rx, y + h * 0.48);
  }

  ctx.font = `800 23px ${fontStack}`;
  ctx.fillStyle = '#fbbf24';
  ctx.fillText(wrapCanvasText(ctx, rightAccent, rMaxW, 1)[0] || rightAccent, rx, y + h * 0.74);
}

/**
 * Draws the signature vibrant Emerald-Green WhatsApp Pill CTA + optional crisp QR Code card.
 */
function drawEmeraldWhatsappCta(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  phoneText: string,
  subline: string,
  waQrImg: HTMLImageElement | null,
  fontStack: string
): void {
  const qrGap = 18;
  const qrBox = waQrImg ? h : 0;
  const pillW = waQrImg ? w - qrBox - qrGap : w;

  ctx.save();
  ctx.shadowColor = 'rgba(34, 197, 94, 0.4)';
  ctx.shadowBlur = 28;
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, '#27d968');
  grad.addColorStop(0.55, '#19b252');
  grad.addColorStop(1, '#11873f');
  traceRoundedRect(ctx, x, y, pillW, h, Math.min(28, h * 0.34));
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();

  // Crisp subtle top inner highlight
  traceRoundedRect(ctx, x, y, pillW, h, Math.min(28, h * 0.34));
  ctx.strokeStyle = 'rgba(187, 247, 208, 0.48)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const iconR = Math.round(h * 0.29);
  const iconCx = x + Math.round(h * 0.54);
  const iconCy = y + h / 2;
  drawWhatsappGlyph(ctx, iconCx, iconCy, iconR);

  const tx = iconCx + iconR + 24;
  const chevronPad = 48;
  const maxTextW = x + pillW - tx - chevronPad;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${Math.round(h * 0.34)}px ${fontStack}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(
    wrapCanvasText(ctx, phoneText, maxTextW, 1)[0] || phoneText,
    tx,
    y + h * 0.38
  );

  ctx.font = `600 ${Math.round(h * 0.19)}px ${fontStack}`;
  ctx.fillStyle = 'rgba(240, 253, 244, 0.92)';
  ctx.fillText(
    wrapCanvasText(ctx, subline, maxTextW, 1)[0] || subline,
    tx,
    y + h * 0.72
  );

  // Subtle right chevron affordance (>)
  const chevX = x + pillW - 28;
  const chevY = y + h / 2;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(chevX - 10, chevY - 14);
  ctx.lineTo(chevX + 4, chevY);
  ctx.lineTo(chevX - 10, chevY + 14);
  ctx.stroke();

  // Optional clean white rounded QR card on the right
  if (waQrImg) {
    const qx = x + pillW + qrGap;
    traceRoundedRect(ctx, qx, y, qrBox, qrBox, 18);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    const inset = 10;
    ctx.drawImage(waQrImg, qx + inset, y + inset, qrBox - inset * 2, qrBox - inset * 2);
  }
}

/**
 * Draws the clean bottom trust strip + subtle sleek gold diagonal corner stripes.
 */
function drawCleanTrustFooter(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  padX: number,
  footerH: number,
  fontStack: string
): void {
  const topY = H - footerH;
  ctx.fillStyle = 'rgba(148, 163, 184, 0.16)';
  ctx.fillRect(padX, topY, W - padX * 2, 1.5);

  const midY = topY + footerH * 0.54;
  const items: Array<{ icon: DatasheetIconName; text: string }> = [
    { icon: 'shieldCheck', text: 'Negociação Segura' },
    { icon: 'handshake', text: 'Contato Direto' },
    { icon: 'mapPin', text: 'Todo o Brasil' },
  ];

  const usableW = W - padX * 2 - 90;
  const colW = usableW / items.length;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `600 19px ${fontStack}`;

  items.forEach((item, idx) => {
    const cx = padX + idx * colW;
    if (idx > 0) {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.25)';
      ctx.fillRect(cx - 14, midY - 12, 1.5, 24);
    }
    drawCanvasIcon(ctx, item.icon, cx, midY - 12, 24, '#e2e8f0');
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(item.text, cx + 32, midY + 1);
  });

  // Subtle sleek gold diagonal accent bars bottom-right
  const accentH = Math.round(footerH * 0.56);
  const ay = H - accentH;
  const g = ctx.createLinearGradient(W - 110, ay, W, H);
  g.addColorStop(0, '#fbbf24');
  g.addColorStop(1, '#d97706');
  ctx.fillStyle = g;

  ctx.beginPath();
  ctx.moveTo(W - 96, H);
  ctx.lineTo(W - 68, ay);
  ctx.lineTo(W - 30, ay);
  ctx.lineTo(W - 58, H);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(W - 44, H);
  ctx.lineTo(W - 16, ay);
  ctx.lineTo(W - 2, ay);
  ctx.lineTo(W - 30, H);
  ctx.closePath();
  ctx.fill();
}

/**
 * Renders the refined, mobile-first Ficha Técnica onto a high-DPI HTMLCanvasElement
 * tailored cleanly for 9:16 Stories, 4:5 Feed, 1:1 Square, or A4 HD.
 * - Real 3D studio brand logo PNG (no hand-drawn canvas truck)
 * - Clean dark frosted-glass spec cards (ZERO yellow borders, ZERO underlines)
 * - Luminous sapphire-blue price card + signature green WhatsApp CTA pill
 */
export async function renderTruckDatasheetCanvas(
  truck: TruckItem,
  siteSettings: { phone: string; email: string },
  options: TruckDatasheetOptions,
  sizeId: DatasheetImageSizeId,
  resolutionId: DatasheetImageResolutionId = 'hd',
  customScaleOverride?: number
): Promise<{ canvas: HTMLCanvasElement; model: TruckDatasheetModel; width: number; height: number }> {
  if (options.layoutStyle === 'vitrine') {
    const { renderUniversalAdCanvas } = await import('./universalAdPoster');
    return renderUniversalAdCanvas(
      truck,
      siteSettings,
      options,
      sizeId,
      resolutionId,
      customScaleOverride
    );
  }
  if (options.layoutStyle === 'oportunidade3d') {
    const { renderOportunidade3DAdCanvas } = await import('./universalAdPoster');
    return renderOportunidade3DAdCanvas(
      truck,
      siteSettings,
      options,
      sizeId,
      resolutionId,
      customScaleOverride
    );
  }

  const model = buildTruckDatasheetModel(truck, siteSettings, options);
  const priceSummary = formatDatasheetPriceSummary(truck);
  const includePrice = options.includePrice !== false;
  const includeGallery = options.includeGallery !== false;
  const includeWhatsappQr = options.includeWhatsappQr === true && Boolean(model.whatsappContactUrl);
  const fontStack = resolveCanvasFontStack(model.typography.fontFamily);

  const preset = getDatasheetImageSizePreset(sizeId);
  const resScale = customScaleOverride ?? (DATASHEET_IMAGE_RESOLUTIONS[resolutionId]?.scale ?? 1);
  const W = preset.width;
  const H = preset.height;
  const outW = Math.max(180, Math.round(W * resScale));
  const outH = Math.max(180, Math.round(H * resScale));
  const isFastPreview = typeof customScaleOverride === 'number' && customScaleOverride < 0.7;

  const candidateUrls = includeGallery
    ? [...(model.primaryPhoto ? [model.primaryPhoto] : []), ...model.galleryPhotos].slice(0, 5)
    : model.primaryPhoto
      ? [model.primaryPhoto]
      : [];

  const slotAspects: number[] =
    sizeId === 'stories_9_16'
      ? [1000 / 590, 1.4, 1.4, 1.4, 1.4]
      : sizeId === 'feed_4_5'
        ? [1008 / 445, 1.45, 1.45, 1.45, 1.45]
        : sizeId === 'quadrado_1_1'
          ? candidateUrls.length <= 1
            ? [1012 / 438]
            : [678 / 438, 1.55, 1.55]
          : candidateUrls.length === 1
            ? [1156 / 450]
            : [680 / 450, 232 / 218, 232 / 218, 232 / 218, 232 / 218];

  const [logoImg, waQrDataUrl, enhancedPhotoUrls] = await Promise.all([
    loadOfficialBrandLogoImage(),
    includeWhatsappQr && model.whatsappContactUrl
      ? generateTruckQrCodeDataUrl(model.whatsappContactUrl, isFastPreview ? 180 : 320)
      : Promise.resolve(null),
    Promise.all(
      candidateUrls.map((url, idx) =>
        loadEnhancedOfertaPhotoDataUrl(url, slotAspects[idx] || 1.45, idx === 0, 7000, {
          accentGoldRim: idx === 1 && (sizeId === 'stories_9_16' || sizeId === 'feed_4_5'),
          maxWidthOverride: isFastPreview ? (idx === 0 ? 780 : 360) : undefined,
        })
      )
    ),
  ]);

  const [waQrImg, loadedPhotoImgs] = await Promise.all([
    waQrDataUrl ? loadHtmlImage(waQrDataUrl) : Promise.resolve(null),
    Promise.all(enhancedPhotoUrls.map((u) => (u ? loadHtmlImage(u) : Promise.resolve(null)))),
  ]);

  const validPhotos = loadedPhotoImgs.filter((img): img is HTMLImageElement => Boolean(img));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    releaseCanvasMemory(canvas);
    throw new Error('Não foi possível inicializar o motor de imagem no navegador.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.scale(resScale, resScale);

  // 1. Deep Midnight Automotive Navy Studio Backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#030b1d');
  bg.addColorStop(0.28, '#071a3f');
  bg.addColorStop(0.65, '#041028');
  bg.addColorStop(1, '#020816');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  drawRadialGlow(ctx, W * 0.2, H * 0.08, W * 0.42, 'rgba(37, 99, 235, 0.36)');
  drawRadialGlow(ctx, W * 0.85, H * 0.14, W * 0.36, 'rgba(29, 78, 216, 0.26)');
  drawRadialGlow(ctx, W * 0.5, H * 0.52, W * 0.55, 'rgba(29, 78, 216, 0.18)');
  drawRadialGlow(ctx, W * 0.5, H * 0.85, W * 0.48, 'rgba(16, 185, 129, 0.12)');

  const smartTitle = buildSmartVehicleTitleParts({
    marca: truck.marca,
    modelo: truck.modelo,
    titulo: model.vehicleTitle,
    tracao: truck.tracao,
    ano_fabricacao: truck.ano_fabricacao,
    ano_modelo: truck.ano_modelo,
  });
  const vehicleTitleClean = sanitizePdfText(smartTitle.modelTitle);
  const yearLine = sanitizePdfText(smartTitle.yearLabel) || 'Consultar ano';

  const kmText =
    truck.quilometragem && truck.quilometragem > 0
      ? `${truck.quilometragem.toLocaleString('pt-BR')} km`
      : null;

  const quietMetaLine = [
    truck.tracao ? `Tração ${truck.tracao}` : null,
    truck.combustivel || 'Diesel',
    kmText,
    sanitizePdfText(model.sellerDisplayLocation),
  ]
    .filter(Boolean)
    .join('  ·  ');

  const statusTagText =
    model.statusLabel === 'VENDIDO'
      ? 'VENDIDO'
      : model.statusLabel === 'RESERVADO'
        ? 'RESERVADO'
        : 'PRONTO PARA RODAR';

  const priceSubBadge =
    includePrice && priceSummary.savingsText
      ? sanitizePdfText(priceSummary.savingsText)
      : 'Procedência verificada';

  const hasSellerName =
    Boolean(model.sellerDisplayName) && model.sellerDisplayName !== 'Anunciante Independente';
  const priceRightHeadline = hasSellerName
    ? sanitizePdfText(model.sellerDisplayName)
    : 'Qualidade e confiança';
  const priceRightAccent = hasSellerName
    ? sanitizePdfText(model.sellerDisplayLocation)
    : 'em cada negociação!';

  const phoneText = sanitizePdfText(model.sellerDisplayPhone);
  const waSubline = hasSellerName
    ? `Chame no WhatsApp · ${sanitizePdfText(model.sellerDisplayName)}`
    : 'Chame no WhatsApp e agende sua visita';

  const hasNotes = Boolean(options.customNotes && options.customNotes.trim());
  const fullDesc = hasNotes
    ? `${sanitizePdfText(model.vehicleDescription)} · Obs.: ${sanitizePdfText(options.customNotes)}`
    : sanitizePdfText(model.vehicleDescription);
  const photoCounter = validPhotos.length > 1 ? `${validPhotos.length} fotos` : null;

  // ============================================================================
  // LAYOUT 1: STORIES / STATUS MOBILE (9:16 — 1080 x 1920)
  // ============================================================================
  if (sizeId === 'stories_9_16') {
    const padX = 40;
    const contentW = W - padX * 2;
    const headerH = 166;

    drawModernMasthead(ctx, logoImg, W, headerH, padX, options.customHeaderTitle, 'do Brasil!', fontStack, false);

    // Dominant Hero Photo + Clean 3-4 Thumbnail Strip
    const hasThumbs = validPhotos.length > 1;
    const heroY = headerH + 22;
    const heroH = hasThumbs ? 560 : 710;
    drawPhotoFrame(ctx, validPhotos[0] || null, padX, heroY, contentW, heroH, 24, true, statusTagText, photoCounter, fontStack);

    let cursorY = heroY + heroH + 18;
    if (hasThumbs) {
      const thumbs = validPhotos.slice(1, 5);
      const tGap = 14;
      const tW = (contentW - tGap * (thumbs.length - 1)) / thumbs.length;
      const tH = 166;
      thumbs.forEach((img, idx) => {
        drawPhotoFrame(ctx, img, padX + idx * (tW + tGap), cursorY, tW, tH, 16, false, statusTagText, null, fontStack);
      });
      cursorY += tH + 26;
    } else {
      cursorY += 12;
    }

    // Clean, Confident Vehicle Title + Realistic Brand Emblem + Year + Quiet Metadata
    const badgeR916 = 46;
    const badgeCx916 = padX + badgeR916 + 2;
    drawTruckBrandEmblemBadge(
      ctx,
      badgeCx916,
      cursorY + badgeR916,
      badgeR916,
      smartTitle.brandKey,
      truck.marca || '',
      'dark'
    );
    const titleX916 = padX + badgeR916 * 2 + 22;
    const titleW916 = contentW - (badgeR916 * 2 + 22);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `800 44px ${fontStack}`;
    ctx.fillStyle = '#ffffff';
    const titleLines = wrapCanvasText(ctx, vehicleTitleClean, titleW916, 2);
    titleLines.forEach((line, i) => {
      ctx.fillText(line, titleX916, cursorY + i * 50);
    });
    const afterTitleY = Math.max(cursorY + badgeR916 * 2 + 8, cursorY + titleLines.length * 50 + 8);

    ctx.font = `800 32px ${fontStack}`;
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(yearLine, titleLines.length === 1 ? titleX916 : padX, titleLines.length === 1 ? cursorY + 56 : afterTitleY);
    cursorY = titleLines.length === 1 ? Math.max(afterTitleY, cursorY + 102) : afterTitleY + 42;

    ctx.font = `500 22px ${fontStack}`;
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(wrapCanvasText(ctx, quietMetaLine, contentW, 1)[0] || quietMetaLine, padX, cursorY);
    cursorY += 42;

    // 2x3 Clean Frosted-Glass Spec Grid (6 key specs — big, calm, ZERO underlines!)
    const specCols = 2;
    const sGapX = 16;
    const sGapY = 14;
    const sW = (contentW - sGapX) / specCols;
    const sH = 88;
    model.ofertaSpecItems.slice(0, 6).forEach((item, idx) => {
      const col = idx % specCols;
      const row = Math.floor(idx / specCols);
      drawGlassSpecCard(
        ctx,
        padX + col * (sW + sGapX),
        cursorY + row * (sH + sGapY),
        sW,
        sH,
        item.icon,
        item.label,
        item.value,
        fontStack,
        1.08
      );
    });
    cursorY += 3 * (sH + sGapY) + 12;

    // Bottom Anchors: Price Card + Signature Green WhatsApp CTA + Clean Footer
    const footerH = 74;
    const waH = 128;
    const waY = H - footerH - waH - 22;
    const priceH = 152;
    const priceY = waY - priceH - 20;

    // Subtle dark-glass description card if room exists between specs and price
    const descAvail = priceY - cursorY - 16;
    if (descAvail >= 82 && fullDesc) {
      const descH = Math.min(110, descAvail);
      traceRoundedRect(ctx, padX, cursorY, contentW, descH, 18);
      ctx.fillStyle = 'rgba(13, 30, 66, 0.72)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = `600 20px ${fontStack}`;
      ctx.fillStyle = '#e2e8f0';
      const maxD = descH >= 96 ? 2 : 1;
      const dLines = wrapCanvasText(ctx, fullDesc, contentW - 40, maxD);
      dLines.forEach((line, i) => {
        ctx.fillText(line, padX + 20, cursorY + 20 + i * 30);
      });
    }

    drawSapphirePriceCard(
      ctx,
      padX,
      priceY,
      contentW,
      priceH,
      includePrice,
      sanitizePdfText(priceSummary.priceText),
      priceSubBadge,
      priceRightHeadline,
      priceRightAccent,
      fontStack
    );

    drawEmeraldWhatsappCta(ctx, padX, waY, contentW, waH, phoneText, waSubline, waQrImg, fontStack);
    drawCleanTrustFooter(ctx, W, H, padX, footerH, fontStack);
  }
  // ============================================================================
  // LAYOUT 2: FEED VERTICAL MOBILE (4:5 — 1080 x 1350)
  // ============================================================================
  else if (sizeId === 'feed_4_5') {
    const padX = 36;
    const contentW = W - padX * 2;
    const headerH = 136;

    drawModernMasthead(ctx, logoImg, W, headerH, padX, options.customHeaderTitle, 'do Brasil!', fontStack, true);

    // Photo showcase: Big Hero + optional 3-photo strip
    const hasThumbs = validPhotos.length > 1;
    const heroY = headerH + 18;
    const heroH = hasThumbs ? 396 : 515;
    drawPhotoFrame(ctx, validPhotos[0] || null, padX, heroY, contentW, heroH, 22, true, statusTagText, photoCounter, fontStack);

    let cursorY = heroY + heroH + 14;
    if (hasThumbs) {
      const thumbs = validPhotos.slice(1, 4);
      const tGap = 12;
      const tW = (contentW - tGap * (thumbs.length - 1)) / thumbs.length;
      const tH = 124;
      thumbs.forEach((img, idx) => {
        drawPhotoFrame(ctx, img, padX + idx * (tW + tGap), cursorY, tW, tH, 14, false, statusTagText, null, fontStack);
      });
      cursorY += tH + 18;
    } else {
      cursorY += 10;
    }

    // Realistic 3D Brand Emblem + Clean Model Title + Year + Location inline
    const badgeR45 = 36;
    drawTruckBrandEmblemBadge(
      ctx,
      padX + badgeR45,
      cursorY + 38,
      badgeR45,
      smartTitle.brandKey,
      truck.marca || '',
      'dark'
    );
    const titleX45 = padX + badgeR45 * 2 + 18;
    const titleW45 = contentW - (badgeR45 * 2 + 18);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `800 38px ${fontStack}`;
    ctx.fillStyle = '#ffffff';
    const titleLine = wrapCanvasText(ctx, vehicleTitleClean, titleW45, 1)[0] || vehicleTitleClean;
    ctx.fillText(titleLine, titleX45, cursorY);
    cursorY += 46;

    ctx.font = `700 23px ${fontStack}`;
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(yearLine, titleX45, cursorY);
    const yW = ctx.measureText(`${yearLine}   `).width;
    ctx.font = `500 20px ${fontStack}`;
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(
      wrapCanvasText(ctx, `·  ${quietMetaLine}`, titleW45 - yW, 1)[0] || quietMetaLine,
      titleX45 + yW,
      cursorY + 3
    );
    cursorY += 38;

    // 3x2 Clean Glass Spec Grid (6 specs — zero underlines!)
    const sGapX = 12;
    const sGapY = 12;
    const sW = (contentW - sGapX * 2) / 3;
    const sH = 74;
    model.ofertaSpecItems.slice(0, 6).forEach((item, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      drawGlassSpecCard(
        ctx,
        padX + col * (sW + sGapX),
        cursorY + row * (sH + sGapY),
        sW,
        sH,
        item.icon,
        item.label,
        item.value,
        fontStack,
        0.9
      );
    });

    // Bottom Anchors: Price Card + Green WhatsApp Pill + Footer
    const footerH = 62;
    const waH = 108;
    const waY = H - footerH - waH - 16;
    const priceH = 132;
    const priceY = waY - priceH - 14;

    drawSapphirePriceCard(
      ctx,
      padX,
      priceY,
      contentW,
      priceH,
      includePrice,
      sanitizePdfText(priceSummary.priceText),
      priceSubBadge,
      priceRightHeadline,
      priceRightAccent,
      fontStack
    );

    drawEmeraldWhatsappCta(ctx, padX, waY, contentW, waH, phoneText, waSubline, waQrImg, fontStack);
    drawCleanTrustFooter(ctx, W, H, padX, footerH, fontStack);
  }
  // ============================================================================
  // LAYOUT 3: QUADRADO WHATSAPP / GRUPOS (1:1 — 1080 x 1080)
  // ============================================================================
  else if (sizeId === 'quadrado_1_1') {
    const padX = 34;
    const contentW = W - padX * 2;
    const headerH = 108;

    drawModernMasthead(ctx, logoImg, W, headerH, padX, options.customHeaderTitle, 'do Brasil!', fontStack, true);

    // Dominant Hero Photo (+ optional 2 side photos if gallery enabled)
    const photoY = headerH + 12;
    const photoH = 438;
    if (validPhotos.length <= 1) {
      drawPhotoFrame(ctx, validPhotos[0] || null, padX, photoY, contentW, photoH, 20, true, statusTagText, photoCounter, fontStack);
    } else {
      const gap = 12;
      const heroW = Math.round(contentW * 0.67);
      const sideX = padX + heroW + gap;
      const sideW = contentW - heroW - gap;
      drawPhotoFrame(ctx, validPhotos[0], padX, photoY, heroW, photoH, 20, true, statusTagText, photoCounter, fontStack);

      const extras = validPhotos.slice(1, 3);
      if (extras.length === 1) {
        drawPhotoFrame(ctx, extras[0], sideX, photoY, sideW, photoH, 16, false, statusTagText, null, fontStack);
      } else {
        const subH = (photoH - gap) / 2;
        extras.forEach((img, idx) => {
          drawPhotoFrame(ctx, img, sideX, photoY + idx * (subH + gap), sideW, subH, 16, false, statusTagText, null, fontStack);
        });
      }
    }

    // Realistic 3D Brand Emblem + Clean Model Title + Year & Location
    let cursorY = photoY + photoH + 14;
    const badgeR11 = 31;
    drawTruckBrandEmblemBadge(
      ctx,
      padX + badgeR11,
      cursorY + 32,
      badgeR11,
      smartTitle.brandKey,
      truck.marca || '',
      'dark'
    );
    const titleX11 = padX + badgeR11 * 2 + 16;
    const titleW11 = contentW - (badgeR11 * 2 + 16);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `800 34px ${fontStack}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(wrapCanvasText(ctx, vehicleTitleClean, titleW11, 1)[0] || vehicleTitleClean, titleX11, cursorY);
    cursorY += 38;

    ctx.font = `700 21px ${fontStack}`;
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(yearLine, titleX11, cursorY);
    const yW = ctx.measureText(`${yearLine}   `).width;
    ctx.font = `500 18px ${fontStack}`;
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(
      wrapCanvasText(ctx, `·  ${quietMetaLine}`, titleW11 - yW, 1)[0] || quietMetaLine,
      titleX11 + yW,
      cursorY + 2
    );
    cursorY += 32;

    // 4 Clean Horizontal Glass Spec Chips in 1 Sleek Row
    const chipGap = 12;
    const chipW = (contentW - chipGap * 3) / 4;
    const chipH = 68;
    model.ofertaSpecItems.slice(0, 4).forEach((item, idx) => {
      drawGlassSpecCard(
        ctx,
        padX + idx * (chipW + chipGap),
        cursorY,
        chipW,
        chipH,
        item.icon,
        item.label,
        item.value,
        fontStack,
        0.82
      );
    });

    // Bottom Anchors: Price Card + Green WhatsApp Pill + Footer
    const footerH = 48;
    const waH = 96;
    const waY = H - footerH - waH - 10;
    const priceH = 110;
    const priceY = waY - priceH - 10;

    drawSapphirePriceCard(
      ctx,
      padX,
      priceY,
      contentW,
      priceH,
      includePrice,
      sanitizePdfText(priceSummary.priceText),
      priceSubBadge,
      priceRightHeadline,
      priceRightAccent,
      fontStack
    );

    drawEmeraldWhatsappCta(ctx, padX, waY, contentW, waH, phoneText, waSubline, waQrImg, fontStack);
    drawCleanTrustFooter(ctx, W, H, padX, footerH, fontStack);
  }
  // ============================================================================
  // LAYOUT 4: FOLHA A4 VERTICAL HD (1240 x 1754) — FULL 12 SPECS + DESCRIPTION
  // ============================================================================
  else {
    const padX = 48;
    const contentW = W - padX * 2;
    const headerH = 162;

    drawModernMasthead(ctx, logoImg, W, headerH, padX, options.customHeaderTitle, 'do Brasil!', fontStack, false);

    // Title + Realistic Brand Emblem + Sapphire Price Card side-by-side
    const bandY = headerH + 22;
    const bandH = 114;
    const priceCardW = 472;
    const badgeRA4 = 44;
    drawTruckBrandEmblemBadge(
      ctx,
      padX + badgeRA4,
      bandY + bandH / 2,
      badgeRA4,
      smartTitle.brandKey,
      truck.marca || '',
      'dark'
    );
    const titleXA4 = padX + badgeRA4 * 2 + 20;
    const titleMaxW = contentW - priceCardW - 24 - (badgeRA4 * 2 + 20);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `800 35px ${fontStack}`;
    ctx.fillStyle = '#ffffff';
    const tLines = wrapCanvasText(ctx, vehicleTitleClean, titleMaxW, 2);
    tLines.forEach((line, i) => {
      ctx.fillText(line, titleXA4, bandY + (tLines.length === 1 ? 14 : 4) + i * 42);
    });
    ctx.font = `700 22px ${fontStack}`;
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(`${yearLine}  ·  ${sanitizePdfText(model.sellerDisplayLocation)}`, titleXA4, bandY + 86);

    // Compact Sapphire Price Card on the right
    const px = padX + contentW - priceCardW;
    ctx.save();
    ctx.shadowColor = 'rgba(29, 78, 216, 0.36)';
    ctx.shadowBlur = 22;
    const pGrad = ctx.createLinearGradient(px, bandY, px + priceCardW, bandY + bandH);
    pGrad.addColorStop(0, '#0b2d70');
    pGrad.addColorStop(0.55, '#1346a8');
    pGrad.addColorStop(1, '#071c48');
    traceRoundedRect(ctx, px, bandY, priceCardW, bandH, 20);
    ctx.fillStyle = pGrad;
    ctx.fill();
    ctx.restore();
    traceRoundedRect(ctx, px, bandY, priceCardW, bandH, 20);
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.36)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 16px ${fontStack}`;
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(
      includePrice ? 'VALOR DO INVESTIMENTO' : 'CONDIÇÃO COMERCIAL',
      px + priceCardW / 2,
      bandY + 26
    );
    ctx.font = `900 44px ${fontStack}`;
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(
      includePrice ? sanitizePdfText(priceSummary.priceText) : 'Consulte valor',
      px + priceCardW / 2,
      bandY + 68
    );
    ctx.font = `600 15px ${fontStack}`;
    ctx.fillStyle = '#34d399';
    ctx.fillText(priceSubBadge, px + priceCardW / 2, bandY + 98);

    // 1 + 4 Bento Photo Showcase
    const photoY = bandY + bandH + 22;
    const photoH = 426;
    if (validPhotos.length <= 1) {
      drawPhotoFrame(ctx, validPhotos[0] || null, padX, photoY, contentW, photoH, 22, true, statusTagText, photoCounter, fontStack);
    } else {
      const gap = 14;
      const heroW = Math.round(contentW * 0.59);
      const rightX = padX + heroW + gap;
      const rightW = contentW - heroW - gap;
      drawPhotoFrame(ctx, validPhotos[0], padX, photoY, heroW, photoH, 22, true, statusTagText, photoCounter, fontStack);

      const extras = validPhotos.slice(1, 5);
      if (extras.length === 1) {
        drawPhotoFrame(ctx, extras[0], rightX, photoY, rightW, photoH, 16, false, statusTagText, null, fontStack);
      } else if (extras.length === 2) {
        const subH = (photoH - gap) / 2;
        extras.forEach((img, idx) => {
          drawPhotoFrame(ctx, img, rightX, photoY + idx * (subH + gap), rightW, subH, 16, false, statusTagText, null, fontStack);
        });
      } else if (extras.length === 3) {
        const subH = (photoH - gap) / 2;
        const cellW = (rightW - gap) / 2;
        drawPhotoFrame(ctx, extras[0], rightX, photoY, rightW, subH, 16, false, statusTagText, null, fontStack);
        drawPhotoFrame(ctx, extras[1], rightX, photoY + subH + gap, cellW, subH, 14, false, statusTagText, null, fontStack);
        drawPhotoFrame(ctx, extras[2], rightX + cellW + gap, photoY + subH + gap, cellW, subH, 14, false, statusTagText, null, fontStack);
      } else {
        const subH = (photoH - gap) / 2;
        const cellW = (rightW - gap) / 2;
        extras.forEach((img, idx) => {
          const r = Math.floor(idx / 2);
          const c = idx % 2;
          drawPhotoFrame(ctx, img, rightX + c * (cellW + gap), photoY + r * (subH + gap), cellW, subH, 14, false, statusTagText, null, fontStack);
        });
      }
    }

    // Section Label (clean typography, no yellow bars)
    const specTitleY = photoY + photoH + 26;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `800 22px ${fontStack}`;
    ctx.fillStyle = '#f8fafc';
    ctx.fillText('Especificações Técnicas', padX, specTitleY);

    // 3x4 Frosted-Glass Spec Cards (all 12 specs — ZERO yellow borders, ZERO underlines!)
    const specTopY = specTitleY + 26;
    const sGapX = 16;
    const sGapY = 14;
    const sW = (contentW - sGapX * 2) / 3;
    const sH = 84;
    model.ofertaSpecItems.slice(0, 12).forEach((item, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      drawGlassSpecCard(
        ctx,
        padX + col * (sW + sGapX),
        specTopY + row * (sH + sGapY),
        sW,
        sH,
        item.icon,
        item.label,
        item.value,
        fontStack,
        0.96
      );
    });

    // Clean Dark-Glass Advertiser Description Card
    const descY = specTopY + 4 * (sH + sGapY) + 14;
    const footerH = 74;
    const waH = 126;
    const waY = H - footerH - waH - 22;
    const descH = Math.max(118, waY - descY - 22);

    traceRoundedRect(ctx, padX, descY, contentW, descH, 20);
    ctx.fillStyle = 'rgba(13, 30, 66, 0.8)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `700 18px ${fontStack}`;
    ctx.fillStyle = '#38bdf8';
    ctx.fillText('Descrição do Anunciante', padX + 24, descY + 18);

    ctx.font = `500 21px ${fontStack}`;
    ctx.fillStyle = '#e2e8f0';
    const maxDescLines = Math.max(2, Math.floor((descH - 58) / 29));
    wrapCanvasText(ctx, fullDesc, contentW - 48, maxDescLines).forEach((line, i) => {
      ctx.fillText(line, padX + 24, descY + 50 + i * 29);
    });

    drawEmeraldWhatsappCta(ctx, padX, waY, contentW, waH, phoneText, waSubline, waQrImg, fontStack);
    drawCleanTrustFooter(ctx, W, H, padX, footerH, fontStack);
  }

  return { canvas, model, width: outW, height: outH };
}

/**
 * Renders a fast, pixel-exact live preview JPEG data URL for the modal so what
 * the user sees on screen is 100% identical to the exported PNG / JPG / PDF file.
 */
export async function renderTruckDatasheetPreviewDataUrl(
  truck: TruckItem,
  siteSettings: { phone: string; email: string },
  options: TruckDatasheetOptions,
  sizeId: DatasheetImageSizeId
): Promise<string | null> {
  if (typeof document === 'undefined') return null;
  const preset = getDatasheetImageSizePreset(sizeId);
  const previewScale = Math.min(0.56, 600 / preset.width);
  const { canvas } = await renderTruckDatasheetCanvas(
    truck,
    siteSettings,
    options,
    sizeId,
    'hd',
    previewScale
  );
  try {
    return canvas.toDataURL('image/jpeg', 0.9);
  } finally {
    releaseCanvasMemory(canvas);
  }
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/**
 * Generates and downloads the Ficha Técnica as a crisp PNG or JPG image at the chosen mobile/A4 size.
 */
export async function generateTruckDatasheetImage(
  truck: TruckItem,
  siteSettings: { phone: string; email: string },
  options: TruckDatasheetOptions,
  sizeId: DatasheetImageSizeId,
  resolutionId: DatasheetImageResolutionId = 'hd',
  format: 'image_png' | 'image_jpg' = 'image_png'
): Promise<string> {
  const { canvas, model } = await renderTruckDatasheetCanvas(
    truck,
    siteSettings,
    options,
    sizeId,
    resolutionId
  );
  const baseFilename =
    options.layoutStyle === 'vitrine'
      ? model.filename.replace(/^ficha-tecnica-/, 'anuncio-visual-')
      : model.filename;
  const filename = buildDatasheetAssetFilename(baseFilename, format, sizeId);
  const mimeType = format === 'image_jpg' ? 'image/jpeg' : 'image/png';
  const quality = format === 'image_jpg' ? 0.93 : undefined;

  try {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((result) => resolve(result), mimeType, quality)
    );
    if (!blob) {
      throw new Error('Não foi possível exportar a imagem da ficha técnica.');
    }
    triggerBlobDownload(blob, filename);
    return filename;
  } finally {
    releaseCanvasMemory(canvas);
  }
}

/**
 * Generates and downloads a mobile-proportioned full-bleed PDF matching the selected aspect ratio
 * (9:16 Stories, 4:5 Feed, 1:1 Square, or A4 HD) so it opens fullscreen on smartphones cleanly.
 */
export async function generateTruckDatasheetMobilePdf(
  truck: TruckItem,
  siteSettings: { phone: string; email: string },
  options: TruckDatasheetOptions,
  sizeId: DatasheetImageSizeId,
  resolutionId: DatasheetImageResolutionId = 'hd'
): Promise<string> {
  const { canvas, model } = await renderTruckDatasheetCanvas(
    truck,
    siteSettings,
    options,
    sizeId,
    resolutionId
  );
  const baseFilename =
    options.layoutStyle === 'vitrine'
      ? model.filename.replace(/^ficha-tecnica-/, 'anuncio-visual-')
      : model.filename;
  const filename = buildDatasheetAssetFilename(baseFilename, 'pdf_mobile', sizeId);

  try {
    const { jsPDF } = await import('jspdf');
    const preset = getDatasheetImageSizePreset(sizeId);
    const pageW = 140;
    const pageH = Math.round((preset.height / preset.width) * pageW * 10) / 10;

    const doc = new jsPDF({
      orientation: pageH >= pageW ? 'portrait' : 'landscape',
      unit: 'mm',
      format: [pageW, pageH],
      compress: true,
    });

    const dataUrl = canvas.toDataURL('image/jpeg', 0.94);
    doc.addImage(dataUrl, 'JPEG', 0, 0, pageW, pageH);
    doc.save(filename);
    return filename;
  } finally {
    releaseCanvasMemory(canvas);
  }
}
