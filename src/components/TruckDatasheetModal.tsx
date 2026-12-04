import React, { useEffect, useMemo, useState } from 'react';
import {
  FileText,
  Download,
  X,
  QrCode,
  Camera,
  Check,
  AlertCircle,
  Loader2,
  Phone,
  MapPin,
  Sparkles,
  Type,
  RotateCcw,
  Sun,
  Moon,
  Truck,
  Calendar,
  Gauge,
  Box,
  Cog,
  Zap,
  SlidersHorizontal,
  Fuel,
  Palette,
  Tag,
  ShieldCheck,
  Star,
  User,
  TrendingDown,
} from 'lucide-react';
import type { TruckItem } from '../types';
import { generateTruckListingPdf } from '../utils/pdfDocuments';
import {
  DATASHEET_FONT_PRESETS,
  DATASHEET_FONT_SCALES,
  DatasheetFontFamily,
  DatasheetFontScale,
  DatasheetIconName,
  DatasheetThemeMode,
  DatasheetTitleCase,
  applyTitleCase,
  buildTruckDatasheetModel,
  formatDatasheetPriceSummary,
  generateTruckQrCodeDataUrl,
  orderTruckPhotosForDatasheet,
} from '../utils/truckDatasheet';

interface TruckDatasheetModalProps {
  truck: TruckItem;
  siteSettings: { phone: string; email: string };
  defaultSellerName?: string;
  defaultSellerPhone?: string;
  onClose: () => void;
  onSuccess?: (filename: string) => void;
  onError?: (message: string) => void;
}

const DEFAULT_HEADER_TITLE = 'Ficha Técnica do Veículo';

function PreviewLucideIcon({
  name,
  className = 'w-3.5 h-3.5',
}: {
  name: DatasheetIconName;
  className?: string;
}) {
  switch (name) {
    case 'truck':
      return <Truck className={className} />;
    case 'calendar':
      return <Calendar className={className} />;
    case 'gauge':
      return <Gauge className={className} />;
    case 'box':
      return <Box className={className} />;
    case 'cog':
      return <Cog className={className} />;
    case 'zap':
      return <Zap className={className} />;
    case 'sliders':
      return <SlidersHorizontal className={className} />;
    case 'fuel':
      return <Fuel className={className} />;
    case 'palette':
      return <Palette className={className} />;
    case 'tag':
      return <Tag className={className} />;
    case 'mapPin':
      return <MapPin className={className} />;
    case 'phone':
      return <Phone className={className} />;
    case 'shieldCheck':
      return <ShieldCheck className={className} />;
    case 'star':
      return <Star className={className} />;
    case 'trendingDown':
      return <TrendingDown className={className} />;
    case 'fileText':
      return <FileText className={className} />;
    case 'user':
      return <User className={className} />;
    case 'camera':
      return <Camera className={className} />;
    case 'check':
    default:
      return <Check className={className} />;
  }
}

