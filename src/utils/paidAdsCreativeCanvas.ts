import type { TruckItem } from '../types';

export type PaidAdCreativeFormat = 'feed_square' | 'stories_vertical';

export interface PaidAdCreativeOptions {
  format: PaidAdCreativeFormat;
  badgeText?: string;
  headlineOverride?: string;
  ctaText?: string;
  sitePhone?: string;
}

const FORMAT_DIMENSIONS: Record<PaidAdCreativeFormat, { width: number; height: number }> = {
  feed_square: { width: 1080, height: 1080 },
  stories_vertical: { width: 1080, height: 1920 },
};

function formatCurrencyBrl(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(Math.max(0, Math.round(value || 0)));
}

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    if (!src.startsWith('data:') && !src.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    const timer = window.setTimeout(() => resolve(null), 5000);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

function drawRoundedRect(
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

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number
) {
  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const boxRatio = dw / Math.max(1, dh);
  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;

  if (imgRatio > boxRatio) {
    sw = img.naturalHeight * boxRatio;
    sx = (img.naturalWidth - sw) / 2;
  } else {
    sh = img.naturalWidth / boxRatio;
    sy = (img.naturalHeight - sh) / 2;
  }

  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        const rest = [current, ...words.slice(i + 1)].join(' ');
        let clipped = rest;
        while (clipped.length > 3 && ctx.measureText(`${clipped}…`).width > maxWidth) {
          clipped = clipped.slice(0, -1).trimEnd();
        }
        lines.push(clipped !== rest ? `${clipped}…` : clipped);
        return lines;
      }
    }
  }
  lines.push(current);
  return lines.slice(0, maxLines);
}

