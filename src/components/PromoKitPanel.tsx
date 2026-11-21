import React, { useState, useEffect, useMemo } from 'react';
import {
  PromoKitChannel,
  PromoKitTone,
  PromoKitCaptions,
  PROMO_KIT_TONES,
  buildLocalPromoKitCaptions,
  formatCompletePromoKitBundleText,
  buildPromoKitTextFilename,
} from '../utils/promoKit';
import { buildWhatsAppShareUrl } from '../utils/smartShare';
import { generatePromoKitCaptionsWithAi } from '../services/geminiService';
import type {
  ActiveStudioClipSummary,
  FacebookExportResult,
} from './FacebookVideoExportPanel';
import {
  Sparkles,
  Copy,
  Check,
  Download,
  RefreshCw,
  Facebook,
  Instagram,
  MessageCircle,
  Package,
  Film,
  FileText,
  ExternalLink,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';

interface PromoKitPanelProps {
  activeClip: ActiveStudioClipSummary | null;
  facebookExport: FacebookExportResult | null;
  photoDataUrl?: string;
  vehicleInfo: {
    title: string;
    priceText: string;
    subtitle: string;
    badge: string;
    whatsapp: string;
    listingUrl?: string;
  };
  onNotify?: (message: string, type: 'success' | 'error' | 'info' | 'warning') => void;
}

type AttachedVideoChoice = 'facebook' | 'studio';

function triggerDownloadUrl(url: string, filename: string) {
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function triggerDownloadText(content: string, filename: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  triggerDownloadUrl(url, filename);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const CHANNEL_META: Record<
  PromoKitChannel,
  { label: string; hint: string; accentClass: string; icon: React.ComponentType<{ className?: string }> }
> = {
  facebook: {
    label: 'Facebook',
    hint: 'Feed · Página · Marketplace',
    accentClass: 'bg-[#1877F2] text-white',
    icon: Facebook,
  },
  instagram: {
    label: 'Instagram',
    hint: 'Reels · Feed · Direct',
    accentClass: 'bg-gradient-to-r from-fuchsia-600 to-amber-500 text-white',
    icon: Instagram,
  },
  whatsapp: {
    label: 'WhatsApp',
    hint: 'Grupos · Listas · Status',
    accentClass: 'bg-emerald-600 text-white',
    icon: MessageCircle,
  },
};

export const PromoKitPanel: React.FC<PromoKitPanelProps> = ({
  activeClip,
  facebookExport,
  photoDataUrl,
  vehicleInfo,
  onNotify,
}) => {
  const [activeChannel, setActiveChannel] = useState<PromoKitChannel>('facebook');
  const [tone, setTone] = useState<PromoKitTone>('direto');
  const [highlight, setHighlight] = useState<string>('');
  const [videoChoice, setVideoChoice] = useState<AttachedVideoChoice>('facebook');

  const [aiCaptions, setAiCaptions] = useState<PromoKitCaptions | null>(null);
  const [editedTextByChannel, setEditedTextByChannel] = useState<
    Partial<Record<PromoKitChannel, string>>
  >({});
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Automatically prefer the freshly exported Facebook MP4 whenever a new one arrives
  useEffect(() => {
    if (facebookExport) {
      setVideoChoice('facebook');
    } else if (activeClip) {
      setVideoChoice('studio');
    }
  }, [facebookExport, activeClip]);

  const attachedVideo = useMemo(() => {
    const useFb = videoChoice === 'facebook' ? Boolean(facebookExport) : !activeClip && Boolean(facebookExport);
    if (useFb && facebookExport) {
      return {
        kind: 'facebook' as const,
        label: `MP4 Facebook ${facebookExport.format} (${facebookExport.dims})`,
        badge: `${facebookExport.format} · ${(facebookExport.bitrateKbps / 1000).toFixed(1)} Mbps · ${facebookExport.fps} fps CFR`,
        url: facebookExport.videoUrl,
        filename: facebookExport.filename,
        resolutionLabel: facebookExport.dims,
        aspectRatio: facebookExport.format,
        duration: facebookExport.durationSec > 0 ? `${facebookExport.durationSec}s` : 'Otimizado',
      };
    }
    if (activeClip) {
      const filename = `caminhao-${activeClip.resolutionLabel.replace('×', 'x')}-${activeClip.aspectRatio.replace(':', 'x')}.${activeClip.extension}`;
      return {
        kind: 'studio' as const,
        label: `Vídeo do Estúdio ${activeClip.aspectRatio} (${activeClip.resolutionLabel})`,
        badge: `${activeClip.aspectRatio} · ${activeClip.duration} · .${activeClip.extension.toUpperCase()}`,
        url: activeClip.videoUrl,
        filename,
        resolutionLabel: activeClip.resolutionLabel,
        aspectRatio: activeClip.aspectRatio,
        duration: activeClip.duration,
      };
    }
    return null;
  }, [videoChoice, facebookExport, activeClip]);

  const localCaptions = useMemo(
    () =>
      buildLocalPromoKitCaptions(
        {
          ...vehicleInfo,
          highlight,
          videoFormatLabel: attachedVideo?.label,
        },
        tone
      ),
    [vehicleInfo, highlight, attachedVideo?.label, tone]
  );

  const effectiveCaptions: PromoKitCaptions = aiCaptions || localCaptions;

  const getChannelReadyText = (ch: PromoKitChannel): string => {
    const manual = editedTextByChannel[ch];
    if (typeof manual === 'string') return manual;
    return effectiveCaptions[ch].readyToPaste;
  };

  const currentReadyText = getChannelReadyText(activeChannel);

  const handleCopyText = async (text: string, key: string, successLabel: string) => {
    let copied = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch {
      // Fallback below for iframe / restricted clipboard contexts
    }

    if (!copied) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '0';
        ta.style.left = '-9999px';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        copied = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        copied = false;
      }
    }

    if (copied) {
      setCopiedKey(key);
      onNotify?.(`${successLabel} copiada — pronta para colar!`, 'success');
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 2200);
    } else {
      onNotify?.('Não foi possível copiar automaticamente. Selecione o texto no campo.', 'warning');
    }
  };

  const handleCopyAndDownloadKit = async (channel: PromoKitChannel) => {
    const label = CHANNEL_META[channel].label;
    await handleCopyText(
      getChannelReadyText(channel),
      `kit-${channel}`,
      `Legenda ${label}`
    );
    if (attachedVideo) {
      triggerDownloadUrl(attachedVideo.url, attachedVideo.filename);
      onNotify?.(
        `Pacote ${label} pronto: legenda copiada + download de ${attachedVideo.filename} iniciado!`,
        'success'
      );
    }
  };

  const handleGenerateWithAi = async () => {
    if (isGeneratingAi) return;
    setAiError(null);
    setIsGeneratingAi(true);

    const result = await generatePromoKitCaptionsWithAi({
      tone,
      title: vehicleInfo.title || 'Caminhão em Destaque',
      priceText: vehicleInfo.priceText,
      subtitle: vehicleInfo.subtitle,
      badge: vehicleInfo.badge,
      whatsapp: vehicleInfo.whatsapp,
      highlight: highlight.trim() || undefined,
      listingUrl: vehicleInfo.listingUrl || window.location.origin,
      videoFormatLabel: attachedVideo?.label,
      imageDataUrl:
        photoDataUrl && photoDataUrl.startsWith('data:image/') ? photoDataUrl : undefined,
    });

    setIsGeneratingAi(false);

    if (result.error || !result.facebook || !result.instagram || !result.whatsapp) {
      const msg =
        result.error || 'Não foi possível gerar as legendas com a IA agora. Tente novamente.';
      setAiError(msg);
      onNotify?.(msg, 'error');
      return;
    }

    setAiCaptions({
      facebook: result.facebook,
      instagram: result.instagram,
      whatsapp: result.whatsapp,
      source: 'ia',
      model: result.model || 'gemini-4-hydrogen',
      usedPhotoVision: result.usedPhotoVision,
    });
    setEditedTextByChannel({});
    onNotify?.(
      result.usedPhotoVision
        ? 'Legendas IA geradas para Facebook, Instagram e WhatsApp com análise da foto!'
        : 'Legendas IA geradas para Facebook, Instagram e WhatsApp!',
      'success'
    );
  };

  const handleDownloadAllCaptionsTxt = () => {
    const merged: PromoKitCaptions = {
      ...effectiveCaptions,
      facebook: { ...effectiveCaptions.facebook, readyToPaste: getChannelReadyText('facebook') },
      instagram: { ...effectiveCaptions.instagram, readyToPaste: getChannelReadyText('instagram') },
      whatsapp: { ...effectiveCaptions.whatsapp, readyToPaste: getChannelReadyText('whatsapp') },
    };
    const content = formatCompletePromoKitBundleText(
      merged,
      attachedVideo
        ? {
            filename: attachedVideo.filename,
            resolutionLabel: attachedVideo.resolutionLabel,
            aspectRatio: attachedVideo.aspectRatio,
            duration: attachedVideo.duration,
          }
        : undefined
    );
    const filename = buildPromoKitTextFilename(vehicleInfo.title);
    triggerDownloadText(content, filename);
    onNotify?.(`Arquivo ${filename} baixado com todas as 3 legendas!`, 'success');
  };

  const handleCopyAllBundle = () => {
    const merged: PromoKitCaptions = {
      ...effectiveCaptions,
      facebook: { ...effectiveCaptions.facebook, readyToPaste: getChannelReadyText('facebook') },
      instagram: { ...effectiveCaptions.instagram, readyToPaste: getChannelReadyText('instagram') },
      whatsapp: { ...effectiveCaptions.whatsapp, readyToPaste: getChannelReadyText('whatsapp') },
    };
    const content = formatCompletePromoKitBundleText(
      merged,
      attachedVideo
        ? {
            filename: attachedVideo.filename,
            resolutionLabel: attachedVideo.resolutionLabel,
            aspectRatio: attachedVideo.aspectRatio,
            duration: attachedVideo.duration,
          }
        : undefined
    );
    void handleCopyText(content, 'copy-all', 'Pacote completo (FB + IG + WA)');
  };

  const whatsappDirectUrl = buildWhatsAppShareUrl(getChannelReadyText('whatsapp'));

  return (
    <section
      id="pacote-divulgacao"
      aria-label="Pacote de Divulgação"
      data-testid="promo-kit-panel"
      className="rounded-xl bg-[#050c1d] border border-emerald-500/30 p-4 sm:p-5 space-y-4"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-blue-500/20">
        <div className="flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-center shrink-0 mt-0.5">
            <Package className="w-4 h-4 text-[#4ade80]" />
          </div>
          <div className="space-y-0.5">
            <h3 className="text-sm font-black text-white flex flex-wrap items-center gap-2">
              <span>Pacote de Divulgação</span>
              <span className="text-[10.5px] font-bold text-[#4ade80] uppercase tracking-wide">
                Vídeo + Legenda IA · 1 Clique
              </span>
            </h3>
            <p className="text-xs text-slate-400">
              Agrupa automaticamente seu vídeo otimizado com legendas formatadas para Facebook, Instagram e WhatsApp.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleGenerateWithAi()}
          disabled={isGeneratingAi}
          className="bg-gradient-to-r from-[#2563eb] to-[#1d4ed8] hover:from-[#3b82f6] hover:to-[#2563eb] disabled:opacity-60 text-white px-3.5 py-2 rounded-lg text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow transition-colors cursor-pointer shrink-0"
        >
          {isGeneratingAi ? (
            <>
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              <span>Gerando com IA...</span>
            </>
          ) : (
            <>
              <Sparkles className="w-3.5 h-3.5 text-[#fde047]" />
              <span>{aiCaptions ? 'Regerar Legendas IA' : 'Gerar Legendas com IA'}</span>
            </>
          )}
        </button>
      </div>

      {/* 1. Grouped Optimized Video Card */}
      <div
        data-testid="promo-kit-attached-video"
        className="rounded-lg bg-[#09132b] border border-blue-500/25 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-14 h-14 rounded-lg bg-black border border-blue-500/30 overflow-hidden flex items-center justify-center shrink-0">
            {attachedVideo ? (
              <video
                key={attachedVideo.url}
                src={attachedVideo.url}
                muted
                playsInline
                className="w-full h-full object-cover"
              />
            ) : photoDataUrl ? (
              <img
                src={photoDataUrl}
                alt="Prévia do veículo"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover opacity-75"
              />
            ) : (
              <Film className="w-5 h-5 text-slate-500" />
            )}
          </div>

          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#38bdf8]">
                Mídia Agrupada
              </span>
              {attachedVideo ? (
                <span className="text-[10.5px] font-bold text-[#4ade80] flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> Pronto para publicar
                </span>
              ) : (
                <span className="text-[10.5px] font-semibold text-slate-400">
                  Aguardando vídeo
                </span>
              )}
            </div>
            <div className="text-xs font-extrabold text-white truncate">
              {attachedVideo
                ? attachedVideo.label
                : 'Gere um vídeo no estúdio ou exporte para Facebook acima'}
            </div>
            <div className="text-[11px] text-slate-400 truncate tabular-nums">
              {attachedVideo
                ? `${attachedVideo.badge} · ${attachedVideo.filename}`
                : 'Assim que um vídeo for gerado ou otimizado, ele entra automaticamente neste pacote.'}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {facebookExport && activeClip && (
            <div
              role="group"
              aria-label="Selecionar vídeo do pacote"
              className="inline-flex p-0.5 rounded-lg bg-[#050c1d] border border-blue-500/25"
            >
              <button
                type="button"
                onClick={() => setVideoChoice('facebook')}
                aria-pressed={videoChoice === 'facebook'}
                className={`px-2 py-1 rounded-md text-[10.5px] font-extrabold cursor-pointer ${
                  videoChoice === 'facebook' ? 'bg-[#1877F2] text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                FB {facebookExport.format}
              </button>
              <button
                type="button"
                onClick={() => setVideoChoice('studio')}
                aria-pressed={videoChoice === 'studio'}
                className={`px-2 py-1 rounded-md text-[10.5px] font-extrabold cursor-pointer ${
                  videoChoice === 'studio' ? 'bg-[#1d4ed8] text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                Estúdio {activeClip.aspectRatio}
              </button>
            </div>
          )}

          {attachedVideo && (
            <a
              href={attachedVideo.url}
              download={attachedVideo.filename}
              className="bg-[#050c1d] hover:bg-blue-950/60 border border-blue-500/35 text-[#38bdf8] hover:text-white px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold inline-flex items-center gap-1 transition-colors"
            >
              <Download className="w-3.5 h-3.5" /> Vídeo MP4
            </a>
          )}
        </div>
      </div>

      {/* 2. Tone & Seller Highlight Controls */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
        <div className="md:col-span-7 space-y-1">
          <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-slate-400 block">
            Estilo da Legenda
          </span>
          <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#09132b] rounded-lg border border-blue-500/20">
            {(Object.keys(PROMO_KIT_TONES) as PromoKitTone[]).map((toneId) => (
              <button
                key={toneId}
                type="button"
                onClick={() => {
                  setTone(toneId);
                  setAiCaptions(null);
                  setEditedTextByChannel({});
                }}
                aria-pressed={tone === toneId}
                className={`py-1.5 px-2 rounded-md text-center transition-colors cursor-pointer ${
                  tone === toneId
                    ? 'bg-[#1d4ed8] text-white'
                    : 'text-slate-300 hover:text-white hover:bg-white/5'
                }`}
              >
                <div className="text-[11px] font-extrabold truncate">
                  {PROMO_KIT_TONES[toneId].label}
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="md:col-span-5 space-y-1">
          <label
            htmlFor="promo-kit-highlight"
            className="text-[10.5px] font-extrabold uppercase tracking-wider text-slate-400 block"
          >
            Destaque Extra (opcional)
          </label>
          <input
            id="promo-kit-highlight"
            type="text"
            maxLength={180}
            value={highlight}
            onChange={(e) => {
              setHighlight(e.target.value);
              if (!aiCaptions) {
                setEditedTextByChannel({});
              }
            }}
            placeholder="Ex.: Pneus Michelin novos, único dono..."
            className="w-full bg-[#09132b] border border-blue-500/25 rounded-lg px-2.5 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#4ade80]"
          />
        </div>
      </div>

      {/* Honest AI Status / Error Banner */}
      {aiError && (
        <div
          role="alert"
          className="rounded-lg bg-red-950/60 border border-red-500/45 px-3 py-2 text-xs text-red-100 flex items-start gap-2"
        >
          <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          <span>{aiError} As legendas estruturadas abaixo continuam prontas para copiar.</span>
        </div>
      )}

      {aiCaptions && (
        <div className="rounded-lg bg-emerald-950/40 border border-emerald-500/35 px-3 py-2 text-[11px] text-emerald-200 flex flex-wrap items-center justify-between gap-2">
          <span className="font-bold flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#fde047]" />
            Legendas geradas por IA ({aiCaptions.model || 'Gemini'})
            {aiCaptions.usedPhotoVision ? ' com análise visual da foto' : ''}
          </span>
          <button
            type="button"
            onClick={() => {
              setAiCaptions(null);
              setEditedTextByChannel({});
            }}
            className="text-[11px] font-bold text-slate-300 hover:text-white underline cursor-pointer"
          >
            Voltar ao modelo padrão
          </button>
        </div>
      )}

      {/* 3. Channel Tabs (Facebook / Instagram / WhatsApp) */}
      <div className="space-y-2.5">
        <div
          role="tablist"
          aria-label="Rede social do Pacote de Divulgação"
          className="grid grid-cols-3 gap-2"
        >
          {(['facebook', 'instagram', 'whatsapp'] as PromoKitChannel[]).map((ch) => {
            const meta = CHANNEL_META[ch];
            const Icon = meta.icon;
            const selected = activeChannel === ch;
            return (
              <button
                key={ch}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveChannel(ch)}
                className={`px-2 sm:px-3 py-2 rounded-lg border text-center sm:text-left transition-colors cursor-pointer flex flex-col sm:flex-row items-center justify-center sm:justify-start gap-1 sm:gap-2 ${
                  selected
                    ? `${meta.accentClass} border-transparent shadow`
                    : 'bg-[#09132b] border-blue-500/20 text-slate-300 hover:border-blue-400/50 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[11.5px] sm:text-xs font-extrabold whitespace-nowrap">
                    {meta.label}
                  </div>
                  <div className="hidden sm:block text-[10px] opacity-85 truncate">{meta.hint}</div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Editable Ready-to-Paste Caption Box */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <label
              htmlFor="promo-kit-caption-textarea"
              className="font-extrabold text-slate-200"
            >
              Legenda pronta para {CHANNEL_META[activeChannel].label} (editável)
            </label>
            <span className="text-slate-400 tabular-nums">
              {currentReadyText.length} caracteres
            </span>
          </div>
          <textarea
            id="promo-kit-caption-textarea"
            data-testid="promo-kit-caption-textarea"
            rows={7}
            value={currentReadyText}
            onChange={(e) =>
              setEditedTextByChannel((prev) => ({
                ...prev,
                [activeChannel]: e.target.value,
              }))
            }
            className="w-full bg-[#030814] border border-blue-500/30 rounded-lg p-3 text-xs text-slate-100 leading-relaxed focus:outline-none focus:border-[#4ade80]"
          />
        </div>

        {/* Primary One-Click Copy & Paste Action Bar */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              void handleCopyText(
                currentReadyText,
                `copy-${activeChannel}`,
                `Legenda ${CHANNEL_META[activeChannel].label}`
              )
            }
            className="flex-1 min-w-[190px] bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2.5 rounded-lg text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow transition-colors cursor-pointer"
          >
            {copiedKey === `copy-${activeChannel}` ? (
              <>
                <Check className="w-4 h-4" />
                <span>Copiado! Pronto para colar</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                <span>Copiar Legenda {CHANNEL_META[activeChannel].label}</span>
              </>
            )}
          </button>

          {attachedVideo && (
            <button
              type="button"
              onClick={() => void handleCopyAndDownloadKit(activeChannel)}
              className="bg-[#1877F2] hover:bg-[#166fe5] text-white px-4 py-2.5 rounded-lg text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow transition-colors cursor-pointer"
            >
              {copiedKey === `kit-${activeChannel}` ? (
                <Check className="w-4 h-4" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>Copiar + Baixar Vídeo</span>
            </button>
          )}

          {activeChannel === 'whatsapp' && (
            <a
              href={whatsappDirectUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="bg-[#09132b] hover:bg-emerald-950/60 border border-emerald-500/40 text-[#4ade80] px-3.5 py-2.5 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Abrir WhatsApp</span>
            </a>
          )}
        </div>
      </div>

      {/* 4. Fast 1-Click Copy Strip for All 3 Channels + Complete Bundle Export */}
      <div className="pt-3 border-t border-blue-500/20 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold text-slate-400 mr-1">Cópia rápida:</span>
          {(['facebook', 'instagram', 'whatsapp'] as PromoKitChannel[]).map((ch) => (
            <button
              key={`quick-${ch}`}
              type="button"
              onClick={() =>
                void handleCopyText(
                  getChannelReadyText(ch),
                  `quick-${ch}`,
                  `Legenda ${CHANNEL_META[ch].label}`
                )
              }
              className="px-2.5 py-1.5 rounded-md bg-[#09132b] hover:bg-blue-950/70 border border-blue-500/25 text-[11px] font-bold text-slate-200 hover:text-white inline-flex items-center gap-1 transition-colors cursor-pointer"
            >
              {copiedKey === `quick-${ch}` ? (
                <Check className="w-3 h-3 text-[#4ade80]" />
              ) : (
                <Copy className="w-3 h-3 text-[#38bdf8]" />
              )}
              <span>{CHANNEL_META[ch].label}</span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleCopyAllBundle}
            className="px-2.5 py-1.5 rounded-md bg-[#09132b] hover:bg-white/10 border border-blue-500/25 text-[11px] font-bold text-slate-200 inline-flex items-center gap-1 transition-colors cursor-pointer"
          >
            {copiedKey === 'copy-all' ? (
              <Check className="w-3 h-3 text-[#4ade80]" />
            ) : (
              <Copy className="w-3 h-3" />
            )}
            <span>Copiar Todas (3 Redes)</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadAllCaptionsTxt}
            className="px-2.5 py-1.5 rounded-md bg-[#09132b] hover:bg-white/10 border border-blue-500/25 text-[11px] font-bold text-[#fde047] inline-flex items-center gap-1 transition-colors cursor-pointer"
          >
            <FileText className="w-3 h-3" />
            <span>Baixar Legendas (.txt)</span>
          </button>
        </div>
      </div>
    </section>
  );
};
