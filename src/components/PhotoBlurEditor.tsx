import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  X,
  Undo2,
  Trash2,
  Check,
  Shield,
  Sliders,
  SquareDashedMousePointer,
  EyeOff,
} from 'lucide-react';
import {
  BlurMode,
  BlurRegion,
  normalizeRect,
  isValidRegion,
  createPlatePresetRegion,
  moveRegion,
  hitTestRegion,
  regionToPixelRect,
  pixelateRgbaBuffer,
  computeExportDimensions,
} from '../utils/imageBlur';
import { releaseCanvasMemory } from '../utils/memoryOptimization';

interface PhotoBlurEditorProps {
  imageSrc: string;
  initialRegions?: BlurRegion[];
  onCancel: () => void;
  onApply: (bakedDataUrl: string, regions: BlurRegion[]) => void;
}

function renderRegionsOnCanvas(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  width: number,
  height: number,
  regions: BlurRegion[],
  mode: BlurMode,
  intensity: number,
  options?: {
    showGuides?: boolean;
    draftRect?: Omit<BlurRegion, 'id'> | null;
    activeRegionId?: string | null;
  }
) {
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  const applyEffectToRect = (rect: Pick<BlurRegion, 'x' | 'y' | 'width' | 'height'>) => {
    const px = regionToPixelRect(rect, width, height);
    if (px.width < 2 || px.height < 2) return;

    if (mode === 'solid') {
      ctx.save();
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(px.x, px.y, px.width, px.height);
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = Math.max(1, Math.round(width / 500));
      ctx.strokeRect(px.x + 1, px.y + 1, Math.max(1, px.width - 2), Math.max(1, px.height - 2));
      ctx.restore();
      return;
    }

    if (mode === 'pixelate') {
      try {
        const blockSize = Math.max(4, Math.round((intensity / 100) * Math.max(width, height) * 0.045));
        const imgData = ctx.getImageData(px.x, px.y, px.width, px.height);
        const pixelated = pixelateRgbaBuffer(imgData.data, px.width, px.height, blockSize);
        imgData.data.set(pixelated);
        ctx.putImageData(imgData, px.x, px.y);
      } catch {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(px.x, px.y, px.width, px.height);
      }
      return;
    }

    // Smooth Gaussian Blur mode
    const blurPx = Math.max(4, Math.round((intensity / 100) * Math.max(width, height) * 0.035));
    ctx.save();
    ctx.beginPath();
    ctx.rect(px.x, px.y, px.width, px.height);
    ctx.clip();
    ctx.filter = `blur(${blurPx}px)`;
    // Draw slightly expanded copy to prevent transparent edges inside the clip box
    const pad = blurPx * 2;
    ctx.drawImage(
      img,
      0,
      0,
      img.naturalWidth,
      img.naturalHeight,
      -pad,
      -pad,
      width + pad * 2,
      height + pad * 2
    );
    ctx.filter = 'none';
    ctx.restore();
  };

  regions.forEach((region) => applyEffectToRect(region));

  if (options?.showGuides) {
    regions.forEach((region, idx) => {
      const px = regionToPixelRect(region, width, height);
      const isActive = options.activeRegionId === region.id;
      ctx.save();
      ctx.strokeStyle = isActive ? '#facc15' : '#38bdf8';
      ctx.lineWidth = isActive ? 2.5 : 2;
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(px.x, px.y, px.width, px.height);

      // Compact index label at top-left of selection
      const labelText = region.label || `Área ${idx + 1}`;
      ctx.font = 'bold 11px sans-serif';
      const textWidth = ctx.measureText(labelText).width;
      const badgeW = textWidth + 10;
      const badgeH = 18;
      const badgeY = Math.max(0, px.y - badgeH - 2);
      ctx.fillStyle = isActive ? '#facc15' : '#0284c7';
      ctx.fillRect(px.x, badgeY, badgeW, badgeH);
      ctx.fillStyle = isActive ? '#0f172a' : '#ffffff';
      ctx.fillText(labelText, px.x + 5, badgeY + 13);
      ctx.restore();
    });

    if (options.draftRect && isValidRegion(options.draftRect, 0.005)) {
      const px = regionToPixelRect(options.draftRect, width, height);
      ctx.save();
      ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
      ctx.fillRect(px.x, px.y, px.width, px.height);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 3]);
      ctx.strokeRect(px.x, px.y, px.width, px.height);
      ctx.restore();
    }
  }
}

