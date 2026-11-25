import React, { useEffect, useMemo, useState } from 'react';
import {
  FileText,
  Download,
  X,
  QrCode,
  Camera,
  Check,
  Copy,
  ExternalLink,
  AlertCircle,
  Loader2,
  Phone,
  MapPin,
  Sparkles,
} from 'lucide-react';
import type { TruckItem } from '../types';
import { generateTruckListingPdf } from '../utils/pdfDocuments';
import {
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
  const [includeQrCode, setIncludeQrCode] = useState(true);
  const [sellerName, setSellerName] = useState(defaultSellerName || '');
  const [sellerPhone, setSellerPhone] = useState(
    defaultSellerPhone || truck.whatsapp || truck.telefone || siteSettings.phone || ''
  );
  const [customNotes, setCustomNotes] = useState('');
  const [qrPreviewUrl, setQrPreviewUrl] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setSelectedPhotos(allPhotos.slice(0, 5));
    setSellerName(defaultSellerName || '');
    setSellerPhone(defaultSellerPhone || truck.whatsapp || truck.telefone || siteSettings.phone || '');
    setCustomNotes('');
    setErrorMsg(null);
  }, [truck.id, defaultSellerName, defaultSellerPhone, allPhotos, siteSettings.phone, truck.whatsapp, truck.telefone]);

  const model = useMemo(
    () =>
      buildTruckDatasheetModel(truck, siteSettings, {
        includeGallery,
        includePrice,
        includeQrCode,
        sellerName,
        sellerPhone,
        customNotes,
        selectedPhotoUrls: selectedPhotos.length > 0 ? selectedPhotos : undefined,
      }),
    [
      truck,
      siteSettings,
      includeGallery,
      includePrice,
      includeQrCode,
      sellerName,
      sellerPhone,
      customNotes,
      selectedPhotos,
    ]
  );

  const priceSummary = useMemo(() => formatDatasheetPriceSummary(truck), [truck]);

  useEffect(() => {
    let active = true;
    generateTruckQrCodeDataUrl(model.listingUrl, 240).then((dataUrl) => {
      if (active) setQrPreviewUrl(dataUrl);
    });
    return () => {
      active = false;
    };
  }, [model.listingUrl]);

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

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(model.listingUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      setCopiedLink(false);
    }
  };

  const handleDownloadPdf = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsGenerating(true);
    setErrorMsg(null);
    try {
      const filename = await generateTruckListingPdf(truck, siteSettings, {
        includeGallery,
        includePrice,
        includeQrCode,
        sellerName: sellerName.trim() || undefined,
        sellerPhone: sellerPhone.trim() || undefined,
        customNotes: customNotes.trim() || undefined,
        selectedPhotoUrls: selectedPhotos.length > 0 ? selectedPhotos : undefined,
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
        className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/30 rounded-3xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-5 py-4 bg-[#071127] text-white border-b border-blue-500/25 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-blue-500/20 border border-blue-400/35 text-[#38bdf8] flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="truck-datasheet-modal-title"
                className="text-sm sm:text-base font-black truncate"
              >
                Ficha Técnica em PDF (A4) + QR Code
              </h2>
              <p className="text-[11px] text-slate-300 truncate">
                {truck.titulo} · Pronto para enviar no WhatsApp ou imprimir para o pátio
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
          {/* Left Column: Seller Customization */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-2xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-blue-500/20 p-4 space-y-3.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-[#38bdf8]">
                  Personalizar Ficha Técnica
                </h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-blue-100 dark:bg-blue-500/20 text-blue-700 dark:text-sky-300">
                  Formato A4
                </span>
              </div>

              <div>
                <label htmlFor="datasheet-seller-name" className={labelCls}>
                  Nome do Vendedor / Revenda no Cabeçalho
                </label>
                <input
                  id="datasheet-seller-name"
                  type="text"
                  value={sellerName}
                  onChange={(e) => setSellerName(e.target.value)}
                  placeholder="Ex: Paraná Caminhões & Carretas"
                  className={inputCls}
                />
              </div>

              <div>
                <label htmlFor="datasheet-seller-phone" className={labelCls}>
                  WhatsApp / Telefone de Contato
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

              <div>
                <label htmlFor="datasheet-custom-notes" className={labelCls}>
                  Observações Comerciais (opcional)
                </label>
                <textarea
                  id="datasheet-custom-notes"
                  rows={2}
                  value={customNotes}
                  onChange={(e) => setCustomNotes(e.target.value)}
                  placeholder="Ex: Aceita troca por cavalo 6x2 • Financiamento em até 60x • Único dono"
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

                <label className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/20 cursor-pointer">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                    <QrCode className="w-3.5 h-3.5 text-[#1877f2] dark:text-[#38bdf8]" />
                    Incluir QR Code direto para o anúncio
                  </span>
                  <input
                    type="checkbox"
                    checked={includeQrCode}
                    onChange={(e) => setIncludeQrCode(e.target.checked)}
                    className="w-4 h-4 accent-[#1877f2] rounded cursor-pointer"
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

          {/* Right Column: Live Visual A4 Datasheet Preview */}
          <div className="lg:col-span-7 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                Pré-visualização da Ficha Técnica A4
              </span>
              <button
                type="button"
                onClick={handleCopyUrl}
                className="text-[11px] font-bold text-[#1877f2] dark:text-[#38bdf8] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedLink ? 'Link copiado!' : 'Copiar link do anúncio'}
              </button>
            </div>

            {/* Paper Sheet Preview */}
            <div
              data-testid="truck-datasheet-preview"
              className="rounded-2xl bg-white text-slate-900 border border-slate-300 shadow-md overflow-hidden"
            >
              {/* Sheet Header */}
              <div className="bg-[#0a1633] text-white px-4 py-3 border-b-2 border-[#1877f2] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-black tracking-tight">
                    FICHA TÉCNICA DO VEÍCULO
                  </div>
                  <div className="text-[10px] text-slate-300 truncate">
                    {model.sellerDisplayName} · {model.sellerDisplayPhone}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <span className="inline-block px-2 py-0.5 rounded bg-emerald-600 text-[9px] font-black tracking-wide">
                    {model.statusLabel}
                  </span>
                  <div className="text-[9px] text-amber-300 font-bold mt-0.5">
                    CÓD. #{truck.id.toUpperCase().slice(0, 16)}
                  </div>
                </div>
              </div>

              <div className="p-4 space-y-3.5">
                {/* Title + Price */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <h4 className="text-sm sm:text-base font-black text-[#0a1633] leading-snug">
                      {truck.titulo}
                    </h4>
                    <div className="text-[10px] font-bold text-[#1877f2] truncate">
                      {model.badges.join(' • ')}
                    </div>
                  </div>
                  <div className="shrink-0 rounded-xl border border-emerald-600/40 bg-emerald-50 px-3 py-1.5 text-center">
                    <div className="text-[9px] font-bold text-slate-500 uppercase">
                      {includePrice ? 'Valor do Anúncio' : 'Condição'}
                    </div>
                    <div className="text-sm font-black text-emerald-700 tabular-nums">
                      {includePrice ? priceSummary.priceText : 'Consultar'}
                    </div>
                    {includePrice && priceSummary.fipeText && (
                      <div className="text-[9px] text-slate-500">{priceSummary.fipeText}</div>
                    )}
                  </div>
                </div>

                {/* Photos Preview */}
                {model.primaryPhoto && (
                  <div className="space-y-2">
                    <div className="relative aspect-[16/9] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                      <img
                        src={model.primaryPhoto}
                        alt={truck.titulo}
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-[#0a1633]/90 text-white text-[9px] font-bold">
                        {includeGallery && model.galleryPhotos.length > 0
                          ? `Foto principal · ${1 + model.galleryPhotos.length} fotos no PDF`
                          : 'Foto principal'}
                      </span>
                    </div>

                    {includeGallery && model.galleryPhotos.length > 0 && (
                      <div
                        className="grid gap-2"
                        style={{
                          gridTemplateColumns: `repeat(${Math.min(4, model.galleryPhotos.length)}, minmax(0, 1fr))`,
                        }}
                      >
                        {model.galleryPhotos.map((photoUrl, idx) => (
                          <div
                            key={`${photoUrl}-${idx}`}
                            className="aspect-[16/10] rounded-lg overflow-hidden border border-slate-200 bg-slate-100"
                          >
                            <img
                              src={photoUrl}
                              alt={`Galeria ${idx + 2}`}
                              className="w-full h-full object-cover"
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Specs Mini Table */}
                <div className="rounded-xl border border-slate-200 overflow-hidden">
                  <div className="bg-[#0a1633] text-white text-[10px] font-bold px-3 py-1.5 border-l-4 border-amber-500">
                    1. ESPECIFICAÇÕES TÉCNICAS DO VEÍCULO
                  </div>
                  <div className="grid grid-cols-2 divide-y divide-slate-200 text-[10px]">
                    {model.specRows.map(([k1, v1, k2, v2], rowIdx) => (
                      <React.Fragment key={rowIdx}>
                        <div
                          className={`px-2.5 py-1.5 border-r border-slate-200 truncate ${
                            rowIdx % 2 === 0 ? 'bg-slate-50' : 'bg-white'
                          }`}
                        >
                          <span className="font-bold text-slate-500">{k1}: </span>
                          <span className="font-bold text-slate-900">{v1}</span>
                        </div>
                        <div
                          className={`px-2.5 py-1.5 truncate ${
                            rowIdx % 2 === 0 ? 'bg-slate-50' : 'bg-white'
                          }`}
                        >
                          <span className="font-bold text-slate-500">{k2}: </span>
                          <span className="font-bold text-slate-900">{v2}</span>
                        </div>
                      </React.Fragment>
                    ))}
                  </div>
                </div>

                {/* Custom notes preview */}
                {customNotes.trim() && (
                  <div className="rounded-xl bg-amber-50 border border-amber-300 px-3 py-2 text-[10px] text-slate-800">
                    <span className="font-black text-amber-900 block mb-0.5">
                      CONDIÇÕES DO VENDEDOR:
                    </span>
                    {customNotes.trim()}
                  </div>
                )}

                {/* QR Code & Direct Link Footer Box */}
                <div className="rounded-xl bg-slate-50 border border-[#1877f2]/50 border-l-4 border-l-[#0a1633] p-3 flex items-center justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="text-[11px] font-black text-[#0a1633]">
                      {includeQrCode
                        ? 'ACESSE O ANÚNCIO ONLINE PELO QR CODE'
                        : 'CONTATO DIRETO E LINK DO ANÚNCIO'}
                    </div>
                    <p className="text-[10px] text-slate-600 leading-snug">
                      Escaneie com a câmera do celular para ver todas as fotos em alta definição e negociar online.
                    </p>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] font-bold text-slate-800 pt-0.5">
                      <span className="inline-flex items-center gap-1">
                        <Phone className="w-3 h-3 text-emerald-600" /> {model.sellerDisplayPhone}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-red-500" /> {model.sellerDisplayLocation}
                      </span>
                    </div>
                    <a
                      href={model.listingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[10px] font-bold text-[#1877f2] hover:underline inline-flex items-center gap-1 max-w-full truncate"
                    >
                      <span className="truncate">{model.listingUrl}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  </div>

                  {includeQrCode && (
                    <div
                      data-testid="truck-datasheet-qr-preview"
                      className="shrink-0 bg-white border border-slate-300 rounded-xl p-1.5 text-center shadow-xs"
                    >
                      {qrPreviewUrl ? (
                        <img
                          src={qrPreviewUrl}
                          alt={`QR Code do anúncio ${truck.titulo}`}
                          className="w-20 h-20 block"
                        />
                      ) : (
                        <div className="w-20 h-20 flex items-center justify-center bg-slate-100 rounded-lg">
                          <QrCode className="w-8 h-8 text-slate-400" />
                        </div>
                      )}
                      <span className="block text-[8px] font-black text-[#0a1633] mt-0.5 tracking-tight">
                        ESCANEIE O ANÚNCIO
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
              Arquivo gerado via <strong className="text-slate-700 dark:text-slate-200">jsPDF</strong> no seu navegador: <span className="font-mono">{model.filename}</span>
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
