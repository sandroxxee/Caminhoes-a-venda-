import QRCode from 'qrcode';
import {
  SHARE_CARD_ASPECTS,
  ShareCardAspect,
  ShareCardStyle,
} from './smartShare';
import {
  DEFAULT_BRAND_STICKER_LOGO_URL,
  dedupePosterSpecItems,
  loadCreativeImage,
  parseSpecCardItem,
  splitBrandWordmark,
  splitImpactHeadline,
  splitPriceDisplay,
} from './socialCreativeStudio';
import {
  drawConcessionariaVitrinePoster,
  type VitrineSpecEntry,
} from './concessionariaVitrineRenderer';

export interface ShareCardRenderOptions {
  imageSrc: string;
  extraImageSrcs?: string[];
  aspect: ShareCardAspect;
  style: ShareCardStyle;
  title: string;
  yearText?: string;
  priceText: string;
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
  showThumbnails?: boolean;
  showQrCode?: boolean;
}

const qrCache = new Map<string, Promise<HTMLImageElement | null>>();

function loadQrImageCached(url: string): Promise<HTMLImageElement | null> {
  const clean = url.trim();
  if (!clean) return Promise.resolve(null);
  const existing = qrCache.get(clean);
  if (existing) return existing;

  const task = QRCode.toDataURL(clean, {
    width: 260,
    margin: 1,
    color: { dark: '#04122d', light: '#ffffff' },
  })
    .then((dataUrl) => loadCreativeImage(dataUrl))
    .catch(() => null);

  qrCache.set(clean, task);
  return task;
}

