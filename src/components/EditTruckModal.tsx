import React, { useEffect, useMemo, useRef, useState, lazy, Suspense } from 'react';
import {
  X,
  Save,
  AlertTriangle,
  Tag,
  ShieldCheck,
  Star,
  CheckCircle2,
  RefreshCw,
  Upload,
  Trash2,
  Plus,
  Image as ImageIcon,
  BellRing,
  EyeOff,
  Sparkles,
} from 'lucide-react';
import type { CategoriaVeiculo, StatusNegociacao, TruckImage, TruckItem } from '../types';
import { BRAZILIAN_UFS } from '../utils/accessControl';
import {
  cleanSpecString,
  getEffectiveNegotiationStatus,
  getMissingTruckSpecs,
  validateAndNormalizeTruckEdit,
} from '../utils/truckEdit';
import { estimateHeavyVehicleFipe, isBelowFipeDeal } from '../utils/fipeLookup';
import {
  PHOTO_COMPRESSION_PRESETS,
  compressImageFileWithMetrics,
  formatByteSize,
  getPhotoCompressionPreset,
  type CompressedPhotoMetrics,
  type PhotoCompressionPresetId,
} from '../utils/memoryOptimization';
import type { BlurRegion } from '../utils/imageBlur';
import { analyzeCoverPhotoUrl, type CoverPhotoQualityReport } from '../utils/coverPhotoQuality';
import { TruckPhotoCompressorModal } from './TruckPhotoCompressorModal';
import {
  ALL_CAMBIO_OPTIONS,
  ALL_CARROCERIA_OPTIONS,
  ALL_COMBUSTIVEL_OPTIONS,
  ALL_TRACAO_OPTIONS,
  VEHICLE_COLOR_OPTIONS,
  getBrandsForCategory,
  getModelsForBrand,
} from '../data/vehicleCatalog';

const PhotoBlurEditor = lazy(() =>
  import('./PhotoBlurEditor').then((m) => ({ default: m.PhotoBlurEditor }))
);

export interface EditTruckModalProps {
  truck: TruckItem;
  allowAdminFlags?: boolean;
  onSave: (id: string, updates: Partial<TruckItem>) => void;
  onClose: () => void;
}

const CATEGORY_OPTIONS: ReadonlyArray<{ id: CategoriaVeiculo; label: string }> = [
  { id: 'caminhoes', label: 'Caminhões' },
  { id: 'carretas', label: 'Carretas' },
  { id: 'implementos', label: 'Implementos' },
  { id: 'maquinas', label: 'Máquinas' },
  { id: 'agricola', label: 'Agrícola' },
  { id: 'onibus', label: 'Ônibus' },
  { id: 'utilitarios', label: 'Utilitários' },
  { id: 'pecas', label: 'Peças e Acessórios' },
];

const POTENCIA_SUGGESTIONS = [
  '160 cv',
  '190 cv',
  '250 cv',
  '260 cv',
  '330 cv',
  '360 cv',
  '420 cv',
  '440 cv',
  '460 cv',
  '500 cv',
  '540 cv',
];

