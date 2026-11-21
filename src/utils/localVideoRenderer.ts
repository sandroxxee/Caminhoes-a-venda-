import type { VideoAspectRatio, VideoDuration } from './videoAnimation';
import {
  LocalEngineId,
  ColorGradeId,
  SoundtrackId,
  HighlightAnchor,
  getColorGradeFilter,
  detectHighlightAnchors,
  computeParallaxLayers,
  buildSoundtrackSchedule,
} from './localVideoEngines';
import { patchWebmDurationBlob } from './videoContainerFixer';

export type VideoResolution = '720p' | '1080p' | '1440p';
export type EditorialOverlayStyle = 'cinema' | 'strip' | 'minimal';

export interface LocalVideoOverlayInfo {
  enabled: boolean;
  style: EditorialOverlayStyle;
  badge: string;
  title: string;
  priceText: string;
  subtitle: string;
  whatsapp: string;
}

export interface CanvasDimensions {
  width: number;
  height: number;
}

export interface KenBurnsFrame {
  scale: number;
  /** Normalized pan in [-1, 1] relative to available slack after cover-fit */
  panX: number;
  /** Normalized pan in [-1, 1] relative to available slack after cover-fit */
  panY: number;
  /** Subtle sheen sweep position in [0, 1] */
  sheenX: number;
  /** Warm sunset glow intensity [0, 1] */
  warmGlow: number;
}

export interface SlideTimelineState {
  currentIndex: number;
  nextIndex: number;
  slideProgress: number;
  blendNextAlpha: number;
}

export interface SelectedCodecInfo {
  mimeType: string;
  extension: 'mp4' | 'webm';
}

export function getCanvasDimensions(
  aspectRatio: VideoAspectRatio,
  resolution: VideoResolution = '1080p'
): CanvasDimensions {
  const shortEdge = resolution === '1440p' ? 1440 : resolution === '720p' ? 720 : 1080;
  const longEdge = resolution === '1440p' ? 2560 : resolution === '720p' ? 1280 : 1920;

  if (aspectRatio === '9:16') {
    return { width: shortEdge, height: longEdge };
  }
  return { width: longEdge, height: shortEdge };
}

export function getRecommendedBitrate(
  resolution: VideoResolution = '1080p',
  isVertical: boolean = false
): number {
  const base =
    resolution === '1440p' ? 16_000_000 : resolution === '720p' ? 6_500_000 : 12_000_000;
  return isVertical ? Math.round(base * 0.9) : base;
}

export function parseDurationSeconds(duration: VideoDuration): number {
  if (duration === '10s') return 10;
  if (duration === '8s') return 8;
  return 5;
}

/**
 * Formats raw Brazilian phone/WhatsApp digits (e.g. "5541999887766") into clean display "(41) 99988-7766".
 */
export function formatBrWhatsappDisplay(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  const digits = trimmed.replace(/\D/g, '');
  const local = digits.startsWith('55') && digits.length >= 12 ? digits.slice(2) : digits;

  if (local.length === 11) {
    return `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}`;
  }
  if (local.length === 10) {
    return `(${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}`;
  }
  return trimmed;
}

export function easeInOutSine(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return -(Math.cos(Math.PI * clamped) - 1) / 2;
}

/**
 * Pure Ken Burns camera motion calculation for each preset.
 * Always keeps scale >= 1.08 so panning never exposes empty canvas edges.
 */
export function computeKenBurnsFrame(presetId: string, rawProgress: number): KenBurnsFrame {
  const p = Math.max(0, Math.min(1, rawProgress));
  const e = easeInOutSine(p);

  switch (presetId) {
    case 'highway-motion':
      return {
        scale: 1.1 + 0.09 * e,
        panX: -0.8 + 1.6 * e,
        panY: 0.1 - 0.2 * e,
        sheenX: p,
        warmGlow: 0.26 + 0.14 * Math.sin(p * Math.PI),
      };
    case 'detail-push':
      return {
        scale: 1.08 + 0.2 * e,
        panX: -0.22 + 0.44 * e,
        panY: -0.08 + 0.14 * e,
        sheenX: p * 0.9,
        warmGlow: 0.06,
      };
    case 'reels-dynamic':
      return {
        scale: 1.2 - 0.1 * e,
        panX: 0.72 - 1.44 * e,
        panY: -0.2 + 0.4 * e,
        sheenX: (p * 1.3) % 1,
        warmGlow: 0.1,
      };
    case 'orbit-showcase':
    default:
      return {
        scale: 1.09 + 0.12 * e,
        panX: -0.58 + 1.16 * e,
        panY: 0.14 * Math.sin(p * Math.PI * 2),
        sheenX: p,
        warmGlow: 0.08,
      };
  }
}

/**
 * Computes cover-fit draw rectangle with guaranteed edge coverage during pan/zoom.
 */
