import type { VideoAspectRatio, VideoDuration } from './videoAnimation';
import {
  LocalEngineId,
  ColorGradeId,
  HighlightAnchor,
  getColorGradeFilter,
  detectHighlightAnchors,
  computeParallaxLayers,
  computeDualLayerCameraRig,
  computeSlideTransitionPunch,
} from './localVideoEngines';
import { releaseCanvasMemory } from './memoryOptimization';
import { computeWorkingSourceSize } from './videoMemoryCache';
import {
  buildDepthSliceCanvases,
  drawDepthParallaxStage,
  computeDepthParallaxCameraState,
  computeDepthLayerDrawRect,
  type DepthLayerBand,
  type DepthMapData,
} from '../services/localDepthService';
import {
  getJsHeapSnapshotMb,
  logFrameMemoryTransition,
  summarizeImageBuffers,
  type ImageBufferDescriptor,
  type ImageBufferStateSnapshot,
} from './videoDebugLogger';

export type VideoResolution = '720p' | '1080p' | '1440p' | '4k';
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

export type FrameSurface = HTMLCanvasElement | OffscreenCanvas;
export type FrameContext2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export type FrameSourceImage = HTMLImageElement | HTMLCanvasElement | OffscreenCanvas | ImageBitmap;

export function getCanvasDimensions(
  aspectRatio: VideoAspectRatio,
  resolution: VideoResolution = '1080p'
): CanvasDimensions {
  const shortEdge =
    resolution === '4k'
      ? 2160
      : resolution === '1440p'
        ? 1440
        : resolution === '720p'
          ? 720
          : 1080;
  const longEdge =
    resolution === '4k'
      ? 3840
      : resolution === '1440p'
        ? 2560
        : resolution === '720p'
          ? 1280
          : 1920;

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
    resolution === '4k'
      ? 24_000_000
      : resolution === '1440p'
        ? 16_000_000
        : resolution === '720p'
          ? 6_500_000
          : 12_000_000;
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

function getSourceDims(
  src: FrameSourceImage,
  fallbackW: number,
  fallbackH: number
): { width: number; height: number } {
  const w = (src as HTMLImageElement).naturalWidth || src.width || fallbackW;
  const h = (src as HTMLImageElement).naturalHeight || src.height || fallbackH;
  return { width: Math.max(1, w), height: Math.max(1, h) };
}

function drawTopEditorialHeader(
  ctx: FrameContext2D,
  width: number,
  height: number,
  u: number,
  intro: number,
  badge: string,
  isVertical: boolean
) {
  const { padX, topY } = computeOverlaySafeMargins(isVertical, u);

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

  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${Math.round(21 * u)}px Inter, system-ui, sans-serif`;
  ctx.fillText('CAMINHÕES À VENDA', padX, topY + Math.round(6 * u));

  ctx.fillStyle = '#facc15';
  ctx.fillRect(
    padX,
    topY + Math.round(15 * u),
    Math.round(48 * u * intro),
    Math.max(2, Math.round(3 * u))
  );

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

export function drawEditorialOverlay(
  ctx: FrameContext2D,
  width: number,
  height: number,
  progress: number,
  overlay: LocalVideoOverlayInfo,
  isVertical: boolean
) {
  if (!overlay.enabled) return;

  const u = Math.min(width, height) / 1080;
  const intro = easeOutCubic(Math.min(1, progress / 0.13));
  const slideOffset = Math.round((1 - intro) * 26 * u);
  const { padX, bottomInset } = computeOverlaySafeMargins(isVertical, u);
  const formattedWa = formatBrWhatsappDisplay(overlay.whatsapp);
  const ctaFocus =
    progress > 0.72 ? 0.92 + 0.08 * Math.sin(((progress - 0.72) / 0.28) * Math.PI * 2) : 0.95;

  if (overlay.style !== 'minimal') {
    drawTopEditorialHeader(ctx, width, height, u, intro, overlay.badge, isVertical);
  }

  ctx.save();

  if (overlay.style === 'strip') {
    const stripH = Math.round((isVertical ? 360 : 214) * u);
    const stripY = height - stripH + slideOffset;

    ctx.globalAlpha = intro;
    ctx.fillStyle = 'rgba(4, 10, 24, 0.88)';
    ctx.fillRect(0, stripY, width, stripH);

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
      const leftMaxW = Math.round(width * 0.58);
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.round(48 * u)}px Inter, system-ui, sans-serif`;
      ctx.fillText(overlay.title || 'Veículo em Destaque', padX, baseTextY, leftMaxW);

      if (overlay.subtitle.trim()) {
        ctx.fillStyle = '#e2e8f0';
        ctx.font = `500 ${Math.round(25 * u)}px Inter, system-ui, sans-serif`;
        ctx.fillText(overlay.subtitle.trim(), padX, baseTextY + Math.round(48 * u), leftMaxW);
      }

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
    ctx.fillText(
      `${overlay.title || 'Veículo em Destaque'}${pricePart}`,
      padX,
      bottomY - Math.round(38 * u),
      width - padX * 2
    );

    const subLine = [overlay.subtitle.trim(), formattedWa ? `WhatsApp ${formattedWa}` : '']
      .filter(Boolean)
      .join('   ·   ');
    if (subLine) {
      ctx.fillStyle = '#e2e8f0';
      ctx.font = `500 ${Math.round((isVertical ? 24 : 23) * u)}px Inter, system-ui, sans-serif`;
      ctx.fillText(subLine, padX, bottomY, width - padX * 2);
    }
  } else {
    const scrimH = Math.round(height * 0.42);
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
      const anchorBottom = height - bottomInset + slideOffset;
      const dividerY = anchorBottom - Math.round(122 * u);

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
      const dividerY = height - Math.round(148 * u) + slideOffset;
      const leftMaxW = Math.round(width * 0.58);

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

      if (overlay.priceText.trim()) {
        ctx.textAlign = 'right';
        ctx.fillStyle = '#4ade80';
        ctx.font = `900 ${Math.round(56 * u)}px Inter, system-ui, sans-serif`;
        ctx.fillText(overlay.priceText.trim(), width - padX, dividerY - Math.round(28 * u));
        ctx.textAlign = 'left';
      }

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

  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
  const barH = Math.max(3, Math.round(4 * u));
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.fillRect(0, height - barH, width, barH);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(0, height - barH, width * progress, barH);

  ctx.restore();
}

export type CompositorDebugEmitter = (stage: string, meta: Record<string, unknown>) => void;

export interface VideoFrameCompositorConfig {
  sources: FrameSourceImage[];
  width: number;
  height: number;
  engineId: LocalEngineId;
  presetId: string;
  colorGrade: ColorGradeId;
  overlay: LocalVideoOverlayInfo;
  isVertical: boolean;
  depthMaps?: Array<DepthMapData | null>;
  createSurface: (width: number, height: number) => FrameSurface;
  traceId?: string;
  onDebug?: CompositorDebugEmitter;
  debugSampleEveryNFrames?: number;
}

export interface VideoFrameCompositor {
  drawFrameAt: (ctx: FrameContext2D, progress: number, frameNumber?: number) => void;
  dispose: () => void;
  stats: {
    bakedCount: number;
    bokehCount: number;
    depthSlicesCount: number;
    highlightsCount: number;
  };
}

/**
 * Environment-agnostic frame compositor that bakes color-graded textures,
 * specular highlight anchors, bokeh layers, and 2.5D depth slices once and
 * draws individual frames onto either OffscreenCanvas (Web Worker) or HTMLCanvasElement.
 */
export function createVideoFrameCompositor(
  config: VideoFrameCompositorConfig
): VideoFrameCompositor {
  const { width, height, engineId, presetId, colorGrade, overlay, isVertical, createSurface } = config;
  const colorFilter = getColorGradeFilter(colorGrade);
  const debugEnabled = Boolean(config.onDebug || config.traceId);
  const sampleEveryN = Math.max(1, Math.round(config.debugSampleEveryNFrames ?? 15));

  const emitCompositorTransition = (
    stage: string,
    before: ImageBufferStateSnapshot,
    after: ImageBufferStateSnapshot,
    extra?: Record<string, unknown>
  ) => {
    if (!debugEnabled) return;
    if (config.onDebug) {
      const deltaBytes = after.totalBytes - before.totalBytes;
      const jsHeap = getJsHeapSnapshotMb();
      config.onDebug(stage, {
        memoryDeltaBytes: deltaBytes,
        memoryDeltaMB: Number((deltaBytes / (1024 * 1024)).toFixed(3)),
        bufferBefore: before,
        bufferAfter: after,
        ...(jsHeap ? { jsHeap } : {}),
        ...(extra || {}),
      });
      return;
    }
    if (config.traceId) {
      logFrameMemoryTransition({
        scope: 'local-render',
        traceId: config.traceId,
        stage,
        before,
        after,
        extra,
      });
    }
  };

  const describeSurfaceList = (
    label: string,
    surfaces: ReadonlyArray<FrameSurface>,
    format = 'RGBA8'
  ): ImageBufferDescriptor[] =>
    surfaces.map((s, idx) => ({
      label: `${label}[${idx}]`,
      width: s.width,
      height: s.height,
      bytesPerPixel: 4,
      format,
    }));

  const analyzeSourceHighlights = (src: FrameSourceImage): HighlightAnchor[] => {
    let off: FrameSurface | null = null;
    try {
      const sampleSize = 96;
      off = createSurface(sampleSize, sampleSize);
      const octx = off.getContext('2d', { willReadFrequently: true }) as FrameContext2D | null;
      if (!octx) return [];
      octx.drawImage(src as CanvasImageSource, 0, 0, sampleSize, sampleSize);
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
  };

  const createBakedSourceSurface = (src: FrameSourceImage): FrameSurface => {
    const { width: natW, height: natH } = getSourceDims(src, width, height);
    const dims = computeWorkingSourceSize(natW, natH, width, height, 1.28);
    const c = createSurface(dims.width, dims.height);
    const cctx = c.getContext('2d', { alpha: false }) as FrameContext2D | null;
    if (cctx) {
      cctx.imageSmoothingEnabled = true;
      cctx.imageSmoothingQuality = 'high';
      if (colorFilter && colorFilter !== 'none') {
        try {
          cctx.filter = colorFilter;
        } catch {
          // ignore if filter is unsupported
        }
      }
      cctx.drawImage(src as CanvasImageSource, 0, 0, dims.width, dims.height);
      cctx.filter = 'none';
    }
    return c;
  };

  const createBokehLayerSurface = (src: FrameSurface): FrameSurface => {
    const bw = Math.max(64, Math.round(width * 0.38));
    const bh = Math.max(64, Math.round(height * 0.38));
    const c = createSurface(bw, bh);
    const cctx = c.getContext('2d') as FrameContext2D | null;
    if (cctx) {
      try {
        cctx.filter = 'blur(9px) brightness(0.84) saturate(1.12)';
      } catch {
        // ignore if filter is unsupported
      }
      cctx.drawImage(src as CanvasImageSource, 0, 0, bw, bh);
      cctx.filter = 'none';

      cctx.globalCompositeOperation = 'destination-out';
      const cx = bw * 0.5;
      const cy = bh * 0.52;
      const innerR = Math.min(bw, bh) * 0.28;
      const outerR = Math.hypot(bw * 0.52, bh * 0.52);
      const mask = cctx.createRadialGradient(cx, cy, innerR, cx, cy, outerR);
      mask.addColorStop(0, 'rgba(0, 0, 0, 1)');
      mask.addColorStop(0.55, 'rgba(0, 0, 0, 0.92)');
      mask.addColorStop(0.82, 'rgba(0, 0, 0, 0.25)');
      mask.addColorStop(1, 'rgba(0, 0, 0, 0)');
      cctx.fillStyle = mask;
      cctx.fillRect(0, 0, bw, bh);
      cctx.globalCompositeOperation = 'source-over';
    }
    return c;
  };

  const sourceDescriptors: ImageBufferDescriptor[] = config.sources.map((src, idx) => {
    const dims = getSourceDims(src, width, height);
    return {
      label: `inputSource[${idx}]`,
      width: dims.width,
      height: dims.height,
      bytesPerPixel: 4,
      format: 'RGBA8-source',
    };
  });

  const beforeHighlightsSnap = summarizeImageBuffers('compositor:before-highlights', [
    ...sourceDescriptors,
    {
      label: 'tempHighlightSampleRGBA',
      width: 96,
      height: 96,
      bytesPerPixel: 4,
      count: engineId !== 'editorial-clean' ? config.sources.length : 0,
      format: 'RGBA8-96x96',
    },
  ]);

  const highlightMap: HighlightAnchor[][] =
    engineId !== 'editorial-clean' ? config.sources.map((src) => analyzeSourceHighlights(src)) : [];

  if (engineId !== 'editorial-clean') {
    const afterHighlightsSnap = summarizeImageBuffers('compositor:after-highlights', [
      ...sourceDescriptors,
      {
        label: 'tempHighlightSampleReleased',
        width: 0,
        height: 0,
        byteLength: 0,
        count: 0,
        format: 'released',
      },
    ]);
    emitCompositorTransition(
      'compositor:highlight-anchors',
      beforeHighlightsSnap,
      afterHighlightsSnap,
      {
        sourcesCount: config.sources.length,
        anchorsDetected: highlightMap.reduce((sum, h) => sum + h.length, 0),
      }
    );
  }

  const beforeBakeSnap = summarizeImageBuffers('compositor:before-color-grade-bake', sourceDescriptors);
  const bakedSources = config.sources.map((src) => createBakedSourceSurface(src));
  const afterBakeSnap = summarizeImageBuffers('compositor:after-color-grade-bake', [
    ...sourceDescriptors,
    ...describeSurfaceList('bakedSurface', bakedSources, `RGBA8-${colorGrade}`),
  ]);
  emitCompositorTransition('compositor:color-grade-bake', beforeBakeSnap, afterBakeSnap, {
    colorGrade,
    colorFilter,
    bakedCount: bakedSources.length,
  });

  const useDepthParallax = engineId === 'parallax-3d' || presetId === 'depth-parallax-3d';
  const shouldBakeBokeh = useDepthParallax || engineId === 'showroom-led';
  const beforeBokehSnap = summarizeImageBuffers(
    'compositor:before-bokeh-mask',
    describeSurfaceList('bakedSurface', bakedSources, `RGBA8-${colorGrade}`)
  );
  const bokehLayers = shouldBakeBokeh
    ? bakedSources.map((srcCanvas) => createBokehLayerSurface(srcCanvas))
    : [];
  if (shouldBakeBokeh) {
    const afterBokehSnap = summarizeImageBuffers('compositor:after-bokeh-mask', [
      ...describeSurfaceList('bakedSurface', bakedSources, `RGBA8-${colorGrade}`),
      ...describeSurfaceList('bokehLayer', bokehLayers, 'RGBA8-blurred-radial'),
    ]);
    emitCompositorTransition('compositor:bokeh-radial-mask', beforeBokehSnap, afterBokehSnap, {
      bokehCount: bokehLayers.length,
    });
  }

  const depthSliceGroups: DepthLayerBand[][] = [];
  if (useDepthParallax && config.depthMaps) {
    const depthDescriptors: ImageBufferDescriptor[] = config.depthMaps
      .filter((dm): dm is DepthMapData => Boolean(dm && dm.values && dm.values.length > 0))
      .map((dm, idx) => ({
        label: `depthMapFloat32[${idx}]`,
        width: dm.width,
        height: dm.height,
        byteLength: dm.values.byteLength,
        format: dm.fromNeuralModel ? 'Float32-neural' : 'Float32-heuristic',
      }));
    const beforeDepthBakeSnap = summarizeImageBuffers('compositor:before-depth-slices', [
      ...describeSurfaceList('bakedSurface', bakedSources, `RGBA8-${colorGrade}`),
      ...depthDescriptors,
    ]);

    for (let i = 0; i < bakedSources.length; i++) {
      const dm = config.depthMaps[i];
      if (dm && dm.values && dm.values.length > 0) {
        depthSliceGroups.push(
          buildDepthSliceCanvases(bakedSources[i], dm, bakedSources[i].width, bakedSources[i].height, {
            traceId: config.traceId,
            onDebug: config.onDebug,
          })
        );
      } else {
        depthSliceGroups.push([]);
      }
    }

    const sliceSurfaceDescs: ImageBufferDescriptor[] = [];
    depthSliceGroups.forEach((group, sIdx) => {
      group.forEach((band, bIdx) => {
        sliceSurfaceDescs.push({
          label: `depthSlice[s${sIdx}-b${bIdx}]`,
          width: band.canvas.width,
          height: band.canvas.height,
          bytesPerPixel: 4,
          format: `RGBA8-w${band.depthWeight}`,
        });
      });
    });
    const afterDepthBakeSnap = summarizeImageBuffers('compositor:after-depth-slices', [
      ...describeSurfaceList('bakedSurface', bakedSources, `RGBA8-${colorGrade}`),
      ...sliceSurfaceDescs,
    ]);
    emitCompositorTransition('compositor:depth-slices-bake', beforeDepthBakeSnap, afterDepthBakeSnap, {
      groupsCount: depthSliceGroups.length,
      totalSlices: sliceSurfaceDescs.length,
    });
  }

  let cachedVignette: CanvasGradient | null = null;
  const ensureVignette = (ctx: FrameContext2D): CanvasGradient => {
    if (!cachedVignette) {
      cachedVignette = ctx.createRadialGradient(
        width / 2,
        height / 2,
        Math.min(width, height) * 0.44,
        width / 2,
        height / 2,
        Math.max(width, height) * 0.86
      );
      cachedVignette.addColorStop(0, 'rgba(0,0,0,0)');
      cachedVignette.addColorStop(1, 'rgba(2, 6, 23, 0.36)');
    }
    return cachedVignette;
  };

  interface LayerTransformTelemetry {
    slideIndex: number;
    mode: 'parallax-3d' | 'ken-burns-2d';
    usedDepthSlices: number;
    hasBokehLayer: boolean;
    rollRad: number;
    paintSheenAlpha: number;
    floorReflectionAlpha: number;
    flareCount: number;
    highwayStreaks: boolean;
  }

  const drawVehicleEngineLayer = (
    ctx: FrameContext2D,
    srcCanvas: FrameSurface,
    slideIndex: number,
    slideProgress: number,
    globalProgress: number,
    alpha: number
  ): LayerTransformTelemetry => {
    const kb = computeKenBurnsFrame(presetId, slideProgress);
    const punchBoost = computeSlideTransitionPunch(slideProgress, bakedSources.length > 1);
    const rig = computeDualLayerCameraRig(slideProgress, globalProgress, engineId);
    const imgW = srcCanvas.width;
    const imgH = srcCanvas.height;

    ctx.save();
    ctx.globalAlpha = alpha;

    let finalRollRad = rig.cameraRollRad;
    if (presetId === 'cinematic-ken-burns') {
      finalRollRad += Math.sin(slideProgress * Math.PI) * 0.018;
    }
    if (Math.abs(finalRollRad) > 0.0001) {
      ctx.translate(width / 2, height / 2);
      ctx.rotate(finalRollRad);
      ctx.translate(-width / 2, -height / 2);
    }

    let activeRect: { x: number; y: number; width: number; height: number };
    let usedDepthSlices = 0;
    let layerMode: 'parallax-3d' | 'ken-burns-2d' = 'ken-burns-2d';

    if ((engineId === 'parallax-3d' || presetId === 'depth-parallax-3d') && bokehLayers[slideIndex]) {
      layerMode = 'parallax-3d';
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
      usedDepthSlices = precomputedSlices ? precomputedSlices.length : 0;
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
          depthMap: config.depthMaps?.[slideIndex] ?? null,
          fallbackDraw2D: () => {
            ctx.drawImage(srcCanvas as CanvasImageSource, fgRect.x, fgRect.y, fgRect.width, fgRect.height);
          },
        }
      );

      if (!renderedDepth) {
        ctx.drawImage(srcCanvas as CanvasImageSource, fgRect.x, fgRect.y, fgRect.width, fgRect.height);
      }

      ctx.save();
      ctx.globalAlpha = alpha * 0.72;
      ctx.drawImage(
        bokehLayers[slideIndex] as CanvasImageSource,
        bgRect.x,
        bgRect.y,
        bgRect.width,
        bgRect.height
      );
      ctx.restore();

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
      ctx.drawImage(srcCanvas as CanvasImageSource, rect.x, rect.y, rect.width, rect.height);

      if (engineId === 'showroom-led' && bokehLayers[slideIndex]) {
        const bgRect = computeCoverDrawRect(imgW, imgH, width, height, {
          ...kb,
          scale: kb.scale + 0.06,
          panX: Math.max(-1, Math.min(1, kb.panX * 0.55)),
          panY: kb.panY * 0.55,
        });
        ctx.save();
        ctx.globalAlpha = alpha * 0.55;
        ctx.drawImage(
          bokehLayers[slideIndex] as CanvasImageSource,
          bgRect.x,
          bgRect.y,
          bgRect.width,
          bgRect.height
        );
        ctx.restore();
      }
    }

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
      ctx.drawImage(
        srcCanvas as CanvasImageSource,
        activeRect.x,
        activeRect.y,
        activeRect.width,
        activeRect.height
      );
      ctx.restore();
    }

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
    return {
      slideIndex,
      mode: layerMode,
      usedDepthSlices,
      hasBokehLayer: Boolean(bokehLayers[slideIndex]),
      rollRad: Number(finalRollRad.toFixed(5)),
      paintSheenAlpha: Number(rig.reflectionAlpha.toFixed(3)),
      floorReflectionAlpha: Number(rig.floorReflectionAlpha.toFixed(3)),
      flareCount: anchors.length,
      highwayStreaks: engineId === 'highway-speed',
    };
  };

  let lastFrameHadCrossfade = false;
  let internalFrameCounter = 0;

  const getSlideBuffersSnapshot = (label: string, slideIndex: number): ImageBufferStateSnapshot => {
    const items: ImageBufferDescriptor[] = [];
    const baked = bakedSources[slideIndex];
    if (baked) {
      items.push({
        label: `bakedSurface[${slideIndex}]`,
        width: baked.width,
        height: baked.height,
        bytesPerPixel: 4,
        format: `RGBA8-${colorGrade}`,
      });
    }
    const bokeh = bokehLayers[slideIndex];
    if (bokeh) {
      items.push({
        label: `bokehLayer[${slideIndex}]`,
        width: bokeh.width,
        height: bokeh.height,
        bytesPerPixel: 4,
        format: 'RGBA8-bokeh',
      });
    }
    const slices = depthSliceGroups[slideIndex] || [];
    slices.forEach((s, idx) => {
      items.push({
        label: `depthSlice[s${slideIndex}-b${idx}]`,
        width: s.canvas.width,
        height: s.canvas.height,
        bytesPerPixel: 4,
        format: `RGBA8-w${s.depthWeight}`,
      });
    });
    return summarizeImageBuffers(label, items);
  };

  const drawFrameAt = (ctx: FrameContext2D, progress: number, frameNumber?: number) => {
    internalFrameCounter += 1;
    const effectiveFrame = frameNumber ?? internalFrameCounter;
    const timeline = computeSlideTimeline(bakedSources.length, progress);
    const isCrossfading =
      timeline.blendNextAlpha > 0.005 && timeline.nextIndex !== timeline.currentIndex;
    const crossfadeBoundary = isCrossfading && !lastFrameHadCrossfade;
    lastFrameHadCrossfade = isCrossfading;

    const shouldDebugFrame =
      debugEnabled &&
      (effectiveFrame === 1 ||
        progress === 0 ||
        progress >= 0.999 ||
        crossfadeBoundary ||
        effectiveFrame % sampleEveryN === 0);

    const outputTargetDescriptor: ImageBufferDescriptor = {
      label: 'frameOutputCanvasRGBA',
      width,
      height,
      bytesPerPixel: 4,
      format: 'RGBA8-target',
    };

    const beforeClearSnap = shouldDebugFrame
      ? summarizeImageBuffers('frame:before-clear', [outputTargetDescriptor])
      : null;

    ctx.fillStyle = '#040a18';
    ctx.fillRect(0, 0, width, height);

    if (shouldDebugFrame && beforeClearSnap) {
      const afterClearSnap = summarizeImageBuffers('frame:after-clear', [outputTargetDescriptor]);
      emitCompositorTransition('frame:clear-surface', beforeClearSnap, afterClearSnap, {
        frameNumber: effectiveFrame,
        progress: Number(progress.toFixed(4)),
        currentSlide: timeline.currentIndex,
      });
    }

    const currentSrc = bakedSources[timeline.currentIndex];
    const beforeVehicleSnap = shouldDebugFrame
      ? summarizeImageBuffers('frame:before-vehicle-layer', [
          ...getSlideBuffersSnapshot('activeSlide', timeline.currentIndex).items,
          outputTargetDescriptor,
        ])
      : null;

    const primaryTelemetry = drawVehicleEngineLayer(
      ctx,
      currentSrc,
      timeline.currentIndex,
      timeline.slideProgress,
      progress,
      1
    );

    if (shouldDebugFrame && beforeVehicleSnap) {
      const afterVehicleSnap = summarizeImageBuffers('frame:after-vehicle-layer', [
        outputTargetDescriptor,
        ...getSlideBuffersSnapshot('retainedSlideCaches', timeline.currentIndex).items,
      ]);
      emitCompositorTransition('frame:vehicle-layer-transform', beforeVehicleSnap, afterVehicleSnap, {
        frameNumber: effectiveFrame,
        progress: Number(progress.toFixed(4)),
        ...primaryTelemetry,
      });
    }

    if (isCrossfading) {
      const nextSrc = bakedSources[timeline.nextIndex];
      const beforeBlendSnap = shouldDebugFrame
        ? summarizeImageBuffers('frame:before-slide-crossfade', [
            outputTargetDescriptor,
            ...getSlideBuffersSnapshot('nextSlide', timeline.nextIndex).items,
          ])
        : null;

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

      const nextTelemetry = drawVehicleEngineLayer(
        ctx,
        nextSrc,
        timeline.nextIndex,
        0,
        progress,
        timeline.blendNextAlpha
      );

      if (shouldDebugFrame && beforeBlendSnap) {
        const afterBlendSnap = summarizeImageBuffers('frame:after-slide-crossfade', [
          outputTargetDescriptor,
        ]);
        emitCompositorTransition('frame:slide-crossfade', beforeBlendSnap, afterBlendSnap, {
          frameNumber: effectiveFrame,
          fromSlide: timeline.currentIndex,
          toSlide: timeline.nextIndex,
          blendNextAlpha: timeline.blendNextAlpha,
          nextMode: nextTelemetry.mode,
        });
      }
    }

    const beforeVignetteSnap = shouldDebugFrame
      ? summarizeImageBuffers('frame:before-vignette-overlay', [outputTargetDescriptor])
      : null;

    ctx.fillStyle = ensureVignette(ctx);
    ctx.fillRect(0, 0, width, height);

    drawEditorialOverlay(ctx, width, height, progress, overlay, isVertical);

    if (shouldDebugFrame && beforeVignetteSnap) {
      const afterOverlaySnap = summarizeImageBuffers('frame:after-vignette-overlay', [
        outputTargetDescriptor,
      ]);
      emitCompositorTransition('frame:vignette-and-overlay', beforeVignetteSnap, afterOverlaySnap, {
        frameNumber: effectiveFrame,
        progress: Number(progress.toFixed(4)),
        overlayEnabled: overlay.enabled,
        overlayStyle: overlay.style,
      });
    }
  };

  const dispose = () => {
    const beforeDisposeSnap = debugEnabled
      ? summarizeImageBuffers('compositor:before-dispose', [
          ...describeSurfaceList('bakedSurface', bakedSources, `RGBA8-${colorGrade}`),
          ...describeSurfaceList('bokehLayer', bokehLayers, 'RGBA8-bokeh'),
          ...depthSliceGroups.flatMap((group, sIdx) =>
            group.map((s, bIdx) => ({
              label: `depthSlice[s${sIdx}-b${bIdx}]`,
              width: s.canvas.width,
              height: s.canvas.height,
              bytesPerPixel: 4,
              format: 'RGBA8-depth-slice',
            }))
          ),
        ])
      : null;

    bakedSources.forEach((c) => releaseCanvasMemory(c));
    bokehLayers.forEach((c) => releaseCanvasMemory(c));
    depthSliceGroups.forEach((group) => group.forEach((s) => releaseCanvasMemory(s.canvas)));
    cachedVignette = null;

    if (debugEnabled && beforeDisposeSnap) {
      const afterDisposeSnap = summarizeImageBuffers('compositor:after-dispose', [
        {
          label: 'compositorSurfacesReleased',
          width: 0,
          height: 0,
          byteLength: 0,
          count: 0,
          format: 'released',
        },
      ]);
      emitCompositorTransition('compositor:dispose', beforeDisposeSnap, afterDisposeSnap, {
        releasedBakedCount: bakedSources.length,
        releasedBokehCount: bokehLayers.length,
        releasedDepthSlicesCount: depthSliceGroups.reduce((sum, g) => sum + g.length, 0),
      });
    }
  };

  return {
    drawFrameAt,
    dispose,
    stats: {
      bakedCount: bakedSources.length,
      bokehCount: bokehLayers.length,
      depthSlicesCount: depthSliceGroups.reduce((sum, g) => sum + g.length, 0),
      highlightsCount: highlightMap.reduce((sum, h) => sum + h.length, 0),
    },
  };
}
