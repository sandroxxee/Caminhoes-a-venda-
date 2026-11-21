import React, { useState, useRef, useEffect } from 'react';
import {
  FACEBOOK_EXPORT_PROFILES,
  FacebookExportFormat,
  FacebookCropMode,
  getFacebookExportChecklist,
  buildFacebookExportFilename,
} from '../utils/facebookVideoExport';
import {
  Facebook,
  Download,
  RefreshCw,
  Upload,
  CheckCircle2,
  AlertTriangle,
  Sliders,
  Crop,
  Maximize2,
  FileVideo,
  ShieldCheck,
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
  onExportSuccess,
  onNotify,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const createdUrlsRef = useRef<string[]>([]);

  const [format, setFormat] = useState<FacebookExportFormat>('4:5');
  const [cropMode, setCropMode] = useState<FacebookCropMode>('blur-fit');
  const [metaTitle, setMetaTitle] = useState<string>(defaultTitle || 'Anúncio Caminhões à Venda');
  const [metaComment, setMetaComment] = useState<string>(defaultComment || '');
  const [userEditedMeta, setUserEditedMeta] = useState<boolean>(false);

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
    return () => {
      for (const url of createdUrlsRef.current) {
        URL.revokeObjectURL(url);
      }
      createdUrlsRef.current = [];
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
          'Content-Type': 'application/octet-stream',
        },
        body: sourceBlob,
      });

      if (!response.ok) {
        const errJson = await response.json().catch(() => null);
        throw new Error(
          errJson?.error || 'Falha ao otimizar o vídeo para o formato do Facebook.'
        );
      }

      const mp4Blob = await response.blob();
      if (mp4Blob.size < 1024) {
        throw new Error('O arquivo MP4 gerado está vazio. Tente novamente.');
      }

      const typedBlob = new Blob([mp4Blob], { type: 'video/mp4' });
      const objectUrl = URL.createObjectURL(typedBlob);
      createdUrlsRef.current.push(objectUrl);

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

      setExportResult(result);
      onExportSuccess?.(result);
      onNotify?.(
        `MP4 Facebook ${format} (${result.dims}) pronto com metadados e bitrate otimizado!`,
        'success'
      );
    } catch (err: any) {
      const msg =
        err?.message || 'Não foi possível concluir a exportação otimizada para o Facebook.';
      setErrorMsg(msg);
      onNotify?.(msg, 'error');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <section
      aria-label="Exportação para Facebook"
      className="rounded-xl bg-[#050c1d] border border-blue-500/30 p-4 sm:p-5 space-y-4"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-blue-500/20">
        <div className="flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#1877F2]/20 border border-[#1877F2]/45 flex items-center justify-center shrink-0 mt-0.5">
            <Facebook className="w-4 h-4 text-[#60a5fa]" />
          </div>
          <div className="space-y-0.5">
            <h3 className="text-sm font-black text-white flex flex-wrap items-center gap-2">
              <span>Exportação para Facebook</span>
              <span className="text-[10.5px] font-bold text-[#60a5fa] uppercase tracking-wide">
                4:5 &amp; 1:1 · Anti-Erro
              </span>
            </h3>
            <p className="text-xs text-slate-400">
              Redimensiona automaticamente, fixa bitrate ideal e grava metadados MP4 essenciais para evitar rejeições.
            </p>
          </div>
        </div>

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
          className="text-xs font-extrabold text-[#38bdf8] hover:text-white bg-[#09132b] hover:bg-[#0e1f45] border border-blue-500/35 px-3 py-2 rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
        >
          <Upload className="w-3.5 h-3.5" />
          Carregar Vídeo Local
        </button>
      </div>

      {/* Active video source indicator */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#09132b] border border-blue-500/20 px-3 py-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <FileVideo className="w-4 h-4 text-[#4ade80] shrink-0" />
          {uploadedFile ? (
            <span className="text-slate-200 font-semibold truncate">
              Arquivo carregado:{' '}
              <strong className="text-white">{uploadedFile.name}</strong> (
              {(uploadedFile.size / (1024 * 1024)).toFixed(1)} MB)
            </span>
          ) : activeClip ? (
            <span className="text-slate-200 font-semibold truncate">
              Origem:{' '}
              <strong className="text-white">
                Vídeo do Estúdio ({activeClip.resolutionLabel} · {activeClip.aspectRatio} ·{' '}
                {activeClip.duration})
              </strong>
            </span>
          ) : (
            <span className="text-slate-400">
              Gere um vídeo acima ou clique em <strong className="text-slate-200">Carregar Vídeo Local</strong>.
            </span>
          )}
        </div>

        {uploadedFile && (
          <button
            type="button"
            onClick={() => setUploadedFile(null)}
            className="text-[11px] font-bold text-slate-400 hover:text-white inline-flex items-center gap-1 cursor-pointer"
          >
            <X className="w-3 h-3" /> Usar vídeo do estúdio
          </button>
        )}
      </div>

      {/* Format & Crop Controls */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {/* Format 4:5 vs 1:1 */}
        <div className="space-y-1.5">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
            <Sliders className="w-3 h-3 text-[#60a5fa]" /> Formato Facebook
          </span>
          <div className="grid grid-cols-2 gap-2">
            {(['4:5', '1:1'] as FacebookExportFormat[]).map((fmt) => {
              const p = FACEBOOK_EXPORT_PROFILES[fmt];
              const selected = format === fmt;
              return (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setFormat(fmt)}
                  aria-pressed={selected}
                  className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#1877F2]/20 border-[#60a5fa] text-white'
                      : 'bg-[#09132b] border-blue-500/20 text-slate-300 hover:border-blue-400/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-black tabular-nums">{fmt}</span>
                    <span className="text-[10px] font-bold text-[#4ade80] tabular-nums">
                      {(p.targetBitrateKbps / 1000).toFixed(1)} Mbps
                    </span>
                  </div>
                  <div className="text-[10.5px] font-bold text-slate-200 tabular-nums mt-0.5">
                    {p.width}×{p.height} px
                  </div>
                  <div className="text-[10px] text-slate-400 line-clamp-1 mt-0.5">
                    {fmt === '4:5' ? 'Feed Mobile (Ideal)' : 'Feed Quadrado · Ads'}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Resize Mode */}
        <div className="space-y-1.5">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
            <Crop className="w-3 h-3 text-[#fde047]" /> Redimensionamento
          </span>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setCropMode('blur-fit')}
              aria-pressed={cropMode === 'blur-fit'}
              className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                cropMode === 'blur-fit'
                  ? 'bg-emerald-600/20 border-[#4ade80] text-white'
                  : 'bg-[#09132b] border-blue-500/20 text-slate-300 hover:border-blue-400/50'
              }`}
            >
              <div className="flex items-center gap-1 text-xs font-extrabold">
                <Maximize2 className="w-3 h-3 text-[#4ade80] shrink-0" />
                <span>Completo</span>
              </div>
              <div className="text-[10px] text-slate-400 mt-1 leading-snug">
                Fundo desfocado sem cortar o caminhão nem textos.
              </div>
            </button>

            <button
              type="button"
              onClick={() => setCropMode('smart-crop')}
              aria-pressed={cropMode === 'smart-crop'}
              className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                cropMode === 'smart-crop'
                  ? 'bg-emerald-600/20 border-[#4ade80] text-white'
                  : 'bg-[#09132b] border-blue-500/20 text-slate-300 hover:border-blue-400/50'
              }`}
            >
              <div className="flex items-center gap-1 text-xs font-extrabold">
                <Crop className="w-3 h-3 text-[#fde047] shrink-0" />
                <span>Tela Cheia</span>
              </div>
              <div className="text-[10px] text-slate-400 mt-1 leading-snug">
                Recorte centralizado preenchendo 100% do quadro.
              </div>
            </button>
          </div>
        </div>
      </div>

      {/* Essential MP4 Metadata Fields */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div>
          <label
            htmlFor="fb-export-title"
            className="text-[10.5px] font-bold text-slate-400 block mb-1"
          >
            Metadado MP4 · Título do Vídeo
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
            className="w-full bg-[#09132b] border border-blue-500/25 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#60a5fa]"
          />
        </div>

        <div>
          <label
            htmlFor="fb-export-comment"
            className="text-[10.5px] font-bold text-slate-400 block mb-1"
          >
            Metadado MP4 · Descrição / Contato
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
            className="w-full bg-[#09132b] border border-blue-500/25 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#60a5fa]"
          />
        </div>
      </div>

      {/* Automatic Facebook Specs Guarantee */}
      <div className="rounded-lg bg-[#09132b]/80 border border-blue-500/20 px-3 py-2.5 space-y-1.5">
        <div className="text-[11px] font-extrabold text-[#60a5fa] flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5" />
          Parâmetros automáticos aplicados na exportação:
        </div>
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-slate-300">
          {checklist.map((item) => (
            <li key={item} className="flex items-start gap-1.5 leading-snug">
              <CheckCircle2 className="w-3 h-3 text-[#4ade80] shrink-0 mt-0.5" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Error State */}
      {errorMsg && (
        <div
          role="alert"
          className="rounded-lg bg-red-950/60 border border-red-500/45 px-3 py-2.5 text-xs text-red-100 flex items-start gap-2"
        >
          <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Primary Action Button */}
      <button
        type="button"
        disabled={isExporting || !hasSource}
        onClick={() => void handleExportFacebook()}
        className="w-full bg-[#1877F2] hover:bg-[#166fe5] disabled:opacity-50 disabled:cursor-not-allowed text-white font-extrabold py-3 px-4 rounded-xl text-xs sm:text-sm shadow-lg flex items-center justify-center gap-2 transition-colors cursor-pointer"
      >
        {isExporting ? (
          <>
            <RefreshCw className="w-4 h-4 animate-spin" />
            <span>
              Redimensionando para {format} ({profile.width}×{profile.height}) e gravando metadados MP4...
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
          className="rounded-lg bg-[#030814] border border-emerald-500/35 p-3.5 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#4ade80]">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>MP4 Facebook Verificado ({exportResult.format})</span>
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
            <div className="sm:col-span-5 flex justify-center">
              <div
                className={`w-full max-w-[220px] rounded-md overflow-hidden bg-black border border-white/15 ${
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

            <div className="sm:col-span-7 space-y-2 text-xs">
              <div className="font-bold text-white truncate" title={exportResult.filename}>
                {exportResult.filename}
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-[11px] tabular-nums">
                <div className="rounded bg-[#09132b] border border-blue-500/20 px-2.5 py-1.5">
                  <span className="text-slate-400 block text-[10px]">Dimensão &amp; DAR</span>
                  <strong className="text-white">
                    {exportResult.dims} ({exportResult.dar})
                  </strong>
                </div>
                <div className="rounded bg-[#09132b] border border-blue-500/20 px-2.5 py-1.5">
                  <span className="text-slate-400 block text-[10px]">Bitrate / FPS</span>
                  <strong className="text-[#4ade80]">
                    {(exportResult.bitrateKbps / 1000).toFixed(1)} Mbps · {exportResult.fps} fps CFR
                  </strong>
                </div>
                <div className="rounded bg-[#09132b] border border-blue-500/20 px-2.5 py-1.5">
                  <span className="text-slate-400 block text-[10px]">Codec &amp; Contêiner</span>
                  <strong className="text-white uppercase">
                    {exportResult.codec} · {exportResult.brand} (+faststart)
                  </strong>
                </div>
                <div className="rounded bg-[#09132b] border border-blue-500/20 px-2.5 py-1.5">
                  <span className="text-slate-400 block text-[10px]">Tamanho &amp; Duração</span>
                  <strong className="text-white">
                    {(exportResult.sizeBytes / (1024 * 1024)).toFixed(2)} MB
                    {exportResult.durationSec > 0 ? ` · ${exportResult.durationSec}s` : ''}
                  </strong>
                </div>
              </div>
              <p className="text-[11px] text-slate-400 leading-snug">
                Metadados gravados: <strong className="text-slate-200">{exportResult.title}</strong> ·
                BT.709 · SAR 1:1 · rotação 0° · pronto para publicar direto na Página, Feed ou Marketplace.
              </p>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
