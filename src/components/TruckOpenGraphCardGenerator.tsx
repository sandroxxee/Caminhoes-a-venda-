import React, { useEffect, useMemo, useState } from 'react';
import {
  Download,
  Copy,
  Check,
  Image as ImageIcon,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Code2,
  Layers,
  Megaphone,
  QrCode,
  RefreshCw,
} from 'lucide-react';
import type { TruckItem } from '../types';
import {
  OG_CARD_WIDTH,
  OG_CARD_HEIGHT,
  OG_CARD_TEMPLATES,
  OpenGraphTemplateId,
  buildOpenGraphCardFilename,
  buildTruckOpenGraphMeta,
  formatOpenGraphMetaHtml,
  renderTruckOpenGraphCard,
} from '../utils/openGraphCard';
import { formatBRL } from '../utils/massBroadcast';

export interface TruckOpenGraphCardGeneratorProps {
  trucks: TruckItem[];
  sitePhone?: string;
  siteName?: string;
  embedded?: boolean;
  onNotify?: (message: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
  onRegisterBatchCampaign?: (summary: { count: number; message: string }) => void;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1200);
}

export const TruckOpenGraphCardGenerator: React.FC<TruckOpenGraphCardGeneratorProps> = ({
  trucks,
  sitePhone = '(11) 4002-8922',
  siteName = 'Caminhões à Venda',
  embedded = false,
  onNotify,
  onRegisterBatchCampaign,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [template, setTemplate] = useState<OpenGraphTemplateId>('estilo-premium');
  const [includeQrCode, setIncludeQrCode] = useState(true);
  const [customTagline, setCustomTagline] = useState('');
  const [showMetaCode, setShowMetaCode] = useState(false);

  const [previewDataUrl, setPreviewDataUrl] = useState<string>('');
  const [previewBlob, setPreviewBlob] = useState<Blob | null>(null);
  const [isRendering, setIsRendering] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number } | null>(
    null
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const originUrl =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : 'https://caminhoesavenda.com';

  // Keep activeIndex safely in bounds when selection changes
  useEffect(() => {
    if (activeIndex >= trucks.length) {
      setActiveIndex(0);
    }
  }, [trucks.length, activeIndex]);

  const activeTruck = trucks[activeIndex] || null;

  // Render live 1200x630 Open Graph preview whenever truck or visual options change
  useEffect(() => {
    if (!activeTruck) {
      setPreviewDataUrl('');
      setPreviewBlob(null);
      return;
    }

    let cancelled = false;
    setIsRendering(true);

    renderTruckOpenGraphCard(activeTruck, {
      template,
      sitePhone,
      siteName,
      baseUrl: originUrl,
      includeQrCode,
      customTagline,
    })
      .then((result) => {
        if (!cancelled) {
          setPreviewDataUrl(result.dataUrl);
          setPreviewBlob(result.blob);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPreviewDataUrl('');
          setPreviewBlob(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsRendering(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeTruck, template, sitePhone, siteName, originUrl, includeQrCode, customTagline]);

  const ogMeta = useMemo(() => {
    if (!activeTruck) return null;
    return buildTruckOpenGraphMeta(activeTruck, {
      baseUrl: originUrl,
      siteName,
    });
  }, [activeTruck, originUrl, siteName]);

  const ogMetaHtml = useMemo(
    () => (ogMeta ? formatOpenGraphMetaHtml(ogMeta) : ''),
    [ogMeta]
  );

  const handleDownloadActive = () => {
    if (!activeTruck || !previewBlob) {
      onNotify?.('Aguarde a geração do cartão Open Graph para baixar.', 'warning');
      return;
    }
    const filename = buildOpenGraphCardFilename(activeTruck, template, 'png');
    downloadBlob(previewBlob, filename);
    onNotify?.(`Cartão Open Graph ${OG_CARD_WIDTH}×${OG_CARD_HEIGHT} baixado (${filename})!`, 'success');
  };

  const handleCopyImage = async () => {
    if (!previewBlob) {
      onNotify?.('Aguarde a geração do cartão para copiar a imagem.', 'warning');
      return;
    }
    try {
      if (
        typeof navigator !== 'undefined' &&
        navigator.clipboard &&
        typeof ClipboardItem !== 'undefined'
      ) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': previewBlob })]);
        setCopiedKey('image');
        onNotify?.('Imagem 1200×630 copiada — cole direto no WhatsApp, Telegram ou LinkedIn!', 'success');
        window.setTimeout(() => setCopiedKey((prev) => (prev === 'image' ? null : prev)), 2200);
        return;
      }
      onNotify?.('Seu navegador não permite copiar imagem PNG diretamente. Use "Baixar PNG".', 'warning');
    } catch {
      onNotify?.('Não foi possível copiar a imagem automaticamente. Use "Baixar PNG".', 'warning');
    }
  };

  const handleDownloadBatchAll = async () => {
    if (trucks.length === 0 || batchProgress) return;
    setBatchProgress({ current: 0, total: trucks.length });

    let successCount = 0;
    try {
      for (let i = 0; i < trucks.length; i++) {
        const item = trucks[i];
        setBatchProgress({ current: i + 1, total: trucks.length });
        const rendered = await renderTruckOpenGraphCard(item, {
          template,
          sitePhone,
          siteName,
          baseUrl: originUrl,
          includeQrCode,
          customTagline,
        });
        const filename = buildOpenGraphCardFilename(item, template, 'png');
        downloadBlob(rendered.blob, filename);
        successCount += 1;
        // Brief pacing so browser allows consecutive downloads cleanly
        if (i < trucks.length - 1) {
          await new Promise((resolve) => window.setTimeout(resolve, 260));
        }
      }
      onNotify?.(
        `${successCount} cartão(ões) Open Graph (1200×630) exportado(s) em lote!`,
        'success'
      );
    } catch {
      onNotify?.('Erro ao exportar lote de cartões Open Graph.', 'error');
    } finally {
      setBatchProgress(null);
    }
  };

  const handleCopyMetaHtml = async () => {
    if (!ogMetaHtml) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(ogMetaHtml);
      }
      setCopiedKey('meta');
      onNotify?.('Meta tags Open Graph + JSON-LD copiadas!', 'success');
      window.setTimeout(() => setCopiedKey((prev) => (prev === 'meta' ? null : prev)), 2000);
    } catch {
      onNotify?.('Não foi possível copiar o código automaticamente.', 'warning');
    }
  };

  if (trucks.length === 0 || !activeTruck) {
    return (
      <div
        data-testid="og-card-empty"
        className="py-10 text-center text-xs text-slate-600 dark:text-slate-300 border border-dashed border-slate-300 dark:border-blue-500/25 rounded-2xl"
      >
        Selecione ao menos um caminhão no catálogo para gerar cartões Open Graph ({OG_CARD_WIDTH}×
        {OG_CARD_HEIGHT}px).
      </div>
    );
  }

  return (
    <div
      data-testid="truck-og-generator"
      className={
        embedded
          ? 'space-y-4'
          : 'bg-white dark:bg-[#0b162f] rounded-3xl border border-slate-200 dark:border-blue-500/25 shadow-sm dark:shadow-none p-5 sm:p-6 space-y-5'
      }
    >
      {/* Visual Style Selector (Seletor de Estilo) */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-extrabold text-slate-900 dark:text-white">
            Seletor de Estilo do Cartão ({OG_CARD_WIDTH}×{OG_CARD_HEIGHT} · 1.91:1)
          </span>
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Escolha como o caminhão será exibido nas redes sociais
          </span>
        </div>

        <div
          role="group"
          aria-label="Seletor de estilo do cartão Open Graph"
          data-testid="og-style-selector"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5"
        >
          {OG_CARD_TEMPLATES.map((tpl) => {
            const selected = template === tpl.id;
            const swatchClasses =
              tpl.id === 'estilo-premium'
                ? {
                    card: 'bg-[#060d1f] border-amber-400/50',
                    bar: 'bg-[#facc15]',
                    sub: 'bg-slate-600/80',
                  }
                : tpl.id === 'oferta-do-dia'
                  ? {
                      card: 'bg-[#0f1d3d] border-emerald-400/60',
                      bar: 'bg-[#22c55e]',
                      sub: 'bg-[#facc15]',
                    }
                  : tpl.id === 'estilo-minimalista'
                    ? {
                        card: 'bg-slate-100 border-slate-300',
                        bar: 'bg-[#1877f2]',
                        sub: 'bg-slate-400',
                      }
                    : {
                        card: 'bg-[#091124] border-sky-400/50',
                        bar: 'bg-[#38bdf8]',
                        sub: 'bg-white/60',
                      };

            return (
              <button
                key={tpl.id}
                type="button"
                data-testid={`og-template-${tpl.id}`}
                aria-pressed={selected}
                onClick={() => setTemplate(tpl.id)}
                className={`text-left p-3 rounded-xl border transition cursor-pointer flex flex-col gap-2 ${
                  selected
                    ? 'bg-blue-50 dark:bg-[#1877f2]/20 border-blue-600 dark:border-[#38bdf8] ring-1 ring-blue-500/30 dark:ring-[#38bdf8]/40'
                    : 'bg-slate-50 dark:bg-[#060f24] border-slate-200 dark:border-blue-500/25 hover:border-blue-400 dark:hover:border-blue-400/55 hover:bg-slate-100 dark:hover:bg-white/5'
                }`}
              >
                <div className="flex items-center justify-between gap-2 w-full">
                  <div
                    aria-hidden="true"
                    className={`w-11 h-6 rounded-md border p-1 flex flex-col justify-between shrink-0 ${swatchClasses.card}`}
                  >
                    <span className={`block h-1 w-6 rounded-xs ${swatchClasses.bar}`} />
                    <span className={`block h-1 w-4 rounded-xs ${swatchClasses.sub}`} />
                  </div>
                  {selected && (
                    <span className="w-5 h-5 rounded-full bg-blue-600 dark:bg-[#38bdf8] text-white dark:text-[#040916] flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 stroke-[3]" />
                    </span>
                  )}
                </div>
                <div className="space-y-0.5 min-w-0">
                  <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">{tpl.label}</div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug line-clamp-2">
                    {tpl.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Secondary Controls Row: Optional Tagline + QR Code Toggle */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
        <div className="lg:col-span-9 space-y-1.5">
          <label htmlFor="og-custom-tagline" className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
            Selo Editorial (opcional)
          </label>
          <input
            id="og-custom-tagline"
            type="text"
            maxLength={44}
            value={customTagline}
            onChange={(e) => setCustomTagline(e.target.value)}
            placeholder="Ex.: Feirão da Semana · Entrega Imediata"
            className="w-full bg-slate-50 dark:bg-[#060f24] border border-slate-300 dark:border-blue-500/30 rounded-xl px-3.5 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-blue-600 dark:focus:border-[#38bdf8]"
          />
        </div>

        <div className="lg:col-span-3">
          <button
            type="button"
            data-testid="og-toggle-qr-btn"
            aria-pressed={includeQrCode}
            onClick={() => setIncludeQrCode((v) => !v)}
            className={`w-full py-2 px-3 rounded-xl text-xs font-bold border inline-flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
              includeQrCode
                ? 'bg-emerald-50 dark:bg-emerald-600/20 border-emerald-400 dark:border-emerald-400/60 text-emerald-800 dark:text-emerald-200'
                : 'bg-slate-50 dark:bg-[#060f24] border-slate-300 dark:border-blue-500/25 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <QrCode className="w-3.5 h-3.5 shrink-0" />
            <span>{includeQrCode ? 'QR Code Ativo' : 'Sem QR Code'}</span>
          </button>
        </div>
      </div>

      {/* Live 1200x630 Open Graph Canvas Preview */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="text-slate-800 dark:text-slate-200 font-bold truncate">
            {activeTruck.titulo}{' '}
            <span className="text-slate-500 dark:text-slate-400 font-medium tabular-nums">
              · {activeTruck.ano_fabricacao}/{activeTruck.ano_modelo} ·{' '}
              <span className="text-emerald-700 dark:text-[#4ade80] font-bold">{formatBRL(activeTruck.preco)}</span>
            </span>
          </div>
          {trucks.length > 1 && (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                aria-label="Caminhão anterior"
                onClick={() =>
                  setActiveIndex((prev) => (prev - 1 + trucks.length) % trucks.length)
                }
                className="p-1.5 rounded-lg bg-slate-100 dark:bg-[#060f24] border border-slate-300 dark:border-blue-500/25 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/10 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 tabular-nums px-1">
                {activeIndex + 1} / {trucks.length}
              </span>
              <button
                type="button"
                aria-label="Próximo caminhão"
                onClick={() => setActiveIndex((prev) => (prev + 1) % trucks.length)}
                className="p-1.5 rounded-lg bg-slate-100 dark:bg-[#060f24] border border-slate-300 dark:border-blue-500/25 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/10 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        <div className="relative w-full aspect-[1200/630] rounded-2xl overflow-hidden bg-[#040916] border border-slate-300 dark:border-blue-500/30">
          {previewDataUrl ? (
            <img
              src={previewDataUrl}
              alt={`Cartão Open Graph 1200x630 de ${activeTruck.titulo}`}
              data-testid="og-card-preview-img"
              className="w-full h-full object-contain block"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center gap-2 text-xs text-slate-400">
              <ImageIcon className="w-4 h-4" />
              <span>Montando cartão Open Graph {OG_CARD_WIDTH}×{OG_CARD_HEIGHT}...</span>
            </div>
          )}
          {isRendering && (
            <div className="absolute inset-0 bg-[#040916]/60 flex items-center justify-center">
              <div className="inline-flex items-center gap-2 bg-[#0b162f] border border-blue-500/30 px-3.5 py-2 rounded-xl text-xs font-bold text-white">
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#38bdf8]" />
                <span>Atualizando cartão...</span>
              </div>
            </div>
          )}
        </div>

        {/* Multi-Truck Quick Switcher Strip (for Mass Distribution) */}
        {trucks.length > 1 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {trucks.map((item, idx) => {
              const selected = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer whitespace-nowrap shrink-0 ${
                    selected
                      ? 'bg-blue-50 dark:bg-[#1877f2]/25 border-blue-600 dark:border-[#38bdf8] text-blue-800 dark:text-white'
                      : 'bg-slate-50 dark:bg-[#060f24] border-slate-200 dark:border-blue-500/20 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {idx + 1}. {item.titulo}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Primary Action Bar */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          data-testid="og-download-single-btn"
          onClick={handleDownloadActive}
          disabled={!previewBlob || isRendering}
          className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white px-5 py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-2 transition cursor-pointer whitespace-nowrap"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>Baixar PNG (1200×630)</span>
        </button>

        {trucks.length > 1 && (
          <button
            type="button"
            data-testid="og-download-batch-btn"
            onClick={() => void handleDownloadBatchAll()}
            disabled={Boolean(batchProgress)}
            className="bg-[#1877f2] hover:bg-[#0f5fc8] disabled:opacity-50 text-white px-4 py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
          >
            {batchProgress ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                <span className="tabular-nums">
                  Baixando {batchProgress.current}/{batchProgress.total}...
                </span>
              </>
            ) : (
              <>
                <Layers className="w-4 h-4 shrink-0" />
                <span>Baixar Todos em Lote ({trucks.length})</span>
              </>
            )}
          </button>
        )}

        <button
          type="button"
          onClick={() => void handleCopyImage()}
          disabled={!previewBlob || isRendering}
          className="bg-white dark:bg-[#060f24] hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-50 border border-slate-300 dark:border-blue-500/35 text-slate-900 dark:text-white px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
        >
          {copiedKey === 'image' ? (
            <Check className="w-4 h-4 text-emerald-600 dark:text-[#4ade80]" />
          ) : (
            <Copy className="w-4 h-4" />
          )}
          <span>Copiar Imagem</span>
        </button>

        {onRegisterBatchCampaign && (
          <button
            type="button"
            onClick={() =>
              onRegisterBatchCampaign({
                count: trucks.length,
                message: `Cartões Open Graph 1200×630 (${template}) gerados para ${trucks.length} anúncio(s): ${trucks
                  .slice(0, 3)
                  .map((t) => t.titulo)
                  .join(', ')}`,
              })
            }
            className="bg-white dark:bg-[#060f24] hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/35 text-slate-700 dark:text-slate-200 px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
          >
            <Megaphone className="w-4 h-4 shrink-0" />
            <span>Registrar no Histórico</span>
          </button>
        )}
      </div>

      {/* Collapsible Open Graph & Schema.org Meta Tags Snippet */}
      <div className="border-t border-slate-200 dark:border-blue-900/60 pt-3">
        <button
          type="button"
          onClick={() => setShowMetaCode((v) => !v)}
          aria-expanded={showMetaCode}
          className="w-full flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer py-1"
        >
          <span className="inline-flex items-center gap-1.5">
            <Code2 className="w-3.5 h-3.5 text-blue-600 dark:text-[#38bdf8]" />
            <span>Meta Tags Open Graph, Twitter Card e JSON-LD deste veículo</span>
          </span>
          <ChevronDown
            className={`w-4 h-4 text-slate-500 dark:text-slate-400 transition-transform ${
              showMetaCode ? 'rotate-180' : ''
            }`}
          />
        </button>

        {showMetaCode && (
          <div className="mt-2.5 space-y-2">
            <pre className="bg-slate-900 dark:bg-[#040916] border border-slate-700 dark:border-blue-500/25 rounded-xl p-3.5 text-[11px] text-slate-200 font-mono overflow-x-auto max-h-56 leading-relaxed">
              {ogMetaHtml}
            </pre>
            <button
              type="button"
              onClick={() => void handleCopyMetaHtml()}
              className="px-3.5 py-2 rounded-lg bg-white dark:bg-[#060f24] hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/30 text-xs font-bold text-slate-800 dark:text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copiedKey === 'meta' ? (
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-[#4ade80]" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>Copiar Meta Tags OG + JSON-LD</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
