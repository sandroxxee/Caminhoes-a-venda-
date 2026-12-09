import React, { useEffect, useRef, useState } from 'react';
import {
  ensureHeroFontsLoaded,
  getHeroFontFamily,
  type HeroColorTheme,
  type HeroFontId,
  type HeroRibbonTheme,
  type HeroTextLayer,
} from '../utils/heroTypography';
import type { SiteSettings } from '../utils/siteAppearance';
import { OptimizedImage } from './OptimizedImage';

interface HeroCoverCompositionProps {
  settings: SiteSettings;
  /** Compact mode for Admin studio preview */
  previewMode?: boolean;
  /** Enables direct pointer drag & selection of custom text layers */
  interactive?: boolean;
  selectedLayerId?: string | null;
  onSelectLayer?: (layerId: string) => void;
  onMoveLayer?: (layerId: string, xPercent: number, yPercent: number) => void;
  /** Optional children rendered inside the hero main content column (e.g. subtitle, checkmarks) */
  children?: React.ReactNode;
  /** Optional full-width slot below the hero copy (e.g. wide floating search bar) */
  bottomSlot?: React.ReactNode;
}

const HIGHLIGHT_STYLES: Record<
  HeroColorTheme,
  { color: string; glow: string; swooshColor: string; swooshEnd: string }
> = {
  gold: {
    color: '#facc15',
    glow: '0 4px 20px rgba(250, 204, 21, 0.42)',
    swooshColor: '#fde047',
    swooshEnd: '#f59e0b',
  },
  'electric-blue': {
    color: '#38bdf8',
    glow: '0 4px 24px rgba(56, 189, 248, 0.55)',
    swooshColor: '#38bdf8',
    swooshEnd: '#1d4ed8',
  },
  'chrome-blue': {
    color: '#60a5fa',
    glow: '0 4px 22px rgba(96, 165, 250, 0.5)',
    swooshColor: '#e2e8f0',
    swooshEnd: '#38bdf8',
  },
  'fire-amber': {
    color: '#fb923c',
    glow: '0 4px 22px rgba(251, 146, 60, 0.5)',
    swooshColor: '#fbbf24',
    swooshEnd: '#ea580c',
  },
  'pure-white': {
    color: '#ffffff',
    glow: '0 4px 18px rgba(255, 255, 255, 0.35)',
    swooshColor: '#ffffff',
    swooshEnd: '#93c5fd',
  },
};

const RIBBON_STYLES: Record<HeroRibbonTheme, { bg: string; border: string; text: string }> = {
  'blue-glow': {
    bg: 'linear-gradient(135deg, #0284c7 0%, #1d4ed8 55%, #0ea5e9 100%)',
    border: 'rgba(125, 211, 252, 0.65)',
    text: '#ffffff',
  },
  'gold-dark': {
    bg: 'linear-gradient(135deg, #b45309 0%, #d97706 55%, #f59e0b 100%)',
    border: 'rgba(254, 240, 138, 0.65)',
    text: '#ffffff',
  },
  emerald: {
    bg: 'linear-gradient(135deg, #047857 0%, #059669 55%, #10b981 100%)',
    border: 'rgba(167, 243, 208, 0.65)',
    text: '#ffffff',
  },
};

const STROKE_SHADOW =
  '-2px -2px 0 rgba(2,6,23,0.92), 2px -2px 0 rgba(2,6,23,0.92), -2px 2px 0 rgba(2,6,23,0.92), 2px 2px 0 rgba(2,6,23,0.92), 0 6px 18px rgba(0,0,0,0.88)';
const SOFT_SHADOW = '0 4px 18px rgba(0,0,0,0.82)';

const BrushSwooshSvg: React.FC<{ colorStart: string; colorEnd?: string; className?: string }> = ({
  colorStart,
  colorEnd,
  className = 'w-48 h-4',
}) => {
  const gradId = React.useId().replace(/:/g, '');
  return (
    <svg
      viewBox="0 0 240 22"
      fill="none"
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="11" x2="240" y2="11" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={colorStart} stopOpacity="0.15" />
          <stop offset="35%" stopColor={colorStart} stopOpacity="1" />
          <stop offset="85%" stopColor={colorEnd || colorStart} stopOpacity="0.95" />
          <stop offset="100%" stopColor={colorEnd || colorStart} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path
        d="M4 17C64 5 150 2 236 10C156 9 76 12 10 20C5 20.5 1.5 18 4 17Z"
        fill={`url(#${gradId})`}
      />
    </svg>
  );
};

