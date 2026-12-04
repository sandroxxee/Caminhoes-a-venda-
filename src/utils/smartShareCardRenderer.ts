import QRCode from 'qrcode';
import {
  SHARE_CARD_ASPECTS,
  ShareCardAspect,
  ShareCardStyle,
  isSpecRedundantWithTitle,
  normalizeForSpecComparison,
} from './smartShare';
import { loadCreativeImage } from './socialCreativeStudio';

export type OportunidadeSpecIconKind = 'calendar' | 'road' | 'truck' | 'pin' | 'check';

export interface LabeledSpecCell {
  label: string;
  value: string;
  icon?: OportunidadeSpecIconKind;
}

export interface ShareCardRenderOptions {
  imageSrc: string;
  extraImageSrcs?: string[];
  aspect: ShareCardAspect;
  style?: ShareCardStyle;
  title: string;
  marca?: string;
  modelo?: string;
  callPhrase?: string;
  yearText?: string;
  priceText: string;
  kmText?: string;
  tracaoText?: string;
  combustivelText?: string;
  cambioText?: string;
  carroceriaText?: string;
  motorText?: string;
  corText?: string;
  availabilityText?: string;
  topRightAttributesText?: string;
  customPhotoBottomLeftLine?: string;
  customLabeledSpecs?: LabeledSpecCell[];
  checkInfoText?: string;
  whatsappHeadlineText?: string;
  whatsappLabelText?: string;
  sealTitleText?: string;
  sealSubtitleText?: string;
  showWatermark?: boolean;
  specsLine: string;
  specItems?: string[];
  locationLine: string;
  quickCaption: string;
  badgeText: string;
  whatsappText: string;
  brandName: string;
  brandLogoSrc?: string;
  listingUrl?: string;
  showPrice: boolean;
  showBadge: boolean;
  showWhatsapp: boolean;
  showQuickCaption: boolean;
  showCallPhrase?: boolean;
  showSpecs?: boolean;
  showLocation?: boolean;
  showQrCode?: boolean;
}

export interface CleanPhotoLayoutPlan {
  width: number;
  height: number;
  photoHeight: number;
  sheetHeight: number;
  isVertical: boolean;
  padX: number;
  topSafeY: number;
  bottomSafeY: number;
  photoFramingMode: 'cover-shifted' | 'vertical-showcase';
  scrimTopY: number;
  heroTitleLines: string[];
  photoBottomLeftLine: string;
  specChips: string[];
  labeledSpecs: LabeledSpecCell[];
  hasFooterRow: boolean;
}

const qrCache = new Map<string, Promise<HTMLImageElement | null>>();

function loadQrImageCached(url: string): Promise<HTMLImageElement | null> {
  const clean = url.trim();
  if (!clean) return Promise.resolve(null);
  const existing = qrCache.get(clean);
  if (existing) return existing;

  const task = QRCode.toDataURL(clean, {
    width: 240,
    margin: 1,
    color: { dark: '#0b5d36', light: '#ffffff' },
  })
    .then((dataUrl) => loadCreativeImage(dataUrl))
    .catch(() => null);

  qrCache.set(clean, task);
  return task;
}

/**
 * Formats a raw Brazilian phone string into "(DD) 9XXXX-XXXX" or "(DD) XXXX-XXXX".
 */
export function formatDisplayPhoneBR(raw: string): string {
  const clean = (raw || '').trim();
  if (!clean) return '';
  let digits = clean.replace(/\D/g, '');
  if (digits.startsWith('55') && digits.length >= 12) {
    digits = digits.slice(2);
  }
  if (digits.length === 11) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return clean;
}

/**
 * Splits a truck title into 2 stacked uppercase hero lines like the reference image:
 * e.g. "Ford Cargo 1119" -> ["FORD CARGO", "1119"]
 * e.g. "Ford CARGO 1119 4x2 - Ano 2014" -> ["FORD CARGO", "1119"]
 * e.g. "Mercedes-Benz Actros 2651 6x4" -> ["MERCEDES-BENZ", "ACTROS 2651"]
 * e.g. "Volvo FH 540 6x4 Globetrotter" -> ["VOLVO FH 540", "GLOBETROTTER"]
 */
