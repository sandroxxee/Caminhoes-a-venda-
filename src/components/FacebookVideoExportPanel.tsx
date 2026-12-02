import React, { useState, useRef, useEffect } from 'react';
import {
  FACEBOOK_EXPORT_PROFILES,
  FacebookExportFormat,
  FacebookCropMode,
  getFacebookExportChecklist,
  buildFacebookExportFilename,
} from '../utils/facebookVideoExport';
import { BlobUrlRegistry } from '../utils/videoMemoryCache';
import { getServerAuthHeaders } from '../services/authService';
import {
  createVideoTraceId,
  classifyVideoTransportError,
  logVideoStage,
} from '../utils/videoDebugLogger';
import {
  Facebook,
  Download,
  RefreshCw,
  Upload,
  CheckCircle2,
  AlertTriangle,
  Crop,
  Maximize2,
  FileVideo,
  ChevronDown,
  X,
} from 'lucide-react';

export interface ActiveStudioClipSummary {
  id: string;
  videoUrl: string;
  aspectRatio: string;
  resolutionLabel: string;
  duration: string;
  extension: 'mp4' | 'webm';
}

export interface FacebookExportResult {
  videoUrl: string;
  filename: string;
  format: FacebookExportFormat;
  cropMode: FacebookCropMode;
  dims: string;
  bitrateKbps: number;
  fps: number;
  durationSec: number;
  codec: string;
  brand: string;
  dar: string;
  hasAudio: boolean;
  sizeBytes: number;
  title: string;
}

interface FacebookVideoExportPanelProps {
  activeClip: ActiveStudioClipSummary | null;
  defaultTitle: string;
  defaultComment: string;
  cacheResetToken?: number;
  embedded?: boolean;
  onRegisterBlobUrl?: (url: string) => void;
  onExportSuccess?: (result: FacebookExportResult) => void;
  onNotify?: (message: string, type: 'success' | 'error' | 'info' | 'warning') => void;
}

function parseDurationHint(durationLabel: string | undefined): number | undefined {
  if (!durationLabel) return undefined;
  const match = durationLabel.match(/(\d+(?:\.\d+)?)/);
  if (!match) return undefined;
  const num = Number(match[1]);
  return Number.isFinite(num) && num >= 2 && num <= 180 ? num : undefined;
}

