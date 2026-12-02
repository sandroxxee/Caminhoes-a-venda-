import React from 'react';
import {
  Image as ImageIcon,
  Film,
  Download,
  Copy,
  Check,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Move,
  ArrowUp,
  ArrowDown,
  SkipBack,
  Play,
  Pause,
  SkipForward,
  SlidersHorizontal,
  CopyCheck,
  RotateCcw,
  ZoomOut,
  ZoomIn,
  Maximize2,
} from 'lucide-react';
import {
  CREATIVE_FORMATS,
  CREATIVE_THEMES,
  CREATIVE_DRAGGABLE_ELEMENTS,
  type CreativeFormatId,
  type CreativeStudioConfig,
  type CreativeDraggableElementId,
  type CreativeElementTransform,
  getFormatSpec,
  getThemeSpec,
  getPhotoAdjustment,
} from '../../utils/socialCreativeStudio';
import {
  PHOTO_ZOOM_MIN,
  PHOTO_ZOOM_MAX,
  clampPhotoZoom,
  clampPhotoOffset,
  isCustomPhotoAdjustment,
  type PhotoFrameAdjustment,
} from '../../creative/truckVisibilityEnhance';
import { FORMAT_ICONS, type PreviewMode } from './CreativeTypes';
import { useCreativeStudioGestures } from './useCreativeStudioGestures';

export interface CreativeStageCanvasProps {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  config: CreativeStudioConfig;
  previewMode: PreviewMode;
  isLoadingAssets: boolean;
  isPlayingReels: boolean;
  reelsPreviewProgress: number;
  reelsPlaybackState: any;
  dragTargetMode: 'auto' | CreativeDraggableElementId;
  selectedCanvasElement: CreativeDraggableElementId;
  activeCanvasPhotoUrl: string;
  activeCanvasPhotoIndex: number;
  isExportingVideo: boolean;
  videoExportProgress: number;
  copiedKey: string | null;

  // Handlers
  onSelectFormat: (formatId: CreativeFormatId) => void;
  onSetPreviewMode: (mode: PreviewMode) => void;
  onCycleTheme: (delta: -1 | 1) => void;
  onToggleSafeZone: () => void;
  onSelectCanvasElement: (elementId: CreativeDraggableElementId) => void;
  onSetDragTargetMode: (mode: 'auto' | CreativeDraggableElementId) => void;
  onUpdateElementTransform: (
    elementId: CreativeDraggableElementId,
    patch: Partial<CreativeElementTransform>
  ) => void;
  onResetElementTransform: (elementId: CreativeDraggableElementId) => void;
  onResetAllElementTransforms: () => void;
  onSelectEditingPhoto: (idx: number) => void;
  onUpdatePhotoAdjustment: (photoUrl: string, patch: Partial<PhotoFrameAdjustment>) => void;
  onResetPhotoAdjustment: (photoUrl: string) => void;
  onApplyAdjustmentToAll: (adj: PhotoFrameAdjustment) => void;
  onStepReelsSlide: (delta: -1 | 1) => void;
  onTogglePlayReels: () => void;
  onScrubReelsProgress: (progress: number) => void;
  onDownloadActivePng: () => void;
  onCopyActivePng: () => void;
  onExportReelsVideo: () => void;
}

