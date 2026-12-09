import React, { useState, useRef } from 'react';
import {
  Sparkles,
  Upload,
  Download,
  RefreshCw,
  Check,
  Wand2,
  ShieldCheck,
  AlertTriangle,
  ArrowRight,
  Image as ImageIcon,
} from 'lucide-react';
import type { TruckItem } from '../../types';
import {
  buildCleanStudioPhotoPrompt,
  STUDIO_CLEAN_PRESETS,
  type StudioCleanPresetId,
  type StudioImageAspectRatioId,
  type VehicleLabContextInput,
} from '../../creative/aiImageLabEngine';
import { generateVehicleImage } from '../../services/geminiService';
import { GeminiErrorDiagnosticPanel } from '../GeminiErrorDiagnosticPanel';
import type { GeminiBackendErrorDiagnostic } from '../../utils/videoDebugLogger';
import { formatBRL } from '../../utils/massBroadcast';

const CLEAN_ASPECT_OPTIONS: ReadonlyArray<{ id: StudioImageAspectRatioId; label: string }> = [
  { id: '4:3', label: 'Catálogo 4:3' },
  { id: '1:1', label: 'Feed 1:1' },
  { id: '4:5', label: 'Vertical 4:5' },
  { id: '9:16', label: 'Stories 9:16' },
  { id: '16:9', label: 'Capa 16:9' },
];

export interface StudioCleanPhotoPanelProps {
  availableTrucks: TruckItem[];
  selectedTruck: TruckItem | null;
  selectedPhotoIdx: number;
  uploadedPhotoDataUrl: string | null;
  activePhotoSrc: string;
  photoDataUrlForAi: string | null;
  isLoadingPhoto: boolean;
  vehicleCtx: VehicleLabContextInput;
  onSelectTruck: (truckId: string) => void;
  onSelectPhotoIdx: (idx: number) => void;
  onUploadFile: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onApplyGeneratedPhoto: (dataUrl: string, targetMode: 'editorial' | 'enhance') => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
}