export function computeCoverDrawRect(
  imgWidth: number,
  imgHeight: number,
  canvasWidth: number,
  canvasHeight: number,
  frame: KenBurnsFrame
): { x: number; y: number; width: number; height: number } {
  const safeImgW = Math.max(1, imgWidth);
  const safeImgH = Math.max(1, imgHeight);
  const baseScale = Math.max(canvasWidth / safeImgW, canvasHeight / safeImgH);
  const finalScale = baseScale * Math.max(1.06, frame.scale);

  const drawW = safeImgW * finalScale;
  const drawH = safeImgH * finalScale;
  const maxPanX = Math.max(0, (drawW - canvasWidth) / 2);
  const maxPanY = Math.max(0, (drawH - canvasHeight) / 2);

  const clampedPanX = Math.max(-1, Math.min(1, frame.panX));
  const clampedPanY = Math.max(-1, Math.min(1, frame.panY));

  const x = (canvasWidth - drawW) / 2 + clampedPanX * maxPanX;
  const y = (canvasHeight - drawH) / 2 + clampedPanY * maxPanY;

  return { x, y, width: drawW, height: drawH };
}

/**
 * Splits global video progress [0, 1] across 1..N photos with smooth crossfade overlap.
 */
export function computeSlideTimeline(totalSlides: number, globalProgress: number): SlideTimelineState {
  const count = Math.max(1, Math.floor(totalSlides));
  const p = Math.max(0, Math.min(1, globalProgress));

  if (count === 1) {
    return {
      currentIndex: 0,
      nextIndex: 0,
      slideProgress: p,
      blendNextAlpha: 0,
    };
  }

  const scaled = p * count;
  const currentIndex = Math.min(count - 1, Math.floor(scaled));
  const slideProgress = Math.max(0, Math.min(1, scaled - currentIndex));
  const nextIndex = (currentIndex + 1) % count;

  const fadeWindow = 0.22;
  const isLastSlide = currentIndex === count - 1;
  let blendNextAlpha = 0;
  if (!isLastSlide && slideProgress > 1 - fadeWindow) {
    blendNextAlpha = easeInOutSine((slideProgress - (1 - fadeWindow)) / fadeWindow);
  }

  return {
    currentIndex,
    nextIndex,
    slideProgress,
    blendNextAlpha,
  };
}

/**
 * Selects the best supported MediaRecorder MIME type & file extension.
 */
export function pickSupportedVideoMimeType(
  isTypeSupported?: (mime: string) => boolean,
  includeAudio: boolean = false
): SelectedCodecInfo {
  const candidates: Array<SelectedCodecInfo> = includeAudio
    ? [
        { mimeType: 'video/webm;codecs=vp9,opus', extension: 'webm' },
        { mimeType: 'video/webm;codecs=vp8,opus', extension: 'webm' },
        { mimeType: 'video/webm', extension: 'webm' },
        { mimeType: 'video/mp4', extension: 'mp4' },
      ]
    : [
        { mimeType: 'video/webm;codecs=vp9', extension: 'webm' },
        { mimeType: 'video/webm;codecs=vp8', extension: 'webm' },
        { mimeType: 'video/webm', extension: 'webm' },
        { mimeType: 'video/mp4', extension: 'mp4' },
      ];

  if (typeof isTypeSupported === 'function') {
    for (const candidate of candidates) {
      if (isTypeSupported(candidate.mimeType)) {
        return candidate;
      }
    }
  }
  return { mimeType: 'video/webm', extension: 'webm' };
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Falha ao carregar imagem para renderização local.'));
    img.src = src;
  });
}