export const CreativeStageCanvas: React.FC<CreativeStageCanvasProps> = ({
  canvasRef,
  config,
  previewMode,
  isLoadingAssets,
  isPlayingReels,
  reelsPreviewProgress,
  reelsPlaybackState,
  dragTargetMode,
  selectedCanvasElement,
  activeCanvasPhotoUrl,
  activeCanvasPhotoIndex,
  isExportingVideo,
  videoExportProgress,
  copiedKey,

  onSelectFormat,
  onSetPreviewMode,
  onCycleTheme,
  onToggleSafeZone,
  onSelectCanvasElement,
  onSetDragTargetMode,
  onUpdateElementTransform,
  onResetElementTransform,
  onResetAllElementTransforms,
  onSelectEditingPhoto,
  onUpdatePhotoAdjustment,
  onResetPhotoAdjustment,
  onApplyAdjustmentToAll,
  onStepReelsSlide,
  onTogglePlayReels,
  onScrubReelsProgress,
  onDownloadActivePng,
  onCopyActivePng,
  onExportReelsVideo,
}) => {
  const activeFormatSpec = getFormatSpec(config.format);
  const activeThemeIndex = CREATIVE_THEMES.findIndex((t) => t.id === config.theme);
  const activeThemeSpec = getThemeSpec(config.theme);
  const isWideFormat = config.format === 'whatsapp-wide';

  const {
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handlePointerCancel,
  } = useCreativeStudioGestures({
    canvasRef,
    config,
    dragTargetMode,
    activeCanvasPhotoUrl,
    activeCanvasPhotoIndex,
    onSelectCanvasElement,
    onUpdateElementTransform,
    onUpdatePhotoAdjustment,
  });

  const activeElMeta =
    CREATIVE_DRAGGABLE_ELEMENTS.find((el) => el.id === selectedCanvasElement) ||
    CREATIVE_DRAGGABLE_ELEMENTS[1];
  const activeElTf = config.elementTransforms?.[selectedCanvasElement] || {
    dx: 0,
    dy: 0,
    scale: 1,
  };
  const hasAnyTransform =
    Boolean(config.elementTransforms) &&
    Object.keys(config.elementTransforms || {}).length > 0;

  const quickAdj = activeCanvasPhotoUrl
    ? getPhotoAdjustment(config, activeCanvasPhotoUrl, activeCanvasPhotoIndex)
    : null;
  const quickCustomized = quickAdj ? isCustomPhotoAdjustment(quickAdj) : false;

  return (
    <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-2xl p-3 sm:p-4 space-y-3">
      {/* Top Bar: Compact 4-Format Switcher + Mode + Quick Theme Cycler in Single Line */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-slate-200 dark:border-blue-500/20">
        {/* Format Switcher */}
        <div
          role="tablist"
          aria-label="Formato da arte"
          className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-[#050c1d] rounded-lg border border-slate-200 dark:border-blue-500/20"
        >
          {CREATIVE_FORMATS.map((fmt) => {
            const Icon = FORMAT_ICONS[fmt.id];
            const active = config.format === fmt.id;
            return (
              <button
                key={fmt.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`studio-format-${fmt.id}`}
                onClick={() => onSelectFormat(fmt.id)}
                className={`px-2 py-1 rounded-md text-xs font-extrabold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 dark:bg-[#1877f2] text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{fmt.shortLabel}</span>
              </button>
            );
          })}
        </div>

        {/* Mode Switcher + Theme Cycler */}
        <div className="flex items-center gap-1.5 ml-auto">
          {config.format === 'status-reels' && (
            <div className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-[#050c1d] rounded-lg border border-slate-200 dark:border-blue-500/20">
              <button
                type="button"
                onClick={() => onSetPreviewMode('static')}
                className={`px-2 py-1 rounded text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                  previewMode === 'static'
                    ? 'bg-white dark:bg-[#13254d] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <ImageIcon className="w-3 h-3" /> PNG
              </button>
              <button
                type="button"
                data-testid="studio-mode-reels"
                onClick={() => onSetPreviewMode('reels')}
                className={`px-2 py-1 rounded text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                  previewMode === 'reels'
                    ? 'bg-[#1877f2] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Film className="w-3 h-3" /> Reels
              </button>
            </div>
          )}

          {/* Quick Theme Cycler */}
          <div className="inline-flex items-center gap-0.5 rounded-lg bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/20 px-1 py-0.5">
            <button
              type="button"
              onClick={() => onCycleTheme(-1)}
              aria-label="Identidade visual anterior"
              className="p-1 rounded text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-3 h-3" />
            </button>
            <span className="px-1 text-[11px] font-extrabold text-slate-800 dark:text-slate-100 whitespace-nowrap">
              {activeThemeSpec.label}
            </span>
            <button
              type="button"
              onClick={() => onCycleTheme(1)}
              aria-label="Próxima identidade visual"
              className="p-1 rounded text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              <ChevronRight className="w-3 h-3" />
            </button>
          </div>

          {config.format === 'status-reels' && (
            <button
              type="button"
              aria-pressed={config.showSafeZone}
              onClick={onToggleSafeZone}
              className={`px-2 py-1 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                config.showSafeZone
                  ? 'border-sky-500 bg-sky-50 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300'
                  : 'border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#0b162f] text-slate-600 dark:text-slate-300'
              }`}
            >
              <ShieldCheck className="w-3 h-3" />
              <span className="hidden sm:inline">Zona Segura</span>
            </button>
          )}

          <span className="text-[10px] text-slate-400 font-mono hidden md:inline whitespace-nowrap pl-1">
            {activeFormatSpec.width}×{activeFormatSpec.height}
          </span>
        </div>
      </div>

      {/* Main Workstation: Canvas Viewport + Docked Side Tool Palette */}
      <div
        className={`grid gap-3 items-start ${
          isWideFormat
            ? 'grid-cols-1'
            : 'grid-cols-1 xl:grid-cols-12'
        }`}
      >
        {/* Left/Center: Canvas Viewport */}
        <div
          className={`relative rounded-xl bg-slate-950/90 dark:bg-[#040814] border border-slate-300 dark:border-blue-500/25 p-2 sm:p-3 flex items-center justify-center min-h-[380px] overflow-hidden ${
            isWideFormat ? 'w-full' : 'xl:col-span-7 2xl:col-span-7'
          }`}
        >
          <canvas
            ref={canvasRef}
            data-testid="studio-preview-canvas"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerCancel}
            title="Arraste textos, logos ou foto na tela para ajustar"
            className={`rounded-lg shadow-2xl ring-1 ring-white/10 max-w-full h-auto object-contain antialiased touch-none cursor-grab active:cursor-grabbing ${
              config.format === 'status-reels'
                ? 'max-h-[520px] min-h-[360px] w-auto'
                : config.format === 'insta-portrait'
                  ? 'max-h-[500px] w-auto'
                  : config.format === 'insta-square'
                    ? 'max-h-[460px] w-auto'
                    : 'w-full max-h-[380px]'
            }`}
          />

          {isLoadingAssets && (
            <div className="absolute inset-0 bg-slate-950/60 rounded-xl flex items-center justify-center pointer-events-none">
              <div className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs font-bold inline-flex items-center gap-2">
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                Carregando fotos...
              </div>
            </div>
          )}
        </div>

        {/* Right / Docked: Compact Quick Adjustment Palette (Fills what used to be 700px of empty space!) */}
        <div
          className={`space-y-2.5 ${
            isWideFormat ? 'w-full grid grid-cols-1 md:grid-cols-3 gap-2.5 space-y-0' : 'xl:col-span-5 2xl:col-span-5'
          }`}
        >
          {/* Action Card: Export Buttons (Immediate Access without scrolling!) */}
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/20 space-y-2">
            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                data-testid="studio-btn-download-png"
                onClick={onDownloadActivePng}
                disabled={isLoadingAssets}
                className="w-full py-2 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-[#1877f2] dark:hover:bg-[#0f5fc8] disabled:opacity-60 text-white text-xs font-black inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Baixar Arte ({activeFormatSpec.shortLabel})</span>
              </button>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={onCopyActivePng}
                  disabled={isLoadingAssets}
                  className="py-1.5 px-2 rounded-lg border border-slate-300 dark:border-blue-500/30 bg-white dark:bg-[#0b162f] text-slate-800 dark:text-white text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer truncate"
                >
                  {copiedKey === 'image' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Copiada!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar</span>
                    </>
                  )}
                </button>

                {config.format === 'status-reels' ? (
                  <button
                    type="button"
                    data-testid="studio-btn-export-reels"
                    onClick={onExportReelsVideo}
                    disabled={isExportingVideo || isLoadingAssets}
                    className="py-1.5 px-2 rounded-lg bg-gradient-to-r from-fuchsia-600 to-amber-500 hover:opacity-95 disabled:opacity-60 text-white text-[11px] font-black inline-flex items-center justify-center gap-1 cursor-pointer truncate"
                  >
                    <Film className="w-3.5 h-3.5" />
                    <span>
                      {isExportingVideo ? `${videoExportProgress}%` : `Vídeo (${config.reelsDurationSec}s)`}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onSelectFormat('status-reels')}
                    className="py-1.5 px-2 rounded-lg border border-slate-300 dark:border-blue-500/30 bg-white dark:bg-[#0b162f] text-slate-800 dark:text-white text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer truncate"
                  >
                    <Film className="w-3.5 h-3.5 text-fuchsia-500" />
                    <span>Ver Reels</span>
                  </button>
                )}
              </div>
            </div>

            {/* Video Progress */}
            {isExportingVideo && (
              <div className="space-y-1 pt-1">
                <div className="flex items-center justify-between text-[10px] font-bold text-slate-700 dark:text-slate-300 tabular-nums">
                  <span>Renderizando vídeo 30fps...</span>
                  <span>{videoExportProgress}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-[#1877f2] transition-all duration-150"
                    style={{ width: `${videoExportProgress}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Photo Framing Card */}
          {quickAdj && activeCanvasPhotoUrl && (
            <div
              data-testid="studio-quick-photo-bar"
              className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/20 space-y-2"
            >
              <div className="flex items-center justify-between gap-1 text-[11px]">
                <div className="flex items-center gap-1">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#1877f2] dark:text-[#38bdf8]" />
                  <span className="font-extrabold text-slate-800 dark:text-slate-100">
                    Enquadrar Foto
                  </span>
                </div>

                <div className="flex items-center gap-1.5 text-[10px]">
                  {config.selectedPhotoUrls.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onApplyAdjustmentToAll(quickAdj)}
                      title="Aplicar em todas as fotos"
                      className="text-slate-600 dark:text-slate-300 hover:text-[#1877f2] font-bold inline-flex items-center gap-0.5 cursor-pointer"
                    >
                      <CopyCheck className="w-3 h-3" /> Todas
                    </button>
                  )}
                  {quickCustomized && (
                    <button
                      type="button"
                      data-testid="quick-bar-reset"
                      onClick={() => onResetPhotoAdjustment(activeCanvasPhotoUrl)}
                      className="text-[#1877f2] dark:text-[#38bdf8] font-bold inline-flex items-center gap-0.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" /> Reset
                    </button>
                  )}
                </div>
              </div>

              {/* Photo Selector Chips */}
              <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                {config.selectedPhotoUrls.map((url, idx) => {
                  const isActive = idx === activeCanvasPhotoIndex;
                  const adj = getPhotoAdjustment(config, url, idx);
                  const edited = isCustomPhotoAdjustment(adj);
                  return (
                    <button
                      key={`${url}-quick-${idx}`}
                      type="button"
                      data-testid={`quick-bar-photo-${idx}`}
                      onClick={() => onSelectEditingPhoto(idx)}
                      className={`shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] font-extrabold transition-colors cursor-pointer ${
                        isActive
                          ? 'border-[#1877f2] bg-blue-50 dark:bg-[#1877f2]/25 text-[#1877f2] dark:text-white'
                          : 'border-slate-200 dark:border-blue-500/20 bg-white dark:bg-[#0b162f] text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <span className="tabular-nums">{idx === 0 ? 'Capa' : `${idx + 1}`}</span>
                      {edited && <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />}
                    </button>
                  );
                })}
              </div>

              {/* Zoom Slider + Presets + Nudge */}
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="quick-bar-zoom-out"
                    aria-label="Diminuir zoom"
                    onClick={() =>
                      onUpdatePhotoAdjustment(activeCanvasPhotoUrl, {
                        zoom: clampPhotoZoom(quickAdj.zoom - 0.08),
                      })
                    }
                    className="p-1 rounded border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#0b162f] text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <ZoomOut className="w-3 h-3" />
                  </button>

                  <input
                    type="range"
                    data-testid="quick-bar-zoom-slider"
                    aria-label="Zoom da foto"
                    min={PHOTO_ZOOM_MIN}
                    max={PHOTO_ZOOM_MAX}
                    step={0.02}
                    value={quickAdj.zoom}
                    onChange={(e) =>
                      onUpdatePhotoAdjustment(activeCanvasPhotoUrl, {
                        zoom: Number(e.target.value),
                      })
                    }
                    className="flex-1 accent-[#1877f2] cursor-pointer"
                  />

                  <button
                    type="button"
                    data-testid="quick-bar-zoom-in"
                    aria-label="Aumentar zoom"
                    onClick={() =>
                      onUpdatePhotoAdjustment(activeCanvasPhotoUrl, {
                        zoom: clampPhotoZoom(quickAdj.zoom + 0.08),
                      })
                    }
                    className="p-1 rounded border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#0b162f] text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <ZoomIn className="w-3 h-3" />
                  </button>

                  <span className="text-[10px] font-mono font-black text-slate-800 dark:text-slate-100 tabular-nums w-8 text-right">
                    {Math.round(quickAdj.zoom * 100)}%
                  </span>
                </div>

                <div className="flex items-center justify-between gap-1">
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      data-testid="quick-bar-fit"
                      onClick={() =>
                        onUpdatePhotoAdjustment(activeCanvasPhotoUrl, {
                          zoom: 0.86,
                          offsetX: 0,
                          offsetY: 0,
                        })
                      }
                      className="px-2 py-0.5 rounded border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#0b162f] text-[10px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      Encaixar
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdatePhotoAdjustment(activeCanvasPhotoUrl, {
                          zoom: 1,
                          offsetX: 0,
                          offsetY: 0,
                        })
                      }
                      className="px-2 py-0.5 rounded border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#0b162f] text-[10px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      100%
                    </button>
                  </div>

                  <div className="inline-flex items-center gap-0.5">
                    <button
                      type="button"
                      aria-label="Mover para esquerda"
                      onClick={() =>
                        onUpdatePhotoAdjustment(activeCanvasPhotoUrl, {
                          offsetX: clampPhotoOffset(quickAdj.offsetX - 0.06),
                        })
                      }
                      className="p-1 rounded border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#0b162f] text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <ChevronLeft className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      aria-label="Mover para cima"
                      onClick={() =>
                        onUpdatePhotoAdjustment(activeCanvasPhotoUrl, {
                          offsetY: clampPhotoOffset(quickAdj.offsetY - 0.06),
                        })
                      }
                      className="p-1 rounded border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#0b162f] text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      aria-label="Mover para baixo"
                      onClick={() =>
                        onUpdatePhotoAdjustment(activeCanvasPhotoUrl, {
                          offsetY: clampPhotoOffset(quickAdj.offsetY + 0.06),
                        })
                      }
                      className="p-1 rounded border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#0b162f] text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      aria-label="Mover para direita"
                      onClick={() =>
                        onUpdatePhotoAdjustment(activeCanvasPhotoUrl, {
                          offsetX: clampPhotoOffset(quickAdj.offsetX + 0.06),
                        })
                      }
                      className="p-1 rounded border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#0b162f] text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <ChevronRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Move & Scale Canvas Elements Card */}
          <div
            data-testid="studio-canvas-element-mover-bar"
            className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/20 space-y-2"
          >
            <div className="flex items-center justify-between gap-1 text-[11px]">
              <div className="flex items-center gap-1">
                <Move className="w-3.5 h-3.5 text-amber-500" />
                <span className="font-extrabold text-slate-800 dark:text-slate-100">
                  Mover Elemento
                </span>
                <span className="px-1 py-0.5 rounded bg-amber-400/20 text-amber-800 dark:text-amber-300 text-[9px] font-black">
                  {activeElMeta.shortLabel}
                </span>
              </div>

              {hasAnyTransform && (
                <button
                  type="button"
                  onClick={onResetAllElementTransforms}
                  className="text-[10px] font-bold text-[#1877f2] dark:text-[#38bdf8] hover:underline cursor-pointer"
                >
                  Resetar Tudo
                </button>
              )}
            </div>

            {/* Selector Dropdown & Chips */}
            <select
              aria-label="Selecionar elemento da tela"
              data-testid="studio-element-selector"
              value={dragTargetMode}
              onChange={(e) => {
                const val = e.target.value as 'auto' | CreativeDraggableElementId;
                onSetDragTargetMode(val);
                if (val !== 'auto') {
                  onSelectCanvasElement(val);
                }
              }}
              className="w-full px-2 py-1 rounded-md bg-white dark:bg-[#0b162f] border border-slate-300 dark:border-blue-500/30 text-[10px] font-bold text-slate-800 dark:text-slate-100"
            >
              <option value="auto">Auto (Arrastar no Canvas)</option>
              {CREATIVE_DRAGGABLE_ELEMENTS.map((el) => (
                <option key={el.id} value={el.id}>
                  Fixar: {el.label}
                </option>
              ))}
            </select>

            <div className="flex flex-wrap items-center gap-1">
              {CREATIVE_DRAGGABLE_ELEMENTS.map((el) => {
                const isSel = selectedCanvasElement === el.id;
                const isMoved = Boolean(config.elementTransforms?.[el.id]);
                return (
                  <button
                    key={el.id}
                    type="button"
                    data-testid={`canvas-el-chip-${el.id}`}
                    onClick={() => onSelectCanvasElement(el.id)}
                    className={`px-1.5 py-0.5 rounded border text-[10px] font-extrabold transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1 ${
                      isSel
                        ? 'border-amber-500 bg-amber-50 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300'
                        : 'border-slate-200 dark:border-blue-500/20 bg-white dark:bg-[#0b162f] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <span>{el.shortLabel}</span>
                    {isMoved && <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />}
                  </button>
                );
              })}
            </div>

            {config.theme !== 'estudio-livre' &&
              config.stageLayoutMode !== 'imagem-limpa-3d' &&
              config.stageLayoutMode !== 'so-caminhao' && (
                <p className="text-[10px] leading-snug text-slate-500 dark:text-slate-400">
                  Neste estilo, arraste <strong className="text-slate-700 dark:text-slate-200">Foto</strong> ou{' '}
                  <strong className="text-slate-700 dark:text-slate-200">Frase Livre</strong>. Para mover todos os elementos, use{' '}
                  <strong className="text-slate-700 dark:text-slate-200">Estúdio Livre</strong>.
                </p>
              )}

            {/* Element Scale + Nudge Arrows */}
            {selectedCanvasElement !== 'photo' && (
              <div className="space-y-1.5 pt-1 border-t border-slate-200 dark:border-blue-500/20">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300">
                    Tamanho:
                  </span>
                  <input
                    type="range"
                    data-testid="studio-element-scale-slider"
                    aria-label="Tamanho do elemento"
                    min={0.45}
                    max={2.2}
                    step={0.05}
                    value={activeElTf.scale}
                    onChange={(e) =>
                      onUpdateElementTransform(selectedCanvasElement, {
                        scale: Number(e.target.value),
                      })
                    }
                    className="flex-1 accent-amber-500 cursor-pointer"
                  />
                  <span className="text-[10px] font-mono font-black text-slate-800 dark:text-slate-100 tabular-nums w-8 text-right">
                    {Math.round(activeElTf.scale * 100)}%
                  </span>
                </div>

                <div className="flex items-center justify-between gap-1">
                  <button
                    type="button"
                    onClick={() => onResetElementTransform(selectedCanvasElement)}
                    className="px-2 py-0.5 rounded border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#0b162f] text-[10px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    Centralizar
                  </button>

                  <div className="inline-flex items-center gap-0.5">
                    <button
                      type="button"
                      aria-label="Mover para esquerda"
                      onClick={() =>
                        onUpdateElementTransform(selectedCanvasElement, {
                          dx: activeElTf.dx - 0.025,
                        })
                      }
                      className="p-1 rounded border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#0b162f] text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <ChevronLeft className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      aria-label="Mover para cima"
                      onClick={() =>
                        onUpdateElementTransform(selectedCanvasElement, {
                          dy: activeElTf.dy - 0.025,
                        })
                      }
                      className="p-1 rounded border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#0b162f] text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      aria-label="Mover para baixo"
                      onClick={() =>
                        onUpdateElementTransform(selectedCanvasElement, {
                          dy: activeElTf.dy + 0.025,
                        })
                      }
                      className="p-1 rounded border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#0b162f] text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      aria-label="Mover para direita"
                      onClick={() =>
                        onUpdateElementTransform(selectedCanvasElement, {
                          dx: activeElTf.dx + 0.025,
                        })
                      }
                      className="p-1 rounded border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#0b162f] text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <ChevronRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Reels Transport & Timeline Card */}
          {config.format === 'status-reels' && previewMode === 'reels' && (
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/20 space-y-2">
              <div className="flex items-center justify-between gap-1 text-[11px]">
                <div className="flex items-center gap-1">
                  <Film className="w-3.5 h-3.5 text-[#1877f2]" />
                  <span className="font-extrabold text-slate-800 dark:text-slate-100">
                    Linha do Tempo
                  </span>
                </div>
                <span
                  data-testid="reels-timeline-elapsed"
                  className="font-mono font-bold text-slate-600 dark:text-slate-300 tabular-nums"
                >
                  {(reelsPreviewProgress * config.reelsDurationSec).toFixed(1)}s / {config.reelsDurationSec}s
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onStepReelsSlide(-1)}
                  aria-label="Cena anterior"
                  className="p-1 rounded border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#0b162f] text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <SkipBack className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={onTogglePlayReels}
                  className="px-2 py-1 rounded bg-slate-900 dark:bg-[#1877f2] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  {isPlayingReels ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                  <span>{isPlayingReels ? 'Pausa' : 'Play'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onStepReelsSlide(1)}
                  aria-label="Próxima cena"
                  className="p-1 rounded border border-slate-200 dark:border-blue-500/25 bg-white dark:bg-[#0b162f] text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <SkipForward className="w-3 h-3" />
                </button>

                <input
                  type="range"
                  min={0}
                  max={1000}
                  value={Math.round(reelsPreviewProgress * 1000)}
                  onChange={(e) => onScrubReelsProgress(Number(e.target.value) / 1000)}
                  aria-label="Linha do tempo do Reels"
                  className="flex-1 min-w-[70px] accent-[#1877f2] cursor-pointer"
                />

                <span
                  data-testid="reels-timeline-counter"
                  className="text-[10px] font-mono font-bold text-slate-500 tabular-nums shrink-0"
                >
                  {reelsPlaybackState?.photoCounterLabel || ''}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
