import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileText,
  Download,
  X,
  QrCode,
  Camera,
  Check,
  AlertCircle,
  Loader2,
  RotateCcw,
  Image as ImageIcon,
  Smartphone,
  Sliders,
  Eye,
  ChevronDown,
  ChevronUp,
  Sun,
  Moon,
  Sparkles,
  Phone,
  Upload,
  Copy,
  Wand2,
} from 'lucide-react';
import type { PartnerStore, TruckItem, UserProfile } from '../types';
import {
  buildLocalSticker3DPlan,
  type Sticker3DCustomizationPlan,
} from '../utils/sticker3dPromptEngine';
import { generateTruckListingPdf } from '../utils/pdfDocuments';
import { OFFICIAL_BRAND_LOGO_PATH } from '../utils/pdfOfertaTheme';
import {
  DATASHEET_IMAGE_RESOLUTIONS,
  DATASHEET_IMAGE_SIZE_PRESETS,
  DatasheetExportFormat,
  DatasheetImageResolutionId,
  DatasheetImageSizeId,
  buildDatasheetAssetFilename,
  computeExportPixelDimensions,
  generateTruckDatasheetImage,
  generateTruckDatasheetMobilePdf,
  getDatasheetImageSizePreset,
  renderTruckDatasheetPreviewDataUrl,
} from '../utils/truckDatasheetImage';
import {
  DATASHEET_FONT_PRESETS,
  DatasheetFontFamily,
  DatasheetLayoutStyle,
  DatasheetThemeMode,
  buildTruckDatasheetModel,
  formatDatasheetPriceSummary,
  orderTruckPhotosForDatasheet,
  resolveTruckDatasheetContact,
} from '../utils/truckDatasheet';
import {
  buildSmartVehicleTitleParts,
  renderBrandEmblemPreviewDataUrl,
} from '../utils/truckBrandEmblems';

interface TruckDatasheetModalProps {
  truck: TruckItem;
  siteSettings: { phone: string; email: string };
  partnerStore?: PartnerStore | null;
  sellerProfile?: UserProfile | null;
  defaultSellerName?: string;
  defaultSellerPhone?: string;
  initialLayoutStyle?: DatasheetLayoutStyle;
  initialExportFormat?: DatasheetExportFormat;
  modalTitle?: string;
  onClose: () => void;
  onSuccess?: (filename: string) => void;
  onError?: (message: string) => void;
}

const DEFAULT_HEADER_TITLE = 'Caminhões à Venda';