export const HeroCoverComposition: React.FC<HeroCoverCompositionProps> = ({
  settings,
  previewMode = false,
  interactive = false,
  selectedLayerId = null,
  onSelectLayer,
  onMoveLayer,
  children,
  bottomSlot,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const typo = settings.heroTypography;
  const highlightTheme = HIGHLIGHT_STYLES[typo.headlineColorTheme] || HIGHLIGHT_STYLES.gold;
  const ribbonTheme = RIBBON_STYLES[typo.ribbonTheme] || RIBBON_STYLES['blue-glow'];

  useEffect(() => {
    const neededFonts: HeroFontId[] = [
      ...typo.installedFontIds,
      typo.headlineFontId,
      typo.calloutFontId,
      ...typo.customLayers.map((l) => l.fontId),
    ];
    ensureHeroFontsLoaded(neededFonts);
  }, [typo]);

  const heroPositionClass =
    settings.heroImagePosition === 'left'
      ? 'object-left'
      : settings.heroImagePosition === 'top'
        ? 'object-top'
        : settings.heroImagePosition === 'bottom'
          ? 'object-bottom'
          : settings.heroImagePosition === 'center'
            ? 'object-center'
            : previewMode
              ? 'object-right'
              : 'object-right sm:object-center';

  const scrimAlpha = Math.max(0.35, Math.min(0.95, (settings.heroOverlayOpacity ?? 82) / 100));
  const scaleFactor = Math.max(0.75, Math.min(1.3, (typo.headlineScale ?? 100) / 100));
  const headlineBasePx = previewMode ? Math.round(32 * scaleFactor) : Math.round(52 * scaleFactor);
  const highlightBasePx = previewMode ? Math.round(42 * scaleFactor) : Math.round(68 * scaleFactor);

  const calloutAccentColor =
    typo.calloutColorTheme === 'gold'
      ? '#facc15'
      : typo.calloutColorTheme === 'pure-white'
        ? '#ffffff'
        : '#38bdf8';

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive || !draggingId || !containerRef.current || !onMoveLayer) return;
    const rect = containerRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const xPct = Math.max(4, Math.min(92, Math.round(((e.clientX - rect.left) / rect.width) * 100)));
    const yPct = Math.max(6, Math.min(90, Math.round(((e.clientY - rect.top) / rect.height) * 100)));
    onMoveLayer(draggingId, xPct, yPct);
  };

  const handlePointerUp = () => {
    if (draggingId) setDraggingId(null);
  };

  return (
    <section
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
      className={`relative flex flex-col justify-between overflow-hidden select-none ${
        previewMode ? 'min-h-[300px] sm:min-h-[360px] bg-[#040a18]' : 'min-h-[250px] sm:min-h-[330px]'
      }`}
    >
      {/* Full-bleed Hero Background Image */}
      <div className="absolute inset-0 z-0">
        {previewMode ? (
          <img
            src={settings.heroImageUrl}
            alt="Prévia da capa principal"
            className={`w-full h-full object-cover ${heroPositionClass}`}
          />
        ) : (
          <OptimizedImage
            src={settings.heroImageUrl}
            alt="Capa principal Caminhões à Venda"
            variant="hero"
            priority
            wrapperClassName="w-full h-full hero-bg-motion"
            className={`w-full h-full object-cover ${heroPositionClass}`}
          />
        )}
        <div
          className="absolute inset-0"
          style={{
            background: `linear-gradient(90deg, rgba(3, 9, 26, ${Math.min(0.96, scrimAlpha + 0.1).toFixed(2)}) 0%, rgba(4, 13, 36, ${(scrimAlpha * 0.72).toFixed(2)}) 46%, rgba(4, 13, 36, ${(scrimAlpha * 0.18).toFixed(2)}) 100%)`,
          }}
        />
        {!previewMode && (
          <>
            <div
              aria-hidden="true"
              className="hero-sheen-beam pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/15 to-transparent"
            />
            <div className="hidden dark:block absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#040a18] via-[#040a18]/75 to-transparent" />
            <div className="dark:hidden absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/40 to-transparent" />
          </>
        )}
      </div>

      {/* TOP-RIGHT BRUSH / SCRIPT CALLOUT (Admin Studio preview only — keeps live hero clean) */}
      {previewMode && typo.calloutEnabled && (
        <div
          className="block top-4 right-4 sm:top-6 sm:right-7 absolute z-20 pointer-events-none text-right"
          style={{
            transform: `rotate(${typo.calloutTiltDeg}deg)`,
            fontFamily: getHeroFontFamily(typo.calloutFontId),
          }}
        >
          <div
            className="text-xl sm:text-2xl text-white leading-tight font-bold"
            style={{ textShadow: STROKE_SHADOW }}
          >
            {typo.calloutLine1}
          </div>
          <div
            className="text-2xl sm:text-4xl leading-none font-bold -mt-0.5"
            style={{
              color: calloutAccentColor,
              textShadow: `${STROKE_SHADOW}, 0 0 22px ${calloutAccentColor}80`,
            }}
          >
            {typo.calloutLine2}
          </div>
          {typo.calloutSwoosh && (
            <div className="flex justify-end mt-1">
              <BrushSwooshSvg
                colorStart="#ffffff"
                colorEnd={calloutAccentColor}
                className="w-36 h-3.5"
              />
            </div>
          )}
        </div>
      )}

      {/* BOTTOM-RIGHT DIAGONAL RIBBON BADGE (Admin Studio preview only — keeps live hero clean) */}
      {previewMode && typo.ribbonEnabled && (
        <div className="block absolute bottom-0 right-0 z-20 pointer-events-none">
          <div
            className="pl-12 pr-6 py-3 sm:pl-14 sm:pr-8 sm:py-4 text-right shadow-[0_0_30px_rgba(14,165,233,0.45)]"
            style={{
              background: ribbonTheme.bg,
              clipPath: 'polygon(14% 0%, 100% 0%, 100% 100%, 0% 100%)',
              borderTop: `2px solid ${ribbonTheme.border}`,
              fontFamily: getHeroFontFamily(typo.headlineFontId),
            }}
          >
            <div
              className="text-xs sm:text-sm italic font-black leading-tight"
              style={{ color: ribbonTheme.text, textShadow: SOFT_SHADOW }}
            >
              {typo.ribbonLine1}
              <br />
              {typo.ribbonLine2}
            </div>
            <div className="flex justify-end mt-1">
              <BrushSwooshSvg colorStart="#ffffff" colorEnd="#bae6fd" className="w-28 h-2.5" />
            </div>
          </div>
        </div>
      )}

      {/* FREE-FORM CUSTOM TEXT LAYERS (DRAGGABLE IN ADMIN STUDIO) */}
      {typo.customLayers.map((layer: HeroTextLayer) => {
        const isSelected = interactive && selectedLayerId === layer.id;
        const scaledFontPx = previewMode ? Math.max(14, Math.round(layer.sizePx * 0.72)) : layer.sizePx;
        return (
          <div
            key={layer.id}
            onPointerDown={(e) => {
              if (!interactive) return;
              e.stopPropagation();
              onSelectLayer?.(layer.id);
              setDraggingId(layer.id);
            }}
            style={{
              left: `${layer.xPercent}%`,
              top: `${layer.yPercent}%`,
              transform: `translate(-50%, -50%) rotate(${layer.tiltDeg}deg)`,
              fontFamily: getHeroFontFamily(layer.fontId),
              fontSize: `${scaledFontPx}px`,
              color: layer.color,
              fontStyle: layer.italic ? 'italic' : 'normal',
              textTransform: layer.uppercase ? 'uppercase' : 'none',
              textShadow: layer.stroke ? STROKE_SHADOW : SOFT_SHADOW,
            }}
            className={`absolute z-30 leading-tight font-extrabold whitespace-nowrap ${
              interactive
                ? `cursor-grab active:cursor-grabbing px-2 py-1 rounded-xl transition-shadow ${
                    isSelected
                      ? 'ring-2 ring-[#facc15] bg-black/25 shadow-lg'
                      : 'hover:ring-1 hover:ring-white/60'
                  }`
                : 'pointer-events-none'
            }`}
          >
            <span>{layer.text}</span>
            {layer.swoosh && (
              <div className="mt-0.5 flex justify-center">
                <BrushSwooshSvg colorStart={layer.color} colorEnd="#ffffff" className="w-full max-w-[180px] h-3" />
              </div>
            )}
          </div>
        );
      })}

      {/* MAIN LEFT HERO CONTENT */}
      <div
        className={`${
          previewMode ? 'p-5 sm:p-7' : 'site-container pt-8 sm:pt-12 pb-10'
        } relative z-10`}
      >
        <div className="max-w-2xl space-y-4">
          <div
            style={{
              transform: `rotate(${typo.headlineTiltDeg}deg)`,
              transformOrigin: 'left center',
              fontFamily: getHeroFontFamily(typo.headlineFontId),
            }}
          >
            <h1
              data-testid="hero-cover-headline"
              className={`font-black tracking-tight leading-[0.94] text-white ${
                typo.headlineItalic ? 'italic' : ''
              } ${typo.headlineUppercase ? 'uppercase' : ''}`}
              style={{
                fontSize: `clamp(${Math.round(headlineBasePx * 0.65)}px, ${previewMode ? '3.5vw' : '4.8vw'}, ${headlineBasePx}px)`,
                textShadow: typo.headlineStroke ? STROKE_SHADOW : SOFT_SHADOW,
              }}
            >
              <span
                data-text={settings.heroTitleTop}
                className={
                  previewMode
                    ? 'inline-block'
                    : 'hero-line-enter hero-letter-reflect hero-letter-reflect-once'
                }
              >
                {settings.heroTitleTop}
              </span>
              <br />
              <span
                data-text={settings.heroTitleHighlight}
                className={`block my-0.5 ${
                  previewMode ? '' : 'hero-highlight-enter hero-letter-reflect'
                }`}
                style={{
                  color: highlightTheme.color,
                  fontSize: `clamp(${Math.round(highlightBasePx * 0.65)}px, ${previewMode ? '4.5vw' : '5.8vw'}, ${highlightBasePx}px)`,
                  textShadow: typo.headlineStroke
                    ? `${STROKE_SHADOW}, ${highlightTheme.glow}`
                    : `${SOFT_SHADOW}, ${highlightTheme.glow}`,
                }}
              >
                {settings.heroTitleHighlight}
              </span>
              <span
                data-text={settings.heroTitleBottom}
                className={
                  previewMode
                    ? 'inline-block'
                    : 'hero-line-enter hero-letter-reflect hero-letter-reflect-once'
                }
                style={previewMode ? undefined : { animationDelay: '0.18s' }}
              >
                {settings.heroTitleBottom}
              </span>
            </h1>

            {typo.headlineSwoosh && (
              <div className={previewMode ? 'mt-2' : 'mt-2 hero-swoosh-enter'}>
                <BrushSwooshSvg
                  colorStart={highlightTheme.swooshColor}
                  colorEnd={highlightTheme.swooshEnd}
                  className={previewMode ? 'w-44 h-3.5' : 'w-56 sm:w-72 h-4'}
                />
              </div>
            )}
          </div>

          {children && (
            <div className={previewMode ? undefined : 'hero-sub-enter'}>{children}</div>
          )}
        </div>
        {bottomSlot && (
          <div className={previewMode ? undefined : 'hero-search-enter'}>{bottomSlot}</div>
        )}
      </div>
    </section>
  );
};