function mapRawSpecsToVitrineEntries(
  rawSpecs: readonly string[],
  locationFallback: string
): VitrineSpecEntry[] {
  const entries: VitrineSpecEntry[] = [];
  const seenText = new Set<string>();

  for (const raw of rawSpecs) {
    const clean = (raw || '').trim();
    if (!clean) continue;
    const parsed = parseSpecCardItem(clean);

    let icon: VitrineSpecEntry['icon'] = parsed.icon;
    let text = clean;
    let subtext: string | undefined;

    if (parsed.icon === 'location' && parsed.label && parsed.value) {
      text = parsed.label;
      subtext = parsed.value;
    } else if (parsed.icon === 'speed' && parsed.value) {
      text = `${parsed.value} km`;
    } else if (
      (parsed.icon === 'gear' || parsed.icon === 'axle') &&
      parsed.value &&
      /^\d\s*x\s*\d$/i.test(parsed.value)
    ) {
      icon = 'axle';
      text = parsed.value.toLowerCase();
    }

    const dedupeKey = `${text}|${subtext || ''}`.toLowerCase();
    if (seenText.has(dedupeKey)) continue;
    seenText.add(dedupeKey);
    entries.push({ icon, text, subtext });
    if (entries.length >= 4) break;
  }

  // Guarantee location appears cleanly as final column if missing
  if (
    locationFallback.trim() &&
    !entries.some((e) => e.icon === 'location')
  ) {
    const normalizedLoc = locationFallback.replace(/\s*-\s*/, '/').trim();
    const parsedLoc = parseSpecCardItem(normalizedLoc);
    const locEntry: VitrineSpecEntry =
      parsedLoc.icon === 'location' && parsedLoc.label && parsedLoc.value
        ? { icon: 'location', text: parsedLoc.label, subtext: parsedLoc.value }
        : { icon: 'location', text: normalizedLoc };
    if (entries.length >= 4) {
      entries[3] = locEntry;
    } else {
      entries.push(locEntry);
    }
  }

  return entries.slice(0, 4);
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

/**
 * Renders a crisp 1080p social media card (1:1, 4:5, or 9:16) ready for Facebook,
 * Instagram, and WhatsApp. Defaults to the flagship Concessionária Vitrine multi-photo
 * dealership poster with 3D Truck+Brazil sticker logo, angled title overlay, 3 golden-framed
 * thumbnails, horizontal golden-icon spec bar, yellow price ribbon, WhatsApp pill & QR code.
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

  const { width, height } = SHARE_CARD_ASPECTS[options.aspect];
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Contexto 2D indisponível neste navegador.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const heroImg = await loadCreativeImage(options.imageSrc);
  if (!heroImg) {
    throw new Error('Não foi possível carregar a imagem selecionada.');
  }

  // Flagship Concessionária Vitrine Multi-Photo Poster (default for 'concessionaria' & 'editorial')
  if (options.style === 'concessionaria' || options.style === 'editorial') {
    const extraUrls = (options.extraImageSrcs || []).filter((u) => u && u !== options.imageSrc).slice(0, 3);
    const shouldLoadThumbs = options.showThumbnails !== false && extraUrls.length > 0;
    const shouldLoadQr = options.showQrCode !== false && Boolean(options.listingUrl?.trim());
    const logoUrl = options.brandLogoSrc || DEFAULT_BRAND_STICKER_LOGO_URL;

    const [extraLoadedRaw, brandLogoImg, qrImage] = await Promise.all([
      shouldLoadThumbs ? Promise.all(extraUrls.map((u) => loadCreativeImage(u))) : Promise.resolve([]),
      loadCreativeImage(logoUrl),
      shouldLoadQr && options.listingUrl ? loadQrImageCached(options.listingUrl) : Promise.resolve(null),
    ]);

    const extraPhotos = extraLoadedRaw.filter((im): im is HTMLImageElement => im !== null);

    // Build structured specs + strict deduplication against the title/year overlay
    const rawCandidateSpecs =
      options.specItems && options.specItems.length > 0
        ? [...options.specItems]
        : [
            ...options.specsLine
              .split(/[·•|]/)
              .map((s) => s.trim())
              .filter(Boolean),
            options.locationLine.replace(/\s*-\s*/, '/').trim(),
          ];

    const headlineParts = splitImpactHeadline(options.title, [
      ...(options.yearText ? [options.yearText] : []),
      ...rawCandidateSpecs,
    ]);
    if (!headlineParts.yearLine && options.yearText?.trim()) {
      headlineParts.yearLine = options.yearText.trim();
    }

    const dedupedRawSpecs = dedupePosterSpecItems(rawCandidateSpecs, headlineParts);
    const vitrineSpecs = mapRawSpecsToVitrineEntries(dedupedRawSpecs, options.locationLine);
    const wordmark = splitBrandWordmark(options.brandName || 'Caminhões à Venda');
    const priceParts = splitPriceDisplay(options.priceText);

    drawConcessionariaVitrinePoster(ctx, width, height, {
      heroPhoto: heroImg,
      extraPhotos,
      brandLogoImg,
      qrImage,
      wordmark,
      headlineParts,
      specs: vitrineSpecs,
      pricePrefix: priceParts.prefix,
      priceAmount: priceParts.amount,
      badgeText: options.badgeText,
      whatsappText: options.whatsappText,
      quickCaption: options.quickCaption,
      showPrice: options.showPrice,
      showBadge: options.showBadge,
      showWhatsapp: options.showWhatsapp,
      showQuickCaption: options.showQuickCaption,
      showThumbnails: shouldLoadThumbs && extraPhotos.length > 0,
      showQrCode: shouldLoadQr && Boolean(qrImage),
    });
    return;
  }

  // Deep slate base for 'faixa' and 'limpo' styles
  ctx.fillStyle = '#050c1d';
  ctx.fillRect(0, 0, width, height);

  const imgRatio = heroImg.naturalWidth / Math.max(1, heroImg.naturalHeight);
  const targetRatio = width / height;

  if (options.aspect === '9:16' && imgRatio > 1.05) {
    ctx.save();
    ctx.filter = 'blur(26px) brightness(0.45)';
    const bgScale = Math.max(width / heroImg.naturalWidth, height / heroImg.naturalHeight);
    const bgW = heroImg.naturalWidth * bgScale;
    const bgH = heroImg.naturalHeight * bgScale;
    ctx.drawImage(heroImg, (width - bgW) / 2, (height - bgH) / 2, bgW, bgH);
    ctx.restore();

    const sharpW = width;
    const sharpH = Math.round(sharpW / imgRatio);
    const sharpY = Math.round((height - sharpH) * 0.42);
    ctx.drawImage(heroImg, 0, sharpY, sharpW, sharpH);
  } else {
    let drawW = width;
    let drawH = height;
    let drawX = 0;
    let drawY = 0;
    if (imgRatio > targetRatio) {
      drawH = height;
      drawW = height * imgRatio;
      drawX = (width - drawW) / 2;
    } else {
      drawW = width;
      drawH = width / imgRatio;
      drawY = (height - drawH) / 2;
    }
    ctx.drawImage(heroImg, drawX, drawY, drawW, drawH);
  }

  const padX = Math.round(width * 0.06);
  const isVertical = options.aspect === '9:16';
  const topSafeY = isVertical ? Math.round(height * 0.14) : Math.round(height * 0.05);
  const bottomLimitY = isVertical ? Math.round(height * 0.78) : height - Math.round(height * 0.055);

  const topScrim = ctx.createLinearGradient(0, 0, 0, topSafeY + 130);
  topScrim.addColorStop(0, 'rgba(4, 10, 24, 0.76)');
  topScrim.addColorStop(1, 'rgba(4, 10, 24, 0)');
  ctx.fillStyle = topScrim;
  ctx.fillRect(0, 0, width, topSafeY + 130);

  const brandLogo = await loadCreativeImage(options.brandLogoSrc || DEFAULT_BRAND_STICKER_LOGO_URL);
  let brandTextX = padX;
  if (brandLogo) {
    const ls = 62;
    ctx.drawImage(brandLogo, padX, topSafeY - 14, ls, ls);
    brandTextX = padX + ls + 12;
  }

  ctx.textBaseline = 'top';
  ctx.font = '800 26px "Plus Jakarta Sans", "Manrope", system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.fillText((options.brandName || 'CAMINHÕES À VENDA').toUpperCase(), brandTextX, topSafeY + 4);

  if (options.showBadge && options.badgeText.trim()) {
    const badge = options.badgeText.trim().toUpperCase();
    ctx.font = '800 22px "Plus Jakarta Sans", "Manrope", system-ui, sans-serif';
    const bw = ctx.measureText(badge).width + 32;
    const bx = width - padX - bw;
    ctx.fillStyle = '#facc15';
    ctx.fillRect(bx, topSafeY - 2, bw, 38);
    ctx.fillStyle = '#040a18';
    ctx.fillText(badge, bx + 16, topSafeY + 6);
  }

  if (options.style === 'faixa') {
    const bandHeight = isVertical ? 360 : 300;
    const bandTop = bottomLimitY - bandHeight + (isVertical ? 120 : 40);
    ctx.fillStyle = 'rgba(5, 12, 29, 0.94)';
    ctx.fillRect(0, bandTop, width, height - bandTop);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, bandTop, width, 5);

    let y = bandTop + 30;
    ctx.font = '900 44px "Plus Jakarta Sans", "Manrope", system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    const titleLines = wrapTextLines(ctx, options.title, width - padX * 2, 2);
    for (const line of titleLines) {
      ctx.fillText(line, padX, y);
      y += 52;
    }

    ctx.font = '600 26px "Plus Jakarta Sans", "Manrope", system-ui, sans-serif';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(`${options.specsLine} · ${options.locationLine}`, padX, y + 6);
    y += 46;

    if (options.showQuickCaption && options.quickCaption.trim()) {
      ctx.font = '500 23px "Plus Jakarta Sans", "Manrope", system-ui, sans-serif';
      ctx.fillStyle = '#94a3b8';
      const capLines = wrapTextLines(ctx, options.quickCaption, width - padX * 2, 2);
      for (const line of capLines) {
        ctx.fillText(line, padX, y);
        y += 30;
      }
    }

    const footerY = Math.max(y + 16, bandTop + bandHeight - 78);
    if (options.showPrice) {
      ctx.font = '900 54px "Plus Jakarta Sans", "Manrope", system-ui, sans-serif';
      ctx.fillStyle = '#fde047';
      ctx.fillText(options.priceText, padX, footerY);
    }
    if (options.showWhatsapp && options.whatsappText.trim()) {
      ctx.font = '800 28px "Plus Jakarta Sans", "Manrope", system-ui, sans-serif';
      const waLabel = `WhatsApp: ${options.whatsappText.trim()}`;
      const wWidth = ctx.measureText(waLabel).width;
      ctx.fillStyle = '#4ade80';
      ctx.fillText(waLabel, width - padX - wWidth, footerY + 18);
    }
    return;
  }

  // Clean photo ('limpo') with balanced editorial bottom scrim
  const scrimTop = Math.round(height * 0.62);
  const bottomScrim = ctx.createLinearGradient(0, scrimTop, 0, height);
  bottomScrim.addColorStop(0, 'rgba(4, 10, 24, 0)');
  bottomScrim.addColorStop(0.45, 'rgba(4, 10, 24, 0.72)');
  bottomScrim.addColorStop(1, 'rgba(4, 10, 24, 0.96)');
  ctx.fillStyle = bottomScrim;
  ctx.fillRect(0, scrimTop, width, height - scrimTop);

  let cursorY = bottomLimitY;

  if (options.showWhatsapp && options.whatsappText.trim()) {
    cursorY -= 36;
    ctx.font = '800 26px "Plus Jakarta Sans", "Manrope", system-ui, sans-serif';
    ctx.fillStyle = '#4ade80';
    ctx.fillText(`WhatsApp ${options.whatsappText.trim()}`, padX, cursorY);
    ctx.font = '600 22px "Plus Jakarta Sans", "Manrope", system-ui, sans-serif';
    ctx.fillStyle = '#cbd5e1';
    const locWidth = ctx.measureText(options.locationLine).width;
    ctx.fillText(options.locationLine, width - padX - locWidth, cursorY + 3);
    cursorY -= 16;
  }

  if (options.showPrice) {
    cursorY -= 64;
    ctx.font = '900 58px "Plus Jakarta Sans", "Manrope", system-ui, sans-serif';
    ctx.fillStyle = '#fde047';
    ctx.fillText(options.priceText, padX, cursorY);
    cursorY -= 12;
  }

  if (options.specsLine.trim()) {
    cursorY -= 34;
    ctx.font = '700 26px "Plus Jakarta Sans", "Manrope", system-ui, sans-serif';
    ctx.fillStyle = '#38bdf8';
    ctx.fillText(options.specsLine, padX, cursorY);
    cursorY -= 12;
  }

  ctx.font = '900 46px "Plus Jakarta Sans", "Manrope", system-ui, sans-serif';
  const titleLines = wrapTextLines(ctx, options.title, width - padX * 2, 2);
  cursorY -= titleLines.length * 54;
  ctx.fillStyle = '#ffffff';
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, padX, cursorY + idx * 54);
  });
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