function drawTopEditorialHeader(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  u: number,
  intro: number,
  badge: string
) {
  const padX = Math.round(56 * u);
  const topY = Math.round(46 * u);

  // Subtle top scrim for crystal legibility without any box or bubble
  const topScrim = ctx.createLinearGradient(0, 0, 0, Math.round(height * 0.16));
  topScrim.addColorStop(0, 'rgba(2, 6, 23, 0.56)');
  topScrim.addColorStop(1, 'rgba(2, 6, 23, 0)');
  ctx.fillStyle = topScrim;
  ctx.fillRect(0, 0, width, Math.round(height * 0.16));

  ctx.save();
  ctx.globalAlpha = 0.94 * intro;
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = Math.round(12 * u);

  // Clean wordmark (no bubble, no box)
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${Math.round(21 * u)}px Inter, system-ui, sans-serif`;
  ctx.fillText('CAMINHÕES À VENDA', padX, topY + Math.round(6 * u));

  // Crisp 36px gold accent hairline below wordmark
  ctx.fillStyle = '#facc15';
  ctx.fillRect(padX, topY + Math.round(15 * u), Math.round(44 * u), Math.max(2, Math.round(3 * u)));

  // Right editorial tag: hairline accent + tracked uppercase text (zero rounded pill)
  if (badge.trim()) {
    const label = badge.trim().toUpperCase();
    ctx.font = `700 ${Math.round(18 * u)}px Inter, system-ui, sans-serif`;
    const textW = ctx.measureText(label).width;
    const rightX = width - padX - textW;

    ctx.fillStyle = '#4ade80';
    ctx.fillRect(
      rightX - Math.round(18 * u),
      topY - Math.round(10 * u),
      Math.max(3, Math.round(3.5 * u)),
      Math.round(20 * u)
    );
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(label, rightX, topY + Math.round(6 * u));
  }

  ctx.restore();
}

/**
 * Modern editorial automotive broadcast overlay:
 * ZERO floating rounded boxes or bubbles — pure high-contrast typography,
 * hairline dividers, and seamless cinematic scrims.
 */
function drawEditorialOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  progress: number,
  overlay: LocalVideoOverlayInfo,
  isVertical: boolean
) {
  if (!overlay.enabled) return;

  // Proportional unit based on Full HD 1080 short edge (scales cleanly across 720p, 1080p, 1440p)
  const u = Math.min(width, height) / 1080;
  const intro = easeInOutSine(Math.min(1, progress / 0.14));
  const slideOffset = Math.round((1 - intro) * 28 * u);
  const padX = Math.round((isVertical ? 56 : 64) * u);
  const formattedWa = formatBrWhatsappDisplay(overlay.whatsapp);

  // Top minimal editorial branding (unless minimal style)
  if (overlay.style !== 'minimal') {
    drawTopEditorialHeader(ctx, width, height, u, intro, overlay.badge);
  }

  ctx.save();

  if (overlay.style === 'strip') {
    // Full-bleed sleek dark translucent bottom architectural strip (zero rounded bubble)
    const stripH = Math.round((isVertical ? 320 : 210) * u);
    const stripY = height - stripH + slideOffset;

    ctx.globalAlpha = intro;
    ctx.fillStyle = 'rgba(4, 10, 24, 0.88)';
    ctx.fillRect(0, stripY, width, stripH);

    // Sharp top accent hairline edge-to-edge
    const lineGrad = ctx.createLinearGradient(0, stripY, width, stripY);
    lineGrad.addColorStop(0, '#4ade80');
    lineGrad.addColorStop(0.45, '#38bdf8');
    lineGrad.addColorStop(1, 'rgba(56, 189, 248, 0.15)');
    ctx.fillStyle = lineGrad;
    ctx.fillRect(0, stripY, width, Math.max(2, Math.round(3 * u)));

    const baseTextY = stripY + Math.round((isVertical ? 76 : 72) * u);

    if (isVertical) {
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.round(46 * u)}px Inter, system-ui, sans-serif`;
      ctx.fillText(overlay.title || 'Veículo em Destaque', padX, baseTextY, width - padX * 2);

      if (overlay.subtitle.trim()) {
        ctx.fillStyle = '#cbd5e1';
        ctx.font = `500 ${Math.round(27 * u)}px Inter, system-ui, sans-serif`;
        ctx.fillText(overlay.subtitle.trim(), padX, baseTextY + Math.round(46 * u), width - padX * 2);
      }

      if (overlay.priceText.trim()) {
        ctx.fillStyle = '#4ade80';
        ctx.font = `900 ${Math.round(52 * u)}px Inter, system-ui, sans-serif`;
        ctx.fillText(overlay.priceText.trim(), padX, baseTextY + Math.round(118 * u), width - padX * 2);
      }

      if (formattedWa) {
        ctx.fillStyle = '#facc15';
        ctx.font = `700 ${Math.round(28 * u)}px Inter, system-ui, sans-serif`;
        ctx.fillText(`WhatsApp ${formattedWa}`, padX, baseTextY + Math.round(164 * u), width - padX * 2);
      }
    } else {
      // Horizontal architectural 2-column strip with clean safe bottom clearance
      const leftMaxW = Math.round(width * 0.58);
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.round(48 * u)}px Inter, system-ui, sans-serif`;
      ctx.fillText(overlay.title || 'Veículo em Destaque', padX, baseTextY, leftMaxW);

      if (overlay.subtitle.trim()) {
        ctx.fillStyle = '#e2e8f0';
        ctx.font = `500 ${Math.round(25 * u)}px Inter, system-ui, sans-serif`;
        ctx.fillText(overlay.subtitle.trim(), padX, baseTextY + Math.round(48 * u), leftMaxW);
      }

      // Right-aligned price & WhatsApp
      ctx.textAlign = 'right';
      if (overlay.priceText.trim()) {
        ctx.fillStyle = '#4ade80';
        ctx.font = `900 ${Math.round(52 * u)}px Inter, system-ui, sans-serif`;
        ctx.fillText(overlay.priceText.trim(), width - padX, baseTextY);
      }
      if (formattedWa) {
        ctx.fillStyle = '#facc15';
        ctx.font = `700 ${Math.round(24 * u)}px Inter, system-ui, sans-serif`;
        ctx.fillText(`WhatsApp ${formattedWa}`, width - padX, baseTextY + Math.round(48 * u));
      }
      ctx.textAlign = 'left';
    }
  } else if (overlay.style === 'minimal') {
    // Ultra-minimal floating typography directly on seamless subtle gradient
    const scrimH = Math.round(height * 0.34);
    const scrim = ctx.createLinearGradient(0, height - scrimH, 0, height);
    scrim.addColorStop(0, 'rgba(2, 6, 23, 0)');
    scrim.addColorStop(1, 'rgba(2, 6, 23, 0.84)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, height - scrimH, width, scrimH);

    ctx.globalAlpha = intro;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
    ctx.shadowBlur = Math.round(18 * u);

    const bottomY = height - Math.round((isVertical ? 110 : 88) * u) + slideOffset;
    const pricePart = overlay.priceText.trim() ? `  ·  ${overlay.priceText.trim()}` : '';

    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${Math.round((isVertical ? 40 : 42) * u)}px Inter, system-ui, sans-serif`;
    ctx.fillText(`${overlay.title || 'Veículo em Destaque'}${pricePart}`, padX, bottomY - Math.round(38 * u), width - padX * 2);

    const subLine = [overlay.subtitle.trim(), formattedWa ? `WhatsApp ${formattedWa}` : '']
      .filter(Boolean)
      .join('   ·   ');
    if (subLine) {
      ctx.fillStyle = '#e2e8f0';
      ctx.font = `500 ${Math.round((isVertical ? 24 : 23) * u)}px Inter, system-ui, sans-serif`;
      ctx.fillText(subLine, padX, bottomY, width - padX * 2);
    }
  } else {
    // Default: 'cinema' — Modern Editorial Automotive Lower-Third (ZERO boxes, ZERO bubbles)
    const scrimH = Math.round(height * (isVertical ? 0.38 : 0.42));
    const scrim = ctx.createLinearGradient(0, height - scrimH, 0, height);
    scrim.addColorStop(0, 'rgba(2, 6, 23, 0)');
    scrim.addColorStop(0.42, 'rgba(2, 6, 23, 0.62)');
    scrim.addColorStop(1, 'rgba(2, 6, 23, 0.94)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, height - scrimH, width, scrimH);

    ctx.globalAlpha = intro;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
    ctx.shadowBlur = Math.round(16 * u);

    if (isVertical) {
      const anchorBottom = height - Math.round(126 * u) + slideOffset;
      const dividerY = anchorBottom - Math.round(122 * u);

      // Title above crisp hairline
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.round(50 * u)}px Inter, system-ui, sans-serif`;
      ctx.fillText(
        overlay.title || 'Veículo em Destaque',
        padX,
        dividerY - Math.round(54 * u),
        width - padX * 2
      );

      if (overlay.subtitle.trim()) {
        ctx.fillStyle = '#cbd5e1';
        ctx.font = `500 ${Math.round(26 * u)}px Inter, system-ui, sans-serif`;
        ctx.fillText(
          overlay.subtitle.trim(),
          padX,
          dividerY - Math.round(16 * u),
          width - padX * 2
        );
      }

      // Crisp horizontal hairline divider
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.fillRect(padX, dividerY + Math.round(8 * u), width - padX * 2, Math.max(1.5, Math.round(2 * u)));
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(padX, dividerY + Math.round(8 * u), Math.round(96 * u), Math.max(2, Math.round(3 * u)));

      ctx.shadowBlur = Math.round(14 * u);
      if (overlay.priceText.trim()) {
        ctx.fillStyle = '#4ade80';
        ctx.font = `900 ${Math.round(58 * u)}px Inter, system-ui, sans-serif`;
        ctx.fillText(overlay.priceText.trim(), padX, anchorBottom - Math.round(44 * u), width - padX * 2);
      }
      if (formattedWa) {
        ctx.fillStyle = '#facc15';
        ctx.font = `700 ${Math.round(27 * u)}px Inter, system-ui, sans-serif`;
        ctx.fillText(`WhatsApp ${formattedWa}`, padX, anchorBottom, width - padX * 2);
      }
    } else {
      // Horizontal 16:9 Editorial Cinema Lower-Third (positioned cleanly above player controls)
      const dividerY = height - Math.round(148 * u) + slideOffset;
      const leftMaxW = Math.round(width * 0.58);

      // Left vertical accent mark + bold display title
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(padX, dividerY - Math.round(80 * u), Math.max(4, Math.round(5 * u)), Math.round(56 * u));

      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.round(54 * u)}px Inter, system-ui, sans-serif`;
      ctx.fillText(
        overlay.title || 'Veículo em Destaque',
        padX + Math.round(22 * u),
        dividerY - Math.round(30 * u),
        leftMaxW
      );

      // Right-aligned crisp price directly opposite title
      if (overlay.priceText.trim()) {
        ctx.textAlign = 'right';
        ctx.fillStyle = '#4ade80';
        ctx.font = `900 ${Math.round(56 * u)}px Inter, system-ui, sans-serif`;
        ctx.fillText(overlay.priceText.trim(), width - padX, dividerY - Math.round(28 * u));
        ctx.textAlign = 'left';
      }

      // Full-width subtle editorial hairline
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.fillRect(padX, dividerY, width - padX * 2, Math.max(1.5, Math.round(2 * u)));

      ctx.shadowBlur = Math.round(12 * u);
      if (overlay.subtitle.trim()) {
        ctx.fillStyle = '#f1f5f9';
        ctx.font = `600 ${Math.round(26 * u)}px Inter, system-ui, sans-serif`;
        ctx.fillText(overlay.subtitle.trim(), padX, dividerY + Math.round(42 * u), leftMaxW);
      }
      if (formattedWa) {
        ctx.textAlign = 'right';
        ctx.fillStyle = '#facc15';
        ctx.font = `700 ${Math.round(26 * u)}px Inter, system-ui, sans-serif`;
        ctx.fillText(`WhatsApp ${formattedWa}`, width - padX, dividerY + Math.round(42 * u));
        ctx.textAlign = 'left';
      }
    }
  }

  // Ultra-clean 4px progress hairline flush at bottom edge
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
  const barH = Math.max(3, Math.round(4 * u));
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.fillRect(0, height - barH, width, barH);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(0, height - barH, width * progress, barH);

  ctx.restore();
}

