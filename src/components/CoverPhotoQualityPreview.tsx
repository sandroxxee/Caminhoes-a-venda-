import React, { useEffect, useMemo, useState } from 'react';
import type { TruckItem } from '../types';
import {
  analyzeCoverPhotoUrl,
  summarizeCoverQualityReports,
  type CoverCheckStatus,
  type CoverPhotoQualityReport,
  type CoverQualityLevel,
} from '../utils/coverPhotoQuality';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  Grid3x3,
  ImageOff,
  Info,
  Minimize2,
  Star,
  XCircle,
} from 'lucide-react';

export interface CoverPhotoQualityPreviewProps {
  trucks: TruckItem[];
  selectedTruckId: string | null;
  onSelectTruck: (truckId: string) => void;
  onEditTruck: (truck: TruckItem) => void;
  onPromoteCover: (truck: TruckItem, imageId: string) => void;
  onOpenCompressor?: () => void;
  isExpanded: boolean;
  onToggleExpand: () => void;
}

type PreviewFrameMode = 'card-4-3' | 'banner-16-9' | 'original';
type QualityFilterMode = 'todos' | 'prontas' | 'atencao' | 'critica';

const LEVEL_TONE: Record<
  CoverQualityLevel,
  { text: string; bar: string; ring: string; Icon: React.FC<{ className?: string }> }
> = {
  excelente: {
    text: 'text-emerald-700 dark:text-emerald-400',
    bar: 'bg-emerald-600 dark:bg-emerald-400',
    ring: 'border-emerald-500/40',
    Icon: CheckCircle2,
  },
  boa: {
    text: 'text-blue-700 dark:text-sky-400',
    bar: 'bg-[#1877f2] dark:bg-sky-400',
    ring: 'border-blue-500/40',
    Icon: CheckCircle2,
  },
  atencao: {
    text: 'text-amber-700 dark:text-amber-400',
    bar: 'bg-amber-500 dark:bg-amber-400',
    ring: 'border-amber-500/40',
    Icon: AlertTriangle,
  },
  critica: {
    text: 'text-red-700 dark:text-red-400',
    bar: 'bg-red-600 dark:bg-red-400',
    ring: 'border-red-500/40',
    Icon: XCircle,
  },
};

const CHECK_TONE: Record<
  CoverCheckStatus,
  { text: string; label: string; Icon: React.FC<{ className?: string }> }
> = {
  ok: {
    text: 'text-emerald-700 dark:text-emerald-400',
    label: 'Aprovado',
    Icon: CheckCircle2,
  },
  atencao: {
    text: 'text-amber-700 dark:text-amber-400',
    label: 'Atenção',
    Icon: AlertTriangle,
  },
  critico: {
    text: 'text-red-700 dark:text-red-400',
    label: 'Crítico',
    Icon: XCircle,
  },
  indisponivel: {
    text: 'text-slate-500 dark:text-slate-400',
    label: 'Indisponível',
    Icon: Info,
  },
};