export function splitHeroTruckTitle(title: string, marca?: string, modelo?: string): string[] {
  const raw = (title || `${marca || ''} ${modelo || ''}`).trim();
  if (!raw) return ['CAMINHÃO'];

  const cleanedWords = raw
    .replace(/\b[468]x[2468]\b/gi, ' ')
    .replace(/[-–—]?\s*\bano\b\s*((19|20)\d{2}(\/(19|20)\d{2})?)?/gi, ' ')
    .replace(/\b(19|20)\d{2}(\/(19|20)\d{2})?\b/g, ' ')
    .replace(/(^|\s)[-–—](\s|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase()
    .split(' ')
    .filter(Boolean);

  if (cleanedWords.length === 0) {
    return [raw.toUpperCase()];
  }
  if (cleanedWords.length === 1) {
    return [cleanedWords[0]];
  }
  if (cleanedWords.length === 2) {
    return [cleanedWords[0], cleanedWords[1]];
  }
  if (cleanedWords.length === 3) {
    return [`${cleanedWords[0]} ${cleanedWords[1]}`, cleanedWords[2]];
  }

  const splitIdx = cleanedWords[1].length <= 3 ? 3 : 2;
  const line1 = cleanedWords.slice(0, splitIdx).join(' ');
  const line2 = cleanedWords.slice(splitIdx).join(' ');
  return line2 ? [line1, line2] : [line1];
}

/**
 * Builds the bottom-left photo micro-spec string (e.g. "4X2  •  DIESEL") from the truck's data.
 */
export function buildPhotoBottomLeftSpecs(options: {
  title?: string;
  tracaoText?: string;
  combustivelText?: string;
  cambioText?: string;
  specsLine?: string;
  specItems?: string[];
  customPhotoBottomLeftLine?: string;
}): string {
  if (options.customPhotoBottomLeftLine !== undefined) {
    return options.customPhotoBottomLeftLine.trim().toUpperCase();
  }

  const allTokens = [
    options.tracaoText || '',
    ...(options.specsLine || '').split(/[·•|]/),
    ...(options.specItems || []),
    options.title || '',
  ]
    .map((s) => s.trim())
    .filter(Boolean);

  let tracao = (options.tracaoText || '').trim().toUpperCase();
  if (!tracao) {
    for (const tok of allTokens) {
      const m = tok.match(/\b([468]x[2468])\b/i);
      if (m) {
        tracao = m[1].toUpperCase();
        break;
      }
    }
  }

  let fuel = (options.combustivelText || '').trim().toUpperCase();
  if (!fuel) {
    const foundFuel = allTokens.find((t) => /^(diesel|biodiesel|el[eé]trico|gnv)$/i.test(t));
    fuel = foundFuel ? foundFuel.toUpperCase() : 'DIESEL';
  }

  const leftToken = tracao || (options.cambioText || '').trim().toUpperCase();
  return [leftToken, fuel].filter(Boolean).join('   •   ');
}

function inferSpecCategoryLabel(rawValue: string): string {
  const clean = rawValue.trim();
  const norm = normalizeForSpecComparison(clean);

  if (/^\d{4}(\/\d{4})?$/.test(clean)) return 'ANO MODELO';
  if (/\bkm\b/.test(norm) || norm.includes('zero')) return 'QUILOMETRAGEM';
  if (/^[468]x[2468]$/.test(norm)) return 'TRAÇÃO';
  if (
    norm.includes('automatic') ||
    norm.includes('manual') ||
    norm.includes('opticruise') ||
    norm.includes('ishift') ||
    norm.includes('i shift') ||
    norm.includes('powershift')
  ) {
    return 'CÂMBIO';
  }
  if (/\b\d{3,4}\s*cv\b/.test(norm)) return 'MOTOR / POTÊNCIA';
  if (norm.startsWith('cor ')) return 'COR';
  if (norm === 'diesel' || norm.includes('biodiesel') || norm.includes('eletrico')) {
    return 'COMBUSTÍVEL';
  }
  if (/\/[a-z]{2}$/i.test(clean)) return 'LOCALIZAÇÃO';
  return 'CARROCERIA / TIPO';
}

export function inferOportunidadeIconForLabel(label: string): OportunidadeSpecIconKind {
  const norm = normalizeForSpecComparison(label);
  if (norm.includes('ano') || norm.includes('data')) return 'calendar';
  if (norm.includes('km') || norm.includes('quilometragem') || norm.includes('rodado')) return 'road';
  if (norm.includes('local') || norm.includes('cidade') || norm.includes('estado')) return 'pin';
  return 'truck';
}

/**
 * Organizes and deduplicates technical specification chips without repeating words already in `title`.
 */
export function buildOrganizedCleanPhotoSpecs(options: {
  title?: string;
  yearText?: string;
  specsLine: string;
  specItems?: string[];
  locationLine: string;
  showSpecs?: boolean;
  showLocation?: boolean;
}): string[] {
  const title = (options.title || '').trim();
  const seen = new Set<string>();
  const usedCategories = new Set<string>();
  const result: string[] = [];

  const pushUnique = (raw?: string, isLocation = false) => {
    const clean = (raw || '').trim().replace(/\s+/g, ' ');
    if (!clean) return;
    const norm = normalizeForSpecComparison(clean);
    if (!norm || seen.has(norm)) return;

    if (!isLocation && title && isSpecRedundantWithTitle(clean, title)) {
      return;
    }

    const category = isLocation ? 'LOCALIZAÇÃO' : inferSpecCategoryLabel(clean);
    if (
      (category === 'ANO MODELO' ||
        category === 'QUILOMETRAGEM' ||
        category === 'TRAÇÃO' ||
        category === 'CÂMBIO' ||
        category === 'COMBUSTÍVEL' ||
        category === 'LOCALIZAÇÃO') &&
      usedCategories.has(category)
    ) {
      return;
    }

    seen.add(norm);
    usedCategories.add(category);
    result.push(clean);
  };

  if (options.showSpecs !== false) {
    if (options.yearText?.trim()) {
      pushUnique(options.yearText);
    }

    const fromLine = options.specsLine
      .split(/[·•|]/)
      .map((s) => s.trim())
      .filter(Boolean);
    for (const token of fromLine) {
      pushUnique(token);
    }

    for (const item of options.specItems || []) {
      if (
        options.locationLine &&
        normalizeForSpecComparison(item) === normalizeForSpecComparison(options.locationLine)
      ) {
        continue;
      }
      pushUnique(item);
    }
  }

  const hasLocation = options.showLocation !== false && Boolean(options.locationLine?.trim());
  const maxTechChips = hasLocation ? 4 : 5;
  const trimmedTech = result.slice(0, maxTechChips);

  if (hasLocation && options.locationLine?.trim()) {
    const loc = options.locationLine.trim();
    const locNorm = normalizeForSpecComparison(loc);
    if (!trimmedTech.some((c) => normalizeForSpecComparison(c) === locNorm)) {
      trimmedTech.push(loc);
    }
  }

  return trimmedTech;
}

/**
 * Builds the 4-column lower sheet cells for the "Oportunidade Quadrada" model matching Image 2:
 * Col 1: ANO (e.g. "2014/2014", calendar icon)
 * Col 2: QUILOMETRAGEM (e.g. "197.000 km", road icon)
 * Col 3: CARROCERIA (e.g. "Outra" / "Baú Alumínio", vehicle icon)
 * Col 4: LOCALIZAÇÃO (e.g. "São Paulo/SC", map pin icon)
 */
export function buildOportunidadeSpecs(options: {
  yearText?: string;
  kmText?: string;
  carroceriaText?: string;
  locationLine?: string;
}): LabeledSpecCell[] {
  const yearVal =
    (options.yearText || '')
      .trim()
      .replace(/^ano\s+/i, '')
      .trim() || 'Consultar';
  const kmVal = (options.kmText || '').trim() || 'Consultar';
  const bodyVal = (options.carroceriaText || '').trim() || 'Consultar';
  const locVal = (options.locationLine || '').trim() || 'Brasil';

  return [
    { label: 'ANO', value: yearVal, icon: 'calendar' },
    { label: 'QUILOMETRAGEM', value: kmVal, icon: 'road' },
    { label: 'CARROCERIA', value: bodyVal, icon: 'truck' },
    { label: 'LOCALIZAÇÃO', value: locVal, icon: 'pin' },
  ];
}

/**
 * Builds the 3-column lower sheet cells for the "Essencial" model:
 * Strictly focused on: ANO MODELO | CARROCERIA | DISPONÍVEL À VENDA.
 */
export function buildEssentialSpecs(options: {
  yearText?: string;
  carroceriaText?: string;
  availabilityText?: string;
  locationLine?: string;
  showLocation?: boolean;
}): LabeledSpecCell[] {
  const yearVal = (options.yearText || '').trim() || 'Consultar';
  const bodyVal = (options.carroceriaText || '').trim() || 'Consultar';
  const availVal =
    (options.availabilityText || '').trim() ||
    (options.showLocation !== false && options.locationLine?.trim()
      ? `Disponível · ${options.locationLine.trim()}`
      : 'Disponível à venda');

  return [
    { label: 'ANO / MODELO', value: yearVal },
    { label: 'CARROCERIA', value: bodyVal },
    { label: 'SITUAÇÃO', value: availVal },
  ];
}

/**
 * Builds the lower sheet technical cells matching the selected reference model:
 * - For 'oportunidade': 4 columns with icons (ANO | QUILOMETRAGEM | CARROCERIA | LOCALIZAÇÃO)
 * - For 'essencial': 3 columns (ANO / MODELO | CARROCERIA | SITUAÇÃO)
 * - For 'teste1' / 'limpo': 3 columns (QUILOMETRAGEM | CARROCERIA / CÂMBIO | LOCALIZAÇÃO)
 */
export function buildLabeledSpecsForTeste1(options: {
  style?: ShareCardStyle;
  title?: string;
  yearText?: string;
  kmText?: string;
  cambioText?: string;
  carroceriaText?: string;
  motorText?: string;
  corText?: string;
  availabilityText?: string;
  customLabeledSpecs?: LabeledSpecCell[];
  specsLine: string;
  specItems?: string[];
  locationLine: string;
  showSpecs?: boolean;
  showLocation?: boolean;
}): LabeledSpecCell[] {
  const maxCols = options.style === 'oportunidade' ? 4 : 3;

  // If user edited or provided custom columns in the modal, honor non-empty cells directly!
  if (options.customLabeledSpecs && options.customLabeledSpecs.length > 0) {
    const validCustom = options.customLabeledSpecs
      .map((c) => {
        const label = (c.label || '').trim();
        const value = (c.value || '').trim();
        return {
          label,
          value,
          icon: c.icon || inferOportunidadeIconForLabel(label),
        };
      })
      .filter((c) => c.label && c.value);
    if (validCustom.length > 0) {
      return validCustom.slice(0, maxCols);
    }
  }

  if (options.style === 'oportunidade') {
    return buildOportunidadeSpecs({
      yearText: options.yearText,
      kmText: options.kmText,
      carroceriaText: options.carroceriaText,
      locationLine: options.locationLine,
    });
  }

  // If style is 'essencial', return the focused Ano + Carroceria + Disponível à Venda columns
  if (options.style === 'essencial') {
    return buildEssentialSpecs({
      yearText: options.yearText,
      carroceriaText: options.carroceriaText,
      availabilityText: options.availabilityText,
      locationLine: options.locationLine,
      showLocation: options.showLocation,
    });
  }

  const chips = buildOrganizedCleanPhotoSpecs(options);

  const tableCandidates: LabeledSpecCell[] = [];
  const usedLabels = new Set<string>();

  const addCandidate = (label: string, rawVal?: string) => {
    const val = (rawVal || '').trim();
    if (!val || usedLabels.has(label)) return;
    usedLabels.add(label);
    tableCandidates.push({ label, value: val });
  };

  if (options.showSpecs !== false) {
    if (options.kmText?.trim()) {
      addCandidate('QUILOMETRAGEM', options.kmText.trim());
    } else {
      const kmChip = chips.find((c) => inferSpecCategoryLabel(c) === 'QUILOMETRAGEM');
      if (kmChip) addCandidate('QUILOMETRAGEM', kmChip);
    }

    if (
      options.carroceriaText?.trim() &&
      !isSpecRedundantWithTitle(options.carroceriaText, options.title || '')
    ) {
      addCandidate('CARROCERIA / TIPO', options.carroceriaText.trim());
    }
    if (
      options.cambioText?.trim() &&
      !isSpecRedundantWithTitle(options.cambioText, options.title || '')
    ) {
      addCandidate('CÂMBIO', options.cambioText.trim());
    }
    if (
      options.motorText?.trim() &&
      !isSpecRedundantWithTitle(options.motorText, options.title || '')
    ) {
      addCandidate('MOTOR / POTÊNCIA', options.motorText.trim());
    }
    if (
      options.corText?.trim() &&
      !isSpecRedundantWithTitle(options.corText, options.title || '')
    ) {
      addCandidate('COR', options.corText.replace(/^cor\s+/i, '').trim());
    }

    for (const chip of chips) {
      const cat = inferSpecCategoryLabel(chip);
      if (
        cat === 'ANO MODELO' ||
        cat === 'TRAÇÃO' ||
        cat === 'COMBUSTÍVEL' ||
        cat === 'LOCALIZAÇÃO'
      ) {
        continue;
      }
      const cleanVal = cat === 'COR' ? chip.replace(/^cor\s+/i, '').trim() : chip;
      addCandidate(cat, cleanVal);
    }
  }

  if (options.showLocation !== false && options.locationLine?.trim()) {
    if (tableCandidates.length >= 3) {
      tableCandidates.splice(2, tableCandidates.length - 2, {
        label: 'LOCALIZAÇÃO',
        value: options.locationLine.trim(),
      });
    } else {
      addCandidate('LOCALIZAÇÃO', options.locationLine.trim());
    }
  }

  return tableCandidates.slice(0, 3);
}

/**
 * Computes deterministic layout coordinates and framing mode for the Ford Cargo reference card layout.
 */
export function computeCleanPhotoLayoutPlan(
  options: ShareCardRenderOptions,
  imgAspect = 1.33
): CleanPhotoLayoutPlan {
  const { width, height } = SHARE_CARD_ASPECTS[options.aspect];
  const isVertical = options.aspect === '9:16';
  const isOportunidade = options.style === 'oportunidade';
  const padX = Math.round(width * (isOportunidade ? 0.038 : 0.044));

  const photoRatio = isOportunidade
    ? isVertical
      ? 0.68
      : options.aspect === '4:5'
        ? 0.71
        : 0.73
    : isVertical
      ? 0.58
      : options.aspect === '4:5'
        ? 0.585
        : 0.575;
  const photoHeight = Math.round(height * photoRatio);
  const sheetHeight = height - photoHeight;

  const topSafeY = isOportunidade
    ? Math.round(height * 0.025)
    : isVertical
      ? Math.round(height * 0.055)
      : Math.round(height * 0.048);
  const bottomSafeY = height - Math.round(height * 0.025);

  const photoFramingMode =
    isVertical && imgAspect > 1.02 ? 'vertical-showcase' : 'cover-shifted';

  const heroTitleLines = splitHeroTruckTitle(options.title, options.marca, options.modelo);
  const photoBottomLeftLine = buildPhotoBottomLeftSpecs({
    title: options.title,
    tracaoText: options.tracaoText,
    combustivelText: options.combustivelText,
    cambioText: options.cambioText,
    specsLine: options.specsLine,
    specItems: options.specItems,
    customPhotoBottomLeftLine: options.customPhotoBottomLeftLine,
  });

  const specChips = buildOrganizedCleanPhotoSpecs({
    title: options.title,
    yearText: options.yearText,
    specsLine: options.specsLine,
    specItems: options.specItems,
    locationLine: options.locationLine,
    showSpecs: options.showSpecs,
    showLocation: options.showLocation,
  });

  const labeledSpecs = buildLabeledSpecsForTeste1({
    style: options.style,
    title: options.title,
    yearText: options.yearText,
    kmText: options.kmText,
    cambioText: options.cambioText,
    carroceriaText: options.carroceriaText,
    motorText: options.motorText,
    corText: options.corText,
    availabilityText: options.availabilityText,
    customLabeledSpecs: options.customLabeledSpecs,
    specsLine: options.specsLine,
    specItems: options.specItems,
    locationLine: options.locationLine,
    showSpecs: options.showSpecs,
    showLocation: options.showLocation,
  });

  const hasPrice = Boolean(options.showPrice && options.priceText.trim());
  const hasWhatsapp = Boolean(options.showWhatsapp && options.whatsappText.trim());
  const hasFooterRow = hasPrice || hasWhatsapp;

  return {
    width,
    height,
    photoHeight,
    sheetHeight,
    isVertical,
    padX,
    topSafeY,
    bottomSafeY,
    photoFramingMode,
    scrimTopY: photoHeight,
    heroTitleLines,
    photoBottomLeftLine,
    specChips,
    labeledSpecs,
    hasFooterRow,
  };
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const clean = text.trim().replace(/\s+/g, ' ');
  if (!clean) return [];
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines) break;
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  if (lines.length === maxLines) {
    let last = lines[maxLines - 1];
    while (last.length > 3 && ctx.measureText(`${last}…`).width > maxWidth) {
      last = last.slice(0, -1).trimEnd();
    }
    if (words.join(' ').length > lines.join(' ').length) {
      lines[maxLines - 1] = `${last}…`;
    }
  }

  return lines;
}

function drawRoundedBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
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

/**
 * Draws the vector specification icons matching Image 2 (calendar, highway road, vehicle front, map pin)
 */
function drawOportunidadeSpecIcon(
  ctx: CanvasRenderingContext2D,
  kind: OportunidadeSpecIconKind,
  x: number,
  y: number,
  size: number,
  color = '#0d3f7a'
) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = color;

  if (kind === 'calendar') {
    // Rounded calendar outline + top header bar + 2 rings + 6 date dots
    const pad = Math.round(size * 0.08);
    const bx = x + pad;
    const by = y + Math.round(size * 0.14);
    const bw = size - pad * 2;
    const bh = size - Math.round(size * 0.2);

    ctx.lineWidth = Math.max(2.5, size * 0.075);
    drawRoundedBox(ctx, bx, by, bw, bh, size * 0.14);
    ctx.stroke();

    // Header band
    ctx.beginPath();
    ctx.moveTo(bx, by + bh * 0.32);
    ctx.lineTo(bx + bw, by + bh * 0.32);
    ctx.stroke();

    // Two top binding tabs
    const ringW = Math.max(3, size * 0.09);
    const ringH = Math.max(6, size * 0.18);
    drawRoundedBox(ctx, bx + bw * 0.24 - ringW / 2, y + size * 0.04, ringW, ringH, ringW / 2);
    ctx.fill();
    drawRoundedBox(ctx, bx + bw * 0.76 - ringW / 2, y + size * 0.04, ringW, ringH, ringW / 2);
    ctx.fill();

    // Grid of 3x2 dots inside calendar
    const dotSize = Math.max(3.5, size * 0.1);
    const cols = [0.25, 0.5, 0.75];
    const rows = [0.54, 0.76];
    for (const r of rows) {
      for (const c of cols) {
        drawRoundedBox(
          ctx,
          bx + bw * c - dotSize / 2,
          by + bh * r - dotSize / 2,
          dotSize,
          dotSize,
          1.5
        );
        ctx.fill();
      }
    }
  } else if (kind === 'road') {
    // Perspective highway road trapezoid with white center dashed line
    const topW = size * 0.36;
    const botW = size * 0.88;
    const cx = x + size / 2;
    const topY = y + size * 0.14;
    const botY = y + size * 0.88;

    ctx.beginPath();
    ctx.moveTo(cx - topW / 2, topY);
    ctx.lineTo(cx + topW / 2, topY);
    ctx.lineTo(cx + botW / 2, botY);
    ctx.lineTo(cx - botW / 2, botY);
    ctx.closePath();
    ctx.fill();

    // Center white dashes
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(2.5, size * 0.085);
    ctx.setLineDash([size * 0.14, size * 0.09]);
    ctx.beginPath();
    ctx.moveTo(cx, topY + size * 0.06);
    ctx.lineTo(cx, botY - size * 0.05);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (kind === 'pin') {
    // Location map pin with white inner circle
    const cx = x + size / 2;
    const cy = y + size * 0.38;
    const r = size * 0.3;
    const tipY = y + size * 0.92;

    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI * 0.88, Math.PI * 0.12, false);
    ctx.quadraticCurveTo(cx + r * 0.55, cy + r * 1.15, cx, tipY);
    ctx.quadraticCurveTo(cx - r * 0.55, cy + r * 1.15, cx - r * Math.cos(Math.PI * 0.12), cy + r * Math.sin(Math.PI * 0.12));
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.42, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Vehicle / cab front silhouette with windshield, headlights & wheels
    const cx = x + size / 2;
    const bodyW = size * 0.82;
    const bodyX = cx - bodyW / 2;
    const topY = y + size * 0.16;
    const midY = y + size * 0.46;
    const botY = y + size * 0.76;

    // Upper cabin trapezoid
    ctx.beginPath();
    ctx.moveTo(bodyX + bodyW * 0.14, topY);
    ctx.lineTo(bodyX + bodyW * 0.86, topY);
    ctx.lineTo(bodyX + bodyW * 0.96, midY);
    ctx.lineTo(bodyX + bodyW * 0.04, midY);
    ctx.closePath();
    ctx.fill();

    // Lower bumper/grille box
    drawRoundedBox(ctx, bodyX, midY - 2, bodyW, botY - midY + 2, size * 0.1);
    ctx.fill();

    // Tires
    const wheelW = bodyW * 0.18;
    const wheelH = size * 0.16;
    drawRoundedBox(ctx, bodyX + bodyW * 0.06, botY - 2, wheelW, wheelH, 3);
    ctx.fill();
    drawRoundedBox(ctx, bodyX + bodyW * 0.76, botY - 2, wheelW, wheelH, 3);
    ctx.fill();

    // Windshield cutout
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(bodyX + bodyW * 0.2, topY + size * 0.06);
    ctx.lineTo(bodyX + bodyW * 0.8, topY + size * 0.06);
    ctx.lineTo(bodyX + bodyW * 0.87, midY - size * 0.05);
    ctx.lineTo(bodyX + bodyW * 0.13, midY - size * 0.05);
    ctx.closePath();
    ctx.fill();

    // Headlight dots
    const hlR = size * 0.065;
    ctx.beginPath();
    ctx.arc(bodyX + bodyW * 0.2, midY + (botY - midY) * 0.48, hlR, 0, Math.PI * 2);
    ctx.arc(bodyX + bodyW * 0.8, midY + (botY - midY) * 0.48, hlR, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Draws the green WhatsApp speech-bubble icon with white receiver inside the pill CTA
 */
function drawWhatsAppBubbleIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number
) {
  ctx.save();

  // White outer ring
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();

  // Speech bubble tail bottom-left
  ctx.beginPath();
  ctx.moveTo(cx - radius * 0.55, cy + radius * 0.65);
  ctx.lineTo(cx - radius * 0.98, cy + radius * 0.98);
  ctx.lineTo(cx - radius * 0.22, cy + radius * 0.84);
  ctx.closePath();
  ctx.fill();

  // Green inner circle
  const innerR = radius * 0.84;
  ctx.fillStyle = '#25d366';
  ctx.beginPath();
  ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
  ctx.fill();

  // Green inner tail
  ctx.beginPath();
  ctx.moveTo(cx - innerR * 0.52, cy + innerR * 0.62);
  ctx.lineTo(cx - innerR * 0.86, cy + innerR * 0.88);
  ctx.lineTo(cx - innerR * 0.2, cy + innerR * 0.78);
  ctx.closePath();
  ctx.fill();

  // White phone receiver icon inside
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(4, radius * 0.22);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx + radius * 0.04, cy - radius * 0.04, radius * 0.38, Math.PI * 0.22, Math.PI * 0.82);
  ctx.stroke();

  ctx.restore();
}

/**
 * Draws the royal-blue "COMPRA SEGURA" shield with white checkmark on the bottom-right
 */
function drawCompraSeguraShield(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  shieldW: number,
  shieldH: number
) {
  ctx.save();
  const leftX = cx - shieldW / 2;
  const rightX = cx + shieldW / 2;
  const shoulderY = topY + shieldH * 0.14;
  const midY = topY + shieldH * 0.54;
  const tipY = topY + shieldH;

  const grad = ctx.createLinearGradient(cx, topY, cx, tipY);
  grad.addColorStop(0, '#0f56a8');
  grad.addColorStop(1, '#093469');

  ctx.beginPath();
  ctx.moveTo(cx, topY);
  ctx.quadraticCurveTo(cx + shieldW * 0.24, shoulderY, rightX, shoulderY);
  ctx.lineTo(rightX, midY);
  ctx.quadraticCurveTo(rightX, topY + shieldH * 0.82, cx, tipY);
  ctx.quadraticCurveTo(leftX, topY + shieldH * 0.82, leftX, midY);
  ctx.lineTo(leftX, shoulderY);
  ctx.quadraticCurveTo(cx - shieldW * 0.24, shoulderY, cx, topY);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // White checkmark inside shield
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(4.5, shieldW * 0.11);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - shieldW * 0.2, topY + shieldH * 0.48);
  ctx.lineTo(cx - shieldW * 0.04, topY + shieldH * 0.63);
  ctx.lineTo(cx + shieldW * 0.24, topY + shieldH * 0.34);
  ctx.stroke();

  ctx.restore();
}

