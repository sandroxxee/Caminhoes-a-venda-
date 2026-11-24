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
  Film,
  FileText,
  ExternalLink,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
} from 'lucide-react';

interface PromoKitPanelProps {
  activeClip: ActiveStudioClipSummary | null;
  facebookExport: FacebookExportResult | null;
  photoDataUrl?: string;
  embedded?: boolean;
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
  { label: string; accentClass: string; icon: React.ComponentType<{ className?: string }> }
> = {
  facebook: {
    label: 'Facebook',
    accentClass: 'bg-[#1877F2] text-white',
    icon: Facebook,
  },
  instagram: {
    label: 'Instagram',
    accentClass: 'bg-gradient-to-r from-fuchsia-600 to-amber-500 text-white',
    icon: Instagram,
  },
  whatsapp: {
    label: 'WhatsApp',
    accentClass: 'bg-emerald-600 text-white',
    icon: MessageCircle,
  },
};

export const PromoKitPanel: React.FC<PromoKitPanelProps> = ({
  activeClip,
  facebookExport,
  photoDataUrl,
  embedded = false,
  vehicleInfo,
  onNotify,
}) => {
  const [activeChannel, setActiveChannel] = useState<PromoKitChannel>('facebook');
  const [tone, setTone] = useState<PromoKitTone>('direto');
  const [highlight, setHighlight] = useState<string>('');
  const [videoChoice, setVideoChoice] = useState<AttachedVideoChoice>('facebook');
  const [showCaptionOptions, setShowCaptionOptions] = useState<boolean>(false);

  const [aiCaptions, setAiCaptions] = useState<PromoKitCaptions | null>(null);
  const [editedTextByChannel, setEditedTextByChannel] = useState<
    Partial<Record<PromoKitChannel, string>>
  >({});
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (facebookExport) {
      setVideoChoice('facebook');
    } else if (activeClip) {
      setVideoChoice('studio');
    }
  }, [facebookExport, activeClip]);

  const attachedVideo = useMemo(() => {
    const useFb =
      videoChoice === 'facebook' ? Boolean(facebookExport) : !activeClip && Boolean(facebookExport);
    if (useFb && facebookExport) {
      return {
        kind: 'facebook' as const,
        label: `MP4 Facebook ${facebookExport.format} (${facebookExport.dims})`,
        badge: `${facebookExport.format} · ${(facebookExport.bitrateKbps / 1000).toFixed(1)} Mbps · ${facebookExport.fps} fps`,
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
        label: `Vídeo ${activeClip.aspectRatio} (${activeClip.resolutionLabel})`,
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
      // Fallback below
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
      className={
        embedded
          ? 'space-y-3.5'
          : 'rounded-xl bg-white dark:bg-[#050c1d] border border-emerald-300 dark:border-emerald-500/30 shadow-sm dark:shadow-none p-4 sm:p-5 space-y-4'
      }
    >
      {/* Attached Media Bar + AI Caption Trigger */}
      <div
        data-testid="promo-kit-attached-video"
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-slate-200 dark:border-blue-500/15"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-11 h-11 rounded-md bg-black border border-slate-300 dark:border-blue-500/25 overflow-hidden flex items-center justify-center shrink-0">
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
                className="w-full h-full object-cover opacity-80"
              />
            ) : (
              <Film className="w-4 h-4 text-slate-400 dark:text-slate-500" />
            )}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate flex items-center gap-1.5">
              {attachedVideo ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-[#4ade80] shrink-0" />
                  <span className="truncate">{attachedVideo.label}</span>
                </>
              ) : (
                <span className="text-slate-700 dark:text-slate-300">Aguardando vídeo do estúdio</span>
              )}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
              {attachedVideo
                ? attachedVideo.badge
                : 'Gere um vídeo ao lado para anexar automaticamente'}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {facebookExport && activeClip && (
            <div
              role="group"
              aria-label="Selecionar vídeo do pacote"
              className="inline-flex p-0.5 rounded-md bg-slate-100 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/25"
            >
              <button
                type="button"
                onClick={() => setVideoChoice('facebook')}
                aria-pressed={videoChoice === 'facebook'}
                className={`px-2 py-1 rounded text-[10.5px] font-extrabold cursor-pointer ${
                  videoChoice === 'facebook' ? 'bg-[#1877F2] text-white' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                FB {facebookExport.format}
              </button>
              <button
                type="button"
                onClick={() => setVideoChoice('studio')}
                aria-pressed={videoChoice === 'studio'}
                className={`px-2 py-1 rounded text-[10.5px] font-extrabold cursor-pointer ${
                  videoChoice === 'studio' ? 'bg-[#1d4ed8] text-white' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {activeClip.aspectRatio}
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => void handleGenerateWithAi()}
            disabled={isGeneratingAi}
            className="bg-[#1d4ed8] hover:bg-[#2563eb] disabled:opacity-60 text-white px-3 py-1.5 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            {isGeneratingAi ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Gerando IA...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5 text-[#fde047]" />
                <span>{aiCaptions ? 'Regerar IA' : 'Melhorar com IA'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Honest AI Status / Error */}
      {aiError && (
        <div
          role="alert"
          className="rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-500/45 px-3 py-2 text-xs text-red-800 dark:text-red-100 flex items-start gap-2"
        >
          <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
          <span>{aiError} As legendas prontas abaixo continuam disponíveis.</span>
        </div>
      )}

      {aiCaptions && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-emerald-700 dark:text-emerald-300">
          <span className="font-bold flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-amber-500 dark:text-[#fde047]" />
            Legendas geradas por IA{aiCaptions.usedPhotoVision ? ' com análise da foto' : ''}
          </span>
          <button
            type="button"
            onClick={() => {
              setAiCaptions(null);
              setEditedTextByChannel({});
            }}
            className="text-[11px] font-bold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white underline cursor-pointer"
          >
            Restaurar padrão
          </button>
        </div>
      )}

      {/* Channel Tabs (Facebook / Instagram / WhatsApp) */}
      <div className="space-y-2.5">
        <div
          role="tablist"
          aria-label="Rede social do Pacote de Divulgação"
          className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 dark:bg-[#050c1d] rounded-lg border border-slate-200 dark:border-blue-500/20"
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
                className={`py-2 px-2 rounded-md text-xs font-extrabold transition-colors cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  selected ? meta.accentClass : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-white/5'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{meta.label}</span>
              </button>
            );
          })}
        </div>

        {/* Editable Ready-to-Paste Caption */}
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <label htmlFor="promo-kit-caption-textarea" className="font-bold text-slate-700 dark:text-slate-300">
              Legenda {CHANNEL_META[activeChannel].label} (editável)
            </label>
            <span className="text-slate-500 dark:text-slate-400 tabular-nums">{currentReadyText.length} caract.</span>
          </div>
          <textarea
            id="promo-kit-caption-textarea"
            data-testid="promo-kit-caption-textarea"
            rows={6}
            value={currentReadyText}
            onChange={(e) =>
              setEditedTextByChannel((prev) => ({
                ...prev,
                [activeChannel]: e.target.value,
              }))
            }
            className="w-full bg-slate-50 dark:bg-[#030814] border border-slate-300 dark:border-blue-500/25 rounded-lg p-3 text-xs text-slate-900 dark:text-slate-100 leading-relaxed focus:outline-none focus:border-emerald-600 dark:focus:border-[#4ade80]"
          />
        </div>

        {/* Focused Primary Actions */}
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
            className="flex-1 min-w-[175px] bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2.5 rounded-lg text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            {copiedKey === `copy-${activeChannel}` ? (
              <>
                <Check className="w-4 h-4" />
                <span>Copiado!</span>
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
              className="bg-[#1877F2] hover:bg-[#166fe5] text-white px-4 py-2.5 rounded-lg text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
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
              className="bg-emerald-50 dark:bg-[#050c1d] hover:bg-emerald-100 dark:hover:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-500/40 text-emerald-800 dark:text-[#4ade80] px-3.5 py-2.5 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Abrir WhatsApp</span>
            </a>
          )}
        </div>
      </div>

      {/* Collapsible Secondary Options: Tone, Highlight, Copy All & .txt */}
      <div className="border-t border-slate-200 dark:border-blue-500/15 pt-2.5">
        <button
          type="button"
          onClick={() => setShowCaptionOptions((prev) => !prev)}
          aria-expanded={showCaptionOptions}
          className="w-full flex items-center justify-between text-[11.5px] font-bold text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer py-1"
        >
          <span>Tom da legenda, destaque extra e exportar todas (.txt)</span>
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-500 dark:text-slate-400 transition-transform ${
              showCaptionOptions ? 'rotate-180' : ''
            }`}
          />
        </button>

        {showCaptionOptions && (
          <div className="pt-2.5 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
              <div className="sm:col-span-6 space-y-1">
                <span className="text-[10.5px] font-bold text-slate-600 dark:text-slate-400 block">Tom</span>
                <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-[#050c1d] rounded-lg border border-slate-200 dark:border-blue-500/20">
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
                      className={`py-1.5 px-2 rounded text-[11px] font-extrabold transition-colors cursor-pointer truncate ${
                        tone === toneId
                          ? 'bg-[#1d4ed8] text-white'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {PROMO_KIT_TONES[toneId].label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-6 space-y-1">
                <label htmlFor="promo-kit-highlight" className="text-[10.5px] font-bold text-slate-600 dark:text-slate-400 block">
                  Destaque extra (opcional)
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
                  className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/25 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-emerald-600 dark:focus:border-[#4ade80]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyAllBundle}
                className="px-2.5 py-1.5 rounded-md bg-white dark:bg-[#050c1d] hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/25 text-[11px] font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
              >
                {copiedKey === 'copy-all' ? (
                  <Check className="w-3 h-3 text-emerald-600 dark:text-[#4ade80]" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
                <span>Copiar Todas (3 Redes)</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadAllCaptionsTxt}
                className="px-2.5 py-1.5 rounded-md bg-amber-50 dark:bg-[#050c1d] hover:bg-amber-100 dark:hover:bg-white/10 border border-amber-300 dark:border-blue-500/25 text-[11px] font-bold text-amber-800 dark:text-[#fde047] inline-flex items-center gap-1 cursor-pointer"
              >
                <FileText className="w-3 h-3" />
                <span>Baixar Legendas (.txt)</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
