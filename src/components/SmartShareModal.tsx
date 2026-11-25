import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Share2,
  Download,
  Copy,
  Check,
  Upload,
  Sparkles,
  MessageCircle,
  ExternalLink,
  Film,
  Image as ImageIcon,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';
import type { TruckItem } from '../types';
import {
  SHARE_CARD_ASPECTS,
  SHARE_TONE_LABELS,
  ShareCardAspect,
  ShareCardStyle,
  ShareChannel,
  ShareTone,
  buildSmartSocialCopy,
  buildWhatsAppShareUrl,
  buildFacebookSharerUrl,
  buildShareCardFilename,
  buildShareCardSpecItems,
  formatSharePriceBRL,
  formatShareKm,
} from '../utils/smartShare';
import {
  renderShareCardToCanvas,
  canvasToPngBlob,
} from '../utils/smartShareCardRenderer';
import { generateSmartSocialCopyWithAi } from '../services/geminiService';
import { compressImageFileToDataUrl } from '../utils/memoryOptimization';

interface SmartShareModalProps {
  truck: TruckItem;
  siteSettings: { phone?: string; site_name?: string; email?: string };
  initialPhotoUrl?: string;
  onClose: () => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
  onOpenVideoStudio?: (photoUrl: string) => void;
}

const CHANNEL_TABS: readonly { id: ShareChannel; label: string; hint: string }[] = [
  { id: 'whatsapp', label: 'WhatsApp', hint: 'Conversa, Grupos e Status' },
  { id: 'facebook', label: 'Facebook', hint: 'Feed, Página e Marketplace' },
  { id: 'instagram', label: 'Instagram', hint: 'Feed 4:5, Carrossel e Stories' },
] as const;

const CARD_STYLES: readonly { id: ShareCardStyle; label: string }[] = [
  { id: 'concessionaria', label: 'Concessionária' },
  { id: 'faixa', label: 'Faixa Comercial' },
  { id: 'limpo', label: 'Foto Limpa' },
] as const;

async function resolveImageToDataUrl(url: string): Promise<string | undefined> {
  if (!url) return undefined;
  if (url.startsWith('data:image/')) return url;
  try {
    const res = await fetch(url);
    if (!res.ok) return undefined;
    const blob = await res.blob();
    return await new Promise<string | undefined>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : undefined);
      reader.onerror = () => resolve(undefined);
      reader.readAsDataURL(blob);
    });
  } catch {
    return undefined;
  }
}

