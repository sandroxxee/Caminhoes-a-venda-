import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Download,
  Copy,
  Check,
  MessageCircle,
  Share2,
  Upload,
  RefreshCw,
  Video,
  Link2,
  RotateCcw,
} from 'lucide-react';
import type { TruckItem } from '../types';
import type { SiteSettings } from '../utils/siteAppearance';
import {
  EXTRA_SPEC_COLUMN_PRESETS,
  SHARE_CALL_PHRASE_PRESETS,
  SHARE_CARD_ASPECTS,
  SHARE_TONE_LABELS,
  ShareCardAspect,
  ShareCardStyle,
  ShareTone,
  buildDefaultCallPhrase,
  buildQuickPhotoCaption,
  buildShareCardFilename,
  buildShareCardSpecItems,
  buildSmartSocialCopy,
  buildTruckListingUrl,
  buildWhatsAppShareUrl,
  formatShareKm,
  formatSharePriceBRL,
} from '../utils/smartShare';
import {
  LabeledSpecCell,
  buildEssentialSpecs,
  buildLabeledSpecsForTeste1,
  buildOportunidadeSpecs,
  buildPhotoBottomLeftSpecs,
  canvasToPngBlob,
  renderShareCardToCanvas,
} from '../utils/smartShareCardRenderer';

interface SmartShareModalProps {
  truck: TruckItem;
  siteSettings?: SiteSettings;
  initialPhotoUrl?: string;
  onClose: () => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
  onOpenVideoStudio?: (photoUrl: string) => void;
}

const ASPECT_OPTIONS: Array<{ id: ShareCardAspect; label: string; size: string }> = [
  { id: '1:1', label: 'Quadrado 1:1', size: '1080×1080' },
  { id: '4:5', label: 'Retrato 4:5', size: '1080×1350' },
  { id: '9:16', label: 'Vertical 9:16', size: '1080×1920' },
];

const CARD_STYLES: Array<{ id: ShareCardStyle; label: string; subtitle: string }> = [
  { id: 'oportunidade', label: 'Modelo Oportunidade', subtitle: 'Quadrada 1:1 · 4 Ícones & WhatsApp' },
  { id: 'teste1', label: 'Estilo Teste 1', subtitle: 'Ficha Completa Clara (3 Colunas)' },
  { id: 'essencial', label: 'Modelo Essencial', subtitle: 'Ano · Modelo · Carroceria · Disponível' },
  { id: 'limpo', label: 'Foto Limpa', subtitle: 'Ficha Escura' },
];