/**
 * Renders the "Modelo Oportunidade (Quadrado 1:1)" design matching Image 2 ("Oportunidade Ford Cargo 1119 - Robustez e Confiança"):
 * - Clean light/sky upper header atmosphere over the truck photo (no heavy dark scrim or center watermark by default)
 * - Navy blue "OPORTUNIDADE" pill top-left + "ROBUSTEZ • DESEMPENHO • CONFIANÇA" top-right
 * - Stacked two-tone blue hero title ("FORD CARGO" / "1119") + dark subtitle + blue accent underline bar
 * - Optional compact price badge if showPrice is enabled
 * - Lower white sheet with 4 icon+label+value columns (ANO | QUILOMETRAGEM | CARROCERIA | LOCALIZAÇÃO)
 * - Bottom row with rounded Navy Blue WhatsApp Pill Button + "Consulte disponibilidade e agende uma visita." with curved blue swoosh + "COMPRA SEGURA" shield
 */
async function renderOportunidadeCardToCanvas(
  ctx: CanvasRenderingContext2D,
  heroImg: HTMLImageElement,
  plan: CleanPhotoLayoutPlan,
  options: ShareCardRenderOptions
): Promise<void> {
  const { width, height, photoHeight, sheetHeight, padX, topSafeY, heroTitleLines, labeledSpecs } =
    plan;
  const imgRatio = heroImg.naturalWidth / Math.max(1, heroImg.naturalHeight);
  const vScale = plan.isVertical ? 1.2 : options.aspect === '4:5' ? 1.08 : 1.0;

  // =========================================================================
  // ZONE 1: UPPER PHOTO STAGE WITH BRIGHT SKY HEADER ATMOSPHERE
  // =========================================================================
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, width, photoHeight);
  ctx.clip();

  ctx.fillStyle = '#cbe5ff';
  ctx.fillRect(0, 0, width, photoHeight);

  const photoStageRatio = width / Math.max(1, photoHeight);
  let drawW = width;
  let drawH = photoHeight;
  let drawX = 0;
  let drawY = 0;

  if (imgRatio > photoStageRatio) {
    drawH = photoHeight;
    drawW = photoHeight * imgRatio;
    // Slightly shift truck right so the top-left title sits cleanly in the sky area
    drawX = (width - drawW) * 0.35;
  } else {
    drawW = width;
    drawH = width / imgRatio;
    drawY = (photoHeight - drawH) * 0.58;
  }
  ctx.drawImage(heroImg, drawX, drawY, drawW, drawH);

  // Photo rendered cleanly without fog or overlay
  let cursorY = topSafeY;

  // 1A. Top-Left Navy Pill ("OPORTUNIDADE") + Top-Right Tri-Attribute Line ("ROBUSTEZ • DESEMPENHO • CONFIANÇA")
  const pillH = 44;
  if (options.showBadge !== false) {
    const rawBadge = (options.badgeText || '').trim();
    const pillLabel = (
      !rawBadge || rawBadge === 'OPORTUNIDADE PARA SUA OPERAÇÃO' ? 'OPORTUNIDADE' : rawBadge
    ).toUpperCase();

    ctx.font = '700 22px "Plus Jakarta Sans", "Outfit", system-ui, sans-serif';
    const textW = ctx.measureText(pillLabel).width;
    const pillW = Math.min(Math.round(width * 0.46), Math.max(246, textW + 48));

    drawRoundedBox(ctx, padX, cursorY, pillW, pillH, 11);
    ctx.fillStyle = '#093469';
    ctx.fill();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(pillLabel, padX + pillW / 2, cursorY + pillH / 2 + 1);
    ctx.textAlign = 'left';
  }

  const topRightAttrs = (
    options.topRightAttributesText ?? 'ROBUSTEZ  •  DESEMPENHO  •  CONFIANÇA'
  )
    .trim()
    .toUpperCase();
  if (topRightAttrs) {
    ctx.save();
    ctx.font = '800 17px "Plus Jakarta Sans", "Outfit", system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#072247';
    ctx.fillText(topRightAttrs, width - padX, cursorY + pillH / 2 + 1);
    ctx.restore();
  }

  cursorY += pillH + 18;

  // 1B. Stacked Two-Tone Blue Hero Title ("FORD CARGO" in deep navy / "1119" in royal blue)
  const titleFontSize = plan.isVertical ? 76 : 70;
  const titleLineHeight = Math.round(titleFontSize * 1.02);
  ctx.font = `900 ${titleFontSize}px "Plus Jakarta Sans", "Outfit", system-ui, sans-serif`;
  ctx.textBaseline = 'top';

  const maxHeroW = Math.round(width * 0.64);
  const renderedTitleLines: string[] = [];
  for (const rawLine of heroTitleLines) {
    const wrapped = wrapTextLines(ctx, rawLine, maxHeroW, 2);
    for (const wl of wrapped) {
      if (renderedTitleLines.length < 2) renderedTitleLines.push(wl);
    }
  }

  renderedTitleLines.forEach((line, idx) => {
    ctx.fillStyle = idx === 0 ? '#072348' : '#0b4799';
    ctx.fillText(line, padX, cursorY + idx * titleLineHeight);
  });

  cursorY += renderedTitleLines.length * titleLineHeight + 14;

  // 1C. Left Subtitle ("Um parceiro de trabalho / para quem precisa seguir / produzindo.") + Blue Accent Bar
  const callPhrase =
    (options.callPhrase || '').trim() ||
    'Um parceiro de trabalho para quem precisa seguir produzindo.';
  if (options.showCallPhrase !== false && callPhrase) {
    ctx.font = '500 24px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#0f172a';
    const subMaxW = Math.round(width * 0.28);
    const subLines = wrapTextLines(ctx, callPhrase, subMaxW, 3);
    subLines.forEach((line, idx) => {
      ctx.fillText(line, padX, cursorY + idx * 29);
    });
    cursorY += subLines.length * 29 + 14;

    // Signature blue horizontal accent line under subtitle
    drawRoundedBox(ctx, padX, cursorY, 84, 5, 2.5);
    ctx.fillStyle = '#0b4799';
    ctx.fill();
    cursorY += 20;
  }

  // 1D. Optional Price Pill Badge (only drawn if user explicitly enables Preço or in bottom-left of photo)
  if (options.showPrice && options.priceText.trim()) {
    const priceLabel = options.priceText.trim();
    ctx.font = '800 28px "Plus Jakarta Sans", "Outfit", system-ui, sans-serif';
    const pw = Math.max(210, ctx.measureText(priceLabel).width + 44);
    const ph = 58;
    const py = photoHeight - ph - 20;

    drawRoundedBox(ctx, padX, py, pw, ph, 12);
    ctx.fillStyle = '#093469';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.stroke();

    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(priceLabel, padX + pw / 2, py + ph / 2 + 1);
    ctx.textAlign = 'left';
  }

  // 1E. Optional Watermark (off by default in Oportunidade mode so truck photo stays clean like Image 2)
  if (options.showWatermark) {
    ctx.save();
    ctx.font = '800 28px "Plus Jakarta Sans", "Outfit", system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    const watermark = 'www.caminhoesavenda.com';
    const wmWidth = ctx.measureText(watermark).width;
    const wmX = Math.round((width - wmWidth) / 2);
    const wmY = Math.round(photoHeight * 0.52);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.30)';
    ctx.fillText(watermark, wmX, wmY);
    ctx.restore();
  }

  ctx.restore(); // end photo clip

  // =========================================================================
  // ZONE 2: WHITE SPECIFICATION BAR (4 COLUMNS WITH ICONS) + CTA FOOTER
  // =========================================================================
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, photoHeight, width, sheetHeight);

  const shouldLoadQr = Boolean(options.showQrCode && options.listingUrl?.trim());
  const qrImage =
    shouldLoadQr && options.listingUrl ? await loadQrImageCached(options.listingUrl) : null;

  const innerW = width - padX * 2;
  let sheetY = photoHeight + Math.round(22 * vScale);

  // 2A. Row 1: 4-Column Specification Strip with Blue Vector Icons & Vertical Dividers
  const specsToDraw =
    labeledSpecs.length > 0
      ? labeledSpecs.slice(0, 4)
      : buildOportunidadeSpecs({
          yearText: options.yearText,
          kmText: options.kmText,
          carroceriaText: options.carroceriaText,
          locationLine: options.locationLine,
        });

  if (options.showSpecs !== false && specsToDraw.length > 0) {
    const rowH = Math.round(74 * vScale);
    const colCount = specsToDraw.length;
    const colW = Math.floor(innerW / colCount);

    specsToDraw.forEach((cell, idx) => {
      const colX = padX + idx * colW;

      if (idx > 0) {
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(colX, sheetY + Math.round(rowH * 0.12), 1.5, Math.round(rowH * 0.76));
      }

      const iconPadLeft = idx === 0 ? 0 : 12;
      const iconSize = 40;
      const iconX = colX + iconPadLeft;
      const iconY = sheetY + Math.round((rowH - iconSize) / 2);
      const iconKind = cell.icon || inferOportunidadeIconForLabel(cell.label);

      drawOportunidadeSpecIcon(ctx, iconKind, iconX, iconY, iconSize, '#0d3f7a');

      const textX = iconX + iconSize + 10;
      const maxTextW = colW - iconPadLeft - iconSize - 14;

      ctx.textBaseline = 'top';
      ctx.font = '700 14px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#1e3a5f';
      ctx.fillText(cell.label.toUpperCase(), textX, sheetY + Math.round(rowH * 0.14));

      // Auto-scale value font size if needed so values like "São Paulo/SC" or "197.000 km" never truncate
      let valFontSize = 24;
      ctx.font = `800 ${valFontSize}px "Plus Jakarta Sans", "Outfit", system-ui, sans-serif`;
      while (valFontSize > 17 && ctx.measureText(cell.value).width > maxTextW) {
        valFontSize -= 1;
        ctx.font = `800 ${valFontSize}px "Plus Jakarta Sans", "Outfit", system-ui, sans-serif`;
      }
      ctx.fillStyle = '#071a38';
      const fitted = wrapTextLines(ctx, cell.value, Math.max(80, maxTextW), 1);
      if (fitted[0]) {
        ctx.fillText(fitted[0], textX, sheetY + Math.round(rowH * 0.48));
      }
    });

    sheetY += rowH + Math.round(26 * vScale);
  }

  // 2B. Row 2: Rounded Navy WhatsApp Pill CTA + Middle Availability Callout with Swoosh + Right "COMPRA SEGURA" Shield
  const footerH = Math.round(112 * Math.min(1.12, vScale));
  const pillW = Math.round(innerW * 0.515);
  const pillX = padX;
  const pillY = sheetY;

  if (options.showWhatsapp && options.whatsappText.trim()) {
    const pillGrad = ctx.createLinearGradient(pillX, pillY, pillX + pillW, pillY + footerH);
    pillGrad.addColorStop(0, '#0b4488');
    pillGrad.addColorStop(1, '#072a57');

    drawRoundedBox(ctx, pillX, pillY, pillW, footerH, footerH / 2);
    ctx.fillStyle = pillGrad;
    ctx.fill();

    // WhatsApp Green Speech Bubble Icon on Left of Pill
    const iconRadius = Math.round(footerH * 0.34);
    const iconCX = pillX + Math.round(footerH * 0.52);
    const iconCY = pillY + Math.round(footerH * 0.5);
    drawWhatsAppBubbleIcon(ctx, iconCX, iconCY, iconRadius);

    const textStartX = iconCX + iconRadius + 16;
    const waLabel = (options.whatsappLabelText || 'Entre em contato pelo WhatsApp').trim();

    ctx.textBaseline = 'top';
    ctx.font = '600 20px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#e2f1ff';
    ctx.fillText(waLabel, textStartX, pillY + Math.round(footerH * 0.17));

    const formattedPhone = formatDisplayPhoneBR(options.whatsappText);
    ctx.font = '800 40px "Plus Jakarta Sans", "Outfit", system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(formattedPhone, textStartX, pillY + Math.round(footerH * 0.43));
  }

  // Divider 1 between WhatsApp Pill and Middle Callout
  const div1X = pillX + pillW + 18;
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(div1X, pillY + Math.round(footerH * 0.1), 1.5, Math.round(footerH * 0.8));

  // Right Block: "COMPRA SEGURA" Shield (or QR Code if enabled)
  const rightBlockW = 124;
  const rightBlockX = width - padX - rightBlockW;
  const div2X = rightBlockX - 14;

  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(div2X, pillY + Math.round(footerH * 0.1), 1.5, Math.round(footerH * 0.8));

  // Middle Callout ("Consulte disponibilidade / e agende uma visita." + Blue Swoosh Underline)
  const midX = div1X + 18;
  const midW = Math.max(160, div2X - midX - 12);
  const waCallout =
    (options.whatsappHeadlineText || '').trim() ||
    'Consulte disponibilidade e agende uma visita.';

  ctx.textBaseline = 'top';
  ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = '#071a38';
  const calloutLines = wrapTextLines(ctx, waCallout, midW, 2);
  const calloutStartY = pillY + Math.round(footerH * 0.18);
  calloutLines.forEach((line, idx) => {
    ctx.fillText(line, midX, calloutStartY + idx * 28);
  });

  // Curved blue brush/swoosh underline below callout
  const swooshY = calloutStartY + calloutLines.length * 28 + 12;
  ctx.save();
  ctx.strokeStyle = '#0b53a6';
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(midX + 16, swooshY + 6);
  ctx.quadraticCurveTo(midX + midW * 0.48, swooshY - 7, midX + Math.min(midW - 14, 188), swooshY + 3);
  ctx.stroke();
  ctx.restore();

  // Right Shield or QR Code
  if (qrImage) {
    const qrSize = Math.min(rightBlockW - 10, footerH);
    const qx = rightBlockX + Math.round((rightBlockW - qrSize) / 2);
    drawRoundedBox(ctx, qx, pillY, qrSize, qrSize, 10);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#cbd5e1';
    ctx.stroke();
    ctx.drawImage(qrImage, qx + 4, pillY + 4, qrSize - 8, qrSize - 8);
  } else {
    const shieldCenterX = rightBlockX + Math.round(rightBlockW / 2) + 4;
    drawCompraSeguraShield(ctx, shieldCenterX, pillY - 4, 60, 66);

    const sealLine1 = (options.sealTitleText || 'COMPRA').trim().toUpperCase();
    const sealLine2 = (options.sealSubtitleText || 'SEGURA').trim().toUpperCase();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = '900 20px "Plus Jakarta Sans", "Outfit", system-ui, sans-serif';
    ctx.fillStyle = '#072348';
    ctx.fillText(sealLine1, shieldCenterX, pillY + 66);
    ctx.fillText(sealLine2, shieldCenterX, pillY + 87);
    ctx.textAlign = 'left';
  }
}