export const StudioCleanPhotoPanel: React.FC<StudioCleanPhotoPanelProps> = ({
  availableTrucks,
  selectedTruck,
  selectedPhotoIdx,
  uploadedPhotoDataUrl,
  activePhotoSrc,
  photoDataUrlForAi,
  isLoadingPhoto,
  vehicleCtx,
  onSelectTruck,
  onSelectPhotoIdx,
  onUploadFile,
  onApplyGeneratedPhoto,
  onNotify,
}) => {
  const [presetId, setPresetId] = useState<StudioCleanPresetId>('remove_plates_logos');
  const [removePlates, setRemovePlates] = useState(true);
  const [removeLogos, setRemoveLogos] = useState(true);
  const [aspectRatio, setAspectRatio] = useState<StudioImageAspectRatioId>('4:3');
  const [customInstruction, setCustomInstruction] = useState('');

  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedImageUrl, setGeneratedImageUrl] = useState<string | null>(null);
  const [modelNotes, setModelNotes] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorDiagnostic, setErrorDiagnostic] = useState<GeminiBackendErrorDiagnostic | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleSelectPreset = (nextPreset: StudioCleanPresetId) => {
    setPresetId(nextPreset);
    const meta = STUDIO_CLEAN_PRESETS.find((item) => item.id === nextPreset);
    if (meta) {
      setAspectRatio(meta.recommendedAspect);
    }
  };

  const handleGenerateCleanPhoto = async () => {
    if (isGenerating) return;
    if (!photoDataUrlForAi) {
      setErrorMsg(
        'Envie ou selecione uma foto legível do veículo pelo botão "Enviar Foto" antes de gerar.'
      );
      return;
    }

    const prompt = buildCleanStudioPhotoPrompt({
      vehicle: vehicleCtx,
      presetId,
      removePlates,
      removeLogos,
      customInstruction,
    });

    setIsGenerating(true);
    setErrorMsg(null);
    setErrorDiagnostic(null);
    setModelNotes(null);

    const res = await generateVehicleImage({
      prompt,
      aspectRatio,
      model: 'gemini-3.1-flash-lite-image',
      sourceImageDataUrl: photoDataUrlForAi,
    });

    setIsGenerating(false);

    if (res.error || !res.imageUrl) {
      setErrorMsg(
        res.error || 'Não foi possível gerar a nova imagem com o modelo Gemini.'
      );
      setErrorDiagnostic(res.diagnostic || null);
      return;
    }

    setGeneratedImageUrl(res.imageUrl);
    if (res.text) {
      setModelNotes(res.text);
    }
    onNotify('Nova foto profissional gerada com limpeza automática.', 'success');
  };

  const handleDownloadGenerated = () => {
    if (!generatedImageUrl) return;
    const link = document.createElement('a');
    const safeSlug = (vehicleCtx.titulo || 'caminhao')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 42);
    link.download = `foto-limpa-ia-${safeSlug}-${aspectRatio.replace(':', 'x')}.png`;
    link.href = generatedImageUrl;
    link.click();
    onNotify('Foto limpa baixada em PNG.', 'success');
  };

  return (
    <div
      data-testid="studio-clean-photo-panel"
      className="grid grid-cols-1 lg:grid-cols-[360px_minmax(0,1fr)] gap-4 items-start"
    >
      {/* Left Configuration Column */}
      <section className="bg-white dark:bg-[#0B0E14] border border-slate-200 dark:border-white/10 rounded-xl p-4 space-y-4">
        {/* Vehicle & Source Photo Picker */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold text-slate-900 dark:text-white">
              1. Foto Base do Veículo
            </h2>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="text-xs font-semibold text-[#1d4ed8] dark:text-[#38bdf8] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Enviar Foto</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={onUploadFile}
              className="hidden"
            />
          </div>

          <select
            aria-label="Selecionar anúncio para edição IA"
            value={selectedTruck?.id || ''}
            onChange={(e) => {
              setGeneratedImageUrl(null);
              setErrorMsg(null);
              onSelectTruck(e.target.value);
            }}
            className="w-full rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0f141e] px-2.5 py-2 text-xs font-medium text-slate-900 dark:text-white"
          >
            {availableTrucks.slice(0, 40).map((t) => (
              <option key={t.id} value={t.id}>
                {t.titulo} {t.preco > 0 ? `— ${formatBRL(t.preco)}` : ''}
              </option>
            ))}
          </select>

          {selectedTruck && selectedTruck.imagens.length > 0 && (
            <div className="grid grid-cols-4 gap-1.5">
              {selectedTruck.imagens.slice(0, 8).map((imgItem, idx) => {
                const selected = !uploadedPhotoDataUrl && selectedPhotoIdx === idx;
                return (
                  <button
                    key={imgItem.id || `${selectedTruck.id}-clean-img-${idx}`}
                    type="button"
                    onClick={() => {
                      setGeneratedImageUrl(null);
                      setErrorMsg(null);
                      onSelectPhotoIdx(idx);
                    }}
                    className={`aspect-[4/3] rounded-md overflow-hidden border transition-all cursor-pointer ${
                      selected
                        ? 'border-[#1d4ed8] dark:border-[#38bdf8] ring-2 ring-blue-500/25'
                        : 'border-slate-200 dark:border-white/10 opacity-75 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={imgItem.image_url}
                      alt={`Foto ${idx + 1} de ${selectedTruck.titulo}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Automatic Cleanup Options */}
        <div className="space-y-2.5 pt-3 border-t border-slate-200 dark:border-white/10">
          <h2 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>2. Limpeza Automática</span>
          </h2>

          <label className="flex items-start gap-2.5 p-2.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] cursor-pointer">
            <input
              type="checkbox"
              data-testid="clean-toggle-plates"
              checked={removePlates}
              onChange={(e) => setRemovePlates(e.target.checked)}
              className="mt-0.5 accent-[#1d4ed8]"
            />
            <span className="text-xs leading-snug">
              <strong className="block text-slate-900 dark:text-white">
                Remover placas automaticamente
              </strong>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Limpa placas dianteiras e traseiras deixando o suporte liso.
              </span>
            </span>
          </label>

          <label className="flex items-start gap-2.5 p-2.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] cursor-pointer">
            <input
              type="checkbox"
              data-testid="clean-toggle-logos"
              checked={removeLogos}
              onChange={(e) => setRemoveLogos(e.target.checked)}
              className="mt-0.5 accent-[#1d4ed8]"
            />
            <span className="text-xs leading-snug">
              <strong className="block text-slate-900 dark:text-white">
                Remover logomarcas e nomes de loja
              </strong>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Apaga adesivos de portas, faixas de pátio e marcas d’água.
              </span>
            </span>
          </label>
        </div>

        {/* Scene / Studio Preset */}
        <div className="space-y-2.5 pt-3 border-t border-slate-200 dark:border-white/10">
          <h2 className="text-xs font-bold text-slate-900 dark:text-white">
            3. Cenário &amp; Estilo Profissional
          </h2>
          <div className="space-y-1.5">
            {STUDIO_CLEAN_PRESETS.map((preset) => {
              const active = preset.id === presetId;
              return (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`clean-preset-${preset.id}`}
                  onClick={() => handleSelectPreset(preset.id)}
                  className={`w-full text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                    active
                      ? 'border-[#1d4ed8] dark:border-[#38bdf8] bg-blue-50/70 dark:bg-blue-500/15'
                      : 'border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/[0.03]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      {preset.label}
                    </span>
                    {active && (
                      <Check className="w-3.5 h-3.5 text-[#1d4ed8] dark:text-[#38bdf8] shrink-0" />
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                    {preset.shortDesc}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Aspect Ratio + Custom Prompt */}
        <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-white/10">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-900 dark:text-white block">
              Proporção da Imagem
            </label>
            <div className="flex flex-wrap gap-1.5">
              {CLEAN_ASPECT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAspectRatio(opt.id)}
                  className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold border cursor-pointer transition-colors ${
                    aspectRatio === opt.id
                      ? 'bg-slate-950 text-white border-slate-950 dark:bg-white dark:text-slate-950 dark:border-white'
                      : 'border-slate-200 dark:border-white/15 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="clean-custom-instruction"
              className="text-xs font-bold text-slate-900 dark:text-white block"
            >
              Ajuste adicional (opcional)
            </label>
            <textarea
              id="clean-custom-instruction"
              rows={2}
              value={customInstruction}
              onChange={(e) => setCustomInstruction(e.target.value)}
              placeholder="Ex.: fechar porta do passageiro, deixar lataria mais brilhante..."
              className="w-full rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#0f141e] px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 resize-none"
            />
          </div>

          <button
            type="button"
            data-testid="studio-generate-clean-btn"
            onClick={() => void handleGenerateCleanPhoto()}
            disabled={isGenerating || isLoadingPhoto || !photoDataUrlForAi}
            className="w-full py-2.5 px-4 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] dark:bg-[#1877f2] dark:hover:bg-[#1465d1] disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer shadow-sm transition-colors"
          >
            {isGenerating ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Gerando imagem limpa...</span>
              </>
            ) : (
              <>
                <Wand2 className="w-4 h-4" />
                <span>Gerar Nova Foto Profissional IA</span>
              </>
            )}
          </button>
        </div>
      </section>

      {/* Right Preview & Output Column */}
      <section className="bg-white dark:bg-[#0B0E14] border border-slate-200 dark:border-white/10 rounded-xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-white/10">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Resultado Limpo &amp; Profissional
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Compare a foto original com a versão gerada sem placas e sem logomarcas de loja.
            </p>
          </div>

          {generatedImageUrl && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="studio-clean-download-btn"
                onClick={handleDownloadGenerated}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 text-slate-800 dark:text-white hover:bg-slate-50 dark:hover:bg-white/5 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Baixar PNG</span>
              </button>
              <button
                type="button"
                data-testid="studio-clean-apply-btn"
                onClick={() => onApplyGeneratedPhoto(generatedImageUrl, 'editorial')}
                className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>Usar no Estúdio Editorial</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-800 dark:text-red-200 space-y-2.5"
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-red-600 dark:text-red-400 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
            {errorDiagnostic && (
              <GeminiErrorDiagnosticPanel
                diagnostic={errorDiagnostic}
                onCopySuccess={() => onNotify('Diagnóstico copiado.', 'info')}
              />
            )}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Original Photo Card */}
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#06080c] p-3 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 dark:text-slate-300">
              <span>Foto Original</span>
              <span>{selectedTruck?.marca || 'Veículo'}</span>
            </div>
            <div className="aspect-[4/3] rounded-lg overflow-hidden bg-slate-200 dark:bg-slate-900 flex items-center justify-center">
              {isLoadingPhoto ? (
                <RefreshCw className="w-5 h-5 animate-spin text-slate-400" />
              ) : activePhotoSrc ? (
                <img
                  src={activePhotoSrc}
                  alt={vehicleCtx.titulo}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="text-center p-4 text-xs text-slate-500">
                  <ImageIcon className="w-6 h-6 mx-auto mb-1 opacity-50" />
                  <span>Selecione ou envie uma foto</span>
                </div>
              )}
            </div>
          </div>

          {/* Generated Clean Photo Card */}
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#06080c] p-3 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1 text-[#1d4ed8] dark:text-[#38bdf8]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Nova Foto Profissional IA</span>
              </span>
              <span>{aspectRatio}</span>
            </div>
            <div className="aspect-[4/3] rounded-lg overflow-hidden bg-slate-200 dark:bg-slate-900 flex items-center justify-center">
              {isGenerating ? (
                <div className="text-center p-4 space-y-2 text-xs text-slate-500 dark:text-slate-400">
                  <RefreshCw className="w-6 h-6 animate-spin mx-auto text-[#1d4ed8] dark:text-[#38bdf8]" />
                  <p className="font-semibold">
                    Removendo placas/logomarcas e gerando imagem...
                  </p>
                </div>
              ) : generatedImageUrl ? (
                <img
                  src={generatedImageUrl}
                  alt={`Foto profissional gerada para ${vehicleCtx.titulo}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="text-center p-5 space-y-2 text-xs text-slate-500 dark:text-slate-400">
                  <Wand2 className="w-6 h-6 mx-auto opacity-50" />
                  <p>
                    Escolha um cenário ao lado e clique em{' '}
                    <strong className="text-slate-800 dark:text-slate-200">
                      Gerar Nova Foto Profissional IA
                    </strong>
                    .
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {modelNotes && (
          <p className="text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-white/[0.02] border border-slate-200 dark:border-white/10 rounded-lg px-3 py-2">
            {modelNotes}
          </p>
        )}
      </section>
    </div>
  );
};