export const TruckDatasheetModal: React.FC<TruckDatasheetModalProps> = ({
  truck,
  siteSettings,
  partnerStore,
  sellerProfile,
  defaultSellerName,
  defaultSellerPhone,
  initialLayoutStyle = 'vitrine',
  initialExportFormat = 'pdf_a4',
  modalTitle,
  onClose,
  onSuccess,
  onError,
}) => {
  const allPhotos = useMemo(() => orderTruckPhotosForDatasheet(truck, undefined, 8), [truck]);
  const resolvedContact = useMemo(
    () =>
      resolveTruckDatasheetContact({
        truck,
        partnerStore,
        sellerProfile,
        siteSettings,
        defaultSellerName,
        defaultSellerPhone,
      }),
    [truck, partnerStore, sellerProfile, siteSettings, defaultSellerName, defaultSellerPhone]
  );

  const [customPhotos, setCustomPhotos] = useState<string[]>([]);
  const combinedPhotos = useMemo(() => {
    const merged = [...customPhotos, ...allPhotos];
    return Array.from(new Set(merged));
  }, [customPhotos, allPhotos]);

  const [selectedPhotos, setSelectedPhotos] = useState<string[]>(() => allPhotos.slice(0, 3));
  const [includeGallery, setIncludeGallery] = useState(true);
  const [includePrice, setIncludePrice] = useState(true);
  const [includeWhatsappQr, setIncludeWhatsappQr] = useState(false);
  const [includeYearBadge, setIncludeYearBadge] = useState(true);
  const [includeSpecsBadges, setIncludeSpecsBadges] = useState(true);
  const [includeOpportunityBadge, setIncludeOpportunityBadge] = useState(true);
  const [includeRoundSeal, setIncludeRoundSeal] = useState(true);

  // 3D Die-Cut Sticker customization fields
  const [stickerTopLine1, setStickerTopLine1] = useState('OPORTUNIDADE');
  const [stickerTopLine2, setStickerTopLine2] = useState('EM MÃOS');
  const [stickerTopRibbon, setStickerTopRibbon] = useState('OPORTUNIDADE DE NEGÓCIO');
  const [stickerRoundSealTop, setStickerRoundSealTop] = useState('GRUPOS');
  const [stickerRoundSealBottom, setStickerRoundSealBottom] = useState('ENVIO RÁPIDO');
  const [stickerBrandLine, setStickerBrandLine] = useState('');
  const [stickerModelLine, setStickerModelLine] = useState('');
  const [stickerModelTag, setStickerModelTag] = useState('');
  const [stickerPill1, setStickerPill1] = useState('');
  const [stickerPill2, setStickerPill2] = useState('MECÂNICA OK · TRABALHANDO');
  const [stickerPill3, setStickerPill3] = useState('RODOAR · CLIMATIZADOR');
  const [stickerPill4, setStickerPill4] = useState('BOM DE PNEUS · PRONTO PARA RODAR');
  const [stickerPriceLabel, setStickerPriceLabel] = useState('VALOR:');
  const [stickerPriceCustomValue, setStickerPriceCustomValue] = useState('');
  const [stickerPriceSubline, setStickerPriceSubline] = useState('OU SOB CONSULTA · ACEITA PROPOSTA');
  const [stickerPriceBottomTag, setStickerPriceBottomTag] = useState('PRONTA ENTREGA · ENVIO IMEDIATO');
  const [stickerCtaText, setStickerCtaText] = useState('FALE CONOSCO · ENVIAR MENSAGEM');
  const [photoFilterPreset, setPhotoFilterPreset] = useState<
    'natural' | 'vibrant' | 'warm_sunset' | 'high_contrast'
  >('vibrant');
  const [stageBackgroundMode, setStageBackgroundMode] = useState<
    'estudio_padrao' | 'vitrine_social_navy' | 'vitrine_moldura_3d' | 'tela_cheia_ajustada'
  >('estudio_padrao');
  const [autoCenterTruck, setAutoCenterTruck] = useState(true);
  const [truckZoom, setTruckZoom] = useState(1.0);
  const [truckOffsetX, setTruckOffsetX] = useState(0);
  const [truckOffsetY, setTruckOffsetY] = useState(0);
  const [showManualStickerFields, setShowManualStickerFields] = useState(false);

  // Free Gemini AI Prompt & Sticker Assistant state
  const [aiInstruction, setAiInstruction] = useState('');
  const [isAiRunning, setIsAiRunning] = useState(false);
  const [aiResult, setAiResult] = useState<
    (Sticker3DCustomizationPlan & { model?: string; contingency?: boolean }) | null
  >(null);
  const [copiedKey, setCopiedKey] = useState<'pt' | 'en' | 'howto' | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Format & Mobile Size controls
  const [exportFormat, setExportFormat] = useState<DatasheetExportFormat>(initialExportFormat);
  const [imageSizeId, setImageSizeId] = useState<DatasheetImageSizeId>(
    initialLayoutStyle === 'vitrine'
      ? 'a4_portrait'
      : initialLayoutStyle === 'oportunidade3d'
        ? 'quadrado_1_1'
        : 'stories_9_16'
  );
  const [imageResolutionId, setImageResolutionId] = useState<DatasheetImageResolutionId>('hd');
  const [mobilePane, setMobilePane] = useState<'preview' | 'controls'>('preview');
  const [showTextEditor, setShowTextEditor] = useState(false);

  // Visual model & typography controls
  const [layoutStyle, setLayoutStyle] = useState<DatasheetLayoutStyle>(initialLayoutStyle);
  const [themeMode, setThemeMode] = useState<DatasheetThemeMode>('claro');
  const [fontFamily, setFontFamily] = useState<DatasheetFontFamily>('site');

  // Editable text fields (affect only exported file, never the published listing)
  const [customHeaderTitle, setCustomHeaderTitle] = useState(DEFAULT_HEADER_TITLE);
  const [customTitle, setCustomTitle] = useState(truck.titulo || '');
  const [customDescription, setCustomDescription] = useState(truck.descricao || '');
  const [customHeroHighlightTop, setCustomHeroHighlightTop] = useState('');
  const [customHeroHighlightBottom, setCustomHeroHighlightBottom] = useState('');
  const [sellerName, setSellerName] = useState(() => resolvedContact.sellerName);
  const [sellerPhone, setSellerPhone] = useState(() => resolvedContact.sellerPhone);
  const [customNotes, setCustomNotes] = useState('');

  // Pixel-exact live canvas preview state
  const [livePreviewUrl, setLivePreviewUrl] = useState<string | null>(null);
  const [isRenderingPreview, setIsRenderingPreview] = useState(true);
  const renderSeqRef = useRef(0);

  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setSelectedPhotos(allPhotos.slice(0, 3));
    setIncludeGallery(true);
    setCustomHeaderTitle(DEFAULT_HEADER_TITLE);
    setCustomTitle(truck.titulo || '');
    setCustomDescription(truck.descricao || '');
    setCustomHeroHighlightTop('');
    setCustomHeroHighlightBottom('');
    setSellerName(resolvedContact.sellerName);
    setSellerPhone(resolvedContact.sellerPhone);
    setCustomNotes('');
    setIncludeWhatsappQr(false);
    setErrorMsg(null);
  }, [
    truck.id,
    truck.titulo,
    truck.descricao,
    allPhotos,
    resolvedContact.sellerName,
    resolvedContact.sellerPhone,
  ]);

  const currentOptions = useMemo(
    () => ({
      includeGallery,
      includePrice,
      includeWhatsappQr,
      includeYearBadge,
      includeSpecsBadges,
      includeOpportunityBadge,
      includeRoundSeal,
      stickerTopLine1: stickerTopLine1.trim() || undefined,
      stickerTopLine2: stickerTopLine2.trim() || undefined,
      stickerTopRibbon: stickerTopRibbon.trim() || undefined,
      stickerRoundSealTop: stickerRoundSealTop.trim() || undefined,
      stickerRoundSealBottom: stickerRoundSealBottom.trim() || undefined,
      stickerBrandLine: stickerBrandLine.trim() || undefined,
      stickerModelLine: stickerModelLine.trim() || undefined,
      stickerModelTag: stickerModelTag.trim() || undefined,
      stickerPill1: stickerPill1.trim() || undefined,
      stickerPill2: stickerPill2.trim() || undefined,
      stickerPill3: stickerPill3.trim() || undefined,
      stickerPill4: stickerPill4.trim() || undefined,
      stickerPriceLabel: stickerPriceLabel.trim() || undefined,
      stickerPriceCustomValue: stickerPriceCustomValue.trim() || undefined,
      stickerPriceSubline: stickerPriceSubline.trim() || undefined,
      stickerPriceBottomTag: stickerPriceBottomTag.trim() || undefined,
      stickerCtaText: stickerCtaText.trim() || undefined,
      photoFilterPreset,
      stageBackgroundMode,
      autoCenterTruck,
      truckZoom,
      truckOffsetX,
      truckOffsetY,
      sellerName: sellerName.trim() || undefined,
      sellerPhone: sellerPhone.trim() || undefined,
      customHeaderTitle: customHeaderTitle.trim() || undefined,
      customTitle: customTitle.trim() || undefined,
      customDescription,
      customNotes: customNotes.trim() || undefined,
      customHeroHighlightTop: customHeroHighlightTop.trim() || undefined,
      customHeroHighlightBottom: customHeroHighlightBottom.trim() || undefined,
      selectedPhotoUrls: selectedPhotos.length > 0 ? selectedPhotos : undefined,
      fontFamily,
      fontScale: 'padrao' as const,
      titleCase: 'normal' as const,
      themeMode,
      layoutStyle,
    }),
    [
      includeGallery,
      includePrice,
      includeWhatsappQr,
      includeYearBadge,
      includeSpecsBadges,
      includeOpportunityBadge,
      includeRoundSeal,
      stickerTopLine1,
      stickerTopLine2,
      stickerTopRibbon,
      stickerRoundSealTop,
      stickerRoundSealBottom,
      stickerBrandLine,
      stickerModelLine,
      stickerModelTag,
      stickerPill1,
      stickerPill2,
      stickerPill3,
      stickerPill4,
      stickerPriceLabel,
      stickerPriceCustomValue,
      stickerPriceSubline,
      stickerPriceBottomTag,
      stickerCtaText,
      photoFilterPreset,
      stageBackgroundMode,
      autoCenterTruck,
      truckZoom,
      truckOffsetX,
      truckOffsetY,
      sellerName,
      sellerPhone,
      customHeaderTitle,
      customTitle,
      customDescription,
      customNotes,
      customHeroHighlightTop,
      customHeroHighlightBottom,
      selectedPhotos,
      fontFamily,
      themeMode,
      layoutStyle,
    ]
  );

  const model = useMemo(
    () => buildTruckDatasheetModel(truck, siteSettings, currentOptions),
    [truck, siteSettings, currentOptions]
  );

  const smartBrandPreview = useMemo(
    () =>
      buildSmartVehicleTitleParts({
        marca: truck.marca,
        modelo: truck.modelo,
        titulo: model.vehicleTitle,
        tracao: truck.tracao,
        ano_fabricacao: truck.ano_fabricacao,
        ano_modelo: truck.ano_modelo,
      }),
    [
      truck.marca,
      truck.modelo,
      truck.tracao,
      truck.ano_fabricacao,
      truck.ano_modelo,
      model.vehicleTitle,
    ]
  );

  const detectedBrandEmblemUrl = useMemo(
    () =>
      renderBrandEmblemPreviewDataUrl(
        smartBrandPreview.brandKey,
        truck.marca || '',
        88,
        layoutStyle === 'vitrine' ? 'light' : 'dark'
      ),
    [smartBrandPreview.brandKey, truck.marca, layoutStyle]
  );

  const priceSummary = useMemo(() => formatDatasheetPriceSummary(truck), [truck]);
  const isImageOrMobileExport = exportFormat !== 'pdf_a4';
  const effectivePreviewSizeId: DatasheetImageSizeId = isImageOrMobileExport
    ? imageSizeId
    : 'a4_portrait';

  const activeSizePreset = useMemo(
    () => getDatasheetImageSizePreset(effectivePreviewSizeId),
    [effectivePreviewSizeId]
  );
  const exportDims = useMemo(
    () => computeExportPixelDimensions(imageSizeId, imageResolutionId),
    [imageSizeId, imageResolutionId]
  );
  const effectiveFilename = useMemo(() => {
    const base =
      layoutStyle === 'vitrine'
        ? model.filename.replace(/^ficha-tecnica-/, 'anuncio-visual-')
        : layoutStyle === 'oportunidade3d'
          ? model.filename.replace(/^ficha-tecnica-/, 'oportunidade-3d-')
          : model.filename;
    return buildDatasheetAssetFilename(base, exportFormat, imageSizeId);
  }, [model.filename, layoutStyle, exportFormat, imageSizeId]);

  const useClassicPreview = exportFormat === 'pdf_a4' && layoutStyle === 'classico';

  // Generate pixel-exact live preview directly from the real canvas renderer
  useEffect(() => {
    if (useClassicPreview) {
      setIsRenderingPreview(false);
      return;
    }

    const seq = ++renderSeqRef.current;
    setIsRenderingPreview(true);

    const timer = window.setTimeout(async () => {
      try {
        const dataUrl = await renderTruckDatasheetPreviewDataUrl(
          truck,
          siteSettings,
          currentOptions,
          effectivePreviewSizeId
        );
        if (renderSeqRef.current === seq) {
          setLivePreviewUrl(dataUrl);
          setIsRenderingPreview(false);
        }
      } catch {
        if (renderSeqRef.current === seq) {
          setIsRenderingPreview(false);
        }
      }
    }, 120);

    return () => {
      window.clearTimeout(timer);
    };
  }, [truck, siteSettings, currentOptions, effectivePreviewSizeId, useClassicPreview]);

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const maxSelectablePhotos = layoutStyle === 'vitrine' ? 4 : 5;

  const togglePhotoSelection = (url: string) => {
    setSelectedPhotos((prev) => {
      if (prev.includes(url)) {
        if (prev.length <= 1) return prev;
        const next = prev.filter((item) => item !== url);
        if (next.length <= 1) setIncludeGallery(false);
        return next;
      }
      setIncludeGallery(true);
      if (prev.length >= maxSelectablePhotos) {
        return [...prev.slice(0, maxSelectablePhotos - 1), url];
      }
      return [...prev, url];
    });
  };

  const applyPhotoCountPreset = (count: number) => {
    const safeCount = Math.max(1, Math.min(combinedPhotos.length, count));
    setSelectedPhotos(combinedPhotos.slice(0, safeCount));
    setIncludeGallery(safeCount > 1);
  };

  const applyStickerPlanToState = (plan: Sticker3DCustomizationPlan) => {
    const s = plan.stickers;
    setStickerTopLine1(s.topLine1);
    setStickerTopLine2(s.topLine2);
    setStickerTopRibbon(s.topRibbon);
    setStickerRoundSealTop(s.roundSealTop);
    setStickerRoundSealBottom(s.roundSealBottom);
    setStickerBrandLine(s.brandLine);
    setStickerModelLine(s.modelLine);
    setStickerModelTag(s.modelTag);
    setStickerPill1(s.pill1);
    setStickerPill2(s.pill2);
    setStickerPill3(s.pill3);
    setStickerPill4(s.pill4);
    setIncludePrice(s.includePrice);
    setStickerPriceLabel(s.priceLabel);
    setStickerPriceCustomValue(s.priceCustomValue);
    setStickerPriceSubline(s.priceSubline);
    setStickerPriceBottomTag(s.priceBottomTag);
    setStickerCtaText(s.ctaText);
    setPhotoFilterPreset(s.photoFilterPreset);
    setIncludeOpportunityBadge(true);
    setIncludeYearBadge(true);
    setIncludeSpecsBadges(true);
    setIncludeRoundSeal(true);
    if (layoutStyle !== 'oportunidade3d') {
      setLayoutStyle('oportunidade3d');
      if (exportFormat === 'pdf_a4') {
        setExportFormat('image_png');
      }
      setImageSizeId('quadrado_1_1');
      setIncludeGallery(false);
    }
  };

  const handleUploadCustomPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (dataUrl) {
        setCustomPhotos((prev) => [dataUrl, ...prev.filter((item) => item !== dataUrl)]);
        setSelectedPhotos((prev) => [
          dataUrl,
          ...prev.filter((item) => item !== dataUrl).slice(0, maxSelectablePhotos - 1),
        ]);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleRunGeminiStickerPrompt = async (customInstructionOverride?: string) => {
    const effectiveInstruction =
      typeof customInstructionOverride === 'string' ? customInstructionOverride : aiInstruction;
    setIsAiRunning(true);
    setErrorMsg(null);

    const vehicleContext = {
      titulo: customTitle || truck.titulo,
      marca: truck.marca,
      modelo: truck.modelo,
      ano_fabricacao: truck.ano_fabricacao,
      ano_modelo: truck.ano_modelo,
      tracao: truck.tracao,
      preco: truck.preco,
      preco_Formatado: priceSummary.priceText,
      km: truck.quilometragem,
      cambio: truck.cambio,
      cidade: truck.cidade,
      estado: truck.estado,
      descricao: customDescription || truck.descricao,
    };

    try {
      const coverUrl = selectedPhotos[0] || combinedPhotos[0] || '';
      const imageDataUrl = coverUrl.startsWith('data:image/') ? coverUrl : undefined;

      const resp = await fetch('/api/gemini/sticker-3d-prompt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          vehicle: vehicleContext,
          instruction: effectiveInstruction,
          imageDataUrl,
        }),
      });

      if (resp.ok) {
        const data = (await resp.json()) as Sticker3DCustomizationPlan & {
          model?: string;
          contingency?: boolean;
        };
        applyStickerPlanToState(data);
        setAiResult(data);
      } else {
        const localPlan = buildLocalSticker3DPlan(vehicleContext, effectiveInstruction);
        applyStickerPlanToState(localPlan);
        setAiResult({ ...localPlan, model: 'motor-local-contingencia', contingency: true });
      }
    } catch {
      const localPlan = buildLocalSticker3DPlan(vehicleContext, effectiveInstruction);
      applyStickerPlanToState(localPlan);
      setAiResult({ ...localPlan, model: 'motor-local-contingencia', contingency: true });
    } finally {
      setIsAiRunning(false);
    }
  };

  const handleCopyPromptText = async (text: string, key: 'pt' | 'en' | 'howto') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2200);
    } catch {
      // Fallback ignored
    }
  };

  const handleResetDefaults = () => {
    setExportFormat(initialExportFormat);
    setImageSizeId(initialLayoutStyle === 'vitrine' ? 'a4_portrait' : 'stories_9_16');
    setImageResolutionId('hd');
    setLayoutStyle(initialLayoutStyle);
    setThemeMode('claro');
    setFontFamily('site');
    setSelectedPhotos(allPhotos.slice(0, 3));
    setIncludeGallery(true);
    setIncludePrice(true);
    setIncludeYearBadge(true);
    setIncludeSpecsBadges(true);
    setIncludeOpportunityBadge(true);
    setIncludeRoundSeal(true);
    setStickerTopLine1('OPORTUNIDADE');
    setStickerTopLine2('EM MÃOS');
    setStickerTopRibbon('OPORTUNIDADE DE NEGÓCIO');
    setStickerRoundSealTop('GRUPOS');
    setStickerRoundSealBottom('ENVIO RÁPIDO');
    setStickerBrandLine('');
    setStickerModelLine('');
    setStickerModelTag('');
    setStickerPill1('');
    setStickerPill2('MECÂNICA OK · TRABALHANDO');
    setStickerPill3('RODOAR · CLIMATIZADOR');
    setStickerPill4('BOM DE PNEUS · PRONTO PARA RODAR');
    setStickerPriceLabel('VALOR:');
    setStickerPriceCustomValue('');
    setStickerPriceSubline('OU SOB CONSULTA · ACEITA PROPOSTA');
    setStickerPriceBottomTag('PRONTA ENTREGA · ENVIO IMEDIATO');
    setStickerCtaText('FALE CONOSCO · ENVIAR MENSAGEM');
    setPhotoFilterPreset('vibrant');
    setSellerName(resolvedContact.sellerName);
    setSellerPhone(resolvedContact.sellerPhone);
    setCustomHeaderTitle(DEFAULT_HEADER_TITLE);
    setCustomTitle(truck.titulo || '');
    setCustomDescription(truck.descricao || '');
    setCustomHeroHighlightTop('');
    setCustomHeroHighlightBottom('');
    setCustomNotes('');
  };

  const runExport = async (targetFormat: DatasheetExportFormat) => {
    setIsGenerating(true);
    setErrorMsg(null);
    try {
      let filename: string;
      if (targetFormat === 'image_png' || targetFormat === 'image_jpg') {
        filename = await generateTruckDatasheetImage(
          truck,
          siteSettings,
          currentOptions,
          imageSizeId,
          imageResolutionId,
          targetFormat
        );
      } else if (targetFormat === 'pdf_mobile') {
        filename = await generateTruckDatasheetMobilePdf(
          truck,
          siteSettings,
          currentOptions,
          imageSizeId,
          imageResolutionId
        );
      } else {
        filename = await generateTruckListingPdf(truck, siteSettings, currentOptions);
      }
      onSuccess?.(filename);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Não foi possível gerar a Ficha Técnica agora.';
      setErrorMsg(msg);
      onError?.(msg);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownloadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await runExport(exportFormat);
  };

  const inputCls =
    'w-full bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-slate-700/80 rounded-xl px-3 py-2.5 text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1877f2]';
  const labelCls = 'block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5';

  const primaryCtaLabel =
    exportFormat === 'image_png'
      ? `Salvar PNG (${activeSizePreset.ratioLabel})`
      : exportFormat === 'image_jpg'
        ? `Salvar JPG (${activeSizePreset.ratioLabel})`
        : exportFormat === 'pdf_mobile'
          ? `Salvar PDF Mobile (${activeSizePreset.ratioLabel})`
          : 'Salvar PDF A4';

  const previewFrameMaxWidth =
    effectivePreviewSizeId === 'stories_9_16'
      ? 'max-w-[330px]'
      : effectivePreviewSizeId === 'feed_4_5'
        ? 'max-w-[400px]'
        : effectivePreviewSizeId === 'quadrado_1_1'
          ? 'max-w-[440px]'
          : 'max-w-[430px]';

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="truck-datasheet-modal-title"
      data-testid="truck-datasheet-modal"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-[#091329] border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-6xl max-h-[94vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Clean Top Modal Header */}
        <div className="px-4 sm:px-6 py-3.5 bg-[#040b1a] text-white border-b border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={OFFICIAL_BRAND_LOGO_PATH}
              alt="Caminhões à Venda"
              className="w-10 h-10 object-contain shrink-0"
            />
            <div className="min-w-0">
              <h2
                id="truck-datasheet-modal-title"
                className="text-sm sm:text-base font-bold font-display truncate"
              >
                {modalTitle ||
                  (layoutStyle === 'vitrine'
                    ? 'Anúncio Visual Universal · PDF & Imagem'
                    : 'Ficha Técnica · Imagem Mobile & PDF')}
              </h2>
              <p className="text-xs text-slate-400 truncate">
                {truck.titulo} · Prévia real do arquivo final
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar Ficha Técnica"
            className="min-w-[40px] min-h-[40px] rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mobile Tab Switcher (< lg) */}
        <div className="lg:hidden px-4 py-2 bg-slate-100 dark:bg-[#060e20] border-b border-slate-200 dark:border-slate-800 grid grid-cols-2 gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setMobilePane('preview')}
            className={`min-h-[42px] rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
              mobilePane === 'preview'
                ? 'bg-[#1877f2] text-white'
                : 'bg-white dark:bg-[#0c1a36] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800'
            }`}
          >
            <Eye className="w-4 h-4" />
            <span>Prévia Real</span>
          </button>
          <button
            type="button"
            onClick={() => setMobilePane('controls')}
            className={`min-h-[42px] rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
              mobilePane === 'controls'
                ? 'bg-[#1877f2] text-white'
                : 'bg-white dark:bg-[#0c1a36] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800'
            }`}
          >
            <Sliders className="w-4 h-4" />
            <span>Tamanho e Textos</span>
          </button>
        </div>

        {/* Main Scrollable Content */}
        <form
          onSubmit={handleDownloadSubmit}
          className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12"
        >
          {/* Left Column: Clean Streamlined Controls */}
          <div
            className={`lg:col-span-5 p-4 sm:p-5 space-y-5 lg:border-r border-slate-200 dark:border-slate-800 ${
              mobilePane === 'preview' ? 'hidden lg:block' : 'block'
            }`}
          >
            {/* 0. Visual Model Switcher (Universal Light Poster vs Mobile Navy vs Classic Print) */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#1877f2]" />
                  Modelo Visual do Anúncio
                </h3>
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Neutro · Qualquer caminhão
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Modelo visual do documento">
                {(
                  [
                    {
                      id: 'oportunidade3d',
                      label: 'Oportunidade 3D',
                      sub: 'Tela Cheia · Adesivo Relevo',
                      badge: 'NOVO',
                    },
                    { id: 'vitrine', label: 'Anúncio Claro', sub: 'Universal · Ficha', badge: null },
                    { id: 'oferta', label: 'Mobile Navy', sub: 'Escuro HD', badge: null },
                    { id: 'classico', label: 'Clássico A4', sub: 'Impressão', badge: null },
                  ] as const
                ).map((item) => {
                  const active = layoutStyle === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setLayoutStyle(item.id);
                        if (item.id === 'classico') {
                          setExportFormat('pdf_a4');
                        } else if (item.id === 'oportunidade3d') {
                          if (exportFormat === 'pdf_a4') {
                            setExportFormat('image_png');
                          }
                          setImageSizeId('quadrado_1_1');
                          setIncludeGallery(false);
                        }
                      }}
                      aria-pressed={active}
                      className={`min-h-[50px] px-3 py-2 rounded-xl border text-left transition cursor-pointer relative ${
                        active
                          ? 'bg-[#0b1f47] border-[#38bdf8] text-white shadow-sm'
                          : 'bg-slate-50 dark:bg-[#060f24] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-slate-400'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold leading-tight truncate">{item.label}</span>
                        {item.badge && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-400 text-[#041029] text-[9px] font-extrabold shrink-0">
                            {item.badge}
                          </span>
                        )}
                      </div>
                      <div
                        className={`text-[10.5px] mt-0.5 truncate ${
                          active ? 'text-sky-300' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {item.sub}
                      </div>
                    </button>
                  );
                })}
              </div>

              {layoutStyle === 'classico' && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setThemeMode('claro')}
                    className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                      themeMode === 'claro'
                        ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900'
                        : 'bg-slate-50 dark:bg-[#060f24] border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Sun className="w-3.5 h-3.5" /> Claro
                  </button>
                  <button
                    type="button"
                    onClick={() => setThemeMode('escuro')}
                    className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                      themeMode === 'escuro'
                        ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900'
                        : 'bg-slate-50 dark:bg-[#060f24] border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Moon className="w-3.5 h-3.5" /> Escuro
                  </button>
                </div>
              )}

              {/* Live auto-detected 3D brand emblem & deduplicated model headline */}
              <div className="flex items-center gap-3 rounded-xl bg-slate-50 dark:bg-[#060f24] border border-slate-200 dark:border-slate-800 px-3 py-2">
                {detectedBrandEmblemUrl && (
                  <img
                    src={detectedBrandEmblemUrl}
                    alt={`Logo ${smartBrandPreview.brandDisplayName}`}
                    className="w-10 h-10 object-contain shrink-0"
                  />
                )}
                <div className="min-w-0 leading-tight">
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                    Marca reconhecida:{' '}
                    <span className="font-bold text-slate-800 dark:text-slate-100">
                      {smartBrandPreview.brandDisplayName}
                    </span>
                  </div>
                  <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate mt-0.5">
                    {smartBrandPreview.modelTitle}
                    {smartBrandPreview.yearLabel ? ` | ${smartBrandPreview.yearLabel}` : ''}
                  </div>
                </div>
              </div>
            </section>

            <hr className="border-slate-200 dark:border-slate-800" />

            {/* 1. Export Format & Mobile Size */}
            <section className="space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Smartphone className="w-4 h-4 text-[#1877f2]" />
                  Formato e Tamanho
                </h3>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                  {isImageOrMobileExport
                    ? `${exportDims.width}×${exportDims.height} px`
                    : 'A4 · 210×297 mm'}
                </span>
              </div>

              {/* Format Segmented Grid */}
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Formato de exportação">
                {(
                  [
                    { id: 'pdf_a4', label: 'PDF A4', sub: 'Folha completa', icon: FileText },
                    { id: 'image_png', label: 'Imagem PNG', sub: 'Máxima nitidez', icon: ImageIcon },
                    { id: 'image_jpg', label: 'Imagem JPG', sub: 'Leve p/ WhatsApp', icon: ImageIcon },
                    { id: 'pdf_mobile', label: 'PDF Mobile', sub: 'Tela cheia celular', icon: Smartphone },
                  ] as const
                ).map((opt) => {
                  const Icon = opt.icon;
                  const active = exportFormat === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setExportFormat(opt.id);
                        if (opt.id !== 'pdf_a4' && layoutStyle === 'classico') {
                          setLayoutStyle('vitrine');
                        }
                      }}
                      aria-pressed={active}
                      className={`min-h-[48px] px-3 py-2 rounded-xl border text-left transition cursor-pointer flex items-center gap-2.5 ${
                        active
                          ? 'bg-[#0b1f47] border-[#38bdf8] text-white'
                          : 'bg-slate-50 dark:bg-[#060f24] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-slate-400 dark:hover:border-slate-600'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#fbbf24]' : 'text-[#1877f2]'}`} />
                      <div className="min-w-0 leading-tight">
                        <div className="text-xs font-bold truncate">{opt.label}</div>
                        <div className={`text-[11px] truncate ${active ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'}`}>
                          {opt.sub}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Mobile Image Size Selector */}
              {isImageOrMobileExport && (
                <div className="space-y-3 pt-1">
                  <div>
                    <span className={labelCls}>Tamanho da arte</span>
                    <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Tamanho da imagem">
                      {DATASHEET_IMAGE_SIZE_PRESETS.map((preset) => {
                        const active = imageSizeId === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => setImageSizeId(preset.id)}
                            aria-pressed={active}
                            className={`min-h-[48px] px-3 py-2 rounded-xl border text-left transition cursor-pointer ${
                              active
                                ? 'bg-[#1877f2] border-[#1877f2] text-white'
                                : 'bg-slate-50 dark:bg-[#060f24] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-[#1877f2]/60'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-bold truncate">{preset.shortLabel}</span>
                              <span
                                className={`text-[10px] font-bold tabular-nums ${
                                  active ? 'text-blue-100' : 'text-slate-400'
                                }`}
                              >
                                {preset.ratioLabel}
                              </span>
                            </div>
                            <div
                              className={`text-[10.5px] mt-0.5 truncate ${
                                active ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {preset.recommendedFor}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <span className={labelCls}>Qualidade / Resolução</span>
                    <div className="grid grid-cols-3 gap-2">
                      {(Object.keys(DATASHEET_IMAGE_RESOLUTIONS) as DatasheetImageResolutionId[]).map(
                        (resKey) => {
                          const meta = DATASHEET_IMAGE_RESOLUTIONS[resKey];
                          const active = imageResolutionId === resKey;
                          const dims = computeExportPixelDimensions(imageSizeId, resKey);
                          return (
                            <button
                              key={resKey}
                              type="button"
                              onClick={() => setImageResolutionId(resKey)}
                              aria-pressed={active}
                              title={meta.hint}
                              className={`min-h-[44px] py-1.5 px-2 rounded-xl border text-center transition cursor-pointer ${
                                active
                                  ? 'bg-[#0b1f47] border-[#38bdf8] text-white'
                                  : 'bg-slate-50 dark:bg-[#060f24] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-slate-400'
                              }`}
                            >
                              <span className="block text-xs font-bold">{meta.shortLabel}</span>
                              <span className={`block text-[10px] tabular-nums ${active ? 'text-sky-300' : 'text-slate-400'}`}>
                                {dims.width}×{dims.height}
                              </span>
                            </button>
                          );
                        }
                      )}
                    </div>
                  </div>
                </div>
              )}

            </section>

            {/* Hairline Divider */}
            <hr className="border-slate-200 dark:border-slate-800" />

            {/* 2. Quick Toggles, Price Decision, 3D Stickers & 3-Photo Picker */}
            <section className="space-y-3">
              {/* Explicit Price Visibility Selector ("Escolher se boto o valor") */}
              <div className="space-y-1.5">
                <span className={labelCls}>Valor do caminhão na arte</span>
                <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Exibição do valor na arte">
                  <button
                    type="button"
                    onClick={() => setIncludePrice(true)}
                    aria-pressed={includePrice}
                    className={`min-h-[40px] px-2.5 py-1.5 rounded-xl border text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5 ${
                      includePrice
                        ? 'bg-emerald-600 border-emerald-500 text-white'
                        : 'bg-slate-50 dark:bg-[#060f24] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <Check className={`w-3.5 h-3.5 ${includePrice ? 'opacity-100' : 'opacity-0 w-0'}`} />
                    <span className="truncate">Com Valor ({priceSummary.priceText})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIncludePrice(false)}
                    aria-pressed={!includePrice}
                    className={`min-h-[40px] px-2.5 py-1.5 rounded-xl border text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5 ${
                      !includePrice
                        ? 'bg-[#0b1f47] border-[#38bdf8] text-white'
                        : 'bg-slate-50 dark:bg-[#060f24] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <Check className={`w-3.5 h-3.5 ${!includePrice ? 'opacity-100' : 'opacity-0 w-0'}`} />
                    <span className="truncate">Sem Valor (Sob Consulta)</span>
                  </button>
                </div>
              </div>

              {/* 3D Embossed Sticker Layer & Gemini Free Prompt Assistant when "Oportunidade 3D" is active */}
              {layoutStyle === 'oportunidade3d' && (
                <div className="rounded-2xl bg-amber-50/80 dark:bg-[#0c1b3a] border border-amber-300/80 dark:border-sky-500/40 p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Wand2 className="w-4 h-4 text-amber-500 shrink-0" />
                      IA Gemini Grátis · Editar Arte & Criar Prompt 3D
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-extrabold">
                      API Gratuita
                    </span>
                  </div>

                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                    Envie qualquer foto, descreva como quer os adesivos 3D ou clique em um comando rápido. A IA atualiza a arte ao vivo e gera o <strong>Prompt Mestre (PT/EN) + Guia Passo a Passo</strong> sem precisar de chave paga.
                  </p>

                  {/* Custom Image Upload button inside Oportunidade 3D */}
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleUploadCustomPhoto}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#060f24] hover:border-[#1877f2] border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-white text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer shadow-xs"
                    >
                      <Upload className="w-3.5 h-3.5 text-[#1877f2]" />
                      <span>Carregar Minha Foto para Editar</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const presetInstruction =
                          'Estilo Scania T 113 H 360 Bicuda Clássico 1996/1996, mecânica ok trabalhando, rodoar climatizador, bom de pneus pronto para rodar, valor R$ 178.000,00 ou sob consulta aceita proposta';
                        setAiInstruction(presetInstruction);
                        void handleRunGeminiStickerPrompt(presetInstruction);
                      }}
                      className="px-2.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-extrabold inline-flex items-center gap-1 transition cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Padrão Scania 113H 3D</span>
                    </button>
                  </div>

                  {/* Quick 1-click AI Prompt Suggestions */}
                  <div className="space-y-1.5">
                    <span className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      Descreva como quer editar a foto ou criar o prompt:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        {
                          label: 'Oportunidade em Mãos + Com Valor',
                          cmd: 'Coloque Oportunidade em Mãos no topo, mecânica ok trabalhando em vermelho, rodoar climatizador, bom de pneus e mostre o valor em destaque com pronta entrega',
                        },
                        {
                          label: 'Sem Valor (Só Sob Consulta)',
                          cmd: 'Deixe sem valor numérico, coloque Sob Consulta Aceita Proposta na placa direita e destaque revisado pronto para trabalhar',
                        },
                        {
                          label: 'Abaixo da FIPE · Repasse',
                          cmd: 'Destaque Oferta Única Abaixo da FIPE Repasse, 100% revisado trabalhando e filtro de cor vibrante',
                        },
                        {
                          label: 'Raridade Clássico Bicuda',
                          cmd: 'Destaque Raridade em Mãos, etiqueta Bicuda Clássico, mecânica ok trabalhando e luz quente pôr do sol',
                        },
                      ].map((chip) => (
                        <button
                          key={chip.label}
                          type="button"
                          onClick={() => {
                            setAiInstruction(chip.cmd);
                            void handleRunGeminiStickerPrompt(chip.cmd);
                          }}
                          className="px-2 py-1 rounded-lg bg-white dark:bg-[#060f24] hover:border-amber-400 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[10.5px] font-bold transition cursor-pointer"
                        >
                          {chip.label}
                        </button>
                      ))}
                    </div>

                    <textarea
                      rows={2}
                      value={aiInstruction}
                      onChange={(e) => setAiInstruction(e.target.value)}
                      placeholder="Ex: Coloque Scania T 113 H 360 Bicuda Clássico, ano 1996/1996, mecânica ok trabalhando, valor R$ 178.000,00 e gere o prompt completo..."
                      className={inputCls}
                    />

                    <button
                      type="button"
                      disabled={isAiRunning}
                      onClick={() => void handleRunGeminiStickerPrompt()}
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-[#1877f2] hover:bg-[#166fe5] text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 transition cursor-pointer shadow-sm disabled:opacity-60"
                    >
                      {isAiRunning ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Analisando imagem e gerando Prompt + Adesivos 3D...</span>
                        </>
                      ) : (
                        <>
                          <Wand2 className="w-4 h-4 text-amber-300" />
                          <span>Aplicar na Arte & Gerar Prompt com IA (Gemini Grátis)</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Generated Master Prompt & How-To Output */}
                  {aiResult && (
                    <div className="rounded-xl bg-white dark:bg-[#060f24] border border-slate-200 dark:border-slate-700 p-2.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-extrabold text-emerald-700 dark:text-emerald-400">
                          {aiResult.assistantSummary}
                        </span>
                        <span className="text-[10px] font-semibold text-slate-400">
                          {aiResult.contingency ? 'Motor Local Instantâneo' : 'Gemini 4 Free'}
                        </span>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-[10.5px] font-bold text-slate-700 dark:text-slate-200">
                            Prompt Mestre (Português) — pronto para copiar:
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleCopyPromptText(aiResult.masterPromptPt, 'pt')}
                            className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-[10px] font-bold text-[#1877f2] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Copy className="w-3 h-3" />
                            <span>{copiedKey === 'pt' ? 'Copiado!' : 'Copiar PT'}</span>
                          </button>
                        </div>
                        <pre className="text-[10.5px] text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-[#040a18] rounded-lg p-2 whitespace-pre-wrap font-mono max-h-32 overflow-y-auto border border-slate-200/70 dark:border-slate-800">
                          {aiResult.masterPromptPt}
                        </pre>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-[10.5px] font-bold text-slate-700 dark:text-slate-200">
                            Master Prompt (English) — Image Generators:
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleCopyPromptText(aiResult.masterPromptEn, 'en')}
                            className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-[10px] font-bold text-[#1877f2] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Copy className="w-3 h-3" />
                            <span>{copiedKey === 'en' ? 'Copiado!' : 'Copiar EN'}</span>
                          </button>
                        </div>
                        <pre className="text-[10.5px] text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-[#040a18] rounded-lg p-2 whitespace-pre-wrap font-mono max-h-28 overflow-y-auto border border-slate-200/70 dark:border-slate-800">
                          {aiResult.masterPromptEn}
                        </pre>
                      </div>

                      <div className="space-y-1">
                        <span className="block text-[10.5px] font-bold text-slate-700 dark:text-slate-200">
                          Como Fazer / Guia Passo a Passo:
                        </span>
                        <div className="text-[10.5px] text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-[#040a18] rounded-lg p-2 whitespace-pre-line border border-slate-200/70 dark:border-slate-800">
                          {aiResult.howToGuide}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Standardized Social Media Background & Stage Recreation Mode */}
                  <div className="rounded-xl bg-white/90 dark:bg-[#060f24] border border-sky-400/50 dark:border-sky-500/40 p-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold text-slate-900 dark:text-white">
                        Padrão de Fundo &amp; Centralização (Redes Sociais):
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setAutoCenterTruck(true);
                          setTruckZoom(1.0);
                          setTruckOffsetX(0);
                          setTruckOffsetY(0);
                        }}
                        className="px-2 py-0.5 rounded bg-sky-500/15 hover:bg-sky-500/25 text-sky-700 dark:text-sky-300 text-[10px] font-extrabold cursor-pointer"
                      >
                        Centralizar Caminhão
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          {
                            id: 'estudio_padrao',
                            label: 'Céu & Asfalto Padronizado',
                            sub: 'Centralizado · Sem cortar',
                          },
                          {
                            id: 'vitrine_social_navy',
                            label: 'Estúdio Navy & Ouro',
                            sub: 'Padrão Feed Escuro',
                          },
                          {
                            id: 'vitrine_moldura_3d',
                            label: 'Vitrine Moldura 3D',
                            sub: 'Quadro Central 3D',
                          },
                          {
                            id: 'tela_cheia_ajustada',
                            label: 'Foto Tela Cheia',
                            sub: 'Zoom completo',
                          },
                        ] as const
                      ).map((mode) => {
                        const active = stageBackgroundMode === mode.id;
                        return (
                          <button
                            key={mode.id}
                            type="button"
                            onClick={() => setStageBackgroundMode(mode.id)}
                            className={`px-2.5 py-1.5 rounded-lg border text-left transition cursor-pointer ${
                              active
                                ? 'bg-[#0b1f47] border-[#38bdf8] text-white'
                                : 'bg-slate-50 dark:bg-[#040a18] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-sky-400'
                            }`}
                          >
                            <div className="text-[11px] font-bold leading-tight truncate">
                              {mode.label}
                            </div>
                            <div
                              className={`text-[9.5px] truncate ${
                                active ? 'text-sky-300' : 'text-slate-400'
                              }`}
                            >
                              {mode.sub}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {/* Smart Truck Position & Zoom Fine-Tuning Controls */}
                    <div className="grid grid-cols-3 gap-2 pt-1">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-0.5">
                          Tamanho ({Math.round(truckZoom * 100)}%)
                        </label>
                        <input
                          type="range"
                          min={0.7}
                          max={1.35}
                          step={0.03}
                          value={truckZoom}
                          onChange={(e) => setTruckZoom(Number(e.target.value))}
                          className="w-full accent-[#1877f2] cursor-pointer"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-0.5">
                          Esquerda / Direita ({truckOffsetX > 0 ? `+${truckOffsetX}` : truckOffsetX}%)
                        </label>
                        <input
                          type="range"
                          min={-30}
                          max={30}
                          step={2}
                          value={truckOffsetX}
                          onChange={(e) => setTruckOffsetX(Number(e.target.value))}
                          className="w-full accent-[#1877f2] cursor-pointer"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-0.5">
                          Subir / Descer ({truckOffsetY > 0 ? `+${truckOffsetY}` : truckOffsetY}%)
                        </label>
                        <input
                          type="range"
                          min={-25}
                          max={25}
                          step={2}
                          value={truckOffsetY}
                          onChange={(e) => setTruckOffsetY(Number(e.target.value))}
                          className="w-full accent-[#1877f2] cursor-pointer"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Photo Filter / Lighting Enhancement Selector */}
                  <div className="space-y-1">
                    <span className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      Realce da Foto do Caminhão:
                    </span>
                    <div className="grid grid-cols-4 gap-1.5">
                      {(
                        [
                          { id: 'vibrant', label: 'Vibrante' },
                          { id: 'warm_sunset', label: 'Quente 3D' },
                          { id: 'high_contrast', label: 'Nitidez HD' },
                          { id: 'natural', label: 'Original' },
                        ] as const
                      ).map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setPhotoFilterPreset(preset.id)}
                          className={`py-1.5 px-2 rounded-lg text-[10.5px] font-bold border transition cursor-pointer ${
                            photoFilterPreset === preset.id
                              ? 'bg-[#0b1f47] border-[#38bdf8] text-white'
                              : 'bg-white dark:bg-[#060f24] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Layer Visibility Toggles */}
                  <div className="grid grid-cols-1 gap-1.5 pt-1">
                    <label className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer">
                      <span>Brasão 3D &ldquo;Oportunidade em Mãos&rdquo; no topo</span>
                      <input
                        type="checkbox"
                        checked={includeOpportunityBadge}
                        onChange={(e) => setIncludeOpportunityBadge(e.target.checked)}
                        className="w-4 h-4 accent-[#1877f2] rounded cursor-pointer"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer">
                      <span>Selo Redondo 3D &ldquo;Grupos · Envio Rápido&rdquo;</span>
                      <input
                        type="checkbox"
                        checked={includeRoundSeal}
                        onChange={(e) => setIncludeRoundSeal(e.target.checked)}
                        className="w-4 h-4 accent-[#1877f2] rounded cursor-pointer"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer">
                      <span>Adesivo 3D do Ano ({truck.ano_fabricacao}/{truck.ano_modelo})</span>
                      <input
                        type="checkbox"
                        checked={includeYearBadge}
                        onChange={(e) => setIncludeYearBadge(e.target.checked)}
                        className="w-4 h-4 accent-[#1877f2] rounded cursor-pointer"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer">
                      <span>Adesivos 3D Empilhados (Mecânica, Rodoar, Pneus)</span>
                      <input
                        type="checkbox"
                        checked={includeSpecsBadges}
                        onChange={(e) => setIncludeSpecsBadges(e.target.checked)}
                        className="w-4 h-4 accent-[#1877f2] rounded cursor-pointer"
                      />
                    </label>
                  </div>

                  {/* Collapsible Manual Sticker-by-Sticker Editor */}
                  <div className="pt-1 border-t border-amber-300/60 dark:border-slate-700/70">
                    <button
                      type="button"
                      onClick={() => setShowManualStickerFields((prev) => !prev)}
                      className="w-full flex items-center justify-between text-xs font-extrabold text-slate-800 dark:text-slate-100 py-1 cursor-pointer"
                    >
                      <span>Editar Textos de Cada Adesivo 3D Manualmente</span>
                      {showManualStickerFields ? (
                        <ChevronUp className="w-4 h-4 text-slate-500" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-500" />
                      )}
                    </button>

                    {showManualStickerFields && (
                      <div className="space-y-2.5 pt-2">
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className={labelCls}>Brasão Topo · Linha 1 (Ouro)</label>
                            <input
                              type="text"
                              value={stickerTopLine1}
                              onChange={(e) => setStickerTopLine1(e.target.value)}
                              placeholder="OPORTUNIDADE"
                              className={inputCls}
                            />
                          </div>
                          <div>
                            <label className={labelCls}>Brasão Topo · Linha 2 (Prata)</label>
                            <input
                              type="text"
                              value={stickerTopLine2}
                              onChange={(e) => setStickerTopLine2(e.target.value)}
                              placeholder="EM MÃOS"
                              className={inputCls}
                            />
                          </div>
                        </div>

                        <div>
                          <label className={labelCls}>Faixa Dourada do Brasão</label>
                          <input
                            type="text"
                            value={stickerTopRibbon}
                            onChange={(e) => setStickerTopRibbon(e.target.value)}
                            placeholder="OPORTUNIDADE DE NEGÓCIO"
                            className={inputCls}
                          />
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <label className={labelCls}>Placa 3D · Marca</label>
                            <input
                              type="text"
                              value={stickerBrandLine}
                              onChange={(e) => setStickerBrandLine(e.target.value)}
                              placeholder={smartBrandPreview.brandDisplayName.toUpperCase()}
                              className={inputCls}
                            />
                          </div>
                          <div>
                            <label className={labelCls}>Placa 3D · Modelo</label>
                            <input
                              type="text"
                              value={stickerModelLine}
                              onChange={(e) => setStickerModelLine(e.target.value)}
                              placeholder={smartBrandPreview.modelTitle.toUpperCase()}
                              className={inputCls}
                            />
                          </div>
                          <div>
                            <label className={labelCls}>Etiqueta Modelo</label>
                            <input
                              type="text"
                              value={stickerModelTag}
                              onChange={(e) => setStickerModelTag(e.target.value)}
                              placeholder="BICUDA · CLÁSSICO"
                              className={inputCls}
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div>
                            <label className={labelCls}>Adesivo 1 (Ano · Medalhão Ouro)</label>
                            <input
                              type="text"
                              value={stickerPill1}
                              onChange={(e) => setStickerPill1(e.target.value)}
                              placeholder={`ANO: ${truck.ano_fabricacao} / ${truck.ano_modelo}`}
                              className={inputCls}
                            />
                          </div>
                          <div>
                            <label className={labelCls}>Adesivo 2 (Destaque Vermelho)</label>
                            <input
                              type="text"
                              value={stickerPill2}
                              onChange={(e) => setStickerPill2(e.target.value)}
                              placeholder="MECÂNICA OK · TRABALHANDO"
                              className={inputCls}
                            />
                          </div>
                          <div>
                            <label className={labelCls}>Adesivo 3 (Pílula Branca)</label>
                            <input
                              type="text"
                              value={stickerPill3}
                              onChange={(e) => setStickerPill3(e.target.value)}
                              placeholder="RODOAR · CLIMATIZADOR"
                              className={inputCls}
                            />
                          </div>
                          <div>
                            <label className={labelCls}>Adesivo 4 (Pílula Branca)</label>
                            <input
                              type="text"
                              value={stickerPill4}
                              onChange={(e) => setStickerPill4(e.target.value)}
                              placeholder="BOM DE PNEUS · PRONTO PARA RODAR"
                              className={inputCls}
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div>
                            <label className={labelCls}>Valor Personalizado (Placa Direita)</label>
                            <input
                              type="text"
                              value={stickerPriceCustomValue}
                              onChange={(e) => setStickerPriceCustomValue(e.target.value)}
                              placeholder={priceSummary.priceText}
                              className={inputCls}
                            />
                          </div>
                          <div>
                            <label className={labelCls}>Subtítulo do Valor</label>
                            <input
                              type="text"
                              value={stickerPriceSubline}
                              onChange={(e) => setStickerPriceSubline(e.target.value)}
                              placeholder="OU SOB CONSULTA · ACEITA PROPOSTA"
                              className={inputCls}
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div>
                            <label className={labelCls}>Etiqueta Inferior do Valor</label>
                            <input
                              type="text"
                              value={stickerPriceBottomTag}
                              onChange={(e) => setStickerPriceBottomTag(e.target.value)}
                              placeholder="PRONTA ENTREGA · ENVIO IMEDIATO"
                              className={inputCls}
                            />
                          </div>
                          <div>
                            <label className={labelCls}>Barra WhatsApp Rodapé</label>
                            <input
                              type="text"
                              value={stickerCtaText}
                              onChange={(e) => setStickerCtaText(e.target.value)}
                              placeholder="FALE CONOSCO · ENVIAR MENSAGEM"
                              className={inputCls}
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <label className="flex items-center justify-between gap-3 py-1.5 cursor-pointer">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                    Mostrar fotos extras no anúncio (
                    {includeGallery && selectedPhotos.length > 1
                      ? `${Math.min(selectedPhotos.length, maxSelectablePhotos)} fotos`
                      : 'só capa tela cheia'}
                    )
                  </span>
                  <input
                    type="checkbox"
                    checked={includeGallery}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setIncludeGallery(next);
                      if (next && selectedPhotos.length <= 1 && combinedPhotos.length >= 2) {
                        setSelectedPhotos(combinedPhotos.slice(0, Math.min(3, combinedPhotos.length)));
                      }
                    }}
                    className="w-4 h-4 accent-[#1877f2] rounded cursor-pointer"
                  />
                </label>

                <label
                  className={`flex items-center justify-between gap-3 py-1.5 ${
                    model.whatsappContactUrl ? 'cursor-pointer' : 'opacity-50 cursor-not-allowed'
                  }`}
                >
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5">
                    <QrCode className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span>Incluir QR Code do WhatsApp</span>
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

              {/* Direct WhatsApp & Advertiser Fields (always visible for instant verification) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <div>
                  <label
                    htmlFor="datasheet-seller-phone"
                    className={`${labelCls} inline-flex items-center gap-1.5`}
                  >
                    <Phone className="w-3 h-3 text-emerald-500 shrink-0" />
                    <span>WhatsApp no cartão</span>
                  </label>
                  <input
                    id="datasheet-seller-phone"
                    type="text"
                    value={sellerPhone}
                    onChange={(e) => setSellerPhone(e.target.value)}
                    placeholder="(49) 99936-2681"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor="datasheet-seller-name" className={labelCls}>
                    Anunciante / Loja
                  </label>
                  <input
                    id="datasheet-seller-name"
                    type="text"
                    value={sellerName}
                    onChange={(e) => setSellerName(e.target.value)}
                    placeholder="Opcional (ex: Paraná Caminhões)"
                    className={inputCls}
                  />
                </div>
              </div>

              {combinedPhotos.length > 0 && (
                <div className="space-y-2 pt-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-800 dark:text-white inline-flex items-center gap-1.5">
                      <Camera className="w-3.5 h-3.5 text-[#1877f2]" />
                      Fotos ({Math.min(selectedPhotos.length, maxSelectablePhotos)}/{maxSelectablePhotos})
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="px-2 py-0.5 rounded-lg text-[10.5px] font-bold border border-[#1877f2]/40 bg-[#1877f2]/10 text-[#1877f2] dark:text-sky-300 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Upload className="w-3 h-3" />
                        <span>+ Foto</span>
                      </button>
                      {combinedPhotos.length >= 2 && (
                        <>
                          <button
                            type="button"
                            onClick={() => applyPhotoCountPreset(1)}
                            className={`px-2 py-0.5 rounded-lg text-[10.5px] font-bold border transition cursor-pointer ${
                              !includeGallery || selectedPhotos.length === 1
                                ? 'bg-[#1877f2] border-[#1877f2] text-white'
                                : 'bg-slate-50 dark:bg-[#060f24] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            1 foto
                          </button>
                          {combinedPhotos.length >= 3 && (
                            <button
                              type="button"
                              onClick={() => applyPhotoCountPreset(3)}
                              className={`px-2 py-0.5 rounded-lg text-[10.5px] font-bold border transition cursor-pointer ${
                                includeGallery && selectedPhotos.length === 3
                                  ? 'bg-[#1877f2] border-[#1877f2] text-white'
                                  : 'bg-slate-50 dark:bg-[#060f24] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              3 fotos
                            </button>
                          )}
                          {combinedPhotos.length >= 4 && (
                            <button
                              type="button"
                              onClick={() => applyPhotoCountPreset(maxSelectablePhotos)}
                              className={`px-2 py-0.5 rounded-lg text-[10.5px] font-bold border transition cursor-pointer ${
                                includeGallery && selectedPhotos.length >= 4
                                  ? 'bg-[#1877f2] border-[#1877f2] text-white'
                                  : 'bg-slate-50 dark:bg-[#060f24] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {maxSelectablePhotos} fotos
                            </button>
                          )}
                        </>
                      )}
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        1ª = Capa
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {combinedPhotos.map((url, idx) => {
                      const activePhotos = selectedPhotos.slice(0, maxSelectablePhotos);
                      const orderIdx = activePhotos.indexOf(url);
                      const isSelected = orderIdx !== -1;
                      return (
                        <button
                          key={`${url.slice(0, 48)}-${idx}`}
                          type="button"
                          onClick={() => togglePhotoSelection(url)}
                          className={`relative aspect-[4/3] rounded-xl overflow-hidden border-2 transition cursor-pointer ${
                            isSelected
                              ? 'border-[#1877f2]'
                              : 'border-slate-200 dark:border-slate-700 opacity-50 hover:opacity-90'
                          }`}
                          title={isSelected ? 'Remover da ficha' : 'Incluir na ficha'}
                        >
                          <img
                            src={url}
                            alt={`Foto ${idx + 1} de ${truck.titulo}`}
                            className="w-full h-full object-cover"
                          />
                          {isSelected && (
                            <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-[#1877f2] text-white text-[9px] font-bold">
                              {orderIdx === 0 ? 'Capa' : `#${orderIdx + 1}`}
                            </span>
                          )}
                          {isSelected && (
                            <span className="absolute bottom-1 right-1 w-4 h-4 rounded-full bg-emerald-500 text-white flex items-center justify-center">
                              <Check className="w-2.5 h-2.5" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>

            {/* Hairline Divider */}
            <hr className="border-slate-200 dark:border-slate-800" />

            {/* 3. Collapsible Text & Font Customization */}
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setShowTextEditor((prev) => !prev)}
                  className="text-xs font-bold text-slate-800 dark:text-white inline-flex items-center gap-1.5 cursor-pointer py-1"
                >
                  <Sliders className="w-3.5 h-3.5 text-[#1877f2]" />
                  <span>Editar textos e fonte</span>
                  {showTextEditor ? (
                    <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleResetDefaults}
                  className="text-[11px] font-semibold text-slate-500 hover:text-[#1877f2] dark:text-slate-400 inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Restaurar
                </button>
              </div>

              {showTextEditor && (
                <div className="space-y-3 pt-1">
                  <div>
                    <label htmlFor="datasheet-vehicle-title" className={labelCls}>
                      Título do Veículo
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

                  {layoutStyle === 'vitrine' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label htmlFor="datasheet-hero-top" className={labelCls}>
                          Selo da Foto — Linha 1
                        </label>
                        <input
                          id="datasheet-hero-top"
                          type="text"
                          value={customHeroHighlightTop}
                          onChange={(e) => setCustomHeroHighlightTop(e.target.value)}
                          placeholder="Excelente estado"
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label htmlFor="datasheet-hero-bottom" className={labelCls}>
                          Selo da Foto — Linha 2
                        </label>
                        <input
                          id="datasheet-hero-bottom"
                          type="text"
                          value={customHeroHighlightBottom}
                          onChange={(e) => setCustomHeroHighlightBottom(e.target.value)}
                          placeholder="Pronto para trabalhar!"
                          className={inputCls}
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label htmlFor="datasheet-header-title" className={labelCls}>
                      Nome no Topo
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
                    <label htmlFor="datasheet-vehicle-description" className={labelCls}>
                      Descrição / Destaques
                    </label>
                    <textarea
                      id="datasheet-vehicle-description"
                      rows={2}
                      value={customDescription}
                      onChange={(e) => setCustomDescription(e.target.value)}
                      placeholder="Informações e diferenciais do veículo..."
                      className={inputCls}
                    />
                  </div>

                  <div>
                    <label htmlFor="datasheet-custom-notes" className={labelCls}>
                      Observação extra (opcional)
                    </label>
                    <input
                      id="datasheet-custom-notes"
                      type="text"
                      value={customNotes}
                      onChange={(e) => setCustomNotes(e.target.value)}
                      placeholder="Ex: Aceita troca sob avaliação"
                      className={inputCls}
                    />
                  </div>

                  <div>
                    <span className={labelCls}>Tipografia</span>
                    <div className="grid grid-cols-4 gap-1.5">
                      {DATASHEET_FONT_PRESETS.map((preset) => {
                        const active = fontFamily === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => setFontFamily(preset.id)}
                            className={`py-2 rounded-xl border text-center transition cursor-pointer ${
                              active
                                ? 'bg-[#1877f2] border-[#1877f2] text-white'
                                : 'bg-slate-50 dark:bg-[#060f24] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            <span className="block text-xs font-bold">{preset.shortLabel}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </section>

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

          {/* Right Column: 100% REAL WYSIWYG LIVE PREVIEW STAGE */}
          <div
            className={`lg:col-span-7 p-4 sm:p-6 bg-slate-100/80 dark:bg-[#040a17] flex flex-col items-center justify-start gap-3 ${
              mobilePane === 'controls' ? 'hidden lg:flex' : 'flex'
            }`}
          >
            {/* Clean Unboxed Preview Metadata Bar */}
            <div className="w-full flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {useClassicPreview
                  ? 'Prévia · Editorial Clássico A4'
                  : `Prévia real · ${activeSizePreset.label}`}
              </span>
              <span className="tabular-nums">
                {isImageOrMobileExport
                  ? `${activeSizePreset.ratioLabel} · ${exportDims.width}×${exportDims.height} px · Sem links`
                  : 'A4 210×297 mm · Sem links'}
              </span>
            </div>

            {useClassicPreview ? (
              /* Clean Classic Paper Print Summary */
              <div
                data-testid="truck-datasheet-preview"
                className={`w-full max-w-[440px] rounded-2xl border shadow-xl overflow-hidden ${
                  themeMode === 'escuro'
                    ? 'bg-[#040a18] text-slate-100 border-slate-700'
                    : 'bg-white text-slate-900 border-slate-300'
                }`}
              >
                <div className="bg-[#040a18] text-white px-4 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={OFFICIAL_BRAND_LOGO_PATH}
                      alt="Caminhões à Venda"
                      className="w-9 h-9 object-contain shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">{model.headerTitle}</div>
                      <div className="text-[11px] text-slate-300 truncate">
                        {model.sellerDisplayName} · {model.sellerDisplayPhone}
                      </div>
                    </div>
                  </div>
                  <span className="text-[11px] font-bold text-amber-300 shrink-0 tabular-nums">
                    {truck.ano_fabricacao}/{truck.ano_modelo}
                  </span>
                </div>
                <div className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <h4 className="text-sm font-bold leading-snug">{model.vehicleTitle}</h4>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {includePrice ? priceSummary.priceText : 'Consultar'}
                      </div>
                    </div>
                  </div>
                  {model.primaryPhoto && (
                    <div className="aspect-[16/10] rounded-xl overflow-hidden bg-slate-200 dark:bg-slate-800">
                      <img
                        src={model.primaryPhoto}
                        alt={model.vehicleTitle}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    {model.specItems.slice(0, 8).map((item) => (
                      <div
                        key={item.label}
                        className="rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-1.5"
                      >
                        <div className="text-[10px] text-slate-500">{item.label}</div>
                        <div className="font-bold truncate">{item.value}</div>
                      </div>
                    ))}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-3">
                    {model.vehicleDescription}
                  </p>
                </div>
              </div>
            ) : (
              /* 100% REAL RENDERED ARTWORK PREVIEW */
              <div
                data-testid="truck-datasheet-preview"
                className={`w-full ${previewFrameMaxWidth} relative rounded-2xl overflow-hidden shadow-2xl border border-slate-300/60 dark:border-slate-700/80 bg-[#030b1d]`}
              >
                {livePreviewUrl ? (
                  <img
                    src={livePreviewUrl}
                    alt={`Prévia da ficha técnica ${model.vehicleTitle}`}
                    className={`w-full h-auto block transition-opacity duration-150 ${
                      isRenderingPreview ? 'opacity-80' : 'opacity-100'
                    }`}
                  />
                ) : (
                  <div
                    className={`w-full ${activeSizePreset.previewAspectClass} flex flex-col items-center justify-center gap-2 text-slate-300`}
                  >
                    <Loader2 className="w-6 h-6 animate-spin text-[#38bdf8]" />
                    <span className="text-xs font-medium">Renderizando prévia...</span>
                  </div>
                )}

                {isRenderingPreview && livePreviewUrl && (
                  <div className="absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-[#040b1a]/85 text-white text-[11px] font-semibold inline-flex items-center gap-1.5">
                    <Loader2 className="w-3 h-3 animate-spin text-[#38bdf8]" />
                    Atualizando
                  </div>
                )}
              </div>
            )}
          </div>
        </form>

        {/* Clean Sticky Footer CTA Bar */}
        <div className="px-4 sm:px-6 py-3 bg-white dark:bg-[#091329] border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 shrink-0">
          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate hidden sm:block">
            Arquivo sem links · <span className="font-mono">{effectiveFilename}</span>
          </p>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              disabled={isGenerating}
              onClick={() => runExport(exportFormat === 'pdf_a4' ? 'image_png' : 'pdf_a4')}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 dark:bg-[#0c1a36] hover:bg-slate-200 dark:hover:bg-[#13264d] border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              {exportFormat === 'pdf_a4' ? (
                <>
                  <ImageIcon className="w-4 h-4 text-[#1877f2]" />
                  <span>Salvar Imagem</span>
                </>
              ) : (
                <>
                  <FileText className="w-4 h-4 text-[#1877f2]" />
                  <span>Salvar PDF A4</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={isGenerating}
              onClick={() => runExport(exportFormat)}
              className="min-h-[44px] flex-1 sm:flex-none px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer shadow-lg shadow-emerald-600/20 disabled:opacity-60 whitespace-nowrap"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Gerando arquivo...</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  <span>{primaryCtaLabel}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
