import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Download,
  ImagePlus,
  RefreshCw,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import {
  PHOTO_COMPRESSION_PRESETS,
  type CompressedPhotoMetrics,
  type PhotoCompressionPresetId,
  compressImageFileWithMetrics,
  computeSavingsPercent,
  formatByteSize,
  getPhotoCompressionPreset,
} from '../utils/memoryOptimization';

export interface TruckPhotoCompressorModalProps {
  onClose: () => void;
  initialPreset?: PhotoCompressionPresetId;
  /** Optional callback to send compressed photos directly to an active listing form */
  onUseCompressedPhotos?: (items: CompressedPhotoMetrics[]) => void;
  onNotify?: (message: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
}

interface QueuedBatchPhoto {
  id: string;
  file: File;
  result: CompressedPhotoMetrics;
}

export const TruckPhotoCompressorModal: React.FC<TruckPhotoCompressorModalProps> = ({
  onClose,
  initialPreset = 'equilibrado',
  onUseCompressedPhotos,
  onNotify,
}) => {
  const [presetId, setPresetId] = useState<PhotoCompressionPresetId>(initialPreset);
  const [items, setItems] = useState<QueuedBatchPhoto[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activePreset = useMemo(() => getPhotoCompressionPreset(presetId), [presetId]);

  const processFilesWithPreset = async (
    files: File[],
    targetPresetId: PhotoCompressionPresetId,
    append = true
  ) => {
    if (files.length === 0) return;
    const preset = getPhotoCompressionPreset(targetPresetId);
    setIsProcessing(true);
    try {
      const processed: QueuedBatchPhoto[] = [];
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        if (!file.type.startsWith('image/')) continue;
        const result = await compressImageFileWithMetrics(file, {
          maxDimension: preset.maxDimension,
          quality: preset.quality,
          preferredMime: preset.preferredMime,
        });
        if (!result) continue;
        processed.push({
          id: `comp-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
          file,
          result,
        });
      }

      if (processed.length > 0) {
        setItems((prev) => (append ? [...prev, ...processed].slice(0, 12) : processed.slice(0, 12)));
        onNotify?.(
          `${processed.length} foto(s) redimensionada(s) e compactada(s) automaticamente!`,
          'success'
        );
      } else if (append) {
        onNotify?.('Selecione arquivos de imagem válidos (JPG, PNG ou WebP).', 'warning');
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const selected = Array.from(fileList).slice(0, Math.max(1, 12 - items.length));
    e.target.value = '';
    void processFilesWithPreset(selected, presetId, true);
  };

  const handlePresetSwitch = async (nextPresetId: PhotoCompressionPresetId) => {
    setPresetId(nextPresetId);
    if (items.length === 0) return;
    const existingFiles = items.map((item) => item.file);
    await processFilesWithPreset(existingFiles, nextPresetId, false);
  };

  const handleRemoveItem = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleClearAll = () => {
    setItems([]);
  };

  const handleDownloadSingle = (item: QueuedBatchPhoto) => {
    const ext = item.result.mimeType === 'image/webp' ? 'webp' : 'jpg';
    const baseName = item.result.fileName.replace(/\.[^.]+$/, '') || 'caminhao';
    const a = document.createElement('a');
    a.href = item.result.dataUrl;
    a.download = `${baseName}-${item.result.width}x${item.result.height}.${ext}`;
    a.click();
  };

  const handleDownloadAll = () => {
    items.forEach((item, index) => {
      setTimeout(() => handleDownloadSingle(item), index * 140);
    });
    onNotify?.(`${items.length} foto(s) otimizada(s) baixada(s)!`, 'success');
  };

  const totals = useMemo(() => {
    const originalTotal = items.reduce((sum, i) => sum + i.result.originalBytes, 0);
    const compressedTotal = items.reduce((sum, i) => sum + i.result.compressedBytes, 0);
    const savedBytes = Math.max(0, originalTotal - compressedTotal);
    const savingsPercent = computeSavingsPercent(originalTotal, compressedTotal);
    return { originalTotal, compressedTotal, savedBytes, savingsPercent };
  }, [items]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Redimensionar e Compactar Fotos de Caminhões"
      data-testid="truck-photo-compressor-modal"
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
    >
      <div className="bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/35 rounded-3xl max-w-4xl w-full overflow-hidden shadow-2xl flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-blue-500/25 flex items-center justify-between gap-4 bg-slate-50/80 dark:bg-[#060e22]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-400/35 flex items-center justify-center text-emerald-600 dark:text-[#4ade80] shrink-0">
              <Zap className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white truncate">
                Redimensionar &amp; Compactar Fotos de Caminhões
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                Otimiza automaticamente fotos pesadas de celular antes do envio sem perder nitidez
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar ferramenta de compactação"
            className="p-2 rounded-xl bg-slate-200/70 dark:bg-white/10 hover:bg-slate-300 dark:hover:bg-white/20 text-slate-700 dark:text-slate-200 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {/* Compression Profile Selector */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#1877f2] dark:text-[#38bdf8]" />
                <span>1. Perfil de Redimensionamento Automático</span>
              </label>
              <span className="text-[11px] font-semibold text-emerald-700 dark:text-[#4ade80]">
                Conversão automática WebP/JPEG · Limite {activePreset.maxDimension}px
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {PHOTO_COMPRESSION_PRESETS.map((preset) => {
                const selected = preset.id === presetId;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`compressor-preset-${preset.id}`}
                    disabled={isProcessing}
                    onClick={() => void handlePresetSwitch(preset.id)}
                    className={`p-3.5 rounded-2xl border text-left transition cursor-pointer flex flex-col justify-between gap-1.5 ${
                      selected
                        ? 'border-[#1877f2] bg-blue-50/90 dark:bg-blue-950/50 ring-2 ring-[#1877f2]/35'
                        : 'border-slate-200 dark:border-blue-500/25 bg-slate-50/70 dark:bg-[#060f24] hover:border-blue-400'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-slate-900 dark:text-white">
                        {preset.label}
                      </span>
                      {selected && (
                        <span className="w-4 h-4 rounded-full bg-[#1877f2] text-white flex items-center justify-center shrink-0">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                      {preset.shortDesc}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Upload Dropzone & Action Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 dark:bg-[#060f24] p-4 rounded-2xl border border-slate-200 dark:border-blue-500/25">
            <div className="space-y-0.5">
              <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                2. Selecione até 12 fotos do caminhão ({items.length}/12)
              </div>
              <div className="text-[11px] text-slate-600 dark:text-slate-300">
                Redimensiona fotos de 4K/12MP (4 a 8 MB) para arquivos leves de 90 a 220 KB prontos para publicar.
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleFileChange}
                className="hidden"
              />
              {items.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="px-3 py-2 rounded-xl border border-slate-300 dark:border-blue-500/30 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-white/10 cursor-pointer"
                >
                  Limpar Lista
                </button>
              )}
              <button
                type="button"
                data-testid="compressor-select-files-btn"
                disabled={isProcessing || items.length >= 12}
                onClick={() => fileInputRef.current?.click()}
                className="px-4 py-2.5 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-xs font-extrabold inline-flex items-center gap-2 shadow cursor-pointer disabled:opacity-60"
              >
                {isProcessing ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Compactando...</span>
                  </>
                ) : (
                  <>
                    <ImagePlus className="w-4 h-4" />
                    <span>Selecionar Fotos</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Results or Empty Dropzone */}
          {items.length === 0 ? (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full py-12 px-6 rounded-2xl border-2 border-dashed border-slate-300 dark:border-blue-500/35 bg-slate-50/50 dark:bg-[#050c1d]/60 hover:border-[#1877f2] dark:hover:border-[#38bdf8] flex flex-col items-center justify-center text-center gap-2.5 transition cursor-pointer"
            >
              <div className="w-12 h-12 rounded-2xl bg-blue-500/15 text-[#1877f2] dark:text-[#38bdf8] flex items-center justify-center">
                <Upload className="w-6 h-6" />
              </div>
              <div className="text-sm font-black text-slate-900 dark:text-white">
                Clique aqui para carregar as fotos do caminhão
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md">
                Suporta fotos tiradas direto da câmera do celular (JPG, PNG, WebP). O redimensionamento ocorre 100% no seu navegador em menos de 1 segundo.
              </p>
            </button>
          ) : (
            <div className="space-y-4">
              {/* Summary Telemetry Banner */}
              <div className="p-4 rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/35 border border-emerald-300 dark:border-emerald-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-xs font-black text-emerald-950 dark:text-emerald-200 flex items-center gap-2">
                    <span>Economia Total: -{totals.savingsPercent}% de peso</span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black">
                      -{formatByteSize(totals.savedBytes)}
                    </span>
                  </div>
                  <div className="text-[11px] text-emerald-800 dark:text-emerald-300 font-medium">
                    Original: {formatByteSize(totals.originalTotal)} → Compactado:{' '}
                    <strong>{formatByteSize(totals.compressedTotal)}</strong> ({items.length}{' '}
                    {items.length === 1 ? 'foto pronta' : 'fotos prontas'})
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="compressor-download-all-btn"
                    onClick={handleDownloadAll}
                    className="px-3.5 py-2 rounded-xl bg-white dark:bg-[#09132b] hover:bg-emerald-100 dark:hover:bg-white/10 border border-emerald-400/60 text-emerald-900 dark:text-emerald-200 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Baixar Todas ({items.length})</span>
                  </button>

                  {onUseCompressedPhotos && (
                    <button
                      type="button"
                      data-testid="compressor-apply-to-ad-btn"
                      onClick={() => {
                        onUseCompressedPhotos(items.map((i) => i.result));
                        onClose();
                      }}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow cursor-pointer"
                    >
                      <span>Usar no Anúncio Agora</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Photo Cards Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {items.map((item) => (
                  <div
                    key={item.id}
                    data-testid={`compressed-photo-card-${item.id}`}
                    className="bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-2xl overflow-hidden flex flex-col justify-between"
                  >
                    <div className="aspect-4/3 bg-slate-900 relative overflow-hidden flex items-center justify-center">
                      <img
                        src={item.result.dataUrl}
                        alt={item.result.fileName}
                        className="w-full h-full object-contain"
                      />
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-black/75 text-white text-[10px] font-mono font-bold">
                        {item.result.width}×{item.result.height}px
                      </span>
                      {item.result.savingsPercent > 0 && (
                        <span className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-black shadow">
                          -{item.result.savingsPercent}%
                        </span>
                      )}
                    </div>

                    <div className="p-3 space-y-2">
                      <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {item.result.fileName}
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300 font-mono">
                        <span className="line-through opacity-75">
                          {formatByteSize(item.result.originalBytes)}
                        </span>
                        <span className="font-bold text-emerald-700 dark:text-[#4ade80]">
                          {formatByteSize(item.result.compressedBytes)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200/80 dark:border-blue-500/15">
                        <button
                          type="button"
                          onClick={() => handleDownloadSingle(item)}
                          className="flex-1 py-1.5 px-2.5 rounded-lg bg-white dark:bg-[#0b162f] hover:bg-blue-50 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/30 text-slate-800 dark:text-white text-[11px] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Download className="w-3 h-3" />
                          <span>Baixar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(item.id)}
                          aria-label={`Remover ${item.result.fileName}`}
                          className="p-1.5 rounded-lg bg-red-50 dark:bg-red-500/15 hover:bg-red-100 text-red-600 dark:text-red-300 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 dark:border-blue-500/25 bg-slate-50/80 dark:bg-[#060e22] flex items-center justify-between gap-3">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Todas as fotos enviadas pelo formulário de anúncio também passam por este otimizador automaticamente.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-white/10 hover:bg-slate-300 text-slate-800 dark:text-white text-xs font-extrabold cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