export interface RenderLocalVideoOptions {
  photos: string[];
  aspectRatio: VideoAspectRatio;
  resolution?: VideoResolution;
  duration: VideoDuration;
  presetId: string;
  engineId?: LocalEngineId;
  colorGrade?: ColorGradeId;
  soundtrack?: SoundtrackId;
  overlay: LocalVideoOverlayInfo;
  onProgress?: (percent: number) => void;
  onStageChange?: (stageMessage: string) => void;
}

export interface RenderedLocalVideoResult {
  videoUrl: string;
  mimeType: string;
  extension: 'mp4' | 'webm';
  aspectRatio: VideoAspectRatio;
  resolution: VideoResolution;
  width: number;
  height: number;
  duration: VideoDuration;
  engineId: LocalEngineId;
  hasAudio: boolean;
  sizeBytes: number;
}

function analyzeImageHighlights(img: HTMLImageElement): HighlightAnchor[] {
  try {
    const sampleSize = 96;
    const off = document.createElement('canvas');
    off.width = sampleSize;
    off.height = sampleSize;
    const octx = off.getContext('2d');
    if (!octx) return [];
    octx.drawImage(img, 0, 0, sampleSize, sampleSize);
    const data = octx.getImageData(0, 0, sampleSize, sampleSize).data;
    return detectHighlightAnchors(data, sampleSize, sampleSize, 3);
  } catch {
    return [
      { x: 0.36, y: 0.62, intensity: 0.6 },
      { x: 0.64, y: 0.62, intensity: 0.6 },
    ];
  }
}