/**
 * Exports the composed hero cover (background photo + scrim + typography + brush callout + custom layers)
 * to a high-resolution PNG file (1600x720) directly in the browser.
 */
export async function exportHeroCoverToPng(settings: SiteSettings): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  const typo = settings.heroTypography;
  ensureHeroFontsLoaded([
    ...typo.installedFontIds,
    typo.headlineFontId,
    typo.calloutFontId,
    ...typo.customLayers.map((l) => l.fontId),
  ]);
  if ('fonts' in document) {
    try {
      await document.fonts.ready;
    } catch {
      // continue best-effort
    }
  }

  const width = 1600;
  const height = 720;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  // Background fallback
  ctx.fillStyle = '#040a18';
  ctx.fillRect(0, 0, width, height);

  // Load cover image
  await new Promise<void>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const imgRatio = img.width / img.height;
      const targetRatio = width / height;
      let drawW = width;
      let drawH = height;
      let offsetX = 0;
      let offsetY = 0;

      if (imgRatio > targetRatio) {
        drawW = height * imgRatio;
        offsetX =
          settings.heroImagePosition === 'left'
            ? 0
            : settings.heroImagePosition === 'right'
              ? width - drawW
              : (width - drawW) / 2;
      } else {
        drawH = width / imgRatio;
        offsetY =
          settings.heroImagePosition === 'top'
            ? 0
            : settings.heroImagePosition === 'bottom'
              ? height - drawH
              : (height - drawH) / 2;
      }
      ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
      resolve();
    };
    img.onerror = () => resolve();
    img.src = settings.heroImageUrl;
  });

  // Gradient scrim
  const scrimAlpha = Math.max(0.35, Math.min(0.95, (settings.heroOverlayOpacity ?? 82) / 100));
  const grad = ctx.createLinearGradient(0, 0, width, 0);
  grad.addColorStop(0, `rgba(3, 9, 26, ${Math.min(0.96, scrimAlpha + 0.1).toFixed(2)})`);
  grad.addColorStop(0.46, `rgba(4, 13, 36, ${(scrimAlpha * 0.72).toFixed(2)})`);
  grad.addColorStop(1, `rgba(4, 13, 36, ${(scrimAlpha * 0.16).toFixed(2)})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  const highlightTheme = HIGHLIGHT_STYLES[typo.headlineColorTheme] || HIGHLIGHT_STYLES.gold;
  const scaleFactor = Math.max(0.75, Math.min(1.3, (typo.headlineScale ?? 100) / 100));
  const headlineFamily = getHeroFontFamily(typo.headlineFontId);

  const drawOutlinedText = (
    text: string,
    x: number,
    y: number,
    color: string,
    stroke: boolean,
    align: CanvasTextAlign = 'left'
  ) => {
    ctx.textAlign = align;
    ctx.shadowColor = 'rgba(0,0,0,0.85)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
    if (stroke) {
      ctx.lineWidth = 8;
      ctx.strokeStyle = 'rgba(2,6,23,0.92)';
      ctx.lineJoin = 'round';
      ctx.strokeText(text, x, y);
    }
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
  };

  // Left Headline
  ctx.save();
  ctx.translate(90, 220);
  ctx.rotate((typo.headlineTiltDeg * Math.PI) / 180);
  const stylePrefix = typo.headlineItalic ? 'italic ' : '';
  const fmt = (s: string) => (typo.headlineUppercase ? s.toUpperCase() : s);
  const size1 = Math.round(74 * scaleFactor);
  const size2 = Math.round(98 * scaleFactor);
  ctx.font = `${stylePrefix}900 ${size1}px ${headlineFamily}`;
  drawOutlinedText(fmt(settings.heroTitleTop), 0, 0, '#ffffff', typo.headlineStroke);
  ctx.font = `${stylePrefix}900 ${size2}px ${headlineFamily}`;
  drawOutlinedText(fmt(settings.heroTitleHighlight), 0, size2 * 0.96, highlightTheme.color, typo.headlineStroke);
  ctx.font = `${stylePrefix}900 ${size1}px ${headlineFamily}`;
  drawOutlinedText(
    fmt(settings.heroTitleBottom),
    0,
    size2 * 0.96 + size1 * 1.02,
    '#ffffff',
    typo.headlineStroke
  );
  ctx.restore();

  // Top-right Brush Callout
  if (typo.calloutEnabled) {
    const calloutFamily = getHeroFontFamily(typo.calloutFontId);
    const accent =
      typo.calloutColorTheme === 'gold'
        ? '#facc15'
        : typo.calloutColorTheme === 'pure-white'
          ? '#ffffff'
          : '#38bdf8';
    ctx.save();
    ctx.translate(width - 90, 125);
    ctx.rotate((typo.calloutTiltDeg * Math.PI) / 180);
    ctx.font = `700 48px ${calloutFamily}`;
    drawOutlinedText(typo.calloutLine1, 0, 0, '#ffffff', true, 'right');
    ctx.font = `700 72px ${calloutFamily}`;
    drawOutlinedText(typo.calloutLine2, 0, 68, accent, true, 'right');
    ctx.restore();
  }

  // Custom free layers
  for (const layer of typo.customLayers) {
    ctx.save();
    ctx.translate((layer.xPercent / 100) * width, (layer.yPercent / 100) * height);
    ctx.rotate((layer.tiltDeg * Math.PI) / 180);
    const fam = getHeroFontFamily(layer.fontId);
    const lStyle = layer.italic ? 'italic ' : '';
    ctx.font = `${lStyle}800 ${Math.round(layer.sizePx * 1.35)}px ${fam}`;
    drawOutlinedText(
      layer.uppercase ? layer.text.toUpperCase() : layer.text,
      0,
      0,
      layer.color,
      layer.stroke,
      'center'
    );
    ctx.restore();
  }

  try {
    const pngUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = pngUrl;
    a.download = 'capa-caminhoes-a-venda.png';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return true;
  } catch {
    return false;
  }
}
