import type { VideoAspectRatio, VideoDuration } from './videoAnimation';
import {
  LocalEngineId,
  ColorGradeId,
  SoundtrackId,
  HighlightAnchor,
  getColorGradeFilter,
  detectHighlightAnchors,
  computeParallaxLayers,
  computeDualLayerCameraRig,
  computeSlideTransitionPunch,
  buildSoundtrackSchedule,
} from './localVideoEngines';
import { patchWebmDurationBlob } from './videoContainerFixer';
import { getServerAuthHeaders } from '../services/authService';
import { releaseCanvasMemory } from './memoryOptimization';
import { computeWorkingSourceSize, shouldRenderVideoFrame } from './videoMemoryCache';
import {
  estimateImageDepthMap,
  buildDepthSliceCanvases,
  drawDepthParallaxStage,
  computeDepthParallaxCameraState,
  computeDepthLayerDrawRect,
  type DepthLayerBand,
} from '../services/localDepthService';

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

export function easeOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 3);
}

export function easeOutElastic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  if (clamped === 0) return 0;
  if (clamped === 1) return 1;
  return Math.pow(2, -10 * clamped) * Math.sin((clamped * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
}

/**
 * Computes social-safe inset margins so 9:16 Reels/TikTok/Facebook vertical videos
 * never have their price, title, or WhatsApp hidden behind bottom caption/action UI.
 */
export function computeOverlaySafeMargins(
  isVertical: boolean,
  unitScale: number
): { padX: number; topY: number; bottomInset: number } {
  const u = Math.max(0.25, unitScale);
  if (isVertical) {
    return {
      padX: Math.round(60 * u),
      topY: Math.round(92 * u),
      bottomInset: Math.round(212 * u),
    };
  }
  return {
    padX: Math.round(64 * u),
    topY: Math.round(48 * u),
    bottomInset: Math.round(88 * u),
  };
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
    case 'cinematic-ken-burns':
      return {
        scale: 1.12 + 0.14 * e,
        panX: -0.3 + 0.6 * Math.sin(p * Math.PI),
        panY: -0.1 + 0.2 * e,
        sheenX: p,
        warmGlow: 0.22 + 0.1 * Math.sin(p * Math.PI),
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

  // When a wide landscape photo is framed into a vertical 9:16 Reels canvas,
  // damp horizontal pan travel so the camera glides across the truck itself
  // instead of drifting off into empty left/right background edges.
  const horizontalExcessRatio = drawW / Math.max(1, canvasWidth);
  const portraitPanDamping =
    horizontalExcessRatio > 1.55 ? Math.min(1, 0.34 / (horizontalExcessRatio - 1)) : 1;

  const x = (canvasWidth - drawW) / 2 + clampedPanX * maxPanX * portraitPanDamping;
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

  const fadeWindow = 0.24;
  const isLastSlide = currentIndex === count - 1;
  let blendNextAlpha = 0;
  if (!isLastSlide && slideProgress > 1 - fadeWindow) {
    const norm = (slideProgress - (1 - fadeWindow)) / fadeWindow;
    blendNextAlpha = Number(((1 - Math.cos(Math.PI * norm)) / 2).toFixed(4));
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
  badge: string,
  isVertical: boolean
) {
  const { padX, topY } = computeOverlaySafeMargins(isVertical, u);

  // Subtle top scrim for crystal legibility without any box or bubble
  const topScrimH = Math.round(height * (isVertical ? 0.14 : 0.16));
  const topScrim = ctx.createLinearGradient(0, 0, 0, topScrimH);
  topScrim.addColorStop(0, 'rgba(2, 6, 23, 0.58)');
  topScrim.addColorStop(1, 'rgba(2, 6, 23, 0)');
  ctx.fillStyle = topScrim;
  ctx.fillRect(0, 0, width, topScrimH);

  ctx.save();
  ctx.globalAlpha = 0.95 * intro;
  ctx.shadowColor = 'rgba(0, 0, 0, 0.58)';
  ctx.shadowBlur = Math.round(12 * u);

  // Clean wordmark (no bubble, no box)
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${Math.round(21 * u)}px Inter, system-ui, sans-serif`;
  ctx.fillText('CAMINHÕES À VENDA', padX, topY + Math.round(6 * u));

  // Crisp animated gold accent hairline below wordmark
  ctx.fillStyle = '#facc15';
  ctx.fillRect(
    padX,
    topY + Math.round(15 * u),
    Math.round(48 * u * intro),
    Math.max(2, Math.round(3 * u))
  );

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
 * hairline dividers, social-safe Reels margins, and seamless cinematic scrims.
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
  const intro = easeOutCubic(Math.min(1, progress / 0.13));
  const slideOffset = Math.round((1 - intro) * 26 * u);
  const { padX, bottomInset } = computeOverlaySafeMargins(isVertical, u);
  const formattedWa = formatBrWhatsappDisplay(overlay.whatsapp);
  // Subtle closing focus boost on WhatsApp CTA during final 25% of video
  const ctaFocus = progress > 0.72 ? 0.92 + 0.08 * Math.sin(((progress - 0.72) / 0.28) * Math.PI * 2) : 0.95;

  // Top minimal editorial branding (unless minimal style)
  if (overlay.style !== 'minimal') {
    drawTopEditorialHeader(ctx, width, height, u, intro, overlay.badge, isVertical);
  }

  ctx.save();

  if (overlay.style === 'strip') {
    // Full-bleed sleek dark translucent bottom architectural strip (zero rounded bubble)
    const stripH = Math.round((isVertical ? 360 : 214) * u);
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

    const bottomY = height - bottomInset + slideOffset;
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
    const scrimH = Math.round(height * (isVertical ? 0.42 : 0.42));
    const scrim = ctx.createLinearGradient(0, height - scrimH, 0, height);
    scrim.addColorStop(0, 'rgba(2, 6, 23, 0)');
    scrim.addColorStop(0.42, 'rgba(2, 6, 23, 0.64)');
    scrim.addColorStop(1, 'rgba(2, 6, 23, 0.94)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, height - scrimH, width, scrimH);

    ctx.globalAlpha = intro;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.68)';
    ctx.shadowBlur = Math.round(16 * u);

    if (isVertical) {
      // Positioned strictly inside Instagram/Facebook Reels bottom safe-zone
      const anchorBottom = height - bottomInset + slideOffset;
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

      // Crisp horizontal hairline divider with animated emerald sweep
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.fillRect(padX, dividerY + Math.round(8 * u), width - padX * 2, Math.max(1.5, Math.round(2 * u)));
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(
        padX,
        dividerY + Math.round(8 * u),
        Math.round(112 * u * intro),
        Math.max(2, Math.round(3 * u))
      );

      ctx.shadowBlur = Math.round(14 * u);
      if (overlay.priceText.trim()) {
        ctx.fillStyle = '#4ade80';
        ctx.font = `900 ${Math.round(58 * u)}px Inter, system-ui, sans-serif`;
        ctx.fillText(overlay.priceText.trim(), padX, anchorBottom - Math.round(44 * u), width - padX * 2);
      }
      if (formattedWa) {
        ctx.globalAlpha = intro * ctaFocus;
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
  let off: HTMLCanvasElement | null = null;
  try {
    const sampleSize = 96;
    off = document.createElement('canvas');
    off.width = sampleSize;
    off.height = sampleSize;
    const octx = off.getContext('2d', { willReadFrequently: true });
    if (!octx) return [];
    octx.drawImage(img, 0, 0, sampleSize, sampleSize);
    const data = octx.getImageData(0, 0, sampleSize, sampleSize).data;
    return detectHighlightAnchors(data, sampleSize, sampleSize, 3);
  } catch {
    return [
      { x: 0.36, y: 0.62, intensity: 0.6 },
      { x: 0.64, y: 0.62, intensity: 0.6 },
    ];
  } finally {
    releaseCanvasMemory(off);
  }
}

/**
 * Pre-bakes the source photo at optimal working resolution with the chosen
 * color-grading filter applied ONCE before the animation loop starts.
 * Eliminates expensive per-frame `ctx.filter` rasterization at 30+ fps.
 */
function createBakedSourceCanvas(
  img: HTMLImageElement,
  targetW: number,
  targetH: number,
  colorFilter: string
): HTMLCanvasElement {
  const natW = img.naturalWidth || img.width || targetW;
  const natH = img.naturalHeight || img.height || targetH;
  // Slightly higher 1.28x supersampling preserves razor-sharp edges during zoom & micro-roll
  const { width, height } = computeWorkingSourceSize(natW, natH, targetW, targetH, 1.28);

  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const cctx = c.getContext('2d', { alpha: false });
  if (cctx) {
    cctx.imageSmoothingEnabled = true;
    cctx.imageSmoothingQuality = 'high';
    if (colorFilter && colorFilter !== 'none') {
      cctx.filter = colorFilter;
    }
    cctx.drawImage(img, 0, 0, width, height);
    cctx.filter = 'none';
  }
  return c;
}

function createBokehLayerCanvas(
  source: HTMLCanvasElement | HTMLImageElement,
  targetW: number,
  targetH: number
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(64, Math.round(targetW * 0.38));
  c.height = Math.max(64, Math.round(targetH * 0.38));
  const cctx = c.getContext('2d');
  if (cctx) {
    cctx.filter = 'blur(9px) brightness(0.84) saturate(1.12)';
    cctx.drawImage(source, 0, 0, c.width, c.height);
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
    const now = audioCtx.currentTime;
    const fadeOutStart = Math.max(now + 0.15, now + durationSeconds - 0.38);
    // Smooth 120ms fade-in + 380ms fade-out prevents digital clicks at start/end
    masterGain.gain.setValueAtTime(0.001, now);
    masterGain.gain.linearRampToValueAtTime(0.85, now + 0.12);
    masterGain.gain.setValueAtTime(0.85, fadeOutStart);
    masterGain.gain.linearRampToValueAtTime(0.001, now + Math.max(0.25, durationSeconds));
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

  // Precompute per-image local CV highlight anchors & color-baked working textures ONCE
  // before recording so metallic/headlight reflections & 30fps playback stay completely lag-free.
  const highlightMap =
    engineId !== 'editorial-clean' ? loadedImages.map((img) => analyzeImageHighlights(img)) : [];
  const bakedSources = loadedImages.map((img) =>
    createBakedSourceCanvas(img, width, height, colorFilter)
  );
  const useDepthParallax =
    engineId === 'parallax-3d' || options.presetId === 'depth-parallax-3d';
  const bokehLayers =
    useDepthParallax || engineId === 'showroom-led'
      ? bakedSources.map((srcCanvas) => createBokehLayerCanvas(srcCanvas, width, height))
      : [];
  const depthSliceGroups: DepthLayerBand[][] = [];

  if (useDepthParallax) {
    options.onStageChange?.('Calculando mapa de profundidade 3D (Parallax 2.5D)...');
    for (let i = 0; i < loadedImages.length; i++) {
      try {
        const depthMap = await estimateImageDepthMap(loadedImages[i], { smoothRadius: 2 });
        if (depthMap && depthMap.values.length > 0) {
          const slices = buildDepthSliceCanvases(
            bakedSources[i],
            depthMap,
            bakedSources[i].width,
            bakedSources[i].height
          );
          depthSliceGroups.push(slices);
        } else {
          depthSliceGroups.push([]);
        }
      } catch {
        depthSliceGroups.push([]);
      }
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) {
    bakedSources.forEach((c) => releaseCanvasMemory(c));
    bokehLayers.forEach((c) => releaseCanvasMemory(c));
    depthSliceGroups.forEach((group) => group.forEach((s) => releaseCanvasMemory(s.canvas)));
    releaseCanvasMemory(canvas);
    throw new Error('Não foi possível inicializar o motor gráfico Canvas 2D.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Cache static cinema edge vignette once instead of re-allocating per frame
  const cachedVignette = ctx.createRadialGradient(
    width / 2,
    height / 2,
    Math.min(width, height) * 0.44,
    width / 2,
    height / 2,
    Math.max(width, height) * 0.86
  );
  cachedVignette.addColorStop(0, 'rgba(0,0,0,0)');
  cachedVignette.addColorStop(1, 'rgba(2, 6, 23, 0.36)');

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
      const assembled = new Blob(chunks, { type: codec.mimeType });
      // Release intermediate chunk buffers immediately to cut peak RAM
      chunks.length = 0;
      resolve(assembled);
    };
  });

  const drawVehicleEngineLayer = (
    srcCanvas: HTMLCanvasElement,
    slideIndex: number,
    slideProgress: number,
    globalProgress: number,
    alpha: number
  ) => {
    const kb = computeKenBurnsFrame(options.presetId, slideProgress);
    const punchBoost = computeSlideTransitionPunch(slideProgress, bakedSources.length > 1);
    const rig = computeDualLayerCameraRig(slideProgress, globalProgress, engineId);
    const imgW = srcCanvas.width;
    const imgH = srcCanvas.height;

    ctx.save();
    ctx.globalAlpha = alpha;

    // Apply subtle cinematic Steadicam camera micro-roll around canvas center
    // (guaranteed safe because cover scale includes extra margin >= 1.10)
    let finalRollRad = rig.cameraRollRad;
    if (options.presetId === 'cinematic-ken-burns') {
      finalRollRad += Math.sin(slideProgress * Math.PI) * 0.018; // smooth drone aerial tilt
    }
    if (Math.abs(finalRollRad) > 0.0001) {
      ctx.translate(width / 2, height / 2);
      ctx.rotate(finalRollRad);
      ctx.translate(-width / 2, -height / 2);
    }

    let activeRect: { x: number; y: number; width: number; height: number };

    if ((engineId === 'parallax-3d' || options.presetId === 'depth-parallax-3d') && bokehLayers[slideIndex]) {
      const parallax = computeParallaxLayers(slideProgress);
      const directionSign = slideIndex % 2 === 0 ? 1 : -1;
      const depthCamera = computeDepthParallaxCameraState(slideProgress, directionSign);
      const bgRect = computeCoverDrawRect(imgW, imgH, width, height, {
        scale: Math.max(parallax.bgScale, depthCamera.overscanScale) + punchBoost * 0.5 + 0.02,
        panX: parallax.bgPanX - rig.subjectDriftX * 6,
        panY: parallax.bgPanY,
        sheenX: slideProgress,
        warmGlow: 0,
      });
      const fgRect = computeDepthLayerDrawRect(
        imgW,
        imgH,
        width,
        height,
        {
          ...depthCamera,
          overscanScale: depthCamera.overscanScale + punchBoost,
        },
        1.0
      );
      activeRect = fgRect;

      const precomputedSlices = depthSliceGroups[slideIndex];
      const renderedDepth = drawDepthParallaxStage(
        ctx,
        srcCanvas,
        0,
        0,
        width,
        height,
        slideProgress,
        directionSign,
        {
          precomputedSlices,
          fallbackDraw2D: () => {
            ctx.drawImage(srcCanvas, fgRect.x, fgRect.y, fgRect.width, fgRect.height);
          },
        }
      );

      if (!renderedDepth) {
        ctx.drawImage(srcCanvas, fgRect.x, fgRect.y, fgRect.width, fgRect.height);
      }

      // 2. Seamlessly feathered shallow depth-of-field background moving at distinct parallax velocity
      ctx.save();
      ctx.globalAlpha = alpha * 0.72;
      ctx.drawImage(bokehLayers[slideIndex], bgRect.x, bgRect.y, bgRect.width, bgRect.height);
      ctx.restore();

      // 3. Subtle optical lens breathing light sweep
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const sweepX = width * (0.15 + 0.7 * slideProgress);
      const lensGlow = ctx.createRadialGradient(
        sweepX,
        height * 0.22,
        10,
        sweepX,
        height * 0.22,
        width * 0.48
      );
      lensGlow.addColorStop(0, `rgba(224, 242, 254, ${(0.15 * parallax.lightPulse).toFixed(3)})`);
      lensGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = lensGlow;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    } else {
      const rect = computeCoverDrawRect(imgW, imgH, width, height, {
        ...kb,
        scale: kb.scale + punchBoost + 0.02,
        panX: Math.max(-1, Math.min(1, kb.panX + rig.subjectDriftX * 5)),
        panY: Math.max(-1, Math.min(1, kb.panY + rig.subjectBreathY * 14)),
      });
      activeRect = rect;
      ctx.drawImage(srcCanvas, rect.x, rect.y, rect.width, rect.height);

      // Subtle depth perimeter bokeh for Showroom LED so the truck pops off the background
      if (engineId === 'showroom-led' && bokehLayers[slideIndex]) {
        const bgRect = computeCoverDrawRect(imgW, imgH, width, height, {
          ...kb,
          scale: kb.scale + 0.06,
          panX: Math.max(-1, Math.min(1, kb.panX * 0.55)),
          panY: kb.panY * 0.55,
        });
        ctx.save();
        ctx.globalAlpha = alpha * 0.55;
        ctx.drawImage(bokehLayers[slideIndex], bgRect.x, bgRect.y, bgRect.width, bgRect.height);
        ctx.restore();
      }
    }

    // Dynamic Specular Paint & Glass Reflection Sweep (glides across cab paint, windshield & chrome)
    if (rig.reflectionAlpha > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const sweepCenterX = width * rig.reflectionSweepX;
      const bandW = width * 0.26;
      const paintSheen = ctx.createLinearGradient(
        sweepCenterX - bandW,
        height * 0.05,
        sweepCenterX + bandW,
        height * 0.78
      );
      paintSheen.addColorStop(0, 'rgba(255, 255, 255, 0)');
      paintSheen.addColorStop(0.42, `rgba(224, 242, 254, ${(rig.reflectionAlpha * 0.45).toFixed(3)})`);
      paintSheen.addColorStop(0.5, `rgba(255, 255, 255, ${rig.reflectionAlpha.toFixed(3)})`);
      paintSheen.addColorStop(0.58, `rgba(186, 230, 253, ${(rig.reflectionAlpha * 0.42).toFixed(3)})`);
      paintSheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = paintSheen;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }

    // Glossy Showroom / Wet Asphalt Subtle Floor Reflection Shimmer
    if (rig.floorReflectionAlpha > 0) {
      ctx.save();
      const reflectTop = Math.round(height * 0.76);
      const reflectH = height - reflectTop;
      ctx.beginPath();
      ctx.rect(0, reflectTop, width, reflectH);
      ctx.clip();
      ctx.globalAlpha = alpha * rig.floorReflectionAlpha;
      ctx.translate(0, reflectTop * 2);
      ctx.scale(1, -0.35);
      ctx.drawImage(srcCanvas, activeRect.x, activeRect.y, activeRect.width, activeRect.height);
      ctx.restore();
    }

    // Local CV Specular Headlight & Chrome Glints (strong in Showroom LED, subtle in Parallax/Highway)
    const anchors = highlightMap[slideIndex] || [];
    if (anchors.length > 0) {
      const strengthMult = engineId === 'showroom-led' ? 1 : 0.42;
      const pulse = 0.56 + 0.44 * Math.sin(globalProgress * Math.PI * 4.5);

      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (const anchor of anchors) {
        const ax = activeRect.x + anchor.x * activeRect.width;
        const ay = activeRect.y + anchor.y * activeRect.height;
        const flareR = Math.round(Math.min(width, height) * (0.12 + 0.04 * pulse));

        const flare = ctx.createRadialGradient(ax, ay, 2, ax, ay, flareR);
        flare.addColorStop(
          0,
          `rgba(255, 255, 255, ${(0.72 * pulse * anchor.intensity * strengthMult).toFixed(3)})`
        );
        flare.addColorStop(0.28, `rgba(186, 230, 253, ${(0.36 * pulse * strengthMult).toFixed(3)})`);
        flare.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = flare;
        ctx.fillRect(ax - flareR, ay - flareR, flareR * 2, flareR * 2);

        // Crisp horizontal anamorphic chrome/LED reflection streak
        const streakW = flareR * 1.85;
        const streakGrad = ctx.createLinearGradient(ax - streakW, ay, ax + streakW, ay);
        streakGrad.addColorStop(0, 'rgba(186, 230, 253, 0)');
        streakGrad.addColorStop(0.5, `rgba(224, 242, 254, ${(0.42 * pulse * strengthMult).toFixed(3)})`);
        streakGrad.addColorStop(1, 'rgba(186, 230, 253, 0)');
        ctx.fillStyle = streakGrad;
        ctx.fillRect(ax - streakW, ay - 2.5, streakW * 2, 5);
      }
      ctx.restore();
    }

    // Highway & Speed Engine: volumetric warm sunbeams + directional kinetic speed streaks
    if (engineId === 'highway-speed') {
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
      sunGrad.addColorStop(0, 'rgba(253, 224, 71, 0.34)');
      sunGrad.addColorStop(0.4, 'rgba(251, 146, 60, 0.15)');
      sunGrad.addColorStop(1, 'rgba(251, 146, 60, 0)');
      ctx.fillStyle = sunGrad;
      ctx.fillRect(0, 0, width, height);

      ctx.strokeStyle = 'rgba(226, 232, 240, 0.2)';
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

    ctx.restore();
  };

  const drawFrameAt = (progress: number) => {
    ctx.fillStyle = '#040a18';
    ctx.fillRect(0, 0, width, height);

    const timeline = computeSlideTimeline(bakedSources.length, progress);
    const currentSrc = bakedSources[timeline.currentIndex];

    drawVehicleEngineLayer(currentSrc, timeline.currentIndex, timeline.slideProgress, progress, 1);

    if (timeline.blendNextAlpha > 0.005 && timeline.nextIndex !== timeline.currentIndex) {
      const nextSrc = bakedSources[timeline.nextIndex];
      
      // Optical Flow & Morphing Frame Interpolation Simulation:
      // During photo crossfade, apply an optical flow motion shimmer & directional morph displacement
      // to eliminate hard cuts and mimic high-end optical flow interpolation (e.g. Twixtor / Premiere Pro).
      ctx.save();
      const peakFlow = Math.sin(timeline.blendNextAlpha * Math.PI);
      ctx.globalCompositeOperation = 'screen';
      const flowAlpha = peakFlow * 0.26;
      const flowGrad = ctx.createLinearGradient(0, 0, width, height);
      flowGrad.addColorStop(0, `rgba(56, 189, 248, ${flowAlpha.toFixed(3)})`);
      flowGrad.addColorStop(0.5, `rgba(74, 222, 128, ${(flowAlpha * 0.7).toFixed(3)})`);
      flowGrad.addColorStop(1, 'rgba(2, 6, 23, 0)');
      ctx.fillStyle = flowGrad;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();

      drawVehicleEngineLayer(nextSrc, timeline.nextIndex, 0, progress, timeline.blendNextAlpha);
    }

    // Reuse cached cinema edge vignette
    ctx.fillStyle = cachedVignette;
    ctx.fillRect(0, 0, width, height);

    drawEditorialOverlay(ctx, width, height, progress, options.overlay, isVertical);
  };

  let rawBlob: Blob;
  try {
    drawFrameAt(0);
    recorder.start(250);

    const startTime = performance.now();
    await new Promise<void>((resolve) => {
      let lastReportedPct = -1;
      let lastDrawMs = startTime;

      const tick = (nowMs: number) => {
        const elapsed = Math.max(0, nowMs - startTime);
        const progress = Math.min(1, elapsed / durationMs);

        if (elapsed >= durationMs) {
          drawFrameAt(1);
          options.onProgress?.(100);
          resolve();
          return;
        }

        // Pace rendering strictly to 30fps to match captureStream(30) without lagging 60-144Hz monitors
        if (shouldRenderVideoFrame(nowMs, lastDrawMs, 30)) {
          lastDrawMs = nowMs;
          drawFrameAt(progress);

          const pct = Math.round(progress * 100);
          if (pct !== lastReportedPct) {
            lastReportedPct = pct;
            options.onProgress?.(pct);
          }
        }

        window.requestAnimationFrame(tick);
      };
      window.requestAnimationFrame(tick);
    });

    if (recorder.state !== 'inactive') {
      recorder.stop();
    }
    rawBlob = await finishedBlobPromise;
  } finally {
    // Immediately free all MediaStream tracks, AudioContext, and GPU/RAM pixel buffers
    combinedStream.getTracks().forEach((track) => track.stop());
    audioSetup?.cleanup();
    bakedSources.forEach((c) => releaseCanvasMemory(c));
    bokehLayers.forEach((c) => releaseCanvasMemory(c));
    depthSliceGroups.forEach((group) => group.forEach((s) => releaseCanvasMemory(s.canvas)));
    releaseCanvasMemory(canvas);
  }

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
        ...getServerAuthHeaders(),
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