export const SmartShareModal: React.FC<SmartShareModalProps> = ({
  truck,
  siteSettings,
  initialPhotoUrl,
  onClose,
  onNotify,
  onOpenVideoStudio,
}) => {
  const listingPhotos = useMemo(() => {
    const urls = (truck.imagens || [])
      .map((img) => img.image_url)
      .filter((u): u is string => Boolean(u));
    if (urls.length > 0) return urls;
    return ['/src/assets/images/truck_actros_white_1794670547112.jpg'];
  }, [truck.imagens]);

  const listingUrl = useMemo(() => {
    if (typeof window === 'undefined') return `https://caminhoesavenda.com/caminhoes/${truck.id}`;
    return `${window.location.origin}/caminhoes/${truck.id}`;
  }, [truck.id]);

  const contactPhone = truck.telefone || truck.whatsapp || siteSettings.phone || '(11) 4002-8922';

  const [channel, setChannel] = useState<ShareChannel>('whatsapp');
  const [tone, setTone] = useState<ShareTone>('direto');
  const [aspect, setAspect] = useState<ShareCardAspect>('4:5');
  const [cardStyle, setCardStyle] = useState<ShareCardStyle>('concessionaria');

  const [selectedPhoto, setSelectedPhoto] = useState<string>(
    initialPhotoUrl || listingPhotos[0]
  );
  const [customPhotos, setCustomPhotos] = useState<string[]>([]);
  const [customHighlight, setCustomHighlight] = useState<string>('');
  const [badgeText, setBadgeText] = useState<string>(
    truck.abaixo_fipe ? 'ABAIXO DA FIPE' : 'PRONTO PARA RODAR'
  );

  const [showPrice, setShowPrice] = useState(true);
  const [showBadge, setShowBadge] = useState(true);
  const [showWhatsapp, setShowWhatsapp] = useState(true);
  const [showQuickCaptionOnCard, setShowQuickCaptionOnCard] = useState(false);
  const [showThumbnails, setShowThumbnails] = useState(true);
  const [showQrCode, setShowQrCode] = useState(true);

  const smartDefault = useMemo(
    () =>
      buildSmartSocialCopy(truck, {
        channel,
        tone,
        listingUrl,
        contactPhone,
        customHighlight,
      }),
    [truck, channel, tone, listingUrl, contactPhone, customHighlight]
  );

  const [quickPhotoText, setQuickPhotoText] = useState(smartDefault.photoQuickCaption);
  const [postText, setPostText] = useState(smartDefault.fullPostText);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiBadgeNote, setAiBadgeNote] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [renderingCard, setRenderingCard] = useState(false);
  const [downloadingPng, setDownloadingPng] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Sync generated local smart copy whenever channel/tone/highlight changes
  useEffect(() => {
    setQuickPhotoText(smartDefault.photoQuickCaption);
    setPostText(smartDefault.fullPostText);
    setAiBadgeNote(null);
    setAiError(null);
  }, [smartDefault]);

  // Close on Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const specsLine = useMemo(() => {
    return [
      `${truck.ano_fabricacao}/${truck.ano_modelo}`,
      formatShareKm(truck.quilometragem),
      truck.tracao || '',
      truck.cambio || '',
    ]
      .filter(Boolean)
      .join(' · ');
  }, [truck]);

  const allPhotos = useMemo(
    () => [...customPhotos, ...listingPhotos],
    [customPhotos, listingPhotos]
  );

  const extraPhotoUrls = useMemo(
    () => allPhotos.filter((url) => url !== selectedPhoto).slice(0, 3),
    [allPhotos, selectedPhoto]
  );

  const structuredSpecItems = useMemo(
    () => buildShareCardSpecItems(truck),
    [truck]
  );

  const yearLabel = useMemo(() => {
    const yearVal = truck.ano_modelo || truck.ano_fabricacao;
    return yearVal ? `Ano ${yearVal}` : '';
  }, [truck.ano_modelo, truck.ano_fabricacao]);

  // Render high-res share card preview whenever photo or visual options change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !selectedPhoto) return;
    let cancelled = false;
    setRenderingCard(true);

    renderShareCardToCanvas(canvas, {
      imageSrc: selectedPhoto,
      extraImageSrcs: extraPhotoUrls,
      aspect,
      style: cardStyle,
      title: truck.titulo,
      yearText: yearLabel,
      priceText: formatSharePriceBRL(truck.preco),
      specsLine,
      specItems: structuredSpecItems,
      locationLine: `${truck.cidade} - ${truck.estado}`,
      quickCaption: customHighlight.trim() || quickPhotoText,
      badgeText,
      whatsappText: contactPhone,
      brandName: siteSettings.site_name || 'Caminhões à Venda',
      listingUrl,
      showPrice,
      showBadge,
      showWhatsapp,
      showQuickCaption: showQuickCaptionOnCard,
      showThumbnails,
      showQrCode,
    })
      .catch(() => {
        if (!cancelled) {
          onNotify('Não foi possível desenhar esta foto no card. Tente outra imagem.', 'warning');
        }
      })
      .finally(() => {
        if (!cancelled) setRenderingCard(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    selectedPhoto,
    extraPhotoUrls,
    aspect,
    cardStyle,
    truck.titulo,
    truck.preco,
    truck.cidade,
    truck.estado,
    yearLabel,
    specsLine,
    structuredSpecItems,
    customHighlight,
    quickPhotoText,
    badgeText,
    contactPhone,
    siteSettings.site_name,
    listingUrl,
    showPrice,
    showBadge,
    showWhatsapp,
    showQuickCaptionOnCard,
    showThumbnails,
    showQrCode,
    onNotify,
  ]);

  const handleChannelSwitch = (nextChannel: ShareChannel) => {
    setChannel(nextChannel);
    if (nextChannel === 'instagram') setAspect('4:5');
    if (nextChannel === 'facebook') setAspect('1:1');
    if (nextChannel === 'whatsapp') setAspect('9:16');
  };

  const handleUploadPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotify('Selecione um arquivo de imagem válido (JPG, PNG ou WebP).', 'warning');
      return;
    }
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 1920, 0.9);
      if (!dataUrl) {
        onNotify('Não foi possível processar a foto selecionada.', 'error');
        return;
      }
      setCustomPhotos((prev) => [dataUrl, ...prev]);
      setSelectedPhoto(dataUrl);
      onNotify('Foto carregada e aplicada na arte de compartilhamento!', 'success');
    } catch {
      onNotify('Não foi possível carregar a foto selecionada.', 'error');
    }
  };

  const handleCopyText = async (text: string, key: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onNotify(`${label} copiado para a área de transferência!`, 'success');
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      onNotify('Não foi possível copiar automaticamente.', 'warning');
    }
  };

  const handleDownloadCardPng = async (): Promise<Blob | null> => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    setDownloadingPng(true);
    try {
      const blob = await canvasToPngBlob(canvas);
      const filename = buildShareCardFilename(truck, channel, aspect);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      onNotify(`Arte baixada (${filename}) pronta para postar!`, 'success');
      return blob;
    } catch {
      onNotify('Não foi possível exportar a arte em PNG.', 'error');
      return null;
    } finally {
      setDownloadingPng(false);
    }
  };

  const handleNativeSharePhotoAndText = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const blob = await canvasToPngBlob(canvas);
      const filename = buildShareCardFilename(truck, channel, aspect);
      const file = new File([blob], filename, { type: 'image/png' });

      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          title: truck.titulo,
          text: postText,
          files: [file],
        });
        onNotify('Compartilhamento com foto e legenda aberto!', 'success');
        return;
      }

      // Desktop/iframe fallback: copy caption + download PNG automatically
      await navigator.clipboard?.writeText(postText).catch(() => {});
      await handleDownloadCardPng();
      onNotify('Legenda copiada e arte PNG baixada — basta anexar no app desejado!', 'info');
    } catch {
      // Ignore user cancellation
    }
  };

  const handleGenerateWithGemini = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const imageDataUrl = await resolveImageToDataUrl(selectedPhoto);
      const result = await generateSmartSocialCopyWithAi({
        channel,
        tone,
        titulo: truck.titulo,
        marca: truck.marca,
        modelo: truck.modelo,
        ano: `${truck.ano_fabricacao}/${truck.ano_modelo}`,
        preco: formatSharePriceBRL(truck.preco),
        quilometragem: formatShareKm(truck.quilometragem),
        cidadeEstado: `${truck.cidade}/${truck.estado}`,
        specs: [truck.motor, truck.cambio, truck.tracao, truck.carroceria, truck.cor]
          .filter(Boolean)
          .join(' · '),
        customHighlight,
        listingUrl,
        contactPhone,
        imageDataUrl,
      });

      if (result.error || !result.caption) {
        setAiError(
          result.error || 'Não foi possível gerar a legenda via IA Gemini neste momento.'
        );
        return;
      }

      const tagsLine =
        channel !== 'whatsapp' && result.hashtags && result.hashtags.length > 0
          ? `\n\n${result.hashtags.join(' ')}`
          : '';

      if (result.photoQuickCaption) {
        setQuickPhotoText(result.photoQuickCaption);
      }
      setPostText(`${result.caption}${tagsLine}`.trim());
      setAiBadgeNote(
        result.usedPhotoVision
          ? 'Texto gerado pela IA analisando a foto e a ficha do veículo'
          : 'Texto gerado pela IA com base na ficha técnica do veículo'
      );
      onNotify('Descrição rápida e legenda reescritas com IA!', 'success');
    } catch {
      setAiError('Erro de conexão ao consultar a IA no servidor.');
    } finally {
      setAiLoading(false);
    }
  };

  const whatsappDirectHref = buildWhatsAppShareUrl(postText);
  const facebookSharerHref = buildFacebookSharerUrl(listingUrl, postText);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="smart-share-title"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
    >
      <div className="bg-white dark:bg-[#071024] border border-slate-200 dark:border-blue-500/30 rounded-2xl w-full max-w-6xl max-h-[94vh] flex flex-col overflow-hidden shadow-2xl text-slate-900 dark:text-white">
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-4 px-5 sm:px-6 py-4 bg-slate-50 dark:bg-[#0b162f] border-b border-slate-200 dark:border-blue-500/20 shrink-0">
          <div className="min-w-0">
            <h2 id="smart-share-title" className="text-base sm:text-lg font-black text-slate-900 dark:text-white flex items-center gap-2 truncate">
              <Share2 className="w-5 h-5 text-[#1877f2] dark:text-[#38bdf8] shrink-0" />
              <span className="truncate">Central Inteligente de Compartilhamento</span>
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 truncate mt-0.5">
              {truck.titulo} · {formatSharePriceBRL(truck.preco)} · Arte pronta + legenda para Facebook, Instagram e WhatsApp
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar central de compartilhamento"
            className="p-2 rounded-xl bg-slate-200/70 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/15 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="overflow-y-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT COLUMN (5 cols): Photo loader & Live High-Res Visual Card */}
          <section
            aria-label="Foto e arte visual para redes sociais"
            className="lg:col-span-5 space-y-4 bg-slate-50 dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/20 rounded-2xl p-4 sm:p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-[#1877f2] dark:text-[#38bdf8]" />
                Arte Visual com Foto (1080p)
              </h3>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-3 py-1.5 rounded-lg bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                Carregar foto
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleUploadPhoto}
                className="hidden"
                aria-label="Carregar foto personalizada do dispositivo"
              />
            </div>

            {/* Canvas Preview (dark cinema stage) */}
            <div className="bg-[#040a18] rounded-xl border border-slate-300 dark:border-blue-500/20 p-3 flex items-center justify-center relative">
              <canvas
                ref={canvasRef}
                data-testid="smart-share-canvas"
                className={`rounded-lg shadow-lg max-w-full ${
                  aspect === '9:16'
                    ? 'max-h-[430px] w-auto'
                    : aspect === '4:5'
                      ? 'max-h-[390px] w-auto'
                      : 'max-h-[340px] w-auto'
                }`}
              />
              {renderingCard && (
                <div className="absolute inset-0 bg-black/45 rounded-xl flex items-center justify-center text-xs font-bold text-white">
                  Atualizando arte...
                </div>
              )}
            </div>

            {/* Photo Picker Strip */}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="font-bold text-slate-600 dark:text-slate-300">
                  Fotos disponíveis ({allPhotos.length}) — clique para trocar no card
                </span>
                {allPhotos.length >= 2 && (
                  <div className="inline-flex rounded-lg bg-slate-200/80 dark:bg-[#071024] p-0.5 border border-slate-200 dark:border-blue-500/25">
                    <button
                      type="button"
                      onClick={() => setShowThumbnails(false)}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold transition cursor-pointer ${
                        !showThumbnails
                          ? 'bg-slate-900 dark:bg-[#1877f2] text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Só 1 Foto
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowThumbnails(true)}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold transition cursor-pointer ${
                        showThumbnails
                          ? 'bg-slate-900 dark:bg-[#1877f2] text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      +3 Fotos
                    </button>
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {allPhotos.map((url, idx) => {
                  const active = url === selectedPhoto;
                  return (
                    <button
                      key={`${url.slice(0, 32)}-${idx}`}
                      type="button"
                      onClick={() => setSelectedPhoto(url)}
                      aria-label={`Selecionar foto ${idx + 1} para a arte`}
                      className={`w-16 h-12 rounded-lg overflow-hidden shrink-0 border-2 cursor-pointer transition ${
                        active
                          ? 'border-[#1877f2] dark:border-[#38bdf8] opacity-100'
                          : 'border-transparent opacity-65 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={url}
                        alt={`Foto ${idx + 1} de ${truck.titulo}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Primary Visual Export Actions (Above the fold right below photo strip) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                disabled={downloadingPng}
                data-testid="download-share-png-btn"
                onClick={() => void handleDownloadCardPng()}
                className="px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Download className="w-4 h-4 shrink-0" />
                {downloadingPng ? 'Exportando...' : 'Baixar Arte PNG'}
              </button>
              <button
                type="button"
                onClick={() => void handleNativeSharePhotoAndText()}
                className="px-3.5 py-2.5 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Share2 className="w-4 h-4 shrink-0" />
                Enviar Foto + Texto
              </button>
            </div>

            {/* Aspect Ratio & Style Controls */}
            <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-blue-500/15">
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block">Proporção do Card</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(Object.keys(SHARE_CARD_ASPECTS) as ShareCardAspect[]).map((key) => {
                    const info = SHARE_CARD_ASPECTS[key];
                    const active = aspect === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setAspect(key)}
                        className={`px-2 py-2 rounded-lg text-xs font-bold border transition cursor-pointer ${
                          active
                            ? 'bg-[#1d4ed8] border-blue-500 dark:border-blue-400 text-white'
                            : 'bg-white dark:bg-[#071024] border-slate-200 dark:border-blue-500/25 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <span className="block">{info.label}</span>
                        <span className="block text-[10px] font-mono opacity-80">
                          {info.width}×{info.height}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block">Estilo da Arte</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {CARD_STYLES.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      aria-pressed={cardStyle === st.id}
                      onClick={() => setCardStyle(st.id)}
                      className={`px-2 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                        cardStyle === st.id
                          ? 'bg-blue-50 dark:bg-sky-500/20 border-[#1877f2] dark:border-[#38bdf8] text-[#1877f2] dark:text-white'
                          : 'bg-white dark:bg-[#071024] border-slate-200 dark:border-blue-500/25 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs text-slate-700 dark:text-slate-200 pt-1">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showPrice}
                    onChange={(e) => setShowPrice(e.target.checked)}
                    className="accent-[#1877f2] dark:accent-[#38bdf8]"
                  />
                  Mostrar preço
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showWhatsapp}
                    onChange={(e) => setShowWhatsapp(e.target.checked)}
                    className="accent-[#1877f2] dark:accent-[#38bdf8]"
                  />
                  Mostrar WhatsApp
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showQuickCaptionOnCard}
                    onChange={(e) => setShowQuickCaptionOnCard(e.target.checked)}
                    className="accent-[#1877f2] dark:accent-[#38bdf8]"
                  />
                  Descrição na foto
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showBadge}
                    onChange={(e) => setShowBadge(e.target.checked)}
                    className="accent-[#1877f2] dark:accent-[#38bdf8]"
                  />
                  Selo no topo
                </label>
                {allPhotos.length >= 2 && (
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showThumbnails}
                      onChange={(e) => setShowThumbnails(e.target.checked)}
                      className="accent-[#1877f2] dark:accent-[#38bdf8]"
                    />
                    Miniaturas extras
                  </label>
                )}
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showQrCode}
                    onChange={(e) => setShowQrCode(e.target.checked)}
                    className="accent-[#1877f2] dark:accent-[#38bdf8]"
                  />
                  QR Code do anúncio
                </label>
              </div>

              {showBadge && (
                <div>
                  <label htmlFor="share-badge-input" className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Texto do selo na arte
                  </label>
                  <input
                    id="share-badge-input"
                    type="text"
                    maxLength={24}
                    value={badgeText}
                    onChange={(e) => setBadgeText(e.target.value)}
                    placeholder="Ex: REVISADO, ABAIXO DA FIPE..."
                    className="w-full bg-white dark:bg-[#071024] border border-slate-200 dark:border-blue-500/30 rounded-lg px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#1877f2] dark:focus:border-[#38bdf8]"
                  />
                </div>
              )}

              {onOpenVideoStudio && (
                <button
                  type="button"
                  onClick={() => onOpenVideoStudio(selectedPhoto)}
                  className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-[#071024] hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/30 text-[#1877f2] dark:text-sky-300 hover:text-slate-900 dark:hover:text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Film className="w-4 h-4 shrink-0" />
                  Animar esta foto em Vídeo MP4 (Reels / Facebook)
                </button>
              )}
            </div>
          </section>

          {/* RIGHT COLUMN (7 cols): AI & Channel Copy Generator */}
          <section
            aria-label="Legendas inteligentes para Facebook, Instagram e WhatsApp"
            className="lg:col-span-7 space-y-4 bg-slate-50 dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/20 rounded-2xl p-4 sm:p-5"
          >
            {/* Channel Tabs */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Canal de Publicação e Inteligência de Texto
                </h3>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {CHANNEL_TABS.find((c) => c.id === channel)?.hint}
                </span>
              </div>

              <div
                role="tablist"
                aria-label="Escolher rede social para compartilhar"
                className="grid grid-cols-3 gap-1.5 p-1 bg-slate-200/70 dark:bg-[#071024] border border-slate-200 dark:border-blue-500/25 rounded-xl"
              >
                {CHANNEL_TABS.map((tab) => {
                  const active = channel === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => handleChannelSwitch(tab.id)}
                      className={`py-2 px-3 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                        active
                          ? tab.id === 'whatsapp'
                            ? 'bg-emerald-600 text-white shadow'
                            : tab.id === 'facebook'
                              ? 'bg-[#1877f2] text-white shadow'
                              : 'bg-sky-600 text-white shadow'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-white/5'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Tone Selector + Highlight Input */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="share-tone-select" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Estilo da Descrição
                </label>
                <select
                  id="share-tone-select"
                  value={tone}
                  onChange={(e) => setTone(e.target.value as ShareTone)}
                  className="w-full bg-white dark:bg-[#071024] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white font-semibold focus:outline-none focus:border-[#1877f2] dark:focus:border-[#38bdf8]"
                >
                  {(Object.keys(SHARE_TONE_LABELS) as ShareTone[]).map((t) => (
                    <option key={t} value={t}>
                      {SHARE_TONE_LABELS[t].label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="share-highlight-input" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Diferencial opcional (vai na legenda)
                </label>
                <input
                  id="share-highlight-input"
                  type="text"
                  value={customHighlight}
                  onChange={(e) => setCustomHighlight(e.target.value)}
                  placeholder="Ex: Pneus novos, único dono, aceito troca..."
                  className="w-full bg-white dark:bg-[#071024] border border-slate-200 dark:border-blue-500/30 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1877f2] dark:focus:border-[#38bdf8]"
                />
              </div>
            </div>

            {/* AI Multimodal Refinement Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-white dark:bg-[#071024] border border-slate-200 dark:border-blue-500/25">
              <div className="space-y-0.5">
                <div className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-amber-500 dark:text-[#fde047]" />
                  Reescrever com IA analisando a foto selecionada
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                  {aiBadgeNote ||
                    'A IA lê detalhes visuais da foto (cabine, carroceria, cor e conservação) e personaliza a legenda para o canal.'}
                </p>
              </div>
              <button
                type="button"
                disabled={aiLoading}
                onClick={() => void handleGenerateWithGemini()}
                className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-slate-950 text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                {aiLoading ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Analisando foto...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" /> Melhorar com IA
                  </>
                )}
              </button>
            </div>

            {aiError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-300 dark:border-amber-500/35 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  {aiError} A legenda inteligente local continua pronta abaixo para uso imediato.
                </span>
              </div>
            )}

            {/* Quick Photo Caption Box */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="quick-photo-caption" className="text-xs font-extrabold text-slate-900 dark:text-white">
                  Descrição Rápida para Foto (Status / Álbum / Carrossel)
                </label>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopyText(quickPhotoText, 'quick', 'Descrição rápida da foto')
                  }
                  className="text-xs font-bold text-[#1877f2] dark:text-[#38bdf8] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedKey === 'quick' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" /> Copiar curta
                    </>
                  )}
                </button>
              </div>
              <textarea
                id="quick-photo-caption"
                rows={2}
                value={quickPhotoText}
                onChange={(e) => setQuickPhotoText(e.target.value)}
                className="w-full bg-white dark:bg-[#071024] border border-slate-200 dark:border-blue-500/30 rounded-xl p-3 text-xs text-slate-800 dark:text-slate-100 leading-relaxed focus:outline-none focus:border-[#1877f2] dark:focus:border-[#38bdf8]"
              />
            </div>

            {/* Full Channel Caption Box */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="full-social-caption" className="text-xs font-extrabold text-slate-900 dark:text-white">
                  Legenda Completa para {CHANNEL_TABS.find((c) => c.id === channel)?.label}
                </label>
                <div className="flex items-center gap-3">
                  <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {postText.length} caracteres
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyText(postText, 'full', 'Legenda completa')}
                    className="text-xs font-bold text-[#1877f2] dark:text-[#38bdf8] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    {copiedKey === 'full' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> Copiado
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" /> Copiar legenda
                      </>
                    )}
                  </button>
                </div>
              </div>
              <textarea
                id="full-social-caption"
                rows={8}
                value={postText}
                onChange={(e) => setPostText(e.target.value)}
                className="w-full bg-white dark:bg-[#071024] border border-slate-200 dark:border-blue-500/30 rounded-xl p-3.5 text-xs text-slate-800 dark:text-slate-100 leading-relaxed font-sans focus:outline-none focus:border-[#1877f2] dark:focus:border-[#38bdf8]"
              />
            </div>

            {/* Direct Channel Share Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-200 dark:border-blue-500/15">
              <a
                href={whatsappDirectHref}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2.5 rounded-xl bg-[#25d366] hover:bg-[#1fb857] text-slate-950 text-xs font-black inline-flex items-center justify-center gap-2 transition-colors"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                Compartilhar no WhatsApp
              </a>

              <a
                href={facebookSharerHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  navigator.clipboard?.writeText(postText).catch(() => {});
                  onNotify('Legenda copiada! Cole no post do Facebook aberto na nova aba.', 'info');
                }}
                className="px-4 py-2.5 rounded-xl bg-[#1877f2] hover:bg-[#1565d8] text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <ExternalLink className="w-4 h-4 shrink-0" />
                Compartilhar no Facebook
              </a>

              <button
                type="button"
                onClick={async () => {
                  await handleCopyText(postText, 'ig-kit', 'Legenda do Instagram');
                  await handleDownloadCardPng();
                }}
                className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Download className="w-4 h-4 shrink-0" />
                Kit Instagram (Copiar + Baixar Arte)
              </button>

              <button
                type="button"
                onClick={() => void handleCopyText(listingUrl, 'link', 'Link do anúncio')}
                className="px-4 py-2.5 rounded-xl bg-white dark:bg-[#071024] hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-300 dark:border-blue-500/30 text-slate-800 dark:text-slate-100 text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                {copiedKey === 'link' ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" /> Link Copiado
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 shrink-0" /> Copiar Link do Anúncio
                  </>
                )}
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
