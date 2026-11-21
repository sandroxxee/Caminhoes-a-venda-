import {
  SHARE_CARD_ASPECTS,
  ShareCardAspect,
  ShareCardStyle,
} from './smartShare';

export interface ShareCardRenderOptions {
  imageSrc: string;
  aspect: ShareCardAspect;
  style: ShareCardStyle;
  title: string;
  priceText: string;
  specsLine: string;
  locationLine: string;
  quickCaption: string;
  badgeText: string;
  whatsappText: string;
  brandName: string;
  showPrice: boolean;
  showBadge: boolean;
  showWhatsapp: boolean;
  showQuickCaption: boolean;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Não foi possível carregar a imagem selecionada.'));
    img.src = src;
  });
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

  // Ellipsize last line if overflowed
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
 * Renders a crisp 1080p social media card (1:1, 4:5, or 9:16) with clean editorial
 * typography (zero floating bubbles) ready for Facebook, Instagram, and WhatsApp.
 */
export async function renderShareCardToCanvas(
  canvas: HTMLCanvasElement,
  options: ShareCardRenderOptions
): Promise<void> {
  const { width, height } = SHARE_CARD_ASPECTS[options.aspect];
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Contexto 2D indisponível neste navegador.');
  }

  // Deep slate base
  ctx.fillStyle = '#050c1d';
  ctx.fillRect(0, 0, width, height);

  // Draw vehicle photo full-bleed cover
  const img = await loadImageElement(options.imageSrc);
  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const targetRatio = width / height;

  let drawW = width;
  let drawH = height;
  let drawX = 0;
  let drawY = 0;

  if (options.aspect === '9:16' && imgRatio > 1.05) {
    // For landscape truck photos inside 9:16 Stories/Status, paint a subtle blurred backdrop
    // and frame the sharp vehicle in the center safe zone so the truck isn't awkwardly cropped.
    ctx.save();
    ctx.filter = 'blur(26px) brightness(0.45)';
    const bgScale = Math.max(width / img.naturalWidth, height / img.naturalHeight);
    const bgW = img.naturalWidth * bgScale;
    const bgH = img.naturalHeight * bgScale;
    ctx.drawImage(img, (width - bgW) / 2, (height - bgH) / 2, bgW, bgH);
    ctx.restore();

    const sharpW = width;
    const sharpH = Math.round(sharpW / imgRatio);
    const sharpY = Math.round((height - sharpH) * 0.42);
    ctx.drawImage(img, 0, sharpY, sharpW, sharpH);
  } else {
    if (imgRatio > targetRatio) {
      drawH = height;
      drawW = height * imgRatio;
      drawX = (width - drawW) / 2;
    } else {
      drawW = width;
      drawH = width / imgRatio;
      drawY = (height - drawH) / 2;
    }
    ctx.drawImage(img, drawX, drawY, drawW, drawH);
  }

  const padX = Math.round(width * 0.06);
  const isVertical = options.aspect === '9:16';
  const topSafeY = isVertical ? Math.round(height * 0.14) : Math.round(height * 0.05);
  const bottomLimitY = isVertical ? Math.round(height * 0.78) : height - Math.round(height * 0.055);

  // Subtle top brand bar (editorial, zero bubble)
  const topScrim = ctx.createLinearGradient(0, 0, 0, topSafeY + 130);
  topScrim.addColorStop(0, 'rgba(4, 10, 24, 0.72)');
  topScrim.addColorStop(1, 'rgba(4, 10, 24, 0)');
  ctx.fillStyle = topScrim;
  ctx.fillRect(0, 0, width, topSafeY + 130);

  ctx.textBaseline = 'top';
  ctx.font = '800 26px "Plus Jakarta Sans", "Manrope", system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.fillText((options.brandName || 'CAMINHÕES À VENDA').toUpperCase(), padX, topSafeY);

  if (options.showBadge && options.badgeText.trim()) {
    const badge = options.badgeText.trim().toUpperCase();
    ctx.font = '800 22px "Plus Jakarta Sans", "Manrope", system-ui, sans-serif';
    const bw = ctx.measureText(badge).width + 32;
    const bx = width - padX - bw;
    ctx.fillStyle = '#facc15';
    ctx.fillRect(bx, topSafeY - 4, bw, 38);
    ctx.fillStyle = '#040a18';
    ctx.fillText(badge, bx + 16, topSafeY + 4);
  }

  // Bottom editorial overlay according to style
  if (options.style === 'faixa') {
    const bandHeight = isVertical ? 360 : 300;
    const bandTop = bottomLimitY - bandHeight + (isVertical ? 120 : 40);
    ctx.fillStyle = 'rgba(5, 12, 29, 0.92)';
    ctx.fillRect(0, bandTop, width, height - bandTop);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(0, bandTop, width, 4);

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

  // Editorial or Clean scrim
  const scrimTop = options.style === 'limpo' ? Math.round(height * 0.62) : Math.round(height * 0.48);
  const bottomScrim = ctx.createLinearGradient(0, scrimTop, 0, height);
  bottomScrim.addColorStop(0, 'rgba(4, 10, 24, 0)');
  bottomScrim.addColorStop(0.45, 'rgba(4, 10, 24, 0.72)');
  bottomScrim.addColorStop(1, 'rgba(4, 10, 24, 0.96)');
  ctx.fillStyle = bottomScrim;
  ctx.fillRect(0, scrimTop, width, height - scrimTop);

  // Compute bottom-up stack inside safe zone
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

  if (options.style !== 'limpo' && options.showQuickCaption && options.quickCaption.trim()) {
    ctx.font = '500 24px "Plus Jakarta Sans", "Manrope", system-ui, sans-serif';
    const capLines = wrapTextLines(ctx, options.quickCaption, width - padX * 2, 2);
    cursorY -= capLines.length * 32 + 10;
    ctx.fillStyle = 'rgba(226, 232, 240, 0.92)';
    capLines.forEach((line, idx) => {
      ctx.fillText(line, padX, cursorY + idx * 32);
    });
    cursorY -= 10;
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