function createBokehLayerCanvas(
  img: HTMLImageElement,
  targetW: number,
  targetH: number
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.round(targetW * 0.5);
  c.height = Math.round(targetH * 0.5);
  const cctx = c.getContext('2d');
  if (cctx) {
    cctx.filter = 'blur(11px) brightness(0.84) saturate(1.12)';
    cctx.drawImage(img, 0, 0, c.width, c.height);
    cctx.filter = 'none';

    // Seamless radial alpha feather: center 100% transparent so the truck stays razor-sharp
    // with zero hard cutout edge, smoothly blending into shallow depth-of-field bokeh at the perimeter.
    cctx.globalCompositeOperation = 'destination-out';
    const cx = c.width * 0.5;
    const cy = c.height * 0.52;
    const innerR = Math.min(c.width, c.height) * 0.28;
    const outerR = Math.hypot(c.width * 0.52, c.height * 0.52);
    const mask = cctx.createRadialGradient(cx, cy, innerR, cx, cy, outerR);
    mask.addColorStop(0, 'rgba(0, 0, 0, 1)');
    mask.addColorStop(0.55, 'rgba(0, 0, 0, 0.92)');
    mask.addColorStop(0.82, 'rgba(0, 0, 0, 0.25)');
    mask.addColorStop(1, 'rgba(0, 0, 0, 0)');
    cctx.fillStyle = mask;
    cctx.fillRect(0, 0, c.width, c.height);
    cctx.globalCompositeOperation = 'source-over';
  }
  return c;
}