export const PhotoBlurEditor: React.FC<PhotoBlurEditorProps> = ({
  imageSrc,
  initialRegions = [],
  onCancel,
  onApply,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);

  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [regions, setRegions] = useState<BlurRegion[]>(initialRegions);
  const [activeRegionId, setActiveRegionId] = useState<string | null>(
    initialRegions[initialRegions.length - 1]?.id || null
  );
  const [mode, setMode] = useState<BlurMode>('blur');
  const [intensity, setIntensity] = useState<number>(60);

  // Pointer interaction state
  const dragStateRef = useRef<
    | { type: 'none' }
    | { type: 'draw'; startX: number; startY: number }
    | { type: 'move'; regionId: string; lastNormX: number; lastNormY: number }
  >({ type: 'none' });
  const [draftRect, setDraftRect] = useState<Omit<BlurRegion, 'id'> | null>(null);

  useEffect(() => {
    setImageLoaded(false);
    setImageError(false);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imageRef.current = img;
      setImageLoaded(true);
    };
    img.onerror = () => {
      setImageError(true);
    };
    img.src = imageSrc;
  }, [imageSrc]);

  const redrawPreview = useCallback(() => {
    const canvas = canvasRef.current;
    const img = imageRef.current;
    if (!canvas || !img || !imageLoaded) return;

    const previewMaxW = 860;
    const scale = Math.min(1, previewMaxW / Math.max(1, img.naturalWidth));
    const displayW = Math.max(320, Math.round(img.naturalWidth * scale));
    const displayH = Math.max(200, Math.round(img.naturalHeight * scale));

    if (canvas.width !== displayW || canvas.height !== displayH) {
      canvas.width = displayW;
      canvas.height = displayH;
    }

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    renderRegionsOnCanvas(ctx, img, displayW, displayH, regions, mode, intensity, {
      showGuides: true,
      draftRect,
      activeRegionId,
    });
  }, [imageLoaded, regions, mode, intensity, draftRect, activeRegionId]);

  useEffect(() => {
    redrawPreview();
  }, [redrawPreview]);

  useEffect(() => {
    return () => {
      releaseCanvasMemory(canvasRef.current);
      imageRef.current = null;
    };
  }, []);

  const getPointerCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0, w: 1, h: 1 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      w: rect.width || 1,
      h: rect.height || 1,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!imageLoaded) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const { x, y, w, h } = getPointerCoords(e);
    const normX = x / w;
    const normY = y / h;

    const hit = hitTestRegion(regions, normX, normY);
    if (hit) {
      setActiveRegionId(hit.id);
      dragStateRef.current = {
        type: 'move',
        regionId: hit.id,
        lastNormX: normX,
        lastNormY: normY,
      };
      return;
    }

    dragStateRef.current = { type: 'draw', startX: x, startY: y };
    setDraftRect(normalizeRect(x, y, x, y, w, h));
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const state = dragStateRef.current;
    if (state.type === 'none') return;
    const { x, y, w, h } = getPointerCoords(e);

    if (state.type === 'move') {
      const normX = x / w;
      const normY = y / h;
      const dx = normX - state.lastNormX;
      const dy = normY - state.lastNormY;
      state.lastNormX = normX;
      state.lastNormY = normY;
      setRegions((prev) =>
        prev.map((r) => (r.id === state.regionId ? moveRegion(r, dx, dy) : r))
      );
      return;
    }

    if (state.type === 'draw') {
      setDraftRect(normalizeRect(state.startX, state.startY, x, y, w, h));
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const state = dragStateRef.current;
    if (state.type === 'draw') {
      const { x, y, w, h } = getPointerCoords(e);
      const finalRect = normalizeRect(state.startX, state.startY, x, y, w, h);
      if (isValidRegion(finalRect)) {
        const newRegion: BlurRegion = {
          id: `area-${Date.now()}-${regions.length}`,
          ...finalRect,
          label: regions.length === 0 ? 'Placa / Adesivo' : `Área ${regions.length + 1}`,
        };
        setRegions((prev) => [...prev, newRegion]);
        setActiveRegionId(newRegion.id);
      }
      setDraftRect(null);
    }
    dragStateRef.current = { type: 'none' };
  };

  const handleAddPlatePreset = () => {
    const preset = createPlatePresetRegion(regions.length);
    setRegions((prev) => [...prev, preset]);
    setActiveRegionId(preset.id);
  };

  const handleUndo = () => {
    setRegions((prev) => {
      const next = prev.slice(0, -1);
      setActiveRegionId(next[next.length - 1]?.id || null);
      return next;
    });
  };

  const handleClear = () => {
    setRegions([]);
    setActiveRegionId(null);
  };

  const handleApplyBlur = () => {
    const img = imageRef.current;
    if (!img || !imageLoaded) return;

    const dims = computeExportDimensions(img.naturalWidth, img.naturalHeight, 1200);
    const outCanvas = document.createElement('canvas');
    outCanvas.width = dims.width;
    outCanvas.height = dims.height;
    const outCtx = outCanvas.getContext('2d', { willReadFrequently: true });
    if (!outCtx) {
      releaseCanvasMemory(outCanvas);
      return;
    }

    renderRegionsOnCanvas(outCtx, img, dims.width, dims.height, regions, mode, intensity, {
      showGuides: false,
    });

    const dataUrl = outCanvas.toDataURL('image/jpeg', 0.85);
    releaseCanvasMemory(outCanvas);
    onApply(dataUrl, regions);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Editor de desfoque de placa e adesivos"
      className="fixed inset-0 z-50 bg-slate-950/75 dark:bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
    >
      <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/35 rounded-3xl w-full max-w-4xl shadow-2xl overflow-hidden my-auto">
        {/* Top Bar */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-blue-900/60 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-600/20 border border-blue-200 dark:border-blue-400/35 flex items-center justify-center text-blue-700 dark:text-[#38bdf8] shrink-0">
              <EyeOff className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-black text-slate-900 dark:text-white">Desfocar Placa ou Adesivos</h2>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Clique e arraste sobre a placa, telefone ou adesivo do caminhão — ou use "Selecionar Placa" e arraste a caixa
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Fechar editor de desfoque"
            className="p-2 rounded-xl bg-slate-100 dark:bg-[#060f24] hover:bg-slate-200 dark:hover:bg-white/10 text-slate-600 dark:text-slate-200 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Toolbar */}
        <div className="px-5 py-3 bg-slate-50 dark:bg-[#060f24] border-b border-slate-200 dark:border-blue-900/60 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleAddPlatePreset}
              className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
            >
              <SquareDashedMousePointer className="w-4 h-4" />
              <span>Selecionar Placa</span>
            </button>

            <div
              role="group"
              aria-label="Estilo de ocultação"
              className="flex items-center gap-1 bg-white dark:bg-[#0b162f] p-1 rounded-xl border border-slate-200 dark:border-blue-500/25"
            >
              {(
                [
                  { id: 'blur', label: 'Desfoque' },
                  { id: 'pixelate', label: 'Mosaico' },
                  { id: 'solid', label: 'Tarja' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMode(item.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    mode === item.id ? 'bg-[#1877f2] text-white' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {mode !== 'solid' && (
              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                <Sliders className="w-3.5 h-3.5 text-blue-600 dark:text-[#38bdf8]" />
                <span>Intensidade</span>
                <input
                  type="range"
                  min={20}
                  max={100}
                  value={intensity}
                  onChange={(e) => setIntensity(Number(e.target.value))}
                  aria-label="Intensidade do desfoque"
                  className="w-24 accent-[#1877f2] dark:accent-[#38bdf8] cursor-pointer"
                />
              </label>
            )}

            <button
              type="button"
              onClick={handleUndo}
              disabled={regions.length === 0}
              className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#0b162f] hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-40 border border-slate-300 dark:border-blue-500/25 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" /> Desfazer
            </button>

            <button
              type="button"
              onClick={handleClear}
              disabled={regions.length === 0}
              className="px-3 py-1.5 rounded-xl bg-red-50 dark:bg-red-500/15 hover:bg-red-100 dark:hover:bg-red-500/25 disabled:opacity-40 border border-red-300 dark:border-red-500/30 text-xs font-bold text-red-700 dark:text-red-300 flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" /> Limpar
            </button>
          </div>
        </div>

        {/* Interactive Canvas Area (dark stage keeps photo editing edges crisp) */}
        <div className="p-4 sm:p-6 bg-slate-900 dark:bg-[#040a18] flex flex-col items-center justify-center min-h-[340px]">
          {imageError ? (
            <div className="text-center text-xs text-red-300 py-10">
              Não foi possível carregar esta imagem para edição. Tente enviar uma foto diretamente do seu dispositivo.
            </div>
          ) : (
            <div className="relative max-w-full flex flex-col items-center gap-2">
              <canvas
                ref={canvasRef}
                data-testid="plate-blur-canvas"
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                className="max-w-full max-h-[52vh] w-auto h-auto rounded-2xl border border-blue-500/30 shadow-xl cursor-crosshair touch-none select-none"
              />
              <div className="flex flex-wrap items-center justify-center gap-3 text-xs text-slate-300 tabular-nums">
                <span className="font-bold text-[#38bdf8]">
                  {regions.length === 0
                    ? 'Nenhuma área marcada ainda'
                    : `${regions.length} ${regions.length === 1 ? 'área marcada' : 'áreas marcadas'}`}
                </span>
                <span aria-hidden="true">·</span>
                <span>Arraste sobre a foto para marcar novas áreas ou mova uma marcação existente</span>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-4 bg-white dark:bg-[#0b162f] border-t border-slate-200 dark:border-blue-900/60 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <Shield className="w-4 h-4 text-emerald-600 dark:text-[#4ade80] shrink-0" />
            <span>O desfoque é gravado definitivamente na foto antes de publicar o anúncio.</span>
          </div>

          <div className="flex items-center gap-2.5 ml-auto">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-[#060f24] hover:bg-slate-200 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/30 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleApplyBlur}
              disabled={!imageLoaded || regions.length === 0}
              className="px-5 py-2.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-45 text-white text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer shadow"
            >
              <Check className="w-4 h-4" />
              <span>Aplicar Desfoque na Foto</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
