import type {
  CreativeAnimationFrameState,
  CreativeRenderAssets,
  CreativeStudioConfig,
  CreativeThemeSpec,
  ReelsTextAnimId,
} from './socialCreativeStudio';
import type { TruckSpecIconKind } from './truckSpecIcons';
import { drawSmartCenteredPhoto } from './smartPhotoFraming';

export interface ThemeSharedHelpers {
  dedupeSpecs: (
    specItems: readonly string[],
    headlineParts: {
      brandLine: string;
      modelHighlight: string;
      tractionSuffix: string;
      yearLine: string;
    }
  ) => string[];
  splitHeadline: (
    headline: string,
    specItems: string[]
  ) => {
    brandLine: string;
    modelHighlight: string;
    tractionSuffix: string;
    yearLine: string;
  };
  splitWordmark: (brandName: string) => { line1: string; line2: string };
  splitPrice: (priceText: string) => { prefix: string; amount: string };
  parseSpec: (raw: string) => {
    icon: TruckSpecIconKind;
    label?: string;
    value: string;
  };
  drawAnimatedStage: (
    ctx: CanvasRenderingContext2D,
    rx: number,
    ry: number,
    rw: number,
    rh: number,
    assets: CreativeRenderAssets,
    anim: CreativeAnimationFrameState | undefined,
    options: {
      useSmartFraming: boolean;
      zoomAmplitude: number;
      staticZoom: number;
      placeholderTop?: string;
      placeholderBottom?: string;
    }
  ) => void;
  drawStickerLogo: (
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement,
    x: number,
    y: number,
    size: number,
    options: {
      isLightSurface: boolean;
      accentColor: string;
      animProgress?: number;
      enableMotion?: boolean;
    }
  ) => void;
  drawSpecIcon: (
    ctx: CanvasRenderingContext2D,
    kind: TruckSpecIconKind,
    cx: number,
    cy: number,
    size: number,
    color: string,
    innerBg?: string
  ) => void;
  drawSheen: (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    sweepPhase: number,
    opacity?: number,
    tint?: string
  ) => void;
  drawFlares: (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    progress: number,
    accentHex: string,
    photoTopY: number,
    photoH: number
  ) => void;
  drawPhotoCounter: (
    ctx: CanvasRenderingContext2D,
    rightX: number,
    topY: number,
    s: (n: number) => number,
    label: string,
    accent: string,
    fontDisplay: string
  ) => void;
  drawReelsGuides: (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    s: (n: number) => number,
    accent: string,
    anim?: CreativeAnimationFrameState
  ) => void;
  getContrastColor: (hex: string) => string;
}

const FONT_DISPLAY = '"Plus Jakarta Sans", "Outfit", "Manrope", system-ui, -apple-system, sans-serif';
const FONT_MONO = '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number
): void {
  drawSmartCenteredPhoto(ctx, img, dx, dy, dw, dh, { role: 'thumbnail' });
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

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length >= maxLines - 1) {
        const rest = [current, ...words.slice(i + 1)].join(' ');
        let trimmed = rest;
        while (trimmed.length > 3 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
          trimmed = trimmed.slice(0, -1).trimEnd();
        }
        lines.push(trimmed === rest ? rest : `${trimmed}…`);
        return lines;
      }
    }
  }
  lines.push(current);
  return lines.slice(0, maxLines);
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function drawWhatsAppIconMini(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color = '#ffffff'
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(2.2, r * 0.16);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.84, Math.PI * 0.82, Math.PI * 2.58, false);
  ctx.lineTo(-r * 0.86, r * 0.84);
  ctx.closePath();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-r * 0.34, -r * 0.34);
  ctx.quadraticCurveTo(-r * 0.42, -r * 0.02, -r * 0.08, r * 0.26);
  ctx.quadraticCurveTo(r * 0.14, r * 0.42, r * 0.36, r * 0.32);
  ctx.lineTo(r * 0.44, r * 0.16);
  ctx.lineTo(r * 0.24, r * 0.06);
  ctx.lineTo(r * 0.14, r * 0.16);
  ctx.quadraticCurveTo(0, r * 0.1, -r * 0.14, -r * 0.12);
  ctx.lineTo(-r * 0.04, -r * 0.24);
  ctx.lineTo(-r * 0.18, -r * 0.42);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawQrFrame(
  ctx: CanvasRenderingContext2D,
  qrImage: HTMLImageElement,
  x: number,
  y: number,
  size: number,
  radius: number,
  borderColor: string,
  borderWidth: number
): void {
  const pad = Math.max(6, Math.round(size * 0.075));
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.32)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;
  drawRoundedRect(ctx, x, y, size, size, radius);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(qrImage, x + pad, y + pad, size - pad * 2, size - pad * 2);
  ctx.restore();

  ctx.save();
  drawRoundedRect(ctx, x, y, size, size, radius);
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = borderWidth;
  ctx.stroke();
  ctx.restore();
}

function drawThemeLogo(
  ctx: CanvasRenderingContext2D,
  assets: CreativeRenderAssets,
  x: number,
  y: number,
  size: number,
  accent: string,
  isLightSurface: boolean,
  helpers: ThemeSharedHelpers,
  anim?: CreativeAnimationFrameState
): void {
  if (assets.logo) {
    ctx.save();
    drawRoundedRect(ctx, x, y, size, size, Math.round(size * 0.2));
    ctx.clip();
    drawCover(ctx, assets.logo, x, y, size, size);
    ctx.restore();
    drawRoundedRect(ctx, x, y, size, size, Math.round(size * 0.2));
    ctx.strokeStyle = isLightSurface ? 'rgba(15, 23, 42, 0.18)' : `${accent}88`;
    ctx.lineWidth = 2;
    ctx.stroke();
    return;
  }
  if (assets.defaultBrandLogo) {
    helpers.drawStickerLogo(ctx, assets.defaultBrandLogo, x - size * 0.08, y - size * 0.08, size * 1.16, {
      isLightSurface,
      accentColor: accent,
      animProgress: anim?.progress,
      enableMotion: Boolean(anim?.showReflections),
    });
    return;
  }
  // Minimal crisp fallback monogram
  drawRoundedRect(ctx, x, y, size, size, Math.round(size * 0.22));
  ctx.fillStyle = accent;
  ctx.fill();
  ctx.fillStyle = helpers.getContrastColor(accent);
  ctx.font = `900 ${Math.round(size * 0.42)}px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CV', x + size / 2, y + size / 2 + 1);
  ctx.textAlign = 'left';
}

function drawReelsSceneFloatingCaption(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  s: (n: number) => number,
  caption: string,
  accent: string,
  anim: CreativeAnimationFrameState,
  helpers: ThemeSharedHelpers
): void {
  const mode: ReelsTextAnimId = anim.textAnim || 'dinamico';
  const slideIn = mode === 'fixo' ? 1 : easeOutCubic(Math.min(1, anim.slideProgress / 0.18));
  const dy = (1 - slideIn) * s(18);
  ctx.save();
  ctx.globalAlpha = slideIn;
  drawRoundedRect(ctx, x, y + dy, w, h, s(14));
  ctx.fillStyle = 'rgba(5, 11, 24, 0.88)';
  ctx.fill();
  if (anim.showReflections) {
    ctx.save();
    ctx.clip();
    helpers.drawSheen(ctx, x, y + dy, w, h, anim.slideProgress * 1.5, 0.26, '255, 255, 255');
    ctx.restore();
  }
  ctx.strokeStyle = accent;
  ctx.lineWidth = Math.max(1.8, s(2.4));
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${s(23)}px ${FONT_DISPLAY}`;
  ctx.textBaseline = 'middle';
  ctx.fillText(caption.slice(0, 40), x + s(20), y + dy + h / 2);
  ctx.restore();
}

function formatSpecDisplay(
  raw: string,
  helpers: ThemeSharedHelpers
): {
  icon: TruckSpecIconKind;
  primary: string;
  secondary?: string;
} {
  const parsed = helpers.parseSpec(raw);
  if (parsed.icon === 'location' && parsed.label && parsed.value) {
    return { icon: 'location', primary: parsed.label, secondary: parsed.value };
  }
  if (parsed.label) {
    return { icon: parsed.icon, primary: parsed.value, secondary: parsed.label };
  }
  return { icon: parsed.icon, primary: parsed.value };
}