function createProceduralAudioTrack(
  soundtrackId: SoundtrackId,
  durationSeconds: number
): { stream: MediaStream; cleanup: () => void } | null {
  if (soundtrackId === 'none') return null;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    const audioCtx = new AudioCtx();
    const dest = audioCtx.createMediaStreamDestination();
    const masterGain = audioCtx.createGain();
    masterGain.gain.setValueAtTime(0.85, audioCtx.currentTime);
    masterGain.gain.linearRampToValueAtTime(
      0.01,
      audioCtx.currentTime + Math.max(0.2, durationSeconds)
    );
    masterGain.connect(dest);

    const schedule = buildSoundtrackSchedule(soundtrackId, durationSeconds);
    const baseTime = audioCtx.currentTime + 0.04;

    for (const ev of schedule) {
      const start = baseTime + ev.timeSec;
      const end = start + ev.durationSec;

      if (ev.type === 'hat') {
        const bufferSize = Math.max(1, Math.floor(audioCtx.sampleRate * ev.durationSec));
        const noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
        const channel = noiseBuffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
          channel[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
        }
        const noise = audioCtx.createBufferSource();
        noise.buffer = noiseBuffer;
        const hp = audioCtx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = ev.freqHz;
        const g = audioCtx.createGain();
        g.gain.setValueAtTime(ev.gain, start);
        noise.connect(hp);
        hp.connect(g);
        g.connect(masterGain);
        noise.start(start);
        noise.stop(end);
        continue;
      }

      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();

      if (ev.type === 'kick') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(ev.freqHz * 2.1, start);
        osc.frequency.exponentialRampToValueAtTime(ev.freqHz * 0.55, end);
        gain.gain.setValueAtTime(ev.gain, start);
        gain.gain.exponentialRampToValueAtTime(0.001, end);
      } else if (ev.type === 'bass') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(ev.freqHz, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(ev.gain, start + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, end);
      } else {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(ev.freqHz, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(ev.gain, start + 0.8);
        gain.gain.setValueAtTime(ev.gain, Math.max(start + 0.8, end - 0.8));
        gain.gain.linearRampToValueAtTime(0.001, end);
      }

      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(start);
      osc.stop(end + 0.05);
    }

    if (audioCtx.state === 'suspended') {
      void audioCtx.resume();
    }

    return {
      stream: dest.stream,
      cleanup: () => {
        try {
          void audioCtx.close();
        } catch {
          // ignore cleanup errors
        }
      },
    };
  } catch {
    return null;
  }
}

/**
 * Renders a crisp Full HD / 2K / HD commercial video 100% locally in the browser
 * using 4 zero-API visual engines + optional embedded Web Audio soundtrack.
 */