/**
 * Renders the two-zone card layout based on the selected design model:
 * - 'oportunidade': Modelo Oportunidade Quadrada (Image 2 reference with sky header, 4 icon columns, WhatsApp pill CTA & Compra Segura seal)
 * - 'teste1': Ficha Completa Clara (Image 1 reference design with 3 editable columns)
 * - 'essencial': Modelo Essencial (Ano + Modelo + Carroceria + Disponível à Venda)
 * - 'limpo': Ficha Escura (same architecture in dark slate palette)
 */
export async function renderShareCardToCanvas(
  canvas: HTMLCanvasElement,
  options: ShareCardRenderOptions
): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore font loading timeout
    }
  }

  const heroImg = await loadCreativeImage(options.imageSrc);
  if (!heroImg) {
    throw new Error('Não foi possível carregar a imagem selecionada.');
  }

  const imgRatio = heroImg.naturalWidth / Math.max(1, heroImg.naturalHeight);
  const plan = computeCleanPhotoLayoutPlan(options, imgRatio);
  const {
    width,
    height,
    photoHeight,
    sheetHeight,
    padX,
    topSafeY,
    heroTitleLines,
    photoBottomLeftLine,
    labeledSpecs,
  } = plan;

  // High-DPI 2x supersampling scale factor for ultra-sharp rendering quality
  const dpr = 2;

  canvas.width = width * dpr;
  canvas.height = height * dpr;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Contexto 2D indisponível neste navegador.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.scale(dpr, dpr);

  if (options.style === 'oportunidade') {
    await renderOportunidadeCardToCanvas(ctx, heroImg, plan, options);
    return;
  }

  const isLightSheet = options.style !== 'limpo';
  const isEssentialMode = options.style === 'essencial';

  // =========================================================================
  // ZONE 1: UPPER PHOTO STAGE (0 .. photoHeight)
  // =========================================================================
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, width, photoHeight);
  ctx.clip();

  ctx.fillStyle = '#071022';
  ctx.fillRect(0, 0, width, photoHeight);

  const photoStageRatio = width / Math.max(1, photoHeight);
  let drawW = width;
  let drawH = photoHeight;
  let drawX = 0;
  let drawY = 0;

  if (imgRatio > photoStageRatio) {
    drawH = photoHeight;
    drawW = photoHeight * imgRatio;
    drawX = (width - drawW) * 0.48;
  } else {
    drawW = width;
    drawH = width / imgRatio;
    drawY = (photoHeight - drawH) * 0.5;
  }
  ctx.drawImage(heroImg, drawX, drawY, drawW, drawH);

  // Left-to-right dark gradient scrim for crisp left-aligned white text over the photo
  const leftScrim = ctx.createLinearGradient(0, 0, width * 0.78, 0);
  leftScrim.addColorStop(0, 'rgba(7, 13, 25, 0.74)');
  leftScrim.addColorStop(0.52, 'rgba(7, 13, 25, 0.42)');
  leftScrim.addColorStop(1, 'rgba(7, 13, 25, 0.04)');
  ctx.fillStyle = leftScrim;
  ctx.fillRect(0, 0, width, photoHeight);

  const bottomPhotoVignette = ctx.createLinearGradient(0, photoHeight - 110, 0, photoHeight);
  bottomPhotoVignette.addColorStop(0, 'rgba(7, 13, 25, 0)');
  bottomPhotoVignette.addColorStop(1, 'rgba(7, 13, 25, 0.68)');
  ctx.fillStyle = bottomPhotoVignette;
  ctx.fillRect(0, photoHeight - 110, width, 110);

  let photoCursorY = topSafeY;

  // 1A. Top-Left Mustard-Yellow Pill
  if (options.showBadge !== false) {
    const defaultBadge = isEssentialMode
      ? 'VEÍCULO DISPONÍVEL À VENDA'
      : 'OPORTUNIDADE PARA SUA OPERAÇÃO';
    const pillLabel = (options.badgeText?.trim() || defaultBadge).toUpperCase();
    ctx.font = '800 17px "Plus Jakarta Sans", "Outfit", system-ui, sans-serif';
    const textW = ctx.measureText(pillLabel).width;
    const pillW = Math.min(width - padX * 2, textW + 38);
    const pillH = 42;

    drawRoundedBox(ctx, padX, photoCursorY, pillW, pillH, 7);
    ctx.fillStyle = '#efc33b';
    ctx.fill();

    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#111827';
    ctx.fillText(pillLabel, padX + 19, photoCursorY + pillH / 2 + 1);

    photoCursorY += pillH + 26;
  }

  // 1B. Big Stacked White Truck Title ("FORD CARGO" / "1119")
  const titleFontSize = plan.isVertical ? 76 : 68;
  const titleLineHeight = Math.round(titleFontSize * 1.02);
  ctx.font = `900 ${titleFontSize}px "Plus Jakarta Sans", "Outfit", system-ui, sans-serif`;
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#ffffff';

  const maxHeroTextW = Math.round(width * 0.68);
  const renderedTitleLines: string[] = [];
  for (const rawLine of heroTitleLines) {
    const wrapped = wrapTextLines(ctx, rawLine, maxHeroTextW, 2);
    for (const wl of wrapped) {
      if (renderedTitleLines.length < 3) renderedTitleLines.push(wl);
    }
  }

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 2;
  renderedTitleLines.forEach((line, idx) => {
    ctx.fillText(line, padX, photoCursorY + idx * titleLineHeight);
  });
  ctx.restore();

  photoCursorY += renderedTitleLines.length * titleLineHeight + 18;

  // 1C. Conversational White Call Phrase under the Title
  const callPhrase =
    (options.callPhrase || '').trim() ||
    'Um parceiro de trabalho para quem precisa seguir produzindo.';
  if (options.showCallPhrase !== false && callPhrase) {
    ctx.font = '600 24px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
    const subtitleMaxW = Math.round(width * 0.54);
    const subtitleLines = wrapTextLines(ctx, callPhrase, subtitleMaxW, 2);

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 10;
    subtitleLines.forEach((line, idx) => {
      ctx.fillText(line, padX, photoCursorY + idx * 32);
    });
    ctx.restore();
  }

  // 1D. Subtle Center Watermark ("www.caminhoesavenda.com")
  if (options.showWatermark !== false) {
    ctx.save();
    ctx.font = '800 32px "Plus Jakarta Sans", "Outfit", system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    const watermark = 'www.caminhoesavenda.com';
    const wmWidth = ctx.measureText(watermark).width;
    const wmX = Math.round((width - wmWidth) / 2);
    const wmY = Math.round(photoHeight * 0.49);
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.strokeText(watermark, wmX, wmY);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.fillText(watermark, wmX, wmY);
    ctx.restore();
  }

  // 1E. Bottom-Left of Photo Zone: "4X2  •  DIESEL" (or Carroceria • Combustível in Essencial mode)
  const effectiveBottomLeft =
    isEssentialMode && !options.customPhotoBottomLeftLine?.trim()
      ? [
          (options.carroceriaText || '').trim().toUpperCase(),
          (options.tracaoText || options.combustivelText || 'DIESEL').trim().toUpperCase(),
        ]
          .filter(Boolean)
          .join('   •   ')
      : photoBottomLeftLine;

  if (effectiveBottomLeft) {
    ctx.save();
    ctx.font = '800 20px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
    ctx.shadowBlur = 8;
    ctx.fillText(effectiveBottomLeft, padX, photoHeight - 24);
    ctx.restore();
  }

  ctx.restore(); // end photo clip

  // =========================================================================
  // ZONE 2: LOWER SPECIFICATION & COMMERCIAL SHEET (photoHeight .. height)
  // =========================================================================
  const sheetBg = isLightSheet ? '#ffffff' : '#061024';
  const primaryText = isLightSheet ? '#0f172a' : '#f8fafc';
  const mutedLabelText = isLightSheet ? '#64748b' : '#94a3b8';
  const dividerColor = isLightSheet ? '#dce3ec' : 'rgba(148, 163, 184, 0.22)';

  ctx.fillStyle = sheetBg;
  ctx.fillRect(0, photoHeight, width, sheetHeight);

  const shouldLoadQr = Boolean(options.showQrCode && options.listingUrl?.trim());
  const qrImage =
    shouldLoadQr && options.listingUrl ? await loadQrImageCached(options.listingUrl) : null;

  const innerW = width - padX * 2;
  const vScale = plan.isVertical ? 1.25 : options.aspect === '4:5' ? 1.06 : 0.92;

  let sheetY = photoHeight + Math.round(28 * vScale);

  // 2A. Row 1: "ANO 2014/2015" on Left + Green "VALOR ANUNCIADO" (or "DISPONÍVEL À VENDA") Box on Right
  const priceBoxH = Math.round(92 * Math.min(1.12, vScale));
  const priceBoxW = 326;
  const priceBoxX = width - padX - priceBoxW;

  const yearClean = (options.yearText || '').trim();
  const leftYearLabel = yearClean
    ? yearClean.toUpperCase().startsWith('ANO')
      ? yearClean.toUpperCase()
      : `ANO ${yearClean.toUpperCase()}`
    : 'ANO CONSULTAR';

  ctx.textBaseline = 'middle';
  ctx.font = '700 21px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = mutedLabelText;
  ctx.fillText(leftYearLabel, padX, sheetY + priceBoxH / 2);

  if (options.showPrice && options.priceText.trim()) {
    drawRoundedBox(ctx, priceBoxX, sheetY, priceBoxW, priceBoxH, 10);
    ctx.fillStyle = '#0b6e41';
    ctx.fill();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = '700 14px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#dcfce7';
    ctx.fillText('VALOR ANUNCIADO', priceBoxX + priceBoxW / 2, sheetY + Math.round(priceBoxH * 0.17));

    ctx.font = '800 38px "Plus Jakarta Sans", "Outfit", system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(
      options.priceText.trim(),
      priceBoxX + priceBoxW / 2,
      sheetY + Math.round(priceBoxH * 0.42)
    );
    ctx.textAlign = 'left';
  } else {
    // When price is hidden or in Essential "Disponível à venda" without price, show clean green status badge
    drawRoundedBox(ctx, priceBoxX, sheetY, priceBoxW, priceBoxH, 10);
    ctx.fillStyle = '#0b6e41';
    ctx.fill();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = '700 14px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#dcfce7';
    ctx.fillText('STATUS DO VEÍCULO', priceBoxX + priceBoxW / 2, sheetY + Math.round(priceBoxH * 0.2));

    ctx.font = '800 26px "Plus Jakarta Sans", "Outfit", system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(
      (options.availabilityText?.trim() || 'DISPONÍVEL À VENDA').toUpperCase(),
      priceBoxX + priceBoxW / 2,
      sheetY + Math.round(priceBoxH * 0.48)
    );
    ctx.textAlign = 'left';
  }

  sheetY += priceBoxH + Math.round(24 * vScale);

  // 2B. Row 2: 3-Column Technical Specification Table with Top/Bottom Horizontal Rules & Vertical Dividers
  if (options.showSpecs !== false && labeledSpecs.length > 0) {
    const tableH = Math.round(86 * vScale);

    ctx.fillStyle = dividerColor;
    ctx.fillRect(padX, sheetY, innerW, 1.5);

    const cols = Math.min(3, labeledSpecs.length);
    const colW = Math.floor(innerW / cols);

    labeledSpecs.slice(0, 3).forEach((cell, idx) => {
      const colX = padX + idx * colW;
      const textX = idx === 0 ? colX : colX + 22;

      if (idx > 0) {
        ctx.fillStyle = dividerColor;
        ctx.fillRect(colX, sheetY + Math.round(tableH * 0.18), 1.5, Math.round(tableH * 0.64));
      }

      ctx.textBaseline = 'top';
      ctx.font = '700 14px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = mutedLabelText;
      ctx.fillText(cell.label.toUpperCase(), textX, sheetY + Math.round(tableH * 0.2));

      ctx.font = '800 23px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = primaryText;
      const fitted = wrapTextLines(ctx, cell.value, colW - (idx === 0 ? 16 : 34), 1);
      if (fitted[0]) {
        ctx.fillText(fitted[0], textX, sheetY + Math.round(tableH * 0.5));
      }
    });

    ctx.fillStyle = dividerColor;
    ctx.fillRect(padX, sheetY + tableH, innerW, 1.5);

    sheetY += tableH + Math.round(22 * vScale);
  }

  // 2C. Row 3: Checkmark + Direct Contact Line
  const checkLineY = sheetY;
  ctx.textBaseline = 'top';
  ctx.font = '800 19px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = isLightSheet ? '#0b6e41' : '#34d399';
  ctx.fillText('✓', padX, checkLineY);

  const checkMsg =
    (options.checkInfoText || '').trim() ||
    'Quer saber mais sobre o caminhão? Converse diretamente com o anunciante.';
  ctx.font = '700 18px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = isLightSheet ? '#1e293b' : '#e2e8f0';
  ctx.fillText(checkMsg, padX + 28, checkLineY + 1);

  sheetY += Math.round(42 * vScale);

  // 2D. Row 4: Mint-Emerald WhatsApp Banner Card + Optional QR Code
  const waBannerH = Math.round(80 * Math.min(1.12, vScale));
  const qrSize = qrImage ? waBannerH : 0;
  const waBannerW = qrImage ? innerW - qrSize - 16 : innerW;

  if (options.showWhatsapp && options.whatsappText.trim()) {
    drawRoundedBox(ctx, padX, sheetY, waBannerW, waBannerH, 10);
    ctx.fillStyle = isLightSheet ? '#e7f4ed' : 'rgba(16, 185, 129, 0.14)';
    ctx.fill();

    ctx.save();
    drawRoundedBox(ctx, padX, sheetY, waBannerW, waBannerH, 10);
    ctx.clip();
    ctx.fillStyle = isLightSheet ? '#0b6e41' : '#10b981';
    ctx.fillRect(padX, sheetY, 8, waBannerH);
    ctx.restore();

    ctx.textBaseline = 'top';
    ctx.font = '800 13px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = isLightSheet ? '#2e6f4e' : '#6ee7b7';
    ctx.fillText('WHATSAPP DO ANUNCIANTE', padX + 26, sheetY + Math.round(waBannerH * 0.2));

    const waCallout =
      (options.whatsappHeadlineText || '').trim() ||
      'Consulte disponibilidade e agende uma visita.';
    ctx.font = '800 23px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = isLightSheet ? '#0b5d36' : '#ffffff';
    ctx.fillText(waCallout, padX + 26, sheetY + Math.round(waBannerH * 0.48));

    const formattedPhone = formatDisplayPhoneBR(options.whatsappText);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.font = '800 28px "Plus Jakarta Sans", "Outfit", system-ui, sans-serif';
    ctx.fillStyle = isLightSheet ? '#0b5d36' : '#4ade80';
    ctx.fillText(formattedPhone, padX + waBannerW - 24, sheetY + waBannerH / 2 + 2);
    ctx.textAlign = 'left';
  }

  if (qrImage) {
    const qx = width - padX - qrSize;
    drawRoundedBox(ctx, qx, sheetY, qrSize, qrSize, 10);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = dividerColor;
    ctx.stroke();
    ctx.drawImage(qrImage, qx + 4, sheetY + 4, qrSize - 8, qrSize - 8);
  }

  // 2E. Bottom-Right Disclaimer Footer
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.font = '500 13px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = mutedLabelText;
  ctx.fillText(
    'Dados informados pelo anunciante; confirme antes da compra.',
    width - padX,
    height - Math.round(14 * Math.min(1.2, vScale))
  );
  ctx.textAlign = 'left';
}

export function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Não foi possível exportar a arte em PNG.'));
          return;
        }
        resolve(blob);
      },
      'image/png',
      1.0
    );
  });
}