export const TruckDatasheetModal: React.FC<TruckDatasheetModalProps> = ({
  truck,
  siteSettings,
  defaultSellerName,
  defaultSellerPhone,
  onClose,
  onSuccess,
  onError,
}) => {
  const allPhotos = useMemo(() => orderTruckPhotosForDatasheet(truck, undefined, 8), [truck]);

  const [selectedPhotos, setSelectedPhotos] = useState<string[]>(() => allPhotos.slice(0, 5));
  const [includeGallery, setIncludeGallery] = useState(true);
  const [includePrice, setIncludePrice] = useState(true);
  const [includeWhatsappQr, setIncludeWhatsappQr] = useState(false);

  // Typography & visual theme controls (default: official site identity)
  const [themeMode, setThemeMode] = useState<DatasheetThemeMode>('claro');
  const [fontFamily, setFontFamily] = useState<DatasheetFontFamily>('site');
  const [fontScale, setFontScale] = useState<DatasheetFontScale>('padrao');
  const [titleCase, setTitleCase] = useState<DatasheetTitleCase>('normal');

  // Editable PDF text fields (affect only the exported PDF, never the published ad)
  const [customHeaderTitle, setCustomHeaderTitle] = useState(DEFAULT_HEADER_TITLE);
  const [customTitle, setCustomTitle] = useState(truck.titulo || '');
  const [customDescription, setCustomDescription] = useState(truck.descricao || '');
  const [sellerName, setSellerName] = useState(defaultSellerName || '');
  const [sellerPhone, setSellerPhone] = useState(
    defaultSellerPhone || truck.whatsapp || truck.telefone || siteSettings.phone || ''
  );
  const [customNotes, setCustomNotes] = useState('');

  const [waQrPreviewUrl, setWaQrPreviewUrl] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setSelectedPhotos(allPhotos.slice(0, 5));
    setCustomHeaderTitle(DEFAULT_HEADER_TITLE);
    setCustomTitle(truck.titulo || '');
    setCustomDescription(truck.descricao || '');
    setSellerName(defaultSellerName || '');
    setSellerPhone(defaultSellerPhone || truck.whatsapp || truck.telefone || siteSettings.phone || '');
    setCustomNotes('');
    setIncludeWhatsappQr(false);
    setErrorMsg(null);
  }, [
    truck.id,
    truck.titulo,
    truck.descricao,
    defaultSellerName,
    defaultSellerPhone,
    allPhotos,
    siteSettings.phone,
    truck.whatsapp,
    truck.telefone,
  ]);

  const model = useMemo(
    () =>
      buildTruckDatasheetModel(truck, siteSettings, {
        includeGallery,
        includePrice,
        includeWhatsappQr,
        sellerName,
        sellerPhone,
        customHeaderTitle,
        customTitle,
        customDescription,
        customNotes,
        selectedPhotoUrls: selectedPhotos.length > 0 ? selectedPhotos : undefined,
        fontFamily,
        fontScale,
        titleCase,
        themeMode,
      }),
    [
      truck,
      siteSettings,
      includeGallery,
      includePrice,
      includeWhatsappQr,
      sellerName,
      sellerPhone,
      customHeaderTitle,
      customTitle,
      customDescription,
      customNotes,
      selectedPhotos,
      fontFamily,
      fontScale,
      titleCase,
      themeMode,
    ]
  );

  const priceSummary = useMemo(() => formatDatasheetPriceSummary(truck), [truck]);

  const activeFontPreset = useMemo(
    () => DATASHEET_FONT_PRESETS.find((preset) => preset.id === fontFamily) || DATASHEET_FONT_PRESETS[0],
    [fontFamily]
  );

  const activeScaleMeta = DATASHEET_FONT_SCALES[fontScale];
  const isDarkSheet = themeMode === 'escuro';

  const previewPhotos = useMemo(() => {
    if (!model.primaryPhoto) return [];
    if (!includeGallery) return [model.primaryPhoto];
    return [model.primaryPhoto, ...model.galleryPhotos].slice(0, 5);
  }, [model.primaryPhoto, model.galleryPhotos, includeGallery]);

  useEffect(() => {
    let active = true;
    if (!includeWhatsappQr || !model.whatsappContactUrl) {
      setWaQrPreviewUrl(null);
      return;
    }
    generateTruckQrCodeDataUrl(model.whatsappContactUrl, 200).then((dataUrl) => {
      if (active) setWaQrPreviewUrl(dataUrl);
    });
    return () => {
      active = false;
    };
  }, [includeWhatsappQr, model.whatsappContactUrl]);

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const togglePhotoSelection = (url: string) => {
    setSelectedPhotos((prev) => {
      if (prev.includes(url)) {
        if (prev.length <= 1) return prev; // keep at least 1 primary photo
        return prev.filter((item) => item !== url);
      }
      if (prev.length >= 5) {
        return [...prev.slice(0, 4), url];
      }
      return [...prev, url];
    });
  };

  const handleResetTextAndStyle = () => {
    setThemeMode('claro');
    setFontFamily('site');
    setFontScale('padrao');
    setTitleCase('normal');
    setCustomHeaderTitle(DEFAULT_HEADER_TITLE);
    setCustomTitle(truck.titulo || '');
    setCustomDescription(truck.descricao || '');
    setCustomNotes('');
  };

  const handleDownloadPdf = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsGenerating(true);
    setErrorMsg(null);
    try {
      const filename = await generateTruckListingPdf(truck, siteSettings, {
        includeGallery,
        includePrice,
        includeWhatsappQr,
        sellerName: sellerName.trim() || undefined,
        sellerPhone: sellerPhone.trim() || undefined,
        customHeaderTitle: customHeaderTitle.trim() || undefined,
        customTitle: customTitle.trim() || undefined,
        customDescription,
        customNotes: customNotes.trim() || undefined,
        selectedPhotoUrls: selectedPhotos.length > 0 ? selectedPhotos : undefined,
        fontFamily,
        fontScale,
        titleCase,
        themeMode,
      });
      onSuccess?.(filename);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Não foi possível gerar a Ficha Técnica em PDF.';
      setErrorMsg(msg);
      onError?.(msg);
    } finally {
      setIsGenerating(false);
    }
  };

  const heading = (text: string) => applyTitleCase(text, titleCase);

  const previewTitleCls =
    fontScale === 'grande'
      ? 'text-base sm:text-lg'
      : fontScale === 'compacta'
        ? 'text-xs sm:text-sm'
        : 'text-sm sm:text-base';

  const previewBodyCls = activeScaleMeta.previewTextClass;

  const inputCls =
    'w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/25 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1877f2]';
  const labelCls = 'block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1';

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="truck-datasheet-modal-title"
      data-testid="truck-datasheet-modal"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 rounded-3xl shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-5 py-4 bg-[#040a18] text-white border-b border-blue-500/25 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/icon.svg"
              alt="Caminhões à Venda"
              className="w-10 h-10 rounded-xl shrink-0 border border-blue-500/40"
            />
            <div className="min-w-0">
              <h2
                id="truck-datasheet-modal-title"
                className="text-sm sm:text-base font-black font-display truncate"
              >
                Ficha Técnica em PDF (A4)
              </h2>
              <p className="text-[11px] text-slate-300 truncate">
                {truck.titulo} · Tema, ícones e fontes oficiais do site, sem link do anúncio
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar Ficha Técnica"
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <form
          onSubmit={handleDownloadPdf}
          className="flex-1 overflow-y-auto p-5 grid grid-cols-1 lg:grid-cols-12 gap-6"
        >
          {/* Left Column: Theme + Typography + Editable Texts + Options */}
          <div className="lg:col-span-5 space-y-4">
            {/* Theme & Typography Section */}
            <div className="rounded-2xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-[#38bdf8] flex items-center gap-1.5">
                  <Type className="w-3.5 h-3.5" />
                  Tema do Site, Fontes e Letras
                </h3>
                <button
                  type="button"
                  onClick={handleResetTextAndStyle}
                  className="text-[10px] font-bold text-slate-500 hover:text-[#1877f2] dark:text-slate-400 dark:hover:text-[#38bdf8] inline-flex items-center gap-1 cursor-pointer"
                  title="Restaurar tema, fontes e textos padrão"
                >
                  <RotateCcw className="w-3 h-3" />
                  Restaurar
                </button>
              </div>

              {/* Theme Mode Selector */}
              <div>
                <span className={labelCls}>Tema Visual do PDF</span>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setThemeMode('claro')}
                    aria-pressed={themeMode === 'claro'}
                    className={`px-2.5 py-2 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                      themeMode === 'claro'
                        ? 'bg-[#1877f2] border-[#1877f2] text-white shadow-xs'
                        : 'bg-white dark:bg-[#0b162f] border-slate-200 dark:border-blue-500/20 text-slate-700 dark:text-slate-200 hover:border-[#1877f2]/60'
                    }`}
                  >
                    <Sun className="w-3.5 h-3.5" />
                    <span>Claro (Impressão)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setThemeMode('escuro')}
                    aria-pressed={themeMode === 'escuro'}
                    className={`px-2.5 py-2 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                      themeMode === 'escuro'
                        ? 'bg-[#040a18] border-[#38bdf8] text-[#38bdf8] shadow-xs'
                        : 'bg-white dark:bg-[#0b162f] border-slate-200 dark:border-blue-500/20 text-slate-700 dark:text-slate-200 hover:border-[#1877f2]/60'
                    }`}
                  >
                    <Moon className="w-3.5 h-3.5" />
                    <span>Escuro (Site Navy)</span>
                  </button>
                </div>
              </div>

              {/* Font Family Selector */}
              <div>
                <span className={labelCls}>Fonte do PDF</span>
                <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label="Fonte do PDF">
                  {DATASHEET_FONT_PRESETS.map((preset) => {
                    const active = fontFamily === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setFontFamily(preset.id)}
                        aria-pressed={active}
                        className={`px-1.5 py-2 rounded-xl border text-center transition cursor-pointer ${
                          active
                            ? 'bg-[#1877f2] border-[#1877f2] text-white shadow-xs'
                            : 'bg-white dark:bg-[#0b162f] border-slate-200 dark:border-blue-500/20 text-slate-700 dark:text-slate-200 hover:border-[#1877f2]/60'
                        }`}
                        title={preset.description}
                      >
                        <span className={`block text-xs font-bold leading-tight ${preset.previewDisplayClass}`}>
                          Aa
                        </span>
                        <span className="block text-[10px] font-bold mt-0.5 truncate">
                          {preset.shortLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Font Scale & Title Case */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <span className={labelCls}>Tamanho da Letra</span>
                  <div className="grid grid-cols-3 gap-1">
                    {(['compacta', 'padrao', 'grande'] as DatasheetFontScale[]).map((scaleKey) => {
                      const active = fontScale === scaleKey;
                      const shortLabel =
                        scaleKey === 'compacta' ? 'P' : scaleKey === 'padrao' ? 'M' : 'G';
                      return (
                        <button
                          key={scaleKey}
                          type="button"
                          onClick={() => setFontScale(scaleKey)}
                          aria-pressed={active}
                          title={DATASHEET_FONT_SCALES[scaleKey].label}
                          className={`py-1.5 rounded-lg border text-[11px] font-extrabold transition cursor-pointer ${
                            active
                              ? 'bg-[#1877f2] border-[#1877f2] text-white'
                              : 'bg-white dark:bg-[#0b162f] border-slate-200 dark:border-blue-500/20 text-slate-700 dark:text-slate-200 hover:border-[#1877f2]/60'
                          }`}
                        >
                          {shortLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <span className={labelCls}>Caixa dos Títulos</span>
                  <div className="grid grid-cols-2 gap-1">
                    {(
                      [
                        { id: 'normal', label: 'Normal' },
                        { id: 'maiusculas', label: 'CAIXA ALTA' },
                      ] as { id: DatasheetTitleCase; label: string }[]
                    ).map((opt) => {
                      const active = titleCase === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setTitleCase(opt.id)}
                          aria-pressed={active}
                          className={`py-1.5 px-1.5 rounded-lg border text-[10px] font-extrabold transition cursor-pointer truncate ${
                            active
                              ? 'bg-[#1877f2] border-[#1877f2] text-white'
                              : 'bg-white dark:bg-[#0b162f] border-slate-200 dark:border-blue-500/20 text-slate-700 dark:text-slate-200 hover:border-[#1877f2]/60'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Editable PDF Texts */}
            <div className="rounded-2xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-[#38bdf8]">
                  Textos da Ficha PDF
                </h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-blue-100 dark:bg-blue-500/20 text-blue-700 dark:text-sky-300">
                  Formato A4
                </span>
              </div>

              <div>
                <label htmlFor="datasheet-header-title" className={labelCls}>
                  Título do Cabeçalho
                </label>
                <input
                  id="datasheet-header-title"
                  type="text"
                  value={customHeaderTitle}
                  onChange={(e) => setCustomHeaderTitle(e.target.value)}
                  placeholder={DEFAULT_HEADER_TITLE}
                  className={inputCls}
                />
              </div>

              <div>
                <label htmlFor="datasheet-vehicle-title" className={labelCls}>
                  Título do Veículo no PDF
                </label>
                <input
                  id="datasheet-vehicle-title"
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder={truck.titulo}
                  className={inputCls}
                />
              </div>

              <div>
                <label htmlFor="datasheet-vehicle-description" className={labelCls}>
                  Descrição no PDF
                </label>
                <textarea
                  id="datasheet-vehicle-description"
                  rows={3}
                  value={customDescription}
                  onChange={(e) => setCustomDescription(e.target.value)}
                  placeholder="Descrição técnica, histórico de manutenção e diferenciais do veículo..."
                  className={inputCls}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="datasheet-seller-name" className={labelCls}>
                    Anunciante / Revenda
                  </label>
                  <input
                    id="datasheet-seller-name"
                    type="text"
                    value={sellerName}
                    onChange={(e) => setSellerName(e.target.value)}
                    placeholder="Ex: Paraná Caminhões"
                    className={inputCls}
                  />
                </div>

                <div>
                  <label htmlFor="datasheet-seller-phone" className={labelCls}>
                    WhatsApp / Telefone
                  </label>
                  <input
                    id="datasheet-seller-phone"
                    type="text"
                    value={sellerPhone}
                    onChange={(e) => setSellerPhone(e.target.value)}
                    placeholder="(41) 99988-7766"
                    className={inputCls}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="datasheet-custom-notes" className={labelCls}>
                  Observações Comerciais (opcional)
                </label>
                <textarea
                  id="datasheet-custom-notes"
                  rows={2}
                  value={customNotes}
                  onChange={(e) => setCustomNotes(e.target.value)}
                  placeholder="Ex: Condições informadas pelo anunciante (ex.: aceita proposta, agendamento de visita)"
                  className={inputCls}
                />
              </div>

              {/* Toggles */}
              <div className="space-y-2 pt-1">
                <label className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/20 cursor-pointer">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    Exibir preço e referência FIPE
                  </span>
                  <input
                    type="checkbox"
                    checked={includePrice}
                    onChange={(e) => setIncludePrice(e.target.checked)}
                    className="w-4 h-4 accent-[#1877f2] rounded cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/20 cursor-pointer">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    Incluir galeria de fotos extras ({Math.max(0, selectedPhotos.length - 1)})
                  </span>
                  <input
                    type="checkbox"
                    checked={includeGallery}
                    onChange={(e) => setIncludeGallery(e.target.checked)}
                    className="w-4 h-4 accent-[#1877f2] rounded cursor-pointer"
                  />
                </label>

                <label
                  className={`flex items-center justify-between gap-3 p-2.5 rounded-xl bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/20 ${
                    model.whatsappContactUrl ? 'cursor-pointer' : 'opacity-55 cursor-not-allowed'
                  }`}
                >
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                    <QrCode className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>Incluir QR Code do WhatsApp (sem link do anúncio)</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={includeWhatsappQr && Boolean(model.whatsappContactUrl)}
                    disabled={!model.whatsappContactUrl}
                    onChange={(e) => setIncludeWhatsappQr(e.target.checked)}
                    className="w-4 h-4 accent-[#1877f2] rounded cursor-pointer disabled:cursor-not-allowed"
                  />
                </label>
              </div>
            </div>

            {/* Photo selector */}
            {allPhotos.length > 0 && (
              <div className="rounded-2xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-slate-800 dark:text-white flex items-center gap-1.5">
                    <Camera className="w-3.5 h-3.5 text-[#1877f2] dark:text-[#38bdf8]" />
                    Fotos na Ficha ({selectedPhotos.length}/5)
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">
                    1ª selecionada = Capa
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {allPhotos.map((url, idx) => {
                    const orderIdx = selectedPhotos.indexOf(url);
                    const isSelected = orderIdx !== -1;
                    return (
                      <button
                        key={`${url}-${idx}`}
                        type="button"
                        onClick={() => togglePhotoSelection(url)}
                        className={`relative aspect-[4/3] rounded-xl overflow-hidden border-2 transition cursor-pointer ${
                          isSelected
                            ? 'border-[#1877f2] ring-2 ring-blue-500/25'
                            : 'border-slate-200 dark:border-slate-700 opacity-55 hover:opacity-90'
                        }`}
                        title={isSelected ? 'Clique para remover da ficha' : 'Clique para incluir na ficha'}
                      >
                        <img
                          src={url}
                          alt={`Foto ${idx + 1} de ${truck.titulo}`}
                          className="w-full h-full object-cover"
                        />
                        {isSelected && (
                          <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded-md bg-[#1877f2] text-white text-[9px] font-black flex items-center gap-0.5 shadow">
                            {orderIdx === 0 ? 'Capa' : `#${orderIdx + 1}`}
                          </span>
                        )}
                        {isSelected && (
                          <span className="absolute bottom-1 right-1 w-4 h-4 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow">
                            <Check className="w-2.5 h-2.5" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-500/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-200 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}
          </div>

          {/* Right Column: Live Visual A4 Datasheet Preview (1-to-1 with PDF Output, Zero Listing Links) */}
          <div className="lg:col-span-7 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                Pré-visualização da Ficha Técnica A4
              </span>
              <span className="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300">
                Sem link · {activeFontPreset.shortLabel} · {activeScaleMeta.label} · {isDarkSheet ? 'Escuro' : 'Claro'}
              </span>
            </div>

            {/* Paper Sheet Preview */}
            <div
              data-testid="truck-datasheet-preview"
              className={`rounded-2xl border shadow-lg overflow-hidden ${activeFontPreset.previewCssClass} ${
                isDarkSheet
                  ? 'bg-[#040a18] text-slate-100 border-blue-500/35'
                  : 'bg-white text-slate-900 border-slate-300'
              }`}
            >
              {/* Site-Branded Masthead */}
              <div className="bg-[#040a18] text-white px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src="/icon.svg"
                    alt="Caminhões à Venda"
                    className="w-10 h-10 rounded-xl shrink-0 border border-blue-500/40"
                  />
                  <div className="min-w-0">
                    <div className="text-[9px] font-black tracking-wider text-[#38bdf8] uppercase truncate">
                      CAMINHÕES À VENDA · PORTAL DE VEÍCULOS PESADOS
                    </div>
                    <div className={`text-xs sm:text-sm font-black tracking-tight truncate ${activeFontPreset.previewDisplayClass}`}>
                      {model.headerTitle}
                    </div>
                    <div className="text-[10px] text-slate-300 truncate flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 truncate">
                        <User className="w-2.5 h-2.5 text-amber-400 shrink-0" />
                        {model.sellerDisplayName}
                      </span>
                      <span className="text-slate-500">|</span>
                      <span className="truncate">{model.sellerDisplayPhone}</span>
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0 rounded-xl bg-[#0c1a3a] border border-blue-500/40 px-2.5 py-1.5">
                  <span className="inline-block px-2 py-0.5 rounded bg-emerald-600 text-[9px] font-black tracking-wide">
                    {model.statusLabel}
                  </span>
                  <div className="text-[9px] text-amber-300 font-bold mt-0.5">
                    REF. #{truck.id.toUpperCase().slice(0, 15)}
                  </div>
                </div>
              </div>
              {/* Signature Horizon Glow Accent Rule */}
              <div className="h-1 bg-gradient-to-r from-[#1d4ed8] via-[#38bdf8] to-[#1877f2]" />
              <div className="h-[2px] bg-[#facc15]" />

              <div className="p-4 space-y-3.5">
                {/* Title + Semantic Icon Badges + Price */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1.5">
                    <h4
                      className={`${previewTitleCls} ${activeFontPreset.previewDisplayClass} font-black leading-snug ${
                        isDarkSheet ? 'text-white' : 'text-[#040a18]'
                      }`}
                    >
                      {model.vehicleTitle}
                    </h4>
                    <div className="flex flex-wrap gap-1.5">
                      {model.badgeItems.map((b, idx) => {
                        const toneCls =
                          b.tone === 'blue'
                            ? isDarkSheet
                              ? 'bg-[#122b5e] border-[#1877f2] text-blue-200'
                              : 'bg-blue-50 border-blue-500/60 text-blue-700'
                            : b.tone === 'emerald'
                              ? isDarkSheet
                                ? 'bg-[#062820] border-emerald-500 text-emerald-300'
                                : 'bg-emerald-50 border-emerald-500/60 text-emerald-700'
                              : b.tone === 'amber'
                                ? isDarkSheet
                                  ? 'bg-[#382709] border-amber-500 text-amber-300'
                                  : 'bg-amber-50 border-amber-500/60 text-amber-800'
                                : isDarkSheet
                                  ? 'bg-[#0d1b3a] border-blue-500/30 text-slate-200'
                                  : 'bg-slate-100 border-slate-300 text-slate-700';
                        return (
                          <span
                            key={`${b.label}-${idx}`}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[9px] font-bold ${toneCls}`}
                          >
                            <PreviewLucideIcon name={b.icon} className="w-2.5 h-2.5 shrink-0" />
                            <span>{b.label}</span>
                          </span>
                        );
                      })}
                    </div>
                  </div>
                  <div
                    className={`shrink-0 rounded-xl border px-3 py-1.5 text-center ${
                      includePrice
                        ? isDarkSheet
                          ? 'border-emerald-500 bg-[#062820]'
                          : 'border-emerald-500/60 bg-emerald-50'
                        : isDarkSheet
                          ? 'border-blue-500/50 bg-[#09132b]'
                          : 'border-blue-500/50 bg-slate-50'
                    }`}
                  >
                    <div className="text-[8px] font-bold text-slate-400 uppercase">
                      {includePrice ? 'Valor Informado' : 'Condição'}
                    </div>
                    <div
                      className={`text-sm font-black tabular-nums ${activeFontPreset.previewDisplayClass} ${
                        includePrice
                          ? isDarkSheet
                            ? 'text-emerald-400'
                            : 'text-emerald-700'
                          : isDarkSheet
                            ? 'text-white'
                            : 'text-[#040a18]'
                      }`}
                    >
                      {includePrice ? priceSummary.priceText : 'Consultar'}
                    </div>
                    {includePrice && priceSummary.fipeText && (
                      <div className="text-[9px] text-slate-400">{priceSummary.fipeText}</div>
                    )}
                    {includePrice && priceSummary.savingsText && (
                      <div className={`text-[8px] font-bold ${isDarkSheet ? 'text-emerald-400' : 'text-emerald-700'}`}>
                        {priceSummary.savingsText}
                      </div>
                    )}
                  </div>
                </div>

                {/* Smart Automotive Photo Showcase Bento Grid (Matches PDF Geometry) */}
                {previewPhotos.length === 1 && (
                  <div className="grid grid-cols-12 gap-2">
                    <div
                      className={`col-span-8 relative aspect-[16/10] rounded-xl overflow-hidden border ${
                        isDarkSheet ? 'border-blue-500/30 bg-[#09132b]' : 'border-slate-200 bg-slate-100'
                      }`}
                    >
                      <img
                        src={previewPhotos[0]}
                        alt={model.vehicleTitle}
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded-md bg-[#040a18]/90 text-white text-[9px] font-bold inline-flex items-center gap-1">
                        <Camera className="w-2.5 h-2.5 text-[#38bdf8]" />
                        Registro fotográfico
                      </span>
                    </div>
                    <div className="col-span-4 flex flex-col justify-between gap-1.5">
                      {model.quickHighlights.map((item) => (
                        <div
                          key={item.label}
                          className={`flex-1 rounded-xl border px-2 py-1.5 flex items-center gap-2 ${
                            isDarkSheet
                              ? 'bg-[#09132b] border-blue-500/25'
                              : 'bg-slate-50 border-slate-200'
                          }`}
                        >
                          <div
                            className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                              isDarkSheet ? 'bg-[#112652] text-[#38bdf8]' : 'bg-blue-50 text-[#1877f2]'
                            }`}
                          >
                            <PreviewLucideIcon name={item.icon} className="w-3 h-3" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-[8px] font-bold uppercase text-slate-400 leading-none">
                              {item.label}
                            </div>
                            <div className={`text-[10px] font-extrabold truncate mt-0.5 ${isDarkSheet ? 'text-white' : 'text-slate-900'}`}>
                              {item.value}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {previewPhotos.length === 2 && (
                  <div className="grid grid-cols-2 gap-2">
                    {previewPhotos.map((photoUrl, idx) => (
                      <div
                        key={`${photoUrl}-${idx}`}
                        className={`relative aspect-[4/3] rounded-xl overflow-hidden border ${
                          isDarkSheet ? 'border-blue-500/30 bg-[#09132b]' : 'border-slate-200 bg-slate-100'
                        }`}
                      >
                        <img
                          src={photoUrl}
                          alt={`Foto ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                        {idx === 0 && (
                          <span className="absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded-md bg-[#040a18]/90 text-white text-[9px] font-bold inline-flex items-center gap-1">
                            <Camera className="w-2.5 h-2.5 text-[#38bdf8]" />
                            2 fotos
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {previewPhotos.length === 3 && (
                  <div className="grid grid-cols-12 gap-2">
                    <div
                      className={`col-span-8 relative aspect-[16/10] rounded-xl overflow-hidden border ${
                        isDarkSheet ? 'border-blue-500/30 bg-[#09132b]' : 'border-slate-200 bg-slate-100'
                      }`}
                    >
                      <img src={previewPhotos[0]} alt={model.vehicleTitle} className="w-full h-full object-cover" />
                      <span className="absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded-md bg-[#040a18]/90 text-white text-[9px] font-bold inline-flex items-center gap-1">
                        <Camera className="w-2.5 h-2.5 text-[#38bdf8]" />
                        Foto principal · 3 fotos
                      </span>
                    </div>
                    <div className="col-span-4 grid grid-rows-2 gap-2">
                      {previewPhotos.slice(1, 3).map((photoUrl, idx) => (
                        <div
                          key={`${photoUrl}-${idx}`}
                          className={`rounded-xl overflow-hidden border ${
                            isDarkSheet ? 'border-blue-500/30 bg-[#09132b]' : 'border-slate-200 bg-slate-100'
                          }`}
                        >
                          <img src={photoUrl} alt={`Foto ${idx + 2}`} className="w-full h-full object-cover" />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {previewPhotos.length >= 4 && (
                  <div className="grid grid-cols-12 gap-2">
                    <div
                      className={`col-span-7 relative aspect-[4/3] rounded-xl overflow-hidden border ${
                        isDarkSheet ? 'border-blue-500/30 bg-[#09132b]' : 'border-slate-200 bg-slate-100'
                      }`}
                    >
                      <img src={previewPhotos[0]} alt={model.vehicleTitle} className="w-full h-full object-cover" />
                      <span className="absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded-md bg-[#040a18]/90 text-white text-[9px] font-bold inline-flex items-center gap-1">
                        <Camera className="w-2.5 h-2.5 text-[#38bdf8]" />
                        Foto principal · {previewPhotos.length} fotos
                      </span>
                    </div>
                    <div className="col-span-5 grid grid-cols-2 gap-1.5">
                      {previewPhotos.slice(1, 5).map((photoUrl, idx) => (
                        <div
                          key={`${photoUrl}-${idx}`}
                          className={`rounded-lg overflow-hidden border ${
                            previewPhotos.length === 4 && idx === 0 ? 'col-span-2 aspect-[16/9]' : 'aspect-[4/3]'
                          } ${isDarkSheet ? 'border-blue-500/30 bg-[#09132b]' : 'border-slate-200 bg-slate-100'}`}
                        >
                          <img src={photoUrl} alt={`Foto ${idx + 2}`} className="w-full h-full object-cover" />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Section 1: 3×4 Icon Spec Card Grid (Matches PDF & Site Detail Page) */}
                <div className="space-y-2">
                  <div
                    className={`rounded-lg text-white text-[10px] font-bold px-3 py-1.5 border-l-4 border-[#38bdf8] flex items-center gap-1.5 ${activeFontPreset.previewDisplayClass} ${
                      isDarkSheet ? 'bg-[#0d1b3a]' : 'bg-[#071127]'
                    }`}
                  >
                    <Truck className="w-3.5 h-3.5 text-[#facc15] shrink-0" />
                    <span>{heading('1. Especificações Técnicas do Veículo')}</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {model.specItems.map((item) => (
                      <div
                        key={item.label}
                        className={`rounded-xl border px-2 py-1.5 flex items-center gap-2 min-w-0 ${
                          isDarkSheet
                            ? 'bg-[#09132b] border-blue-500/25'
                            : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div
                          className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                            isDarkSheet ? 'bg-[#112652] text-[#38bdf8]' : 'bg-blue-50 text-[#1877f2]'
                          }`}
                        >
                          <PreviewLucideIcon name={item.icon} className="w-3 h-3" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[8px] font-bold uppercase text-slate-400 truncate leading-none">
                            {item.label}
                          </div>
                          <div
                            className={`font-bold truncate mt-0.5 ${previewBodyCls} ${
                              isDarkSheet ? 'text-white' : 'text-slate-900'
                            }`}
                          >
                            {item.value}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Section 2: Editable Description Preview */}
                <div className="space-y-2">
                  <div
                    className={`rounded-lg text-white text-[10px] font-bold px-3 py-1.5 border-l-4 border-[#38bdf8] flex items-center gap-1.5 ${activeFontPreset.previewDisplayClass} ${
                      isDarkSheet ? 'bg-[#0d1b3a]' : 'bg-[#071127]'
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5 text-[#facc15] shrink-0" />
                    <span>{heading('2. Descrição e Informações do Anunciante')}</span>
                  </div>
                  <div
                    className={`rounded-xl border p-2.5 leading-relaxed whitespace-pre-line ${previewBodyCls} ${
                      isDarkSheet
                        ? 'bg-[#09132b] border-blue-500/25 text-slate-200'
                        : 'bg-white border-slate-200 text-slate-700'
                    }`}
                  >
                    {model.vehicleDescription}
                  </div>
                </div>

                {/* Custom notes preview */}
                {customNotes.trim() && (
                  <div
                    className={`rounded-xl border border-l-4 px-3 py-2 ${previewBodyCls} ${
                      isDarkSheet
                        ? 'bg-[#261c08] border-amber-500/50 border-l-amber-400 text-amber-100'
                        : 'bg-amber-50 border-amber-300 border-l-amber-500 text-slate-800'
                    }`}
                  >
                    <span
                      className={`font-black block mb-0.5 ${activeFontPreset.previewDisplayClass} ${
                        isDarkSheet ? 'text-amber-300' : 'text-amber-900'
                      }`}
                    >
                      {heading('Condições e Observações do Anunciante:')}
                    </span>
                    {customNotes.trim()}
                  </div>
                )}

                {/* Direct Advertiser Contact Card (ZERO Listing Links) */}
                <div
                  className={`rounded-xl border border-l-4 p-3 flex items-center justify-between gap-3 ${
                    isDarkSheet
                      ? 'bg-[#09132b] border-[#38bdf8]/60 border-l-[#1d4ed8]'
                      : 'bg-slate-50 border-[#1877f2]/55 border-l-[#1d4ed8]'
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div
                      className={`text-[11px] font-black inline-flex items-center gap-1.5 ${activeFontPreset.previewDisplayClass} ${
                        isDarkSheet ? 'text-white' : 'text-[#040a18]'
                      }`}
                    >
                      <Phone className="w-3.5 h-3.5 text-[#1877f2]" />
                      <span>{heading('Contato Direto com o Anunciante')}</span>
                    </div>
                    <div className={`${previewBodyCls} font-bold truncate flex items-center gap-1.5 ${isDarkSheet ? 'text-slate-100' : 'text-slate-900'}`}>
                      <User className="w-3 h-3 text-slate-400 shrink-0" />
                      <span className="truncate">Responsável: {model.sellerDisplayName}</span>
                    </div>
                    <div className={`flex flex-wrap items-center gap-x-3 gap-y-0.5 font-bold ${previewBodyCls}`}>
                      <span className={`inline-flex items-center gap-1 ${isDarkSheet ? 'text-emerald-400' : 'text-emerald-700'}`}>
                        <Phone className="w-3 h-3 shrink-0" /> {model.sellerDisplayPhone}
                      </span>
                      <span className={`inline-flex items-center gap-1 ${isDarkSheet ? 'text-slate-300' : 'text-slate-600'}`}>
                        <MapPin className="w-3 h-3 text-[#1877f2] shrink-0" /> {model.sellerDisplayLocation}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-400 leading-snug">
                      Consulte disponibilidade e agende verificação presencial diretamente com o anunciante.
                    </p>
                  </div>

                  {includeWhatsappQr && model.whatsappContactUrl && (
                    <div
                      data-testid="truck-datasheet-wa-qr-preview"
                      className="shrink-0 bg-white border border-slate-300 rounded-xl p-1.5 text-center shadow-xs"
                    >
                      {waQrPreviewUrl ? (
                        <img
                          src={waQrPreviewUrl}
                          alt={`QR Code do WhatsApp de ${model.sellerDisplayName}`}
                          className="w-16 h-16 block"
                        />
                      ) : (
                        <div className="w-16 h-16 flex items-center justify-center bg-slate-100 rounded-lg">
                          <QrCode className="w-7 h-7 text-slate-400" />
                        </div>
                      )}
                      <span className="block text-[8px] font-black text-[#040a18] mt-0.5 tracking-tight">
                        WHATSAPP DIRETO
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Sticky Footer Actions */}
          <div className="lg:col-span-12 pt-3 border-t border-slate-200 dark:border-blue-500/20 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Ficha informativa sem link de anúncio, gerada com dados fornecidos pelo anunciante (<span className="font-mono">{model.filename}</span>). Valores e disponibilidade sujeitos à confirmação direta com o anunciante.
            </p>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-[#060f24] hover:bg-slate-200 dark:hover:bg-white/10 border border-slate-200 dark:border-blue-500/25 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Fechar
              </button>
              <button
                type="submit"
                disabled={isGenerating}
                data-testid="truck-datasheet-download-btn"
                className="px-5 py-2.5 rounded-xl bg-[#1877f2] hover:bg-[#0f5fc8] disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-md cursor-pointer"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Gerando PDF...</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    <span>Baixar Ficha Técnica (PDF)</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