export const CoverPhotoQualityPreview: React.FC<CoverPhotoQualityPreviewProps> = ({
  trucks,
  selectedTruckId,
  onSelectTruck,
  onEditTruck,
  onPromoteCover,
  onOpenCompressor,
  isExpanded,
  onToggleExpand,
}) => {
  const [reportsByTruckId, setReportsByTruckId] = useState<Map<string, CoverPhotoQualityReport>>(
    () => new Map()
  );
  const [qualityFilter, setQualityFilter] = useState<QualityFilterMode>('todos');
  const [frameMode, setFrameMode] = useState<PreviewFrameMode>('card-4-3');
  const [showSafeGrid, setShowSafeGrid] = useState(true);
  const [previewImageId, setPreviewImageId] = useState<string | null>(null);
  const [previewImageReport, setPreviewImageReport] = useState<CoverPhotoQualityReport | null>(null);
  const [previewImgError, setPreviewImgError] = useState(false);

  // Analyze cover photo for each visible truck in the listings panel
  useEffect(() => {
    if (trucks.length === 0) return;
    let cancelled = false;

    const runAnalysis = async () => {
      const nextEntries: Array<[string, CoverPhotoQualityReport]> = [];
      for (const truck of trucks) {
        if (cancelled) return;
        const cover = truck.imagens?.[0];
        const report = await analyzeCoverPhotoUrl(
          cover?.image_url,
          truck.imagens?.length || 0,
          Boolean(cover?.image_url)
        );
        if (cancelled) return;
        nextEntries.push([truck.id, report]);
      }

      if (!cancelled) {
        setReportsByTruckId((prev) => {
          const updated = new Map(prev);
          for (const [id, rep] of nextEntries) {
            updated.set(id, rep);
          }
          return updated;
        });
      }
    };

    void runAnalysis();
    return () => {
      cancelled = true;
    };
  }, [trucks]);

  const summary = useMemo(
    () =>
      summarizeCoverQualityReports(
        trucks.map((t) => t.id),
        reportsByTruckId
      ),
    [trucks, reportsByTruckId]
  );

  const filteredTrucks = useMemo(() => {
    if (qualityFilter === 'todos') return trucks;
    return trucks.filter((t) => {
      const rep = reportsByTruckId.get(t.id);
      if (!rep) return false;
      if (qualityFilter === 'prontas') return rep.level === 'excelente' || rep.level === 'boa';
      if (qualityFilter === 'atencao') return rep.level === 'atencao';
      return rep.level === 'critica';
    });
  }, [trucks, qualityFilter, reportsByTruckId]);

  const activeTruck = useMemo(() => {
    if (filteredTrucks.length === 0) return null;
    if (selectedTruckId) {
      const found = filteredTrucks.find((t) => t.id === selectedTruckId);
      if (found) return found;
    }
    return filteredTrucks[0];
  }, [filteredTrucks, selectedTruckId]);

  // Reset gallery preview image whenever the active truck or its cover changes
  const activeCoverId = activeTruck?.imagens?.[0]?.id ?? null;
  useEffect(() => {
    setPreviewImageId(activeCoverId);
    setPreviewImgError(false);
  }, [activeTruck?.id, activeCoverId]);

  const activePreviewImage = useMemo(() => {
    if (!activeTruck || !activeTruck.imagens?.length) return null;
    if (previewImageId) {
      const matched = activeTruck.imagens.find((img) => img.id === previewImageId);
      if (matched) return matched;
    }
    return activeTruck.imagens[0];
  }, [activeTruck, previewImageId]);

  const isPreviewingAlternatePhoto = Boolean(
    activeTruck &&
      activePreviewImage &&
      activeTruck.imagens?.[0] &&
      activePreviewImage.id !== activeTruck.imagens[0].id
  );

  // Analyze whichever image is currently focused in the stage (cover or gallery candidate)
  useEffect(() => {
    if (!activeTruck) {
      setPreviewImageReport(null);
      return;
    }
    if (!isPreviewingAlternatePhoto) {
      setPreviewImageReport(reportsByTruckId.get(activeTruck.id) || null);
      return;
    }
    let cancelled = false;
    setPreviewImageReport(null);
    void analyzeCoverPhotoUrl(
      activePreviewImage?.image_url,
      activeTruck.imagens?.length || 0,
      Boolean(activePreviewImage?.image_url)
    ).then((rep) => {
      if (!cancelled) setPreviewImageReport(rep);
    });
    return () => {
      cancelled = true;
    };
  }, [activeTruck, activePreviewImage, isPreviewingAlternatePhoto, reportsByTruckId]);

  if (trucks.length === 0) {
    return null;
  }

  const prontasCount = summary.excelente + summary.boa;
  const activeTone = previewImageReport ? LEVEL_TONE[previewImageReport.level] : null;
  const ActiveStatusIcon = activeTone?.Icon || Camera;

  return (
    <section
      id="cover-photo-quality-preview"
      data-testid="cover-photo-quality-preview"
      aria-label="Pré-visualização da qualidade das fotos de capa"
      className="bg-white dark:bg-[#0b162f] rounded-2xl border border-slate-200 dark:border-blue-500/25 overflow-hidden"
    >
      {/* Header bar */}
      <div className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-slate-200/80 dark:border-blue-500/20">
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-1.5">
            <Camera className="w-4 h-4 text-[#1877f2] dark:text-[#38bdf8] shrink-0" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
              Qualidade das fotos de capa
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
            <span>{summary.total} anúncio{summary.total === 1 ? '' : 's'}</span>
            <span aria-hidden="true">·</span>
            <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
              {prontasCount} pronta{prontasCount === 1 ? '' : 's'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-amber-700 dark:text-amber-400 font-semibold">
              {summary.atencao} com ajuste
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-red-700 dark:text-red-400 font-semibold">
              {summary.critica} crítica{summary.critica === 1 ? '' : 's'}
            </span>
            {summary.pendentes > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>Analisando {summary.pendentes}…</span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onOpenCompressor && (
            <button
              type="button"
              onClick={onOpenCompressor}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-[#060f24] dark:hover:bg-[#0f1f44] border border-slate-200 dark:border-blue-500/30 text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <Minimize2 className="w-3.5 h-3.5 shrink-0 text-[#1877f2] dark:text-[#38bdf8]" />
              <span>Compactar</span>
            </button>
          )}
          <button
            type="button"
            data-testid="cover-quality-toggle-btn"
            onClick={onToggleExpand}
            aria-expanded={isExpanded}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-[#060f24] dark:hover:bg-[#0f1f44] border border-slate-200 dark:border-blue-500/30 text-slate-800 dark:text-slate-100 inline-flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0"
          >
            {isExpanded ? (
              <>
                <span>Recolher</span>
                <ChevronUp className="w-3.5 h-3.5 shrink-0" />
              </>
            ) : (
              <>
                <span>Inspecionar capas</span>
                <ChevronDown className="w-3.5 h-3.5 shrink-0" />
              </>
            )}
          </button>
        </div>
      </div>

      {isExpanded && (
        <div className="p-4 space-y-4">
          {/* Interactive Quality Filter & Framing Controls */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div
              role="tablist"
              aria-label="Filtrar capas por qualidade"
              className="inline-flex flex-wrap items-center gap-0.5 p-0.5 rounded-xl bg-slate-100 dark:bg-[#060f24] border border-slate-200/80 dark:border-blue-500/20"
            >
              {(
                [
                  { id: 'todos', label: 'Todas', count: summary.total },
                  { id: 'prontas', label: 'Prontas', count: prontasCount },
                  { id: 'atencao', label: 'Ajuste', count: summary.atencao },
                  { id: 'critica', label: 'Críticas', count: summary.critica },
                ] as const
              ).map((tab) => {
                const active = qualityFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    data-testid={`cover-quality-filter-${tab.id}`}
                    onClick={() => setQualityFilter(tab.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                      active
                        ? 'bg-white dark:bg-[#13254d] text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {tab.label} ({tab.count})
                  </button>
                );
              })}
            </div>

            {activeTruck && (
              <div className="flex flex-wrap items-center gap-1.5">
                <div
                  role="group"
                  aria-label="Modo de enquadramento"
                  className="inline-flex items-center gap-0.5 p-0.5 rounded-xl bg-slate-100 dark:bg-[#060f24] border border-slate-200/80 dark:border-blue-500/20"
                >
                  {(
                    [
                      { id: 'card-4-3', label: '4:3' },
                      { id: 'banner-16-9', label: '16:9' },
                      { id: 'original', label: 'Original' },
                    ] as const
                  ).map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      data-testid={`cover-frame-mode-${mode.id}`}
                      onClick={() => setFrameMode(mode.id)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                        frameMode === mode.id
                          ? 'bg-white dark:bg-[#13254d] text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setShowSafeGrid((prev) => !prev)}
                  aria-pressed={showSafeGrid}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold border inline-flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0 ${
                    showSafeGrid
                      ? 'bg-blue-50 dark:bg-blue-500/20 border-blue-300 dark:border-blue-400/40 text-[#1877f2] dark:text-[#38bdf8]'
                      : 'bg-slate-50 dark:bg-[#060f24] border-slate-200 dark:border-blue-500/25 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Grid3x3 className="w-3.5 h-3.5 shrink-0" />
                  <span>Grade</span>
                </button>
              </div>
            )}
          </div>

          {filteredTrucks.length === 0 ? (
            <div className="py-8 text-center space-y-2 border-t border-slate-200/70 dark:border-blue-500/15">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Nenhuma capa neste filtro de qualidade
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Selecione "Todas" para voltar à visualização completa dos seus anúncios.
              </p>
              <button
                type="button"
                onClick={() => setQualityFilter('todos')}
                className="mt-1 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-[#1877f2] hover:bg-[#0f5fc8] text-white transition cursor-pointer"
              >
                Mostrar todas as capas
              </button>
            </div>
          ) : (
            activeTruck && (
              <>
                {/* Main 2-column Inspection Stage */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                  {/* Left: Visual Crop & Gallery Preview */}
                  <div className="lg:col-span-7 space-y-2.5">
                    <div className="relative w-full rounded-xl overflow-hidden bg-slate-900 dark:bg-[#040916] border border-slate-200 dark:border-blue-500/25">
                      <div
                        className={`relative w-full overflow-hidden ${
                          frameMode === 'card-4-3'
                            ? 'aspect-4/3'
                            : frameMode === 'banner-16-9'
                            ? 'aspect-video'
                            : 'min-h-[240px] max-h-[380px] flex items-center justify-center'
                        }`}
                      >
                        {activePreviewImage?.image_url && !previewImgError ? (
                          <img
                            src={activePreviewImage.image_url}
                            alt={`Pré-visualização da capa de ${activeTruck.titulo}`}
                            referrerPolicy="no-referrer"
                            onError={() => setPreviewImgError(true)}
                            className={
                              frameMode === 'original'
                                ? 'w-full h-full max-h-[380px] object-contain'
                                : 'w-full h-full object-cover'
                            }
                          />
                        ) : (
                          <div className="w-full h-full min-h-[240px] flex flex-col items-center justify-center gap-1.5 p-5 text-center bg-slate-100 dark:bg-[#060f24]">
                            <ImageOff className="w-7 h-7 text-slate-400" />
                            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                              Imagem de capa indisponível
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs">
                              Envie uma foto horizontal nítida em "Editar fotos" para melhorar a visibilidade na vitrine.
                            </p>
                          </div>
                        )}

                        {/* Optional Rule-of-Thirds & Safe Framing Overlay */}
                        {showSafeGrid && activePreviewImage?.image_url && !previewImgError && (
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0"
                          >
                            <div className="absolute inset-y-0 left-1/3 w-px bg-white/30" />
                            <div className="absolute inset-y-0 left-2/3 w-px bg-white/30" />
                            <div className="absolute inset-x-0 top-1/3 h-px bg-white/30" />
                            <div className="absolute inset-x-0 top-2/3 h-px bg-white/30" />
                            <div className="absolute inset-2.5 border border-dashed border-white/45 rounded-lg" />
                          </div>
                        )}

                        {/* Compact bottom scrim with truck title & real dimensions */}
                        {activePreviewImage?.image_url && !previewImgError && (
                          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-3 pt-6 pb-2.5 flex items-end justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-white truncate">
                                {activeTruck.titulo}
                              </p>
                              <p className="text-[11px] text-slate-200 tabular-nums">
                                {isPreviewingAlternatePhoto
                                  ? 'Foto alternativa da galeria'
                                  : 'Capa atual'}
                                {previewImageReport && previewImageReport.width > 0
                                  ? ` · ${previewImageReport.width} × ${previewImageReport.height} px · ${previewImageReport.aspectLabel}`
                                  : ''}
                              </p>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Compact Gallery Switcher inside Preview */}
                    {activeTruck.imagens && activeTruck.imagens.length > 1 && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                          <span className="font-semibold">
                            Galeria ({activeTruck.imagens.length}) — clique para testar como capa
                          </span>
                          {isPreviewingAlternatePhoto && activePreviewImage && (
                            <button
                              type="button"
                              data-testid="cover-quality-promote-btn"
                              onClick={() => onPromoteCover(activeTruck, activePreviewImage.id)}
                              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#1877f2] hover:bg-[#0f5fc8] text-white inline-flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <Star className="w-3 h-3 shrink-0" />
                              <span>Definir capa</span>
                            </button>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                          {activeTruck.imagens.map((img, index) => {
                            const selected = activePreviewImage?.id === img.id;
                            return (
                              <button
                                key={img.id}
                                type="button"
                                onClick={() => {
                                  setPreviewImageId(img.id);
                                  setPreviewImgError(false);
                                }}
                                aria-label={
                                  index === 0
                                    ? `Foto de capa atual de ${activeTruck.titulo}`
                                    : `Testar foto ${index + 1} como capa`
                                }
                                className={`relative w-14 h-10 rounded-lg overflow-hidden border-2 shrink-0 transition cursor-pointer ${
                                  selected
                                    ? 'border-[#1877f2] dark:border-[#38bdf8]'
                                    : 'border-transparent opacity-75 hover:opacity-100'
                                }`}
                              >
                                <img
                                  src={img.image_url}
                                  alt={`Miniatura ${index + 1}`}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                                {index === 0 && (
                                  <span className="absolute inset-x-0 bottom-0 bg-black/75 text-white text-[9px] font-semibold text-center leading-tight py-0.5">
                                    Capa
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Right: Real Measured Diagnostics & Actions */}
                  <div className="lg:col-span-5 space-y-3.5">
                    {!previewImageReport ? (
                      <div className="space-y-2.5 animate-pulse">
                        <div className="h-5 w-36 rounded-lg bg-slate-200 dark:bg-slate-800" />
                        <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800" />
                        <div className="space-y-2 pt-1">
                          <div className="h-10 w-full rounded-lg bg-slate-100 dark:bg-slate-800/60" />
                          <div className="h-10 w-full rounded-lg bg-slate-100 dark:bg-slate-800/60" />
                          <div className="h-10 w-full rounded-lg bg-slate-100 dark:bg-slate-800/60" />
                        </div>
                      </div>
                    ) : (
                      <>
                        {/* Overall Status Header */}
                        <div className="space-y-2 pb-3 border-b border-slate-200/80 dark:border-blue-500/20">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <ActiveStatusIcon
                                className={`w-4 h-4 shrink-0 ${activeTone?.text || ''}`}
                              />
                              <span
                                data-testid="cover-quality-level-label"
                                className={`text-sm font-bold truncate ${activeTone?.text || ''}`}
                              >
                                {previewImageReport.levelLabel}
                              </span>
                            </div>
                            <span
                              data-testid="cover-quality-score"
                              className="text-sm font-mono font-bold text-slate-900 dark:text-white tabular-nums shrink-0"
                            >
                              {previewImageReport.score}/100
                            </span>
                          </div>

                          <div
                            className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-[#060f24] overflow-hidden"
                            role="progressbar"
                            aria-valuenow={previewImageReport.score}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-label="Índice técnico da foto de capa"
                          >
                            <div
                              className={`h-full rounded-full transition-all ${activeTone?.bar || 'bg-[#1877f2]'}`}
                              style={{ width: `${Math.max(4, previewImageReport.score)}%` }}
                            />
                          </div>

                          <p className="text-[11px] text-slate-600 dark:text-slate-300 tabular-nums leading-snug">
                            {previewImageReport.width > 0
                              ? `${previewImageReport.width} × ${previewImageReport.height} px · ${previewImageReport.aspectLabel} (${previewImageReport.orientation})`
                              : 'Dimensões indisponíveis'}
                            {!previewImageReport.pixelAnalysisAvailable &&
                            !previewImageReport.loadFailed
                              ? ' · Luz e foco não mensuráveis em domínio externo'
                              : ''}
                          </p>
                        </div>

                        {/* Criteria List (tight hairline dividers) */}
                        <dl className="divide-y divide-slate-200/70 dark:divide-blue-500/15">
                          {previewImageReport.checks.map((check) => {
                            const tone = CHECK_TONE[check.status];
                            const CheckIcon = tone.Icon;
                            return (
                              <div key={check.id} className="py-2 first:pt-0 last:pb-0 space-y-0.5">
                                <div className="flex items-center justify-between gap-2">
                                  <dt className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5 min-w-0">
                                    <CheckIcon className={`w-3.5 h-3.5 shrink-0 ${tone.text}`} />
                                    <span className="truncate">{check.label}</span>
                                  </dt>
                                  <dd className="text-[11px] font-mono text-slate-700 dark:text-slate-200 tabular-nums text-right shrink-0">
                                    {check.measuredValue}
                                  </dd>
                                </div>
                                <p className="text-[11px] text-slate-600 dark:text-slate-400 pl-5 leading-snug">
                                  {check.detail}
                                </p>
                              </div>
                            );
                          })}
                        </dl>

                        {/* Actionable Recommendations */}
                        {previewImageReport.recommendations.length > 0 && (
                          <div className="pt-2.5 border-t border-slate-200/80 dark:border-blue-500/20 space-y-1">
                            <p className="text-xs font-semibold text-slate-900 dark:text-white">
                              Ajustes recomendados
                            </p>
                            <ul className="space-y-0.5 text-[11px] leading-snug text-slate-600 dark:text-slate-300 list-disc pl-4">
                              {previewImageReport.recommendations.map((rec) => (
                                <li key={rec}>{rec}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {/* Primary Actions */}
                        <div className="pt-1 flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onEditTruck(activeTruck)}
                            className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#1877f2] hover:bg-[#0f5fc8] text-white inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <Edit3 className="w-3.5 h-3.5 shrink-0" />
                            <span>Editar fotos</span>
                          </button>

                          {isPreviewingAlternatePhoto && activePreviewImage && (
                            <button
                              type="button"
                              onClick={() => onPromoteCover(activeTruck, activePreviewImage.id)}
                              className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <Star className="w-3.5 h-3.5 shrink-0" />
                              <span>Usar como capa</span>
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* Compact Filmstrip Selector for All Filtered Listings */}
                {filteredTrucks.length > 1 && (
                  <div className="pt-3 border-t border-slate-200/80 dark:border-blue-500/20 space-y-2">
                    <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
                      <span className="font-semibold">
                        Anúncios para inspecionar ({filteredTrucks.length})
                      </span>
                    </div>
                    <div className="flex items-stretch gap-2 overflow-x-auto pb-0.5">
                      {filteredTrucks.map((truck) => {
                        const coverUrl = truck.imagens?.[0]?.image_url;
                        const rep = reportsByTruckId.get(truck.id);
                        const isSelected = activeTruck.id === truck.id;
                        const tone = rep ? LEVEL_TONE[rep.level] : null;
                        const Icon = tone?.Icon || Camera;

                        return (
                          <button
                            key={truck.id}
                            type="button"
                            data-testid={`cover-filmstrip-item-${truck.id}`}
                            onClick={() => onSelectTruck(truck.id)}
                            className={`w-36 shrink-0 text-left rounded-xl overflow-hidden border transition cursor-pointer bg-slate-50 dark:bg-[#060f24] ${
                              isSelected
                                ? 'border-[#1877f2] dark:border-[#38bdf8] ring-1 ring-[#1877f2]/40'
                                : 'border-slate-200 dark:border-blue-500/20 hover:border-slate-300 dark:hover:border-blue-400/40'
                            }`}
                          >
                            <div className="aspect-4/3 w-full bg-slate-200 dark:bg-slate-900 overflow-hidden">
                              {coverUrl ? (
                                <img
                                  src={coverUrl}
                                  alt={truck.titulo}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center">
                                  <ImageOff className="w-4 h-4 text-slate-400" />
                                </div>
                              )}
                            </div>
                            <div className="p-2 space-y-0.5">
                              <p className="text-[11px] font-semibold text-slate-900 dark:text-white truncate leading-tight">
                                {truck.titulo}
                              </p>
                              <div className="flex items-center justify-between gap-1 text-[10px] tabular-nums">
                                <span
                                  className={`inline-flex items-center gap-1 font-medium truncate ${
                                    tone?.text || 'text-slate-500 dark:text-slate-400'
                                  }`}
                                >
                                  <Icon className="w-3 h-3 shrink-0" />
                                  <span className="truncate">
                                    {rep ? rep.levelLabel : 'Analisando…'}
                                  </span>
                                </span>
                                {rep && (
                                  <span className="font-mono font-semibold text-slate-700 dark:text-slate-300 shrink-0">
                                    {rep.score}
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            )
          )}
        </div>
      )}
    </section>
  );
};