export const EditTruckModal: React.FC<EditTruckModalProps> = ({
  truck,
  allowAdminFlags = false,
  onSave,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [titulo, setTitulo] = useState(truck.titulo);
  const [perfil, setPerfil] = useState<CategoriaVeiculo>(truck.perfil || 'caminhoes');
  const [marca, setMarca] = useState(cleanSpecString(truck.marca));
  const [modelo, setModelo] = useState(cleanSpecString(truck.modelo));
  const [anoFabricacao, setAnoFabricacao] = useState(String(truck.ano_fabricacao || 2023));
  const [anoModelo, setAnoModelo] = useState(String(truck.ano_modelo || truck.ano_fabricacao || 2023));
  const [carroceria, setCarroceria] = useState(cleanSpecString(truck.carroceria));
  const [tracao, setTracao] = useState(cleanSpecString(truck.tracao));
  const [cambio, setCambio] = useState(cleanSpecString(truck.cambio));
  const [motor, setMotor] = useState(cleanSpecString(truck.motor));
  const [combustivel, setCombustivel] = useState(cleanSpecString(truck.combustivel) || 'Diesel');
  const [cor, setCor] = useState(cleanSpecString(truck.cor));

  const [preco, setPreco] = useState(String(truck.preco));
  const [precoFipe, setPrecoFipe] = useState(
    truck.preco_fipe ? String(truck.preco_fipe) : ''
  );

  // Mileage: if > 0, default to showing KM; if 0/blank, default to hiding KM ("sob consulta")
  const hasInitialKm = Number.isFinite(truck.quilometragem) && truck.quilometragem > 0;
  const [mostrarKm, setMostrarKm] = useState<boolean>(hasInitialKm);
  const [quilometragem, setQuilometragem] = useState(
    hasInitialKm ? String(truck.quilometragem) : ''
  );

  const [cidade, setCidade] = useState(truck.cidade);
  const [estado, setEstado] = useState(truck.estado || 'SP');
  const [whatsapp, setWhatsapp] = useState(truck.whatsapp || '');
  const [descricao, setDescricao] = useState(truck.descricao || '');
  const [statusNegociacao, setStatusNegociacao] = useState<StatusNegociacao>(() =>
    getEffectiveNegotiationStatus(truck)
  );
  const [abaixoFipe, setAbaixoFipe] = useState<boolean>(Boolean(truck.abaixo_fipe));
  const [repasse, setRepasse] = useState<boolean>(Boolean(truck.repasse));
  const [destaque, setDestaque] = useState<boolean>(Boolean(truck.destaque));
  const [verificado, setVerificado] = useState<boolean>(Boolean(truck.verificado));

  // Listing photos management
  const [imagens, setImagens] = useState<TruckImage[]>(() =>
    Array.isArray(truck.imagens) && truck.imagens.length > 0
      ? truck.imagens.map((img, idx) => ({
          id: img.id || `img-${idx + 1}`,
          image_url: img.image_url,
          principal: idx === 0 ? true : Boolean(img.principal),
          ordem: idx + 1,
        }))
      : []
  );
  const [photoUrlInput, setPhotoUrlInput] = useState('');
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [photoCompressionPreset, setPhotoCompressionPreset] =
    useState<PhotoCompressionPresetId>('equilibrado');
  const [showPhotoCompressorModal, setShowPhotoCompressorModal] = useState(false);
  const [blurringPhotoId, setBlurringPhotoId] = useState<string | null>(null);
  const [lastCompressionNote, setLastCompressionNote] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [loadingFipe, setLoadingFipe] = useState(false);
  const [fipeHint, setFipeHint] = useState<string | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const brandSuggestions = useMemo(
    () => getBrandsForCategory(perfil).map((b) => b.brand),
    [perfil]
  );
  const modelSuggestions = useMemo(
    () => (marca ? getModelsForBrand(perfil, marca) : []),
    [perfil, marca]
  );

  // Live check of which fields are still blank in the current form state
  const currentMissingSpecs = useMemo(
    () =>
      getMissingTruckSpecs({
        imagens,
        marca,
        modelo,
        perfil,
        carroceria,
        tracao,
        cambio,
        motor,
        cor,
        quilometragem: mostrarKm ? Number(quilometragem) || 0 : 0,
      }),
    [imagens, marca, modelo, perfil, carroceria, tracao, cambio, motor, cor, mostrarKm, quilometragem]
  );

  const numericPrice = Number(preco) || 0;
  const numericFipe = Number(precoFipe) || 0;
  const isPriceBelowFipe = numericFipe > 0 && numericPrice > 0 && numericPrice < numericFipe;

  const blurringPhoto = imagens.find((img) => img.id === blurringPhotoId) || null;

  const handleUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setUploadingPhotos(true);
    const presetCfg = getPhotoCompressionPreset(photoCompressionPreset);
    try {
      const added: TruckImage[] = [];
      let totalOrig = 0;
      let totalComp = 0;
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        if (!file.type.startsWith('image/')) continue;
        const metrics = await compressImageFileWithMetrics(file, {
          maxDimension: presetCfg.maxDimension,
          quality: presetCfg.quality,
        });
        if (!metrics) continue;
        totalOrig += metrics.originalBytes;
        totalComp += metrics.compressedBytes;
        added.push({
          id: `photo-${Date.now()}-${i}`,
          image_url: metrics.dataUrl,
          principal: false,
          ordem: imagens.length + added.length + 1,
        });
      }
      if (added.length > 0) {
        setImagens((prev) => {
          const next = [...prev, ...added];
          if (!next.some((img) => img.principal) && next.length > 0) {
            next[0] = { ...next[0], principal: true };
          }
          return next.map((img, idx) => ({ ...img, ordem: idx + 1 }));
        });
        const savedPct =
          totalOrig > totalComp && totalOrig > 0
            ? Math.round(((totalOrig - totalComp) / totalOrig) * 100)
            : 0;
        setLastCompressionNote(
          savedPct > 0
            ? `${added.length} foto(s) redimensionada(s) em ${presetCfg.maxDimension}px (${formatByteSize(totalOrig)} → ${formatByteSize(totalComp)}, -${savedPct}%).`
            : `${added.length} foto(s) otimizada(s) em ${presetCfg.maxDimension}px.`
        );
      }
    } finally {
      setUploadingPhotos(false);
      e.target.value = '';
    }
  };

  const handleUseCompressedFromModal = (items: CompressedPhotoMetrics[]) => {
    if (items.length === 0) return;
    const totalOrig = items.reduce((acc, it) => acc + it.originalBytes, 0);
    const totalComp = items.reduce((acc, it) => acc + it.compressedBytes, 0);
    const savedPct =
      totalOrig > totalComp && totalOrig > 0
        ? Math.round(((totalOrig - totalComp) / totalOrig) * 100)
        : 0;
    setImagens((prev) => {
      const added: TruckImage[] = items.map((it, idx) => ({
        id: `photo-batch-${Date.now()}-${idx + 1}`,
        image_url: it.dataUrl,
        principal: false,
        ordem: prev.length + idx + 1,
      }));
      const next = [...prev, ...added];
      if (!next.some((img) => img.principal) && next.length > 0) {
        next[0] = { ...next[0], principal: true };
      }
      return next.map((img, idx) => ({ ...img, ordem: idx + 1 }));
    });
    setLastCompressionNote(
      savedPct > 0
        ? `${items.length} foto(s) do compactador adicionada(s) (${formatByteSize(totalOrig)} → ${formatByteSize(totalComp)}, -${savedPct}%).`
        : `${items.length} foto(s) do compactador adicionada(s).`
    );
    setShowPhotoCompressorModal(false);
  };

  const handleApplyBlurToExistingPhoto = (bakedDataUrl: string, _regions: BlurRegion[]) => {
    if (!blurringPhotoId) return;
    setImagens((prev) =>
      prev.map((img) => (img.id === blurringPhotoId ? { ...img, image_url: bakedDataUrl } : img))
    );
    setBlurringPhotoId(null);
  };

  const handleAddPhotoByUrl = () => {
    const cleanUrl = photoUrlInput.trim();
    if (!cleanUrl) return;
    setImagens((prev) => {
      const isFirst = prev.length === 0;
      return [
        ...prev,
        {
          id: `photo-url-${Date.now()}`,
          image_url: cleanUrl,
          principal: isFirst,
          ordem: prev.length + 1,
        },
      ];
    });
    setPhotoUrlInput('');
  };

  const handleSetPrincipalPhoto = (targetId: string) => {
    setImagens((prev) => {
      const selected = prev.find((img) => img.id === targetId);
      if (!selected) return prev;
      const others = prev.filter((img) => img.id !== targetId);
      const ordered = [{ ...selected, principal: true }, ...others.map((img) => ({ ...img, principal: false }))];
      return ordered.map((img, idx) => ({ ...img, ordem: idx + 1 }));
    });
  };

  const handleRemovePhoto = (targetId: string) => {
    setImagens((prev) => {
      const remaining = prev.filter((img) => img.id !== targetId);
      if (remaining.length > 0 && !remaining.some((img) => img.principal)) {
        remaining[0] = { ...remaining[0], principal: true };
      }
      return remaining.map((img, idx) => ({ ...img, ordem: idx + 1 }));
    });
  };

  const handleLookupFipe = async () => {
    setLoadingFipe(true);
    setFipeHint(null);
    const targetMarca = marca || truck.marca;
    const targetModelo = modelo || truck.modelo;
    const targetAno = Number(anoModelo) || Number(anoFabricacao) || truck.ano_modelo || truck.ano_fabricacao;
    try {
      const qs = new URLSearchParams({
        marca: targetMarca,
        modelo: targetModelo,
        ano: String(targetAno),
        perfil,
      });
      const resp = await fetch(`/api/fipe/estimate?${qs.toString()}`);
      const data = resp.ok
        ? await resp.json()
        : estimateHeavyVehicleFipe({
            marca: targetMarca,
            modelo: targetModelo,
            ano: targetAno,
            perfil,
          });
      if (data?.precoFipe) {
        setPrecoFipe(String(data.precoFipe));
        if (isBelowFipeDeal(numericPrice, data.precoFipe)) {
          setAbaixoFipe(true);
        }
        setFipeHint(`${data.referenciaLabel} · ${data.matchedModel}`);
      }
    } catch {
      const est = estimateHeavyVehicleFipe({
        marca: targetMarca,
        modelo: targetModelo,
        ano: targetAno,
        perfil,
      });
      setPrecoFipe(String(est.precoFipe));
      if (isBelowFipeDeal(numericPrice, est.precoFipe)) {
        setAbaixoFipe(true);
      }
      setFipeHint(`${est.referenciaLabel} · ${est.matchedModel}`);
    } finally {
      setLoadingFipe(false);
    }
  };

  const [coverQualityReport, setCoverQualityReport] = useState<CoverPhotoQualityReport | null>(null);
  const principalPhotoUrl = useMemo(() => {
    const main = imagens.find((img) => img.principal) || imagens[0];
    return main?.image_url || '';
  }, [imagens]);

  useEffect(() => {
    let active = true;
    if (!principalPhotoUrl) {
      setCoverQualityReport(null);
      return;
    }
    void analyzeCoverPhotoUrl(principalPhotoUrl, imagens.length, true).then((report) => {
      if (active) setCoverQualityReport(report);
    });
    return () => {
      active = false;
    };
  }, [principalPhotoUrl, imagens.length]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const validation = validateAndNormalizeTruckEdit(
      {
        titulo,
        marca,
        modelo,
        perfil,
        ano_fabricacao: anoFabricacao,
        ano_modelo: anoModelo,
        carroceria,
        tracao,
        cambio,
        motor,
        combustivel,
        cor,
        preco,
        preco_fipe: precoFipe,
        quilometragem: mostrarKm ? quilometragem : 0,
        mostrar_quilometragem: mostrarKm,
        cidade,
        estado,
        descricao,
        whatsapp,
        status_negociacao: statusNegociacao,
        abaixo_fipe: abaixoFipe,
        repasse,
        destaque,
        verificado,
        imagens,
      },
      truck,
      { allowAdminFlags }
    );

    if (!validation.ok) {
      setError(validation.error);
      return;
    }

    const enrichedUpdates: Partial<TruckItem> = {
      ...validation.updates,
      ...(coverQualityReport
        ? {
            cover_quality_level: coverQualityReport.level,
            cover_quality_score: coverQualityReport.score,
          }
        : {}),
    };

    onSave(truck.id, enrichedUpdates);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-truck-modal-title"
      data-testid="edit-truck-modal"
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] overflow-y-auto bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/35 rounded-3xl shadow-2xl p-4 sm:p-6 space-y-4 text-slate-900 dark:text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 pb-3 border-b border-slate-200 dark:border-blue-500/20">
          <div className="space-y-0.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-blue-700 dark:text-[#38bdf8]">
              <Tag className="w-3.5 h-3.5" /> Edição Completa de Anúncio (Fotos, Ficha Técnica & Preço)
            </span>
            <h2
              id="edit-truck-modal-title"
              className="text-base sm:text-lg font-black text-slate-900 dark:text-white text-crisp"
            >
              Editar: {truck.titulo}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal de edição"
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#050c1d] dark:hover:bg-white/10 border border-slate-200 dark:border-blue-500/25 text-slate-700 dark:text-slate-200 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live Notification Banner of Blank Fields */}
        {currentMissingSpecs.length > 0 && (
          <div className="rounded-2xl border border-amber-300 dark:border-amber-400/40 bg-amber-50 dark:bg-amber-950/35 px-4 py-3 space-y-1.5">
            <div className="text-xs font-extrabold text-amber-900 dark:text-[#fde047] flex items-center gap-1.5">
              <BellRing className="w-3.5 h-3.5 shrink-0" />
              <span>
                {currentMissingSpecs.length}{' '}
                {currentMissingSpecs.length === 1
                  ? 'informação ainda em branco neste anúncio:'
                  : 'informações ainda em branco neste anúncio:'}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {currentMissingSpecs.map((item) => (
                <span
                  key={item.key}
                  className="px-2 py-0.5 rounded-md bg-white/90 dark:bg-[#050c1d] border border-amber-300 dark:border-amber-400/35 text-[11px] font-bold text-amber-900 dark:text-amber-200"
                >
                  + {item.label}
                </span>
              ))}
            </div>
            <p className="text-[11px] text-amber-800 dark:text-amber-200/90">
              Dica: qualquer campo deixado em branco fica oculto na ficha pública (sem exibir &ldquo;Não informado&rdquo; ou &ldquo;Novo / Zero&rdquo;).
            </p>
          </div>
        )}

        {truck.status_publicacao === 'reprovado' && (
          <div
            data-testid="edit-truck-rejection-checklist"
            className="rounded-2xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/35 px-4 py-3 space-y-2"
          >
            <div className="text-xs font-extrabold text-red-900 dark:text-red-200 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Anúncio reprovado — corrija os itens abaixo e salve para reavaliar automaticamente:</span>
            </div>
            {Array.isArray(truck.motivos_reprovacao) && truck.motivos_reprovacao.length > 0 ? (
              <ul className="list-disc pl-5 text-xs text-red-800 dark:text-red-200/95 space-y-0.5">
                {truck.motivos_reprovacao.map((motivo, idx) => (
                  <li key={`${idx}-${motivo}`}>{motivo}</li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-red-800 dark:text-red-200/95">
                {truck.motivo_reprovacao || 'Revise as fotos (mínimo 3 fotos nítidas) e os detalhes completos do veículo.'}
              </p>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* SECTION 1: FOTOS DO ANÚNCIO */}
          <div className="bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/25 rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-[#1877f2] dark:text-[#38bdf8]" />
                  <span>Fotos do Anúncio ({imagens.length}) — Redimensionamento & Desfoque</span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Compacte automaticamente novas fotos, desfoque placas/adesivos ou altere a foto de capa.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="edit-truck-open-photo-compressor-btn"
                  onClick={() => setShowPhotoCompressorModal(true)}
                  className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#09132b] hover:bg-blue-50 dark:hover:bg-blue-950/60 border border-slate-200 dark:border-blue-500/30 text-slate-800 dark:text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#1877f2] dark:text-[#38bdf8]" />
                  <span>Compactador em Lote</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(e) => void handleUploadFiles(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingPhotos}
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingPhotos ? 'Compactando...' : '+ Enviar Fotos'}</span>
                </button>
              </div>
            </div>

            {/* Automatic Compression Preset Selector inside Edit Modal */}
            <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/20">
              <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                Modo de compactação ao enviar:
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {PHOTO_COMPRESSION_PRESETS.map((preset) => {
                  const active = photoCompressionPreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setPhotoCompressionPreset(preset.id)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-extrabold border transition cursor-pointer ${
                        active
                          ? 'bg-[#1877f2] text-white border-[#1877f2]'
                          : 'bg-slate-50 dark:bg-[#050c1d] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-blue-500/25 hover:border-[#1877f2]'
                      }`}
                    >
                      {preset.label} ({preset.maxDimension}px)
                    </button>
                  );
                })}
              </div>
            </div>

            {lastCompressionNote && (
              <div className="px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-500/35 text-[11px] font-bold text-emerald-800 dark:text-emerald-200 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-[#4ade80] shrink-0" />
                <span>{lastCompressionNote}</span>
              </div>
            )}

            {imagens.length === 0 ? (
              <div className="py-6 px-4 rounded-xl border border-dashed border-slate-300 dark:border-blue-500/30 text-center text-xs text-slate-500 dark:text-slate-300">
                Nenhuma foto cadastrada neste anúncio. Clique em <strong>+ Enviar Fotos</strong> ou cole o link de uma imagem abaixo.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2.5">
                {imagens.map((img, index) => (
                  <div
                    key={img.id || index}
                    className={`relative group rounded-xl overflow-hidden border bg-slate-900 aspect-[4/3] ${
                      index === 0 || img.principal
                        ? 'border-emerald-500 ring-2 ring-emerald-500/30'
                        : 'border-slate-200 dark:border-blue-500/30'
                    }`}
                  >
                    <img
                      src={img.image_url}
                      alt={`${titulo} - foto ${index + 1}`}
                      className="w-full h-full object-cover"
                    />
                    {(index === 0 || img.principal) && (
                      <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-black uppercase shadow">
                        Capa
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => setBlurringPhotoId(img.id)}
                      title="Selecionar Placa / Desfocar"
                      className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 text-[10px] font-extrabold inline-flex items-center gap-1 shadow cursor-pointer"
                    >
                      <EyeOff className="w-3 h-3" />
                      <span>Placa</span>
                    </button>
                    <div className="absolute inset-x-0 bottom-0 p-1.5 bg-gradient-to-t from-black/85 via-black/50 to-transparent flex items-center justify-between gap-1">
                      {index !== 0 && (
                        <button
                          type="button"
                          onClick={() => handleSetPrincipalPhoto(img.id)}
                          className="px-2 py-0.5 rounded bg-white/90 hover:bg-white text-slate-900 text-[10px] font-extrabold cursor-pointer"
                        >
                          Usar Capa
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemovePhoto(img.id)}
                        aria-label={`Remover foto ${index + 1}`}
                        className="ml-auto p-1 rounded bg-red-600/90 hover:bg-red-600 text-white cursor-pointer"
                        title="Remover foto"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center gap-2">
              <input
                type="url"
                value={photoUrlInput}
                onChange={(e) => setPhotoUrlInput(e.target.value)}
                placeholder="Ou cole o link (URL) de uma foto (https://...)"
                className="flex-1 bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="button"
                onClick={handleAddPhotoByUrl}
                disabled={!photoUrlInput.trim()}
                className="px-3 py-1.5 rounded-xl bg-slate-200 dark:bg-blue-500/20 hover:bg-slate-300 dark:hover:bg-blue-500/35 disabled:opacity-40 text-xs font-bold text-slate-800 dark:text-white inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Adicionar Link</span>
              </button>
            </div>
          </div>

          {/* SECTION 2: IDENTIFICAÇÃO, MARCA, MODELO, CATEGORIA E FICHA TÉCNICA */}
          <div className="bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/25 rounded-2xl p-4 space-y-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 dark:text-white">
              Identificação e Ficha Técnica (Marca, Modelo, Categoria, Tração, Transmissão e Potência)
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2 space-y-1">
                <label htmlFor="edit-truck-titulo" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Título do Anúncio *
                </label>
                <input
                  id="edit-truck-titulo"
                  data-testid="edit-truck-titulo"
                  type="text"
                  value={titulo}
                  onChange={(e) => setTitulo(e.target.value)}
                  required
                  className="w-full bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/30 focus:border-blue-500 dark:focus:border-[#38bdf8] focus:outline-none rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-white font-semibold"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="edit-truck-perfil" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Categoria *
                </label>
                <select
                  id="edit-truck-perfil"
                  data-testid="edit-truck-perfil"
                  value={perfil}
                  onChange={(e) => setPerfil(e.target.value as CategoriaVeiculo)}
                  className="w-full bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-white font-semibold cursor-pointer"
                >
                  {CATEGORY_OPTIONS.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="edit-truck-marca" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Marca
                </label>
                <input
                  id="edit-truck-marca"
                  data-testid="edit-truck-marca"
                  type="text"
                  list="edit-truck-brand-list"
                  value={marca}
                  onChange={(e) => setMarca(e.target.value)}
                  placeholder="Ex.: Volkswagen, Scania, Volvo, Ford"
                  className="w-full bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-white font-semibold"
                />
                <datalist id="edit-truck-brand-list">
                  {brandSuggestions.map((b) => (
                    <option key={b} value={b} />
                  ))}
                </datalist>
              </div>

              <div className="space-y-1">
                <label htmlFor="edit-truck-modelo" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Modelo
                </label>
                <input
                  id="edit-truck-modelo"
                  data-testid="edit-truck-modelo"
                  type="text"
                  list="edit-truck-model-list"
                  value={modelo}
                  onChange={(e) => setModelo(e.target.value)}
                  placeholder="Ex.: 26.260, FH 540, Cargo 1119"
                  className="w-full bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-white font-semibold"
                />
                <datalist id="edit-truck-model-list">
                  {modelSuggestions.map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label htmlFor="edit-truck-ano-fab" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Ano Fab.
                  </label>
                  <input
                    id="edit-truck-ano-fab"
                    type="number"
                    min={1950}
                    max={2035}
                    value={anoFabricacao}
                    onChange={(e) => setAnoFabricacao(e.target.value)}
                    className="w-full bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/30 rounded-xl px-2.5 py-2 text-sm text-slate-900 dark:text-white font-semibold tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="edit-truck-ano-mod" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Ano Mod.
                  </label>
                  <input
                    id="edit-truck-ano-mod"
                    type="number"
                    min={1950}
                    max={2035}
                    value={anoModelo}
                    onChange={(e) => setAnoModelo(e.target.value)}
                    className="w-full bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/30 rounded-xl px-2.5 py-2 text-sm text-slate-900 dark:text-white font-semibold tabular-nums"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="edit-truck-carroceria" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Carroceria / Implemento
                </label>
                <input
                  id="edit-truck-carroceria"
                  data-testid="edit-truck-carroceria"
                  type="text"
                  list="edit-truck-carroceria-list"
                  value={carroceria}
                  onChange={(e) => setCarroceria(e.target.value)}
                  placeholder="Ex.: Cavalo mecânico, Baú, Caçamba (ou em branco)"
                  className="w-full bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-white font-semibold"
                />
                <datalist id="edit-truck-carroceria-list">
                  {ALL_CARROCERIA_OPTIONS.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>

              <div className="space-y-1">
                <label htmlFor="edit-truck-tracao" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Tração
                </label>
                <input
                  id="edit-truck-tracao"
                  data-testid="edit-truck-tracao"
                  type="text"
                  list="edit-truck-tracao-list"
                  value={tracao}
                  onChange={(e) => setTracao(e.target.value)}
                  placeholder="Ex.: 4x2, 6x2, 6x4, 8x2 (ou deixe em branco)"
                  className="w-full bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-white font-semibold"
                />
                <datalist id="edit-truck-tracao-list">
                  {ALL_TRACAO_OPTIONS.map((t) => (
                    <option key={t} value={t} />
                  ))}
                </datalist>
              </div>

              <div className="space-y-1">
                <label htmlFor="edit-truck-cambio" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Transmissão / Câmbio
                </label>
                <input
                  id="edit-truck-cambio"
                  data-testid="edit-truck-cambio"
                  type="text"
                  list="edit-truck-cambio-list"
                  value={cambio}
                  onChange={(e) => setCambio(e.target.value)}
                  placeholder="Ex.: Manual, Automatizado, Automático (ou em branco)"
                  className="w-full bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-white font-semibold"
                />
                <datalist id="edit-truck-cambio-list">
                  {ALL_CAMBIO_OPTIONS.map((cb) => (
                    <option key={cb} value={cb} />
                  ))}
                </datalist>
              </div>

              <div className="space-y-1">
                <label htmlFor="edit-truck-motor" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Potência / Motor
                </label>
                <input
                  id="edit-truck-motor"
                  data-testid="edit-truck-motor"
                  type="text"
                  list="edit-truck-potencia-list"
                  value={motor}
                  onChange={(e) => setMotor(e.target.value)}
                  placeholder="Ex.: 260 cv, 540 cv, Cummins (ou em branco)"
                  className="w-full bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-white font-semibold"
                />
                <datalist id="edit-truck-potencia-list">
                  {POTENCIA_SUGGESTIONS.map((p) => (
                    <option key={p} value={p} />
                  ))}
                </datalist>
              </div>

              <div className="space-y-1">
                <label htmlFor="edit-truck-combustivel" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Combustível
                </label>
                <input
                  id="edit-truck-combustivel"
                  type="text"
                  list="edit-truck-combustivel-list"
                  value={combustivel}
                  onChange={(e) => setCombustivel(e.target.value)}
                  placeholder="Ex.: Diesel, Diesel S10"
                  className="w-full bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-white font-semibold"
                />
                <datalist id="edit-truck-combustivel-list">
                  {ALL_COMBUSTIVEL_OPTIONS.map((f) => (
                    <option key={f} value={f} />
                  ))}
                </datalist>
              </div>

              <div className="space-y-1">
                <label htmlFor="edit-truck-cor" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Cor
                </label>
                <input
                  id="edit-truck-cor"
                  data-testid="edit-truck-cor"
                  type="text"
                  list="edit-truck-cor-list"
                  value={cor}
                  onChange={(e) => setCor(e.target.value)}
                  placeholder="Ex.: Branco, Prata, Vermelho (ou em branco)"
                  className="w-full bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-white font-semibold"
                />
                <datalist id="edit-truck-cor-list">
                  {VEHICLE_COLOR_OPTIONS.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
            </div>
          </div>

          {/* SECTION 3: PREÇO, QUILOMETRAGEM (MOSTRAR / NÃO MOSTRAR), LOCALIZAÇÃO E WHATSAPP */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="edit-truck-preco" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Preço de Venda (R$) *
              </label>
              <input
                id="edit-truck-preco"
                data-testid="edit-truck-preco"
                type="number"
                min={1}
                step="1"
                value={preco}
                onChange={(e) => setPreco(e.target.value)}
                required
                className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 focus:border-blue-500 dark:focus:border-[#38bdf8] focus:outline-none rounded-xl px-3.5 py-2 text-sm text-slate-950 dark:text-[#fde047] font-black tabular-nums"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="edit-truck-preco-fipe" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Preço Tabela FIPE (R$)
                </label>
                <button
                  type="button"
                  data-testid="edit-truck-fipe-btn"
                  disabled={loadingFipe}
                  onClick={handleLookupFipe}
                  className="inline-flex items-center gap-1 text-[11px] font-extrabold text-blue-700 hover:text-blue-900 dark:text-[#38bdf8] dark:hover:text-[#fde047] cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-3 h-3 ${loadingFipe ? 'animate-spin' : ''}`} />
                  <span>{loadingFipe ? 'Consultando...' : 'Consultar FIPE'}</span>
                </button>
              </div>
              <input
                id="edit-truck-preco-fipe"
                data-testid="edit-truck-preco-fipe"
                type="number"
                min={0}
                step="1"
                placeholder="Opcional"
                value={precoFipe}
                onChange={(e) => setPrecoFipe(e.target.value)}
                className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 focus:border-blue-500 dark:focus:border-[#38bdf8] focus:outline-none rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-white font-semibold tabular-nums"
              />
              {fipeHint && (
                <p className="text-[11px] text-emerald-700 dark:text-[#4ade80] font-semibold truncate">{fipeHint}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="edit-truck-km" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Quilometragem (km)
                </label>
                <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 dark:text-[#4ade80] cursor-pointer">
                  <input
                    type="checkbox"
                    data-testid="edit-truck-toggle-km"
                    checked={mostrarKm}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setMostrarKm(next);
                      if (!next) {
                        setQuilometragem('');
                      }
                    }}
                    className="rounded accent-emerald-600 cursor-pointer"
                  />
                  <span>{mostrarKm ? 'Mostrar KM no anúncio' : 'Não mostrar KM (sob consulta)'}</span>
                </label>
              </div>
              {mostrarKm ? (
                <input
                  id="edit-truck-km"
                  data-testid="edit-truck-km"
                  type="number"
                  min={0}
                  step="1"
                  placeholder="Deixe vazio para não mostrar KM no anúncio"
                  value={quilometragem}
                  onChange={(e) => setQuilometragem(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 focus:border-blue-500 dark:focus:border-[#38bdf8] focus:outline-none rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-white font-semibold tabular-nums"
                />
              ) : (
                <div className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/25 rounded-xl px-3.5 py-2 text-xs text-slate-500 dark:text-slate-300">
                  Quilometragem oculta na ficha técnica — quem quiser saber a KM pergunta direto a você.
                </div>
              )}
            </div>

            <div className="space-y-1">
              <label htmlFor="edit-truck-whatsapp" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                WhatsApp para Contato *
              </label>
              <input
                id="edit-truck-whatsapp"
                data-testid="edit-truck-whatsapp"
                type="text"
                placeholder="(11) 99999-9999"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                required
                className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 focus:border-blue-500 dark:focus:border-[#38bdf8] focus:outline-none rounded-xl px-3.5 py-2 text-sm text-emerald-700 dark:text-[#4ade80] font-semibold tabular-nums"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="edit-truck-cidade" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Cidade *
              </label>
              <input
                id="edit-truck-cidade"
                data-testid="edit-truck-cidade"
                type="text"
                value={cidade}
                onChange={(e) => setCidade(e.target.value)}
                required
                className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 focus:border-blue-500 dark:focus:border-[#38bdf8] focus:outline-none rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-white font-semibold"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="edit-truck-estado" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Estado (UF) *
              </label>
              <select
                id="edit-truck-estado"
                data-testid="edit-truck-estado"
                value={estado}
                onChange={(e) => setEstado(e.target.value)}
                className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 focus:border-blue-500 dark:focus:border-[#38bdf8] focus:outline-none rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-white font-semibold cursor-pointer"
              >
                {BRAZILIAN_UFS.map((uf) => (
                  <option key={uf} value={uf} className="bg-white text-slate-900 dark:bg-[#060f24] dark:text-white">
                    {uf}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="edit-truck-descricao" className="text-xs font-bold text-slate-700 dark:text-slate-200">
              Descrição Completa *
            </label>
            <textarea
              id="edit-truck-descricao"
              data-testid="edit-truck-descricao"
              rows={2}
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              required
              className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/30 focus:border-blue-500 dark:focus:border-[#38bdf8] focus:outline-none rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-800 dark:text-slate-100 leading-relaxed"
            />
          </div>

          {/* Status & Negotiation Flags */}
          <div className="bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/25 rounded-2xl p-3.5 space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 dark:text-white">
                  Status e Flags de Negociação
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Controle disponibilidade, reserva, negociação em andamento ou venda concluída.
                </p>
              </div>
              {isPriceBelowFipe && !abaixoFipe && (
                <button
                  type="button"
                  onClick={() => setAbaixoFipe(true)}
                  className="text-[11px] font-bold text-emerald-700 dark:text-[#4ade80] hover:underline cursor-pointer"
                >
                  Preço abaixo da FIPE — marcar selo automaticamente
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
              <div className="space-y-1.5">
                <label htmlFor="edit-truck-status-negociacao" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Status de Negociação
                </label>
                <select
                  id="edit-truck-status-negociacao"
                  data-testid="edit-truck-status-negociacao"
                  value={statusNegociacao}
                  onChange={(e) => setStatusNegociacao(e.target.value as StatusNegociacao)}
                  className="w-full bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/35 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-bold text-slate-900 dark:text-white cursor-pointer"
                >
                  <option value="disponivel">Disponível para Negociação</option>
                  <option value="reservado">Reservado (Sinal / Em Reserva)</option>
                  <option value="em_negociacao">Em Negociação</option>
                  <option value="vendido">Vendido</option>
                </select>
              </div>

              <div className="space-y-2.5 pt-1">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200 block">Flags do Anúncio</span>
                <div className="flex flex-wrap gap-2.5">
                  <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-50 dark:bg-[#09132b] border border-emerald-200 dark:border-emerald-500/35 text-xs font-bold text-emerald-800 dark:text-emerald-200 cursor-pointer">
                    <input
                      type="checkbox"
                      data-testid="edit-truck-flag-abaixo-fipe"
                      checked={abaixoFipe}
                      onChange={(e) => setAbaixoFipe(e.target.checked)}
                      className="rounded accent-emerald-600 dark:accent-emerald-500"
                    />
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Abaixo da FIPE</span>
                  </label>

                  <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-teal-50 dark:bg-[#09132b] border border-teal-200 dark:border-teal-500/35 text-xs font-bold text-teal-800 dark:text-teal-200 cursor-pointer">
                    <input
                      type="checkbox"
                      data-testid="edit-truck-flag-repasse"
                      checked={repasse}
                      onChange={(e) => setRepasse(e.target.checked)}
                      className="rounded accent-teal-600 dark:accent-teal-500"
                    />
                    <Tag className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                    <span>Repasse (alerta lojistas se abaixo da FIPE)</span>
                  </label>

                  {allowAdminFlags && (
                    <>
                      <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-50 dark:bg-[#09132b] border border-amber-200 dark:border-amber-500/35 text-xs font-bold text-amber-800 dark:text-amber-200 cursor-pointer">
                        <input
                          type="checkbox"
                          data-testid="edit-truck-flag-destaque"
                          checked={destaque}
                          onChange={(e) => setDestaque(e.target.checked)}
                          className="rounded accent-amber-500 dark:accent-amber-400"
                        />
                        <Star className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
                        <span>Destaque</span>
                      </label>

                      <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-blue-50 dark:bg-[#09132b] border border-blue-200 dark:border-blue-500/35 text-xs font-bold text-blue-800 dark:text-sky-200 cursor-pointer">
                        <input
                          type="checkbox"
                          data-testid="edit-truck-flag-verificado"
                          checked={verificado}
                          onChange={(e) => setVerificado(e.target.checked)}
                          className="rounded accent-blue-600 dark:accent-sky-400"
                        />
                        <ShieldCheck className="w-3.5 h-3.5 text-blue-600 dark:text-[#38bdf8]" />
                        <span>Verificado</span>
                      </label>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 dark:bg-red-950/70 border border-red-200 dark:border-red-500/50 px-4 py-3 text-xs text-red-700 dark:text-red-100 flex items-center gap-2"
            >
              <AlertTriangle className="w-4 h-4 text-red-500 dark:text-red-400 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-slate-200 dark:border-blue-500/20">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#050c1d] dark:hover:bg-white/5 border border-slate-200 dark:border-blue-500/25 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              data-testid="edit-truck-save-btn"
              className="px-5 py-2.5 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-lg cursor-pointer"
            >
              <Save className="w-4 h-4" /> Salvar Alterações
            </button>
          </div>
        </form>
      </div>

      {showPhotoCompressorModal && (
        <TruckPhotoCompressorModal
          initialPreset={photoCompressionPreset}
          onClose={() => setShowPhotoCompressorModal(false)}
          onUseCompressedPhotos={handleUseCompressedFromModal}
        />
      )}

      {blurringPhoto && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center text-white text-xs font-bold">
              Abrindo editor de desfoque...
            </div>
          }
        >
          <PhotoBlurEditor
            imageSrc={blurringPhoto.image_url}
            initialRegions={[]}
            onCancel={() => setBlurringPhotoId(null)}
            onApply={handleApplyBlurToExistingPhoto}
          />
        </Suspense>
      )}
    </div>
  );
};