export async function renderPaidAdCreativeDataUrl(
  truck: TruckItem,
  options: PaidAdCreativeOptions
): Promise<string> {
  const { width, height } = FORMAT_DIMENSIONS[options.format];
  const isVertical = options.format === 'stories_vertical';

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas indisponível no navegador.');

  // Deep navy base
  const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
  bgGrad.addColorStop(0, '#07122b');
  bgGrad.addColorStop(1, '#0d1f47');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Vehicle photo area
  const photoTop = isVertical ? 170 : 120;
  const photoHeight = isVertical ? 960 : 540;
  const sidePad = 56;
  const photoW = width - sidePad * 2;

  const photoSrc =
    truck.imagens?.find((i) => i.principal)?.image_url || truck.imagens?.[0]?.image_url || '';
  const loadedImg = await loadImageSafe(photoSrc);

  ctx.save();
  drawRoundedRect(ctx, sidePad, photoTop, photoW, photoHeight, 32);
  ctx.clip();
  if (loadedImg) {
    drawCoverImage(ctx, loadedImg, sidePad, photoTop, photoW, photoHeight);
    // Subtle bottom vignette inside photo
    const photoGrad = ctx.createLinearGradient(0, photoTop + photoHeight * 0.55, 0, photoTop + photoHeight);
    photoGrad.addColorStop(0, 'rgba(7,18,43,0)');
    photoGrad.addColorStop(1, 'rgba(7,18,43,0.72)');
    ctx.fillStyle = photoGrad;
    ctx.fillRect(sidePad, photoTop, photoW, photoHeight);
  } else {
    const fallbackGrad = ctx.createLinearGradient(sidePad, photoTop, sidePad + photoW, photoTop + photoHeight);
    fallbackGrad.addColorStop(0, '#132856');
    fallbackGrad.addColorStop(1, '#1e3a8a');
    ctx.fillStyle = fallbackGrad;
    ctx.fillRect(sidePad, photoTop, photoW, photoHeight);
  }
  ctx.restore();

  // Photo border
  ctx.strokeStyle = 'rgba(147, 197, 253, 0.35)';
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, sidePad, photoTop, photoW, photoHeight, 32);
  ctx.stroke();

  // Top Header Brand Bar
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 32px "Outfit", "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('CAMINHÕES À VENDA', sidePad, isVertical ? 108 : 78);

  const badgeLabel = (
    options.badgeText ||
    (truck.abaixo_fipe ? 'ABAIXO DA FIPE' : truck.destaque ? 'DESTAQUE NO PORTAL' : 'ANÚNCIO DISPONÍVEL')
  )
    .toUpperCase()
    .slice(0, 26);

  ctx.font = '800 22px "Plus Jakarta Sans", Arial, sans-serif';
  const badgeW = Math.min(420, ctx.measureText(badgeLabel).width + 44);
  const badgeX = width - sidePad - badgeW;
  const badgeY = isVertical ? 68 : 42;
  drawRoundedRect(ctx, badgeX, badgeY, badgeW, 50, 14);
  ctx.fillStyle = truck.abaixo_fipe ? '#facc15' : '#1877f2';
  ctx.fill();
  ctx.fillStyle = truck.abaixo_fipe ? '#0a1633' : '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(badgeLabel, badgeX + badgeW / 2, badgeY + 33);
  ctx.textAlign = 'left';

  // Price ribbon overlapping bottom of photo
  const priceText = truck.preco > 0 ? formatCurrencyBrl(truck.preco) : 'Sob consulta';
  const fipeDiff =
    truck.preco_fipe && truck.preco > 0 && truck.preco_fipe > truck.preco
      ? truck.preco_fipe - truck.preco
      : 0;

  const priceBoxY = photoTop + photoHeight - 62;
  ctx.font = '900 54px "Outfit", Arial, sans-serif';
  const priceTextW = ctx.measureText(priceText).width;
  const priceBoxW = Math.min(photoW - 40, priceTextW + 76);
  drawRoundedRect(ctx, sidePad + 28, priceBoxY, priceBoxW, 102, 24);
  ctx.fillStyle = '#16a34a';
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillText(priceText, sidePad + 66, priceBoxY + 69);

  if (fipeDiff > 0) {
    const fipeChipText = `-${formatCurrencyBrl(fipeDiff)} vs FIPE`;
    ctx.font = '800 24px "Plus Jakarta Sans", Arial, sans-serif';
    const chipW = ctx.measureText(fipeChipText).width + 36;
    const chipX = Math.min(width - sidePad - chipW - 20, sidePad + 28 + priceBoxW + 18);
    if (chipX + chipW <= width - sidePad) {
      drawRoundedRect(ctx, chipX, priceBoxY + 24, chipW, 54, 16);
      ctx.fillStyle = '#facc15';
      ctx.fill();
      ctx.fillStyle = '#0a1633';
      ctx.fillText(fipeChipText, chipX + 18, priceBoxY + 59);
    }
  }

  // Title & Specs Block
  const contentTop = priceBoxY + 148;
  const headlineText = (options.headlineOverride || truck.titulo).trim();
  ctx.fillStyle = '#ffffff';
  ctx.font = isVertical
    ? '900 56px "Outfit", Arial, sans-serif'
    : '900 44px "Outfit", Arial, sans-serif';
  const titleLines = wrapLines(ctx, headlineText, width - sidePad * 2, 2);
  titleLines.forEach((line, i) => {
    ctx.fillText(line, sidePad, contentTop + i * (isVertical ? 68 : 52));
  });

  // Specs chips row
  const specsY = contentTop + titleLines.length * (isVertical ? 68 : 52) + 28;
  const specs = [
    `${truck.ano_fabricacao}/${truck.ano_modelo}`,
    truck.quilometragem > 0 ? `${truck.quilometragem.toLocaleString('pt-BR')} km` : 'Novo / Sem uso',
    `${truck.cidade}/${truck.estado}`,
    truck.tracao || null,
  ].filter(Boolean) as string[];

  ctx.font = '700 25px "Plus Jakarta Sans", Arial, sans-serif';
  let cursorX = sidePad;
  let cursorY = specsY;
  for (const spec of specs) {
    const w = ctx.measureText(spec).width + 36;
    if (cursorX + w > width - sidePad) {
      cursorX = sidePad;
      cursorY += 58;
    }
    drawRoundedRect(ctx, cursorX, cursorY, w, 46, 12);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(147, 197, 253, 0.3)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(spec, cursorX + 18, cursorY + 31);
    cursorX += w + 14;
  }

  // CTA Button Bar
  const ctaY = isVertical ? height - 290 : height - 150;
  const ctaH = isVertical ? 96 : 76;
  drawRoundedRect(ctx, sidePad, ctaY, width - sidePad * 2, ctaH, 22);
  ctx.fillStyle = '#1877f2';
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = isVertical
    ? '800 34px "Plus Jakarta Sans", Arial, sans-serif'
    : '800 28px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.textAlign = 'center';
  const ctaLabel =
    (options.ctaText || 'CHAMAR NO WHATSAPP E CONSULTAR DISPONIBILIDADE').trim().slice(0, 48);
  ctx.fillText(ctaLabel, width / 2, ctaY + ctaH / 2 + 11);
  ctx.textAlign = 'left';

  // Legal/Footer Note
  const footerY = isVertical ? height - 120 : height - 38;
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 20px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.textAlign = 'center';
  const footerLine = options.sitePhone
    ? `Anúncio publicado por anunciante independente · Atendimento: ${options.sitePhone}`
    : 'Anúncio publicado por anunciante independente · Negociação direta';
  ctx.fillText(footerLine, width / 2, footerY);
  ctx.textAlign = 'left';

  try {
    return canvas.toDataURL('image/png');
  } catch {
    // Fallback if cross-origin image tainted canvas: re-render cleanly without external image
    return renderPaidAdCreativeDataUrl(
      { ...truck, imagens: [] },
      options
    );
  }
}