// ============================================================================
// 1. SHOWROOM EXECUTIVO (showroom-obsidian)
// Luxury dark obsidian + brushed champagne/gold hairlines + asymmetric 2x2
// executive spec matrix + refined metallic investment dock.
// ============================================================================
export function drawShowroomObsidianFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  config: CreativeStudioConfig,
  assets: CreativeRenderAssets,
  theme: CreativeThemeSpec,
  helpers: ThemeSharedHelpers,
  anim?: CreativeAnimationFrameState
): void {
  const isVertical = height > width * 1.35;
  const isWide = width > height * 1.3;
  const isPortrait = height > width * 1.1 && !isVertical;
  const scale = width / 1080;
  const s = (n: number) => Math.round(n * scale);

  const accent = config.accentColor || theme.defaultAccent || '#eab308';
  const accentFg = helpers.getContrastColor(accent);
  const headlineParts = helpers.splitHeadline(config.headline, config.specItems);
  const specs = helpers.dedupeSpecs(config.specItems, headlineParts);
  const wordmark = helpers.splitWordmark(config.brandName);

  const textAnimMode: ReelsTextAnimId = anim?.textAnim || 'dinamico';
  const hasKinetic = Boolean(anim && textAnimMode !== 'fixo');
  const pAnim = anim ? anim.progress : 1;
  const enter = hasKinetic ? easeOutCubic(Math.min(1, pAnim * 7.5)) : 1;

  ctx.save();
  ctx.clearRect(0, 0, width, height);

  // Obsidian brushed charcoal-navy backdrop
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#04070f');
  bg.addColorStop(0.55, '#0a1222');
  bg.addColorStop(1, '#050812');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle architectural champagne hairline border framing entire canvas
  const outerMargin = s(18);
  ctx.strokeStyle = `${accent}35`;
  ctx.lineWidth = Math.max(1, s(1.5));
  drawRoundedRect(ctx, outerMargin, outerMargin, width - outerMargin * 2, height - outerMargin * 2, s(20));
  ctx.stroke();

  // Soft overhead executive spotlight glow
  const topSpot = ctx.createRadialGradient(width * 0.5, 0, s(20), width * 0.5, 0, width * 0.68);
  topSpot.addColorStop(0, `${accent}1e`);
  topSpot.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = topSpot;
  ctx.fillRect(0, 0, width, height * 0.42);

  const pad = isWide ? s(40) : s(48);

  // --- 16:9 WIDE EXECUTIVE SHOWROOM ---
  if (isWide) {
    const innerH = height - pad * 2;
    const photoW = Math.round((width - pad * 2) * 0.55);
    const infoX = pad + photoW + s(32);
    const infoW = width - pad - infoX;

    const showThumbs = config.showMosaic && assets.photos.length >= 2 && !anim;
    const thumbH = showThumbs ? s(92) : 0;
    const thumbGap = showThumbs ? s(12) : 0;
    const mainPhotoH = innerH - thumbH - thumbGap;

    ctx.save();
    drawRoundedRect(ctx, pad, pad, photoW, mainPhotoH, s(16));
    ctx.clip();
    helpers.drawAnimatedStage(ctx, pad, pad, photoW, mainPhotoH, assets, anim, {
      useSmartFraming: true,
      zoomAmplitude: 0.06,
      staticZoom: 1.01,
    });
    ctx.restore();
    drawRoundedRect(ctx, pad, pad, photoW, mainPhotoH, s(16));
    ctx.strokeStyle = `${accent}70`;
    ctx.lineWidth = s(2);
    ctx.stroke();

    if (config.kicker) {
      ctx.font = `800 ${s(16)}px ${FONT_DISPLAY}`;
      const kTxt = config.kicker.toUpperCase().slice(0, 26);
      const kw = ctx.measureText(kTxt).width + s(28);
      drawRoundedRect(ctx, pad + s(16), pad + s(16), kw, s(34), s(8));
      ctx.fillStyle = 'rgba(5, 9, 18, 0.86)';
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = s(1.5);
      ctx.stroke();
      ctx.fillStyle = accent;
      ctx.textBaseline = 'middle';
      ctx.fillText(kTxt, pad + s(30), pad + s(33));
    }

    if (showThumbs) {
      const extras = assets.photos.slice(1, 4);
      const tw = Math.floor((photoW - thumbGap * (extras.length - 1)) / extras.length);
      const ty = pad + mainPhotoH + thumbGap;
      extras.forEach((img, i) => {
        const tx = pad + i * (tw + thumbGap);
        ctx.save();
        drawRoundedRect(ctx, tx, ty, tw, thumbH, s(10));
        ctx.clip();
        drawCover(ctx, img, tx, ty, tw, thumbH);
        ctx.restore();
        drawRoundedRect(ctx, tx, ty, tw, thumbH, s(10));
        ctx.strokeStyle = `${accent}66`;
        ctx.lineWidth = s(1.5);
        ctx.stroke();
      });
    }

    // Right Luxury Info Column
    let y = pad;
    const logoSz = s(64);
    drawThemeLogo(ctx, assets, infoX, y, logoSz, accent, false, helpers, anim);
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${s(22)}px ${FONT_DISPLAY}`;
    ctx.fillText(wordmark.line1.toUpperCase(), infoX + logoSz + s(14), y + s(6));
    ctx.fillStyle = accent;
    ctx.font = `700 ${s(14)}px ${FONT_DISPLAY}`;
    ctx.fillText(wordmark.line2 || 'SHOWROOM EXECUTIVO', infoX + logoSz + s(14), y + s(34));
    y += logoSz + s(22);

    // Metallic horizontal rule
    const hr = ctx.createLinearGradient(infoX, y, infoX + infoW, y);
    hr.addColorStop(0, accent);
    hr.addColorStop(1, 'rgba(255,255,255,0.06)');
    ctx.fillStyle = hr;
    ctx.fillRect(infoX, y, infoW, s(2));
    y += s(20);

    // Brand eyebrow + Model display
    if (headlineParts.brandLine) {
      ctx.fillStyle = '#94a3b8';
      ctx.font = `800 ${s(18)}px ${FONT_DISPLAY}`;
      ctx.fillText(headlineParts.brandLine.toUpperCase(), infoX, y);
      y += s(26);
    }
    let mFont = s(38);
    const fullModel = [headlineParts.modelHighlight, headlineParts.tractionSuffix].filter(Boolean).join(' ');
    ctx.font = `900 ${mFont}px ${FONT_DISPLAY}`;
    while (mFont > s(22) && ctx.measureText(fullModel).width > infoW) {
      mFont -= 2;
      ctx.font = `900 ${mFont}px ${FONT_DISPLAY}`;
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillText(fullModel, infoX, y);
    y += Math.round(mFont * 1.12);

    if (headlineParts.yearLine) {
      ctx.fillStyle = accent;
      ctx.font = `800 ${s(20)}px ${FONT_MONO}`;
      ctx.fillText(headlineParts.yearLine.toUpperCase(), infoX, y);
      y += s(34);
    }

    // 2x2 Brushed Spec Matrix with Vector Icons
    const cellW = Math.floor((infoW - s(12)) / 2);
    const cellH = s(50);
    specs.slice(0, 4).forEach((raw, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const cx = infoX + col * (cellW + s(12));
      const cy = y + row * (cellH + s(10));
      const sp = formatSpecDisplay(raw, helpers);

      drawRoundedRect(ctx, cx, cy, cellW, cellH, s(10));
      ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
      ctx.lineWidth = s(1.2);
      ctx.stroke();

      helpers.drawSpecIcon(ctx, sp.icon, cx + s(22), cy + cellH / 2, s(22), accent);
      ctx.fillStyle = '#f8fafc';
      ctx.font = `700 ${s(16)}px ${FONT_DISPLAY}`;
      ctx.textBaseline = 'middle';
      const labelTxt = sp.secondary && sp.icon === 'location' ? `${sp.primary}/${sp.secondary}` : sp.primary;
      ctx.fillText(labelTxt.slice(0, 18), cx + s(40), cy + cellH / 2);
    });

    // Bottom Dock: Price + WhatsApp + QR
    const bottomY = height - pad;
    const qrSz = config.showQrCode && assets.qrImage ? s(108) : 0;
    const dockW = qrSz > 0 ? infoW - qrSz - s(16) : infoW;

    if (config.showPrice) {
      ctx.fillStyle = '#94a3b8';
      ctx.font = `700 ${s(12)}px ${FONT_MONO}`;
      ctx.textBaseline = 'alphabetic';
      ctx.fillText('VALOR DO INVESTIMENTO', infoX, bottomY - s(112));
      ctx.fillStyle = accent;
      ctx.font = `900 ${s(44)}px ${FONT_DISPLAY}`;
      ctx.fillText(config.priceText, infoX, bottomY - s(68));
    }

    const ctaH = s(52);
    drawRoundedRect(ctx, infoX, bottomY - ctaH, dockW, ctaH, s(12));
    ctx.fillStyle = '#16a34a';
    ctx.fill();
    drawWhatsAppIconMini(ctx, infoX + s(26), bottomY - ctaH / 2, s(14));
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${s(19)}px ${FONT_DISPLAY}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(`WhatsApp ${config.whatsapp}`, infoX + s(48), bottomY - ctaH / 2);

    if (qrSz > 0 && assets.qrImage) {
      drawQrFrame(ctx, assets.qrImage, width - pad - qrSz, bottomY - qrSz, qrSz, s(12), accent, s(2.5));
    }

    ctx.restore();
    return;
  }

  // --- VERTICAL (9:16), PORTRAIT (4:5), SQUARE (1:1) EXECUTIVE ARCHITECTURE ---
  const contentW = width - pad * 2;
  const topSafe = isVertical ? s(88) : isPortrait ? s(44) : s(36);
  const bottomSafe = isVertical ? s(78) : isPortrait ? s(40) : s(32);

  // 1. Refined Executive Masthead (3D Sticker Logo + Tracked Uppercase Wordmark + "SHOWROOM EXECUTIVO")
  const headerH = isVertical ? s(112) : isPortrait ? s(86) : s(74);
  const logoSz = isVertical ? s(98) : isPortrait ? s(78) : s(66);
  drawThemeLogo(ctx, assets, pad, topSafe + Math.round((headerH - logoSz) / 2), logoSz, accent, false, helpers, anim);

  ctx.textBaseline = 'top';
  const wmX = pad + logoSz + s(18);
  const wmY = topSafe + Math.round(headerH * 0.16);
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${isVertical ? s(34) : isPortrait ? s(27) : s(23)}px ${FONT_DISPLAY}`;
  ctx.fillText((config.brandName || 'Caminhões à Venda').toUpperCase().slice(0, 24), wmX, wmY);
  ctx.fillStyle = accent;
  ctx.font = `700 ${isVertical ? s(18) : s(14)}px ${FONT_MONO}`;
  ctx.fillText('SHOWROOM EXECUTIVO  ·  PROCEDÊNCIA VERIFICADA', wmX, wmY + (isVertical ? s(42) : s(32)));

  // Metallic hairline under masthead
  const lineY = topSafe + headerH + s(8);
  const mastLine = ctx.createLinearGradient(pad, lineY, width - pad, lineY);
  mastLine.addColorStop(0, accent);
  mastLine.addColorStop(0.65, `${accent}55`);
  mastLine.addColorStop(1, 'rgba(255,255,255,0.06)');
  ctx.fillStyle = mastLine;
  ctx.fillRect(pad, lineY, contentW, Math.max(1.5, s(2)));

  // Calculate lower stack heights bottom-up so Hero Photo always gets maximum crisp space
  const useMosaic = config.showMosaic && assets.photos.length >= 2 && !anim;
  const dockH = isVertical ? s(226) : isPortrait ? s(168) : s(140);
  const infoBlockH = isVertical ? s(266) : isPortrait ? s(200) : s(166);
  const mosaicH = useMosaic ? (isVertical ? s(174) : isPortrait ? s(126) : s(102)) : 0;
  const gap = isVertical ? s(22) : isPortrait ? s(15) : s(12);

  const dockY = height - bottomSafe - dockH;
  const infoY = dockY - gap - infoBlockH;
  const mosaicY = useMosaic ? infoY - gap - mosaicH : infoY;
  const photoTopY = lineY + (isVertical ? s(20) : s(14));
  const photoBottomY = useMosaic ? mosaicY - gap : infoY - gap;
  const photoH = Math.max(s(220), photoBottomY - photoTopY);

  // 2. Precision-Framed Hero Photography with Subtle Metallic Border
  ctx.save();
  drawRoundedRect(ctx, pad, photoTopY, contentW, photoH, s(22));
  ctx.clip();
  helpers.drawAnimatedStage(ctx, pad, photoTopY, contentW, photoH, assets, anim, {
    useSmartFraming: true,
    zoomAmplitude: 0.065,
    staticZoom: 1.0,
    placeholderTop: '#162036',
    placeholderBottom: '#070b14',
  });
  // Subtle lower obsidian gradient feather inside photo
  const pVignette = ctx.createLinearGradient(0, photoBottomY - s(110), 0, photoBottomY);
  pVignette.addColorStop(0, 'rgba(4, 7, 15, 0)');
  pVignette.addColorStop(1, 'rgba(4, 7, 15, 0.55)');
  ctx.fillStyle = pVignette;
  ctx.fillRect(pad, photoBottomY - s(110), contentW, s(110));
  ctx.restore();

  // Brushed gold frame
  drawRoundedRect(ctx, pad, photoTopY, contentW, photoH, s(22));
  ctx.strokeStyle = `${accent}88`;
  ctx.lineWidth = s(2.5);
  ctx.stroke();

  // Minimalist Glassmorphic Status Tag top-left inside photo
  if (config.kicker) {
    const kTxt = config.kicker.toUpperCase().slice(0, 28);
    const kFont = isVertical ? s(22) : s(17);
    ctx.font = `800 ${kFont}px ${FONT_DISPLAY}`;
    const kw = Math.min(contentW - s(48), ctx.measureText(kTxt).width + s(44));
    const kh = isVertical ? s(48) : s(38);
    const kx = pad + s(20);
    const ky = photoTopY + s(20);
    ctx.save();
    drawRoundedRect(ctx, kx, ky, kw, kh, s(10));
    ctx.fillStyle = 'rgba(4, 7, 15, 0.84)';
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = s(2);
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.fillRect(kx + s(12), ky + s(10), s(5), kh - s(20));
    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'middle';
    ctx.fillText(kTxt, kx + s(26), ky + kh / 2 + s(1));
    ctx.restore();
  }

  if (anim?.photoCounterLabel) {
    helpers.drawPhotoCounter(ctx, pad + contentW - s(20), photoTopY + s(20), s, anim.photoCounterLabel, accent, FONT_DISPLAY);
  }
  if (anim?.sceneCaption) {
    drawReelsSceneFloatingCaption(
      ctx,
      pad + s(20),
      photoBottomY - s(76),
      contentW - s(40),
      s(58),
      s,
      anim.sceneCaption,
      accent,
      anim,
      helpers
    );
  }

  // 3. Optional Brushed-Gold Multi-Angle Strip
  if (useMosaic) {
    const extras = assets.photos.slice(1, 4);
    const mGap = s(14);
    const tw = Math.floor((contentW - mGap * (extras.length - 1)) / extras.length);
    extras.forEach((img, idx) => {
      const tx = pad + idx * (tw + mGap);
      ctx.save();
      drawRoundedRect(ctx, tx, mosaicY, tw, mosaicH, s(14));
      ctx.clip();
      drawCover(ctx, img, tx, mosaicY, tw, mosaicH);
      ctx.restore();
      drawRoundedRect(ctx, tx, mosaicY, tw, mosaicH, s(14));
      ctx.strokeStyle = `${accent}66`;
      ctx.lineWidth = s(2);
      ctx.stroke();
    });
  }

  // 4. Asymmetric Executive Split: Sculpted Title (Left 48%) | 2x2 Vector-Icon Spec Matrix (Right 52%)
  const leftW = Math.round(contentW * 0.47);
  const rightX = pad + leftW + s(22);
  const rightW = contentW - leftW - s(22);

  ctx.save();
  ctx.globalAlpha = hasKinetic ? Math.max(0.15, enter) : 1;
  const dy = hasKinetic ? (1 - enter) * s(22) : 0;

  // Vertical metallic champagne separator
  const sepGrad = ctx.createLinearGradient(rightX - s(11), infoY, rightX - s(11), infoY + infoBlockH);
  sepGrad.addColorStop(0, 'rgba(255,255,255,0)');
  sepGrad.addColorStop(0.5, `${accent}99`);
  sepGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sepGrad;
  ctx.fillRect(rightX - s(11), infoY + s(8), s(2), infoBlockH - s(16));

  let ty = infoY + s(8) + dy;
  ctx.textBaseline = 'top';
  if (headlineParts.brandLine) {
    ctx.fillStyle = '#94a3b8';
    ctx.font = `800 ${isVertical ? s(28) : isPortrait ? s(22) : s(19)}px ${FONT_DISPLAY}`;
    ctx.fillText(headlineParts.brandLine.toUpperCase(), pad, ty);
    ty += isVertical ? s(38) : isPortrait ? s(28) : s(24);
  }

  let mFont = isVertical ? s(68) : isPortrait ? s(52) : s(42);
  ctx.font = `900 ${mFont}px ${FONT_DISPLAY}`;
  while (mFont > s(26) && ctx.measureText(headlineParts.modelHighlight).width > leftW) {
    mFont -= 2;
    ctx.font = `900 ${mFont}px ${FONT_DISPLAY}`;
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillText(headlineParts.modelHighlight, pad, ty);
  ty += Math.round(mFont * 1.06);

  // Inline metallic accent Traction + Year badge
  const metaLine = [headlineParts.tractionSuffix.toUpperCase(), headlineParts.yearLine]
    .filter(Boolean)
    .join('  ·  ');
  if (metaLine) {
    ctx.fillStyle = accent;
    ctx.font = `800 ${isVertical ? s(30) : isPortrait ? s(23) : s(19)}px ${FONT_MONO}`;
    ctx.fillText(metaLine, pad, ty + s(4));
  }

  // Right 2x2 Precision Technical Grid with Vector Icons
  const gridGap = isVertical ? s(14) : s(10);
  const cellW = Math.floor((rightW - gridGap) / 2);
  const cellH = Math.floor((infoBlockH - gridGap - s(12)) / 2);
  const iconSz = Math.round(cellH * 0.36);

  specs.slice(0, 4).forEach((raw, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const cx = rightX + col * (cellW + gridGap);
    const cy = infoY + s(6) + row * (cellH + gridGap) + dy;
    const sp = formatSpecDisplay(raw, helpers);

    drawRoundedRect(ctx, cx, cy, cellW, cellH, s(14));
    ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.11)';
    ctx.lineWidth = s(1.5);
    ctx.stroke();

    helpers.drawSpecIcon(ctx, sp.icon, cx + s(26), cy + cellH * 0.5, iconSz, accent);

    const txtX = cx + s(48);
    const txtMaxW = cellW - s(56);
    const disp = sp.secondary && sp.icon === 'location' ? `${sp.primary}/${sp.secondary}` : sp.primary;
    let tf = isVertical ? s(22) : isPortrait ? s(18) : s(15.5);
    ctx.font = `700 ${tf}px ${FONT_DISPLAY}`;
    while (tf > s(12) && ctx.measureText(disp).width > txtMaxW) {
      tf -= 1;
      ctx.font = `700 ${tf}px ${FONT_DISPLAY}`;
    }
    ctx.fillStyle = '#f8fafc';
    ctx.textBaseline = 'middle';
    ctx.fillText(disp, txtX, cy + cellH * 0.5 + s(1));
  });
  ctx.restore();

  // 5. Luxury Obsidian Investment & Conversion Dock
  ctx.save();
  drawRoundedRect(ctx, pad, dockY, contentW, dockH, s(22));
  const dockGrad = ctx.createLinearGradient(pad, dockY, pad + contentW, dockY + dockH);
  dockGrad.addColorStop(0, '#0d172c');
  dockGrad.addColorStop(1, '#081020');
  ctx.fillStyle = dockGrad;
  ctx.fill();
  ctx.strokeStyle = `${accent}75`;
  ctx.lineWidth = s(2.2);
  ctx.stroke();

  if (anim?.showReflections) {
    ctx.save();
    ctx.clip();
    helpers.drawSheen(ctx, pad, dockY, contentW, dockH, anim.progress * 2.8, 0.28, '255, 245, 200');
    ctx.restore();
  }

  const qrSize = config.showQrCode && assets.qrImage ? dockH - s(32) : 0;
  const dockPad = s(26);
  const leftDockW = qrSize > 0 ? contentW - qrSize - dockPad * 2 - s(20) : contentW - dockPad * 2;

  if (config.showPrice) {
    ctx.fillStyle = '#94a3b8';
    ctx.font = `700 ${isVertical ? s(18) : s(14)}px ${FONT_MONO}`;
    ctx.textBaseline = 'top';
    ctx.fillText(
      config.fipeCompareText ? config.fipeCompareText.toUpperCase().slice(0, 34) : 'INVESTIMENTO · PRONTA ENTREGA',
      pad + dockPad,
      dockY + s(20)
    );

    let pFont = isVertical ? s(68) : isPortrait ? s(52) : s(44);
    ctx.font = `900 ${pFont}px ${FONT_DISPLAY}`;
    while (pFont > s(28) && ctx.measureText(config.priceText).width > leftDockW) {
      pFont -= 2;
      ctx.font = `900 ${pFont}px ${FONT_DISPLAY}`;
    }
    const pGrad = ctx.createLinearGradient(pad, dockY + s(42), pad, dockY + s(42) + pFont);
    pGrad.addColorStop(0, '#fef08a');
    pGrad.addColorStop(0.55, accent);
    pGrad.addColorStop(1, accent);
    ctx.fillStyle = pGrad;
    ctx.fillText(config.priceText, pad + dockPad, dockY + (isVertical ? s(46) : s(36)));
  } else {
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${isVertical ? s(34) : s(26)}px ${FONT_DISPLAY}`;
    ctx.textBaseline = 'top';
    ctx.fillText('Condição Exclusiva de Showroom', pad + dockPad, dockY + s(28));
  }

  // Sleek Emerald WhatsApp Action Pill inside Dock
  const waBtnH = isVertical ? s(62) : isPortrait ? s(48) : s(42);
  const waBtnY = dockY + dockH - waBtnH - s(18);
  const waBtnW = Math.min(leftDockW, s(560));
  drawRoundedRect(ctx, pad + dockPad, waBtnY, waBtnW, waBtnH, waBtnH / 2);
  const waG = ctx.createLinearGradient(pad + dockPad, waBtnY, pad + dockPad + waBtnW, waBtnY);
  waG.addColorStop(0, '#16a34a');
  waG.addColorStop(1, '#15803d');
  ctx.fillStyle = waG;
  ctx.fill();
  ctx.strokeStyle = 'rgba(134, 239, 172, 0.55)';
  ctx.lineWidth = s(1.6);
  ctx.stroke();

  drawWhatsAppIconMini(ctx, pad + dockPad + s(30), waBtnY + waBtnH / 2, Math.round(waBtnH * 0.28));
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${isVertical ? s(24) : isPortrait ? s(19) : s(16.5)}px ${FONT_DISPLAY}`;
  ctx.textBaseline = 'middle';
  ctx.fillText(`WhatsApp  ${config.whatsapp}`, pad + dockPad + s(58), waBtnY + waBtnH / 2 + s(1));

  if (qrSize > 0 && assets.qrImage) {
    drawQrFrame(
      ctx,
      assets.qrImage,
      pad + contentW - qrSize - s(16),
      dockY + s(16),
      qrSize,
      s(16),
      accent,
      s(3)
    );
  }
  ctx.restore();

  if (anim?.showReflections) {
    helpers.drawFlares(ctx, width, height, anim.progress, accent, photoTopY, photoH);
  }
  helpers.drawReelsGuides(ctx, width, height, s, accent, anim);
  ctx.restore();
}

// ============================================================================
// 2. FEIRÃO DE OFERTA (oferta-whatsapp)
// High-urgency Brazilian commercial "Feirão Relâmpago" layout: bold diagonal
// slash header, giant angled emerald/gold price blast, direct WhatsApp action bar.
// ============================================================================
export function drawFeiraoOfertaFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  config: CreativeStudioConfig,
  assets: CreativeRenderAssets,
  theme: CreativeThemeSpec,
  helpers: ThemeSharedHelpers,
  anim?: CreativeAnimationFrameState
): void {
  const isVertical = height > width * 1.35;
  const isWide = width > height * 1.3;
  const isPortrait = height > width * 1.1 && !isVertical;
  const scale = width / 1080;
  const s = (n: number) => Math.round(n * scale);

  const accent = config.accentColor || theme.defaultAccent || '#22c55e';
  const accentFg = helpers.getContrastColor(accent);
  const headlineParts = helpers.splitHeadline(config.headline, config.specItems);
  const specs = helpers.dedupeSpecs(config.specItems, headlineParts);
  const priceParts = helpers.splitPrice(config.priceText);
  const wordmark = helpers.splitWordmark(config.brandName);

  ctx.save();
  ctx.clearRect(0, 0, width, height);

  // Deep energetic racing-emerald & dark-navy diagonal backdrop
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#041224');
  bg.addColorStop(0.55, '#072235');
  bg.addColorStop(1, '#03151e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Bold diagonal energy rays in background
  ctx.save();
  ctx.fillStyle = `${accent}14`;
  ctx.beginPath();
  ctx.moveTo(width * 0.58, 0);
  ctx.lineTo(width, 0);
  ctx.lineTo(width * 0.72, height);
  ctx.lineTo(width * 0.34, height);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  const pad = isWide ? s(34) : s(32);

  // --- 16:9 WIDE FEIRÃO BANNER ---
  if (isWide) {
    const photoW = Math.round(width * 0.54);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(photoW + s(34), 0);
    ctx.lineTo(photoW - s(24), height);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.clip();
    helpers.drawAnimatedStage(ctx, 0, 0, photoW + s(34), height, assets, anim, {
      useSmartFraming: true,
      zoomAmplitude: 0.06,
      staticZoom: 1.02,
    });
    ctx.restore();

    // Bold diagonal neon-green/accent power divider slash
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(photoW + s(26), 0);
    ctx.lineTo(photoW + s(40), 0);
    ctx.lineTo(photoW - s(18), height);
    ctx.lineTo(photoW - s(32), height);
    ctx.closePath();
    ctx.fill();

    // Top-left Feirão flash tag over photo
    if (config.kicker) {
      const kTxt = config.kicker.toUpperCase().slice(0, 26);
      ctx.font = `italic 900 ${s(18)}px ${FONT_DISPLAY}`;
      const kw = ctx.measureText(kTxt).width + s(40);
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(0, s(26));
      ctx.lineTo(kw, s(26));
      ctx.lineTo(kw - s(16), s(68));
      ctx.lineTo(0, s(68));
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#04122d';
      ctx.textBaseline = 'middle';
      ctx.fillText(kTxt, s(20), s(47));
    }

    // Right Commercial Offer Column
    const infoX = photoW + s(48);
    const infoW = width - infoX - s(28);
    let y = s(24);
    drawThemeLogo(ctx, assets, infoX, y, s(56), accent, false, helpers, anim);
    ctx.fillStyle = '#ffffff';
    ctx.font = `italic 900 ${s(21)}px ${FONT_DISPLAY}`;
    ctx.textBaseline = 'top';
    ctx.fillText(wordmark.line1, infoX + s(68), y + s(4));
    ctx.fillStyle = accent;
    ctx.font = `italic 800 ${s(15)}px ${FONT_DISPLAY}`;
    ctx.fillText('FEIRÃO DE OFERTAS', infoX + s(68), y + s(30));
    y += s(74);

    // Title
    ctx.fillStyle = '#ffffff';
    ctx.font = `italic 900 ${s(32)}px ${FONT_DISPLAY}`;
    const hLines = wrapLines(ctx, config.headline, infoW, 2);
    hLines.forEach((line) => {
      ctx.fillText(line, infoX, y);
      y += s(38);
    });
    y += s(10);

    // Compact icon spec chips
    const spW = Math.floor((infoW - s(10)) / 2);
    specs.slice(0, 4).forEach((raw, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const cx = infoX + col * (spW + s(10));
      const cy = y + row * s(44);
      const sp = formatSpecDisplay(raw, helpers);
      drawRoundedRect(ctx, cx, cy, spW, s(36), s(8));
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fill();
      helpers.drawSpecIcon(ctx, sp.icon, cx + s(18), cy + s(18), s(18), '#facc15');
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 ${s(14.5)}px ${FONT_DISPLAY}`;
      ctx.textBaseline = 'middle';
      const txt = sp.secondary && sp.icon === 'location' ? `${sp.primary}/${sp.secondary}` : sp.primary;
      ctx.fillText(txt.slice(0, 17), cx + s(34), cy + s(18));
    });

    // Bottom Slanted Price + WhatsApp + QR
    const qrSz = config.showQrCode && assets.qrImage ? s(96) : 0;
    const barW = qrSz > 0 ? infoW - qrSz - s(14) : infoW;
    const bottomY = height - s(24);

    if (config.showPrice) {
      const pH = s(72);
      const pY = bottomY - s(62) - pH - s(12);
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(infoX + s(12), pY);
      ctx.lineTo(infoX + barW, pY);
      ctx.lineTo(infoX + barW - s(12), pY + pH);
      ctx.lineTo(infoX, pY + pH);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = accentFg;
      ctx.font = `italic 900 ${s(40)}px ${FONT_DISPLAY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(config.priceText, infoX + barW / 2, pY + pH / 2 + s(2));
      ctx.textAlign = 'left';
    }

    const waH = s(52);
    drawRoundedRect(ctx, infoX, bottomY - waH, barW, waH, s(12));
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    drawWhatsAppIconMini(ctx, infoX + s(26), bottomY - waH / 2, s(14), '#15803d');
    ctx.fillStyle = '#04122d';
    ctx.font = `900 ${s(18)}px ${FONT_DISPLAY}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(config.whatsapp, infoX + s(48), bottomY - waH / 2);

    if (qrSz > 0 && assets.qrImage) {
      drawQrFrame(ctx, assets.qrImage, width - s(28) - qrSz, bottomY - qrSz, qrSz, s(12), accent, s(3));
    }

    ctx.restore();
    return;
  }

  // --- 9:16, 4:5, 1:1 FEIRÃO DE OFERTA ARCHITECTURE ---
  const contentW = width - pad * 2;
  const headerH = isVertical ? s(188) : isPortrait ? s(144) : s(118);

  // 1. Bold Slanted Commercial Top Header Banner
  ctx.save();
  ctx.fillStyle = '#031326';
  ctx.fillRect(0, 0, width, headerH);

  // High-impact diagonal right wedge ("FEIRÃO DE OFERTA!")
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(width * 0.64, 0);
  ctx.lineTo(width, 0);
  ctx.lineTo(width, headerH);
  ctx.lineTo(width * 0.56, headerH);
  ctx.closePath();
  ctx.fill();

  // Sharp yellow racing underline across bottom of header
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, headerH - s(6), width, s(6));

  const logoSz = isVertical ? s(146) : isPortrait ? s(114) : s(94);
  drawThemeLogo(ctx, assets, pad - s(6), Math.round((headerH - logoSz) * 0.46), logoSz, accent, false, helpers, anim);

  const wmX = pad + logoSz + s(6);
  const wmY = isVertical ? s(34) : isPortrait ? s(24) : s(18);
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#ffffff';
  ctx.font = `italic 900 ${isVertical ? s(46) : isPortrait ? s(35) : s(29)}px ${FONT_DISPLAY}`;
  ctx.fillText(wordmark.line1, wmX, wmY);
  if (wordmark.line2) {
    ctx.fillStyle = '#facc15';
    ctx.font = `italic 900 ${isVertical ? s(46) : isPortrait ? s(35) : s(29)}px ${FONT_DISPLAY}`;
    ctx.fillText(wordmark.line2, wmX, wmY + (isVertical ? s(46) : isPortrait ? s(34) : s(28)));
  }

  // Right wedge urgent Feirão badge text
  ctx.fillStyle = accentFg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `italic 900 ${isVertical ? s(34) : isPortrait ? s(26) : s(22)}px ${FONT_DISPLAY}`;
  ctx.fillText('FEIRÃO', width * 0.81, headerH * 0.34);
  ctx.font = `italic 900 ${isVertical ? s(36) : isPortrait ? s(28) : s(23)}px ${FONT_DISPLAY}`;
  ctx.fillText('DE OFERTA!', width * 0.80, headerH * 0.66);
  ctx.textAlign = 'left';
  ctx.restore();

  // Compute bottom-up commercial offer stack
  const useMosaic = config.showMosaic && assets.photos.length >= 2 && !anim;
  const trustH = isVertical ? s(70) : isPortrait ? s(54) : s(46);
  const waBarH = isVertical ? s(144) : isPortrait ? s(110) : s(92);
  const priceBlastH = config.showPrice
    ? isVertical
      ? s(172)
      : isPortrait
        ? s(128)
        : s(106)
    : s(48);
  const specH = isVertical ? s(88) : isPortrait ? s(68) : s(56);
  const titleStripH = isVertical ? s(124) : isPortrait ? s(96) : s(80);
  const mosaicH = useMosaic ? (isVertical ? s(176) : isPortrait ? s(130) : s(106)) : 0;
  const gap = isVertical ? s(16) : isPortrait ? s(12) : s(10);

  const trustY = height - trustH;
  const waY = trustY - gap - waBarH;
  const priceY = waY - gap - priceBlastH;
  const specY = priceY - gap - specH;
  const titleY = specY - gap - titleStripH;
  const mosaicY = useMosaic ? titleY - gap - mosaicH : titleY;
  const photoTopY = headerH;
  const photoBottomY = useMosaic ? mosaicY - gap : titleY - s(6);
  const photoH = Math.max(s(200), photoBottomY - photoTopY);

  // 2. Full-Bleed Action Photo Stage
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, photoTopY, width, photoH);
  ctx.clip();
  helpers.drawAnimatedStage(ctx, 0, photoTopY, width, photoH, assets, anim, {
    useSmartFraming: true,
    zoomAmplitude: 0.075,
    staticZoom: 1.0,
  });
  ctx.restore();

  // Bold Slanted Yellow/Red Corner Flash Tag Top-Left of Photo
  if (config.kicker) {
    const kTxt = config.kicker.toUpperCase().slice(0, 26);
    const kH = isVertical ? s(62) : isPortrait ? s(50) : s(42);
    const kFont = Math.round(kH * 0.45);
    ctx.save();
    ctx.font = `italic 900 ${kFont}px ${FONT_DISPLAY}`;
    const kw = Math.min(width * 0.66, ctx.measureText(kTxt).width + s(64));
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(0, photoTopY + s(20));
    ctx.lineTo(kw, photoTopY + s(20));
    ctx.lineTo(kw - s(24), photoTopY + s(20) + kH);
    ctx.lineTo(0, photoTopY + s(20) + kH);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#04122d';
    ctx.textBaseline = 'middle';
    ctx.fillText(kTxt, s(24), photoTopY + s(20) + kH / 2 + s(1));
    ctx.restore();
  }

  if (anim?.photoCounterLabel) {
    helpers.drawPhotoCounter(ctx, width - pad, photoTopY + s(22), s, anim.photoCounterLabel, '#facc15', FONT_DISPLAY);
  }
  if (anim?.sceneCaption) {
    drawReelsSceneFloatingCaption(
      ctx,
      pad,
      photoBottomY - s(72),
      contentW,
      s(56),
      s,
      anim.sceneCaption,
      accent,
      anim,
      helpers
    );
  }

  // 3. Optional 3-Photo Strip Framed in Vivid Accent Color
  if (useMosaic) {
    const extras = assets.photos.slice(1, 4);
    const mGap = s(14);
    const tw = Math.floor((contentW - mGap * (extras.length - 1)) / extras.length);
    extras.forEach((img, idx) => {
      const tx = pad + idx * (tw + mGap);
      ctx.save();
      drawRoundedRect(ctx, tx, mosaicY, tw, mosaicH, s(16));
      ctx.clip();
      drawCover(ctx, img, tx, mosaicY, tw, mosaicH);
      ctx.restore();
      drawRoundedRect(ctx, tx, mosaicY, tw, mosaicH, s(16));
      ctx.strokeStyle = accent;
      ctx.lineWidth = s(3.5);
      ctx.stroke();
    });
  }

  // 4. High-Impact Vehicle Headline Band (Brand + Model + Year Slash Pill)
  ctx.save();
  drawRoundedRect(ctx, pad, titleY, contentW, titleStripH, s(18));
  ctx.fillStyle = 'rgba(4, 24, 42, 0.94)';
  ctx.fill();
  ctx.strokeStyle = `${accent}66`;
  ctx.lineWidth = s(2);
  ctx.stroke();

  const yearBadgeW = headlineParts.yearLine ? (isVertical ? s(230) : isPortrait ? s(184) : s(156)) : 0;
  const titleMaxW = contentW - yearBadgeW - s(44);
  const fullHeadline = [
    headlineParts.brandLine,
    headlineParts.modelHighlight,
    headlineParts.tractionSuffix,
  ]
    .filter(Boolean)
    .join(' ');

  let hf = isVertical ? s(50) : isPortrait ? s(39) : s(32);
  ctx.font = `italic 900 ${hf}px ${FONT_DISPLAY}`;
  while (hf > s(20) && ctx.measureText(fullHeadline).width > titleMaxW) {
    hf -= 2;
    ctx.font = `italic 900 ${hf}px ${FONT_DISPLAY}`;
  }
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'middle';
  ctx.fillText(fullHeadline, pad + s(22), titleY + titleStripH * 0.5);

  if (headlineParts.yearLine) {
    const ybx = pad + contentW - yearBadgeW - s(14);
    const yby = titleY + s(16);
    const ybh = titleStripH - s(32);
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(ybx + s(18), yby);
    ctx.lineTo(ybx + yearBadgeW, yby);
    ctx.lineTo(ybx + yearBadgeW - s(18), yby + ybh);
    ctx.lineTo(ybx, yby + ybh);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#04122d';
    ctx.font = `italic 900 ${isVertical ? s(32) : isPortrait ? s(25) : s(21)}px ${FONT_DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.fillText(headlineParts.yearLine, ybx + yearBadgeW / 2, yby + ybh / 2 + s(1));
    ctx.textAlign = 'left';
  }
  ctx.restore();

  // 5. High-Contrast 4-Column Vector-Icon Spec Strip (Strictly Deduplicated!)
  const specCount = Math.max(1, Math.min(4, specs.length));
  const spGap = s(12);
  const spW = Math.floor((contentW - spGap * (specCount - 1)) / specCount);
  specs.slice(0, 4).forEach((raw, idx) => {
    const sx = pad + idx * (spW + spGap);
    const sp = formatSpecDisplay(raw, helpers);
    drawRoundedRect(ctx, sx, specY, spW, specH, s(14));
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = s(1.5);
    ctx.stroke();

    const icoSz = Math.round(specH * 0.44);
    helpers.drawSpecIcon(ctx, sp.icon, sx + s(24), specY + specH * 0.5, icoSz, '#facc15');
    const txt = sp.secondary && sp.icon === 'location' ? `${sp.primary}/${sp.secondary}` : sp.primary;
    let tf = isVertical ? s(23) : isPortrait ? s(18.5) : s(15.5);
    ctx.font = `800 ${tf}px ${FONT_DISPLAY}`;
    while (tf > s(12) && ctx.measureText(txt).width > spW - s(52)) {
      tf -= 1;
      ctx.font = `800 ${tf}px ${FONT_DISPLAY}`;
    }
    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, sx + s(44), specY + specH * 0.5 + s(1));
  });

  // 6. Monumental Full-Width Feirão Price Blast Banner
  if (config.showPrice) {
    ctx.save();
    const slant = s(26);
    const pGrad = ctx.createLinearGradient(pad, priceY, pad + contentW, priceY + priceBlastH);
    pGrad.addColorStop(0, accent);
    pGrad.addColorStop(1, '#16a34a');

    ctx.shadowColor = `${accent}55`;
    ctx.shadowBlur = s(24);
    ctx.shadowOffsetY = s(6);
    ctx.beginPath();
    ctx.moveTo(pad + slant, priceY);
    ctx.lineTo(pad + contentW, priceY);
    ctx.lineTo(pad + contentW - slant, priceY + priceBlastH);
    ctx.lineTo(pad, priceY + priceBlastH);
    ctx.closePath();
    ctx.fillStyle = pGrad;
    ctx.fill();

    if (anim?.showReflections) {
      ctx.save();
      ctx.clip();
      helpers.drawSheen(ctx, pad, priceY, contentW, priceBlastH, anim.progress * 3.8, 0.52);
      ctx.restore();
    }
    ctx.restore();

    // Small top ribbon eyebrow inside price blast
    ctx.fillStyle = accentFg === '#ffffff' ? 'rgba(255,255,255,0.88)' : 'rgba(4,18,45,0.82)';
    ctx.font = `italic 800 ${isVertical ? s(22) : s(17)}px ${FONT_DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(
      (config.fipeCompareText || 'CONDIÇÃO ESPECIAL DE FEIRÃO — ACEITA TROCA').toUpperCase().slice(0, 42),
      pad + contentW / 2,
      priceY + s(14)
    );

    const priceLine = priceParts.prefix ? `${priceParts.prefix} ${priceParts.amount}` : priceParts.amount;
    let pf = isVertical ? s(92) : isPortrait ? s(70) : s(58);
    ctx.font = `italic 900 ${pf}px ${FONT_DISPLAY}`;
    while (pf > s(34) && ctx.measureText(priceLine).width > contentW - s(100)) {
      pf -= 2;
      ctx.font = `italic 900 ${pf}px ${FONT_DISPLAY}`;
    }
    ctx.fillStyle = accentFg;
    ctx.textBaseline = 'middle';
    ctx.fillText(priceLine, pad + contentW / 2, priceY + priceBlastH * 0.62);
    ctx.textAlign = 'left';
  }

  // 7. High-Contrast White & Emerald WhatsApp Action Bar + QR Code
  const qrSz = config.showQrCode && assets.qrImage ? waBarH : 0;
  const waW = qrSz > 0 ? contentW - qrSz - s(18) : contentW;

  ctx.save();
  drawRoundedRect(ctx, pad, waY, waW, waBarH, s(20));
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = s(3.5);
  ctx.stroke();

  const icR = Math.round(waBarH * 0.3);
  const icCx = pad + s(58);
  ctx.fillStyle = '#16a34a';
  ctx.beginPath();
  ctx.arc(icCx, waY + waBarH / 2, icR * 1.18, 0, Math.PI * 2);
  ctx.fill();
  drawWhatsAppIconMini(ctx, icCx, waY + waBarH / 2, icR * 0.78, '#ffffff');

  const txLeft = icCx + icR * 1.45;
  ctx.fillStyle = '#04122d';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${isVertical ? s(34) : isPortrait ? s(26) : s(22)}px ${FONT_DISPLAY}`;
  ctx.fillText('CHAME AGORA NO WHATSAPP', txLeft, waY + waBarH * 0.34);
  ctx.fillStyle = '#15803d';
  ctx.font = `900 ${isVertical ? s(38) : isPortrait ? s(29) : s(24)}px ${FONT_DISPLAY}`;
  ctx.fillText(config.whatsapp, txLeft, waY + waBarH * 0.69);
  ctx.restore();

  if (qrSz > 0 && assets.qrImage) {
    drawQrFrame(ctx, assets.qrImage, pad + waW + s(18), waY, qrSz, s(18), '#facc15', s(4));
  }

  // 8. Bold Solid Bottom Trust Ticker
  ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
  ctx.fillRect(0, trustY, width, trustH);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = `800 ${isVertical ? s(22) : isPortrait ? s(17.5) : s(15)}px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    '✓ VEÍCULOS REVISADOS    ·    ✓ PROCEDÊNCIA GARANTIDA    ·    ✓ ATENDIMENTO EM TODO O BRASIL',
    width / 2,
    trustY + trustH / 2
  );
  ctx.textAlign = 'left';

  if (anim?.showReflections) {
    helpers.drawFlares(ctx, width, height, anim.progress, accent, photoTopY, photoH);
  }
  helpers.drawReelsGuides(ctx, width, height, s, accent, anim);
  ctx.restore();
}

// ============================================================================
// 3. VITRINE EDITORIAL (vitrine-clara)
// Swiss-clean daylight porcelain-white dealership magazine print layout!
// ============================================================================
export function drawVitrineClaraFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  config: CreativeStudioConfig,
  assets: CreativeRenderAssets,
  theme: CreativeThemeSpec,
  helpers: ThemeSharedHelpers,
  anim?: CreativeAnimationFrameState
): void {
  const isVertical = height > width * 1.35;
  const isWide = width > height * 1.3;
  const isPortrait = height > width * 1.1 && !isVertical;
  const scale = width / 1080;
  const s = (n: number) => Math.round(n * scale);

  const accent = config.accentColor || theme.defaultAccent || '#1877f2';
  const accentFg = helpers.getContrastColor(accent);
  const headlineParts = helpers.splitHeadline(config.headline, config.specItems);
  const specs = helpers.dedupeSpecs(config.specItems, headlineParts);
  const wordmark = helpers.splitWordmark(config.brandName);

  ctx.save();
  ctx.clearRect(0, 0, width, height);

  // Crisp studio porcelain-white backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#ffffff');
  bg.addColorStop(0.65, '#f8fafc');
  bg.addColorStop(1, '#eef2f7');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Top cobalt architectural accent bar
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, width, s(10));

  const pad = isWide ? s(38) : s(44);

  // --- 16:9 DAYLIGHT EDITORIAL WIDE ---
  if (isWide) {
    const innerH = height - pad * 2 - s(10);
    const photoW = Math.round((width - pad * 2) * 0.54);
    const infoX = pad + photoW + s(32);
    const infoW = width - pad - infoX;

    ctx.save();
    ctx.shadowColor = 'rgba(15, 23, 42, 0.14)';
    ctx.shadowBlur = s(24);
    ctx.shadowOffsetY = s(8);
    drawRoundedRect(ctx, pad, pad + s(6), photoW, innerH, s(20));
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();

    ctx.save();
    drawRoundedRect(ctx, pad, pad + s(6), photoW, innerH, s(20));
    ctx.clip();
    helpers.drawAnimatedStage(ctx, pad, pad + s(6), photoW, innerH, assets, anim, {
      useSmartFraming: true,
      zoomAmplitude: 0.055,
      staticZoom: 1.0,
    });
    ctx.restore();

    let y = pad + s(6);
    drawThemeLogo(ctx, assets, infoX, y, s(62), accent, true, helpers, anim);
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#0f172a';
    ctx.font = `900 ${s(23)}px ${FONT_DISPLAY}`;
    ctx.fillText(wordmark.line1, infoX + s(76), y + s(4));
    ctx.fillStyle = accent;
    ctx.font = `800 ${s(16)}px ${FONT_DISPLAY}`;
    ctx.fillText(wordmark.line2 || 'CATÁLOGO OFICIAL', infoX + s(76), y + s(32));
    y += s(78);

    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(infoX, y, infoW, s(2));
    y += s(18);

    if (config.kicker) {
      ctx.fillStyle = accent;
      ctx.font = `800 ${s(14)}px ${FONT_MONO}`;
      ctx.fillText(config.kicker.toUpperCase(), infoX, y);
      y += s(24);
    }

    ctx.fillStyle = '#0f172a';
    ctx.font = `900 ${s(34)}px ${FONT_DISPLAY}`;
    const hLines = wrapLines(ctx, config.headline, infoW, 2);
    hLines.forEach((line) => {
      ctx.fillText(line, infoX, y);
      y += s(40);
    });
    y += s(12);

    // 2x2 Daylight Spec Tiles
    const cW = Math.floor((infoW - s(10)) / 2);
    specs.slice(0, 4).forEach((raw, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const cx = infoX + col * (cW + s(10));
      const cy = y + row * s(50);
      const sp = formatSpecDisplay(raw, helpers);
      drawRoundedRect(ctx, cx, cy, cW, s(42), s(10));
      ctx.fillStyle = '#f1f5f9';
      ctx.fill();
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = s(1.2);
      ctx.stroke();
      helpers.drawSpecIcon(ctx, sp.icon, cx + s(20), cy + s(21), s(20), accent, '#f8fafc');
      ctx.fillStyle = '#0f172a';
      ctx.font = `700 ${s(15.5)}px ${FONT_DISPLAY}`;
      ctx.textBaseline = 'middle';
      const txt = sp.secondary && sp.icon === 'location' ? `${sp.primary}/${sp.secondary}` : sp.primary;
      ctx.fillText(txt.slice(0, 17), cx + s(38), cy + s(21));
    });

    const bottomY = height - pad;
    const qrSz = config.showQrCode && assets.qrImage ? s(104) : 0;
    const ctaW = qrSz > 0 ? infoW - qrSz - s(16) : infoW;

    if (config.showPrice) {
      ctx.fillStyle = '#0f172a';
      ctx.font = `900 ${s(44)}px ${FONT_DISPLAY}`;
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(config.priceText, infoX, bottomY - s(68));
    }
    const ctaH = s(52);
    drawRoundedRect(ctx, infoX, bottomY - ctaH, ctaW, ctaH, s(12));
    ctx.fillStyle = '#16a34a';
    ctx.fill();
    drawWhatsAppIconMini(ctx, infoX + s(26), bottomY - ctaH / 2, s(14));
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${s(19)}px ${FONT_DISPLAY}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(`WhatsApp ${config.whatsapp}`, infoX + s(48), bottomY - ctaH / 2);

    if (qrSz > 0 && assets.qrImage) {
      drawQrFrame(ctx, assets.qrImage, width - pad - qrSz, bottomY - qrSz, qrSz, s(12), '#0f172a', s(2.5));
    }

    ctx.restore();
    return;
  }

  // --- 9:16, 4:5, 1:1 SWISS-CLEAN DAYLIGHT EDITORIAL ---
  const contentW = width - pad * 2;
  const topSafe = isVertical ? s(84) : isPortrait ? s(40) : s(34);
  const headerH = isVertical ? s(112) : isPortrait ? s(86) : s(74);

  // 1. Clean White Masthead with Light-Calibrated 3D Sticker Logo
  const logoSz = isVertical ? s(98) : isPortrait ? s(78) : s(66);
  drawThemeLogo(ctx, assets, pad, topSafe + Math.round((headerH - logoSz) / 2), logoSz, accent, true, helpers, anim);

  const wmX = pad + logoSz + s(18);
  const wmY = topSafe + Math.round(headerH * 0.14);
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#0f172a';
  ctx.font = `900 ${isVertical ? s(38) : isPortrait ? s(30) : s(25)}px ${FONT_DISPLAY}`;
  ctx.fillText(wordmark.line1, wmX, wmY);
  if (wordmark.line2) {
    ctx.fillStyle = accent;
    ctx.font = `900 ${isVertical ? s(32) : isPortrait ? s(25) : s(21)}px ${FONT_DISPLAY}`;
    ctx.fillText(wordmark.line2, wmX, wmY + (isVertical ? s(40) : isPortrait ? s(31) : s(26)));
  }

  // Right quiet editorial kicker
  ctx.textAlign = 'right';
  ctx.fillStyle = '#64748b';
  ctx.font = `700 ${isVertical ? s(18) : s(14)}px ${FONT_MONO}`;
  ctx.fillText('CATÁLOGO VERIFICADO', width - pad, topSafe + Math.round(headerH * 0.28));
  ctx.fillStyle = '#0f172a';
  ctx.font = `800 ${isVertical ? s(20) : s(16)}px ${FONT_DISPLAY}`;
  ctx.fillText('Compra · Venda · Troca', width - pad, topSafe + Math.round(headerH * 0.56));
  ctx.textAlign = 'left';

  const ruleY = topSafe + headerH + s(10);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(pad, ruleY, contentW, s(2));

  // Bottom-up daylight editorial stack
  const useMosaic = config.showMosaic && assets.photos.length >= 2 && !anim;
  const trustH = isVertical ? s(62) : isPortrait ? s(46) : s(38);
  const footerCardH = isVertical ? s(218) : isPortrait ? s(160) : s(134);
  const specH = isVertical ? s(96) : isPortrait ? s(74) : s(60);
  const titleH = isVertical ? s(138) : isPortrait ? s(104) : s(86);
  const mosaicH = useMosaic ? (isVertical ? s(172) : isPortrait ? s(126) : s(100)) : 0;
  const gap = isVertical ? s(20) : isPortrait ? s(14) : s(10);

  const trustY = height - trustH - s(10);
  const footerY = trustY - gap - footerCardH;
  const specY = footerY - gap - specH;
  const titleY = specY - gap - titleH;
  const mosaicY = useMosaic ? titleY - gap - mosaicH : titleY;
  const photoTopY = ruleY + (isVertical ? s(20) : s(14));
  const photoBottomY = useMosaic ? mosaicY - gap : titleY - gap;
  const photoH = Math.max(s(200), photoBottomY - photoTopY);

  // 2. Elevated Studio Hero Photo Card
  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.16)';
  ctx.shadowBlur = s(28);
  ctx.shadowOffsetY = s(10);
  drawRoundedRect(ctx, pad, photoTopY, contentW, photoH, s(22));
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();

  ctx.save();
  drawRoundedRect(ctx, pad, photoTopY, contentW, photoH, s(22));
  ctx.clip();
  helpers.drawAnimatedStage(ctx, pad, photoTopY, contentW, photoH, assets, anim, {
    useSmartFraming: true,
    zoomAmplitude: 0.06,
    staticZoom: 1.0,
    placeholderTop: '#cbd5e1',
    placeholderBottom: '#94a3b8',
  });
  ctx.restore();

  // Clean Cobalt/Accent Editorial Tag top-left
  if (config.kicker) {
    const kTxt = config.kicker.toUpperCase().slice(0, 28);
    const kFont = isVertical ? s(21) : s(16.5);
    ctx.font = `800 ${kFont}px ${FONT_DISPLAY}`;
    const kw = Math.min(contentW - s(48), ctx.measureText(kTxt).width + s(38));
    const kh = isVertical ? s(46) : s(36);
    drawRoundedRect(ctx, pad + s(18), photoTopY + s(18), kw, kh, s(10));
    ctx.fillStyle = accent;
    ctx.fill();
    ctx.fillStyle = accentFg;
    ctx.textBaseline = 'middle';
    ctx.fillText(kTxt, pad + s(37), photoTopY + s(18) + kh / 2 + s(1));
  }

  if (anim?.photoCounterLabel) {
    helpers.drawPhotoCounter(ctx, pad + contentW - s(18), photoTopY + s(18), s, anim.photoCounterLabel, accent, FONT_DISPLAY);
  }
  if (anim?.sceneCaption) {
    drawReelsSceneFloatingCaption(
      ctx,
      pad + s(18),
      photoBottomY - s(72),
      contentW - s(36),
      s(56),
      s,
      anim.sceneCaption,
      accent,
      anim,
      helpers
    );
  }

  // 3. White-Matted Gallery Thumbnails
  if (useMosaic) {
    const extras = assets.photos.slice(1, 4);
    const mGap = s(14);
    const tw = Math.floor((contentW - mGap * (extras.length - 1)) / extras.length);
    extras.forEach((img, idx) => {
      const tx = pad + idx * (tw + mGap);
      ctx.save();
      ctx.shadowColor = 'rgba(15, 23, 42, 0.12)';
      ctx.shadowBlur = s(12);
      ctx.shadowOffsetY = s(4);
      drawRoundedRect(ctx, tx, mosaicY, tw, mosaicH, s(14));
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.restore();

      ctx.save();
      drawRoundedRect(ctx, tx + s(4), mosaicY + s(4), tw - s(8), mosaicH - s(8), s(11));
      ctx.clip();
      drawCover(ctx, img, tx + s(4), mosaicY + s(4), tw - s(8), mosaicH - s(8));
      ctx.restore();
    });
  }

  // 4. Crisp Daylight Editorial Typography Block
  ctx.textBaseline = 'top';
  let ty = titleY;
  if (headlineParts.brandLine) {
    ctx.fillStyle = accent;
    ctx.font = `800 ${isVertical ? s(26) : isPortrait ? s(20) : s(17)}px ${FONT_MONO}`;
    ctx.fillText(
      [headlineParts.brandLine.toUpperCase(), headlineParts.yearLine.toUpperCase()].filter(Boolean).join('  ·  '),
      pad,
      ty
    );
    ty += isVertical ? s(36) : isPortrait ? s(28) : s(23);
  }

  const modelFull = [headlineParts.modelHighlight, headlineParts.tractionSuffix].filter(Boolean).join(' ');
  let mf = isVertical ? s(62) : isPortrait ? s(48) : s(40);
  ctx.font = `900 ${mf}px ${FONT_DISPLAY}`;
  while (mf > s(24) && ctx.measureText(modelFull).width > contentW) {
    mf -= 2;
    ctx.font = `900 ${mf}px ${FONT_DISPLAY}`;
  }
  ctx.fillStyle = '#0f172a';
  ctx.fillText(modelFull, pad, ty);

  if (config.subheadline && isVertical) {
    ctx.fillStyle = '#475569';
    ctx.font = `600 ${s(23)}px ${FONT_DISPLAY}`;
    ctx.fillText(config.subheadline.slice(0, 56), pad, ty + Math.round(mf * 1.12));
  }

  // 5. Daylight Architectural Spec Bar with Cobalt Vector Icons
  drawRoundedRect(ctx, pad, specY, contentW, specH, s(16));
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = s(2);
  ctx.stroke();

  const specList = specs.slice(0, 4);
  const colW = contentW / Math.max(1, specList.length);
  specList.forEach((raw, idx) => {
    const cx = pad + idx * colW;
    const sp = formatSpecDisplay(raw, helpers);
    if (idx > 0) {
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(Math.round(cx), specY + s(14), s(2), specH - s(28));
    }
    const icoSz = Math.round(specH * 0.44);
    helpers.drawSpecIcon(ctx, sp.icon, cx + s(28), specY + specH * 0.5, icoSz, accent, '#f8fafc');
    const txt = sp.secondary && sp.icon === 'location' ? `${sp.primary}/${sp.secondary}` : sp.primary;
    let tf = isVertical ? s(24) : isPortrait ? s(19) : s(16);
    ctx.font = `800 ${tf}px ${FONT_DISPLAY}`;
    while (tf > s(12) && ctx.measureText(txt).width > colW - s(62)) {
      tf -= 1;
      ctx.font = `800 ${tf}px ${FONT_DISPLAY}`;
    }
    ctx.fillStyle = '#0f172a';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, cx + s(52), specY + specH * 0.5 + s(1));
  });

  // 6. Signature Navy-Anchored Daylight Conversion Card (Price + Emerald WhatsApp + QR)
  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.14)';
  ctx.shadowBlur = s(22);
  ctx.shadowOffsetY = s(6);
  drawRoundedRect(ctx, pad, footerY, contentW, footerCardH, s(20));
  ctx.fillStyle = '#0f172a';
  ctx.fill();
  ctx.restore();

  const qrSz = config.showQrCode && assets.qrImage ? footerCardH - s(28) : 0;
  const fPad = s(26);
  const leftW = qrSz > 0 ? contentW - qrSz - fPad * 2 - s(16) : contentW - fPad * 2;

  if (config.showPrice) {
    ctx.fillStyle = '#94a3b8';
    ctx.font = `700 ${isVertical ? s(17) : s(13.5)}px ${FONT_MONO}`;
    ctx.textBaseline = 'top';
    ctx.fillText(
      (config.fipeCompareText || 'VALOR À VISTA / FINANCIAMENTO').toUpperCase().slice(0, 34),
      pad + fPad,
      footerY + s(18)
    );
    let pf = isVertical ? s(66) : isPortrait ? s(50) : s(42);
    ctx.font = `900 ${pf}px ${FONT_DISPLAY}`;
    while (pf > s(26) && ctx.measureText(config.priceText).width > leftW) {
      pf -= 2;
      ctx.font = `900 ${pf}px ${FONT_DISPLAY}`;
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillText(config.priceText, pad + fPad, footerY + (isVertical ? s(44) : s(34)));
  }

  const waH = isVertical ? s(58) : isPortrait ? s(44) : s(38);
  const waY = footerY + footerCardH - waH - s(16);
  drawRoundedRect(ctx, pad + fPad, waY, Math.min(leftW, s(540)), waH, waH / 2);
  ctx.fillStyle = '#16a34a';
  ctx.fill();
  drawWhatsAppIconMini(ctx, pad + fPad + s(28), waY + waH / 2, Math.round(waH * 0.28));
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${isVertical ? s(23) : isPortrait ? s(18) : s(15.5)}px ${FONT_DISPLAY}`;
  ctx.textBaseline = 'middle';
  ctx.fillText(`WhatsApp ${config.whatsapp}`, pad + fPad + s(54), waY + waH / 2 + s(1));

  if (qrSz > 0 && assets.qrImage) {
    drawQrFrame(ctx, assets.qrImage, pad + contentW - qrSz - s(14), footerY + s(14), qrSz, s(14), accent, s(3));
  }

  // 7. Quiet Daylight Trust Line
  ctx.fillStyle = '#475569';
  ctx.font = `700 ${isVertical ? s(20) : isPortrait ? s(16) : s(14)}px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    'Negociação Segura   ·   Veículos Revisados   ·   Atendimento em Todo o Brasil',
    width / 2,
    trustY + trustH / 2
  );
  ctx.textAlign = 'left';

  helpers.drawReelsGuides(ctx, width, height, s, accent, anim);
  ctx.restore();
}

// ============================================================================
// 4. FOTO CHEIA CINEMA (cinema-full)
// 100% Full-Bleed Automotive Film Frame + Floating Glassmorphic Angle Strip
// + Calibrated Cinema Vignette + Luminous HUD Vector Specs + Glowing Price.
// ============================================================================
export function drawCinemaFullFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  config: CreativeStudioConfig,
  assets: CreativeRenderAssets,
  theme: CreativeThemeSpec,
  helpers: ThemeSharedHelpers,
  anim?: CreativeAnimationFrameState
): void {
  const isVertical = height > width * 1.35;
  const isWide = width > height * 1.3;
  const isPortrait = height > width * 1.1 && !isVertical;
  const scale = width / 1080;
  const s = (n: number) => Math.round(n * scale);

  const accent = config.accentColor || theme.defaultAccent || '#38bdf8';
  const accentFg = helpers.getContrastColor(accent);
  const headlineParts = helpers.splitHeadline(config.headline, config.specItems);
  const specs = helpers.dedupeSpecs(config.specItems, headlineParts);
  const wordmark = helpers.splitWordmark(config.brandName);

  ctx.save();
  ctx.clearRect(0, 0, width, height);

  // 1. 100% Edge-to-Edge Full-Bleed Photography
  helpers.drawAnimatedStage(ctx, 0, 0, width, height, assets, anim, {
    useSmartFraming: true,
    zoomAmplitude: 0.085,
    staticZoom: 1.02,
    placeholderTop: '#0f172a',
    placeholderBottom: '#030712',
  });

  // Top & Bottom Cinema Measured Scrims (guaranteed WCAG AA >= 4.5:1)
  const topScrimH = isWide ? height * 0.3 : height * 0.25;
  const topScrim = ctx.createLinearGradient(0, 0, 0, topScrimH);
  topScrim.addColorStop(0, 'rgba(3, 7, 18, 0.88)');
  topScrim.addColorStop(0.65, 'rgba(3, 7, 18, 0.45)');
  topScrim.addColorStop(1, 'rgba(3, 7, 18, 0)');
  ctx.fillStyle = topScrim;
  ctx.fillRect(0, 0, width, topScrimH);

  const botScrimStart = isWide ? height * 0.34 : isVertical ? height * 0.46 : height * 0.40;
  const botScrim = ctx.createLinearGradient(0, botScrimStart, 0, height);
  botScrim.addColorStop(0, 'rgba(3, 7, 18, 0)');
  botScrim.addColorStop(0.38, 'rgba(3, 7, 18, 0.72)');
  botScrim.addColorStop(0.75, 'rgba(3, 7, 18, 0.92)');
  botScrim.addColorStop(1, 'rgba(3, 7, 18, 0.98)');
  ctx.fillStyle = botScrim;
  ctx.fillRect(0, botScrimStart, width, height - botScrimStart);

  const pad = isWide ? s(40) : s(46);
  const topSafe = isVertical ? s(88) : isWide ? s(28) : s(36);
  const bottomSafe = isVertical ? s(84) : isWide ? s(28) : s(34);
  const contentW = width - pad * 2;

  // 2. Floating Cinema Top Brand Lockup + Right Status Pill
  const logoSz = isVertical ? s(96) : isWide ? s(64) : s(76);
  drawThemeLogo(ctx, assets, pad, topSafe, logoSz, accent, false, helpers, anim);

  ctx.textBaseline = 'top';
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${isVertical ? s(34) : isWide ? s(24) : s(28)}px ${FONT_DISPLAY}`;
  ctx.fillText(wordmark.line1, pad + logoSz + s(16), topSafe + s(8));
  ctx.fillStyle = accent;
  ctx.font = `800 ${isVertical ? s(24) : isWide ? s(17) : s(20)}px ${FONT_DISPLAY}`;
  ctx.fillText(wordmark.line2 || 'OFERTA EXCLUSIVA', pad + logoSz + s(16), topSafe + (isVertical ? s(46) : s(36)));

  if (config.kicker) {
    const kTxt = config.kicker.toUpperCase().slice(0, 24);
    const kFont = isVertical ? s(20) : s(16);
    ctx.font = `800 ${kFont}px ${FONT_DISPLAY}`;
    const kw = ctx.measureText(kTxt).width + s(32);
    const kh = isVertical ? s(42) : s(34);
    const kx = width - pad - kw;
    const ky = topSafe + s(12);
    drawRoundedRect(ctx, kx, ky, kw, kh, kh / 2);
    ctx.fillStyle = 'rgba(3, 7, 18, 0.72)';
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = s(2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'middle';
    ctx.fillText(kTxt, kx + s(16), ky + kh / 2 + s(1));
  }

  if (anim?.photoCounterLabel) {
    helpers.drawPhotoCounter(ctx, width - pad, topSafe + s(68), s, anim.photoCounterLabel, accent, FONT_DISPLAY);
  }

  // Optional floating glassmorphic filmstrip inset for extra angles when mosaic is ON
  const showGlassStrip = config.showMosaic && assets.photos.length >= 2 && !anim && !isWide;
  if (showGlassStrip) {
    const extras = assets.photos.slice(1, 4);
    const thumbW = isVertical ? s(136) : s(106);
    const thumbH = isVertical ? s(92) : s(72);
    const tGap = s(12);
    const sx = width - pad - thumbW;
    const startY = topSafe + logoSz + (isVertical ? s(42) : s(20));

    extras.forEach((img, idx) => {
      const ty = startY + idx * (thumbH + tGap);
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = s(14);
      drawRoundedRect(ctx, sx, ty, thumbW, thumbH, s(12));
      ctx.fillStyle = '#040a18';
      ctx.fill();
      ctx.restore();

      ctx.save();
      drawRoundedRect(ctx, sx, ty, thumbW, thumbH, s(12));
      ctx.clip();
      drawCover(ctx, img, sx, ty, thumbW, thumbH);
      ctx.restore();

      drawRoundedRect(ctx, sx, ty, thumbW, thumbH, s(12));
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.lineWidth = s(2.5);
      ctx.stroke();
    });
  }

  // 3. Bottom-Up Cinema Floating HUD Stack
  const contentBottom = height - bottomSafe;
  const qrSize = config.showQrCode && assets.qrImage ? (isWide ? s(108) : isVertical ? s(146) : s(118)) : 0;
  const leftMaxW = qrSize > 0 ? contentW - qrSize - s(24) : contentW;

  // Floating WhatsApp Glass CTA Pill
  const ctaH = isWide ? s(62) : isVertical ? s(84) : s(68);
  const ctaY = contentBottom - ctaH;

  ctx.save();
  drawRoundedRect(ctx, pad, ctaY, leftMaxW, ctaH, ctaH / 2);
  const waGrad = ctx.createLinearGradient(pad, ctaY, pad + leftMaxW, ctaY);
  waGrad.addColorStop(0, '#16a34a');
  waGrad.addColorStop(1, '#22c55e');
  ctx.fillStyle = waGrad;
  ctx.fill();
  if (anim?.showReflections) {
    ctx.save();
    ctx.clip();
    helpers.drawSheen(ctx, pad, ctaY, leftMaxW, ctaH, anim.progress * 3.0, 0.45);
    ctx.restore();
  }
  ctx.strokeStyle = 'rgba(134, 239, 172, 0.75)';
  ctx.lineWidth = s(2.2);
  ctx.stroke();

  drawWhatsAppIconMini(ctx, pad + s(38), ctaY + ctaH / 2, Math.round(ctaH * 0.27));
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${isWide ? s(22) : isVertical ? s(28) : s(22)}px ${FONT_DISPLAY}`;
  ctx.textBaseline = 'middle';
  ctx.fillText(`${config.whatsapp}  ·  ${config.ctaText}`.slice(0, isWide ? 42 : 34), pad + s(72), ctaY + ctaH / 2 + s(1));
  ctx.restore();

  if (qrSize > 0 && assets.qrImage) {
    drawQrFrame(ctx, assets.qrImage, width - pad - qrSize, contentBottom - qrSize, qrSize, s(16), accent, s(3.2));
  }

  // Luminous Price Lockup
  let cursorY = ctaY - (isWide ? s(18) : s(24));
  if (config.showPrice) {
    const pFont = isWide ? s(52) : isVertical ? s(84) : isPortrait ? s(66) : s(56);
    ctx.save();
    ctx.shadowColor = `${accent}66`;
    ctx.shadowBlur = s(22);
    ctx.fillStyle = accent;
    ctx.font = `italic 900 ${pFont}px ${FONT_DISPLAY}`;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(config.priceText, pad, cursorY);
    ctx.restore();
    cursorY -= Math.round(pFont * 1.04);
  }

  // Translucent Glass HUD Spec Strip with Luminous Vector Icons (Strictly Deduplicated!)
  const specH = isWide ? s(48) : isVertical ? s(68) : s(54);
  const specY = cursorY - specH;
  ctx.save();
  drawRoundedRect(ctx, pad, specY, leftMaxW, specH, s(14));
  ctx.fillStyle = 'rgba(15, 23, 42, 0.68)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = s(1.5);
  ctx.stroke();

  const specList = specs.slice(0, isWide ? 3 : 4);
  const colW = leftMaxW / Math.max(1, specList.length);
  specList.forEach((raw, idx) => {
    const cx = pad + idx * colW;
    const sp = formatSpecDisplay(raw, helpers);
    if (idx > 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(Math.round(cx), specY + s(12), s(1.5), specH - s(24));
    }
    helpers.drawSpecIcon(ctx, sp.icon, cx + s(22), specY + specH / 2, Math.round(specH * 0.42), accent);
    const txt = sp.secondary && sp.icon === 'location' ? `${sp.primary}/${sp.secondary}` : sp.primary;
    let tf = isWide ? s(16) : isVertical ? s(20) : s(16);
    ctx.font = `700 ${tf}px ${FONT_DISPLAY}`;
    while (tf > s(11) && ctx.measureText(txt).width > colW - s(46)) {
      tf -= 1;
      ctx.font = `700 ${tf}px ${FONT_DISPLAY}`;
    }
    ctx.fillStyle = '#f8fafc';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, cx + s(40), specY + specH / 2 + s(1));
  });
  ctx.restore();
  cursorY = specY - (isWide ? s(16) : s(22));

  // Monumental Cinematic Vehicle Title
  const modelLine = [headlineParts.modelHighlight, headlineParts.tractionSuffix].filter(Boolean).join(' ');
  const mFont = isWide ? s(46) : isVertical ? s(72) : isPortrait ? s(56) : s(48);
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.72)';
  ctx.shadowBlur = s(16);
  ctx.fillStyle = '#ffffff';
  ctx.font = `italic 900 ${mFont}px ${FONT_DISPLAY}`;
  ctx.textBaseline = 'alphabetic';
  let fittedM = mFont;
  while (fittedM > s(28) && ctx.measureText(modelLine).width > leftMaxW) {
    fittedM -= 2;
    ctx.font = `italic 900 ${fittedM}px ${FONT_DISPLAY}`;
  }
  ctx.fillText(modelLine, pad, cursorY);
  cursorY -= Math.round(fittedM * 1.02);

  // Brand + Year eyebrow directly above Model
  const eyebrow = [headlineParts.brandLine, headlineParts.yearLine].filter(Boolean).join('  ·  ');
  if (eyebrow) {
    ctx.fillStyle = accent;
    ctx.font = `800 ${isWide ? s(22) : isVertical ? s(32) : s(25)}px ${FONT_DISPLAY}`;
    ctx.fillText(eyebrow.toUpperCase(), pad, cursorY - s(4));
  }
  ctx.restore();

  if (anim?.sceneCaption) {
    drawReelsSceneFloatingCaption(
      ctx,
      pad,
      topSafe + logoSz + s(24),
      contentW,
      s(60),
      s,
      anim.sceneCaption,
      accent,
      anim,
      helpers
    );
  }
  if (anim?.showReflections) {
    helpers.drawFlares(ctx, width, height, anim.progress, accent, 0, height);
  }
  helpers.drawReelsGuides(ctx, width, height, s, accent, anim);
  ctx.restore();
}

// ============================================================================
// 5. CATÁLOGO MULTI-FOTOS (catalogo-mosaico)
// Dedicated Multi-Angle Showroom Bento Grid! Shows up to 4 real truck photos
// simultaneously with numbered angle tags (01 CAPA, 02, 03, 04), warm amber/orange
// technical ribbon, deduplicated vector-icon specs, and bold split CTA dock.
// ============================================================================
export function drawCatalogoMosaicoFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  config: CreativeStudioConfig,
  assets: CreativeRenderAssets,
  theme: CreativeThemeSpec,
  helpers: ThemeSharedHelpers,
  anim?: CreativeAnimationFrameState
): void {
  const isVertical = height > width * 1.35;
  const isWide = width > height * 1.3;
  const isPortrait = height > width * 1.1 && !isVertical;
  const scale = width / 1080;
  const s = (n: number) => Math.round(n * scale);

  const accent = config.accentColor || theme.defaultAccent || '#f97316';
  const accentFg = helpers.getContrastColor(accent);
  const headlineParts = helpers.splitHeadline(config.headline, config.specItems);
  const specs = helpers.dedupeSpecs(config.specItems, headlineParts);
  const wordmark = helpers.splitWordmark(config.brandName);

  ctx.save();
  ctx.clearRect(0, 0, width, height);

  // Rich industrial slate-graphite backdrop
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#090f1c');
  bg.addColorStop(0.55, '#111c33');
  bg.addColorStop(1, '#080e1a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const pad = isWide ? s(34) : s(36);
  const contentW = width - pad * 2;

  const drawAngleBadge = (x: number, y: number, label: string) => {
    ctx.save();
    ctx.font = `900 ${s(14)}px ${FONT_MONO}`;
    const bw = ctx.measureText(label).width + s(18);
    drawRoundedRect(ctx, x, y, bw, s(26), s(6));
    ctx.fillStyle = 'rgba(9, 15, 28, 0.85)';
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = s(1.5);
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + s(9), y + s(13));
    ctx.restore();
  };

  // --- 16:9 WIDE MULTI-ANGLE BENTO CATALOG ---
  if (isWide) {
    const innerH = height - pad * 2;
    const collageW = Math.round(contentW * 0.57);
    const infoX = pad + collageW + s(28);
    const infoW = width - pad - infoX;

    const extras = assets.photos.slice(1, 4);
    const hasExtras = extras.length > 0 && !anim;
    const thumbRowH = hasExtras ? s(114) : 0;
    const gap = s(12);
    const mainH = innerH - (hasExtras ? thumbRowH + gap : 0);

    ctx.save();
    drawRoundedRect(ctx, pad, pad, collageW, mainH, s(18));
    ctx.clip();
    helpers.drawAnimatedStage(ctx, pad, pad, collageW, mainH, assets, anim, {
      useSmartFraming: true,
      zoomAmplitude: 0.06,
      staticZoom: 1.0,
    });
    ctx.restore();
    drawRoundedRect(ctx, pad, pad, collageW, mainH, s(18));
    ctx.strokeStyle = accent;
    ctx.lineWidth = s(2.5);
    ctx.stroke();
    drawAngleBadge(pad + s(12), pad + s(12), '01 CAPA');

    if (hasExtras) {
      const tw = Math.floor((collageW - gap * (extras.length - 1)) / extras.length);
      const ty = pad + mainH + gap;
      extras.forEach((img, idx) => {
        const tx = pad + idx * (tw + gap);
        ctx.save();
        drawRoundedRect(ctx, tx, ty, tw, thumbRowH, s(12));
        ctx.clip();
        drawCover(ctx, img, tx, ty, tw, thumbRowH);
        ctx.restore();
        drawRoundedRect(ctx, tx, ty, tw, thumbRowH, s(12));
        ctx.strokeStyle = `${accent}99`;
        ctx.lineWidth = s(2);
        ctx.stroke();
        drawAngleBadge(tx + s(8), ty + s(8), `0${idx + 2}`);
      });
    }

    // Right Technical Catalog Column
    let y = pad;
    drawThemeLogo(ctx, assets, infoX, y, s(58), accent, false, helpers, anim);
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${s(21)}px ${FONT_DISPLAY}`;
    ctx.fillText(wordmark.line1, infoX + s(70), y + s(4));
    ctx.fillStyle = accent;
    ctx.font = `800 ${s(14)}px ${FONT_MONO}`;
    ctx.fillText(`CATÁLOGO · ${assets.photos.length || 1} FOTOS`, infoX + s(70), y + s(32));
    y += s(76);

    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${s(32)}px ${FONT_DISPLAY}`;
    const hLines = wrapLines(ctx, config.headline, infoW, 2);
    hLines.forEach((line) => {
      ctx.fillText(line, infoX, y);
      y += s(38);
    });
    y += s(10);

    const cW = Math.floor((infoW - s(10)) / 2);
    specs.slice(0, 4).forEach((raw, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const cx = infoX + col * (cW + s(10));
      const cy = y + row * s(48);
      const sp = formatSpecDisplay(raw, helpers);
      drawRoundedRect(ctx, cx, cy, cW, s(40), s(10));
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fill();
      helpers.drawSpecIcon(ctx, sp.icon, cx + s(18), cy + s(20), s(18), accent);
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 ${s(15)}px ${FONT_DISPLAY}`;
      ctx.textBaseline = 'middle';
      const txt = sp.secondary && sp.icon === 'location' ? `${sp.primary}/${sp.secondary}` : sp.primary;
      ctx.fillText(txt.slice(0, 17), cx + s(35), cy + s(20));
    });

    const bottomY = height - pad;
    const qrSz = config.showQrCode && assets.qrImage ? s(100) : 0;
    const barW = qrSz > 0 ? infoW - qrSz - s(14) : infoW;
    if (config.showPrice) {
      ctx.fillStyle = accent;
      ctx.font = `900 ${s(44)}px ${FONT_DISPLAY}`;
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(config.priceText, infoX, bottomY - s(64));
    }
    const waH = s(50);
    drawRoundedRect(ctx, infoX, bottomY - waH, barW, waH, s(12));
    ctx.fillStyle = '#16a34a';
    ctx.fill();
    drawWhatsAppIconMini(ctx, infoX + s(24), bottomY - waH / 2, s(13));
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${s(18)}px ${FONT_DISPLAY}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(`WhatsApp ${config.whatsapp}`, infoX + s(46), bottomY - waH / 2);

    if (qrSz > 0 && assets.qrImage) {
      drawQrFrame(ctx, assets.qrImage, width - pad - qrSz, bottomY - qrSz, qrSz, s(12), accent, s(3));
    }
    ctx.restore();
    return;
  }

  // --- 9:16, 4:5, 1:1 BENTO MULTI-ANGLE SHOWROOM COLLAGE ---
  const topSafe = isVertical ? s(78) : isPortrait ? s(34) : s(28);
  const bottomSafe = isVertical ? s(68) : isPortrait ? s(32) : s(26);
  const headerH = isVertical ? s(106) : isPortrait ? s(84) : s(70);

  // 1. Technical Catalog Masthead with Photo Count Badge
  const logoSz = isVertical ? s(92) : isPortrait ? s(74) : s(62);
  drawThemeLogo(ctx, assets, pad, topSafe + Math.round((headerH - logoSz) / 2), logoSz, accent, false, helpers, anim);

  ctx.textBaseline = 'top';
  const wmX = pad + logoSz + s(16);
  const wmY = topSafe + Math.round(headerH * 0.16);
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${isVertical ? s(34) : isPortrait ? s(27) : s(22)}px ${FONT_DISPLAY}`;
  ctx.fillText(wordmark.line1, wmX, wmY);
  ctx.fillStyle = accent;
  ctx.font = `800 ${isVertical ? s(22) : isPortrait ? s(18) : s(15)}px ${FONT_DISPLAY}`;
  ctx.fillText(wordmark.line2 || 'CATÁLOGO MULTI-ÂNGULOS', wmX, wmY + (isVertical ? s(38) : s(29)));

  // Right photo count indicator pill
  const countLabel = `${Math.max(1, assets.photos.length)} ÂNGULOS REAIS`;
  ctx.font = `800 ${isVertical ? s(18) : s(14)}px ${FONT_MONO}`;
  const cBadgeW = ctx.measureText(countLabel).width + s(28);
  const cBadgeH = isVertical ? s(40) : s(32);
  drawRoundedRect(ctx, width - pad - cBadgeW, topSafe + Math.round((headerH - cBadgeH) / 2), cBadgeW, cBadgeH, s(10));
  ctx.fillStyle = `${accent}24`;
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = s(1.8);
  ctx.stroke();
  ctx.fillStyle = accent;
  ctx.textBaseline = 'middle';
  ctx.fillText(countLabel, width - pad - cBadgeW + s(14), topSafe + headerH / 2 + s(1));

  // Compute bottom-up zones
  const extras = !anim ? assets.photos.slice(1, 4) : [];
  const hasExtras = extras.length > 0;
  const footerH = isVertical ? s(206) : isPortrait ? s(150) : s(124);
  const specH = isVertical ? s(88) : isPortrait ? s(68) : s(56);
  const titleH = isVertical ? s(112) : isPortrait ? s(88) : s(74);
  const gap = isVertical ? s(18) : isPortrait ? s(13) : s(10);

  const footerY = height - bottomSafe - footerH;
  const specY = footerY - gap - specH;
  const titleY = specY - gap - titleH;
  const galleryTopY = topSafe + headerH + gap;
  const galleryH = Math.max(s(240), titleY - gap - galleryTopY);

  // 2. Signature Asymmetric Bento Multi-Photo Collage (Up to 4 Angles Simultaneously!)
  if (hasExtras && !isVertical && extras.length >= 2) {
    // For 1:1 & 4:5: Dramatic 64% Left Hero + 36% Right Stacked Detail Gallery!
    const heroW = Math.round(contentW * 0.64);
    const sideX = pad + heroW + s(14);
    const sideW = contentW - heroW - s(14);
    const sideCount = Math.min(3, extras.length);
    const sideGap = s(12);
    const sideTileH = Math.floor((galleryH - sideGap * (sideCount - 1)) / sideCount);

    ctx.save();
    drawRoundedRect(ctx, pad, galleryTopY, heroW, galleryH, s(20));
    ctx.clip();
    helpers.drawAnimatedStage(ctx, pad, galleryTopY, heroW, galleryH, assets, anim, {
      useSmartFraming: true,
      zoomAmplitude: 0.06,
      staticZoom: 1.0,
    });
    ctx.restore();
    drawRoundedRect(ctx, pad, galleryTopY, heroW, galleryH, s(20));
    ctx.strokeStyle = accent;
    ctx.lineWidth = s(3);
    ctx.stroke();
    drawAngleBadge(pad + s(14), galleryTopY + s(14), '01 PRINCIPAL');

    extras.slice(0, sideCount).forEach((img, idx) => {
      const sy = galleryTopY + idx * (sideTileH + sideGap);
      ctx.save();
      drawRoundedRect(ctx, sideX, sy, sideW, sideTileH, s(14));
      ctx.clip();
      drawCover(ctx, img, sideX, sy, sideW, sideTileH);
      ctx.restore();
      drawRoundedRect(ctx, sideX, sy, sideW, sideTileH, s(14));
      ctx.strokeStyle = `${accent}aa`;
      ctx.lineWidth = s(2.4);
      ctx.stroke();
      drawAngleBadge(sideX + s(10), sy + s(10), `0${idx + 2}`);
    });
  } else {
    // For 9:16 (and 1-extra fallback): Large Top Hero + Bold 3-Column Framed Detail Strip
    const stripH = hasExtras ? Math.round(galleryH * 0.28) : 0;
    const heroH = hasExtras ? galleryH - stripH - s(14) : galleryH;

    ctx.save();
    drawRoundedRect(ctx, pad, galleryTopY, contentW, heroH, s(22));
    ctx.clip();
    helpers.drawAnimatedStage(ctx, pad, galleryTopY, contentW, heroH, assets, anim, {
      useSmartFraming: true,
      zoomAmplitude: 0.07,
      staticZoom: 1.0,
    });
    ctx.restore();
    drawRoundedRect(ctx, pad, galleryTopY, contentW, heroH, s(22));
    ctx.strokeStyle = accent;
    ctx.lineWidth = s(3);
    ctx.stroke();
    if (!anim) {
      drawAngleBadge(pad + s(16), galleryTopY + s(16), '01 PRINCIPAL');
    }

    if (anim?.photoCounterLabel) {
      helpers.drawPhotoCounter(ctx, pad + contentW - s(18), galleryTopY + s(18), s, anim.photoCounterLabel, accent, FONT_DISPLAY);
    }
    if (anim?.sceneCaption) {
      drawReelsSceneFloatingCaption(
        ctx,
        pad + s(18),
        galleryTopY + heroH - s(74),
        contentW - s(36),
        s(56),
        s,
        anim.sceneCaption,
        accent,
        anim,
        helpers
      );
    }

    if (hasExtras) {
      const sy = galleryTopY + heroH + s(14);
      const tGap = s(14);
      const tw = Math.floor((contentW - tGap * (extras.length - 1)) / extras.length);
      extras.forEach((img, idx) => {
        const tx = pad + idx * (tw + tGap);
        ctx.save();
        drawRoundedRect(ctx, tx, sy, tw, stripH, s(16));
        ctx.clip();
        drawCover(ctx, img, tx, sy, tw, stripH);
        ctx.restore();
        drawRoundedRect(ctx, tx, sy, tw, stripH, s(16));
        ctx.strokeStyle = `${accent}cc`;
        ctx.lineWidth = s(2.8);
        ctx.stroke();
        drawAngleBadge(tx + s(10), sy + s(10), `0${idx + 2}`);
      });
    }
  }

  // 3. Sculpted Title & Year Bar
  ctx.textBaseline = 'top';
  const brandYear = [headlineParts.brandLine, headlineParts.yearLine].filter(Boolean).join('  ·  ');
  if (brandYear) {
    ctx.fillStyle = accent;
    ctx.font = `800 ${isVertical ? s(24) : isPortrait ? s(19) : s(16)}px ${FONT_MONO}`;
    ctx.fillText(brandYear.toUpperCase(), pad, titleY);
  }
  const modelLine = [headlineParts.modelHighlight, headlineParts.tractionSuffix].filter(Boolean).join(' ');
  let mf = isVertical ? s(58) : isPortrait ? s(44) : s(36);
  ctx.font = `900 ${mf}px ${FONT_DISPLAY}`;
  while (mf > s(22) && ctx.measureText(modelLine).width > contentW) {
    mf -= 2;
    ctx.font = `900 ${mf}px ${FONT_DISPLAY}`;
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillText(modelLine, pad, titleY + (isVertical ? s(32) : isPortrait ? s(24) : s(20)));

  // 4. Warm Amber/Orange Vector-Icon Technical Spec Ribbon (Strictly Deduplicated!)
  drawRoundedRect(ctx, pad, specY, contentW, specH, s(16));
  ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.fill();
  ctx.strokeStyle = `${accent}55`;
  ctx.lineWidth = s(2);
  ctx.stroke();

  const specList = specs.slice(0, 4);
  const colW = contentW / Math.max(1, specList.length);
  specList.forEach((raw, idx) => {
    const cx = pad + idx * colW;
    const sp = formatSpecDisplay(raw, helpers);
    if (idx > 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(Math.round(cx), specY + s(14), s(1.6), specH - s(28));
    }
    helpers.drawSpecIcon(ctx, sp.icon, cx + s(26), specY + specH / 2, Math.round(specH * 0.44), accent);
    const txt = sp.secondary && sp.icon === 'location' ? `${sp.primary}/${sp.secondary}` : sp.primary;
    let tf = isVertical ? s(23) : isPortrait ? s(18.5) : s(15.5);
    ctx.font = `700 ${tf}px ${FONT_DISPLAY}`;
    while (tf > s(12) && ctx.measureText(txt).width > colW - s(56)) {
      tf -= 1;
      ctx.font = `700 ${tf}px ${FONT_DISPLAY}`;
    }
    ctx.fillStyle = '#f8fafc';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, cx + s(48), specY + specH / 2 + s(1));
  });

  // 5. Split Orange-Accent Price Plate + Emerald WhatsApp CTA + Orange-Framed QR Code
  const qrSz = config.showQrCode && assets.qrImage ? footerH : 0;
  const mainFooterW = qrSz > 0 ? contentW - qrSz - s(16) : contentW;

  ctx.save();
  drawRoundedRect(ctx, pad, footerY, mainFooterW, footerH, s(20));
  ctx.fillStyle = '#142038';
  ctx.fill();
  ctx.strokeStyle = `${accent}88`;
  ctx.lineWidth = s(2.5);
  ctx.stroke();

  const innerPad = s(22);
  if (config.showPrice) {
    // Accent price bar on top half
    const pBarH = Math.round(footerH * 0.5);
    drawRoundedRect(ctx, pad + s(10), footerY + s(10), mainFooterW - s(20), pBarH - s(6), s(14));
    ctx.fillStyle = accent;
    ctx.fill();
    if (anim?.showReflections) {
      ctx.save();
      ctx.clip();
      helpers.drawSheen(ctx, pad + s(10), footerY + s(10), mainFooterW - s(20), pBarH, anim.progress * 3.2, 0.45);
      ctx.restore();
    }

    let pf = isVertical ? s(58) : isPortrait ? s(44) : s(36);
    ctx.font = `italic 900 ${pf}px ${FONT_DISPLAY}`;
    while (pf > s(24) && ctx.measureText(config.priceText).width > mainFooterW - s(54)) {
      pf -= 2;
      ctx.font = `italic 900 ${pf}px ${FONT_DISPLAY}`;
    }
    ctx.fillStyle = accentFg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(config.priceText, pad + mainFooterW / 2, footerY + s(10) + (pBarH - s(6)) / 2 + s(2));
    ctx.textAlign = 'left';
  }

  // Emerald WhatsApp CTA strip on lower half
  const waBtnH = Math.round(footerH * 0.36);
  const waBtnY = footerY + footerH - waBtnH - s(12);
  drawRoundedRect(ctx, pad + s(10), waBtnY, mainFooterW - s(20), waBtnH, waBtnH / 2);
  ctx.fillStyle = '#16a34a';
  ctx.fill();
  drawWhatsAppIconMini(ctx, pad + innerPad + s(16), waBtnY + waBtnH / 2, Math.round(waBtnH * 0.28));
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${isVertical ? s(24) : isPortrait ? s(19) : s(16)}px ${FONT_DISPLAY}`;
  ctx.textBaseline = 'middle';
  ctx.fillText(`WhatsApp ${config.whatsapp}`, pad + innerPad + s(44), waBtnY + waBtnH / 2 + s(1));
  ctx.restore();

  if (qrSz > 0 && assets.qrImage) {
    drawQrFrame(ctx, assets.qrImage, pad + mainFooterW + s(16), footerY, qrSz, s(18), accent, s(3.5));
  }

  if (anim?.showReflections) {
    helpers.drawFlares(ctx, width, height, anim.progress, accent, galleryTopY, galleryH);
  }
  helpers.drawReelsGuides(ctx, width, height, s, accent, anim);
  ctx.restore();
}