export async function renderLocalVideoInBrowser(
  options: RenderLocalVideoOptions
): Promise<RenderedLocalVideoResult> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    throw new Error('A renderização local de vídeo só está disponível no navegador.');
  }
  if (typeof MediaRecorder === 'undefined') {
    throw new Error(
      'Seu navegador não suporta gravação local de vídeo (MediaRecorder). Atualize para Chrome, Edge ou Firefox.'
    );
  }
  if (!options.photos || options.photos.length === 0) {
    throw new Error('Selecione ao menos uma foto do veículo antes de gerar o vídeo local.');
  }

  const resolution: VideoResolution = options.resolution || '1080p';
  const engineId: LocalEngineId = options.engineId || 'parallax-3d';
  const colorGrade: ColorGradeId = options.colorGrade || 'natural';
  const soundtrack: SoundtrackId = options.soundtrack || 'none';

  const loadedImages = await Promise.all(options.photos.map((src) => loadHtmlImage(src)));
  const { width, height } = getCanvasDimensions(options.aspectRatio, resolution);
  const isVertical = options.aspectRatio === '9:16';
  const durationSeconds = parseDurationSeconds(options.duration);
  const durationMs = durationSeconds * 1000;
  const colorFilter = getColorGradeFilter(colorGrade);

  // Precompute per-image local CV data once before recording so 30fps loop stays buttery smooth
  const highlightMap =
    engineId === 'showroom-led' ? loadedImages.map((img) => analyzeImageHighlights(img)) : [];
  const bokehLayers =
    engineId === 'parallax-3d'
      ? loadedImages.map((img) => createBokehLayerCanvas(img, width, height))
      : [];

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) {
    throw new Error('Não foi possível inicializar o motor gráfico Canvas 2D.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const canvasStream = canvas.captureStream(30);
  const audioSetup = createProceduralAudioTrack(soundtrack, durationSeconds);
  const hasAudio = Boolean(audioSetup && audioSetup.stream.getAudioTracks().length > 0);
  const combinedStream = hasAudio
    ? new MediaStream([
        ...canvasStream.getVideoTracks(),
        ...audioSetup!.stream.getAudioTracks(),
      ])
    : canvasStream;

  const codec = pickSupportedVideoMimeType(
    (mime) => MediaRecorder.isTypeSupported(mime),
    hasAudio
  );
  const chunks: BlobPart[] = [];

  const recorder = new MediaRecorder(combinedStream, {
    mimeType: codec.mimeType,
    videoBitsPerSecond: getRecommendedBitrate(resolution, isVertical),
  });

  const finishedBlobPromise = new Promise<Blob>((resolve, reject) => {
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        chunks.push(ev.data);
      }
    };
    recorder.onerror = () => reject(new Error('Erro durante a gravação local do vídeo.'));
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: codec.mimeType }));
    };
  });

  const drawVehicleEngineLayer = (
    img: HTMLImageElement,
    slideIndex: number,
    slideProgress: number,
    globalProgress: number,
    alpha: number
  ) => {
    const kb = computeKenBurnsFrame(options.presetId, slideProgress);
    const imgW = img.naturalWidth || img.width;
    const imgH = img.naturalHeight || img.height;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.filter = colorFilter;

    if (engineId === 'parallax-3d' && bokehLayers[slideIndex]) {
      const parallax = computeParallaxLayers(slideProgress);
      const bgRect = computeCoverDrawRect(imgW, imgH, width, height, {
        scale: parallax.bgScale,
        panX: parallax.bgPanX,
        panY: parallax.bgPanY,
        sheenX: slideProgress,
        warmGlow: 0,
      });
      const fgRect = computeCoverDrawRect(imgW, imgH, width, height, {
        scale: parallax.fgScale,
        panX: parallax.fgPanX,
        panY: parallax.fgPanY,
        sheenX: slideProgress,
        warmGlow: 0,
      });

      // 1. Crisp full-bleed foreground focus plane (zero hard cutout or oval border)
      ctx.drawImage(img, fgRect.x, fgRect.y, fgRect.width, fgRect.height);

      // 2. Seamlessly feathered shallow depth-of-field parallax bokeh around perimeter
      ctx.save();
      ctx.globalAlpha = alpha * 0.9;
      ctx.drawImage(bokehLayers[slideIndex], bgRect.x, bgRect.y, bgRect.width, bgRect.height);
      ctx.restore();

      // 3. Subtle optical lens breathing light sweep
      ctx.save();
      ctx.filter = 'none';
      ctx.globalCompositeOperation = 'screen';
      const sweepX = width * (0.15 + 0.7 * slideProgress);
      const lensGlow = ctx.createRadialGradient(
        sweepX,
        height * 0.24,
        10,
        sweepX,
        height * 0.24,
        width * 0.45
      );
      lensGlow.addColorStop(0, `rgba(224, 242, 254, ${(0.12 * parallax.lightPulse).toFixed(3)})`);
      lensGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = lensGlow;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    } else {
      // Road micro-suspension feel for highway-speed engine
      const roadVibY =
        engineId === 'highway-speed'
          ? Math.sin(globalProgress * Math.PI * 16) * 0.012
          : 0;
      const rect = computeCoverDrawRect(imgW, imgH, width, height, {
        ...kb,
        panY: kb.panY + roadVibY,
      });
      ctx.drawImage(img, rect.x, rect.y, rect.width, rect.height);

      // Showroom LED & Chrome Specular Engine (Local CV highlight anchors)
      if (engineId === 'showroom-led') {
        ctx.filter = 'none';
        const anchors = highlightMap[slideIndex] || [];
        const pulse = 0.58 + 0.42 * Math.sin(globalProgress * Math.PI * 4.5);

        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        for (const anchor of anchors) {
          const ax = rect.x + anchor.x * rect.width;
          const ay = rect.y + anchor.y * rect.height;
          const flareR = Math.round(Math.min(width, height) * (0.14 + 0.04 * pulse));

          const flare = ctx.createRadialGradient(ax, ay, 2, ax, ay, flareR);
          flare.addColorStop(0, `rgba(255, 255, 255, ${(0.72 * pulse * anchor.intensity).toFixed(3)})`);
          flare.addColorStop(0.28, `rgba(186, 230, 253, ${(0.38 * pulse).toFixed(3)})`);
          flare.addColorStop(1, 'rgba(56, 189, 248, 0)');
          ctx.fillStyle = flare;
          ctx.fillRect(ax - flareR, ay - flareR, flareR * 2, flareR * 2);

          // Crisp horizontal anamorphic LED streak
          const streakW = flareR * 1.9;
          const streakGrad = ctx.createLinearGradient(ax - streakW, ay, ax + streakW, ay);
          streakGrad.addColorStop(0, 'rgba(186, 230, 253, 0)');
          streakGrad.addColorStop(0.5, `rgba(224, 242, 254, ${(0.45 * pulse).toFixed(3)})`);
          streakGrad.addColorStop(1, 'rgba(186, 230, 253, 0)');
          ctx.fillStyle = streakGrad;
          ctx.fillRect(ax - streakW, ay - 3, streakW * 2, 6);
        }

        // Studio overhead softbox sheen sweeping across paint
        const sweepX = -width * 0.2 + slideProgress * width * 1.4;
        const studioSweep = ctx.createLinearGradient(
          sweepX - width * 0.16,
          0,
          sweepX + width * 0.16,
          height * 0.75
        );
        studioSweep.addColorStop(0, 'rgba(255,255,255,0)');
        studioSweep.addColorStop(0.5, 'rgba(255,255,255,0.16)');
        studioSweep.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = studioSweep;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }

      // Highway & Speed Engine: volumetric warm sunbeams + directional edge speed streaks
      if (engineId === 'highway-speed') {
        ctx.filter = 'none';
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const sunX = width * (0.72 + 0.14 * slideProgress);
        const sunY = height * 0.16;
        const sunGrad = ctx.createRadialGradient(
          sunX,
          sunY,
          10,
          sunX,
          sunY,
          Math.max(width, height) * 0.75
        );
        sunGrad.addColorStop(0, 'rgba(253, 224, 71, 0.32)');
        sunGrad.addColorStop(0.4, 'rgba(251, 146, 60, 0.14)');
        sunGrad.addColorStop(1, 'rgba(251, 146, 60, 0)');
        ctx.fillStyle = sunGrad;
        ctx.fillRect(0, 0, width, height);

        // Directional kinetic speed lines near bottom/side asphalt edges
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.18)';
        ctx.lineWidth = Math.max(2, Math.round(width / 640));
        for (let i = 0; i < 6; i++) {
          const lineY = height * (0.64 + i * 0.055);
          const phase = (globalProgress * 3.2 + i * 0.37) % 1;
          const xStart = width - phase * (width * 1.4);
          const len = width * (0.14 + (i % 3) * 0.06);
          ctx.beginPath();
          ctx.moveTo(xStart, lineY);
          ctx.lineTo(xStart + len, lineY);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    ctx.filter = 'none';
    ctx.restore();
  };

  const drawFrameAt = (progress: number) => {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#040a18';
    ctx.fillRect(0, 0, width, height);

    const timeline = computeSlideTimeline(loadedImages.length, progress);
    const currentImg = loadedImages[timeline.currentIndex];

    drawVehicleEngineLayer(currentImg, timeline.currentIndex, timeline.slideProgress, progress, 1);

    if (timeline.blendNextAlpha > 0.005 && timeline.nextIndex !== timeline.currentIndex) {
      const nextImg = loadedImages[timeline.nextIndex];
      drawVehicleEngineLayer(nextImg, timeline.nextIndex, 0, progress, timeline.blendNextAlpha);
    }

    // Subtle cinema edge vignette
    const vignette = ctx.createRadialGradient(
      width / 2,
      height / 2,
      Math.min(width, height) * 0.44,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.86
    );
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(1, 'rgba(2, 6, 23, 0.36)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, width, height);

    drawEditorialOverlay(ctx, width, height, progress, options.overlay, isVertical);
  };

  drawFrameAt(0);
  recorder.start(250);

  const startTime = performance.now();
  await new Promise<void>((resolve) => {
    let lastReportedPct = -1;
    const tick = () => {
      const elapsed = performance.now() - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      drawFrameAt(progress);

      const pct = Math.round(progress * 100);
      if (pct !== lastReportedPct) {
        lastReportedPct = pct;
        options.onProgress?.(pct);
      }

      if (elapsed < durationMs) {
        window.requestAnimationFrame(tick);
      } else {
        drawFrameAt(1);
        options.onProgress?.(100);
        resolve();
      }
    };
    window.requestAnimationFrame(tick);
  });

  if (recorder.state !== 'inactive') {
    recorder.stop();
  }
  combinedStream.getTracks().forEach((track) => track.stop());
  audioSetup?.cleanup();

  const rawBlob = await finishedBlobPromise;

  // 1. Always fix EBML Duration metadata on .webm in-browser so duration is never Infinity
  let finalBlob =
    codec.extension === 'webm'
      ? await patchWebmDurationBlob(rawBlob, durationMs)
      : rawBlob;
  let finalMimeType = codec.mimeType;
  let finalExtension: 'mp4' | 'webm' = codec.extension;

  // 2. Automatically finalize to universal MP4 (H.264 yuv420p + AAC + faststart)
  //    for 100% compatibility with Facebook, Instagram Reels, WhatsApp Status, and iPhone.
  try {
    options.onStageChange?.('Finalizando MP4 (Facebook · Instagram · WhatsApp)...');
    const resp = await fetch(`/api/video/finalize-mp4?duration=${encodeURIComponent(String(durationSeconds))}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
      },
      body: finalBlob,
    });
    if (resp.ok) {
      const mp4Blob = await resp.blob();
      if (mp4Blob.size > 1024) {
        finalBlob = new Blob([mp4Blob], { type: 'video/mp4' });
        finalMimeType = 'video/mp4';
        finalExtension = 'mp4';
      }
    }
  } catch {
    // Graceful fallback: keep duration-patched browser blob
  }

  const videoUrl = URL.createObjectURL(finalBlob);

  return {
    videoUrl,
    mimeType: finalMimeType,
    extension: finalExtension,
    aspectRatio: options.aspectRatio,
    resolution,
    width,
    height,
    duration: options.duration,
    engineId,
    hasAudio,
    sizeBytes: finalBlob.size,
  };
}