export const SmartShareModal: React.FC<SmartShareModalProps> = ({
  truck,
  siteSettings,
  initialPhotoUrl,
  onClose,
  onNotify,
  onOpenVideoStudio,
}) => {
  const photos = useMemo(() => {
    const list = (truck.imagens || [])
      .map((img) => img.image_url)
      .filter((u): u is string => Boolean(u && u.trim()));
    if (initialPhotoUrl && !list.includes(initialPhotoUrl)) {
      return [initialPhotoUrl, ...list];
    }
    return list;
  }, [truck.imagens, initialPhotoUrl]);

  const defaultYearText = `${truck.ano_fabricacao}/${truck.ano_modelo}`;
  const defaultPriceText = truck.preco > 0 ? formatSharePriceBRL(truck.preco) : 'Sob consulta';
  const defaultCarroceriaText = truck.carroceria?.trim() || 'Consultar';
  const defaultLocationLine = `${truck.cidade}/${truck.estado}`;
  const defaultContactPhone = truck.whatsapp || truck.telefone || siteSettings?.phone || '';

  const specItems = useMemo(() => buildShareCardSpecItems(truck), [truck]);
  const specsLine = useMemo(
    () =>
      [
        defaultYearText,
        formatShareKm(truck.quilometragem),
        truck.tracao || truck.cambio || '',
      ]
        .filter(Boolean)
        .join(' · '),
    [defaultYearText, truck.quilometragem, truck.tracao, truck.cambio]
  );

  const defaultPhotoBottomLeft = useMemo(
    () =>
      buildPhotoBottomLeftSpecs({
        title: truck.titulo,
        tracaoText: truck.tracao,
        combustivelText: truck.combustivel || 'Diesel',
        cambioText: truck.cambio,
        specsLine,
        specItems,
      }),
    [truck.titulo, truck.tracao, truck.combustivel, truck.cambio, specsLine, specItems]
  );

  const buildInitialColumnsForStyle = (
    style: ShareCardStyle,
    yearVal: string,
    bodyVal: string
  ): LabeledSpecCell[] => {
    if (style === 'oportunidade') {
      return buildOportunidadeSpecs({
        yearText: yearVal,
        kmText: formatShareKm(truck.quilometragem),
        carroceriaText: bodyVal !== 'Consultar' ? bodyVal : truck.carroceria || 'Consultar',
        locationLine: defaultLocationLine,
      });
    }
    if (style === 'essencial') {
      return buildEssentialSpecs({
        yearText: yearVal,
        carroceriaText: bodyVal,
        availabilityText: 'Disponível à venda',
        locationLine: defaultLocationLine,
        showLocation: false,
      });
    }
    const auto = buildLabeledSpecsForTeste1({
      style,
      title: truck.titulo,
      yearText: yearVal,
      kmText: formatShareKm(truck.quilometragem),
      cambioText: truck.cambio,
      carroceriaText: bodyVal !== 'Consultar' ? bodyVal : truck.carroceria,
      motorText: truck.motor,
      corText: truck.cor,
      specsLine,
      specItems,
      locationLine: defaultLocationLine,
      showSpecs: true,
      showLocation: true,
    });
    const padded: LabeledSpecCell[] = [...auto];
    if (padded.length < 2) {
      padded.push({ label: 'CONDIÇÃO DOS PNEUS', value: 'Seminovos' });
    }
    if (padded.length < 3) {
      padded.push({ label: 'INTERIOR', value: 'Ok' });
    }
    return padded.slice(0, 3);
  };

  const [selectedPhoto, setSelectedPhoto] = useState<string>(initialPhotoUrl || photos[0] || '');
  const [uploadedPhotos, setUploadedPhotos] = useState<string[]>([]);
  const [aspect, setAspect] = useState<ShareCardAspect>('1:1');
  const [cardStyle, setCardStyle] = useState<ShareCardStyle>('oportunidade');

  // Editable Art Texts (allows editing or adding information not present in the original listing)
  const [artTitle, setArtTitle] = useState<string>(truck.titulo);
  const [artBadge, setArtBadge] = useState<string>(() =>
    truck.abaixo_fipe ? 'OPORTUNIDADE ABAIXO DA FIPE' : 'OPORTUNIDADE'
  );
  const [artTopRightAttributes, setArtTopRightAttributes] = useState<string>(
    'ROBUSTEZ • DESEMPENHO • CONFIANÇA'
  );
  const [callPhrase, setCallPhrase] = useState<string>(() => buildDefaultCallPhrase(truck));
  const [artYear, setArtYear] = useState<string>(defaultYearText);
  const [artCarroceria, setArtCarroceria] = useState<string>(defaultCarroceriaText);
  const [artAvailability, setArtAvailability] = useState<string>('Disponível à venda');
  const [artPrice, setArtPrice] = useState<string>(defaultPriceText);
  const [artPhotoBottomLeft, setArtPhotoBottomLeft] = useState<string>(defaultPhotoBottomLeft);
  const [artWhatsappPhone, setArtWhatsappPhone] = useState<string>(defaultContactPhone);
  const [artWhatsappHeadline, setArtWhatsappHeadline] = useState<string>(
    'Consulte disponibilidade e agende uma visita.'
  );
  const [customColumns, setCustomColumns] = useState<LabeledSpecCell[]>(() =>
    buildInitialColumnsForStyle('oportunidade', defaultYearText, defaultCarroceriaText)
  );
  const [activeColumnSlot, setActiveColumnSlot] = useState<number>(1);

  const [tone, setTone] = useState<ShareTone>('direto');
  const [customHighlight, setCustomHighlight] = useState('');

  // Element toggles on the card
  const [showPrice, setShowPrice] = useState(false);
  const [showCallPhrase, setShowCallPhrase] = useState(true);
  const [showSpecs, setShowSpecs] = useState(true);
  const [showLocation, setShowLocation] = useState(true);
  const [showWhatsapp, setShowWhatsapp] = useState(true);
  const [showBadge, setShowBadge] = useState(true);
  const [showQrCode, setShowQrCode] = useState(false);

  // Caption editing
  const [editedCaption, setEditedCaption] = useState('');
  const [isCaptionEdited, setIsCaptionEdited] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Canvas rendering state
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [rendering, setRendering] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);

  const allPhotos = useMemo(() => [...uploadedPhotos, ...photos], [uploadedPhotos, photos]);

  useEffect(() => {
    if (!selectedPhoto && allPhotos[0]) {
      setSelectedPhoto(allPhotos[0]);
    }
  }, [allPhotos, selectedPhoto]);

  // Switch between Modelo Oportunidade (1:1), Ficha Completa, Modelo Essencial, and Foto Limpa
  const handleSelectStyle = (nextStyle: ShareCardStyle) => {
    setCardStyle(nextStyle);
    if (nextStyle === 'oportunidade') {
      setAspect('1:1');
      setShowPrice(false);
      setArtBadge(truck.abaixo_fipe ? 'OPORTUNIDADE ABAIXO DA FIPE' : 'OPORTUNIDADE');
      setCustomColumns(buildInitialColumnsForStyle('oportunidade', artYear, artCarroceria));
    } else if (nextStyle === 'essencial') {
      setShowPrice(true);
      setArtBadge('DISPONÍVEL À VENDA');
      setCustomColumns([
        { label: 'ANO / MODELO', value: artYear || defaultYearText },
        { label: 'CARROCERIA', value: artCarroceria || 'Baú / Consultar' },
        { label: 'SITUAÇÃO', value: artAvailability || 'Disponível à venda' },
      ]);
    } else {
      setShowPrice(true);
      if (artBadge === 'DISPONÍVEL À VENDA' || artBadge === 'OPORTUNIDADE') {
        setArtBadge(
          truck.abaixo_fipe ? 'OPORTUNIDADE ABAIXO DA FIPE' : 'OPORTUNIDADE PARA SUA OPERAÇÃO'
        );
      }
      setCustomColumns(buildInitialColumnsForStyle(nextStyle, artYear, artCarroceria));
    }
  };

  // Close on Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const listingUrl = useMemo(() => {
    const origin =
      typeof window !== 'undefined' && window.location.origin
        ? window.location.origin
        : 'https://caminhoesavenda.com';
    return buildTruckListingUrl(truck, origin);
  }, [truck]);

  const autoCopy = useMemo(
    () =>
      buildSmartSocialCopy(truck, {
        channel: 'whatsapp',
        tone,
        listingUrl,
        contactPhone: artWhatsappPhone,
        customHighlight,
      }),
    [truck, tone, listingUrl, artWhatsappPhone, customHighlight]
  );

  useEffect(() => {
    if (!isCaptionEdited) {
      setEditedCaption(autoCopy.caption);
    }
  }, [autoCopy.caption, isCaptionEdited]);

  const activeCaption = isCaptionEdited ? editedCaption : autoCopy.caption;

  const extraPhotosForEditorial = useMemo(
    () => allPhotos.filter((u) => u !== selectedPhoto).slice(0, 3),
    [allPhotos, selectedPhoto]
  );

  // Sync columns when user edits Ano, Carroceria, or Disponibilidade in Essential or Oportunidade Mode
  useEffect(() => {
    if (cardStyle === 'essencial') {
      setCustomColumns([
        { label: 'ANO / MODELO', value: artYear || defaultYearText },
        { label: 'CARROCERIA', value: artCarroceria || 'Consultar' },
        { label: 'SITUAÇÃO', value: artAvailability || 'Disponível à venda' },
      ]);
    } else if (cardStyle === 'oportunidade') {
      setCustomColumns((prev) => {
        if (prev.length !== 4) {
          return buildInitialColumnsForStyle('oportunidade', artYear, artCarroceria);
        }
        return [
          { ...prev[0], value: artYear || defaultYearText },
          prev[1],
          { ...prev[2], value: artCarroceria || 'Consultar' },
          prev[3],
        ];
      });
    }
  }, [cardStyle, artYear, artCarroceria, artAvailability, defaultYearText]);

  // Render live canvas preview
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !selectedPhoto) return;
    let cancelled = false;
    setRendering(true);
    setRenderError(null);

    const timer = window.setTimeout(() => {
      void renderShareCardToCanvas(canvas, {
        imageSrc: selectedPhoto,
        extraImageSrcs: extraPhotosForEditorial,
        aspect,
        style: cardStyle,
        title: artTitle,
        marca: truck.marca,
        modelo: truck.modelo,
        callPhrase,
        yearText: artYear,
        priceText: artPrice,
        kmText: formatShareKm(truck.quilometragem),
        tracaoText: truck.tracao,
        combustivelText: truck.combustivel || 'Diesel',
        cambioText: truck.cambio,
        carroceriaText: artCarroceria,
        motorText: truck.motor,
        corText: truck.cor,
        availabilityText: artAvailability,
        topRightAttributesText: artTopRightAttributes,
        customPhotoBottomLeftLine: artPhotoBottomLeft,
        customLabeledSpecs: customColumns,
        whatsappHeadlineText: artWhatsappHeadline,
        specsLine,
        specItems,
        locationLine: defaultLocationLine,
        quickCaption: buildQuickPhotoCaption(truck, customHighlight),
        badgeText: artBadge,
        whatsappText: artWhatsappPhone,
        brandName: 'Caminhões à Venda',
        listingUrl,
        showPrice,
        showBadge,
        showWhatsapp,
        showQuickCaption: false,
        showCallPhrase,
        showSpecs,
        showLocation,
        showQrCode,
      })
        .catch((err: unknown) => {
          if (!cancelled) {
            setRenderError(
              err instanceof Error ? err.message : 'Não foi possível montar a imagem.'
            );
          }
        })
        .finally(() => {
          if (!cancelled) setRendering(false);
        });
    }, 80);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    selectedPhoto,
    extraPhotosForEditorial,
    aspect,
    cardStyle,
    artTitle,
    artBadge,
    artTopRightAttributes,
    callPhrase,
    artYear,
    artCarroceria,
    artAvailability,
    artPrice,
    artPhotoBottomLeft,
    artWhatsappPhone,
    artWhatsappHeadline,
    customColumns,
    truck,
    specsLine,
    specItems,
    defaultLocationLine,
    customHighlight,
    listingUrl,
    showPrice,
    showBadge,
    showWhatsapp,
    showCallPhrase,
    showSpecs,
    showLocation,
    showQrCode,
  ]);

  const maxColumnsForStyle = cardStyle === 'oportunidade' ? 4 : 3;

  const handleUpdateCustomColumn = (idx: number, field: 'label' | 'value', val: string) => {
    setCustomColumns((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], [field]: val };
      return next;
    });
  };

  const handleApplyExtraPreset = (label: string, value: string) => {
    const maxSlot = maxColumnsForStyle - 1;
    const targetIdx = Math.min(maxSlot, Math.max(0, activeColumnSlot));
    setCustomColumns((prev) => {
      const next = [...prev];
      next[targetIdx] = { label, value };
      return next;
    });
    setActiveColumnSlot((prev) => (prev >= maxSlot ? 1 : prev + 1));
  };

  const handleResetArtFields = () => {
    setArtTitle(truck.titulo);
    setArtYear(defaultYearText);
    setArtCarroceria(defaultCarroceriaText);
    setArtAvailability('Disponível à venda');
    setArtPrice(defaultPriceText);
    setArtPhotoBottomLeft(defaultPhotoBottomLeft);
    setArtTopRightAttributes('ROBUSTEZ • DESEMPENHO • CONFIANÇA');
    setArtWhatsappPhone(defaultContactPhone);
    setArtWhatsappHeadline('Consulte disponibilidade e agende uma visita.');
    setCallPhrase(buildDefaultCallPhrase(truck));
    setArtBadge(
      cardStyle === 'essencial'
        ? 'DISPONÍVEL À VENDA'
        : cardStyle === 'oportunidade'
          ? truck.abaixo_fipe
            ? 'OPORTUNIDADE ABAIXO DA FIPE'
            : 'OPORTUNIDADE'
          : truck.abaixo_fipe
            ? 'OPORTUNIDADE ABAIXO DA FIPE'
            : 'OPORTUNIDADE PARA SUA OPERAÇÃO'
    );
    setCustomColumns(
      buildInitialColumnsForStyle(cardStyle, defaultYearText, defaultCarroceriaText)
    );
    onNotify('Textos da arte restaurados com os dados originais do anúncio.', 'info');
  };

  const handleCopy = async (text: string, key: string, label: string) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      }
      setCopiedKey(key);
      onNotify(`${label} copiado!`, 'success');
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      onNotify('Não foi possível copiar automaticamente.', 'warning');
    }
  };

  const handleDownloadPng = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const blob = await canvasToPngBlob(canvas);
      const url = URL.createObjectURL(blob);
      const filename = buildShareCardFilename(truck, 'instagram', aspect);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      onNotify(
        `Arte salva (${SHARE_CARD_ASPECTS[aspect].width}×${SHARE_CARD_ASPECTS[aspect].height})!`,
        'success'
      );
    } catch {
      onNotify('Não foi possível baixar a imagem PNG.', 'error');
    }
  };

  const handleNativeShare = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const blob = await canvasToPngBlob(canvas);
      const filename = buildShareCardFilename(truck, 'whatsapp', aspect);
      const file = new File([blob], filename, { type: 'image/png' });

      if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: artTitle,
          text: activeCaption,
          files: [file],
        });
        onNotify('Foto e legenda enviadas para o aplicativo de compartilhamento!', 'success');
        return;
      }

      await handleDownloadPng();
      await handleCopy(activeCaption, 'share-fallback', 'Legenda');
      onNotify('PNG baixado e legenda copiada — basta anexar e colar!', 'info');
    } catch {
      onNotify('Compartilhamento cancelado.', 'info');
    }
  };

  const handleUploadPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setUploadedPhotos((prev) => [reader.result as string, ...prev]);
        setSelectedPhoto(reader.result);
        onNotify('Foto carregada na arte!', 'success');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Kit Foto e Legenda"
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white dark:bg-[#0b1936] border border-slate-200 dark:border-blue-500/30 rounded-2xl shadow-2xl w-full max-w-6xl max-h-[95vh] flex flex-col overflow-hidden">
        {/* Clean Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-blue-500/20 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white truncate">
              Kit Foto + Legenda · Editor Completo da Arte
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              Edite qualquer texto ou adicione informações extras que não estão no anúncio
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleResetArtFields}
              className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-[#060f24] hover:bg-slate-200 dark:hover:bg-blue-950/60 text-xs font-bold text-slate-700 dark:text-slate-300 inline-flex items-center gap-1 transition cursor-pointer"
              title="Restaurar dados originais do anúncio"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restaurar Dados</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar janela"
              className="p-2 rounded-xl bg-slate-100 dark:bg-[#060f24] hover:bg-slate-200 dark:hover:bg-blue-950/60 text-slate-600 dark:text-slate-300 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 2-Column Content */}
        <div className="overflow-y-auto p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* LEFT: Live Canvas + Resolution + Style Switcher + Photo Picker */}
          <div className="lg:col-span-6 space-y-4">
            {/* Live Preview Stage */}
            <div className="relative rounded-2xl bg-slate-950 border border-slate-800 p-3 flex items-center justify-center min-h-[320px] sm:min-h-[380px]">
              <canvas
                ref={canvasRef}
                data-testid="smart-share-canvas"
                className="max-w-full max-h-[440px] w-auto h-auto rounded-xl shadow-lg object-contain"
              />
              {rendering && (
                <div className="absolute inset-0 bg-slate-950/50 rounded-2xl flex items-center justify-center">
                  <div className="flex items-center gap-2 bg-slate-900/90 text-white px-3.5 py-2 rounded-xl text-xs font-bold border border-white/10">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Atualizando arte...</span>
                  </div>
                </div>
              )}
              {renderError && !rendering && (
                <p className="text-xs text-rose-300 text-center px-4">{renderError}</p>
              )}
            </div>

            {/* Resolution Switcher */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Resolução da Tela
              </span>
              <div className="grid grid-cols-3 gap-2">
                {ASPECT_OPTIONS.map((opt) => {
                  const active = aspect === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setAspect(opt.id)}
                      className={`px-2.5 py-2 rounded-xl border text-center transition cursor-pointer ${
                        active
                          ? 'bg-[#1877f2] text-white border-[#1877f2] shadow-sm'
                          : 'bg-slate-50 dark:bg-[#060f24] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-blue-500/25 hover:border-blue-400'
                      }`}
                    >
                      <div className="text-xs font-extrabold">{opt.label}</div>
                      <div
                        className={`text-[10px] font-semibold ${
                          active ? 'text-blue-100' : 'text-slate-400'
                        }`}
                      >
                        {opt.size}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Art Style Switcher: Modelo Oportunidade (1:1) | Ficha Completa Clara | Modelo Essencial | Foto Limpa */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Estilo / Modelo da Arte
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {CARD_STYLES.map((st) => {
                  const active = cardStyle === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      data-testid={`share-style-${st.id}`}
                      onClick={() => handleSelectStyle(st.id)}
                      className={`px-3 py-2.5 rounded-xl border text-left transition cursor-pointer ${
                        active
                          ? 'bg-[#0a1633] dark:bg-blue-600 text-white border-[#1877f2] shadow-sm'
                          : 'bg-slate-50 dark:bg-[#060f24] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-blue-500/25 hover:border-blue-400'
                      }`}
                    >
                      <div className="text-xs font-extrabold">{st.label}</div>
                      <div
                        className={`text-[10px] font-semibold ${
                          active ? 'text-blue-200' : 'text-slate-400'
                        }`}
                      >
                        {st.subtitle}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Element Visibility Toggles */}
            <div className="rounded-xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 p-3 space-y-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Mostrar / Ocultar Blocos
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { label: 'Preço', value: showPrice, toggle: () => setShowPrice((v) => !v) },
                    {
                      label: cardStyle === 'oportunidade' ? 'Ficha 4 Colunas' : 'Ficha 3 Colunas',
                      value: showSpecs,
                      toggle: () => setShowSpecs((v) => !v),
                    },
                    { label: 'Frase Chamada', value: showCallPhrase, toggle: () => setShowCallPhrase((v) => !v) },
                    { label: 'WhatsApp', value: showWhatsapp, toggle: () => setShowWhatsapp((v) => !v) },
                    { label: 'Selo Topo', value: showBadge, toggle: () => setShowBadge((v) => !v) },
                    { label: 'QR Code', value: showQrCode, toggle: () => setShowQrCode((v) => !v) },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={item.toggle}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer text-center truncate ${
                      item.value
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35'
                        : 'bg-white dark:bg-[#0b1936] text-slate-500 dark:text-slate-400 border-slate-200 dark:border-blue-500/20'
                    }`}
                  >
                    {item.value ? '✓ ' : ''}
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Photo Picker + Upload */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Foto da Arte ({allPhotos.length})
                </span>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1877f2] hover:underline cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Trocar por outra foto</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleUploadPhoto}
                  className="hidden"
                />
              </div>
              {allPhotos.length > 0 && (
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {allPhotos.slice(0, 8).map((url, idx) => (
                    <button
                      key={`${url.slice(0, 32)}-${idx}`}
                      type="button"
                      onClick={() => setSelectedPhoto(url)}
                      className={`relative w-14 h-14 rounded-xl overflow-hidden shrink-0 border-2 transition cursor-pointer ${
                        selectedPhoto === url
                          ? 'border-[#1877f2] ring-2 ring-[#1877f2]/30'
                          : 'border-slate-200 dark:border-blue-500/25 opacity-75 hover:opacity-100'
                      }`}
                    >
                      <img src={url} alt={`Foto ${idx + 1}`} className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: Editable Art Texts (even fields not in listing!) + Caption + Share Actions */}
          <div className="lg:col-span-6 flex flex-col justify-between gap-4">
            <div className="space-y-3.5">
              {/* 1. Editable Core Truck Info on the Art */}
              <div className="rounded-xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    1. Editar Textos Principais da Arte
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-blue-500/15 text-[#1877f2] dark:text-blue-300">
                    Livre p/ editar
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-extrabold uppercase text-slate-500 dark:text-slate-400 mb-1">
                      Modelo / Título do Caminhão
                    </label>
                    <input
                      type="text"
                      value={artTitle}
                      onChange={(e) => setArtTitle(e.target.value)}
                      placeholder="Ex.: Ford Cargo 1119"
                      className="w-full rounded-lg bg-white dark:bg-[#0b1936] border border-slate-200 dark:border-blue-500/30 px-2.5 py-1.5 text-xs font-bold text-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-extrabold uppercase text-slate-500 dark:text-slate-400 mb-1">
                      {cardStyle === 'oportunidade' ? 'Selo Azul do Topo' : 'Selo Amarelo do Topo'}
                    </label>
                    <input
                      type="text"
                      value={artBadge}
                      onChange={(e) => setArtBadge(e.target.value)}
                      placeholder={
                        cardStyle === 'oportunidade'
                          ? 'Ex.: OPORTUNIDADE'
                          : 'Ex.: OPORTUNIDADE PARA SUA OPERAÇÃO'
                      }
                      className="w-full rounded-lg bg-white dark:bg-[#0b1936] border border-slate-200 dark:border-blue-500/30 px-2.5 py-1.5 text-xs font-bold text-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-extrabold uppercase text-slate-500 dark:text-slate-400 mb-1">
                      Ano Modelo
                    </label>
                    <input
                      type="text"
                      value={artYear}
                      onChange={(e) => setArtYear(e.target.value)}
                      placeholder="Ex.: 2014/2015"
                      className="w-full rounded-lg bg-white dark:bg-[#0b1936] border border-slate-200 dark:border-blue-500/30 px-2.5 py-1.5 text-xs font-bold text-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-extrabold uppercase text-slate-500 dark:text-slate-400 mb-1">
                      Carroceria / Implemento
                    </label>
                    <input
                      type="text"
                      value={artCarroceria}
                      onChange={(e) => setArtCarroceria(e.target.value)}
                      placeholder="Ex.: Baú Alumínio / Cavalo Mecânico"
                      className="w-full rounded-lg bg-white dark:bg-[#0b1936] border border-slate-200 dark:border-blue-500/30 px-2.5 py-1.5 text-xs font-bold text-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-extrabold uppercase text-slate-500 dark:text-slate-400 mb-1">
                      Valor Anunciado (ou Status)
                    </label>
                    <input
                      type="text"
                      value={artPrice}
                      onChange={(e) => setArtPrice(e.target.value)}
                      placeholder="Ex.: R$ 210.000 ou Disponível à venda"
                      className="w-full rounded-lg bg-white dark:bg-[#0b1936] border border-slate-200 dark:border-blue-500/30 px-2.5 py-1.5 text-xs font-bold text-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    {cardStyle === 'oportunidade' ? (
                      <>
                        <label className="block text-[10px] font-extrabold uppercase text-slate-500 dark:text-slate-400 mb-1">
                          Atributos Topo Direito
                        </label>
                        <input
                          type="text"
                          value={artTopRightAttributes}
                          onChange={(e) => setArtTopRightAttributes(e.target.value)}
                          placeholder="ROBUSTEZ • DESEMPENHO • CONFIANÇA"
                          className="w-full rounded-lg bg-white dark:bg-[#0b1936] border border-slate-200 dark:border-blue-500/30 px-2.5 py-1.5 text-xs font-bold text-slate-900 dark:text-white"
                        />
                      </>
                    ) : (
                      <>
                        <label className="block text-[10px] font-extrabold uppercase text-slate-500 dark:text-slate-400 mb-1">
                          Linha Foto (Tração • Combustível)
                        </label>
                        <input
                          type="text"
                          value={artPhotoBottomLeft}
                          onChange={(e) => setArtPhotoBottomLeft(e.target.value)}
                          placeholder="Ex.: 4X2 • DIESEL"
                          className="w-full rounded-lg bg-white dark:bg-[#0b1936] border border-slate-200 dark:border-blue-500/30 px-2.5 py-1.5 text-xs font-bold text-slate-900 dark:text-white"
                        />
                      </>
                    )}
                  </div>
                </div>

                {/* Frase de Chamada */}
                <div>
                  <label className="block text-[10px] font-extrabold uppercase text-slate-500 dark:text-slate-400 mb-1">
                    Frase de Chamada abaixo do Título
                  </label>
                  <input
                    id="smart-share-call-phrase"
                    type="text"
                    value={callPhrase}
                    onChange={(e) => setCallPhrase(e.target.value)}
                    placeholder="Ex.: Um parceiro de trabalho para quem precisa seguir produzindo."
                    className="w-full rounded-lg bg-white dark:bg-[#0b1936] border border-slate-200 dark:border-blue-500/30 px-2.5 py-1.5 text-xs font-bold text-slate-900 dark:text-white mb-1.5"
                  />
                  <div className="flex flex-wrap gap-1">
                    {SHARE_CALL_PHRASE_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          setCallPhrase(preset);
                          setShowCallPhrase(true);
                        }}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition cursor-pointer ${
                          callPhrase === preset
                            ? 'bg-amber-400 text-slate-950 border-amber-400'
                            : 'bg-white dark:bg-[#0b1936] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-blue-500/25 hover:border-amber-400'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* 2. Editable Columns (4 columns in Oportunidade mode, 3 columns in other modes) */}
              <div className="rounded-xl bg-emerald-500/5 dark:bg-emerald-500/10 border border-emerald-500/30 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-900 dark:text-emerald-300">
                    2. Colunas da Ficha ({maxColumnsForStyle} colunas · livre p/ editar ou adicionar dados extras)
                  </span>
                </div>

                {/* Quick 1-click extra attribute chips */}
                <div className="flex flex-wrap gap-1.5">
                  {EXTRA_SPEC_COLUMN_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleApplyExtraPreset(preset.label, preset.value)}
                      className="px-2 py-1 rounded-md text-[10px] font-extrabold bg-white dark:bg-[#060f24] hover:bg-emerald-50 dark:hover:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-500/35 transition cursor-pointer"
                      title={`Inserir "${preset.label}: ${preset.value}" na coluna selecionada`}
                    >
                      {preset.buttonLabel}
                    </button>
                  ))}
                </div>

                <div
                  className={`grid grid-cols-1 ${
                    maxColumnsForStyle === 4 ? 'sm:grid-cols-2' : 'sm:grid-cols-3'
                  } gap-2`}
                >
                  {customColumns.slice(0, maxColumnsForStyle).map((col, idx) => (
                    <div
                      key={idx}
                      onClick={() => setActiveColumnSlot(idx)}
                      className={`p-2 rounded-lg border transition ${
                        activeColumnSlot === idx
                          ? 'bg-white dark:bg-[#0b1936] border-emerald-500 ring-1 ring-emerald-500/30'
                          : 'bg-white/80 dark:bg-[#060f24] border-slate-200 dark:border-blue-500/25'
                      }`}
                    >
                      <input
                        type="text"
                        aria-label={`Rótulo da coluna ${idx + 1}`}
                        value={col.label}
                        onChange={(e) => handleUpdateCustomColumn(idx, 'label', e.target.value)}
                        placeholder={`TÍTULO COLUNA ${idx + 1}`}
                        className="w-full text-[10px] font-extrabold uppercase text-slate-500 dark:text-slate-400 bg-transparent border-b border-slate-200 dark:border-blue-500/20 pb-0.5 mb-1 focus:outline-none"
                      />
                      <input
                        type="text"
                        aria-label={`Valor da coluna ${idx + 1}`}
                        value={col.value}
                        onChange={(e) => handleUpdateCustomColumn(idx, 'value', e.target.value)}
                        placeholder="Ex.: Seminovos / Ok"
                        className="w-full text-xs font-extrabold text-slate-900 dark:text-white bg-transparent focus:outline-none"
                      />
                    </div>
                  ))}
                </div>

                {/* Editable WhatsApp Banner Line */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  <div>
                    <label className="block text-[10px] font-extrabold uppercase text-slate-500 dark:text-slate-400 mb-0.5">
                      Chamada do WhatsApp na Arte
                    </label>
                    <input
                      type="text"
                      value={artWhatsappHeadline}
                      onChange={(e) => setArtWhatsappHeadline(e.target.value)}
                      className="w-full rounded-lg bg-white dark:bg-[#0b1936] border border-slate-200 dark:border-blue-500/30 px-2.5 py-1.5 text-xs font-bold text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-extrabold uppercase text-slate-500 dark:text-slate-400 mb-0.5">
                      Telefone WhatsApp na Arte
                    </label>
                    <input
                      type="text"
                      value={artWhatsappPhone}
                      onChange={(e) => setArtWhatsappPhone(e.target.value)}
                      placeholder="(49) 99936-2681"
                      className="w-full rounded-lg bg-white dark:bg-[#0b1936] border border-slate-200 dark:border-blue-500/30 px-2.5 py-1.5 text-xs font-bold text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              </div>

              {/* 3. Editable Social Caption */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="smart-share-caption"
                    className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                  >
                    3. Legenda Pronta (editável)
                  </label>
                  <div className="flex items-center gap-1.5">
                    {(Object.keys(SHARE_TONE_LABELS) as ShareTone[]).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => {
                          setTone(t);
                          setIsCaptionEdited(false);
                        }}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold border cursor-pointer transition ${
                          tone === t
                            ? 'bg-[#1877f2] text-white border-[#1877f2]'
                            : 'bg-slate-100 dark:bg-[#060f24] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-blue-500/25'
                        }`}
                      >
                        {SHARE_TONE_LABELS[t].label.split(' ')[0]}
                      </button>
                    ))}
                  </div>
                </div>
                <textarea
                  id="smart-share-caption"
                  rows={5}
                  value={activeCaption}
                  onChange={(e) => {
                    setEditedCaption(e.target.value);
                    setIsCaptionEdited(true);
                  }}
                  className="w-full rounded-xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/30 p-3 text-xs text-slate-900 dark:text-white leading-relaxed"
                />
              </div>
            </div>

            {/* Action Buttons */}
            <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-blue-500/20">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  data-testid="download-share-png-btn"
                  onClick={handleDownloadPng}
                  disabled={rendering || !selectedPhoto}
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-xs font-extrabold bg-[#1877f2] hover:bg-[#0f5fc8] disabled:opacity-40 text-white shadow transition cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Baixar Arte PNG ({aspect})</span>
                </button>

                <button
                  type="button"
                  onClick={handleNativeShare}
                  disabled={rendering || !selectedPhoto}
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-xs font-extrabold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white shadow transition cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Enviar Foto + Legenda</span>
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleCopy(activeCaption, 'caption', 'Legenda')}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-[#060f24] hover:bg-slate-200 dark:hover:bg-blue-950/60 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-blue-500/25 transition cursor-pointer"
                >
                  {copiedKey === 'caption' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>Copiar Legenda</span>
                </button>

                <a
                  href={buildWhatsAppShareUrl(activeCaption)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 transition"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Abrir WhatsApp</span>
                </a>

                <button
                  type="button"
                  onClick={() => handleCopy(listingUrl, 'link', 'Link do anúncio')}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-[#060f24] hover:bg-slate-200 dark:hover:bg-blue-950/60 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-blue-500/25 transition cursor-pointer"
                >
                  {copiedKey === 'link' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Link2 className="w-3.5 h-3.5" />
                  )}
                  <span>Link</span>
                </button>

                {onOpenVideoStudio && selectedPhoto && (
                  <button
                    type="button"
                    onClick={() => onOpenVideoStudio(selectedPhoto)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-[#060f24] hover:bg-slate-200 dark:hover:bg-blue-950/60 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-blue-500/25 transition cursor-pointer"
                  >
                    <Video className="w-3.5 h-3.5" />
                    <span>Animar Vídeo</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