export const FacebookVideoExportPanel: React.FC<FacebookVideoExportPanelProps> = ({
  activeClip,
  defaultTitle,
  defaultComment,
  cacheResetToken = 0,
  embedded = false,
  onRegisterBlobUrl,
  onExportSuccess,
  onNotify,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const localRegistryRef = useRef<BlobUrlRegistry>(new BlobUrlRegistry());

  const [format, setFormat] = useState<FacebookExportFormat>('4:5');
  const [cropMode, setCropMode] = useState<FacebookCropMode>('blur-fit');
  const [metaTitle, setMetaTitle] = useState<string>(defaultTitle || 'Anúncio Caminhões à Venda');
  const [metaComment, setMetaComment] = useState<string>(defaultComment || '');
  const [userEditedMeta, setUserEditedMeta] = useState<boolean>(false);
  const [showMetaOptions, setShowMetaOptions] = useState<boolean>(false);

  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [exportResult, setExportResult] = useState<FacebookExportResult | null>(null);

  useEffect(() => {
    if (!userEditedMeta) {
      setMetaTitle(defaultTitle || 'Anúncio Caminhões à Venda');
      setMetaComment(defaultComment || '');
    }
  }, [defaultTitle, defaultComment, userEditedMeta]);

  useEffect(() => {
    if (cacheResetToken > 0) {
      localRegistryRef.current.revokeAll();
      setExportResult(null);
      setUploadedFile(null);
      setErrorMsg(null);
    }
  }, [cacheResetToken]);

  useEffect(() => {
    return () => {
      localRegistryRef.current.revokeAll();
    };
  }, []);

  const profile = FACEBOOK_EXPORT_PROFILES[format];
  const checklist = getFacebookExportChecklist(format);
  const hasSource = Boolean(uploadedFile || activeClip);

  const handleLocalFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('video/') && !/\.(mp4|webm|mov|m4v|mkv)$/i.test(file.name)) {
      const msg = 'Selecione um arquivo de vídeo válido (MP4, WebM ou MOV).';
      setErrorMsg(msg);
      onNotify?.(msg, 'warning');
      return;
    }

    if (file.size > 78 * 1024 * 1024) {
      const msg = 'O vídeo ultrapassa o limite de 78 MB para otimização direta.';
      setErrorMsg(msg);
      onNotify?.(msg, 'warning');
      return;
    }

    setUploadedFile(file);
    setErrorMsg(null);
    onNotify?.(`Vídeo "${file.name}" pronto para exportação Facebook.`, 'info');
  };

  const handleExportFacebook = async () => {
    if (isExporting) return;

    if (!uploadedFile && !activeClip) {
      const msg =
        'Gere um vídeo no estúdio ou carregue um arquivo de vídeo do seu dispositivo para exportar para o Facebook.';
      setErrorMsg(msg);
      onNotify?.(msg, 'warning');
      return;
    }

    setErrorMsg(null);
    setIsExporting(true);
    const traceId = createVideoTraceId('fb-exp');
    const startedAt = performance.now();
    const timeoutMs = 110_000;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);

    try {
      let sourceBlob: Blob;
      let durationHint: number | undefined;

      if (uploadedFile) {
        sourceBlob = uploadedFile;
      } else if (activeClip) {
        const srcResp = await fetch(activeClip.videoUrl);
        if (!srcResp.ok) {
          throw new Error('Não foi possível ler o vídeo ativo do estúdio.');
        }
        sourceBlob = await srcResp.blob();
        durationHint = parseDurationHint(activeClip.duration);
      } else {
        throw new Error('Nenhum vídeo selecionado.');
      }

      logVideoStage('fb-export', traceId, 'export:upload-start', {
        format,
        cropMode,
        sourceKind: uploadedFile ? 'file-upload' : 'active-clip',
        bufferBytes: sourceBlob.size,
        bufferMB: Number((sourceBlob.size / (1024 * 1024)).toFixed(2)),
        durationHint,
        timeoutMs,
      });

      const params = new URLSearchParams({
        format,
        cropMode,
        title: metaTitle.trim() || defaultTitle || 'Anúncio Caminhões à Venda',
        comment:
          metaComment.trim() ||
          defaultComment ||
          `Vídeo otimizado para Facebook ${format} · Caminhões à Venda`,
      });
      if (durationHint) {
        params.set('duration', String(durationHint));
      }

      const response = await fetch(`/api/video/export-facebook?${params.toString()}`, {
        method: 'POST',
        headers: {
          ...getServerAuthHeaders(),
          'Content-Type': 'application/octet-stream',
          'X-Video-Trace-Id': traceId,
        },
        body: sourceBlob,
        signal: controller.signal,
      });

      const elapsedMs = Math.round(performance.now() - startedAt);
      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        let errJson: any = null;
        try {
          errJson = errText ? JSON.parse(errText) : null;
        } catch {
          errJson = null;
        }
        const classified = classifyVideoTransportError(
          { message: errJson?.error || errText.slice(0, 240) },
          response.status
        );
        logVideoStage(
          'fb-export',
          traceId,
          'export:server-error',
          {
            httpStatus: response.status,
            elapsedMs,
            category: classified.category,
            isTimeout: classified.isTimeout,
            isPermissionError: classified.isPermissionError,
            serverError: errJson?.error || errText.slice(0, 240),
          },
          'error'
        );
        throw new Error(
          errJson?.error ||
            (response.status === 413
              ? 'O vídeo excedeu o limite máximo de 80 MB aceito para exportação.'
              : 'Falha ao otimizar o vídeo para o formato do Facebook.')
        );
      }

      const mp4Blob = await response.blob();
      if (mp4Blob.size < 1024) {
        throw new Error('O arquivo MP4 gerado está vazio. Tente novamente.');
      }

      const typedBlob = new Blob([mp4Blob], { type: 'video/mp4' });
      const objectUrl = URL.createObjectURL(typedBlob);
      if (onRegisterBlobUrl) {
        onRegisterBlobUrl(objectUrl);
      } else {
        localRegistryRef.current.register(objectUrl);
        localRegistryRef.current.retainOnly([objectUrl]);
      }

      const filename =
        response.headers.get('X-Facebook-Export-Filename') ||
        buildFacebookExportFilename(metaTitle || defaultTitle, format);
      const dims = response.headers.get('X-Facebook-Export-Dims') || `${profile.width}x${profile.height}`;
      const bitrateKbps = Number(
        response.headers.get('X-Facebook-Export-Bitrate-Kbps') || profile.targetBitrateKbps
      );
      const fps = Number(response.headers.get('X-Facebook-Export-Fps') || 30);
      const durationSec = Number(response.headers.get('X-Facebook-Export-Duration') || durationHint || 0);
      const codec = response.headers.get('X-Facebook-Export-Codec') || 'h264';
      const brand = response.headers.get('X-Facebook-Export-Brand') || 'mp42';
      const dar = response.headers.get('X-Facebook-Export-DAR') || format;
      const hasAudio = response.headers.get('X-Facebook-Export-Audio') === 'aac';

      const result: FacebookExportResult = {
        videoUrl: objectUrl,
        filename,
        format,
        cropMode,
        dims: dims.replace('x', '×'),
        bitrateKbps,
        fps,
        durationSec,
        codec,
        brand,
        dar,
        hasAudio,
        sizeBytes: typedBlob.size,
        title: metaTitle.trim() || defaultTitle || 'Anúncio Caminhões à Venda',
      };

      logVideoStage('fb-export', traceId, 'export:complete', {
        elapsedMs,
        outputBytes: typedBlob.size,
        dims: result.dims,
        bitrateKbps,
        fps,
        hasAudio,
      });

      setExportResult(result);
      onExportSuccess?.(result);
      onNotify?.(
        `MP4 Facebook ${format} (${result.dims}) pronto com metadados e bitrate otimizado!`,
        'success'
      );
    } catch (err: any) {
      const elapsedMs = Math.round(performance.now() - startedAt);
      const classified = classifyVideoTransportError(err);
      logVideoStage(
        'fb-export',
        traceId,
        'export:exception',
        {
          elapsedMs,
          category: classified.category,
          isTimeout: classified.isTimeout,
          isPermissionError: classified.isPermissionError,
          detail: classified.detail,
        },
        'error'
      );
      const msg = classified.isTimeout
        ? 'Tempo limite excedido ao processar o vídeo para o Facebook no servidor.'
        : err?.message || 'Não foi possível concluir a exportação otimizada para o Facebook.';
      setErrorMsg(msg);
      onNotify?.(msg, 'error');
    } finally {
      window.clearTimeout(timer);
      setIsExporting(false);
    }
  };

  return (
    <section
      aria-label="Exportação para Facebook"
      className={
        embedded
          ? 'space-y-3.5'
          : 'rounded-xl bg-white dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/25 shadow-sm dark:shadow-none p-4 sm:p-5 space-y-4'
      }
    >
      {/* Compact Source Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-blue-500/15 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <FileVideo className="w-4 h-4 text-[#1877F2] dark:text-[#60a5fa] shrink-0" />
          {uploadedFile ? (
            <span className="text-slate-700 dark:text-slate-200 font-semibold truncate">
              Arquivo: <strong className="text-slate-900 dark:text-white">{uploadedFile.name}</strong> (
              {(uploadedFile.size / (1024 * 1024)).toFixed(1)} MB)
            </span>
          ) : activeClip ? (
            <span className="text-slate-700 dark:text-slate-200 font-semibold truncate tabular-nums">
              Vídeo ativo:{' '}
              <strong className="text-slate-900 dark:text-white">
                {activeClip.resolutionLabel} · {activeClip.aspectRatio} · {activeClip.duration}
              </strong>
            </span>
          ) : (
            <span className="text-slate-500 dark:text-slate-400">
              Gere um vídeo no estúdio ou carregue um arquivo local para converter.
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {uploadedFile && (
            <button
              type="button"
              onClick={() => setUploadedFile(null)}
              className="text-[11px] font-bold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3 h-3" /> Usar estúdio
            </button>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept="video/mp4,video/webm,video/quicktime,video/*"
            onChange={handleLocalFileChange}
            className="hidden"
            aria-label="Carregar vídeo do dispositivo para exportar para Facebook"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="text-[11px] font-extrabold text-blue-700 dark:text-[#38bdf8] hover:text-blue-900 dark:hover:text-white inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            Carregar arquivo
          </button>
        </div>
      </div>

      {/* Format 4:5 / 1:1 + Enquadramento (Clean 2-Column Controls) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block">Formato Facebook</span>
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 dark:bg-[#050c1d] rounded-lg border border-slate-200 dark:border-blue-500/20">
            {(['4:5', '1:1'] as FacebookExportFormat[]).map((fmt) => {
              const p = FACEBOOK_EXPORT_PROFILES[fmt];
              const selected = format === fmt;
              return (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setFormat(fmt)}
                  aria-pressed={selected}
                  className={`py-2 px-2.5 rounded-md text-left transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#1877F2] text-white'
                      : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-white/5'
                  }`}
                >
                  <div className="text-xs font-black tabular-nums">
                    {fmt} · {fmt === '4:5' ? 'Feed' : 'Quadrado'}
                  </div>
                  <div className="text-[10px] opacity-85 tabular-nums">
                    {p.width}×{p.height} · {(p.targetBitrateKbps / 1000).toFixed(1)} Mbps
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block">Enquadramento</span>
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 dark:bg-[#050c1d] rounded-lg border border-slate-200 dark:border-blue-500/20">
            <button
              type="button"
              onClick={() => setCropMode('blur-fit')}
              aria-pressed={cropMode === 'blur-fit'}
              className={`py-2 px-2.5 rounded-md text-left transition-colors cursor-pointer ${
                cropMode === 'blur-fit'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-white/5'
              }`}
            >
              <div className="text-xs font-extrabold flex items-center gap-1">
                <Maximize2 className="w-3 h-3 shrink-0" /> Completo
              </div>
              <div className="text-[10px] opacity-85">Sem cortar textos</div>
            </button>

            <button
              type="button"
              onClick={() => setCropMode('smart-crop')}
              aria-pressed={cropMode === 'smart-crop'}
              className={`py-2 px-2.5 rounded-md text-left transition-colors cursor-pointer ${
                cropMode === 'smart-crop'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-white/5'
              }`}
            >
              <div className="text-xs font-extrabold flex items-center gap-1">
                <Crop className="w-3 h-3 shrink-0" /> Tela Cheia
              </div>
              <div className="text-[10px] opacity-85">Recorte central</div>
            </button>
          </div>
        </div>
      </div>

      {/* Collapsible MP4 Metadata & Technical Specs */}
      <div className="border-t border-slate-200 dark:border-blue-500/15 pt-2.5">
        <button
          type="button"
          onClick={() => setShowMetaOptions((prev) => !prev)}
          aria-expanded={showMetaOptions}
          className="w-full flex items-center justify-between text-[11.5px] font-bold text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer py-1"
        >
          <span>Metadados MP4 e especificações técnicas (automático)</span>
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-500 dark:text-slate-400 transition-transform ${
              showMetaOptions ? 'rotate-180' : ''
            }`}
          />
        </button>

        {showMetaOptions && (
          <div className="pt-2.5 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="fb-export-title"
                  className="text-[10.5px] font-bold text-slate-600 dark:text-slate-400 block mb-1"
                >
                  Título gravado no MP4
                </label>
                <input
                  id="fb-export-title"
                  type="text"
                  maxLength={110}
                  value={metaTitle}
                  onChange={(e) => {
                    setUserEditedMeta(true);
                    setMetaTitle(e.target.value);
                  }}
                  placeholder="Ex.: Mercedes-Benz Actros 2651 2023"
                  className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/25 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-blue-600 dark:focus:border-[#60a5fa]"
                />
              </div>

              <div>
                <label
                  htmlFor="fb-export-comment"
                  className="text-[10.5px] font-bold text-slate-600 dark:text-slate-400 block mb-1"
                >
                  Descrição / Contato no MP4
                </label>
                <input
                  id="fb-export-comment"
                  type="text"
                  maxLength={220}
                  value={metaComment}
                  onChange={(e) => {
                    setUserEditedMeta(true);
                    setMetaComment(e.target.value);
                  }}
                  placeholder="Preço, ano, cidade e WhatsApp"
                  className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/25 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-blue-600 dark:focus:border-[#60a5fa]"
                />
              </div>
            </div>

            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-400">
              {checklist.map((item) => (
                <li key={item} className="flex items-start gap-1.5 leading-snug">
                  <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-[#4ade80] shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Error State */}
      {errorMsg && (
        <div
          role="alert"
          className="rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-500/45 px-3 py-2 text-xs text-red-800 dark:text-red-100 flex items-start gap-2"
        >
          <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Primary Action Button */}
      <button
        type="button"
        disabled={isExporting || !hasSource}
        onClick={() => void handleExportFacebook()}
        className="w-full bg-[#1877F2] hover:bg-[#166fe5] disabled:opacity-50 disabled:cursor-not-allowed text-white font-extrabold py-2.5 px-4 rounded-lg text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
      >
        {isExporting ? (
          <>
            <RefreshCw className="w-4 h-4 animate-spin" />
            <span>
              Convertendo para {format} ({profile.width}×{profile.height})...
            </span>
          </>
        ) : (
          <>
            <Facebook className="w-4 h-4" />
            <span>
              Exportar MP4 para Facebook ({format} · {profile.width}×{profile.height})
            </span>
          </>
        )}
      </button>

      {/* Verified Output Preview & Download */}
      {exportResult && (
        <div
          data-testid="facebook-export-result"
          className="rounded-lg bg-emerald-50/70 dark:bg-[#030814] border border-emerald-300 dark:border-emerald-500/35 p-3.5 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-700 dark:text-[#4ade80]">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>MP4 Facebook Pronto ({exportResult.format})</span>
            </div>
            <a
              href={exportResult.videoUrl}
              download={exportResult.filename}
              className="bg-emerald-600 hover:bg-emerald-500 text-white px-3.5 py-1.5 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Baixar MP4 Facebook
            </a>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
            <div className="sm:col-span-4 flex justify-center">
              <div
                className={`w-full max-w-[180px] rounded-md overflow-hidden bg-black border border-slate-300 dark:border-white/15 ${
                  exportResult.format === '4:5' ? 'aspect-[4/5]' : 'aspect-square'
                }`}
              >
                <video
                  key={exportResult.videoUrl}
                  data-testid="facebook-exported-video"
                  src={exportResult.videoUrl}
                  controls
                  muted
                  playsInline
                  className="w-full h-full object-contain"
                />
              </div>
            </div>

            <div className="sm:col-span-8 space-y-2 text-xs">
              <div className="font-bold text-slate-900 dark:text-white truncate" title={exportResult.filename}>
                {exportResult.filename}
              </div>
              <div className="text-[11.5px] text-slate-700 dark:text-slate-300 tabular-nums leading-relaxed">
                <strong className="text-slate-900 dark:text-white">{exportResult.dims}</strong> ({exportResult.dar}) ·{' '}
                <strong className="text-emerald-700 dark:text-[#4ade80]">
                  {(exportResult.bitrateKbps / 1000).toFixed(1)} Mbps
                </strong>{' '}
                · {exportResult.fps} fps CFR · {exportResult.codec.toUpperCase()} {exportResult.brand}{' '}
                · {(exportResult.sizeBytes / (1024 * 1024)).toFixed(2)} MB
                {exportResult.durationSec > 0 ? ` · ${exportResult.durationSec}s` : ''}
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                Metadados BT.709 · +faststart · SAR 1:1 aplicados e vídeo já vinculado ao Pacote de Divulgação.
              </p>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
